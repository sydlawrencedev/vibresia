/**
 * The provenance vocabulary.
 *
 * **A number in this layer is never just a number.** Every figure the kit
 * reports about tokens, cost or outcome is a `Measurement`: the value, where
 * it came from, and whether it was measured or derived. The reason is the
 * product's own rule — never present an estimate as a measured fact — and a
 * rule that lives in a document is a rule somebody forgets under time
 * pressure. So it lives in the type.
 *
 * Three sources, and the third one is the important one:
 *
 *   measured     — somebody told us. The harness printed it, the provider
 *                  billed it, the file held it.
 *   derived      — we worked it out from things that were measured. A total
 *                  is derived. A token count from a byte count is derived.
 *                  A cost from a price table is derived. Derived is not
 *                  weaker than measured; it is honest about being a step
 *                  removed from the world.
 *   unavailable  — nobody told us and we did not guess. **This is a gap,
 *                  and it is a first-class value, not a zero and not an
 *                  omission.** A run on a harness that reports no usage is
 *                  recorded with an unavailable measurement and a reason.
 *
 * The gap is the whole point. A dashboard that shows zero where the truth
 * is "we do not know" is worse than no dashboard: it is a dashboard that
 * lies in the direction of looking cheap.
 */

import { randomBytes } from 'node:crypto';

/** The sources a measurement can have. */
export const SOURCES = ['measured', 'derived', 'unavailable'];

/**
 * A measurement of something.
 *
 * `value` is null exactly when the source is `unavailable`, and a number
 * otherwise. `origin` says who produced it — a harness, a provider, the
 * kit itself, the customer's own configuration — and `detail` says in words
 * what was read, so a reader never has to guess what a figure means.
 *
 * @param {number|null} value
 * @param {'measured'|'derived'|'unavailable'} source
 * @param {string} origin
 * @param {string} detail
 * @returns {{value: number|null, source: string, origin: string, detail: string}}
 */
export function measurement(value, source, origin, detail) {
  if (!SOURCES.includes(source)) {
    throw new Error(`measurement source must be one of ${SOURCES.join(', ')}, got ${JSON.stringify(source)}`);
  }
  if (source === 'unavailable') {
    return { value: null, source, origin: origin ?? 'none', detail: detail ?? 'no source reported it' };
  }
  if (typeof value !== 'number' || !Number.isFinite(value)) {
    throw new Error(`a ${source} measurement needs a finite number, got ${JSON.stringify(value)}`);
  }
  return { value, source, origin: origin ?? 'none', detail: detail ?? '' };
}

/**
 * A figure somebody told us.
 *
 * @param {number} value
 * @param {string} origin the harness, provider or file it came from
 * @param {string} detail what was read, in words
 */
export function measured(value, origin, detail) {
  return measurement(value, 'measured', origin, detail);
}

/**
 * A figure we worked out.
 *
 * @param {number} value
 * @param {string} origin
 * @param {string} detail what it was derived from
 */
export function derived(value, origin, detail) {
  return measurement(value, 'derived', origin, detail);
}

/**
 * A figure nobody gave us.
 *
 * **The reason is the whole of it.** "unavailable" alone tells a reader
 * nothing about whether the kit is broken, the harness is quiet, or the
 * number was never collected. The reason says which, so the gap is
 * actionable rather than merely honest.
 *
 * @param {string} origin the harness or provider that should have reported it
 * @param {string} reason why it did not
 */
export function gap(origin, reason) {
  return measurement(null, 'unavailable', origin, reason);
}

/**
 * Whether a measurement is a gap.
 *
 * Anything that is not a well-formed measurement counts as a gap, because a
 * report that has to handle a malformed figure gracefully is better than a
 * report that crashes on one.
 */
export function isGap(value) {
  if (value === null || typeof value !== 'object') return true;
  if (value.source === 'unavailable') return true;
  return !SOURCES.includes(value.source) || typeof value.value !== 'number' || !Number.isFinite(value.value);
}

/**
 * The number inside a measurement, or null when it is a gap.
 */
export function valueOf(value) {
  if (isGap(value)) return null;
  return value.value;
}

/**
 * Adds measurements together.
 *
 * **A total is only a total when every part is.** One gap in the middle
 * makes the whole sum a gap, because a total that silently omits the one
 * number nobody knows is a total that under-reports, and under-reporting a
 * cost is the direction that hurts the customer least to get wrong and the
 * project most. The gap names the parts that were missing.
 *
 * @param {Measurement[]} parts
 * @param {string} origin
 * @param {string} detail
 */
export function sum(parts, origin = 'kit', detail = 'the sum of the parts') {
  const list = Array.isArray(parts) ? parts : [];
  if (list.length === 0) {
    return gap(origin, 'there was nothing to add');
  }
  const missing = list.filter((part) => isGap(part));
  if (missing.length > 0) {
    const why = missing.map((part) => part.detail).filter(Boolean);
    return gap(origin, `the total cannot be taken because ${why.length} part${why.length === 1 ? ' is' : 's are'} unknown: ${why.join('; ')}`);
  }
  const total = list.reduce((sum_, part) => sum_ + part.value, 0);
  return derived(total, origin, detail);
}

/**
 * The measurements of a record that are gaps, as a list of field paths.
 *
 * A report needs to say what it does not know, and it needs to say it by
 * name. A gap with no field name is a gap nobody can act on.
 *
 * @param {object} record
 * @param {string} prefix the path to the record's root
 */
export function gapsIn(record, prefix = '') {
  const found = [];
  const walk = (value, path) => {
    if (value === null || typeof value !== 'object') return;
    if (Array.isArray(value)) {
      value.forEach((item, index) => walk(item, `${path}[${index}]`));
      return;
    }
    if (typeof value.source === 'string' && SOURCES.includes(value.source)) {
      if (value.source === 'unavailable') {
        found.push({ field: path || '.', origin: value.origin ?? 'none', reason: value.detail ?? 'no source reported it' });
      }
      return;
    }
    for (const [key, child] of Object.entries(value)) walk(child, path === '' ? key : `${path}.${key}`);
  };
  walk(record, prefix);
  return found;
}

/**
 * A short, sortable identifier for a record.
 *
 * The id has to be unique without a clock and without a counter: two runs
 * can start in the same millisecond on two machines, and a ledger keyed by
 * a colliding id loses one of them. The random suffix is four bytes, which
 * is enough for one project's ledger and cheap enough to be irrelevant.
 */
export function recordId(prefix, when = new Date()) {
  const stamp = when.toISOString().replace(/[-:]/g, '').replace(/\.\d+Z$/, 'Z');
  return `${prefix}_${stamp}_${randomBytes(4).toString('hex')}`;
}
