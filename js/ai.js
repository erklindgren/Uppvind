// Everything here runs on the visitor's device. The models come from the same
// place as the app, the first time someone uses voice or search by meaning.
let worker;
let nextId = 1;
const waiting = new Map();

function call(type, payload, onStatus, transfer = []) {
  if (!worker) {
    worker = new Worker(new URL('./ai-worker.js', import.meta.url), { type: 'module' });
    worker.onmessage = ({ data }) => {
      const job = waiting.get(data.id);
      if (!job) return;
      if (data.status) return job.onStatus?.(data.status);
      waiting.delete(data.id);
      data.error ? job.reject(new Error(data.error)) : job.resolve(data.result);
    };
    worker.onerror = (e) => {
      for (const job of waiting.values()) job.reject(new Error(e.message || 'Worker failed to start'));
      waiting.clear();
      worker = null;
    };
  }
  return new Promise((resolve, reject) => {
    const id = nextId++;
    waiting.set(id, { resolve, reject, onStatus });
    worker.postMessage({ id, type, ...payload }, transfer);
  });
}

/* ---------- get one ready ahead of time ---------- */
export const prepare = (type, onStatus) => call(type, { warm: true }, onStatus);

// Stops whatever is downloading or running. The next use starts fresh.
export function halt() {
  worker?.terminate();
  worker = null;
  const jobs = [...waiting.values()];
  waiting.clear();
  for (const job of jobs) job.reject(new DOMException('Stopped', 'AbortError'));
}

const FILES = {
  transcribe: 'models/onnx-community/moonshine-tiny-ONNX/onnx/decoder_model_merged_quantized.onnx',
  embed: 'models/Xenova/all-MiniLM-L6-v2/onnx/model_quantized.onnx',
};
// True when sw.js has already kept it on this device.
export async function prepared(type) {
  try {
    return !!(await caches.match(new URL(FILES[type], document.baseURI)));
  } catch {
    return false;
  }
}

// Takes one off this device. The engine they share goes with the last of them.
export async function forget(type) {
  halt();
  const at = (t) => new URL(FILES[t].split('/onnx/')[0] + '/', document.baseURI).href;
  for (const name of await caches.keys()) {
    if (!name.startsWith('uppvind-ai-')) continue;
    const c = await caches.open(name);
    for (const r of await c.keys()) if (r.url.startsWith(at(type))) await c.delete(r);
    const left = (await c.keys()).map((r) => r.url);
    if (!Object.keys(FILES).some((t) => left.some((u) => u.startsWith(at(t))))) await caches.delete(name);
  }
}

/* ---------- voice ---------- */
export const canRecord = () =>
  !!(navigator.mediaDevices?.getUserMedia && window.MediaRecorder && window.AudioContext);

export async function record() {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  const recorder = new MediaRecorder(stream);
  const parts = [];
  recorder.ondataavailable = (e) => parts.push(e.data);
  recorder.start();
  const release = () => stream.getTracks().forEach((t) => t.stop());
  return {
    async stop(onStatus) {
      await new Promise((done) => {
        recorder.onstop = done;
        recorder.stop();
      });
      release();
      const audio = await toMono16k(new Blob(parts, { type: recorder.mimeType }));
      if (audio.length < 4000) return '';
      return call('transcribe', { audio }, onStatus, [audio.buffer]);
    },
    cancel() {
      if (recorder.state !== 'inactive') recorder.stop();
      release();
    },
  };
}

async function toMono16k(blob) {
  const ctx = new AudioContext({ sampleRate: 16000 });
  try {
    const buf = await ctx.decodeAudioData(await blob.arrayBuffer());
    const out = new Float32Array(buf.length);
    for (let c = 0; c < buf.numberOfChannels; c++) {
      const ch = buf.getChannelData(c);
      for (let i = 0; i < ch.length; i++) out[i] += ch[i] / buf.numberOfChannels;
    }
    return out;
  } finally {
    ctx.close();
  }
}

/* ---------- search by meaning ---------- */
const vectors = new Map();

// One vector for each text, in order.
export async function embed(texts, onStatus) {
  const missing = [...new Set(texts)].filter((t) => !vectors.has(t));
  if (missing.length) {
    const rows = await call('embed', { texts: missing }, onStatus);
    missing.forEach((t, i) => vectors.set(t, rows[i]));
  }
  return texts.map((t) => vectors.get(t));
}

// Returns the person's own loops, best match first. It never writes an answer.
export async function searchByMeaning(question, items, onStatus, { top = 5, floor = 0.25 } = {}) {
  const missing = [...new Set([question, ...items.map((i) => i.text)])].filter((t) => !vectors.has(t));
  if (missing.length) {
    const rows = await call('embed', { texts: missing }, onStatus);
    missing.forEach((t, i) => vectors.set(t, rows[i]));
  }
  const q = vectors.get(question);
  return items
    .map((item) => ({ item, score: vectors.get(item.text).reduce((s, v, i) => s + v * q[i], 0) }))
    .filter((h) => h.score >= floor)
    .sort((a, b) => b.score - a.score)
    .slice(0, top);
}
