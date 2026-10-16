import { useId, useMemo, useState } from 'react';
import { ArrowSquareOut, Copy, Trash, X } from '@phosphor-icons/react';
import { fileName, fileUrl, thumbUrl } from '../api.js';
import TagPicker from './TagPicker.jsx';
import TagChips, { useTagUsage } from './TagChips.jsx';
import FolderPicker from './FolderPicker.jsx';
import SourceField from './SourceField.jsx';

const formatBytes = (n) => (n > 1e6 ? `${(n / 1e6).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1e3))} KB`);

// "Why I like it": saved when the field loses focus.
function NoteField({ id, items, onSave }) {
  const notes = new Set(items.map((i) => i.note || ''));
  const initial = notes.size === 1 ? [...notes][0] : '';
  const [text, setText] = useState(initial);
  const [saved, setSaved] = useState(false);
  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>Why I like it</label>
      <textarea
        id={id}
        className="note-input"
        rows={3}
        maxLength={2000}
        value={text}
        placeholder={notes.size > 1 ? 'Different notes on each image. Typing here replaces them all.' : 'The colour, the type, the layout...'}
        onChange={(e) => { setText(e.target.value); setSaved(false); }}
        onBlur={() => {
          if (text.trim() === initial.trim()) return;
          onSave(text.trim());
          setSaved(true);
        }}
      />
      {saved && <p className="field-help">Note saved.</p>}
    </div>
  );
}

export function folderUsage(items) {
  const counts = {};
  for (const it of items) for (const f of it.folders || []) counts[f] = (counts[f] || 0) + 1;
  const selected = new Set(Object.keys(counts).filter((f) => counts[f] === items.length));
  const partial = Object.fromEntries(Object.keys(counts).filter((f) => counts[f] < items.length).map((f) => [f, true]));
  return { selected, partial };
}

export default function DetailPanel({
  items, tags, folders, onAssign, onUnassign, onCreateTag, onFolder, onCreateFolder, onSource, onNote, onCopy, onTrash, onClose,
}) {
  const uid = useId();
  const ids = items.map((i) => i.id);
  const single = items.length === 1 ? items[0] : null;
  const { usage, onAll } = useTagUsage(items, tags);
  const folderState = useMemo(() => folderUsage(items), [items]);
  const sources = new Set(items.map((i) => i.source || ''));
  const source = sources.size === 1 ? [...sources][0] : '';

  return (
    <aside className="detail" aria-label="Image details">
      <div className="detail-head">
        <span className="detail-title" title={single?.id}>{single ? fileName(single.id) : `${items.length} images selected`}</span>
        <button className="icon" onClick={onClose} aria-label="Close details"><X size={16} /></button>
      </div>

      {single ? (
        <a className="detail-preview" href={fileUrl(single)} target="_blank" rel="noreferrer" aria-label="Open full size in a new tab">
          <img src={thumbUrl(single)} alt={fileName(single.id)} style={{ aspectRatio: `${single.w} / ${single.h}` }} />
          <span className="detail-open"><ArrowSquareOut size={14} /> Full size</span>
        </a>
      ) : (
        <div className="detail-stack">
          {items.slice(0, 9).map((it) => <img key={it.id} src={thumbUrl(it)} alt="" />)}
        </div>
      )}

      {single && (
        <dl className="meta">
          <dt>Dimensions</dt>
          <dd>{single.w} × {single.h}</dd>
          <dt>File size</dt>
          <dd>{formatBytes(single.size)}</dd>
          <dt>Location</dt>
          <dd className="path">{single.id}</dd>
        </dl>
      )}

      <div className="field">
        <label className="field-label" htmlFor={`${uid}-tags`}>Tags</label>
        <TagChips items={items} tags={tags} usage={usage} onAssign={onAssign} onUnassign={onUnassign} />
        <TagPicker
          id={`${uid}-tags`}
          tags={tags}
          exclude={onAll}
          onPick={(t) => onAssign(ids, t)}
          onCreate={async (name) => {
            const id = await onCreateTag(name, null);
            if (id) onAssign(ids, id);
          }}
        />
      </div>

      <div className="field">
        <label className="field-label" htmlFor={`${uid}-folders`}>Folders</label>
        <FolderPicker
          id={`${uid}-folders`}
          folders={folders}
          selected={folderState.selected}
          partial={folderState.partial}
          onToggle={(fid, on) => onFolder(ids, fid, on)}
          onCreate={onCreateFolder}
        />
      </div>

      <NoteField key={ids.join('|')} id={`${uid}-note`} items={items} onSave={(text) => onNote(ids, text)} />

      <div className="field">
        <label className="field-label" htmlFor={`${uid}-source`}>Source link</label>
        <SourceField id={`${uid}-source`} value={source} mixed={sources.size > 1} onSave={(url) => onSource(ids, url)} />
      </div>

      <div className="detail-actions">
        <button onClick={onCopy} title="Copy image (⌘C)"><Copy size={15} aria-hidden /> Copy image</button>
        <button className="danger" onClick={() => onTrash(ids)}><Trash size={15} /> Move to trash</button>
      </div>
    </aside>
  );
}
