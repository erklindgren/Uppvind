import test from 'node:test';
import assert from 'node:assert/strict';
import { parseFile, tally, toCsv, toDay, toIcs, toMarkdown } from '../js/formats.js';
import { THEMES, contrast, derive } from '../js/theme.js';

const names = (a) => a.map((o) => (o.c.length ? [o.n, names(o.c)] : o.n));

test('CSV with indent levels nests subtasks', () => {
  const csv =
    'TYPE,CONTENT,DESCRIPTION,INDENT,DATE\nsection,Ignore me,,,\ntask,"Paint, trim",,1,2027-01-09\ntask,Tape,,2,\ntask,Other,,1,';
  const { loops } = parseFile(csv, 'tasks.csv');
  assert.deepEqual(names(loops), [['Paint, trim', ['Tape']], 'Other']);
  assert.equal(loops[0].due, toDay('2027-01-09'));
});

test('CSV projects become big loops', () => {
  const { loops } = parseFile('Name,Projects,Completed At\nA,Barn,\nB,Barn,2027-01-01\nC,,', 'a.csv');
  assert.deepEqual(names(loops), [['Barn', ['A', 'B']], 'C']);
  assert.equal(loops[0].c[1].done, toDay('2027-01-01'));
});

test('a CSV with no title column explains itself', () => {
  assert.throws(() => parseFile('foo,bar\n1,2', 'a.csv'), /Title, Task or Name/);
});

test('Markdown headings, indents and ticks', () => {
  const { loops } = parseFile('# House\n- [ ] Roof (due 2027-02-01)\n    - [x] Measure\n- Gutters', 'a.md');
  assert.deepEqual(names(loops), [['House', [['Roof', ['Measure']], 'Gutters']]]);
});

test('our own exports read back in', () => {
  const t = [
    {
      id: 1,
      n: '=Big, one',
      s: 'open',
      due: 20830,
      note: 'x\ny',
      c: [{ id: 2, n: 'Kid', s: 'done', done: 20820, c: [] }],
    },
  ];
  const csv = toCsv(t, () => '');
  assert.match(csv, /'=Big/);
  assert.equal(tally(parseFile(csv, 'x.csv').loops), 2);
  assert.equal(tally(parseFile(toMarkdown(t), 'x.md').loops), 3);
  assert.equal(parseFile(toIcs(t), 'x.ics').loops[0].due, 20830);
});

test('every theme, and awkward custom colors, stay readable', () => {
  const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
  for (const [name, bg, flame, late] of [
    ...THEMES,
    ['mid', '#808080', '#808080', '#777777'],
    ['loud', '#ffff00', '#ffff00', '#ffff00'],
  ]) {
    const { css } = derive({ bg, flame, late });
    for (const [fg, on] of [
      ['--ink', '--sheet'],
      ['--dim', '--sheet'],
      ['--late', '--sheet'],
      ['--onhot', '--hot'],
    ])
      assert.ok(contrast(rgb(css[fg]), rgb(css[on])) >= 4.5, `${name}: ${fg} on ${on}`);
  }
});
