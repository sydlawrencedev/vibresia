/**
 * Why a run failed, and what to do about it (#431).
 *
 * **A failed run is a sentence, not a status word.** "failed" on its own
 * tells a customer nothing they can act on, and the reason is already on
 * the computer: the runner writes a receipt for every run it does, and the
 * receipt says what was refused, which rule refused it, and what the run
 * was trying to do at the time.
 *
 * **The receipt is the truth; the ledger is the index.** The run ledger
 * says a run failed and why it was stopped (`unapproved`, `routine_blocked`),
 * but it holds no detail. The receipt in `.luros/runs/` holds the detail:
 * the boundary violations, each with its rule and its own words. The two
 * are read together, and the receipt wins wherever they disagree.
 *
 * **A rule becomes a fix.** Every rule the runner can refuse a run for has
 * one plain explanation and one thing to do about it, so the page can say
 * "here is what happened, here is what to change" rather than a list of
 * machine words. The rules this file does not know about are still shown,
 * as themselves, with no invented fix.
 *
 * **A receipt can be enormous.** One run's boundary violations can run to
 * half a megabyte of text, and a page that sends all of it is a page that
 * hangs. So the detail is counted, the rules are grouped, and only a few
 * examples of each are sent.
 */

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

/**
 * The rules a runner's boundary can stop a run for.
 *
 * **Each one is a thing a person can change.** A rule with no fix is a
 * dead end, and a dead end is what the HUD used to show: "failed".
 */
export const BOUNDARY_RULES = Object.freeze({
  host_not_allowlisted: {
    say: 'it tried to reach a website this project has not allowed',
    what: 'The routine reached a host the project has not allowed.',
    fix: 'Allow that host for this routine, or point the routine at a source it is allowed to reach.',
  },
  outside_project_root: {
    say: 'it tried to write outside your project',
    what: 'The routine wrote outside the project folder.',
    fix: 'Everything a routine writes belongs inside the project. A scratch file goes under the project\'s own folder.',
  },
  control_path: {
    say: 'it tried to change your project\'s own settings files',
    what: 'The routine changed a file that controls the project itself.',
    fix: 'A routine does not change the project\'s own control files. That part is done by hand.',
  },
  forbidden_control_path: {
    say: 'it tried to change files it is not allowed to touch',
    what: 'The routine changed a protected path that is not one of its declared outputs.',
    fix: 'A routine may only write to the folders it declares. Declare the folder, or move the work into one it declares.',
  },
  unsafe_write_path: {
    say: 'it tried to write somewhere it is not allowed to',
    what: 'The routine tried to write somewhere it may not write.',
    fix: 'Write inside the project, in a folder the routine declares as its output.',
  },
  outside_allowed_roots: {
    say: 'it tried to change files outside its own folders',
    what: 'The routine changed a file outside the folders it is allowed to write in.',
    fix: 'Widen the routine\'s declared outputs, or keep the change inside the ones it has.',
  },
});

/**
 * The codes a run can be stopped with before it starts, and what each one
 * means for the person reading it.
 */
export const GOVERNANCE_CODES = Object.freeze({
  unapproved: {
    say: 'it needed your approval and nobody gave it',
    what: 'The routine asked for something that needs a person\'s approval, and nothing approved it.',
    fix: 'Approve the request in the governance panel, or set that permission to run without asking.',
  },
  routine_blocked: {
    say: 'Luros blocked it before it could start',
    what: 'The routine was stopped before it could do its work.',
    // **No fix of its own.** The reason below is what to change, and a
    // pointer is not a fix.
    fix: null,
  },
  permission_denied: {
    say: 'it was not allowed to do what it asked for',
    what: 'The routine was not allowed to do what it asked for.',
    fix: 'Approve the permission, or set it to run without asking.',
  },
});

/** How many examples of each rule are sent to the page. */
const MAX_EXAMPLES = 3;

/** How long one explanation is, in characters. */
const MAX_DETAIL = 300;

/** How many rules are named at once. */
const MAX_RULES = 6;

/** Where the runner writes its receipts. */
export function receiptsDir(projectRoot) {
  return join(projectRoot, '.luros', 'runs');
}

/** The receipts already read, keyed by file and its size and time. */
const cache = new Map();

/**
 * The receipt of a routine's last run, or null.
 *
 * **The file is looked for by its name, and read only when it is needed.**
 * A receipt is only read for a run that failed, and the ones that are read
 * are kept until the file changes, so the page's half-minute poll does not
 * re-read a megabyte every time.
 *
 * @param {string} projectRoot the project
 * @param {string} routine the routine's name
 * @returns {object|null} the receipt
 */
export function readReceipt(projectRoot, routine) {
  if (typeof routine !== 'string' || !/^[\w.-]+$/.test(routine)) return null;
  let names;
  try {
    names = readdirSync(receiptsDir(projectRoot));
  } catch {
    return null;
  }
  const matches = names.filter((name) => name.endsWith(`-${routine}.json`));
  for (const name of matches) {
    const file = join(receiptsDir(projectRoot), name);
    const receipt = readReceiptFile(file);
    if (receipt === null) continue;
    if (receipt.job_id === `routine:${routine}`) return receipt;
  }
  return matches.length > 0 ? readReceiptFile(join(receiptsDir(projectRoot), matches[0])) : null;
}

/**
 * One receipt file, read at most once per change.
 *
 * @param {string} file the receipt's path
 * @returns {object|null} the receipt
 */
function readReceiptFile(file) {
  let stat;
  try {
    stat = statSync(file);
  } catch {
    return null;
  }
  const key = `${file}:${stat.size}:${stat.mtimeMs}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  let receipt = null;
  try {
    const parsed = JSON.parse(readFileSync(file, 'utf8'));
    if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) receipt = parsed;
  } catch {
    receipt = null;
  }
  cache.set(key, receipt);
  if (cache.size > 64) cache.delete(cache.keys().next().value);
  return receipt;
}

/**
 * The failures a run's receipt names, grouped by rule.
 *
 * **The receipt holds two lists and they say the same thing.** `blockers`
 * is one line per refusal, and `boundary.violations` is the same refusals
 * with the tool that made them. The violations are used when they are
 * there, because they carry the tool, and the blockers are the fallback.
 *
 * @param {object|null} receipt the receipt
 * @returns {{rule: string, detail: string, tool: string|null, count: number}[]}
 */
export function blockersOf(receipt) {
  if (receipt === null || typeof receipt !== 'object') return [];
  const violations = Array.isArray(receipt.boundary?.violations) ? receipt.boundary.violations : [];
  const blockers = Array.isArray(receipt.blockers) ? receipt.blockers : [];
  const rows = violations.length > 0
    ? violations.map((entry) => ({
      rule: typeof entry?.rule === 'string' ? entry.rule : 'unknown',
      detail: typeof entry?.detail === 'string' ? entry.detail : '',
      tool: typeof entry?.tool === 'string' ? entry.tool : null,
    }))
    : blockers.map((entry) => {
      const text = typeof entry === 'string' ? entry : (typeof entry?.detail === 'string' ? entry.detail : '');
      const split = /^([a-z_]+):\s*(.*)$/.exec(text);
      return {
        rule: split === null ? 'unknown' : split[1],
        detail: split === null ? text : split[2],
        tool: null,
      };
    });
  const grouped = new Map();
  for (const row of rows) {
    const found = grouped.get(row.rule);
    if (found === undefined) {
      grouped.set(row.rule, { rule: row.rule, detail: row.detail, tool: row.tool, count: 1 });
      continue;
    }
    found.count += 1;
    // **The first refusal is the one to show.** A later one is usually the
    // same rule with a longer path in it.
    if (found.detail === '' && row.detail !== '') found.detail = row.detail;
  }
  return [...grouped.values()].sort((a, b) => b.count - a.count);
}

/**
 * Why a run failed, and what to do about it.
 *
 * **The receipt is read first and the ledger second.** The receipt knows
 * what was refused; the ledger knows that the run was refused at all, and
 * carries the governance code for a run that never started.
 *
 * @param {object} [options]
 * @param {object|null} [options.receipt] the run's receipt
 * @param {object|null} [options.record] the run's ledger record
 * @param {string} [options.routine] the routine's name
 * @param {boolean} [options.sameRun] whether the receipt is this run
 * @returns {object|null} the failure, or null when there is nothing to say
 */
export function explainFailure({ receipt = null, record = null, routine = null, sameRun = true } = {}) {
  const blockers = blockersOf(receipt);
  // **Only a code that means a failure counts.** A run that finished its
  // work and is waiting for a person to approve it carries the signal
  // `approval_required`, and that is the gate working as designed rather
  // than a fault. A code the kit does not know is not a reason either.
  const codes = [record?.error_code, record?.ops_signal]
    .filter((code) => typeof code === 'string' && GOVERNANCE_CODES[code] !== undefined);
  const failed = record?.status === 'failed' || (receipt !== null && receipt.status !== 'completed');
  if (!failed && blockers.length === 0 && codes.length === 0) return null;

  const reasons = [];
  const fixes = [];
  for (const blocker of blockers.slice(0, MAX_RULES)) {
    const known = BOUNDARY_RULES[blocker.rule] ?? null;
    reasons.push({
      rule: blocker.rule,
      count: blocker.count,
      text: known === null ? blocker.detail : known.what,
      detail: blocker.detail,
      tool: blocker.tool,
    });
    const fix = known === null ? null : known.fix;
    if (fix !== null && !fixes.includes(fix)) fixes.push(fix);
  }
  for (const code of codes) {
    const known = GOVERNANCE_CODES[code] ?? null;
    if (known === null) continue;
    reasons.push({ rule: code, count: 1, text: known.what, detail: null, tool: null });
    if (known.fix !== null && !fixes.includes(known.fix)) fixes.push(known.fix);
  }
  if (reasons.length === 0) {
    const error = typeof receipt?.error === 'string' ? receipt.error : '';
    reasons.push({
      rule: 'unknown',
      count: 1,
      text: error === '' ? 'The run failed and nothing on this computer says why.' : clip(error, MAX_DETAIL),
      detail: null,
      tool: null,
    });
  }

  const headline = reasons.length === 1
    ? reasons[0].text
    : `${reasons.length} things stopped this run.`;

  // **The same reasons, in the customer's words.** The rules and codes
  // above are for whoever fixes the routine; this is for whoever reads the
  // HUD, and it ends with what they can do about it.
  //
  // **A rule that stopped a run part-way is not "blocked before it could
  // start".** The runner records `routine_blocked` alongside the rule that
  // tripped, so when a rule is named, that code says nothing more.
  const ruled = reasons.some((reason) => BOUNDARY_RULES[reason.rule] !== undefined);
  const said = reasons.filter((reason) => !(ruled && reason.rule === 'routine_blocked'));
  const says = [...new Set(said.map((reason) => (BOUNDARY_RULES[reason.rule] ?? GOVERNANCE_CODES[reason.rule])?.say)
    .filter((say) => typeof say === 'string'))];
  const name = typeof routine === 'string' ? routine : (record?.name ?? null);
  const joined = says.length === 1 ? says[0] : `${says.slice(0, -1).join(', ')} and ${says.at(-1)}`;
  const plain = says.length === 0
    ? 'This run failed, and Luros could not tell why.'
    : ruled ? `Luros stopped this run part-way because ${joined}.` : `This run stopped because ${joined}.`;
  // **Whether running it again can work.** A rule the routine broke, or a
  // permission nobody gave, stops the next run in the same place until the
  // setup changes. Anything else may have been a one-off.
  const retryHelps = !said.some((reason) => BOUNDARY_RULES[reason.rule] !== undefined || ['unapproved', 'permission_denied'].includes(reason.rule));
  const byHand = fixes.some((fix) => /by hand/i.test(fix));
  const causes = said.map((reason, index) => `${index + 1}. ${reason.text}${reason.detail && reason.detail !== reason.text ? ` (${reason.detail})` : ''}${reason.count > 1 ? ` [${reason.count} times]` : ''}`);
  const ask = name === null ? null : [
    `Fix the ${name} routine in Luros. Its last run${typeof record?.run_id === 'string' ? ` (${record.run_id})` : ''} was stopped by these rules:`,
    ...causes,
    fixes.length ? `Suggested fixes: ${fixes.join(' ')}` : null,
    'Change the routine or the project settings so it can do its work inside its own folders, tell me anything I have to do by hand, then run the routine again and show me the result.',
  ].filter(Boolean).join('\n');

  return {
    routine: typeof routine === 'string' ? routine : (record?.name ?? null),
    status: 'failed',
    when: typeof receipt?.completed_at === 'string'
      ? receipt.completed_at
      : (typeof record?.ended_at === 'string' ? record.ended_at : null),
    run_id: typeof receipt?.run_id === 'string' ? receipt.run_id : (typeof record?.run_id === 'string' ? record.run_id : null),
    headline,
    plain,
    /** The causes, one line each, in the customer's words where there are any. */
    causes,
    /** Whether running it again, unchanged, can work. */
    retry_helps: retryHelps,
    /** Whether part of the fix is the customer's to do by hand. */
    by_hand: byHand,
    /** What to ask the AI tool: every cause, its detail, and the fix. */
    ask,
    reasons,
    fixes,
    /** How many refusals there were in all, which can be hundreds. */
    blocked_count: blockers.reduce((sum, blocker) => sum + blocker.count, 0),
    /** Whether the detail is about this run or about the last one on record. */
    same_run: sameRun,
    source: receipt !== null ? 'receipt' : 'ledger',
  };
}

/**
 * The last failure on record for a routine, or null.
 *
 * **The receipt and the ledger are read together.** When the receipt is
 * this run's, the detail is exact. When it is a different run, the detail
 * is still the closest thing on the computer and the page says so.
 *
 * @param {string} projectRoot the project
 * @param {object|null} record the run's ledger record
 * @param {string} routine the routine's name
 * @returns {object|null} the failure
 */
export function failureFor(projectRoot, record, routine) {
  if (record === null || record === undefined) return null;
  const failed = record.status === 'failed';
  const receipt = failed ? readReceipt(projectRoot, routine) : null;
  const sameRun = receipt !== null && typeof receipt.run_id === 'string' && receipt.run_id === record.run_id;
  const failure = explainFailure({ receipt, record, routine, sameRun: sameRun || receipt === null });
  if (failure === null) return null;
  if (!sameRun && receipt !== null) {
    failure.same_run = false;
    failure.note = 'This is the last failure on record for this routine, not the run you clicked.';
  }
  return failure;
}

/** A string cut to a length. */
function clip(text, limit) {
  const value = String(text);
  return value.length <= limit ? value : `${value.slice(0, limit - 1).trimEnd()}…`;
}
