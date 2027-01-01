// Quiet silhouettes along the horizon, drawn once and reused. Colors come from the theme.
export const SCENES = ['Mountains', 'Hills', 'Pines', 'Sea', 'City', 'None'];

const rnd = (a) => () => {
  a = (a * 1664525 + 1013904223) >>> 0;
  return a / 4294967296;
};
const css = (c, a = 1) =>
  `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')} / ${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A jagged line, by splitting and nudging the middle over and over. One stretch is
// one screen wide, and the last stretch meets the first, so it runs all the way round.
function jag(seed, rough, n, turns) {
  const r = rnd(seed),
    ends = Array.from({ length: turns }, () => 0.3 + r() * 0.4),
    parts = ends.map((e, t) => {
      let a = [e, ends[(t + 1) % turns]],
        k = 0.5;
      for (let i = 0; i < n; i++) {
        const b = [];
        for (let j = 0; j < a.length - 1; j++) b.push(a[j], (a[j] + a[j + 1]) / 2 + (r() - 0.5) * k);
        b.push(a.at(-1));
        a = b;
        k *= rough;
      }
      return a;
    }),
    all = parts.flat(),
    lo = Math.min(...all),
    hi = Math.max(...all);
  return (x) => {
    const w = ((x % turns) + turns) % turns,
      a = parts[Math.min(turns - 1, Math.floor(w))],
      p = (w - Math.floor(w)) * (a.length - 1),
      i = Math.min(a.length - 2, Math.floor(p));
    return (a[i] + (a[i + 1] - a[i]) * (p - i) - lo) / (hi - lo || 1);
  };
}
const soft = (seed, turns) => {
  const r = rnd(seed),
    w = [1.3, 2.7, 5.1].map((f) => [Math.round((f + r() * 0.6) * turns) / turns, r() * 6.28]);
  return (x) =>
    0.5 +
    (Math.sin(x * w[0][0] * 6.28318 + w[0][1]) * 0.28 +
      Math.sin(x * w[1][0] * 6.28318 + w[1][1]) * 0.15 +
      Math.sin(x * w[2][0] * 6.28318 + w[2][1]) * 0.07);
};

export const tallest = (base) => Math.min(64, base * 0.27);
// Draws the whole horizon, all the way round, into c. round is its full width and
// W one screen of it. Straight ahead is the middle. The ground is at y = base.
export function drawScene(c, kind, round, W, base, tall, TH, wire) {
  if (kind === 'None') return;
  // Wide windows show more horizon, not a stretched one.
  const turns = Math.max(1, Math.round(round / Math.min(W, 520))),
    far = TH.light ? mix(TH.low, TH.flame[1], 0.16) : mix(TH.low, TH.flame[1], 0.2),
    near = TH.light ? mix(TH.low, TH.flame[1], 0.38) : mix(TH.top, [0, 0, 0], 0.35),
    mid = mix(far, near, 0.55),
    // Screens from straight ahead, from about -turns/2 to turns/2, plus a half.
    at = (px) => (px / round - 0.5) * turns + 0.5,
    // Lower where the river comes over the horizon, ahead and behind.
    dip = (x, w) => {
      const a = x - 0.5,
        b = Math.abs(a) - turns / 2;
      return Math.exp(-Math.pow(a / w, 2)) + Math.exp(-Math.pow(b / w, 2));
    },
    gap = (x, d = 0.6) => 1 - d * Math.min(1, dip(x, 0.13)),
    fill = (i) => {
      c.fill();
      if (!wire) return;
      c.strokeStyle = css(mix(TH.flame[1], TH.flame[2], 0.3 + i * 0.35), 0.45 + 0.25 * i);
      c.lineWidth = 1.1;
      c.stroke();
    },
    ridge = (f, h, col, i = 2) => {
      const step = wire && kind === 'Mountains' ? Math.min(W, 520) / 24 : 2,
        y = (x) => base - Math.max(0, f(at(x))) * h;
      c.beginPath();
      c.moveTo(-3, base + 1);
      for (let x = 0; x <= round + step; x += step) c.lineTo(x, y(x));
      c.lineTo(round + 3, base + 1);
      c.fillStyle = css(wire ? TH.low : col);
      fill(i);
      if (!wire || kind !== 'Mountains') return;
      // Facets down from each corner, like an early computer drawing.
      c.globalAlpha = 0.5;
      c.beginPath();
      for (let x = 0; x <= round; x += step) {
        c.moveTo(x, y(x));
        c.lineTo(x + step * (Math.round(x / step) % 2 ? 0.5 : -0.5), base);
      }
      c.stroke();
      c.globalAlpha = 1;
    };
  // Two and a half ranges to a screen, each with its own summit.
  const peaks = (seed, rough, n, t) => {
    const k = Math.round(t * 2.5),
      f = jag(seed, rough, n - 1, k);
    return (x) => f((x * k) / t);
  };
  if (kind === 'Mountains') {
    const a = peaks(41, 0.52, 8, turns),
      b = peaks(907, 0.5, 8, turns),
      d = peaks(5501, 0.48, 8, turns);
    ridge((x) => (0.35 + 0.65 * a(x)) * gap(x, 0.3), tall, far, 0);
    ridge((x) => (0.15 + 0.7 * b(x)) * gap(x, 0.55), tall * 0.74, mid, 1);
    ridge((x) => (0.08 + 0.55 * d(x)) * gap(x, 0.85), tall * 0.5, near);
  } else if (kind === 'Hills' || kind === 'Pines') {
    const a = soft(3, turns),
      b = soft(71, turns),
      d = soft(511, turns);
    ridge((x) => a(x) * gap(x, 0.3), tall * 0.8, far, 0);
    ridge((x) => b(x) * gap(x, 0.5), tall * 0.55, mid, 1);
    const top = (x) => d(x) * 0.34 * gap(x, 0.9) * tall;
    ridge((x) => top(x) / tall, tall, near);
    if (kind === 'Pines') {
      const r = rnd(97);
      c.fillStyle = css(wire ? TH.low : near);
      for (let x = -4; x < round + 8; x += 4 + r() * 9) {
        const u = at(x),
          h = (12 + r() * 24) * (tall / 60) * (1 - 0.9 * Math.min(1, dip(u, 0.11))),
          y = base - top(u) + 2;
        if (h < 6) continue;
        c.beginPath();
        for (let k = 0; k < 3; k++) {
          const t = y - h * (0.26 * k),
            w = h * (0.24 - 0.05 * k);
          c.moveTo(x - w, t);
          c.lineTo(x, t - h * 0.48);
          c.lineTo(x + w, t);
        }
        fill(1);
      }
    }
  } else if (kind === 'Sea') {
    const a = soft(19, turns);
    ridge((x) => Math.max(0, a(x) - 0.52) * 1.2 * gap(x, 0.9), tall * 0.5, far);
    c.fillStyle = css(near);
    c.fillRect(0, base - 2, round, 3);
    const x = round / 2 + W * 0.3,
      h = tall * 0.5;
    c.beginPath();
    c.moveTo(x - h * 0.5, base - h * 0.16);
    c.lineTo(x + h * 0.5, base - h * 0.16);
    c.lineTo(x + h * 0.3, base);
    c.lineTo(x - h * 0.32, base);
    c.moveTo(x, base - h * 0.22);
    c.lineTo(x, base - h);
    c.lineTo(x + h * 0.42, base - h * 0.22);
    c.moveTo(x - h * 0.06, base - h * 0.22);
    c.lineTo(x - h * 0.06, base - h * 0.82);
    c.lineTo(x - h * 0.36, base - h * 0.22);
    fill(2);
  } else if (kind === 'City') {
    for (const [seed, k, col, lit] of [
      [11, 1, far, 0],
      [29, 0.66, near, 1],
    ]) {
      const r = rnd(seed);
      for (let x = -6; x < round;) {
        const w = 9 + r() * 17,
          u = at(x + w / 2),
          h = (0.25 + 0.75 * r() * r()) * tall * k * gap(u, 0.9);
        c.fillStyle = css(wire ? TH.low : col);
        c.beginPath();
        c.rect(x, base - h, w + (wire ? 0 : 0.6), h + 1);
        fill(lit * 2);
        if (r() > 0.8) c.fillRect(x + w / 2 - 0.6, base - h - 7 * k, 1.2, 8);
        if (lit)
          for (let y = base - h + 4; y < base - 4; y += 6)
            for (let z = x + 3; z < x + w - 3; z += 5)
              if (r() > 0.8) {
                c.fillStyle = css(TH.flame[3], 0.7);
                c.fillRect(z, y, 1.8, 2.4);
              }
        x += w + (r() > 0.75 ? r() * 8 : 0);
      }
    }
  }
}
