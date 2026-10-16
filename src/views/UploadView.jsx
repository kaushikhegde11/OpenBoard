import { useState } from 'react';
import { ClipboardText, FolderSimple, ImageSquare, UploadSimple, X } from '@phosphor-icons/react';
import { fileName, thumbUrl } from '../api.js';
import { cls } from '../hooks.js';

// A page whose only job is getting images in: drop, choose, or paste. The upload card takes it from there.
export default function UploadView({ recent, selection, onSelect, onFiles, onChoose, onPaste, target, onClearTarget }) {
  const [over, setOver] = useState(false);
  const hasFiles = (e) => e.dataTransfer?.types.includes('Files');

  return (
    <div className="upload-view">
      <div
        className={cls('drop-zone', over && 'over')}
        onDragEnter={(e) => { if (hasFiles(e)) setOver(true); }}
        onDragOver={(e) => { if (hasFiles(e)) { e.preventDefault(); e.dataTransfer.dropEffect = 'copy'; } }}
        onDragLeave={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) setOver(false); }}
        onDrop={(e) => {
          if (!hasFiles(e)) return;
          e.preventDefault();
          e.stopPropagation();
          setOver(false);
          onFiles(e.dataTransfer.files);
        }}
      >
        <ImageSquare size={40} weight="thin" aria-hidden />
        <h2>{over ? 'Release to add' : 'Drop images here'}</h2>
        {target && (
          <span className="target-chip">
            Adding to
            {target.kind === 'folder' ? <FolderSimple size={13} weight="fill" aria-hidden /> : <i className="dot static" style={{ '--c': target.color }} />}
            <strong>{target.name}</strong>
            <button type="button" aria-label={`Don't add to ${target.name}`} onClick={onClearTarget}><X size={11} weight="bold" /></button>
          </span>
        )}
        <p>JPG, PNG, GIF, WebP, AVIF or SVG. You'll add tags, folders and a source link next.</p>
        <div className="drop-actions">
          <button className="primary" onClick={onChoose}><UploadSimple size={16} weight="bold" aria-hidden /> Choose files</button>
          <button onClick={onPaste}><ClipboardText size={16} aria-hidden /> Paste from clipboard</button>
        </div>
        <p className="hint small">Or press <kbd>⌘</kbd> <kbd>V</kbd> anywhere in the app to paste a copied image.</p>
      </div>

      {recent.length > 0 && (
        <section className="recent" aria-labelledby="recent-title">
          <h2 id="recent-title">Recently added</h2>
          <div className="recent-strip">
            {recent.map((it) => (
              <button key={it.id} className={cls('recent-thumb', selection.has(it.id) && 'on')} onClick={(e) => onSelect(it.id, e)} title={it.id}>
                <img src={thumbUrl(it)} alt={fileName(it.id)} loading="lazy" />
              </button>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
