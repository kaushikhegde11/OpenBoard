import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CaretDown, Check, FolderSimple, FolderSimplePlus, MagnifyingGlass, X } from '@phosphor-icons/react';
import { cls, moveFocus, useDismiss } from '../hooks.js';

const RECENT = 5;

// Folder chips plus a dropdown with Recent, New folder and All folders. Multi-select.
// `partial` maps folderId -> true when only some of the selected images are in it.
// `already` holds folders the images are in before this edit (shown checked and locked, labelled "Already in").
const NONE = new Set();
export default function FolderPicker({ folders, selected, partial = {}, already = NONE, onToggle, onCreate, id, compact, align = 'left', openKey }) {
  const [open, setOpen] = useState(false);
  const [creating, setCreating] = useState(false);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const wrap = useRef();
  const trigger = useRef();
  const panel = useRef();
  const close = useCallback(() => { setOpen(false); setCreating(false); setName(''); setQuery(''); }, []);
  useDismiss(wrap, open, close, trigger);
  // A parent (the canvas context menu) can ask the dropdown to open.
  useEffect(() => { if (openKey) setOpen(true); }, [openKey]);

  const all = useMemo(
    () => Object.entries(folders).map(([fid, f]) => ({ id: fid, ...f })).sort((a, b) => a.name.localeCompare(b.name)),
    [folders],
  );
  const recent = useMemo(() => [...all].sort((a, b) => (b.usedAt || 0) - (a.usedAt || 0)).slice(0, RECENT), [all]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    return q ? all.filter((f) => f.name.toLowerCase().includes(q)) : all;
  }, [all, query]);

  const create = async () => {
    const label = name.trim();
    if (!label) return;
    const fid = await onCreate(label);
    if (fid && !selected.has(fid)) onToggle(fid, true);
    setCreating(false);
    setName('');
  };

  const row = (f, key) => {
    const locked = already.has(f.id);
    const on = locked || selected.has(f.id);
    const some = !on && partial[f.id];
    return (
      <button
        key={key}
        type="button"
        data-opt
        role="menuitemcheckbox"
        aria-checked={on ? 'true' : some ? 'mixed' : 'false'}
        aria-disabled={locked || undefined}
        className={cls('fp-row', on && 'on', locked && 'locked')}
        onClick={() => !locked && onToggle(f.id, !on)}
      >
        <span className={cls('fp-check', some && 'some')}>{on && <Check size={11} weight="bold" />}</span>
        <span className="fp-name">{f.name}</span>
        {locked && <span className="fp-note">Already in</span>}
      </button>
    );
  };

  const chosen = all.filter((f) => already.has(f.id) || selected.has(f.id) || partial[f.id]);

  return (
    <div className={cls('folder-picker', compact && 'compact')} ref={wrap}>
      {!compact && chosen.length > 0 && (
        <div className="chips">
          {chosen.map((f) =>
            already.has(f.id) ? (
              <span key={f.id} className="chip folder-chip already" title="This image is already in this folder">
                <FolderSimple size={12} weight="fill" aria-hidden />
                {f.name}
                <span className="chip-note">Already in</span>
              </span>
            ) : (
              <span key={f.id} className={cls('chip', 'folder-chip', !selected.has(f.id) && 'partial')}
                title={!selected.has(f.id) ? 'Only some selected images are in this folder. Click to add all.' : f.name}
                onClick={() => !selected.has(f.id) && onToggle(f.id, true)}>
                <FolderSimple size={12} weight="fill" aria-hidden />
                {f.name}
                <button type="button" aria-label={`Remove from folder ${f.name}`} onClick={(e) => { e.stopPropagation(); onToggle(f.id, false); }}>
                  <X size={11} weight="bold" />
                </button>
              </span>
            ),
          )}
        </div>
      )}
      <button
        ref={trigger}
        id={id}
        type="button"
        className={cls('fp-trigger', compact && 'icon-text')}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <FolderSimple size={15} aria-hidden />
        <span>{compact ? 'Folder' : chosen.length ? 'Add to another folder' : 'Choose folders'}</span>
        <CaretDown size={12} weight="bold" className={cls('caret', open && 'up')} aria-hidden />
      </button>

      {open && (
        <div ref={panel} className={cls('popover', 'fp-panel', align === 'right' && 'align-right')} role="menu" onKeyDown={(e) => moveFocus(e, panel.current)}>
          {creating ? (
            <div className="fp-create">
              <input
                autoFocus
                aria-label="New folder name"
                placeholder="Folder name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') { e.preventDefault(); create(); }
                  if (e.key === 'Escape') { e.stopPropagation(); setCreating(false); }
                }}
              />
              <button type="button" className="primary" disabled={!name.trim()} onClick={create}>Create</button>
            </div>
          ) : (
            <button type="button" data-opt className="fp-row fp-new" onClick={() => setCreating(true)}>
              <FolderSimplePlus size={15} aria-hidden /> New folder
            </button>
          )}

          {all.length === 0 ? (
            <p className="fp-empty">No folders yet. Create one to start grouping images.</p>
          ) : (
            <>
              {all.length > RECENT && (
                <div className="fp-section">
                  <div className="fp-head">Recent</div>
                  {recent.map((f) => row(f, `r-${f.id}`))}
                </div>
              )}
              <div className="fp-section">
                <div className="fp-head">All folders</div>
                {all.length > 8 && (
                  <label className="fp-search">
                    <MagnifyingGlass size={13} aria-hidden />
                    <input aria-label="Find a folder" placeholder="Find a folder" value={query} onChange={(e) => setQuery(e.target.value)} />
                  </label>
                )}
                <div className="fp-list">
                  {shown.map((f) => row(f, `a-${f.id}`))}
                  {shown.length === 0 && <p className="fp-empty">No folder matches “{query.trim()}”.</p>}
                </div>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
