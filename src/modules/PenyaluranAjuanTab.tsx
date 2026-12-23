import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  FileSpreadsheet,
  Info,
  Percent,
  RotateCcw,
  Search,
  Sparkles,
  Wallet,
  X,
} from 'lucide-react';
import {
  TablePagination,
  useTablePagination,
} from '../components/DataTableControls';
import { NumericInput } from '../components/NumericInput';
import type { KelompokDai } from '../types/sapadai';
import { formatRupiah, roundToRibuan } from '../utils/formatters';
import type { DaiKafalahCalculationRow } from '../utils/kafalahCalculation';
import { formatYearMonthId } from '../utils/kafalahTanggunganHelpers';
import { normalizeDigitsOnly } from '../utils/profileHelpers';

interface PenyaluranAjuanTabProps {
  selectedMonth: string;
  availableMonths: string[];
  onChangeMonth: (ym: string) => void;
  onStepMonth: (delta: number) => void;
  rows: DaiKafalahCalculationRow[];
  kelompokList: KelompokDai[];
  canFilterBothGenders: boolean;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

type NominalMode = 'full' | 'percent' | 'manual';
type PercentBase = 'sisa' | 'tagihan';

export const PenyaluranAjuanTab: React.FC<PenyaluranAjuanTabProps> = ({
  selectedMonth,
  availableMonths,
  onChangeMonth,
  onStepMonth,
  rows,
  kelompokList,
  canFilterBothGenders,
  onToast,
}) => {
  // Filter state
  const [search, setSearch] = useState('');
  const [keaktifanFilter, setKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [kelompokFilter, setKelompokFilter] = useState<string>('ALL');
  const [terminFilter, setTerminFilter] = useState<string>('ALL');
  const [rekeningFilter, setRekeningFilter] = useState<'ALL' | 'ADA' | 'KOSONG'>('ALL');
  const [viewScope, setViewScope] = useState<'ADA_SISA' | 'ALL' | 'SELECTED'>('ADA_SISA');

  // Proposal nominal controls
  const [nominalMode, setNominalMode] = useState<NominalMode>('full');
  const [percentValue, setPercentValue] = useState<number>(50);
  const [percentBase, setPercentBase] = useState<PercentBase>('sisa');
  const [roundThousands, setRoundThousands] = useState<boolean>(true);
  const [manualUniformNominal, setManualUniformNominal] = useState<number>(0);

  const defaultKeteranganForMonth = useMemo(
    () => `Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`,
    [selectedMonth]
  );
  const [defaultKeterangan, setDefaultKeterangan] = useState<string>(defaultKeteranganForMonth);

  // Selected Dai IDs + per-Dai manual overrides (nominal & keterangan)
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [nominalOverrides, setNominalOverrides] = useState<Record<string, number>>({});
  const [keteranganOverrides, setKeteranganOverrides] = useState<Record<string, string>>({});

  // Sinkronkan keterangan default & reset override nominal saat bulan berubah
  useEffect(() => {
    setDefaultKeterangan(`Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`);
    setNominalOverrides({});
  }, [selectedMonth]);

  // Daftar termin unik dari data bulan ini
  const terminOptions = useMemo(() => {
    const set = new Set<string>();
    rows.forEach((r) => {
      const t = (r.terminLabel || '').trim();
      if (t) set.add(t);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [rows]);

  const rowMapById = useMemo(() => {
    const map = new Map<string, DaiKafalahCalculationRow>();
    rows.forEach((r) => map.set(r.daiId.toUpperCase(), r));
    return map;
  }, [rows]);

  // Hitung nominal default untuk 1 Dai berdasarkan mode aktif
  const computeAutoNominal = (row: DaiKafalahCalculationRow): number => {
    if (nominalMode === 'full') {
      return Math.max(0, Math.round(row.kafalahBelumTersalurkan || 0));
    }
    if (nominalMode === 'percent') {
      const baseAmount =
        percentBase === 'tagihan'
          ? Math.max(0, row.tanggunganDpp || 0)
          : Math.max(0, row.kafalahBelumTersalurkan || 0);
      const raw = (baseAmount * Math.max(0, Math.min(100, percentValue))) / 100;
      if (raw <= 0) return 0;
      return roundThousands ? roundToRibuan(raw) : Math.round(raw);
    }
    // manual
    return Math.max(0, Math.round(manualUniformNominal || 0));
  };

  const getEffectiveNominal = (row: DaiKafalahCalculationRow): number => {
    const key = row.daiId.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(nominalOverrides, key)) {
      return Math.max(0, Math.round(nominalOverrides[key] || 0));
    }
    return computeAutoNominal(row);
  };

  const getEffectiveKeterangan = (row: DaiKafalahCalculationRow): string => {
    const key = row.daiId.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(keteranganOverrides, key)) {
      return keteranganOverrides[key];
    }
    return defaultKeterangan;
  };

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizeDigitsOnly(search);
    const activeKelompok =
      kelompokFilter !== 'ALL' ? kelompokList.find((k) => k.id === kelompokFilter) : null;
    const activeKelompokSet = activeKelompok
      ? new Set(activeKelompok.memberIds.map((id) => String(id).trim().toUpperCase()))
      : null;

    return rows.filter((row) => {
      const key = row.daiId.toUpperCase();
      const isAktif = (row.user.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif';
      if (keaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (keaktifanFilter === 'NONAKTIF' && isAktif) return false;
      if (canFilterBothGenders && genderFilter !== 'ALL' && row.gender !== genderFilter) {
        return false;
      }
      if (activeKelompokSet && !activeKelompokSet.has(key)) return false;

      const t = (row.terminLabel || '').trim();
      if (terminFilter === '__NONE__' && t) return false;
      if (terminFilter !== 'ALL' && terminFilter !== '__NONE__' && t !== terminFilter) {
        return false;
      }

      const rekClean = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
      if (rekeningFilter === 'ADA' && !rekClean) return false;
      if (rekeningFilter === 'KOSONG' && rekClean) return false;

      if (viewScope === 'ADA_SISA' && row.kafalahBelumTersalurkan <= 0) return false;
      if (viewScope === 'SELECTED' && !selectedIds.has(key)) return false;

      if (q) {
        const hay = [
          row.namaDai,
          row.daiId,
          rekClean,
          row.provinsiPenempatan,
          row.kabupatenPenempatan,
          row.unitPenempatan,
          row.terminLabel,
        ]
          .join(' ')
          .toLowerCase();
        const matchText = hay.includes(q);
        const matchDigits = qDigits.length >= 3 && rekClean.includes(qDigits);
        if (!matchText && !matchDigits) return false;
      }
      return true;
    });
  }, [
    rows,
    search,
    keaktifanFilter,
    canFilterBothGenders,
    genderFilter,
    kelompokFilter,
    kelompokList,
    terminFilter,
    rekeningFilter,
    viewScope,
    selectedIds,
  ]);

  const rowsWithRemainingInScope = useMemo(
    () => filteredRows.filter((r) => r.kafalahBelumTersalurkan > 0),
    [filteredRows]
  );

  const pagination = useTablePagination(filteredRows, {
    defaultPageSize: 20,
    resetDeps: [
      selectedMonth,
      search,
      keaktifanFilter,
      genderFilter,
      kelompokFilter,
      terminFilter,
      rekeningFilter,
      viewScope,
    ],
  });

  const pageKeys = useMemo(
    () => pagination.paginatedItems.map((r) => r.daiId.toUpperCase()),
    [pagination.paginatedItems]
  );
  const allPageSelected = pageKeys.length > 0 && pageKeys.every((k) => selectedIds.has(k));
  const somePageSelected = pageKeys.some((k) => selectedIds.has(k)) && !allPageSelected;

  const toggleRow = (daiId: string) => {
    const key = daiId.toUpperCase();
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const toggleCurrentPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageKeys.forEach((k) => next.delete(k));
      } else {
        pageKeys.forEach((k) => next.add(k));
      }
      return next;
    });
  };

  const selectAllFiltered = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      filteredRows.forEach((r) => next.add(r.daiId.toUpperCase()));
      return next;
    });
  };

  const selectAllWithRemaining = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      rowsWithRemainingInScope.forEach((r) => next.add(r.daiId.toUpperCase()));
      return next;
    });
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  // Ringkasan ajuan untuk seluruh Dai yang dipilih
  const selectedProposalItems = useMemo(() => {
    const list: {
      row: DaiKafalahCalculationRow;
      norek: string;
      nominal: number;
      keterangan: string;
    }[] = [];
    selectedIds.forEach((key) => {
      const row = rowMapById.get(key);
      if (!row) return;
      const norek = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
      const nominal = getEffectiveNominal(row);
      const keterangan = getEffectiveKeterangan(row).trim();
      list.push({ row, norek, nominal, keterangan });
    });
    list.sort((a, b) => a.row.namaDai.localeCompare(b.row.namaDai, 'id'));
    return list;
  }, [
    selectedIds,
    rowMapById,
    nominalMode,
    percentValue,
    percentBase,
    roundThousands,
    manualUniformNominal,
    nominalOverrides,
    keteranganOverrides,
    defaultKeterangan,
  ]);

  const proposalStats = useMemo(() => {
    let totalNominal = 0;
    let missingNorekCount = 0;
    let zeroNominalCount = 0;
    for (const item of selectedProposalItems) {
      totalNominal += item.nominal;
      if (!item.norek) missingNorekCount++;
      if (item.nominal <= 0) zeroNominalCount++;
    }
    return {
      count: selectedProposalItems.length,
      totalNominal,
      missingNorekCount,
      zeroNominalCount,
      overrideCount: Object.keys(nominalOverrides).length,
    };
  }, [selectedProposalItems, nominalOverrides]);

  const handleDownloadProposalExcel = () => {
    if (selectedProposalItems.length === 0) {
      onToast('error', 'Pilih minimal 1 Dai/Daiyah terlebih dahulu untuk diunduh.');
      return;
    }

    const excelRows = selectedProposalItems.map((item) => ({
      Nama: item.row.namaDai,
      ID_Dai: item.row.daiId,
      Norek_Berkah: item.norek || '',
      Nominal: item.nominal,
      Keterangan: item.keterangan || defaultKeterangan,
      Bulan: selectedMonth,
    }));

    const ws = XLSX.utils.json_to_sheet(excelRows, {
      header: ['Nama', 'ID_Dai', 'Norek_Berkah', 'Nominal', 'Keterangan', 'Bulan'],
    });
    ws['!cols'] = [
      { wch: 32 },
      { wch: 20 },
      { wch: 20 },
      { wch: 16 },
      { wch: 38 },
      { wch: 14 },
    ];

    // Paksa kolom ID_Dai, Norek_Berkah, dan Bulan sebagai teks agar angka 0 di depan tidak hilang
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:F2');
    for (let r = 1; r <= range.e.r; r++) {
      for (const c of [1, 2, 5]) {
        const addr = XLSX.utils.encode_cell({ r, c });
        if (ws[addr]) {
          ws[addr].t = 's';
          ws[addr].z = '@';
        }
      }
      const nomAddr = XLSX.utils.encode_cell({ r, c: 3 });
      if (ws[nomAddr]) {
        ws[nomAddr].z = '#,##0';
      }
    }

    const modeLabel =
      nominalMode === 'full'
        ? 'Full (100% Sisa Tagihan)'
        : nominalMode === 'percent'
          ? `Persen (${percentValue}% dari ${percentBase === 'tagihan' ? 'Tagihan Lajnah' : 'Sisa Tagihan'})`
          : 'Input Manual';

    const summaryRows = [
      { Informasi: 'Periode Kafalah', Nilai: `${formatYearMonthId(selectedMonth)} (${selectedMonth})` },
      { Informasi: 'Mode Perhitungan Nominal', Nilai: modeLabel },
      { Informasi: 'Jumlah Dai / Daiyah Diajukan', Nilai: selectedProposalItems.length },
      { Informasi: 'Total Nominal Diajukan (Rp)', Nilai: proposalStats.totalNominal },
      { Informasi: 'Belum Memiliki Norek Berkah', Nilai: proposalStats.missingNorekCount },
      {
        Informasi: 'Catatan',
        Nilai:
          'File ini khusus pengajuan transfer. Fiksasi pencatatan penyaluran tetap dilakukan melalui fitur Impor Massal setelah transfer selesai.',
      },
    ];
    const wsSummary = XLSX.utils.json_to_sheet(summaryRows);
    wsSummary['!cols'] = [{ wch: 30 }, { wch: 64 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Ajuan_Penyaluran');
    XLSX.utils.book_append_sheet(wb, wsSummary, 'Ringkasan');
    XLSX.writeFile(wb, `Ajuan_Penyaluran_Kafalah_${selectedMonth}.xlsx`);

    onToast(
      'success',
      `File Excel ajuan penyaluran (${selectedProposalItems.length} Dai · ${formatRupiah(
        proposalStats.totalNominal
      )}) berhasil diunduh. Fiksasi penyaluran tetap dilakukan lewat Impor Massal.`
    );
  };

  return (
    <div className="space-y-4">
      {/* Info Banner */}
      <div
        className="rounded-xl border px-4 py-3 flex items-start gap-2.5 text-xs"
        style={{
          borderColor: 'var(--accent-primary)',
          backgroundColor: 'var(--accent-soft)',
          color: 'var(--text-primary)',
        }}
      >
        <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
        <div className="leading-relaxed">
          <strong>Mode Pengajuan Penyaluran (Khusus Unduh Excel):</strong> Pilih bulan, centang nama Dai/Daiyah, atur nominal (<em>Full</em>, <em>Persen</em>, atau <em>Manual</em>), lalu unduh file Excel. Data di tab ini <strong>tidak langsung mencatat transaksi penyaluran</strong>—fiksasi tetap dilakukan melalui tombol <strong>Impor Massal</strong> setelah transfer selesai.
        </div>
      </div>

      {/* Panel Pengaturan Bulan, Mode Nominal, & Ringkasan Unduh */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        {/* Kiri: Pengaturan Nominal & Keterangan */}
        <div className="xl:col-span-8 surface-card p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h3 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                1. Atur Bulan, Nominal Ajuan &amp; Keterangan
              </h3>
            </div>

            {/* Pemilih Bulan Langsung */}
            <div
              className="inline-flex items-center rounded-xl border p-0.5 gap-0.5"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => onStepMonth(-1)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title="Bulan Sebelumnya"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div className="inline-flex items-center gap-1.5 px-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <select
                  value={selectedMonth}
                  onChange={(e) => onChangeMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold cursor-pointer focus:outline-none pr-1"
                  style={{ color: 'var(--text-primary)' }}
                  aria-label="Pilih Bulan Ajuan Kafalah"
                >
                  {Array.from(new Set([selectedMonth, ...availableMonths]))
                    .sort((a, b) => b.localeCompare(a))
                    .map((ym) => (
                      <option key={ym} value={ym} style={{ color: '#0f172a' }}>
                        {formatYearMonthId(ym)}
                      </option>
                    ))}
                </select>
              </div>
              <button
                type="button"
                onClick={() => onStepMonth(1)}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                style={{ color: 'var(--text-secondary)' }}
                title="Bulan Berikutnya"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* 3 Pilihan Mode Nominal */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {(
              [
                {
                  key: 'full' as const,
                  title: 'Full (100% Sisa)',
                  desc: 'Otomatis sesuai sisa tagihan masing-masing Dai',
                  icon: Wallet,
                },
                {
                  key: 'percent' as const,
                  title: 'Persen (%)',
                  desc: 'Hitung sekian persen dari sisa / total tagihan',
                  icon: Percent,
                },
                {
                  key: 'manual' as const,
                  title: 'Input Manual (Rp)',
                  desc: 'Ketik nominal seragam atau atur bebas per Dai',
                  icon: Banknote,
                },
              ]
            ).map((opt) => {
              const Icon = opt.icon;
              const active = nominalMode === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  onClick={() => {
                    setNominalMode(opt.key);
                    setNominalOverrides({});
                  }}
                  className="rounded-xl border p-2.5 text-left transition-all cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  }}
                >
                  <div className="flex items-center gap-1.5">
                    <Icon
                      className="h-3.5 w-3.5 shrink-0"
                      style={{ color: active ? 'var(--accent-primary)' : 'var(--text-muted)' }}
                    />
                    <span
                      className="text-xs font-bold"
                      style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                    >
                      {opt.title}
                    </span>
                  </div>
                  <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {opt.desc}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Parameter Sesuai Mode + Keterangan */}
          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
            {nominalMode === 'percent' && (
              <>
                <div className="sm:col-span-3">
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Persentase (%)
                  </label>
                  <div className="relative">
                    <NumericInput
                      value={percentValue}
                      min={0}
                      max={100}
                      emptyFallback={0}
                      onValueChange={(v) => {
                        setPercentValue(v);
                        setNominalOverrides({});
                      }}
                      placeholder="Contoh: 50"
                      className="input-field w-full pr-7 text-xs font-bold tabular-nums"
                    />
                    <span
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-xs font-bold pointer-events-none"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      %
                    </span>
                  </div>
                </div>
                <div className="sm:col-span-4">
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Dasar Perhitungan
                  </label>
                  <select
                    value={percentBase}
                    onChange={(e) => {
                      setPercentBase(e.target.value as PercentBase);
                      setNominalOverrides({});
                    }}
                    className="input-field w-full text-xs font-semibold"
                  >
                    <option value="sisa">Dari Sisa Belum Disalurkan</option>
                    <option value="tagihan">Dari Total Tagihan Lajnah</option>
                  </select>
                </div>
                <div className="sm:col-span-5 flex items-center pb-1.5">
                  <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={roundThousands}
                      onChange={(e) => {
                        setRoundThousands(e.target.checked);
                        setNominalOverrides({});
                      }}
                      className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
                    />
                    <span>Bulatkan ke ribuan terdekat</span>
                  </label>
                </div>
              </>
            )}

            {nominalMode === 'manual' && (
              <div className="sm:col-span-5">
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Nominal Seragam (Opsional — atau ubah langsung per Dai di tabel)
                </label>
                <div className="relative">
                  <span
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold pointer-events-none"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Rp
                  </span>
                  <NumericInput
                    value={manualUniformNominal}
                    min={0}
                    formatThousands
                    emptyFallback={0}
                    onValueChange={(v) => {
                      setManualUniformNominal(v);
                      setNominalOverrides({});
                    }}
                    placeholder="Contoh: 500.000"
                    className="input-field w-full pl-9 text-xs font-bold tabular-nums"
                  />
                </div>
              </div>
            )}

            <div className={nominalMode === 'manual' ? 'sm:col-span-7' : 'sm:col-span-12'}>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Keterangan Ajuan (otomatis terisi di Excel, bisa juga diedit per baris)
              </label>
              <input
                type="text"
                value={defaultKeterangan}
                onChange={(e) => setDefaultKeterangan(e.target.value)}
                placeholder={`Contoh: Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)} Tahap 1`}
                className="input-field w-full text-xs"
              />
            </div>
          </div>
        </div>

        {/* Kanan: Kartu Ringkasan & Tombol Download Excel */}
        <div className="xl:col-span-4 surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Ringkasan Ajuan Excel
              </span>
              <span
                className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                {formatYearMonthId(selectedMonth)}
              </span>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div
                className="rounded-xl border p-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Dai Dipilih
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {proposalStats.count.toLocaleString('id-ID')}
                </div>
              </div>
              <div
                className="rounded-xl border p-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Total Ajuan
                </div>
                <div className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400 truncate" title={formatRupiah(proposalStats.totalNominal)}>
                  {formatRupiah(proposalStats.totalNominal)}
                </div>
              </div>
            </div>

            {(proposalStats.missingNorekCount > 0 || proposalStats.zeroNominalCount > 0) && (
              <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-800 dark:text-amber-300 space-y-0.5">
                {proposalStats.missingNorekCount > 0 && (
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{proposalStats.missingNorekCount} Dai terpilih belum punya Norek Berkah</span>
                  </div>
                )}
                {proposalStats.zeroNominalCount > 0 && (
                  <div className="flex items-center gap-1.5 font-semibold">
                    <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                    <span>{proposalStats.zeroNominalCount} Dai terpilih nominal ajuannya Rp 0</span>
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="space-y-1.5">
            <button
              type="button"
              disabled={proposalStats.count === 0}
              onClick={handleDownloadProposalExcel}
              className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed"
            >
              <FileSpreadsheet className="h-4 w-4" />
              <span>Unduh Excel Ajuan ({proposalStats.count} Dai)</span>
              <Download className="h-3.5 w-3.5" />
            </button>
            <p className="text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
              Kolom Excel: Nama · ID Dai · Norek Berkah · Nominal · Keterangan · Bulan
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Quick Select Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-12 gap-2.5">
          {/* Pencarian Nama / ID / Norek */}
          <div className="relative xl:col-span-4">
            <Search
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama Dai/Daiyah, ID, Norek Berkah, wilayah, termin..."
              className="input-field w-full pl-9 pr-3 py-2 text-xs"
            />
          </div>

          <select
            value={viewScope}
            onChange={(e) => setViewScope(e.target.value as 'ADA_SISA' | 'ALL' | 'SELECTED')}
            className="input-field xl:col-span-2 text-xs font-semibold"
            aria-label="Filter Sisa Tagihan"
          >
            <option value="ADA_SISA">Ada Sisa Tagihan</option>
            <option value="ALL">Semua Dai</option>
            <option value="SELECTED">Hanya Terpilih ({selectedIds.size})</option>
          </select>

          <select
            value={keaktifanFilter}
            onChange={(e) => setKeaktifanFilter(e.target.value as 'AKTIF' | 'ALL' | 'NONAKTIF')}
            className="input-field xl:col-span-2 text-xs font-semibold"
            aria-label="Filter Keaktifan"
          >
            <option value="AKTIF">Dai Aktif</option>
            <option value="ALL">Semua Keaktifan</option>
            <option value="NONAKTIF">Nonaktif</option>
          </select>

          {terminOptions.length > 0 && (
            <select
              value={terminFilter}
              onChange={(e) => setTerminFilter(e.target.value)}
              className="input-field xl:col-span-2 text-xs font-semibold"
              aria-label="Filter Termin"
            >
              <option value="ALL">Semua Termin</option>
              {terminOptions.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
              <option value="__NONE__">Tanpa Termin</option>
            </select>
          )}

          {kelompokList.length > 0 && (
            <select
              value={kelompokFilter}
              onChange={(e) => setKelompokFilter(e.target.value)}
              className="input-field xl:col-span-2 text-xs font-semibold"
              aria-label="Filter Kelompok"
            >
              <option value="ALL">Semua Kelompok</option>
              {kelompokList.map((k) => (
                <option key={k.id} value={k.id}>
                  {k.namaKelompok}
                </option>
              ))}
            </select>
          )}

          {canFilterBothGenders && (
            <select
              value={genderFilter}
              onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
              className="input-field xl:col-span-2 text-xs font-semibold"
              aria-label="Filter Gender"
            >
              <option value="ALL">Dai &amp; Daiyah</option>
              <option value="L">Dai (L)</option>
              <option value="P">Daiyah (P)</option>
            </select>
          )}

          <select
            value={rekeningFilter}
            onChange={(e) => setRekeningFilter(e.target.value as 'ALL' | 'ADA' | 'KOSONG')}
            className="input-field xl:col-span-2 text-xs font-semibold"
            aria-label="Filter Rekening"
          >
            <option value="ALL">Semua Norek</option>
            <option value="ADA">Ada Norek Berkah</option>
            <option value="KOSONG">Belum Ada Norek</option>
          </select>
        </div>

        {/* Baris Tombol Pilih Cepat */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-xs">
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={rowsWithRemainingInScope.length === 0}
              onClick={selectAllWithRemaining}
              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-45 transition-colors hover:opacity-85"
              style={{
                borderColor: 'var(--accent-primary)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <CheckSquare className="h-3.5 w-3.5" />
              <span>Pilih Semua yang Ada Sisa ({rowsWithRemainingInScope.length})</span>
            </button>

            {filteredRows.length > rowsWithRemainingInScope.length && (
              <button
                type="button"
                onClick={selectAllFiltered}
                className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>Pilih Semua di Filter ({filteredRows.length})</span>
              </button>
            )}

            {proposalStats.overrideCount > 0 && (
              <button
                type="button"
                onClick={() => setNominalOverrides({})}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                title="Kembalikan semua nominal yang diubah manual mengikuti mode aktif"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Ubah Manual ({proposalStats.overrideCount})</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            {selectedIds.size > 0 && (
              <button
                type="button"
                onClick={clearSelection}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <X className="h-3 w-3" />
                <span>Kosongkan Pilihan ({selectedIds.size})</span>
              </button>
            )}
            <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Menampilkan {filteredRows.length.toLocaleString('id-ID')} Dai
            </span>
          </div>
        </div>
      </div>

      {/* Tabel Pilih Nama & Nominal Ajuan */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = somePageSelected;
                    }}
                    onChange={toggleCurrentPage}
                    aria-label="Pilih semua di halaman ini"
                    className="h-4 w-4 rounded cursor-pointer accent-emerald-600"
                  />
                </th>
                <th className="py-3 px-2 w-10 text-center font-bold">No.</th>
                <th className="py-3 px-3 min-w-[205px] font-bold">Nama &amp; ID Dai</th>
                <th className="py-3 px-3 min-w-[140px] font-bold">Norek Berkah</th>
                <th className="py-3 px-3 min-w-[155px] text-right font-bold">Tagihan &amp; Sisa</th>
                <th className="py-3 px-3 min-w-[185px] font-bold">Nominal Diajukan (Rp)</th>
                <th className="py-3 px-3 min-w-[210px] font-bold">Keterangan Excel</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {pagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada Dai/Daiyah yang sesuai dengan filter pada bulan {formatYearMonthId(selectedMonth)}.
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((row, idx) => {
                  const key = row.daiId.toUpperCase();
                  const isChecked = selectedIds.has(key);
                  const norek = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
                  const effNominal = getEffectiveNominal(row);
                  const isOverridden = Object.prototype.hasOwnProperty.call(nominalOverrides, key);
                  const effKet = getEffectiveKeterangan(row);

                  return (
                    <tr
                      key={row.daiId}
                      style={isChecked ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                    >
                      <td className="py-2.5 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRow(row.daiId)}
                          aria-label={`Pilih ${row.namaDai}`}
                          className="h-4 w-4 rounded cursor-pointer accent-emerald-600"
                        />
                      </td>
                      <td className="py-2.5 px-2 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {pagination.startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => toggleRow(row.daiId)}
                          className="text-left cursor-pointer group"
                        >
                          <div className="font-bold group-hover:underline" style={{ color: 'var(--text-primary)' }}>
                            {row.namaDai}
                          </div>
                          <div className="text-[10px] flex flex-wrap items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                            <span className="font-mono-code">{row.daiId}</span>
                            {row.terminLabel && (
                              <span className="rounded px-1.5 py-0.2 bg-sky-500/12 text-sky-700 dark:text-sky-300 font-semibold">
                                {row.terminLabel}
                              </span>
                            )}
                            {row.provinsiPenempatan && <span>· {row.provinsiPenempatan}</span>}
                          </div>
                        </button>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {norek ? (
                          <span className="inline-flex items-center gap-1 font-mono-code text-xs font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                            <CreditCard className="h-3.5 w-3.5 shrink-0" />
                            <span>{norek}</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700 dark:text-amber-300">
                            <AlertTriangle className="h-3 w-3 shrink-0" />
                            <span>Belum diisi</span>
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums">
                        <div className="font-bold" style={{ color: row.kafalahBelumTersalurkan > 0 ? '#b45309' : 'var(--text-muted)' }}>
                          Sisa: {formatRupiah(row.kafalahBelumTersalurkan)}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          Tagihan: {formatRupiah(row.tanggunganDpp)} · Masuk: {formatRupiah(row.kafalahDisalurkan)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex items-center gap-1.5">
                          <div className="relative flex-1 min-w-[130px]">
                            <span
                              className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold pointer-events-none"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              Rp
                            </span>
                            <NumericInput
                              value={effNominal}
                              min={0}
                              formatThousands
                              emptyFallback={0}
                              onValueChange={(v) => {
                                setNominalOverrides((prev) => ({ ...prev, [key]: v }));
                                if (!isChecked && v > 0) {
                                  setSelectedIds((prev) => new Set(prev).add(key));
                                }
                              }}
                              className="input-field w-full pl-8 pr-2 py-1.5 text-xs font-bold tabular-nums"
                              aria-label={`Nominal diajukan untuk ${row.namaDai}`}
                            />
                          </div>
                          {isOverridden && (
                            <button
                              type="button"
                              onClick={() =>
                                setNominalOverrides((prev) => {
                                  const next = { ...prev };
                                  delete next[key];
                                  return next;
                                })
                              }
                              className="p-1.5 rounded-lg border cursor-pointer shrink-0 hover:opacity-80"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                              title="Kembalikan mengikuti mode otomatis"
                            >
                              <RotateCcw className="h-3 w-3" />
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <input
                          type="text"
                          value={effKet}
                          onChange={(e) => {
                            const val = e.target.value;
                            setKeteranganOverrides((prev) => ({ ...prev, [key]: val }));
                          }}
                          placeholder={defaultKeterangan}
                          className="input-field w-full py-1.5 px-2.5 text-xs"
                          aria-label={`Keterangan untuk ${row.namaDai}`}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={pagination.page}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="Dai/Daiyah"
        />
      </div>
    </div>
  );
};
