/**
 * The harnesses Luros installs agent files for.
 *
 * **One table, and every part of the kit reads it.** A harness is a
 * runtime that loads the kit's agent files and runs them: OpenCode and
 * Claude Code until now, and the rest of this table. Before, the
 * knowledge of how to write a file for each of them was spread across
 * six scripts — the frontmatter builders here, the directory names in
 * `init.mjs`, the run command in `review.mjs`, the path matcher in
 * `sync.mjs`. Adding a harness meant finding all six, and missing one
 * produced a half-installed harness: files on disk that nothing loaded.
 *
 * **A harness says where its files go, what they look like, and how it
 * is run.** That is the whole of it. Everything else — the install, the
 * sync, the review, the self-install — reads this table.
 *
 * **Each entry is written from that harness's own documentation.** The
 * file format here is not a guess and not a translation of some other
 * harness's format: OpenCode and Claude Code load markdown with YAML
 * frontmatter, Codex loads TOML, and the difference is the difference
 * between a working harness and files nothing reads.
 */

import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import {
  claudeCodeFrontmatter, openCodeFrontmatter, openCodeReadOnlyFrontmatter, yamlScalar,
} from './harness.mjs';

/** The path of an executable, or null. */
function which(command) {
  const result = spawnSync('sh', ['-c', `command -v ${command}`], { encoding: 'utf8' });
  const path = (result.stdout ?? '').trim();
  return path === '' ? null : path;
}

/**
 * A TOML string, quoted the way TOML wants it.
 *
 * **Every string is quoted, always.** A bare value in TOML is a
 * different type depending on what it looks like: `true` is a boolean,
 * `1979-05-27` is a date, `1.0` is a float. An agent description that
 * happens to start with a number would become a number, and Codex would
 * refuse the file. So the value is escaped and quoted, and the escaping
 * covers the four characters that matter: the backslash, the double
 * quote, the newline and the control characters.
 */
export function tomlString(value) {
  const escaped = String(value)
    .replaceAll('\\', '\\\\')
    .replaceAll('"', '\\"')
    .replaceAll('\n', '\\n')
    .replaceAll('\r', '\\r')
    .replaceAll('\t', '\\t')
    // eslint-disable-next-line no-control-regex
    .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g,
      (char) => `\\u${char.codePointAt(0).toString(16).padStart(4, '0')}`);
  return `"${escaped}"`;
}

/**
 * A TOML multi-line string.
 *
 * **The literal form is used when it can be.** `'''...'''` takes its
 * content exactly as written: no escapes are processed, so an agent
 * body full of backslashes, quotes and apostrophes — which is what an
 * agent body is — needs no escaping at all and cannot be broken by it.
 * The basic form `"""..."""` is the fallback, and the only thing that
 * can break it is three quotes in a row, which is escaped.
 */
export function tomlMultiline(value) {
  const text = String(value).replaceAll('\r\n', '\n');
  if (!text.includes("'''") && !text.endsWith("'")) {
    return `'''\n${text}\n'''`;
  }
  const escaped = text.replaceAll('\\', '\\\\').replaceAll('"""', '\\"\\"\\"');
  return `"""\n${escaped}\n"""`;
}

/**
 * The harnesses, in the order the kit offers them.
 *
 * **OpenCode and Claude Code come first because they are the ones
 * people have.** They are what the kit has always installed for, and
 * they stay the default so that nothing changes for an existing
 * project.
 */
export const HARNESSES = [
  {
    name: 'opencode',
    label: 'OpenCode',
    /** The project directory the harness's own files live in. */
    dir: '.opencode',
    /** Where an agent's file goes, relative to the project root. */
    agentPath: (key) => `.opencode/agents/${key}.md`,
    /** Where the skills go, relative to the project root. */
    skillsDir: '.opencode/skills',
    /** The command that runs an agent, as an argv array. */
    command: (key, prompt, { write = false } = {}) => (
      write
        ? ['opencode', 'run', '--agent', key, '--auto', prompt]
        : ['opencode', 'run', '--agent', key, prompt]
    ),
    /** Whether the harness is on this machine. */
    start: (key) => `opencode run --agent ${key}`,
    exists: () => which('opencode') !== null,
    /**
     * **What this harness can enforce about a read-only agent.** OpenCode
     * has a permission block, and the kit denies the tools that change
     * things in it, so the promise is technical rather than a request.
     */
    readOnly: 'enforced',
    /** The agent's file. */
    file({ key, description, mode, model, readOnly, body, heading = true }) {
      const frontmatter = readOnly
        ? openCodeReadOnlyFrontmatter({ description })
        : openCodeFrontmatter({ description, mode, model });
      return `${frontmatter}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },

  {
    name: 'claude',
    label: 'Claude Code',
    /**
     * **The name the waitlist records.** The harness is called
     * `claude` because its directory is `.claude`, and the sign-up form
     * records `claude-code` because that is what a person would say. The
     * two are different words for the same thing, and the difference is
     * written down here rather than being a mismatch somebody finds
     * later.
     */
    formValue: 'claude-code',
    dir: '.claude',
    agentPath: (key) => `.claude/agents/${key}.md`,
    skillsDir: '.claude/skills',
    command: (key, prompt, { write = false } = {}) => (
      write
        ? ['claude', '--agent', key, '--print', prompt, '--allowedTools', 'Read Grep Glob Edit Write']
        : ['claude', '--agent', key, '--print', prompt]
    ),
    start: (key) => `claude --agent ${key}`,
    exists: () => which('claude') !== null,
    /** Claude Code's read-only mode is an allow-list of the tools. */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const frontmatter = claudeCodeFrontmatter({
        name: key,
        description,
        model: model ?? 'inherit',
        tools: readOnly ? 'Read Grep Glob' : null,
      });
      return `${frontmatter}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },

  {
    name: 'codex',
    label: 'Codex',
    /**
     * **Codex's files live in `.codex`, and they are TOML.** Codex reads
     * `AGENTS.md` for instructions and `.codex/agents/<name>.toml` for
     * named agents, and a custom agent file must define `name`,
     * `description` and `developer_instructions`. The agent is
     * identified by the `name` field, not by the filename.
     */
    dir: '.codex',
    agentPath: (key) => `.codex/agents/${key}.toml`,
    /**
     * **Codex reads its skills from `.agents/skills`.** That is the
     * open agent-skills location Codex scans from the working directory
     * up to the repository root, and it is not `.codex/skills`. It is
     * also where several other harnesses look, so a project that
     * installs for more than one of them gets the same skills read.
     */
    skillsDir: '.agents/skills',
    /**
     * **A named Codex agent is selected by asking for it by name.**
     *
     * There is no `--agent` flag on `codex exec`, and no flag on any
     * Codex command that takes an agent name. Codex spawns a custom
     * agent when the task asks for one by its `name`, so the agent's
     * name goes into the prompt.
     *
     * **The sandbox is on the command, not only in the file.** A custom
     * agent file may declare `sandbox_mode`, but the parent session's
     * sandbox wins: the documentation says a custom agent file cannot
     * replace the parent's sandbox and approval settings, and there are
     * open upstream issues where a custom agent that declared
     * `read-only` still wrote a file under a `workspace-write` parent.
     *
     * So the boundary is held by the command that runs the reviewer, with
     * `--sandbox read-only`, and the file asks as well.
     *
     * **`--ask-for-approval never`** is what makes an unattended run
     * possible: without it Codex stops and waits for a person who is
     * not there.
     */
    command: (key, prompt, { write = false, readOnly = false } = {}) => (
      readOnly
        ? ['codex', '--ask-for-approval', 'never', 'exec', '--skip-git-repo-check', '--sandbox', 'read-only', `Use the agent named ${key}. ${prompt}`]
        : ['codex', '--ask-for-approval', 'never', 'exec', '--skip-git-repo-check', '--sandbox', 'workspace-write', '-c', 'sandbox_workspace_write.network_access=true', `Use the agent named ${key}. ${prompt}`]
    ),
    start: (key) => `codex exec "Use the ${key} agent"`,
    exists: () => which('codex') !== null,
    /**
     * **The read-only reviewer is enforced by the command, not the
     * file.**
     *
     * A custom agent file may declare `sandbox_mode = "read-only"`, and
     * the kit writes it — it is the documented field and it is the
     * right thing to ask for. But the parent session's sandbox wins: the
     * documentation says a custom agent file cannot replace the parent's
     * sandbox and approval settings, and there are open upstream issues
     * where a custom agent that declared `read-only` still wrote a file
     * under a `workspace-write` parent.
     *
     * So the boundary is held by the command that runs the reviewer, with
     * `--sandbox read-only`, and the file asks as well.
     */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const lines = [
        `name = ${tomlString(key)}`,
        `description = ${tomlString(description)}`,
      ];
      if (model) lines.push(`model = ${tomlString(model)}`);
      if (readOnly) lines.push('sandbox_mode = "read-only"');
      const instructions = `${heading ? `# ${key}\n\n` : ''}${body}`;
      lines.push(`developer_instructions = ${tomlMultiline(instructions)}`);
      return `${lines.join('\n')}\n`;
    },
  },
  {
    name: 'copilot',
    label: 'GitHub Copilot',
    /**
     * **Copilot's agents live in `.github/agents`.** The file is markdown
     * with YAML frontmatter; `description` is required and `name` is the
     * display name. The agent id is the file's path relative to the
     * `agents` directory, with the extension removed, so `<key>.agent.md`
     * is invoked as `<key>`.
     */
    dir: '.github',
    agentPath: (key) => `.github/agents/${key}.agent.md`,
    /** Copilot reads `.github/skills`, `.agents/skills` and `.claude/skills`. */
    skillsDir: '.github/skills',
    command: (key, prompt, { write = false } = {}) => (
      write
        ? ['copilot', `--agent=${key}`, '--allow-all-tools', '--prompt', prompt]
        : ['copilot', `--agent=${key}`, '--prompt', prompt]
    ),
    start: (key) => `copilot --agent=${key}`,
    exists: () => which('copilot') !== null,
    /**
     * **Copilot's read-only agent is a tool allow-list.** The `tools`
     * property decides which tools the agent has, and leaving a tool out
     * takes it away. `read` and `search` are the reading ones; `edit`,
     * `create` and `execute` are the writing ones, and they are not
     * given.
     */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const lines = [
        '---',
        `name: ${yamlScalar(key)}`,
        `description: ${yamlScalar(description)}`,
      ];
      // **`model` is not for the CLI.** Copilot's own documentation says
      // the property works in VS Code and is ignored by Copilot CLI, so
      // it is only written when the kit has been told one.
      if (model) lines.push(`model: ${yamlScalar(model)}`);
      if (readOnly) lines.push("tools: ['read', 'search']");
      lines.push('---');
      return `${lines.join('\n')}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },
  {
    name: 'pi',
    label: 'Pi',
    /**
     * **Pi has no named agents.** Its own documentation has no agents
     * page, and its README says it "skips features like sub-agents and
     * plan mode". What it does have is a system prompt per run: Pi reads
     * `--system-prompt <file>`, and the file is a system prompt in its
     * own right.
     *
     * So Luros's agent file for Pi is a system-prompt file, and the run
     * command points at it. It is not a file Pi discovers; it is a file
     * Pi is given. The difference matters, and the registry says which
     * it is.
     */
    dir: '.pi',
    agentPath: (key) => `.pi/agents/${key}.md`,
    /** Pi reads `.pi/skills`, and the shared `.agents/skills` too. */
    skillsDir: '.pi/skills',
    /**
     * **The system prompt is a path, so it is a relative path.** The run
     * happens in the project, and a path that starts with the project's
     * own directory is a path that breaks when the project moves.
     */
    command: (key, prompt, { write = false, readOnly = false } = {}) => [
      'pi',
      // **The persona is appended, not substituted.** Pi's own system
      // prompt is where Pi describes its own tools, and an agent given
      // a marketing persona instead of it would have a lot of opinions
      // and no idea what its tools are called.
      '--append-system-prompt', `.pi/agents/${key}.md`,
      // **A read-only reviewer gets only the reading tools.** Pi's
      // defaults are `read`, `bash`, `edit` and `write`, so the list is
      // given whole: `read,grep,find,ls` and nothing that can change
      // anything.
      ...(readOnly ? ['--tools', 'read,grep,find,ls'] : []),
      '--print',
      prompt,
    ],
    start: (key) => `pi --append-system-prompt .pi/agents/${key}.md`,
    exists: () => which('pi') !== null,
    /** Pi's tools are chosen per run, so the command holds the boundary. */
    readOnly: 'enforced',
    file({ key, description, body, heading = true }) {
      // **Pi has no frontmatter to put a description in.** A system
      // prompt is prose, so the description becomes the first line of
      // it: a sentence saying what the agent is for, which is what a
      // description is in every other harness.
      const lead = description ? `${description}\n\n` : '';
      return `${lead}${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },
  {
    name: 'hermes',
    label: 'Hermes',
    /**
     * **Hermes has no project-local agents, and that is the whole of
     * it.** A Hermes "agent" is a profile — a whole separate Hermes home
     * directory under `~/.hermes/profiles/` — and its persona is a
     * `SOUL.md` that Hermes reads from its home and *never* from the
     * working directory. A profile is installed on a machine, not
     * dropped into a repository, so a project cannot carry one.
     *
     * **What a project can carry is skills.** Hermes reads
     * `<project-root>/.hermes/skills/` and `<project-root>/.agents/skills/`,
     * and the kit's skills are already in the open agent-skills format.
     * So Hermes is a skills harness: the procedures arrive, the personas
     * do not, and the registry says so rather than pretending.
     */
    dir: '.hermes',
    /** No project-local agent files. A Hermes persona is a machine-global profile. */
    agents: null,
    agentPath: null,
    skillsDir: '.hermes/skills',
    /**
     * **Hermes runs a profile, and Luros does not install one.**
     * `hermes chat --oneshot -q` is the documented one-shot form and it
     * runs the default profile, in the project, where the kit's skills
     * are. A profile is a machine-global Hermes installation with its
     * own `SOUL.md` and its own memory, and a founder who wants one can
     * make it and run `hermes -p <profile> chat` instead. The kit does
     * not pretend a Luros agent key is a Hermes profile name.
     */
    command: (key, prompt) => [
      'hermes', 'chat', '--oneshot', '-q', prompt,
    ],
    start: () => 'hermes chat',
    exists: () => which('hermes') !== null,
    /** Hermes's tool restriction is a config key, not an agent-file field. */
    readOnly: 'advisory',
    file() {
      throw new Error('Hermes has no project-local agent files');
    },
  },

  {
    name: 'cowork',
    label: 'Claude Cowork',
    /**
     * **Cowork loads Claude plugins, and so does Claude Code.**
     *
     * A plugin is a directory with a manifest, some agents and some
     * skills: `.claude-plugin/plugin.json`, `agents/<name>.md` and
     * `skills/<name>/SKILL.md`. Cowork loads plugins from a connected
     * GitHub repository, and Claude Code loads the same plugin from
     * disk with `--plugin-dir`. One authoring format, two runtimes.
     *
     * **Cowork itself has no command line.** It is Claude Desktop, the
     * web app and the mobile app, and nothing in it starts an agent
     * from a terminal. So the command the kit prints is the Claude Code
     * one, against the plugin directory — which is the only way to run
     * this content unattended, and it runs the same files Cowork reads.
     */
    dir: '.claude/plugins/luros',
    agentPath: (key) => `.claude/plugins/luros/agents/${key}.md`,
    skillsDir: '.claude/plugins/luros/skills',
    /**
     * **A plugin has a manifest, and without one it is not a plugin.**
     * Claude Code and Cowork both read `.claude-plugin/plugin.json` at
     * the root of the plugin directory, and the `name` in it is the
     * first half of every plugin agent's identifier.
     */
    manifest: ({ version = '0.0.0' } = {}) => `${JSON.stringify({
      name: 'luros',
      description: 'Your marketing team, as a Claude plugin.',
      version,
    }, null, 2)}\n`,
    /**
     * **The agent's name in a plugin is `<plugin>:<agent>`.** Claude Code
     * identifies a plugin agent by its plugin and its frontmatter name,
     * so the growth agent in the luros plugin is `luros:growth` and not
     * `growth`.
     */
    command: (key, prompt, { write = false } = {}) => (
      write
        ? ['claude', '--agent', `luros:${key}`, '--print', prompt, '--allowedTools', 'Read Grep Glob Edit Write']
        : ['claude', '--agent', `luros:${key}`, '--print', prompt]
    ),
    start: (key) => `claude --plugin-dir .claude/plugins/luros --agent luros:${key}`,
    exists: () => which('claude') !== null,
    /**
     * **A plugin agent's tools are an allow-list.** Claude Code's own
     * documentation is that `tools` restricts the agent to the tools
     * named and `disallowedTools` removes from the rest. Anthropic
     * documents those fields for Claude Code and says Cowork loads the
     * same files; whether Cowork enforces them is not stated, so the
     * promise is the file's and the caller's.
     */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const lines = [
        '---',
        `name: ${yamlScalar(key)}`,
        `description: ${yamlScalar(description)}`,
      ];
      if (model) lines.push(`model: ${yamlScalar(model)}`);
      if (readOnly) lines.push('tools: Read, Grep, Glob');
      lines.push('---');
      return `${lines.join('\n')}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },
  {
    name: 'cursor',
    label: 'Cursor',
    /**
     * **Cursor's subagents are markdown with YAML frontmatter, in
     * `.cursor/agents/`.** Its own documentation: "Each subagent is a
     * markdown file with YAML frontmatter", and the fields are `name`,
     * `description`, `model` (which defaults to `inherit`), `readonly`
     * and `is_background`.
     */
    dir: '.cursor',
    agentPath: (key) => `.cursor/agents/${key}.md`,
    /** Cursor loads skills from `.cursor/skills/` and `.agents/skills/`. */
    skillsDir: '.cursor/skills',
    /**
     * **Cursor has no flag that names a subagent.** A subagent is
     * delegated to by the agent that is running, from the description
     * in its file, so the run asks for it by name in the prompt.
     */
    command: (key, prompt) => [
      'cursor-agent', '--print', `Use the ${key} subagent. ${prompt}`,
    ],
    exists: () => which('cursor-agent') !== null,
    /**
     * **Cursor's read-only agent is `readonly: true`.** Its own
     * documentation: the subagent "runs with restricted write
     * permissions (no file edits, no state-changing shell commands)".
     */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const lines = [
        '---',
        `name: ${yamlScalar(key)}`,
        `description: ${yamlScalar(description)}`,
      ];
      if (model) lines.push(`model: ${yamlScalar(model)}`);
      if (readOnly) lines.push('readonly: true');
      lines.push('---');
      return `${lines.join('\n')}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },

  {
    name: 'gemini',
    label: 'Gemini CLI',
    /**
     * **Gemini CLI's subagents are markdown with YAML frontmatter, in
     * `.gemini/agents/`.** The body is the agent's system prompt, and
     * the frontmatter takes `name`, `description`, `kind`, `tools`,
     * `model`, `temperature`, `max_turns`, `timeout_mins` and
     * `display_name`.
     *
     * **The schema is strict: an unknown key fails the agent.** So this
     * entry emits only the keys it is certain of — `name`,
     * `description`, `tools` and `model` — and nothing else. A key that
     * a future version adds is a key this file must not guess at.
     */
    dir: '.gemini',
    agentPath: (key) => `.gemini/agents/${key}.md`,
    /** Gemini CLI loads skills from `.gemini/skills/` and `.agents/skills/`. */
    skillsDir: '.gemini/skills',
    /**
     * **A Gemini subagent is chosen with `@name` in the prompt.** The
     * CLI's own documentation: "you can explicitly direct a task to a
     * specific subagent by using the `@` symbol followed by the
     * subagent's name at the beginning of your prompt".
     */
    command: (key, prompt) => [
      'gemini', '--prompt', `@${key} ${prompt}`,
    ],
    exists: () => which('gemini') !== null,
    /**
     * **Gemini's read-only agent is a `tools:` list.** The list is
     * Gemini's own tool names, so the reader tools are named and
     * nothing that writes is.
     */
    readOnly: 'enforced',
    file({ key, description, model, readOnly, body, heading = true }) {
      const lines = [
        '---',
        `name: ${yamlScalar(key)}`,
        `description: ${yamlScalar(description)}`,
      ];
      if (model) lines.push(`model: ${yamlScalar(model)}`);
      if (readOnly) {
        // **The reader tools, by Gemini's own names.** A tool that is
        // not in the list is not available to the agent.
        lines.push('tools:');
        for (const tool of GEMINI_READ_TOOLS) lines.push(`  - ${tool}`);
      }
      lines.push('---');
      return `${lines.join('\n')}\n\n${heading ? `# ${key}\n\n` : ''}${body}\n`;
    },
  },

  {
    name: 'windsurf',
    label: 'Windsurf',
    /**
     * **Windsurf has no subagents.** Its customisations are rules and
     * workflows: `.windsurf/rules/*.md` and `.windsurf/workflows/*.md`.
     * A rule is markdown with YAML frontmatter whose `trigger` says how
     * it applies: `always_on`, `model_decision`, `glob` or `manual`.
     *
     * **So Luros's agents become rules.** A rule's `model_decision`
     * trigger is exactly what an agent's description is: Cascade reads
     * the description and decides whether the rule applies. That is the
     * same delegation the other harnesses do, with different words.
     */
    dir: '.windsurf',
    agentPath: (key) => `.windsurf/rules/${key}.md`,
    /** Cascade loads skills from `.windsurf/skills/` and `.agents/skills/`. */
    skillsDir: '.windsurf/skills',
    /**
     * **The terminal agent that replaced Windsurf's is the Devin CLI.**
     * The editor was renamed Devin Desktop and the thing a script can
     * invoke is `devin -p "prompt"`, which prints the response and
     * exits. The legacy `windsurf` and `surf` commands still ship in
     * `~/.codeium/windsurf/bin/`, so both are tried.
     *
     * **The workspace-trust flag is not optional in a script.** The CLI
     * cannot show the trust prompt in non-interactive mode, so it fails
     * in an untrusted directory without it.
     */
    command: (key, prompt) => [
      'devin', '--respect-workspace-trust', 'false', '-p', prompt,
    ],
    exists: () => which('devin') !== null || which('windsurf') !== null,
    /**
     * **Windsurf cannot enforce a read-only agent.**
     *
     * There is no per-rule tool list and no per-rule read-only flag: a
     * rule is prose that Cascade applies or does not. So the reviewer
     * is written as a rule that says it reads, and the promise is
     * advisory.
     */
    readOnly: 'advisory',
    /**
     * **The rule points at the agent's own files rather than carrying
     * them.**
     *
     * Windsurf limits a rule file to 12,000 characters, and a rendered
     * Luros agent is about 15,800. A rule that carried the persona
     * would be cut off, and a cut-off persona is one that does not say
     * what it was for. So the rule says what the agent is and where its
     * definition is, and Cascade reads the four files the install wrote.
     *
     * **The files it points at are the same rendered files.** The
     * install writes `agents/<key>/AGENTS.md`, `SOUL.md`,
     * `HEARTBEAT.md` and `TOOLS.md` for every harness, so there is
     * nothing to convert and nothing to keep in step.
     */
    file({ key, description }) {
      const lines = [
        '---',
        'trigger: model_decision',
        `description: ${yamlScalar(description)}`,
        '---',
      ];
      return `${lines.join('\n')}\n\n# ${key}\n\n`
        + `This is the ${key} agent. Read \`agents/${key}/AGENTS.md\`, `
        + `\`agents/${key}/SOUL.md\`, \`agents/${key}/HEARTBEAT.md\` and `
        + `\`agents/${key}/TOOLS.md\` before you do this work, and follow them.\n`;
    },
  },
];

/**
 * The tools a read-only Gemini agent is given.
 *
 * **They are Gemini's own tool names.** The `tools:` list is a list of
 * Gemini's tools, so the reader tools are named and nothing that writes
 * is left in.
 */
export const GEMINI_READ_TOOLS = ['read_file', 'read_many_files', 'glob', 'grep_search', 'list_directory', 'web_fetch'];

/** The names of every harness, in order. */
export const HARNESS_NAMES = HARNESSES.map((harness) => harness.name);

/**
 * The harnesses the kit installs for unless it is told otherwise.
 *
 * **OpenCode and Claude Code, because that is what it has always
 * done.** A project that was set up last month has agent files in those
 * two directories and its own scripts know they are there; a release
 * that quietly added four more directories to every project would change
 * what every existing project contains without asking anyone. The new
 * harnesses are offered and installed when the founder says so.
 */
export const DEFAULT_HARNESSES = ['opencode', 'claude'];

/**
 * The harnesses a project already has agent files for.
 *
 * **A project keeps the harnesses it has.** Installing again must not
 * quietly drop the harness files a founder added last time: the files
 * would stay on disk unmanaged, and the kit would no longer know they
 * were its own.
 */
export function projectHarnesses(projectRoot) {
  return HARNESSES
    .filter((harness) => existsSync(join(projectRoot, harness.dir, 'agents')))
    .map((harness) => harness.name);
}

/** A harness by name, or null. */
export function harnessByName(name) {
  return HARNESSES.find((harness) => harness.name === name) ?? null;
}

/**
 * The harnesses that are on this machine, in the kit's order.
 *
 * **A harness nobody has installed is not worth writing files for.**
 * The install asks, and this is the answer it offers first: the
 * harnesses whose command is on this machine.
 */
export function installedHarnesses() {
  return HARNESSES.filter((harness) => harness.exists());
}

/**
 * Whether a path is one of the kit's harness agent files.
 *
 * **The path decides, not a list.** A harness the kit did not write for
 * is not its business, and a project that has an agent file in a
 * directory the kit knows nothing about is not a project the kit should
 * start managing.
 */
export function harnessOfPath(path) {
  for (const harness of HARNESSES) {
    const prefix = `${harness.dir}/agents/`;
    if (path.startsWith(prefix)) return harness;
  }
  return null;
}
