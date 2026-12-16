/**
 * Customer involvement telemetry: weekly time spent, approval latency,
 * onboarding vs ongoing separation, and friction hotspot detection (#382 — Decision 9).
 *
 * Uses interaction timestamps and counts only (zero invasive session replay
 * or third-party trackers). Unobserved self-service accounts return honest
 * `unavailable` gaps, never fabricated zeros.
 */

import { derived, gap, measured } from './measure.mjs';

export const INVOLVEMENT_SCHEMA = 'luros.cx.involvement/1';
export const WEEKLY_TARGET_MINUTES = 15;
export const APPROVAL_SLA_HOURS = 48;

/** Documented fallback per-action minutes when explicit duration_seconds is absent. */
export const DEFAULT_ACTION_MINUTES = Object.freeze({
  digest_review: 3,
  approval_decision: 2,
  exception_reconnect: 4,
  manual_override: 5,
  support_message: 4,
});

function percentile(sorted, p) {
  if (sorted.length === 0) return null;
  if (sorted.length === 1) return sorted[0];
  const idx = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(sorted.length - 1, idx))];
}

function durationMinutes(interaction) {
  if (typeof interaction?.duration_seconds === 'number' && Number.isFinite(interaction.duration_seconds) && interaction.duration_seconds >= 0) {
    return { minutes: interaction.duration_seconds / 60, measured: true };
  }
  const fallback = DEFAULT_ACTION_MINUTES[interaction?.kind] ?? 2;
  return { minutes: fallback, measured: false };
}

/**
 * Compute onboarding vs ongoing weekly involvement, approval latency percentiles,
 * and recurring manual friction hotspots for a single customer.
 */
export function computeCustomerInvolvement({
  customerId,
  offering = 'managed',
  observed = true,
  firstActiveCycleAt = null,
  interactions = [],
  approvals = [],
  windowDays = 7,
  slaHours = APPROVAL_SLA_HOURS,
  now = new Date().toISOString(),
  onEvent = null,
} = {}) {
  if (typeof customerId !== 'string' || !customerId.trim()) {
    throw new Error('customerId is required');
  }
  const emit = (event, detail = {}) => {
    if (typeof onEvent === 'function') onEvent({ event, customer_id: customerId, offering, at: now, ...detail });
  };

  if (!observed) {
    const reason = offering === 'self-service'
      ? 'self-service customer has not opted into involvement telemetry'
      : 'customer involvement telemetry is unavailable';
    return {
      schema: INVOLVEMENT_SCHEMA,
      customer_id: customerId,
      offering,
      observed: false,
      onboarding_minutes: gap('cx-involvement', reason),
      ongoing_weekly_minutes: gap('cx-involvement', reason),
      weekly_interventions: gap('cx-involvement', reason),
      exceeds_weekly_target: null,
      review_action: null,
      auto_approve_high_impact_permitted: false,
      by_module: {},
      approval_latency: {
        count: 0,
        p50_hours: gap('cx-involvement', reason),
        p90_hours: gap('cx-involvement', reason),
        max_hours: gap('cx-involvement', reason),
        sla_breaches: 0,
      },
      friction_hotspots: [],
      computed_at: now,
    };
  }

  const cycleStartMs = firstActiveCycleAt ? Date.parse(firstActiveCycleAt) : null;
  const resolvedWindowDays = Number(windowDays) > 0 ? Number(windowDays) : 7;
  const weeks = Math.max(1 / 7, resolvedWindowDays / 7);
  const nowMs = Date.parse(now);
  const windowCutoffMs = Number.isFinite(nowMs) ? nowMs - resolvedWindowDays * 24 * 60 * 60 * 1000 : -Infinity;

  let onboardingMins = 0;
  let onboardingAllMeasured = true;
  let ongoingMins = 0;
  let ongoingAllMeasured = true;
  let ongoingCount = 0;
  const moduleCounts = new Map();
  const frictionCounts = new Map();

  for (const item of interactions) {
    if (!item || typeof item !== 'object') continue;
    const itemMs = item.at ? Date.parse(item.at) : NaN;
    const isOnboarding = item.phase === 'onboarding'
      || (Number.isFinite(cycleStartMs) && Number.isFinite(itemMs) && itemMs < cycleStartMs);
    const { minutes, measured: isMeas } = durationMinutes(item);

    if (isOnboarding) {
      onboardingMins += minutes;
      if (!isMeas) onboardingAllMeasured = false;
      continue;
    }

    // Filter ongoing interactions strictly to [now - windowDays, now]; require a finite timestamp.
    if (!Number.isFinite(itemMs) || (Number.isFinite(nowMs) && (itemMs < windowCutoffMs || itemMs > nowMs))) {
      continue;
    }

    ongoingMins += minutes;
    ongoingCount += 1;
    if (!isMeas) ongoingAllMeasured = false;

    const mod = item.module ?? 'general';
    const modEntry = moduleCounts.get(mod) ?? { interventions: 0, minutes: 0 };
    modEntry.interventions += 1;
    modEntry.minutes += minutes;
    moduleCounts.set(mod, modEntry);

    if (item.friction_cause || item.kind === 'exception_reconnect' || item.kind === 'manual_override') {
      const cause = String(item.friction_cause ?? item.kind);
      const cur = frictionCounts.get(cause) ?? { cause, module: mod, count: 0, total_minutes: 0 };
      cur.count += 1;
      cur.total_minutes += minutes;
      frictionCounts.set(cause, cur);
    }
  }

  const weeklyMinsVal = Number((ongoingMins / weeks).toFixed(2));
  const onboardingVal = Number(onboardingMins.toFixed(2));
  const weeklyInterventionsVal = Number((ongoingCount / weeks).toFixed(2));

  const onboardingMetric = onboardingAllMeasured
    ? measured(onboardingVal, 'cx-involvement', 'measured onboarding interaction duration in minutes')
    : derived(onboardingVal, 'cx-involvement', 'onboarding minutes estimated from documented per-action weights');

  const ongoingMetric = ongoingAllMeasured
    ? measured(weeklyMinsVal, 'cx-involvement', `measured ongoing involvement normalised per 7d over ${resolvedWindowDays}d`)
    : derived(weeklyMinsVal, 'cx-involvement', `ongoing weekly minutes derived from per-action weights over ${resolvedWindowDays}d`);

  // Approval waiting latency (filtered to approvals requested or decided inside [now - windowDays, now])
  const latenciesHours = [];
  let slaBreaches = 0;
  for (const app of approvals) {
    const reqMs = Date.parse(app?.requested_at ?? '');
    if (!Number.isFinite(reqMs)) continue;
    const decMs = app?.decided_at ? Date.parse(app.decided_at) : nowMs;
    if (!Number.isFinite(decMs) || decMs < reqMs) continue;
    if (Number.isFinite(nowMs) && decMs < windowCutoffMs) continue;
    if (Number.isFinite(nowMs) && reqMs > nowMs) continue;
    const hours = Number(((decMs - reqMs) / 3600000).toFixed(2));
    if (app?.decided_at) latenciesHours.push(hours);
    if (hours > slaHours) {
      slaBreaches += 1;
      emit('cx.approval_sla_breached', {
        approval_id: app.id ?? null,
        module: app.module ?? null,
        wait_hours: hours,
        sla_hours: slaHours,
      });
    }
  }
  latenciesHours.sort((a, b) => a - b);

  const latencySummary = latenciesHours.length > 0
    ? {
      count: latenciesHours.length,
      p50_hours: derived(percentile(latenciesHours, 50), 'cx-involvement', 'median approval wait time in hours'),
      p90_hours: derived(percentile(latenciesHours, 90), 'cx-involvement', 'p90 approval wait time in hours'),
      max_hours: measured(latenciesHours[latenciesHours.length - 1], 'cx-involvement', 'maximum approval wait time in hours'),
      sla_breaches: slaBreaches,
    }
    : {
      count: 0,
      p50_hours: gap('cx-involvement', 'no decided approvals recorded in window'),
      p90_hours: gap('cx-involvement', 'no decided approvals recorded in window'),
      max_hours: gap('cx-involvement', 'no decided approvals recorded in window'),
      sla_breaches: slaBreaches,
    };

  const hotspots = [...frictionCounts.values()]
    .map((h) => ({ ...h, total_minutes: Number(h.total_minutes.toFixed(2)) }))
    .sort((a, b) => b.total_minutes - a.total_minutes || b.count - a.count);

  const exceedsTarget = weeklyMinsVal > WEEKLY_TARGET_MINUTES;
  if (exceedsTarget || hotspots.some((h) => h.count >= 2)) {
    emit('cx.friction_hotspot_flagged', {
      ongoing_weekly_minutes: weeklyMinsVal,
      exceeds_weekly_target: exceedsTarget,
      top_cause: hotspots[0]?.cause ?? null,
    });
  }

  emit('cx.involvement_weekly_computed', {
    ongoing_weekly_minutes: weeklyMinsVal,
    onboarding_minutes: onboardingVal,
    exceeds_weekly_target: exceedsTarget,
    sla_breaches: slaBreaches,
  });

  const byModule = Object.fromEntries(
    [...moduleCounts.entries()].sort((a, b) => a[0].localeCompare(b[0])).map(([mod, s]) => [
      mod,
      { interventions: s.interventions, weekly_minutes: Number((s.minutes / weeks).toFixed(2)) },
    ]),
  );

  return {
    schema: INVOLVEMENT_SCHEMA,
    customer_id: customerId,
    offering,
    observed: true,
    onboarding_minutes: onboardingMetric,
    ongoing_weekly_minutes: ongoingMetric,
    weekly_interventions: derived(weeklyInterventionsVal, 'cx-involvement', 'ongoing interventions normalised per 7d'),
    exceeds_weekly_target: exceedsTarget,
    review_action: exceedsTarget ? 'ux_or_progressive_autonomy_review' : null,
    // Invariant: high-impact approval gates are NEVER weakened to reduce involvement minutes.
    auto_approve_high_impact_permitted: false,
    by_module: byModule,
    approval_latency: latencySummary,
    friction_hotspots: hotspots,
    computed_at: now,
  };
}

/**
 * Summarise customer involvement across observed accounts for the North Star
 * supporting KPI dashboard (#372).
 */
export function summarisePortfolioInvolvement(results = []) {
  const observed = results.filter((r) => r?.observed && typeof r?.ongoing_weekly_minutes?.value === 'number');
  if (observed.length === 0) {
    return {
      observed_accounts: 0,
      unobserved_accounts: results.length,
      median_weekly_minutes: gap('cx-involvement', 'no observed customer involvement records available'),
      within_target_pct: gap('cx-involvement', 'no observed customer involvement records available'),
      flagged_accounts: [],
      top_friction_hotspots: [],
    };
  }
  const mins = observed.map((r) => r.ongoing_weekly_minutes.value).sort((a, b) => a - b);
  const within = observed.filter((r) => !r.exceeds_weekly_target).length;
  const hotspotAgg = new Map();
  for (const r of observed) {
    for (const h of r.friction_hotspots ?? []) {
      const cur = hotspotAgg.get(h.cause) ?? { cause: h.cause, occurrences: 0, total_minutes: 0 };
      cur.occurrences += h.count;
      cur.total_minutes += h.total_minutes;
      hotspotAgg.set(h.cause, cur);
    }
  }
  return {
    observed_accounts: observed.length,
    unobserved_accounts: results.length - observed.length,
    median_weekly_minutes: derived(percentile(mins, 50), 'cx-involvement', `median weekly minutes across ${observed.length} observed accounts`),
    within_target_pct: derived(Number(((within / observed.length) * 100).toFixed(1)), 'cx-involvement', 'share of observed accounts at or under 15 min/week'),
    flagged_accounts: observed.filter((r) => r.exceeds_weekly_target).map((r) => ({
      customer_id: r.customer_id,
      ongoing_weekly_minutes: r.ongoing_weekly_minutes.value,
      review_action: r.review_action,
    })),
    top_friction_hotspots: [...hotspotAgg.values()]
      .map((h) => ({ ...h, total_minutes: Number(h.total_minutes.toFixed(2)) }))
      .sort((a, b) => b.total_minutes - a.total_minutes)
      .slice(0, 5),
  };
}
