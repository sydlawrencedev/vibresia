/**
 * The permission model: what an agent may do, and how much of that the kit
 * can actually hold it to.
 *
 * **A permission category is a promise a customer can check.** READ, DRAFT,
 * MODIFY, PUBLISH and SPEND are the five things a marketing team does, and
 * a customer who installs the kit should be able to say, in one line per
 * category, what their team is allowed to do without them. A model with
 * forty action names is a model nobody reads, and a model nobody reads is
 * a model nobody trusts.
 *
 * **The model is enforced where it can be, and it says where it cannot.**
 * The kit runs inside somebody else's session, so it cannot stop a model
 * from typing. What it can do is refuse its own actions, ask the harness
 * to refuse a tool call, and write down what happened. The boundary between
 * those two is written into the model itself — `ENFORCEMENT` below — rather
 * than left to a reader to work out, because a permission model that
 * overstates its own power is worse than no permission model at all.
 *
 * **The effective permission is the intersection of three grants.** The
 * project says what the business allows, the agent says what it is for, and
 * the routine says what the job needs. An agent cannot have more than the
 * project allows, and a routine cannot have more than the agent is
 * allowed, so the effective permission is the most restrictive of the three.
 * There is no path by which a grant at a lower level widens one at a higher
 * level, which is what makes "agents cannot exceed their granted
 * permissions" a property of the model rather than a sentence in a prompt.
 *
 * **The routine's own `autonomy` is the only place a routine's authority is
 * declared.** The ladder already exists, the manifest already checks it,
 * and a second declaration in the permission file would be a second system
 * that could disagree with the first. So the ladder is read and mapped, and
 * the mapping is a table in this file rather than a rule spread across the
 * tree.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { parseFrontmatter } from './frontmatter.mjs';

/**
 * The five permission categories, lowest first.
 *
 * **The order is the order of consequence.** Reading cannot reach a
 * customer. Drafting cannot either. Modifying changes something the
 * business owns. Publishing puts something in front of a customer. Spending
 * commits money. A category that costs nothing to abuse sits below a
 * category that does, and the defaults follow the same order.
 */
export const PERMISSION_CATEGORIES = ['READ', 'DRAFT', 'MODIFY', 'PUBLISH', 'SPEND'];

/**
 * Granular high-impact action sub-classifications.
 *
 * **Coarse categories remain the ceiling; granular actions narrow within them.**
 * A customer can allow `pr_create` while keeping `website_publish` and
 * `social_publish` on approval, and `account_permission_change` defaults to
 * `denied` so no routine can alter permissions or accounts on its own.
 */
export const ACTION_CATEGORIES = Object.freeze([
  'file_modify',
  'pr_create',
  'website_publish',
  'social_publish',
  'external_comms',
  'ad_spend',
  'account_permission_change',
]);

/** Every coarse category and granular action category the model recognises. */
export const ALL_PERMISSION_CATEGORIES = Object.freeze([
  ...PERMISSION_CATEGORIES,
  ...ACTION_CATEGORIES,
]);

/** Parent coarse category for each granular action sub-classification. */
export const ACTION_PARENT_CATEGORY = Object.freeze({
  file_modify: 'MODIFY',
  pr_create: 'MODIFY',
  website_publish: 'PUBLISH',
  social_publish: 'PUBLISH',
  external_comms: 'PUBLISH',
  ad_spend: 'SPEND',
  account_permission_change: 'MODIFY',
});

/** Safe new-customer defaults for granular high-impact actions. */
export const DEFAULT_ACTION_MODES = Object.freeze({
  file_modify: 'approval',
  pr_create: 'approval',
  website_publish: 'approval',
  social_publish: 'approval',
  external_comms: 'approval',
  ad_spend: 'approval',
  account_permission_change: 'denied',
});

/** Plain-language descriptions for granular high-impact actions. */
export const ACTION_MEANING = Object.freeze({
  file_modify: {
    title: 'Modify files',
    parent: 'MODIFY',
    means: 'Edit existing source, content, or configuration files in your project.',
  },
  pr_create: {
    title: 'Create pull request',
    parent: 'MODIFY',
    means: 'Push a branch and open a pull request for human review.',
  },
  website_publish: {
    title: 'Publish to website',
    parent: 'PUBLISH',
    means: 'Deploy or publish content changes live on your website.',
  },
  social_publish: {
    title: 'Publish to social channels',
    parent: 'PUBLISH',
    means: 'Post publicly to social accounts under your brand.',
  },
  external_comms: {
    title: 'Send external communications',
    parent: 'PUBLISH',
    means: 'Send emails, outreach, or messages to prospects or customers.',
  },
  ad_spend: {
    title: 'Commit ad spend',
    parent: 'SPEND',
    means: 'Create, activate, or increase budget on paid advertising campaigns.',
  },
  account_permission_change: {
    title: 'Change account or governance permissions',
    parent: 'MODIFY',
    means: 'Modify permission policy, billing roles, credentials, or account access.',
  },
});

/** Default numeric spend caps (null means no autonomous cap is configured). */
export const DEFAULT_SPEND_LIMITS = Object.freeze({
  max_per_action: null,
  max_monthly: null,
});

/**
 * The three modes a category can be in for an actor.
 *
 *   autonomous — the actor may act on its own.
 *   approval   — the actor may act only after a person has approved it.
 *   denied     — the actor may not act at all, and no approval can change
 *                that. Denied is not the same as approval: an approval is
 *                a decision, and a denial is the absence of the authority
 *                to ask.
 */
export const PERMISSION_MODES = ['autonomous', 'approval', 'denied'];

/**
 * What each category means, in the words a customer would use.
 *
 * **These are the sentences a founder reads before they tick a box.** A
 * category whose meaning needs a paragraph is a category nobody can be
 * asked to decide about, so each one is a single plain sentence and the
 * examples are the actions it covers.
 */
export const CATEGORY_MEANING = {
  READ: {
    title: 'Read',
    means: 'Read analytics, research competitors, and read the content on your website.',
    examples: [
      'Pull a report from your analytics',
      'Look at what a competitor is publishing',
      'Read the pages on your own site',
    ],
  },
  DRAFT: {
    title: 'Draft',
    means: 'Write marketing copy, prepare campaigns, draft outreach, and propose improvements to your website.',
    examples: [
      'Write a blog post for you to check',
      'Prepare a launch campaign',
      'Draft an email to a prospect',
      'Propose a change to a landing page',
    ],
  },
  MODIFY: {
    title: 'Modify',
    means: 'Change the content on your website, update metadata, and change configuration.',
    examples: [
      'Edit a page on your site',
      'Change a page title or meta description',
      'Change a setting in your project',
    ],
  },
  PUBLISH: {
    title: 'Publish',
    means: 'Put content in front of customers, and send anything outside the business.',
    examples: [
      'Publish a post or a page',
      'Send an email or a message to a prospect',
      'Push a change live',
    ],
  },
  SPEND: {
    title: 'Spend',
    means: 'Launch paid advertising, commit money, and buy anything that costs.',
    examples: [
      'Turn on a paid advert',
      'Agree a sponsorship',
      'Buy a service or a dataset',
    ],
  },
};

/**
 * The mode each category has when nothing has been configured.
 *
 * **Reading and drafting are autonomous; everything that reaches the
 * customer or the bank is not.** The default is the safe answer for the
 * three categories where a mistake is expensive and public, and the
 * permissive answer for the two where it is not. A customer who wants a
 * different default changes one line in `governance/permissions.json`.
 */
export const DEFAULT_MODES = Object.freeze({
  READ: 'autonomous',
  DRAFT: 'autonomous',
  MODIFY: 'approval',
  PUBLISH: 'approval',
  SPEND: 'approval',
});

/**
 * How each rung of the autonomy ladder maps onto the categories.
 *
 * **The ladder already says how far a routine may go, so the model reads it
 * rather than replacing it.** `observe` reads and reports. `draft`
 * prepares work for a person. `act-with-review` makes the change and leaves
 * it in review. `act` makes the change and lets it reach people.
 *
 * Two decisions are worth naming:
 *
 *   - **SPEND is never autonomous.** The ladder has no rung about money,
 *     and there is no rung it should have. The most a routine can be is
 *     `act`, and `act` still spends nothing without a person.
 *
 *   - **`act-with-review` may modify on its own, because the change lands
 *     in review.** That is the whole meaning of the rung, and it is
 *     allowed to show through — but only when the project lets it. The
 *     project's own mode for MODIFY is the ceiling, so a project that
 *     requires approval for every modification keeps that requirement even
 *     for a routine that says it may act.
 */
export const AUTONOMY_GRANTS = Object.freeze({
  observe: {
    READ: 'autonomous',
    DRAFT: 'denied',
    MODIFY: 'denied',
    PUBLISH: 'denied',
    SPEND: 'denied',
  },
  draft: {
    READ: 'autonomous',
    DRAFT: 'autonomous',
    MODIFY: 'approval',
    PUBLISH: 'approval',
    SPEND: 'approval',
  },
  'act-with-review': {
    READ: 'autonomous',
    DRAFT: 'autonomous',
    MODIFY: 'autonomous',
    PUBLISH: 'approval',
    SPEND: 'approval',
  },
  act: {
    READ: 'autonomous',
    DRAFT: 'autonomous',
    MODIFY: 'autonomous',
    PUBLISH: 'autonomous',
    SPEND: 'approval',
  },
});

/**
 * The autonomy levels the ladder has, lowest first.
 *
 * **The model knows the ladder so it can read it, not so it can extend
 * it.** A level the kit does not recognise is a routine the model cannot
 * reason about, and it is reported rather than guessed at.
 */
export const AUTONOMY_LEVELS = Object.freeze(Object.keys(AUTONOMY_GRANTS));

/**
 * What can be enforced, and what cannot.
 *
 * **This is the honest part of the model, and it lives in the model.**
 *
 * The kit runs inside Claude Code and OpenCode. It cannot intercept a tool
 * call, it cannot sandbox a process, and it cannot stop a model from
 * typing. What it can do is:
 *
 *   - **ask the harness to refuse a tool call**, which both harnesses can
 *     do and which is the strongest enforcement available;
 *   - **refuse its own actions**, so anything the kit itself does goes
 *     through the gate;
 *   - **write down what happened**, which is detection rather than
 *     prevention.
 *
 * The categories are not equally enforceable, and saying so is the point:
 *
 *   - READ, DRAFT and MODIFY are tool calls. The harness can ask for a
 *     person before Edit or Write runs, and that ask is a real gate.
 *   - PUBLISH is usually a shell command or an API call. The harness can
 *     ask before any shell command, but it cannot tell a publish command
 *     from any other command, so the gate is coarse.
 *   - SPEND is a request to a billing API. There is no tool to deny and no
 *     command to match, so the harness can do nothing about it at all.
 *
 * A model that claimed to stop an agent spending money would be lying, and
 * a customer who found out would stop trusting the rest of it.
 */
export const ENFORCEMENT = Object.freeze({
  READ: {
    harness: 'enforced',
    kit: 'enforced',
    note:
      'Reading is a tool call, so the harness can deny it outright and the kit can refuse to read on a denied category.',
  },
  DRAFT: {
    harness: 'enforced',
    kit: 'enforced',
    note:
      'Writing a draft is a tool call. The harness can allow it, and the kit can require that a draft never lands outside the drafts area without a review.',
  },
  MODIFY: {
    harness: 'enforced',
    kit: 'enforced',
    note:
      'Editing is a tool call, and both harnesses can ask the person before it runs. That ask is a real gate, and it is the closest thing to a sandbox the kit can get.',
  },
  PUBLISH: {
    harness: 'partial',
    kit: 'enforced',
    note:
      'Publishing is usually a shell command or an API call. The harness can ask before any shell command but cannot tell a publish command from another, so the harness gate is coarse and the kit gate is exact.',
  },
  SPEND: {
    harness: 'advisory',
    kit: 'enforced',
    note:
      'Spending is a request to a billing API. No harness rule can match it, so the harness can do nothing; the kit refuses to spend without a recorded approval, and the audit trail is the record.',
  },
});

/**
 * The whole boundary, in one place.
 *
 * **Three levels of promise, and the middle one is the honest one.**
 * Enforced means the kit or the harness refuses. Partial means the gate
 * exists but is wider than the category. Advisory means the kit can only
 * record what happened, and the instruction to the model is advice.
 */
export const ENFORCEMENT_BOUNDARY = Object.freeze({
  enforced:
    'The kit refuses the action itself, and the harness can be told to refuse the tool call.',
  partial:
    'The gate exists but it is wider than the category: the harness asks before every command of that kind, not before this one.',
  advisory:
    'The kit can only record what happened. The instruction to the model is advice, and a model that ignores it is not stopped by anything in this kit.',
});

/**
 * The directory a project keeps its governance in.
 *
 * **The same name in the kit and in a project, holding the same files.**
 * The kit is a project-shaped tree — it has its own state file, its own
 * agents and its own routines — so the governance directory sits beside
 * them at the root, and running the kit's own commands inside the kit reads
 * the kit's own policy.
 */
export const GOVERNANCE_DIR = 'governance';

/** The file the policy lives in. */
export const PERMISSIONS_FILE = 'permissions.json';

/** The path of the policy file inside a project root. */
export function permissionsPath(projectRoot) {
  return join(projectRoot, GOVERNANCE_DIR, PERMISSIONS_FILE);
}

/**
 * The modes, from the most permissive to the least.
 *
 * **The order is what makes "the most restrictive of the three" a single
 * comparison.** `denied` is at the bottom because it is the only mode that
 * no approval can lift.
 */
const RESTRICTIVENESS = { autonomous: 0, approval: 1, denied: 2 };

/**
 * The most restrictive of the modes given.
 *
 * **A mode nobody mentioned does not vote.** An agent that says nothing
 * about PUBLISH has not been granted PUBLISH at the agent level, so the
 * project and the routine decide. That is what lets a project be the
 * ceiling and a routine be the narrowing without either having to restate
 * the other.
 */
function mostRestrictive(modes) {
  let worst = 'autonomous';
  for (const mode of modes) {
    if (mode === undefined || mode === null) continue;
    if (RESTRICTIVENESS[mode] > RESTRICTIVENESS[worst]) worst = mode;
  }
  return worst;
}

/**
 * Validates optional numeric spend limits.
 *
 * **A broken limit is ignored (treated as null), never silently widened.**
 * Negative, non-numeric, or inconsistent limits are reported as problems so
 * `SPEND` / `ad_spend` fail closed to `approval`.
 */
export function validateSpendLimits(raw) {
  const problems = [];
  const limits = { max_per_action: null, max_monthly: null };
  if (raw === undefined || raw === null) return { limits, problems };
  if (typeof raw !== 'object' || Array.isArray(raw)) {
    problems.push('spend_limits must be an object with optional numeric max_per_action and max_monthly; it was ignored.');
    return { limits, problems };
  }
  for (const field of ['max_per_action', 'max_monthly']) {
    const value = raw[field];
    if (value === undefined || value === null) continue;
    if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
      problems.push(`spend_limits.${field} must be a non-negative finite number; it was ignored.`);
      continue;
    }
    limits[field] = value;
  }
  if (typeof raw.currency === 'string' && raw.currency.trim() !== '') {
    limits.currency = raw.currency.trim();
  }
  if (
    limits.max_per_action !== null
    && limits.max_monthly !== null
    && limits.max_per_action > limits.max_monthly
  ) {
    problems.push('spend_limits.max_per_action cannot exceed spend_limits.max_monthly.');
  }
  return { limits, problems };
}

/**
 * Whether a valid explicit numeric spend cap is configured.
 *
 * **`ad_spend` and `SPEND` can never be autonomous without an explicit cap.**
 */
export function hasExplicitSpendCap(config) {
  const { limits, problems } = validateSpendLimits(config?.spend_limits);
  if (problems.length > 0) return false;
  return (typeof limits.max_per_action === 'number' && Number.isFinite(limits.max_per_action) && limits.max_per_action >= 0)
    || (typeof limits.max_monthly === 'number' && Number.isFinite(limits.max_monthly) && limits.max_monthly >= 0);
}

/**
 * Checks a candidate spend amount against configured numeric spend caps.
 */
export function validateSpendAmount(config, { amount, monthlySpent = 0 } = {}) {
  const { limits, problems } = validateSpendLimits(config?.spend_limits);
  if (problems.length > 0) {
    return { ok: false, reason: problems[0], limits };
  }
  if (typeof amount !== 'number' || !Number.isFinite(amount) || amount < 0) {
    return { ok: false, reason: 'Spend amount must be a non-negative finite number.', limits };
  }
  if (typeof monthlySpent !== 'number' || !Number.isFinite(monthlySpent) || monthlySpent < 0) {
    return { ok: false, reason: 'Monthly spend total must be a non-negative finite number.', limits };
  }
  if (limits.max_per_action !== null && amount > limits.max_per_action) {
    return {
      ok: false,
      reason: `Spend amount ${amount} exceeds max_per_action cap of ${limits.max_per_action}.`,
      limits,
    };
  }
  if (limits.max_monthly !== null && monthlySpent + amount > limits.max_monthly) {
    return {
      ok: false,
      reason: `Spend amount ${amount} (monthly total ${monthlySpent + amount}) exceeds max_monthly cap of ${limits.max_monthly}.`,
      limits,
    };
  }
  return { ok: true, reason: null, limits };
}

/**
 * The policy a project starts with.
 *
 * **Every category is written down, even where the default is obvious.**
 * The customer opens one file and sees the whole policy, and a change is a
 * change to a line they can read rather than to a key somewhere else.
 */
export function defaultPermissions() {
  const project = {};
  for (const category of PERMISSION_CATEGORIES) {
    project[category] = { mode: DEFAULT_MODES[category] };
  }
  const actions = {};
  for (const action of ACTION_CATEGORIES) {
    actions[action] = { mode: DEFAULT_ACTION_MODES[action] };
  }
  return {
    version: 1,
    project,
    actions,
    spend_limits: { ...DEFAULT_SPEND_LIMITS },
    agents: {},
    routines: {},
    paused: { project: false, agents: [], routines: [] },
  };
}

/**
 * Reads a mode out of a record, or null when it says nothing usable.
 *
 * **A mode the model does not recognise is reported, not guessed at.** A
 * permission file that says `"PUBLISH": "sometimes"` is a file the model
 * cannot honour, and honouring it as something else would be a grant
 * nobody gave.
 */
function readMode(entry) {
  if (entry === undefined || entry === null) return null;
  if (typeof entry === 'string') {
    return PERMISSION_MODES.includes(entry) ? entry : null;
  }
  if (typeof entry === 'object' && typeof entry.mode === 'string') {
    return PERMISSION_MODES.includes(entry.mode) ? entry.mode : null;
  }
  return null;
}

/**
 * Reads the policy of a project.
 *
 * **A file that cannot be read is a file the model does not trust, and the
 * answer to that is to use the defaults and say so.** The problems are
 * returned rather than thrown, because a project with a broken policy
 * should still run the routines that do not need a permission, and should
 * be told which parts of the policy were ignored.
 */
export function readPermissions(projectRoot) {
  const file = permissionsPath(projectRoot);
  const problems = [];
  if (!existsSync(file)) {
    return { config: defaultPermissions(), problems, source: null, present: false };
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    problems.push(`The permission file could not be read: ${err.message}`);
    return { config: defaultPermissions(), problems, source: file, present: true };
  }
  let raw;
  try {
    raw = JSON.parse(text);
  } catch (err) {
    problems.push(`The permission file is not valid JSON: ${err.message}`);
    return { config: defaultPermissions(), problems, source: file, present: true };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    problems.push('The permission file is not a JSON object');
    return { config: defaultPermissions(), problems, source: file, present: true };
  }

  const config = defaultPermissions();
  const project = raw.project && typeof raw.project === 'object' ? raw.project : {};
  for (const category of PERMISSION_CATEGORIES) {
    const mode = readMode(project[category]);
    if (project[category] !== undefined && mode === null) {
      problems.push(`The project says "${category}" is in a mode the model does not know; it was ignored.`);
      continue;
    }
    if (mode !== null) config.project[category] = { mode };
  }

  const rawActions = raw.actions && typeof raw.actions === 'object' && !Array.isArray(raw.actions)
    ? raw.actions
    : {};
  for (const action of ACTION_CATEGORIES) {
    const entry = rawActions[action] !== undefined ? rawActions[action] : project[action];
    const mode = readMode(entry);
    if (entry !== undefined && mode === null) {
      problems.push(`The policy says "${action}" is in a mode the model does not know; it was ignored.`);
      continue;
    }
    if (mode !== null) config.actions[action] = { mode };
  }

  const rawSpendLimits = raw.spend_limits ?? (
    (project.SPEND && typeof project.SPEND === 'object' && ('max_per_action' in project.SPEND || 'max_monthly' in project.SPEND))
      ? project.SPEND
      : (rawActions.ad_spend && typeof rawActions.ad_spend === 'object' && ('max_per_action' in rawActions.ad_spend || 'max_monthly' in rawActions.ad_spend))
        ? rawActions.ad_spend
        : null
  );
  const spendChecked = validateSpendLimits(rawSpendLimits);
  config.spend_limits = spendChecked.limits;
  problems.push(...spendChecked.problems);

  if (raw.limits && typeof raw.limits === 'object' && !Array.isArray(raw.limits)) {
    const limits = {};
    if (typeof raw.limits.max_runtime_ms === 'number' && Number.isFinite(raw.limits.max_runtime_ms) && raw.limits.max_runtime_ms > 0) {
      limits.max_runtime_ms = raw.limits.max_runtime_ms;
    }
    if (typeof raw.limits.max_retries === 'number' && Number.isInteger(raw.limits.max_retries) && raw.limits.max_retries >= 0) {
      limits.max_retries = raw.limits.max_retries;
    }
    if (Object.keys(limits).length > 0) config.limits = limits;
  }

  for (const level of ['agents', 'routines']) {
    const source = raw[level] && typeof raw[level] === 'object' ? raw[level] : {};
    for (const [name, grants] of Object.entries(source)) {
      if (!grants || typeof grants !== 'object' || Array.isArray(grants)) {
        problems.push(`The ${level} entry for "${name}" is not a set of permissions; it was ignored.`);
        continue;
      }
      const record = {};
      for (const category of ALL_PERMISSION_CATEGORIES) {
        const mode = readMode(grants[category]);
        if (grants[category] !== undefined && mode === null) {
          problems.push(`The ${level} entry for "${name}" says "${category}" is in a mode the model does not know; it was ignored.`);
          continue;
        }
        if (mode !== null) record[category] = { mode };
      }
      config[level][name] = record;
    }
  }

  const paused = raw.paused && typeof raw.paused === 'object' ? raw.paused : {};
  config.paused = {
    project: paused.project === true || paused.all === true,
    agents: Array.isArray(paused.agents) ? paused.agents.filter((x) => typeof x === 'string') : [],
    routines: Array.isArray(paused.routines) ? paused.routines.filter((x) => typeof x === 'string') : [],
  };

  return { config, problems, source: file, present: true };
}

/**
 * Writes the policy of a project.
 *
 * **The file is written whole, in a stable order.** A permission file that
 * reorders itself on every write is a file nobody can diff, and a diff is
 * how a customer sees what changed about who is allowed to do what.
 */
export function writePermissions(projectRoot, config) {
  const file = permissionsPath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  const { limits } = validateSpendLimits(config?.spend_limits);
  const out = {
    version: config.version ?? 1,
    project: {},
    actions: {},
    spend_limits: limits,
    ...(config.limits ? { limits: config.limits } : {}),
    agents: {},
    routines: {},
    paused: {
      project: Boolean(config.paused?.project || config.paused?.all),
      agents: [...(config.paused?.agents ?? [])].sort(),
      routines: [...(config.paused?.routines ?? [])].sort(),
    },
  };
  for (const category of PERMISSION_CATEGORIES) {
    const mode = config.project?.[category]?.mode ?? DEFAULT_MODES[category];
    out.project[category] = { mode };
  }
  for (const action of ACTION_CATEGORIES) {
    const mode = readMode(config.actions?.[action]) ?? readMode(config.project?.[action]) ?? DEFAULT_ACTION_MODES[action];
    out.actions[action] = { mode };
  }
  for (const level of ['agents', 'routines']) {
    const source = config[level] ?? {};
    for (const name of Object.keys(source).sort()) {
      const record = {};
      for (const category of ALL_PERMISSION_CATEGORIES) {
        const mode = readMode(source[name]?.[category]);
        if (mode === null) continue;
        record[category] = { mode };
      }
      out[level][name] = record;
    }
  }
  writeFileSync(file, `${JSON.stringify(out, null, 2)}\n`, 'utf8');
  return file;
}

/**
 * The SHA-256 fingerprint of the project's effective policy file.
 */
export function policyHash(projectRoot, config = null) {
  const file = permissionsPath(projectRoot);
  if (projectRoot && existsSync(file)) {
    return createHash('sha256').update(readFileSync(file)).digest('hex');
  }
  return createHash('sha256').update(JSON.stringify(config ?? defaultPermissions())).digest('hex');
}

/**
 * The autonomy a routine declares in its own frontmatter.
 *
 * **The routine file is the only place a routine's own standard is
 * written.** Reading it here rather than copying it into the permission
 * file is what stops the two from becoming two systems: there is one
 * declaration, and the model reads it.
 *
 * A routine that cannot be read has no declared standard, and the model
 * gives it the least authority there is rather than the most.
 */
export function readRoutineAutonomy(projectRoot, routine) {
  const file = join(projectRoot, 'routines', `${routine}.md`);
  if (!existsSync(file)) return { autonomy: null, needsReview: [], found: false };
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return { autonomy: null, needsReview: [], found: false };
  }
  let data;
  try {
    ({ data } = parseFrontmatter(text));
  } catch {
    return { autonomy: null, needsReview: [], found: false };
  }
  const autonomy = typeof data.autonomy === 'string' ? data.autonomy : null;
  const needsReview = Array.isArray(data.needs_review)
    ? data.needs_review.filter((x) => typeof x === 'string' && x.trim() !== '')
    : [];
  return { autonomy, needsReview, found: true };
}

/**
 * The grant a routine holds, from its ladder rung.
 *
 * **The ladder is mapped, not extended.** A routine that declares an
 * autonomy the kit does not have is reported and given the least authority,
 * because a rung nobody recognises is a rung nobody has checked.
 */
export function routineGrant(autonomy) {
  if (autonomy === null || autonomy === undefined) return { ...AUTONOMY_GRANTS.observe };
  const grant = AUTONOMY_GRANTS[autonomy];
  if (!grant) return { ...AUTONOMY_GRANTS.observe };
  return { ...grant };
}

/**
 * The coarse categories a routine requires to execute at its declared autonomy rung.
 */
export function requiredCategoriesForAutonomy(autonomy) {
  switch (autonomy) {
    case 'act':
      return ['READ', 'DRAFT', 'MODIFY', 'PUBLISH'];
    case 'act-with-review':
      return ['READ', 'DRAFT', 'MODIFY'];
    case 'draft':
      return ['READ', 'DRAFT'];
    case 'observe':
    default:
      return ['READ'];
  }
}

/**
 * The effective permission of an agent running a routine, for one category
 * (coarse category or granular action sub-classification).
 *
 * **The three grants meet and the strictest one wins.** The project says
 * what the business allows. The agent says what it is for. The routine
 * says what the job needs. A lower level can narrow what a higher level
 * allows and can never widen it, which is the whole of "agents cannot
 * exceed their granted permissions".
 *
 * The routine's own rung enters as the routine's grant, unless the policy
 * file states one for that routine, in which case the policy file speaks
 * for the routine and the rung does not. That is the only place the two
 * could disagree, and the policy file is the one that wins because it is
 * the thing the customer edited.
 */
export function effectiveMode({
  config, agent = null, routine = null, category, autonomy = null, projectRoot = null,
}) {
  if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
    throw new Error(`"${category}" is not a permission category`);
  }

  if (ACTION_CATEGORIES.includes(category)) {
    const parent = ACTION_PARENT_CATEGORY[category];
    const parentMode = effectiveMode({
      config, agent, routine, category: parent, autonomy, projectRoot,
    });
    const projectActionMode = readMode(config?.actions?.[category])
      ?? readMode(config?.project?.[category])
      ?? DEFAULT_ACTION_MODES[category];
    const agentActionMode = readMode(config?.agents?.[agent]?.[category]) ?? projectActionMode;
    let routineActionMode;
    if (routine !== null && routine !== undefined) {
      const stated = readMode(config?.routines?.[routine]?.[category]);
      if (stated !== null) {
        routineActionMode = stated;
      } else if (category === 'account_permission_change') {
        routineActionMode = 'denied';
      } else if (category === 'ad_spend') {
        const declared = autonomy !== null && autonomy !== undefined
          ? autonomy
          : readRoutineAutonomy(projectRoot ?? '', routine).autonomy;
        routineActionMode = declared === 'observe' || !declared ? 'denied' : 'approval';
      } else {
        const declared = autonomy !== null && autonomy !== undefined
          ? autonomy
          : readRoutineAutonomy(projectRoot ?? '', routine).autonomy;
        routineActionMode = routineGrant(declared)[parent];
      }
    }
    if (routineActionMode === undefined) routineActionMode = agentActionMode;
    let resolved = mostRestrictive([parentMode, projectActionMode, agentActionMode, routineActionMode]);
    if (category === 'ad_spend' && resolved === 'autonomous' && !hasExplicitSpendCap(config)) {
      resolved = 'approval';
    }
    return resolved;
  }

  const projectMode = readMode(config?.project?.[category]) ?? DEFAULT_MODES[category];
  const agentMode = readMode(config?.agents?.[agent]?.[category]) ?? projectMode;
  let routineMode;
  if (routine !== null && routine !== undefined) {
    const stated = readMode(config?.routines?.[routine]?.[category]);
    if (stated !== null) {
      routineMode = stated;
    } else {
      const declared = autonomy !== null && autonomy !== undefined
        ? autonomy
        : readRoutineAutonomy(projectRoot ?? '', routine).autonomy;
      routineMode = routineGrant(declared)[category];
    }
  }
  if (routineMode === undefined) routineMode = agentMode;
  let resolved = mostRestrictive([projectMode, agentMode, routineMode]);
  if (category === 'SPEND' && resolved === 'autonomous' && !hasExplicitSpendCap(config)) {
    resolved = 'approval';
  }
  return resolved;
}

/**
 * The effective permissions of an agent running a routine, for all five
 * coarse categories.
 *
 * **The five are read together because they are decided together.** A
 * caller that resolved them one at a time could get a picture of an agent
 * that is half of two different agents.
 */
export function effectivePermissions({
  config, agent = null, routine = null, autonomy = null, projectRoot = null,
}) {
  const out = {};
  for (const category of PERMISSION_CATEGORIES) {
    out[category] = effectiveMode({
      config, agent, routine, category, autonomy, projectRoot,
    });
  }
  return out;
}

/**
 * The effective permissions of an agent running a routine, for all granular
 * high-impact action sub-classifications.
 */
export function effectiveActionPermissions({
  config, agent = null, routine = null, autonomy = null, projectRoot = null,
}) {
  const out = {};
  for (const action of ACTION_CATEGORIES) {
    out[action] = effectiveMode({
      config, agent, routine, category: action, autonomy, projectRoot,
    });
  }
  return out;
}

/**
 * Whether the project, an agent, or a routine is paused.
 *
 * **A pause is a refusal, not a preference.** A paused agent is told it is
 * paused and is given nothing to do; it is not quietly given less to do.
 */
export function isPaused(config, { agent = null, routine = null } = {}) {
  const paused = config?.paused ?? { project: false, agents: [], routines: [] };
  if (paused.project === true || paused.all === true) {
    return { paused: true, what: 'project', name: 'project' };
  }
  const agents = Array.isArray(paused.agents) ? paused.agents : [];
  const routines = Array.isArray(paused.routines) ? paused.routines : [];
  if (agent !== null && agent !== undefined && agents.includes(agent)) {
    return { paused: true, what: 'agent', name: agent };
  }
  if (routine !== null && routine !== undefined && routines.includes(routine)) {
    return { paused: true, what: 'routine', name: routine };
  }
  return { paused: false, what: null, name: null };
}

/**
 * Pauses or resumes the project, an agent, or a routine.
 *
 * **The list is the whole of it.** Pausing is not a flag on the agent's
 * own file, because the agent's own file belongs to the kit and is
 * overwritten on every sync. It is a line in the project's policy, which
 * the customer owns.
 */
export function setPaused(config, { project = false, agent = null, routine = null }, paused = true) {
  const next = {
    ...config,
    paused: {
      project: Boolean(config?.paused?.project || config?.paused?.all),
      agents: [...(config?.paused?.agents ?? [])],
      routines: [...(config?.paused?.routines ?? [])],
    },
  };
  if (project) {
    next.paused.project = Boolean(paused);
    return next;
  }
  const list = agent !== null && agent !== undefined ? next.paused.agents : next.paused.routines;
  const name = agent !== null && agent !== undefined ? agent : routine;
  const at = list.indexOf(name);
  if (paused && at === -1) list.push(name);
  if (!paused && at !== -1) list.splice(at, 1);
  list.sort();
  return next;
}

/**
 * Revokes a category (coarse or granular) for an agent, a routine, or the whole project.
 *
 * **Revoking means denied, and not "approval".** An approval is a decision
 * somebody makes about one action; a revocation closes the door until
 * somebody opens it again on purpose. The difference matters when an agent
 * asks: a revoked agent is told the door is closed, not handed a form.
 */
export function revokeAccess(config, { agent = null, routine = null, category }) {
  if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
    throw new Error(`"${category}" is not a permission category`);
  }
  if (routine !== null && routine !== undefined) {
    const routines = { ...(config?.routines ?? {}) };
    const record = { ...(routines[routine] ?? {}) };
    record[category] = { mode: 'denied' };
    routines[routine] = record;
    return { ...config, routines };
  }
  if (agent === null || agent === undefined) {
    if (ACTION_CATEGORIES.includes(category)) {
      const actions = { ...(config?.actions ?? {}) };
      actions[category] = { mode: 'denied' };
      return { ...config, actions };
    }
    const project = { ...(config?.project ?? {}) };
    project[category] = { mode: 'denied' };
    return { ...config, project };
  }
  const agents = { ...(config?.agents ?? {}) };
  const record = { ...(agents[agent] ?? {}) };
  record[category] = { mode: 'denied' };
  agents[agent] = record;
  return { ...config, agents };
}
