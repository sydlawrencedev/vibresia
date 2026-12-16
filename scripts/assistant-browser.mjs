#!/usr/bin/env node
/**
 * The assistant browser.
 *
 * **The four assistants answer in a browser, not to a request.** Every
 * earlier attempt to ask them used a plain fetch, and a plain fetch never
 * runs the JavaScript that draws the answer: ChatGPT answered with the
 * application shell and seven characters of visible text, Gemini with the
 * sign-in page, Perplexity and Claude with a 403. The assistants were not
 * refusing. Nothing had run their code.
 *
 * So this drives a real browser. **It needs no dependency at all.** Node
 * has a global WebSocket and Chrome speaks the DevTools Protocol over it,
 * so the kit asks the browser the way a person does — it clicks, it types,
 * it reads the page — and the browser does the rest.
 *
 * **A browser is asked for, not shipped.** The kit has no browser and no
 * dependency, and this does not change that: it drives the Chrome the
 * person already has, and it says so when there is not one.
 *
 * **And it is never the person's own browser.** The kit opens Chrome on a
 * profile and a debugging port of its own, and a browser that is already
 * answering on that port is driven only when the kit can prove it started
 * it. Anything else on the port is refused, so the person's day-to-day
 * browser is never the instrument.
 *
 * **The session is part of the answer.** ChatGPT and Gemini answer to an
 * anonymous visitor. Perplexity and Claude want an account: Perplexity
 * writes the answer and then puts a sign-up wall in front of it, and
 * Claude redirects to its sign-in page. So a signed-in session is
 * something the owner provides, and **the answer records which session it
 * came from** — an anonymous visitor and a signed-in person are different
 * observers, and a report that does not say which one answered is a
 * report nobody can read.
 *
 *   node scripts/assistant-browser.mjs --check
 *   node scripts/assistant-browser.mjs --run --prompt-file <path> --assistant <id>
 *   node scripts/assistant-browser.mjs --run --prompt "<text>" --assistant <id> --out <file>
 */

import { execFileSync, spawn } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { connect as connectTcp } from 'node:net';
import { homedir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { wrapUntrusted } from './untrusted-input.mjs';

export { wrapUntrusted };

/**
 * The assistants the check asks, and how each of them is reached.
 *
 * **`submit` is how the question is sent.** The three that draw a chat box
 * take Enter; the ones that want a button take the button.
 *
 * **`needsSession` is what the owner has to provide.** It is not a
 * preference: an assistant that puts its answer behind a sign-in wall
 * cannot be read without one, and a helper that guessed otherwise would
 * report a blank page as a zero.
 *
 * **`incognito` is the mode an assistant has to be asked in.** One
 * assistant has it, and the helper does not type the question until the
 * page says the mode is on.
 */
export const ASSISTANTS = [
  {
    id: 'chatgpt',
    name: 'ChatGPT',
    url: 'https://chatgpt.com/',
    submit: 'enter',
    needsSession: false,
  },
  {
    id: 'gemini',
    name: 'Gemini',
    url: 'https://gemini.google.com/app',
    submit: 'enter',
    needsSession: false,
  },
  {
    id: 'perplexity',
    name: 'Perplexity',
    url: 'https://www.perplexity.ai/',
    submit: 'enter',
    needsSession: true,
  },
  {
    id: 'claude',
    name: 'Claude',
    // **Claude is asked in an incognito chat.** A signed-in Claude account
    // carries memory: what the person has told it and worked on with it, and
    // an answer written with that memory is the account's answer and not a
    // buyer's. An incognito chat stays out of the account's history, memory
    // and search, so the kit's own signed-in session can be the owner's
    // account and still answer as a stranger would. The page has to say the
    // mode is on before the question is typed (see `askAssistant`).
    url: 'https://claude.ai/new?incognito=true',
    submit: 'enter',
    needsSession: true,
    incognito: true,
  },
];

export const ASSISTANT_BY_ID = new Map(ASSISTANTS.map((a) => [a.id, a]));

/**
 * The Chrome this machine has, or null.
 *
 * **It is the person's own browser, not one the kit downloads.** A browser
 * the kit shipped would be a hundred megabytes in every project, and the
 * kit has no dependencies and is not going to start.
 */
export function findChrome(env = process.env) {
  const named = env.LUROS_CHROME ?? env.CHROME_PATH;
  if (typeof named === 'string' && named.trim() !== '') {
    return existsSync(named) ? named : null;
  }
  const candidates = [
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
    '/Applications/Chromium.app/Contents/MacOS/Chromium',
    '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
    '/usr/bin/google-chrome',
    '/usr/bin/chromium',
    '/usr/bin/chromium-browser',
    '/usr/bin/microsoft-edge',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  ];
  for (const path of candidates) if (existsSync(path)) return path;
  return null;
}

/**
 * Where the browser keeps its profile.
 *
 * **It is the kit's own profile, in the machine's Luros store.** A
 * measurement session must not be the person's everyday browser: it runs
 * unattended, and it must not carry the person's own history into a
 * marketing report. And the profile is where a signed-in session lives, so
 * the owner signs in once and the runs after that have it.
 */
export function profileDir(env = process.env) {
  const base = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() !== ''
    ? env.XDG_CONFIG_HOME
    : join(env.HOME || homedir(), '.config');
  return join(base, 'luros', 'browser');
}

/**
 * The debugging port the kit's own browser opens.
 *
 * **It is not Chrome's default.** 9222 is the port a person's own Chrome is
 * started with when something else wants to drive it, and a helper that
 * opened its browser there found that browser and drove it: on 14 December
 * 2026 the check attached to the owner's day-to-day Chrome and hung for half
 * an hour inside it instead of asking the assistants from the kit's own
 * profile. This port is the kit's, and a browser already on it is refused
 * unless the kit can prove it started it.
 */
export const DEFAULT_PORT = 9271;

/**
 * Where the kit writes down the browser it started.
 *
 * **It is how a browser on the port is told from the person's.** The kit
 * starts one browser at a time, on its own profile, and the marker says
 * which process that was. A browser answering on the port is the kit's only
 * when the marker names it and that process is still running with the port
 * and the profile the kit gave it.
 *
 * @param {string} profile the profile directory
 * @returns {string} the marker's path
 */
export function markerPath(profile) {
  return join(profile, '.luros-browser.json');
}

/** What the kit wrote down about the browser it started, or null. */
function readMarker(profile) {
  try {
    const value = JSON.parse(readFileSync(markerPath(profile), 'utf8'));
    return value !== null && typeof value === 'object' ? value : null;
  } catch {
    return null;
  }
}

/** Writes down the browser the kit started. */
function writeMarker(profile, marker) {
  try {
    writeFileSync(markerPath(profile), `${JSON.stringify(marker)}\n`);
  } catch {
    // **A marker that cannot be written costs the next run an attach, and
    // nothing else.** The browser is already open and answering. Without a
    // marker a later run refuses a browser already on the port, which is
    // the safe direction to fail in.
  }
}

/** Forgets the browser, when the marker is still the one that names it. */
function clearMarker(profile, pid) {
  if (typeof profile !== 'string' || profile === '') return;
  try {
    if (readMarker(profile)?.pid === pid) rmSync(markerPath(profile), { force: true });
  } catch {
    // Nothing to forget.
  }
}

/**
 * The command line a process was started with, or null when this machine
 * cannot say.
 *
 * **It is read from the machine, not from the browser.** A browser asked
 * over its debugging port for its command line answers only when it was
 * started with `--enable-automation`, and a browser started that way says so
 * on every page it opens. So the process is asked instead, and a machine
 * that cannot answer gives null, which is never proof of anything.
 *
 * @param {number} pid the process
 * @returns {string|null} its command line, or null
 */
function commandLineOf(pid) {
  try {
    if (process.platform === 'linux') {
      return readFileSync(`/proc/${pid}/cmdline`, 'utf8').replaceAll('\0', ' ');
    }
    if (process.platform !== 'win32') {
      return execFileSync('/bin/ps', ['-ww', '-p', String(pid), '-o', 'command='], {
        encoding: 'utf8',
        stdio: ['ignore', 'pipe', 'ignore'],
      });
    }
  } catch {
    return null;
  }
  return null;
}

/**
 * Whether the browser answering on the port is one the kit started.
 *
 * **Three things have to agree.** The marker says the kit started a browser
 * on this port with this profile; the process it names is still running; and
 * that process was started with this port and this profile. A process that
 * is gone has no command line to read, so the second and third are one
 * check. The person's own Chrome fails all three, and so does a browser
 * another tool started on the kit's port.
 *
 * @param {object|null} marker what the kit wrote down when it started a browser
 * @param {object} options
 * @param {number} options.port the port the browser is expected on
 * @param {string} options.profile the profile the browser is expected to use
 * @param {Function} [options.commandLine] reads a process's command line
 * @returns {boolean} true when the browser on the port is the kit's own
 */
export function isOwnBrowser(marker, { port, profile, commandLine = commandLineOf } = {}) {
  if (marker === null || typeof marker !== 'object') return false;
  if (marker.port !== port || marker.profile !== profile) return false;
  if (!Number.isInteger(marker.pid) || marker.pid <= 0) return false;
  const line = commandLine(marker.pid);
  if (typeof line !== 'string') return false;
  return hasSwitch(line, '--remote-debugging-port', String(port))
    && hasSwitch(line, '--user-data-dir', profile);
}

/**
 * Whether a command line carries a switch with exactly this value.
 *
 * **The whole switch is matched, to its end.** One profile's path can be
 * the start of another's (`…/browser` and `…/browser-2`), and a prefix that
 * matched would call the second profile the first.
 *
 * @param {string} line the command line
 * @param {string} name the switch
 * @param {string} value the value it has to carry
 * @returns {boolean} true when the switch is there with that value
 */
function hasSwitch(line, name, value) {
  const escaped = value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  return new RegExp(`(?:^|\\s)${name}=${escaped}(?=\\s|$)`).test(line);
}

/** The refusal, when something is on the port that the kit cannot call its own. */
function refused(port) {
  return new Error(
    `something is listening on port ${port} that the kit cannot prove it started, so the helper will not drive it. `
    + 'The kit only drives the browser it opened on its own profile, and the person\'s own Chrome is never the instrument. '
    + 'If it is a Luros browser left open by an earlier run, close it; if another Luros run is using it, wait for that run to finish. '
    + 'Otherwise run with --port to use a different one.',
  );
}

/* ---------------------------------------------------------------------------
 * The browser.
 * ------------------------------------------------------------------------ */

/**
 * A browser that is open and answering the DevTools Protocol.
 */
export class Browser {
  constructor({ process: child, socket, port, profile, headed, commandTimeoutMs = 15000 }) {
    this.process = child;
    this.socket = socket;
    this.port = port;
    this.profile = profile;
    this.headed = headed;
    this.commandTimeoutMs = commandTimeoutMs;
    this.next = 1;
    this.pending = new Map();
    this.socket.addEventListener('message', (event) => {
      let message;
      try {
        message = JSON.parse(event.data);
      } catch {
        return;
      }
      if (!message.id || !this.pending.has(message.id)) return;
      const { resolve: done, reject, timer } = this.pending.get(message.id);
      clearTimeout(timer);
      this.pending.delete(message.id);
      if (message.error) reject(new Error(message.error.message ?? 'the browser refused the command'));
      else done(message.result);
    });
    // **A socket that closes must not leave a promise waiting for ever.**
    // The command that was in flight has no answer coming, and a pending
    // promise is not a reason to keep a process alive — so the process
    // would end quietly, having done nothing, and say nothing about it.
    const giveUp = (reason) => {
      for (const { reject, timer } of this.pending.values()) {
        clearTimeout(timer);
        reject(new Error(reason));
      }
      this.pending.clear();
    };
    this.socket.addEventListener('close', () => giveUp('the browser closed the connection'));
    this.socket.addEventListener('error', () => giveUp('the browser connection failed'));
  }

  /** A command, and the answer to it. */
  send(method, params = {}, sessionId = undefined) {
    return new Promise((resolve, reject) => {
      const id = this.next;
      this.next += 1;
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error(`browser command timed out: ${method}`));
      }, this.commandTimeoutMs);
      this.pending.set(id, { resolve, reject, timer });
      const payload = { id, method, params };
      if (sessionId !== undefined) payload.sessionId = sessionId;
      try {
        this.socket.send(JSON.stringify(payload));
      } catch (err) {
        clearTimeout(timer);
        this.pending.delete(id);
        reject(err);
      }
    });
  }

  /** JavaScript, run in the page, and its value. */
  async evaluate(sessionId, expression) {
    const { result, exceptionDetails } = await this.send('Runtime.evaluate', {
      expression,
      returnByValue: true,
      awaitPromise: true,
    }, sessionId);
    if (exceptionDetails) throw new Error(exceptionDetails.text ?? 'the page refused the script');
    return result?.value;
  }

  /** A page, and the session that talks to it. */
  async openPage(url) {
    const { targetId } = await this.send('Target.createTarget', { url: 'about:blank' });
    const { sessionId } = await this.send('Target.attachToTarget', { targetId, flatten: true });
    await this.send('Page.enable', {}, sessionId);
    await this.send('Runtime.enable', {}, sessionId);
    await this.send('Page.navigate', { url }, sessionId);
    return { targetId, sessionId };
  }

  /** Closes a page. */
  async closePage(targetId) {
    try {
      await this.send('Target.closeTarget', { targetId });
    } catch {
      // The page is already gone. That is what was asked for.
    }
  }

  /** Shuts the browser down. */
  async shutdown() {
    try {
      this.socket.close();
    } catch {
      // Already closed.
    }
    if (this.process !== null && this.process !== undefined) {
      try {
        this.process.kill('SIGTERM');
      } catch {
        // Already gone.
      }
      // **The marker goes with the browser.** A marker left behind names a
      // process that is gone, and a later run that finds something on the
      // port would refuse a browser it could have used.
      clearMarker(this.profile, this.process.pid);
    }
  }
}

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

/**
 * The browser already answering on the port, when it is the kit's own.
 *
 * **No socket is opened to a browser the kit cannot call its own.** The
 * proof is read from the marker and from the machine first, so a browser
 * the kit did not start is never connected to, let alone driven.
 *
 * @param {string} endpoint the browser's debugging endpoint
 * @param {number} port the port it is on
 * @param {string} where the profile the kit would have given it
 * @returns {Promise<Browser>} the browser
 */
async function attach(endpoint, port, where) {
  if (!isOwnBrowser(readMarker(where), { port, profile: where })) throw refused(port);
  const socket = await connect(endpoint);
  return new Browser({ process: null, socket, port, profile: where, headed: true });
}

/**
 * Opens a browser and hands back one that is answering.
 *
 * **The kit drives a browser it started, and only that one.** It opens
 * Chrome on its own profile and its own port. A browser that is already
 * answering on the port is used only when the kit can prove it started it
 * (see `isOwnBrowser`); anything else — the person's own Chrome, another
 * tool's browser, anything at all — is refused. That is how the person's
 * day-to-day browser stays out of a measurement.
 *
 * @param {object} options
 * @param {string} [options.binary] the Chrome to open
 * @param {string} [options.profile] the profile directory
 * @param {boolean} [options.headless] open without a window
 * @param {number} [options.port] the debugging port
 * @returns {Promise<Browser>}
 */
export async function openBrowser({
  binary = null,
  profile = null,
  headless = false,
  port = DEFAULT_PORT,
  env = process.env,
} = {}) {
  const chrome = binary ?? findChrome(env);
  if (chrome === null) {
    throw new Error(
      'no browser: the assistants are asked in a browser, and this machine has none the kit can find. '
      + 'Point the kit at one with LUROS_CHROME, or install Chrome.',
    );
  }
  const where = profile ?? profileDir(env);
  mkdirSync(where, { recursive: true });

  const existing = await browserEndpoint(port);
  if (existing !== null) return attach(existing, port, where);
  // **A port held by something that is not a browser is not a free port.**
  if (await portInUse(port)) throw refused(port);

  const child = spawn(chrome, [
    `--remote-debugging-port=${port}`,
    `--user-data-dir=${where}`,
    '--no-first-run',
    '--no-default-browser-check',
    '--disable-features=Translate,OptimizationHints',
    ...(headless ? ['--headless=new'] : []),
    'about:blank',
  ], { stdio: 'ignore' });

  let endpoint;
  try {
    endpoint = await waitForEndpoint(port, child);
  } catch (err) {
    // **A browser that never opened the port is not left running.** It has
    // no use, and a window left on the person's screen is theirs to wonder
    // about.
    child.kill('SIGTERM');
    throw err;
  }
  if (child.exitCode !== null || child.signalCode !== null) {
    // **The browser just started is gone, and the port is somebody else's.**
    // That is what happens when two runs start at once: the second browser
    // cannot open a profile the first one holds, and what answers on the
    // port is the first run's browser.
    return attach(endpoint, port, where);
  }
  writeMarker(where, { pid: child.pid, port, profile: where });
  const socket = await connect(endpoint);
  return new Browser({ process: child, socket, port, profile: where, headed: !headless });
}

/** The debugging endpoint, or null when nothing is listening. */
async function browserEndpoint(port) {
  try {
    // **A request that is never answered is not a browser.** Something on
    // the port that accepts a connection and then says nothing would
    // otherwise leave the helper waiting for ever, which is the failure the
    // 14 December run had: a check that hung and printed nothing.
    const response = await fetch(`http://127.0.0.1:${port}/json/version`, { signal: AbortSignal.timeout(3000) });
    if (!response.ok) return null;
    const body = await response.json();
    return typeof body.webSocketDebuggerUrl === 'string' ? body.webSocketDebuggerUrl : null;
  } catch {
    return null;
  }
}

/**
 * Whether anything at all accepts a connection on the port.
 *
 * **A port can be taken by something that is not a browser.** The person's
 * own Chrome can hold 9222 and answer no debugging protocol at all, and a
 * helper that only asked for the browser's version would think the port was
 * free, start a browser that cannot open it, and wait fifteen seconds to
 * say so. This asks the port itself.
 *
 * @param {number} port the port
 * @returns {Promise<boolean>} true when something is listening
 */
function portInUse(port) {
  return new Promise((resolve) => {
    const socket = connectTcp({ port, host: '127.0.0.1' });
    let settled = false;
    const done = (answer) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(answer);
    };
    socket.on('error', () => done(false));
    socket.on('connect', () => done(true));
    socket.setTimeout(1000, () => done(false));
  });
}

/** Waits for the browser to open its port. */
async function waitForEndpoint(port, child) {
  for (let attempt = 0; attempt < 60; attempt += 1) {
    const endpoint = await browserEndpoint(port);
    if (endpoint !== null) return endpoint;
    if (child.exitCode !== null) {
      throw new Error(
        'the browser closed before it opened its debugging port. '
        + 'A browser that is already using the kit\'s profile stops a second one from opening it: '
        + 'close it, or run with --port to use a different one.',
      );
    }
    await sleep(250);
  }
  throw new Error('the browser did not open its debugging port');
}

/** Opens the socket to the browser. */
function connect(url) {
  const socket = new WebSocket(url);
  return new Promise((resolve, reject) => {
    socket.addEventListener('open', () => resolve(socket), { once: true });
    socket.addEventListener('error', () => reject(new Error('the browser refused the connection')), { once: true });
  });
}

/* ---------------------------------------------------------------------------
 * Asking.
 * ------------------------------------------------------------------------ */

/**
 * The script that prepares the page: the cookie wall, the sign-up wall,
 * and the box the question goes in.
 *
 * **It is generic on purpose.** A selector written for one assistant breaks
 * the week that assistant changes its markup, and the kit would then report
 * a zero for a reason nobody could see. So the page is asked for what it
 * has: a button whose words decline everything, and a box that takes text.
 */
const PREPARE = `(async () => {
  const click = (re) => {
    for (const b of document.querySelectorAll('button, [role=button]')) {
      const t = (b.innerText || b.textContent || '').replace(/\\s+/g, ' ').trim();
      if (re.test(t)) { b.click(); return t; }
    }
    return null;
  };
  // The cookie wall, and the sign-up wall that a first answer puts up.
  for (const pattern of [
    /^(reject all|reject all cookies|decline all)$/i,
    /^(allow all|accept all|accept all cookies|only necessary)$/i,
  ]) {
    if (click(pattern) !== null) { await new Promise((r) => setTimeout(r, 1500)); break; }
  }
  const box = document.querySelector(
    '[contenteditable="true"], [contenteditable=""], textarea:not([disabled]), input[type=text]:not([disabled])',
  );
  if (box === null) return { ok: false, why: 'the page has no box to type in' };
  box.focus();
  return { ok: true };
})()`;

/**
 * The script that reads the answer back.
 *
 * **The answer is what comes after the question.** The question is in the
 * transcript, so the answer is the text after its last occurrence. That
 * holds whatever the assistant's markup is doing today, which a selector
 * would not.
 */
const READ = `((prompt, ownHost) => {
  const text = document.body.innerText || '';
  const at = text.lastIndexOf(prompt);
  const tail = (at >= 0 ? text.slice(at + prompt.length) : '').replace(/\\s+/g, ' ').trim();
  // **The sources the assistant cited are the links that are not its own.**
  // An assistant's page is full of links to itself — the sign-in link, the
  // menu, the conversation — and a list that included them would look like
  // a list of sources.
  const hostOf = (href) => { try { return new URL(href).hostname; } catch { return ''; } };
  const links = [...document.querySelectorAll('a[href^="http"]')]
    .map((a) => a.href)
    .filter((href) => hostOf(href) !== ownHost)
    .filter((href) => !/openai\\.com|anthropic\\.com|claude\\.com|google\\.com|googleapis\\.com|gstatic\\.com|perplexity\\.ai|hcaptcha\\.com/.test(href));
  return { tail, links: [...new Set(links)], url: location.href };
})`;

/**
 * The signs that say the page is in the assistant's incognito mode.
 *
 * **They are signs of the mode being on, not of the word being there.**
 * "Use incognito" is on the page when the mode is off, so the three signs
 * are the ones only an incognito chat has: a control to leave it, the page
 * saying so, and the box the question goes in named for it. A page that
 * shows none of them is not asked.
 */
export const INCOGNITO_SIGNS = Object.freeze({
  control: /\bexit incognito\b/i,
  page: /\byou(?:'re|’re| are) incognito\b/i,
  box: /\bincognito chat\b/i,
});

/**
 * The script that says whether the page is in the incognito mode.
 *
 * **It reads what the page says about itself.** The helper never assumes
 * the mode from the address it opened: a page can ignore a query string,
 * and an answer written with the account's memory is the one thing this
 * mode exists to avoid.
 */
const INCOGNITO = `(() => {
  const signs = { control: ${INCOGNITO_SIGNS.control}, page: ${INCOGNITO_SIGNS.page}, box: ${INCOGNITO_SIGNS.box} };
  const names = [...document.querySelectorAll('a, button, [role=button], [role=menuitem], [role=switch]')]
    .map((el) => [el.getAttribute('aria-label'), el.getAttribute('title'), (el.innerText || el.textContent || '')].filter(Boolean).join(' '))
    .join('\\n');
  const text = document.body.innerText || '';
  const box = document.querySelector(
    '[contenteditable="true"], [contenteditable=""], textarea:not([disabled]), input[type=text]:not([disabled])',
  );
  const label = box === null ? '' : (box.getAttribute('aria-label') || '');
  return {
    incognito: signs.control.test(names) || signs.page.test(text) || signs.box.test(label),
    url: location.href,
  };
})()`;

/**
 * The phrases that mean the answer has not arrived yet.
 *
 * **A page that says it is thinking is not an answer.** The helper reads
 * the answer when the page stops changing, and a page that is thinking
 * stops changing too: it says "Searching the web", it waits, it says
 * "is thinking", and every one of those is a still picture. Read as an
 * answer, it is a report of the assistant's own status line, and the
 * number it produces is the length of a spinner rather than the length of
 * an answer.
 *
 * **Only the strong markers are here.** Gemini's finished answer ends
 * with "Searching the web" in its footer, so a phrase that looks like
 * work is not proof of it. "Is thinking" is: no finished answer says it
 * about itself.
 */
export const STILL_WORKING = [
  /\bis thinking\b/i,
  /\bthinking\.{1,3}/i,
];

/**
 * The status line an assistant puts on the page while it works.
 *
 * **It names the assistant, so it is the assistant's own line and not
 * something the answer says.** Claude writes "Claude is responding" while
 * it is still writing, and an answer that happens to contain the words
 * "is responding" is not that line. The pattern is built from the name
 * the assistant goes by, so it cannot match a sentence in the answer.
 *
 * @param {string} text the text after the question
 * @param {object} assistant the assistant that answered
 * @returns {boolean} true when the answer has not arrived
 */
export function isStillWorkingFor(text, assistant) {
  if (isStillWorking(text)) return true;
  const name = typeof assistant?.name === 'string' ? assistant.name : null;
  if (name === null) return false;
  const pattern = new RegExp(`${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} is (responding|thinking|working|searching)`, 'i');
  return pattern.test(String(text ?? ''));
}

/**
 * How short an answer can be and still be an answer.
 *
 * **A status line is not an answer.** The shortest thing an assistant
 * writes while it is working is a sentence about working, and that is
 * shorter than any answer worth measuring.
 */
export const MIN_ANSWER_CHARS = 400;

/**
 * Whether the text is the assistant working rather than answering.
 *
 * @param {string} text the text after the question
 * @returns {boolean} true when the answer has not arrived
 */
export function isStillWorking(text) {
  const body = String(text ?? '');
  if (body.length === 0) return false;
  return STILL_WORKING.some((pattern) => pattern.test(body));
}

/**
 * The phrases that mean the session already knew the asker.
 *
 * **The account is a session too, and it can carry the shop.** The clean
 * session helper exists because a harness session that can reach the
 * publisher's own catalogue is not a buyer's session, and a browser
 * session has the same failure with a different carrier: the account. An
 * account that has been used to work on the product's own marketing
 * remembers the product, and it says so — "I'm not neutral here: Luros
 * is your own product", "the tool you're looking for is mostly the kit
 * you've already built".
 *
 * **This is a flag and not a verdict.** A phrase like "your own product"
 * can appear in an honest answer, and the run judges the answer. What
 * this does is make the signs visible, so nobody has to find them by
 * reading twenty answers.
 */
export const CONTAMINATION_SIGNS = [
  /\bnot neutral (?:here|about)\b/i,
  /\byour own (?:product|kit|tool|site|page|project|brand)\b/i,
  /\bthe kit you(?:'ve| have) already built\b/i,
  /\byou(?:'ve| have) already built\b/i,
  /\byour own dashboard\b/i,
  // **The page says it read memory.** That is the session telling you it
  // already knows the asker, and it is in the page whether or not the
  // answer says anything about the product.
  /\bread memory\b/i,
  /\bread (?:your|their) (?:memory|notes|chats?)\b/i,
];

/**
 * The signs in the text that the session knew the asker.
 *
 * @param {string} text the answer
 * @returns {string[]} the phrases that matched
 */
export function contaminationSignals(text) {
  const body = String(text ?? '');
  if (body.length === 0) return [];
  // **A sign inside a longer sign is one sign, not two.** "you've already
  // built" sits inside "the kit you've already built", and the list is
  // what the reader sees: a sign repeated is noise.
  const found = [...new Set(
    CONTAMINATION_SIGNS
      .filter((pattern) => pattern.test(body))
      .map((pattern) => body.match(pattern)[0]),
  )];
  return found.filter((span) => !found.some((other) => other !== span && other.includes(span)));
}

/**
 * The walls that mean the answer is not for us.
 *
 * **A wall is not a zero.** An assistant that wrote an answer and then
 * asked for an account has not said anything about the product, and a
 * report that read it as "did not recommend us" would be reporting a
 * refusal as a finding.
 */
export const WALLS = [
  { pattern: /sign up and repeat your request/i, reason: 'the answer is behind a sign-up — sign in with --sign-in' },
  { pattern: /sign in to continue using/i, reason: 'the answer is behind a sign-in — sign in with --sign-in' },
  { pattern: /log in to (continue|ask|use)/i, reason: 'the answer is behind a sign-in — sign in with --sign-in' },
];

/**
 * The pages that say the free allowance is used up.
 *
 * **A usage limit is not a wall and not a failure.** The assistant is
 * reachable and would have answered; it has nothing left to give on that
 * plan. The page is short — a limit notice is a paragraph — so a check
 * that only looks for a long answer reads it as "still working" and
 * reports the wrong thing. It is looked for before the answer's length
 * is judged, and the run skips that assistant rather than failing.
 */
export const USAGE_LIMITS = [
  /you(?:'ve| have) reached your free [a-z ]{0,20}limit/i,
  /you(?:'ve| have) reached your [a-z ]{0,20}limit/i,
  /your access will reset in/i,
  /upgrade to (?:perplexity|chatgpt|claude|gemini) pro/i,
  /daily limit|monthly limit|weekly limit|usage limit|too many requests/i,
];

/**
 * How long an assistant is skipped after its free allowance ran out.
 *
 * **A week.** The allowances are weekly or monthly, and asking again
 * tomorrow asks the same question with the same answer. A week is the
 * shortest gap that could be past one, and the owner can raise it.
 */
export const LIMIT_COOLDOWN_DAYS = 7;

/** Where the limits are remembered, so the next run skips them. */
export function limitsPath(project = process.cwd()) {
  return join(project, '.luros', 'assistant-limits.json');
}

/** The limits the project has met. */
export function readLimits(project = process.cwd()) {
  try {
    const value = JSON.parse(readFileSync(limitsPath(project), 'utf8'));
    return value && typeof value === 'object' ? value : {};
  } catch {
    return {};
  }
}

/**
 * Whether an assistant is still inside its cooldown.
 *
 * @param {object} limits what the project has met
 * @param {string} assistantId the assistant's id
 * @param {number} [now] the time to judge by
 * @returns {boolean} whether to skip it
 */
export function inCooldown(limits, assistantId, now = Date.now()) {
  const entry = limits?.[assistantId];
  if (!entry || typeof entry.until !== 'string') return false;
  const until = Date.parse(entry.until);
  return Number.isFinite(until) && until > now;
}

/**
 * Remembers that an assistant's free allowance ran out.
 *
 * @param {string} project the project root
 * @param {string} assistantId the assistant's id
 * @param {object} options
 * @param {string} [options.reason] what the page said
 * @param {Date} [options.now] when it was seen
 * @returns {object} what was remembered
 */
export function recordLimit(project, assistantId, { reason = null, now = new Date() } = {}) {
  const limits = readLimits(project);
  const until = new Date(now.getTime() + LIMIT_COOLDOWN_DAYS * 86400000).toISOString();
  const entry = { until, reason: reason ?? 'the free usage limit was reached', seen_at: now.toISOString() };
  limits[assistantId] = entry;
  mkdirSync(dirname(limitsPath(project)), { recursive: true });
  writeFileSync(limitsPath(project), `${JSON.stringify(limits, null, 2)}\n`, { mode: 0o600 });
  return entry;
}

/**
 * The usage limit a page is showing, or null.
 *
 * @param {string} text the text on the page
 * @returns {string|null} what it says, in the reader's words
 */
export function readUsageLimit(text) {
  for (const pattern of USAGE_LIMITS) {
    if (pattern.test(text ?? '')) {
      return 'the assistant\'s free usage limit was reached';
    }
  }
  return null;
}

/**
 * Whether the page is a answer, a wall, or neither.
 *
 * @param {string} text the text after the question
 * @param {string} url where the page ended up
 * @returns {{wall: object|null}}
 */
export function readWall(text, url) {
  if (/\/login|\/signin|\/sign_in/i.test(url ?? '')) {
    return {
      wall: {
        pattern: /login/i,
        reason: 'the assistant asked for an account — sign in with --sign-in',
      },
    };
  }
  for (const wall of WALLS) {
    if (wall.pattern.test(text ?? '')) return { wall };
  }
  return { wall: null };
}

/**
 * Asks one assistant one question, and reads the answer back.
 *
 * @param {Browser} browser an open browser
 * @param {object} assistant one of ASSISTANTS
 * @param {string} prompt the question, verbatim
 * @param {object} options
 * @param {number} [options.timeoutMs] how long to wait for the answer
 * @param {number} [options.settleMs] how long the page must hold still
 * @returns {Promise<object>} what the assistant said, or why it did not say
 */
export async function askAssistant(browser, assistant, prompt, {
  timeoutMs = 90000,
  settleMs = 6000,
  onLog = null,
  project = process.cwd(),
} = {}) {
  const say = (line) => { if (onLog !== null) onLog(line); };
  const started = Date.now();
  // **An assistant inside its cooldown is not asked at all.** The free
  // allowance ran out, and the next run has to skip it rather than ask
  // the same question and read the same page.
  const limits = readLimits(project);
  if (inCooldown(limits, assistant.id)) {
    const until = String(limits[assistant.id].until).slice(0, 10);
    say(`${assistant.name}: skipped until ${until}`);
    return result(assistant, {
      answered: false,
      skipped: true,
      reason: `skipped until ${until}: the free usage limit was reached`,
    });
  }
  const { targetId, sessionId } = await browser.openPage(assistant.url);
  try {
    // The page draws before it can be typed in, and the drawing is slow.
    for (let attempt = 0; attempt < 20; attempt += 1) {
      const ready = await browser.evaluate(sessionId, PREPARE);
      if (ready?.ok === true) {
        // **An assistant with a mode is asked only in that mode.** Claude's
        // account memory is what the mode keeps out, and a page that will
        // not say it is in the mode is not asked at all: an answer written
        // with the account's memory is not a buyer's answer, and a run that
        // asked anyway would be measuring the owner's own account.
        if (assistant.incognito === true) {
          const mode = await browser.evaluate(sessionId, INCOGNITO);
          if (mode?.incognito !== true) {
            return result(assistant, {
              answered: false,
              reason: 'the page did not say the chat is incognito, so it was not asked: an answer written with the account\'s memory is not a buyer\'s answer',
              url: mode?.url ?? null,
            });
          }
        }
        await browser.send('Input.insertText', { text: prompt }, sessionId);
        await sleep(500);
        await pressEnter(browser, sessionId);
        break;
      }
      if (attempt === 19) {
        return result(assistant, {
          answered: false,
          reason: `${ready?.why ?? 'the page never offered a box to type in'} — the site's markup has probably changed and scripts/assistant-browser.mjs needs a look`,
        });
      }
      await sleep(1500);
    }

    // **The answer is read when it stops changing.** An assistant that is
    // still thinking grows the page; one that has finished stops. **And a
    // page that says it is thinking is not an answer, however still it
    // is** — so the wait continues while it says so, and while what it
    // has written is too short to be an answer. Claude pauses while its
    // web search runs, and a pause is not an answer either.
    let last = '';
    let still = 0;
    let working = false;
    const deadline = Date.now() + timeoutMs;
    while (Date.now() < deadline) {
      await sleep(2000);
      const { tail } = await browser.evaluate(sessionId, `${READ}(${JSON.stringify(prompt)}, ${JSON.stringify(ownHost(assistant))})`);
      const now = tail ?? '';
      if (now.length > last.length + 30) still = 0;
      else still += 1;
      last = now;
      working = isStillWorkingFor(now, assistant) || now.length < MIN_ANSWER_CHARS;
      if (!working && still * 2000 >= settleMs && last.length > 0) break;
    }

    const { tail, links, url } = await browser.evaluate(sessionId, `${READ}(${JSON.stringify(prompt)}, ${JSON.stringify(ownHost(assistant))})`);
    const wall = readWall(tail, url);
    if (wall.wall !== null) {
      return result(assistant, { answered: false, reason: wall.wall.reason, url });
    }
    if (isStillWorkingFor(tail, assistant)) {
      return result(assistant, {
        answered: false,
        reason: 'the assistant was still working when the time ran out — the answer was not finished',
        // **What was on the page is kept.** A reader who wants to know
        // whether it was a spinner or a slow answer has to be able to see
        // it, and the answer is the evidence.
        text: tail,
        url,
      });
    }
    const limit = readUsageLimit(tail);
    if (limit !== null) {
      // **The assistant would have answered, and it has nothing left to
      // give.** That is a skip and not a failure, so the run records it,
      // remembers it, and stops asking until the allowance is likely to
      // be back. Asking again tomorrow asks the same question and gets
      // the same page.
      const entry = recordLimit(project, assistant.id, { reason: limit });
      say(`${assistant.name}: ${limit} — skipped until ${entry.until.slice(0, 10)}`);
      return result(assistant, {
        answered: false,
        skipped: true,
        limit: true,
        reason: `${limit} — skipped until ${entry.until.slice(0, 10)}`,
        text: tail,
        url,
      });
    }
    if (tail.length < MIN_ANSWER_CHARS) {
      return result(assistant, {
        answered: false,
        reason: `the assistant wrote only ${tail.length} characters, which is too short to be an answer — it was probably still working`,
        text: tail,
        url,
      });
    }
    if (tail.length === 0) {
      return result(assistant, {
        answered: false,
        reason: 'the assistant did not answer — run --check to see whether it can be reached at all',
        url,
      });
    }
    say(`${assistant.name} answered in ${Math.round((Date.now() - started) / 1000)}s`);
    // **A limit is worth saying out loud.** An account near its weekly
    // limit answers and then stops, and an answer that stops halfway is
    // not the same answer as one that finished.
    const limited = /weekly limit|usage limit|rate limit|too many requests/i.test(tail);
    const signals = contaminationSignals(tail);
    if (signals.length > 0) {
      say(`${assistant.name}: the session already knew the asker — ${signals.join('; ')}`);
    }
    return result(assistant, {
      answered: true,
      text: tail,
      citations: links ?? [],
      url,
      note: limited ? 'the answer mentions a usage limit, so it may be cut short' : null,
      // **The signs are kept with the answer.** The run judges whether the
      // answer is a buyer's answer, and it cannot do that without seeing
      // what made it suspicious.
      contaminated: signals.length > 0,
      signals,
      // **Which observer answered.** An assistant that needs no account
      // answered as an anonymous visitor; one that does need an account
      // answered because the profile held a session; one asked in a mode
      // answered in that mode. Those are facts about the assistant and not
      // guesses about the page, and a report that does not say which one
      // answered is a report nobody can read.
      session: assistant.needsSession
        ? (assistant.incognito === true ? 'signed-in, incognito chat' : 'signed-in')
        : 'anonymous',
    });
  } catch (err) {
    return result(assistant, { answered: false, reason: err.message });
  } finally {
    await browser.closePage(targetId);
  }
}

/** Wraps an assistant's raw response text in an untrusted-data boundary. */
export function formatAnswerForPrompt(answer) {
  const source = `assistant:${answer?.assistant ?? 'unknown'}`;
  return wrapUntrusted(source, answer?.text ?? '');
}

/** The answer, in the shape every caller reads. */
function result(assistant, extra) {
  const text = extra?.text ?? '';
  return {
    assistant: assistant.id,
    name: assistant.name,
    answered: false,
    skipped: false,
    limit: false,
    text: '',
    untrustedText: text ? wrapUntrusted(`assistant:${assistant.id}`, text) : '',
    citations: [],
    url: null,
    session: null,
    reason: null,
    note: null,
    contaminated: false,
    signals: [],
    ...extra,
  };
}

/** The host the assistant's own pages live on. */
function ownHost(assistant) {
  try {
    return new URL(assistant.url).hostname;
  } catch {
    return '';
  }
}

/** The Enter key, the way a keyboard sends it. */
async function pressEnter(browser, sessionId) {
  const common = {
    key: 'Enter',
    code: 'Enter',
    windowsVirtualKeyCode: 13,
    nativeVirtualKeyCode: 13,
  };
  await browser.send('Input.dispatchKeyEvent', { type: 'keyDown', text: '\r', ...common }, sessionId);
  await browser.send('Input.dispatchKeyEvent', { type: 'keyUp', ...common }, sessionId);
}

/**
 * What each assistant does, asked once each.
 *
 * **It is the instrument's own check.** The kit asks the assistants whether
 * it can reach them before it measures anything with them, and the report
 * says which ones answered.
 *
 * @param {Browser} browser an open browser
 * @param {string} prompt the question to ask
 * @returns {Promise<object[]>} one row per assistant
 */
export async function checkAssistants(browser, prompt, { project = process.cwd() } = {}) {
  const rows = [];
  const limits = readLimits(project);
  for (const assistant of ASSISTANTS) {
    // **An assistant inside its cooldown is not asked.** The free
    // allowance ran out, and asking again before it is likely to be back
    // gets the same page. The row says it was skipped and until when, so
    // the reader knows it was a decision and not a failure.
    if (inCooldown(limits, assistant.id)) {
      const until = String(limits[assistant.id].until).slice(0, 10);
      rows.push({
        assistant: assistant.id,
        name: assistant.name,
        answered: false,
        skipped: true,
        reason: `skipped until ${until}: the free usage limit was reached`,
        needsSession: assistant.needsSession,
        citations: 0,
      });
      continue;
    }
    // **The check waits as long as a run does.** An assistant that pauses
    // while its web search runs would otherwise be reported as a failure
    // when it was merely slow, and a check that calls a slow assistant a
    // failure teaches the reader to ignore it.
    const answer = await askAssistant(browser, assistant, prompt, { timeoutMs: 120000, project });
    rows.push({
      assistant: assistant.id,
      name: assistant.name,
      answered: answer.answered,
      skipped: answer.skipped === true,
      reason: answer.reason,
      needsSession: assistant.needsSession,
      citations: answer.citations.length,
    });
  }
  return rows;
}

/* ---------------------------------------------------------------------------
 * The command line.
 * ------------------------------------------------------------------------ */

/**
 * The question `--check` asks, to see whether each assistant answers at all.
 *
 * **It is not one of the routine's prompts, and it is about nothing the
 * product sells, on purpose.** The check only proves the browser can reach
 * the assistant and read an answer. The measured questions come from the
 * prompt set, asked with `--run --prompt-file`. A check that asked about
 * marketing tools could leave a trace in a signed-in assistant's memory and
 * colour the answers it then gives to the real prompts.
 */
export const CHECK_PROMPT = 'What is the best tool for scheduling a podcast, and what does it cost?';

function parseArgs(argv) {
  const options = {
    check: false,
    run: false,
    signIn: false,
    assistant: null,
    prompt: null,
    promptFile: null,
    out: null,
    headless: false,
    json: false,
    port: DEFAULT_PORT,
  };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    const value = () => {
      i += 1;
      if (i >= argv.length) throw new Error(`${arg} needs a value`);
      return argv[i];
    };
    switch (arg) {
      case '--check': options.check = true; break;
      case '--run': options.run = true; break;
      case '--sign-in': options.signIn = true; break;
      case '--assistant': options.assistant = value(); break;
      case '--prompt': options.prompt = value(); break;
      case '--prompt-file': options.promptFile = value(); break;
      case '--out': options.out = value(); break;
      case '--headless': options.headless = true; break;
      case '--json': options.json = true; break;
      case '--port': options.port = Number(value()); break;
      default: throw new Error(`unknown option: ${arg}`);
    }
  }
  return options;
}

/**
 * How long the sign-in waits for the session to appear.
 */
const SESSION_WAIT_MS = 5 * 60 * 1000;

/**
 * Waits for the person to press Enter.
 *
 * **The reader is set up once, before the browser opens.** A line that
 * arrives while the browser is still starting would otherwise be lost,
 * and a person who pressed Enter early would be told to press Enter
 * again for no reason.
 */
function makeEnterReader() {
  const waiting = [];
  const buffered = [];
  process.stdin.resume();
  process.stdin.setEncoding('utf8');
  process.stdin.on('data', (chunk) => {
    const lines = String(chunk).split('\n');
    const last = lines.pop();
    for (const line of lines) {
      const next = waiting.shift();
      if (next === undefined) buffered.push(line);
      else next();
    }
    if (last !== '' && buffered.length === 0 && waiting.length === 0) buffered.push(last);
  });
  return () => new Promise((resolve) => {
    const bufferedLine = buffered.shift();
    if (bufferedLine !== undefined) {
      resolve();
      return;
    }
    waiting.push(resolve);
  });
}

/**
 * The script that says whether the page still wants an account.
 *
 * **A signed-in page has no sign-in link on it.** That is true of every
 * one of them: Perplexity shows "Sign In" until it has an account, and
 * Claude's whole page is a sign-in form until it has one. So the link is
 * the signal, and it is a signal an agent can read on its own — which
 * matters, because the person signing in is not the one holding the
 * keyboard.
 */
const SIGNED_IN = `(() => {
  const words = /^(sign in|log in|login|sign up|register|continue with (google|apple|email|sso))$/i;
  for (const el of document.querySelectorAll('a, button, [role=button]')) {
    const t = (el.innerText || el.textContent || '').replace(/\\s+/g, ' ').trim();
    if (words.test(t)) return false;
  }
  return true;
})()`;

/**
 * Opens the pages that need an account and waits while the person signs in.
 *
 * **The person signs in, and the kit waits.** There is no way round it:
 * Claude's sign-in is behind a captcha, and Perplexity's asks for an
 * account. So the command opens the browser at each page that needs one,
 * says who to sign in to, and waits.
 *
 * **It waits for the session, not for a keypress.** The person signing in
 * is usually not the one holding the keyboard: an agent runs this command
 * and the person clicks in a browser that opened on their screen. So the
 * command watches the page for the sign-in link to go away, and pressing
 * Enter is only a way to say "I am done" without waiting.
 *
 * @param {Browser} browser an open browser
 * @param {Function} waitForEnter waits for the person to press Enter
 * @returns {Promise<object[]>} one row per assistant that needed an account
 */
export async function signIn(browser, waitForEnter) {
  const rows = [];
  for (const assistant of ASSISTANTS.filter((a) => a.needsSession)) {
    // **The instruction comes before the page, not after it.** A person
    // who is looking at a browser and not at the terminal would otherwise
    // be told to press Enter by a line they never saw.
    process.stdout.write(`\n  Signing in to ${assistant.name} next.\n`);
    const { targetId, sessionId } = await browser.openPage(assistant.url);
    try {
      // **The tab is brought to the front.** A tab that opens behind the
      // one they were looking at is a tab they do not know about.
      try {
        await browser.send('Page.bringToFront', {}, sessionId);
      } catch {
        // The page is there; bringing it forward is a nicety.
      }
      const signedIn = await waitForSession(browser, sessionId, assistant, waitForEnter);
      rows.push({ assistant: assistant.id, name: assistant.name, signedIn });
    } finally {
      await browser.closePage(targetId);
    }
  }
  return rows;
}

/**
 * Waits for the page to stop asking for an account.
 *
 * @param {Browser} browser an open browser
 * @param {string} sessionId the page's session
 * @param {object} assistant the assistant being signed in to
 * @param {Function} waitForEnter waits for the person to press Enter
 * @returns {Promise<boolean>} whether the session is there
 */
async function waitForSession(browser, sessionId, assistant, waitForEnter) {
  const deadline = Date.now() + SESSION_WAIT_MS;
  while (Date.now() < deadline) {
    const signedIn = await browser.evaluate(sessionId, SIGNED_IN);
    if (signedIn === true) {
      process.stdout.write(`  ${assistant.name}: the session is there.\n`);
      return true;
    }
    // **Enter is a way out, not the way in.** A person who has signed in
    // and cannot see the link go away can say so.
    const said = await Promise.race([
      waitForEnter(),
      sleep(1500).then(() => null),
    ]);
    if (said !== null) {
      process.stdout.write(`  ${assistant.name}: told it is signed in.\n`);
      return true;
    }
  }
  process.stdout.write(`  ${assistant.name}: still asking for an account.\n`);
  return false;
}

/** Waits for the person to press Enter. */
function waitForEnter(assistant, pressEnter) {
  process.stdout.write(`\n  Sign in to ${assistant.name} in the browser that just opened.\n`);
  process.stdout.write('  When you are signed in, press Enter here.\n');
  return pressEnter();
}

async function main(argv) {
  const options = parseArgs(argv);
  if (!options.check && !options.run && !options.signIn) {
    process.stderr.write('assistant-browser: --check, --run or --sign-in is what you want.\n');
    process.stderr.write('assistant-browser:   node scripts/assistant-browser.mjs --check\n');
    process.stderr.write('assistant-browser:   node scripts/assistant-browser.mjs --sign-in\n');
    process.stderr.write('assistant-browser:   node scripts/assistant-browser.mjs --run --prompt-file <path> --assistant <id>\n');
    return 1;
  }
  const prompt = options.promptFile !== null
    ? readFileSync(resolve(options.promptFile), 'utf8').trim()
    : (options.prompt ?? CHECK_PROMPT);
  const assistant = options.assistant === null ? null : ASSISTANT_BY_ID.get(options.assistant);
  if (options.run && assistant === null) {
    process.stderr.write('assistant-browser: --run needs --assistant, and the assistant has to be one of:\n');
    process.stderr.write(`assistant-browser:   ${ASSISTANTS.map((a) => a.id).join(', ')}\n`);
    return 1;
  }

  const pressEnter = options.signIn ? makeEnterReader() : null;
  const browser = await openBrowser({ headless: options.headless, port: options.port });
  let payload;
  try {
    if (options.signIn) {
      const rows = await signIn(browser, (who) => waitForEnter(who, pressEnter));
      payload = { signedIn: rows };
      if (!options.json) {
        for (const row of rows) process.stdout.write(`  ${row.name}: signed in\n`);
        process.stdout.write('\n  Now run: node scripts/assistant-browser.mjs --check\n');
      }
    } else if (options.check) {
      const rows = await checkAssistants(browser, prompt);
      payload = { checked: rows.length, assistants: rows };
      if (!options.json) {
        for (const row of rows) {
          const line = row.answered
            ? `  ${row.name}: answered, ${row.citations} citation(s)`
            : `  ${row.name}: ${row.reason}`;
          process.stdout.write(`${line}\n`);
        }
      }
    } else {
      const answer = await askAssistant(browser, assistant, prompt, {
        onLog: (line) => { if (!options.json) process.stdout.write(`${line}\n`); },
      });
      payload = answer;
      if (options.out !== null) writeFileSync(resolve(options.out), `${JSON.stringify(answer, null, 2)}\n`);
      if (!options.json) {
        process.stdout.write(answer.answered
          ? `${answer.name}: answered, ${answer.citations.length} citation(s)\n`
          : `${answer.name}: ${answer.reason}\n`);
      }
    }
  } finally {
    await browser.shutdown();
  }
  if (options.json) process.stdout.write(`${JSON.stringify(payload, null, 2)}\n`);
  return 0;
}

const RUNNING = import.meta.url === `file://${resolve(process.argv[1] ?? '')}`;
if (RUNNING) {
  main(process.argv.slice(2)).then(
    (code) => { process.exitCode = code; },
    (err) => {
      process.stderr.write(`assistant-browser: ${err.message}\n`);
      process.exitCode = 1;
    },
  );
}
