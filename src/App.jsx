import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MagnifyingGlass, SidebarSimple, SquaresFour, TreeStructure, UploadSimple, X, Selection, FolderSimple } from '@phosphor-icons/react';
import { api, fileName, subscribe, thumbUrl } from './api.js';
import { fuzzyScore } from './fuzzy.js';
import { UNTAGGED, descendants, tagCounts } from './tags.js';
import { EMPTY_FILTERS, extOf, filterCount, makeMatcher, sortItems } from './filters.js';
import { cls, isTyping, useStored } from './hooks.js';
import { pageKey, useRoute } from './route.js';
import { copyImage, filesFromClipboard, filesFromPaste } from './clipboard.js';
import { autoLayout } from './layout.js';
import TagTree from './components/TagTree.jsx';
import FolderList from './components/FolderList.jsx';
import DetailPanel from './components/DetailPanel.jsx';
import SortFilter from './components/SortFilter.jsx';
import UploadCard from './components/UploadCard.jsx';
import PageHeader from './components/PageHeader.jsx';
import ViewDock from './components/ViewDock.jsx';
import GridView from './views/GridView.jsx';
import CanvasView from './views/CanvasView.jsx';
import MindMapView from './views/MindMapLazy.jsx';
import UploadView from './views/UploadView.jsx';
import LibraryView, { LIBRARY_SORTS } from './views/LibraryView.jsx';

const VIEWS = [
  { id: 'grid', label: 'Grid', Icon: SquaresFour },
  { id: 'canvas', label: 'Canvas', Icon: Selection },
  { id: 'mind', label: 'Mind map', Icon: TreeStructure },
];
const IMAGE_RE = /\.(jpe?g|png|gif|webp|avif|svg)$/i;
const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

export default function App() {
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [route, go] = useRoute();
  const [modes, setModes] = useStored('mb.modes', {});
  const [tileSize, setTileSize] = useStored('mb.tileSize', 240);
  const [sort, setSort] = useStored('mb.sort', 'newest');
  const [libSort, setLibSort] = useStored('mb.libSort', 'name');
  const [filters, setFilters] = useState(EMPTY_FILTERS);
  const [query, setQuery] = useState('');
  const [selection, setSelection] = useState(() => new Set());
  const [toast, setToast] = useState(null);
  const [fileDrag, setFileDrag] = useState(false);
  const [navOpen, setNavOpen] = useState(false);
  const [batch, setBatch] = useState(null); // upload card: { mode, entries: [{ key, name, preview, status, id, error }] }
  const [uploadTarget, setUploadTarget] = useState(null); // folder or tag the Add images page was opened from
  const searchRef = useRef();
  const anchor = useRef(null);
  const pendingCanvas = useRef(null); // { key, canvas } not yet saved
  const canvasTimer = useRef();
  const toastTimer = useRef();
  const dragDepth = useRef(0);
  const fileInput = useRef();
  const knownIds = useRef(null);
  const busy = useRef(false); // true while the upload card is open, so our own uploads are not reported as "new"

  const notify = useCallback((text, kind = 'info', action = null) => {
    clearTimeout(toastTimer.current);
    setToast({ text, kind, action });
    toastTimer.current = setTimeout(() => setToast(null), action ? 9000 : kind === 'error' ? 5000 : 2500);
  }, []);

  // Keep unsaved canvas edits when a refetch lands mid-save.
  const accept = useCallback((s) => {
    const p = pendingCanvas.current;
    setData(p ? { ...s, canvases: { ...s.canvases, [p.key]: p.canvas } } : s);
  }, []);

  const openOrganize = useCallback((ids, list) => {
    const byId = new Map(list.map((i) => [i.id, i]));
    setBatch({
      mode: 'organize',
      entries: ids.filter((id) => byId.has(id)).map((id) => ({ key: id, name: id, id, preview: thumbUrl(byId.get(id)), status: 'done' })),
    });
  }, []);

  // Files copied into the folder outside the app show up through the folder watcher.
  const noticeNewFiles = useCallback((s) => {
    const ids = s.items.map((i) => i.id);
    if (!knownIds.current) { knownIds.current = new Set(ids); return; }
    const fresh = ids.filter((id) => !knownIds.current.has(id));
    ids.forEach((id) => knownIds.current.add(id));
    if (!fresh.length || busy.current) return;
    notify(`${plural(fresh.length, 'new image')} found in the folder`, 'info', {
      label: 'Organize',
      run: () => openOrganize(fresh, s.items),
    });
  }, [notify, openOrganize]);

  const reload = useCallback(
    () => api.state().then((s) => { accept(s); noticeNewFiles(s); setLoadError(null); }).catch((e) => setLoadError(e.message)),
    [accept, noticeNewFiles],
  );

  useEffect(() => {
    reload();
    return subscribe(reload);
  }, [reload]);

  const run = useCallback(
    async (promise) => {
      try {
        const s = await promise;
        if (s?.items) accept(s);
        return s;
      } catch (e) {
        notify(e.message, 'error');
        reload();
        return null;
      }
    },
    [accept, notify, reload],
  );

  const tags = data?.tags ?? {};
  const folders = data?.folders ?? {};
  const items = data?.items ?? [];
  const canvases = data?.canvases ?? {};

  // ---- page
  const key = pageKey(route);
  const isLibrary = route.section === 'folders' && !route.id ? 'folders' : route.section === 'tags' && !route.id ? 'tags' : null;
  const isUpload = route.section === 'upload';
  const isImagePage = !isLibrary && !isUpload;
  const allowed = isLibrary ? ['grid', 'mind'] : isUpload ? [] : ['grid', 'canvas', 'mind'];
  const mode = allowed.includes(route.mode) ? route.mode : allowed.includes(modes[key]) ? modes[key] : 'grid';
  const setMode = (m) => { setModes((all) => ({ ...all, [key]: m })); go({ ...route, mode: m }); };
  const open = (section, id = null, m = null) => { go({ section, id, mode: m }); setNavOpen(false); };
  // Opening Add images from a folder or tag keeps that section as the destination.
  const openUpload = () => {
    if (!isUpload) setUploadTarget(route.id && (route.section === 'folders' || route.section === 'tags') ? { section: route.section, id: route.id } : null);
    open('upload');
  };

  // Leave a page whose folder or tag was deleted.
  useEffect(() => {
    if (!data || !route.id) return;
    if ((route.section === 'folders' && !data.folders[route.id]) || (route.section === 'tags' && !data.tags[route.id])) {
      go({ section: route.section, id: null, mode: null });
    }
  }, [data, route, go]);

  // Drop extra filters that point at deleted tags or folders.
  useEffect(() => {
    if (!data) return;
    setFilters((f) => {
      const t = f.tags.filter((id) => data.tags[id]);
      const fo = f.folders.filter((id) => data.folders[id]);
      return t.length === f.tags.length && fo.length === f.folders.length ? f : { ...f, tags: t, folders: fo };
    });
  }, [data]);

  // The page decides which images are in scope; the Filter menu narrows inside it.
  const scoped = useMemo(() => {
    if (route.section === 'untagged') return items.filter((i) => !i.tags.some((t) => tags[t]));
    if (route.section === 'folders' && route.id) return items.filter((i) => (i.folders || []).includes(route.id));
    if (route.section === 'tags' && route.id && tags[route.id]) {
      const set = descendants(tags, route.id);
      return items.filter((i) => i.tags.some((t) => set.has(t)));
    }
    return items;
  }, [items, tags, route.section, route.id]);

  const visible = useMemo(() => {
    let list = scoped.filter(makeMatcher(filters, tags));
    const q = query.trim();
    if (!q) return sortItems(list, sort);
    // Fuzzy search: best matches first; equal scores keep the chosen sort order.
    const scored = sortItems(list, sort)
      .map((i, order) => ({
        i,
        order,
        score: fuzzyScore(q, [
          { text: fileName(i.id), weight: 1.2 },
          { text: i.tags.map((t) => tags[t]?.name).join(' '), weight: 1.1 },
          { text: (i.folders || []).map((f) => folders[f]?.name).join(' '), weight: 1.1 },
          { text: i.note, weight: 1 },
          { text: i.source, weight: 0.6 },
        ]),
      }))
      .filter((x) => x.score > 0);
    return scored.sort((a, b) => b.score - a.score || a.order - b.order).map((x) => x.i);
  }, [scoped, tags, folders, filters, query, sort]);

  const counts = useMemo(() => tagCounts(tags, items), [tags, items]);
  const folderCounts = useMemo(() => {
    const c = {};
    for (const it of items) for (const f of it.folders || []) c[f] = (c[f] || 0) + 1;
    return c;
  }, [items]);
  const untaggedCount = useMemo(() => items.filter((i) => !i.tags.some((t) => tags[t])).length, [items, tags]);
  const types = useMemo(() => [...new Set(items.map((i) => extOf(i.id)))].sort(), [items]);
  const selectedItems = useMemo(() => items.filter((i) => selection.has(i.id)), [items, selection]);
  const canvasKeys = useMemo(() => new Set(Object.keys(canvases)), [canvases]);
  const filtering = filterCount(filters) > 0 || !!query.trim();

  const onSelect = useCallback((id, e, order) => {
    setSelection((prev) => {
      if (id == null) return prev.size ? new Set() : prev;
      if (e?.metaKey || e?.ctrlKey) {
        const next = new Set(prev);
        next.has(id) ? next.delete(id) : next.add(id);
        anchor.current = id;
        return next;
      }
      if (e?.shiftKey && anchor.current && order) {
        const a = order.indexOf(anchor.current);
        const b = order.indexOf(id);
        if (a >= 0 && b >= 0) return new Set(order.slice(Math.min(a, b), Math.max(a, b) + 1));
      }
      anchor.current = id;
      return new Set([id]);
    });
  }, []);

  const copySelected = useCallback(async (list) => {
    if (!list.length) return;
    try {
      await copyImage(list[0]);
      notify(list.length > 1 ? 'Copied the first selected image' : 'Copied image', 'success');
    } catch (e) {
      const blocked = e.name === 'NotAllowedError' || /focus|permission/i.test(e.message);
      notify(blocked ? 'The browser blocked copying. Click the image once, then press ⌘C again.' : `Could not copy: ${e.message}`, 'error');
    }
  }, [notify]);

  useEffect(() => {
    const onKey = (e) => {
      if (isTyping(e) || batch) return;
      if (e.key === 'Escape') { setSelection(new Set()); setNavOpen(false); }
      if (!e.metaKey && !e.ctrlKey && !e.altKey) {
        const v = VIEWS[Number(e.key) - 1];
        if (v && allowed.includes(v.id)) setMode(v.id);
        if (e.key === '/') { e.preventDefault(); searchRef.current?.focus(); }
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'a' && isImagePage && mode === 'grid') {
        e.preventDefault();
        setSelection(new Set(visible.map((i) => i.id)));
      }
      if ((e.metaKey || e.ctrlKey) && e.key === 'c' && selectedItems.length && !window.getSelection()?.toString()) {
        e.preventDefault();
        copySelected(selectedItems);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  // ---- tags, folders, items
  const createTag = useCallback(
    async (name, parentId = null) => (await run(api.createTag({ name, parentId })))?.created ?? null,
    [run],
  );
  const renameTag = (id, name) => run(api.updateTag(id, { name }));
  const recolorTag = (id, color) => run(api.updateTag(id, { color }));
  const reparentTag = (id, parentId) => run(api.updateTag(id, { parentId }));
  const deleteTag = (id) => {
    const n = counts[id] || 0;
    if (!confirm(`Delete tag “${tags[id].name}”?${n ? ` The ${plural(n, 'image')} stay on your board; only the tag is removed.` : ''} Child tags move up one level, and its canvas is removed.`)) return;
    run(api.deleteTag(id));
  };
  const assign = (ids, tagId) => ids.length && run(api.editItems(ids, [tagId]));
  const unassign = (ids, tagId) => ids.length && run(api.editItems(ids, [], [tagId]));
  const dropOnTag = (tagId, ids) => {
    if (!ids.length) return;
    assign(ids, tagId);
    notify(`Tagged ${plural(ids.length, 'image')} “${tags[tagId]?.name}”`);
  };

  const createFolder = useCallback(async (name) => (await run(api.createFolder(name)))?.created ?? null, [run]);
  const renameFolder = (id, name) => run(api.updateFolder(id, { name }));
  const deleteFolder = (id) => {
    const n = folderCounts[id] || 0;
    if (!confirm(`Delete folder “${folders[id].name}”?${n ? ` The ${plural(n, 'image')} in it stay on your board.` : ''} Its canvas is removed.`)) return;
    run(api.deleteFolder(id));
  };
  const setFolder = (ids, folderId, on) =>
    ids.length && run(api.organize(ids, on ? { addFolders: [folderId] } : { removeFolders: [folderId] }));
  const dropOnFolder = (folderId, ids, move) => {
    if (!ids.length) return;
    const from = move && route.section === 'folders' && route.id && route.id !== folderId ? route.id : null;
    run(api.organize(ids, { addFolders: [folderId], removeFolders: from ? [from] : [] }));
    notify(`${from ? 'Moved' : 'Added'} ${plural(ids.length, 'image')} to “${folders[folderId]?.name}”`);
  };
  const setSource = (ids, source) => run(api.organize(ids, { source }));
  const trash = async (ids) => {
    if (!confirm(`Move ${plural(ids.length, 'image')} to the board's trash folder (.openboard/trash)? You can restore them from there.`)) return;
    if (await run(api.trashItems(ids))) setSelection(new Set());
  };

  // ---- section canvases
  const saveCanvas = useCallback(
    (canvasKey, canvas) => {
      pendingCanvas.current = { key: canvasKey, canvas };
      setData((d) => ({ ...d, canvases: { ...d.canvases, [canvasKey]: canvas } }));
      clearTimeout(canvasTimer.current);
      canvasTimer.current = setTimeout(async () => {
        const toSave = pendingCanvas.current;
        try {
          await api.saveCanvas(toSave.key, toSave.canvas);
        } catch (e) {
          notify(`Canvas not saved: ${e.message}`, 'error');
        }
        if (pendingCanvas.current === toSave) pendingCanvas.current = null;
      }, 400);
    },
    [notify],
  );

  const sectionItems = (canvasKey) => {
    if (canvasKey === key) return sortItems(scoped, sort);
    if (canvasKey === 'all') return items;
    if (canvasKey === 'untagged') return items.filter((i) => !i.tags.some((t) => tags[t]));
    const [kind, id] = canvasKey.split(':');
    if (kind === 'folder') return items.filter((i) => (i.folders || []).includes(id));
    const set = descendants(tags, id);
    return items.filter((i) => i.tags.some((t) => set.has(t)));
  };
  const makeCanvas = (canvasKey, page) => {
    saveCanvas(canvasKey, autoLayout(sectionItems(canvasKey)));
    try { localStorage.removeItem(`mb.canvas.view.${canvasKey}`); } catch { /* storage unavailable */ }
    go({ ...page, mode: 'canvas' });
    setModes((all) => ({ ...all, [canvasKey]: 'canvas' }));
  };
  const resetCanvas = async (canvasKey) => {
    if (!confirm('Reset this canvas? Image positions are cleared; the images themselves stay.')) return;
    pendingCanvas.current = null;
    await run(api.deleteCanvas(canvasKey));
  };

  // ---- uploads (file picker, drop, paste): open the card first; nothing is written until "Add images"
  const uploadFiles = useCallback(
    (fileList) => {
      const files = [...fileList].filter((f) => f.type.startsWith('image/') || IMAGE_RE.test(f.name));
      if (!files.length) return notify('Those files are not images. Use JPG, PNG, GIF, WebP, AVIF or SVG.', 'error');
      busy.current = true;
      setBatch({
        mode: 'upload',
        entries: files.map((f, i) => ({ key: `${Date.now()}-${i}`, name: f.name, file: f, preview: URL.createObjectURL(f), status: 'ready' })),
      });
    },
    [notify],
  );

  const pasteButton = async () => {
    try {
      const files = await filesFromClipboard();
      if (files.length) uploadFiles(files);
      else notify('No image on the clipboard. Copy an image first.', 'error');
    } catch {
      notify('The browser blocked clipboard access. Press ⌘V instead.', 'error');
    }
  };

  const closeBatch = useCallback(() => {
    setBatch((b) => {
      b?.entries.forEach((e) => e.preview.startsWith('blob:') && URL.revokeObjectURL(e.preview));
      return null;
    });
    busy.current = false;
  }, []);

  const updateEntry = (k, patch) =>
    setBatch((b) => (b ? { ...b, entries: b.entries.map((e) => (e.key === k ? { ...e, ...patch } : e)) } : b));

  const saveBatch = async ({ tagIds, folderIds, source, note }) => {
    let entries = batch.entries;
    let dupes = 0;
    if (batch.mode === 'upload') {
      // Write the files now, then attach the details in one edit.
      entries = await Promise.all(
        entries.map(async (e) => {
          if (e.status === 'done') return e;
          updateEntry(e.key, { status: 'uploading' });
          try {
            const { id, duplicate } = await api.upload(e.file);
            knownIds.current?.add(id);
            if (duplicate) dupes++;
            updateEntry(e.key, { status: 'done', id, duplicate: !!duplicate });
            return { ...e, status: 'done', id };
          } catch (err) {
            updateEntry(e.key, { status: 'error', error: err.message });
            return { ...e, status: 'error' };
          }
        }),
      );
    }
    const ids = [...new Set(entries.filter((e) => e.status === 'done').map((e) => e.id))];
    if (!ids.length) return false;
    const patch = { add: tagIds, addFolders: folderIds, ...(source ? { source } : {}), ...(note ? { note } : {}) };
    const s = await run(api.organize(ids, patch));
    if (!s) return false;
    const failed = entries.length - entries.filter((e) => e.status === 'done').length;
    if (failed) return false; // keep the card open so the errors stay visible; the rest are saved
    const fresh = ids.length - dupes;
    const added = batch.mode !== 'upload' ? `Saved ${plural(ids.length, 'image')}` : fresh ? `Added ${plural(fresh, 'image')}` : 'Details saved';
    notify(dupes ? `${added}. ${dupes === 1 ? 'One image was' : `${dupes} images were`} already on your board, so no copy was made.` : added, 'success');
    closeBatch();
    return true;
  };

  useEffect(() => {
    const onPaste = (e) => {
      if (isTyping(e) || batch) return;
      const files = filesFromPaste(e);
      if (!files.length) return;
      e.preventDefault();
      uploadFiles(files);
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [uploadFiles, batch]);

  const hasFiles = (e) => e.dataTransfer?.types.includes('Files');
  const dropHandlers = {
    onDragEnter: (e) => { if (hasFiles(e) && !batch && !isUpload) { dragDepth.current++; setFileDrag(true); } },
    onDragLeave: (e) => { if (hasFiles(e) && --dragDepth.current <= 0) { dragDepth.current = 0; setFileDrag(false); } },
    onDragOver: (e) => { if (hasFiles(e)) e.preventDefault(); },
    onDrop: (e) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      dragDepth.current = 0;
      setFileDrag(false);
      if (!batch) uploadFiles(e.dataTransfer.files);
    },
  };

  if (!data) {
    return loadError ? (
      <div className="boot">
        <div className="boot-card" role="alert">
          <h1>Can't reach the board server</h1>
          <p>{loadError}. Check that <code>npm run dev</code> is still running in the OpenBoard folder.</p>
          <button className="primary" onClick={reload}>Try again</button>
        </div>
      </div>
    ) : (
      <div className="boot" aria-busy="true" aria-label="Loading board">
        <div className="skeleton">
          {[180, 260, 140, 220, 300, 160, 240, 200].map((h, i) => <i key={i} style={{ height: h }} />)}
        </div>
      </div>
    );
  }

  // ---- page header content
  const sectionName =
    route.section === 'untagged' ? 'Untagged'
      : route.section === 'folders' && route.id ? folders[route.id]?.name
        : route.section === 'tags' && route.id ? tags[route.id]?.name
          : null;
  const crumbs =
    isUpload ? [{ label: 'Add images' }]
      : isLibrary ? [{ label: isLibrary === 'folders' ? 'Folders' : 'Tags' }]
        : route.id ? [{ label: route.section === 'folders' ? 'Folders' : 'Tags', onClick: () => open(route.section) }, { label: sectionName }]
          : [{ label: route.section === 'untagged' ? 'Untagged' : 'All images' }];
  const countLabel = isLibrary
    ? plural(Object.keys(isLibrary === 'folders' ? folders : tags).length, isLibrary === 'folders' ? 'folder' : 'tag')
    : isUpload ? null
      : visible.length === scoped.length ? plural(scoped.length, 'image') : `${visible.length} of ${plural(scoped.length, 'image')}`;
  const hasCanvas = canvasKeys.has(key);
  // Where new images go: the section you are on, or (on the Add images page) the one you came from.
  const pick = (t) => (t && t.id && ((t.section === 'folders' && folders[t.id]) || (t.section === 'tags' && tags[t.id])) ? { section: t.section, id: t.id } : null);
  const target = isUpload ? pick(uploadTarget) : pick(route);

  const pills = isImagePage ? [
    ...filters.folders.map((id) => ({ key: `f-${id}`, label: folders[id]?.name, icon: true, remove: () => setFilters((f) => ({ ...f, folders: f.folders.filter((x) => x !== id) })) })),
    ...filters.tags.map((id) => ({ key: `t-${id}`, label: tags[id]?.name, color: tags[id]?.color, remove: () => setFilters((f) => ({ ...f, tags: f.tags.filter((x) => x !== id) })) })),
    ...filters.types.map((t) => ({ key: `x-${t}`, label: t.toUpperCase(), remove: () => setFilters((f) => ({ ...f, types: f.types.filter((x) => x !== t) })) })),
    ...(filters.untagged ? [{ key: 'u', label: 'Untagged', remove: () => setFilters((f) => ({ ...f, untagged: false })) }] : []),
    ...(filters.hasSource ? [{ key: 's', label: 'Has source link', remove: () => setFilters((f) => ({ ...f, hasSource: false })) }] : []),
  ] : [];

  const mindScope =
    route.section === 'tags' && route.id ? { kind: 'tag', id: route.id }
      : route.section === 'folders' && route.id ? { kind: 'folder', id: route.id }
        : route.section === 'untagged' ? { kind: 'untagged' }
          : { kind: 'all' };
  const mindProps = {
    data,
    active: new Set([route.section === 'tags' && route.id ? route.id : route.section === 'untagged' ? UNTAGGED : '']),
    activeFolders: new Set(route.section === 'folders' && route.id ? [route.id] : []),
    onCreate: createTag,
    onCreateFolder: createFolder,
    onRename: renameTag,
    onRenameFolder: renameFolder,
    onReparent: reparentTag,
    onDropItems: dropOnTag,
    onDropFolder: dropOnFolder,
    onFilter: (id) => (id === UNTAGGED ? open('untagged') : id ? open('tags', id) : open('all')),
    onFilterFolder: (id) => open('folders', id),
    onOpen: (kind, id) => (kind === 'folder' ? open('folders', id, 'grid') : id === UNTAGGED ? open('untagged', null, 'grid') : open('tags', id, 'grid')),
  };

  return (
    <div className={cls('app', selectedItems.length > 0 && 'has-detail', navOpen && 'nav-open')} {...dropHandlers}>
      <div className="scrim" onClick={() => setNavOpen(false)} aria-hidden />
      <aside className="sidebar">
        <div className="brand" title={data.root}>
          <div className="brand-name">{data.name}</div>
          {/* The box is right-to-left so long paths trim from the left; the path itself stays left-to-right. */}
          <div className="brand-path"><bdi dir="ltr">{data.display}</bdi></div>
        </div>
        <div className="side-scroll">
          <TagTree
            tags={tags}
            counts={counts}
            total={items.length}
            untaggedCount={untaggedCount}
            activeKey={key}
            canvasKeys={canvasKeys}
            onNavigate={(target) => (target === 'upload' ? openUpload() : target === UNTAGGED ? open('untagged') : target ? open('tags', target) : open('all'))}
            onOpenLibrary={() => open('tags')}
            onCreate={createTag}
            onRename={renameTag}
            onRecolor={recolorTag}
            onReparent={reparentTag}
            onDelete={deleteTag}
            onDropItems={dropOnTag}
          >
            <FolderList
              folders={folders}
              counts={folderCounts}
              activeKey={key}
              canvasKeys={canvasKeys}
              onOpen={(id) => open('folders', id)}
              onOpenLibrary={() => open('folders')}
              onCreate={createFolder}
              onRename={renameFolder}
              onDelete={deleteFolder}
              onDropItems={dropOnFolder}
            />
          </TagTree>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button className="icon nav-toggle" onClick={() => setNavOpen(true)} aria-label="Show folders and tags">
              <SidebarSimple size={18} />
            </button>
            {!isUpload && (
              <label className="search">
                <MagnifyingGlass size={15} aria-hidden />
                <input
                  ref={searchRef}
                  type="search"
                  aria-label="Search"
                  placeholder={isLibrary ? `Search ${isLibrary}` : 'Search names, tags, folders, notes'}
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                />
                <kbd aria-hidden>/</kbd>
              </label>
            )}
          </div>

          <div className="topbar-right">
            {!isUpload && (
              <>
                <SortFilter
                  sort={isLibrary ? libSort : sort}
                  onSort={isLibrary ? setLibSort : setSort}
                  sorts={isLibrary ? LIBRARY_SORTS : undefined}
                  showFilter={isImagePage}
                  filters={filters}
                  onFilters={setFilters}
                  tags={tags}
                  folders={folders}
                  types={types}
                  counts={counts}
                  folderCounts={folderCounts}
                  visibleCount={visible.length}
                />
              </>
            )}
          </div>
          <input ref={fileInput} type="file" accept="image/*" multiple hidden onChange={(e) => { uploadFiles(e.target.files); e.target.value = ''; }} />
        </header>

        {pills.length > 0 && (
          <div className="filter-row" aria-label="Active filters">
            {pills.map((p) => (
              <button key={p.key} className="filter-pill" onClick={p.remove} aria-label={`Remove filter ${p.label}`}>
                {p.icon && <FolderSimple size={12} weight="fill" aria-hidden />}
                {p.color && <i className="dot static" style={{ '--c': p.color }} />}
                <span>{p.label}</span>
                <X size={11} weight="bold" aria-hidden />
              </button>
            ))}
            <button className="link" onClick={() => setFilters(EMPTY_FILTERS)}>Clear all</button>
          </div>
        )}

        <div className="stage" style={{ '--tile': `${tileSize}px` }}>
          <ViewDock
            title={
              <PageHeader
                crumbs={crumbs}
                count={countLabel}
                section={route.section}
                id={route.id}
                color={route.section === 'tags' && route.id ? tags[route.id]?.color : null}
                name={sectionName}
                onRename={(name) => (route.section === 'folders' ? renameFolder(route.id, name) : renameTag(route.id, name))}
                onDelete={() => (route.section === 'folders' ? deleteFolder(route.id) : deleteTag(route.id))}
              />
            }
            views={VIEWS.filter((v) => allowed.includes(v.id)).map((v) => ({ ...v, key: VIEWS.indexOf(v) + 1 }))}
            mode={mode}
            canvasAction={!isImagePage ? null : !hasCanvas ? 'make' : mode === 'canvas' ? 'reset' : null}
            onMode={(m) => (m === 'make' ? makeCanvas(key, route) : m === 'reset' ? resetCanvas(key) : setMode(m))}
          />
          {/* Floating pill, on every page: tile size (in grid views) and Add images. */}
          <div className="fab" role="toolbar" aria-label="Add and size">
            {mode === 'grid' && !isUpload && (
              <label className="fab-size" title="Tile size">
                <SquaresFour size={13} aria-hidden />
                <input type="range" aria-label="Tile size" min="140" max="440" step="1" value={tileSize} onChange={(e) => setTileSize(Number(e.target.value))} />
                <SquaresFour size={17} aria-hidden />
              </label>
            )}
            <button className={cls('primary', isUpload && 'is-current')} onClick={isUpload ? () => fileInput.current.click() : openUpload}>
              <UploadSimple size={16} weight="bold" aria-hidden /> <span>{isUpload ? 'Choose files' : 'Add images'}</span>
            </button>
          </div>
          {isUpload && (
            <UploadView
              recent={sortItems(items, 'newest').slice(0, 12)}
              selection={selection}
              onSelect={onSelect}
              onFiles={uploadFiles}
              onChoose={() => fileInput.current.click()}
              onPaste={pasteButton}
              target={target && {
                kind: target.section === 'folders' ? 'folder' : 'tag',
                name: (target.section === 'folders' ? folders : tags)[target.id]?.name,
                color: target.section === 'tags' ? tags[target.id]?.color : null,
              }}
              onClearTarget={() => setUploadTarget(null)}
            />
          )}
          {isLibrary && (
            <LibraryView
              kind={isLibrary}
              mode={mode}
              data={data}
              query={query}
              sort={libSort}
              counts={isLibrary === 'folders' ? folderCounts : counts}
              canvasKeys={canvasKeys}
              onOpen={(id, m) => open(isLibrary, id, m)}
              onMakeCanvas={(id) => makeCanvas(`${isLibrary === 'folders' ? 'folder' : 'tag'}:${id}`, { section: isLibrary, id })}
              onCreate={isLibrary === 'folders' ? createFolder : createTag}
              onRename={isLibrary === 'folders' ? renameFolder : renameTag}
              onDelete={isLibrary === 'folders' ? deleteFolder : deleteTag}
              onDropItems={isLibrary === 'folders' ? dropOnFolder : dropOnTag}
              mindProps={mindProps}
            />
          )}
          {isImagePage && mode === 'grid' && (
            <GridView
              items={visible}
              tags={tags}
              selection={selection}
              onSelect={onSelect}
              size={tileSize}
              empty={scoped.length === 0}
              filtering={filtering}
              onClearFilters={() => { setFilters(EMPTY_FILTERS); setQuery(''); }}
              folder={data.display}
              sectionName={sectionName}
              onAdd={openUpload}
            />
          )}
          {isImagePage && mode === 'canvas' && (
            <CanvasView
              key={key}
              canvasKey={key}
              sectionName={sectionName || 'All images'}
              items={items}
              shown={visible}
              filterActive={filtering}
              canvas={canvases[key]}
              tags={tags}
              folders={folders}
              selection={selection}
              onSelect={onSelect}
              onChange={(c) => saveCanvas(key, c)}
              onMake={() => makeCanvas(key, route)}
              onAssign={assign}
              onUnassign={unassign}
              onCreateTag={createTag}
              onFolder={setFolder}
              onCreateFolder={createFolder}
              onTrash={trash}
              onCopy={copySelected}
            />
          )}
          {isImagePage && mode === 'mind' && (
            <MindMapView
              key={key}
              {...mindProps}
              visible={visible}
              scope={mindScope}
              rootLabel={sectionName || data.name}
            />
          )}
        </div>
      </main>

      {selectedItems.length > 0 && (
        <DetailPanel
          items={selectedItems}
          tags={tags}
          folders={folders}
          onAssign={assign}
          onUnassign={unassign}
          onCreateTag={createTag}
          onFolder={setFolder}
          onCreateFolder={createFolder}
          onSource={setSource}
          onNote={(ids, note) => run(api.organize(ids, { note }))}
          onCopy={() => copySelected(selectedItems)}
          onTrash={trash}
          onClose={() => setSelection(new Set())}
        />
      )}

      {batch && (
        <UploadCard
          batch={batch}
          tags={tags}
          folders={folders}
          items={items}
          defaults={{
            tagIds: [...filters.tags, ...(target?.section === 'tags' ? [target.id] : [])],
            folderIds: [...filters.folders, ...(target?.section === 'folders' ? [target.id] : [])],
          }}
          onCreateTag={createTag}
          onCreateFolder={createFolder}
          onSave={saveBatch}
          onClose={closeBatch}
        />
      )}

      {fileDrag && (
        <div className="drop-overlay">
          <div>Drop images to add them{route.id && sectionName ? ` to “${sectionName}”` : ''}</div>
        </div>
      )}
      <div className="toast-region" aria-live="polite">
        {toast && (
          <div className={cls('toast', toast.kind)} role={toast.kind === 'error' ? 'alert' : 'status'}>
            <span>{toast.text}</span>
            {toast.action && (
              <button className="toast-action" onClick={() => { toast.action.run(); setToast(null); }}>{toast.action.label}</button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
