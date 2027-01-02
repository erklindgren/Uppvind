<img src="icon.svg" alt="" width="96" height="96" />

# Uppvind

**See where your energy is going, and get it back by closing what's open.**

Every unfinished thing takes a little of your energy. Uppvind makes that visible. Your energy is a river, each open task is a whirlpool pulling from it, and closing one sends the current back to you. Ideas wait overhead as constellations until you're ready to pull one down. It's free, open source and private: no account, no server, and everything stays on your device.

![A glowing blue river winding toward a pine horizon at night, with open tasks as whirlpools along its banks and ideas as constellations above](docs/river.jpg)

**[Open Uppvind](https://erklindgren.github.io/Uppvind/)**. It starts with sample loops to play with. Choose **Start fresh** when you want it for real.

_Uppvind_ is Swedish for updraft: the rising air that lifts you and keeps a fire fed.

## How it works

**The river is your energy.** It runs in a channel. The channel is your capacity: how much room today has. The river is your throughput: how much is really moving. They change for different reasons, so you can tell a small day from a drained one.

**Open tasks are whirlpools.** Each one, called a loop, pulls current out of the river until you close it, park it or let it go. Big loops hold smaller ones. A longer arm means you've said it matters more. Overdue ones turn color and pull a little harder each day, for up to a week.

**Ideas are stars.** They ask nothing of you. Related ones gather into constellations, and each constellation keeps its place in the sky. Drag a star, or a whole constellation, down to the river when you're ready to take it on. It burns while the loop is open and turns gold when you close it. A constellation that's all in the river slowly fades to a faint trace.

**One + adds everything.** Write what's on your mind. It works out whether that's an idea, a loop or something that repeats, and one tap fixes a wrong guess. It tells you what tipped it. Put several things on separate lines to add them all.

**Your energy has a history.** Tap the drop to see this week's river day by day, the last four weeks, and whether today is running wider or thinner.

**Look back on today.** Press E, or tap the drop. See what you closed and which stars turned gold, leave yourself a note for tomorrow, set down what's still pulling, then drift back through it. In the evening it offers once. There are no streaks.

**Nothing gets forgotten quietly.** A parked loop wakes on its date. One with no date gets a gentle question after three weeks. **List** also gathers ideas you haven't looked at in a month, to take on, let go or leave.

### Every constellation is a whiteboard

![Inside a constellation: named stars joined by lines, with a sticky note and a shape among them](docs/board.jpg)

Zoom into a constellation and double-tap to add a star right there, or pick a tool and tap. Boards hold photos, scans, sketches, videos, links, sticky notes, tables and flowcharts. Every star has a board of its own, with no limit to how deep you go. Zoom back out and what you added becomes part of the constellation.

## Choose how it looks

**Settings > Look** has three rivers: **Water**, **Fire** and **Wireframe**, which borrows from early computer graphics. Each remembers its own colors. Sound is off until you choose it. You can save a picture of your river with no words on it, pick the horizon, hold everything still, or skip the picture and use a plain list. Now and then a shooting star, a satellite or an aurora passes over.

![The same river drawn as a neon wireframe over a grid](docs/wireframe.jpg)

## Moving around

Tap **?** in the app to see these any time.

| To                                      | Touch                            | Mouse or trackpad                          | Keyboard              |
| --------------------------------------- | -------------------------------- | ------------------------------------------ | --------------------- |
| Travel ahead or back                    | Drag the river down or up        | Drag, or scroll                            | Up and Down           |
| Look around                             | Drag sideways                    | Drag or scroll sideways                    | Left and Right        |
| Look straight up, or down from overhead | Drag the sky, or use two fingers | Right-click drag, or Shift while scrolling | Shift with Up or Down |
| Go inside a loop                        | Pinch it open, or tap it         | Click it, or scroll in over it             | Enter                 |
| Return to today                         | Tap the head, or **To now**      | Same                                       | T                     |
| See everything from above               | Pinch, or tap the cloud          | Click the cloud                            | L opens the list      |
| Zoom into the stars                     | Pinch one open, or hold it       | Scroll in over them                        | S                     |
| Start a constellation                   | Double-tap open sky              | Double-click open sky                      |                       |
| Move a constellation                    | Drag it across the sky           | Same                                       |                       |
| Add anything                            | Tap **+**                        | Same                                       | N                     |

## Without the picture, or without color

- **List** is the whole app in words, built from ordinary headings, lists and buttons for screen readers. It starts with today's energy in a sentence, then what's past due, due this week, open, parked and quiet. Press Tab on opening and **Open the plain list** is the first thing you reach.
- **Overdue never relies on color.** The loop says how many days over it is, inside an outline, and it grows more and longer spikes as the days pass. Both hold up in grayscale.
- Every loop in the river is a real button with its name on it, and everything works from a keyboard.
- **Hold still** in Settings stops the motion. It starts that way if your device asks for less.

This hasn't been tested with people who use a screen reader every day. If that's you, please open an issue.

## Get it on your device

There is no account and no server. Pick whichever suits you:

| How                 | What you do                                                                                                                                                                                                              | Voice and search by meaning |
| ------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------- |
| **Install it**      | Open [the app](https://erklindgren.github.io/Uppvind/). On iPhone or iPad: Share, then **Add to Home Screen**. On Android or in Chrome or Edge: **Install** in the menu. In Safari on a Mac: File, then **Add to Dock**. | Yes                         |
| **One file**        | [Download uppvind.html](https://erklindgren.github.io/Uppvind/downloads/uppvind.html) to a computer and double-click it.                                                                                                 | No                          |
| **Run it yourself** | [Download uppvind.zip](https://erklindgren.github.io/Uppvind/downloads/uppvind.zip), unzip it, and run `node serve.mjs` in the folder. Then open <http://localhost:4747>. Needs [Node.js](https://nodejs.org).           | Yes                         |

An installed copy opens without a connection. Voice and search by meaning work offline too, once you've used each one while connected.

### Your loops live in one place

They stay in the browser, at the address, where you made them. That means:

- **Nobody can recover them for you.** Use **Settings > Data > Full backup** now and then. The app offers one after your first 10 closed loops, and before you import over your own.
- **Each copy is separate.** The website, a Home Screen app, the one-file version and another computer don't share loops. **Settings > Data > Send to another device** hands a backup over through your share menu. Import it on the other side.
- **Photos, scans and sketches are in backups. Videos are too,** until your photos and videos pass 150 MB together. Then the videos are left out, and the app says so. You can also save a backup without any of them.
- **Clearing the browser's site data deletes them.** Browsers can also clear sites you haven't opened for a while. Installing makes that less likely.

### What keeps it private

- The app, AI engine and models all come from one address. Nothing loads from anyone else.
- The page tells the browser to block connections to any other server, so a bug can't quietly send your loops to one. The one-file version can't make any connection at all.
- Whoever hosts a copy can see that you visited, as with any website. They can't see your loops.

## Host your own copy

**On GitHub Pages:** fork this, then choose **Settings > Pages > Source > GitHub Actions**. Every push to `main` runs the tests, gathers the models and publishes.

**Anywhere else:** unzip `uppvind.zip` onto any web host. It's all plain files. Use HTTPS, which browsers require for the microphone and for working offline.

Choose the address carefully. Loops belong to the address, so if you move the site, people need to export from the old one first.

## Private AI, on your device

Two small open models power voice and search. They run in the browser with [Transformers.js](https://github.com/huggingface/transformers.js). Your words and audio never leave your device. Each model loads from the app's own address the first time you use it, then stays on your device. You can cancel a download or remove a model in **Settings > App**.

| For               | Model                                                                                | License    |
| ----------------- | ------------------------------------------------------------------------------------ | ---------- |
| Speaking an entry | [Moonshine tiny](https://huggingface.co/onnx-community/moonshine-tiny-ONNX), English | MIT        |
| Search by meaning | [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2)                   | Apache-2.0 |

Search shows your own loops and notes. It never writes an answer, so it can't make one up. Everything else works without either model.

## Bring your tasks in, take them out

Settings reads CSV, JSON, calendar (`.ics`), Markdown and plain text. The CSV reader looks for common column names, so exports from most task apps should work. It also understands the board and list layouts used by Trello and Google Tasks. These were built from the published layouts, so please open an issue with a sample if yours doesn't load.

**Calendars** work differently. Import an `.ics` file, or the `.zip` Google Calendar exports, and Uppvind shows how full each day is. Events never become loops or drain the river unless you ask. It reads repeating events, changed dates and time zones, and keeps only titles and times. It's a snapshot, so import again to update it.

You can save a full backup, a spreadsheet, a checklist or a calendar of due dates.

## What's in here

| File                                                       | What it does                                        |
| ---------------------------------------------------------- | --------------------------------------------------- |
| `js/app.js`                                                | The river, the loops and every screen               |
| `js/energy.js`                                             | How loops and check-ins set the river's strength    |
| `js/camera.js`                                             | Looking around, and where constellations sit        |
| `js/sound.js`                                              | Water and chimes, made in code                      |
| `js/sort.js`                                               | Tells an idea, a loop and a repeat apart            |
| `js/depth.js`                                              | Zooming into ideas without a limit                  |
| `js/theme.js`                                              | Turns three colors into a full, readable theme      |
| `js/formats.js`                                            | Import and export                                   |
| `js/calendar.js`                                           | Reads calendar files, repeating events and zips     |
| `js/stars.js`                                              | Groups, names, places and connects ideas            |
| `js/sky.js`, `js/skyfx.js`, `js/scenery.js`, `js/night.js` | The sky, its boards, the horizon and passing events |
| `js/ideas.js`                                              | Catching ideas, the sketch pad and board tools      |
| `js/store.js`                                              | The private database                                |
| `js/ai.js`, `js/ai-worker.js`                              | Voice and search by meaning                         |
| `js/device.js`                                             | Installing, and backups                             |
| `sw.js`                                                    | Lets the app open offline                           |
| `serve.mjs`                                                | Runs it on your own computer                        |
| `scripts/build.mjs`                                        | Builds the site and the downloads                   |

The app is plain HTML, CSS and JavaScript. To work on it, run `npm start` in this folder and open <http://localhost:4747>. Voice and search by meaning need the models, so for those run `npm run build` and then `node _site/serve.mjs`.

Run the tests with `npm test`.

## Good first things to work on

- Split `js/app.js` into smaller files. It grew out of a prototype.
- Private syncing between devices, without a central account.
- An optional language model that splits a rambling paragraph into loops. Today, a brain dump needs one thing per line.
- More languages for voice and for typed dates.
- Personal values and if-then rules.

## The thinking behind it

Open **Settings > About > How this works** in the app. It lists the research, and says which parts are design choices with no study behind them.

## License

[GNU AGPL v3 or later](LICENSE). Use it, change it and share it. If you run a changed version for other people, give them its source code too.

## Credits

Lettering: [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans) by Juan Pablo del Peral, Huerta Tipográfica, under the SIL Open Font License (see `fonts/OFL.txt`).
