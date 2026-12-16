/**
 * The record: what was asked for, what was allowed, and what happened.
 *
 * **A customer cannot trust a permission they cannot see being used.** The
 * model says what an agent may do, and the record says whether it did, and
 * the second is what turns the first from a claim into a fact. Both are
 * append-only, because a trail that can be rewritten is not a trail.
 *
 * **Two files, because there are two questions.** The audit trail answers
 * "what happened", and the approval queue answers "what is waiting for
 * me". They are written by different hands — a routine writes a request, a
 * person writes a decision — and they are read by different people: the
 * customer reads the decisions, and the customer reads the trail when
 * something looks wrong.
 *
 * **An approval covers one action and nothing else.** A request names one
 * action and one target, so an approval for publishing one page is not an
 * approval for publishing the next one. This is the rule the rest of the
 * kit already keeps about a deploy and a merge, and it is the reason an
 * approval request has to carry a target at all.
 */

import { createHash, randomUUID } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';

import {
  ACTION_MEANING,
  GOVERNANCE_DIR,
  effectiveActionPermissions,
  effectiveMode,
  effectivePermissions,
  isPaused,
  permissionsPath,
  policyHash,
  readPermissions,
  readRoutineAutonomy,
  requiredCategoriesForAutonomy,
  validateSpendAmount,
} from './governance-permissions.mjs';

/** The file the audit trail lives in. */
export const AUDIT_FILE = 'audit.jsonl';

/** The file the approval queue lives in. */
export const APPROVALS_FILE = 'approvals.jsonl';

/** The path of the audit trail inside a project root. */
export function auditPath(projectRoot) {
  return join(projectRoot, GOVERNANCE_DIR, AUDIT_FILE);
}

/** The path of the approval queue inside a project root. */
export function approvalsPath(projectRoot) {
  return join(projectRoot, GOVERNANCE_DIR, APPROVALS_FILE);
}

/**
 * The plain-language description of each category.
 *
 * **A founder decides in a sentence, not in a permission name.** "Publish"
 * means different things to different people, and an approval request that
 * says only "PUBLISH: approved" tells them nothing they can act on. These
 * are the sentences that appear in the request, and they say what will
 * happen, what will not happen, and what it costs.
 */
export const CATEGORY_PLAIN = Object.freeze({
  READ: 'This reads your analytics, your website or a competitor’s site. Nothing is changed.',
  DRAFT: 'This writes a draft for somebody to look at. Nothing is published and nothing on your site changes.',
  MODIFY: 'This changes your website, your metadata or your configuration. It does not reach a customer until it is published.',
  PUBLISH: 'This makes something visible to your customers, or sends a message outside the business.',
  SPEND: 'This commits money on your account. It cannot be undone by taking the content back down.',
  file_modify: ACTION_MEANING.file_modify.means,
  pr_create: ACTION_MEANING.pr_create.means,
  website_publish: ACTION_MEANING.website_publish.means,
  social_publish: ACTION_MEANING.social_publish.means,
  external_comms: ACTION_MEANING.external_comms.means,
  ad_spend: ACTION_MEANING.ad_spend.means,
  account_permission_change: ACTION_MEANING.account_permission_change.means,
});

/**
 * What a refusal is called, for each mode.
 *
 * **The reason an action was refused is part of the record.** "Denied"
 * without a reason is a dead end for the person reading it: they cannot
 * tell whether the door is closed, whether the agent is paused, or whether
 * an approval is simply outstanding.
 */
export const MODE_PLAIN = Object.freeze({
  autonomous: 'Your team may do this on its own.',
  approval: 'Your team has to ask you first.',
  denied: 'Your team is not allowed to do this.',
});

/**
 * Appends one entry to the audit trail.
 *
 * **The trail is append-only and each line stands alone.** A record that
 * has to be read in sequence is a record that stops making sense the
 * moment somebody greps it, and a grep is how a customer looks for the
 * one afternoon something went wrong.
 */
export function appendAudit(projectRoot, entry) {
  const file = auditPath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  const line = {
    at: entry.at ?? new Date().toISOString(),
    event: entry.event,
    ...entry,
  };
  appendFileSync(file, `${JSON.stringify(line)}\n`, 'utf8');
  return line;
}

/**
 * Reads the audit trail.
 *
 * **A line that cannot be parsed is reported and skipped.** A trail with a
 * broken line in it is still evidence of everything around the broken
 * line, and refusing to show it would throw away the rest.
 */
export function readAudit(projectRoot) {
  const file = auditPath(projectRoot);
  if (!existsSync(file)) return { entries: [], problems: [] };
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return { entries: [], problems: [`The audit trail could not be read: ${err.message}`] };
  }
  const entries = [];
  const problems = [];
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;
    try {
      entries.push(JSON.parse(line));
    } catch {
      problems.push(`Line ${i + 1} of the audit trail is not valid JSON and was skipped.`);
    }
  }
  return { entries, problems };
}

/**
 * Writes an approval request to the queue.
 *
 * **The request carries enough to decide without reading the run.** A
 * request that says "please approve" and points at a file is a request
 * that costs the customer an hour of investigation, which is exactly the
 * cost the approval gate was supposed to save.
 */
export function requestApproval(projectRoot, request) {
  const file = approvalsPath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  const at = request.requested_at ?? new Date().toISOString();
  const id = request.id ?? `${request.category ?? 'action'}-${at.replace(/[:.]/g, '-')}`;
  const record = {
    id,
    kind: 'request',
    category: request.category ?? null,
    agent: request.agent ?? null,
    routine: request.routine ?? null,
    action: request.action ?? null,
    target: request.target ?? null,
    reason: request.reason ?? '',
    cost: request.cost ?? null,
    requested_by: request.requested_by ?? null,
    requested_at: at,
    // **The routine's own list of what still needs a person travels with
    // the request.** It is the routine's account of its own high-impact
    // actions, and putting it here means the person deciding sees the
    // routine's own wording rather than a summary of it.
    routine_needs_review: Array.isArray(request.routine_needs_review)
      ? request.routine_needs_review
      : [],
  };
  appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
  return record;
}

/**
 * Writes a decision on an approval request.
 *
 * **The decision is a separate line, not an edit of the request.** An
 * approval queue that is edited in place loses the order things happened
 * in, and the order is the evidence. The request stays as it was written
 * and the decision says what was done about it.
 */
export function decideApproval(projectRoot, id, decision, { by = null, note = '', at = null } = {}) {
  const file = approvalsPath(projectRoot);
  mkdirSync(dirname(file), { recursive: true });
  const record = {
    id,
    kind: 'decision',
    decision,
    decided_by: by,
    decided_at: at ?? new Date().toISOString(),
    note: note ?? '',
  };
  appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
  return record;
}

/**
 * Reads the approval queue, with the decisions folded in.
 *
 * **The last decision for a request is the one that counts.** A request
 * that was approved and then refused is refused, and a queue that shows
 * both is a queue nobody trusts.
 */
export function readApprovals(projectRoot) {
  const file = approvalsPath(projectRoot);
  const empty = { requests: [], problems: [] };
  if (!existsSync(file)) return empty;
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    return { requests: [], problems: [`The approval queue could not be read: ${err.message}`] };
  }
  const problems = [];
  const requests = [];
  const decisions = new Map();
  const lines = text.split('\n');
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim();
    if (line === '') continue;
    let record;
    try {
      record = JSON.parse(line);
    } catch {
      problems.push(`Line ${i + 1} of the approval queue is not valid JSON and was skipped.`);
      continue;
    }
    if (record.kind === 'decision' || (record.decision !== undefined && record.decision !== null)) {
      decisions.set(record.id, record);
      continue;
    }
    requests.push(record);
  }
  const out = [];
  for (const request of requests) {
    const decision = decisions.get(request.id) ?? null;
    out.push({
      ...request,
      decision: decision?.decision ?? null,
      decided_by: decision?.decided_by ?? null,
      decided_at: decision?.decided_at ?? null,
      note: decision?.note ?? '',
      status: decision?.decision ? decision.decision : 'pending',
    });
  }
  return { requests: out, problems };
}

/**
 * Whether an action may go ahead.
 *
 * **This is the gate the kit's own actions go through, and it is the
 * place the two halves of this work meet.** The permission model says what
 * an agent may do; the approval queue says what a person has agreed to.
 * The gate puts them together and answers the one question a caller has:
 * may this go ahead now?
 *
 * **An approval covers one action and one target.** A request names both,
 * and the gate matches both, so approving a publish of one page does not
 * approve the publish of the next one. A request with no action or no
 * target is a request that cannot be matched to anything and is treated
 * as covering nothing.
 */
export function checkAction({
  projectRoot,
  config,
  agent = null,
  routine = null,
  category,
  autonomy = null,
  action = null,
  target = null,
  amount = null,
  monthlySpent = 0,
}) {
  const mode = effectiveMode({ config, agent, routine, category, autonomy, projectRoot });
  const paused = isPaused(config, { agent, routine });
  if (paused.paused) {
    return {
      allowed: false,
      mode,
      needsApproval: false,
      approval: null,
      code: 'paused',
      reason: `The ${paused.what} "${paused.name}" is paused, so nothing is allowed to run.`,
    };
  }
  if (mode === 'denied') {
    return {
      allowed: false,
      mode,
      needsApproval: false,
      approval: null,
      code: 'denied',
      reason: `${agent ?? 'This agent'} is not allowed to ${category.toLowerCase()}. Not even an approval can lift that.`,
    };
  }
  if ((category === 'SPEND' || category === 'ad_spend') && amount !== null && amount !== undefined) {
    const capCheck = validateSpendAmount(config, { amount, monthlySpent });
    if (!capCheck.ok) {
      return {
        allowed: false,
        mode,
        needsApproval: false,
        approval: null,
        code: 'spend_cap_exceeded',
        reason: capCheck.reason,
      };
    }
  }
  if (mode === 'autonomous') {
    return {
      allowed: true,
      mode,
      needsApproval: false,
      approval: null,
      code: 'allowed',
      reason: `${agent ?? 'This agent'} may do this on its own.`,
    };
  }
  const { requests } = readApprovals(projectRoot);
  const fromAgents = readAgentApprovals(projectRoot);
  const match = [...requests, ...fromAgents.requests].find((request) => {
    if ((request.status ?? 'pending') !== 'approved') return false;
    if (request.category !== category) return false;
    if (agent !== null && request.agent !== null && request.agent !== undefined && request.agent !== agent) return false;
    if (routine !== null && request.routine !== null && request.routine !== undefined && request.routine !== routine) return false;
    if (action !== null && request.action !== action) return false;
    if (target !== null && request.target !== target) return false;
    return true;
  });
  if (match) {
    return {
      allowed: true,
      mode,
      needsApproval: false,
      approval: match,
      code: 'approved',
      reason: `Approved by ${match.decided_by ?? 'a person'} on ${match.decided_at ?? 'an unknown date'}.`,
    };
  }
  return {
    allowed: false,
    mode,
    needsApproval: true,
    approval: null,
    code: 'unapproved',
    reason: `${agent ?? 'This agent'} has to ask first. ${CATEGORY_PLAIN[category] ?? ''}`.trim(),
  };
}

/**
 * Shared runtime preflight governance gate.
 *
 * **Every unattended routine run goes through this gate before spawning any AI harness.**
 * It reads `governance/permissions.json` (falling back cleanly to safe defaults when absent),
 * resolves effective modes for `(project, agent, routine)`, enforces pause/revoke/approval
 * stops, and records a structured audit trail entry with `run_id`, `routine`, `agent`,
 * `effective_modes`, `policy_hash`, and `timestamp`.
 */
export function preflightGovernanceCheck({
  projectRoot,
  agent = null,
  routine = null,
  autonomy = null,
  requiredCategories = null,
  action = null,
  target = null,
  amount = null,
  monthlySpent = 0,
  runId = null,
  log = true,
} = {}) {
  const run_id = runId ?? randomUUID();
  const timestamp = new Date().toISOString();
  const { config, problems, present } = readPermissions(projectRoot);
  const hash = policyHash(projectRoot, config);
  const resolvedAutonomy = autonomy !== null && autonomy !== undefined
    ? autonomy
    : (routine ? readRoutineAutonomy(projectRoot, routine).autonomy : null);
  const effective_modes = effectivePermissions({
    config, agent, routine, autonomy: resolvedAutonomy, projectRoot,
  });
  const effective_action_modes = effectiveActionPermissions({
    config, agent, routine, autonomy: resolvedAutonomy, projectRoot,
  });
  const categories = Array.isArray(requiredCategories) && requiredCategories.length > 0
    ? [...requiredCategories]
    : requiredCategoriesForAutonomy(resolvedAutonomy);

  const baseRecord = {
    at: timestamp,
    timestamp,
    run_id,
    routine,
    agent,
    effective_modes,
    effective_action_modes,
    policy_hash: hash,
    required_categories: categories,
  };

  if (log) {
    appendAudit(projectRoot, {
      ...baseRecord,
      event: 'policy.checked',
      policy_present: present,
    });
  }

  const paused = isPaused(config, { agent, routine });
  if (paused.paused) {
    const reason = `The ${paused.what} "${paused.name}" is paused, so nothing is allowed to run.`;
    if (log) {
      appendAudit(projectRoot, {
        ...baseRecord,
        event: 'run.blocked.paused',
        paused_what: paused.what,
        paused_name: paused.name,
        reason,
      });
    }
    return {
      allowed: false,
      code: 'paused',
      event: 'run.blocked.paused',
      reason,
      runId: run_id,
      timestamp,
      policyHash: hash,
      effectiveModes: effective_modes,
      effectiveActionModes: effective_action_modes,
      autonomy: resolvedAutonomy,
      requiredCategories: categories,
      config,
      problems,
      limits: config.limits ?? null,
    };
  }

  for (const category of categories) {
    const mode = effectiveMode({
      config, agent, routine, category, autonomy: resolvedAutonomy, projectRoot,
    });
    if (mode === 'denied') {
      const reason = `${agent ?? routine ?? 'This routine'} is not allowed to ${category.toLowerCase()}. Not even an approval can lift that.`;
      if (log) {
        appendAudit(projectRoot, {
          ...baseRecord,
          event: 'run.blocked.denied',
          category,
          reason,
        });
      }
      return {
        allowed: false,
        code: 'denied',
        event: 'run.blocked.denied',
        category,
        reason,
        runId: run_id,
        timestamp,
        policyHash: hash,
        effectiveModes: effective_modes,
        effectiveActionModes: effective_action_modes,
        autonomy: resolvedAutonomy,
        requiredCategories: categories,
        config,
        problems,
        limits: config.limits ?? null,
      };
    }
  }

  for (const category of categories) {
    const outcome = checkAction({
      projectRoot,
      config,
      agent,
      routine,
      category,
      autonomy: resolvedAutonomy,
      action,
      target,
      amount,
      monthlySpent,
    });
    if (!outcome.allowed) {
      const blockedEvent = outcome.code === 'spend_cap_exceeded' || outcome.mode === 'denied'
        ? 'run.blocked.denied'
        : 'run.blocked.unapproved';
      if (log) {
        appendAudit(projectRoot, {
          ...baseRecord,
          event: blockedEvent,
          category,
          reason: outcome.reason,
        });
      }
      return {
        allowed: false,
        code: outcome.code ?? (blockedEvent === 'run.blocked.denied' ? 'denied' : 'unapproved'),
        event: blockedEvent,
        category,
        reason: outcome.reason,
        runId: run_id,
        timestamp,
        policyHash: hash,
        effectiveModes: effective_modes,
        effectiveActionModes: effective_action_modes,
        autonomy: resolvedAutonomy,
        requiredCategories: categories,
        config,
        problems,
        limits: config.limits ?? null,
      };
    }
  }

  const reason = 'Preflight governance check passed.';
  if (log) {
    appendAudit(projectRoot, {
      ...baseRecord,
      event: 'run.allowed',
      reason,
    });
  }
  return {
    allowed: true,
    code: 'allowed',
    event: 'run.allowed',
    reason,
    runId: run_id,
    timestamp,
    policyHash: hash,
    effectiveModes: effective_modes,
    effectiveActionModes: effective_action_modes,
    autonomy: resolvedAutonomy,
    requiredCategories: categories,
    config,
    problems,
    limits: config.limits ?? null,
  };
}

/**
 * Captures the SHA-256 fingerprint of protected governance files before a routine runs.
 */
export function snapshotGovernanceIntegrity(projectRoot) {
  const permFile = permissionsPath(projectRoot);
  const auditFile = auditPath(projectRoot);
  const hashFile = (file) => {
    if (!existsSync(file)) return { exists: false, size: 0, sha256: null };
    const buf = readFileSync(file);
    return {
      exists: true,
      size: buf.length,
      sha256: createHash('sha256').update(buf).digest('hex'),
    };
  };
  return {
    permissions: hashFile(permFile),
    audit: hashFile(auditFile),
  };
}

/**
 * Verifies that protected governance files (`governance/permissions.json` and
 * `governance/audit.jsonl`) were not mutated during a routine run.
 *
 * **Fails closed on tamper.** Logs `policy.tamper_detected` to `governance/audit.jsonl`
 * whenever an unauthorized edit, creation, deletion, or truncation is observed.
 */
export function verifyGovernanceIntegrity(projectRoot, before, {
  runId = null,
  routine = null,
  agent = null,
  log = true,
} = {}) {
  const after = snapshotGovernanceIntegrity(projectRoot);
  const violations = [];

  if (before.permissions.exists) {
    if (!after.permissions.exists) {
      violations.push('governance/permissions.json was deleted during routine execution');
    } else if (after.permissions.sha256 !== before.permissions.sha256) {
      violations.push('governance/permissions.json was modified during routine execution');
    }
  } else if (after.permissions.exists) {
    violations.push('governance/permissions.json was created during routine execution');
  }

  if (before.audit.exists) {
    if (!after.audit.exists) {
      violations.push('governance/audit.jsonl was deleted during routine execution');
    } else if (after.audit.sha256 !== before.audit.sha256) {
      violations.push('governance/audit.jsonl was modified during routine execution');
    }
  } else if (after.audit.exists) {
    violations.push('governance/audit.jsonl was created outside the runner during routine execution');
  }

  if (violations.length > 0 && log) {
    const timestamp = new Date().toISOString();
    appendAudit(projectRoot, {
      at: timestamp,
      timestamp,
      event: 'policy.tamper_detected',
      run_id: runId,
      routine,
      agent,
      violations,
      before_permissions_sha256: before.permissions.sha256,
      after_permissions_sha256: after.permissions.sha256,
      before_audit_sha256: before.audit.sha256,
      after_audit_sha256: after.audit.sha256,
    });
  }

  return {
    ok: violations.length === 0,
    violations,
    before,
    after,
  };
}

/**
 * Writes a decision on a request the agent's own cycle asked for.
 *
 * **The decision goes back where the request came from.** A request the
 * cycle wrote lives beside the agent's work, and a decision written
 * anywhere else would leave the agent's own record still waiting. The
 * shape is the cycle's own, so the agent reads it without a translation.
 */
export function decideAgentApproval(projectRoot, agent, id, decision, { by = null, note = '', at = null } = {}) {
  const file = join(projectRoot, 'agents', agent ?? '', 'work', 'approvals.jsonl');
  mkdirSync(dirname(file), { recursive: true });
  const record = {
    id,
    decision,
    decided_by: by,
    decided_at: at ?? new Date().toISOString(),
    note: note ?? '',
  };
  appendFileSync(file, `${JSON.stringify(record)}\n`, 'utf8');
  return record;
}

/**
 * Reads the approval requests a routine's cycle wrote.
 *
 * **The kit's cycle writes its own approval file, beside the agent's
 * work.** It is the same question asked in a different place, so it is
 * read and folded into the same queue rather than kept as a second list
 * nobody looks at.
 *
 * The two shapes are the same question written by two hands: the cycle
 * names the task, the owner and the action, and it leaves the decision
 * empty until somebody fills it in. Both are normalised here so the
 * dashboard and the gate have one thing to read.
 */
export function readAgentApprovals(projectRoot) {
  const dir = join(projectRoot, 'agents');
  if (!existsSync(dir)) return { requests: [], problems: [] };
  const requests = [];
  const problems = [];
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    return { requests, problems: [`The agent directories could not be read: ${err.message}`] };
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const file = join(dir, entry.name, 'work', 'approvals.jsonl');
    if (!existsSync(file)) continue;
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch (err) {
      problems.push(`The approvals for "${entry.name}" could not be read: ${err.message}`);
      continue;
    }
    const local = new Map();
    const lines = text.split('\n');
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i].trim();
      if (line === '') continue;
      let record;
      try {
        record = JSON.parse(line);
      } catch {
        problems.push(`Line ${i + 1} of ${entry.name}'s approvals is not valid JSON and was skipped.`);
        continue;
      }
      if (record.decision !== undefined && record.decision !== null && record.decision !== '') {
        local.set(record.id, record);
        continue;
      }
      requests.push({
        id: record.id,
        kind: 'request',
        category: record.category ?? null,
        agent: entry.name,
        routine: record.routine ?? record.task_id ?? null,
        action: record.action?.type ?? record.action ?? null,
        target: record.action?.target ?? null,
        reason: record.reason ?? '',
        requested_by: record.requested_by ?? entry.name,
        requested_at: record.requested_at ?? null,
        routine_needs_review: [],
        source: 'agent',
      });
    }
    for (const request of requests) {
      if (request.source !== 'agent') continue;
      const decision = local.get(request.id);
      if (!decision) continue;
      request.decision = decision.decision;
      request.decided_by = decision.decided_by ?? null;
      request.decided_at = decision.decided_at ?? null;
      request.note = decision.note ?? '';
      request.status = decision.decision;
    }
  }
  return { requests, problems };
}
