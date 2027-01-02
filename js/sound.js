// Quiet sounds, all made here as they're needed: water, and something like a
// wooden chime. There are no recordings. Off unless someone turns it on.
let ctx, out, bed, bedGain, noise;
let mode = 'off';

// Notes that sit well together in any order, so closing several never clashes.
const NOTES = [220, 261.63, 293.66, 329.63, 392, 440];
let at = 0;

function start() {
  if (ctx) return;
  ctx = new AudioContext();
  out = ctx.createDynamicsCompressor();
  const level = ctx.createGain();
  level.gain.value = 0.5;
  out.connect(level).connect(ctx.destination);
  // Three seconds of soft noise, smoothed so it's closer to water than to hiss.
  noise = ctx.createBuffer(1, ctx.sampleRate * 3, ctx.sampleRate);
  const a = noise.getChannelData(0);
  let v = 0;
  for (let i = 0; i < a.length; i++) a[i] = v = v * 0.94 + (Math.random() * 2 - 1) * 0.16;
  // The end fades into the start, so the loop has no seam.
  const n = ctx.sampleRate / 4;
  for (let i = 0; i < n; i++) {
    const f = i / n,
      j = a.length - n + i;
    a[j] = a[j] * (1 - f) + a[i] * f;
  }
}

function water({ from, to, long, loud, rise = 0.3, when = 0 }) {
  const t = ctx.currentTime + when,
    s = ctx.createBufferSource(),
    f = ctx.createBiquadFilter(),
    g = ctx.createGain();
  s.buffer = noise;
  f.type = 'bandpass';
  f.Q.value = 0.9;
  f.frequency.setValueAtTime(from, t);
  f.frequency.exponentialRampToValueAtTime(to, t + long);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(loud, t + long * rise);
  g.gain.exponentialRampToValueAtTime(0.0001, t + long);
  s.connect(f).connect(g).connect(out);
  s.start(t, Math.random());
  s.stop(t + long + 0.05);
}

// A struck wooden bar: the note, and a higher one that dies away much sooner.
function wood(hz, loud, { when = 0, long = 1.1, bend = 1 } = {}) {
  const t = ctx.currentTime + when;
  for (const [k, l, d] of [
    [1, 1, 1],
    [3.93, 0.22, 0.22],
  ]) {
    const o = ctx.createOscillator(),
      g = ctx.createGain();
    o.frequency.setValueAtTime(hz * k, t);
    if (bend !== 1) o.frequency.exponentialRampToValueAtTime(hz * k * bend, t + long * d);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(loud * l, t + 0.006);
    g.gain.exponentialRampToValueAtTime(0.0001, t + long * d);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + long * d + 0.05);
  }
}

const SOUNDS = {
  // The current coming back: a rush that opens up, then two notes.
  close(size = 1) {
    const n = NOTES[at++ % NOTES.length];
    water({ from: 260, to: 1500, long: 1.5 + size * 0.25, loud: 0.5 });
    wood(n, 0.26, { when: 0.16 });
    wood(n * 1.5, 0.15, { when: 0.34, long: 1.5 });
  },
  // Down the middle of a bigger loop.
  swallow() {
    water({ from: 900, to: 170, long: 1.25, loud: 0.42, rise: 0.55 });
    wood(NOTES[at++ % NOTES.length], 0.17, { when: 1, long: 0.6, bend: 0.8 });
  },
  // A star meeting the water.
  land() {
    water({ from: 700, to: 200, long: 0.8, loud: 0.5, rise: 0.08 });
    wood(146.83, 0.24, { long: 0.9 });
  },
  tick: () => wood(740, 0.045, { long: 0.09 }),
};

export function play(name, ...x) {
  if (mode === 'off' || !ctx || ctx.state !== 'running') return;
  SOUNDS[name](...x);
}

// The river itself, under everything. flow runs 0 to about 1.3.
export function flowing(flow) {
  if (!bedGain) return;
  bedGain.gain.setTargetAtTime(0.03 + 0.07 * flow, ctx.currentTime, 0.6);
}

// 'off', 'touch' for the small sounds, or 'river' to add running water.
// Browsers only allow sound after a tap, so call this from one.
export function setSound(v) {
  mode = v;
  if (v === 'off') {
    ctx?.suspend();
    return;
  }
  if (typeof AudioContext === 'undefined') return;
  start();
  ctx.resume();
  if (v === 'river' && !bed) {
    bed = ctx.createBufferSource();
    bed.buffer = noise;
    bed.loop = true;
    const f = ctx.createBiquadFilter();
    f.type = 'lowpass';
    f.frequency.value = 620;
    bedGain = ctx.createGain();
    bedGain.gain.value = 0;
    bed.connect(f).connect(bedGain).connect(out);
    bed.start();
  } else if (v !== 'river' && bed) {
    bed.stop();
    bed = bedGain = null;
  }
}
document.addEventListener('visibilitychange', () => {
  if (!ctx || mode === 'off') return;
  document.hidden ? ctx.suspend() : ctx.resume();
});
