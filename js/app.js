import { getMedia, putMedia, read, tidyMedia, write } from './store.js';
import { makeSky } from './sky.js';
import { wireIdeas } from './ideas.js';
import { SCENES } from './scenery.js';
import { flowing, play, setSound } from './sound.js';
import { sortWhy } from './sort.js';
import { LOOK_DOWN, LOOK_UP, makeCamera } from './camera.js';
import { gist, host, nameFor, patch, readIdea, spot } from './stars.js';
import { THEMES, DEFAULT, derive, isOldDefault } from './theme.js';
import { parseFile, tally, toCsv, toMarkdown, toIcs } from './formats.js';
import { canRecord, embed, forget, halt, prepare, prepared, record, searchByMeaning } from './ai.js';
import { along, capacity, pull, reading, river, spaceFor } from './energy.js';
import { booked, hasEvents, readCalendar, unzip } from './calendar.js';
import {
  backedUp,
  backupState,
  canSend,
  installUI,
  oneFile,
  sendFile,
  shareFile,
  startOffline,
} from './device.js';

const $ = (i) => document.getElementById(i),
  KEY = 'uppvind',
  DAY = 864e5;
let S,
  focus = null,
  sel = null,
  addTo = null,
  undoS = null,
  uid = 1;
/* ---------- data ---------- */
const nid = () => Math.floor(Math.random() * 9e12) + 1e4;
const mk = (n, o = {}, c = []) => ({ id: nid(), n, due: null, note: '', s: 'open', c, ...o });
const day = () => {
  const d = new Date();
  return Math.round(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY) + (S ? S.off : 0);
};
const fmt = (d) =>
  new Date(d * DAY).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
function pastSamples() {
  const d = day();
  [
    [1, 'Return the library books', 'People', 1],
    [1, 'Reply to the landlord', 'Home', 1],
    [2, 'Hang the picture frames', 'Home', 1],
    [2, 'Finish the slides', 'Work', 3.1],
    [2, 'Pay the phone bill', 'Money', 1],
    [4, 'Print the photos', 'Creative', 1],
    [5, 'Clean out the closet', 'Home', 2.4],
    [5, 'Get new running shoes', 'Health', 1],
    [8, 'Send the report', 'Work', 1],
    [9, 'Buy a birthday gift', 'People', 1],
    [9, 'Paint the bookshelf', 'Creative', 1.7],
  ].forEach(([k, n, area, w]) => S.t.push(mk(n, { s: 'done', done: d - k, w, area })));
  Object.assign(S.hist, { [d - 1]: 3, [d - 2]: 2, [d - 4]: 3, [d - 5]: 1, [d - 8]: 2 });
  S.log.push({ d: d - 2, a: 'Work', m: 40, v: 3 }, { d: d - 4, a: 'Creative', m: 25, v: 2 });
}
function samples() {
  const seenAb = S && S.about,
    seenScene = S?.scene,
    seenLook = S?.look,
    seenLooks = S?.looks,
    seenMotion = S?.motion;
  S = {
    v: 5,
    hist: {},
    theme: S?.theme,
    tips: S?.tips,
    cals: S?.cals,
    areas: [...AREAS],
    log: [],
    off: 0,
    carry: 0.06,
    gain: 0,
    last: 0,
    smp: true,
    t: [],
  };
  const d = day();
  S.last = d;
  S.t = [
    mk('Pay the electric bill', { due: d - 3, area: 'Money' }),
    mk('Book a dentist visit', { due: d, area: 'Health' }),
    mk(
      'Plan a weekend trip',
      {
        due: d + 9,
        area: 'People',
        note: 'Dates are set. Next: pick a hotel so the train can be booked.',
      },
      [
        mk('Pick a hotel', { due: d + 2 }),
        mk('Pack the bags', {}, [mk('Find the suitcase'), mk('Charge the camera')]),
        mk('Book the train'),
      ],
    ),
    mk('Learn to bake bread', { area: 'Home' }, [
      mk('Choose a recipe'),
      mk('Get ingredients', {}, [mk('Flour'), mk('Yeast')]),
      mk('Bake a test loaf'),
    ]),
    mk('Update my resume', { area: 'Work' }),
    mk('Make the bed', { rep: ALL }),
    mk('Read a few pages', { rep: ALL }),
    mk('Stretch', { rep: 'n:2' }),
    mk('Renew the passport', { s: 'parked', wake: d + 2 }),
  ];
  S.about = seenAb;
  S.scene = seenScene;
  S.look = seenLook;
  S.looks = seenLooks;
  S.motion = seenMotion;
  firstLook();
  S.sky = sampleSky();
  pastSamples();
}
// Three small constellations to explore, one of them already part burning.
function sampleSky() {
  const now = Date.now(),
    k = { g: [], s: [] },
    star = (n, o = {}) => ({
      id: nid(),
      n,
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
    });
  for (const [n, age, list] of [
    [
      'Someday trips',
      0,
      [
        [
          'See the northern lights',
          'Best from a dark spot, far from town.',
          ['Borrow a tripod', 'Learn when they show'],
        ],
        ['Sleep in a treehouse'],
        ['Take a night train'],
        ['Learn ten words everywhere we go', '', ['Hello', 'Thank you']],
        ['Swim in three oceans'],
      ],
    ],
    [
      'Game night',
      2,
      [
        ['Invite the neighbors'],
        ['Teach everyone one new game', '', ['Bring a card game']],
        ['Build a snack board'],
        ['Make a silly trophy'],
      ],
    ],
    [
      'Learn by hand',
      5,
      [
        ['Juggle three balls'],
        ['Play one song on the ukulele'],
        ['Fold a paper crane'],
        ['Throw a clay bowl'],
      ],
    ],
  ]) {
    const g = { id: nid(), n, x: 0, y: 0, at: now, seen: now - age * 864e5 },
      own = [];
    for (const [t, note = '', inside = []] of list) {
      const o = star(t, { g: g.id, note, seen: g.seen });
      [o.x, o.y] = spot(own, own.length * 977 + n.length * 31);
      own.push(o);
      const kids = [];
      for (const c of inside) {
        const c1 = star(c, { g: g.id, p: o.id, seen: g.seen });
        [c1.x, c1.y] = spot(kids, kids.length * 613 + 7, { inside: true });
        kids.push(c1);
      }
      k.s.push(...kids);
    }
    [g.x, g.y] = patch(k, own);
    k.g.push(g);
    k.s.push(...own);
  }
  return k;
}
// Ideas used to be kept with the loops. They live in the sky now.
function adopt() {
  const old = S.t.filter((o) => o.s === 'idea');
  if (!old.length) return;
  S.t = S.t.filter((o) => o.s !== 'idea');
  const g = { id: nid(), n: 'Ideas', x: 0, y: 0, at: Date.now(), seen: Date.now() },
    own = [];
  const go = (o, p) => {
    const s = {
      id: nid(),
      n: o.n,
      note: o.note || '',
      k: 'idea',
      tags: [],
      g: g.id,
      p,
      x: 0,
      y: 0,
      links: [],
      at: Date.now(),
      seen: Date.now(),
    };
    const near = p == null ? own : S.sky.s.filter((x) => x.p === p);
    [s.x, s.y] = spot(near, s.id, { inside: p != null });
    if (p == null) own.push(s);
    S.sky.s.push(s);
    for (const c of o.c || []) go(c, s.id);
  };
  for (const o of old) go(o, null);
  if (own.length > 1) g.n = nameFor(own);
  [g.x, g.y] = patch(S.sky, own);
  S.sky.g.push(g);
}
const AREAS = ['Work', 'Home', 'Health', 'People', 'Creative', 'Money'];
function save(mine = true) {
  if (mine) S.touched = true;
  stash();
}
const stash = () => write(KEY, S).catch(() => {});
// Water and pines, unless someone had already picked their own colors for the fire.
const firstLook = () => (S.look ??= S.theme ? 'fire' : 'water');
function fill() {
  S.areas ??= [...AREAS];
  S.tips ??= {};
  if (isOldDefault(S.theme)) delete S.theme;
  firstLook();
  S.cals ??= [];
  S.log ??= [];
  S.hist ??= {};
  if (S.smp && (S.v | 0) < 5 && !S.t.some((o) => o.s === 'done')) pastSamples();
  if (!S.sky) S.sky = S.smp ? sampleSky() : { g: [], s: [] };
  adopt();
  S.v = 5;
}
function load(v) {
  try {
    if (v && Array.isArray(v.t)) {
      S = v;
      if ((S.v | 0) < 4)
        walk(S.t, (o) => {
          o.id = nid();
        });
      for (const o of S.t) if (o.rep) o.rep = norm(o.rep);
      if (S.smp && (S.v | 0) < 3 && S.t.some((o) => o.n === 'Water the plants' && o.rep))
        S.t.push(mk('Workout', { rep: 'n:2' }));
      fill();
      return;
    }
  } catch {}
  samples();
}
function walk(a, f, p = null, l = 0) {
  for (const o of a) {
    f(o, p, l);
    walk(o.c, f, o, l + 1);
  }
}
const find = (id) => {
  let r = null;
  walk(S.t, (o, p) => {
    if (o.id === id) r = { o, p };
  });
  return r;
};
const kids = (o) => o.c.filter((k) => k.s === 'open');
const count = (o) => kids(o).reduce((s, k) => s + 1 + count(k), 0);
const ALL = 'd:0123456',
  DN = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
const norm = (v) => (v === 'day' ? ALL : v === 'wd' ? 'd:12345' : /^w\d$/.test(v) ? 'd:' + v[1] : v);
const repN = (o) => (o.rep[0] === 'n' ? +o.rep.slice(2) : 0);
const repOn = (o, d) => {
  const n = repN(o);
  return n ? o.on == null || o.on === d || d - o.on >= n : o.rep.includes(new Date(d * DAY).getUTCDay(), 2);
};
const repText = (o) => {
  const n = repN(o),
    x = o.rep.slice(2);
  if (n) return n === 2 ? 'every other day' : 'every ' + n + ' days';
  if (x.length === 7) return 'every day';
  if (x === '12345') return 'weekdays';
  if (x === '06') return 'weekends';
  const a = [...x].map((i) => (x.length > 2 ? DN[i].slice(0, 3) : DN[i]));
  return 'every ' + (a.length > 1 ? a.slice(0, -1).join(', ') + ' and ' + a.at(-1) : a[0]);
};
const repNext = (o, d) => {
  const n = repN(o);
  if (n) return o.on == null ? d : Math.max(d, o.on + n);
  for (let k = 1; k < 8; k++) if (repOn(o, d + k)) return d + k;
};
const late = (o) => (o.due == null || o.rep ? 0 : Math.max(0, day() - o.due));
const od = (o) => {
  const l = late(o);
  // A little more each day, all the way after a week. It holds back on a low day.
  let v = l ? Math.min(mood() === 1 ? 0.3 : 1, 0.14 + (l - 1) * 0.143) : 0;
  for (const k of kids(o)) v = Math.max(v, od(k) * 0.55);
  return v;
};
const drain = (o) => pull(o, late, kids, mood());
const roots = () => S.t.filter((o) => o.s === 'open' && !o.rep).sort((a, b) => key(a) - key(b));
const MOODS = ['Check in', 'Low', 'Okay', 'Good'];
// An ember, a flame, a blaze. Before the day's check-in it's only an outline.
const svg = (body) =>
  '<svg viewBox="0 0 24 24" width="26" height="26" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
  body +
  '</svg>';
const MI = [
  '<path stroke-dasharray="2.6 3.4" d="M12 3c.5 4 5.5 6 5.5 11.500a5.500 5.500 0 0 1-11 0c0-2.500 1.300-4 2.500-5.500.5 1 1 1.500 1.700 1.800C10.200 8 10.500 5 12 3z"/>',
  '<path fill="var(--hot)" stroke="var(--hot)" d="M12 13c.3 1.700 2.500 2.300 2.500 4.500a2.500 2.500 0 0 1-5 0c0-1.800 2-2.500 2.500-4.500z"/><path d="M5 21.300h14"/>',
  '<path fill="var(--hot)" stroke="var(--hot)" d="M12 5.500c.4 3.700 5.300 5.300 5.300 10.200a5.300 5.300 0 0 1-10.600 0c0-2.400 1.200-3.700 2.400-5.100.3 1 .9 1.500 1.600 1.700-.6-2.400 0-5 1.300-6.800z"/>',
  '<path fill="var(--hot)" stroke="var(--hot)" d="M12.500 1.500c.5 4.500 6.500 7 6.500 13a7 7 0 0 1-14 0c0-3 1.500-5 3-6.500.3 1.300 1 2 1.800 2.300C9 7 10.500 3.500 12.500 1.500z"/><path fill="var(--sheet)" stroke="none" d="M12 12.500c.3 1.700 2.600 2.400 2.600 4.800a2.600 2.600 0 0 1-5.200 0c0-1.900 2.100-2.700 2.600-4.800z"/>',
];
let enText = '';
// A head looking forward.
const HEAD =
  '<svg viewBox="0 0 24 24" width="23" height="23" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M7.200 21v-3.800C5 15.700 4 13.600 4 11.200 4 6.700 7.400 3.500 11.700 3.500c4 0 6.800 2.700 7 6.400l1.800 2.900c.3.600 0 1.100-.6 1.100h-1.200v2.300c0 1.300-.9 2.200-2.200 2.200h-2V21"/></svg>';
// text: a way back ("To now"). Otherwise the button shows today's energy.
function enUI(text = '') {
  const m = mood(),
    k = text || m + (inFlow() ? 'f' : '');
  if (k === enText) return;
  enText = k;
  const b = $('en');
  const face = text === 'Face ahead';
  b.classList.toggle('ic', !text || face);
  if (face) b.innerHTML = HEAD;
  else if (text) b.textContent = text;
  else b.innerHTML = svg(MI[m]) + (inFlow() ? '<i class="fl"></i>' : '');
  b.setAttribute('aria-label', text || 'Energy: ' + MOODS[m] + (inFlow() ? ', in flow today' : ''));
  b.title = face ? text : text ? '' : 'Energy: ' + MOODS[m];
}
const mood = () => (S.mood && S.mood.d === day() ? S.mood.v : 0),
  inFlow = () => S.flow === day();
const rootOf = (id) => {
  let f = find(id);
  while (f && f.p) f = find(f.p.id);
  return f && f.o;
};
// Calendar events are time that's already taken, not unfinished business. They
// never drain the river. A full day narrows its channel and shows fewer loops.
let busyKey = null,
  busyMin = 0;
const events = (d) =>
  S.cals.flatMap((c) => c.ev.filter((e) => e.d === d)).sort((a, b) => (a.a ?? -1) - (b.a ?? -1));
function busy() {
  const k = day() + ':' + S.cals.map((c) => c.id).join();
  if (k !== busyKey) {
    busyKey = k;
    busyMin = booked(events(day()));
  }
  return busyMin;
}
const hours = (m) => (m < 60 ? m + ' min' : Math.round(m / 30) / 2 + ' h');
const limit = () => {
  const n = Math.min(5, [5, 2, 4, 5][mood()] + (inFlow() ? 1 : 0));
  const x = space();
  return x <= 0.8 ? Math.max(2, n - (x <= 0.7 ? 2 : 1)) : n;
};
// How much room today has. Your own word wins over the calendar's guess.
const ROOM = [0, 0.65, 1, 1.2];
const space = () => (S.room?.d === day() ? ROOM[S.room.v] : spaceFor(busy()));
const channel = () => capacity({ mood: mood(), space: space() });
let up = false,
  vw = 0,
  scr = 0,
  vel = 0,
  adv = 0,
  av = 0,
  seenTo = 0;
// Where each loop sits along the river. Distance is time: today is at your feet,
// next week is well downstream, even when nothing comes before it.
const places = () => along(roots().map((o) => (o.due == null ? null : o.due - day())));
const lastPlace = () => Math.max(0, places().at(-1) ?? 0);
const ahead = () => places().filter((x) => x < adv - 0.05).length;
const top5 = () => {
  const a = roots();
  if (up) return a;
  const n = limit() + ahead(),
    h = focus && rootOf(focus),
    t = a.slice(0, n);
  if (h && !t.includes(h) && a.includes(h)) {
    if (t.length < n) t.push(h);
    else t[t.length - 1] = h;
  }
  return t;
};
// On a low day, small urgent things come first and the oldest debts don't lead.
const key = (o) => {
  const low = mood() === 1,
    big = kids(o).length > 0;
  if (S.front?.id === o.id && S.front.d === day()) return -1e6;
  if (late(o)) return !low ? -100 - late(o) : big ? -20 : -100 + Math.min(40, late(o));
  if (o.due === day()) return low && big ? -10 : -50;
  // By date. Loops without one wait behind this week's. Big ones step back on a low day.
  return (big ? (low ? 1e4 : 0.25) : 0) + (o.due != null ? o.due - day() : 7.5);
};
const flow = () =>
  river({
    mood: mood(),
    load: S.t.filter((o) => o.s === 'open' && !o.rep).reduce((s, o) => s + drain(o), 0),
    carried: S.carry + S.gain,
    space: space(),
    boost: (inFlow() ? 1.14 : 1) * (S.ses && S.ses.end ? 1.12 : 1),
  });
function dawn() {
  const d = day();
  if (d <= S.last) return false;
  for (let i = S.last; i < d && i < S.last + 30; i++) {
    S.carry = Math.min(0.25, S.carry * 0.4 + S.gain * 0.4);
    S.gain = 0;
  }
  S.last = d;
  walk(S.t, (o) => {
    if (o.s === 'parked' && o.wake != null && o.wake <= d) o.s = 'open';
  });
  S.t = S.t.filter((o) => o.s !== 'gone');
  save(false);
  return true;
}
function dueText(o) {
  if (o.due == null) return '';
  const k = o.due - day();
  return k < -1
    ? -k + ' days over'
    : k === -1
      ? '1 day over'
      : k === 0
        ? 'today'
        : k === 1
          ? 'tomorrow'
          : k < 7
            ? 'in ' + k + ' days'
            : fmt(o.due);
}
const meta = (o) =>
  [
    kids(o).length ? kids(o).length + ' inside' : '',
    late(o) && mood() === 1 ? 'was for ' + fmt(o.due) : dueText(o),
  ]
    .filter(Boolean)
    .join(', ');
/* ---------- drawing ---------- */
const cv = $('gl'),
  gl = cv.getContext('webgl', { antialias: true, alpha: false });
let TH = derive(DEFAULT);
function paintTheme() {
  TH = derive(S.theme || DEFAULT);
  for (const k in TH.css) document.documentElement.style.setProperty(k, TH.css[k]);
  document.documentElement.style.colorScheme = TH.light ? 'light' : 'dark';
  document.querySelector('meta[name=theme-color]')?.setAttribute('content', TH.css['--bg']);
}
// Does this device ask for less motion? Your own choice in the app wins over it.
const lessMotion = matchMedia('(prefers-reduced-motion:reduce)');
let still = lessMotion.matches,
  W = 390,
  H = 700,
  U = 390,
  hz = 110,
  T = 0,
  surge = 0,
  sharp = 1,
  fl = 1;
const cam = { x: 0, y: 0, s: 1 },
  A = new Map(),
  sparks = [];
const NO = `precision highp float;uniform float t;float h(vec2 p){p=fract(p*vec2(127.1,311.7)*.0731);p+=dot(p,p.yx+19.19);return fract((p.x+p.y)*p.x*7.13);}
float n(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y);}
float fb(vec2 p){return n(p)*.55+n(p*2.1+3.7)*.3+n(p*4.3+9.1)*.15;}`;
const VS = `attribute vec2 p;attribute vec2 uv;attribute vec4 k;uniform vec2 r;uniform vec3 cam;varying vec2 v;varying vec4 q;void main(){vec2 s=p*cam.z+cam.xy;gl_Position=vec4(s.x/r.x*2.-1.,1.-s.y/r.y*2.,0,1);v=uv;q=k;}`;
/* q: x kind, y overdue, z brightness, w seed */
const FS =
  NO +
  `uniform float wave,lt,lk;uniform vec3 rf[4],rm[4],rl[4],gd;varying vec2 v;varying vec4 q;
vec3 hue(vec3 f,vec3 m,vec3 l,float o){return o<.5?mix(f,m,o*2.):mix(m,l,o*2.-1.);}
vec3 ramp(float x,float o){vec3 a=hue(rf[0],rm[0],rl[0],o),b=hue(rf[1],rm[1],rl[1],o),c=hue(rf[2],rm[2],rl[2],o),d=hue(rf[3],rm[3],rl[3],o);
vec3 m=mix(a,b,smoothstep(.0,.28,x));m=mix(m,c,smoothstep(.22,.55,x));m=mix(m,d,smoothstep(.5,.85,x));return mix(m,vec3(1.,.97,.88),smoothstep(.85,1.25,x));}
/* The channel: worn banks, ragged on each side in their own way, with cracks that glow near the fire. */
void bed(float e){float sd=step(0.,v.y)*9.+q.w,big=fb(vec2(v.x*.55+sd,sd*3.1)),fine=n(vec2(v.x*3.1+sd*2.,sd));
float b=e-.30*big-.07*fine+.02,rock=fb(vec2(v.x*2.3+q.w,v.y*5.)),grit=n(vec2(v.x*9.,v.y*17.));
if(b<=0.)discard;
float shore=1.-q.y/1.16,heat=exp(-max(0.,shore-e)*5.5)*min(1.,q.y*1.5);
float lip=exp(-pow((b-.09)*11.,2.))*smoothstep(.45,.8,n(vec2(v.x*1.1+sd,3.)))*(.3+.9*grit);
float edge=smoothstep(0.,.05+.2*rock,b);
if(lk>.5){vec3 k=mix(gd,rf[1],.16+.34*rock+.1*grit);k=mix(k,mix(rf[3],gd,.45),lip*.5);k+=rf[2]*heat*.16*rock;float a=edge*.9*q.z;gl_FragColor=vec4(mix(k,mix(rf[2],vec3(1.),.5),lt*.5)*a,a);return;}
float cr=abs(n(vec2(v.x*1.5+rock*1.6,v.y*3.4+q.w))-.5),vein=smoothstep(.055,.0,cr)*smoothstep(.05,.3,b);
float slab=smoothstep(.02,.16,abs(n(vec2(v.x*2.4+sd,v.y*6.+rock))-.5));vec3 k=mix(gd,vec3(.2,.13,.13),.62)*(.25+.85*rock+.5*grit)*(.35+.65*slab)+vec3(.2,.13,.12)*lip;
k+=(rf[1]*.5*rock+rf[2]*vein*.95)*heat*heat+rf[1]*vein*.1;
if(lt>.5){float a=edge*(.14+.2*rock+.3*vein*heat+.22*lip)*q.z;gl_FragColor=vec4(mix(rf[1],rf[0],rock)*a,a);return;}
float a=edge*.93*q.z;gl_FragColor=vec4(k*a,a);}
/* Water: long streaks riding the current, foam along the banks, glints on top. */
void water(float e){float riv=step(.1,q.x),sp=mix(1.1,1.9,riv),c=v.x-t*sp;
float w=fb(vec2(c*.5,v.y*1.2+q.w)),a1=n(vec2(c*.9+w*1.4,v.y*5.+w*2.2+q.w*3.)),a2=n(vec2((c-t*.5)*2.1+w*2.,v.y*11.+w*3.+q.w)),r1=pow(1.-abs(2.*a1-1.),5.),r2=pow(1.-abs(2.*a2-1.),7.);
float b=e+(w-.5)*.2,foam=smoothstep(.34,.02,b)*smoothstep(.32,.62,fb(vec2(c*2.6,v.y*7.+q.w)));
float pl=pow(.5+.5*sin((v.x-t*sp)*1.15+q.w+w*1.5),5.),wv=riv*exp(-pow((v.x-wave)*.42,2.))*step(0.,wave);
float x=.07+.26*w+.05*e+r1*.3*(.4+w)+r2*.3*w+pl*.14*e+foam*.7+wv*.4*e;
float al=smoothstep(.0,.1,b)*mix(.92,.96,lt);gl_FragColor=vec4(ramp(x*q.z,q.y)*al,al);}
float ln(float d,float w){return 1.-smoothstep(w*.5,w*1.6,d);}
/* An eddy: arms winding inward around a dark eye. */
void eddy(){float r=length(v);if(r>1.)discard;float th=atan(v.y,v.x),w=n(v*3.+q.w),tw=log(r+.06)*2.6,ph=th+tw-t*(.9+.5*(1.-r));
float arm=pow(.5+.5*sin(ph*3.+w*2.2),2.),fine=pow(.5+.5*sin(ph*7.+tw*2.+w*4.),4.);
float rim=smoothstep(1.,.72,r),eye=smoothstep(.02,.3,r);
if(lk>1.5){float fr=FW(r),a=(ln(abs(fract(r*4.)-.5)/4.,fr)*.5+ln(abs(fract((th+tw)*.9549-t*.3)-.5)*r,fr)*.55*step(.1,r))*rim*q.z;gl_FragColor=vec4(ramp(.5,q.y)*a+gd*.5*rim*q.z*(1.-a),max(a*.6,.5*rim*q.z));return;}
float x=lk>.5?.06+.26*arm+.34*fine*arm+.1*w:.1+.42*arm*w+.4*fine*arm;
float a=rim*(lk>.5?mix(.5,.85,arm):smoothstep(.1,.45,x)*.9)*mix(.35,1.,eye)*min(1.,q.z);gl_FragColor=vec4(ramp(x,q.y)*a*mix(.4,1.,eye),a*mix(.9,.7,lt));}
/* Wireframe: bright edges, lengthwise lines and rungs that ride the current. */
void wire(float e){float riv=step(.1,q.x),fy=min(FW(v.y),.5),sp=mix(1.3,2.3,riv),c=v.x-t*sp,fx=FW(v.x),ru=mix(1.6,2.,riv);
if(q.x>2.5){float a=max(ln(e,fy*1.1)*.55,ln(abs(fract(v.x*1.)-.5),fx)*.28*(1.-smoothstep(.12,.4,fx)))*q.z;gl_FragColor=vec4(mix(rf[1],rf[2],.5)*a,a*lt);return;}
float edge=ln(e,fy*1.4),len=ln(abs(fract(abs(v.y)*1.5+.5)-.5)/1.5,fy*.8)*.5*(1.-smoothstep(.2,.5,fy)),rung=ln(abs(fract(c*ru)-.5)/ru,fx)*(1.-smoothstep(.1,.35,fx*ru));
float pl=pow(.5+.5*sin(c*1.15+q.w),6.),wv=riv*exp(-pow((v.x-wave)*.42,2.))*step(0.,wave);
float g=max(edge,max(len,rung*.75)),a=min(1.,g*(.75+.5*pl+wv)+.07+.1*pl+.2*wv);a*=min(1.,q.z);
float body=.82*min(1.,q.z);gl_FragColor=vec4(ramp(mix(mix(.5,.74,edge)+pl*.12+wv*.2,.3,lt),q.y)*a+gd*body*(1.-a),max(a*.6,body));}
void main(){if(q.x>3.5){eddy();return;}float e=1.-abs(v.y);
if(lk>1.5&&(q.x<.5||q.x>2.5)){wire(e);return;}
if(q.x>2.5){bed(e);return;}
if(lk>.5&&q.x<.5){water(e);return;}
if(q.x>1.5){float d=1.-length(v);if(d<0.)discard;float a=d*d*q.z;gl_FragColor=vec4(ramp(mix(.8,.5,lt),q.y)*a,a*lt);return;}
if(q.x>.5){float a=e*e*q.z;gl_FragColor=vec4(ramp(.3,q.y)*a,0.);return;}
float riv=step(.1,q.x),sp=mix(1.75,2.9,riv),c=v.x-t*sp;
float w=fb(vec2(c*.55,v.y*1.3+q.w)),f=fb(vec2(c*.95+w*1.5,v.y*2.1+w*1.9+q.w)),g=n(vec2((v.x-t*sp*1.45)*1.5+w,v.y*5.5+w*3.5+q.w*2.)),st=1.-abs(2.*g-1.);st*=st*st;
float pl=pow(.5+.5*sin((v.x-t*sp*1.25)*1.15+q.w+w*1.5),5.),wv=riv*exp(-pow((v.x-wave)*.42,2.))*step(0.,wave);
float x=e*.7+(f-.5)*1.75*(.35+.65*abs(v.y))+st*.5*e+pl*.3*e+wv*.42*e-.08;
float al=smoothstep(.03,.2,x);gl_FragColor=vec4(ramp(x*q.z,q.y)*al,al*mix(.86,1.,lt));}`;
const BF =
  NO +
  `uniform vec2 r;uniform float hz,h0,f,mx,E,lt,lk,pan;uniform vec4 o,a;uniform vec3 cT,cL,cG,cS,cW,cN;uniform vec3 cam;
float gr(vec2 g){vec2 w=FW(g),d=abs(fract(g-.5)-.5);vec2 l=(1.-smoothstep(w*.4,w*1.5,d))*(1.-smoothstep(.15,.5,w));return max(l.x,l.y);}
void main(){vec2 s=vec2(gl_FragCoord.x,r.y-gl_FragCoord.y);s=mix(s,(s-cam.xy)/cam.z,.35);float y=(s.y-hz)/r.y;vec3 c;
float gl=exp(-abs(y)*22.)*exp(-pow((s.x-mx)/r.x*2.2,2.));
/* Where this pixel lands on the ground. o: camera x, z, height. a: sin and cos of turn, then tilt. */
float yv=(s.y-h0)/f,fw=a.w-yv*a.z,dn=max(1e-4,a.z+yv*a.w),k=o.z/dn,rt=(s.x-r.x*.5)/f*k;fw*=k;
vec2 G=vec2(o.x+rt*a.y+fw*a.x,o.y+fw*a.y-rt*a.x);float far=length(G-o.xy);
if(y<0.){vec3 dr=normalize(vec3((s.x-r.x*.5)/f,a.z+yv*a.w,a.w-yv*a.z));float al=asin(clamp(-dr.y,-1.,1.)),az=atan(dr.x,dr.z)+pan;c=mix(cL,cT,clamp(al*5.5*f/r.y,0.,1.));
float cw=r.y/42./f,row=floor(al/cw),N=max(1.,floor(6.28319*cos((row+.5)*cw)/cw));vec2 g=vec2(az*N/6.28319,al/cw),i=vec2(mod(floor(g.x),N),row);float q=h(i+3.);vec2 p=fract(g)-.5;c+=step(.93,q)*smoothstep(.13,.0,length(p))*(.35+.3*sin(t*.5+q*90.))*mix(1.,-.6,lt);}
else if(lk>1.5){float w=gr(vec2(G.x*2.,G.y*2.+t*1.1));c=cG+mix(cN*.55,(cN-1.)*.5,lt)*w*exp(-far*.07)+cN*.05*exp(-y*9.)*(1.-lt);}
else{float w=fb(vec2(G.x*r.y/r.x*1.1,G.y*2.+t*mix(2.4,1.3,min(1.,lk))));w=mix(w,.5,smoothstep(3.,24.,far));c=mix(cG,cS,min(1.,w*w*1.7))*mix(.55+.6*smoothstep(0.,.5,y),1.,lt);}
c=mix(c+cW*gl*mix(.6,.4,step(.5,lk))*E,mix(c,cW,min(1.,gl*.45*E)),lt);gl_FragColor=vec4(c,1.);}`;
const QV = 'attribute vec2 p;varying vec2 c;void main(){c=p*.5+.5;gl_Position=vec4(p,0,1);}';
const BL = `precision mediump float;varying vec2 c;uniform sampler2D s;uniform vec2 d;void main(){vec3 o=texture2D(s,c).rgb*.2;o+=(texture2D(s,c+d*1.4).rgb+texture2D(s,c-d*1.4).rgb)*.19;o+=(texture2D(s,c+d*3.3).rgb+texture2D(s,c-d*3.3).rgb)*.13;o+=(texture2D(s,c+d*5.2).rgb+texture2D(s,c-d*5.2).rgb)*.08;gl_FragColor=vec4(o,1.);}`;
const CM = `precision mediump float;varying vec2 c;uniform sampler2D s;uniform float m;void main(){vec3 o=texture2D(s,c).rgb;gl_FragColor=vec4(o*o*m+o*m*.35,0.);}`;
let P,
  B,
  Q,
  C,
  fb = [],
  fw = 1,
  fh = 1,
  buf,
  qb,
  loc = {},
  wave = -9;
function targets() {
  fw = Math.max(8, cv.width >> 2);
  fh = Math.max(8, cv.height >> 2);
  fb.forEach((f) => {
    gl.deleteTexture(f.t);
    gl.deleteFramebuffer(f.f);
  });
  fb = [0, 1].map(() => {
    const t = gl.createTexture(),
      f = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, fw, fh, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
    for (const [k, v] of [
      [gl.TEXTURE_MIN_FILTER, gl.LINEAR],
      [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
      [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
    ])
      gl.texParameteri(gl.TEXTURE_2D, k, v);
    gl.bindFramebuffer(gl.FRAMEBUFFER, f);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, t, 0);
    return { t, f };
  });
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
}
function quad(p) {
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);
  const l = gl.getAttribLocation(p, 'p');
  gl.enableVertexAttribArray(l);
  gl.vertexAttribPointer(l, 2, gl.FLOAT, false, 0, 0);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
}
function prog(v, f) {
  const p = gl.createProgram();
  for (const [t, s] of [
    [gl.VERTEX_SHADER, v],
    [gl.FRAGMENT_SHADER, f],
  ]) {
    const o = gl.createShader(t);
    gl.shaderSource(o, s);
    gl.compileShader(o);
    if (!gl.getShaderParameter(o, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(o));
    gl.attachShader(p, o);
  }
  gl.linkProgram(p);
  return p;
}
function initGL() {
  // Crisp lines at any distance, where the device can measure them.
  const fw = gl.getExtension('OES_standard_derivatives')
    ? '#extension GL_OES_standard_derivatives : enable\n#define FW fwidth\n'
    : '#define FW(x) (x*0.+.03)\n';
  P = prog(VS, fw + FS);
  B = prog('attribute vec2 p;void main(){gl_Position=vec4(p,0,1);}', fw + BF);
  Q = prog(QV, BL);
  C = prog(QV, CM);
  fb = [];
  buf = gl.createBuffer();
  qb = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, qb);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
}
/* ---------- your view: it only moves when you move it ---------- */
const eye = makeCamera(),
  look = { a: 0, b: 0, home: false };
let lookK = 1, // 0 from above or inside a loop, where the view is fixed
  warp = false, // is the view turned at all
  pj = null; // carries points on the ground into the turned view
const carry = (x, y) => eye.carry(x, y);
// Behind the usual view the river is laid out on the ground itself, as (x, -z).
const ground = (x, y) => {
  const p = eye.see(x, -y);
  return p && [p[0], p[1], eye.f / p[2], p[2]];
};
function aimEye(d) {
  const r = (v, to, k) => (still || Math.abs(to - v) < 0.002 ? to : v + (to - v) * Math.min(1, d * k));
  if (Math.abs(look.a) > Math.PI) look.a -= Math.sign(look.a) * Math.PI * 2;
  if (look.home) {
    look.a = r(look.a, 0, 5);
    look.b = r(look.b, 0, 5);
    if (!look.a && !look.b) look.home = false;
  }
  lookK = r(lookK, up || focus || S.ses ? 0 : 1, 5);
  const k = lookK * (1 - ss());
  eye.aim(look.a * k, look.b * k);
  warp = eye.turned;
}
const facing = () => Math.abs(look.a) < 0.06 && Math.abs(look.b) < 0.06;
function turnBy(a, b) {
  look.home = false;
  look.a += a;
  look.b = Math.max(LOOK_UP, Math.min(LOOK_DOWN, look.b + b));
  if (!facing()) learn('look');
  if (still) frame(0.016);
}
let D = new Float32Array(8 * 120000),
  nV = 0;
function vtx(x, y, u, v, k, o, b, s) {
  if (nV * 8 + 8 > D.length) return;
  const i = nV++ * 8;
  D[i] = x;
  D[i + 1] = y;
  D[i + 2] = u;
  D[i + 3] = v;
  D[i + 4] = k;
  D[i + 5] = o;
  D[i + 6] = b;
  D[i + 7] = s;
}
/* pts: [x,y,halfwidth,u,color?,brightness?] where color runs from 0, the flame, to 1, long overdue */
function ribbon(pts, kind, o, b, s, wm = 1) {
  let L = null;
  const n = pts.length;
  for (let i = 0; i < n; i++) {
    const p = pts[i],
      a = pts[Math.max(0, i - 1)],
      c = pts[Math.min(n - 1, i + 1)];
    let dx = c[0] - a[0],
      dy = c[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l;
    dy /= l;
    const w = p[2] * wm,
      R = [p[0] - dy * w, p[1] + dx * w, p[0] + dy * w, p[1] - dx * w, p[3], p[4] ?? o, b * (p[5] ?? 1)];
    if (pj) {
      const e = pj(R[0], R[1]),
        g = pj(R[2], R[3]);
      if (!e || !g) {
        L = null;
        continue;
      }
      [R[0], R[1], R[2], R[3]] = [e[0], e[1], g[0], g[1]];
    }
    if (L) {
      const q = (r, j) => vtx(r[j * 2], r[j * 2 + 1], r[4], j ? 1 : -1, kind, r[5], r[6], s);
      q(L, 0);
      q(L, 1);
      q(R, 0);
      q(L, 1);
      q(R, 1);
      q(R, 0);
    }
    L = R;
  }
}
function dot(x, y, r, o, b, h = 0) {
  if (pj) {
    const p = pj(x, y);
    if (!p || p[2] * r > H * 0.1) return;
    [x, y, r, h] = [p[0], p[1], r * p[2], h * p[2]];
  }
  y -= h;
  const c = (i, j) => vtx(x + i * r, y + j * r, i, j, 2, o, b, 0);
  c(-1, -1);
  c(1, -1);
  c(-1, 1);
  c(1, -1);
  c(1, 1);
  c(-1, 1);
}
const bez = (a, b, c, d, t) => {
  const m = 1 - t;
  return [0, 1].map((i) => m * m * m * a[i] + 3 * m * m * t * b[i] + 3 * m * t * t * c[i] + t * t * t * d[i]);
};
let PS = [];
const SL = [0.715, 0.56, 0.455, 0.387, 0.342],
  GAP = () => Math.max(84, U * 0.235);
const ss = () => vw * vw * (3 - 2 * vw),
  hz0 = () => H * 0.285;
const rideAt = (i) => {
    if (i < 0) return (SL[0] - i * 0.42) * H;
    if (i >= 4) return hz0() + (SL[4] * H - hz0()) * Math.pow(0.55, i - 4);
    const k = Math.floor(i);
    return (SL[k] + (SL[k + 1] - SL[k]) * (i - k)) * H;
  },
  PX = (i) => PS[i] ?? (PS.at(-1) ?? -1) + 1 + i - PS.length,
  rideY = (i) => rideAt(PX(i) - adv),
  slotY = (i) => rideY(i) + (H * 0.68 - i * GAP() + scr - rideY(i)) * ss();
const slotP = (i) => {
  const p = Math.min(1.5, (rideY(i) - hz0()) / (SL[0] * H - hz0()));
  return p + (1 - p) * ss();
};
const maxScr = () => Math.max(0, (roots().length - 1) * GAP() - H * 0.68 + H * 0.3);
let bend = [0, 0, 0, 0, 0],
  nK = 5;
let KN = [
  [1, 0],
  [0, 0],
];
function knots() {
  KN = [];
  FK = [];
  const z = ss();
  if (!up && adv < 0) {
    const w = PR.map((p) => [rideAt(p.i - adv), p])
      .filter(([y]) => y > hz0() + 2 && y < H * 1.9)
      .reverse();
    for (const [y, p] of w) {
      if (KN.length && KN.at(-1)[0] - y < 1) continue;
      const q = Math.min(1.5, (y - hz0()) / (SL[0] * H - hz0()));
      KN.push([y, -p.g * 0.1 * Math.pow(q, 0.6) * (1 - z)]);
      FK.push([y, p.f]);
    }
    FK.push([slotY(0), 1]);
    if (KN.length) KN.unshift([KN[0][0] + H * 0.41, 0]);
    if (KN.length > 1 && KN.at(-1)[0] <= slotY(0)) KN = KN.filter((k) => k[0] > slotY(0) + 1);
  }
  if (!KN.length) KN = [[slotY(0) + H * 0.41, bend[0] * -0.5]];
  for (let i = 0; i < nK; i++) KN.push([slotY(i), bend[i]]);
  const l = KN.at(-1)[0];
  KN.push([Math.min(hz0(), l - 60) + (l - H * 0.5 - Math.min(hz0(), l - 60)) * ss(), 0]);
}
// The heartbeat: a swell of light and width that runs downstream and on into
// every loop it passes. About one beat every second and a half, never a flash.
const beat = (u) => Math.pow(0.5 + 0.5 * Math.sin(u * 0.95 - T * 2.5), 4);
const calm = { k: 0 }; // 1 on a good energy day
const breath = () => 0.5 + 0.5 * Math.sin(T * 1.25);
// A slow side-to-side roll, so the current never runs ruler straight.
const roll = (y) =>
  y <= hz
    ? 0
    : U *
      0.024 *
      Math.sin(uAt(y) * 0.9 - T * 1.5) *
      Math.min(1, ((y - hz) / (H - hz)) * 1.6) *
      (1 - 0.5 * ss());
// Averaged over a short stretch, so a wide river rounds its bends without a crease.
const mid = (y) => {
  const h = Math.max(2, (y - hz) * 0.075);
  return (bed(y - h * 2) + bed(y - h) * 2 + bed(y) * 2 + bed(y + h) * 2 + bed(y + h * 2)) / 8 + roll(y);
};
function bed(y) {
  const pw = y - todayY(),
    pb = ss() && pw > 0 ? Math.sin(pw / 130) * U * 0.045 * ss() * Math.min(1, pw / 120) : 0;
  if (y > KN[0][0]) return W / 2 + KN[0][1] * U * (pw > 0 ? Math.max(0, 1 - (pw / 200) * ss()) : 1) + pb;
  const xs = KN;
  for (let i = 1; i < xs.length; i++)
    if (y >= xs[i][0]) {
      const a = xs[i],
        b = xs[i - 1],
        f = Math.min(1, (y - a[0]) / (b[0] - a[0])),
        e = f * f * (3 - 2 * f);
      return W / 2 + (a[1] + (b[1] - a[1]) * e) * U;
    }
  return W / 2;
}
const uAt = (y) => (4.2 * (H - hz)) / (y - hz + 0.05 * H) + ((ss() * (H - y + scr)) / H) * 6 + adv * 1.5;
// steady leaves the heartbeat out, for placing loops so they don't jitter.
// Half the channel's width. The river is measured the same way, so the gap
// between them is true: room you have that isn't carrying fire.
let ch = 1;
const unit = (y) =>
  U * 0.25 * (1 + 0.2 * calm.k) * Math.pow(Math.max(0, (y - hz) / (H - hz)), 1.2) * (1 - 0.42 * ss());
const cw = (y) => 2.5 + unit(y) * ch * 1.06;
const rw = (y, steady) => {
  const uu = uAt(y),
    bu =
      (steady ? 1 : 0.94 + (0.24 + 0.1 * calm.k) * beat(uu)) +
      0.07 * Math.sin(uu * 1.9 - T * 5.5) +
      0.05 * Math.sin(uu * 3.7 - T * 8.3) +
      (wave > 0 ? 0.42 * Math.exp(-Math.pow((uu - wave) * 0.5, 2)) : 0);
  const now = adv >= 0 && ss() < 0.02,
    w =
      (1.5 +
        unit(y) *
          (ss() && y > todayY() - 60
            ? 1 + (fuel(y - todayY()) - 1) * ss()
            : !up && adv < 0
              ? fuelRide(y)
              : 1)) *
      (fl + surge * 0.45) *
      bu;
  // Swells run up to the banks. Only flow lifts the river over them.
  return now && wave <= 0 ? Math.min(w, cw(y) * Math.max(1, fl / ch)) : w;
};
// A spot on the river, as you see it now.
const land = (y) => (warp && carry(mid(y), y)) || [mid(y), y];
/* tongues that peel off the banks and embers that ride ahead */
const emb = Array.from({ length: 30 }, (_, i) => ({
  f: i / 30,
  o: Math.sin(i * 7.3) * 0.95,
  h: (i * 0.37) % 1,
  v: 0.16 + 0.14 * ((i * 0.61) % 1),
}));
// One tongue off the river's edge. X and R give the river's middle and half width at y.
function tongue(j, f, y, reach, X, R, a = 1) {
  const lap = 0.5 + 0.5 * Math.sin(T * 2.3 + j * 2.4),
    sd = j % 2 ? 1 : -1,
    q = [],
    rr = R(y);
  // Each tongue reaches up, curls out and falls back in its own time.
  const len = reach * (0.24 + 0.1 * Math.sin(j * 3.1) + 0.2 * lap),
    out = rr * (0.35 + 0.6 * lap + 0.2 * Math.sin(j * 1.9 + T * 1.6)),
    al = Math.sin(Math.PI * Math.min(1, f * 1.15)) * Math.min(1.1, fl) * a;
  for (let i = 0; i <= 16; i++) {
    const k = i / 16,
      yy = y - len * k,
      w = R(yy);
    q.push([
      X(yy) + sd * (w * 0.72 + out * Math.pow(k, 1.9) + rr * 0.16 * k * Math.sin(k * 5 - T * 4.2 + j)),
      yy,
      rr * 0.24 * Math.pow(1 - k, 0.85) * Math.min(1, 0.05 + k * 4),
      (k * len) / (rr * 0.9),
    ]);
  }
  ribbon(q, 0, 0, 0.35 + 0.62 * al, j * 1.3);
}
function lick(d) {
  const go = (f) => hz + (H * 1.08 - hz) * Math.pow(1 - f, 2.3);
  for (let j = 0; j < 18; j++) {
    const f = (j / 18 + T * 0.095) % 1,
      y = go(f);
    if (rw(y) > 2.5) tongue(j, f, y, y - hz, mid, rw);
  }
  if (!still)
    for (const e of emb) {
      e.f += d * e.v * (0.5 + fl * 0.8 + surge);
      if (e.f > 1) {
        e.f = 0;
        e.o = (Math.random() * 2 - 1) * 1.15;
        e.h = Math.random();
      }
      const y = go(e.f),
        w = rw(y);
      dot(
        mid(y) + e.o * w,
        y,
        Math.max(1.2, w * 0.075),
        0,
        0.9 * Math.sin(Math.PI * e.f) * fl,
        e.h * w * 0.9,
      );
    }
}
/* ---------- turn around, and the river runs back through what you've closed ---------- */
const Y1 = () => H * 1.06,
  backZ = (j) => eye.ground(0, Y1())[1] + (j - (SL[0] - 1.06) / 0.42) * 0.9;
function behind() {
  const y1 = Y1(),
    [x1, z1] = eye.ground(mid(y1), y1),
    k = z1 / eye.f,
    w1 = rw(y1, true) * k,
    c1 = cw(y1) * k,
    u1 = uAt(y1),
    du = (4.2 * (H - hz)) / eye.f,
    // Leaves the near river in the direction it was already going.
    [x0, z0] = eye.ground(mid(y1 - 24), y1 - 24),
    lean = (x1 - x0) / (z0 - z1);
  return {
    z1,
    u: (y) => u1 - (z1 + y) * du,
    x(y) {
      const t = Math.max(0, z1 + y),
        m = Math.min(1, t / 2.5);
      return (
        x1 * (1 - m * m * (3 - 2 * m)) +
        lean * t * Math.exp(-t * 1.6) +
        (0.3 * Math.sin(t * 0.62) * m) / (1 + t * 0.12)
      );
    },
    w: (y) =>
      w1 * (0.94 + 0.2 * beat(u1 - (z1 + y) * du)) * (1 - 0.35 * Math.min(1, Math.max(0, z1 + y) / 14)),
    c: () => c1,
  };
}
// The whole river as you'd see it from anywhere: ahead, under you and behind.
function allRound(pts, bk, half, bri) {
  const out = pts.map(([x, y, w, u, c, b]) => {
    const [gx, z] = eye.ground(x, y);
    return [gx, -z, (w * z) / eye.f, u, c, b];
  });
  for (let i = 1; i <= 64; i++) {
    const y = -bk.z1 + 400 * Math.pow(i / 64, 3.4);
    out.push([bk.x(y), y, half(y), bk.u(y), undefined, bri ? 0.9 + 0.34 * beat(bk.u(y)) : 1]);
  }
  return out;
}
function pastFlame(p, y, u, X, R) {
  const m = X(y),
    k = R(y),
    L = u * 0.3,
    t = [],
    a = [m + p.g * (k + u * 0.1), y],
    b = [m + p.g * (k + u * 0.03), y + L * 0.08],
    c = [X(y - L * 0.5) + p.g * R(y - L * 0.5) * 0.8, y - L * 0.35],
    e = [X(y - L), y - L],
    sz = u * (0.022 + 0.012 * Math.sqrt(p.w));
  for (let i = 0; i <= 20; i++) {
    const f = i / 20,
      z = bez(a, b, c, e, f);
    t.push([z[0], z[1], sz * (0.3 + 1.25 * f) * Math.min(1, 0.08 + f * 4), f * 3]);
  }
  ribbon(t, 0, 0, 1.05, p.i);
  dot(a[0], a[1], sz * 2.4, 0, 1);
}
// Where a closed loop sits on the ground once it's behind the usual view.
const behindAt = (p, bk) => {
  const y = -backZ(p.i - adv),
    u = (U * 1.45 * bk.z1) / eye.f;
  return { y, u, x: bk.x(y) + p.g * (bk.w(y) + u * 0.1) };
};
// How far a loop's color has turned at s, from where it leaves the river (0) to
// its tip (1). It starts at the tip and creeps back as the days pass.
const turned = (s, o) => {
  if (!o) return 0;
  const from = 0.62 - 0.56 * o,
    x = Math.max(0, Math.min(1, (s - from) / 0.5));
  return x * x * (3 - 2 * x) * (0.5 + 0.5 * o);
};
// The turning water (or fire) inside an eddy: a disc with arms that wind inward.
function whirl(C, R, g, o, b, seed) {
  const n = 8,
    v = (i, j) => {
      const x = (i / n) * 2 - 1,
        y = (j / n) * 2 - 1;
      let q = [C[0] + x * R, C[1] + y * R];
      if (pj) q = pj(...q);
      return q && [q[0], q[1], x * g, y];
    };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < n; j++) {
      const a = v(i, j),
        c = v(i + 1, j),
        d = v(i, j + 1),
        e = v(i + 1, j + 1);
      if (a && c && d && e) for (const q of [a, c, d, c, e, d]) vtx(q[0], q[1], q[2], q[3], 4, o, b, seed);
    }
}
function curl(E, dir, C, R, g, k, o, seed, b, ey = E[1], full = 0) {
  /* one stream: leaves E, winds in around C, ends in a point */
  const px = R * cam.s;
  if (px < 2.5 || k < 0.02) return;
  const th = Math.atan2(E[1] - C[1], E[0] - C[0]) + g * 0.9,
    J = [C[0] + Math.cos(th) * R, C[1] + Math.sin(th) * R],
    tn = [-Math.sin(th) * g, Math.cos(th) * g],
    d = Math.hypot(J[0] - E[0], J[1] - E[1]);
  const c1 = [E[0] + dir[0] * d * 0.45, E[1] + dir[1] * d * 0.45],
    c2 = [J[0] - tn[0] * d * 0.45, J[1] - tn[1] * d * 0.45],
    N = px < 14 ? 34 : px < 50 ? 64 : 100,
    nb = Math.round(N * 0.24),
    pts = [];
  const u0 = uAt(ey);
  let u = 0,
    lp = E;
  // An empty eddy winds right in. One holding others (full is 1) leaves them room in the middle.
  const by = (v, w) => v + (w - v) * full,
    tot = by(12.5, 8.2) * k,
    shut = by(0.74, 0.2),
    po = by(1.05, 1.6);
  for (let i = 0; i <= N; i++) {
    let p,
      s = i / N;
    if (i <= nb) p = bez(E, c1, c2, J, i / nb);
    else {
      const f = (i - nb) / (N - nb),
        a = th + g * f * tot,
        r = R * (1 - shut * Math.pow(f, po)) * (1 + 0.035 * Math.sin(a * 3 + T * 1.7 + seed));
      p = [C[0] + Math.cos(a) * r, C[1] + Math.sin(a) * r];
    }
    u += Math.hypot(p[0] - lp[0], p[1] - lp[1]) / (R * 0.55);
    lp = p;
    const hit = beat(u0 + u * 0.7),
      w =
        R *
        (by(0.035, 0.05) + by(0.36, 0.42) * Math.pow(1 - s, by(1.25, 1.35))) *
        Math.min(1, 0.12 + s / 0.09) *
        Math.min(1, (1 - s) / 0.16) *
        (0.5 + 0.5 * k) *
        (0.94 + 0.12 * Math.sin(u * 2.1 - T * 3.8) + 0.34 * hit);
    pts.push([p[0], p[1], w, u, turned(s, o), 0.88 + 0.42 * hit]);
  }
  ribbon(pts, 0, o, b, seed);
  if (px > 9) {
    const m = S.look === 'fire' ? 2 + Math.round(o * 4) : o > 0.02 ? 2 + Math.round(o * 5) : 0;
    for (let j = 0; j < m; j++) {
      const a = th + g * (0.5 + (j * 3.6) / m) * k,
        // The longer a loop waits, the faster and farther its flames lick.
        lap = Math.sin(T * (1.8 + 2.4 * o) + j * 2.3 + seed),
        sw = (0.13 + 0.16 * o) * Math.sin(T * (1.5 + 1.9 * o) + j * 2 + seed),
        ca = Math.cos(a),
        sa = Math.sin(a),
        tx = -sa * g,
        ty = ca * g,
        ln =
          R *
          (0.85 +
            0.16 * Math.sin(j * 2.7 + seed) +
            o * (S.look === 'fire' ? 0.22 : 0.5) +
            (0.1 + 0.3 * o) * lap),
        tc = turned(nb / N + ((1 - nb / N) * (0.5 + (j * 3.6) / m) * k) / tot, o),
        q = [];
      const a0 = [C[0] + ca * R, C[1] + sa * R],
        a1 = [a0[0] + tx * ln * 0.6 - ca * ln * 0.03, a0[1] + ty * ln * 0.6 - sa * ln * 0.03],
        a2 = [a0[0] + tx * ln * 0.85 + ca * ln * 0.12, a0[1] + ty * ln * 0.85 + sa * ln * 0.12],
        a3 = [
          a0[0] + tx * ln * (0.95 + sw) + ca * ln * (0.52 + sw),
          a0[1] + ty * ln * (0.95 + sw) + sa * ln * (0.52 + sw),
        ];
      for (let i = 0; i <= 14; i++) {
        const f = i / 14,
          p = bez(a0, a1, a2, a3, f);
        const wv = R * (0.03 + 0.09 * o) * f * Math.sin(f * 5 - T * (3 + 2 * o) + j);
        q.push([
          p[0] + ca * wv,
          p[1] + sa * wv,
          R * 0.19 * Math.pow(1 - f, 0.9) * Math.min(1, 0.08 + f * 3.2),
          (f * ln) / (R * 0.5),
          Math.min(1, tc + f * 0.25 * o),
        ]);
      }
      ribbon(q, 0, o, b * 0.9, seed + j);
    }
  }
}
/* ---------- layout: every loop has an eased position in one shared space ---------- */
function at(o) {
  let a = A.get(o.id);
  if (!a || a.die) {
    a = { k: 0, x: null };
    A.set(o.id, a);
  }
  return a;
}
function ease(a, f, v, d, r = 4) {
  a[f] = a[f] == null || still ? v : a[f] + (v - a[f]) * Math.min(1, d * r);
}
// 1 for a single task, growing slowly with how much is inside.
const wide = (o) => Math.min(2.4, Math.sqrt(count(o)));
// How long a loop's arm is: 0 for a little, 1 as usual, 2 for what matters a lot.
const matters = (o) => o.imp ?? 1;
function layout(d) {
  const rs = top5();
  PS = places();
  nK = Math.max(5, rs.length);
  for (let i = 0; i < nK; i++) {
    bend[i] ??= 0;
    const o = rs[i],
      g = i % 2 ? -1 : 1,
      tg = o
        ? -g * (0.18 + 0.04 * (wide(o) - 1) + 0.045 * (matters(o) - 1) - 0.1 * ss()) * Math.pow(slotP(i), 0.6)
        : 0;
    bend[i] = still ? tg : bend[i] + (tg - bend[i]) * Math.min(1, d * 3);
  }
  knots();
  const live = new Set(),
    mv = (vw > 0 && vw < 1) || up || adv !== 0 || !!drag;
  rs.forEach((o, i) => {
    const a = at(o),
      g = i % 2 ? -1 : 1,
      y = slotY(i),
      p = slotP(i),
      R = U * Math.min(0.17, 0.1 + 0.03 * Math.sqrt(count(o))) * Math.pow(p, 0.72) * (1 + od(o) * 0.12);
    const clear = 2.15 + 0.2 * wide(o) + [-0.6, 0, 2][matters(o)],
      X = Math.max(
        R * 1.15 + 4,
        Math.min(
          W - R * 1.15 - 4,
          W / 2 +
            bend[i] * U +
            g *
              (Math.max(rw(y, true), cw(y)) +
                R * (clear + 0.35 * Math.max(0, Math.min(PX(i) - adv, 4)) * (1 - ss()))),
        ),
      );
    if (mv && a.x != null && a.sl === i) {
      a.x = X;
      a.y = y;
    } else {
      ease(a, 'x', X, d, mv ? 8 : 4);
      ease(a, 'y', y, d, mv ? 8 : 4);
      if (Math.abs(a.y - y) < 2) a.sl = i;
    }
    ease(a, 'R', R, d);
    ease(a, 'k', 1, d, 2.4);
    ease(a, 'o', od(o), d);
    a.g = -g;
    a.i = PX(i);
    a.n = i;
    ease(a, 'clear', clear, d, 3);
    const ey = Math.min(H * 1.04, y + a.R * 2.05),
      dx = mid(ey - 10) - mid(ey),
      dl = Math.hypot(dx, 10);
    a.E = [mid(ey), ey];
    a.D = [dx / dl, -10 / dl];
    a.b = 0.8 + 0.3 * p;
    live.add(o.id);
    inner(o, a, d, live);
  });
  for (const id of A.keys()) if (!live.has(id) && !A.get(id).die) A.delete(id);
}
function inner(o, a, d, live) {
  const ks = kids(o),
    n = ks.length;
  // It closes over the gap once the last one inside has gone down.
  ease(a, 'full', n || [...A.values()].some((c) => c.die && c.into === a) ? 1 : 0, d, 3);
  ks.forEach((k, i) => {
    const c = at(k),
      an = -Math.PI / 2 + (i / n) * Math.PI * 2 + (n === 2 ? Math.PI / 2 : 0) + 0.25,
      ds = n > 1 ? 0.47 : 0,
      mr = n > 1 ? Math.min(0.27, ds * Math.sin(Math.PI / n) * 0.68) : 0.33,
      r = mr * Math.min(1, 0.78 + 0.12 * Math.sqrt(count(k)));
    ease(c, 'rx', Math.cos(an) * ds, d);
    ease(c, 'ry', Math.sin(an) * ds - 0.06, d);
    ease(c, 'rR', r, d);
    ease(c, 'k', 1, d, 2.4);
    ease(c, 'o', od(k), d);
    c.x = a.x + c.rx * a.R;
    c.y = a.y + c.ry * a.R;
    c.R = c.rR * a.R;
    c.g = -a.g;
    const e = an - a.g * 0.45;
    c.e = [Math.cos(e) * 0.9, Math.sin(e) * 0.9];
    c.E = [a.x + c.e[0] * a.R, a.y + c.e[1] * a.R];
    c.D = [Math.sin(e) * a.g, -Math.cos(e) * a.g];
    c.b = a.b;
    live.add(k.id);
    inner(k, c, d, live);
  });
}
// A loop lies on the ground, a true ring on the same plane as the river, whichever
// way you face. It only lifts to face you when you go inside or rise above it all.
let bkNow = null;
const flat01 = () => lookK * lookK * (3 - 2 * lookK) * (1 - ss());
// The river's middle at a depth on the ground, ahead of you or behind.
const midAt = (z) => {
  if (z < bkNow.z1) return bkNow.x(-z);
  const y = hz + eye.f / z;
  return ((mid(y) - W / 2) * z) / eye.f;
};
function settleDown(a) {
  const gz = eye.ground(a.x, a.y)[1],
    Rg = ((a.R * gz) / eye.f) * 1.2,
    side = -a.g,
    bank = (Math.max(cw(a.y), rw(a.y, true)) * gz) / eye.f,
    // Clear of the bank by its own size and then some, so nothing ever overlaps.
    // and kept on a narrow screen when you face straight down the river.
    room = Math.max(bank + Rg * 1.5, ((W / 2 - 12) * gz) / eye.f - Rg * 1.15 - side * midAt(gz)),
    gx = midAt(gz) + side * Math.min(room, bank + Rg * (a.clear || 2)),
    p = carry(a.x, a.y),
    c = eye.see(gx, gz);
  if (!p || !c || c[2] < 0.35) return null;
  const k = flat01(),
    // Far away the ground is nearly edge-on, so distant rings tip up just enough to read.
    tip = Math.min(1, 0.68 / Math.max(0.1, 1 - eye.uniforms.up / c[2])),
    big = (Rg * eye.f) / c[2],
    ze = gz - 2.05 * Rg,
    ge = midAt(ze),
    ux = ge - gx,
    dx = (midAt(ze + Rg * 0.2) - ge) / (Rg * 0.2),
    dl = Math.hypot(dx, 1),
    mixed = (v, w) => v + (w - v) * k;
  return {
    d: c[2],
    // Where the flow leaves the river, so the join stays hidden under its edge.
    E: [mixed(a.E[0], a.x + (ux / Rg) * a.R), a.E[1]],
    D: [mixed(a.D[0], dx / dl), mixed(a.D[1], -1 / dl)],
    at(x, y) {
      const u = (x - a.x) / a.R,
        v = (y - a.y) / a.R,
        g = eye.see(gx + u * Rg, gz - v * Rg);
      if (!g) return null;
      const e = Math.max(0, Math.min(1, (Math.hypot(u, v) - 1) / 0.9)),
        t = tip + (1 - tip) * e * e * (3 - 2 * e);
      return [
        mixed(p[0] + u * a.R * p[2], c[0] + u * big * (1 - t) + (g[0] - c[0]) * t),
        mixed(p[1] + v * a.R * p[2], c[1] + v * big * (1 - t) + (g[1] - c[1]) * t),
        p[2],
      ];
    },
  };
}
// Works out where a loop is on screen: its middle, and half its width and height.
function stand(a, root) {
  if (!bkNow) a.t = null;
  else if (root) a.t = settleDown(a) || { off: true };
  const t = a.t;
  a.off = !!t?.off;
  if (a.off) return;
  const c = t ? t.at(a.x, a.y) : [a.x, a.y],
    r = t && t.at(a.x + a.R, a.y),
    b = t && t.at(a.x, a.y + a.R);
  if (!c || (t && (!r || !b))) {
    a.off = true;
    return;
  }
  [a.sx, a.sy] = c;
  a.sR = t ? Math.hypot(r[0] - c[0], b[0] - c[0]) : a.R;
  a.sV = t ? Math.hypot(r[1] - c[1], b[1] - c[1]) : a.R;
}
function standAll() {
  const go = (list, t) => {
    for (const o of list) {
      const a = A.get(o.id);
      if (!a || a.x == null) continue;
      if (t) a.t = t;
      a.root = !t;
      stand(a, !t);
      if (!a.off) go(kids(o), a.t || {});
      else for (const k of kids(o)) if (A.get(k.id)) A.get(k.id).off = true;
    }
  };
  go(top5(), null);
}
// Rings spreading over the water from where a loop was.
const rings = [];
function paintRings(d) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const q = rings[i];
    q.l += d / q.long;
    if (q.l >= 1) {
      rings.splice(i, 1);
      continue;
    }
    if (q.l <= 0) continue;
    const e = 1 - Math.pow(1 - q.l, 2.2),
      r = q.R * (0.7 + 3.4 * e),
      w = q.R * 0.13 * (1 - q.l),
      pts = [];
    for (let j = 0; j <= 72; j++) {
      const n = (j / 72) * Math.PI * 2;
      pts.push([q.x + Math.cos(n) * r, q.y + Math.sin(n) * r, w, j * 0.16, 0, 1]);
    }
    pj = q.t ? q.t.at : null;
    ribbon(pts, 0, 0, 1.25 * (1 - q.l) * (1 - q.l), q.x % 7);
    pj = null;
  }
}
// A loop closed inside a bigger one rides that one's current inward and goes down the middle.
function swallow(a, d) {
  const p = a.into,
    g = -p.g,
    m = Math.hypot(a.rx, a.ry),
    a0 = Math.atan2(a.ry, a.rx),
    // Where it is on the way down, f from 0 to 1. It heads in before it swings round, so it
    // clears the loops beside it, then circles quicker and tighter.
    way = (f) => {
      const n = a0 + g * (0.7 * f + 9 * f * f * f),
        r = m * Math.pow(1 - f, 1.5);
      return [p.x + Math.cos(n) * r * p.R, p.y + Math.sin(n) * r * p.R];
    };
  a.k -= d * 0.72;
  const f = Math.min(1, 1 - a.k);
  if (f > 0.8 && !a.fed) {
    a.fed = true;
    p.gulp = 1;
  }
  a.t = p.t;
  a.off = p.off;
  if (a.k <= 0 || a.off || p.x == null) return;
  const C = way(f),
    R = a.rR * p.R * Math.pow(1 - f, 0.7),
    // Its arm lets go of the rim and trails behind it.
    tr = way(Math.max(0, f - 0.16)),
    c = Math.min(1, f / 0.25),
    E = [0, 1].map((i) => {
      const rim = (i ? p.y : p.x) + a.e[i] * p.R;
      return rim + (tr[i] - rim) * c;
    }),
    l = Math.hypot(C[0] - E[0], C[1] - E[1]) || 1;
  pj = a.t ? a.t.at : null;
  if (R * cam.s > 3) whirl(C, R * 1.12, g, (a.o || 0) * a.k * 0.8, (a.b || 1) * (0.4 + 0.6 * a.k), a.seed);
  curl(
    E,
    [(C[0] - E[0]) / l, (C[1] - E[1]) / l],
    C,
    R,
    g,
    0.45 + 0.55 * a.k,
    (a.o || 0) * a.k,
    a.seed,
    1.3,
    a.E[1],
  );
  pj = null;
}
function paintTree(o, l) {
  const a = A.get(o.id);
  if (
    !a ||
    a.sx == null ||
    a.off ||
    (l === 0 && (a.sy * cam.s + cam.y < -a.sR * cam.s * 2 || a.sy * cam.s + cam.y > H + a.sR * cam.s * 3))
  )
    return;
  const h = a.hold || 0,
    // Until the first one is closed, the nearest that can be breathes, asking to be held.
    ask = !still && !h && o.id === inviting ? 0.5 + 0.5 * Math.sin(T * 2.1) : 0,
    // Brighter for a moment when it has just swallowed a loop inside it.
    lit = (a.b || 1) * (1 + 0.7 * (a.gulp || 0) + 0.75 * ask * ask);
  pj = a.t ? a.t.at : null;
  const full = a.full ?? 0,
    R = a.R * (1 - h * 0.45),
    k = a.k * (1 - h * 0.5);
  if (R * cam.s > 5)
    whirl([a.x, a.y], R * 1.12, -a.g, (a.o || 0) * 0.8, lit * k * (1 - 0.5 * full), (o.id * 1.7) % 9);
  curl(
    a.root && a.t ? a.t.E : a.E,
    a.root && a.t ? a.t.D : a.D,
    [a.x, a.y],
    a.R * (1 - h * 0.45),
    -a.g,
    a.k * (1 - h * 0.5),
    a.o || 0,
    (o.id * 1.7) % 9,
    lit * (1 + h * 0.5),
    a.E[1],
    full,
  );
  pj = null;
  if (l < 3 && !(S.ses && S.ses.id === o.id)) for (const k of kids(o)) paintTree(k, l + 1);
}
// Coasting settles on a loop, or back at today.
const nearest = (x) => [0, ...places()].reduce((a, b) => (Math.abs(b - x) < Math.abs(a - x) ? b : a));
let passed = 0,
  drift = null; // where a look back through today is heading
function travel(d) {
  if (up || focus) return;
  const mx = lastPlace();
  if (drag || toNow) drift = null;
  if (drift != null) {
    adv = still ? drift : adv + Math.sign(drift - adv) * Math.min(Math.abs(drift - adv), d * 0.55);
    if (Math.abs(adv - drift) < 0.01) drift = null;
  } else if (!drag) {
    adv += av * d;
    av *= Math.exp(-d * 4);
    if (Math.abs(av) < 0.6) {
      const g = toNow ? 0 : adv < -0.5 ? Math.max(PB, adv) : nearest(Math.max(0, Math.min(mx, adv)));
      adv = still || Math.abs(g - adv) < 0.004 ? g : adv + (g - adv) * Math.min(1, d * (toNow ? 3 : 5));
      if (toNow && adv === 0) toNow = false;
    }
  }
  adv = Math.max(PB, Math.min(mx, adv));
  // A small click for each loop or day that goes by under your finger.
  const spot =
    adv < -0.5 ? -1 - PD.filter((p) => p.i > adv).length : places().filter((x) => x < adv + 0.5).length;
  if (spot !== passed) {
    if (drag || Math.abs(av) > 0.6) {
      navigator.vibrate?.(5);
      play('tick');
    }
    passed = spot;
  }
  whereRide();
  if (ahead() !== seenTo) {
    seenTo = ahead();
    if (still) setTimeout(render);
    else render();
  }
  const b = $('en'),
    w = wayBack();
  if (w !== (b.dataset.far || '')) {
    b.dataset.far = w;
    if (w) enUI(w);
    else render();
  }
}
const wayBack = () =>
  up || focus ? '' : Math.abs(adv) > 0.6 ? 'To now' : facing() || look.home ? '' : 'Face ahead';
// How much of the sky shows: none from above, or while you're inside a loop.
const skyAlpha = () => (1 - ss()) * Math.max(0, Math.min(1, 1 - (cam.s - 1) * 1.6)) * (S.ses ? 0.4 : 1);
function frame(d) {
  burnFrame(d);
  sky.draw(d, skyAlpha());
}
function burnFrame(d) {
  travel(d);
  const tv = up ? 1 : 0;
  vw = still ? tv : Math.abs(tv - vw) < 0.004 ? tv : vw + (tv - vw) * Math.min(1, d * 3.4);
  if (Math.abs(vel) > 4 && up && !drag) {
    scr += vel * d;
    vel *= Math.exp(-d * 3.5);
  }
  if (glide && vw > 0.85) {
    const v = Math.min(H * 0.3, 50 + Math.abs(scr) * 1.3);
    scr += v * d;
    if (scr >= 0) {
      scr = 0;
      glide = false;
      surge = Math.max(surge, 0.25);
      wave = uAt(H * 0.9);
    }
  }
  scr = Math.max(-PH, Math.min(maxScr(), scr));
  where();
  const pe = $('past');
  pe.style.visibility = vw > 0.5 && !focus ? 'visible' : 'hidden';
  pe.style.opacity = Math.max(0, vw * 2 - 1);
  pe.style.transform = `translateY(${todayY()}px)`;
  hz = hz0() - H * 1.5 * ss();
  aimEye(d);
  layout(d);
  bkNow = flat01() > 0.002 ? behind() : null;
  standAll();
  const f = flow();
  fl = still ? f : fl + (f - fl) * Math.min(1, d * 1.8);
  ch = still ? channel() : ch + (channel() - ch) * Math.min(1, d * 1.4);
  surge *= Math.exp(-d * 1.25);
  if (wave > 0) {
    wave += d * (7 + wave * 0.9);
    if (wave > 90) wave = -9;
  }
  let tx = 0,
    ty = 0,
    ts = 1;
  const fa = focus && A.get(focus);
  if (fa && fa.R) {
    ts = Math.min(W * 0.5, H * 0.33, 330) / fa.R;
    tx = W / 2 - fa.x * ts;
    ty = H * 0.475 - fa.y * ts;
  }
  if (still) {
    cam.x = tx;
    cam.y = ty;
    cam.s = ts;
  } else {
    const e = Math.min(1, d * 4.2),
      cx = (W / 2 - cam.x) / cam.s,
      cy = (H / 2 - cam.y) / cam.s,
      gx = (W / 2 - tx) / ts,
      gy = (H / 2 - ty) / ts;
    cam.s *= Math.pow(ts / cam.s, e);
    const nx = cx + (gx - cx) * Math.min(1, e * 1.5),
      ny = cy + (gy - cy) * Math.min(1, e * 1.5);
    cam.x = W / 2 - nx * cam.s;
    cam.y = H / 2 - ny * cam.s;
  }
  nV = 0;
  const bk = warp && bkNow;
  const bedA = (1 - ss()) * Math.max(0, Math.min(1, 1 + adv));
  if (bedA > 0.02) {
    const bd = [];
    for (let i = 0; i <= 90; i++) {
      const p = i / 90,
        y = hz + (H * 1.06 - hz) * Math.pow(p, 1.35);
      bd.push([mid(y), y, cw(y) * 1.3 + 1.5, uAt(y)]);
    }
    pj = bk ? ground : null;
    ribbon(bk ? allRound(bd, bk, () => bk.c() * 1.3) : bd, 3, Math.min(1, fl / ch), bedA, 4.7);
    pj = null;
  }
  const rv = [];
  for (let i = 0; i <= 110; i++) {
    const p = i / 110,
      y = hz + (H * 1.06 - hz) * Math.pow(p, 1.35);
    rv.push([mid(y), y, rw(y), uAt(y), 0, 0.9 + 0.34 * beat(uAt(y))]);
  }
  const order = top5().reverse(),
    dist = (o) => A.get(o.id)?.t?.d ?? 0;
  if (bkNow) order.sort((a, b) => dist(b) - dist(a));
  for (const o of order) paintTree(o, 0);
  for (const [, a] of A) {
    if (a.gulp) a.gulp = Math.max(0, a.gulp - d * 1.3);
    if (a.die && a.into) swallow(a, d);
    else if (a.die) {
      a.k -= d * 1.5;
      stand(a, a.root);
      pj = a.t ? a.t.at : null;
      if (a.k > 0 && !a.off)
        curl(
          a.root && a.t ? a.t.E : a.E,
          a.D,
          [a.x + (mid(a.y) - a.x) * (1 - a.k) * 0.8, a.y],
          a.R * (0.4 + 0.6 * a.k),
          -a.g,
          a.k,
          0,
          a.seed,
          1.4,
        );
    }
  }
  pj = null;
  paintRings(d);
  for (const [id, a] of A) if (a.die && a.k <= 0) A.delete(id);
  if (!up && !focus && vw < 0.3)
    for (const p of PR) {
      const y = rideAt(p.i - adv);
      if (warp && y > Y1()) {
        const g = behindAt(p, bk);
        if (-g.y < -24) continue;
        pj = ground;
        pastFlame(p, g.y, g.u, bk.x, bk.w);
      } else if (adv < 0 && y > hz0() + 6 && y < H + 120) {
        pj = warp ? carry : null;
        pastFlame(p, y, U * Math.min(1.5, (y - hz0()) / (SL[0] * H - hz0())), mid, rw);
      }
    }
  pj = null;
  if (vw > 0.3 && !focus)
    for (const p of PA) {
      const y = todayY() + p.y;
      if (p.h || y < -80 || y > H + 80) continue;
      const m = mid(y),
        q = [],
        a = [m + p.g * U * 0.135, y + 2],
        b = [m + p.g * U * 0.06, y + 6],
        c = [mid(y - 26) + p.g * 6, y - 4],
        e = [mid(y - 46), y - 46],
        sz = U * (0.011 + 0.006 * Math.sqrt(p.w));
      for (let i = 0; i <= 16; i++) {
        const f = i / 16,
          z = bez(a, b, c, e, f);
        q.push([z[0], z[1], sz * (0.35 + 1.1 * f) * Math.min(1, 0.1 + f * 5), f * 3]);
      }
      ribbon(q, 0, 0, 1, p.y * 0.13);
      dot(a[0], a[1], sz * 2.6, 0, ss());
    }
  pj = bk ? ground : null;
  ribbon(bk ? allRound(rv, bk, bk.w, true) : rv, 0.2, 0, 1.02 + surge * 0.35, 1.3);
  if (S.look !== 'wire' && S.look !== 'water') {
    if (bk)
      for (let j = 0; j < 16; j++) {
        const f = (j / 16 + T * 0.05) % 1;
        tongue(j + 3, f, -bk.z1 + 13 * (1 - f), 1.1, bk.x, bk.w);
      }
    pj = bk ? carry : null;
    lick(d);
  }
  pj = null;
  for (const [, a] of A)
    if (a.o > 0.3 && !still && Math.random() < a.o * d * 5 && a.sx != null && !a.off && sparks.length < 160) {
      const n = Math.random() * 6.28;
      sparks.push({
        x: a.sx + Math.cos(n) * a.sR,
        y: a.sy + Math.sin(n) * a.sR,
        vx: (Math.random() - 0.5) * a.sR * 0.5,
        vy: -a.sR * (0.4 + Math.random() * 0.5),
        l: 1,
        r: a.sR * 0.07,
        o: a.o,
        f: 0,
      });
    }
  for (let i = sparks.length - 1; i >= 0; i--) {
    const p = sparks[i];
    p.l -= d * (p.f ? 0.8 : 0.9);
    if (p.l <= 0) {
      sparks.splice(i, 1);
      continue;
    }
    if (p.into) {
      // Circling down inside the bigger loop, faster the closer it gets.
      const q = p.into;
      p.n -= q.g * d * (1.6 + 1.1 / (p.m + 0.14));
      p.m *= Math.exp(-d * p.v);
      const x = q.x + Math.cos(p.n) * p.m * q.R,
        y = q.y + Math.sin(p.n) * p.m * q.R,
        s = q.off ? null : q.t ? q.t.at(x, y) : [x, y];
      if (s) dot(s[0], s[1], q.R * p.r * (0.4 + p.m), 0, Math.min(1, p.l * 2) * Math.min(1, p.m / 0.06));
      continue;
    }
    if (p.f) {
      const [tx, ty] = land(p.ty);
      p.vx += ((tx - p.x) * 7 - p.vx * 2.4) * d;
      p.vy += ((ty - p.y) * 7 - p.vy * 2.4) * d;
    }
    p.x += p.vx * d;
    p.y += p.vy * d;
    dot(p.x, p.y, p.r * 2, p.o, p.l);
  }
  gl.disable(gl.BLEND);
  const u = (p, n) => ((p.u ??= {})[n] ??= gl.getUniformLocation(p, n)),
    R = cv.width / W;
  gl.useProgram(B);
  gl.uniform1f(u(B, 't'), T + adv * 0.5);
  gl.uniform2f(u(B, 'r'), cv.width, cv.height);
  const g = eye.uniforms,
    LK = S.look === 'water' ? 1 : S.look === 'wire' ? 2 : 0,
    // The glow where the river meets the horizon, ahead or behind.
    on1 = eye.see(0, 1e6),
    on2 = on1 || eye.see(0, -1e6);
  gl.uniform1f(u(B, 'hz'), (warp ? eye.horizon : hz) * R);
  gl.uniform1f(u(B, 'h0'), hz * R);
  gl.uniform1f(u(B, 'f'), g.f * R);
  gl.uniform4f(u(B, 'o'), g.X, g.Z, g.up, warp ? eye.tilt : 0);
  gl.uniform4f(u(B, 'a'), g.st, g.ct, g.sp, g.cp);
  gl.uniform1f(u(B, 'pan'), eye.turn);
  gl.uniform1f(u(B, 'lk'), LK);
  gl.uniform3fv(u(B, 'cN'), TH.flame[2]);
  gl.uniform1f(u(B, 'mx'), (on2 ? Math.max(-9e3, Math.min(9e3, on2[0])) : 9e3) * R);
  gl.uniform1f(u(B, 'E'), (fl + surge) * (0.88 + 0.3 * breath()) * (on1 ? 1 : 0.6));
  gl.uniform1f(u(B, 'lt'), +TH.light);
  for (const [n, c] of [
    ['cT', 'top'],
    ['cL', 'low'],
    ['cG', 'ground'],
    ['cS', 'swell'],
    ['cW', 'glow'],
  ])
    gl.uniform3fv(u(B, n), TH[c]);
  gl.uniform3f(u(B, 'cam'), cam.x * R, cam.y * R, cam.s);
  quad(B);
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, D.subarray(0, nV * 8), gl.DYNAMIC_DRAW);
  const fire = () => {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(P);
    gl.bindBuffer(gl.ARRAY_BUFFER, buf);
    [
      ['p', 2, 0],
      ['uv', 2, 8],
      ['k', 4, 16],
    ].forEach(([n, c, o]) => {
      const l = gl.getAttribLocation(P, n);
      gl.enableVertexAttribArray(l);
      gl.vertexAttribPointer(l, c, gl.FLOAT, false, 32, o);
    });
    gl.uniform1f(u(P, 't'), T);
    gl.uniform1f(u(P, 'wave'), wave);
    gl.uniform1f(u(P, 'lt'), +TH.light);
    gl.uniform1f(u(P, 'lk'), LK);
    gl.uniform3fv(u(P, 'gd'), TH.ground);
    gl.uniform3fv(u(P, 'rf'), TH.flame.flat());
    gl.uniform3fv(u(P, 'rm'), TH.mid.flat());
    gl.uniform3fv(u(P, 'rl'), TH.late.flat());
    gl.uniform2f(u(P, 'r'), W, H);
    gl.uniform3f(u(P, 'cam'), cam.x, cam.y, cam.s);
    gl.drawArrays(gl.TRIANGLES, 0, nV);
  };
  fire();
  gl.viewport(0, 0, fw, fh);
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb[0].f);
  gl.clearColor(0, 0, 0, 0);
  gl.clear(gl.COLOR_BUFFER_BIT);
  fire();
  gl.disable(gl.BLEND);
  gl.useProgram(Q);
  for (const [i, x, y] of [
    [1, 1, 0],
    [0, 0, 1],
    [1, 2.2, 0],
    [0, 0, 2.2],
  ]) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, fb[i].f);
    gl.bindTexture(gl.TEXTURE_2D, fb[1 - i].t);
    gl.uniform2f(u(Q, 'd'), x / fw, y / fh);
    quad(Q);
  }
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.viewport(0, 0, cv.width, cv.height);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE);
  gl.useProgram(C);
  gl.bindTexture(gl.TEXTURE_2D, fb[0].t);
  gl.uniform1f(
    u(C, 'm'),
    TH.light ? 0 : (0.31 + 0.12 * breath() + surge * 0.3) * (LK === 1 ? 0.4 : LK ? 0.8 : 1),
  );
  quad(C);
  place();
  placeBack();
}
/* ---------- labels and touch ---------- */
const shown = () => {
  const f = focus && find(focus);
  return f ? kids(f.o) : top5();
};
function place() {
  for (const b of $('loops').children) {
    const a = A.get(+b.dataset.id);
    if (!a || a.x == null) continue;
    if (a.off || a.sx == null) {
      b.style.visibility = 'hidden';
      continue;
    }
    const r = Math.max(22, a.sR * cam.s * 1.08),
      x = a.sx * cam.s + cam.x,
      y = a.sy * cam.s + cam.y;
    b.style.zIndex = a.t ? Math.round(900 / (a.t.d + 1)) : '';
    // On the ground a loop is flatter than it is wide, and its name sits just below.
    const rv = Math.max(22, (a.sV ?? a.sR) * cam.s * 1.08);
    b.style.width = r * 2 + 'px';
    b.style.height = rv * 2 + 'px';
    b.style.transform = `translate(${x - r}px,${y - rv}px)`;
    const s = b.firstChild,
      left = a.t ? a.sx < (a.t.at(a.t.E[0] ?? a.x, a.y)?.[0] ?? a.sx) : a.n % 2 === 1,
      // Beside it, on the side away from the river. With no room there, it goes below.
      sd = !up && !focus && a.i - adv > 1.5 && (left ? x - r : W - x - r) > 76;
    b.classList.toggle('sd', sd);
    b.classList.toggle('lf', sd && left);
    b.style.visibility =
      y - r > H || y + r < 0 || x - r > W || x + r < 0 || (!up && !focus && a.i - adv > 4.7)
        ? 'hidden'
        : 'visible';
    s.style.opacity = !up && !focus ? Math.max(0, Math.min(1, (4.6 - (a.i - adv)) * 2.5)) : 1;
    s.style.maxWidth = sd
      ? Math.min(150, Math.max(60, (b.classList.contains('lf') ? x - r : W - x - r) - 14)) + 'px'
      : '';
    const half = s.offsetWidth / 2,
      sh = Math.max(0, half + 8 - x) - Math.max(0, x + half + 8 - W);
    s.style.marginLeft = sd ? 0 : sh + 'px';
  }
}
const reps = () => S.t.filter((o) => o.s === 'open' && o.rep);
function strip() {
  const d = day(),
    a = reps().filter((o) => repOn(o, d)),
    k = a.filter((o) => o.on === d).length;
  $('rep').setAttribute(
    'aria-label',
    'Repeating loops' + (a.length ? ', ' + k + ' of ' + a.length + ' done today' : ''),
  );
  $('repn').textContent = a.length
    ? 'Repeating loops, ' + k + ' of ' + a.length + ' done'
    : 'Repeating loops';
  $('rring').style.setProperty('--p', a.length ? (k / a.length) * 100 + '%' : '0%');
  $('en').hidden = $('up').hidden = !!focus;
  $('up').setAttribute('aria-pressed', up);
  $('up').title = up ? 'Back to the ride' : 'Rise up (L for the list)';
  $('up').setAttribute('aria-label', 'Rise up');
  $('calo').hidden = !!focus;
  $('cald').textContent = new Date(day() * DAY).getUTCDate();
  const cal = S.cals.length ? 'Calendar: ' + calText(day()) : 'Calendar';
  $('calo').title = cal + ' (M)';
  $('calo').setAttribute('aria-label', cal);
  $('calo').style.setProperty('--b', Math.min(1, busy() / 480));
  $('stage').classList.toggle('up', up && !focus);
  enUI(wayBack());
  sesUI();
}
function daily(o) {
  const d = day(),
    was = o.on === d;
  if (was) o.on = o.pv ?? null;
  else {
    o.pv = o.on ?? null;
    o.on = d;
  }
  S.hist[d] = Math.max(0, (S.hist[d] || 0) + (was ? -1 : 1));
  S.gain = Math.max(0, Math.min(0.4, S.gain + (was ? -0.02 : 0.02)));
  if (!was) {
    surge = Math.min(0.7, surge + 0.13);
    if (!still) wave = 3.2;
  }
  save();
  render();
}
// Each day's room and fire, kept so the week can be looked back on.
function note() {
  const d = day(),
    v = [Math.round(channel() * 100), Math.round(Math.min(flow(), channel()) * 100)],
    was = S.days?.[d];
  if (!mood() || (was && was[0] === v[0] && was[1] === v[1])) return;
  S.days = Object.fromEntries([...Object.entries(S.days || {}).filter(([k]) => +k !== d), [d, v]].slice(-60));
  stash();
}
function render() {
  note();
  strip();
  sky.sync();
  const f = focus && find(focus);
  if (focus && !f) focus = null;
  const now = document.activeElement?.dataset?.id;
  $('loops').textContent = '';
  shown().forEach((o, i) => {
    const b = document.createElement('button');
    b.className = 'lp' + (late(o) ? ' od' : '') + (!f && i > 1 && !up ? ' sd' + (i % 2 ? ' lf' : '') : '');
    b.dataset.id = o.id;
    const s = document.createElement('span');
    s.textContent = o.n;
    const m = meta(o);
    if (m) {
      const k = document.createElement('small');
      k.textContent = m;
      if (late(o)) k.style.setProperty('--o', Math.round(40 + 60 * Math.min(1, late(o) / 7)) + '%');
      s.append(k);
    }
    b.append(s);
    hold(b, o);
    $('loops').append(b);
    if (String(o.id) === now) b.focus({ preventScroll: true });
  });
  // When the loop you were on is gone, move to the next one instead of losing your place.
  if (now && document.activeElement === document.body) $('loops').firstChild?.focus({ preventScroll: true });
  $('ttl').textContent = f ? f.o.n : S.off ? fmt(day()) : 'Today';
  $('back').hidden = !f;
  $('back').textContent = 'Back';
  const r = roots(),
    ov = r.filter((o) => od(o) > 0).length,
    more = r.length - top5().length;
  $('sub').textContent = f
    ? [dueText(f.o), f.o.note].filter(Boolean).join('. ') || kids(f.o).length + ' open inside'
    : !r.length
      ? 'Nothing is pulling on you.'
      : [
          S.smp ? 'Sample loops' : r.length + ' open',
          ov ? ov + ' overdue' : '',
          !up && more > 0 ? more + (mood() === 1 ? ' waiting quietly' : ' more ahead') : '',
        ]
          .filter(Boolean)
          .join(', ');
  sortUI();
  tip();
  backupUI();
  $('none').hidden = !!r.length || up || !!focus || !!S.ses || !S.about;
  past();
  rideBack();
  seen = '';
  seenR = '';
  where();
  whereRide();
  if (still && gl) frame(0.016);
}
// After a hold closes a loop, the next one slides in under the finger. Lifting off
// mustn't count as a tap on that one.
let spent = false;
for (const n of ['pointerup', 'pointercancel'])
  addEventListener(n, () => spent && setTimeout(() => (spent = false), 400), true);
function hold(b, o) {
  let t0 = 0,
    raf = 0,
    fired = false;
  const leaf = !kids(o).length,
    end = () => {
      cancelAnimationFrame(raf);
      t0 = 0;
      const a = A.get(o.id);
      if (a) a.hold = 0;
    };
  b.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    fired = false;
    if (!leaf || e.button || pts.size > 1) return;
    stopHold = end;
    t0 = performance.now();
    const step = () => {
      const k = (performance.now() - t0) / 700,
        a = A.get(o.id);
      if (a) a.hold = Math.max(0, Math.min(1, k * 1.25 - 0.25));
      if (k >= 1) {
        fired = spent = true;
        learn('hold');
        navigator.vibrate?.(18);
        end();
        close(o);
        return;
      }
      raf = requestAnimationFrame(step);
    };
    raf = requestAnimationFrame(step);
  });
  for (const n of ['pointerup', 'pointerleave', 'pointercancel']) b.addEventListener(n, end);
  b.addEventListener('contextmenu', (e) => e.preventDefault());
  b.addEventListener('click', () => {
    if (fired || spent) return;
    if (leaf) open(o);
    else {
      focus = o.id;
      render();
    }
  });
}
function burst(o, w) {
  const a = A.get(o.id);
  if (!a || a.x == null) return;
  a.die = true;
  a.seed = (o.id * 1.7) % 9;
  if (still) {
    A.delete(o.id);
    return;
  }
  const pa = find(o.id)?.p,
    into = pa && A.get(pa.id);
  if (into && into.x != null && a.rx != null) {
    a.into = into;
    for (let i = 0; i < 16 + w * 8 && sparks.length < 220; i++) {
      const n = Math.random() * 6.28,
        x = a.rx + Math.cos(n) * a.rR,
        y = a.ry + Math.sin(n) * a.rR;
      sparks.push({
        into,
        n: Math.atan2(y, x),
        m: Math.hypot(x, y),
        v: 1.1 + Math.random() * 1.5,
        l: 1.1 + Math.random() * 0.3,
        r: 0.05 + Math.random() * 0.05,
      });
    }
    return;
  }
  if (w) for (const k of [0, -0.16, -0.34]) rings.push({ x: a.x, y: a.y, R: a.R, t: a.t, l: k, long: 1.7 });
  for (let i = 0; i < 14 + w * 10 && sparks.length < 220; i++) {
    const n = Math.random() * 6.28,
      v = a.R * (0.8 + Math.random());
    sparks.push({
      x: a.x + Math.cos(n) * a.R,
      y: a.y + Math.sin(n) * a.R,
      vx: Math.cos(n) * v,
      vy: Math.sin(n) * v,
      l: 1,
      r: Math.max(1.6, a.R * 0.08),
      o: 0,
      f: 1,
      ty: a.y + a.R * 0.6,
    });
  }
}
function change(msg, fn) {
  undoS = JSON.stringify(S);
  fn();
  save();
  render();
  toast(msg, true);
}
let act = null;
// Lets a popup go by itself, but not while someone is on it.
function leave(el, ms, then) {
  clearTimeout(el.t1);
  clearTimeout(el.t2);
  el.classList.remove('fade');
  el.t1 = setTimeout(() => {
    if (el.matches(':hover, :focus-within') && matchMedia('(hover: hover)').matches)
      return leave(el, 2000, then);
    if (el.contains(document.activeElement) && document.activeElement.matches(':focus-visible'))
      return leave(el, 2000, then);
    el.classList.add('fade');
    el.t2 = setTimeout(() => {
      el.hidden = true;
      el.classList.remove('fade');
      then?.();
    }, 900);
  }, ms);
}
// For screen readers. It's always on the page, because one that appears with its
// words already in it often isn't read out.
function tell(m) {
  $('live').textContent = '';
  setTimeout(() => ($('live').textContent = m), 60);
}
// u: true offers Undo. Or pass [label, function] for another action.
function toast(m, u) {
  act = Array.isArray(u) ? u[1] : null;
  $('tmsg').textContent = m;
  tell(m);
  $('undo').hidden = !u;
  $('undo').textContent = act ? u[0] : 'Undo';
  $('toast').hidden = false;
  leave($('toast'), u ? 6000 : 3500);
}
function close(o) {
  const w = 1 + o.c.length * 0.7,
    f = find(o.id);
  if (!f) return;
  burst(o, w);
  // Only a loop on the river itself sends its current straight back to it.
  if (!f.p) {
    surge = Math.min(0.95, surge + 0.34 + 0.1 * w);
    if (!still) wave = 3.2;
    play('close', w);
  } else play('swallow');
  const rest = f.p ? kids(f.p).length - 1 : 0;
  const lit =
    (o.star && S.sky.s.some((x) => x.id === o.star)) || (o.con && S.sky.g.some((x) => x.id === o.con));
  const m = lit
    ? 'Closed. Its star is lit.'
    : f.p
      ? 'Closed. ' + rest + ' left inside ' + f.p.n + '.'
      : 'Closed. That energy is back in your river.';
  change(m, () => {
    o.s = 'done';
    o.done = day();
    o.w = w;
    S.gain = Math.min(0.4, S.gain + 0.025 * w);
    S.unsaved = (S.unsaved || 0) + 1;
  });
  milestone();
  if (f.p && !kids(f.p).length) {
    const id = f.p.id,
      // Stay to watch it go down before stepping back out.
      out = () => {
        const p = find(id);
        if (focus !== id || !p || kids(p.o).length) return;
        focus = p.p ? p.p.id : null;
        render();
      };
    if (still) out();
    else setTimeout(out, 1500);
    toast('Everything inside is closed. Hold ' + f.p.n.toLowerCase() + ' to close it too.', true);
  }
}
// Back up when there's something worth keeping, not on a timer.
let mt;
function milestone() {
  const n = S.unsaved;
  if (S.smp || (n !== 10 && n % 25)) return;
  clearTimeout(mt);
  mt = setTimeout(() => {
    if (!S.ses && S.unsaved === n && !document.querySelector('dialog[open]'))
      toast(n + ' loops closed since your last backup.', ['Back up', () => $('xj').onclick()]);
  }, 6500);
}
function park(o, v, when) {
  const f = find(o.id);
  burst(o, 0);
  if (focus === o.id) focus = f.p ? f.p.id : null;
  change('Parked until ' + (when || fmt(v)) + '. It stops drawing from you.', () => {
    o.s = 'parked';
    o.wake = v;
    o.when = when || null;
    o.pk = day();
    if (v != null && o.due != null && o.due < v) o.due = v;
  });
}
function letGo(o) {
  const f = find(o.id);
  burst(o, 0);
  if (focus === o.id) focus = f.p ? f.p.id : null;
  change('Let go. It no longer needs you.', () => {
    o.s = 'gone';
  });
}
/* ---------- the past: closed loops downstream of today ---------- */
let PA = [],
  DS = [],
  PH = 0,
  PT = 1,
  PR = [],
  PD = [],
  PB = 0;
function closedOn() {
  const m = {};
  walk(S.t, (o, p) => {
    if (o.s === 'done' && o.done != null)
      (m[o.done] ??= []).push({ n: o.n, p: p?.n, w: o.w || 1 + o.c.length * 0.7 });
  });
  return m;
}
function past() {
  const d = day(),
    m = closedOn(),
    days = [
      ...new Set(
        [
          ...Object.keys(m),
          ...Object.keys(S.hist).filter((k) => S.hist[k] > 0),
          ...S.log.map((l) => l.d),
        ].map(Number),
      ),
    ]
      .filter((k) => k <= d && k > d - 60)
      .sort((a, b) => b - a),
    box = $('past');
  box.textContent = '';
  PA = [];
  DS = [];
  let y = 0;
  box.style.setProperty('--o', Math.round(U * 0.15) + 'px');
  if (days[0] !== d) days.unshift(d);
  for (const k of days) {
    const it = m[k] || [],
      rp = S.hist[k] || 0,
      ls = S.log.filter((l) => l.d === k),
      mn = ls.reduce((a, l) => a + (l.m || 0), 0),
      h = document.createElement('h2'),
      sm = document.createElement('small');
    h.textContent = k === d ? 'Today' : k === d - 1 ? 'Yesterday' : fmt(k);
    if (k === d) h.className = 'now';
    const t =
      [
        it.length ? it.length + ' closed' : '',
        rp ? rp + ' repeating done' : '',
        mn ? mn + ' min focused' : '',
        ls.some((l) => l.v === 3) ? 'got lost in it' : '',
      ]
        .filter(Boolean)
        .join(', ') || (k === d ? 'Nothing closed yet' : '');
    sm.textContent = t;
    h.append(sm);
    h.style.top = y + 'px';
    box.append(h);
    DS.push({ y, k, t });
    PA.push({ y: y + 20, w: rp * 0.3 + (ls.some((l) => l.v === 3) ? 1 : 0), h: 1 });
    y += 62;
    it.forEach((o, i) => {
      const e = document.createElement('span');
      e.className = i % 2 ? 'r' : 'l';
      e.textContent = o.n;
      e.style.top = y + 'px';
      box.append(e);
      PA.push({ y: y + 10, w: o.w, g: i % 2 ? 1 : -1 });
      y += 44;
    });
    y += 22;
  }
  PT = PA.reduce((a, p) => a + p.w, 0);
  PH = days.length > 1 || PA.some((p) => p.w) ? Math.max(0, y - H * 0.14) : 0;
}
const todayY = () => H * 0.68 + Math.max(92, U * 0.3) + scr;
const fuel = (w) => {
  if (!PT) return 1;
  let a = 0;
  for (const p of PA) a += p.w * Math.max(0, Math.min(1, (p.y - w) / 90 + 0.5));
  return 0.42 + (0.58 * a) / PT;
};
function rideBack() {
  const d = day(),
    m = closedOn(),
    box = $('back2');
  box.textContent = '';
  PR = [];
  PD = [];
  let c = -0.95,
    g = 1,
    tot = 0;
  for (const h of DS) {
    const el = document.createElement('div'),
      sm = document.createElement('small');
    el.className = 'dy';
    el.textContent = h.k === d ? 'Earlier today' : h.k === d - 1 ? 'Yesterday' : fmt(h.k);
    const it = m[h.k] || [];
    sm.textContent = it.length ? it.length + ' closed' : h.t;
    el.append(sm);
    if (h.k === d && !it.length && !S.hist[d]) continue;
    box.append(el);
    PD.push({ i: c, k: h.k, t: h.t, el });
    tot += (S.hist[h.k] || 0) * 0.3;
    c -= it.length ? 0.5 : 0.75;
    for (const o of it) {
      const e = document.createElement('div');
      e.className = 'it2';
      e.textContent = o.n;
      box.append(e);
      g = -g;
      PR.push({ i: c, w: o.w, g, el: e });
      tot += o.w;
      c -= 0.62;
    }
    c -= 0.2;
  }
  PB = PD.length ? Math.min(0, PR.at(-1)?.i ?? PD.at(-1).i) : 0;
  let a = tot;
  for (const p of PR) {
    a -= p.w;
    p.f = 0.45 + (0.55 * Math.max(0, a)) / (tot || 1);
  }
  box.style.visibility = 'hidden';
}
let FK = [];
const fuelRide = (y) => {
  if (!FK.length) return 1;
  if (y >= FK[0][0]) return FK[0][1];
  for (let i = 1; i < FK.length; i++)
    if (y >= FK[i][0]) {
      const a = FK[i],
        b = FK[i - 1];
      return a[1] + ((b[1] - a[1]) * (y - a[0])) / (b[0] - a[0] || 1);
    }
  return 1;
};
function placeBack() {
  const box = $('back2'),
    on = !up && !focus && vw < 0.3 && (adv < -0.02 || Math.abs(eye.turn) > 1);
  box.style.visibility = on ? 'visible' : 'hidden';
  if (!on) return;
  const bk = warp && behind();
  for (const p of PD) {
    const y = rideAt(p.i - adv),
      q = (y - hz0()) / (SL[0] * H - hz0()),
      hide = q < 0.3 || y > H || Math.abs(eye.turn) > 0.5;
    p.el.style.opacity = Math.max(0, Math.min(1, (q - 0.3) * 5));
    p.el.style.display = hide ? 'none' : 'block';
    if (!hide) p.el.style.transform = `translateY(${land(y)[1]}px)`;
  }
  for (const p of PR) {
    const y = rideAt(p.i - adv),
      q = (y - hz0()) / (SL[0] * H - hz0()),
      far = warp && y > Y1(),
      g = far && behindAt(p, bk),
      at = far
        ? eye.see(g.x, -g.y)
        : adv < 0 && q > 0.22 && y < H + 30
          ? (warp ? carry : (a, b) => [a, b])(mid(y) + p.g * (rw(y) + U * 0.1 * q), y)
          : null,
      show = far ? at && Math.min(1, (6.5 - at[2]) * 0.8) : Math.min(1, (q - 0.22) * 6);
    if (!at || show <= 0 || at[0] < 0 || at[0] > W || at[1] < 0 || at[1] > H + 30) {
      p.el.style.display = 'none';
      continue;
    }
    // Names go on the outside of the river, whichever way you face.
    const mx = far ? eye.see(bk.x(g.y), -g.y)?.[0] : land(y)[0],
      rt = mx == null ? p.g > 0 : at[0] >= mx,
      x = at[0] + (rt ? 14 : -14);
    p.el.style.display = 'block';
    p.el.style.opacity = show;
    p.el.style.textAlign = rt ? 'left' : 'right';
    p.el.style.transform = `translate(${x}px,${at[1]}px) translate(${rt ? 0 : -100}%,-50%)`;
    p.el.style.maxWidth = Math.max(70, Math.min(150, (rt ? W - x : x) - 12)) + 'px';
  }
}
let seenR = '';
function whereRide() {
  if (up || focus || S.ses) return;
  let h = null;
  if (adv < -0.6) for (const p of PD) if (p.i >= adv - 0.55) h = p;
  const k = h ? h.k + '' : 'now';
  if (k === seenR) return;
  const was = seenR;
  seenR = k;
  if (h) {
    $('ttl').textContent = h.k === day() ? 'Today' : fmt(h.k);
    $('sub').textContent = h.t;
  } else if (was && was !== 'now') render();
}
function week() {
  const d = day(),
    m = closedOn(),
    c = (a, b) => {
      let n = 0;
      for (let k = a; k <= b; k++) n += (m[k] || []).length;
      return n;
    },
    x = c(d - 6, d),
    y = c(d - 13, d - 7);
  return x + ' closed this week' + (y ? ', ' + y + ' the week before' : '');
}
let seen = '';
function where() {
  if (!up || lens || focus || !DS.length) return;
  const w = H * 0.5 - todayY();
  let k = null;
  if (w > -40) for (const x of DS) if (x.y <= w + 40) k = x;
  const key = k ? k.k + '' : 'now';
  if (key === seen) return;
  seen = key;
  const back = !!k && k.k !== day();
  $('ttl').textContent = k ? (back ? fmt(k.k) : 'Today') : S.off ? fmt(day()) : 'Today';
  $('sub').textContent = back ? k.t : week();
  enUI(back ? 'To today' : '');
}
/* ---------- rise up, sorted by what each loop needs ---------- */
let lens = false;
const more = new Set();
// Ideas nobody has looked at for a month, oldest first. The sky shouldn't become an attic.
const quiet = () => {
  const t = Date.now() - 30 * DAY,
    last = (s) => Math.max(s.at || 0, s.seen || 0);
  return S.sky.s
    .filter((s) => (s.k === 'idea' || s.k === 'link') && last(s) && last(s) < t && sky.state(s) === 'idea')
    .sort((x, y) => last(x) - last(y));
};
function needs() {
  const d = day(),
    g = { late: [], note: [], soon: [], rest: [], wait: [], old: quiet().map((s) => [s, null]) };
  walk(S.t, (o, p) => {
    if (o.rep || (p && !alive(o))) return;
    if (o.s === 'parked') g.wait.push([o, p]);
    if (o.s !== 'open') return;
    if (late(o)) g.late.push([o, p]);
    else if (!(o.note || '').trim() && (o.min || o.c.some((k) => k.s === 'done'))) g.note.push([o, p]);
    else if (o.due != null && o.due <= d + 7) g.soon.push([o, p]);
    else if (!p) g.rest.push([o, p]);
  });
  g.late.sort((a, b) => a[0].due - b[0].due);
  g.soon.sort((a, b) => a[0].due - b[0].due);
  g.wait.sort((a, b) => (a[0].wake ?? 1e9) - (b[0].wake ?? 1e9));
  return g;
}
function sortUI() {
  const on = up && !focus && !S.ses,
    box = $('sort');
  $('lens').hidden = !on;
  $('stage').classList.toggle('sorted', on && lens);
  box.hidden = !(on && lens);
  $('lr').setAttribute('aria-pressed', !lens);
  $('ls').setAttribute('aria-pressed', lens);
  if (box.hidden) return;
  const g = needs(),
    d = day(),
    top = box.scrollTop,
    edit = (o, id) => {
      open(o);
      $(id).scrollIntoView({ block: 'center' });
      $(id).focus();
    };
  box.textContent = '';
  const en = document.createElement('p'),
    room = channel();
  en.className = 'enow';
  en.textContent =
    (mood() ? 'Energy today: ' + ['', 'low', 'okay', 'good'][mood()] + '. ' : '') +
    reading(room, flow() / room) +
    ' ' +
    trend();
  box.append(en);
  if (S.cals.length) {
    const b = document.createElement('button');
    b.className = 'pill calb';
    b.textContent = 'Calendar: ' + calText(d);
    b.onclick = () => calSheet(d);
    box.append(b);
  }
  for (const [k, title, hint, acts] of [
    [
      'late',
      'Past due',
      'Give it a new date, set it down or let it go.',
      (o) => [
        ['Tomorrow', () => change('Moved to tomorrow.', () => (o.due = d + 1))],
        ['Park', () => edit(o, 'wh')],
        ['Let it go', () => letGo(o)],
      ],
    ],
    [
      'note',
      'Started, with no note',
      'A line about where you left off makes it easy to pick up again.',
      (o) => [['Add a note', () => edit(o, 'nt')]],
    ],
    ['soon', 'Due this week', '', () => []],
    [
      'rest',
      'Open, nothing urgent',
      "Park what you won't get to soon.",
      (o) => [['Park', () => edit(o, 'wh')]],
    ],
    [
      'wait',
      'Parked',
      '',
      (o) => [
        [
          'Wake',
          () =>
            change('Awake again.', () => {
              o.s = 'open';
              o.when = null;
            }),
        ],
      ],
    ],
    [
      'old',
      'Ideas quiet for a month',
      'Take one on, let it go, or leave it. They never pull on you.',
      (s) => [
        ['Take it on', () => sky.toRiver({ s: s.id })],
        ['Let it go', () => change('Let go of ' + s.n + '.', () => sky.remove(s))],
      ],
    ],
  ]) {
    const a = g[k];
    if (!a.length) continue;
    const sec = document.createElement('section'),
      h = document.createElement('h2'),
      ul = document.createElement('ul');
    h.textContent = title + ', ' + a.length;
    sec.append(h);
    if (hint) {
      const p = document.createElement('p');
      p.textContent = hint;
      sec.append(p);
    }
    for (const [o, p] of more.has(k) ? a : a.slice(0, 5)) {
      const li = document.createElement('li'),
        b = document.createElement('button'),
        m = document.createElement('small'),
        r = document.createElement('div');
      li.className = 'need';
      b.className = 'nm';
      b.textContent = o.n;
      m.textContent = [
        p ? 'in ' + p.n.toLowerCase() : '',
        k === 'wait'
          ? o.wake != null
            ? 'wakes ' + fmt(o.wake)
            : 'when ' + (o.when || 'you wake it')
          : k === 'old'
            ? (S.sky.g.find((x) => x.id === o.g) || { n: '' }).n
            : meta(o),
      ]
        .filter(Boolean)
        .join(', ');
      if (k === 'late') m.className = 'od';
      if (m.textContent) b.append(m);
      b.onclick = () => (k === 'old' ? ideas.details(o.id) : open(o));
      r.className = 'row';
      for (const [t, f] of acts(o)) {
        const x = document.createElement('button');
        x.textContent = t;
        x.setAttribute('aria-label', t + ': ' + o.n);
        x.onclick = f;
        r.append(x);
      }
      li.append(b);
      if (r.children.length) li.append(r);
      ul.append(li);
    }
    sec.append(ul);
    if (a.length > 5 && !more.has(k)) {
      const r = document.createElement('div'),
        x = document.createElement('button');
      r.className = 'row';
      x.textContent = 'Show all ' + a.length;
      x.onclick = () => {
        more.add(k);
        sortUI();
      };
      r.append(x);
      sec.append(r);
    }
    box.append(sec);
  }
  const sk = document.createElement('section'),
    sh = document.createElement('h2'),
    sp = document.createElement('p'),
    sb = document.createElement('div');
  sh.textContent = 'Ideas, ' + S.sky.s.filter((x) => x.k === 'idea').length;
  sp.textContent = S.sky.g.map((x) => x.n).join(', ');
  sb.className = 'row';
  for (const [t, f] of [
    ['Open the sky', () => openSky()],
    ['Add an idea', () => ideas.capture()],
  ]) {
    const x = document.createElement('button');
    x.textContent = t;
    x.onclick = f;
    sb.append(x);
  }
  sk.append(sh, sp, sb);
  box.append(sk);
  if (box.querySelectorAll('section').length === 1) {
    const p = document.createElement('p');
    p.textContent = 'Nothing needs anything from you.';
    sk.before(p);
  }
  box.scrollTop = top;
}
const setLens = (v) => {
  lens = S.lens = v;
  save(false);
  render();
};
$('lr').onclick = () => setLens(false);
$('ls').onclick = () => setLens(true);
/* ---------- one small hint at a time, gone once you've done it ---------- */
function learn(k) {
  if (S.tips[k]) return;
  S.tips[k] = 1;
  stash();
  tip();
}
let tipNow = null;
function tip() {
  const r = roots(),
    ok = gl && S.about && mood() && !focus && !S.ses && r.length > 0;
  tipNow =
    !ok || (up && (lens || S.tips.key))
      ? null
      : up
        ? 'key'
        : !S.tips.hold && top5().some((o) => !kids(o).length)
          ? 'hold'
          : !S.tips.sky && S.sky.g.length
            ? 'sky'
            : !S.tips.adopt && S.tips.sky && S.sky.s.some((x) => x.k === 'idea' && sky.state(x) === 'idea')
              ? 'adopt'
              : !S.tips.drag && (r.length > limit() || PB < 0)
                ? 'drag'
                : !S.tips.look
                  ? 'look'
                  : !S.tips.rise && r.length >= 8
                    ? 'rise'
                    : null;
  // First of all, say why nothing's moving.
  const held = gl && S.about && !!mood() && !up && !focus && !S.ses && still && !S.motion;
  if (held) tipNow = 'motion';
  // Something set down with no date has nothing to bring it back, so ask now and then.
  stale = !held && ok && !up ? waiting() : null;
  if (stale) tipNow = 'parked';
  const eve = !tipNow && ok && !up && new Date().getHours() >= 18 && S.eve !== day() && closedOn()[day()];
  if (eve) tipNow = 'eve';
  $('hno').hidden = !held && !stale && !eve;
  $('hno').textContent = held ? 'Keep still' : stale ? 'Not yet' : 'Not tonight';
  $('hok').textContent = held ? 'Let it flow' : stale ? 'Look' : eve ? 'Look back' : 'Got it';
  inviting = tipNow === 'hold' ? top5().find((o) => !kids(o).length)?.id : null;
  // Each one shows once a visit, then fades. It comes back next time until it's learned.
  if (tipNow && dozed.has(tipNow)) tipNow = null;
  if (tipNow !== tipWas) {
    tipWas = tipNow;
    $('hint').classList.remove('fade');
    if (tipNow) {
      const k = tipNow;
      leave($('hint'), $('hno').hidden ? 8000 : 14000, () => {
        dozed.add(k);
        tipNow = tipWas = null;
      });
    } else {
      clearTimeout($('hint').t1);
      clearTimeout($('hint').t2);
    }
  }
  $('hint').hidden = !tipNow;
  if (tipNow)
    $('htxt').textContent = {
      motion: 'Your device asks for less motion, so the river is holding still.',
      hold: 'Press and hold a single loop to close it.',
      drag: "Drag down to see what's ahead, or up for what you've closed.",
      sky: 'Those are your ideas. Pinch one open to go in, or double-tap open sky to start one.',
      adopt: 'Ready to take an idea on? Drag its star down to the river.',
      eve: 'You closed ' + (eve ? eve.length : 0) + ' today. Want to look back before you stop?',
      parked: stale && 'Still waiting on ' + (stale.when || 'this') + '? ' + stale.n + ' is parked.',
      look: 'Drag sideways to look around. Drag the sky to look up or down.',
      rise: 'A lot going on? Tap the cloud, then List shows what each loop needs.',
      key: 'Bigger loops hold more inside. Spikes and a shifting color mean past due.',
    }[tipNow];
}
const dozed = new Set();
let tipWas = null;
let stale = null,
  inviting = null;
// The one parked longest without a date, once it has sat for three weeks.
function waiting() {
  const d = day();
  let w = null;
  walk(S.t, (o) => {
    if (o.s !== 'parked' || o.wake != null) return;
    o.pk ??= d;
    if (o.pk <= d - 21 && (!w || o.pk < w.pk)) w = o;
  });
  return w;
}
const asked = () => {
  const o = stale;
  o.pk = day();
  save(false);
  tip();
  return o;
};
$('hok').onclick = () =>
  tipNow === 'motion'
    ? chooseMotion('on')
    : tipNow === 'parked'
      ? open(asked())
      : tipNow === 'eve'
        ? lookBack()
        : learn(tipNow);
$('hno').onclick = () => {
  if (tipNow === 'parked') return asked();
  if (tipNow !== 'eve') return chooseMotion('off');
  S.eve = day();
  save(false);
  tip();
};
$('nimp').onclick = () => {
  settingsAt('impb');
};
$('nidea').onclick = () => ideas.ask();
$('nsmp').onclick = () => $('smp').onclick();
// The picture never scrolls. Bringing something in the list into view mustn't shove it.
$('stage').addEventListener('scroll', () => ($('stage').scrollTop = $('stage').scrollLeft = 0));
// A phone's browser goes back a page on a swipe from the edge. Here that's a look around.
$('stage').addEventListener(
  'touchstart',
  (e) => {
    const x = e.touches[0].clientX;
    if (e.cancelable && (x < 24 || x > innerWidth - 24) && !e.target.closest('button,a,input,textarea,video'))
      e.preventDefault();
  },
  { passive: false },
);
// iPhones zoom the whole page on a pinch. Here a pinch means rise up or come down.
for (const n of ['gesturestart', 'gesturechange'])
  $('stage').addEventListener(n, (e) => e.preventDefault(), { passive: false });
$('stage').addEventListener('touchmove', (e) => e.touches.length > 1 && e.preventDefault(), {
  passive: false,
});
/* ---------- rise up: button, pinch, drag ---------- */
let glide = false;
function rise(on) {
  if (up === on || S.ses) return;
  up = on;
  if (on) {
    learn('rise');
    lens = S.lens ?? (!gl || roots().length >= 15);
  }
  vel = 0;
  focus = null;
  render();
  scr = 0;
  if (on && !still && PH > 120) {
    scr = -Math.min(PH, H * 1.7);
    glide = true;
    seen = '';
    where();
  } else glide = false;
}
$('up').onclick = () => rise(!up);
let toNow = false,
  drag = null,
  moved = false,
  stopHold = null;
const pts = new Map(),
  stg = $('stage');
// Twice on the sky over the river writes an idea there.
let lastTap = { t: 0, x: 0, y: 0 };
function twiceAbove(e) {
  const r = stg.getBoundingClientRect(),
    x = e.clientX - r.left,
    y = e.clientY - r.top;
  if (
    e.button ||
    up ||
    focus ||
    S.ses ||
    sky.on ||
    y > eye.horizon - 6 ||
    e.target.closest?.('button,a,input,textarea')
  )
    return;
  const again = e.timeStamp - lastTap.t < 500 && Math.hypot(x - lastTap.x, y - lastTap.y) < 26;
  lastTap = { t: again ? 0 : e.timeStamp, x, y };
  if (again) ideas.write(sky.kindAt(x, y), x, y);
}
let squeeze = 0,
  squeezed = 0,
  calmUntil = 0;
// The loop with something inside it that's under, or close to, a spot on screen.
function loopAt(x, y, d = 1.7) {
  let best = null;
  for (const o of shown()) {
    const a = A.get(o.id);
    if (!a || a.off || a.sx == null || !kids(o).length) continue;
    const q = Math.hypot(
      (a.sx * cam.s + cam.x - x) / Math.max(36, a.sR * cam.s),
      (a.sy * cam.s + cam.y - y) / Math.max(30, (a.sV ?? a.sR) * cam.s),
    );
    if (q < d) [d, best] = [q, o];
  }
  return best;
}
stg.addEventListener(
  'pointerdown',
  (e) => {
    moved = false;
    if (e.target.closest('header,nav,#sbar,#toast,#hint,#sort,#lens,#skh,#skbar,#sknav,#quick') || sky.on)
      return;
    pts.set(e.pointerId, [e.clientX, e.clientY]);
    // One finger on a constellation belongs to it. Two anywhere are a pinch.
    if (pts.size === 1 && e.target.closest('#skyb .cn')) return;
    vel = 0;
    glide = false;
    if (pts.size === 2) {
      const [a, b] = [...pts.values()];
      drag = {
        pinch: Math.hypot(a[0] - b[0], a[1] - b[1]),
        x: (a[0] + b[0]) / 2,
        y: (a[1] + b[1]) / 2,
      };
      drag.y0 = drag.y;
      drag.x0 = drag.x;
      stopHold?.();
      sky.letGo();
      e.stopPropagation();
    } else if (!focus && !S.ses) {
      av = 0;
      toNow = false;
      const top = stg.getBoundingClientRect().top;
      drag = {
        x: e.clientX,
        y: e.clientY,
        t: e.timeStamp,
        x0: e.clientX,
        y0: e.clientY,
        // From the sky, or with the right button or Shift, a drag looks every way.
        free: e.button === 2 || e.shiftKey || e.clientY - top < Math.max(eye.horizon + 6, H * 0.2),
      };
    }
  },
  true,
);
addEventListener('pointermove', (e) => {
  if (!pts.has(e.pointerId)) return;
  pts.set(e.pointerId, [e.clientX, e.clientY]);
  if (!drag) return;
  if (drag.pinch) {
    if (pts.size < 2) return;
    const [a, b] = [...pts.values()],
      k = Math.hypot(a[0] - b[0], a[1] - b[1]) / drag.pinch,
      x = (a[0] + b[0]) / 2,
      y = (a[1] + b[1]) / 2;
    // Two fingers moving together look around. Two moving apart or closer rise or dive.
    if (
      !up &&
      !focus &&
      !S.ses &&
      (drag.orb || (Math.hypot(x - drag.x0, y - drag.y0) > 16 && Math.abs(k - 1) < 0.14))
    ) {
      drag.orb = moved = true;
      turnBy((-(x - drag.x) / eye.f) * 1.5, (-(y - drag.y) / eye.f) * 1.2);
      drag.x = x;
      drag.y = y;
      return;
    }
    [drag.x, drag.y] = [x, y];
    if (S.ses) return;
    const r = stg.getBoundingClientRect(),
      px = x - r.left,
      py = y - r.top;
    // Spread over the sky, and the same pinch carries on into the stars.
    if (k > 1.12 && !up && !focus && py < eye.horizon) {
      moved = true;
      drag = null;
      return sky.pinchIn(pts, px, py);
    }
    if (k < 0.78 || k > 1.28) {
      moved = true;
      // Keep going without lifting, and it counts again from here.
      drag.pinch *= k;
      if (k < 1 && focus) {
        drag.left = true;
        const f = find(focus);
        focus = f && f.p ? f.p.id : null;
        render();
      } else if (k < 1) {
        // Coming out of a loop stops at the river. Another pinch rises above it.
        if (!drag.left) rise(true);
        drag = null;
      } else if (up) {
        drag = null;
        rise(false);
      } else {
        const o = loopAt(px, py);
        if (o) {
          focus = o.id;
          render();
        }
      }
    }
    return;
  }
  const ax = Math.abs(e.clientX - drag.x0),
    ay = Math.abs(e.clientY - drag.y0);
  if (!moved && (ay > 7 || (!up && ax > 7))) {
    moved = true;
    stopHold?.();
  }
  // Sideways turns you. Up and down on the river travels. A drag that starts one
  // way has to go a good bit the other way before it does both.
  if (moved && !up) {
    if (drag.free) {
      turnBy((-(e.clientX - drag.x) / eye.f) * 1.5, (-(e.clientY - drag.y) / eye.f) * 1.2);
      drag.x = e.clientX;
      drag.y = e.clientY;
      return;
    }
    if (!drag.h && ax > (drag.v ? 34 : 7)) drag.h = drag.v || ax >= ay;
    if (!drag.v && ay > (drag.h ? 34 : 7)) drag.v = true;
    if (drag.h) turnBy((-(e.clientX - drag.x) / eye.f) * 1.5, 0);
    drag.x = e.clientX;
    if (!drag.v) {
      drag.y = e.clientY;
      drag.t = e.timeStamp;
      return;
    }
    learn('drag');
    const dt = Math.max(1, e.timeStamp - drag.t),
      k = (e.clientY - drag.y) / (H * 0.2);
    adv = Math.max(PB, Math.min(lastPlace(), adv + k));
    av = av * 0.6 + (k / dt) * 400;
    drag.y = e.clientY;
    drag.t = e.timeStamp;
    if (still) frame(0.016);
  } else if (moved) {
    const dt = Math.max(1, e.timeStamp - drag.t);
    vel = vel * 0.6 + ((e.clientY - drag.y) / dt) * 400;
    scr = Math.max(-PH, Math.min(maxScr(), scr + e.clientY - drag.y));
    drag.y = e.clientY;
    drag.t = e.timeStamp;
    if (still) frame(0.016);
  }
});
for (const n of ['pointerup', 'pointercancel'])
  addEventListener(n, (e) => {
    const had = pts.delete(e.pointerId);
    if (n === 'pointerup' && had && !pts.size && drag && !drag.pinch && !moved) twiceAbove(e);
    if (!pts.size) {
      drag = null;
      if (still && moved) frame(0.016);
      setTimeout(() => (moved = false), 60);
    }
  });
stg.addEventListener(
  'click',
  (e) => {
    if (moved && e.target.closest('.lp')) {
      e.stopPropagation();
      e.preventDefault();
    }
  },
  true,
);
stg.addEventListener(
  'wheel',
  (e) => {
    if (S.ses || sky.on || (up && lens)) return;
    const r = stg.getBoundingClientRect(),
      x = e.clientX - r.left,
      y = e.clientY - r.top;
    // Scrolling in over the sky goes to the ideas under the mouse, and keeps going from there.
    if (!up && !focus && e.deltaY < 0 && y < eye.horizon && Math.abs(e.deltaY) >= Math.abs(e.deltaX)) {
      e.preventDefault();
      return sky.wheelIn(x, y);
    }
    // A trackpad pinch arrives as a wheel with Ctrl held. Over a loop, it goes in or out.
    if (e.ctrlKey) {
      e.preventDefault();
      squeeze += e.deltaY;
      clearTimeout(squeezed);
      squeezed = setTimeout(() => (squeeze = 0), 300);
      if (Math.abs(squeeze) < 24) return;
      const o = squeeze < 0 && loopAt(x, y),
        f = squeeze > 0 && focus && find(focus);
      squeeze = 0;
      if (o) focus = o.id;
      else if (f) focus = f.p ? f.p.id : null;
      else return;
      return render();
    }
    if (performance.now() < calmUntil) return e.preventDefault();
    const into = e.deltaY < 0 && !e.shiftKey && !up && loopAt(x, y, 1.05),
      from = e.deltaY > 0 && focus && find(focus);
    if (focus || into) {
      e.preventDefault();
      clearTimeout(squeezed);
      squeezed = setTimeout(() => (squeeze = 0), 300);
      squeeze += e.deltaY;
      if (Math.abs(squeeze) < 50) return;
      squeeze = 0;
      if (into) focus = into.id;
      else if (from) focus = from.p ? from.p.id : null;
      else return;
      // One flick is one level.
      calmUntil = performance.now() + 420;
      return render();
    }
    if (!up) {
      if (Math.abs(e.deltaX) > Math.abs(e.deltaY)) return turnBy(e.deltaX / eye.f, 0);
      if (e.shiftKey) return turnBy(0, e.deltaY / eye.f);
      toNow = false;
      av = 0;
      adv = Math.max(PB, Math.min(lastPlace(), adv - e.deltaY / (H * 0.3)));
      if (still) frame(0.016);
      return;
    }
    glide = false;
    scr = Math.max(-PH, Math.min(maxScr(), scr - e.deltaY));
    if (still) frame(0.016);
  },
  { passive: false },
);
stg.addEventListener('contextmenu', (e) => {
  if (!up && !focus && !sky.on && !e.target.closest('input,a,img')) e.preventDefault();
});
addEventListener('keydown', (e) => {
  if (
    focus ||
    up ||
    sky.on ||
    S.ses ||
    document.querySelector('dialog[open]') ||
    !/^Arrow(Up|Down|Left|Right)$/.test(e.key) ||
    /^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)
  )
    return;
  e.preventDefault();
  if (/Left|Right/.test(e.key)) return turnBy(e.key === 'ArrowLeft' ? -0.14 : 0.14, 0);
  if (e.shiftKey) return turnBy(0, e.key === 'ArrowUp' ? -0.1 : 0.1);
  toNow = false;
  av = 0;
  const fwd = e.key === 'ArrowUp',
    next = [0, ...places()].filter((x) => (fwd ? x > adv + 0.1 : x < adv - 0.1)),
    aim = fwd ? Math.min(...next) : Math.max(...next);
  // Just past halfway, so it settles on the next loop.
  if (adv < -0.5 || (!fwd && !next.length)) adv = Math.max(PB, adv + (fwd ? 0.55 : -0.55));
  else if (next.length) adv = (adv + aim) / 2 + (aim - adv) * 0.06;
  if (still) frame(0.016);
});
// However far off you've wandered, this is the way back.
function toToday() {
  rise(false);
  focus = null;
  toNow = look.home = true;
  av = 0;
  render();
}
// One-key shortcuts, only when nobody is typing and no sheet is open.
addEventListener('keydown', (e) => {
  if (e.ctrlKey || e.metaKey || e.altKey || S.ses || document.querySelector('dialog[open]')) return;
  if (/^(INPUT|TEXTAREA|SELECT)$/.test(e.target.tagName)) return;
  if (sky.on) {
    if (e.key === 'Escape') sky.back();
    else if (e.key.toLowerCase() === 'i') ideas.ask();
    else if (e.key.toLowerCase() === 't') {
      sky.close();
      toToday();
    } else if (e.key === '?') $('how').onclick();
    else return;
    e.preventDefault();
    return;
  }
  const id = +(document.activeElement?.dataset?.id || 0),
    o = id && find(id)?.o,
    f = {
      n: () => $('add').onclick(),
      i: () => ideas.ask(),
      r: () => $('rep').onclick(),
      s: () => openSky(),
      m: () => calSheet(day()),
      '/': () => $('blist').onclick(),
      '?': () => $('how').onclick(),
      l: () => {
        const on = up && lens;
        rise(!on);
        if (!on) setLens(true);
      },
      t: toToday,
      e: () => lookBack(),
      c: o && !kids(o).length && (() => close(o)),
      p:
        o &&
        (() => {
          open(o);
          $('wh').focus();
        }),
    }[e.key.toLowerCase()];
  if (!f) return;
  e.preventDefault();
  f();
});
/* ---------- your calendar ---------- */
const calAge = () => Math.max(0, ...S.cals.map((c) => day() - c.got));
function calText(d) {
  const a = events(d),
    m = booked(a);
  const t = !a.length
    ? 'nothing booked'
    : a.length + (a.length > 1 ? ' events' : ' event') + (m ? ', ' + hours(m) : '');
  // An old copy can be wrong about today, so it says how old it is.
  return calAge() < 7 ? t : t + ' (imported ' + calAge() + ' days ago)';
}
$('calo').onclick = () => calSheet(day());
const clockAt = (m) =>
  new Date(2000, 0, 1, 0, m).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
let dayAt = 0;
// Which day the week starts on where this person lives, 0 for Sunday.
const WEEK0 = (() => {
  try {
    const l = new Intl.Locale(navigator.language);
    return (l.getWeekInfo?.() ?? l.weekInfo).firstDay % 7;
  } catch {
    return 0;
  }
})();
const dueBy = () => {
  const m = {};
  walk(S.t, (o, p) => {
    if (o.s === 'open' && !o.rep && o.due != null && (!p || alive(o))) (m[o.due] ??= []).push(o);
  });
  return m;
};
function calSheet(d) {
  dayAt = d;
  const now = day(),
    x = new Date(d * DAY),
    y = x.getUTCFullYear(),
    m = x.getUTCMonth(),
    first = Math.round(Date.UTC(y, m, 1) / DAY),
    last = Math.round(Date.UTC(y, m + 1, 0) / DAY),
    lead = (new Date(first * DAY).getUTCDay() - WEEK0 + 7) % 7,
    due = dueBy(),
    shut = closedOn(),
    grid = $('calg');
  $('h1c').textContent = x.toLocaleDateString(undefined, { month: 'long', year: 'numeric', timeZone: 'UTC' });
  $('calw').replaceChildren(
    ...[0, 1, 2, 3, 4, 5, 6].map((i) => {
      const t = document.createElement('span');
      t.textContent = DN[(WEEK0 + i) % 7].slice(0, 3);
      return t;
    }),
  );
  grid.textContent = '';
  for (let k = first; k <= last; k++) {
    const b = document.createElement('button'),
      n = document.createElement('span'),
      r = document.createElement('i'),
      w = document.createElement('u'),
      min = booked(events(k)),
      a = due[k] || [],
      z = (shut[k] || []).length;
    b.dataset.d = k;
    if (k === first) b.style.gridColumnStart = lead + 1;
    b.setAttribute('aria-pressed', k === d);
    if (k === now) b.setAttribute('aria-current', 'date');
    n.textContent = k - first + 1;
    // One flame for each loop due, up to three. Filled bar: hours already taken.
    r.className = k < now ? 'od' : '';
    for (let i = 0; i < Math.min(3, a.length); i++) r.append(document.createElement('b'));
    if (!a.length && z) r.className = 'ok';
    if (!a.length && z) r.append(document.createElement('b'));
    w.style.setProperty('--b', Math.min(1, min / 480));
    w.hidden = min < 60;
    b.setAttribute(
      'aria-label',
      [
        fmt(k),
        a.length ? a.length + (a.length > 1 ? ' loops due' : ' loop due') : '',
        min ? hours(min) + ' booked' : '',
        z ? z + ' closed' : '',
      ]
        .filter(Boolean)
        .join(', '),
    );
    b.append(n, r, w);
    b.onclick = () => {
      calSheet(k);
      grid.querySelector(`[data-d="${k}"]`).focus({ preventScroll: true });
    };
    grid.append(b);
  }
  calDay(d, due[d] || [], shut[d] || []);
  $('calt').hidden = d === now;
  if (!$('dCal').open) {
    $('dCal').showModal();
    $('dCal').firstElementChild.scrollTop = 0;
    grid.querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
  }
}
function calDay(d, due, shut) {
  const a = events(d),
    m = booked(a),
    now = day(),
    ul = document.createElement('ul');
  $('h1d').textContent = d === now ? 'Today' : d === now + 1 ? 'Tomorrow' : fmt(d);
  $('dayn').textContent = m
    ? hours(m) +
      ' booked. ' +
      (d < now
        ? ''
        : m >= 360
          ? 'A full day. Two or three loops is plenty.'
          : m >= 240
            ? 'A busy day, so go light on loops.'
            : 'Room for your own work too.')
    : a.length || due.length || shut.length
      ? ''
      : 'Nothing here yet.';
  const row = (name, note, cls, label, f) => {
    const li = document.createElement('li'),
      b = document.createElement(label ? 'div' : 'button'),
      t = document.createElement('small');
    li.className = 'it';
    b.className = 'nm';
    b.textContent = name;
    t.textContent = note;
    if (cls) t.className = cls;
    if (note) b.append(t);
    li.append(b);
    if (label) {
      const g = document.createElement('button');
      g.textContent = label;
      g.setAttribute('aria-label', label + ' for ' + name);
      g.onclick = f;
      li.append(g);
    } else b.onclick = f;
    ul.append(li);
  };
  const add = (text) => {
    $('dCal').close();
    openAdd(null);
    dueOn = d;
    $('where').textContent = 'Due ' + (d === now ? 'today' : fmt(d));
    $('txt').value = text;
    preview();
    $('txt').focus();
  };
  for (const o of due)
    row(o.n, 'Loop due' + (late(o) ? ', ' + dueText(o) : ''), late(o) ? 'od' : '', '', () => {
      $('dCal').close();
      open(o);
    });
  for (const e of a)
    row(
      e.t,
      (e.a == null || (e.a === 0 && e.b === 1440)
        ? 'All day'
        : clockAt(e.a) + (e.b > e.a ? ' to ' + clockAt(e.b) : '')) +
        (e.f && e.a != null ? ', marked free' : ''),
      '',
      d >= now ? 'Make a loop' : '',
      () => d >= now && add('Get ready for ' + e.t.replace(/[:\n]/g, ' ')),
    );
  $('dayl').replaceChildren(...(ul.children.length ? [ul] : []));
  $('dayd').textContent = shut.length ? 'Closed: ' + shut.map((o) => o.n).join(', ') + '.' : '';
  const old = calAge();
  $('dayo').textContent = !S.cals.length
    ? ''
    : 'Calendar imported ' +
      (old ? old + (old > 1 ? ' days' : ' day') + ' ago.' : 'today.') +
      (old >= 7 ? ' Import a fresh file to catch changes.' : '');
  $('daya').hidden = d < now;
  $('daya').onclick = () => add('');
  $('dayc').hidden = S.cals.length > 0;
}
const shiftMonth = (n) => {
  const x = new Date(dayAt * DAY),
    y = x.getUTCFullYear(),
    m = x.getUTCMonth() + n,
    now = new Date(day() * DAY);
  // Land on today in this month, or the first of any other.
  const here = new Date(Date.UTC(y, m, 1));
  calSheet(
    here.getUTCFullYear() === now.getUTCFullYear() && here.getUTCMonth() === now.getUTCMonth()
      ? day()
      : Math.round(here / DAY),
  );
};
$('calb4').onclick = () => shiftMonth(-1);
$('calaf').onclick = () => shiftMonth(1);
$('calt').onclick = () => calSheet(day());
$('calg').addEventListener('keydown', (e) => {
  const n = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 }[e.key];
  if (!n) return;
  e.preventDefault();
  calSheet(dayAt + n);
  $('calg').querySelector('[aria-pressed="true"]').focus({ preventScroll: true });
});
$('dayc').onclick = () => {
  $('dCal').close();
  settingsAt('calb');
};
const SPAN = 183;
function calList() {
  const ul = document.createElement('ul');
  for (const c of S.cals) {
    const li = document.createElement('li'),
      n = document.createElement('div'),
      m = document.createElement('small'),
      x = document.createElement('button');
    li.className = 'it';
    n.className = 'nm';
    n.textContent = c.n;
    const ago = day() - c.got;
    m.textContent =
      'Imported ' +
      (ago < 1 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago') +
      ', covers through ' +
      fmt(c.to) +
      (ago >= 7 ? '. Import a fresh file to catch changes' : '');
    n.append(m);
    x.textContent = 'Remove';
    x.setAttribute('aria-label', 'Remove ' + c.n);
    x.onclick = () => {
      change(c.n + ' removed.', () => (S.cals = S.cals.filter((y) => y !== c)));
      calList();
    };
    li.append(n, x);
    ul.append(li);
  }
  $('call').replaceChildren(...(S.cals.length ? [ul] : []));
}
// Shows what's in a calendar file before anything is kept.
function foundCal(files, box) {
  const d = day(),
    got = files.map((f) => readCalendar(f.text, { from: d - 1, to: d + SPAN, name: f.name })),
    some = got.filter((c) => c.ev.length),
    row = document.createElement('div'),
    p = document.createElement('p'),
    ul = document.createElement('ul'),
    odd = got.reduce((n, c) => n + c.odd, 0);
  box.replaceChildren(p);
  if (!some.length) {
    p.textContent = 'That calendar has nothing in the next six months.';
    return;
  }
  p.textContent = 'Coming up in the next six months:';
  for (const c of some) {
    const li = document.createElement('li'),
      n = c.ev.filter((e) => e.d >= d).length;
    li.textContent =
      c.n +
      ', ' +
      n +
      (n === 1 ? ' event' : ' events') +
      (S.cals.some((x) => x.n === c.n) ? ' (updates the one you have)' : '');
    ul.append(li);
  }
  box.append(ul);
  if (odd) {
    const o = document.createElement('p');
    o.textContent =
      odd +
      (odd > 1 ? ' events repeat' : ' event repeats') +
      " in a way I can't read, so only the first date is included.";
    box.append(o);
  }
  row.className = 'row';
  const go = (t, f) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.onclick = f;
    row.append(b);
  };
  go('Show on my days', () => {
    ds.close();
    box.replaceChildren();
    change('Your calendar is in. It never drains your river.', () => {
      for (const c of some) {
        const x = { id: nid(), n: c.n, got: d, from: c.from, to: c.to, ev: c.ev },
          i = S.cals.findIndex((y) => y.n === c.n);
        i < 0 ? S.cals.push(x) : (S.cals[i] = x);
      }
    });
  });
  go('Make loops instead', () => {
    const seen = new Set(),
      a = some
        .flatMap((c) => c.ev)
        .filter((e) => e.d >= d && !seen.has(e.t) && seen.add(e.t))
        .sort((x, y) => x.d - y.d);
    ds.close();
    box.replaceChildren();
    change(a.length + (a.length === 1 ? ' loop added.' : ' loops added.'), () => {
      if (S.smp) empty();
      S.t.push(...a.map((e) => mk(e.t, { due: e.d })));
    });
  });
  go('Cancel', () => box.replaceChildren());
  box.append(row);
}
// Takes any file. Calendars with events go to foundCal, the rest become loops.
async function take(f, box) {
  const say3 = (t) => {
      const p = document.createElement('p');
      p.textContent = t;
      box.replaceChildren(p);
    },
    zip = /\.zip$/i.test(f.name);
  if (/\.icbu$/i.test(f.name))
    return say3('That is a Mac calendar archive. In Calendar, pick one calendar, then File, Export, Export.');
  if (f.size > 5e7) return say3('That file is too big to read here.');
  try {
    const files = zip ? await unzip(await f.arrayBuffer()) : [{ name: f.name, text: await f.text() }],
      cal = files.filter((x) => hasEvents(x.text));
    if (cal.length) foundCal(cal, box);
    else if (zip) say3("I couldn't find a calendar with events in that zip file.");
    else if (box.id === 'calr') say3("I couldn't find any calendar events in that file.");
    else found(files[0].text, f.name);
  } catch (e) {
    console.error(e);
    say3(/zip/.test(e.message) ? e.message : "That file looks damaged, so I couldn't read it.");
  }
}
$('calb').onclick = () => $('calf').click();
$('calf').onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) take(f, $('calr'));
};
/* ---------- sheets ---------- */
const dl = $('dOne');
function open(o) {
  sel = o.id;
  $('nm').value = o.n;
  $('nt').value = o.note || '';
  sheet();
  dl.showModal();
}
function sheet() {
  const f = find(sel);
  if (!f) return;
  const o = f.o,
    n = count(o),
    d = day();
  $('st').textContent =
    (dueText(o) ? 'Due ' + (late(o) ? fmt(o.due) + ', ' + dueText(o) : dueText(o)) + '. ' : '') +
    (late(o) ? 'A new date calms it right away. ' : '') +
    (n ? n + ' still open inside. Close those first.' : '');
  const from = o.star
    ? S.sky.s.find((x) => x.id === o.star)
    : o.con
      ? S.sky.g.find((x) => x.id === o.con)
      : null;
  $('ofs').hidden = !from;
  if (from) {
    $('ofs').textContent = 'From your sky: ' + from.n;
    $('ofs').onclick = () => {
      dl.close();
      openSky(o.star ? { s: o.star } : { g: o.con });
    };
  }
  $('brep').hidden = !!f.p || o.c.length > 0;
  $('bcop').hidden = $('bcoh').hidden = !o.c.length;
  $('bclose').hidden = n > 0;
  $('dt').value = o.due == null ? '' : new Date(o.due * DAY).toISOString().slice(0, 10);
  chips(
    'due',
    [
      ['No date', null],
      ['Today', d],
      ['Tomorrow', d + 1],
      ['Next week', d + 7],
    ],
    o.due,
    (v) => {
      o.due = v;
      save();
      render();
      sheet();
    },
  );
  $('impb').hidden = !!f.p;
  chips(
    'imp',
    [
      ['A little', 0],
      ['As usual', 1],
      ['A lot', 2],
    ],
    matters(o),
    (v) => {
      o.imp = v;
      save();
      render();
      sheet();
    },
  );
  $('arb').hidden = !!f.p;
  chips('ar', [...S.areas.map((a) => [a, a]), ['None', null]], o.area || null, (v) => {
    o.area = v;
    save();
    render();
    sheet();
  });
  chips(
    'foc',
    [10, 25, 40].map((m) => [m + ' min', m]),
    [25, 10, 25, 40][mood()],
    (m) => {
      dl.close();
      startSes(o, m);
    },
  );
  $('wh').value = '';
  chips(
    'park',
    [
      ['Tomorrow', d + 1],
      ['Next week', d + 7],
      ['Next month', d + 30],
    ],
    -1,
    (v) => {
      dl.close();
      park(o, v);
    },
  );
}
function chips(id, a, cur, fn) {
  $(id).replaceChildren(
    ...a.map(([t, v]) => {
      const b = document.createElement('button');
      b.textContent = t;
      if (id !== 'park') b.setAttribute('aria-pressed', v === cur);
      b.onclick = () => fn(v);
      return b;
    }),
  );
}
$('nm').oninput = (e) => {
  const f = find(sel);
  if (f && e.target.value.trim()) {
    f.o.n = e.target.value.trim();
    save();
    render();
  }
};
$('nt').oninput = (e) => {
  const f = find(sel);
  if (f) {
    f.o.note = e.target.value;
    save();
    render();
  }
};
$('dt').onchange = (e) => {
  const f = find(sel);
  if (f) {
    f.o.due = e.target.value ? Math.round(Date.parse(e.target.value) / DAY) : null;
    save();
    render();
    sheet();
  }
};
$('bclose').onclick = () => {
  dl.close();
  close(find(sel).o);
};
$('blet').onclick = () => {
  dl.close();
  letGo(find(sel).o);
};
/* ---------- repeating loops ---------- */
const dr = $('dRep');
let ed = null,
  rOld = null;
function repSheet() {
  $('rlist').hidden = false;
  $('redit').hidden = true;
  repList();
  if (!dr.open) dr.showModal();
}
function repList() {
  const d = day(),
    a = reps(),
    on = a.filter((o) => repOn(o, d)),
    off = a.filter((o) => !repOn(o, d)),
    box = $('rbody'),
    now = document.activeElement?.dataset?.r;
  box.textContent = '';
  $('rsub').textContent = !a.length
    ? 'Things you do again and again. They never pile up or go overdue.'
    : on.length
      ? on.filter((o) => o.on === d).length + ' of ' + on.length + ' done today'
      : 'Nothing today.';
  const row = (o, t) => {
    const li = document.createElement('li');
    li.className = 'it';
    const b = document.createElement(t ? 'button' : 'div');
    b.className = t ? 'ck' : 'nm';
    if (t) {
      b.dataset.r = o.id;
      b.setAttribute('aria-pressed', o.on === d);
      b.append(document.createElement('i'));
      b.onclick = () => {
        daily(o);
        repList();
      };
    }
    const w = document.createElement('span'),
      m = document.createElement('small');
    w.textContent = o.n;
    m.textContent =
      repText(o) +
      (t
        ? repN(o) && o.on != null && o.on !== d
          ? ', last ' + fmt(o.on)
          : ''
        : ', next ' + fmt(repNext(o, d)));
    w.append(m);
    b.append(w);
    const e = document.createElement('button');
    e.textContent = 'Edit';
    e.setAttribute('aria-label', 'Edit ' + o.n);
    e.onclick = () => edit(o);
    li.append(b, e);
    return li;
  };
  for (const [h, x, t] of [
    ['', on, 1],
    ['Not today', off, 0],
  ])
    if (x.length) {
      if (h) {
        const q = document.createElement('h3');
        q.textContent = h;
        box.append(q);
      }
      const ul = document.createElement('ul');
      ul.append(...x.map((o) => row(o, t)));
      box.append(ul);
    }
  if (now) box.querySelector(`[data-r="${now}"]`)?.focus({ preventScroll: true });
}
function edit(o) {
  const p = o?.rep;
  ed = {
    id: o?.id,
    kind: !p || p === ALL ? 'day' : p === 'n:2' ? 'alt' : p[0] === 'n' ? 'n' : 'd',
    days: p && p[0] === 'd' && p !== ALL ? p.slice(2) : '',
    n: p && p[0] === 'n' && p !== 'n:2' ? +p.slice(2) : 3,
    was: !!p,
  };
  $('rmsg').hidden = true;
  $('rh').textContent = ed.was ? 'Change this loop' : 'New repeating loop';
  $('rn').value = o ? o.n : '';
  $('rdel').hidden = !ed.was;
  $('rlist').hidden = true;
  $('redit').hidden = false;
  if (!dr.open) dr.showModal();
  dr.firstElementChild.scrollTop = 0;
  draw();
}
const edRep = () =>
  ed.kind === 'day'
    ? ALL
    : ed.kind === 'alt'
      ? 'n:2'
      : ed.kind === 'n'
        ? 'n:' + ed.n
        : 'd:' + [...ed.days].sort().join('');
function press(box, a) {
  box.replaceChildren(
    ...a.map(([t, on, fn, l], i) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      if (l) b.setAttribute('aria-label', l);
      b.setAttribute('aria-pressed', on);
      b.onclick = () => {
        fn();
        draw();
        box.children[i].focus();
      };
      return b;
    }),
  );
}
function draw() {
  press(
    $('rk'),
    [
      ['Every day', 'day'],
      ['Every other day', 'alt'],
      ['Certain days', 'd'],
      ['Every few days', 'n'],
    ].map(([t, k]) => [t, ed.kind === k, () => (ed.kind = k)]),
  );
  $('wdays').hidden = ed.kind !== 'd';
  $('rstep').hidden = ed.kind !== 'n';
  press(
    $('wdays'),
    DN.map((t, i) => [
      t.slice(0, 2),
      ed.days.includes(i),
      () => {
        ed.days = ed.days.includes(i) ? ed.days.replace(i, '') : ed.days + i;
      },
      t,
    ]),
  );
  $('rnum').textContent = 'Every ' + ed.n + ' days';
  const d = day(),
    o = { rep: edRep(), on: ed.id ? find(ed.id)?.o.on : null };
  if (o.rep === 'd:') {
    $('rprev').textContent = 'Pick at least one day.';
    return;
  }
  const f = repOn(o, d) ? d : repNext(o, d);
  $('rprev').textContent =
    (f === d ? 'Starts today' : 'Next on ' + fmt(f)) +
    '.' +
    (repN(o) ? ' It counts from the last time you did it, so if you miss a day it just waits for you.' : '');
}
$('rless').onclick = () => {
  ed.n = Math.max(3, ed.n - 1);
  draw();
};
$('rmore').onclick = () => {
  ed.n = Math.min(90, ed.n + 1);
  draw();
};
$('redit').onsubmit = (e) => {
  e.preventDefault();
  const n = $('rn').value.trim(),
    rep = edRep();
  if (!n) {
    $('rn').focus();
    $('rprev').textContent = 'Give it a name first.';
    return;
  }
  if (rep === 'd:') return;
  const f = ed.id && find(ed.id);
  if (f) {
    f.o.n = n;
    f.o.rep = rep;
    f.o.due = null;
  } else S.t.push(mk(n, { rep }));
  save();
  render();
  repSheet();
};
$('rdel').onclick = () => {
  const o = find(ed.id).o;
  rOld = o;
  o.s = 'gone';
  save();
  render();
  repSheet();
  $('rmsg').firstChild.textContent = o.n + ' removed.';
  $('rmsg').hidden = false;
};
$('rundo').onclick = () => {
  if (rOld) rOld.s = 'open';
  $('rmsg').hidden = true;
  save();
  render();
  repList();
};
$('rback').onclick = repSheet;
$('radd').onclick = () => edit();
$('rep').onclick = () => {
  if ($('dCal').open) $('dCal').close();
  $('rmsg').hidden = true;
  repSheet();
};
// The same loop and everything inside it, fresh: nothing closed, no dates, no notes.
const again = (o) => mk(o.n, { area: o.area, imp: o.imp }, o.c.filter((k) => k.s !== 'gone').map(again));
$('bcop').onclick = () => {
  const f = find(sel),
    o = again(f.o);
  dl.close();
  change('A fresh copy of ' + o.n + ', with everything open again.', () => (f.p ? f.p.c : S.t).push(o));
};
$('brep').onclick = () => {
  const o = find(sel).o;
  dl.close();
  edit(o);
};
$('fwh').onsubmit = (e) => {
  e.preventDefault();
  const f = find(sel),
    w = $('wh')
      .value.trim()
      .replace(/^(when|until|if)\s+/i, '');
  if (!w) {
    $('wh').focus();
    return;
  }
  dl.close();
  burst(f.o, 0);
  if (focus === f.o.id) focus = f.p ? f.p.id : null;
  change('Parked until ' + w + '. Wake it under Find.', () => {
    f.o.s = 'parked';
    f.o.wake = null;
    f.o.when = w;
    f.o.pk = day();
  });
};
$('bin').onclick = () => {
  dl.close();
  openAdd(sel);
};
let dueOn = null,
  picked = null; // what you said it is, when the guess was wrong
function drafted() {
  const a = draft || parse($('txt').value);
  if (dueOn != null) for (const o of a) if (o.due == null && !o.rep) o.due = dueOn;
  if (picked === 'rep') for (const o of a) ((o.rep ||= ALL), (o.due = null));
  if (picked === 'loop') for (const o of a) delete o.rep;
  return a;
}
// What this entry is: what you picked, or the best guess from how it's written.
const kindOf = (a) => (addTo ? 'loop' : picked || sortWhy($('txt').value, a)?.[0] || 'loop');
function kindUI(a) {
  const k = kindOf(a),
    empty = !$('txt').value.trim() && !picked;
  $('kind').hidden = !!addTo;
  for (const b of $('kind').children) b.setAttribute('aria-pressed', !empty && b.dataset.k === k);
  $('kwhy').textContent = addTo
    ? ''
    : empty
      ? "Write anything. I'll work out what it is. A lot on your mind? Put each thing on its own line."
      : {
          idea: 'Goes in your sky. No dates, no pull on the river.',
          loop: 'Goes in the river until you close it.',
          rep: 'Comes back fresh each time.',
        }[k];
  // Say what tipped it, so a wrong guess makes sense and the pattern can be learned.
  const why = !addTo && !empty && !picked && sortWhy($('txt').value, a)?.[1];
  if (why) {
    const s = document.createElement('small');
    s.textContent = 'Guessed because ' + why + '.';
    $('kwhy').append(s);
  }
  $('addgo').textContent = empty
    ? 'Add it'
    : { idea: 'Save the idea', loop: 'Add the loop', rep: 'Add it, repeating' }[k];
  $('idea').hidden = k !== 'idea' || empty;
  return k;
}
for (const b of $('kind').children)
  b.onclick = () => {
    picked = b.dataset.k;
    preview();
    $('txt').focus();
  };
function openAdd(id) {
  dueOn = null;
  addTo = id;
  const f = id && find(id);
  $('where').textContent = f ? 'Goes inside ' + f.o.n.toLowerCase() : 'An idea, a task, a habit';
  picked = null;
  $('txt').value = '';
  draft = null;
  preview();
  $('dAdd').showModal();
}
const WD = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
const DP = '(?:sunday|monday|tuesday|wednesday|thursday|friday|saturday)',
  RP = new RegExp(
    '\\s*\\b(every other day|every \\d+ days|every ?day|daily|every (?:morning|night|evening)|(?:every |on )?(?:weekdays?|weekends?)|every ' +
      DP +
      '(?:(?:,? and |, ?| ?& ?)' +
      DP +
      ')*)\\b[.!]?\\s*',
    'i',
  );
function one(s) {
  let due = null,
    rep = null;
  s = s
    .replace(RP, (m, w) => {
      w = w.toLowerCase();
      const k = w.match(/\d+/),
        ds = WD.map((x, i) => (w.includes(x) ? i : '')).join('');
      rep =
        /other/.test(w) || (k && +k[0] === 2)
          ? 'n:2'
          : k && +k[0] > 2
            ? 'n:' + Math.min(90, k[0])
            : ds
              ? 'd:' + ds
              : /weekday/.test(w)
                ? 'd:12345'
                : /weekend/.test(w)
                  ? 'd:06'
                  : ALL;
      return ' ';
    })
    .trim();
  s = s
    .replace(
      /\s*\b(?:by |due |on )?(today|tonight|tomorrow|next week|sunday|monday|tuesday|wednesday|thursday|friday|saturday)\b[.!]?\s*$/i,
      (m, w) => {
        w = w.toLowerCase();
        const d = day();
        due = /^to(day|night)/.test(w)
          ? d
          : w === 'tomorrow'
            ? d + 1
            : w === 'next week'
              ? d + 7
              : d + ((WD.indexOf(w) - new Date(d * DAY).getUTCDay() + 7) % 7 || 7);
        return '';
      },
    )
    .trim()
    .replace(/[.,]$/, '');
  return s ? mk(s[0].toUpperCase() + s.slice(1), rep ? { rep } : { due }) : rep ? { rep, only: true } : null;
}
function parse(t) {
  return t
    .split('\n')
    .flatMap((l) => {
      const i = l.search(/:(?!\d)/);
      if (i < 1) return one(l);
      const o = one(l.slice(0, i)),
        c = l
          .slice(i + 1)
          .split(/,|;/)
          .map((x) => one(x.replace(/^\s*and\s+/i, '')))
          .filter((k) => k && k.n);
      if (!o) return c;
      if (o.rep) return c.map((k) => ({ ...k, rep: k.rep || o.rep, due: null }));
      o.c = c.map((k) => ({ ...k, rep: undefined }));
      return o;
    })
    .filter((o) => o && o.n);
}
let draft = null;
function preview() {
  const a = drafted(),
    what = kindUI(a);
  const ul = document.createElement('ul');
  walk(a, (o, p, l) => {
    const li = document.createElement('li');
    li.style.paddingLeft = l * 20 + 'px';
    li.textContent = o.n;
    const bits = [
      o.rep ? 'Repeats ' + repText(o) + (addTo ? ', but not inside another loop' : '') : '',
      !o.rep && o.due != null ? 'Due ' + dueText(o) + (o.due > day() ? ', ' + fmt(o.due) : '') : '',
      o.c.length ? o.c.length + (o.c.length > 1 ? ' loops' : ' loop') + ' inside' : '',
    ].filter(Boolean);
    if (bits.length) {
      const m = document.createElement('small');
      m.textContent = bits.join('. ');
      li.append(m);
    }
    ul.append(li);
  });
  const plain = a.length === 1 && !a[0].rep && a[0].due == null && !a[0].c.length;
  $('pv').replaceChildren(...(a.length && !plain && what !== 'idea' ? [ul] : []));
  const t = $('txt').value;
  $('try').replaceChildren(
    ...[
      ['by Friday', ' by Friday', !a.some((o) => o.due != null || o.rep)],
      ['every other day', ' every other day', !addTo && !a.some((o) => o.due != null || o.rep)],
      ['smaller loops inside', ': first step, next step', !/:/.test(t)],
    ]
      .filter((x) => x[2] && what !== 'idea' && t.trim() && !t.includes('\n'))
      .map(([label, add]) => {
        const b = document.createElement('button');
        b.type = 'button';
        b.textContent = '+ ' + label;
        b.onclick = () => {
          const x = $('txt'),
            i = add[0] === ':' ? -1 : x.value.search(/:(?!\d)/),
            v = x.value.trimEnd();
          x.value = i < 0 ? v + add : v.slice(0, i) + add + v.slice(i);
          x.oninput();
          x.focus();
          if (add[0] === ':') x.setSelectionRange(v.length + 2, x.value.length);
        };
        return b;
      }),
  );
}
$('txt').oninput = () => {
  draft = null;
  preview();
};
function commit() {
  const a = drafted();
  if (!a.length) {
    $('txt').focus();
    return;
  }
  $('dAdd').close();
  if (kindOf(a) === 'idea') return ideas.jot($('txt').value);
  change(
    a.every((o) => o.rep)
      ? 'Added. It comes back fresh each time.'
      : a.length > 1
        ? a.length + ' loops added.'
        : 'Added. It pulls from your river until you close it.',
    () => {
      const f = addTo && find(addTo);
      if (addTo) a.forEach((o) => delete o.rep);
      (f ? f.o.c : S.t).push(...a);
      if (f) focus = f.o.id;
    },
  );
}
$('fAdd').onsubmit = (e) => {
  e.preventDefault();
  commit();
};
$('idea').onclick = () => {
  const t = $('txt').value;
  $('dAdd').close();
  ideas.capture();
  $('itx').value = t;
};
$('add').onclick = () => openAdd(focus);
$('back').onclick = () => {
  const f = find(focus);
  focus = f && f.p ? f.p.id : null;
  render();
};
$('how').onclick = () => {
  $('dHow').classList.toggle('still', still);
  $('dHow').showModal();
};
$('abhow').onclick = () => $('how').onclick();
// Straight to words, for anyone the picture doesn't work for.
$('plain').onclick = () => {
  if (sky.on) sky.close();
  focus = null;
  rise(true);
  setLens(true);
  $('sort').focus();
};
$('ttl').parentNode.onclick = () => {
  const f = focus && find(focus);
  if (f) open(f.o);
};
function ideaRow(x) {
  const li = document.createElement('li'),
    b = document.createElement('button'),
    m = document.createElement('small'),
    g = S.sky.g.find((y) => y.id === x.g);
  li.className = 'it';
  b.className = 'nm';
  b.textContent = x.n || 'Empty';
  m.textContent = [g ? 'in ' + g.n : '', { burn: 'in the river', done: 'done' }[sky.state(x)], x.note]
    .filter(Boolean)
    .join('. ');
  if (m.textContent) b.append(m);
  b.onclick = () => {
    $('dList').close();
    if (['note', 'text', 'table', 'shape'].includes(x.k))
      openSky(x.p != null ? { s: x.p } : x.g != null ? { g: x.g } : null);
    else ideas.details(x.id);
  };
  li.append(b);
  return li;
}
function list() {
  const q = $('q').value.trim().toLowerCase(),
    box = $('res');
  box.textContent = '';
  for (const [s, h] of [
    ['open', 'Open'],
    ['rep', 'Repeating'],
    ['parked', 'Parked'],
    ['done', 'Closed'],
  ]) {
    const ul = document.createElement('ul');
    walk(S.t, (o, p, l) => {
      if ((o.rep && o.s === 'open' ? 'rep' : o.s) !== s || (s === 'open' && p && !alive(o))) return;
      if (q && !(o.n + ' ' + o.note).toLowerCase().includes(q)) return;
      const li = document.createElement('li');
      li.className = 'it';
      li.style.paddingLeft = (s === 'open' && !q ? l * 18 : 0) + 'px';
      const b = document.createElement('button');
      b.className = 'nm';
      b.textContent = o.n;
      const m = document.createElement('small');
      m.textContent = [
        !p && o.area ? o.area : '',
        q && p ? 'in ' + p.n.toLowerCase() : '',
        s === 'parked'
          ? o.wake == null
            ? 'when ' + (o.when || 'you wake it')
            : 'wakes ' + fmt(o.wake)
          : s === 'done'
            ? o.done == null
              ? 'closed'
              : 'closed ' + fmt(o.done)
            : o.rep
              ? repText(o)
              : meta(o),
        o.note,
      ]
        .filter(Boolean)
        .join('. ');
      if (late(o) && s === 'open') m.className = 'od';
      if (m.textContent) b.append(m);
      b.onclick = () => {
        $('dList').close();
        if (s === 'rep') {
          edit(o);
          return;
        }
        if (s === 'open') {
          focus = kids(o).length ? o.id : p ? p.id : null;
          render();
          open(o);
        } else open(o);
      };
      li.append(b);
      if (s !== 'open' && s !== 'rep') {
        const w = document.createElement('button');
        w.textContent = s === 'parked' ? 'Wake' : 'Reopen';
        w.onclick = () => {
          o.s = 'open';
          o.when = null;
          let c = find(o.id).p;
          while (c) {
            c.s = 'open';
            c = find(c.id).p;
          }
          save();
          render();
          list();
        };
        li.append(w);
      }
      ul.append(li);
    });
    if (ul.children.length) {
      const t = document.createElement('h3');
      t.textContent = h;
      box.append(t, ul);
    }
  }
  const found = S.sky.s.filter(
    (x) => !q || (x.n + ' ' + x.note + ' ' + x.tags.join(' ')).toLowerCase().includes(q),
  );
  if (found.length) {
    const t = document.createElement('h3'),
      ul = document.createElement('ul');
    t.textContent = 'Ideas';
    for (const x of found) ul.append(ideaRow(x));
    box.append(t, ul);
  }
  if (!box.children.length) {
    const p = document.createElement('p');
    p.textContent = q
      ? $('ask').hidden
        ? 'Nothing matches.'
        : $('ask').hidden
          ? 'No match.'
          : 'No exact match. Try Search by meaning.'
      : 'No loops yet.';
    box.append(p);
  }
}
const alive = (o) => {
  let c = find(o.id).p;
  while (c) {
    if (c.s !== 'open') return false;
    c = find(c.id).p;
  }
  return true;
};
$('blist').onclick = () => {
  $('q').value = '';
  $('ans').hidden = true;
  list();
  $('dList').showModal();
};
$('q').oninput = list;
$('clr').onclick = () => {
  ds.close();
  focus = null;
  change('All clear.', empty);
};
function empty() {
  S.t = [];
  S.smp = false;
  S.off = 0;
  S.last = day();
  S.carry = S.gain = 0;
  S.log = [];
  S.hist = {};
  S.mood = S.flow = null;
  S.sky = { g: [], s: [] };
}
$('smp').onclick = () => {
  ds.close();
  focus = null;
  change('Samples are back.', samples);
};
function setStill(v) {
  still = v;
  $('mot').setAttribute('aria-pressed', still);
  if (!still) go();
  else if (gl) frame(0.016);
  tip();
}
// Once you've chosen, it stays chosen.
function chooseMotion(v) {
  S.motion = v;
  save(false);
  setStill(v === 'off');
}
const followMotion = () => {
  still = S.motion ? S.motion === 'off' : lessMotion.matches;
  $('mot').setAttribute('aria-pressed', still);
};
lessMotion.addEventListener?.('change', () => !S.motion && setStill(lessMotion.matches));
$('mot').onclick = () => chooseMotion(still ? 'on' : 'off');
$('skip').onclick = () => {
  ds.close();
  undoS = JSON.stringify(S);
  S.off++;
  dawn();
  render();
  toast("A new morning. A little of yesterday's energy carried over.", true);
  checkIn(true);
};
const undo = () => {
  if (undoS) {
    const tips = S.tips;
    S = { ...JSON.parse(undoS), tips };
    undoS = null;
    fill();
    busyKey = null;
    paintTheme();
    for (const [id, a] of A) if (a.die) A.delete(id);
    save();
    render();
  }
};
$('undo').onclick = () => {
  $('toast').hidden = true;
  act ? act() : undo();
};
for (const b of document.querySelectorAll('[data-x]')) b.onclick = () => b.closest('dialog').close();
for (const d of document.querySelectorAll('dialog'))
  d.addEventListener('click', (e) => {
    if (e.target === d) d.close();
  });
/* ---------- energy ---------- */
function three(id, a, cur, fn) {
  $(id).replaceChildren(
    ...a.map((t, i) => {
      const b = document.createElement('button');
      b.type = 'button';
      if (id === 'moods') b.innerHTML = svg(MI[i + 1]);
      b.append(t);
      b.setAttribute('aria-pressed', cur === i + 1);
      b.onclick = () => fn(i + 1);
      return b;
    }),
  );
}
// A low day is when setting things down matters most, so offer it right here.
function lighten(said) {
  const box = $('enb'),
    h = document.createElement('h3'),
    p = document.createElement('p'),
    ul = document.createElement('ul');
  three('moods', ['Low', 'Okay', 'Good'], mood(), pick);
  $('enp').textContent = 'Just two loops today. Overdue ones stop pulling harder until tomorrow.';
  $('far').hidden = true;
  box.hidden = false;
  $('enx').textContent = 'Done';
  h.textContent = 'Want to set something down?';
  p.textContent = said || 'Parked loops stop pulling and come back when you say. Nothing is lost.';
  p.setAttribute('role', 'status');
  if (said) {
    const u = document.createElement('button');
    u.className = 'undo';
    u.textContent = 'Undo';
    u.onclick = () => {
      $('toast').hidden = true;
      undo();
      lighten();
    };
    p.append(' ', u);
  }
  for (const o of roots()
    .sort((a, b) => late(b) - late(a) || drain(b) - drain(a))
    .slice(0, 3)) {
    const li = document.createElement('li'),
      b = document.createElement('b'),
      r = document.createElement('div');
    li.className = 'need';
    b.textContent = o.n;
    r.className = 'row';
    for (const [t, f] of [
      ['Park 3 days', () => (park(o, day() + 3), lighten(o.n + ' is parked until ' + fmt(o.wake) + '.'))],
      [
        'Until something happens',
        () => {
          const i = document.createElement('input'),
            k = document.createElement('button'),
            w = document.createElement('form');
          w.className = 'inl';
          i.placeholder = 'the quote arrives';
          i.setAttribute('aria-label', 'Park ' + o.n + ' until');
          k.textContent = 'Park';
          w.append(i, k);
          w.onsubmit = (e) => {
            e.preventDefault();
            const v = i.value.trim();
            if (!v) return i.focus();
            park(o, null, v);
            lighten(o.n + ' is parked until ' + v + '.');
          };
          r.replaceWith(w);
          i.focus();
        },
      ],
      ['Let it go', () => (letGo(o), lighten('You let go of ' + o.n + '.'))],
    ]) {
      const x = document.createElement('button');
      x.type = 'button';
      x.textContent = t;
      x.setAttribute('aria-label', t + ': ' + o.n);
      x.onclick = f;
      r.append(x);
    }
    li.append(b, r);
    ul.append(li);
  }
  box.replaceChildren(h, p, ul);
}
// A slice across the river: the channel is today's room, the fire is what's moving.
function gauge() {
  const box = document.createElement('div'),
    c = document.createElement('div'),
    f = document.createElement('i'),
    p = document.createElement('p'),
    h = document.createElement('h3'),
    r = document.createElement('div'),
    w = document.createElement('small'),
    room = channel(),
    fill = flow() / room,
    mine = S.room?.d === day();
  box.className = 'gauge';
  c.className = 'chan';
  c.style.width = Math.min(100, (room / 1.5) * 100) + '%';
  f.style.width = Math.min(108, fill * 100) + '%';
  c.setAttribute('role', 'img');
  c.setAttribute(
    'aria-label',
    'Your channel is ' +
      Math.round((room / 1.1) * 100) +
      '% of a usual day, and your river fills ' +
      Math.round(Math.min(1, fill) * 100) +
      '% of it',
  );
  c.append(f);
  p.textContent = inFlow()
    ? 'You got lost in something today, so the river is running over its banks.'
    : reading(room, fill);
  h.textContent = 'Room today';
  r.className = 'three';
  r.id = 'room';
  const x = space(),
    cur = mine ? S.room.v : x <= 0.8 ? 1 : 2;
  ['Tight', 'Usual', 'Wide open'].forEach((t, i) => {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = t;
    b.setAttribute('aria-pressed', cur === i + 1);
    b.onclick = () => {
      S.room = mine && S.room.v === i + 1 ? null : { d: day(), v: i + 1 };
      save();
      render();
      checkIn();
    };
    r.append(b);
  });
  w.textContent = mine
    ? 'Set by you, for today. Tap it again to undo.'
    : S.cals.length
      ? 'From your calendar: ' + calText(day()) + '. Tap to say otherwise.'
      : 'Time, sleep, family, weather: whatever makes today bigger or smaller.';
  box.append(c, p, h, r, w);
  return box;
}
// The last seven days. Outline is the room a day had, fill is the fire that ran
// through it. A missed day is left blank, not counted against you.
function moodWeek() {
  const d = day(),
    m = S.moods || {},
    a = [6, 5, 4, 3, 2, 1, 0].map((k) => [d - k, m[d - k] || 0]);
  const v2 = (k) => (k === d ? [channel() * 100, Math.min(flow(), channel()) * 100] : S.days?.[k]);
  if (a.filter((x) => x[1]).length < 2) return null;
  const box = document.createElement('div'),
    h = document.createElement('h3'),
    ol = document.createElement('ol');
  h.textContent = 'Your week';
  for (const [k, v] of a) {
    const li = document.createElement('li'),
      i = document.createElement('i'),
      n = document.createElement('small');
    const g = v2(k) || (v ? [[0, 72, 110, 134][v], 0] : null);
    if (g) {
      i.style.height = g[0] * 0.33 + 'px';
      i.style.setProperty('--f', (g[1] / g[0]) * 100 + '%');
    }
    n.textContent = DN[new Date(k * DAY).getUTCDay()].slice(0, 3);
    li.setAttribute(
      'aria-label',
      n.textContent +
        ': ' +
        ['no check-in', 'low', 'okay', 'good'][v] +
        (g && g[1] ? ', channel ' + Math.round((g[1] / g[0]) * 100) + '% full' : ''),
    );
    li.append(i, n);
    ol.append(li);
  }
  ol.className = 'week';
  box.append(h, ol);
  return box;
}
// How full the river ran on a day, out of 100, if there's anything kept for it.
const ran = (k) => (k === day() ? Math.min(flow(), channel()) * 100 : S.days?.[k]?.[1]) || 0;
// Today against the days before it, in words.
function trend() {
  const d = day(),
    was = [1, 2, 3, 4, 5, 6].map((i) => [d - i, ran(d - i)]).filter((x) => x[1]);
  if (!mood() || !was.length) return '';
  const now = ran(d),
    top = was.reduce((x, y) => (y[1] > x[1] ? y : x)),
    low = was.reduce((x, y) => (y[1] < x[1] ? y : x)),
    on = (x) =>
      x[0] === d - 1
        ? 'yesterday'
        : 'on ' + new Date(x[0] * DAY).toLocaleDateString(undefined, { weekday: 'long', timeZone: 'UTC' });
  return top[1] > now + 4
    ? 'Your river ran wider ' + on(top) + ' than today.'
    : low[1] < now - 4
      ? 'Your river is running wider than it did ' + on(low) + '.'
      : 'About the same as the last few days.';
}
// Four weeks of the same thing, once there's more than a week to show.
function moodMonth() {
  const d = day(),
    a = Array.from({ length: 28 }, (_, i) => [d - 27 + i, ran(d - 27 + i)]),
    had = a.filter((x) => x[1]);
  if (had.length < 8 || !had.some((x) => x[0] < d - 6)) return null;
  const box = document.createElement('div'),
    h = document.createElement('h3'),
    s = document.createElement('div'),
    p = document.createElement('p'),
    top = Math.max(...had.map((x) => x[1])),
    avg = (x, y) => {
      const v = had.filter((z) => z[0] > x && z[0] <= y).map((z) => z[1]);
      return v.length > 2 ? v.reduce((m, n) => m + n, 0) / v.length : 0;
    },
    one = avg(d - 7, d),
    two = avg(d - 14, d - 7);
  h.textContent = 'Your last four weeks';
  s.className = 'month';
  for (const [, v] of a) {
    const i = document.createElement('i');
    if (v) i.style.height = Math.max(8, (v / top) * 100) + '%';
    s.append(i);
  }
  p.textContent =
    !one || !two
      ? had.length + ' days checked in.'
      : Math.abs(one - two) < 4
        ? 'This week has run about the same as last week.'
        : 'This week has run ' + (one > two ? 'fuller' : 'thinner') + ' than last week.';
  s.setAttribute('role', 'img');
  s.setAttribute('aria-label', 'River width by day for four weeks. ' + p.textContent);
  box.append(h, s, p);
  return box;
}
let pick = () => {};
function checkIn(first) {
  if (first && mood()) return;
  const d = day();
  pick = (v) => {
    S.mood = { d, v };
    S.moods = Object.fromEntries([...Object.entries(S.moods || {}), [d, v]].slice(-60));
    save();
    render();
    surge = Math.max(surge, 0.1 * v);
    if (!still) wave = 3.2;
    if (v === 1 && roots().length > 2) lighten();
    else if (first) {
      $('dEn').close();
      toast(
        [
          '',
          'Just two loops today. The rest can wait.',
          'Steady. A few loops at a time.',
          'A wide channel today. A good day for a big one.',
        ][v],
      );
    } else checkIn();
  };
  three('moods', ['Low', 'Okay', 'Good'], mood(), pick);
  $('enb').hidden = $('far').hidden = $('lbr').hidden = !!first;
  $('enx').textContent = first ? 'Not now' : 'Done';
  $('enp').textContent = first
    ? 'This sets how much room your river has today, and how much it shows you.'
    : inFlow()
      ? 'You got lost in something today, so the river is running over its banks.'
      : '';
  if (S.cals.length) $('enp').append(' Your calendar today: ' + calText(d) + '.');
  if (!first) {
    $('enp').textContent = '';
    const box = $('enb'),
      m = {},
      w = {};
    let tot = 0;
    for (const o of roots()) {
      const k = o.area || 'No area',
        v = drain(o);
      m[k] = (m[k] || 0) + v;
      tot += v;
    }
    walk(S.t, (o) => {
      if (o.s === 'done' && o.done > d - 7) {
        const k = rootOf(o.id)?.area || 'No area';
        w[k] = (w[k] || 0) + 1;
      }
    });
    box.textContent = '';
    box.append(gauge());
    const hist = moodWeek();
    if (hist) {
      const p = document.createElement('p');
      p.textContent = trend();
      if (p.textContent) hist.append(p);
      box.append(hist);
    }
    const four = moodMonth();
    if (four) box.append(four);
    const h = document.createElement('h3');
    h.textContent = tot ? "What's pulling on you" : 'Nothing is pulling on you';
    box.append(h);
    for (const k of [...new Set([...Object.keys(m), ...Object.keys(w)])].sort(
      (a, b) => (m[b] || 0) - (m[a] || 0),
    )) {
      const p = Math.round(((m[k] || 0) / (tot || 1)) * 100),
        r = document.createElement('div'),
        n = document.createElement('span'),
        b = document.createElement('div'),
        s = document.createElement('small');
      r.className = 'bar';
      n.textContent = k;
      b.style.width = Math.max(2, p) + '%';
      s.textContent = p + '% of the pull' + (w[k] ? ', ' + w[k] + ' closed this week' : '');
      r.append(n, b, s);
      box.append(r);
    }
    const by = {};
    for (const l of S.log)
      if (l.a) {
        const x = (by[l.a] ??= [0, 0]);
        x[0]++;
        if (l.v === 3) x[1]++;
      }
    const best = Object.entries(by)
      .filter(([, x]) => x[0] >= 3 && x[1] >= 2)
      .sort((a, b) => b[1][1] / b[1][0] - a[1][1] / a[1][0])[0];
    if (best) {
      const p = document.createElement('p');
      p.textContent =
        'You get lost most in ' + best[0] + ': ' + best[1][1] + ' of ' + best[1][0] + ' sessions.';
      box.append(p);
    }
  }
  if (!$('dEn').open) $('dEn').showModal();
}
const ab = $('dAb');
function about() {
  $('abgo').textContent = S.about ? 'Done' : S.smp ? 'Explore with samples' : 'Start';
  $('abfresh').hidden = !!S.about || !S.smp;
  ab.showModal();
  ab.firstElementChild.scrollTop = 0;
  $('h1ab').focus({ preventScroll: true });
}
ab.addEventListener('close', () => {
  if (!S.about) {
    S.about = 1;
    stash();
    if (!mood()) checkIn(true);
  }
});
$('abfresh').onclick = () => {
  $('clr').onclick();
  $('toast').hidden = true;
  ab.close();
};
// Each look keeps its own colors, so trying one never loses what you had.
const LOOKS = [
  ['water', 'Water', 'Clear river'],
  ['fire', 'Fire', 'Ember night'],
  ['wire', 'Wireframe', 'Neon grid'],
];
function lookUI() {
  $('lks').replaceChildren(
    ...LOOKS.map(([k, n, colors]) => {
      const b = document.createElement('button');
      b.textContent = n;
      b.setAttribute('aria-pressed', S.look === k);
      b.onclick = () => {
        const was = S.look;
        if (was === k) return;
        const [, bg, flame, late] = THEMES.find((t) => t[0] === colors);
        S.looks = { ...S.looks, [was]: S.theme || { ...DEFAULT } };
        S.look = k;
        setTheme(S.looks[k] || { bg, flame, late });
        lookUI();
        themeUI();
      };
      return b;
    }),
  );
}
function sceneUI() {
  $('scn').replaceChildren(
    ...SCENES.map((n) => {
      const b = document.createElement('button');
      b.textContent = n;
      b.setAttribute('aria-pressed', (S.scene || 'Pines') === n);
      b.onclick = () => {
        S.scene = n;
        save(false);
        sceneUI();
        if (still && gl) frame(0.016);
      };
      return b;
    }),
  );
}
const startUI = () => $('slist').setAttribute('aria-pressed', !!S.list);
$('slist').onclick = () => {
  S.list = !S.list;
  save(false);
  startUI();
};
$('abo').onclick = () => {
  ds.close();
  $('dInfo').showModal();
};
$('about').onclick = () => {
  $('dInfo').close();
  about();
};
$('en').onclick = () => {
  if (enText === 'To now' || enText === 'Face ahead') {
    look.home = true;
    toNow = enText === 'To now';
    av = 0;
    if (still) {
      if (toNow) adv = 0;
      frame(0.016);
    }
  } else if (enText === 'To today') {
    glide = !still;
    if (still) {
      scr = 0;
      frame(0.016);
    }
  } else checkIn();
};
$('far').onsubmit = (e) => {
  e.preventDefault();
  const n = $('na').value.trim();
  if (n && !S.areas.some((a) => a.toLowerCase() === n.toLowerCase())) {
    S.areas.push(n);
    save();
    toast(n + ' added.');
  }
  $('na').value = '';
  $('dEn').close();
};
/* ---------- focus session ---------- */
const left = () => (S.ses ? (S.ses.end ? Math.max(0, S.ses.end - Date.now()) : S.ses.left) : 0);
function startSes(o, m) {
  S.ses = { id: o.id, len: m, end: Date.now() + m * 6e4, left: 0 };
  focus = o.id;
  save();
  render();
}
function sesUI() {
  const on = !!S.ses;
  $('stage').classList.toggle('ses', on);
  $('ses').hidden = $('sbar').hidden = !on;
  if (!on) return;
  const o = find(S.ses.id)?.o;
  if (!o) {
    S.ses = null;
    sesUI();
    return;
  }
  $('snm').textContent = S.ses.end ? '' : 'Paused';
  $('spause').textContent = S.ses.end ? 'Pause' : 'Carry on';
  clock();
}
function clock() {
  if (!S || !S.ses) return;
  const t = Math.ceil(left() / 1000);
  $('clock').textContent = Math.floor(t / 60) + ':' + String(t % 60).padStart(2, '0');
  if (!t && S.ses.end && !$('dEnd').open) endSes();
}
setInterval(clock, 500);
$('spause').onclick = () => {
  if (S.ses.end) {
    S.ses.left = left();
    S.ses.end = null;
  } else S.ses.end = Date.now() + S.ses.left;
  save();
  render();
};
$('fpop').onsubmit = (e) => {
  e.preventDefault();
  const o = readIdea($('pop').value);
  if (!o) return;
  sky.add([o]);
  $('pop').value = '';
  toast("Caught it. It's a star now, so you can let it go.");
};
let lostV = 0;
function endSes() {
  const o = find(S.ses.id).o,
    m = Math.max(0, Math.round((S.ses.len * 6e4 - left()) / 6e4));
  S.ses.left = left();
  S.ses.end = null;
  S.ses.m = m;
  lostV = 0;
  $('endp').textContent = (m ? m + ' min on ' : '') + o.n + '.';
  $('en2').value = o.note || '';
  $('eclose').hidden = count(o) > 0;
  lostUI();
  $('dEnd').showModal();
}
function lostUI() {
  three('lost', ['Not really', 'A bit', 'Completely'], lostV, (v) => {
    lostV = v;
    lostUI();
  });
}
function fin(shut) {
  const o = find(S.ses.id).o,
    m = S.ses.m,
    v = lostV;
  o.note = $('en2').value;
  o.min = (o.min || 0) + m;
  if (m || v) S.log = [...S.log, { d: day(), a: rootOf(o.id)?.area || null, m, v }].slice(-200);
  if (v === 3) {
    S.flow = day();
    S.gain = Math.min(0.4, S.gain + 0.06);
  }
  S.ses = null;
  const p = find(o.id).p;
  focus = p ? p.id : null;
  $('dEnd').dataset.ok = 1;
  $('dEnd').close();
  save();
  render();
  if (shut) close(o);
  else if (v === 3) {
    surge = 0.5;
    if (!still) wave = 3.2;
    toast('That was flow. Your river runs fuller today.');
  } else toast('Saved where you left off.');
}
$('sdone').onclick = endSes;
$('eclose').onclick = () => fin(true);
$('ekeep').onclick = () => fin(false);
$('dEnd').addEventListener('close', () => {
  if ($('dEnd').dataset.ok) delete $('dEnd').dataset.ok;
  else if (S.ses) render();
});
/* ---------- on-device helpers: voice, search by meaning, backup ---------- */
const say = (t) => {
  $('sy').textContent = t;
  $('bkl').firstChild.textContent = t;
};
// A dot on Settings once there's work here that no backup holds.
function backupUI() {
  const b = $('set'),
    due = !S.smp && S.unsaved >= 10;
  b.classList.toggle('due', due);
  b.setAttribute('aria-label', due ? 'Settings. A backup is due' : 'Settings');
  $('bkl').hidden = !!S.smp;
}
$('bkb').onclick = () => {
  showTab('data');
  $('xj').onclick();
};
// Voice and search are separate, optional downloads that run in this browser.
async function extras() {
  for (const [id, type, name, size, first] of [
    ['gv', 'transcribe', 'voice', 48, 'fmic'],
    ['gs', 'embed', 'search by meaning', 39, 'fask'],
  ]) {
    const b = $(id),
      say = (t) => ($('xtm').textContent = t);
    let now; // 'get', 'busy' or 'have'
    const show = (x) => {
      now = x;
      b.textContent = {
        get: 'Get ' + name + ' (' + size + ' MB)',
        busy: 'Cancel ' + name,
        have: 'Remove ' + name + ' (' + size + ' MB)',
      }[x];
      const hide = x === 'have' || (type === 'transcribe' && !canRecord());
      $(first).hidden = hide;
      if (type === 'transcribe') $('fmic2').hidden = hide;
    };
    b.onclick = async () => {
      if (now === 'busy') return halt();
      if (now === 'have') {
        await forget(type);
        show('get');
        storage();
        return say('Removed. It downloads again if you use it.');
      }
      show('busy');
      say('Getting ' + name + ' ready...');
      try {
        await prepare(type, say);
        show('have');
        say('Done. This now works without a connection: ' + name + '.');
        storage();
      } catch (e) {
        show('get');
        if (e?.name === 'AbortError') return say('Stopped.');
        console.error(e);
        say("That didn't finish. Check your connection, then try again.");
      }
    };
    show((await prepared(type)) ? 'have' : 'get');
  }
  $('extras').hidden = false;
}
function localBits() {
  startOffline();
  installUI($);
  backupState().then(say);
  if (oneFile) return;
  extras();
  const go = $('ask'),
    ans = $('ans'),
    mic = $('mic');
  go.hidden = false;
  go.onclick = async () => {
    const q = $('q').value.trim();
    ans.hidden = false;
    if (!q) {
      ans.textContent = 'Type what you\'re after, like "what did I need for the trip".';
      $('q').focus();
      return;
    }
    go.disabled = true;
    ans.textContent = 'Looking...';
    const items = [];
    walk(S.t, (o, p) => {
      if (o.s !== 'gone')
        items.push({
          o,
          p,
          text: [
            o.n,
            p ? 'part of ' + p.n : '',
            o.area || '',
            o.note || '',
            o.when ? 'waiting for ' + o.when : '',
          ]
            .filter(Boolean)
            .join('. '),
        });
    });
    for (const x of S.sky.s) items.push({ idea: x, text: gist(x) });
    try {
      const hits = await searchByMeaning(q, items, (t) => (ans.textContent = t));
      ans.hidden = hits.length > 0;
      if (!hits.length) ans.textContent = 'Nothing close to that.';
      const ul = document.createElement('ul');
      for (const {
        item: { o, p, idea },
      } of hits) {
        if (idea) {
          ul.append(ideaRow(idea));
          continue;
        }
        const li = document.createElement('li'),
          b = document.createElement('button'),
          m = document.createElement('small');
        li.className = 'it';
        b.className = 'nm';
        b.textContent = o.n;
        m.textContent = [
          p ? 'in ' + p.n.toLowerCase() : '',
          o.s === 'done'
            ? 'closed ' + fmt(o.done)
            : o.s === 'parked'
              ? 'parked'
              : o.rep
                ? repText(o)
                : meta(o),
          o.note ? 'Left off: ' + o.note : '',
        ]
          .filter(Boolean)
          .join('. ');
        b.append(m);
        b.onclick = () => {
          $('dList').close();
          if (o.rep) edit(o);
          else {
            if (o.s === 'open') {
              focus = kids(o).length ? o.id : p ? p.id : null;
              render();
            }
            open(o);
          }
        };
        li.append(b);
        ul.append(li);
      }
      $('res').replaceChildren(ul);
    } catch (e) {
      console.error(e);
      ans.textContent = "The search model couldn't load. Check your connection, or search by word above.";
    }
    go.disabled = false;
  };
  wireMic(mic, $('txt'), $('dAdd'));
  wireMic($('imic'), $('itx'), $('dIdea'));
}
// A Speak button that writes into a text box.
function wireMic(mic, t, sheet) {
  if (!canRecord()) return;
  mic.hidden = false;
  let rec = null;
  mic.onclick = async () => {
    if (rec) {
      const r = rec;
      rec = null;
      mic.disabled = true;
      mic.textContent = 'Writing it down...';
      try {
        const x = await r.stop((m) => (mic.textContent = m));
        if (x) {
          t.value = (t.value + ' ' + x).trim();
          t.oninput?.();
          mic.textContent = 'Speak';
        } else mic.textContent = "Didn't catch that. Speak again";
      } catch (e) {
        console.error(e);
        mic.textContent = "Voice couldn't load. Try again";
      }
      mic.disabled = false;
      return;
    }
    try {
      rec = await record();
      mic.textContent = 'Stop and write it down';
    } catch {
      mic.textContent = 'The microphone is off for this page';
    }
  };
  sheet.addEventListener('close', () => {
    rec?.cancel();
    rec = null;
    mic.textContent = 'Speak';
  });
}
/* ---------- settings: colors, import, export ---------- */
const ds = $('dSet');
function themeUI() {
  const t = { ...DEFAULT, ...S.theme };
  $('ths').replaceChildren(
    ...THEMES.map(([n, bg, flame, late]) => {
      const b = document.createElement('button'),
        i = document.createElement('i');
      b.type = 'button';
      b.style.background = bg;
      b.style.color = derive({ bg, flame, late }).css['--ink'];
      i.style.background = `linear-gradient(90deg,${flame} 72%,${late} 72%)`;
      b.append(i, n);
      b.setAttribute('aria-pressed', t.bg === bg && t.flame === flame && t.late === late);
      b.onclick = () => {
        setTheme({ bg, flame, late });
        themeUI();
      };
      return b;
    }),
  );
  $('cb').value = t.bg;
  $('cf').value = t.flame;
  $('cl').value = t.late;
}
function setTheme(t) {
  S.theme = t;
  paintTheme();
  save();
  if (still && gl) frame(0.016);
}
for (const [i, k] of [
  ['cb', 'bg'],
  ['cf', 'flame'],
  ['cl', 'late'],
]) {
  $(i).oninput = (e) => {
    S.theme = { ...DEFAULT, ...S.theme, [k]: e.target.value };
    paintTheme();
    if (still && gl) frame(0.016);
  };
  $(i).onchange = () => {
    save();
    themeUI();
  };
}
// Settings are in tabs. Arrow keys move between them.
const TABS = ['look', 'cal', 'data', 'app'];
function showTab(t, focus) {
  for (const k of TABS) {
    const b = $('b-' + k),
      on = k === t;
    b.setAttribute('aria-selected', on);
    b.tabIndex = on ? 0 : -1;
    $('t-' + k).hidden = !on;
    if (on && focus) b.focus();
  }
  ds.firstElementChild.scrollTop = 0;
}
TABS.forEach((t, i) => {
  $('b-' + t).onclick = () => showTab(t);
  $('b-' + t).onkeydown = (e) => {
    const n = { ArrowRight: 1, ArrowLeft: -1 }[e.key];
    if (!n) return;
    e.preventDefault();
    showTab(TABS[(i + n + TABS.length) % TABS.length], true);
  };
});
// Opens Settings with one control in view.
function settingsAt(id) {
  $('set').onclick();
  showTab($(id).closest('.tab').id.slice(2));
  $(id).scrollIntoView({ block: 'center' });
  $(id).focus();
}
$('set').onclick = () => {
  themeUI();
  $('impr').replaceChildren();
  $('xmsg').textContent = '';
  startUI();
  lookUI();
  sceneUI();
  calList();
  storage();
  soundUI();
  ds.showModal();
  ds.firstElementChild.scrollTop = 0;
};
const say2 = (t) => {
  const p = document.createElement('p');
  p.textContent = t;
  $('impr').replaceChildren(p);
};
function found(text, name) {
  let v;
  try {
    v = parseFile(text, name);
  } catch (e) {
    say2(e instanceof SyntaxError ? "That file looks damaged, so I couldn't read it." : e.message);
    return;
  }
  const a = v.backup ? v.backup.t : v.loops,
    n = tally(a),
    ni = v.backup?.sky?.s?.length || 0,
    box = $('impr'),
    ul = document.createElement('ul'),
    row = document.createElement('div');
  say2(
    'Found ' +
      n +
      (n === 1 ? ' loop' : ' loops') +
      (ni ? ' and ' + ni + (ni === 1 ? ' idea' : ' ideas') : '') +
      (name ? ' in ' + name : '') +
      (v.backup ? '. This is a full backup.' : '.'),
  );
  row.className = 'row';
  for (const o of a.slice(0, 6)) {
    const li = document.createElement('li');
    li.textContent = o.n + (o.c.length ? ' (' + tally(o.c) + ' inside)' : '');
    ul.append(li);
  }
  if (a.length > 6) {
    const li = document.createElement('li');
    li.textContent = 'and ' + (a.length - 6) + ' more';
    ul.append(li);
  }
  const go = (t, f) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.textContent = t;
      b.onclick = f;
      row.append(b);
    },
    fresh = (o) => ({ ...o, id: nid(), c: o.c.map(fresh) }),
    conv = (o) =>
      mk(
        o.n,
        {
          due: o.due,
          note: o.note,
          s: o.done == null ? 'open' : 'done',
          ...(o.done != null && { done: o.done || null }),
        },
        o.c.map(conv),
      ),
    done = (m) => {
      if (v.backup) bringMedia(v.backup.media).then(render);
      ds.close();
      $('impt').value = '';
      focus = null;
      toast(m, true);
    };
  // Someone moving in from another device shouldn't end up mixed in with samples.
  if (!v.backup || !S.smp)
    go(S.smp ? 'Use these, clear the samples' : 'Add to mine', () => {
      change('', () => {
        if (S.smp) empty();
        const got = v.backup ? a.map(fresh) : a.map(conv);
        if (v.backup) mergeSky(v.backup.sky, got);
        S.t.push(...got);
      });
      done(n + ' added.');
    });
  if (v.backup)
    go(S.smp ? 'Move in, clear the samples' : 'Replace mine', () => {
      change('', () => {
        const keepAb = S.about;
        const { media, ...rest } = v.backup;
        S = { ...rest, ses: null, touched: true };
        busyKey = null;
        fill();
        S.about = keepAb;
      });
      paintTheme();
      render();
      done('Backup restored.');
    });
  if (!S.smp && S.t.length) go('Back up mine first', () => $('xj').onclick());
  go('Cancel', () => box.replaceChildren());
  box.append(ul, row);
}
$('impb').onclick = () => $('impf').click();
$('impf').onchange = (e) => {
  const f = e.target.files[0];
  e.target.value = '';
  if (f) take(f, $('impr'));
};
$('impt').oninput = () => {
  const t = $('impt').value;
  if (!t.trim()) $('impr').replaceChildren();
  else if (hasEvents(t)) foundCal([{ name: '', text: t }], $('impr'));
  else found(t, '');
};
// Ideas as plain nested items, for a spreadsheet or checklist.
const ideaLoops = () => {
  const go = (x) => ({
    n: x.n,
    note: [x.note, x.u].filter(Boolean).join('\n'),
    due: null,
    s: 'idea',
    c: sky.kids(x.id).map(go),
  });
  return [
    ...S.sky.g.map((g) => ({ n: g.n, note: '', due: null, s: 'idea', c: sky.members(g.id).map(go) })),
    ...sky.loose().map(go),
  ];
};
/* Photos and sketches travel inside a full backup as text. */
// m is a picture, or a video's still. v is the video itself.
const mediaIds = () => S.sky.s.flatMap((x) => [x.m, x.v]).filter(Boolean);
// Videos come along until there's this much, past which a phone can choke on the file.
const MOST = 15e7;
const mediaSize = async () => {
  let n = 0;
  for (const id of mediaIds()) n += (await getMedia(id))?.data?.byteLength || 0;
  return n;
};
async function withMedia() {
  const media = {},
    big = (await mediaSize()) > MOST;
  for (const id of mediaIds()) {
    const v = await getMedia(id);
    if (!v || (big && /^video/.test(v.type))) continue;
    const b = new Uint8Array(v.data);
    let t = '';
    for (let i = 0; i < b.length; i += 32768) t += String.fromCharCode(...b.subarray(i, i + 32768));
    media[id] = { type: v.type, b64: btoa(t), ...(v.lines && { lines: v.lines }) };
  }
  return { ...S, media };
}
async function bringMedia(media) {
  for (const [id, v] of Object.entries(media || {})) {
    if (!/^(image\/(png|jpeg|webp)|video\/[\w.+-]+(;.*)?)$/.test(v?.type) || typeof v.b64 !== 'string')
      continue;
    const data = Uint8Array.from(atob(v.b64), (c) => c.charCodeAt(0)).buffer;
    await putMedia(id, { type: v.type, data, ...(Array.isArray(v.lines) && { lines: v.lines }) });
  }
}
// Adds another sky beside this one, with new ids so nothing collides.
function mergeSky(k, loopsIn) {
  if (!k?.s?.length) return;
  const m = new Map(),
    id = (x) => (x == null ? null : (m.get(x) ?? (m.set(x, nid()), m.get(x))));
  for (const g of k.g || []) {
    const own = k.s.filter((x) => x.g === g.id && x.p == null),
      [x, y] = patch(S.sky, own);
    S.sky.g.push({ ...g, id: id(g.id), x, y });
    S.sky.s.push(
      ...k.s
        .filter((x1) => x1.g === g.id)
        .map((x1) => ({ ...x1, id: id(x1.id), g: id(x1.g), p: id(x1.p), links: (x1.links || []).map(id) })),
    );
  }
  S.sky.s.push(
    ...k.s
      .filter((x) => x.g == null)
      .map((x) => ({ ...x, id: id(x.id), p: id(x.p), links: (x.links || []).map(id) })),
  );
  walk(loopsIn, (o) => {
    if (o.star) o.star = id(o.star);
    if (o.con) o.con = id(o.con);
  });
}
const saver = async (name, text, type) => {
  if (await shareFile(name, text, type)) return;
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
};
async function out(name, text, type) {
  try {
    await saver(name, text, type);
    $('xmsg').textContent = 'Saved as ' + name + '.';
  } catch (e) {
    $('xmsg').textContent = e?.name === 'AbortError' ? 'Not saved.' : "This browser wouldn't save the file.";
    return false;
  }
  return true;
}
$('xj').onclick = async () => {
  let all;
  try {
    all = JSON.stringify(await withMedia());
  } catch {
    $('xmsg').textContent =
      'Your photos and videos are too big for one backup file. Use Backup without photos and videos, and keep those somewhere else.';
    return;
  }
  if (!(await out('uppvind-backup.json', all, 'application/json'))) return;
  await backedUp();
  say(await backupState());
  S.unsaved = 0;
  backupUI();
  stash();
};
const mb = (n) =>
  n < 1e6 ? 'under 1 MB' : n < 1e9 ? Math.round(n / 1e6) + ' MB' : (n / 1e9).toFixed(1) + ' GB';
async function storage() {
  const n = await mediaSize();
  // Photos and videos grow by a third as text inside the backup.
  const full = JSON.stringify(S).length + (n * 4) / 3;
  $('xtr').hidden = !n;
  $('xbig').hidden = full < 5e7;
  $('xbig').textContent =
    n > MOST
      ? 'You have ' +
        mb(n) +
        ' of photos and videos, too much for one file. A full backup will leave the videos out, so keep those somewhere else.'
      : 'With photos and videos, a full backup is about ' + mb(full) + '. Saving it may take a while.';
  const e = await navigator.storage?.estimate?.().catch(() => null);
  $('stor').hidden = !e?.quota;
  if (!e?.quota) return;
  const [m, p] = $('stor').children;
  m.firstChild.style.width = Math.max(1, Math.min(100, (e.usage / e.quota) * 100)) + '%';
  p.textContent =
    'Using ' +
    mb(e.usage) +
    (n ? ', with ' + mb(n) + ' of photos and videos' : '') +
    '. This browser allows about ' +
    mb(e.quota) +
    '.' +
    (e.usage > e.quota * 0.8 ? " That's nearly full, so save a backup and clear out old videos." : '');
  m.setAttribute('aria-label', p.textContent);
  kept(await navigator.storage.persisted?.());
}
// Browsers can clear a site's data when space runs low, unless they've agreed not to.
function kept(yes) {
  $('stok').textContent = yes
    ? 'This browser has agreed not to clear it when space runs low.'
    : "This browser hasn't agreed to keep it if space runs low, so save backups. Installing the app helps.";
  $('stor').lastElementChild.hidden = !!yes || !navigator.storage.persist;
}
$('stob').onclick = async () => {
  const yes = await navigator.storage.persist();
  kept(yes);
  if (!yes) $('stok').textContent = 'It said no for now. Browsers often agree once the app is installed.';
};
$('xt').onclick = async () => {
  if (await out('uppvind-backup-no-media.json', JSON.stringify(S), 'application/json'))
    $('xmsg').textContent =
      'Saved everything but the photos and videos. Those are still only on this device.';
};
if (canSend()) $('sndr').hidden = $('sndp').hidden = false;
$('snd').onclick = async () => {
  try {
    await sendFile('uppvind-backup', JSON.stringify(await withMedia()));
    $('xmsg').textContent = 'Sent. Choose the file on the other device, under Bring loops in.';
  } catch (e) {
    $('xmsg').textContent =
      e?.name === 'AbortError' ? 'Not sent.' : "This browser wouldn't share it. Try Full backup instead.";
  }
};
$('xc').onclick = () =>
  out('uppvind-loops.csv', '\ufeff' + toCsv([...S.t, ...ideaLoops()], repText), 'text/csv');
$('xm').onclick = () => out('uppvind-loops.md', toMarkdown([...S.t, ...ideaLoops()]), 'text/markdown');
$('xi').onclick = () => out('uppvind-due-dates.ics', toIcs(S.t), 'text/calendar');
/* ---------- looking back on a day ---------- */
function lookBack() {
  const d = day(),
    shut = [],
    rp = S.hist[d] || 0,
    mn = S.log.filter((l) => l.d === d).reduce((a, l) => a + (l.m || 0), 0);
  S.eve = d;
  save(false);
  tip();
  walk(S.t, (o, p) => o.s === 'done' && o.done === d && shut.push([o, p]));
  const gold = shut.filter(
    ([o]) => o.star && S.sky.s.some((x) => x.id === o.star && sky.state(x) === 'done'),
  );
  $('dysum').textContent =
    [
      shut.length ? 'You closed ' + shut.length + (shut.length > 1 ? ' loops' : ' loop') : '',
      gold.length ? gold.length + (gold.length > 1 ? ' stars turned gold' : ' star turned gold') : '',
      rp ? rp + ' repeating done' : '',
      mn ? mn + ' minutes of focus' : '',
    ]
      .filter(Boolean)
      .join(', ') + (shut.length || rp || mn ? '.' : 'Nothing closed today. Some days are like that.');
  $('dyl').replaceChildren(
    ...shut.map(([o, p]) => {
      const li = document.createElement('li');
      li.textContent = o.n;
      if (gold.some(([g]) => g === o)) li.className = 'gold';
      if (p) {
        const m = document.createElement('small');
        m.textContent = 'in ' + p.n.toLowerCase();
        li.append(m);
      }
      return li;
    }),
  );
  // The one most likely to be picked up tomorrow.
  const next = roots().find((o) => !o.rep);
  $('dynl').hidden = !next;
  if (next) {
    $('dynl').firstElementChild.textContent = 'For tomorrow, where did you leave off on ' + next.n + '?';
    $('dyn').value = next.note || '';
    $('dyn').oninput = () => {
      const f = find(next.id);
      if (f) f.o.note = $('dyn').value;
      save();
    };
  }
  heavy();
  $('dygo').hidden = !gl || !shut.length;
  if (!$('dDay').open) $('dDay').showModal();
  $('h1y').focus({ preventScroll: true });
}
// What's pulling hardest, with a way to set each down for the night.
function heavy(said) {
  const d = day(),
    box = $('dyp'),
    h = document.createElement('h3'),
    ul = document.createElement('ul'),
    a = roots()
      .filter((o) => !o.rep)
      .sort((x, y) => drain(y) - drain(x))
      .slice(0, 3);
  box.replaceChildren();
  if (said) {
    const p = document.createElement('p');
    p.setAttribute('role', 'status');
    p.textContent = said;
    box.append(p);
  }
  if (!a.length) return;
  h.textContent = 'Still pulling. Set any of it down?';
  for (const o of a) {
    const li = document.createElement('li'),
      b = document.createElement('b'),
      r = document.createElement('div');
    li.className = 'need';
    b.textContent = o.n;
    r.className = 'row';
    for (const [t, f] of [
      ['Park until tomorrow', () => (park(o, d + 1), heavy(o.n + ' is parked until tomorrow.'))],
      ['Let it go', () => (letGo(o), heavy('You let go of ' + o.n + '.'))],
    ]) {
      const x = document.createElement('button');
      x.textContent = t;
      x.setAttribute('aria-label', t + ': ' + o.n);
      x.onclick = f;
      r.append(x);
    }
    li.append(b, r);
    ul.append(li);
  }
  box.append(h, ul);
}
$('dDay').addEventListener('close', render);
$('lb').onclick = () => {
  $('dEn').close();
  lookBack();
};
$('dygo').onclick = () => {
  $('dDay').close();
  toToday();
  if (still) look.a = look.b = 0;
  toNow = false;
  // As far as the last thing closed today.
  const n = closedOn()[day()]?.length || 0;
  drift = Math.max(PB, PR[n - 1]?.i ?? PB);
  if (still) frame(0.016);
};
// The river and sky as they are, without labels. Nothing leaves the device unless it's shared.
async function picture() {
  if (!gl) return;
  const c = document.createElement('canvas'),
    x = c.getContext('2d'),
    was = sharp;
  sharp = Math.max(1, 2 / Math.min(1.75, devicePixelRatio || 1));
  size();
  // Drawn and copied in one go, before the browser clears it.
  frame(0.0001);
  c.width = cv.width;
  c.height = cv.height;
  x.drawImage(cv, 0, 0);
  x.drawImage($('sky'), 0, 0, c.width, c.height);
  sharp = was;
  size();
  const b = await new Promise((r) => c.toBlob(r, 'image/png'));
  try {
    await saver('uppvind-river.png', b, 'image/png');
    toast('Picture saved.');
  } catch (e) {
    if (e?.name !== 'AbortError') toast("This browser wouldn't save the picture.");
  }
}
$('pic').onclick = () => {
  ds.close();
  picture();
};
$('dypic').onclick = () => {
  $('dDay').close();
  picture();
};
const soundUI = () =>
  chips(
    'snc',
    [
      ['Off', 'off'],
      ['Chimes', 'touch'],
      ['Chimes and river', 'river'],
    ],
    S.sound || 'off',
    (v) => {
      S.sound = v;
      save(false);
      setSound(v);
      soundUI();
      if (v !== 'off') setTimeout(() => play('close'), 120);
    },
  );
// Sound needs a tap before a browser allows it, so it starts with the first one.
addEventListener('pointerup', () => S.sound && S.sound !== 'off' && setSound(S.sound), { once: true });
addEventListener('keydown', () => S.sound && S.sound !== 'off' && setSound(S.sound), { once: true });
/* ---------- run ---------- */
// Dots drawn for each point on the screen. Never below one, which looks blocky.
const pixels = () => {
  const top = Math.min(1.75, devicePixelRatio || 1);
  return Math.max(Math.min(1, top), top * sharp);
};
function size() {
  W = $('stage').clientWidth || 390;
  H = $('stage').clientHeight || 700;
  U = Math.min(W, H * 0.72);
  hz = hz0();
  eye.size(W, H, hz0());
  sky.size(W, H, hz0());
  if (S) past();
  const r = pixels();
  cv.width = W * r;
  cv.height = H * r;
  if (gl) {
    gl.viewport(0, 0, cv.width, cv.height);
    targets();
  }
  if (still && gl && P) frame(0.016);
}
const api = {
  S: () => S,
  TH: () => TH,
  still: () => still,
  mk,
  nid,
  walk,
  change,
  save,
  stash,
  render,
  toast,
  learn,
  host,
  gist,
  embed,
  canEmbed: () => prepared('embed'),
  eye,
  mid,
  land,
  impact() {
    play('land');
    surge = Math.min(0.8, surge + 0.35);
    if (!still) wave = 3.2;
    navigator.vibrate?.(24);
  },
  redraw: () => (gl ? (sky.full ? sky.draw(0.016, 0) : frame(0.016)) : sky.draw(0.016, 0)),
  // Changes that can be undone, without a message of their own.
  quiet(f) {
    undoS = JSON.stringify(S);
    f();
    save();
    render();
  },
  showLoop(o) {
    const f = find(o.id);
    if (!f) return;
    up = false;
    focus = kids(o).length ? o.id : f.p ? f.p.id : null;
    render();
    open(o);
  },
  toRiver(l, n) {
    S.tips.adopt = 1;
    l.at = Date.now();
    walk([l], (o) => (o.at = l.at));
    // Back to today, facing ahead, with this one first in line until tomorrow.
    up = lens = false;
    focus = null;
    av = 0;
    toNow = look.home = true;
    if (still) {
      adv = 0;
      look.a = look.b = 0;
      look.home = toNow = false;
    }
    change(n + ' is in the river. Its star is burning.', () => {
      S.t.push(l);
      S.front = { id: l.id, d: day() };
    });
  },
};
const sky = makeSky(api),
  ideas = wireIdeas(api, sky);
// Without 3D graphics there's no river to keep time, so the sky runs its own clock.
function openSky(t = null) {
  up = false;
  focus = null;
  render();
  sky.open(t);
  if (gl || still) return;
  let p = performance.now();
  const go2 = (n) => {
    sky.draw(Math.min(0.05, (n - p) / 1000), 0);
    p = n;
    if (sky.on) requestAnimationFrame(go2);
    else {
      sky.draw(5, 0);
      rise(true);
      lens = true;
      render();
    }
  };
  requestAnimationFrame(go2);
}
let prev = 0,
  run = false;
function go() {
  if (run || !gl) return;
  run = true;
  prev = performance.now();
  requestAnimationFrame(tick);
}
// Draws with fewer pixels when a device can't keep up, so touch stays quick and
// the battery cool. It only steps down, since going back and forth would flicker.
let slow = 0,
  seenF = 0;
function pace(ms) {
  if (ms > 250 || document.hidden) return;
  slow += ms;
  if (++seenF < 80) return;
  const avg = slow / seenF,
    was = pixels();
  slow = seenF = 0;
  if (avg < 27 || was <= 1) return;
  sharp *= 0.8;
  size();
}
function tick(n) {
  if (still) {
    run = false;
    return;
  }
  pace(n - prev);
  flowing(fl + surge);
  const d = Math.min(0.05, (n - prev) / 1000);
  prev = n;
  // Asked for first, so one bad frame can't stop the river.
  requestAnimationFrame(tick);
  // A good day runs wide and unhurried. Its power is in the swell, not the speed.
  ease(calm, 'k', mood() === 3 ? 1 : 0, d, 1.2);
  T += d * (0.75 + fl * 0.95 + surge * 1.8) * (1 - 0.36 * calm.k);
  if (Math.random() < 0.002 && dawn()) render();
  if (sky.full) sky.draw(d, 0);
  else frame(d);
}
load(await read(KEY));
fill();
paintTheme();
followMotion();
dawn();
if (S.ses) focus = S.ses.id;
const ro = new ResizeObserver(size);
if (gl) {
  initGL();
  fl = flow();
  ch = channel();
  size();
  ro.observe($('stage'));
  render();
  go();
  cv.addEventListener('webglcontextlost', (e) => {
    e.preventDefault();
  });
  cv.addEventListener('webglcontextrestored', () => {
    loc = {};
    initGL();
    size();
  });
} else {
  size();
  ro.observe($('stage'));
  render();
  $('loops').hidden = true;
  $('lens').style.display = $('up').style.display = 'none';
}
if (S.list || !gl) {
  rise(true);
  lens = true;
  render();
}
localBits();
tidyMedia(new Set(S.sky.s.flatMap((x) => [x.m, x.v]).filter(Boolean)));
if (!S.about) about();
else if (!S.ses && !mood()) checkIn(true);
