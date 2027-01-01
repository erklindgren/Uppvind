# Uppvind

A project tracker that shows your energy as a river of flame. _Uppvind_ is Swedish for updraft: the rising air that lifts you and keeps a fire fed.

Every unfinished task is a loop of fire that forks off the river and feeds on it. Close the loop and that flame flows back to you. Big loops hold smaller ones. Overdue loops burn a different color and pull harder. Drag the river to travel ahead to what's coming, or back through what you've closed. Rise up to see it all from above.

**[Try the live demo](https://erklindgren.github.io/Uppvind/)**. It opens with sample loops to play with. Choose **Start fresh** when you want it for real.

Free to use, with no account and no server. Your loops stay in a private database in your own browser.

## Run it

It is plain HTML, CSS and JavaScript with no build step.

```sh
npx serve .
```

To host your own copy on GitHub Pages: fork it, then choose **Settings > Pages > Source > GitHub Actions**. Every push to `main` runs the tests and publishes the site.

## Private AI, on your device

Two small open models power voice and search. They run in the browser with [Transformers.js](https://github.com/huggingface/transformers.js). Your words and audio never leave your device. Each model downloads once from Hugging Face, the first time you use it.

| For               | Model                                                                                | License    |
| ----------------- | ------------------------------------------------------------------------------------ | ---------- |
| Speaking a loop   | [Moonshine tiny](https://huggingface.co/onnx-community/moonshine-tiny-ONNX), English | MIT        |
| Search by meaning | [all-MiniLM-L6-v2](https://huggingface.co/Xenova/all-MiniLM-L6-v2)                   | Apache-2.0 |

Search shows your own loops and notes. It never writes an answer, so it can't make one up. Everything else works without either model.

## Bring your tasks in, take them out

Settings reads CSV, JSON, calendar (`.ics`), Markdown and plain text. The CSV reader looks for common column names, so exports from most task apps should work. It also understands the board and list layouts used by Trello and Google Tasks. These were built from the published layouts, so please open an issue with a sample if yours doesn't load.

You can save a full backup, a spreadsheet, a checklist or a calendar of due dates.

## What's in here

| File                          | What it does                                   |
| ----------------------------- | ---------------------------------------------- |
| `js/app.js`                   | The river, the loops and every screen          |
| `js/theme.js`                 | Turns three colors into a full, readable theme |
| `js/formats.js`               | Import and export                              |
| `js/store.js`                 | The private database                           |
| `js/ai.js`, `js/ai-worker.js` | Voice and search by meaning                    |
| `sw.js`                       | Lets the app open offline                      |

Run the tests with `npm test`.

## Good first things to work on

- Split `js/app.js` into smaller files. It grew out of a prototype.
- Private syncing between devices, without a central account.
- An optional language model for untangling a brain dump, on computers that can handle one.
- More languages for voice and for typed dates.
- Personal values and if-then rules.

## The thinking behind it

Open **Settings > How this works** in the app. It lists the research, and says which parts are design choices with no study behind them.

## License

[GNU AGPL v3 or later](LICENSE). Use it, change it and share it. If you run a changed version for other people, give them its source code too.

## Credits

Lettering: [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans) by Juan Pablo del Peral, Huerta Tipográfica, under the SIL Open Font License (see `fonts/OFL.txt`).
