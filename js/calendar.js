// Reads exported calendars (.ics, or a .zip of them) into plain days, including
// repeating events and time zones. Keeps only titles and times: no guests,
// places or descriptions. No page access here, so it is easy to test.
const DAY = 864e5;
const MIN = 6e4;
const MAX = 6000;
const WD = { SU: 0, MO: 1, TU: 2, WE: 3, TH: 4, FR: 5, SA: 6 };

// Outlook writes Windows time zone names. These are the common ones.
const WINDOWS = {
  'Eastern Standard Time': 'America/New_York',
  'Central Standard Time': 'America/Chicago',
  'Mountain Standard Time': 'America/Denver',
  'US Mountain Standard Time': 'America/Phoenix',
  'Pacific Standard Time': 'America/Los_Angeles',
  'Alaskan Standard Time': 'America/Anchorage',
  'Hawaiian Standard Time': 'Pacific/Honolulu',
  'Atlantic Standard Time': 'America/Halifax',
  'GMT Standard Time': 'Europe/London',
  'Greenwich Standard Time': 'Atlantic/Reykjavik',
  'W. Europe Standard Time': 'Europe/Berlin',
  'Central Europe Standard Time': 'Europe/Budapest',
  'Central European Standard Time': 'Europe/Warsaw',
  'Romance Standard Time': 'Europe/Paris',
  'FLE Standard Time': 'Europe/Kiev',
  'GTB Standard Time': 'Europe/Bucharest',
  'E. South America Standard Time': 'America/Sao_Paulo',
  'India Standard Time': 'Asia/Kolkata',
  'China Standard Time': 'Asia/Shanghai',
  'Tokyo Standard Time': 'Asia/Tokyo',
  'AUS Eastern Standard Time': 'Australia/Sydney',
  'New Zealand Standard Time': 'Pacific/Auckland',
};

/* ---------- time zones ---------- */
// A "wall" time is what the clock on the wall says, stored as if it were UTC.
const clocks = new Map();
function clock(zone) {
  if (!clocks.has(zone)) {
    let f = null;
    try {
      f = new Intl.DateTimeFormat('en-US', {
        timeZone: WINDOWS[zone] || zone,
        hourCycle: 'h23',
        year: 'numeric',
        month: 'numeric',
        day: 'numeric',
        hour: 'numeric',
        minute: 'numeric',
      });
    } catch {}
    clocks.set(zone, f);
  }
  return clocks.get(zone);
}
function toWall(ms, zone) {
  const p = {};
  for (const x of clock(zone).formatToParts(ms)) p[x.type] = +x.value;
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute);
}
function fromWall(wall, zone) {
  let ms = wall;
  for (let i = 0; i < 2; i++) ms = wall - (toWall(ms, zone) - ms);
  return ms;
}

/* ---------- reading lines ---------- */
const plain = (s) =>
  s
    .replace(/\\n/gi, ' ')
    .replace(/\\([,;\\])/g, '$1')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);

// { wall, all, zone }. A zone of null means "whatever clock the reader is on".
function when(v, params, fallback) {
  const m = v.trim().match(/^(\d{4})(\d\d)(\d\d)(?:T(\d\d)(\d\d)(\d\d)?(Z)?)?$/);
  if (!m) return null;
  const wall = Date.UTC(+m[1], m[2] - 1, +m[3], +(m[4] || 0), +(m[5] || 0));
  if (!m[4]) return { wall, all: true, zone: null };
  const zone = m[7] ? 'UTC' : (params.TZID || '').replace(/^"|"$/g, '') || fallback;
  return { wall, all: false, zone: zone && clock(zone) ? zone : null };
}
function span(v) {
  const m = v.match(/^([+-])?P(?:(\d+)W)?(?:(\d+)D)?(?:T(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?)?$/);
  if (!m || m[1] === '-') return 0;
  return (+(m[2] || 0) * 10080 + +(m[3] || 0) * 1440 + +(m[4] || 0) * 60 + +(m[5] || 0)) * MIN;
}
function blocks(text) {
  const out = [],
    head = {};
  let cur = null,
    depth = 0;
  for (const l of text.replace(/\r?\n[ \t]/g, '').split(/\r?\n/)) {
    const m = l.match(/^([A-Za-z0-9-]+)((?:;[^=:;]+=(?:"[^"]*"|[^:;]*))*):(.*)$/);
    if (!m) continue;
    const k = m[1].toUpperCase(),
      v = m[3];
    if (k === 'BEGIN' && cur) depth++;
    else if (k === 'BEGIN' && v.toUpperCase() === 'VEVENT') cur = {};
    else if (k === 'END' && cur && depth) depth--;
    else if (k === 'END' && cur) {
      out.push(cur);
      cur = null;
    } else if (cur && !depth) {
      const params = {};
      for (const p of m[2].matchAll(/;([^=]+)=("[^"]*"|[^;]*)/g)) params[p[1].toUpperCase()] = p[2];
      (cur[k] ??= []).push({ v, params });
    } else if (!cur) head[k] ??= v;
  }
  return { head, events: out };
}

/* ---------- repeating ---------- */
const wd = (d) => (((d + 4) % 7) + 7) % 7;
const ymd = (d) => {
  const x = new Date(d * DAY);
  return [x.getUTCFullYear(), x.getUTCMonth(), x.getUTCDate()];
};
const num = (y, m, d) => Math.round(Date.UTC(y, m, d) / DAY);
const KNOWN = /^(FREQ|INTERVAL|COUNT|UNTIL|BYDAY|BYMONTHDAY|BYMONTH|BYSETPOS|WKST)$/;

// The days a rule lands on, in order, up to the last day wanted. Null if the
// rule uses something this doesn't understand.
export function repeatDays(rule, start, last) {
  const r = {};
  for (const p of rule.toUpperCase().split(';').filter(Boolean)) {
    const [k, v] = p.split('=');
    if (!KNOWN.test(k) && !k.startsWith('X-')) return null;
    r[k] = v;
  }
  if (!/^(DAILY|WEEKLY|MONTHLY|YEARLY)$/.test(r.FREQ)) return null;
  const step = Math.max(1, +(r.INTERVAL || 1)),
    count = r.COUNT ? +r.COUNT : Infinity,
    by = (r.BYDAY || '')
      .split(',')
      .filter(Boolean)
      .map((x) => x.match(/^([+-]?\d+)?([A-Z]{2})$/))
      .filter(Boolean)
      .map((m) => [m[1] ? +m[1] : 0, WD[m[2]]]),
    list = (k) => (r[k] ? r[k].split(',').map(Number) : null),
    months = list('BYMONTH'),
    mdays = list('BYMONTHDAY'),
    pos = list('BYSETPOS'),
    wk = WD[r.WKST] ?? 1,
    [y0, m0, d0] = ymd(start),
    out = [];
  let made = 0;
  const inMonth = (d) => !months || months.includes(ymd(d)[1] + 1);
  const hitsDate = (d) => {
    if (!mdays) return true;
    const [y, m, n] = ymd(d),
      size = ymd(num(y, m + 1, 0))[2];
    return mdays.some((k) => (k > 0 ? k === n : size + k + 1 === n));
  };
  // Days in [a, b] matching BYDAY, where "2TU" counts within that range.
  const pick = (a, b) => {
    const s = [];
    for (let d = a; d <= b; d++) {
      const ok =
        !by.length ||
        by.some(([n, w]) => {
          if (w !== wd(d)) return false;
          return !n || (n > 0 ? Math.floor((d - a) / 7) + 1 === n : Math.floor((b - d) / 7) + 1 === -n);
        });
      if (ok && hitsDate(d) && inMonth(d)) s.push(d);
    }
    return s;
  };
  for (let i = 0; i < 40000; i++) {
    let set, from;
    if (r.FREQ === 'DAILY') {
      from = start + i * step;
      set =
        (!by.length || by.some(([, w]) => w === wd(from))) && hitsDate(from) && inMonth(from) ? [from] : [];
    } else if (r.FREQ === 'WEEKLY') {
      from = start - ((wd(start) - wk + 7) % 7) + i * step * 7;
      const days = by.length ? by.map(([, w]) => w) : [wd(start)];
      set = [0, 1, 2, 3, 4, 5, 6].map((k) => from + k).filter((d) => days.includes(wd(d)) && inMonth(d));
    } else if (r.FREQ === 'MONTHLY') {
      const m = m0 + i * step;
      from = num(y0, m, 1);
      const end = num(y0, m + 1, 0);
      if (by.length || mdays) set = pick(from, end);
      else set = from + d0 - 1 <= end && inMonth(from) ? [from + d0 - 1] : [];
    } else {
      const y = y0 + i * step;
      from = num(y, 0, 1);
      set = [];
      if (by.length && !months && !mdays) set = pick(from, num(y, 11, 31));
      else
        for (const m of months
          ? months.map((x) => x - 1)
          : mdays
            ? [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11]
            : [m0]) {
          const a = num(y, m, 1),
            b = num(y, m + 1, 0);
          if (by.length || mdays) set.push(...pick(a, b));
          else if (a + d0 - 1 <= b) set.push(a + d0 - 1);
        }
      set.sort((a, b) => a - b);
    }
    if (from > last) break;
    if (pos) set = set.filter((_, k) => pos.includes(k + 1) || pos.includes(k - set.length));
    for (const d of set) {
      if (d < start) continue;
      if (d > last || ++made > count) return out;
      out.push(d);
    }
  }
  return out;
}

/* ---------- a whole calendar ---------- */
// from and to are whole days since 1970. Returns one entry per event per day:
// { t: title, d: day, a: start minute, b: end minute, f: 1 if marked free }.
// All-day events have no a or b.
export function readCalendar(text, { from, to, name = '', zone } = {}) {
  const here = zone || Intl.DateTimeFormat().resolvedOptions().timeZone,
    { head, events } = blocks(text.replace(/^\uFEFF/, '')),
    base = head['X-WR-TIMEZONE'] && clock(head['X-WR-TIMEZONE']) ? head['X-WR-TIMEZONE'] : null,
    out = [],
    moved = new Map();
  let odd = 0;
  const real = (w) => (w.all ? w.wall : fromWall(w.wall, w.zone || here)),
    all = (e, k) =>
      (e[k] || []).flatMap(({ v, params }) =>
        v
          .split(',')
          .map((x) => when(x.split('/')[0], params, base))
          .filter(Boolean),
      );
  // One changed date in a series replaces the original on that date.
  for (const e of events)
    for (const w of all(e, 'RECURRENCE-ID')) {
      const id = e.UID?.[0].v;
      if (!moved.has(id)) moved.set(id, new Set());
      moved.get(id).add(real(w));
    }
  const add = (t, ms, len, allDay, free) => {
    const w = allDay ? ms : toWall(ms, here),
      first = Math.floor(w / DAY),
      end = w + len,
      lastDay = Math.max(first, Math.ceil(end / DAY) - 1);
    for (let d = Math.max(first, from); d <= Math.min(lastDay, to) && out.length < MAX; d++) {
      const x = { t, d };
      if (!allDay) {
        x.a = Math.max(0, Math.round((w - d * DAY) / MIN));
        x.b = Math.min(1440, Math.round((end - d * DAY) / MIN));
      }
      if (free) x.f = 1;
      out.push(x);
    }
  };
  for (const e of events) {
    const s = e.DTSTART && when(e.DTSTART[0].v, e.DTSTART[0].params, base);
    if (!s || /^CANCELLED$/i.test(e.STATUS?.[0].v || '')) continue;
    const t = plain(e.SUMMARY?.[0].v || '') || 'Busy',
      fin = e.DTEND && when(e.DTEND[0].v, e.DTEND[0].params, base),
      len = Math.max(0, fin ? real(fin) - real(s) : e.DURATION ? span(e.DURATION[0].v) : s.all ? DAY : 0),
      free = /^TRANSPARENT$/i.test(e.TRANSP?.[0].v || ''),
      skip = new Set(all(e, 'EXDATE').map(real)),
      over = e['RECURRENCE-ID'] ? null : moved.get(e.UID?.[0].v),
      startDay = Math.floor(s.wall / DAY),
      time = s.wall - startDay * DAY;
    let starts = [real(s)];
    if (e.RRULE && !e['RECURRENCE-ID']) {
      const days = repeatDays(e.RRULE[0].v, startDay, to + 1);
      if (!days) odd++;
      else {
        const u = e.RRULE[0].v.match(/UNTIL=([0-9TZ]+)/i),
          until = u && when(u[1].toUpperCase(), {}, s.zone),
          cap = until ? (until.all ? real({ ...s, wall: until.wall + DAY - MIN }) : real(until)) : Infinity;
        starts = days.map((d) => real({ ...s, wall: d * DAY + time })).filter((ms) => ms <= cap);
      }
    }
    for (const w of all(e, 'RDATE')) starts.push(real(w));
    for (const ms of new Set(starts)) if (!skip.has(ms) && !over?.has(ms)) add(t, ms, len, s.all, free);
  }
  out.sort((a, b) => a.d - b.d || (a.a ?? -1) - (b.a ?? -1));
  const label =
    plain(head['X-WR-CALNAME'] || '') || name.replace(/\.[a-z]+$/i, '').slice(0, 60) || 'Calendar';
  return { n: label, from, to, ev: out, total: events.length, odd };
}

export const hasEvents = (text) => /^BEGIN:VEVENT\s*$/im.test(text);

// Minutes that are really taken. Overlapping meetings count once, and all-day
// or "free" events don't count.
export function booked(list) {
  let sum = 0,
    till = -1;
  for (const e of list.filter((x) => x.a != null && !x.f).sort((p, q) => p.a - q.a)) {
    if (e.b > till) sum += e.b - Math.max(e.a, till);
    till = Math.max(till, e.b);
  }
  return sum;
}

/* ---------- zip files ---------- */
// Google exports all calendars as a zip. Returns the .ics files inside as text.
export async function unzip(buffer, limit = 6e7) {
  const v = new DataView(buffer),
    bytes = new Uint8Array(buffer),
    out = [];
  let i = buffer.byteLength - 22;
  while (i >= 0 && v.getUint32(i, true) !== 0x06054b50) i--;
  if (i < 0) throw new Error("That zip file looks damaged, so I couldn't read it.");
  const n = v.getUint16(i + 10, true);
  let p = v.getUint32(i + 16, true),
    left = limit;
  for (let k = 0; k < n && v.getUint32(p, true) === 0x02014b50; k++) {
    const how = v.getUint16(p + 10, true),
      size = v.getUint32(p + 20, true),
      nl = v.getUint16(p + 28, true),
      at = v.getUint32(p + 42, true),
      name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nl));
    p += 46 + nl + v.getUint16(p + 30, true) + v.getUint16(p + 32, true);
    if (!/\.ics$/i.test(name) || /(^|\/)(\.|__MACOSX)/.test(name) || (how && how !== 8)) continue;
    const s = at + 30 + v.getUint16(at + 26, true) + v.getUint16(at + 28, true);
    let stream = new Blob([bytes.subarray(s, s + size)]).stream();
    if (how) stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
    const parts = [];
    for (let r = stream.getReader(), c = await r.read(); !c.done; c = await r.read()) {
      left -= c.value.length;
      if (left < 0) throw new Error('That zip file is too big to read here.');
      parts.push(c.value);
    }
    out.push({ name: name.split('/').pop(), text: await new Blob(parts).text() });
  }
  return out;
}
