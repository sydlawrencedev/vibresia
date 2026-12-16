import { opsEventFromRun, sendOpsEvent } from './ops-sender.mjs';
/**
 * Routine execution, recorded by the thing that ran it.
 *
 * **The runner knows what ran, so the runner writes it down.** A ledger that
 * relies on an assistant remembering to call `analytics record` is a ledger
 * with the runs the assistant remembered, and the report built on it says
 * what it cost to run the routines somebody remembered.
 *
 * Three things happen when a routine finishes, and each is cheap:
 *
 *   the run     one `luros.analytics.run/1` line in the month's file, with
 *               the run's identifier, its module, routine and agent, how it
 *               ended, how long it took, the tokens the client reported
 *               and the files it produced.
 *   the assets  anything the routine declared it published — a page, a
 *               pull request, a campaign, a post — registered once, with
 *               the windows its channel is measured over.
 *   the events  `analytics.run_recorded` and `analytics.asset_registered`.
 *
 * **A token count the client did not report is a gap, never a zero.** Claude
 * Code prints usage on its result event, and that is read. The other clients
 * print none the kit can verify, so their runs carry a gap with the reason.
 *
 * **Nothing here throws into the run.** The caller gets a description of what
 * was and was not recorded and decides what to do with it.
 */

import { economicsRunFacts, readUnitCosts, recordEconomicsFact, syncEconomics } from './costs.mjs';
import { readAnalyticsConfig } from './config.mjs';
import { EVENTS, emitEvent } from './events.mjs';
import { usageFromClaudeResult, usageFromResponse } from './harnesses.mjs';
import { appendRun, hasRun } from './ledger.mjs';
import { gap, gapsIn } from './measure.mjs';
import { metersForRun } from './pricing.mjs';
import { CHANNELS, createAsset, registerAsset } from './attribution.mjs';
import { createRunRecord } from './record.mjs';

/**
 * The channel each routine's assets are measured on.
 *
 * **A routine with no entry makes assets with no windows.** The asset is
 * still registered and still has an identifier, and the ledger says it has
 * no window to be measured over rather than guessing one. A routine that
 * reports on a bug, an issue or an advisory has no marketing channel.
 */
export const CHANNEL_BY_ROUTINE = Object.freeze({
  'seo-audit': 'seo',
  'gsc-keyword-harvesting': 'seo',
  'internal-linking': 'seo',
  'ai-visibility-check': 'ai-visibility',
  'agent-surface-check': 'ai-visibility',
  'conversion-rate-optimisation': 'cro',
  'organic-conversion-review': 'cro',
  'paid-media-review': 'ads',
  'creative-queue': 'ads',
  'social-week': 'social',
  'video-pipeline': 'social',
  'newsletter-review': 'lifecycle',
  'sms-review': 'lifecycle',
  'link-building': 'distribution',
  'community-review': 'distribution',
  'partner-prospecting': 'distribution',
  'review-presence': 'distribution',
  'referral-review': 'distribution',
  'channel-ledger': 'distribution',
  'channel-map': 'distribution',
  'original-statistics': 'distribution',
});

/** How the runner's own words map to the run record's three statuses. */
export const STATUS_OF_OUTCOME = Object.freeze({
  complete: 'completed',
  'awaiting-review': 'completed',
  deferred: 'completed',
  blocked: 'failed',
  skipped: 'cancelled',
});

/**
 * The usage a client's stream reports.
 *
 * **Each client is read on its own terms, and a client that says nothing
 * produces a gap that names it.** Claude Code's last `result` event carries
 * `usage` and the models it ran; anything else is asked through the
 * harness table, which knows which clients report usage and which do not.
 *
 * @param {string} client the client the routine ran on
 * @param {object[]} events the client's parsed output
 * @returns {{usage: object, model: string|null}}
 */
export function usageFromStream(client, events) {
  const list = Array.isArray(events) ? events : [];
  if (client === 'claude') {
    const result = [...list].reverse().find((event) => event?.type === 'result');
    if (result === undefined) {
      return { usage: usageFromClaudeResult(null), model: null };
    }
    const models = result.modelUsage !== null && typeof result.modelUsage === 'object'
      ? Object.keys(result.modelUsage)
      : [];
    // **More than one model is not one model.** A run that used two cannot
    // be priced as either, so the model is left unnamed and the cost says
    // so.
    return { usage: usageFromClaudeResult(result), model: models.length === 1 ? models[0] : null };
  }
  return { usage: usageFromResponse(client ?? 'unknown', {}), model: null };
}

/**
 * The assets a routine declared, checked.
 *
 * **Only what the routine said it made.** A report path is a deliverable,
 * not an asset: it is the routine's own working. An asset is something that
 * goes out into the world and is measured there.
 *
 * @param {unknown} declared `result.assets`
 * @returns {{assets: object[], rejected: string[]}}
 */
export function declaredAssets(declared) {
  const assets = [];
  const rejected = [];
  if (declared === undefined || declared === null) return { assets, rejected };
  if (!Array.isArray(declared)) return { assets, rejected: ['the routine\'s assets were not a list'] };
  for (const entry of declared.slice(0, 50)) {
    if (entry === null || typeof entry !== 'object') {
      rejected.push('an asset the routine declared was not an object');
      continue;
    }
    assets.push(entry);
  }
  if (declared.length > 50) rejected.push(`${declared.length - 50} assets past the first 50 were not registered`);
  return { assets, rejected };
}

/**
 * Records what a routine run did.
 *
 * @param {object} input
 * @param {string} input.project the project root
 * @param {object} input.receipt the runner's receipt
 * @param {object[]} [input.events] the client's parsed output
 * @param {object[]} [input.assets] the assets the routine declared
 * @param {string} [input.analyticsDir] the analytics directory, relative to the project
 * @returns {{recorded: boolean, file: string|null, run_id: string|null, asset_ids: string[], gaps: number, warnings: string[]}}
 */
export async function recordRoutineExecution({ project, receipt, events = [], assets = [], analyticsDir, economics = null, delivery = null } = {}) {
  const warnings = [];
  const outcome = {
    recorded: false, file: null, run_id: receipt?.run_id ?? null, asset_ids: [], gaps: 0, warnings,
  };
  try {
    const routine = String(receipt?.job_id ?? '').replace(/^routine:/, '');
    if (routine === '' || typeof receipt?.run_id !== 'string') {
      warnings.push('the receipt has no run or routine, so no record was made');
      return outcome;
    }
    const { dir, config, errors } = readAnalyticsConfig(project, analyticsDir === undefined ? {} : { dir: analyticsDir });
    for (const message of errors) {
      warnings.push(message);
      emitEvent(dir, EVENTS.SOURCE_GAP, { source: 'config', reason: message, run_id: receipt.run_id });
    }

    const { usage, model } = usageFromStream(receipt.client, events);
    const started = receipt.started_at;
    const ended = receipt.completed_at ?? new Date().toISOString();
    const reports = Array.isArray(receipt.reports) ? receipt.reports : [];

    // **Assets are registered first, so the run can name them.**
    const registered = [];
    for (const declared of assets) {
      const channel = CHANNELS.includes(declared.channel) ? declared.channel : (CHANNEL_BY_ROUTINE[routine] ?? null);
      let asset;
      try {
        asset = createAsset({
          kind: declared.kind,
          ref: declared.ref,
          channel,
          label: declared.label,
          runId: receipt.run_id,
          module: receipt.capability ?? null,
          routine,
          registeredAt: ended,
        });
      } catch (err) {
        warnings.push(err.message);
        emitEvent(dir, EVENTS.SOURCE_GAP, { source: 'assets', reason: err.message, run_id: receipt.run_id, routine });
        continue;
      }
      const result = registerAsset(dir, asset);
      if (!result.ok) {
        warnings.push(...result.errors);
        continue;
      }
      if (!registered.includes(result.asset.asset_id)) registered.push(result.asset.asset_id);
      if (result.created) {
        emitEvent(dir, EVENTS.ASSET_REGISTERED, {
          run_id: receipt.run_id,
          asset_id: result.asset.asset_id,
          kind: result.asset.kind,
          channel: result.asset.channel,
          windows: result.asset.windows.map((window) => window.days),
        });
        if (result.asset.channel === null) {
          emitEvent(dir, EVENTS.SOURCE_GAP, {
            source: 'attribution',
            reason: `no measurement window is defined for the ${routine} routine, so ${result.asset.asset_id} will not be measured until it is given a channel`,
            run_id: receipt.run_id,
            asset_id: result.asset.asset_id,
          });
        }
      }
    }
    outcome.asset_ids = registered;

    const record = createRunRecord({
      kind: 'routine',
      name: routine,
      harness: receipt.client ?? null,
      model,
      status: STATUS_OF_OUTCOME[receipt.status] ?? 'failed',
      startedAt: started,
      endedAt: ended,
      usage,
      id: `routine-${routine}-${receipt.run_id}`,
      execution: {
        run_id: receipt.run_id,
        module: receipt.capability ?? null,
        routine,
        agent: receipt.agent ?? null,
        outcome: receipt.status ?? null,
        asset_ids: registered,
        deliverables: reports.map((report) => ({
          path: report.path,
          bytes: report.bytes ?? null,
          sha256: report.sha256 ?? null,
        })),
      },
    });
    // Trusted managed runner telemetry, never inferred from local wall time.
    if (delivery !== null) record.delivery = Object.fromEntries(
      ['inference_billed_gbp', 'inference_billed_usd', 'runtime_seconds', 'storage_gb_seconds'].map((field) => [
        field, typeof delivery[field] === 'number' && Number.isFinite(delivery[field]) && delivery[field] >= 0 ? delivery[field] : null,
      ]),
    );
    record.cost = { meters: metersForRun(record, {
      prices: config.prices, subscription: config.subscription, local: config.local,
    }) };
    record.permission_decisions = receipt.governance ? [receipt.governance] : [];
    record.approval_request_ids = receipt.approval_request_ids ?? [];
    record.error_code = receipt.governance?.code && receipt.governance.code !== 'allowed' ? receipt.governance.code : receipt.status === 'blocked' ? 'routine_blocked' : null;
    record.ops_signal = receipt.governance?.event?.startsWith('run.blocked') ? 'permission_denied' : receipt.status === 'awaiting-review' ? 'approval_required' : null;
    record.gaps = gapsIn(record);
    outcome.gaps = record.gaps.length;

    if (hasRun(dir, receipt.run_id, record.started_at)) {
      warnings.push('this run was already recorded, so it was not recorded twice');
      return outcome;
    }
    const written = appendRun(dir, record);
    if (!written.ok) {
      warnings.push(...written.errors);
      emitEvent(dir, EVENTS.SOURCE_GAP, { source: 'ledger', reason: written.errors.join('; '), run_id: receipt.run_id });
      return outcome;
    }
    if (economics !== null) {
      try {
        const table = readUnitCosts(project, economics.table);
        for (const fact of economicsRunFacts(record, economics.context, table)) {
          recordEconomicsFact({ dir: economics.dir, role: economics.role, fact });
        }
        syncEconomics({ project, dir: economics.dir, role: economics.role, context: economics.context,
          period: record.started_at.slice(0, 7), table, elapsed_fraction: economics.elapsed_fraction });
      } catch {
        warnings.push('internal economics capture failed; finance must reconcile the execution ledger');
      }
    }
    outcome.recorded = true;
    outcome.file = written.file;
    try {
      outcome.telemetry = await sendOpsEvent(project, opsEventFromRun(record, process.env.LUROS_TENANT_ID));
    } catch {
      outcome.telemetry = { sent: false, reason: 'delivery_failed' };
      warnings.push('operational telemetry delivery failed; replay the local ledger');
    }
    emitEvent(dir, EVENTS.RUN_RECORDED, {
      run_id: receipt.run_id,
      module: receipt.capability ?? null,
      routine,
      agent: receipt.agent ?? null,
      status: record.status,
      outcome: receipt.status ?? null,
      duration_ms: record.duration_ms,
      tokens: record.usage.total_tokens.source === 'unavailable' ? 'unavailable' : record.usage.total_tokens.value,
      gaps: record.gaps.length,
      asset_ids: registered,
    });
    return outcome;
  } catch (err) {
    warnings.push(`the run could not be recorded: ${err.message}`);
    return outcome;
  }
}

/** A gap for a client that reports nothing, for callers that want the text. */
export function noUsage(client, reason) {
  return gap(client ?? 'unknown', reason);
}
