// Builds everything people can use into _site/:
//   _site/                         the website, with its own copy of the AI engine and models
//   _site/downloads/uppvind.html   the whole app in one file, without voice or search by meaning
//   _site/downloads/uppvind.zip    the website's files, to run or host yourself
// Use --no-models to skip the large downloads while working on the app.
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { cp, mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';

const ESBUILD = 'esbuild@0.28.2';
const ENGINE = [
  [
    '@huggingface/transformers@4.4.0',
    { 'dist/transformers.min.js': 'transformers.min.js', LICENSE: 'transformers-LICENSE.txt' },
  ],
  [
    'onnxruntime-web@1.31.1',
    { 'dist/ort-wasm-simd-threaded.mjs': 'ort.mjs', 'dist/ort-wasm-simd-threaded.wasm': 'ort.wasm' },
  ],
];
const TEXT = ['README.md', 'config.json', 'tokenizer.json', 'tokenizer_config.json'];
const MODELS = {
  'onnx-community/moonshine-tiny-ONNX': {
    revision: 'a6da1241cd305dcd64eab1edbd615f2bb9aabb95',
    files: [
      ...TEXT,
      'generation_config.json',
      'preprocessor_config.json',
      'onnx/encoder_model_quantized.onnx',
      'onnx/decoder_model_merged_quantized.onnx',
    ],
  },
  'Xenova/all-MiniLM-L6-v2': {
    revision: '751bff37182d3f1213fa05d7196b954e230abad9',
    files: [...TEXT, 'onnx/model_quantized.onnx'],
  },
};
const APP = [
  'index.html',
  'css',
  'js',
  'fonts',
  'icons',
  'icon.svg',
  'manifest.webmanifest',
  'sw.js',
  'serve.mjs',
  'LICENSE',
  'README.md',
];

const out = '_site';
const withModels = !process.argv.includes('--no-models');
const run = (cmd, args, opts) =>
  execFileSync(cmd, args, { encoding: 'utf8', stdio: ['ignore', 'pipe', 'inherit'], ...opts });
const put = async (path, data) => {
  await mkdir(dirname(path), { recursive: true });
  await writeFile(path, data);
};

await rm(out, { recursive: true, force: true });
for (const f of APP) await cp(f, join(out, f), { recursive: true });
// The version is the day it was built and the commit it came from.
const sha = (process.env.GITHUB_SHA || run('git', ['rev-parse', 'HEAD'])).trim().slice(0, 7),
  version = new Date().toISOString().slice(0, 10).replaceAll('-', '.') + ' (' + sha + ')';
const home = (await readFile('index.html', 'utf8')).replace('__VERSION__', version);
await writeFile(join(out, 'index.html'), home);

/* ---------- AI engine and models ---------- */
if (withModels) {
  const tmp = await mkdtemp(join(tmpdir(), 'uppvind-'));
  for (const [pkg, files] of ENGINE) {
    const tgz = run('npm', ['pack', pkg, '--silent'], { cwd: tmp }).trim().split('\n').pop();
    run('tar', ['xzf', tgz], { cwd: tmp });
    for (const [from, to] of Object.entries(files)) {
      await mkdir(join(out, 'vendor'), { recursive: true });
      await cp(join(tmp, 'package', from), join(out, 'vendor', to));
    }
    await rm(join(tmp, 'package'), { recursive: true });
  }
  await rm(tmp, { recursive: true });
  for (const [name, { revision, files }] of Object.entries(MODELS))
    for (const file of files) {
      const res = await fetch(`https://huggingface.co/${name}/resolve/${revision}/${file}`);
      if (!res.ok) throw new Error(`${name}/${file}: ${res.status}`);
      await put(join(out, 'models', name, file), Buffer.from(await res.arrayBuffer()));
    }
}

const mb = async (...files) =>
  Math.round(
    (await Promise.all(files.map(async (f) => (await stat(join(out, f))).size))).reduce((a, n) => a + n) /
      1e6,
  );
if (withModels) {
  const engine = ['vendor/transformers.min.js', 'vendor/ort.wasm'],
    of = (name) => MODELS[name].files.filter((f) => f !== 'README.md').map((f) => join('models', name, f));
  console.log('voice', await mb(...engine, ...of('onnx-community/moonshine-tiny-ONNX')), 'MB');
  console.log('search', await mb(...engine, ...of('Xenova/all-MiniLM-L6-v2')), 'MB');
}

/* ---------- one file ---------- */
const js = run('npx', [
  '--yes',
  ESBUILD,
  'js/app.js',
  '--bundle',
  '--minify',
  '--format=esm',
  '--charset=utf8',
  '--log-override:empty-import-meta=silent',
]).replaceAll('</script', '<\\/script');
let css = await readFile('css/app.css', 'utf8');
for (const [whole, file] of [...css.matchAll(/url\(['"]?\.\.\/(fonts\/[^'")]+)['"]?\)/g)])
  css = css.replace(whole, `url(data:font/woff2;base64,${await readFile(file, 'base64')})`);
const icon = await readFile('icon.svg', 'base64');
const hash = createHash('sha256').update(js).digest('base64');

let page = home;
const swap = (find, text) => {
  if (!find.test(page)) throw new Error(`index.html no longer has ${find}`);
  page = page.replace(find, () => text);
};
swap(/<html lang="en">/, '<html lang="en" data-one-file>');
// The browser itself stops this version from making any connection at all.
swap(
  /content="default-src 'self'[^"]*"/,
  `content="default-src 'none'; script-src 'sha256-${hash}'; style-src 'unsafe-inline'; font-src data:; img-src data: blob:; base-uri 'none'; form-action 'none'"`,
);
swap(/<link rel="manifest"[^>]*>\s*/, '');
swap(/<link rel="apple-touch-icon"[^>]*>\s*/, '');
swap(/<link rel="icon"[^>]*>/, `<link rel="icon" href="data:image/svg+xml;base64,${icon}" />`);
swap(/src="icon\.svg"/, `src="data:image/svg+xml;base64,${icon}"`);
swap(/<link rel="stylesheet"[^>]*>/, `<style>${css}</style>`);
swap(/<script type="module" src="js\/app\.js"><\/script>/, '');
swap(/<\/body>/, `<script type="module">${js}</script>\n</body>`);
swap(
  /<!doctype html>/,
  '<!doctype html>\n<!-- Uppvind. Free software under the GNU AGPL v3 or later. Source: https://github.com/erklindgren/Uppvind -->',
);

/* ---------- downloads ---------- */
const work = await mkdtemp(join(tmpdir(), 'uppvind-zip-'));
await cp(out, join(work, 'uppvind'), { recursive: true });
await put(join(out, 'downloads', 'uppvind.html'), page);
run('zip', ['-qr', join(process.cwd(), out, 'downloads', 'uppvind.zip'), 'uppvind'], { cwd: work });
await rm(work, { recursive: true });
for (const f of ['uppvind.html', 'uppvind.zip'])
  console.log(f, ((await stat(join(out, 'downloads', f))).size / 1e6).toFixed(1), 'MB');
