import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_NUDGE_INITIAL_DELAY_MS,
  AUTO_NUDGE_INTERVAL_MS,
  MASCOT_PITCHES,
  WIDEWAY_STUDIO_URL,
  getPitchesForContext,
  pickNextPitch,
  shouldAutoNudge,
} from './mascotPitches';

test('pitch deck promotes both next-watch Registry and Wideway Studio with valid actions', () => {
  const registry = MASCOT_PITCHES.filter((p) => p.category === 'registry');
  const studio = MASCOT_PITCHES.filter((p) => p.category === 'studio');
  assert.ok(registry.length >= 2, 'Expected multiple Registry pitches');
  assert.ok(studio.length >= 2, 'Expected multiple Wideway Studio pitches');

  for (const pitch of studio) {
    assert.deepEqual(pitch.action, { type: 'external', href: WIDEWAY_STUDIO_URL });
  }
  for (const pitch of MASCOT_PITCHES) {
    assert.ok(pitch.kicker.trim().length > 0);
    assert.ok(pitch.message.trim().length > 10);
    assert.ok(pitch.ctaLabel.trim().length > 0);
  }
});

test('pickNextPitch alternates between Registry and Wideway Studio without back-to-back duplicates', () => {
  const first = pickNextPitch({ context: 'landing', seenIds: [] });
  assert.equal(first.category, 'registry');

  const second = pickNextPitch({
    context: 'landing',
    lastPitchId: first.id,
    lastCategory: first.category,
    seenIds: [first.id],
  });
  assert.equal(second.category, 'studio');
  assert.notEqual(second.id, first.id);

  const third = pickNextPitch({
    context: 'landing',
    lastPitchId: second.id,
    lastCategory: second.category,
    seenIds: [first.id, second.id],
  });
  assert.equal(third.category, 'registry');
  assert.notEqual(third.id, first.id);
});

test('pickNextPitch honors preferCategory for double-click Wideway Studio showcase', () => {
  const preferred = pickNextPitch({
    context: 'registry',
    lastPitchId: 'studio-build',
    preferCategory: 'studio',
  });
  assert.equal(preferred.category, 'studio');
  assert.notEqual(preferred.id, 'studio-build');
});

test('pickNextPitch wraps cleanly after all context pitches have been seen', () => {
  const pool = getPitchesForContext('landing');
  const allIds = pool.map((p) => p.id);
  const next = pickNextPitch({
    context: 'landing',
    lastPitchId: pool[0].id,
    lastCategory: pool[0].category,
    seenIds: allIds,
  });
  assert.notEqual(next.id, pool[0].id);
  assert.notEqual(next.category, pool[0].category);
});

test('shouldAutoNudge respects initial dwell, repeat interval, dismiss, hover, and minimized states', () => {
  assert.equal(
    shouldAutoNudge({
      elapsedMs: AUTO_NUDGE_INITIAL_DELAY_MS - 100,
      hasShownAutoOnce: false,
      dismissedAuto: false,
      minimized: false,
      hovered: false,
      bubbleOpen: false,
    }),
    false
  );

  assert.equal(
    shouldAutoNudge({
      elapsedMs: AUTO_NUDGE_INITIAL_DELAY_MS,
      hasShownAutoOnce: false,
      dismissedAuto: false,
      minimized: false,
      hovered: false,
      bubbleOpen: false,
    }),
    true
  );

  assert.equal(
    shouldAutoNudge({
      elapsedMs: AUTO_NUDGE_INTERVAL_MS - 1,
      hasShownAutoOnce: true,
      dismissedAuto: false,
      minimized: false,
      hovered: false,
      bubbleOpen: false,
    }),
    false
  );

  assert.equal(
    shouldAutoNudge({
      elapsedMs: AUTO_NUDGE_INTERVAL_MS,
      hasShownAutoOnce: true,
      dismissedAuto: true,
      minimized: false,
      hovered: false,
      bubbleOpen: false,
    }),
    false
  );

  assert.equal(
    shouldAutoNudge({
      elapsedMs: AUTO_NUDGE_INTERVAL_MS,
      hasShownAutoOnce: true,
      dismissedAuto: false,
      minimized: false,
      hovered: true,
      bubbleOpen: false,
    }),
    false
  );
});
