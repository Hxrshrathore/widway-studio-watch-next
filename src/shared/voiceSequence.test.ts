import test from 'node:test';
import assert from 'node:assert/strict';
import {
  canAutoSubmitTranscript,
  computeWaveBarLevels,
  formatVoiceDuration,
  getProcessingStepStates,
  getVoiceErrorMessage,
  getVoicePhaseMeta,
  mergeTranscript,
} from './voiceSequence';

test('formatVoiceDuration formats milliseconds cleanly as m:ss', () => {
  assert.equal(formatVoiceDuration(0), '0:00');
  assert.equal(formatVoiceDuration(4900), '0:04');
  assert.equal(formatVoiceDuration(65000), '1:05');
  assert.equal(formatVoiceDuration(-500), '0:00');
});

test('mergeTranscript normalizes spaces and prevents duplicate trailing overlap', () => {
  assert.equal(mergeTranscript('which packages', 'have risk'), 'which packages have risk');
  assert.equal(mergeTranscript('', '  hello   world  '), 'hello world');
  assert.equal(mergeTranscript('high risk', 'high risk'), 'high risk');
  assert.equal(mergeTranscript('show me high risk', 'high risk'), 'show me high risk');
});

test('canAutoSubmitTranscript requires meaningful length', () => {
  assert.equal(canAutoSubmitTranscript(''), false);
  assert.equal(canAutoSubmitTranscript('  a '), false);
  assert.equal(canAutoSubmitTranscript('npm'), true);
  assert.equal(canAutoSubmitTranscript('Which packages are critical?'), true);
});

test('getProcessingStepStates tracks progression across all voice phases', () => {
  assert.deepEqual(
    getProcessingStepStates('connecting').map((s) => s.status),
    ['active', 'pending', 'pending']
  );
  assert.deepEqual(
    getProcessingStepStates('listening').map((s) => s.status),
    ['active', 'active', 'pending']
  );
  assert.deepEqual(
    getProcessingStepStates('transcribing').map((s) => s.status),
    ['done', 'active', 'pending']
  );
  assert.deepEqual(
    getProcessingStepStates('thinking').map((s) => s.status),
    ['done', 'done', 'active']
  );
  assert.deepEqual(
    getProcessingStepStates('result').map((s) => s.status),
    ['done', 'done', 'done']
  );
  assert.deepEqual(
    getProcessingStepStates('error', 'transcribe').map((s) => s.status),
    ['done', 'error', 'pending']
  );
  assert.deepEqual(
    getProcessingStepStates('error', 'analyze').map((s) => s.status),
    ['done', 'done', 'error']
  );
});

test('computeWaveBarLevels responds to live FFT bins and stays bounded in [0.06, 1]', () => {
  const quiet = new Uint8Array(64).fill(0);
  const loud = new Uint8Array(64).fill(220);

  const quietBars = computeWaveBarLevels(quiet, 28, 1.2, 'listening');
  const loudBars = computeWaveBarLevels(loud, 28, 1.2, 'listening');

  assert.equal(quietBars.length, 28);
  assert.equal(loudBars.length, 28);
  assert.ok(loudBars[14] > quietBars[14], 'center bar should rise sharply with loud input');
  assert.ok(loudBars[14] > loudBars[0], 'symmetric envelope should peak near the center');

  for (const v of [...quietBars, ...loudBars]) {
    assert.ok(v >= 0.06 && v <= 1, `bar amplitude ${v} out of range`);
  }

  const thinkingBars = computeWaveBarLevels(null, 24, 0.7, 'thinking');
  const transcribingBars = computeWaveBarLevels(null, 24, 0.4, 'transcribing');
  assert.equal(thinkingBars.length, 24);
  assert.equal(transcribingBars.length, 24);
});

test('getVoicePhaseMeta and getVoiceErrorMessage provide clean UI copy', () => {
  assert.equal(getVoicePhaseMeta('idle').showStage, false);
  assert.equal(getVoicePhaseMeta('listening').showStage, true);
  assert.equal(getVoicePhaseMeta('thinking').isActive, true);
  assert.ok(getVoiceErrorMessage('permission-denied').toLowerCase().includes('permission'));
  assert.ok(getVoiceErrorMessage('transcription-failed', 'Custom failure').includes('Custom failure'));
});
