import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';

const specPath = process.argv[2];
if (!specPath) {
  console.error('Usage: node generate-ref.mjs <spec.json>');
  process.exit(2);
}

const key = (process.env.GEMINI_API_KEY || '').trim();
if (!key) {
  console.error('GEMINI_API_KEY is required');
  process.exit(2);
}

const spec = JSON.parse(await readFile(specPath, 'utf8'));
const outDir = path.dirname(specPath);
const outPath = path.join(outDir, 'raw', 'reference.png');

const model = process.env.IMAGE_MODEL || 'gemini-3-pro-image';
const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(key)}`;

const parts = [];
for (const refRel of spec.referenceImages || []) {
  const absRef = path.isAbsolute(refRel) ? refRel : path.resolve(refRel);
  const bytes = await readFile(absRef);
  const mime = absRef.toLowerCase().endsWith('.png') ? 'image/png' : 'image/jpeg';
  parts.push({ inlineData: { mimeType: mime, data: bytes.toString('base64') } });
}
parts.push({ text: spec.referencePrompt });

const body = {
  contents: [
    {
      role: 'user',
      parts,
    },
  ],
  generationConfig: {
    responseModalities: ['IMAGE'],
    imageConfig: {
      aspectRatio: '9:16',
    },
  },
};

console.log(`Generating reference portrait with ${model}...`);
const res = await fetch(url, {
  method: 'POST',
  headers: { 'Content-Type': 'application/json' },
  body: JSON.stringify(body),
});

const data = await res.json();
if (!res.ok) {
  console.error('HTTP', res.status, JSON.stringify(data).slice(0, 600));
  process.exit(1);
}

let imgB64 = null;
let mimeType = 'image/png';
for (const cand of data.candidates || []) {
  for (const part of cand.content?.parts || []) {
    if (part.inlineData?.data) {
      imgB64 = part.inlineData.data;
      mimeType = part.inlineData.mimeType || 'image/png';
      break;
    }
  }
}

if (!imgB64) {
  console.error('No image returned:', JSON.stringify(data).slice(0, 600));
  process.exit(1);
}

const ext = mimeType.includes('jpeg') ? '.jpg' : '.png';
const finalPath = outPath.replace(/\.png$/, ext);
await writeFile(finalPath, Buffer.from(imgB64, 'base64'));
console.log(`Saved reference portrait: ${finalPath} (${mimeType})`);
