/**
 * The live SEO HUD page (#431, Phase 2 of docs/plans/live-hud.md).
 *
 * **One page, served from two places.** luros.app serves it at
 * `/hud/seo-geo`, and the local bridge serves the same bytes at
 * `http://127.0.0.1:<port>/hud` for Safari, which will not let a website
 * call the customer's computer. So there is one HUD, not two.
 *
 * **The mission-control HUD from the module GIFs, live.** The chrome is the
 * GIF HUD's own (`dist/luros-huds/hud-16x9.html`, `docs/hud-style.md`), at
 * its own pixel sizes: a window at least as large as the 1152x648 design
 * shows the same HUD, zoomed. The panels are laid out in a grid that fills
 * the window, so a window that is not 16:9 has no empty bands, and a window
 * narrower than the design gets fewer columns instead of smaller type. The
 * motion stays; the numbers are the customer's. Nothing on the page is a
 * demo value.
 *
 * **Every state is a sentence, and only Connected shows numbers.** The page
 * never draws a demo value. A number on this page came from the customer's
 * own computer a moment ago, or it is not there.
 *
 * **Nothing is kept.** The code and port arrive in the `#fragment`, which no
 * server sees, and the page wipes it at once. The session token lives in a
 * variable. No cookie, no storage, and Disconnect clears the numbers.
 */

import { HUD_CLIENT_JS, HUD_PAGE_CSS } from './hud-page-assets.generated.mjs';

/** The paths the page is served at. */
export const HUD_PAGE_PATHS = Object.freeze({
  page: '/hud/seo-geo',
  local: '/hud',
  script: '/hud/hud.js',
  style: '/hud/hud.css',
});

/** How often a connected page asks for fresh numbers. */
export const HUD_POLL_MS = 30000;

/**
 * The policy for the page.
 *
 * On luros.app the page may connect to this computer and nowhere else. On
 * the bridge it may connect to the bridge itself and nowhere else.
 *
 * @param {{local?: boolean}} [options]
 */
export function hudCsp({ local = false } = {}) {
  return [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    local ? "connect-src 'self'" : 'connect-src http://127.0.0.1:* http://localhost:*',
    "img-src 'self' data:",
    "frame-ancestors 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join('; ');
}

/** Headers every HUD response carries. */
export const HUD_PRIVATE_HEADERS = Object.freeze({
  'cache-control': 'no-store',
  'referrer-policy': 'no-referrer',
  'x-content-type-options': 'nosniff',
  'x-robots-tag': 'noindex, nofollow',
});

/** The stylesheet the page loads. */
export function hudPageCss() {
  return HUD_PAGE_CSS;
}

/** A panel's header strip, as the GIF HUD draws it. */
function panelHeader(titleId, title, metaId, metaClass = '') {
  return `<div class="panel-hdr">
      <div class="panel-title"><span class="pip"></span><span id="${titleId}">${title}</span></div>
      <div class="panel-meta ${metaClass}" id="${metaId}"></div>
    </div>`;
}

/** The cat, as the GIF HUD's header draws it, with lids for the blink. */
const CAT_BADGE = `<svg width="22" height="22" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <path fill="#f4ecf2" fill-rule="evenodd" d="M 35 35 L 20 15 L 25 45 C 25 70 35 85 50 85 C 65 85 75 70 75 45 L 80 15 L 65 35 Q 50 30 35 35 Z" />
          <path fill="#140f17" fill-rule="evenodd" d="M 43 55 Q 35 52 27 55 Q 35 62 43 55 Z M 73 55 Q 65 52 57 55 Q 65 62 73 55 Z" />
          <path fill="#ff5faf" d="M 54 65 L 46 65 L 50 71 Z" />
          <rect id="lid-l" fill="#f4ecf2" x="26" y="51" width="18" height="10" transform="scale(1,0)" />
          <rect id="lid-r" fill="#f4ecf2" x="56" y="51" width="18" height="10" transform="scale(1,0)" />
        </svg>`;

/** The page. It holds no data: the script fills it from the customer's computer. */
export function hudPageHtml() {
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<title>Luros SEO HUD</title>
<link rel="stylesheet" href="${HUD_PAGE_PATHS.style}">
</head>
<body>
<div class="hud is-offline" id="hud">
  <div class="hud-bg-grid"></div>
  <div class="corner tl"></div>
  <div class="corner tr"></div>
  <div class="corner bl"></div>
  <div class="corner br"></div>

  <header class="topbar">
    <div class="brand-lockup">
      <div class="cat-badge">${CAT_BADGE}</div>
      <span class="wordmark">LUROS</span>
      <span class="module-pill">SEO / GEO MODULE</span>
      <span class="tagline" id="project-name">SEARCH + AI ANSWER ENGINE</span>
    </div>
    <div class="topbar-center">
      <div class="cadence-box" id="chip-cron">
        <span class="cadence-label">CRON</span>
        <span class="cadence-val" id="mod-cron">—</span>
        <div class="cadence-bars" id="cadence-bars"></div>
      </div>
      <div class="cadence-box" id="chip-gate">
        <span class="cadence-label">GATE</span>
        <span class="cadence-val amber">ACT-WITH-REVIEW</span>
      </div>
    </div>
    <div class="topbar-right">
      <div class="stat-chip" id="chip-status"><span class="live-dot" id="live-dot"></span><span id="link-text">NOT CONNECTED</span></div>
      <div class="stat-chip" id="chip-clock"><span class="phase-readout" id="clock">--:--:--</span></div>
    </div>
  </header>

  <main class="hud-main">
    <section class="panel" id="panel-conn" aria-live="polite">
      ${panelHeader('conn-title', 'CONNECTION', 'conn-meta', 'pink')}
      <div class="conn-body">
        <p class="conn-text" id="conn-text">Loading…</p>
        <div class="conn-say" id="conn-say" hidden><q id="conn-phrase">show my SEO HUD</q><button type="button" class="hud-btn" id="copy">COPY</button></div>
        <p class="conn-text" id="conn-after" hidden></p>
        <ol class="conn-steps" id="conn-steps" hidden></ol>
        <div class="conn-actions" id="conn-actions"></div>
        <p class="conn-foot">READ ONLY // YOUR NUMBERS GO STRAIGHT FROM YOUR COMPUTER TO THIS TAB. NOTHING IS UPLOADED.</p>
      </div>
    </section>

    <div class="hud-col hud-col-left">
      <section class="panel data-panel" id="panel-agents" aria-label="Agent fleet">
        ${panelHeader('agents-title', 'AGENT FLEET // LIVE', 'agents-load', 'pink')}
        <div class="agents-list" id="agents-list"></div>
      </section>

      <section class="panel data-panel" id="panel-routines" aria-label="Scheduled routines">
        ${panelHeader('routines-title', 'SCHEDULED ROUTINES', 'routines-meta', 'emerald')}
        <div class="routines-list" id="routines-list"></div>
      </section>
    </div>

    <div class="hud-col hud-col-centre">
      <section class="panel data-panel" id="panel-topology" aria-label="Execution topology">
        ${panelHeader('topo-title', 'SEO / GEO EXECUTION TOPOLOGY', 'topo-ops', 'pink')}
        <canvas id="topo-canvas" width="504" height="342"></canvas>
        <button type="button" class="loop-btn" id="loop-btn" title="What the agents learned from their own runs, recorded in work/lessons.jsonl. Click to read the lessons.">◀ SELF-IMPROVEMENT LOOP (work/lessons.jsonl) ◀</button>
      </section>

      <section class="panel data-panel" id="panel-terminal" aria-label="Agent execution stream">
        <div class="panel-hdr">
          <div class="panel-title"><span class="pip"></span>LIVE AGENT EXECUTION STREAM</div>
          <div class="panel-meta">LOCAL REPO · RUN LOG <span id="term-cur" class="pink-text">█</span></div>
        </div>
        <div class="term-viewport" id="term-viewport">
          <div class="term-fade-top"></div>
          <div class="term-track" id="term-track"></div>
          <div class="term-fade-bot"></div>
        </div>
      </section>
    </div>

    <div class="hud-col hud-col-right">
      <section class="panel data-panel" id="panel-geo" aria-label="AI visibility">
        ${panelHeader('pulse-title', 'AI VISIBILITY // GEO', 'pulse-meta', 'emerald')}
        <div class="geo-body" id="geo-body"></div>
      </section>

      <section class="panel data-panel" id="panel-chart" aria-label="Search and citations">
        ${panelHeader('chart-title', 'SEARCH + CITATION', 'chart-delta', 'pink')}
        <canvas id="chart-canvas" width="294" height="123"></canvas>
      </section>

      <section class="panel data-panel" id="panel-gate" aria-label="Health and human gate">
        ${panelHeader('gate-title', 'HEALTH &amp; HUMAN GATE', 'gate-meta', 'amber')}
        <div class="gauge-box">
          <canvas id="gauges-canvas" width="294" height="72"></canvas>
          <div class="gauge-tip" id="gauge-tip-0"></div>
          <div class="gauge-tip" id="gauge-tip-1"></div>
          <div class="gauge-tip" id="gauge-tip-2"></div>
        </div>
        <div class="repo-counts" id="repo-counts" hidden>
          <div class="repo-stat" id="repo-issues-stat"><span class="repo-label">ISSUES</span><span class="repo-num" id="repo-issues">—</span></div>
          <div class="repo-stat" id="repo-pulls-stat"><span class="repo-label">PULL REQUESTS</span><span class="repo-num" id="repo-pulls">—</span></div>
        </div>
        <div class="pr-queue">
          <div class="pr-hdr">
            <span class="pr-title">STAGED FOR APPROVAL</span>
            <span class="pr-safe" id="gate-safe"></span>
          </div>
          <div class="pr-items" id="pr-items"></div>
        </div>
      </section>
    </div>
  </main>

  <footer class="footer">
    <div class="footer-left">
      <span>RUNS IN YOUR REPO</span>
      <span class="footer-sep">//</span>
      <span>HUMANS APPROVE EVERY SHIP</span>
    </div>
    <div class="footer-ticker" id="footer-ticker">READ ONLY · NOTHING UPLOADED</div>
    <div class="footer-controls">
      <select id="project" class="hud-select" aria-label="Project" hidden></select>
      <button type="button" id="refresh" class="hud-btn" hidden>REFRESH</button>
      <button type="button" id="forget" class="hud-btn is-danger" hidden>STOP SHOWING THIS PROJECT</button>
      <button type="button" id="disconnect" class="hud-btn" hidden>DISCONNECT</button>
    </div>
  </footer>
</div>
<div class="allow-arrow" id="allow-arrow" hidden aria-hidden="true">↑ Click Allow</div>
<div class="drawer" id="report-drawer" hidden role="dialog" aria-modal="true" aria-labelledby="report-title">
  <div class="drawer-head">
    <div class="drawer-heading">
      <div class="drawer-title" id="report-title">REPORT</div>
      <div class="drawer-meta" id="report-meta"></div>
    </div>
    <button type="button" class="hud-btn" id="report-close">CLOSE</button>
  </div>
  <div class="drawer-body" id="report-body"></div>
</div>
<script src="${HUD_PAGE_PATHS.script}"></script>
</body>
</html>
`;
}

/**
 * The page's script, as the browser gets it: `scripts/hud-client.js`, as
 * text. A string cannot be rewritten by the worker's bundler.
 */
export const HUD_SCRIPT = HUD_CLIENT_JS;
/**
 * The response for a HUD path, or null when the path is not one.
 *
 * Framework free, so the worker and the bridge serve the same bytes.
 *
 * @param {string} path the request path, trailing slash removed
 * @param {{local?: boolean}} [options] true when the bridge serves it
 * @returns {{status: number, headers: Record<string, string>, body: string}|null}
 */
export function hudAsset(path, { local = false } = {}) {
  const page = local ? HUD_PAGE_PATHS.local : HUD_PAGE_PATHS.page;
  if (path === page) {
    return {
      status: 200,
      headers: { 'content-type': 'text/html; charset=utf-8', 'content-security-policy': hudCsp({ local }), ...HUD_PRIVATE_HEADERS },
      body: hudPageHtml(),
    };
  }
  if (path === HUD_PAGE_PATHS.script) {
    return { status: 200, headers: { 'content-type': 'text/javascript; charset=utf-8', ...HUD_PRIVATE_HEADERS }, body: HUD_SCRIPT };
  }
  if (path === HUD_PAGE_PATHS.style) {
    return { status: 200, headers: { 'content-type': 'text/css; charset=utf-8', ...HUD_PRIVATE_HEADERS }, body: hudPageCss() };
  }
  return null;
}
