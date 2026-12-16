/**
 * The PostHog connector.
 *
 * **The kit already reads PostHog for its error checks. This does not add
 * a second integration.** The same host, the same project id and the same
 * personal API key are used; the only thing that is new is that the
 * conversions are read as a number rather than as a report to read.
 *
 * The error-check routine queries PostHog over HTTP with the personal API
 * key from the environment. This connector does the same, and it is safe
 * to construct with no key at all: **without a key it reports that it is
 * not connected rather than pretending the project has no conversions.**
 *
 * Nothing here reaches the network until `read()` is called, and `read()`
 * is the only place a request happens. Importing this module costs
 * nothing and touches nothing.
 */

import { derived, gap, measured } from '../measure.mjs';

/**
 * The name of the source, as the attribution model spells it.
 */
export const SOURCE = 'posthog';

/**
 * The environment variable the kit already uses for the key.
 */
export const API_KEY_ENV = 'POSTHOG_PERSONAL_API_KEY';

/** How many queries this process has made. The read id uses it, so two reads in the same millisecond still differ. */
let reads = 0;

/**
 * A connector for the analytics project.
 *
 * @param {object} options
 * @param {string|null} options.host the PostHog host
 * @param {string|null} options.project the numeric project id
 * @param {string|null} options.apiKey the personal API key
 * @param {string[]} [options.events] the conversion event names to count
 * @param {number} [options.days] how far back to look
 * @param {Function} [options.fetchImpl] the fetch to use
 * @returns {object} the connector
 */
export function createPostHogConnector({
  host = null,
  project = null,
  apiKey = null,
  events = [],
  days = 30,
  fetchImpl = globalThis.fetch,
} = {}) {
  const names = Array.isArray(events) ? events.filter((name) => typeof name === 'string' && name.trim() !== '') : [];

  return {
    name: SOURCE,
    available: () => hasCredentials({ host, project, apiKey }),
    read: async () => readPosthog({ host, project, apiKey, events: names, days, fetchImpl }),
  };
}

/**
 * Whether the connector has everything it needs to ask.
 */
export function hasCredentials({ host, project, apiKey }) {
  return typeof host === 'string'
    && host.trim() !== ''
    && typeof project === 'string'
    && project.trim() !== ''
    && typeof apiKey === 'string'
    && apiKey.trim() !== '';
}

/**
 * Reads the conversion counts.
 *
 * **A failure is a gap, not a zero.** A PostHog that answers with an
 * error has not said the project had no conversions, and a report that
 * says zero would be reporting a failure as a fact.
 *
 * @returns {Promise<object>} the snapshot
 */
export async function readPosthog({ host, project, apiKey, events, days, fetchImpl }) {
  if (!hasCredentials({ host, project, apiKey })) {
    return snapshot({
      available: false,
      reason: 'the PostHog host, project id or personal API key is not configured',
      conversions: gap(SOURCE, 'the PostHog connection is not configured'),
    });
  }
  if (events.length === 0) {
    return snapshot({
      available: false,
      reason: 'no conversion event names are configured, so there is nothing to count',
      conversions: gap(SOURCE, 'no conversion event names are configured'),
    });
  }
  if (typeof fetchImpl !== 'function') {
    return snapshot({
      available: false,
      reason: 'there is no fetch to make the request with',
      conversions: gap(SOURCE, 'there is no fetch to make the request with'),
    });
  }

  // **The interval is written the way HogQL reads it.**
  //
  // `now() - 30d` is the PostHog-1 way of writing an interval, and
  // HogQL does not read it: it answers `trailing tokens after
  // expression: 'd'`. The query here is a HogQL query, so the
  // interval is `INTERVAL 30 DAY`, and a query that PostHog answers
  // with a parse error has told the connector nothing about whether
  // the project has conversions.
  //
  // **The query text is the cache key.** PostHog keeps an answer for an
  // hour and keys it on the SQL, so the *same* query text on the next run
  // is the previous answer, not a new one. A written-out window does not
  // fix that: the same dates are the same text. The read time in a
  // trailing comment makes every read a new query, and the response is
  // still checked for `is_cached` in case an answer came from the cache
  // anyway.
  const daysBack = Number.isFinite(Number(days)) ? Math.max(0, Math.floor(Number(days))) : 30;
  const readAt = new Date().toISOString();
  const readId = `${readAt}#${++reads}`;
  const query = `SELECT event, count() AS conversions FROM events WHERE timestamp >= now() - INTERVAL ${daysBack} DAY AND event IN (${events.map((name) => `'${name.replaceAll("'", "\\'")}'`).join(', ')}) GROUP BY event /* read ${readId} */`;
  const url = `${host.replace(/\/+$/, '')}/api/projects/${encodeURIComponent(project)}/query/`;

  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: {
        authorization: `Bearer ${apiKey}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
    });
  } catch (err) {
    return snapshot({
      available: false,
      reason: `PostHog could not be reached: ${err?.message ?? 'the request failed'}`,
      conversions: gap(SOURCE, 'PostHog could not be reached'),
    });
  }
  if (!response.ok) {
    return snapshot({
      available: false,
      reason: `PostHog answered ${response.status}`,
      conversions: gap(SOURCE, `PostHog answered ${response.status}`),
    });
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return snapshot({
      available: false,
      reason: 'PostHog answered with something that was not JSON',
      conversions: gap(SOURCE, 'PostHog answered with something that was not JSON'),
    });
  }
  const lastRefresh = typeof body?.last_refresh === 'string' ? body.last_refresh : null;
  // **A cached answer is not a reading.** PostHog says so in `is_cached`,
  // and the older the read the more likely the number is the answer to an
  // earlier question. The connector refuses it rather than reporting a
  // figure whose read time is an hour old.
  if (body?.is_cached === true) {
    return snapshot({
      available: false,
      reason: `PostHog served a cached answer from ${lastRefresh ?? 'an earlier read'}`,
      conversions: gap(SOURCE, 'the answer came from the cache, not from a fresh read'),
      is_cached: true,
      last_refresh: lastRefresh,
    });
  }
  const results = Array.isArray(body?.results) ? body.results : null;
  if (results === null) {
    // **A grouped query comes back with a cache key, not with results.**
    // PostHog runs the query and answers with the key; the results are
    // fetched from the key's own address once the query has been served.
    // The error-check routine polls for exactly this, and the connector
    // reuses the same shape rather than inventing a second one.
    const cacheKey = typeof body?.cache_key === 'string' ? body.cache_key : null;
    if (cacheKey === null) {
      return snapshot({
        available: false,
        reason: 'the PostHog query returned no results and no cache key',
        conversions: gap(SOURCE, 'the PostHog query returned no results and no cache key'),
      });
    }
    const served = await pollForResults({ host, project, apiKey, cacheKey, fetchImpl });
    if (served === null) {
      return snapshot({
        available: false,
        reason: 'the PostHog query was not served',
        conversions: gap(SOURCE, 'the PostHog query was not served'),
      });
    }
    return snapshot({
      available: true,
      reason: null,
      conversions: measured(served.total, SOURCE, 'the conversion counts PostHog returned for the configured events'),
      counts: served.counts,
      events,
      days,
      is_cached: false,
      last_refresh: served.lastRefresh ?? lastRefresh,
    });
  }

  const counts = {};
  let total = 0;
  for (const row of results) {
    if (!Array.isArray(row)) continue;
    const name = row[0];
    const count = typeof row[1] === 'number' ? row[1] : Number(row[1]);
    if (typeof name !== 'string' || !Number.isFinite(count)) continue;
    counts[name] = count;
    total += count;
  }

  return snapshot({
    available: true,
    reason: null,
    conversions: measured(total, SOURCE, 'the conversion counts PostHog returned for the configured events'),
    counts,
    events,
    days,
    is_cached: false,
    last_refresh: lastRefresh,
  });
}

/**
 * How many times a served query is asked for before the connector gives
 * up. PostHog serves a query in a second or two; this is a ceiling, not
 * a wait.
 */
export const MAX_POLLS = 12;

/**
 * Waits for a cached query to be served, and reads the rows.
 *
 * **The wait is bounded and the failure is a gap.** A query PostHog never
 * serves is a query nobody has an answer for, and the connector says so
 * rather than hanging.
 */
async function pollForResults({ host, project, apiKey, cacheKey, fetchImpl }) {
  const url = `${host.replace(/\/+$/, '')}/api/projects/${encodeURIComponent(project)}/query/${encodeURIComponent(cacheKey)}/`;
  for (let attempt = 0; attempt < MAX_POLLS; attempt++) {
    let body;
    try {
      const response = await fetchImpl(url, { headers: { authorization: `Bearer ${apiKey}` } });
      if (!response.ok) return null;
      body = await response.json();
    } catch {
      return null;
    }
    if (body?.status === 'failed' || body?.error) return null;
    const results = Array.isArray(body?.results) ? body.results : null;
    if (results === null) {
      await wait(250);
      continue;
    }
    const counts = {};
    let total = 0;
    for (const row of results) {
      if (!Array.isArray(row)) continue;
      const name = row[0];
      const count = typeof row[1] === 'number' ? row[1] : Number(row[1]);
      if (typeof name !== 'string' || !Number.isFinite(count)) continue;
      counts[name] = count;
      total += count;
    }
    return {
      counts,
      total,
      lastRefresh: typeof body?.last_refresh === 'string' ? body.last_refresh : null,
    };
  }
  return null;
}

/**
 * A short wait between polls.
 */
function wait(ms) {
  return new Promise((resolve) => {
    const timer = setTimeout(resolve, ms);
    if (timer.unref) timer.unref();
  });
}

/**
 * A snapshot in the shape every source returns.
 */
function snapshot({
  available,
  reason,
  conversions,
  counts = {},
  events = [],
  days = null,
  is_cached = false,
  last_refresh = null,
}) {
  return {
    source: SOURCE,
    available,
    reason,
    conversions,
    counts,
    events,
    days,
    is_cached,
    last_refresh,
    read_at: new Date().toISOString(),
  };
}

/**
 * The rate of a conversion against a click, when both are known.
 *
 * **This is a ratio and not a claim.** Two clicks and one conversion make
 * a rate of fifty per cent, and a rate of fifty per cent says nothing
 * about what caused the conversion. It is offered as a number to look at,
 * with its own provenance, and the report keeps it away from the
 * attribution links.
 */
export function conversionRate(conversions, clicks) {
  const numerator = typeof conversions === 'object' && conversions !== null ? conversions.value : null;
  const denominator = typeof clicks === 'object' && clicks !== null ? clicks.value : null;
  if (typeof numerator !== 'number' || typeof denominator !== 'number' || denominator === 0) {
    return gap(SOURCE, 'the rate needs both a conversion count and a click count, and one of them is not known');
  }
  return derived(numerator / denominator, SOURCE, 'the conversions divided by the clicks');
}
