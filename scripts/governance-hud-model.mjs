/**
 * What the governance screens say, as plain functions.
 *
 * **No document in here.** The words on the screen (AUTO, ASK, DENY, the gate
 * chips, the tone of an audit line, the spend status) are decided here and
 * drawn in `app.mjs`, so they can be tested without a display and cannot
 * drift between the window and the dashboard, which imports the same words.
 */

/** The three modes, as the HUD writes them. */
export const MODE_LABEL = Object.freeze({ autonomous: 'AUTO', approval: 'ASK', denied: 'DENY' });

/** And back. */
export const LABEL_MODE = Object.freeze({ AUTO: 'autonomous', ASK: 'approval', DENY: 'denied' });

/** The value of a select that has no override of its own. */
export const INHERIT = 'inherit';

/** The coarse categories the table has a column for, in the order of consequence. */
export const COLUMNS = Object.freeze(['READ', 'DRAFT', 'MODIFY', 'PUBLISH', 'SPEND']);

/**
 * The gate chips on an approval.
 *
 * **Only what is true of this request.** The category is the gate. The
 * autonomy rung is shown when the routine declares one. `0 AUTO-SPEND` is
 * shown when the request is about money, because spending is never
 * autonomous, and it is not shown on a request that is not about money.
 *
 * @param {{category?: string|null}} request
 * @param {string|null} autonomy the routine's own rung, if it has one
 * @returns {Array<{text: string, tone: string}>}
 */
export function gateChips(request, autonomy = null) {
  const chips = [];
  if (autonomy) chips.push({ text: String(autonomy).toUpperCase(), tone: autonomy === 'act-with-review' ? 'violet' : 'amber' });
  if (request?.category) chips.push({ text: String(request.category).toUpperCase().replaceAll('_', '-'), tone: 'amber' });
  if (request?.category === 'SPEND' || request?.category === 'ad_spend') {
    chips.push({ text: '0 AUTO-SPEND', tone: 'pink' });
  }
  return chips;
}

/** Which colour an audit event is drawn in. */
export function auditTone(event) {
  const name = String(event ?? '');
  if (/rejected|revoked|tamper|blocked\.denied/.test(name)) return 'pink';
  if (/paused|blocked|requested|staged|spend_limits|preset|harness/.test(name)) return 'warn';
  return 'ok';
}

/** One audit line as the parts the log draws: timestamp, actor, event and detail. */
export function auditParts(line) {
  const detail = [line.target, line.category, line.detail].filter((part) => part !== null && part !== undefined && part !== '').join(' · ');
  return {
    ts: line.at ?? 'UNAVAILABLE',
    actor: `[${line.actor ?? 'kit'}]`,
    event: line.event ?? 'event',
    detail,
    tone: auditTone(line.event),
  };
}

/**
 * The spend status line.
 *
 * **`UNAVAILABLE`, not zero, when there is no cap.** A cap that is not set is
 * not a cap of nothing, and the screen does not pretend otherwise.
 */
export function spendStatus(spend) {
  if (!spend?.capSet) return { text: 'CAP: UNAVAILABLE', tone: 'amber' };
  const currency = spend.currency ? `${spend.currency} ` : '';
  const parts = [];
  if (typeof spend.max_per_action === 'number') parts.push(`${currency}${spend.max_per_action}/ACT`);
  if (typeof spend.max_monthly === 'number') parts.push(`${currency}${spend.max_monthly}/MO`);
  return { text: `CAP: ${parts.join(' · ')}`, tone: 'emerald' };
}

/**
 * What the select says for one cell.
 *
 * **The cell shows the effective mode.** A cell with no override of its own
 * says `↳ ASK`: it inherits, and ASK is what it comes to after the project,
 * the agent and the routine have all had their say.
 */
export function cellState(row, category) {
  const override = row.overrides?.[category] ?? null;
  const effective = row.effective?.[category] ?? 'denied';
  return {
    value: override ?? INHERIT,
    effective,
    label: MODE_LABEL[effective],
    inheritLabel: `↳ ${MODE_LABEL[effective]}`,
  };
}

/** What the header's status chip and the emergency button say. */
export function headerState(overview) {
  const paused = overview?.projectPaused === true;
  return paused
    ? { chip: 'AGENT: PAUSED', chipClass: 'chip is-paused', button: 'RESUME ALL', buttonClass: 'btn btn-emerald' }
    : { chip: 'AGENT: LIVE', chipClass: 'chip is-live', button: 'EMERGENCY PAUSE ALL', buttonClass: 'btn btn-pink' };
}

/** The meta label on the autonomy panel. */
export function autonomyMeta(overview) {
  const rows = [...(overview?.routines ?? []), ...(overview?.agents ?? [])];
  if (overview?.projectPaused) return { text: `${rows.length} ROWS · ALL PAUSED`, tone: 'amber' };
  const active = rows.filter((row) => !row.paused).length;
  return { text: `${active}/${rows.length} ACTIVE`, tone: active === rows.length ? 'emerald' : 'amber' };
}
