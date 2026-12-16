/** Adapters for signed billing evidence, notices, downstream delivery and accounting. */
import { join, dirname, basename } from 'node:path';
import { readJson, writeJson, readLines, appendLine } from './ledger.mjs';
import { readApprovals, appendAudit } from '../scripts/governance-audit.mjs';
import { effectiveTerms, hashOf } from './objectives.mjs';
import { CHANNEL_BY_ROUTINE } from './execution.mjs';
import { verifyGuaranteeEvidence } from '../worker/src/guarantee-signing.js';

let awaitGuaranteeEconomics = null;
try { awaitGuaranteeEconomics = (await import('./costs.mjs')).recordBillingEconomics; } catch (error) { if (error.code !== 'ERR_MODULE_NOT_FOUND') throw error; }

/** Only signed authority evidence covering the entire stint can establish continuity. */
export async function guaranteeSubscriptionEvidence(envelope, { agreement, secret, now }) {
  if (!await verifyGuaranteeEvidence(envelope, secret)) return {};
  const payload = envelope.payload;
  const terms = effectiveTerms(agreement);
  if (payload.site !== terms.context.site || payload.tier !== terms.context.service_tier || Date.parse(payload.expires_at) < Date.parse(now)) return {};
  if (!['managed_worker', 'skillsvault'].includes(payload.authority) || (payload.tier === 'managed') !== (payload.authority === 'managed_worker')) return {};
  const through = {};
  for (const [module, entry] of Object.entries(terms.modules)) {
    const periods = [...(payload.modules?.[module]?.periods ?? [])].sort((a, b) => Date.parse(a.from) - Date.parse(b.from));
    let covered = Date.parse(entry.target?.guarantee_start_at);
    for (const period of periods) {
      if (Date.parse(period.from) > covered || !Number.isFinite(Date.parse(period.to))) break;
      covered = Math.max(covered, Date.parse(period.to));
    }
    if (Number.isFinite(covered)) through[module] = new Date(covered).toISOString();
  }
  return through;
}

/** Exact connected/disconnected evidence only: source timeouts are not customer fault. */
export function detectGuaranteeDependencies(project, agreement, snapshots, now) {
  const { requests, problems } = readApprovals(project);
  if (problems.length) throw new Error(problems.join('; '));
  const blockers = [];
  for (const [module, entry] of Object.entries(effectiveTerms(agreement).modules)) {
    for (const snapshot of snapshots) {
      if (snapshot.connection_status === 'disconnected' && entry.target?.dependency_requirements?.some((requirement) => requirement.id === `${snapshot.source}_read_access`)) blockers.push({ module, id: `integration:${snapshot.source}`, kind: 'integration_disconnected', explanation: `Reconnect ${snapshot.source} to measure the agreed target.` });
    }
    for (const request of requests) {
      if ((request.module ?? ({ seo: 'search', cro: 'conversion', 'ai-visibility': 'search', ads: 'ads', social: 'social', lifecycle: 'lifecycle', distribution: 'distribution' }[CHANNEL_BY_ROUTINE[request.routine]])) !== module || !['MODIFY', 'PUBLISH'].includes(request.category) || request.status !== 'pending') continue;
      if (Date.parse(now) - Date.parse(request.requested_at) > 14 * 86400000) blockers.push({ module, id: `approval:${request.id}`, kind: 'approval_stalled', requested_at: request.requested_at, explanation: `Decide approval ${request.id}; it has waited more than 14 days.` });
    }
  }
  return blockers;
}

/** Durable local outboxes are immediately visible; optional HTTP delivery retries by id. */
export async function deliverGuaranteeEvents({ project, dir, endpoints = {}, fetchImpl = fetch, tenantId = process.env.LUROS_TENANT_ID, tenantToken = process.env.LUROS_TENANT_TOKEN }) {
  const sentFile = join(dir, 'guarantee-deliveries.json');
  const sent = readJson(sentFile) ?? {};
  for (const event of readLines(join(dir, 'guarantee-events.jsonl')).values) {
    const id = hashOf(event);
    for (const audience of ['operations_centre', 'customer_digest']) {
      if (audience === 'operations_centre' && event.event !== 'guarantee.at_risk') continue;
      const key = `${id}:${audience}`;
      if (sent[key]) continue;
      const path = join(project, 'governance', `${audience === 'operations_centre' ? 'guarantee-alerts' : 'guarantee-digest'}.jsonl`);
      if (!readLines(path).values.some((row) => row.id === id)) appendLine(path, { id, ...event });
      const endpoint = endpoints[audience];
      if (endpoint) {
        if (!endpoint.url.startsWith('https://')) throw new Error('guarantee delivery requires HTTPS');
        if (audience === 'operations_centre' && (!tenantId || !tenantToken)) continue;
        const response = await fetchImpl(endpoint.url, { method: 'POST', headers: { 'content-type': 'application/json', 'idempotency-key': key, ...(audience === 'operations_centre' ? { 'x-luros-tenant-token': tenantToken } : {}), ...(endpoint.token ? { authorization: `Bearer ${endpoint.token}` } : {}) }, body: JSON.stringify(audience === 'operations_centre' ? { schema: 'luros.ops.event/1', tenant_id: tenantId, type: 'exception', event_id: id.replace('sha256:', 'guarantee:'), entity_key: `guarantee:${event.module}`, module_id: event.module, occurred_at: event.at, signal: 'guarantee_at_risk', summary: event.state ?? event.event } : { id, ...event }) });
        if (!response.ok) continue;
      }
      sent[key] = true;
      writeJson(dirname(sentFile), basename(sentFile), sent);
    }
  }
}

/** Import Worker refund rows once, deducting NET fees, and keep VAT separate. */
export function importGuaranteeRefunds({ project, dir, refunds = [], recordBilling = awaitGuaranteeEconomics }) {
  const file = join(dir, 'guarantee-refund-accounting.json');
  const ledger = readJson(file) ?? {};
  for (const row of refunds) {
    if (!row.refund_id || !Number.isSafeInteger(row.net_pence) || !Number.isSafeInteger(row.vat_pence)) throw new Error('invalid refund accounting');
    if (ledger[row.refund_id]) continue;
    const economics = recordBilling;
    if (economics) economics({ dir, role: 'operator_admin', log: { event: 'billing.refund_recorded', tenant_id: row.tenant_id, refund_id: row.refund_id, net_pence: row.net_pence }, modules: [row.module], period: row.at?.slice(0, 7) });
    ledger[row.refund_id] = row;
    appendAudit(project, { event: 'guarantee.refund_executed', ...row });
  }
  writeJson(dirname(file), basename(file), ledger);
  const totals = Object.values(ledger).reduce((sum, row) => ({ net_revenue_adjustment_pence: sum.net_revenue_adjustment_pence - row.net_pence, vat_adjustment_pence: sum.vat_adjustment_pence - row.vat_pence }), { net_revenue_adjustment_pence: 0, vat_adjustment_pence: 0 });
  writeJson(join(project, 'governance'), 'guarantee-margin-adjustments.json', { ...totals, refunds: Object.values(ledger), deduplicate_by: 'refund_id' });
  return totals;
}
