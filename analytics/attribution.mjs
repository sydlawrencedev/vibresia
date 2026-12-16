/**
 * Attribution, with the difference between correlation and causation
 * built into the data model rather than into the wording.
 *
 * **A report that says "the harvest drove the clicks" when the harvest
 * was followed by the clicks is not being careful with language. It is
 * making a claim about the world that nobody established.** The difference
 * between "these happened together" and "this made this happen" is the
 * difference between a marketing team that knows something and one that
 * is guessing with a spreadsheet.
 *
 * So the distinction is not a sentence. It is a field.
 *
 * Every link carries a `claim`, and the field has exactly two values:
 *
 *   correlation — the activity and the outcome happened together, and the
 *                 link says why that is the most it can say. It needs a
 *                 basis and at least one caveat, and it is refused if it
 *                 carries an experiment, because a link with a controlled
 *                 comparison is a causal link and should say so.
 *
 *   causal      — the activity made the outcome happen. **This one is
 *                 refused unless the link carries an experiment with a
 *                 named method and a stated counterfactual.** There is no
 *                 way to record a causal claim without saying what would
 *                 have happened otherwise, and "we do not know" is not an
 *                 acceptable answer to that question.
 *
 * The report renders the two kinds in separate sections, always, so a
 * reader never has to work out which is which from the sentence.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';

import { appendLine, ledgerPaths, readLines } from './ledger.mjs';
import { measured } from './measure.mjs';
import { isMeasurement } from './record.mjs';

/** The shape of a link. */
export const LINK_SCHEMA = 'luros.analytics.link/1';

/**
 * The two kinds of claim. There is no third.
 */
export const CLAIM_TYPES = ['correlation', 'causal'];

/**
 * The methods that can support a causal claim.
 *
 * **Each one needs a counterfactual.** An experiment without one is not an
 * experiment; it is an observation that happened to be called one.
 */
export const CAUSAL_METHODS = [
  'controlled-experiment',
  'geo-experiment',
  'difference-in-differences',
];

/**
 * The sources an outcome can come from.
 */
export const OUTCOME_SOURCES = ['gsc', 'posthog', 'ai-visibility', 'ads', 'ga4', 'crm', 'revenue', 'manual'];

/**
 * Default measurement windows (in days) per outcome source/channel.
 * Configurable per project via `windowForChannel(source, { overrides })`.
 */
export const CHANNEL_ATTRIBUTION_WINDOWS = Object.freeze({
  gsc: Object.freeze({ min_days: 28, default_days: 28, max_days: 90 }),
  ga4: Object.freeze({ min_days: 7, default_days: 28, max_days: 90 }),
  posthog: Object.freeze({ min_days: 7, default_days: 30, max_days: 90 }),
  'ai-visibility': Object.freeze({ min_days: 14, default_days: 28, max_days: 90 }),
  ads: Object.freeze({ min_days: 7, default_days: 30, max_days: 60 }),
  crm: Object.freeze({ min_days: 14, default_days: 30, max_days: 90 }),
  revenue: Object.freeze({ min_days: 30, default_days: 30, max_days: 90 }),
  manual: Object.freeze({ min_days: 7, default_days: 28, max_days: 90 }),
});

/**
 * Resolve a channel-appropriate attribution window `{ from, to, days, source }`.
 */
export function windowForChannel(source, { to = new Date().toISOString(), days = null, overrides = {} } = {}) {
  const key = OUTCOME_SOURCES.includes(source) ? source : 'manual';
  const spec = CHANNEL_ATTRIBUTION_WINDOWS[key] ?? CHANNEL_ATTRIBUTION_WINDOWS.manual;
  const overrideDays = Number(overrides?.[key]);
  const chosen = Number.isInteger(days) && days > 0
    ? days
    : (Number.isInteger(overrideDays) && overrideDays > 0 ? overrideDays : spec.default_days);
  const clamped = Math.max(spec.min_days, Math.min(spec.max_days, chosen));
  const toMs = Number.isFinite(Date.parse(to)) ? Date.parse(to) : Date.now();
  const fromMs = toMs - clamped * 86400 * 1000;
  return {
    source: key,
    days: clamped,
    from: new Date(fromMs).toISOString(),
    to: new Date(toMs).toISOString(),
  };
}

/**
 * Builds a link, and refuses to build one that claims more than it can
 * support.
 *
 * @param {object} input
 * @returns {object} the link
 */
export function createLink({
  activity,
  outcome,
  claim,
  basis = null,
  experiment = null,
  evidence = [],
  caveats = [],
  id = null,
  recordedAt = new Date().toISOString(),
}) {
  const link = {
    schema: LINK_SCHEMA,
    id,
    activity: {
      kind: activity?.kind ?? 'unknown',
      label: activity?.label ?? 'unknown',
      at: activity?.at ?? null,
      run_id: activity?.run_id ?? null,
      asset_id: activity?.asset_id ?? null,
    },
    outcome: {
      source: outcome?.source ?? 'manual',
      metric: outcome?.metric ?? 'unknown',
      value: outcome?.value ?? null,
      window: outcome?.window ?? null,
    },
    claim,
    basis,
    experiment,
    evidence: Array.isArray(evidence) ? evidence : [],
    caveats: Array.isArray(caveats) ? caveats : [],
    recorded_at: recordedAt,
  };
  const { ok, errors } = validateLink(link);
  if (!ok) {
    throw new Error(`this link cannot be recorded: ${errors.join('; ')}`);
  }
  return link;
}

/**
 * Checks a link against the rules.
 *
 * The rules are the enforcement. A link that fails them is not written,
 * not reported and not summarised — it does not exist.
 *
 * @param {object} link
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateLink(link) {
  const errors = [];
  if (link === null || typeof link !== 'object') {
    return { ok: false, errors: ['the link is not an object'] };
  }
  if (link.schema !== LINK_SCHEMA) errors.push(`the link schema must be ${LINK_SCHEMA}`);
  if (!CLAIM_TYPES.includes(link.claim)) {
    errors.push(`the claim must be one of ${CLAIM_TYPES.join(', ')}, got ${JSON.stringify(link.claim)}`);
  }
  if (link.activity === null || typeof link.activity !== 'object') {
    errors.push('the link has no activity');
  }
  if (link.outcome === null || typeof link.outcome !== 'object') {
    errors.push('the link has no outcome');
  } else {
    if (!OUTCOME_SOURCES.includes(link.outcome.source)) {
      errors.push(`the outcome source must be one of ${OUTCOME_SOURCES.join(', ')}`);
    }
    // **The outcome has to carry its own provenance.** A number with no
    // source is a number somebody made up, and the rule that refuses it
    // here is the rule that stops fabricated attribution reaching a
    // report.
    if (!isMeasurement(link.outcome.value)) {
      errors.push('the outcome has no measured value, so this link would be an assertion rather than a measurement');
    }
    if (link.outcome.window === null || typeof link.outcome.window !== 'object') {
      errors.push('the outcome has no window, so there is nothing to compare the activity with');
    }
  }

  const activityAt = Date.parse(link.activity?.at ?? '');
  const windowTo = Date.parse(link.outcome?.window?.to ?? '');
  const windowFrom = Date.parse(link.outcome?.window?.from ?? '');

  if (link.claim === 'correlation') {
    if (typeof link.basis !== 'string' || link.basis.trim() === '') {
      errors.push('a correlation has to say what the coincidence was: a temporal coincidence, a shared segment, something else');
    }
    if (!Array.isArray(link.caveats) || link.caveats.length === 0) {
      errors.push('a correlation has to carry at least one caveat, because a coincidence always has another explanation');
    }
    if (link.experiment !== null && link.experiment !== undefined) {
      errors.push('this link carries an experiment, so it is a causal link and has to be recorded as one');
    }
    // **Time has to run the right way.** An activity that happened after
    // the window closed cannot be the reason for what was measured in it,
    // and a link that says otherwise is not even a coincidence.
    if (Number.isFinite(activityAt) && Number.isFinite(windowTo) && activityAt > windowTo) {
      errors.push('the activity happened after the outcome window closed, so it cannot be part of that outcome');
    }
  }

  if (link.claim === 'causal') {
    const experiment = link.experiment;
    if (experiment === null || typeof experiment !== 'object') {
      errors.push('a causal claim has to carry an experiment');
    } else {
      if (!CAUSAL_METHODS.includes(experiment.method)) {
        errors.push(`the experiment method must be one of ${CAUSAL_METHODS.join(', ')}`);
      }
      if (typeof experiment.control !== 'string' || experiment.control.trim() === '') {
        errors.push('the experiment has to say what would have happened without the activity');
      }
    }
    if (!Array.isArray(link.evidence) || link.evidence.length === 0) {
      errors.push('a causal claim has to carry at least one piece of evidence');
    }
  }

  return { ok: errors.length === 0, errors };
}

/**
 * The links, split by claim type.
 *
 * **The split is the report's structure.** Every report that shows
 * attribution shows the two kinds in separate sections, so a causal claim
 * is never read as a correlation or the other way round.
 */
export function splitLinks(links) {
  const list = Array.isArray(links) ? links : [];
  return {
    correlation: list.filter((link) => link.claim === 'correlation'),
    causal: list.filter((link) => link.claim === 'causal'),
    invalid: list.filter((link) => !validateLink(link).ok),
  };
}

/**
 * The strength of a link, as a word.
 *
 * The word is about the evidence, not about how good the numbers are: a
 * causal claim from a controlled experiment is stronger than a causal claim
 * from a difference-in-differences, which is stronger than a correlation.
 */
export function strengthOf(link) {
  if (link.claim === 'causal') {
    if (link.experiment?.method === 'controlled-experiment') return 'causal, controlled experiment';
    if (link.experiment?.method === 'geo-experiment') return 'causal, geo experiment';
    return 'causal, difference in differences';
  }
  return 'correlation only';
}

/**
 * A link, as a line of plain text.
 *
 * **The claim type is in the sentence, every time.** A reader who has
 * only the line knows what kind of claim it is.
 */
export function describeLink(link) {
  const value = link.outcome?.value;
  const shown = value !== null && typeof value === 'object' && typeof value.value === 'number'
    ? `${value.value} ${link.outcome.metric}`
    : `${link.outcome?.metric} (not measured)`;
  const when = link.outcome?.window?.from !== null && link.outcome?.window?.from !== undefined
    ? ` between ${link.outcome.window.from} and ${link.outcome.window.to}`
    : '';
  if (link.claim === 'causal') {
    return `Causal (${strengthOf(link)}): ${link.activity.label} made ${shown} happen${when}.`;
  }
  const basis = link.basis ? `, on the basis of ${link.basis}` : '';
  const caveats = Array.isArray(link.caveats) && link.caveats.length > 0
    ? ` Caveats: ${link.caveats.join('; ')}.`
    : '';
  return `Correlation, not causation: ${link.activity.label} happened alongside ${shown}${when}${basis}.${caveats}`;
}

/**
 * The recommendations the measured performance supports.
 *
 * **Every recommendation says which link it rests on, and what kind of
 * claim that link is.** A recommendation drawn from a correlation says so,
 * because a recommendation that reads as causal when its evidence is not
 * is the same mistake one level up.
 *
 * The recommendations are written for the DECIDE step of the operating
 * cycle: each one names the thing to do and the measurement that
 * justifies it.
 *
 * @param {object[]} links the recorded links
 * @param {object} [options]
 * @param {number} [options.limit] how many to return
 * @returns {object[]} the recommendations
 */
export function recommend(links, { limit = 5 } = {}) {
  const { correlation, causal } = splitLinks(links);

  const fromCausal = causal.map((link) => ({
    recommendation: `Keep doing what "${link.activity.label}" did: it was measured to change ${link.outcome.metric}.`,
    basis: 'causal',
    strength: strengthOf(link),
    rests_on: [link.id ?? null],
    evidence: link.evidence,
    caveats: link.caveats,
  }));

  const fromCorrelation = correlation.map((link) => ({
    recommendation: `Look at "${link.activity.label}" again: ${link.outcome.metric} moved alongside it, which is worth checking but is not yet proof.`,
    basis: 'correlation',
    strength: strengthOf(link),
    rests_on: [link.id ?? null],
    evidence: link.evidence,
    caveats: link.caveats,
  }));

  // **The causal recommendations come first.** A recommendation backed by
  // a controlled comparison outranks one backed by a coincidence, and a
  // reader working down the list should meet the stronger one first.
  return [...fromCausal, ...fromCorrelation].slice(0, limit);
}

/**
 * An outcome value from a measured number, for a caller that has one.
 */
export function outcomeValue(number, origin, detail) {
  return measured(number, origin, detail);
}


/* ---------------------------------------------------------------------------
 * The asset registry.
 *
 * **A link needs something to link from.** The run record says a routine
 * ran; a link says an outcome moved alongside an activity. Between the two
 * sits the thing the routine made: a pull request, an article, a landing
 * page, a social post, a campaign. That is an asset, and it carries the
 * identifier the outcome is later measured against and the windows over
 * which it is due to be measured.
 *
 * **The windows belong to the channel.** Search takes weeks to answer; an ad
 * answers in days. A single window for every asset would judge a search
 * change before the search engine had looked at it and an ad long after it
 * stopped running.
 * ------------------------------------------------------------------------ */

/** The shape of an asset. */
export const ASSET_SCHEMA = 'luros.analytics.asset/1';

/** What an asset can be. */
export const ASSET_KINDS = ['pull-request', 'article', 'landing-page', 'social-post', 'campaign', 'email', 'page', 'other'];

/**
 * The measurement windows of each channel, in days after the asset was
 * made, and the sources that can answer for it.
 *
 * **The windows are the issue's, not a guess.** Search 28, 60 and 90 days;
 * AI visibility 14 and 28; conversion work 14 and 28; ads 7, 14 and 30;
 * social, lifecycle and distribution 14 and 30.
 */
export const MEASUREMENT_WINDOWS = Object.freeze({
  seo: { days: [28, 60, 90], sources: ['gsc'] },
  'ai-visibility': { days: [14, 28], sources: ['ai-visibility'] },
  cro: { days: [14, 28], sources: ['posthog'] },
  ads: { days: [7, 14, 30], sources: ['ads', 'posthog'] },
  social: { days: [14, 30], sources: ['posthog'] },
  lifecycle: { days: [14, 30], sources: ['posthog'] },
  distribution: { days: [14, 30], sources: ['posthog'] },
});

/** The channels that have a window. */
export const CHANNELS = Object.keys(MEASUREMENT_WINDOWS);

const DAY_MS = 86400000;

/**
 * The windows an asset is due to be measured over.
 *
 * @param {string|null} channel
 * @param {string} registeredAt when the asset was made
 * @returns {{days: number, from: string, to: string}[]}
 */
export function windowsFor(channel, registeredAt) {
  const definition = MEASUREMENT_WINDOWS[channel];
  const start = Date.parse(registeredAt);
  if (definition === undefined || !Number.isFinite(start)) return [];
  return definition.days.map((days) => ({
    days,
    from: new Date(start).toISOString(),
    to: new Date(start + days * DAY_MS).toISOString(),
  }));
}

/**
 * A stable identifier for an asset.
 *
 * **The same thing is the same asset, wherever it was found.** The
 * identifier is a hash of what the asset is and where it lives, so a
 * routine that reports the same pull request twice does not register two
 * assets and does not start a second set of windows.
 */
export function assetIdFor({ kind, ref }) {
  const text = `${String(kind).trim().toLowerCase()}\n${String(ref).trim().replace(/\/+$/, '')}`;
  return `asset_${createHash('sha256').update(text).digest('hex').slice(0, 16)}`;
}

/**
 * Builds an asset, and refuses one that has no reference.
 *
 * @param {object} input
 * @returns {object} the asset
 */
export function createAsset({
  kind,
  ref,
  channel = null,
  label = null,
  runId = null,
  module = null,
  routine = null,
  registeredAt = new Date().toISOString(),
}) {
  const asset = {
    schema: ASSET_SCHEMA,
    asset_id: typeof ref === 'string' && ref.trim() !== '' && ASSET_KINDS.includes(kind) ? assetIdFor({ kind, ref }) : null,
    kind,
    ref: typeof ref === 'string' ? ref.trim() : ref,
    label: typeof label === 'string' && label.trim() !== '' ? label.trim().slice(0, 200) : null,
    channel: CHANNELS.includes(channel) ? channel : null,
    run_id: runId,
    module,
    routine,
    registered_at: registeredAt,
    windows: [],
  };
  asset.windows = windowsFor(asset.channel, registeredAt);
  const { ok, errors } = validateAsset(asset);
  if (!ok) throw new Error(`this asset cannot be registered: ${errors.join('; ')}`);
  return asset;
}

/**
 * Checks an asset against the rules.
 *
 * @param {object} asset
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateAsset(asset) {
  const errors = [];
  if (asset === null || typeof asset !== 'object') return { ok: false, errors: ['the asset is not an object'] };
  if (asset.schema !== ASSET_SCHEMA) errors.push(`the asset schema must be ${ASSET_SCHEMA}`);
  if (!ASSET_KINDS.includes(asset.kind)) errors.push(`the asset kind must be one of ${ASSET_KINDS.join(', ')}`);
  if (typeof asset.ref !== 'string' || asset.ref.trim() === '') {
    errors.push('an asset has to say where it is: a URL, a pull request number, a campaign id or a path');
  }
  if (typeof asset.asset_id !== 'string' || !/^asset_[0-9a-f]{16}$/.test(asset.asset_id)) {
    errors.push('the asset has no valid identifier');
  }
  if (asset.channel !== null && !CHANNELS.includes(asset.channel)) {
    errors.push(`the channel must be one of ${CHANNELS.join(', ')} or null`);
  }
  if (!Number.isFinite(Date.parse(asset.registered_at))) errors.push('registered_at must be a timestamp');
  if (!Array.isArray(asset.windows)) errors.push('windows must be a list');
  return { ok: errors.length === 0, errors };
}

/**
 * Registers an asset in the ledger, once.
 *
 * **The first registration wins.** The windows are anchored on when the
 * asset was first made, so registering it again, from a later run that
 * mentions it, does not move them.
 *
 * @param {string} dir the analytics directory
 * @param {object} asset
 * @returns {{ok: boolean, created: boolean, asset: object|null, errors: string[]}}
 */
export function registerAsset(dir, asset) {
  const { ok, errors } = validateAsset(asset);
  if (!ok) return { ok: false, created: false, asset: null, errors };
  const existing = readAssets(dir).find((entry) => entry.asset_id === asset.asset_id);
  if (existing !== undefined) return { ok: true, created: false, asset: existing, errors: [] };
  try {
    appendLine(ledgerPaths(dir).assets, asset);
  } catch (err) {
    return { ok: false, created: false, asset: null, errors: [`the asset could not be written: ${err.message}`] };
  }
  return { ok: true, created: true, asset, errors: [] };
}

/**
 * The assets in the ledger. A line that is not an asset is skipped.
 */
export function readAssets(dir) {
  return readLines(ledgerPaths(dir).assets).values.filter((entry) => validateAsset(entry).ok);
}

/**
 * A deterministic identifier for a link, so ingesting a window twice does
 * not record it twice.
 */
export function linkIdFor({ assetId, source, metric, days }) {
  const text = [assetId, source, metric, days].join('|');
  return `link_${createHash('sha256').update(text).digest('hex').slice(0, 16)}`;
}

/**
 * Ingest verified commercial-outcome connector snapshots (`ga4`, `revenue`, `crm`)
 * into `attribution/links.jsonl` and `governance/measurements.json`, strictly
 * preserving provenance (skipping unavailable gaps without fabricating zeros).
 */
export function ingestCommercialOutcomes({
  analyticsDir,
  measurementsFile = null,
  activity,
  snapshots = [],
  windowOverrides = {},
  recordedAt = new Date().toISOString(),
} = {}) {
  // Validate existing measurements file up front before appending any links to JSONL
  // so corrupt JSON fails atomically without leaving partial attribution links.
  let existingMeasurementsDoc = null;
  if (typeof measurementsFile === 'string' && measurementsFile.trim() !== '' && existsSync(measurementsFile)) {
    const parsed = JSON.parse(readFileSync(measurementsFile, 'utf8'));
    if (parsed && typeof parsed === 'object') {
      existingMeasurementsDoc = {
        schema: 'luros.governance.measurements/1',
        ...parsed,
        entries: Array.isArray(parsed.entries) ? [...parsed.entries] : [],
      };
    }
  }

  const recordedLinks = [];
  const skippedLinks = [];
  const measurementEntries = [];
  const existing = new Set(readLines(ledgerPaths(analyticsDir).links).values.map((l) => l?.id).filter(Boolean));

  for (const snap of snapshots) {
    if (!snap || !snap.available || !OUTCOME_SOURCES.includes(snap.source)) continue;
    const win = windowForChannel(snap.source, {
      to: snap.read_at ?? recordedAt,
      days: snap.window_days ?? null,
      overrides: windowOverrides,
    });
    for (const [metricName, measurement] of Object.entries(snap.metrics ?? {})) {
      if (!isMeasurement(measurement) || measurement.value === null) continue;
      measurementEntries.push({
        source: snap.source,
        metric: metricName,
        value: measurement.value,
        provenance: measurement.provenance ?? 'measured',
        detail: measurement.detail ?? null,
        window: { from: win.from, to: win.to, days: win.days },
        recorded_at: recordedAt,
      });
      if (activity && activity.at) {
        const id = linkIdFor({
          assetId: activity.asset_id ?? activity.run_id ?? activity.label ?? 'site',
          source: snap.source,
          metric: metricName,
          days: win.days,
        });
        if (existing.has(id)) continue;
        try {
          const link = createLink({
            id,
            activity,
            outcome: {
              source: snap.source,
              metric: metricName,
              value: measurement,
              window: { from: win.from, to: win.to },
            },
            claim: 'correlation',
            basis: `${snap.source} ${metricName} observed over ${win.days}-day channel window after ${activity.label ?? activity.kind}`,
            caveats: [`Single-source ${snap.source} correlation over ${win.days} days without a controlled counterfactual`],
            recordedAt,
          });
          appendLine(ledgerPaths(analyticsDir).links, link);
          existing.add(id);
          recordedLinks.push(link);
        } catch (err) {
          skippedLinks.push({ id, source: snap.source, metric: metricName, reason: err?.message ?? 'invalid link' });
        }
      }
    }
  }

  if (typeof measurementsFile === 'string' && measurementsFile.trim() !== '' && measurementEntries.length > 0) {
    mkdirSync(dirname(measurementsFile), { recursive: true });
    const doc = existingMeasurementsDoc ?? { schema: 'luros.governance.measurements/1', entries: [] };
    doc.updated_at = recordedAt;
    doc.entries.push(...measurementEntries);
    const tmpFile = `${measurementsFile}.tmp.${process.pid}.${Date.now()}`;
    writeFileSync(tmpFile, `${JSON.stringify(doc, null, 2)}\n`, 'utf8');
    renameSync(tmpFile, measurementsFile);
  }

  return { recordedLinks, measurementEntries, skippedLinks };
}
