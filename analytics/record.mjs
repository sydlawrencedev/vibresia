/**
 * The run record.
 *
 * **One shape for every run, whoever ran it and whatever it cost.** The
 * token-measurement work and the cost work both need a record of a run, and
 * two records that differ by field name mean two reports that disagree. So
 * there is one shape, written once, and both read it.
 *
 * The record holds four things:
 *
 *   what ran      — the agent or routine, the harness, the model.
 *   when         — the start, the end, the attempt number.
 *   the tokens   — input, cached input and output, each with its provenance.
 *   the cost     — the meters, one per bill, never merged.
 *
 * **A missing token count is a gap, not a zero.** A run on a harness that
 * reports no usage has an `unavailable` measurement with a reason, and the
 * reason appears in the record's own `gaps` list. A run that produced
 * nothing measurable is not the same as a run that measured nothing, and
 * only one of those is free.
 */

import { gap, gapsIn, isGap, measured, sum, valueOf } from './measure.mjs';

/** The shape of a run record. Bumped when the shape changes. */
export const RUN_SCHEMA = 'luros.analytics.run/1';

/** What kind of thing ran. */
export const RUN_KINDS = ['agent', 'routine'];

/** How a run ended. */
export const RUN_STATUSES = ['completed', 'failed', 'cancelled'];

/**
 * A run record.
 *
 * The caller passes what it knows; the record fills in the rest with gaps
 * rather than guesses. That is the whole design: **a run that measured
 * nothing still produces a valid record**, and the record says so.
 *
 * @param {object} input
 * @param {'agent'|'routine'} input.kind
 * @param {string} input.name the agent key or the routine slug
 * @param {string|null} [input.harness]
 * @param {string|null} [input.model]
 * @param {'completed'|'failed'|'cancelled'} [input.status]
 * @param {number} [input.attempt] one for the first try, two for a retry
 * @param {string} [input.taskId] groups the attempts of one task
 * @param {string} [input.startedAt]
 * @param {string|null} [input.endedAt]
 * @param {object} [input.usage] the token counts, as measurements
 * @param {object|null} [input.context] the context profile
 * @param {object|null} [input.cost] the cost meters
 * @param {string|null} [input.id]
 * @param {object|null} [input.execution] what a runner knows about the run:
 *   `run_id`, `module`, `routine`, `agent`, `outcome`, `asset_ids` and
 *   `deliverables`. A run recorded by hand has none of them.
 * @returns {object} the run record
 */
export function createRunRecord({
  kind,
  name,
  harness = null,
  model = null,
  status = 'completed',
  attempt = 1,
  taskId = null,
  startedAt = new Date().toISOString(),
  endedAt = null,
  usage = {},
  context = null,
  cost = null,
  id = null,
  execution = null,
}) {
  if (!RUN_KINDS.includes(kind)) {
    throw new Error(`run kind must be one of ${RUN_KINDS.join(', ')}, got ${JSON.stringify(kind)}`);
  }
  if (typeof name !== 'string' || name.trim() === '') {
    throw new Error('a run record needs the name of the agent or routine that ran');
  }
  if (!RUN_STATUSES.includes(status)) {
    throw new Error(`run status must be one of ${RUN_STATUSES.join(', ')}, got ${JSON.stringify(status)}`);
  }

  const origin = harness ?? 'unknown';
  const missing = 'the harness reported no usage for this run';

  const input = usage.input ?? gap(origin, missing);
  const cachedInput = usage.cachedInput ?? gap(origin, missing);
  const cacheWrite = usage.cacheWrite ?? gap(origin, missing);
  const output = usage.output ?? gap(origin, missing);

  // **The total is every token the run was billed for.** A cached token and
  // a cache-write token are both input tokens, so the total is the input,
  // the cached input, the cache write and the output added together.
  const totalTokens = sum(
    [input, cachedInput, cacheWrite, output],
    origin,
    'the input, cached input, cache write and output token counts added together',
  );

  const record = {
    schema: RUN_SCHEMA,
    id: id ?? `${kind}-${name}-${startedAt}`,
    kind,
    name,
    task_id: taskId,
    harness: harness ?? null,
    model: model ?? null,
    status,
    attempt,
    started_at: startedAt,
    ended_at: endedAt,
    duration_ms: durationBetween(startedAt, endedAt),
    usage: {
      input_tokens: input,
      cached_input_tokens: cachedInput,
      cache_write_tokens: cacheWrite,
      output_tokens: output,
      total_tokens: totalTokens,
    },
    context: context ?? null,
    cost: cost ?? { meters: [] },
  };

  // **What the runner knows is added only when the runner supplied it.** A
  // run recorded by hand keeps the shape it always had, and a run the
  // runner recorded says which run it was, which module and routine it
  // belonged to, and what it produced.
  if (execution !== null && typeof execution === 'object') {
    for (const field of EXECUTION_FIELDS) {
      if (execution[field] !== undefined) record[field] = execution[field];
    }
  }

  record.gaps = gapsIn(record);
  return record;
}

/**
 * The fields only a runner can fill in.
 *
 *   run_id       the runner's own identifier, shared with its receipt.
 *   module       the capability the routine belongs to.
 *   routine      the routine that ran.
 *   agent        the agent it ran as, or null.
 *   outcome      what the routine itself said: complete, awaiting-review,
 *                deferred, blocked or skipped. `status` is the coarser
 *                three-way answer the cost and ranking code reads.
 *   asset_ids    the marketing assets the run produced.
 *   deliverables the files the run reported, with their hashes.
 */
export const EXECUTION_FIELDS = ['run_id', 'module', 'routine', 'agent', 'outcome', 'asset_ids', 'deliverables'];

/**
 * The milliseconds between two timestamps, or null when the end is not
 * known. A run that is still going has no duration, and inventing one
 * would make an in-flight run look like a slow one.
 */
function durationBetween(startedAt, endedAt) {
  if (typeof startedAt !== 'string' || typeof endedAt !== 'string') return null;
  const from = Date.parse(startedAt);
  const to = Date.parse(endedAt);
  if (!Number.isFinite(from) || !Number.isFinite(to)) return null;
  return Math.max(0, to - from);
}

/**
 * Whether a record is one this kit wrote.
 */
export function isRunRecord(record) {
  return record !== null
    && typeof record === 'object'
    && record.schema === RUN_SCHEMA
    && typeof record.kind === 'string'
    && typeof record.name === 'string';
}

/**
 * Checks a record against the shape.
 *
 * The check is what keeps the ledger honest: a record that reaches the file
 * has the right fields, and every number in it is a measurement with a
 * source rather than a bare figure. A bare number is a figure whose
 * provenance has been lost, and a lost provenance is a number that will be
 * read as a fact.
 *
 * @param {object} record
 * @returns {{ok: boolean, errors: string[]}}
 */
export function validateRunRecord(record) {
  const errors = [];
  if (!isRunRecord(record)) {
    return { ok: false, errors: ['the record is not a run record'] };
  }
  if (!RUN_KINDS.includes(record.kind)) errors.push(`kind must be one of ${RUN_KINDS.join(', ')}`);
  if (!RUN_STATUSES.includes(record.status)) errors.push(`status must be one of ${RUN_STATUSES.join(', ')}`);
  if (typeof record.attempt !== 'number' || record.attempt < 1) errors.push('attempt must be a number of one or more');
  if (typeof record.started_at !== 'string') errors.push('started_at must be a string');

  const usage = record.usage ?? {};
  for (const field of ['input_tokens', 'cached_input_tokens', 'cache_write_tokens', 'output_tokens', 'total_tokens']) {
    const value = usage[field];
    if (value === undefined) {
      errors.push(`usage.${field} is missing`);
      continue;
    }
    if (!isMeasurement(value)) {
      errors.push(`usage.${field} is not a measurement`);
      continue;
    }
    if (value.source === 'unavailable' && value.value !== null) {
      errors.push(`usage.${field} is unavailable but carries a number`);
    }
    if (value.source !== 'unavailable' && typeof value.value !== 'number') {
      errors.push(`usage.${field} is ${value.source} but carries no number`);
    }
  }

  if (record.cost !== null && record.cost !== undefined) {
    const meters = record.cost.meters;
    if (!Array.isArray(meters)) {
      errors.push('cost.meters must be a list');
    } else {
      const names = new Set();
      for (const meter of meters) {
        if (meter === null || typeof meter !== 'object') {
          errors.push('cost.meters holds something that is not a meter');
          continue;
        }
        if (typeof meter.meter !== 'string' || meter.meter.trim() === '') {
          errors.push('a cost meter has no name');
          continue;
        }
        if (names.has(meter.meter)) errors.push(`the cost meter "${meter.meter}" appears twice`);
        names.add(meter.meter);
        if (!isMeasurement(meter.amount)) errors.push(`the cost meter "${meter.meter}" has no measured amount`);
      }
    }
  }

  if (record.asset_ids !== undefined
    && (!Array.isArray(record.asset_ids) || record.asset_ids.some((id) => typeof id !== 'string' || id === ''))) {
    errors.push('asset_ids must be a list of asset identifiers');
  }
  if (record.deliverables !== undefined
    && (!Array.isArray(record.deliverables) || record.deliverables.some((entry) => entry === null || typeof entry !== 'object' || typeof entry.path !== 'string'))) {
    errors.push('deliverables must be a list of files, each with a path');
  }
  for (const field of ['run_id', 'module', 'routine']) {
    if (record[field] !== undefined && (typeof record[field] !== 'string' || record[field] === '')) {
      errors.push(`${field} must be a non-empty string when it is present`);
    }
  }

  if (!Array.isArray(record.gaps)) errors.push('gaps must be a list');
  return { ok: errors.length === 0, errors };
}

/**
 * Whether a value is a measurement.
 */
export function isMeasurement(value) {
  return value !== null
    && typeof value === 'object'
    && typeof value.source === 'string'
    && ['measured', 'derived', 'unavailable'].includes(value.source)
    && typeof value.origin === 'string'
    && typeof value.detail === 'string';
}

/**
 * The tokens of a record, as plain numbers where they are known.
 *
 * A convenience for the code that ranks and totals. **It returns nulls
 * where the record has gaps**, so a caller cannot add a null and think it
 * has added zero.
 */
export function tokensOf(record) {
  const usage = record?.usage ?? {};
  return {
    input: valueOf(usage.input_tokens),
    cachedInput: valueOf(usage.cached_input_tokens),
    cacheWrite: valueOf(usage.cache_write_tokens),
    output: valueOf(usage.output_tokens),
    total: valueOf(usage.total_tokens),
  };
}

/**
 * The plain number of a measurement, or null when it is a gap.
 */
export function amountOf(measurementValue) {
  return isGap(measurementValue) ? null : measurementValue.value;
}

/**
 * A run record with the given tokens, for the case where a caller already
 * has plain numbers and a source. A convenience, not a rule.
 */
export function usageFromNumbers({ input, cachedInput, cacheWrite, output, origin, detail }) {
  const one = (value) => (value === null || value === undefined
    ? gap(origin, detail)
    : measured(value, origin, detail));
  return {
    input: one(input),
    cachedInput: one(cachedInput),
    cacheWrite: one(cacheWrite),
    output: one(output),
  };
}
