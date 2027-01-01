import assert from 'node:assert/strict';
import test from 'node:test';
import { deflateRawSync } from 'node:zlib';
import { booked, readCalendar, repeatDays, unzip } from '../js/calendar.js';

const day = (s) => Math.round(Date.parse(s) / 864e5);
const cal = (...events) =>
  [
    'BEGIN:VCALENDAR',
    'X-WR-CALNAME:Family',
    ...events.flatMap((e) => ['BEGIN:VEVENT', ...e, 'END:VEVENT']),
    'END:VCALENDAR',
  ].join('\r\n');
const read = (text, from = '2027-01-01', to = '2027-06-30', zone = 'America/Chicago') =>
  readCalendar(text, { from: day(from), to: day(to), zone });

test('a weekly meeting keeps its time through a clock change', () => {
  const c = read(
    cal([
      'SUMMARY:Standup',
      'DTSTART;TZID=America/Chicago:20270305T090000',
      'DTEND;TZID=America/Chicago:20270305T093000',
      'RRULE:FREQ=WEEKLY;COUNT=3',
    ]),
  );
  assert.deepEqual(
    c.ev.map((e) => [e.d, e.a, e.b]),
    ['2027-03-05', '2027-03-12', '2027-03-19'].map((x) => [day(x), 540, 570]),
  );
  assert.equal(c.n, 'Family');
});

test('moved, skipped and cancelled dates are respected', () => {
  const c = read(
    cal(
      [
        'UID:1',
        'SUMMARY:Class',
        'DTSTART:20270104T160000Z',
        'DTEND:20270104T170000Z',
        'RRULE:FREQ=WEEKLY;UNTIL=20270125T160000Z',
        'EXDATE:20270111T160000Z',
      ],
      [
        'UID:1',
        'SUMMARY:Class, moved',
        'RECURRENCE-ID:20270118T160000Z',
        'DTSTART:20270119T180000Z',
        'DTEND:20270119T190000Z',
      ],
      ['UID:2', 'SUMMARY:Gone', 'STATUS:CANCELLED', 'DTSTART:20270105T160000Z'],
    ),
  );
  assert.deepEqual(
    c.ev.map((e) => [e.t, e.d, e.a]),
    [
      ['Class', day('2027-01-04'), 600],
      ['Class, moved', day('2027-01-19'), 720],
      ['Class', day('2027-01-25'), 600],
    ],
  );
});

test('all-day trips cover each day and take no hours', () => {
  const c = read(cal(['SUMMARY:Trip', 'DTSTART;VALUE=DATE:20270108', 'DTEND;VALUE=DATE:20270111']));
  assert.deepEqual(
    c.ev.map((e) => e.d),
    [day('2027-01-08'), day('2027-01-09'), day('2027-01-10')],
  );
  assert.equal(booked(c.ev), 0);
});

test('an event past midnight is split between its days', () => {
  const c = read(
    cal(['SUMMARY:Night shift', 'DTSTART;TZID=America/Chicago:20270108T220000', 'DURATION:PT8H']),
  );
  assert.deepEqual(
    c.ev.map((e) => [e.a, e.b]),
    [
      [1320, 1440],
      [0, 360],
    ],
  );
});

test('reminders inside an event do not change it, and Outlook zones work', () => {
  const c = read(
    cal([
      'SUMMARY:Call\\, weekly',
      'DTSTART;TZID="Eastern Standard Time":20270108T100000',
      'DTEND;TZID="Eastern Standard Time":20270108T110000',
      'BEGIN:VALARM',
      'SUMMARY:Alarm',
      'DURATION:PT5M',
      'END:VALARM',
    ]),
  );
  assert.deepEqual(c.ev, [{ t: 'Call, weekly', d: day('2027-01-08'), a: 540, b: 600 }]);
});

test('overlapping and free events are not counted twice', () => {
  assert.equal(
    booked([{ a: 540, b: 600 }, { a: 570, b: 660 }, { a: 580, b: 590 }, { a: 700, b: 760, f: 1 }, {}]),
    120,
  );
});

test('a rule it cannot read says so instead of guessing', () => {
  assert.equal(repeatDays('FREQ=YEARLY;BYWEEKNO=20', 0, 999), null);
  const c = read(cal(['SUMMARY:Odd', 'DTSTART;VALUE=DATE:20270108', 'RRULE:FREQ=YEARLY;BYWEEKNO=20']));
  assert.equal(c.odd, 1);
  assert.equal(c.ev.length, 1);
});

test('reads the zip that Google exports', async () => {
  const body = Buffer.from(cal(['SUMMARY:Dinner', 'DTSTART;VALUE=DATE:20270108'])),
    data = deflateRawSync(body),
    name = Buffer.from('family@example.com.ics');
  const local = Buffer.alloc(30),
    central = Buffer.alloc(46),
    end = Buffer.alloc(22);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(8, 8);
  local.writeUInt16LE(name.length, 26);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(8, 10);
  central.writeUInt32LE(data.length, 20);
  central.writeUInt16LE(name.length, 28);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(1, 10);
  end.writeUInt32LE(30 + name.length + data.length, 16);
  const b = Buffer.concat([local, name, data, central, name, end]);
  const files = await unzip(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
  assert.equal(files[0].name, 'family@example.com.ics');
  assert.equal(read(files[0].text).ev[0].t, 'Dinner');
  await assert.rejects(unzip(new ArrayBuffer(40)), /damaged/);
});
