# OpenBoard

**A local-first moodboard.** Your images stay as plain files in a folder you choose. OpenBoard adds tags, folders, notes and source links, a free canvas for every section, a masonry grid that resizes smoothly, and a mind map of how it all connects. No account and no cloud: it runs on your own computer.

![OpenBoard grid view in light mode](docs/screenshots/grid-light.webp)

| Canvas | Mind map | Folders library |
|---|---|---|
| ![Canvas view](docs/screenshots/canvas-light.webp) | ![Mind map in dark mode](docs/screenshots/mindmap-dark.webp) | ![Folders library](docs/screenshots/folders-light.webp) |

| Dark mode | Add images | Phone |
|---|---|---|
| ![Grid in dark mode](docs/screenshots/grid-dark.webp) | ![Add images page](docs/screenshots/upload-light.webp) | ![Phone layout](docs/screenshots/phone-light.webp) |

## Features

- **Your files, untouched.** Point OpenBoard at any folder. Images stay where they are, and its own data lives in a hidden `.openboard/` folder beside them.
- **Tags and folders.** Nested tags, plus folders that work like collections, so one image can sit in several folders without being copied.
- **Three ways to look at every section:** a masonry **Grid** with a smooth size slider, a free-form **Canvas** (each folder, tag and Untagged can have its own), and a **Mind map** of tags or folders with thumbnails.
- **Adding images:** drag and drop, paste with ⌘V (including screenshots), or choose files. A card asks for tags, folders, a "why I like it" note and a source link, and nothing is saved until you confirm.
- **Fuzzy search** across names, tags, folders, notes and links. It handles typos, missing letters and any word order.
- **Sort and filter** on every page, by folder, tag, file type, untagged, or has a source link.
- **Lean storage.** Each image is stored once (duplicates are detected), with one small cached thumbnail, and deleting moves files to a trash folder instead of erasing them.
- **Live folder sync.** Files you copy into the folder from Finder or Explorer show up immediately.
- **Light and dark** themes that follow your system, a phone layout, keyboard shortcuts, and reduced-motion support.

## Quick start

You need [Node.js](https://nodejs.org) 20.6 or newer and Git.

```bash
git clone https://github.com/kaushikhegde11/OpenBoard.git
cd OpenBoard
npm install
cp .env.example .env
npm run dev
```

Open **http://localhost:5173**. It starts on the bundled demo board (`examples/demo-board`).

### Use your own folder

Edit `.env` and point `OPENBOARD_DIR` at a folder of images (it's created if it doesn't exist):

```ini
OPENBOARD_DIR=~/Pictures/moodboard
```

Restart the server (Ctrl+C, then `npm run dev`). `npm run demo:reset` regenerates the demo board at any time.

## Hosting

OpenBoard is built for one person. Pick the setup that matches where you want to use it. [SECURITY.md](SECURITY.md) explains the protections behind each option.

### 1. On your own computer (default, simplest)

Nothing to change. The server only listens on `127.0.0.1`, so no other device can reach it.

- Day to day: `npm run dev`
- Faster, production build: `npm run build && npm start`

### 2. On a local server, reachable from your phone and other devices (recommended)

Use a computer that stays on (an old laptop or a mini PC) as the host, and [Tailscale](https://tailscale.com) (free for personal use) as a private, encrypted network between your devices.

On the host computer:

```bash
git clone https://github.com/kaushikhegde11/OpenBoard.git && cd OpenBoard
npm install && npm run build
cp .env.example .env          # set OPENBOARD_DIR to the folder holding your images
npm start                     # keeps HOST=127.0.0.1
tailscale serve --bg 5173     # shares it privately over HTTPS on your tailnet
```

1. In the Tailscale admin console, turn on **MagicDNS** and **HTTPS certificates**.
2. Add the address `tailscale serve` prints to `.env`, then restart:
   ```ini
   OPENBOARD_ALLOWED_HOSTS=my-laptop.my-tailnet.ts.net
   ```
3. Install Tailscale on your phone and other computers with the same account, open `https://my-laptop.my-tailnet.ts.net`, and use "Add to Home Screen" on your phone.

Nothing is exposed to the internet or your Wi-Fi, and copy and paste of images works because the address is HTTPS.

### 3. On your home Wi-Fi only

If you'd rather not use Tailscale, listen on the network **with a passcode** (OpenBoard refuses to start without one):

```ini
HOST=0.0.0.0
OPENBOARD_PASSCODE=a-long-passphrase-you-dont-use-elsewhere
```

Then open `http://<host computer's IP>:5173` from another device (find the IP with `ipconfig getifaddr en0` on macOS). The browser asks for the passcode; any user name works. Plain `http` isn't encrypted, so only do this on a network you trust, and **never port-forward OpenBoard to the internet**.

### Keep it running

- **Stay awake:** set the host computer never to sleep while plugged in (on macOS, `caffeinate -s npm start` also works).
- **Restart automatically** with [pm2](https://pm2.keymetrics.io):
  ```bash
  npm install -g pm2
  pm2 start npm --name openboard -- start
  pm2 save && pm2 startup     # then run the command it prints
  ```

### Updating

```bash
npm run update               # git pull, npm install, npm run build
pm2 restart openboard        # or stop and rerun `npm start`
```

Then reload the page with ⌘⇧R (Ctrl+Shift+R).

## Keyboard shortcuts

| Keys | Action |
|---|---|
| `1` `2` `3` | Grid, Canvas, Mind map |
| `/` | Search |
| `⌘V` / `Ctrl+V` | Paste images |
| `⌘C` / `Ctrl+C` | Copy the selected image |
| `⌘A` | Select all (grid) |
| `Esc` | Clear selection, close panels |
| Space + drag, pinch, `⌘0` | Pan, zoom, fit (canvas) |
| `Delete` | Remove from canvas (the file stays) |

## Where things are stored

```
<OPENBOARD_DIR>/
  your images and sub-folders, untouched
  .openboard/
    db.json      tags, folders, notes, source links, canvases
    thumbs/      cached thumbnails (safe to delete; they rebuild)
    trash/       images you moved to trash (move them back to restore)
```

Back up the whole folder, including the hidden `.openboard/` (press ⌘⇧. in Finder to show hidden files).

## Documentation

- [Design system](docs/design/DESIGN.md): principles, colours (light and dark), tag palette, type, spacing, motion, components
- [Design tokens](docs/design/design-tokens.json): the same, as data
- [Style guide](docs/design/styleguide.html): open in a browser for swatches, type and components
- [Architecture](docs/architecture.md): storage format, API, code map
- [Security](SECURITY.md): threat model, audit results, safe hosting

## Built with

React, Vite, Express, [sharp](https://sharp.pixelplumbing.com) (thumbnails), [Motion](https://motion.dev) (grid springs), [React Flow](https://reactflow.dev) and d3-hierarchy (mind map), [Phosphor](https://phosphoricons.com) icons and [Geist](https://vercel.com/font).

## License

No license is granted. © 2026 Kaushik Hegde. All rights reserved. You may view the code here, but copying, modifying or redistributing it requires permission.
