/**
 * The objectives command line.
 *
 * `node scripts/analytics.mjs objectives <command>` is the whole workflow,
 * and it is the same one for self-service and managed customers and for all
 * six paid modules:
 *
 *   baseline   Read the connected sources and record a verified Day-0
 *              baseline for each module. A source that cannot be read is
 *              recorded as unavailable, with why. Nothing is made up.
 *   propose    Propose a target for each module, from its own baseline.
 *   agree      The customer acknowledges. This is what starts the clock.
 *   amend      Change something that was agreed. Needs a reason and a fresh
 *              acknowledgement, and is appended, never overwritten.
 *   reporting  Opt in to, or out of, outcome reporting (`operational_monitoring`).
 *   status     Where the agreement stands and what is missing.
 *   verify     Replay the agreement's hash chain.
 *
 * It lives in `analytics/` rather than `scripts/` so it ships with the
 * measurement layer on every install without a second list of files.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readAnalyticsConfig } from './config.mjs';
import {
  BASELINE_KINDS,
  COHORTS,
  EVENTS,
  OBJECTIVES_FILE,
  PAID_MODULES,
  REVENUE_STAGES,
  SERVICE_TIERS,
  TERMS_VERSION,
  acknowledge,
  activationChanges,
  amendAgreement,
  assessReadiness,
  captureModuleBaseline,
  contextFromOnboarding,
  createDraft,
  defaultOutcomeReporting,
  emitEvent,
  proposeTargets,
  readAgreement,
  summarise,
  verifyAgreement,
  writeAgreement,
} from './objectives.mjs';
import { createConnectors, readAll } from './sources/index.mjs';
import { valueOf } from './measure.mjs';

/** The onboarding state, relative to the project. */
const ONBOARDING_STATE = join('.luros', 'onboarding.json');

function flag(argv, name, fallback = null) {
  const index = argv.indexOf(name);
  if (index < 0) return fallback;
  const value = argv[index + 1];
  return value === undefined || value.startsWith('--') ? fallback : value;
}

function flags(argv, name) {
  const values = [];
  for (let i = 0; i < argv.length; i++) {
    if (argv[i] === name && argv[i + 1] !== undefined) values.push(argv[++i]);
  }
  return values;
}

/** `module=value` pairs. */
function pairs(argv, name) {
  const out = {};
  for (const text of flags(argv, name)) {
    const at = text.indexOf('=');
    if (at > 0) out[text.slice(0, at).trim()] = text.slice(at + 1).trim();
  }
  return out;
}

function listOf(text) {
  return String(text ?? '').split(',').map((entry) => entry.trim()).filter(Boolean);
}

function readOnboarding(project) {
  const file = join(project, ONBOARDING_STATE);
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

function usage(out) {
  out.write(`analytics objectives <command> [options]

  baseline    Capture a verified Day-0 baseline for each module.
  propose     Propose a target for each module, from its own baseline.
  agree       The customer acknowledges the baseline and targets (--by "Name").
  amend       Change an agreed term, with a reason and a re-acknowledgement.
  reporting   Opt in to or out of outcome reporting (on|off --by "Name").
  status      Where the agreement stands and what is missing.
  verify      Check the agreement's hash chain.

baseline options:
  --modules a,b            Modules to cover. Defaults to those chosen in onboarding.
  --revenue-stage <${REVENUE_STAGES.join('|')}>
  --business-model <text>  --audience <text>  --goal <text>
  --service-tier <${SERVICE_TIERS.join('|')}>
  --cohort <${COHORTS.join('|')}>   Defaults to ga.
  --installed-at <date>    The original install date of an upgraded install.
  --manual module=value    A figure verified by hand, where no connector reads it.
        with --from <date> --to <date> --verified-by <name> --evidence <text>
  --manual-file <file>     The same, as JSON: {"ads": {"value": 12, "from": "...", "to": "...", "verified_by": "...", "evidence": "..."}}
  --initial-rule <text>    The rule agreed for a site with under 28 days of history.
  --baseline-kind <${BASELINE_KINDS.join('|')}>
`);
}

/**
 * Reads the sources, or takes the snapshots a caller supplies.
 */
async function snapshotsFor(options, deps) {
  if (Array.isArray(deps.snapshots)) return deps.snapshots;
  const { config } = readAnalyticsConfig(options.project, { dir: options.dir });
  const connectors = createConnectors({
    projectRoot: options.project, config, fetchImpl: deps.fetchImpl ?? globalThis.fetch,
  });
  return readAll(connectors);
}

/** The manual figures, from flags and from a file. */
function manualFigures(argv, project) {
  const figures = {};
  const file = flag(argv, '--manual-file');
  if (file !== null) {
    const parsed = JSON.parse(readFileSync(resolve(project, file), 'utf8'));
    for (const [module, figure] of Object.entries(parsed)) figures[module] = figure;
  }
  for (const [module, value] of Object.entries(pairs(argv, '--manual'))) {
    figures[module] = {
      value: Number(value),
      from: flag(argv, '--from'),
      to: flag(argv, '--to'),
      verified_by: flag(argv, '--verified-by'),
      evidence: flag(argv, '--evidence'),
    };
  }
  return figures;
}

async function runBaseline(argv, options, io, deps) {
  const existing = readAgreement(options.dir);
  if (existing?.status === 'agreed') {
    io.err.write('objectives: the agreement has been acknowledged, so its baseline is not rewritten. A module that was waiting for data joins with `amend --activate <module>`.\n');
    return 1;
  }
  const onboarding = contextFromOnboarding(readOnboarding(options.project));
  const context = {
    ...onboarding.context,
    ...(existing?.context ?? {}),
  };
  const overrides = {
    revenue_stage: flag(argv, '--revenue-stage'),
    business_model: flag(argv, '--business-model'),
    target_audience: flag(argv, '--audience'),
    primary_commercial_goal: flag(argv, '--goal'),
    service_tier: flag(argv, '--service-tier'),
    cohort: flag(argv, '--cohort'),
    installed_at: flag(argv, '--installed-at'),
  };
  for (const [key, value] of Object.entries(overrides)) if (value !== null) context[key] = value;
  context.cohort ??= 'ga';

  const missing = ['revenue_stage', 'business_model', 'target_audience', 'primary_commercial_goal', 'service_tier']
    .filter((key) => typeof context[key] !== 'string' || context[key].trim() === '');
  if (missing.length > 0) {
    io.err.write(`objectives: these answers are needed before a baseline can be recorded: ${missing.join(', ')}. Give them as flags (for example --revenue-stage) or answer them in onboarding.\n`);
    return 2;
  }
  const bad = [
    ['revenue_stage', REVENUE_STAGES], ['service_tier', SERVICE_TIERS], ['cohort', COHORTS],
  ].filter(([key, allowed]) => !allowed.includes(context[key]));
  if (bad.length > 0) {
    io.err.write(`objectives: ${bad.map(([key, allowed]) => `${key} must be one of ${allowed.join(', ')}`).join('; ')}\n`);
    return 2;
  }

  const requested = listOf(flag(argv, '--modules')).length > 0 ? listOf(flag(argv, '--modules')) : onboarding.modules;
  const unknown = requested.filter((id) => !PAID_MODULES.includes(id));
  if (requested.length === 0 || unknown.length > 0) {
    io.err.write(`objectives: name the modules with --modules (${PAID_MODULES.join(', ')})${unknown.length > 0 ? `; not a paid module: ${unknown.join(', ')}` : ''}\n`);
    return 2;
  }

  const snapshots = await snapshotsFor(options, deps);
  const manual = manualFigures(argv, options.project);
  const kind = flag(argv, '--baseline-kind');
  if (kind !== null && !BASELINE_KINDS.includes(kind)) {
    io.err.write(`objectives: --baseline-kind must be one of ${BASELINE_KINDS.join(', ')}\n`);
    return 2;
  }
  const now = deps.now ?? new Date();
  const entries = requested.map((module) => captureModuleBaseline({
    module,
    snapshots,
    manual: manual[module] ?? null,
    cohort: context.cohort,
    installedAt: context.installed_at ?? null,
    initialRule: flag(argv, '--initial-rule'),
    baselineKind: kind,
    now,
  }));
  const draft = createDraft({
    context,
    modules: entries,
    outcomeReporting: existing?.outcome_reporting ?? null,
    now,
  });
  if (existing !== null) draft.agreement_id = existing.agreement_id;
  writeAgreement(options.dir, draft);

  for (const entry of entries) {
    const base = {
      agreement_id: draft.agreement_id,
      module: entry.module,
      metric_key: entry.primary_metric_key,
    };
    if (entry.status === 'awaiting_data') {
      emitEvent(options.dir, EVENTS.DATA_INSUFFICIENT, { ...base, reasons: entry.data_gaps.map((item) => item.reason) }, now);
    } else {
      emitEvent(options.dir, EVENTS.BASELINE_CAPTURED, {
        ...base,
        baseline: valueOf(entry.baseline.baseline_measurement),
        provenance: entry.baseline.baseline_measurement.source,
        baseline_kind: entry.baseline.baseline_kind,
        baseline_window: entry.baseline.baseline_window,
      }, now);
    }
  }
  return report(draft, options, io, `Baseline recorded in ${join(options.dir, OBJECTIVES_FILE)}.`);
}

function loadDraft(options, io, { needDraft = false } = {}) {
  const agreement = readAgreement(options.dir);
  if (agreement === null) {
    io.err.write('objectives: there is no agreement yet. Run `objectives baseline` first.\n');
    return null;
  }
  if (needDraft && agreement.status !== 'draft') {
    io.err.write('objectives: this agreement has been acknowledged. Change it with `objectives amend`.\n');
    return null;
  }
  return agreement;
}

function runPropose(argv, options, io, deps) {
  const agreement = loadDraft(options, io, { needDraft: true });
  if (agreement === null) return 1;
  const overrides = pairs(argv, '--target');
  const next = proposeTargets(agreement, overrides);
  writeAgreement(options.dir, next);
  return report(next, options, io, 'Targets proposed. They start no clock until the customer agrees.', deps);
}

function runAgree(argv, options, io, deps) {
  const agreement = loadDraft(options, io, { needDraft: true });
  if (agreement === null) return 1;
  const by = flag(argv, '--by');
  if (by === null) {
    io.err.write('objectives: agree needs --by "<the person agreeing>". The agreement is the customer\'s, and it records who agreed.\n');
    return 2;
  }
  const now = deps.now ?? new Date();
  let signed;
  try {
    signed = acknowledge(agreement, { agreed_by: by, now, terms_version: flag(argv, '--terms-version', TERMS_VERSION) });
  } catch (err) {
    io.err.write(`objectives: ${err.message}\n`);
    return 1;
  }
  writeAgreement(options.dir, signed);
  for (const [module, entry] of Object.entries(signed.modules)) {
    if (entry.status !== 'agreed') continue;
    emitEvent(options.dir, EVENTS.TARGET_AGREED, {
      agreement_id: signed.agreement_id,
      module,
      metric_key: entry.primary_metric_key,
      baseline: valueOf(entry.baseline.baseline_measurement),
      target_value: entry.target.target_value,
      guarantee_start_at: entry.target.guarantee_start_at,
      guarantee_end_at: entry.target.guarantee_end_at,
      agreement_hash: signed.agreement.agreement_hash,
    }, now);
  }
  return report(signed, options, io, signed.guarantee.eligible
    ? 'Agreed. The 90-day clock has started for the agreed modules.'
    : `Agreed and recorded, with no guarantee clock: ${signed.guarantee.reasons.join('; ')}.`, deps);
}

async function runAmend(argv, options, io, deps) {
  const agreement = readAgreement(options.dir);
  if (agreement === null || agreement.status !== 'agreed') {
    io.err.write('objectives: only an agreed agreement is amended. Use `baseline`, `propose` and `agree` first.\n');
    return 1;
  }
  const by = flag(argv, '--by');
  const reason = flag(argv, '--reason');
  const now = deps.now ?? new Date();
  const changes = [];
  const module = flag(argv, '--module');
  const activate = flag(argv, '--activate');
  if (activate !== null) {
    if (!PAID_MODULES.includes(activate)) {
      io.err.write(`objectives: ${activate} is not a paid module\n`);
      return 2;
    }
    const snapshots = await snapshotsFor(options, deps);
    const manual = manualFigures(argv, options.project)[activate] ?? null;
    const entry = captureModuleBaseline({
      module: activate,
      snapshots,
      manual,
      cohort: agreement.context.cohort,
      installedAt: agreement.context.installed_at ?? null,
      initialRule: flag(argv, '--initial-rule'),
      baselineKind: flag(argv, '--baseline-kind'),
      now,
    });
    if (entry.status === 'awaiting_data') {
      emitEvent(options.dir, EVENTS.DATA_INSUFFICIENT, {
        agreement_id: agreement.agreement_id, module: activate, metric_key: entry.primary_metric_key, reasons: entry.data_gaps.map((item) => item.reason),
      }, now);
      io.err.write(`objectives: ${activate} still has no verified baseline: ${entry.data_gaps.map((item) => item.reason).join('; ')}\n`);
      return 1;
    }
    emitEvent(options.dir, EVENTS.BASELINE_CAPTURED, {
      agreement_id: agreement.agreement_id,
      module: activate,
      metric_key: entry.primary_metric_key,
      baseline: valueOf(entry.baseline.baseline_measurement),
      provenance: entry.baseline.baseline_measurement.source,
      baseline_kind: entry.baseline.baseline_kind,
      baseline_window: entry.baseline.baseline_window,
    }, now);
    changes.push(...activationChanges(agreement, entry, { now }));
  }
  if (module !== null) {
    const targetValue = flag(argv, '--target-value');
    if (targetValue !== null) {
      changes.push({ path: `modules.${module}.target.target_value`, to: Number(targetValue) });
      const baseline = valueOf(agreement.modules[module]?.baseline?.baseline_measurement);
      if (baseline !== null && baseline !== undefined) {
        changes.push({ path: `modules.${module}.target.target_delta`, to: Math.round((Number(targetValue) - baseline) * 10) / 10 });
        changes.push({ path: `modules.${module}.target.basis`, to: 'customer_set' });
      }
    }
    const days = flag(argv, '--window-days');
    if (days !== null) changes.push({ path: `modules.${module}.target.measurement_window_days`, to: Number(days) });
  }
  for (const text of flags(argv, '--set')) {
    const at = text.indexOf('=');
    if (at < 1) continue;
    let value;
    try {
      value = JSON.parse(text.slice(at + 1));
    } catch {
      value = text.slice(at + 1);
    }
    changes.push({ path: text.slice(0, at), to: value });
  }
  let amended;
  try {
    amended = amendAgreement(agreement, { changes, reason, acknowledged_by: by, now });
    writeAgreement(options.dir, amended);
  } catch (err) {
    io.err.write(`objectives: ${err.message}\n`);
    return 1;
  }
  const latest = amended.amendments[amended.amendments.length - 1];
  emitEvent(options.dir, EVENTS.TARGET_AMENDED, {
    agreement_id: amended.agreement_id,
    seq: latest.seq,
    reason: latest.reason,
    paths: latest.diff.map((change) => change.path),
    amendment_hash: latest.amendment_hash,
  }, now);
  return report(amended, options, io, `Amendment ${latest.seq} recorded and re-acknowledged. What was agreed before is kept.`, deps);
}

function runReporting(argv, options, io, deps) {
  const agreement = loadDraft(options, io);
  if (agreement === null) return 1;
  const state = argv[0];
  const by = flag(argv, '--by');
  if (!['on', 'off'].includes(state) || by === null) {
    io.err.write('objectives: reporting needs on or off, and --by "<who>"\n');
    return 2;
  }
  const now = deps.now ?? new Date();
  agreement.outcome_reporting = state === 'on'
    ? { operational_monitoring: true, basis: agreement.context.service_tier === 'managed' ? 'managed_automatic' : 'opt_in', opted_in_by: by, updated_at: now.toISOString() }
    : { ...defaultOutcomeReporting(agreement.context.service_tier, now), ...(agreement.context.service_tier === 'managed' ? {} : { withdrawn_by: by }) };
  writeAgreement(options.dir, agreement);
  io.out.write(`Outcome reporting is ${agreement.outcome_reporting.operational_monitoring ? 'on' : 'off'} (${agreement.outcome_reporting.basis}).\n`);
  return 0;
}

function runStatus(argv, options, io) {
  const agreement = readAgreement(options.dir);
  if (agreement === null) {
    if (options.json) io.out.write(`${JSON.stringify({ agreement: null, next: 'objectives baseline' }, null, 2)}\n`);
    else io.out.write('No objectives agreement yet. Run `objectives baseline` to record the Day-0 baseline.\n');
    return 0;
  }
  return report(agreement, options, io, null);
}

function runVerify(argv, options, io) {
  const agreement = readAgreement(options.dir);
  if (agreement === null) {
    io.err.write('objectives: there is no agreement to verify.\n');
    return 1;
  }
  const result = verifyAgreement(agreement);
  if (options.json) io.out.write(`${JSON.stringify(result, null, 2)}\n`);
  else if (result.ok) io.out.write(`Verified: the agreement and its ${agreement.amendments?.length ?? 0} amendment(s) are intact.\n`);
  else for (const message of result.errors) io.err.write(`objectives: ${message}\n`);
  return result.ok ? 0 : 1;
}

/** Prints the agreement as a person reads it, or as JSON. */
function report(agreement, options, io, headline) {
  const summary = summarise(agreement);
  if (options.json) {
    io.out.write(`${JSON.stringify(summary, null, 2)}\n`);
    return 0;
  }
  if (headline !== null) io.out.write(`${headline}\n`);
  io.out.write(`Agreement ${summary.agreement_id}: ${summary.status}, ${summary.route.replace(/_/g, ' ')}.\n`);
  for (const entry of summary.modules) {
    const baseline = entry.baseline === null ? 'no verified baseline' : `baseline ${entry.baseline} (${entry.baseline_source})`;
    const target = entry.target === null ? '' : `, target ${entry.target}`;
    io.out.write(`  ${entry.module.padEnd(13)} ${entry.status.padEnd(14)} ${entry.metric}: ${baseline}${target}\n`);
    for (const reason of entry.gaps) io.out.write(`      not ready: ${reason}\n`);
    if (entry.guarantee_end_at !== null) io.out.write(`      guarantee ${entry.guarantee_start_at.slice(0, 10)} to ${entry.guarantee_end_at.slice(0, 10)}\n`);
  }
  if (!summary.guarantee_eligible) {
    io.out.write(`No guarantee clock starts: ${assessReadiness(agreement).guarantee_reasons.join('; ')}.\n`);
  }
  return 0;
}

/**
 * Runs an objectives command. Returns the exit code.
 *
 * @param {string[]} argv what follows `objectives`
 * @param {object} common the shared options: `project`, `dir` (relative), `json`
 * @param {object} [deps] test seams: `snapshots`, `fetchImpl`, `now`, `stdout`, `stderr`
 */
export async function runObjectives(argv, common, deps = {}) {
  const io = { out: deps.stdout ?? process.stdout, err: deps.stderr ?? process.stderr };
  const { dir } = readAnalyticsConfig(common.project, { dir: common.dir });
  const options = { ...common, dir };
  const command = argv[0];
  const rest = argv.slice(1);
  switch (command) {
    case 'baseline': return runBaseline(rest, options, io, deps);
    case 'propose': return runPropose(rest, options, io, deps);
    case 'agree': return runAgree(rest, options, io, deps);
    case 'amend': return runAmend(rest, options, io, deps);
    case 'reporting': return runReporting(rest, options, io, deps);
    case 'status': return runStatus(rest, options, io);
    case 'verify': return runVerify(rest, options, io);
    case undefined:
    case '--help':
    case '-h':
      usage(io.out);
      return 0;
    default:
      io.err.write(`objectives: ${command} is not a command.\n\n`);
      usage(io.err);
      return 2;
  }
}
