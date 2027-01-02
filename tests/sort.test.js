import assert from 'node:assert/strict';
import test from 'node:test';
import { sortEntry, sortWhy } from '../js/sort.js';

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

test('says what gave it away', () => {
  assert.deepEqual(sortWhy('Plan the party'), ['loop', 'it starts with \u201cplan\u201d']);
  assert.deepEqual(sortWhy('maybe a boat'), ['idea', 'it starts with \u201cmaybe\u201d']);
  assert.deepEqual(sortWhy('Yoga every Tuesday', [{ rep: 'd:2', c: [] }]), [
    'rep',
    'you wrote \u201cevery\u201d',
  ]);
  assert.deepEqual(sortWhy('Dentist Friday', [{ due: 5, c: [] }]), ['loop', 'it names a day']);
  assert.equal(sortWhy('  '), null);
});
