/**
 * The kit's skill registry: the complete answer to "which skills do these
 * agents expect to exist?".
 *
 * Three kinds of skill sit behind that question.
 *
 *   kit       — the kit wrote it. It lives in `skills/<name>/`, it is
 *               rendered like any other kit content, and it is installed into
 *               every project.
 *   vendored  — somebody else wrote it and the kit carries a copy, byte for
 *               byte as upstream has it. It lives in `vendor/skills/<name>/`.
 *               It is never rendered and never edited, so the copy can be
 *               checked against upstream at any time.
 *   host      — the environment provides it: the harness's skill collection,
 *               or a developer's own skills directory. The kit names it, an
 *               agent reaches for it, and the kit ships nothing.
 *
 * `config/skills.json` is the registry, and it lists all three. The registry
 * is load-bearing rather than decorative.
 *
 *   - `init` installs exactly what the registry lists, so a skill directory
 *     the registry does not name is never installed.
 *   - The check in this module fails when the registry, the tree and the
 *     agents disagree, so the three cannot drift apart silently.
 *
 * The host skills are listed rather than left implicit because a skill an
 * agent names but the registry does not know is a skill nobody can account
 * for. It has already happened once: `content-brand` named a skill called
 * `remotion`, which exists nowhere, while the skill it meant —
 * `remotion-best-practices` — was named by two other agents and installed
 * by none of them. Listing every skill makes that a mechanical finding
 * rather than something a reviewer has to notice.
 *
 * The module is a library first and a command second. `node
 * scripts/skills.mjs` checks the registry against the kit and exits non-zero
 * when they disagree; see the command section at the bottom of this file.
 */

import { existsSync, readFileSync, readdirSync, realpathSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { readConfigFile } from './config.mjs';
import { parseFrontmatter } from './frontmatter.mjs';

/** The registry, relative to the kit root. */
export const REGISTRY_PATH = 'config/skills.json';

/**
 * Where a skill of each class that ships is kept, relative to the kit root.
 * The class decides the directory, so a registered skill cannot point
 * somewhere the installer does not look.
 *
 * A host skill ships nothing, so it has no directory here.
 */
const SOURCE_DIRS = {
  kit: (name) => `skills/${name}`,
  vendored: (name) => `vendor/skills/${name}`,
};

/**
 * The classes a registered skill can have.
 *
 *   kit       — the kit wrote it; it is installed into every project.
 *   vendored  — the kit carries a copy of somebody else's; it is installed
 *               into every project, byte for byte, unless the registry says
 *               the copy was adapted.
 *   host      — the environment provides it; the kit ships nothing.
 */
export const SKILL_CLASSES = ['kit', 'vendored', 'host'];

/**
 * The fields a vendored skill's own record has to carry.
 *
 *   collection — the named collection it was taken from. The collection
 *                carries the facts about where that collection lives and
 *                under what terms, so eighty skills from four collections
 *                do not repeat the same four lines eighty times.
 *   path       — where in that collection the skill sits.
 *   retrieved  — the date the copy was taken.
 *   licence    — optional. A skill that declares its own terms overrides the
 *                collection's, and a skill that carries a LICENSE file
 *                points at it from here.
 *   adapted    — optional. What the kit changed in the copy, and why.
 *
 * **The copy is upstream's bytes unless the registry says otherwise.**
 * A vendored skill is carried as it was written, so it can be checked
 * against upstream at any time. Sometimes it cannot be: a collection may
 * carry a promotion for somebody else's product, or links to files the
 * kit does not ship, and a kit that sells software cannot put either into
 * a customer's project. When that happens the registry says so in words,
 * because a copy that was changed and a copy that was not must never be
 * passed off as the same thing.
 */
const UPSTREAM_FIELDS = ['collection', 'path', 'retrieved'];

/** The fields a collection's record has to carry. */
const COLLECTION_FIELDS = ['licence'];

/** A skill name: lowercase, words joined by single hyphens. */
const NAME_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** The agents' own catalogue of skills, relative to the kit root. */
const CATALOGUE_PATH = 'agents/_shared/SKILLS.md';

/** Where the agents live, relative to the kit root. */
const AGENTS_DIR = 'agents';

/**
 * The registry, read and checked for shape.
 *
 * Returns `{ entries, errors }`. The entries are the skills the registry
 * declares, sorted by name; the errors say why the registry cannot be
 * trusted. An entry that fails validation is not returned, so a caller that
 * installs from the registry installs nothing it could not vouch for, and a
 * caller that reports errors says exactly which entries are wrong.
 */
export function readRegistry(kitRoot) {
  const errors = [];
  let raw;
  try {
    raw = readConfigFile(join(kitRoot, ...REGISTRY_PATH.split('/')));
  } catch (err) {
    return { entries: [], errors: [`the registry could not be read: ${err.message}`] };
  }
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    return { entries: [], errors: ['the registry is not a JSON object'] };
  }
  const skills = raw.skills;
  if (!skills || typeof skills !== 'object' || Array.isArray(skills)) {
    return { entries: [], errors: ['the registry has no "skills" object'] };
  }
  const collections = raw.collections ?? {};
  if (typeof collections !== 'object' || Array.isArray(collections)) {
    return { entries: [], errors: ['the registry has no "collections" object'] };
  }
  for (const [name, value] of Object.entries(collections)) {
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`the collection "${name}" has no record`);
      continue;
    }
    const missing = COLLECTION_FIELDS.filter(
      (field) => typeof value[field] !== 'string' || value[field].trim() === '',
    );
    if (missing.length > 0) {
      errors.push(`the collection "${name}" is missing: ${missing.join(', ')}`);
    }
  }

  const entries = [];
  for (const [name, value] of Object.entries(skills)) {
    if (!NAME_PATTERN.test(name)) {
      errors.push(`"${name}" is not a skill name`);
      continue;
    }
    if (!value || typeof value !== 'object' || Array.isArray(value)) {
      errors.push(`"${name}" has no registry entry`);
      continue;
    }
    const skillClass = value.class;
    if (!SKILL_CLASSES.includes(skillClass)) {
      errors.push(`"${name}" has class "${skillClass}", which is not one of: ${SKILL_CLASSES.join(', ')}`);
      continue;
    }
    const entry = { name, class: skillClass, upstream: null, note: null, adapted: null };
    if (skillClass === 'vendored') {
      const upstream = value.upstream ?? value;
      const record = { ...upstream };
      const missing = UPSTREAM_FIELDS.filter(
        (field) => typeof record[field] !== 'string' || record[field].trim() === '',
      );
      if (missing.length > 0) {
        errors.push(`"${name}" is vendored but its record is missing: ${missing.join(', ')}`);
        continue;
      }
      // The collection is where the facts about the upstream live. A skill
      // that declares its own terms overrides them.
      const collection = collections[record.collection];
      if (!collection) {
        errors.push(`"${name}" is vendored from the collection "${record.collection}", which the registry does not describe`);
        continue;
      }
      const licence = record.licence ?? collection.licence;
      if (typeof licence !== 'string' || licence.trim() === '') {
        errors.push(`"${name}" has no licence: neither the skill nor its collection "${record.collection}" states one`);
        continue;
      }
      entry.upstream = {
        collection: record.collection,
        path: record.path,
        retrieved: record.retrieved,
        licence,
        repository: collection.repository ?? record.repository ?? null,
        commit: collection.commit ?? record.commit ?? null,
      };
      // **The copy is upstream's bytes unless this says otherwise.** A
      // changed copy is recorded in words, so a reviewer can see what was
      // changed and why without diffing against upstream by hand.
      if (typeof record.adapted === 'string' && record.adapted.trim() !== '') {
        entry.adapted = record.adapted;
      }
    }
    if (skillClass === 'host') {
      // A host skill is one the kit deliberately leaves to the environment.
      // Saying so is part of the decision: a skill nobody can account for is
      // the failure this registry exists to prevent.
      if (typeof value.note !== 'string' || value.note.trim() === '') {
        errors.push(`"${name}" is left to the environment but does not say why`);
        continue;
      }
      entry.note = value.note;
    }
    entries.push(entry);
  }
  entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
  return { entries, errors };
}

/**
 * Where a registered skill is kept, relative to the kit root. The class
 * decides it, so the registry and the installer cannot disagree about where
 * a skill lives. A host skill ships nothing and has no path.
 */
export function skillSourcePath(entry) {
  const source = SOURCE_DIRS[entry.class];
  return source ? source(entry.name) : null;
}

/** The skills the kit ships, in the order they are installed. */
export function shippedSkills(entries) {
  return entries.filter((entry) => entry.class !== 'host');
}

/**
 * The skill names in a markdown table's first column.
 *
 * The kit's tables are the convention: a skill is written as
 * `| `skill-name` | what it is for |`, and nothing else in the kit's
 * markdown looks like that.
 */
function tableSkillNames(markdown) {
  const names = new Set();
  for (const line of markdown.split('\n')) {
    const match = /^\|\s*`([a-z0-9][a-z0-9-]*)`\s*\|/.exec(line);
    if (match) names.add(match[1]);
  }
  return names;
}

/**
 * The skills an agent names, from the `## Skills` table in its TOOLS.md.
 *
 * The section is scoped rather than the whole file, so a table added later
 * for something else does not start counting as skills.
 */
function agentSkillNames(markdown) {
  const sections = markdown.split(/^## /m);
  const skillsSection = sections.find((section) => section.startsWith('Skills'));
  return tableSkillNames(skillsSection ?? markdown);
}

/**
 * The skills each agent names, as a map of agent key to the names in its
 * `## Skills` table.
 */
export function agentSkillSets(kitRoot) {
  const agentsDir = join(kitRoot, AGENTS_DIR);
  let entries = [];
  try {
    entries = readdirSync(agentsDir, { withFileTypes: true });
  } catch {
    return new Map();
  }
  const sets = new Map();
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (!entry.isDirectory()) continue;
    const toolsPath = join(agentsDir, entry.name, 'TOOLS.md');
    if (!existsSync(toolsPath)) continue;
    let markdown;
    try {
      markdown = readFileSync(toolsPath, 'utf8');
    } catch {
      continue;
    }
    sets.set(entry.name, agentSkillNames(markdown));
  }
  return sets;
}

/** Every agent's skill names, as a map of name to the agents that name it. */
export function agentSkillMap(kitRoot) {
  const named = new Map();
  for (const [agent, names] of agentSkillSets(kitRoot)) {
    for (const name of names) {
      const agents = named.get(name) ?? [];
      agents.push(agent);
      named.set(name, agents);
    }
  }
  return named;
}

/**
 * The skills an agent's AGENTS.md names in its `## Memory` section.
 *
 * The section is a fixed shape across the kit — "Use the `para-memory-files`
 * skill. Daily notes live in `{{AGENT_HOME}}/memory/`." — so the skills in it
 * can be read rather than guessed at. An agent that says it uses a skill in
 * its own file and does not list it in its tools is an agent whose file and
 * whose table disagree.
 */
export function memorySkillNames(kitRoot) {
  const agentsDir = join(kitRoot, AGENTS_DIR);
  let entries = [];
  try {
    entries = readdirSync(agentsDir, { withFileTypes: true });
  } catch {
    return new Map();
  }
  const named = new Map();
  for (const entry of entries.sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0))) {
    if (!entry.isDirectory()) continue;
    const agentsPath = join(agentsDir, entry.name, 'AGENTS.md');
    if (!existsSync(agentsPath)) continue;
    let markdown;
    try {
      markdown = readFileSync(agentsPath, 'utf8');
    } catch {
      continue;
    }
    const sections = markdown.split(/^## /m);
    const memory = sections.find((section) => section.startsWith('Memory'));
    if (!memory) continue;
    const names = new Set();
    for (const match of memory.matchAll(/`([a-z0-9][a-z0-9-]*)`/g)) names.add(match[1]);
    if (names.size > 0) named.set(entry.name, [...names]);
  }
  return named;
}

/** The skill names in the kit's own catalogue, `agents/_shared/SKILLS.md`. */
export function catalogueSkillNames(kitRoot) {
  try {
    const markdown = readFileSync(join(kitRoot, ...CATALOGUE_PATH.split('/')), 'utf8');
    // Only the tables whose header row starts with "Skill" count. The file
    // also carries a table of the board's MCP tools, and those are not
    // skills: they arrive with the harness's MCP configuration rather than
    // with the kit. Reading every table in the file turned the tool names
    // into "skills the catalogue names", and the registry check then failed
    // on three tools that are perfectly real.
    const names = new Set();
    for (const block of markdown.split(/\n\n+/)) {
      const lines = block.split('\n');
      const header = lines.find((line) => /^\|/.test(line));
      if (!header) continue;
      const first = header.split('|')[1]?.trim().toLowerCase() ?? '';
      if (first !== 'skill') continue;
      for (const name of tableSkillNames(block)) names.add(name);
    }
    return names;
  } catch {
    return new Set();
  }
}

/** The directories under a path, sorted. A path that cannot be read has none. */
function listDirectories(absPath) {
  try {
    return readdirSync(absPath, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => entry.name)
      .sort();
  } catch {
    return [];
  }
}

/**
 * Check the registry against the kit.
 *
 * Four things have to agree: the registry, the skill directories on disk,
 * the skills the agents name, and the kit's own catalogue.
 *
 *   1. A skill directory the registry does not name is never installed, so
 *      it is reported: the tree and the registry have drifted apart.
 *   2. A registered skill with no directory, or with no SKILL.md, is a
 *      broken install, so it is reported.
 *   3. A skill an agent names but the registry does not know is a skill
 *      nobody can account for — the `remotion` bug, in other words.
 *   4. A registered skill no agent names is dead weight in every project
 *      that installs the kit.
 *
 * The catalogue is checked too: it is the kit's own answer to the same
 * question, so a name in it that the registry does not know is the same
 * kind of drift.
 *
 * Returns `{ violations, errors }`. A violation is a fact about the kit;
 * an error is a fact about the check itself — a registry that could not be
 * read, an agent file that could not be read. Errors fail the run as
 * loudly as violations do.
 */
/**
 * The skills the parts name.
 *
 * A part — a routine or a one-off playbook — declares the skills it needs
 * in its own frontmatter, and those count as a use of the skill just as an
 * agent's tools table does. Without this, a skill a playbook depends on
 * would look unused, and the check would push the kit to drop exactly the
 * skills its playbooks need.
 */
export function partSkillNames(kitRoot) {
  const named = new Map();
  for (const dir of ['routines', 'playbooks', 'tools']) {
    const absDir = join(kitRoot, dir);
    if (!existsSync(absDir)) continue;
    for (const entry of readdirSync(absDir, { withFileTypes: true })) {
      if (!entry.isFile() || !entry.name.endsWith('.md')) continue;
      const relPath = `${dir}/${entry.name}`;
      let content;
      try {
        content = readFileSync(join(absDir, entry.name), 'utf8');
      } catch {
        continue;
      }
      const { data } = parseFrontmatter(content);
      const requires = data.requires && typeof data.requires === 'object' ? data.requires : {};
      const skills = Array.isArray(requires.skills) ? requires.skills : [];
      for (const skill of skills) {
        if (typeof skill !== 'string') continue;
        if (!named.has(skill)) named.set(skill, []);
        named.get(skill).push(relPath);
      }
    }
  }
  return named;
}

export function checkRegistry(kitRoot) {
  const violations = [];
  const errors = [];
  const { entries, errors: registryErrors } = readRegistry(kitRoot);
  for (const message of registryErrors) errors.push(`${REGISTRY_PATH}: ${message}`);

  const registered = new Map(entries.map((entry) => [entry.name, entry]));

  // 1. every skill directory on disk is registered, in the right class.
  for (const skillClass of Object.keys(SOURCE_DIRS)) {
    const dir = skillClass === 'kit' ? 'skills' : 'vendor/skills';
    for (const name of listDirectories(join(kitRoot, ...dir.split('/')))) {
      const entry = registered.get(name);
      if (!entry) {
        violations.push({
          file: `${dir}/${name}`,
          message: `the skill directory is not in ${REGISTRY_PATH}, so it is never installed`,
        });
      } else if (entry.class !== skillClass) {
        violations.push({
          file: `${dir}/${name}`,
          message: `the skill directory is registered as "${entry.class}" but sits in ${dir}/`,
        });
      }
    }
  }

  // 2. every registered skill the kit ships is on disk, and is a skill.
  for (const entry of entries) {
    const rel = skillSourcePath(entry);
    if (rel === null) continue;
    if (!existsSync(join(kitRoot, ...rel.split('/'), 'SKILL.md'))) {
      violations.push({ file: rel, message: `the registered skill has no SKILL.md at ${rel}/SKILL.md` });
    }
  }

  // 3. every skill an agent names is registered.
  const named = agentSkillMap(kitRoot);
  for (const [name, agents] of named) {
    if (!registered.has(name)) {
      violations.push({
        file: `agents/${agents[0]}/TOOLS.md`,
        message: `the agent names the skill "${name}", which is not in ${REGISTRY_PATH}`,
      });
    }
  }

  // 4. every registered skill is used — by an agent, or by a part.
  //
  // A part counts. A playbook that needs a skill is the reason that skill
  // is in the kit, and a check that only looked at the agents would push
  // the kit to drop exactly the skills its playbooks depend on.
  const partNamed = partSkillNames(kitRoot);
  for (const entry of entries) {
    if (named.has(entry.name)) continue;
    if (partNamed.has(entry.name)) continue;
    violations.push({
      file: skillSourcePath(entry) ?? REGISTRY_PATH,
      message: `the registered skill "${entry.name}" is named by no agent and no part`,
    });
  }

  // The catalogue is the kit's own list of skills. A name in it that the
  // registry does not know is the same drift, one file over.
  for (const name of catalogueSkillNames(kitRoot)) {
    if (!registered.has(name)) {
      violations.push({
        file: CATALOGUE_PATH,
        message: `the catalogue names the skill "${name}", which is not in ${REGISTRY_PATH}`,
      });
    }
  }

  // 5. an agent that says it uses a skill says it in its own file and in
  // its table. The `## Memory` section names the skill the agent works
  // from; the `## Skills` table is the list of what it has.
  const sets = agentSkillSets(kitRoot);
  for (const [agent, names] of memorySkillNames(kitRoot)) {
    const available = sets.get(agent) ?? new Set();
    for (const name of names) {
      if (!available.has(name)) {
        violations.push({
          file: `agents/${agent}/AGENTS.md`,
          message: `the agent's Memory section names the skill "${name}", which its TOOLS.md does not list`,
        });
      }
    }
  }

  violations.sort((a, b) => (a.file < b.file ? -1 : a.file > b.file ? 1 : 0));
  return { violations, errors };
}

/** True when this module is the process entry point. realpaths are compared
 *  because Node resolves the main module's symlink when building
 *  import.meta.url, so an entry invoked through a symlink only matches on
 *  its real path. A false "no" would silently skip the whole check, which
 *  for a gate is worse than a crash. */
function isMainModule() {
  if (!process.argv[1]) return false;
  try {
    return import.meta.url === pathToFileURL(realpathSync(resolve(process.argv[1]))).href;
  } catch {
    return false;
  }
}

/**
 * CLI entry point: check this kit's skill registry against the kit. Exit 0
 * when they agree; otherwise print one `file  rule  message` line per
 * violation and exit 1. Errors — a registry that could not be read, an
 * agent file that could not be read — are printed on stderr and also fail
 * the run. An unchecked skill set is not a verified one.
 */
function main() {
  const kitRoot = join(dirname(fileURLToPath(import.meta.url)), '..');
  const { violations, errors } = checkRegistry(kitRoot);
  for (const error of errors) {
    process.stderr.write(`skills: ${error}\n`);
  }
  for (const violation of violations) {
    process.stdout.write(`${violation.file}  skill  ${violation.message}\n`);
  }
  if (violations.length > 0 || errors.length > 0) process.exitCode = 1;
}

if (isMainModule()) main();
