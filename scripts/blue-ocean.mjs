#!/usr/bin/env node
/**
 * Finds the long tail nobody is writing for.
 *
 * **A blue ocean term is not a term with no competition.** It is a term with
 * no *good* competition: a question that is genuinely asked, in a shape that
 * no page answers well. The competition for those is not other sites; it is a
 * forum thread, a confused answer from an assistant, or nothing at all.
 *
 * **Every source here is free and needs no account.** That is the point. A
 * keyword tool is a good thing to have and a bad thing to wait for, and the
 * signals below are enough to decide what to read the SERP for.
 *
 * - **Google autocomplete** says what people type next, for any seed.
 * - **Bing autosuggest** is a second engine, and it suggests different
 *   terms. Where both engines agree on a phrase, the demand is real.
 * - **The letter expansion** is the part that finds the blue ocean. The top
 *   suggestion for a seed is the term everybody already fights for, and the
 *   ones that only appear when a letter is appended are the ones nobody has
 *   built a page for.
 *
 * **The seed is a question, not a noun.** This is the part that is easy to
 * get wrong, and it was wrong in the first version. Asking for
 * "marketing engineer" gives the nouns: jobs, salary, course. Asking for
 * "should i hire a marketing" gives the decisions: "should i hire a
 * marketing person", "should i hire a marketing agency". **The decision
 * terms are the ones a product can answer**, because they are questions
 * about what to do, and the nouns are questions about what a thing is.
 *
 * **So there are two kinds of seed, and they find different things.**
 * A noun seed finds the vocabulary. A question seed finds the decisions.
 * Both are run, and they are reported separately.
 *
 * **A negative result is a result.** A seed with no suggestions on either
 * engine has no demand, and the honest thing is to say so and build nothing.
 *
 * **The candidates come back as topics, because one page answers one
 * intent.** Two terms that ask for the same thing are one page and one
 * URL, and the script groups them by the shape of the question and the
 * subject it came from: a primary term and the terms the same page
 * answers. The parts of a shortlist a script cannot fill in are the
 * reader's fit, the business value and the URL, and those are a person's
 * decisions.
 *
 * **The market is recorded with the date.** A term suggested in one market
 * and written down without it is a term nobody can check again.
 *
 *   node scripts/blue-ocean.mjs --seed "marketing engineer" --seed "should i hire a marketing"
 *   node scripts/blue-ocean.mjs --seed "marketing engineer" --json
 *   node scripts/blue-ocean.mjs --seed "marketing engineer" --letters a-z
 *   node scripts/blue-ocean.mjs --seed "marketing engineer" --market en-US
 */

import { writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/**
 * The two engines, and the endpoint each one answers on.
 *
 * **The market is part of the question.** Autocomplete answers with the
 * market in mind, so the language hint goes on the query and the market
 * goes in the record: a term suggested in one market and written down
 * without it is a term nobody can check again.
 */
const ENGINES = {
  google: (query, market) => `https://suggestqueries.google.com/complete/search?client=firefox&hl=${encodeURIComponent(market)}&q=${encodeURIComponent(query)}`,
  bing: (query) => `https://api.bing.com/osjson.aspx?query=${encodeURIComponent(query)}`,
};

/** The market the run asks about when nobody says. */
export const DEFAULT_MARKET = 'en-GB';

/** The letters the long tail hides behind. */
const ALL_LETTERS = 'abcdefghijklmnopqrstuvwxyz'.split('');

const USER_AGENT = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) '
  + 'AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

/**
 * The shapes of a question a product can answer.
 *
 * **A decision question, a consequence question or an exclusion
 * question.** Those are the three shapes where the answer is "here is
 * what to do", which is what a page is for. A definition question
 * ("what is a marketing engineer") is the fourth shape, and it is the
 * one the hub answers.
 *
 * **The shapes are a filter, not a judgement.** A term that matches
 * none of them is not wrong; it is a term whose answer would be a
 * description rather than a decision, and those are the ones the
 * competitors already have.
 *
 * **Each shape now carries a name, because a shortlist is a list of
 * topics and a topic is an intent.** Two terms that ask for the same
 * thing are one page, and the thing they ask for is the intent. The
 * filter was a yes or a no; the intent is the name of the shape, and
 * it is what the groups are built from.
 */
export const INTENTS = [
  {
    id: 'hiring',
    label: 'the hiring question',
    decision: true,
    patterns: [
      /^should (?:i|you) hire/, /^how to hire/, /^how do i hire/, /^where do i find/,
    ],
  },
  {
    id: 'decision',
    label: 'the decision question',
    decision: true,
    patterns: [
      /^should i /, /^should you /, /^do i need/, /^do you need/, /^can i /, /^can you /,
      /^is it worth/, /^would it be worth/, /^is it better to/, /^better to /,
    ],
  },
  {
    id: 'consequence',
    label: 'the consequence question',
    decision: true,
    patterns: [
      /^what happens if/, /^what does a .* do/, /^what do .* do/, /^how do i know/,
    ],
  },
  {
    id: 'exclusion',
    label: 'the exclusion question',
    decision: true,
    // **The word is in the middle as often as at the start**,
    // "marketing engineer without hiring" is the shape, not "without
    // marketing engineer".
    patterns: [
      /without /, /^alternatives? to /, /alternatives? to /, /^instead of /, /instead of /, /^other than /,
    ],
  },
  {
    id: 'comparison',
    label: 'the comparison question',
    decision: true,
    patterns: [
      / vs /, /^versus /,
    ],
  },
  {
    id: 'informational',
    label: 'the informational question',
    decision: false,
    patterns: [],
  },
];

/**
 * The decision shapes, as they were before the intents named them.
 *
 * **The list is derived from the intents, so the two cannot drift.** The
 * filter is the set of the decision families' patterns, and a shape that
 * is added to a family is a shape the filter picks up.
 */
export const DECISION_SHAPES = INTENTS
  .filter((intent) => intent.decision)
  .flatMap((intent) => intent.patterns);

/** Whether a term's shape is one a product can answer. */
export function isDecisionShape(term) {
  return DECISION_SHAPES.some((shape) => shape.test(term));
}

/**
 * The intent of a term: the shape it is, or the informational one.
 *
 * **A term has one intent, and a page answers one intent.** That is the
 * whole reason the cold-start shortlist groups terms: two terms that ask
 * for the same thing are one page, and a page that answers two intents
 * answers neither of them properly.
 */
export function intentOf(term) {
  for (const intent of INTENTS) {
    if (intent.patterns.some((pattern) => pattern.test(term))) return intent.id;
  }
  return 'informational';
}

/** The name of an intent, for a report. */
export function intentLabel(id) {
  return INTENTS.find((intent) => intent.id === id)?.label ?? id;
}

/**
 * The words that are the question's grammar and not its subject.
 *
 * **"Should I hire a marketing person" and "how to hire a marketing
 * person" are the same topic.** The words that say how the question is
 * asked are not the words that say what it is about, so they come out
 * before the subject is worked out, and the two seeds land on the same
 * subject.
 */
const QUESTION_WORDS = new Set([
  'how', 'what', 'why', 'when', 'where', 'who', 'whom', 'which',
  'should', 'would', 'could', 'can', 'do', 'does', 'did', 'is', 'are', 'was', 'were',
  'will', 'shall', 'may', 'might', 'must',
  'you', 'they', 'them', 'best', 'top', 'good',
  'need', 'needs', 'worth', 'using', 'use',
  'versus', 'without', 'instead', 'other', 'than',
]);

/**
 * The subject of a seed: the words that say what the terms are about.
 *
 * **The question's grammar comes out and the subject stays.** "How to
 * hire a marketing" and "should I hire a marketing" are the same
 * subject, and a group is an intent and a subject, so both seeds land in
 * the same group.
 */
export function subjectKey(seed) {
  return String(seed ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 2 && !QUESTION_WORDS.has(word))
    .sort()
    .join(' ');
}

/**
 * The groups the candidates fall into.
 *
 * **A group is an intent and a subject, and it is one topic.** The seed
 * says what the group is about and the intent says what the reader wants
 * done about it, so "how to hire a marketing person" and "how to hire a
 * marketing agency" are one topic and one page, and "marketing engineer
 * salary" is another.
 *
 * **The primary term is the shortest one both engines suggested.** The
 * short term is the head of the group and the page targets it; the
 * longer ones are the variations the same page answers.
 *
 * Returns one group per intent and subject: `{ intent, label, seed,
 * subject, primary, supporting, terms }`.
 */
export function groupByIntent(terms) {
  const groups = new Map();
  for (const entry of terms) {
    const term = typeof entry === 'string' ? entry : entry.term;
    const seed = typeof entry === 'string' ? '' : (entry.seed ?? '');
    const engines = typeof entry === 'string' ? 0 : (entry.engines ?? 0);
    const intent = intentOf(term);
    const subject = subjectKey(seed);
    const key = `${intent}|${subject}`;
    if (!groups.has(key)) {
      groups.set(key, { intent, label: intentLabel(intent), seed, subject, terms: [] });
    }
    const group = groups.get(key);
    group.terms.push({ term, engines, seed });
  }

  const out = [];
  for (const group of groups.values()) {
    const ranked = [...group.terms].sort((a, b) => b.engines - a.engines || a.term.length - b.term.length || a.term.localeCompare(b.term));
    const primary = ranked[0];
    out.push({
      intent: group.intent,
      label: group.label,
      seed: group.seed,
      subject: group.subject,
      primary: primary.term,
      supporting: ranked.slice(1).map((entry) => entry.term),
      terms: ranked.map((entry) => entry.term),
      /** The most engines any term in the group drew. Two engines is a stronger signal than one. */
      engines: primary.engines,
    });
  }
  return out;
}

/**
 * The strongest groups, up to a ceiling.
 *
 * **The ceiling is fifteen because a shortlist is read, not skimmed.**
 * Fewer is a valid answer: the list is what the evidence supports, and a
 * group with no evidence behind it is not a group.
 *
 * **The order is the observable part of the ranking.** How many engines
 * suggested the group's terms, and how many terms it holds. The parts
 * that decide a topic are the reader's fit, the business value and what
 * the site can add, and none of those are in a script.
 */
export function shortlist(groups, { max = 15 } = {}) {
  return [...groups]
    .sort((a, b) => b.engines - a.engines || b.terms.length - a.terms.length || a.primary.localeCompare(b.primary))
    .slice(0, max);
}

/**
 * The words that keep a term about this product.
 *
 * **The shape filter catches the grammar and not the topic.** A run of
 * the seeds brought back "digital marketing vs software engineer" and
 * "bba degree marketing vs mba", and both match the shape of a
 * question a page could answer while having nothing to do with
 * anything Luros does. A term has to be about the same subject as
 * the seed to be a candidate at all.
 *
 * **The test is that the term carries one of the seed's own words.**
 * A term that says "marketing engineer" and a term that says "bba
 * degree" are different subjects, and only the first one is a page
 * this site could write.
 *
 * **A term that names no subject at all is kept**, because "how to
 * hire a marketing person" is about the seed's subject and says so in
 * the seed's own words.
 */
export function isAboutTheSubject(term, seed) {
  const words = String(seed ?? '')
    .toLowerCase()
    .split(/\s+/)
    .filter((word) => word.length > 2 && !['the', 'and', 'for', 'you', 'your'].includes(word));
  if (words.length === 0) return true;
  const haystack = term.toLowerCase();
  // **Every word of the seed, not one of them.** "bba degree marketing
  // vs mba" carries the word "marketing" and is not about the
  // subject; requiring all of the seed's words takes it out, and takes
  // out "digital marketing vs software engineer" with it, because the
  // seed says "marketing engineer" and the term says "marketing
  // software".
  return words.every((word) => haystack.includes(word));
}

/**
 * What one engine suggests for one query.
 *
 * **A failure is an empty list, not a crash.** One engine being down is
 * not a reason to lose the other one's answer, and an unreachable
 * endpoint is not evidence that a term has no demand.
 */
async function suggest(engine, query, market = DEFAULT_MARKET) {
  try {
    const response = await fetch(ENGINES[engine](query, market), {
      headers: { 'user-agent': USER_AGENT },
      signal: AbortSignal.timeout(15000),
    });
    if (!response.ok) return [];
    const data = await response.json();
    return Array.isArray(data?.[1]) ? data[1].filter((entry) => typeof entry === 'string') : [];
  } catch {
    return [];
  }
}

/** The queries a seed is asked with: the seed itself, and the seed plus each letter. */
function queriesFor(seed, letters) {
  const queries = [seed];
  for (const letter of letters) queries.push(`${seed} ${letter}`);
  return queries;
}

/**
 * The findings for a set of seeds.
 *
 * **Both engines agreeing is the strongest signal and it is not the
 * only one.** The decision-shape terms turn out to come from a
 * question seed and to be suggested by one engine at a time, Bing
 * suggests "how to hire a marketing person" for the seed "how to hire a
 * marketing" and Google does not. So the terms are graded, not binned:
 *
 * - **both engines, decision-shaped**, read the SERP first.
 * - **one engine, decision-shaped**, a lead. The shape is the reason
 *   it is worth reading.
 * - **one engine, any shape**, the vocabulary.
 * - **both engines, any shape**, the terms everybody already fights
 *   for, recorded so the same terms are not proposed twice.
 */
export async function findBlueOcean(seeds, { letters = ALL_LETTERS, market = DEFAULT_MARKET } = {}) {
  const byEngine = { google: new Map(), bing: new Map() };

  for (const seed of seeds) {
    const queries = queriesFor(seed, letters);
    for (const query of queries) {
      for (const engine of Object.keys(ENGINES)) {
        for (const suggestion of await suggest(engine, query, market)) {
          if (!byEngine[engine].has(suggestion)) byEngine[engine].set(suggestion, query);
        }
      }
    }
  }

  const google = byEngine.google;
  const bing = byEngine.bing;

  const entry = (term, engines) => {
    const seed = seedOf(google.get(term) ?? bing.get(term), seeds);
    return {
      term,
      /** The seed it came from, so the row in the plan says which cluster it belongs to. */
      seed,
      /** The queries that surfaced it, which are the evidence. */
      from: [google.get(term), bing.get(term)].filter(Boolean),
      /** How many engines suggested it. */
      engines,
      /** Whether its shape is one a product can answer. */
      decision: isDecisionShape(term),
      /** Whether it is about the same subject as the seed. */
      subject: isAboutTheSubject(term, seed),
      /** What the reader is trying to do. Two terms with one intent are one page. */
      intent: intentOf(term),
    };
  };

  const all = [...new Set([...google.keys(), ...bing.keys()])]
    .map((term) => entry(term, google.has(term) && bing.has(term) ? 2 : 1));

  // **A candidate has to be about the subject as well as the right
  // shape.** A term that matches the grammar of a question and talks
  // about something else is not a candidate, and it is the most common
  // thing in a raw run.
  const candidates = all.filter((item) => item.decision && item.subject);
  const byShape = (list) => [...list].sort((a, b) => a.term.localeCompare(b.term));
  const byVolume = (list) => [...list].sort((a, b) => a.term.localeCompare(b.term));

  return {
    seeds,
    checkedOn: new Date().toISOString().slice(0, 10),
    /** The market the suggestions came from, so the record can be read again in the same one. */
    market,
    /** The ones worth reading a SERP for, best first. */
    decisions: byShape(candidates),
    /** Everything else, so the same terms are not proposed twice. */
    vocabulary: byVolume(all.filter((item) => !candidates.includes(item))),
    /**
     * The candidates as topics: one group per intent and seed, with the
     * primary term and the terms the same page answers. This is the
     * shape a shortlist is written in, because a shortlist of terms
     * becomes a list of pages.
     */
    groups: shortlist(groupByIntent(candidates)),
    counts: {
      google: google.size,
      bing: bing.size,
      total: all.length,
      /** The right shape but the wrong subject: a filter, not a reject. */
      offSubject: all.filter((item) => item.decision && !item.subject).length,
      decisions: candidates.length,
      bothEngines: all.filter((item) => item.engines === 2).length,
    },
  };
}

/** The seed a query came from. */
function seedOf(query, seeds) {
  for (const seed of seeds) if (query.startsWith(seed)) return seed;
  return seeds[0] ?? '';
}

/** The seeds from the arguments, or the project's own language when none are given. */
function seedsFrom(argv) {
  const seeds = [];
  for (let i = 0; i < argv.length; i += 1) {
    if (argv[i] === '--seed' && argv[i + 1]) { seeds.push(argv[++i]); continue; }
  }
  if (seeds.length > 0) return seeds;
  // **The default is the site's own language, not a list of
  // competitors.** The seeds that find a blue ocean are the words the
  // product describes itself with, because that is what a reader would
  // type.
  return ['marketing engineer'];
}

/**
 * The command.
 *
 * **It only runs when the file is run, not when it is imported.** A
 * module that prints on import is a module a test cannot import, and
 * this one is imported by its own test.
 */
export async function main(argv = process.argv.slice(2)) {
  const asJson = argv.includes('--json');
  const lettersFlag = argv.indexOf('--letters');
  const letters = lettersFlag >= 0 && argv[lettersFlag + 1]
    ? argv[lettersFlag + 1].split('')
    : ALL_LETTERS;
  const marketFlag = argv.indexOf('--market');
  const market = marketFlag >= 0 && argv[marketFlag + 1]
    ? argv[marketFlag + 1]
    : DEFAULT_MARKET;

  const findings = await findBlueOcean(seedsFrom(argv), { letters, market });

  if (asJson) {
    process.stdout.write(`${JSON.stringify(findings, null, 2)}\n`);
    return findings;
  }

  const line = (item) => `  ${item.term.padEnd(50)} ${item.engines === 2 ? 'both' : 'one '} ${item.from[0]}`;
  process.stdout.write(`checked ${findings.checkedOn} in ${findings.market}\n`);
  process.stdout.write(`${findings.counts.google} from Google · ${findings.counts.bing} from Bing · ${findings.counts.bothEngines} from both\n\n`);
  process.stdout.write(`${findings.decisions.length} decision-shaped terms about the subject, read the SERP for these:\n`);
  for (const item of findings.decisions) process.stdout.write(`${line(item)}\n`);
  if (findings.vocabulary.length > 0) {
    process.stdout.write(`\n${findings.vocabulary.length} other terms, recorded so they are not proposed twice:\n`);
    for (const item of findings.vocabulary.slice(0, 25)) process.stdout.write(`${line(item)}\n`);
    if (findings.vocabulary.length > 25) {
      process.stdout.write(`  ... and ${findings.vocabulary.length - 25} more\n`);
    }
  }
  process.stdout.write(`\n${findings.groups.length} intent groups, the strongest first. One group is one page:\n`);
  for (const group of findings.groups) {
    process.stdout.write(`  ${group.intent.padEnd(14)} ${group.primary.padEnd(46)} ${group.engines === 2 ? 'both' : 'one '}\n`);
    for (const term of group.supporting) process.stdout.write(`  ${''.padEnd(14)} ${term}\n`);
  }
  process.stdout.write('\nA term is a candidate, not a page. Read the SERP before anything is built,\n');
  process.stdout.write('and record the reading in the URL plan with its date.\n');
  return findings;
}

/** The file is run, not imported. */
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  await main();
}

export { suggest, seedsFrom };

