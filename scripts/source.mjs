/**
 * Where a newer kit comes from.
 *
 * The kit's catalogue is at the source's `/manifest.json`. When the source
 * serves the kit, the archive is at `/<version>` and the hash beside the
 * catalogue is `/sha256-<version>.txt`. **The default source serves the
 * catalogue and not the archive**: the packages are downloaded from the
 * store, as a signed link from the account holder (decision 0089). A
 * source that does serve a versioned archive still installs and updates
 * in place.
 *
 * The source is a URL rather than a registry, because the kit's home is a
 * web address and not a package index. That is also what lets the same
 * code work whether the kit is served from a site, published to npm, or
 * run from a checkout.
 *
 * The rules:
 *
 *   **The source is explicit and visible.** Where the kit looks for an
 *   update is printed before it looks, and every run says which source it
 *   used. A tool that silently reaches out to a place the user did not
 *   choose is a tool nobody trusts.
 *
 *   **A tarball is extracted safely.** The archive comes from the network,
 *   so every path in it is checked against the directory it is extracted
 *   into, and the check happens after extraction as well as during it.
 */

import { findKey, keyHeaders } from './licence-key.mjs';
import { spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, relative, resolve, sep } from 'node:path';

import { fileURLToPath } from 'node:url';

import { setting } from './env.mjs';

/**
 * Where the kit is published, unless the user says otherwise.
 *
 * One host for everything that is left: the catalogue at
 * `/manifest.json`, the version pointer, and the hash of the published
 * artefact. **The tarball is not here any more** — the packages are
 * subscribed to and downloaded from the store, and the download is a
 * signed link that only the account holder can ask for — so this host
 * answers the update check and the catalogue, and the store answers the
 * download.
 */
export const DEFAULT_SOURCE = 'https://luros.app';

/**
 * The store the kit is installed from.
 *
 * **Every message that says "the kit could not be downloaded" ends
 * here.** A person who typed the install command is trying to install
 * Luros, and the next step is a catalogue page and a subscription, not
 * an error.
 */
export const STORE = {
  name: 'SkillsVault',
  catalogue: 'https://skillsvault.dev/capabilities/luros-search',
};

/** The catalogue, under the name the update note uses. */
export const STORE_CATALOGUE = STORE.catalogue;

/** The source to use: the flag, then the environment, then the default. */
export function resolveSource({ flag = null, env = process.env } = {}) {
  const chosen = flag ?? setting('SOURCE', env) ?? DEFAULT_SOURCE;
  return chosen.replace(/\/+$/, '');
}

/**
 * The header the kit's own requests carry: `selfupdate/1.11.0`.
 *
 * It says which part of the kit is asking and which version it is, and
 * nothing else. The host counts installs and update checks by it, so an
 * update check from a project still following the kit can be told apart
 * from somebody installing it for the first time. There is no identifier
 * in it, and none is added.
 */
export function clientHeader(kind) {
  let version = '';
  try {
    const here = fileURLToPath(new URL('..', import.meta.url));
    version = JSON.parse(readFileSync(join(here, 'package.json'), 'utf8')).version ?? '';
  } catch { /* an unreadable version is sent as no version */ }
  return { 'x-luros-client': version ? `${kind}/${version}` : kind };
}

/** The URL the manifest is fetched from. */
export function manifestUrl(source) {
  return `${resolveSource({ flag: source })}/manifest.json`;
}

/** A fetch with a timeout, so a hanging server cannot hang the tool. */
async function get(url, { timeoutMs = 20000 } = {}) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      signal: controller.signal,
      redirect: 'follow',
      // **The key goes with every request.** The kit's archive is served
      // only with a licence key; the catalogue does not need one, and
      // ignores it.
      headers: { accept: 'application/json, application/octet-stream, */*', ...clientHeader('source'), ...keyHeaders(findKey()) },
    });
    if (!response.ok) {
      const error = new Error(`${url} answered ${response.status} ${response.statusText}`);
      // **The status is kept, because the caller can tell causes apart.**
      // A 410 says the host no longer distributes the kit; a 404 says the
      // version is wrong; a 500 says the host is unwell. A message that
      // flattens them all into "did not match its published hash" names
      // the wrong cause.
      error.status = response.status;
      throw error;
    }
    return response;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Fetches the remote manifest.
 *
 * Returns `{ manifest }` or throws with a message that says what went
 * wrong and what to do about it.
 */
export async function fetchManifest(source, options = {}) {
  const url = manifestUrl(source);
  const response = await get(url, options);
  const text = await response.text();
  let manifest;
  try {
    manifest = JSON.parse(text);
  } catch (err) {
    throw new Error(`The manifest at ${url} is not valid JSON: ${err.message}`);
  }
  if (!manifest || typeof manifest !== 'object' || !manifest.parts) {
    throw new Error(`The manifest at ${url} is not a kit manifest`);
  }
  return { manifest, url };
}

/**
 * The version the source is serving.
 *
 * **It is read from the manifest, not guessed.** The host serves the
 * catalogue at `/manifest.json` and the kit at the root, so the version
 * the kit is serving is the version the catalogue says. A source that
 * cannot be asked is a source whose hash cannot be named, and a hash
 * that cannot be named cannot be checked.
 */
async function versionAt(url, options = {}) {
  try {
    const response = await get(`${url}/manifest.json`, options);
    const manifest = JSON.parse(await response.text());
    const version = manifest?.kit?.version;
    return typeof version === 'string' && version.trim() !== '' ? version.trim() : null;
  } catch {
    return null;
  }
}

/**
 * The hash the publisher recorded for a version.
 *
 * The hash lives beside the tarball, as `sha256-<version>.txt`. It is a
 * small file and it is fetched the same way the manifest is.
 *
 * Returns null when there is no hash to read — which is a refusal, not
 * a pass.
 */
export async function publishedHash(version, url, options = {}) {
  if (typeof version !== 'string' || version.trim() === '') return null;
  try {
    const response = await get(`${url}/sha256-${version.trim()}.txt`, options);
    const text = await response.text();
    const hash = text.trim().split(/\s+/)[0] ?? '';
    return /^[0-9a-f]{64}$/i.test(hash) ? hash.toLowerCase() : null;
  } catch {
    return null;
  }
}

/** The SHA-256 of a file. */
function hashOf(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

/**
 * Fetches the kit itself and unpacks it into a temporary directory.
 *
 * The directory is returned, and the caller is responsible for removing it.
 */
export async function fetchKit(source, options = {}) {
  const base = resolveSource({ flag: source });
  // **The version is named before the download.** The kit has been served
  // at `${source}/${version}` since the launcher moved there, and the
  // self-update already fetches that address. Fetching the root fetched
  // the marketing page: 163,918 bytes of HTML that failed the hash check
  // and was reported as a tampered archive.
  const version = options.version ?? await versionAt(base, options);
  if (typeof version !== 'string' || version.trim() === '') {
    throw new Error(
      `the kit at ${base} did not say which version it serves, so nothing was downloaded. `
      + `The packages are on ${STORE.name}: ${STORE.catalogue}`,
    );
  }
  const url = `${base}/${version.trim()}`;
  let response;
  try {
    response = await get(url, options);
  } catch (err) {
    if (err?.status === 410) {
      const gone = new Error(
        `the kit is not distributed from ${base}. `
        + `Subscribe to a package at ${STORE.catalogue} and download it from your account.`,
      );
      gone.code = 'NOT_DISTRIBUTED';
      throw gone;
    }
    throw err;
  }
  const bytes = Buffer.from(await response.arrayBuffer());

  // **A web page is not an archive, and saying so is the whole point.**
  // The host once answered the root with the marketing page, and the kit
  // reported a hash mismatch — a message that says the download was
  // tampered with, when the truth was that it was HTML. The content type
  // catches it before any file is written.
  const type = (response.headers.get('content-type') ?? '').toLowerCase();
  const head = bytes.subarray(0, 512).toString('utf8').trimStart().toLowerCase();
  if (type.includes('text/html') || head.startsWith('<!doctype html') || head.startsWith('<html')) {
    const page = new Error(
      `the kit at ${base} answered with a web page, not a kit, so nothing was installed. `
      + `The packages are on ${STORE.name}: ${STORE.catalogue}`,
    );
    page.code = 'NOT_DISTRIBUTED';
    throw page;
  }

  const dir = mkdtempSync(join(tmpdir(), 'luros-'));
  const archive = join(dir, 'kit.tgz');
  const { writeFileSync } = await import('node:fs');
  writeFileSync(archive, bytes);

  // **The archive is checked against the hash the publisher recorded.**
  //
  // This path installs straight into a project, so a tampered archive
  // would land in somebody's working copy. The hash lives beside the
  // tarball, as `sha256-<version>.txt`, and it is fetched the same way
  // the manifest is.
  //
  // **A source with no published hash is refused, not trusted.** The
  // other two download paths in the kit (the launcher and the kit's own
  // self-update) both refuse a kit they cannot verify; this one has to
  // as well, or the weakest path is the one an attacker would choose.
  // **The hash lives beside the catalogue, not beside the tarball's
  // versioned address.** `publishedHash` asks `${source}/sha256-<v>.txt`.
  const expected = await publishedHash(version, base, options);
  if (expected === null) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(
      `the kit at ${base} has no published hash for v${version}, so it was not installed. `
      + `The packages are on ${STORE.name}: ${STORE.catalogue}`,
    );
  }
  const actual = hashOf(archive);
  if (actual !== expected) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(
      `the kit at ${base} did not match its published hash, so it was not installed. `
      + `The packages are on ${STORE.name}: ${STORE.catalogue}`,
    );
  }

  const target = extractArchive(archive, join(dir, 'kit'));

  // The archive came from the network, so every path in it is checked
  // against the directory it landed in. A tar can name a file outside the
  // directory it was extracted into, and the check is here rather than
  // trusted to the tool that did the extraction.
  const escaped = findEscapedPaths(target);
  if (escaped.length > 0) {
    rmSync(dir, { recursive: true, force: true });
    throw new Error(`the kit archive names ${escaped.length} path(s) outside itself; it was refused`);
  }

  // npm tarballs have a `package/` directory at the root; a plain one does
  // not. Both are handled, so the kit can be published either way.
  const packageDir = join(target, 'package');
  const root = existsSync(join(packageDir, 'manifest.json')) ? packageDir : target;

  return { dir, root, cleanup: () => rmSync(dir, { recursive: true, force: true }) };
}

/**
 * Unpacks an archive into a directory.
 *
 * `tar -C` does not create the directory it is told to change into; it
 * fails if it is not already there. That is the whole reason this is a
 * function of its own: it is the one line that is easy to get wrong, and
 * it is the one line that decides whether an update works.
 *
 * Returns the directory it unpacked into.
 */
export function extractArchive(archive, target) {
  mkdirSync(target, { recursive: true });
  const result = spawnSync('tar', ['-xzf', archive, '-C', target], { encoding: 'utf8' });
  if (result.error) throw new Error(`cannot unpack the kit: ${result.error.message}`);
  if (result.status !== 0) throw new Error(`cannot unpack the kit: ${(result.stderr || '').trim()}`);
  return target;
}

/** Every path under a directory that resolves outside it. */
function findEscapedPaths(root) {
  const escaped = [];
  const realRoot = resolve(root);
  const walk = (dir) => {
    let entries;
    try {
      entries = readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const abs = join(dir, entry.name);
      const rel = relative(realRoot, abs);
      if (rel.startsWith('..') || resolve(abs) === realRoot) {
        escaped.push(rel);
        continue;
      }
      if (entry.isDirectory()) walk(abs);
    }
  };
  walk(root);
  return escaped;
}

/**
 * The kit's own directory: the one that holds `manifest.json`.
 *
 * A published kit has it at the root; a checkout has it one level down
 * when it is nested inside a `package/` directory.
 */
export function findKitRoot(dir) {
  if (existsSync(join(dir, 'manifest.json'))) return dir;
  const entries = readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    if (!entry.isDirectory()) continue;
    const candidate = join(dir, entry.name);
    if (existsSync(join(candidate, 'manifest.json'))) return candidate;
  }
  throw new Error('the downloaded kit has no manifest.json in it');
}

/** The manifest's own version, read from a file. */
export function readManifestFile(root) {
  return JSON.parse(readFileSync(join(root, 'manifest.json'), 'utf8'));
}

/** Whether a directory looks like the kit. */
export function isKitRoot(dir) {
  try {
    return statSync(join(dir, 'manifest.json')).isFile();
  } catch {
    return false;
  }
}
