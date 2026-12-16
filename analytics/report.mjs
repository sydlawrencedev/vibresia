/**
 * The report.
 *
 * **Two bills, two sections, never one number.** The report opens with
 * what ran, then shows the tokens, then shows the cost — and the cost is
 * a list of meters, one per bill, each with its own currency and its own
 * basis. **They are not added, and the report says in words that they are
 * not added**, because a reader who has been told "the kit costs X" will
 * remember X and forget which bill it came from.
 *
 * Everything in the report that is not a measurement says so:
 *
 *   - a figure nobody could measure is a gap, printed as "not measured"
 *     with the reason beside it;
 *   - a figure worked out from other figures is marked derived;
 *   - the forecast is marked as a projection;
 *   - the time saved is marked as an estimate, and is never in the same
 *     column as a measurement.
 *
 * The report is also where the attribution lives, and the correlation
 * links and the causal links are in separate sections with separate
 * headings. A reader cannot reach the causal section without passing the
 * heading that says what it is.
 */

import { evaluateBudgets, forecast } from './budget.mjs';
import { describeLink, recommend, splitLinks } from './attribution.mjs';
import { derived, gap, measured, valueOf } from './measure.mjs';
import { metersForRun, sumMeters, METERS } from './pricing.mjs';
import { costPerTask, rankConsumers, totalsOf } from './ranking.mjs';

/**
 * Builds the report.
 *
 * @param {object} options
 * @param {object[]} options.records the run records in the period
 * @param {object} options.config the analytics configuration
 * @param {object[]} [options.sources] the source snapshots
 * @param {object[]} [options.links] the recorded attribution links
 * @param {object} [options.period] `{ from, to, label }`
 * @returns {object} the report
 */
export function buildReport({ records = [], config = {}, sources = [], links = [], period = null } = {}) {
  const list = Array.isArray(records) ? records : [];
  const totals = totalsOf(list);
  const ranking = rankConsumers(list);

  const prices = config?.prices ?? {};
  const subscription = config?.subscription ?? null;
  const local = config?.local ?? null;
  const meterOptions = { prices, subscription, local };

  const cost = buildCost(list, meterOptions);
  const failed = list.filter((record) => record.status !== 'completed');
  const retried = list.filter((record) => (record.attempt ?? 1) > 1);
  const tasks = costPerTask(list, (attempts) => metersForRecords(attempts, meterOptions));

  const byModel = groupBy(list, (record) => record.model ?? 'not named');
  const byAgent = ranking.entries.filter((entry) => entry.kind === 'agent');
  const byRoutine = ranking.entries.filter((entry) => entry.kind === 'routine');

  const budget = evaluateBudgets(config?.budgets ?? [], cost.meters);
  const projected = cost.meters
    .map((meter) => forecast(meter, period ?? { month: null, dayOfMonth: null, daysInMonth: null }))
    .filter((entry) => entry !== null);

  const split = splitLinks(links);

  return {
    schema: 'luros.analytics.report/1',
    generated_at: new Date().toISOString(),
    period: period ?? { from: null, to: null, label: null },
    runs: {
      total: totals.runs,
      measured: totals.measured_runs,
      unmeasured: totals.unmeasured_runs,
      completed: totals.completed,
      failed: totals.failed,
      retried: totals.retried,
      duration_ms: totals.duration_ms,
    },
    usage: {
      totals: usageTotals(list),
      by_agent: byAgent,
      by_routine: byRoutine,
      by_model: byModel.map((group) => ({
        model: group.key,
        runs: group.records.length,
        tokens: sumValues(group.records, 'total_tokens'),
        measured_runs: group.records.filter((record) => valueOf(record.usage?.total_tokens) !== null).length,
        unmeasured_runs: group.records.filter((record) => valueOf(record.usage?.total_tokens) === null).length,
        cost: sumMeters(group.records.flatMap((record) => metersForRun(record, meterOptions)), METERS.MODEL_USAGE),
      })),
    },
    cost: {
      // **The two meters, side by side, as separate entries.**
      meters: cost.meters,
      separation: 'The Luros subscription and the model usage are separate bills in separate currencies, paid to separate parties. They are not added here and must not be added downstream.',
    },
    cost_per_task: tasks.map((task) => ({
      key: task.key,
      kind: task.kind,
      name: task.name,
      attempts: task.attempts,
      completed: task.completed,
      usage: sumMeters(task.meters.filter((meter) => meter.meter === METERS.MODEL_USAGE), METERS.MODEL_USAGE),
    })),
    failed_and_retried: {
      failed_runs: failed.length,
      retried_runs: retried.length,
      tokens: sumValues(failed, 'total_tokens'),
      retried_tokens: sumValues(retried, 'total_tokens'),
      meters: metersForRecords(failed, meterOptions),
      retried_meters: metersForRecords(retried, meterOptions),
      note: 'These tokens were spent and bought no completed work. A run that was retried spent its tokens twice: once on the attempt that did not land and once on the one that did.',
    },
    budget,
    forecast: projected,
    estimates: timeSaved(list, config),
    expensive: ranking.by_total.slice(0, 10),
    inefficient: inefficientParts(ranking),
    unmeasured: ranking.unmeasured,
    sources: sources.map((snapshot) => ({
      source: snapshot.source,
      available: snapshot.available,
      reason: snapshot.reason,
      read_at: snapshot.read_at,
      summary: sourceSummary(snapshot),
    })),
    attribution: {
      correlation: split.correlation.map((link) => ({
        id: link.id,
        text: describeLink(link),
        basis: link.basis,
        caveats: link.caveats,
        activity: link.activity,
        outcome: link.outcome,
      })),
      causal: split.causal.map((link) => ({
        id: link.id,
        text: describeLink(link),
        method: link.experiment?.method ?? null,
        control: link.experiment?.control ?? null,
        activity: link.activity,
        outcome: link.outcome,
      })),
      invalid: split.invalid.length,
      recommendations: recommend(links),
    },
    gaps: collectGaps(list),
  };
}

/**
 * The cost of a set of records, as one entry per meter.
 */
function buildCost(records, meterOptions) {
  const all = records.flatMap((record) => metersForRun(record, meterOptions));
  const meters = [];
  for (const name of new Set(all.map((entry) => entry.meter))) {
    const total = sumMeters(all.filter((entry) => entry.meter === name), name);
    if (total !== null) meters.push(total);
  }
  return { meters };
}

/**
 * The meters of a set of records.
 */
function metersForRecords(records, meterOptions) {
  const all = records.flatMap((record) => metersForRun(record, meterOptions));
  const meters = [];
  for (const name of new Set(all.map((entry) => entry.meter))) {
    const total = sumMeters(all.filter((entry) => entry.meter === name), name);
    if (total !== null) meters.push(total);
  }
  return meters;
}

/**
 * The token totals of a set of records, per bucket.
 */
function usageTotals(records) {
  const buckets = ['input_tokens', 'cached_input_tokens', 'cache_write_tokens', 'output_tokens', 'total_tokens'];
  const out = {};
  for (const bucket of buckets) {
    let total = 0;
    let known = 0;
    let unknown = 0;
    for (const record of records) {
      const value = valueOf(record.usage?.[bucket]);
      if (value === null) unknown += 1;
      else {
        known += 1;
        total += value;
      }
    }
    out[bucket] = {
      value: known,
      total: unknown === 0 ? total : null,
      known_runs: known,
      unknown_runs: unknown,
    };
  }
  return out;
}

/**
 * The sum of a usage bucket over a set of records.
 */
function sumValues(records, bucket) {
  let total = 0;
  let unknown = 0;
  for (const record of records) {
    const value = valueOf(record.usage?.[bucket]);
    if (value === null) unknown += 1;
    else total += value;
  }
  return { value: unknown === 0 ? total : null, known_runs: records.length - unknown, unknown_runs: unknown };
}

/**
 * Groups records by a key.
 */
function groupBy(records, key) {
  const groups = new Map();
  for (const record of records) {
    const name = key(record);
    let group = groups.get(name);
    if (group === undefined) {
      group = { key: name, records: [] };
      groups.set(name, group);
    }
    group.records.push(record);
  }
  return [...groups.values()].sort((a, b) => b.records.length - a.records.length);
}

/**
 * The parts that spent the most on work that did not land.
 *
 * **Waste is tokens spent on a run that failed or was retried.** A part
 * with a high waste share is a part that is being run again and again for
 * nothing, which is a different problem from a part that is simply
 * expensive.
 */
function inefficientParts(ranking) {
  return ranking.entries
    .filter((entry) => entry.runs > 0)
    .map((entry) => ({
      kind: entry.kind,
      name: entry.name,
      runs: entry.runs,
      failure_rate: entry.failure_rate,
      retry_rate: entry.retry_rate,
      waste_share: entry.waste_share,
      tokens_per_run: entry.tokens_per_run,
      tokens_per_completed: entry.completed === 0 ? null : Math.round(entry.tokens / entry.completed),
      frequency: entry.frequency,
    }))
    .sort((a, b) => (b.waste_share ?? 0) - (a.waste_share ?? 0) || (b.failure_rate ?? 0) - (a.failure_rate ?? 0));
}

/**
 * The estimated time the kit saved.
 *
 * **This is an estimate and it is not a measurement.** It comes from a
 * rate the customer sets — how long they think the same work would take a
 * person — multiplied by the tasks that completed. The rate is an
 * assumption somebody made, and the number inherits that.
 *
 * With no rate configured there is no estimate at all: the kit does not
 * have a basis for one, and it does not borrow one from elsewhere.
 */
function timeSaved(records, config) {
  const minutes = config?.estimates?.manual_minutes_per_task;
  if (typeof minutes !== 'number' || !Number.isFinite(minutes) || minutes <= 0) {
    return [{
      name: 'time saved',
      value: null,
      source: 'unavailable',
      basis: 'estimate',
      reason: 'no estimate of the time a task takes a person is configured, so there is no basis for a time saved figure',
    }];
  }
  const completed = records.filter((record) => record.status === 'completed').length;
  const totalMinutes = completed * minutes;
  return [{
    name: 'time saved',
    value: totalMinutes,
    unit: 'minutes',
    source: 'derived',
    basis: 'estimate',
    reason: 'the tasks that completed, multiplied by the configured estimate of the minutes a task takes a person. This is an estimate of an assumption, not a measurement of anything.',
    completed_tasks: completed,
    minutes_per_task: minutes,
  }];
}

/**
 * The gaps in a set of records.
 */
function collectGaps(records) {
  const gaps = [];
  for (const record of records) {
    for (const entry of record.gaps ?? []) {
      gaps.push({
        run: record.id,
        kind: record.kind,
        name: record.name,
        field: entry.field,
        origin: entry.origin,
        reason: entry.reason,
      });
    }
  }
  return gaps;
}

/**
 * The headline figures of a source snapshot.
 */
function sourceSummary(snapshot) {
  if (snapshot.source === 'gsc') {
    return {
      clicks: snapshot.current?.clicks ?? null,
      impressions: snapshot.current?.impressions ?? null,
      ctr: snapshot.current?.ctr ?? null,
      position: snapshot.current?.position ?? null,
      clicks_previous: snapshot.previous?.clicks ?? null,
      impressions_previous: snapshot.previous?.impressions ?? null,
    };
  }
  if (snapshot.source === 'posthog') {
    return { conversions: snapshot.conversions ?? null, counts: snapshot.counts ?? {} };
  }
  if (snapshot.source === 'ai-visibility') {
    return {
      points: (snapshot.series ?? []).length,
      latest: (snapshot.series ?? [])[(snapshot.series ?? []).length - 1] ?? null,
    };
  }
  if (snapshot.source === 'ads') {
    return { campaigns: snapshot.campaigns ?? {} };
  }
  return {};
}

/**
 * A measurement, printed for a report.
 *
 * **A gap prints as the reason, not as a zero.** A report that prints
 * zeroes for unknown figures is a report that reads as though nothing is
 * missing.
 */
export function printMeasurement(measurementValue, { currency = null, digits = 4 } = {}) {
  if (measurementValue === null || measurementValue === undefined) return 'not measured';
  if (measurementValue.source === 'unavailable') {
    return `not measured (${measurementValue.detail ?? 'no source reported it'})`;
  }
  const value = measurementValue.value;
  const shown = Number.isInteger(value) ? String(value) : value.toFixed(digits).replace(/\.?0+$/, '');
  const unit = currency === null ? '' : ` ${currency}`;
  const suffix = measurementValue.source === 'derived' ? ' (derived)' : '';
  return `${shown}${unit}${suffix}`;
}

/**
 * The report, as markdown.
 *
 * The two cost meters get their own table and their own heading, and the
 * line between them says they are not added.
 */
export function renderReportMarkdown(report) {
  const lines = [];
  const period = report.period?.label ? ` — ${report.period.label}` : '';
  lines.push(`# Usage and cost report${period}`);
  lines.push('');
  lines.push(`Generated ${report.generated_at}.`);
  lines.push('');

  lines.push('## What ran');
  lines.push('');
  lines.push(`- **Runs**: ${report.runs.total} (${report.runs.measured} measured, ${report.runs.unmeasured} not measured)`);
  lines.push(`- **Completed**: ${report.runs.completed}; **failed**: ${report.runs.failed}; **retried**: ${report.runs.retried}`);
  lines.push('');

  lines.push('## Tokens');
  lines.push('');
  lines.push('| Bucket | Total | Measured runs | Runs not measured |');
  lines.push('|---|---|---|---|');
  for (const [bucket, value] of Object.entries(report.usage.totals)) {
    lines.push(`| ${bucket} | ${value.total === null ? 'not measured' : value.total} | ${value.known_runs} | ${value.unknown_runs} |`);
  }
  lines.push('');

  lines.push('## Cost');
  lines.push('');
  lines.push(`**${report.cost.separation}**`);
  lines.push('');
  lines.push('| Meter | What it is | Currency | Amount | Basis | Runs priced | Runs not priced |');
  lines.push('|---|---|---|---|---|---|---|');
  for (const meter of report.cost.meters) {
    lines.push(`| \`${meter.meter}\` | ${meter.label} | ${meter.currency ?? 'none'} | ${printMeasurement(meter.amount, { currency: meter.currency })} | ${meter.basis} | ${meter.priced_runs} | ${meter.unpriced_runs} |`);
  }
  lines.push('');
  for (const meter of report.cost.meters) {
    if (meter.note === null) continue;
    lines.push(`- **${meter.label}**: ${meter.note}`);
  }
  if (report.cost.meters.length === 0) {
    lines.push('- Nothing was costed: no runs were recorded in this period.');
  }
  lines.push('');

  lines.push('## Cost per completed task');
  lines.push('');
  if (report.cost_per_task.length === 0) {
    lines.push('No tasks were recorded in this period.');
  } else {
    lines.push('| Task | Attempts | Completed | Usage cost |');
    lines.push('|---|---|---|---|');
    for (const task of report.cost_per_task) {
      lines.push(`| ${task.name} (${task.kind}) | ${task.attempts} | ${task.completed ? 'yes' : 'no'} | ${printMeasurement(task.usage?.amount, { currency: task.usage?.currency })} |`);
    }
  }
  lines.push('');

  lines.push('## What failed, and what was retried');
  lines.push('');
  lines.push(`- **Failed runs**: ${report.failed_and_retried.failed_runs}`);
  lines.push(`- **Retried runs**: ${report.failed_and_retried.retried_runs}`);
  lines.push(`- **Tokens spent on failed runs**: ${report.failed_and_retried.tokens.value === null ? 'not measured' : report.failed_and_retried.tokens.value}`);
  lines.push(`- ${report.failed_and_retried.note}`);
  lines.push('');

  lines.push('## Budget');
  lines.push('');
  if (report.budget.length === 0) {
    lines.push('No budget is configured.');
  } else {
    lines.push('| Meter | Limit | Warn at | State | Spent | Note |');
    lines.push('|---|---|---|---|---|---|');
    for (const entry of report.budget) {
      lines.push(`| \`${entry.meter}\` | ${entry.limit ?? 'not set'} ${entry.currency ?? ''} | ${entry.warn_at} | ${entry.state} | ${printMeasurement(entry.amount, { currency: entry.currency })} | ${entry.reason ?? ''} |`);
    }
  }
  lines.push('');

  if (report.forecast.length > 0) {
    lines.push('## Forecast');
    lines.push('');
    lines.push('**These are projections, not measurements.** A projection is what the spend so far implies if the rest of the month continues at the same rate.');
    lines.push('');
    lines.push('| Meter | Projected | Basis |');
    lines.push('|---|---|---|');
    for (const entry of report.forecast) {
      lines.push(`| \`${entry.meter}\` | ${printMeasurement(entry.amount, { currency: entry.currency })} | ${entry.basis} |`);
    }
    lines.push('');
  }

  lines.push('## Estimates');
  lines.push('');
  lines.push('**Nothing in this section is a measurement.**');
  lines.push('');
  for (const estimate of report.estimates) {
    if (estimate.value === null) {
      lines.push(`- **${estimate.name}**: not available. ${estimate.reason}`);
      continue;
    }
    lines.push(`- **${estimate.name}**: ${estimate.value} ${estimate.unit} — an estimate. ${estimate.reason}`);
  }
  lines.push('');

  lines.push('## The biggest consumers');
  lines.push('');
  if (report.expensive.length === 0) {
    lines.push('No tokens were measured in this period.');
  } else {
    lines.push('| Part | Runs | Tokens | Tokens per run | Runs per week | Frequency |');
    lines.push('|---|---|---|---|---|---|');
    for (const entry of report.expensive) {
      lines.push(`| ${entry.name} (${entry.kind}) | ${entry.runs} | ${entry.tokens} | ${entry.tokens_per_run ?? 'not measured'} | ${entry.runs_per_week === null ? 'not known' : entry.runs_per_week.toFixed(2)} | ${entry.frequency} |`);
    }
  }
  lines.push('');

  lines.push('## The inefficient parts');
  lines.push('');
  if (report.inefficient.length === 0) {
    lines.push('Nothing ran in this period.');
  } else {
    lines.push('| Part | Runs | Failure rate | Retry rate | Tokens per completed task |');
    lines.push('|---|---|---|---|---|');
    for (const entry of report.inefficient) {
      lines.push(`| ${entry.name} (${entry.kind}) | ${entry.runs} | ${entry.failure_rate === null ? 'not known' : `${(entry.failure_rate * 100).toFixed(0)}%`} | ${entry.retry_rate === null ? 'not known' : `${(entry.retry_rate * 100).toFixed(0)}%`} | ${entry.tokens_per_completed ?? 'not measured'} |`);
    }
  }
  lines.push('');

  if (report.unmeasured.length > 0) {
    lines.push('## Ran but not measured');
    lines.push('');
    lines.push('**These parts ran and the kit does not know what they cost.** A harness that does not report usage is the usual reason.');
    lines.push('');
    lines.push('| Part | Runs |');
    lines.push('|---|---|');
    for (const entry of report.unmeasured) {
      lines.push(`| ${entry.name} (${entry.kind}) | ${entry.runs} |`);
    }
    lines.push('');
  }

  lines.push('## Where the results came from');
  lines.push('');
  for (const source of report.sources) {
    lines.push(`- **${source.source}**: ${source.available ? 'connected' : `not connected — ${source.reason}`}`);
  }
  if (report.sources.length === 0) {
    lines.push('- No source was read for this period.');
  }
  lines.push('');

  lines.push('## What the work is associated with');
  lines.push('');
  lines.push('### Correlation, not causation');
  lines.push('');
  lines.push('**These are things that happened alongside each other. Nothing here shows that one caused the other.**');
  lines.push('');
  if (report.attribution.correlation.length === 0) {
    lines.push('No correlation was recorded.');
  }
  for (const link of report.attribution.correlation) {
    lines.push(`- ${link.text}`);
  }
  lines.push('');
  lines.push('### Causation');
  lines.push('');
  lines.push('**Each of these is backed by a controlled comparison with a stated counterfactual.**');
  lines.push('');
  if (report.attribution.causal.length === 0) {
    lines.push('No causal claim was established. Nothing in this report asserts that the kit caused any result.');
  }
  for (const link of report.attribution.causal) {
    lines.push(`- ${link.text}`);
  }
  lines.push('');

  lines.push('## What to do next');
  lines.push('');
  if (report.attribution.recommendations.length === 0) {
    lines.push('No recommendation rests on a measured result yet.');
  }
  for (const recommendation of report.attribution.recommendations) {
    lines.push(`- ${recommendation.recommendation} _(${recommendation.strength})_`);
  }
  lines.push('');

  lines.push('## What was not measured');
  lines.push('');
  if (report.gaps.length === 0) {
    lines.push('Nothing was missing from the records.');
  } else {
    const reasons = new Map();
    for (const entry of report.gaps) {
      const key = `${entry.field}: ${entry.reason}`;
      reasons.set(key, (reasons.get(key) ?? 0) + 1);
    }
    lines.push('| Gap | Times |');
    lines.push('|---|---|');
    for (const [key, count] of [...reasons.entries()].sort((a, b) => b[1] - a[1])) {
      lines.push(`| ${key} | ${count} |`);
    }
  }
  lines.push('');

  return `${lines.join('\n')}`;
}
