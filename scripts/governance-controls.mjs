/**
 * The controls a customer has over their team: one implementation, three
 * front doors.
 *
 * **`luros govern`, the desktop app and the local dashboard all call this
 * file.** There is one place that knows how to pause a routine, take a
 * permission away, set a spend cap or choose how much a routine may do on
 * its own, so the three cannot disagree about what a click means, and every
 * change leaves the same record in `governance/audit.jsonl`.
 *
 * **Every change names who made it and why.** The `actor` is the door the
 * customer came in by (`customer_cli`, `customer_desktop`,
 * `customer_dashboard`) and the `reason` is whatever they said. A policy
 * whose changes do not say who made them cannot be checked.
 *
 * **A routine cannot use these.** An unattended run sets
 * `LUROS_UNATTENDED_RUN`, and every control refuses while it is set. The
 * policy file is also denied to the harness and hash-checked after the run
 * (`governance-audit.mjs`); this is the third lock on the same door, and it
 * is the one that stops a run from calling the customer's own command.
 */

import { existsSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import {
  ACTION_CATEGORIES, ALL_PERMISSION_CATEGORIES, AUTONOMY_GRANTS, AUTONOMY_LEVELS,
  PERMISSION_CATEGORIES, PERMISSION_MODES, effectiveActionPermissions, effectivePermissions,
  hasExplicitSpendCap, isPaused, readPermissions, readRoutineAutonomy, revokeAccess, setPaused,
  validateSpendLimits, writePermissions,
} from './governance-permissions.mjs';
import { appendAudit } from './governance-audit.mjs';
import { applyGovernanceToProject } from './governance-harness.mjs';

/** The three doors a customer comes in by. */
export const ACTORS = Object.freeze(['customer_cli', 'customer_desktop', 'customer_dashboard']);

/** The environment variable an unattended run carries. */
export const UNATTENDED_ENV = 'LUROS_UNATTENDED_RUN';

/** An agent or routine name: lowercase words joined by hyphens. */
export const NAME = /^[a-z0-9][a-z0-9-]{0,63}$/;

/** What the three scopes are. */
export const SCOPES = Object.freeze(['project', 'agent', 'routine']);

/** The refusal an unattended run gets. */
export const UNATTENDED_REFUSAL = 'This is a customer control, and an unattended routine cannot use it.';

/**
 * Whether the process is an unattended routine run.
 *
 * @param {object} [env] the environment to read
 * @returns {boolean} whether governance controls must refuse
 */
export function isUnattended(env = process.env) {
  const value = env?.[UNATTENDED_ENV];
  return typeof value === 'string' && value !== '' && value !== '0';
}

/**
 * The agents a project has.
 *
 * **The roster is read from the project, not from the kit.**
 */
export function installedAgents(root) {
  const dir = join(root, 'agents');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && !entry.name.startsWith('_'))
    .map((entry) => entry.name)
    .sort();
}

/** The routines a project has as files. */
export function installedRoutines(root) {
  const dir = join(root, 'routines');
  if (!existsSync(dir)) return [];
  return readdirSync(dir)
    // A companion, numbered pieces included, is not a routine. The pattern is
    // written out rather than imported, because this file ships to projects
    // without `part-runtime.mjs`.
    .filter((file) => file.endsWith('.md') && !/-(?:skills-required|reference|helpers)(?:-\d+)?\.md$/.test(file))
    .map((file) => file.slice(0, -3))
    .sort();
}

function refuse(error) {
  return { ok: false, error };
}

function checkScope(control) {
  const scope = control.scope ?? 'project';
  if (!SCOPES.includes(scope)) return `scope must be one of: ${SCOPES.join(', ')}`;
  if (scope !== 'project' && (typeof control.name !== 'string' || !NAME.test(control.name))) {
    return `the ${scope} name must be lowercase words joined by hyphens`;
  }
  return null;
}

function checkCategory(category, { allowAll = false } = {}) {
  if (allowAll && category === 'ALL') return null;
  if (!ALL_PERMISSION_CATEGORIES.includes(category)) {
    return `category must be one of: ${[...ALL_PERMISSION_CATEGORIES, ...(allowAll ? ['ALL'] : [])].join(', ')}`;
  }
  return null;
}

/** The place in the policy an override lives, for a scope. */
function level(config, scope) {
  if (scope === 'agent') return config.agents ?? {};
  return config.routines ?? {};
}

/**
 * Sets one category for the project, an agent or a routine.
 *
 * `inherit` removes the override, so the level above decides again.
 */
function setMode(config, { scope, name, category, mode }) {
  if (mode !== 'inherit' && !PERMISSION_MODES.includes(mode)) {
    return { error: `mode must be one of: ${[...PERMISSION_MODES, 'inherit'].join(', ')}` };
  }
  const next = { ...config };
  if (scope === 'project') {
    if (mode === 'inherit') return { error: 'the project has nothing above it to inherit from' };
    if (ACTION_CATEGORIES.includes(category)) {
      next.actions = { ...(config.actions ?? {}), [category]: { mode } };
    } else {
      next.project = { ...(config.project ?? {}), [category]: { mode } };
    }
    return { config: next };
  }
  const key = scope === 'agent' ? 'agents' : 'routines';
  const table = { ...level(config, scope) };
  const record = { ...(table[name] ?? {}) };
  if (mode === 'inherit') delete record[category];
  else record[category] = { mode };
  table[name] = record;
  next[key] = table;
  return { config: next };
}

/** What the policy said before, for the record. */
function previousMode(config, { scope, name, category }) {
  if (scope === 'project') {
    return (ACTION_CATEGORIES.includes(category) ? config.actions?.[category] : config.project?.[category])?.mode ?? null;
  }
  return level(config, scope)[name]?.[category]?.mode ?? null;
}

/**
 * Re-writes the harness settings the project already has.
 *
 * **Only the files that are already there.** A customer who never applied
 * the settings did not ask for a settings file to appear because they
 * changed a mode. A customer who did has files that would otherwise go on
 * saying what the policy used to say.
 */
function refreshHarness(root) {
  const outcome = applyGovernanceToProject(root, { actor: 'customer_policy_change', onlyExisting: true });
  return outcome.errors.length > 0 ? { error: outcome.errors.join('; ') } : null;
}

/**
 * Applies one control, and records it.
 *
 * **Returns `{ ok, error }`, never throws on a bad request.** The three
 * front doors show the error to a person, so it is written for one.
 *
 * @param {string} root the project
 * @param {object} control `{ type, scope, name, category, mode, level, ... }`
 * @param {object} [options]
 * @param {string} [options.actor] one of `ACTORS`
 * @param {string} [options.by] who, in the customer's words
 * @param {string} [options.reason] why
 * @param {object} [options.env] the environment, for the unattended check
 * @returns {object} `{ ok, error, summary, warnings, config }`
 */
export function applyControl(root, control, { actor = 'customer_cli', by = 'the founder', reason = '', env = process.env } = {}) {
  if (isUnattended(env)) return refuse(UNATTENDED_REFUSAL);
  if (!ACTORS.includes(actor)) return refuse(`actor must be one of: ${ACTORS.join(', ')}`);
  if (!control || typeof control !== 'object') return refuse('There is no control to apply.');
  const { type } = control;
  const { config } = readPermissions(root);
  const warnings = [];
  const note = typeof reason === 'string' ? reason.slice(0, 500) : '';
  const record = { actor, by: by ?? 'the founder', reason: note };

  if (type === 'pause' || type === 'resume') {
    const problem = checkScope(control);
    if (problem) return refuse(problem);
    const scope = control.scope ?? 'project';
    const paused = type === 'pause';
    const next = setPaused(config, {
      project: scope === 'project',
      agent: scope === 'agent' ? control.name : null,
      routine: scope === 'routine' ? control.name : null,
    }, paused);
    writePermissions(root, next);
    const target = scope === 'project' ? 'project' : `${scope} ${control.name}`;
    appendAudit(root, { event: paused ? 'paused' : 'resumed', ...record, scope, target });
    return { ok: true, summary: `${paused ? 'paused' : 'resumed'} ${target}`, warnings, config: next };
  }

  if (type === 'set' || type === 'revoke') {
    const problem = checkScope(control) ?? checkCategory(control.category, { allowAll: type === 'revoke' });
    if (problem) return refuse(problem);
    const scope = control.scope ?? 'project';
    const target = scope === 'project' ? 'the whole project' : control.name;
    if (type === 'revoke') {
      // **`ALL` closes every coarse category at once**, which is what a
      // customer means by revoking a routine. One change, one record.
      const categories = control.category === 'ALL' ? PERMISSION_CATEGORIES : [control.category];
      let next = config;
      for (const category of categories) {
        next = revokeAccess(next, {
          agent: scope === 'agent' ? control.name : null,
          routine: scope === 'routine' ? control.name : null,
          category,
        });
      }
      writePermissions(root, next);
      appendAudit(root, {
        event: 'permission.revoked', ...record, scope, target, category: control.category,
        previous: control.category === 'ALL' ? null
          : previousMode(config, { scope, name: control.name, category: control.category }),
      });
      const harness = refreshHarness(root);
      if (harness?.error) warnings.push(`The harness settings were not refreshed: ${harness.error}`);
      return {
        ok: true,
        summary: `${target} can no longer ${control.category === 'ALL' ? 'do anything' : control.category.toLowerCase()}`,
        warnings,
        config: next,
      };
    }
    const outcome = setMode(config, { scope, name: control.name, category: control.category, mode: control.mode });
    if (outcome.error) return refuse(outcome.error);
    if (control.mode === 'autonomous' && (control.category === 'SPEND' || control.category === 'ad_spend')
      && !hasExplicitSpendCap(outcome.config)) {
      warnings.push('Spending stays on approval until a spend cap is set. Autonomous spending needs a number.');
    }
    writePermissions(root, outcome.config);
    appendAudit(root, {
      event: 'permission.set', ...record, scope, target, category: control.category, mode: control.mode,
      previous: previousMode(config, { scope, name: control.name, category: control.category }),
    });
    const harness = refreshHarness(root);
    if (harness?.error) warnings.push(`The harness settings were not refreshed: ${harness.error}`);
    return { ok: true, summary: `${target}: ${control.category} is now ${control.mode}`, warnings, config: outcome.config };
  }

  if (type === 'preset') {
    const scope = control.scope ?? 'routine';
    if (scope === 'project') return refuse('A preset is for an agent or a routine; the project has its own settings.');
    const problem = checkScope({ ...control, scope });
    if (problem) return refuse(problem);
    if (!AUTONOMY_LEVELS.includes(control.level)) {
      return refuse(`level must be one of: ${AUTONOMY_LEVELS.join(', ')}`);
    }
    const grant = AUTONOMY_GRANTS[control.level];
    let next = config;
    for (const category of PERMISSION_CATEGORIES) {
      next = setMode(next, { scope, name: control.name, category, mode: grant[category] }).config;
    }
    writePermissions(root, next);
    appendAudit(root, {
      event: 'permission.preset', ...record, scope, target: control.name, level: control.level,
    });
    const harness = refreshHarness(root);
    if (harness?.error) warnings.push(`The harness settings were not refreshed: ${harness.error}`);
    return { ok: true, summary: `${scope} ${control.name} now acts at "${control.level}"`, warnings, config: next };
  }

  if (type === 'spend') {
    const raw = {
      max_per_action: control.max_per_action === undefined ? config.spend_limits?.max_per_action ?? null : control.max_per_action,
      max_monthly: control.max_monthly === undefined ? config.spend_limits?.max_monthly ?? null : control.max_monthly,
    };
    const currency = control.currency ?? config.spend_limits?.currency;
    if (typeof currency === 'string' && currency.trim() !== '') {
      if (!/^[A-Za-z]{3}$/.test(currency.trim())) return refuse('currency must be a three-letter code such as GBP');
      raw.currency = currency.trim().toUpperCase();
    }
    for (const field of ['max_per_action', 'max_monthly']) {
      const value = raw[field];
      if (value === null) continue;
      if (typeof value !== 'number' || !Number.isFinite(value) || value < 0) {
        return refuse(`${field} must be a number that is not negative, or empty to remove the cap`);
      }
    }
    const checked = validateSpendLimits(raw);
    if (checked.problems.length > 0) return refuse(checked.problems[0]);
    const next = { ...config, spend_limits: checked.limits };
    writePermissions(root, next);
    appendAudit(root, {
      event: 'spend_limits.set', ...record, target: 'the whole project',
      max_per_action: checked.limits.max_per_action, max_monthly: checked.limits.max_monthly,
      currency: checked.limits.currency ?? null,
      previous: config.spend_limits ?? null,
    });
    return { ok: true, summary: 'spend cap saved', warnings, config: next };
  }

  return refuse(`Unknown control "${type}". Use pause, resume, set, revoke, preset or spend.`);
}

/**
 * What every agent and routine may do, and what stands in the way.
 *
 * **The effective permission is the intersection**, the strictest of the
 * project, the agent and the routine, which is what a run actually gets. It
 * is read from the same functions the runner reads, not recalculated here.
 *
 * @param {string} root the project
 * @returns {object} the overview the window and the dashboard draw
 */
export function governanceOverview(root) {
  const { config, problems, present, source } = readPermissions(root);
  const agentNames = new Set([...installedAgents(root), ...Object.keys(config.agents ?? {})]);
  const routineNames = new Set([...installedRoutines(root), ...Object.keys(config.routines ?? {})]);
  const overrides = (table, name) => Object.fromEntries(
    Object.entries(table?.[name] ?? {}).map(([category, entry]) => [category, entry.mode]),
  );
  const agents = [...agentNames].sort().map((name) => ({
    name,
    paused: isPaused(config, { agent: name }).paused,
    overrides: overrides(config.agents, name),
    effective: effectivePermissions({ config, agent: name, projectRoot: root }),
  }));
  const routines = [...routineNames].sort().map((name) => {
    const { autonomy } = readRoutineAutonomy(root, name);
    return {
      name,
      autonomy,
      paused: isPaused(config, { routine: name }).paused,
      overrides: overrides(config.routines, name),
      effective: effectivePermissions({ config, routine: name, projectRoot: root }),
      effectiveActions: effectiveActionPermissions({ config, routine: name, projectRoot: root }),
    };
  });
  return {
    present,
    source,
    problems,
    categories: PERMISSION_CATEGORIES,
    actionCategories: ACTION_CATEGORIES,
    modes: PERMISSION_MODES,
    levels: AUTONOMY_LEVELS,
    projectPaused: config.paused?.project === true,
    project: Object.fromEntries(PERMISSION_CATEGORIES.map((category) => [
      category,
      effectivePermissions({ config, projectRoot: root })[category],
    ])),
    spend: {
      ...(config.spend_limits ?? {}),
      capSet: hasExplicitSpendCap(config),
    },
    agents,
    routines,
  };
}

/** Where the line for an audit entry starts, for a log view. */
export function auditLines(entries, limit = 200) {
  return entries.slice(-limit).map((entry) => ({
    at: entry.at ?? entry.timestamp ?? null,
    actor: entry.actor ?? entry.by ?? entry.agent ?? 'kit',
    event: entry.event ?? 'event',
    target: entry.target ?? entry.routine ?? null,
    category: entry.category ?? null,
    detail: entry.reason || entry.detail || '',
  }));
}
