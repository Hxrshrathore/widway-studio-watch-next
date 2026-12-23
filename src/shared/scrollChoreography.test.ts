import test from 'node:test';
import assert from 'node:assert/strict';
import { computePageScrollProgress, computeScrollMotion } from './scrollChoreography';

test('hero section starts completely arrived and exits gracefully when scrolled past top', () => {
  const initial = computeScrollMotion({ top: 56, height: 680, viewportHeight: 900, isHero: true });
  assert.equal(initial.state, 'active');
  assert.equal(initial.opacity, 1);
  assert.equal(initial.translateY, 0);
  assert.equal(initial.scale, 1);

  const exited = computeScrollMotion({ top: -640, height: 680, viewportHeight: 900, isHero: true });
  assert.equal(exited.state, 'exiting');
  assert.ok(exited.opacity < 0.35, `expected faded hero exit opacity, got ${exited.opacity}`);
  assert.ok(exited.translateY < -20, 'hero should lift upward on exit');
  assert.ok(exited.scale < 1, 'hero should scale down slightly on exit');
});

test('below-fold section transitions smoothly entering -> active -> exiting', () => {
  const entering = computeScrollMotion({ top: 860, height: 500, viewportHeight: 900 });
  assert.equal(entering.state, 'entering');
  assert.ok(entering.opacity < 0.6);
  assert.ok(entering.translateY > 15);
  assert.ok(entering.scale < 1);

  const active = computeScrollMotion({ top: 180, height: 500, viewportHeight: 900 });
  assert.equal(active.state, 'active');
  assert.equal(active.opacity, 1);
  assert.equal(active.translateY, 0);
  assert.equal(active.scale, 1);

  const exiting = computeScrollMotion({ top: -440, height: 500, viewportHeight: 900 });
  assert.equal(exiting.state, 'exiting');
  assert.ok(exiting.opacity < 0.6);
  assert.ok(exiting.translateY < -10);
});

test('reduced motion always locks section at razor-sharp resting state', () => {
  const frame = computeScrollMotion({
    top: 890,
    height: 500,
    viewportHeight: 900,
    reducedMotion: true,
  });
  assert.equal(frame.state, 'active');
  assert.equal(frame.opacity, 1);
  assert.equal(frame.translateY, 0);
  assert.equal(frame.scale, 1);
});

test('computePageScrollProgress clamps cleanly between 0 and 1', () => {
  assert.equal(computePageScrollProgress(0, 3000, 900), 0);
  assert.equal(computePageScrollProgress(1050, 3000, 900), 0.5);
  assert.equal(computePageScrollProgress(9999, 3000, 900), 1);
  assert.equal(computePageScrollProgress(100, 800, 900), 0);
});
