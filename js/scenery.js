// Quiet silhouettes along the horizon, drawn once and reused. Colors come from the theme.
export const SCENES = ['Mountains', 'Hills', 'Pines', 'Sea', 'City', 'None'];

const rnd = (a) => () => {
  a = (a * 1664525 + 1013904223) >>> 0;
  return a / 4294967296;
};
const css = (c, a = 1) =>
  `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(' ')} / ${a})`;
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);

// A jagged line, by splitting and nudging the middle over and over.
function jag(seed, rough, n = 8) {
  const r = rnd(seed);
  let a = [0.35 + r() * 0.3, 0.35 + r() * 0.3],
    k = 0.5;
  for (let i = 0; i < n; i++) {
    const b = [];
    for (let j = 0; j < a.length - 1; j++) b.push(a[j], (a[j] + a[j + 1]) / 2 + (r() - 0.5) * k);
    b.push(a.at(-1));
    a = b;
    k *= rough;
  }
  const lo = Math.min(...a),
    hi = Math.max(...a);
  return (x) => {
    const p = Math.max(0, Math.min(1, x)) * (a.length - 1),
      i = Math.min(a.length - 2, Math.floor(p));
    return (a[i] + (a[i + 1] - a[i]) * (p - i) - lo) / (hi - lo || 1);
  };
}
const soft = (seed) => {
  const r = rnd(seed),
    w = [1.3, 2.7, 5.1].map((f) => [f + r() * 0.6, r() * 6.28]);
  return (x) =>
    0.5 +
    (Math.sin(x * w[0][0] * 6.28 + w[0][1]) * 0.28 +
      Math.sin(x * w[1][0] * 6.28 + w[1][1]) * 0.15 +
      Math.sin(x * w[2][0] * 6.28 + w[2][1]) * 0.07);
};

// Draws into c, W wide, with the horizon at y = base.
export function drawScene(c, kind, W, base, TH) {
  if (kind === 'None') return;
  const tall = Math.min(64, base * 0.27),
    far = TH.light ? mix(TH.low, TH.flame[1], 0.16) : mix(TH.low, TH.flame[1], 0.2),
    near = TH.light ? mix(TH.low, TH.flame[1], 0.38) : mix(TH.top, [0, 0, 0], 0.35),
    mid = mix(far, near, 0.55),
    // Lower in the middle, where the river comes over the horizon.
    gap = (x, d = 0.6) => 1 - d * Math.exp(-Math.pow((x - 0.5) / 0.13, 2)),
    ridge = (f, h, col, step = 2) => {
      c.beginPath();
      c.moveTo(0, base + 1);
      for (let x = 0; x <= W; x += step) c.lineTo(x, base - Math.max(0, f(x / W)) * h);
      c.lineTo(W, base + 1);
      c.fillStyle = css(col);
      c.fill();
    };
  if (kind === 'Mountains') {
    const a = jag(41, 0.52),
      b = jag(907, 0.5),
      d = jag(5501, 0.48);
    ridge((x) => (0.35 + 0.65 * a(x)) * gap(x, 0.3), tall, far);
    ridge((x) => (0.15 + 0.7 * b(x)) * gap(x, 0.55), tall * 0.74, mid);
    ridge((x) => (0.08 + 0.55 * d(x)) * gap(x, 0.85), tall * 0.5, near);
  } else if (kind === 'Hills' || kind === 'Pines') {
    const a = soft(3),
      b = soft(71),
      d = soft(511);
    ridge((x) => a(x) * gap(x, 0.3), tall * 0.8, far);
    ridge((x) => b(x) * gap(x, 0.5), tall * 0.55, mid);
    const top = (x) => d(x) * 0.34 * gap(x, 0.9) * tall;
    ridge((x) => top(x) / tall, tall, near);
    if (kind === 'Pines') {
      const r = rnd(97);
      c.fillStyle = css(near);
      for (let x = -4; x < W + 8; x += 4 + r() * 9) {
        const u = x / W,
          h = (12 + r() * 24) * (tall / 60) * (1 - 0.9 * Math.exp(-Math.pow((u - 0.5) / 0.11, 2))),
          y = base - top(Math.max(0, Math.min(1, u))) + 2;
        if (h < 6) continue;
        c.beginPath();
        for (let k = 0; k < 3; k++) {
          const t = y - h * (0.26 * k),
            w = h * (0.24 - 0.05 * k);
          c.moveTo(x - w, t);
          c.lineTo(x, t - h * 0.48);
          c.lineTo(x + w, t);
        }
        c.fill();
      }
    }
  } else if (kind === 'Sea') {
    const a = soft(19);
    ridge((x) => Math.max(0, a(x) - 0.52) * 1.2 * gap(x, 0.9), tall * 0.5, far);
    c.fillStyle = css(near);
    c.fillRect(0, base - 2, W, 3);
    const x = W * 0.8,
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
    c.fill();
  } else if (kind === 'City') {
    for (const [seed, k, col, lit] of [
      [11, 1, far, 0],
      [29, 0.66, near, 1],
    ]) {
      const r = rnd(seed);
      for (let x = -6; x < W;) {
        const w = 9 + r() * 17,
          u = (x + w / 2) / W,
          h = (0.25 + 0.75 * r() * r()) * tall * k * gap(u, 0.9);
        c.fillStyle = css(col);
        c.fillRect(x, base - h, w + 0.6, h + 1);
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
