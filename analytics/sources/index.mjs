/**
 * The source connectors, and where they read from.
 *
 * **The kit's own paths are reused, not reinvented.** The Search Console
 * export and the PostHog project are already configured in the customer's
 * project — the answers the install collected live in the project config —
 * and the connectors look there first. A source the customer has not
 * connected reports that it is not connected, which is a fact about the
 * project and not a fault in the kit.
 *
 * Nothing here reaches the network at import time, and every connector can
 * be built with no credentials at all.
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

import { readState } from '../../scripts/state-file.mjs';
import { createAdsConnector } from './ads.mjs';
import { createAiVisibilityConnector } from './ai-visibility.mjs';
import { createCrmWebhookConnector, ingestCrmWebhookEvent } from './crm-webhook.mjs';
import { createGa4Connector } from './ga4.mjs';
import { createGscConnector } from './gsc.mjs';
import { createPostHogConnector } from './posthog.mjs';
import { createStripeRevenueConnector } from './stripe-revenue.mjs';

export {
  createAdsConnector,
  createAiVisibilityConnector,
  createCrmWebhookConnector,
  createGa4Connector,
  createGscConnector,
  createPostHogConnector,
  createStripeRevenueConnector,
  ingestCrmWebhookEvent,
};

/**
 * The file the install writes the customer's answers into.
 */
export const ANSWERS_FILE = join('.agents', 'project.config.json');

/**
 * The answers a project was installed with.
 *
 * **Three places, in order.** The project config holds the answers the
 * install wrote. The state file holds the answers a person has since
 * corrected. The analytics configuration holds the ones that are about
 * measurement rather than about the product. A project that has none of
 * them has no answers, and the connectors simply have nothing to point
 * at.
 *
 * @param {string} projectRoot
 * @returns {object} the answers, keyed by their question id
 */
export function projectAnswers(projectRoot) {
  const answers = {};
  const file = join(projectRoot, ANSWERS_FILE);
  if (existsSync(file)) {
    try {
      const parsed = JSON.parse(readFileSync(file, 'utf8'));
      if (parsed !== null && typeof parsed === 'object' && !Array.isArray(parsed)) {
        Object.assign(answers, parsed);
      }
    } catch {
      // **A config that will not parse is a config the kit cannot trust.**
      // The answers it held are ignored rather than guessed at.
    }
  }
  try {
    const state = readState(projectRoot);
    if (state !== null && state.answers !== null && typeof state.answers === 'object') {
      for (const [key, value] of Object.entries(state.answers)) {
        if (typeof value === 'string' && value.trim() !== '') answers[key] = value;
      }
    }
  } catch {
    // The state file is optional. A project without one has no answers
    // beyond the config.
  }
  return answers;
}

/**
 * Where each source reads from.
 *
 * **The explicit setting wins, then the project's own answer, then
 * nothing.** A customer who puts a path in the analytics config gets that
 * path; a customer who answered the install question gets the path they
 * answered with; a customer who did neither gets a source that reports
 * it is not connected.
 *
 * @param {object} options
 * @param {string} options.projectRoot
 * @param {object} options.config the analytics configuration
 * @returns {object} the resolved paths and addresses
 */
export function resolveSourcePaths({ projectRoot, config }) {
  const answers = projectAnswers(projectRoot);
  const sources = config?.sources ?? {};
  const operationsDir = typeof sources.ops_dir === 'string' && sources.ops_dir.trim() !== ''
    ? sources.ops_dir
    : (typeof answers.ops_dir === 'string' && answers.ops_dir.trim() !== '' ? answers.ops_dir : null);

  const resolveIn = (path) => (path === null ? null : resolve(projectRoot, path));

  // **The exporter writes to one folder and the routines document
  // another.** Both are looked for, and the exporter's own comes first.
  const pulseDir = operationsDir === null ? null : join(operationsDir, 'seo', 'pulse');
  const gscDirs = typeof sources.gsc_data_dir === 'string' && sources.gsc_data_dir.trim() !== ''
    ? [resolveIn(sources.gsc_data_dir)]
    : (pulseDir === null
      ? []
      : [join(pulseDir, 'exports'), join(pulseDir, 'data'), pulseDir]);

  return {
    answers,
    operations_dir: operationsDir,
    gsc_data_dirs: gscDirs,
    gsc_data_dir: gscDirs[0] ?? null,
    ai_visibility_dir: resolveIn(
      typeof sources.ai_visibility_dir === 'string' && sources.ai_visibility_dir.trim() !== ''
        ? sources.ai_visibility_dir
        : (operationsDir === null ? null : join(operationsDir, 'seo', 'ai-visibility')),
    ),
    analytics_host: typeof sources.analytics_host === 'string' && sources.analytics_host.trim() !== ''
      ? sources.analytics_host.trim()
      : (typeof answers.analytics_host === 'string' && answers.analytics_host.trim() !== '' ? answers.analytics_host.trim() : null),
    analytics_project: typeof sources.analytics_project === 'string' && sources.analytics_project.trim() !== ''
      ? sources.analytics_project.trim()
      : (typeof answers.analytics_project === 'string' && answers.analytics_project.trim() !== '' ? answers.analytics_project.trim() : null),
    conversion_events: Array.isArray(sources.conversion_events)
      ? sources.conversion_events.filter((name) => typeof name === 'string')
      : [],
  };
}

/**
 * Every connector, built from the project's own answers.
 *
 * @param {object} options
 * @param {string} options.projectRoot
 * @param {object} options.config the analytics configuration
 * @param {Function} [options.fetchImpl] the fetch the PostHog connector uses
 * @returns {object[]} the connectors
 */
export function createConnectors({ projectRoot, config, fetchImpl = globalThis.fetch }) {
  const paths = resolveSourcePaths({ projectRoot, config });
  const gscDays = typeof config?.sources?.gsc_days === 'number' ? config.sources.gsc_days : 28;
  return [
    createGscConnector({
      dataDir: paths.gsc_data_dirs,
      // **The second path is the project's own warehouse**, read with the
      // same host, project id and personal key as the PostHog connector.
      // The export is still preferred; this is what closes a routine on a
      // machine where the Google token was never set.
      warehouse: {
        host: paths.analytics_host,
        project: paths.analytics_project,
        apiKey: process.env.POSTHOG_PERSONAL_API_KEY ?? null,
        days: gscDays,
        site: typeof paths.answers?.site_url === 'string' ? paths.answers.site_url : null,
        fetchImpl,
      },
    }),
    createPostHogConnector({
      host: paths.analytics_host,
      project: paths.analytics_project,
      apiKey: process.env.POSTHOG_PERSONAL_API_KEY ?? null,
      events: paths.conversion_events,
      days: typeof config?.sources?.conversion_days === 'number' ? config.sources.conversion_days : 30,
      fetchImpl,
    }),
    createAiVisibilityConnector({ dir: paths.ai_visibility_dir }),
    createAdsConnector({ projectRoot }),
    createGa4Connector({
      propertyId: config?.sources?.ga4_property_id ?? process.env.GA4_PROPERTY_ID ?? null,
      accessToken: process.env.GA4_ACCESS_TOKEN ?? null,
      days: typeof config?.sources?.ga4_days === 'number' ? config.sources.ga4_days : 28,
      conversionEvents: Array.isArray(config?.sources?.ga4_conversion_events) ? config.sources.ga4_conversion_events : [],
      fetchImpl,
    }),
    createStripeRevenueConnector({
      apiKey: process.env.STRIPE_READONLY_KEY ?? null,
      days: typeof config?.sources?.revenue_days === 'number' ? config.sources.revenue_days : 30,
      currency: config?.sources?.currency ?? 'gbp',
      fetchImpl,
    }),
    createCrmWebhookConnector({
      projectRoot,
      ledgerFile: config?.sources?.crm_ledger_file ?? null,
      provider: config?.sources?.crm_provider ?? 'webhook',
      apiKey: process.env.CRM_READONLY_API_KEY ?? null,
      days: typeof config?.sources?.crm_days === 'number' ? config.sources.crm_days : 30,
      fetchImpl,
    }),
  ];
}

/**
 * Reads every source.
 *
 * **One source failing does not stop the others.** A project with
 * Search Console connected and PostHog not gets the Search Console figures
 * and a line saying PostHog is not connected, rather than an error and
 * nothing.
 *
 * @param {object[]} connectors
 * @returns {Promise<object[]>} one snapshot per source
 */
export async function readAll(connectors) {
  const snapshots = [];
  for (const connector of connectors ?? []) {
    try {
      const snapshot = await connector.read();
      snapshots.push(snapshot);
    } catch (err) {
      snapshots.push({
        source: connector.name,
        available: false,
        reason: `the source could not be read: ${err?.message ?? 'the read failed'}`,
        read_at: new Date().toISOString(),
      });
    }
  }
  return snapshots;
}
