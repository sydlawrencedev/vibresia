/**
 * Budgets, and the warning that fires before one is reached.
 *
 * **The warning is the point.** A budget that only tells a customer they
 * have overspent is a bill. A budget that warns at the configured
 * threshold is a control, and the threshold is the customer's: the kit
 * does not decide when to worry on somebody's behalf.
 *
 * Two rules make the warning trustworthy:
 *
 *   - **The threshold is the configured one.** A budget of fifty dollars
 *     that warns at eighty percent fires at forty, and at forty-five
 *     hundredths of a percent. There is no rounding in between.
 *   - **A budget is checked against its own meter only.** The Luros
 *     subscription has its own budget and the model's usage has its own,
 *     and one is never measured against the other.
 *
 * **Currencies are never converted.** A budget in pounds against a spend in
 * dollars is a comparison the kit cannot make, so the answer is "unknown"
 * with the reason, not a guess at a rate. And a spend that could not be
 * priced is not a spend of zero: when the known part of a spend already
 * crosses the threshold the warning still fires, because the warning that
 * fires too late is the one that was not worth having.
 */

import { derived, gap, measured, valueOf } from './measure.mjs';

/** The states a budget can be in. */
export const BUDGET_STATES = ['ok', 'warning', 'exceeded', 'unknown'];

/**
 * The share of a budget at which the warning fires, when the budget does
 * not say.
 */
export const DEFAULT_WARN_AT = 0.8;

/**
 * Checks one budget against one meter's spend.
 *
 * @param {object} budget `{ meter, currency, limit, warn_at }`
 * @param {object|null} meter the meter's total, from `sumMeters`
 * @returns {object} the verdict
 */
export function evaluateBudget(budget, meter) {
  const limit = budget?.limit;
  const warnAt = typeof budget?.warn_at === 'number' && Number.isFinite(budget.warn_at)
    ? budget.warn_at
    : DEFAULT_WARN_AT;

  const base = {
    meter: budget?.meter ?? null,
    currency: budget?.currency ?? null,
    limit: typeof limit === 'number' ? limit : null,
    warn_at: warnAt,
    state: 'unknown',
    ratio: null,
    amount: null,
    partial_amount: null,
    reason: null,
  };

  if (typeof limit !== 'number' || !Number.isFinite(limit) || limit <= 0) {
    return { ...base, reason: 'the budget has no usable limit' };
  }
  if (meter === null || meter === undefined) {
    return { ...base, reason: 'nothing was recorded against this meter' };
  }
  if (meter.meter !== budget.meter) {
    return { ...base, reason: `the spend is on the "${meter.meter}" meter and the budget is on the "${budget.meter}" meter` };
  }
  if (budget.currency !== null && meter.currency !== null && budget.currency !== meter.currency) {
    return {
      ...base,
      currency: meter.currency,
      reason: `the budget is in ${budget.currency} and the spend is in ${meter.currency}, and the kit does not convert between currencies`,
    };
  }

  const partial = valueOf(meter.partial_amount ?? meter.amount);
  const total = valueOf(meter.amount);

  if (partial === null) {
    return {
      ...base,
      currency: meter.currency,
      reason: meter.amount?.detail ?? 'the spend could not be worked out',
    };
  }

  // **The known part decides the warning.** When the total is unknown the
  // partial is what there is, and the partial is a floor: the real spend
  // is at least this much. A floor that has already crossed the threshold
  // means the threshold has been crossed.
  const ratio = partial / limit;
  const crossed = partial >= limit * warnAt;

  if (crossed === false) {
    return {
      ...base,
      state: total === null ? 'unknown' : 'ok',
      currency: meter.currency,
      ratio,
      amount: total === null ? gap('kit', 'the total spend is not known') : measured(total, 'kit', 'the spend against this budget'),
      partial_amount: measured(partial, 'kit', 'the spend against this budget'),
      reason: total === null
        ? `the spend is at least ${ratio.toFixed(4)} of the budget, which is under the threshold, but the total is not known`
        : null,
    };
  }

  const exceeded = partial > limit;
  const state = exceeded ? 'exceeded' : 'warning';
  const reason = exceeded
    ? `the spend is ${partial} against a limit of ${limit}`
    : `the spend is ${partial} against a limit of ${limit}, and the warning threshold is ${warnAt}`;

  return {
    ...base,
    state,
    currency: meter.currency,
    ratio,
    amount: total === null
      ? gap('kit', `${reason}, and the total is not known because some runs could not be priced`)
      : measured(total, 'kit', 'the spend against this budget'),
    partial_amount: measured(partial, 'kit', 'the spend against this budget'),
    reason,
  };
}

/**
 * Checks every budget against the meters.
 *
 * @param {object[]} budgets
 * @param {object[]} meters the meter totals
 * @returns {object[]} one verdict per budget
 */
export function evaluateBudgets(budgets, meters) {
  const list = Array.isArray(budgets) ? budgets : [];
  const totals = Array.isArray(meters) ? meters : [];
  return list.map((budget) => {
    const meter = totals.find((entry) => entry.meter === budget.meter) ?? null;
    return evaluateBudget(budget, meter);
  });
}

/**
 * Projects what the month will cost, from what it has cost so far.
 *
 * **This is a forecast and it says so.** It is a straight-line projection
 * of the spend so far at the same daily rate, and it is `derived`, never
 * `measured`. A run that happens next week changes it; a run that does not
 * happen changes it too. The report prints it beside the actual figure
 * and never instead of it.
 *
 * @param {object} meter the meter's total
 * @param {object} options
 * @param {string} options.month the month, as `YYYY-MM`
 * @param {number} options.dayOfMonth
 * @param {number} options.daysInMonth
 * @returns {object|null} the forecast
 */
export function forecast(meter, { month, dayOfMonth, daysInMonth }) {
  if (meter === null || meter === undefined) return null;
  const partial = valueOf(meter.partial_amount ?? meter.amount);
  if (partial === null) return null;
  if (!Number.isFinite(dayOfMonth) || dayOfMonth < 1) return null;
  if (!Number.isFinite(daysInMonth) || daysInMonth < dayOfMonth) return null;
  const projected = (partial / dayOfMonth) * daysInMonth;
  return {
    meter: meter.meter,
    currency: meter.currency,
    amount: derived(
      projected,
      'kit',
      `the spend so far in ${month} projected at the same daily rate to the end of the month`,
    ),
    basis: 'straight-line-projection',
    days_so_far: dayOfMonth,
    days_in_month: daysInMonth,
  };
}
