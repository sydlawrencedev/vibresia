/**
 * What a module HUD other than SEO / GEO may see of one project.
 *
 * **The same allowlist idea as the search HUD.** The page draws this
 * object and nothing else. A panel is the module's own routines, agents,
 * runs, approvals and bounded excerpts of declared output documents.
 * Document numbers retain their source date and never become live KPIs.
 * The GIF's sample rates, ranks and spend figures are
 * not measurements, and this object never carries them: `measured` says
 * they are not in the project.
 */

import { conversionFunnel, moduleArtifacts } from './hud-artifacts.mjs';
import { moduleAttention, PLAIN_WORDS } from './hud-attention.mjs';
import {
  adsScoreboard, conversionScoreboard, distributionScoreboard, lifecycleScoreboard, readyToSend, scoreBrief, socialScoreboard, workDone,
} from './hud-scoreboard.mjs';
import { failureFor } from './hud-diagnostics.mjs';
import { setupPanel } from './hud-setup.mjs';
import { socialContent } from './hud-social-content.mjs';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readRuns } from '../analytics/ledger.mjs';
import { DEFAULT_ANALYTICS_DIR } from '../analytics/config.mjs';
import { parseFrontmatter } from './frontmatter.mjs';
import { collectDashboard } from './governance-dashboard.mjs';
import { nextRun, schedulesPath } from './install-schedules.mjs';
import { readState } from './state-file.mjs';
import {
  hudChrome, installedHudList, moduleAgents, moduleLead, moduleRoutineNames, routineQuestions, routineDescription, routineTitle,
} from './hud-modules.mjs';
import { projectName, searchHudReport } from './hud-search-model.mjs';

/** What the brief calls each module, in a sentence. */
const MODULE_WORDS = Object.freeze({
  social: 'social', ads: 'paid media', conversion: 'conversion', lifecycle: 'lifecycle', distribution: 'distribution',
});

/** The shape the module pages are written against. */
export const HUD_MODULE_SCHEMA = 'luros.hud.module/1';

/** How many lines the module's own stream sends. */
const STREAM_LINES = 12;

/** How many days each agent's activity bars cover. */
const ACTIVITY_DAYS = 14;

/** How far back a routine's run count goes. */
const RUN_WINDOW_DAYS = 30;

/** At most this many approval titles are sent. */
const MAX_APPROVALS = 10;

/** Longest title sent, in characters. */
const MAX_TEXT = 120;

/** What the GIF prints as a headline, and why this page does not. */
const NOT_MEASURED = Object.freeze({
  social: 'Publication is not verified here. The calendar shows documented posts; routine activity shows recorded runs.',
  ads: 'Ad spend, CAC and payback are not measured in this project. Nothing on this page is a bid or a budget.',
  conversion: 'Signup conversion and experiment confidence are not measured in this project.',
  lifecycle: 'Review ratings and referral cost are not measured in this project. Retention is read from the source chosen at setup.',
  distribution: 'Store rank and partner fit are not measured in this project.',
});

/**
 * The model for one module of one project.
 *
 * @param {string} projectRoot
 * @param {string} moduleId search is not served from here
 * @param {{now?: Date, runners?: Array<object>|null}} [options]
 * @returns {object|null} null when the module has no HUD
 */
export function moduleHudModel(projectRoot, moduleId, { now = new Date(), runners = null, kit = null, repo = null } = {}) {
  const chrome = hudChrome(moduleId);
  if (!chrome || moduleId === 'search' || !NOT_MEASURED[moduleId]) return null;
  const names = moduleRoutineNames(moduleId);
  const records = routineRuns(projectRoot);
  const mine = records === null ? null : records.filter((record) => names.includes(record.name));
  const dashboard = collectDashboard(projectRoot);
  const routines = routinesPanel(projectRoot, moduleId, names, mine, now, Array.isArray(runners) ? runners : []);
  // **Every HUD carries the project's setup.** The kit that is running, what
  // is missing and whether a newer one is published are the same on every
  // module, so the footer says the same thing everywhere. What differs is
  // the module's own part: its routines, and whether they run.
  const setup = setupPanel(projectRoot, {
    kitVersion: kit?.version ?? null,
    published: kit?.published ?? null,
    publishedParts: kit?.parts ?? null,
    schedule: routines,
    runners: Array.isArray(runners) ? runners : [],
    repo: repo ?? null,
    state: readState(projectRoot),
    label: MODULE_WORDS[moduleId],
    module: true,
  });
  const approvals = approvalsPanel(dashboard, names, records);
  const content = moduleId === 'social' ? socialContent(projectRoot, { now }) : null;
  const artifacts = moduleId === 'social' ? null : moduleArtifacts(projectRoot, moduleId, { now });
  // **The project's own funnel**, read before the asks, because a page type
  // with readers and no conversions is one of the things waiting.
  const funnel = moduleId === 'conversion' ? conversionFunnel(artifacts) : null;
  // **What the reader has to do, gathered from every part of the page**, so
  // the gate panel and the brief say the same thing. See hud-attention.mjs.
  const attention = moduleAttention({
    routines: routines.items ?? [],
    approvals,
    artifacts,
    content,
    retention: artifacts?.retention ?? null,
    setup,
    questions: routineQuestions(projectRoot),
    extra: (found) => moduleWaiting(moduleId, { artifacts, funnel }, found),
  });
  // **How the module is doing, on its own numbers, and over time.**
  const scoreboard = {
    social: () => socialScoreboard(content, now),
    conversion: () => conversionScoreboard(funnel, artifacts?.funnel_history, artifacts?.retention),
    lifecycle: () => lifecycleScoreboard(artifacts?.retention, attention.missing),
    distribution: () => distributionScoreboard(artifacts?.pipeline, artifacts?.surface_history, { ready: readyToSend(attention.items) }),
    ads: () => adsScoreboard(),
  }[moduleId]();
  // **What Luros did this week**, from the module's own completed runs.
  const work = workDone({
    records: mine ?? [],
    routines: routines.items ?? [],
    reportFor: (runId) => searchHudReport(projectRoot, runId)?.report?.text ?? null,
    describe: (name) => routineDescription(projectRoot, name),
    now,
  });
  return {
    schema: HUD_MODULE_SCHEMA,
    module: moduleId,
    generated_at: now.toISOString(),
    project: { name: projectName(projectRoot) },
    chrome,
    installed: installedHudList(projectRoot, moduleId),
    routines,
    activity: activityPanel(projectRoot, moduleId, names, mine, records, now),
    approvals,
    setup,
    ...(content ? { content } : { artifacts }),
    ...(funnel ? { funnel } : {}),
    attention,
    scoreboard,
    work,
    brief: scoreBrief({ metrics: scoreboard, work, attention, routines: routines.items ?? [], label: `the ${MODULE_WORDS[moduleId]} module` }),
    measured: { unavailable: NOT_MEASURED[moduleId] },
    // **The words the page says in plain words.** The page draws the
    // reports, so it carries the same list the asks use.
    plain: PLAIN_WORDS,
  };
}

/**
 * What a module's own panels say is waiting for the reader.
 *
 * **The gate cannot say "nothing needs you" beside a panel that says
 * something does.** A partner email drafted and waiting, a page type with
 * readers and no conversions: the scoreboard already says these, so the
 * gate counts them too.
 *
 * @param {string} moduleId the module's id
 * @param {object} parts the module's own artifacts and funnel
 * @param {Array<object>} found the asks the reports already made
 * @returns {Array<object>} the asks to add
 */
function moduleWaiting(moduleId, { artifacts = null, funnel = null }, found = []) {
  const asks = [];
  const said = (pattern) => found.some((ask) => pattern.test(`${ask.title ?? ''} ${ask.detail ?? ''}`));
  if (moduleId === 'distribution') {
    const drafted = artifacts?.pipeline?.drafted ?? 0;
    // **A drafted email is waiting for a person to send it.** The reports
    // usually ask about the drafts themselves, so this is only added when
    // they do not.
    if (drafted > 0 && !said(/\bdraft/i)) {
      asks.push({
        kind: 'decide',
        title: 'Decide which drafted partner emails to send',
        detail: `The partner list holds ${drafted} drafted ${drafted === 1 ? 'email' : 'emails'}, and none has been sent. They are waiting for you.`,
        source: 'Partner list',
        date: null,
        how: {
          steps: [
            'Open the partner panel and read the drafted messages.',
            'Decide which of them are worth sending now, and which to drop.',
            'Paste the prompt below into your AI tool in this project. It sends the ones you agree to, in a pull request for you to review.',
          ],
          prompt: `The Luros partner list has ${drafted} drafted email${drafted === 1 ? '' : 's'} that have not been sent. Show me each one, ask me whether to send it, rewrite it or drop it, and send the ones I agree to in a pull request for me to review.`,
          actions: [],
        },
      });
    }
  }
  if (moduleId === 'conversion' && Array.isArray(funnel?.by_page)) {
    const rows = funnel.by_page.filter((row) => typeof row.rate === 'number' && (row.views ?? 0) >= 100);
    const worst = [...rows].sort((a, b) => (b.views ?? 0) - (a.views ?? 0)).find((row) => row.rate === 0);
    // **A page type with readers and no conversions is the change to make.**
    const best = [...rows].sort((a, b) => (b.rate ?? 0) - (a.rate ?? 0))[0] ?? null;
    if (worst && !said(/no conversions/i)) {
      const readers = (worst.views ?? 0).toLocaleString('en-GB');
      asks.push({
        kind: 'decide',
        title: `Decide which page to change first: ${worst.type} pages have ${readers} readers and no conversions`,
        detail: best
          ? `${worst.type} pages had ${readers} readers and no conversions, while ${best.type} pages convert. One change to ${worst.type} pages is the thing to make.`
          : `${worst.type} pages had ${readers} readers and no conversions. One change to them is the thing to make.`,
        source: 'Conversion model',
        date: null,
        how: {
          steps: [
            'Open the page fixes panel and read what the conversion review found.',
            'Decide which one change to make first.',
            'Paste the prompt below into your AI tool in this project. It makes the change in a pull request for you to review.',
          ],
          prompt: `My ${worst.type} pages had ${readers} readers and no conversions${best ? `, while ${best.type} pages convert` : ''}. Read the conversion report in this project, tell me the one change to make to ${worst.type} pages, and make that change in a pull request for me to review.`,
          actions: [],
        },
      });
    }
  }
  if (moduleId === 'conversion') {
    // **A module with no funnel has nothing to measure.** The scoreboard
    // says "no funnel has been read yet", so the gate has to say the same
    // thing rather than "nothing needs you".
    if (!funnel && !said(/funnel/i)) {
      asks.push({
        kind: 'setup',
        title: 'Set up the conversion funnel',
        detail: 'The conversion module reads nothing until the funnel is written: which steps a visitor takes to become a customer, and where each is counted.',
        source: 'Conversion model',
        date: null,
        how: {
          steps: [
            'Paste the prompt below into your AI tool in this project.',
            'It asks which steps a visitor takes and where each is counted, and writes it where Luros can read it.',
            'The scoreboard fills the next time the HUD refreshes.',
          ],
          prompt: 'Help me set up the Luros conversion funnel for this project: which steps a visitor takes to become a customer, and where each is counted. Ask me only what you cannot find in the project.',
          actions: [],
        },
      });
    }
  }
  return asks;
}

/** Every routine's runs, oldest first, or null when the ledger could not be read. */
function routineRuns(projectRoot) {
  try {
    const { records } = readRuns(join(projectRoot, DEFAULT_ANALYTICS_DIR), { kind: 'routine' });
    return records;
  } catch {
    return null;
  }
}

/** A routine file's frontmatter, or an empty object. */
function routineData(projectRoot, name) {
  if (typeof name !== 'string' || !/^[\w.-]+$/.test(name)) return {};
  try {
    return parseFrontmatter(readFileSync(join(projectRoot, 'routines', `${name}.md`), 'utf8')).data ?? {};
  } catch {
    return {};
  }
}

/** The agent a routine file names, or the module's lead when it names none. */
function routineOwner(projectRoot, name, lead) {
  const owner = routineData(projectRoot, name).owner;
  return typeof owner === 'string' && /^[\w.-]+$/.test(owner) ? owner : lead;
}


/** Cadence and cron for this module's routines. Commands and labels stay here. */
function readSchedule(projectRoot, names) {
  const schedule = new Map();
  let raw;
  try {
    raw = JSON.parse(readFileSync(schedulesPath(projectRoot), 'utf8'));
  } catch {
    return schedule;
  }
  for (const entry of Array.isArray(raw?.schedules) ? raw.schedules : []) {
    if (!names.includes(entry?.routine)) continue;
    const cadence = ['daily', 'weekly', 'monthly', 'quarterly'].includes(entry.cadence) ? entry.cadence : null;
    const cron = typeof entry.cron === 'string' && /^[\d*/,\- ]+$/.test(entry.cron) ? entry.cron : null;
    schedule.set(entry.routine, { cadence, cron });
  }
  return schedule;
}

/** Monday 00:00 UTC of the week `now` is in, as milliseconds. */
function mondayUtc(now) {
  const day = now.getUTCDay();
  const delta = day === 0 ? 6 : day - 1;
  return Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - delta * 86400000;
}

/** How many of `records` started in each bucket from `startMs`. */
function countsBy(records, startMs, count, spanMs) {
  return Array.from({ length: count }, (_, index) => {
    const start = startMs + index * spanMs;
    return records.filter((record) => {
      const at = Date.parse(record.started_at);
      return at >= start && at < start + spanMs;
    }).length;
  });
}

/** Each of this module's routines, and the tools that run them. */
function routinesPanel(projectRoot, moduleId, names, records, now, runners) {
  if (records === null) return unavailable('The record of routine runs could not be read.');
  const schedule = readSchedule(projectRoot, names);
  if (records.length === 0 && schedule.size === 0 && runners.length === 0) {
    return unavailable('No routine in this module is scheduled on this computer or has recorded a run yet.');
  }
  const since = new Date(now.getTime() - RUN_WINDOW_DAYS * 86400000).toISOString();
  const thisMonday = mondayUtc(now);
  const weekStart = thisMonday - 7 * 7 * 86400000;
  const items = names.map((name) => {
    const owned = records.filter((record) => record.name === name);
    const last = owned.at(-1) ?? null;
    const recent = owned.filter((record) => String(record.started_at) >= since);
    const planned = schedule.get(name) ?? null;
    const next = planned?.cron ? nextRun(planned.cron, now) : null;
    return {
      name,
      title: routineTitle(projectRoot, name),
      agent: routineOwner(projectRoot, name, moduleLead(moduleId)),
      cadence: planned?.cadence ?? null,
      next_run_at: next ? next.toISOString() : null,
      last_run_at: last ? String(last.started_at) : null,
      last_run_id: last ? String(last.id) : null,
      last_status: last ? statusWord(last.status) : 'never run',
      failure: last && last.status === 'failed' ? failureFor(projectRoot, last, name) : null,
      runs_30d: recent.length,
      failed_30d: recent.filter((record) => record.status === 'failed').length,
      days: countsBy(owned, thisMonday, 7, 86400000),
      weeks: countsBy(owned, weekStart, 8, 7 * 86400000),
    };
  });
  return { items, runners };
}

/**
 * The module's agents, and the runs of its own routines.
 *
 * **Another module's run is not on this page.** The search HUD's stream is
 * every routine, because that page was asked to show the whole log. A
 * module page shows the module.
 */
function activityPanel(projectRoot, moduleId, names, mine, records, now) {
  if (records === null) return unavailable('The record of routine runs could not be read.');
  if (mine.length === 0) return unavailable('No routine in this module has recorded a run yet.');
  const since = new Date(now.getTime() - RUN_WINDOW_DAYS * 86400000).toISOString();
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const lead = moduleLead(moduleId);
  const owners = new Map(names.map((name) => [name, routineOwner(projectRoot, name, lead)]));
  const agents = moduleAgents(moduleId).map((agent) => {
    const owned = names.filter((name) => owners.get(name) === agent);
    const runs = mine.filter((record) => owned.includes(record.name));
    const last = runs.at(-1) ?? null;
    const days = Array.from({ length: ACTIVITY_DAYS }, (_, index) => {
      const start = today - (ACTIVITY_DAYS - 1 - index) * 86400000;
      return runs.filter((record) => {
        const at = Date.parse(record.started_at);
        return at >= start && at < start + 86400000;
      }).length;
    });
    return {
      name: agent,
      routines: owned.length,
      runs_30d: runs.filter((record) => String(record.started_at) >= since).length,
      last_routine: last ? last.name : null,
      last_run_at: last ? String(last.started_at) : null,
      last_run_id: last ? String(last.id) : null,
      last_status: last ? statusWord(last.status) : 'never run',
      runs_by_day: days,
    };
  });
  const byEnd = (record) => String(record.ended_at ?? record.started_at);
  const stream = [...mine].sort((a, b) => byEnd(b).localeCompare(byEnd(a))).slice(0, STREAM_LINES).map((record) => ({
    id: String(record.id),
    at: String(record.ended_at ?? record.started_at),
    agent: owners.get(record.name) ?? null,
    routine: record.name,
    title: routineTitle(projectRoot, record.name),
    status: statusWord(record.status),
    minutes: typeof record.duration_ms === 'number' ? Math.round(record.duration_ms / 60000) : null,
    harness: clip(String(record.harness ?? ''), 40) || null,
    model: clip(String(record.model ?? ''), 60) || null,
  }));
  return { agents, stream };
}

/** Approvals this module asked for. `waiting_total` is the whole project. */
function approvalsPanel(dashboard, names, records) {
  const waiting = dashboard.approvals;
  const mine = waiting.filter((request) => names.includes(request.routine));
  return {
    waiting_total: waiting.length,
    waiting_module: mine.length,
    items: mine.slice(0, MAX_APPROVALS).map((request) => ({
      // **The request's id, so the page can say exactly what to approve.**
      id: typeof request.id === 'string' && /^[\w.:-]{1,80}$/.test(request.id) ? request.id : null,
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

/** The run that had started by the time a request was made. */
function runBefore(records, routine, at) {
  if (records === null || typeof routine !== 'string') return null;
  const mine = records.filter((record) => record.name === routine);
  const latest = mine.length > 0 ? String(mine.at(-1).id) : null;
  const asked = typeof at === 'string' ? Date.parse(at) : NaN;
  if (Number.isNaN(asked)) return latest;
  const before = mine.filter((record) => Date.parse(String(record.started_at)) <= asked).at(-1);
  return before ? String(before.id) : null;
}

/** A run status the page can print. */
function statusWord(status) {
  if (status === 'completed') return 'completed';
  if (status === 'failed') return 'failed';
  return 'cancelled';
}

function unavailable(reason) {
  return { unavailable: reason };
}

function clip(text, limit) {
  const value = String(text ?? '').replace(/\s+/g, ' ').trim();
  return value.length <= limit ? value : `${value.slice(0, limit - 1)}…`;
}
