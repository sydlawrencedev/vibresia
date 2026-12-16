/**
 * The readers.
 *
 * Something has to read the project before the kit can fill in the
 * answers. The kit has no model of its own — no key, no provider, no
 * dependency — so it asks something the person already has.
 *
 * There are three kinds, and they are tried in that order.
 *
 *   **Harnesses.** A command line agent the person has already set up:
 *   opencode, Claude Code, Codex, Gemini, Copilot, Cursor, Amp, goose,
 *   droid, crush, qwen, aider. No key and no cost beyond their own
 *   subscription, and they are usually the best reader, because they are
 *   the tool the person does the work in.
 *
 *   **APIs.** A key that is already in the environment: Anthropic,
 *   OpenAI, Gemini, OpenRouter, Groq, Mistral, DeepSeek, xAI, Azure. Most
 *   of them speak one protocol, so one adapter covers all of them.
 *
 *   **Local models.** Ollama, llama.cpp, LM Studio, or anything else
 *   speaking the OpenAI protocol on localhost. No key, no account, and
 *   nothing leaves the machine.
 *
 * Every reader says which one it was, so a person can see what read their
 * project — and the whole thing can be turned off.
 */

import { spawn, spawnSync } from 'node:child_process';

/**
 * A reader that did not answer, and why.
 *
 * **The reason is the whole point.** A reader that fails silently leaves
 * the person guessing: "could not read it" says that something went
 * wrong and nothing about what. So a failure carries the reason — the
 * harness's own words, the server's status code, the timeout — and the
 * kit says it out loud.
 */
export function failure(reason) {
  return { failed: true, reason: shorten(reason) };
}

/**
 * The one line of a failure worth reading.
 *
 * A harness writes more than its error to stderr — opencode prints its
 * build line before it complains — so the first line is not the one
 * that matters. The **last** line that looks like a complaint is; and
 * when none of them does, the last line of all is.
 *
 * The escape codes go, the whitespace goes, and the reason is cut to
 * fit. What is left is what the reader said about itself.
 */
function shorten(reason, limit = 160) {
  const lines = String(reason ?? '')
    .replace(/\u001b\[[0-9;?]*[A-Za-z]/g, '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '');
  if (lines.length === 0) return 'it did not answer';
  const complaint = lines.filter((line) => /error|fail|denied|quota|limit|unauthor|not found|timeout|timed out|expired|missing/i.test(line));
  const text = complaint.length > 0 ? complaint[complaint.length - 1] : lines[lines.length - 1];
  if (text.length <= limit) return text;
  return `${text.slice(0, limit - 1).trimEnd()}…`;
}

/**
 * The environment variable that names the model the opencode reader uses.
 *
 * **A reader can be told which model to use, and the environment is where
 * that lives.** It is a fact about the machine rather than the project,
 * and it is how CI says it too.
 *
 * It matters more than it sounds. `opencode run` does not use the model
 * in the global opencode config: it picks its own default, and that
 * default is a free-tier model. A person with a token plan — whose
 * interactive opencode works perfectly — gets "free usage limit
 * reached" from the command line, because the command line asked for
 * the free one.
 */
export const OPENCODE_MODEL_ENV = 'LUROS_OPENCODE_MODEL';

/**
 * The model named in the environment, or null.
 */
export function envModel(name) {
  const value = process.env[name];
  return typeof value === 'string' && value.trim() !== '' ? value.trim() : null;
}

/**
 * The reason a reader gives when the environment names no model.
 *
 * **The kit names no model.** A model name belongs to one vendor and goes
 * out of date, so the model comes from the environment, the same way the
 * key does. A reader with a key and no model says which variable is
 * missing, because a reader that fails silently leaves the person
 * guessing whether the key, the account or the model is the problem.
 *
 * @param {string} name the environment variable that names the model
 * @returns {string} the reason
 */
export function noModelNamed(name) {
  return `no model is named: set ${name} to the model you use`;
}

/**
 * The arguments the opencode reader runs with.
 *
 * The model goes on the command line, because the command line is the
 * thing that ignores the config.
 */
export function opencodeArgs(prompt, model = null) {
  const chosen = typeof model === 'string' && model.trim() !== '' ? model.trim() : null;
  return chosen === null ? ['run', prompt] : ['run', '--model', chosen, prompt];
}

/**
 * What to do about a reader that could not do the job.
 *
 * The reader's own message usually ends with "switch models" or "connect
 * a provider". That is advice, but not advice anybody can act on — the
 * person does not know which switch. So the kit says which one.
 *
 * The environment variable is the way in. It is a fact about the machine
 * rather than the project, and it is how a build server says it too.
 *
 * **A reason that already names the variable gets no advice.** The kit's
 * own "no model is named" reason says which one, and saying it twice is
 * noise.
 */
export function adviceFor(reader, why) {
  if (!reader || !reader.modelEnv) return null;
  if (!/model|quota|limit|provider|subscription|credit|plan|free usage/i.test(why ?? '')) return null;
  if (typeof why === 'string' && why.includes(reader.modelEnv)) return null;
  return `set ${reader.modelEnv} to the model you use`;
}

/**
 * Whether a command is on the machine.
 */
function hasCommand(command) {
  const result = spawnSync('sh', ['-c', `command -v ${command}`], { encoding: 'utf8' });
  return result.status === 0;
}

/**
 * Runs a command and returns its output, or null.
 *
 * **This is asynchronous on purpose.** A harness can take ten seconds to
 * answer, and while it is answering the person is looking at a terminal
 * that is not moving. A synchronous call blocks the event loop, so the
 * spinner that is supposed to be reporting the wait cannot draw itself —
 * the timer that would draw it does not get to run until the work is
 * already finished. The result was a terminal with a spinner that never
 * appeared, and a wait that looked like a hang.
 *
 * So the command runs as a child process and the wait is a promise. The
 * spinner draws while the child thinks.
 */
function runCommand(command, args, { cwd = null, timeoutMs = 120000 } = {}) {
  return new Promise((resolve) => {
    let child;
    try {
      child = spawn(command, args, {
        cwd,
        env: { ...process.env, NO_COLOR: '1' },
        // stdin is closed rather than held open: a child that waits for
        // input that will never come is a child that waits for ever.
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      resolve(null);
      return;
    }

    const chunks = [];
    const errors = [];
    let size = 0;
    let settled = false;
    const finish = (value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve(value);
    };

    const timer = setTimeout(() => {
      try { child.kill('SIGTERM'); } catch { /* it is already gone */ }
      const hard = setTimeout(() => {
        try { child.kill('SIGKILL'); } catch { /* it is already gone */ }
      }, 2000);
      if (hard.unref) hard.unref();
      finish(failure(`it took longer than ${Math.round(timeoutMs / 1000)}s and was stopped`));
    }, timeoutMs);
    if (timer.unref) timer.unref();

    child.stdout.on('data', (chunk) => {
      size += chunk.length;
      // A harness that will not stop talking is not a harness that is
      // going to answer.
      if (size <= 8 * 1024 * 1024) chunks.push(chunk);
    });
    // stderr is kept, not thrown away. It is where a harness says what
    // is wrong with it — no subscription, no quota, no model — and that
    // is the difference between a person fixing it and a person
    // wondering why it did not work.
    child.stderr.on('data', (chunk) => {
      if (errors.length < 32) errors.push(chunk);
    });
    child.on('error', (err) => finish(failure(err?.message ?? 'it could not be started')));
    child.on('close', (code) => {
      const said = Buffer.concat(errors).toString('utf8').trim();
      if (code !== 0) {
        finish(failure(said !== '' ? said : `it exited with code ${code}`));
        return;
      }
      const text = Buffer.concat(chunks).toString('utf8');
      if (text.trim() === '') {
        finish(failure(said !== '' ? said : 'it said nothing'));
        return;
      }
      finish(text);
    });
  });
}

/**
 * The readers, in the order they are tried.
 *
 * A reader is `{ name, kind, present, run }`. `present` must be cheap:
 * it is called for every reader before any of them runs.
 */
export const READERS = [
  // --- harnesses -------------------------------------------------------
  {
    name: 'opencode',
    kind: 'harness',
    modelEnv: OPENCODE_MODEL_ENV,
    present: () => hasCommand('opencode'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand(
      'opencode',
      opencodeArgs(prompt, envModel(OPENCODE_MODEL_ENV)),
      { cwd, timeoutMs },
    ),
  },
  {
    name: 'claude',
    kind: 'harness',
    present: () => hasCommand('claude'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('claude', ['--print', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'codex',
    kind: 'harness',
    present: () => hasCommand('codex'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('codex', ['exec', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'gemini',
    kind: 'harness',
    present: () => hasCommand('gemini'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('gemini', ['--prompt', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'copilot',
    kind: 'harness',
    present: () => hasCommand('copilot'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('copilot', ['--prompt', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'cursor-agent',
    kind: 'harness',
    present: () => hasCommand('cursor-agent'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('cursor-agent', ['--print', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'amp',
    kind: 'harness',
    present: () => hasCommand('amp'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('amp', ['-x', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'goose',
    kind: 'harness',
    present: () => hasCommand('goose'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('goose', ['run', '-t', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'droid',
    kind: 'harness',
    present: () => hasCommand('droid'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('droid', ['exec', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'crush',
    kind: 'harness',
    present: () => hasCommand('crush'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('crush', ['run', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'qwen',
    kind: 'harness',
    present: () => hasCommand('qwen'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('qwen', ['--prompt', prompt], { cwd, timeoutMs }),
  },
  {
    name: 'aider',
    kind: 'harness',
    present: () => hasCommand('aider'),
    run: (prompt, cwd, { timeoutMs } = {}) => runCommand('aider', ['--message', prompt, '--yes', '--no-auto-commits'], { cwd, timeoutMs }),
  },

  // --- APIs ------------------------------------------------------------
  {
    name: 'anthropic',
    kind: 'api',
    modelEnv: 'ANTHROPIC_MODEL',
    present: () => Boolean(process.env.ANTHROPIC_API_KEY),
    run: (prompt) => anthropic(prompt),
  },
  {
    name: 'openai',
    kind: 'api',
    modelEnv: 'OPENAI_MODEL',
    present: () => Boolean(process.env.OPENAI_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: process.env.OPENAI_BASE_URL ?? 'https://api.openai.com/v1',
      key: process.env.OPENAI_API_KEY,
      model: envModel('OPENAI_MODEL'),
      modelEnv: 'OPENAI_MODEL',
    }),
  },
  {
    name: 'gemini-api',
    kind: 'api',
    modelEnv: 'GEMINI_MODEL',
    present: () => Boolean(process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY),
    run: (prompt) => gemini(prompt),
  },
  {
    name: 'openrouter',
    kind: 'api',
    modelEnv: 'OPENROUTER_MODEL',
    present: () => Boolean(process.env.OPENROUTER_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://openrouter.ai/api/v1',
      key: process.env.OPENROUTER_API_KEY,
      model: envModel('OPENROUTER_MODEL'),
      modelEnv: 'OPENROUTER_MODEL',
    }),
  },
  {
    name: 'groq',
    kind: 'api',
    modelEnv: 'GROQ_MODEL',
    present: () => Boolean(process.env.GROQ_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.groq.com/openai/v1',
      key: process.env.GROQ_API_KEY,
      model: envModel('GROQ_MODEL'),
      modelEnv: 'GROQ_MODEL',
    }),
  },
  {
    name: 'mistral',
    kind: 'api',
    modelEnv: 'MISTRAL_MODEL',
    present: () => Boolean(process.env.MISTRAL_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.mistral.ai/v1',
      key: process.env.MISTRAL_API_KEY,
      model: envModel('MISTRAL_MODEL'),
      modelEnv: 'MISTRAL_MODEL',
    }),
  },
  {
    name: 'deepseek',
    kind: 'api',
    modelEnv: 'DEEPSEEK_MODEL',
    present: () => Boolean(process.env.DEEPSEEK_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.deepseek.com',
      key: process.env.DEEPSEEK_API_KEY,
      model: envModel('DEEPSEEK_MODEL'),
      modelEnv: 'DEEPSEEK_MODEL',
    }),
  },
  {
    name: 'xai',
    kind: 'api',
    modelEnv: 'XAI_MODEL',
    present: () => Boolean(process.env.XAI_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.x.ai/v1',
      key: process.env.XAI_API_KEY,
      model: envModel('XAI_MODEL'),
      modelEnv: 'XAI_MODEL',
    }),
  },
  {
    name: 'azure-openai',
    kind: 'api',
    modelEnv: 'AZURE_OPENAI_MODEL',
    present: () => Boolean(process.env.AZURE_OPENAI_API_KEY && process.env.AZURE_OPENAI_ENDPOINT),
    run: (prompt) => openAiCompatible(prompt, {
      base: `${process.env.AZURE_OPENAI_ENDPOINT}/openai`,
      key: process.env.AZURE_OPENAI_API_KEY,
      model: envModel('AZURE_OPENAI_MODEL'),
      modelEnv: 'AZURE_OPENAI_MODEL',
    }),
  },
  {
    name: 'together',
    kind: 'api',
    modelEnv: 'TOGETHER_MODEL',
    present: () => Boolean(process.env.TOGETHER_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.together.xyz/v1',
      key: process.env.TOGETHER_API_KEY,
      model: envModel('TOGETHER_MODEL'),
      modelEnv: 'TOGETHER_MODEL',
    }),
  },
  {
    name: 'fireworks',
    kind: 'api',
    modelEnv: 'FIREWORKS_MODEL',
    present: () => Boolean(process.env.FIREWORKS_API_KEY),
    run: (prompt) => openAiCompatible(prompt, {
      base: 'https://api.fireworks.ai/inference/v1',
      key: process.env.FIREWORKS_API_KEY,
      model: envModel('FIREWORKS_MODEL'),
      modelEnv: 'FIREWORKS_MODEL',
    }),
  },

  // --- local models ----------------------------------------------------
  {
    name: 'ollama',
    kind: 'local',
    present: () => hasCommand('ollama') || Boolean(process.env.OLLAMA_HOST),
    run: (prompt, cwd) => ollama(prompt, cwd),
  },
  {
    // **A local server serves the model it has loaded**, so it needs no
    // model named. One is taken from the environment when there is one.
    name: 'lmstudio',
    kind: 'local',
    modelEnv: 'LMSTUDIO_MODEL',
    present: () => Boolean(process.env.LMSTUDIO_API_KEY ?? process.env.LMSTUDIO_BASE_URL),
    run: (prompt) => openAiCompatible(prompt, {
      base: process.env.LMSTUDIO_BASE_URL ?? 'http://localhost:1234/v1',
      key: process.env.LMSTUDIO_API_KEY ?? 'lm-studio',
      model: envModel('LMSTUDIO_MODEL'),
      modelEnv: 'LMSTUDIO_MODEL',
      optional: true,
    }),
  },
  {
    name: 'llama.cpp',
    kind: 'local',
    modelEnv: 'LLAMA_CPP_MODEL',
    present: () => Boolean(process.env.LLAMA_CPP_BASE_URL),
    run: (prompt) => openAiCompatible(prompt, {
      base: process.env.LLAMA_CPP_BASE_URL,
      key: process.env.LLAMA_CPP_API_KEY ?? 'llama-cpp',
      model: envModel('LLAMA_CPP_MODEL'),
      modelEnv: 'LLAMA_CPP_MODEL',
      optional: true,
    }),
  },
];

/* ---------------------------------------------------------------------------
 * The protocols.
 * ------------------------------------------------------------------------ */

/**
 * A chat completion from anything that speaks the OpenAI protocol.
 *
 * One adapter covers OpenAI, OpenRouter, Groq, Mistral, DeepSeek, xAI,
 * Azure, Together, Fireworks, LM Studio and llama.cpp — which is most of
 * what a person might have a key or a server for.
 *
 * **The model comes from the environment, and a hosted provider needs
 * one.** A reader with a key and no model says which variable is missing
 * rather than sending a request that fails with a provider's own words
 * about it.
 *
 * A local server serves the model it has loaded, so `optional` sends the
 * request without naming one and lets the server choose.
 */
async function openAiCompatible(prompt, { base, key, model, modelEnv, optional = false }) {
  if (!base || !key) return null;
  if (!model && !optional) return failure(noModelNamed(modelEnv));
  try {
    const response = await fetch(`${base.replace(/\/+$/, '')}/chat/completions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: `Bearer ${key}`,
      },
      body: JSON.stringify({
        ...(model ? { model } : {}),
        messages: [{ role: 'user', content: prompt }],
        max_tokens: 1200,
        temperature: 0,
      }),
    });
    if (!response.ok) return failure(`the server answered ${response.status}`);
    const body = await response.json();
    const text = body?.choices?.[0]?.message?.content;
    return typeof text === 'string' ? text : failure('it answered with nothing');
  } catch (err) {
    return failure(err?.message ?? 'it could not be reached');
  }
}

/**
 * A message from Anthropic.
 */
async function anthropic(prompt) {
  const key = process.env.ANTHROPIC_API_KEY;
  if (!key) return null;
  const model = envModel('ANTHROPIC_MODEL');
  if (!model) return failure(noModelNamed('ANTHROPIC_MODEL'));
  try {
    const base = (process.env.ANTHROPIC_BASE_URL ?? 'https://api.anthropic.com/v1').replace(/\/+$/, '');
    const response = await fetch(`${base}/messages`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': key,
        'anthropic-version': '2023-06-01',
      },
      body: JSON.stringify({
        model,
        max_tokens: 1200,
        messages: [{ role: 'user', content: prompt }],
      }),
    });
    if (!response.ok) return failure(`the server answered ${response.status}`);
    const body = await response.json();
    const text = (body?.content ?? []).map((part) => part?.text ?? '').join('');
    return text === '' ? failure('it answered with nothing') : text;
  } catch (err) {
    return failure(err?.message ?? 'it could not be reached');
  }
}

/**
 * A reply from Gemini.
 */
async function gemini(prompt) {
  const key = process.env.GEMINI_API_KEY ?? process.env.GOOGLE_API_KEY;
  if (!key) return null;
  const model = envModel('GEMINI_MODEL');
  if (!model) return failure(noModelNamed('GEMINI_MODEL'));
  try {
    const base = (process.env.GEMINI_BASE_URL ?? 'https://generativelanguage.googleapis.com/v1beta').replace(/\/+$/, '');
    const response = await fetch(
      `${base}/models/${model}:generateContent`,
      {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify({
          contents: [{ parts: [{ text: prompt }] }],
          generationConfig: { maxOutputTokens: 1200, temperature: 0 },
        }),
      },
    );
    if (!response.ok) return failure(`the server answered ${response.status}`);
    const body = await response.json();
    const text = (body?.candidates?.[0]?.content?.parts ?? []).map((part) => part?.text ?? '').join('');
    return text === '' ? failure('it answered with nothing') : text;
  } catch (err) {
    return failure(err?.message ?? 'it could not be reached');
  }
}

/**
 * A reply from Ollama.
 *
 * The model is whichever one is pulled, unless the environment names one.
 */
async function ollama(prompt, cwd) {
  const host = process.env.OLLAMA_HOST ?? 'http://127.0.0.1:11434';
  const model = process.env.OLLAMA_MODEL ?? (await firstOllamaModel(host));
  if (!model) return failure('no model is pulled');
  try {
    const response = await fetch(`${host.replace(/\/+$/, '')}/api/generate`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        model,
        prompt,
        stream: false,
        options: { temperature: 0, num_predict: 1200 },
      }),
    });
    if (!response.ok) return failure(`the server answered ${response.status}`);
    const body = await response.json();
    return typeof body?.response === 'string' ? body.response : failure('it answered with nothing');
  } catch (err) {
    return failure(err?.message ?? 'it could not be reached');
  }
}

/** The first model Ollama has pulled. */
async function firstOllamaModel(host) {
  try {
    const response = await fetch(`${host.replace(/\/+$/, '')}/api/tags`);
    if (!response.ok) return null;
    const body = await response.json();
    const models = body?.models ?? [];
    if (models.length === 0) return null;
    // A model that has been pulled and is small is usually the one a person
    // wants for a quick read.
    const names = models.map((model) => model?.name).filter(Boolean);
    const preferred = names.find((name) => /llama|qwen|mistral|phi/i.test(name));
    return preferred ?? names[0];
  } catch {
    return null;
  }
}

/**
 * The readers that are on this machine.
 */
export function availableReaders() {
  return READERS.filter((reader) => {
    try {
      return reader.present();
    } catch {
      return false;
    }
  });
}

/**
 * The first reader that answers.
 *
 * Every reader is asked in turn, and the first one that answers is the one
 * that reads. A reader that fails is skipped, not reported — the point is
 * to read the project, not to diagnose the person's machine.
 *
 * There is a **budget**, and it is the whole of it. A reader that hangs —
 * a harness waiting for a login, a model thinking for a minute, an API
 * that never answers — must not hold the install open. The budget is the
 * time the whole reading may take, and each reader gets what is left of
 * it. When it runs out, the questions are asked without it.
 *
 * **Five minutes.** A reader that is working is usually working: the
 * first question on a big project takes a while, and a budget that cuts
 * it off at forty-five seconds reads the project's own README faster
 * than the kit does. Five minutes is long enough for a slow model and
 * short enough that a hung one does not hold the install open for ever.
 *
 * `onTry` is told which reader is being asked, before it is asked. A
 * reader can take ten seconds to answer, and a person watching a terminal
 * that is not moving cannot tell that from a hang. Being told which one is
 * working — and which one gave up — is the difference between waiting and
 * watching.
 */
export async function read(prompt, {
  cwd = null, only = null, readers = null, budgetMs = 300000, onTry = null, onFail = null,
} = {}) {
  const candidates = readers ?? (only === null
    ? availableReaders()
    : READERS.filter((reader) => reader.name === only));
  const deadline = Date.now() + budgetMs;

  for (const reader of candidates) {
    const left = deadline - Date.now();
    if (left <= 0) return null;
    if (onTry !== null) {
      try { onTry(reader); } catch { /* the status is not worth failing over */ }
    }
    let text = null;
    let why = null;
    try {
      const result = await withTimeout(
        reader.run(prompt, cwd, { timeoutMs: left }),
        left,
      );
      if (typeof result === 'string') {
        text = result;
      } else if (result && result.failed) {
        why = result.reason;
      } else {
        why = 'it did not answer';
      }
    } catch (err) {
      why = err?.message ?? 'it did not answer';
    }
    if (typeof text === 'string' && text.trim() !== '') {
      return { reader: reader.name, kind: reader.kind, text };
    }
    if (onFail !== null) {
      try { onFail(reader, why); } catch { /* the status is not worth failing over */ }
    }
  }
  return null;
}

/**
 * Gives up on a promise that will not finish.
 *
 * The work is not cancelled — it cannot be — but the caller stops waiting
 * for it, which is the part that matters.
 */
function withTimeout(promise, ms) {
  let timer;
  const guard = new Promise((_, reject) => {
    timer = setTimeout(() => reject(new Error(`it took longer than ${Math.round(ms / 1000)}s`)), ms);
    if (timer.unref) timer.unref();
  });
  return Promise.race([promise, guard]).finally(() => clearTimeout(timer));
}
