/**
 * The licence key.
 *
 * **The key is checked by the server, not by the kit.** The kit's archive
 * is served only to a request that carries a valid key, so the agents,
 * skills and playbooks are not downloadable without one. The key the
 * server accepts is a Cloudflare secret on the worker, so it is in no
 * package and no repository. This module only finds the key a person
 * has, asks the server whether it is valid, and remembers it.
 *
 * Where a key comes from, in order: `--key`, then `LUROS_KEY`, then the
 * key remembered on this machine from an earlier run.
 *
 * Nothing in here is secret, which is the point: this file ships in the
 * public launcher.
 */

import { chmodSync, existsSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { dirname, join } from 'node:path';

import { setting } from './env.mjs';

/** The header a key travels in. */
export const KEY_HEADER = 'x-luros-key';

/** What the setup says when the server refuses a key. */
export const WRONG_KEY = 'That key is not right. Keys come from contact@minithlabs.com.';

/** What a run that cannot be asked says when it was given no key. */
export const NO_KEY = 'Luros needs a licence key. Pass it with --key <key> or set LUROS_KEY. A key comes with a Luros licence: contact@minithlabs.com.';

/** What the setup says when the key cannot be checked at all. */
export const UNREACHABLE = 'The key could not be checked: the Luros server did not answer. Check the connection and run it again.';

/**
 * Where the key is remembered: `$XDG_CONFIG_HOME/luros/key`, or
 * `~/.config/luros/key`.
 */
export function keyFile(env = process.env) {
  const base = env.XDG_CONFIG_HOME && env.XDG_CONFIG_HOME.trim() !== ''
    ? env.XDG_CONFIG_HOME
    : join(homedir(), '.config');
  return join(base, 'luros', 'key');
}

/** A usable key, or null: an empty value is no key. */
function usable(value) {
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/** The key remembered on this machine, or null. */
export function storedKey(env = process.env) {
  try {
    const file = keyFile(env);
    return existsSync(file) ? usable(readFileSync(file, 'utf8')) : null;
  } catch {
    return null;
  }
}

/**
 * Remembers a key on this machine.
 *
 * **Readable by its owner only.** The file is written with mode 600 in a
 * directory with mode 700.
 */
export function storeKey(key, env = process.env) {
  const file = keyFile(env);
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  writeFileSync(file, `${key.trim()}\n`, { mode: 0o600 });
  try { chmodSync(file, 0o600); } catch { /* a filesystem without modes keeps the default */ }
}

/** Forgets the remembered key, so the next run asks again. */
export function forgetKey(env = process.env) {
  try { rmSync(keyFile(env), { force: true }); } catch { /* nothing to forget */ }
}

/** The key this run has, from the flag, the environment or the machine; or null. */
export function findKey({ flag = null, env = process.env } = {}) {
  return usable(flag) ?? usable(setting('KEY', env)) ?? storedKey(env);
}

/** The headers that carry a key, or none when there is no key. */
export function keyHeaders(key) {
  return usable(key) ? { [KEY_HEADER]: usable(key) } : {};
}

/**
 * Asks the server whether a key is valid.
 *
 * Returns `'ok'`, `'wrong'` or `'unreachable'`. `fetchImpl` is a parameter
 * so the check can be tested without the network.
 */
export async function checkKey(source, key, { fetchImpl = fetch, timeoutMs = 15000 } = {}) {
  if (!usable(key)) return 'wrong';
  try {
    const response = await fetchImpl(`${String(source).replace(/\/+$/, '')}/licence`, {
      headers: keyHeaders(key),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (response.status === 204 || response.status === 200) return 'ok';
    if (response.status === 401 || response.status === 403) return 'wrong';
    return 'unreachable';
  } catch {
    return 'unreachable';
  }
}
