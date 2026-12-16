/**
 * The governance command: what the team is allowed to do, what it has
 * done, and what it is waiting for.
 *
 * **The customer owns this, so the customer runs it.** There is no server
 * to log into and no account to be billed for: the policy is a file in
 * the project, the record is a file in the project, and the dashboard is
 * a process on the customer's own machine. Everything here works on the
 * project it is run in, and nowhere else.
 *
 * **The commands are the verbs a customer already has in mind.** `init`
 * writes the policy. `show` says what is allowed. `request` asks. `approve`
 * and `reject` answer. `pause` and `resume` stop and start. `revoke` takes
 * something away. `audit` says what happened. `dashboard` puts it on one
 * page. Nothing needs a phrase from a manual to be guessed at.
 *
 * **Every command that changes anything writes to the audit trail.** A
 * permission model whose changes leave no trace is a model nobody can
 * check, and a customer who cannot check it will not believe it.
 */

import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  ALL_PERMISSION_CATEGORIES, CATEGORY_MEANING, DEFAULT_MODES, ENFORCEMENT, ENFORCEMENT_BOUNDARY,
  PERMISSION_CATEGORIES, effectiveMode, effectivePermissions, isPaused, readPermissions,
  readRoutineAutonomy, routineGrant, writePermissions,
} from './governance-permissions.mjs';
import {
  CATEGORY_PLAIN, MODE_PLAIN, appendAudit, checkAction, preflightGovernanceCheck, readApprovals, readAudit,
  requestApproval,
} from './governance-audit.mjs';
import { applyHarnessSettings, harnessSettingsForAgent } from './governance-harness.mjs';
import { UNATTENDED_REFUSAL, applyControl, installedAgents, installedRoutines, isUnattended } from './governance-controls.mjs';
import { collectDashboard, decideRequest, renderDashboardHtml, serveDashboard } from './governance-dashboard.mjs';
import { runHud } from './hud-bridge.mjs';

/**
 * Reads the arguments of one command.
 *
 * **Flags are long and flags are named.** `--routine` is clearer than
 * `-r` when somebody is reading the command over somebody's shoulder, and
 * the only cost is a few more characters.
 */
function parseFlags(argv) {
  const flags = {};
  const positional = [];
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (!arg.startsWith('--')) {
      positional.push(arg);
      continue;
    }
    const name = arg.slice(2);
    const next = argv[i + 1];
    if (next === undefined || next.startsWith('--')) {
      flags[name] = true;
      continue;
    }
    flags[name] = next;
    i += 1;
  }
  return { flags, positional };
}

/**
 * The project the command is about.
 *
 * **The flag is `--target`, like every other project-facing script in the
 * kit.** The kit's scripts run from the kit and point at a project, so
 * `--target` is the word a person who has used the kit already expects.
 * The working directory is the project when nothing says otherwise,
 * because the kit is often run from inside it.
 */
function projectRoot(flags) {
  const given = flags.target ?? flags.project ?? flags.root;
  return resolve(typeof given === 'string' ? given : process.cwd());
}

/**
 * The thing an action applies to.
 *
 * **It is `--subject`, not `--target`.** `--target` is the project
 * directory in every project-facing script in the kit, and a flag that
 * means two things in one command is a flag that will one day point the
 * command at a web address instead of a directory. The subject is what
 * the action is applied to; it is written to the record as `target`,
 * because that is the name the cycle's own contract uses.
 */
function subject(flags) {
  return typeof flags.subject === 'string' ? flags.subject : null;
}

/**
 * Writes a line to the person running the command.
 */
function say(line = '') {
  process.stdout.write(`${line}\n`);
}

/**
 * Writes a problem to the person running the command.
 */
function complain(line) {
  process.stderr.write(`govern: ${line}\n`);
}

/**
 * Writes the policy of a project out in full.
 *
 * **The output is the policy, not a summary of it.** A customer who wants
 * to know what their team may do should not have to ask a tool and take
 * its word for the answer.
 */
function showPolicy(root, { config, problems }) {
  say('The policy for this project');
  say('');
  for (const category of PERMISSION_CATEGORIES) {
    const mode = config.project?.[category]?.mode ?? DEFAULT_MODES[category];
    say(`  ${category.padEnd(8)} ${mode.padEnd(12)} ${CATEGORY_MEANING[category].means}`);
  }
  say('');
  say('  Reading and drafting happen on their own. Modifying, publishing and');
  say('  spending wait for you, because those are the three that reach a');
  say('  customer or the bank.');
  say('');
  say('  What the three modes mean');
  for (const mode of ['autonomous', 'approval', 'denied']) {
    say(`  ${mode.padEnd(12)} ${MODE_PLAIN[mode]}`);
  }
  say('');

  const paused = config.paused ?? { agents: [], routines: [] };
  if (paused.agents.length > 0 || paused.routines.length > 0) {
    say('Paused');
    for (const agent of paused.agents) say(`  agent    ${agent}`);
    for (const routine of paused.routines) say(`  routine  ${routine}`);
    say('');
  }

  const agents = Object.keys(config.agents ?? {}).sort();
  if (agents.length > 0) {
    say('Set for a particular agent');
    for (const agent of agents) {
      const grants = config.agents[agent];
      const parts = PERMISSION_CATEGORIES
        .filter((category) => grants[category])
        .map((category) => `${category} ${grants[category].mode}`);
      say(`  ${agent.padEnd(24)} ${parts.join(', ')}`);
    }
    say('');
  }

  const routines = Object.keys(config.routines ?? {}).sort();
  if (routines.length > 0) {
    say('Set for a particular routine');
    for (const routine of routines) {
      const grants = config.routines[routine];
      const parts = PERMISSION_CATEGORIES
        .filter((category) => grants[category])
        .map((category) => `${category} ${grants[category].mode}`);
      say(`  ${routine.padEnd(28)} ${parts.join(', ')}`);
    }
    say('');
  }

  say('What can be enforced, and what cannot');
  say('');
  for (const category of PERMISSION_CATEGORIES) {
    const enforcement = ENFORCEMENT[category];
    say(`  ${category.padEnd(8)} harness ${enforcement.harness.padEnd(10)} kit ${enforcement.kit}`);
    say(`           ${enforcement.note}`);
  }
  say('');
  say(`  enforced — ${ENFORCEMENT_BOUNDARY.enforced}`);
  say(`  partial  — ${ENFORCEMENT_BOUNDARY.partial}`);
  say(`  advisory — ${ENFORCEMENT_BOUNDARY.advisory}`);
  say('');

  if (problems.length > 0) {
    say('Some of the policy could not be read');
    for (const problem of problems) say(`  ${problem}`);
    say('');
  }
}

/**
 * The effective permissions of every agent in the project.
 *
 * **Each agent is shown with its own row.** The policy is the same for
 * everybody until it is not, and the row is where somebody sees that one
 * agent has been given more.
 */
function showAgents(root, config) {
  const agents = installedAgents(root);
  if (agents.length === 0) return;
  say('What each agent may do');
  say('');
  say(`  ${'agent'.padEnd(24)} ${PERMISSION_CATEGORIES.map((c) => c.slice(0, 4).padEnd(6)).join('')}`);
  for (const agent of agents) {
    const permissions = effectivePermissions({ config, agent, projectRoot: root });
    const cells = PERMISSION_CATEGORIES
      .map((category) => shortMode(permissions[category]).padEnd(6))
      .join('');
    const pause = isPaused(config, { agent });
    say(`  ${agent.padEnd(24)} ${cells}${pause.paused ? '  paused' : ''}`);
  }
  say('');
}

/**
 * A mode in three letters, for a table.
 */
function shortMode(mode) {
  if (mode === 'autonomous') return 'auto';
  if (mode === 'approval') return 'ask';
  return 'deny';
}

/**
 * What a routine's own rung asks for, and what it actually gets.
 *
 * **The difference between the two is worth printing.** A routine that
 * says it may act alone and does not get to is not broken — the project
 * is stricter, and that is the point of a project policy. But a customer
 * who wonders why the team keeps asking should be able to see the answer
 * here rather than working it out.
 */
function showRoutines(root, config) {
  const routines = installedRoutines(root);
  if (routines.length === 0) return;
  say('What each routine asks for, and what it gets');
  say('');
  for (const routine of routines) {
    const { autonomy, needsReview } = readRoutineAutonomy(root, routine);
    if (!autonomy) continue;
    const granted = routineGrant(autonomy);
    const effective = effectivePermissions({ config, routine, projectRoot: root });
    const parts = PERMISSION_CATEGORIES.map((category) => {
      const want = granted[category];
      const got = effective[category];
      return want === got ? `${category.slice(0, 4)}:${shortMode(got)}` : `${category.slice(0, 4)}:${shortMode(got)}*`;
    });
    say(`  ${routine.padEnd(28)} ${autonomy.padEnd(16)} ${parts.join(' ')}`);
    if (needsReview.length > 0) {
      for (const item of needsReview) say(`      still needs a person: ${item}`);
    }
  }
  say('');
  say('  A star means the project is stricter than the routine asked for.');
  say('');
}

/**
 * Writes the policy out for the first time.
 *
 * **The file is written with every category in it, even the obvious ones.**
 * A customer should be able to open one file and see the whole policy,
 * and change one line without reading a manual.
 */
function initProject(root) {
  if (isUnattended()) {
    complain(UNATTENDED_REFUSAL);
    return 1;
  }
  const { config } = readPermissions(root);
  const file = writePermissions(root, config);
  appendAudit(root, {
    event: 'policy.written',
    by: 'the founder',
    detail: 'The policy was written for the first time.',
  });
  say(`govern: wrote the policy to ${file}`);
  say('govern: reading and drafting run on their own; modifying, publishing and spending wait for you.');
  return 0;
}

/**
 * Asks for permission to do something.
 *
 * **The request has to be worth reading.** It says what will happen, what
 * it applies to, and why, because the person deciding has a few seconds
 * and no interest in reconstructing the run.
 */
function requestPermission(root, flags) {
  const category = flags.category;
  if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
    complain(`--category must be one of: ${ALL_PERMISSION_CATEGORIES.join(', ')}`);
    return 2;
  }
  const agent = typeof flags.agent === 'string' ? flags.agent : null;
  const routine = typeof flags.routine === 'string' ? flags.routine : null;
  const { config } = readPermissions(root);
  const mode = effectiveMode({ config, agent, routine, category, projectRoot: root });
  if (mode === 'denied') {
    complain(`this cannot be asked for: ${agent ?? 'the agent'} is not allowed to ${category.toLowerCase()}.`);
    return 1;
  }
  const paused = isPaused(config, { agent, routine });
  if (paused.paused) {
    complain(`this cannot be asked for: the ${paused.what} "${paused.name}" is paused.`);
    return 1;
  }
  const needsReview = routine ? readRoutineAutonomy(root, routine).needsReview : [];
  const request = requestApproval(root, {
    category,
    agent,
    routine,
    action: typeof flags.action === 'string' ? flags.action : null,
    target: subject(flags),
    reason: typeof flags.reason === 'string' ? flags.reason : '',
    cost: typeof flags.cost === 'string' ? flags.cost : null,
    requested_by: agent,
    routine_needs_review: needsReview,
  });
  appendAudit(root, {
    event: 'approval.requested',
    by: agent,
    category,
    target: request.target ?? null,
    detail: request.reason ?? '',
    approval_id: request.id,
  });
  say(`govern: asked for permission to ${category.toLowerCase()}.`);
  say(`  ${CATEGORY_PLAIN[category]}`);
  if (request.target) say(`  It applies to ${request.target}`);
  say(`  The request is ${request.id}`);
  return 0;
}

/**
 * Answers a request.
 *
 * **A refusal is a real answer and it is recorded as one.** The audit
 * trail says that the person said no, which is a different thing from the
 * request never having been made.
 */
function answerRequest(root, id, decision, flags) {
  const by = typeof flags.by === 'string' ? flags.by : 'the founder';
  const note = typeof flags.note === 'string' ? flags.note : '';
  // **The decision and the trail are written in one place**, so a request
  // answered on the command line and one answered on the dashboard leave
  // the same record.
  const outcome = decideRequest(root, id, decision, { by, note, actor: 'customer_cli' });
  if (!outcome.ok) {
    complain(outcome.error);
    return 1;
  }
  say(`govern: ${decision === 'approved' ? 'approved' : 'rejected'} ${id}`);
  return 0;
}

/**
 * Who is running the command, and why.
 *
 * **The actor is always the command line here.** The desktop app and the
 * dashboard call the same controls with their own names, so the record says
 * which door a change came in by.
 */
function who(flags) {
  return {
    actor: 'customer_cli',
    by: typeof flags.by === 'string' ? flags.by : 'the founder',
    reason: typeof flags.reason === 'string' ? flags.reason : '',
  };
}

/** The scope a command names: `--all`, `--agent` or `--routine`. */
function scopeOf(flags) {
  if (flags.all === true) return { scope: 'project', name: null };
  if (typeof flags.agent === 'string') return { scope: 'agent', name: flags.agent };
  if (typeof flags.routine === 'string') return { scope: 'routine', name: flags.routine };
  return { scope: 'project', name: null, unnamed: true };
}

/** Runs one control and says what happened. */
function runControl(root, control, flags) {
  const outcome = applyControl(root, control, who(flags));
  if (!outcome.ok) {
    complain(outcome.error);
    return 1;
  }
  say(`govern: ${outcome.summary}`);
  for (const warning of outcome.warnings ?? []) say(`  ${warning}`);
  return 0;
}

/**
 * Stops an agent or a routine, and starts it again.
 *
 * **A pause is a line in the policy, not a change to the agent.** The
 * agent's own files belong to the kit and are rewritten on every sync, so
 * a pause written there would not survive the week.
 */
function pauseOrResume(root, flags, paused) {
  const { scope, name, unnamed } = scopeOf(flags);
  if (unnamed) {
    complain('name what to pause: --agent <key>, --routine <slug>, or --all');
    return 2;
  }
  return runControl(root, { type: paused ? 'pause' : 'resume', scope, name }, flags);
}

/**
 * Takes a permission away.
 *
 * **Revoking means denied, and the message says so.** An agent that is
 * refused a permission is told the door is closed rather than handed a
 * form it cannot use.
 */
function revoke(root, flags) {
  const category = flags.category;
  if (category !== 'ALL' && !ALL_PERMISSION_CATEGORIES.includes(category)) {
    complain(`--category must be one of: ${ALL_PERMISSION_CATEGORIES.join(', ')}, or ALL`);
    return 2;
  }
  const { scope, name } = scopeOf({ ...flags, all: undefined });
  const code = runControl(root, { type: 'revoke', scope, name, category }, flags);
  if (code === 0) say('  Nothing can lift this except changing the policy on purpose.');
  return code;
}

/**
 * Sets how much a project, an agent or a routine may do on its own.
 *
 * `set --category PUBLISH --mode approval --routine seo-audit` sets one
 * category. `set --routine seo-audit --level draft` takes a whole rung of
 * the ladder. `set --spend-max-per-action 50 --spend-max-monthly 500` sets
 * the numeric cap. `allow` and `deny` are `set` with the mode filled in.
 */
function setPermission(root, flags, forcedMode = null) {
  const { scope, name } = scopeOf({ ...flags, all: undefined });
  const mode = forcedMode ?? flags.mode;
  if (flags['spend-max-per-action'] !== undefined || flags['spend-max-monthly'] !== undefined || flags.currency !== undefined) {
    const control = { type: 'spend' };
    for (const [flag, field] of [['spend-max-per-action', 'max_per_action'], ['spend-max-monthly', 'max_monthly']]) {
      if (flags[flag] === undefined) continue;
      control[field] = flags[flag] === 'none' ? null : Number(flags[flag]);
      if (control[field] !== null && !Number.isFinite(control[field])) {
        complain(`--${flag} must be a number, or "none" to remove the cap`);
        return 2;
      }
    }
    if (typeof flags.currency === 'string') control.currency = flags.currency;
    return runControl(root, control, flags);
  }
  if (typeof flags.level === 'string') {
    return runControl(root, { type: 'preset', scope: scope === 'project' ? 'routine' : scope, name, level: flags.level }, flags);
  }
  const category = flags.category;
  if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
    complain(`--category must be one of: ${ALL_PERMISSION_CATEGORIES.join(', ')}`);
    return 2;
  }
  if (typeof mode !== 'string') {
    complain('--mode must be autonomous, approval, denied or inherit');
    return 2;
  }
  return runControl(root, { type: 'set', scope, name, category, mode }, flags);
}

/** What is paused, what is stopped and what is being spent, in one answer. */
function showStatus(root) {
  const { config, problems } = readPermissions(root);
  const paused = config.paused ?? { project: false, agents: [], routines: [] };
  say('Status');
  say('');
  say(`  project   ${paused.project ? 'PAUSED — nothing runs' : 'running'}`);
  for (const category of PERMISSION_CATEGORIES) {
    const mode = config.project?.[category]?.mode ?? DEFAULT_MODES[category];
    say(`  ${category.padEnd(9)} ${mode}`);
  }
  const spend = config.spend_limits ?? {};
  const cap = (value) => (typeof value === 'number' ? String(value) : 'not set');
  say(`  spend cap per action ${cap(spend.max_per_action)}, per month ${cap(spend.max_monthly)}${spend.currency ? ` ${spend.currency}` : ''}`);
  for (const agent of paused.agents) say(`  paused agent    ${agent}`);
  for (const routine of paused.routines) say(`  paused routine  ${routine}`);
  const { requests } = readApprovals(root);
  const waiting = requests.filter((request) => (request.status ?? 'pending') === 'pending').length;
  say(`  waiting for you: ${waiting}`);
  for (const problem of problems) complain(problem);
  say('');
  showAgents(root, config);
  showRoutines(root, config);
  return 0;
}

/**
 * The record of what happened.
 */
function showAudit(root, flags) {
  const limit = Number(flags.limit ?? 50);
  const { entries, problems } = readAudit(root);
  for (const problem of problems) complain(problem);
  const shown = Number.isFinite(limit) ? entries.slice(-limit) : entries;
  if (shown.length === 0) {
    say('govern: nothing has been recorded yet.');
    return 0;
  }
  for (const entry of shown) {
    const parts = [entry.at ?? '—', entry.event ?? 'event'];
    if (entry.target) parts.push(entry.target);
    if (entry.category) parts.push(entry.category);
    if (entry.actor) parts.push(`[${entry.actor}]`);
    else if (entry.by) parts.push(`by ${entry.by}`);
    if (entry.reason || entry.detail) parts.push(`— ${entry.reason || entry.detail}`);
    say(`  ${parts.join('  ')}`);
  }
  return 0;
}

/**
 * The harness settings for the project or for one agent.
 *
 * **The settings are printed rather than written.** Writing somebody
 * else's harness configuration without being asked is the kind of thing
 * that makes a kit untrustworthy, and the customer may well have settings
 * of their own that this would overwrite.
 */
function showHarness(root, flags) {
  const { config } = readPermissions(root);
  const agent = typeof flags.agent === 'string' ? flags.agent : null;
  const routine = typeof flags.routine === 'string' ? flags.routine : null;
  if (flags.apply === true) {
    if (isUnattended()) {
      complain(UNATTENDED_REFUSAL);
      return 1;
    }
    const harnesses = typeof flags.harness === 'string'
      ? flags.harness.split(',').map((s) => s.trim()).filter(Boolean)
      : ['claude', 'opencode'];
    const result = applyHarnessSettings(root, { config, agent, routine, harnesses });
    appendAudit(root, {
      event: 'harness.applied',
      actor: 'customer_cli',
      by: typeof flags.by === 'string' ? flags.by : 'the founder',
      agent,
      routine,
      files: result.applied.map((item) => item.path),
    });
    for (const item of result.applied) {
      say(`govern: applied and verified ${item.harness} settings at ${item.path}`);
    }
    return 0;
  }
  const settings = agent
    ? harnessSettingsForAgent(root, config, agent, { routine })
    : harnessSettingsForAgent(root, config, null, { routine });
  say('Claude Code — .claude/settings.json');
  say(JSON.stringify(settings.claude.settings, null, 2));
  say('');
  say('OpenCode — opencode.json');
  say(JSON.stringify(settings.opencode.settings, null, 2));
  say('');
  for (const note of settings.notes) say(`  ${note}`);
  if (agent) {
    say('');
    say(`  The same rules travel with the agent in .opencode/agents/${agent}.md.`);
    say(`  Claude Code's agent file can only remove tools, so the "ask" half of the gate`);
    say(`  stays in the project settings: ${settings.claude.agentTools || 'nothing to remove'}`);
  }
  return 0;
}

/**
 * The dashboard, on a page or on a local server.
 */
async function showDashboard(root, flags) {
  if (flags.hud) {
    // **The live HUD on luros.app (#431).** Read only, on this machine, and
    // for the projects the customer asked for. See scripts/hud-bridge.mjs.
    return runHud(root, {
      module: typeof flags.module === 'string' ? flags.module : 'search',
      open: flags['no-open'] !== true,
      print: say,
    });
  }
  if (flags.write) {
    const model = collectDashboard(root);
    const file = resolve(String(flags.write));
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, renderDashboardHtml(model), 'utf8');
    say(`govern: wrote the dashboard to ${file}`);
    return 0;
  }
  if (flags.serve) {
    const port = Number(flags.port ?? 8787);
    const { url } = await serveDashboard(root, { port });
    say(`govern: the dashboard is on ${url}`);
    say('govern: it runs on this machine only, and it stops when you stop it.');
    // **The server keeps the process alive.** A command that printed a
    // URL and exited would leave the founder with a page that goes dead
    // the moment they look away from the terminal.
    await new Promise(() => {});
    return 0;
  }
  const model = collectDashboard(root);
  say(renderDashboardText(model));
  return 0;
}

/**
 * The dashboard as text, for a terminal.
 *
 * **The same model, drawn for a terminal.** A founder with a terminal open
 * and no browser should not have to start a server to see what is
 * waiting.
 */
function renderDashboardText(model) {
  const lines = [];
  const company = model.company ?? {};
  lines.push('');
  lines.push(`  ${company.name ?? 'Your marketing team'}`);
  if (company.tagline) lines.push(`  ${company.tagline}`);
  lines.push('');
  lines.push('  What happens next');
  for (const line of model.next) lines.push(`    ${line}`);
  lines.push('');
  lines.push('  Waiting for you');
  if (model.approvals.length === 0) {
    lines.push('    Nothing.');
  } else {
    for (const request of model.approvals) {
      lines.push(`    ${request.summary}`);
      lines.push(`      ${request.id}`);
    }
  }
  lines.push('');
  lines.push('  Working now');
  if (model.active.length === 0) {
    lines.push('    Nothing.');
  } else {
    for (const task of model.active) {
      lines.push(`    ${task.title} — ${task.status_word}${task.stuck ? ' (stuck)' : ''}`);
    }
  }
  lines.push('');
  lines.push('  Finished');
  if (model.completed.length === 0) {
    lines.push('    Nothing yet.');
  } else {
    for (const task of model.completed.slice(-10)) {
      lines.push(`    ${task.title}${task.deliverable ? ` — ${task.deliverable}` : ''}`);
    }
  }
  lines.push('');
  lines.push('  Results');
  if (model.performance?.available) {
    for (const metric of model.performance.metrics) {
      lines.push(`    ${metric.label}: ${metric.value}${metric.unit ? ` ${metric.unit}` : ''}`);
    }
  } else {
    lines.push(`    ${model.performance?.reason ?? 'Not measurable.'}`);
  }
  lines.push('');
  lines.push('  What it has cost');
  if (model.spend?.available) {
    lines.push(`    ${model.spend.total ?? '—'}${model.spend.currency ? ` ${model.spend.currency}` : ''}`);
  } else {
    lines.push(`    ${model.spend?.reason ?? 'Not measurable.'}`);
  }
  lines.push('');
  lines.push('  Problems');
  if (model.exceptions.length === 0) {
    lines.push('    None.');
  } else {
    for (const entry of model.exceptions) lines.push(`    ${entry.title}`);
  }
  lines.push('');
  return lines.join('\n');
}

/**
 * The command line.
 *
 * **Every command prints what it did and returns a code that says
 * whether it worked.** The kit's other commands work the same way, and a
 * script that calls this one needs to be able to trust the code.
 */
export async function main(argv = []) {
  // **The command is the first word that is not a flag.** The flags and
  // the command can be in either order, because a person who is in a
  // hurry should not have to remember which comes first.
  const { flags, positional } = parseFlags(argv);
  const command = positional[0];
  const rest = positional.slice(1);
  const root = projectRoot(flags);

  switch (command) {
    case 'init':
      return initProject(root);
    case 'show': {
      const { config, problems } = readPermissions(root);
      showPolicy(root, { config, problems });
      showAgents(root, config);
      showRoutines(root, config);
      return 0;
    }
    case 'status':
      return showStatus(root);
    case 'set':
      return setPermission(root, flags);
    case 'allow':
      return setPermission(root, flags, 'autonomous');
    case 'deny':
      return setPermission(root, flags, 'denied');
    case 'request':
      return requestPermission(root, flags);
    case 'approve':
      return answerRequest(root, rest[0], 'approved', flags);
    case 'reject':
      return answerRequest(root, rest[0], 'denied', flags);
    case 'pause':
      return pauseOrResume(root, flags, true);
    case 'resume':
      return pauseOrResume(root, flags, false);
    case 'revoke':
      return revoke(root, flags);
    case 'audit':
      return showAudit(root, flags);
    case 'harness':
      return showHarness(root, flags);
    case 'preflight': {
      const agent = typeof flags.agent === 'string' ? flags.agent : null;
      const routine = typeof flags.routine === 'string' ? flags.routine : null;
      const autonomy = typeof flags.autonomy === 'string' ? flags.autonomy : null;
      const requiredCategories = typeof flags.categories === 'string'
        ? flags.categories.split(',').map((s) => s.trim()).filter(Boolean)
        : null;
      const outcome = preflightGovernanceCheck({
        projectRoot: root,
        agent,
        routine,
        autonomy,
        requiredCategories,
        action: typeof flags.action === 'string' ? flags.action : null,
        target: subject(flags),
      });
      if (flags.json === true) {
        say(JSON.stringify(outcome));
      } else {
        say(outcome.allowed ? `allowed — ${outcome.reason}` : `blocked (${outcome.code}) — ${outcome.reason}`);
      }
      return outcome.allowed ? 0 : 1;
    }
    case 'dashboard':
      return showDashboard(root, flags);    case 'check': {
      const category = flags.category;
      if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
        complain(`--category must be one of: ${ALL_PERMISSION_CATEGORIES.join(', ')}`);
        return 2;
      }
      const { config } = readPermissions(root);
      const outcome = checkAction({
        projectRoot: root,
        config,
        agent: typeof flags.agent === 'string' ? flags.agent : null,
        routine: typeof flags.routine === 'string' ? flags.routine : null,
        category,
        action: typeof flags.action === 'string' ? flags.action : null,
        target: subject(flags),
      });
      say(outcome.allowed ? `allowed — ${outcome.reason}` : `refused — ${outcome.reason}`);
      return outcome.allowed ? 0 : 1;
    }
    default:
      complain('usage: govern <status|show|set|allow|deny|pause|resume|revoke|approve|reject|audit|dashboard|harness|request|check|preflight|init>');
      return 2;
  }
}

/**
 * True when this module is the process entry point.
 */
function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  main(process.argv.slice(2)).then((code) => {
    process.exitCode = code ?? 0;
  });
}
