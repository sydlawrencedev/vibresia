/**
 * Re-running a routine that failed, from the HUD (#431).
 *
 * **The HUD was read only by construction, and this is the one thing that
 * changes that.** It read the customer's own files and could not write
 * anything, so a page could not touch a customer's project. A retry
 * button needs the page to be able to ask for one thing: "run that again".
 *
 * **What it can ask for is narrow.** The page names a routine, and the
 * routine has to be one this project has already run — so the page can
 * retry what it is looking at and nothing else. The module comes from the
 * ledger rather than from the page, the project folder comes from the
 * bridge's own list, and the command is the kit's own runner with a fixed
 * shape. **There is no path in anything the page sends.**
 *
 * **The routine still asks a person.** A retry starts the routine; it
 * does not approve anything. Every change the routine makes still goes
 * into a pull request for a human to merge, exactly as it did when the
 * scheduler started it.
 *
 * **The run is not waited for.** A routine runs an AI client and takes
 * minutes, so the retry starts it and the page sees it arrive in the
 * stream on the next poll.
 */

import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readRuns } from '../analytics/ledger.mjs';
import { DEFAULT_ANALYTICS_DIR } from '../analytics/config.mjs';

/** The retries started from the HUD, by project. */
const states = new Map();

/**
 * The last retry started for a project, or null.
 *
 * @param {string} projectRoot the project
 * @returns {object|null}
 */
export function retryState(projectRoot) {
  return states.get(resolve(projectRoot)) ?? null;
}

/**
 * The routines a project has run, and the module each ran under.
 *
 * **This is what the page may ask to retry.** The set comes from the
 * project's own ledger, so it is the work the project has actually done
 * and nothing else.
 *
 * @param {string} projectRoot the project
 * @returns {Map<string, string>} the routine name and its module
 */
export function ranRoutines(projectRoot) {
  const modules = new Map();
  let records;
  try {
    ({ records } = readRuns(join(projectRoot, DEFAULT_ANALYTICS_DIR), { kind: 'routine' }));
  } catch {
    return modules;
  }
  for (const record of records) {
    const module = typeof record.module === 'string' && record.module !== '' ? record.module : null;
    if (module === null) continue;
    modules.set(String(record.name), module);
  }
  return modules;
}

/**
 * Starts a routine again.
 *
 * **The routine file has to be in the project.** The runner reads it from
 * there, so a project without it has nothing to run, and the retry says
 * so rather than failing inside the runner.
 *
 * @param {object} options
 * @param {string} options.projectRoot the project
 * @param {string} options.kitRoot the kit that runs it
 * @param {string} options.routine the routine to run
 * @param {string} options.module the module it runs under
 * @param {Function} [options.spawnImpl] the spawner, for a test
 * @param {number} [options.now] the clock
 * @returns {{started: boolean, message: string, at: string}}
 */
export function startRetry({ projectRoot, kitRoot, routine, module, spawnImpl = spawn, now = Date.now() }) {
  const root = resolve(projectRoot);
  const at = new Date(now).toISOString();
  const runner = join(kitRoot, 'scripts', 'run-served-routine.mjs');
  const routineFile = join(root, 'routines', `${routine}.md`);
  const fail = (message) => {
    states.set(root, { routine, module, state: 'failed', message, at });
    return { started: false, message, at };
  };
  if (!existsSync(runner)) return fail('The kit that runs the routines is not here.');
  if (!existsSync(routineFile)) return fail(`This project has no ${routine}.md to run.`);
  try {
    const child = spawnImpl(process.execPath, [
      runner,
      '--capability', module,
      '--routine', routine,
      '--project', root,
    ], {
      cwd: root,
      detached: true,
      stdio: 'ignore',
    });
    child.unref?.();
    states.set(root, { routine, module, state: 'running', message: 'The routine is running again.', at });
    return { started: true, message: 'The routine is running again.', at };
  } catch (error) {
    return fail(`The routine could not be started: ${error.message}`);
  }
}
