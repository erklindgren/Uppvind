import assert from 'node:assert/strict';
import test from 'node:test';
import { pull, river } from '../js/energy.js';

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
