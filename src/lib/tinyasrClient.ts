import {
  TINYASR_DEFAULT_PACK,
  TINYASR_TARGET_SAMPLE_RATE,
  formatTinyAsrWords,
  resampleLinearTo16k,
  type TinyAsrWord,
} from '../shared/tinyasr';

export interface TinyAsrProgressEvent {
  stage: 'loading-wasm' | 'loading-models' | 'compiling';
  message: string;
}

export interface TinyAsrTranscriptionResult {
  words: TinyAsrWord[];
  text: string;
  durationSec: number;
  elapsedSec: number;
}

interface PendingRequest {
  resolve: (value: unknown) => void;
  reject: (err: Error) => void;
  onProgress?: (ev: TinyAsrProgressEvent) => void;
}

let workerInstance: Worker | null = null;
let loadedKey: string | null = null;
let nextRequestId = 1;
const pending = new Map<number, PendingRequest>();

function getDefaultBaseUrl(): string {
  const envUrl =
    typeof process !== 'undefined' ? process.env.NEXT_PUBLIC_TINYASR_BASE_URL : undefined;
  return (envUrl && envUrl.trim()) || '/tinyasr';
}

function getWorker(): Worker {
  if (typeof window === 'undefined' || typeof Worker === 'undefined') {
    throw new Error('On-device Web Worker speech recognition is unavailable in this browser.');
  }
  if (!workerInstance) {
    workerInstance = new Worker('/tinyasr/worker.js');
    workerInstance.onmessage = (event: MessageEvent) => {
      const data = event.data as {
        id: number;
        type: 'progress' | 'loaded' | 'result' | 'error';
        stage?: TinyAsrProgressEvent['stage'];
        message?: string;
        words?: TinyAsrWord[];
        durationSec?: number;
        elapsedSec?: number;
        error?: string;
      };
      const entry = pending.get(data.id);
      if (!entry) return;

      if (data.type === 'progress') {
        entry.onProgress?.({
          stage: data.stage || 'loading-models',
          message: data.message || 'Preparing speech model…',
        });
        return;
      }

      pending.delete(data.id);
      if (data.type === 'error') {
        entry.reject(new Error(data.error || 'tinyasr transcription error.'));
      } else {
        entry.resolve(data);
      }
    };
    workerInstance.onerror = (ev) => {
      const err = new Error(ev.message || 'tinyasr worker crashed unexpectedly.');
      for (const [, entry] of pending.entries()) {
        entry.reject(err);
      }
      pending.clear();
      workerInstance?.terminate();
      workerInstance = null;
      loadedKey = null;
    };
  }
  return workerInstance;
}

function sendWorkerMessage<T>(
  payload: Record<string, unknown>,
  transfer: Transferable[] = [],
  onProgress?: (ev: TinyAsrProgressEvent) => void
): Promise<T> {
  const worker = getWorker();
  const id = nextRequestId++;
  return new Promise<T>((resolve, reject) => {
    pending.set(id, {
      resolve: resolve as (v: unknown) => void,
      reject,
      onProgress,
    });
    worker.postMessage({ id, ...payload }, transfer);
  });
}

export function isTinyAsrSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof WebAssembly !== 'undefined' &&
    typeof Worker !== 'undefined' &&
    typeof DecompressionStream !== 'undefined'
  );
}

export function isTinyAsrReady(pack = TINYASR_DEFAULT_PACK): boolean {
  const key = `${getDefaultBaseUrl().replace(/\/$/, '')}|${pack}`;
  return loadedKey === key && workerInstance !== null;
}

/** Lazily fetches, caches, and initializes tinyasr inside a dedicated Web Worker. */
export async function loadTinyAsr(options?: {
  baseUrl?: string;
  pack?: string;
  onProgress?: (ev: TinyAsrProgressEvent) => void;
}): Promise<void> {
  if (!isTinyAsrSupported()) {
    throw new Error(
      'This browser does not support WebAssembly + Web Workers + DecompressionStream needed for local tinyasr.'
    );
  }
  const baseUrl = (options?.baseUrl || getDefaultBaseUrl()).replace(/\/$/, '');
  const pack = (options?.pack || TINYASR_DEFAULT_PACK).trim();
  const key = `${baseUrl}|${pack}`;
  if (loadedKey === key && workerInstance) return;

  await sendWorkerMessage(
    { type: 'load', baseUrl, pack },
    [],
    options?.onProgress
  );
  loadedKey = key;
}

/**
 * Transcribes mono 16 kHz Float32 PCM (-1..1) entirely inside the browser tab.
 * Never sends audio to any server.
 */
export async function transcribeWithTinyAsr(
  pcm16k: Float32Array,
  lang: string,
  beam = 4
): Promise<TinyAsrTranscriptionResult> {
  const copy = new Float32Array(pcm16k);
  const res = await sendWorkerMessage<{
    words: TinyAsrWord[];
    durationSec: number;
    elapsedSec: number;
  }>({ type: 'transcribe', pcm: copy, lang, beam }, [copy.buffer]);

  const words = Array.isArray(res.words) ? res.words : [];
  return {
    words,
    text: formatTinyAsrWords(words),
    durationSec: res.durationSec,
    elapsedSec: res.elapsedSec,
  };
}

/** Resamples any decoded AudioBuffer into mono 16 kHz Float32 PCM for tinyasr. */
export async function resampleAudioBufferTo16kMono(audio: AudioBuffer): Promise<Float32Array> {
  if (audio.numberOfChannels === 1 && audio.sampleRate === TINYASR_TARGET_SAMPLE_RATE) {
    return audio.getChannelData(0).slice();
  }
  if (typeof OfflineAudioContext !== 'undefined') {
    const length = Math.max(1, Math.ceil(audio.duration * TINYASR_TARGET_SAMPLE_RATE));
    const off = new OfflineAudioContext(1, length, TINYASR_TARGET_SAMPLE_RATE);
    const src = off.createBufferSource();
    src.buffer = audio;
    src.connect(off.destination);
    src.start();
    const rendered = await off.startRendering();
    return rendered.getChannelData(0).slice();
  }
  return resampleLinearTo16k(audio.getChannelData(0), audio.sampleRate, TINYASR_TARGET_SAMPLE_RATE);
}

/** Converts any browser-playable audio/video File into mono 16 kHz Float32 PCM. */
export async function decodeAudioFileTo16kMono(file: Blob): Promise<Float32Array> {
  const AudioCtx =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  const ctx = new AudioCtx();
  try {
    const decoded = await ctx.decodeAudioData(await file.arrayBuffer());
    return await resampleAudioBufferTo16kMono(decoded);
  } finally {
    await ctx.close().catch(() => {});
  }
}
