import { useCallback, useEffect, useState } from 'react';

// Pages: #/all, #/untagged, #/upload, #/folders, #/folders/<id>, #/tags, #/tags/<id>, each optionally /<mode>.
export const MODES = ['grid', 'canvas', 'mind'];

export function parseHash(hash) {
  const parts = hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  let [section = 'all', id, mode] = parts;
  if (!['all', 'untagged', 'upload', 'folders', 'tags'].includes(section)) section = 'all';
  if ((section === 'all' || section === 'untagged') && MODES.includes(id)) { mode = id; id = undefined; }
  if ((section === 'folders' || section === 'tags') && MODES.includes(id)) { mode = id; id = undefined; }
  return { section, id: id || null, mode: MODES.includes(mode) ? mode : null };
}

export function toHash({ section, id, mode }) {
  return `#/${[section, id, mode].filter(Boolean).map(encodeURIComponent).join('/')}`;
}

// A page key names a section: all, untagged, upload, folders, tags, folder:<id>, tag:<id>.
export function pageKey({ section, id }) {
  if (section === 'folders' && id) return `folder:${id}`;
  if (section === 'tags' && id) return `tag:${id}`;
  return section;
}

export function useRoute() {
  const [route, setRoute] = useState(() => parseHash(location.hash));
  useEffect(() => {
    const onHash = () => setRoute(parseHash(location.hash));
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);
  const go = useCallback((next) => {
    const hash = toHash(next);
    if (hash !== location.hash) location.hash = hash;
    else setRoute(parseHash(hash));
  }, []);
  return [route, go];
}
