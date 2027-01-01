// Turning other apps' files into loops, and loops back into files. No page access here, so it is easy to test.
// A loop here is { n, due?, note?, done?, c: [] }, where due and done are whole days since 1970.
const DAY = 864e5;
const MAX = 3000;
const clean = (v) =>
  String(v ?? '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 300);
export const toDay = (v) => {
  if (!v) return null;
  const s = String(v).trim();
  let m = s.match(/^(\d{4})-?(\d\d)-?(\d\d)/);
  if (m) return Math.round(Date.UTC(+m[1], m[2] - 1, +m[3]) / DAY);
  m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (m)
    return +m[1] > 12
      ? Math.round(Date.UTC(+m[3], m[2] - 1, +m[1]) / DAY)
      : Math.round(Date.UTC(+m[3], m[1] - 1, +m[2]) / DAY);
  if (!/\d{4}/.test(s)) return null;
  const d = new Date(s);
  return isNaN(d) ? null : Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
};
const iso = (d) => (d == null ? '' : new Date(d * DAY).toISOString().slice(0, 10));
const loop = (n, o = {}) => ({
  n: clean(n),
  due: o.due ?? null,
  note: String(o.note ?? '')
    .trim()
    .slice(0, 4000),
  done: o.done ?? null,
  c: [],
});

export function readCsv(text) {
  const head = text.slice(0, text.indexOf('\n') + 1 || undefined);
  const sep = [',', ';', '\t'].sort((a, b) => head.split(b).length - head.split(a).length)[0];
  const rows = [];
  let row = [],
    cell = '',
    q = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (q) {
      if (ch === '"' && text[i + 1] === '"') ((cell += '"'), i++);
      else if (ch === '"') q = false;
      else cell += ch;
    } else if (ch === '"' && !cell) q = true;
    else if (ch === sep) (row.push(cell), (cell = ''));
    else if (ch === '\n') (row.push(cell.replace(/\r$/, '')), rows.push(row), (row = []), (cell = ''));
    else cell += ch;
  }
  if (cell || row.length) (row.push(cell), rows.push(row));
  return rows.filter((r) => r.some((c) => c.trim()));
}

function fromCsv(text) {
  const [h, ...rows] = readCsv(text);
  const names = (h || []).map((x) => x.trim().toLowerCase().replace(/[_-]/g, ' '));
  const col = (...want) => want.map((w) => names.indexOf(w)).find((i) => i >= 0) ?? -1;
  const C = {
    n: col('content', 'task name', 'task', 'title', 'name', 'summary', 'subject', 'loop', 'card name'),
    due: col('due date', 'due', 'deadline', 'date'),
    note: col('description', 'notes', 'note', 'card description', 'body'),
    group: col(
      'project',
      'projects',
      'list name',
      'list',
      'folder name',
      'folder',
      'section',
      'section/column',
    ),
    parent: col('parent task', 'parent', 'inside'),
    done: col('completed at', 'completed', 'completed time', 'closed', 'done', 'status'),
    indent: col('indent'),
    type: col('type'),
  };
  if (C.n < 0) throw new Error('I need a column called Title, Task or Name.');
  const at = (r, i) => (i < 0 ? '' : (r[i] ?? '').trim());
  const top = [],
    groups = new Map(),
    byName = new Map(),
    stack = [];
  for (const r of rows.slice(0, MAX)) {
    if (C.type >= 0 && C.indent >= 0 && at(r, C.type).toLowerCase() !== 'task') continue;
    if (!at(r, C.n)) continue;
    const dv = at(r, C.done),
      finished = /^(true|yes|x|1|done|complete|completed|closed)$/i.test(dv) || toDay(dv) != null;
    const o = loop(at(r, C.n), {
      due: toDay(at(r, C.due)),
      note: at(r, C.note),
      done: finished ? (toDay(dv) ?? 0) : null,
    });
    const parent = byName.get(at(r, C.parent)),
      g = clean(at(r, C.group));
    byName.set(o.n, o);
    if (C.indent >= 0) {
      const lv = Math.max(1, +at(r, C.indent) || 1);
      stack.length = lv - 1;
      (stack.filter(Boolean).at(-1)?.c ?? top).push(o);
      stack[lv - 1] = o;
    } else if (at(r, C.parent) && parent && parent !== o) parent.c.push(o);
    else if (g && !/^(inbox|no project|none)$/i.test(g)) {
      if (!groups.has(g)) (groups.set(g, loop(g)), top.push(groups.get(g)));
      groups.get(g).c.push(o);
    } else top.push(o);
  }
  return top;
}

function fromText(text) {
  const top = [],
    stack = [];
  let head = null,
    count = 0;
  for (const raw of text.split(/\r?\n/)) {
    if (!raw.trim() || ++count > MAX) continue;
    const h = raw.match(/^#{1,6}\s+(.*)/);
    if (h) {
      top.push((head = loop(h[1])));
      stack.length = 0;
      continue;
    }
    const m = raw.match(/^(\s*)(?:[-*+•]\s+|\d+[.)]\s+)?(?:\[([ xX])\]\s*)?(.*)$/);
    const pad = m[1].replace(/\t/g, '    ').length;
    let due = null;
    const name = m[3].replace(
      /\s*(?:\(due |due:|📅\s*)(\d{4}-\d\d-\d\d)\)?/,
      (_, d) => ((due = toDay(d)), ''),
    );
    if (!clean(name)) continue;
    const o = loop(name, { due, done: /x/i.test(m[2] || '') ? 0 : null });
    while (stack.length && stack.at(-1).pad >= pad) stack.pop();
    (stack.at(-1)?.o.c ?? head?.c ?? top).push(o);
    stack.push({ pad, o });
  }
  return top;
}

function fromIcs(text) {
  const lines = text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/),
    top = [];
  let cur = null;
  const un = (s) => s.replace(/\\n/gi, '\n').replace(/\\([,;\\])/g, '$1');
  for (const l of lines) {
    if (/^BEGIN:(VTODO|VEVENT)/.test(l)) cur = {};
    else if (/^END:(VTODO|VEVENT)/.test(l)) {
      if (cur?.SUMMARY && top.length < MAX)
        top.push(
          loop(un(cur.SUMMARY), {
            due: toDay(cur.DUE || cur.DTSTART),
            note: un(cur.DESCRIPTION || ''),
            done: cur.STATUS === 'COMPLETED' ? (toDay(cur.COMPLETED) ?? 0) : null,
          }),
        );
      cur = null;
    } else if (cur) {
      const i = l.indexOf(':');
      if (i > 0) cur[l.slice(0, i).split(';')[0]] ??= l.slice(i + 1);
    }
  }
  return top;
}

function fromJson(text) {
  const v = JSON.parse(text);
  if (v && Array.isArray(v.t) && v.t.every((o) => o && typeof o.n === 'string' && Array.isArray(o.c)))
    return { backup: v };
  if (Array.isArray(v?.cards) && Array.isArray(v?.lists)) {
    const lists = new Map(v.lists.filter((l) => !l.closed).map((l) => [l.id, loop(l.name)]));
    for (const c of v.cards.slice(0, MAX)) {
      if (c.closed || !lists.has(c.idList)) continue;
      const o = loop(c.name, {
        due: toDay(c.due),
        note: c.desc,
        done: c.dueComplete ? (toDay(c.due) ?? 0) : null,
      });
      for (const k of (v.checklists || []).filter((k) => k.idCard === c.id))
        for (const i of k.checkItems || [])
          o.c.push(loop(i.name, { done: i.state === 'complete' ? 0 : null }));
      lists.get(c.idList).c.push(o);
    }
    return [...lists.values()].filter((l) => l.c.length);
  }
  if (Array.isArray(v?.items) && v.items.some((l) => Array.isArray(l.items))) {
    return v.items
      .map((l) => {
        const box = loop(l.title || 'Tasks'),
          by = new Map(
            (l.items || []).map((t) => [
              t.id,
              loop(t.title, {
                due: toDay(t.due),
                note: t.notes,
                done: t.status === 'completed' ? (toDay(t.completed) ?? 0) : null,
              }),
            ]),
          );
        for (const t of l.items || []) if (clean(t.title)) (by.get(t.parent)?.c ?? box.c).push(by.get(t.id));
        return box;
      })
      .filter((b) => b.c.length);
  }
  const conv = (x, d = 0) => {
    const n = typeof x === 'string' ? x : (x?.title ?? x?.name ?? x?.content ?? x?.task ?? x?.text);
    if (!clean(n) || d > 6) return null;
    const fin = x.completed ?? x.done ?? x.checked;
    const o = loop(n, {
      due: toDay(x.due?.date ?? x.due ?? x.dueDate ?? x.due_date),
      note: x.notes ?? x.note ?? x.description,
      done: fin ? (toDay(fin) ?? 0) : null,
    });
    o.c =
      (x.subtasks || x.children || x.inside || x.items || []).map?.((k) => conv(k, d + 1)).filter(Boolean) ??
      [];
    return o;
  };
  const arr = Array.isArray(v) ? v : v?.tasks || v?.items || v?.data;
  if (!Array.isArray(arr)) throw new Error("I couldn't find a list of tasks in that file.");
  return arr
    .slice(0, MAX)
    .map((x) => conv(x))
    .filter(Boolean);
}

// Returns { loops } for other apps' files, or { backup } for one of our own.
export function parseFile(text, name = '') {
  text = text.replace(/^\uFEFF/, '');
  const ext = name.toLowerCase().split('.').pop(),
    t = text.trimStart();
  let out;
  if (ext === 'ics' || t.startsWith('BEGIN:VCALENDAR')) out = fromIcs(text);
  else if (ext === 'json' || /^[[{]\s*["{[\]}]/.test(t)) out = fromJson(text);
  else if (ext === 'csv' || ext === 'tsv') out = fromCsv(text);
  else out = fromText(text);
  if (out.backup) return out;
  if (!out.length) throw new Error("I couldn't find any tasks in there.");
  return { loops: out };
}
export const tally = (a) => a.reduce((s, o) => s + 1 + tally(o.c), 0);

/* ---------- writing files ---------- */
const live = (a) => a.filter((o) => o.s !== 'gone');
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t]/.test(s)) s = "'" + s;
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
};
export function toCsv(t, repeats) {
  const rows = [['Title', 'Inside', 'Life area', 'Status', 'Due', 'Completed', 'Repeats', 'Notes']];
  const go = (a, p, area) => {
    for (const o of live(a)) {
      rows.push([
        o.n,
        p,
        o.area || area || '',
        { open: 'open', done: 'closed', parked: 'parked', idea: 'idea' }[o.s] || o.s,
        iso(o.due),
        iso(o.done),
        o.rep ? repeats(o) : '',
        o.note,
      ]);
      go(o.c, o.n, o.area || area);
    }
  };
  go(t, '', '');
  return rows.map((r) => r.map(cell).join(',')).join('\r\n');
}
export function toMarkdown(t) {
  const out = ['# My loops', ''];
  const go = (a, d) => {
    for (const o of live(a)) {
      out.push(
        '  '.repeat(d) +
          `- [${o.s === 'done' ? 'x' : ' '}] ${o.n}${o.due != null ? ` (due ${iso(o.due)})` : ''}`,
      );
      go(o.c, d + 1);
    }
  };
  go(t, 0);
  return out.join('\n') + '\n';
}
export function toIcs(t) {
  const esc = (s) =>
    String(s || '')
      .replace(/([\\;,])/g, '\\$1')
      .replace(/\r?\n/g, '\\n');
  const fold = (l) => {
    const r = [];
    while (l.length > 60) {
      r.push(l.slice(0, 60));
      l = l.slice(60);
    }
    return [...r, l].join('\r\n ');
  };
  const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''),
    out = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Uppvind//EN'];
  const go = (a) => {
    for (const o of live(a)) {
      if (o.due != null && o.s !== 'done') {
        const d = (x) => iso(x).replace(/-/g, '');
        out.push(
          'BEGIN:VEVENT',
          `UID:${o.id}@uppvind`,
          `DTSTAMP:${stamp}`,
          `DTSTART;VALUE=DATE:${d(o.due)}`,
          `DTEND;VALUE=DATE:${d(o.due + 1)}`,
          fold('SUMMARY:' + esc(o.n)),
          fold('DESCRIPTION:' + esc(o.note)),
          'END:VEVENT',
        );
      }
      go(o.c);
    }
  };
  go(t);
  return [...out, 'END:VCALENDAR', ''].join('\r\n');
}
