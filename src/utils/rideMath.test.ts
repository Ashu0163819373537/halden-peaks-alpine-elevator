import test from 'node:test';
import assert from 'node:assert/strict';
import {
  clamp,
  computeCoverSize,
  easeInOutQuad,
  evalFlightState,
  evalLayerState,
  evalUIState,
  formatMinutesAsClock,
  projectTagPoint,
  scrollToTime,
  timeToScroll,
} from './rideMath';
import { IMG_AR, T_END } from './rideData';

test('scrollToTime and timeToScroll round-trip within bounds', () => {
  const scrollH = 10400;
  const innerH = 900;
  assert.equal(scrollToTime(0, scrollH, innerH), 0);
  // Last 4% of scroll holds at T_END
  assert.equal(scrollToTime(scrollH - innerH, scrollH, innerH), T_END);
  const midT = 5.2;
  const y = timeToScroll(midT, scrollH, innerH);
  assert.ok(Math.abs(scrollToTime(y, scrollH, innerH) - midT) < 0.001);
});

test('easeInOutQuad hits endpoints and midpoint', () => {
  assert.equal(easeInOutQuad(-1), 0);
  assert.equal(easeInOutQuad(0), 0);
  assert.equal(easeInOutQuad(0.5), 0.5);
  assert.equal(easeInOutQuad(1), 1);
  assert.equal(easeInOutQuad(2), 1);
});

test('computeCoverSize always covers viewport with IMG_AR ratio', () => {
  const wide = computeCoverSize(1440, 900, IMG_AR);
  assert.ok(wide.iw >= 1440 && wide.ih >= 900);
  assert.equal(wide.ih, 900);
  assert.ok(wide.iw > 1440);

  const tall = computeCoverSize(390, 844, IMG_AR);
  assert.ok(tall.iw >= 390 && tall.ih >= 844);
  assert.equal(tall.ih, 844);
  assert.ok(tall.iw > 1400);
});

test('evalLayerState keeps hero visible at t=0 and finale visible at t=10', () => {
  const hero = evalLayerState(0, 0, 1440, 900);
  assert.equal(hero.opacity, 1);
  assert.equal(hero.visible, true);

  const otherAt0 = evalLayerState(3, 0, 1440, 900);
  assert.equal(otherAt0.opacity, 0);
  assert.equal(otherAt0.visible, false);

  const finale = evalLayerState(6, 10, 1440, 900);
  assert.equal(finale.opacity, 1);
  assert.equal(finale.visible, true);
});

test('evalLayerState clamps pan so edges never show', () => {
  const W = 1440;
  const H = 900;
  for (let k = 0; k <= 6; k++) {
    for (let t = 0; t <= 10; t += 0.25) {
      const s = evalLayerState(k, t, W, H);
      const { iw, ih } = computeCoverSize(W, H, IMG_AR);
      const maxX = Math.max(0, (iw * s.scale - W) / 2 / W) + 1e-6;
      const maxY = Math.max(0, (ih * s.scale - H) / 2 / H) + 1e-6;
      assert.ok(Math.abs(s.panX) <= maxX, `panX overflow k=${k} t=${t}`);
      assert.ok(Math.abs(s.panY) <= maxY, `panY overflow k=${k} t=${t}`);
    }
  }
});

test('evalFlightState respects spans, hold frames, and 9.0-9.3 fade', () => {
  assert.equal(evalFlightState(0.5).active, false);
  const c0 = evalFlightState(1.75);
  assert.equal(c0.active, true);
  assert.equal(c0.clipIndex, 0);
  assert.ok(Math.abs(c0.progress - 0.5) < 0.001);
  assert.equal(c0.isHold, false);

  const hold0 = evalFlightState(2.38);
  assert.equal(hold0.clipIndex, 0);
  assert.equal(hold0.progress, 1);
  assert.equal(hold0.isHold, true);

  const fade = evalFlightState(9.15);
  assert.equal(fade.active, true);
  assert.equal(fade.clipIndex, 4);
  assert.ok(Math.abs(fade.opacity - 0.5) < 0.001);

  assert.equal(evalFlightState(9.4).active, false);
});

test('projectTagPoint maps center (0.5, 0.5) to viewport center when pan is zero', () => {
  const layer = evalLayerState(0, 0, 1440, 900);
  const pt = projectTagPoint(0.5, 0.5, layer, 1440, 900);
  assert.ok(Math.abs(pt.x - 720) < 0.01);
  assert.ok(Math.abs(pt.y - 450) < 0.01);
});

test('evalUIState drives floor counter, golden hour clock, and finale', () => {
  const heroUI = evalUIState(0);
  assert.equal(heroUI.heroVisible, true);
  assert.equal(heroUI.finaleOn, false);
  assert.equal(heroUI.stageScene, 'hero');

  const l32UI = evalUIState(6.1);
  assert.equal(l32UI.counterNum, '32');
  assert.equal(l32UI.statShow, true);
  assert.equal(l32UI.resiShow, true);

  const l48UI = evalUIState(7.375);
  assert.equal(l48UI.timelineShow, true);
  assert.equal(l48UI.dashesShow, false);
  assert.ok(l48UI.timelineClock >= '18:00' && l48UI.timelineClock <= '18:30');

  assert.equal(evalUIState(9.2).finaleOn, true);

  const finUI = evalUIState(10);
  assert.equal(finUI.finaleOn, true);
  assert.equal(finUI.traceScaleY, 1);
  assert.equal(finUI.traceOpacity, 1);

  assert.equal(formatMinutesAsClock(16 * 60), '16:00');
  assert.equal(formatMinutesAsClock(20 * 60 + 30), '20:30');
  assert.equal(clamp(5, 0, 3), 3);
});
