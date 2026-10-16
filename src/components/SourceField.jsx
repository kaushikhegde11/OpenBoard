import { useEffect, useState } from 'react';
import { ArrowSquareOut, LinkSimple } from '@phosphor-icons/react';

const looksValid = (v) => {
  const text = v.trim();
  if (!text) return true;
  try {
    const url = new URL(/^[a-z][\w+.-]*:/i.test(text) ? text : `https://${text}`);
    return ['http:', 'https:'].includes(url.protocol) && url.hostname.includes('.');
  } catch {
    return false;
  }
};

// Source link input. `mixed` means the selected images have different links.
// `onSave` gets the text on blur or Enter; when `live` is set it reports every change instead.
export default function SourceField({ id, value = '', mixed, onSave, live, error: serverError }) {
  const [text, setText] = useState(value);
  const [touched, setTouched] = useState(false);
  useEffect(() => { setText(value); setTouched(false); }, [value]);

  const invalid = !looksValid(text);
  const error = invalid && (touched || live) ? 'Use a web address, like https://pinterest.com/pin/123' : serverError;
  const href = !invalid && text.trim() ? (/^https?:/i.test(text.trim()) ? text.trim() : `https://${text.trim()}`) : null;

  const commit = () => {
    setTouched(true);
    if (!invalid && text.trim() !== value) onSave(text.trim());
  };

  return (
    <div className="field-control">
      <div className={`source-input${error ? ' has-error' : ''}`}>
        <LinkSimple size={15} aria-hidden />
        <input
          id={id}
          type="url"
          inputMode="url"
          autoComplete="off"
          value={text}
          placeholder={mixed ? 'Different links on each image' : 'https://'}
          aria-invalid={!!error}
          aria-describedby={error ? `${id}-error` : undefined}
          onChange={(e) => { setText(e.target.value); if (live) onSave(e.target.value, looksValid(e.target.value)); }}
          onBlur={live ? () => setTouched(true) : commit}
          onKeyDown={(e) => { if (e.key === 'Enter' && !live) { e.preventDefault(); commit(); } }}
        />
        {href && (
          <a className="icon-link" href={href} target="_blank" rel="noopener noreferrer" aria-label="Open source link in a new tab">
            <ArrowSquareOut size={15} />
          </a>
        )}
      </div>
      {error && <p className="field-error" id={`${id}-error`}>{error}</p>}
    </div>
  );
}
