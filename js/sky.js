// The idea sky: constellations above the horizon, and the endless board you fly into.
import { getMedia, putMedia } from './store.js';
import { skySpot } from './camera.js';
import { makeDepth } from './depth.js';
import { drawScene, tallest } from './scenery.js';
import { makeNight } from './night.js';
import { makeFx } from './skyfx.js';
import { BOARD, INNER, glow, lines, nameFor, patch, place, radius, readIdea, spot } from './stars.js';

const $ = (id) => document.getElementById(id);
const el = (tag, cls, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  return e;
};
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (c, a = 1) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')} / ${a})`;
const GOLD = [1, 0.86, 0.5];

export function makeSky(api) {
  const cv = $('sky'),
    c = cv.getContext('2d'),
    box = $('skyb'),
    // Always measured inside star f, or the open sky when f is null. See depth.js.
    cam = { f: null, x: 0, y: 0, s: 1 },
    drift = { x: 0, y: 0, f: null, cx: 0, cy: 0 },
    ride = new Map(),
    pool = new Map(),
    pics = new Map();
  let on = false, // is the board open
    e = 0, // 0 in the ride, 1 on the board
    to = null, // where the camera is flying: { at, time, p }
    at = null, // { g } or { s }: what we flew into
    sel = null, // { g } or { s }: what is picked
    joining = null, // a star waiting for its other end
    drag = null,
    named = null,
    T = 0,
    W = 390,
    H = 700,
    hz = 200, // the horizon as you see it now
    base = 200, // and looking straight ahead
    scene = null,
    sceneKey = '',
    byId = new Map(),
    inside = new Map(),
    groups = new Map(),
    loops = new Map(),
    gloops = new Map(),
    hollow = new Map(),
    nodes = [];
  const sky = () => api.S().sky;
  const star = (id) => byId.get(id);
  const kids = (id) => inside.get(id) || [];
  const everything = (gid) => groups.get(gid) || [];
  const members = (gid) => everything(gid).filter((s) => !BOARD.has(s.k));

  /* ---------- keeping up with the data ---------- */
  function sync() {
    const k = sky();
    byId = new Map(k.s.map((s) => [s.id, s]));
    inside = new Map();
    groups = new Map(k.g.map((g) => [g.id, []]));
    for (const s of k.s) {
      if (s.p != null) {
        if (!inside.has(s.p)) inside.set(s.p, []);
        inside.get(s.p).push(s);
      } else if (s.g != null) groups.get(s.g)?.push(s);
    }
    // Every constellation has its own place in the sky, and keeps it.
    const held = new Set();
    for (const g of k.g) {
      if (held.has(g.sk)) g.sk = null;
      if (g.sk != null) held.add(g.sk);
    }
    const now = Date.now(),
      homeless = k.g
        .filter((g) => g.sk == null && !g.spot)
        .sort((a, b) => glow(b.seen, now) - glow(a.seen, now));
    for (const g of homeless) {
      let i = 0;
      // Not where someone has already put one by hand.
      const near = (q) =>
        k.g.some((o) => o.spot && Math.abs(o.spot.az - q.az) < 0.2 && Math.abs(o.spot.al - q.al) < 0.13);
      while (held.has(i) || (i < 200 && near(skySpot(i)))) i++;
      held.add((g.sk = i));
    }
    if (homeless.length) setTimeout(api.stash);
    loops = new Map();
    gloops = new Map();
    api.walk(api.S().t, (o) => {
      if (o.s === 'gone') return;
      for (const [m, id] of [
        [loops, o.star],
        [gloops, o.con],
      ])
        if (id) {
          const x = m.get(id) || { open: null, done: 0, at: 0 };
          x.at = Math.max(x.at, (o.at ??= Date.now()));
          if (o.s === 'done') x.done++;
          else x.open = o;
          m.set(id, x);
        }
    });
    if (at && !(at.g ? groups.has(at.g) : star(at.s))) at = null;
    if (cam.f != null && !star(cam.f)) {
      to = null;
      Object.assign(cam, view(at));
    }
    if (sel && !(sel.g ? groups.has(sel.g) : star(sel.s))) pick(null);
    ui();
  }
  const TINT = [
    [1, 0.84, 0.42],
    [1, 0.6, 0.56],
    [0.66, 0.86, 0.75],
    [0.66, 0.8, 0.96],
    [0.85, 0.74, 0.95],
  ];
  // How much a board item is a star instead of itself: all of it from far away.
  const starry = (s, sc) => (BOARD.has(s.k) ? Math.max(0, Math.min(1, 1.45 - ((s.w || 120) * sc) / 44)) : 1);
  const state = (s) => {
    const l = loops.get(s.id);
    return !l ? 'idea' : l.open ? 'burn' : 'done';
  };
  const all = (list) => list.flatMap((s) => [s, ...all(kids(s.id))]);
  // When the last of a constellation's ideas went to the river. Null while any are still up here.
  function wentAt(list) {
    const a = list.filter((s) => s.k === 'idea' || s.k === 'link');
    return a.length && a.every((s) => loops.has(s.id)) ? Math.max(...a.map((s) => loops.get(s.id).at)) : null;
  }
  // Once it's in the river its place in the sky fades over a week, to a faint trace.
  const ghost = (list, now = Date.now()) => {
    const t = wentAt(list);
    return t == null ? 1 : 1 - 0.84 * Math.min(1, Math.max(0, (now - t) / 6048e5)) ** 0.6;
  };
  function tallyOf(gid) {
    const a = all(members(gid)).filter((s) => s.k === 'idea');
    return {
      n: a.length,
      burn: a.filter((s) => state(s) === 'burn').length,
      done: a.filter((s) => state(s) === 'done').length,
    };
  }
  function about(gid) {
    const t = tallyOf(gid);
    if (!everything(gid).length) return 'No stars yet';
    return [
      t.n + (t.n === 1 ? ' idea' : ' ideas'),
      t.burn ? t.burn + ' in the river' : '',
      t.done ? t.done + ' done' : '',
    ]
      .filter(Boolean)
      .join(', ');
  }
  const touch = (s) => {
    const now = Date.now();
    for (let x = s; x; x = x.p != null ? star(x.p) : null) {
      x.seen = now;
      const g = x.g != null && sky().g.find((y) => y.id === x.g);
      if (g) g.seen = now;
    }
  };

  /* ---------- where things are ---------- */
  const group = (id) => sky().g.find((g) => g.id === id);
  // A star's place inside whatever holds it: another star, or the whole sky.
  const world = (s) => {
    const g = s.p == null && s.g != null ? group(s.g) : null;
    return { x: (g ? g.x : 0) + s.x, y: (g ? g.y : 0) + s.y };
  };
  const D = makeDepth(star, world);
  // The view measured in the open sky, whatever star you're in.
  const wide = () => D.within(cam, null);
  const midY = () => H * 0.47;
  // The scale at which something just fits, wide or tall.
  const snug = (m) => Math.min((W - 24) / (2 * m.hw), (H * 0.66) / (2 * m.hh));
  const room = () => Math.min(W - 40, H * 0.56);
  function view(t) {
    if (!t) {
      const pts = [
        ...sky()
          .s.filter((s) => s.p == null)
          .map(world),
        ...sky().g.filter((g) => !everything(g.id).length),
      ];
      if (!pts.length) return { f: null, x: 0, y: 0, s: 1 };
      const xs = pts.map((p) => p.x),
        ys = pts.map((p) => p.y),
        w = Math.max(...xs) - Math.min(...xs) + 260,
        h = Math.max(...ys) - Math.min(...ys) + 260;
      return {
        f: null,
        x: (Math.max(...xs) + Math.min(...xs)) / 2,
        y: (Math.max(...ys) + Math.min(...ys)) / 2,
        s: Math.min(1.1, W / w, (H * 0.68) / h),
      };
    }
    if (t.g) {
      const g = group(t.g),
        m = middle(t.g, true);
      return { f: null, x: g.x + m.x, y: g.y + m.y, s: Math.min(1.5, snug(m)) };
    }
    const a = reach([{ x: 0, y: 0 }, ...kids(t.s)]);
    return { f: t.s, x: a.x, y: a.y, s: Math.min(snug(a), room() / 300) };
  }
  // The middle and reach of a constellation, which may not be where it started.
  const middle = (gid, every) => reach(every ? everything(gid) : members(gid));
  function reach(a) {
    if (!a.length) return { x: 0, y: 0, hw: 90, hh: 90, r: 90 };
    const w = (s) => (s.w || 0) / 2,
      h = (s) => (s.h || 0) / 2,
      x0 = Math.min(...a.map((s) => s.x - w(s))),
      x1 = Math.max(...a.map((s) => s.x + w(s))),
      y0 = Math.min(...a.map((s) => s.y - h(s))),
      y1 = Math.max(...a.map((s) => s.y + h(s)));
    const hw = Math.max(80, (x1 - x0) / 2 + 66),
      hh = Math.max(80, (y1 - y0) / 2 + 66);
    return { x: (x0 + x1) / 2, y: (y0 + y1) / 2, hw, hh, r: Math.max(hw, hh) };
  }
  // Where each constellation is in the ride. Places never change. Recent attention
  // and open loops only make one brighter.
  function slots() {
    const now = Date.now(),
      out = new Map();
    for (const g of sky().g) {
      const q = g.spot || skySpot(g.sk ?? 0),
        v = api.eye.dir(q.az, q.al),
        m = middle(g.id, true),
        size = Math.max(44, q.big * api.eye.uniforms.f),
        gone = ghost(members(g.id), now);
      out.set(g.id, {
        x: v ? v[0] : -9 * W,
        y: v ? v[1] : base * 0.5,
        s: size / (2 * m.r),
        a: v ? Math.min(1, 0.55 + 0.45 * glow(g.seen, now) + (tallyOf(g.id).burn ? 0.35 : 0)) * gone : 0,
        size,
        mx: m.x,
        my: m.y,
      });
    }
    return out;
  }
  const looseSpot = (s) =>
    api.eye.dir((((s.id * 0.618) % 1) - 0.5) * 1.3, 0.07 + 0.2 * ((s.id * 0.37) % 1)) || [-9 * W, base * 0.5];

  /* ---------- drawing ---------- */
  const spr = new Map();
  function sprite(col) {
    const k = col.join();
    if (!spr.has(k)) {
      const s = el('canvas');
      s.width = s.height = 64;
      const x = s.getContext('2d'),
        g = x.createRadialGradient(32, 32, 0, 32, 32, 32);
      g.addColorStop(0, rgb(col, 1));
      g.addColorStop(0.16, rgb(col, 0.75));
      g.addColorStop(0.45, rgb(col, 0.16));
      g.addColorStop(1, rgb(col, 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 64, 64);
      spr.set(k, s);
    }
    return spr.get(k);
  }
  const DUST = Array.from({ length: 150 }, (_, i) => [
    (i * 0.61803) % 1,
    (i * 0.7548776) % 1,
    0.35 + ((i * 0.5698) % 1) * 0.9,
    i * 2.1,
  ]);
  function size(w, h, horizon) {
    const r = Math.min(2, devicePixelRatio || 1);
    W = w;
    H = h;
    hz = base = horizon;
    cv.width = W * r;
    cv.height = H * r;
    c.setTransform(r, 0, 0, r, 0, 0);
    sceneKey = '';
  }
  function scenery() {
    const TH = api.TH(),
      wire = api.S().look === 'wire',
      kind = api.S().scene || 'Pines',
      tall = tallest(base),
      round = Math.round(api.eye.uniforms.f * Math.PI * 2),
      key = [kind, W, base, round, wire, TH.css['--bg'], TH.css['--b1'], TH.css['--b2']].join();
    if (key === sceneKey) return;
    sceneKey = key;
    const r = Math.min(2, devicePixelRatio || 1, 8000 / round),
      up = Math.ceil(tall * 1.3 + 4);
    scene = el('canvas');
    scene.width = round * r;
    scene.height = (up + 4) * r;
    Object.assign(scene, { r: scene.width / round, round, up, tall: up + 4 });
    const x = scene.getContext('2d');
    x.scale(scene.r, scene.r);
    drawScene(x, kind, round, W, up, tall, TH, wire);
  }
  // The part of the horizon in front of you, in narrow strips so it bends true.
  function horizon(y) {
    if (y - scene.up > H || y < 0) return;
    const { r, round, up, tall } = scene,
      n = Math.ceil(W / 10),
      px = (x) => round / 2 + (api.eye.az(x) / (Math.PI * 2)) * round;
    for (let i = 0; i < n; i++) {
      const a = px((i * W) / n),
        w = px(((i + 1) * W) / n) - a,
        from = ((a % round) + round) % round;
      c.drawImage(
        scene,
        from * r,
        0,
        Math.min(w + 0.5, round - from) * r,
        tall * r,
        (i * W) / n,
        y - up,
        W / n + 0.5,
        tall,
      );
    }
  }

  // alpha is how much of the ride is showing: 0 from above or inside a loop.
  function draw(d, alpha) {
    const still = api.still(),
      TH = api.TH();
    T += d;
    hz = api.eye.horizon;
    const want = on ? 1 : 0;
    e = still ? want : Math.abs(want - e) < 0.003 ? want : e + (want - e) * Math.min(1, d * 5);
    const k = e * e * (3 - 2 * e);
    c.clearRect(0, 0, W, H);
    cv.style.visibility = box.style.visibility = alpha > 0.02 || k > 0 ? 'visible' : 'hidden';
    if (alpha <= 0.02 && !k && !fx.busy) return;
    if (to) {
      to.p = still ? 1 : Math.min(1, to.p + d / to.time);
      Object.assign(cam, to.at(to.p));
      if (to.p >= 1) to = null;
    }
    if (drift.f === cam.f) {
      drift.x += Math.max(-W, Math.min(W, (cam.x - drift.cx) * cam.s));
      drift.y += Math.max(-H, Math.min(H, (cam.y - drift.cy) * cam.s));
    }
    [drift.f, drift.cx, drift.cy] = [cam.f, cam.x, cam.y];
    if (k > 0) {
      const g = c.createLinearGradient(0, 0, 0, H);
      g.addColorStop(0, rgb(TH.top));
      g.addColorStop(1, rgb(TH.low));
      c.globalAlpha = k;
      c.fillStyle = g;
      c.fillRect(0, 0, W, H);
    }
    const ink = TH.light ? [0.2, 0.14, 0.2] : [1, 0.96, 0.9];
    // Distant dust, drifting a little as you move so the sky feels deep.
    if (k > 0) {
      c.fillStyle = rgb(ink);
      for (const [x, y, r, ph] of DUST) {
        const sx = (((x * W - drift.x * 0.03 * r) % W) + W) % W,
          sy = (((y * H - drift.y * 0.03 * r) % H) + H) % H;
        c.globalAlpha = k * (0.22 + 0.16 * Math.sin(T * 0.8 + ph)) * r;
        c.fillRect(sx, sy, r, r);
      }
    }
    if (alpha > 0.02 && k < 1) night.draw(d, alpha * (1 - k), base, TH);
    // Each constellation slides between its small place in the ride and its real one.
    const sl = slots();
    for (const g of sky().g) {
      const t = sl.get(g.id) || null;
      let r = ride.get(g.id);
      if (!r)
        ride.set(g.id, (r = { ...(t || { x: W / 2, y: base * 0.5, s: 0.2, size: 40, mx: 0, my: 0 }), a: 0 }));
      const f = still ? 1 : Math.min(1, d * 1.6);
      if (t) {
        if (r.a < 0.03) Object.assign(r, t, { a: r.a });
        [r.x, r.y, r.size] = [t.x, t.y, t.size];
        for (const q of ['s', 'mx', 'my']) r[q] = lerp(r[q], t[q], f);
      }
      r.a = t && !t.a ? 0 : lerp(r.a, t ? t.a : 0, f);
    }
    nodes = [];
    const mid = midY();
    // Draw from the star you're in, or a few levels out so its neighbors show too.
    let v = cam;
    if (k < 1) v = wide();
    else for (let i = 0; i < 3 && v.f != null; i++) v = D.outer(v);
    const spotOf = (s, g) => {
      const ox = drag?.rs === s.id ? drag.dx : 0,
        oy = drag?.rs === s.id ? drag.dy : 0;
      const bx = (g ? g.x : 0) + s.x,
        by = (g ? g.y : 0) + s.y,
        b = [(bx - v.x) * v.s + W / 2, (by - v.y) * v.s + mid, v.s];
      if (k === 1) return [...b, 1];
      if (!g) {
        const [lx, ly] = looseSpot(s);
        return [lx + ox, ly + oy, 0.2, 0.55 * ghost([s])].map((q, i) =>
          i < 3 ? lerp(q, b[i], k) : lerp(q, 1, k),
        );
      }
      const r = ride.get(g.id),
        dx = drag?.ride === g.id ? drag.dx : 0,
        dy = drag?.ride === g.id ? drag.dy : 0,
        a = [r.x + (s.x - r.mx) * r.s + dx + ox, r.y + (s.y - r.my) * r.s + dy + oy, r.s];
      return [lerp(a[0], b[0], k), lerp(a[1], b[1], k), a[2] * Math.pow(b[2] / a[2], k), lerp(r.a, 1, k)];
    };
    const walk = (s, x, y, sc, a, depth) => {
      const px = sc * 120;
      nodes.push({ s, x, y, sc, a, depth });
      if (px < 9) return;
      const ks = kids(s.id);
      if (!ks.length) return;
      const r = (radius(ks) + 200) * sc * INNER;
      if (x + r < 0 || x - r > W || y + r < 0 || y - r > H) return;
      for (const q of ks) walk(q, x + q.x * INNER * sc, y + q.y * INNER * sc, sc * INNER, a, depth + 1);
    };
    const fade = lerp(alpha, 1, k);
    if (v.f != null) walk(star(v.f), W / 2 - v.x * v.s, mid - v.y * v.s, v.s / INNER, 1, 1);
    else {
      for (const g of sky().g)
        if (k > 0 || ride.get(g.id).a > 0.02) for (const s of everything(g.id)) walk(s, ...spotOf(s, g), 0);
      for (const s of sky().s) if (s.p == null && s.g == null) walk(s, ...spotOf(s, null), 0);
    }
    const pos = new Map(nodes.map((n) => [n.s.id, n]));
    // Lines first.
    const line = (a, b, mine, w = 1) => {
      const p = pos.get(a.id),
        q = pos.get(b.id);
      if (!p || !q) return;
      w *= Math.min(starry(a, p.sc), starry(b, q.sc));
      if (w < 0.02) return;
      const lit = state(a) !== 'idea' && state(b) !== 'idea';
      c.globalAlpha = fade * Math.min(p.a, q.a) * (mine ? 0.7 : lit ? 0.6 : 0.3) * w;
      c.strokeStyle = rgb(lit ? (state(a) === 'done' && state(b) === 'done' ? GOLD : TH.flame[2]) : ink);
      c.lineWidth = mine ? 1.8 : 1.1;
      c.beginPath();
      const dx = q.x - p.x,
        dy = q.y - p.y,
        l = Math.hypot(dx, dy) || 1,
        o = Math.min(l * 0.3, 7);
      c.moveTo(p.x + (dx / l) * o, p.y + (dy / l) * o);
      c.lineTo(q.x - (dx / l) * o, q.y - (dy / l) * o);
      c.stroke();
    };
    // Connectors between board items stop at their edges and carry an arrowhead.
    const flow = (a, b) => BOARD.has(a.k) || BOARD.has(b.k);
    const edge = (n, tx, ty) => {
      const box2 = BOARD.has(n.s.k),
        w = box2 ? ((n.s.w || 120) / 2) * n.sc + 5 : 12,
        h = box2 ? ((n.s.h || 80) / 2) * n.sc + 5 : 12,
        dx = tx - n.x,
        dy = ty - n.y,
        f = Math.min(w / (Math.abs(dx) || 1e-6), h / (Math.abs(dy) || 1e-6), 1);
      return [n.x + dx * f, n.y + dy * f];
    };
    const arrow = (a, b) => {
      const p = pos.get(a.id),
        q = pos.get(b.id);
      if (!p || !q || k < 0.3) return;
      const [x1, y1] = edge(p, q.x, q.y),
        [x2, y2] = edge(q, p.x, p.y),
        t = Math.atan2(y2 - y1, x2 - x1),
        z = Math.max(5, Math.min(13, 11 * p.sc));
      c.globalAlpha = k * 0.85;
      c.strokeStyle = c.fillStyle = rgb(ink);
      c.lineWidth = Math.max(1.2, Math.min(3, 2 * p.sc));
      c.beginPath();
      c.moveTo(x1, y1);
      c.lineTo(x2 - Math.cos(t) * z * 0.8, y2 - Math.sin(t) * z * 0.8);
      c.stroke();
      c.beginPath();
      c.moveTo(x2, y2);
      c.lineTo(x2 - Math.cos(t - 0.45) * z, y2 - Math.sin(t - 0.45) * z);
      c.lineTo(x2 - Math.cos(t + 0.45) * z, y2 - Math.sin(t + 0.45) * z);
      c.fill();
    };
    if (k > 0.3) tidy(k, ink);
    for (const g of sky().g) {
      const mine = members(g.id),
        whole = everything(g.id);
      for (const l of lines(mine)) line(...l);
      // Notes and shapes join in as you zoom out and they turn into stars.
      if (whole.length > mine.length)
        for (const l of lines(whole)) if (BOARD.has(l[0].k) || BOARD.has(l[1].k)) line(...l);
    }
    for (const n of nodes) {
      const ks = kids(n.s.id);
      if (ks.length && n.sc * 120 > 30) {
        for (const q of ks) line(n.s, q, false, 0.55);
        for (const [a, b, m] of lines(ks)) if (m && !flow(a, b)) line(a, b, true);
      }
      // Connections that reach across constellations.
      for (const id of n.s.links || []) {
        const b = star(id);
        if (!b) continue;
        if (flow(n.s, b)) {
          if (starry(n.s, n.sc) * starry(b, pos.get(b.id)?.sc ?? 0) < 0.5) arrow(n.s, b);
        } else if (b.g !== n.s.g || b.p !== n.s.p) line(n.s, b, true, 0.6);
      }
    }
    // A constellation waiting for its first star: a faint ring of sky.
    hollow.clear();
    for (const g of sky().g) {
      if (everything(g.id).length || v.f != null) continue;
      const r = ride.get(g.id),
        x = lerp(r.x, (g.x - v.x) * v.s + W / 2, k),
        y = lerp(r.y, (g.y - v.y) * v.s + mid, k),
        R = Math.max(13, lerp(r.size * 0.3, 90 * v.s, k)),
        a = fade * lerp(r.a, 1, k);
      hollow.set(g.id, { x, y, R });
      if (a < 0.02 || x < -R || x > W + R) continue;
      c.globalAlpha = a * 0.22;
      c.drawImage(sprite(ink), x - R * 1.5, y - R * 1.5, R * 3, R * 3);
      c.globalAlpha = a * (0.5 + (still ? 0 : 0.12 * Math.sin(T * 1.1)));
      c.strokeStyle = rgb(ink);
      c.lineWidth = 1.2;
      c.setLineDash([2, 6]);
      c.beginPath();
      c.arc(x, y, R, 0, 6.283);
      c.stroke();
      c.setLineDash([]);
    }
    // Then stars.
    c.globalCompositeOperation = TH.light ? 'source-over' : 'lighter';
    for (const n of nodes) {
      const far = starry(n.s, n.sc);
      if (far < 0.02 || n.x < -60 || n.x > W + 60 || n.y < -60 || n.y > H + 60) continue;
      const st = state(n.s),
        col = st === 'burn' ? TH.flame[2] : st === 'done' ? GOLD : BOARD.has(n.s.k) ? TINT[n.s.c || 0] : ink,
        warm = Math.min(
          1,
          kids(n.s.id).length * 0.14 + (n.s.note ? 0.15 : 0) + glow(n.s.seen, Date.now()) * 0.3,
        ),
        grow = Math.min(2.1, 0.62 + Math.sqrt(n.sc) * 0.85),
        tw = still ? 1 : 0.9 + 0.1 * Math.sin(T * (st === 'burn' ? 4.2 : 1.1) + n.s.id),
        r = (5.5 + warm * 5 + (st !== 'idea' ? 3 : 0)) * grow * Math.pow(0.82, Math.min(3, n.depth)) * tw;
      c.globalAlpha = fade * far * n.a * (0.72 + 0.28 * warm);
      c.drawImage(sprite(col), n.x - r * 2, n.y - r * 2, r * 4, r * 4);
      // A crisp point in the glow keeps it a star and not a smudge.
      c.globalAlpha = fade * far * n.a;
      c.fillStyle = rgb(st === 'idea' ? ink : st === 'done' ? GOLD : TH.flame[3]);
      c.beginPath();
      c.arc(n.x, n.y, Math.max(0.9, r * 0.24), 0, 6.283);
      c.fill();
      if (st === 'done' || (sel?.s === n.s.id && k > 0.5) || joining === n.s.id) {
        c.globalAlpha = fade * n.a * 0.8;
        c.strokeStyle = rgb(st === 'done' ? GOLD : ink);
        c.lineWidth = 1.2;
        c.beginPath();
        c.arc(n.x, n.y, r * 1.5 + 3, 0, 6.283);
        c.stroke();
      }
    }
    c.globalCompositeOperation = 'source-over';
    c.globalAlpha = 1;
    scenery();
    if (scene && alpha > 0.02 && k < 1) {
      c.globalAlpha = alpha;
      horizon(hz + k * H * 0.5);
      c.globalAlpha = 1;
    }
    // The name of the star in your hand, since the ride shows stars without names.
    if (drag?.rs && drag.px != null) {
      c.font = '600 17px ' + getComputedStyle(document.body).fontFamily;
      c.textAlign = 'center';
      c.fillStyle = rgb(ink);
      c.shadowColor = rgb(TH.low);
      c.shadowBlur = 6;
      const s = star(drag.rs),
        w = Math.min(W / 2 - 8, c.measureText(s.n).width / 2);
      c.fillText(s.n, Math.max(w + 8, Math.min(W - w - 8, drag.px)), drag.py - 30, W - 16);
      c.shadowBlur = 0;
    }
    let held2 = null;
    if (drag?.px != null) {
      const from = on ? H * 0.45 : Math.max(40, hz * 0.7),
        end = on ? H - 92 : Math.min(hz + 36, H * 0.72);
      held2 = { x: drag.px, y: drag.py, h: Math.max(0, Math.min(1, (drag.py - from) / (end - from))) };
    }
    fx.draw(d, TH, ink, held2);
    dom(k, fade, pos);
  }
  const fx = makeFx(c, sprite, api),
    night = makeNight(c, sprite, api);

  /* ---------- grid and guides ---------- */
  function tidy(k, ink) {
    if (api.S().grid) {
      let u = 40 * cam.s;
      while (u < 22) u *= 4;
      while (u > 110) u /= 4;
      const ox = (((W / 2 - cam.x * cam.s) % u) + u) % u,
        oy = (((midY() - cam.y * cam.s) % u) + u) % u;
      c.globalAlpha = k * 0.24;
      c.fillStyle = rgb(ink);
      for (let x = ox; x < W; x += u) for (let y = oy; y < H; y += u) c.fillRect(x - 0.7, y - 0.7, 1.5, 1.5);
    }
    if (!drag?.guide) return;
    c.globalAlpha = 0.9;
    c.strokeStyle = api.TH().css['--late'];
    c.lineWidth = 1;
    c.setLineDash([5, 4]);
    c.beginPath();
    if (drag.guide.x != null) {
      c.moveTo(drag.guide.x, 0);
      c.lineTo(drag.guide.x, H);
    }
    if (drag.guide.y != null) {
      c.moveTo(0, drag.guide.y);
      c.lineTo(W, drag.guide.y);
    }
    c.stroke();
    c.setLineDash([]);
  }

  /* ---------- buttons and labels over the drawing ---------- */
  function item(key, make) {
    let x = pool.get(key);
    if (!x) {
      pool.set(key, (x = { b: make(), w: '' }));
      box.append(x.b);
    }
    x.live = true;
    return x;
  }
  function picture(s) {
    if (!s.m) return null;
    if (pics.has(s.m)) return pics.get(s.m);
    pics.set(s.m, null);
    getMedia(s.m).then((v) => {
      if (v) pics.set(s.m, URL.createObjectURL(new Blob([v.data], { type: v.type })));
      if (api.still()) api.redraw();
    });
    return null;
  }
  // A sticky note, text, shape or table: a real box that grows as you zoom.
  function slab(n, lab) {
    const s = n.s,
      w = s.w || 120,
      h = s.h || 80;
    if (w * n.sc < 7 || n.x + w * n.sc < 0 || n.x - w * n.sc > W || n.y + h * n.sc < 0 || n.y - h * n.sc > H)
      return;
    const x = item('s' + s.id, () => {
      const b = el('button', 'slab');
      b.dataset.s = s.id;
      return b;
    });
    const key = [s.k, s.n, s.c, s.sh, w, h, JSON.stringify(s.rows || 0)].join('|');
    if (x.w !== key) {
      x.w = key;
      x.b.className = ['slab', s.k, 'c' + (s.c || 0), s.sh || ''].join(' ');
      x.b.style.width = w + 'px';
      x.b.style.height = h + 'px';
      x.b.textContent = '';
      if (s.k === 'table') {
        const t = el('table');
        for (const r of s.rows || []) {
          const tr = el('tr');
          for (const v of r) tr.append(el(r === s.rows[0] ? 'th' : 'td', '', v));
          t.append(tr);
        }
        x.b.append(t);
      } else x.b.append(el('span', '', s.n));
      x.b.setAttribute(
        'aria-label',
        { note: 'Sticky note: ', text: 'Text: ', table: 'Table: ', shape: 'Shape: ' }[s.k] + (s.n || 'empty'),
      );
    }
    x.b.style.opacity = lab * (1 - starry(s, n.sc));
    x.b.style.zIndex = drag?.s === s.id ? 5 : 0;
    x.b.classList.toggle('pick', sel?.s === s.id || joining === s.id);
    x.b.style.transform = `translate(${n.x.toFixed(1)}px,${n.y.toFixed(1)}px) scale(${n.sc.toFixed(4)}) translate(-50%,-50%)`;
  }
  function dom(k, fade, pos) {
    for (const x of pool.values()) x.live = false;
    const move = (b, x, y) => (b.style.transform = `translate(${x.toFixed(1)}px,${y.toFixed(1)}px)`);
    if (k < 0.5) {
      for (const g of sky().g) {
        const r = ride.get(g.id);
        if (!r || r.a < 0.1) continue;
        const x = item('c' + g.id, () => {
          const b = el('button', 'cn');
          b.dataset.g = g.id;
          b.append(el('span'));
          return b;
        });
        const w = Math.max(44, r.size),
          dx = drag?.ride === g.id ? drag.dx : 0,
          dy = drag?.ride === g.id ? drag.dy : 0;
        x.b.style.width = x.b.style.height = w + 'px';
        move(x.b, r.x - w / 2 + dx, r.y - w / 2 + dy);
        x.b.style.opacity = fade * (1 - k * 2);
        x.b.firstChild.textContent = g.n;
        x.b.classList.toggle('on', named === 'g' + g.id);
        x.b.classList.toggle('bare', !everything(g.id).length);
        x.b.setAttribute('aria-label', 'Constellation ' + g.n + ', ' + about(g.id));
      }
      // Ideas that aren't in a constellation yet can be tapped and dragged too.
      for (const n of nodes) {
        if (n.s.g != null || n.s.p != null || n.x < -40 || n.x > W + 40) continue;
        const x = item('l' + n.s.id, () => {
          const b = el('button', 'cn');
          b.dataset.s = n.s.id;
          b.append(el('span'));
          return b;
        });
        x.b.style.width = x.b.style.height = '44px';
        move(x.b, n.x - 22, n.y - 22);
        x.b.style.opacity = fade * (1 - k * 2);
        x.b.firstChild.textContent = n.s.n;
        x.b.classList.toggle('on', named === 's' + n.s.id);
        x.b.setAttribute('aria-label', 'Idea ' + n.s.n);
      }
    } else {
      const lab = (k - 0.5) * 2;
      for (const n of nodes) {
        const px = n.sc * 120;
        if (BOARD.has(n.s.k)) {
          slab(n, lab);
          continue;
        }
        if (px < 20 || n.x < -140 || n.x > W + 140 || n.y < -120 || n.y > H + 60) continue;
        const s = n.s,
          x = item('s' + s.id, () => {
            const b = el('button', 'st');
            b.dataset.s = s.id;
            b.append(el('img'), el('span'));
            b.firstChild.alt = '';
            b.firstChild.draggable = false;
            return b;
          }),
          pic = picture(s),
          big = Math.min(Math.min(W, H) * 0.8, n.sc * 92),
          show = !!pic && big > 18,
          [img, t] = x.b.children,
          deep = n.sc > 2.6 && s.note;
        img.hidden = !show;
        if (show) {
          if (img.src !== pic) img.src = pic;
          img.style.width = big + 'px';
        }
        const key = [s.n, deep ? s.note.slice(0, 220) : '', s.k, state(s), s.u || '', kids(s.id).length].join(
          '|',
        );
        if (x.w !== key) {
          x.w = key;
          t.textContent = s.n;
          const bits = [
            state(s) === 'burn' ? 'In the river' : state(s) === 'done' ? 'Done' : '',
            s.k === 'link' && s.u ? api.host(s.u) : '',
          ].filter(Boolean);
          if (bits.length) t.append(el('small', state(s), bits.join(', ')));
          if (deep) t.append(el('em', '', s.note.slice(0, 220)));
          x.b.setAttribute(
            'aria-label',
            s.n +
              (bits.length ? ', ' + bits.join(', ') : '') +
              (kids(s.id).length ? ', ' + kids(s.id).length + ' inside' : ''),
          );
        }
        t.style.opacity = lab * Math.max(0, Math.min(1, (px - 44) / 26));
        t.style.top = (show ? big / 2 + 6 : 14) + 'px';
        t.style.maxWidth = Math.max(84, Math.min(190, px * 0.98)) + 'px';
        x.b.style.zIndex = drag?.s === s.id ? 5 : 1;
        x.b.classList.toggle('pick', sel?.s === s.id);
        x.b.classList.toggle('aim', drag?.over === s.id);
        move(x.b, n.x, n.y);
      }
      for (const g of sky().g) {
        const a = everything(g.id)
          .map((s) => pos.get(s.id))
          .filter(Boolean);
        if (at?.g === g.id && sel?.g !== g.id) continue;
        const bare = !everything(g.id).length && hollow.get(g.id);
        if (!bare && (!a.length || a[0].sc > 2.4)) continue;
        const x = item('g' + g.id, () => {
            const b = el('button', 'gn');
            b.dataset.g = g.id;
            return b;
          }),
          cx = bare ? bare.x : (Math.min(...a.map((n) => n.x)) + Math.max(...a.map((n) => n.x))) / 2,
          cy = bare
            ? bare.y - bare.R - 22
            : Math.min(
                ...a.map((n) => n.y - (BOARD.has(n.s.k) ? (n.s.h / 2) * n.sc : n.s.m ? 50 * n.sc : 8)),
              ) - 26;
        x.b.textContent = g.n;
        x.b.style.opacity = lab;
        x.b.classList.toggle('pick', sel?.g === g.id);
        move(x.b, Math.max(60, Math.min(W - 60, cx)), Math.max(74, cy));
        x.b.style.visibility = cx < -80 || cx > W + 80 || cy < -60 || cy > H ? 'hidden' : 'visible';
      }
    }
    for (const [key, x] of pool)
      if (!x.live) {
        if (x.b.contains(document.activeElement)) $('skback').focus({ preventScroll: true });
        x.b.remove();
        pool.delete(key);
      }
  }

  /* ---------- flying about ---------- */
  function fly(t) {
    at = t;
    const dest = view(t),
      way = D.flight(cam, dest);
    // Too many levels away to fly through: just arrive.
    if (api.still() || !Number.isFinite(way.at(0.01).s + way.at(0.01).x)) {
      Object.assign(cam, dest);
      to = null;
    } else to = { ...way, p: 0 };
    pick(null);
    if (t) touch(t.s ? star(t.s) : members(t.g)[0] || {});
    ui();
    again();
  }
  const again = () => api.still() && api.redraw();
  function open(t = null) {
    if (!on) {
      on = true;
      named = null;
      Object.assign(cam, view(t));
      to = null;
      box.classList.add('open');
      $('stage').classList.add('sky');
      if (!api.still()) cam.s *= 0.9;
      $('skback').focus({ preventScroll: true });
    }
    fly(t);
    api.stash();
  }
  // The constellation at, or close to, a spot in the ride.
  function nearby(x, y) {
    let t = null,
      d = 1;
    for (const [id, r] of ride) {
      const q = Math.hypot(r.x - x, r.y - y) / Math.max(70, r.size * 0.8);
      if (r.a > 0.1 && q < d) [d, t] = [q, { g: id }];
    }
    return t;
  }
  // The tool in hand, and what to call with it: kind, then where on screen.
  let tool = null,
    onPlace = () => {},
    onEdit = () => {},
    last = { at: 0, x: 0, y: 0 };
  function setTool(t) {
    tool = tool === t ? null : t;
    joining = null;
    pick(null);
    box.classList.toggle('place', !!tool);
    for (const b of document.querySelectorAll('#tools [data-t]'))
      b.setAttribute('aria-pressed', b.dataset.t === tool);
  }
  // Slides the board so a spot near the keyboard comes up into view. Returns where it ends up.
  function clearOf(y) {
    const best = H * 0.34;
    if (y <= H * 0.42) return y;
    const dest = { ...cam, y: cam.y + (y - best) / cam.s };
    if (api.still()) Object.assign(cam, dest);
    else to = { ...D.flight(cam, dest), time: 0.25, p: 0 };
    again();
    return best;
  }
  // And back again once the writing is done.
  function slideBack(v) {
    if (api.still()) Object.assign(cam, v);
    else to = { ...D.flight(cam, v), time: 0.3, p: 0 };
    again();
  }
  // Puts something exactly where you tapped. In open sky, it starts a constellation.
  function drawAt(o, x, y, view2 = cam) {
    const s = fresh({ ...o, fix: 1 });
    api.change('', () => {
      const put = (v) => [(x - W / 2) / v.s + v.x, (y - midY()) / v.s + v.y];
      if (at?.s) {
        const p = star(at.s);
        [s.x, s.y] = put(D.within(view2, p.id));
        s.p = p.id;
        s.g = p.g;
      } else {
        const [wx, wy] = put(D.within(view2, null));
        let g = at?.g ? group(at.g) : null,
          d = 1;
        if (!g)
          for (const q of sky().g) {
            const m = middle(q.id, true),
              r = Math.hypot(q.x + m.x - wx, q.y + m.y - wy) / (m.r + 60);
            if (r < d) [d, g] = [r, q];
          }
        // In open sky it stays loose until it finds a constellation.
        s.g = g ? g.id : null;
        s.x = wx - (g ? g.x : 0);
        s.y = wy - (g ? g.y : 0);
      }
      s.x = Math.round(s.x);
      s.y = Math.round(s.y);
      sky().s.push(s);
      if (s.p != null) touch(star(s.p));
      else if (s.g != null) {
        const g = group(s.g),
          own = sky().s.filter((q) => q.g === g.id && q.p == null && !BOARD.has(q.k));
        g.seen = Date.now();
        if (g.auto && own.length > 1 && own.length < 4) g.n = nameFor(own);
      }
    });
    $('toast').hidden = true;
    sync();
    api.learn('canvas');
    again();
    return s;
  }
  // What a double tap makes here: a star if it's in or beside a constellation,
  // otherwise a constellation.
  function kindAt(x, y) {
    if (!on) return nearby(x, y) ? 'star' : 'con';
    if (at) return 'star';
    const o = wide(),
      wx = (x - W / 2) / o.s + o.x,
      wy = (y - midY()) / o.s + o.y;
    return sky().g.some((g) => {
      const m = middle(g.id, true);
      return Math.hypot(g.x + m.x - wx, g.y + m.y - wy) < m.r + 60;
    })
      ? 'star'
      : 'con';
  }
  // Starts a constellation where you tapped, with a name and no stars yet.
  function found(name, x, y, v) {
    const g = { id: api.nid(), n: name, at: Date.now(), seen: Date.now(), own: 1 };
    api.change(on ? '' : name + ' is in your sky. Pinch it open to add stars.', () => {
      if (on) {
        const o = D.within(v, null);
        g.x = Math.round((x - W / 2) / o.s + o.x);
        g.y = Math.round((y - midY()) / o.s + o.y);
      } else {
        const q = api.eye.from(x, y);
        g.spot = { az: Math.atan2(Math.sin(q.az), Math.cos(q.az)), al: Math.max(0.06, q.al), big: 0.145 };
        [g.x, g.y] = patch(taken(), []);
      }
      sky().g.push(g);
    });
    sync();
    api.learn('canvas');
    if (on) {
      $('toast').hidden = true;
      fly({ g: g.id });
    }
    again();
  }
  // A star added from the ride, to the constellation you tapped beside.
  function addAbove(o, x, y) {
    const t = nearby(x, y);
    if (!t) return add([o], null);
    const s = fresh({ ...o, fix: 1 });
    api.change('Added to ' + group(t.g).n + '.', () => {
      const r = ride.get(t.g),
        g = group(t.g);
      s.g = g.id;
      s.x = Math.round((x - r.x) / r.s + r.mx);
      s.y = Math.round((y - r.y) / r.s + r.my);
      g.seen = Date.now();
      sky().s.push(s);
      const own = sky().s.filter((q) => q.g === g.id && q.p == null && !BOARD.has(q.k));
      if (g.auto && own.length < 4) g.n = nameFor(own);
    });
    sync();
    again();
  }
  // Lets a whole constellation go.
  function dissolve(id) {
    for (const s of [...everything(id)]) remove(s);
    sky().g = sky().g.filter((g) => g.id !== id);
    ride.delete(id);
  }
  let arriving = 0;
  function wheelIn(x, y) {
    open(nearby(x, y));
    api.learn('sky');
    // The rest of the same flick shouldn't overshoot.
    arriving = performance.now() + 450;
  }
  // A pinch that began in the ride opens the sky and keeps going. fingers: id to [x, y].
  function pinchIn(fingers, x, y) {
    const t = nearby(x, y);
    letGo();
    open(t);
    // The fingers have it from here, not the usual flight.
    Object.assign(cam, view(t));
    const q = t && ride.get(t.g);
    if (q) {
      // Start at exactly the size and place it had in the ride, so nothing jumps.
      const g = group(t.g);
      Object.assign(cam, { f: null, s: q.s });
      cam.x = g.x + q.mx + (W / 2 - q.x) / q.s;
      cam.y = g.y + q.my + (midY() - q.y) / q.s;
    }
    to = null;
    const r = box.getBoundingClientRect();
    for (const [id, p] of fingers) pts.set(id, [p[0] - r.left, p[1] - r.top]);
    startPinch();
    // What's under the fingers slides to the middle as it grows.
    Object.assign(pinch, {
      k: 1,
      in: q ? [W / 2 - x, midY() - y] : null,
      sx: q ? 0 : W / 2 - x,
      sy: q ? 0 : midY() - y,
    });
    api.learn('sky');
    again();
  }
  function close() {
    if (!on) return;
    if (tool) setTool(tool);
    on = false;
    at = sel = joining = null;
    to = null;
    box.classList.remove('open');
    $('stage').classList.remove('sky');
    ui();
    api.render();
    again();
  }
  function back() {
    if (tool) return setTool(tool);
    if (joining) {
      joining = null;
      return ui();
    }
    if (!at) return close();
    if (at.g) return close();
    const s = star(at.s);
    fly(s.p != null ? { s: s.p } : s.g != null ? { g: s.g } : null);
  }
  function ui() {
    const s = at?.s && star(at.s),
      g = at?.g && group(at.g);
    $('skh').hidden = !on;
    $('skn').disabled = !g;
    $('skn').textContent = s ? s.n : g ? g.n : 'Your sky';
    $('sksub').textContent = joining
      ? 'Tap the star to connect it to.'
      : s
        ? [
            s.g != null ? 'In ' + group(s.g)?.n : '',
            kids(s.id).length ? kids(s.id).length + ' inside' : 'Add the first detail',
          ]
            .filter(Boolean)
            .join('. ')
        : g
          ? about(g.id) + (api.S().tips?.canvas ? '' : '. Double-tap to add a star')
          : sky().g.length + (sky().g.length === 1 ? ' constellation' : ' constellations');
    $('skbar').hidden = !on || !sel || !!joining;
    $('sknav').hidden = !on || (!!sel && !joining);
    if (sel) {
      const t = sel.s ? star(sel.s) : group(sel.g),
        st = sel.s ? loops.get(sel.s)?.open : gloops.get(sel.g)?.open;
      $('sbn').textContent = t.n || 'Empty';
      const slabby = !!sel.s && BOARD.has(t.k);
      $('sbopen').textContent = slabby ? 'Edit' : sel.s ? 'Details' : 'Rename';
      $('sbin').hidden = slabby;
      $('sbnext').hidden = t.k !== 'shape' && t.k !== 'note';
      $('sbdel').hidden = !slabby;
      $('sbriv').hidden = t.k === 'table';
      $('sbjoin').hidden = !sel.s;
      $('sbin').textContent = sel.s ? 'Add inside' : 'Add here';
      $('sbriv').textContent = st ? 'Show its loop' : 'To the river';
    }
  }
  function pick(t) {
    sel = t;
    ui();
  }

  /* ---------- touch ---------- */
  const pts = new Map();
  let held = null,
    pinch = null,
    press = null;
  const where = (ev) => {
    const r = box.getBoundingClientRect();
    return [ev.clientX - r.left, ev.clientY - r.top];
  };
  const thing = (ev) => {
    const b = ev.target.closest?.('[data-s],[data-g]');
    return b ? (b.dataset.s ? { s: +b.dataset.s } : { g: +b.dataset.g }) : null;
  };
  function startPinch() {
    const [a, b] = [...pts.values()];
    letGo(true);
    to = null;
    pinch = { d: Math.hypot(a[0] - b[0], a[1] - b[1]), x: (a[0] + b[0]) / 2, y: (a[1] + b[1]) / 2 };
  }
  function letGo(keep) {
    clearTimeout(held);
    press = null;
    if (drag) drop(null);
    if (!keep) pts.clear();
  }
  // From the ride, a finger on a star takes that star. Anywhere else in the
  // constellation takes all of it.
  function grab(p, by) {
    if (p.t.s) return { rs: p.t.s };
    const a = members(p.t.g);
    let d = by === 'mouse' ? 14 : 19,
      best = null;
    if (a.length > 1)
      for (const n of nodes) {
        if (n.depth || n.s.g !== p.t.g || BOARD.has(n.s.k)) continue;
        const q = Math.hypot(n.x - p.x, n.y - p.y);
        if (q < d) [d, best] = [q, n.s.id];
      }
    return best ? { rs: best } : { ride: p.t.g };
  }
  const river = (y) => (on ? y > H - 92 : y > Math.min(hz + 36, H * 0.72));
  box.addEventListener('pointerdown', (ev) => {
    if (ev.button) return;
    const [x, y] = where(ev);
    pts.set(ev.pointerId, [x, y]);
    clearTimeout(held);
    if (pts.size === 2 && on) return startPinch();
    press = { t: thing(ev), x, y, lx: x, ly: y, moved: false };
    to = null;
    if (press.t)
      held = setTimeout(() => {
        if (!press || press.moved) return;
        press.done = true;
        navigator.vibrate?.(15);
        api.learn('sky');
        on ? fly(press.t) : open(press.t);
      }, 420);
  });
  addEventListener('pointermove', (ev) => {
    if (!pts.has(ev.pointerId)) return;
    const [x, y] = where(ev);
    pts.set(ev.pointerId, [x, y]);
    if (pinch && pts.size > 1) {
      const [a, b] = [...pts.values()],
        d = Math.hypot(a[0] - b[0], a[1] - b[1]),
        mx = (a[0] + b[0]) / 2,
        my = (a[1] + b[1]) / 2;
      cam.x -= (mx - pinch.x) / cam.s;
      cam.y -= (my - pinch.y) / cam.s;
      let { sx = 0, sy = 0, k = 1 } = pinch;
      zoom(d / pinch.d, mx + sx, my + sy);
      k *= d / pinch.d;
      if (pinch.in) {
        const f = Math.max(0, Math.min(1, Math.log(k) / Math.log(3)));
        cam.x -= (pinch.in[0] * f - sx) / cam.s;
        cam.y -= (pinch.in[1] * f - sy) / cam.s;
        [sx, sy] = [pinch.in[0] * f, pinch.in[1] * f];
      }
      pinch = { ...pinch, d, x: mx, y: my, sx, sy, k };
      nowIn();
      return again();
    }
    if (!press || press.done) return;
    if (!press.moved && Math.hypot(x - press.x, y - press.y) < 8) return;
    if (!press.moved) {
      press.moved = true;
      clearTimeout(held);
      if (press.t && (!on || press.t.s || press.t.g)) {
        drag = on
          ? { ...press.t, was: JSON.stringify(sky()) }
          : { ...grab(press, ev.pointerType), dx: 0, dy: 0 };
        try {
          box.setPointerCapture(ev.pointerId);
        } catch {}
      }
    }
    const dx = x - press.lx,
      dy = y - press.ly;
    press.lx = x;
    press.ly = y;
    if (drag) {
      drag.px = x;
      drag.py = y;
      if (drag.ride || drag.rs) {
        drag.dx += dx;
        drag.dy += dy;
      } else if (drag.s) {
        const s = star(drag.s),
          n = nodes.find((q) => q.s.id === drag.s),
          u = n?.sc || cam.s;
        drag.fx = (drag.fx ?? s.x) + dx / u;
        drag.fy = (drag.fy ?? s.y) + dy / u;
        [s.x, s.y] = [drag.fx, drag.fy];
        drag.guide = null;
        if (BOARD.has(s.k)) lineUp(s, u);
        drag.over = null;
        if (!river(y) && !BOARD.has(s.k))
          for (const q of nodes)
            if (q.s.id !== s.id && q.s.k === 'idea' && !under(q.s, s.id) && Math.hypot(q.x - x, q.y - y) < 26)
              drag.over = q.s.id;
      } else {
        const g = group(drag.g),
          u = wide().s;
        g.x += dx / u;
        g.y += dy / u;
      }
      $('drop').hidden = false;
      $('drop').classList.toggle('hot', river(y));
      $('drop').classList.toggle('low', !on);
    } else if (on) {
      cam.x -= dx / cam.s;
      cam.y -= dy / cam.s;
    }
    again();
  });
  // Snaps to the grid when it's on, and to the middles of neighbors either way.
  function lineUp(s, u) {
    const near = sky().s.filter((q) => q.id !== s.id && q.p === s.p && q.g === s.g && BOARD.has(q.k)),
      tol = 7 / u,
      gx = near.find((q) => Math.abs(q.x - s.x) < tol),
      gy = near.find((q) => Math.abs(q.y - s.y) < tol),
      at2 = (o) => o && nodes.find((q) => q.s === o);
    if (api.S().grid) [s.x, s.y] = [Math.round(s.x / 20) * 20, Math.round(s.y / 20) * 20];
    if (gx) s.x = gx.x;
    if (gy) s.y = gy.y;
    if (gx || gy) drag.guide = { x: at2(gx)?.x ?? null, y: at2(gy)?.y ?? null };
  }
  const under = (s, id) => s.id === id || (s.p != null && under(star(s.p), id));
  for (const n of ['pointerup', 'pointercancel'])
    addEventListener(n, (ev) => {
      if (!pts.delete(ev.pointerId)) return;
      clearTimeout(held);
      if (pinch) {
        if (!pts.size) {
          pinch = null;
          settle();
        }
        return;
      }
      const p = press;
      press = null;
      if (!p || p.done) return;
      const [x, y] = where(ev);
      if (drag) return drop(n === 'pointerup' ? y : null);
      if (!p.moved && n === 'pointerup') tap(p.t, x, y, ev.timeStamp);
    });
  // Keyboards and screen readers click without pointers.
  box.addEventListener('click', (ev) => {
    if (ev.detail) return;
    const t = thing(ev);
    if (!t) return;
    if (!on) open(t);
    else tap(t);
  });
  box.addEventListener(
    'wheel',
    (ev) => {
      if (!on) return;
      ev.preventDefault();
      if (performance.now() < arriving) return;
      to = null;
      const [x, y] = where(ev);
      if (ev.ctrlKey || !ev.shiftKey) zoom(Math.exp(-ev.deltaY * (ev.ctrlKey ? 0.01 : 0.0022)), x, y);
      clearTimeout(held);
      held = setTimeout(settle, 220);
      again();
    },
    { passive: false },
  );
  function zoom(f, x, y) {
    const wx = (x - W / 2) / cam.s + cam.x,
      wy = (y - midY()) / cam.s + cam.y;
    // No floor to hit: getting close to a star puts you inside it. See depth.js.
    cam.s = Math.max(
      cam.f == null ? view(null).s * 0.35 : 0,
      Math.min(kids(cam.f).length || cam.f == null ? 40 : 9, cam.s * f),
    );
    cam.x = wx - (x - W / 2) / cam.s;
    cam.y = wy - (y - midY()) / cam.s;
    Object.assign(
      cam,
      D.settle({ ...cam }, (id) =>
        (id == null ? sky().s.filter((s) => s.p == null) : kids(id)).filter((s) => !BOARD.has(s.k)),
      ),
    );
  }
  // After zooming by hand, work out what you're looking at now.
  function settle() {
    if (!on) return;
    if (cam.f == null && cam.s < view(null).s * 0.55) return close();
    nowIn();
    again();
  }
  function nowIn() {
    let best = null,
      d = 1e9;
    for (const n of nodes) {
      const q = Math.hypot(n.x - W / 2, n.y - midY());
      if (n.sc > 2.4 && q < d && q < n.sc * 62) [d, best] = [q, { s: n.s.id }];
    }
    const o = wide();
    if (!best)
      for (const g of sky().g) {
        const m = middle(g.id),
          q = Math.hypot((g.x + m.x - o.x) * o.s, (g.y + m.y - o.y) * o.s);
        if (m.r * o.s > W * 0.24 && q < d && q < m.r * o.s) [d, best] = [q, { g: g.id }];
      }
    if (best?.s === at?.s && best?.g === at?.g) return;
    at = best;
    ui();
  }
  function tap(t, x, y, now = performance.now()) {
    if (!on) {
      const id = t && (t.s ? 's' + t.s : 'g' + t.g);
      if (id && named === id) return open(t);
      named = id || null;
      clearTimeout(tap.t);
      tap.t = setTimeout(() => {
        named = null;
        again();
      }, 5000);
      return again();
    }
    if (joining) {
      const a = joining;
      joining = null;
      if (t?.s && t.s !== a) connect(star(a), star(t.s));
      return ui();
    }
    const twice = x != null && now - last.at < 500 && Math.hypot(x - last.x, y - last.y) < 26;
    last = { at: twice ? 0 : now, x, y };
    if (x != null && !t && (tool || twice)) {
      pick(null);
      return onPlace(tool || kindAt(x, y), x, y);
    }
    // Twice on a star goes into it. Twice on a note opens it.
    if (twice && t) {
      if (t.s && BOARD.has(star(t.s).k)) return (pick(t), onEdit(t.s));
      return fly(t);
    }
    const same = sel && t && sel.s === t.s && sel.g === t.g;
    pick(same ? null : t);
    again();
  }
  function drop(y) {
    const g = drag;
    drag = null;
    $('drop').hidden = true;
    if (g.rs) {
      const s = star(g.rs);
      if (y != null && river(y)) toRiver({ s: s.id }, g);
      else if (y != null) {
        // Over another constellation, it joins that one. Anywhere else, it goes home.
        const t = nearby(g.px, g.py);
        if (t && t.g !== s.g) api.change('Joined ' + group(t.g).n + '.', () => join(s, t.g));
        sync();
      }
      return again();
    }
    if (g.ride) {
      if (y != null && river(y)) toRiver({ g: g.ride }, g);
      else if (y != null && Math.hypot(g.dx, g.dy) > 14) {
        // Let go in the sky, it stays where you put it.
        const r = ride.get(g.ride),
          q = api.eye.from(r.x + g.dx, r.y + g.dy);
        api.change('Moved ' + group(g.ride).n + '.', () => {
          const x = group(g.ride);
          x.spot = {
            az: Math.atan2(Math.sin(q.az), Math.cos(q.az)),
            al: Math.max(0.06, q.al),
            big: (x.spot || skySpot(x.sk ?? 0)).big,
          };
          delete x.sk;
        });
        sync();
      }
      return again();
    }
    if (y == null || river(y)) {
      api.S().sky = JSON.parse(g.was);
      sync();
      if (y != null) toRiver(g.s ? { s: g.s } : { g: g.g }, g);
      return again();
    }
    if (g.g) {
      api.save();
      return;
    }
    const now = JSON.stringify(sky());
    api.S().sky = JSON.parse(g.was);
    sync();
    const moved = JSON.parse(now).s.find((s) => s.id === g.s);
    if (g.over) {
      const into = star(g.over);
      return api.change(moved.n + ' is now inside ' + into.n.toLowerCase() + '.', () =>
        tuck(star(g.s), into),
      );
    }
    const s = star(g.s);
    s.x = Math.round(moved.x);
    s.y = Math.round(moved.y);
    s.fix = 1;
    if (s.p == null && !BOARD.has(s.k)) regroup(s);
    else api.save();
    api.render();
  }
  // Dropped close to another constellation, a star joins it.
  function regroup(s) {
    const w = world(s),
      near = (list) =>
        Math.min(
          1e9,
          ...list.filter((q) => q.id !== s.id).map((q) => Math.hypot(world(q).x - w.x, world(q).y - w.y)),
        );
    const mine = s.g != null ? near(members(s.g)) : 1e9;
    let best = null,
      d = Math.min(mine, 200);
    for (const g of sky().g) {
      if (g.id === s.g) continue;
      const q = near(members(g.id));
      if (q < d) [d, best] = [q, g];
    }
    if (best) {
      api.change('Joined ' + best.n + '.', () => {
        s.x = Math.round(w.x - best.x);
        s.y = Math.round(w.y - best.y);
        const old = s.g;
        s.g = best.id;
        touch(s);
        clear(old);
      });
    } else api.save();
  }
  const clear = (gid) => {
    if (gid == null || group(gid)?.own || sky().s.some((s) => s.g === gid && s.p == null)) return;
    sky().g = sky().g.filter((g) => g.id !== gid);
    ride.delete(gid);
  };
  const deepG = (s, g) => {
    s.g = g;
    for (const q of sky().s.filter((x) => x.p === s.id)) deepG(q, g);
  };
  function tuck(s, into) {
    const old = s.g;
    s.p = into.id;
    [s.x, s.y] = spotFor(
      s,
      sky().s.filter((q) => q.p === into.id && q !== s),
      { inside: true },
    );
    s.links = [];
    for (const q of sky().s) q.links = (q.links || []).filter((l) => l !== s.id);
    deepG(s, into.g);
    touch(into);
    clear(old);
  }
  function connect(a, b) {
    const has = (a.links || []).includes(b.id) || (b.links || []).includes(a.id);
    api.change(has ? 'Disconnected.' : 'Connected.', () => {
      a.links = (a.links || []).filter((l) => l !== b.id);
      b.links = (b.links || []).filter((l) => l !== a.id);
      if (has) return;
      a.links.push(b.id);
      touch(a);
      // Connecting a loose star brings it into the constellation.
      if (a.p == null && b.p == null) {
        if (a.g == null && b.g == null) start([a, b]);
        else if (a.g == null) join(a, b.g);
        else if (b.g == null) join(b, a.g);
      }
    });
  }

  /* ---------- constellations ---------- */
  const span = (q) => (BOARD.has(q.k) ? [q.w / 2, q.h / 2, 0] : q.m ? [62, 74, 14] : [58, 52, 30]);
  function crowds(a, b) {
    const [aw, ah, ad] = span(a),
      [bw, bh, bd] = span(b);
    return Math.abs(a.x - b.x) < aw + bw + 8 && Math.abs(a.y + ad - b.y - bd) < ah + bh + 8;
  }
  // Near the others, but clear of anything already there.
  function spotFor(s, mates, opt) {
    let best = null;
    for (let i = 0; i < 40; i++) {
      [s.x, s.y] = spot(
        mates.filter((q) => !BOARD.has(q.k)),
        s.id + i * 7919,
        opt,
      );
      const n = mates.filter((q) => crowds(s, q)).length;
      if (!n) return [s.x, s.y];
      if (!best || n < best[0]) best = [n, s.x, s.y];
    }
    return best.slice(1);
  }
  const loose = () => sky().s.filter((s) => s.p == null && s.g == null && !BOARD.has(s.k));
  const taken = () => ({
    g: [...sky().g, ...loose().map((s) => ({ id: 'l' + s.id, x: s.x, y: s.y }))],
    s: sky().s,
  });
  function join(s, gid) {
    const own = sky().s.filter((q) => q.g === gid && q.p == null && q !== s),
      old = s.g;
    [s.x, s.y] = spotFor(s, own);
    deepG(s, gid);
    s.p = null;
    const g = group(gid);
    g.seen = Date.now();
    if (g.auto && own.length < 3) g.n = nameFor([...own, s]);
    clear(old);
  }
  function start(list, name) {
    const g = {
      id: api.nid(),
      n: name || nameFor(list),
      x: list[0].x,
      y: list[0].y,
      at: Date.now(),
      seen: Date.now(),
    };
    if (!name) g.auto = 1;
    sky().g.push(g);
    list.forEach((s, i) => {
      [s.x, s.y] = i ? spot(list.slice(0, i), s.id) : [0, 0];
      deepG(s, g.id);
    });
    [g.x, g.y] = patch({ g: sky().g.filter((q) => q !== g), s: sky().s }, list);
    return g;
  }
  // Puts a new star where it belongs. hint: { p }, { g }, { name } or nothing for automatic.
  function settleIn(s, hint, vec) {
    hint ||= {};
    if (hint.p) {
      const p = sky().s.find((q) => q.id === hint.p);
      return (tuck(s, p), p.n);
    }
    if (hint.g) return (join(s, hint.g), group(hint.g).n);
    if (hint.name) {
      const g = sky().g.find((q) => q.n.toLowerCase() === hint.name.toLowerCase());
      return g ? (join(s, g.id), g.n) : start([s], hint.name).n;
    }
    const t = place(s, sky(), vec);
    if (t?.g) return (join(s, t.g), group(t.g).n);
    if (t?.with) return start([t.with, s]).n;
    return null;
  }
  const fresh = (o) => {
    const now = Date.now();
    return {
      id: api.nid(),
      n: '',
      note: '',
      k: 'idea',
      tags: [],
      g: null,
      p: null,
      x: 0,
      y: 0,
      links: [],
      at: now,
      seen: now,
      ...o,
    };
  };
  function add(list, hint) {
    const made = list.map((o) => fresh({ ...o, k: o.k || (o.u ? 'link' : 'idea') }));
    let went = null;
    const put = () => {
      for (const s of made) {
        sky().s.push(s);
        went = settleIn(s, hint) || went;
        if (s.p == null && s.g == null)
          [s.x, s.y] = patch({ ...taken(), g: taken().g.filter((g) => g.id !== 'l' + s.id) }, [s]);
      }
    };
    api.change('', put);
    sync();
    const many = made.length > 1 ? made.length + ' ideas are' : 'Your idea is';
    api.toast(went ? many + ' in ' + went + '.' : many + ' in the sky.', true);
    if (on) fly(hint?.p ? { s: hint.p } : made[0].g != null ? { g: made[0].g } : null);
    if (!hint?.p && !hint?.g && !hint?.name) byMeaning(made.filter((s) => s.g == null));
    return made;
  }
  // With the search model already on this device, loose ideas get a second look.
  async function byMeaning(list, loud) {
    try {
      if (!list.length) return loud && api.toast('Every idea already has a place.');
      if (!loud && !(await api.canEmbed())) return;
      const roots = sky().s.filter((s) => s.p == null),
        v = await api.embed(roots.map(api.gist), loud),
        map = new Map(roots.map((s, i) => [s.id, v[i]])),
        ids = list.map((s) => s.id);
      let n = 0;
      api.quiet(() => {
        for (const id of ids) {
          const s = sky().s.find((q) => q.id === id);
          if (!s || s.g != null || s.p != null) continue;
          if (settleIn(s, {}, (q) => map.get(q.id))) n++;
        }
      });
      sync();
      if (n || loud)
        api.toast(
          n
            ? n + (n > 1 ? ' ideas' : ' idea') + ' found a constellation.'
            : 'Nothing close enough to group yet.',
          n > 0,
        );
    } catch (err) {
      console.error(err);
      if (loud) api.toast("Grouping couldn't load. Check your connection and try again.");
    }
  }

  // Puts a board item in the middle of what you're looking at, or next to another.
  function put(o, next) {
    const s = fresh({ w: 130, h: 90, c: 0, ...o });
    api.change('', () => {
      const from = next && star(next);
      if (from) {
        s.p = from.p;
        s.g = from.g;
        s.x = from.x + (from.w || 120) / 2 + s.w / 2 + 60;
        s.y = from.y;
        // Straight on if it's clear, otherwise a little lower or higher.
        const mates = sky().s.filter((q) => q.p === s.p && q.g === s.g);
        for (let i = 1; i < 40 && mates.some((q) => crowds(s, q)); i++)
          s.y = from.y + Math.ceil(i / 2) * 50 * (i % 2 ? 1 : -1);
        from.links = [...(from.links || []), s.id];
      } else if (at?.s) {
        const p = star(at.s),
          o = D.within(cam, p.id);
        s.p = p.id;
        s.g = p.g;
        s.x = o.x;
        s.y = o.y;
      } else {
        const g = at?.g ? group(at.g) : null,
          o = wide();
        s.g = g ? g.id : null;
        s.x = o.x - (g ? g.x : 0);
        s.y = o.y - (g ? g.y : 0);
      }
      const mates = sky().s.filter((q) => q.p === s.p && q.g === s.g),
        // A star's words hang below it, so it takes up more room than it looks.
        hit = (q) => crowds(s, q),
        [ox, oy] = [s.x, s.y];
      for (let i = 1; !from && i < 200 && (mates.some(hit) || (at?.s && Math.hypot(s.x, s.y) < 110)); i++) {
        s.x = ox + Math.cos(i * 2.4) * Math.sqrt(i) * 34;
        s.y = oy + Math.sin(i * 2.4) * Math.sqrt(i) * 56;
      }
      s.x = Math.round(s.x);
      s.y = Math.round(s.y);
      sky().s.push(s);
      if (s.p != null) touch(star(s.p));
      else if (s.g != null) group(s.g).seen = Date.now();
    });
    $('toast').hidden = true;
    sync();
    fly(at);
    pick({ s: s.id });
    return s;
  }

  /* ---------- down to the river ---------- */
  function asLoop(s) {
    const c2 = kids(s.id)
      .filter((q) => (q.k === 'idea' || q.k === 'link') && !loops.get(q.id)?.open)
      .map(asLoop);
    return api.mk(
      (s.n || 'Note').split('\n')[0],
      { star: s.id, note: [s.note, s.u].filter(Boolean).join('\n') },
      c2,
    );
  }
  function toRiver(t, from) {
    const has = t.s ? loops.get(t.s)?.open : gloops.get(t.g)?.open;
    if (has) {
      if (on) close();
      return api.showLoop(has);
    }
    let l;
    if (t.s) l = asLoop(star(t.s));
    else {
      const g = group(t.g),
        a = members(t.g).filter(
          (s) => (s.k === 'idea' || s.k === 'link') && !loops.get(s.id)?.open && state(s) !== 'done',
        );
      if (!a.length) return api.toast('Everything here is already in the river or done.');
      l = a.length === 1 ? asLoop(a[0]) : api.mk(g.n, { con: g.id }, a.map(asLoop));
    }
    const n = t.s ? nodes.find((q) => q.s.id === t.s) : null,
      x = from?.px ?? n?.x ?? W / 2,
      y = from?.py ?? n?.y ?? base * 0.5,
      // The view turns back to today as it falls, so it lands where that will be.
      y2 = Math.min(H * 0.8, Math.max(y + 50, base + H * 0.24));
    if (on) close();
    fx.fall(x, y, api.mid(y2), y2);
    api.toRiver(l, t.s ? star(t.s).n : group(t.g).n);
  }

  /* ---------- letting go ---------- */
  function remove(s) {
    if (!BOARD.has(s.k)) {
      const n = nodes.find((q) => q.s.id === s.id),
        deep = on ? H * 0.75 : Math.max(base * 0.4, hz * 0.85);
      fx.shoot(n ? n.x : W * (0.15 + Math.random() * 0.4), n && n.y < deep ? n.y : deep * 0.35, W, deep);
    }
    const ids = new Set(all([s]).map((q) => q.id)),
      g = s.p == null ? s.g : null;
    sky().s = sky().s.filter((q) => !ids.has(q.id));
    for (const q of sky().s) q.links = (q.links || []).filter((l) => !ids.has(l));
    clear(g);
  }

  return {
    size,
    draw,
    sync,
    open,
    pinchIn,
    wheelIn,
    letGo,
    close,
    back,
    fly,
    pick,
    add,
    toRiver,
    remove,
    connect,
    byMeaning,
    put,
    again,
    join: (s, gid) => join(s, gid),
    start,
    leave(s) {
      const old = s.g;
      s.p = null;
      deepG(s, null);
      [s.x, s.y] = patch({ ...taken(), g: taken().g.filter((g) => g.id !== 'l' + s.id) }, [s]);
      clear(old);
    },
    touch,
    members,
    kids,
    star,
    group,
    state,
    about,
    loose,
    picture,
    forget: (m) => pics.delete(m),
    async keep(blob, lines2) {
      const id = String(api.nid());
      await putMedia(id, {
        type: blob.type,
        data: await blob.arrayBuffer(),
        ...(lines2 && { lines: lines2 }),
      });
      return id;
    },
    setTool,
    clearOf,
    slideBack,
    drawAt,
    addAbove,
    kindAt,
    found,
    dissolve,
    pickHere: () => at?.g && pick(sel?.g === at.g ? null : { g: at.g }),
    wire(f) {
      onPlace = f.place;
      onEdit = f.edit;
    },
    get view() {
      return { ...cam };
    },
    connectFrom(id) {
      joining = id;
      pick(null);
    },
    get on() {
      return on;
    },
    get full() {
      return on && e === 1;
    },
    get at() {
      return at;
    },
    get sel() {
      return sel;
    },
  };
}
