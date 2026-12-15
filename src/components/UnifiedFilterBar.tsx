import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  Check,
  MessageCircle,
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
import { formatNumberId, getWhatsAppUrl } from '../utils/formatters';
import type { SortDirection } from './DataTableControls';

export interface FilterOption {
  value: string;
  label: string;
  count?: number;
}

export interface SegmentedFilterField {
  type: 'segmented';
  id: string;
  label: string;
  value: string;
  defaultValue?: string;
  options: FilterOption[];
  onChange: (value: string) => void;
  /** Tampilkan langsung di baris utama (inline) atau di dalam panel Filter */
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

  /** Daftar field filter (otomatis dipisah antara inline & popover sesuai `placement`) */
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

const MultiSelectPopoverControl: React.FC<{ field: MultiSelectFilterField }> = ({ field }) => {
  const [innerQuery, setInnerQuery] = useState('');
  const showSearch = field.searchable ?? field.options.length > 8;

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

  return (
    <div className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <span
          className="text-[11px] font-bold tracking-wide"
          style={{ color: 'var(--text-secondary)' }}
        >
          {field.label}
          {field.values.length > 0 && (
            <span
              className="ml-1.5 font-mono-code tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              ({field.values.length} dipilih)
            </span>
          )}
        </span>
        {field.values.length > 0 && (
          <button
            type="button"
            onClick={() => field.onChange([])}
            className="text-[11px] font-semibold cursor-pointer hover:underline"
            style={{ color: 'var(--accent-primary)' }}
          >
            Semua
          </button>
        )}
      </div>

      {showSearch && (
        <div className="relative">
          <Search
            className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={innerQuery}
            onChange={(e) => setInnerQuery(e.target.value)}
            placeholder={field.placeholder || `Cari ${field.label.toLowerCase()}...`}
            className="input-field w-full pl-8 pr-7 py-1 text-xs"
            style={{ minHeight: '30px' }}
          />
          {innerQuery && (
            <button
              type="button"
              onClick={() => setInnerQuery('')}
              className="absolute right-2 top-1/2 -translate-y-1/2 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Hapus pencarian filter"
            >
              <X className="h-3 w-3" />
            </button>
          )}
        </div>
      )}

      <div
        className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto pr-1"
        role="group"
        aria-label={field.label}
      >
        {filteredOptions.length === 0 ? (
          <span className="text-[11px] py-1" style={{ color: 'var(--text-muted)' }}>
            Tidak ada opsi cocok.
          </span>
        ) : (
          filteredOptions.map((opt) => {
            const active = selectedSet.has(opt.value);
            return (
              <button
                key={opt.value}
                type="button"
                onClick={() => toggleValue(opt.value)}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: active ? 'var(--accent-on-primary, #ffffff)' : 'var(--text-primary)',
                }}
              >
                <span
                  className="inline-flex h-3.5 w-3.5 items-center justify-center rounded border shrink-0"
                  style={{
                    borderColor: active ? 'rgba(255,255,255,0.65)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'rgba(255,255,255,0.2)' : 'transparent',
                  }}
                >
                  {active && <Check className="h-2.5 w-2.5 stroke-[3]" />}
                </span>
                <span className="truncate max-w-[180px]">{opt.label}</span>
                {typeof opt.count === 'number' && (
                  <span className="text-[10px] opacity-75 tabular-nums">({opt.count})</span>
                )}
              </button>
            );
          })
        )}
      </div>
    </div>
  );
};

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
  const [popoverOpen, setPopoverOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const visibleFields = useMemo(() => fields.filter((f) => !f.hidden), [fields]);
  const inlineFields = useMemo(
    () => visibleFields.filter((f) => f.placement === 'inline'),
    [visibleFields]
  );
  const popoverFields = useMemo(
    () => visibleFields.filter((f) => f.placement !== 'inline'),
    [visibleFields]
  );

  const showKelompokInline = enableKelompokFilter && kelompokCtx.canUseKelompokFilter;

  // Close popover on outside click or Escape
  useEffect(() => {
    if (!popoverOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setPopoverOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setPopoverOpen(false);
    };
    document.addEventListener('mousedown', handlePointerDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [popoverOpen]);

  const activePopoverFields = useMemo(
    () => popoverFields.filter(isFieldActive),
    [popoverFields]
  );
  const activeInlineFields = useMemo(
    () => inlineFields.filter(isFieldActive),
    [inlineFields]
  );

  const hasSearch = Boolean(searchValue && searchValue.trim().length > 0);
  const hasKelompokActive = showKelompokInline && kelompokCtx.isKelompokFiltered;
  const totalActiveFilters =
    activePopoverFields.length +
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
    for (const f of [...activeInlineFields, ...activePopoverFields]) {
      tags.push({
        id: f.id,
        label: f.label,
        valueText: getFieldActiveText(f),
        onClear: () => clearField(f),
      });
    }
    return tags;
  }, [hasKelompokActive, kelompokCtx, activeInlineFields, activePopoverFields]);

  return (
    <div
      ref={containerRef}
      className={`relative rounded-xl border transition-colors ${className}`}
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      {/* Baris Utama Tunggal: Semua Filter, Pencarian, Kelompok Dai, Tombol Filter, Sort, dan Hitungan */}
      <div className="px-3 py-2 flex flex-wrap items-center gap-2">
        {/* Optional Leading Slot (mis. navigasi bulan/periode) */}
        {leadingSlot && <div className="flex items-center gap-1.5 shrink-0">{leadingSlot}</div>}

        {/* Search Input */}
        {onSearchChange && (
          <div className="relative flex-1 min-w-[190px] max-w-full">
            <Search
              className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={searchValue ?? ''}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              className="input-field w-full pl-8 pr-8 py-1.5 text-xs"
              style={{ minHeight: '36px' }}
              aria-label={searchPlaceholder}
            />
            {hasSearch && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 rounded hover:opacity-80 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                title="Hapus pencarian"
                aria-label="Hapus pencarian"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        )}

        {/* Kelompok Dai (PJ Dai) Inline Selector — menyatu langsung di baris filter */}
        {showKelompokInline && (
          <div className="inline-flex items-center gap-1 shrink-0 max-w-full">
            <div
              className="inline-flex items-center rounded-lg border px-2 transition-colors max-w-[260px] sm:max-w-[290px]"
              style={{
                minHeight: '36px',
                backgroundColor: hasKelompokActive ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                borderColor: hasKelompokActive ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            >
              <UsersRound
                className="h-3.5 w-3.5 shrink-0 mr-1.5"
                style={{
                  color: hasKelompokActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              />
              <select
                aria-label="Filter Kelompok Dai (PJ Dai)"
                value={kelompokCtx.activeKelompokFilter}
                onChange={(e) => kelompokCtx.setActiveKelompokFilter(e.target.value)}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer truncate max-w-[205px] sm:max-w-[235px] py-1"
                style={{ color: 'var(--text-primary)' }}
              >
                <option value={KELOMPOK_FILTER_ALL}>
                  Semua Kelompok ({formatNumberId(kelompokCtx.totalRoleScopedCount)})
                </option>
                {kelompokCtx.myPjKelompoks.length > 1 && (
                  <option value={KELOMPOK_FILTER_MY_PJ}>
                    ★ Semua PJ Saya ({kelompokCtx.myPjKelompoks.length} Klp)
                  </option>
                )}
                {kelompokCtx.myPjKelompoks.length > 0 ? (
                  <>
                    <optgroup label="Kelompok PJ Saya">
                      {kelompokCtx.myPjKelompoks.map((klp) => (
                        <option key={klp.id} value={klp.id}>
                          ★ {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                        </option>
                      ))}
                    </optgroup>
                    {otherKelompoks.length > 0 && (
                      <optgroup label="Kelompok Dai Lainnya">
                        {otherKelompoks.map((klp) => (
                          <option key={klp.id} value={klp.id}>
                            {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                          </option>
                        ))}
                      </optgroup>
                    )}
                  </>
                ) : (
                  kelompokCtx.kelompokList.map((klp) => (
                    <option key={klp.id} value={klp.id}>
                      {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                    </option>
                  ))
                )}
                <option value={KELOMPOK_FILTER_UNASSIGNED}>Belum Masuk Kelompok</option>
              </select>
            </div>

            {kelompokCtx.selectedKelompok?.pjWa && (
              <a
                href={getWhatsAppUrl(kelompokCtx.selectedKelompok.pjWa)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center rounded-lg border px-2 text-xs font-semibold transition-colors hover:opacity-85 shrink-0"
                style={{
                  minHeight: '36px',
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                }}
                title={`Hubungi PJ ${kelompokCtx.selectedKelompok.pjNama} via WhatsApp`}
              >
                <MessageCircle className="h-3.5 w-3.5" />
              </a>
            )}

            {kelompokCtx.myPjKelompoks.length > 0 &&
              kelompokCtx.activeKelompokFilter !== myDefaultFilter && (
                <button
                  type="button"
                  onClick={() => kelompokCtx.setActiveKelompokFilter(myDefaultFilter)}
                  className="rounded-lg border px-2 text-[11px] font-semibold whitespace-nowrap cursor-pointer hover:opacity-85 shrink-0"
                  style={{
                    minHeight: '36px',
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--accent-primary)',
                    color: 'var(--accent-primary)',
                  }}
                  title="Kembali ke daftar Dai binaan PJ saya"
                >
                  PJ Saya
                </button>
              )}
          </div>
        )}

        {/* Inline Quick Fields (Segmented Toggle, Compact Select, atau Inline Switch) */}
        {inlineFields.map((field) => {
          if (field.type === 'segmented') {
            return (
              <div
                key={field.id}
                role="group"
                aria-label={field.label}
                className="inline-flex items-center rounded-lg border p-0.5 shrink-0"
                style={{
                  minHeight: '36px',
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
                      className="px-2.5 py-1 rounded-md text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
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
              <select
                key={field.id}
                aria-label={field.label}
                value={field.value}
                onChange={(e) => field.onChange(e.target.value)}
                className={`input-field py-1.5 px-2.5 text-xs font-semibold cursor-pointer shrink-0 ${field.minWidthClass || 'max-w-[190px]'}`}
                style={{
                  minHeight: '36px',
                  borderColor: active ? 'var(--accent-primary)' : undefined,
                  backgroundColor: active ? 'var(--accent-soft)' : undefined,
                }}
              >
                {field.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                    {typeof opt.count === 'number' ? ` (${opt.count})` : ''}
                  </option>
                ))}
              </select>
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
                className="inline-flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
                style={{
                  minHeight: '36px',
                  backgroundColor: field.checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                  borderColor: field.checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: field.checked ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <span
                  className="relative inline-flex h-4 w-7 items-center rounded-full transition-colors shrink-0"
                  style={{
                    backgroundColor: field.checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <span
                    className={`inline-block h-3 w-3 rounded-full bg-white shadow-sm transition-transform ${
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

        {/* Tombol Filter Terpadu (membuka popover dengan Dropdown, Toggle, Switch & Pilihan Ganda) */}
        {popoverFields.length > 0 && (
          <button
            type="button"
            onClick={() => setPopoverOpen((prev) => !prev)}
            aria-expanded={popoverOpen}
            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0"
            style={{
              minHeight: '36px',
              backgroundColor:
                popoverOpen || activePopoverFields.length > 0
                  ? 'var(--accent-primary)'
                  : 'var(--bg-surface-muted)',
              borderColor:
                popoverOpen || activePopoverFields.length > 0
                  ? 'var(--accent-primary)'
                  : 'var(--border-subtle)',
              color:
                popoverOpen || activePopoverFields.length > 0
                  ? 'var(--accent-on-primary, #ffffff)'
                  : 'var(--text-primary)',
            }}
          >
            <SlidersHorizontal className="h-3.5 w-3.5 shrink-0" />
            <span>Filter</span>
            {activePopoverFields.length > 0 && (
              <span
                className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-md text-[10px] font-bold tabular-nums"
                style={{
                  backgroundColor: 'rgba(255,255,255,0.22)',
                  color: 'var(--accent-on-primary, #ffffff)',
                }}
              >
                {activePopoverFields.length}
              </span>
            )}
          </button>
        )}

        {/* Inline Sort Selector (opsional) */}
        {sort && sort.options.length > 0 && (
          <div
            className="inline-flex items-center rounded-lg border shrink-0 overflow-hidden"
            style={{
              minHeight: '36px',
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="inline-flex items-center pl-2 pr-1">
              <ArrowUpDown className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
              <select
                aria-label="Urutkan data"
                value={sort.sortKey}
                onChange={(e) => sort.onChangeKey(e.target.value)}
                className="bg-transparent text-xs font-semibold outline-none cursor-pointer px-1.5 py-1"
                style={{ color: 'var(--text-primary)' }}
              >
                {sort.options.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>
            {sort.onToggleDir && (
              <button
                type="button"
                onClick={sort.onToggleDir}
                className="px-2 h-full border-l inline-flex items-center justify-center cursor-pointer hover:opacity-80"
                style={{
                  minHeight: '34px',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                }}
                title={sort.sortDir === 'asc' ? 'Urutan Naik (A-Z / Kecil-Besar)' : 'Urutan Turun (Z-A / Besar-Kecil)'}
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

        {/* Live Result Counter + Reset Button */}
        {(typeof resultCount === 'number' || hasAnyResettable) && (
          <div className="flex items-center gap-2 ml-auto shrink-0">
            {typeof resultCount === 'number' && (
              <span
                className="text-xs font-medium tabular-nums whitespace-nowrap"
                style={{ color: 'var(--text-muted)' }}
              >
                <strong style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(resultCount)}
                </strong>
                {typeof totalCount === 'number' && totalCount !== resultCount && (
                  <> / {formatNumberId(totalCount)}</>
                )}{' '}
                {resultLabel}
              </span>
            )}
            {hasAnyResettable && (
              <button
                type="button"
                onClick={handleResetEverything}
                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-85 whitespace-nowrap"
                style={{
                  minHeight: '30px',
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                title="Reset semua filter aktif"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset</span>
              </button>
            )}
          </div>
        )}
      </div>

      {/* Ringkasan Filter Aktif (menyatu di bagian bawah bar yang sama, muncul hanya saat ada filter aktif) */}
      {activeTags.length > 0 && (
        <div
          className="px-3 py-1.5 border-t flex flex-wrap items-center gap-1.5 text-[11px]"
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
              className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-medium cursor-pointer transition-colors hover:opacity-85"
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

      {/* Panel Popover Filter Terpadu — langsung aktif tanpa tombol Terapkan */}
      {popoverOpen && popoverFields.length > 0 && (
        <div
          role="dialog"
          aria-label="Panel Filter Lanjutan"
          className="absolute left-0 right-0 top-full mt-2 z-40 rounded-xl border shadow-2xl p-4 space-y-4 max-h-[75vh] overflow-y-auto"
          style={{
            backgroundColor: 'var(--bg-popover, var(--bg-surface))',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2">
              <SlidersHorizontal className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Filter Data
              </span>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                · Langsung diterapkan secara instan
              </span>
            </div>
            <button
              type="button"
              onClick={() => setPopoverOpen(false)}
              className="p-1 rounded-lg cursor-pointer hover:opacity-80"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Tutup panel filter"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          {/* Grid untuk Segmented, Select, dan Switch */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3.5">
            {popoverFields
              .filter((f) => f.type !== 'multiselect')
              .map((field) => {
                if (field.type === 'segmented') {
                  return (
                    <div key={field.id} className="space-y-1.5">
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
                              className="flex-1 min-w-fit px-2.5 py-1 rounded-md text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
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
                    <div key={field.id} className="space-y-1.5">
                      <label
                        htmlFor={`ufb-${field.id}`}
                        className="block text-[11px] font-bold tracking-wide"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {field.label}
                      </label>
                      <select
                        id={`ufb-${field.id}`}
                        value={field.value}
                        onChange={(e) => field.onChange(e.target.value)}
                        className="input-field w-full py-1.5 px-2.5 text-xs font-medium cursor-pointer"
                        style={{
                          minHeight: '36px',
                          borderColor: active ? 'var(--accent-primary)' : undefined,
                          backgroundColor: active ? 'var(--accent-soft)' : undefined,
                        }}
                      >
                        {field.options.map((opt) => (
                          <option key={opt.value} value={opt.value}>
                            {opt.label}
                            {typeof opt.count === 'number' ? ` (${opt.count})` : ''}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                }

                if (field.type === 'switch') {
                  return (
                    <div key={field.id} className="space-y-1.5 flex flex-col justify-end">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={field.checked}
                        onClick={() => field.onChange(!field.checked)}
                        className="w-full flex items-center justify-between gap-3 rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer"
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
                          className="relative inline-flex h-5 w-9 items-center rounded-full transition-colors shrink-0"
                          style={{
                            backgroundColor: field.checked
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                          }}
                        >
                          <span
                            className={`inline-block h-3.5 w-3.5 rounded-full bg-white shadow-sm transition-transform ${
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

          {/* Pilihan Ganda (Multi-Select) */}
          {popoverFields.some((f) => f.type === 'multiselect') && (
            <div
              className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {popoverFields
                .filter((f): f is MultiSelectFilterField => f.type === 'multiselect')
                .map((field) => (
                  <MultiSelectPopoverControl key={field.id} field={field} />
                ))}
            </div>
          )}

          {/* Footer Panel */}
          <div
            className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-xs"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {typeof resultCount === 'number' ? (
                <>
                  Hasil aktif:{' '}
                  <strong style={{ color: 'var(--text-primary)' }}>
                    {formatNumberId(resultCount)}
                  </strong>{' '}
                  {resultLabel}
                </>
              ) : (
                'Filter aktif secara otomatis'
              )}
            </span>
            <div className="flex items-center gap-2">
              {activePopoverFields.length > 0 && (
                <button
                  type="button"
                  onClick={() => popoverFields.forEach((f) => clearField(f))}
                  className="btn-secondary px-3 py-1.5 text-xs"
                >
                  Reset Filter Panel
                </button>
              )}
              <button
                type="button"
                onClick={() => setPopoverOpen(false)}
                className="btn-primary px-3.5 py-1.5 text-xs"
              >
                Selesai
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
