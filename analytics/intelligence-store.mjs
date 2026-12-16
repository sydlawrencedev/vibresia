/** Validated customer intelligence read boundary, shared by evaluator and execution guards. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { validatePerformanceTrial, performanceCapacitySplit } from './evaluation.mjs';

const INTELLIGENCE_SCHEMA = 'luros.intelligence/1';
const plainId = value => typeof value === 'string' && /^[a-zA-Z0-9_-]{1,100}$/.test(value);
const finitePriority = value => Number.isFinite(value) && value >= 0 && value <= 1;

export function validateCustomerIntelligence(value) {
  const errors = [];
  if (value?.schema !== INTELLIGENCE_SCHEMA) errors.push('invalid intelligence schema');
  try { performanceCapacitySplit(value?.exploration); } catch (error) { errors.push(error.message); }
  for (const key of ['strategies', 'trials', 'adjustments']) if (!Array.isArray(value?.[key])) errors.push(`${key} must be an array`);
  if (errors.length) return { ok: false, errors };
  if ([...value.strategies, ...value.trials, ...value.adjustments].some(item => !item || typeof item !== 'object' || Array.isArray(item))) return { ok: false, errors: ['intelligence entries must be objects'] };
  for (const strategy of value.strategies) {
    if (Object.keys(strategy).some(key => !['id', 'module', 'routine', 'format', 'priority', 'cadence', 'min_cadence', 'max_cadence', 'overridden', 'paused'].includes(key))) errors.push('unknown strategy field');
    if (!plainId(strategy.id) || !plainId(strategy.module) || !plainId(strategy.routine) || !plainId(strategy.format)
      || !finitePriority(strategy.priority) || !Number.isInteger(strategy.cadence) || !Number.isInteger(strategy.min_cadence)
      || !Number.isInteger(strategy.max_cadence) || strategy.min_cadence < 1 || strategy.max_cadence > 30
      || strategy.cadence < strategy.min_cadence || strategy.cadence > strategy.max_cadence
      || typeof strategy.overridden !== 'boolean' || typeof strategy.paused !== 'boolean') errors.push('invalid strategy');
  }
  for (const trial of value.trials) {
    errors.push(...validatePerformanceTrial(trial).errors);
    if (typeof trial.hypothesis !== 'string' || !trial.hypothesis.trim() || trial.hypothesis.length > 1000) errors.push('trial needs a bounded hypothesis');
    if (!value.strategies.some(s => s.id === trial.strategy_id && s.module === trial.module)) errors.push('trial has no matching strategy');
    if (trial.status !== 'trial' && (!trial.result || trial.result.status !== trial.status || trial.result.sufficient !== true || trial.result.claim !== 'correlation' || !Number.isFinite(trial.result.delta) || !Array.isArray(trial.result.attribution_link_ids))) errors.push('graduated trial needs measured result evidence');
    if (!Array.isArray(trial.baseline_link_ids) || trial.baseline_link_ids.length < 2) errors.push('trial needs baseline evidence');
  }
  for (const adjustment of value.adjustments) {
    if (!plainId(adjustment.id) || !['priority', 'cadence', 'pause', 'target', 'publish', 'spend', 'channel'].includes(adjustment.kind)
      || !value.strategies.some(s => s.id === adjustment.strategy_id)
      || !['applied', 'queued', 'denied', 'overridden', 'reverted', 'approved_for_review'].includes(adjustment.status)
      || typeof adjustment.reason !== 'string' || !adjustment.reason.trim()) errors.push('invalid adjustment');
  }
  for (const key of ['strategies', 'trials', 'adjustments']) {
    if (new Set(value[key].map(item => item.id)).size !== value[key].length) errors.push(`duplicate ${key} ids`);
  }
  if (value.last_evaluated_at !== null && !Number.isFinite(Date.parse(value.last_evaluated_at))) errors.push('invalid evaluation timestamp');
  return { ok: errors.length === 0, errors };
}

export function loadCustomerIntelligence(project) {
  const file = join(project, 'docs/analytics/intelligence.json');
  if (!existsSync(file)) return { schema: INTELLIGENCE_SCHEMA, exploration: 0.2, last_evaluated_at: null, strategies: [], trials: [], adjustments: [] };
  const lessonPath = join(project, 'docs/analytics/lessons.jsonl');
  if (existsSync(lessonPath)) parseIntelligenceLessons(readFileSync(lessonPath, 'utf8'));
  const value = JSON.parse(readFileSync(file, 'utf8'));
  const verdict = validateCustomerIntelligence(value);
  if (!verdict.ok) throw Error(verdict.errors.join('; '));
  return value;
}


/** Historical prose lessons cannot enter the measured learning store without evidence. */
export function parseIntelligenceLessons(text) {
  return text.split('\n').filter(line => line.trim()).map((line, index) => {
    const lesson = JSON.parse(line);
    if (lesson?.schema !== 'luros.lesson/1' || !plainId(lesson.trial_id) || !plainId(lesson.strategy_id)
      || !['kept', 'reverted', 'inconclusive'].includes(lesson.status) || lesson.claim !== 'correlation'
      || lesson.result?.claim !== 'correlation' || lesson.result?.status !== lesson.status
      || lesson.result?.sufficient !== true || !Number.isFinite(lesson.result?.delta)
      || !Array.isArray(lesson.result?.attribution_link_ids) || lesson.result.attribution_link_ids.length < 2) {
      throw Error(`Invalid measured lesson at line ${index + 1}`);
    }
    return lesson;
  });
}
