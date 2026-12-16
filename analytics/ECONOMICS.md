# Internal cost to serve

`costs.mjs` extends the execution ledger and the redacted managed billing log.
It does not change customer model-usage or subscription meters. Internal financial
facts and reports belong in a private operator workspace (`dir`), never a tenant
workspace served to customers or `governance/costs.json`. Only trusted server-side
callers may pass `founder` or `operator_admin`; these functions are local finance
APIs, not HTTP authorization middleware. Do not expose them directly as routes.
Opaque tenant/module/run IDs only; no names, emails, prompts, credentials or raw
Stripe objects are accepted. New arbitrary fields are dropped at capture.

Finance configures `config/unit-costs.json` or supplies the environment-managed
`table` object. Rates are GBP per unit; `models` holds each exact model's four
GBP/token rates (`input_tokens`, `cached_input_tokens`, `cache_write_tokens`,
`output_tokens`). Convert contracted USD prices using the effective finance FX
rate before loading the table. Store the FX/source/effective date in its version;
no default conversion or inference prices are used. `rates` keys include
`container_second`, `storage_gb_second`, `operator_hour`, and finance-defined API
unit keys. Empty rates intentionally produce gaps. To cost minutes, use units
`actual_minutes / 60` with `rate_key: 'operator_hour'`. No assumed salary.

Direct COGS covers Luros-funded provider usage, delivery container/runtime and
storage, delivery APIs, actual settlement fees and delivery/onboarding operator
time. Customer-funded model, API and advertising spend is excluded. Product
engineering, sales, office expenses and indirect shared platform/support costs
are OpEx (`kind: 'opex'`) and excluded. A refund reduces ex-VAT revenue rather
than adding COGS. Never record a cost in both the execution and manual feeds:
execution IDs are `run-<run_id>-<component>`; use these IDs when replaying.

`recordRoutineExecution` optionally accepts trusted `economics` (private `dir`,
`role`, opaque tenant/offering `context`, optional environment `table`) and
`delivery` (`runtime_seconds`, `storage_gb_seconds`). It records actual ledger
usage with payer Luros for managed and customer for self-service/agency. Missing
usage/runtime/storage stays unavailable. `syncEconomics` reconciles existing
run records and facts and writes `economics/YYYY-MM.json` in the private dir.
The run ledger supplied to sync must belong to the context tenant. Never mix
multiple tenants' run directories. Failed capture is warning-only and reconciled
from this same ledger, not a parallel run recorder.

`recordBillingEconomics` imports `billing.invoice_paid` using the invoice ID to
deduplicate ex-VAT revenue and actual GBP fees. Supply the invoice's entitled
module IDs and billing period. Self-service/agency imports must use their real
SkillsVault settlement/subscription revenue (converted to GBP by finance), via
`recordEconomicsFact` revenue records; do not use a Luros key or assume £999.
Record each credit/refund once with a stable refund ID and its actual ex-VAT
amount. The managed refund log has cumulative gross charge refunds, so its gross
amount MUST NOT be used as an individual net refund. The refund adapter requires the individual Stripe `refund_id` and actual
incremental VAT-exclusive `net_pence`; missing evidence is rejected for reconciliation. Do not import successive cumulative totals as individual refunds.

For APIs, labour and other direct costs use `recordEconomicsFact`: stable `id`,
opaque `tenant_id`, `offering`, `period` (YYYY-MM), explicit `modules`, `kind:
'cogs'`, `component`, `payer`, and either actual GBP `amount_gbp` or actual `units`
plus configured `rate_key`. Optional routine attribution is retained. Actual
zero is accepted; missing values are null. Conflicting duplicate IDs fail closed.

A monthly `coverage` fact lists components whose feeds have been reconciled for
that tenant and module. Only assert coverage after checking billing, runtime,
API, operator and provider records. This is how an actual month with zero API
calls differs from missing API instrumentation. A missing feed or a single gap
suppresses complete COGS and margin, including aggregate views. Partial costs
remain visible. Missing revenue, refunds or non-positive net revenue suppresses
margin. No-activity offerings remain unavailable, not zero.

Shared direct costs and invoice revenue split equally among explicitly named
modules. Module revenue and shared direct costs split equally among observed
routines; no observed routine means no routine margin. This is a stated
foundational allocation, not an indirect-overhead allocation system.

Managed module alerts use the approved £999 ex-VAT contract price and 20%/25%
COGS thresholds (£199.80/£249.75). Supply actual elapsed billing-month fraction
for projections; the default is a completed month. Known partial cost alone may
raise an alert but never makes margin available. £60/£80 inference warning/cap
signals are emitted separately; the runner owns actual throttling. Reports emit
`economics.margin_computed`, `economics.margin_warning_80`,
`economics.margin_breach_75` and capture emits `economics.cogs_recorded` in the
existing analytics event ledger. These events are the Operations Centre input;
no customer dashboard receives internal financial telemetry.

Late evidence (for example, a settlement fee replacing a null fee) is an append-only
correction: record a new stable `id` with `supersedes` set to the original fact
ID. Tenant, offering, period, kind and component must match. Module allocation may
change; the original allocation is removed before the replacement is allocated.
To reverse a wrong cost, supersede it with `amount_pence: 0`.
The calculator excludes superseded facts; the audit trail remains intact.
Conflicting correction branches are rejected. Replay the same correction ID
rather than inventing another cost event.


## Integration contracts for PRs #401 and #398

Accounting schema `luros.economics/2` uses integer pence throughout aggregation,
allocation and refund accounting. Canonical input fields are `amount_pence` and
`net_pence`. GBP rate tables, provider billed GBP/USD and legacy `amount_gbp` /
`net_ex_vat_gbp` inputs cross an explicit boundary via `economicsGbpToPence`:
round once per source fact to the nearest penny (half up). Never round an
allocation independently: remainder pennies go to the first module/routine IDs
in lexical order, preserving the source total. GBP report fields are display
conversions from pence. Unknown amounts stay null. Non-integer pence is rejected.

#401's `guarantee-refund:<refund_id>` rows go directly to exported
`recordRefundEconomics({dir, role, period, modules, refund, offering})`.
`refund` carries opaque `tenant_id`, `refund_id`, `net_pence`, and optionally
`module`; pass modules explicitly for a shared refund. `vat_pence` and
`total_pence` are deliberately excluded from the revenue adjustment. The row is
incremental for one individual refund, never a cumulative charge snapshot.
Both guarantee and webhook importers MUST use this adapter with the same Stripe
refund ID. It stores `refund-<refund_id>` once, rejects conflicting amounts,
and reduces net revenue once regardless of source. `recordBillingEconomics`
requires this same refund identity for refund events. No stripe_event_id-based
refund accounting remains. This adapter is implemented here, not deferred to a
future cost-stream change.

#398 consumers use exported `economicsOpsSignals(report, {occurred_at})`.
It returns valid `luros.ops.event/1` exception envelopes: 80%/inference warnings
map to `cost_warning`; 75%/inference cap breaches map to `cost_cap`. Stable hashed
event/entity IDs fit the ingress's 160-character identifier limit. Sync also
writes these envelopes to `economics/YYYY-MM.ops.json` in the private finance
directory. Deliver each envelope using #398's `sendOpsEvent(project, event)` (or
its authenticated POST /ops/events transport) and existing consent/token checks.
Do not send a monthly cost total as an execution cost: that would double-count
#398's execution accumulator. No margin/revenue/component financial details are
included in these tenant-visible exception envelopes. No new ingestion store is
introduced. The adapter is complete and locally tested; deployment and transport
wiring follow the receiving stream's existing contract.

Managed invoice log fee enrichment now resolves charge/payment-intent and
balance-transaction IDs through authenticated Stripe GET calls. Only actual GBP
integer `fee` becomes `stripe_fee_pence` (with a GBP display conversion). Errors,
unsettled charges and non-GBP balances remain unavailable; no estimates or raw
Stripe payloads are logged. `managed-routes.js` changes only the billing cost
log enrichment path. Tests use injected Stripe fixtures, never real credentials.

Held producer dependencies remain #369 (actual managed runtime/provisioning)
and #375 (actual operator minutes and Operations Centre actions). Their absence
does not block implementing either integration adapter above; neither is left
to a future #373 change. Live producer/deployment verification remains pending.
