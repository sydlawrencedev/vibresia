#!/usr/bin/env node
/**
 * The Search Console export, read from the project's own PostHog.
 *
 * **The kit's first path needs a Google credential.** `gsc-export.js` asks
 * Search Console with an OAuth token and writes `gsc-28d.json`. When that
 * token is not set, the harvest routine exits 2 and ships nothing, while the
 * project's PostHog already holds the same rows through its native
 * `GoogleSearchConsole` source.
 *
 * This writes the same file, in the same shape, from the warehouse:
 *
 *   node scripts/gsc-warehouse.mjs --days 28 --name gsc-28d \
 *     --host https://us.i.posthog.com --project 715415 \
 *     --site https://example.com \
 *     --out docs/ops/seo/pulse/exports/gsc-28d.json
 *
 * **The output is the export's contract, not a second one.** It carries the
 * current window under `rows`, the previous under `previous.rows`, the newest
 * synced date under `latestCompleteDate`, and the same row fields. The
 * harvest routine reads it without knowing which path wrote it.
 *
 * **The freshness is the warehouse's, not today's.** The newest date the
 * source holds is the end of the window, so a sync that stopped three days
 * ago says so rather than reporting three empty days as no traffic.
 *
 * It needs:
 *   POSTHOG_PERSONAL_API_KEY   the key the error check already uses
 *
 * Nothing is written when the read fails. A stale file left in place would
 * be read as a fresh one, which is the failure the export already refuses.
 */

import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

import { resolveSourcePaths } from '../analytics/sources/index.mjs';
import { readWarehouse } from '../analytics/sources/gsc-warehouse.mjs';

/** The default file name, as the routine passes it. */
export const DEFAULT_NAME = 'gsc-28d';

/** The default place the routine reads from, relative to the project root. */
export const DEFAULT_OUT = 'docs/ops/seo/pulse/exports/gsc-28d.json';

/**
 * The options, from the command line.
 *
 * **The host, project and site come from the project's own answers when they
 * are not passed.** The routine runs this from the project root, where
 * `.luros.md` holds the analytics host and project, so the command it writes
 * does not have to carry them. A flag still wins, for a project whose answers
 * are elsewhere.
 */
export function parseArgs(argv = []) {
  const out = {
    days: 28,
    name: DEFAULT_NAME,
    out: null,
    stdout: false,
    host: process.env.POSTHOG_HOST ?? null,
    project: process.env.POSTHOG_PROJECT ?? null,
    site: null,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--stdout') { out.stdout = true; continue; }
    if (arg === '--days') { out.days = Number(argv[++i]); continue; }
    if (arg.startsWith('--days=')) { out.days = Number(arg.slice('--days='.length)); continue; }
    if (arg === '--name') { out.name = argv[++i] ?? DEFAULT_NAME; continue; }
    if (arg.startsWith('--name=')) { out.name = arg.slice('--name='.length); continue; }
    if (arg === '--out') { out.out = argv[++i] ?? null; continue; }
    if (arg.startsWith('--out=')) { out.out = arg.slice('--out='.length); continue; }
    if (arg === '--host') { out.host = argv[++i] ?? null; continue; }
    if (arg.startsWith('--host=')) { out.host = arg.slice('--host='.length); continue; }
    if (arg === '--project') { out.project = argv[++i] ?? null; continue; }
    if (arg.startsWith('--project=')) { out.project = arg.slice('--project='.length); continue; }
    if (arg === '--site') { out.site = argv[++i] ?? null; continue; }
    if (arg.startsWith('--site=')) { out.site = arg.slice('--site='.length); continue; }
  }
  return out;
}

/**
 * The export file, from a warehouse read.
 *
 * **The shape is the export's**, because the routine is not told which path
 * wrote the file. The `source` field says which one did, for the report.
 */
export function reportFromRead(read, { name = DEFAULT_NAME } = {}) {
  if (!read?.available) throw new Error(read?.reason ?? 'the warehouse could not be read');
  return {
    name,
    source: 'posthog-warehouse',
    site: read.site,
    startDate: read.windows.current.start,
    endDate: read.windows.current.end,
    latestCompleteDate: read.latestCompleteDate,
    days: read.days,
    // **There is no API row cap on this path.** The warehouse grouped the
    // rows before returning them; the field stays so a reader that expects
    // the export's shape does not have to special-case the file.
    rowLimit: null,
    rowsFetched: read.current.rows.length,
    rows: read.current.rows,
    // **The page dimension, which the query rows cannot reach.** Three
    // quarters of the site's impressions carry no query, and the harvest
    // now works on them as their own population.
    pageRows: read.pageRows ?? [],
    pageRowsRead: read.pageRowsRead !== false,
    previous: {
      startDate: read.windows.previous.start,
      endDate: read.windows.previous.end,
      rowsFetched: read.previous.rows.length,
      rows: read.previous.rows,
      pageRows: read.previousPageRows ?? [],
      pageRowsRead: read.previousPageRowsRead !== false,
    },
  };
}

/** Whether this file is the process entry point. */
const RUNNING = import.meta.url === `file://${process.argv[1]}`;

if (RUNNING) {
  const options = parseArgs(process.argv.slice(2));
  const apiKey = process.env.POSTHOG_PERSONAL_API_KEY ?? '';
  if (!apiKey.trim()) {
    process.stderr.write(
      'gsc-warehouse: no PostHog key. Set POSTHOG_PERSONAL_API_KEY.\n'
      + 'gsc-warehouse: no export was written, and no stale file was used in its place.\n',
    );
    process.exitCode = 2;
  } else {
    // **The project's own answers, resolved where the script runs.** The
    // routine starts this from the project root, so `.luros.md` is there.
    const paths = resolveSourcePaths({ projectRoot: process.cwd(), config: {} });
    const host = options.host ?? paths.analytics_host;
    const project = options.project ?? paths.analytics_project;
    const site = options.site ?? paths.answers?.site_url ?? null;
    const out = options.out
      ?? resolve(join(paths.operations_dir ?? 'docs/ops', 'seo', 'pulse', 'exports', `${options.name}.json`));
    if (!host || !project) {
      process.stderr.write(
        'gsc-warehouse: no analytics host or project. Answer analytics_host and analytics_project in .luros.md, or pass --host and --project.\n'
        + 'gsc-warehouse: no export was written, and no stale file was used in its place.\n',
      );
      process.exitCode = 2;
    } else {
      const read = await readWarehouse({
        host,
        project: String(project),
        apiKey,
        days: options.days,
        site,
      });
      if (!read.available) {
        process.stderr.write(`gsc-warehouse: ${read.reason}\n`);
        process.stderr.write('gsc-warehouse: no export was written, and no stale file was used in its place.\n');
        process.exitCode = 2;
      } else {
        const report = reportFromRead(read, { name: options.name });
        const text = `${JSON.stringify(report, null, 2)}\n`;
        if (options.stdout) {
          process.stdout.write(text);
        } else {
          mkdirSync(dirname(out), { recursive: true });
          writeFileSync(out, text);
          process.stdout.write(`WROTE=${out}\n`);
        }
        process.stdout.write(`SOURCE=posthog-warehouse\n`);
        process.stdout.write(`LATEST_COMPLETE_DATE=${report.latestCompleteDate}\n`);
        process.stdout.write(`ROWS=${report.rowsFetched}\n`);
        process.stdout.write(`PREVIOUS_START=${report.previous.startDate}\n`);
        process.stdout.write(`PREVIOUS_END=${report.previous.endDate}\n`);
        process.stdout.write(`PREVIOUS_ROWS=${report.previous.rowsFetched}\n`);
      }
    }
  }
}
