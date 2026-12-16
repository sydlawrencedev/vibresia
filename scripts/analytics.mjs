#!/usr/bin/env node
/**
 * Run ledger for the routines dashboard and the live HUD.
 *
 *   node scripts/analytics.mjs record \
 *     --kind routine --name seo-audit \
 *     --status completed|failed \
 *     --started <ISO> --ended <ISO>
 *
 * Writes one JSON file and appends the same object to ledger.jsonl, both
 * under docs/analytics/runs/ (override the directory with ANALYTICS_RUNS_DIR).
 *
 * **It writes the kit's ledger as well, and that is the point.** The HUD
 * and the dashboard read the kit's ledger: one JSON line per run, in the
 * file for the month, in the shape `analytics/record.mjs` defines. This
 * project's own ledger is a second copy in a simpler shape, and nothing in
 * the kit reads it. So a run recorded here used to stop at ledger.jsonl
 * and never reached the page: the T3 task's runs were invisible to the
 * HUD, and the HUD showed only what the kit's own runner had tried. Both
 * copies are written now, from one command, so a routine run by the T3
 * task reaches the page without anybody copying it by hand.
 *
 * Optional: --harness (default t3-code) and --model.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import { createRunRecord } from '../analytics/record.mjs';
import { appendRun } from '../analytics/ledger.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

function arg(name) {
  const i = process.argv.indexOf(name);
  const value = i === -1 ? undefined : process.argv[i + 1];
  if (!value || value.startsWith('--')) {
    console.error(`missing ${name}`);
    process.exit(2);
  }
  return value;
}

function optionalArg(name, fallback) {
  const i = process.argv.indexOf(name);
  if (i === -1) return fallback;
  const value = process.argv[i + 1];
  if (!value || value.startsWith('--')) return fallback;
  return value;
}

if (process.argv[2] !== 'record') {
  console.error('usage: node scripts/analytics.mjs record --kind <k> --name <n> --status <completed|failed> --started <ISO> --ended <ISO>');
  process.exit(2);
}

const kind = arg('--kind');
const name = arg('--name');
const status = arg('--status');
const started = arg('--started');
const ended = arg('--ended');
const harness = optionalArg('--harness', 't3-code');
const model = optionalArg('--model', null);

if (status !== 'completed' && status !== 'failed') {
  console.error('status must be completed or failed');
  process.exit(2);
}
if (!/^[a-z0-9-]+$/.test(name)) {
  console.error('name must be the routine file name without .md');
  process.exit(2);
}
for (const [label, value] of [['started', started], ['ended', ended]]) {
  if (Number.isNaN(Date.parse(value))) {
    console.error(`${label} is not a time: ${value}`);
    process.exit(2);
  }
}

const record = { kind, name, status, started, ended, recordedAt: new Date().toISOString() };
const dir = process.env.ANALYTICS_RUNS_DIR || path.join(root, 'docs', 'analytics', 'runs');
fs.mkdirSync(dir, { recursive: true });
const stamp = started.replace(/:/g, '');
const file = path.join(dir, `${stamp}__${kind}__${name}.json`);
fs.writeFileSync(file, `${JSON.stringify(record, null, 2)}\n`);
fs.appendFileSync(path.join(dir, 'ledger.jsonl'), `${JSON.stringify(record)}\n`);
console.log(file);

// The kit's copy, in the shape the HUD reads. A run that is not an agent
// or a routine has no place in it, and the project's own copy still has it.
if (kind === 'routine' || kind === 'agent') {
  const kitRecord = createRunRecord({
    kind,
    name,
    harness,
    model,
    status,
    startedAt: started,
    endedAt: ended,
    execution: { outcome: status === 'completed' ? 'complete' : 'blocked' },
  });
  const { ok, errors, file: kitFile } = appendRun(path.dirname(dir), kitRecord);
  if (!ok) {
    console.error(`the kit's ledger refused the record: ${errors.join('; ')}`);
    process.exit(1);
  }
  console.log(kitFile);
}
