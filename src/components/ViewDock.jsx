import { ArrowCounterClockwise, Selection } from '@phosphor-icons/react';
import { cls } from '../hooks.js';

// One floating row over the page: where you are (left), how you look at it (centre), the canvas action (right).
// Content scrolls underneath it.
export default function ViewDock({ title, views, mode, onMode, canvasAction }) {
  return (
    <div className="view-dock">
      <div className="dock-slot dock-left">{title}</div>

      <div className="dock-slot dock-center">
        {views.length > 0 && (
          <div className="seg dock-pill" role="tablist" aria-label="View">
            {views.map(({ id, label, Icon, key }) => (
              <button key={id} role="tab" aria-selected={mode === id} className={cls(mode === id && 'on')} onClick={() => onMode(id)} title={`${label} (${key})`}>
                <Icon size={16} weight={mode === id ? 'fill' : 'regular'} aria-hidden />
                <span>{label}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      <div className="dock-slot dock-right">
        {canvasAction === 'make' && (
          <button className="dock-pill dock-action" onClick={() => onMode('make')} title="Lay out this section on its own canvas">
            <Selection size={15} aria-hidden /> <span>Make canvas</span>
          </button>
        )}
        {canvasAction === 'reset' && (
          <button className="dock-pill dock-action" onClick={() => onMode('reset')} title="Clear this canvas's positions">
            <ArrowCounterClockwise size={15} aria-hidden /> <span>Reset canvas</span>
          </button>
        )}
      </div>
    </div>
  );
}
