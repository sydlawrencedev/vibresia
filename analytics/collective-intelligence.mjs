/**
 * Opt-In Anonymised Collective Intelligence Aggregation Pipeline (#386 — Decision 6 P2).
 *
 * Strictly enforces:
 *   - Disabled by default (`collective_intelligence: false`); fails closed on missing/withdrawn consent.
 *   - Closed, zero-raw-data extraction schema: ONLY coarse categorical/banded tuples leave a tenant
 *     (never URLs, domains, keywords, copy, prose, customer IDs, absolute revenue, or PII).
 *   - Mathematical reidentification safeguards:
 *       * Minimum cohort size k >= 10 distinct opted-in tenants (cannot be weakened below 10).
 *       * Single-tenant dominance cap (<= 25% of cell weight) & top-2 dominance cap (<= 45%).
 *       * Cohort size banding ('10-19', '20-49', '50+') + 5%-quantised lift shares to resist differencing attacks.
 *   - Weak-prior distribution (`maxPriorWeight <= 0.15`) overridden by customer's own local observations;
 *     non-opted-in private learning runs with zero degradation.
 */

import { createHash, randomBytes } from 'node:crypto';
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

/**
 * Self-contained fail-closed check for `collective_intelligence` consent so
 * `analytics/collective-intelligence.mjs` runs cleanly in standalone playbook
 * installs without importing `../scripts/consent.mjs`.
 */
function hasCollectiveConsent(consentOrRoot) {
  if (!consentOrRoot) return false;
  if (typeof consentOrRoot === 'object') {
    return consentOrRoot?.purposes?.collective_intelligence?.granted === true;
  }
  if (typeof consentOrRoot === 'string') {
    const file = join(consentOrRoot, 'governance', 'consent.json');
    if (!existsSync(file)) return false;
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      return parsed?.purposes?.collective_intelligence?.granted === true;
    } catch {
      return false;
    }
  }
  return false;
}

const SECRET_OR_PII_RE = /(?:https?:\/\/|@|\b[a-z0-9-]+\.(?:com|co\.uk|io|app|ai|dev|org|net)\b|\b(?:tenant|cust|acct)_[a-z0-9_-]+\b|\beyJ[A-Za-z0-9_-]{5,}\.|\b(?:sk|rk|ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{10,}\b|\bAKIA[0-9A-Z]{16}\b|\bBearer\s+[A-Za-z0-9._~+/=-]{12,}|\+\d{1,3}[\s.-]?\d{7,})/i;

export const COLLECTIVE_TUPLE_SCHEMA = 'luros.collective.tuple/1';
export const COLLECTIVE_PRIORS_SCHEMA = 'luros.collective.priors/1';

export const MIN_K_ANONYMITY = 10;
export const MAX_SINGLE_TENANT_SHARE = 0.25;
export const MAX_TOP_TWO_SHARE = 0.45;
export const MAX_PRIOR_WEIGHT = 0.15;

export const ALLOWED_SEGMENT_BUCKETS = Object.freeze([
  'b2b_saas',
  'dev_tool',
  'digital_product',
  'agency',
  'small_business',
]);

export const ALLOWED_MODULES = Object.freeze([
  'search',
  'answers',
  'conversion',
  'lifecycle',
  'acquisition',
  'brand',
]);

export const ALLOWED_TACTIC_CATEGORIES = Object.freeze([
  'keyword_harvest',
  'technical_seo',
  'internal_linking',
  'schema_and_llms',
  'comparison_content',
  'cro_copy_test',
  'error_recovery',
  'lifecycle_onboarding',
  'paid_creative_test',
]);

export const ALLOWED_WINDOWS = Object.freeze([7, 14, 28, 30, 60, 90]);

export const ALLOWED_LIFT_BANDS = Object.freeze([
  'negative_large',
  'negative_small',
  'neutral',
  'positive_small',
  'positive_medium',
  'positive_large',
]);

export const ALLOWED_SAMPLE_SUFFICIENCY = Object.freeze(['moderate', 'sufficient']);

export const ALLOWED_TUPLE_FIELDS = Object.freeze([
  'schema',
  'segment_bucket',
  'module',
  'tactic_category',
  'window_days',
  'relative_lift_band',
  'sample_sufficiency',
  'observation_weight',
]);

export const EXCLUDED_DATA_CATEGORIES = Object.freeze([
  'URLs, landing paths, and domains',
  'Keywords, search queries, and prompts',
  'Copy, blog posts, emails, and free-text prose',
  'Customer names, tenant IDs, and personal data (PII)',
  'Absolute revenue, traffic counts, and ad spend',
  'API keys, OAuth tokens, and credentials',
]);

const ALLOWED_FIELD_SET = new Set(ALLOWED_TUPLE_FIELDS);
const ALLOWED_OBSERVATION_FIELD_SET = new Set([...ALLOWED_TUPLE_FIELDS, 'relative_lift_pct']);
const LIFT_BAND_SCORE = Object.freeze({
  negative_large: -1.0,
  negative_small: -0.4,
  neutral: 0.0,
  positive_small: 0.4,
  positive_medium: 0.75,
  positive_large: 1.0,
});

/** Quantise a raw relative lift percentage into a coarse non-identifying band. */
export function quantiseLiftBand(relativeLiftPct) {
  const n = Number(relativeLiftPct);
  if (!Number.isFinite(n)) return null;
  if (n <= -15) return 'negative_large';
  if (n <= -3) return 'negative_small';
  if (n < 3) return 'neutral';
  if (n < 15) return 'positive_small';
  if (n < 35) return 'positive_medium';
  return 'positive_large';
}

/**
 * Strictly validate a collective-intelligence tuple against the closed
 * zero-raw-data schema. Rejects ANY unknown field, URL, domain, email,
 * prose string, PII, or secret.
 */
export function validateCollectiveTuple(tuple) {
  const errors = [];
  if (!tuple || typeof tuple !== 'object' || Array.isArray(tuple)) {
    return { valid: false, errors: ['tuple must be a plain object'] };
  }

  for (const key of Object.keys(tuple)) {
    if (!ALLOWED_FIELD_SET.has(key)) {
      errors.push(`unexpected field "${key}" is prohibited by zero-raw-data collective schema`);
    }
  }

  if (tuple.schema !== undefined && tuple.schema !== COLLECTIVE_TUPLE_SCHEMA) {
    errors.push(`invalid schema "${String(tuple.schema)}"`);
  }
  if (!ALLOWED_SEGMENT_BUCKETS.includes(tuple.segment_bucket)) {
    errors.push(`invalid segment_bucket "${String(tuple.segment_bucket ?? '')}"`);
  }
  if (!ALLOWED_MODULES.includes(tuple.module)) {
    errors.push(`invalid module "${String(tuple.module ?? '')}"`);
  }
  if (!ALLOWED_TACTIC_CATEGORIES.includes(tuple.tactic_category)) {
    errors.push(`invalid tactic_category "${String(tuple.tactic_category ?? '')}"`);
  }
  if (!ALLOWED_WINDOWS.includes(tuple.window_days)) {
    errors.push(`invalid window_days "${String(tuple.window_days ?? '')}"`);
  }
  if (!ALLOWED_LIFT_BANDS.includes(tuple.relative_lift_band)) {
    errors.push(`invalid relative_lift_band "${String(tuple.relative_lift_band ?? '')}"`);
  }
  if (!ALLOWED_SAMPLE_SUFFICIENCY.includes(tuple.sample_sufficiency)) {
    errors.push(`invalid sample_sufficiency "${String(tuple.sample_sufficiency ?? '')}"`);
  }
  const weight = tuple.observation_weight ?? 1;
  if (!Number.isInteger(weight) || weight < 1 || weight > 10) {
    errors.push('observation_weight must be an integer between 1 and 10');
  }

  // Belt-and-braces scan for any embedded PII, secrets, URLs, domains, or tenant IDs.
  for (const val of Object.values(tuple)) {
    if (typeof val === 'string' && SECRET_OR_PII_RE.test(val)) {
      errors.push('URL, domain, email, PII, secret, or tenant identifier detected in collective tuple');
    }
  }

  return { valid: errors.length === 0, errors };
}

/**
 * Extract a strictly schema-bound, non-identifying collective tuple for a single
 * tenant ONLY if `collective_intelligence` consent is explicitly active.
 * Fails closed when consent is false, missing, or withdrawn.
 */
export function extractCollectiveTuple({
  consentOrRoot,
  observation,
  now = new Date().toISOString(),
  onEvent = null,
} = {}) {
  if (!consentOrRoot || !hasCollectiveConsent(consentOrRoot)) {
    if (typeof onEvent === 'function') {
      onEvent({ event: 'collective.consent_excluded_count', excluded: 1, reason: 'consent_not_granted', at: now });
    }
    return { extracted: false, reason: 'collective_intelligence consent is not granted', tuple: null };
  }

  if (!observation || typeof observation !== 'object' || Array.isArray(observation)) {
    return { extracted: false, reason: 'observation object is required', tuple: null };
  }

  // Strictly refuse any smuggled raw keys (URLs, domains, keywords, customer IDs, prose, PII) BEFORE building the tuple.
  for (const key of Object.keys(observation)) {
    if (!ALLOWED_OBSERVATION_FIELD_SET.has(key)) {
      return {
        extracted: false,
        reason: `unexpected field "${key}" is prohibited by zero-raw-data collective schema`,
        tuple: null,
        errors: [`unexpected field "${key}" is prohibited by zero-raw-data collective schema`],
      };
    }
  }

  // Refuse out-of-range or non-integer weights rather than silently clamping illegal inputs.
  if (observation.observation_weight !== undefined) {
    if (!Number.isInteger(observation.observation_weight) || observation.observation_weight < 1 || observation.observation_weight > 10) {
      return {
        extracted: false,
        reason: 'observation_weight must be an integer between 1 and 10',
        tuple: null,
        errors: ['observation_weight must be an integer between 1 and 10'],
      };
    }
  }

  const liftBand = observation.relative_lift_band ?? quantiseLiftBand(observation.relative_lift_pct);
  const weight = observation.observation_weight ?? 1;

  const tuple = {
    schema: COLLECTIVE_TUPLE_SCHEMA,
    segment_bucket: observation.segment_bucket,
    module: observation.module,
    tactic_category: observation.tactic_category,
    window_days: observation.window_days,
    relative_lift_band: liftBand,
    sample_sufficiency: observation.sample_sufficiency,
    observation_weight: weight,
  };

  const check = validateCollectiveTuple(tuple);
  if (!check.valid) {
    return { extracted: false, reason: check.errors.join('; '), tuple: null, errors: check.errors };
  }

  if (typeof onEvent === 'function') {
    onEvent({
      event: 'collective.extraction_run',
      segment_bucket: tuple.segment_bucket,
      module: tuple.module,
      tactic_category: tuple.tactic_category,
      at: now,
    });
  }

  return { extracted: true, reason: null, tuple };
}

function cohortSizeBand(distinctCount) {
  if (distinctCount >= 50) return '50+';
  if (distinctCount >= 20) return '20-49';
  return '10-19';
}

function roundToNearestTenPct(ratio) {
  return Math.round((ratio * 100) / 10) * 10;
}

/** Quantise mean score coarsely to nearest 0.25 band so single-tenant lift cannot be inverted. */
function quantisePriorScore(meanScore) {
  const clamped = Math.max(-1, Math.min(1, meanScore));
  return Number((Math.round(clamped * 4) / 4).toFixed(2));
}

function summariseCellEntries(entries) {
  const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);
  const meanScore = totalWeight > 0
    ? entries.reduce((sum, e) => sum + e.weightedScore, 0) / totalWeight
    : 0;
  const positiveShare = totalWeight > 0
    ? entries.reduce((sum, e) => sum + e.positiveWeight, 0) / totalWeight
    : 0;
  const priorScore = quantisePriorScore(meanScore);
  const positiveShareBand = roundToNearestTenPct(positiveShare);
  const priorDirection = priorScore >= 0.25 ? 'positive' : (priorScore <= -0.25 ? 'negative' : 'mixed');
  return { totalWeight, priorScore, positiveShareBand, priorDirection };
}

/**
 * Aggregate strictly validated collective tuples across opted-in tenants while
 * enforcing k-anonymity (k >= 10 distinct tenants), single-tenant dominance caps
 * (<= 25%), top-2 dominance caps (<= 45%), and withdrawal exclusion.
 *
 * Ephemeral contributor hashes are salted per run and NEVER emitted in output.
 */
export function aggregateCollectivePriors({
  contributions = [],
  consentCheck = null,
  minK = MIN_K_ANONYMITY,
  maxSingleTenantShare = MAX_SINGLE_TENANT_SHARE,
  maxTopTwoShare = MAX_TOP_TWO_SHARE,
  version = '1.0.0',
  now = new Date().toISOString(),
  onEvent = null,
} = {}) {
  // Enforce hard mathematical floor: callers can tighten safeguards, never weaken them.
  const effectiveMinK = Math.max(MIN_K_ANONYMITY, Number.isInteger(minK) ? minK : MIN_K_ANONYMITY);
  const effectiveMaxSingle = Math.min(MAX_SINGLE_TENANT_SHARE, Number(maxSingleTenantShare) > 0 ? Number(maxSingleTenantShare) : MAX_SINGLE_TENANT_SHARE);
  const effectiveMaxTopTwo = Math.min(MAX_TOP_TWO_SHARE, Number(maxTopTwoShare) > 0 ? Number(maxTopTwoShare) : MAX_TOP_TWO_SHARE);

  const cycleSalt = randomBytes(16).toString('hex');
  const cells = new Map();
  let consentExcluded = 0;
  let schemaRejected = 0;

  for (const item of contributions) {
    if (!item || typeof item !== 'object') {
      schemaRejected += 1;
      continue;
    }
    const tenantId = typeof item.tenant_id === 'string' && item.tenant_id.trim() ? item.tenant_id.trim() : null;
    if (!tenantId) {
      schemaRejected += 1;
      continue;
    }

    // Live consent check — NEVER trust a self-asserted boolean flag; require explicit
    // live consentCheck callback or verified consent record with collective_intelligence granted.
    const consented = typeof consentCheck === 'function'
      ? Boolean(consentCheck(tenantId))
      : hasCollectiveConsent(item.consent);

    if (!consented) {
      consentExcluded += 1;
      continue;
    }

    const check = validateCollectiveTuple(item.tuple);
    if (!check.valid) {
      schemaRejected += 1;
      continue;
    }

    const t = item.tuple;
    const cellKey = `${t.segment_bucket}|${t.module}|${t.tactic_category}|${t.window_days}`;
    if (!cells.has(cellKey)) {
      cells.set(cellKey, {
        segment_bucket: t.segment_bucket,
        module: t.module,
        tactic_category: t.tactic_category,
        window_days: t.window_days,
        byContributor: new Map(),
      });
    }

    // Ephemeral one-way contributor key for this cycle only (never persisted).
    const ephemeralId = createHash('sha256').update(`${cycleSalt}:${tenantId}`).digest('hex');
    const cell = cells.get(cellKey);
    const weight = t.observation_weight ?? 1;
    const score = LIFT_BAND_SCORE[t.relative_lift_band] ?? 0;
    const isPositive = score > 0;

    // One tenant contributes at most one capped entry per cell (latest/averaged weight capped at 10).
    const prev = cell.byContributor.get(ephemeralId);
    if (!prev) {
      cell.byContributor.set(ephemeralId, { weight, weightedScore: score * weight, positiveWeight: isPositive ? weight : 0 });
    } else {
      const nextWeight = Math.min(10, prev.weight + weight);
      const scale = nextWeight / (prev.weight + weight);
      cell.byContributor.set(ephemeralId, {
        weight: nextWeight,
        weightedScore: (prev.weightedScore + score * weight) * scale,
        positiveWeight: (prev.positiveWeight + (isPositive ? weight : 0)) * scale,
      });
    }
  }

  if (typeof onEvent === 'function' && consentExcluded > 0) {
    onEvent({ event: 'collective.consent_excluded_count', excluded: consentExcluded, at: now });
  }

  const publishedPriors = [];
  const suppressedReasons = { k_anonymity: 0, dominance_cap: 0, leave_one_out_sensitivity: 0 };

  for (const cell of cells.values()) {
    const entries = [...cell.byContributor.values()];
    const distinctCount = entries.length;
    const totalWeight = entries.reduce((sum, e) => sum + e.weight, 0);

    if (distinctCount < effectiveMinK) {
      suppressedReasons.k_anonymity += 1;
      if (typeof onEvent === 'function') {
        onEvent({
          event: 'collective.cohort_suppressed_k_anon',
          reason: 'k_anonymity',
          at: now,
        });
      }
      continue;
    }

    const sortedWeights = entries.map((e) => e.weight).sort((a, b) => b - a);
    const top1Share = totalWeight > 0 ? sortedWeights[0] / totalWeight : 1;
    const top2Share = totalWeight > 0 ? (sortedWeights[0] + (sortedWeights[1] ?? 0)) / totalWeight : 1;

    if (top1Share > effectiveMaxSingle || top2Share > effectiveMaxTopTwo) {
      suppressedReasons.dominance_cap += 1;
      if (typeof onEvent === 'function') {
        onEvent({
          event: 'collective.cohort_suppressed_k_anon',
          reason: 'dominance_cap',
          at: now,
        });
      }
      continue;
    }

    const fullSummary = summariseCellEntries(entries);

    // Leave-one-out stability guard: if removing any single opted-in tenant changes
    // the published score band, positive-share band, or direction, suppress the cell
    // so withdrawal differencing cannot back-calculate that tenant's outcome.
    let singleTenantSensitive = false;
    for (let i = 0; i < entries.length; i += 1) {
      const withoutOne = entries.filter((_, idx) => idx !== i);
      const sub = summariseCellEntries(withoutOne);
      if (
        sub.priorScore !== fullSummary.priorScore
        || sub.positiveShareBand !== fullSummary.positiveShareBand
        || sub.priorDirection !== fullSummary.priorDirection
      ) {
        singleTenantSensitive = true;
        break;
      }
    }

    if (singleTenantSensitive) {
      suppressedReasons.leave_one_out_sensitivity += 1;
      if (typeof onEvent === 'function') {
        onEvent({
          event: 'collective.cohort_suppressed_k_anon',
          reason: 'leave_one_out_sensitivity',
          at: now,
        });
      }
      continue;
    }

    const priorWeight = Math.min(MAX_PRIOR_WEIGHT, distinctCount >= 50 ? 0.15 : (distinctCount >= 20 ? 0.12 : 0.08));

    publishedPriors.push({
      segment_bucket: cell.segment_bucket,
      module: cell.module,
      tactic_category: cell.tactic_category,
      window_days: cell.window_days,
      cohort_size_band: cohortSizeBand(distinctCount),
      positive_lift_share_pct_band: fullSummary.positiveShareBand,
      prior_direction: fullSummary.priorDirection,
      prior_score: fullSummary.priorScore,
      max_prior_weight: priorWeight,
    });
  }

  const suppressedTotal = suppressedReasons.k_anonymity
    + suppressedReasons.dominance_cap
    + suppressedReasons.leave_one_out_sensitivity;

  if (typeof onEvent === 'function') {
    onEvent({
      event: 'collective.priors_published',
      version,
      published_count: publishedPriors.length,
      suppressed_count: suppressedTotal,
      consent_excluded_count: consentExcluded,
      schema_rejected_count: schemaRejected,
      at: now,
    });
  }

  return {
    schema: COLLECTIVE_PRIORS_SCHEMA,
    version,
    published_at: now,
    safeguards: {
      min_k_anonymity: effectiveMinK,
      max_single_tenant_share: effectiveMaxSingle,
      max_top_two_share: effectiveMaxTopTwo,
      max_prior_weight: MAX_PRIOR_WEIGHT,
      leave_one_out_stable: true,
    },
    stats: {
      published_cells: publishedPriors.length,
      suppressed_cells: suppressedTotal,
      suppressed_reasons: suppressedReasons,
      consent_excluded: consentExcluded,
      schema_rejected: schemaRejected,
    },
    priors: publishedPriors,
  };
}

/**
 * Blend a published anonymised collective prior into a customer's local tactic
 * score as a strictly weak prior that decays toward zero as local evidence accumulates.
 *
 * Non-opted-in customers (or any customer without a matching prior) keep their
 * exact private-learning score untouched.
 */
export function applyCollectivePrior({
  localScore,
  localObservations = 0,
  prior = null,
  decayHalfLife = 3,
} = {}) {
  const local = Number.isFinite(Number(localScore)) ? Number(localScore) : 0;
  const obs = Math.max(0, Number(localObservations) || 0);

  if (!prior || typeof prior.prior_score !== 'number' || !Number.isFinite(prior.prior_score)) {
    return {
      blended_score: Number(local.toFixed(4)),
      local_score: Number(local.toFixed(4)),
      prior_applied: false,
      effective_prior_weight: 0,
    };
  }

  const maxW = Math.min(MAX_PRIOR_WEIGHT, Math.max(0, Number(prior.max_prior_weight ?? MAX_PRIOR_WEIGHT)));
  const halfLife = Math.max(1, Number(decayHalfLife) || 3);
  // Weak prior decays strictly as customer's own observed data grows; local data always dominates.
  const effectiveWeight = Number((maxW / (1 + obs / halfLife)).toFixed(4));
  const blended = ((1 - effectiveWeight) * local) + (effectiveWeight * prior.prior_score);

  return {
    blended_score: Number(blended.toFixed(4)),
    local_score: Number(local.toFixed(4)),
    prior_applied: true,
    effective_prior_weight: effectiveWeight,
    cohort_size_band: prior.cohort_size_band ?? null,
    prior_direction: prior.prior_direction ?? null,
  };
}
