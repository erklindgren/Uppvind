// Small things that happen in the sky by themselves: a shooting star, a satellite
// passing over, now and then an aurora, and lights on far-off masts. Nothing here
// can be touched, and nothing flashes fast.
import { tallest } from './scenery.js';

// Seconds until the first of each, then the shortest wait and how much chance adds.
const PLAN = { meteor: [11, 22, 38], satellite: [30, 70, 80], aurora: [75, 170, 200] };
// Far masts, by direction from straight ahead and how tall against the hills.
const MASTS = [
  [-0.112, 0.98, 0],
  [-0.139, 0.78, 1.3],
  [-0.94, 1.05, 0.6],
  [1.9, 1.15, 0.2],
  [1.935, 0.9, 1.5],
  [-2.3, 1, 0.9],
];
const RED = [1, 0.25, 0.2];

export function makeNight(c, sprite, api) {
  const due = Object.fromEntries(Object.entries(PLAN).map(([k, p]) => [k, p[0]])),
    live = [];
  let T = 0,
    curtain = null,
    tint = '';
  const between = (a, b) => a + Math.random() * (b - a);
  const css = (v, a) => `rgb(${v.map((x) => Math.round(x * 255)).join(' ')} / ${a})`;

  // Somewhere you're looking, below the top of the screen.
  function start(kind) {
    const eye = api.eye,
      f = eye.uniforms.f,
      top = Math.max(0.2, Math.min(1, eye.horizon / f - 0.06)),
      side = Math.random() < 0.5 ? 1 : -1;
    if (kind === 'meteor')
      live.push({
        kind,
        t: 0,
        long: between(0.7, 1.15),
        az: eye.turn + between(-0.22, 0.22),
        al: between(top * 0.6, top),
        da: side * between(0.16, 0.34),
        dl: -between(0.05, 0.13),
      });
    else if (kind === 'satellite')
      live.push({
        kind,
        t: 0,
        long: between(22, 32),
        az: eye.turn - side * 0.75,
        al: between(top * 0.5, top * 0.8),
        da: side * 1.5,
        dl: between(-0.04, 0.12),
      });
    else
      live.push({
        kind,
        t: 0,
        long: between(38, 60),
        az: eye.turn + between(-0.5, 0.5),
        seed: between(0, 9),
      });
  }

  function aurora(e, a, TH) {
    const wire = api.S().look === 'wire',
      low = wire ? TH.flame[2] : [0.35, 1, 0.66],
      high = wire ? TH.late[2] : [0.55, 0.32, 0.95],
      key = low.join() + high.join();
    if (key !== tint) {
      tint = key;
      curtain = document.createElement('canvas');
      curtain.width = 1;
      curtain.height = 64;
      const x = curtain.getContext('2d'),
        g = x.createLinearGradient(0, 64, 0, 0);
      g.addColorStop(0, css(low, 0));
      g.addColorStop(0.1, css(low, 0.9));
      g.addColorStop(0.35, css(low, 0.42));
      g.addColorStop(0.7, css(high, 0.2));
      g.addColorStop(1, css(high, 0));
      x.fillStyle = g;
      x.fillRect(0, 0, 1, 64);
    }
    const eye = api.eye,
      f = eye.uniforms.f,
      swell = Math.sin((Math.PI * e.t) / e.long) ** 0.8,
      step = 4 / f,
      snap = (x) => Math.round(x * 2) / 2;
    let last = null;
    for (let u = -0.85; u < 0.85; u += step) {
      const s = u * 7 + e.seed,
        fold = Math.sin(s * 0.9 + e.t * 0.21) * 0.5 + Math.sin(s * 2.3 - e.t * 0.34) * 0.3,
        ray = 0.5 + 0.5 * Math.sin(s * 6.1 + fold * 4 + e.t * 0.9),
        p = eye.dir(e.az + u + fold * 0.03, 0.115 + 0.035 * fold);
      const from = last;
      last = p && snap(p[0]);
      if (!p || from == null || last <= from || last < 0 || from > innerWidth) continue;
      const h = f * (0.13 + 0.07 * ray + 0.04 * fold);
      c.globalAlpha = a * swell * 0.34 * (0.35 + 0.65 * ray) * Math.cos((u / 0.85) * 1.57);
      c.drawImage(curtain, from, p[1] - h, last - from, h);
    }
  }

  return {
    draw(d, alpha, base, TH) {
      const still = api.still(),
        eye = api.eye,
        f = eye.uniforms.f;
      T += d;
      if (still || TH.light) live.length = 0;
      else
        for (const k in due)
          if ((due[k] -= d) <= 0) {
            due[k] = PLAN[k][1] + Math.random() * PLAN[k][2];
            start(k);
          }
      c.globalCompositeOperation = TH.light ? 'source-over' : 'lighter';
      for (let i = live.length - 1; i >= 0; i--) {
        const e = live[i];
        if ((e.t += d) > e.long) {
          live.splice(i, 1);
          continue;
        }
        const q = e.t / e.long;
        if (e.kind === 'aurora') aurora(e, alpha, TH);
        else if (e.kind === 'satellite') {
          const p = eye.dir(e.az + e.da * q, e.al + e.dl * Math.sin(q * 3.14));
          if (!p) continue;
          // Steady, with a slow glint as its panels catch the sun.
          c.globalAlpha = alpha * Math.min(1, q * 8, (1 - q) * 8) * (0.5 + 0.5 * Math.sin(e.t * 0.8) ** 6);
          c.drawImage(sprite([1, 1, 1]), p[0] - 4, p[1] - 4, 8, 8);
          c.fillStyle = '#fff';
          c.fillRect(p[0] - 0.7, p[1] - 0.7, 1.4, 1.4);
        } else {
          c.lineCap = 'round';
          c.strokeStyle = '#fff';
          let last = null;
          for (let j = 0; j <= 12; j++) {
            const r = Math.max(0, q - 0.3 * (1 - j / 12)),
              p = eye.dir(e.az + e.da * r, e.al + e.dl * r * r);
            if (p && last) {
              c.globalAlpha = alpha * (j / 12) ** 2 * Math.sin(Math.PI * Math.min(1, q * 1.02)) * 0.9;
              c.lineWidth = 0.4 + 1.5 * (j / 12);
              c.beginPath();
              c.moveTo(...last);
              c.lineTo(...p);
              c.stroke();
            }
            last = p;
          }
        }
      }
      c.globalCompositeOperation = 'source-over';
      if (/Sea|None/.test(api.S().scene)) return;
      for (const [az, h, late] of MASTS) {
        const p = eye.dir(az, 0);
        if (!p || p[0] < -20 || p[0] > innerWidth + 20) continue;
        const y = eye.horizon - tallest(base) * h,
          on = still ? 0.7 : Math.max(0, Math.sin(T * 2.1 + late * 2.4)) ** 3;
        c.globalAlpha = alpha * 0.75;
        c.strokeStyle = css(TH.light ? TH.flame[1] : TH.top.map((v) => v * 0.6), 1);
        c.lineWidth = 1.1;
        c.beginPath();
        c.moveTo(p[0], eye.horizon);
        c.lineTo(p[0], y);
        c.stroke();
        c.globalAlpha = alpha * (0.15 + 0.85 * on);
        c.drawImage(sprite(RED), p[0] - 7, y - 7, 14, 14);
        c.fillStyle = css(RED, 1);
        c.fillRect(p[0] - 0.9, y - 0.9, 1.8, 1.8);
      }
      c.globalAlpha = 1;
    },
  };
}
