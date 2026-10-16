import { descendants } from './tags.js';
import { fileName } from './api.js';

export const EMPTY_FILTERS = { tags: [], folders: [], types: [], untagged: false, hasSource: false };

export const SORTS = [
  { id: 'newest', label: 'Newest added' },
  { id: 'oldest', label: 'Oldest added' },
  { id: 'name', label: 'Name, A to Z' },
  { id: 'name-desc', label: 'Name, Z to A' },
  { id: 'size', label: 'Largest file' },
  { id: 'tagged', label: 'Most tagged' },
];

export const extOf = (id) => (id.split('.').pop() || '').toLowerCase().replace('jpeg', 'jpg');

export const filterCount = (f) =>
  f.tags.length + f.folders.length + f.types.length + (f.untagged ? 1 : 0) + (f.hasSource ? 1 : 0);

// Same category matches any; categories combine with AND. Tags include their child tags.
export function makeMatcher(filters, tags) {
  const tagSet = new Set();
  for (const t of filters.tags) if (tags[t]) for (const d of descendants(tags, t)) tagSet.add(d);
  const folderSet = new Set(filters.folders);
  const typeSet = new Set(filters.types);
  return (it) => {
    if (tagSet.size && !it.tags.some((t) => tagSet.has(t))) return false;
    if (folderSet.size && !(it.folders || []).some((f) => folderSet.has(f))) return false;
    if (typeSet.size && !typeSet.has(extOf(it.id))) return false;
    if (filters.untagged && it.tags.some((t) => tags[t])) return false;
    if (filters.hasSource && !it.source) return false;
    return true;
  };
}

const byName = (a, b) => fileName(a.id).localeCompare(fileName(b.id), undefined, { numeric: true, sensitivity: 'base' });

export function sortItems(list, sort) {
  const out = [...list];
  switch (sort) {
    case 'oldest': return out.sort((a, b) => a.addedAt - b.addedAt);
    case 'name': return out.sort(byName);
    case 'name-desc': return out.sort((a, b) => byName(b, a));
    case 'size': return out.sort((a, b) => b.size - a.size);
    case 'tagged': return out.sort((a, b) => b.tags.length - a.tags.length || b.addedAt - a.addedAt);
    default: return out.sort((a, b) => b.addedAt - a.addedAt);
  }
}
