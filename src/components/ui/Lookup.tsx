import { useState } from 'react';
import { matchesLookup, lookupKey, type LookupItem } from '../../lib/adminOperations';
import { X } from 'lucide-react';
export function Lookup({
  label,
  placeholder,
  items,
  value,
  onChoose
}: {
  label: string;
  placeholder: string;
  items: LookupItem[];
  value?: LookupItem;
  onChoose: (item?: LookupItem) => void;
}) {
  const [query, setQuery] = useState('');
  const [open, setOpen] = useState(false);
  const options = matchesLookup(items, query).slice(0, 30);
  const choose = (item?: LookupItem) => {
    setQuery('');
    setOpen(false);
    onChoose(item);
  };
  return (
    <div
      className="relative min-w-0"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setOpen(false);
          setQuery('');
        }
      }}
      onKeyDown={(e) => {
        if (e.key === 'Escape') {
          setOpen(false);
          setQuery('');
          e.currentTarget.querySelector('input')?.focus();
        }
        if (e.key === 'Enter' && e.target instanceof HTMLInputElement && options.length === 1) {
          e.preventDefault();
          choose(options[0]);
        }
      }}
    >
      <span className="field-label">{label}</span>
      {value ? (
        <div className="input flex items-center justify-between gap-2">
          <span className="truncate" title={value.hint}>
            {value.name}
          </span>
          <button type="button" aria-label={'Bỏ lọc ' + label} onClick={() => choose()}>
            <X size={16} />
          </button>
        </div>
      ) : (
        <input
          className="input"
          type="search"
          aria-label={label}
          autoComplete="off"
          value={query}
          placeholder={placeholder}
          onFocus={() => setOpen(true)}
          onClick={() => setOpen(true)}
          onChange={(e) => {
            setOpen(true);
            setQuery(e.target.value);
          }}
        />
      )}
      {open && !value && (
        <div className="absolute inset-x-0 top-full z-30 mt-1 max-h-60 overflow-auto rounded-lg border border-border bg-panel p-1 shadow-lg">
          {options.map((item) => (
            <button
              key={lookupKey(item.type, item.id)}
              type="button"
              className="block w-full rounded px-3 py-2 text-left text-sm hover:bg-panel-2 focus:bg-panel-2"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => choose(item)}
            >
              <strong>{item.name}</strong>
              <span className="block break-words text-xs text-ink-muted">{item.hint}</span>
            </button>
          ))}
          {!options.length && (
            <p className="p-2 text-sm text-ink-muted">Không có kết quả trong danh mục hiện tại.</p>
          )}
        </div>
      )}
    </div>
  );
}
