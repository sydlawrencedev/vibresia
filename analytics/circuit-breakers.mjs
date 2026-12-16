/** Customer-wide reservation lock makes concurrent modules share the same hard limits. */
import { existsSync, mkdirSync, openSync, closeSync, unlinkSync, readFileSync, writeFileSync, renameSync } from 'node:fs';
import { join } from 'node:path';
import { randomUUID } from 'node:crypto';
import { readAnalyticsConfig } from './config.mjs';
import { readRuns, appendLine } from './ledger.mjs';
import { evaluateBudgets } from './budget.mjs';
import { metersForRecords } from './pricing.mjs';
import { loadCustomerIntelligence } from './intelligence-store.mjs';
import { appendAudit } from '../scripts/governance-audit.mjs';

export function withOptimisationLock(project, callback) {
  const folder = join(project, '.luros');
  mkdirSync(folder, { recursive: true });
  const path = join(folder, 'optimisation.lock');
  const fd = openSync(path, 'wx', 0o600);
  try { return callback(); } finally { closeSync(fd); unlinkSync(path); }
}

export function readBreakerState(project) {
  const path = join(project, '.luros', 'circuit-breakers.json');
  if (!existsSync(path)) return { schema: 'luros.circuit-breakers/1', reservations: [], stopped: {} };
  const state = JSON.parse(readFileSync(path, 'utf8'));
  if (state?.schema !== 'luros.circuit-breakers/1' || !Array.isArray(state.reservations) || !state.stopped || typeof state.stopped !== 'object') throw Error('Invalid circuit breaker state');
  if (state.reservations.some(entry => !entry || typeof entry.run_id !== 'string' || typeof entry.module !== 'string' || typeof entry.routine !== 'string'
    || !Number.isFinite(Date.parse(entry.started_at)) || (entry.expires_at && !Number.isFinite(Date.parse(entry.expires_at)))
    || (Object.hasOwn(entry, 'execution_started_at') && entry.execution_started_at !== null && !Number.isFinite(Date.parse(entry.execution_started_at)))
    || !['reserved', 'running', 'stuck', 'completed', 'failed', 'blocked', 'deferred', 'skipped', 'abandoned'].includes(entry.status))) throw Error('Invalid execution reservation');
  return state;
}

export function writeOptimisationJson(path, value) {
  const temp = `${path}.${randomUUID()}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  renameSync(temp, path);
}

export function saveBreakerState(project, state) {
  mkdirSync(join(project, '.luros'), { recursive: true });
  writeOptimisationJson(join(project, '.luros', 'circuit-breakers.json'), state);
}

export function optimisationEvent(project, event, payload, now = new Date().toISOString()) {
  const entry = { schema: 'luros.optimise.decision/1', id: randomUUID(), at: now, event, claim: 'correlation',
    run_id: payload.run_id ?? payload.run_ids?.[0] ?? null, attribution_link_ids: [], data_sufficiency: null,
    expected_impact: payload.explanation ?? null, autonomy_decision: 'deterministic', customer_override: false, ...payload };
  appendLine(join(project, 'docs/analytics/decisions.jsonl'), entry);
  appendAudit(project, entry);
  return entry;
}

/** Older rows lack launch evidence, so their quota accounting remains conservative. */
function reservationHasLaunched(entry) {
  return !Object.hasOwn(entry, 'execution_started_at') || typeof entry.execution_started_at === 'string';
}

function reservationQuotaTime(entry) {
  if (reservationHasLaunched(entry)) return entry.execution_started_at ?? entry.started_at;
  return ['reserved', 'stuck'].includes(entry.status) ? entry.started_at : null;
}

function strategyReservationUsage(reservations, module, now) {
  const allocated = reservations.filter(entry => entry.module === module && entry.strategy_id
    && Date.parse(entry.started_at) > Date.parse(now) - 7 * 86400000
    && (['reserved', 'stuck'].includes(entry.status)
      || (reservationHasLaunched(entry) && ['completed', 'failed', 'blocked', 'running'].includes(entry.status))));
  // Pending exploration holds capacity but earns no credit before a harness launch.
  return { total: allocated.length, exploration: allocated.filter(entry => entry.capacity_mode === 'exploration' && reservationHasLaunched(entry)).length };
}

export function executionLimitVerdict({ reservations, module, routine, now, budgets = [], maxWeekly = 100, maxModuleWeekly = 30, tokenCap = null, tokens = 0 }) {
  if (![maxWeekly, maxModuleWeekly].every(n => Number.isInteger(n) && n > 0) || (tokenCap !== null && (!Number.isFinite(tokenCap) || tokenCap <= 0))) throw Error('Invalid execution limits');
  const week = reservations.filter(r => Date.parse(reservationQuotaTime(r)) > Date.parse(now) - 7 * 86400000);
  const matching = reservations.filter(r => r.module === module && r.routine === routine && !r.reviewed_at).slice().reverse();
  let failures = 0;
  const settled = matching.filter(item => ['completed', 'failed'].includes(item.status))
    .sort((left, right) => (right.finished_order ?? 0) - (left.finished_order ?? 0)
      || Date.parse(right.finished_at ?? right.started_at) - Date.parse(left.finished_at ?? left.started_at));
  for (const item of settled) {
    if (item.status === 'completed') break;
    if (item.status === 'failed') failures++;
  }
  const stuck = matching.some(item => item.status === 'stuck' || (['reserved', 'running'].includes(item.status) && Date.parse(item.expires_at ?? new Date(Date.parse(item.started_at) + 45 * 60000).toISOString()) <= Date.parse(now)));
  const reason = stuck ? 'stuck_reservation' : budgets.some(b => b.state === 'exceeded') ? 'budget_exceeded'
    : tokenCap !== null && tokens >= tokenCap ? 'token_cap_exceeded'
      : week.length >= maxWeekly ? 'customer_weekly_limit'
        : week.filter(r => r.module === module).length >= maxModuleWeekly ? 'module_weekly_limit'
          : failures >= 3 ? 'three_failed_attempts' : null;
  return { allowed: reason === null, reason };
}

/** A new exploitation slot must leave at least the configured share for real exploratory reservations. */
export function selectExecutionStrategy(intelligence, reservations, { module, routine, strategyId = null, now, stopped = {} }) {
  const matching = intelligence.strategies.filter(strategy => strategy.module === module && strategy.routine === routine);
  if (strategyId !== null && !matching.some(strategy => strategy.id === strategyId)) return { allowed: false, reason: 'unknown_strategy' };
  if (!matching.length) return { allowed: true, strategy_id: null, capacity_mode: null };
  const usage = strategyReservationUsage(reservations, module, now);
  const needsExploration = usage.exploration + 1e-9 < (usage.total + 1) * intelligence.exploration;
  const candidates = matching.filter(strategy => !strategy.paused && !Object.hasOwn(stopped, strategy.id)
    && reservations.filter(entry => entry.module === module && entry.strategy_id === strategy.id
      && (['reserved', 'running', 'stuck'].includes(entry.status) || (entry.status === 'completed'
        && Date.parse(entry.finished_at ?? entry.started_at) > Date.parse(now) - 7 * 86400000))).length < strategy.cadence)
    .map(strategy => {
      const latest = intelligence.trials.filter(trial => trial.strategy_id === strategy.id)
        .sort((left, right) => Date.parse(right.started_at) - Date.parse(left.started_at))[0];
      return { strategy, capacity_mode: latest?.status === 'kept' ? 'exploitation' : 'exploration' };
    });
  const requested = strategyId === null ? candidates : candidates.filter(candidate => candidate.strategy.id === strategyId);
  const permitted = requested.filter(candidate => !needsExploration || candidate.capacity_mode === 'exploration');
  permitted.sort((left, right) => Number(right.capacity_mode === 'exploitation') - Number(left.capacity_mode === 'exploitation')
    || right.strategy.priority - left.strategy.priority || left.strategy.id.localeCompare(right.strategy.id));
  if (!permitted.length) {
    const reason = requested.length ? 'exploration_capacity_reserved'
      : matching.every(strategy => Object.hasOwn(stopped, strategy.id)) ? 'strategy_deterioration' : 'strategy_cadence_limit';
    return { allowed: false, reason };
  }
  return { allowed: true, strategy_id: permitted[0].strategy.id, capacity_mode: permitted[0].capacity_mode };
}

/** Called before any remote instruction read or harness spawn; reservations survive interrupted runs. */
export function reserveRoutineExecution(project, { module, routine, runId, strategyId = null, now = new Date().toISOString(), maxRunMs = 45 * 60000, pending = false }) {
  if (!Number.isFinite(Date.parse(now)) || !Number.isFinite(maxRunMs) || maxRunMs <= 0) throw Error('Invalid reservation time');
  return withOptimisationLock(project, () => {
    const state = readBreakerState(project);
    if (state.reservations.some(entry => entry.run_id === runId)) throw Error('Execution already reserved');
    for (const entry of state.reservations) {
      const expiry = entry.expires_at ?? new Date(Date.parse(entry.started_at) + 45 * 60000).toISOString();
      if (['reserved', 'running'].includes(entry.status) && Date.parse(expiry) <= Date.parse(now)) {
        entry.status = 'stuck';
        optimisationEvent(project, 'circuit_breaker.tripped', { run_id: entry.run_id, module: entry.module, routine: entry.routine,
          explanation: 'Reservation expired without a completion; customer review is required, not a fabricated failed attempt.' }, now);
      }
    }
    saveBreakerState(project, state);
    const { dir, config, errors } = readAnalyticsConfig(project);
    if (errors.length) throw Error(errors.join('; '));
    const rawPath = join(dir, 'execution-limits.json');
    const limits = existsSync(rawPath) ? JSON.parse(readFileSync(rawPath, 'utf8')) : {};
    const runs = readRuns(dir, { since: `${now.slice(0, 7)}-01T00:00:00.000Z` });
    if (runs.unreadable.length) throw Error('Cannot verify execution budgets: invalid run ledger');
    const tokens = runs.records.reduce((sum, record) => sum + (record.usage?.total_tokens?.value ?? 0), 0);
    if (limits.tokenCap && runs.records.some(record => record.usage?.total_tokens?.value == null)) throw Error('Cannot verify token cap: missing usage');
    const intelligence = loadCustomerIntelligence(project);
    const limitsVerdict = executionLimitVerdict({ reservations: state.reservations, module, routine, now,
      budgets: evaluateBudgets(config.budgets, metersForRecords(runs.records, config)), tokens,
      maxWeekly: limits.maxWeekly ?? 100, maxModuleWeekly: limits.maxModuleWeekly ?? 30, tokenCap: limits.tokenCap ?? null });
    const selection = selectExecutionStrategy(intelligence, state.reservations, { module, routine, strategyId, now, stopped: state.stopped });
    const legacyStop = !intelligence.strategies.some(strategy => strategy.module === module && strategy.routine === routine)
      && Object.values(state.stopped).some(stop => stop.module === module && stop.routine === routine);
    const verdict = !limitsVerdict.allowed ? limitsVerdict : legacyStop ? { allowed: false, reason: 'strategy_deterioration' } : selection;
    if (!verdict.allowed) optimisationEvent(project, 'circuit_breaker.tripped', { run_id: runId, module, routine, explanation: verdict.reason }, now);
    else {
      state.reservations.push({ run_id: runId, module, routine, strategy_id: selection.strategy_id, capacity_mode: selection.capacity_mode,
        started_at: now, execution_started_at: pending ? null : now, expires_at: new Date(Date.parse(now) + maxRunMs).toISOString(), status: pending ? 'reserved' : 'running' });
      saveBreakerState(project, state);
    }
    return verdict;
  });
}

/** Convert a held slot into a launch attempt only after all local preflight checks pass. */
export function markRoutineExecutionStarted(project, runId, now = new Date().toISOString()) {
  return withOptimisationLock(project, () => {
    const state = readBreakerState(project);
    const entry = state.reservations.find(record => record.run_id === runId);
    if (!entry || entry.status !== 'reserved' || Date.parse(entry.expires_at) <= Date.parse(now)) throw Error('No live preflight reservation to start');
    if (entry.capacity_mode === 'exploitation') {
      const intelligence = loadCustomerIntelligence(project);
      const usage = strategyReservationUsage(state.reservations, entry.module, now);
      if (usage.exploration + 1e-9 < usage.total * intelligence.exploration) throw Error('Exploration credit changed during preflight; execution withheld');
    }
    const duration = Date.parse(entry.expires_at) - Date.parse(entry.started_at);
    entry.status = 'running';
    entry.execution_started_at = now;
    entry.expires_at = new Date(Date.parse(now) + duration).toISOString();
    saveBreakerState(project, state);
    return entry;
  });
}

export function finishRoutineExecution(project, runId, status, now = new Date().toISOString()) {
  return withOptimisationLock(project, () => {
    const state = readBreakerState(project);
    const entry = state.reservations.find(r => r.run_id === runId);
    if (entry) {
      if (!['reserved', 'running', 'stuck'].includes(entry.status)) throw Error('Reservation is already settled');
      if (!reservationHasLaunched(entry) && !['blocked', 'skipped'].includes(status)) throw Error('Unlaunched reservations can only be blocked or skipped');
      entry.status = ['complete', 'awaiting-review'].includes(status) ? 'completed' : ['blocked', 'skipped', 'deferred'].includes(status) ? status : 'failed';
      entry.finished_at = now;
      entry.finished_order = 1 + state.reservations.reduce((maximum, record) => Math.max(maximum, record.finished_order ?? 0), 0);
    }
    saveBreakerState(project, state);
  });
}

/** Customer review can reset a retry stop, while all recorded starts still count toward quotas. */
export function resetRoutineCircuitBreaker(project, { module, routine, reason, abandon_stuck: abandonStuck = false }, now = new Date().toISOString()) {
  if (process.env.LUROS_UNATTENDED_RUN) throw Error('Circuit breaker reset requires customer review');
  if (![module, routine].every(value => typeof value === 'string' && /^[a-z0-9-]+$/.test(value)) || typeof reason !== 'string' || !reason.trim()) throw Error('Supply module, routine and review reason');
  return withOptimisationLock(project, () => {
    const state = readBreakerState(project);
    const unfinished = state.reservations.filter(entry => entry.module === module && entry.routine === routine && ['reserved', 'running', 'stuck'].includes(entry.status));
    if (unfinished.length && !abandonStuck) throw Error('Unfinished reservations require explicit abandon_stuck review');
    for (const entry of unfinished) entry.status = 'abandoned';
    for (const [key, stop] of Object.entries(state.stopped)) if (stop.module === module && stop.routine === routine) delete state.stopped[key];
    for (const reservation of state.reservations) if (reservation.module === module && reservation.routine === routine) reservation.reviewed_at = now;
    optimisationEvent(project, 'optimise.overridden', { module, routine, customer_override: true, explanation: reason }, now);
    saveBreakerState(project, state);
    return { reset: true, module, routine };
  });
}
