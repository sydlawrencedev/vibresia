/**
 * What the SEO / GEO HUD on luros.app may see of one project (#431).
 *
 * **An allowlist, not a pass-through.** The page on luros.app draws a
 * customer's own numbers, read through the local HUD bridge. Everything it
 * receives is built here, field by field, from the project's existing
 * readers. Nothing is copied across whole: no raw routine log, no audit
 * line, nothing from another module. A test pins the exact keys, so a new
 * field is a deliberate change. Two things are read from a file, and only
 * when the reader asks for them: a run's report, named by the run's id, and
 * the agents' lessons. Neither takes a path from the page.
 *
 * **A number nobody measured says so.** Each panel is either measured values
 * with their dates, or `{ unavailable: "<plain sentence>" }`. The sentences
 * are written for a customer who is not technical, and never name a path.
 */

import { lstatSync, readFileSync, readdirSync } from 'node:fs';
import { basename, join, relative, sep } from 'node:path';

import { readRuns } from '../analytics/ledger.mjs';
import { DEFAULT_ANALYTICS_DIR } from '../analytics/config.mjs';
import { readSeries, readPromptSet, changeBetween } from '../analytics/sources/ai-visibility.mjs';
import { DEFAULT_EXPORT_NAME, readExport } from '../analytics/sources/gsc.mjs';
import { collectDashboard } from './governance-dashboard.mjs';
import { nextRun, schedulesPath } from './install-schedules.mjs';
import { readState } from './state-file.mjs';

/** The shape the page is written against. */
export const HUD_SEARCH_SCHEMA = 'luros.hud.search/7';

/**
 * The routines that belong to the search module (config/modules.json).
 *
 * **This project's own list, and it is one name longer than the kit's.**
 * The kit's manifest gives every module the fact-routing routine in its
 * included layer — the routine that finds every page still stating an old,
 * retired or overdue claim and changes it to what the sources say now. It
 * runs in this project, so a run of it is a run of this project's search
 * work, and the HUD should show it. The kit's own copy of this file lists
 * only the search module's own six jobs; this one adds the included
 * routine, and the run ledger holds the records to prove it.
 */
export const SEARCH_ROUTINES = Object.freeze([
  'seo-audit',
  'gsc-keyword-harvesting',
  'internal-linking',
  'ai-visibility-check',
  'link-building',
  'original-statistics',
  'fact-routing',
]);

/**
 * The agent each search routine runs as. The kit's manifest says so too,
 * and a test fails when the two differ; it is here because a customer's
 * project does not carry the manifest.
 */
export const SEARCH_ROUTINE_OWNERS = Object.freeze({
  'seo-audit': 'growth',
  'gsc-keyword-harvesting': 'growth',
  'internal-linking': 'growth',
  'ai-visibility-check': 'growth',
  'link-building': 'growth',
  'original-statistics': 'content-brand',
  'fact-routing': 'content-brand',
});

/** How many weeks the search chart covers. */
export const TREND_WEEKS = 12;

/** How many lines the execution stream sends. */
export const STREAM_LINES = 12;

/** How many days each agent's activity bars cover. */
export const ACTIVITY_DAYS = 14;

/** The measurement sources the Results panel shows. */
export const SEARCH_SOURCES = Object.freeze(['gsc', 'ai-visibility']);

/** How far back the routine panel counts runs. */
export const RUN_WINDOW_DAYS = 30;

/** At most this many approval titles are sent. */
export const MAX_APPROVALS = 10;

/** Longest title or label sent, in characters. */
const MAX_TEXT = 120;

/**
 * The model for one project.
 *
 * @param {string} projectRoot
 * @param {{now?: Date, runners?: Array<object>|null, repo?: object|null}} [options]
 *   `runners` are the tools other than the kit's own scheduler that run
 *   this project's routines, as `readRunners` reads them, and `repo` is
 *   what `readRepoCounts` last read of the project's repository. Nothing
 *   here reads another tool or reaches outside the project: a caller that
 *   passes neither gets the kit's own schedule and a project with no
 *   remote.
 */
export function searchHudModel(projectRoot, { now = new Date(), runners = null, repo = null } = {}) {
  const state = readState(projectRoot);
  const dashboard = collectDashboard(projectRoot);
  const records = searchRuns(projectRoot);
  const series = visibilitySeries(projectRoot, state);
  const gsc = searchConsole(projectRoot, state);
  return {
    schema: HUD_SEARCH_SCHEMA,
    module: 'search',
    generated_at: now.toISOString(),
    project: { name: projectName(projectRoot, state) },
    routines: routinesPanel(records, readSchedule(projectRoot), now, Array.isArray(runners) ? runners : []),
    activity: activityPanel(records, now),
    ai_visibility: aiVisibilityPanel(series, readPromptSet(join(opsDir(projectRoot, state), 'seo', 'ai-visibility')), records),
    trend: trendPanel(gsc, series),
    approvals: approvalsPanel(dashboard, records),
    repo: repoPanel(repo),
    results: resultsPanel(dashboard, gsc, series),
  };
}

/** The project's ops directory, as its settings name it. */
function opsDir(projectRoot, state) {
  const answer = state?.answers?.ops_dir;
  return join(projectRoot, typeof answer === 'string' && answer.trim() !== '' ? answer.trim() : 'ops');
}

/**
 * The search routines' runs, oldest first, or null when the ledger could
 * not be read. An empty array is a ledger with nothing in it yet.
 */
function searchRuns(projectRoot) {
  try {
    const { records } = readRuns(join(projectRoot, DEFAULT_ANALYTICS_DIR), { kind: 'routine' });
    return records.filter((record) => SEARCH_ROUTINES.includes(record.name));
  } catch {
    return null;
  }
}

/**
 * Each search routine's cadence and the cron it runs on, from the schedule
 * this computer installed. **Only the routine, the cadence and the cron are
 * read**: an entry's command and label hold paths and never leave here.
 */
function readSchedule(projectRoot) {
  const schedule = new Map();
  let raw;
  try {
    raw = JSON.parse(readFileSync(schedulesPath(projectRoot), 'utf8'));
  } catch {
    return schedule;
  }
  for (const entry of Array.isArray(raw?.schedules) ? raw.schedules : []) {
    if (!SEARCH_ROUTINES.includes(entry?.routine)) continue;
    const cadence = ['daily', 'weekly', 'monthly', 'quarterly'].includes(entry.cadence) ? entry.cadence : null;
    const cron = typeof entry.cron === 'string' && /^[\d*/,\- ]+$/.test(entry.cron) ? entry.cron : null;
    schedule.set(entry.routine, { cadence, cron });
  }
  return schedule;
}

/** The name the customer knows the project by. */
export function projectName(projectRoot, state = readState(projectRoot)) {
  const fromState = state?.answers?.product_name ?? state?.facts?.product_name?.value ?? null;
  if (typeof fromState === 'string' && fromState.trim() !== '') return clip(fromState.trim(), 60);
  return clip(basename(projectRoot), 60);
}

/**
 * Each search routine: who runs it, when it runs, when it last ran, how it
 * went, and how often in 30 days. With them, the tools other than the
 * kit's own scheduler that run this project's routines. A harness's task
 * says which routines to run and when, so it schedules the project and
 * not each routine, and it is sent as a runner rather than as a cadence.
 */
function routinesPanel(records, schedule, now, runners = []) {
  if (records === null) return unavailable('The record of routine runs could not be read.');
  if (records.length === 0 && schedule.size === 0 && runners.length === 0) {
    return unavailable('No search routine is scheduled on this computer or has recorded a run yet. A tool that runs them on a schedule can record that in the project, and it will show here.');
  }
  const since = new Date(now.getTime() - RUN_WINDOW_DAYS * 86400000).toISOString();
  // **Nothing has run and only another tool schedules this project.** Six
  // rows that all say "never run" would say less than the one sentence the
  // page writes from `runners`.
  const items = records.length === 0 && schedule.size === 0 ? [] : SEARCH_ROUTINES.map((name) => {
    const mine = records.filter((record) => record.name === name);
    const last = mine.at(-1) ?? null;
    const recent = mine.filter((record) => String(record.started_at) >= since);
    const planned = schedule.get(name) ?? null;
    const next = planned?.cron ? nextRun(planned.cron, now) : null;
    return {
      name,
      agent: SEARCH_ROUTINE_OWNERS[name],
      cadence: planned?.cadence ?? null,
      next_run_at: next ? next.toISOString() : null,
      last_run_at: last ? String(last.started_at) : null,
      last_run_id: last ? String(last.id) : null,
      last_status: last ? statusWord(last.status) : 'never run',
      runs_30d: recent.length,
      failed_30d: recent.filter((record) => record.status === 'failed').length,
    };
  });
  return { items, runners };
}

/**
 * What the search agents did, from the run ledger and nothing else.
 *
 * **Real runs only.** The marketing HUD's fleet and stream animate; this
 * one shows the runs that happened, and an empty ledger says so.
 */
function activityPanel(records, now) {
  if (records === null) return unavailable('The record of routine runs could not be read.');
  if (records.length === 0) return unavailable('No search routine has recorded a run yet.');
  const since = new Date(now.getTime() - RUN_WINDOW_DAYS * 86400000).toISOString();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const agents = [...new Set(Object.values(SEARCH_ROUTINE_OWNERS))].map((agent) => {
    const owned = SEARCH_ROUTINES.filter((name) => SEARCH_ROUTINE_OWNERS[name] === agent);
    const mine = records.filter((record) => owned.includes(record.name));
    const last = mine.at(-1) ?? null;
    const days = Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
      const start = today - (ACTIVITY_DAYS - 1 - index) * 86400000;
      return mine.filter((record) => {
        const at = Date.parse(record.started_at);
        return at >= start && at < start + 86400000;
      }).length;
    });
    return {
      name: agent,
      routines: owned.length,
      runs_30d: mine.filter((record) => String(record.started_at) >= since).length,
      last_routine: last ? last.name : null,
      last_run_at: last ? String(last.started_at) : null,
      last_status: last ? statusWord(last.status) : 'never run',
      runs_by_day: days,
    };
  });
  const byEnd = (record) => String(record.ended_at ?? record.started_at);
  const stream = [...records].sort((a, b) => byEnd(b).localeCompare(byEnd(a))).slice(0, STREAM_LINES).map((record) => ({
    id: String(record.id),
    at: String(record.ended_at ?? record.started_at),
    agent: SEARCH_ROUTINE_OWNERS[record.name],
    routine: record.name,
    status: statusWord(record.status),
    minutes: typeof record.duration_ms === 'number' ? Math.round(record.duration_ms / 60000) : null,
    harness: clip(String(record.harness ?? ''), 40) || null,
    model: clip(String(record.model ?? ''), 60) || null,
  }));
  return { agents, stream };
}

/** A run status the page can print. */
function statusWord(status) {
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  return 'cancelled';
}

/** The AI visibility check's measured runs, oldest first, or null when they could not be read. */
function visibilitySeries(projectRoot, state) {
  try {
    const snapshot = readSeries(join(opsDir(projectRoot, state), 'seo', 'ai-visibility'));
    return snapshot.available ? snapshot.series.filter((point) => point.measured) : [];
  } catch {
    return null;
  }
}

/** The Search Console export the harvest wrote, or null when there is none. */
function searchConsole(projectRoot, state) {
  try {
    const snapshot = readExport(join(opsDir(projectRoot, state), 'seo', 'pulse', 'exports'), DEFAULT_EXPORT_NAME);
    if (!snapshot.available) return null;
    const raw = JSON.parse(readFileSync(snapshot.file, 'utf8'));
    return { snapshot, dateRows: Array.isArray(raw.dateRows) ? raw.dateRows : null };
  } catch {
    return null;
  }
}

/** The latest AI visibility run, and its change since the last run of the same kind. */
function aiVisibilityPanel(measuredRuns, promptSet = [], records = null) {
  if (measuredRuns === null) return unavailable('The AI visibility check results could not be read.');
  if (measuredRuns.length === 0) {
    return unavailable('The AI visibility check has not recorded a measured run yet.');
  }
  const latest = measuredRuns.at(-1);
  const earlier = measuredRuns.slice(0, -1).filter((point) => point.kind === latest.kind).at(-1) ?? null;
  const change = earlier ? changeBetween(earlier, latest) : null;
  const scopes = Object.entries(latest.scores).map(([scope, entry]) => ({
    scope: clip(scope, 60),
    mentioned_pct: numberOrNull(entry.mentioned),
    cited_pct: numberOrNull(entry.cited),
    mentioned_change: deltaOf(change, `${scope} mentioned`),
    cited_change: deltaOf(change, `${scope} cited`),
    ...answerDetail(scope, latest.answers, promptSet),
  }));
  return {
    date: latest.date,
    kind: latest.kind,
    compared_with: earlier && change?.comparable ? earlier.date : null,
    run_id: visibilityRunId(records, latest.date),
    scopes,
  };
}

/**
 * The run that wrote the latest AI visibility log, or null.
 *
 * **The figures and the report have to be from the same run.** The latest
 * run of the routine is not always the run the figures came from: a run
 * that failed before it wrote its log leaves the figures on the one before.
 * So the run is the one whose own day is the log's day, and failing that
 * the last one within a day of it.
 */
function visibilityRunId(records, date) {
  if (records === null || typeof date !== 'string') return null;
  const mine = records.filter((record) => record.name === 'ai-visibility-check');
  const own = mine.filter((record) => reportDates(record.started_at)[0] === date).at(-1);
  if (own) return String(own.id);
  const near = mine.filter((record) => reportDates(record.started_at).includes(date)).at(-1);
  return near ? String(near.id) : null;
}

/**
 * What a scope's score was a measurement of: how many answers could be
 * used, how many named the product, how many linked to it, and the prompts
 * it was named on. Nulls and an empty list when the log's per-prompt table
 * does not cover the scope, so a page can say the percentage and nothing
 * more rather than invent a count.
 */
function answerDetail(scope, answers, promptSet) {
  const key = answers !== null && typeof answers === 'object'
    ? Object.keys(answers).find((name) => name.toLowerCase() === scope.toLowerCase())
    : undefined;
  const mine = key === undefined ? null : answers[key];
  if (mine === null || typeof mine !== 'object') return { answers: null, named: null, cited: null, prompts: [] };
  return {
    answers: Number.isInteger(mine.answers) ? mine.answers : null,
    named: Number.isInteger(mine.named) ? mine.named : null,
    cited: Number.isInteger(mine.cited) ? mine.cited : null,
    prompts: (Array.isArray(mine.prompts) ? mine.prompts : []).slice(0, 10).map((prompt) => ({
      label: clip(String(prompt.label ?? ''), 80),
      text: clip(promptText(String(prompt.label ?? ''), promptSet), 240) || null,
      named: prompt.named === true,
      cited: prompt.cited === true,
    })),
  };
}

/** The words of the prompt a label names, or '' when the set does not have it. */
function promptText(label, promptSet) {
  if (!Array.isArray(promptSet)) return '';
  const key = (value) => String(value).toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  const number = /^(\d+)/.exec(label.trim());
  const found = promptSet.find((prompt) => key(prompt.label) === key(label))
    ?? (number === null ? undefined : promptSet.find((prompt) => key(prompt.label).startsWith(`${number[1]} `)));
  return found ? String(found.text ?? '') : '';
}

/**
 * What the page is told about the project's repository: whether it has a
 * GitHub remote, and the open issues and pull requests on it. A project
 * with no remote is told so, and the page leaves the figures out.
 */
function repoPanel(repo) {
  if (repo === null || typeof repo !== 'object' || repo.remote !== true) {
    return { remote: false, open_issues: null, open_pull_requests: null, checked_at: null };
  }
  return {
    remote: true,
    open_issues: Number.isInteger(repo.open_issues) ? repo.open_issues : null,
    open_pull_requests: Number.isInteger(repo.open_pull_requests) ? repo.open_pull_requests : null,
    checked_at: typeof repo.checked_at === 'string' ? repo.checked_at : null,
  };
}

/** The most text one report sends, in characters. */
const MAX_REPORT_CHARS = 60000;

/** The names a routine's report may be filed under, beside the routine's own. */
const REPORT_NAMES = Object.freeze({
  'gsc-keyword-harvesting': ['harvest'],
  'ai-visibility-check': ['ai-visibility'],
  'original-statistics': ['statistics'],
});

/** How deep a search for a report goes, and how many folders it opens. */
const REPORT_DEPTH = 4;
const REPORT_FOLDERS = 400;

/**
 * One run's report, for the page to show when a reader clicks the run.
 *
 * **The page names a run, never a file.** The run is looked up in the
 * project's ledger by its id, and its report is found the way a person
 * would look for it: a markdown file named for the day of the run, in a
 * folder named for the routine, under the project's docs or operations
 * directory. A run with no such file is a run with no report, and says so.
 *
 * @param {string} projectRoot the project
 * @param {string} runId the run's id in the ledger
 * @returns {object} the run, and its report or why there is none
 */
export function searchHudReport(projectRoot, runId) {
  const records = searchRuns(projectRoot);
  if (records === null) return unavailable('The record of routine runs could not be read.');
  const record = typeof runId === 'string' ? records.find((entry) => entry.id === runId) ?? null : null;
  if (record === null) return unavailable('That run is not in this project\'s record.');
  const run = {
    id: String(record.id),
    routine: record.name,
    agent: SEARCH_ROUTINE_OWNERS[record.name] ?? null,
    status: statusWord(record.status),
    started_at: String(record.started_at),
    ended_at: record.ended_at ? String(record.ended_at) : null,
    minutes: typeof record.duration_ms === 'number' ? Math.round(record.duration_ms / 60000) : null,
    harness: clip(String(record.harness ?? ''), 40) || null,
    model: clip(String(record.model ?? ''), 60) || null,
  };
  const file = findReport(projectRoot, readState(projectRoot), record);
  if (file === null) return { run, report: null, reason: 'No report was found for this run in the project.' };
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { run, report: null, reason: 'The report is there and could not be read.' };
  }
  const truncated = text.length > MAX_REPORT_CHARS;
  return {
    run,
    report: {
      path: relative(projectRoot, file).split(sep).join('/'),
      text: truncated ? text.slice(0, MAX_REPORT_CHARS) : text,
      truncated,
    },
  };
}

/** The days a run's report may be named for: its own, and the days either side. */
function reportDates(startedAt) {
  const at = new Date(startedAt);
  if (Number.isNaN(at.getTime())) return [];
  const day = (offset) => {
    const date = new Date(at.getTime());
    date.setDate(date.getDate() + offset);
    return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  };
  return [day(0), day(-1), day(1)];
}

/**
 * A run's report file, or null.
 *
 * **It is looked for, not computed.** The routines write their reports in
 * different folders under different names, so the search is the one a
 * person would make: a markdown file whose name holds the day of the run,
 * in a folder whose name holds the routine's. The file whose own name
 * holds the routine's wins, then the one named for the day itself.
 */
function findReport(projectRoot, state, record) {
  const names = [record.name, ...(REPORT_NAMES[record.name] ?? [])].map((name) => name.toLowerCase());
  const dates = reportDates(record.started_at);
  const roots = [join(projectRoot, 'docs'), opsDir(projectRoot, state)];
  const seen = new Set();
  const found = [];
  let folders = 0;
  const visit = (dir, depth) => {
    if (depth > REPORT_DEPTH || folders > REPORT_FOLDERS) return;
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    folders += 1;
    for (const entry of entries) {
      if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
      const full = join(dir, entry.name);
      if (entry.isDirectory()) {
        visit(full, depth + 1);
        continue;
      }
      if (!entry.isFile() || !entry.name.endsWith('.md') || seen.has(full)) continue;
      const day = dates.find((date) => entry.name.includes(date));
      if (day === undefined) continue;
      const named = names.find((name) => relative(projectRoot, full).toLowerCase().includes(name));
      if (named === undefined) continue;
      seen.add(full);
      found.push({
        full,
        // **The file that names the routine wins**, then the one named for
        // the day itself, then the shortest path.
        order: [
          dates.indexOf(day),
          names.some((name) => entry.name.toLowerCase().includes(name)) ? 0 : 1,
          entry.name === `${day}.md` ? 0 : 1,
          full.length,
        ],
      });
    }
  };
  for (const root of roots) visit(root, 0);
  found.sort((a, b) => {
    for (let index = 0; index < a.order.length; index += 1) {
      if (a.order[index] !== b.order[index]) return a.order[index] - b.order[index];
    }
    return 0;
  });
  return found.length > 0 ? found[0].full : null;
}

/** How many lessons the page is sent, and how much of each note. */
const MAX_LESSONS = 200;
const MAX_NOTE_CHARS = 6000;

/**
 * What the agents learned from their own runs.
 *
 * **Each agent keeps its own lessons**, one per line in
 * `agents/<agent>/work/lessons.jsonl`. The agents write them in several
 * shapes, so each line is read field by field into one: what it was about,
 * when, what it measured, how that went, and what was learned. The newest
 * are first; a lesson with no date keeps its place at the end.
 *
 * @param {string} projectRoot the project
 * @returns {object} the lessons, or a sentence saying there are none
 */
export function searchHudLessons(projectRoot) {
  let entries;
  try {
    entries = readdirSync(join(projectRoot, 'agents'), { withFileTypes: true });
  } catch {
    return unavailable('No agent has recorded a lesson in this project yet.');
  }
  const lessons = [];
  for (const entry of entries) {
    if (!entry.isDirectory() || entry.name.startsWith('.')) continue;
    const file = join(projectRoot, 'agents', entry.name, 'work', 'lessons.jsonl');
    let text;
    try {
      // **A file, and only a file.** A link is not a lessons file, wherever
      // it points.
      if (!lstatSync(file).isFile()) continue;
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    for (const line of text.split('\n')) {
      const lesson = readLesson(line);
      if (lesson !== null) lessons.push({ ...lesson, agent: clip(entry.name, 60) });
    }
  }
  if (lessons.length === 0) return unavailable('No agent has recorded a lesson in this project yet.');
  const time = (lesson) => {
    const at = lesson.at === null ? NaN : Date.parse(lesson.at);
    return Number.isNaN(at) ? null : at;
  };
  const rows = lessons.map((lesson, order) => ({ lesson, order, at: time(lesson) }));
  rows.sort((a, b) => {
    if (a.at !== null && b.at !== null) return a.at !== b.at ? b.at - a.at : b.order - a.order;
    if (a.at !== null) return -1;
    if (b.at !== null) return 1;
    return b.order - a.order;
  });
  const sent = rows.slice(0, MAX_LESSONS).map((row) => row.lesson);
  return {
    lessons: sent,
    total: lessons.length,
    agents: [...new Set(lessons.map((lesson) => lesson.agent))].sort(),
    truncated: sent.length < lessons.length,
  };
}

/** One line of a lessons file, in the one shape the page draws, or null. */
function readLesson(line) {
  let raw;
  try {
    raw = JSON.parse(line);
  } catch {
    return null;
  }
  if (raw === null || typeof raw !== 'object' || Array.isArray(raw)) return null;
  const text = (value, limit) => (typeof value === 'string' && value.trim() !== '' ? clip(value.trim(), limit) : null);
  const number = (value) => (typeof value === 'number' && Number.isFinite(value) ? value : text(value, 40));
  const lesson = {
    part: text(raw.part, 80) ?? text(raw.routine, 80) ?? text(raw.task, 80),
    // **A time is a time; a run number is a run number.** Agents record
    // either as `run`, and `date` is a day.
    at: [raw.date, raw.run].find((value) => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}/.test(value)) ?? null,
    run: typeof raw.run === 'number' && Number.isFinite(raw.run) ? raw.run : null,
    verdict: text(raw.verdict, 160),
    metric: text(raw.metric, 200),
    before: number(raw.before),
    after: number(raw.after),
    change: number(raw.change),
    applied: Array.isArray(raw.learned_applied)
      ? raw.learned_applied.filter((id) => typeof id === 'string').slice(0, 20).map((id) => clip(id, 40))
      : null,
    note: text(raw.note, MAX_NOTE_CHARS),
  };
  if (lesson.at !== null) lesson.at = clip(lesson.at, 40);
  const empty = Object.values(lesson).every((value) => value === null || (Array.isArray(value) && value.length === 0));
  return empty ? null : lesson;
}

/** A measured number, or null for a gap. */
function numberOrNull(measurement) {
  return measurement && measurement.source !== 'unavailable' && typeof measurement.value === 'number'
    ? measurement.value
    : null;
}

/** The change in one score, or null. */
function deltaOf(change, key) {
  const entry = change?.comparable ? change.changes[key] : undefined;
  return typeof entry?.delta?.value === 'number' ? entry.delta.value : null;
}

/** What is waiting for the customer, with each item's short title. */
function approvalsPanel(dashboard, records = null) {
  const waiting = dashboard.approvals;
  const search = waiting.filter((request) => SEARCH_ROUTINES.includes(request.routine));
  return {
    waiting_total: waiting.length,
    waiting_search: search.length,
    items: search.slice(0, MAX_APPROVALS).map((request) => ({
      title: clip(String(request.summary ?? 'An action is waiting for approval'), MAX_TEXT),
      routine: request.routine,
      agent: typeof request.agent === 'string' ? clip(request.agent, 60) : null,
      requested_at: typeof request.requested_at === 'string' ? request.requested_at : null,
      action: typeof request.action === 'string' ? clip(request.action, MAX_TEXT) : null,
      target: typeof request.target === 'string' ? clip(request.target, MAX_TEXT) : null,
      run_id: runBefore(records, request.routine, request.requested_at),
    })),
  };
}

/**
 * The run of a routine that asked for something at a given time, or null.
 *
 * **The run that asked, not the routine's latest run.** A request is made
 * during a run, so it belongs to the last run of that routine that had
 * started by the time the request was made.
 */
function runBefore(records, routine, at) {
  if (records === null || typeof routine !== 'string') return null;
  const mine = records.filter((record) => record.name === routine);
  const latest = mine.length > 0 ? String(mine.at(-1).id) : null;
  const asked = typeof at === 'string' ? Date.parse(at) : NaN;
  if (Number.isNaN(asked)) return latest;
  const before = mine.filter((record) => Date.parse(String(record.started_at)) <= asked).at(-1);
  return before ? String(before.id) : null;
}

/**
 * Weekly search clicks and impressions, and each AI visibility run's
 * citation rate, for the chart.
 *
 * **Whole weeks only**, Monday to Sunday, from the export's date rows. The
 * week still running is left out, because a part week drawn beside whole
 * ones reads as a fall.
 */
function trendPanel(gsc, measuredRuns) {
  const weeks = weeklyTotals(gsc?.dateRows ?? null);
  const citations = (measuredRuns ?? []).slice(-TREND_WEEKS).map((point) => ({
    date: point.date,
    cited_pct: numberOrNull(point.scores.Overall?.cited),
    mentioned_pct: numberOrNull(point.scores.Overall?.mentioned),
  })).filter((point) => point.cited_pct !== null || point.mentioned_pct !== null);
  if (weeks.length === 0 && citations.length === 0) {
    return unavailable(gsc === null
      ? 'Search Console has not been exported yet, and the AI visibility check has no measured run.'
      : 'The weekly chart starts with the next Search Console export.');
  }
  return {
    weeks,
    citations,
    search_note: weeks.length === 0 ? 'The weekly search figures start with the next Search Console export.' : null,
  };
}

/** Date rows summed into whole Monday-to-Sunday weeks, newest last. */
export function weeklyTotals(dateRows) {
  if (!Array.isArray(dateRows)) return [];
  const byWeek = new Map();
  for (const row of dateRows) {
    const at = Date.parse(`${row?.date}T00:00:00Z`);
    if (!Number.isFinite(at)) continue;
    const day = new Date(at).getUTCDay();
    const monday = at - ((day + 6) % 7) * 86400000;
    const week = byWeek.get(monday) ?? { clicks: 0, impressions: 0, days: 0 };
    week.clicks += Number(row.clicks) || 0;
    week.impressions += Number(row.impressions) || 0;
    week.days += 1;
    byWeek.set(monday, week);
  }
  return [...byWeek.entries()]
    .filter(([, week]) => week.days === 7)
    .sort(([a], [b]) => a - b)
    .slice(-TREND_WEEKS)
    .map(([monday, week]) => ({
      week_start: new Date(monday).toISOString().slice(0, 10),
      clicks: week.clicks,
      impressions: week.impressions,
    }));
}

/**
 * The search results, measured: Search Console's window from the harvest's
 * export, the latest AI visibility run, and anything the measurement layer
 * recorded from those two sources.
 */
function resultsPanel(dashboard, gsc, measuredRuns) {
  const metrics = [];
  if (gsc !== null) {
    const { current, previous } = gsc.snapshot;
    const before = previous && previous.rows > 0 ? previous : null;
    const window = { from: current.from, to: current.to };
    for (const [key, label, unit, digits] of [
      ['clicks', 'Search clicks', 'clicks', 0],
      ['impressions', 'Search impressions', 'impressions', 0],
      ['ctr', 'Click-through rate', '%', 1],
      ['position', 'Average position', '', 1],
    ]) {
      const value = rounded(numberOrNull(current[key]), digits);
      if (value === null) continue;
      metrics.push({
        label, value, unit,
        previous: rounded(numberOrNull(before?.[key]), digits),
        category: 'leading', source: 'gsc', window,
      });
    }
  }
  const latest = measuredRuns?.at(-1) ?? null;
  const earlier = latest ? measuredRuns.slice(0, -1).filter((point) => point.kind === latest.kind).at(-1) ?? null : null;
  if (latest) {
    for (const [key, label] of [['cited', 'Cited by AI assistants'], ['mentioned', 'Named by AI assistants']]) {
      const value = numberOrNull(latest.scores.Overall?.[key]);
      if (value === null) continue;
      metrics.push({
        label, value, unit: '%',
        previous: earlier ? numberOrNull(earlier.scores.Overall?.[key]) : null,
        category: 'leading', source: 'ai-visibility', window: { from: latest.date, to: latest.date },
      });
    }
  }
  const recorded = (dashboard.performance?.metrics ?? []).filter((metric) => SEARCH_SOURCES.includes(metric.source)
    && !metrics.some((mine) => mine.label === metric.label));
  for (const metric of recorded) {
    metrics.push({
      label: clip(metric.label, MAX_TEXT),
      value: metric.value,
      unit: clip(metric.unit ?? '', 20),
      previous: metric.previous,
      category: metric.category,
      source: metric.source,
      window: windowOf(metric.window),
    });
  }
  if (metrics.length === 0) {
    return unavailable('Search Console and AI visibility have no measured results yet.');
  }
  return { metrics };
}

/** A number to a fixed number of places, or null. */
function rounded(value, digits) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  const factor = 10 ** digits;
  return Math.round(value * factor) / factor;
}

/** A measurement window, reduced to its two dates. */
function windowOf(window) {
  if (!window || typeof window !== 'object') return null;
  const from = typeof window.from === 'string' ? window.from : null;
  const to = typeof window.to === 'string' ? window.to : null;
  return from || to ? { from, to } : null;
}

/** A panel with nothing measured in it. */
function unavailable(reason) {
  return { unavailable: reason };
}

/** A string cut to a length. */
function clip(text, limit) {
  const value = String(text);
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}
