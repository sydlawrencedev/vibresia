/**
 * Who consumes the tokens.
 *
 * **The biggest consumer and the biggest waste are rarely the same thing.**
 * A routine that runs four times a day with a modest context is a bigger
 * bill than one that runs twice a year with an enormous one, and a report
 * that ranks by total tokens alone sends the reader after the wrong
 * problem. So every ranking here carries two things: the volume, and how
 * often the thing runs.
 *
 * That produces four lists, and the report shows them side by side:
 *
 *   by_total     — the biggest consumers by tokens over the whole period.
 *   by_run       — the busiest, which is not the same list.
 *   by_waste     — the tokens spent on work that failed or was retried.
 *   unmeasured   — the parts that ran and whose tokens nobody measured.
 *
 * **The unmeasured list is not a footnote.** A part that ran forty times
 * with no usage data is a gap in the measurement, and hiding it in a
 * footnote would make the ranking look complete when it is not.
 */

import { valueOf } from './measure.mjs';

/**
 * The frequency bands.
 *
 * The thresholds are per week, over the period the records cover. A part
 * that ran once in a month is rare even if it is enormous.
 */
export const FREQUENCY_BANDS = [
  { band: 'daily', atLeast: 7 },
  { band: 'weekly', atLeast: 1 },
  { band: 'occasional', atLeast: 0.25 },
  { band: 'rare', atLeast: 0 },
];

/**
 * The fewest runs a part needs before its frequency is classified.
 *
 * **One run is not a rate.** A part that ran once in a week-long window
 * looks daily if the window is treated as a day, and that is an artefact
 * of the arithmetic rather than a fact about the part. Below this
 * threshold the frequency is not classified at all.
 */
export const MINIMUM_RUNS_TO_CLASSIFY = 3;

/**
 * The band a rate falls into.
 */
export function bandFor(runsPerWeek) {
  for (const entry of FREQUENCY_BANDS) {
    if (runsPerWeek >= entry.atLeast) return entry.band;
  }
  return 'rare';
}

/**
 * A key for a part: an agent and a routine may share a name.
 */
function keyOf(record) {
  return `${record.kind}:${record.name}`;
}

/**
 * Ranks the consumers.
 *
 * @param {object[]} records the run records
 * @returns {object} the rankings
 */
export function rankConsumers(records) {
  const list = Array.isArray(records) ? records : [];
  const groups = new Map();

  for (const record of list) {
    const key = keyOf(record);
    let group = groups.get(key);
    if (group === undefined) {
      group = {
        kind: record.kind,
        name: record.name,
        runs: 0,
        measuredRuns: 0,
        unmeasuredRuns: 0,
        tokens: 0,
        completed: 0,
        failed: 0,
        cancelled: 0,
        retries: 0,
        wastedTokens: 0,
        harnesses: new Set(),
        models: new Set(),
        first: null,
        last: null,
      };
      groups.set(key, group);
    }
    group.runs += 1;
    if (record.harness !== null && record.harness !== undefined) group.harnesses.add(record.harness);
    if (record.model !== null && record.model !== undefined) group.models.add(record.model);
    if (record.status === 'completed') group.completed += 1;
    else if (record.status === 'failed') group.failed += 1;
    else group.cancelled += 1;
    if ((record.attempt ?? 1) > 1) group.retries += 1;

    const total = valueOf(record.usage?.total_tokens);
    if (total === null) {
      group.unmeasuredRuns += 1;
    } else {
      group.measuredRuns += 1;
      group.tokens += total;
      // **Waste is the tokens of a run that did not finish, or that was a
      // retry.** A failed run's tokens were spent and bought nothing; a
      // retry's tokens were spent on work the first attempt already did.
      if (record.status !== 'completed' || (record.attempt ?? 1) > 1) group.wastedTokens += total;
    }

    const when = Date.parse(record.started_at);
    if (Number.isFinite(when)) {
      if (group.first === null || when < group.first) group.first = when;
      if (group.last === null || when > group.last) group.last = when;
    }
  }

  // **The period is the whole ledger's, not each part's.** A part that
  // ran once has no span of its own, and dividing its one run by a span
  // invented from its own timestamp says more about the arithmetic than
  // about the part. The period every rate is worked out over is the
  // period the records cover.
  let first = null;
  let last = null;
  for (const group of groups.values()) {
    if (group.first !== null && (first === null || group.first < first)) first = group.first;
    if (group.last !== null && (last === null || group.last > last)) last = group.last;
  }
  const spanDays = first === null || last === null ? null : Math.max(1, (last - first) / 86_400_000);

  const entries = [...groups.values()].map((group) => {
    const perWeek = spanDays === null ? null : group.runs / (spanDays / 7);
    const classified = group.runs >= MINIMUM_RUNS_TO_CLASSIFY && perWeek !== null;
    return {
      kind: group.kind,
      name: group.name,
      runs: group.runs,
      measured_runs: group.measuredRuns,
      unmeasured_runs: group.unmeasuredRuns,
      tokens: group.tokens,
      tokens_per_run: group.measuredRuns === 0 ? null : Math.round(group.tokens / group.measuredRuns),
      completed: group.completed,
      failed: group.failed,
      cancelled: group.cancelled,
      retries: group.retries,
      wasted_tokens: group.wastedTokens,
      waste_share: group.tokens === 0 ? null : group.wastedTokens / group.tokens,
      failure_rate: group.runs === 0 ? null : group.failed / group.runs,
      retry_rate: group.runs === 0 ? null : group.retries / group.runs,
      runs_per_week: perWeek,
      frequency: classified ? bandFor(perWeek) : 'not classified',
      period_days: spanDays,
      harnesses: [...group.harnesses].sort(),
      models: [...group.models].sort(),
    };
  });

  const measured = entries.filter((entry) => entry.measured_runs > 0);
  const unmeasured = entries.filter((entry) => entry.measured_runs === 0);

  return {
    by_total: [...measured].sort((a, b) => b.tokens - a.tokens),
    by_run: [...entries].sort((a, b) => b.runs - a.runs),
    by_waste: [...measured].sort((a, b) => b.wasted_tokens - a.wasted_tokens),
    by_frequency: [...measured].sort((a, b) => (b.runs_per_week ?? 0) - (a.runs_per_week ?? 0)),
    unmeasured,
    entries,
  };
}

/**
 * The totals of a set of records.
 *
 * **A total that cannot be taken is a gap, not a smaller number.** When
 * any record's tokens are unknown, the total is unknown: a partial sum
 * that reads as the whole is the estimate this layer refuses to make.
 */
export function totalsOf(records) {
  const list = Array.isArray(records) ? records : [];
  let tokens = 0;
  let measured = 0;
  let unmeasured = 0;
  let completed = 0;
  let failed = 0;
  let retried = 0;
  let duration = 0;
  let withDuration = 0;
  for (const record of list) {
    const total = valueOf(record.usage?.total_tokens);
    if (total === null) unmeasured += 1;
    else {
      measured += 1;
      tokens += total;
    }
    if (record.status === 'completed') completed += 1;
    else if (record.status === 'failed') failed += 1;
    if ((record.attempt ?? 1) > 1) retried += 1;
    if (typeof record.duration_ms === 'number') {
      duration += record.duration_ms;
      withDuration += 1;
    }
  }
  return {
    runs: list.length,
    measured_runs: measured,
    unmeasured_runs: unmeasured,
    tokens,
    tokens_known: unmeasured === 0,
    completed,
    failed,
    retried,
    duration_ms: withDuration === 0 ? null : duration,
  };
}

/**
 * The cost of one task, from the attempts that made it up.
 *
 * **A task that failed and was retried is one task that cost both
 * attempts.** The cost of a task is everything spent on it, and the
 * report says how many attempts it took.
 */
export function costPerTask(records, metersFor) {
  const list = Array.isArray(records) ? records : [];
  const tasks = new Map();
  for (const record of list) {
    const key = record.task_id ?? `${record.kind}:${record.name}:${record.started_at}`;
    let task = tasks.get(key);
    if (task === undefined) {
      task = { key, kind: record.kind, name: record.name, attempts: [], completed: false };
      tasks.set(key, task);
    }
    task.attempts.push(record);
    if (record.status === 'completed') task.completed = true;
  }
  const results = [];
  for (const task of tasks.values()) {
    const meters = metersFor(task.attempts);
    results.push({
      key: task.key,
      kind: task.kind,
      name: task.name,
      attempts: task.attempts.length,
      completed: task.completed,
      meters,
    });
  }
  return results;
}
