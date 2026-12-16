#!/usr/bin/env node
/**
 * The campaign book check.
 *
 * **A production job calls an asset done, and "done" has to mean the same
 * thing every time.** The campaign book holds what this campaign's assets
 * have to be: the approved offer line, the sizes, the files every asset
 * includes, and the claims an asset may make. This check reads the book, the
 * brief and the asset, and says whether the asset can be called done.
 *
 * **It fails on five things, and on nothing else.**
 *
 *   - the book has not been approved by a person;
 *   - the asset names no book version, so it cannot be traced to one;
 *   - the book's offer line does not match the brief's offer;
 *   - a required dimension or a required file is missing;
 *   - the asset makes a claim that is not on the book's allowed list.
 *
 * **It does not judge the work.** Whether the creative is good is a person's
 * call, and a check that made it would be a check with taste in it. Passing
 * this check leaves the task in review, exactly as the cycle says it does.
 *
 * Usage:
 *   node scripts/check-campaign-book.mjs --campaign campaigns/spring-launch \
 *     --asset campaigns/spring-launch/outputs/ad-1.md
 */

import { existsSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * A markdown section, by its heading.
 *
 * **The heading is the field's name.** The template writes the headings and
 * the fields under them, and a book that renames a heading has renamed the
 * field rather than broken the check.
 */
export function sections(markdown) {
  const out = new Map();
  let current = null;
  let body = [];
  for (const line of String(markdown ?? '').split('\n')) {
    const heading = /^##\s+(.*\S)\s*$/.exec(line);
    if (heading !== null) {
      if (current !== null) out.set(current, body.join('\n'));
      current = heading[1];
      body = [];
      continue;
    }
    if (current !== null) body.push(line);
  }
  if (current !== null) out.set(current, body.join('\n'));
  return out;
}

/**
 * The value under a label, in a section.
 *
 * **A label with nothing after it is an empty field.** The template writes
 * the label on its own line, so a filled field is a label with something
 * after it.
 */
export function labelledValue(body, label) {
  const lines = String(body ?? '').split('\n');
  const at = lines.findIndex((line) => line.trim().startsWith(label));
  if (at === -1) return '';
  const rest = lines[at].trim().slice(label.length);
  return [rest, ...lines.slice(at + 1)].join('\n').trim();
}

/**
 * A list of items under a heading: one per line, or one per row of a
 * table.
 *
 * **A table row is a list item here.** The book writes the required
 * dimensions as a table and the allowed claims as a list, and both are
 * lists to the check.
 */
export function listItems(body) {
  const out = [];
  const rows = [];
  for (const raw of String(body ?? '').split('\n')) {
    const line = raw.trim();
    if (line === '') continue;
    if (line.startsWith('|')) {
      const cells = line.split('|').map((cell) => cell.trim()).filter((cell) => cell !== '');
      if (cells.length === 0) continue;
      rows.push(cells);
      continue;
    }
    const bullet = /^[-*]\s+(.*)$/.exec(line);
    if (bullet !== null) {
      out.push({ cells: [bullet[1]], text: bullet[1] });
      continue;
    }
  }
  // **A table's header row and the rule under it are not items.** A
  // header is the row the rule follows, and a table whose first row is
  // data has no rule under it.
  const isRule = (cells) => cells.every((cell) => /^:?-{2,}:?$/.test(cell));
  for (let i = 0; i < rows.length; i += 1) {
    const cells = rows[i];
    if (isRule(cells)) continue;
    if (i === 0 && rows.length > 1 && isRule(rows[1])) continue;
    out.push({ cells, text: cells.join(' ') });
  }
  return out;
}

/**
 * The header of an asset.
 *
 * **The header is read, not guessed.** An asset that names no book version
 * cannot be traced to a book, and an asset that cannot be traced is not
 * done.
 */
export function assetHeader(content) {
  const header = { brief: null, book: null, part: null, kind: null, size: null, offer: null, includes: [], claims: [] };
  const front = /^---\r?\n([\s\S]*?)\r?\n---/.exec(content);
  if (front === null) return header;
  for (const line of front[1].split(/\r?\n/)) {
    const match = /^([a-z_]+):\s*(.*)$/.exec(line.trim());
    if (match === null) continue;
    const key = match[1];
    const value = match[2].trim();
    if (key === 'brief' || key === 'book') {
      header[key] = Number.isInteger(Number(value)) && value !== '' ? Number(value) : null;
      continue;
    }
    if (key === 'includes' || key === 'claims') {
      header[key] = value === '' ? [] : value.split(',').map((item) => item.trim()).filter(Boolean);
      continue;
    }
    if (key === 'part' || key === 'kind' || key === 'size' || key === 'offer') {
      header[key] = value === '' ? null : value;
    }
  }
  return header;
}

/**
 * The campaign's book.
 *
 * **An unapproved book is read, not refused.** The check has to say which
 * of the five things failed, and the first of them is that nobody has
 * approved the book.
 */
export function readBook(bookPath) {
  const body = readFileSync(bookPath, 'utf8');
  const parts = sections(body);
  const dimensions = new Map();
  for (const row of listItems(parts.get('Required dimensions') ?? '')) {
    if (row.cells.length < 2) continue;
    dimensions.set(row.cells[0].toLowerCase(), row.cells[1]);
  }
  return {
    approved: labelledValue(parts.get('Approved') ?? '', 'Approved:'),
    offerLine: labelledValue(parts.get('The offer line') ?? '', 'Offer line:'),
    dimensions,
    requiredFiles: listItems(parts.get('Required files') ?? '').map((row) => row.cells[0].toLowerCase()),
    allowedClaims: listItems(parts.get('Allowed claims') ?? '').map((row) => row.cells[0].toLowerCase()),
    version: /Book version:\s*(\d+)/.exec(body)?.[1] ?? null,
  };
}

/**
 * The check.
 *
 * **Five failures and no others.** A check that fails for reasons the
 * caller cannot act on is a check nobody runs.
 *
 * Returns `{ ok, failures, book, header }`. `failures` is a list of
 * sentences a person can act on.
 */
export function checkAsset({ campaignDir, assetPath }) {
  const failures = [];
  const bookPath = join(campaignDir, 'book.md');
  const briefPath = join(campaignDir, 'brief.md');

  if (!existsSync(bookPath)) {
    return {
      ok: false,
      failures: [`there is no book at ${bookPath}`],
      book: null,
      header: null,
    };
  }
  const book = readBook(bookPath);
  const header = assetHeader(existsSync(assetPath) ? readFileSync(assetPath, 'utf8') : '');

  // **The book has to be approved by a person.** Everything else about it
  // is a draft until somebody signs it.
  if (book.approved === '') {
    failures.push('the book has not been approved. Nobody has put a name and a date on it.');
  }

  // **The asset has to name the book it was made from.** An asset that
  // names none cannot be traced to a book, so nobody can tell later
  // whether it is still current.
  if (header.book === null) {
    failures.push('the asset names no book version, so it cannot be traced to the book it was made from.');
  }

  // **The book's offer line has to be the brief's offer.** Two different
  // offers in one campaign is a campaign with two products in it.
  if (existsSync(briefPath)) {
    const brief = sections(readFileSync(briefPath, 'utf8'));
    const offer = labelledValue(brief.get('Offer') ?? '', 'Offer:');
    if (book.offerLine !== '' && offer !== '' && book.offerLine.toLowerCase() !== offer.toLowerCase()) {
      failures.push(`the book's offer line is not the brief's offer. The brief says "${offer}" and the book says "${book.offerLine}".`);
    }
  }

  // **The size has to be the one the book gives for that kind.** A
  // missing size is a missing dimension.
  const kind = (header.kind ?? '').toLowerCase();
  if (kind === '') {
    failures.push('the asset names no kind, so its size cannot be checked against the book.');
  } else if (!book.dimensions.has(kind)) {
    failures.push(`the book has no size for a ${kind}. The kinds it has are: ${[...book.dimensions.keys()].join(', ') || 'none'}.`);
  } else if (header.size === null || header.size === '') {
    failures.push(`the asset names no size. A ${kind} has to be ${book.dimensions.get(kind)}.`);
  } else if (header.size.toLowerCase() !== book.dimensions.get(kind).toLowerCase()) {
    failures.push(`the asset is ${header.size} and a ${kind} has to be ${book.dimensions.get(kind)}.`);
  }

  // **Every file the book requires has to be in the asset.**
  for (const file of book.requiredFiles) {
    if (!header.includes.some((item) => item.toLowerCase() === file)) {
      failures.push(`the asset does not include the ${file}, which the book requires.`);
    }
  }

  // **Every claim the asset makes has to be on the list.** A claim that is
  // not on it is a claim nobody approved.
  for (const claim of header.claims) {
    if (!book.allowedClaims.some((allowed) => allowed === claim.toLowerCase())) {
      failures.push(`the asset makes the claim "${claim}", which is not on the book's allowed list.`);
    }
  }

  return { ok: failures.length === 0, failures, book, header };
}

/** The command line. */
function parseArgs(argv) {
  const out = { campaign: null, asset: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--campaign' || arg === '--asset') {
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
  if (!options.campaign || !options.asset) {
    process.stderr.write('check-campaign-book: --campaign and --asset are needed.\n');
    process.stderr.write('check-campaign-book:   node scripts/check-campaign-book.mjs --campaign campaigns/spring-launch --asset campaigns/spring-launch/outputs/ad-1.md\n');
    return 2;
  }
  const result = checkAsset({
    campaignDir: resolve(options.campaign),
    assetPath: resolve(options.asset),
  });
  if (!result.ok) {
    process.stderr.write('check-campaign-book: the asset is not done.\n');
    for (const failure of result.failures) process.stderr.write(`  - ${failure}\n`);
    process.stderr.write('check-campaign-book: this check does not judge the work. Passing it still leaves the task in review.\n');
    return 1;
  }
  process.stdout.write('check-campaign-book: the asset meets the book.\n');
  process.stdout.write('check-campaign-book: this check does not judge the work. Passing it still leaves the task in review.\n');
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}

export { KIT_ROOT, main };
