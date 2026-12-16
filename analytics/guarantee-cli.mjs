/** Customer read-only tracking. Privileged credentials belong only to the Worker. */
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { readAnalyticsConfig } from './config.mjs';
import { readJson } from './ledger.mjs';
import { readAgreement } from './objectives.mjs';
import { importGuaranteeRefunds } from './guarantee-integrations.mjs';
import { trackGuarantees } from './guarantee-tracking.mjs';

export async function runGuaranteeTracking(project = process.cwd()) {
  const { dir, config } = readAnalyticsConfig(resolve(project));
  const agreement = readAgreement(dir);
  if (!agreement) return [];
  const options = readJson(join(dir, 'guarantee-config.json')) ?? {};
  let subscribedThrough = {};
  if (options.worker_url && process.env.LUROS_TENANT_TOKEN) {
    if (new URL(options.worker_url).protocol !== 'https:') throw new Error('billing evidence requires HTTPS');
    const headers = { 'x-luros-tenant-token': process.env.LUROS_TENANT_TOKEN };
    const response = await fetch(`${options.worker_url}/managed/guarantee/evidence`, { headers });
    if (!response.ok) throw new Error('managed billing evidence unavailable');
    const evidence = await response.json();
    if (evidence.payload.site !== agreement.context.site) throw new Error('billing site differs from agreement');
    for (const [module, record] of Object.entries(evidence.payload.modules)) {
      let covered = Date.parse(agreement.modules[module]?.target?.guarantee_start_at);
      for (const period of record.periods) if (Date.parse(period.from) <= covered) covered = Math.max(covered, Date.parse(period.to));
      if (Number.isFinite(covered)) subscribedThrough[module] = new Date(covered).toISOString();
    }
    const accounting = await fetch(`${options.worker_url}/managed/guarantee/accounting`, { headers });
    if (!accounting.ok) throw new Error('managed refund accounting unavailable');
    importGuaranteeRefunds({ project: resolve(project), dir, refunds: await accounting.json() });
  }
  return trackGuarantees({ project: resolve(project), dir, config, subscribedThrough, endpoints: options.endpoints });
}
if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  runGuaranteeTracking(process.argv[2]).then((reports) => process.stdout.write(`${JSON.stringify(reports, null, 2)}\n`)).catch((error) => { process.stderr.write(`${error.message}\n`); process.exitCode = 1; });
}
