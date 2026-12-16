/**
 * `.luros.md` — what the kit knows about this project.
 *
 * **Reading the project is the slow part of the setup.** A model reads the
 * README, the package and the code and says what it found; that takes a
 * minute or two, and it happens every single time the kit is installed.
 * The answers do not change between one run and the next, so they are
 * written down: in the project, in a file a person can read.
 *
 * So `.luros.md` holds two things:
 *
 *   **The facts a reader found.** The next run reads them from here
 *   instead of asking a model to read the project again. The reader is
 *   called once.
 *
 *   **The current state.** The kit, the answers, what is installed. One
 *   place to look for what Luros thinks about a project.
 *
 * The file is markdown with frontmatter. **The frontmatter is what the kit
 * reads back and the body is what a person reads**, and a person may edit
 * either: the facts are read back exactly as they are written, so a
 * correction in the file is a correction the kit uses.
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { parseFrontmatter } from './frontmatter.mjs';

/** The file, at the root of the project. */
export const STATE_FILE = '.luros.md';

/** The path of the state file inside a project root. */
export function stateFilePath(projectRoot) {
  return join(projectRoot, STATE_FILE);
}

/**
 * A scalar, as YAML.
 *
 * A value that could be mistaken for something else — a number, a date, a
 * word that means true — is quoted, and a value with a colon or a quote in
 * it is quoted too. **A fact that reads back as something else is worse
 * than no fact at all.**
 */
function yamlScalar(value) {
  const text = String(value ?? '');
  if (text === '') return "''";
  if (text.includes('\n')) return JSON.stringify(text);
  const plain = /^[A-Za-z][A-Za-z0-9 ._@/()+-]*$/.test(text)
    && !/^(true|false|null|yes|no|on|off)$/i.test(text)
    && !/^-?\d+(\.\d+)?$/.test(text);
  if (plain) return text;
  return `"${text.replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** The frontmatter, as YAML. */
function yamlBlock(state) {
  const lines = [];
  lines.push(`luros: ${yamlScalar(state.version ?? '')}`);
  if (state.setUp) lines.push(`set_up: ${yamlScalar(state.setUp)}`);
  if (state.read) {
    lines.push('read:');
    if (state.read.by) lines.push(`  by: ${yamlScalar(state.read.by)}`);
    if (state.read.on) lines.push(`  on: ${yamlScalar(state.read.on)}`);
    if (state.read.took !== undefined && state.read.took !== null) {
      lines.push(`  took: ${Number(state.read.took)}`);
    }
  }
  const agents = Array.isArray(state.agents) ? state.agents : [];
  if (agents.length > 0) {
    lines.push('agents:');
    for (const key of agents) lines.push(`  - ${yamlScalar(key)}`);
  }
  const facts = state.facts ?? {};
  const keys = Object.keys(facts).sort();
  if (keys.length > 0) {
    lines.push('facts:');
    for (const key of keys) {
      const fact = facts[key];
      if (fact === null || fact === undefined) continue;
      // **A fact the reader did not find is still written.** The reader's
      // answer for a thing it could not find is null, and `null.value` is
      // a crash — so the value is read safely and written empty.
      const value = typeof fact === 'string' ? fact : fact?.value;
      const source = typeof fact === 'string' ? null : fact?.source;
      lines.push(`  ${key}:`);
      lines.push(`    value: ${yamlScalar(value ?? '')}`);
      if (source) lines.push(`    source: ${yamlScalar(source)}`);
    }
  }
  // **The answers are in the frontmatter too.**
  //
  // The body table is what a person reads and edits. The frontmatter is
  // what the kit reads. A person who corrects an answer in the table has
  // to have that correction reach the kit — so the answers are written in
  // both places, and the frontmatter's copy is the one that is read back.
  const answers = state.answers ?? {};
  const answerKeys = Object.keys(answers).sort();
  if (answerKeys.length > 0) {
    lines.push('answers:');
    for (const key of answerKeys) {
      const value = answers[key];
      // **An empty answer is written too.** A person has to be able to
      // see that there is a field to correct — an answer that is not in
      // the file looks like an answer the kit does not have.
      if (value === null || value === undefined) continue;
      lines.push(`  ${key}: ${yamlScalar(value)}`);
    }
  }
  // **What the kit last wrote.**
  //
  // This is what makes a correction in either file findable. The config
  // and the state file are two copies of the same facts, so when they
  // disagree the kit cannot tell which one the person edited. The
  // rendered record is the third copy — the one the kit wrote — and
  // whichever of the two differs from it is the edit.
  const rendered = state.rendered_answers ?? null;
  if (rendered && typeof rendered === 'object') {
    const renderedKeys = Object.keys(rendered).sort();
    if (renderedKeys.length > 0) {
      lines.push('rendered_answers:');
      for (const key of renderedKeys) {
        const value = rendered[key];
        if (value === null || value === undefined) continue;
        lines.push(`  ${key}: ${yamlScalar(value)}`);
      }
    }
  }
  return lines.join('\n');
}

/** A row of the facts table. */
/**
 * A fact, as a row in the table.
 *
 * **A fact the reader did not find is still a fact.** The reader's
 * answer for a thing it could not find is null, and `null.value` is a
 * crash. The row says "—" — the field is there, and a person can fill
 * it in.
 */
function factRow(label, fact) {
  const value = typeof fact === 'string' ? fact : fact?.value;
  const source = typeof fact === 'string' ? null : fact?.source;
  const shown = value === null || value === undefined || value === '' ? '—' : String(value);
  return `| **${label}** | ${shown} | ${source ? `from ${source}` : ''} |`;
}

/** The label a fact is listed under. */
const FACT_LABELS = {
  product_name: 'Name',
  product_tagline: 'Tagline',
  product_url: 'Site',
  audience_name: 'Audience',
  audience_description: 'About the audience',
  market: 'Market',
};

/** The label an answer is listed under. */
const ANSWER_LABELS = {
  product_name: 'Name',
  product_tagline: 'Tagline',
  product_url: 'Site',
  audience_name: 'Audience',
  audience_description: 'About the audience',
  market: 'Market',
  brand_profile: 'Voice',
};

/**
 * Reads a project's state file.
 *
 * Returns null when there is no file, or when the file has no facts in it:
 * a file the kit cannot read is a file it does not trust, and the answer
 * to that is to read the project again rather than to guess.
 */
export function readState(projectRoot) {
  const file = stateFilePath(projectRoot);
  if (!existsSync(file)) return null;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return null;
  }
  let data;
  try {
    ({ data } = parseFrontmatter(text));
  } catch {
    return null;
  }
  const facts = {};
  const raw = data.facts && typeof data.facts === 'object' ? data.facts : {};
  for (const [key, value] of Object.entries(raw)) {
    if (value === null || value === undefined) continue;
    if (typeof value === 'object') {
      if (typeof value.value !== 'string' || value.value.trim() === '') continue;
      facts[key] = {
        value: value.value,
        source: typeof value.source === 'string' ? value.source : null,
      };
      continue;
    }
    if (typeof value === 'string' && value.trim() !== '') {
      facts[key] = { value, source: null };
    }
  }
  return {
    version: typeof data.luros === 'string' ? data.luros : null,
    setUp: typeof data.set_up === 'string' ? data.set_up : null,
    agents: Array.isArray(data.agents)
      ? data.agents.filter((key) => typeof key === 'string')
      : [],
    read: data.read && typeof data.read === 'object'
      ? {
        by: typeof data.read.by === 'string' ? data.read.by : null,
        on: typeof data.read.on === 'string' ? data.read.on : null,
        took: typeof data.read.took === 'number' ? data.read.took : null,
      }
      : null,
    // **The answers, as they were written.**
    //
    // A person may correct an answer in this file, and the correction
    // has to be somewhere the kit reads. The body table is what a person
    // reads; the frontmatter is what the kit reads. So the answers are
    // in both — and the frontmatter's copy is the one a correction goes
    // into.
    answers: readAnswers(data, text),
    // **What the kit last wrote.** The third copy, and the one that says
    // which of the other two was edited.
    rendered_answers: readRenderedAnswers(data),
    facts,
  };
}

/**
 * The answers from the frontmatter, and from the table in the body.
 *
 * **The body table is the readable one.** It is a table of the answers
 * under names a person recognises — "Name", "Market" — so it is where
 * somebody goes to correct one. The frontmatter holds the same values
 * for the kit to read.
 *
 * So the body table is read too, and where the two disagree the body
 * wins: the person edited the readable copy.
 */
function readAnswers(data, text) {
  const raw = data.answers && typeof data.answers === 'object' ? data.answers : {};
  const answers = {};
  for (const key of ANSWER_KEYS) {
    const value = raw[key];
    // **An empty answer is an answer.** It is written when the kit does
    // not know the value, so a person can see the field and fill it in.
    if (typeof value !== 'string') continue;
    answers[key] = value;
  }
  // **The table in the body, where the person reads.**
  //
  // The table is written from the answers, so it normally says the same
  // thing. When it says something else, the person edited the table —
  // unless the frontmatter was edited too, in which case the frontmatter
  // is the one with the machine-readable value.
  const table = readAnswerTable(text);
  const rendered = data.rendered_answers && typeof data.rendered_answers === 'object'
    ? data.rendered_answers
    : null;
  for (const [key, value] of Object.entries(table)) {
    const was = rendered !== null ? rendered[key] : undefined;
    const frontmatter = answers[key];
    // The frontmatter was edited and the table was not: the
    // frontmatter's value is the correction.
    if (was !== undefined && frontmatter !== undefined && frontmatter !== was) continue;
    answers[key] = value;
  }
  return answers;
}

/**
 * The answers from the table in the body of the state file.
 *
 * The table looks like:
 *
 *     | **Name** | Acme Billing |
 *     | **Market** | UK |
 *
 * An em dash means "the kit does not know this one", so it is not a
 * value and does not overwrite what the frontmatter says.
 */
function readAnswerTable(text) {
  const answers = {};
  if (typeof text !== 'string') return answers;
  // **The answers table only.** The file has two tables — the facts a
  // reader found and the answers the kit settled on — and the second is
  // the one the kit wrote, so it is the one a correction belongs in.
  const answersTable = text.split('## The answers')[1] ?? text;
  for (const line of answersTable.split('\n')) {
    // **The row is `| **Label** | Value |`.** The value is everything
    // between the second and third bars, so a value with a bar in it
    // would not match — and a table row that does not parse is a row
    // the kit does not read.
    const match = line.match(/^\|\s*\*\*([^*]+)\*\*\s*\|([^|]*)\|\s*$/);
    if (!match) continue;
    const label = match[1].trim();
    const value = match[2].trim();
    if (value === '' || value === '—' || value === '-') continue;
    const key = Object.keys(ANSWER_LABELS).find(k => ANSWER_LABELS[k] === label);
    if (key === undefined) continue;
    answers[key] = value;
  }
  return answers;
}

/**
 * The rendered answers from the frontmatter.
 *
 * The keys are the ones the kit writes, so a stray key in a file a
 * person has edited is ignored rather than becoming a value the kit
 * compares against.
 */
function readRenderedAnswers(data) {
  const raw = data.rendered_answers && typeof data.rendered_answers === 'object'
    ? data.rendered_answers
    : {};
  const answers = {};
  for (const key of ANSWER_KEYS) {
    const value = raw[key];
    if (typeof value !== 'string') continue;
    answers[key] = value;
  }
  return answers;
}

/**
 * The keys the kit writes an answer for.
 *
 * The keys are the ones the kit writes, so a stray key in a file a person
 * has edited is ignored rather than becoming an answer the kit then
 * renders into a project.
 */
const ANSWER_KEYS = [
  'product_name',
  'product_tagline',
  'product_url',
  'audience_name',
  'audience_description',
  'market',
  'brand_profile',
  // **The answers the measurement layer reads.** The analytics source
  // connectors need the warehouse address and the operations directory,
  // and they were written into this file but not read back out of it, so
  // a project with a working PostHog source reported "not configured".
  'site_url',
  'ops_dir',
  'analytics_host',
  'analytics_project',
  // **The moment a review is asked after.** The review-presence routine
  // asks for it and stops without it, and the answer is the owner's: it
  // was proposed five times and chosen on 30 November 2026.
  'outcome_event',
];

/**
 * Writes a project's state file.
 *
 * The file is written whole, every time, from the state the kit has. The
 * facts in it are the facts the kit read — cached ones or fresh ones — so
 * a person who corrected a fact in the file does not lose the correction
 * to the next install.
 */
/**
 * The answers, with a person's correction taken into account.
 *
 * **The config and the state file are two copies of the same facts, and
 * a person may correct either one.** Both are documented as editable,
 * so neither can be treated as the authority.
 *
 * The kit records what it last rendered in `rendered`. So there are
 * three values for an answer: the config's, the state file's, and the
 * one the kit wrote. And the one that differs from the rendered one is
 * the person's correction:
 *
 *   - **The config differs from the rendered value.** The person edited
 *     the config. That is the answer.
 *   - **The state file differs from the rendered value.** The person
 *     edited the state file. That is the answer.
 *   - **Both differ.** They were edited to different values; the state
 *     file wins, because it is the readable document and the one a
 *     person is told to edit.
 *   - **Neither differs.** Nothing was corrected.
 *
 * An answer the kit does not have is written empty so the field is
 * visible and correctable, so an empty value is never a correction and
 * never replaces a good one.
 *
 * This is one function, used by both the install and the sync, so the
 * two can never disagree about which copy is the correction.
 *
 * Returns `{ answers, corrected, changed }`: the merged answers, the
 * corrections that were applied, and whether anything was corrected.
 */
export function mergeAnswers({ config, state, rendered = null, facts = null }) {
  const fromState = state && typeof state === 'object' ? state : {};
  const fromRendered = rendered && typeof rendered === 'object' ? rendered : null;
  const merged = { ...config };
  const corrected = {};
  let changed = false;

  // **The facts are answers too.** The state file carries three copies
  // of the project's facts: the `facts:` block, which is what a reader
  // found; the `answers:` block, which is what the kit settled on; and
  // the table in the body, which is what a person reads. All three are
  // documented as editable, so a correction in any of them has to reach
  // the kit.
  //
  // The answers come first, because the answers are written from the
  // facts and the table. The facts are next: they are the block the
  // README shows in its own example.
  const candidates = { ...fromState };
  for (const [key, fact] of Object.entries(facts ?? {})) {
    const value = typeof fact === 'string' ? fact : fact?.value;
    if (typeof value !== 'string') continue;
    // The answers block was edited and the facts block was not: the
    // answers' value is the correction.
    if (fromRendered !== null && Object.hasOwn(fromRendered, key)) {
      const was = fromRendered[key];
      const answersEdited = fromState[key] !== was;
      const factsEdited = value !== was;
      if (answersEdited && !factsEdited) continue;
    }
    candidates[key] = value;
  }

  for (const key of Object.keys(candidates)) {
    const recorded = candidates[key];
    const onDisk = config?.[key];
    if (typeof recorded !== 'string') continue;
    // **An empty answer is not a correction.** An answer the kit does
    // not have is written empty so the field is visible.
    if (recorded.trim() === '') continue;

    if (typeof onDisk !== 'string') {
      // The config does not have this answer at all, so the state's is
      // the only value there is.
      merged[key] = recorded;
      corrected[key] = recorded;
      changed = true;
      continue;
    }
    if (recorded === onDisk) continue;

    // They disagree, so one of them was edited.
    //
    // **With a rendered record, the kit knows which.** The value the
    // kit last wrote is what the other one is compared against: the one
    // that differs from it is the edit.
    if (fromRendered !== null && Object.hasOwn(fromRendered, key)) {
      const was = fromRendered[key];
      const configEdited = onDisk !== was;
      const stateEdited = recorded !== was;
      if (configEdited && !stateEdited) {
        // The person edited the config.
        merged[key] = onDisk;
        corrected[key] = onDisk;
        changed = true;
        continue;
      }
      // The state file was edited, or both were. The state file is the
      // readable document and the one a person is told to edit.
      merged[key] = recorded;
      corrected[key] = recorded;
      changed = true;
      continue;
    }

    if (onDisk.trim() === '') {
      // The state's value is empty and the config's is not. A person
      // filled in an answer the kit did not have, in the config.
      merged[key] = onDisk;
      corrected[key] = onDisk;
      changed = true;
      continue;
    }
    // Both hold a value and they differ. The state file is the one a
    // person is told to edit, so its value is the answer.
    merged[key] = recorded;
    corrected[key] = recorded;
    changed = true;
  }

  return { answers: merged, corrected, changed };
}

/**
 * Writes the answers into a project's state file, and nothing else.
 *
 * **The config and the state file are two copies of the same facts.**
 * A person may correct either one, and the kit reads the state file's
 * copy. So when the config changes — because the person edited it, or
 * because the state's copy was used — the state's copy follows, and the
 * two do not drift into disagreeing about what the project is.
 *
 * The file is rewritten whole, so the facts a reader found and the rest
 * of the state are kept.
 */
export function writeStateAnswers(projectRoot, answers) {
  const previous = readState(projectRoot);
  if (previous === null) return false;
  const current = { ...previous.answers };
  let changed = false;
  for (const key of ANSWER_KEYS) {
    const value = answers?.[key];
    if (typeof value !== 'string') continue;
    // **What the kit last rendered is what it compares against.** The
    // answers the file holds may already include a correction the person
    // made in the body table, so comparing with the file's own copy
    // would say "nothing changed" and leave the file showing the old
    // value while the project carried the new one.
    const was = previous.rendered_answers?.[key] ?? previous.answers[key];
    if (was === value) continue;
    current[key] = value;
    changed = true;
  }
  if (!changed) return false;

  // **The facts are reconciled too.** The `facts:` block is the other
  // editable copy of the project's facts, and the README shows it in
  // its own example — so a correction in it has to be carried into the
  // answers, or the file would say one thing and the project another.
  const facts = { ...previous.facts };
  for (const key of ANSWER_KEYS) {
    const value = current[key];
    if (typeof value !== 'string' || value.trim() === '') continue;
    const fact = facts[key];
    const was = typeof fact === 'string' ? fact : fact?.value;
    if (was === value) continue;
    facts[key] = { value, source: typeof fact === 'object' ? fact.source : null };
  }

  try {
    writeState(projectRoot, {
      version: previous.version,
      setUp: previous.setUp,
      read: previous.read,
      agents: previous.agents,
      facts,
      answers: current,
      // **The rendered record follows the answers.** It is what the kit
      // last wrote, and the answers it holds are now what the kit
      // believes — so the two agree, and the next run sees no edit.
      rendered_answers: { ...previous.rendered_answers, ...current },
    });
  } catch {
    return false;
  }
  return true;
}

export function writeState(projectRoot, state) {
  const file = stateFilePath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });

  const facts = state.facts ?? {};
  const factKeys = Object.keys(facts).sort();
  const answerKeys = Object.keys(state.answers ?? {}).sort();
  const parts = state.parts ?? [];
  const agents = Array.isArray(state.agents) ? state.agents : [];

  const out = [];
  out.push('---');
  out.push(yamlBlock(state));
  out.push('---');
  out.push('');
  out.push('# Luros');
  out.push('');
  out.push('What Luros knows about this project.');
  out.push('');
  out.push('**The facts in the frontmatter are what a reader found.** They are saved here');
  out.push('so that the next setup does not have to ask a model to read the project');
  out.push('again — reading it takes a minute or two, and the answer does not change.');
  out.push('Edit them and the kit reads your edits. Delete the file and the project is');
  out.push('read again.');
  out.push('');

  if (factKeys.length > 0) {
    out.push('## What a reader found');
    out.push('');
    out.push('| | | |');
    out.push('|---|---|---|');
    for (const key of factKeys) {
      out.push(factRow(FACT_LABELS[key] ?? key, facts[key]));
    }
    out.push('');
  }

  if (answerKeys.length > 0) {
    out.push('## The answers');
    out.push('');
    out.push('| | |');
    out.push('|---|---|');
    for (const key of answerKeys) {
      const value = state.answers[key];
      out.push(`| **${ANSWER_LABELS[key] ?? key}** | ${value === '' || value === undefined || value === null ? '—' : value} |`);
    }
    out.push('');
  }

  out.push('## The state');
  out.push('');
  out.push(`- **Kit**: ${state.version ?? '—'}`);
  if (state.setUp) out.push(`- **Set up**: ${state.setUp}`);
  if (state.read && state.read.by) {
    const when = state.read.on ? `, on ${state.read.on}` : '';
    const took = state.read.took ? `, in ${state.read.took}s` : '';
    out.push(`- **Read**: ${state.read.by}${when}${took}`);
  }
  if (parts.length > 0) out.push(`- **Installed**: ${parts.join(', ')}`);
  if (agents.length > 0) {
    out.push(`- **The project needs**: ${agents.map((key) => `\`${key}\``).join(', ')}`);
  }
  out.push('');

  writeFileSync(file, out.join('\n'), 'utf8');
  return file;
}
