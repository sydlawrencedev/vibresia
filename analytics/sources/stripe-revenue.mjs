/**
 * Read-only Stripe commercial-outcome connector.
 *
 * Reads aggregate sign-ups, trial-to-paid conversions, new MRR / net revenue,
 * and blended CAC inputs using a strictly read-only Stripe restricted key
 * (`rk_live_*` / `rk_test_*`). Never issues write/mutation calls and never
 * persists end-customer PII (emails, names, cards, addresses).
 */

import { derived, gap, measured } from '../measure.mjs';

export const SOURCE = 'revenue';
export const DEFAULT_DAYS = 30;
export const STRIPE_API_ORIGIN = 'https://api.stripe.com/v1';

/** Only read-only restricted keys (`rk_*`) are accepted by default. */
export function isReadOnlyStripeKey(key) {
  return typeof key === 'string' && /^rk_(live|test)_[A-Za-z0-9]+$/.test(key.trim());
}

async function fetchStripeGet(fetchImpl, url, apiKey, {
  maxRetries = 2,
  baseDelayMs = 25,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onRateLimited = null,
} = {}) {
  let attempt = 0;
  while (true) {
    const response = await fetchImpl(url, {
      method: 'GET',
      headers: {
        authorization: `Bearer ${apiKey.trim()}`,
      },
    });
    if (response.status !== 429 || attempt >= maxRetries) return response;
    const retryAfterSec = Number(response.headers?.get?.('retry-after') ?? 0);
    const delayMs = Number.isFinite(retryAfterSec) && retryAfterSec > 0
      ? Math.min(retryAfterSec * 1000, 5000)
      : baseDelayMs * (2 ** attempt);
    if (typeof onRateLimited === 'function') {
      onRateLimited({ attempt: attempt + 1, delay_ms: delayMs, status: 429 });
    }
    attempt += 1;
    await sleep(delayMs);
  }
}

function emptyMetrics(reason) {
  return {
    customer_signups: gap(SOURCE, reason),
    trial_to_paid_conversions: gap(SOURCE, reason),
    new_mrr_minor: gap(SOURCE, reason),
    net_revenue_minor: gap(SOURCE, reason),
    blended_cac_minor: gap(SOURCE, reason),
  };
}

/** Normalise a Stripe recurring item amount into monthly minor units. */
function monthlyMinorUnits(item) {
  const unitAmount = Number(item?.price?.unit_amount ?? item?.plan?.amount ?? 0);
  const qty = Number(item?.quantity ?? 1);
  if (!Number.isFinite(unitAmount) || !Number.isFinite(qty)) return 0;
  const total = unitAmount * qty;
  const interval = item?.price?.recurring?.interval ?? item?.plan?.interval ?? 'month';
  const count = Math.max(1, Number(item?.price?.recurring?.interval_count ?? item?.plan?.interval_count ?? 1));
  if (interval === 'year') return Math.round(total / (12 * count));
  if (interval === 'week') return Math.round((total * 52) / (12 * count));
  if (interval === 'day') return Math.round((total * 30) / count);
  return Math.round(total / count);
}

/**
 * Create a read-only Stripe commercial-outcome connector.
 *
 * @param {object} options
 * @param {string|null} [options.apiKey] Stripe restricted read-only key (`rk_live_*` or `rk_test_*`)
 * @param {Function|null} [options.tokenProvider] optional managed vault broker returning restricted key
 * @param {number} [options.days=30] lookback window in days
 * @param {number|null} [options.adSpendMinor=null] optional marketing spend (minor units) for blended CAC
 * @param {string} [options.currency='gbp'] reporting currency code
 * @param {string|null} [options.tenantId=null] tenant identifier for observability
 * @param {Function} [options.fetchImpl] fetch implementation
 * @param {Function} [options.sleep] injectable sleep
 * @param {Function} [options.onEvent] observability sink
 */
async function fetchStripeAllPages(fetchImpl, baseUrl, key, retryOpts, { maxPages = 20 } = {}) {
  const items = [];
  let cursor = null;
  let pages = 0;

  while (pages < maxPages) {
    const url = cursor ? `${baseUrl}&starting_after=${encodeURIComponent(cursor)}` : baseUrl;
    const res = await fetchStripeGet(fetchImpl, url, key, retryOpts);
    if (!res.ok) {
      return { ok: false, status: res.status, items: [], truncated: false };
    }
    const page = await res.json();
    const batch = Array.isArray(page?.data) ? page.data : [];
    items.push(...batch);
    pages += 1;
    if (!page?.has_more) {
      return { ok: true, status: 200, items, truncated: false };
    }
    if (batch.length === 0) {
      return { ok: true, status: 200, items, truncated: true };
    }
    const lastId = batch[batch.length - 1]?.id;
    if (!lastId || lastId === cursor) {
      return { ok: true, status: 200, items, truncated: true };
    }
    cursor = lastId;
  }

  return { ok: true, status: 200, items, truncated: true };
}

export function createStripeRevenueConnector({
  apiKey = null,
  tokenProvider = null,
  days = DEFAULT_DAYS,
  adSpendMinor = null,
  currency = 'gbp',
  tenantId = null,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onEvent = null,
} = {}) {
  const hasAuth = () => (typeof apiKey === 'string' && apiKey.trim() !== '') || typeof tokenProvider === 'function';
  const emit = (event, detail = {}) => {
    if (typeof onEvent === 'function') {
      onEvent({ event, source: SOURCE, tenant_id: tenantId, at: new Date().toISOString(), ...detail });
    }
  };

  return {
    name: SOURCE,
    available: () => hasAuth(),
    read: async () => {
      const readAt = new Date().toISOString();
      if (!hasAuth()) {
        const reason = 'Stripe read-only restricted key is not configured';
        return { source: SOURCE, available: false, reason, currency: currency.toLowerCase(), metrics: emptyMetrics(reason), read_at: readAt };
      }

      let key;
      try {
        key = typeof tokenProvider === 'function' ? await tokenProvider({ scope: 'stripe.readonly' }) : apiKey;
      } catch (err) {
        const reason = `Stripe credential lookup failed: ${err?.message ?? 'unknown error'}`;
        emit('analytics.connector_auth_failed', { reason });
        return { source: SOURCE, available: false, reason, currency: currency.toLowerCase(), metrics: emptyMetrics(reason), read_at: readAt };
      }

      if (!isReadOnlyStripeKey(key)) {
        const reason = 'Stripe connector requires a least-privilege restricted read-only key (rk_live_* or rk_test_*)';
        emit('analytics.connector_auth_failed', { reason });
        return { source: SOURCE, available: false, reason, currency: currency.toLowerCase(), metrics: emptyMetrics(reason), read_at: readAt };
      }

      const lookbackDays = Number.isInteger(days) && days > 0 ? days : DEFAULT_DAYS;
      const targetCurrency = String(currency || 'gbp').trim().toLowerCase();
      const sinceUnix = Math.floor((Date.now() - lookbackDays * 86400 * 1000) / 1000);
      const retryOpts = { sleep, onRateLimited: (detail) => emit('analytics.connector_rate_limited', detail) };

      const [custPage, subPage, invPage] = await Promise.all([
        fetchStripeAllPages(fetchImpl, `${STRIPE_API_ORIGIN}/customers?created[gte]=${sinceUnix}&limit=100`, key, retryOpts),
        fetchStripeAllPages(fetchImpl, `${STRIPE_API_ORIGIN}/subscriptions?created[gte]=${sinceUnix}&status=all&limit=100`, key, retryOpts),
        fetchStripeAllPages(fetchImpl, `${STRIPE_API_ORIGIN}/invoices?created[gte]=${sinceUnix}&status=paid&limit=100`, key, retryOpts),
      ]);

      for (const res of [custPage, subPage, invPage]) {
        if (res.status === 401 || res.status === 403) {
          const reason = `Stripe authentication failed (HTTP ${res.status})`;
          emit('analytics.connector_auth_failed', { status: res.status, reason });
          return { source: SOURCE, available: false, reason, currency: targetCurrency, metrics: emptyMetrics(reason), read_at: readAt };
        }
        if (res.status === 429) {
          const reason = 'Stripe rate limit exceeded after retries (HTTP 429)';
          emit('analytics.connector_rate_limited', { status: 429, exhausted: true });
          return { source: SOURCE, available: false, reason, currency: targetCurrency, metrics: emptyMetrics(reason), read_at: readAt };
        }
        if (!res.ok) {
          const reason = `Stripe API returned HTTP ${res.status}`;
          return { source: SOURCE, available: false, reason, currency: targetCurrency, metrics: emptyMetrics(reason), read_at: readAt };
        }
      }

      if (custPage.truncated || subPage.truncated || invPage.truncated) {
        const reason = 'Stripe pagination exceeded safety ceiling; returning gap rather than truncated totals';
        return { source: SOURCE, available: false, reason, currency: targetCurrency, window_days: lookbackDays, metrics: emptyMetrics(reason), read_at: readAt };
      }

      const customers = custPage.items;
      const subs = subPage.items;
      const invoices = invPage.items;

      if (customers.length === 0 && subs.length === 0 && invoices.length === 0) {
        const reason = `Stripe returned no customers, subscriptions, or paid invoices in the last ${lookbackDays} days`;
        emit('analytics.connector_synced', { customers: 0, subscriptions: 0, invoices: 0, empty: true });
        return { source: SOURCE, available: true, reason, currency: targetCurrency, window_days: lookbackDays, metrics: emptyMetrics(reason), read_at: readAt };
      }

      // Detect mixed currencies so minor-unit sums never silently combine GBP + USD + EUR.
      const seenCurrencies = new Set();
      for (const inv of invoices) {
        if (typeof inv?.currency === 'string' && inv.currency.trim()) seenCurrencies.add(inv.currency.trim().toLowerCase());
      }
      for (const sub of subs) {
        if (typeof sub?.currency === 'string' && sub.currency.trim()) seenCurrencies.add(sub.currency.trim().toLowerCase());
        const items = Array.isArray(sub?.items?.data) ? sub.items.data : [];
        for (const item of items) {
          const c = item?.price?.currency ?? item?.plan?.currency;
          if (typeof c === 'string' && c.trim()) seenCurrencies.add(c.trim().toLowerCase());
        }
      }
      const foreignCurrencies = [...seenCurrencies].filter((c) => c !== targetCurrency);
      const hasMixedCurrencies = foreignCurrencies.length > 0;

      // Aggregate counts and amounts only — zero customer PII is retained.
      const signups = customers.length;
      const convertedSubs = subs.filter((s) => s?.status === 'active' && (s?.trial_end || s?.trial_start));
      const activeNewSubs = subs.filter((s) => s?.status === 'active');
      const newMrrMinor = activeNewSubs.reduce((sum, sub) => {
        const items = Array.isArray(sub?.items?.data) ? sub.items.data : [];
        return sum + items.reduce((itemSum, item) => itemSum + monthlyMinorUnits(item), 0);
      }, 0);
      const netRevenueMinor = invoices.reduce((sum, inv) => {
        const paid = Number(inv?.amount_paid ?? 0);
        const tax = Number(inv?.tax ?? 0);
        return sum + (Number.isFinite(paid) ? Math.max(0, paid - (Number.isFinite(tax) ? tax : 0)) : 0);
      }, 0);

      const newPaidCustomers = activeNewSubs.length;
      const mixedReason = `Stripe returned multiple currencies (${[...seenCurrencies].sort().join(', ')}) while target currency is ${targetCurrency}; refusing to sum un-converted totals`;
      const blendedCac = hasMixedCurrencies
        ? gap(SOURCE, mixedReason)
        : (typeof adSpendMinor === 'number' && Number.isFinite(adSpendMinor) && adSpendMinor >= 0
          ? (newPaidCustomers > 0
            ? derived(Math.round(adSpendMinor / newPaidCustomers), SOURCE, 'marketing spend divided by new active paid subscriptions')
            : gap(SOURCE, 'no new paid subscriptions in window to divide marketing spend by'))
          : gap(SOURCE, 'marketing spend input was not supplied for blended CAC'));

      const metrics = {
        customer_signups: measured(signups, SOURCE, `Stripe new customers (${lookbackDays}d)`),
        trial_to_paid_conversions: measured(convertedSubs.length, SOURCE, `Stripe trial-to-active subscriptions (${lookbackDays}d)`),
        new_mrr_minor: hasMixedCurrencies
          ? gap(SOURCE, mixedReason)
          : derived(newMrrMinor, SOURCE, `Stripe active subscription recurring monthly value (${lookbackDays}d, ${targetCurrency})`),
        net_revenue_minor: hasMixedCurrencies
          ? gap(SOURCE, mixedReason)
          : measured(netRevenueMinor, SOURCE, `Stripe paid invoices ex-tax (${lookbackDays}d, ${targetCurrency})`),
        blended_cac_minor: blendedCac,
      };

      emit('analytics.connector_synced', {
        customers: signups,
        subscriptions: subs.length,
        invoices: invoices.length,
        window_days: lookbackDays,
        mixed_currencies: hasMixedCurrencies,
      });

      return {
        source: SOURCE,
        available: true,
        reason: hasMixedCurrencies ? mixedReason : null,
        currency: targetCurrency,
        window_days: lookbackDays,
        metrics,
        read_at: readAt,
      };
    },
  };
}
