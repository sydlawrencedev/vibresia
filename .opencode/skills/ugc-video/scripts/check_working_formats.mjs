#!/usr/bin/env node
/**
 * Mechanical 7-day freshness gate for working-formats.md.
 *
 * Usage:
 *   node check_working_formats.mjs <path/to/working-formats.md> [format_id]
 *
 * Exits 0 if the file exists, has a valid last_verified ISO date strictly
 * younger than expires_after_days (default 7), and (when format_id is given)
 * declares that format_id under Approved formats. Exits non-zero otherwise.
 */
import { existsSync, readFileSync } from 'node:fs';

const filePath = process.argv[2] || 'content/video/working-formats.md';
const requestedFormat = process.argv[3] || null;

if (!existsSync(filePath)) {
  console.error(`GATE CLOSED: working formats file missing at ${filePath}`);
  console.error('Research current winning formats for the project ICP and create this file before scripting.');
  process.exit(1);
}

const raw = readFileSync(filePath, 'utf8');
const fmMatch = raw.match(/^---\r?\n([\s\S]*?)\r?\n---/);
if (!fmMatch) {
  console.error(`GATE CLOSED: ${filePath} has no YAML frontmatter with last_verified.`);
  process.exit(1);
}

const fm = fmMatch[1];
const verifiedMatch = fm.match(/^last_verified:\s*["']?(\d{4}-\d{2}-\d{2})["']?\s*$/m);
if (!verifiedMatch) {
  console.error(`GATE CLOSED: ${filePath} is missing a valid YYYY-MM-DD last_verified date.`);
  process.exit(1);
}

const maxDaysMatch = fm.match(/^expires_after_days:\s*(\d+)\s*$/m);
const maxDays = maxDaysMatch ? Number(maxDaysMatch[1]) : 7;

const verifiedDate = new Date(`${verifiedMatch[1]}T00:00:00Z`);
const now = new Date();
const todayUtc = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
const ageDays = Math.floor((todayUtc - verifiedDate) / (1000 * 60 * 60 * 24));

if (Number.isNaN(ageDays) || ageDays < 0) {
  console.error(`GATE CLOSED: invalid last_verified date (${verifiedMatch[1]}).`);
  process.exit(1);
}

if (ageDays >= maxDays) {
  console.error(
    `GATE CLOSED: ${filePath} is ${ageDays} days old (last_verified: ${verifiedMatch[1]}, limit: < ${maxDays} days).`
  );
  console.error('Refresh the working formats list for the current ICP before creating any new videos.');
  process.exit(1);
}

const formatIds = [...raw.matchAll(/^###\s+`([a-z0-9-]+)`/gm)].map((m) => m[1]);
if (formatIds.length === 0) {
  console.error(`GATE CLOSED: no approved format IDs (### \`format-id\`) found in ${filePath}.`);
  process.exit(1);
}

if (requestedFormat && !formatIds.includes(requestedFormat)) {
  console.error(`GATE CLOSED: format "${requestedFormat}" is not in approved formats: ${formatIds.join(', ')}`);
  process.exit(1);
}

console.log(
  `GATE OPEN: ${filePath} verified ${verifiedMatch[1]} (${ageDays}d old, limit < ${maxDays}d). Approved formats: ${formatIds.join(', ')}`
);
