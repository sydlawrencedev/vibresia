/**
 * How many issues and pull requests are open on a project's GitHub
 * repository (#431).
 *
 * **Asked through the person's own `gh`.** The kit holds no GitHub
 * credential and wants none. `gh` is already signed in on a machine that
 * uses GitHub, it reads private repositories, and its token never leaves
 * it. A machine without `gh`, or a project without a GitHub remote, has
 * no counts, and the page says so rather than showing a zero.
 *
 * **Two numbers, and nothing else.** The query names two counts. No
 * title, no author, no body and no comment is fetched, and nothing is
 * written.
 *
 * **The page asks every thirty seconds; GitHub is asked every five
 * minutes.** The last answer is kept and served at once, and a refresh
 * runs in the background, so a slow GitHub never holds up the page.
 */

import { execFile, execFileSync } from 'node:child_process';
import { promisify } from 'node:util';

const run = promisify(execFile);

/** How long an answer is served before GitHub is asked again. */
export const REFRESH_MS = 5 * 60 * 1000;

/** How long one call may take before it is given up on. */
const TIMEOUT_MS = 10000;

const QUERY = 'query($owner:String!,$name:String!){repository(owner:$owner,name:$name)'
  + '{issues(states:OPEN){totalCount} pullRequests(states:OPEN){totalCount}}}';

/** Each project's remote, worked out once. */
const slugs = new Map();

/** Each project's last answer, and when it came. */
const answers = new Map();

/**
 * The owner and name a remote URL names, or null when it names no GitHub
 * repository.
 *
 * @param {unknown} url the remote URL
 * @returns {{owner: string, name: string}|null} the repository
 */
export function parseRemote(url) {
  if (typeof url !== 'string') return null;
  const match = /^(?:https?:\/\/|ssh:\/\/)?(?:[^@/\s]+@)?github\.com[:/]([^/\s]+)\/([^/\s]+?)(?:\.git)?\/?$/i.exec(url.trim());
  if (match === null) return null;
  const [, owner, name] = match;
  if (!/^[A-Za-z0-9._-]+$/.test(owner) || !/^[A-Za-z0-9._-]+$/.test(name)) return null;
  return { owner, name };
}

/**
 * The GitHub repository a project's `origin` remote points at, or null.
 *
 * @param {string} projectRoot the project
 * @returns {{owner: string, name: string}|null} the repository
 */
export function repoSlug(projectRoot) {
  if (slugs.has(projectRoot)) return slugs.get(projectRoot);
  let slug = null;
  try {
    slug = parseRemote(execFileSync('git', ['-C', projectRoot, 'remote', 'get-url', 'origin'], {
      encoding: 'utf8',
      timeout: 3000,
      stdio: ['ignore', 'pipe', 'ignore'],
    }));
  } catch {
    // No git, no repository, or no `origin`: no GitHub repository.
  }
  slugs.set(projectRoot, slug);
  return slug;
}

/**
 * Asks GitHub for the two counts.
 *
 * @param {{owner: string, name: string}} slug the repository
 * @param {{exec?: Function}} [options] the runner, for a test
 * @returns {Promise<{open_issues: number, open_pull_requests: number}|null>} the counts, or null
 */
export async function fetchCounts(slug, { exec = run } = {}) {
  try {
    const { stdout } = await exec('gh', [
      'api', 'graphql', '-f', `query=${QUERY}`, '-f', `owner=${slug.owner}`, '-f', `name=${slug.name}`,
    ], {
      timeout: TIMEOUT_MS,
      env: { ...process.env, GH_PROMPT_DISABLED: '1', NO_COLOR: '1' },
    });
    const repo = JSON.parse(stdout)?.data?.repository;
    if (repo === null || typeof repo !== 'object') return null;
    const issues = repo.issues?.totalCount;
    const pulls = repo.pullRequests?.totalCount;
    if (!Number.isInteger(issues) || !Number.isInteger(pulls)) return null;
    return { open_issues: issues, open_pull_requests: pulls };
  } catch {
    // `gh` is not installed, is not signed in, or GitHub said no.
    return null;
  }
}

/**
 * What the page is told about a project's repository: whether it has a
 * GitHub remote, and the last counts that came back for it.
 *
 * **It never waits for GitHub.** A first call starts the fetch and answers
 * that there is nothing yet; a later call, inside five minutes, answers
 * with what came back.
 *
 * @param {string} projectRoot the project
 * @param {{now?: number, fetch?: Function, cache?: Map, slug?: object|null}} [options] for a test
 * @returns {{remote: boolean, open_issues: number|null, open_pull_requests: number|null, checked_at: string|null}} the counts
 */
export function readRepoCounts(projectRoot, {
  now = Date.now(),
  fetch = fetchCounts,
  cache = answers,
  slug = repoSlug(projectRoot),
} = {}) {
  if (slug === null) return { remote: false, open_issues: null, open_pull_requests: null, checked_at: null };
  let entry = cache.get(projectRoot);
  if ((entry === undefined || now - entry.checkedAt >= REFRESH_MS) && entry?.pending !== true) {
    cache.set(projectRoot, { value: entry?.value ?? null, checkedAt: entry?.checkedAt ?? 0, pending: true });
    Promise.resolve(fetch(slug)).then(
      (value) => cache.set(projectRoot, { value: value ?? null, checkedAt: Date.now(), pending: false }),
      () => cache.set(projectRoot, { value: null, checkedAt: Date.now(), pending: false }),
    );
    entry = cache.get(projectRoot);
  }
  return {
    remote: true,
    open_issues: entry?.value?.open_issues ?? null,
    open_pull_requests: entry?.value?.open_pull_requests ?? null,
    // **The time is of an answer.** A call that failed, or is still out,
    // has no time to show.
    checked_at: entry !== undefined && entry.value !== null ? new Date(entry.checkedAt).toISOString() : null,
  };
}
