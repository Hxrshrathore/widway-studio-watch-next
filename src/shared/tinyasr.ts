export const TINYASR_TARGET_SAMPLE_RATE = 16_000;
export const TINYASR_DEFAULT_PACK = 'en-ru-uk';
export const TINYASR_CHUNK_SAMPLES = 80_000; // 5 seconds at 16 kHz

export interface TinyAsrWord {
  text: string;
  start: number;
  end: number;
}

export interface TinyAsrLanguageOption {
  code: string;
  label: string;
}

export const TINYASR_SUPPORTED_LANGS: readonly TinyAsrLanguageOption[] = [
  { code: 'en', label: 'EN' },
  { code: 'ru', label: 'RU' },
  { code: 'uk', label: 'UK' },
];

/** Maps browser BCP-47 locales (e.g. en-US, ru-RU, uk-UA) to a single tinyasr pack code. */
export function resolveTinyAsrLang(rawLocale: string | undefined | null): string {
  const clean = String(rawLocale || '').trim().toLowerCase();
  const prefix = clean.split(/[-_]/)[0];
  if (prefix === 'ru' || prefix === 'uk' || prefix === 'en') return prefix;
  return 'en';
}

/** Checks RFC 1952 gzip magic bytes (0x1f 0x8b) so we never decompress twice. */
export function isGzipBuffer(bytes: Uint8Array): boolean {
  return bytes.length >= 2 && bytes[0] === 0x1f && bytes[1] === 0x8b;
}

/** Concatenates sequential Float32 PCM frames into one contiguous buffer. */
export function concatFloat32Chunks(chunks: readonly Float32Array[]): Float32Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Float32Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

/** Returns RMS amplitude (0..1) of a PCM chunk for real-time silence detection. */
export function computeRmsEnergy(samples: Float32Array): number {
  if (samples.length === 0) return 0;
  let sumSq = 0;
  for (let i = 0; i < samples.length; i++) {
    const s = samples[i];
    sumSq += s * s;
  }
  return Math.sqrt(sumSq / samples.length);
}

/** Pure linear resampler fallback from any sample rate to mono 16 kHz Float32 PCM. */
export function resampleLinearTo16k(
  samples: Float32Array,
  sourceRate: number,
  targetRate = TINYASR_TARGET_SAMPLE_RATE
): Float32Array {
  if (samples.length === 0 || !Number.isFinite(sourceRate) || sourceRate <= 0) {
    return new Float32Array(0);
  }
  if (Math.abs(sourceRate - targetRate) < 1) {
    return samples.slice();
  }
  const ratio = sourceRate / targetRate;
  const outLen = Math.max(1, Math.round(samples.length / ratio));
  const out = new Float32Array(outLen);
  for (let i = 0; i < outLen; i++) {
    const pos = i * ratio;
    const idx = Math.floor(pos);
    const frac = pos - idx;
    const s0 = samples[idx] ?? 0;
    const s1 = samples[Math.min(idx + 1, samples.length - 1)] ?? s0;
    out[i] = s0 + (s1 - s0) * frac;
  }
  return out;
}

/** Joins tinyasr word tokens into clean, single-spaced transcript text. */
export function formatTinyAsrWords(words: readonly TinyAsrWord[]): string {
  return words
    .map((w) => String(w?.text || '').trim())
    .filter(Boolean)
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim();
}
