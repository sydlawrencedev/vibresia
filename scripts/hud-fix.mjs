/**
 * Fixing what the setup screen says is broken (#431, #532).
 *
 * **The setup screen says what is missing, so the page should be able to
 * go and fix it.** A person reading "3 to fix" should not have to open a
 * terminal and remember three commands.
 *
 * **Each gap has one repair, and the repair is the kit's own.** The
 * schedules are installed by the kit's installer; the Google connection is
 * made by the kit's connect script; a routine that has never run is
 * started the way the retry starts one. Nothing here is a new mechanism:
 * it is the kit's commands, run from the page.
 *
 * **What the person has to do stays with the person.** A project that has
 * not said which site it works on, and a project that has not been set
 * up, need an answer from the person who knows. The button says so rather
 * than guessing.
 *
 * **Nothing waits.** A Google sign-in takes ten minutes and a routine
 * takes minutes, so every repair is started and the page is told what
 * was started. The screen shows the result on the next poll.
 *
 * **A repair that fails says so, and says it again tomorrow.** The first
 * version of this started the repairs and threw their exit codes away: a
 * repair that refused in under a second left the page saying "3 started"
 * and the HUD saying "3 to fix" for ever. Each repair now runs through
 * the kit's own runner, which records what happened in the project, and
 * the setup panel reads that record.
 */

import { spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, readdirSync, renameSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readRecordedAnswers } from './project-answers.mjs';
import { readState } from './state-file.mjs';

/**
 * The repairs, and what each one needs.
 *
 * **The kind is the answer to "can this be done without me?"** Automatic
 * means the kit can do it now. A person means it needs an answer or a
 * click from the person who has it.
 */
export const FIXES = Object.freeze({
  ai_accounts: { kind: 'automatic', label: 'Sign in to AI assistants', detail: 'Opens a browser so you can sign in to Claude and Perplexity.' },
  update: { kind: 'automatic', label: 'Update Luros in this project', detail: 'Refreshes managed files while preserving local edits.' },
  setup: { kind: 'person', label: 'The project has not been set up', detail: 'It needs the answers the setup asks for, and only the person who knows them can give them.' },
  category: { kind: 'person', label: 'Describe the product', detail: 'Save a product description in the setup form before measuring AI visibility.' },
  audits: { kind: 'automatic', label: 'Run the search audit', detail: 'Checks the selected project’s site and drafts findings for review; does not change or publish the site.' },
  site: { kind: 'person', label: 'The project has not said which site it works on', detail: 'The setup asks for the site, and the search work has nowhere to go without it.' },
  gsc: { kind: 'automatic', label: 'Connect Search Console', detail: 'A Google sign-in opens in your browser. The access is read-only, and nothing is uploaded to Luros.' },
  gsc_export: { kind: 'automatic', label: 'Export Search Console figures', detail: 'Reads the last 28 days of clicks and impressions into this project.' },
  ai_visibility: { kind: 'automatic', label: 'Run the AI visibility check once', detail: 'The check measures how the assistants answer. It reads the site and writes a report; it does not change the site.' },
  schedule: { kind: 'automatic', label: 'Install the missing schedules', detail: 'The kit’s own installer writes the triggers, so the routines run on their own.' },
});

/** Where a project keeps its Search Console exports. */
export function gscExportsDir(projectRoot) {
  const answer = readRecordedAnswers(projectRoot).ops_dir;
  const ops = join(resolve(projectRoot), typeof answer === 'string' && answer.trim() !== '' ? answer.trim() : 'ops');
  return join(ops, 'seo', 'pulse', 'exports');
}

/** Where the record of what each repair did lives, inside the project. */
export function repairsDir(projectRoot) {
  return join(resolve(projectRoot), '.luros', 'repairs');
}

/** Where the log of a repair lives, inside the project. */
export function repairLogPath(projectRoot, id) {
  return join(resolve(projectRoot), '.luros', 'logs', `repair-${repairName(id)}.log`);
}

/** The name a gap's record and log are filed under. */
export function repairName(id) {
  return String(id ?? 'repair').replace(/[^\w.-]+/g, '-').slice(0, 60) || 'repair';
}

/**
 * The repairs the project has had, newest first.
 *
 * **A record that cannot be read is no record.** A project whose file is
 * broken gets an empty list rather than an error, because the setup panel
 * has to draw something.
 *
 * @param {string} projectRoot the project
 * @returns {Array<object>} the repairs
 */
export function readRepairs(projectRoot) {
  let names = [];
  try {
    names = readdirSync(repairsDir(projectRoot));
  } catch {
    return [];
  }
  const repairs = [];
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const repair = JSON.parse(readFileSync(join(repairsDir(projectRoot), name), 'utf8'));
      if (repair && typeof repair.id === 'string') repairs.push(repair);
    } catch {
      // **A record that cannot be read is no record.**
    }
  }
  return repairs.sort((a, b) => String(b.at ?? '').localeCompare(String(a.at ?? '')));
}

/**
 * Records what one repair did.
 *
 * **One file for one repair.** Three repairs started at once each wrote
 * the same record, and the last one to write won: two of the three repairs
 * were lost, and the panel showed one of them for ever. A file each is
 * the way to keep all three.
 *
 * @param {string} projectRoot the project
 * @param {object} record what happened
 * @returns {Array<object>} the repairs, newest first
 */
export function writeRepair(projectRoot, record) {
  const dir = repairsDir(projectRoot);
  mkdirSync(dir, { recursive: true });
  const file = join(dir, `${repairName(record?.id)}.json`);
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify({ ...record, at: record?.at ?? new Date().toISOString() }, null, 2)}\n`);
  renameSync(temp, file);
  return readRepairs(projectRoot);
}

/**
 * The repairs the setup panel needs, in the shape the page draws.
 *
 * **A repair that is running is running, and a repair that failed is
 * said in the words the command said.** The message is the reason the
 * command gave, so the reader can act on it rather than guess.
 *
 * @param {string} projectRoot the project
 * @returns {Array<{id: string, label: string, state: string, detail: string, at: string|null}>}
 */
export function repairPanel(projectRoot) {
  return readRepairs(projectRoot).map((repair) => ({
    id: String(repair.id),
    label: typeof repair.label === 'string' ? repair.label : repair.id,
    state: ['running', 'done', 'needs_input', 'needs_review'].includes(repair.state) ? repair.state : 'failed',
    run_id: typeof repair.run_id === 'string' ? repair.run_id : null,
    detail: typeof repair.detail === 'string' ? repair.detail : '',
    at: typeof repair.at === 'string' ? repair.at : null,
  }));
}

/**
 * The repairs the setup screen needs, in the order they should be done.
 *
 * @param {object} setup the setup panel
 * @returns {object[]} the repairs
 */
export function fixPlan(setup) {
  const checks = Array.isArray(setup?.checks) ? setup.checks : [];
  if (setup?.update_available) return [{ id: 'update', ...FIXES.update }];
  const needsSite = checks.some(c => c.id === 'site' && c.state === 'attention');
  const needsCategory = checks.some(c => c.id === 'category' && c.state === 'attention');
  return checks
    .filter((check) => check?.state === 'attention')
    .map((check) => {
      if ((needsSite && ['gsc', 'ai_visibility', 'audits'].includes(check.id)) || (needsCategory && check.id === 'ai_visibility')) {
        return { id: check.id, kind: 'person', label: check.label, detail: needsSite ? 'Save the project website first.' : 'Save the product description first.' };
      }
      const stopped = setup.repairs?.find(repair => repair.id === check.id && repair.detail === 'three_failed_attempts');
      if (stopped && ['ai_visibility', 'audits'].includes(check.id)) return { id: check.id, kind: 'person', action: 'resume', label: check.label, detail: 'The routine stopped after three failed attempts. Review and retry it once.' };
      // **Already connected means export, not sign in again.** A machine that
      // already holds the Search Console key has not exported its figures for
      // this project yet; reopening Google's sign-in page loops forever.
      if (check.id === 'gsc' && check.connected === true) {
        const fix = FIXES.gsc_export;
        return { id: check.id, action: 'export', label: fix.label, detail: fix.detail, kind: fix.kind };
      }
      const fix = FIXES[check.id] ?? { kind: 'person', label: check.label, detail: check.detail };
      return { id: check.id, label: fix.label, detail: fix.detail, kind: fix.kind };
    });
}

/**
 * Starts the repairs that can be started.
 *
 * **The command is the kit's own and its shape is fixed.** The page names
 * no command, no path and no argument: the gap decides.
 *
 * **Each repair runs through the kit's runner**, so its exit code and its
 * words are recorded in the project and the setup panel can say what
 * happened. The runner is the kit's own command as well, so the bridge
 * still starts nothing but the kit's commands.
 *
 * @param {object} options
 * @param {string} options.projectRoot the project
 * @param {string} options.kitRoot the kit
 * @param {object[]} options.plan the repairs
 * @param {string|null} [options.capability] the capability the routines run under
 * @param {string|null} [options.site] the site the project works on
 * @param {Function} [options.spawnImpl] the spawner, for a test
 * @param {number} [options.now] the clock
 * @returns {{started: object[], needs_you: object[], failed: object[]}}
 */
export function startFixes({ projectRoot, kitRoot, plan, capability = null, site = null, spawnImpl = spawn, now = Date.now() }) {
  const root = resolve(projectRoot);
  const started = [];
  const needs_you = [];
  const failed = [];
  const running = [];
  for (const fix of plan) {
    if (fix.kind === 'person') {
      needs_you.push(fix);
      continue;
    }
    const existing = readRepairs(root).find(repair => repair.id === fix.id && repair.state === 'running');
    if (existing) {
      let alive = false;
      if (Number.isInteger(existing.pid)) { try { process.kill(existing.pid, 0); alive = true; } catch {} }
      else alive = now - Date.parse(existing.at) < 120000;
      if (alive) { running.push(fix); continue; }
    }
    const command = commandFor(fix, { root, kitRoot, capability, site });
    if (command === null) {
      failed.push({ ...fix, message: 'That repair needs something this project does not have.' });
      continue;
    }
    try {
      writeRepair(root, { id: fix.id, label: fix.label, state: 'running', detail: 'Starting the repair.', at: new Date(now).toISOString() });
      const child = spawnImpl(process.execPath, runnerArgs({ root, kitRoot, fix, command }), {
        cwd: root,
        detached: true,
        stdio: 'ignore',
      });
      child.unref?.();
      started.push({ ...fix, at: new Date(now).toISOString() });
    } catch (error) {
      writeRepair(root, { id: fix.id, label: fix.label, state: 'failed', detail: error.message, at: new Date(now).toISOString() });
      failed.push({ ...fix, message: `It could not be started: ${error.message}` });
    }
  }
  return { started, needs_you, failed, running };
}

/**
 * The command that runs one repair and records what happened.
 *
 * **The runner is the kit's own script**, so the bridge starts nothing but
 * the kit's commands, and the repair's own command is the kit's command
 * too.
 *
 * @param {object} options
 * @param {string} options.root the project
 * @param {string} options.kitRoot the kit
 * @param {object} options.fix the gap
 * @param {{args: string[]}} options.command the repair's command
 * @returns {string[]} the arguments
 */
export function runnerArgs({ root, kitRoot, fix, command }) {
  return [
    join(kitRoot, 'scripts', 'run-repair.mjs'),
    '--project', root,
    '--id', fix.id,
    '--label', fix.label,
    '--',
    ...command.args,
  ];
}

/**
 * The command for one repair.
 *
 * @param {string} id the gap
 * @param {object} context the project, the kit, the capability and the site
 * @returns {{args: string[]}|null}
 */
function commandFor(fix, { root, kitRoot, capability, site }) {
  const id = typeof fix === 'string' ? fix : fix?.id;
  if (id === 'ai_accounts') return { args: [join(kitRoot, 'scripts', 'assistant-browser.mjs'), '--sign-in', '--json'] };
  if (id === 'update') return { args: [join(kitRoot, 'scripts', 'update-project.mjs'), '--target', root] };
  if (id === 'schedule') {
    const installer = join(kitRoot, 'scripts', 'install-schedules.mjs');
    if (!existsSync(installer)) return null;
    if (capability === null) {
      // **The kit's own routines are the kit's own schedules.** Without a
      // capability the installer still knows what this project runs, and
      // it needs the kit's own folder to read them from.
      return { args: [installer, '--own-routines', '--project', root, '--kit-root', kitRoot] };
    }
    return { args: [installer, '--capability', capability, '--project', root] };
  }
  if (id === 'gsc') {
    const outDir = gscExportsDir(root);
    if (fix?.action === 'export') {
      const exporter = join(kitRoot, 'docs', 'ops', 'seo', 'pulse', 'gsc-export.js');
      if (!existsSync(exporter)) return null;
      return { args: [exporter, '--days', '28', '--name', 'gsc-28d', '--out-dir', outDir, ...(site ? ['--project-site', site] : [])] };
    }
    const connect = join(kitRoot, 'scripts', 'connect-google.mjs');
    if (!existsSync(connect)) return null;
    return { args: [connect, ...(site === null ? [] : ['--site', site]), '--export-dir', outDir] };
  }
  if (id === 'ai_visibility' || id === 'audits') {
    const runner = join(kitRoot, 'scripts', 'run-served-routine.mjs');
    if (!existsSync(runner) || capability === null) return null;
    return { args: [runner, '--capability', capability, '--routine', id === 'audits' ? 'seo-audit' : 'ai-visibility-check', '--project', root, ...(id === 'audits' ? ['--report-only'] : [])] };
  }
  return null;
}
