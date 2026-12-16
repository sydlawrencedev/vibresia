/**
 * The local HUD bridge: luros.app reads a customer's own numbers from their
 * own computer (#431, docs/plans/live-hud.md).
 *
 * **Read only, local only, and only what the customer asked for.**
 *
 * - It listens on 127.0.0.1 and nowhere else, on port 49321 when it can
 *   have it.
 * - One bridge serves every project the customer has asked for on this
 *   computer. A project is added only when the customer asks for the HUD
 *   from inside it, and the list lives in `~/.luros/hud/projects.json`.
 * - The browser gets in with a one-time code (single use, five minutes),
 *   which it trades for a session token. The page keeps the token in the
 *   browser's local storage and the bridge keeps its sessions in
 *   `~/.luros/hud/sessions.json` (readable only by the customer's user), so
 *   a browser that has paired once reconnects on a bare visit. Disconnect
 *   revokes it, and a session unused for 90 days is forgotten.
 * - Every request is checked: `Host` must name this machine (DNS
 *   rebinding), `Origin` must be exactly the HUD's site, and everything but
 *   the pairing call needs the token.
 * - There is no route that takes a path or writes to a project, and the
 *   page sees opaque project ids, never folders. Two routes read a file: a
 *   run's report, named by the run's id in the ledger, and the agents'
 *   lessons, which are always each agent's own `work/lessons.jsonl`. The
 *   model finds the files itself.
 * - The tools other than the kit's own scheduler that run a project's
 *   routines are read with the model: what `.luros/runners.json`
 *   declares, and the project's T3 Code scheduled tasks from T3's own
 *   store, read-only and only their schedule (see
 *   `scripts/hud-runners.mjs`, `scripts/hud-t3-schedule.mjs`). A project
 *   whose routines another tool runs is not shown as unscheduled.
 * - It asks GitHub, through the person's own `gh`, for two counts: the
 *   open issues and the open pull requests on a project's repository.
 *   Nothing else is fetched and nothing is written (see
 *   `scripts/hud-repo-counts.mjs`).
 * - One admin route lets the command add a project to a running bridge. It
 *   needs the secret in `~/.luros/hud/bridge.json` (readable only by the
 *   customer's user) and is refused if the request has any `Origin`, so no
 *   web page can reach it.
 */

import { createServer } from 'node:http';
import { randomBytes, timingSafeEqual } from 'node:crypto';
import { chmodSync, existsSync, mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

import { hudAsset } from './hud-page.mjs';
import { projectName, searchHudLessons, searchHudModel, searchHudReport } from './hud-search-model.mjs';
import { readRunners } from './hud-runners.mjs';
import { readRepoCounts } from './hud-repo-counts.mjs';

/** The site the hosted HUD is served from. */
export const HUD_ORIGIN = 'https://luros.app';

/** The page each module's HUD lives on. */
export const HUD_PAGES = Object.freeze({ search: '/hud/seo-geo' });

/**
 * The models the bridge can serve, one per module.
 *
 * **Each is given the tools other than the kit's own scheduler that run
 * the project's routines**: what the project declares in
 * `.luros/runners.json`, and what T3 Code has for it. A project whose
 * routines another tool runs has no kit schedule on disk, and without
 * them the HUD would say its routines were not scheduled at all.
 */
const MODELS = Object.freeze({
  search: (root, options) => searchHudModel(root, {
    ...options,
    runners: readRunners(root, { now: options?.now }),
    repo: readRepoCounts(root),
  }),
});

/** How long a pairing code lasts. */
export const CODE_TTL_MS = 5 * 60 * 1000;

/** How long a session lasts without being used. */
export const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000;

/**
 * The port the bridge listens on.
 *
 * **A page that paired once finds it without a link.** The port is part of
 * what the page remembers, so it has to be the same each time the bridge
 * starts. A bridge that cannot have it takes any free port, and the link it
 * prints is then the only way in.
 */
export const HUD_PORT = 49321;

/** How many sessions are kept. The one used least recently is dropped. */
export const MAX_SESSIONS = 16;

/** How often a session's last use is written to disk, at most. */
const SESSION_SAVE_MS = 5 * 60 * 1000;

/** The bridge stops after this long with no request from a paired page. */
export const IDLE_MS = 2 * 60 * 60 * 1000;

/** Where the bridge keeps its two files. */
export function hudDir(home = homedir()) {
  return join(home, '.luros', 'hud');
}

/** A random token, safe in a URL. */
function token(bytes = 24) {
  return randomBytes(bytes).toString('base64url');
}

/** Two secrets compared without leaking their length through timing. */
function sameSecret(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && timingSafeEqual(left, right);
}

/** A file written so only this user can read it. */
function writePrivate(file, value) {
  const temp = `${file}.${process.pid}.tmp`;
  writeFileSync(temp, `${JSON.stringify(value, null, 2)}\n`, { mode: 0o600 });
  chmodSync(temp, 0o600);
  renameSync(temp, file);
}

/** The projects the customer has asked for, as stored on this computer. */
export function readProjects(dir) {
  const file = join(dir, 'projects.json');
  if (!existsSync(file)) return [];
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(raw?.projects)
      ? raw.projects.filter((entry) => typeof entry?.id === 'string' && typeof entry?.root === 'string')
      : [];
  } catch {
    return [];
  }
}

/** Saves the list. */
function writeProjects(dir, projects) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  writePrivate(join(dir, 'projects.json'), { schema: 'luros.hud.projects/1', projects });
}

/** The sessions this computer remembers, so that a restart keeps them. */
function readSessions(dir) {
  const file = join(dir, 'sessions.json');
  if (!existsSync(file)) return [];
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    return Array.isArray(raw?.sessions)
      ? raw.sessions
        .filter((entry) => typeof entry?.token === 'string' && typeof entry?.since === 'string')
        .map((entry) => ({ token: entry.token, since: entry.since, lastUsed: Date.parse(entry.last_used) }))
        .filter((entry) => Number.isFinite(entry.lastUsed))
      : [];
  } catch {
    return [];
  }
}

/**
 * Saves the sessions, most recently used first, and only as many as are kept.
 *
 * @returns {Set<string>} the tokens that were kept
 */
function writeSessions(dir, sessions) {
  mkdirSync(dir, { recursive: true, mode: 0o700 });
  const kept = [...sessions.entries()]
    .map(([token, entry]) => ({ token, since: entry.since, last_used: new Date(entry.lastUsed).toISOString() }))
    .sort((a, b) => Date.parse(b.last_used) - Date.parse(a.last_used))
    .slice(0, MAX_SESSIONS);
  writePrivate(join(dir, 'sessions.json'), { schema: 'luros.hud.sessions/1', sessions: kept });
  return new Set(kept.map((entry) => entry.token));
}

/**
 * Adds a project to the list, or returns the one already there.
 *
 * @returns {{id: string, root: string}}
 */
export function addProject(dir, root) {
  const absolute = resolve(root);
  const projects = readProjects(dir);
  const found = projects.find((entry) => entry.root === absolute);
  if (found) return found;
  const entry = { id: token(9), root: absolute, added_at: new Date().toISOString() };
  writeProjects(dir, [...projects, entry]);
  return entry;
}

/** Removes a project from the list. The project itself is untouched. */
export function forgetProject(dir, id) {
  const projects = readProjects(dir);
  const kept = projects.filter((entry) => entry.id !== id);
  if (kept.length !== projects.length) writeProjects(dir, kept);
  return kept.length !== projects.length;
}

/** The running bridge's file, or null. */
export function readBridgeFile(dir) {
  const file = join(dir, 'bridge.json');
  if (!existsSync(file)) return null;
  try {
    const raw = JSON.parse(readFileSync(file, 'utf8'));
    return Number.isInteger(raw?.port) && typeof raw?.secret === 'string' ? raw : null;
  } catch {
    return null;
  }
}

/** The link the customer's browser opens. */
export function hudLink({ module = 'search', code, port, project, origin = HUD_ORIGIN }) {
  const fragment = new URLSearchParams({ c: code, p: String(port), project });
  return `${origin}${HUD_PAGES[module] ?? HUD_PAGES.search}#${fragment.toString()}`;
}

/** Whether the request names this machine, so DNS rebinding cannot reach it. */
function hostIsLocal(req, port) {
  const host = String(req.headers.host ?? '');
  return host === `127.0.0.1:${port}` || host === `localhost:${port}`;
}

/**
 * Why a request is refused, or null.
 *
 * **Two pages may read: the HUD on its site, and the same HUD served by
 * this bridge for Safari.** The second has the bridge's own origin. A
 * browser leaves `Origin` off a same-origin GET, so a request with no
 * `Origin` is let through only when the browser says it came from the
 * same origin (`Sec-Fetch-Site`), which no other page can make it say.
 *
 * @param {import('node:http').IncomingMessage} req
 * @param {number} port
 * @param {string} origin the site allowed
 */
export function bridgeRefusal(req, port, origin) {
  if (!hostIsLocal(req, port)) return 'wrong-host';
  const sent = req.headers.origin;
  const own = [`http://127.0.0.1:${port}`, `http://localhost:${port}`];
  if (sent === undefined) return req.headers['sec-fetch-site'] === 'same-origin' ? null : 'wrong-origin';
  if (sent !== origin && !own.includes(sent)) return 'wrong-origin';
  return null;
}

/**
 * Starts the bridge.
 *
 * @param {object} [options]
 * @param {string} [options.dir] where projects.json and bridge.json live
 * @param {number} [options.port] 0 for any free port
 * @param {string} [options.origin] the one site allowed to read
 * @param {number} [options.idleMs]
 * @param {() => number} [options.clock]
 */
export function startHudBridge({
  dir = hudDir(),
  port = 0,
  origin = HUD_ORIGIN,
  idleMs = IDLE_MS,
  clock = Date.now,
} = {}) {
  const secret = token(32);
  /** code -> { expires, project } */
  const codes = new Map();
  /** token -> { since, lastUsed } */
  const sessions = new Map(readSessions(dir).map((entry) => [entry.token, { since: entry.since, lastUsed: entry.lastUsed }]));
  let savedAt = clock();
  let lastUse = clock();
  let listeningPort = null;
  let idleTimer = null;

  const issueCode = (projectId) => {
    const code = token(16);
    codes.set(code, { expires: clock() + CODE_TTL_MS, project: projectId });
    return code;
  };

  /** Writes the sessions, and forgets in memory any that were not kept. */
  const persist = () => {
    const kept = writeSessions(dir, sessions);
    for (const known of [...sessions.keys()]) if (!kept.has(known)) sessions.delete(known);
    savedAt = clock();
  };

  const send = (res, status, body, extra = {}) => {
    res.writeHead(status, {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      ...extra,
    });
    res.end(JSON.stringify(body));
  };

  // **CORS answers the HUD's site and no other.** The bridge's own page is
  // same-origin and needs no CORS header.
  const cors = {
    'access-control-allow-origin': origin,
    vary: 'Origin',
  };

  const server = createServer((req, res) => {
    handle(req, res).catch(() => send(res, 500, { error: 'The bridge could not answer.' }, cors));
  });

  async function handle(req, res) {
    const url = new URL(req.url, 'http://127.0.0.1');
    const path = url.pathname;

    // **The command's own route.** No browser sends a request without an
    // Origin to a POST, so a request that carries one, or any browser's
    // Sec-Fetch-Site, is refused before the secret is even looked at.
    if (path === '/v1/admin/open') {
      if (req.method !== 'POST' || req.headers.origin !== undefined || req.headers['sec-fetch-site'] !== undefined
        || !hostIsLocal(req, listeningPort)
        || !sameSecret(req.headers['x-luros-hud-secret'] ?? '', secret)) {
        send(res, 403, { error: 'refused' });
        return;
      }
      const body = await readJson(req);
      if (typeof body?.root !== 'string') {
        send(res, 400, { error: 'root is required' });
        return;
      }
      const project = addProject(dir, body.root);
      send(res, 200, { code: issueCode(project.id), project: project.id, port: listeningPort });
      return;
    }

    // **The HUD page itself, for Safari.** The same bytes luros.app serves,
    // with a policy that lets it reach this bridge and nothing else. It holds
    // no data, so it needs only the Host check.
    const asset = (req.method === 'GET' || req.method === 'HEAD') ? hudAsset(path, { local: true }) : null;
    if (asset) {
      if (!hostIsLocal(req, listeningPort)) {
        send(res, 403, { error: 'wrong-host' });
        return;
      }
      res.writeHead(asset.status, asset.headers);
      res.end(req.method === 'HEAD' ? undefined : asset.body);
      return;
    }

    const refused = bridgeRefusal(req, listeningPort, origin);
    if (refused) {
      send(res, 403, { error: refused });
      return;
    }

    if (req.method === 'OPTIONS') {
      res.writeHead(204, {
        ...cors,
        'access-control-allow-methods': 'GET, POST',
        'access-control-allow-headers': 'authorization, content-type',
        // Chrome's older private-network preflight asks for this.
        'access-control-allow-private-network': 'true',
        'access-control-max-age': '600',
      });
      res.end();
      return;
    }

    if (req.method === 'POST' && path === '/v1/pair') {
      const body = await readJson(req);
      const entry = typeof body?.code === 'string' ? codes.get(body.code) : undefined;
      // **Single use, whatever happens next.**
      if (typeof body?.code === 'string') codes.delete(body.code);
      if (!entry || entry.expires < clock()) {
        send(res, 401, { error: 'code-expired' }, cors);
        return;
      }
      const session = token(32);
      sessions.set(session, { since: new Date(clock()).toISOString(), lastUsed: clock() });
      persist();
      lastUse = clock();
      send(res, 200, { token: session, project: entry.project }, cors);
      return;
    }

    const auth = String(req.headers.authorization ?? '');
    const presented = auth.startsWith('Bearer ') ? auth.slice('Bearer '.length) : '';
    const session = sessions.get(presented);
    if (!session || clock() - session.lastUsed > SESSION_TTL_MS) {
      // **A session nobody has used for 90 days is forgotten**, here and on disk.
      if (session) {
        sessions.delete(presented);
        persist();
      }
      send(res, 401, { error: 'not-paired' }, cors);
      return;
    }
    session.lastUsed = clock();
    lastUse = clock();
    if (clock() - savedAt > SESSION_SAVE_MS) persist();

    if (req.method === 'GET' && path === '/v1/session') {
      send(res, 200, {
        connected_since: session.since,
        modules: Object.keys(MODELS),
        projects: readProjects(dir).map((entry) => ({ id: entry.id, name: projectName(entry.root) })),
      }, cors);
      return;
    }

    const hud = /^\/v1\/hud\/([a-z]+)$/.exec(path);
    if (req.method === 'GET' && hud) {
      const model = MODELS[hud[1]];
      const project = readProjects(dir).find((entry) => entry.id === url.searchParams.get('project'));
      if (!model || !project) {
        send(res, 404, { error: 'not-found' }, cors);
        return;
      }
      send(res, 200, model(project.root, { now: new Date(clock()) }), cors);
      return;
    }

    // **One run's report, by the run's id.** The page names a run and never
    // a file: the model looks the run up in the project's ledger and finds
    // its report itself.
    const report = /^\/v1\/hud\/([a-z]+)\/report$/.exec(path);
    if (req.method === 'GET' && report) {
      const project = readProjects(dir).find((entry) => entry.id === url.searchParams.get('project'));
      const runId = url.searchParams.get('run');
      if (report[1] !== 'search' || !project || runId === null || runId.length > 200) {
        send(res, 404, { error: 'not-found' }, cors);
        return;
      }
      send(res, 200, searchHudReport(project.root, runId), cors);
      return;
    }

    // **What the agents learned.** The page asks for a project's lessons
    // and nothing else; the model reads each agent's own lessons file.
    const lessons = /^\/v1\/hud\/([a-z]+)\/lessons$/.exec(path);
    if (req.method === 'GET' && lessons) {
      const project = readProjects(dir).find((entry) => entry.id === url.searchParams.get('project'));
      if (lessons[1] !== 'search' || !project) {
        send(res, 404, { error: 'not-found' }, cors);
        return;
      }
      send(res, 200, searchHudLessons(project.root), cors);
      return;
    }

    const forget = /^\/v1\/projects\/([A-Za-z0-9_-]+)\/forget$/.exec(path);
    if (req.method === 'POST' && forget) {
      send(res, forgetProject(dir, forget[1]) ? 200 : 404, { ok: true }, cors);
      return;
    }

    if (req.method === 'POST' && path === '/v1/disconnect') {
      sessions.delete(presented);
      persist();
      send(res, 200, { ok: true }, cors);
      return;
    }

    send(res, 404, { error: 'not-found' }, cors);
  }

  const close = () => new Promise((done) => {
    if (idleTimer) clearInterval(idleTimer);
    const file = join(dir, 'bridge.json');
    const current = readBridgeFile(dir);
    if (current?.secret === secret) rmSync(file, { force: true });
    server.close(() => done());
    server.closeAllConnections?.();
  });

  return new Promise((resolvePromise, reject) => {
    server.once('error', reject);
    server.listen(port, '127.0.0.1', () => {
      listeningPort = server.address().port;
      mkdirSync(dir, { recursive: true, mode: 0o700 });
      writePrivate(join(dir, 'bridge.json'), {
        schema: 'luros.hud.bridge/1', port: listeningPort, pid: process.pid, secret,
      });
      idleTimer = setInterval(() => {
        if (clock() - lastUse > idleMs) close();
      }, Math.min(60000, idleMs));
      idleTimer.unref?.();
      resolvePromise({
        port: listeningPort,
        issueCode,
        close,
        sessions,
        server,
      });
    });
  });
}

/**
 * Starts the bridge on the port the page remembers, or on any free port.
 *
 * @param {object} [options] as for startHudBridge; `port` is the port to try
 * @returns {Promise<object>} the bridge
 */
export async function startHudBridgeOnKnownPort({ port = HUD_PORT, ...options } = {}) {
  try {
    return await startHudBridge({ ...options, port });
  } catch (error) {
    if (error?.code !== 'EADDRINUSE') throw error;
    return startHudBridge({ ...options, port: 0 });
  }
}

/**
 * Opens the HUD for a project: adds it to a running bridge, or reports
 * that none is running.
 *
 * @returns {Promise<{code: string, project: string, port: number}|null>}
 */
export async function openOnRunningBridge(dir, root, { fetchImpl = fetch } = {}) {
  const bridge = readBridgeFile(dir);
  if (!bridge) return null;
  try {
    const response = await fetchImpl(`http://127.0.0.1:${bridge.port}/v1/admin/open`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-luros-hud-secret': bridge.secret },
      body: JSON.stringify({ root: resolve(root) }),
      signal: AbortSignal.timeout(2000),
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  }
}

/** Reads a small JSON body. Anything over 4 KB is refused. */
function readJson(req) {
  return new Promise((resolvePromise) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 4096) {
        req.destroy();
        resolvePromise(null);
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        resolvePromise(JSON.parse(Buffer.concat(chunks).toString('utf8') || 'null'));
      } catch {
        resolvePromise(null);
      }
    });
    req.on('error', () => resolvePromise(null));
  });
}

/** Opens a link in the customer's browser. Failing quietly is fine: the link is printed too. */
export function openInBrowser(link, { platform = process.platform, spawnImpl } = {}) {
  return import('node:child_process').then(({ spawn }) => {
    const run = spawnImpl ?? spawn;
    const [command, args] = platform === 'darwin' ? ['open', [link]]
      : platform === 'win32' ? ['cmd', ['/c', 'start', '""', link]]
        : ['xdg-open', [link]];
    try {
      const child = run(command, args, { stdio: 'ignore', detached: true });
      child.on?.('error', () => {});
      child.unref?.();
    } catch {
      // The printed link is the fallback.
    }
  });
}

/**
 * `luros govern dashboard --hud`: the whole command.
 *
 * **Said in sentences, because the customer's AI tool reads them back.**
 * If a bridge is already running, the project is added to it and the
 * command ends. Otherwise this process becomes the bridge and stays up
 * until it has been idle for two hours, or is stopped.
 */
export async function runHud(root, { module = 'search', open = true, dir = hudDir(), print = console.log, origin = HUD_ORIGIN } = {}) {
  if (!HUD_PAGES[module]) {
    print(`The ${module} HUD is not available yet. The SEO HUD is: use --module search.`);
    return 2;
  }
  const running = await openOnRunningBridge(dir, root);
  if (running) {
    const link = hudLink({ module, code: running.code, port: running.port, project: running.project, origin });
    print('Luros is already connected on this computer, and this project is now on the HUD.');
    print(`Open: ${link}`);
    if (open) await openInBrowser(link);
    return 0;
  }
  const bridge = await startHudBridgeOnKnownPort({ dir, origin });
  const project = addProject(dir, root);
  const link = hudLink({ module, code: bridge.issueCode(project.id), port: bridge.port, project: project.id, origin });
  print('Your SEO HUD is ready. Click Connect on the page, then Allow when your browser asks.');
  print('It is read only, and your numbers stay on this computer.');
  print(`Open: ${link}`);
  if (open) await openInBrowser(link);
  // **Ctrl-C, or the AI tool ending the command, stops it cleanly**, so
  // the next request does not find a file for a bridge that is gone.
  const stop = () => { bridge.close(); };
  process.once('SIGINT', stop);
  process.once('SIGTERM', stop);
  await new Promise((done) => bridge.server.on('close', done));
  process.off('SIGINT', stop);
  process.off('SIGTERM', stop);
  return 0;
}
