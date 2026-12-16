/**
 * Structured marketing experimentation framework and bounded portfolio
 * reallocation (#380 — Decision 5 P1).
 *
 * Enforces:
 *   - Formal `luros.experiment/1` hypothesis lifecycle
 *   - Deterministic two-proportion significance & minimum sample/window guards
 *   - Seasonality shift detection
 *   - Strict causal promotion (only when `analytics/attribution.mjs` counterfactual
 *     and controlled/diff-in-diff criteria are satisfied)
 *   - Bounded exploration/exploitation capacity reallocation (15-25% exploration
 *     reserve) respecting `governance/permissions.json`, cost caps, and locks.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { CAUSAL_METHODS, createLink } from './attribution.mjs';
import { appendLine, ledgerPaths } from './ledger.mjs';
import { derived } from './measure.mjs';

export const EXPERIMENT_SCHEMA = 'luros.experiment/1';
export const EXPERIMENT_STATUSES = Object.freeze(['planned', 'running', 'concluded', 'stopped_early']);
export const DEFAULT_EXPLORATION_BUDGET = 0.2;
export const MIN_EXPLORATION_BUDGET = 0.15;
export const MAX_EXPLORATION_BUDGET = 0.25;

/** Complementary error function approximation (Abramowitz & Stegun 7.1.26) for deterministic two-tailed p-values. */
function erfc(x) {
  const z = Math.abs(x);
  const t = 1 / (1 + 0.5 * z);
  const poly = t * Math.exp(
    -z * z - 1.26551223
    + t * (1.00002368
    + t * (0.37409196
    + t * (0.09678418
    + t * (-0.18628806
    + t * (0.27886807
    + t * (-1.13520398
    + t * (1.48851587
    + t * (-0.82215223
    + t * 0.17087277)))))))),
  );
  return x >= 0 ? poly : 2 - poly;
}

/**
 * Deterministic two-proportion z-test for control vs treatment conversion rates.
 */
export function twoProportionZTest({
  controlConversions,
  controlTotal,
  treatmentConversions,
  treatmentTotal,
}) {
  if (
    !Number.isFinite(controlConversions) || !Number.isFinite(controlTotal)
    || !Number.isFinite(treatmentConversions) || !Number.isFinite(treatmentTotal)
    || controlTotal <= 0 || treatmentTotal <= 0
    || controlConversions < 0 || treatmentConversions < 0
    || controlConversions > controlTotal || treatmentConversions > treatmentTotal
  ) {
    return { valid: false, reason: 'invalid conversion or sample counts', z: null, p_value: null, lift_pct: null };
  }

  const p1 = controlConversions / controlTotal;
  const p2 = treatmentConversions / treatmentTotal;
  const pooled = (controlConversions + treatmentConversions) / (controlTotal + treatmentTotal);
  const se = Math.sqrt(pooled * (1 - pooled) * ((1 / controlTotal) + (1 / treatmentTotal)));
  const z = se === 0 ? 0 : (p2 - p1) / se;
  const pValue = se === 0 ? 1 : Math.max(0, Math.min(1, erfc(Math.abs(z) / Math.SQRT2)));
  const liftPct = p1 === 0 ? (p2 > 0 ? 100 : 0) : Number((((p2 - p1) / p1) * 100).toFixed(2));

  return {
    valid: true,
    control_rate: Number(p1.toFixed(6)),
    treatment_rate: Number(p2.toFixed(6)),
    z: Number(z.toFixed(4)),
    p_value: Number(pValue.toFixed(6)),
    lift_pct: liftPct,
  };
}

/**
 * Compare current control rate against a prior-period baseline to flag seasonal swings.
 */
export function detectSeasonalityShift({ currentBaselineRate, priorPeriodRate, thresholdPct = 20 }) {
  if (!Number.isFinite(currentBaselineRate) || !Number.isFinite(priorPeriodRate) || priorPeriodRate <= 0) {
    return { shifted: false, delta_pct: null, caveat: null };
  }
  const deltaPct = Number((((currentBaselineRate - priorPeriodRate) / priorPeriodRate) * 100).toFixed(2));
  const shifted = Math.abs(deltaPct) >= thresholdPct;
  return {
    shifted,
    delta_pct: deltaPct,
    caveat: shifted
      ? `Prior-period seasonality shift of ${deltaPct > 0 ? '+' : ''}${deltaPct}% detected; treat non-controlled lift cautiously.`
      : null,
  };
}

function registryPath(projectRoot) {
  return join(projectRoot, 'docs', 'analytics', 'experiments.json');
}

export function loadExperiments(projectRoot) {
  const file = registryPath(projectRoot);
  if (!existsSync(file)) return { schema: 'luros.experiments.registry/1', experiments: [] };
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  return {
    schema: parsed?.schema ?? 'luros.experiments.registry/1',
    experiments: Array.isArray(parsed?.experiments) ? parsed.experiments : [],
  };
}

function saveExperiments(projectRoot, registry) {
  const file = registryPath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(registry, null, 2)}\n`, 'utf8');
  return file;
}

/**
 * Create and register a `luros.experiment/1` hypothesis record.
 */
export function createExperiment(projectRoot, spec, { now = new Date().toISOString() } = {}) {
  const errors = [];
  if (!spec || typeof spec !== 'object') throw new Error('Experiment specification must be an object');
  if (typeof spec.hypothesis !== 'string' || spec.hypothesis.trim().length < 10) errors.push('hypothesis must be a descriptive sentence');
  if (typeof spec.channel !== 'string' || !spec.channel.trim()) errors.push('channel is required');
  if (!Array.isArray(spec.variants) || spec.variants.length < 2) errors.push('at least two variants (control + treatment) are required');
  if (typeof spec.success_metric !== 'string' || !spec.success_metric.trim()) errors.push('success_metric is required');
  const minSample = Number(spec.minimum_sample_size ?? 100);
  const minDays = Number(spec.minimum_duration_days ?? 14);
  if (!Number.isInteger(minSample) || minSample < 20) errors.push('minimum_sample_size must be an integer >= 20');
  if (!Number.isInteger(minDays) || minDays < 7) errors.push('minimum_duration_days must be an integer >= 7');
  if (typeof spec.control_group !== 'string' || !spec.control_group.trim()) errors.push('control_group is required');
  if (errors.length > 0) throw new Error(`Invalid experiment: ${errors.join('; ')}`);

  const id = spec.id ?? `exp_${createHash('sha256').update(`${spec.channel}|${spec.hypothesis}|${now}`).digest('hex').slice(0, 12)}`;
  const record = {
    schema: EXPERIMENT_SCHEMA,
    id,
    hypothesis: spec.hypothesis.trim(),
    channel: spec.channel.trim().toLowerCase(),
    source: spec.source ?? 'ga4',
    method: CAUSAL_METHODS.includes(spec.method) ? spec.method : 'controlled-experiment',
    counterfactual: typeof spec.counterfactual === 'string' && spec.counterfactual.trim() ? spec.counterfactual.trim() : null,
    variants: spec.variants.map((v) => String(v).trim()),
    success_metric: spec.success_metric.trim(),
    minimum_sample_size: minSample,
    minimum_duration_days: minDays,
    control_group: spec.control_group.trim(),
    alpha: typeof spec.alpha === 'number' && spec.alpha > 0 && spec.alpha < 0.2 ? spec.alpha : 0.05,
    status: 'planned',
    created_at: now,
    started_at: null,
    concluded_at: null,
    evaluations: [],
    verdict: null,
  };

  const registry = loadExperiments(projectRoot);
  if (registry.experiments.some((e) => e.id === id)) {
    throw new Error(`Experiment "${id}" already exists`);
  }
  registry.experiments.push(record);
  saveExperiments(projectRoot, registry);
  return record;
}

/**
 * Transition a planned experiment to `running` and emit `experiment.started`.
 */
export function startExperiment(projectRoot, experimentId, { now = new Date().toISOString(), onEvent = null } = {}) {
  const registry = loadExperiments(projectRoot);
  const exp = registry.experiments.find((e) => e.id === experimentId);
  if (!exp) throw new Error(`Experiment "${experimentId}" not found`);
  if (exp.status !== 'planned') throw new Error(`Experiment "${experimentId}" cannot start from status "${exp.status}"`);
  exp.status = 'running';
  exp.started_at = now;
  saveExperiments(projectRoot, registry);
  if (typeof onEvent === 'function') {
    onEvent({ event: 'experiment.started', experiment_id: exp.id, channel: exp.channel, at: now });
  }
  return exp;
}

/**
 * Evaluate an active experiment with statistical sufficiency, duration, and
 * seasonality guards. Promotes to `causal` strictly when counterfactual &
 * significance criteria are satisfied; otherwise `correlation` or `inconclusive`.
 */
export function evaluateExperiment(projectRoot, experimentId, {
  control,
  treatment,
  durationDays,
  priorPeriodRate = null,
  conclude = false,
  analyticsDir = null,
  now = new Date().toISOString(),
  onEvent = null,
} = {}) {
  const registry = loadExperiments(projectRoot);
  const exp = registry.experiments.find((e) => e.id === experimentId);
  if (!exp) throw new Error(`Experiment "${experimentId}" not found`);
  if (conclude && exp.status !== 'running') {
    throw new Error(`Experiment "${experimentId}" must be "running" before it can be concluded (current status: "${exp.status}")`);
  }
  if (exp.status !== 'running' && exp.status !== 'planned') {
    throw new Error(`Experiment "${experimentId}" is already "${exp.status}"`);
  }

  const stats = twoProportionZTest({
    controlConversions: control?.conversions,
    controlTotal: control?.total,
    treatmentConversions: treatment?.conversions,
    treatmentTotal: treatment?.total,
  });
  if (!stats.valid) throw new Error(`Cannot evaluate experiment: ${stats.reason}`);

  const totalSample = (control?.total ?? 0) + (treatment?.total ?? 0);
  const sampleSufficient = (control?.total ?? 0) >= exp.minimum_sample_size && (treatment?.total ?? 0) >= exp.minimum_sample_size;
  const durationSufficient = Number(durationDays) >= exp.minimum_duration_days;
  const seasonality = detectSeasonalityShift({
    currentBaselineRate: stats.control_rate,
    priorPeriodRate,
  });

  const significant = stats.p_value < exp.alpha;
  const hasCounterfactual = CAUSAL_METHODS.includes(exp.method) && Boolean(exp.counterfactual);

  let verdict = 'inconclusive';
  let attributionClaim = 'inconclusive';
  const caveats = [];

  if (!sampleSufficient) caveats.push(`Sample size below minimum (${exp.minimum_sample_size} per arm required; observed ${control.total} control, ${treatment.total} treatment).`);
  if (!durationSufficient) caveats.push(`Duration below minimum (${exp.minimum_duration_days} days required; observed ${durationDays} days).`);
  if (!significant) caveats.push(`Not statistically significant at alpha=${exp.alpha} (p=${stats.p_value}).`);
  if (seasonality.caveat) caveats.push(seasonality.caveat);
  if (!hasCounterfactual) caveats.push('No valid controlled counterfactual method declared; causal claim refused.');

  if (sampleSufficient && durationSufficient && significant) {
    verdict = stats.lift_pct > 0 ? 'treatment_wins' : (stats.lift_pct < 0 ? 'control_wins' : 'inconclusive');
    if (verdict === 'treatment_wins' && hasCounterfactual && !seasonality.shifted) {
      attributionClaim = 'causal';
    } else if (verdict === 'control_wins') {
      attributionClaim = 'correlation';
      caveats.push('Treatment underperformed control; not promoted as a positive causal improvement.');
    } else {
      attributionClaim = 'correlation';
    }
  }

  const evaluation = {
    evaluated_at: now,
    duration_days: Number(durationDays),
    total_sample: totalSample,
    sample_sufficient: sampleSufficient,
    duration_sufficient: durationSufficient,
    significant,
    stats,
    seasonality,
    verdict,
    attribution_claim: attributionClaim,
    caveats,
  };

  exp.evaluations.push(evaluation);
  if (typeof onEvent === 'function') {
    onEvent({ event: 'experiment.evaluated', experiment_id: exp.id, verdict, attribution_claim: attributionClaim, at: now });
  }

  let recordedLink = null;
  if (conclude) {
    exp.status = sampleSufficient && durationSufficient ? 'concluded' : 'stopped_early';
    exp.concluded_at = now;
    exp.verdict = verdict;
    if (typeof onEvent === 'function') {
      onEvent({ event: 'experiment.concluded', experiment_id: exp.id, status: exp.status, verdict, attribution_claim: attributionClaim, at: now });
    }
    if (analyticsDir && (attributionClaim === 'causal' || attributionClaim === 'correlation')) {
      const startAt = exp.started_at ?? exp.created_at;
      const value = derived(stats.lift_pct, exp.source, `${exp.success_metric} lift (${stats.control_rate} -> ${stats.treatment_rate}, p=${stats.p_value})`);
      recordedLink = createLink({
        activity: { kind: 'experiment', label: exp.id, at: startAt },
        outcome: {
          source: exp.source,
          metric: exp.success_metric,
          value,
          window: { from: startAt, to: now },
        },
        claim: attributionClaim,
        basis: attributionClaim === 'correlation' ? `Observed ${stats.lift_pct}% shift in ${exp.success_metric} during ${exp.id}` : null,
        experiment: attributionClaim === 'causal'
          ? { method: exp.method, control: exp.counterfactual, p_value: stats.p_value, sample_size: totalSample }
          : null,
        evidence: attributionClaim === 'causal'
          ? [`Experiment ${exp.id}: z=${stats.z}, p=${stats.p_value}, n=${totalSample} (${exp.control_group} vs treatment)`]
          : [],
        caveats: attributionClaim === 'correlation' ? (caveats.length > 0 ? caveats : ['Seasonal or observational confounders not fully ruled out']) : caveats,
        recordedAt: now,
      });
      appendLine(ledgerPaths(analyticsDir).links, recordedLink);
    }
  }

  saveExperiments(projectRoot, registry);
  return { experiment: exp, evaluation, recordedLink };
}

/**
 * Bounded exploration/exploitation portfolio reallocation.
 *
 * Shifts capacity toward high-performing channels/content formats while:
 *   1. Protecting a 15-25% exploration reserve (clamped strictly).
 *   2. Respecting governance permission boundaries (never allocating to
 *      `denied` or `approval`-blocked or paused routines/channels).
 *   3. Respecting customer override locks and cost ceilings (`costCapPence`).
 *   4. Returning a plain-English summary for the customer weekly digest.
 */
export function rebalancePortfolioAllocation({
  candidates = [],
  explorationBudget = DEFAULT_EXPLORATION_BUDGET,
  permissions = {},
  paused = false,
  costCapPence = null,
  customerOverrides = {},
  now = new Date().toISOString(),
  onEvent = null,
} = {}) {
  if (paused) {
    return {
      rebalanced: false,
      reason: 'Global governance pause is active; allocation unchanged.',
      allocations: [],
      digest_summary: 'Portfolio allocation was held steady because automation is currently paused.',
    };
  }

  const exploreReserve = Math.max(MIN_EXPLORATION_BUDGET, Math.min(MAX_EXPLORATION_BUDGET, Number(explorationBudget) || DEFAULT_EXPLORATION_BUDGET));
  const blocked = [];
  const eligible = [];

  for (const item of candidates) {
    const id = String(item?.id ?? '').trim();
    if (!id) continue;
    const perm = String(permissions[id] ?? item.permission ?? 'allowed').toLowerCase();
    if (perm === 'denied' || perm === 'approval' || perm === 'blocked') {
      blocked.push({ id, reason: `governance permission is "${perm}"` });
      continue;
    }
    eligible.push({
      id,
      label: item.label ?? id,
      current_share: Number(item.current_share ?? 0),
      performance_score: Math.max(0, Number(item.performance_score ?? 0)),
      unit_cost_pence: Math.max(0, Number(item.unit_cost_pence ?? 0)),
      exploratory: Boolean(item.exploratory),
    });
  }

  if (eligible.length === 0) {
    return {
      rebalanced: false,
      reason: 'No eligible channels or formats passed governance permission checks.',
      allocations: [],
      blocked,
      digest_summary: 'No routine capacity shifts were applied because all candidate channels require approval or are denied.',
    };
  }

  // Respect locked customer overrides first.
  const lockedMap = new Map();
  let lockedTotal = 0;
  for (const item of eligible) {
    const lock = customerOverrides?.[item.id];
    if (typeof lock === 'number' && Number.isFinite(lock) && lock >= 0 && lock <= 1) {
      const clamped = Math.min(lock, Math.max(0, 1 - lockedTotal));
      lockedMap.set(item.id, clamped);
      lockedTotal += clamped;
    }
  }

  const remaining = Math.max(0, 1 - lockedTotal);
  const unlocked = eligible.filter((e) => !lockedMap.has(e.id));
  const exploreItems = unlocked.filter((e) => e.exploratory);
  const exploitItems = unlocked.filter((e) => !e.exploratory);

  const actualExplore = exploreItems.length > 0 ? Math.min(remaining, exploreReserve) : 0;
  const actualExploit = Math.max(0, remaining - actualExplore);

  const exploitSum = exploitItems.reduce((sum, e) => sum + Math.max(0.01, e.performance_score), 0);

  let allocations = eligible.map((item) => {
    let targetShare;
    let locked = false;
    if (lockedMap.has(item.id)) {
      targetShare = lockedMap.get(item.id);
      locked = true;
    } else if (item.exploratory) {
      targetShare = exploreItems.length > 0 ? actualExplore / exploreItems.length : 0;
    } else {
      targetShare = exploitItems.length > 0
        ? actualExploit * (Math.max(0.01, item.performance_score) / exploitSum)
        : 0;
    }
    return {
      id: item.id,
      label: item.label,
      previous_share: Number(item.current_share.toFixed(4)),
      target_share: Number(targetShare.toFixed(4)),
      delta_share: Number((targetShare - item.current_share).toFixed(4)),
      exploratory: item.exploratory,
      locked,
      unit_cost_pence: item.unit_cost_pence,
    };
  });

  // Enforce cost ceiling cleanly: scale unlocked EXPLOIT shares first to protect the exploration reserve;
  // only scale exploration shares if locked + exploration cost alone exceeds the configured cap.
  let estimatedCostPence = allocations.reduce((sum, a) => sum + Math.round(a.target_share * a.unit_cost_pence), 0);
  let costCapped = false;
  let explorationReducedByCap = false;
  if (typeof costCapPence === 'number' && Number.isFinite(costCapPence) && costCapPence >= 0 && estimatedCostPence > costCapPence) {
    const lockedCost = allocations.filter((a) => a.locked).reduce((sum, a) => sum + Math.round(a.target_share * a.unit_cost_pence), 0);
    const exploreCost = allocations.filter((a) => !a.locked && a.exploratory).reduce((sum, a) => sum + Math.round(a.target_share * a.unit_cost_pence), 0);
    const exploitCost = allocations.filter((a) => !a.locked && !a.exploratory).reduce((sum, a) => sum + Math.round(a.target_share * a.unit_cost_pence), 0);
    const remainingAfterLocked = Math.max(0, costCapPence - lockedCost);

    if (remainingAfterLocked >= exploreCost && exploitCost > 0) {
      const exploitBudget = remainingAfterLocked - exploreCost;
      const exploitScale = exploitBudget / exploitCost;
      allocations = allocations.map((a) => (a.locked || a.exploratory ? a : {
        ...a,
        target_share: Number((a.target_share * exploitScale).toFixed(4)),
        delta_share: Number(((a.target_share * exploitScale) - a.previous_share).toFixed(4)),
      }));
    } else {
      // Cap is below locked + exploration cost: zero exploit first, then scale exploration into remaining budget.
      const exploreScale = exploreCost > 0 ? remainingAfterLocked / exploreCost : 0;
      allocations = allocations.map((a) => {
        if (a.locked) return a;
        const nextShare = a.exploratory ? Number((a.target_share * exploreScale).toFixed(4)) : 0;
        return {
          ...a,
          target_share: nextShare,
          delta_share: Number((nextShare - a.previous_share).toFixed(4)),
        };
      });
      explorationReducedByCap = true;
    }
    estimatedCostPence = allocations.reduce((sum, a) => sum + Math.round(a.target_share * a.unit_cost_pence), 0);
    costCapped = true;
  }

  const topWinner = [...allocations].filter((a) => !a.exploratory).sort((a, b) => b.target_share - a.target_share)[0];
  const explorePct = Math.round(allocations.filter((a) => a.exploratory).reduce((s, a) => s + a.target_share, 0) * 100);
  const exploreNote = explorationReducedByCap
    ? `trimmed exploration to ${explorePct}% to stay within your configured cost ceiling`
    : `protecting ${explorePct}% for exploration${costCapped ? ' within your configured cost ceiling' : ''}`;
  const digestSummary = topWinner
    ? `Shifted routine focus toward ${topWinner.label} (${Math.round(topWinner.target_share * 100)}% of capacity) while ${exploreNote}.`
    : `Maintained ${explorePct}% exploration allocation across eligible channels.`;

  if (typeof onEvent === 'function') {
    onEvent({
      event: 'optimise.allocation_rebalanced',
      exploration_budget: exploreReserve,
      cost_capped: costCapped,
      blocked_count: blocked.length,
      at: now,
    });
  }

  return {
    rebalanced: true,
    exploration_budget: exploreReserve,
    cost_capped: costCapped,
    estimated_cost_pence: estimatedCostPence,
    allocations,
    blocked,
    digest_summary: digestSummary,
  };
}
