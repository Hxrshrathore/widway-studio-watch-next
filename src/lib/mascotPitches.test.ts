import test from 'node:test';
import assert from 'node:assert/strict';
import {
  AUTO_NUDGE_INITIAL_DELAY_MS,
  AUTO_NUDGE_INTERVAL_MS,
  MAINTAINER_GITHUB_URL,
  MASCOT_PITCHES,
  pickNextPitch,
  shouldAutoNudge,
} from './mascotPitches';

test('pitch deck promotes both next-depwatcher Registry and Hxrshrathore with valid actions', () => {
  const registryPitches = MASCOT_PITCHES.filter((p) => p.category === 'registry');
  const maintainerPitches = MASCOT_PITCHES.filter((p) => p.category === 'maintainer');
  assert.ok(registryPitches.length >= 2);
  assert.ok(maintainerPitches.length >= 2);
  assert.ok(maintainerPitches.every((p) => p.action.type === 'external' && p.action.href.includes(MAINTAINER_GITHUB_URL)));
});

test('pickNextPitch alternates between Registry and maintainer without back-to-back duplicates', () => {
  const first = pickNextPitch({ context: 'landing' });
  const second = pickNextPitch({
    context: 'landing',
    lastPitchId: first.id,
    lastCategory: first.category,
    seenIds: [first.id],
  });
  const third = pickNextPitch({
    context: 'landing',
    lastPitchId: second.id,
    lastCategory: second.category,
    seenIds: [first.id, second.id],
  });

  assert.notEqual(second.id, first.id);
  assert.notEqual(second.category, first.category);
  assert.notEqual(third.id, second.id);
  assert.notEqual(third.category, second.category);
});

test('pickNextPitch honors preferCategory for double-click maintainer showcase', () => {
  const picked = pickNextPitch({
    context: 'docs',
    lastPitchId: 'registry-install',
    lastCategory: 'registry',
    preferCategory: 'maintainer',
  });
  assert.equal(picked.category, 'maintainer');
  assert.equal(picked.action.type, 'external');
});

test('pickNextPitch wraps cleanly after all context pitches have been seen', () => {
  const allIds = MASCOT_PITCHES.map((p) => p.id);
  const next = pickNextPitch({
    context: 'landing',
    lastPitchId: 'registry-install',
    lastCategory: 'registry',
    seenIds: allIds,
  });
  assert.notEqual(next.id, 'registry-install');
  assert.equal(next.category, 'maintainer');
});

test('shouldAutoNudge respects initial dwell, repeat interval, dismiss, hover, and minimized states', () => {
  const base = {
    elapsedMs: AUTO_NUDGE_INITIAL_DELAY_MS,
    hasShownAutoOnce: false,
    dismissedAuto: false,
    minimized: false,
    hovered: false,
    bubbleOpen: false,
  };
  assert.equal(shouldAutoNudge(base), true);
  assert.equal(shouldAutoNudge({ ...base, elapsedMs: AUTO_NUDGE_INITIAL_DELAY_MS - 1 }), false);
  assert.equal(shouldAutoNudge({ ...base, hasShownAutoOnce: true }), false);
  assert.equal(shouldAutoNudge({ ...base, hasShownAutoOnce: true, elapsedMs: AUTO_NUDGE_INTERVAL_MS }), true);
  assert.equal(shouldAutoNudge({ ...base, dismissedAuto: true }), false);
  assert.equal(shouldAutoNudge({ ...base, minimized: true }), false);
  assert.equal(shouldAutoNudge({ ...base, hovered: true }), false);
  assert.equal(shouldAutoNudge({ ...base, bubbleOpen: true }), false);
});
