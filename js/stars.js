// The logic of the idea sky: grouping ideas into constellations, naming them,
// placing stars and choosing which lines to draw. No page access here.
//
// A star:          { id, n, note, k, m?, u?, tags, g, p, x, y, links, at, seen, fix? }
//   k is 'idea', 'photo', 'sketch', 'video' or 'link', or a board item: 'note', 'text', 'table', 'shape'.
//   m points to stored media, u is a web address.
//   g is its constellation. p is the star it sits inside, or null.
//   x and y are measured from the constellation's middle, or from the star it is inside.
// A constellation: { id, n, x, y, at, seen, auto? }  auto means its name was chosen for it.

// Things on the board that aren't stars: they never join lines, counts or automatic groups.
export const BOARD = new Set(['note', 'text', 'table', 'shape']);
export const INNER = 0.16; // how much smaller each level inside is
const STEP = 120;

const STOP = new Set(
  (
    'a an and are as at be been but by can could do does for from get go got had has have how i if in into is it its just ' +
    'let like make maybe me more my need new no not of on one or our out over put really should so some something than that ' +
    'the their them then there these they thing things this those to too try up us use want was we were what when where which ' +
    'who will with would you your idea ideas about after all also any around back before being between every find first good ' +
    'great look made making much next off only other own same see set start still take time way well while work build create'
  ).split(' '),
);
const stem = (w) =>
  w.length < 5
    ? w.replace(/s$/, '')
    : w
        .replace(/ies$/, 'y')
        .replace(/(ss)es$/, '$1')
        .replace(/([^s])s$/, '$1')
        .replace(/(.{3,})ing$/, '$1')
        .replace(/(.{3,})ed$/, '$1')
        .replace(/([^aeiou])\1$/, '$1')
        .replace(/e$/, '');

// Words worth grouping by, as { stem: original }.
export function words(text) {
  const out = {};
  for (const w of String(text || '')
    .toLowerCase()
    .replace(/https?:\/\/\S+/g, ' ')
    .match(/[\p{L}\p{N}][\p{L}\p{N}'’-]*/gu) || []) {
    const k = w.replace(/['’]s?$/, '');
    if (k.length < 3 || STOP.has(k) || /^\d+$/.test(k)) continue;
    out[stem(k)] ??= k;
  }
  return out;
}

const URLS = /\bhttps?:\/\/[^\s<>"']+|\bwww\.[^\s<>"']+\.[^\s<>"']+/i;
export const host = (u) => {
  try {
    return new URL(u).hostname.replace(/^www\./, '');
  } catch {
    return '';
  }
};
// One line of typing or speech becomes { n, tags, u }.
export function readIdea(line) {
  let s = line.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim(),
    u = null;
  const m = s.match(URLS);
  if (m) {
    const raw = m[0].replace(/[),.;!?]+$/, '');
    u = /^http/i.test(raw) ? raw : 'https://' + raw;
    if (host(u)) s = s.replace(raw, ' ').trim();
    else u = null;
  }
  const tags = [];
  s = s
    .replace(/(^|\s)#([\p{L}\p{N}_-]+)/gu, (_, a, t) => {
      if (!tags.includes(t.toLowerCase())) tags.push(t.toLowerCase());
      return a;
    })
    .replace(/\s+/g, ' ')
    .replace(/\s+([.,;:!?)])/g, '$1')
    .replace(/^[\s.,;:)-]+|[\s.,;:(-]+$/g, '')
    .trim();
  if (!s && u) s = host(u);
  if (!s && tags.length) s = tags[0];
  return s ? { n: (s[0].toUpperCase() + s.slice(1)).slice(0, 300), tags, u } : null;
}

const textOf = (s) => [s.n, (s.tags || []).join(' '), s.note].filter(Boolean).join('. ');
export const gist = textOf;
const cos = (a, b) => a.reduce((t, v, i) => t + v * b[i], 0);

// How strongly a star belongs with a set of others. Tags decide. Shared words
// come next, and count for less when they are everywhere. Meaning is used only
// when vectors are given.
export function fit(star, others, { name = '', all = others, vec } = {}) {
  const tags = new Set(others.flatMap((o) => o.tags || []));
  if ((star.tags || []).some((t) => tags.has(t) || t === name.toLowerCase())) return 2;
  const mine = Object.keys(words(textOf(star) + ' ' + (star.tags || []).join(' '))),
    theirs = others.map((o) => words(textOf(o))),
    title = words(name);
  let s = 0;
  for (const w of mine) {
    const near = theirs.filter((t) => t[w]).length;
    if (!near && !title[w]) continue;
    const common = all.filter((o) => o !== star && words(textOf(o))[w]).length;
    s +=
      (title[w] ? 0.6 : 0) +
      (near ? 0.45 + 0.25 * Math.min(1, near / others.length) : 0) -
      (common > near * 3 + 2 ? 0.3 : 0);
  }
  if (vec) {
    const v = vec(star),
      best =
        v && others.length
          ? others
              .map((o) => vec(o))
              .filter(Boolean)
              .map((o) => cos(v, o))
          : [];
    if (best.length) {
      const top = best.sort((a, b) => b - a).slice(0, 3);
      const sim = top.reduce((a, b) => a + b, 0) / top.length;
      if (sim > 0.34) s += (sim - 0.34) * 3 + 0.4;
    }
  }
  return Math.min(1.9, s);
}

const title = (w) => w[0].toUpperCase() + w.slice(1);
// A name from what the stars share: a tag first, then the word most have in common.
export function nameFor(stars) {
  const t = {},
    c = {};
  for (const s of stars) {
    for (const k of s.tags || []) t[k] = (t[k] || 0) + 1;
    for (const [k, w] of Object.entries(words(s.n))) (c[k] ??= [0, w])[0]++;
  }
  const tag = Object.entries(t).sort((a, b) => b[1] - a[1])[0];
  if (tag && tag[1] > 1) return title(tag[0]);
  const word = Object.values(c).sort((a, b) => b[0] - a[0] || b[1].length - a[1].length)[0];
  if (word && word[0] > 1) return title(word[1]);
  if (tag) return title(tag[0]);
  return stars[0] ? stars[0].n.split(/\s+/).slice(0, 4).join(' ') : 'Ideas';
}

// Decides where a star belongs: { g } for a constellation that exists,
// { with: star } to start one with another loose star, or null to stay loose.
export function place(star, sky, vec) {
  const roots = sky.s.filter((o) => o.p == null && o.id !== star.id && !BOARD.has(o.k));
  let best = null,
    top = 0.42;
  for (const g of sky.g) {
    const own = roots.filter((o) => o.g === g.id);
    // One started by hand can be empty. Its name alone can draw the first star in.
    if (!own.length && !g.own) continue;
    const s = fit(star, own, { name: g.auto ? '' : g.n, all: roots, vec });
    if (s > top) [top, best] = [s, { g: g.id }];
  }
  for (const o of roots.filter((x) => x.g == null)) {
    const s = fit(star, [o], { all: roots, vec });
    if (s > top) [top, best] = [s, { with: o }];
  }
  return best;
}

/* ---------- where things go ---------- */
const rnd = (seed) => {
  let a = seed >>> 0 || 1;
  return () => {
    a = (a * 1664525 + 1013904223) >>> 0;
    return a / 4294967296;
  };
};
// A spot for a new star: a short hop from one that's there, never on top of another.
export function spot(near, seed, { inside = false } = {}) {
  const r = rnd(seed);
  if (!near.length && !inside) return [0, 0];
  const from = near.length ? near : [{ x: 0, y: 0 }];
  for (let i = 0; i < 80; i++) {
    const o = from[Math.max(0, from.length - 1 - Math.floor(r() * r() * from.length))],
      a = r() * 6.283,
      d = STEP * (0.95 + r() * 0.55 + i * 0.02),
      x = o.x + Math.cos(a) * d,
      y = o.y + Math.sin(a) * d * 0.8;
    if (inside && Math.hypot(x, y * 1.2) < STEP * 1.25) continue;
    if (near.every((p) => Math.hypot(p.x - x, p.y - y) > STEP * 0.85)) return [Math.round(x), Math.round(y)];
  }
  return [Math.round(near.length * STEP), 0];
}
export const radius = (stars) => Math.max(90, ...stars.map((s) => Math.hypot(s.x, s.y) + 70));
// A clear patch of sky for a new constellation.
export function patch(sky, own) {
  const want = radius(own);
  for (let i = 0; i < 400; i++) {
    const a = i * 2.39996,
      d = 260 * Math.sqrt(i),
      x = Math.cos(a) * d,
      y = Math.sin(a) * d * 0.8;
    const clear = sky.g.every(
      (g) =>
        Math.hypot(g.x - x, g.y - y) > want + 160 + radius(sky.s.filter((s) => s.g === g.id && s.p == null)),
    );
    if (clear) return [Math.round(x), Math.round(y)];
  }
  return [sky.g.length * 900, 0];
}

// The lines of a constellation: the shortest set that joins every star, built
// around any connections the person made. Returns [a, b, mine].
export function lines(stars) {
  const out = [],
    id = new Map(stars.map((s) => [s.id, s])),
    root = new Map(stars.map((s) => [s.id, s.id])),
    top = (k) => {
      while (root.get(k) !== k) k = root.get(k);
      return k;
    };
  for (const s of stars)
    for (const l of s.links || [])
      if (id.has(l)) {
        out.push([s, id.get(l), true]);
        root.set(top(s.id), top(l));
      }
  const pairs = [];
  for (let i = 0; i < stars.length; i++)
    for (let j = i + 1; j < stars.length; j++)
      pairs.push([Math.hypot(stars[i].x - stars[j].x, stars[i].y - stars[j].y), stars[i], stars[j]]);
  for (const [, a, b] of pairs.sort((p, q) => p[0] - q[0]))
    if (top(a.id) !== top(b.id)) {
      root.set(top(a.id), top(b.id));
      out.push([a, b, false]);
    }
  return out;
}

// Recent attention, fading over about two weeks. Decides who gets the middle of the sky.
export const glow = (seen, now) => Math.exp(-Math.max(0, now - (seen || 0)) / 12096e5);
