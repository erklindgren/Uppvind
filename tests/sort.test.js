import assert from 'node:assert/strict';
import test from 'node:test';
import { sortEntry } from '../js/sort.js';

test('an entry is sorted by how it is written', () => {
  for (const [t, want, loops] of [
    ['Pay the electric bill', 'loop'],
    ['call mom', 'loop'],
    ['I need to get the truck looked at', 'loop'],
    ['Maybe a sauna by the lake', 'idea'],
    ['Call it the river app?', 'idea'],
    ['A floating greenhouse', 'idea'],
    ['Wind chimes from old pipe #shop', 'idea'],
    ['https://example.org/boats', 'idea'],
    ['Dentist', 'loop', [{ due: 5, c: [] }]],
    ['Party', 'loop', [{ c: [{}, {}] }]],
    ['Maybe a trip', 'idea', [{ due: 5, c: [] }]],
    ['Workout', 'rep', [{ rep: '*' }]],
    ['- buy milk\n- fix the gate\n- lamp', 'loop'],
    ['', null],
  ])
    assert.equal(sortEntry(t, loops), want, t);
});
