/**
 * The measurement layer.
 *
 * **Three questions, one set of records.** How many tokens did the run
 * cost, what did it cost in money, and what did the marketing work
 * actually produce. The kit used to answer none of them, and the gap was
 * the whole of the problem: a customer could not see the bill, and a
 * founder could not see whether the work was working.
 *
 * The layer is built around one rule that everything else follows from:
 *
 *   **a number is never just a number.**
 *
 * Every figure is a measurement with a source, an origin and a reason.
 * A figure nobody could measure is a gap with a reason, not a zero and
 * not an estimate. The subscription bill and the model's bill are
 * separate meters and a function refuses to add them. A causal claim
 * about a marketing result is refused unless it carries an experiment
 * with a counterfactual.
 *
 * Nothing here reaches the network at import time, nothing here needs a
 * credential to be imported, and nothing here needs a model. The cost of
 * measuring is a file append and some arithmetic, because a measurement
 * layer that cost a meaningful share of the run it measures would be
 * measuring the wrong thing.
 */

export {
  CHARS_PER_TOKEN,
  TOKEN_ESTIMATE_BASIS,
  estimateTokens,
} from './context.mjs';
export {
  CONTEXT_PARTS,
  contextProfile,
} from './context.mjs';
export {
  DEFAULT_ANALYTICS_DIR,
  defaultConfig,
  normaliseConfig,
  readAnalyticsConfig,
} from './config.mjs';
export {
  capabilityOf,
  harnessCapabilities,
  usageFromClaudeResult,
  usageFromResponse,
  usageFromSession,
} from './harnesses.mjs';
export {
  appendLine,
  appendRun,
  hasRun,
  ledgerPaths,
  readJson,
  readLines,
  readRuns,
  runsFileFor,
  writeJson,
} from './ledger.mjs';
export {
  derived,
  gap,
  gapsIn,
  isGap,
  measured,
  measurement,
  recordId,
  sum,
  valueOf,
} from './measure.mjs';
export {
  RUN_KINDS,
  RUN_SCHEMA,
  RUN_STATUSES,
  createRunRecord,
  isRunRecord,
  tokensOf,
  validateRunRecord,
} from './record.mjs';
export {
  BUILTIN_PRICES,
  METERS,
  PRICE_TABLE_AS_OF,
  PRICE_TABLE_VERSION,
  isLocalHarness,
  metersForRecords,
  metersForRun,
  priceFor,
  subscriptionMeter,
  sumMeters,
  usageMeter,
} from './pricing.mjs';
export {
  BUDGET_STATES,
  DEFAULT_WARN_AT,
  evaluateBudget,
  evaluateBudgets,
  forecast,
} from './budget.mjs';
export {
  bandFor,
  costPerTask,
  rankConsumers,
  totalsOf,
} from './ranking.mjs';
export {
  BASELINE_SCHEMA,
  captureBaseline,
  compareBaseline,
  latestBaseline,
  readBaselines,
  writeBaseline,
} from './baseline.mjs';
export {
  buildReport,
  printMeasurement,
  renderReportMarkdown,
} from './report.mjs';
export {
  ASSET_KINDS,
  ASSET_SCHEMA,
  CAUSAL_METHODS,
  CHANNEL_ATTRIBUTION_WINDOWS,
  CHANNELS,
  CLAIM_TYPES,
  LINK_SCHEMA,
  MEASUREMENT_WINDOWS,
  OUTCOME_SOURCES,
  assetIdFor,
  createAsset,
  createLink,
  ingestCommercialOutcomes,
  linkIdFor,
  readAssets,
  registerAsset,
  validateAsset,
  windowForChannel,
  windowsFor,
  describeLink,
  recommend,
  splitLinks,
  strengthOf,
  validateLink,
} from './attribution.mjs';
export {
  createAdsConnector,
  createAiVisibilityConnector,
  createConnectors,
  createCrmWebhookConnector,
  createGa4Connector,
  createGscConnector,
  createPostHogConnector,
  createStripeRevenueConnector,
  ingestCrmWebhookEvent,
  projectAnswers,
  readAll,
  resolveSourcePaths,
} from './sources/index.mjs';
export {
  DEFAULT_DASHBOARD_NAME,
  awarenessDashboard,
  awarenessTiles,
  dashboardForProject,
  dataVisualization,
  escapeSql,
  testExclusion,
} from './sources/posthog-dashboard.mjs';
export { createAwarenessDashboard } from './sources/posthog-create.mjs';
export {
  BASELINE_KINDS,
  COHORTS,
  EVENTS as OBJECTIVES_EVENTS,
  GUARANTEE_DAYS,
  METRICS as OBJECTIVE_METRICS,
  MIN_BASELINE_DAYS,
  OBJECTIVES_FILE,
  OBJECTIVES_SCHEMA,
  PAID_MODULES,
  PRIMARY_METRIC,
  REVENUE_STAGES,
  SERVICE_TIERS,
  TERMS_VERSION,
  acknowledge,
  agreementHashFor,
  amendAgreement,
  assessReadiness,
  captureModuleBaseline,
  contextFromOnboarding,
  createDraft,
  effectiveTerms,
  emitEvent,
  guaranteeRoute,
  proposeTarget,
  proposeTargets,
  readAgreement,
  validateAgreement,
  verifyAgreement,
  writeAgreement,
} from './objectives.mjs';
export {
  DAY_90_WINDOW,
  MANAGED_BREACH_PENCE,
  MANAGED_WARNING_PENCE,
  MIN_ELIGIBLE_DAYS,
  NORTH_STAR_COHORTS,
  NORTH_STAR_DEFINITION,
  NORTH_STAR_OFFERINGS,
  NORTH_STAR_SCHEMA,
  PRIMARY_MODULE_THRESHOLD,
  computeNorthStar,
  evaluateCustomerRecord,
  evaluateModuleOutcome,
  northStarTrend,
  readNorthStarSnapshots,
  recordNorthStarSnapshot,
  renderNorthStarMarkdown,
} from './north-star.mjs';
export {
  DEFAULT_EXPLORATION_BUDGET,
  EXPERIMENT_SCHEMA,
  EXPERIMENT_STATUSES,
  MAX_EXPLORATION_BUDGET,
  MIN_EXPLORATION_BUDGET,
  createExperiment,
  detectSeasonalityShift,
  evaluateExperiment,
  loadExperiments,
  rebalancePortfolioAllocation,
  startExperiment,
  twoProportionZTest,
} from './experiments.mjs';
export {
  APPROVAL_SLA_HOURS,
  DEFAULT_ACTION_MINUTES,
  INVOLVEMENT_SCHEMA,
  WEEKLY_TARGET_MINUTES,
  computeCustomerInvolvement,
  summarisePortfolioInvolvement,
} from './involvement.mjs';

export {
  ALLOWED_LIFT_BANDS,
  ALLOWED_MODULES,
  ALLOWED_SAMPLE_SUFFICIENCY,
  ALLOWED_SEGMENT_BUCKETS,
  ALLOWED_TACTIC_CATEGORIES,
  ALLOWED_TUPLE_FIELDS,
  ALLOWED_WINDOWS,
  COLLECTIVE_PRIORS_SCHEMA,
  COLLECTIVE_TUPLE_SCHEMA,
  EXCLUDED_DATA_CATEGORIES,
  MAX_PRIOR_WEIGHT,
  MAX_SINGLE_TENANT_SHARE,
  MAX_TOP_TWO_SHARE,
  MIN_K_ANONYMITY,
  aggregateCollectivePriors,
  applyCollectivePrior,
  extractCollectiveTuple,
  quantiseLiftBand,
  validateCollectiveTuple,
} from './collective-intelligence.mjs';
