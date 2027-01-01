// Opens the built site in a real browser and uses the real models.
// Needs: npm run build, playwright-core, Chrome, and SPEECH set to a WAV file
// that says "order the cedar boards". The GitHub workflow sets all of this up.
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

async function findSauna(words) {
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
  assert.match(await findSauna('a hot steam room'), /sauna/i);
});

test('voice writes down what was said', async () => {
  await page.click('#add');
  await page.click('#mic');
  await page.waitForTimeout(5000);
  await page.click('#mic');
  await page.waitForFunction(() => document.querySelector('#mic').textContent === 'Speak', null, {
    timeout: 90000,
  });
  const heard = await page.inputValue('#txt');
  console.log('heard:', heard);
  assert.match(heard, /order|cedar|boards/i);
});

test('everything still works with the server gone', async () => {
  server.kill();
  await once(server, 'exit');
  await page.reload();
  await page.waitForTimeout(1000);
  assert.match(await findSauna('somewhere warm to sweat'), /sauna/i);
});

test('nothing was requested from anyone else, and nothing broke', () => {
  assert.deepEqual(outside, []);
  assert.deepEqual(errors, []);
});
