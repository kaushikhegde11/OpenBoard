import { useCallback, useMemo, useRef, useState } from 'react';
import { DotsThree, FolderSimple, ImageSquare, PencilSimple, Plus, Selection, Trash } from '@phosphor-icons/react';
import { isItemDrag, readDraggedItems, thumbUrl } from '../api.js';
import { fuzzyScore } from '../fuzzy.js';
import { childMap, descendants, tagPath } from '../tags.js';
import { cls, moveFocus, useDismiss } from '../hooks.js';
import InlineEdit from '../components/InlineEdit.jsx';
import MindMapView from './MindMapLazy.jsx';

export const LIBRARY_SORTS = [
  { id: 'name', label: 'Name, A to Z' },
  { id: 'count', label: 'Most images' },
  { id: 'recent', label: 'Recently added to' },
];

function CardMenu({ hasCanvas, onCanvas, onRename, onDelete }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef();
  const btn = useRef();
  const panel = useRef();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrap, open, close, btn);
  const act = (fn) => (e) => { e.stopPropagation(); close(); fn(); };
  return (
    <div className="menu-wrap card-menu" ref={wrap} onClick={(e) => e.stopPropagation()}>
      <button ref={btn} className="icon" aria-label="More actions" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen((o) => !o)}>
        <DotsThree size={18} weight="bold" />
      </button>
      {open && (
        <div ref={panel} className="popover align-right" role="menu" onKeyDown={(e) => moveFocus(e, panel.current)}>
          <button type="button" data-opt role="menuitem" className="fp-row" onClick={act(onCanvas)}><Selection size={15} aria-hidden /> <span className="fp-name">{hasCanvas ? 'Open canvas' : 'Make canvas'}</span></button>
          <button type="button" data-opt role="menuitem" className="fp-row" onClick={act(onRename)}><PencilSimple size={15} aria-hidden /> <span className="fp-name">Rename</span></button>
          <button type="button" data-opt role="menuitem" className="fp-row danger" onClick={act(onDelete)}><Trash size={15} aria-hidden /> <span className="fp-name">Delete</span></button>
        </div>
      )}
    </div>
  );
}

function Card({ id, name, subtitle, color, count, cover, hasCanvas, onOpen, onCanvas, onRename, onDelete, onDropItems, isFolder }) {
  const [editing, setEditing] = useState(false);
  const [over, setOver] = useState(false);
  return (
    <article
      className={cls('lib-card', over && 'drop')}
      tabIndex={0}
      aria-label={`${name}, ${count} images`}
      onClick={() => !editing && onOpen()}
      onKeyDown={(e) => { if (e.target === e.currentTarget && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); onOpen(); } }}
      onDragOver={(e) => { if (isItemDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; setOver(true); } }}
      onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
      onDrop={(e) => { e.preventDefault(); setOver(false); onDropItems(id, readDraggedItems(e)); }}
    >
      <div className={cls('lib-cover', `n${Math.min(cover.length, 4)}`)}>
        {cover.length ? cover.map((it) => <img key={it.id} src={thumbUrl(it)} alt="" loading="lazy" />) : <ImageSquare size={28} weight="thin" aria-hidden />}
        {hasCanvas && <span className="lib-badge" title="Has a canvas"><Selection size={11} weight="bold" aria-hidden /> Canvas</span>}
      </div>
      <div className="lib-meta">
        <div className="lib-title">
          {isFolder ? <FolderSimple size={14} aria-hidden /> : <i className="dot static" style={{ '--c': color }} />}
          {editing ? (
            <InlineEdit value={name} onDone={(v) => { setEditing(false); if (v && v !== name) onRename(id, v); }} />
          ) : (
            <span className="lib-name">{name}</span>
          )}
          <CardMenu hasCanvas={hasCanvas} onCanvas={onCanvas} onRename={() => setEditing(true)} onDelete={() => onDelete(id)} />
        </div>
        <div className="lib-sub">
          <span>{count} {count === 1 ? 'image' : 'images'}</span>
          {subtitle && <span className="lib-path">{subtitle}</span>}
        </div>
      </div>
    </article>
  );
}

function NewCard({ label, onCreate }) {
  const [editing, setEditing] = useState(false);
  return (
    <div className="lib-card lib-new" onClick={() => setEditing(true)}>
      {editing ? (
        <InlineEdit value="" placeholder={`${label} name`} onDone={(v) => { setEditing(false); if (v) onCreate(v); }} />
      ) : (
        <button className="link"><Plus size={16} weight="bold" aria-hidden /> New {label.toLowerCase()}</button>
      )}
    </div>
  );
}

// All folders or all tags at once, as cover cards (Grid) or as a tree (Mind map).
export default function LibraryView({
  kind, mode, data, query, sort, counts, canvasKeys, onOpen, onMakeCanvas, onCreate, onRename, onDelete, onDropItems, mindProps,
}) {
  const isFolders = kind === 'folders';
  const { items, tags, folders } = data;

  // Members per section, newest first, computed once per data change.
  const members = useMemo(() => {
    const byNewest = [...items].sort((a, b) => b.addedAt - a.addedAt);
    const map = new Map();
    if (isFolders) {
      for (const id of Object.keys(folders)) map.set(id, []);
      for (const it of byNewest) for (const f of it.folders || []) map.get(f)?.push(it);
    } else {
      for (const id of Object.keys(tags)) {
        const set = descendants(tags, id);
        map.set(id, byNewest.filter((it) => it.tags.some((t) => set.has(t))));
      }
    }
    return map;
  }, [items, tags, folders, isFolders]);

  const rank = useCallback((list) => {
    const q = query.trim();
    const source = isFolders ? folders : tags;
    const newest = (id) => members.get(id)?.[0]?.addedAt || 0;
    if (q) {
      // Fuzzy: best name matches first.
      return list
        .map((id) => ({ id, score: fuzzyScore(q, [{ text: source[id].name }]) }))
        .filter((x) => x.score > 0)
        .sort((a, b) => b.score - a.score || source[a.id].name.localeCompare(source[b.id].name))
        .map((x) => x.id);
    }
    const out = [...list];
    if (sort === 'count') return out.sort((a, b) => (members.get(b)?.length || 0) - (members.get(a)?.length || 0));
    if (sort === 'recent') return out.sort((a, b) => newest(b) - newest(a));
    return out.sort((a, b) => source[a].name.localeCompare(source[b].name));
  }, [query, sort, isFolders, folders, tags, members]);

  if (mode === 'mind') {
    return <MindMapView {...mindProps} visible={items} scope={{ kind: 'all' }} fixedMode={isFolders ? 'folders' : 'tags'} rootLabel={isFolders ? 'Folders' : 'Tags'} />;
  }

  const card = (id) => {
    const section = isFolders ? folders[id] : tags[id];
    const canvasKey = `${isFolders ? 'folder' : 'tag'}:${id}`;
    const hasCanvas = canvasKeys.has(canvasKey);
    const parent = !isFolders && section.parentId ? tagPath(tags, section.parentId) : null;
    return (
      <Card
        key={id}
        id={id}
        name={section.name}
        subtitle={parent && `in ${parent}`}
        color={section.color}
        isFolder={isFolders}
        count={members.get(id)?.length || 0}
        cover={(members.get(id) || []).slice(0, 4)}
        hasCanvas={hasCanvas}
        onOpen={() => onOpen(id)}
        onCanvas={() => (hasCanvas ? onOpen(id, 'canvas') : onMakeCanvas(id))}
        onRename={onRename}
        onDelete={onDelete}
        onDropItems={onDropItems}
      />
    );
  };

  if (isFolders) {
    const list = rank(Object.keys(folders));
    return (
      <div className="library">
        {!Object.keys(folders).length && <p className="lib-empty">No folders yet. Folders group images without copying them, and one image can sit in several.</p>}
        <div className="lib-grid">
          {list.map(card)}
          {!query.trim() && <NewCard label="Folder" onCreate={onCreate} />}
        </div>
      </div>
    );
  }

  // Tags: one group per top-level tag, holding the tag and everything nested under it.
  const children = childMap(tags);
  const roots = rank(children.get('') || []);
  const loose = roots.filter((r) => !children.get(r)?.length);
  const nested = roots.filter((r) => children.get(r)?.length).map((root) => [root, [root, ...rank([...descendants(tags, root)].filter((t) => t !== root))]]);
  const flat = query.trim() ? rank(Object.keys(tags)) : null;
  return (
    <div className="library">
      {!Object.keys(tags).length && <p className="lib-empty">No tags yet. Create one here or from the sidebar, then drop images on it.</p>}
      {flat ? (
        <div className="lib-grid">{flat.map(card)}</div>
      ) : (
        <>
          <div className="lib-grid">
            {loose.map(card)}
            <NewCard label="Tag" onCreate={(name) => onCreate(name, null)} />
          </div>
          {nested.map(([root, ids]) => (
            <section key={root} className="lib-group" aria-label={tags[root].name}>
              <h2 className="lib-group-title">{tags[root].name}</h2>
              <div className="lib-grid">{ids.map(card)}</div>
            </section>
          ))}
        </>
      )}
    </div>
  );
}
