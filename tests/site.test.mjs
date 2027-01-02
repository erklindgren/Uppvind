// Opens the built site in a real browser and uses the real models.
// Needs: npm run build, playwright-core, Chrome, and SPEECH set to a WAV file
// that says "buy some bread and milk". The GitHub workflow sets all of this up.
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import test, { after, before } from 'node:test';
import { chromium } from 'playwright-core';

const home = 'http://localhost:4747/';
let server, browser, page;
const outside = [];
const errors = [];

before(async () => {
  server = spawn(process.execPath, ['_site/serve.mjs'], { stdio: ['ignore', 'pipe', 'inherit'] });
  await once(server.stdout, 'data');
  browser = await chromium.launch({
    channel: 'chrome',
    args: [
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      `--use-file-for-fake-audio-capture=${process.env.SPEECH}`,
    ],
  });
  const context = await browser.newContext({ permissions: ['microphone'] });
  context.on('request', (r) => {
    if (!r.url().startsWith(home) && !/^(blob|data):/.test(r.url())) outside.push(r.url());
  });
  page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e)));
  page.on('console', (m) => m.type() === 'error' && console.log('browser:', m.text()));
  await page.goto(home);
  await page.evaluate(() => navigator.serviceWorker.ready);
  await page.click('#abgo');
  await page.click('#moods >> text=Okay');
});
after(async () => {
  await browser?.close();
  server?.kill();
});

async function find(words) {
  await page.click('#blist');
  await page.fill('#q', words);
  await page.click('#ask');
  await page.waitForFunction(() => !document.querySelector('#ask').disabled, null, { timeout: 90000 });
  const found = await page.innerText('#res');
  const note = await page.evaluate(() => document.querySelector('#ans').textContent);
  await page.click('#dList [data-x]');
  console.log(words, '->', found.replaceAll('\n', ' | ') || note);
  return found;
}

test('search by meaning finds a loop that shares no words', async () => {
  assert.match(await find('somewhere to sleep'), /hotel|treehouse/i);
});

test('voice writes down what was said', async () => {
  await page.click('#add');
  let heard = '';
  // The small model sometimes returns nothing when a recording starts mid-word.
  for (let tries = 1; tries <= 6 && !heard; tries++) {
    await page.click('#mic');
    await page.waitForTimeout(4600 + tries * 700);
    await page.click('#mic');
    await page.waitForFunction(() => /Speak/.test(document.querySelector('#mic').textContent), null, {
      timeout: 90000,
    });
    heard = await page.inputValue('#txt');
    console.log('heard on try', tries + ':', heard);
  }
  assert.match(heard, /bread|milk/i);
});

test('ideas with no words in common can still find each other', async () => {
  await page.keyboard.press('Escape');
  for (const t of ['Pitch a tent in the forest', 'Go camping with friends']) {
    await page.keyboard.press('i');
    await page.fill('#itx', t);
    await page.click('#fIdea .go');
    await page.waitForTimeout(4000);
  }
  await page.click('#blist');
  await page.fill('#q', 'camping');
  const row = await page.innerText('#res');
  await page.click('#dList [data-x]');
  console.log('grouped:', row.replaceAll('\n', ' | '));
  assert.match(row, /in \w+/);
});

test('a model can be removed, cancelled and fetched again', async () => {
  const button = () => page.innerText('#gs'),
    until = (re) =>
      page.waitForFunction((t) => new RegExp(t).test(document.querySelector('#gs').textContent), re, {
        timeout: 90000,
      }),
    files = () =>
      page.evaluate(async () => {
        const c = await caches.open('uppvind-ai-1');
        return (await c.keys()).filter((r) => r.url.includes('all-MiniLM')).length;
      });
  await page.reload();
  await page.click('#set');
  await page.click('#b-app');
  await until('^Remove');
  assert.ok((await files()) > 0);
  await page.click('#gs');
  await until('^Get');
  assert.equal(await files(), 0);
  // Two taps in a row: start, then cancel before it can finish.
  await page.evaluate(() => {
    const b = document.querySelector('#gs');
    b.click();
    b.click();
  });
  await until('^Get');
  assert.equal(await page.innerText('#xtm'), 'Stopped.');
  await page.click('#gs');
  await until('^Remove');
  assert.match(await button(), /39 MB/);
  await page.click('#dSet [data-x]');
});

test('a full backup moves everything to another device', async () => {
  await page.keyboard.press('Escape');
  await page.click('#set');
  await page.click('#b-data');
  await page.click('#clr');
  await page.click('#add');
  await page.fill('#txt', 'Moved from my old phone');
  await page.click('#fAdd .go');
  await page.click('#set');
  await page.click('#b-data');
  const [file] = await Promise.all([page.waitForEvent('download'), page.click('#xj')]);
  const saved = await file.path();
  await page.click('#dSet [data-x]');

  const other = await (await browser.newContext()).newPage();
  await other.goto(home);
  await other.click('#abgo');
  await other.click('#moods >> text=Okay');
  await other.click('#set');
  await other.click('#b-data');
  await other.setInputFiles('#impf', saved);
  await other.click('#impr >> text=Move in');
  await other.click('#blist');
  const list = await other.innerText('#res');
  assert.match(list, /Moved from my old phone/);
  assert.doesNotMatch(list, /weekend trip/);
  await other.context().close();

  await page.click('#set');
  await page.click('#b-data');
  await page.click('#smp');
});

test('everything still works with the server gone', async () => {
  server.kill();
  await once(server, 'exit');
  await page.reload();
  await page.waitForTimeout(1000);
  // Starting empty also cleared today's check-in, so it asks again.
  await page.click('#moods >> text=Okay');
  assert.match(await find('making food in the oven'), /bread|loaf/i);
});

test('nothing was requested from anyone else, and nothing broke', () => {
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
});

test('the view turns only when dragged, and constellations keep their places', async () => {
  const where = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('.cn')].map((b) => [
        b.dataset.g,
        Math.round(b.getBoundingClientRect().x),
        Math.round(b.getBoundingClientRect().y),
      ]),
    );
  await page.reload();
  await page.waitForSelector('.cn');
  await page.waitForTimeout(2500);
  const first = await where();
  await page.waitForTimeout(1500);
  assert.deepEqual(await where(), first);
  await page.keyboard.press('ArrowRight');
  await page.waitForTimeout(300);
  assert.notDeepEqual(await where(), first);
  await page.click('#en[aria-label="Face ahead"]');
  await page.waitForTimeout(6000);
  assert.deepEqual(await where(), first);
  await page.reload();
  await page.waitForSelector('.cn');
  await page.waitForTimeout(2500);
  assert.deepEqual(await where(), first);
});

test('double-tapping a constellation writes a star right there', async () => {
  await page.keyboard.press('Escape');
  await page.click('#blist');
  await page.click('#dList [data-x]');
  await page.keyboard.press('s');
  await page.waitForTimeout(1500);
  await page.click('#skall');
  await page.click('#jl >> text=Game night');
  await page.waitForTimeout(3000);
  const { width, height } = page.viewportSize();
  await page.mouse.dblclick(width * 0.5, height * 0.2);
  await page.waitForSelector('#quick:not([hidden])');
  await page.keyboard.type('Learn a card trick');
  await page.keyboard.press('Enter');
  await page.waitForFunction(() =>
    [...document.querySelectorAll('.st')].some((b) => b.textContent.includes('card trick')),
  );
});
