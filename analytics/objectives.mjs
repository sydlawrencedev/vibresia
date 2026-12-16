/**
 * The objectives agreement.
 *
 * **A guarantee is only as honest as the number it starts from.** The
 * baseline layer in `baseline.mjs` records what the kit itself cost. It says
 * nothing about what the customer's business was doing on the day Luros
 * arrived, what the customer and Luros agreed it should be doing ninety
 * days later, or whether the customer ever said yes. This module is that
 * record: `luros.objectives.agreement/1`.
 *
 * Four rules decide the shape of everything below, and each one is in the
 * code rather than in a document:
 *
 *   **A baseline is a `Measurement`.** It is `measured`, `derived` or
 *   `unavailable`, and `unavailable` has no number in it. A module with no
 *   verified baseline is `awaiting_data` and is not given a target, a start
 *   date or a clock. It is never given a zero.
 *
 *   **The clock starts at the acknowledgement and nowhere else.** A target
 *   with no recorded `agreed_by`, `agreed_at` and `agreement_hash` has no
 *   `guarantee_start_at`.
 *
 *   **What was agreed is never overwritten.** The `modules` block is the
 *   text the customer acknowledged and the hash covers it. A change is an
 *   amendment: a reason, a diff of what moved, and a fresh acknowledgement,
 *   chained to the hash before it. `verifyAgreement` replays the chain, so
 *   an edit made by hand shows up as a hash that no longer matches.
 *
 *   **Business metrics and source identifiers only.** The record holds no
 *   end-user personal data and no credential. A value that looks like a key
 *   is refused.
 *
 * Nothing here reaches the network, and importing it costs nothing. The
 * connectors are read by the caller and their snapshots are passed in, so
 * the whole of it can be tested with fixtures.
 */

import { createHash, randomBytes } from 'node:crypto';
import { join } from 'node:path';

import { appendLine, readJson, writeJson } from './ledger.mjs';
import {
  SOURCES, derived, gap, isGap, measured, valueOf,
} from './measure.mjs';

/** The shape of the agreement. */
export const OBJECTIVES_SCHEMA = 'luros.objectives.agreement/1';

/** The shape of one event in the event log. */
export const OBJECTIVES_EVENT_SCHEMA = 'luros.objectives.event/1';

/** The agreement's file, inside the analytics directory. */
export const OBJECTIVES_FILE = 'objectives.json';

/** The events' file, inside the analytics directory. */
export const OBJECTIVES_EVENTS_FILE = 'objectives-events.jsonl';

/**
 * The version of the customer-facing terms an acknowledgement is to.
 *
 * It is the date the personalised-guarantee terms were decided. An
 * agreement records the version it was signed under, so a later change to
 * the terms never reads back into an old agreement.
 */
export const TERMS_VERSION = 'guarantee-terms/2026-12-06';

/** The six paid modules. Every one of them is handled the same way. */
export const PAID_MODULES = ['search', 'social', 'ads', 'conversion', 'lifecycle', 'distribution'];

export const REVENUE_STAGES = ['pre_revenue', 'early_revenue', 'growing', 'established'];
export const SERVICE_TIERS = ['self-service', 'managed', 'agency'];
export const COHORTS = ['design_partner', 'ga', 'legacy_upgraded'];

/**
 * How a baseline came to be.
 *
 *   verified_history      28 days or more of connected history.
 *   retroactive_verified  an upgraded install, read from the 28 days
 *                         before its original install date.
 *   rebaselined_on_update an upgraded install with no such history, so a
 *                         forward baseline as of the update.
 *   initial_baseline_rule a newer site with less than 28 days, on a rule
 *                         the customer agreed in writing.
 *   manual_verified       a figure the customer evidenced by hand because
 *                         no connector reads that source yet.
 */
export const BASELINE_KINDS = [
  'verified_history', 'retroactive_verified', 'rebaselined_on_update', 'initial_baseline_rule', 'manual_verified',
];

/** The statuses a module can have in the agreement. */
export const MODULE_STATUSES = ['awaiting_data', 'proposed', 'agreed'];

/** The guarantee period, and the history a baseline wants. */
export const GUARANTEE_DAYS = 90;
export const MIN_BASELINE_DAYS = 28;

/** The events, as they are named in the event log. */
export const EVENTS = {
  BASELINE_CAPTURED: 'objectives.baseline_captured',
  TARGET_AGREED: 'objectives.target_agreed',
  TARGET_AMENDED: 'objectives.target_amended',
  DATA_INSUFFICIENT: 'objectives.data_insufficient',
};

/**
 * What each module is measured on.
 *
 * **A metric names the source that can read it.** `connector` is a source
 * the kit reads itself. `manual_verified` is the documented fallback for a
 * source with no connector yet (GA4 and CRM readers are #379): the customer
 * gives the figure with where it came from, and it is recorded as measured
 * by them, never inferred. The same record, validator and workflow serve
 * all six modules; only the metric differs.
 *
 * `uplift` is the proposal rule: bands by baseline size, so a site with 400
 * monthly clicks and one with 50,000 are not given the same sentence.
 */
export const METRICS = {
  organic_clicks: {
    module: 'search',
    label: 'Organic search clicks',
    unit: 'clicks per 28 days',
    connector: 'gsc',
    uplift: [{ upTo: 500, pct: 0.3, floor: 25 }, { upTo: 5000, pct: 0.2, floor: 100 }, { upTo: 50000, pct: 0.15, floor: 750 }, { pct: 0.1, floor: 5000 }],
  },
  ai_visibility_mention_rate: {
    module: 'search',
    label: 'Share of tracked AI-assistant prompts that mention the product',
    unit: 'percentage points',
    connector: 'ai-visibility',
    uplift: [{ upTo: 20, pct: 0.5, floor: 5 }, { upTo: 60, pct: 0.25, floor: 8 }, { pct: 0.1, floor: 5 }],
  },
  social_referred_visits: {
    module: 'social',
    label: 'Visits referred from social channels',
    unit: 'visits per 28 days',
    connector: null,
    uplift: [{ upTo: 200, pct: 0.4, floor: 40 }, { upTo: 2000, pct: 0.25, floor: 100 }, { pct: 0.15, floor: 500 }],
  },
  paid_qualified_leads: {
    module: 'ads',
    label: 'Qualified leads from paid channels',
    unit: 'leads per 28 days',
    connector: null,
    uplift: [{ upTo: 20, pct: 0.35, floor: 5 }, { upTo: 200, pct: 0.2, floor: 15 }, { pct: 0.12, floor: 50 }],
  },
  tracked_conversions: {
    module: 'conversion',
    label: 'Tracked conversion events',
    unit: 'conversions per 28 days',
    connector: 'posthog',
    uplift: [{ upTo: 30, pct: 0.35, floor: 8 }, { upTo: 300, pct: 0.2, floor: 20 }, { pct: 0.12, floor: 60 }],
  },
  activated_accounts: {
    module: 'lifecycle',
    label: 'New accounts reaching the activation moment',
    unit: 'accounts per 28 days',
    connector: null,
    uplift: [{ upTo: 20, pct: 0.35, floor: 5 }, { upTo: 200, pct: 0.2, floor: 15 }, { pct: 0.12, floor: 50 }],
  },
  partner_referred_leads: {
    module: 'distribution',
    label: 'Leads referred by partners and directories',
    unit: 'leads per 28 days',
    connector: null,
    uplift: [{ upTo: 10, pct: 0.5, floor: 3 }, { upTo: 100, pct: 0.25, floor: 8 }, { pct: 0.15, floor: 25 }],
  },
};

/** The metric each module is agreed on unless the customer picks another. */
export const PRIMARY_METRIC = {
  search: 'organic_clicks',
  social: 'social_referred_visits',
  ads: 'paid_qualified_leads',
  conversion: 'tracked_conversions',
  lifecycle: 'activated_accounts',
  distribution: 'partner_referred_leads',
};

/** What the customer keeps up for the guarantee to hold. */
export function defaultDependencies(metricKey) {
  const connector = METRICS[metricKey]?.connector ?? null;
  const list = [
    {
      id: 'approvals_within_14_days',
      description: 'Decide required MODIFY and PUBLISH approvals within 14 days.',
    },
    {
      id: 'tracking_not_removed',
      description: 'Do not remove the tracking that measures this target.',
    },
  ];
  list.unshift({
    id: connector === null ? 'evidence_available' : `${connector}_read_access`,
    description: connector === null
      ? 'Keep the evidence behind the manually verified figure available for the Day-90 check.'
      : `Keep the read-only ${connector} connection active.`,
  });
  return list;
}

/* ---------------------------------------------------------------------------
 * Hashing
 * ------------------------------------------------------------------------ */

/** JSON with the keys sorted, so the same content always hashes the same. */
export function canonicalJson(value) {
  if (value === undefined) return 'null';
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map((entry) => canonicalJson(entry)).join(',')}]`;
  const keys = Object.keys(value).filter((key) => value[key] !== undefined).sort();
  return `{${keys.map((key) => `${JSON.stringify(key)}:${canonicalJson(value[key])}`).join(',')}}`;
}

/** A SHA-256 over the canonical form of a value. */
export function hashOf(value) {
  return `sha256:${createHash('sha256').update(canonicalJson(value)).digest('hex')}`;
}

/** The part of an agreement the acknowledgement covers. */
function agreedContent(agreement) {
  return {
    schema: agreement.schema,
    agreement_id: agreement.agreement_id,
    context: agreement.context,
    modules: agreement.modules,
  };
}

/** The hash an acknowledgement records. It covers the signature as well as the terms. */
export function agreementHashFor(agreement, { agreed_by, agreed_at, terms_version }) {
  return hashOf({ content: agreedContent(agreement), agreed_by, agreed_at, terms_version });
}

/* ---------------------------------------------------------------------------
 * Dates
 * ------------------------------------------------------------------------ */

const DAY_MS = 86_400_000;

/** A date as `YYYY-MM-DD`, from a Date or an ISO string. */
function dayOf(value) {
  const parsed = value instanceof Date ? value : new Date(value);
  return Number.isNaN(parsed.getTime()) ? null : parsed.toISOString().slice(0, 10);
}

/** The days a window covers, both ends counted. */
export function windowDays(from, to) {
  const start = Date.parse(dayOf(from) ?? '');
  const end = Date.parse(dayOf(to) ?? '');
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) return null;
  return Math.round((end - start) / DAY_MS) + 1;
}

function addDays(iso, days) {
  return new Date(Date.parse(iso) + days * DAY_MS).toISOString();
}

/* ---------------------------------------------------------------------------
 * The baseline
 * ------------------------------------------------------------------------ */

/**
 * Reads one metric's baseline out of the connectors' snapshots.
 *
 * **A snapshot that is not available is a gap with its own reason.** The
 * reason is carried through, so the customer is told which connection to
 * fix rather than that "data is missing".
 *
 * @param {string} metricKey
 * @param {object[]} snapshots the connectors' snapshots
 * @returns {{measurement: object, window: object|null, source: string|null}}
 */
export function readConnectorBaseline(metricKey, snapshots = []) {
  const metric = METRICS[metricKey];
  if (metric === undefined || metric.connector === null) {
    return { measurement: gap('none', 'no connector reads this metric yet'), window: null, source: null };
  }
  const snapshot = (snapshots ?? []).find((entry) => entry?.source === metric.connector) ?? null;
  if (snapshot === null) {
    return {
      measurement: gap(metric.connector, `the ${metric.connector} source was not read`),
      window: null,
      source: metric.connector,
    };
  }
  if (snapshot.available !== true) {
    return {
      measurement: gap(metric.connector, snapshot.reason ?? `the ${metric.connector} source is not connected`),
      window: null,
      source: metric.connector,
    };
  }
  if (metricKey === 'organic_clicks') {
    const current = snapshot.current ?? null;
    const clicks = current?.clicks;
    if (isGap(clicks)) {
      return {
        measurement: gap('gsc', clicks?.detail ?? 'the Search Console read holds no click count'),
        window: null,
        source: 'gsc',
      };
    }
    const days = snapshot.days ?? windowDays(current.from, current.to);
    const window = { from: dayOf(current.from), to: dayOf(current.to), days: Number.isFinite(days) ? days : null };
    // **The figure is scaled to 28 days.** A 28-day export is read as it
    // is; any other length is divided out, and the measurement says so.
    if (window.days === MIN_BASELINE_DAYS || window.days === null) {
      return { measurement: { ...clicks }, window, source: 'gsc' };
    }
    return {
      measurement: derived(
        Math.round((clicks.value / window.days) * MIN_BASELINE_DAYS),
        'gsc',
        `${clicks.value} clicks over ${window.days} days, scaled to 28 days`,
      ),
      window,
      source: 'gsc',
    };
  }
  if (metricKey === 'tracked_conversions') {
    if (isGap(snapshot.conversions)) {
      return {
        measurement: gap('posthog', snapshot.conversions?.detail ?? 'PostHog holds no conversion count'),
        window: null,
        source: 'posthog',
      };
    }
    const days = Number.isFinite(snapshot.days) ? snapshot.days : null;
    const to = dayOf(snapshot.read_at ?? new Date());
    const window = { from: days === null ? null : dayOf(addDays(to, -(days - 1))), to, days };
    if (days === null || days === MIN_BASELINE_DAYS) {
      return { measurement: { ...snapshot.conversions }, window, source: 'posthog' };
    }
    return {
      measurement: derived(
        Math.round((snapshot.conversions.value / days) * MIN_BASELINE_DAYS),
        'posthog',
        `${snapshot.conversions.value} conversions over ${days} days, scaled to 28 days`,
      ),
      window,
      source: 'posthog',
    };
  }
  if (metricKey === 'ai_visibility_mention_rate') {
    return readAiVisibilityBaseline(snapshot);
  }
  return { measurement: gap(metric.connector, 'this metric has no reader'), window: null, source: metric.connector };
}

/**
 * The AI visibility baseline: the mean overall mention rate of the measured
 * runs of one kind. Weekly and monthly runs use different prompt sets, so
 * they are never mixed.
 */
function readAiVisibilityBaseline(snapshot) {
  const points = (snapshot.series ?? []).filter((point) => point?.measured === true
    && !isGap(point.scores?.Overall?.mentioned));
  const byKind = new Map();
  for (const point of points) byKind.set(point.kind ?? 'unknown', [...(byKind.get(point.kind ?? 'unknown') ?? []), point]);
  const best = [...byKind.values()].sort((a, b) => b.length - a.length)[0] ?? [];
  if (best.length < 3) {
    return {
      measurement: gap('ai-visibility', `${best.length} measured run${best.length === 1 ? '' : 's'} of one kind; at least 3 are needed for a baseline`),
      window: null,
      source: 'ai-visibility',
    };
  }
  const dates = best.map((point) => point.date).sort();
  const days = windowDays(dates[0], dates[dates.length - 1]);
  const mean = best.reduce((total, point) => total + point.scores.Overall.mentioned.value, 0) / best.length;
  return {
    measurement: derived(
      Math.round(mean * 10) / 10,
      'ai-visibility',
      `the mean overall mention rate of ${best.length} measured ${best[0].kind ?? ''} runs`.replace('  ', ' '),
    ),
    window: { from: dayOf(dates[0]), to: dayOf(dates[dates.length - 1]), days },
    source: 'ai-visibility',
  };
}

/**
 * A figure the customer evidenced by hand.
 *
 * **It is recorded as measured, by them.** The origin names who verified it
 * and the detail holds the evidence, so a reader sees where it came from. A
 * figure with no evidence is refused, because "the customer said so" with
 * nothing behind it is the guess this layer exists to avoid.
 */
export function manualBaseline({ value, from, to, verified_by: verifiedBy, evidence }) {
  const problems = [];
  if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) problems.push('a manual baseline needs a finite number that is not negative');
  if (typeof verifiedBy !== 'string' || verifiedBy.trim() === '') problems.push('a manual baseline needs the name of who verified it');
  if (typeof evidence !== 'string' || evidence.trim() === '') problems.push('a manual baseline needs the evidence it came from');
  const days = windowDays(from, to);
  if (days === null) problems.push('a manual baseline needs the window it covers, as two dates');
  if (problems.length > 0) return { ok: false, problems };
  return {
    ok: true,
    measurement: measured(value, `manual_verified:${verifiedBy.trim()}`, evidence.trim()),
    window: { from: dayOf(from), to: dayOf(to), days },
  };
}

/**
 * Which kind of baseline a reading is.
 *
 * `legacy_upgraded` installs are `retroactive_verified` when the window
 * ends before the original install date, and `rebaselined_on_update`
 * otherwise. A reading read by hand is `manual_verified`. Anything shorter
 * than 28 days is on an initial rule or it is not a baseline.
 */
export function baselineKindFor({
  cohort, source, window, installedAt = null, override = null,
}) {
  if (override !== null) return override;
  if (source === 'manual') return 'manual_verified';
  if (cohort === 'legacy_upgraded') {
    const installed = installedAt === null ? null : dayOf(installedAt);
    if (installed !== null && window?.to !== null && window?.to !== undefined && window.to <= installed
      && (window.days ?? 0) >= MIN_BASELINE_DAYS) return 'retroactive_verified';
    return 'rebaselined_on_update';
  }
  if ((window?.days ?? 0) >= MIN_BASELINE_DAYS) return 'verified_history';
  return 'initial_baseline_rule';
}

/**
 * Captures the baseline of one module.
 *
 * Returns the module's entry for the agreement. **The status says whether
 * it can carry a target:** a measured or derived figure over a long enough
 * window is `proposed`; everything else is `awaiting_data` with its reasons.
 *
 * @param {object} options
 * @param {string} options.module
 * @param {string} [options.metricKey]
 * @param {object[]} [options.snapshots] the connectors' snapshots
 * @param {object} [options.manual] `manualBaseline`'s input, when no connector reads the metric
 * @param {string} options.cohort
 * @param {string|null} [options.installedAt]
 * @param {string|null} [options.initialRule] the rule agreed for a short history
 * @param {Date} [options.now]
 */
export function captureModuleBaseline({
  module, metricKey = null, snapshots = [], manual = null, cohort = 'ga', installedAt = null,
  initialRule = null, baselineKind = null, now = new Date(),
}) {
  if (!PAID_MODULES.includes(module)) throw new Error(`"${module}" is not a paid module: ${PAID_MODULES.join(', ')}`);
  const key = metricKey ?? PRIMARY_METRIC[module];
  const metric = METRICS[key];
  if (metric === undefined || metric.module !== module) {
    throw new Error(`"${key}" is not a metric of the ${module} module`);
  }

  let measurement;
  let window;
  let source;
  const reasons = [];
  let manualFigure = null;
  if (manual !== null) {
    manualFigure = manualBaseline(manual);
    if (!manualFigure.ok) reasons.push(...manualFigure.problems);
  }
  if (manualFigure?.ok) {
    ({ measurement, window } = manualFigure);
    source = 'manual';
  } else {
    const read = readConnectorBaseline(key, snapshots);
    ({ measurement, window } = read);
    source = read.source;
    if (isGap(measurement)) {
      reasons.push(metric.connector === null
        ? `no connector reads ${metric.label.toLowerCase()} yet; give a manually verified figure with its evidence`
        : measurement.detail);
    }
  }

  let kind = null;
  if (!isGap(measurement)) {
    kind = baselineKindFor({
      cohort, source, window, installedAt, override: baselineKind,
    });
    const short = (window?.days ?? 0) < MIN_BASELINE_DAYS;
    if (short && kind !== 'initial_baseline_rule' && kind !== 'rebaselined_on_update') {
      reasons.push(`the baseline covers ${window?.days ?? 'an unknown number of'} days; ${MIN_BASELINE_DAYS} are needed`);
    }
    if (kind === 'initial_baseline_rule' && (typeof initialRule !== 'string' || initialRule.trim() === '')) {
      reasons.push('history is shorter than 28 days, so an explicit initial baseline rule must be agreed before Day 0');
    }
  }

  const ready = reasons.length === 0 && !isGap(measurement);
  return {
    module,
    status: ready ? 'proposed' : 'awaiting_data',
    primary_metric_key: key,
    measurement_source: source === 'manual'
      ? { kind: 'manual_verified', origin: measurement.origin }
      : { kind: source === null ? 'none' : 'connector', origin: source ?? 'none' },
    baseline: {
      baseline_kind: kind,
      initial_baseline_rule: kind === 'initial_baseline_rule' && typeof initialRule === 'string' && initialRule.trim() !== '' ? initialRule.trim() : null,
      baseline_window: window ?? null,
      baseline_measurement: measurement,
      captured_at: now.toISOString(),
    },
    target: null,
    data_gaps: ready ? [] : reasons.map((reason) => ({ field: 'baseline', reason })),
  };
}

/* ---------------------------------------------------------------------------
 * Readiness and routing
 * ------------------------------------------------------------------------ */

/**
 * Whether a prospect is on a path to the guarantee at all.
 *
 * **Routing is honest and is not a refusal.** A pre-revenue prospect and an
 * agency licence can still record a baseline and targets for their own use;
 * they simply do not start a guarantee clock. The reason is recorded so the
 * conversation with them is not a surprise.
 */
export function guaranteeRoute(context) {
  const reasons = [];
  if (context.service_tier === 'agency') {
    reasons.push('agency licences do not carry the personalised 90-day guarantee');
  }
  if (context.revenue_stage === 'pre_revenue') {
    reasons.push('pre-revenue businesses are outside the launch customer profile, so no guarantee clock starts');
  }
  return { eligible: reasons.length === 0, reasons };
}

/**
 * What stands between the agreement and a guarantee clock.
 *
 * @returns {{ready: boolean, route: string, gaps: object[]}}
 */
export function assessReadiness(agreement) {
  const route = guaranteeRoute(agreement.context ?? {});
  const gaps = [];
  for (const [id, entry] of Object.entries(agreement.modules ?? {})) {
    for (const item of entry.data_gaps ?? []) gaps.push({ module: id, field: item.field, reason: item.reason });
  }
  const modules = Object.values(agreement.modules ?? {});
  const usable = modules.filter((entry) => entry.status !== 'awaiting_data');
  let routeName = 'awaiting_data';
  if (!route.eligible) routeName = 'not_guarantee_eligible';
  else if (usable.length > 0 && gaps.length === 0) routeName = 'ready';
  else if (usable.length > 0) routeName = 'partly_ready';
  return {
    ready: routeName === 'ready',
    route: routeName,
    guarantee_eligible: route.eligible,
    guarantee_reasons: route.reasons,
    gaps,
  };
}

/* ---------------------------------------------------------------------------
 * Targets
 * ------------------------------------------------------------------------ */

/**
 * A realistic target, grounded in the baseline.
 *
 * **The uplift is a band of the baseline's own size**, with a floor so a
 * small number is not given a target that one lucky day would reach.
 * The rationale prints the arithmetic, so the customer can argue with it.
 */
export function proposeTarget(metricKey, baselineValue) {
  const metric = METRICS[metricKey];
  if (metric === undefined) throw new Error(`unknown metric "${metricKey}"`);
  if (typeof baselineValue !== 'number' || !Number.isFinite(baselineValue)) {
    throw new Error('a target is proposed from a measured baseline, never from a gap');
  }
  if (metric.unit === 'percentage points' && baselineValue >= 100) {
    throw new Error('a baseline of 100 points leaves nothing to improve, so no target is proposed');
  }
  const band = metric.uplift.find((entry) => entry.upTo === undefined || baselineValue < entry.upTo)
    ?? metric.uplift[metric.uplift.length - 1];
  const rawDelta = Math.max(Math.ceil(baselineValue * band.pct), band.floor);
  const delta = metric.unit === 'percentage points' ? Math.min(rawDelta, 100 - baselineValue) : rawDelta;
  const targetValue = Math.round((baselineValue + delta) * 10) / 10;
  return {
    metric_key: metricKey,
    direction: 'increase',
    target_value: targetValue,
    target_delta: Math.round((targetValue - baselineValue) * 10) / 10,
    target_delta_pct: baselineValue === 0 ? null : Math.round(((targetValue - baselineValue) / baselineValue) * 1000) / 10,
    basis: 'proposed_by_luros',
    rationale: `From a baseline of ${baselineValue} ${metric.unit}, the ${band.upTo === undefined ? 'top' : `under-${band.upTo}`} band is +${Math.round(band.pct * 100)}% with a floor of ${band.floor}, giving +${delta}.`,
  };
}

/**
 * Fills proposed targets into the modules that are ready.
 *
 * `overrides` maps a module to a target value the customer chose; that
 * target is recorded as `customer_set`, not as ours.
 */
export function proposeTargets(agreement, overrides = {}) {
  const next = structuredClone(agreement);
  for (const [id, entry] of Object.entries(next.modules)) {
    if (entry.status === 'agreed' || entry.status === 'awaiting_data') continue;
    const baseline = valueOf(entry.baseline.baseline_measurement);
    if (baseline === null) continue;
    const proposal = proposeTarget(entry.primary_metric_key, baseline);
    if (overrides[id] !== undefined) {
      const chosen = Number(overrides[id]);
      if (!Number.isFinite(chosen) || chosen <= baseline) {
        throw new Error(`the ${id} target must be a number above its baseline of ${baseline}`);
      }
      proposal.target_value = chosen;
      proposal.target_delta = Math.round((chosen - baseline) * 10) / 10;
      proposal.target_delta_pct = baseline === 0 ? null : Math.round(((chosen - baseline) / baseline) * 1000) / 10;
      proposal.basis = 'customer_set';
      proposal.rationale = `The customer chose ${chosen} against a baseline of ${baseline}.`;
    }
    entry.target = {
      ...proposal,
      measurement_window_days: GUARANTEE_DAYS,
      guarantee_start_at: null,
      guarantee_end_at: null,
      dependency_requirements: defaultDependencies(entry.primary_metric_key),
    };
  }
  return next;
}

/* ---------------------------------------------------------------------------
 * The agreement
 * ------------------------------------------------------------------------ */

/** A draft agreement: the context and the baselines, with nobody having agreed to anything. */
export function createDraft({ context, modules, outcomeReporting = null, now = new Date() }) {
  const entries = {};
  for (const entry of modules) entries[entry.module] = entry;
  return {
    schema: OBJECTIVES_SCHEMA,
    agreement_id: `obj_${now.toISOString().slice(0, 10).replace(/-/g, '')}_${randomBytes(4).toString('hex')}`,
    created_at: now.toISOString(),
    status: 'draft',
    context: {
      revenue_stage: context.revenue_stage,
      business_model: context.business_model,
      target_audience: context.target_audience,
      primary_commercial_goal: context.primary_commercial_goal,
      service_tier: context.service_tier,
      cohort: context.cohort,
      installed_at: context.installed_at ?? null,
      site: context.site ?? null,
    },
    outcome_reporting: outcomeReporting ?? defaultOutcomeReporting(context.service_tier, now),
    modules: entries,
    agreement: null,
    amendments: [],
  };
}

/**
 * Outcome reporting consent.
 *
 * **Managed accounts report automatically; everyone else opts in.** It sits
 * outside the hash because consent is not a term of the target and can be
 * given or withdrawn without re-agreeing one.
 */
export function defaultOutcomeReporting(serviceTier, now = new Date()) {
  const managed = serviceTier === 'managed';
  return {
    operational_monitoring: managed,
    basis: managed ? 'managed_automatic' : 'not_opted_in',
    updated_at: now.toISOString(),
  };
}

/** The modules whose targets are ready to be agreed. */
function agreeable(agreement) {
  return Object.values(agreement.modules).filter((entry) => entry.status === 'proposed'
    && entry.target !== null && !isGap(entry.baseline.baseline_measurement));
}

/**
 * The customer's acknowledgement.
 *
 * Starts the guarantee clock for each agreed module, when the customer is
 * on a path to the guarantee. **The clock needs a named actor, a verified
 * baseline and a target.** A module still awaiting data is left out, and it
 * can join later by amendment.
 */
export function acknowledge(agreement, { agreed_by: agreedBy, now = new Date(), terms_version: termsVersion = TERMS_VERSION } = {}) {
  if (agreement.status === 'agreed') throw new Error('this agreement has been acknowledged; change it by amendment');
  if (typeof agreedBy !== 'string' || agreedBy.trim() === '') {
    throw new Error('an acknowledgement needs the name of the person agreeing');
  }
  const ready = agreeable(agreement);
  if (ready.length === 0) {
    throw new Error('there is no module with a verified baseline and a target to agree; the clock cannot start');
  }
  const next = structuredClone(agreement);
  const route = guaranteeRoute(next.context);
  const agreedAt = now.toISOString();
  for (const entry of ready) {
    const target = next.modules[entry.module].target;
    next.modules[entry.module].status = 'agreed';
    if (route.eligible) {
      target.guarantee_start_at = agreedAt;
      target.guarantee_end_at = addDays(agreedAt, target.measurement_window_days);
    }
  }
  const agreedBy_ = agreedBy.trim();
  next.status = 'agreed';
  next.guarantee = { eligible: route.eligible, reasons: route.reasons };
  next.agreement = {
    agreed_by: agreedBy_,
    agreed_at: agreedAt,
    terms_version: termsVersion,
    agreement_hash: agreementHashFor(next, { agreed_by: agreedBy_, agreed_at: agreedAt, terms_version: termsVersion }),
  };
  return next;
}

/** Reads a dotted path out of a value. */
function getPath(value, path) {
  return path.split('.').reduce((carry, key) => (carry === null || carry === undefined ? undefined : carry[key]), value);
}

/** Sets a dotted path, creating the objects on the way. */
function setPath(value, path, to) {
  const keys = path.split('.');
  let cursor = value;
  for (const key of keys.slice(0, -1)) {
    if (cursor[key] === null || typeof cursor[key] !== 'object') cursor[key] = {};
    cursor = cursor[key];
  }
  cursor[keys[keys.length - 1]] = to;
}

/** The leaf changes between two values, as `{path, from, to}`. */
export function diffTerms(before, after, prefix = '') {
  const isObject = (value) => value !== null && typeof value === 'object' && !Array.isArray(value);
  if (isObject(before) && isObject(after)) {
    const diffs = [];
    for (const key of [...new Set([...Object.keys(before), ...Object.keys(after)])].sort()) {
      diffs.push(...diffTerms(before[key], after[key], prefix === '' ? key : `${prefix}.${key}`));
    }
    return diffs;
  }
  if (canonicalJson(before) === canonicalJson(after)) return [];
  return [{ path: prefix, from: before === undefined ? null : before, to: after === undefined ? null : after }];
}

/** The terms in force: the agreed text with every amendment applied in order. */
export function effectiveTerms(agreement) {
  const terms = structuredClone(agreedContent(agreement));
  for (const amendment of agreement.amendments ?? []) {
    for (const change of amendment.diff) setPath(terms, change.path, change.to);
  }
  return terms;
}

/** The hash an amendment records. It is chained to the one before it. */
function amendmentHash(amendment) {
  return hashOf({
    seq: amendment.seq,
    at: amendment.at,
    reason: amendment.reason,
    diff: amendment.diff,
    previous_hash: amendment.previous_hash,
    acknowledged_by: amendment.acknowledged_by,
    acknowledged_at: amendment.acknowledged_at,
    terms_version: amendment.terms_version,
  });
}

/**
 * Amends an acknowledged agreement.
 *
 * **Every change to what was agreed is an amendment**, so every change needs
 * a reason and a fresh acknowledgement from a named person. The diff is
 * worked out from the terms in force, so the `from` of each change is a fact
 * and cannot be typed in. The agreed text itself is not touched.
 *
 * @param {object} agreement
 * @param {object} options
 * @param {Array<{path: string, to: *}>} options.changes dotted paths under `context` or `modules`
 * @param {string} options.reason
 * @param {string} options.acknowledged_by
 */
export function amendAgreement(agreement, {
  changes, reason, acknowledged_by: acknowledgedBy, now = new Date(), terms_version: termsVersion = TERMS_VERSION,
}) {
  if (agreement.status !== 'agreed') throw new Error('only an acknowledged agreement is amended; edit a draft directly');
  if (typeof reason !== 'string' || reason.trim() === '') throw new Error('an amendment needs the reason for it');
  if (typeof acknowledgedBy !== 'string' || acknowledgedBy.trim() === '') {
    throw new Error('an amendment needs the name of the person re-acknowledging it');
  }
  if (!Array.isArray(changes) || changes.length === 0) throw new Error('an amendment needs at least one change');
  for (const change of changes) {
    if (typeof change?.path !== 'string' || !/^(context|modules)\./.test(change.path)) {
      throw new Error(`"${change?.path}" is not a path an amendment can change; it must start with context. or modules.`);
    }
  }
  const before = effectiveTerms(agreement);
  const after = structuredClone(before);
  for (const change of changes) setPath(after, change.path, change.to);
  const diff = diffTerms(before, after);
  if (diff.length === 0) throw new Error('that amendment changes nothing');

  const previous = agreement.amendments.length === 0
    ? agreement.agreement.agreement_hash
    : agreement.amendments[agreement.amendments.length - 1].amendment_hash;
  const record = {
    seq: agreement.amendments.length + 1,
    at: now.toISOString(),
    reason: reason.trim(),
    diff,
    previous_hash: previous,
    acknowledged_by: acknowledgedBy.trim(),
    acknowledged_at: now.toISOString(),
    terms_version: termsVersion,
  };
  record.amendment_hash = amendmentHash(record);
  const next = structuredClone(agreement);
  next.amendments = [...next.amendments, record];
  return next;
}

/**
 * The module changes that move a module with a verified baseline into the
 * agreement after it was signed.
 */
export function activationChanges(agreement, entry, { now = new Date() } = {}) {
  const route = guaranteeRoute(effectiveTerms(agreement).context);
  const withTarget = proposeTargets({ modules: { [entry.module]: entry } }, {}).modules[entry.module];
  const target = withTarget.target;
  if (route.eligible) {
    target.guarantee_start_at = now.toISOString();
    target.guarantee_end_at = addDays(now.toISOString(), target.measurement_window_days);
  }
  return [{ path: `modules.${entry.module}`, to: { ...withTarget, status: 'agreed' } }];
}

/* ---------------------------------------------------------------------------
 * Validation
 * ------------------------------------------------------------------------ */

const SECRET_PATTERN = /\b(phx_[A-Za-z0-9]{8,}|sk_(?:live|test)_[A-Za-z0-9]{8,}|sk-[A-Za-z0-9]{20,}|ghp_[A-Za-z0-9]{20,}|xox[abp]-[A-Za-z0-9-]{10,})|Bearer\s+[A-Za-z0-9._-]{16,}/;
const EMAIL_PATTERN = /[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/;
const ACTOR_PATHS = new Set(['agreement.agreed_by']);

/** Every string in a value, with its path. */
function strings(value, path = '') {
  if (typeof value === 'string') return [[path, value]];
  if (value === null || typeof value !== 'object') return [];
  return Object.entries(value).flatMap(([key, child]) => strings(child, path === '' ? key : `${path}.${key}`));
}

/** Checks a measurement's provenance. */
function checkMeasurement(measurement, where, errors) {
  if (measurement === null || typeof measurement !== 'object') {
    errors.push(`${where} is not a measurement`);
    return;
  }
  if (!SOURCES.includes(measurement.source)) {
    errors.push(`${where}.source must be one of ${SOURCES.join(', ')}`);
    return;
  }
  if (measurement.source === 'unavailable') {
    // **An unavailable figure is never coerced to a number.**
    if (measurement.value !== null) errors.push(`${where} is unavailable and must have no value, not ${JSON.stringify(measurement.value)}`);
    return;
  }
  if (typeof measurement.value !== 'number' || !Number.isFinite(measurement.value)) {
    errors.push(`${where} is ${measurement.source} and needs a finite number`);
  }
  if (typeof measurement.origin !== 'string' || measurement.origin === '' || measurement.origin === 'none') {
    errors.push(`${where} needs an origin: a ${measurement.source} figure with no source is a guess`);
  }
  if (typeof measurement.detail !== 'string' || measurement.detail.trim() === '') {
    errors.push(`${where} needs a detail saying what was read`);
  }
}

function checkModule(entry, id, errors) {
  const where = `modules.${id}`;
  if (!PAID_MODULES.includes(id)) errors.push(`${where} is not a paid module`);
  if (entry === null || typeof entry !== 'object') {
    errors.push(`${where} is not an object`);
    return;
  }
  if (!MODULE_STATUSES.includes(entry.status)) errors.push(`${where}.status must be one of ${MODULE_STATUSES.join(', ')}`);
  const metric = METRICS[entry.primary_metric_key];
  if (metric === undefined || metric.module !== id) errors.push(`${where}.primary_metric_key is not a metric of this module`);
  const baseline = entry.baseline;
  if (baseline === null || typeof baseline !== 'object') {
    errors.push(`${where}.baseline is missing`);
    return;
  }
  checkMeasurement(baseline.baseline_measurement, `${where}.baseline.baseline_measurement`, errors);
  const unavailable = isGap(baseline.baseline_measurement);
  if (!unavailable && !BASELINE_KINDS.includes(baseline.baseline_kind)) {
    errors.push(`${where}.baseline.baseline_kind must be one of ${BASELINE_KINDS.join(', ')}`);
  }
  if (unavailable && entry.status !== 'awaiting_data') {
    errors.push(`${where} has no verified baseline, so it can only be awaiting_data`);
  }
  if (unavailable && entry.target !== null) errors.push(`${where} has a target but no verified baseline`);
  if (!unavailable) {
    if (baseline.baseline_window === null || typeof baseline.baseline_window !== 'object') {
      errors.push(`${where}.baseline.baseline_window is missing`);
    }
    if (typeof entry.measurement_source?.kind !== 'string') errors.push(`${where}.measurement_source is missing`);
  }
  if (entry.status === 'awaiting_data') {
    if (entry.target !== null) errors.push(`${where} is awaiting data and must have no target`);
    if (!Array.isArray(entry.data_gaps) || entry.data_gaps.length === 0) {
      errors.push(`${where} is awaiting data and must say what is missing`);
    }
    return;
  }
  const target = entry.target;
  if (target === null || typeof target !== 'object') {
    if (entry.status === 'agreed') errors.push(`${where} is agreed and has no target`);
    return;
  }
  for (const field of ['target_value', 'target_delta', 'measurement_window_days']) {
    if (typeof target[field] !== 'number' || !Number.isFinite(target[field])) errors.push(`${where}.target.${field} must be a number`);
  }
  const base = valueOf(baseline.baseline_measurement);
  if (base !== null && typeof target.target_value === 'number' && target.target_value <= base) {
    errors.push(`${where}.target.target_value must be above the baseline of ${base}`);
  }
  if (!Array.isArray(target.dependency_requirements) || target.dependency_requirements.length === 0) {
    errors.push(`${where}.target.dependency_requirements must list what the customer keeps up`);
  }
  if (entry.status === 'agreed' && target.guarantee_start_at !== null) {
    if (!Number.isFinite(Date.parse(target.guarantee_start_at)) || !Number.isFinite(Date.parse(target.guarantee_end_at))) {
      errors.push(`${where}.target guarantee dates are not valid`);
    }
  }
}

/**
 * Validates an agreement's shape.
 *
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateAgreement(agreement) {
  const errors = [];
  if (agreement === null || typeof agreement !== 'object' || Array.isArray(agreement)) {
    return { ok: false, errors: ['the agreement is not an object'] };
  }
  if (agreement.schema !== OBJECTIVES_SCHEMA) errors.push(`schema must be ${OBJECTIVES_SCHEMA}`);
  if (typeof agreement.agreement_id !== 'string' || agreement.agreement_id === '') errors.push('agreement_id is missing');
  if (!['draft', 'agreed'].includes(agreement.status)) errors.push('status must be draft or agreed');
  const context = agreement.context;
  if (context === null || typeof context !== 'object') {
    errors.push('context is missing');
  } else {
    if (!REVENUE_STAGES.includes(context.revenue_stage)) errors.push(`context.revenue_stage must be one of ${REVENUE_STAGES.join(', ')}`);
    if (!SERVICE_TIERS.includes(context.service_tier)) errors.push(`context.service_tier must be one of ${SERVICE_TIERS.join(', ')}`);
    if (!COHORTS.includes(context.cohort)) errors.push(`context.cohort must be one of ${COHORTS.join(', ')}`);
    for (const field of ['business_model', 'target_audience', 'primary_commercial_goal']) {
      if (typeof context[field] !== 'string' || context[field].trim() === '') errors.push(`context.${field} is missing`);
    }
  }
  if (agreement.modules === null || typeof agreement.modules !== 'object' || Object.keys(agreement.modules ?? {}).length === 0) {
    errors.push('modules must name at least one module');
  } else {
    for (const [id, entry] of Object.entries(agreement.modules)) checkModule(entry, id, errors);
  }
  if (typeof agreement.outcome_reporting?.operational_monitoring !== 'boolean') {
    errors.push('outcome_reporting.operational_monitoring must be true or false');
  }

  if (agreement.status === 'agreed') {
    const signed = agreement.agreement;
    if (signed === null || typeof signed !== 'object') {
      errors.push('an agreed agreement needs agreed_by, agreed_at, terms_version and agreement_hash');
    } else {
      for (const field of ['agreed_by', 'agreed_at', 'terms_version', 'agreement_hash']) {
        if (typeof signed[field] !== 'string' || signed[field] === '') errors.push(`agreement.${field} is missing`);
      }
      if (!Number.isFinite(Date.parse(signed.agreed_at))) errors.push('agreement.agreed_at is not a date');
    }
    if (!Object.values(agreement.modules ?? {}).some((entry) => entry.status === 'agreed')) {
      errors.push('an agreed agreement needs at least one agreed module');
    }
  } else {
    if (agreement.agreement !== null && agreement.agreement !== undefined) errors.push('a draft has no acknowledgement');
    if ((agreement.amendments ?? []).length > 0) errors.push('a draft has no amendments');
    for (const [id, entry] of Object.entries(agreement.modules ?? {})) {
      if (entry?.target?.guarantee_start_at) errors.push(`modules.${id}: a guarantee clock cannot start before the acknowledgement`);
    }
  }

  for (const [path, text] of strings(agreement)) {
    if (SECRET_PATTERN.test(text)) errors.push(`${path} looks like a credential, which this record never holds`);
    else if (EMAIL_PATTERN.test(text) && !ACTOR_PATHS.has(path) && !/^amendments\.\d+\.acknowledged_by$/.test(path)) {
      errors.push(`${path} holds an email address; the record holds business metrics and source identifiers only`);
    }
  }
  return { ok: errors.length === 0, errors };
}

/**
 * Verifies an agreement's history.
 *
 * **Replays the whole chain.** The agreed text must still hash to the
 * recorded hash, each amendment must chain to the one before, every `from`
 * must be what was in force, and every amendment must carry its own
 * acknowledgement. An edit made by hand fails at the first place it touches.
 */
export function verifyAgreement(agreement) {
  const shape = validateAgreement(agreement);
  const errors = [...shape.errors];
  if (agreement?.status === 'agreed' && agreement.agreement) {
    const { agreed_by: by, agreed_at: at, terms_version: terms } = agreement.agreement;
    const expected = agreementHashFor(agreement, { agreed_by: by, agreed_at: at, terms_version: terms });
    if (expected !== agreement.agreement.agreement_hash) {
      errors.push('the agreed terms no longer match agreement_hash: they were changed without an amendment');
    }
    let previous = agreement.agreement.agreement_hash;
    const terms_ = structuredClone(agreedContent(agreement));
    for (const [index, amendment] of (agreement.amendments ?? []).entries()) {
      const label = `amendment ${index + 1}`;
      if (amendment.seq !== index + 1) errors.push(`${label} is out of sequence`);
      if (amendment.previous_hash !== previous) errors.push(`${label} does not chain to the hash before it`);
      if (amendmentHash(amendment) !== amendment.amendment_hash) errors.push(`${label} was changed after it was acknowledged`);
      if (typeof amendment.reason !== 'string' || amendment.reason.trim() === '') errors.push(`${label} has no reason`);
      if (typeof amendment.acknowledged_by !== 'string' || amendment.acknowledged_by === ''
        || !Number.isFinite(Date.parse(amendment.acknowledged_at))) {
        errors.push(`${label} has no customer re-acknowledgement`);
      }
      for (const change of amendment.diff ?? []) {
        const was = getPath(terms_, change.path);
        if (canonicalJson(was === undefined ? null : was) !== canonicalJson(change.from)) {
          errors.push(`${label} says ${change.path} was ${JSON.stringify(change.from)}, but ${JSON.stringify(was ?? null)} was in force`);
        }
        setPath(terms_, change.path, change.to);
      }
      previous = amendment.amendment_hash;
    }
  }
  return { ok: errors.length === 0, errors };
}

/* ---------------------------------------------------------------------------
 * Files and events
 * ------------------------------------------------------------------------ */

/** Reads the agreement, or null when there is not one. */
export function readAgreement(dir) {
  return readJson(join(dir, OBJECTIVES_FILE));
}

/**
 * Writes the agreement.
 *
 * **An invalid agreement is refused rather than written**, for the same
 * reason the ledger refuses a record with no provenance.
 */
export function writeAgreement(dir, agreement) {
  const { ok, errors } = verifyAgreement(agreement);
  if (!ok) {
    const error = new Error(`the agreement is not valid: ${errors.join('; ')}`);
    error.errors = errors;
    throw error;
  }
  return writeJson(dir, OBJECTIVES_FILE, agreement);
}

/**
 * Writes one structured event.
 *
 * The payload is the agreement's id, the module and metric, the figures and
 * the reasons. It holds nothing the agreement itself does not.
 */
export function emitEvent(dir, event, payload = {}, now = new Date()) {
  if (!Object.values(EVENTS).includes(event)) throw new Error(`"${event}" is not an objectives event`);
  const record = {
    schema: OBJECTIVES_EVENT_SCHEMA, event, at: now.toISOString(), ...payload,
  };
  appendLine(join(dir, OBJECTIVES_EVENTS_FILE), record);
  return record;
}

/**
 * The context an onboarding state already holds.
 *
 * **The onboarding is asked once.** The goal, the audience and the modules
 * chosen there are the commercial context, so the objectives workflow reads
 * them rather than asking again. The state is read as plain JSON, so this
 * module needs nothing from the onboarding script and ships with the
 * measurement layer alone.
 */
export function contextFromOnboarding(state) {
  const answers = state?.answers ?? {};
  const modules = Array.isArray(state?.modules) ? state.modules.filter((id) => PAID_MODULES.includes(id)) : [];
  const pick = (value) => (typeof value === 'string' && value.trim() !== '' ? value.trim() : null);
  return {
    context: {
      revenue_stage: pick(answers.revenue_stage),
      business_model: pick(answers.business_model),
      target_audience: pick(answers.audience),
      primary_commercial_goal: pick(answers.goal),
      service_tier: pick(answers.service_tier),
      site: pick(state?.website ?? answers.website),
    },
    modules,
  };
}

/** A one-screen summary of an agreement for a person. */
export function summarise(agreement) {
  const readiness = assessReadiness(agreement);
  return {
    agreement_id: agreement.agreement_id,
    status: agreement.status,
    route: readiness.route,
    guarantee_eligible: readiness.guarantee_eligible,
    modules: Object.entries(agreement.modules).map(([id, entry]) => ({
      module: id,
      status: entry.status,
      metric: entry.primary_metric_key,
      baseline: valueOf(entry.baseline.baseline_measurement),
      baseline_source: entry.baseline.baseline_measurement.source,
      baseline_kind: entry.baseline.baseline_kind,
      target: entry.target?.target_value ?? null,
      guarantee_start_at: entry.target?.guarantee_start_at ?? null,
      guarantee_end_at: entry.target?.guarantee_end_at ?? null,
      gaps: (entry.data_gaps ?? []).map((item) => item.reason),
    })),
    amendments: (agreement.amendments ?? []).length,
    gaps: readiness.gaps,
  };
}
