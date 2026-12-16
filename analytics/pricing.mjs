/**
 * Cost, in two meters that are never added together.
 *
 * **Running the kit costs money on two separate bills, and they are not the
 * same money.** One is the subscription: what the customer pays Luros for
 * the kit. The other is the model's own spend, on the customer's own
 * account, on the customer's own key, at the customer's own negotiated
 * price. Adding them produces a number that means nothing, and a report
 * that shows it is a report that is lying by addition.
 *
 * So every cost is a *meter*, every meter is named, and `sumMeters` refuses
 * to add two of them. The separation is not a heading in a document; it is
 * a function that throws.
 *
 * Three meters exist:
 *
 *   luros-subscription — what the customer pays for the kit.
 *   model-usage       — what the provider charges for the tokens.
 *   local-inference   — a model on the customer's own hardware. **There is
 *                       no API bill.** The costs are electricity and
 *                       elapsed time, and the kit can measure the time and
 *                       cannot measure either cost unless the customer
 *                       supplies a rate.
 *
 * **Every amount says what it is.** A cost derived from a price table is
 * `derived`, and carries the table's version. A cost the customer
 * configured is `configured`. A cost nobody can supply is `unavailable`,
 * with the reason. Nothing is presented as an actual cost that is not one.
 */

import { derived, gap, measured, sum, valueOf } from './measure.mjs';

/** The meters the kit knows about. */
export const METERS = {
  SUBSCRIPTION: 'luros-subscription',
  MODEL_USAGE: 'model-usage',
  LOCAL_INFERENCE: 'local-inference',
};

/** The version of the kit's own price table. */
export const PRICE_TABLE_VERSION = 'kit-default-2026-11';

/** The date the kit's own price table was last set. */
export const PRICE_TABLE_AS_OF = '2026-11-01';

/**
 * The kit's default prices, per million tokens, in US dollars.
 *
 * **These are defaults, not truth.** A customer on a plan, through a
 * reseller, or on a negotiated rate pays something else, and their invoice
 * is the authority. Every cost derived from this table carries the table's
 * version, and every report prints it, so a reader can tell what the
 * number was made of. A customer overrides any of them in one file.
 *
 * **A model is named here, and nowhere else in the kit.** The rule is
 * that the kit says how much model a routine needs and never which model,
 * because a model name belongs to one vendor and goes out of date. This
 * table is the exception and it is not the same thing: it *prices* a model
 * the person's own harness reported, it does not choose one. A run on a
 * model this table does not hold has **no price**, and that is a gap
 * rather than a zero — the difference between "this was free" and "we did
 * not know what this cost" is the difference between a useful report and a
 * comforting one. The table is dated and versioned for the same reason:
 * a price is true of a day and not of the next.
 */
export const BUILTIN_PRICES = {
  'claude-sonnet-4-5': { input: 3, cached_input: 0.3, cache_write: 3.75, output: 15 },
  'claude-opus-4-1': { input: 15, cached_input: 1.5, cache_write: 18.75, output: 75 },
  'claude-haiku-4-5': { input: 1, cached_input: 0.1, cache_write: 1.25, output: 5 },
  'anthropic/claude-sonnet-4.5': { input: 3, cached_input: 0.3, cache_write: 3.75, output: 15 },
  'gpt-4.1': { input: 2, cached_input: 0.5, cache_write: 0.5, output: 8 },
  'gpt-4.1-mini': { input: 0.4, cached_input: 0.1, cache_write: 0.1, output: 1.6 },
  'gpt-4o-mini': { input: 0.15, cached_input: 0.075, cache_write: 0.075, output: 0.6 },
  'gemini-2.0-flash': { input: 0.1, cached_input: 0.025, cache_write: 0.1, output: 0.4 },
};

/**
 * The price of a model, from the customer's table if there is one and from
 * the kit's table otherwise.
 *
 * The customer's table wins, because their invoice beats a default. The
 * result says which table it came from, because a cost that does not say
 * what it was made of cannot be checked.
 *
 * @param {string|null} model
 * @param {object} [configured] the customer's price table
 * @returns {{rates: object|null, source: string, currency: string, as_of: string}|null}
 */
export function priceFor(model, configured = {}) {
  if (typeof model !== 'string' || model.trim() === '') return null;
  const name = model.trim();
  const customer = configured?.[name];
  if (customer !== undefined && customer !== null) {
    return {
      rates: {
        input: numberOr(customer.input, customer.input_rate),
        cached_input: numberOr(customer.cached_input, customer.cached_input_rate),
        cache_write: numberOr(customer.cache_write, customer.cache_write_rate),
        output: numberOr(customer.output, customer.output_rate),
      },
      source: 'configured',
      currency: customer.currency ?? 'USD',
      as_of: customer.as_of ?? null,
    };
  }
  const builtin = BUILTIN_PRICES[name];
  if (builtin === undefined) return null;
  return {
    rates: {
      input: builtin.input,
      cached_input: builtin.cached_input,
      cache_write: builtin.cache_write,
      output: builtin.output,
    },
    source: PRICE_TABLE_VERSION,
    currency: 'USD',
    as_of: PRICE_TABLE_AS_OF,
  };
}

function numberOr(value, fallback) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof fallback === 'number' && Number.isFinite(fallback)) return fallback;
  return 0;
}

/**
 * The cost of one run, as the meters it belongs to.
 *
 * A run on a local model produces a local-inference meter and no usage
 * meter. A run on a hosted model produces a usage meter. A run whose model
 * has no price produces a usage meter whose amount is a gap.
 *
 * @param {object} record a run record
 * @param {object} [options]
 * @param {object} [options.prices] the customer's price table
 * @param {object} [options.subscription] the customer's subscription details
 * @param {object} [options.local] the local-inference settings
 * @returns {object[]} the meters
 */
export function metersForRun(record, { prices = {}, subscription = null, local = null } = {}) {
  const meters = [];
  if (record?.harness && isLocalHarness(record.harness)) {
    meters.push(localMeter(record, local));
    return meters;
  }
  meters.push(usageMeter(record, prices));
  if (subscription !== null) meters.push(subscriptionMeter(subscription));
  return meters;
}

/**
 * Whether a harness is one that runs on the customer's own hardware.
 */
export function isLocalHarness(name) {
  return name === 'ollama' || name === 'lmstudio' || name === 'llama.cpp';
}

/**
 * The usage meter for a run.
 *
 * **A run whose tokens were not measured has no cost, and the meter says
 * so.** The amount is a gap with the reason, not a zero. A zero here would
 * say "this run was free", which is a claim about the world that nobody
 * made.
 */
export function usageMeter(record, prices = {}) {
  const model = record?.model ?? null;
  const price = priceFor(model, prices);
  const currency = price?.currency ?? 'USD';

  if (price === null) {
    const reason = model === null
      ? 'the run did not name a model, so there is nothing to price'
      : `there is no price for the model "${model}"`;
    return meter({
      name: METERS.MODEL_USAGE,
      label: 'Model usage on your own account',
      currency,
      amount: gap('price-table', reason),
      basis: 'tokens-times-price-table',
      priceSource: null,
      pricedRuns: 0,
      unpricedRuns: 1,
      partial: gap('price-table', reason),
      note: 'This run is not included in the usage total, because the kit does not know what it cost.',
    });
  }

  const usage = record?.usage ?? {};
  const parts = [
    { key: 'input_tokens', rate: price.rates.input },
    { key: 'cached_input_tokens', rate: price.rates.cached_input },
    { key: 'cache_write_tokens', rate: price.rates.cache_write },
    { key: 'output_tokens', rate: price.rates.output },
  ];
  const missing = [];
  let amount = 0;
  for (const part of parts) {
    const measurementValue = usage[part.key];
    const value = valueOf(measurementValue);
    if (value === null) {
      missing.push(part.key);
      continue;
    }
    amount += (value * part.rate) / 1_000_000;
  }
  if (missing.length > 0) {
    const reason = `the run's ${missing.join(' and ')} were not measured, so its cost is not known`;
    return meter({
      name: METERS.MODEL_USAGE,
      label: 'Model usage on your own account',
      currency,
      amount: gap('price-table', reason),
      basis: 'tokens-times-price-table',
      priceSource: price.source,
      pricedRuns: 0,
      unpricedRuns: 1,
      partial: gap('price-table', reason),
      note: 'This run is not included in the usage total, because the kit does not know what it cost.',
    });
  }

  return meter({
    name: METERS.MODEL_USAGE,
    label: 'Model usage on your own account',
    currency,
    amount: derived(amount, price.source, `the run's tokens priced at the ${price.source} table`),
    basis: 'tokens-times-price-table',
    priceSource: price.source,
    pricedRuns: 1,
    unpricedRuns: 0,
    partial: derived(amount, price.source, `the run's tokens priced at the ${price.source} table`),
    note: null,
  });
}

/**
 * The local-inference meter.
 *
 * **There is no API bill and the kit does not pretend otherwise.** The
 * amount is null with the reason saying why. The elapsed time is measured
 * and reported, because that is the part of the cost the kit *can* see.
 * A customer who wants their hardware costed supplies an hourly rate, and
 * then the amount is derived from that rate and says so.
 */
export function localMeter(record, local = null) {
  const duration = typeof record?.duration_ms === 'number' ? record.duration_ms : null;
  const wallTime = duration === null
    ? gap('unknown', 'the run did not record how long it took')
    : measured(duration, 'kit', 'the elapsed time of the run');

  const rate = local?.hourly_rate;
  if (typeof rate === 'number' && Number.isFinite(rate) && duration !== null) {
    const amount = (duration / 3_600_000) * rate;
    return meter({
      name: METERS.LOCAL_INFERENCE,
      label: 'Local model on your own hardware',
      currency: local.currency ?? 'USD',
      amount: derived(amount, 'configured', 'the elapsed time of the run at the configured hourly rate'),
      basis: 'configured-local-rate',
      priceSource: 'configured',
      pricedRuns: 1,
      unpricedRuns: 0,
      partial: derived(amount, 'configured', 'the elapsed time of the run at the configured hourly rate'),
      note: 'There is no API bill for a local model. This figure is the run\'s share of your own hardware at the rate you configured.',
      wallTimeMs: wallTime,
    });
  }

  const reason = 'a local model has no API bill, and no hourly rate is configured for your hardware';
  return meter({
    name: METERS.LOCAL_INFERENCE,
    label: 'Local model on your own hardware',
    currency: null,
    amount: gap('none', reason),
    basis: 'no-api-bill',
    priceSource: null,
    pricedRuns: 0,
    unpricedRuns: 1,
    partial: gap('none', reason),
    note: 'There is no API bill for a local model. The real costs are your hardware and the time the call took; the time is below, and the hardware cost is not measured here. Configure an hourly rate to see it costed.',
    wallTimeMs: wallTime,
  });
}

/**
 * The subscription meter.
 *
 * The kit does not know what a customer pays, so the customer tells it.
 * **An unconfigured subscription is a gap, not a zero** — a customer who
 * has not set it has not said the kit is free.
 */
export function subscriptionMeter(subscription) {
  const amount = subscription?.amount;
  const currency = subscription?.currency ?? null;
  if (typeof amount !== 'number' || !Number.isFinite(amount) || currency === null) {
    const reason = 'the project has not configured what its Luros subscription costs';
    return meter({
      name: METERS.SUBSCRIPTION,
      label: 'Your Luros subscription',
      currency,
      amount: gap('config', reason),
      basis: 'configured-plan-price',
      priceSource: 'configured',
      pricedRuns: 0,
      unpricedRuns: 1,
      partial: gap('config', reason),
      note: 'Set the subscription amount in the analytics config to see this meter carry a number.',
    });
  }
  const detail = subscription.plan
    ? `the configured price of the ${subscription.plan} plan`
    : 'the configured subscription price';
  const priced = measured(amount, 'config', detail);
  return meter({
    name: METERS.SUBSCRIPTION,
    label: 'Your Luros subscription',
    currency,
    amount: priced,
    basis: 'configured-plan-price',
    priceSource: 'configured',
    pricedRuns: 1,
    unpricedRuns: 0,
    partial: priced,
    note: null,
  });
}

/**
 * A meter, in the shape every meter has.
 */
function meter({
  name,
  label,
  currency,
  amount,
  basis,
  priceSource,
  pricedRuns,
  unpricedRuns,
  partial,
  note,
  wallTimeMs = null,
}) {
  return {
    meter: name,
    label,
    currency,
    amount,
    basis,
    price_source: priceSource,
    priced_runs: pricedRuns,
    unpriced_runs: unpricedRuns,
    partial_amount: partial,
    note,
    wall_time_ms: wallTimeMs,
  };
}

/**
 * Adds the meters of several runs.
 *
 * **Two bills are never added.** The function throws when it is given
 * meters with different names, so the mistake cannot reach a report.
 *
 * @param {object[]} meters
 * @param {string} [name] the meter to total; when omitted every meter must be the same one
 * @returns {object|null} the total meter
 */
export function sumMeters(meters, name = null) {
  const list = Array.isArray(meters) ? meters : [];
  if (list.length === 0) return null;
  const names = [...new Set(list.map((entry) => entry.meter))];
  if (name === null && names.length > 1) {
    throw new Error(
      `two bills cannot be added: ${names.join(' and ')}. `
      + 'The Luros subscription and the model usage are separate meters and are reported separately.',
    );
  }
  const wanted = name ?? names[0];
  const chosen = list.filter((entry) => entry.meter === wanted);
  if (chosen.length === 0) return null;

  const priced = chosen.filter((entry) => entry.amount.source !== 'unavailable');
  const unpriced = chosen.length - priced.length;
  const pricedAmount = sum(priced.map((entry) => entry.amount), 'kit', `the ${wanted} amounts added together`);
  const currency = chosen.find((entry) => entry.currency !== null)?.currency ?? null;
  const amount = unpriced === 0
    ? pricedAmount
    : gap('kit', `${unpriced} of ${chosen.length} runs could not be priced, so the total is not known`);
  const partial = pricedAmount;

  return {
    ...chosen[0],
    currency,
    amount,
    priced_runs: priced.length,
    unpriced_runs: unpriced,
    partial_amount: partial,
    note: unpriced === 0
      ? chosen[0].note
      : `This total is not known: ${unpriced} of ${chosen.length} runs could not be priced. The figure in the partial column covers the ${priced.length} that could.`,
  };
}

/**
 * The meters of a set of records, totalled per meter.
 *
 * The subscription is not multiplied by the number of runs. It is one
 * subscription, whatever the kit did in the month.
 *
 * @param {object[]} records
 * @param {object} [options] the same options as `metersForRun`
 * @returns {object[]} one total per meter
 */
export function metersForRecords(records, options = {}) {
  const list = Array.isArray(records) ? records : [];
  const all = [];
  for (const record of list) all.push(...metersForRun(record, options));
  const totals = [];
  for (const name of new Set(all.map((entry) => entry.meter))) {
    const total = sumMeters(all.filter((entry) => entry.meter === name), name);
    if (total === null) continue;
    if (name === METERS.SUBSCRIPTION) {
      // **One subscription, not one per run.**
      totals.push({ ...total, priced_runs: list.length, unpriced_runs: 0 });
      continue;
    }
    totals.push(total);
  }
  return totals;
}
