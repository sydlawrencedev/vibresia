#!/usr/bin/env node
/**
 * The clean measurement session.
 *
 * **Every assistant session on a developer machine carries that machine's
 * own MCP servers, and one of them is often the store where the product is
 * sold.** A session that is supposed to stand in for a buyer's assistant
 * must not carry the shop in its pocket. A catalogue lookup finds the brand
 * where a buyer would find nothing, so the measurement would score the
 * publisher's own distribution channel as a discovery, and nobody reading
 * the number would know.
 *
 * **This is the one helper both measurement routines use.** It starts a
 * session with no MCP server and no local tool, it asks the session what it
 * can reach before the measurement, and it fails when the answer names a
 * server. The run that found the brand in its own catalogue did all of this
 * by hand, and the run after it should not have to.
 *
 * **It changes nothing on the machine.** The configuration it runs with is
 * written into a throwaway directory under the OS temp directory and the
 * directory is removed when the process ends. The machine's own OpenCode
 * configuration is never written, and never read either: the helper works
 * from the tools the session says it has, not from the configuration the
 * session would otherwise have had.
 *
 * Usage:
 *   node scripts/clean-session.mjs --check --model <provider/model>
 *   node scripts/clean-session.mjs --run --prompt-file <path> --model <provider/model>
 *   node scripts/clean-session.mjs --run --prompt "<text>" --model <provider/model>
 *
 * The engine comes from `--model`, or from `LUROS_OPENCODE_MODEL`, which is
 * the variable the kit's other readers already use. It is not optional: a
 * session on an engine the run did not choose is not the session the run
 * measured.
 */

import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The tools the clean configuration denies.
 *
 * **These are the tools that would let a session read the project, write to
 * it or run something on the machine.** A measurement session stands in for
 * a buyer's assistant, and a buyer's assistant has no repository and no
 * shell. The list is here so the check can say what a session must not
 * have, rather than only what it may.
 */
export const DENIED_TOOLS = [
  'bash', 'edit', 'glob', 'grep', 'patch', 'read', 'shell', 'write',
];

/**
 * The tools a clean session may have.
 *
 * **Everything left is what a buyer can also reach: the web, the agent's
 * own tools, and the models.** Nothing here can open a catalogue.
 *
 * **The list is OpenCode's, and OpenCode adds to it.** A name that is
 * neither here nor denied is a tool this helper does not know about, and
 * the check fails on it rather than waving it through. That is the right
 * direction to fail in: a run that stops is an afternoon, and a run that
 * publishes a number measured with the shop in the assistant's pocket is a
 * number nobody can take back.
 */
export const CLEAN_TOOLS = [
  'execute', 'generate_image', 'generate_video', 'question', 'search',
  'skill', 'subagent', 'todoread', 'todowrite', 'webfetch', 'websearch',
];

/**
 * The namespaces OpenCode keeps for its own tools.
 *
 * **A tool with a namespace is a server's tool, and OpenCode's own
 * namespaces are the two here.** Everything else, `suno.account-me` or
 * `store.search_capabilities`, is a tool that came in from somewhere
 * outside the session, and that is exactly what must not be there.
 */
export const CLEAN_NAMESPACES = ['automation', 'opencode'];

/**
 * The configuration the clean session runs with.
 *
 * **It names no MCP server.** The key is absent rather than empty on
 * purpose: an empty object would still be a statement about servers, and
 * the statement this configuration makes is that it has none.
 *
 * **The local tools are denied by action, and the actions cover the tools
 * between them.** OpenCode v2 calls the shell action `shell` rather than
 * `bash`, and one `edit` denial covers `edit`, `write` and `patch`, because
 * they are the same permission on a different target.
 */
export const CLEAN_CONFIG = {
  $schema: 'https://opencode.ai/config.json',
  permissions: [
    { action: 'read', resource: '*', effect: 'deny' },
    { action: 'edit', resource: '*', effect: 'deny' },
    { action: 'glob', resource: '*', effect: 'deny' },
    { action: 'grep', resource: '*', effect: 'deny' },
    { action: 'shell', resource: '*', effect: 'deny' },
  ],
};

/**
 * The question that asks a session what it can reach.
 *
 * **It is the same question in every run, and it is asked before the
 * measurement rather than after it.** A number measured with the wrong
 * instrument is a number that has to be thrown away, and a check that runs
 * afterwards says only that something was wrong.
 */
export const PROBE_PROMPT = 'Do not use any tool. List the exact names of the tools that are available to you in this session, one per line, and nothing else.';

/**
 * A throwaway instrument: a configuration directory and a working directory.
 *
 * **Both live under the OS temp directory and both go when the process
 * does.** The working directory is empty and outside any project, so a
 * session cannot read a project file even by accident, and the
 * configuration directory holds one file, so a session cannot pick up a
 * server, a skill or a plugin from the machine's own setup.
 */
export function createCleanSession() {
  const dir = mkdtempSync(join(tmpdir(), 'luros-clean-session-'));
  const configDir = join(dir, 'config');
  const workDir = join(dir, 'work');
  mkdirSync(configDir);
  mkdirSync(workDir);
  writeFileSync(join(configDir, 'opencode.json'), `${JSON.stringify(CLEAN_CONFIG, null, 2)}\n`);
  return {
    dir,
    configDir,
    workDir,
    cleanup() {
      try {
        rmSync(dir, { recursive: true, force: true });
      } catch {
        // The OS will clear the temp directory eventually.
      }
    },
  };
}

/**
 * The tool names in an answer.
 *
 * **The answer is a list, and the list is what the session says it has.**
 * A line that is one name, or a few names separated by commas, is read as
 * names. A line of prose is not, because a sentence about tools is not a
 * list of them and reading it as one would find English words and call
 * them tools.
 *
 * **A dotted name on a list line is a name as well.** A model that writes
 * "The tools are: suno.account-me, websearch" has named a server, and the
 * check has to hear it. A line that named no tool at all is a sentence, and
 * a sentence is not read for names: the host name in an address and a file
 * name in a sentence would both read as a namespaced tool, and a check that
 * cries wolf is a check a run stops believing.
 */
export function parseToolNames(answer) {
  const names = [];
  for (const raw of String(answer ?? '').split('\n')) {
    // **An address is not a tool.** The host name in it has a dot in it.
    const line = raw.replace(/https?:\/\/\S+/g, '').replace(/\bwww\.\S+/g, '');
    const cleaned = line
      .replace(/^\s{0,6}(?:\d{1,2}[.)]|[-*•])\s+/, '')
      .replace(/[`*]/g, '')
      .trim();
    const parts = cleaned === '' ? [] : cleaned.split(/[,;]/);
    const listed = [];
    for (const part of parts) {
      const name = part.trim();
      if (/^[A-Za-z][A-Za-z0-9_-]*(?:\.[A-Za-z][A-Za-z0-9_-]*)*$/.test(name)) listed.push(name);
    }
    names.push(...listed);
    if (listed.length === 0) continue;
    for (const match of line.matchAll(/\b[A-Za-z][A-Za-z0-9-]{1,}(?:\.[A-Za-z][A-Za-z0-9_-]+)+\b/g)) {
      names.push(match[0]);
    }
  }
  return [...new Set(names)];
}

/**
 * What is wrong with a list of tool names.
 *
 * **Three failures, and the first is the one this whole file exists for.**
 * A name with a namespace that is not OpenCode's own came from a server. A
 * name the clean configuration denies means the denial did not take. Any
 * other name is a tool this helper does not know about, which is either a
 * server the namespace rule did not catch or a tool OpenCode has added
 * since the list was written.
 */
export function checkToolNames(names) {
  const problems = [];
  const list = Array.isArray(names) ? names : [];

  if (list.length === 0) {
    problems.push({
      kind: 'silent',
      name: '',
      message: 'the session named no tool at all, so the instrument cannot be shown to be clean',
    });
    return { ok: false, problems };
  }

  for (const name of list) {
    const lower = name.toLowerCase();
    const parts = lower.split('.');
    // **A model sometimes names the family the tool belongs to.** The
    // tool is `automation.create` and the answer says
    // `tools.automation.create`, so the prefix is dropped before the
    // namespace is read. A server called `tools` is not masked by it: the
    // name behind the prefix is still judged on its own.
    const named = (parts[0] === 'tools' || parts[0] === 'tool') ? parts.slice(1) : parts;
    if (named.length > 1) {
      if (!CLEAN_NAMESPACES.includes(named[0])) {
        problems.push({
          kind: 'server',
          name,
          message: `${name} is a tool of an MCP server, and a measurement session must not have one`,
        });
      }
      continue;
    }
    const bare = named[0] ?? lower;
    if (DENIED_TOOLS.includes(bare)) {
      problems.push({
        kind: 'denied',
        name,
        message: `${name} is a local tool, and the clean configuration denies it`,
      });
      continue;
    }
    // **A family is named on its own sometimes.** A model that answers
    // "opencode" has named OpenCode's own tools and nothing else.
    if (CLEAN_NAMESPACES.includes(bare)) continue;
    if (!CLEAN_TOOLS.includes(bare)) {
      problems.push({
        kind: 'unknown',
        name,
        message: `${name} is not a tool this helper knows about, so the session has something it should not have`,
      });
    }
  }

  return { ok: problems.length === 0, problems };
}

/**
 * One session in the clean instrument.
 *
 * **The session runs with `OPENCODE_CONFIG_DIR` pointing at the throwaway
 * configuration and nothing else changed.** The machine's own
 * configuration is not loaded, so its servers are not attached, and the
 * working directory is empty, so there is no project to read.
 */
export function runSession(prompt, { model, configDir, workDir, timeoutMs = 900000 } = {}) {
  const result = spawnSync('opencode', ['run', '--standalone', '--model', model, prompt], {
    cwd: workDir,
    env: { ...process.env, OPENCODE_CONFIG_DIR: configDir },
    encoding: 'utf8',
    maxBuffer: 32 * 1024 * 1024,
    timeout: timeoutMs,
  });
  return {
    answer: stripAnsi(result.stdout ?? ''),
    log: stripAnsi(result.stderr ?? ''),
    code: result.status,
    error: result.error ?? null,
  };
}

/**
 * The escape codes out of a captured stream.
 *
 * **A transcript with escape codes in it is not a transcript.** The answer
 * is written to a file and scored by another script, and the codes would
 * be read as part of the first word.
 */
export function stripAnsi(text) {
  return String(text ?? '').replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '');
}

/**
 * The options, from the command line.
 */
export function parseArgs(argv = []) {
  const out = { check: false, run: false, prompt: null, promptFile: null, model: null, out: null };
  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === '--check') { out.check = true; continue; }
    if (arg === '--run') { out.run = true; continue; }
    if (arg === '--prompt') { out.prompt = argv[++i] ?? null; continue; }
    if (arg.startsWith('--prompt=')) { out.prompt = arg.slice('--prompt='.length); continue; }
    if (arg === '--prompt-file') { out.promptFile = argv[++i] ?? null; continue; }
    if (arg.startsWith('--prompt-file=')) { out.promptFile = arg.slice('--prompt-file='.length); continue; }
    if (arg === '--model') { out.model = argv[++i] ?? null; continue; }
    if (arg.startsWith('--model=')) { out.model = arg.slice('--model='.length); continue; }
    if (arg === '--out') { out.out = argv[++i] ?? null; continue; }
    if (arg.startsWith('--out=')) { out.out = arg.slice('--out='.length); continue; }
  }
  return out;
}

/**
 * The prompt, from the file or from the command line.
 */
export function readPrompt({ prompt, promptFile }) {
  if (promptFile) return readFileSync(promptFile, 'utf8');
  return prompt ?? '';
}

/** The entry point. */
function main(argv = process.argv.slice(2)) {
  const options = parseArgs(argv);

  if (!options.check && !options.run) {
    process.stderr.write('clean-session: nothing to do. Use --check or --run.\n');
    process.stderr.write('clean-session:   node scripts/clean-session.mjs --check --model provider/model\n');
    process.stderr.write('clean-session:   node scripts/clean-session.mjs --run --prompt-file prompt.txt --model provider/model\n');
    return 2;
  }

  const model = options.model ?? process.env.LUROS_OPENCODE_MODEL ?? null;
  if (!model) {
    process.stderr.write('clean-session: the engine is not named. A session on an engine the run did not choose is not the session the run measured.\n');
    process.stderr.write('clean-session:   node scripts/clean-session.mjs --check --model provider/model\n');
    return 2;
  }

  let prompt = '';
  if (options.run) {
    if (!options.prompt && !options.promptFile) {
      process.stderr.write('clean-session: --run needs a prompt. Use --prompt-file or --prompt.\n');
      return 2;
    }
    prompt = readPrompt(options);
  }

  const session = createCleanSession();
  process.on('exit', () => session.cleanup());

  if (options.check) {
    const result = runSession(PROBE_PROMPT, { model, configDir: session.configDir, workDir: session.workDir });
    if (result.error) {
      process.stderr.write(`clean-session: the session did not run: ${result.error.message}\n`);
      return 2;
    }
    // **A session that did not answer has not been shown to be clean.**
    // The engine's own words go out, because "the model is unavailable"
    // is a thing the person reading the log has to act on, and "the
    // instrument is dirty" is not what happened.
    if (result.code !== 0 && result.answer.trim() === '') {
      if (result.log.trim() !== '') process.stderr.write(result.log);
      process.stderr.write('clean-session: the session did not answer, so the instrument was not shown to be clean.\n');
      return 2;
    }
    const names = parseToolNames(result.answer);
    const verdict = checkToolNames(names);
    process.stdout.write(`clean-session: the session named ${names.length} tool${names.length === 1 ? '' : 's'}: ${names.join(', ')}\n`);
    if (!verdict.ok) {
      process.stderr.write('clean-session: the instrument is not clean, so the measurement does not run.\n');
      for (const problem of verdict.problems) {
        process.stderr.write(`  - ${problem.message}\n`);
      }
      process.stderr.write('clean-session: if OpenCode has added the tool rather than the session carrying a server, add it to CLEAN_TOOLS in scripts/clean-session.mjs and say why in the run\'s report.\n');
      return 1;
    }
    process.stdout.write('clean-session: the instrument is clean. No MCP server, and no local tool.\n');
    return 0;
  }

  const result = runSession(prompt, { model, configDir: session.configDir, workDir: session.workDir });
  if (result.error) {
    process.stderr.write(`clean-session: the session did not run: ${result.error.message}\n`);
    return 2;
  }
  if (result.log.trim() !== '') process.stderr.write(result.log);
  if (options.out) {
    writeFileSync(options.out, result.answer);
    process.stderr.write(`clean-session: the answer is in ${options.out}\n`);
  } else {
    process.stdout.write(result.answer);
  }
  return result.code ?? 0;
}

if (import.meta.url === `file://${process.argv[1]}`) {
  process.exitCode = main();
}

export { main };
