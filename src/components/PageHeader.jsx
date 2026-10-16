import { useState } from 'react';
import { CaretRight, PencilSimple, Trash } from '@phosphor-icons/react';
import InlineEdit from './InlineEdit.jsx';

// Title row under the top bar: where you are, how many images, and rename/delete for folders and tags.
// The view switch and canvas action float just below it (ViewDock).
export default function PageHeader({ crumbs, count, section, id, color, name, onRename, onDelete }) {
  const [editing, setEditing] = useState(false);
  const editable = (section === 'folders' || section === 'tags') && id;
  const last = crumbs.length - 1;

  return (
    <div className="dock-pill title-pill">
      <nav className="crumbs" aria-label="Breadcrumb">
        {crumbs.map((c, i) => (
          <span key={i} className="crumb">
            {i > 0 && <CaretRight size={11} weight="bold" className="crumb-sep" aria-hidden />}
            {i === last && color && <i className="dot static" style={{ '--c': color }} />}
            {i === last && editing ? (
              <InlineEdit value={name} onDone={(v) => { setEditing(false); if (v && v !== name) onRename(v); }} />
            ) : c.onClick ? (
              <button className="link crumb-link" onClick={c.onClick}>{c.label}</button>
            ) : (
              <h1 className="crumb-current" aria-current="page">{c.label}</h1>
            )}
          </span>
        ))}
        {count && <span className="count">{count}</span>}
      </nav>

      {editable && !editing && (
        <div className="page-actions">
          <button className="icon" title="Rename" aria-label={`Rename ${name}`} onClick={() => setEditing(true)}><PencilSimple size={15} /></button>
          <button className="icon danger" title="Delete" aria-label={`Delete ${name}`} onClick={onDelete}><Trash size={15} /></button>
        </div>
      )}
    </div>
  );
}
