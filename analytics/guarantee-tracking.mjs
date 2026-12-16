/** Persistent daily/weekly runner using the existing objectives and source readers. */
import { join, dirname, basename } from 'node:path';
import { readAgreement, effectiveTerms } from './objectives.mjs';
import { readJson, writeJson, appendLine } from './ledger.mjs';
import { createConnectors, readAll } from './sources/index.mjs';
import { evaluateGuarantee } from './guarantee.mjs';
import { signGuaranteeEvidence } from '../worker/src/guarantee-signing.js';
import { detectGuaranteeDependencies, deliverGuaranteeEvents } from './guarantee-integrations.mjs';
import { appendAudit } from '../scripts/governance-audit.mjs';

/** Notices are explicit: a source gap alone does not prove customer fault. */
export function recordGuaranteeDependency(dir, module, notice, now = new Date().toISOString()) {
  if (!notice.id || !['integration_disconnected', 'approval_stalled'].includes(notice.kind)) throw new Error('a dependency needs an id and kind');
  if (notice.kind === 'approval_stalled' && !(Date.parse(now) - Date.parse(notice.requested_at) > 14 * 86400000)) throw new Error('approval has not exceeded the 14-day SLA');
  const file = join(dir, 'guarantee-dependencies.json');
  const records = readJson(file) ?? {};
  const rows = records[module] ?? [];
  const known = rows.find((row) => row.id === notice.id);
  if (!known) rows.push({ ...notice, notified_at: now, cured_at: null });
  else if (notice.cured_at) {
    if (!(Date.parse(notice.cured_at) >= Date.parse(known.notified_at))) throw new Error('cure predates notice');
    known.cured_at ??= notice.cured_at;
  }
  records[module] = rows;
  writeJson(dirname(file), basename(file), records);
  return records;
}

/** Persist reports, alerts for both consumers, and founder refund requests; never pay. */
export async function trackGuarantees({ project, dir, config = {}, subscribedThrough = {}, now = new Date().toISOString(), snapshots, pacing, signingSecret, endpoints, fetchImpl }) {
  const agreement = readAgreement(dir);
  if (!agreement) return [];
  const observations = snapshots ?? await readAll(createConnectors({ projectRoot: project, config }));
  const blockers = detectGuaranteeDependencies(project, agreement, observations, now);
  for (const blocker of blockers) {
    const known = readJson(join(dir, 'guarantee-dependencies.json'))?.[blocker.module]?.some((notice) => notice.id === blocker.id);
    if (!known) appendLine(join(dir, 'guarantee-events.jsonl'), { event: 'guarantee.cure_notice', at: now, ...blocker });
    recordGuaranteeDependency(dir, blocker.module, blocker, now);
  }
  const dependencies = readJson(join(dir, 'guarantee-dependencies.json')) ?? {};
  for (const [module, notices] of Object.entries(dependencies)) for (const notice of notices) {
    if (notice.cured_at || blockers.some((blocker) => blocker.module === module && blocker.id === notice.id)) continue;
    const source = notice.id.replace('integration:', '');
    const positivelyCured = notice.kind === 'integration_disconnected'
      ? observations.some((snapshot) => snapshot.source === source && snapshot.available === true)
      : !detectGuaranteeDependencies(project, agreement, observations, now).some((blocker) => blocker.id === notice.id);
    if (positivelyCured) recordGuaranteeDependency(dir, module, { ...notice, cured_at: now }, now);
  }
  const currentDependencies = readJson(join(dir, 'guarantee-dependencies.json')) ?? {};
  const previous = readJson(join(dir, 'guarantee-status.json')) ?? {};
  for (const module of Object.keys(effectiveTerms(agreement).modules)) {
    const report = evaluateGuarantee({ agreement, module, snapshots: observations, dependencies: currentDependencies[module] ?? [], subscribedThrough: subscribedThrough[module], now, pacing });
    const old = previous[module];
    if (old?.outcome && old.agreement_hash === report.agreement_hash) {
      if (!old.signed_report && signingSecret) old.signed_report = await signGuaranteeEvidence(structuredClone(old), signingSecret);
      continue;
    }
    if (report.outcome && signingSecret) report.signed_report = await signGuaranteeEvidence(structuredClone(report), signingSecret);
    previous[module] = report;
    if (old?.state !== report.state || old?.agreement_hash !== report.agreement_hash) {
      const event = report.outcome ? 'guarantee.evaluated' : report.state === 'at_risk' ? 'guarantee.at_risk' : report.state === 'paused_customer_dependency' ? 'guarantee.dependency_flagged' : 'guarantee.started';
      const entry = { event, at: now, module, state: report.state, report_hash: report.report_hash, audiences: ['operations_centre', 'customer_digest'], priority: 'high' };
      appendLine(join(dir, 'guarantee-events.jsonl'), entry);
      appendAudit(project, entry);
      if (report.state === 'missed_refund_eligible') appendLine(join(dir, 'guarantee-refund-requests.jsonl'), { ...entry, agreement_hash: report.agreement_hash, channel: report.refund_channel, status: 'awaiting_customer_claim_and_founder_approval', report });
    }
  }
  writeJson(dir, 'guarantee-status.json', previous);
  await deliverGuaranteeEvents({ project, dir, endpoints, fetchImpl });
  return Object.values(previous);
}
