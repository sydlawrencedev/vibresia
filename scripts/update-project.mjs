/** Refresh a selected project's managed files from the published kit. */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { fetchKit, localVersion, publishedVersion } from './selfupdate.mjs';
import { compareVersions } from './parts.mjs';
import { installationKind } from './hud-setup.mjs';
import { DEFAULT_SOURCE } from './source.mjs';

const target = process.argv[process.argv.indexOf('--target') + 1];
if (!process.argv.includes('--target') || !target) {
  console.error('update: --target is required');
  process.exitCode = 2;
} else {
  try {
    if (installationKind(target) !== 'managed') throw Error('Only installed customer projects can be refreshed. Source checkouts are updated with Git.');
    let kitRoot = fileURLToPath(new URL('..', import.meta.url));
    const version = await publishedVersion(DEFAULT_SOURCE);
    if (!version) throw Error('The published version could not be checked. Try again when connected.');
    if (installationKind(kitRoot) !== 'checkout' || compareVersions(version, localVersion(kitRoot)) > 0) {
      const entry = await fetchKit(version, DEFAULT_SOURCE);
      if (!entry) throw Error('The published kit could not be downloaded and verified.');
      kitRoot = dirname(dirname(entry));
    }
    const result = spawnSync(process.execPath, [join(kitRoot, 'scripts', 'sync.mjs'), '--target', target], { stdio: 'inherit' });
    if (result.error) throw result.error;
    process.exitCode = result.status ?? 1;
  } catch (error) {
    console.error(`update: ${error.message}`);
    process.exitCode = 1;
  }
}
