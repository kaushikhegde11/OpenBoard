import { fileUrl } from './api.js';

const stamp = () => {
  const d = new Date();
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}${p(d.getMonth() + 1)}${p(d.getDate())}-${p(d.getHours())}${p(d.getMinutes())}${p(d.getSeconds())}`;
};
const extFor = (type) => ({ 'image/jpeg': 'jpg', 'image/gif': 'gif', 'image/webp': 'webp', 'image/avif': 'avif', 'image/svg+xml': 'svg' })[type] || 'png';

// Browsers name clipboard images "image.png" (or nothing); give them a readable, unique name.
function named(file, i) {
  const generic = !file.name || /^image\.(png|jpe?g|gif|webp)$/i.test(file.name);
  if (!generic) return file;
  return new File([file], `pasted-${stamp()}-${i + 1}.${extFor(file.type)}`, { type: file.type || 'image/png' });
}

// Images from a paste event: files copied in Finder, or image data copied from a browser or screenshot tool.
export function filesFromPaste(e) {
  const data = e.clipboardData;
  if (!data) return [];
  let files = [...(data.files || [])];
  if (!files.length) {
    files = [...(data.items || [])].filter((it) => it.kind === 'file').map((it) => it.getAsFile()).filter(Boolean);
  }
  return files.filter((f) => f.type.startsWith('image/')).map(named);
}

// The Paste button: reads the clipboard directly. Throws when the browser blocks access.
export async function filesFromClipboard() {
  const out = [];
  for (const item of await navigator.clipboard.read()) {
    const type = item.types.find((t) => t.startsWith('image/'));
    if (type) out.push(new File([await item.getType(type)], '', { type }));
  }
  return out.map(named);
}

async function toPng(blob) {
  if (blob.type === 'image/png') return blob;
  const url = URL.createObjectURL(blob);
  try {
    const img = new Image();
    img.src = url;
    await img.decode();
    const canvas = document.createElement('canvas');
    canvas.width = img.naturalWidth || 1024;
    canvas.height = img.naturalHeight || 1024;
    canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not convert image'))), 'image/png'));
  } finally {
    URL.revokeObjectURL(url);
  }
}

// Copy one board image to the system clipboard as PNG (the format every app accepts).
export async function copyImage(item) {
  if (!navigator.clipboard?.write || typeof ClipboardItem === 'undefined') throw new Error('This browser cannot copy images');
  const png = fetch(fileUrl(item)).then((r) => r.blob()).then(toPng);
  await navigator.clipboard.write([new ClipboardItem({ 'image/png': png })]);
}
