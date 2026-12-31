/**
 * The chrome of each module HUD.
 *
 * **This is the whole of a module HUD's own identity, and it is data.**
 * The words in a module's header are the words on its GIF
 * (`dist/luros-huds/`), and the path it lives on is a path on
 * luros.app. Plan and engineering are add-ons and have no HUD.
 *
 * **Nothing here reads a file, and that is the point.** The worker serves
 * the HUD page, and a worker has no filesystem: `node:fs` is not there
 * and `import.meta.url` is not a path. So the copy the worker needs lives
 * in a module of its own, and the parts that do read the kit's own files
 * live in `scripts/hud-modules.mjs`, which the worker never imports.
 */

/**
 * Header copy taken from each module GIF. `page` is the path on luros.app.
 *
 * **The plain line says what the module's words mean.** A header written
 * for the GIF is written in the team's shorthand — "creative test
 * terminal", "cohort engine" — and the reader of the HUD has never met it.
 * So each module carries one sentence that says the same thing in words.
 */
export const CHROME = Object.freeze({
  search: { pill: 'SEO / GEO MODULE', subtitle: 'SEARCH + AI ANSWER ENGINE', plain: 'What search engines and AI assistants say about you, and what to do about it.', gate: 'ACT-WITH-REVIEW', phrase: 'show my SEO HUD', page: '/hud/seo-geo' },
  social: { pill: 'SOCIAL CONTENT', subtitle: 'ORGANIC CHANNELS + VIDEO STUDIO', plain: 'The posts you can publish, the videos you can make, and what to publish next.', gate: 'DRAFT-ONLY', phrase: 'show my social HUD', page: '/hud/social' },
  ads: { pill: 'PAID MEDIA', subtitle: 'AD SPEND + CREATIVE TEST TERMINAL', plain: 'What you would advertise, where new ad ideas are tried before they cost anything, and the path from a plan to results.', gate: '0 AUTO-SPEND', phrase: 'show my ads HUD', page: '/hud/ads' },
  conversion: { pill: 'CONVERSION CRO', subtitle: 'VISIT-TO-CUSTOMER EXPERIMENT LAB', plain: 'Where visitors stop on the way to becoming a customer, and what to change to turn more of them.', gate: 'ACT-WITH-REVIEW', phrase: 'show my conversion HUD', page: '/hud/conversion' },
  lifecycle: { pill: 'LIFECYCLE', subtitle: 'RETENTION + REFERRAL COHORT ENGINE', plain: 'Whether the customers you have are still here, week by week, and who brings you the next one.', gate: '0 AUTO-SENDS', phrase: 'show my lifecycle HUD', page: '/hud/lifecycle' },
  distribution: { pill: '3RD PARTY DIST.', subtitle: 'PARTNERS + MCP AGENT SURFACES', plain: 'Which other companies can reach your customers, and whether the AI agents can find you at all.', gate: '0 COLD BLASTS', phrase: 'show my distribution HUD', page: '/hud/distribution' },
});

/** The modules that have a HUD, in the order the switcher shows them. */
export const HUD_MODULE_IDS = Object.freeze(Object.keys(CHROME));

/** The header for one module, or null when that module has no HUD. */
export function hudChrome(id) {
  const chrome = CHROME[id];
  if (!chrome) return null;
  return { id, layout: id, pill: chrome.pill, subtitle: chrome.subtitle, plain: chrome.plain, gate: chrome.gate, phrase: chrome.phrase, page: chrome.page };
}

/**
 * What a person says to open a HUD.
 *
 * **"luros hud" and "luros dashboard" open it, as well as "show my SEO
 * HUD".** A person who has used Luros for a week does not remember which
 * module's phrase is which; they say the product's name and "hud" or
 * "dashboard". The generic phrases open the module the project has (the
 * SEO HUD when it has search); a module's own words open that module.
 *
 * **One list, read by everything that matches a phrase**: the `luros hud`
 * command, the HUD page's own "ask your AI tool" line, and the module
 * skill the store builds from this kit, so the AI tool and the page say
 * the same thing.
 */
export const HUD_GENERIC_PHRASES = Object.freeze(['luros hud', 'luros dashboard', 'show my luros hud', 'open my luros dashboard']);

/** The words that name each module in a request. */
const MODULE_WORDS = Object.freeze({
  search: ['seo', 'geo', 'search', 'aeo', 'ai visibility'],
  social: ['social', 'posts', 'linkedin'],
  ads: ['ads', 'ad', 'paid media', 'paid', 'advertising'],
  conversion: ['conversion', 'conversions', 'cro', 'funnel'],
  lifecycle: ['lifecycle', 'retention', 'newsletter', 'email', 'sms', 'reviews', 'referrals'],
  distribution: ['distribution', 'partners', 'partnerships', 'agent surfaces'],
});

/** Every phrase that opens one module's HUD. */
export function hudPhrases(id) {
  const chrome = CHROME[id];
  if (!chrome) return [];
  const word = id === 'search' ? 'SEO' : id === 'ads' ? 'ads' : id;
  return [chrome.phrase, `luros ${word} hud`, `luros ${word} dashboard`, `show my ${word} dashboard`];
}

/**
 * Which HUD a request asks for.
 *
 * @param {string} text what the person said, or the words after `luros hud`
 * @returns {string|null} a module id, `''` for "the project's own HUD" when
 *   the request names no module, or null when it does not ask for a HUD
 */
export function hudIntent(text) {
  const said = ` ${String(text ?? '').toLowerCase().replace(/[^a-z0-9 /]+/g, ' ').replace(/\s+/g, ' ').trim()} `;
  if (said.trim() === '') return '';
  for (const id of HUD_MODULE_IDS) {
    if (said.includes(` ${id} `) || (MODULE_WORDS[id] ?? []).some((word) => said.includes(` ${word} `))) return id;
  }
  if (/ (?:hud|dashboard|mission control) /.test(said) || / luros /.test(said)) return '';
  return null;
}
