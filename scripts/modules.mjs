/**
 * The modules the kit is sold in.
 *
 * **A module is a lane of work, and the price is per module.** The
 * kit's own definition of what is in each lane is in
 * `config/modules.json`, and this is the small part of it the
 * installer needs: the names, so `--module` can say what it does and
 * refuse a name the kit does not have.
 */
import { readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The module definitions, read from the kit's own file. */
export function readModules(kitRoot = KIT_ROOT) {
  const file = join(kitRoot, 'config', 'modules.json');
  return JSON.parse(readFileSync(file, 'utf8'));
}

/**
 * The module names the kit sells.
 *
 * **The included layer is not a module.** The starter plan comes with
 * every module, so it is not a thing a customer buys and it is not a
 * name `--module` accepts.
 */
export const MODULE_IDS = new Set(readModules().modules.map((m) => m.id));

/**
 * The add-ons: the full plan and the engineering work.
 *
 * **They are free, and they are not modules.** They have no price, so the
 * site never quotes one, but `--module` takes their names so a customer
 * can install them beside the modules they bought.
 */
export const ADDON_IDS = new Set((readModules().addons ?? []).map((a) => a.id));

/**
 * The tag a part carries in its frontmatter for a name `--module` takes.
 *
 * A module's parts say the module's id; an add-on's say `addon-<id>`.
 */
export function moduleTag(name) {
  return ADDON_IDS.has(name) ? `addon-${name}` : name;
}

/** The tag every part of the starter plan carries. Every module brings it. */
export const STARTER_TAG = 'included-planning';

/**
 * The parts in a module, and the agents they need.
 *
 * **A module is a selection of parts.** The jobs in it are the work, and
 * the agents come from the parts' own requirements, so a module never
 * installs an agent that no job in it needs.
 */
export function moduleParts(manifest, moduleId) {
  const ids = Object.entries(manifest.parts)
    .filter(([, part]) => part.module === moduleTag(moduleId))
    .map(([id]) => id);
  const agents = new Set();
  for (const id of ids) {
    for (const agent of manifest.parts[id].requires?.agents ?? []) agents.add(`agent:${agent}`);
  }
  return { ids, agents: [...agents] };
}

/**
 * The first job of a module: the one a founder can judge.
 *
 * **A module is a lane of work, and a lane is not a first step.** Every
 * module names one job that a founder can judge on its own, and that job
 * is already one of the module's jobs. A first job that is not in the
 * module would be a second version of the module, and the two would
 * drift.
 *
 * **The name is a part id, and the kit checks it.** A module naming a job
 * the kit does not have is a module that cannot be installed, and the
 * check is here rather than in the installer so that the mistake is
 * found before a customer finds it.
 */
export function moduleFirstJob(definition, moduleId) {
  const module = (definition?.modules ?? []).find((entry) => entry.id === moduleId);
  if (!module) return null;
  const job = typeof module.first_job === 'string' ? module.first_job.trim() : '';
  return job === '' ? null : job;
}

/**
 * The parts a first-job install writes.
 *
 * **The first job, and the planning layer, and nothing else.** The
 * planning layer is what decides which work runs, so a first job without
 * it is a task with no brief. The module's other jobs are not in the
 * selection: they are added afterwards, once the first job has run and
 * its lesson has been written.
 *
 * **The department is not in it.** `playbook:marketing-department` is an
 * add-on, and an add-on is installed beside a module, not as its first
 * step.
 *
 * Returns `{ jobs, planning, missing }`. `missing` names the modules that
 * have no first job, so the installer can say which one rather than
 * installing a module it cannot start.
 */
export function firstJobParts(manifest, definition, moduleIds) {
  const jobs = [];
  const missing = [];
  for (const id of moduleIds ?? []) {
    const job = moduleFirstJob(definition, id);
    if (job === null) {
      missing.push(id);
      continue;
    }
    jobs.push(job);
  }
  const planning = Object.entries(manifest?.parts ?? {})
    .filter(([, part]) => part.module === STARTER_TAG)
    .map(([id]) => id);
  return { jobs, planning, missing };
}
