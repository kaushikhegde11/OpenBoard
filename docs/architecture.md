# Architecture

OpenBoard is a small Node server plus a React app. The server owns one folder on disk; the browser app talks to it over a JSON API.

```
browser (React + Vite)  ⇄  Express server (server/)  ⇄  your board folder
   grid / canvas / mind map      REST + server-sent events     images + .openboard/
```

## Storage

```
<OPENBOARD_DIR>/
  any/sub/folders/*.jpg|png|gif|webp|avif|svg   your images, untouched
  .openboard/
    db.json      tags, folders, notes, source links, canvases (compact JSON, written atomically)
    thumbs/      one 720px WebP per image, made on first view, pruned when stale
    trash/       images you moved to trash
```

- **Each image is stored once.** Folders and tags are references in `db.json`, so one image can sit in several folders without copies. Uploads are fingerprinted (SHA-1), and adding identical bytes again reuses the existing file.
- **Items are keyed by their path** inside the board folder. Renaming or moving a file outside OpenBoard drops its tags and notes.
- **The folder is watched.** Files you copy in from Finder or Explorer show up live, with an "Organize" prompt.

### `db.json`

```jsonc
{
  "version": 2,
  "items":    { "<relative/path.jpg>": { "tags": [], "folders": [], "source": "", "note": "",
                                         "addedAt": 0, "v": 0, "size": 0, "w": 0, "h": 0, "hash": "" } },
  "tags":     { "<id>": { "name": "", "parentId": null } },
  "folders":  { "<id>": { "name": "", "createdAt": 0, "usedAt": 0 } },
  "canvases": { "all" | "untagged" | "tag:<id>" | "folder:<id>": { "<itemId>": { "x": 0, "y": 0, "w": 260, "z": 1 } } }
}
```

## API

| Method | Path | Does |
|---|---|---|
| GET | `/api/state` | Scan the folder and return items, tags, folders and canvases |
| GET | `/api/events` | Server-sent events: `changed` when files change on disk |
| POST | `/api/upload` | Raw image body; headers `x-filename`, optional `x-tags`. Returns `{ id, duplicate }` |
| PATCH | `/api/items` | `{ ids, add, remove, addFolders, removeFolders, source, note }` |
| DELETE | `/api/items` | `{ ids }`: move the files to `.openboard/trash/` |
| POST, PATCH, DELETE | `/api/tags[/:id]` | Create `{ name, parentId }`, rename or re-parent `{ name, parentId }`, delete |
| POST, PATCH, DELETE | `/api/folders[/:id]` | Create, rename, delete (images stay) |
| PUT, DELETE | `/api/canvas/:key` | Save or reset one section's canvas |
| GET | `/files/*`, `/thumbs/*` | Originals and thumbnails (immutable-cached by `?v=<mtime>`) |

## Front end

- `src/App.jsx`: routing (`#/all`, `#/untagged`, `#/upload`, `#/folders[/id]`, `#/tags[/id]`, plus `/grid|canvas|mind`), filters, sort, fuzzy search (`src/fuzzy.js`), uploads, clipboard.
- `src/views/`: `GridView` (virtualised masonry with Motion springs), `CanvasView`, `MindMapView` (lazy-loaded React Flow), `LibraryView`, `UploadView`.
- `src/components/`: pickers, panels, the floating view dock, upload card.
- Bundles are split (`vite.config.js`): react, motion, icons, vendor, and a lazy mind-map chunk.

## Server modules

- `server/index.js`: routes, static files, dev (Vite middleware) or production (`dist/`).
- `server/store.js`: folder scan, `db.json`, thumbnails (sharp), dedupe, trash, watcher.
- `server/security.js`: host allowlist, origin check, security headers, passcode.
