/**
 * The ledger.
 *
 * **One record per run, one line per record, one file per month.** The
 * format is JSON Lines because a ledger that is appended to is cheap and a
 * ledger that is rewritten is not: the measurement layer runs inside every
 * agent run, and a measurement layer that rewrites a file every time is a
 * measurement layer that costs time on every run. Appending one line is
 * the cheapest thing a program can do to a file.
 *
 * The other reason for JSON Lines is that a person can read it. `cat` on a
 * ledger shows every run, and `grep` finds the one they want, without a
 * tool and without a query language.
 *
 * A corrupt line is skipped and counted rather than thrown. **A ledger
 * that refuses to open because of one bad line is a ledger that stops
 * being written to**, and a measurement layer that stops recording because
 * of one bad record is worse than one that records the gap.
 */

import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { validateRunRecord } from './record.mjs';

/**
 * The files the ledger holds.
 *
 * @param {string} dir the analytics directory, absolute
 * @returns {{runs: string, baselines: string, links: string, assets: string, events: string, sources: string, reports: string}}
 */
export function ledgerPaths(dir) {
  return {
    runs: join(dir, 'runs'),
    baselines: join(dir, 'baselines'),
    links: join(dir, 'attribution', 'links.jsonl'),
    // **The assets are the other half of the attribution ledger.** A link
    // says what an outcome was measured against; an asset says what was
    // made, by which run, and when it is due to be measured.
    assets: join(dir, 'attribution', 'assets.jsonl'),
    // **The events are the ledger's own log.** What was recorded, what was
    // ingested, what was linked and what could not be read, one line each.
    events: join(dir, 'events.jsonl'),
    sources: join(dir, 'sources'),
    reports: join(dir, 'reports'),
  };
}

/**
 * The ledger file for the month a run belongs to.
 */
export function runsFileFor(dir, when) {
  const month = String(when ?? new Date().toISOString()).slice(0, 7);
  return join(ledgerPaths(dir).runs, `${month}.jsonl`);
}

/**
 * Writes one run record to the ledger.
 *
 * The record is checked against the shape first. **A malformed record is
 * refused rather than written**, because a ledger that holds a record
 * without provenance is worse than a ledger that is short one line: the
 * short line is visible, and the malformed one is not.
 *
 * @param {string} dir the analytics directory
 * @param {object} record the run record
 * @returns {{ok: boolean, file: string|null, errors: string[]}}
 */
export function appendRun(dir, record) {
  const { ok, errors } = validateRunRecord(record);
  if (!ok) return { ok: false, file: null, errors };
  const file = runsFileFor(dir, record.started_at);
  try {
    mkdirSync(dirname(file), { recursive: true });
    appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
  } catch (err) {
    return { ok: false, file, errors: [`the record could not be written: ${err.message}`] };
  }
  return { ok: true, file, errors: [] };
}

/**
 * Whether a run is already in the ledger.
 *
 * **A run is recorded once.** The runner records its own runs, and a
 * wrapper that also records them would double every figure in the report.
 * The check reads the one month's file the run belongs to, not the ledger.
 *
 * @param {string} dir the analytics directory
 * @param {string} runId the runner's identifier for the run
 * @param {string} when the run's start, which names the month
 * @returns {boolean}
 */
export function hasRun(dir, runId, when) {
  const file = runsFileFor(dir, when);
  if (!existsSync(file)) return false;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return false;
  }
  return text.includes(JSON.stringify(runId));
}

/**
 * Reads the run records.
 *
 * @param {string} dir the analytics directory
 * @param {object} [options]
 * @param {string} [options.since] an ISO date; records before it are skipped
 * @param {string} [options.until] an ISO date; records after it are skipped
 * @param {'agent'|'routine'} [options.kind]
 * @param {string} [options.name]
 * @returns {{records: object[], unreadable: string[]}}
 */
export function readRuns(dir, { since = null, until = null, kind = null, name = null } = {}) {
  const folder = ledgerPaths(dir).runs;
  const records = [];
  const unreadable = [];
  let files;
  try {
    files = readdirSync(folder, { withFileTypes: true })
      // Local patch: only the kit's own monthly files (YYYY-MM.jsonl). This
      // project keeps its own run ledger, `ledger.jsonl`, in the same folder
      // for the dashboard and the HUD (`scripts/analytics.mjs record`). It has
      // a different shape, and reading it made every run "blocked: invalid run
      // ledger".
      .filter((entry) => entry.isFile() && /^\d{4}-\d{2}\.jsonl$/.test(entry.name))
      .map((entry) => join(folder, entry.name))
      .sort();
  } catch {
    return { records, unreadable };
  }
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      unreadable.push(file);
      continue;
    }
    for (const line of text.split('\n')) {
      if (line.trim() === '') continue;
      let record;
      try {
        record = JSON.parse(line);
      } catch {
        unreadable.push(file);
        continue;
      }
      if (!validateRunRecord(record).ok) {
        unreadable.push(file);
        continue;
      }
      if (!withinWindow(record, since, until)) continue;
      if (kind !== null && record.kind !== kind) continue;
      if (name !== null && record.name !== name) continue;
      records.push(record);
    }
  }
  records.sort((a, b) => String(a.started_at).localeCompare(String(b.started_at)));
  return { records, unreadable };
}

/**
 * Whether a record falls inside a window.
 */
function withinWindow(record, since, until) {
  const when = Date.parse(record.started_at);
  if (!Number.isFinite(when)) return false;
  if (since !== null) {
    const from = Date.parse(since);
    if (Number.isFinite(from) && when < from) return false;
  }
  if (until !== null) {
    const to = Date.parse(until);
    if (Number.isFinite(to) && when > to) return false;
  }
  return true;
}

/**
 * Writes a file, creating the directory it lives in.
 */
export function writeJson(dir, name, value) {
  const file = join(dir, name);
  mkdirSync(dirname(file), { recursive: true });
  writeFileSync(file, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  return file;
}

/**
 * Reads a JSON file, or null when it is not there or cannot be parsed.
 */
export function readJson(file) {
  if (!existsSync(file)) return null;
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/**
 * Appends a line to a JSON Lines file.
 */
export function appendLine(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  appendFileSync(file, `${JSON.stringify(value)}\n`, 'utf8');
  return file;
}

/**
 * Reads a JSON Lines file into a list. A line that will not parse is
 * skipped and counted.
 */
export function readLines(file) {
  const values = [];
  if (!existsSync(file)) return { values, unreadable: 0 };
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { values, unreadable: 1 };
  }
  let unreadable = 0;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    try {
      values.push(JSON.parse(line));
    } catch {
      unreadable += 1;
    }
  }
  return { values, unreadable };
}
