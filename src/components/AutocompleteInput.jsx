import { useEffect, useMemo, useRef, useState } from 'react';

export default function AutocompleteInput({
  id,
  value,
  onChange,
  options = [],
  placeholder = '',
  disabled = false,
  className = '',
  inputRef = null,
}) {
  const [open, setOpen] = useState(false);
  const wrapperRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const filtered = useMemo(() => {
    const q = String(value || '').trim().toLocaleLowerCase('tr-TR');
    if (!q) return options.slice(0, 30);
    return options
      .filter((opt) => String(opt).toLocaleLowerCase('tr-TR').includes(q))
      .slice(0, 30);
  }, [options, value]);

  return (
    <div ref={wrapperRef} className="relative">
      <input
        ref={inputRef}
        id={id}
        type="text"
        autoComplete="off"
        disabled={disabled}
        value={value}
        placeholder={placeholder}
        onFocus={() => {
          if (!disabled) setOpen(true);
        }}
        onChange={(e) => {
          onChange(e.target.value);
          if (!disabled) setOpen(true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Escape') setOpen(false);
        }}
        className={className}
      />

      {open && !disabled && filtered.length > 0 && (
        <div className="absolute left-0 right-0 z-50 mt-1 max-h-52 overflow-y-auto rounded-xl border border-slate-200 bg-white shadow-lg divide-y divide-slate-100">
          {filtered.map((opt) => (
            <button
              key={opt}
              type="button"
              onMouseDown={(e) => {
                e.preventDefault();
                onChange(opt);
                setOpen(false);
              }}
              className="w-full text-left px-3 py-2 text-xs sm:text-sm text-slate-700 hover:bg-teal-50 hover:text-teal-900 transition truncate"
            >
              {opt}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
