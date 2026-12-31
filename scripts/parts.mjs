/**
 * The parts model: what the kit can install, and what installing it pulls
 * in with it.
 *
 * The rule the whole model exists to enforce:
 *
 *   **A part is never installed alone.** An agent without its skills is an
 *   agent whose tools table lies to it. A routine without the agent that
 *   runs it is a routine nobody can run. So every part declares what it
 *   needs, and the resolver closes the selection over those declarations
 *   before a single file is written.
 *
 * The closure is computed over the manifest, not over the filesystem, so a
 * dependency that does not exist is reported by name before the install
 * starts rather than as a missing file halfway through.
 */

import { readRegistry } from './skills.mjs';

/**
 * The skills the kit knows about, by name, from the skill registry.
 *
 * The registry is the same file the install reads, so a dependency the
 * installer cannot satisfy is a dependency the registry does not know, and
 * the two cannot disagree.
 */
export function knownSkillNames(kitRoot) {
  const { entries, errors } = readRegistry(kitRoot);
  if (errors.length > 0) {
    throw new Error(`The skill registry cannot be read: ${errors[0]}`);
  }
  return new Set(entries.map((e) => e.name));
}

/**
 * Closes a selection over its dependencies.
 *
 * Returns the parts to install, the agents among them, the skills among
 * them, and every dependency that could not be satisfied.
 */
export function resolveSelection({ manifest, knownSkills, selected }) {
  const parts = new Map();
  const agents = new Set();
  const skills = new Set();
  const unknown = [];

  const add = (id) => {
    const part = manifest.parts[id];
    if (!part) return false;
    if (parts.has(id)) return false;
    parts.set(id, part);
    if (part.kind === 'agent') agents.add(part.name);
    for (const skill of part.requires?.skills ?? []) skills.add(skill);
    return true;
  };

  const queue = [...selected];
  const seen = new Set();

  while (queue.length > 0) {
    const id = queue.shift();
    if (seen.has(id)) continue;
    seen.add(id);

    const part = manifest.parts[id];
    if (!part) {
      unknown.push({ part: id, kind: 'part', name: id });
      continue;
    }
    add(id);

    for (const agentKey of part.requires?.agents ?? []) {
      const agentId = `agent:${agentKey}`;
      if (!manifest.parts[agentId]) {
        unknown.push({ part: id, kind: 'agent', name: agentKey });
        continue;
      }
      if (!seen.has(agentId)) queue.push(agentId);
    }
    for (const skill of part.requires?.skills ?? []) {
      if (knownSkills && !knownSkills.has(skill)) {
        unknown.push({ part: id, kind: 'skill', name: skill });
      }
    }
  }

  // An agent's own skills come from its tools table, so they are already in
  // the set above. This second pass is the one that matters for the
  // transitive case: an agent pulled in by a routine brings its skills too.
  for (const part of parts.values()) {
    for (const skill of part.requires?.skills ?? []) skills.add(skill);
  }

  return {
    parts,
    agentKeys: [...agents].sort(),
    skillNames: [...skills].sort(),
    unknown,
  };
}

/**
 * The parts a selection adds that were not in it.
 *
 * This is what the installer shows before it writes: "you picked the SEO
 * playbook, and it needs the Growth Lead and eleven skills."
 */
export function impliedParts(resolved, selected) {
  const chosen = new Set(selected);
  const out = [];
  for (const id of resolved.parts.keys()) {
    if (!chosen.has(id)) out.push(id);
  }
  return out.sort();
}

/**
 * Compares two versions.
 *
 * Returns -1 when a is older than b, 1 when a is newer, 0 when they are
 * the same. A pre-release version is older than the release it leads to,
 * which is the semver rule and the one a person expects.
 */
export function compareVersions(a, b) {
  const parse = (v) => {
    const [core, pre] = String(v).split('-');
    const parts = core.split('.').map((n) => Number(n) || 0);
    while (parts.length < 3) parts.push(0);
    return { parts, pre: pre ?? null };
  };
  const left = parse(a);
  const right = parse(b);
  for (let i = 0; i < 3; i++) {
    if (left.parts[i] > right.parts[i]) return 1;
    if (left.parts[i] < right.parts[i]) return -1;
  }
  if (left.pre === right.pre) return 0;
  if (left.pre === null) return 1;
  if (right.pre === null) return -1;
  return left.pre > right.pre ? 1 : -1;
}

/**
 * What has changed between what a project has and what the kit offers.
 *
 * The comparison is on the **content hash**, not on the version. A version
 * has to be bumped by hand, and a version that is not bumped means the
 * project never receives the change — and it says "up to date" while it is
 * not, which is the worst kind of wrong. The hash cannot be forgotten.
 *
 * The version is still reported, because it is what a person reads.
 */
export function compareParts({ manifest, installed }) {
  const outdated = [];
  const current = [];
  for (const [id, part] of Object.entries(manifest.parts)) {
    const have = installed?.[id];
    if (!have) continue;
    const changed = part.hash && have.hash
      ? part.hash !== have.hash
      : compareVersions(have.version, part.version) < 0;
    if (changed) {
      outdated.push({
        id,
        from: have.version,
        to: part.version,
        reason: part.hash && have.hash ? 'the content changed' : 'a newer version',
      });
    } else {
      current.push({ id, version: part.version });
    }
  }
  const gone = Object.keys(installed ?? {}).filter((id) => !manifest.parts[id]);
  return { outdated, current, gone };
}
