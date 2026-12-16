/**
 * The founder's dashboard: one page that says what the marketing team has
 * done, what it is doing, what it needs, what it cost, and what is wrong.
 *
 * **A founder paying a subscription does not want a log.** They want six
 * answers: what did you finish, what are you doing, what do you need to
 * approve, what did it produce, what is it costing me, and what happens
 * next. Everything on the page is one of those six answers and nothing
 * else. There are no transcripts, because a transcript is the founder's
 * cost, not the founder's information.
 *
 * **The dashboard runs on the customer's own machine.** Luros is installed
 * into a project and runs in the customer's Claude Code or OpenCode
 * session; there is no Minith service in the loop and there is not going to
 * be one. So the dashboard is generated from the project's own files, and
 * served from a local process bound to the loopback address. The founder's
 * approval travels from the browser to the file on their own disk, and
 * nowhere else.
 *
 * **An empty section says why it is empty.** The performance and spend
 * panels read files the measurement and cost layers write. When those files
 * are not there, the panel says which file it looked for and what would
 * put something in it — and it shows no figure at all. A number that
 * cannot be measured is not a zero, and a zero that means "we did not
 * look" is the one number a founder cannot act on.
 */

import { existsSync, readFileSync, readdirSync, realpathSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { isAbsolute, join, relative, resolve, sep } from 'node:path';

import { readState } from './state-file.mjs';
import {
  UNATTENDED_REFUSAL, applyControl, auditLines, governanceOverview, isUnattended,
} from './governance-controls.mjs';
import { HUD_CSS, hudFontPath, renderGovernanceHud } from './governance-hud.mjs';
import { effectivePermissions, isPaused, readPermissions } from './governance-permissions.mjs';
import {
  CATEGORY_PLAIN, appendAudit, decideAgentApproval, decideApproval, readAgentApprovals, readApprovals, readAudit,
} from './governance-audit.mjs';

/** The file the measurement layer writes its export to. */
export const MEASUREMENTS_FILE = 'governance/measurements.json';

/** The file the cost layer writes its export to. */
export const COSTS_FILE = 'governance/costs.json';

/**
 * The three kinds of number the Results panel keeps apart, in the order a
 * founder reads them: what the team did, where the work is aimed, and what
 * the business got.
 *
 * **They are separate groups, not separate colours.** Activity is the team's
 * own count of its own work; a leading indicator is where the work is
 * aimed; a commercial outcome is what the business got. Side by side in one
 * row they read as the same kind of evidence, and they are not.
 */
export const MEASUREMENT_CATEGORIES = Object.freeze([
  { key: 'activity', title: 'What the team did', kicker: 'Activity', empty: 'Nothing the team did has been recorded yet.' },
  { key: 'leading', title: 'Where the work is aimed', kicker: 'Leading indicators', empty: 'No leading indicator has been measured yet.' },
  { key: 'outcome', title: 'What the business got', kicker: 'Commercial outcomes', empty: 'No commercial outcome has been measured yet.' },
]);

/**
 * The task states the kit's cycle uses, in the founder's words.
 *
 * **A founder does not know what "in_review" means, and "waiting for a
 * review" is a thing they have to act on.** The label says what is
 * happening to them rather than what is happening in the system.
 */
export const TASK_STATUS_WORDS = Object.freeze({
  open: 'Queued, not started',
  in_progress: 'Working on it now',
  blocked: 'Waiting on something else',
  in_review: 'Waiting for a review',
  done: 'Finished',
  failed: 'Did not finish',
  dropped: 'Set aside, on purpose',
});

/**
 * The states that mean the work is still open.
 *
 * **A task waiting for a person is still open.** It is the most common
 * state in a well-run team and the one a founder is most likely to
 * misread as "nothing is happening".
 */
const OPEN_STATUSES = ['open', 'in_progress', 'blocked', 'in_review'];

/**
 * How long a task may sit in one state before the dashboard calls it
 * stuck.
 *
 * **A week is long enough to be a real signal and short enough to be
 * useful.** A task that has not moved for a month is not stuck, it is
 * forgotten, and a dashboard that reports both as stuck is a dashboard
 * that gets ignored.
 */
export const STUCK_DAYS = 7;

/**
 * Reads a file of JSON lines.
 *
 * **A line that cannot be parsed is skipped and counted.** A work record
 * with a broken line in it still holds the other tasks, and refusing to
 * show them would hide work that was really done.
 */
function readJsonLines(file) {
  if (!existsSync(file)) return { records: [], problems: [] };
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return { records: [], problems: [`${file} could not be read: ${err.message}`] };
  }
  const records = [];
  const problems = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;
    try {
      const record = JSON.parse(line);
      if (record && typeof record === 'object') records.push(record);
    } catch {
      problems.push(`${file}: line ${i + 1} is not valid JSON and was skipped.`);
    }
  }
  return { records, problems };
}

/**
 * Reads every agent's task records.
 *
 * **The current state and the closed record are two files, and both are
 * read.** The current file is what each task is now; the closed file is
 * what has ever been closed. A dashboard that read only the current file
 * would lose every finished task the moment the current file was
 * rewritten, which is the whole reason the closed file exists.
 */
function readTasks(projectRoot) {
  const dir = join(projectRoot, 'agents');
  const tasks = [];
  const problems = [];
  if (!existsSync(dir)) return { tasks, problems };
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return { tasks, problems: [`The agent directories could not be read: ${err.message}`] };
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const work = join(dir, entry.name, 'work');
    const current = readJsonLines(join(work, 'tasks.jsonl'));
    const closed = readJsonLines(join(work, 'completed.jsonl'));
    problems.push(...current.problems, ...closed.problems);
    for (const record of current.records) {
      tasks.push({ ...record, owner: record.owner ?? entry.name, agent: entry.name });
    }
    for (const record of closed.records) {
      tasks.push({ ...record, owner: record.owner ?? entry.name, agent: entry.name });
    }
  }
  // **The same task can be in both files** — the current file holds it
  // while it is open, and the closed file holds it after. The closed
  // record is the later one, so it wins, and the task is counted once.
  const byId = new Map();
  for (const task of tasks) {
    const key = `${task.agent}:${task.id}`;
    const seen = byId.get(key);
    if (!seen) {
      byId.set(key, task);
      continue;
    }
    if (String(task.updated ?? '') > String(seen.updated ?? '')) byId.set(key, task);
  }
  return { tasks: [...byId.values()], problems };
}

/**
 * Whether a path stays inside the project.
 *
 * **A shared prefix is not a boundary.** The first version of this check
 * compared strings — `file.startsWith(projectRoot)` — and a string
 * comparison says `/tmp/proj-evil/secret.md` is inside `/tmp/proj`
 * because the first is the second with more letters on the end. A
 * sibling directory with a longer name is enough to walk out of the
 * project and read the founder's files, and the dashboard's whole promise
 * is that it cannot be turned into that.
 *
 * So the check is made on the path *relative to* the project, and a
 * relative path that climbs out is refused. The same rule the kit's own
 * manifest uses for a part's source.
 *
 * **A symlink inside the project is not inside the project.** The check
 * is lexical, so a link named inside the project that points out of it
 * would pass every test here. The path is resolved and checked again
 * against the project's real root.
 */
export function isInsideProject(projectRoot, target) {
  const root = resolve(projectRoot);
  const rel = relative(root, resolve(target));
  if (rel === '') return false;
  if (rel === '..' || rel.startsWith(`..${sep}`)) return false;
  if (isAbsolute(rel)) return false;
  let realRoot;
  let realTarget;
  try {
    realRoot = realpathSync(root);
    realTarget = realpathSync(resolve(target));
  } catch {
    // A path that does not exist cannot be a symlink out of the project,
    // and the caller reports it as missing.
    return true;
  }
  const realRel = relative(realRoot, realTarget);
  if (realRel === '') return false;
  if (realRel === '..' || realRel.startsWith(`..${sep}`)) return false;
  return !isAbsolute(realRel);
}

/**
 * The file a finished task's work is written to.
 *
 * **The link is only offered when the file is there.** A link to a file
 * that does not exist is a broken promise, and the founder finds out by
 * clicking it, which is the worst way to find out.
 *
 * **And the link is only offered when the file is inside the project.** A
 * task id is a string the agent wrote, and a string that names a path
 * outside the project would turn the dashboard into a way of reading the
 * founder's home directory.
 */
function deliverableFor(projectRoot, task) {
  if (typeof task.id !== 'string' || task.id === '') return null;
  const file = join(projectRoot, 'agents', task.agent ?? task.owner ?? '', 'work', `${task.id}.md`);
  if (!existsSync(file)) return null;
  if (!isInsideProject(projectRoot, file)) return null;
  return relative(projectRoot, file);
}

/**
 * The measurable numbers, when there are any.
 *
 * **The shape is a contract with the measurement layer, and the contract
 * is narrow on purpose.** A metric has a name, a value, and where it came
 * from, because a number without a source is an opinion. A metric that
 * arrives without a source is refused rather than shown with a blank
 * beside it.
 */
function readMeasurements(projectRoot) {
  const file = join(projectRoot, MEASUREMENTS_FILE);
  if (!existsSync(file)) {
    return {
      available: false,
      metrics: [],
      reason: `No measurement file. The dashboard reads \`${MEASUREMENTS_FILE}\`, which the measurement layer writes. It is not in this project, so there is nothing to show — and no figure has been estimated in its place.`,
    };
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    return {
      available: false,
      metrics: [],
      reason: `The measurement file could not be read: ${err.message}`,
    };
  }
  const list = Array.isArray(raw?.metrics) ? raw.metrics : [];
  const metrics = [];
  for (const metric of list) {
    if (!metric || typeof metric !== 'object') continue;
    if (typeof metric.label !== 'string' || metric.label.trim() === '') continue;
    if (typeof metric.value !== 'number' || !Number.isFinite(metric.value)) continue;
    metrics.push({
      label: metric.label.trim(),
      value: metric.value,
      unit: typeof metric.unit === 'string' ? metric.unit : '',
      previous: typeof metric.previous === 'number' ? metric.previous : null,
      source: typeof metric.source === 'string' ? metric.source : null,
      window: metric.window ?? raw?.window ?? null,
      // **The kind of number is the file's word, and an unknown word is a
      // leading indicator.** Calling a figure a commercial outcome is a
      // claim about the business, so only the file can make it.
      category: MEASUREMENT_CATEGORIES.some((entry) => entry.key === metric.category) ? metric.category : 'leading',
      claim: metric.claim === 'causal' || metric.claim === 'correlation' ? metric.claim : null,
      target: typeof metric.target === 'number' && Number.isFinite(metric.target) ? metric.target : null,
    });
  }
  const gaps = Array.isArray(raw?.gaps)
    ? raw.gaps
      .filter((entry) => entry && typeof entry.label === 'string' && typeof entry.reason === 'string')
      .map((entry) => ({ label: entry.label, reason: entry.reason }))
    : [];
  if (metrics.length === 0) {
    return {
      available: false,
      metrics: [],
      gaps,
      reason: gaps.length > 0
        ? gaps.map((entry) => `${entry.label}: ${entry.reason}.`).join(' ')
        : `The measurement file is there but holds no metric that can be shown. A metric needs a name, a number and the source it came from.`,
    };
  }
  return { available: true, metrics, gaps, reason: null };
}

/**
 * What the AI has cost, when there is a record of it.
 *
 * **The total is only shown when the file states one.** A spend figure
 * assembled from parts is a spend figure that does not add up to what the
 * customer was billed, and a customer who checks will stop believing the
 * rest of the page.
 */
function readCosts(projectRoot) {
  const file = join(projectRoot, COSTS_FILE);
  if (!existsSync(file)) {
    return {
      available: false,
      reason: `No cost file. The dashboard reads \`${COSTS_FILE}\`, which the cost tracking writes. It is not in this project, so the cost of the AI work is not known here — and no estimate has been made up in its place.`,
    };
  }
  let raw;
  try {
    raw = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    return { available: false, reason: `The cost file could not be read: ${err.message}` };
  }
  const total = typeof raw?.total === 'number' && Number.isFinite(raw.total) ? raw.total : null;
  const byAgent = Array.isArray(raw?.by_agent)
    ? raw.by_agent
      .filter((row) => row && typeof row.agent === 'string' && typeof row.cost === 'number')
      .map((row) => ({ agent: row.agent, cost: row.cost, calls: typeof row.calls === 'number' ? row.calls : null }))
    : [];
  if (total === null && byAgent.length === 0) {
    return {
      available: false,
      reason: 'The cost file is there but states no total and no per-agent cost, so there is nothing to show.',
    };
  }
  return {
    available: true,
    total,
    currency: typeof raw.currency === 'string' ? raw.currency : '',
    by_agent: byAgent,
    note: typeof raw.note === 'string' && raw.note.trim() !== '' ? raw.note.trim() : null,
    generated_at: typeof raw.generated_at === 'string' ? raw.generated_at : null,
    reason: null,
  };
}

/**
 * Everything the dashboard shows, read from the project.
 *
 * **The model is built first and rendered second.** The page is a
 * rendering of this object, which means the same numbers can be asked for
 * on the command line, and a test can check what the page says without
 * parsing HTML.
 */
export function collectDashboard(projectRoot) {
  const problems = [];
  const state = readState(projectRoot);
  const { config } = readPermissions(projectRoot);

  const { tasks, problems: taskProblems } = readTasks(projectRoot);
  problems.push(...taskProblems);

  const queue = readApprovals(projectRoot);
  problems.push(...queue.problems);
  const fromAgents = readAgentApprovals(projectRoot);
  problems.push(...fromAgents.problems);
  const approvals = [...queue.requests, ...fromAgents.requests];

  const active = [];
  const completed = [];
  const exceptions = [];
  const now = Date.now();
  for (const task of tasks) {
    const status = typeof task.status === 'string' ? task.status : 'open';
    const deliverable = deliverableFor(projectRoot, task);
    const entry = {
      id: task.id ?? null,
      title: typeof task.title === 'string' ? task.title : '(no title)',
      owner: task.owner ?? task.agent ?? null,
      agent: task.agent ?? task.owner ?? null,
      status,
      status_word: TASK_STATUS_WORDS[status] ?? 'In an unknown state',
      routine: typeof task.routine === 'string' ? task.routine : null,
      updated: typeof task.updated === 'string' ? task.updated : null,
      created: typeof task.created === 'string' ? task.created : null,
      result: typeof task.result === 'string' ? task.result : '',
      attempts: Array.isArray(task.attempts) ? task.attempts.length : 0,
      deliverable,
      stuck: false,
    };
    if (OPEN_STATUSES.includes(status)) {
      const updated = Date.parse(entry.updated ?? '');
      entry.stuck = Number.isFinite(updated) && now - updated > STUCK_DAYS * 86400000;
      active.push(entry);
    } else if (status === 'done') {
      completed.push(entry);
    } else {
      exceptions.push(entry);
    }
  }
  // **A task that has not moved for a week is worth saying out loud.**
  // It is the one thing in the list a founder can act on without reading
  // anything else.
  for (const entry of active) {
    if (!entry.stuck) continue;
    exceptions.push({
      ...entry,
      title: `Stuck: ${entry.title}`,
      result: `Nothing has moved on this since ${entry.updated ?? 'an unknown date'}.`,
    });
  }

  const agents = new Map();
  for (const task of tasks) {
    const key = task.agent ?? task.owner ?? 'unknown';
    if (!agents.has(key)) {
      agents.set(key, { key, active: 0, finished: 0, problems: 0, last: null, title: null });
    }
    const row = agents.get(key);
    const status = typeof task.status === 'string' ? task.status : 'open';
    if (OPEN_STATUSES.includes(status)) row.active += 1;
    else if (status === 'done') row.finished += 1;
    else row.problems += 1;
    const when = task.updated ?? task.created ?? null;
    if (when && (row.last === null || String(when) > String(row.last))) row.last = when;
    if (row.title === null) row.title = titleForAgent(projectRoot, key) ?? key;
  }
  for (const key of agents.keys()) {
    const row = agents.get(key);
    const paused = isPaused(config, { agent: key });
    row.paused = paused.paused;
  }

  const measurements = readMeasurements(projectRoot);
  const costs = readCosts(projectRoot);

  const pending = approvals
    .filter((request) => (request.status ?? 'pending') === 'pending')
    .map((request) => ({
      id: request.id,
      summary: describeRequest(request),
      category: request.category ?? null,
      category_plain: request.category ? (CATEGORY_PLAIN[request.category] ?? '') : '',
      agent: request.agent ?? null,
      routine: request.routine ?? null,
      requested_at: request.requested_at ?? null,
      action: request.action ?? null,
      target: request.target ?? null,
      reason: request.reason ?? '',
      cost: request.cost ?? null,
      source: request.source ?? 'governance',
    }));

  const company = {
    name: state?.answers?.product_name ?? state?.facts?.product_name?.value ?? null,
    tagline: state?.answers?.product_tagline ?? null,
    audience: state?.answers?.audience_name ?? null,
    about_audience: state?.answers?.audience_description ?? null,
    market: state?.answers?.market ?? null,
    site: state?.answers?.product_url ?? null,
    kit: state?.version ?? null,
    set_up: state?.setUp ?? null,
  };

  const next = [];
  if (pending.length > 0) {
    next.push(`${pending.length} ${pending.length === 1 ? 'thing is' : 'things are'} waiting for your approval.`);
  }
  const working = active.filter((entry) => entry.status === 'in_progress').length;
  if (working > 0) {
    next.push(`${working} ${working === 1 ? 'piece of work is' : 'pieces of work are'} under way right now.`);
  }
  const stuckCount = exceptions.filter((entry) => entry.stuck).length;
  if (stuckCount > 0) {
    next.push(`${stuckCount} ${stuckCount === 1 ? 'thing is' : 'things are'} stuck and need a nudge.`);
  }
  if (next.length === 0) {
    next.push('Nothing is waiting on you and nothing is running. The team is idle.');
  }

  return {
    generated_at: new Date().toISOString(),
    project_root: projectRoot,
    company,
    approvals: pending,
    decided_approvals: approvals.filter((request) => (request.status ?? 'pending') !== 'pending'),
    active,
    completed,
    exceptions,
    agents: [...agents.values()].sort((a, b) => a.key.localeCompare(b.key)),
    performance: measurements,
    spend: costs,
    next,
    problems,
    // **What the team may do, and what has been done about it.** The same
    // overview and trail the desktop window reads, so the dashboard's HUD
    // panels and the window's cannot disagree.
    governance: governanceOverview(projectRoot),
    audit: auditLines(readAudit(projectRoot).entries, 100),
  };
}

/**
 * The plain-language summary of an approval request.
 *
 * **The sentence is what the founder reads before deciding, so it says
 * what will happen and not what the system calls it.** The category's
 * sentence comes first because it is the part that is true of every
 * request in that category, and the target comes second because it is the
 * part that is specific to this one.
 */
export function describeRequest(request) {
  const parts = [];
  const category = request.category;
  if (category && CATEGORY_PLAIN[category]) parts.push(CATEGORY_PLAIN[category]);
  if (request.action) parts.push(`The action is ${String(request.action)}`);
  if (request.target) parts.push(`It applies to ${String(request.target)}`);
  if (parts.length === 0) {
    if (request.reason) parts.push(String(request.reason));
    else parts.push('The team has asked for something that needs a person.');
  }
  return parts.join(' ');
}

/**
 * A person's name for an agent, when the kit knows one.
 *
 * **A founder thinks of "Sam" and "the content team", not of "content-
 * brand".** The name is read from the agent's own file when it is there,
 * and the key is used when it is not, because a made-up name would be
 * worse than a plain one.
 */
export function titleForAgent(projectRoot, key) {
  const file = join(projectRoot, 'agents', key, '_meta.json');
  if (!existsSync(file)) return null;
  try {
    const meta = JSON.parse(readFileSync(file, 'utf8'));
    if (typeof meta.name === 'string' && meta.name.trim() !== '') return meta.name.trim();
    if (typeof meta.title === 'string' && meta.title.trim() !== '') return meta.title.trim();
  } catch {
    return null;
  }
  return null;
}

/**
 * Escapes text for HTML.
 *
 * **Every value that reaches the page goes through here.** The page shows
 * text the agents wrote and text a person typed, and neither is trusted.
 */
export function escapeHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Formats a number the way a person would read it.
 *
 * **A thousand separator is not a detail.** 12345 reads as a mistake and
 * 12,345 reads as a count, and the founder should not have to work out
 * which one they are looking at.
 */
function formatNumber(value) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return '—';
  return value.toLocaleString('en-GB');
}

/**
 * The page.
 *
 * **The styles are inline and there are no scripts.** The dashboard is a
 * file the customer can open, keep, and read with no network and no
 * JavaScript. The approve and reject buttons are forms that post to the
 * local server, so they work without any code running in the browser at
 * all.
 */
export function renderDashboardHtml(model, { interactive = true, error = null } = {}) {
  const company = model.company ?? {};
  const sections = [];

  sections.push(`<section class="hero">
    <div>
      <h1>Your AI marketing agent</h1>
      <p class="lede">${escapeHtml(company.tagline ?? 'What the team has been working on.')}</p>
    </div>
    <div class="hero-meta">
      <p>${escapeHtml(company.name ?? 'This project')}</p>
      ${company.market ? `<p>${escapeHtml(company.market)}</p>` : ''}
      <p class="muted">Updated ${escapeHtml(formatWhen(model.generated_at))}</p>
    </div>
  </section>`);

  // What happens next — first, because it is the answer the founder came
  // for.
  sections.push(`<section>
    <h2>What happens next</h2>
    <ul class="next">${model.next.map((line) => `<li>${escapeHtml(line)}</li>`).join('')}</ul>
  </section>`);

  // The approval queue, and what the team may do about it.
  //
  // **The HUD when the model carries the governance state, the plain queue
  // when it does not.** A model built by hand, as the design tests do, has no
  // governance block and gets the queue it always had.
  if (model.governance) {
    sections.push(renderGovernanceHud({
      approvals: model.approvals,
      overview: model.governance,
      audit: model.audit ?? [],
      interactive,
      error,
    }));
  } else {
    sections.push(`<section>
    <h2>Waiting for you</h2>
    ${model.approvals.length === 0
      ? '<p class="empty">Nothing is waiting for your approval. The team will ask here when it needs you.</p>'
      : `<div class="queue">${model.approvals.map((request) => `
        <article class="card approve">
          <h3>${escapeHtml(request.summary)}</h3>
          <dl>
            ${request.agent ? `<dt>Asked by</dt><dd>${escapeHtml(request.agent)}</dd>` : ''}
            ${request.routine ? `<dt>Part of</dt><dd>${escapeHtml(request.routine)}</dd>` : ''}
            ${request.requested_at ? `<dt>Asked</dt><dd>${escapeHtml(formatWhen(request.requested_at))}</dd>` : ''}
            ${request.cost ? `<dt>Cost</dt><dd>${escapeHtml(String(request.cost))}</dd>` : ''}
          </dl>
          ${request.reason ? `<p class="reason">${escapeHtml(request.reason)}</p>` : ''}
          <form method="post" action="/approve">
            <input type="hidden" name="id" value="${escapeHtml(request.id)}">
            <button class="yes" type="submit">Approve</button>
          </form>
          <form method="post" action="/reject">
            <input type="hidden" name="id" value="${escapeHtml(request.id)}">
            <button class="no" type="submit">Reject</button>
          </form>
        </article>`).join('')}</div>`}
  </section>`);
  }

  // Working now.
  sections.push(`<section>
    <h2>Working now</h2>
    ${model.active.length === 0
      ? '<p class="empty">Nothing is running at the moment.</p>'
      : `<ul class="list">${model.active.map((task) => `
        <li>
          <span class="status">${escapeHtml(task.status_word)}</span>
          <span class="title">${escapeHtml(task.title)}</span>
          ${task.agent ? `<span class="who">${escapeHtml(task.agent)}</span>` : ''}
          ${task.stuck ? '<span class="stuck">Stuck</span>' : ''}
        </li>`).join('')}</ul>`}
  </section>`);

  // Finished.
  sections.push(`<section>
    <h2>Finished</h2>
    ${model.completed.length === 0
      ? '<p class="empty">Nothing has been finished yet.</p>'
      : `<ul class="list">${model.completed.map((task) => `
        <li>
          <span class="title">${escapeHtml(task.title)}</span>
          ${task.agent ? `<span class="who">${escapeHtml(task.agent)}</span>` : ''}
          ${task.deliverable
            ? `<a class="link" href="/file/${escapeHtml(task.deliverable)}">Open the work</a>`
            : '<span class="muted">No file to open</span>'}
        </li>`).join('')}</ul>`}
  </section>`);

  // The team.
  sections.push(`<section>
    <h2>Your team</h2>
    ${model.agents.length === 0
      ? '<p class="empty">No agent has any work recorded yet.</p>'
      : `<table>
        <thead><tr><th>Who</th><th>Working</th><th>Finished</th><th>Problems</th><th>Last activity</th></tr></thead>
        <tbody>${model.agents.map((agent) => `
          <tr>
            <td>${escapeHtml(agent.title ?? agent.key)}${agent.paused ? ' <span class="paused">paused</span>' : ''}</td>
            <td>${formatNumber(agent.active)}</td>
            <td>${formatNumber(agent.finished)}</td>
            <td>${formatNumber(agent.problems)}</td>
            <td>${escapeHtml(formatWhen(agent.last))}</td>
          </tr>`).join('')}</tbody>
      </table>`}
  </section>`);

  // Results — real numbers or an honest gap, in three separate groups.
  const performance = model.performance ?? { available: false, metrics: [], reason: '' };
  const metricCard = (metric) => {
    const unit = metric.unit ? ` ${escapeHtml(metric.unit)}` : '';
    return `
          <article class="metric">
            <h3 class="metric-label">${escapeHtml(metric.label)}</h3>
            <p class="metric-value">${escapeHtml(formatNumber(metric.value))}${unit}</p>
            ${metric.previous !== null
              ? `<p class="muted">Was ${escapeHtml(formatNumber(metric.previous))}${unit}</p>`
              : ''}
            ${metric.target !== null && metric.target !== undefined
              ? `<p class="muted">Target ${escapeHtml(formatNumber(metric.target))}${unit}</p>`
              : ''}
            <p class="metric-foot">${metric.claim === 'correlation'
              ? '<span class="tag">moved alongside, not proven to be caused</span> '
              : ''}${metric.source ? `<span class="muted">From ${escapeHtml(metric.source)}</span>` : ''}</p>
          </article>`;
  };
  const groups = performance.available
    ? MEASUREMENT_CATEGORIES.map((category) => {
      const inGroup = performance.metrics.filter((metric) => (metric.category ?? 'leading') === category.key);
      return `<div class="result-group" data-category="${category.key}">
        <div class="group-header"><h3 class="group-title">${escapeHtml(category.title)}</h3><span class="group-kicker">${escapeHtml(category.kicker)}</span></div>
        <div class="group-mat">${inGroup.length > 0
          ? `<div class="metrics">${inGroup.map(metricCard).join('')}</div>`
          : `<p class="empty">${escapeHtml(category.empty)}</p>`}</div>
      </div>`;
    }).join('')
    : '';
  const gapNotes = performance.available && (performance.gaps ?? []).length > 0
    ? `<ul class="gaps">${performance.gaps.map((entry) => `<li class="muted">${escapeHtml(entry.label)}: ${escapeHtml(entry.reason)}.</li>`).join('')}</ul>`
    : '';
  sections.push(`<section>
    <h2>Results</h2>
    ${performance.available ? `${groups}${gapNotes}` : `<p class="empty">${escapeHtml(performance.reason)}</p>`}
  </section>`);

  // What it has cost.
  const spend = model.spend ?? { available: false, reason: '' };
  sections.push(`<section>
    <h2>What it has cost</h2>
    ${spend.available
      ? `<p class="big">${escapeHtml(spend.total === null ? '—' : formatNumber(spend.total))}${spend.currency ? ` ${escapeHtml(spend.currency)}` : ''}</p>
        ${spend.by_agent.length > 0
          ? `<table>
            <thead><tr><th>Who</th><th>Cost</th>${spend.by_agent.some((row) => row.calls !== null) ? '<th>Calls</th>' : ''}</tr></thead>
            <tbody>${spend.by_agent.map((row) => `
              <tr><td>${escapeHtml(row.agent)}</td><td>${escapeHtml(formatNumber(row.cost))}</td>${row.calls !== null ? `<td>${escapeHtml(formatNumber(row.calls))}</td>` : ''}</tr>`).join('')}</tbody>
          </table>`
          : ''}${spend.note ? `<p class="muted">${escapeHtml(spend.note)}</p>` : ''}`
      : `<p class="empty">${escapeHtml(spend.reason)}</p>`}
  </section>`);

  // Problems.
  sections.push(`<section>
    <h2>Problems</h2>
    ${model.exceptions.length === 0
      ? '<p class="empty">Nothing has failed and nothing is stuck.</p>'
      : `<ul class="list problems">${model.exceptions.map((entry) => `
        <li>
          <span class="status">${escapeHtml(entry.status_word)}</span>
          <span class="title">${escapeHtml(entry.title)}</span>
          ${entry.agent ? `<span class="who">${escapeHtml(entry.agent)}</span>` : ''}
          ${entry.result ? `<span class="reason">${escapeHtml(entry.result)}</span>` : ''}
        </li>`).join('')}</ul>`}
  </section>`);

  // The business the team is working from.
  const about = [];
  if (company.audience) about.push(`<p><strong>Who it is for.</strong> ${escapeHtml(company.audience)}</p>`);
  if (company.about_audience) about.push(`<p>${escapeHtml(company.about_audience)}</p>`);
  if (company.site) about.push(`<p><strong>The site.</strong> ${escapeHtml(company.site)}</p>`);
  if (company.set_up) about.push(`<p class="muted">The team was set up on ${escapeHtml(company.set_up)}.</p>`);
  if (about.length > 0) {
    sections.push(`<section>
      <h2>What the team is working from</h2>
      ${about.join('\n')}
    </section>`);
  }

  if (model.problems.length > 0) {
    sections.push(`<section>
      <h2>Notes on the records</h2>
      <ul class="list problems">${model.problems.map((line) => `<li><span class="reason">${escapeHtml(line)}</span></li>`).join('')}</ul>
    </section>`);
  }

  return `<!doctype html>
<html lang="en-GB">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Your AI marketing agent</title>
<style>
  /*
   * The dashboard, in the app's colours.
   *
   * **One product.** The dashboard is rendered into the desktop app's
   * window, and it used to bring its own grey palette and its own type
   * into the middle of a pink window. It is the kit's HTML and the kit
   * renders it for the web too, so the tokens are the kit's tokens and
   * the app and the dashboard read as one thing.
   */
  :root {
    /* **The scheme is declared, so the browser draws the window in it.**
     * Without it, Chromium paints the scrollbar, the form controls and
     * the caret in the light scheme whatever the page says — which is
     * how a dark dashboard ends up with a pale scrollbar down its
     * right-hand side. */
    color-scheme: light dark;

    --bg: #f7f5f4;
    --card: #ffffff;
    --ink: #1b1320;
    --muted: #6b5f70;
    --line: #e8e2e6;
    --pink: #d6337f;
    --pink-text: #c92e73;
    --pink-soft: #fdf1f8;
    --on-pink: #ffffff;

    /* **The three semantic colours are the dashboard's own.**
     *
     * **The site's palette is not the dashboard's palette.** The site's
     * warning and positive colours are tuned for the site's surface, and
     * the dashboard's surface is a different lightness: on the page's
     * own background they come out at 2.55 to 1 and 3.17 to 1, and both
     * are used on small text — the "stuck" badge is 11px bold, the link
     * is 14.4px. So the dashboard keeps its own pair, the ones it had
     * before the redesign, which pass at 5.45 and 4.86.
     *
     * **And the dark surface gets its own pair.** The dark background is
     * much darker than the light one, so the light pair goes the other
     * way — the site's values pass there at 6.68 and 5.37 — and the
     * negative needs a lighter red, because the site's is 3.40 to 1 on
     * a dark surface and that is large text only. Every one of these is
     * measured against the surface it is actually used on. */
    --yes: #0f7b52;
    --no: #c0392b;
    --warn: #8a5a00;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #16121a;
      --card: #1f1926;
      --ink: #f4ecf2;
      --muted: #a396a8;
      --line: #332a3a;
      --pink: #ff5faf;
      --pink-text: #ff8fc4;
      --pink-soft: #3a1830;
      --on-pink: #16121a;

      /* **The dark pair.** The site's own values pass on this surface —
       * 6.68 to 1 for the warning and 5.37 to 1 for the positive — and
       * the negative is the same red as the light mode's, a shade
       * lighter: the same hue, so it is the same colour and not a
       * second one, and 5.70 to 1 where the site's red is 3.40. */
      --yes: #1f9d6b;
      --no: #e06c5e;
      --warn: #d98a00;
    }
  }
  * { box-sizing: border-box; }
  body {
    margin: 0;
    padding: 48px 32px 3rem;
    background: var(--bg);
    color: var(--ink);
    font: 14px/1.55 -apple-system, BlinkMacSystemFont, "Segoe UI", Inter, system-ui, sans-serif;
    -webkit-font-smoothing: antialiased;
  }
  main { max-width: 860px; margin: 0 auto; }

  /* **The margins yield when the dashboard is inside a frame.**
   *
   * **The dashboard is the page, so it makes its own margins.** Opened
   * on its own — on the web, or as the file the kit writes — it is a
   * page, and a page keeps its text off the edge of the window.
   *
   * **The app's window has already made them.** The app puts every
   * panel inside a column that is already inset, and the dashboard is
   * rendered into a frame that is already that column. So the frame
   * inherits the app's margins, and the dashboard making its own as
   * well puts its headings a hand's width to the right of every other
   * tab — which is the same seam as the one the colours just fixed.
   *
   * **The frame is never wider than the measure.** The app's panel is
   * 860px wide and the dashboard's own column is 860px wide, so a
   * viewport that is not wider than the measure is a frame and not a
   * window. */
  @media (max-width: 880px) {
    body { padding: 0 0 3rem; }
  }

  /* **A window that is narrower than the frame still wants a margin.**
   * The frame is the app's panel and the panel has a floor of its own,
   * but a person can make the window as narrow as they like, and the
   * text should not end up against the edge of it. */
  @media (max-width: 700px) {
    main { padding-inline: 20px; }
  }

  h1 { font-size: 22px; font-weight: 640; letter-spacing: -.02em; margin: 0 0 .25rem; }
  h2 { font-size: 15px; font-weight: 600; margin: 0 0 .75rem; letter-spacing: -.01em; }
  h3 { font-size: 15px; font-weight: 600; margin: 0 0 .5rem; line-height: 1.45; }

  /* **The hero is a page header, not a card.** */
  .hero { display: flex; gap: 1rem; justify-content: space-between; flex-wrap: wrap; align-items: flex-start; }
  .lede { margin: .25rem 0 0; color: var(--muted); }
  .hero-meta { text-align: right; margin: 0; }
  .hero-meta p { margin: 0 0 .15rem; }
  .muted { color: var(--muted); font-size: 13px; }

  /* **The sections are sections, with a hairline between them.** They were
   * cards in a card, which is a box inside a box inside a page. */
  section {
    background: none;
    border: 0;
    border-top: 1px solid var(--line);
    border-radius: 0;
    padding: 1.5rem 0;
    margin: 0;
  }
  section:first-of-type { border-top: 0; padding-top: 0; }

  .empty { color: var(--muted); margin: 0; }
  ul.list, ul.next { list-style: none; margin: 0; padding: 0; }
  ul.next li { padding: .2rem 0; }
  ul.list li { display: flex; gap: .6rem; align-items: baseline; flex-wrap: wrap; padding: .55rem 0; border-top: 1px solid var(--line); }
  ul.list li:first-child { border-top: 0; }
  .title { font-weight: 600; }
  .who { color: var(--muted); font-size: 13px; }
  .status { font-size: 11px; text-transform: uppercase; letter-spacing: .05em; color: var(--muted); }
  .stuck { color: var(--warn); font-size: 11px; font-weight: 600; }
  .paused { color: var(--warn); font-size: 11px; }
  .reason { color: var(--muted); font-size: .9rem; flex-basis: 100%; }
  .link { color: var(--yes); font-size: .9rem; }
  .queue { display: grid; gap: 1rem; }

  /* **The numbers.** A figure gets a label above it and a value under it,
   * and the value is the biggest thing on the page. */
  .metrics { display: flex; flex-wrap: wrap; gap: 1.5rem; }
  .metric { min-width: 10rem; }
  .metric-label { margin: 0; color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
  .metric-value { margin: .1rem 0; font-size: 1.6rem; font-weight: 640; letter-spacing: -.02em; }
  /* **The three groups, after the Juice design for this panel.** A title
   * and a kicker naming the kind of evidence, a mat the cards sit on, and a
   * tag on every figure that moved alongside the work and is not proven to
   * have been caused by it. The colours are the dashboard's own tokens. */
  .result-group { margin: 0 0 1.25rem; }
  .group-header { display: flex; align-items: baseline; justify-content: space-between; gap: .75rem; margin: 0 0 .5rem; }
  .group-title { font-size: 14px; font-weight: 600; margin: 0; }
  .group-kicker { color: var(--muted); font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
  .group-mat { border: 1px solid var(--line); border-radius: 12px; padding: 1rem 1.1rem; }
  .metric-foot { margin: .25rem 0 0; display: flex; flex-wrap: wrap; gap: .4rem; align-items: center; }
  .tag { color: var(--muted); font-size: 11px; border: 1px solid var(--line); border-radius: 999px; padding: 0 .5rem; }
  ul.gaps { margin: .5rem 0 0; padding-left: 1.1rem; }
  .big { margin: 0 0 .75rem; font-size: 1.8rem; font-weight: 640; letter-spacing: -.02em; }

  /* **A problem in a list.** */
  .list.problems { color: var(--warn); }

  /* **The one card that is a card.** A request is a thing with a decision
   * on it, and it is the only thing on the page that is. */
  .card {
    background: var(--card);
    border: 1px solid var(--line);
    border-radius: 12px;
    padding: 1.25rem;
  }
  /* **The two buttons sit side by side.** The app's own approvals put
   * them on one line, and the same decision should not look like two
   * different things in two different windows. A grid puts each form on
   * its own row, so the card is a block and the buttons are inline. */
  .card.approve dl { display: grid; grid-template-columns: auto 1fr; gap: .2rem .75rem; margin: .5rem 0 0; font-size: 13px; }
  .card.approve dt { color: var(--muted); }
  .card.approve dd { margin: 0; }
  .card.approve form { display: inline-block; margin-right: .5rem; }
  .card.approve .reason { margin: .5rem 0; }

  table { border-collapse: collapse; width: 100%; font-size: 14px; }
  th, td { text-align: left; padding: 10px 12px; border: 0; border-bottom: 1px solid var(--line); height: 40px; }
  th {
    color: var(--muted);
    font-weight: 600;
    font-size: 11px;
    text-transform: uppercase;
    letter-spacing: .06em;
    height: 32px;
  }
  tbody tr:last-child td { border-bottom: 0; }

  button {
    font: inherit;
    font-size: 13px;
    cursor: pointer;
    border-radius: 8px;
    border: 1px solid transparent;
    padding: 0 16px;
    height: 32px;
    transition: background-color 120ms ease, border-color 120ms ease, color 120ms ease;
  }
  .yes { background: var(--pink); color: var(--on-pink); }
  .yes:hover { filter: brightness(1.06); }
  .no { background: none; color: var(--muted); border-color: var(--line); }
  .no:hover { color: var(--ink); border-color: var(--muted); }

  /* **Every interactive thing gets a ring when it is focused.**
   *
   * **The browser's default is not a ring.** It is a blue outline, and a
   * blue outline in the middle of a pink window is a different brand on
   * the same page. The App window already draws its own ring in the
   * accent, so the dashboard draws the same one, in the dashboard's own
   * pink, and the two windows look like one thing.
   *
   * **It is the focus-visible pseudo-class and not the focus one.** A
   * mouse click should not leave a ring behind; a keyboard press
   * should. */
  :focus-visible {
    outline: 2px solid var(--pink);
    outline-offset: 2px;
    border-radius: 4px;
  }

  /* **And the transitions respect the person.** Some people get motion
   * sick, and a page that animates when it does not need to is a page
   * that fights the person using it. */
  @media (prefers-reduced-motion: reduce) {
    *, *::before, *::after {
      transition-duration: 0.01ms !important;
      animation-duration: 0.01ms !important;
    }
  }

  /* **The links say they are links.** The "Open the work" link is the
   * only way to get at what the team finished, and a link that only
   * changes on hover is a link that does not look like one. */
  .link:hover { text-decoration: underline; }

  code, pre, .mono { font-family: ui-monospace, "SF Mono", Menlo, Consolas, monospace; }
</style>
${model.governance ? `<style id="governance-hud">\n${HUD_CSS}\n  /* The page's own section rule must not reach the HUD's panels. */\n  .hud .hud-window { margin: 0; }\n  main .hud { margin: 0 -12px; }\n</style>` : ''}
</head>
<body>
<main>
${sections.join('\n')}
</main>
</body>
</html>
`;
}

/**
 * A moment, in words a person would use.
 *
 * **A date the founder has to decode is a date they skip.** "Today",
 * "yesterday" and "on 3 November" cover nearly every case, and the exact
 * time is still there underneath for the days it matters.
 */
export function formatWhen(value) {
  if (!value) return '—';
  const when = Date.parse(value);
  if (!Number.isFinite(when)) return String(value);
  const days = Math.floor((Date.now() - when) / 86400000);
  if (days === 0) return 'today';
  if (days === 1) return 'yesterday';
  if (days < 7) return `${days} days ago`;
  return new Date(when).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
}

/**
 * Serves the dashboard on the customer's own machine.
 *
 * **The server binds to the loopback address and nothing else.** The
 * dashboard holds the customer's marketing strategy and can approve
 * spending on their behalf, so it must not be reachable from the network.
 * There is no hosted service here and there is no account to sign in to:
 * the process runs on the founder's machine, reads their files, and stops
 * when they stop it.
 */
export function serveDashboard(projectRoot, { port = 8787, host = '127.0.0.1' } = {}) {
  const server = createServer((req, res) => {
    handleRequest(projectRoot, req, res).catch((err) => {
      res.writeHead(500, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(`The dashboard could not be shown: ${err.message}`);
    });
  });
  return new Promise((resolvePromise) => {
    server.listen(port, host, () => {
      const address = server.address();
      resolvePromise({
        server,
        url: `http://${host}:${address.port}`,
        close: () => new Promise((done) => server.close(done)),
      });
    });
  });
}

/**
 * One request to the dashboard.
 *
 * **The two actions the page offers are the two the permissions model
 * knows about.** Approving and rejecting write to the approval queue and
 * the audit trail; everything else is a read of the project's own files.
 */
async function handleRequest(projectRoot, req, res) {
  const url = new URL(req.url, 'http://127.0.0.1');
  const path = url.pathname;

  // **Every request must be addressed to this machine, reads included.** A
  // site can point its own name at 127.0.0.1 (DNS rebinding) and then read
  // this dashboard as if it were same-origin. The browser still sends the
  // site's name as `Host`, so checking it on every request, not only on
  // posts, keeps `/api/state` and `/file/` (which can serve `.env`) private.
  const wrongHost = hostRefusal(req);
  if (wrongHost) {
    res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(wrongHost);
    return;
  }

  if (req.method === 'GET' && (path === '/' || path === '/index.html')) {
    const model = collectDashboard(projectRoot);
    const html = renderDashboardHtml(model, { error: url.searchParams.get('error') });
    // No other site may frame the page, so nobody can trick a click on Approve.
    res.writeHead(200, {
      'content-type': 'text/html; charset=utf-8',
      'x-frame-options': 'DENY',
      'content-security-policy': "frame-ancestors 'none'",
    });
    res.end(html);
    return;
  }

  if (req.method === 'GET' && path === '/api/state') {
    const model = collectDashboard(projectRoot);
    res.writeHead(200, { 'content-type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify(model));
    return;
  }

  if (req.method === 'GET' && path.startsWith('/file/')) {
    const wanted = decodeURIComponent(path.slice('/file/'.length));
    const file = resolve(projectRoot, wanted);
    // **The file has to be inside the project.** A link that could reach
    // outside it would turn the dashboard into a way of reading the
    // founder's home directory.
    if (!isInsideProject(projectRoot, file)) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('That file is not in the project.');
      return;
    }
    if (!existsSync(file) || !statSync(file).isFile()) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('That file is not there.');
      return;
    }
    res.writeHead(200, { 'content-type': 'text/plain; charset=utf-8' });
    res.end(readFileSync(file, 'utf8'));
    return;
  }

  if (req.method === 'GET' && path === '/fonts/SpaceGrotesk-Variable.woff2') {
    const font = hudFontPath();
    if (font === null) {
      res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
      res.end('Not found.');
      return;
    }
    res.writeHead(200, { 'content-type': 'font/woff2', 'cache-control': 'max-age=86400' });
    res.end(readFileSync(font));
    return;
  }

  if (req.method === 'POST') {
    // **Only this page may change anything.** The dashboard is on 127.0.0.1,
    // and a web page the founder has open in another tab can still make their
    // browser post to it. A browser says where a post came from, so a post
    // from another origin, or addressed to a name that is not this machine's,
    // is refused before it is read.
    const refused = crossSiteRefusal(req, url);
    if (refused) {
      res.writeHead(403, { 'content-type': 'text/plain; charset=utf-8' });
      res.end(refused);
      return;
    }
  }

  if (req.method === 'POST' && path === '/govern') {
    const body = await readBody(req);
    const outcome = applyControl(projectRoot, controlFromForm(body), {
      actor: 'customer_dashboard',
      by: body.get('by') || 'the founder',
      reason: body.get('reason') || '',
    });
    res.writeHead(303, { location: outcome.ok ? '/' : `/?error=${encodeURIComponent(outcome.error)}` });
    res.end();
    return;
  }

  if (req.method === 'POST' && (path === '/approve' || path === '/reject')) {
    const body = await readBody(req);
    const id = body.get('id');
    const decision = path === '/approve' ? 'approved' : 'denied';
    const outcome = decideRequest(projectRoot, id, decision, { by: body.get('by') || 'the founder', actor: 'customer_dashboard' });
    res.writeHead(303, { location: outcome.ok ? '/' : `/?error=${encodeURIComponent(outcome.error)}` });
    res.end();
    return;
  }

  res.writeHead(404, { 'content-type': 'text/plain; charset=utf-8' });
  res.end('Not found.');
}

/**
 * Decides an approval request, and refuses what cannot be decided.
 *
 * **An approval cannot lift a denial.** If the policy says an agent may
 * not publish, then approving one publish does not make it publishable —
 * the approval would have to be a policy change, and policy changes are
 * made on purpose, in the policy file, where they are written down. This
 * is the one place where the two halves of this work meet, and the rule
 * is that the permission model wins.
 */
export function decideRequest(projectRoot, id, decision, {
  by = null, note = '', actor = 'customer_dashboard', env = process.env,
} = {}) {
  // **Only a person decides.** A routine that could approve its own request
  // would make the approval gate a formality, so an unattended run is
  // refused here, where every front door passes.
  if (isUnattended(env)) return { ok: false, error: UNATTENDED_REFUSAL };
  if (decision !== 'approved' && decision !== 'denied') {
    // **The record only has two words, and they are these two.** `checkAction`
    // reads `approved`; a decision written as anything else is one the gate
    // would never recognise, so it is refused rather than written.
    return { ok: false, error: `A decision is "approved" or "denied", and "${decision}" is neither.` };
  }
  if (!id) return { ok: false, error: 'No approval was named.' };
  const { requests } = readApprovals(projectRoot);
  let request = requests.find((row) => row.id === id) ?? null;
  let source = 'governance';
  if (!request) {
    const fromAgents = readAgentApprovals(projectRoot);
    request = fromAgents.requests.find((row) => row.id === id) ?? null;
    source = 'agent';
  }
  if (!request) return { ok: false, error: `There is no approval called "${id}".` };
  if ((request.status ?? 'pending') !== 'pending') {
    return { ok: false, error: `That approval was already ${request.status}.` };
  }
  if (decision === 'approved') {
    const { config } = readPermissions(projectRoot);
    const permissions = effectivePermissions({
      config,
      agent: request.agent ?? null,
      routine: request.routine ?? null,
      projectRoot,
    });
    const category = request.category ?? null;
    if (category && permissions[category] === 'denied') {
      return {
        ok: false,
        error: `This cannot be approved: ${request.agent ?? 'the team'} is not allowed to ${category.toLowerCase()}. Change the permission first.`,
      };
    }
    const paused = isPaused(config, { agent: request.agent ?? null, routine: request.routine ?? null });
    if (paused.paused) {
      return {
        ok: false,
        error: `This cannot be approved: ${paused.what} "${paused.name}" is paused.`,
      };
    }
  }
  const record = source === 'agent'
    ? decideAgentApproval(projectRoot, request.agent, id, decision, { by, note })
    : decideApproval(projectRoot, id, decision, { by, note });
  // **The decision is in the trail whoever made it.** The trail is written
  // here rather than in the command, so an approval given on the dashboard
  // and an approval given on the command line leave the same record.
  appendAudit(projectRoot, {
    event: decision === 'approved' ? 'approval.approved' : 'approval.rejected',
    actor,
    by: by ?? 'the founder',
    approval_id: id,
    category: request.category ?? null,
    agent: request.agent ?? null,
    routine: request.routine ?? null,
    target: request.target ?? null,
    reason: note,
    detail: note,
  });
  return { ok: true, record };
}

/**
 * Why a request is refused for being addressed to another name, or null.
 *
 * The dashboard listens on 127.0.0.1, so a genuine request names this
 * machine in `Host`. Any other name means a page reached it by DNS
 * rebinding, and it is refused before anything is read.
 */
export function hostRefusal(req) {
  const hostName = String(req.headers.host ?? '').replace(/:\d+$/, '');
  return ['127.0.0.1', 'localhost', '[::1]'].includes(hostName) ? null : 'That address is not this dashboard.';
}

/**
 * Why a post is refused for coming from somewhere else, or null.
 *
 * **Both halves of the check are the browser's own statements.** `Origin` and
 * `Sec-Fetch-Site` are set by the browser and a page cannot forge them, and
 * `Host` is what the request was addressed to, which is how a rebinding
 * attack shows itself. A client that sends none of them, such as `curl` on the
 * same machine, is the founder's own and is let through.
 */
export function crossSiteRefusal(req, url) {
  const host = String(req.headers.host ?? '');
  const wrongHost = hostRefusal(req);
  if (wrongHost) return wrongHost;
  const site = req.headers['sec-fetch-site'];
  if (typeof site === 'string' && !['same-origin', 'none'].includes(site)) return 'A post from another site is refused.';
  const origin = req.headers.origin;
  if (typeof origin === 'string' && origin !== 'null') {
    try {
      if (new URL(origin).host !== host) return 'A post from another site is refused.';
    } catch {
      return 'A post from another site is refused.';
    }
  } else if (origin === 'null') {
    return 'A post from another site is refused.';
  }
  void url;
  return null;
}

/**
 * The control a form posted.
 *
 * **Only the fields a control has, and numbers as numbers.** The form is text;
 * an empty cap is no cap, and anything that is not a number is passed through
 * as it is so `applyControl` refuses it in its own words.
 */
export function controlFromForm(body) {
  const control = {};
  for (const key of ['type', 'scope', 'name', 'category', 'mode', 'level', 'currency']) {
    const value = body.get(key);
    if (value !== null && value !== '') control[key] = value;
  }
  for (const key of ['max_per_action', 'max_monthly']) {
    const value = body.get(key);
    if (value === null) continue;
    control[key] = value.trim() === '' ? null : Number(value);
  }
  if (control.type === 'spend' && control.currency === undefined) delete control.currency;
  return control;
}

/**
 * Reads a form body.
 *
 * **The body is small and the fields are simple.** A dashboard that only
 * posts an identifier and a decision does not need a body parser, and a
 * body parser is a thing that can be got wrong.
 */
function readBody(req) {
  return new Promise((resolvePromise) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', () => {
      const text = Buffer.concat(chunks).toString('utf8');
      resolvePromise(new URLSearchParams(text));
    });
  });
}
