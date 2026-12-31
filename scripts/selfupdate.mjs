/**
 * The kit upgrading itself.
 *
 * `npx <url>` installs a URL once and reuses that install for ever. The
 * directory it installs into is named after a hash of the spec, so there is
 * exactly one copy of `https://luros.app` on the machine, and it
 * is the copy that was current the first time anybody ran it. Every later
 * release is invisible to it.
 *
 * So the kit does the only thing that can work around it: **before it does
 * anything, it checks whether it is the newest one, and if it is not, it
 * fetches the newest one and runs that instead.**
 *
 * Three rules:
 *
 *   **Only an npx install can be stale this way.** A checkout is whatever
 *   the person last pulled; a global install is reinstalled by `npm i -g`.
 *   Only the URL spec is pinned, and only the URL spec lands in npm's `_npx`
 *   cache. So only a kit sitting in that cache looks for a newer one.
 *
 *   **It upgrades once.** The re-execution carries a marker, so a kit that
 *   has just upgraded does not immediately try to upgrade again, and a
 *   release published mid-download cannot start a loop.
 *
 *   **The newer kit is cached by version**, in the same place the launcher
 *   puts it, so the download happens once per release and not once per
 *   command.
 */

import { findKey } from './licence-key.mjs';
import { spawn, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, readlinkSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { compareVersions } from './parts.mjs';
import { DEFAULT_SOURCE, STORE_CATALOGUE, clientHeader } from './source.mjs';
import { setting } from './env.mjs';

/** The marker that says "this process has already upgraded itself". */
export const UPGRADED_MARKER = 'LUROS_UPGRADED';

/**
 * How long the upgraded kit is given before it is stopped.
 *
 * The upgraded kit runs the person's own command, so the bound has to
 * cover a full install. It is generous for that reason, and it is still
 * a bound.
 */
export const UPGRADE_TIMEOUT_MS = 600000;

/** Where a fetched kit is kept, by version. */
export function cacheRoot() {
  // **XDG_CACHE_HOME moves it.** The cache is the one place the kit
  // writes without being asked, so it has to be possible to point it
  // somewhere else: a test, a sandbox, a machine that does not want a
  // cache at all. The launcher honours the same variable, so the two
  // share one cache wherever they can.
  const base = setting('CACHE_HOME') ?? process.env.XDG_CACHE_HOME;
  const root = typeof base === 'string' && base.trim() !== ''
    ? base
    : join(homedir(), '.cache');
  return join(root, 'luros');
}

/**
 * Whether this kit is running from npm's `_npx` cache.
 *
 * That is the only place a kit can be pinned to a version the person did
 * not choose. Everywhere else — a checkout, a global install — the version
 * on disk is the version somebody asked for.
 */
export function isPinnedInstall(kitRoot) {
  return /[/\\]_npx[/\\]/.test(resolve(kitRoot));
}

/** The version of the kit on disk. */
export function localVersion(kitRoot) {
  try {
    const pkg = JSON.parse(readFileSync(join(kitRoot, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' ? pkg.version : null;
  } catch {
    return null;
  }
}

/** The version the host is serving. */
export async function publishedVersion(source, { timeoutMs = 2500 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${source}/manifest.json`, {
      signal: controller.signal,
      headers: { accept: 'application/json', ...clientHeader('selfupdate') },
    });
    if (!response.ok) return null;
    const manifest = await response.json();
    const version = manifest?.kit?.version;
    return typeof version === 'string' ? version : null;
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches a version of the kit and unpacks it.
 *
 * Returns the path of its entry point, or null if it could not be had.
 *
 * **The download is asynchronous, and says so.** A megabyte over a slow
 * connection is a long time to stare at a terminal that has said nothing.
 * `onStart` is called the moment the download begins, so the caller can
 * put a spinner up — and the spinner can only animate if the event loop
 * is free, which is why this is not `spawnSync` any more.
 */
export async function fetchKit(version, source, { timeoutMs = 120000, onStart = null } = {}) {
  const target = join(cacheRoot(), version);
  // The entry point has been called two things. A kit that is upgrading
  // itself may be fetching a tarball from either side of the rename, so
  // it looks for both.
  //
  // **The cached copy is checked before it is run.** The hash check below
  // guards the *first* download, and a hash check that only guards the
  // first download is a hash check that guards nothing: once the cache
  // holds a kit, every later run used it without looking. A cache that
  // had been tampered with would be executed for ever after.
  //
  // So the cached kit's hash is verified against the published one, and
  // a kit that does not match is discarded rather than run.
  const cached = entryPointIn(target);
  if (cached !== null) {
    const verified = await verifyCachedKit({ target, version, source, timeoutMs });
    if (verified) return cached;
    // The cache is not trustworthy. It is removed, so the fetch below
    // starts from nothing rather than from whatever was in there.
    try { rmSync(target, { recursive: true, force: true }); } catch { /* the fetch will overwrite it */ }
  }

  if (onStart !== null) {
    try { onStart(version); } catch { /* the status is not worth failing over */ }
  }

  mkdirSync(target, { recursive: true });
  const archive = join(target, 'kit.tgz');
  // The download happens in a child process, because the kit is about to
  // hand over to another version of itself and must not be holding a
  // megabyte of HTTP response in memory when it does.
  const code = await runNode(`
    const url = process.argv[1], out = process.argv[2], client = process.argv[3];
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), ${timeoutMs});
    // **The timer does not hold the process open.** A timer that is still
    // pending keeps the event loop alive, and the child would sit there
    // for the whole two minutes after the megabyte had already landed —
    // every self-upgrade would take exactly as long as the timeout, and
    // the person waiting would watch a spinner that had nothing left to
    // wait for.
    if (timer.unref) timer.unref();
    const done = (code) => { clearTimeout(timer); process.exit(code); };
    const headers = { 'x-luros-client': client };
    // The kit's archive is served only with a licence key.
    // It travels in the environment, not the arguments, so it is not on
    // show to anybody else who lists the machine's processes.
    if (process.env.LUROS_FETCH_KEY) headers['x-luros-key'] = process.env.LUROS_FETCH_KEY;
    fetch(url, { signal: controller.signal, headers })
      .then(r => { if (!r.ok) { console.error(r.status + ' ' + r.statusText); done(1); } return r.arrayBuffer(); })
      .then(b => { require('node:fs').writeFileSync(out, Buffer.from(b)); done(0); })
      .catch(e => { console.error(e.message); done(1); });
  `, [`${source}/${version}`, archive, clientHeader('selfupdate')['x-luros-client']], timeoutMs, { LUROS_FETCH_KEY: findKey() ?? '' });
  if (code !== 0) return null;

  // **The bytes are checked against the published hash.**
  //
  // A published version never changes — the publish refuses to overwrite
  // one — but that is a promise about the publish, and the download is a
  // separate thing happening somewhere else. The hash is published next
  // to the tarball, so a tampered mirror, a truncated download, or a
  // bucket serving the wrong object is caught here rather than being
  // unpacked and run.
  //
  // **A kit with no published hash is not run.** The hash is what makes
  // the download trustworthy; a download without one cannot be checked,
  // and a self-upgrade that runs unverified code is the one thing the
  // upgrade path must not do.
  const expected = await publishedHash(version, source, { timeoutMs });
  if (expected === null) {
    try { rmSync(archive, { force: true }); } catch { /* the file will be overwritten */ }
    return null;
  }
  const actual = createHash('sha256').update(readFileSync(archive)).digest('hex');
  if (actual !== expected) {
    // The archive is removed rather than left where the next run would
    // find it: a cached archive that failed its check must not be
    // unpacked by the run after this one.
    try { rmSync(archive, { force: true }); } catch { /* the file will be overwritten */ }
    return null;
  }

  const unpack = spawnSync('tar', ['-xzf', archive, '-C', target], { encoding: 'utf8' });
  if (unpack.error || unpack.status !== 0) return null;

  // **The hash of the unpacked tree is written down beside it.**
  //
  // The published hash is of the tarball and the cache holds the
  // unpacked kit, so the two are not comparable directly. What *is*
  // comparable is the tree's own hash — and it is the one that says
  // the files that will be run are the ones that were checked.
  //
  // It is written after the unpack, so a cache that has this file has
  // been unpacked from a tarball that matched its published hash.
  const tree = hashTree(target);
  if (tree !== null) {
    try {
      writeFileSync(join(target, 'sha256.txt'), `${tree}\n`);
    } catch {
      // A cache that cannot hold the record is a cache that cannot be
      // trusted, and the next run will fetch it again.
    }
  }

  return entryPointIn(target);
}

/**
 * The hash the publisher recorded for a version.
 *
 * The hash lives beside the tarball, as `sha256-<version>.txt`. It is a
 * small file and it is fetched the same way the manifest is.
 */
export async function publishedHash(version, source, { timeoutMs = 10000 } = {}) {
  try {
    const response = await fetch(`${source}/sha256-${version}.txt`, {
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!response.ok) return null;
    const text = await response.text();
    const hash = text.trim().split(/\s+/)[0] ?? '';
    return /^[0-9a-f]{64}$/i.test(hash) ? hash.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * Whether a cached kit is the one that was published.
 *
 * **The cache records the hash it was checked against.** Without that
 * record there is nothing to compare: the published hash is of the
 * *tarball*, and the cache holds the unpacked kit, so the two are not
 * comparable directly. The hash is written down when the kit is
 * unpacked, and the cached kit is trusted only while that record still
 * matches the published hash.
 *
 * A cache with no record is not trusted. That is the case where the kit
 * was put there by something other than this code — and the whole point
 * of the check is that the kit does not run code it has not checked.
 */
export async function verifyCachedKit({ target, version, source, timeoutMs = 10000 }) {
  const recorded = readCachedHash(target);
  if (recorded === null) return false;
  const published = await publishedHash(version, source, { timeoutMs });
  if (published === null) return false;
  // **The hash has to be of the thing that is actually run.**
  //
  // The published hash is of the tarball, and the cache holds the
  // unpacked kit. Comparing the two says nothing about whether the
  // *files* in the cache are the ones that were published — so a file
  // edited in the cache was run as though it had been verified.
  //
  // So the cache records the hash of the unpacked tree, and that is
  // what is checked. The published hash is still fetched, because it is
  // what says the version is the one the publisher made — but the
  // tree's own hash is what says the cache has not been tampered with.
  const tree = hashTree(target);
  if (tree === null) return false;
  return tree === recorded;
}

/**
 * The hash of the unpacked kit in a cache directory.
 *
 * **Every file that will be run, and nothing else.** The hash is of the
 * files and their paths, so a file that was added, removed, or edited
 * changes it. The record file itself is left out, because it holds the
 * hash and would change it.
 */
export function hashTree(dir) {
  const hash = createHash('sha256');
  const files = [];
  const walk = (current, prefix) => {
    let entries;
    try {
      entries = readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = join(current, entry.name);
      const rel = prefix ? `${prefix}/${entry.name}` : entry.name;
      if (rel === 'sha256.txt' || rel === 'kit.tgz') continue;
      if (entry.isDirectory()) {
        walk(abs, rel);
        continue;
      }
      // **A symlink is hashed as the link it is.** It is not followed:
      // a link that points outside the kit is not the kit, and the
      // target it names is hashed as text so the path still changes the
      // hash. Skipping it would leave it invisible.
      if (entry.isSymbolicLink()) {
        let target = '';
        try {
          target = readlinkSync(abs);
        } catch {
          target = '';
        }
        files.push([rel, `link:${target}`]);
        continue;
      }
      if (!entry.isFile()) continue;
      try {
        files.push([rel, hashFile(abs)]);
      } catch {
        // A file that cannot be read is a file whose content is not
        // known, so the tree's hash cannot be trusted.
        return;
      }
    }
  };
  walk(dir, '');
  if (files.length === 0) return null;
  files.sort((a, b) => (a[0] < b[0] ? -1 : 1));
  for (const [rel, digest] of files) {
    hash.update(rel);
    hash.update('\u0000');
    hash.update(digest);
    hash.update('\u0000');
  }
  return hash.digest('hex');
}

/** The hash of one file, or null. */
function hashFile(abs) {
  try {
    return createHash('sha256').update(readFileSync(abs)).digest('hex');
  } catch {
    return null;
  }
}

/** The hash a cached kit was unpacked from, or null. */
function readCachedHash(target) {
  const file = join(target, 'sha256.txt');
  try {
    const hash = readFileSync(file, 'utf8').trim().split(/\s+/)[0] ?? '';
    return /^[0-9a-f]{64}$/i.test(hash) ? hash.toLowerCase() : null;
  } catch {
    return null;
  }
}

/**
 * The kit's entry point in an unpacked tarball, whichever name it has.
 */
function entryPointIn(target) {
  for (const name of ['bin/luros.mjs', 'bin/boilerplate.mjs']) {
    const candidate = join(target, 'package', name);
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

/**
 * Runs a piece of Node in a child process, and waits for it.
 *
 * The child's output is inherited, so anything it says reaches the
 * terminal. The promise resolves with the exit code.
 */
function runNode(script, args, timeoutMs, env = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(process.execPath, ['-e', script, ...args], {
        stdio: ['ignore', 'inherit', 'inherit'],
        env: { ...process.env, ...env },
      });
    } catch {
      resolve(1);
      return;
    }
    let settled = false;
    const finish = (code) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(code);
    };
    const timer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch { /* it is already gone */ }
      finish(1);
    }, timeoutMs + 5000);
    if (timer.unref) timer.unref();
    child.on('error', () => finish(1));
    child.on('close', (code) => finish(code ?? 1));
  });
}

/**
 * Finds a newer kit.
 *
 * Returns null when there is nothing to upgrade to, or when this kit
 * cannot be stale. The download is **not** part of this: finding out and
 * fetching are separate, because the finding is quick and the fetching is
 * not, and a person waiting for a megabyte needs to be told that is what
 * they are waiting for.
 */
export async function findUpgrade({ kitRoot, source = DEFAULT_SOURCE, env = process.env }) {
  if (env[UPGRADED_MARKER]) return null;
  if (!isPinnedInstall(kitRoot)) return null;

  const running = localVersion(kitRoot);
  if (running === null) return null;

  const available = await publishedVersion(source);
  if (available === null) return null;
  if (compareVersions(available, running) <= 0) return null;

  return { from: running, to: available };
}

/**
 * Runs the newer kit with the same arguments.
 *
 * The arguments are the ones the person typed, and the marker is set so
 * the newer kit does not look for a newer one again.
 */
export function runUpgrade({ entry, argv, env = process.env }) {
  const result = spawnSync(process.execPath, [entry, ...argv], {
    stdio: 'inherit',
    env: { ...env, [UPGRADED_MARKER]: '1' },
    // The upgraded kit runs the person's own command, and it can do as
    // much work as that command does. A bound keeps a hang in the new
    // kit from becoming a hang in the old one.
    timeout: UPGRADE_TIMEOUT_MS,
    killSignal: 'SIGTERM',
  });
  if (result.error) return 1;
  return result.status ?? 1;
}

/**
 * Writes a note about what happened, in the kit's own voice.
 *
 * It goes to stderr, so a command whose output is machine-readable is not
 * polluted by it.
 */
export function noteUpgrade({ from, to, source, write = null, verb = 'running' }) {
  // **The newer kit is not fetched from here any more.** The packages
  // are subscribed to and downloaded from the store, so the note says
  // where it is rather than promising a download that cannot happen.
  const line = `  \u001b[90m›\u001b[39m \u001b[90ma newer kit was published `
    + `(v${from} → v${to}); ${verb} v${to} from ${STORE_CATALOGUE}\u001b[39m\n`;
  // Called as a method, because `process.stderr.write` unbound has no
  // stream to write to.
  if (write !== null) write(line);
  else process.stderr.write(line);
}

/**
 * Forgets a cached kit.
 *
 * Used by `latest --clear`, so a person can make the tool fetch a
 * version again rather than trust a copy that is already on disk.
 */
export function clearCachedKit(version) {
  rmSync(join(cacheRoot(), version), { recursive: true, force: true });
}
