/**
 * The ads connector.
 *
 * **The ads module already keeps a record of every ad.** `ads-record.mjs`
 * writes one CSV per campaign under `campaigns/<name>/results/ads.csv`, with
 * the spend and the outcome of each ad. This reads that file; it asks no ad
 * platform for anything and holds no credential.
 *
 * **A campaign is the one place an outcome belongs to a single asset.** A
 * search clicks total belongs to the whole site and a conversion count to the
 * whole funnel, but an ad row names its campaign, so the figures here can be
 * joined to a campaign asset by its identifier and to nothing else.
 *
 * **An outcome nobody collected is a gap.** A row with no lead outcome is an
 * ad whose outcome was not collected, not an ad that brought no leads, so a
 * campaign's lead total is only a number when every one of its rows has one.
 */

import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

import { derived, gap } from '../measure.mjs';

/** The name of the source, as the attribution model spells it. */
export const SOURCE = 'ads';

/**
 * Parses CSV text, honouring quoted cells, doubled quotes and embedded
 * newlines, which is the dialect `ads-record.mjs` writes.
 *
 * @param {string} text
 * @returns {string[][]} the rows
 */
export function parseCsv(text) {
  const rows = [];
  let row = [];
  let cell = '';
  let quoted = false;
  for (let index = 0; index < text.length; index += 1) {
    const character = text[index];
    if (quoted) {
      if (character === '"' && text[index + 1] === '"') { cell += '"'; index += 1; }
      else if (character === '"') quoted = false;
      else cell += character;
    } else if (character === '"') quoted = true;
    else if (character === ',') { row.push(cell); cell = ''; }
    else if (character === '\n' || character === '\r') {
      if (character === '\r' && text[index + 1] === '\n') index += 1;
      row.push(cell); cell = '';
      if (row.some((value) => value !== '')) rows.push(row);
      row = [];
    } else cell += character;
  }
  row.push(cell);
  if (row.some((value) => value !== '')) rows.push(row);
  return rows;
}

/** A number from a cell, or null. A blank cell is not a zero. */
function numberOf(value) {
  if (typeof value !== 'string' || value.trim() === '') return null;
  const number = Number(value.trim());
  return Number.isFinite(number) ? number : null;
}

/**
 * The connector.
 *
 * @param {object} options
 * @param {string} options.projectRoot
 * @returns {object} the connector
 */
export function createAdsConnector({ projectRoot } = {}) {
  const files = () => csvFiles(projectRoot);
  return {
    name: SOURCE,
    available: () => files().length > 0,
    read: async () => readAds(files()),
  };
}

/** The ads records in a project. */
function csvFiles(projectRoot) {
  if (typeof projectRoot !== 'string') return [];
  const campaigns = join(projectRoot, 'campaigns');
  if (!existsSync(campaigns)) return [];
  const found = [];
  let entries;
  try {
    entries = readdirSync(campaigns, { withFileTypes: true });
  } catch {
    return [];
  }
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const file = join(campaigns, entry.name, 'results', 'ads.csv');
    if (existsSync(file)) found.push(file);
  }
  return found.sort();
}

/**
 * Reads the records.
 *
 * @param {string[]} files
 * @returns {object} the snapshot
 */
export function readAds(files) {
  const readAt = new Date().toISOString();
  if (files.length === 0) {
    return {
      source: SOURCE,
      available: false,
      reason: 'no ads record was found under campaigns/*/results/ads.csv',
      campaigns: {},
      read_at: readAt,
    };
  }
  const byCampaign = new Map();
  const unreadable = [];
  for (const file of files) {
    let rows;
    try {
      rows = parseCsv(readFileSync(file, 'utf8'));
    } catch {
      unreadable.push(file);
      continue;
    }
    const [header, ...body] = rows;
    if (!Array.isArray(header)) { unreadable.push(file); continue; }
    const at = (name) => header.indexOf(name);
    const columns = { campaign: at('campaign_id'), spend: at('spend'), outcome: at('lead_outcome'), collected: at('collected') };
    if (columns.campaign < 0) { unreadable.push(file); continue; }
    for (const row of body) {
      const campaign = (row[columns.campaign] ?? '').trim();
      if (campaign === '') continue;
      if (!byCampaign.has(campaign)) byCampaign.set(campaign, { ads: 0, spend: [], leads: [], collected: [] });
      const entry = byCampaign.get(campaign);
      entry.ads += 1;
      entry.spend.push(numberOf(row[columns.spend] ?? ''));
      entry.leads.push(numberOf(row[columns.outcome] ?? ''));
      if (columns.collected >= 0 && (row[columns.collected] ?? '').trim() !== '') entry.collected.push(row[columns.collected].trim());
    }
  }
  const campaigns = {};
  for (const [id, entry] of byCampaign) {
    const total = (values, what) => (values.some((value) => value === null)
      ? gap(SOURCE, `at least one ad in this campaign has no ${what} in the record, so the campaign total is not known`)
      : derived(values.reduce((sum, value) => sum + value, 0), SOURCE, `the ${what} of the campaign's ${entry.ads} ads added up`));
    campaigns[id] = {
      ads: entry.ads,
      spend: total(entry.spend, 'spend'),
      leads: total(entry.leads, 'lead outcome'),
      collected: entry.collected.sort().at(-1) ?? null,
    };
  }
  if (Object.keys(campaigns).length === 0) {
    return {
      source: SOURCE,
      available: false,
      reason: unreadable.length > 0 ? 'the ads records could not be read' : 'the ads records hold no campaign rows',
      campaigns: {},
      read_at: readAt,
    };
  }
  return { source: SOURCE, available: true, reason: null, campaigns, read_at: readAt };
}
