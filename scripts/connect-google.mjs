#!/usr/bin/env node
/**
 * Connect Google Search Console, read-only, from this machine.
 *
 *   node scripts/connect-google.mjs              connect, and store the key
 *   node scripts/connect-google.mjs --disconnect take the access back
 *
 * **No Google Cloud project, no token in the chat.** The person clicks
 * Connect Google on luros.app, signs in on Google's own page and grants
 * read-only access (`webmasters.readonly`). Luros keeps the refresh token;
 * this machine keeps a **connection key** in its Luros store
 * (`~/.config/luros/analytics.json`, never the project), under
 * `LUROS_SEARCH_CONSOLE_KEY`. `docs/ops/seo/pulse/gsc-export.js` trades it
 * for a fresh access token on every run.
 *
 * **How the key gets here without being pasted.** This script makes a
 * random secret and sends only its SHA-256 (the pickup) when it asks for a
 * link. When the person has said yes, it collects the key with the secret.
 * Somebody who sees the link in the browser cannot collect the key.
 *
 * It needs no licence key or sign-in of its own: the Google sign-in is the
 * only one. `LUROS_ORIGIN` points it at another server, for a test.
 */

import { createHash, randomBytes } from 'node:crypto';
import { spawn } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';
import { matchSite, readProjectSiteUrl } from '../docs/ops/seo/pulse/gsc-export.js';

/** The name the routines read the connection key from. */
export const KEY_NAME = 'LUROS_SEARCH_CONSOLE_KEY';

/** How long the script waits for the person, and how often it looks. */
export const WAIT_MS = 10 * 60 * 1000;
export const POLL_MS = 2000;

/** The machine's Luros store, by the same rule as the app's. */
export function storeFile(env = process.env) {
  const base = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() !== ''
    ? env.XDG_CONFIG_HOME
    : join(env.HOME || homedir(), '.config');
  return join(base, 'luros', 'analytics.json');
}

/**
 * Reads the store. `{}` when there is none; throws when it is there and
 * cannot be read, so a broken store is never overwritten with one value.
 */
export function readStore(env = process.env) {
  const file = storeFile(env);
  if (!existsSync(file)) return {};
  const parsed = JSON.parse(readFileSync(file, 'utf8'));
  if (parsed === null || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error(`${file} is not a Luros store`);
  }
  return parsed;
}

/** Writes one value into the store, mode 600 in a directory of mode 700. */
export function storeValue(name, value, env = process.env) {
  const file = storeFile(env);
  const next = { ...readStore(env), [name]: value };
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* a filesystem without modes */ }
  return next;
}

/** Removes one value from the store. */
export function forgetValue(name, env = process.env) {
  const file = storeFile(env);
  if (!existsSync(file)) return {};
  const next = { ...readStore(env) };
  delete next[name];
  writeFileSync(file, `${JSON.stringify(next, null, 2)}\n`, { mode: 0o600 });
  return next;
}

/** A secret and the pickup (its SHA-256, base64url) that names it. */
export function newPickup(random = (n) => randomBytes(n)) {
  const secret = Buffer.from(random(32)).toString('base64url');
  const pickup = createHash('sha256').update(secret).digest('base64url');
  return { secret, pickup };
}

function origin(env) {
  return String(env.LUROS_ORIGIN || 'https://luros.app').replace(/\/+$/, '');
}

/** Builds customer/tenant auth headers when configured in `env`. */
function authHeaders(env = {}) {
  const headers = {};
  const tenantToken = typeof env?.LUROS_TENANT_TOKEN === 'string' ? env.LUROS_TENANT_TOKEN.trim() : '';
  const licenceKey = typeof env?.LUROS_KEY === 'string' ? env.LUROS_KEY.trim() : '';
  if (tenantToken) headers['x-luros-tenant-token'] = tenantToken;
  else if (licenceKey) headers['x-luros-key'] = licenceKey;
  return headers;
}

/**
 * Connects, and stores the connection key.
 *
 * @param {object} options `env`, `fetchImpl`, `open(url)`, `sleep(ms)`, `log`, `clock`
 * @returns {Promise<{key: string, sites: string[]}>}
 */
export async function connect({
  env = process.env,
  fetchImpl = fetch,
  open = openBrowser,
  sleep = (ms) => new Promise((done) => setTimeout(done, ms)),
  log = (line) => process.stdout.write(`${line}\n`),
  clock = () => Date.now(),
  siteUrl = '',
} = {}) {
  const { secret, pickup } = newPickup();
  const ticket = await fetchImpl(`${origin(env)}/google/connect`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...authHeaders(env) },
    body: JSON.stringify({ pickup }),
  });
  const started = await ticket.json().catch(() => ({}));
  if (!ticket.ok) throw new Error(started.error || `The Luros server answered ${ticket.status}.`);

  log('Opening Google\'s sign-in page in your browser. If it does not open, open this link:');
  log(`  ${started.url}`);
  log('Click Connect Google, sign in, and tick the Search Console box. The access is read-only.');
  await open(started.url);

  const deadline = clock() + WAIT_MS;
  while (clock() < deadline) {
    await sleep(POLL_MS);
    const response = await fetchImpl(`${origin(env)}/google/pickup`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ secret }),
    });
    if (response.status === 202) continue;
    const data = await response.json().catch(() => ({}));
    if (!response.ok) throw new Error(data.error || `The Luros server answered ${response.status}.`);
    storeValue(KEY_NAME, data.key, env);
    const sites = Array.isArray(data.sites) ? data.sites : [];
    const matched = siteUrl ? matchSite(sites, siteUrl) : null;
    log(`Search Console is connected, read-only. The key is stored in ${storeFile(env)}, not in the project.`);
    if (sites.length) {
      log(`Properties this Google account can read: ${sites.join(', ')}`);
      if (siteUrl && matched) {
        log(`Matched this project's property: ${matched}`);
      } else if (siteUrl && !matched) {
        log(`This Google account cannot see ${siteUrl} in Search Console yet. Add it in Google Search Console (https://search.google.com/search-console) under this account — once added, the saved key will read it automatically without reconnecting.`);
      }
    } else {
      log('This Google account cannot see any Search Console property yet. Add the site in Search Console, or connect with the account that owns it.');
    }
    log('To take it back: Google Account, Security, third-party access, or run this script with --disconnect.');
    return { key: data.key, sites, matched };
  }
  throw new Error('Nothing came back from Google within ten minutes. Run the connect step again.');
}

/** Takes the access back, at Google and on this machine. */
export async function disconnect({ env = process.env, fetchImpl = fetch, log = (line) => process.stdout.write(`${line}\n`) } = {}) {
  const key = String(env[KEY_NAME] || readStore(env)[KEY_NAME] || '').trim();
  if (!key) {
    log('There is no Luros Search Console connection on this machine.');
    return false;
  }
  const response = await fetchImpl(`${origin(env)}/google/disconnect`, {
    method: 'POST',
    headers: { authorization: `Bearer ${key}` },
  });
  forgetValue(KEY_NAME, env);
  log(response.ok || response.status === 401
    ? 'Search Console is disconnected. Luros no longer holds the access, and Google has been asked to revoke it.'
    : `The Luros server answered ${response.status}. The key is gone from this machine; also remove Luros in your Google Account, under Security, third-party access.`);
  return true;
}

/** Revokes every Google Search Console connection bound to the caller's tenant. */
export async function revokeTenant({
  env = process.env,
  fetchImpl = fetch,
  tenantId = '',
  log = (line) => process.stdout.write(`${line}\n`),
} = {}) {
  const headers = { 'content-type': 'application/json', ...authHeaders(env) };
  const payload = tenantId ? { tenant_id: tenantId } : {};
  const response = await fetchImpl(`${origin(env)}/google/revoke-tenant`, {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || `The Luros server answered ${response.status}.`);
  log(`Revoked ${data.revoked ?? 0} Search Console connection(s) for tenant ${data.tenant_id}.`);
  return data;
}

/** Opens a link in the default browser. Failing to is not an error: the link was printed. */
function openBrowser(url) {
  const command = process.platform === 'darwin' ? 'open' : process.platform === 'win32' ? 'cmd' : 'xdg-open';
  const args = process.platform === 'win32' ? ['/c', 'start', '', url] : [url];
  try {
    const child = spawn(command, args, { stdio: 'ignore', detached: true });
    child.on('error', () => {});
    child.unref();
  } catch {
    // The link is on the screen.
  }
}

const RUNNING = import.meta.url === `file://${process.argv[1]}`;
if (RUNNING) {
  const siteArg = process.argv.find((a) => a.startsWith('--site='))?.slice('--site='.length)
    ?? (process.argv.includes('--site') ? process.argv[process.argv.indexOf('--site') + 1] : '');
  const siteUrl = siteArg || readProjectSiteUrl(process.cwd());
  const job = process.argv.slice(2).includes('--disconnect') ? disconnect() : connect({ siteUrl });
  job.catch((err) => {
    process.stderr.write(`connect-google: ${err.message}\n`);
    process.exitCode = 1;
  });
}
