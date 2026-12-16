/** Single-customer intelligence. No credentials, network or permission writes. */
import { mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readLines } from './ledger.mjs';
import { readAgreement, verifyAgreement, effectiveTerms } from './objectives.mjs';
import { validateLink } from './attribution.mjs';
import { evaluatePerformanceTrial, performanceCapacitySplit } from './evaluation.mjs';
import { withOptimisationLock, writeOptimisationJson, optimisationEvent, readBreakerState, saveBreakerState } from './circuit-breakers.mjs';
import { readPermissions, effectiveMode, isPaused } from '../scripts/governance-permissions.mjs';
import { requestApproval, readApprovals } from '../scripts/governance-audit.mjs';

import { loadCustomerIntelligence, validateCustomerIntelligence } from './intelligence-store.mjs';
export { loadCustomerIntelligence, validateCustomerIntelligence } from './intelligence-store.mjs';
const objectiveOutcomeMetric = key => ({ organic_clicks: 'clicks', tracked_conversions: 'conversions' })[key] ?? key;
const finitePriority = value => Number.isFinite(value) && value >= 0 && value <= 1;

function persistIntelligence(project, state) {
  const verdict = validateCustomerIntelligence(state);
  if (!verdict.ok) throw Error(verdict.errors.join('; '));
  const dir = join(project, 'docs/analytics');
  mkdirSync(dir, { recursive: true });
  writeOptimisationJson(join(dir, 'intelligence.json'), state);
  // This canonical projection is rebuilt from validated trials; legacy agent lessons are never silently accepted.
  const lessons = state.trials.filter(t => t.status !== 'trial').map(t => ({ schema: 'luros.lesson/1', trial_id: t.id,
    strategy_id: t.strategy_id, status: t.status, claim: 'correlation', result: t.result }));
  const lessonTemp = join(dir, `lessons.${randomUUID()}.tmp`);
  writeFileSync(lessonTemp, lessons.map(lesson => JSON.stringify(lesson)).join('\n') + (lessons.length ? '\n' : ''), { mode: 0o600 });
  renameSync(lessonTemp, join(dir, 'lessons.jsonl'));
}

function intelligenceLinks(project) {
  const data = readLines(join(project, 'docs/analytics/attribution/links.jsonl'));
  if (data.unreadable || data.values.some(link => !validateLink(link).ok)) throw Error('Invalid attribution ledger; evaluation refused');
  return data.values;
}

function intelligenceObjectives(project) {
  const agreement = readAgreement(join(project, 'docs/analytics'));
  if (!agreement || !verifyAgreement(agreement).ok || agreement.status !== 'agreed') throw Error('An acknowledged, valid objectives agreement is required');
  return effectiveTerms(agreement);
}

export function registerIntelligenceStrategy(project, input) {
  if (process.env.LUROS_UNATTENDED_RUN) throw Error('Strategy registration requires customer review');
  return withOptimisationLock(project, () => {
    const state = loadCustomerIntelligence(project);
    const strategy = { ...input, priority: input.priority ?? 0.5, cadence: input.cadence ?? 1,
      min_cadence: input.min_cadence ?? 1, max_cadence: input.max_cadence ?? 3, overridden: false, paused: false };
    if (state.strategies.some(s => s.id === strategy.id)) throw Error('Strategy already exists');
    const objectives = intelligenceObjectives(project);
    if (!objectives.modules[strategy.module]) throw Error('Strategy module has no objective');
    state.strategies.push(strategy);
    persistIntelligence(project, state);
    return strategy;
  });
}

export function registerIntelligenceTrial(project, input) {
  if (process.env.LUROS_UNATTENDED_RUN) throw Error('Trial registration requires customer review');
  return withOptimisationLock(project, () => {
    const state = loadCustomerIntelligence(project);
    if (state.trials.some(t => t.id === input.id)) throw Error('Trial already exists');
    const strategy = state.strategies.find(s => s.id === input.strategy_id);
    const entry = intelligenceObjectives(project).modules[strategy?.module];
    if (!entry || entry.status !== 'agreed') throw Error('Trial requires an agreed module objective');
    const links = intelligenceLinks(project);
    const baseline = links.filter(link => input.baseline_link_ids?.includes(link.id));
    if (baseline.length < 2 || baseline.length !== input.baseline_link_ids.length
      || new Set(baseline.map(link => link.activity.asset_id)).size !== baseline.length
      || baseline.some(link => link.outcome.metric !== objectiveOutcomeMetric(entry.primary_metric_key) || link.outcome.source !== input.source
        || link.outcome.value.source !== 'measured' || link.outcome.value.value < 0
        || !Number.isFinite(Date.parse(link.outcome.window.from)) || !Number.isFinite(Date.parse(link.outcome.window.to)) || (Array.isArray(link.caveats) ? link.caveats : []).some(c => /whole site|whole funnel|whole prompt set|every ad in the campaign/i.test(c)) || Date.parse(link.outcome.window.to) > Date.parse(input.started_at)
        || Date.parse(link.outcome.window.to) - Date.parse(link.outcome.window.from) < input.window_days * 86400000
        || Date.parse(link.outcome.window.to) - Date.parse(link.outcome.window.from) >= (input.window_days + 1) * 86400000)) throw Error('Trial needs independent, measured baseline windows before its start');
    const trial = { ...input, hypothesis: input.hypothesis ?? `Evaluate ${strategy.format} against the measured per-asset baseline`, module: strategy.module, metric: objectiveOutcomeMetric(entry.primary_metric_key), objective_key: entry.primary_metric_key, direction: 'increase', status: 'trial',
      baseline: baseline.reduce((sum, link) => sum + link.outcome.value.value, 0) / baseline.length };
    state.trials.push(trial);
    persistIntelligence(project, state);
    return trial;
  });
}

function adjustmentGate(project, strategy, kind) {
  const policy = readPermissions(project);
  if (policy.problems.length) throw Error(policy.problems.join('; '));
  if (isPaused(policy.config, { routine: strategy.routine }).paused) return 'denied';
  const category = kind === 'priority' ? 'DRAFT' : kind === 'publish' ? 'PUBLISH' : kind === 'spend' ? 'SPEND' : 'MODIFY';
  const mode = effectiveMode({ config: policy.config, category, routine: strategy.routine, autonomy: kind === 'priority' ? 'draft' : null, projectRoot: project });
  return mode === 'denied' ? 'denied' : kind === 'priority' && mode === 'autonomous' ? 'applied' : 'queued';
}

function createIntelligenceAdjustment(project, state, { strategy_id: strategyId, kind, to, reason, evidence = null }, now) {
  const strategy = state.strategies.find(s => s.id === strategyId);
  if (!strategy) throw Error('Unknown strategy');
  if (strategy.overridden) return null;
  if (!['priority', 'cadence', 'pause', 'target', 'publish', 'spend', 'channel'].includes(kind) || typeof reason !== 'string' || !reason.trim()) throw Error('Invalid adjustment');
  if (kind === 'priority' && (!finitePriority(to) || Math.abs(to - strategy.priority) > 0.10000001)) throw Error('Priority change exceeds 0.1 bound');
  if (kind === 'cadence' && (!Number.isInteger(to) || to < strategy.min_cadence || to > strategy.max_cadence || Math.abs(to - strategy.cadence) > 1)) throw Error('Cadence change exceeds bounds');
  if (kind === 'pause' && typeof to !== 'boolean') throw Error('Pause must be boolean');
  const id = `adjustment_${randomUUID()}`;
  const status = adjustmentGate(project, strategy, kind);
  const adjustment = { id, strategy_id: strategyId, kind, from: strategy[kind] ?? null, to, reason, evidence, status, at: now };
  if (status === 'applied') strategy[kind] = to;
  if (status === 'queued') {
    const category = kind === 'priority' ? 'DRAFT' : kind === 'publish' ? 'PUBLISH' : kind === 'spend' ? 'SPEND' : 'MODIFY';
    requestApproval(project, { id, category, routine: strategy.routine, action: 'optimise.adjustment', target: id,
      reason: `${reason} Proposed ${kind}: ${JSON.stringify(adjustment.from)} → ${JSON.stringify(to)}. Correlation, not causation.`, requested_by: 'optimise', requested_at: now });
  }
  state.adjustments.push(adjustment);
  optimisationEvent(project, status === 'applied' ? 'optimise.adjustment_applied' : status === 'denied' ? 'optimise.adjustment_denied' : 'optimise.adjustment_queued', {
    adjustment, autonomy_decision: status, data_sufficiency: evidence?.sufficient ?? false,
    expected_impact: reason, customer_override: false, attribution_link_ids: evidence?.attribution_link_ids ?? [], run_ids: evidence?.run_ids ?? [], explanation: reason,
  }, now);
  return adjustment;
}

export function proposeIntelligenceAdjustment(project, input, now = new Date().toISOString()) {
  if (process.env.LUROS_UNATTENDED_RUN) throw Error('Manual proposals require customer review');
  return withOptimisationLock(project, () => {
    const state = loadCustomerIntelligence(project);
    const result = createIntelligenceAdjustment(project, state, input, now);
    persistIntelligence(project, state);
    return result;
  });
}

/** Material approvals authorise only internal cadence/pause changes. External work retains its own action gate. */
function reconcileIntelligenceApprovals(project, state, now) {
  const approvals = readApprovals(project);
  if (approvals.problems.length) throw Error(approvals.problems.join('; '));
  for (const adjustment of state.adjustments.filter(a => a.status === 'queued')) {
    const strategy = state.strategies.find(s => s.id === adjustment.strategy_id);
    if (strategy.overridden) { adjustment.status = 'overridden'; continue; }
    const approved = approvals.requests.find(r => r.id === adjustment.id && r.target === adjustment.id && r.action === 'optimise.adjustment');
    if (approved?.status !== 'approved' || approved.routine !== strategy.routine
      || approved.category !== (adjustment.kind === 'priority' ? 'DRAFT' : adjustment.kind === 'publish' ? 'PUBLISH' : adjustment.kind === 'spend' ? 'SPEND' : 'MODIFY') || adjustmentGate(project, strategy, adjustment.kind) === 'denied') continue;
    const internal = ['priority', 'cadence', 'pause'].includes(adjustment.kind);
    if (internal && strategy[adjustment.kind] !== adjustment.from) { adjustment.status = 'reverted'; continue; }
    adjustment.status = internal ? 'applied' : 'approved_for_review';
    if (internal) strategy[adjustment.kind] = adjustment.to;
    optimisationEvent(project, 'optimise.adjustment_applied', { adjustment, autonomy_decision: 'customer_approved', explanation: adjustment.reason }, now);
  }
}

export function evaluateCustomerIntelligence(project, now = new Date().toISOString()) {
  return withOptimisationLock(project, () => {
    if (!Number.isFinite(Date.parse(now))) throw Error('Invalid evaluation time');
    const state = loadCustomerIntelligence(project);
    reconcileIntelligenceApprovals(project, state, now);
    if (state.last_evaluated_at && Date.parse(now) - Date.parse(state.last_evaluated_at) < 7 * 86400000) {
      persistIntelligence(project, state);
      return { evaluated: false, reason: 'Weekly evaluation is not due', state };
    }
    const objectives = intelligenceObjectives(project);
    const links = intelligenceLinks(project);
    for (const trial of state.trials.filter(t => t.status === 'trial')) {
      const strategy = state.strategies.find(s => s.id === trial.strategy_id);
      if (strategy.overridden) continue;
      if (objectives.modules[trial.module]?.primary_metric_key !== trial.objective_key) throw Error('Objective changed; register a fresh trial');
      const result = evaluatePerformanceTrial(trial, links, now);
      optimisationEvent(project, 'optimise.evaluated', { ...result, run_id: result.run_ids[0] ?? null, data_sufficiency: result.sufficient, explanation: result.explanation }, now);
      if (!result.sufficient) continue;
      trial.status = result.status;
      trial.result = result;
      optimisationEvent(project, 'optimise.trial_graduated', { ...result, explanation: result.explanation }, now);
      if (result.status === 'kept' || result.status === 'reverted') {
        createIntelligenceAdjustment(project, state, { strategy_id: strategy.id, kind: 'priority',
          to: Math.max(0, Math.min(1, strategy.priority + (result.status === 'kept' ? 0.1 : -0.1))),
          reason: result.status === 'kept' ? 'Raise draft priority by at most 0.1 following stronger measured outcomes.' : 'Reduce draft priority following weaker measured outcomes.', evidence: result }, now);
      }
      if (result.status === 'reverted') {
        const breakers = readBreakerState(project);
        breakers.stopped[strategy.id] = { module: strategy.module, routine: strategy.routine, trial_id: trial.id, reason: result.explanation };
        saveBreakerState(project, breakers);
        optimisationEvent(project, 'circuit_breaker.tripped', { strategy_id: strategy.id, routine: strategy.routine, attribution_link_ids: result.attribution_link_ids,
          explanation: 'Measured outcomes deteriorated beyond the trial threshold. Execution stopped until customer review.' }, now);
      }
    }
    state.last_evaluated_at = now;
    persistIntelligence(project, state);
    return { evaluated: true, state, capacity: allocateIntelligenceCapacity(state) };
  });
}

/** Each module keeps its own exploration pool; priorities only divide exploitation. */
export function allocateIntelligenceCapacity(state) {
  const split = performanceCapacitySplit(state.exploration);
  const result = {};
  for (const module of new Set(state.strategies.map(s => s.module))) {
    const eligible = state.strategies.filter(s => s.module === module && !s.paused);
    const total = eligible.reduce((sum, s) => sum + s.priority, 0);
    result[module] = { ...split, strategies: Object.fromEntries(eligible.map(s => [s.id, total ? split.exploitation * s.priority / total : split.exploitation / eligible.length])) };
  }
  return result;
}

/** Explicit customer command only. Overrides persist and supersede queued proposals and future evaluations. */
export function overrideIntelligenceStrategy(project, id, { reason, resume = false, abandon_stuck: abandonStuck = false }, now = new Date().toISOString()) {
  if (process.env.LUROS_UNATTENDED_RUN) throw Error('Customer overrides require an attended command');
  if (typeof reason !== 'string' || !reason.trim()) throw Error('Override needs a reason');
  return withOptimisationLock(project, () => {
    const state = loadCustomerIntelligence(project);
    const strategy = state.strategies.find(s => s.id === id);
    if (!strategy) throw Error('Unknown strategy');
    for (const adjustment of state.adjustments.filter(a => a.strategy_id === id).reverse()) {
      if (adjustment.status === 'applied' && ['priority', 'cadence', 'pause'].includes(adjustment.kind)) strategy[adjustment.kind] = adjustment.from;
      adjustment.status = 'overridden';
    }
    strategy.overridden = true;
    if (resume) {
      const breakers = readBreakerState(project);
      const unfinished = breakers.reservations.filter(entry => entry.module === strategy.module && entry.routine === strategy.routine && ['reserved', 'running', 'stuck'].includes(entry.status));
      if (unfinished.length && !abandonStuck) throw Error('Unfinished reservations require explicit abandon_stuck review');
      for (const entry of unfinished) entry.status = 'abandoned';
      delete breakers.stopped[id];
      // Explicit review resets this routine's failure history, but never the weekly allowance.
      for (const r of breakers.reservations.filter(r => r.module === strategy.module && r.routine === strategy.routine)) r.reviewed_at = now;
      saveBreakerState(project, breakers);
    }
    optimisationEvent(project, 'optimise.overridden', { strategy_id: id, customer_override: true, explanation: reason, resumed: resume }, now);
    persistIntelligence(project, state);
    return strategy;
  });
}
