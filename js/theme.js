// A theme is three colors: background, flame and overdue. Everything else is worked out from them.
export const THEMES = [
  ['Clear river', '#04131a', '#22a7c9', '#ff6b9a'],
  ['Ember night', '#0d0710', '#ff6b14', '#ff3f86'],
  ['Violet ember', '#0d0710', '#ff6b14', '#a64dff'],
  ['Aurora', '#06120f', '#22c98a', '#ff7ab8'],
  ['Deep water', '#06101c', '#2f8fff', '#ff9a3c'],
  ['Neon grid', '#03060f', '#14d8ff', '#ff3fb4'],
  ['Rose dusk', '#170812', '#ff4f8b', '#5fd0ff'],
  ['Moonlight', '#101114', '#b9c2d6', '#ff8a4c'],
  ['Daylight', '#fbf6ec', '#f0641e', '#2f62d9'],
  ['Meadow', '#f1f6ea', '#3f9a3a', '#c2367a'],
  ['Paper', '#ffffff', '#d23b2a', '#1f5fd0'],
];
export const DEFAULT = { bg: '#04131a', flame: '#22a7c9', late: '#ff6b9a' };
// The fire this began with, tuned by hand.
const EMBER = { bg: '#0d0710', flame: '#ff6b14' };
// The first version's default. Anyone who never chose it moves to the new one.
const OLD_LATE = '#599eff';
export const isOldDefault = (t) => t?.late === OLD_LATE && t.bg === EMBER.bg && t.flame === EMBER.flame;

const rgb = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
const hex = (c) =>
  '#' +
  c
    .map((v) =>
      Math.round(Math.max(0, Math.min(1, v)) * 255)
        .toString(16)
        .padStart(2, '0'),
    )
    .join('');
const mix = (a, b, t) => a.map((v, i) => v + (b[i] - v) * t);
const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
export const lum = (c) => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
export const contrast = (a, b) => {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
};
function hsl([r, g, b]) {
  const M = Math.max(r, g, b),
    m = Math.min(r, g, b),
    l = (M + m) / 2,
    d = M - m;
  if (!d) return [0, 0, l];
  const h = M === r ? ((g - b) / d + 6) % 6 : M === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}
function fromHsl(h, s, l) {
  const f = (n) => {
    const k = (n + (((h % 360) + 360) % 360) / 30) % 12;
    return l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1));
  };
  return [f(0), f(8), f(4)];
}
const ramp = (c) => {
  const [h, s] = hsl(c);
  return [
    fromHsl(h - 26, s * 0.85, 0.14),
    fromHsl(h - 15, s * 0.82, 0.42),
    fromHsl(h, s, 0.54),
    fromHsl(h + 17, s * 0.95, 0.72),
  ];
};
// move a color toward black or white until it can be read on the background
function readable(c, on, want = 4.6) {
  const to = lum(on) > 0.18 ? [0, 0, 0] : [1, 1, 1];
  let out = c;
  for (let t = 0; t <= 1 && contrast(out, on) < want; t += 0.05) out = mix(c, to, t);
  return out;
}

export function derive(t) {
  const ok = (v, d) => (/^#[0-9a-f]{6}$/i.test(v) ? v : d);
  let bg = rgb(ok(t?.bg, DEFAULT.bg));
  const fl = rgb(ok(t?.flame, DEFAULT.flame)),
    lt = rgb(ok(t?.late, DEFAULT.late));
  // mid-tones make text hard to read either way, so settle them darker or lighter
  while (lum(bg) > 0.07 && lum(bg) < 0.25) bg = mix(bg, [0, 0, 0], 0.08);
  while (lum(bg) >= 0.25 && lum(bg) < 0.6) bg = mix(bg, [1, 1, 1], 0.08);
  const light = lum(bg) > 0.3;
  const stock = hex(fl) === EMBER.flame,
    stockLate = hex(lt) === OLD_LATE;
  const F = stock
    ? [
        [0.25, 0.03, 0.16],
        [0.78, 0.1, 0.13],
        [1, 0.42, 0.08],
        [1, 0.8, 0.36],
      ]
    : ramp(fl);
  const L = stockLate
    ? [
        [0.13, 0.05, 0.42],
        [0.25, 0.22, 0.95],
        [0.35, 0.62, 1],
        [0.78, 0.92, 1],
      ]
    : ramp(lt);
  // Halfway colors take the shorter way round the color wheel, so a flame turns
  // through clean hues instead of gray.
  const turn = ((hsl(L[2])[0] - hsl(F[2])[0] + 540) % 360) - 180;
  const M = F.map((c, i) => {
    const [h, s1, l1] = hsl(c),
      [, s2, l2] = hsl(L[i]);
    return fromHsl(h + turn / 2, Math.max(s1, s2), (l1 + l2) / 2);
  });
  const ink = light ? mix([0.1, 0.06, 0.08], bg, 0.02) : mix([1, 0.96, 0.9], bg, 0.02);
  const sheet = mix(bg, ink, light ? 0.03 : 0.07);
  const hot = light ? F[2] : F[3];
  return {
    light,
    flame: F,
    mid: M,
    late: L,
    top: mix(bg, light ? [1, 1, 1] : [0, 0, 0], light ? 0.3 : 0.1),
    low: mix(bg, F[1], light ? 0.2 : 0.14),
    ground: mix(bg, light ? F[2] : [0, 0, 0], light ? 0.04 : 0),
    swell: mix(bg, F[1], light ? 0.12 : 0.13),
    glow: light ? F[3] : mix(F[1], F[2], 0.35),
    css: {
      '--bg': hex(bg),
      '--ink': hex(ink),
      '--sheet': hex(sheet),
      '--dim': hex(readable(mix(ink, bg, 0.28), sheet)),
      '--line': hex(mix(bg, ink, light ? 0.45 : 0.32)),
      '--field': hex(mix(bg, ink, light ? 0 : 0.02)),
      '--card': hex(mix(bg, ink, 0.12)),
      '--hot': hex(hot),
      '--onhot': contrast(hot, rgb('#1c0a0e')) > contrast(hot, [1, 1, 1]) ? '#1c0a0e' : '#ffffff',
      '--late': hex(readable(light ? L[1] : L[2], sheet)),
      '--link': hex(readable(hot, sheet)),
      '--b1': hex(F[1]),
      '--b2': hex(F[2]),
    },
  };
}
