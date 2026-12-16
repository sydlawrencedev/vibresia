/** Personalised guarantee projection. No network or payment side effects. */
import { effectiveTerms, verifyAgreement, hashOf, readConnectorBaseline } from './objectives.mjs';
import { valueOf } from './measure.mjs';

const GUARANTEE_DAY_MS = 86400000;

/** Union of pause intervals: concurrent blockers never extend the clock twice. */
export function guaranteePauses(dependencies, now) {
  const intervals = dependencies.map((notice) => {
    const start = Date.parse(notice.notified_at) + 7 * GUARANTEE_DAY_MS;
    const end = Math.min(Date.parse(notice.cured_at ?? now), Date.parse(now));
    if (!Number.isFinite(start) || !Number.isFinite(end)) throw new Error('dependency timestamps are required');
    return [start, Math.max(start, end)];
  }).sort((a, b) => a[0] - b[0]);
  const merged = [];
  for (const interval of intervals) {
    const previous = merged.at(-1);
    if (previous && interval[0] <= previous[1]) previous[1] = Math.max(previous[1], interval[1]);
    else merged.push([...interval]);
  }
  return merged.reduce((sum, [start, end]) => sum + end - start, 0);
}

/** One deterministic, hash-addressed report per module and observation. */
export function evaluateGuarantee({ agreement, module, snapshots = [], dependencies = [], subscribedThrough, now = new Date().toISOString(), pacing = { 30: 0.25, 60: 0.6 } }) {
  if (!Number.isFinite(Date.parse(now))) throw new Error('evaluation time is invalid');
  const verification = verifyAgreement(agreement);
  if (!verification.ok) throw new Error(`invalid objectives agreement: ${verification.errors.join('; ')}`);
  const terms = effectiveTerms(agreement);
  const entry = terms.modules[module];
  if (!entry) throw new Error('module is absent from the agreement');
  const agreementHash = agreement.amendments?.at(-1)?.amendment_hash ?? agreement.agreement?.agreement_hash;
  const base = { schema: 'luros.guarantee.evaluation/1', module, agreement_hash: agreementHash, at: now, dependencies, baseline: entry.baseline, target: entry.target };
  const finish = (state, extra = {}) => { const report = { ...base, state, ...extra }; return { ...report, report_hash: hashOf(report) }; };
  if (terms.context.service_tier === 'agency') return finish('waived_or_ineligible', { reason: 'agency licence' });
  if (entry.status !== 'agreed' || !entry.target?.guarantee_start_at) return finish('pending_baseline');
  const start = Date.parse(entry.target.guarantee_start_at);
  if (dependencies.some((notice) => Date.parse(notice.notified_at) < start)) throw new Error('dependency notice predates guarantee');
  const paused = guaranteePauses(dependencies, now);
  const end = Date.parse(entry.target.guarantee_end_at) + paused;
  const activeBlocker = dependencies.some((notice) => !notice.cured_at && Date.parse(now) >= Date.parse(notice.notified_at) + 7 * GUARANTEE_DAY_MS);
  const observation = readConnectorBaseline(entry.primary_metric_key, snapshots);
  const baseline = valueOf(entry.baseline.baseline_measurement);
  const current = valueOf(observation.measurement);
  const elapsed = Math.max(0, (Date.parse(now) - start - paused) / GUARANTEE_DAY_MS);
  const progress = current === null ? null : (current - baseline) / (entry.target.target_value - baseline);
  Object.assign(base, { measurement: observation, delta: current === null ? null : current - baseline, progress, elapsed_days: elapsed, paused_days: paused / GUARANTEE_DAY_MS, evaluation_due_at: new Date(end).toISOString(), refund_channel: terms.context.service_tier === 'managed' ? 'stripe' : 'skillsvault_founder_request' });
  if (paused > 30 * GUARANTEE_DAY_MS || dependencies.some((notice) => notice.deliberate_tracking_removal === true)) return finish('waived_or_ineligible', { reason: 'dependency forfeiture' });
  if (activeBlocker) return finish('paused_customer_dependency');
  if (Date.parse(now) < end) {
    const checkpoint = elapsed >= 60 ? 60 : elapsed >= 30 ? 30 : null;
    const behind = checkpoint && (progress === null || progress < pacing[checkpoint]);
    return finish(behind || dependencies.some((notice) => !notice.cured_at) ? 'at_risk' : 'active');
  }
  // Missing or stale data is never turned into a miss, even after the lag buffer.
  const windowEnd = Date.parse(observation.window?.to ?? '');
  if (current === null || !Number.isFinite(windowEnd) || windowEnd < end - GUARANTEE_DAY_MS || windowEnd > Date.parse(now)) return finish('evaluating_day_90', { reason: 'verified Day-90 measurement required', lag_deadline_at: new Date(end + 7 * GUARANTEE_DAY_MS).toISOString() });
  if (!Number.isFinite(Date.parse(subscribedThrough)) || Date.parse(subscribedThrough) < end) return finish('evaluating_day_90', { reason: 'authoritative subscription continuity evidence required' });
  return finish(current >= entry.target.target_value ? 'achieved' : 'missed_refund_eligible', { outcome: current >= entry.target.target_value ? 'achieved' : 'missed' });
}
