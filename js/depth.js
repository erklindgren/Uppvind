// Endless zoom. Instead of one huge sheet, where numbers run out of room a few
// levels in, the view is always measured inside the star you're in. Going in or
// out swaps to the next star's own measurements, so every level is as sharp as
// the first.
//
// A view is { f, x, y, s }: f is the star you're inside (null for the open sky),
// x and y are the middle of the screen in that star's units, s is pixels per unit.
import { INNER } from './stars.js';

export function makeDepth(star, base) {
  // base(star) is its place inside whatever holds it.
  const outer = (c) => {
    const s = star(c.f),
      b = base(s);
    return { f: s.p ?? null, x: b.x + c.x * INNER, y: b.y + c.y * INNER, s: c.s / INNER };
  };
  const inner = (c, s) => {
    const b = base(s);
    return { f: s.id, x: (c.x - b.x) / INNER, y: (c.y - b.y) / INNER, s: c.s * INNER };
  };
  const chain = (f) => {
    const a = [];
    for (let id = f; id != null; id = star(id)?.p ?? null) a.push(id);
    return a;
  };
  return {
    outer,
    inner,
    chain,
    // The same view, measured inside another star.
    within(c, f) {
      const want = chain(f);
      let v = { ...c };
      while (v.f != null && !want.includes(v.f)) v = outer(v);
      for (let i = v.f == null ? want.length - 1 : want.indexOf(v.f) - 1; i >= 0; i--)
        v = inner(v, star(want[i]));
      return v;
    },
    // Swaps levels when the view has moved far enough in or out.
    settle(c, kids) {
      let v = c;
      for (let i = 0; i < 400; i++) {
        if (v.f != null && v.s < 0.2) {
          v = outer(v);
          continue;
        }
        const into =
          v.s * INNER > 0.55 &&
          kids(v.f).find((q) => {
            const b = base(q);
            return Math.hypot(b.x - v.x, b.y - v.y) < 260 * INNER;
          });
        if (!into) break;
        v = inner(v, into);
      }
      return v;
    },
    // A smooth flight from one view to another, measured in the one you're going to.
    flight(from, to) {
      const a = this.within(from, to.f),
        r = Math.log(to.s / a.s);
      return {
        time: Math.min(1.9, 0.45 + Math.abs(r) * 0.16),
        at(p) {
          const q = p * p * (3 - 2 * p),
            s = a.s * Math.exp(r * q),
            w = Math.abs(r) > 0.05 ? (1 / s - 1 / to.s) / (1 / a.s - 1 / to.s) : 1 - q;
          return p >= 1 ? { ...to } : { f: to.f, x: to.x + (a.x - to.x) * w, y: to.y + (a.y - to.y) * w, s };
        },
      };
    },
  };
}
