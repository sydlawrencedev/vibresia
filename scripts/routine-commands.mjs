/**
 * The commands a routine may run without asking.
 *
 * **One table, and every reader of it reads the same one.** A routine's own
 * file names the commands it runs — `curl`, `bash scripts/locked-routes.sh`,
 * the Search Console exporter in the project's operations folder,
 * `python3.14 …` — and the runner that starts the routine has to hand it
 * exactly those. Two tables are how a routine ends up refused its own
 * script: the table that grants and the text that names have to be the same
 * list.
 *
 * **The table is per routine, because the routines are not the same.** The
 * weekly audit crawls the site and the issue triage closes an issue, and
 * neither of them does the other's work. One list for all of them gave both
 * to both.
 *
 * **A rule names the command, not the program.** `Bash(curl:*)` grants
 * `curl` and nothing else; `Bash(node:*)` would grant every program on the
 * machine, because `node -e` is code by nature and `node <path>` is a
 * script. The rule is built from the text the routine names, so a grant
 * that no longer matches the routine is a grant nobody reads.
 *
 * **A path in the rule is a real path.** Claude Code matches a rule by
 * prefix, and a `*` in the middle of a path is a wildcard that Claude Code
 * warns about because it widens the rule past what it looks like. So the
 * `{{ANSWER_OPS_DIR}}` in a routine's text is resolved to the project's own
 * operations directory before the rule is built, and the rule names the
 * script the project actually has.
 */

/**
 * The commands every routine needs to ship its work.
 *
 * **Every routine ends in a pull request**, so every routine needs the same
 * small set of git and `gh` commands. They are named one at a time for the
 * same reason as the rest: `git push` is a boundary, not a convenience, and
 * a wildcard would also grant `git reset --hard` and `gh secret set`.
 */
export const SHIPPING_COMMANDS = [
  'git rev-parse', 'git status', 'git symbolic-ref', 'git switch',
  'git add', 'git diff', 'git commit', 'git push', 'git fetch',
  'git branch', 'gh pr create', 'gh pr view',
];

/**
 * The commands each routine needs beyond the shipping ones.
 *
 * **Each entry is a command the routine's own file names.**
 */
export const ROUTINE_COMMANDS = {
  'fact-routing': ['git diff', 'git grep', 'git log'],
  'github-issue-triage': [
    'gh issue list', 'gh issue comment', 'gh issue close', 'gh pr create',
    'git -C log', 'git -C status', 'git -C grep', 'git -C fetch', 'git -C checkout -b',
  ],
  'gsc-keyword-harvesting': ['git log', 'git fetch', 'git -C status'],
  'internal-linking': ['git -C log'],
  'ongoing-market-scanner': ['git grep', 'git show'],
  'posthog-error-check': ['git rev-list', 'git merge-base'],
  'seo-audit': ['git log'],
  'security-advisory-check': [
    'gh issue create', 'gh label create',
    'git grep', 'git log', 'git check-ignore', 'git ls-files',
  ],
};

/**
 * The programs a routine runs that are not git and not `gh`.
 *
 * **Each entry is a command the routine's own file names.** The paths that
 * depend on the project carry the project's own answer, so the rule is built
 * from the path the project has.
 */
export const SCRIPT_RULES = {
  'agent-surface-check': ['node scripts/check-store-listings.mjs', 'node scripts/assistant-browser.mjs'],
  'ai-visibility-check': ['node scripts/assistant-browser.mjs', 'node scripts/clean-session.mjs'],
  'conversion-rate-optimisation': ['node -e'],
  'creative-queue': ['node scripts/check-campaign-book.mjs'],
  'customer-journey-review': ['node scripts/retention.mjs'],
  'gsc-keyword-harvesting': [
    'node {{ANSWER_OPS_DIR}}/seo/pulse/gsc-export.js', 'node scripts/gsc-warehouse.mjs', 'node scripts/check-landing.js',
    'bash {{ANSWER_OPS_DIR}}/seo/pulse/git-ship.sh', 'bash {{ANSWER_LOCKED_ROUTES_SCRIPT}}', 'node -e', 'curl',
  ],
  'internal-linking': ['node {{ANSWER_OPS_DIR}}/seo/pulse/gsc-export.js', 'bash {{ANSWER_OPS_DIR}}/seo/pulse/locked-routes.sh'],
  'ongoing-market-scanner': ['python3.14 scripts/last30days.py'],
  'organic-conversion-review': ['node {{ANSWER_OPS_DIR}}/seo/pulse/gsc-export.js', 'node scripts/check-serp-gate.mjs'],
  'original-statistics': ['node scripts/clean-session.mjs'],
  'paid-media-review': ['node scripts/ads-record.mjs'],
  'posthog-error-check': ['node {{ANSWER_OPS_DIR}}/seo/pulse/crawler-check.js', 'node -e', 'curl', "node <<'EOF'"],
  'security-advisory-check': ['node -e', 'node --version', 'curl'],
  'seo-audit': [
    'node {{ANSWER_OPS_DIR}}/seo/pulse/gsc-export.js', 'node scripts/seo-crawl.mjs', 'node scripts/check-serp-gate.mjs',
    'node scripts/blue-ocean.mjs', 'bash {{ANSWER_LOCKED_ROUTES_SCRIPT}}', 'curl',
    'xargs -P 16 -I{} curl',
  ],
  'video-pipeline': ['node scripts/check-campaign-book.mjs'],
};

/**
 * The kit's own defaults for the answers a command's path may name.
 *
 * **A path the project did not choose still has to be a path.** The runner is
 * installed on its own as well as with the kit, so it carries the few
 * defaults it needs rather than reading the kit's `config/`.
 */
export const COMMAND_ANSWER_DEFAULTS = Object.freeze({
  ops_dir: 'ops',
  locked_routes_script: 'scripts/locked-routes.sh',
});

/**
 * The `{{ANSWER_X}}` tokens in a piece of text.
 *
 * **The token's name is the answer's id.** `{{ANSWER_OPS_DIR}}` is the
 * `ops_dir` answer, and the routine's own questions declare the default for
 * it. A token with no answer anywhere is left alone: the routine reads the
 * project's setup, and a token that names the answer it is waiting for says
 * more than a guess would.
 *
 * @param {string} text the text to fill
 * @param {Record<string, string>} [answers] the project's recorded answers
 * @param {Record<string, string>} [defaults] the routine's own defaults
 * @returns {{text: string, unresolved: string[]}}
 */
export function fillAnswerTokens(text, answers = {}, defaults = {}) {
  const unresolved = [];
  const filled = String(text ?? '').replace(/\{\{ANSWER_([A-Z0-9_]+)\}\}/g, (whole, name) => {
    const id = name.toLowerCase();
    for (const candidate of [answers?.[id], defaults?.[id], COMMAND_ANSWER_DEFAULTS[id]]) {
      if (typeof candidate !== 'string' || candidate.trim() === '') continue;
      return candidate.trim();
    }
    unresolved.push(id);
    return whole;
  });
  return { text: filled, unresolved: [...new Set(unresolved)] };
}

/**
 * One command, as the rule that grants it.
 *
 * **`git -C <path> <sub>` is a rule of its own.** `git -C /path log` is a
 * different command text from `git log`, and a permission rule matches the
 * text. The rule for it carries a wildcard where the path is, so it grants
 * the subcommand and not the path.
 *
 * @param {string} command the command, with its `{{ANSWER_X}}` tokens filled
 * @returns {string|null} the rule, or null when the command is not one
 */
export function ruleFor(command) {
  const text = String(command ?? '').trim();
  if (text === '') return null;
  const withDirectory = text.match(/^git -C (.+)$/);
  if (withDirectory) return `Bash(git -C * ${withDirectory[1]} *)`;
  return `Bash(${text}:*)`;
}

/**
 * The rules one routine is granted, without asking.
 *
 * **The shipping commands, then the routine's own.** A routine that is not
 * in the table gets the shipping commands and nothing else, which is most
 * of them: most routines read and write and run the project's own scripts,
 * and touch neither GitHub nor the repository's history.
 *
 * @param {string} routine the routine's name
 * @param {object} [options]
 * @param {Record<string, string>} [options.answers] the project's recorded answers
 * @returns {string[]} the rules, in the order they were granted
 */
export function routineRules(routine, { answers = {} } = {}) {
  const commands = [...SHIPPING_COMMANDS, ...(ROUTINE_COMMANDS[routine] ?? [])];
  const scripts = SCRIPT_RULES[routine] ?? [];
  const rules = [];
  for (const command of [...commands, ...scripts]) {
    const filled = fillAnswerTokens(command, answers);
    // **A command whose path did not resolve is not granted.** A rule with
    // `{{ANSWER_X}}` in it matches no command at all, and a rule nobody can
    // read is a rule nobody trusts.
    if (filled.unresolved.length > 0) continue;
    const rule = ruleFor(filled.text);
    if (rule !== null && !rules.includes(rule)) rules.push(rule);
  }
  return rules;
}
