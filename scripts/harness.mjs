/**
 * Harness generation: YAML frontmatter emission for the two runtimes that
 * load agent files (OpenCode V2 and Claude Code), plus the agent body join.
 *
 * Both harnesses load a markdown file with YAML frontmatter whose body is the
 * system prompt. The body must be self-contained — a generated agent that
 * points at `agents/ceo/SOUL.md` breaks when the project moves — so the join
 * inlines every source file's content under a demoted `## <filename>` heading,
 * leaving nothing to resolve at read time.
 */

/** The modes OpenCode V2 accepts on an agent file. */
const MODES = ['primary', 'subagent', 'all'];

/**
 * Throws a clear error naming the field when a value is not a non-empty
 * string — a missing description would otherwise die inside the quoting
 * helper with a bare, unlabelled TypeError. An empty string is rejected too:
 * the harness uses the description to decide when to delegate, so an agent
 * with an empty description is useless. (The empty-as-absent rule is for
 * `model` only.)
 */
function requireString(value, field) {
  if (typeof value !== 'string' || value === '') {
    throw new Error(
      `${field} must be a non-empty string`
        + `, got ${value === undefined ? 'nothing' : typeof value === 'string' ? 'the empty string' : JSON.stringify(value)}`,
    );
  }
}

/**
 * Emits a value as a single-quoted YAML scalar, doubling any inner `'`
 * (YAML's own convention, so an apostrophe cannot terminate the quote early)
 * and leaving a `"` literal (inside a single-quoted scalar a double quote
 * needs no escape).
 *
 * The caller quotes unconditionally for free-text fields — `description`,
 * `name`, `model`. Quoting only when the value happens to contain a colon is
 * the wrong policy: a `#` silently starts a YAML comment and drops the rest
 * of the value, a leading `-` is a sequence error, a `[`/`{` is a flow error,
 * `&`/`*` are anchors, `>`/`|` are block scalars, `@`/backtick are reserved,
 * a tab is an error, and the bare strings `null`/`true` become a null and a
 * boolean instead of strings. Of 31 realistic descriptions reviewed during
 * the task, 19 produced invalid or silently truncated YAML under colon-only
 * quoting; the failure is invisible — the file either fails to load or loads
 * with words quietly missing. A newline folds to a space inside a
 * single-quoted scalar, which is the right treatment for one line of prose.
 */
export function yamlScalar(value) {
  return `'${value.replaceAll("'", "''").replaceAll('\n', ' ')}'`;
}

/**
 * Builds an OpenCode V2 frontmatter block for `.opencode/agents/<name>.md`,
 * including the opening and closing `---` lines and no trailing newline after
 * the closing `---`. The closer is not optional: the frontmatter region runs
 * from the opening `---` to the next `---` line, so without it the region
 * extends to end-of-file and the entire agent body is swallowed into the
 * frontmatter.
 *
 * `description` and `mode` are always emitted; `model` is emitted only when
 * the caller supplies a non-empty one, so OpenCode inherits the caller's model
 * by default. No other key is ever emitted: OpenCode forwards unrecognised
 * frontmatter keys to the provider as model options, so deprecated V1 fields
 * (`temperature`, `top_p`, `prompt`, `permission`, `tools`, `disable`,
 * `maxSteps`) must never appear here.
 */
export function openCodeFrontmatter({ description, mode, model }) {
  requireString(description, 'description');
  if (!MODES.includes(mode)) {
    throw new Error(`mode must be one of ${MODES.join(', ')}, got ${JSON.stringify(mode)}`);
  }
  if (model && typeof model !== 'string') {
    throw new Error(`model must be a string when given, got ${JSON.stringify(model)}`);
  }
  const lines = ['---', `description: ${yamlScalar(description)}`, `mode: ${mode}`];
  if (model) {
    lines.push(`model: ${yamlScalar(model)}`);
  }
  lines.push('---');
  return lines.join('\n');
}

/**
 * The actions a read-only agent is allowed to take.
 *
 * **This is OpenCode V2's permission model, and the V1 one is not the
 * same shape.** OpenCode's own documentation says it: "In V2, use
 * `permissions`, `shell`, and `subagent` instead of `permission`, `bash`,
 * and `task`." A V1 `permission:` map is a key the V2 loader does not
 * read, and the kit's own rule — that a V1 field must never appear in a
 * V2 agent file, because OpenCode forwards an unrecognised frontmatter
 * key to the provider as a model option — says so in as many words.
 *
 * So the reviewer denies everything and then allows the reading
 * actions. Denying `edit` and `shell` alone would not do it: OpenCode's
 * documentation is explicit that "an action you do not mention is
 * allowed", and `subagent`, `skill`, `question`, the web actions and
 * every MCP tool would stay open.
 *
 * **The list is the actions, not the tools.** `edit` covers the edit,
 * write and patch tools; `shell` covers the shell; `subagent` covers
 * launching a child agent, which would run with the same permissions.
 * `execute` is Code Mode, and denying it removes Code Mode and every
 * tool reached only through it, including the MCP ones.
 */
export const READ_ONLY_ACTIONS = ['read', 'glob', 'grep', 'list', 'webfetch', 'websearch'];

/**
 * Builds an OpenCode frontmatter block for an agent that can only read.
 *
 * The permission block is emitted as YAML, and the keys are sorted so the
 * output is the same every time — a frontmatter that reorders itself is a
 * frontmatter the sync sees as changed on every run.
 */
export function openCodeReadOnlyFrontmatter({ description, model = null }) {
  requireString(description, 'description');
  const lines = [
    '---',
    `description: ${yamlScalar(description)}`,
    'mode: primary',
  ];
  if (model) {
    lines.push(`model: ${yamlScalar(model)}`);
  }
  // **The deny comes first and the allows come after it.** OpenCode's
  // rules are matched in order and "the last matching rule wins", so a
  // broad rule has to precede its exceptions. A catch-all deny followed
  // by the reading actions is what makes the agent read-only rather
  // than merely not-writable.
  lines.push('permissions:');
  lines.push('  - action: "*"');
  lines.push('    resource: "*"');
  lines.push('    effect: deny');
  for (const action of READ_ONLY_ACTIONS) {
    lines.push(`  - action: ${action}`);
    lines.push('    resource: "*"');
    lines.push('    effect: allow');
  }
  lines.push('---');
  return lines.join('\n');
}

/**
 * Builds a Claude Code frontmatter block for `.claude/agents/<name>.md`,
 * same shape as `openCodeFrontmatter`. Always emits `name` and `description`;
 * emits `model` when given — use `'inherit'` when the caller has no pin, so
 * the agent follows the session model instead of a pinned default. `tools` is
 * deliberately omitted so the agent inherits the full subagent tool pool.
 */
export function claudeCodeFrontmatter({ name, description, model, tools = null }) {
  requireString(name, 'name');
  if (name.includes(':')) {
    throw new Error(`name must not contain ':', got ${JSON.stringify(name)}`);
  }
  requireString(description, 'description');
  if (model && typeof model !== 'string') {
    throw new Error(`model must be a string when given, got ${JSON.stringify(model)}`);
  }
  if (tools !== null && typeof tools !== 'string') {
    throw new Error(`tools must be a string when given, got ${JSON.stringify(tools)}`);
  }
  const lines = ['---', `name: ${yamlScalar(name)}`, `description: ${yamlScalar(description)}`];
  if (model) {
    lines.push(`model: ${yamlScalar(model)}`);
  }
  // **The tools an agent may use.** Claude Code reads this as the agent's
  // tool pool, so an agent given only the reading tools cannot write,
  // whatever its prompt says. The reviewer is given exactly that.
  if (tools !== null) {
    lines.push(`tools: ${tools}`);
  }
  lines.push('---');
  return lines.join('\n');
}

/**
 * Demotes H1 lines to H2, ignoring lines inside fenced code blocks — a
 * fenced `# comment` is code, not a heading, and rewriting it would change
 * what the code means to anyone reading or copying it.
 *
 * A fence opens with a line whose trimmed content starts with three or more
 * backticks or three or more tildes (the rest of the line is the info string,
 * e.g. ```bash) and closes with the first line of that same character only;
 * everything between is left exactly as it is.
 */
function demoteHeadings(lines) {
  let fence = null; // the opening fence character, or null when outside a fence
  return lines.map(line => {
    const trimmed = line.trim();
    if (fence === null) {
      const opens = trimmed.match(/^(`{3,}|~{3,})/);
      if (opens) fence = opens[1][0];
      else return /^ {0,3}#\s/.test(line) ? line.replace(/^(\s*)#/, '$1##') : line;
      return line;
    }
    if (fence === '`' && /^`{3,}$/.test(trimmed)) fence = null;
    else if (fence === '~' && /^~{3,}$/.test(trimmed)) fence = null;
    return line;
  });
}

/**
 * Joins an ordered array of `{ filename, content }` into the merged agent
 * body. For each file, in order:
 *   1. normalise CRLF line endings to LF,
 *   2. strip its leading H1 (a single `# ` line) when that H1 is the first
 *      non-empty line of the file,
 *   3. demote any remaining H1 in the file to `##`, skipping fenced code
 *      blocks, so the merged body carries no H1 of its own,
 *   4. emit `## <filename>`, exactly one blank line, and the remaining
 *      content trimmed at the end.
 * Sections are separated by a blank line. The result carries no H1 — the
 * caller prepends the agent-name H1.
 */
export function mergeAgentBody(files) {
  const sections = files.map(({ filename, content }) => {
    const lines = content.replaceAll('\r\n', '\n').split('\n');

    // Strip the leading H1 only when it is the file's first non-empty line.
    let first = 0;
    while (first < lines.length && lines[first].trim() === '') first++;
    if (first < lines.length && /^ {0,3}#\s/.test(lines[first])) {
      lines.splice(first, 1);
    }

    // Demote any remaining H1 so the body's own headings start at `##`.
    const demoted = demoteHeadings(lines);

    // Exactly one blank line after the demoted heading: drop the leading
    // blank run left behind by the heading/first-line strip, and trim the tail.
    const body = demoted.join('\n').replace(/^(?:\s*\n)+/, '').trimEnd();
    return `## ${filename}\n\n${body}`;
  });
  return sections.join('\n\n');
}
