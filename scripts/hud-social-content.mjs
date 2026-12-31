/** Bounded, project-local social artifacts. Documents describe drafts, never publication telemetry. */
import { lstatSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { join, resolve, relative, sep } from 'node:path';
import { parseFrontmatter } from './frontmatter.mjs';
import { readState } from './state-file.mjs';

export function socialContent(root, { now = new Date() } = {}) {
  const base = realpathSync(root);
  function safe(path) {
    const file = resolve(base, path);
    const rel = relative(base, file);
    if (!rel || rel.startsWith(`..${sep}`) || rel === '..' || resolve(path) === path) throw new Error('Outside project');
    let current = base;
    for (const part of rel.split(sep)) {
      current = resolve(current, part);
      if (lstatSync(current).isSymbolicLink()) throw new Error('Symlink');
    }
    return file;
  }
  function read(path) {
    try {
      const file = safe(path);
      if (!lstatSync(file).isFile() || lstatSync(file).size > 256000) return null;
      return readFileSync(file, 'utf8');
    } catch { return null; }
  }
  function latest(dir) {
    try { return readdirSync(safe(dir)).filter(n => /^\d{4}-\d{2}-\d{2}\.md$/.test(n)).sort().at(-1); } catch { return null; }
  }
  function source(path, text) {
    const named = /\d{4}-\d{2}-\d{2}/.exec(path)?.[0];
    const prose = /(?:Week of |November |December )?\b(\d{1,2} (?:January|February|March|April|May|June|July|August|September|October|November|December) \d{4})/.exec(text)?.[1];
    const parsed = prose ? Date.parse(prose + ' UTC') : NaN;
    const date = named ?? (Number.isNaN(parsed) ? null : new Date(parsed).toISOString().slice(0, 10));
    return { path, date, stale: date ? now - new Date(date) > 14 * 86400000 : null, text: text.slice(0, 14000) };
  }
  let answers = {};
  try {
    // **The whole answer set, not only the ones the state file reads
    // back.** The paths a project keeps its drafts in are answers, and a
    // project that keeps them somewhere else than the kit's default says
    // so in its answers.
    const raw = parseFrontmatter(readFileSync(join(root, '.luros.md'), 'utf8')).data?.answers;
    answers = { ...(raw && typeof raw === 'object' ? raw : {}), ...(readState(root)?.answers ?? {}) };
  } catch { /* defaults */ }
  const answer = (key, fallback) => typeof answers[key] === 'string' && answers[key].trim() ? answers[key] : fallback;
  const socialDir = answer('social_dir', 'content/social');
  const voiceDir = answer('voice_dir', 'docs/founder-voice');
  const communityDir = answer('community_dir', 'docs/community');
  const calendarPath = `${socialDir}/calendar.md`;
  const calendarText = read(calendarPath);
  const posts = [];
  if (calendarText) {
    for (const line of calendarText.split('\n')) {
      const cells = line.split('|').slice(1, -1).map(s => s.trim().replace(/`/g, ''));
      if (cells.length !== 8 || !/^(LinkedIn|X|Instagram|TikTok|YouTube)$/i.test(cells[1])) continue;
      const [day, channel, title, , , path, ask, status] = cells;
      const text = read(path);
      posts.push({ title, channel, day, status, ask, source: text === null ? null : source(path, text), origin: 'calendar' });
    }
  }
  const founderName = latest(voiceDir);
  const founderPath = founderName ? `${voiceDir}/${founderName}` : null;
  const founder = founderPath ? read(founderPath) : null;
  const reports = [];
  if (founder) {
    for (const section of founder.split(/^## /m).slice(1)) {
      const heading = section.split('\n')[0];
      if (!/^(Post \d+.*LinkedIn|X \d+)/i.test(heading)) continue;
      const body = section.slice(heading.length).trim();
      const day = /(?:\*\*Day:\*\*\s*|Publish on\s+)([^.\n]+)/.exec(body)?.[1] ?? 'Date not recorded';
      posts.unshift({ title: heading, channel: /^X /.test(heading) ? 'X' : 'LinkedIn', day, status: 'Draft · publication not verified', ask: null, source: source(founderPath, body), origin: 'founder' });
    }
    const decisions = founder.split(/^## What needs a person\s*$/m)[1];
    reports.push({ title: 'Latest founder review · decisions needed', ...source(founderPath, decisions || founder.split(/^## /m)[1] || founder) });
  }
  for (const [title, path] of [
    ['Video pipeline', `${answer('video_dir', 'content/video')}/pipeline.md`],
    ['Community review', `${communityDir}/review.md`],
  ]) {
    const text = read(path);
    if (text) reports.push({ title, ...source(path, text) });
  }
  // **Each post says when it is due, and carries the words to paste.** The
  // page sorts the schedule by date, flags what is overdue, and copies the
  // post itself rather than the whole draft file around it.
  for (const post of posts) {
    post.date = postDate(post.day, now);
    post.when = postWhen(post, now);
    const body = post.source?.text ?? null;
    post.copy = body === null ? null : postCopy(body, post.channel);
    post.checks = body === null ? [] : postChecks(body);
    post.compose = composeLink(post.channel, post.copy);
  }
  const order = { soon: 0, later: 1, overdue: 2, undated: 3, published: 4 };
  posts.sort((a, b) => (order[a.when] - order[b.when])
    || (a.when === 'overdue' ? String(b.date).localeCompare(String(a.date)) : String(a.date).localeCompare(String(b.date))));
  return { posts: posts.slice(0, 60), reports, calendar: calendarText ? source(calendarPath, calendarText) : null,
    unavailable: posts.length ? null : 'No social drafts or calendar entries have been recorded yet.' };
}

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const WEEKDAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/** How many days ahead counts as due soon. */
const SOON_DAYS = 7;

/**
 * The date a calendar or draft names, as YYYY-MM-DD, or null.
 *
 * **A calendar day often has no year.** "Mon 4 Jan" is the year whose 4
 * January is a Monday and that is closest to today, so a calendar that
 * crosses New Year reads the right way round.
 */
export function postDate(day, now = new Date()) {
  const text = String(day ?? '');
  const match = /\b(\d{1,2})(?:st|nd|rd|th)?\s+(?:or\s+\w+\s+\d{1,2}\s+)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\b(?:\s+(20\d\d))?/i.exec(text);
  if (!match) return null;
  const dayOfMonth = Number(match[1]);
  const month = MONTHS.indexOf(match[2].toLowerCase());
  const iso = (year) => new Date(Date.UTC(year, month, dayOfMonth)).toISOString().slice(0, 10);
  if (match[3]) return iso(Number(match[3]));
  const weekday = /\b(sun|mon|tue|wed|thu|fri|sat)[a-z]*\b/i.exec(text)?.[1]?.toLowerCase() ?? null;
  const year = now.getUTCFullYear();
  const candidates = [year - 1, year, year + 1]
    .map((y) => ({ y, at: Date.UTC(y, month, dayOfMonth) }))
    .filter(({ at }) => weekday === null || new Date(at).getUTCDay() === WEEKDAYS.indexOf(weekday));
  const pool = candidates.length ? candidates : [year - 1, year, year + 1].map((y) => ({ y, at: Date.UTC(y, month, dayOfMonth) }));
  pool.sort((a, b) => Math.abs(a.at - now.getTime()) - Math.abs(b.at - now.getTime()));
  return iso(pool[0].y);
}

/** Whether a post is overdue, due soon, later, undated or already out. */
export function postWhen(post, now = new Date()) {
  if (/^(?:published|posted|live)\b/i.test(String(post.status ?? '').trim())) return 'published';
  if (!post.date) return 'undated';
  const today = Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate());
  const at = Date.parse(`${post.date}T00:00:00Z`);
  if (at < today) return 'overdue';
  return at < today + SOON_DAYS * 86400000 ? 'soon' : 'later';
}

/** Hard-wrapped paragraphs joined back into one line each. */
function unwrap(text) {
  return text.split(/\n\s*\n/).map((paragraph) => paragraph.split('\n').map((line) => line.trim()).join(' ').trim()).filter(Boolean).join('\n\n');
}

/**
 * The words to paste, without the notes around them.
 *
 * **The drafts have one shape.** An X post is the first fenced block. A
 * LinkedIn post is what sits between the first two rules. A file that holds
 * several posts has no single post to copy, so it has none.
 */
export function postCopy(text, channel) {
  let body = String(text ?? '');
  if (body.startsWith('---\n')) body = body.replace(/^---\n[\s\S]*?\n---\n/, '');
  if ((body.match(/^## (?:Post \d+|X \d+)/gm) || []).length > 1) return null;
  const fenced = /```[a-z]*\n([\s\S]*?)\n```/.exec(body)?.[1] ?? null;
  const parts = body.split(/^---\s*$/m);
  const ruled = parts.length >= 3 ? parts[1].trim() : null;
  const pick = /^x$/i.test(String(channel)) ? (fenced ?? ruled) : (ruled ?? fenced);
  if (!pick) return null;
  return unwrap(pick).slice(0, 3500);
}

/**
 * Where the channel's own composer opens, with the post in it when the
 * channel takes text in its address. X takes up to 280 characters; LinkedIn
 * takes the text whole. A channel with neither has no link.
 */
export function composeLink(channel, copy) {
  const text = typeof copy === 'string' ? copy : '';
  if (/^x$/i.test(String(channel))) {
    return text !== '' && text.length <= 280
      ? { url: `https://x.com/intent/post?text=${encodeURIComponent(text)}`, prefilled: true }
      : { url: 'https://x.com/compose/post', prefilled: false };
  }
  if (/linkedin/i.test(String(channel))) {
    return text !== ''
      ? { url: `https://www.linkedin.com/feed/?shareActive=true&text=${encodeURIComponent(text)}`, prefilled: true }
      : { url: 'https://www.linkedin.com/feed/?shareActive=true', prefilled: false };
  }
  return null;
}

/** The checks a draft asks for before it goes out, in a line each. */
export function postChecks(text) {
  const body = String(text ?? '');
  const checks = [];
  const quick = /\*\*Check:\*\*\s*([^\n]+)/.exec(body);
  if (quick) checks.push(quick[1]);
  const list = body.split(/before you publish[^\n]*\n/i)[1];
  if (list) {
    // **A bullet runs on to its indented lines**, because the drafts are
    // hard-wrapped, so a bold lead can cross a line break.
    const bullets = [];
    for (const line of list.split('\n')) {
      if (/^#{1,6} |^---/.test(line)) break;
      const item = /^\s*[-*]\s+(.*)$/.exec(line);
      if (item) bullets.push(item[1]);
      else if (bullets.length && /^\s+\S/.test(line)) bullets[bullets.length - 1] += ` ${line.trim()}`;
    }
    for (const bullet of bullets) {
      const bold = /\*\*([\s\S]+?)\*\*/.exec(bullet);
      checks.push(bold ? bold[1] : bullet);
    }
  }
  return checks.map((check) => check.replace(/\*\*|`/g, '').replace(/\s+/g, ' ').trim().replace(/[.:]$/, ''))
    .filter(Boolean).map((check) => (check.length > 600 ? `${check.slice(0, 599)}…` : check)).slice(0, 6);
}
