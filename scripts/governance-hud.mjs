/**
 * The governance HUD, as the local dashboard draws it.
 *
 * **The same panels as the desktop window, from the same design.** The
 * stylesheet is `governance-hud.css` (Juice's mission-control HUD, scoped under
 * `.hud`), the words come from `governance-hud-model.mjs`, and the class names
 * are the window's. Both files are byte copies of the window's own
 * (`app/src/renderer/hud.css`, `hud-model.mjs`), because the window cannot
 * import from the kit and the kit cannot assume the app is beside it; a test
 * fails when a copy differs.
 *
 * **Three panels.** STAGED FOR APPROVAL // HUMAN GATE (the queue),
 * AUTONOMY // PER ROUTINE (what each routine, agent and the project may do,
 * with pause, revoke and the spend cap) and AUDIT LOG // GOVERNANCE
 * (`governance/audit.jsonl`, read only).
 *
 * **Interactive or not.** The local dashboard posts to the controls. The
 * desktop app shows the same page in a frame that has no scripts and no form
 * posts, so it draws the panels read only and says where to decide.
 *
 * **Nothing here is a number the project did not supply.** An absent cap is
 * `UNAVAILABLE`, not zero.
 */

import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

import {
  COLUMNS, INHERIT, LABEL_MODE, MODE_LABEL, auditParts, autonomyMeta, cellState, gateChips, headerState, spendStatus,
} from './governance-hud-model.mjs';

/** The stylesheet, with the font served from the dashboard's own route. */
export const HUD_CSS = readFileSync(new URL('./governance-hud.css', import.meta.url), 'utf8')
  .replace("url('fonts/SpaceGrotesk-Variable.woff2')", "url('/fonts/SpaceGrotesk-Variable.woff2')");

/** Where the kit keeps the mark, relative to this file. */
const MARK = new URL('../assets/cat/mark-dark.svg', import.meta.url);

/** The font the dashboard serves at `/fonts/`, or null when this install does not carry it. */
export function hudFontPath() {
  const file = fileURLToPath(new URL('../assets/fonts/SpaceGrotesk-Variable.woff2', import.meta.url));
  return existsSync(file) ? file : null;
}

/**
 * The cat mark, as it is in the kit.
 *
 * **Unmodified.** The bytes of `assets/cat/mark-dark.svg` are put in an image
 * as they are. A project that does not carry the asset gets an empty slot,
 * never a redrawn cat.
 */
export function markDataUri() {
  try {
    return `data:image/svg+xml;base64,${readFileSync(MARK).toString('base64')}`;
  } catch {
    return null;
  }
}

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => ESCAPES[char]);

/** A hidden input. */
const hidden = (name, value) => `<input type="hidden" name="${esc(name)}" value="${esc(value ?? '')}">`;

/** A small form that posts one control. */
function controlForm(fields, inner, { cls = 'row-form' } = {}) {
  return `<form method="post" action="/govern" class="${cls}">${Object.entries(fields).map(([k, v]) => hidden(k, v)).join('')}${inner}</form>`;
}

function header(overview, interactive) {
  const state = headerState(overview);
  const mark = markDataUri();
  const button = interactive
    ? controlForm(
      { type: overview.projectPaused ? 'resume' : 'pause', scope: 'project', reason: overview.projectPaused ? 'Resumed from the dashboard' : 'Emergency pause' },
      `<button type="submit" class="${esc(state.buttonClass)}">${esc(state.button)}</button>`,
    )
    : '';
  return `<header class="hud-header">
    <div class="header-left">
      <div class="cat-mark" aria-hidden="true">${mark ? `<img src="${mark}" alt="">` : ''}</div>
      <span class="wordmark">LUROS</span>
      <div class="header-chips">
        <span class="chip">GOVERNANCE HUD</span>
        <span class="${esc(state.chipClass)}"><span class="chip-dot"></span><span>${esc(state.chip)}</span></span>
        <span class="chip is-dim">TELEMETRY: UNAVAILABLE</span>
      </div>
    </div>
    <div class="header-right">${button}</div>
  </header>`;
}

function approvalsPanel(approvals, overview, interactive) {
  const cards = approvals.length === 0
    ? `<div class="empty-queue"><strong>QUEUE CLEAR</strong><span>No actions staged at the human gate.</span></div>`
    : approvals.map((request) => {
      const routine = overview.routines.find((row) => row.name === request.routine) ?? null;
      const chips = gateChips(request, routine?.autonomy ?? null)
        .map((chip) => `<span class="gate-chip${chip.tone === 'violet' ? ' is-violet' : ''}${chip.tone === 'pink' ? ' is-pink' : ''}">${esc(chip.text)}</span>`)
        .join('');
      const actions = interactive
        ? `<div class="approval-actions">
            <form method="post" action="/approve">${hidden('id', request.id)}<button type="submit" class="btn btn-emerald btn-sm">APPROVE</button></form>
            <form method="post" action="/reject">${hidden('id', request.id)}<button type="submit" class="btn btn-ghost btn-sm">REJECT</button></form>
          </div>`
        : '<div class="approval-meta-line">Decide this in the Approvals tab.</div>';
      return `<article class="approval-card">
        <div class="approval-card-top"><div class="approval-meta-line"><span>${esc(request.agent ?? 'agent')}</span><span>/</span><strong>${esc(request.routine ?? request.action ?? 'request')}</strong></div></div>
        <div class="gate-chips">${chips}</div>
        <div class="approval-target"><span class="approval-target-label">TARGET</span>${esc(request.target ?? request.action ?? 'UNAVAILABLE')}</div>
        ${request.summary ? `<div class="approval-meta-line">${esc(request.summary)}</div>` : ''}
        ${actions}
      </article>`;
    }).join('');
  return `<div class="hud-panel panel-amber" role="region" aria-label="Staged for approval, human gate">
    <div class="panel-header">
      <div class="panel-title-wrap"><span class="panel-pip" aria-hidden="true"></span><h2 class="panel-title">STAGED FOR APPROVAL <span class="sep">//</span> HUMAN GATE</h2></div>
      <span class="panel-meta meta-amber">${approvals.length} PENDING</span>
    </div>
    <div class="approval-list">${cards}</div>
  </div>`;
}

function selectCell(scope, name, category, row, interactive) {
  const cell = cellState(row, category);
  const options = [];
  if (scope !== 'project') {
    options.push(`<option value="${INHERIT}"${cell.value === INHERIT ? ' selected' : ''}>${esc(cell.inheritLabel)}</option>`);
  }
  for (const label of ['AUTO', 'ASK', 'DENY']) {
    options.push(`<option value="${LABEL_MODE[label]}"${cell.value === LABEL_MODE[label] ? ' selected' : ''}>${label}</option>`);
  }
  const select = `<select class="perm-select" name="mode" data-mode="${MODE_LABEL[cell.effective]}" aria-label="${esc(`${name} ${category} permission`)}" title="effective: ${MODE_LABEL[cell.effective]}"${interactive ? ' onchange="this.form.submit()"' : ' disabled'}>${options.join('')}</select>`;
  return interactive
    ? controlForm({ type: 'set', scope, name: scope === 'project' ? '' : name, category }, `${select}<noscript><button type="submit" class="btn btn-ghost btn-sm">SET</button></noscript>`)
    : select;
}

function row(scope, name, level, data, overview, interactive) {
  const paused = scope === 'project' ? overview.projectPaused : data.paused;
  const source = scope === 'project' ? { overrides: overview.project, effective: overview.project } : data;
  const cells = COLUMNS.map((category) => `<td>${selectCell(scope, name, category, source, interactive)}</td>`).join('');
  let controls = '';
  if (scope !== 'project' && interactive) {
    controls = `${controlForm({ type: paused ? 'resume' : 'pause', scope, name }, `<button type="submit" class="${paused ? 'btn btn-amber btn-sm' : 'btn btn-ghost btn-sm'}">${paused ? 'Resume' : 'Pause'}</button>`)}
      ${controlForm({ type: 'revoke', scope, name, category: 'ALL' }, '<button type="submit" class="btn btn-danger-text btn-sm" onclick="return confirm(\'Revoke everything this may do?\')">Revoke</button>')}`;
  }
  return `<tr class="${paused ? 'is-paused-row' : ''}">
    <td><span class="routine-name" title="${esc(name)}">${esc(name)}</span><span class="routine-state ${paused ? 'state-paused' : 'state-live'}">${paused ? 'PAUSED' : 'ACTIVE'}</span></td>
    <td>${level ? `<span class="agent-tag">${esc(level)}</span>` : ''}</td>
    ${cells}
    <td><div class="row-controls">${controls}</div></td>
  </tr>`;
}

function autonomyPanel(overview, interactive) {
  const meta = autonomyMeta(overview);
  const rows = [row('project', 'project', 'ALL', null, overview, interactive)];
  for (const agent of overview.agents) rows.push(row('agent', agent.name, 'AGENT', agent, overview, interactive));
  for (const routine of overview.routines) rows.push(row('routine', routine.name, routine.autonomy ? routine.autonomy.toUpperCase() : 'ROUTINE', routine, overview, interactive));
  const cap = spendStatus(overview.spend);
  const field = (label, id, name, value) => `<div class="spend-field"><label for="${id}">${label}</label><input id="${id}" name="${name}" class="spend-input" type="number" min="0" step="any" placeholder="UNAVAILABLE" value="${typeof value === 'number' ? esc(value) : ''}"${interactive ? '' : ' disabled'}></div>`;
  const currencies = ['GBP', 'USD', 'EUR'].map((code) => `<option value="${code}"${overview.spend.currency === code ? ' selected' : ''}>${code}</option>`).join('');
  const spendForm = interactive
    ? `<form class="spend-form" method="post" action="/govern">${hidden('type', 'spend')}
        ${field('MAX / ACTION', 'cap-action', 'max_per_action', overview.spend.max_per_action)}
        ${field('MAX / MONTH', 'cap-month', 'max_monthly', overview.spend.max_monthly)}
        <div class="spend-field"><label for="cap-currency">CURRENCY</label><select id="cap-currency" name="currency" class="spend-currency">${currencies}</select></div>
        <button type="submit" class="btn btn-pink" style="align-self: flex-end; height: 24px;">SET CAP</button>
      </form>`
    : '<div class="spend-form"><span class="spend-rule-note">Set the cap in the Permissions tab.</span></div>';
  return `<div class="hud-panel panel-autonomy" role="region" aria-label="Autonomy per routine">
    <div class="panel-header">
      <div class="panel-title-wrap"><span class="panel-pip" aria-hidden="true"></span><h2 class="panel-title">AUTONOMY <span class="sep">//</span> PER ROUTINE</h2></div>
      <span class="panel-meta meta-${meta.tone}">${esc(meta.text)}</span>
    </div>
    <div class="table-wrap"><table class="autonomy-table">
      <thead><tr><th style="width:22%">NAME</th><th style="width:8%">LEVEL</th>${COLUMNS.map((c) => `<th style="width:9.5%">${c}</th>`).join('')}<th style="width:22%;text-align:right">CONTROL</th></tr></thead>
      <tbody>${rows.join('')}</tbody>
    </table></div>
    <div class="spend-cap-bar">${spendForm}
      <div class="spend-note-wrap"><span class="spend-status" style="color:var(--${cap.tone})">${esc(cap.text)}</span><span class="spend-rule-note">SPEND is never autonomous without a cap.</span></div>
    </div>
  </div>`;
}

function auditPanel(lines) {
  const body = lines.length === 0
    ? '<div class="audit-line"><span class="audit-detail">Nothing has been recorded yet.</span></div>'
    : lines.map((line) => {
      const parts = auditParts(line);
      const tone = parts.tone === 'warn' ? 'audit-ev-warn' : parts.tone === 'pink' ? 'audit-ev-pink' : 'audit-ev-ok';
      return `<div class="audit-line"><span class="audit-ts">${esc(parts.ts)}</span><span class="audit-sep">·</span><span class="audit-src">${esc(parts.actor)}</span><span class="audit-sep">·</span><span class="${tone}">${esc(parts.event)}</span>${parts.detail ? `<span class="audit-sep">·</span><span class="audit-detail">${esc(parts.detail)}</span>` : ''}</div>`;
    }).join('');
  return `<div class="hud-panel panel-audit" role="region" aria-label="Governance audit log">
    <div class="panel-header">
      <div class="panel-title-wrap"><span class="panel-pip" aria-hidden="true"></span><h2 class="panel-title">AUDIT LOG <span class="sep">//</span> GOVERNANCE</h2></div>
      <span class="panel-meta meta-cyan">governance/audit.jsonl</span>
    </div>
    <div class="audit-stream" role="log" aria-live="polite" aria-readonly="true">${body}</div>
  </div>`;
}

/**
 * The whole governance block for the dashboard.
 *
 * @param {object} input
 * @param {object[]} input.approvals the pending requests, as the dashboard model has them
 * @param {object} input.overview `governanceOverview(project)`
 * @param {object[]} input.audit `auditLines(entries)`
 * @param {boolean} [input.interactive] draw the controls (the local dashboard), or only the state (a frame)
 * @param {string|null} [input.error] a refusal to show above the panels
 * @returns {string} HTML
 */
export function renderGovernanceHud({ approvals, overview, audit, interactive = true, error = null }) {
  return `<div class="hud" id="governance">
  <div class="hud-window">
    <span class="bracket bracket-tl" aria-hidden="true"></span><span class="bracket bracket-tr" aria-hidden="true"></span>
    <span class="bracket bracket-bl" aria-hidden="true"></span><span class="bracket bracket-br" aria-hidden="true"></span>
    ${header(overview, interactive)}
    ${error ? `<p class="hud-note" role="alert" style="color:var(--amber)">${esc(error)}</p>` : ''}
    <div class="hud-body">
      ${approvalsPanel(approvals, overview, interactive)}
      ${autonomyPanel(overview, interactive)}
      ${auditPanel(audit)}
    </div>
  </div>
</div>`;
}

