/**
 * The ledger's own log.
 *
 * **What the measurement layer did, one line each.** A run was recorded, a
 * window was ingested, an outcome was linked to an asset, a source could not
 * be read. Somebody asking "why does the report say nothing about search?"
 * should be able to find the line that says the Search Console export was not
 * there, with the run it was looking for and the window it was asked about.
 *
 * **An event names a run and a window and never a secret.** The fields are
 * identifiers, counts and reasons. A credential, a query string from a
 * customer's search data and the text of a page never go in.
 *
 * **Logging never stops a run.** A log that cannot be written is a log that
 * is short a line, and the run that was being measured carries on.
 */

import { appendLine, ledgerPaths } from './ledger.mjs';

/** The shape of an event. */
export const EVENT_SCHEMA = 'luros.analytics.event/1';

/** The events the layer emits. */
export const EVENTS = Object.freeze({
  RUN_RECORDED: 'analytics.run_recorded',
  ASSET_REGISTERED: 'analytics.asset_registered',
  PERFORMANCE_INGESTED: 'analytics.performance_ingested',
  ATTRIBUTION_LINKED: 'analytics.attribution_linked',
  SOURCE_GAP: 'analytics.source_gap',
  DASHBOARD_SYNCED: 'analytics.dashboard_synced',
});

/**
 * Writes one event.
 *
 * @param {string} dir the analytics directory
 * @param {string} event one of {@link EVENTS}
 * @param {object} [fields] what the event is about
 * @returns {object|null} the event written, or null when it could not be
 */
export function emitEvent(dir, event, fields = {}) {
  const line = {
    schema: EVENT_SCHEMA,
    event,
    at: new Date().toISOString(),
    ...fields,
  };
  try {
    appendLine(ledgerPaths(dir).events, line);
    return line;
  } catch {
    return null;
  }
}
