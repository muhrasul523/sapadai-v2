import React, { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import {
  getUnitLocationMode,
  wilayahService,
  type WilayahKecamatan,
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
  emptyText?: string;
  disabled?: boolean;
  loading?: boolean;
  clearable?: boolean;
}

export const SearchableSelect: React.FC<SearchableSelectProps> = ({
  value,
  onChange,
  options,
  placeholder = 'Cari atau pilih...',
  emptyText = 'Data tidak ditemukan.',
  disabled = false,
  loading = false,
  clearable = true,
}) => {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState('');
  const wrapperRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (wrapperRef.current && !wrapperRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  useEffect(() => {
    if (open) {
      setQuery('');
      window.setTimeout(() => inputRef.current?.focus(), 20);
    }
  }, [open]);

  const selected = useMemo(
    () => options.find((o) => o.value === value),
    [options, value]
  );

  const filtered = useMemo(() => {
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
  }, [options, query]);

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
          style={{ color: selected ? 'var(--text-primary)' : 'var(--text-muted)' }}
        >
          {loading
            ? 'Memuat daftar wilayah...'
            : selected
              ? selected.label
              : placeholder}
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

      {open && !disabled && (
        <div
          className="absolute left-0 right-0 mt-1 rounded-xl border shadow-xl overflow-hidden"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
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
              ref={inputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Ketik nama atau kode wilayah..."
              className="w-full bg-transparent text-xs outline-none"
              style={{ color: 'var(--text-primary)' }}
            />
          </div>
          <div className="max-h-56 overflow-y-auto py-1">
            {filtered.length === 0 ? (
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
                    className="w-full text-left px-3 py-2 text-xs flex items-center justify-between gap-2 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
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
        </div>
      )}
    </div>
  );
};

interface WilayahPickerProps {
  master: WilayahMaster | null;
  value: WilayahSelection;
  onChange: (next: WilayahSelection) => void;
  /** 'full' shows Provinsi -> Kabupaten -> Kecamatan -> Kelurahan; 'unit_placement' adapts to unitName */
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

  const locMode = mode === 'unit_placement' ? getUnitLocationMode(unitName) : 'kelurahan';
  const showProvOnly = mode === 'unit_placement' && locMode === 'provinsi';
  const showKabSearch =
    mode === 'unit_placement' &&
    (locMode === 'kabupaten' || locMode === 'kecamatan' || locMode === 'kelurahan' || locMode === 'pusat_optional');

  const needKecKel =
    showDetailLevels &&
    (mode === 'full' ||
      locMode === 'kecamatan' ||
      locMode === 'kelurahan' ||
      (locMode === 'kabupaten' && Boolean(value.kabId)));

  useEffect(() => {
    if (!needKecKel || !value.provId || !value.kabId) {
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
  }, [needKecKel, value.provId, value.kabId]);

  const provOptions = useMemo<SearchableOption[]>(() => {
    if (!master) return [];
    return master.provinsi.map((p) => ({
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
    return list.map((k) => ({
      value: k.id,
      label: k.nama,
      sublabel: `${k.id} · ${k.prov}`,
    }));
  }, [master, mode, value.provId]);

  const kecOptions = useMemo<SearchableOption[]>(() => {
    return kecList.map((k) => ({
      value: k.id,
      label: k.nama,
      sublabel: k.id,
    }));
  }, [kecList]);

  const kelOptions = useMemo<SearchableOption[]>(() => {
    const found = kecList.find((k) => k.id === value.kecId);
    if (!found) return [];
    return found.kelurahan.map((d) => ({
      value: d.id,
      label: d.nama,
      sublabel: d.id,
    }));
  }, [kecList, value.kecId]);

  const handleSelectProv = (provId: string) => {
    if (!master || !provId) {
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
      onChange({
        ...value,
        kabId: '',
        kabupaten: '',
        kecId: '',
        kecamatan: '',
        kelId: '',
        kelurahan: '',
        ...(mode === 'unit_placement' ? { provId: '', provinsi: '', pulauId: '', pulau: '' } : {}),
      });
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

  const handleSelectKec = (kecId: string) => {
    const kec = kecList.find((k) => k.id === kecId);
    onChange({
      ...value,
      kecId: kec?.id || '',
      kecamatan: kec?.nama || '',
      kelId: '',
      kelurahan: '',
    });
  };

  const handleSelectKel = (kelId: string) => {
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
        {showProvOnly && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                Cari & Pilih Provinsi (DPW) *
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
                Pulau (Otomatis dari Kode Wilayah)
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

        {showKabSearch && (
          <div className="space-y-3">
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                  {locMode === 'pusat_optional'
                    ? 'Kabupaten / Kota (Opsional — kosongkan untuk kode umum 99.99.99.9999)'
                    : 'Cari & Pilih Kabupaten / Kota *'}
                </label>
                {locMode === 'pusat_optional' && master && (
                  <button
                    type="button"
                    onClick={() => handleSelectKab('73.71')}
                    className="text-[11px] font-semibold underline cursor-pointer whitespace-nowrap"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Set Kota Makassar (73.71)
                  </button>
                )}
              </div>
              <SearchableSelect
                value={value.kabId || ''}
                onChange={handleSelectKab}
                options={kabOptions}
                placeholder="Ketik nama kabupaten / kota (contoh: Makassar, Merauke, Bandung)..."
                loading={!master}
                disabled={disabled}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-muted)' }}>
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
                <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-muted)' }}>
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

            {needKecKel && value.kabId && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                <div>
                  <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                    Kecamatan {locMode === 'kecamatan' || locMode === 'kelurahan' ? '(Disarankan)' : '(Opsional)'}
                  </label>
                  <SearchableSelect
                    value={value.kecId || ''}
                    onChange={handleSelectKec}
                    options={kecOptions}
                    placeholder="Pilih kecamatan..."
                    loading={loadingDetail}
                    disabled={disabled || !value.kabId}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                    Kelurahan / Desa {locMode === 'kelurahan' ? '(Disarankan)' : '(Opsional)'}
                  </label>
                  <SearchableSelect
                    value={value.kelId || ''}
                    onChange={handleSelectKel}
                    options={kelOptions}
                    placeholder={value.kecId ? 'Pilih kelurahan/desa...' : 'Pilih kecamatan dahulu'}
                    disabled={disabled || !value.kecId}
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // mode === 'full' (Provinsi -> Kabupaten -> Kecamatan -> Kelurahan)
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
                onChange={handleSelectKec}
                options={kecOptions}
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
                onChange={handleSelectKel}
                options={kelOptions}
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
