import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Search, X } from 'lucide-react';
import { getTopModalZIndex } from './AppModal';

interface SelectOptionItem {
  value: string;
  label: string;
  disabled: boolean;
  group?: string;
}

interface ActiveSelectState {
  element: HTMLSelectElement;
  options: SelectOptionItem[];
  currentValue: string;
  rect: {
    top: number;
    left: number;
    width: number;
    openUp: boolean;
  };
  zIndex: number;
}

const MIN_OPTIONS_FOR_AUTOSEARCH = 6; // Berlaku untuk semua dropdown dengan > 5 pilihan

function extractOptions(select: HTMLSelectElement): SelectOptionItem[] {
  const result: SelectOptionItem[] = [];
  const children = Array.from(select.children);
  for (const child of children) {
    if (child.tagName === 'OPTGROUP') {
      const grp = child as HTMLOptGroupElement;
      const grpLabel = grp.label || '';
      for (const opt of Array.from(grp.children)) {
        if (opt.tagName === 'OPTION') {
          const o = opt as HTMLOptionElement;
          result.push({
            value: o.value,
            label: (o.textContent || o.label || o.value).trim(),
            disabled: o.disabled || grp.disabled,
            group: grpLabel,
          });
        }
      }
    } else if (child.tagName === 'OPTION') {
      const o = child as HTMLOptionElement;
      result.push({
        value: o.value,
        label: (o.textContent || o.label || o.value).trim(),
        disabled: o.disabled,
      });
    }
  }
  return result;
}

function computeMenuRect(el: HTMLElement) {
  const rect = el.getBoundingClientRect();
  const spaceBelow = window.innerHeight - rect.bottom;
  const openUp = spaceBelow < 250 && rect.top > spaceBelow;
  const width = Math.min(Math.max(rect.width, 230), window.innerWidth - 16);
  const maxLeft = Math.max(8, window.innerWidth - width - 8);
  return {
    top: openUp ? rect.top - 4 : rect.bottom + 4,
    left: Math.min(Math.max(8, rect.left), maxLeft),
    width,
    openUp,
  };
}

function shouldInterceptSelect(el: EventTarget | null): HTMLSelectElement | null {
  if (!(el instanceof HTMLSelectElement)) return null;
  if (el.disabled || el.multiple) return null;
  if (el.size > 1) return null;
  if (el.dataset.nativeSelect === 'true') return null;
  if (el.options.length < MIN_OPTIONS_FOR_AUTOSEARCH) return null;
  return el;
}

function setReactSelectValue(select: HTMLSelectElement, nextValue: string) {
  const valueSetter = Object.getOwnPropertyDescriptor(
    window.HTMLSelectElement.prototype,
    'value'
  )?.set;
  if (valueSetter) {
    valueSetter.call(select, nextValue);
  } else {
    select.value = nextValue;
  }
  select.dispatchEvent(new Event('input', { bubbles: true }));
  select.dispatchEvent(new Event('change', { bubbles: true }));
}

/**
 * GlobalAutoSearchSelect
 * Otomatis meningkatkan SELURUH elemen <select> di aplikasi yang memiliki > 5 opsi
 * menjadi dropdown AutoSearch (bisa langsung diketik untuk mencari) yang dirender
 * lewat portal di atas semua pop-up modal.
 */
export const GlobalAutoSearchSelect: React.FC = () => {
  const [active, setActive] = useState<ActiveSelectState | null>(null);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);

  const menuRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const activeElementRef = useRef<HTMLSelectElement | null>(null);
  activeElementRef.current = active?.element ?? null;

  const openForSelect = (select: HTMLSelectElement) => {
    const opts = extractOptions(select);
    if (opts.length < MIN_OPTIONS_FOR_AUTOSEARCH) return;
    const currentValue = select.value;
    const initialIdx = Math.max(
      0,
      opts.findIndex((o) => o.value === currentValue && !o.disabled)
    );
    setQuery('');
    setHighlightIdx(initialIdx);
    setActive({
      element: select,
      options: opts,
      currentValue,
      rect: computeMenuRect(select),
      zIndex: Math.max(960, getTopModalZIndex() + 60),
    });
    window.setTimeout(() => {
      searchInputRef.current?.focus();
    }, 15);
  };

  useEffect(() => {
    const handleMouseDown = (e: MouseEvent) => {
      if (e.button !== 0) return;
      const select = shouldInterceptSelect(e.target);
      if (!select) return;
      e.preventDefault();
      if (activeElementRef.current === select) {
        setActive(null);
        return;
      }
      select.focus();
      openForSelect(select);
    };

    const handleKeyDown = (e: KeyboardEvent) => {
      const select = shouldInterceptSelect(e.target);
      if (!select) return;
      if (
        e.key === ' ' ||
        e.key === 'Enter' ||
        e.key === 'ArrowDown' ||
        e.key === 'ArrowUp'
      ) {
        e.preventDefault();
        openForSelect(select);
      }
    };

    document.addEventListener('mousedown', handleMouseDown, true);
    document.addEventListener('keydown', handleKeyDown, true);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown, true);
      document.removeEventListener('keydown', handleKeyDown, true);
    };
  }, []);

  useEffect(() => {
    if (!active) return;

    const handleOutsideClick = (e: MouseEvent) => {
      const target = e.target as Node;
      if (menuRef.current?.contains(target)) return;
      if (active.element.contains(target)) return;
      setActive(null);
    };

    const handleGlobalEscape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        const el = active.element;
        setActive(null);
        el.focus();
      }
    };

    const handleReposition = (e?: Event) => {
      if (e?.target && menuRef.current?.contains(e.target as Node)) return;
      if (!document.body.contains(active.element)) {
        setActive(null);
        return;
      }
      setActive((prev) =>
        prev
          ? {
              ...prev,
              rect: computeMenuRect(prev.element),
              zIndex: Math.max(960, getTopModalZIndex() + 60),
            }
          : null
      );
    };

    document.addEventListener('mousedown', handleOutsideClick, true);
    window.addEventListener('keydown', handleGlobalEscape, true);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutsideClick, true);
      window.removeEventListener('keydown', handleGlobalEscape, true);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [active]);

  const filteredOptions = useMemo(() => {
    if (!active) return [];
    const q = query.trim().toLowerCase();
    if (!q) return active.options;
    return active.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [active, query]);

  useEffect(() => {
    if (highlightIdx >= filteredOptions.length) {
      setHighlightIdx(Math.max(0, filteredOptions.length - 1));
    }
  }, [filteredOptions.length, highlightIdx]);

  const commitOption = (opt: SelectOptionItem) => {
    if (!active || opt.disabled) return;
    const select = active.element;
    setActive(null);
    if (select.value !== opt.value) {
      setReactSelectValue(select, opt.value);
    }
    select.focus();
  };

  if (!active || typeof document === 'undefined') return null;

  let lastGroup: string | undefined;

  return createPortal(
    <div
      ref={menuRef}
      role="listbox"
      className="ufb-dropdown-in fixed rounded-xl border shadow-2xl overflow-hidden"
      style={{
        zIndex: active.zIndex,
        top: active.rect.openUp ? undefined : active.rect.top,
        bottom: active.rect.openUp ? window.innerHeight - active.rect.top : undefined,
        left: active.rect.left,
        width: active.rect.width,
        backgroundColor: 'var(--bg-popover, var(--bg-surface))',
        borderColor: 'var(--border-strong, var(--border-subtle))',
      }}
    >
      <div
        className="p-2 border-b flex items-center gap-2"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
        }}
      >
        <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
        <input
          ref={searchInputRef}
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            setHighlightIdx(0);
          }}
          onKeyDown={(e) => {
            if (e.key === 'ArrowDown') {
              e.preventDefault();
              setHighlightIdx((prev) =>
                filteredOptions.length === 0 ? 0 : (prev + 1) % filteredOptions.length
              );
            } else if (e.key === 'ArrowUp') {
              e.preventDefault();
              setHighlightIdx((prev) =>
                filteredOptions.length === 0
                  ? 0
                  : (prev - 1 + filteredOptions.length) % filteredOptions.length
              );
            } else if (e.key === 'Enter') {
              e.preventDefault();
              const target = filteredOptions[highlightIdx];
              if (target && !target.disabled) commitOption(target);
            } else if (e.key === 'Escape') {
              e.preventDefault();
              e.stopPropagation();
              const el = active.element;
              setActive(null);
              el.focus();
            }
          }}
          placeholder="Ketik untuk mencari opsi..."
          className="w-full bg-transparent text-xs outline-none"
          style={{ color: 'var(--text-primary)' }}
        />
        {query && (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              searchInputRef.current?.focus();
            }}
            className="p-0.5 rounded hover:opacity-75 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Hapus pencarian"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        )}
      </div>

      <div
        className="px-2.5 py-1 border-b flex items-center justify-between text-[10px] font-semibold"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-popover, var(--bg-surface))',
          color: 'var(--text-muted)',
        }}
      >
        <span>{query ? `Hasil "${query}"` : 'Pilih atau ketik kata kunci'}</span>
        <span className="tabular-nums">{filteredOptions.length} opsi</span>
      </div>

      <div className="max-h-60 overflow-y-auto py-1">
        {filteredOptions.length === 0 ? (
          <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Tidak ada pilihan yang cocok.
          </div>
        ) : (
          filteredOptions.map((opt, idx) => {
            const selected = opt.value === active.currentValue;
            const highlighted = idx === highlightIdx;
            const showGroupHeader = Boolean(opt.group && opt.group !== lastGroup);
            lastGroup = opt.group;
            return (
              <React.Fragment key={`${opt.value}-${idx}`}>
                {showGroupHeader && (
                  <div
                    className="px-2.5 pt-2 pb-1 text-[10px] font-bold uppercase tracking-wider"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    {opt.group}
                  </div>
                )}
                <button
                  type="button"
                  role="option"
                  disabled={opt.disabled}
                  aria-selected={selected}
                  onMouseDown={(e) => {
                    e.preventDefault();
                    commitOption(opt);
                  }}
                  onMouseEnter={() => setHighlightIdx(idx)}
                  className={`w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 transition-colors duration-75 ${
                    opt.disabled ? 'opacity-45 cursor-not-allowed' : 'cursor-pointer'
                  }`}
                  style={{
                    backgroundColor: selected
                      ? 'var(--accent-soft)'
                      : highlighted
                        ? 'var(--bg-surface-muted)'
                        : 'transparent',
                    color: selected ? 'var(--accent-primary)' : 'var(--text-primary)',
                  }}
                >
                  <span className={`truncate flex-1 ${selected ? 'font-bold' : 'font-medium'}`}>
                    {opt.label}
                  </span>
                  {selected && (
                    <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  )}
                </button>
              </React.Fragment>
            );
          })
        )}
      </div>
    </div>,
    document.body
  );
};
