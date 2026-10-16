import { useMemo, useState } from 'react';
import { CaretRight, Plus, Trash, Images, TagSimple, UploadSimple, Selection } from '@phosphor-icons/react';
import { isItemDrag, readDraggedItems } from '../api.js';
import { TAG_MIME, UNTAGGED, childMap, nextColor } from '../tags.js';
import { cls, useStoredSet } from '../hooks.js';
import InlineEdit from './InlineEdit.jsx';

// Marks sections that have their own canvas.
export const CanvasMark = ({ on }) =>
  on ? <Selection size={12} className="canvas-mark" aria-label="Has a canvas" weight="bold" /> : null;

// Sidebar navigation: Add images, All, Untagged, the folder list (slot), then the tag tree.
export default function TagTree({
  tags, counts, total, untaggedCount, activeKey, canvasKeys, children: slot,
  onNavigate, onOpenLibrary, onCreate, onRename, onRecolor, onReparent, onDelete, onDropItems,
}) {
  const children = useMemo(() => childMap(tags), [tags]);
  const [collapsed, toggleCollapsed] = useStoredSet('mb.tree.collapsed');
  const [editing, setEditing] = useState(null);
  const [draft, setDraft] = useState(undefined); // parentId of the tag being named, null for top level
  const [over, setOver] = useState(null);

  const addTag = (parentId = null) => {
    if (parentId) toggleCollapsed(parentId, false);
    setDraft(parentId);
  };

  const draftRow = (parentId, depth) =>
    draft === parentId && (
      <li key="draft">
        <div className="tag-row" style={{ paddingLeft: 6 + depth * 16 + 20 }}>
          <InlineEdit
            value=""
            placeholder="Tag name"
            onDone={(name) => {
              setDraft(undefined);
              if (name) onCreate(name, parentId);
            }}
          />
        </div>
      </li>
    );

  const dropProps = (key, onDrop) => ({
    onDragOver: (e) => {
      if (!isItemDrag(e) && !e.dataTransfer.types.includes(TAG_MIME)) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = isItemDrag(e) ? 'copy' : 'move';
      if (over !== key) setOver(key);
    },
    onDragLeave: (e) => {
      if (!e.currentTarget.contains(e.relatedTarget)) setOver((o) => (o === key ? null : o));
    },
    onDrop: (e) => {
      e.preventDefault();
      setOver(null);
      onDrop(e.dataTransfer.getData(TAG_MIME), readDraggedItems(e));
    },
  });

  const renderTag = (id, depth) => {
    const t = tags[id];
    const kids = children.get(id) || [];
    const isCollapsed = collapsed.has(id);
    const on = activeKey === `tag:${id}`;
    return (
      <li key={id}>
        <div
          className={cls('tag-row', on && 'active', over === id && 'drop')}
          style={{ paddingLeft: 6 + depth * 16 }}
          role="treeitem"
          aria-current={on ? 'page' : undefined}
          aria-selected={on}
          aria-expanded={kids.length ? !isCollapsed : undefined}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.target !== e.currentTarget) return;
            if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate(id); }
            if (e.key === 'F2') { e.preventDefault(); setEditing(id); }
            if (e.key === 'ArrowRight' && kids.length) toggleCollapsed(id, false);
            if (e.key === 'ArrowLeft' && kids.length) toggleCollapsed(id, true);
          }}
          draggable={editing !== id}
          onDragStart={(e) => {
            e.dataTransfer.setData(TAG_MIME, id);
            e.dataTransfer.effectAllowed = 'move';
          }}
          onClick={() => onNavigate(id)}
          onDoubleClick={() => setEditing(id)}
          {...dropProps(id, (tagId, itemIds) => {
            if (tagId) tagId !== id && onReparent(tagId, id);
            else onDropItems(id, itemIds);
          })}
        >
          <button
            className="twisty"
            aria-label={isCollapsed ? 'Expand' : 'Collapse'}
            style={{ visibility: kids.length ? 'visible' : 'hidden' }}
            onClick={(e) => { e.stopPropagation(); toggleCollapsed(id); }}
          >
            <CaretRight size={11} weight="bold" className={cls('chev', !isCollapsed && 'open')} />
          </button>
          <button
            className="dot"
            style={{ '--c': t.color }}
            title="Change color"
            aria-label={`Change color of ${t.name}`}
            onClick={(e) => { e.stopPropagation(); onRecolor(id, nextColor(t.color)); }}
          />
          {editing === id ? (
            <InlineEdit
              value={t.name}
              onDone={(name) => {
                setEditing(null);
                if (name && name !== t.name) onRename(id, name);
              }}
            />
          ) : (
            <span className="tag-name">{t.name}</span>
          )}
          <CanvasMark on={canvasKeys.has(`tag:${id}`)} />
          <span className="tag-count">{counts[id] || ''}</span>
          <span className="tag-actions">
            <button title="Add child tag" aria-label={`Add tag inside ${t.name}`} onClick={(e) => { e.stopPropagation(); addTag(id); }}><Plus size={13} weight="bold" /></button>
            <button title="Delete tag" aria-label={`Delete tag ${t.name}`} onClick={(e) => { e.stopPropagation(); onDelete(id); }}><Trash size={13} /></button>
          </span>
        </div>
        {(kids.length > 0 || draft === id) && !isCollapsed && (
          <ul role="group">
            {draftRow(id, depth + 1)}
            {kids.map((k) => renderTag(k, depth + 1))}
          </ul>
        )}
      </li>
    );
  };

  const roots = children.get('') || [];

  return (
    <nav className="tags" aria-label="Board">
      <button className={cls('tag-row', 'fixed', activeKey === 'upload' && 'active')} aria-current={activeKey === 'upload' ? 'page' : undefined} onClick={() => onNavigate('upload')}>
        <UploadSimple size={15} className="row-icon" aria-hidden />
        <span className="tag-name">Add images</span>
      </button>
      <button
        className={cls('tag-row', 'fixed', activeKey === 'all' && 'active', over === 'all' && 'drop')}
        aria-current={activeKey === 'all' ? 'page' : undefined}
        onClick={() => onNavigate(null)}
        {...dropProps('all', (tagId) => tagId && onReparent(tagId, null))}
        title="Drop a tag here to make it top-level"
      >
        <Images size={15} className="row-icon" aria-hidden />
        <span className="tag-name">All images</span>
        <CanvasMark on={canvasKeys.has('all')} />
        <span className="tag-count">{total}</span>
      </button>
      <button className={cls('tag-row', 'fixed', activeKey === 'untagged' && 'active')} aria-current={activeKey === 'untagged' ? 'page' : undefined} onClick={() => onNavigate(UNTAGGED)}>
        <TagSimple size={15} className="row-icon" aria-hidden />
        <span className="tag-name">Untagged</span>
        <CanvasMark on={canvasKeys.has('untagged')} />
        <span className="tag-count">{untaggedCount}</span>
      </button>

      {slot}

      <div className="section-head">
        <button className={cls('section-link', activeKey === 'tags' && 'on')} onClick={onOpenLibrary} title="See all tags">
          Tags <CaretRight size={10} weight="bold" aria-hidden />
        </button>
        <button className="icon" title="New tag" aria-label="New tag" onClick={() => addTag(null)}><Plus size={14} weight="bold" /></button>
      </div>
      {roots.length || draft === null ? (
        <ul className="tag-list" role="tree" aria-label="Tags">
          {draftRow(null, 0)}
          {roots.map((id) => renderTag(id, 0))}
        </ul>
      ) : (
        <p className="hint">No tags yet. Create one, then drag images onto it.</p>
      )}
      {roots.length > 0 && <p className="hint small">Double-click to rename. Drag a tag onto another to nest it.</p>}
    </nav>
  );
}
