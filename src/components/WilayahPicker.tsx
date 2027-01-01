import React, { useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import { getTopModalZIndex } from './AppModal';
import {
  compareWilayahCode,
  getUnitLocationMode,
  wilayahService,
  type WilayahKecamatan,
  type WilayahKecIndexItem,
  type WilayahKelIndexItem,
  type WilayahMaster,
  type WilayahSelection,
} from '../services/wilayahService';

export interface SearchableOption {
  value: string;
  label: string;
  sublabel?: string;
}

interface SearchableSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: SearchableOption[];
  placeholder?: string;
  searchPlaceholder?: string;
  emptyText?: string;
  disabled?: boolean;
  loading?: boolean;
  clearable?: boolean;
  /** Optional custom display label when value is selected in async/large datasets */
  selectedLabelOverride?: string;
  /** Optional query callback for dynamic large-dataset filtering */
  onSearchQueryChange?: (q: string) => void;
  /** Minimum characters required before displaying options (for 83k kelurahan index) */
  minCharsHint?: string;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Cari atau pilih...',
  searchPlaceholder = 'Ketik kata kunci untuk mencari...',
  emptyText = 'Data tidak ditemukan.',
  disabled = false,
  loading = false,
  clearable = true,
  selectedLabelOverride,
  onSearchQueryChange,
  minCharsHint,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [menuPos, setMenuPos] = useState<{
    top: number;
    left: number;
    width: number;
    openUp: boolean;
    maxListHeight: number;
  } | null>(null);
  const wrapperRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const updateMenuPos = () => {
    const el = wrapperRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const viewportMargin = 20;
    const chromeHeight = 48;
    const spaceBelow = window.innerHeight - rect.bottom - viewportMargin;
    const spaceAbove = rect.top - viewportMargin;
    const openUp = spaceBelow < 185 && spaceAbove > spaceBelow;
    const availableSpace = openUp ? spaceAbove : spaceBelow;
    // Maksimal 5-7 pilihan (~32px/baris -> 216px) & tidak pernah mentok tepi layar
    const maxListHeight = Math.max(112, Math.min(216, Math.floor(availableSpace - chromeHeight)));
    const width = Math.max(rect.width, 220);
    const maxLeft = Math.max(8, window.innerWidth - width - 8);
    setMenuPos({
      top: openUp ? rect.top - 6 : rect.bottom + 6,
      left: Math.min(Math.max(8, rect.left), maxLeft),
      width: Math.min(width, window.innerWidth - 16),
      openUp,
      maxListHeight,
    });
  };

  useEffect(() => {
    if (!open) return;
    updateMenuPos();
    const handleOutside = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        wrapperRef.current &&
        !wrapperRef.current.contains(target) &&
        menuRef.current &&
        !menuRef.current.contains(target)
      ) {
        setOpen(false);
      }
    };
    const handleReposition = () => updateMenuPos();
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
    if (open) {
      setQuery('');
      onSearchQueryChange?.('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open, onSearchQueryChange]);

  const selected = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
    if (onSearchQueryChange) {
      return options.slice(0, 100);
    }
    const q = query.trim().toLowerCase();
    if (!q) return options.slice(0, 120);
    return options
      .filter(
        (o) =>
          o.label.toLowerCase().includes(q) ||
          (o.sublabel && o.sublabel.toLowerCase().includes(q)) ||
          o.value.toLowerCase().includes(q)
      )
      .slice(0, 120);
  }, [options, query, onSearchQueryChange]);

  const displayText = loading
    ? 'Memuat daftar wilayah...'
    : selected
      ? selected.label
      : selectedLabelOverride || placeholder;

  const hasDisplayValue = Boolean(selected || selectedLabelOverride);

  return (
    <div ref={wrapperRef} className={`relative ${open ? 'z-50' : 'z-10'}`}>
      <div
        role="combobox"
        aria-expanded={open}
        tabIndex={disabled ? -1 : 0}
        onClick={() => {
          if (!disabled) setOpen((prev) => !prev);
        }}
        onKeyDown={(e) => {
          if (disabled) return;
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setOpen((prev) => !prev);
          } else if (e.key === 'Escape') {
            setOpen(false);
          }
        }}
        className={`input-field w-full min-h-[38px] px-3 py-2 text-xs flex items-center justify-between gap-2 select-none ${
          disabled ? 'opacity-60 cursor-not-allowed' : 'cursor-pointer'
        }`}
      >
        <span
          className="truncate"
          style={{ color: hasDisplayValue ? 'var(--text-primary)' : 'var(--text-muted)' }}
        >
          {displayText}
        </span>
        <div className="flex items-center gap-1 shrink-0">
          {clearable && value && !disabled && (
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
              }}
              className="p-0.5 rounded hover:opacity-75 cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Hapus pilihan"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
          <ChevronDown
            className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-180' : ''}`}
            style={{ color: 'var(--text-muted)' }}
          />
        </div>
      </div>

      {open &&
        !disabled &&
        menuPos &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            ref={menuRef}
            className="ufb-dropdown-in fixed rounded-xl border shadow-2xl overflow-hidden"
            style={{
              zIndex: Math.max(950, getTopModalZIndex() + 50),
              top: menuPos.openUp ? undefined : menuPos.top,
              bottom: menuPos.openUp ? window.innerHeight - menuPos.top : undefined,
              left: menuPos.left,
              width: menuPos.width,
              backgroundColor: 'var(--bg-popover)',
              borderColor: 'var(--border-strong)',
              transformOrigin: menuPos.openUp ? 'bottom center' : 'top center',
            }}
          >
          <div
            className="p-2.5 border-b flex items-center gap-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-popover-muted)',
            }}
          >
            <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
            <input
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => {
                const v = e.target.value;
                setQuery(v);
                onSearchQueryChange?.(v);
              }}
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setOpen(false);
                }
              }}
              placeholder={searchPlaceholder}
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
          <div
            className="overflow-y-auto overscroll-contain py-1"
            style={{ backgroundColor: 'var(--bg-popover)', maxHeight: `${menuPos.maxListHeight}px` }}
          >
            {minCharsHint && query.trim().length < 2 ? (
              <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {minCharsHint}
              </div>
            ) : filtered.length === 0 ? (
              <div className="px-3 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {emptyText}
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.value === value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      onChange(opt.value);
                      setOpen(false);
                    }}
                    className="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer hover:bg-black/[0.04] dark:hover:bg-white/[0.06]"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : undefined,
                      color: isSelected ? 'var(--accent-primary)' : 'var(--text-primary)',
                    }}
                  >
                    <span className="font-medium truncate">{opt.label}</span>
                    {opt.sublabel && (
                      <span
                        className="text-[10px] font-mono-code shrink-0"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {opt.sublabel}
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

interface WilayahPickerProps {
  master: WilayahMaster | null;
  value: WilayahSelection;
  onChange: (next: WilayahSelection) => void;
  /** 'full' shows Provinsi -> Kabupaten -> Kecamatan -> Kelurahan; 'unit_placement' adapts smartly to unitName */
  mode?: 'full' | 'unit_placement';
  unitName?: string;
  showDetailLevels?: boolean;
  disabled?: boolean;
}

export const WilayahPicker: React.FC<WilayahPickerProps> = ({
  master,
  value,
  onChange,
  mode = 'full',
  unitName = '',
  showDetailLevels = true,
  disabled = false,
}) => {
  const [kecList, setKecList] = useState<WilayahKecamatan[]>([]);
  const [loadingDetail, setLoadingDetail] = useState(false);

  // Nationwide reverse-lookup indexes for DPC/MWC (kecamatan) & DPR/MWR (kelurahan)
  const [kecIndex, setKecIndex] = useState<WilayahKecIndexItem[] | null>(null);
  const [loadingKecIndex, setLoadingKecIndex] = useState(false);
  const [kecSearchQuery, setKecSearchQuery] = useState('');

  const [kelIndex, setKelIndex] = useState<WilayahKelIndexItem[] | null>(null);
  const [loadingKelIndex, setLoadingKelIndex] = useState(false);
  const [kelSearchQuery, setKelSearchQuery] = useState('');

  const locMode = mode === 'unit_placement' ? getUnitLocationMode(unitName) : 'kelurahan';

  // Lookup maps for O(1) parent auto-fill
  const kabById = useMemo(() => {
    const map = new Map<string, WilayahMaster['kabupaten'][number]>();
    if (master) {
      for (const k of master.kabupaten) map.set(k.id, k);
    }
    return map;
  }, [master]);

  const kecIndexById = useMemo(() => {
    const map = new Map<string, WilayahKecIndexItem>();
    if (kecIndex) {
      for (const k of kecIndex) map.set(k.id, k);
    }
    return map;
  }, [kecIndex]);

  // Lazy load nationwide kecamatan index when DPC/MWC or DPR/MWR is active
  useEffect(() => {
    if (mode !== 'unit_placement') return;
    if (locMode !== 'kecamatan' && locMode !== 'kelurahan') return;
    if (kecIndex) return;
    let active = true;
    setLoadingKecIndex(true);
    wilayahService
      .loadKecamatanIndex()
      .then((list) => {
        if (active) setKecIndex(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingKecIndex(false);
      });
    return () => {
      active = false;
    };
  }, [mode, locMode, kecIndex]);

  // Lazy load nationwide kelurahan index when DPR/MWR is active
  useEffect(() => {
    if (mode !== 'unit_placement' || locMode !== 'kelurahan') return;
    if (kelIndex) return;
    let active = true;
    setLoadingKelIndex(true);
    wilayahService
      .loadKelurahanIndex()
      .then((list) => {
        if (active) setKelIndex(list);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoadingKelIndex(false);
      });
    return () => {
      active = false;
    };
  }, [mode, locMode, kelIndex]);

  // Load per-kabupaten detail when in 'full' mode
  useEffect(() => {
    if (mode !== 'full' || !showDetailLevels || !value.provId || !value.kabId) {
      setKecList([]);
      return;
    }
    let cancelled = false;
    setLoadingDetail(true);
    wilayahService
      .loadKecamatanByKab(value.provId, value.kabId)
      .then((list) => {
        if (!cancelled) setKecList(list);
      })
      .catch(() => {
        if (!cancelled) setKecList([]);
      })
      .finally(() => {
        if (!cancelled) setLoadingDetail(false);
      });
    return () => {
      cancelled = true;
    };
  }, [mode, showDetailLevels, value.provId, value.kabId]);

  const provOptions = useMemo<SearchableOption[]>(() => {
    if (!master) return [];
    return [...master.provinsi]
      .sort((a, b) => compareWilayahCode(a.id, b.id))
      .map((p) => ({
        value: p.id,
        label: p.nama,
        sublabel: `${p.id} · ${p.pulau}`,
      }));
  }, [master]);

  const kabOptions = useMemo<SearchableOption[]>(() => {
    if (!master) return [];
    const list =
      mode === 'full' && value.provId
        ? master.kabupaten.filter((k) => k.provId === value.provId)
        : master.kabupaten;
    return [...list]
      .sort((a, b) => compareWilayahCode(a.id, b.id))
      .map((k) => ({
        value: k.id,
        label: k.nama,
        sublabel: `${k.prov} (${k.id})`,
      }));
  }, [master, mode, value.provId]);

  // Nationwide Kecamatan Autocomplete options (filtered smoothly on query)
  const nationwideKecOptions = useMemo<SearchableOption[]>(() => {
    if (!kecIndex) return [];
    const q = kecSearchQuery.trim().toLowerCase();
    const results: SearchableOption[] = [];
    for (let i = 0; i < kecIndex.length; i++) {
      const k = kecIndex[i];
      const kab = kabById.get(k.kabId);
      if (q) {
        const matchNama = k.nama.toLowerCase().includes(q);
        const matchKab = kab ? kab.nama.toLowerCase().includes(q) : false;
        const matchProv = kab ? kab.prov.toLowerCase().includes(q) : false;
        const matchId = k.id.includes(q);
        if (!matchNama && !matchKab && !matchProv && !matchId) continue;
      }
      results.push({
        value: k.id,
        label: k.nama,
        sublabel: kab ? `${kab.nama}, ${kab.prov}` : k.id,
      });
      if (results.length >= 80) break;
    }
    return results;
  }, [kecIndex, kecSearchQuery, kabById]);

  // Nationwide Kelurahan/Desa Autocomplete options (requires >= 2 chars for instant 83k search)
  const nationwideKelOptions = useMemo<SearchableOption[]>(() => {
    if (!kelIndex) return [];
    const q = kelSearchQuery.trim().toLowerCase();
    if (q.length < 2) return [];
    const results: SearchableOption[] = [];
    for (let i = 0; i < kelIndex.length; i++) {
      const d = kelIndex[i];
      if (!d.nama.toLowerCase().includes(q) && !d.id.includes(q)) continue;
      const kec = kecIndexById.get(d.kecId);
      const kab = kec ? kabById.get(kec.kabId) : undefined;
      results.push({
        value: d.id,
        label: d.nama,
        sublabel: kec && kab ? `Kec. ${kec.nama}, ${kab.nama}` : d.id,
      });
      if (results.length >= 80) break;
    }
    return results;
  }, [kelIndex, kelSearchQuery, kecIndexById, kabById]);

  const kecOptionsFull = useMemo<SearchableOption[]>(() => {
    return kecList.map((k) => ({
      value: k.id,
      label: k.nama,
      sublabel: k.id,
    }));
  }, [kecList]);

  const kelOptionsFull = useMemo<SearchableOption[]>(() => {
    const found = kecList.find((k) => k.id === value.kecId);
    if (!found) return [];
    return found.kelurahan.map((d) => ({
      value: d.id,
      label: d.nama,
      sublabel: d.id,
    }));
  }, [kecList, value.kecId]);

  const clearAllSelection = () =>
    onChange({
      pulauId: '',
      pulau: '',
      provId: '',
      provinsi: '',
      kabId: '',
      kabupaten: '',
      kecId: '',
      kecamatan: '',
      kelId: '',
      kelurahan: '',
    });

  const handleSelectProv = (provId: string) => {
    if (!master || !provId) {
      clearAllSelection();
      return;
    }
    const prov = master.provinsi.find((p) => p.id === provId);
    if (!prov) return;
    onChange({
      pulauId: prov.pulauId,
      pulau: prov.pulau,
      provId: prov.id,
      provinsi: prov.nama,
      kabId: '',
      kabupaten: '',
      kecId: '',
      kecamatan: '',
      kelId: '',
      kelurahan: '',
    });
  };

  const handleSelectKab = (kabId: string) => {
    if (!master || !kabId) {
      if (mode === 'unit_placement') {
        clearAllSelection();
      } else {
        onChange({
          ...value,
          kabId: '',
          kabupaten: '',
          kecId: '',
          kecamatan: '',
          kelId: '',
          kelurahan: '',
        });
      }
      return;
    }
    const kab = master.kabupaten.find((k) => k.id === kabId);
    if (!kab) return;
    onChange({
      pulauId: kab.pulauId,
      pulau: kab.pulau,
      provId: kab.provId,
      provinsi: kab.prov,
      kabId: kab.id,
      kabupaten: kab.nama,
      kecId: '',
      kecamatan: '',
      kelId: '',
      kelurahan: '',
    });
  };

  const handleSelectNationwideKec = (kecId: string) => {
    if (!kecId) {
      clearAllSelection();
      return;
    }
    const kec = kecIndexById.get(kecId);
    if (!kec) return;
    const kab = kabById.get(kec.kabId);
    onChange({
      pulauId: kab?.pulauId || '',
      pulau: kab?.pulau || '',
      provId: kab?.provId || '',
      provinsi: kab?.prov || '',
      kabId: kab?.id || kec.kabId,
      kabupaten: kab?.nama || '',
      kecId: kec.id,
      kecamatan: kec.nama,
      kelId: '',
      kelurahan: '',
    });
  };

  const handleSelectNationwideKel = (kelId: string) => {
    if (!kelId || !kelIndex) {
      clearAllSelection();
      return;
    }
    const kel = kelIndex.find((d) => d.id === kelId);
    if (!kel) return;
    const kec = kecIndexById.get(kel.kecId);
    const kab = kec ? kabById.get(kec.kabId) : undefined;
    onChange({
      pulauId: kab?.pulauId || '',
      pulau: kab?.pulau || '',
      provId: kab?.provId || '',
      provinsi: kab?.prov || '',
      kabId: kab?.id || kec?.kabId || '',
      kabupaten: kab?.nama || '',
      kecId: kec?.id || kel.kecId,
      kecamatan: kec?.nama || '',
      kelId: kel.id,
      kelurahan: kel.nama,
    });
  };

  const handleSelectKecFull = (kecId: string) => {
    const kec = kecList.find((k) => k.id === kecId);
    onChange({
      ...value,
      kecId: kec?.id || '',
      kecamatan: kec?.nama || '',
      kelId: '',
      kelurahan: '',
    });
  };

  const handleSelectKelFull = (kelId: string) => {
    const kec = kecList.find((k) => k.id === value.kecId);
    const kel = kec?.kelurahan.find((d) => d.id === kelId);
    onChange({
      ...value,
      kelId: kel?.id || '',
      kelurahan: kel?.nama || '',
    });
  };

  if (mode === 'unit_placement') {
    return (
      <div className="space-y-3">
        {/* 1. DPW / MWW -> Pilih Provinsi saja, Pulau otomatis */}
        {locMode === 'provinsi' && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Cari &amp; Pilih Provinsi ({unitName}) <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={value.provId || ''}
                onChange={handleSelectProv}
                options={provOptions}
                placeholder="Ketik nama provinsi..."
                loading={!master}
                disabled={disabled}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                Pulau (Terisi Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={value.pulau || '-'}
                className="input-field w-full px-3 py-2 text-xs opacity-80"
              />
            </div>
          </div>
        )}

        {/* 2. DPD / MWD / Pendidikan / Internal -> Pilih Kabupaten/Kota saja, Provinsi & Pulau otomatis */}
        {(locMode === 'kabupaten' || locMode === 'pusat_optional') && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                  {locMode === 'pusat_optional'
                    ? `Kabupaten / Kota (${unitName || 'Pusat'} — Opsional, kosongkan untuk kode pusat 99.99.99.9999)`
                    : `Cari & Pilih Kabupaten / Kota (${unitName}) *`}
                </label>
                {locMode === 'pusat_optional' && master && (
                  <button
                    type="button"
                    onClick={() => handleSelectKab('73.71')}
                    className="text-[11px] font-semibold underline cursor-pointer whitespace-nowrap"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Set Kota Makassar
                  </button>
                )}
              </div>
              <SearchableSelect
                value={value.kabId || ''}
                onChange={handleSelectKab}
                options={kabOptions}
                placeholder="Ketik nama kabupaten / kota (mis. Gowa, Makassar, Bandung)..."
                loading={!master}
                disabled={disabled}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Provinsi (Terisi Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.provinsi || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                  Pulau (Terisi Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.pulau || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
            </div>
          </div>
        )}

        {/* 3. DPC / MWC -> Pilih Kecamatan langsung (seluruh Indonesia), Kab/Kota + Provinsi + Pulau otomatis */}
        {locMode === 'kecamatan' && (
          <div className="space-y-3">
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Cari &amp; Pilih Kecamatan ({unitName}) <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={value.kecId || ''}
                onChange={handleSelectNationwideKec}
                options={nationwideKecOptions}
                selectedLabelOverride={value.kecamatan || undefined}
                onSearchQueryChange={setKecSearchQuery}
                placeholder="Ketik nama kecamatan (mis. Tamalanrea, Manggala, Panakkukang)..."
                loading={!master || loadingKecIndex}
                disabled={disabled}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Kabupaten / Kota (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.kabupaten || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Provinsi (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.provinsi || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Pulau (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.pulau || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
            </div>
          </div>
        )}

        {/* 4. DPR / MWR -> Pilih Kelurahan / Desa langsung (seluruh Indonesia), Kec + Kab + Prov otomatis */}
        {locMode === 'kelurahan' && (
          <div className="space-y-3">
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Cari &amp; Pilih Kelurahan / Desa ({unitName}) <span className="text-red-500">*</span>
              </label>
              <SearchableSelect
                value={value.kelId || ''}
                onChange={handleSelectNationwideKel}
                options={nationwideKelOptions}
                selectedLabelOverride={value.kelurahan || undefined}
                onSearchQueryChange={setKelSearchQuery}
                minCharsHint="Ketik minimal 2 huruf nama kelurahan atau desa (83.762 wilayah)..."
                placeholder="Ketik nama kelurahan / desa (mis. Antang, Biringkanaya, Sudiang)..."
                loading={!master || loadingKecIndex || loadingKelIndex}
                disabled={disabled}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Kecamatan (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.kecamatan || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Kabupaten / Kota (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.kabupaten || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Provinsi (Otomatis)
                </label>
                <input
                  type="text"
                  readOnly
                  value={value.provinsi || '-'}
                  className="input-field w-full px-3 py-2 text-xs opacity-80"
                />
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // mode === 'full' (Provinsi -> Kabupaten -> Kecamatan -> Kelurahan untuk domisili profil)
  return (
    <div className="space-y-3">
      <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
        <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
        <span>Kode Wilayah Resmi (38 Provinsi · 514 Kab/Kota · 7.277 Kec · 83.762 Kel/Desa)</span>
      </div>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
        <div>
          <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
            Provinsi
          </label>
          <SearchableSelect
            value={value.provId || ''}
            onChange={handleSelectProv}
            options={provOptions}
            selectedLabelOverride={value.provinsi || undefined}
            placeholder="Pilih provinsi..."
            loading={!master}
            disabled={disabled}
          />
        </div>
        <div>
          <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
            Kabupaten / Kota
          </label>
          <SearchableSelect
            value={value.kabId || ''}
            onChange={handleSelectKab}
            options={kabOptions}
            selectedLabelOverride={value.kabupaten || undefined}
            placeholder={value.provId ? 'Pilih kabupaten/kota...' : 'Ketik langsung nama kab/kota...'}
            loading={!master}
            disabled={disabled}
          />
        </div>
        {showDetailLevels && (
          <>
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Kecamatan
              </label>
              <SearchableSelect
                value={value.kecId || ''}
                onChange={handleSelectKecFull}
                options={kecOptionsFull}
                selectedLabelOverride={value.kecamatan || undefined}
                placeholder={value.kabId ? 'Pilih kecamatan...' : 'Pilih kabupaten dahulu'}
                loading={loadingDetail}
                disabled={disabled || !value.kabId}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Kelurahan / Desa
              </label>
              <SearchableSelect
                value={value.kelId || ''}
                onChange={handleSelectKelFull}
                options={kelOptionsFull}
                selectedLabelOverride={value.kelurahan || undefined}
                placeholder={value.kecId ? 'Pilih kelurahan/desa...' : 'Pilih kecamatan dahulu'}
                disabled={disabled || !value.kecId}
              />
            </div>
          </>
        )}
      </div>
    </div>
  );
};
