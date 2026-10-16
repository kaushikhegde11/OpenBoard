import { useMemo, useState } from 'react';
import { CaretRight, FolderSimple, PencilSimple, Plus, Trash } from '@phosphor-icons/react';
import { isItemDrag, readDraggedItems } from '../api.js';
import { cls } from '../hooks.js';
import InlineEdit from './InlineEdit.jsx';
import { CanvasMark } from './TagTree.jsx';

// Sidebar folders. Folders are collections, so one image can sit in several.
export default function FolderList({ folders, counts, activeKey, canvasKeys, onOpen, onOpenLibrary, onCreate, onRename, onDelete, onDropItems }) {
  const isOn = (id) => activeKey === `folder:${id}`;
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(false);
  const [over, setOver] = useState(null);
  const list = useMemo(
    () => Object.entries(folders).sort((a, b) => a[1].name.localeCompare(b[1].name)),
    [folders],
  );

  return (
    <>
      <div className="section-head">
        <button className={cls('section-link', activeKey === 'folders' && 'on')} onClick={onOpenLibrary} title="See all folders">
          Folders <CaretRight size={10} weight="bold" aria-hidden />
        </button>
        <button className="icon" title="New folder" aria-label="New folder" onClick={() => setDraft(true)}><Plus size={14} weight="bold" /></button>
      </div>
      <ul className="tag-list" aria-label="Folders">
        {draft && (
          <li>
            <div className="tag-row">
              <FolderSimple size={15} className="row-icon" aria-hidden />
              <InlineEdit value="" placeholder="Folder name" onDone={(name) => { setDraft(false); if (name) onCreate(name); }} />
            </div>
          </li>
        )}
        {list.map(([id, f]) => (
          <li key={id}>
            <div
              className={cls('tag-row', 'folder-row', isOn(id) && 'active', over === id && 'drop')}
              role="button"
              tabIndex={0}
              aria-current={isOn(id) ? 'page' : undefined}
              onClick={() => onOpen(id)}
              onDoubleClick={() => setEditing(id)}
              onKeyDown={(e) => {
                if (e.target !== e.currentTarget) return;
                if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onOpen(id); }
                if (e.key === 'F2') { e.preventDefault(); setEditing(id); }
              }}
              onDragOver={(e) => {
                if (!isItemDrag(e)) return;
                e.preventDefault();
                e.dataTransfer.dropEffect = e.altKey ? 'move' : 'copy';
                if (over !== id) setOver(id);
              }}
              onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver((o) => (o === id ? null : o)); }}
              onDrop={(e) => { e.preventDefault(); setOver(null); onDropItems(id, readDraggedItems(e), e.altKey); }}
            >
              <FolderSimple size={15} weight={isOn(id) ? 'fill' : 'regular'} className="row-icon" aria-hidden />
              {editing === id ? (
                <InlineEdit value={f.name} onDone={(name) => { setEditing(null); if (name && name !== f.name) onRename(id, name); }} />
              ) : (
                <span className="tag-name">{f.name}</span>
              )}
              <CanvasMark on={canvasKeys.has(`folder:${id}`)} />
              <span className="tag-count">{counts[id] || ''}</span>
              <span className="tag-actions">
                <button title="Rename folder" aria-label={`Rename folder ${f.name}`} onClick={(e) => { e.stopPropagation(); setEditing(id); }}><PencilSimple size={13} /></button>
                <button title="Delete folder" aria-label={`Delete folder ${f.name}`} onClick={(e) => { e.stopPropagation(); onDelete(id); }}><Trash size={13} /></button>
              </span>
            </div>
          </li>
        ))}
      </ul>
      {!list.length && !draft && <p className="hint">No folders yet. An image can live in several folders at once.</p>}
      {list.length > 0 && <p className="hint small">Drop images on a folder to add them. Hold ⌥ to move them out of the open folder.</p>}
    </>
  );
}
