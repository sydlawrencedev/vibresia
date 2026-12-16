/**
 * The Search Console connector.
 *
 * **The kit already reads Search Console. This does not read it again.**
 * The harvest routine's export script already knows the customer's site,
 * already holds the credentials, and already writes a JSON file with the
 * query-by-page rows. So the connector prefers that file: no Google
 * credential of its own, no second failure mode.
 *
 * **The export is not the only path, and on some projects it is closed.**
 * When there is no export file, the connector reads the project's own
 * PostHog, where a native `GoogleSearchConsole` source holds the same rows
 * behind the analytics key every project already has. That read is the
 * second path rather than a second integration: it uses the host, project
 * id and personal key the error check already uses.
 *
 * **The export has one window and the warehouse has both.** The export
 * writes the current window and the previous one under `previous`; the
 * warehouse holds daily rows, so the connector sums both windows out of
 * them. Either way the snapshot says which path produced it.
 *
 * **The click-through rate is worked out from the clicks and the
 * impressions, not read off the rows.** The export writes each row's own
 * rate in the unit the API gave it, and the routines document that unit as
 * a percentage while the exporter writes it as a fraction. Rather than
 * pick a side of a documented disagreement, the connector divides the
 * clicks by the impressions itself, which is right either way, and says
 * which unit it is in.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { derived, gap, measured } from '../measure.mjs';
import {
  DEFAULT_DAYS, hasWarehouseCredentials, readWarehouse, totalsOf,
} from './gsc-warehouse.mjs';

/**
 * The name of the source, as the attribution model spells it.
 */
export const SOURCE = 'gsc';

/**
 * The export file the harvest routine writes.
 *
 * The exporter names the file after the window it covers, so the name
 * follows the `--name` the routine passes. The routine passes
 * `gsc-28d`.
 */
export const DEFAULT_EXPORT_NAME = 'gsc-28d.json';

/**
 * A connector that reads the export the kit's own routine writes, and falls
 * back to the project's own Search Console warehouse when there is no
 * export.
 *
 * **The export needs a Google credential; the warehouse does not.** The
 * project's PostHog already holds the same rows through its native
 * `GoogleSearchConsole` source, read with the analytics key every project
 * has. The export is still preferred: it carries the run's own window and
 * the previous one in one file, and it is the path the routine documents.
 *
 * @param {object} options
 * @param {string|string[]} options.dataDir where the export writes its files
 * @param {string} [options.exportName] the file to read
 * @param {object|null} [options.warehouse] the PostHog host, project, key and window
 * @returns {object} the connector
 */
export function createGscConnector({ dataDir, exportName = DEFAULT_EXPORT_NAME, warehouse = null } = {}) {
  const canWarehouse = () => warehouse !== null
    && typeof warehouse === 'object'
    && hasWarehouseCredentials(warehouse);
  return {
    name: SOURCE,
    available: () => exportFile(dataDir, exportName) !== null || canWarehouse(),
    read: async () => {
      if (exportFile(dataDir, exportName) !== null) return readExport(dataDir, exportName);
      if (canWarehouse()) return readWarehouseSnapshot(warehouse);
      // **No export and no warehouse is a gap with both reasons.** A reader
      // who has connected neither needs to know which two things are
      // missing, not just the one the export path looked for.
      const missing = readExport(dataDir, exportName);
      return { ...missing, reason: `${missing.reason}, and the PostHog warehouse is not configured` };
    },
  };
}

/**
 * The warehouse read, as the same snapshot shape as the export.
 *
 * **The previous window is read out of the daily rows**, so a run that has
 * only the warehouse still gets the `Δpos` its report is built on. A source
 * that has synced less than the full window says the newest date it holds;
 * it is not reported as a zero.
 */
async function readWarehouseSnapshot(warehouse) {
  const read = await readWarehouse({
    host: warehouse.host,
    project: warehouse.project,
    apiKey: warehouse.apiKey,
    days: Number.isFinite(Number(warehouse.days)) ? Number(warehouse.days) : DEFAULT_DAYS,
    site: warehouse.site ?? null,
    fetchImpl: warehouse.fetchImpl ?? globalThis.fetch,
    maxPolls: warehouse.maxPolls,
    waitMs: warehouse.waitMs,
  });
  if (read.available !== true) {
    return snapshot({ available: false, reason: read.reason, via: 'warehouse' });
  }
  return snapshot({
    available: true,
    reason: null,
    via: 'warehouse',
    site: read.site,
    generated_at: read.latestCompleteDate,
    days: read.days,
    rows_fetched: read.current.rows.length,
    current: windowTotals(read.current),
    previous: windowTotals(read.previous),
  });
}

/**
 * One window, as the same `current`/`previous` metrics the export produces.
 */
function windowTotals(window) {
  return {
    ...totalsOf(window.rows),
    from: window.start,
    to: window.end,
    rows: window.rows.length,
  };
}

/**
 * The directories the export might have written to.
 *
 * **The exporter's own path is tried first, then the one the routines
 * document.** The exporter writes to a directory called `exports` under
 * its own folder; the routines say `data`. A project can have either, and
 * a customer who has moved the folder can point at it.
 */
function directories(dataDir) {
  if (typeof dataDir === 'string' && dataDir.trim() !== '') return [dataDir];
  if (Array.isArray(dataDir)) return dataDir.filter((entry) => typeof entry === 'string' && entry.trim() !== '');
  return [];
}

/**
 * The export file, or null when there is none.
 */
function exportFile(dataDir, exportName) {
  for (const dir of directories(dataDir)) {
    const direct = join(dir, exportName);
    if (existsSync(direct)) return direct;
    // **The export names itself after the window it covers**, so a project
    // that runs a 7-day export as well has more than one file. The newest
    // one is the one to read.
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true })
        .filter((entry) => entry.isFile() && entry.name.endsWith('.json'))
        .map((entry) => join(dir, entry.name));
    } catch {
      continue;
    }
    let newest = null;
    let newestWhen = -1;
    for (const file of entries) {
      try {
        const when = statSync(file).mtimeMs;
        if (when > newestWhen) {
          newestWhen = when;
          newest = file;
        }
      } catch {
        continue;
      }
    }
    if (newest !== null) return newest;
  }
  return null;
}

/**
 * Reads the export and works out what it holds.
 *
 * @returns {object} the snapshot
 */
export function readExport(dataDir, exportName = DEFAULT_EXPORT_NAME) {
  const file = exportFile(dataDir, exportName);
  if (file === null) {
    const listed = directories(dataDir);
    const reason = listed.length > 0
      ? `no Search Console export was found in ${listed.join(', ')}`
      : 'no directory for the Search Console export is configured';
    return snapshot({ available: false, reason, file: null });
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return snapshot({ available: false, reason: `the Search Console export could not be read: ${err.message}`, file });
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    return snapshot({ available: false, reason: `the Search Console export is not valid JSON: ${err.message}`, file });
  }
  if (parsed === null || typeof parsed !== 'object') {
    return snapshot({ available: false, reason: 'the Search Console export is not a JSON object', file });
  }

  return snapshot({
    available: true,
    reason: null,
    via: 'export',
    file,
    site: parsed.site ?? null,
    generated_at: parsed.latestCompleteDate ?? parsed.endDate ?? null,
    days: typeof parsed.days === 'number' ? parsed.days : null,
    row_limit: typeof parsed.rowLimit === 'number' ? parsed.rowLimit : null,
    rows_fetched: typeof parsed.rowsFetched === 'number' ? parsed.rowsFetched : null,
    current: metricsOf(parsed),
    // **The exporter writes the previous window as well.** It did not always:
    // the routine described a second window and the script fetched one, and
    // the connector said the previous period was not there. It is there now,
    // under `previous`, and reading it is what makes the comparison real.
    previous: parsed.previous && Array.isArray(parsed.previous.rows) ? metricsOf(parsed.previous) : null,
  });
}

/**
 * The metrics of the export.
 *
 * The export's own totals are used when it has them; otherwise the rows
 * are added up. **Either way the measurement says which.**
 */
function metricsOf(parsed) {
  const rows = rowsOf(parsed);
  const totals = parsed.totals ?? parsed.summary ?? null;
  const clicks = numberOf(totals?.clicks) ?? sumOf(rows, 'clicks');
  const impressions = numberOf(totals?.impressions) ?? sumOf(rows, 'impressions');

  const clicksMeasurement = clicks === null
    ? gap(SOURCE, 'the export holds no click count')
    : (numberOf(totals?.clicks) !== null
      ? measured(clicks, SOURCE, 'the click total in the export')
      : derived(clicks, SOURCE, 'the click counts of the query-by-page rows added up'));
  const impressionsMeasurement = impressions === null
    ? gap(SOURCE, 'the export holds no impression count')
    : (numberOf(totals?.impressions) !== null
      ? measured(impressions, SOURCE, 'the impression total in the export')
      : derived(impressions, SOURCE, 'the impression counts of the query-by-page rows added up'));

  // **The rate is worked out from the two counts.** The exporter writes
  // each row's own rate in the unit the API returned it, and the routines
  // document that unit differently from the code that writes it. Dividing
  // the clicks by the impressions is right whatever that unit is.
  const ctr = clicks === null || impressions === null || impressions === 0
    ? gap(SOURCE, 'the export does not hold enough to work out a click-through rate')
    : derived((clicks / impressions) * 100, SOURCE, 'the clicks divided by the impressions, as a percentage, which is the unit the routines use');

  const position = weightedPosition(rows);
  const positionMeasurement = position === null
    ? gap(SOURCE, 'the export holds no position figures')
    : derived(position, SOURCE, 'the average position, weighted by impressions');

  return {
    from: parsed.startDate ?? parsed.current?.from ?? null,
    to: parsed.endDate ?? parsed.current?.to ?? null,
    rows: Array.isArray(rows) ? rows.length : 0,
    clicks: clicksMeasurement,
    impressions: impressionsMeasurement,
    ctr,
    position: positionMeasurement,
  };
}

/**
 * The rows, wherever the export keeps them.
 */
function rowsOf(parsed) {
  if (Array.isArray(parsed.rows)) return parsed.rows;
  for (const name of ['current', 'windows.current', 'last', 'recent']) {
    const window = name.split('.').reduce((carry, key) => (carry === null || carry === undefined ? null : carry[key]), parsed);
    if (window !== null && typeof window === 'object') {
      for (const key of ['rows', 'queries', 'data']) {
        if (Array.isArray(window[key])) return window[key];
      }
    }
  }
  return null;
}

/**
 * The impression-weighted average position of a set of rows.
 */
function weightedPosition(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let weight = 0;
  let total = 0;
  for (const row of rows) {
    const position = numberOf(row?.position);
    const impressions = numberOf(row?.impressions) ?? 0;
    if (position === null) continue;
    weight += impressions;
    total += position * impressions;
  }
  if (weight === 0) return null;
  return total / weight;
}

/**
 * A number, or null.
 */
function numberOf(value) {
  return typeof value === 'number' && Number.isFinite(value) ? value : null;
}

/**
 * The sum of a field over a set of rows, or null.
 */
function sumOf(rows, field) {
  if (!Array.isArray(rows) || rows.length === 0) return null;
  let total = 0;
  let seen = false;
  for (const row of rows) {
    const value = numberOf(row?.[field]);
    if (value === null) continue;
    total += value;
    seen = true;
  }
  return seen ? total : null;
}

/**
 * A snapshot in the shape every source returns.
 */
function snapshot({
  available,
  reason,
  via = null,
  file = null,
  site = null,
  generated_at = null,
  days = null,
  row_limit = null,
  rows_fetched = null,
  current = null,
  previous = null,
}) {
  return {
    source: SOURCE,
    available,
    reason,
    via,
    file,
    site,
    generated_at,
    days,
    row_limit,
    rows_fetched,
    current,
    previous,
    read_at: new Date().toISOString(),
  };
}
