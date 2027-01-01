// Works out what an entry is from how it's written: an idea, a loop to close, or
// something that repeats. Always a guess that can be changed with one tap.
const DO = new Set(
  (
    'add answer apply arrange ask assemble back bake bathe book borrow bring brush buy call cancel change charge check choose ' +
    'clean clear close collect compare complete confirm contact cook copy cut decide delete deliver deposit dig do donate ' +
    'download draft drive drop edit email empty exercise fetch file fill find finish fix fold follow get give go grab hang haul ' +
    'help hire install invite iron join learn leave mail make measure meditate meet message mop mow move open order organize ' +
    'pack paint pay pick plan plant post practice prep prepare print prune pull put read refill register remind remove renew ' +
    'repair replace reply report research reserve respond return review rewrite run sand schedule scan sell send set ship shop ' +
    'show sign sort start stop store stretch submit sweep swap take talk tell test text throw tidy trim try turn update upload ' +
    'vacuum visit wash watch water weed wipe work wrap write'
  ).split(' '),
);
const MUSING =
  /^(maybe|perhaps|what if|idea\b|ideas\b|some ?day|one day|could\b|can we|wouldn't it|i wonder|wonder|imagine|how about|might|would love|i'd love|dream|wish|something (like|with|that))/i;
const MUST = /^(?:(?:i|we) )?(?:need to|have to|must|got to|gotta|should|don'?t forget to|remember to|to) +/i;

// loops: the entry as the loop reader understood it, each with { rep, due, c }.
export function sortEntry(text, loops = []) {
  const lines = String(text || '')
    .split('\n')
    .map((l) => l.replace(/^\s*(?:[-*•]|\d+[.)])\s+/, '').trim())
    .filter(Boolean);
  if (!lines.length) return null;
  if (loops.length && loops.every((o) => o.rep)) return 'rep';
  // Musing comes first: "maybe a trip by Friday" is still only a maybe.
  const musing = (l) =>
    MUSING.test(l) || /\?\s*$/.test(l) || /(^|\s)#[\p{L}\p{N}]/u.test(l) || /\bhttps?:\/\//i.test(l);
  if (lines.filter(musing).length * 2 > lines.length) return 'idea';
  if (loops.some((o) => o.rep || o.due != null || o.c?.length)) return 'loop';
  const doing = (l) => MUST.test(l) || DO.has((l.toLowerCase().match(/^[\p{L}'’-]+/u) || [''])[0]);
  return lines.filter(doing).length * 2 >= lines.length ? 'loop' : 'idea';
}
