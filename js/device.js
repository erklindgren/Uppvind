// Installing on a device, and reminders to back up. Nothing here uses a server.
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

/* ---------- backup reminders ---------- */
const KEY = 'uppvind-backup';
const EVERY = 14;
const now = () => Math.floor(Date.now() / 864e5);

export async function backedUp() {
  await write(KEY, { last: now(), asked: now() });
}

// Says when the last backup was, and whether to bring it up today.
export async function backupState() {
  const b = (await read(KEY)) || {};
  if (b.asked === undefined) await write(KEY, { ...b, asked: now() });
  const due = b.asked !== undefined && now() - b.asked >= EVERY;
  const ago = b.last === undefined ? null : now() - b.last;
  return {
    due,
    text:
      ago === null
        ? "You haven't saved a full backup yet."
        : `Last full backup: ${ago < 1 ? 'today' : ago === 1 ? 'yesterday' : ago + ' days ago'}.`,
    async asked() {
      await write(KEY, { ...b, asked: now() });
    },
  };
}
