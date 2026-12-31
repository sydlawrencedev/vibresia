/**
 * What a HUD's reader has to do, and the one line that says how the module
 * is doing.
 *
 * **"Nothing is waiting for you" has to be true.** The approval queue only
 * counts formal approval requests, and most of what a module needs from a
 * person is not one: a decision a report asks for, a post that is due, a
 * routine that keeps failing, a report that has never been written. This
 * file gathers all of them into one list, so the gate panel says what is
 * actually waiting, and the brief at the top of the page says it in a
 * sentence.
 *
 * **Pure.** It reads the parts of the model that were already built and
 * nothing else, so it adds no file the page can reach.
 */

/** How many items the page is sent. `total` still counts all of them. */
export const ATTENTION_LIMIT = 30;

/** Longest title sent, in characters. */
const MAX_TITLE = 120;

/** Longest detail sent, in characters. */
const MAX_DETAIL = 700;

/** How many posts due soon are listed one by one. */
const MAX_DUE_POSTS = 4;

/**
 * The section titles that ask a person for something.
 *
 * **A standing decision or a hand-off is not an ask.** They record what was
 * already decided, or what was passed to another agent, so they stay out.
 */
const ASKS = /what a person has to decide|needs a person|what needs a person|for a person to decide|for a person\b|a person'?s decision|decisions? (?:needed|for you|for the (?:founder|owner))|what you (?:have|need) to (?:do|decide)/i;

/** The order the kinds are listed in: what is broken first, then what is due. */
/**
 * The order the kinds are listed in. **The reader's own asks first**: what
 * only they can set up, approve, publish or decide. A routine that failed is
 * Luros's to put right, so it comes last, in its own group, and is not
 * counted as something the reader has to do.
 */
const KIND_ORDER = ['setup', 'approve', 'publish', 'decide', 'fix'];

/** Markdown reduced to the words. */
export function plainText(markdown) {
  return String(markdown ?? '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/(^|[\s(])\*([^*\n]+)\*/g, '$1$2')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Jargon a report may use, said in plain words on the page.
 *
 * **A report is written for the agents that read it.** The reader of a HUD
 * has never met the phrase "the person's event contract", so the page says
 * what it means rather than showing the words and hoping.
 *
 * The list is plain pairs, not patterns, so the page and the model can
 * carry the same words: the page draws a report, and it has to say them in
 * the same way the asks do.
 */
export const PLAIN_WORDS = Object.freeze([
  { from: 'the person who is brought', to: 'the person a referral brings in' },
  { from: 'event contract', to: 'the events the tracker records' },
  { from: 'INVESTIGATE', to: 'INVESTIGATE (not enough data to act on yet)', exact: true },
]);

/** Jargon said in plain words. */
export function plainWords(text) {
  let value = String(text ?? '');
  for (const word of PLAIN_WORDS) {
    const pattern = new RegExp(word.from.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), word.exact ? 'g' : 'gi');
    value = value.replace(pattern, word.to);
  }
  return value;
}

/**
 * Asks that are about Luros itself rather than about the reader's business.
 *
 * **Luros's own work is not the reader's to do.** A report may ask for a
 * change to a Luros module, to the kit's own store listing or to a file in
 * the kit. Those are Luros's to put right, so they sit in their own group
 * and are not counted as something waiting for the reader.
 *
 * **The title decides, and the detail only confirms.** A report's detail
 * quotes the whole report, so a path or a module name in it may have
 * nothing to do with the ask. An ask is Luros's own when its own title
 * says so, or when its title is about a listing and its detail names the
 * kit's own store artefacts.
 */
const LUROS_OWN_TITLE = [
  /\bluros-[a-z][a-z-]*\b/,
  /\bluros(?:'s|s')\b/i,
  /\bknown limitation\b/i,
  /\bthe kit\b/i,
];

/** A listing ask whose detail names the kit's own store artefacts. */
const LUROS_OWN_LISTING_TITLE = /listing|pricing|price|licen[cs]e/i;

/** The artefacts a kit's own store listing is made of. */
const LUROS_OWN_LISTING_DETAIL = /\blicen[cs]e note\b|\bproduct facts\b|\bthe store'?s (?:line|listing|page)\b|\bthe kit\b/i;

/**
 * Whether an ask is about Luros itself.
 *
 * @param {object} ask the ask, with its title and detail
 * @returns {boolean}
 */
export function isLurosOwn(ask) {
  const title = String(ask?.title ?? '');
  const detail = String(ask?.detail ?? '');
  if (LUROS_OWN_TITLE.some((pattern) => pattern.test(title))) return true;
  return LUROS_OWN_LISTING_TITLE.test(title) && LUROS_OWN_LISTING_DETAIL.test(detail);
}

/**
 * Which asks come first.
 *
 * **Seventeen asks with no order are seventeen asks nobody works through.**
 * A setup answer, an approval or a post that is due holds other work up, so
 * it comes first; a decision the reports ask for comes after.
 *
 * @param {object} item an ask
 * @returns {'first'|'later'}
 */
export function priorityOf(item) {
  if (item?.kind === 'publish' || item?.kind === 'approve' || item?.kind === 'setup') return 'first';
  const text = `${item?.title ?? ''} ${item?.detail ?? ''}`;
  return /\b(first|blocks?|blocking|urgent|before anything else)\b/i.test(text) ? 'first' : 'later';
}

function clip(text, limit) {
  const value = String(text ?? '').trim();
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}

/** The first sentence of some words. */
function firstSentence(text) {
  const value = plainText(text);
  const match = /^(.+?[.!?])(?:\s|$)/.exec(value);
  return match ? match[1] : value;
}

/** An item's title: its first bold phrase, or its first sentence. */
function titleOf(markdown) {
  const bold = /\*\*(.+?)\*\*/.exec(markdown);
  let title = bold ? plainText(bold[1]) : firstSentence(markdown);
  title = title.replace(/[.:;,]\s*$/, '');
  // **A lead of two or three words says nothing alone.** "The decision" or
  // "The mail secret" takes the next sentence with it.
  if (bold && title.split(/\s+/).length <= 3) {
    const rest = firstSentence(String(markdown).slice(bold.index + bold[0].length)).replace(/[.:;,]\s*$/, '');
    if (rest) title = `${title}: ${rest}`;
  }
  return clip(plainWords(title), MAX_TITLE);
}

/**
 * The separate asks in one section of a report.
 *
 * **A list is a list of asks.** Numbered and bulleted items each become
 * one, and so does each row of a table (its first cell is the ask, the
 * rest is why). A section with neither is one ask, titled by its first
 * sentence. The section ends at the next heading.
 *
 * @param {string} text the section's markdown
 * @returns {{title: string, detail: string}[]}
 */
export function decisionItems(text) {
  const body = String(text ?? '').split(/^#{1,6} /m)[0];
  const lines = body.split('\n');
  const items = [];
  let current = null;
  let tableHeader = true;
  const flush = () => {
    if (current !== null && plainText(current) !== '') items.push(current);
    current = null;
  };
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('|')) {
      flush();
      if (/^\|[\s:|-]+\|$/.test(trimmed)) continue;
      if (tableHeader) { tableHeader = false; continue; }
      const cells = trimmed.replace(/^\||\|$/g, '').split('|').map((cell) => cell.trim());
      if (cells[0]) items.push({ title: cells[0], rest: cells.slice(1).filter(Boolean).join(' — ') });
      continue;
    }
    tableHeader = true;
    const item = /^\s*(?:\d+[.)]|[-*])\s+(.*)$/.exec(line);
    if (item) {
      flush();
      current = item[1];
    } else if (current !== null && trimmed !== '' && /^\s/.test(line)) {
      current += `\n${trimmed}`;
    } else if (current !== null && trimmed !== '' && !/^\s/.test(line)) {
      flush();
    } else if (current !== null && trimmed === '') {
      // A blank line may sit between items; the next line decides.
    }
  }
  flush();
  const asks = items.map((item) => (typeof item === 'string'
    ? { title: titleOf(item), detail: clip(plainWords(plainText(item)), MAX_DETAIL), markdown: clip(item, 3000) }
    : { title: titleOf(item.title), detail: clip(plainWords(plainText(`${item.title}. ${item.rest}`)), MAX_DETAIL), markdown: clip(`${item.title}. ${item.rest}`, 3000) }));
  if (asks.length > 0) return asks.filter((ask) => ask.title !== '');
  const prose = plainText(body);
  return prose === '' ? [] : [{ title: clip(plainWords(firstSentence(body).replace(/[.:]\s*$/, '')), MAX_TITLE), detail: clip(plainWords(prose), MAX_DETAIL), markdown: clip(body.trim(), 3000) }];
}

/** Whether a section title asks a person for something. */
export function isAsk(title) {
  return ASKS.test(String(title ?? ''));
}

/** A date the page can print, such as "Mon 21 Dec". */
export function shortDate(iso) {
  const date = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', timeZone: 'UTC' });
}

/**
 * Everything a module's reader has to do, most urgent first.
 *
 * @param {object} parts
 * @param {Array<object>} [parts.routines] the routines panel's items
 * @param {object} [parts.approvals] the approvals panel
 * @param {object} [parts.artifacts] the module's report panels
 * @param {object} [parts.content] the social module's posts and reports
 * @param {object} [parts.retention] the lifecycle module's retention
 * @param {(found: Array<object>) => Array<object>} [parts.extra] the module's own waiting work
 * @returns {{total: number, counts: Record<string, number>, items: Array<object>}}
 */
export function moduleAttention({ routines = [], approvals = null, artifacts = null, content = null, retention = null, setup = null, questions = {}, extra = null } = {}) {
  const items = [];
  const ran = new Set((Array.isArray(routines) ? routines : []).filter((routine) => routine.last_run_id).map((routine) => routine.name));
  for (const routine of Array.isArray(routines) ? routines : []) {
    if (routine.last_status !== 'failed') continue;
    const label = routine.title || routine.name;
    const detail = routine.failure?.plain || routine.failure?.headline || 'The run failed. Open it to see why.';
    items.push({
      kind: 'fix',
      title: `${label} failed on its last run`,
      detail,
      source: label,
      date: routine.last_run_at ? String(routine.last_run_at).slice(0, 10) : null,
      routine: routine.name,
      run_id: routine.last_run_id ?? null,
      how: howToFix(routine.name, label, routine.failure ?? null, detail),
    });
  }
  for (const approval of Array.isArray(approvals?.items) ? approvals.items : []) {
    const title = clip(approval.title, MAX_TITLE);
    items.push({
      kind: 'approve',
      title,
      detail: [approval.action ? `The action is ${approval.action}.` : null, approval.target ? `It applies to ${approval.target}.` : null].filter(Boolean).join(' ') || 'A routine asked for your approval before it changes anything.',
      source: approval.routine ?? null,
      date: approval.requested_at ? String(approval.requested_at).slice(0, 10) : null,
      routine: approval.routine ?? null,
      run_id: approval.run_id ?? null,
      how: howToApprove(approval.id ?? null, title, approval.run_id ?? null),
    });
  }
  const posts = Array.isArray(content?.posts) ? content.posts : [];
  const calendar = content?.calendar?.path ?? null;
  const due = posts.map((post, index) => ({ post, index })).filter(({ post }) => post.when === 'soon');
  for (const { post, index } of due.slice(0, MAX_DUE_POSTS)) {
    items.push({
      kind: 'publish',
      title: `Publish “${clip(plainText(post.title), 70)}” on ${post.channel}`,
      detail: `Due ${post.date ? shortDate(post.date) : post.day}. Luros drafted it; a person publishes it.${post.checks?.length ? ` Check first: ${post.checks[0]}` : ''}`,
      source: post.channel,
      date: post.date ?? null,
      post: index,
      how: howToPublish(post, index, calendar),
    });
  }
  if (due.length > MAX_DUE_POSTS) {
    items.push({
      kind: 'publish', title: `${due.length - MAX_DUE_POSTS} more posts are due this week`, detail: 'Open the list to read and publish them one by one.', source: 'Social', date: null, post: null,
      how: { steps: ['Open the list of posts due this week.', 'Open each post: it has the words to paste, the checks to make, and a button that opens the channel.'], prompt: null, actions: [{ kind: 'posts', when: 'soon', label: 'OPEN THE POSTS DUE THIS WEEK' }] },
    });
  }
  const overdue = posts.filter((post) => post.when === 'overdue');
  if (overdue.length > 0) {
    items.push({
      kind: 'publish',
      title: `${overdue.length} older ${overdue.length === 1 ? 'draft was' : 'drafts were'} never published`,
      detail: 'Their dates have passed and nothing says they went out. Publish them late, mark them as published in the calendar, or drop them.',
      source: 'Social',
      date: null,
      post: null,
      overdue: true,
      how: {
        steps: [
          'Open the list of overdue posts.',
          'For each one, choose: publish it late, mark it as published because it already went out, or drop it.',
          'Paste the prompt into your AI tool in this project. It goes through them with you and updates the calendar, so the next social week starts from the truth.',
        ],
        prompt: `In the Luros social calendar${calendar ? ` (${calendar})` : ''}, go through the ${overdue.length} posts whose dates have passed and are not marked published. For each one, ask me whether it already went out, should go out late (and when), or should be dropped, then update the calendar to match.`,
        options: [
          { label: 'Drop them all', prompt: `In the Luros social calendar${calendar ? ` (${calendar})` : ''}, mark every post whose date has passed and is not published as dropped, so the calendar starts from this week. Do not delete the drafts.` },
          { label: 'Some went out: go through them with me', prompt: `In the Luros social calendar${calendar ? ` (${calendar})` : ''}, go through the ${overdue.length} posts whose dates have passed and are not marked published, one at a time. For each, ask me whether it went out (mark it published with the date I give), should go out late (give it a new date), or should be dropped.` },
        ],
        actions: [{ kind: 'posts', when: 'overdue', label: 'OPEN THE OVERDUE POSTS' }],
      },
    });
  }
  const seen = new Map();
  const asks = [];
  const reports = [];
  for (const panel of Array.isArray(artifacts?.panels) ? artifacts.panels : []) {
    (panel.documents ?? []).forEach((doc, index) => reports.push({ label: doc.label, path: doc.path ?? null, date: doc.date ?? null, sections: doc.sections ?? [], ref: { panel: panel.id, doc: index } }));
  }
  (Array.isArray(content?.reports) ? content.reports : []).forEach((report, index) => {
    if (/decision/i.test(report.title)) reports.push({ label: report.title.replace(/\s*·.*$/, ''), path: report.path ?? null, date: report.date ?? null, sections: [{ title: 'What needs a person', text: report.text ?? '' }], ref: { report: index } });
  });
  const notes = [];
  const missing = new Set();
  for (const report of reports) {
    for (const section of report.sections) {
      // **A setup answer the report says is missing is an ask of its own.**
      for (const match of String(section.text).matchAll(/`([a-z][a-z0-9_]{2,40})`\s*(?::|reads|is)?\s*(?:no answer|"unknown"|unset)\b/gi)) missing.add(match[1]);
      if (!isAsk(section.title)) continue;
      // **A heading that is itself the ask**: "llms.txt tells every agent
      // it may email the founder — a person's decision".
      const headed = /^(?:\d+[a-z]?\.\s*)?(.+?)\s+[—-]+\s+.*a person'?s decision/i.exec(section.title);
      const found = headed ? [{ title: clip(plainText(headed[1]), MAX_TITLE), detail: clip(plainText(section.text), MAX_DETAIL), markdown: clip(section.text, 3000) }] : decisionItems(section.text);
      for (const ask of found) {
        // **One ask, however many reports repeat it.** A review and its
        // action list often carry the same decisions; the ask is listed once
        // and remembers every report it appeared in, so each panel can count
        // the decisions its own reports hold.
        const key = ask.title.toLowerCase();
        if (seen.has(key)) {
          const first = seen.get(key);
          if (!first.sources.includes(report.label)) first.sources.push(report.label);
          continue;
        }
        const related = relatedSections(ask, report.sections);
        const item = {
          kind: 'decide', title: ask.title, detail: ask.detail, source: report.label, sources: [report.label], date: report.date,
          markdown: ask.markdown ?? null,
          related,
          report: report.ref ? { ...report.ref, label: report.label, path: report.path } : null,
          recommendation: recommendationIn([ask.markdown, ...related.map((part) => part.text)].join('\n')),
          // **An ask about Luros itself is Luros's to do.** It is kept, and
          // it is not counted as something waiting for the reader.
          luros_own: isLurosOwn(ask),
          how: howToDecide(ask, report),
        };
        seen.set(key, item);
        // **A note between agents is not the reader's to do.** It is kept,
        // folded under the list, and not counted.
        const note = noteReason(ask, content);
        if (note) notes.push({ ...item, kind: 'note', note });
        else asks.push(item);
      }
    }
  }
  // **A missing setup answer is asked for once**, as a setup question, not
  // again as a decision that names it.
  items.push(...asks.filter((ask) => ![...missing].some((id) => ask.title.includes(id))));
  for (const id of missing) {
    const question = questions[id] ?? null;
    items.push({
      kind: 'setup',
      title: question ? `Answer a setup question: ${question.prompt.replace(/\?$/, '')}` : `Answer the ${id} setup question`,
      detail: `${question?.help ? `${question.help} ` : ''}A report says this answer is missing, so the routine that needs it has been working without it.`,
      source: 'Setup',
      date: null,
      how: {
        steps: [
          'Decide the answer. If you do not have one yet, say so: the routine will keep working without it and stop asking.',
          'Paste the prompt into your AI tool in this project, with your answer at the end. It records the answer where Luros reads its setup.',
          'The next run of the routine uses it.',
        ],
        prompt: `Record my answer to the Luros setup question ${id}${question ? ` (“${question.prompt}”)` : ''} where Luros keeps this project's answers. My answer: `,
        actions: [],
      },
    });
  }
  for (const check of Array.isArray(setup?.checks) ? setup.checks : []) {
    if (check.state !== 'attention') continue;
    items.push({
      kind: 'setup',
      title: `${check.label} needs setting up`,
      detail: check.detail,
      source: 'Setup',
      date: null,
      how: {
        steps: [
          'Press OPEN SETUP to see every check, and FIX IT where Luros can repair it on this computer.',
          `If ${check.label} still needs you, paste the prompt into your AI tool in this project. It walks you through connecting it, including anything you must sign in to yourself.`,
          'The setup chip at the bottom of the page turns green when it is done.',
        ],
        prompt: `Help me connect ${check.label} to Luros for this project. The HUD says: ${check.detail} Walk me through it step by step, do the parts you can, and tell me exactly where I need to sign in or click.`,
        actions: [{ kind: 'setup', label: 'OPEN SETUP' }],
      },
    });
  }
  for (const panel of Array.isArray(artifacts?.panels) ? artifacts.panels : []) {
    // **Retention has its own ask**, below, because what it needs is a
    // choice of source rather than a report.
    if (panel.id === 'lifecycle-heatmap' && retention) continue;
    const documents = panel.documents ?? [];
    if (documents.length === 0 || !documents.every((doc) => doc.unavailable && !doc.sections?.length)) continue;
    const names = documents.map((doc) => doc.label).join(' and ');
    items.push({
      kind: 'setup',
      title: `${names} ${documents.length === 1 ? 'has' : 'have'} not been written yet`,
      detail: `${names} ${documents.length === 1 ? 'does' : 'do'} not exist yet, so this panel is empty. It is written with you, not by a scheduled run.`,
      source: names,
      date: null,
      how: {
        steps: [
          `The ${names} is where this panel reads from, and it does not exist yet.`,
          'Paste the prompt into your AI tool in this project. It writes it with you, asking only what it cannot find in the project.',
          'The panel fills the next time the HUD refreshes.',
        ],
        prompt: `In Luros, write the ${names.toLowerCase()} for this project with me. It belongs at ${documents.map((doc) => doc.path).filter(Boolean).join(' and ')}. Ask me only what you cannot find in the project.`,
        actions: [],
      },
    });
  }
  if (retention && (retention.unavailable || !Array.isArray(retention.cohorts) || retention.cohorts.length === 0)) {
    const chosen = retention.source && retention.source !== 'none';
    items.push({
      kind: 'setup',
      title: chosen ? 'Retention could not be read yet' : 'Choose where retention comes from',
      detail: retention.unavailable || 'The retention source returned no customers.',
      source: 'Retention',
      date: null,
      routine: 'customer-journey-review',
      how: {
        steps: chosen ? [
          `The source is ${retention.source}. ${retention.unavailable || ''}`.trim(),
          ran.has('customer-journey-review') ? 'Press RUN THE JOURNEY REVIEW. It reads retention first, then writes its review.' : 'The customer journey review reads it on its next run.',
          'If it still cannot be read, paste the prompt into your AI tool. It checks the source and the answers that go with it.',
        ] : [
          'Choose where retention comes from. SkillsVault, if you sell on SkillsVault: your publisher customer list already has each licence’s start and last use. Otherwise a file you export from your product analytics, billing or CRM, with a start date and a last-active date per customer.',
          'Paste the prompt into your AI tool in this project. It asks you which, and sets it up.',
          'The retention panel fills after the customer journey review next runs, or straight away if the AI tool runs the reader.',
        ],
        prompt: chosen
          ? `Luros could not read retention for the lifecycle module (source: ${retention.source}): ${retention.unavailable || 'no customers came back'}. Check the retention answers and the credentials they need, then run node scripts/retention.mjs and show me the table.`
          : 'Set up retention for the Luros lifecycle module. Ask me where it should come from: SkillsVault (my publisher customer list, with SKILLSVAULT_PUBLISHER_TOKEN in .env), a CSV or JSON file I export with a start date and a last-active date per customer, or not yet. Set retention_source and the answers that go with it, then run node scripts/retention.mjs and show me the table.',
        actions: ran.has('customer-journey-review') ? [{ kind: 'retry', routine: 'customer-journey-review', label: 'RUN THE JOURNEY REVIEW' }] : [],
      },
    });
  }
  items.sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind));
  for (const item of items) {
    // **Two groups: the reader's work, and Luros's own.** A failed routine
    // and a change to Luros itself are both Luros's to put right, and
    // neither is counted as something the reader has to do.
    item.group = item.kind === 'fix' || item.luros_own ? 'luros' : 'you';
    item.priority = priorityOf(item);
  }
  // **What the module's own panels say is waiting.** The gate counts the
  // reader's own work, and a module knows its own gaps: a partner email
  // drafted and waiting, a page type with readers and no conversions. The
  // page shows those, so the gate has to say them too — otherwise it says
  // "nothing needs you" beside a panel that says something does.
  if (typeof extra === 'function') {
    const found = items.filter((item) => item.group !== 'luros');
    for (const ask of extra(found) ?? []) {
      if (!ask || typeof ask.title !== 'string' || ask.title === '') continue;
      items.push({ kind: 'decide', source: ask.source ?? 'Setup', date: null, group: 'you', priority: priorityOf(ask), ...ask });
    }
  }
  const counts = Object.fromEntries(KIND_ORDER.map((kind) => [kind, items.filter((item) => item.kind === kind).length]));
  return {
    total: items.filter((item) => item.group === 'you').length,
    platform: counts.fix,
    luros_own: items.filter((item) => item.luros_own).length,
    counts,
    items: items.slice(0, ATTENTION_LIMIT),
    notes: notes.slice(0, ATTENTION_LIMIT),
    missing: [...missing],
  };
}

/**
 * Why an ask is a note between agents rather than the reader's to do, or null.
 *
 * **The reports write to each other as well as to the founder.** An item
 * handed to another agent, a statement that something still stands, or a
 * post that the posts list already asks for, is kept for reading and not
 * counted as something the reader has to do.
 */
export function noteReason(ask, content = null) {
  const text = `${ask.title} ${ask.markdown ?? ask.detail ?? ''}`;
  if (/^publish\b/i.test(ask.title) && Array.isArray(content?.posts) && content.posts.length) return 'The posts to publish are listed one by one above.';
  if (/handed to `?[a-z-]+`?|not this routine'?s|for the \w+ time\b/i.test(text)) return 'Handed to another part of Luros to act on.';
  if (/^(?:nothing on|the .+ still appl|one inbox|the .+ stays|no change)/i.test(ask.title)) return 'A note on what stands, with nothing to do.';
  return null;
}

/** The sections an ask points at, such as "the two drafts in section 4". */
export function relatedSections(ask, sections) {
  const refs = [...String(`${ask.title} ${ask.markdown ?? ''}`).matchAll(/\bsections?\s+(\d+(?:\.\d+)?[a-z]?)/gi)].map((match) => match[1]);
  const out = [];
  const list = sections ?? [];
  const numberOf = (section) => /^(\d+(?:\.\d+)*[a-z]?)[.\s]/.exec(String(section?.title ?? ''))?.[1] ?? null;
  for (const ref of [...new Set(refs)].slice(0, 3)) {
    // **The section with the sub-sections under it is the one meant.** A
    // report can number a candidate "4." inside section 3 as well.
    const exact = list.map((section, index) => ({ section, index })).filter(({ section }) => numberOf(section) === ref);
    const parent = exact.find(({ index }) => String(numberOf(list[index + 1]) ?? '').startsWith(`${ref}.`)) ?? exact[0];
    if (!parent) continue;
    out.push({ title: parent.section.title, text: clip(parent.section.text, 6000) });
    for (let index = parent.index + 1; index < list.length && String(numberOf(list[index]) ?? '').startsWith(`${ref}.`); index += 1) {
      out.push({ title: list[index].title, text: clip(list[index].text, 6000) });
    }
  }
  return out.slice(0, 6);
}

/** The sentence a report recommends, if it says one. */
export function recommendationIn(markdown) {
  // **A quoted message is not the report speaking**: a drafted email that
  // says "a product we recommend" recommends nothing to the reader.
  const own = String(markdown ?? '').split('\n').filter((line) => !/^\s*>/.test(line)).join('\n');
  const sentences = plainText(own).split(/(?<=[.!?])\s+/);
  const found = sentences.find((sentence) => /^(?:recommendation\b|(?:we|i|this (?:review|report|run)|the (?:review|report|run|routine)) (?:recommends?|suggests?)\b)|\bthe (?:better|right|safer) (?:call|choice|option) is\b/i.test(sentence));
  return found ? clip(found, 300) : null;
}

/**
 * The answers a decision offers, read from its own words.
 *
 * "Send, or do not send, the drafts" is Send or Do not send; "whether A,
 * or whether B" is A, B or neither; "whether A" is yes or no. A question
 * with no shape of its own has no options and takes a written answer.
 */
export function askOptions(title) {
  const text = String(title ?? '').replace(/[.?]$/, '');
  let match = /^(.+?):?\s+(?:\w+\s+)?or not$/i.exec(text);
  if (match) return [`Yes: ${match[1]}`, 'No'];
  match = /^(\w+),? or do not \1\b,?\s*(.*)$/i.exec(text);
  if (match) return [`${match[1]} ${match[2]}`.trim(), `Do not ${match[1].toLowerCase()} ${match[2]}`.trim()];
  match = /^(?:decide )?whether (.+?),? or whether (.+)$/i.exec(text);
  if (match) return [match[1], match[2], 'Neither, for now'];
  match = /^(?:decide )?whether (.+)$/i.exec(text);
  if (match) return [`Yes: ${match[1]}`, `No: leave it as it is`];
  match = /^(.+?),? or (.+)$/i.exec(text);
  if (match && !/^(decide )?(what|which|who|how)\b/i.test(text)) return [match[1], match[2]];
  return [];
}

/*
 * **How each ask is done.** Every item the reader is asked to act on says
 * how: numbered steps in plain words, the buttons that do what the page can
 * do on this computer, and a prompt for the AI tool for the rest. The page
 * itself only reads and re-runs routines; anything that changes the
 * project goes through the AI tool, and through a pull request.
 */

/**
 * How a failed routine is put right.
 *
 * **Run it again only when that can work.** A run that a rule stopped
 * stops in the same place next time, so the fix comes first and the rerun
 * after; a one-off failure is worth running again straight away.
 *
 * **The prompt is the main action when a rerun cannot work.** A big pink
 * button that says "run it again", under a line saying not to press it, is
 * the page arguing with itself. The copy prompt is what actually fixes it,
 * so it comes first, and the rerun waits.
 */
function howToFix(routine, label, failure, detail) {
  const prompt = failure?.ask || `Fix the ${routine} routine in Luros. Its last run failed: ${detail}`;
  const why = { kind: 'why', routine, label: `WHY ${label.toUpperCase()} FAILED` };
  if (failure && failure.retry_helps === false) {
    const hand = failure.by_hand
      ? ' One part of it is yours to do by hand: the AI tool will tell you exactly what, and why Luros will not do it for you.'
      : '';
    return {
      steps: [
        `Running it again would stop in the same place, so fix it first.${hand}`,
        'Copy the prompt below into your AI tool in this project. It names every cause and the fix, and makes the change in a pull request for you to review.',
        'When it is fixed, press RUN IT AGAIN, or wait for the routine’s next scheduled run.',
      ],
      causes: failure.causes ?? [],
      prompt,
      actions: [why, { kind: 'retry', routine, label: 'RUN IT AGAIN, AFTER THE FIX', primary: false }],
    };
  }
  return {
    steps: [
      'Press RUN IT AGAIN. It may have been a one-off, and it runs on this computer. The routine still asks you before it changes anything.',
      'Most runs take 10 to 30 minutes. This page refreshes by itself, and the row turns green when the run completes.',
      'If it fails the same way, copy the prompt below into your AI tool in this project. It reads why the run stopped and fixes the routine’s setup.',
    ],
    causes: failure?.causes ?? [],
    prompt,
    actions: [{ kind: 'retry', routine, label: 'RUN IT AGAIN' }, why],
  };
}

/** How a request for approval is answered. */
function howToApprove(id, title, runId) {
  const ref = id ? ` ${id}` : '';
  return {
    steps: [
      'Read what the routine wants to do. The run that asked is one click away.',
      id ? `Approve it with the prompt below, or in a terminal in this project: luros govern approve${ref} (or luros govern reject${ref}).` : 'Approve or refuse it with the prompt below.',
      'The routine carries on the next time it runs. Every change it makes still goes into a pull request for you to merge.',
    ],
    prompt: `Show me what Luros request${ref} (“${title}”) will change, then ask me whether to approve it or reject it, and record my answer with luros govern.`,
    actions: runId ? [{ kind: 'run', run_id: runId, label: 'READ THE RUN THAT ASKED' }] : [],
  };
}

/** How a drafted post goes out. */
function howToPublish(post, index, calendar = null) {
  return {
    steps: [
      'Open the post and press COPY.',
      'Make the checks listed under it. They are the things only a person can confirm on the day.',
      `Press OPEN ${String(post.channel).toUpperCase()} and paste it, or post it from the app.`,
      'Tell Luros it went out, with the prompt below, so the calendar says so and next week’s review counts it.',
    ],
    prompt: `Mark the ${post.channel} post “${plainText(post.title)}”${post.date ? `, due ${shortDate(post.date)},` : ''} as published in the Luros social calendar${calendar ? ` (${calendar})` : ''}. It went out on: `,
    actions: [{ kind: 'post', post: index, label: 'OPEN THE POST' }],
  };
}

/**
 * How a report's ask is done.
 *
 * **A question and a task are done differently.** "Whether to send the
 * drafts" needs an answer, so it offers the answers it names, each a prompt
 * that records it; "Claim G2 and Capterra" needs doing, and the AI tool
 * does what it can and says what only the reader can do. Both offer a
 * prompt that explains the ask in plain words first, because a report
 * written for the agents is not always written for the reader.
 */
function howToDecide(ask, report) {
  const options = askOptions(ask.title);
  const question = options.length > 0 || /^(whether|decide|which|what|who|how|should|is |are |do |does )/i.test(ask.title) || /\?$/.test(ask.title);
  const where = report.path ? ` (${report.path})` : '';
  const explain = `Explain this Luros ask to me in plain words: “${ask.title}”. It comes from the ${report.label} report${where}. Tell me what it means for my business, what my options are and what each would change, and recommend one.`;
  if (question) {
    return {
      steps: [
        'Read what the report says, above, and anything it points to. If it is not clear, copy the EXPLAIN prompt into your AI tool first.',
        options.length ? 'Choose an answer below. Each one copies a prompt that records your choice.' : 'Decide your answer. Nothing changes until you do.',
        'Paste the prompt into your AI tool in this project. It records the decision and makes any change it needs in a pull request for you to review.',
        ...(/\bsend\b/i.test(ask.title) ? ['If you choose to send: copy each message with its COPY THIS MESSAGE button and send it from your own email to the address shown. Luros never sends a message for you.'] : []),
        'The next run of the report reads your decision and stops asking.',
      ],
      options: options.map((option) => ({ label: option, prompt: `In Luros, record my decision on “${ask.title}”, which the ${report.label} report${where} asks for. My decision: ${option}. Then make any change it needs, in a pull request for me to review.` })),
      prompt: `In Luros, record my decision on “${ask.title}”, which the ${report.label} report${where} asks for. My decision: `,
      explain,
      actions: report.ref ? [{ kind: 'report', label: 'OPEN THE FULL REPORT' }] : [],
    };
  }
  return {
    steps: [
      'Read what the report asks for, above, and anything it points to. If it is not clear, copy the EXPLAIN prompt into your AI tool first.',
      'Paste the DO IT prompt into your AI tool in this project. It does the parts it can, prepares the rest, and tells you exactly what only you can do, such as signing in somewhere or pressing send.',
      'When it is done, the next run of the report sees it and stops asking.',
    ],
    prompt: `Help me do this for Luros: ${ask.title}. The ${report.label} report${where} says: ${ask.detail} Do the parts you can do for me, tell me exactly what I have to do myself, and note in the report when it is done.`,
    explain,
    actions: report.ref ? [{ kind: 'report', label: 'OPEN THE FULL REPORT' }] : [],
  };
}

