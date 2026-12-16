/**
 * The North Star metric computation pipeline.
 *
 * **One canonical definition across internal reporting.** Luros's North Star
 * is the count and percentage of eligible external customers achieving
 * measurable improvements against their personalised marketing targets
 * (`docs/decisions/0359-north-star-metric-and-eligibility.md`).
 *
 * Rules enforced in code:
 *
 *   **Distinct customer deduplication.** Multi-module customers count at most
 *   once at customer level (primary agreed objective, or >= 50% of active
 *   targeted modules when no single primary module is designated). Module-level
 *   achievement is computed independently alongside it.
 *
 *   **Strict exclusion of internal products.** Any record tagged `is_internal`
 *   or `cohort === 'internal_product'` is never counted in external metrics.
 *
 *   **Honest non-denominator buckets.** Accounts awaiting sufficient data
 *   (< 30 elapsed days or missing baseline/measurement) and local-only
 *   self-service installs without `operational_monitoring` opt-in sit in
 *   separate buckets rather than distorting the denominator.
 *
 *   **Upgraded pre-existing installs.** Accounts tagged `legacy_upgraded`
 *   remain in `unobserved_self_service` until opt-in, and then use either
 *   `retroactive_verified` (elapsed since original install) or
 *   `rebaselined_on_update` (elapsed since update baseline) cleanly.
 */

import { createHash } from 'node:crypto';
import { join } from 'node:path';

import { emitEvent } from './events.mjs';
import { appendLine, readJson, readLines, writeJson } from './ledger.mjs';
import { derived, gap, isGap, measured, valueOf } from './measure.mjs';
import { PAID_MODULES } from './objectives.mjs';

export const NORTH_STAR_SCHEMA = 'luros.analytics.north-star/1';
export const NORTH_STAR_COHORTS = Object.freeze(['design_partner', 'ga', 'legacy_upgraded']);
export const NORTH_STAR_OFFERINGS = Object.freeze(['managed', 'self-service', 'agency']);
export const MIN_ELIGIBLE_DAYS = 30;
export const DAY_90_WINDOW = 90;
export const PRIMARY_MODULE_THRESHOLD = 0.5;
export const MANAGED_WARNING_PENCE = 19980;
export const MANAGED_BREACH_PENCE = 24975;

const INTERNAL_ROLES = new Set(['founder', 'operator_admin', 'operator_readonly', 'operator_standard']);
const WRITE_ROLES = new Set(['founder', 'operator_admin']);
const DAY_MS = 24 * 60 * 60 * 1000;

export const NORTH_STAR_DEFINITION = Object.freeze({
  metric: 'Customers achieving measurable improvements against personalised marketing targets',
  numerator: 'Distinct eligible external customers achieving on their primary module objective (or >= 50% of active targeted modules)',
  denominator: 'Active paying or design-partner external customers with signed baseline/target, >= 30 elapsed days (or channel minimum window) with live measurement data, and authorised operational_monitoring',
  excluded_from_denominator: [
    'internal_product (Minith Labs internal sites)',
    'awaiting_sufficient_data (< 30 days elapsed, missing baseline, or missing current measurement)',
    'unobserved_self_service (local-only self-service installs without operational_monitoring opt-in)',
  ],
  multi_module_rule: 'Customer counts at most once: primary_module achieved if designated and evaluated; otherwise achieving_modules / evaluated_modules >= 0.5. Module-level achievement is reported independently.',
  upgraded_install_rule: 'Pre-existing installs stay in unobserved_self_service until explicit opt-in, then enter cohort legacy_upgraded via retroactive_verified or rebaselined_on_update.',
});

function toTime(value) {
  if (!value) return null;
  const ms = Date.parse(value);
  return Number.isFinite(ms) ? ms : null;
}

function roundPct(numerator, denominator) {
  if (!denominator) return null;
  return Math.round((numerator / denominator) * 1000) / 10;
}

function median(values) {
  const nums = values.filter((v) => typeof v === 'number' && Number.isFinite(v)).sort((a, b) => a - b);
  if (!nums.length) return null;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 === 0 ? Math.round(((nums[mid - 1] + nums[mid]) / 2) * 10) / 10 : nums[mid];
}

function numericMeasurement(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (value && typeof value === 'object' && 'source' in value) return isGap(value) ? null : valueOf(value);
  return null;
}

function daysBetween(startIso, nowMs) {
  const startMs = toTime(startIso);
  if (startMs === null) return null;
  return Math.floor((nowMs - startMs) / DAY_MS);
}

/**
 * Evaluate one targeted module against its baseline and personalised target.
 *
 * A module is `achieved` when its current verified measurement improves over
 * baseline and meets or is on pace for the personalised target (or explicitly
 * marked `achieved` / `on_track` by a verified evaluation record).
 */
export function evaluateModuleOutcome(mod, { nowMs }) {
  const name = mod?.module;
  if (!PAID_MODULES.includes(name)) return null;

  const minDays = Number.isInteger(mod.min_window_days) && mod.min_window_days > 0
    ? mod.min_window_days
    : MIN_ELIGIBLE_DAYS;

  const baselineVal = numericMeasurement(mod.baseline);
  const currentVal = numericMeasurement(mod.current);
  const targetVal = numericMeasurement(mod.target);

  const clockStart = mod.baseline_kind === 'retroactive_verified'
    ? (mod.original_install_at ?? mod.baseline_at ?? mod.agreed_at)
    : (mod.baseline_at ?? mod.agreed_at);

  const elapsedDays = Number.isFinite(mod.elapsed_days) ? mod.elapsed_days : daysBetween(clockStart, nowMs);

  const hasAgreement = Boolean(mod.agreed_at || mod.status === 'agreed');
  if (!hasAgreement || baselineVal === null || targetVal === null || currentVal === null
    || elapsedDays === null || elapsedDays < minDays) {
    return {
      module: name,
      status: 'awaiting_data',
      achieved: false,
      elapsed_days: elapsedDays,
      min_window_days: minDays,
      completed_90d: false,
      first_improvement_days: null,
    };
  }

  const direction = mod.direction === 'down' ? 'down' : 'up';
  const improved = direction === 'down' ? currentVal < baselineVal : currentVal > baselineVal;
  const targetDelta = direction === 'down' ? baselineVal - targetVal : targetVal - baselineVal;
  const actualDelta = direction === 'down' ? baselineVal - currentVal : currentVal - baselineVal;
  const progressFraction = Math.min(1, elapsedDays / DAY_90_WINDOW);
  const requiredDelta = targetDelta > 0 ? targetDelta * progressFraction : 0;

  let achieved;
  if (typeof mod.evaluated_achieved === 'boolean') {
    achieved = mod.evaluated_achieved;
  } else if (targetDelta <= 0) {
    achieved = improved;
  } else {
    achieved = improved && actualDelta >= requiredDelta;
  }

  const completed90d = elapsedDays >= DAY_90_WINDOW;
  const day90Achieved = completed90d
    ? (typeof mod.day_90_achieved === 'boolean'
      ? mod.day_90_achieved
      : (improved && actualDelta >= targetDelta))
    : null;

  return {
    module: name,
    status: achieved ? 'achieved' : 'not_yet_achieving',
    achieved,
    elapsed_days: elapsedDays,
    min_window_days: minDays,
    completed_90d: completed90d,
    day_90_achieved: day90Achieved,
    refunded: Boolean(mod.refunded),
    refunded_pence: Number.isSafeInteger(mod.refunded_pence) && mod.refunded_pence >= 0 ? mod.refunded_pence : 0,
    first_improvement_days: Number.isFinite(mod.first_improvement_days) ? mod.first_improvement_days : null,
  };
}

/**
 * Classify a single customer into one canonical North Star bucket.
 */
export function evaluateCustomerRecord(customer, { now = new Date().toISOString() } = {}) {
  const nowMs = toTime(now);
  if (nowMs === null) throw new Error('invalid now timestamp');
  if (!customer || typeof customer.customer_id !== 'string' || !customer.customer_id.trim()) {
    throw new Error('customer_id is required');
  }

  if (customer.is_internal === true || customer.cohort === 'internal_product') {
    return {
      customer_id: customer.customer_id,
      bucket: 'excluded_internal',
      cohort: 'internal_product',
      offering: customer.offering ?? 'internal',
      achieving: false,
      modules: [],
    };
  }

  if (customer.active === false) {
    return {
      customer_id: customer.customer_id,
      bucket: 'inactive',
      cohort: NORTH_STAR_COHORTS.includes(customer.cohort) ? customer.cohort : 'ga',
      offering: NORTH_STAR_OFFERINGS.includes(customer.offering) ? customer.offering : 'self-service',
      achieving: false,
      modules: [],
    };
  }

  const offering = NORTH_STAR_OFFERINGS.includes(customer.offering) ? customer.offering : 'self-service';
  const cohort = NORTH_STAR_COHORTS.includes(customer.cohort) ? customer.cohort : 'ga';
  const monitoringAuthorised = offering === 'managed'
    ? customer.operational_monitoring !== false
    : customer.operational_monitoring === true;

  if (!monitoringAuthorised) {
    return {
      customer_id: customer.customer_id,
      bucket: 'unobserved_self_service',
      cohort,
      offering,
      achieving: false,
      modules: [],
    };
  }

  const rawModules = Array.isArray(customer.modules) ? customer.modules : [];
  const evaluated = rawModules
    .map((m) => evaluateModuleOutcome(m, { nowMs }))
    .filter(Boolean);

  const readyModules = evaluated.filter((m) => m.status !== 'awaiting_data');
  if (readyModules.length === 0) {
    return {
      customer_id: customer.customer_id,
      bucket: 'awaiting_sufficient_data',
      cohort,
      offering,
      achieving: false,
      modules: evaluated,
    };
  }

  const primary = customer.primary_module
    ? readyModules.find((m) => m.module === customer.primary_module) ?? null
    : null;

  const achievingModules = readyModules.filter((m) => m.achieved).length;
  const achieving = primary
    ? primary.achieved
    : (achievingModules / readyModules.length) >= PRIMARY_MODULE_THRESHOLD;

  return {
    customer_id: customer.customer_id,
    bucket: 'eligible',
    cohort,
    offering,
    achieving,
    primary_module: primary?.module ?? null,
    evaluated_module_count: readyModules.length,
    achieving_module_count: achievingModules,
    modules: evaluated,
    retained_day_30: typeof customer.retained_day_30 === 'boolean' ? customer.retained_day_30 : null,
    retained_day_60: typeof customer.retained_day_60 === 'boolean' ? customer.retained_day_60 : null,
    retained_day_90: typeof customer.retained_day_90 === 'boolean' ? customer.retained_day_90 : null,
  };
}

function summarizeGroup(records) {
  const eligible = records.filter((r) => r.bucket === 'eligible');
  const achieving = eligible.filter((r) => r.achieving);
  const awaiting = records.filter((r) => r.bucket === 'awaiting_sufficient_data');
  const unobserved = records.filter((r) => r.bucket === 'unobserved_self_service');

  const readyModules = eligible.flatMap((r) => r.modules.filter((m) => m.status !== 'awaiting_data'));
  const achievingModules = readyModules.filter((m) => m.achieved);

  return {
    eligible_customers: eligible.length,
    achieving_customers: achieving.length,
    not_yet_achieving_customers: eligible.length - achieving.length,
    customer_achievement_rate: eligible.length > 0
      ? derived(roundPct(achieving.length, eligible.length), 'north-star', `${achieving.length} of ${eligible.length} eligible customers`)
      : gap('north-star', 'no eligible customers in denominator'),
    evaluated_modules: readyModules.length,
    achieving_modules: achievingModules.length,
    module_achievement_rate: readyModules.length > 0
      ? derived(roundPct(achievingModules.length, readyModules.length), 'north-star', `${achievingModules.length} of ${readyModules.length} evaluated modules`)
      : gap('north-star', 'no evaluated modules in denominator'),
    awaiting_sufficient_data: awaiting.length,
    unobserved_self_service: unobserved.length,
  };
}

function retentionRate(records, field) {
  const known = records.filter((r) => typeof r[field] === 'boolean');
  if (!known.length) return gap('retention', `no ${field} cohort records available`);
  const kept = known.filter((r) => r[field]).length;
  return derived(roundPct(kept, known.length), 'retention', `${kept} of ${known.length} customers`);
}

function grossMarginFromEconomics(economics) {
  const empty = () => gap('economics', 'no economics report supplied');
  if (!economics?.offerings) {
    return {
      managed: empty(),
      'self-service': empty(),
      agency: empty(),
      consolidated: empty(),
      direct_cost_to_serve_managed_pence: empty(),
    };
  }
  const pick = (key) => {
    const row = key === 'consolidated' ? economics.consolidated : economics.offerings?.[key];
    if (!row || !row.gross_margin_pct || isGap(row.gross_margin_pct)) {
      return gap('economics', `gross margin unavailable for ${key}`);
    }
    return row.gross_margin_pct;
  };
  const managedRows = Array.isArray(economics.rows)
    ? economics.rows.filter((r) => r.offering === 'managed' && r.direct_cogs_pence && !isGap(r.direct_cogs_pence))
    : [];
  const avgManagedCogs = managedRows.length > 0
    ? derived(
      Math.round(managedRows.reduce((acc, r) => acc + valueOf(r.direct_cogs_pence), 0) / managedRows.length),
      'economics',
      `mean direct COGS across ${managedRows.length} managed modules`,
    )
    : gap('economics', 'no managed module direct COGS records available');
  return {
    managed: pick('managed'),
    'self-service': pick('self-service'),
    agency: pick('agency'),
    consolidated: pick('consolidated'),
    direct_cost_to_serve_managed_pence: avgManagedCogs,
  };
}

/**
 * Compute the complete North Star snapshot from customer records and optional
 * supporting KPI feeds (economics, ops, involvement).
 */
export function computeNorthStar({
  customers = [],
  economics = null,
  ops = null,
  involvement = null,
  now = new Date().toISOString(),
  period = null,
} = {}) {
  const nowMs = toTime(now);
  if (nowMs === null) throw new Error('invalid now timestamp');

  // Strict customer deduplication — refuse conflicting duplicate customer_ids.
  const seen = new Map();
  for (const customer of customers) {
    if (!customer || typeof customer.customer_id !== 'string' || !customer.customer_id.trim()) {
      throw new Error('every customer record requires customer_id');
    }
    if (seen.has(customer.customer_id)) {
      if (JSON.stringify(seen.get(customer.customer_id)) !== JSON.stringify(customer)) {
        throw new Error(`conflicting duplicate customer_id: ${customer.customer_id}`);
      }
      continue;
    }
    seen.set(customer.customer_id, customer);
  }

  const evaluated = [...seen.values()].map((c) => evaluateCustomerRecord(c, { now }));
  const external = evaluated.filter((r) => r.bucket !== 'excluded_internal' && r.bucket !== 'inactive');
  const excludedInternal = evaluated.filter((r) => r.bucket === 'excluded_internal');

  const overall = summarizeGroup(external);

  const byCohort = Object.fromEntries(
    NORTH_STAR_COHORTS.map((cohort) => [cohort, summarizeGroup(external.filter((r) => r.cohort === cohort))]),
  );
  const byOffering = Object.fromEntries(
    NORTH_STAR_OFFERINGS.map((offering) => [offering, summarizeGroup(external.filter((r) => r.offering === offering))]),
  );

  const allReadyModules = external
    .filter((r) => r.bucket === 'eligible')
    .flatMap((r) => r.modules.filter((m) => m.status !== 'awaiting_data'));

  const byModule = Object.fromEntries(
    PAID_MODULES.map((modName) => {
      const modRows = allReadyModules.filter((m) => m.module === modName);
      const achieving = modRows.filter((m) => m.achieved).length;
      return [modName, {
        evaluated_modules: modRows.length,
        achieving_modules: achieving,
        module_achievement_rate: modRows.length > 0
          ? derived(roundPct(achieving, modRows.length), 'north-star', `${achieving} of ${modRows.length} ${modName} modules`)
          : gap('north-star', `no evaluated ${modName} modules`),
      }];
    }),
  );

  // Supporting KPIs
  const improvementDays = allReadyModules
    .map((m) => m.first_improvement_days)
    .filter((d) => typeof d === 'number' && Number.isFinite(d) && d >= 0);
  const completed90dModules = allReadyModules.filter((m) => m.completed_90d);
  const achieved90d = completed90dModules.filter((m) => m.day_90_achieved === true).length;
  const refunded90d = completed90dModules.filter((m) => m.refunded);
  const refundedPence = refunded90d.reduce((sum, m) => sum + (m.refunded_pence ?? 0), 0);

  const margins = grossMarginFromEconomics(economics);

  const weeklyInvolvement = involvement?.median_weekly_minutes && typeof involvement.median_weekly_minutes === 'object' && 'source' in involvement.median_weekly_minutes && 'value' in involvement.median_weekly_minutes
    ? involvement.median_weekly_minutes
    : (typeof involvement?.median_weekly_minutes === 'number' && Number.isFinite(involvement.median_weekly_minutes)
      ? derived(involvement.median_weekly_minutes, 'involvement-telemetry', 'median ongoing weekly customer minutes')
      : gap('involvement', 'customer involvement telemetry unavailable'));

  const operatorInterventions = ops && typeof ops.interventions_per_module_week === 'number'
    ? derived(ops.interventions_per_module_week, 'ops-centre', 'managed operator interventions per module per week')
    : gap('ops-centre', 'no operations centre intervention telemetry supplied');

  const accountsPerOperator = ops && typeof ops.accounts_per_operator === 'number'
    ? derived(ops.accounts_per_operator, 'ops-centre', 'active managed accounts per operator')
    : gap('ops-centre', 'no operator ratio telemetry supplied');

  const resolvedPeriod = period ?? now.slice(0, 10);
  const snapshotId = `ns-${resolvedPeriod}-${createHash('sha256').update(JSON.stringify({ resolvedPeriod, overall, byCohort, byOffering })).digest('hex').slice(0, 12)}`;

  return {
    schema: NORTH_STAR_SCHEMA,
    snapshot_id: snapshotId,
    period: resolvedPeriod,
    computed_at: now,
    definition: NORTH_STAR_DEFINITION,
    headline: {
      ...overall,
      excluded_internal: excludedInternal.length,
    },
    segments: {
      by_cohort: byCohort,
      by_offering: byOffering,
      by_module: byModule,
    },
    supporting_kpis: {
      time_to_first_improvement_days: improvementDays.length > 0
        ? derived(median(improvementDays), 'north-star', `median across ${improvementDays.length} modules with verified lift`)
        : gap('north-star', 'no modules with recorded time to first improvement'),
      day_90_achievement_rate: completed90dModules.length > 0
        ? derived(roundPct(achieved90d, completed90dModules.length), 'north-star', `${achieved90d} of ${completed90dModules.length} completed 90-day modules`)
        : gap('north-star', 'no completed 90-day cohorts yet'),
      retention: {
        day_30: retentionRate(external, 'retained_day_30'),
        day_60: retentionRate(external, 'retained_day_60'),
        day_90: retentionRate(external, 'retained_day_90'),
      },
      guarantee_refund_rate: completed90dModules.length > 0
        ? derived(roundPct(refunded90d.length, completed90dModules.length), 'guarantee', `${refunded90d.length} of ${completed90dModules.length} completed 90-day modules refunded`)
        : gap('guarantee', 'no completed 90-day modules yet'),
      guarantee_refunded_pence: completed90dModules.length > 0
        ? derived(refundedPence, 'guarantee', 'total subscription pence refunded on missed Day-90 guarantees')
        : gap('guarantee', 'no completed 90-day modules yet'),
      gross_margin: {
        managed: margins.managed,
        'self-service': margins['self-service'],
        agency: margins.agency,
        consolidated: margins.consolidated,
      },
      direct_cost_to_serve_managed_pence: margins.direct_cost_to_serve_managed_pence,
      weekly_customer_involvement_minutes: weeklyInvolvement,
      operator_interventions_per_module_week: operatorInterventions,
      accounts_per_operator: accountsPerOperator,
    },
  };
}

/**
 * Persist a North Star snapshot (internal role required) and emit the
 * `metrics.north_star_computed` analytics event.
 */
export function recordNorthStarSnapshot({ dir, role, snapshot }) {
  if (!WRITE_ROLES.has(role)) throw new Error('founder or operator_admin role required to record North Star snapshots');
  if (!snapshot || snapshot.schema !== NORTH_STAR_SCHEMA) throw new Error('invalid North Star snapshot');

  const snapshotsFile = join(dir, 'north-star/snapshots.jsonl');
  const latestFile = join(dir, 'north-star/latest.json');
  const existing = readLines(snapshotsFile);
  if (existing.unreadable) throw new Error('north-star snapshots ledger contains unreadable rows');

  const already = existing.values.find((entry) => entry.snapshot_id === snapshot.snapshot_id);
  if (already) return { created: false, snapshot: already };

  appendLine(snapshotsFile, snapshot);
  writeJson(dir, 'north-star/latest.json', snapshot);

  emitEvent(dir, 'metrics.north_star_computed', {
    snapshot_id: snapshot.snapshot_id,
    period: snapshot.period,
    eligible_customers: snapshot.headline.eligible_customers,
    achieving_customers: snapshot.headline.achieving_customers,
    awaiting_sufficient_data: snapshot.headline.awaiting_sufficient_data,
    unobserved_self_service: snapshot.headline.unobserved_self_service,
    data_freshness_at: snapshot.computed_at,
  });

  return { created: true, snapshot };
}

/** Read stored North Star snapshots (internal role check optional when reading via helper). */
export function readNorthStarSnapshots(dir, { role = null } = {}) {
  if (role !== null && !INTERNAL_ROLES.has(role)) throw new Error('internal role required');
  const snapshotsFile = join(dir, 'north-star/snapshots.jsonl');
  const parsed = readLines(snapshotsFile);
  return {
    snapshots: parsed.values.filter((s) => s?.schema === NORTH_STAR_SCHEMA),
    unreadable: parsed.unreadable,
    latest: readJson(join(dir, 'north-star/latest.json')),
  };
}

/** Extract chronological trend points from weekly North Star snapshots. */
export function northStarTrend(snapshots = []) {
  return [...snapshots]
    .filter((s) => s?.schema === NORTH_STAR_SCHEMA)
    .sort((a, b) => String(a.period).localeCompare(String(b.period)))
    .map((s) => ({
      period: s.period,
      eligible_customers: s.headline.eligible_customers,
      achieving_customers: s.headline.achieving_customers,
      customer_rate: isGap(s.headline.customer_achievement_rate) ? null : valueOf(s.headline.customer_achievement_rate),
      module_rate: isGap(s.headline.module_achievement_rate) ? null : valueOf(s.headline.module_achievement_rate),
      awaiting_sufficient_data: s.headline.awaiting_sufficient_data,
      unobserved_self_service: s.headline.unobserved_self_service,
    }));
}

function fmtMeasurement(m, suffix = '') {
  if (!m || isGap(m)) return `UNAVAILABLE (${m?.detail ?? 'no data'})`;
  return `${valueOf(m)}${suffix}`;
}

/** Render a concise Markdown executive summary for CLI and internal reporting. */
export function renderNorthStarMarkdown(snapshot, trend = []) {
  const h = snapshot.headline;
  const k = snapshot.supporting_kpis;
  const lines = [
    `# North Star Report (${snapshot.period})`,
    '',
    `Computed: ${snapshot.computed_at} · Snapshot: \`${snapshot.snapshot_id}\``,
    '',
    '## Headline',
    '',
    `- **Eligible customers achieving target:** ${h.achieving_customers} / ${h.eligible_customers} (${fmtMeasurement(h.customer_achievement_rate, '%')})`,
    `- **Module-level achievement:** ${h.achieving_modules} / ${h.evaluated_modules} (${fmtMeasurement(h.module_achievement_rate, '%')})`,
    `- **Awaiting sufficient data (excluded):** ${h.awaiting_sufficient_data}`,
    `- **Unobserved self-service (excluded):** ${h.unobserved_self_service}`,
    `- **Internal products excluded:** ${h.excluded_internal}`,
    '',
    '## By Cohort',
    '',
    '| Cohort | Achieving / Eligible | Customer % | Module % | Awaiting | Unobserved |',
    '|---|---:|---:|---:|---:|---:|',
  ];
  for (const cohort of NORTH_STAR_COHORTS) {
    const row = snapshot.segments.by_cohort[cohort];
    lines.push(`| ${cohort} | ${row.achieving_customers} / ${row.eligible_customers} | ${fmtMeasurement(row.customer_achievement_rate, '%')} | ${fmtMeasurement(row.module_achievement_rate, '%')} | ${row.awaiting_sufficient_data} | ${row.unobserved_self_service} |`);
  }
  lines.push(
    '',
    '## By Offering',
    '',
    '| Offering | Achieving / Eligible | Customer % | Module % | Awaiting | Unobserved |',
    '|---|---:|---:|---:|---:|---:|',
  );
  for (const offering of NORTH_STAR_OFFERINGS) {
    const row = snapshot.segments.by_offering[offering];
    lines.push(`| ${offering} | ${row.achieving_customers} / ${row.eligible_customers} | ${fmtMeasurement(row.customer_achievement_rate, '%')} | ${fmtMeasurement(row.module_achievement_rate, '%')} | ${row.awaiting_sufficient_data} | ${row.unobserved_self_service} |`);
  }
  lines.push(
    '',
    '## Supporting KPIs',
    '',
    `- Time to first measurable improvement: ${fmtMeasurement(k.time_to_first_improvement_days, ' days')}`,
    `- 90-day target achievement rate: ${fmtMeasurement(k.day_90_achievement_rate, '%')}`,
    `- Retention (30d / 60d / 90d): ${fmtMeasurement(k.retention.day_30, '%')} / ${fmtMeasurement(k.retention.day_60, '%')} / ${fmtMeasurement(k.retention.day_90, '%')}`,
    `- Guarantee refund rate: ${fmtMeasurement(k.guarantee_refund_rate, '%')}`,
    `- Gross margin (Managed / Self-Service / Consolidated): ${fmtMeasurement(k.gross_margin.managed, '%')} / ${fmtMeasurement(k.gross_margin['self-service'], '%')} / ${fmtMeasurement(k.gross_margin.consolidated, '%')}`,
    `- Weekly customer involvement: ${fmtMeasurement(k.weekly_customer_involvement_minutes, ' min/wk')}`,
    `- Managed operator interventions: ${fmtMeasurement(k.operator_interventions_per_module_week, '/module/wk')}`,
  );
  if (trend.length > 0) {
    lines.push('', `## Weekly Trend (${trend.length} snapshots)`, '');
    for (const point of trend) {
      lines.push(`- ${point.period}: customer ${point.customer_rate === null ? 'UNAVAILABLE' : `${point.customer_rate}%`} (${point.achieving_customers}/${point.eligible_customers}), module ${point.module_rate === null ? 'UNAVAILABLE' : `${point.module_rate}%`}`);
    }
  }
  return lines.join('\n') + '\n';
}
