import { useId, useMemo, useState } from 'react';
import { Plus } from '@phosphor-icons/react';
import { tagPath } from '../tags.js';
import { cls } from '../hooks.js';

// Type to find a tag or create a new one. Used by the detail panel, upload card and canvas bar.
export default function TagPicker({ tags, exclude = new Set(), onPick, onCreate, id, autoFocus, placeholder = 'Type to find or create' }) {
  const [q, setQ] = useState('');
  const [open, setOpen] = useState(false);
  const [hi, setHi] = useState(0);
  const listId = useId();
  const text = q.trim();

  const options = useMemo(() => {
    const needle = text.toLowerCase();
    const list = Object.keys(tags)
      .filter((tid) => !exclude.has(tid))
      .map((tid) => ({ kind: 'tag', id: tid, label: tagPath(tags, tid), color: tags[tid].color }))
      .filter((o) => o.label.toLowerCase().includes(needle))
      .sort((a, b) => a.label.localeCompare(b.label))
      .slice(0, 30);
    const exists = Object.values(tags).some((t) => t.name.toLowerCase() === needle);
    if (text && !exists) list.push({ kind: 'new', id: '__new', label: `Create tag “${text}”` });
    return list;
  }, [tags, exclude, text]);

  const choose = (o) => {
    if (!o) return;
    if (o.kind === 'new') onCreate(text);
    else onPick(o.id);
    setQ('');
    setHi(0);
  };
  const showList = open && options.length > 0;

  return (
    <div className="picker">
      <input
        id={id}
        autoFocus={autoFocus}
        role="combobox"
        aria-expanded={showList}
        aria-controls={listId}
        aria-activedescendant={showList ? `${listId}-${hi}` : undefined}
        autoComplete="off"
        value={q}
        placeholder={placeholder}
        onChange={(e) => { setQ(e.target.value); setHi(0); setOpen(true); }}
        onClick={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') { e.preventDefault(); setOpen(true); setHi((h) => Math.min(h + 1, options.length - 1)); }
          if (e.key === 'ArrowUp') { e.preventDefault(); setHi((h) => Math.max(h - 1, 0)); }
          if (e.key === 'Enter') { e.preventDefault(); choose(options[hi]); }
          if (e.key === 'Escape' && showList) { e.stopPropagation(); setOpen(false); }
        }}
      />
      {showList && (
        <ul id={listId} role="listbox" className="picker-list" onMouseDown={(e) => e.preventDefault()}>
          {options.map((o, i) => (
            <li
              key={o.id}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === hi}
              className={cls(i === hi && 'hi', o.kind === 'new' && 'new')}
              onMouseEnter={() => setHi(i)}
              onClick={() => choose(o)}
            >
              {o.kind === 'tag' ? <i className="dot static" style={{ '--c': o.color }} /> : <Plus size={12} weight="bold" />}
              {o.label}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
