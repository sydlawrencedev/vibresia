/**
 * Search Console, read from the analytics warehouse.
 *
 * **The export is the kit's own path, and it needs a Google credential.**
 * The harvest routine runs `gsc-export.js`, which asks Search Console with
 * an OAuth token. On a project where that token was never set, the routine
 * exits 2 and ships nothing, while the project's own PostHog holds the same
 * data in a native `GoogleSearchConsole` source.
 *
 * **So this is the second path, not a second integration.** The host, the
 * project id and the personal API key are the ones the error check already
 * uses. Nothing new is configured.
 *
 * **The warehouse and the export are not the same shape.**
 *
 * | | The export | The warehouse |
 * |---|---|---|
 * | Window | one request per 28-day window | daily rows, so any window can be summed |
 * | Rows | one row per query and page | one row per day, query and page |
 * | Freshness | as of the run | the newest date the source has synced |
 *
 * The rows are summed into the query-by-page shape the routine reads, and
 * both windows are read out of the same daily rows, so `Δpos` still has a
 * previous period. **A snapshot that has synced fewer than 28 days is not
 * an error**: the window is whatever the source holds, and the report says
 * the newest date rather than pretending it is today.
 */

import { derived, gap } from '../measure.mjs';

/** The name of the source, as the attribution model spells it. */
export const SOURCE = 'gsc';

/**
 * The table the native source writes.
 *
 * **It is the query-and-page table**, because the routines group by both:
 * a query's ranking page is the page with the most impressions, and a page's
 * opportunity is the query it almost ranks for. The `_by_query` and
 * `_by_page` tables are the same rows cut one way.
 */
export const WAREHOUSE_TABLE = 'googlesearchconsole.search_analytics_by_query_page';

/**
 * The page dimension, which is a different population.
 *
 * **Three quarters of the site's impressions carry no query.** The query
 * table is a roll-up of the query-and-page table, so the page table holds
 * rows the query table cannot: pages with impressions that no query names.
 * On 24 November 2026 that was 676 impressions, 75.8% of the site's
 * search impressions, and one click, on the pages that rank.
 */
export const PAGE_TABLE = 'googlesearchconsole.search_analytics_by_page';

/** How many days a window covers unless the caller says otherwise. */
export const DEFAULT_DAYS = 28;

/** The most rows one window may return. */
export const ROW_LIMIT = 50000;

/** How many times a queued query is polled before the read gives up. */
export const MAX_POLLS = 12;

/** The wait between polls, when the caller has not set one. */
const POLL_WAIT_MS = 250;

/** How many warehouse reads this process has made, so two reads differ. */
let reads = 0;

/**
 * Whether the warehouse can be asked at all.
 *
 * **A key on its own is not enough.** The host and the project id name the
 * project; without either, the key has nothing to open.
 */
export function hasWarehouseCredentials({ host, project, apiKey } = {}) {
  return typeof host === 'string' && host.trim() !== ''
    && typeof project === 'string' && project.trim() !== ''
    && typeof apiKey === 'string' && apiKey.trim() !== '';
}

/**
 * A date, moved by whole days, as `YYYY-MM-DD`.
 */
function shift(date, days) {
  const when = new Date(`${date}T00:00:00.000Z`);
  when.setUTCDate(when.getUTCDate() + days);
  return when.toISOString().slice(0, 10);
}

/**
 * The two windows, ending on the newest date the warehouse holds.
 *
 * **Both ends are inclusive, and the windows do not overlap.** A day in
 * both windows is a day counted twice, and `Δpos` would then compare a day
 * with itself. The previous window ends the day before the current one
 * starts.
 *
 * @param {string} end the newest synced date, `YYYY-MM-DD`
 * @param {number} days how many days each window covers
 * @returns {{current: {start: string, end: string}, previous: {start: string, end: string}}}
 */
export function windowsEndingAt(end, days = DEFAULT_DAYS) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(end ?? ''))) {
    throw new Error(`windowsEndingAt needs a YYYY-MM-DD date, got ${JSON.stringify(end)}`);
  }
  const span = Number.isFinite(Number(days)) && Number(days) >= 1 ? Math.floor(Number(days)) : DEFAULT_DAYS;
  const currentStart = shift(end, -(span - 1));
  const previousEnd = shift(currentStart, -1);
  const previousStart = shift(previousEnd, -(span - 1));
  return {
    current: { start: currentStart, end },
    previous: { start: previousStart, end: previousEnd },
  };
}

/**
 * The host part of a site address, or null.
 *
 * **The warehouse is the project's own property**, so a filter is optional.
 * When one is given it is the host a page belongs to, and it is validated
 * here because it is written into the query.
 */
export function siteHost(site) {
  if (typeof site !== 'string' || site.trim() === '') return null;
  const text = site.trim().replace(/^sc-domain:/i, '');
  let host = text;
  try {
    host = new URL(/^[a-z]+:\/\//i.test(text) ? text : `https://${text}`).hostname;
  } catch {
    return null;
  }
  return /^[a-z0-9.-]+$/i.test(host) ? host.toLowerCase() : null;
}

/**
 * The query that names the newest synced date.
 */
export function latestQuery({ site = null } = {}) {
  const host = siteHost(site);
  const where = host === null ? '' : ` WHERE domain(page) = '${host}'`;
  return `SELECT toString(max(date)) AS latest, count() AS rows FROM ${WAREHOUSE_TABLE}${where}`;
}

/**
 * One window, grouped into the query-by-page rows the routine reads.
 *
 * **The rate and the position are worked out here**, from the counts the
 * rows hold. The warehouse's own `ctr` is not read: the routines and the
 * export have disagreed about its unit once already, and dividing the
 * clicks by the impressions is right either way.
 *
 * **Absolute dates, not a rolling window.** PostHog keys its answer cache on
 * the query text, so `now() - INTERVAL 28 DAY` is the same query every day
 * and returns the previous answer. The dates are written out, and the read
 * id keeps two reads of the same day apart.
 */
export function windowQuery({ from, to, site = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(from ?? '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(to ?? ''))) {
    throw new Error('windowQuery needs YYYY-MM-DD from and to dates');
  }
  const host = siteHost(site);
  const filter = host === null ? '' : `\n  AND domain(page) = '${host}'`;
  return `SELECT query, page,
       sum(clicks) AS clicks,
       sum(position * impressions) AS weighted_position,
       sum(impressions) AS impressions
FROM ${WAREHOUSE_TABLE}
WHERE date >= '${from}' AND date <= '${to}'${filter}
GROUP BY query, page
ORDER BY impressions DESC
LIMIT ${ROW_LIMIT}`;
}

/**
 * The page dimension, for one window.
 *
 * **The same window, the same comparison, a different population.** The
 * query rows and the page rows are never mixed: a query candidate is
 * scored by its query and a page candidate by its page.
 */
export function pageWindowQuery({ from, to, site = null } = {}) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(String(from ?? '')) || !/^\d{4}-\d{2}-\d{2}$/.test(String(to ?? ''))) {
    throw new Error('pageWindowQuery needs YYYY-MM-DD from and to dates');
  }
  const host = siteHost(site);
  const filter = host === null ? '' : `\n  AND domain(page) = '${host}'`;
  return `SELECT page,
       sum(clicks) AS clicks,
       sum(position * impressions) AS weighted_position,
       sum(impressions) AS impressions
FROM ${PAGE_TABLE}
WHERE date >= '${from}' AND date <= '${to}'${filter}
GROUP BY page
ORDER BY impressions DESC
LIMIT ${ROW_LIMIT}`;
}

/**
 * A number from a warehouse cell, or null.
 */
function numberOf(value) {
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string' && value.trim() !== '' && Number.isFinite(Number(value))) return Number(value);
  return null;
}

/**
 * The warehouse's array rows, as the export's row objects.
 *
 * **A row that cannot be read is skipped, not turned into a zero.** A query
 * with no page or no impressions is not an opportunity, and a malformed row
 * is a row the connector cannot account for.
 *
 * @param {unknown[]} results the `results` array PostHog returned
 * @returns {Array<{query: string, page: string, clicks: number, impressions: number, ctr: number, position: number}>}
 */
export function rowsFromResults(results) {
  if (!Array.isArray(results)) return [];
  const rows = [];
  for (const row of results) {
    if (!Array.isArray(row) || row.length < 5) continue;
    const [query, page, clicks, weightedPosition, impressions] = row;
    if (typeof query !== 'string' || query === '') continue;
    if (typeof page !== 'string' || page === '') continue;
    const clickCount = numberOf(clicks);
    const impressionCount = numberOf(impressions);
    if (clickCount === null || impressionCount === null) continue;
    const weighted = numberOf(weightedPosition);
    rows.push({
      query,
      page,
      clicks: clickCount,
      impressions: impressionCount,
      ctr: impressionCount > 0 ? clickCount / impressionCount : 0,
      position: weighted !== null && impressionCount > 0 ? weighted / impressionCount : 0,
    });
  }
  return rows;
}

/**
 * The page dimension's rows, as the export's row objects.
 *
 * **The same shape as a query row, without the query.** A row that
 * cannot be read is skipped, not turned into a zero, for the same
 * reason: a page with no impressions is not an opportunity.
 *
 * @param {unknown[]} results the `results` array PostHog returned
 * @returns {Array<{page: string, clicks: number, impressions: number, ctr: number, position: number}>}
 */
export function pageRowsFromResults(results) {
  if (!Array.isArray(results)) return [];
  const rows = [];
  for (const row of results) {
    if (!Array.isArray(row) || row.length < 4) continue;
    const [page, clicks, weightedPosition, impressions] = row;
    if (typeof page !== 'string' || page === '') continue;
    const clickCount = numberOf(clicks);
    const impressionCount = numberOf(impressions);
    if (clickCount === null || impressionCount === null) continue;
    const weighted = numberOf(weightedPosition);
    rows.push({
      page,
      clicks: clickCount,
      impressions: impressionCount,
      ctr: impressionCount > 0 ? clickCount / impressionCount : 0,
      position: weighted !== null && impressionCount > 0 ? weighted / impressionCount : 0,
    });
  }
  return rows;
}

/**
 * One HogQL query, polling when PostHog queues it.
 *
 * @returns {Promise<{ok: boolean, results?: unknown[], reason?: string, latest?: string}>}
 */
export async function runHogQL({
  host,
  project,
  apiKey,
  query,
  fetchImpl = globalThis.fetch,
  maxPolls = MAX_POLLS,
  waitMs = POLL_WAIT_MS,
} = {}) {
  if (!hasWarehouseCredentials({ host, project, apiKey })) {
    return { ok: false, reason: 'the PostHog host, project id or personal API key is not configured' };
  }
  if (typeof fetchImpl !== 'function') {
    return { ok: false, reason: 'there is no fetch to make the request with' };
  }
  const base = host.replace(/\/+$/, '');
  const url = `${base}/api/projects/${encodeURIComponent(project)}/query/`;
  let response;
  try {
    response = await fetchImpl(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${apiKey}`, 'content-type': 'application/json' },
      body: JSON.stringify({ query: { kind: 'HogQLQuery', query } }),
    });
  } catch (err) {
    return { ok: false, reason: `PostHog could not be reached: ${err?.message ?? 'the request failed'}` };
  }
  if (!response.ok) {
    let detail = '';
    try {
      const text = await response.text();
      const parsed = JSON.parse(text);
      detail = String(parsed?.detail ?? parsed?.error ?? text).slice(0, 200);
    } catch {
      // The status is still the answer.
    }
    return { ok: false, reason: `PostHog answered ${response.status}${detail ? `: ${detail}` : ''}` };
  }
  let body;
  try {
    body = await response.json();
  } catch {
    return { ok: false, reason: 'PostHog answered with something that was not JSON' };
  }
  if (body?.error) {
    return { ok: false, reason: `PostHog answered: ${String(body.error).slice(0, 200)}` };
  }
  if (Array.isArray(body?.results)) {
    if (body?.is_cached === true) {
      return { ok: false, reason: 'PostHog served a cached answer, not a fresh read' };
    }
    return { ok: true, results: body.results };
  }
  const cacheKey = typeof body?.cache_key === 'string' ? body.cache_key : null;
  if (cacheKey === null) {
    return { ok: false, reason: 'the PostHog query returned no results and no cache key' };
  }
  const pollUrl = `${base}/api/projects/${encodeURIComponent(project)}/query/${encodeURIComponent(cacheKey)}/`;
  for (let attempt = 0; attempt < maxPolls; attempt++) {
    let served;
    try {
      const polled = await fetchImpl(pollUrl, { headers: { authorization: `Bearer ${apiKey}` } });
      if (!polled.ok) return { ok: false, reason: `PostHog answered ${polled.status} while the query was running` };
      served = await polled.json();
    } catch (err) {
      return { ok: false, reason: `PostHog could not be reached while the query was running: ${err?.message ?? 'the request failed'}` };
    }
    if (served?.status === 'failed' || served?.error) {
      return { ok: false, reason: `the PostHog query failed: ${String(served?.error ?? 'no reason given').slice(0, 200)}` };
    }
    if (Array.isArray(served?.results)) {
      if (served?.is_cached === true) {
        return { ok: false, reason: 'PostHog served a cached answer, not a fresh read' };
      }
      return { ok: true, results: served.results };
    }
    if (waitMs > 0) await wait(waitMs);
  }
  return { ok: false, reason: 'the PostHog query was not served' };
}

/**
 * Reads both windows, and the newest date the source holds.
 *
 * **A source that has not synced is a gap with a reason, not a zero.** A
 * project without the native source answers the query with an error, and a
 * project with it but no rows answers with no date. Both say so.
 *
 * @returns {Promise<object>} the warehouse read
 */
export async function readWarehouse({
  host,
  project,
  apiKey,
  days = DEFAULT_DAYS,
  site = null,
  fetchImpl = globalThis.fetch,
  maxPolls = MAX_POLLS,
  waitMs = POLL_WAIT_MS,
} = {}) {
  const readAt = new Date().toISOString();
  const readId = `${readAt}#${++reads}`;
  const ask = (query) => runHogQL({
    host, project, apiKey, query, fetchImpl, maxPolls, waitMs,
  });

  const latest = await ask(`${latestQuery({ site })} /* read ${readId} latest */`);
  if (!latest.ok) {
    return unavailable(latest.reason, { readAt });
  }
  const newest = Array.isArray(latest.results?.[0]) ? latest.results[0][0] : null;
  if (typeof newest !== 'string' || !/^\d{4}-\d{2}-\d{2}/.test(newest)) {
    return unavailable('the Search Console source has synced no rows', { readAt });
  }
  const latestDate = newest.slice(0, 10);
  const windows = windowsEndingAt(latestDate, days);

  const current = await ask(`${windowQuery({ from: windows.current.start, to: windows.current.end, site })} /* read ${readId} current */`);
  if (!current.ok) {
    return unavailable(current.reason, { readAt, latestDate, windows });
  }
  const previous = await ask(`${windowQuery({ from: windows.previous.start, to: windows.previous.end, site })} /* read ${readId} previous */`);
  if (!previous.ok) {
    return unavailable(previous.reason, { readAt, latestDate, windows });
  }

  // **The page dimension, read in its own right.**
  //
  // **It is not a failure when it cannot be read.** The query rows are
  // the routine's method; the page rows are the population the method
  // could not see. A read that fails here leaves the query rows whole
  // and says the page dimension was not read, so the run reports what it
  // saw rather than what it did not.
  const currentPages = await ask(`${pageWindowQuery({ from: windows.current.start, to: windows.current.end, site })} /* read ${readId} pages */`);
  const previousPages = await ask(`${pageWindowQuery({ from: windows.previous.start, to: windows.previous.end, site })} /* read ${readId} pages previous */`);

  return {
    available: true,
    reason: null,
    site: siteHost(site),
    latestCompleteDate: latestDate,
    days: Number.isFinite(Number(days)) ? Number(days) : DEFAULT_DAYS,
    windows,
    current: { ...windows.current, rows: rowsFromResults(current.results) },
    previous: { ...windows.previous, rows: rowsFromResults(previous.results) },
    pageRows: currentPages.ok ? pageRowsFromResults(currentPages.results) : [],
    pageRowsRead: currentPages.ok,
    previousPageRows: previousPages.ok ? pageRowsFromResults(previousPages.results) : [],
    previousPageRowsRead: previousPages.ok,
    read_at: readAt,
  };
}

/**
 * The read, as a gap with a reason.
 */
function unavailable(reason, { readAt = new Date().toISOString(), ...extra } = {}) {
  return {
    available: false,
    reason: reason ?? 'the Search Console warehouse could not be read',
    site: null,
    latestCompleteDate: null,
    days: null,
    windows: null,
    current: null,
    previous: null,
    read_at: readAt,
    ...extra,
  };
}

/**
 * A window's totals, in the shape the connector's snapshot uses.
 *
 * **This is the same arithmetic as the export's**, kept beside the rows it
 * reads so the two paths cannot disagree about what a click-through rate is.
 */
export function totalsOf(rows, origin = SOURCE) {
  if (!Array.isArray(rows)) {
    return {
      clicks: gap(origin, 'the warehouse holds no click count'),
      impressions: gap(origin, 'the warehouse holds no impression count'),
      ctr: gap(origin, 'the warehouse does not hold enough to work out a click-through rate'),
      position: gap(origin, 'the warehouse holds no position figures'),
    };
  }
  let clicks = 0;
  let impressions = 0;
  let weighted = 0;
  for (const row of rows) {
    const c = numberOf(row?.clicks);
    const i = numberOf(row?.impressions);
    if (c === null || i === null) continue;
    clicks += c;
    impressions += i;
    const p = numberOf(row?.position);
    if (p !== null) weighted += p * i;
  }
  return {
    clicks: derived(clicks, origin, 'the warehouse query-by-page rows added up'),
    impressions: derived(impressions, origin, 'the warehouse query-by-page rows added up'),
    ctr: impressions === 0
      ? gap(origin, 'there are no impressions to work out a click-through rate from')
      : derived((clicks / impressions) * 100, origin, 'the clicks divided by the impressions, as a percentage, which is the unit the routines use'),
    position: impressions === 0
      ? gap(origin, 'there are no impressions to weight the position by')
      : derived(weighted / impressions, origin, 'the average position, weighted by impressions'),
  };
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
