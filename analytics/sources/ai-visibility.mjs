/**
 * The AI visibility connector.
 *
 * **The AI visibility check is already a time series and nobody is
 * counting it.** The routine writes a log per run — weekly, and monthly
 * for the full set — and the logs hold the scores that say whether the
 * product is being recommended by assistants. Read one at a time, they are
 * a series nobody compares. Read together, they are the one measurement
 * that says whether the answer-engine work is working.
 *
 * So this connector reads the logs the routine already writes and turns
 * them into a series: one point per run, with the date, the kind of run,
 * and the scores.
 *
 * **The logs are prose written for a person, so reading them is a parse,
 * and a parse can be wrong.** Three rules keep that honest:
 *
 *   - **Only the shape the routine writes is read.** The scores live in
 *     one table, whose header names a "Mentioned" column and a "Cited
 *     with a link" column, and whose first column names the scope.
 *   - **"Not measured" is a gap, not a zero.** The routine writes that
 *     word when an assistant could not be reached, and the connector
 *     keeps that meaning. A zero would say the assistants were asked and
 *     did not answer, which is a different claim.
 *   - **The text that was read is kept.** Every extracted score carries
 *     the line it came from, so a reader can check it against the log in
 *     one glance.
 */

import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { gap, measured } from '../measure.mjs';

/**
 * The name of the source, as the attribution model spells it.
 */
export const SOURCE = 'ai-visibility';

/**
 * The word the routine writes when a figure was not measured.
 */
export const NOT_MEASURED = 'not measured';

/**
 * A connector that reads the routine's logs.
 *
 * @param {object} options
 * @param {string} options.dir where the routine writes its logs
 * @returns {object} the connector
 */
export function createAiVisibilityConnector({ dir } = {}) {
  return {
    name: SOURCE,
    available: () => typeof dir === 'string' && dir.trim() !== '' && logFiles(dir).length > 0,
    read: () => readSeries(dir),
  };
}

/**
 * The log files, oldest first.
 *
 * The routine names them by the date of the run, so the file name is the
 * date and the series sorts itself. The prompt set and the handoff notes
 * live in the same folder and are not runs, so they are left out.
 */
function logFiles(dir) {
  if (typeof dir !== 'string' || dir.trim() === '') return [];
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
      .filter((entry) => /^\d{4}-\d{2}-\d{2}\.md$/.test(entry.name))
      .map((entry) => ({ path: join(dir, entry.name), date: entry.name.replace(/\.md$/, '') }))
      .sort((a, b) => a.date.localeCompare(b.date));
  } catch {
    return [];
  }
}

/**
 * Reads every log and returns the series.
 *
 * @returns {object} the snapshot
 */
export function readSeries(dir) {
  const files = logFiles(dir);
  if (files.length === 0) {
    const reason = typeof dir === 'string' && dir.trim() !== ''
      ? `no AI visibility logs were found at ${dir}`
      : 'no directory for the AI visibility logs is configured';
    return {
      source: SOURCE,
      available: false,
      reason,
      series: [],
      read_at: new Date().toISOString(),
    };
  }
  const series = [];
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file.path, 'utf8');
    } catch {
      continue;
    }
    series.push(readLog(file, text));
  }
  return {
    source: SOURCE,
    available: true,
    reason: null,
    series,
    read_at: new Date().toISOString(),
  };
}

/**
 * Reads one log.
 *
 * @returns {object} one point of the series
 */
export function readLog(file, text) {
  const scores = readScores(text);
  const kind = readKind(text);
  const measuredCount = Object.values(scores).filter((entry) => entry.mentioned.source !== 'unavailable'
    || entry.cited.source !== 'unavailable').length;
  return {
    date: file.date,
    file: file.path,
    kind,
    scores,
    answers: readAnswers(text),
    // **A run with no scores in it is a run nobody measured.** The point
    // is still in the series, because the run happened and the gap is
    // part of the record.
    measured: measuredCount > 0,
  };
}

/**
 * The per-prompt table in a log: for each assistant, how many of its
 * answers could be used, on which prompts the product was named, and on
 * which it was linked to.
 *
 * **The scores table is the measurement; this is what it was a
 * measurement of.** A percentage does not say which question earned it,
 * and "a third of the answers named us" means something different when
 * the third is the one question that names the product. So the table the
 * routine writes beside the scores is read too, in either shape it is
 * written in: one column for each assistant, or one row for each
 * prompt-and-assistant pair. A table in another shape is not read, and a
 * cell that is neither yes nor no (a contaminated answer, a gap) is not
 * an answer.
 *
 * @param {string} text the log
 * @returns {object} one entry for each assistant, and one for Overall
 */
function readAnswers(text) {
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    if (!lines[i].trim().startsWith('|')) continue;
    const headerCells = cells(lines[i]);
    const header = headerCells.map((cell) => plain(cell).toLowerCase());
    if (header[0] !== 'prompt') continue;
    const byRow = header.findIndex((cell) => cell === 'assistant' || cell === 'engine');
    const mentionedAt = header.findIndex((cell) => cell.startsWith('mentioned') || cell === 'named');
    const citedAt = header.findIndex((cell) => cell.startsWith('cited'));
    const isPair = byRow >= 0 && mentionedAt >= 0 && citedAt >= 0;
    const groupAt = header.indexOf('group');
    const columns = header.map((cell, index) => (index > 0 && index !== groupAt ? index : -1)).filter((index) => index >= 0);
    if (!isPair && columns.length === 0) continue;

    const answers = {};
    const overall = { answers: 0, named: 0, cited: 0, prompts: new Map() };
    for (let row = i + 2; row < lines.length; row++) {
      if (!lines[row].trim().startsWith('|')) break;
      const values = cells(lines[row]);
      const label = plain(values[0]);
      if (label === '') continue;
      const pairs = isPair
        ? [[plain(values[byRow]), pairAnswer(values[mentionedAt], values[citedAt])]]
        : columns.map((index) => [plain(headerCells[index]), answerOf(values[index])]);
      for (const [assistant, answer] of pairs) {
        if (assistant === '' || answer === null) continue;
        const mine = answers[assistant] ?? { answers: 0, named: 0, cited: 0, prompts: [] };
        answers[assistant] = mine;
        mine.answers += 1;
        overall.answers += 1;
        if (!answer.named) continue;
        mine.named += 1;
        overall.named += 1;
        if (answer.cited) {
          mine.cited += 1;
          overall.cited += 1;
        }
        mine.prompts.push({ label, named: true, cited: answer.cited });
        const seen = overall.prompts.get(label) ?? { label, named: true, cited: false };
        seen.cited = seen.cited || answer.cited;
        overall.prompts.set(label, seen);
      }
    }
    if (Object.keys(answers).length === 0) continue;
    answers.Overall = { answers: overall.answers, named: overall.named, cited: overall.cited, prompts: [...overall.prompts.values()] };
    return answers;
  }
  return {};
}

/** A cell's words, without the markdown that dresses them. */
function plain(cell) {
  return typeof cell === 'string' ? cell.replace(/[*_`]/g, '').trim() : '';
}

/** Yes or no, or null when the cell is neither. */
function yesNo(cell) {
  const text = plain(cell).toLowerCase();
  if (/^(yes|y)\b/.test(text)) return true;
  if (/^(no|n)\b/.test(text)) return false;
  return null;
}

/**
 * One row of the per-prompt table, where a row is a prompt and an
 * assistant. **A row that does not say whether the product was named is
 * not an answer**; one that names it and does not say whether it was
 * linked to is named and not cited.
 */
function pairAnswer(mentioned, cited) {
  const named = yesNo(mentioned);
  if (named === null) return null;
  return { named, cited: named && yesNo(cited) === true };
}

/**
 * One cell of the per-prompt table, where a column is an assistant.
 *
 * **"yes, cites luros.app" is named and cited; "yes" is named; "no" is
 * neither; anything else is not an answer.** A cell that says no and
 * mentions a link is still no.
 */
function answerOf(cell) {
  const text = plain(cell).toLowerCase();
  if (/^\W*yes\b/.test(text)) return { named: true, cited: /\bcites?\b|\bcited\b|https?:\/\//.test(text) };
  if (/^\W*no\b/.test(text)) return { named: false, cited: false };
  return null;
}

/**
 * The prompt set beside the logs: each prompt's label and its words.
 *
 * **The label is what the per-prompt table calls the prompt**, so a
 * reader can see which question an answer was given to, in the question's
 * own words.
 *
 * @param {string} dir where the routine writes its logs
 * @returns {Array<{label: string, text: string}>} the prompts
 */
export function readPromptSet(dir) {
  let text;
  try {
    text = readFileSync(join(dir, 'prompts.md'), 'utf8');
  } catch {
    return [];
  }
  const lines = text.split('\n');
  const prompts = [];
  for (let i = 0; i < lines.length; i++) {
    const heading = /^#{2,4}\s+(.+?)\s*$/.exec(lines[i]);
    if (heading === null) continue;
    const label = heading[1].replace(/★/g, '').trim();
    const words = [];
    for (let j = i + 1; j < lines.length; j++) {
      if (/^#{1,6}\s/.test(lines[j])) break;
      const quote = /^>\s?(.*)$/.exec(lines[j]);
      if (quote !== null) words.push(quote[1].trim());
      else if (words.length > 0 && lines[j].trim() !== '') break;
    }
    if (words.length > 0) prompts.push({ label, text: words.join(' ').replace(/\s+/g, ' ').trim() });
  }
  return prompts;
}

/**
 * The kind of run: weekly or monthly.
 *
 * The routine compares weekly runs with weekly runs and monthly with
 * monthly, because the prompt sets differ. **Mixing them would be a
 * comparison of two different things**, so the kind is recorded with every
 * point and the report keeps them apart.
 */
function readKind(text) {
  const lines = text.split('\n');
  for (const line of lines.slice(0, 40)) {
    if (!/run type/i.test(line)) continue;
    if (/\bmonthly\b/i.test(line)) return 'monthly';
    if (/\bweekly\b/i.test(line)) return 'weekly';
  }
  for (const line of lines.slice(0, 40)) {
    if (/\bmonthly\b/i.test(line)) return 'monthly';
    if (/\bweekly\b/i.test(line)) return 'weekly';
  }
  return null;
}

/**
 * The scores in a log.
 *
 * The routine's own table is found by its header, and only that table is
 * read. The scopes come out as the group names the log uses — the groups
 * the project's own prompt set names — plus "Overall". **Nothing outside
 * the log decides what a group is called**, so a project with its own
 * groups is read with its own groups.
 */
function readScores(text) {
  const scores = {};
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const header = lines[i];
    if (!header.trim().startsWith('|')) continue;
    const columns = cells(header).map((cell) => cell.toLowerCase());
    const mentionedAt = columns.findIndex((cell) => cell === 'mentioned' || cell.startsWith('mentioned'));
    const citedAt = columns.findIndex((cell) => cell.startsWith('cited'));
    if (mentionedAt < 0 || citedAt < 0) continue;

    for (let row = i + 2; row < lines.length; row++) {
      const line = lines[row];
      if (!line.trim().startsWith('|')) break;
      const values = cells(line);
      const scope = scopeOf(values[0]);
      if (scope === null) continue;
      scores[scope] = {
        mentioned: scoreOf(values[mentionedAt], line.trim()),
        cited: scoreOf(values[citedAt], line.trim()),
      };
    }
    break;
  }
  return scores;
}

/**
 * The cells of a table row.
 */
function cells(line) {
  return line.trim().replace(/^\|/, '').replace(/\|$/, '').split('|').map((cell) => cell.trim());
}

/**
 * The scope a row is about.
 *
 * "Group: comparison (prompt 4)" is the group called comparison.
 * "**Overall**" is the overall scope. Anything that names nothing is not a
 * scope.
 */
function scopeOf(cell) {
  if (typeof cell !== 'string') return null;
  const cleaned = cell.replace(/\*\*/g, '').trim();
  if (cleaned === '') return null;
  const withoutGroup = cleaned.replace(/^Group:\s*/i, '');
  const withoutBracket = withoutGroup.replace(/\s*\([^)]*\)\s*$/, '').trim();
  return withoutBracket === '' ? null : withoutBracket;
}

/**
 * A score from a table cell.
 *
 * **"Not measured" is a gap.** So is anything that is not a percentage,
 * because the routine's other columns hold prose and a number read out of
 * a sentence is a number nobody measured.
 */
function scoreOf(cell, line) {
  const cleaned = typeof cell === 'string' ? cell.replace(/\*\*/g, '').trim() : '';
  const match = /^(\d+(?:\.\d+)?)\s*%$/.exec(cleaned);
  if (match !== null) {
    return measured(Number(match[1]), SOURCE, `the score in the log, read from the line "${truncate(line)}"`);
  }
  if (cleaned.toLowerCase() === NOT_MEASURED) {
    return gap(SOURCE, 'the log records this score as not measured');
  }
  return gap(SOURCE, `the log does not hold a score in this cell: "${truncate(cleaned, 60)}"`);
}

/**
 * A line, cut to something a report can print.
 */
function truncate(line, limit = 120) {
  if (line.length <= limit) return line;
  return `${line.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * The change between two points of the series.
 *
 * **Only points of the same kind are compared.** A weekly run and a
 * monthly run use different prompt sets, and the difference between them
 * says which prompt set was used, not whether anything improved.
 *
 * @param {object} earlier
 * @param {object} later
 * @returns {object|null} the change
 */
export function changeBetween(earlier, later) {
  if (earlier === null || later === null) return null;
  if (earlier.kind !== later.kind) {
    return {
      comparable: false,
      reason: `one run is ${earlier.kind} and the other is ${later.kind}, and they use different prompt sets`,
    };
  }
  const changes = {};
  for (const [scope, entry] of Object.entries(later.scores ?? {})) {
    const before = earlier.scores?.[scope];
    if (before === undefined) continue;
    for (const metric of ['mentioned', 'cited']) {
      const from = before[metric]?.value;
      const to = entry[metric]?.value;
      if (typeof from !== 'number' || typeof to !== 'number') continue;
      changes[`${scope} ${metric}`] = {
        from,
        to,
        delta: { value: to - from, source: 'derived', origin: SOURCE, detail: `the ${later.date} score less the ${earlier.date} score` },
      };
    }
  }
  return { comparable: true, changes };
}

/**
 * Whether a directory holds logs.
 */
export function hasLogs(dir) {
  return logFiles(dir).length > 0;
}
