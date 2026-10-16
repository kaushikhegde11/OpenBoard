import { useCallback, useEffect, useRef, useState } from 'react';
import { Plus, SelectionSlash, Tag, Trash } from '@phosphor-icons/react';
import { useDismiss } from '../hooks.js';
import TagChips, { useTagUsage } from './TagChips.jsx';
import TagPicker from './TagPicker.jsx';
import FolderPicker from './FolderPicker.jsx';
import { folderUsage } from './DetailPanel.jsx';

const MAX_CHIPS = 4;

// Floating bar above the canvas selection: edit tags and folders without leaving the canvas.
export default function CanvasBar({
  items, rect, bounds, tags, folders, request,
  onAssign, onUnassign, onCreateTag, onFolder, onCreateFolder, onRemove, onTrash,
}) {
  const ids = items.map((i) => i.id);
  const { usage, onAll } = useTagUsage(items, tags);
  const folderState = folderUsage(items);
  const [tagOpen, setTagOpen] = useState(false);
  const tagWrap = useRef();
  const tagBtn = useRef();
  const closeTags = useCallback(() => setTagOpen(false), []);
  useDismiss(tagWrap, tagOpen, closeTags, tagBtn);
  useEffect(() => { if (request?.what === 'tags') setTagOpen(true); }, [request]);
  // Focus the tag input whenever the popover opens (the context menu takes focus with it as it closes).
  useEffect(() => {
    if (!tagOpen) return;
    const t = setTimeout(() => tagWrap.current?.querySelector('input')?.focus(), 0);
    return () => clearTimeout(t);
  }, [tagOpen]);

  // Sit above the selection; flip below it near the top edge. Keep it inside the canvas.
  const below = rect.top < 64;
  const left = Math.min(Math.max((rect.left + rect.right) / 2, 180), Math.max(180, bounds.width - 180));
  const style = below
    ? { left, top: Math.min(rect.bottom + 12, bounds.height - 56) }
    : { left, top: rect.top - 12, transform: 'translate(-50%, -100%)' };

  const shown = usage.slice(0, MAX_CHIPS);
  const more = usage.length - shown.length;

  return (
    <div className="cv-bar" style={below ? { ...style, transform: 'translateX(-50%)' } : style} role="toolbar" aria-label={`Edit ${items.length === 1 ? 'image' : `${items.length} images`}`}>
      <TagChips items={items} tags={tags} usage={shown} onAssign={onAssign} onUnassign={onUnassign} empty="" short />
      {more > 0 && <span className="tag-count">+{more}</span>}

      <div className="menu-wrap" ref={tagWrap}>
        <button ref={tagBtn} className="bar-btn" aria-haspopup="true" aria-expanded={tagOpen} onClick={() => setTagOpen((o) => !o)}>
          {usage.length ? <Plus size={13} weight="bold" aria-hidden /> : <Tag size={14} aria-hidden />}
          <span>{usage.length ? 'Tag' : 'Add tag'}</span>
        </button>
        {tagOpen && (
          <div className="popover bar-pop">
            <label className="field-label" htmlFor="cv-bar-tag">Add a tag</label>
            <TagPicker
              id="cv-bar-tag"
              autoFocus
              tags={tags}
              exclude={onAll}
              onPick={(t) => onAssign(ids, t)}
              onCreate={async (name) => {
                const id = await onCreateTag(name, null);
                if (id) onAssign(ids, id);
              }}
            />
          </div>
        )}
      </div>

      <FolderPicker
        compact
        folders={folders}
        selected={folderState.selected}
        partial={folderState.partial}
        onToggle={(fid, on) => onFolder(ids, fid, on)}
        onCreate={onCreateFolder}
        openKey={request?.what === 'folders' ? request.n : 0}
      />

      <span className="bar-sep" aria-hidden />
      <button className="icon" title="Remove from canvas (Delete)" aria-label="Remove from canvas" onClick={onRemove}><SelectionSlash size={15} /></button>
      <button className="icon danger" title="Move to trash" aria-label="Move to trash" onClick={() => onTrash(ids)}><Trash size={15} /></button>
    </div>
  );
}
