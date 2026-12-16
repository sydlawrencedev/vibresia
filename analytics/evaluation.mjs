/** Deterministic trial evaluation. Independent assets, never overlapping link counts, are samples. */
import { validateLink, MEASUREMENT_WINDOWS } from './attribution.mjs';

export function validatePerformanceTrial(trial) {
  const errors = [];
  if (!trial || typeof trial !== 'object') return { ok: false, errors: ['trial must be an object'] };
  for (const key of ['id', 'strategy_id', 'module', 'metric', 'source']) {
    if (typeof trial[key] !== 'string' || !/^[a-zA-Z0-9_-]{1,100}$/.test(trial[key])) errors.push(`invalid ${key}`);
  }
  if (!Array.isArray(trial.asset_ids) || trial.asset_ids.length < 1 || trial.asset_ids.some(id => typeof id !== 'string')
    || new Set(trial.asset_ids).size !== trial.asset_ids.length) errors.push('asset_ids must be unique identifiers');
  if (!Number.isFinite(trial.baseline) || trial.baseline <= 0) errors.push('baseline must be positive');
  if (!Number.isInteger(trial.minimum_samples) || trial.minimum_samples < 2) errors.push('minimum_samples must be at least two independent assets');
  const minimum = MEASUREMENT_WINDOWS[trial.channel]?.days[0];
  if (!minimum || !Number.isInteger(trial.window_days) || trial.window_days < minimum) errors.push('window_days is shorter than the channel observation window');
  if (!['increase', 'decrease'].includes(trial.direction)) errors.push('invalid direction');
  if (!Number.isFinite(trial.threshold) || trial.threshold <= 0 || trial.threshold > 1) errors.push('threshold must be in (0, 1]');
  if (!Number.isFinite(Date.parse(trial.started_at))) errors.push('invalid started_at');
  if (!['trial', 'kept', 'reverted', 'inconclusive'].includes(trial.status)) errors.push('invalid lifecycle status');
  return { ok: errors.length === 0, errors };
}

export function evaluatePerformanceTrial(trial, links, now = new Date().toISOString()) {
  const shape = validatePerformanceTrial(trial);
  if (!shape.ok || !Number.isFinite(Date.parse(now))) throw new Error(`Invalid performance trial: ${shape.errors.join('; ')}`);
  const start = Date.parse(trial.started_at);
  const end = start + trial.window_days * 86400000;
  const samples = new Map();
  for (const link of links) {
    const from = Date.parse(link?.outcome?.window?.from);
    const to = Date.parse(link?.outcome?.window?.to);
    if (!validateLink(link).ok || !link.id || !trial.asset_ids.includes(link.activity.asset_id)
      || (Array.isArray(link.caveats) ? link.caveats : []).some(c => /whole site|whole funnel|whole prompt set|every ad in the campaign/i.test(c))
      || link.outcome.metric !== trial.metric || link.outcome.source !== trial.source
      || link.outcome.value?.source !== 'measured' || link.outcome.value.value < 0
      || !Number.isFinite(from) || !Number.isFinite(to) || from < start || to > Date.parse(now)
      || to - from < trial.window_days * 86400000 || to - from >= (trial.window_days + 1) * 86400000) continue;
    // The earliest complete window per asset wins. Later overlapping refreshes add no samples.
    const previous = samples.get(link.activity.asset_id);
    if (!previous || to < Date.parse(previous.outcome.window.to)
      || (to === Date.parse(previous.outcome.window.to) && link.id < previous.id)) samples.set(link.activity.asset_id, link);
  }
  const evidence = [...samples.values()].sort((a, b) => a.id.localeCompare(b.id));
  const sufficient = Date.parse(now) >= end && evidence.length >= trial.minimum_samples;
  const average = evidence.length ? evidence.reduce((sum, link) => sum + link.outcome.value.value, 0) / evidence.length : null;
  const delta = sufficient ? (average - trial.baseline) / trial.baseline * (trial.direction === 'increase' ? 1 : -1) : null;
  return {
    trial_id: trial.id, claim: 'correlation', sufficient, samples: evidence.length,
    status: !sufficient ? 'trial' : delta >= trial.threshold ? 'kept' : delta <= -trial.threshold ? 'reverted' : 'inconclusive',
    delta, attribution_link_ids: evidence.map(link => link.id),
    run_ids: [...new Set(evidence.map(link => link.activity.run_id).filter(Boolean))],
    explanation: sufficient ? 'Independent asset outcomes compared with the recorded per-asset baseline; correlation does not establish cause.' : 'The channel observation window or minimum independent asset count is incomplete.',
  };
}

export function performanceCapacitySplit(exploration = 0.2) {
  if (!Number.isFinite(exploration) || exploration < 0.2 || exploration > 1) throw new Error('Exploration must be between 0.2 and 1');
  return { exploration, exploitation: 1 - exploration };
}
