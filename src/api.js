async function request(method, url, body) {
  const res = await fetch(url, {
    method,
    headers: body ? { 'Content-Type': 'application/json' } : undefined,
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || res.statusText);
  return data;
}

export const api = {
  state: () => request('GET', '/api/state'),
  upload: (file, tags = []) =>
    fetch('/api/upload', {
      method: 'POST',
      headers: {
        'x-filename': encodeURIComponent(file.name),
        'x-tags': tags.join(','),
        'Content-Type': file.type || 'application/octet-stream',
      },
      body: file,
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || res.statusText);
      return data;
    }),
  editItems: (ids, add = [], remove = []) => request('PATCH', '/api/items', { ids, add, remove }),
  // patch: { add, remove, addFolders, removeFolders, source }
  organize: (ids, patch) => request('PATCH', '/api/items', { ids, ...patch }),
  trashItems: (ids) => request('DELETE', '/api/items', { ids }),
  createTag: (tag) => request('POST', '/api/tags', tag),
  updateTag: (id, patch) => request('PATCH', `/api/tags/${id}`, patch),
  deleteTag: (id) => request('DELETE', `/api/tags/${id}`),
  createFolder: (name) => request('POST', '/api/folders', { name }),
  updateFolder: (id, patch) => request('PATCH', `/api/folders/${id}`, patch),
  deleteFolder: (id) => request('DELETE', `/api/folders/${id}`),
  saveCanvas: (key, canvas) => request('PUT', `/api/canvas/${encodeURIComponent(key)}`, { canvas }),
  deleteCanvas: (key) => request('DELETE', `/api/canvas/${encodeURIComponent(key)}`),
};

const encodePath = (id) => id.split('/').map(encodeURIComponent).join('/');
export const fileUrl = (item) => `/files/${encodePath(item.id)}?v=${item.v}`;
export const thumbUrl = (item) => `/thumbs/${encodePath(item.id)}?v=${item.v}`;
export const fileName = (id) => id.split('/').pop();

export function subscribe(onChange) {
  const es = new EventSource('/api/events');
  es.addEventListener('changed', onChange);
  return () => es.close();
}

// Drag payload for moving board items between views and onto tags.
export const ITEM_MIME = 'application/x-openboard-items';
export const readDraggedItems = (e) => {
  try { return JSON.parse(e.dataTransfer.getData(ITEM_MIME) || '[]'); } catch { return []; }
};
export const isItemDrag = (e) => e.dataTransfer.types.includes(ITEM_MIME);
