export const PALETTE = ['#f2a7a0', '#f5c28e', '#e8d58a', '#acd3a2', '#95cdc2', '#a3c3ea', '#bcb1e8', '#e5abd0', '#cdbca9'];

export const UNTAGGED = '__untagged';

// parentId -> sorted child ids ('' key holds root tags)
export function childMap(tags) {
  const map = new Map();
  for (const [id, t] of Object.entries(tags)) {
    const key = t.parentId && tags[t.parentId] ? t.parentId : '';
    if (!map.has(key)) map.set(key, []);
    map.get(key).push(id);
  }
  for (const list of map.values()) list.sort((a, b) => tags[a].name.localeCompare(tags[b].name));
  return map;
}

export function descendants(tags, id) {
  const out = new Set([id]);
  const children = childMap(tags);
  const stack = [id];
  while (stack.length) for (const c of children.get(stack.pop()) || []) if (!out.has(c)) out.add(c), stack.push(c);
  return out;
}

export function tagPath(tags, id) {
  const parts = [];
  for (let t = id, guard = 0; t && tags[t] && guard < 50; t = tags[t].parentId, guard++) parts.unshift(tags[t].name);
  return parts.join(' / ');
}

// Number of items tagged with each tag or any of its descendants.
export function tagCounts(tags, items) {
  const counts = {};
  for (const it of items) {
    const hit = new Set();
    for (const t of it.tags) for (let p = t, g = 0; p && tags[p] && g < 50; p = tags[p].parentId, g++) hit.add(p);
    for (const t of hit) counts[t] = (counts[t] || 0) + 1;
  }
  return counts;
}

export const TAG_MIME = 'application/x-openboard-tag';

export const nextColor = (color) => PALETTE[(PALETTE.indexOf(color) + 1) % PALETTE.length];
