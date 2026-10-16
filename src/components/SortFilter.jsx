import { useCallback, useMemo, useRef, useState } from 'react';
import { Check, FunnelSimple, SortAscending } from '@phosphor-icons/react';
import { EMPTY_FILTERS, SORTS, filterCount } from '../filters.js';
import { childMap } from '../tags.js';
import { cls, moveFocus, useDismiss } from '../hooks.js';

function Menu({ label, icon, badge, children, className, align = 'right' }) {
  const [open, setOpen] = useState(false);
  const wrap = useRef();
  const trigger = useRef();
  const panel = useRef();
  const close = useCallback(() => setOpen(false), []);
  useDismiss(wrap, open, close, trigger);
  return (
    <div className="menu-wrap" ref={wrap}>
      <button
        ref={trigger}
        className={cls('menu-trigger', badge > 0 && 'on')}
        aria-haspopup="true"
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
        title={label}
      >
        {icon}
        <span className="menu-label">{label}</span>
        {badge > 0 && <span className="badge">{badge}</span>}
      </button>
      {open && (
        <div ref={panel} className={cls('popover', className, align === 'right' && 'align-right')} onKeyDown={(e) => moveFocus(e, panel.current)}>
          {children(close)}
        </div>
      )}
    </div>
  );
}

function Check2({ on, label, count, color, onToggle, depth = 0 }) {
  return (
    <button type="button" data-opt role="menuitemcheckbox" aria-checked={on} className={cls('fp-row', on && 'on')} style={{ paddingLeft: 8 + depth * 14 }} onClick={onToggle}>
      <span className="fp-check">{on && <Check size={11} weight="bold" />}</span>
      {color && <i className="dot static" style={{ '--c': color }} />}
      <span className="fp-name">{label}</span>
      {count !== undefined && <span className="tag-count">{count || ''}</span>}
    </button>
  );
}

export default function SortFilter({ sort, onSort, sorts = SORTS, showFilter = true, filters, onFilters, tags, folders, types, counts, folderCounts, visibleCount }) {
  const n = filterCount(filters);
  const toggle = (key, value) =>
    onFilters((f) => ({ ...f, [key]: f[key].includes(value) ? f[key].filter((x) => x !== value) : [...f[key], value] }));
  const flip = (key) => onFilters((f) => ({ ...f, [key]: !f[key] }));

  const tagRows = useMemo(() => {
    const children = childMap(tags);
    const out = [];
    const walk = (id, depth) => { out.push([id, depth]); (children.get(id) || []).forEach((c) => walk(c, depth + 1)); };
    (children.get('') || []).forEach((id) => walk(id, 0));
    return out;
  }, [tags]);
  const folderRows = useMemo(() => Object.entries(folders).sort((a, b) => a[1].name.localeCompare(b[1].name)), [folders]);
  const sortLabel = sorts.find((s) => s.id === sort)?.label ?? sorts[0].label;

  return (
    <div className="sort-filter">
      <Menu label={sortLabel} icon={<SortAscending size={15} aria-hidden />} className="menu-sort">
        {(close) => (
          <div role="menu" aria-label="Sort">
            {sorts.map((s) => (
              <button key={s.id} type="button" data-opt role="menuitemradio" aria-checked={sort === s.id} className={cls('fp-row', sort === s.id && 'on')} onClick={() => { onSort(s.id); close(); }}>
                <span className="fp-tick">{sort === s.id && <Check size={13} weight="bold" />}</span>
                <span className="fp-name">{s.label}</span>
              </button>
            ))}
          </div>
        )}
      </Menu>

      {showFilter && <Menu label="Filter" icon={<FunnelSimple size={15} weight={n ? 'fill' : 'regular'} aria-hidden />} badge={n} className="menu-filter">
        {() => (
          <div role="menu" aria-label="Filter images">
            <div className="fp-section">
              <div className="fp-head">Folders</div>
              {folderRows.length ? folderRows.map(([id, f]) => (
                <Check2 key={id} on={filters.folders.includes(id)} label={f.name} count={folderCounts[id]} onToggle={() => toggle('folders', id)} />
              )) : <p className="fp-empty">No folders yet.</p>}
            </div>
            <div className="fp-section">
              <div className="fp-head">Tags</div>
              {tagRows.length ? tagRows.map(([id, depth]) => (
                <Check2 key={id} depth={depth} on={filters.tags.includes(id)} label={tags[id].name} color={tags[id].color} count={counts[id]} onToggle={() => toggle('tags', id)} />
              )) : <p className="fp-empty">No tags yet.</p>}
            </div>
            <div className="fp-section">
              <div className="fp-head">File type</div>
              <div className="type-chips">
                {types.map((t) => (
                  <button key={t} type="button" data-opt aria-pressed={filters.types.includes(t)} className={cls('type-chip', filters.types.includes(t) && 'on')} onClick={() => toggle('types', t)}>
                    {t.toUpperCase()}
                  </button>
                ))}
              </div>
            </div>
            <div className="fp-section">
              <div className="fp-head">Show only</div>
              <Check2 on={filters.untagged} label="Untagged images" onToggle={() => flip('untagged')} />
              <Check2 on={filters.hasSource} label="Images with a source link" onToggle={() => flip('hasSource')} />
            </div>
            <div className="menu-foot">
              <span className="count">{visibleCount} shown</span>
              <button type="button" className="link" disabled={!n} onClick={() => onFilters(EMPTY_FILTERS)}>Clear all</button>
            </div>
          </div>
        )}
      </Menu>}
    </div>
  );
}
