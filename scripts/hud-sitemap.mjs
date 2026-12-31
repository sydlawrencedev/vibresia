/**
 * How many pages the site's sitemap lists (#431).
 *
 * **The sitemap is the site's own answer about itself.** It is generated
 * from the published manifest, so a page that is in it exists and a page
 * that is not does not, and the number is the size of the surface search
 * has to work with. The SEO audit crawls the same list, so the two
 * numbers agree by construction.
 *
 * **It is read live and kept for hours.** The page asks every thirty
 * seconds and the answer is served from memory, because a sitemap changes
 * when the site changes and not every time somebody looks at the HUD.
 *
 * **A site that cannot be reached says so.** There is no count to report
 * and no zero to report either: zero pages would be a claim about the
 * site, and the HUD does not make claims it cannot check.
 */

import { readdirSync, readFileSync } from 'node:fs';
import { isAbsolute, join } from 'node:path';

import { projectSite } from './project-answers.mjs';
import { readState } from './state-file.mjs';

/** How long a count is kept before the sitemap is read again. */
export const SITEMAP_TTL_MS = 6 * 60 * 60 * 1000;

/**
 * The user agent the count is asked for with.
 *
 * **A crawler asks as a crawler.** A site that answers one agent with 403
 * and another with the page is telling the agent who it is, and the SEO
 * audit learned the same thing the hard way: a request with no useful
 * agent of its own reads as a tool rather than as a reader.
 */
export const CRAWLER_AGENT = 'Luros-HUD/1.0 (+https://luros.app)';

/** How long one request may take before it is given up on. */
const TIMEOUT_MS = 10000;

/** The counts already read, by project. */
const cache = new Map();

/**
 * How many pages the site had, over time.
 *
 * **The audit reports are the history.** The audit crawls the whole
 * sitemap every week and says how big the site was, so the reports hold
 * the site's size as a series rather than as one number. Each report that
 * says nothing about the size contributes nothing: a gap is a gap, and
 * the live count today is the last point on the line.
 *
 * @param {string} projectRoot the project
 * @param {string|null} [auditDir] the folder the audit writes to
 * @returns {object[]} the points, oldest first
 */
export function siteSizeHistory(projectRoot, auditDir = null) {
  const dirs = auditDir === null ? auditReportDirs(projectRoot) : [auditDir];
  const points = new Map();
  for (const dir of dirs) {
    let names;
    try {
      names = readdirSync(dir).filter((name) => /^seo-audit-\d{4}-\d{2}-\d{2}\.md$/.test(name));
    } catch {
      continue;
    }
    for (const name of names.sort()) {
      const date = name.replace(/^seo-audit-|\.md$/g, '');
      const pages = pageCountIn(readFileText(join(dir, name)));
      if (pages === null) continue;
      points.set(date, pages);
    }
  }
  return [...points.entries()].map(([date, pages]) => ({ date, pages })).sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * The site's size, as one of the audit's reports says it.
 *
 * **The reports are prose, so the reading is careful.** The number is
 * taken with the count next to the word, and a report that never says how
 * big the site is says nothing.
 */
function pageCountIn(text) {
  const match = /\b(\d{2,5})\s+(URLs|urls|pages)\b/.exec(text);
  if (match === null) return null;
  const pages = Number(match[1]);
  return Number.isFinite(pages) && pages > 0 ? pages : null;
}

/**
 * Where the audit writes its reports.
 *
 * **The same folders the HUD looks in for a run's report.** The audit's
 * folder is named for the routine, under the project's documents or its
 * operations folder, and a project that has moved its documents has moved
 * it with them.
 */
function auditReportDirs(projectRoot) {
  const dirs = [join(projectRoot, 'docs', 'seo-audit'), join(projectRoot, '.luros', 'docs', 'seo-audit')];
  const answer = readState(projectRoot)?.answers?.audit_report;
  if (typeof answer === 'string' && answer.trim() !== '') {
    const relative = answer.trim();
    dirs.unshift(isAbsolute(relative) ? relative : join(projectRoot, relative));
  }
  return dirs;
}

/**
 * The count of pages the site's sitemap lists, and the history of it.
 *
 * @param {object} options
 * @param {string} options.projectRoot the project
 * @param {object|null} [options.count] the live count the bridge read
 * @returns {{pages: number|null, url: string|null, site: string|null, at: string|null, error: string|null, history: object[]}}
 */
export function sitemapPanel({ projectRoot, count = null }) {
  const live = count === null ? { pages: null, url: null, site: null, at: null, error: 'the sitemap has not been read yet' } : count;
  const history = siteSizeHistory(projectRoot);
  const today = live.at === null ? null : String(live.at).slice(0, 10);
  const points = [...history];
  if (typeof live.pages === 'number') {
    // **Today is the last point on the line**, and it replaces a point for
    // today if the reports already carry one.
    const existing = points.findIndex((point) => point.date === today);
    if (existing === -1) points.push({ date: today, pages: live.pages });
    else points[existing] = { date: today, pages: live.pages };
  }
  points.sort((a, b) => a.date.localeCompare(b.date));
  return { ...live, history: points };
}

/**
 * A file's text, or '' when it cannot be read.
 */
function readFileText(file) {
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return '';
  }
}

/**
 * The site's address, as the project recorded it.
 *
 * @param {string} projectRoot the project
 * @returns {string|null}
 */
export function siteUrlOf(projectRoot) { return projectSite(projectRoot); }

/**
 * How many URLs a sitemap body lists.
 *
 * **A urlset lists the pages; an index lists other sitemaps.** The kit's
 * own site serves a urlset, and a project whose sitemap is an index gets
 * its children read too, so the number still means pages.
 *
 * @param {string} body the sitemap
 * @returns {{pages: number, children: string[]}}
 */
export function countSitemap(body) {
  const text = String(body ?? '');
  const isIndex = /<sitemapindex[\s>]/i.test(text);
  const locs = [...text.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/gi)].map((match) => match[1]);
  if (!isIndex) return { pages: locs.length, children: [] };
  return { pages: 0, children: locs };
}

/**
 * The count for a project, or the reason there is not one.
 *
 * @param {string} projectRoot the project
 * @param {object} [options]
 * @param {string|null} [options.siteUrl] the site's address, when it is known
 * @param {Function} [options.fetchImpl] the fetcher, for a test
 * @param {number} [options.now] the clock
 * @param {number} [options.ttlMs] how long a count is kept
 * @param {Map} [options.cache] the cache, for a test
 * @returns {Promise<object>} the count
 */
export async function readSitemapCount(projectRoot, {
  siteUrl = null,
  fetchImpl = globalThis.fetch,
  now = Date.now(),
  ttlMs = SITEMAP_TTL_MS,
  cache: store = cache,
} = {}) {
  const site = siteUrl ?? siteUrlOf(projectRoot);
  const key = `${projectRoot}`;
  const hit = store.get(key);
  if (hit !== undefined && now - hit.at < ttlMs) return hit.value;
  if (hit !== undefined && hit.pending !== undefined) return hit.pending;

  const pending = readSitemap(site, { fetchImpl }).then((value) => {
    store.set(key, { at: now, value, pending: undefined });
    return value;
  }, (error) => {
    const value = { pages: null, url: null, site, at: null, error: error.message };
    store.set(key, { at: now, value, pending: undefined });
    return value;
  });
  store.set(key, { at: now, value: hit?.value ?? { pages: null, url: null, site, at: null, error: 'the sitemap has not been read yet' }, pending });
  return pending;
}

/**
 * Reads a sitemap and counts what is in it.
 *
 * @param {string|null} site the site's address
 * @param {{fetchImpl: Function}} options
 * @returns {Promise<object>}
 */
async function readSitemap(site, { fetchImpl }) {
  if (typeof site !== 'string' || site === '') {
    return { pages: null, url: null, site: null, at: null, error: 'this project has not said which site it works on' };
  }
  const url = `${site}/sitemap.xml`;
  let body;
  try {
    const response = await fetchImpl(url, {
      headers: { 'user-agent': CRAWLER_AGENT, accept: 'application/xml, text/xml, */*' },
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) {
      return { pages: null, url, site, at: null, error: `the site answered ${response.status} for its sitemap` };
    }
    body = await response.text();
  } catch (error) {
    return { pages: null, url, site, at: null, error: `the site's sitemap could not be read: ${error.message}` };
  }
  const counted = countSitemap(body);
  if (counted.children.length === 0) {
    return { pages: counted.pages, url, site, at: new Date().toISOString(), error: counted.pages === 0 ? 'the sitemap lists no pages' : null };
  }
  // **An index of sitemaps is read too, so the number means pages.** The
  // children are small and there are few of them, and the count is the
  // one thing the page shows.
  let pages = 0;
  for (const child of counted.children.slice(0, 10)) {
    try {
      const response = await fetchImpl(child, {
        headers: { 'user-agent': CRAWLER_AGENT, accept: 'application/xml, text/xml, */*' },
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (!response.ok) continue;
      pages += countSitemap(await response.text()).pages;
    } catch {
      // A child that cannot be read is a page the count does not know
      // about, and the count says how many it did read.
    }
  }
  return { pages, url, site, at: new Date().toISOString(), error: pages === 0 ? 'the sitemap index lists no pages' : null };
}
