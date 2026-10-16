import { useMemo } from 'react';
import { X } from '@phosphor-icons/react';
import { tagPath } from '../tags.js';
import { cls } from '../hooks.js';

// Tag usage across a set of images. Dashed chip = only some images have it; click adds it to all.
export function useTagUsage(items, tags) {
  return useMemo(() => {
    const m = new Map();
    for (const it of items) for (const t of it.tags) if (tags[t]) m.set(t, (m.get(t) || 0) + 1);
    const usage = [...m.entries()].sort((a, b) => tagPath(tags, a[0]).localeCompare(tagPath(tags, b[0])));
    const onAll = new Set(usage.filter(([, n]) => n === items.length).map(([t]) => t));
    return { usage, onAll };
  }, [items, tags]);
}

export default function TagChips({ items, tags, usage, onAssign, onUnassign, empty = 'No tags yet', short }) {
  const ids = items.map((i) => i.id);
  return (
    <div className="chips">
      {usage.length === 0 && empty && <span className="hint">{empty}</span>}
      {usage.map(([t, n]) => {
        const partial = n < items.length;
        const label = short ? tags[t].name : tagPath(tags, t);
        return (
          <span
            key={t}
            className={cls('chip', partial && 'partial')}
            style={{ '--c': tags[t].color }}
            title={partial ? `On ${n} of ${items.length}. Click to add to all.` : tagPath(tags, t)}
            onClick={() => partial && onAssign(ids, t)}
          >
            <i className="dot static" />
            {label}
            {partial && <span className="chip-count">{n}/{items.length}</span>}
            <button type="button" aria-label={`Remove tag ${tags[t].name}`} onClick={(e) => { e.stopPropagation(); onUnassign(ids, t); }}>
              <X size={11} weight="bold" />
            </button>
          </span>
        );
      })}
    </div>
  );
}
