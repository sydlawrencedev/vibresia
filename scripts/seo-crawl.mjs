#!/usr/bin/env node
/**
 * The on-page integrity crawl: what a crawler actually receives.
 *
 * **A page that passes a visual check can be empty to a crawler.** The
 * weekly audit's check 1 already fetches the top pages without
 * JavaScript and flags the ones with no H1 or under 400 visible words.
 * This script is that crawl, widened, because the checks that catch a
 * structural problem are the ones a visual check cannot see:
 *
 * - **An H1 count, not an H1's text.** The old check joined every H1
 *   into one string, so a page with three H1s read as healthy. It is
 *   the count that matters: zero is a missing heading, more than one is
 *   a page with no agreed structure, and both are findings.
 * - **Duplicate titles and meta descriptions, grouped by value.** A
 *   page-by-page list of "these two titles match" is a list nobody
 *   works from. The cluster is the finding, with every URL in it.
 * - **Missing meta descriptions.** The absence of a thing is a finding
 *   too, and it is the one a length check can never produce.
 * - **Navigation a crawler cannot follow.** A primary link rendered as
 *   a JavaScript button is invisible to a crawler, and the pages behind
 *   it are undiscoverable.
 * - **Near-identical pages, and the redirect map that would fix them.**
 *   Redirects are template-level and hard to undo for a customer, so
 *   the map is a DRAFT in the report and never ships unattended.
 *
 * **The script reads the server's HTML and nothing else.** No browser,
 * no rendering, no credentials. It fetches with a crawler user agent
 * because the site answers 403 to a default one.
 *
 *   node scripts/seo-crawl.mjs --base https://example.com --urls /tmp/top-pages.txt
 *   node scripts/seo-crawl.mjs --base https://example.com --urls /tmp/sitemap-urls.txt --json
 *
 * **The parsing is pure and the fetching is not.** `parsePage` takes
 * HTML and returns a record, so the checks can be tested against a
 * fixture instead of a live site. The network is only touched by
 * `crawl`, and only when a list of URLs is given.
 */

import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { assertAllowedHost, sanitiseUntrusted, wrapUntrusted } from './untrusted-input.mjs';

export { wrapUntrusted };

/** The user agent a crawler sends. The site answers 403 to a default one. */
export const CRAWLER_UA = 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)';

/**
 * The fewest visible words a page may have.
 *
 * **The number is the routine's, not the script's.** It is here so the
 * crawl and the routine say the same thing, and a project that wants a
 * different floor can pass one.
 */
export const MIN_VISIBLE_WORDS = 400;

/**
 * How alike two pages have to be before they count as the same page
 * twice.
 *
 * **The body is compared as word shingles, not as a string.** Two pages
 * that share a template differ in a handful of words, and a string
 * comparison calls that "identical". A set of five-word shingles does
 * not: the shared template is in both sets, and the pages that differ
 * in their actual answer are not.
 */
export const NEAR_DUPLICATE_THRESHOLD = 0.9;

/** The words in a shingle. */
const SHINGLE_WORDS = 5;

/** Elements whose content is not text a reader sees. */
const SKIP_TAGS = new Set(['script', 'style', 'noscript', 'template', 'svg']);

/** Elements that are furniture around the page rather than the page. */
const CHROME_TAGS = new Set(['header', 'footer', 'nav', 'aside']);

/** Elements that carry the page's actual content. */
const CONTENT_TAGS = new Set(['main', 'article']);

/**
 * A real anchor: a link that points somewhere.
 *
 * **A `mailto:` link is a real anchor.** It is not a page a crawler can
 * discover, so it does not count towards the navigation a crawler can
 * follow, but it is not a JavaScript button either, and flagging it
 * would be a finding about a thing that is not broken.
 */
function isRealAnchorHref(href) {
  if (typeof href !== 'string') return false;
  const value = href.trim();
  if (value === '' || value.startsWith('#')) return false;
  return !/^javascript:/i.test(value);
}

/** A href a crawler can follow to another page. */
function isFollowableHref(href) {
  if (typeof href !== 'string') return false;
  const value = href.trim();
  if (value === '') return false;
  if (value.startsWith('#')) return false;
  if (/^(javascript|mailto|tel|sms|data):/i.test(value)) return false;
  return true;
}

/**
 * The attributes of one tag, as a map.
 *
 * **The value can hold a `>` and it must not end the tag.** A page
 * that inlines an SVG fallback puts escaped markup in a `data-`
 * attribute, and a scanner that splits on the first `>` reads the rest
 * of the attribute as text. The quoted-value branches come first for
 * that reason.
 */
function parseAttributes(raw) {
  const attrs = {};
  const pattern = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g;
  let match;
  while ((match = pattern.exec(raw)) !== null) {
    const name = match[1].toLowerCase();
    if (name in attrs) continue;
    attrs[name] = match[2] ?? match[3] ?? match[4] ?? '';
  }
  return attrs;
}

/**
 * Every tag in the HTML, in order.
 *
 * **The scanner respects quoted attribute values.** See `parseAttributes`
 * for why that matters.
 */
function* scanTags(html) {
  const length = html.length;
  let at = 0;
  while (at < length) {
    const lt = html.indexOf('<', at);
    if (lt === -1) return;
    const next = html[lt + 1];
    if (next === '!' || next === '?') {
      // **A comment is not text.** A page whose template leaves a
      // `<!-- The hero. -->` in the markup would otherwise have its
      // comments counted as words and compared as content.
      const isComment = html.startsWith('<!--', lt);
      const end = isComment
        ? html.indexOf('-->', lt + 4)
        : html.indexOf('>', lt);
      if (end === -1) {
        at = length;
        continue;
      }
      if (isComment) {
        yield { kind: 'comment', name: '#comment', start: lt, end: end + 3 };
        at = end + 3;
        continue;
      }
      at = end + 1;
      continue;
    }
    if (next === '/') {
      const end = html.indexOf('>', lt);
      if (end === -1) return;
      yield { kind: 'close', name: html.slice(lt + 2, end).trim().toLowerCase(), start: lt, end: end + 1 };
      at = end + 1;
      continue;
    }
    if (!/[a-zA-Z]/.test(next ?? '')) {
      at = lt + 1;
      continue;
    }
    let cursor = lt + 1;
    while (cursor < length && /[a-zA-Z0-9:_.-]/.test(html[cursor])) cursor += 1;
    const name = html.slice(lt + 1, cursor).toLowerCase();
    let quote = null;
    let end = cursor;
    for (; end < length; end += 1) {
      const character = html[end];
      if (quote !== null) {
        if (character === quote) quote = null;
        continue;
      }
      if (character === '"' || character === "'") {
        quote = character;
        continue;
      }
      if (character === '>') break;
    }
    const raw = html.slice(cursor, end);
    yield {
      kind: 'open',
      name,
      attrs: parseAttributes(raw),
      selfClosing: raw.trimEnd().endsWith('/'),
      start: lt,
      end: end + 1,
    };
    at = end + 1;
  }
}

/** The text and the tags, in order. */
function tokenize(html) {
  const tokens = [];
  let last = 0;
  for (const tag of scanTags(html)) {
    if (tag.start > last) tokens.push({ kind: 'text', text: html.slice(last, tag.start) });
    tokens.push(tag);
    last = tag.end;
  }
  if (last < html.length) tokens.push({ kind: 'text', text: html.slice(last) });
  return tokens;
}

/**
 * The entities a page's text carries.
 *
 * **A `&nbsp;` is a space, and a title that says `you&nbsp;can` is not
 * a different title from one that says `you can`.** Leaving the entity
 * in would make two pages' titles look different when a reader cannot
 * tell them apart.
 */
const NAMED_ENTITIES = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
  ndash: '-',
  mdash: '-',
  hellip: '...',
  rsquo: "'",
  lsquo: "'",
  ldquo: '"',
  rdquo: '"',
};

/** The text of a page, with its entities resolved. */
export function decodeEntities(text) {
  return String(text ?? '').replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (whole, name) => {
    const lower = name.toLowerCase();
    if (lower.startsWith('#x')) {
      const code = Number.parseInt(lower.slice(2), 16);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    if (lower.startsWith('#')) {
      const code = Number.parseInt(lower.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : whole;
    }
    const named = NAMED_ENTITIES[lower];
    return named === undefined ? whole : named;
  });
}

/** The text of a capture, tidied. */
function joined(buffer) {
  return decodeEntities(buffer.join(' ')).replace(/\s+/g, ' ').trim();
}

/**
 * One page, as a crawler receives it.
 *
 * **The record is the whole point of this script.** Every finding below
 * is a question about the record, and a check that has to re-read the
 * HTML to answer it is a check that gets a different answer next time.
 */
export function parsePage(html, url = '') {
  const tokens = tokenize(html);
  const stack = [];
  const captures = [];
  const anchors = [];
  const navStack = [];
  const navRegions = [];
  const h1s = [];
  const visible = [];
  const content = [];
  const chrome = [];
  const titleParts = [];
  let description = '';
  let canonical = '';
  let sawContent = false;
  let skipDepth = 0;
  let contentDepth = 0;
  let chromeDepth = 0;
  let inTitle = false;

  const isNavRegion = (name, attrs) => name === 'nav'
    || attrs.role === 'navigation'
    || attrs.role === 'menu';

  const closeFrame = (frame) => {
    if (frame.skip) skipDepth -= 1;
    if (frame.content) contentDepth -= 1;
    if (frame.chrome) chromeDepth -= 1;
    if (frame.title) inTitle = false;
    if (frame.nav) navStack.pop();
  };

  for (const token of tokens) {
    if (token.kind === 'comment') continue;

    if (token.kind === 'text') {
      if (skipDepth > 0) continue;
      const text = token.text.replace(/\s+/g, ' ');
      if (text.trim() === '') continue;
      if (inTitle) {
        titleParts.push(text);
        continue;
      }
      visible.push(text);
      if (contentDepth > 0) content.push(text);
      else if (chromeDepth === 0) chrome.push(text);
      for (const capture of captures) capture.buffer.push(text);
      continue;
    }

    if (token.kind === 'close') {
      // **The stack is unwound to the matching tag.** A page with an
      // unclosed <div> would otherwise leave the counters wrong for the
      // rest of the document, and every finding after it would be wrong
      // in a way nobody could see.
      for (let index = stack.length - 1; index >= 0; index -= 1) {
        if (stack[index].name !== token.name) continue;
        while (stack.length > index) closeFrame(stack.pop());
        break;
      }
      for (let index = captures.length - 1; index >= 0; index -= 1) {
        if (captures[index].tag !== token.name) continue;
        const [capture] = captures.splice(index, 1);
        capture.text = joined(capture.buffer);
        if (capture.kind === 'h1') h1s.push(capture.text);
        if (capture.kind === 'anchor') capture.anchor.text = capture.text;
        if (capture.kind === 'navitem') {
          capture.region.jsOnly.push({
            tag: capture.tag,
            label: capture.text,
            reason: capture.reason,
          });
        }
        break;
      }
      continue;
    }

    const { name, attrs } = token;
    const frame = {
      name,
      attrs,
      skip: false,
      content: false,
      chrome: false,
      nav: false,
      title: false,
    };

    if (SKIP_TAGS.has(name)) {
      frame.skip = true;
      skipDepth += 1;
      if (!token.selfClosing) stack.push(frame);
      continue;
    }
    if (name === 'title') {
      frame.title = true;
      inTitle = true;
      if (!token.selfClosing) stack.push(frame);
      continue;
    }
    if (name === 'meta') {
      const key = (attrs.name ?? attrs.property ?? '').toLowerCase();
      if (key === 'description' && description === '') description = (attrs.content ?? '').trim();
      continue;
    }
    if (name === 'link') {
      const rel = (attrs.rel ?? '').toLowerCase();
      if (rel === 'canonical' && canonical === '') canonical = (attrs.href ?? '').trim();
      continue;
    }
    if (CONTENT_TAGS.has(name)) {
      frame.content = true;
      contentDepth += 1;
      sawContent = true;
    }
    if (CHROME_TAGS.has(name)) {
      frame.chrome = true;
      chromeDepth += 1;
    }
    if (isNavRegion(name, attrs)) {
      frame.nav = true;
      navStack.push({ crawlable: 0, jsOnly: [] });
      navRegions.push(navStack[navStack.length - 1]);
    }
    if (!token.selfClosing) stack.push(frame);

    const region = navStack.length > 0 ? navStack[navStack.length - 1] : null;

    if (name === 'h1') {
      captures.push({ kind: 'h1', tag: name, buffer: [] });
      continue;
    }
    if (name === 'a') {
      const href = attrs.href ?? '';
      const followable = isFollowableHref(href);
      const anchor = { href, resolved: resolveHref(href, url), text: '', followable, nav: region !== null };
      anchors.push(anchor);
      if (region && followable) region.crawlable += 1;
      captures.push({ kind: 'anchor', tag: name, buffer: [], anchor });
      if (region && !isRealAnchorHref(href)) {
        captures.push({
          kind: 'navitem',
          tag: name,
          buffer: [],
          region,
          reason: href.trim() === '' ? 'an anchor with no href' : `an anchor whose href is "${href.trim()}"`,
        });
      }
      continue;
    }
    if (region && (name === 'button' || 'onclick' in attrs || attrs.role === 'button')) {
      captures.push({
        kind: 'navitem',
        tag: name,
        buffer: [],
        region,
        reason: name === 'button' ? 'a button' : 'an element with a click handler',
      });
    }
  }

  const visibleText = joined(visible);
  const bodyText = sawContent ? joined(content) : joined(chrome);

  return {
    url,
    path: pathOf(url),
    title: joined(titleParts),
    description,
    canonical,
    h1s,
    h1Count: h1s.length,
    words: visibleText ? visibleText.split(/\s+/).length : 0,
    bodyText,
    anchors,
    navRegions: navRegions.map((region) => ({ crawlable: region.crawlable, jsOnly: region.jsOnly })),
    ok: true,
  };
}

/** A href as an absolute URL, so two pages' links can be compared. */
function resolveHref(href, base) {
  if (typeof href !== 'string' || href.trim() === '') return '';
  try {
    return new URL(href, base || 'https://example.invalid').toString();
  } catch {
    return href;
  }
}

/** The path of a URL, for the report. */
function pathOf(url) {
  if (typeof url !== 'string' || url === '') return '/';
  try {
    const parsed = new URL(url);
    return `${parsed.pathname}${parsed.search}` || '/';
  } catch {
    return url.startsWith('/') ? url : `/${url}`;
  }
}

/**
 * The pages whose H1 structure is wrong.
 *
 * **Zero and more than one are the same finding.** A page needs one H1
 * that says what the page is. Zero is a missing heading and two is a
 * page with two answers to that question, and in both cases a reader
 * and a crawler cannot tell what the page is for.
 *
 * @param {object[]} pages the parsed pages
 * @returns {object[]} one finding per page, each with its H1 texts
 */
export function findH1Findings(pages) {
  const findings = [];
  for (const page of pages) {
    if (page.h1Count === 1) continue;
    findings.push({
      url: page.url,
      path: page.path,
      count: page.h1Count,
      h1s: page.h1s,
      issue: page.h1Count === 0 ? 'no H1' : 'more than one H1',
    });
  }
  return findings;
}

/**
 * The values more than one page shares.
 *
 * **The group is the finding.** A page-by-page list of pairs is a list
 * nobody works from: what the reader needs is "these nine URLs all say
 * the same thing", and the URLs are the evidence.
 *
 * **An empty value is never a duplicate.** Several pages with no
 * description is a missing-description finding, and calling it a
 * duplicate cluster hides that.
 *
 * @param {object[]} pages the parsed pages
 * @param {(page: object) => string} pick the value to group by
 * @returns {object[]} one cluster per shared value, each with its URLs
 */
export function groupByValue(pages, pick) {
  const groups = new Map();
  for (const page of pages) {
    const value = pick(page);
    if (typeof value !== 'string') continue;
    const tidy = value.replace(/\s+/g, ' ').trim();
    if (tidy === '') continue;
    const key = tidy.toLowerCase();
    if (!groups.has(key)) groups.set(key, { value: tidy, pages: [] });
    groups.get(key).pages.push(page);
  }
  return [...groups.values()].filter((group) => group.pages.length > 1);
}

/**
 * The pages whose title or description is shared with another page.
 *
 * **One URL per intent.** A shared title means two pages are asking for
 * the same slot on the results page, and one of them is going to lose
 * it. The fix is to give each page its own title, or to consolidate
 * them, and the cluster says which of the two is needed.
 *
 * @param {object[]} pages the parsed pages
 * @returns {{titles: object[], descriptions: object[]}} the clusters
 */
export function findDuplicateMetadata(pages) {
  return {
    titles: groupByValue(pages, (page) => page.title),
    descriptions: groupByValue(pages, (page) => page.description),
  };
}

/**
 * The pages with too few visible words.
 *
 * **A page under the floor is a shell.** The old check read the word
 * count and the H1 together, and a page with an H1 and 200 words passes
 * a crawler check that only looks for the heading. The floor is the
 * one the routine already uses.
 *
 * @param {object[]} pages the parsed pages
 * @param {number} floor the fewest visible words a page may have
 * @returns {object[]} one finding per page
 */
export function findThinPages(pages, floor = MIN_VISIBLE_WORDS) {
  return pages
    .filter((page) => page.words < floor)
    .map((page) => ({ url: page.url, path: page.path, words: page.words }));
}

/**
 * The pages with no title at all.
 *
 * **The old check had this flag and it keeps it.** A page with no title
 * gets the site's name in the results page instead of its own, and a
 * crawl that widens the checks must not lose one of them.
 *
 * @param {object[]} pages the parsed pages
 * @returns {object[]} one finding per page
 */
export function findMissingTitles(pages) {
  return pages
    .filter((page) => (page.title ?? '').trim() === '')
    .map((page) => ({ url: page.url, path: page.path }));
}

/**
 * The pages with no meta description at all.
 *
 * **The absence is the finding.** The length guard checks a description
 * that is there, so a page with none passes it every time.
 *
 * @param {object[]} pages the parsed pages
 * @returns {object[]} one finding per page
 */
export function findMissingDescriptions(pages) {
  return pages
    .filter((page) => (page.description ?? '').trim() === '')
    .map((page) => ({ url: page.url, path: page.path }));
}

/**
 * The navigation a crawler cannot follow.
 *
 * **A navigation item that is a button is invisible to a crawler.** The
 * crawler sees no link, follows nothing, and never finds the page
 * behind it.
 *
 * **A menu toggle button is not a finding on its own.** Plenty of sites
 * have a button that opens a drawer, and the drawer holds real
 * anchors. The finding is a navigation region that has JavaScript
 * controls and no anchor a crawler can follow, or a link in the
 * navigation that is not an anchor with a real destination at all.
 *
 * @param {object[]} pages the parsed pages
 * @returns {object[]} one finding per page, with the evidence
 */
export function findUncrawlableNav(pages) {
  const findings = [];
  for (const page of pages) {
    const reasons = [];
    const items = [];
    for (const region of page.navRegions ?? []) {
      if (region.jsOnly.length > 0 && region.crawlable === 0) {
        reasons.push('the navigation has no link a crawler can follow');
        items.push(...region.jsOnly);
      } else {
        const broken = region.jsOnly.filter((item) => item.tag === 'a');
        if (broken.length > 0) {
          reasons.push('a navigation link is not an anchor with a real destination');
          items.push(...broken);
        }
      }
    }
    if (reasons.length === 0) continue;
    findings.push({
      url: page.url,
      path: page.path,
      reasons: [...new Set(reasons)],
      items,
    });
  }
  return findings;
}

/** The words of a body of text, normalised. */
function normaliseWords(text) {
  return String(text ?? '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]+/g, ' ')
    .split(/\s+/)
    .filter((word) => word !== '');
}

/** The set of word shingles in a body of text. */
export function shingles(text) {
  const words = normaliseWords(text);
  const set = new Set();
  if (words.length < SHINGLE_WORDS) {
    if (words.length > 0) set.add(words.join(' '));
    return set;
  }
  for (let index = 0; index + SHINGLE_WORDS <= words.length; index += 1) {
    set.add(words.slice(index, index + SHINGLE_WORDS).join(' '));
  }
  return set;
}

/** How alike two sets are, from 0 to 1. */
export function similarity(left, right) {
  if (left.size === 0 || right.size === 0) return 0;
  let shared = 0;
  const [small, large] = left.size <= right.size ? [left, right] : [right, left];
  for (const item of small) if (large.has(item)) shared += 1;
  return shared / (left.size + right.size - shared);
}

/**
 * The pages that are the same page twice.
 *
 * **Two pages with the same title and the same body are one page.**
 * Google picks one of them, and the other one is a page that costs
 * crawl budget and earns nothing. The pair is what the redirect map is
 * built from.
 *
 * **The body is compared on its content, not on the whole page.** A
 * shared header and footer make every page on a site look alike, so the
 * furniture is left out before the comparison.
 *
 * @param {object[]} pages the parsed pages
 * @param {number} threshold how alike two bodies have to be
 * @returns {object[]} one group per set of alike pages
 */
export function findDuplicatePages(pages, threshold = NEAR_DUPLICATE_THRESHOLD) {
  const bodies = new Map();
  for (const page of pages) bodies.set(page.url, shingles(page.bodyText));

  const groups = [];
  for (let left = 0; left < pages.length; left += 1) {
    for (let right = left + 1; right < pages.length; right += 1) {
      const a = pages[left];
      const b = pages[right];
      const score = similarity(bodies.get(a.url), bodies.get(b.url));
      if (score < threshold) continue;
      const group = groups.find((candidate) => candidate.pages.includes(a) || candidate.pages.includes(b));
      if (group) {
        group.pages.push(b);
        group.score = Math.max(group.score, score);
      } else {
        groups.push({ pages: [a, b], score });
      }
    }
  }
  return groups;
}

/**
 * The canonical URL of a group, and the redirects that would follow.
 *
 * **The canonical is the URL other pages already link to.** A redirect
 * map that points at a page nothing links to is a guess, and a guess
 * about which of two pages a site should keep is a decision a person
 * has to make. The draft shows the evidence and stops.
 *
 * @param {object[]} pages every crawled page, for the inbound link count
 * @param {object[]} groups the alike-page groups
 * @returns {object[]} one draft per group
 */
export function buildRedirectDraft(pages, groups) {
  const inbound = new Map();
  for (const page of pages) {
    for (const anchor of page.anchors ?? []) {
      if (!anchor.followable) continue;
      const target = anchor.resolved || anchor.href;
      if (!inbound.has(target)) inbound.set(target, new Set());
      inbound.get(target).add(page.url);
    }
  }
  return groups.map((group) => {
    const scored = group.pages.map((page) => ({
      page,
      links: inbound.get(page.url)?.size ?? inbound.get(page.path)?.size ?? 0,
    }));
    scored.sort((a, b) => b.links - a.links || a.page.path.length - b.page.path.length);
    const keep = scored[0].page;
    const redirects = scored.slice(1).map((entry) => ({
      from: entry.page.path,
      to: keep.path,
      fromUrl: entry.page.url,
    }));
    return {
      keep: keep.path,
      keepUrl: keep.url,
      score: Number(group.score.toFixed(3)),
      titles: [...new Set(group.pages.map((page) => page.title))],
      redirects,
    };
  });
}

/**
 * Fetches a page the way a crawler receives it.
 *
 * **The user agent is the whole trick.** The site answers 403 to a
 * default one, and a crawl that reads a 403 as an empty page reports
 * every URL on the site as broken.
 */
export async function fetchPage(url, timeoutMs = 30000, { allowHosts = null } = {}) {
  if (allowHosts) assertAllowedHost(url, allowHosts);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      headers: {
        'User-Agent': CRAWLER_UA,
        Accept: 'text/html,application/xhtml+xml',
      },
      signal: controller.signal,
      redirect: 'follow',
    });
    const html = await response.text();
    return { status: response.status, html };
  } finally {
    clearTimeout(timer);
  }
}

/** The URLs to crawl, from a file of one URL or path per line. */
export function readUrlList(file, base) {
  const lines = readFileSync(file, 'utf8').split('\n');
  const out = [];
  for (const line of lines) {
    const value = line.trim();
    if (value === '' || value.startsWith('#')) continue;
    out.push(/^https?:\/\//i.test(value) ? value : new URL(value, base).toString());
  }
  return out;
}

/**
 * Crawls the URLs and returns the findings.
 *
 * @param {string[]} urls the pages to fetch
 * @param {number} concurrency how many fetches at once
 * @returns {Promise<object>} the pages, the findings and the errors
 */
export async function crawl(urls, concurrency = 8, { allowHosts = null } = {}) {
  const pages = [];
  const errors = [];
  let at = 0;
  async function worker() {
    while (at < urls.length) {
      const index = at;
      at += 1;
      const url = urls[index];
      try {
        const { status, html } = await fetchPage(url, 30000, { allowHosts });
        if (status !== 200) {
          errors.push({ url, status });
          continue;
        }
        pages.push(parsePage(html, url));
      } catch (error) {
        errors.push({ url, status: 0, error: String(error?.message ?? error) });
      }
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, urls.length) }, worker));
  return { pages, errors };
}

/** The findings, from the crawled pages. */
export function findingsFrom(pages, threshold = NEAR_DUPLICATE_THRESHOLD) {
  const duplicates = findDuplicateMetadata(pages);
  const duplicatePages = findDuplicatePages(pages, threshold);
  return {
    pages,
    h1: findH1Findings(pages),
    missingTitles: findMissingTitles(pages),
    duplicateTitles: duplicates.titles,
    duplicateDescriptions: duplicates.descriptions,
    missingDescriptions: findMissingDescriptions(pages),
    thin: findThinPages(pages),
    uncrawlableNav: findUncrawlableNav(pages),
    duplicatePages,
    redirectDraft: buildRedirectDraft(pages, duplicatePages),
  };
}

/**
 * The report, as text.
 *
 * **Every finding carries its URLs.** A finding nobody can act on is a
 * note, and this report is the thing a person works from.
 */
export function renderReport(result, options = {}) {
  const {
    h1, thin, missingTitles, duplicateTitles, duplicateDescriptions,
    missingDescriptions, uncrawlableNav, redirectDraft, pages,
  } = result;
  const lines = [];
  const count = (list) => `${list.length}`;

  lines.push(`Crawled ${pages.length} page(s).`);
  lines.push('');

  lines.push(`=== H1 COUNT (${count(h1)}) ===`);
  if (h1.length === 0) lines.push('  every page has exactly one H1');
  for (const item of h1) {
    lines.push(`  ${item.issue}: ${sanitiseUntrusted(item.path)}  h1=${item.h1s.length} ${wrapUntrusted('crawled-h1', JSON.stringify(item.h1s).slice(0, 160))}`);
  }
  lines.push('');

  lines.push(`=== THIN PAGES (${count(thin ?? [])} under ${MIN_VISIBLE_WORDS} visible words) ===`);
  if (!thin || thin.length === 0) lines.push('  every page has enough visible words');
  for (const item of thin ?? []) lines.push(`  ${sanitiseUntrusted(item.path)}  words=${item.words}`);
  lines.push('');

  lines.push(`=== MISSING TITLES (${count(missingTitles ?? [])}) ===`);
  if (!missingTitles || missingTitles.length === 0) lines.push('  every page has a title');
  for (const item of missingTitles ?? []) lines.push(`  ${sanitiseUntrusted(item.path)}`);
  lines.push('');

  lines.push(`=== DUPLICATE TITLES (${count(duplicateTitles)} cluster(s)) ===`);
  if (duplicateTitles.length === 0) lines.push('  no title is shared by two pages');
  for (const group of duplicateTitles) {
    lines.push(`  ${wrapUntrusted('crawled-title', group.value)}`);
    for (const page of group.pages) lines.push(`      ${sanitiseUntrusted(page.path)}`);
  }
  lines.push('');

  lines.push(`=== DUPLICATE META DESCRIPTIONS (${count(duplicateDescriptions)} cluster(s)) ===`);
  if (duplicateDescriptions.length === 0) lines.push('  no description is shared by two pages');
  for (const group of duplicateDescriptions) {
    lines.push(`  ${wrapUntrusted('crawled-description', group.value.slice(0, 160))}`);
    for (const page of group.pages) lines.push(`      ${sanitiseUntrusted(page.path)}`);
  }
  lines.push('');

  lines.push(`=== MISSING META DESCRIPTIONS (${count(missingDescriptions)}) ===`);
  if (missingDescriptions.length === 0) lines.push('  every page has a meta description');
  for (const item of missingDescriptions) lines.push(`  ${sanitiseUntrusted(item.path)}`);
  lines.push('');

  lines.push(`=== NAVIGATION A CRAWLER CANNOT FOLLOW (${count(uncrawlableNav)}) ===`);
  if (uncrawlableNav.length === 0) lines.push('  every navigation link is a real anchor with a destination');
  for (const item of uncrawlableNav) {
    lines.push(`  ${sanitiseUntrusted(item.path)}: ${item.reasons.join('; ')}`);
    for (const entry of item.items) lines.push(`      <${entry.tag}> ${wrapUntrusted('crawled-nav-label', entry.label)} (${entry.reason})`);
  }
  lines.push('');

  const draft = redirectDraft ?? buildRedirectDraft(pages, result.duplicatePages ?? []);
  lines.push('=== DUPLICATE PAGES: REDIRECT MAP (DRAFT) ===');
  lines.push('  DRAFT. A person approves these. No redirect ships without review.');
  if (draft.length === 0) lines.push('  no two pages are alike enough to consolidate');
  for (const group of draft) {
    lines.push(`  keep ${group.keep} (score ${group.score})`);
    for (const redirect of group.redirects) {
      lines.push(`      301 ${redirect.from} -> ${redirect.to}`);
    }
  }
  lines.push('');

  if (options.json) lines.push(JSON.stringify(result, null, 2));
  return `${lines.join('\n')}\n`;
}

/** The command line, parsed. */
function parseArgs(argv) {
  const options = {
    urls: null,
    base: '',
    out: null,
    top: 0,
    threshold: NEAR_DUPLICATE_THRESHOLD,
    json: false,
  };
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--urls') options.urls = argv[++index];
    else if (arg === '--base') options.base = argv[++index];
    else if (arg === '--out') options.out = argv[++index];
    else if (arg === '--top') options.top = Number(argv[++index]) || 0;
    else if (arg === '--threshold') options.threshold = Number(argv[++index]) || NEAR_DUPLICATE_THRESHOLD;
    else if (arg === '--json') options.json = true;
  }
  return options;
}

/** The command. */
export async function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);
  if (!options.urls) {
    process.stderr.write('usage: node scripts/seo-crawl.mjs --base <site-url> --urls <file> [--top N] [--threshold N] [--out <file>] [--json]\n');
    return 1;
  }
  const urls = readUrlList(options.urls, options.base);
  const chosen = options.top > 0 ? urls.slice(0, options.top) : urls;
  const { pages, errors } = await crawl(chosen);
  const result = findingsFrom(pages, options.threshold);
  result.errors = errors;
  result.crawled = chosen.length;
  result.threshold = options.threshold;
  if (options.out) writeFileSync(options.out, `${JSON.stringify(result, null, 2)}\n`);
  process.stdout.write(renderReport(result));
  if (options.json) process.stdout.write(`${JSON.stringify(result, null, 2)}\n`);
  return 0;
}

/** The file is run, not imported. */
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main();
}
