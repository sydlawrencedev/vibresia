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
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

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

if (process.argv[2] !== 'record') {
  console.error('usage: node scripts/analytics.mjs record --kind <k> --name <n> --status <completed|failed> --started <ISO> --ended <ISO>');
  process.exit(2);
}

const kind = arg('--kind');
const name = arg('--name');
const status = arg('--status');
const started = arg('--started');
const ended = arg('--ended');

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
