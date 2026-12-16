/**
 * Frontmatter: the block of YAML a part carries at the top of its file.
 *
 * The kit has no dependencies, so there is no YAML library to borrow. This
 * module reads the subset of YAML the kit actually uses, and refuses
 * anything it does not understand rather than guessing — a part whose
 * frontmatter says `requires: [unclosed` is a part whose dependencies are
 * unknown, and an installer that guessed would install the wrong thing.
 *
 * The subset:
 *
 *   key: value            a scalar
 *   key: [a, b]           an inline sequence
 *   key:                  a nested block
 *     child: value
 *   key:                  a block sequence
 *     - item
 *     - item
 *   key: >                a folded scalar, one paragraph
 *   key: |                a literal scalar, lines kept
 *
 * Quoted scalars may be single or double quoted. A `#` starts a comment
 * outside a quoted scalar.
 */

/** A frontmatter error, with the line it was found on. */
export class FrontmatterError extends Error {
  constructor(message, line = null) {
    super(line === null ? message : `${message} (line ${line})`);
    this.name = 'FrontmatterError';
    this.line = line;
  }
}

/**
 * Splits a document into its frontmatter and its body.
 *
 * A document with no frontmatter is not an error: it simply has none, and
 * the caller decides whether that matters.
 */
export function splitFrontmatter(text) {
  const normalised = text.replace(/^﻿/, '');
  if (!normalised.startsWith('---')) return { raw: null, body: normalised };
  const lines = normalised.split('\n');
  let end = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i].trim() === '---') { end = i; break; }
  }
  if (end === -1) throw new FrontmatterError('The frontmatter is never closed');
  return {
    raw: lines.slice(1, end).join('\n'),
    body: lines.slice(end + 1).join('\n').replace(/^\n/, ''),
  };
}

/** Parses a document's frontmatter into a plain object. */
export function parseFrontmatter(text) {
  const { raw, body } = splitFrontmatter(text);
  if (raw === null) return { data: {}, body };
  return { data: parseYaml(raw), body };
}

/** Removes a comment that starts outside a quoted scalar. */
function stripComment(line) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === '#' && !inSingle && !inDouble && (i === 0 || /\s/.test(line[i - 1]))) {
      return line.slice(0, i);
    }
  }
  return line;
}

/** Reads a scalar, undoing the quoting. */
function readScalar(raw, line) {
  const text = raw.trim();
  if (text === '') return '';
  if (
    (text.startsWith('"') && text.endsWith('"') && text.length >= 2) ||
    (text.startsWith("'") && text.endsWith("'") && text.length >= 2)
  ) {
    const inner = text.slice(1, -1);
    return text[0] === '"' ? inner.replace(/\\"/g, '"').replace(/\\n/g, '\n') : inner.replace(/''/g, "'");
  }
  if (text === 'true') return true;
  if (text === 'false') return false;
  if (text === 'null' || text === '~') return null;
  if (/^-?\d+$/.test(text)) return Number(text);
  if (/^-?\d*\.\d+$/.test(text)) return Number(text);
  return text;
}

/** Reads an inline sequence: `[a, b, c]`. */
function readInlineSequence(raw, line) {
  const text = raw.trim();
  if (!text.startsWith('[')) throw new FrontmatterError('Expected a sequence', line);
  if (!text.endsWith(']')) throw new FrontmatterError('The sequence is never closed', line);
  const inner = text.slice(1, -1).trim();
  if (inner === '') return [];
  return splitTopLevel(inner).map((part) => readScalar(part, line));
}

/** Splits on commas that are not inside quotes or brackets. */
function splitTopLevel(text) {
  const out = [];
  let depth = 0;
  let inSingle = false;
  let inDouble = false;
  let current = '';
  for (const ch of text) {
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (!inSingle && !inDouble && (ch === '[' || ch === '{')) depth += 1;
    else if (!inSingle && !inDouble && (ch === ']' || ch === '}')) depth -= 1;
    if (ch === ',' && depth === 0 && !inSingle && !inDouble) {
      out.push(current);
      current = '';
      continue;
    }
    current += ch;
  }
  if (current.trim() !== '') out.push(current);
  return out;
}

/** The indent of a line, in spaces. Tabs are not allowed: YAML forbids them. */
function indentOf(line) {
  let n = 0;
  while (n < line.length && line[n] === ' ') n += 1;
  return n;
}

/**
 * Parses a block of YAML into a plain object.
 */
export function parseYaml(source) {
  const rawLines = source.split('\n');
  const lines = [];
  for (let i = 0; i < rawLines.length; i++) {
    const withoutComment = stripComment(rawLines[i]);
    if (withoutComment.trim() === '') continue;
    if (withoutComment.includes('\t')) {
      throw new FrontmatterError('A tab cannot be used for indentation', i + 1);
    }
    lines.push({ indent: indentOf(withoutComment), text: withoutComment.trim(), line: i + 1 });
  }
  if (lines.length === 0) return {};
  const [value, next] = parseBlock(lines, 0, lines[0].indent);
  if (next < lines.length) {
    throw new FrontmatterError('Unexpected indentation', lines[next].line);
  }
  return value;
}

/**
 * Parses a block at a given indentation, returning the value and the index
 * of the first line that is not part of it.
 */
function parseBlock(lines, start, indent) {
  if (start >= lines.length) return [{}, start];
  if (lines[start].text.startsWith('- ') || lines[start].text === '-') {
    return parseSequence(lines, start, indent);
  }
  return parseMapping(lines, start, indent);
}

function parseSequence(lines, start, indent) {
  const out = [];
  let i = start;
  while (i < lines.length && lines[i].indent === indent && (lines[i].text.startsWith('- ') || lines[i].text === '-')) {
    const { text, line } = lines[i];
    const rest = text === '-' ? '' : text.slice(2).trim();
    if (rest === '') {
      // A nested block under the dash.
      const childIndent = i + 1 < lines.length ? lines[i + 1].indent : indent;
      if (i + 1 < lines.length && childIndent > indent) {
        const [value, next] = parseBlock(lines, i + 1, childIndent);
        out.push(value);
        i = next;
        continue;
      }
      out.push(null);
      i += 1;
      continue;
    }
    // `- key: value` starts a mapping whose first key is on the dash line.
    const colon = findKeyColon(rest);
    if (colon !== -1) {
      const key = rest.slice(0, colon).trim();
      const valueText = rest.slice(colon + 1).trim();
      const entry = {};
      if (valueText === '') {
        const childIndent = i + 1 < lines.length ? lines[i + 1].indent : indent;
        if (i + 1 < lines.length && childIndent > indent) {
          const [value, next] = parseBlock(lines, i + 1, childIndent);
          entry[key] = value;
          i = next;
          out.push(entry);
          continue;
        }
        entry[key] = null;
      } else {
        entry[key] = readValue(valueText, line);
      }
      // Sibling keys of the same mapping, indented past the dash.
      i += 1;
      const childIndent = indent + 2;
      while (i < lines.length && lines[i].indent >= childIndent && !lines[i].text.startsWith('- ')) {
        const sibling = parseMapping(lines, i, lines[i].indent);
        Object.assign(entry, sibling[0]);
        i = sibling[1];
      }
      out.push(entry);
      continue;
    }
    out.push(readValue(rest, line));
    i += 1;
  }
  return [out, i];
}

/** The index of the colon that separates a key from its value, or -1. */
function findKeyColon(text) {
  let inSingle = false;
  let inDouble = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === "'" && !inDouble) inSingle = !inSingle;
    else if (ch === '"' && !inSingle) inDouble = !inDouble;
    else if (ch === ':' && !inSingle && !inDouble) {
      if (i + 1 >= text.length || /\s/.test(text[i + 1])) return i;
    }
  }
  return -1;
}

function readValue(text, line) {
  if (text.startsWith('[')) return readInlineSequence(text, line);
  if (text === '>' || text === '>-' || text === '|' || text === '|-') return text;
  return readScalar(text, line);
}

function parseMapping(lines, start, indent) {
  const out = {};
  let i = start;
  while (i < lines.length && lines[i].indent === indent) {
    const { text, line } = lines[i];
    if (text.startsWith('- ')) break;
    const colon = findKeyColon(text);
    if (colon === -1) throw new FrontmatterError(`"${text}" is not a key`, line);
    const key = readScalar(text.slice(0, colon).trim(), line);
    // **A repeated key is refused, not resolved.** YAML keeps the last one, so
    // a second `questions:` silently drops every answer the first one asked
    // for, and nothing says so.
    if (Object.prototype.hasOwnProperty.call(out, key)) {
      throw new FrontmatterError(`The key "${key}" appears twice, and the second would replace the first`, line);
    }
    const valueText = text.slice(colon + 1).trim();

    if (valueText === '>' || valueText === '>-' || valueText === '|' || valueText === '|-') {
      const folded = valueText[0] === '>';
      const [collected, next] = collectBlockScalar(lines, i + 1, indent, folded);
      out[key] = collected;
      i = next;
      continue;
    }

    if (valueText !== '') {
      out[key] = readValue(valueText, line);
      i += 1;
      continue;
    }

    // An empty value: either a nested block or an empty string.
    const childIndent = i + 1 < lines.length ? lines[i + 1].indent : indent;
    if (i + 1 < lines.length && childIndent > indent) {
      const [value, next] = parseBlock(lines, i + 1, childIndent);
      out[key] = value;
      i = next;
      continue;
    }
    if (i + 1 < lines.length && childIndent === indent && lines[i + 1].text.startsWith('- ')) {
      const [value, next] = parseSequence(lines, i + 1, indent);
      out[key] = value;
      i = next;
      continue;
    }
    out[key] = '';
    i += 1;
  }
  return [out, i];
}

/** Collects the lines of a block scalar. */
function collectBlockScalar(lines, start, indent, folded) {
  const collected = [];
  let i = start;
  while (i < lines.length && lines[i].indent > indent) {
    collected.push(lines[i].text);
    i += 1;
  }
  if (folded) {
    const paragraphs = [];
    let current = [];
    for (const line of collected) {
      if (line === '') { paragraphs.push(current.join(' ')); current = []; continue; }
      current.push(line);
    }
    paragraphs.push(current.join(' '));
    return [paragraphs.filter((p) => p !== '').join('\n\n'), i];
  }
  return [collected.join('\n'), i];
}
