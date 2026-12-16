/** Managed runner transport; self-service is silent unless monitoring is granted. */

export function opsEventFromRun(record, tenantId) {
  return {
    schema: 'luros.ops.event/1', type: 'execution', event_id: record.id,
    execution_id: record.run_id ?? record.id, tenant_id: tenantId,
    entity_key: `${record.module ?? 'unknown'}:${record.routine ?? record.name}`,
    module_id: record.module ?? 'unknown', routine_id: record.routine ?? record.name,
    occurred_at: record.ended_at ?? new Date().toISOString(), started_at: record.started_at,
    finished_at: record.ended_at ?? new Date().toISOString(), status: record.status,
    error_code: record.error_code ?? (record.status === 'failed' ? 'routine_failed' : null),
    ...(record.ops_signal ? { signal: record.ops_signal } : {}),
    summary: record.status, retry_count: Math.max(0, (record.attempt ?? 1) - 1),
    token_usage: record.usage, direct_cost_gbp: null,
    permission_decisions: record.permission_decisions ?? [], approval_request_ids: record.approval_request_ids ?? [],
    performance_measurement_refs: record.asset_ids ?? [],
  };
}

export async function sendOpsEvent(project, event, { env = process.env, fetcher = fetch } = {}) {
  const token = env.LUROS_TENANT_TOKEN;
  const tenant = env.LUROS_TENANT_ID;
  if (!token || !tenant) return { sent: false, reason: 'unconfigured' };
  const { readConsent, hasConsent } = await import('../scripts/consent.mjs');
  const { scrubObject, scanPayload } = await import('../scripts/redact-core.mjs');
  const registry = readConsent(project);
  if (registry.mode !== 'managed' && !hasConsent(registry, 'operational_monitoring')) return { sent: false, reason: 'consent' };
  const origin = env.LUROS_OPS_ORIGIN ?? 'https://luros.app';
  if (new URL(origin).protocol !== 'https:') throw new Error('ops transport requires HTTPS');
  const headers = { 'content-type': 'application/json', 'x-luros-tenant-token': token };
  const consent = await fetcher(`${origin}/ops/consent`, { method: 'POST', headers, body: JSON.stringify({ version: registry.version, purposes: { operational_monitoring: { granted: hasConsent(registry, 'operational_monitoring') } } }), signal: AbortSignal.timeout(10000) });
  if (!consent.ok) throw new Error(`ops consent rejected (${consent.status})`);
  if (!hasConsent(registry, 'operational_monitoring')) return { sent: false, reason: 'consent' };
  const safe = scrubObject({ ...event, tenant_id: tenant }).value;
  if (!scanPayload(safe, { includePii: true }).clean) throw new Error('ops payload blocked');
  const body = JSON.stringify(safe);
  if (Buffer.byteLength(body) > 32768) throw new Error('ops payload too large');
  const response = await fetcher(`${origin}/ops/events`, { method: 'POST', headers, body, signal: AbortSignal.timeout(10000) });
  if (!response.ok) throw new Error(`ops event rejected (${response.status})`);
  return { sent: true };
}

/** Replay the authoritative ledger; event ids make retries harmless. */
export async function replayOpsRuns(project, records, options) {
  const results = [];
  for (const record of records) results.push(await sendOpsEvent(project, opsEventFromRun(record, (options?.env ?? process.env).LUROS_TENANT_ID), options));
  return results;
}
