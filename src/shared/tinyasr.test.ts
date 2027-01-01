import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeRmsEnergy,
  concatFloat32Chunks,
  formatTinyAsrWords,
  isGzipBuffer,
  resampleLinearTo16k,
  resolveTinyAsrLang,
} from './tinyasr';

test('isGzipBuffer detects RFC 1952 magic bytes and prevents double unpacking', () => {
  assert.equal(isGzipBuffer(new Uint8Array([0x1f, 0x8b, 0x08])), true);
  assert.equal(isGzipBuffer(new Uint8Array([0x00, 0x61, 0x73])), false);
  assert.equal(isGzipBuffer(new Uint8Array([0x1f])), false);
});

test('resolveTinyAsrLang maps BCP-47 locales to a single en-ru-uk code', () => {
  assert.equal(resolveTinyAsrLang('en-US'), 'en');
  assert.equal(resolveTinyAsrLang('en-IN'), 'en');
  assert.equal(resolveTinyAsrLang('ru-RU'), 'ru');
  assert.equal(resolveTinyAsrLang('uk_UA'), 'uk');
  assert.equal(resolveTinyAsrLang('fr-FR'), 'en');
  assert.equal(resolveTinyAsrLang(undefined), 'en');
});

test('concatFloat32Chunks, computeRmsEnergy, and resampleLinearTo16k produce valid PCM', () => {
  const merged = concatFloat32Chunks([new Float32Array([0.5, -0.5]), new Float32Array([0.5, -0.5])]);
  assert.equal(merged.length, 4);
  assert.ok(Math.abs(computeRmsEnergy(merged) - 0.5) < 1e-6);

  const tone48k = new Float32Array(4800).fill(0.25);
  const resampled = resampleLinearTo16k(tone48k, 48000, 16000);
  assert.equal(resampled.length, 1600);
  assert.ok(Math.abs(resampled[100] - 0.25) < 1e-6);
});

test('formatTinyAsrWords joins timed tokens cleanly', () => {
  const out = formatTinyAsrWords([
    { text: 'Good', start: 0, end: 0.24 },
    { text: 'morning,', start: 0.24, end: 0.6 },
    { text: '  everyone! ', start: 0.88, end: 1.08 },
  ]);
  assert.equal(out, 'Good morning, everyone!');
});
