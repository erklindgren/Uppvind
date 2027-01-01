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

// A low check-in caps the river. It is never taken off again on top of what
// open loops already draw: whichever is thinner wins, not both.
export function river({ mood = 0, load = 0, carried = 0, boost = 1 }) {
  const level = 1.05 - drag(load) + Math.min(0.4, carried);
  if (mood === LOW) return Math.min(0.72, level) * boost;
  return level * (mood === GOOD ? 1.16 : 1) * boost;
}
