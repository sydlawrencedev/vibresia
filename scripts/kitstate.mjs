/**
 * The kitstate manifest and the sync planner.
 *
 * `.agents/.kitstate.json` in a target project records every file the kit
 * wrote there: a SHA-256 hash of the content it last wrote, the kit source(s)
 * it came from (provenance only), and an ownership kind:
 *
 *   managed — regenerated from the kit on every sync
 *   seeded  — created once (NOTES.md, memory/README.md, work/.gitkeep)
 *   state   — runtime state (geneStore.json)
 *   project — the project's alone (.agents/project.config.json)
 *
 * planSync decides, for each manifest entry, what `sync` may do. The
 * governing rule: sync can never destroy project work. So:
 *
 *   writes   — produced, present, current hash matches the recorded hash.
 *              Safe to overwrite. Carries { path, content }.
 *   restores — produced but the file is missing. Safe to create.
 *              Carries { path, content }.
 *   keeps    — produced, present, current hash differs. A local edit;
 *              must not be touched. Carries { path }.
 *   orphans  — entries the kit no longer produces for this project (their
 *              path is absent from `produced`). Never touched, never
 *              deleted. Carries { path, stale }, where `stale` is true when
 *              the file is not present on disk — a stale record of
 *              something the project has already deleted.
 *
 * The order of the checks is load-bearing: ownership filter, then the
 * containment check, then the orphan check, then existence, then hash. The
 * containment check runs before the orphan check, so a manifest path that
 * escapes the project root is a KitstateError that aborts the plan — never
 * an orphan. An orphan is a divergence the kit can describe; an escaping
 * path is a corrupt manifest, and the two must not be confused.
 *
 * `produced` — a Map<path, content> of every path the kit currently
 * produces for this project — is the single source of truth for "does the
 * kit still produce this?". A removed kit source and a config change that
 * stopped asking for a file both land in orphans. Ownership filtering is
 * fail-closed: only entries whose ownership is exactly 'managed' are ever
 * write candidates; seeded, state, project and any unrecognised value
 * appear in none of the four lists.
 *
 * `decideOverwrite` is the one rule for "may this file be overwritten?", and
 * the installer and the refresher both use it. The rule used to live twice —
 * once in `init`, once here — with different answers, and the difference is
 * what made the installer destroy a project's own file on its second
 * `--force`. One implementation, one answer.
 */

import { createHash } from 'node:crypto';
import { existsSync, lstatSync, mkdirSync, readFileSync, readlinkSync, realpathSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, isAbsolute, join, basename, relative, resolve, sep } from 'node:path';
export class KitstateError extends Error {
  constructor(message) {
    super(message);
    this.name = 'KitstateError';
  }
}

/** Path of the kitstate file inside a project root. */
function kitstatePath(projectRoot) {
  return join(projectRoot, '.agents', '.kitstate.json');
}

/** Lowercase hex SHA-256 of a string. */
export function hashContent(content) {
  return createHash('sha256').update(content, 'utf8').digest('hex');
}

/** Reads a project's kitstate; returns an empty manifest when the file is absent. */
export function readKitstate(projectRoot) {
  const file = kitstatePath(projectRoot);
  if (!existsSync(file)) {
    return { version: 1, files: {} };
  }
  let raw;
  try {
    raw = readFileSync(file, 'utf8');
  } catch (err) {
    throw new KitstateError(`Cannot read kitstate file: ${file} (${err.code || err.message})`);
  }
  try {
    return JSON.parse(raw);
  } catch (err) {
    throw new KitstateError(`Kitstate file is not valid JSON: ${file} (${err.message})`);
  }
}

/**
 * Writes a project's kitstate with 2-space indentation and a trailing
 * newline. Atomic: the manifest is written to a sibling temp file and
 * renamed over the target, so a crash mid-write leaves the previous
 * manifest intact instead of a truncated one.
 */
export function writeKitstate(projectRoot, state) {
  const file = kitstatePath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  const tmpFile = `${file}.tmp`;
  writeFileSync(tmpFile, `${JSON.stringify(state, null, 2)}\n`);
  renameSync(tmpFile, file);
}

/**
 * Joins a project-root-relative manifest path, refusing any entry that
 * resolves outside the project root.
 */
function containedPath(projectRoot, relPath) {
  const absPath = resolve(projectRoot, relPath);
  const rel = relative(resolve(projectRoot), absPath);
  if (rel === '' || rel.startsWith('..') || isAbsolute(rel)) {
    throw new KitstateError(`Manifest path escapes the project root: ${relPath}`);
  }
  return absPath;
}

/** Guard bound: a chain longer than POSIX's own ELOOP limit is a cycle. */
const MAX_SYMLINK_HOPS = 40;

/** Every location a path reaches must stay inside the project root. */
function containedStep(realRoot, absPath, relPath) {
  const rel = relative(realRoot, absPath);
  if (rel.startsWith('..') || isAbsolute(rel)) {
    throw new KitstateError(`Project path "${relPath}" resolves outside the project root: ${absPath}`);
  }
}

/**
 * lstat that reads ENOENT as "not there" and returns null for it. Any other
 * failure is a real fault and is reported as a KitstateError.
 *
 * One implementation, used by the manifest reader, the planner, the
 * installer and the refresher. The same name with two failure contracts — one
 * wrapping the error, one rethrowing it raw — is a drift waiting to happen.
 */
export function lstatOrNull(absPath, relPath = absPath) {
  try {
    return lstatSync(absPath);
  } catch (err) {
    if (err.code === 'ENOENT') return null;
    throw new KitstateError(`Cannot stat path "${relPath}" (${err.code})`);
  }
}

/**
 * The one rule for "may this file be overwritten?", shared by the installer
 * and the refresher so the two can never disagree about it.
 *
 *   ownership 'managed' — the kit is the authority. `init --force`
 *                          overwrites a managed file unconditionally; `sync`
 *                          protects a local edit, and says so by passing
 *                          `protectManaged`.
 *   ownership 'project' — the project's alone: never written, never reported.
 *   ownership 'seeded' | 'state' — refreshed only while the file still
 *                          matches what the kit last wrote. With no record of
 *                          that, the file is the project's own and is left
 *                          alone: the protection must not depend on the
 *                          manifest being there, so deleting
 *                          `.agents/.kitstate.json` does not turn it off.
 *
 * `recorded` is the hash the kit last wrote, or `undefined`/`null` when
 * there is no record of one. `current` is the hash of what is on disk.
 */
export function decideOverwrite({ ownership, recorded, current, protectManaged = false }) {
  if (ownership === 'project') return 'keep-project';
  if (ownership === 'managed' && !protectManaged) return 'write';
  if (recorded == null) return 'keep';
  return current === recorded ? 'write' : 'keep';
}

/**
 * Canonicalises a path into the real filesystem frame: the realpath of the
 * nearest existing ancestor plus the lexical remainder. Needed because a
 * link's target is a raw string in whatever frame its author used — an
 * absolute target written through an alias spelling (/var vs /private/var)
 * must land in the same frame as the root it is compared against. The
 * remainder's own symlinks are re-resolved by the walk that follows.
 */
function toRealFrame(target, relPath) {
  let probe = target;
  let rest = '';
  for (;;) {
    try {
      return join(realpathSync(probe), rest);
    } catch (err) {
      if (err.code === 'ELOOP') {
        // The kernel's own chain bound fired: this chain never terminates.
        throw new KitstateError(
          `Project path "${relPath}" does not resolve within the system symlink limit (a cycle or unbounded chain)`
        );
      }
      if (err.code !== 'ENOENT') {
        throw new KitstateError(`Cannot resolve managed path "${target}" (${err.code})`);
      }
      if (dirname(probe) === probe) return target;
      rest = join(basename(probe), rest);
      probe = dirname(probe);
    }
  }
}

/**
 * Resolves a manifest path through every symlink on the way, one hop at a
 * time. lstat reveals each next link without following it, and every
 * location on the route is contained inside the project root **before**
 * anything stats or reads through it. This is what makes containment hold
 * at any depth: statSync cannot tell a dangling link from a genuinely
 * missing file, but a link always points somewhere, and that somewhere is
 * checkable without following it — so an out-of-root link is rejected
 * whether its target exists or not, and a chain of links ending outside
 * the root is rejected even when the first hop stays inside.
 *
 * The walk starts from the project root's real path, so intermediate
 * directory components are resolved by the same per-piece rule; a link hop
 * appends its target's pieces to the walk and containment of every piece
 * happens as the walk continues, so links nested anywhere in a chain —
 * leaf, intermediate, however deep — resolve the same way. Hops beyond the
 * bound mean a cycle — fail closed, never loop forever.
 *
 * Returns { present: true, path, stat } when the walk ends on an existing
 * entry (stat is that entry's lstat), or { present: false } when it ends
 * at a genuinely missing one.
 *
 * Exported because the installer needs the same answer: a symlinked
 * directory is only usable when it stays inside the project, and the two
 * entry points must agree about that.
 */
export function resolveContainedPath(realRoot, relPath) {
  // resolve() normalises '..' pieces against the real root; containedPath
  // has already refused paths that resolve outside it.
  let pending = relative(realRoot, resolve(realRoot, relPath)).split(sep);
  let resolved = realRoot;
  let finalStat = null;
  let hops = 0;

  while (pending.length > 0) {
    const piece = pending.shift();
    resolved = join(resolved, piece);
    containedStep(realRoot, resolved, relPath);

    const stat = lstatOrNull(resolved, relPath);
    if (!stat) {
      // A genuinely missing entry ends the walk. Every link it pointed
      // through was contained hop by hop, so the apply step cannot create
      // anything outside the project root.
      return { present: false };
    }
    finalStat = stat;

    if (stat.isSymbolicLink()) {
      hops++;
      if (hops > MAX_SYMLINK_HOPS) {
        throw new KitstateError(
          `Project path "${relPath}" does not resolve within ${MAX_SYMLINK_HOPS} symlink hops (a cycle or unbounded chain)`
        );
      }
      const rawTarget = readlinkSync(resolved);
      const target = isAbsolute(rawTarget)
        ? resolve(rawTarget)
        : resolve(dirname(resolved), rawTarget);
      // Hand the target's pieces back to the walk, in the real frame.
      resolved = realRoot;
      pending = [...relative(realRoot, toRealFrame(target, relPath)).split(sep), ...pending];
    }
  }

  return { present: true, path: resolved, stat: finalStat };
}

export function planSync({ manifest, projectRoot, produced }) {
  const writes = [];
  const restores = [];
  const keeps = [];
  const orphans = [];
  // Real path of the project root: the walk below starts from it, alias
  // spellings (macOS /var -> /private/var) included. A root that cannot be
  // resolved is a fault in the caller's argument, and it is reported as one
  // rather than thrown as a bare ENOENT.
  let realRoot;
  try {
    realRoot = realpathSync(resolve(projectRoot));
  } catch (err) {
    throw new KitstateError(
      `Cannot resolve the project root "${projectRoot}" (${err.code || err.message})`
    );
  }

  for (const [relPath, entry] of Object.entries(manifest?.files ?? {})) {
    // Fail-closed: anything that is not exactly 'managed' — seeded, state,
    // project, a missing or misspelled kind, or a kind from a future
    // version — is never a write candidate.
    if (entry.ownership !== 'managed') continue;

    // Containment first. A manifest path that escapes the project root is a
    // corrupt manifest, not a divergence the kit can describe, so it aborts
    // the plan instead of being classified as an orphan. The check runs
    // before the orphan check so that every managed entry is known to be
    // inside the root before anything looks at it.
    containedPath(projectRoot, relPath);

    // Orphan status next: an entry the kit no longer produces wins over
    // the write/restore/keep classification, so it is reported verbatim.
    // An orphan whose file is absent is stale — a record of something the
    // project has already deleted — and the caller drops it.
    if (!produced.has(relPath)) {
      const absPath = resolve(projectRoot, relPath);
      orphans.push({ path: relPath, stale: lstatOrNull(absPath, relPath) === null });
      continue;
    }

    const content = produced.get(relPath);

    // One walk resolves the whole path — leaf chain, intermediate links and
    // dangling hops alike — with every hop contained inside the root.
    const resolved = resolveContainedPath(realRoot, relPath);

    if (!resolved.present) {
      restores.push({ path: relPath, content });
      continue;
    }
    if (resolved.stat.isDirectory()) {
      throw new KitstateError(`Manifest path is a directory, not a managed file: ${relPath}`);
    }

    // The hash read goes through the terminal target the walk resolved,
    // which is exactly where an apply-side write would land.
    const currentHash = hashContent(readFileSync(resolved.path, 'utf8'));
    // The same rule the installer uses, with `protectManaged` on: a managed
    // file the project has edited is kept, not overwritten.
    const decision = decideOverwrite({
      ownership: 'managed',
      recorded: entry.sha256,
      current: currentHash,
      protectManaged: true,
    });
    if (decision === 'write') {
      writes.push({ path: relPath, content });
    } else {
      keeps.push({ path: relPath });
    }
  }

  return { writes, restores, keeps, orphans };
}
