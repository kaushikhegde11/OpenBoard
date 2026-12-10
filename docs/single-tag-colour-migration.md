# Migration: one colour for all tags

This guide updates an OpenBoard server (for example, the laptop that hosts your board) to the version where every tag uses one colour.

## What changed

- Tags no longer have their own colour. Every tag uses one colour, `--tag` (`#a3c3ea`, sky), in light and dark mode.
- Tags are told apart by name, for example "posters" or "editorials". A colour per tag added no information.
- You can no longer click a tag's dot to change its colour. The dot is now only a marker.
- The API no longer takes `color`. `POST /api/tags` takes `{ name, parentId }`. `PATCH /api/tags/:id` takes `{ name, parentId }`. If a client still sends `color`, the server ignores it.
- `db.json` no longer stores a colour on each tag.
- To change the tag colour for all tags, edit `--tag` in `src/styles.css`, then rebuild.

No dependencies changed. You do not have to do `npm install`, but it is safe to do it.

## Before you start

1. Find the OpenBoard folder on the server. The commands below use `~/OpenBoard`. If your folder is different, use your path.
2. Find how the server runs. If you followed the README, it runs with pm2 under the name `openboard`. To check, do this command:

```bash
pm2 list
```

If you see `openboard` in the list, use the pm2 commands below. If you do not use pm2, stop the server with Ctrl+C in its terminal, and start it again with `npm start`.

## 1. Back up your board data (optional)

The update does not delete images, tags, folders, notes or canvases. A backup is still a good idea.

Your data is in `<OPENBOARD_DIR>/.openboard/db.json`. To see your `OPENBOARD_DIR`, do this command:

```bash
grep OPENBOARD_DIR ~/OpenBoard/.env
```

Copy `db.json` to a backup file. Replace the path with your `OPENBOARD_DIR`:

```bash
cp ~/Pictures/moodboard/.openboard/db.json ~/Pictures/moodboard/.openboard/db.backup-before-single-tag-colour.json
```

## 2. Get the change

Do one of these two procedures.

### A. The change is merged into `main`

```bash
cd ~/OpenBoard
npm run update
```

`npm run update` does `git pull`, `npm install` and `npm run build`.

### B. The change is only on the branch `single-tag-colour`

```bash
cd ~/OpenBoard
git fetch origin
git switch single-tag-colour
git pull
npm install
npm run build
```

If `git switch` stops because of local changes, do `git status` and look at the changes before you continue. Do not discard changes that you need.

## 3. Restart the server

With pm2:

```bash
pm2 restart openboard
```

Without pm2: stop the server with Ctrl+C, then do this command:

```bash
npm start
```

## 4. What happens to your existing boards

- You do not have to do anything to your boards.
- When the server opens a board, it removes the old `color` field from each tag. The tag names, the nesting, and the tagged images stay the same.
- The file `db.json` loses the `color` fields the next time OpenBoard saves, for example when you add or tag an image.
- If you use more than one board folder, each board is updated when the server opens it.

## 5. Make sure the update worked

1. Open OpenBoard in your browser. Reload with ⌘⇧R (Ctrl+Shift+R on Windows and Linux) so the browser loads the new build.
2. Look at the tag list in the sidebar. All the dots have the same light blue colour.
3. Click a tag's dot. Nothing changes. There is no "Change color" tooltip.
4. Select an image. The tag chips in the detail panel have the same light blue tint.
5. Open the mind map. All the tag nodes have the same border colour.
6. Optional: to check the data, do this command. It shows how many tags still have a colour. After the next save, the number is 0:

```bash
python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(sum('color' in t for t in d['tags'].values()))" ~/Pictures/moodboard/.openboard/db.json
```

## Roll back

If you must go back to per-tag colours:

1. Go back to the earlier code.

   If you used procedure B (the branch):

   ```bash
   cd ~/OpenBoard
   git switch main
   npm run build
   ```

   If the change is merged into `main`, go back to the commit before the merge. Replace `<commit>` with that commit (find it with `git log --oneline`):

   ```bash
   cd ~/OpenBoard
   git switch --detach <commit>
   npm run build
   ```

2. Restart the server (see step 3).
3. The old version gives each tag without a colour a grey dot. To get the old colours back, stop the server, copy your backup over `db.json`, then start the server:

   ```bash
   pm2 stop openboard
   cp ~/Pictures/moodboard/.openboard/db.backup-before-single-tag-colour.json ~/Pictures/moodboard/.openboard/db.json
   pm2 start openboard
   ```

   Caution: this also removes any changes you made to the board after the backup.
