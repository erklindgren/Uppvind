import assert from 'node:assert/strict';
import test from 'node:test';
import { fit, lines, nameFor, patch, place, readIdea, spot, words } from '../js/stars.js';

let n = 1;
const star = (name, o = {}) => ({
  id: n++,
  n: name,
  tags: [],
  note: '',
  g: null,
  p: null,
  x: 0,
  y: 0,
  links: [],
  ...o,
});

test('reads tags, links and list marks out of a line', () => {
  assert.deepEqual(readIdea('- paint the fence #Yard #color'), {
    n: 'Paint the fence',
    tags: ['yard', 'color'],
    u: null,
  });
  assert.deepEqual(readIdea('Loom plans https://www.example.com/a?b=1.'), {
    n: 'Loom plans',
    tags: [],
    u: 'https://www.example.com/a?b=1',
  });
  assert.equal(readIdea('www.example.com/x').n, 'Example.com');
  assert.equal(readIdea('   '), null);
});

test('ignores filler and matches word endings', () => {
  assert.deepEqual(Object.keys(words('I want to make some paintings')), Object.keys(words('painting')));
});

test('a shared tag or word joins a constellation, and nothing in common stays loose', () => {
  const sky = {
    g: [
      { id: 'a', n: 'Camping', auto: true },
      { id: 'b', n: 'Music', auto: true },
    ],
    s: [
      star('Camping by the lake', { g: 'a' }),
      star('New camping stove', { g: 'a' }),
      star('Learn the ukulele', { g: 'b', tags: ['music'] }),
    ],
  };
  assert.deepEqual(place(star('Camping checklist'), sky), { g: 'a' });
  assert.deepEqual(place(star('Write a waltz', { tags: ['music'] }), sky), { g: 'b' });
  assert.equal(place(star('Repaint the hallway'), sky), null);
});

test('two loose ideas that share something start a constellation', () => {
  const one = star('Birthday cake with lemon');
  assert.equal(place(star('Lemon garland'), { g: [], s: [one] }).with, one);
  assert.equal(nameFor([one, star('Lemon garland')]), 'Lemon');
});

test('meaning can join ideas that share no words', () => {
  const a = star('Tent under the pines', { g: 'a' }),
    b = star('Sleep outdoors');
  const vec = (s) => (s === a || s === b ? [1, 0] : [0, 1]);
  assert.equal(place(b, { g: [{ id: 'a', n: 'x', auto: true }], s: [a] }), null);
  assert.deepEqual(place(b, { g: [{ id: 'a', n: 'x', auto: true }], s: [a] }, vec), { g: 'a' });
  assert.ok(fit(star('Taxes'), [a], { vec }) < 0.42);
});

test('stars never land on each other, and constellations keep their distance', () => {
  const s = [];
  for (let i = 0; i < 40; i++) {
    const [x, y] = spot(s, i * 7919 + 3);
    s.push(star('s' + i, { x, y }));
  }
  for (const a of s) for (const b of s) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 90);
  const sky = { g: [], s: [] };
  for (let i = 0; i < 12; i++) {
    const own = [star('q', { g: i })],
      [x, y] = patch(sky, own);
    sky.g.push({ id: i, x, y });
    sky.s.push(...own);
  }
  for (const a of sky.g)
    for (const b of sky.g) if (a !== b) assert.ok(Math.hypot(a.x - b.x, a.y - b.y) > 300);
});

test('lines join every star once and keep the connections someone made', () => {
  const a = star('a'),
    b = star('b', { x: 100 }),
    c = star('c', { x: 200 }),
    d = star('d', { x: 300 });
  assert.equal(lines([a, b, c, d]).length, 3);
  a.links.push(d.id);
  const l = lines([a, b, c, d]);
  assert.equal(l.length, 3);
  assert.ok(l.some(([p, q, mine]) => p === a && q === d && mine));
});
