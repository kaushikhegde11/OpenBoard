import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ArrowsInSimple, CaretDown, CaretUp, Copy, FolderSimple, Minus, Plus, Selection, SelectionSlash, SquaresFour, Tag, Trash } from '@phosphor-icons/react';
import CanvasBar from '../components/CanvasBar.jsx';
import { ITEM_MIME, fileUrl, isItemDrag, readDraggedItems, thumbUrl } from '../api.js';
import { cls, isTyping, moveFocus, useDismiss, useStored } from '../hooks.js';
import { DEFAULT_W, autoLayout } from '../layout.js';

const MIN_W = 40;
const HI_RES_PX = 520; // swap in the full file once an item is drawn wider than this
const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
const NO_DOTS = [];
const EMPTY = {};

const CanvasItem = memo(function CanvasItem({ item, p, selected, hiRes, dots }) {
  const [ready, setReady] = useState(false);
  return (
    <div
      data-item={item.id}
      className={cls('cv-item', selected && 'selected')}
      style={{ left: p.x, top: p.y, width: p.w, height: (p.w * item.h) / item.w, zIndex: p.z }}
    >
      <img src={thumbUrl(item)} alt="" draggable={false} />
      {hiRes && <img className={cls('hi', ready && 'ready')} src={fileUrl(item)} alt="" draggable={false} onLoad={() => setReady(true)} />}
      {dots.length > 0 && (
        <div className="tile-dots">{dots.map((c, i) => <i key={i} className="dot static" style={{ '--c': c }} />)}</div>
      )}
      {selected && <div data-handle className="cv-handle" />}
    </div>
  );
});

function ContextMenu({ at, count, onAction, onClose }) {
  const ref = useRef();
  useDismiss(ref, true, onClose);
  useEffect(() => { ref.current?.querySelector('[data-opt]')?.focus(); }, []);
  const item = (what, Icon, label, danger) => (
    <button type="button" data-opt role="menuitem" className={cls('fp-row', danger && 'danger')} onClick={() => { onAction(what); onClose(); }}>
      <Icon size={15} aria-hidden /> <span className="fp-name">{label}</span>
    </button>
  );
  return (
    <div ref={ref} className="popover cv-menu" role="menu" style={{ left: at.x, top: at.y }} onKeyDown={(e) => moveFocus(e, ref.current)}>
      {item('tags', Tag, 'Edit tags')}
      {item('folders', FolderSimple, 'Add to folder')}
      {item('copy', Copy, 'Copy image')}
      {item('remove', SelectionSlash, 'Remove from canvas')}
      {item('trash', Trash, count > 1 ? `Move ${count} to trash` : 'Move to trash', true)}
    </div>
  );
}

// One canvas per section. `shown` is the section's images after filters; only those render.
export default function CanvasView({
  canvasKey, sectionName, items, shown, filterActive, canvas, tags, folders, selection, onSelect, onChange, onMake,
  onAssign, onUnassign, onCreateTag, onFolder, onCreateFolder, onTrash, onCopy,
}) {
  const exists = !!canvas;
  const byId = useMemo(() => new Map(items.map((i) => [i.id, i])), [items]);
  const [pos, setPos] = useState(canvas || EMPTY);
  // null view means "not framed yet": the canvas fits itself once on first show.
  const [storedView, setView] = useStored(`mb.canvas.view.${canvasKey}`, null);
  const view = storedView || { x: 80, y: 80, k: 1 };
  const [trayOpen, setTrayOpen] = useStored('mb.canvas.tray', true);
  const [panning, setPanning] = useState(false);
  const [moving, setMoving] = useState(false);
  const [menu, setMenu] = useState(null);
  const [request, setRequest] = useState(null);
  const [size, setSize] = useState({ width: 0, height: 0 });
  const wrap = useRef();
  const drag = useRef(null);
  const space = useRef(false);
  const posRef = useRef(pos);
  const viewRef = useRef(view);
  posRef.current = pos;
  viewRef.current = view;

  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ width: e.contentRect.width, height: e.contentRect.height }));
    ro.observe(wrap.current);
    return () => ro.disconnect();
  }, []);

  // Take server/parent updates unless the user is mid-gesture.
  useEffect(() => { if (!drag.current) setPos(canvas || EMPTY); }, [canvas]);

  const commit = (next) => { setPos(next); onChange(next); };
  const maxZ = () => Math.max(0, ...Object.values(posRef.current).map((p) => p.z));

  const toWorld = (cx, cy) => {
    const r = wrap.current.getBoundingClientRect();
    const v = viewRef.current;
    return { x: (cx - r.left - v.x) / v.k, y: (cy - r.top - v.y) / v.k };
  };

  const zoomAt = (px, py, factor) => {
    const v = viewRef.current;
    const k = clamp(v.k * factor, 0.05, 8);
    setView({ k, x: px - ((px - v.x) * k) / v.k, y: py - ((py - v.y) * k) / v.k });
  };

  // Trackpad scroll pans; pinch or ⌘/ctrl + wheel zooms at the cursor.
  useEffect(() => {
    const el = wrap.current;
    const onWheel = (e) => {
      e.preventDefault();
      if (e.ctrlKey || e.metaKey) {
        const r = el.getBoundingClientRect();
        zoomAt(e.clientX - r.left, e.clientY - r.top, Math.exp(-clamp(e.deltaY, -50, 50) * 0.01));
      } else {
        const v = viewRef.current;
        setView({ ...v, x: v.x - e.deltaX, y: v.y - e.deltaY });
      }
    };
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  }, []);

  const fit = () => {
    const ps = Object.entries(posRef.current).filter(([id]) => byId.has(id) && shownIds.has(id));
    if (!ps.length) return setView({ x: 80, y: 80, k: 1 });
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const [id, p] of ps) {
      const it = byId.get(id);
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + (p.w * it.h) / it.w);
    }
    const r = wrap.current.getBoundingClientRect();
    const k = clamp(Math.min((r.width - 120) / (x1 - x0), (r.height - 120) / (y1 - y0)), 0.05, 2);
    setView({ k, x: (r.width - (x1 - x0) * k) / 2 - x0 * k, y: (r.height - (y1 - y0) * k) / 2 - y0 * k });
  };

  const onPointerDown = (e) => {
    if (e.button !== 0 && e.button !== 1) return;
    // Controls drawn over the canvas handle their own clicks; capturing the pointer here would swallow them.
    if (e.target.closest('.cv-toolbar, .cv-tray, .cv-bar, .cv-menu, .cv-empty, button, input, a')) return;
    wrap.current.focus({ preventScroll: true });
    const itemEl = e.target.closest('[data-item]');
    const start = { cx: e.clientX, cy: e.clientY, moved: false };
    try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* pointer already released */ }

    if (!itemEl || e.button === 1 || space.current) {
      if (!itemEl && e.button === 0 && !space.current) onSelect(null);
      drag.current = { mode: 'pan', start, view: viewRef.current };
      setPanning(true);
      return;
    }

    const id = itemEl.dataset.item;
    let sel = selection;
    if (e.shiftKey || e.metaKey || e.ctrlKey) {
      onSelect(id, { metaKey: true });
      sel = new Set(selection);
      sel.has(id) ? sel.delete(id) : sel.add(id);
      if (!sel.has(id)) return;
    } else if (!selection.has(id)) {
      onSelect(id);
      sel = new Set([id]);
    }

    setMoving(true);
    const z = maxZ() + 1;
    setPos((p) => ({ ...p, [id]: { ...p[id], z } }));
    if (e.target.closest('[data-handle]')) {
      drag.current = { mode: 'resize', id, start, orig: posRef.current[id] };
    } else {
      const ids = [...sel].filter((i) => posRef.current[i]);
      drag.current = { mode: 'move', id, start, orig: Object.fromEntries(ids.map((i) => [i, posRef.current[i]])) };
    }
  };

  const onPointerMove = (e) => {
    const d = drag.current;
    if (!d) return;
    const dxs = e.clientX - d.start.cx;
    const dys = e.clientY - d.start.cy;
    if (Math.abs(dxs) + Math.abs(dys) > 2) d.start.moved = true;
    if (d.mode === 'pan') return setView({ ...d.view, x: d.view.x + dxs, y: d.view.y + dys });
    const k = viewRef.current.k;
    const dx = dxs / k;
    const dy = dys / k;
    if (d.mode === 'move') {
      setPos((p) => {
        const n = { ...p };
        for (const [i, o] of Object.entries(d.orig)) n[i] = { ...p[i], x: o.x + dx, y: o.y + dy };
        return n;
      });
    } else {
      const it = byId.get(d.id);
      const w = Math.max(MIN_W, d.orig.w + (dx + (dy * it.w) / it.h) / 2);
      setPos((p) => ({ ...p, [d.id]: { ...p[d.id], w } }));
    }
  };

  const onPointerUp = () => {
    const d = drag.current;
    drag.current = null;
    setPanning(false);
    setMoving(false);
    if (!d || d.mode === 'pan') return;
    if (d.start.moved) onChange(posRef.current);
    else {
      onChange(posRef.current); // z-order changed
      if (selection.size > 1 && d.mode === 'move') onSelect(d.id);
    }
  };

  const onKeyDown = (e) => {
    if (isTyping(e)) return;
    if (e.code === 'Space') { space.current = true; e.preventDefault(); }
    if ((e.key === 'Delete' || e.key === 'Backspace') && selection.size) {
      e.preventDefault();
      removeSelected();
    }
    if ((e.key === 'ContextMenu' || (e.shiftKey && e.key === 'F10')) && selRect) {
      e.preventDefault();
      setMenu({ x: selRect.left, y: selRect.bottom + 8 });
    }
    if (e.key === '0' && (e.metaKey || e.ctrlKey)) { e.preventDefault(); fit(); }
  };
  const onKeyUp = (e) => { if (e.code === 'Space') space.current = false; };

  const removeSelected = () => {
    const next = { ...posRef.current };
    for (const id of selection) delete next[id];
    commit(next);
    onSelect(null);
  };

  const onMenuAction = useCallback((what) => {
    if (what === 'tags' || what === 'folders') setRequest({ what, n: Date.now() });
    if (what === 'remove') removeSelected();
    if (what === 'trash') onTrash([...selection]);
    if (what === 'copy') onCopy(items.filter((i) => selection.has(i.id)));
  }, [selection, onTrash, onCopy, items]); // eslint-disable-line react-hooks/exhaustive-deps

  const onContextMenu = (e) => {
    const itemEl = e.target.closest('[data-item]');
    if (!itemEl) { setMenu(null); return; }
    e.preventDefault();
    const id = itemEl.dataset.item;
    if (!selection.has(id)) onSelect(id);
    const r = wrap.current.getBoundingClientRect();
    setMenu({ x: Math.min(e.clientX - r.left, r.width - 200), y: Math.min(e.clientY - r.top, r.height - 170) });
  };

  const place = (ids, at) => {
    const next = { ...posRef.current };
    let z = maxZ();
    ids.forEach((id, i) => {
      if (!byId.has(id)) return;
      next[id] = { x: at.x + i * 28, y: at.y + i * 28, w: DEFAULT_W, z: ++z };
    });
    commit(next);
  };

  const placeAll = () => {
    const ids = tray.map((i) => i.id);
    if (!ids.length) return;
    const r = wrap.current.getBoundingClientRect();
    const c = toWorld(r.left + r.width / 2, r.top + r.height / 2);
    commit({ ...posRef.current, ...autoLayout(tray, { cx: c.x, cy: c.y, zBase: maxZ() }) });
  };

  // Filtered-out images are hidden entirely; their positions are kept for when the filter clears.
  const shownIds = useMemo(() => new Set(shown.map((i) => i.id)), [shown]);
  const placed = useMemo(() => Object.entries(pos).filter(([id]) => byId.has(id) && shownIds.has(id)), [pos, byId, shownIds]);
  const tray = useMemo(() => shown.filter((i) => !pos[i.id]), [shown, pos]);
  const dpr = window.devicePixelRatio || 1;

  // Frame the section the first time its canvas is shown.
  useEffect(() => {
    if (!storedView && exists && size.width && placed.length) fit();
  }, [storedView, exists, size.width, placed.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Screen-space box around the selected images, for the floating bar and keyboard menu.
  const selItems = items.filter((i) => selection.has(i.id) && pos[i.id] && shownIds.has(i.id));
  let selRect = null;
  if (selItems.length) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const it of selItems) {
      const p = pos[it.id];
      x0 = Math.min(x0, p.x); y0 = Math.min(y0, p.y);
      x1 = Math.max(x1, p.x + p.w); y1 = Math.max(y1, p.y + (p.w * it.h) / it.w);
    }
    selRect = { left: x0 * view.k + view.x, top: y0 * view.k + view.y, right: x1 * view.k + view.x, bottom: y1 * view.k + view.y };
  }
  const gridSize = 24 * view.k;

  return (
    <div className="canvas-view">
      <div
        ref={wrap}
        className={cls('cv-wrap', panning && 'panning')}
        tabIndex={0}
        style={{ backgroundSize: `${gridSize}px ${gridSize}px`, backgroundPosition: `${view.x}px ${view.y}px` }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        onContextMenu={onContextMenu}
        onDragOver={(e) => { if (isItemDrag(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
        onDrop={(e) => {
          if (!isItemDrag(e)) return;
          e.preventDefault();
          const at = toWorld(e.clientX, e.clientY);
          place(readDraggedItems(e), { x: at.x - DEFAULT_W / 2, y: at.y - DEFAULT_W / 3 });
        }}
      >
        <div className="cv-world" style={{ transform: `translate(${view.x}px, ${view.y}px) scale(${view.k})` }}>
          {placed.map(([id, p]) => (
            <CanvasItem
              key={id}
              item={byId.get(id)}
              p={p}
              selected={selection.has(id)}
              hiRes={p.w * view.k * dpr > HI_RES_PX}
              dots={p.w * view.k >= 60 ? byId.get(id).tags.filter((t) => tags[t]).slice(0, 6).map((t) => tags[t].color) : NO_DOTS}
            />
          ))}
        </div>

        {!exists && (
          <div className="cv-empty">
            <Selection size={36} weight="thin" aria-hidden />
            <h2>{sectionName} has no canvas yet</h2>
            <p>Each folder, tag and Untagged can have its own canvas. Making one lays out {shown.length ? `its ${shown.length} ${shown.length === 1 ? 'image' : 'images'}` : 'its images'} so you can arrange them freely.</p>
            <button className="primary" onClick={onMake}><Selection size={16} weight="bold" aria-hidden /> Make canvas</button>
          </div>
        )}
        {exists && placed.length === 0 && (
          <div className="cv-empty">
            <p>{filterActive ? 'No images on this canvas match the filters.' : 'This canvas is empty. Drag images up from the tray, or lay them all out at once.'}</p>
            {tray.length > 0 && <button className="primary" onClick={placeAll}><SquaresFour size={16} weight="bold" aria-hidden /> Place all {tray.length}</button>}
          </div>
        )}

        {selRect && !moving && !panning && (
          <CanvasBar
            items={selItems}
            rect={selRect}
            bounds={size}
            tags={tags}
            folders={folders}
            request={request}
            onAssign={onAssign}
            onUnassign={onUnassign}
            onCreateTag={onCreateTag}
            onFolder={onFolder}
            onCreateFolder={onCreateFolder}
            onRemove={removeSelected}
            onTrash={onTrash}
          />
        )}
        {menu && selItems.length > 0 && <ContextMenu at={menu} count={selItems.length} onAction={onMenuAction} onClose={() => setMenu(null)} />}

        <div className="cv-toolbar" hidden={!exists}>
          <button className="icon" onClick={() => { const r = wrap.current.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1 / 1.25); }} aria-label="Zoom out"><Minus size={14} /></button>
          <span className="zoom" aria-live="polite">{Math.round(view.k * 100)}%</span>
          <button className="icon" onClick={() => { const r = wrap.current.getBoundingClientRect(); zoomAt(r.width / 2, r.height / 2, 1.25); }} aria-label="Zoom in"><Plus size={14} /></button>
          <button className="icon" onClick={fit} title="Fit everything (⌘0)" aria-label="Fit everything"><ArrowsInSimple size={14} /></button>
        </div>
      </div>

      <div className={cls('cv-tray', !trayOpen && 'closed')} hidden={!exists}>
        <div className="cv-tray-head">
          <button className="link" onClick={() => setTrayOpen(!trayOpen)} aria-expanded={trayOpen}>
            {trayOpen ? <CaretDown size={12} weight="bold" /> : <CaretUp size={12} weight="bold" />}
            Tray <span className="tag-count">{tray.length}</span>
            {filterActive && <span className="hint small">filtered</span>}
          </button>
          <button onClick={placeAll} disabled={!tray.length}><SquaresFour size={14} aria-hidden /> Place all</button>
          <span className="hint small cv-keys">Scroll to pan, pinch or ⌘-scroll to zoom, Delete removes from canvas</span>
        </div>
        {trayOpen && tray.length > 0 && (
          <div className="cv-tray-list">
            {tray.map((it) => (
              <img
                key={it.id}
                src={thumbUrl(it)}
                alt={it.id}
                loading="lazy"
                draggable
                title={it.id}
                onDoubleClick={() => { const r = wrap.current.getBoundingClientRect(); const c = toWorld(r.left + r.width / 2, r.top + r.height / 2); place([it.id], { x: c.x - DEFAULT_W / 2, y: c.y - DEFAULT_W / 3 }); }}
                onDragStart={(e) => { e.dataTransfer.setData(ITEM_MIME, JSON.stringify([it.id])); e.dataTransfer.effectAllowed = 'copy'; }}
              />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
