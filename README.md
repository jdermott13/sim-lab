# Sim Lab

Build puzzles, zombie levels, kingdoms and race tracks, and watch three small AIs (Bolt, Sage and Jinx) learn to handle them by trial and error. Everything runs in your browser. There is no build step and nothing to install to play.

## Put it online with Cloudflare

1. In the Cloudflare dashboard, open **Workers & Pages** and choose **Create application**.
2. Choose **GitHub**, sign in if it asks, and pick this repository.
3. Keep the name **sim-lab** (it has to match `wrangler.jsonc`). Leave the build command empty and the deploy command as `npx wrangler deploy`.
4. Choose **Save and Deploy**. Your address will look like `sim-lab.<your-name>.workers.dev`.

From then on, every change pushed to this repository goes live by itself. The storage used by cloud save is created the first time it deploys.

Then open the address on your phone and add it to your home screen (Share, then *Add to Home Screen* on iPhone). It works offline after the first visit, and phones are less likely to clear the saved data of an installed app.

## Your save

- The lab is saved in your browser, on your device.
- **Save & move** on the home screen saves everything to a lab file, or opens one.
- **Cloud save** (same place) keeps a copy on your own Cloudflare site under a private code, so other devices can open the same lab. Anyone with the code can open or change it. A site keeps at most five labs.

## Run it on a computer

`npm install`, then `npm run dev`. Or open the `public` folder with any small web server: everything works except cloud save, and training uses less of the processor.

## What's where

| | |
|---|---|
| `public/engine.js` | the puzzle and zombie world: physics, senses, brains |
| `public/evo.js` | how the crew learns puzzles |
| `public/puzzles.js` | the levels that come with it |
| `public/sims.js`, `kingdom.js` and friends | simulations with their own rules and brains |
| `public/par.js`, `host.js`, `worker.js` | training on several processor cores, off the screen's thread |
| `public/app.js`, `render.js`, `tools.js`, `recap.js` | the screens |
| `public/store.js`, `sync.js`, `move.js` | saving, cloud save, lab files |
| `worker/index.js` | the small cloud-save server |

Want to change something or add your own? See [GUIDE.md](GUIDE.md). `node test/check.js` tells you whether everything still works.

Fonts: Chakra Petch and IBM Plex Sans, both under the SIL Open Font License (`public/fonts`).
