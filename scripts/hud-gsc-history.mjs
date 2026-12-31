/**
 * Daily Search Console totals for the HUD chart (#431).
 *
 * **The harvest's export is one window, written when a run happens.** The
 * chart asks Search Console itself for the days it still has, for every
 * property this project has already exported, and a day Google leaves out
 * is a day with nothing to count. The page still receives only dates and
 * totals. A failure leaves the chart on the export it already had.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { accessTokenFor, resolveCredentials, seriesStart } from '../docs/ops/seo/pulse/gsc-export.js';
import { readState } from './state-file.mjs';

/** How far back Search Console is asked. It keeps about sixteen months. */
export const HISTORY_DAYS = 480;

/** How long a successful read is reused. The page polls much more often. */
export const HISTORY_TTL_MS = 6 * 60 * 60 * 1000;

/** How long a failed read waits before trying again. */
const FAILURE_TTL_MS = 5 * 60 * 1000;

/** Search Console's totals are a day or two behind. */
const LAG_DAYS = 2;

const cache = new Map();

/** The project's ops directory, as its settings name it. */
function opsDir(projectRoot) {
  const answer = readState(projectRoot)?.answers?.ops_dir;
  return join(projectRoot, typeof answer === 'string' && answer.trim() !== '' ? answer.trim() : 'ops');
}

/** A Search Console property name, and nothing else. */
function isSite(value) {
  return typeof value === 'string'
    && value.length < 200
    && (value.startsWith('sc-domain:') || value.startsWith('https://'));
}

/**
 * The properties named by this project's own exports.
 *
 * @param {string} dir the exports directory
 * @returns {string[]} the properties, once each
 */
export function exportSites(dir) {
  let names;
  try {
    names = readdirSync(dir);
  } catch {
    return [];
  }
  const sites = new Set();
  for (const name of names) {
    if (!name.endsWith('.json')) continue;
    try {
      const site = JSON.parse(readFileSync(join(dir, name), 'utf8'))?.site;
      if (isSite(site)) sites.add(site);
    } catch {
      // A file that is not an export names no property.
    }
  }
  return [...sites];
}

/** One property's daily totals, or null when Search Console will not give them. */
async function fetchDates(site, { start, end, token, fetchImpl }) {
  try {
    const response = await fetchImpl(
      `https://searchconsole.googleapis.com/webmasters/v3/sites/${encodeURIComponent(site)}/searchAnalytics/query`,
      {
        method: 'POST',
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        body: JSON.stringify({ startDate: start, endDate: end, dimensions: ['date'], rowLimit: HISTORY_DAYS + 1 }),
        signal: AbortSignal.timeout(60000),
      },
    );
    if (!response.ok) return null;
    const data = await response.json();
    return (Array.isArray(data.rows) ? data.rows : []).map((row) => ({
      date: Array.isArray(row.keys) ? row.keys[0] : null,
      clicks: Number(row.clicks) || 0,
      impressions: Number(row.impressions) || 0,
    })).filter((row) => typeof row.date === 'string');
  } catch {
    return null;
  }
}

/** Daily totals from several properties, summed onto one date. */
export function mergeDateRows(lists) {
  const byDate = new Map();
  for (const rows of lists) {
    for (const row of rows ?? []) {
      if (typeof row?.date !== 'string') continue;
      const current = byDate.get(row.date) ?? { date: row.date, clicks: 0, impressions: 0 };
      current.clicks += Number(row.clicks) || 0;
      current.impressions += Number(row.impressions) || 0;
      byDate.set(row.date, current);
    }
  }
  return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The daily totals for one project, or null when they cannot be read.
 *
 * @param {string} projectRoot
 * @param {object} [options]
 * @returns {Promise<object[]|null>}
 */
export async function gscDateHistory(projectRoot, {
  fetchImpl = globalThis.fetch,
  now = new Date(),
  credentials = undefined,
  tokenFor = accessTokenFor,
  findCredentials = resolveCredentials,
  store = cache,
  ttlMs = HISTORY_TTL_MS,
} = {}) {
  const hit = store.get(projectRoot);
  if (hit && !hit.pending && now.getTime() - hit.at < hit.ttl) return hit.rows;
  if (hit?.pending) return hit.pending;
  const pending = readHistory(projectRoot, { fetchImpl, now, credentials, tokenFor, findCredentials }).then((rows) => {
    store.set(projectRoot, { at: now.getTime(), ttl: rows ? ttlMs : FAILURE_TTL_MS, rows, pending: null });
    return rows;
  });
  store.set(projectRoot, { at: 0, ttl: 0, rows: null, pending });
  return pending;
}

/** Reads the properties and asks Search Console. No cache. */
async function readHistory(projectRoot, { fetchImpl, now, credentials, tokenFor, findCredentials }) {
  const sites = exportSites(join(opsDir(projectRoot), 'seo', 'pulse', 'exports'));
  if (sites.length === 0) return null;
  const found = credentials === undefined ? findCredentials() : credentials;
  if (!found) return null;
  let token;
  try {
    token = await tokenFor(found, fetchImpl);
  } catch {
    return null;
  }
  const endDate = new Date(now.getTime() - LAG_DAYS * 86400000).toISOString().slice(0, 10);
  const start = seriesStart(endDate, HISTORY_DAYS);
  const lists = await Promise.all(sites.map((site) => fetchDates(site, { start, end: endDate, token, fetchImpl })));
  if (lists.every((rows) => rows === null)) return null;
  const merged = mergeDateRows(lists.filter(Boolean));
  return merged.length > 0 ? merged : null;
}
