/**
 * Standardised read-only CRM and webhook lead-outcome connector.
 *
 * Supports:
 *   1. Webhook push ingestion (`ingestCrmWebhookEvent`) into a local/tenant
 *      JSONL ledger (`crm-outcomes.jsonl`) with strict end-customer PII
 *      stripping (zero emails, names, phone numbers, or addresses persisted).
 *   2. Read-only CRM API polling for HubSpot, Attio, or Pipedrive.
 *
 * Every metric follows `analytics/measure.mjs` provenance (`measured | derived | gap`).
 */

import { createHash } from 'node:crypto';
import { appendFileSync, existsSync, mkdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { derived, gap, measured } from '../measure.mjs';

export const SOURCE = 'crm';
export const DEFAULT_DAYS = 30;
export const CRM_EVENT_SCHEMA = 'luros.crm.outcome/1';
export const CRM_STAGES = Object.freeze(['qualified_lead', 'demo_booked', 'closed_won']);
export const CRM_PROVIDERS = Object.freeze(['webhook', 'hubspot', 'attio', 'pipedrive']);

/** Patterns indicating PII values that must never be stored in channel/campaign labels. */
const PII_VALUE_PATTERN = /(@|\+?\d{7,}|(?:sk|rk|ghp|ya29|AIza|AKIA)[_-]?[A-Za-z0-9]{8,}|secret|token|password)/i;

/** Known safe marketing channel tokens (including 'email' and 'direct_mail'). */
const SAFE_CHANNEL_TOKEN = /^[a-z0-9][a-z0-9_/-]{0,47}$/i;

/** Deterministic anonymous hash so duplicate webhook deliveries dedupe without storing PII. */
export function anonymiseLeadId(rawId, salt = 'luros-crm') {
  const seed = String(rawId ?? '').trim();
  if (!seed) return null;
  return `lead_${createHash('sha256').update(`${salt}:${seed}`).digest('hex').slice(0, 16)}`;
}

/**
 * Strip all PII from an incoming CRM / webhook payload, keeping only
 * stage, timestamp, anonymous lead hash, channel/campaign tag, and deal value.
 */
export function sanitiseCrmEvent(payload, { provider = 'webhook', salt = 'luros-crm' } = {}) {
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('CRM outcome payload must be an object');
  }
  const stage = normaliseStage(payload.stage ?? payload.event ?? payload.type);
  if (!stage) {
    throw new Error(`CRM outcome stage must be one of ${CRM_STAGES.join(', ')}`);
  }
  const occurredAt = typeof payload.occurred_at === 'string' && !Number.isNaN(Date.parse(payload.occurred_at))
    ? payload.occurred_at
    : new Date().toISOString();

  const rawId = payload.lead_id ?? payload.deal_id ?? payload.contact_id ?? payload.id ?? payload.email ?? null;
  const leadHash = anonymiseLeadId(rawId, salt);
  const rawChannel = typeof payload.channel === 'string' ? payload.channel.trim().toLowerCase() : '';
  const channel = rawChannel && SAFE_CHANNEL_TOKEN.test(rawChannel) && !PII_VALUE_PATTERN.test(rawChannel)
    ? rawChannel.slice(0, 48)
    : 'unknown';
  const rawCampaign = typeof payload.campaign === 'string' ? payload.campaign.trim() : '';
  const campaign = rawCampaign && !PII_VALUE_PATTERN.test(rawCampaign)
    ? rawCampaign.slice(0, 64)
    : null;
  const amountMinor = Number.isFinite(Number(payload.value_minor)) && Number(payload.value_minor) >= 0
    ? Math.round(Number(payload.value_minor))
    : null;

  return {
    schema: CRM_EVENT_SCHEMA,
    provider: CRM_PROVIDERS.includes(provider) ? provider : 'webhook',
    stage,
    lead_hash: leadHash,
    channel,
    campaign,
    value_minor: amountMinor,
    occurred_at: occurredAt,
  };
}

function normaliseStage(raw) {
  const value = String(raw ?? '').trim().toLowerCase().replace(/[\s-]+/g, '_');
  if (
    value === 'qualified_lead' || value === 'mql' || value === 'sql' || value === 'qualified'
    || value === 'qualifiedtobuy' || value === 'decisionmakerboughtin' || value === 'contractsent'
  ) {
    return 'qualified_lead';
  }
  if (
    value === 'demo_booked' || value === 'meeting_booked' || value === 'demo'
    || value === 'appointmentscheduled' || value === 'presentationscheduled'
  ) {
    return 'demo_booked';
  }
  if (value === 'closed_won' || value === 'closedwon' || value === 'won' || value === 'deal_won') {
    return 'closed_won';
  }
  return null;
}

/** Persist a PII-stripped CRM webhook event into the project's JSONL ledger. */
export function ingestCrmWebhookEvent(ledgerFile, payload, options = {}) {
  const clean = sanitiseCrmEvent(payload, options);
  mkdirSync(dirname(ledgerFile), { recursive: true });
  appendFileSync(ledgerFile, `${JSON.stringify(clean)}\n`, 'utf8');
  return clean;
}

/** Read and deduplicate sanitised CRM events from a JSONL ledger file. */
export function readCrmLedger(ledgerFile, { days = DEFAULT_DAYS, now = Date.now() } = {}) {
  if (!ledgerFile || !existsSync(ledgerFile)) return [];
  const cutoff = now - (Number.isInteger(days) && days > 0 ? days : DEFAULT_DAYS) * 86400 * 1000;
  const seen = new Set();
  const events = [];
  for (const line of readFileSync(ledgerFile, 'utf8').split('\n')) {
    if (!line.trim()) continue;
    let parsed;
    try {
      parsed = JSON.parse(line);
    } catch {
      continue;
    }
    if (!CRM_STAGES.includes(parsed?.stage)) continue;
    const ts = Date.parse(parsed.occurred_at ?? '');
    if (Number.isFinite(ts) && ts < cutoff) continue;
    const dedupeKey = parsed.lead_hash
      ? `${parsed.stage}:${parsed.lead_hash}`
      : `${parsed.stage}:${parsed.occurred_at}:${parsed.channel ?? ''}:${parsed.value_minor ?? ''}`;
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    events.push(parsed);
  }
  return events;
}

function emptyMetrics(reason) {
  return {
    qualified_leads: gap(SOURCE, reason),
    demos_booked: gap(SOURCE, reason),
    closed_won: gap(SOURCE, reason),
    closed_won_value_minor: gap(SOURCE, reason),
    lead_to_win_rate: gap(SOURCE, reason),
  };
}

function summariseEvents(events, lookbackDays) {
  if (events.length === 0) {
    const reason = `no CRM lead outcomes recorded in the last ${lookbackDays} days`;
    return { reason, metrics: emptyMetrics(reason) };
  }
  const qualified = events.filter((e) => e.stage === 'qualified_lead').length;
  const demos = events.filter((e) => e.stage === 'demo_booked').length;
  const wonEvents = events.filter((e) => e.stage === 'closed_won');
  const won = wonEvents.length;
  const valueEntries = wonEvents.map((e) => e.value_minor).filter((v) => typeof v === 'number');
  const wonValue = won > 0 && valueEntries.length === won
    ? derived(valueEntries.reduce((sum, v) => sum + v, 0), SOURCE, `sum of ${won} closed-won CRM deal values`)
    : gap(SOURCE, won === 0 ? 'no closed-won deals in window' : 'at least one closed-won deal has no value recorded');

  return {
    reason: null,
    metrics: {
      qualified_leads: measured(qualified, SOURCE, `CRM qualified leads (${lookbackDays}d)`),
      demos_booked: measured(demos, SOURCE, `CRM demos booked (${lookbackDays}d)`),
      closed_won: measured(won, SOURCE, `CRM closed-won deals (${lookbackDays}d)`),
      closed_won_value_minor: wonValue,
      lead_to_win_rate: qualified > 0
        ? derived(Number(((won / qualified) * 100).toFixed(2)), SOURCE, 'closed-won deals divided by qualified leads')
        : gap(SOURCE, 'no qualified leads in window to compute lead-to-win rate'),
    },
  };
}

/** Map a HubSpot, Attio, or Pipedrive API response into PII-stripped CRM events. */
function mapApiRecords(provider, payload) {
  const items = Array.isArray(payload?.results) ? payload.results
    : (Array.isArray(payload?.data) ? payload.data : []);
  const mapped = [];
  for (const item of items) {
    const props = item?.properties ?? item?.values ?? item ?? {};
    const stageRaw = props.dealstage ?? props.stage ?? props.status ?? item?.stage;
    const stage = normaliseStage(stageRaw);
    if (!stage) continue;
    const amountRaw = props.amount ?? props.value ?? item?.value;
    const amountMinor = Number.isFinite(Number(amountRaw)) ? Math.round(Number(amountRaw) * 100) : null;
    mapped.push(sanitiseCrmEvent({
      stage,
      lead_id: item?.id ?? props.hs_object_id ?? props.record_id,
      channel: props.utm_source ?? props.channel ?? 'crm',
      value_minor: amountMinor,
      occurred_at: props.closedate ?? props.createdate ?? item?.updated_at ?? new Date().toISOString(),
    }, { provider }));
  }
  return mapped;
}

const PROVIDER_ENDPOINTS = {
  hubspot: 'https://api.hubapi.com/crm/v3/objects/deals?limit=100&properties=dealstage,amount,closedate,utm_source',
  attio: 'https://api.attio.com/v2/objects/deals/records/query',
  pipedrive: 'https://api.pipedrive.com/v1/deals?limit=100',
};

/**
 * Create a read-only CRM / webhook lead-outcome connector.
 */
export function createCrmWebhookConnector({
  projectRoot = null,
  ledgerFile = null,
  provider = 'webhook',
  apiKey = null,
  tokenProvider = null,
  days = DEFAULT_DAYS,
  tenantId = null,
  fetchImpl = globalThis.fetch,
  sleep = (ms) => new Promise((r) => setTimeout(r, ms)),
  onEvent = null,
} = {}) {
  const resolvedLedger = ledgerFile
    ?? (typeof projectRoot === 'string' ? join(projectRoot, 'docs', 'analytics', 'crm-outcomes.jsonl') : null);
  const cleanProvider = CRM_PROVIDERS.includes(provider) ? provider : 'webhook';
  const hasApiAuth = () => (typeof apiKey === 'string' && apiKey.trim() !== '') || typeof tokenProvider === 'function';
  const emit = (event, detail = {}) => {
    if (typeof onEvent === 'function') {
      onEvent({ event, source: SOURCE, provider: cleanProvider, tenant_id: tenantId, at: new Date().toISOString(), ...detail });
    }
  };

  return {
    name: SOURCE,
    available: () => (resolvedLedger !== null && existsSync(resolvedLedger)) || (cleanProvider !== 'webhook' && hasApiAuth()),
    read: async () => {
      const readAt = new Date().toISOString();
      const lookbackDays = Number.isInteger(days) && days > 0 ? days : DEFAULT_DAYS;

      if (cleanProvider !== 'webhook' && hasApiAuth()) {
        let token;
        try {
          token = typeof tokenProvider === 'function' ? await tokenProvider({ scope: `crm.${cleanProvider}.readonly` }) : apiKey;
        } catch (err) {
          const reason = `CRM (${cleanProvider}) credential lookup failed: ${err?.message ?? 'unknown error'}`;
          emit('analytics.connector_auth_failed', { reason });
          return { source: SOURCE, provider: cleanProvider, available: false, reason, metrics: emptyMetrics(reason), read_at: readAt };
        }
        const baseEndpoint = PROVIDER_ENDPOINTS[cleanProvider];
        const endpoint = cleanProvider === 'pipedrive'
          ? `${baseEndpoint}&api_token=${encodeURIComponent(token.trim())}`
          : baseEndpoint;
        const init = cleanProvider === 'attio'
          ? { method: 'POST', headers: { authorization: `Bearer ${token.trim()}`, 'content-type': 'application/json' }, body: JSON.stringify({ limit: 100 }) }
          : cleanProvider === 'pipedrive'
            ? { method: 'GET' }
            : { method: 'GET', headers: { authorization: `Bearer ${token.trim()}` } };

        let response = await fetchImpl(endpoint, init);
        if (response.status === 429) {
          emit('analytics.connector_rate_limited', { status: 429, attempt: 1 });
          await sleep(25);
          response = await fetchImpl(endpoint, init);
        }
        if (response.status === 401 || response.status === 403) {
          const reason = `CRM (${cleanProvider}) authentication failed (HTTP ${response.status})`;
          emit('analytics.connector_auth_failed', { status: response.status, reason });
          return { source: SOURCE, provider: cleanProvider, available: false, reason, metrics: emptyMetrics(reason), read_at: readAt };
        }
        if (response.status === 429) {
          const reason = `CRM (${cleanProvider}) rate limit exceeded (HTTP 429)`;
          emit('analytics.connector_rate_limited', { status: 429, exhausted: true });
          return { source: SOURCE, provider: cleanProvider, available: false, reason, metrics: emptyMetrics(reason), read_at: readAt };
        }
        if (!response.ok) {
          const reason = `CRM (${cleanProvider}) API returned HTTP ${response.status}`;
          return { source: SOURCE, provider: cleanProvider, available: false, reason, metrics: emptyMetrics(reason), read_at: readAt };
        }
        const payload = await response.json();
        const nowMs = Date.now();
        const cutoffMs = nowMs - lookbackDays * 86400 * 1000;
        const events = mapApiRecords(cleanProvider, payload).filter((ev) => {
          const ts = Date.parse(ev.occurred_at ?? '');
          return Number.isFinite(ts) && ts >= cutoffMs && ts <= nowMs + 60000;
        });
        const { reason, metrics } = summariseEvents(events, lookbackDays);
        emit('analytics.connector_synced', { events: events.length, window_days: lookbackDays });
        return { source: SOURCE, provider: cleanProvider, available: true, reason, window_days: lookbackDays, metrics, read_at: readAt };
      }

      if (!resolvedLedger || !existsSync(resolvedLedger)) {
        const reason = 'no CRM webhook ledger found and no read-only CRM API credential configured';
        return { source: SOURCE, provider: cleanProvider, available: false, reason, metrics: emptyMetrics(reason), read_at: readAt };
      }

      const events = readCrmLedger(resolvedLedger, { days: lookbackDays });
      const { reason, metrics } = summariseEvents(events, lookbackDays);
      emit('analytics.connector_synced', { events: events.length, window_days: lookbackDays });
      return { source: SOURCE, provider: cleanProvider, available: true, reason, window_days: lookbackDays, metrics, read_at: readAt };
    },
  };
}
