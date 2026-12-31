/**
 * How a project is set up, and which version of the kit it is on (#431).
 *
 * **The HUD used to answer "what is happening" and never "is this even
 * wired up".** A customer looking at a search panel full of "not measured"
 * cannot tell a project that is not set up from one whose measurement
 * broke. So the page carries a setup panel: what is connected, what is
 * missing, which kit version is running, and whether a newer one is
 * published.
 *
 * **A check is a sentence about the project, never about a file.** Each one
 * says what is working, or what is not and what to do about it. A check
 * that could not be read says so; it never says "fine".
 *
 * **The version is the one that is running, and the one that is published.**
 * The project records the version it was set up with, which is a different
 * thing: a project set up in November and served by a kit from December
 * is not out of date, it is simply running a newer kit than it was set up
 * with. Both are shown, and the update check compares the running kit with
 * the published one.
 */

import { existsSync, readFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

import { readRuns } from '../analytics/ledger.mjs';
import { DEFAULT_ANALYTICS_DIR } from '../analytics/config.mjs';
import { readKitstate } from './kitstate.mjs';
import { readRecordedAnswers, projectSite } from './project-answers.mjs';
import { repairPanel, fixPlan } from './hud-fix.mjs';

/**
 * Whether this machine has connected Search Console.
 *
 * **The connection key lives on this computer, not in the project.** The
 * key is in the machine's own Luros store, and the figures are in the
 * project, in the export the harvest writes. A reader who has connected
 * it and not exported it yet is told exactly that, rather than being told
 * Search Console is not connected when it is.
 *
 * **The path is the same rule `scripts/connect-google.mjs` uses**, and a
 * test holds the two together, because a rule in two places is a rule
 * that will drift.
 *
 * @param {NodeJS.ProcessEnv} [env] the environment to read
 * @returns {boolean}
 */
export function searchConsoleConnected(env = process.env) {
  const base = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() !== ''
    ? env.XDG_CONFIG_HOME
    : join(env.HOME || homedir(), '.config');
  try {
    const store = JSON.parse(readFileSync(join(base, 'luros', 'analytics.json'), 'utf8'));
    const key = store?.LUROS_SEARCH_CONSOLE_KEY;
    return typeof key === 'string' && key.trim() !== '';
  } catch {
    // **A store that cannot be read is a machine with no connection**,
    // which is what the panel said before this was read at all.
    return false;
  }
}

/**
 * The names the setup phases are shown under.
 *
 * **The record's own names, said plainly.** A phase id is written for a
 * machine; the page is written for a person.
 */
const PHASE_LABELS = Object.freeze({
  'initial-audit': 'The first audit',
  'playbooks-run': 'The playbooks',
  'routine-first-runs': 'The first runs',
  'routines-scheduled': 'The schedules',
  onboarding: 'The setup',
});

/**
 * What has run, and when.
 *
 * **Two sources, because they answer two questions.** The setup record
 * says whether the project was set up at all — the first audit, the
 * playbooks, the first runs, the schedules. The run ledger says when each
 * routine last ran and how it went, which is the truth about the work
 * rather than about the setup.
 *
 * @param {string} projectRoot the project
 * @returns {{phases: object[], runs: object[]}}
 */
export function historyPanel(projectRoot) {
  return { phases: setupPhases(projectRoot), runs: routineHistory(projectRoot) };
}

/**
 * The setup phases, as the project's own setup record has them.
 *
 * **A record that is not there proves nothing,** so a project with no
 * setup record gets no phases rather than a list of things it did not do.
 */
function setupPhases(projectRoot) {
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(join(projectRoot, '.luros', 'setup-progress.json'), 'utf8'));
  } catch {
    return [];
  }
  const steps = Array.isArray(parsed?.steps) ? parsed.steps : [];
  return steps
    .filter((step) => step !== null && typeof step === 'object' && typeof step.id === 'string')
    .map((step) => ({
      id: step.id,
      label: PHASE_LABELS[step.id] ?? step.id,
      status: typeof step.status === 'string' ? step.status : 'pending',
      evidence: Array.isArray(step.evidence) ? step.evidence.length : 0,
      at: typeof parsed.updated_at === 'string' ? parsed.updated_at : null,
    }));
}

/**
 * Every routine the project has run, with the last run and how it went.
 *
 * **The ledger is the truth about the work.** A routine that has never
 * run is not in it, so the list is what has happened rather than what was
 * supposed to happen.
 */
function routineHistory(projectRoot) {
  let records;
  try {
    ({ records } = readRuns(join(projectRoot, DEFAULT_ANALYTICS_DIR)));
  } catch {
    return [];
  }
  const latest = new Map();
  for (const record of records) {
    const name = String(record?.name ?? '');
    if (name === '') continue;
    const at = String(record.ended_at ?? record.started_at ?? '');
    const found = latest.get(name);
    if (found === undefined || at > found.at) {
      latest.set(name, {
        name,
        at,
        status: ['deferred', 'skipped'].includes(record.outcome) ? record.outcome : record.status === 'completed' ? 'completed' : record.status === 'failed' ? 'failed' : 'cancelled',
      });
    }
  }
  return [...latest.values()].sort((a, b) => b.at.localeCompare(a.at));
}

/**
 * Where the kit is published, unless the user says otherwise.
 *
 * **The same answer `scripts/source.mjs` gives.** The HUD runs inside a
 * customer project, which does not carry the kit's own downloader, so the
 * one address it needs is written here. A test holds the two together,
 * because a rule in two places is a rule that will drift.
 */
export const DEFAULT_SOURCE = 'https://luros.app';

/**
 * The source to use: the environment, then the default.
 *
 * @param {NodeJS.ProcessEnv} [env] the environment to read
 * @returns {string}
 */
export function resolveSource(env = process.env) {
  const chosen = env.LUROS_SOURCE ?? env.BOILERPLATE_SOURCE ?? DEFAULT_SOURCE;
  return String(chosen).replace(/\/+$/, '');
}

/**
 * The version of the kit on disk.
 *
 * **The kit's own package.json.** A published kit names its version
 * there, and that is the version the customer's computer is running.
 *
 * @param {string} kitRoot the kit's folder
 * @returns {string|null}
 */
export function kitVersionAt(kitRoot) {
  try {
    const pkg = JSON.parse(readFileSync(join(kitRoot, 'package.json'), 'utf8'));
    return typeof pkg.version === 'string' && pkg.version !== '' ? pkg.version : null;
  } catch {
    return null;
  }
}

/**
 * The manifest the host is publishing.
 *
 * **A short timeout and no answer is no answer.** The page asks for this
 * in the background and says "checking" until one comes back; it never
 * waits for it and never guesses.
 *
 * @param {string} [source] where the kit is published
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<object|null>}
 */
export async function publishedKitManifest(source = resolveSource(), { timeoutMs = 2500 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(`${source}/manifest.json`, {
      signal: controller.signal,
      headers: { accept: 'application/json' },
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * The version the host is publishing.
 *
 * @param {string} [source] where the kit is published
 * @param {{timeoutMs?: number}} [options]
 * @returns {Promise<string|null>}
 */
export async function publishedKitVersion(source = resolveSource(), { timeoutMs = 2500 } = {}) {
  const manifest = await publishedKitManifest(source, { timeoutMs });
  const version = manifest?.kit?.version;
  return typeof version === 'string' && version !== '' ? version : null;
}

/** How long one check's detail is, in characters. */
const MAX_DETAIL = 220;

/**
 * The setup panel for one project.
 *
 * @param {string} projectRoot the project
 * @param {object} [options]
 * @param {string|null} [options.kitVersion] the kit running the HUD
 * @param {string|null} [options.published] the newest published kit
 * @param {object|null} [options.gsc] the Search Console snapshot, or null
 * @param {object|null} [options.aiVisibility] the AI visibility panel
 * @param {object|null} [options.schedule] the routines panel
 * @param {Array<object>} [options.runners] the tools that run the routines
 * @param {object|null} [options.repo] the repository panel
 * @param {object|null} [options.state] the project's state file
 * @returns {object} the panel
 */
export function setupPanel(projectRoot, {
  kitVersion = null,
  published = null,
  publishedParts = null,
  gsc = null,
  gscConnected = false,
  aiVisibility = null,
  schedule = null,
  runners = [],
  repo = null,
  state = null,
  label = 'search',
  module = false,
  // **The repairs, when the caller has them.** A caller that does not
  // pass them gets the project's own record, which is where they live.
  repairs = null,
} = {}) {
  const answers = { ...state?.answers, ...readRecordedAnswers(projectRoot) };
  const knownState = { ...state, answers };
  const checks = module
    // **A module's setup is its own.** Search Console and the AI visibility
    // check are the search module's inputs, so another module's setup does
    // not carry them.
    ? [setupCheck(state, answers), siteCheck(knownState, label), ...workChecks(projectRoot, schedule, runners, label), githubCheck(repo)]
    : [setupCheck(state, answers), siteCheck(knownState, label), categoryCheck(answers), gscCheck(gsc, gscConnected), aiVisibilityCheck(aiVisibility), ...workChecks(projectRoot, schedule, runners, label), githubCheck(repo)];
  const version = projectKitVersion(projectRoot) ?? kitVersion;
  const project = state?.version ?? null;
  const installation = installationKind(projectRoot);
  const panel = {
    kit_version: version,
    hud_version: kitVersion,
    installation,
    fields: { site_url: answers.site_url || answers.product_url || '', product_category: answers.product_category || '' },
    project_version: typeof project === 'string' && project !== '' ? project : null,
    published_version: typeof published === 'string' && published !== '' ? published : null,
    update_available: installation === 'managed' && updateAvailable(version, published),
    // **What the published kit has that this project does not.** A version
    // number is not the files, so the parts are compared as well.
    behind: behindParts(projectRoot, publishedParts),
    checks,
    ready: checks.filter((check) => check.state === 'ready').length,
    attention: checks.filter((check) => check.state === 'attention').length,
    // **What the repairs did.** The record is in the project, so it is
    // there after a refresh and after a restart, and a repair that failed
    // is still said to have failed.
    repairs: Array.isArray(repairs) ? repairs : repairPanel(projectRoot),
    // **What has run, and when.** The setup record says whether the audit
    // and the playbooks were done; the ledger says when each routine last
    // ran and how it went.
    history: historyPanel(projectRoot),
  };
  if (checks.some(check => check.id === 'ai_visibility' && check.state === 'attention')) {
    panel.repairs = panel.repairs.map(repair => repair.id === 'ai_visibility' && repair.state === 'done' ? { ...repair, state: 'needs_input', detail: 'The previous check finished without recording a measurement. Read its report for the missing inputs.' } : repair);
  }
  panel.repairs = panel.repairs.map(repair => {
    if (repair.id !== 'update') return repair;
    if (installation !== 'managed') return { ...repair, state: 'not_applicable', detail: 'This project has no customer kit to refresh. Source checkouts use Git; served routines use the HUD kit.' };
    if (repair.state === 'failed') {
      try {
        const log = readFileSync(join(projectRoot, '.luros/logs/repair-update.log'), 'utf8');
        if (/sync: refreshed \d+ file/.test(log) && !/sync: nothing was written/.test(log)) return { ...repair, state: 'needs_review', detail: `Managed files were refreshed and local changes preserved. ${log.match(/sync: kept \d+ file[^\n]*/)?.[0] || 'Review the preserved files before replacing them.'}` };
      } catch {}
    }
    return repair;
  });
  panel.fixes = fixPlan(panel);
  return panel;
}

export function installationKind(root) {
  try {
    const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'));
    if (pkg.name === 'luros' && existsSync(join(root, 'bin', 'luros.mjs'))) return 'checkout';
  } catch {}
  if (existsSync(join(root, '.agents', '.kitstate.json'))) return 'managed';
  return 'served';
}

/**
 * The version of the kit installed in the project.
 *
 * **The install record is the truth.** The kitstate says which kit was
 * written into this project, and when. The project's own `package.json`
 * is not that: in a customer's project it is the customer's own package,
 * and its version is theirs.
 */
export function projectKitVersion(projectRoot) {
  const state = readKitstate(projectRoot);
  if (typeof state?.kit_version === 'string' && state.kit_version !== '') return state.kit_version;
  try {
    const pkg = JSON.parse(readFileSync(join(projectRoot, 'package.json'), 'utf8'));
    // **The kit's own package.json, and only that.** A customer's package
    // is the customer's, and its version says nothing about Luros.
    if (pkg?.name === 'luros' && typeof pkg.version === 'string' && pkg.version !== '') return pkg.version;
  } catch {
    // A project with no package.json is not a project with no kit.
  }
  try {
    const manifest = JSON.parse(readFileSync(join(projectRoot, 'manifest.json'), 'utf8'));
    if (typeof manifest?.kit?.version === 'string' && manifest.kit.version !== '') return manifest.kit.version;
  } catch {
    // Not every project carries the kit's manifest.
  }
  return null;
}

/**
 * The parts a project has, and the version of each.
 *
 * **The install record is the record of what it has.** It says which parts
 * were written into this project and which version of each, with the hash
 * of the files. A project that has no install record has no parts it can
 * be said to have.
 *
 * @param {string} projectRoot the project
 * @returns {Record<string, {version: string, title: string}>|null} null when the project carries no record
 */
export function projectParts(projectRoot) {
  let state = null;
  try {
    state = readKitstate(projectRoot);
  } catch {
    state = null;
  }
  const installed = state?.parts && typeof state.parts === 'object' ? state.parts : null;
  if (installed !== null) {
    const out = {};
    for (const [id, part] of Object.entries(installed)) {
      if (!part || typeof part !== 'object') continue;
      out[id] = { version: typeof part.version === 'string' ? part.version : '', title: id };
    }
    return out;
  }
  let parsed = null;
  try {
    parsed = JSON.parse(readFileSync(join(projectRoot, 'manifest.json'), 'utf8'));
  } catch {
    return null;
  }
  const parts = parsed?.parts;
  if (parts === null || typeof parts !== 'object') return null;
  const out = {};
  for (const [id, part] of Object.entries(parts)) {
    if (!part || typeof part !== 'object') continue;
    out[id] = { version: typeof part.version === 'string' ? part.version : '', title: typeof part.title === 'string' ? part.title : id };
  }
  return out;
}

/**
 * What the published kit has that this project does not, or has older.
 *
 * **A version number is not the files.** A part is a set of files, and the
 * published kit can carry a part this project has never had, or a newer
 * one. The comparison is on the parts themselves, so a project that is
 * behind says which parts it is behind on.
 *
 * @param {string} projectRoot the project
 * @param {Record<string, object>|null} published the published kit's parts
 * @returns {Array<{id: string, title: string, state: 'missing'|'older'}>}
 */
export function behindParts(projectRoot, published) {
  const mine = projectParts(projectRoot);
  if (mine === null || published === null || typeof published !== 'object') return [];
  const out = [];
  for (const [id, part] of Object.entries(published)) {
    if (!part || typeof part !== 'object') continue;
    const have = mine[id];
    if (have === undefined) {
      out.push({ id, title: typeof part.title === 'string' ? part.title : id, state: 'missing' });
    } else if (typeof part.version === 'string' && part.version !== '' && have.version !== part.version) {
      out.push({ id, title: typeof part.title === 'string' ? part.title : id, state: 'older' });
    }
  }
  return out;
}

/**
 * Whether a newer kit is published.
 *
 * **The comparison is on the numbers, not on the strings.** "1.9.0" is
 * older than "1.10.0", and a string comparison would say the opposite.
 */
export function updateAvailable(version, published) {
  if (typeof version !== 'string' || typeof published !== 'string') return false;
  const mine = version.split('.').map((part) => Number.parseInt(part, 10));
  const theirs = published.split('.').map((part) => Number.parseInt(part, 10));
  if (mine.length === 0 || theirs.length === 0) return false;
  if (mine.some((part) => !Number.isFinite(part)) || theirs.some((part) => !Number.isFinite(part))) return false;
  for (let index = 0; index < Math.max(mine.length, theirs.length); index += 1) {
    const a = mine[index] ?? 0;
    const b = theirs[index] ?? 0;
    if (a !== b) return b > a;
  }
  return false;
}

/** Whether Luros was set up in this project, and when. */
function setupCheck(state, answers = {}) {
  if ((answers.site_url || answers.product_url) && answers.product_category) return check('setup', 'Project set up', 'ready', state?.setUp ? `Luros was set up in this project on ${state.setUp}.` : 'The project website and product description are recorded.');
  if (state === null) {
    // **No state file is a finding, not a gap.** The file's absence is
    // what says the project was never set up.
    return check('setup', 'Project set up', 'attention', 'Luros has not been set up in this project yet.');
  }
  const when = typeof state.setUp === 'string' ? state.setUp : null;
  if (when === null) {
    return check('setup', 'Project set up', 'attention', 'Luros has not been set up in this project yet.');
  }
  return check('setup', 'Project set up', 'ready', `Luros was set up in this project on ${when}.`);
}

/** The site the project works on. */
function siteCheck(state, label = 'search') {
  const answers = state?.answers ?? null;
  const raw = typeof answers?.site_url === 'string' && answers.site_url.trim() !== ''
    ? answers.site_url
    : (typeof answers?.product_url === 'string' && answers.product_url.trim() !== '' ? answers.product_url : null);
  const url = raw === null ? null : raw.trim();
  if (url === null || url === '') {
    return check('site', 'Site', 'attention', `This project has not said which site it works on, so the ${label} work has nowhere to go.`);
  }
  return check('site', 'Site', 'ready', `This project works on ${url}.`);
}

/**
 * Search Console, and the export the harvest writes.
 *
 * **Connected and exported are two different things.** The connection key
 * lives on this computer, in the machine's own Luros store, and the
 * figures live in the project, in the export the harvest writes. A reader
 * who has connected it and not exported it yet is told exactly that, and
 * not that Search Console is not connected when it is.
 */
function gscCheck(gsc, connected = false) {
  if (gsc === null) {
    return connected
      ? { ...check('gsc', 'Search Console', 'attention', 'Search Console is connected, and it has not exported its figures yet, so there is nothing to measure.'), connected: true }
      : { ...check('gsc', 'Search Console', 'attention', 'Search Console is not connected yet, so there are no clicks or impressions to measure.'), connected: false };
  }
  const when = typeof gsc.snapshot?.generated_at === 'string' ? gsc.snapshot.generated_at : null;
  return check('gsc', 'Search Console', 'ready', when === null
    ? 'Search Console is connected and has exported its figures.'
    : `Search Console is connected, and last exported on ${when.slice(0, 10)}.`);
}

function categoryCheck(answers) {
  return answers.product_category
    ? check('category', 'Product description', 'ready', answers.product_category)
    : check('category', 'Product description', 'attention', 'Describe what this product does in a buyer’s words. The AI visibility check uses it to choose relevant questions.');
}

/** The AI visibility check and its prompts. */
function aiVisibilityCheck(panel) {
  if (panel === null || panel.unavailable) {
    return check('ai_visibility', 'AI visibility', 'attention', 'The AI visibility check has not recorded a measured run yet, so nothing can be said about how the assistants answer.');
  }
  const date = typeof panel.date === 'string' ? panel.date : null;
  return check('ai_visibility', 'AI visibility', 'ready', date === null
    ? 'The AI visibility check has measured a run.'
    : `The AI visibility check measured a run on ${date}.`);
}

/**
 * The three things a founder asks about first: are the routines set up,
 * have the audits run, and have the playbooks run.
 *
 * **Each answer comes from the truth about the work.** The routines are in
 * the project and on a schedule, which the kit knows for certain. The audit
 * is a routine that has run, which the ledger knows. The playbooks produce
 * outputs the kit does not name, so only the setup record can say whether
 * they have run — and without it the page says so rather than saying
 * "fine".
 *
 * @param {string} projectRoot the project
 * @param {object} schedule the routines panel
 * @param {Array<object>} runners the tools that run the routines
 * @param {string} label the module, in words
 * @returns {Array<object>} the checks
 */
function workChecks(projectRoot, schedule, runners, label) {
  const items = Array.isArray(schedule?.items) ? schedule.items : [];
  const phases = setupPhases(projectRoot);
  const phase = (id) => phases.find((step) => step.id === id) ?? null;
  return [
    routinesCheck(items, runners, label),
    auditsCheck(phase('initial-audit'), items, label),
    playbooksCheck(phase('playbooks-run')),
  ];
}

/** The routines: in the project, and on a schedule. */
function routinesCheck(items, runners, label) {
  const scheduled = items.filter((item) => item.cadence).length;
  const tools = Array.isArray(runners) ? runners.length : 0;
  if (items.length === 0 && tools === 0) {
    return check('schedule', 'Routines set up', 'attention', `No ${label} routine is in this project, so nothing will run on its own.`);
  }
  if (scheduled === 0 && tools > 0) {
    return check('schedule', 'Routines set up', 'ready', `Another tool runs this project's routines: ${runners.map((runner) => runner.name).join(', ')}.`);
  }
  if (scheduled < items.length) {
    const missing = items.filter((item) => !item.cadence).map((item) => item.name);
    return check('schedule', 'Routines set up', 'attention', `These routines have no schedule: ${missing.join(', ')}.`);
  }
  return check('schedule', 'Routines set up', 'ready', `${scheduled} of ${items.length} ${label} routines are set up and scheduled.`);
}

/** Has the audit run? */
function auditsCheck(phase, items, label) {
  if (phase !== null) {
    return phase.status === 'complete'
      ? check('audits', 'Audits have been run', 'ready', 'The setup record says the first audit has been run.')
      : check('audits', 'Audits have been run', 'attention', 'The setup record says the first audit has not been run yet.');
  }
  const audits = items.filter((item) => /audit/.test(item.name));
  if (audits.length === 0) {
    return check('audits', 'Audits have been run', 'unknown', `This project has no setup record, and no ${label} routine is an audit, so Luros cannot say whether the audits have been run.`);
  }
  const named = (list) => list.map((item) => item.title || item.name).join(' and ');
  // **A routine with no status has not run.** The panel always says; a
  // fixture or an old record that does not is not a run.
  const status = (item) => (typeof item.last_status === 'string' ? item.last_status : 'never run');
  const never = audits.filter((item) => status(item) === 'never run');
  const failed = audits.filter((item) => status(item) === 'failed');
  const ran = audits.filter((item) => status(item) === 'completed');
  if (never.length > 0) {
    return check('audits', 'Audits have been run', 'attention', `The ${named(never)} ${never.length === 1 ? 'has' : 'have'} not run yet.`);
  }
  if (failed.length > 0) {
    return check('audits', 'Audits have been run', 'attention', `The ${named(failed)} ran and failed. The gate says why.`);
  }
  if (ran.length !== audits.length) {
    return check('audits', 'Audits have been run', 'unknown', `Luros cannot say whether the ${named(audits)} ${audits.length === 1 ? 'has' : 'have'} run.`);
  }
  return check('audits', 'Audits have been run', 'ready', `The ${named(audits)} ${audits.length === 1 ? 'has' : 'have'} run.`);
}

/** Have the playbooks run? */
function playbooksCheck(phase) {
  if (phase === null) {
    return check('playbooks', 'Playbooks have been run', 'unknown', 'This project has no setup record, so Luros cannot say whether the playbooks have been run.');
  }
  const evidence = phase.evidence > 0 ? ` ${phase.evidence} output${phase.evidence === 1 ? '' : 's'} recorded.` : '';
  return phase.status === 'complete'
    ? check('playbooks', 'Playbooks have been run', 'ready', `The setup record says the playbooks have run.${evidence}`)
    : check('playbooks', 'Playbooks have been run', 'attention', 'The setup record says the playbooks have not run yet.');
}

/** The repository, and whether it can be read. */
function githubCheck(repo) {
  if (repo === null || repo.remote !== true) {
    return check('github', 'GitHub', 'unknown', 'This project has no GitHub remote, so there are no issues or pull requests to show.');
  }
  if (repo.open_issues === null && repo.open_pull_requests === null) {
    return check('github', 'GitHub', 'unknown', 'GitHub counts are being checked or could not be read. This does not mean you are signed out.');
  }
  return check('github', 'GitHub', 'ready', `The repository is on GitHub: ${repo.open_issues} open issues and ${repo.open_pull_requests} open pull requests.`);
}

/** One check, in the shape the page draws. */
function check(id, label, state, detail) {
  return { id, label, state, detail: clip(detail, MAX_DETAIL) };
}

/** A string cut to a length. */
function clip(text, limit) {
  const value = String(text);
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * Whether the project carries a state file at all.
 *
 * @param {string} projectRoot the project
 * @returns {boolean}
 */
export function hasState(projectRoot) {
  return existsSync(join(projectRoot, '.luros.md'));
}
