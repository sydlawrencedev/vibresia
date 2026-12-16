#!/usr/bin/env node
/**
 * The launch check.
 *
 * **Individual assets can pass their own checks and still disagree.** An ad
 * that promises one thing and a page that promises another are both
 * correct on their own, and together they are a campaign nobody can
 * believe. The launch is the moment the whole set goes out at once, so it
 * is the moment the set is read as a whole.
 *
 * **It fails on four things, and on nothing else.**
 *
 *   - the offer-change list is not empty, so an asset made from an older
 *     offer is still in the folder;
 *   - an output names an older brief version than the brief has now;
 *   - an output's offer is not the brief's offer — the ad promise and the
 *     landing page have to say the same thing;
 *   - an output makes a claim that is not on the book's allowed list.
 *
 * **A module that wrote nothing is skipped, not failed.** A search-only
 * project has no ad, and a project with no video has no cut. The check
 * says what was not there and carries on with what was.
 *
 * Usage:
 *   node scripts/check-campaign-launch.mjs --campaign campaigns/spring-launch
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import { assetHeader, listItems, labelledValue, sections } from './check-campaign-book.mjs';

const KIT_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * The campaign's outputs: every file under `outputs/`.
 *
 * **The record and the notes are not outputs.** A file that is not an
 * asset does not carry an asset's header, and a check that read one would
 * report it as an asset with no book version.
 */
export function campaignOutputs(campaignDir) {
  const dir = join(campaignDir, 'outputs');
  if (!existsSync(dir)) return [];
  const found = [];
  const walk = (current) => {
    for (const entry of readdirSync(current, { withFileTypes: true })) {
      const full = join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.name.endsWith('.md')) found.push(full);
    }
  };
  walk(dir);
  return found.sort();
}

/**
 * The brief's offer and version.
 *
 * **The brief is the authority.** Every other file in the campaign is
 * measured against it.
 */
export function readBrief(briefPath) {
  const body = readFileSync(briefPath, 'utf8');
  const parts = sections(body);
  return {
    offer: labelledValue(parts.get('Offer') ?? '', 'Offer:'),
    version: /Brief version:\s*(\d+)/.exec(body)?.[1] ?? null,
  };
}

/**
 * The book's allowed claims.
 *
 * **A claim that is not on the list is a claim nobody approved.** The
 * list is read from the book, not from the house brand: the book is the
 * campaign's own.
 */
export function readAllowedClaims(bookPath) {
  if (!existsSync(bookPath)) return null;
  const parts = sections(readFileSync(bookPath, 'utf8'));
  return listItems(parts.get('Allowed claims') ?? '').map((row) => row.cells[0].toLowerCase());
}

/**
 * The parts that write an asset into a campaign's outputs.
 *
 * **The launch reads what the other modules wrote.** These are the parts
 * that write one, so the check can say which of them said nothing.
 */
export const ASSET_PARTS = [
  'playbook:ad-creative',
  'playbook:ads',
  'playbook:social',
  'routine:social-week',
  'routine:video-pipeline',
  'playbook:homepage',
  'playbook:launch',
  'playbook:conversion',
  'playbook:offers',
  'playbook:seo',
];

/**
 * The parts a project has installed.
 *
 * **The project's own state file says what it has.** A project that never
 * installed the ads module has no ad to wait for, and the check has to be
 * able to tell that from a module that was installed and wrote nothing.
 */
export function installedParts(projectRoot) {
  const file = join(projectRoot, '.agents', '.kitstate.json');
  if (!existsSync(file)) return new Set();
  try {
    const state = JSON.parse(readFileSync(file, 'utf8'));
    return new Set(Object.keys(state.parts ?? {}));
  } catch {
    return new Set();
  }
}

/**
 * Which module each part is in.
 *
 * **The kit's own modules file says**, so the check does not have to
 * guess and the modules cannot be renamed out from under it.
 */
export function moduleOfParts() {
  const definition = JSON.parse(readFileSync(join(KIT_ROOT, 'config', 'modules.json'), 'utf8'));
  const out = new Map();
  for (const module of definition.modules) {
    for (const job of module.jobs) out.set(job, module.title);
  }
  return out;
}

/**
 * The outputs the offer-change list stranded.
 *
 * **The list is read, not guessed.** It is written by the invalidation
 * list, and it holds two tables: the outputs made from an older brief
 * version, and the outputs that name no usable version at all. Both are
 * stranded, and the names come from the list.
 */
export function strandedOutputs(changesPath) {
  if (!existsSync(changesPath)) return [];
  const parts = sections(readFileSync(changesPath, 'utf8'));
  const names = [];
  for (const heading of ['Stale', 'Outputs that name no usable brief version']) {
    const body = parts.get(heading);
    if (body === undefined) continue;
    for (const row of listItems(body)) {
      const name = row.cells[0].replace(/`/g, '').trim();
      if (name === '' || name === 'Output') continue;
      names.push(name);
    }
  }
  return names;
}

/**
 * The check.
 *
 * **Four failures, and the files they name.** A failure that does not name
 * the file is a failure nobody can fix.
 *
 * Returns `{ ok, failures, skipped, outputs }`.
 */
export function checkLaunch({ campaignDir }) {
  const failures = [];
  const skipped = [];
  const briefPath = join(campaignDir, 'brief.md');
  if (!existsSync(briefPath)) {
    return { ok: false, failures: [`there is no brief at ${briefPath}`], skipped, outputs: [] };
  }
  const brief = readBrief(briefPath);
  const allowed = readAllowedClaims(join(campaignDir, 'book.md'));

  // **The offer-change list.** An asset made from an offer that is no
  // longer the offer is still in the folder, and the launch is not ready
  // while it is.
  const changes = join(campaignDir, 'offer-changes.md');
  const stranded = strandedOutputs(changes);
  if (stranded.length > 0) {
    failures.push(`the offer-change list at ${changes} names ${stranded.length} output(s) made from an older offer: ${stranded.join(', ')}`);
  }

  const outputs = campaignOutputs(campaignDir);
  for (const file of outputs) {
    const header = assetHeader(readFileSync(file, 'utf8'));
    const name = file.replace(`${campaignDir}/`, '');

    // **Every output cites the current brief.**
    if (header.brief === null) {
      failures.push(`${name} names no brief version, so it cannot be traced to the offer it was made from`);
    } else if (brief.version !== null && String(header.brief) !== String(brief.version)) {
      failures.push(`${name} was made from brief version ${header.brief}, and the brief is now version ${brief.version}`);
    }

    // **Every output makes the brief's offer.** An ad that promises one
    // thing and a page that promises another are both correct on their
    // own, and together they are a campaign nobody can believe.
    const offer = header.offer === null ? '' : header.offer;
    if (offer !== '' && brief.offer !== '' && offer.toLowerCase() !== brief.offer.toLowerCase()) {
      failures.push(`${name} makes the offer "${offer}" and ${briefPath.replace(`${campaignDir}/`, '')} makes "${brief.offer}". The ad promise and the landing page have to say the same thing.`);
    }

    // **Every claim is on the book's list.**
    if (allowed !== null) {
      for (const claim of header.claims) {
        if (!allowed.some((item) => item === claim.toLowerCase())) {
          failures.push(`${name} makes the claim "${claim}", which is not on the book's allowed list`);
        }
      }
    }
  }

  // **A module that wrote nothing is skipped.** The check says what was
  // not there, because silence is not a report. A module the project
  // never installed is named as not installed; a module that was
  // installed and wrote nothing is named as having written nothing.
  const projectRoot = dirname(dirname(campaignDir));
  const installed = installedParts(projectRoot);
  const modules = moduleOfParts();
  const wrote = outputParts(outputs);
  const seen = new Set();
  for (const part of ASSET_PARTS) {
    const title = modules.get(part);
    if (title === undefined || seen.has(title)) continue;
    seen.add(title);
    const count = wrote.get(title) ?? 0;
    if (count > 0) continue;
    const isInstalled = ASSET_PARTS.some((other) => modules.get(other) === title && installed.has(other));
    skipped.push(isInstalled
      ? `${title} wrote no output for this campaign`
      : `${title} is not installed`);
  }

  return { ok: failures.length === 0, failures, skipped, outputs };
}

/**
 * Which module wrote the outputs.
 *
 * **The part that owns an output names the module it is in.** The kit's
 * own modules file says which module each part belongs to, so the check
 * does not have to guess.
 */
export function outputParts(outputs) {
  const definition = JSON.parse(readFileSync(join(KIT_ROOT, 'config', 'modules.json'), 'utf8'));
  const moduleOf = new Map();
  for (const module of definition.modules) {
    for (const job of module.jobs) moduleOf.set(job, module.title);
  }
  const counts = new Map();
  for (const file of outputs) {
    const header = assetHeader(readFileSync(file, 'utf8'));
    const title = header.part ? moduleOf.get(header.part) : null;
    if (title === null || title === undefined) continue;
    counts.set(title, (counts.get(title) ?? 0) + 1);
  }
  return counts;
}

/** The command line. */
function parseArgs(argv) {
  const out = { campaign: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--campaign') {
      const eq = arg.indexOf('=');
      if (eq !== -1) {
        out.campaign = arg.slice(eq + 1);
        continue;
      }
      out.campaign = argv[i + 1] ?? null;
      i += 1;
    }
  }
  return out;
}

/** The entry point. */
function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (!options.campaign) {
    process.stderr.write('check-campaign-launch: --campaign is needed.\n');
    process.stderr.write('check-campaign-launch:   node scripts/check-campaign-launch.mjs --campaign campaigns/spring-launch\n');
    return 2;
  }
  const result = checkLaunch({ campaignDir: resolve(options.campaign) });
  for (const line of result.skipped) process.stdout.write(`check-campaign-launch: ${line}\n`);
  if (!result.ok) {
    process.stderr.write('check-campaign-launch: the launch is not ready.\n');
    for (const failure of result.failures) process.stderr.write(`  - ${failure}\n`);
    return 1;
  }
  process.stdout.write(`check-campaign-launch: the campaign agrees with itself. ${result.outputs.length} output(s) read.\n`);
  return 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}

export { KIT_ROOT, main };
