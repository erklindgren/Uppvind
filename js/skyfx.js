// Meteors on the way to the river, and shooting stars for ideas let go.
const lerp = (a, b, t) => a + (b - a) * t;
const rgb = (c) => `rgb(${c.map((v) => Math.round(v * 255)).join(' ')})`;
const GOLD = [1, 0.86, 0.5];

export function makeFx(c, sprite, api) {
  const list = [];
  let tail = [];
  const heat = (TH, ink, h) =>
    h < 0.5
      ? ink.map((v, i) => lerp(v, GOLD[i], h * 2))
      : GOLD.map((v, i) => lerp(v, TH.flame[2][i], h * 2 - 1));
  function streak(pts, col, w, a) {
    c.lineCap = 'round';
    c.strokeStyle = rgb(col);
    for (let i = 1; i < pts.length; i++) {
      const f = i / (pts.length - 1);
      c.globalAlpha = a * f * f;
      c.lineWidth = Math.max(0.5, w * f);
      c.beginPath();
      c.moveTo(...pts[i - 1]);
      c.lineTo(...pts[i]);
      c.stroke();
    }
    const [x, y] = pts.at(-1),
      r = w * 2.6;
    c.globalAlpha = a;
    c.drawImage(sprite(col.map((v) => Math.round(v * 12) / 12)), x - r, y - r, r * 2, r * 2);
  }
  return {
    get busy() {
      return list.length > 0;
    },
    // held: { x, y, h } while something is carried, where h runs 0 to 1 as it nears the river.
    draw(d, TH, ink, held) {
      if (api.still()) {
        list.length = 0;
        tail = [];
        return;
      }
      c.globalCompositeOperation = TH.light ? 'source-over' : 'lighter';
      if (held) {
        tail.push([held.x, held.y]);
        if (tail.length > 20) tail.shift();
        if (held.h > 0.02) {
          const col = heat(TH, ink, held.h);
          streak(tail, col, 6 + 15 * held.h, 0.4 + 0.6 * held.h);
          streak(tail.slice(-9), TH.light ? col : [1, 0.97, 0.88], 2 + 6 * held.h, held.h);
          if (Math.random() < held.h * 0.9)
            list.push({
              t: 'bit',
              x: held.x,
              y: held.y,
              vx: (Math.random() - 0.5) * 90,
              vy: -30 - Math.random() * 90,
              l: 1,
              col,
            });
        }
      } else tail = [];
      for (let i = list.length - 1; i >= 0; i--) {
        const f = list[i];
        if (f.t === 'bit') {
          f.l -= d * 1.9;
          f.x += f.vx * d;
          f.y += f.vy * d;
          f.vy += 190 * d;
          if (f.l > 0) {
            c.globalAlpha = f.l;
            c.fillStyle = rgb(f.col);
            c.fillRect(f.x, f.y, 2.2 * f.l + 0.6, 2.2 * f.l + 0.6);
          }
        } else {
          f.p += d / f.dur;
          const falling = f.t === 'fall',
            q = Math.min(1, f.p),
            go = (u) => {
              const v = falling ? u * u : u;
              return [lerp(f.x, f.x2, v), lerp(f.y, f.y2, v) + (f.bend || 0) * Math.sin(v * Math.PI)];
            },
            pts = Array.from({ length: 15 }, (_, j) =>
              go(Math.max(0, q - (1 - j / 14) * (falling ? 0.5 : 0.34))),
            );
          if (falling) {
            streak(pts, TH.flame[2], 20, 1);
            streak(pts.slice(-8), TH.light ? TH.flame[3] : [1, 0.97, 0.88], 8, 1);
          } else streak(pts, ink, 4.5, Math.sin(Math.PI * Math.min(1, q * 1.05)) * 0.95);
          if (q >= 1) {
            f.l = 0;
            if (falling) {
              api.impact();
              for (let j = 0; j < 34; j++) {
                const a = Math.random() * 6.283,
                  v = 60 + Math.random() * 210;
                list.push({
                  t: 'bit',
                  x: f.x2,
                  y: f.y2,
                  vx: Math.cos(a) * v,
                  vy: Math.sin(a) * v * 0.7 - 110,
                  l: 1,
                  col: TH.flame[j % 3 ? 2 : 3],
                });
              }
            }
          }
        }
        if (f.l <= 0) list.splice(i, 1);
      }
      c.globalCompositeOperation = 'source-over';
      c.globalAlpha = 1;
    },
    shoot(x, y, W, deep) {
      if (api.still()) return;
      const side = x > W * 0.6 ? -1 : 1;
      list.push({
        t: 'shoot',
        x,
        y,
        x2: x + side * W * 0.75,
        y2: y + deep * 0.34,
        bend: -deep * 0.05,
        p: 0,
        dur: 1.05,
        l: 1,
      });
    },
    fall(x, y, x2, y2) {
      if (api.still()) return api.impact();
      list.push({ t: 'fall', x, y, x2, y2, p: 0, dur: 0.42, l: 1 });
    },
  };
}
