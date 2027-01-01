// scripts/build.mjs puts the engine in vendor/ and the models in models/, so
// this never asks another company's server for anything.
import { env, pipeline } from '../vendor/transformers.min.js';

const here = (path) => new URL('../' + path, import.meta.url).href;
env.allowRemoteModels = false;
env.allowLocalModels = true;
env.localModelPath = new URL(here('models/')).pathname; // a full address isn't recognized as local
env.useBrowserCache = false; // sw.js already keeps these files
env.useWasmCache = false;
env.backends.onnx.wasm.wasmPaths = { mjs: here('vendor/ort.mjs'), wasm: here('vendor/ort.wasm') };

// Small enough for phones: iOS Safari closes a tab that uses too much memory.
const MODELS = {
  transcribe: ['automatic-speech-recognition', 'onnx-community/moonshine-tiny-ONNX', 'voice'],
  embed: ['feature-extraction', 'Xenova/all-MiniLM-L6-v2', 'search'],
};
const loaded = {};

function load(type, say) {
  const [task, model, label] = MODELS[type];
  const files = {};
  return (loaded[type] ??= pipeline(task, model, {
    dtype: 'q8',
    progress_callback: (p) => {
      if (p.status !== 'progress' || !p.total) return;
      files[p.file] = [p.loaded, p.total];
      const all = Object.values(files);
      const pct = Math.round((all.reduce((s, f) => s + f[0], 0) / all.reduce((s, f) => s + f[1], 0)) * 100);
      say(`Getting the ${label} model ready: ${pct}%`);
    },
  }).catch((e) => {
    delete loaded[type];
    throw e;
  }));
}

const CHUNK = 16000 * 25;

// Splits a recording wherever there's a quarter second of quiet.
function phrases(a, top) {
  const step = 800,
    out = [];
  let from = -1,
    quiet = 0;
  for (let i = 0; i < a.length; i += step) {
    let m = 0;
    for (let j = i; j < Math.min(a.length, i + step); j++) m = Math.max(m, Math.abs(a[j]));
    if (m > top * 0.07) {
      if (from < 0) from = i;
      quiet = 0;
    } else if (from >= 0 && ++quiet >= 5) {
      out.push(a.subarray(from, i - step * 3));
      from = -1;
    }
  }
  if (from >= 0) out.push(a.subarray(from));
  return out.filter((p) => p.length > 5600);
}

// A little quiet on each side helps the small model when a recording starts or
// stops mid-word. If it still hears nothing, it listens one phrase at a time.
async function hear(model, part) {
  let top = 0;
  for (const v of part) top = Math.max(top, Math.abs(v));
  if (top < 0.004) return '';
  const listen = async (p, quiet, loud) => {
    const pad = Math.round(quiet * 16000),
      gain = Math.min(8, loud / top),
      a = new Float32Array(p.length + pad * 2);
    for (let i = 0; i < p.length; i++) a[i + pad] = p[i] * gain;
    const text = (await model(a)).text.replace(/[♪♫]+/g, '').trim();
    return /[\p{L}\p{N}]/u.test(text) ? text : '';
  };
  const whole = (await listen(part, 0.35, 0.7)) || (await listen(part.subarray(7200), 0.5, 0.5));
  if (whole) return whole;
  const out = [];
  for (const p of phrases(part, top)) {
    const t = (await listen(p, 0.3, 0.7)) || (await listen(p, 0.6, 0.35));
    if (t) out.push(t);
  }
  return out.join(' ');
}

const run = {
  async transcribe(model, { audio }) {
    const out = [];
    for (let i = 0; i < audio.length; i += CHUNK) {
      const part = audio.slice(i, i + CHUNK);
      if (part.length > 4000) out.push(await hear(model, part));
    }
    return out.join(' ').trim();
  },
  async embed(model, { texts }) {
    const rows = [];
    for (let i = 0; i < texts.length; i += 16) {
      const t = await model(texts.slice(i, i + 16), { pooling: 'mean', normalize: true });
      rows.push(...t.tolist());
    }
    return rows;
  },
};

self.onmessage = async ({ data }) => {
  const { id, type } = data;
  try {
    const model = await load(type, (status) => self.postMessage({ id, status }));
    self.postMessage({ id, result: data.warm ? true : await run[type](model, data) });
  } catch (e) {
    self.postMessage({ id, error: String(e?.message || e) });
  }
};
