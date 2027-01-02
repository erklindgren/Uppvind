// Installing on a device, and backups. Nothing here uses a server.
import { read, write } from './store.js';

// The one-file download sets this. It has no voice or search models inside.
export const oneFile = document.documentElement.hasAttribute('data-one-file');

const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const ios =
  /iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const local = /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);

let offer = null;
let refresh = () => {};
addEventListener('beforeinstallprompt', (e) => {
  e.preventDefault();
  offer = e;
  refresh();
});
addEventListener('appinstalled', () => {
  offer = null;
  refresh();
});

export function startOffline() {
  if (!oneFile && 'serviceWorker' in navigator && isSecureContext)
    navigator.serviceWorker.register('sw.js').catch(() => {});
  navigator.storage?.persist?.().catch(() => {});
}

export function installUI($) {
  refresh = () => {
    $('instr').hidden = !offer;
    $('dl').hidden = oneFile || local || standalone();
    $('insp').textContent = oneFile
      ? "You're running the one-file version. Keep the file where it is, because some browsers tie your loops to its location."
      : standalone()
        ? 'Installed on this device. It opens without a connection.'
        : offer
          ? 'Install it to open it like any other app, with or without a connection.'
          : ios
            ? 'In Safari, tap Share, then Add to Home Screen. Do this before you add your own loops, because the Home Screen app keeps its own separate set.'
            : 'In Chrome or Edge, look for Install in the browser menu. In Safari on a Mac, choose File, then Add to Dock.';
  };
  $('inst').onclick = async () => {
    const o = offer;
    offer = null;
    await o?.prompt();
    refresh();
  };
  refresh();
}

/* ---------- saving files ---------- */
// Apps on an iPhone Home Screen save files through the share sheet.
export async function shareFile(name, text, type) {
  if (!ios || !standalone() || !navigator.canShare) return false;
  const files = [new File([text], name, { type })];
  if (!navigator.canShare({ files })) return false;
  await navigator.share({ files });
  return true;
}

// Any device with a share menu can hand the backup over directly. Some browsers
// won't share a .json file, so those get the same thing as .txt, which reads back in.
const asFile = (name, text) =>
  [
    ['json', 'application/json'],
    ['txt', 'text/plain'],
  ]
    .map(([ext, type]) => [new File([text], name + '.' + ext, { type })])
    .find((files) => navigator.canShare?.({ files }));
export const canSend = () => !!navigator.share && !!asFile('x', '{}');
export const sendFile = (name, text) => navigator.share({ files: asFile(name, text) });

/* ---------- when the last backup was ---------- */
const KEY = 'uppvind-backup';
const now = () => Math.floor(Date.now() / 864e5);

export const backedUp = () => write(KEY, { last: now() });

export async function backupState() {
  const last = (await read(KEY))?.last;
  if (last === undefined) return "You haven't saved a full backup yet.";
  const ago = now() - last;
  return `Last full backup: ${ago < 1 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago'}.`;
}
