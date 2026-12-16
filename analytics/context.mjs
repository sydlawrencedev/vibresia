/**
 * What is in the context when a run starts.
 *
 * **A run's cost is mostly its context.** The prompt a marketing agent
 * starts with is the system prompt, the persona, the skills it was given,
 * the brand layer, the project's README, and whatever files it was pointed
 * at — and that is paid for on every single turn, not once. So before
 * anybody asks how to make the kit cheaper, the kit has to say what the
 * context *is*.
 *
 * The eight parts are fixed, and they are the same for an agent and for a
 * routine, so a change to one can be compared with a change to the other:
 *
 *   system_prompt  — the merged agent body, or the routine's own file.
 *   persona        — the agent's SOUL.
 *   skills         — the skill files the part names.
 *   brand_layer    — the brand core, and the active profile if there is one.
 *   readme         — the project's README.
 *   project_files  — the files the part is pointed at.
 *   tool_output    — what the tools returned. Known only after the run.
 *   history        — the turns before this one. Known only after the run.
 *
 * **The last two are gaps at the start of a run, and they stay gaps unless
 * the harness reports them.** The kit does not guess how much a tool
 * returned or how long the conversation already was. A context profile that
 * guessed those two numbers would be wrong in the direction that flatters
 * the kit.
 *
 * The byte counts are measurements. The token counts are **derivations** —
 * four characters to a token, which is a rule of thumb and not a provider
 * count — and they say so, every time.
 */

import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative } from 'node:path';

import { mergeAgentBody } from '../scripts/harness.mjs';
import { parseFrontmatter } from '../scripts/frontmatter.mjs';
import { agentSkillSets, readRegistry, skillSourcePath } from '../scripts/skills.mjs';
import { derived, gap, measured, sum } from './measure.mjs';

/**
 * The eight parts of a context, in the order they are loaded.
 */
export const CONTEXT_PARTS = [
  'system_prompt',
  'persona',
  'skills',
  'brand_layer',
  'readme',
  'project_files',
  'tool_output',
  'history',
];

/**
 * Characters to a token.
 *
 * **A rule of thumb, and it is labelled as one.** English prose with
 * markdown runs at roughly four characters to a token; code and JSON run
 * closer to three. The kit uses four because it is the conservative
 * direction for a marketing prompt, which is prose. Every token figure
 * derived from it carries its basis, so nobody has to guess.
 */
export const CHARS_PER_TOKEN = 4;

/** The basis string every derived token count carries. */
export const TOKEN_ESTIMATE_BASIS = `${CHARS_PER_TOKEN} characters to a token, a rule of thumb for English prose and not a provider count`;

/**
 * The token count for a number of bytes.
 */
export function estimateTokens(bytes) {
  if (typeof bytes !== 'number' || !Number.isFinite(bytes) || bytes <= 0) return 0;
  return Math.ceil(bytes / CHARS_PER_TOKEN);
}

/**
 * A size, as bytes and as tokens.
 *
 * The byte figure is measured — the file was read and its length taken.
 * The token figure is derived from it, and says which rule it used.
 *
 * @param {number} bytes
 * @param {string} origin
 * @param {string} detail
 */
function sizeOf(bytes, origin, detail) {
  return {
    bytes: measured(bytes, origin, detail),
    tokens: derived(estimateTokens(bytes), origin, `${detail}, at ${TOKEN_ESTIMATE_BASIS}`),
  };
}

/**
 * The size of a file, or a gap when it cannot be read.
 */
function fileSize(path, origin, label) {
  try {
    const stats = statSync(path);
    if (!stats.isFile()) return { bytes: gap(origin, `${label} is not a file`), tokens: gap(origin, `${label} is not a file`) };
    const bytes = stats.size;
    return sizeOf(bytes, origin, `the length of ${label}`);
  } catch {
    const reason = `${label} could not be read`;
    return { bytes: gap(origin, reason), tokens: gap(origin, reason) };
  }
}

/**
 * The context of a run, as the kit can account for it.
 *
 * @param {object} input
 * @param {string} input.kitRoot the kit's own root
 * @param {string|null} [input.projectRoot] the customer's project
 * @param {'agent'|'routine'} input.kind
 * @param {string} input.name the agent key or the routine slug
 * @param {string[]} [input.projectFiles] the customer's project files the part reads
 * @param {object|null} [input.toolOutput] a measurement, when the harness reported one
 * @param {object|null} [input.history] a measurement, when the harness reported one
 * @returns {object} the context profile
 */
export function contextProfile({
  kitRoot,
  projectRoot = null,
  kind,
  name,
  projectFiles = [],
  toolOutput = null,
  history = null,
}) {
  const files = [];
  const parts = {};

  const systemPrompt = kind === 'agent'
    ? agentSystemPrompt(kitRoot, name, files)
    : routineSystemPrompt(kitRoot, name, files);
  parts.system_prompt = systemPrompt;

  parts.persona = kind === 'agent'
    ? personaOf(kitRoot, name, files)
    : { bytes: gap('kit', 'a routine has no persona of its own'), tokens: gap('kit', 'a routine has no persona of its own') };

  parts.skills = skillsOf(kitRoot, kind, name, files);
  parts.brand_layer = brandLayerOf(kitRoot, files);
  parts.readme = readmeOf(projectRoot, files);
  parts.project_files = projectFilesOf(projectRoot, projectFiles, files);

  parts.tool_output = toolOutput === null
    ? { bytes: gap('unknown', 'the harness did not report how much the tools returned'), tokens: gap('unknown', 'the harness did not report how much the tools returned') }
    : toolOutput;
  parts.history = history === null
    ? { bytes: gap('unknown', 'the harness did not report the size of the earlier turns'), tokens: gap('unknown', 'the harness did not report the size of the earlier turns') }
    : history;

  const total = {
    bytes: sum(CONTEXT_PARTS.map((part) => parts[part].bytes), 'kit', 'the bytes of every part of the context added together'),
    tokens: sum(CONTEXT_PARTS.map((part) => parts[part].tokens), 'kit', 'the tokens of every part of the context added together'),
  };

  return { parts, total, files };
}

/**
 * The merged body of an agent, which is what the harness loads as its
 * system prompt.
 *
 * The merge is the kit's own, imported rather than re-implemented, so what
 * is measured here is exactly what the agent is given. The files are
 * listed too: a body of forty thousand characters is a fact, and the name
 * of the file that made it is the useful part.
 */
function agentSystemPrompt(kitRoot, name, files) {
  const dir = join(kitRoot, 'agents', name);
  const parts = [];
  for (const file of ['AGENTS.md', 'HEARTBEAT.md', 'TOOLS.md']) {
    const path = join(dir, file);
    if (!existsSync(path)) continue;
    let content;
    try {
      content = readFileSync(path, 'utf8');
    } catch {
      continue;
    }
    parts.push({ filename: file, content });
  }
  if (parts.length === 0) {
    const reason = `the agent "${name}" has no body files in the kit`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  const merged = mergeAgentBody(parts);
  const bytes = Buffer.byteLength(merged, 'utf8');
  for (const part of parts) {
    files.push({ part: 'system_prompt', path: `agents/${name}/${part.filename}`, bytes: Buffer.byteLength(part.content, 'utf8') });
  }
  return sizeOf(bytes, 'kit', `the merged body of the agent "${name}"`);
}

/**
 * The routine's own file, which is its system prompt.
 */
function routineSystemPrompt(kitRoot, name, files) {
  const path = join(kitRoot, 'routines', `${name}.md`);
  if (!existsSync(path)) {
    const reason = `the routine "${name}" is not in the kit`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  const size = fileSize(path, 'kit', `the routine file for "${name}"`);
  files.push({ part: 'system_prompt', path: `routines/${name}.md`, bytes: size.bytes.value ?? null });
  return size;
}

/**
 * The agent's persona.
 */
function personaOf(kitRoot, name, files) {
  const path = join(kitRoot, 'agents', name, 'SOUL.md');
  if (!existsSync(path)) {
    const reason = `the agent "${name}" has no persona file`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  const size = fileSize(path, 'kit', `the persona file of "${name}"`);
  files.push({ part: 'persona', path: `agents/${name}/SOUL.md`, bytes: size.bytes.value ?? null });
  return size;
}

/**
 * The skills the part names.
 *
 * An agent names its skills in the `## Skills` table of its TOOLS.md; a
 * routine names them in its frontmatter. Both are read from the kit's own
 * registry, so the skill counted here is the skill that is installed.
 */
function skillsOf(kitRoot, kind, name, files) {
  const names = skillNamesOf(kitRoot, kind, name);
  if (names.length === 0) {
    const reason = kind === 'agent'
      ? `the agent "${name}" names no skills`
      : `the routine "${name}" names no skills`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason), skills: [] };
  }
  const { entries } = readRegistry(kitRoot);
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  let bytes = 0;
  const found = [];
  const missing = [];
  for (const skill of names) {
    const entry = byName.get(skill);
    const source = entry === undefined ? null : skillSourcePath(entry);
    if (source === null) {
      missing.push(skill);
      continue;
    }
    const path = join(kitRoot, source, 'SKILL.md');
    const size = fileSize(path, 'kit', `the skill file for "${skill}"`);
    if (size.bytes.value === null) {
      missing.push(skill);
      continue;
    }
    bytes += size.bytes.value;
    found.push(skill);
    files.push({ part: 'skills', path: `${source}/SKILL.md`, bytes: size.bytes.value });
  }
  if (found.length === 0) {
    const reason = `none of the skills named by "${name}" could be read: ${missing.join(', ')}`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason), skills: [] };
  }
  const size = sizeOf(bytes, 'kit', `the skill files named by "${name}"`);
  return { ...size, skills: found, missing };
}

/**
 * The skills a part names.
 */
function skillNamesOf(kitRoot, kind, name) {
  if (kind === 'agent') {
    const sets = agentSkillSets(kitRoot);
    return sets.get(name) ?? [];
  }
  const path = join(kitRoot, 'routines', `${name}.md`);
  if (!existsSync(path)) return [];
  try {
    const { data } = parseFrontmatter(readFileSync(path, 'utf8'));
    const required = data?.requires?.skills;
    if (!Array.isArray(required)) return [];
    return required.filter((skill) => typeof skill === 'string');
  } catch {
    return [];
  }
}

/**
 * The brand layer: the brand core files, and the active profile when the
 * project has one.
 */
function brandLayerOf(kitRoot, files) {
  const paths = ['brand/VOICE.md', 'brand/CONTENT.md', 'brand/DESIGN.md'];
  let bytes = 0;
  const missing = [];
  for (const rel of paths) {
    const path = join(kitRoot, rel);
    if (!existsSync(path)) {
      missing.push(rel);
      continue;
    }
    const size = fileSize(path, 'kit', `the brand file ${rel}`);
    if (size.bytes.value === null) {
      missing.push(rel);
      continue;
    }
    bytes += size.bytes.value;
    files.push({ part: 'brand_layer', path: rel, bytes: size.bytes.value });
  }
  if (bytes === 0) {
    const reason = `the brand files could not be read: ${missing.join(', ')}`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  return sizeOf(bytes, 'kit', 'the brand core files');
}

/**
 * The project's README.
 */
function readmeOf(projectRoot, files) {
  if (projectRoot === null) {
    const reason = 'the run had no project root, so there was no README to read';
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  const path = join(projectRoot, 'README.md');
  if (!existsSync(path)) {
    const reason = 'the project has no README';
    return { bytes: gap('kit', reason), tokens: gap('kit', reason) };
  }
  const size = fileSize(path, 'kit', "the project's README");
  files.push({ part: 'readme', path: 'README.md', bytes: size.bytes.value ?? null });
  return size;
}

/**
 * The project's own files the part reads.
 */
function projectFilesOf(projectRoot, projectFiles, files) {
  const list = Array.isArray(projectFiles) ? projectFiles : [];
  if (projectRoot === null || list.length === 0) {
    const reason = projectRoot === null
      ? 'the run had no project root'
      : 'no project files were declared for this part';
    return { bytes: gap('kit', reason), tokens: gap('kit', reason), files: [] };
  }
  let bytes = 0;
  const read = [];
  const missing = [];
  for (const rel of list) {
    const path = join(projectRoot, rel);
    if (!existsSync(path)) {
      missing.push(rel);
      continue;
    }
    const size = fileSize(path, 'kit', `the project file ${rel}`);
    if (size.bytes.value === null) {
      missing.push(rel);
      continue;
    }
    bytes += size.bytes.value;
    read.push(rel);
    files.push({ part: 'project_files', path: rel, bytes: size.bytes.value });
  }
  if (read.length === 0) {
    const reason = `none of the declared project files could be read: ${missing.join(', ')}`;
    return { bytes: gap('kit', reason), tokens: gap('kit', reason), files: [] };
  }
  return { ...sizeOf(bytes, 'kit', 'the project files the part reads'), files: read, missing };
}

/**
 * The files a directory holds, for the caller that wants to look.
 */
export function listFiles(dir) {
  try {
    return readdirSync(dir, { withFileTypes: true })
      .filter((entry) => entry.isFile())
      .map((entry) => join(dir, entry.name))
      .sort();
  } catch {
    return [];
  }
}

/**
 * The path of a file relative to a root, for a report.
 */
export function relativePath(root, path) {
  try {
    return relative(root, path);
  } catch {
    return path;
  }
}
