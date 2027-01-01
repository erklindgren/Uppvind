// How open loops and a check-in turn into the strength of the river.
// These numbers are design choices, not measurements.
export const LOW = 1;
export const GOOD = 3;

// One loop's pull. Overdue adds to it, for up to a week. On a low day that extra
// pull pauses, so the check-in never makes lateness hurt more.
export function pull(loop, daysLate, openInside, mood) {
  const inside = openInside(loop).reduce((s, k) => s + pull(k, daysLate, openInside, mood) * 0.5, 0);
  const late = mood === LOW ? 0 : Math.min(7, daysLate(loop));
  return (0.035 + inside) * (1 + late * 0.3);
}

// The drain levels off as loops pile up but never goes flat, so closing one
// always shows, even with fifty open.
export const drag = (load) => 0.62 * (1 - Math.exp(-load / 0.5));

// How much room today has: the channel the river runs in. Your check-in sets it
// and a booked-up day narrows it. The narrower of the two wins, never both.
// space is 1 on a usual day, less when time is tight, more when it's open.
export function capacity({ mood = 0, space = 1 }) {
  const usual = 1.1 * space;
  return mood === LOW ? Math.min(0.72, usual) : usual * (mood === GOOD ? 1.22 : 1);
}
// Time already taken, in minutes, as space. Eight booked hours leave 60%.
export const spaceFor = (booked) => 1 - 0.4 * Math.min(1, booked / 480);

// Throughput: the fire actually moving. Open loops draw it down and closing them
// gives it back, but it can't be more than the channel holds. Only getting lost
// in something (boost) lifts it over the banks.
export function river({ mood = 0, load = 0, carried = 0, boost = 1, space = 1 }) {
  const level = (1.05 - drag(load) + Math.min(0.4, carried)) * (mood === GOOD ? 1.16 : 1);
  return Math.min(capacity({ mood, space }), level) * boost;
}

// What the two together say about today.
export function reading(room, fill) {
  const wide = room >= 0.95,
    full = fill >= 0.78;
  if (wide && full) return 'Room, and a river to match. A good day for a big one.';
  if (wide)
    return "There's room today, but open loops are drawing your river off. Closing or parking a few brings it back.";
  if (full) return "A narrower day, and you're filling it. That's plenty.";
  return 'A narrow day, and loops are drawing on it too. Setting one down will help more than pushing.';
}

// How far downstream something due in this many days sits, in steps of about one
// loop. Each step covers more time the farther out you look.
export const ahead = (days) =>
  days <= 1 ? Math.max(0, days) : days <= 7 ? 1 + (days - 1) * 0.22 : 2.32 + Math.log2(days / 7) * 0.8;

// Places loops in order. Each takes its date's distance, or the next free step.
export function along(days) {
  let last = -1;
  return days.map((d) => (last = Math.max(last + 1, d == null ? 0 : ahead(d))));
}
