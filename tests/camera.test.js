import assert from 'node:assert/strict';
import test from 'node:test';
import { LOOK_DOWN, LOOK_UP, makeCamera, skySpot } from '../js/camera.js';
import { makeDepth } from '../js/depth.js';

const cam = makeCamera();
cam.size(390, 844, 240);
const near = (a, b, e = 1e-6) => assert.ok(Math.abs(a - b) < e, `${a} is not ${b}`);

test('untouched, the camera changes nothing', () => {
  cam.aim(0, 0);
  for (const [x, y] of [
    [195, 900],
    [20, 500],
    [380, 260],
  ]) {
    const p = cam.carry(x, y);
    near(p[0], x);
    near(p[1], y);
    near(p[2], 1);
  }
  near(cam.horizon, 240);
});

test('the river spot it circles stays put, whichever way you look', () => {
  for (let a = -3.1; a < 3.2; a += 0.31)
    for (const b of [0, 0.5, LOOK_DOWN]) {
      cam.aim(a, b);
      const p = cam.carry(195, 844 * 0.62);
      near(p[0], 195, 1e-4);
      near(p[1], 844 * 0.62, 1e-3);
    }
});

test('a full turn comes back around, and looking up drops the horizon', () => {
  cam.aim(0.3, 0);
  const a = cam.carry(100, 600);
  cam.aim(0.3 + Math.PI * 2, 0);
  const b = cam.carry(100, 600);
  a.forEach((v, i) => near(v, b[i], 1e-6));
  cam.aim(0, LOOK_UP);
  assert.ok(cam.horizon > 4000);
  const up = cam.dir(0, Math.PI / 2);
  assert.ok(up && up[1] > 150 && up[1] < 260, 'the top of the sky is in view');
  cam.aim(0, 0.6);
  assert.ok(cam.horizon < 0);
});

test('facing back, the way ahead is behind you', () => {
  cam.aim(Math.PI, 0);
  assert.equal(cam.see(0, 50), null);
  assert.ok(cam.see(0, -3));
});

test('every constellation gets its own patch of sky', () => {
  const a = Array.from({ length: 40 }, (_, i) => skySpot(i));
  a.forEach((p, i) =>
    a
      .slice(0, i)
      .forEach((q) => assert.ok(Math.abs(p.az - q.az) > 0.17 || Math.abs(p.al - q.al) > 0.17, `${i}`)),
  );
  assert.deepEqual(skySpot(3), skySpot(3));
});

test('zooming in a thousand levels and back loses nothing', () => {
  const stars = new Map();
  for (let i = 0; i < 1000; i++) stars.set(i, { id: i, p: i ? i - 1 : null, x: 37.3 + (i % 7), y: -61.7 });
  const star = (id) => stars.get(id),
    d = makeDepth(star, (s) => s),
    kids = (f) => (f == null ? [star(0)] : stars.has(f + 1) ? [star(f + 1)] : []);
  let v = { f: 999, x: 12, y: 5, s: 1 };
  const out = d.within(v, 990),
    back = d.within(out, 999);
  near(back.x, 12, 1e-4);
  near(back.s, 1, 1e-9);
  // By hand, a pinch at a time, all the way down the middle.
  v = { f: null, x: 37.3, y: -61.7, s: 1 };
  for (let i = 0; i < 3000 && v.f !== 999; i++) {
    v = d.settle({ ...v, s: v.s * 2 }, kids);
    const k = kids(v.f)[0];
    if (k) [v.x, v.y] = [k.x, k.y];
    assert.ok(v.s < 60 && v.s > 0.1);
  }
  assert.equal(v.f, 999);
});

test('a flight starts where you are and lands where you asked', () => {
  const s = { id: 1, p: null, x: 50, y: 20 },
    d = makeDepth(
      () => s,
      (q) => q,
    ),
    to = { f: 1, x: 3, y: 4, s: 1.2 },
    go = d.flight({ f: null, x: 0, y: 0, s: 0.9 }, to),
    a = d.within({ f: null, x: 0, y: 0, s: 0.9 }, 1);
  near(go.at(0).x, a.x, 1e-6);
  near(go.at(0).s, a.s, 1e-9);
  assert.deepEqual(go.at(1), to);
});

test('a spot in the sky keeps its direction, wherever you turn', () => {
  for (const [a, b] of [
    [0, 0],
    [1.2, -0.3],
    [-2.9, -0.8],
  ]) {
    cam.aim(a, b);
    const q = cam.from(310, 90),
      p = cam.dir(q.az, q.al);
    near(p[0], 310, 1e-6);
    near(p[1], 90, 1e-6);
  }
});
