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

// A little quiet on each side helps the small model when a recording starts or
// stops mid-word. If it still hears nothing, start a moment later and try again.
async function hear(model, part) {
  let top = 0;
  for (const v of part) top = Math.max(top, Math.abs(v));
  if (top < 0.004) return '';
  const gain = Math.min(8, 0.7 / top);
  for (const [skip, quiet] of [
    [0, 0.35],
    [0.45, 0.5],
    [0.9, 0.2],
  ]) {
    const from = Math.round(skip * 16000),
      pad = Math.round(quiet * 16000);
    if (part.length - from < 4000) break;
    const a = new Float32Array(part.length - from + pad * 2);
    for (let i = from; i < part.length; i++) a[i - from + pad] = part[i] * gain;
    const text = (await model(a)).text.trim();
    if (/[\p{L}\p{N}]/u.test(text)) return text.replace(/[♪♫]+/g, '').trim();
  }
  return '';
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
