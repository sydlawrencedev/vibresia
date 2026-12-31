import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import os from 'node:os';
import path from 'node:path';

const specPath = process.argv[2];
const onlyClipId = process.argv[3] || null;
if (!specPath) {
  console.error('Usage: node generate_clip.mjs <spec.json> [clipId]');
  process.exit(2);
}

const key = (process.env.GEMINI_API_KEY || '').trim();
if (!key) {
  console.error('GEMINI_API_KEY is required');
  process.exit(2);
}

const spec = JSON.parse(await readFile(specPath, 'utf8'));
const outDir = path.dirname(specPath);
const rawDir = path.join(outDir, 'raw');
const metaDir = path.join(
  os.tmpdir(),
  'ugc-video-meta',
  createHash('sha1').update(path.resolve(outDir)).digest('hex').slice(0, 12),
);
await mkdir(metaDir, { recursive: true });

const refPng = path.join(rawDir, 'reference.png');
const refJpg = path.join(rawDir, 'reference.jpg');
const refPath = existsSync(refPng) ? refPng : existsSync(refJpg) ? refJpg : null;
const refMime = refPath?.endsWith('.jpg') ? 'image/jpeg' : 'image/png';

const model = process.env.VIDEO_MODEL || 'gemini-omni-1.2-flash';
const resolution = process.env.VIDEO_RESOLUTION || '720p';

async function generateOne(clip) {
  let prevId = null;
  if (clip.extendFrom && !process.env.NO_EXTEND) {
    const prevMetaPath = path.join(metaDir, `${clip.extendFrom}.meta.json`);
    if (existsSync(prevMetaPath)) {
      const prevMeta = JSON.parse(await readFile(prevMetaPath, 'utf8'));
      prevId = prevMeta.id || null;
    }
  }

  const input = [];
  if (!prevId && refPath) {
    const b64 = (await readFile(refPath)).toString('base64');
    input.push({ type: 'image', data: b64, mime_type: refMime });
  }
  input.push({ type: 'text', text: clip.prompt });

  const body = {
    model,
    input,
    store: true,
    response_format: {
      type: 'video',
      aspect_ratio: '9:16',
      resolution,
      duration: `${clip.duration}s`,
    },
  };
  if (prevId) {
    body.previous_interaction_id = prevId;
  }

  console.log(`Generating ${clip.id} (${clip.duration}s, 9:16, ${resolution}, ${model}${prevId ? ', extend=' + prevId.slice(0, 14) + '...' : ''})...`);
  const start = Date.now();
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/interactions?key=${encodeURIComponent(key)}`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(body),
    }
  );

  const rawText = await res.text();
  let parsed;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    throw new Error(`Non-JSON response (${res.status}): ${rawText.slice(0, 500)}`);
  }

  if (!res.ok || parsed.error) {
    throw new Error(`API error (${res.status}): ${JSON.stringify(parsed.error || parsed).slice(0, 600)}`);
  }

  // Extract inline base64 video or URI from steps/outputs
  let videoB64 = null;
  let videoUri = null;
  const containers = [
    ...(parsed.steps || []),
    ...(parsed.outputs ? [{ content: parsed.outputs }] : []),
  ];
  for (const step of containers) {
    const items = Array.isArray(step.content) ? step.content : [step];
    for (const part of items) {
      if (part?.type === 'video' && part.data) videoB64 = part.data;
      if (part?.type === 'video' && part.uri) videoUri = part.uri;
    }
  }

  // If still in progress, poll interaction GET endpoint
  let finalObj = parsed;
  if (!videoB64 && !videoUri && parsed.id && parsed.status && parsed.status !== 'completed' && parsed.status !== 'failed') {
    console.log(`Interaction ${parsed.id} status=${parsed.status}, polling...`);
    for (let i = 0; i < 60; i++) {
      await new Promise((r) => setTimeout(r, 5000));
      const pollRes = await fetch(
        `https://generativelanguage.googleapis.com/v1beta/interactions/${encodeURIComponent(parsed.id)}?key=${encodeURIComponent(key)}`
      );
      finalObj = await pollRes.json();
      if (finalObj.status === 'failed' || finalObj.error) {
        throw new Error(`Interaction failed: ${JSON.stringify(finalObj).slice(0, 500)}`);
      }
      const pContainers = [
        ...(finalObj.steps || []),
        ...(finalObj.outputs ? [{ content: finalObj.outputs }] : []),
      ];
      for (const step of pContainers) {
        const items = Array.isArray(step.content) ? step.content : [step];
        for (const part of items) {
          if (part?.type === 'video' && part.data) videoB64 = part.data;
          if (part?.type === 'video' && part.uri) videoUri = part.uri;
        }
      }
      if (videoB64 || videoUri || finalObj.status === 'completed') break;
    }
  }

  const outPath = path.join(rawDir, `${clip.id}.mp4`);
  if (videoB64) {
    await writeFile(outPath, Buffer.from(videoB64, 'base64'));
  } else if (videoUri) {
    const dlUrl = videoUri.includes('?') ? `${videoUri}&key=${encodeURIComponent(key)}` : `${videoUri}?key=${encodeURIComponent(key)}`;
    const dl = await fetch(dlUrl);
    if (!dl.ok) throw new Error(`Failed to download video URI (${dl.status})`);
    const buf = Buffer.from(await dl.arrayBuffer());
    await writeFile(outPath, buf);
  } else {
    const sanitized = JSON.stringify(finalObj, (k, v) => (k === 'data' && typeof v === 'string' && v.length > 100 ? `<${v.length} bytes>` : v));
    throw new Error(`No video found in response: ${sanitized.slice(0, 800)}`);
  }

  const elapsed = ((Date.now() - start) / 1000).toFixed(1);
  console.log(`Saved ${outPath} in ${elapsed}s (id=${finalObj.id || 'n/a'}, usage=${JSON.stringify(finalObj.usage || {})})`);
  await writeFile(
    path.join(metaDir, `${clip.id}.meta.json`),
    JSON.stringify({ id: finalObj.id, model, resolution, duration: clip.duration, usage: finalObj.usage || null }, null, 2)
  );
}

const clips = spec.clips.filter((c) => !onlyClipId || c.id === onlyClipId);
for (const clip of clips) {
  await generateOne(clip);
}
