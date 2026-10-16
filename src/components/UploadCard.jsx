import { useEffect, useId, useRef, useState } from 'react';
import { CheckCircle, Info, Spinner, Warning, X } from '@phosphor-icons/react';
import { tagPath } from '../tags.js';
import { cls } from '../hooks.js';
import TagPicker from './TagPicker.jsx';
import FolderPicker from './FolderPicker.jsx';
import SourceField from './SourceField.jsx';

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;

// Shown after every upload, paste or drop (and for files found in the folder): set tags, folders and a source link.
// Folders or tags that every one of these images already has (re-added duplicates, files found in the folder).
function common(list, key) {
  if (!list.length) return new Set();
  return new Set(list.reduce((acc, it) => acc.filter((x) => (it[key] || []).includes(x)), [...(list[0][key] || [])]));
}

export default function UploadCard({ batch, items = [], tags, folders, defaults, onCreateTag, onCreateFolder, onSave, onClose }) {
  const uid = useId();
  const card = useRef();
  const [tagIds, setTagIds] = useState(() => defaults.tagIds.filter((t) => tags[t]));
  const [folderIds, setFolderIds] = useState(() => new Set(defaults.folderIds.filter((f) => folders[f])));
  const [source, setSource] = useState('');
  const [sourceOk, setSourceOk] = useState(true);
  const [note, setNote] = useState('');
  const [current, setCurrent] = useState(0);
  const [saving, setSaving] = useState(false);

  const [confirming, setConfirming] = useState(false);

  const isUpload = batch.mode === 'upload';
  const entries = batch.entries;
  const done = entries.filter((e) => e.status === 'done');
  const failed = entries.filter((e) => e.status === 'error');
  const uploading = entries.filter((e) => e.status === 'uploading').length;
  const preview = entries[Math.min(current, entries.length - 1)];
  const doneItems = items.filter((it) => done.some((e) => e.id === it.id));
  const inFolders = new Set([...common(doneItems, 'folders')].filter((f) => folders[f]));
  const hasTags = [...common(doneItems, 'tags')].filter((t) => tags[t]);
  const newFolders = [...folderIds].filter((f) => !inFolders.has(f));
  const newTags = tagIds.filter((t) => !hasTags.includes(t));
  const changed = newTags.length > 0 || newFolders.length > 0 || source.trim() !== '' || note.trim() !== '';
  // New images can be added with or without details; files already on disk need something to save.
  const canSave = !saving && !uploading && sourceOk && (isUpload ? entries.length > 0 : changed);

  // Closing an unsaved upload asks first, because discarding means the images are not added at all.
  const requestClose = () => {
    if (saving) return;
    if (isUpload && done.length < entries.length) setConfirming(true);
    else onClose();
  };

  // Focus moves into the card and returns to where it was when the card closes.
  useEffect(() => {
    const before = document.activeElement;
    card.current?.querySelector('input')?.focus();
    return () => before?.focus?.();
  }, []);

  const onKeyDown = (e) => {
    if (e.key === 'Escape') { e.preventDefault(); if (confirming) setConfirming(false); else requestClose(); return; }
    if ((e.metaKey || e.ctrlKey) && e.key === 'Enter' && canSave) { e.preventDefault(); save(); return; }
    if (e.key !== 'Tab') return;
    const focusable = [...card.current.querySelectorAll('button:not(:disabled), input, textarea, a[href], [tabindex="0"]')];
    const first = focusable[0];
    const last = focusable[focusable.length - 1];
    if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); }
    else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); }
  };

  const save = async () => {
    setSaving(true);
    const ok = await onSave({ tagIds: newTags, folderIds: newFolders, source: source.trim(), note: note.trim() });
    if (!ok) setSaving(false);
  };

  const title = isUpload ? `Add ${plural(entries.length, 'image')}` : `Organize ${plural(entries.length, 'new image')}`;
  const status = uploading
    ? `Adding ${done.length + 1} of ${entries.length}`
    : failed.length
      ? `${plural(failed.length, 'file')} could not be added. The rest are saved.`
      : isUpload
        ? `Not on your board yet. ${entries.length > 1 ? `Details apply to all ${entries.length}.` : 'Add details, or add it as is.'}`
        : 'Already in your board folder';
  const primaryLabel = saving ? 'Adding' : isUpload ? (failed.length ? 'Try again' : `Add ${entries.length > 1 ? `${entries.length} images` : 'image'}`) : 'Save';

  return (
    <div className="modal-scrim" onMouseDown={(e) => e.target === e.currentTarget && requestClose()}>
      <div ref={card} className="upload-card" role="dialog" aria-modal="true" aria-labelledby={`${uid}-title`} onKeyDown={onKeyDown}>
        {confirming && (
          <div className="uc-confirm" role="alertdialog" aria-labelledby={`${uid}-confirm`} aria-describedby={`${uid}-confirm-text`}>
            <div className="uc-confirm-box">
              <h2 id={`${uid}-confirm`}>Discard {entries.length > 1 ? `these ${entries.length} images` : 'this image'}?</h2>
              <p id={`${uid}-confirm-text`}>{entries.length > 1 ? 'They' : 'It'} won't be added to your board, and the details you typed are lost.</p>
              <div className="uc-confirm-actions">
                <button autoFocus onClick={() => setConfirming(false)}>Keep editing</button>
                <button className="danger" onClick={onClose}>Discard</button>
              </div>
            </div>
          </div>
        )}
        <div className="uc-form">
          <div className="uc-head">
            <h1 id={`${uid}-title`}>{title}</h1>
            <button className="icon" onClick={requestClose} aria-label={isUpload ? 'Discard and close' : 'Close'}><X size={16} /></button>
          </div>
          <p className={cls('uc-status', failed.length && !uploading && 'error')} aria-live="polite">
            {uploading ? <Spinner size={13} className="spin" aria-hidden /> : failed.length ? <Warning size={13} aria-hidden /> : isUpload ? <Info size={13} aria-hidden /> : <CheckCircle size={13} aria-hidden />}
            {status}
          </p>
          {failed.length > 0 && (
            <ul className="uc-errors">
              {failed.map((e) => <li key={e.key}><strong>{e.name}</strong>: {e.error}</li>)}
            </ul>
          )}

          <div className="field">
            <label className="field-label" htmlFor={`${uid}-tags`}>Tags</label>
            {(tagIds.length > 0 || hasTags.length > 0) && (
              <div className="chips">
                {hasTags.map((t) => (
                  <span key={`has-${t}`} className="chip already" style={{ '--c': tags[t]?.color }} title="Already tagged">
                    <i className="dot static" />
                    {tagPath(tags, t)}
                    <span className="chip-note">Already</span>
                  </span>
                ))}
                {newTags.map((t) => (
                  <span key={t} className="chip" style={{ '--c': tags[t]?.color }}>
                    <i className="dot static" />
                    {tagPath(tags, t)}
                    <button type="button" aria-label={`Remove tag ${tags[t]?.name}`} onClick={() => setTagIds((l) => l.filter((x) => x !== t))}>
                      <X size={11} weight="bold" />
                    </button>
                  </span>
                ))}
              </div>
            )}
            <TagPicker
              id={`${uid}-tags`}
              tags={tags}
              exclude={new Set([...tagIds, ...hasTags])}
              onPick={(t) => setTagIds((l) => [...l, t])}
              onCreate={async (name) => {
                const id = await onCreateTag(name, null);
                if (id) setTagIds((l) => (l.includes(id) ? l : [...l, id]));
              }}
            />
            <p className="field-help">Type to find a tag. Press Enter to create a new one.</p>
          </div>

          <div className="field">
            <label className="field-label" htmlFor={`${uid}-folders`}>Folders</label>
            <FolderPicker
              id={`${uid}-folders`}
              folders={folders}
              selected={folderIds}
              already={inFolders}
              onToggle={(fid, on) => setFolderIds((s) => { const n = new Set(s); on ? n.add(fid) : n.delete(fid); return n; })}
              onCreate={onCreateFolder}
            />
          </div>

          <div className="field">
            <label className="field-label" htmlFor={`${uid}-note`}>Why I like it</label>
            <textarea
              id={`${uid}-note`}
              className="note-input"
              rows={3}
              maxLength={2000}
              value={note}
              placeholder="The colour, the type, the layout..."
              onChange={(e) => setNote(e.target.value)}
            />
            <p className="field-help">A short note to remember what drew you to it. Optional.</p>
          </div>

          <div className="field">
            <label className="field-label" htmlFor={`${uid}-source`}>Source link</label>
            <SourceField id={`${uid}-source`} value="" live onSave={(text, ok) => { setSource(text); setSourceOk(ok); }} />
            <p className="field-help">Where these images came from. Optional.</p>
          </div>

          <div className="uc-actions">
            <button onClick={requestClose}>{isUpload ? 'Discard' : 'Close'}</button>
            <button className="primary" disabled={!canSave} onClick={save}>{primaryLabel}</button>
          </div>
        </div>

        <div className="uc-preview">
          <div className="uc-stage">
            {preview && <img key={preview.key} src={preview.preview} alt={preview.name} />}
            {preview?.status === 'uploading' && <span className="uc-badge"><Spinner size={12} className="spin" aria-hidden /> Uploading</span>}
            {preview?.status === 'error' && <span className="uc-badge error"><Warning size={12} aria-hidden /> Not added</span>}
          </div>
          <div className="uc-name" title={preview?.name}>{preview?.name}</div>
          {entries.length > 1 && (
            <div className="uc-strip" role="listbox" aria-label="Images in this batch">
              {entries.map((e, i) => (
                <button
                  key={e.key}
                  role="option"
                  aria-selected={i === current}
                  aria-label={e.name}
                  className={cls('uc-thumb', i === current && 'on', e.status)}
                  onClick={() => setCurrent(i)}
                >
                  <img src={e.preview} alt="" />
                  {e.status === 'uploading' && <span className="uc-thumb-state"><Spinner size={12} className="spin" /></span>}
                  {e.status === 'error' && <span className="uc-thumb-state error"><Warning size={12} /></span>}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
