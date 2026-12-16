/**
 * Baselines.
 *
 * **A change to a prompt is invisible without something to compare it
 * with.** "The harvest agent uses fewer tokens now" is a claim about a
 * change, and the only way to check it is to have kept what it used to
 * cost. So the kit writes a baseline — the token and context shape of
 * every part at a moment in time — and every later run is compared with
 * it.
 *
 * A baseline is taken at install, when the project is first measured, and
 * again whenever somebody asks for one. It holds what was measured, and
 * it holds the gaps too: **a baseline that records only the parts that
 * worked is a baseline that will claim an improvement that was never
 * measured.**
 */

import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { ledgerPaths, readJson, writeJson } from './ledger.mjs';
import { valueOf } from './measure.mjs';
import { totalsOf } from './ranking.mjs';

/** The shape of a baseline. */
export const BASELINE_SCHEMA = 'luros.analytics.baseline/1';

/**
 * Captures a baseline.
 *
 * @param {object} options
 * @param {object[]} options.records the run records to summarise
 * @param {object[]} [options.contexts] the context profiles, one per part
 * @param {object[]} [options.sources] the source snapshots
 * @param {string} [options.note]
 * @returns {object} the baseline
 */
export function captureBaseline({ records = [], contexts = [], sources = [], note = null } = {}) {
  const totals = totalsOf(records);
  const parts = new Map();
  for (const record of records) {
    const key = `${record.kind}:${record.name}`;
    let part = parts.get(key);
    if (part === undefined) {
      part = { kind: record.kind, name: record.name, runs: 0, tokens: 0, measured_runs: 0, unmeasured_runs: 0 };
      parts.set(key, part);
    }
    part.runs += 1;
    const total = valueOf(record.usage?.total_tokens);
    if (total === null) part.unmeasured_runs += 1;
    else {
      part.measured_runs += 1;
      part.tokens += total;
    }
  }

  return {
    schema: BASELINE_SCHEMA,
    captured_at: new Date().toISOString(),
    note,
    runs: {
      total: totals.runs,
      measured: totals.measured_runs,
      unmeasured: totals.unmeasured_runs,
      tokens: totals.tokens,
      tokens_known: totals.tokens_known,
    },
    parts: [...parts.values()].sort((a, b) => b.tokens - a.tokens),
    contexts: contexts.map((profile) => ({
      kind: profile.kind,
      name: profile.name,
      total: profile.total,
      files: profile.files,
    })),
    sources: sources.map((snapshot) => ({
      source: snapshot.source,
      available: snapshot.available,
      reason: snapshot.reason,
      read_at: snapshot.read_at,
      summary: summariseSource(snapshot),
    })),
  };
}

/**
 * The headline figures of a source snapshot.
 */
function summariseSource(snapshot) {
  if (snapshot.source === 'gsc') {
    return {
      current: snapshot.current ?? null,
      previous: snapshot.previous ?? null,
    };
  }
  if (snapshot.source === 'posthog') {
    return { conversions: snapshot.conversions ?? null, counts: snapshot.counts ?? {} };
  }
  if (snapshot.source === 'ai-visibility') {
    return { points: (snapshot.series ?? []).length };
  }
  return {};
}

/**
 * Writes a baseline to the ledger.
 *
 * Two files are written: one named for the day, so the history is kept,
 * and one called `latest`, so a comparison does not have to know the
 * date.
 *
 * @param {string} dir the analytics directory
 * @param {object} baseline
 * @returns {{dated: string, latest: string}}
 */
export function writeBaseline(dir, baseline) {
  const day = String(baseline.captured_at ?? new Date().toISOString()).slice(0, 10);
  const folder = ledgerPaths(dir).baselines;
  const dated = writeJson(folder, `${day}.json`, baseline);
  const latest = writeJson(folder, 'latest.json', baseline);
  return { dated, latest };
}

/**
 * The baselines on file, newest first.
 */
export function readBaselines(dir) {
  const folder = ledgerPaths(dir).baselines;
  const { values } = readBaselineFiles(folder);
  return values.sort((a, b) => String(b.captured_at).localeCompare(String(a.captured_at)));
}

/**
 * Reads the baseline files in a folder.
 */
function readBaselineFiles(folder) {
  let entries;
  try {
    entries = readdirSync(folder, { withFileTypes: true });
  } catch {
    return { values: [] };
  }
  const values = [];
  for (const entry of entries) {
    if (!entry.isFile() || !entry.name.endsWith('.json')) continue;
    if (entry.name === 'latest.json') continue;
    const parsed = readBaselineFile(join(folder, entry.name));
    if (parsed !== null) values.push(parsed);
  }
  return { values };
}

function readBaselineFile(file) {
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed === null || typeof parsed !== 'object') return null;
    return parsed;
  } catch {
    return null;
  }
}

/**
 * Compares what is happening now with what the baseline recorded.
 *
 * **The comparison is per part, and it says which way it moved.** A part
 * that was not in the baseline has no comparison, and a part whose tokens
 * were not measured has no movement either: both are gaps, and the
 * result says so rather than showing a zero.
 *
 * @param {object} current the current summary, from `captureBaseline`
 * @param {object} baseline the baseline to compare with
 * @returns {object[]} the comparison, one entry per part
 */
export function compareBaseline(current, baseline) {
  const before = new Map((baseline?.parts ?? []).map((part) => [`${part.kind}:${part.name}`, part]));
  const now = new Map((current?.parts ?? []).map((part) => [`${part.kind}:${part.name}`, part]));
  const keys = [...new Set([...before.keys(), ...now.keys()])].sort();
  const comparisons = [];
  for (const key of keys) {
    const was = before.get(key) ?? null;
    const is = now.get(key) ?? null;
    if (was === null) {
      comparisons.push({
        kind: is.kind,
        name: is.name,
        state: 'new',
        baseline_tokens: null,
        current_tokens: is.tokens,
        change: null,
        reason: 'this part was not in the baseline',
      });
      continue;
    }
    if (is === null) {
      comparisons.push({
        kind: was.kind,
        name: was.name,
        state: 'gone',
        baseline_tokens: was.tokens,
        current_tokens: null,
        change: null,
        reason: 'this part did not run in the period being compared',
      });
      continue;
    }
    if (was.unmeasured_runs > 0 && was.measured_runs === 0) {
      comparisons.push({
        kind: is.kind,
        name: is.name,
        state: 'unknown',
        baseline_tokens: null,
        current_tokens: is.measured_runs > 0 ? is.tokens : null,
        change: null,
        reason: 'the baseline did not measure this part, so there is nothing to compare with',
      });
      continue;
    }
    if (is.unmeasured_runs > 0 && is.measured_runs === 0) {
      comparisons.push({
        kind: is.kind,
        name: is.name,
        state: 'unknown',
        baseline_tokens: was.tokens,
        current_tokens: null,
        change: null,
        reason: 'this part was not measured in the period being compared',
      });
      continue;
    }
    const change = is.tokens - was.tokens;
    comparisons.push({
      kind: is.kind,
      name: is.name,
      state: 'compared',
      baseline_tokens: was.tokens,
      current_tokens: is.tokens,
      change,
      change_share: was.tokens === 0 ? null : change / was.tokens,
      reason: null,
    });
  }
  return comparisons;
}

/**
 * The baseline of a project, read from the ledger.
 */
export function latestBaseline(dir) {
  const baselines = readBaselines(dir);
  if (baselines.length > 0) return baselines[0];
  return readJson(join(ledgerPaths(dir).baselines, 'latest.json'));
}
