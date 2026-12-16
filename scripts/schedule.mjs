/**
 * The routines' own schedule.
 *
 * **The kit ships seventeen routines with cadences and no way to start
 * them.** A customer who has installed Luros has seventeen crontab lines
 * or a seventeen-job workflow to write by hand, and nothing runs until
 * they do. This module is that work, done once: it reads the cadences
 * the kit already declares and writes the trigger.
 *
 * **The cadences are read from the kit's own cycle document, not copied
 * into this file.** `agents/_shared/CYCLE.md` carries the table, and
 * the kit changes it when a routine changes its own cadence. A copy
 * here would be right until the second release and quietly wrong after
 * it. A row marked *proposed* is a routine that states no cadence of its own,
 * so the kit does not pretend to have decided one; it comes back flagged, and
 * the person chooses. None is proposed today: every routine states its cadence.
 *
 * **Seventeen routines at the same minute is a thundering herd.** The
 * harness is launched seventeen times at once, the machine spends its
 * morning starting agents rather than running them, and a routine that
 * overruns collides with the one after it. So each routine gets its own
 * minute, and the minute is stable across machines and across runs, so
 * the schedule does not shuffle under the person and two projects do
 * not fight over the same slot.
 *
 * **Nothing is written by reading.** This module says what the file
 * would be; the command and the desktop app both show it to a person
 * before anything reaches the disk.
 */

import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { harnessByName } from './harnesses.mjs';

/** The document the cadences live in. */
export const CYCLE_FILE = join('agents', '_shared', 'CYCLE.md');

/**
 * The cron expression for a cadence.
 *
 * **The shape of the schedule is the kit's.** The day, the week and the
 * month come from the cadence; the minute is spread afterwards so no
 * two routines land on the same one.
 */
export function cronFor(cadence) {
  switch (cadence) {
    case 'daily': return '17 2 * * *';
    case 'twice a week': return '23 2 * * 2,5';
    // Monday is the shape; `readCadences` moves each weekly routine onto
    // its own night of the week.
    case 'weekly': return '41 3 * * 1';
    // **Not `*/2 * 1`.** Cron ORs the day-of-month and the day-of-week
    // when both are set, so that would fire every odd day AND every
    // Monday. The 1st and the 15th is the nearest honest fortnight.
    case 'fortnightly': return '37 3 1,15 * *';
    case 'monthly': return '53 3 1 * *';
    case 'quarterly': return '59 3 1 */3 *';
    default: return null;
  }
}

/**
 * Every routine's cadence, read from the kit's cycle document.
 *
 * **Only a backticked name is a routine.** The table's own header and
 * its rule are not routines, and neither is the first cell of any other
 * table in the document. A name that reads as a slug is not enough; a
 * name the document put in code formatting is.
 */
export function readCadences(kitRoot) {
  const file = join(kitRoot, CYCLE_FILE);
  let text = '';
  try {
    text = readFileSync(file, 'utf8');
  } catch {
    return [];
  }
  const rows = [];
  const seen = new Set();
  for (const line of text.split('\n')) {
    if (!line.trim().startsWith('|')) continue;
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    if (cells.length < 4) continue;
    const raw = cells[0];
    if (!raw.startsWith('`') || !raw.endsWith('`')) continue;
    const name = raw.slice(1, -1);
    if (!/^[a-z0-9-]+$/.test(name) || seen.has(name)) continue;
    seen.add(name);
    const cadence = cells[1].split(',')[0].trim().toLowerCase();
    const proposed = /proposed/i.test(cells[2]);
    // **A proposed cadence is the operator's to choose, so it is not
    // scheduled.** The cadence is kept so the person can see the
    // suggestion; the cron is withheld so nothing runs that nobody chose.
    rows.push({ routine: name, cadence, proposed, cron: proposed ? null : cronFor(cadence) });
  }
  return spread(rows);
}

/**
 * Gives each routine its own minute.
 *
 * **Unique across every routine, not only within a cadence.** Two
 * routines on different cadences can still land on the same day: a
 * weekly routine and a monthly one both fire on a Monday that is the
 * first. So the minute is assigned across the whole list.
 *
 * **Seven minutes apart, then nudged if it wraps.** The step is
 * coprime with sixty, so the first fifteen never repeat, and the nudge
 * catches the wrap for the sixteenth onwards.
 */
function spread(rows) {
  const scheduled = rows
    .filter((row) => row.cron)
    .sort((a, b) => a.routine.localeCompare(b.routine));
  const used = new Set();
  let weekly = 0;
  scheduled.forEach((row, index) => {
    const [minute, hour, dom, month, dow] = row.cron.split(' ');
    let candidate = (Number(minute) + index * 7) % 60;
    while (used.has(candidate)) candidate = (candidate + 1) % 60;
    used.add(candidate);
    // **A week has seven nights, not one.** Sixteen weekly routines on a
    // Monday is a Monday the machine spends running agents and a Tuesday
    // to Sunday that nothing happens on, and the person reads sixteen
    // reports at once. So the weekly routines take turns round the week,
    // Monday first, in the same stable order the minutes use.
    const day = row.cadence === 'weekly' ? String(WEEK_ORDER[weekly++ % WEEK_ORDER.length]) : dow;
    row.cron = `${candidate} ${hour} ${dom} ${month} ${day}`;
  });
  return rows;
}

/** The nights the weekly routines take turns on: Monday to Sunday, in cron's numbering. */
export const WEEK_ORDER = [1, 2, 3, 4, 5, 6, 0];

const DAY_NUMBERS = { sun: 0, mon: 1, tue: 2, wed: 3, thu: 4, fri: 5, sat: 6 };

/**
 * The days the person chose for the weekly routines, in cron's numbering.
 *
 * **The spread is the kit's default, not the person's rule.** Somebody
 * who reads their reports once a week may want every weekly routine on
 * the night before, and somebody else wants them spread. The project's
 * `weekly_days` says which: a list of days (`["mon"]`, `["mon","thu"]`),
 * or `"spread"` for the default. Anything it cannot read is the default,
 * so a typo never leaves a routine with no day.
 *
 * @param {unknown} value `["mon","wed"]`, `"mon,wed"`, `"spread"` or nothing
 * @returns {number[]|null} the days, Monday first; null for the default spread
 */
export function parseWeeklyDays(value) {
  if (value === undefined || value === null) return null;
  const list = Array.isArray(value) ? value : String(value).split(',');
  const words = list.map((entry) => String(entry).trim().toLowerCase()).filter(Boolean);
  if (words.length === 0 || words.includes('spread')) return null;
  const days = [];
  for (const word of words) {
    const day = /^[0-7]$/.test(word) ? Number(word) % 7 : DAY_NUMBERS[word.slice(0, 3)];
    if (day === undefined) return null;
    if (!days.includes(day)) days.push(day);
  }
  return WEEK_ORDER.filter((day) => days.includes(day));
}

/**
 * Puts the weekly routines on the person's days.
 *
 * The routines take turns over the chosen days in name order, so one day
 * means all of them on that night, and two days means half on each. Every
 * other cadence keeps its own cron. With no choice, the rows are unchanged.
 *
 * @param {Array<{routine: string, cadence: string|null, cron: string|null}>} rows the routines
 * @param {number[]|null} days the days from `parseWeeklyDays`
 * @returns {Array<object>} new rows, with the weekly crons moved
 */
export function applyWeeklyDays(rows, days) {
  if (!days || days.length === 0) return rows;
  const weekly = rows
    .filter((row) => row.cadence === 'weekly' && typeof row.cron === 'string')
    .map((row) => row.routine)
    .sort((a, b) => a.localeCompare(b));
  return rows.map((row) => {
    const turn = weekly.indexOf(row.routine);
    if (turn === -1) return row;
    const fields = row.cron.split(' ');
    fields[4] = String(days[turn % days.length]);
    return { ...row, cron: fields.join(' ') };
  });
}

/** The project's choice of days for its weekly routines, from its own settings. */
export function readWeeklyDays(projectRoot) {
  try {
    const config = JSON.parse(readFileSync(join(projectRoot, '.agents', 'project.config.json'), 'utf8'));
    return parseWeeklyDays(config?.weekly_days);
  } catch {
    return null;
  }
}

/**
 * The command that starts a routine, with no one at the keyboard.
 *
 * **The harness the customer uses, not one the kit invents.** The same
 * headless form the kit's own harness table uses for Claude Code:
 * `--print` runs one prompt and exits, with the write tools a routine
 * needs allowed up front, because nobody is there to approve a prompt.
 * Called with no project it is the bare command, which is what the
 * terminal and the tests read.
 */
export function commandFor(routine, { owner, project = null, model = null, harness = 'claude' } = {}) {
  // **Always as the routine's owner, never a default.** The agent's file sets
  // the remit, the voice and the permission boundary of the run, so a routine run
  // as the wrong agent runs with the wrong ones. With no owner there is nothing
  // right to fall back to, so it is an error and not a guess. The name ends up in
  // a shell command, so it has to be a plain agent key.
  if (typeof owner !== 'string' || !SAFE_AGENT.test(owner)) {
    throw new Error(`The routine "${routine}" has no valid owner to run as (got ${JSON.stringify(owner)}).`);
  }
  const prompt = `Run routines/${routine}.md`;
  // **A model only when the project mapped one, and only a safe one.** The kit
  // names a tier and never a model; the project says what the tier means. A
  // value that is not a plain model name is left out, because it ends up in a
  // shell command.
  const safe = model !== null && SAFE_MODEL.test(model) ? model : null;
  if (harness === 'opencode') {
    // **No `--auto`.** It approves every permission that is not denied, which
    // would answer the `ask` gates the kit's permissions rely on. A run that
    // reaches one is stopped, which is the review the gate is for.
    return `opencode run --agent ${owner}${safe ? ` --model ${safe}` : ''} "${prompt}"`;
  }
  if (harness === 'codex') {
    // **The kit's own unattended Codex command, not a second one.** The sandbox
    // and the approval policy are on the command (`harnesses.mjs` says why), and
    // the schedule adds only the model. Never `danger-full-access`.
    const argv = harnessByName('codex').command(owner, prompt, { write: true });
    if (safe) argv.splice(argv.indexOf('exec') + 1, 0, '-m', safe);
    return argv.map((word) => (/^[A-Za-z0-9._/=:@-]+$/.test(word) ? word : `"${word}"`)).join(' ');
  }
  const flag = safe ? ` --model ${safe}` : '';
  if (!project) return `claude --agent ${owner} --print "${prompt}"${flag}`;
  return `claude --agent ${owner} --print "${prompt}"${flag} --allowedTools "${toolsFor(routine)}"`;
}

/**
 * The tools every scheduled run may use without asking.
 *
 * **The writing tools, the test commands and the kit check, and nothing that
 * runs arbitrary code.** `node`, `bash`, `sh`, `python3` and `curl` used to be
 * here for every routine, which handed 29 unattended routines a way to run any
 * program on the machine. A routine that runs the project's own scripts is
 * granted those scripts by name in `ROUTINE_COMMANDS`, because a routine that
 * is refused its crawler check or its Search Console export reports "not
 * measured" on the day it was supposed to measure, and a routine that was
 * never going to run `curl` has no business holding it.
 *
 * **The shell list is narrow on purpose.** A bare `Bash` would pre-approve
 * every command, and the kit's own permission model says publishing is a
 * category that waits for a person. So the list names the commands a routine
 * runs to read and to prepare work, and leaves everything else to the
 * project's own settings — which put `Bash` in `ask`, so a command nobody
 * named is a question nobody is there to answer, and the run stops there.
 *
 * **The test commands are on it because a routine that tests a fix has to
 * run the tests.** `dogfood-testing` is the routine that walks the app and
 * finds what is broken, and a test it cannot run is a defect it cannot
 * confirm. The dependency audit is on it for the same reason: a routine
 * that cannot run it reports "not run", which is not the same as clean.
 * The publish commands are not on it: `npm publish`, `gh release`
 * and `wrangler deploy` put something in front of people, and that is the
 * category that waits for a person.
 */
export const BASE_TOOLS = [
  'Read', 'Grep', 'Glob', 'Edit', 'Write',
  'Bash(npm test*)',
  'Bash(npm run test:*)',
  'Bash(npm run lint*)',
  'Bash(npm audit*)',
  // **The kit's own check and sync.** Every run reads GROUND_RULES.md, which
  // asks it to bring the project up to date with the installed kit before the
  // first step. `luros update` is deliberately absent: it asks before it
  // downloads, and a person owns that decision.
  'Bash(luros status:*)',
  'Bash(luros sync:*)',
];

/**
 * The commands each routine may run without asking.
 *
 * **A wildcard is not a permission.** `Bash(gh:*)` and `Bash(git:*)` were
 * on every one of the 29 routines, and they granted `gh secret set`,
 * `gh release create`, `git push`, `git reset --hard`, `git clean -fdx`
 * and `git config` to all of them. **The permission is the boundary, and a
 * wildcard is not one**: it hands a routine every command a program can
 * take, and the routine's own prose is a request rather than a fact.
 *
 * **So every command is named.** A routine gets the commands its own file
 * names and no others, and a routine that wants one it does not have asks
 * for it in the project's settings, where a person reads it.
 *
 * **The list is per routine, because the routines are not the same.** The
 * weekly audit merges a pull request and the issue triage closes an issue,
 * and neither of them does the other's work. One list for all of them gave
 * both to both.
 *
 * **The `git -C` form is its own entry.** `git -C <path> log` is a
 * different command text from `git log`, and a permission rule matches the
 * text. The rules for it carry a wildcard where the path is, and the
 * harness warns about that, because it cannot know that the only thing
 * that can sit between `git` and the subcommand is `-C`, which takes a
 * directory and not an option. **The rule is still narrow**: `git -c` is a
 * different flag and is not granted, and a rule for `git -C` cannot reach
 * `git push`, because `push` is not one of the subcommands named here.
 */
/**
 * The commands every routine needs to ship its work.
 *
 * **Every routine ends in a pull request**, so every routine needs the same
 * small set of git and `gh` commands. They are named one at a time for the
 * same reason as the rest: `git push` is a boundary, not a convenience, and
 * a wildcard would also grant `git reset --hard` and `gh secret set`.
 */
const SHIPPING_COMMANDS = [
  'git rev-parse', 'git status', 'git symbolic-ref', 'git switch',
  'git add', 'git diff', 'git commit', 'git push', 'git fetch',
  'git branch', 'gh pr create', 'gh pr view',
];

/**
 * The programs a routine runs that are not git and not `gh`.
 *
 * **Each entry is a command the routine's own file names.** `tests/schedule.test.mjs`
 * reads every routine and fails when a routine names a `node`, `bash` or
 * `curl` command that is not here, and when a routine is granted one it does
 * not name.
 *
 * **`node -e` is the one broad grant, and four routines hold it.** They pipe a
 * JSON response through a one-line parser, which is inline code by nature. It
 * is named per routine so that the other 25 do not have it.
 *
 * **The operations directory is a wildcard, because it is the project's own
 * answer.** The kit's default is `ops`, and a project that chose another
 * folder still gets its own helper, and not a helper from anywhere else:
 * the pattern ends in the helper's own path.
 */
const SCRIPT_RULES = {
  'agent-surface-check': ['node scripts/check-store-listings.mjs'],
  'ai-visibility-check': ['node scripts/assistant-browser.mjs', 'node scripts/clean-session.mjs'],
  'conversion-rate-optimisation': ['node -e'],
  'creative-queue': ['node scripts/check-campaign-book.mjs'],
  'gsc-keyword-harvesting': [
    'node */seo/pulse/gsc-export.js', 'node scripts/gsc-warehouse.mjs', 'node scripts/check-landing.js',
    'bash */seo/pulse/git-ship.sh', 'bash scripts/locked-routes.sh', 'node -e', 'curl',
  ],
  'internal-linking': ['node */seo/pulse/gsc-export.js', 'bash */seo/pulse/locked-routes.sh'],
  'organic-conversion-review': ['node */seo/pulse/gsc-export.js', 'node scripts/check-serp-gate.mjs'],
  'original-statistics': ['node scripts/clean-session.mjs'],
  'paid-media-review': ['node scripts/ads-record.mjs'],
  'posthog-error-check': ['node */seo/pulse/crawler-check.js', 'node -e', 'curl'],
  'security-advisory-check': ['node -e', 'node --version', 'curl'],
  'seo-audit': [
    'node */seo/pulse/gsc-export.js', 'node scripts/seo-crawl.mjs', 'node scripts/check-serp-gate.mjs',
    'node scripts/blue-ocean.mjs', 'bash scripts/locked-routes.sh', 'curl',
  ],
  'video-pipeline': ['node scripts/check-campaign-book.mjs'],
};

const ROUTINE_COMMANDS = {
  'fact-routing': ['git grep'],
  'github-issue-triage': [
    'gh issue list', 'gh issue comment', 'gh issue close', 'gh pr create',
    'git -C log', 'git -C status', 'git -C grep', 'git -C fetch', 'git -C checkout -b',
  ],
  'gsc-keyword-harvesting': ['git log', 'git fetch', 'git -C status'],
  'internal-linking': ['git -C log'],
  'ongoing-market-scanner': ['git grep'],
  'posthog-error-check': ['git rev-list', 'git merge-base'],
  'seo-audit': ['git log'],
  'security-advisory-check': [
    'gh issue create', 'gh label create',
    'git grep', 'git log', 'git check-ignore', 'git ls-files',
  ],
};

/**
 * One command, as the rule that grants it.
 *
 * **`gh pr create` is `Bash(gh pr create:*)`.** The harness matches the
 * text up to the subcommand, and `gh` takes no option before it, so the
 * rule is exact: it grants `gh pr create` and nothing else, and `gh
 * secret set` is not on any routine's list.
 *
 * **`git log` is `Bash(git log:*)`, and `git -C log` is
 * `Bash(git -C * log *)`.** The `-C` form carries a wildcard where the
 * path is, and the harness warns about a wildcard in that position. The
 * warning is about a git option such as `-c` or `--exec-path` being
 * inserted where the harness expects a path: `-C` takes the directory, and
 * `-c` is a different flag that this rule does not match.
 */
function toolRule(command) {
  const withDirectory = command.match(/^git -C (.+)$/);
  if (withDirectory) return `Bash(git -C * ${withDirectory[1]} *)`;
  if (command.startsWith('gh ') || command.startsWith('git ')) return `Bash(${command}:*)`;
  return null;
}

/**
 * One script command, as the rule that grants it.
 *
 * **The rule ends at the script's own path.** `node scripts/seo-crawl.mjs`
 * grants that script and its arguments, and not `node` with some other file.
 * `curl` has no subcommand to name, so it is granted as the program.
 */
function scriptRule(command) {
  if (command === 'node --version') return 'Bash(node --version)';
  return `Bash(${command}:*)`;
}

/**
 * The tools one routine may use without asking.
 *
 * **A routine that is not in the table gets the base list and nothing
 * else.** Most of the kit's routines read and write and run the
 * project's own scripts, and touch neither GitHub nor the repository
 * history, and they should not be able to.
 */
export function toolsFor(routine) {
  const commands = [...SHIPPING_COMMANDS, ...(ROUTINE_COMMANDS[routine] ?? [])];
  const rules = [...new Set(commands)].map(toolRule).filter(Boolean);
  const scripts = [...new Set(SCRIPT_RULES[routine] ?? [])].map(scriptRule);
  return [...BASE_TOOLS, ...rules, ...scripts].join(' ');
}

/**
 * The harnesses the schedule can run a routine on.
 *
 * **Only the harnesses whose unattended boundary the kit sets.** A scheduled run
 * is headless: nobody is there to answer a prompt, so the boundary has to be
 * on the command or in the project's settings. Claude Code and OpenCode have
 * the permission settings `governance-harness.mjs` writes. Codex has its
 * sandbox and approval policy on the command, which `harnesses.mjs` sets to
 * `workspace-write` and `never`. The others either have no unattended write
 * command in the kit, or (Copilot) one that allows every tool. `docs/harnesses.md`
 * has the flags they would need.
 */
export const SCHEDULE_HARNESSES = ['claude', 'opencode', 'codex'];

/** The harness a project schedules on: its own choice, and Claude Code if it made none. */
export function readScheduleHarness(projectRoot) {
  if (!projectRoot) return 'claude';
  try {
    const config = JSON.parse(readFileSync(join(projectRoot, '.agents', 'project.config.json'), 'utf8'));
    return SCHEDULE_HARNESSES.includes(config?.schedule_harness) ? config.schedule_harness : 'claude';
  } catch {
    return 'claude';
  }
}

/** An agent key a shell can carry as one word. */
export const SAFE_AGENT = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** A model name a shell can carry as one word. */
export const SAFE_MODEL = /^[A-Za-z0-9][A-Za-z0-9._:/@-]{0,99}$/;

/**
 * The tier each routine declares, from the kit's manifest.
 *
 * A routine that declares none is `standard`, which means the harness's own
 * default: nothing is added to its command.
 */
export function readTiers(kitRoot) {
  try {
    const manifest = JSON.parse(readFileSync(join(kitRoot, 'manifest.json'), 'utf8'));
    return new Map(Object.values(manifest.parts ?? {})
      .filter((part) => part.kind === 'routine')
      .map((part) => [part.name, part.model_tier ?? 'standard']));
  } catch {
    return new Map();
  }
}

/**
 * The agent each routine runs as, from the kit's manifest.
 *
 * Unlike a tier there is no default: a routine with no owner is absent from
 * the map, and `commandFor` refuses to build a command for it.
 */
export function readOwners(kitRoot) {
  try {
    const manifest = JSON.parse(readFileSync(join(kitRoot, 'manifest.json'), 'utf8'));
    return new Map(Object.values(manifest.parts ?? {})
      .filter((part) => part.kind === 'routine' && typeof part.owner === 'string')
      .map((part) => [part.name, part.owner]));
  } catch {
    return new Map();
  }
}

/**
 * What each tier means in this project, for the harness the schedule runs.
 *
 * It is the project's own answer, in `model_tiers` in its config, so the kit
 * never names a model. No config, or no entry for the tier, is no model.
 */
export function readTierModels(projectRoot, harness = 'claude') {
  if (!projectRoot) return {};
  try {
    const config = JSON.parse(readFileSync(join(projectRoot, '.agents', 'project.config.json'), 'utf8'));
    const mapped = config?.model_tiers?.[harness];
    return mapped && typeof mapped === 'object' ? mapped : {};
  } catch {
    return {};
  }
}

/** Single-quotes a value for a shell, and escapes `%`, which cron reads as a newline. */
export function shellQuote(value) {
  return `'${String(value).replace(/'/g, `'\\''`)}'`.replace(/%/g, '\\%');
}

/** The directories a cron job needs on its PATH to find `claude` and `node`. */
export const CRON_PATH = '$HOME/.local/bin:$HOME/.claude/local:/opt/homebrew/bin:/usr/local/bin:/usr/bin:/bin';

/**
 * One full crontab command: into the project, with a PATH, headless, logged.
 *
 * **Cron starts with an empty environment and no terminal.** Without
 * `cd` the routine runs in the home directory, without PATH `claude` is
 * not found, and without a log file a failure is invisible.
 */
export function cronCommand(routine, project, owner, model = null, harness = 'claude') {
  const log = `${project}/.luros/logs/${routine}.log`;
  return [
    `cd ${shellQuote(project)}`,
    `mkdir -p ${shellQuote(`${project}/.luros/logs`)}`,
    `export PATH="${harness === 'opencode' ? `$HOME/.opencode/bin:${CRON_PATH}` : CRON_PATH}"`,
    `${commandFor(routine, { owner, project, model, harness })} >> ${shellQuote(log)} 2>&1`,
  ].join(' && ');
}

/** The crontab the project's routines would need. Proposed routines are not in it. */
export function cronPlan(kitRoot, projectRoot = null) {
  const tiers = readTiers(kitRoot);
  const owners = readOwners(kitRoot);
  const harness = readScheduleHarness(projectRoot);
  const models = readTierModels(projectRoot, harness);
  return readCadences(kitRoot)
    .filter((row) => row.cron)
    .map((row) => {
      const tier = tiers.get(row.routine) ?? 'standard';
      const owner = owners.get(row.routine);
      const model = models[tier] ?? null;
      return {
        routine: row.routine,
        cron: row.cron,
        tier,
        owner,
        command: projectRoot
          ? cronCommand(row.routine, projectRoot, owner, model, harness)
          : commandFor(row.routine, { owner, harness }),
      };
    });
}

/**
 * The GitHub Actions workflow the project's routines would need.
 *
 * **One workflow, not seventeen.** A workflow per routine is seventeen cron
 * entries, seventeen sets of credentials and seventeen places for a
 * permission to be wrong. One workflow runs the same command the cron
 * line runs, and it is one file the person can read.
 */
export function workflowPlan(kitRoot) {
  const rows = readCadences(kitRoot).filter((row) => row.cron);
  if (rows.length === 0) return null;
  const schedules = [...new Set(rows.map((row) => row.cron))];
  return {
    name: 'luros',
    schedule: schedules,
    routines: rows.map((row) => row.routine),
    yaml: workflowYaml(rows),
  };
}

/**
 * The workflow, as YAML.
 *
 * **A schedule entry is `- cron: "..."` and nothing else.** That is the
 * shape GitHub documents, and a routine's name in the same mapping is a
 * key GitHub does not read. The name is kept beside the cron as a
 * comment, so the file still reads as one entry per routine.
 *
 * **The workflow is told which routine fired it by the cron.** GitHub
 * hands a workflow the cron string that triggered it and nothing else,
 * so the mapping from cron to routine is in the file. Without it the
 * workflow cannot say which routine it is for, and a step that asks a
 * matrix that is not there asks for nothing.
 */
function workflowYaml(rows) {
  const entries = rows
    .map((row) => `          # ${row.routine}\n          - cron: "${row.cron}"`)
    .join('\n');
  const byCron = rows
    .map((row) => `              "${row.cron}": "${row.routine}"`)
    .join(',\n');
  return `name: Luros

# **This file was written by \`luros schedule\`.**
#
# The cadences come from the kit's own cycle document, so they are the
# kit's cadences and not a copy of them. Change the kit, run the
# command again, and this file follows.

on:
  schedule:
${entries}
  workflow_dispatch:
    inputs:
      routine:
        description: 'Routine name to run on demand'
        required: false
        type: string

permissions:
  contents: write
  pull-requests: write

jobs:
  routines:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: '24'
      - name: Find the routine
        # **The cron is the only thing GitHub hands a workflow**, so the
        # routine is looked up from it. A workflow that cannot say which
        # routine it is for cannot run one.
        id: routine
        env:
          SCHEDULE: \${{ github.event.schedule }}
          DISPATCH_ROUTINE: \${{ inputs.routine }}
          BY_CRON: |
            {
${byCron}
            }
        run: |
          set -euo pipefail
          name="$DISPATCH_ROUTINE"
          if [ -z "$name" ]; then
            name="$(node -e 'const byCron = JSON.parse(process.env.BY_CRON); process.stdout.write(byCron[process.env.SCHEDULE] ?? "")')"
          fi
          if [ -z "$name" ]; then
            echo "no routine in this kit has the cron $SCHEDULE."
            echo "the kit's routines are:"
            node -e 'const byCron = JSON.parse(process.env.BY_CRON); for (const [cron, routine] of Object.entries(byCron)) console.log("  " + cron + "  " + routine)'
            exit 1
          fi
          echo "name=$name" >> "$GITHUB_OUTPUT"
      - name: Run the routine
        env:
          LUROS_ROUTINE: \${{ steps.routine.outputs.name }}
          LUROS_CLIENT: \${{ vars.LUROS_CLIENT || 'claude' }}
        run: |
          set -euo pipefail
          node scripts/run-served-routine.mjs --routine "$LUROS_ROUTINE" --client "$LUROS_CLIENT"
`;
}

/**
 * Where a trigger file goes, and what it would say.
 *
 * **Two places, and they are the two the kit documents.** A crontab the
 * person can read and a workflow the repository can run.
 */
export function scheduleFile(projectRoot, kind, kitRoot) {
  if (kind === 'cron') {
    const rows = cronPlan(kitRoot, projectRoot);
    const body = ['# Luros routines. Written by `luros schedule`.', ''];
    for (const row of rows) body.push(`${row.cron} ${row.command}`);
    return {
      kind,
      path: join(projectRoot, '.luros', 'crontab'),
      content: `${body.join('\n')}\n`,
    };
  }
  if (kind === 'github-actions') {
    const plan = workflowPlan(kitRoot);
    if (!plan) return null;
    return {
      kind,
      path: join(projectRoot, '.github', 'workflows', 'luros.yml'),
      content: plan.yaml,
    };
  }
  return null;
}

/** Both kinds of trigger, for a project. */
export function schedulePlan(kitRoot) {
  return {
    cadences: readCadences(kitRoot),
    cron: cronPlan(kitRoot),
    workflow: workflowPlan(kitRoot),
  };
}

/**
 * Writes a trigger file.
 *
 * **The caller has already asked.** This function writes; it does not
 * decide. The command shows the file first and asks, and the desktop
 * app shows it in a dialog and asks, and both of them call this.
 */
export function writeTrigger(projectRoot, kind, kitRoot) {
  const plan = scheduleFile(projectRoot, kind, kitRoot);
  if (!plan) return null;
  mkdirSync(dirname(plan.path), { recursive: true });
  writeFileSync(plan.path, plan.content);
  return plan;
}

/** Whether a project already has a trigger of this kind. */
export function triggerPath(projectRoot, kind) {
  if (kind === 'cron') return join(projectRoot, '.luros', 'crontab');
  if (kind === 'github-actions') return join(projectRoot, '.github', 'workflows', 'luros.yml');
  return null;
}

export function hasTrigger(projectRoot, kind) {
  const path = triggerPath(projectRoot, kind);
  return path !== null && existsSync(path);
}
