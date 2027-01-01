import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  ChevronDown,
  RotateCcw,
  Search,
  SlidersHorizontal,
  UsersRound,
  X,
} from 'lucide-react';
import { useKelompokFilter } from '../contexts/KelompokFilterContext';
import {
  KELOMPOK_FILTER_ALL,
  KELOMPOK_FILTER_MY_PJ,
  KELOMPOK_FILTER_UNASSIGNED,
  getKelompokFilterLabel,
} from '../utils/kelompokHelpers';
import { formatNumberId } from '../utils/formatters';
import { getTopModalZIndex, useModalStack } from './AppModal';
import type { SortDirection } from './DataTableControls';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
  group?: string;
}

export interface SegmentedFilterField {
  type: 'segmented';
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** Tampilkan langsung di baris utama (inline) atau di dalam modal Filter */
  placement?: 'inline' | 'popover';
  /** Sembunyikan field ini secara kondisional */
  hidden?: boolean;
}

export interface SwitchFilterField {
  type: 'switch';
  id: string;
  label: string;
  description?: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
  placement?: 'inline' | 'popover';
  hidden?: boolean;
}

export interface SelectFilterField {
  type: 'select';
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  placement?: 'inline' | 'popover';
  hidden?: boolean;
  minWidthClass?: string;
}

export interface MultiSelectFilterField {
  type: 'multiselect';
  id: string;
  label: string;
  values: string[];
  options: FilterOption[];
  onChange: (values: string[]) => void;
  placeholder?: string;
  searchable?: boolean;
  placement?: 'popover';
  hidden?: boolean;
}

export type UnifiedFilterField =
  | SegmentedFilterField
  | SwitchFilterField
  | SelectFilterField
  | MultiSelectFilterField;

export interface UnifiedSortConfig {
  options: { value: string; label: string }[];
  sortKey: string;
  sortDir: SortDirection;
  onChangeKey: (key: string) => void;
  onToggleDir?: () => void;
}

export interface UnifiedFilterBarProps {
  /** Pencarian teks langsung (opsional) */
  searchValue?: string;
  onSearchChange?: (value: string) => void;
  searchPlaceholder?: string;

  /** Daftar field filter (otomatis dipisah antara inline & modal Filter sesuai `placement`) */
  fields?: UnifiedFilterField[];

  /** Tampilkan selector Kelompok Dai (PJ Dai) terintegrasi di baris yang sama */
  enableKelompokFilter?: boolean;

  /** Opsi sort cepat terintegrasi di baris yang sama (sinkron dengan sort tabel) */
  sort?: UnifiedSortConfig;

  /** Slot tambahan di sisi kiri sebelum search atau kanan sebelum count (mis. pemilih bulan/periode) */
  leadingSlot?: React.ReactNode;
  trailingSlot?: React.ReactNode;

  /** Ringkasan jumlah hasil (tampil rapi tabular-nums) */
  resultCount?: number;
  totalCount?: number;
  resultLabel?: string;

  /** Dipanggil saat tombol Reset Semua diklik (selain mereset kelompok jika resetKelompokOnReset true) */
  onResetAll?: () => void;
  resetKelompokOnReset?: boolean;

  /** Class tambahan untuk wrapper luar */
  className?: string;
}

function isFieldActive(field: UnifiedFilterField): boolean {
  if (field.hidden) return false;
  switch (field.type) {
    case 'segmented':
      return field.value !== (field.defaultValue ?? field.options[0]?.value ?? 'ALL');
    case 'switch':
      return field.checked;
    case 'select':
      return field.value !== (field.defaultValue ?? field.options[0]?.value ?? 'ALL');
    case 'multiselect':
      return field.values.length > 0;
  }
}

function getFieldActiveText(field: UnifiedFilterField): string {
  switch (field.type) {
    case 'segmented':
    case 'select': {
      const found = field.options.find((o) => o.value === field.value);
      return found ? found.label : field.value;
    }
    case 'switch':
      return 'Aktif';
    case 'multiselect': {
      if (field.values.length === 0) return '';
      const labels = field.values.map(
        (v) => field.options.find((o) => o.value === v)?.label || v
      );
      if (labels.length <= 2) return labels.join(', ');
      return `${labels.slice(0, 2).join(', ')} +${labels.length - 2}`;
    }
  }
}

function clearField(field: UnifiedFilterField) {
  switch (field.type) {
    case 'segmented':
      field.onChange(field.defaultValue ?? field.options[0]?.value ?? 'ALL');
      break;
    case 'switch':
      field.onChange(false);
      break;
    case 'select':
      field.onChange(field.defaultValue ?? field.options[0]?.value ?? 'ALL');
      break;
    case 'multiselect':
      field.onChange([]);
      break;
  }
}

/* ============================================================================
   SEARCHABLE AUTOCOMPLETE DROPDOWN (Bisa diketik langsung, pilihan muncul di bawah)
   ============================================================================ */
export interface SearchableSelectDropdownProps {
  id?: string;
  ariaLabel: string;
  value: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  placeholder?: string;
  isActive?: boolean;
  leadingIcon?: React.ReactNode;
  className?: string;
  maxMenuHeight?: number;
}

export const SearchableSelectDropdown: React.FC<SearchableSelectDropdownProps> = ({
  id,
  ariaLabel,
  value,
  options,
  onChange,
  placeholder = 'Ketik untuk mencari...',
  isActive = false,
  leadingIcon,
  className = 'w-full',
  maxMenuHeight = 250,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
    maxListHeight: number;
  } | null>(null);

  const containerRef = useRef<HTMLDivElement | null>(null);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);

  const selectedOption = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const selectedLabel = useMemo(() => {
    if (!selectedOption) return value;
    return typeof selectedOption.count === 'number'
      ? `${selectedOption.label} (${formatNumberId(selectedOption.count)})`
      : selectedOption.label;
  }, [selectedOption, value]);

  const filteredOptions = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    return options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) ||
        opt.value.toLowerCase().includes(q) ||
        (opt.group && opt.group.toLowerCase().includes(q))
    );
  }, [options, query]);

  const updatePosition = () => {
    const el = containerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportMargin = 20;
    const chromeHeight = 38;
    const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
    const spaceAbove = rect.top - viewportMargin;
    const openUp = spaceBelow < 180 && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    const cappedMax = Math.min(maxMenuHeight, 224);
    const maxListHeight = Math.max(112, Math.min(cappedMax, Math.floor(availableSpace - chromeHeight)));
    const minWidth = Math.max(rect.width, 220);
    const maxLeft = Math.max(8, window.innerWidth - minWidth - 8);
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), maxLeft),
      width: Math.min(minWidth, window.innerWidth - 16),
      openUp,
      maxListHeight,
    });
  };

  useEffect(() => {
    if (!open) {
      setQuery('');
      return;
    }
    updatePosition();
    const idx = filteredOptions.findIndex((o) => o.value === value);
    setHighlightIdx(idx >= 0 ? idx : 0);

    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        containerRef.current &&
        !containerRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleReposition = () => updatePosition();

    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [open]);

  useEffect(() => {
    if (highlightIdx >= filteredOptions.length) {
      setHighlightIdx(Math.max(0, filteredOptions.length - 1));
    }
  }, [filteredOptions.length, highlightIdx]);

  const commitSelect = (opt: FilterOption) => {
    onChange(opt.value);
    setQuery('');
    setOpen(false);
    inputRef.current?.blur();
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (!open && (e.key === 'ArrowDown' || e.key === 'ArrowUp' || e.key === 'Enter')) {
      e.preventDefault();
      setOpen(true);
      return;
    }
    if (!open) return;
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
      if (target) commitSelect(target);
    } else if (e.key === 'Escape') {
      e.preventDefault();
      e.stopPropagation();
      setOpen(false);
      inputRef.current?.blur();
    }
  };

  // Group rendering helper (preserves order while showing group headers when present)
  let lastGroup: string | undefined;

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      <div
        className="flex h-9 items-center rounded-lg border px-2 transition-colors duration-150"
        style={{
          backgroundColor: isActive ? 'var(--accent-soft)' : 'var(--bg-surface)',
          borderColor: open || isActive ? 'var(--accent-primary)' : 'var(--border-subtle)',
        }}
      >
        {leadingIcon && <span className="shrink-0 mr-1.5 flex items-center">{leadingIcon}</span>}
        <input
          ref={inputRef}
          id={id}
          type="text"
          role="combobox"
          aria-label={ariaLabel}
          aria-expanded={open}
          aria-autocomplete="list"
          value={open ? query : selectedLabel}
          placeholder={open ? selectedLabel || placeholder : placeholder}
          onFocus={() => {
            setQuery('');
            setOpen(true);
          }}
          onClick={() => {
            if (!open) {
              setQuery('');
              setOpen(true);
            }
          }}
          onChange={(e) => {
            setQuery(e.target.value);
            if (!open) setOpen(true);
            setHighlightIdx(0);
          }}
          onKeyDown={handleKeyDown}
          className="bg-transparent text-xs font-semibold outline-none w-full min-w-0 truncate cursor-text"
          style={{ color: 'var(--text-primary)' }}
        />
        {open && query ? (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              setQuery('');
              inputRef.current?.focus();
            }}
            className="p-0.5 shrink-0 cursor-pointer hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Hapus ketikan"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        ) : (
          <button
            type="button"
            tabIndex={-1}
            onMouseDown={(e) => {
              e.preventDefault();
              if (open) {
                setOpen(false);
                inputRef.current?.blur();
              } else {
                setQuery('');
                setOpen(true);
                inputRef.current?.focus();
              }
            }}
            className="p-0.5 shrink-0 cursor-pointer"
            style={{ color: 'var(--text-muted)' }}
            aria-label="Buka daftar pilihan"
          >
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            />
          </button>
        )}
      </div>

      {open &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            role="listbox"
            className="ufb-dropdown-in fixed rounded-xl border shadow-2xl overflow-hidden"
            style={{
              zIndex: Math.max(950, getTopModalZIndex() + 50),
              top: menuPos.openUp ? undefined : menuPos.top,
              bottom: menuPos.openUp ? window.innerHeight - menuPos.top : undefined,
              left: menuPos.left,
              width: menuPos.width,
              backgroundColor: 'var(--bg-popover, var(--bg-surface))',
              borderColor: 'var(--border-strong, var(--border-subtle))',
              transformOrigin: menuPos.openUp ? 'bottom center' : 'top center',
            }}
          >
            <div
              className="px-2.5 py-1.5 border-b flex items-center justify-between text-[10px] font-semibold"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--text-muted)',
              }}
            >
              <span>{query ? `Hasil "${query}"` : 'Ketik untuk menyaring pilihan'}</span>
              <span className="tabular-nums">{formatNumberId(filteredOptions.length)} opsi</span>
            </div>
            <div
              className="overflow-y-auto overscroll-contain py-1"
              style={{ maxHeight: `${menuPos.maxListHeight}px` }}
            >
              {filteredOptions.length === 0 ? (
                <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tidak ada pilihan yang cocok.
                </div>
              ) : (
                filteredOptions.map((opt, idx) => {
                  const selected = opt.value === value;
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
                        aria-selected={selected}
                        onMouseDown={(e) => {
                          e.preventDefault();
                          commitSelect(opt);
                        }}
                        onMouseEnter={() => setHighlightIdx(idx)}
                        className="w-full px-2.5 py-1.5 text-left text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors duration-75"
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
                        <span className="flex items-center gap-1.5 shrink-0">
                          {typeof opt.count === 'number' && (
                            <span
                              className="text-[10px] tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {formatNumberId(opt.count)}
                            </span>
                          )}
                          {selected && (
                            <Check className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                          )}
                        </span>
                      </button>
                    </React.Fragment>
                  );
                })
              )}
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

/* ============================================================================
   MULTI-SELECT CHECKBOX DROPDOWN (Ringkas, Bisa Centang Banyak Opsi + Pencarian)
   ============================================================================ */
const MultiSelectDropdownControl: React.FC<{
  field: MultiSelectFilterField;
  isOpen: boolean;
  onToggleOpen: () => void;
  onClose: () => void;
}> = ({ field, isOpen, onToggleOpen, onClose }) => {
  const [innerQuery, setInnerQuery] = useState('');
  const [panelPos, setPanelPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
    maxListHeight: number;
  } | null>(null);
  const wrapperRef = useRef<HTMLDivElement | null>(null);
  const panelRef = useRef<HTMLDivElement | null>(null);
  const searchInputRef = useRef<HTMLInputElement | null>(null);
  const showSearch = field.searchable ?? field.options.length > 5;

  const updatePanelPos = () => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportMargin = 20;
    const chromeHeight = showSearch ? 84 : 36;
    const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
    const spaceAbove = rect.top - viewportMargin;
    const openUp = spaceBelow < 190 && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    // Maksimal 5-7 opsi (~30-32px per baris -> 212px) dan selalu menjaga jarak aman dari tepi layar
    const maxListHeight = Math.max(112, Math.min(212, Math.floor(availableSpace - chromeHeight)));
    const width = Math.max(rect.width, 240);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    setPanelPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), maxLeft),
      width: Math.min(width, window.innerWidth - 16),
      openUp,
      maxListHeight,
    });
  };

  useEffect(() => {
    if (!isOpen) {
      setInnerQuery('');
      return;
    }
    updatePanelPos();
    const timer = window.setTimeout(() => searchInputRef.current?.focus(), 40);
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(target) &&
        panelRef.current &&
        !panelRef.current.contains(target)
      ) {
        onClose();
      }
    };
    const handleReposition = () => updatePanelPos();
    document.addEventListener('mousedown', handlePointerDown);
    window.addEventListener('resize', handleReposition);
    window.addEventListener('scroll', handleReposition, true);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('mousedown', handlePointerDown);
      window.removeEventListener('resize', handleReposition);
      window.removeEventListener('scroll', handleReposition, true);
    };
  }, [isOpen, onClose]);

  const filteredOptions = useMemo(() => {
    const q = innerQuery.trim().toLowerCase();
    if (!q) return field.options;
    return field.options.filter(
      (opt) =>
        opt.label.toLowerCase().includes(q) || opt.value.toLowerCase().includes(q)
    );
  }, [field.options, innerQuery]);

  const selectedSet = useMemo(() => new Set(field.values), [field.values]);

  const toggleValue = (val: string) => {
    if (selectedSet.has(val)) {
      field.onChange(field.values.filter((x) => x !== val));
    } else {
      field.onChange([...field.values, val]);
    }
  };

  const selectAllFiltered = () => {
    const merged = new Set(field.values);
    filteredOptions.forEach((opt) => merged.add(opt.value));
    field.onChange(Array.from(merged));
  };

  const summaryText = useMemo(() => {
    if (field.values.length === 0) {
      return field.placeholder || `Semua (${formatNumberId(field.options.length)} opsi)`;
    }
    const labels = field.values.map(
      (v) => field.options.find((o) => o.value === v)?.label || v
    );
    if (labels.length <= 2) return labels.join(', ');
    return `${labels.slice(0, 2).join(', ')} (+${labels.length - 2})`;
  }, [field.values, field.options, field.placeholder]);

  const active = field.values.length > 0;

  return (
    <div ref={wrapperRef} className="relative space-y-1.5">
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-bold tracking-wide truncate"
          style={{ color: 'var(--text-secondary)' }}
        >
          {field.label.replace(/\s*\(Pilihan Ganda\)/i, '')}
        </span>
        {active && (
          <button
            type="button"
            onClick={() => field.onChange([])}
            className="text-[11px] font-semibold cursor-pointer hover:underline shrink-0"
            style={{ color: 'var(--accent-primary)' }}
          >
            Hapus ({field.values.length})
          </button>
        )}
      </div>

      {/* Dropdown Trigger */}
      <button
        type="button"
        onClick={onToggleOpen}
        aria-expanded={isOpen}
        className="w-full h-9 rounded-lg border px-2.5 text-xs font-medium flex items-center justify-between gap-2 cursor-pointer transition-all duration-150 text-left"
        style={{
          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
          borderColor: isOpen || active ? 'var(--accent-primary)' : 'var(--border-subtle)',
          color: active ? 'var(--text-primary)' : 'var(--text-secondary)',
        }}
      >
        <span className="truncate flex-1">{summaryText}</span>
        <div className="flex items-center gap-1.5 shrink-0">
          {active && (
            <span
              className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-md text-[10px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--accent-primary)',
                color: 'var(--accent-on-primary, #ffffff)',
              }}
            >
              {field.values.length}
            </span>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${isOpen ? 'rotate-180' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          />
        </div>
      </button>

      {/* Dropdown Checklist Panel (Portaled above modals) */}
      {isOpen &&
        panelPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={panelRef}
            className="ufb-dropdown-in fixed rounded-xl border shadow-2xl overflow-hidden"
            style={{
              zIndex: Math.max(950, getTopModalZIndex() + 50),
              top: panelPos.openUp ? undefined : panelPos.top,
              bottom: panelPos.openUp ? window.innerHeight - panelPos.top : undefined,
              left: panelPos.left,
              width: panelPos.width,
              backgroundColor: 'var(--bg-popover, var(--bg-surface))',
              borderColor: 'var(--border-strong, var(--border-subtle))',
              transformOrigin: panelPos.openUp ? 'bottom center' : 'top center',
            }}
          >
          {showSearch && (
            <div className="p-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  ref={searchInputRef}
                  type="text"
                  value={innerQuery}
                  onChange={(e) => setInnerQuery(e.target.value)}
                  placeholder={`Cari ${field.label.replace(/\s*\(Pilihan Ganda\)/i, '').toLowerCase()}...`}
                  className="input-field !min-h-0 h-8 w-full pl-8 pr-7 py-1 text-xs"
                />
                {innerQuery && (
                  <button
                    type="button"
                    onClick={() => setInnerQuery('')}
                    className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="Hapus pencarian"
                  >
                    <X className="h-3 w-3" />
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Quick Select / Clear Row */}
          <div
            className="px-2.5 py-1.5 border-b flex items-center justify-between gap-2 text-[11px]"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {formatNumberId(field.values.length)} / {formatNumberId(field.options.length)} dipilih
            </span>
            <div className="flex items-center gap-2.5">
              {filteredOptions.length > 0 && filteredOptions.length <= 60 && (
                <button
                  type="button"
                  onClick={selectAllFiltered}
                  className="font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Pilih Semua
                </button>
              )}
              {field.values.length > 0 && (
                <button
                  type="button"
                  onClick={() => field.onChange([])}
                  className="font-semibold cursor-pointer hover:underline"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Kosongkan
                </button>
              )}
            </div>
          </div>

          {/* Scrollable Checkbox List */}
          <div
            className="overflow-y-auto overscroll-contain py-1"
            style={{ maxHeight: `${panelPos.maxListHeight}px` }}
            role="listbox"
            aria-multiselectable="true"
          >
            {filteredOptions.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Tidak ada opsi yang cocok.
              </div>
            ) : (
              filteredOptions.map((opt) => {
                const checked = selectedSet.has(opt.value);
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggleValue(opt.value)}
                    className="w-full px-2.5 py-1.5 text-left text-xs flex items-center gap-2.5 cursor-pointer transition-colors duration-100"
                    style={{
                      backgroundColor: checked ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span
                      className="inline-flex h-4 w-4 items-center justify-center rounded border shrink-0 transition-colors duration-150"
                      style={{
                        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong, var(--border-subtle))',
                        backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface)',
                        color: 'var(--accent-on-primary, #ffffff)',
                      }}
                    >
                      {checked && <Check className="h-3 w-3 stroke-[3]" />}
                    </span>
                    <span className={`truncate flex-1 ${checked ? 'font-semibold' : 'font-medium'}`}>
                      {opt.label}
                    </span>
                    {typeof opt.count === 'number' && (
                      <span
                        className="text-[10px] tabular-nums shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatNumberId(opt.count)}
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>,
          document.body
        )}
    </div>
  );
};

/* ============================================================================
   UNIFIED SINGLE-ROW FILTER BAR + CENTERED MODAL
   ============================================================================ */
export const UnifiedFilterBar: React.FC<UnifiedFilterBarProps> = ({
  searchValue,
  onSearchChange,
  searchPlaceholder = 'Cari nama, ID, wilayah...',
  fields = [],
  enableKelompokFilter = false,
  sort,
  leadingSlot,
  trailingSlot,
  resultCount,
  totalCount,
  resultLabel = 'data',
  onResetAll,
  resetKelompokOnReset = false,
  className = '',
}) => {
  const kelompokCtx = useKelompokFilter();
  const [modalOpen, setModalOpen] = useState(false);
  const [openDropdownId, setOpenDropdownId] = useState<string | null>(null);
  const barRef = useRef<HTMLDivElement | null>(null);
  const prevSwapSigRef = useRef<string | null>(null);

  const visibleFields = useMemo(() => fields.filter((f) => !f.hidden), [fields]);
  const inlineFields = useMemo(
    () => visibleFields.filter((f) => f.placement === 'inline'),
    [visibleFields]
  );
  const modalFields = useMemo(
    () => visibleFields.filter((f) => f.placement !== 'inline'),
    [visibleFields]
  );

  const showKelompokInline = enableKelompokFilter && kelompokCtx.canUseKelompokFilter;

  const { zIndex: filterModalZ } = useModalStack(
    modalOpen && modalFields.length > 0,
    () => {
      if (openDropdownId) {
        setOpenDropdownId(null);
      } else {
        setModalOpen(false);
      }
    }
  );

  // Reset open dropdown saat modal ditutup
  useEffect(() => {
    if (!modalOpen) {
      setOpenDropdownId(null);
    }
  }, [modalOpen]);

  const activeModalFields = useMemo(
    () => modalFields.filter(isFieldActive),
    [modalFields]
  );
  const activeInlineFields = useMemo(
    () => inlineFields.filter(isFieldActive),
    [inlineFields]
  );

  const hasSearch = Boolean(searchValue && searchValue.trim().length > 0);
  const hasKelompokActive = showKelompokInline && kelompokCtx.isKelompokFiltered;
  const totalActiveFilters =
    activeModalFields.length +
    activeInlineFields.length +
    (hasKelompokActive ? 1 : 0);
  const hasAnyResettable = totalActiveFilters > 0 || hasSearch;

  const handleResetEverything = () => {
    if (onSearchChange && searchValue) onSearchChange('');
    visibleFields.forEach((f) => {
      if (isFieldActive(f)) clearField(f);
    });
    if (resetKelompokOnReset && hasKelompokActive) {
      kelompokCtx.setActiveKelompokFilter(KELOMPOK_FILTER_ALL);
    }
    onResetAll?.();
  };

  const myPjIdSet = useMemo(
    () => new Set(kelompokCtx.myPjKelompoks.map((k) => k.id)),
    [kelompokCtx.myPjKelompoks]
  );
  const otherKelompoks = useMemo(
    () => kelompokCtx.kelompokList.filter((k) => !myPjIdSet.has(k.id)),
    [kelompokCtx.kelompokList, myPjIdSet]
  );
  const myDefaultFilter =
    kelompokCtx.myPjKelompoks.length === 1
      ? kelompokCtx.myPjKelompoks[0].id
      : kelompokCtx.myPjKelompoks.length > 1
        ? KELOMPOK_FILTER_MY_PJ
        : KELOMPOK_FILTER_ALL;

  const activeTags = useMemo(() => {
    const tags: { id: string; label: string; valueText: string; onClear: () => void }[] = [];
    if (hasKelompokActive) {
      tags.push({
        id: '__kelompok__',
        label: 'Kelompok',
        valueText: getKelompokFilterLabel(
          kelompokCtx.activeKelompokFilter,
          kelompokCtx.kelompokList,
          kelompokCtx.myPjKelompoks
        ),
        onClear: () => kelompokCtx.setActiveKelompokFilter(KELOMPOK_FILTER_ALL),
      });
    }
    for (const f of [...activeInlineFields, ...activeModalFields]) {
      tags.push({
        id: f.id,
        label: f.label.replace(/\s*\(Pilihan Ganda\)/i, ''),
        valueText: getFieldActiveText(f),
        onClear: () => clearField(f),
      });
    }
    return tags;
  }, [hasKelompokActive, kelompokCtx, activeInlineFields, activeModalFields]);

  const nonMultiModalFields = useMemo(
    () => modalFields.filter((f) => f.type !== 'multiselect'),
    [modalFields]
  );
  const multiModalFields = useMemo(
    () => modalFields.filter((f): f is MultiSelectFilterField => f.type === 'multiselect'),
    [modalFields]
  );

  // Transisi halus saat filter, kelompok, atau urutan (sort) berubah di semua menu
  const filterSortSignature = useMemo(() => {
    const fieldSig = visibleFields
      .map((f) => {
        if (f.type === 'multiselect') return `${f.id}:${f.values.join(',')}`;
        if (f.type === 'switch') return `${f.id}:${f.checked ? '1' : '0'}`;
        return `${f.id}:${f.value}`;
      })
      .join('|');
    return `${kelompokCtx.activeKelompokFilter}||${sort?.sortKey || ''}:${sort?.sortDir || ''}||${fieldSig}`;
  }, [visibleFields, kelompokCtx.activeKelompokFilter, sort?.sortKey, sort?.sortDir]);

  useEffect(() => {
    if (prevSwapSigRef.current === null) {
      prevSwapSigRef.current = filterSortSignature;
      return;
    }
    if (prevSwapSigRef.current === filterSortSignature) return;
    prevSwapSigRef.current = filterSortSignature;

    const sibling = barRef.current?.nextElementSibling as HTMLElement | null;
    if (!sibling) return;
    sibling.classList.remove('sapadai-smooth-swap');
    // Force reflow agar animasi transisi selalu berjalan mulus pada setiap perubahan
    void sibling.offsetWidth;
    sibling.classList.add('sapadai-smooth-swap');
    const timer = window.setTimeout(() => {
      sibling.classList.remove('sapadai-smooth-swap');
    }, 240);
    return () => window.clearTimeout(timer);
  }, [filterSortSignature]);

  return (
    <div
      ref={barRef}
      className={`relative rounded-xl border transition-all duration-200 ${className}`}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Baris Utama Tunggal: Selalu sejajar 1 baris rapi di desktop */}
      <div className="px-2.5 py-2 flex flex-wrap lg:flex-nowrap items-center gap-1.5 min-w-0">
        {/* Optional Leading Slot (mis. pemilih bulan/periode) */}
        {leadingSlot && <div className="flex items-center gap-1.5 shrink-0">{leadingSlot}</div>}

        {/* Search Input (fleksibel agar elemen kanan tidak terdorong turun ke baris ke-2) */}
        {onSearchChange && (
          <div className="relative flex-1 min-w-[140px]">
            <Search
              className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="input-field !min-h-0 h-9 w-full pl-8 pr-7 py-1 text-xs transition-colors duration-150"
              aria-label={searchPlaceholder}
            />
            {hasSearch && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="Hapus pencarian"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Filter Utama 1: Kelompok Dai — Searchable Autocomplete (hanya nama kelompok) */}
        {showKelompokInline && (
          <div className="inline-flex items-center gap-1 shrink-0 min-w-0">
            <SearchableSelectDropdown
              ariaLabel="Filter Kelompok Dai"
              value={kelompokCtx.activeKelompokFilter}
              onChange={(v) => kelompokCtx.setActiveKelompokFilter(v)}
              isActive={hasKelompokActive}
              placeholder="Cari Kelompok..."
              className="w-[180px] xl:w-[220px]"
              leadingIcon={
                <UsersRound
                  className="h-3.5 w-3.5"
                  style={{
                    color: hasKelompokActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                />
              }
              options={[
                {
                  value: KELOMPOK_FILTER_ALL,
                  label: `Semua Kelompok (${formatNumberId(kelompokCtx.totalRoleScopedCount)})`,
                },
                ...(kelompokCtx.myPjKelompoks.length > 1
                  ? [
                      {
                        value: KELOMPOK_FILTER_MY_PJ,
                        label: `★ Semua Kelompok Saya (${kelompokCtx.myPjKelompoks.length} Klp)`,
                      },
                    ]
                  : []),
                ...(kelompokCtx.myPjKelompoks.length > 0
                  ? [
                      ...kelompokCtx.myPjKelompoks.map((klp) => ({
                        value: klp.id,
                        label: `★ ${klp.namaKelompok}`,
                        count: klp.memberIds.length,
                        group: 'Kelompok Saya',
                      })),
                      ...otherKelompoks.map((klp) => ({
                        value: klp.id,
                        label: klp.namaKelompok,
                        count: klp.memberIds.length,
                        group: 'Kelompok Dai Lainnya',
                      })),
                    ]
                  : kelompokCtx.kelompokList.map((klp) => ({
                      value: klp.id,
                      label: klp.namaKelompok,
                      count: klp.memberIds.length,
                    }))),
                { value: KELOMPOK_FILTER_UNASSIGNED, label: 'Belum Masuk Kelompok' },
              ]}
            />

            {kelompokCtx.myPjKelompoks.length > 0 &&
              kelompokCtx.activeKelompokFilter !== myDefaultFilter && (
                <button
                  type="button"
                  onClick={() => kelompokCtx.setActiveKelompokFilter(myDefaultFilter)}
                  className="h-9 rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap cursor-pointer hover:opacity-85 shrink-0 transition-colors"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                  title="Kembali ke daftar Dai kelompok saya"
                >
                  Kelompok Saya
                </button>
              )}
          </div>
        )}

        {/* Filter Utama 2 (Inline: Status Keaktifan / Toggle Ringkas) */}
        {inlineFields.map((field) => {
          if (field.type === 'segmented') {
            return (
              <div
                key={field.id}
                role="group"
                aria-label={field.label}
                className="inline-flex h-9 items-center rounded-lg border p-0.5 max-w-full overflow-x-auto"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {field.options.map((opt) => {
                  const active = field.value === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => field.onChange(opt.value)}
                      className="h-full px-2 rounded-md text-xs font-semibold transition-all duration-150 whitespace-nowrap cursor-pointer"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                        color: active ? 'var(--accent-on-primary, #ffffff)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                      {typeof opt.count === 'number' && (
                        <span className="ml-1 opacity-75 tabular-nums">({opt.count})</span>
                      )}
                    </button>
                  );
                })}
              </div>
            );
          }

          if (field.type === 'select') {
            const active = isFieldActive(field);
            return (
              <SearchableSelectDropdown
                key={field.id}
                ariaLabel={field.label}
                value={field.value}
                options={field.options}
                onChange={field.onChange}
                isActive={active}
                placeholder={field.placeholder || `Cari ${field.label.toLowerCase()}...`}
                className={`shrink-0 ${field.minWidthClass || 'w-[155px]'}`}
              />
            );
          }

          if (field.type === 'switch') {
            return (
              <button
                key={field.id}
                type="button"
                role="switch"
                aria-checked={field.checked}
                onClick={() => field.onChange(!field.checked)}
                className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-2 text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  backgroundColor: field.checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                  borderColor: field.checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: field.checked ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="relative inline-flex h-4 w-7 items-center rounded-full transition-colors duration-150 shrink-0"
                  style={{
                    backgroundColor: field.checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                      field.checked ? 'translate-x-3.5' : 'translate-x-0.5'
                    }`}
                  />
                </span>
                <span>{field.label}</span>
              </button>
            );
          }

          return null;
        })}

        {/* Tombol Filter Lanjutan (Membuka Pop-up Modal) */}
        {modalFields.length > 0 && (
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            aria-haspopup="dialog"
            aria-expanded={modalOpen}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0"
            style={{
              backgroundColor:
                modalOpen || activeModalFields.length > 0
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface-muted)',
              borderColor:
                modalOpen || activeModalFields.length > 0
                  ? 'var(--accent-primary)'
                  : 'var(--border-subtle)',
              color:
                modalOpen || activeModalFields.length > 0
                  ? 'var(--accent-on-primary, #ffffff)'
                  : 'var(--text-primary)',
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Filter</span>
            {activeModalFields.length > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold tabular-nums"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  color: 'var(--accent-on-primary, #ffffff)',
                }}
              >
                {activeModalFields.length}
              </span>
            )}
          </button>
        )}

        {/* Inline Sort Selector */}
        {sort && sort.options.length > 0 && (
          <div
            className="inline-flex h-9 items-center rounded-lg border shrink-0 overflow-hidden transition-colors duration-150"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="inline-flex items-center pl-2 pr-0.5 max-w-[130px] xl:max-w-[155px]">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <select
                aria-label="Urutkan data"
                value={sort.sortKey}
                onChange={(e) => sort.onChangeKey(e.target.value)}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer px-1 py-1 truncate w-full"
                style={{ color: 'var(--text-primary)' }}
              >
                {sort.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label.replace(/^Urut:\s*/i, '')}
                  </option>
                ))}
              </select>
            </div>
            {sort.onToggleDir && (
              <button
                type="button"
                onClick={sort.onToggleDir}
                className="px-2 h-full border-l inline-flex items-center justify-center cursor-pointer hover:opacity-80 transition-colors"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                }}
                title={
                  sort.sortDir === 'asc'
                    ? 'Urutan Naik (A-Z / Kecil-Besar)'
                    : 'Urutan Turun (Z-A / Besar-Kecil)'
                }
                aria-label="Balik arah urutan"
              >
                {sort.sortDir === 'asc' ? (
                  <ArrowUp className="h-3.5 w-3.5" />
                ) : (
                  <ArrowDown className="h-3.5 w-3.5" />
                )}
              </button>
            )}
          </div>
        )}

        {/* Optional Trailing Slot */}
        {trailingSlot && <div className="flex items-center gap-1.5 shrink-0">{trailingSlot}</div>}

        {/* Hitungan Hasil + Tombol Reset — Selalu sejajar di kanan pada baris yang sama */}
        {(typeof resultCount === 'number' || hasAnyResettable) && (
          <div className="flex items-center gap-1.5 ml-auto shrink-0 pl-1">
            {typeof resultCount === 'number' && (
              <span
                className="text-[11px] font-medium tabular-nums whitespace-nowrap transition-opacity duration-200"
                style={{ color: 'var(--text-muted)' }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(resultCount)}
                </strong>
                {typeof totalCount === 'number' && totalCount !== resultCount && (
                  <>/{formatNumberId(totalCount)}</>
                )}{' '}
                <span className="hidden xl:inline">{resultLabel}</span>
              </span>
            )}
            {hasAnyResettable && (
              <button
                type="button"
                onClick={handleResetEverything}
                className="inline-flex h-8 items-center gap-1 rounded-lg border px-2 text-[11px] font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap transition-all duration-150"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                title="Reset semua filter aktif"
              >
                <RotateCcw className="h-3 w-3 shrink-0" />
                <span>Reset</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ringkasan Filter Aktif (Chips Halus dengan animasi tinggi smooth agar layar tidak loncat) */}
      <div
        className="grid transition-[grid-template-rows,opacity] duration-200 ease-out"
        style={{
          gridTemplateRows: activeTags.length > 0 ? '1fr' : '0fr',
          opacity: activeTags.length > 0 ? 1 : 0,
        }}
        aria-hidden={activeTags.length === 0}
      >
        <div className="overflow-hidden">
          {activeTags.length > 0 && (
            <div
              className="ufb-chips-strip px-2.5 py-1.5 border-t flex flex-wrap items-center gap-1.5 text-[11px]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <span className="font-semibold mr-0.5" style={{ color: 'var(--text-muted)' }}>
                Aktif:
              </span>
              {activeTags.map((tag) => (
                <button
                  key={tag.id}
                  type="button"
                  onClick={tag.onClear}
                  className="ufb-chip-in inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-all duration-150 hover:opacity-85"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                  title={`Hapus filter ${tag.label}`}
                >
                  <span style={{ color: 'var(--text-muted)' }}>{tag.label}:</span>
                  <span className="font-semibold truncate max-w-[180px]">{tag.valueText}</span>
                  <X className="h-3 w-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* POP-UP MODAL FILTER TERPADU (Menggunakan Portal agar tidak terpotong & tidak mendorong layar) */}
      {modalOpen &&
        modalFields.length > 0 &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            className="ufb-modal-backdrop fixed inset-0 flex items-center justify-center p-2.5 sm:p-4"
            style={{
              backgroundColor: 'rgba(15, 23, 42, 0.52)',
              backdropFilter: 'blur(4px)',
              zIndex: filterModalZ,
            }}
            onMouseDown={(e) => {
              if (e.target === e.currentTarget) setModalOpen(false);
            }}
          >
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Filter Data Lanjutan"
              className="ufb-modal-card w-full max-w-2xl rounded-2xl border shadow-2xl flex flex-col max-h-[90vh]"
              style={{
                backgroundColor: 'var(--bg-popover, var(--bg-surface))',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {/* Modal Header */}
              <div
                className="px-4 sm:px-5 py-3 border-b flex items-center justify-between gap-3 shrink-0"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <SlidersHorizontal className="h-4 w-4" />
                  </span>
                  <div className="min-w-0">
                    <h3 className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                      Filter Data Lanjutan
                    </h3>
                    <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      Setiap perubahan filter langsung diterapkan secara otomatis.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="h-8 w-8 rounded-lg inline-flex items-center justify-center cursor-pointer transition-colors hover:opacity-80 shrink-0"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-secondary)',
                  }}
                  aria-label="Tutup modal filter"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Modal Body — Tata letak padat & proporsional tanpa ruang kosong berlebih */}
              <div className="p-3.5 sm:p-4 overflow-y-auto space-y-3">
                {nonMultiModalFields.length > 0 && (() => {
                  const fullWidthFields = nonMultiModalFields.filter(
                    (f) => f.type === 'segmented' && f.options.length > 4
                  );
                  const compactFields = nonMultiModalFields.filter(
                    (f) => !(f.type === 'segmented' && f.options.length > 4)
                  );
                  const orderedModalFields = [
                    ...compactFields.map((field, idx) => ({
                      field,
                      fullSpan:
                        compactFields.length % 2 === 1 && idx === compactFields.length - 1,
                    })),
                    ...fullWidthFields.map((field) => ({
                      field,
                      fullSpan: true,
                    })),
                  ];

                  return (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                      {orderedModalFields.map(({ field, fullSpan }) => {
                        const spanClass = fullSpan ? 'sm:col-span-2' : '';

                        if (field.type === 'segmented') {
                          return (
                            <div key={field.id} className={`space-y-1.5 ${spanClass}`}>
                              <label
                                className="block text-[11px] font-bold tracking-wide"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {field.label}
                              </label>
                              <div
                                className="flex flex-wrap items-center gap-1 rounded-lg border p-1"
                                style={{
                                  backgroundColor: 'var(--bg-surface-muted)',
                                  borderColor: 'var(--border-subtle)',
                                }}
                              >
                                {field.options.map((opt) => {
                                  const active = field.value === opt.value;
                                  return (
                                    <button
                                      key={opt.value}
                                      type="button"
                                      onClick={() => field.onChange(opt.value)}
                                      className="flex-1 min-w-fit px-2.5 py-1.5 rounded-md text-xs font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap"
                                      style={{
                                        backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                                        color: active
                                          ? 'var(--accent-on-primary, #ffffff)'
                                          : 'var(--text-secondary)',
                                      }}
                                    >
                                      {opt.label}
                                      {typeof opt.count === 'number' && (
                                        <span className="ml-1 opacity-75 tabular-nums">({opt.count})</span>
                                      )}
                                    </button>
                                  );
                                })}
                              </div>
                            </div>
                          );
                        }

                        if (field.type === 'select') {
                          const active = isFieldActive(field);
                          return (
                            <div key={field.id} className={`space-y-1.5 ${spanClass}`}>
                              <label
                                htmlFor={`ufb-modal-${field.id}`}
                                className="block text-[11px] font-bold tracking-wide"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                {field.label}
                              </label>
                              <SearchableSelectDropdown
                                id={`ufb-modal-${field.id}`}
                                ariaLabel={field.label}
                                value={field.value}
                                options={field.options}
                                onChange={field.onChange}
                                isActive={active}
                                placeholder={field.placeholder || `Ketik cari ${field.label.toLowerCase()}...`}
                              />
                            </div>
                          );
                        }

                        if (field.type === 'switch') {
                          return (
                            <div key={field.id} className={`space-y-1.5 flex flex-col justify-end ${spanClass}`}>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={field.checked}
                                onClick={() => field.onChange(!field.checked)}
                                className="w-full flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-all duration-150 cursor-pointer"
                                style={{
                                  minHeight: '42px',
                                  backgroundColor: field.checked
                                    ? 'var(--accent-soft)'
                                    : 'var(--bg-surface-muted)',
                                  borderColor: field.checked
                                    ? 'var(--accent-primary)'
                                    : 'var(--border-subtle)',
                                }}
                              >
                                <div className="min-w-0">
                                  <div
                                    className="text-xs font-semibold truncate"
                                    style={{ color: 'var(--text-primary)' }}
                                  >
                                    {field.label}
                                  </div>
                                  {field.description && (
                                    <div
                                      className="text-[11px] truncate"
                                      style={{ color: 'var(--text-muted)' }}
                                    >
                                      {field.description}
                                    </div>
                                  )}
                                </div>
                                <span
                                  className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors duration-150 shrink-0"
                                  style={{
                                    backgroundColor: field.checked
                                      ? 'var(--accent-primary)'
                                      : 'var(--border-subtle)',
                                  }}
                                >
                                  <span
                                    className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform duration-150 ${
                                      field.checked ? 'translate-x-4.5' : 'translate-x-0.5'
                                    }`}
                                  />
                                </span>
                              </button>
                            </div>
                          );
                        }

                        return null;
                      })}
                    </div>
                  );
                })()}

                {/* Pilihan Ganda — Berbentuk Dropdown Checklist Ringkas */}
                {multiModalFields.length > 0 && (
                  <div
                    className={`grid grid-cols-1 sm:grid-cols-2 gap-3.5 ${
                      nonMultiModalFields.length > 0 ? 'pt-3 border-t' : ''
                    }`}
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {multiModalFields.map((field, idx) => {
                      const isTrailingOdd =
                        multiModalFields.length % 2 === 1 && idx === multiModalFields.length - 1;
                      return (
                        <div key={field.id} className={isTrailingOdd ? 'sm:col-span-2' : ''}>
                          <MultiSelectDropdownControl
                            field={field}
                            isOpen={openDropdownId === field.id}
                            onToggleOpen={() =>
                              setOpenDropdownId((prev) => (prev === field.id ? null : field.id))
                            }
                            onClose={() =>
                              setOpenDropdownId((prev) => (prev === field.id ? null : prev))
                            }
                          />
                        </div>
                      );
                    })}
                  </div>
                )}

              </div>

              {/* Modal Footer */}
              <div
                className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs shrink-0 rounded-b-2xl"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {typeof resultCount === 'number' ? (
                    <>
                      Menampilkan{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatNumberId(resultCount)}
                      </strong>
                      {typeof totalCount === 'number' && (
                        <> dari {formatNumberId(totalCount)}</>
                      )}{' '}
                      {resultLabel}
                    </>
                  ) : (
                    'Filter diterapkan secara otomatis'
                  )}
                </span>
                <div className="flex items-center gap-2">
                  {activeModalFields.length > 0 && (
                    <button
                      type="button"
                      onClick={() => modalFields.forEach((f) => clearField(f))}
                      className="btn-secondary !min-h-0 h-8 px-3 text-xs"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      Reset Filter
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setModalOpen(false)}
                    className="btn-primary !min-h-0 h-8 px-4 text-xs"
                  >
                    Selesai
                  </button>
                </div>
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};
