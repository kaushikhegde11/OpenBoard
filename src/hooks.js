import { useEffect, useRef, useState } from 'react';

function read(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw == null ? fallback : JSON.parse(raw);
  } catch {
    return fallback;
  }
}

// useState that survives reloads; writes are debounced so fast updates (pan, zoom) stay cheap.
export function useStored(key, fallback) {
  const [value, setValue] = useState(() => read(key, fallback));
  const timer = useRef();
  useEffect(() => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* storage unavailable */ }
    }, 250);
    return () => clearTimeout(timer.current);
  }, [key, value]);
  return [value, setValue];
}

export function useStoredSet(key) {
  const [list, setList] = useStored(key, []);
  const set = new Set(list);
  const toggle = (id, on = !set.has(id)) =>
    setList((prev) => (on ? [...new Set([...prev, id])] : prev.filter((x) => x !== id)));
  return [set, toggle, setList];
}

export const cls = (...parts) => parts.filter(Boolean).join(' ');

export const isTyping = (e) => {
  const t = e.target;
  return t instanceof HTMLElement && (t.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(t.tagName));
};

// Close a popover on outside pointer-down or Escape. Returns focus to `returnTo` on Escape.
export function useDismiss(ref, open, onClose, returnTo) {
  useEffect(() => {
    if (!open) return;
    const onDown = (e) => { if (ref.current && !ref.current.contains(e.target)) onClose(); };
    const onKey = (e) => {
      if (e.key !== 'Escape') return;
      e.stopPropagation();
      onClose();
      returnTo?.current?.focus();
    };
    document.addEventListener('pointerdown', onDown, true);
    document.addEventListener('keydown', onKey, true);
    return () => {
      document.removeEventListener('pointerdown', onDown, true);
      document.removeEventListener('keydown', onKey, true);
    };
  }, [ref, open, onClose, returnTo]);
}

// Arrow-key movement between [data-opt] elements inside a container.
export function moveFocus(e, container) {
  if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
  const opts = [...container.querySelectorAll('[data-opt]')];
  if (!opts.length) return;
  e.preventDefault();
  const i = opts.indexOf(document.activeElement);
  const next = e.key === 'ArrowDown' ? (i + 1) % opts.length : (i - 1 + opts.length) % opts.length;
  opts[i < 0 ? 0 : next].focus();
}
