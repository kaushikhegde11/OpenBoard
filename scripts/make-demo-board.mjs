// Generates examples/demo-board: a dozen abstract study images plus tags and folders,
// so a fresh clone has something to explore. Run: npm run demo:reset
import fs from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import sharp from 'sharp';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'examples', 'demo-board');

// [file, width, height, background, accent, shape, tags, folders]
const studies = [
  ['colour-field-sky.jpg', 1200, 900, '#a3c3ea', '#f6f6f5', 'circle', ['colour'], ['calm']],
  ['colour-field-rose.jpg', 900, 1200, '#f2a7a0', '#18181a', 'bar', ['colour'], ['warm']],
  ['colour-field-sage.jpg', 1000, 1000, '#acd3a2', '#f6f6f5', 'circle', ['colour'], ['calm']],
  ['type-study-black.jpg', 900, 1250, '#18181a', '#f5c28e', 'type', ['type'], ['posters']],
  ['type-study-paper.jpg', 1200, 800, '#efefed', '#18181a', 'type', ['type'], ['posters']],
  ['grid-study-lavender.jpg', 1000, 1300, '#bcb1e8', '#18181a', 'grid', ['layout'], ['calm']],
  ['grid-study-butter.jpg', 1300, 900, '#e8d58a', '#18181a', 'grid', ['layout'], ['warm']],
  ['texture-dots-mint.jpg', 1100, 1100, '#95cdc2', '#18181a', 'dots', ['texture'], ['calm']],
  ['texture-dots-apricot.jpg', 900, 1200, '#f5c28e', '#18181a', 'dots', ['texture'], ['warm', 'posters']],
  ['shape-study-pink.jpg', 1200, 900, '#e5abd0', '#18181a', 'bar', ['layout', 'colour'], ['posters']],
  ['shape-study-sand.jpg', 1000, 1250, '#cdbca9', '#f6f6f5', 'circle', ['colour'], ['warm']],
  ['type-study-sky.jpg', 1200, 1000, '#a3c3ea', '#18181a', 'type', ['type', 'colour'], ['calm']],
];

function svgFor(w, h, bg, fg, shape, label) {
  const m = Math.min(w, h);
  const parts = [`<rect width="100%" height="100%" fill="${bg}"/>`];
  if (shape === 'circle') parts.push(`<circle cx="${w * 0.62}" cy="${h * 0.42}" r="${m * 0.24}" fill="${fg}" fill-opacity="0.85"/>`);
  if (shape === 'bar') parts.push(`<rect x="${w * 0.12}" y="${h * 0.58}" width="${w * 0.76}" height="${m * 0.12}" fill="${fg}"/>`);
  if (shape === 'grid') {
    for (let i = 1; i < 6; i++) parts.push(`<line x1="${(w / 6) * i}" y1="0" x2="${(w / 6) * i}" y2="${h}" stroke="${fg}" stroke-opacity="0.25" stroke-width="2"/>`);
    parts.push(`<rect x="${w / 6}" y="${h * 0.3}" width="${(w / 6) * 2}" height="${h * 0.4}" fill="${fg}"/>`);
  }
  if (shape === 'dots') {
    const step = m / 9;
    for (let x = step; x < w; x += step) for (let y = step; y < h; y += step) parts.push(`<circle cx="${x}" cy="${y}" r="${step * 0.18}" fill="${fg}" fill-opacity="0.75"/>`);
  }
  if (shape === 'type') {
    parts.push(`<text x="${w * 0.08}" y="${h * 0.5}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${m * 0.2}" fill="${fg}" letter-spacing="-4">Open</text>`);
    parts.push(`<text x="${w * 0.08}" y="${h * 0.5 + m * 0.2}" font-family="Helvetica, Arial, sans-serif" font-weight="700" font-size="${m * 0.2}" fill="${fg}" letter-spacing="-4">Board</text>`);
  }
  parts.push(`<text x="${w * 0.08}" y="${h - m * 0.06}" font-family="Helvetica, Arial, sans-serif" font-size="${m * 0.035}" fill="${fg}" fill-opacity="0.7">${label}</text>`);
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}">${parts.join('')}</svg>`;
}

const PALETTE = { colour: '#f2a7a0', type: '#a3c3ea', layout: '#bcb1e8', texture: '#acd3a2' };
const FOLDERS = ['calm', 'warm', 'posters'];

await fs.rm(path.join(root), { recursive: true, force: true });
await fs.mkdir(path.join(root, '.openboard'), { recursive: true });

const now = Date.now();
const tags = Object.fromEntries(Object.entries(PALETTE).map(([name, color], i) => [`t${i + 1}`, { name, parentId: null, color }]));
const tagId = Object.fromEntries(Object.entries(tags).map(([id, t]) => [t.name, id]));
const folders = Object.fromEntries(FOLDERS.map((name, i) => [`f${i + 1}`, { name: name[0].toUpperCase() + name.slice(1), createdAt: now, usedAt: now - i }]));
const folderId = Object.fromEntries(FOLDERS.map((name, i) => [name, `f${i + 1}`]));
const items = {};

for (const [i, [file, w, h, bg, fg, shape, t, f]] of studies.entries()) {
  const label = file.replace(/\.jpg$/, '').replace(/-/g, ' ');
  await sharp(Buffer.from(svgFor(w, h, bg, fg, shape, label))).jpeg({ quality: 82 }).toFile(path.join(root, file));
  items[file] = {
    tags: t.map((n) => tagId[n]),
    folders: f.map((n) => folderId[n]),
    source: '',
    note: i === 0 ? 'Calm, flat colour with one soft shape. A good opener for a quiet board.' : '',
    addedAt: now - i * 60000,
    v: 0, // the server fills in size, dimensions and fingerprint on first scan
  };
}

await fs.writeFile(path.join(root, '.openboard', 'db.json'), JSON.stringify({ version: 2, items, tags, folders, canvases: {} }));
console.log(`Demo board written to ${path.relative(process.cwd(), root)} (${studies.length} images)`);
