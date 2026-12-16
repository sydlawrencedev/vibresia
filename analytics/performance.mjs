/**
 * Performance ingestion: what happened to an asset after it was made.
 *
 * **Each asset is due to be measured on a schedule that depends on its
 * channel.** A search change is judged at 28, 60 and 90 days, an ad at 7, 14
 * and 30. When a window has closed, this reads the sources that can speak
 * for the channel and links what they say to the asset.
 *
 * **Everything it records is a correlation.** A metric that moved in the
 * window after an asset was made is a coincidence in time, and the link says
 * so: it names the basis, and it carries the caveats that apply to this kind
 * of source. There is no path through this file that produces a causal link,
 * because a causal claim needs an experiment with a counterfactual and
 * nothing here ran one.
 *
 * **A source that cannot answer is a gap, not a zero.** An export that is not
 * there, a warehouse with no credential and a figure nobody collected all
 * produce an `analytics.source_gap` event with the asset, the window and the
 * reason, and no link. The window stays open and is tried again, so a source
 * connected next week still gets to speak for last month's asset.
 *
 * **Nothing is read until something is due.** An asset whose first window has
 * not closed costs a read of one file, not a request to a source.
 */

import { CHANNELS, MEASUREMENT_WINDOWS, createLink, linkIdFor, readAssets } from './attribution.mjs';
import { EVENTS, emitEvent } from './events.mjs';
import { appendLine, ledgerPaths, readLines } from './ledger.mjs';
import { isGap } from './measure.mjs';
import { readAll } from './sources/index.mjs';

const DAY_MS = 86400000;

/** The caveats every ingested link carries. */
const COMMON_CAVEATS = [
  'the window starts when the routine produced the asset, which may be before it went live',
  'other changes, seasonality and outside events moved in the same window and are not controlled for',
];

/** The caveat that belongs to each source. */
const SOURCE_CAVEATS = {
  gsc: 'Search Console reports the whole site, not this asset, so the figure moves with every page',
  posthog: 'the conversion count is for the whole funnel, not this asset',
  'ai-visibility': 'the visibility score is for the whole prompt set, not this asset',
  ads: 'the campaign total is for every ad in the campaign, and an ad platform\'s own attribution is not checked here',
};

/**
 * The metrics a snapshot can give an asset.
 *
 * @param {string} source
 * @param {object} snapshot
 * @param {object} asset
 * @param {{days: number, from: string, to: string}} window
 * @returns {{metrics: object[], reason: string|null}} measured metrics, or why there are none
 */
export function metricsFor(source, snapshot, asset, window) {
  if (source === 'gsc') {
    const current = snapshot.current;
    if (current === null || typeof current !== 'object') {
      return { metrics: [], reason: 'the Search Console snapshot holds no current window' };
    }
    // **The export has to have been taken after the asset was made.** A
    // window that ended before the asset did says nothing about it.
    const to = Date.parse(current.to ?? '');
    if (!Number.isFinite(to) || to < Date.parse(asset.registered_at)) {
      return { metrics: [], reason: 'the Search Console export does not cover any time after the asset was made' };
    }
    const from = current.from ?? asset.registered_at;
    return {
      metrics: ['clicks', 'impressions']
        .filter((name) => !isGap(current[name] ?? { source: 'unavailable' }))
        .map((name) => ({ metric: name, value: current[name], from, to: current.to })),
      reason: null,
    };
  }
  if (source === 'posthog') {
    if (snapshot.conversions === undefined || isGap(snapshot.conversions)) {
      return { metrics: [], reason: snapshot.conversions?.detail ?? 'PostHog gave no conversion count' };
    }
    const end = Date.parse(snapshot.read_at ?? '');
    const days = Number.isFinite(snapshot.days) ? snapshot.days : window.days;
    const to = Number.isFinite(end) ? new Date(end).toISOString() : window.to;
    return {
      metrics: [{ metric: 'conversions', value: snapshot.conversions, from: new Date(Date.parse(to) - days * DAY_MS).toISOString(), to }],
      reason: null,
    };
  }
  if (source === 'ai-visibility') {
    const points = (snapshot.series ?? [])
      .filter((point) => point.measured === true && typeof point.date === 'string' && Date.parse(point.date) >= Date.parse(asset.registered_at.slice(0, 10)))
      .sort((a, b) => String(a.date).localeCompare(String(b.date)));
    const latest = points.at(-1);
    if (latest === undefined) return { metrics: [], reason: 'no measured AI visibility run has been made since the asset was made' };
    const overall = latest.scores?.Overall;
    if (overall === undefined) return { metrics: [], reason: 'the latest AI visibility run has no overall score' };
    const metrics = ['mentioned', 'cited']
      .filter((name) => !isGap(overall[name]))
      .map((name) => ({ metric: `ai visibility ${name}`, value: overall[name], from: asset.registered_at, to: `${latest.date}T23:59:59.999Z` }));
    return { metrics, reason: metrics.length === 0 ? 'the latest AI visibility run did not measure either score' : null };
  }
  if (source === 'ads') {
    // **Only a campaign asset can be matched to a campaign.**
    if (asset.kind !== 'campaign') return { metrics: [], reason: 'only a campaign asset can be matched to an ads record' };
    const campaign = snapshot.campaigns?.[asset.ref];
    if (campaign === undefined) return { metrics: [], reason: `the ads record has no campaign called ${asset.ref}` };
    const to = campaign.collected === null ? snapshot.read_at : `${campaign.collected}T23:59:59.999Z`;
    return {
      metrics: [['spend', campaign.spend], ['leads', campaign.leads]]
        .filter(([, value]) => !isGap(value))
        .map(([metric, value]) => ({ metric: `campaign ${metric}`, value, from: asset.registered_at, to })),
      reason: Object.values({ spend: campaign.spend, leads: campaign.leads }).every(isGap)
        ? 'the ads record holds neither spend nor lead outcome for this campaign' : null,
    };
  }
  return { metrics: [], reason: `the ${source} source has no reader for an asset` };
}

/** Whether a gap event for this key is already in the log. */
function gapLogged(dir, key) {
  return readLines(ledgerPaths(dir).events).values.some((entry) => entry.event === EVENTS.SOURCE_GAP && entry.key === key);
}

/**
 * Ingests the windows that have closed.
 *
 * @param {object} input
 * @param {string} input.dir the analytics directory
 * @param {object[]} input.connectors the source connectors
 * @param {Date} [input.now]
 * @returns {Promise<{due: number, linked: number, gaps: number, read: string[], links: object[]}>}
 */
export async function ingestPerformance({ dir, connectors, now = new Date() } = {}) {
  const assets = readAssets(dir);
  const existing = new Set(readLines(ledgerPaths(dir).links).values.map((link) => link.id));
  const tasks = [];
  for (const asset of assets) {
    const definition = MEASUREMENT_WINDOWS[asset.channel];
    if (definition === undefined || !CHANNELS.includes(asset.channel)) continue;
    for (const window of asset.windows) {
      if (Date.parse(window.to) > now.getTime()) continue;
      for (const source of definition.sources) tasks.push({ asset, window, source });
    }
  }
  const result = { due: tasks.length, linked: 0, gaps: 0, read: [], links: [] };
  if (tasks.length === 0) return result;

  // **Only the sources somebody is waiting on are read.**
  const wanted = new Set(tasks.map((task) => task.source));
  const snapshots = new Map();
  const needed = (connectors ?? []).filter((connector) => wanted.has(connector.name));
  for (const snapshot of await readAll(needed)) snapshots.set(snapshot.source, snapshot);
  result.read = [...snapshots.keys()];

  for (const { asset, window, source } of tasks) {
    const gapKey = `${asset.asset_id}|${window.days}|${source}`;
    const snapshot = snapshots.get(source);
    const gapFor = (reason) => {
      result.gaps += 1;
      if (gapLogged(dir, gapKey)) return;
      emitEvent(dir, EVENTS.SOURCE_GAP, {
        key: gapKey, source, reason, asset_id: asset.asset_id, run_id: asset.run_id, window_days: window.days,
        window: { from: window.from, to: window.to },
      });
    };
    if (snapshot === undefined || snapshot.available !== true) {
      gapFor(snapshot?.reason ?? `the ${source} source is not connected`);
      continue;
    }
    const { metrics, reason } = metricsFor(source, snapshot, asset, window);
    if (metrics.length === 0) {
      gapFor(reason ?? `the ${source} source gave nothing for this asset`);
      continue;
    }
    let linkedHere = 0;
    for (const metric of metrics) {
      const id = linkIdFor({ assetId: asset.asset_id, source, metric: metric.metric, days: window.days });
      if (existing.has(id)) continue;
      let link;
      try {
        link = createLink({
          id,
          activity: {
            kind: 'asset',
            label: asset.label ?? `${asset.kind} ${asset.ref}`,
            at: asset.registered_at,
            run_id: asset.run_id,
            asset_id: asset.asset_id,
          },
          outcome: {
            source,
            metric: metric.metric,
            value: metric.value,
            window: { from: metric.from, to: metric.to, days: window.days },
          },
          claim: 'correlation',
          basis: `a temporal coincidence: ${metric.metric} was measured over the ${window.days}-day window after the asset was made`,
          caveats: [
            ...COMMON_CAVEATS,
            SOURCE_CAVEATS[source],
            // **A window that starts before the asset includes a time the
            // asset did not exist.** The source's own window is used as
            // it is, and the link says so.
            Date.parse(metric.from) < Date.parse(asset.registered_at)
              ? 'the measured window began before the asset was made, so it includes time when the asset did not exist'
              : null,
          ].filter(Boolean),
        });
      } catch (err) {
        gapFor(err.message);
        continue;
      }
      appendLine(ledgerPaths(dir).links, link);
      existing.add(id);
      result.links.push(link);
      result.linked += 1;
      linkedHere += 1;
      emitEvent(dir, EVENTS.ATTRIBUTION_LINKED, {
        run_id: asset.run_id, asset_id: asset.asset_id, link_id: id, source, metric: metric.metric,
        claim: 'correlation', window_days: window.days, window: { from: metric.from, to: metric.to },
      });
    }
    if (linkedHere > 0) {
      emitEvent(dir, EVENTS.PERFORMANCE_INGESTED, {
        run_id: asset.run_id, asset_id: asset.asset_id, source, channel: asset.channel,
        window_days: window.days, window: { from: window.from, to: window.to }, metrics: linkedHere,
      });
    }
  }
  return result;
}

/**
 * How many windows have closed and have no outcome linked yet.
 *
 * **A cheap check, so a runner can ask before it starts a read.** It looks
 * at the asset registry and the link ledger, both local files, and reaches no
 * source.
 *
 * @param {string} dir the analytics directory
 * @param {Date} [now]
 * @returns {number}
 */
export function windowsDue(dir, now = new Date()) {
  const assets = readAssets(dir);
  if (assets.length === 0) return 0;
  const linked = new Set(readLines(ledgerPaths(dir).links).values.map((link) => `${link.activity?.asset_id}|${link.outcome?.window?.days}`));
  let due = 0;
  for (const asset of assets) {
    if (MEASUREMENT_WINDOWS[asset.channel] === undefined) continue;
    for (const window of asset.windows) {
      if (Date.parse(window.to) <= now.getTime() && !linked.has(`${asset.asset_id}|${window.days}`)) due += 1;
    }
  }
  return due;
}
