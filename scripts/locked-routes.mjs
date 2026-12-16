#!/usr/bin/env node
/**
 * Runs scripts/locked-routes.sh, for a client that may run `node scripts/*` and
 * not `bash`. The routines' unattended Claude runs are allowed `Bash(node
 * scripts/*)` only, so the 7-day lock list is reached through this wrapper.
 * Arguments and output pass straight through.
 */
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const script = join(dirname(fileURLToPath(import.meta.url)), 'locked-routes.sh');
const result = spawnSync('bash', [script, ...process.argv.slice(2)], { stdio: 'inherit' });
process.exit(result.status ?? 1);
