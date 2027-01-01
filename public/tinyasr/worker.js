/*
 * tinyasr Web Worker wrapper for browser-side, zero-server speech-to-text.
 * tinyasr is licensed under Apache-2.0 (https://github.com/dkaraush/tinyasr/blob/main/LICENSE).
 *
 * Host these three files under /tinyasr/ (or NEXT_PUBLIC_TINYASR_BASE_URL):
 *   - tinyasr.wasm
 *   - silero_vad.onnx.gz
 *   - en-ru-uk.tzf.gz (or another pack from https://tinyasr.net/language-packs)
 * Run `npm run tinyasr:download` to fetch them locally.
 */

const CACHE_NAME = 'next-watch-tinyasr-v1';
const CHUNK_SAMPLES = 80000; // 5 seconds at 16 kHz mono Float32 PCM

let wasm = null;
let models = 0;
let loadedKey = '';

// Recreate the view on every access because WASM memory grows while loading models.
const heap = () => new Uint8Array(wasm.memory.buffer);

const putBytes = (bytes) => {
  const ptr = wasm.tinyasr_alloc(bytes.length);
  heap().set(bytes, ptr);
  return ptr;
};

const readCString = (ptr) => {
  const h = heap();
  let end = ptr;
  while (h[end]) end++;
  return new TextDecoder().decode(h.slice(ptr, end));
};

async function fetchCachedArrayBuffer(url, label) {
  let cache = null;
  try {
    if (typeof caches !== 'undefined') {
      cache = await caches.open(CACHE_NAME);
      const hit = await cache.match(url);
      if (hit && hit.ok) {
        return await hit.arrayBuffer();
      }
    }
  } catch {
    cache = null;
  }

  const res = await fetch(url);
  if (!res.ok) {
    if (res.status === 404) {
      throw new Error(
        `Missing tinyasr asset "${label}" (${url}). Run \`npm run tinyasr:download\` to place the model files in public/tinyasr/.`
      );
    }
    throw new Error(`Failed to fetch ${label}: HTTP ${res.status}`);
  }

  const buffer = await res.arrayBuffer();
  if (cache) {
    try {
      await cache.put(
        url,
        new Response(buffer.slice(0), {
          headers: { 'Content-Type': res.headers.get('Content-Type') || 'application/octet-stream' },
        })
      );
    } catch {
      // Cache quota exceeded or opaque response — continue uncached
    }
  }
  return buffer;
}

async function unpackAsset(baseUrl, filename) {
  const url = `${baseUrl.replace(/\/$/, '')}/${filename}`;
  const raw = new Uint8Array(await fetchCachedArrayBuffer(url, filename));
  // Guard against double decompression when the server sets Content-Encoding: gzip.
  if (raw.length < 2 || raw[0] !== 0x1f || raw[1] !== 0x8b) {
    return raw;
  }
  const plain = new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(plain).arrayBuffer());
}

async function handleLoad(id, payload) {
  const baseUrl = String((payload && payload.baseUrl) || '/tinyasr').replace(/\/$/, '');
  const pack = String((payload && payload.pack) || 'en-ru-uk').trim();
  const key = `${baseUrl}|${pack}`;

  if (wasm && models && loadedKey === key) {
    self.postMessage({ id, type: 'loaded', reused: true });
    return;
  }

  self.postMessage({ id, type: 'progress', stage: 'loading-wasm', message: 'Loading speech engine…' });
  const env = { now: () => performance.now() / 1000 };
  const engineBuf = await fetchCachedArrayBuffer(`${baseUrl}/tinyasr.wasm`, 'tinyasr.wasm');
  wasm = (await WebAssembly.instantiate(engineBuf, { env })).instance.exports;

  self.postMessage({ id, type: 'progress', stage: 'loading-models', message: 'Loading voice model (cached locally)…' });
  const [asrBytes, vadBytes] = await Promise.all([
    unpackAsset(baseUrl, `${pack}.tzf.gz`),
    unpackAsset(baseUrl, 'silero_vad.onnx.gz'),
  ]);

  self.postMessage({ id, type: 'progress', stage: 'compiling', message: 'Preparing on-device recognizer…' });
  const asrPtr = putBytes(asrBytes);
  const vadPtr = putBytes(vadBytes);
  const errPtr = putBytes(new Uint8Array(256));
  models = wasm.tinyasr_load(asrPtr, asrBytes.length, vadPtr, vadBytes.length, errPtr, 256);
  const reason = readCString(errPtr);
  wasm.tinyasr_dealloc(asrPtr, asrBytes.length);
  wasm.tinyasr_dealloc(vadPtr, vadBytes.length);
  wasm.tinyasr_dealloc(errPtr, 256);

  if (!models) {
    throw new Error(reason || 'tinyasr_load failed.');
  }

  loadedKey = key;
  self.postMessage({ id, type: 'loaded', reused: false });
}

function handleTranscribe(id, payload) {
  if (!wasm || !models) {
    throw new Error('tinyasr model is not loaded yet.');
  }

  const pcm = payload.pcm instanceof Float32Array ? payload.pcm : new Float32Array(payload.pcm);
  const lang = String(payload.lang || 'en').trim();
  const beam = Number.isFinite(payload.beam) ? Math.max(1, Math.floor(payload.beam)) : 4;
  if (!lang) {
    throw new Error('A single language code (for example "en") is required.');
  }

  const startedAt = performance.now();
  const langBytes = new TextEncoder().encode(`${lang}\0`);
  const langPtr = putBytes(langBytes);
  const errPtr = putBytes(new Uint8Array(512));
  const file = wasm.tinyasr_file_new(models, langPtr, beam, errPtr, 512);
  const reason = readCString(errPtr);
  wasm.tinyasr_dealloc(langPtr, langBytes.length);
  wasm.tinyasr_dealloc(errPtr, 512);

  if (!file) {
    throw new Error(reason || 'tinyasr_file_new failed.');
  }

  const words = [];
  const drain = () => {
    let jsonPtr;
    while ((jsonPtr = wasm.tinyasr_file_next(file))) {
      const parsed = JSON.parse(readCString(jsonPtr));
      if (Array.isArray(parsed)) words.push(...parsed);
    }
  };

  try {
    for (let i = 0; i < pcm.length; i += CHUNK_SAMPLES) {
      const part = pcm.subarray(i, i + CHUNK_SAMPLES);
      const ptr = wasm.tinyasr_alloc(part.length * 4);
      new Float32Array(wasm.memory.buffer, ptr, part.length).set(part);
      wasm.tinyasr_file_push(file, ptr, part.length);
      wasm.tinyasr_dealloc(ptr, part.length * 4);
      drain();
    }
    wasm.tinyasr_file_finish(file);
    drain();
  } finally {
    wasm.tinyasr_file_free(file);
  }

  const elapsedSec = (performance.now() - startedAt) / 1000;
  const durationSec = pcm.length / 16000;
  self.postMessage({ id, type: 'result', words, durationSec, elapsedSec });
}

self.onmessage = async (event) => {
  const { id, type, ...payload } = event.data || {};
  try {
    if (type === 'load') {
      await handleLoad(id, payload);
    } else if (type === 'transcribe') {
      handleTranscribe(id, payload);
    } else {
      throw new Error(`Unknown tinyasr worker command: ${String(type)}`);
    }
  } catch (err) {
    self.postMessage({
      id,
      type: 'error',
      error: err instanceof Error ? err.message : String(err),
    });
  }
};
