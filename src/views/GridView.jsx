import { memo, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { motion, MotionConfig } from 'motion/react';
import { Check, ImagesSquare, UploadSimple } from '@phosphor-icons/react';
import { ITEM_MIME, fileName, thumbUrl } from '../api.js';
import { cls } from '../hooks.js';

const PAD = 16;
const OVERSCAN = 900; // px rendered above and below the viewport
// The gap grows with the tiles, so the whole grid scales as one piece.
const gapFor = (size) => Math.min(22, Math.max(8, size * 0.055));
// Stiff, well-damped spring: tracks the slider almost instantly, but reflows glide instead of jumping,
// and it retargets mid-flight when the slider keeps moving.
const SPRING = { type: 'spring', stiffness: 620, damping: 50, mass: 0.55 };

const Tile = memo(function Tile({ item, box, selected, tags, onSelect, order, selection }) {
  const dots = item.tags.filter((t) => tags[t]).slice(0, 6);
  return (
    // Motion animates the slot; the figure inside keeps native HTML drag-and-drop, which Motion would intercept.
    <motion.div
      className="tile-slot"
      initial={false}
      animate={{ x: box.x, y: box.y, width: box.w, height: box.h }}
      transition={SPRING}
    >
    <figure
      className={cls('tile', selected && 'selected')}
      draggable
      tabIndex={0}
      role="option"
      aria-selected={selected}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); e.stopPropagation(); onSelect(item.id, e, order); }
      }}
      onDragStart={(e) => {
        const ids = selection.has(item.id) ? [...selection] : [item.id];
        e.dataTransfer.setData(ITEM_MIME, JSON.stringify(ids));
        e.dataTransfer.effectAllowed = 'copy';
      }}
      onClick={(e) => { e.stopPropagation(); onSelect(item.id, e, order); }}
    >
      <img src={thumbUrl(item)} alt={fileName(item.id)} loading="lazy" decoding="async" draggable={false} />
      {selected && <span className="tile-check" aria-hidden><Check size={12} weight="bold" /></span>}
      {dots.length > 0 && (
        <div className="tile-dots">
          {dots.map((t) => <i key={t} className="dot static" style={{ '--c': tags[t].color }} title={tags[t].name} />)}
        </div>
      )}
      <figcaption>{fileName(item.id)}</figcaption>
    </figure>
    </motion.div>
  );
});

export default function GridView({ items, tags, selection, onSelect, size, empty, filtering, onClearFilters, folder, sectionName, onAdd }) {
  const ref = useRef();
  const raf = useRef(0);
  const [width, setWidth] = useState(0);
  const [viewport, setViewport] = useState({ top: 0, height: 800 });

  useLayoutEffect(() => {
    const el = ref.current;
    const measure = () => {
      setWidth(el.clientWidth);
      setViewport({ top: el.scrollTop, height: el.clientHeight });
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => { ro.disconnect(); cancelAnimationFrame(raf.current); };
  }, []);

  const onScroll = () => {
    if (raf.current) return;
    raf.current = requestAnimationFrame(() => {
      raf.current = 0;
      const el = ref.current;
      if (el) setViewport({ top: el.scrollTop, height: el.clientHeight });
    });
  };

  // Shortest-column masonry; aspect ratios come from the server so nothing jumps while loading.
  // Tiles are exactly the slider's width and the gap scales with them, so sizing is continuous.
  // The column block stays centred; when one more or one fewer column fits, tiles spring to their new spots.
  const layout = useMemo(() => {
    const inner = Math.max(0, width - PAD * 2);
    const colW = Math.min(size, inner);
    const gap = gapFor(colW);
    const cols = Math.max(1, Math.floor((inner + gap) / (colW + gap)));
    const left = PAD + Math.max(0, (inner - (cols * colW + gap * (cols - 1))) / 2);
    const heights = new Array(cols).fill(0);
    const boxes = items.map((it) => {
      let c = 0;
      for (let i = 1; i < cols; i++) if (heights[i] < heights[c]) c = i;
      const h = Math.min(colW * 3, Math.max(colW * 0.25, (colW * it.h) / it.w));
      const box = { x: left + c * (colW + gap), y: PAD + heights[c], w: colW, h };
      heights[c] += h + gap;
      return box;
    });
    return { boxes, height: Math.max(0, ...heights) + PAD * 2 };
  }, [items, width, size]);

  const order = useMemo(() => items.map((i) => i.id), [items]);
  const lo = viewport.top - OVERSCAN;
  const hi = viewport.top + viewport.height + OVERSCAN;

  return (
    <div className="grid-scroll" ref={ref} onScroll={onScroll} onClick={() => onSelect(null)}>
      <div className="grid-inner" role="listbox" aria-label="Images" aria-multiselectable="true" style={{ height: layout.height }}>
        <MotionConfig reducedMotion="user">
          {width > 0 &&
            items.map((it, i) => {
              const box = layout.boxes[i];
              if (box.y + box.h < lo || box.y > hi) return null;
              return (
                <Tile key={it.id} item={it} box={box} tags={tags} selected={selection.has(it.id)} selection={selection} onSelect={onSelect} order={order} />
              );
            })}
        </MotionConfig>
      </div>
      {items.length === 0 && (
        <div className="empty">
          <ImagesSquare size={36} weight="thin" aria-hidden />
          {empty ? (
            <>
              <h2>{sectionName ? `${sectionName} is empty` : 'Start your board'}</h2>
              <p>
                {sectionName
                  ? 'Drop or paste images here to add them to this section, or drag images onto it from the sidebar.'
                  : <>Drop images anywhere, paste with ⌘V, or copy files into <code>{folder}</code>.</>}
              </p>
              <button className="primary" onClick={(e) => { e.stopPropagation(); onAdd(); }}>
                <UploadSimple size={16} weight="bold" aria-hidden /> Add images
              </button>
            </>
          ) : (
            <>
              <h2>No images match</h2>
              <p>Nothing fits these filters yet. Drag images onto a tag or folder in the sidebar to add them.</p>
              {filtering && <button onClick={(e) => { e.stopPropagation(); onClearFilters(); }}>Clear filters</button>}
            </>
          )}
        </div>
      )}
    </div>
  );
}
