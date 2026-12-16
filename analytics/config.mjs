/**
 * The analytics configuration, read from the customer's own project.
 *
 * **The kit has no opinion about what a customer spends.** A price table,
 * a subscription, a budget and the addresses of the analytics sources are
 * all facts about the customer's account, not about the kit, so they live
 * in the customer's project and the kit reads them from there.
 *
 * Nothing here is required. A project with no configuration file gets
 * sensible defaults and every figure the kit cannot work out becomes a
 * recorded gap rather than a guess. **That is the whole design of the
 * measurement layer: it is useful with no configuration and honest about
 * what it does not know.**
 */

import { existsSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

/**
 * Where the analytics records live, in the customer's project.
 *
 * The default is a directory a person can open and read, because the
 * records are for the customer as much as for the kit. It sits beside the
 * other documents the kit writes into a project.
 */
export const DEFAULT_ANALYTICS_DIR = 'docs/analytics';

/** The configuration file's name inside the analytics directory. */
export const CONFIG_FILE_NAME = 'config.json';

/**
 * The configuration, with everything filled in and nothing invented.
 *
 * The defaults are the absence of a fact, never a fact: no prices, no
 * subscription amount, no budget, no source addresses.
 */
export function defaultConfig() {
  return {
    currency: 'USD',
    prices: {},
    subscription: null,
    local: null,
    budgets: [],
    sources: {},
    estimates: {},
  };
}

/**
 * Reads the analytics configuration from a project.
 *
 * A missing file is not an error — a project that has never been measured
 * simply has nothing configured. A file that cannot be parsed *is* an
 * error, because a broken configuration read as an empty one would be
 * silent: the kit would report every cost as unknown and say nothing
 * about why.
 *
 * @param {string} projectRoot the customer's project
 * @param {object} [options]
 * @param {string} [options.dir] the analytics directory, relative to the project
 * @returns {{dir: string, config: object, errors: string[]}}
 */
export function readAnalyticsConfig(projectRoot, { dir = DEFAULT_ANALYTICS_DIR } = {}) {
  const absoluteDir = resolve(projectRoot, dir);
  const file = join(absoluteDir, CONFIG_FILE_NAME);
  const errors = [];
  if (!existsSync(file)) {
    return { dir: absoluteDir, config: defaultConfig(), errors };
  }
  let text;
  try {
    text = readFileSync(file, 'utf8');
  } catch (err) {
    errors.push(`the analytics configuration could not be read: ${err.message}`);
    return { dir: absoluteDir, config: defaultConfig(), errors };
  }
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (err) {
    errors.push(`the analytics configuration is not valid JSON: ${err.message}`);
    return { dir: absoluteDir, config: defaultConfig(), errors };
  }
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    errors.push('the analytics configuration is not a JSON object');
    return { dir: absoluteDir, config: defaultConfig(), errors };
  }
  return { dir: absoluteDir, config: normaliseConfig(parsed), errors };
}

/**
 * A configuration, with every key present and every shape checked.
 *
 * A key of the wrong shape is dropped rather than passed on, so a
 * mistyped budget cannot become a budget of `NaN` that fires every month.
 */
export function normaliseConfig(raw) {
  const config = defaultConfig();
  if (typeof raw.currency === 'string' && raw.currency.trim() !== '') {
    config.currency = raw.currency.trim();
  }
  if (raw.prices !== null && typeof raw.prices === 'object' && !Array.isArray(raw.prices)) {
    config.prices = raw.prices;
  }
  if (raw.subscription !== null && typeof raw.subscription === 'object' && !Array.isArray(raw.subscription)) {
    config.subscription = raw.subscription;
  }
  if (raw.local !== null && typeof raw.local === 'object' && !Array.isArray(raw.local)) {
    config.local = raw.local;
  }
  if (Array.isArray(raw.budgets)) {
    config.budgets = raw.budgets
      .filter((budget) => budget !== null && typeof budget === 'object' && !Array.isArray(budget))
      .filter((budget) => typeof budget.meter === 'string' && typeof budget.limit === 'number' && Number.isFinite(budget.limit));
  }
  if (raw.sources !== null && typeof raw.sources === 'object' && !Array.isArray(raw.sources)) {
    config.sources = raw.sources;
  }
  if (raw.estimates !== null && typeof raw.estimates === 'object' && !Array.isArray(raw.estimates)) {
    config.estimates = raw.estimates;
  }
  return config;
}
