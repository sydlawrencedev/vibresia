#!/usr/bin/env node
/**
 * The crawler check.
 *
 * **A CDN setting can be turned back on by a click, and nothing in the
 * repository would notice.** The site can serve a perfect robots.txt saying
 * `Allow: /` and still refuse every AI crawler at the edge with a 403, which
 * is what happened to Luros until 10 November 2026.
 *
 * This checks the live site with the user agent strings the crawlers
 * actually send. It is not a unit test and it is not in the hermetic suite:
 * it reaches the network, and a test that needs the network is a test that
 * fails for reasons that have nothing to do with the code.
 *
 * Usage:
 *   node docs/ops/seo/pulse/crawler-check.js
 *   node docs/ops/seo/pulse/crawler-check.js --site https://luros.app
 *
 * It exits 0 when every crawler that matters is getting the page and
 * Cloudflare is not prepending its block. It exits 1 when it is not, and it
 * says which check failed.
 */

const args = process.argv.slice(2);
let site = 'https://luros.app';
for (let i = 0; i < args.length; i += 1) {
  if (args[i] === '--site' && args[i + 1]) site = args[i + 1];
  else if (args[i].startsWith('--site=')) site = args[i].slice('--site='.length);
}
site = site.replace(/\/+$/, '');

/**
 * The crawlers that build what a model knows.
 *
 * **The published user agent strings, not the names.** Cloudflare matches
 * the canonical string, so a bare `curl -A "GPTBot"` returns 200 while the
 * real GPTBot is refused. A check that sends the bare token always passes
 * and therefore never finds anything.
 */
const MUST_READ = [
  { name: 'ClaudeBot', ua: 'Mozilla/5.0 (compatible; ClaudeBot/1.0; +claudebot@anthropic.com)' },
  { name: 'GPTBot', ua: 'Mozilla/5.0 AppleWebKit/537.36 (KHTML, like Gecko; compatible; GPTBot/1.0; +https://openai.com/gptbot)' },
  { name: 'PerplexityBot', ua: 'Mozilla/5.0 (compatible; PerplexityBot/1.0; +https://perplexity.ai/perplexitybot)' },
  { name: 'CCBot', ua: 'Mozilla/5.0 (compatible; CCBot/2.0; +https://commoncrawl.org/faq/)' },
];

/**
 * The user-triggered agents. They fetch a page to answer a question and link
 * it, so they are the ones that produce citations.
 */
const SHOULD_READ = [
  { name: 'OAI-SearchBot', ua: 'OAI-SearchBot/1.0' },
  { name: 'ChatGPT-User', ua: 'ChatGPT-User/1.0' },
  { name: 'Claude-SearchBot', ua: 'Claude-SearchBot/1.0' },
  { name: 'Claude-User', ua: 'Claude-User/1.0' },
  { name: 'Perplexity-User', ua: 'Perplexity-User/1.0' },
];

/**
 * The training crawlers. The site's own robots.txt disallows them, so a
 * 403 is the intended answer and a 200 is not a failure — it means the edge
 * is not enforcing and the file is only advice. It is reported, not judged.
 */
const TRAINING = [
  { name: 'anthropic-ai', ua: 'anthropic-ai' },
  { name: 'Amazonbot', ua: 'Amazonbot' },
  { name: 'Bytespider', ua: 'Bytespider' },
  { name: 'cohere-ai', ua: 'cohere-ai' },
];

async function status(ua, path = '/llms.txt') {
  try {
    const response = await fetch(`${site}${path}`, {
      headers: { 'user-agent': ua },
      signal: AbortSignal.timeout(20000),
    });
    return response.status;
  } catch (err) {
    return `error: ${err.message}`;
  }
}

async function managedBlockCount() {
  try {
    const response = await fetch(`${site}/robots.txt`, { signal: AbortSignal.timeout(20000) });
    const text = await response.text();
    return (text.match(/BEGIN Cloudflare Managed content/g) ?? []).length;
  } catch {
    return -1;
  }
}

const failures = [];

console.log(`crawler check: ${site}\n`);

for (const crawler of MUST_READ) {
  const code = await status(crawler.ua);
  const ok = code === 200;
  if (!ok) failures.push(`${crawler.name} answered ${code}, not 200`);
  console.log(`  ${ok ? '✓' : '✗'} ${crawler.name.padEnd(16)} ${code}`);
}

for (const crawler of SHOULD_READ) {
  const code = await status(crawler.ua);
  const ok = code === 200;
  if (!ok) failures.push(`${crawler.name} answered ${code}, not 200`);
  console.log(`  ${ok ? '✓' : '✗'} ${crawler.name.padEnd(16)} ${code}`);
}

console.log('\n  The training crawlers. The site disallows them, so 403 is the');
console.log('  intended answer and 200 means the edge is not enforcing:'); 

for (const crawler of TRAINING) {
  const code = await status(crawler.ua);
  console.log(`    ${crawler.name.padEnd(16)} ${code}`);
}

const managed = await managedBlockCount();
console.log('\n  Cloudflare managed block in robots.txt:', managed);
if (managed > 0) {
  failures.push(`robots.txt carries ${managed} Cloudflare managed block(s), so the file contradicts itself`);
}
if (managed === -1) failures.push('robots.txt could not be read');

console.log('');
if (failures.length === 0) {
  console.log('crawler check: everything is open.');
  process.exit(0);
}

console.log('crawler check: it failed.');
for (const failure of failures) console.log(`  - ${failure}`);
console.log('');
console.log('  A 403 is a Cloudflare zone setting: AI Crawl Control, or the');
console.log('  managed robots.txt, or both. It is not a file in this');
console.log('  repository. See docs/cloudflare-ai-crawler-block.md.');
process.exit(1);
