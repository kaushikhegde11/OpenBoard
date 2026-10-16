import fs from 'node:fs/promises';
import fsSync from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import crypto from 'node:crypto';
import sharp from 'sharp';

export const IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.gif', '.webp', '.avif', '.svg']);
const META = '.openboard';
const THUMB_SIZE = 720;
// Refuse to decode images over ~200 megapixels, so a tiny file that expands to a huge image can't exhaust memory.
const MAX_PIXELS = 200_000_000;
const PALETTE = ['#f2a7a0', '#f5c28e', '#e8d58a', '#acd3a2', '#95cdc2', '#a3c3ea', '#bcb1e8', '#e5abd0', '#cdbca9'];
const OLD_PALETTE = ['#e8a33d', '#e06c5f', '#d16ba5', '#9b7be0', '#5b8def', '#3fb1b1', '#5fb36b', '#b5a642', '#a1887f'];

export function resolveRoot(raw) {
  const expanded = raw.startsWith('~') ? path.join(os.homedir(), raw.slice(1)) : raw;
  return path.resolve(expanded);
}

export function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

// Only plain web links are stored, so a source can never become a javascript: or file: link.
export function cleanSource(raw) {
  const text = String(raw ?? '').trim();
  if (!text) return '';
  let url = null;
  try { url = new URL(/^[a-z][\w+.-]*:/i.test(text) ? text : `https://${text}`); } catch { /* not a URL */ }
  if (!url || !['http:', 'https:'].includes(url.protocol) || !url.hostname.includes('.')) {
    throw httpError(400, 'Source link must be a web address, like https://example.com/image');
  }
  return url.href.slice(0, 2048);
}

const toId = (root, abs) => path.relative(root, abs).split(path.sep).join('/');

async function exists(p) {
  try { await fs.access(p); return true; } catch { return false; }
}

async function mapLimit(list, limit, fn) {
  let i = 0;
  const workers = Array.from({ length: Math.min(limit, list.length) }, async () => {
    while (i < list.length) await fn(list[i++]);
  });
  await Promise.all(workers);
}

// Content fingerprint, streamed so large files never sit in memory.
function hashFile(abs) {
  return new Promise((resolve, reject) => {
    const h = crypto.createHash('sha1');
    fsSync.createReadStream(abs).on('data', (c) => h.update(c)).on('error', reject).on('end', () => resolve(h.digest('hex')));
  });
}

async function readDims(abs) {
  try {
    const m = await sharp(abs, { limitInputPixels: MAX_PIXELS }).metadata();
    // EXIF orientations 5-8 are rotated 90deg, so width and height swap on display
    const swap = m.orientation >= 5;
    const w = swap ? m.height : m.width;
    const h = swap ? m.width : m.height;
    if (w > 0 && h > 0) return { w, h };
  } catch { /* unreadable image, use fallback */ }
  return { w: 4, h: 3 };
}

export class Store {
  constructor(root) {
    this.root = root;
    this.name = path.basename(root);
    this.metaDir = path.join(root, META);
    this.dbPath = path.join(this.metaDir, 'db.json');
    this.thumbsDir = path.join(this.metaDir, 'thumbs');
    this.trashDir = path.join(this.metaDir, 'trash');
    this.queue = Promise.resolve();
    this.pendingThumbs = new Map();
    this.db = null;
  }

  async init() {
    await fs.mkdir(this.thumbsDir, { recursive: true });
    await fs.mkdir(this.trashDir, { recursive: true });
    try {
      this.db = JSON.parse(await fs.readFile(this.dbPath, 'utf8'));
    } catch (e) {
      if (e.code !== 'ENOENT') throw e;
      this.db = { version: 2, items: {}, tags: {}, folders: {}, canvases: {} };
      await this.save();
    }
    this.db.items ??= {};
    this.db.tags ??= {};
    this.db.folders ??= {};
    // v1 had one board-wide canvas; it becomes the "All images" section canvas.
    this.db.canvases ??= {};
    if (this.db.canvas) {
      this.db.canvases.all ??= this.db.canvas;
      delete this.db.canvas;
      this.db.version = 2;
    }
    for (const it of Object.values(this.db.items)) {
      it.folders ??= [];
      it.source ??= '';
      it.note ??= '';
    }
    // Earlier versions used saturated tag colours; move them to the pastel set at the same position.
    for (const tag of Object.values(this.db.tags)) {
      const i = OLD_PALETTE.indexOf(tag.color);
      if (i >= 0) tag.color = PALETTE[i];
    }
  }

  // Runs operations one at a time so scans and edits never interleave.
  serial(fn) {
    const run = this.queue.then(fn);
    this.queue = run.catch(() => {});
    return run;
  }

  async save() {
    const tmp = this.dbPath + '.tmp';
    await fs.writeFile(tmp, JSON.stringify(this.db)); // compact: the file grows with every image
    await fs.rename(tmp, this.dbPath);
  }

  // Thumbnails are named <path hash>-<mtime>-<size>.webp; anything else in the folder is stale.
  thumbName(id, v) {
    return `${crypto.createHash('sha1').update(id).digest('hex').slice(0, 16)}-${v}-${THUMB_SIZE}.webp`;
  }

  async pruneThumbs() {
    const keep = new Set(Object.entries(this.db.items).map(([id, it]) => this.thumbName(id, it.v)));
    let names;
    try { names = await fs.readdir(this.thumbsDir); } catch { return; }
    await mapLimit(names.filter((n) => !keep.has(n) && !n.includes('.tmp.')), 16, (n) => fs.rm(path.join(this.thumbsDir, n), { force: true }));
  }

  findByHash(hash) {
    return Object.entries(this.db.items).find(([, it]) => it.hash === hash)?.[0] ?? null;
  }

  safe(rel) {
    const abs = path.resolve(this.root, rel);
    const r = path.relative(this.root, abs);
    if (!r || r.startsWith('..') || path.isAbsolute(r) || r.split(path.sep)[0] === META) {
      throw httpError(400, 'Invalid path');
    }
    return abs;
  }

  snapshot() {
    const items = Object.entries(this.db.items)
      .map(([id, it]) => ({ id, ...it }))
      .sort((a, b) => b.addedAt - a.addedAt);
    const home = os.homedir();
    const display = this.root.startsWith(home + path.sep) ? `~${this.root.slice(home.length)}` : this.root;
    return { root: this.root, display, name: this.name, items, tags: this.db.tags, folders: this.db.folders, canvases: this.db.canvases };
  }

  async scan() {
    const out = [];
    const walk = async (dir) => {
      let entries;
      try { entries = await fs.readdir(dir, { withFileTypes: true }); } catch { return; }
      for (const e of entries) {
        if (e.name.startsWith('.') || e.name === 'node_modules') continue;
        const abs = path.join(dir, e.name);
        if (e.isDirectory()) await walk(abs);
        else if (e.isFile() && IMAGE_EXT.has(path.extname(e.name).toLowerCase())) out.push(abs);
      }
    };
    await walk(this.root);
    const files = [];
    await mapLimit(out, 32, async (abs) => {
      try {
        const st = await fs.stat(abs);
        files.push({ id: toId(this.root, abs), abs, v: Math.round(st.mtimeMs), size: st.size });
      } catch { /* removed during scan */ }
    });
    return files;
  }

  state() {
    return this.serial(async () => {
      const files = await this.scan();
      const { items } = this.db;
      const seen = new Set();
      const needDims = [];
      let dirty = false;
      for (const f of files) {
        seen.add(f.id);
        const it = items[f.id];
        if (!it) {
          items[f.id] = { tags: [], folders: [], source: '', note: '', addedAt: f.v, v: f.v, size: f.size, w: 4, h: 3 };
          needDims.push(f);
        } else if (it.v !== f.v || !it.hash) {
          Object.assign(it, { v: f.v, size: f.size });
          needDims.push(f);
        } else continue;
        dirty = true;
      }
      await mapLimit(needDims, 16, async (f) =>
        Object.assign(items[f.id], await readDims(f.abs), { hash: await hashFile(f.abs) }),
      );
      for (const id of Object.keys(items)) {
        if (seen.has(id)) continue;
        delete items[id];
        this.forgetOnCanvases(id);
        dirty = true;
      }
      if (dirty) await this.save();
      if (dirty || !this.thumbsPruned) {
        this.thumbsPruned = true;
        await this.pruneThumbs();
      }
      return this.snapshot();
    });
  }

  upload(name, buf, tags = []) {
    return this.serial(async () => {
      const clean = path.basename(name || '').replace(/[^\w.\- ()]+/g, '_').trim();
      const ext = path.extname(clean).toLowerCase();
      if (!clean || !IMAGE_EXT.has(ext)) throw httpError(400, `Unsupported file: ${name}`);
      // The extension alone proves nothing: the bytes must decode as an image within the pixel limit.
      try {
        const m = await sharp(buf, { limitInputPixels: MAX_PIXELS }).metadata();
        if (!m.width || !m.height) throw new Error('no dimensions');
      } catch {
        throw httpError(400, `${clean} is not a readable image (or is larger than 200 megapixels)`);
      }
      // Same bytes already on the board: reuse that file instead of storing a second copy.
      const hash = crypto.createHash('sha1').update(buf).digest('hex');
      const existing = this.findByHash(hash);
      if (existing) {
        const it = this.db.items[existing];
        for (const t of tags) if (this.db.tags[t] && !it.tags.includes(t)) it.tags.push(t);
        await this.save();
        return { id: existing, duplicate: true };
      }
      const stem = clean.slice(0, -ext.length) || 'image';
      let file = clean;
      for (let n = 1; await exists(path.join(this.root, file)); n++) file = `${stem}-${n}${ext}`;
      const abs = path.join(this.root, file);
      await fs.writeFile(abs, buf, { flag: 'wx' });
      const st = await fs.stat(abs);
      const v = Math.round(st.mtimeMs);
      this.db.items[file] = {
        tags: tags.filter((t) => this.db.tags[t]),
        folders: [],
        source: '',
        note: '',
        addedAt: Date.now(),
        v,
        size: st.size,
        hash,
        ...(await readDims(abs)),
      };
      await this.save();
      return { id: file };
    });
  }

  editItems({ ids = [], add = [], remove = [], addFolders = [], removeFolders = [], source, note }) {
    const text = note === undefined ? undefined : String(note).trim().slice(0, 2000);
    return this.serial(async () => {
      const link = source === undefined ? undefined : cleanSource(source);
      const now = Date.now();
      for (const f of addFolders) if (this.db.folders[f]) this.db.folders[f].usedAt = now;
      for (const id of ids) {
        const it = this.db.items[id];
        if (!it) continue;
        const tagSet = new Set(it.tags);
        for (const t of add) if (this.db.tags[t]) tagSet.add(t);
        for (const t of remove) tagSet.delete(t);
        it.tags = [...tagSet];
        const folderSet = new Set(it.folders);
        for (const f of addFolders) if (this.db.folders[f]) folderSet.add(f);
        for (const f of removeFolders) folderSet.delete(f);
        it.folders = [...folderSet];
        if (link !== undefined) it.source = link;
        if (text !== undefined) it.note = text;
      }
      await this.save();
      return this.snapshot();
    });
  }

  createFolder({ name }) {
    return this.serial(async () => {
      const label = String(name ?? '').trim().slice(0, 120);
      if (!label) throw httpError(400, 'Folder name required');
      const existing = Object.entries(this.db.folders).find(([, f]) => f.name.toLowerCase() === label.toLowerCase());
      if (existing) return { ...this.snapshot(), created: existing[0] };
      const id = crypto.randomUUID().slice(0, 8);
      const now = Date.now();
      this.db.folders[id] = { name: label, createdAt: now, usedAt: now };
      await this.save();
      return { ...this.snapshot(), created: id };
    });
  }

  updateFolder(id, { name }) {
    return this.serial(async () => {
      const folder = this.db.folders[id];
      if (!folder) throw httpError(404, 'Folder not found');
      const label = String(name ?? '').trim().slice(0, 120);
      if (!label) throw httpError(400, 'Folder name required');
      folder.name = label;
      await this.save();
      return this.snapshot();
    });
  }

  deleteFolder(id) {
    return this.serial(async () => {
      if (!this.db.folders[id]) throw httpError(404, 'Folder not found');
      for (const it of Object.values(this.db.items)) it.folders = it.folders.filter((f) => f !== id);
      delete this.db.folders[id];
      delete this.db.canvases[`folder:${id}`];
      await this.save();
      return this.snapshot();
    });
  }

  trashItems({ ids = [] }) {
    return this.serial(async () => {
      for (const id of ids) {
        if (!this.db.items[id]) continue;
        const abs = this.safe(id);
        const dest = path.join(this.trashDir, `${Date.now()}-${id.replaceAll('/', '__')}`);
        try { await fs.rename(abs, dest); } catch (e) { if (e.code !== 'ENOENT') throw e; }
        delete this.db.items[id];
        this.forgetOnCanvases(id);
      }
      await this.save();
      return this.snapshot();
    });
  }

  createTag({ name, parentId = null, color }) {
    return this.serial(async () => {
      const label = String(name ?? '').trim().slice(0, 120);
      if (!label) throw httpError(400, 'Tag name required');
      if (parentId && !this.db.tags[parentId]) throw httpError(400, 'Parent tag not found');
      const id = crypto.randomUUID().slice(0, 8);
      const n = Object.keys(this.db.tags).length;
      this.db.tags[id] = { name: label, parentId: parentId || null, color: color || PALETTE[n % PALETTE.length] };
      await this.save();
      return { ...this.snapshot(), created: id };
    });
  }

  updateTag(id, patch) {
    return this.serial(async () => {
      const tag = this.db.tags[id];
      if (!tag) throw httpError(404, 'Tag not found');
      if (patch.name !== undefined) {
        const label = String(patch.name).trim().slice(0, 120);
        if (!label) throw httpError(400, 'Tag name required');
        tag.name = label;
      }
      if (patch.color !== undefined) tag.color = String(patch.color);
      if (patch.parentId !== undefined) {
        const parentId = patch.parentId || null;
        if (parentId && !this.db.tags[parentId]) throw httpError(400, 'Parent tag not found');
        for (let p = parentId; p; p = this.db.tags[p]?.parentId) {
          if (p === id) throw httpError(400, 'A tag cannot be moved inside itself');
        }
        tag.parentId = parentId;
      }
      await this.save();
      return this.snapshot();
    });
  }

  deleteTag(id) {
    return this.serial(async () => {
      const tag = this.db.tags[id];
      if (!tag) throw httpError(404, 'Tag not found');
      for (const t of Object.values(this.db.tags)) if (t.parentId === id) t.parentId = tag.parentId;
      for (const it of Object.values(this.db.items)) it.tags = it.tags.filter((t) => t !== id);
      delete this.db.tags[id];
      delete this.db.canvases[`tag:${id}`];
      await this.save();
      return this.snapshot();
    });
  }

  forgetOnCanvases(id) {
    for (const canvas of Object.values(this.db.canvases)) delete canvas[id];
  }

  // Section keys: all, untagged, tag:<id>, folder:<id>.
  checkCanvasKey(key) {
    if (key === 'all' || key === 'untagged') return;
    const [kind, id] = String(key).split(':');
    if (kind === 'tag' && this.db.tags[id]) return;
    if (kind === 'folder' && this.db.folders[id]) return;
    throw httpError(400, `Unknown section: ${key}`);
  }

  setCanvas(key, canvas = {}) {
    return this.serial(async () => {
      this.checkCanvasKey(key);
      const next = {};
      for (const [id, p] of Object.entries(canvas)) {
        if (!this.db.items[id] || !p) continue;
        const { x, y, w, z } = p;
        if ([x, y, w, z].every(Number.isFinite)) next[id] = { x, y, w: Math.max(20, w), z };
      }
      this.db.canvases[key] = next;
      await this.save();
      return { ok: true };
    });
  }

  deleteCanvas(key) {
    return this.serial(async () => {
      delete this.db.canvases[key];
      await this.save();
      return this.snapshot();
    });
  }

  async thumb(id) {
    const abs = this.safe(id);
    const st = await fs.stat(abs);
    const out = path.join(this.thumbsDir, this.thumbName(id, Math.round(st.mtimeMs)));
    if (await exists(out)) return out;
    if (this.pendingThumbs.has(out)) return this.pendingThumbs.get(out);
    const tmp = out.replace(/\.webp$/, `.${process.pid}.tmp.webp`);
    const job = sharp(abs, { limitInputPixels: MAX_PIXELS })
      .rotate()
      .resize(THUMB_SIZE, THUMB_SIZE, { fit: 'inside', withoutEnlargement: true })
      .webp({ quality: 78 })
      .toFile(tmp)
      .then(() => fs.rename(tmp, out))
      .then(() => out)
      .finally(() => this.pendingThumbs.delete(out));
    this.pendingThumbs.set(out, job);
    return job;
  }

  watch(onChange) {
    let timer;
    try {
      const watcher = fsSync.watch(this.root, { recursive: true }, (_event, file) => {
        if (file && String(file).split(path.sep)[0] === META) return;
        clearTimeout(timer);
        timer = setTimeout(onChange, 250);
      });
      watcher.on('error', (e) => console.warn('Folder watch error:', e.message));
    } catch (e) {
      console.warn('Folder watch unavailable:', e.message);
    }
  }
}
