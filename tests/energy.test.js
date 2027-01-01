import assert from 'node:assert/strict';
import test from 'node:test';
import { ahead, along, capacity, pull, reading, river, spaceFor } from '../js/energy.js';

const inside = (o) => o.c || [];
const late = (o) => o.late || 0;
const load = (loops, mood) => loops.reduce((s, o) => s + pull(o, late, inside, mood), 0);
const many = (n, o = {}) => Array.from({ length: n }, () => o);

test('checking in low never thins a river that loops have already drained', () => {
  for (const loops of [many(12), many(30, { late: 7 }), many(5, { c: many(6, { late: 3 }) })]) {
    const okay = river({ mood: 2, load: load(loops, 2) });
    const low = river({ mood: 1, load: load(loops, 1) });
    assert.ok(okay < 0.72, 'this river should already be thin');
    assert.ok(low >= okay, `${low} should not be below ${okay}`);
  }
});

test('a low check-in still calms a full river', () => {
  assert.ok(river({ mood: 1, load: 0 }) < river({ mood: 2, load: 0 }));
});

test('closing one loop always shows, even with fifty open', () => {
  for (const n of [5, 20, 50]) assert.ok(river({ load: load(many(n - 1)) }) > river({ load: load(many(n)) }));
  assert.ok(river({ load: load(many(29)) }) - river({ load: load(many(30)) }) > 0.004);
});

test('the river never runs dry', () => {
  assert.ok(river({ mood: 1, load: 1000 }) > 0.4);
});

test('a loop due later sits farther downstream, even with nothing before it', () => {
  assert.deepEqual(along([-2, 0, 1]), [0, 1, 2]);
  assert.ok(along([7])[0] > 2);
  for (let d = 0; d < 60; d++) assert.ok(ahead(d + 1) > ahead(d));
  const a = along([0, null, null, 10, 11]);
  for (let i = 1; i < a.length; i++) assert.ok(a[i] - a[i - 1] >= 1);
});

test('fire never runs wider than the channel, except when lost in something', () => {
  for (const mood of [0, 1, 2, 3])
    for (const space of [0.6, 1, 1.2]) {
      const room = capacity({ mood, space });
      assert.ok(river({ mood, space, carried: 1 }) <= room);
      assert.ok(river({ mood, space, carried: 1, boost: 1.14 }) > room);
    }
});

test('a booked day narrows the channel, and loops thin the fire, separately', () => {
  const busy = spaceFor(480);
  assert.ok(capacity({ mood: 2, space: busy }) < capacity({ mood: 2 }));
  assert.equal(capacity({ mood: 2 }), capacity({ mood: 2, load: 9 }));
  // A thin river in a narrow channel is no thinner for the channel being narrow.
  const load2 = load(many(30));
  assert.equal(river({ mood: 2, load: load2, space: 0.9 }), river({ mood: 2, load: load2 }));
});

test('low and busy together are no worse than busy alone', () => {
  const space = spaceFor(480);
  for (const n of [0, 5, 30]) {
    const o = many(n, { late: 4 });
    assert.ok(river({ mood: 1, space, load: load(o, 1) }) >= river({ mood: 2, space, load: load(o, 2) }));
  }
});

test('the four kinds of day read differently', () => {
  assert.equal(new Set([reading(1.1, 1), reading(1.1, 0.5), reading(0.7, 1), reading(0.7, 0.5)]).size, 4);
});
