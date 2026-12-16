/** Internal finance ledger. Never include this file in customer dashboard state. */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import { appendLine, readLines, readJson, readRuns, writeJson } from './ledger.mjs';
import { emitEvent } from './events.mjs';
import { derived, gap } from './measure.mjs';

const ECON_COMPONENTS = ['inference', 'compute', 'storage', 'api', 'stripe', 'operator'];
const ECON_OFFERINGS = ['self-service', 'managed', 'agency'];
const ECON_ID = /^[a-zA-Z0-9_-]{1,160}$/;

function economicsIdentifier(value) {
  return typeof value === 'string' && ECON_ID.test(value);
}

/** Explicit GBP boundary: round once to the nearest penny, half up. */
export function economicsGbpToPence(value) {
  if (!economicsNumber(value)) return null;
  const [coefficient, exponent = '0'] = String(value).split('e');
  const [whole, fraction = ''] = coefficient.split('.');
  const digits = BigInt(whole + fraction);
  const shift = 2 + Number(exponent) - fraction.length;
  const divisor = shift < 0 ? 10n ** BigInt(-shift) : 1n;
  const rounded = shift >= 0 ? digits * 10n ** BigInt(shift)
    : digits / divisor + (digits % divisor * 2n >= divisor ? 1n : 0n);
  const pence = Number(rounded);
  if (!Number.isSafeInteger(pence)) throw new Error('money exceeds safe integer range');
  return pence;
}
function economicsPence(value) {
  return Number.isSafeInteger(value) && value >= 0;
}
function economicsSplit(pence, count, index) {
  return Math.floor(pence / count) + (index < pence % count ? 1 : 0);
}
function economicsFactMoney(fact, penceKey, legacyKey) {
  if (fact[penceKey] !== undefined) return economicsPence(fact[penceKey]) ? fact[penceKey] : null;
  return economicsGbpToPence(fact[legacyKey]);
}

function economicsAccess(role) {
  if (!['founder', 'operator_admin'].includes(role)) throw new Error('internal finance access required');
}
function economicsNumber(value) {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}
function economicsAmount(value, detail = 'configured unit costs') {
  return economicsNumber(value) ? derived(value, 'unit-costs', detail) : gap('economics', 'missing cost, usage, rate or currency conversion');
}

/** Finance supplies effective GBP/unit rates; inference rates are GBP/token. No defaults. */
export function readUnitCosts(project, override = null) {
  const table = override ?? readJson(join(project, 'config/unit-costs.json'));
  if (!table || table.currency !== 'GBP' || typeof table.version !== 'string') throw new Error('a versioned GBP unit-cost table is required');
  return table;
}

/** Allowlisted financial facts only. Caller IDs must be opaque, never emails or names. */
export function recordEconomicsFact({ dir, role, fact }) {
  economicsAccess(role);
  if (!economicsIdentifier(fact?.id) || !economicsIdentifier(fact?.tenant_id)
    || !ECON_OFFERINGS.includes(fact?.offering) || !/^\d{4}-(0[1-9]|1[0-2])$/.test(fact?.period ?? '')
    || !['cogs', 'revenue', 'refund', 'opex', 'coverage'].includes(fact?.kind)) throw new Error('invalid financial fact');
  const modules = fact.modules ?? (fact.module ? [fact.module] : []);
  if (!Array.isArray(modules) || !modules.length || modules.some((id) => !economicsIdentifier(id))) throw new Error('explicit module allocation required');
  if (fact.kind === 'cogs' && !ECON_COMPONENTS.includes(fact.component)) throw new Error('unknown direct cost component');
  if (fact.routine && !economicsIdentifier(fact.routine)) throw new Error('invalid routine');
  const row = Object.fromEntries(['id', 'tenant_id', 'offering', 'period', 'kind', 'component', 'routine', 'run_id', 'payer', 'rate_key', 'supersedes'].filter((key) => fact[key] !== undefined).map((key) => [key, fact[key]]));
  if (row.supersedes && !economicsIdentifier(row.supersedes)) throw new Error('invalid correction identity');
  if (row.run_id && !economicsIdentifier(row.run_id)) throw new Error('invalid run id');
  if (row.rate_key && !economicsIdentifier(row.rate_key)) throw new Error('invalid rate key');
  if (row.payer && !['luros', 'customer'].includes(row.payer)) throw new Error('invalid payer');
  row.modules = [...new Set(modules)].sort();
  for (const key of ['amount_pence', 'net_pence', 'units']) if (fact[key] !== undefined) {
    if (fact[key] !== null && !(key === 'units' ? economicsNumber(fact[key]) : economicsPence(fact[key]))) throw new Error('invalid financial amount');
    row[key] = fact[key];
  }
  for (const [key, legacy] of [['amount_pence', 'amount_gbp'], ['net_pence', 'net_ex_vat_gbp']]) {
    if (fact[key] === undefined && fact[legacy] !== undefined) row[key] = economicsGbpToPence(fact[legacy]);
  }
  if (fact.kind === 'coverage') {
    if (!Array.isArray(fact.components) || fact.components.some((c) => !ECON_COMPONENTS.includes(c))) throw new Error('invalid coverage');
    row.components = [...new Set(fact.components)];
  }
  const file = join(dir, 'economics/facts.jsonl');
  const before = readLines(file);
  if (before.unreadable) throw new Error('financial ledger contains unreadable rows');
  if (row.supersedes) {
    const original = before.values.find((entry) => entry.id === row.supersedes);
    if (!original || original.tenant_id !== row.tenant_id || original.kind !== row.kind
      || original.component !== row.component || original.period !== row.period
      || original.offering !== row.offering
      || before.values.some((entry) => entry.supersedes === row.supersedes && entry.id !== row.id)) throw new Error('invalid correction target');
  }
  if (row.kind === 'cogs' && row.run_id && before.values.some((entry) => entry.id !== row.id && entry.id !== row.supersedes && !before.values.some((correction) => correction.supersedes === entry.id)
    && entry.tenant_id === row.tenant_id && entry.run_id === row.run_id && entry.component === row.component)) {
    throw new Error('run component already recorded under another identity');
  }
  const held = before.values.find((entry) => entry.id === row.id);
  if (held) {
    if (JSON.stringify(held) !== JSON.stringify(row)) throw new Error('financial fact id conflict');
    return { created: false, fact: held };
  }
  appendLine(file, row);
  if (row.kind === 'cogs') emitEvent(dir, 'economics.cogs_recorded', row);
  return { created: true, fact: row };
}

/** Price the existing execution ledger; customer inference never becomes Luros COGS. */
export function economicsRunFacts(record, context, table) {
  const base = { tenant_id: context.tenant_id, offering: context.offering, period: record.started_at.slice(0, 7), modules: [record.module], routine: record.routine ?? record.name, run_id: record.run_id ?? record.id, kind: 'cogs' };
  const payer = context.offering === 'managed' ? 'luros' : 'customer';
  const fields = ['input_tokens', 'cached_input_tokens', 'cache_write_tokens', 'output_tokens'];
  const rates = table.models?.[record.model];
  const values = fields.map((key) => record.usage?.[key]?.value);
  const calculatedInference = rates && fields.every((key, i) => economicsNumber(rates[key]) && economicsNumber(values[i]))
    ? fields.reduce((total, key, i) => total + rates[key] * values[i], 0) : null;
  const telemetry = record.delivery ?? {};
  const inference = economicsNumber(telemetry.inference_billed_gbp) ? telemetry.inference_billed_gbp
    : economicsNumber(telemetry.inference_billed_usd) && economicsNumber(table.usd_to_gbp)
      ? telemetry.inference_billed_usd * table.usd_to_gbp : calculatedInference;
  return [
    { ...base, id: `run-${base.run_id}-inference`, component: 'inference', payer, amount_pence: economicsGbpToPence(inference) },
    ...[['compute', 'runtime_seconds', 'container_second'], ['storage', 'storage_gb_seconds', 'storage_gb_second']].map(([component, field, rate_key]) => ({
      ...base, id: `run-${base.run_id}-${component}`, component, payer, units: telemetry[field] ?? null, rate_key,
    })),
  ];
}

/** Explicit monthly coverage confirms a component's feed is complete, including real zero activity. */
export function computeEconomics({ facts, table, period, elapsed_fraction = 1 }) {
  if (!(elapsed_fraction > 0 && elapsed_fraction <= 1)) throw new Error('elapsed fraction must be in (0,1]');
  const unique = new Map();
  for (const fact of facts.filter((entry) => entry.period === period)) {
    if (unique.has(fact.id) && JSON.stringify(unique.get(fact.id)) !== JSON.stringify(fact)) throw new Error('conflicting financial facts');
    unique.set(fact.id, fact);
  }
  const superseded = new Set([...unique.values()].map((fact) => fact.supersedes).filter(Boolean));
  const buckets = new Map();
  for (const fact of [...unique.values()].filter((entry) => !superseded.has(entry.id))) for (const module of [...fact.modules].sort()) {
    const key = `${fact.offering}/${fact.tenant_id}/${module}`;
    if (!buckets.has(key)) buckets.set(key, { offering: fact.offering, tenant_id: fact.tenant_id, module, facts: [] });
    buckets.get(key).facts.push({ ...fact, allocation_count: fact.modules.length, allocation_index: [...fact.modules].sort().indexOf(module) });
  }
  const rows = [...buckets.values()].map((bucket) => {
    const components = Object.fromEntries(ECON_COMPONENTS.map((name) => [name, 0]));
    const missing = new Set(ECON_COMPONENTS);
    let revenue = 0;
    let revenueKnown = false;
    let revenueGap = false;
    const routines = new Map();
    for (const fact of bucket.facts) {
      if (fact.kind === 'coverage') { for (const component of fact.components) missing.delete(component); continue; }
      if (fact.kind === 'revenue' || fact.kind === 'refund') {
        const netPence = economicsFactMoney(fact, 'net_pence', 'net_ex_vat_gbp');
        if (netPence === null) revenueGap = true;
        else { revenue += economicsSplit(netPence, fact.allocation_count, fact.allocation_index) * (fact.kind === 'refund' ? -1 : 1); if (fact.kind === 'revenue') revenueKnown = true; }
        continue;
      }
      if (fact.kind !== 'cogs') continue;
      if (fact.routine && !routines.has(fact.routine)) routines.set(fact.routine, 0);
      if (fact.payer === 'customer') { missing.delete(fact.component); continue; }
      const amount = fact.amount_pence !== undefined || fact.amount_gbp !== undefined
        ? economicsFactMoney(fact, 'amount_pence', 'amount_gbp')
        : economicsNumber(fact.units) && economicsNumber(table.rates?.[fact.rate_key]) ? economicsGbpToPence(fact.units * table.rates[fact.rate_key]) : null;
      if (!economicsNumber(amount)) { missing.add(`gap:${fact.component}`); continue; }
      components[fact.component] += economicsSplit(amount, fact.allocation_count, fact.allocation_index);
      const routine = fact.routine ?? 'shared';
      routines.set(routine, (routines.get(routine) ?? 0) + economicsSplit(amount, fact.allocation_count, fact.allocation_index));
    }
    const total = Object.values(components).reduce((a, b) => a + b, 0);
    if (!Number.isSafeInteger(total) || !Number.isSafeInteger(revenue)) throw new Error('money total exceeds safe integer range');
    const known = missing.size === 0;
    const net = revenueKnown && !revenueGap ? revenue : null;
    const projected = known ? total / elapsed_fraction : null;
    const alerts = [];
    if (bucket.offering === 'managed') {
      // Contract price and approved envelope, not an inferred salary or provider rate.
      const price = economicsGbpToPence(table.managed_monthly_price_gbp);
      if (economicsNumber(price) && price > 0) {
        if (total / elapsed_fraction > price * 0.25) alerts.push('economics.margin_breach_75');
        else if (total / elapsed_fraction > price * 0.20) alerts.push('economics.margin_warning_80');
      }
      if (economicsNumber(table.inference_cap_gbp) && components.inference / elapsed_fraction >= economicsGbpToPence(table.inference_cap_gbp)) alerts.push('economics.inference_cap');
      else if (economicsNumber(table.inference_warning_gbp) && components.inference / elapsed_fraction >= economicsGbpToPence(table.inference_warning_gbp)) alerts.push('economics.inference_warning');
    }
    const namedRoutines = [...routines.keys()].filter((name) => name !== 'shared');
    const routineRows = namedRoutines.sort().map((routine, index) => {
      const cost = routines.get(routine) + economicsSplit(routines.get('shared') ?? 0, namedRoutines.length, index);
      const allocatedRevenue = net === null ? null : economicsSplit(Math.abs(net), namedRoutines.length, index) * Math.sign(net);
      return { routine, allocated_revenue_pence: allocatedRevenue, allocated_revenue_gbp: allocatedRevenue === null ? null : allocatedRevenue / 100, direct_cogs_pence: known ? cost : null, direct_cogs_gbp: known ? cost / 100 : null,
        partial_cogs_gbp: cost / 100, margin: known && allocatedRevenue > 0 ? (allocatedRevenue - cost) / allocatedRevenue : null };
    });
    return { offering: bucket.offering, tenant_id: bucket.tenant_id, module: bucket.module, net_revenue_pence: net, net_revenue_gbp: net === null ? null : net / 100,
      direct_cogs_pence: known ? total : null, direct_cogs: known ? economicsAmount(total / 100) : gap('economics', [...missing].join(', ')), partial_cogs_pence: total, partial_cogs_gbp: total / 100, components_pence: components, components: Object.fromEntries(Object.entries(components).map(([key, value]) => [key, value / 100])),
      margin: known && net > 0 ? derived((net - total) / net, 'economics', 'ex-VAT revenue net of refunds less direct COGS') : gap('economics', 'revenue or COGS unavailable, or revenue non-positive'),
      projected_monthly_cogs_gbp: projected === null ? null : projected / 100, alerts, routines: routineRows };
  });
  const aggregate = (selected) => {
    const known = selected.length > 0 && selected.every((r) => r.direct_cogs.source !== 'unavailable');
    const revenueKnown = selected.length > 0 && selected.every((r) => r.net_revenue_gbp !== null);
    const revenue = selected.reduce((n, r) => n + (r.net_revenue_pence ?? 0), 0);
    const cogs = selected.reduce((n, r) => n + r.partial_cogs_pence, 0);
    return { net_revenue_gbp: selected.length && selected.every((r) => r.net_revenue_gbp !== null) ? revenue / 100 : null,
      net_revenue_pence: revenueKnown ? revenue : null, direct_cogs_pence: known ? cogs : null, direct_cogs_gbp: known ? cogs / 100 : null, margin: known && revenueKnown && revenue > 0 ? (revenue - cogs) / revenue : null };
  };
  return { schema: 'luros.economics/2', period, currency: 'GBP', rate_version: table.version,
    allocation: 'Shared direct costs and invoice revenue split equally over explicitly named modules. Indirect overhead excluded. Module revenue and shared direct costs split equally among observed routines; no routines means no routine allocation.',
    modules: rows, offerings: Object.fromEntries([...ECON_OFFERINGS, 'consolidated'].map((offering) => [offering, aggregate(rows.filter((r) => offering === 'consolidated' || r.offering === offering))])),
    customers: [...new Set(rows.map((r) => r.tenant_id))].map((tenant_id) => ({ tenant_id, ...aggregate(rows.filter((r) => r.tenant_id === tenant_id)) })) };
}

/** Internal sync uses existing run ledger and finance facts, never customer costs.json. */
export function syncEconomics({ project, dir, role, context, period, table: override, elapsed_fraction = 1 }) {
  economicsAccess(role);
  const table = readUnitCosts(project, override);
  const runs = readRuns(dir);
  for (const record of runs.records.filter((r) => r.started_at.startsWith(period) && r.module)) {
    for (const fact of economicsRunFacts(record, context, table)) recordEconomicsFact({ dir, role, fact });
  }
  const ledger = readLines(join(dir, 'economics/facts.jsonl'));
  if (ledger.unreadable || runs.unreadable.length) throw new Error('unreadable economics source; margin unavailable');
  const report = computeEconomics({ facts: ledger.values, table, period, elapsed_fraction });
  const path = `economics/${period}.json`;
  const previous = readJson(join(dir, path));
  if (JSON.stringify(previous) !== JSON.stringify(report)) {
    writeJson(dir, path, report);
    writeJson(dir, `economics/${period}.ops.json`, economicsOpsSignals(report));
    for (const row of report.modules) {
      const fields = { tenant_id: row.tenant_id, module: row.module, offering: row.offering, components: row.components };
      emitEvent(dir, 'economics.margin_computed', fields);
      for (const alert of row.alerts) emitEvent(dir, alert, fields);
    }
  }
  return report;
}

/** Billing adapter accepts the existing redacted managed billing log, not Stripe payloads. */
export function recordBillingEconomics({ dir, role, log, offering = 'managed', modules, period, net_refund_gbp = null }) {
  economicsAccess(role);
  const base = { tenant_id: log.tenant_id, offering, modules, period };
  if (log.event === 'billing.invoice_paid') {
    const identity = log.invoice;
    return [
      recordEconomicsFact({ dir, role, fact: { ...base, id: `invoice-${identity}`, kind: 'revenue', net_ex_vat_gbp: log.net_revenue_gbp ?? null } }),
      recordEconomicsFact({ dir, role, fact: { ...base, id: `fee-${identity}`, kind: 'cogs', component: 'stripe', payer: 'luros', amount_pence: log.stripe_fee_pence ?? economicsGbpToPence(log.stripe_fee_gbp) } }),
    ];
  }
  // Refund/credit identities must be individual events, never cumulative charge totals.
  if (log.event === 'billing.refund_recorded') {
    return [recordRefundEconomics({ dir, role, offering, modules, period, refund: { tenant_id: log.tenant_id, refund_id: log.refund_id, net_pence: log.net_pence ?? economicsGbpToPence(net_refund_gbp) } })];
  }
  return [];
}

/** #401 contract: one incremental VAT-exclusive refund amount per Stripe refund id. */
export function recordRefundEconomics({ dir, role, refund, offering = 'managed', period, modules }) {
  if (!economicsIdentifier(refund?.refund_id) || !economicsPence(refund?.net_pence)) throw new Error('incremental refund_id and net_pence required');
  return recordEconomicsFact({ dir, role, fact: {
    id: `refund-${refund.refund_id}`, tenant_id: refund.tenant_id, offering, period,
    modules: modules ?? [refund.module], kind: 'refund', net_pence: refund.net_pence,
  } });
}

/** #398 exception contract. No execution cost event: avoids counting monthly totals twice. */
export function economicsOpsSignals(report, { occurred_at = new Date().toISOString() } = {}) {
  return report.modules.flatMap((row) => row.alerts.map((alert) => ({
    schema: 'luros.ops.event/1', type: 'exception',
    event_id: `cost:${createHash('sha256').update(JSON.stringify([report.period, row.tenant_id, row.offering, row.module, alert, row.partial_cogs_pence])).digest('hex')}`,
    tenant_id: row.tenant_id, entity_key: `cost:${createHash('sha256').update(JSON.stringify([report.period, row.module])).digest('hex')}`, module_id: row.module,
    occurred_at, signal: ['economics.margin_breach_75', 'economics.inference_cap'].includes(alert) ? 'cost_cap' : 'cost_warning',
    summary: alert,
  })));
}
