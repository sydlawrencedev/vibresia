/**
 * Read-only Google Analytics 4 (GA4) Data API connector.
 *
 * Fetches organic/referral sessions, key conversion events, and landing-page
 * conversion rates using least-privilege read-only credentials (`analytics.readonly`),
 * strictly obeying `analytics/measure.mjs` provenance (`measured | derived | gap`).
 * Never fabricates zero when credentials, permissions, or rows are missing.
 */

import { derived, gap, measured } from '../measure.mjs';

export const SOURCE = 'ga4';
export const DEFAULT_DAYS = 28;
export const GA4_API_ORIGIN = 'https://analyticsdata.googleapis.com/v1beta';

/** Bounded exponential/Retry-After retry for HTTP 429 rate limits. */
async function fetchWithBackoff(fetchImpl, url, init, {
  maxRetries = 2,
  baseDelayMs = 25,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onRateLimited = null,
} = {}) {
  let attempt = 0;
  while (true) {
    const response = await fetchImpl(url, init);
    if (response.status !== 429 || attempt >= maxRetries) {
      return response;
    }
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
    organic_sessions: gap(SOURCE, reason),
    referral_sessions: gap(SOURCE, reason),
    total_sessions: gap(SOURCE, reason),
    key_conversions: gap(SOURCE, reason),
    conversion_rate: gap(SOURCE, reason),
  };
}

function safeNumber(raw) {
  if (raw === null || raw === undefined || raw === '') return null;
  const n = Number(raw);
  return Number.isFinite(n) ? n : null;
}

/**
 * Strip query strings and fragments from landing page paths so no PII
 * (emails, tokens, invite codes) ever enters analytics ledgers.
 */
export function sanitiseLandingPath(rawPath) {
  const value = String(rawPath ?? '').trim();
  if (!value) return '/';
  const cleaned = value.split(/[?#]/)[0].trim();
  if (!cleaned) return '/';
  return cleaned.startsWith('/') ? cleaned.slice(0, 160) : `/${cleaned.slice(0, 160)}`;
}

/**
 * Create a read-only GA4 connector.
 *
 * @param {object} options
 * @param {string|null} [options.propertyId] GA4 numeric property ID
 * @param {string|null} [options.accessToken] read-only OAuth access token
 * @param {Function|null} [options.tokenProvider] async () => string (e.g. managed vault broker)
 * @param {number} [options.days=28] lookback window in days
 * @param {string[]} [options.conversionEvents] optional key event names to filter
 * @param {string|null} [options.tenantId] optional tenant id for observability events
 * @param {Function} [options.fetchImpl] fetch implementation
 * @param {Function} [options.sleep] injectable delay for tests
 * @param {Function} [options.onEvent] observability sink
 */
export function createGa4Connector({
  propertyId = null,
  accessToken = null,
  tokenProvider = null,
  days = DEFAULT_DAYS,
  conversionEvents = [],
  tenantId = null,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onEvent = null,
} = {}) {
  const cleanProp = typeof propertyId === 'string' && /^\d+$/.test(propertyId.trim()) ? propertyId.trim() : null;
  const hasAuth = () => (typeof accessToken === 'string' && accessToken.trim() !== '') || typeof tokenProvider === 'function';
  const emit = (event, detail = {}) => {
    if (typeof onEvent === 'function') {
      onEvent({ event, source: SOURCE, tenant_id: tenantId, at: new Date().toISOString(), ...detail });
    }
  };

  return {
    name: SOURCE,
    available: () => cleanProp !== null && hasAuth(),
    read: async () => {
      const readAt = new Date().toISOString();
      if (cleanProp === null) {
        const reason = 'GA4 property_id is not configured';
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }
      if (!hasAuth()) {
        const reason = 'GA4 read-only credential is not connected';
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }

      let token;
      try {
        token = typeof tokenProvider === 'function' ? await tokenProvider({ scope: 'analytics.readonly' }) : accessToken;
      } catch (err) {
        const reason = `GA4 token retrieval failed: ${err?.message ?? 'unknown error'}`;
        emit('analytics.connector_auth_failed', { reason });
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }
      if (typeof token !== 'string' || token.trim() === '') {
        const reason = 'GA4 access token was empty';
        emit('analytics.connector_auth_failed', { reason });
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }

      const lookbackDays = Number.isInteger(days) && days > 0 ? days : DEFAULT_DAYS;
      const endpoint = `${GA4_API_ORIGIN}/properties/${cleanProp}:runReport`;
      const hasConversionFilter = Array.isArray(conversionEvents) && conversionEvents.length > 0;
      const headers = {
        authorization: `Bearer ${token.trim()}`,
        'content-type': 'application/json',
      };
      const backoffOpts = {
        sleep,
        onRateLimited: (detail) => emit('analytics.connector_rate_limited', detail),
      };

      // Session-scoped report (never mixes eventName filter with session-scoped `sessions` metric).
      const sessionBody = {
        dateRanges: [{ startDate: `${lookbackDays}daysAgo`, endDate: 'yesterday' }],
        dimensions: [{ name: 'sessionDefaultChannelGroup' }, { name: 'landingPage' }],
        metrics: hasConversionFilter ? [{ name: 'sessions' }] : [{ name: 'sessions' }, { name: 'conversions' }],
      };
      const response = await fetchWithBackoff(
        fetchImpl,
        endpoint,
        { method: 'POST', headers, body: JSON.stringify(sessionBody) },
        backoffOpts,
      );

      if (response.status === 401 || response.status === 403) {
        const reason = `GA4 authentication failed (HTTP ${response.status})`;
        emit('analytics.connector_auth_failed', { status: response.status, reason });
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }
      if (response.status === 429) {
        const reason = 'GA4 rate limit exceeded after retries (HTTP 429)';
        emit('analytics.connector_rate_limited', { status: 429, exhausted: true });
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }
      if (!response.ok) {
        const reason = `GA4 Data API returned HTTP ${response.status}`;
        return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }

      // When explicit conversionEvents are requested, run a separate event-scoped report.
      const conversionsByLanding = new Map();
      let separateConversionsTotal = 0;
      if (hasConversionFilter) {
        const convBody = {
          dateRanges: [{ startDate: `${lookbackDays}daysAgo`, endDate: 'yesterday' }],
          dimensions: [{ name: 'landingPage' }],
          metrics: [{ name: 'eventCount' }],
          dimensionFilter: { filter: { fieldName: 'eventName', inListFilter: { values: conversionEvents } } },
        };
        const convRes = await fetchWithBackoff(
          fetchImpl,
          endpoint,
          { method: 'POST', headers, body: JSON.stringify(convBody) },
          backoffOpts,
        );
        if (!convRes.ok) {
          const reason = `GA4 conversion report returned HTTP ${convRes.status}`;
          return { source: SOURCE, available: false, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
        }
        const convPayload = await convRes.json();
        for (const row of Array.isArray(convPayload?.rows) ? convPayload.rows : []) {
          const landing = sanitiseLandingPath(row?.dimensionValues?.[0]?.value ?? '/');
          const count = safeNumber(row?.metricValues?.[0]?.value) ?? 0;
          separateConversionsTotal += count;
          conversionsByLanding.set(landing, (conversionsByLanding.get(landing) ?? 0) + count);
        }
      }

      const payload = await response.json();
      const rows = Array.isArray(payload?.rows) ? payload.rows : [];
      if (rows.length === 0) {
        const reason = `GA4 returned no rows for property ${cleanProp} over the last ${lookbackDays} days`;
        emit('analytics.connector_synced', { rows: 0, empty: true });
        return { source: SOURCE, available: true, reason, metrics: emptyMetrics(reason), landing_pages: [], read_at: readAt };
      }

      let organic = 0;
      let referral = 0;
      let totalSessions = 0;
      let totalConversions = hasConversionFilter ? separateConversionsTotal : 0;
      const byLanding = new Map();

      for (const row of rows) {
        const channel = String(row?.dimensionValues?.[0]?.value ?? '').trim().toLowerCase();
        const landing = sanitiseLandingPath(row?.dimensionValues?.[1]?.value ?? '/');
        const sessions = safeNumber(row?.metricValues?.[0]?.value);
        const conversions = hasConversionFilter ? 0 : safeNumber(row?.metricValues?.[1]?.value);
        if (sessions === null || conversions === null) continue;
        totalSessions += sessions;
        if (!hasConversionFilter) totalConversions += conversions;
        if (channel === 'organic search') organic += sessions;
        if (channel === 'referral') referral += sessions;
        const current = byLanding.get(landing) ?? { sessions: 0, conversions: hasConversionFilter ? (conversionsByLanding.get(landing) ?? 0) : 0 };
        current.sessions += sessions;
        if (!hasConversionFilter) current.conversions += conversions;
        byLanding.set(landing, current);
      }

      const landingPages = [...byLanding.entries()]
        .map(([landingPath, stats]) => ({
          path: landingPath,
          sessions: measured(stats.sessions, SOURCE, `GA4 sessions for ${landingPath} (${lookbackDays}d)`),
          conversions: measured(stats.conversions, SOURCE, `GA4 conversions for ${landingPath} (${lookbackDays}d)`),
          conversion_rate: stats.sessions > 0
            ? derived(Number(((stats.conversions / stats.sessions) * 100).toFixed(2)), SOURCE, 'conversions divided by sessions')
            : gap(SOURCE, `no sessions recorded for ${landingPath}`),
        }))
        .sort((a, b) => (b.sessions.value ?? 0) - (a.sessions.value ?? 0));

      const metrics = {
        organic_sessions: measured(organic, SOURCE, `GA4 organic sessions (${lookbackDays}d)`),
        referral_sessions: measured(referral, SOURCE, `GA4 referral sessions (${lookbackDays}d)`),
        total_sessions: measured(totalSessions, SOURCE, `GA4 total sessions (${lookbackDays}d)`),
        key_conversions: measured(totalConversions, SOURCE, `GA4 key conversion events (${lookbackDays}d)`),
        conversion_rate: totalSessions > 0
          ? derived(Number(((totalConversions / totalSessions) * 100).toFixed(2)), SOURCE, 'GA4 key conversions divided by total sessions')
          : gap(SOURCE, 'GA4 total sessions is zero, so conversion rate cannot be computed'),
      };

      emit('analytics.connector_synced', { rows: rows.length, window_days: lookbackDays });
      return {
        source: SOURCE,
        available: true,
        reason: null,
        window_days: lookbackDays,
        metrics,
        landing_pages: landingPages,
        read_at: readAt,
      };
    },
  };
}
