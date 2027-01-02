// The sheets around the idea sky: catching an idea, its details, and the sketch pad.
import { getMedia, putMedia } from './store.js';
import { host, readIdea } from './stars.js';

const $ = (id) => document.getElementById(id);

// Shrinks a photo and, by redrawing it, drops the location and camera data inside.
async function shrink(file, most = 1400) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const k = Math.min(1, most / Math.max(img.naturalWidth, img.naturalHeight)),
      c = document.createElement('canvas');
    c.width = Math.max(1, Math.round(img.naturalWidth * k));
    c.height = Math.max(1, Math.round(img.naturalHeight * k));
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
    return await new Promise((ok, no) =>
      c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.82),
    );
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Turns a photo of a page into clean dark-on-white, evening out shadows.
async function scan(file) {
  const b = await shrink(file, 1700),
    img = await createImageBitmap(b),
    c = document.createElement('canvas'),
    w = (c.width = img.width),
    h = (c.height = img.height),
    x = c.getContext('2d', { willReadFrequently: true }),
    s = document.createElement('canvas'),
    sw = (s.width = Math.max(2, Math.round(w / 48))),
    sh = (s.height = Math.max(2, Math.round(h / 48))),
    sx = s.getContext('2d', { willReadFrequently: true });
  x.drawImage(img, 0, 0);
  sx.imageSmoothingQuality = 'high';
  sx.drawImage(img, 0, 0, sw, sh);
  const small = sx.getImageData(0, 0, sw, sh).data,
    lum = new Float32Array(sw * sh),
    paper = new Float32Array(sw * sh);
  for (let i = 0; i < lum.length; i++)
    lum[i] = small[i * 4] * 0.3 + small[i * 4 + 1] * 0.59 + small[i * 4 + 2] * 0.11;
  // The brightest nearby patch is taken as the paper.
  for (let yy = 0; yy < sh; yy++)
    for (let xx = 0; xx < sw; xx++) {
      let m = 40;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const a = xx + i,
            d = yy + j;
          if (a >= 0 && d >= 0 && a < sw && d < sh) m = Math.max(m, lum[d * sw + a]);
        }
      paper[yy * sw + xx] = m;
    }
  const px = x.getImageData(0, 0, w, h),
    d = px.data;
  for (let yy = 0; yy < h; yy++) {
    const fy = Math.min(sh - 1.001, Math.max(0, (yy / h) * sh - 0.5)),
      y0 = Math.floor(fy),
      ty = fy - y0;
    for (let xx = 0; xx < w; xx++) {
      const fx = Math.min(sw - 1.001, Math.max(0, (xx / w) * sw - 0.5)),
        x0 = Math.floor(fx),
        tx = fx - x0,
        p0 = y0 * sw + x0,
        bg =
          (paper[p0] * (1 - tx) + paper[p0 + 1] * tx) * (1 - ty) +
          (paper[p0 + sw] * (1 - tx) + paper[p0 + sw + 1] * tx) * ty,
        i = (yy * w + xx) * 4,
        v = (d[i] * 0.3 + d[i + 1] * 0.59 + d[i + 2] * 0.11) / bg,
        o = Math.max(0, Math.min(255, ((v - 0.42) / 0.44) * 255));
      d[i] = d[i + 1] = d[i + 2] = o;
    }
  }
  x.putImageData(px, 0, 0);
  return new Promise((ok, no) => c.toBlob((z) => (z ? ok(z) : no(new Error('no scan'))), 'image/jpeg', 0.85));
}

// A still from a video, to show on the board.
function poster(file) {
  return new Promise((ok, no) => {
    const v = document.createElement('video'),
      url = URL.createObjectURL(file),
      end =
        (f) =>
        (...a) => {
          clearTimeout(t);
          URL.revokeObjectURL(url);
          f(...a);
        },
      t = setTimeout(
        end(() => no(new Error('slow video'))),
        12000,
      );
    v.muted = v.playsInline = true;
    v.preload = 'auto';
    v.onerror = end(() => no(new Error('not a video')));
    v.onloadeddata = () => (v.currentTime = Math.min(0.5, (v.duration || 1) / 3));
    v.onseeked = end(() => {
      const k = Math.min(1, 900 / Math.max(v.videoWidth, v.videoHeight)),
        c = document.createElement('canvas');
      c.width = Math.round(v.videoWidth * k);
      c.height = Math.round(v.videoHeight * k);
      const x = c.getContext('2d');
      x.drawImage(v, 0, 0, c.width, c.height);
      const r = Math.min(c.width, c.height) * 0.16;
      x.fillStyle = 'rgb(0 0 0 / .55)';
      x.beginPath();
      x.arc(c.width / 2, c.height / 2, r, 0, 7);
      x.fill();
      x.fillStyle = '#fff';
      x.beginPath();
      x.moveTo(c.width / 2 - r * 0.32, c.height / 2 - r * 0.5);
      x.lineTo(c.width / 2 + r * 0.56, c.height / 2);
      x.lineTo(c.width / 2 - r * 0.32, c.height / 2 + r * 0.5);
      x.fill();
      c.toBlob((b) => (b ? ok(b) : no(new Error('no picture'))), 'image/jpeg', 0.8);
    });
    v.src = url;
  });
}

export function wireIdeas(api, sky) {
  /* ---------- catching an idea ---------- */
  let hint = null,
    pending = null; // a photo or sketch waiting for its words
  function spots(sel, auto = 'Wherever it fits') {
    const S = api.S().sky,
      o = (v, t) => {
        const x = document.createElement('option');
        x.value = v;
        x.textContent = t;
        return x;
      };
    sel.replaceChildren(o('', auto), ...S.g.map((g) => o(g.id, g.n)), o('new', 'A new constellation...'));
  }
  function capture(h = null) {
    hint = h;
    pending = null;
    $('itx').value = '';
    $('itx').placeholder = 'A thought, a link, or a list with one idea per line. Add #tags if you like';
    spots($('igr'));
    $('igr').value = h?.g || '';
    $('igl').hidden = !!h?.p;
    $('ign').hidden = true;
    $('ignt').value = '';
    $('iwh').textContent = h?.p
      ? 'Goes inside ' + sky.star(h.p).n.toLowerCase()
      : "No dates, no pressure. It won't draw on your river.";
    shot();
    $('dIdea').showModal();
    $('itx').focus();
  }
  function shot() {
    const u = pending?.url;
    $('ipic').hidden = !u;
    if (u) $('ipic').src = u;
    $('iph').textContent = pending?.k === 'photo' ? 'Change photo' : 'Photo';
    $('isk').textContent = pending?.k === 'sketch' ? 'Edit sketch' : 'Sketch';
  }
  const ask = () => capture(sky.on && sky.at ? (sky.at.s ? { p: sky.at.s } : { g: sky.at.g }) : null);
  $('igr').onchange = () => {
    $('ign').hidden = $('igr').value !== 'new';
    if (!$('ign').hidden) $('ignt').focus();
  };
  $('iph').onclick = () => $('iphf').click();
  $('iphf').onchange = async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    try {
      const b = await shrink(f);
      pending = { k: 'photo', blob: b, url: URL.createObjectURL(b) };
      shot();
    } catch {
      api.toast("I couldn't open that picture.");
      $('iwh').textContent = "I couldn't open that picture. Try a JPEG or PNG.";
    }
  };
  $('isk').onclick = () =>
    sketch(pending?.k === 'sketch' ? pending.lines : [], (blob, lines) => {
      pending = { k: 'sketch', blob, lines, url: URL.createObjectURL(blob) };
      shot();
    });
  $('fIdea').onsubmit = async (ev) => {
    ev.preventDefault();
    const list = $('itx').value.split('\n').map(readIdea).filter(Boolean);
    if (!list.length && !pending) return $('itx').focus();
    if (!list.length) list.push({ n: pending.k === 'photo' ? 'Photo' : 'Sketch', tags: [], u: null });
    if (pending) {
      try {
        list[0].m = await sky.keep(pending.blob, pending.lines);
        list[0].k = pending.k;
      } catch (e) {
        console.error(e);
        $('iwh').textContent = "This browser wouldn't keep the picture. It may be out of space.";
        return;
      }
    }
    const v = $('igr').value,
      name = v === 'new' ? $('ignt').value.trim() : '';
    $('dIdea').close();
    sky.add(list, hint?.p ? { p: hint.p } : name ? { name } : v && v !== 'new' ? { g: +v } : null);
  };

  /* ---------- sketch pad ---------- */
  const pad = $('pad'),
    pc = pad.getContext('2d');
  let strokes = [],
    gone = null,
    pen = 0,
    keep = null,
    cur = null;
  const inks = () => {
    const c = api.TH().css;
    return [c['--ink'], c['--hot'], c['--late']];
  };
  function paint() {
    pc.fillStyle = api.TH().css['--card'];
    pc.fillRect(0, 0, pad.width, pad.height);
    pc.lineCap = pc.lineJoin = 'round';
    for (const s of strokes) {
      pc.strokeStyle = inks()[s[0]];
      pc.lineWidth = s[1];
      pc.beginPath();
      pc.moveTo(s[2], s[3]);
      if (s.length === 4) pc.lineTo(s[2] + 0.1, s[3]);
      for (let i = 4; i < s.length; i += 2) {
        const mx = (s[i - 2] + s[i]) / 2,
          my = (s[i - 1] + s[i + 1]) / 2;
        pc.quadraticCurveTo(s[i - 2], s[i - 1], mx, my);
      }
      if (s.length > 4) pc.lineTo(s.at(-2), s.at(-1));
      pc.stroke();
    }
    $('pun').disabled = !strokes.length && !gone;
  }
  function pens() {
    $('pens').replaceChildren(
      ...['Ink', 'Flame', 'Accent'].map((n, i) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.setAttribute('aria-label', n);
        b.setAttribute('aria-pressed', pen === i);
        b.style.setProperty('--c', inks()[i]);
        b.onclick = () => {
          pen = i;
          pens();
        };
        return b;
      }),
    );
  }
  function sketch(from, done) {
    strokes = (from || []).map((s) => [...s]);
    gone = null;
    keep = done;
    pens();
    paint();
    $('dSk').showModal();
  }
  let penned = 0;
  const wide = (ev) => (ev.pointerType === 'pen' ? Math.round((2.5 + ev.pressure * 13) * 10) / 10 : 7);
  const xy = (ev) => {
    const r = pad.getBoundingClientRect();
    return [
      Math.round(((ev.clientX - r.left) / r.width) * pad.width),
      Math.round(((ev.clientY - r.top) / r.height) * pad.height),
    ];
  };
  pad.addEventListener('pointerdown', (ev) => {
    if (ev.button || cur) return;
    // Once a pen is in play, a resting hand shouldn't draw.
    if (ev.pointerType === 'pen') penned = Date.now();
    else if (ev.pointerType === 'touch' && Date.now() - penned < 4000) return;
    ev.preventDefault();
    pad.setPointerCapture(ev.pointerId);
    cur = [pen, wide(ev), ...xy(ev)];
    cur.id = ev.pointerId;
    gone = null;
    strokes.push(cur);
    paint();
  });
  pad.addEventListener('pointermove', (ev) => {
    if (!cur || cur.id !== ev.pointerId) return;
    for (const q of ev.getCoalescedEvents?.() || [ev]) {
      const [x, y] = xy(q);
      if (Math.hypot(x - cur.at(-2), y - cur.at(-1)) <= 3) continue;
      cur.push(x, y);
      // A pen's line follows its pressure, in short pieces.
      if (ev.pointerType === 'pen') {
        penned = Date.now();
        const w = wide(q);
        if (Math.abs(w - cur[1]) > 1.2 && cur.length > 5) {
          const id = cur.id;
          cur = [pen, w, x, y];
          cur.id = id;
          cur.more = true;
          strokes.push(cur);
        }
      }
    }
    paint();
  });
  for (const n of ['pointerup', 'pointercancel']) pad.addEventListener(n, () => (cur = null));
  $('pun').onclick = () => {
    if (gone) [strokes, gone] = [gone, null];
    else while (strokes.length && strokes.pop().more);
    paint();
  };
  $('pcl').onclick = () => {
    if (strokes.length) gone = strokes;
    strokes = [];
    paint();
  };
  $('pok').onclick = () => {
    if (!strokes.length) return $('dSk').close();
    const lines = strokes.map((s) => [...s]);
    pad.toBlob((b) => {
      $('dSk').close();
      if (b) keep(b, lines);
    }, 'image/png');
  };

  /* ---------- one star's details ---------- */
  let cur2 = null;
  const now = () => sky.star(cur2);
  function details(id) {
    cur2 = id;
    fill();
    $('dStar').showModal();
  }
  let film = '';
  async function play(s) {
    const v = $('svid');
    v.hidden = !s.v;
    if (film) URL.revokeObjectURL(film);
    film = '';
    v.removeAttribute('src');
    if (!s.v) return;
    const m = await getMedia(s.v);
    if (cur2 !== s.id) return;
    if (!m) {
      v.hidden = true;
      $('sst').textContent =
        "This video isn't on this device. It was left out of the backup that brought the rest here.";
      $('spic').hidden = false;
      return;
    }
    film = URL.createObjectURL(new Blob([m.data], { type: m.type }));
    v.src = film;
  }
  function fill() {
    const s = now();
    if (!s) return;
    $('snm').value = s.n;
    $('snt').value = s.note || '';
    $('stg').value = (s.tags || []).map((t) => '#' + t).join(' ');
    const pic = s.m ? sky.picture(s) : null;
    $('spic').hidden = !s.m || !!s.v;
    play(s);
    if (pic) $('spic').src = pic;
    else if (s.m) setTimeout(() => cur2 === s.id && sky.picture(s) && ($('spic').src = sky.picture(s)), 400);
    $('sed').hidden = s.k !== 'sketch';
    $('slk').hidden = !s.u;
    if (s.u) {
      $('slk').href = /^https?:/i.test(s.u) ? s.u : '#';
      $('slk').textContent = 'Open ' + host(s.u);
    }
    $('sgl').hidden = s.p != null;
    spots($('sgr'), 'On its own');
    $('sgr').value = s.g || '';
    $('sgn').hidden = true;
    const st = sky.state(s);
    $('sst').textContent = {
      idea: '',
      burn: 'This star is burning: it has a loop in the river.',
      done: 'Done. Its loop is closed.',
    }[st];
    $('sriv').textContent =
      st === 'burn' ? 'Show its loop' : st === 'done' ? 'To the river again' : 'To the river';
    const ul = document.createElement('ul');
    for (const q of sky.kids(s.id)) {
      const slab = ['note', 'text', 'table', 'shape'].includes(q.k);
      const li = document.createElement('li'),
        b = document.createElement('button');
      li.className = 'it';
      b.className = 'nm';
      b.textContent = q.n || 'Empty';
      const m = [
        {
          photo: 'Photo',
          sketch: 'Sketch',
          video: 'Video',
          link: 'Link',
          note: 'Sticky note',
          text: 'Text',
          table: 'Table',
          shape: 'Shape',
        }[q.k] || '',
        { idea: '', burn: 'in the river', done: 'done' }[sky.state(q)],
        sky.kids(q.id).length ? sky.kids(q.id).length + ' inside' : '',
      ]
        .filter(Boolean)
        .join(', ');
      if (m) {
        const t = document.createElement('small');
        t.textContent = m;
        b.append(t);
      }
      b.onclick = () => {
        if (slab) {
          $('dStar').close();
          return item(q.id);
        }
        cur2 = q.id;
        fill();
        $('dStar').firstElementChild.scrollTop = 0;
      };
      li.append(b);
      ul.append(li);
    }
    $('sin').replaceChildren(...(ul.children.length ? [ul] : []));
    $('sup').hidden = s.p == null;
    if (s.p != null) $('sup').textContent = 'Inside ' + sky.star(s.p).n;
  }
  const edit = (f) => (ev) => {
    const s = now();
    if (!s) return;
    f(s, ev.target.value);
    sky.touch(s);
    api.save();
  };
  $('snm').oninput = edit((s, v) => v.trim() && (s.n = v.trim().slice(0, 300)));
  $('snt').oninput = edit((s, v) => (s.note = v));
  $('stg').onchange = edit(
    (s, v) => (s.tags = [...new Set((v.match(/[\p{L}\p{N}_-]+/gu) || []).map((t) => t.toLowerCase()))]),
  );
  $('dStar').addEventListener('close', () => {
    $('svid').pause();
    api.render();
  });
  $('sgr').onchange = () => {
    const s = now(),
      v = $('sgr').value;
    if (v === 'new') {
      $('sgn').hidden = false;
      return $('sgnt').focus();
    }
    api.change(v ? 'Moved to ' + sky.group(+v).n + '.' : 'On its own now.', () => {
      if (v) sky.join(s, +v);
      else sky.leave(s);
      s.fix = 1;
    });
  };
  $('sgn').onsubmit = (ev) => {
    ev.preventDefault();
    const n = $('sgnt').value.trim(),
      s = now();
    if (!n) return;
    api.change('New constellation: ' + n + '.', () => {
      const old = s.g;
      sky.leave(s);
      void old;
      sky.start([s], n);
    });
    $('sgnt').value = '';
    fill();
  };
  $('sup').onclick = () => {
    cur2 = now().p;
    fill();
  };
  $('sadd').onclick = () => {
    $('dStar').close();
    capture({ p: cur2 });
  };
  $('sgo').onclick = () => {
    $('dStar').close();
    sky.on ? sky.fly({ s: cur2 }) : sky.open({ s: cur2 });
  };
  $('sriv').onclick = () => {
    $('dStar').close();
    sky.toRiver({ s: cur2 });
  };
  $('slet').onclick = () => {
    const s = now(),
      p = s.p;
    $('dStar').close();
    api.change('Let go of ' + s.n.toLowerCase() + '.', () => sky.remove(s));
    if (sky.on && sky.at?.s === s.id) sky.fly(p != null ? { s: p } : null);
  };
  $('sed').onclick = async () => {
    const s = now(),
      m = await getMedia(s.m);
    sketch(m?.lines || [], async (blob, lines) => {
      await putMedia(s.m, { type: blob.type, data: await blob.arrayBuffer(), lines });
      sky.forget(s.m);
      sky.touch(s);
      api.save();
      fill();
    });
  };

  /* ---------- sticky notes, text, shapes and tables ---------- */
  const SHAPES = [
    ['rect', 'Box'],
    ['round', 'Rounded'],
    ['oval', 'Oval'],
    ['diamond', 'Decision'],
  ];
  let itm = null;
  const the = () => sky.star(itm);
  function item(id) {
    itm = id;
    const s = the();
    $('h1m').textContent = { note: 'Sticky note', text: 'Text', table: 'Table', shape: 'Shape' }[s.k];
    $('mtl').hidden = s.k === 'table';
    $('mt').value = s.k === 'table' ? '' : s.n;
    $('mgrid').hidden = $('mrows').hidden = s.k !== 'table';
    $('msh').hidden = s.k !== 'shape';
    $('mcol').hidden = s.k === 'table';
    draw2();
    if (!$('dItem').open) $('dItem').showModal();
    if (s.k !== 'table') $('mt').focus();
  }
  function draw2() {
    const s = the();
    if (s.k !== 'table')
      $('mcol').replaceChildren(
        ...[0, 1, 2, 3, 4].map((i) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = 'dotc c' + i;
          b.setAttribute('aria-label', 'Color ' + (i + 1));
          b.setAttribute('aria-pressed', (s.c || 0) === i);
          b.onclick = () => set((x) => (x.c = i));
          return b;
        }),
      );
    if (s.k === 'shape')
      $('msh').replaceChildren(
        ...SHAPES.map(([v, t]) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.textContent = t;
          b.setAttribute('aria-pressed', s.sh === v);
          b.onclick = () => set((x) => (x.sh = v));
          return b;
        }),
      );
    if (s.k === 'table') {
      const g = $('mgrid');
      g.style.setProperty('--n', s.rows[0].length);
      g.replaceChildren(
        ...s.rows.flatMap((r, i) =>
          r.map((v, j) => {
            const x = document.createElement('input');
            x.value = v;
            x.setAttribute('aria-label', 'Row ' + (i + 1) + ', column ' + (j + 1));
            x.oninput = () => {
              the().rows[i][j] = x.value.slice(0, 120);
              the().n = the().rows[0].filter(Boolean).join(', ');
              api.save();
            };
            return x;
          }),
        ),
      );
    }
  }
  function set(f) {
    f(the());
    sky.touch(the());
    api.save();
    draw2();
  }
  const fitTable = (s) => {
    s.w = Math.max(120, s.rows[0].length * 78);
    s.h = Math.max(50, s.rows.length * 27);
  };
  $('mt').oninput = () =>
    the() &&
    ((the().n = $('mt').value.slice(0, 1200)),
    the().k === 'text' && ([the().w, the().h] = textSize(the().n)),
    api.save());
  const textSize = (t) => {
    const l = t.split('\n'),
      w = Math.min(300, Math.max(90, Math.max(...l.map((x) => x.length)) * 8.6 + 18));
    return [
      Math.round(w),
      Math.round(
        Math.max(
          1,
          l.reduce((n, x) => n + Math.max(1, Math.ceil((x.length * 8.6) / (w - 14))), 0),
        ) *
          21 +
          12,
      ),
    ];
  };
  for (const [id, f] of [
    ['mrp', (s) => s.rows.length < 12 && s.rows.push(s.rows[0].map(() => ''))],
    ['mrm', (s) => s.rows.length > 1 && s.rows.pop()],
    ['mcp', (s) => s.rows[0].length < 6 && s.rows.forEach((r) => r.push(''))],
    ['mcm', (s) => s.rows[0].length > 1 && s.rows.forEach((r) => r.pop())],
  ])
    $(id).onclick = () =>
      set((s) => {
        f(s);
        fitTable(s);
      });
  const sizeBy = (k) =>
    set((s) => {
      const f = Math.max(50 / s.w, Math.min(900 / s.w, k));
      s.w = Math.round(s.w * f);
      s.h = Math.round(s.h * f);
    });
  $('mbig').onclick = () => sizeBy(1.25);
  $('msml').onclick = () => sizeBy(0.8);
  $('dItem').addEventListener('close', () => api.render());
  $('sbdel').onclick = () => {
    const s = sky.star(sky.sel.s);
    api.change('Removed.', () => sky.remove(s));
    sky.pick(null);
  };
  $('sbnext').onclick = () => {
    const from = sky.star(sky.sel.s),
      s = sky.put(
        {
          k: from.k,
          sh: from.sh === 'oval' || from.sh === 'diamond' ? 'rect' : from.sh,
          c: from.c,
          w: from.w,
          h: from.h,
          n: '',
        },
        from.id,
      );
    item(s.id);
  };
  const begin = (o) => {
    $('dAddb').close();
    item(sky.put(o).id);
  };
  $('bnote').onclick = () => begin({ k: 'note', w: 120, h: 120, c: 0 });
  $('btext').onclick = () => begin({ k: 'text', w: 110, h: 34, c: 0, n: 'Text' });
  $('bshape').onclick = () => begin({ k: 'shape', sh: 'rect', w: 130, h: 74, c: 0 });
  $('btable').onclick = () => {
    const o = {
      k: 'table',
      rows: [
        ['', '', ''],
        ['', '', ''],
        ['', '', ''],
      ],
    };
    fitTable(o);
    begin(o);
  };
  const here = () => (sky.at ? (sky.at.s ? { p: sky.at.s } : { g: sky.at.g }) : null);
  $('bphoto').onclick =
    $('bsk').onclick =
    $('blink').onclick =
      (ev) => {
        const id = ev.currentTarget.id;
        $('dAddb').close();
        capture(here());
        if (id === 'bphoto') $('iph').click();
        if (id === 'bsk') $('isk').click();
        if (id === 'blink') $('itx').placeholder = 'Paste a web address';
      };
  const busyAdd = (t) => ($('bmsg').textContent = t);
  $('bscan').onclick = () => $('bscf').click();
  $('bvid').onclick = () => $('bvif').click();
  $('bscf').onchange = async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    busyAdd('Cleaning up the page...');
    try {
      const m = await sky.keep(await scan(f));
      $('dAddb').close();
      sky.add(
        [
          {
            n: 'Scan, ' + new Date().toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
            tags: [],
            k: 'photo',
            m,
          },
        ],
        here(),
      );
    } catch (e) {
      console.error(e);
      busyAdd("I couldn't read that picture. Try a JPEG or PNG.");
    }
  };
  $('bvif').onchange = async (ev) => {
    const f = ev.target.files[0];
    ev.target.value = '';
    if (!f) return;
    if (f.size > 8e7) return busyAdd('That video is over 80 MB. Trim it first, or add a link to it.');
    busyAdd('Adding the video...');
    try {
      const m = await sky.keep(await poster(f)),
        v = await sky.keep(f);
      $('dAddb').close();
      sky.add(
        [{ n: f.name.replace(/\.[a-z0-9]+$/i, '').slice(0, 60) || 'Video', tags: [], k: 'video', m, v }],
        here(),
      );
    } catch (e) {
      console.error(e);
      busyAdd("This browser couldn't open or keep that video.");
    }
  };
  $('skmore').onclick = () => {
    busyAdd('');
    gridUI();
    $('dAddb').showModal();
  };
  const gridUI = () => $('bgrid').setAttribute('aria-pressed', !!api.S().grid);
  $('bgrid').onclick = () => {
    api.S().grid = !api.S().grid;
    api.save();
    gridUI();
  };

  /* ---------- jumping between places ---------- */
  $('skall').onclick = () => {
    const ul = document.createElement('ul'),
      row = (n, note, f, deep) => {
        const li = document.createElement('li'),
          b = document.createElement('button');
        li.className = 'it';
        li.style.paddingLeft = deep ? '18px' : 0;
        b.className = 'nm';
        b.textContent = n;
        if (note) {
          const t = document.createElement('small');
          t.textContent = note;
          b.append(t);
        }
        b.onclick = () => {
          $('dJump').close();
          f();
        };
        li.append(b);
        ul.append(li);
      },
      k = api.S().sky;
    row('The whole sky', k.g.length + ' constellations', () => sky.fly(null));
    for (const g of [...k.g].sort((a, b) => b.seen - a.seen)) {
      row(g.n, sky.about(g.id), () => sky.fly({ g: g.id }));
      for (const s of sky.members(g.id))
        if (sky.kids(s.id).length)
          row(s.n, sky.kids(s.id).length + ' inside', () => sky.fly({ s: s.id }), true);
    }
    $('jl').replaceChildren(ul);
    $('dJump').showModal();
  };

  /* ---------- writing straight onto the board ---------- */
  const SAY = {
    con: 'Name this constellation',
    star: 'Name this star',
    note: 'Write a note',
    text: 'Write here',
    shape: 'What goes in it?',
  };
  let spot = null;
  function write(kind, x, y) {
    done();
    const v = sky.view,
      ridden = !sky.on,
      y2 = !ridden && matchMedia('(pointer: coarse)').matches ? sky.clearOf(y) : y,
      q = $('quick');
    // Kept in the board's own terms, so it lands where you tapped even if the view slides.
    spot = { kind, x, y, v, slid: y2 !== y, ridden };
    since = performance.now();
    q.className = kind;
    q.hidden = false;
    const w = q.offsetWidth,
      left = Math.max(10, Math.min($('stage').clientWidth - w - 10, x - w / 2));
    q.style.transform = `translate(${left}px,${y2 + (kind === 'star' || kind === 'con' ? 14 : -20)}px)`;
    $('qin').value = '';
    $('qin').placeholder = SAY[kind];
    $('qin').setAttribute('aria-label', SAY[kind]);
    $('qin').style.height = '';
    $('qin').focus({ preventScroll: true });
  }
  function done(keep = true) {
    const s = spot;
    if (!s) return;
    spot = null;
    const t = $('qin').value.trim();
    $('quick').hidden = true;
    if (s.slid) sky.slideBack(s.v);
    if (!keep || !t) return;
    if (s.kind === 'con') return sky.found(t.replace(/\s*\n\s*/g, ' ').slice(0, 60), s.x, s.y, s.v);
    if (s.kind === 'star') {
      const i = readIdea(t.replace(/\s*\n\s*/g, ' '));
      const o = i && { ...i, k: i.u ? 'link' : 'idea' };
      if (o) s.ridden ? sky.addAbove(o, s.x, s.y) : sky.drawAt(o, s.x, s.y, s.v);
      return;
    }
    const n = t.slice(0, 1200),
      o =
        s.kind === 'text'
          ? { w: textSize(n)[0], h: textSize(n)[1] }
          : s.kind === 'note'
            ? { w: 120, h: Math.max(90, Math.min(300, 34 + Math.ceil(n.length / 14) * 20)) }
            : { sh: 'rect', w: 130, h: Math.max(64, 30 + Math.ceil(n.length / 15) * 20) };
    sky.drawAt({ k: s.kind, c: 0, n, ...o }, s.x, s.y, s.v);
  }
  $('qin').oninput = () => {
    $('qin').style.height = 'auto';
    $('qin').style.height = Math.min(180, $('qin').scrollHeight + 3) + 'px';
  };
  $('qin').onkeydown = (ev) => {
    if (ev.key === 'Escape') {
      ev.stopPropagation();
      done(false);
    } else if (ev.key === 'Enter' && !ev.shiftKey && !ev.isComposing) {
      ev.preventDefault();
      done();
    }
  };
  // A tap's late mouse events would take the focus straight back. And phones only
  // bring up the keyboard for a focus that comes from the tap itself.
  let since = 0;
  $('stage').addEventListener(
    'mousedown',
    (ev) => spot && performance.now() - since < 700 && ev.target.id !== 'qin' && ev.preventDefault(),
  );
  $('stage').addEventListener('click', () => spot && $('qin').focus({ preventScroll: true }));
  $('qin').onblur = () => done();
  $('quick').onsubmit = (ev) => {
    ev.preventDefault();
    done();
  };
  sky.wire({ place: write, edit: item });
  for (const b of document.querySelectorAll('#tools [data-t]')) b.onclick = () => sky.setTool(b.dataset.t);
  $('tdraw').onclick = () => $('bsk').click();

  /* ---------- the board's own buttons ---------- */
  $('skback').onclick = sky.back;
  $('skn').onclick = () => sky.pickHere();
  $('skadd').onclick = () => {
    $('dAddb').close();
    ask();
  };
  $('skgrp').onclick = () => {
    $('dAddb').close();
    $('sksub').textContent = 'Grouping what belongs together...';
    sky.byMeaning(sky.loose(), (t) => ($('sksub').textContent = t));
  };
  $('sbopen').onclick = () => {
    const t = sky.sel;
    if (t.s) return ['note', 'text', 'table', 'shape'].includes(sky.star(t.s).k) ? item(t.s) : details(t.s);
    $('gnm').value = sky.group(t.g).n;
    $('gab').textContent = sky.about(t.g) + '.';
    $('dGr').showModal();
  };
  $('fGr').onsubmit = (ev) => {
    ev.preventDefault();
    const n = $('gnm').value.trim(),
      g = sky.group(sky.sel?.g);
    $('dGr').close();
    if (g && n && n !== g.n)
      api.change('Renamed.', () => {
        g.n = n.slice(0, 60);
        delete g.auto;
      });
  };
  $('glet').onclick = () => {
    const g = sky.group(sky.sel?.g);
    $('dGr').close();
    if (!g) return;
    api.change('Let go of ' + g.n + ' and everything in it.', () => sky.dissolve(g.id));
    sky.fly(null);
  };
  $('sbin').onclick = () => capture(sky.sel.s ? { p: sky.sel.s } : { g: sky.sel.g });
  $('sbjoin').onclick = () => sky.connectFrom(sky.sel.s);
  $('sbriv').onclick = () => sky.toRiver(sky.sel);
  $('sbx').onclick = () => sky.pick(null);
  // Saves what was typed under +, one idea to a line.
  const jot = (text) => {
    const list = text.split('\n').map(readIdea).filter(Boolean);
    if (list.length) sky.add(list, null);
  };
  return { capture, details, write, ask, jot };
}
