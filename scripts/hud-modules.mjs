/**
 * Which module HUDs a project has installed.
 *
 * **The chrome is the GIF's, and it is data.** Each paid module has one
 * HUD, and the words in its header are the words on its GIF
 * (`dist/luros-huds/`). Plan and engineering are add-ons and have no HUD.
 * The chrome itself lives in `scripts/hud-chrome.mjs`, which reads nothing,
 * because the worker serves the HUD page and a worker has no filesystem.
 *
 * **Installed means this project, not the kit.** A customer project records
 * what it installed in `.agents/.kitstate.json`. A project with no kit
 * state is read from the job files on disk. The module on screen is always
 * listed, so the switcher is never empty.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { readModules } from './modules.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { CHROME, HUD_MODULE_IDS, hudChrome, hudIntent } from './hud-chrome.mjs';

export { CHROME, HUD_MODULE_IDS, hudChrome };

/** One module's definition from the kit catalog, or null. */
function definition(id) {
  return readModules().modules.find((module) => module.id === id) ?? null;
}

/** The jobs a module is made of, as `routine:` and `playbook:` ids. */
export function moduleJobs(id) {
  return definition(id)?.jobs?.slice() ?? [];
}

/** The agents a module names. */
export function moduleAgents(id) {
  return definition(id)?.agents?.slice() ?? [];
}

/** The agent that leads a module. */
export function moduleLead(id) {
  return definition(id)?.lead ?? null;
}

/** The routine names in a module, without the `routine:` prefix. */
export function moduleRoutineNames(id) {
  return moduleJobs(id)
    .filter((job) => job.startsWith('routine:'))
    .map((job) => job.slice('routine:'.length));
}

/** Where a job file lives in a project, or null when the id is not a job. */
function jobFile(projectRoot, job) {
  const split = String(job).indexOf(':');
  if (split < 1) return null;
  const kind = job.slice(0, split);
  const name = job.slice(split + 1);
  if (!/^[\w.-]+$/.test(name)) return null;
  if (kind === 'routine') return join(projectRoot, 'routines', `${name}.md`);
  if (kind === 'playbook') return join(projectRoot, 'playbooks', `${name}.md`);
  return null;
}

/**
 * The part ids in the project's kit state, or null when it has no kit state.
 *
 * **A missing file is not an empty install.** The kit repo itself has no
 * kit state, and its job files are how it says what it carries. A file
 * that is there and unreadable is an empty install: nothing is listed
 * rather than everything.
 */
function kitstateParts(projectRoot) {
  const file = join(projectRoot, '.agents', '.kitstate.json');
  if (!existsSync(file)) return null;
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    return new Set(Object.keys(state?.parts ?? {}));
  } catch {
    return new Set();
  }
}

/** A module is installed when one of its jobs is in this project. */
function moduleInstalled(projectRoot, id, parts) {
  return moduleJobs(id).some((job) => {
    if (parts) return parts.has(job);
    const file = jobFile(projectRoot, job);
    return file !== null && existsSync(file);
  });
}

/** The HUD module ids installed in a project, in switcher order. */
export function installedHudIds(projectRoot) {
  const parts = kitstateParts(projectRoot);
  return HUD_MODULE_IDS.filter((id) => moduleInstalled(projectRoot, id, parts));
}

/**
 * The switcher's rows: every installed module, and the one on screen.
 *
 * @returns {{id: string, pill: string, page: string}[]}
 */
export function installedHudList(projectRoot, current) {
  const ids = new Set(installedHudIds(projectRoot));
  if (CHROME[current]) ids.add(current);
  return HUD_MODULE_IDS.filter((id) => ids.has(id)).map((id) => {
    const chrome = hudChrome(id);
    return { id, pill: chrome.pill, page: chrome.page };
  });
}

/** The title a routine file gives itself, or null. */
function routineFileTitle(projectRoot, name) {
  if (typeof name !== 'string' || !/^[\w.-]+$/.test(name)) return null;
  try {
    return parseFrontmatter(readFileSync(join(projectRoot, 'routines', `${name}.md`), 'utf8')).data?.title ?? null;
  } catch {
    return null;
  }
}

/**
 * A routine's name in words, such as "Social week" for `social-week`.
 *
 * **The slug is for whoever maintains the routine; the title is for the
 * customer.** The routine file's own title is used, so the page and the
 * file agree, and a routine with none is named from its slug.
 */
export function routineTitle(projectRoot, name) {
  const title = routineFileTitle(projectRoot, name);
  if (typeof title === 'string' && title.trim() !== '') return (title.trim().length > 60 ? `${title.trim().slice(0, 59)}…` : title.trim());
  const words = String(name ?? '').replace(/[-_.]+/g, ' ').trim();
  return words === '' ? String(name ?? '') : words[0].toUpperCase() + words.slice(1);
}

/**
 * Every setup question the project's routines ask, by id: the prompt and
 * the help, so a missing answer can be asked for in the routine's own words.
 */
export function routineQuestions(projectRoot) {
  const out = {};
  let names = [];
  try { names = readdirSync(join(projectRoot, 'routines')).filter((name) => name.endsWith('.md') && !/-(?:reference|helpers|skills-required)(?:-\d+)?\.md$/.test(name)); } catch { return out; }
  for (const name of names) {
    try {
      const questions = parseFrontmatter(readFileSync(join(projectRoot, 'routines', name), 'utf8')).data?.questions;
      for (const question of Array.isArray(questions) ? questions : []) {
        if (typeof question?.id === 'string' && typeof question.prompt === 'string' && !out[question.id]) {
          out[question.id] = { prompt: question.prompt, help: typeof question.help === 'string' ? question.help : '' };
        }
      }
    } catch { /* a routine that cannot be read asks nothing */ }
  }
  return out;
}

/** What a routine does, in its own file's words, or null. */
export function routineDescription(projectRoot, name) {
  if (typeof name !== 'string' || !/^[\w.-]+$/.test(name)) return null;
  try {
    const description = parseFrontmatter(readFileSync(join(projectRoot, 'routines', `${name}.md`), 'utf8')).data?.description;
    return typeof description === 'string' && description.trim() ? description.trim() : null;
  } catch {
    return null;
  }
}

/**
 * The HUD a request opens in a project, or null when it names none.
 *
 * **A request that names no module opens the project's own HUD**: the SEO
 * one when the project has search, or else the first module it has, so
 * "luros hud" in a social-only project opens the social HUD.
 *
 * @param {string} words what the person said, or the words after `luros hud`
 * @param {string} projectRoot the project
 * @returns {string|null}
 */
export function resolveHudRequest(words, projectRoot) {
  const asked = hudIntent(words);
  if (asked === null) return null;
  if (asked !== '') return asked;
  const installed = installedHudIds(projectRoot);
  return installed.includes('search') ? 'search' : (installed[0] ?? 'search');
}
