/**
 * The dashboard's data, written from the ledger.
 *
 * **The founder's dashboard reads two files and, until now, nothing wrote
 * them.** `governance/measurements.json` feeds the Results panel and
 * `governance/costs.json` feeds the cost panel. This writes both from what
 * the measurement layer already holds: the run ledger, the asset registry,
 * the attribution links and the configuration.
 *
 * **Three kinds of number, and they are never mixed.** What the team did is
 * an activity: runs, deliverables, assets. What moved in the places the work
 * is aimed at is a leading indicator: search clicks, AI visibility. What the
 * business got is a commercial outcome: conversions and leads. A founder who
 * reads "47 deliverables" and "3 conversions" side by side, in one row, will
 * read them as the same kind of evidence, and they are not.
 *
 * **It is deterministic and offline.** The same ledger gives the same file,
 * the file is only rewritten when it would change, and nothing here reaches
 * a network. The file's own `generated_at` is the moment the content last
 * changed.
 *
 * **A figure nobody measured is not written.** A source with no closed window
 * contributes a line to `gaps`, with the reason, and no metric.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { readAssets } from './attribution.mjs';
import { readAnalyticsConfig } from './config.mjs';
import { EVENTS, emitEvent } from './events.mjs';
import { ledgerPaths, readLines, readRuns } from './ledger.mjs';
import { isGap } from './measure.mjs';
import { METRICS } from './objectives.mjs';
import { METERS } from './pricing.mjs';

/** The files the dashboard reads, relative to the project. */
export const MEASUREMENTS_PATH = 'governance/measurements.json';
export const COSTS_PATH = 'governance/costs.json';

/** The shapes of the two files. */
export const MEASUREMENTS_SCHEMA = 'luros.dashboard.measurements/1';
export const COSTS_SCHEMA = 'luros.dashboard.costs/1';

/** The three kinds of number. */
export const CATEGORIES = Object.freeze(['activity', 'leading', 'outcome']);

/**
 * What a link's metric is: a leading indicator or a commercial outcome.
 *
 * **Unknown metrics are leading.** Calling something a commercial outcome is
 * a claim about the business, so a metric has to be on this list to make it.
 */
const OUTCOME_METRICS = new Set(['conversions', 'campaign leads', 'revenue', 'signups']);

const DAY_MS = 86400000;

/** The words the dashboard shows for a link's metric. */
const LABELS = {
  clicks: 'Search clicks',
  impressions: 'Search impressions',
  conversions: 'Conversions',
  'campaign leads': 'Leads from campaigns',
  'ai visibility mentioned': 'AI assistants that mention you',
  'ai visibility cited': 'AI assistants that cite you',
};

const UNITS = {
  'ai visibility mentioned': '%',
  'ai visibility cited': '%',
};

/**
 * The ledger's name for each metric an agreement can carry.
 *
 * **Only the metrics a link can actually carry are named.** A module whose
 * metric has no ledger equivalent yet (social visits, paid leads) keeps its
 * own key, so it shows as "no measurement has been linked to this objective
 * yet" and is never given a number it did not earn.
 */
const AGREEMENT_METRICS = {
  organic_clicks: 'clicks',
  ai_visibility_mention_rate: 'ai visibility mentioned',
  tracked_conversions: 'conversions',
};

/** The objectives a `luros.objectives.agreement/1` carries, one per module. */
function fromAgreement(agreement) {
  if (agreement === null || typeof agreement !== 'object' || agreement.modules === null || typeof agreement.modules !== 'object') return [];
  return Object.values(agreement.modules)
    .filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.primary_metric_key === 'string')
    .map((entry) => ({
      metric: AGREEMENT_METRICS[entry.primary_metric_key] ?? entry.primary_metric_key,
      label: METRICS[entry.primary_metric_key]?.label,
      ...(typeof entry.target?.target_value === 'number' ? { target: entry.target.target_value } : {}),
    }));
}

/** Objectives, when the project has them. */
function readObjectives(project) {
  for (const path of [join('docs', 'analytics', 'objectives.json'), 'objectives.json']) {
    const file = join(project, path);
    if (!existsSync(file)) continue;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      const list = Array.isArray(parsed?.objectives) ? parsed.objectives : fromAgreement(parsed);
      return list.filter((entry) => entry !== null && typeof entry === 'object' && typeof entry.metric === 'string');
    } catch {
      return [];
    }
  }
  return [];
}

/** Rewrites a file only when its content, apart from the stamp, would change. */
function writeIfChanged(file, value) {
  const strip = (object) => JSON.stringify({ ...object, generated_at: null });
  if (existsSync(file)) {
    try {
      const before = JSON.parse(readFileSync(file, 'utf8'));
      if (strip(before) === strip(value)) return false;
    } catch { /* an unreadable file is replaced */ }
  }
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return true;
}

/** The activity metrics: what the team did. */
function activityMetrics(records, assets, now) {
  const window = 30 * DAY_MS;
  const inWindow = (stamp, offset) => {
    const time = Date.parse(stamp);
    return Number.isFinite(time) && time > now - window * (offset + 1) && time <= now - window * offset;
  };
  const count = (offset) => {
    const runs = records.filter((record) => record.kind === 'routine' && inWindow(record.started_at, offset));
    const done = runs.filter((record) => record.status === 'completed' && record.outcome !== 'deferred');
    return {
      runs: done.length,
      problems: runs.filter((record) => record.status === 'failed').length,
      deliverables: done.reduce((total, record) => total + (Array.isArray(record.deliverables) ? record.deliverables.length : 0), 0),
      assets: assets.filter((asset) => inWindow(asset.registered_at, offset)).length,
    };
  };
  const now30 = count(0);
  const before = count(1);
  const hasHistory = records.some((record) => inWindow(record.started_at, 1)) || assets.some((asset) => inWindow(asset.registered_at, 1));
  const windowOf = { from: new Date(now - window).toISOString(), to: new Date(now).toISOString(), days: 30 };
  const row = (label, field, unit) => ({
    label, value: now30[field], unit, previous: hasHistory ? before[field] : null,
    source: 'the run ledger', window: windowOf, category: 'activity', claim: null,
  });
  return [
    row('Routines completed', 'runs', 'runs'),
    row('Deliverables produced', 'deliverables', 'files'),
    row('Marketing assets published', 'assets', 'assets'),
    row('Routines that did not finish', 'problems', 'runs'),
  ];
}

/**
 * The leading indicators and outcomes: the latest link for each metric.
 *
 * **Every one carries its claim.** The dashboard can say "moved alongside"
 * and never "caused", because the field says which it is.
 */
function outcomeMetrics(links, objectives) {
  const latest = new Map();
  for (const link of links) {
    const value = link?.outcome?.value;
    if (isGap(value ?? { source: 'unavailable' }) || typeof value?.value !== 'number') continue;
    const key = `${link.outcome.source}|${link.outcome.metric}`;
    const held = latest.get(key);
    if (held === undefined || String(link.outcome.window?.to) > String(held.outcome.window?.to)) latest.set(key, link);
  }
  const metrics = [];
  const matched = new Set();
  for (const [key, link] of latest) {
    const metric = link.outcome.metric;
    const objective = objectives.find((entry) => entry.metric === metric && (entry.source === undefined || entry.source === link.outcome.source));
    if (objective !== undefined) matched.add(objective);
    metrics.push({
      label: LABELS[metric] ?? metric,
      value: link.outcome.value.value,
      unit: UNITS[metric] ?? '',
      previous: null,
      source: link.outcome.source,
      window: link.outcome.window,
      category: OUTCOME_METRICS.has(metric) ? 'outcome' : 'leading',
      claim: link.claim,
      ...(objective !== undefined && typeof objective.target === 'number' ? { target: objective.target } : {}),
      key,
    });
  }
  return { metrics: metrics.map(({ key, ...rest }) => rest), matched };
}

/** The cost file's content. */
function costsFrom(records, config, now) {
  const month = new Date(now).toISOString().slice(0, 7);
  const monthRecords = records.filter((record) => String(record.started_at).startsWith(month));
  const rows = new Map();
  let unpriced = 0;
  let priced = 0;
  let total = 0;
  let currency = null;
  let tokens = 0;
  let tokensKnown = 0;
  for (const record of monthRecords) {
    const key = record.agent ?? record.name;
    if (!rows.has(key)) rows.set(key, { agent: key, cost: 0, calls: 0, priced: 0 });
    const row = rows.get(key);
    row.calls += 1;
    const meter = (record.cost?.meters ?? []).find((entry) => entry.meter === METERS.MODEL_USAGE);
    if (meter === undefined || isGap(meter.amount)) {
      unpriced += 1;
    } else {
      priced += 1;
      row.priced += 1;
      row.cost += meter.amount.value;
      total += meter.amount.value;
      currency = currency ?? meter.currency ?? null;
    }
    const used = record.usage?.total_tokens;
    if (used !== undefined && !isGap(used)) { tokens += used.value; tokensKnown += 1; }
  }
  const by_agent = [...rows.values()].filter((row) => row.priced > 0).map(({ agent, cost, calls }) => ({
    agent, cost: Math.round(cost * 1e6) / 1e6, calls,
  })).sort((a, b) => b.cost - a.cost);
  const runs = monthRecords.length;
  return {
    schema: COSTS_SCHEMA,
    period: month,
    // **The total is stated only when every run in it was priced.** A total
    // assembled from some of the runs does not add up to the bill.
    total: runs > 0 && unpriced === 0 ? Math.round(total * 1e6) / 1e6 : null,
    partial_total: priced > 0 ? Math.round(total * 1e6) / 1e6 : null,
    currency: currency ?? config.currency ?? '',
    by_agent,
    runs,
    priced_runs: priced,
    unpriced_runs: unpriced,
    tokens: runs > 0 && tokensKnown === runs ? tokens : null,
    tokens_known_runs: tokensKnown,
    note: unpriced > 0
      ? `${unpriced} of ${runs} runs this month could not be priced, because the client reported no token counts or the model has no price. They are not counted as free.`
      : null,
    generated_at: new Date(now).toISOString(),
  };
}

/**
 * Writes `governance/measurements.json` and `governance/costs.json`.
 *
 * @param {object} input
 * @param {string} input.project the project root
 * @param {Date} [input.now]
 * @param {string} [input.analyticsDir] relative to the project
 * @returns {{written: string[], metrics: number, gaps: number, runs: number}}
 */
export function syncDashboardState({ project, now = new Date(), analyticsDir } = {}) {
  const { dir, config } = readAnalyticsConfig(project, analyticsDir === undefined ? {} : { dir: analyticsDir });
  const stamp = now.getTime();
  const { records } = readRuns(dir);
  const assets = readAssets(dir);
  const links = readLines(ledgerPaths(dir).links).values;
  const objectives = readObjectives(project);

  // **An empty ledger is not a count of zero.** A project whose routines
  // have not been recorded yet has not done nothing; it has not been
  // measured, and the panel says that instead of showing four zeros.
  const hasActivity = records.some((record) => record.kind === 'routine') || assets.length > 0;
  const activity = hasActivity ? activityMetrics(records, assets, stamp) : [];
  const { metrics: indicators, matched } = outcomeMetrics(links, objectives);

  const gaps = [];
  if (!hasActivity) {
    gaps.push({ label: 'What the team did', reason: 'no routine run has been recorded in the run ledger yet, so there is nothing to count' });
  }
  const dueAssets = assets.filter((asset) => asset.windows.some((window) => Date.parse(window.to) <= stamp));
  const linkedAssets = new Set(links.map((link) => link.activity?.asset_id).filter(Boolean));
  const waiting = assets.filter((asset) => asset.windows.length > 0 && !linkedAssets.has(asset.asset_id));
  if (assets.length > 0 && indicators.length === 0) {
    gaps.push({
      label: 'Results of the published assets',
      reason: dueAssets.length === 0
        ? `${assets.length} assets are registered and none has reached the end of its first measurement window yet`
        : 'a measurement window has closed but no connected source could say what happened in it',
    });
  }
  if (waiting.length > 0 && indicators.length > 0) {
    gaps.push({ label: 'Assets not yet measured', reason: `${waiting.length} registered assets have no measured outcome yet` });
  }
  for (const objective of objectives) {
    if (!matched.has(objective)) {
      gaps.push({ label: objective.label ?? objective.metric, reason: 'no measurement has been linked to this objective yet' });
    }
  }

  const metrics = [...activity, ...indicators];
  const measurements = {
    schema: MEASUREMENTS_SCHEMA,
    categories: {
      activity: 'What the team did',
      leading: 'Leading indicators: where the work is aimed',
      outcome: 'Commercial outcomes: what the business got',
    },
    metrics,
    gaps,
    generated_at: now.toISOString(),
  };
  const costs = costsFrom(records, config, stamp);

  const written = [];
  if (writeIfChanged(join(project, MEASUREMENTS_PATH), measurements)) written.push(MEASUREMENTS_PATH);
  if (writeIfChanged(join(project, COSTS_PATH), costs)) written.push(COSTS_PATH);
  if (written.length > 0) {
    emitEvent(dir, EVENTS.DASHBOARD_SYNCED, { files: written, metrics: metrics.length, gaps: gaps.length, runs: records.length });
  }
  return { written, metrics: metrics.length, gaps: gaps.length, runs: records.length };
}
