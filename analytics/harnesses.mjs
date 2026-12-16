/**
 * The harness landscape, and what each of them will tell us about a run.
 *
 * **The kit runs on somebody else's machine, on somebody else's account,
 * and most of those harnesses do not report what the run cost.** Twelve
 * command-line harnesses, a dozen API providers and three local servers are
 * all in scope, and they are not alike. Some print a usage block. Some
 * write a session file that has one in it. Some say nothing at all.
 *
 * So the kit asks each of them once, here, and records the answer rather
 * than discovering it per run. The classification is deliberately blunt:
 * a harness is either `response` (the thing it printed has usage in it),
 * `session` (it writes a file that has usage in it) or `none` (it does
 * not say). **There is no fourth category for "we could work it out".**
 *
 * The reader list itself is the kit's own, imported rather than copied, so
 * a harness added to `scripts/readers.mjs` is visible here without a second
 * edit. The classification is keyed by name and a harness the kit has
 * never heard of is treated as `none` — which is the safe direction, since
 * a wrong "none" produces a recorded gap and a wrong "response" produces a
 * wrong number.
 */

import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';

import { READERS } from '../scripts/readers.mjs';
import { gap, measured } from './measure.mjs';

/** How a harness can be asked what a run used. */
export const USAGE_SOURCES = ['response', 'session', 'none'];

/**
 * What each harness can be asked, keyed by reader name.
 *
 * `usage` says where the number comes from. `where` says where to look, in
 * words a person can follow. `verified` says whether the kit has confirmed
 * the shape it reads — an unverified entry is read defensively, and a
 * parse that does not match produces a gap rather than a wrong figure.
 *
 * The gap reason is written for the person reading the report, not for the
 * person writing the code: "this harness does not report usage" is a
 * sentence that can go in a document; "no usage field" is not.
 */
const CAPABILITIES = {
  // --- harnesses --------------------------------------------------------
  claude: {
    usage: 'response',
    where: 'the JSON that `claude --print --output-format json` prints',
    verified: true,
    note: 'The result object carries `usage` with input, output, cache creation and cache read counts, and `total_cost_usd`. The kit prefers the token counts and prices them itself, because the cost figure is the harness\'s own pricing and a customer on a plan may pay something else.',
  },
  opencode: {
    usage: 'session',
    where: 'the session store OpenCode writes under its own data directory',
    verified: false,
    note: 'The kit looks for a session file whose message entries carry a token block. The shape is read defensively: if the file is not there, or the entry does not have the fields, the run is recorded as a gap. Nothing is inferred from the file\'s size.',
  },
  codex: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Codex command line does not print a usage block, and the kit does not read its session store',
  },
  gemini: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Gemini command line does not print a usage block, and the kit does not read its session store',
  },
  copilot: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Copilot command line does not print a usage block, and the kit does not read its session store',
  },
  'cursor-agent': {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Cursor agent does not print a usage block, and the kit does not read its session store',
  },
  amp: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Amp command line does not print a usage block, and the kit does not read its session store',
  },
  goose: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the goose command line does not print a usage block, and the kit does not read its session store',
  },
  droid: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the droid command line does not print a usage block, and the kit does not read its session store',
  },
  crush: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the crush command line does not print a usage block, and the kit does not read its session store',
  },
  qwen: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the Qwen command line does not print a usage block, and the kit does not read its session store',
  },
  aider: {
    usage: 'none',
    where: null,
    verified: false,
    gap: 'the aider command line does not print a usage block, and the kit does not read its session store',
  },

  // --- APIs -------------------------------------------------------------
  anthropic: {
    usage: 'response',
    where: 'the `usage` object on the Messages response',
    verified: true,
    note: '`usage.input_tokens`, `usage.output_tokens`, `usage.cache_creation_input_tokens` and `usage.cache_read_input_tokens`. The last two are the cached counts, and they are reported separately because they are priced differently.',
  },
  'gemini-api': {
    usage: 'response',
    where: 'the `usageMetadata` object on the generateContent response',
    verified: true,
    note: '`promptTokenCount`, `candidatesTokenCount`, `totalTokenCount` and `cachedContentTokenCount`.',
  },
  openai: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: '`prompt_tokens`, `completion_tokens`, `total_tokens` and `prompt_tokens_details.cached_tokens`.',
  },
  openrouter: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape, plus a `usage.cost` block when the provider reports one.',
  },
  groq: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },
  mistral: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },
  deepseek: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape, plus `prompt_cache_hit_tokens` and `prompt_cache_miss_tokens`.',
  },
  xai: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },
  'azure-openai': {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },
  together: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },
  fireworks: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape.',
  },

  // --- local models -----------------------------------------------------
  ollama: {
    usage: 'response',
    where: 'the `prompt_eval_count` and `eval_count` fields on the generate response',
    verified: true,
    note: 'Ollama counts the tokens it evaluated. **There is no API bill** — the cost is the customer\'s own hardware and the time the call took.',
    local: true,
  },
  lmstudio: {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape. **There is no API bill** — the cost is the customer\'s own hardware and the time the call took.',
    local: true,
  },
  'llama.cpp': {
    usage: 'response',
    where: 'the `usage` object on the chat completion response',
    verified: true,
    note: 'The OpenAI shape. **There is no API bill** — the cost is the customer\'s own hardware and the time the call took.',
    local: true,
  },
};

/**
 * What every reader the kit knows about can be asked.
 *
 * A reader the kit has never heard of comes back as `none` with a gap
 * reason that says so, rather than being left out of the table. A harness
 * missing from the table is a harness whose runs will not be counted, and a
 * silent omission reads as "nothing ran".
 *
 * @returns {Array<{name: string, kind: string, usage: string, where: string|null, verified: boolean, note: string|null, gap: string|null, local: boolean}>}
 */
export function harnessCapabilities() {
  return READERS.map((reader) => {
    const known = CAPABILITIES[reader.name];
    if (known === undefined) {
      return {
        name: reader.name,
        kind: reader.kind,
        usage: 'none',
        where: null,
        verified: false,
        note: null,
        gap: 'the kit does not know how to ask this reader for its usage',
        local: reader.kind === 'local',
      };
    }
    return {
      name: reader.name,
      kind: reader.kind,
      usage: known.usage,
      where: known.where ?? null,
      verified: known.verified ?? false,
      note: known.note ?? null,
      gap: known.gap ?? null,
      local: known.local ?? reader.kind === 'local',
    };
  });
}

/**
 * What one reader can be asked.
 */
export function capabilityOf(name) {
  const found = harnessCapabilities().find((entry) => entry.name === name);
  if (found !== undefined) return found;
  return {
    name,
    kind: 'unknown',
    usage: 'none',
    where: null,
    verified: false,
    note: null,
    gap: 'the kit does not know this reader',
    local: false,
  };
}

/**
 * The usage of a run, read from what the reader printed.
 *
 * **Nothing is inferred.** A response without a usage block produces a gap
 * for every count, not a zero and not an estimate: a run that reported
 * nothing is a run nobody measured, and the two are different facts.
 *
 * The four counts are the ones a bill is made of, and they mean the same
 * thing at every provider:
 *
 *   input        — input tokens that were neither read from a cache nor
 *                  written to one.
 *   cached input — input tokens served from a cache.
 *   cache write  — input tokens written into a cache.
 *   output       — output tokens.
 *
 * The providers disagree about the arithmetic behind those names — a
 * provider that counts a cache hit inside its prompt count does not count
 * it twice — so each shape is read on its own terms and normalised here.
 *
 * @param {string} name the reader's name
 * @param {object} body the parsed response
 * @returns {{input: Measurement, cachedInput: Measurement, cacheWrite: Measurement, output: Measurement}}
 */
export function usageFromResponse(name, body) {
  const capability = capabilityOf(name);
  const empty = (reason) => ({
    input: gap(name, reason),
    cachedInput: gap(name, reason),
    cacheWrite: gap(name, reason),
    output: gap(name, reason),
  });
  if (capability.usage === 'none') {
    const reason = capability.gap ?? 'this reader does not report usage';
    return empty(reason);
  }
  if (body === null || typeof body !== 'object') {
    return empty('the response carried no usage block');
  }

  const usage = body.usage ?? body.usageMetadata ?? null;

  // **Anthropic.** The four counts are named differently from everything
  // else. Its input count excludes both cache counts, so nothing is
  // subtracted here.
  if (name === 'anthropic' || (usage && typeof usage.input_tokens === 'number')) {
    return {
      input: numberOrGap(usage?.input_tokens, name, 'the response reported no input token count'),
      cachedInput: numberOrGap(usage?.cache_read_input_tokens, name, 'the response reported no cache read count'),
      cacheWrite: numberOrGap(usage?.cache_creation_input_tokens, name, 'the response reported no cache write count'),
      output: numberOrGap(usage?.output_tokens, name, 'the response reported no output token count'),
    };
  }

  // **Gemini.** Its names are its own, and its prompt count includes the
  // cached ones, so the cached count is taken out of it.
  if (name === 'gemini-api' || (usage && typeof usage.promptTokenCount === 'number')) {
    const cached = usage?.cachedContentTokenCount;
    return {
      input: subtractCached(usage?.promptTokenCount, cached, name, 'the response reported no prompt token count'),
      cachedInput: numberOrGap(cached, name, 'the response reported no cached token count'),
      cacheWrite: gap(name, 'this provider does not report a cache write count'),
      output: numberOrGap(usage?.candidatesTokenCount, name, 'the response reported no candidate token count'),
    };
  }

  // **Ollama.** Two counts, named after what they counted.
  if (name === 'ollama' || typeof body.prompt_eval_count === 'number') {
    return {
      input: numberOrGap(body.prompt_eval_count, name, 'the response reported no prompt evaluation count'),
      cachedInput: gap(name, 'the response reported no cached token count'),
      cacheWrite: gap(name, 'the response reported no cache write count'),
      output: numberOrGap(body.eval_count, name, 'the response reported no evaluation count'),
    };
  }

  // **Everything that speaks the OpenAI protocol.** Its prompt count
  // includes the cached tokens, so the cached count is taken out of it.
  const cached = usage?.prompt_tokens_details?.cached_tokens ?? usage?.prompt_cache_hit_tokens ?? null;
  const prompt = usage?.prompt_tokens ?? body.prompt_tokens;
  const completion = usage?.completion_tokens ?? body.completion_tokens;
  return {
    input: subtractCached(prompt, cached, name, 'the response reported no prompt token count'),
    cachedInput: cached === null
      ? gap(name, 'the response reported no cached token count')
      : measured(cached, name, 'the cached token count on the response'),
    cacheWrite: gap(name, 'this provider does not report a cache write count'),
    output: numberOrGap(completion, name, 'the response reported no completion token count'),
  };
}

/**
 * The fresh input count: the provider's prompt count less the cached
 * tokens it already counted.
 *
 * When the cached count is unknown the fresh count is unknown too, because
 * the arithmetic cannot be done. **It is not zero** — a provider that does
 * not say how much of the prompt it cached has not said the prompt was
 * uncached.
 */
function subtractCached(prompt, cached, origin, reason) {
  if (typeof prompt !== 'number' || !Number.isFinite(prompt)) return gap(origin, reason);
  if (cached === null || typeof cached !== 'number') {
    return gap(origin, 'the provider did not report how much of the prompt was cached, so the fresh input count is not known');
  }
  return measured(Math.max(0, prompt - cached), origin, 'the prompt token count less the cached tokens the provider counted');
}

/**
 * A number that was there, or a gap that says it was not.
 */
function numberOrGap(value, origin, reason) {
  if (typeof value !== 'number' || !Number.isFinite(value)) return gap(origin, reason);
  return measured(value, origin, 'the token count on the response');
}

/**
 * The usage of a run, read from what Claude Code printed.
 *
 * Claude Code's own result object is read here rather than its cost
 * figure: the cost is priced on the harness's own terms, and a customer
 * on a plan, or through a reseller, is not billed at the list price the
 * harness assumes. The tokens are the part that is true either way.
 *
 * @param {object} body the parsed JSON Claude Code printed
 * @returns {{input: Measurement, cachedInput: Measurement, output: Measurement}}
 */
export function usageFromClaudeResult(body) {
  if (body === null || typeof body !== 'object' || body.usage === null || typeof body.usage !== 'object') {
    const reason = 'Claude Code printed no usage block';
    return {
      input: gap('claude', reason),
      cachedInput: gap('claude', reason),
      cacheWrite: gap('claude', reason),
      output: gap('claude', reason),
    };
  }
  const usage = body.usage;
  const input = typeof usage.input_tokens === 'number' ? usage.input_tokens : null;
  const output = typeof usage.output_tokens === 'number' ? usage.output_tokens : null;
  const cacheRead = typeof usage.cache_read_input_tokens === 'number' ? usage.cache_read_input_tokens : null;
  const cacheWrite = typeof usage.cache_creation_input_tokens === 'number' ? usage.cache_creation_input_tokens : null;
  return {
    input: numberOrGap(input, 'claude', 'Claude Code reported no input token count'),
    cachedInput: numberOrGap(cacheRead, 'claude', 'Claude Code reported no cache read count'),
    cacheWrite: numberOrGap(cacheWrite, 'claude', 'Claude Code reported no cache write count'),
    output: numberOrGap(output, 'claude', 'Claude Code reported no output token count'),
  };
}

/**
 * The usage of a run, read from a harness's own session store.
 *
 * **The read is defensive on purpose.** The kit does not know the shape of
 * every harness's session file, and a file that has been written by a
 * different version of that harness is not a file the kit should guess at.
 * So: a file that is not there, a line that does not parse, and an entry
 * with no token block all produce the same answer — a gap with a reason
 * that says what was not found.
 *
 * @param {string} name the reader's name
 * @param {string} directory the harness's session directory
 * @returns {{input: Measurement, cachedInput: Measurement, output: Measurement}}
 */
export function usageFromSession(name, directory) {
  const reason = `no usage was found in ${name}'s session store`;
  const empty = {
    input: gap(name, reason),
    cachedInput: gap(name, reason),
    cacheWrite: gap(name, reason),
    output: gap(name, reason),
  };
  if (typeof directory !== 'string' || directory.trim() === '') return empty;

  let entries;
  try {
    entries = readdirSync(directory, { withFileTypes: true });
  } catch {
    return empty;
  }
  const files = entries
    .filter((entry) => entry.isFile() && entry.name.endsWith('.jsonl'))
    .map((entry) => join(directory, entry.name))
    .sort();
  for (const file of files) {
    let text;
    try {
      text = readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const found = usageFromSessionText(text);
    if (found !== null) return found;
  }
  return empty;
}

/**
 * The token counts inside a session transcript, or null when there are
 * none.
 *
 * Both shapes the kit knows are looked for: a provider's own `usage`
 * block, and the `tokens` block a harness writes on its own message
 * entries. Anything else is ignored rather than guessed at.
 */
function usageFromSessionText(text) {
  let input = null;
  let output = null;
  let cached = null;
  let cacheWrite = null;
  for (const line of text.split('\n')) {
    if (line.trim() === '') continue;
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      continue;
    }
    const usage = entry?.usage
      ?? entry?.message?.usage
      ?? entry?.tokens
      ?? entry?.message?.tokens
      ?? null;
    if (usage === null || typeof usage !== 'object') continue;

    const found = usageFromResponse('anthropic', { usage });
    if (input === null && found.input.value !== null) input = found.input.value;
    if (output === null && found.output.value !== null) output = found.output.value;
    if (cached === null && found.cachedInput.value !== null) cached = found.cachedInput.value;
    if (cacheWrite === null && found.cacheWrite.value !== null) cacheWrite = found.cacheWrite.value;
  }
  if (input === null && output === null) return null;
  return {
    input: input === null
      ? gap('session', 'the session file held no input token count')
      : measured(input, 'session', 'the input token count on a session entry'),
    cachedInput: cached === null
      ? gap('session', 'the session file held no cached token count')
      : measured(cached, 'session', 'the cached token count on a session entry'),
    cacheWrite: cacheWrite === null
      ? gap('session', 'the session file held no cache write count')
      : measured(cacheWrite, 'session', 'the cache write token count on a session entry'),
    output: output === null
      ? gap('session', 'the session file held no output token count')
      : measured(output, 'session', 'the output token count on a session entry'),
  };
}

/**
 * Whether a directory exists and can be read.
 */
export function readableDirectory(path) {
  try {
    return statSync(path).isDirectory();
  } catch {
    return false;
  }
}
