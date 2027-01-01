#!/usr/bin/env node
/**
 * Downloads the three tinyasr browser assets (~36.2 MB) and Apache-2.0 license
 * into public/tinyasr/ so browser-side speech-to-text runs locally with zero
 * audio ever leaving the user's device.
 *
 * Usage:
 *   npm run tinyasr:download
 *   node scripts/download-tinyasr.mjs --pack en-ru-uk --force
 */
import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const force = args.includes('--force');
const packIdx = args.indexOf('--pack');
const pack = packIdx !== -1 && args[packIdx + 1] ? args[packIdx + 1].trim() : 'en-ru-uk';

const OUT_DIR = path.resolve(process.cwd(), 'public', 'tinyasr');
fs.mkdirSync(OUT_DIR, { recursive: true });

const FILES = [
  {
    name: 'tinyasr.wasm',
    url: 'https://dkaraush.github.io/tinyasr/web/tinyasr.wasm',
  },
  {
    name: 'silero_vad.onnx.gz',
    url: 'https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/silero_vad.onnx.gz',
  },
  {
    name: `${pack}.tzf.gz`,
    url: `https://huggingface.co/TelegramMessenger/TinyASR/resolve/main/models/${encodeURIComponent(pack)}.tzf.gz`,
  },
  {
    name: 'LICENSE-tinyasr.txt',
    url: 'https://raw.githubusercontent.com/dkaraush/tinyasr/main/LICENSE',
  },
];

async function downloadFile({ name, url }) {
  const dest = path.join(OUT_DIR, name);
  if (fs.existsSync(dest) && !force) {
    const sizeMb = (fs.statSync(dest).size / (1024 * 1024)).toFixed(2);
    console.log(`skip   ${name} (${sizeMb} MB already exists)`);
    return;
  }
  console.log(`fetch  ${name} <- ${url}`);
  const res = await fetch(url, { redirect: 'follow' });
  if (!res.ok) {
    throw new Error(`Failed to download ${name}: HTTP ${res.status}`);
  }
  const buf = Buffer.from(await res.arrayBuffer());
  fs.writeFileSync(dest, buf);
  console.log(`saved  ${name} (${(buf.length / (1024 * 1024)).toFixed(2)} MB)`);
}

async function main() {
  console.log(`Installing tinyasr assets (pack: ${pack}) into ${OUT_DIR}...\n`);
  for (const file of FILES) {
    await downloadFile(file);
  }
  console.log('\nDone! tinyasr will now transcribe audio entirely inside the browser tab.');
}

main().catch((err) => {
  console.error(`tinyasr download error: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
