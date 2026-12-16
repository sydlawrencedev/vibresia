#!/usr/bin/env node
/**
 * The SERP gate check.
 *
 * **A page written without reading the results people will actually see
 * is written for nobody.** The gate is one record per page, and this
 * check reads it before anything is drafted.
 *
 * **It fails on a missing record, an incomplete one, a record whose
 * template is not the spec's template, and a decision that was never
 * signed off.** And it says *do not draft this page* when the decision
 * is a merge or a skip, because the honest answer to those two is that no
 * page is written.
 *
 * Usage:
 *   node scripts/check-serp-gate.mjs --record content/intent/what-it-is.md \
 *     --spec content/page-specs/guide-page.json
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/** The fields the record's frontmatter has to carry. */
export const REQUIRED_FIELDS = ['url', 'template', 'query', 'date', 'market', 'decision'];

/** The decisions a record may carry. */
export const DECISIONS = ['create', 'improve', 'merge', 'skip'];

/**
 * The frontmatter of a record, and its body.
 *
 * **The record is read as it is written.** A record whose frontmatter is
 * unreadable is a record nobody can check.
 */
export function readRecord(content) {
  const front = /^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n([\s\S]*))?$/.exec(content);
  if (front === null) return { fields: {}, body: '', results: [] };
  const fields = {};
  let current = null;
  for (const line of front[1].split(/\r?\n/)) {
    const match = /^([a-z_]+):\s*(.*)$/.exec(line.trim());
    if (match !== null) {
      current = match[1];
      fields[current] = match[2].trim();
      continue;
    }
    const item = /^\s*-\s+(.*)$/.exec(line);
    if (item !== null && current !== null) {
      if (!Array.isArray(fields[current])) fields[current] = [];
      fields[current].push(item[1].trim());
      continue;
    }
    if (current !== null && line.trim() === '') continue;
    if (current !== null) {
      // **A value continued on the next line is one value.**
      if (Array.isArray(fields[current])) fields[current][fields[current].length - 1] += ` ${line.trim()}`;
      else fields[current] = `${fields[current]} ${line.trim()}`.trim();
    }
  }
  for (const [key, value] of Object.entries(fields)) {
    if (Array.isArray(value)) fields[key] = value;
  }
  return { fields, body: front[2] ?? '', results: fields.results ?? [] };
}

/**
 * The check.
 *
 * Returns `{ ok, failures, decision, note }`. `note` says what to do when
 * the check passes, and it is not always "draft it".
 */
export function checkGate({ recordPath, specPath = null }) {
  const failures = [];
  if (!existsSync(recordPath)) {
    return {
      ok: false,
      failures: [`there is no intent record at ${recordPath}. A page is not drafted without one.`],
      decision: null,
      note: '',
    };
  }
  const { fields, body } = readRecord(readFileSync(recordPath, 'utf8'));

  for (const field of REQUIRED_FIELDS) {
    const value = fields[field];
    const empty = value === undefined || value === '' || (Array.isArray(value) && value.length === 0);
    if (empty) failures.push(`the record has no ${field}`);
  }

  // **The results were read.** A record with no source URLs is a record of
  // an intention, not of a reading. **An empty SERP is a reading**, and it
  // is recorded as `results: none`: there was nothing there, and that is
  // the finding.
  const raw = fields.results;
  const none = typeof raw === 'string' && raw.trim().toLowerCase() === 'none';
  const results = Array.isArray(raw) ? raw : [];
  if (results.length === 0 && !none) failures.push('the record names no result that was read');

  // **The reading produced something.** The body holds the page type, the
  // question, the gaps and the contribution.
  const lower = body.toLowerCase();
  for (const part of ['pagetype', 'question', 'gaps', 'contribution']) {
    if (!lower.includes(part)) failures.push(`the record does not say the ${part}`);
  }

  // **The decision is one the kit knows.**
  const decision = typeof fields.decision === 'string' ? fields.decision.toLowerCase() : null;
  if (decision !== null && !DECISIONS.includes(decision)) {
    failures.push(`the decision is "${decision}", and it is one of ${DECISIONS.slice(0, -1).join(', ')} or ${DECISIONS[DECISIONS.length - 1]}`);
  }

  // **The exception is signed.** Evidence that could not be read is
  // allowed, and an unsigned exception is a gap with a note on it.
  const exception = typeof fields.exception === 'string' ? fields.exception : '';
  if (exception !== '' && !/reviewed by .+ on \d{4}-\d{2}-\d{2}/i.test(exception)) {
    failures.push('the exception is not signed by a person with a date');
  }

  // **The template is the spec's template.** A record for a guide checked
  // against a comparison spec is a check of the wrong thing.
  if (specPath !== null && existsSync(specPath)) {
    let spec = null;
    try {
      spec = JSON.parse(readFileSync(specPath, 'utf8'));
    } catch (error) {
      failures.push(`the page spec could not be read: ${error.message}`);
    }
    if (spec !== null && typeof spec.template === 'string' && typeof fields.template === 'string') {
      if (spec.template.toLowerCase() !== fields.template.toLowerCase()) {
        failures.push(`the record is for the ${fields.template} template and the spec is the ${spec.template} one`);
      }
    }
  }

  // **A merge and a skip are not pages.** The gate passes and the answer
  // is that no page is written. **An empty SERP says so too**, because a
  // query with nothing on it is a different kind of finding.
  const note = decision === 'merge' || decision === 'skip'
    ? 'do not draft this page: the decision is to merge it or skip it.'
    : (none
      ? 'the search returned nothing for this query. The page may be drafted from this record, and it should say that.'
      : 'the page may be drafted from this record.');

  return { ok: failures.length === 0, failures, decision, note };
}

/** The command line. */
function parseArgs(argv) {
  const out = { record: null, spec: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--record' || arg === '--spec') {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        out[arg.slice(2)] = arg.slice(eq + 1);
        continue;
      }
      out[arg.slice(2)] = argv[i + 1] ?? null;
      i += 1;
    }
  }
  return out;
}

/** The entry point. */
function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (!options.record) {
    process.stderr.write('check-serp-gate: --record is needed. It is the page\'s intent record.\n');
    process.stderr.write('check-serp-gate:   node scripts/check-serp-gate.mjs --record content/intent/what-it-is.md --spec content/page-specs/guide-page.json\n');
    return 2;
  }
  const result = checkGate({
    recordPath: resolve(options.record),
    specPath: options.spec ? resolve(options.spec) : null,
  });
  if (!result.ok) {
    process.stderr.write('check-serp-gate: the page is not ready to be drafted.\n');
    for (const failure of result.failures) process.stderr.write(`  - ${failure}\n`);
    return 1;
  }
  process.stdout.write(`check-serp-gate: ${result.note}\n`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}

export { KIT_ROOT, main };
