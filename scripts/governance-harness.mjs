/**
 * Harness-native permission settings: the strongest enforcement the kit
 * can get, and the part it would be wrong to leave out.
 *
 * **A permission the model only writes down is advice.** The kit runs
 * inside Claude Code and OpenCode, and it cannot intercept a tool call. But
 * both harnesses have their own permission settings, and both will refuse
 * a tool call the rules cover. So the model is translated into the
 * harness's own vocabulary, and the harness does the refusing.
 *
 * **The translation is an approximation and says so.** The categories are
 * about intent — drafting, publishing, spending — and the harnesses speak
 * about tools — reading, editing, running a command. The mapping below is
 * as close as the tools allow, and the notes it carries name the places
 * where it is not close enough:
 *
 *   - **A draft and a modification are both writes.** Claude Code can
 *     tell `Write` from `Edit`, so the two can be separated there; OpenCode
 *     has one `edit` key for both, so the stricter of the two wins and
 *     the note says so.
 *
 *   - **Publishing is a command, and the harness cannot tell a publish
 *     command from any other.** The gate is `ask` on the shell, which
 *     means the person is asked more often than the category strictly
 *     needs. That is the safe direction to be wrong in.
 *
 *   - **Spending cannot be matched at all.** It is a request to a billing
 *     API, so there is no tool to deny and no command to recognise. No
 *     rule in this file can stop an agent spending money, and the file
 *     says so rather than pretending otherwise.
 *
 * **Two places, because the two harnesses work differently.** Claude Code
 * can make a tool "ask" in the project's settings, and its per-agent
 * frontmatter can only remove tools from an agent's pool. OpenCode's
 * per-agent frontmatter carries the full permission block, so an agent's
 * own rules travel with it.
 */

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import {
  PERMISSION_CATEGORIES, PERMISSION_MODES, effectivePermissions, readPermissions,
} from './governance-permissions.mjs';
import { appendAudit } from './governance-audit.mjs';

/**
 * Governance files that no agent may modify during execution.
 *
 * **Self-escalation protection is unconditional.** Denying writes to these
 * files in every generated harness configuration prevents an agent from
 * editing its own permissions or rewriting its audit trail.
 */
export const GOVERNANCE_PROTECTED_FILES = Object.freeze([
  'governance/permissions.json',
  'governance/audit.jsonl',
  'governance/approvals.jsonl',
]);

/** Explicit Claude Code deny rules for protected governance files. */
export const CLAUDE_GOVERNANCE_DENY_RULES = Object.freeze(
  GOVERNANCE_PROTECTED_FILES.flatMap((file) => [`Edit(${file})`, `Write(${file})`]),
);

/**
 * The Claude Code tools each category touches.
 *
 * **A draft is a new file and a modification is an existing one.** That
 * is not the same thing as the categories — a draft can be an edit and an
 * edit can be a draft — but it is the closest the harness's own tools get,
 * and the note in the settings says which approximation is in force.
 */
export const CLAUDE_TOOLS = Object.freeze({
  READ: ['Read', 'Glob', 'Grep', 'WebFetch', 'WebSearch'],
  DRAFT: ['Write'],
  MODIFY: ['Edit'],
  PUBLISH: ['Bash'],
  SPEND: [],
});

/**
 * The OpenCode permission actions each category touches.
 *
 * **`edit` covers every file change, so it is shared.** OpenCode has one
 * action for a new file and one for a changed file, and a separate action
 * for the shell.
 *
 * **These are the V2 names.** OpenCode's own documentation says: "In V2,
 * use `permissions`, `shell`, and `subagent` instead of `permission`,
 * `bash`, and `task`." A V1 key in a V2 configuration is a key the
 * loader does not read, so a founder who pasted the kit's output into
 * their `opencode.json` would have had a settings file that did nothing.
 */
export const OPENCODE_KEYS = Object.freeze({
  READ: ['read', 'glob', 'grep', 'list', 'webfetch', 'websearch'],
  DRAFT: ['edit'],
  MODIFY: ['edit'],
  PUBLISH: ['shell'],
  SPEND: [],
});

/**
 * The strongest mode of a set of modes.
 *
 * **Where two categories share a tool, the stricter one wins.** A
 * harness rule is one key with one value, so there is nowhere to put two
 * different answers, and the answer has to be the one that does not let
 * something through.
 */
function strictest(modes) {
  const order = ['autonomous', 'approval', 'denied'];
  let worst = 'autonomous';
  for (const mode of modes) {
    if (order.indexOf(mode) > order.indexOf(worst)) worst = mode;
  }
  return worst;
}

/**
 * The mode a harness rule carries for one mode in the model.
 *
 * **The three model modes map onto the three harness values.** An
 * autonomous action is allowed, an action that needs a person is asked
 * for, and a denied action is refused outright.
 */
function harnessValue(mode) {
  if (mode === 'denied') return 'deny';
  if (mode === 'approval') return 'ask';
  return 'allow';
}

/**
 * The harness settings for one set of permissions.
 *
 * **The notes are part of the output, not a footnote.** A settings file
 * that says "ask before every command" without saying why invites
 * somebody to delete the rule, and the rule is the enforcement.
 */
export function harnessSettings({ permissions, agent = null }) {
  const modes = {};
  for (const category of PERMISSION_CATEGORIES) {
    const mode = permissions?.[category];
    modes[category] = PERMISSION_MODES.includes(mode) ? mode : 'approval';
  }

  const claudeAllow = new Set();
  const claudeAsk = new Set();
  const claudeDeny = new Set();
  for (const category of PERMISSION_CATEGORIES) {
    const value = harnessValue(modes[category]);
    for (const tool of CLAUDE_TOOLS[category]) {
      if (value === 'allow') claudeAllow.add(tool);
      else if (value === 'ask') claudeAsk.add(tool);
      else claudeDeny.add(tool);
    }
  }
  // **A tool that is both allowed and asked for is asked for.** The
  // stricter answer wins, because a rule that appears in two lists is a
  // rule whose behaviour depends on the order the harness reads them in.
  for (const tool of claudeAsk) claudeAllow.delete(tool);
  for (const tool of claudeDeny) {
    claudeAllow.delete(tool);
    claudeAsk.delete(tool);
  }
  // **Governance files are always denied for editing and writing.**
  for (const rule of CLAUDE_GOVERNANCE_DENY_RULES) {
    claudeDeny.add(rule);
  }

  // **The V2 rule list, not the V1 map.** OpenCode V2 takes an ordered
  // list of `{ action, resource, effect }` rules, and "the last matching
  // rule wins". Each action appears once here, because the strictest
  // mode for an action is decided before the list is built.
  const shared = new Map();
  for (const category of PERMISSION_CATEGORIES) {
    for (const key of OPENCODE_KEYS[category]) {
      // **The comparison is between modes, not between harness values.**
      // Two categories can share a key, and the stricter mode is the one
      // that has to win; comparing the harness strings would compare
      // values that are not on the same scale.
      const mode = modes[category];
      const held = shared.get(key);
      shared.set(key, held ? strictest([held, mode]) : mode);
    }
  }
  const opencode = [...shared.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([action, mode]) => ({ action, resource: '*', effect: harnessValue(mode) }));
  // **`subagent` and `execute` reach the other tools.** A subagent runs
  // with its parent's permissions, and Code Mode reaches every MCP tool,
  // so both are asked for rather than allowed. The kit's own read-only
  // reviewer denies them outright; here the person is asked, because
  // this agent is meant to do work.
  if (!shared.has('subagent')) {
    opencode.push({ action: 'subagent', resource: '*', effect: 'ask' });
  }
  if (!shared.has('execute')) {
    opencode.push({ action: 'execute', resource: '*', effect: 'ask' });
  }
  // **Specific deny rules come last because in OpenCode V2 the last matching rule wins.**
  for (const file of GOVERNANCE_PROTECTED_FILES) {
    opencode.push({ action: 'edit', resource: file, effect: 'deny' });
  }

  const notes = [];
  notes.push(
    `Reading is ${modes.READ}. Drafting is ${modes.DRAFT}. Modifying is ${modes.MODIFY}. Publishing is ${modes.PUBLISH}. Spending is ${modes.SPEND}.`,
  );
  if (modes.DRAFT !== modes.MODIFY) {
    notes.push(
      'OpenCode has one key for every file change, so drafting and modifying cannot be told apart there and the stricter of the two is used. Claude Code can, because it has separate Write and Edit rules.',
    );
  }
  if (modes.PUBLISH === 'approval' || modes.PUBLISH === 'denied') {
    notes.push(
      'Publishing is a command, and no harness can tell a publish command from another. Asking before every command asks more often than the category needs, which is the safe direction to be wrong in.',
    );
  }
  notes.push(
    'Writes to governance/permissions.json, governance/audit.jsonl, and governance/approvals.jsonl are explicitly denied to prevent agents from escalating their own permissions.',
  );
  notes.push(
    'No harness rule can stop an agent spending money. Spending is a request to a billing API, so it is held by the kit\'s own gate and the audit trail, not by a rule in this file.',
  );

  return {
    modes,
    claude: {
      settings: {
        permissions: {
          allow: [...claudeAllow].sort(),
          ask: [...claudeAsk].sort(),
          deny: [...claudeDeny].sort(),
        },
      },
      // **The per-agent file can only remove tools.** Claude Code's agent
      // frontmatter carries a tool pool, not an ask, so the "ask" half of
      // the gate lives in the project settings and only the removal lives
      // with the agent.
      agentTools: [...claudeDeny].sort().join(', '),
    },
    opencode: {
      settings: { permissions: opencode },
      agentPermission: { permissions: opencode },
    },
    notes,
    agent,
  };
}

/**
 * The harness settings for an agent, from the project's policy.
 *
 * **The agent's own effective permissions are what the harness is told.**
 * The harness enforces one agent at a time, so the rules it gets are that
 * agent's, not the project's.
 */
export function harnessSettingsForAgent(projectRoot, config, agent, { routine = null } = {}) {
  const permissions = effectivePermissions({ config, agent, routine, projectRoot });
  return harnessSettings({ permissions, agent });
}

/**
 * Atomically writes a JSON file via temp file + rename.
 */
function atomicWriteJson(file, value) {
  mkdirSync(dirname(file), { recursive: true });
  const temp = `${file}.${process.pid}.${Date.now()}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, 'utf8');
  renameSync(temp, file);
}

/**
 * Reads an existing JSON object file if present, or returns an empty object.
 */
function readExistingJsonObject(file) {
  if (!existsSync(file)) return {};
  let parsed;
  try {
    parsed = JSON.parse(readFileSync(file, 'utf8'));
  } catch (err) {
    throw new Error(`${file} is not valid JSON: ${err.message}`);
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${file} is not a JSON object`);
  }
  return parsed;
}

/**
 * Writes generated harness permission configs (`.claude/settings.json` and/or
 * `opencode.json`) atomically, preserving unrelated keys, and verifies that
 * every protected governance deny rule is present on disk.
 */
export function applyHarnessSettings(projectRoot, {
  config = null,
  agent = null,
  routine = null,
  harnesses = ['claude', 'opencode'],
} = {}) {
  const root = resolve(projectRoot);
  const resolvedConfig = config ?? readPermissions(root).config;
  const settings = harnessSettingsForAgent(root, resolvedConfig, agent, { routine });
  const applied = [];

  for (const harness of harnesses) {
    if (harness === 'claude') {
      const file = join(root, '.claude', 'settings.json');
      const existing = readExistingJsonObject(file);
      const next = {
        ...existing,
        permissions: settings.claude.settings.permissions,
      };
      atomicWriteJson(file, next);
      const written = readExistingJsonObject(file);
      const deny = Array.isArray(written.permissions?.deny) ? written.permissions.deny : [];
      for (const rule of CLAUDE_GOVERNANCE_DENY_RULES) {
        if (!deny.includes(rule)) {
          throw new Error(`Verification failed: ${file} is missing required deny rule ${rule}`);
        }
      }
      rememberApplied(root, 'claude', settings.claude.settings.permissions);
      applied.push({ harness: 'claude', path: file });
    } else if (harness === 'opencode') {
      const file = join(root, 'opencode.json');
      const existing = readExistingJsonObject(file);
      const next = {
        ...existing,
        permissions: settings.opencode.settings.permissions,
      };
      atomicWriteJson(file, next);
      const written = readExistingJsonObject(file);
      const rules = Array.isArray(written.permissions) ? written.permissions : [];
      for (const protectedFile of GOVERNANCE_PROTECTED_FILES) {
        const hasDeny = rules.some(
          (entry) => entry?.action === 'edit' && entry?.resource === protectedFile && entry?.effect === 'deny',
        );
        if (!hasDeny) {
          throw new Error(`Verification failed: ${file} is missing required deny rule for ${protectedFile}`);
        }
      }
      rememberApplied(root, 'opencode', settings.opencode.settings.permissions);
      applied.push({ harness: 'opencode', path: file });
    } else {
      throw new Error(`Unsupported harness for --apply: ${harness}`);
    }
  }

  return { applied, verified: true, settings };
}

/** The harnesses `--apply` knows how to write for. */
export const APPLIABLE_HARNESSES = Object.freeze(['claude', 'opencode']);

/** Where the kit remembers what it last wrote, so it can tell its own block from the customer's. */
export const HARNESS_APPLIED_FILE = join('.luros', 'harness-applied.json');

const sha = (value) => createHash('sha256').update(JSON.stringify(value)).digest('hex');

function readApplied(root) {
  try {
    const parsed = JSON.parse(readFileSync(join(root, HARNESS_APPLIED_FILE), 'utf8'));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

/**
 * Remembers what was written, so a later refresh can tell the kit's block
 * from one the customer wrote. A function declaration, so `--apply` above
 * can call it.
 */
function rememberApplied(root, name, permissions) {
  const applied = readApplied(root);
  applied[name] = sha(permissions);
  mkdirSync(join(root, '.luros'), { recursive: true });
  atomicWriteJson(join(root, HARNESS_APPLIED_FILE), applied);
}

/**
 * Brings the project's harness settings in line with its policy, without
 * taking over settings that are the customer's.
 *
 * **The policy is only real if the harness is told.** `init` and `sync` used
 * to leave `.claude/settings.json` and `opencode.json` to a command nobody
 * ran, so the deny rules that keep a routine out of
 * `governance/permissions.json` existed only in a printout. This writes
 * them, for the harnesses the project actually has.
 *
 * **A permissions block the customer wrote is not replaced.** The kit writes
 * the block when there is none, when it is what the kit last wrote, or when
 * it is already what the policy says. When the customer has their own, only
 * the deny rules that protect the policy and the audit trail are added, and
 * the result says the rest was kept; `luros govern harness --apply` is how a
 * customer chooses to replace it.
 *
 * **It never fails the install.** A settings file that is not valid JSON is
 * the customer's, and it is left exactly as it was and reported. A run that
 * changed nothing writes no audit line, so a sync with nothing to do leaves
 * the trail alone.
 *
 * @param {string} projectRoot the project
 * @param {object} [options]
 * @param {string[]} [options.harnesses] the harnesses the project has
 * @param {string} [options.actor] who is applying, for the audit line
 * @param {boolean} [options.onlyExisting] touch only settings files that already exist
 * @returns {object} `{ applied, unchanged, kept, skipped, errors }`
 */
export function applyGovernanceToProject(projectRoot, {
  harnesses = APPLIABLE_HARNESSES, actor = 'kit_install', onlyExisting = false,
} = {}) {
  const root = resolve(projectRoot);
  const wanted = harnesses.filter((name) => APPLIABLE_HARNESSES.includes(name));
  const result = { applied: [], unchanged: [], kept: [], skipped: '', errors: [] };
  if (wanted.length === 0) {
    result.skipped = 'this project has no Claude Code or OpenCode agent files, so there are no harness settings to write';
    return result;
  }
  const { config } = readPermissions(root);
  const settings = harnessSettingsForAgent(root, config, null);
  const files = { claude: join(root, '.claude', 'settings.json'), opencode: join(root, 'opencode.json') };
  const generated = { claude: settings.claude.settings.permissions, opencode: settings.opencode.settings.permissions };
  const applied = readApplied(root);
  const written = [];
  let changed = false;

  for (const name of wanted) {
    const file = files[name];
    if (onlyExisting && !existsSync(file)) continue;
    try {
      const existing = readExistingJsonObject(file);
      const current = existing.permissions;
      const ours = current === undefined || sha(current) === sha(generated[name]) || sha(current) === applied[name];
      if (ours) {
        if (current !== undefined && sha(current) === sha(generated[name])) {
          result.unchanged.push(name);
          applied[name] = sha(generated[name]);
          continue;
        }
        atomicWriteJson(file, { ...existing, permissions: generated[name] });
        applied[name] = sha(generated[name]);
        result.applied.push(name);
        written.push(file);
        changed = true;
        continue;
      }
      // The customer's own block: add the protective deny rules and keep the rest.
      let next = null;
      if (name === 'claude' && current && typeof current === 'object' && !Array.isArray(current)) {
        const deny = Array.isArray(current.deny) ? current.deny : [];
        const missing = CLAUDE_GOVERNANCE_DENY_RULES.filter((rule) => !deny.includes(rule));
        if (missing.length > 0) next = { ...existing, permissions: { ...current, deny: [...deny, ...missing] } };
      } else if (name === 'opencode' && Array.isArray(current)) {
        const missing = GOVERNANCE_PROTECTED_FILES.filter((protectedFile) => !current.some(
          (entry) => entry?.action === 'edit' && entry?.resource === protectedFile && entry?.effect === 'deny',
        ));
        if (missing.length > 0) {
          next = {
            ...existing,
            permissions: [...current, ...missing.map((resource) => ({ action: 'edit', resource, effect: 'deny' }))],
          };
        }
      }
      if (next !== null) {
        atomicWriteJson(file, next);
        written.push(file);
        changed = true;
      }
      result.kept.push(name);
    } catch (err) {
      result.errors.push(`${file}: ${err.message}`);
    }
  }

  if (changed) {
    try {
      mkdirSync(join(root, '.luros'), { recursive: true });
      atomicWriteJson(join(root, HARNESS_APPLIED_FILE), applied);
    } catch (err) {
      result.errors.push(`${HARNESS_APPLIED_FILE}: ${err.message}`);
    }
    appendAudit(root, {
      event: 'harness.applied',
      actor,
      by: 'the kit',
      reason: 'The harness permission settings were written from governance/permissions.json.',
      harnesses: [...result.applied, ...result.kept],
      files: written,
    });
  }
  return result;
}

function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(resolve(process.argv[1])).href;
  } catch {
    return false;
  }
}

if (isMainModule()) {
  const args = process.argv.slice(2);
  const value = (flag) => {
    const idx = args.indexOf(flag);
    return idx >= 0 && args[idx + 1] && !args[idx + 1].startsWith('--') ? args[idx + 1] : null;
  };
  const root = resolve(value('--target') ?? value('--project') ?? process.cwd());
  const agent = value('--agent');
  const routine = value('--routine');
  const harnessFlag = value('--harness');
  const harnesses = harnessFlag ? harnessFlag.split(',').map((s) => s.trim()).filter(Boolean) : ['claude', 'opencode'];
  if (args.includes('--apply')) {
    const result = applyHarnessSettings(root, { agent, routine, harnesses });
    for (const item of result.applied) {
      process.stdout.write(`governance-harness: applied and verified ${item.harness} settings at ${item.path}\n`);
    }
  } else {
    const { config } = readPermissions(root);
    const settings = harnessSettingsForAgent(root, config, agent, { routine });
    process.stdout.write(`${JSON.stringify(settings, null, 2)}\n`);
  }
}
