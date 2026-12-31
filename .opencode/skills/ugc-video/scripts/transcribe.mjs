#!/usr/bin/env node
// Transcribe a clip with fal.ai Whisper, entirely locally.
//
// Why this exists: the video chain is cut with Gemini, but the audio QA gate
// should not depend on the same provider that made the footage. A take that
// clips its last word, stumbles on a brand name, or echoes a phrase has to be
// caught by a second opinion before a render is presented.
//
// Usage:
//   FAL_KEY=... node transcribe.mjs <video.mp4> [--json] [--out <file.json>]
//
// Requires: FAL_KEY, ffmpeg. Writes the transcript JSON beside the clip when
// --out is given, and always prints a human readable summary.

import { execFileSync } from 'node:child_process';
import { readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const args = process.argv.slice(2);
const asJson = args.includes('--json');
const outIdx = args.indexOf('--out');
const outPath = outIdx >= 0 ? args[outIdx + 1] : null;
const skip = new Set(['--json', '--out']);
if (outIdx >= 0) skip.add(args[outIdx + 1]);
const target = args.find((a) => !a.startsWith('--') && !skip.has(a));

if (!target) {
  console.error('Usage: node transcribe.mjs <video.mp4> [--json] [--out <file.json>]');
  process.exit(2);
}
if (!existsSync(target)) {
  console.error(`File not found: ${target}`);
  process.exit(2);
}

const key = (process.env.FAL_KEY || '').trim();
if (!key) {
  console.error('FAL_KEY is required');
  process.exit(2);
}

const tmpMp3 = path.join(os.tmpdir(), `ugc-transcribe-${process.pid}.mp3`);
execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', target, '-vn', '-ac', '1', '-ar', '16000', '-b:a', '64k', tmpMp3]);

const b64 = (await readFile(tmpMp3)).toString('base64');
await import('node:fs/promises').then((fs) => fs.unlink(tmpMp3));

const res = await fetch('https://fal.run/fal-ai/whisper', {
  method: 'POST',
  headers: { Authorization: `Key ${key}`, 'Content-Type': 'application/json' },
  body: JSON.stringify({ audio_url: `data:audio/mpeg;base64,${b64}` }),
});

const raw = await res.text();
let data;
try {
  data = JSON.parse(raw);
} catch {
  console.error(`Non-JSON response (${res.status}): ${raw.slice(0, 400)}`);
  process.exit(1);
}
if (!res.ok) {
  console.error(`fal.ai error (${res.status}): ${JSON.stringify(data).slice(0, 500)}`);
  process.exit(1);
}

const absTarget = path.resolve(target);
let shown = absTarget;
try {
  shown = path.relative(process.cwd(), absTarget) || absTarget;
} catch {
  shown = absTarget;
}

const result = {
  source: shown,
  text: (data.text || '').trim(),
  chunks: (data.chunks || []).map((c) => ({
    start: Number(c.timestamp?.[0] ?? 0),
    end: Number(c.timestamp?.[1] ?? 0),
    text: (c.text || '').trim(),
  })),
};

if (outPath) await writeFile(outPath, JSON.stringify(result, null, 2) + '\n');

if (asJson) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`TRANSCRIPT: ${result.text}`);
  for (const c of result.chunks) {
    console.log(`  ${c.start.toFixed(2)}-${c.end.toFixed(2)}  ${c.text}`);
  }
}
