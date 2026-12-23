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

interface PerDaiNominalConfig {
  mode: NominalMode;
  percent: number;
  manualAmount: number;
}

const DEFAULT_DAI_CONFIG: PerDaiNominalConfig = {
  mode: 'full',
  percent: 50,
  manualAmount: 0,
};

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

  // Opsi perhitungan untuk baris yang menggunakan mode Persen (%)
  const [percentBase, setPercentBase] = useState<PercentBase>('sisa');
  const [roundThousands, setRoundThousands] = useState<boolean>(true);

  const defaultKeteranganForMonth = useMemo(
    () => `Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`,
    [selectedMonth]
  );
  const [defaultKeterangan, setDefaultKeterangan] = useState<string>(defaultKeteranganForMonth);

  // Selected Dai IDs + pengaturan nominal & keterangan per Dai
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [perDaiConfig, setPerDaiConfig] = useState<Record<string, PerDaiNominalConfig>>({});
  const [keteranganOverrides, setKeteranganOverrides] = useState<Record<string, string>>({});

  // Sinkronkan keterangan default & reset pengaturan nominal per Dai saat bulan berubah
  useEffect(() => {
    setDefaultKeterangan(`Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`);
    setPerDaiConfig({});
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

  const getDaiConfig = (key: string): PerDaiNominalConfig => {
    return perDaiConfig[key] || DEFAULT_DAI_CONFIG;
  };

  // Hitung nominal untuk 1 Dai sesuai pengaturan masing-masing Dai
  const computeNominalForDai = (
    row: DaiKafalahCalculationRow,
    cfg: PerDaiNominalConfig
  ): number => {
    if (cfg.mode === 'full') {
      return Math.max(0, Math.round(row.kafalahBelumTersalurkan || 0));
    }
    if (cfg.mode === 'percent') {
      const baseAmount =
        percentBase === 'tagihan'
          ? Math.max(0, row.tanggunganDpp || 0)
          : Math.max(0, row.kafalahBelumTersalurkan || 0);
      const pct = Math.max(0, Math.min(100, cfg.percent || 0));
      const raw = (baseAmount * pct) / 100;
      if (raw <= 0) return 0;
      return roundThousands ? roundToRibuan(raw) : Math.round(raw);
    }
    return Math.max(0, Math.round(cfg.manualAmount || 0));
  };

  const getEffectiveNominal = (row: DaiKafalahCalculationRow): number => {
    const key = row.daiId.toUpperCase();
    return computeNominalForDai(row, getDaiConfig(key));
  };

  const getEffectiveKeterangan = (row: DaiKafalahCalculationRow): string => {
    const key = row.daiId.toUpperCase();
    if (Object.prototype.hasOwnProperty.call(keteranganOverrides, key)) {
      return keteranganOverrides[key];
    }
    return defaultKeterangan;
  };

  const setDaiMode = (row: DaiKafalahCalculationRow, mode: NominalMode) => {
    const key = row.daiId.toUpperCase();
    setPerDaiConfig((prev) => {
      const current = prev[key] || DEFAULT_DAI_CONFIG;
      let nextManual = current.manualAmount;
      if (mode === 'manual' && current.mode !== 'manual' && current.manualAmount === 0) {
        nextManual = computeNominalForDai(row, current);
      }
      return {
        ...prev,
        [key]: {
          ...current,
          mode,
          manualAmount: nextManual,
        },
      };
    });
    setSelectedIds((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const setDaiPercent = (row: DaiKafalahCalculationRow, percent: number) => {
    const key = row.daiId.toUpperCase();
    const clamped = Math.max(0, Math.min(100, percent));
    setPerDaiConfig((prev) => {
      const current = prev[key] || DEFAULT_DAI_CONFIG;
      return {
        ...prev,
        [key]: {
          ...current,
          mode: 'percent',
          percent: clamped,
        },
      };
    });
    setSelectedIds((prev) => {
      if (prev.has(key)) return prev;
      const next = new Set(prev);
      next.add(key);
      return next;
    });
  };

  const setDaiManualAmount = (row: DaiKafalahCalculationRow, manualAmount: number) => {
    const key = row.daiId.toUpperCase();
    const safeVal = Math.max(0, Math.round(manualAmount || 0));
    setPerDaiConfig((prev) => {
      const current = prev[key] || DEFAULT_DAI_CONFIG;
      return {
        ...prev,
        [key]: {
          ...current,
          mode: 'manual',
          manualAmount: safeVal,
        },
      };
    });
    if (safeVal > 0) {
      setSelectedIds((prev) => {
        if (prev.has(key)) return prev;
        const next = new Set(prev);
        next.add(key);
        return next;
      });
    }
  };

  const customizedModeCount = useMemo(() => {
    let count = 0;
    Object.values(perDaiConfig).forEach((cfg) => {
      if (cfg.mode !== 'full') count++;
    });
    return count;
  }, [perDaiConfig]);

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
      mode: NominalMode;
    }[] = [];
    selectedIds.forEach((key) => {
      const row = rowMapById.get(key);
      if (!row) return;
      const cfg = perDaiConfig[key] || DEFAULT_DAI_CONFIG;
      const norek = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
      const nominal = computeNominalForDai(row, cfg);
      const keterangan = (
        Object.prototype.hasOwnProperty.call(keteranganOverrides, key)
          ? keteranganOverrides[key]
          : defaultKeterangan
      ).trim();
      list.push({ row, norek, nominal, keterangan, mode: cfg.mode });
    });
    list.sort((a, b) => a.row.namaDai.localeCompare(b.row.namaDai, 'id'));
    return list;
  }, [
    selectedIds,
    rowMapById,
    perDaiConfig,
    percentBase,
    roundThousands,
    keteranganOverrides,
    defaultKeterangan,
  ]);

  const proposalStats = useMemo(() => {
    let totalNominal = 0;
    let missingNorekCount = 0;
    let zeroNominalCount = 0;
    let fullCount = 0;
    let percentCount = 0;
    let manualCount = 0;
    for (const item of selectedProposalItems) {
      totalNominal += item.nominal;
      if (!item.norek) missingNorekCount++;
      if (item.nominal <= 0) zeroNominalCount++;
      if (item.mode === 'full') fullCount++;
      else if (item.mode === 'percent') percentCount++;
      else manualCount++;
    }
    return {
      count: selectedProposalItems.length,
      totalNominal,
      missingNorekCount,
      zeroNominalCount,
      fullCount,
      percentCount,
      manualCount,
    };
  }, [selectedProposalItems]);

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

    const modeBreakdownParts: string[] = [];
    if (proposalStats.fullCount > 0) modeBreakdownParts.push(`Full: ${proposalStats.fullCount} Dai`);
    if (proposalStats.percentCount > 0)
      modeBreakdownParts.push(`Persen: ${proposalStats.percentCount} Dai`);
    if (proposalStats.manualCount > 0)
      modeBreakdownParts.push(`Manual: ${proposalStats.manualCount} Dai`);

    const summaryRows = [
      { Informasi: 'Periode Kafalah', Nilai: `${formatYearMonthId(selectedMonth)} (${selectedMonth})` },
      {
        Informasi: 'Pengaturan Nominal (Per Dai)',
        Nilai: modeBreakdownParts.join(' · ') || 'Per Dai',
      },
      {
        Informasi: 'Dasar Hitung Mode Persen',
        Nilai: `${percentBase === 'tagihan' ? 'Total Tagihan Lajnah' : 'Sisa Belum Disalurkan'}${
          roundThousands ? ' (dibulatkan ke ribuan terdekat)' : ''
        }`,
      },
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
          <strong>Mode Pengajuan Penyaluran (Khusus Unduh Excel):</strong> Pilih bulan, lalu atur nominal langsung <strong>per Dai/Daiyah</strong> di tabel bawah (<em>Full</em>, <em>Persen %</em>, atau <em>Manual Rp</em>), kemudian unduh file Excel. Data di tab ini <strong>tidak langsung mencatat transaksi penyaluran</strong>—fiksasi tetap dilakukan melalui tombol <strong>Impor Massal</strong> setelah transfer selesai.
        </div>
      </div>

      {/* Panel Pengaturan Bulan, Keterangan & Ringkasan Unduh */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5">
        {/* Kiri: Bulan, Keterangan Default, dan Opsi Perhitungan Persen */}
        <div className="xl:col-span-8 surface-card p-4 space-y-3.5">
          <div
            className="flex flex-wrap items-center justify-between gap-2.5 pb-2.5 border-b"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex items-center gap-2">
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h3
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--text-primary)' }}
              >
                1. Atur Bulan, Keterangan &amp; Opsi Perhitungan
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

          {/* Keterangan Default */}
          <div>
            <label
              className="block text-[11px] font-bold mb-1"
              style={{ color: 'var(--text-secondary)' }}
            >
              Keterangan Ajuan Default (otomatis terisi di Excel, tetap bisa diedit per baris)
            </label>
            <input
              type="text"
              value={defaultKeterangan}
              onChange={(e) => setDefaultKeterangan(e.target.value)}
              placeholder={`Contoh: Ajuan Penyaluran Kafalah ${formatYearMonthId(selectedMonth)} Tahap 1`}
              className="input-field w-full text-xs"
            />
          </div>

          {/* Opsi Perhitungan untuk baris yang memilih Persen (%) */}
          <div
            className="rounded-xl border px-3 py-2.5 flex flex-wrap items-center justify-between gap-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex flex-wrap items-center gap-2.5">
              <span
                className="inline-flex items-center gap-1 text-[11px] font-bold"
                style={{ color: 'var(--text-secondary)' }}
              >
                <Percent className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Acuan Mode Persen:</span>
              </span>
              <select
                value={percentBase}
                onChange={(e) => setPercentBase(e.target.value as PercentBase)}
                className="input-field py-1 px-2.5 text-xs font-semibold"
                aria-label="Dasar perhitungan persen"
              >
                <option value="sisa">Dari Sisa Belum Disalurkan</option>
                <option value="tagihan">Dari Total Tagihan Lajnah</option>
              </select>
            </div>

            <label
              className="inline-flex items-center gap-2 text-xs cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
            >
              <input
                type="checkbox"
                checked={roundThousands}
                onChange={(e) => setRoundThousands(e.target.checked)}
                className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
              />
              <span>Bulatkan hasil persen ke ribuan terdekat</span>
            </label>
          </div>

          <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
            Pengaturan nominal dilakukan <strong>masing-masing per Dai</strong> pada kolom{' '}
            <strong style={{ color: 'var(--text-primary)' }}>Nominal Diajukan</strong> di tabel bawah: pilih{' '}
            <strong>Full</strong> (100% sisa), <strong>Persen</strong> (isi % khusus Dai tersebut), atau{' '}
            <strong>Manual</strong> (ketik nominal tertentu).
          </p>
        </div>

        {/* Kanan: Kartu Ringkasan & Tombol Download Excel */}
        <div className="xl:col-span-4 surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <span
                className="text-xs font-extrabold uppercase tracking-wider"
                style={{ color: 'var(--text-primary)' }}
              >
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
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Dai Dipilih
                </div>
                <div
                  className="text-lg font-extrabold tabular-nums mt-0.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {proposalStats.count.toLocaleString('id-ID')}
                </div>
              </div>
              <div
                className="rounded-xl border p-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Total Ajuan
                </div>
                <div
                  className="text-base sm:text-lg font-extrabold tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-400 truncate"
                  title={formatRupiah(proposalStats.totalNominal)}
                >
                  {formatRupiah(proposalStats.totalNominal)}
                </div>
              </div>
            </div>

            {proposalStats.count > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[10px] font-bold">
                {proposalStats.fullCount > 0 && (
                  <span
                    className="rounded-md border px-2 py-0.5 tabular-nums"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Full: {proposalStats.fullCount}
                  </span>
                )}
                {proposalStats.percentCount > 0 && (
                  <span
                    className="rounded-md border px-2 py-0.5 tabular-nums"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Persen: {proposalStats.percentCount}
                  </span>
                )}
                {proposalStats.manualCount > 0 && (
                  <span className="rounded-md border border-emerald-500/40 bg-emerald-500/10 px-2 py-0.5 tabular-nums text-emerald-700 dark:text-emerald-300">
                    Manual: {proposalStats.manualCount}
                  </span>
                )}
              </div>
            )}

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

            {customizedModeCount > 0 && (
              <button
                type="button"
                onClick={() => setPerDaiConfig({})}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
                title="Kembalikan pengaturan nominal semua Dai menjadi Full (100% sisa)"
              >
                <RotateCcw className="h-3 w-3" />
                <span>Reset Semua ke Full ({customizedModeCount})</span>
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
            <span
              className="text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--text-muted)' }}
            >
              Menampilkan {filteredRows.length.toLocaleString('id-ID')} Dai
            </span>
          </div>
        </div>
      </div>

      {/* Tabel Pilih Nama & Atur Nominal Per Dai */}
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
                <th className="py-3 px-3 min-w-[200px] font-bold">Nama &amp; ID Dai</th>
                <th className="py-3 px-3 min-w-[135px] font-bold">Norek Berkah</th>
                <th className="py-3 px-3 min-w-[155px] text-right font-bold">Tagihan &amp; Sisa</th>
                <th className="py-3 px-3 min-w-[270px] font-bold">Nominal Diajukan (Per Dai)</th>
                <th className="py-3 px-3 min-w-[200px] font-bold">Keterangan Excel</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {pagination.paginatedItems.length === 0 ? (
                <tr>
                  <td
                    colSpan={7}
                    className="py-10 text-center text-xs"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Tidak ada Dai/Daiyah yang sesuai dengan filter pada bulan{' '}
                    {formatYearMonthId(selectedMonth)}.
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((row, idx) => {
                  const key = row.daiId.toUpperCase();
                  const isChecked = selectedIds.has(key);
                  const norek = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
                  const cfg = getDaiConfig(key);
                  const effNominal = getEffectiveNominal(row);
                  const effKet = getEffectiveKeterangan(row);

                  return (
                    <tr
                      key={row.daiId}
                      style={isChecked ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                    >
                      <td className="py-2.5 px-3 text-center align-top pt-3.5">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleRow(row.daiId)}
                          aria-label={`Pilih ${row.namaDai}`}
                          className="h-4 w-4 rounded cursor-pointer accent-emerald-600"
                        />
                      </td>
                      <td
                        className="py-2.5 px-2 text-center align-top pt-3.5 tabular-nums font-semibold"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {pagination.startIndex + idx + 1}
                      </td>
                      <td className="py-2.5 px-3 align-top pt-3">
                        <button
                          type="button"
                          onClick={() => toggleRow(row.daiId)}
                          className="text-left cursor-pointer group"
                        >
                          <div
                            className="font-bold group-hover:underline"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {row.namaDai}
                          </div>
                          <div
                            className="text-[10px] flex flex-wrap items-center gap-1.5 mt-0.5"
                            style={{ color: 'var(--text-muted)' }}
                          >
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
                      <td className="py-2.5 px-3 whitespace-nowrap align-top pt-3.5">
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
                      <td className="py-2.5 px-3 text-right whitespace-nowrap tabular-nums align-top pt-3">
                        <div
                          className="font-bold"
                          style={{
                            color: row.kafalahBelumTersalurkan > 0 ? '#b45309' : 'var(--text-muted)',
                          }}
                        >
                          Sisa: {formatRupiah(row.kafalahBelumTersalurkan)}
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          Tagihan: {formatRupiah(row.tanggunganDpp)} · Masuk:{' '}
                          {formatRupiah(row.kafalahDisalurkan)}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top">
                        <div className="space-y-1.5">
                          {/* Pilihan Mode Nominal khusus Dai ini */}
                          <div
                            className="inline-grid grid-cols-3 rounded-lg border p-0.5 gap-0.5 w-full"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface-muted)',
                            }}
                          >
                            {(
                              [
                                { id: 'full' as const, label: 'Full', icon: Wallet },
                                { id: 'percent' as const, label: 'Persen', icon: Percent },
                                { id: 'manual' as const, label: 'Manual', icon: Banknote },
                              ]
                            ).map((opt) => {
                              const Icon = opt.icon;
                              const isActive = cfg.mode === opt.id;
                              return (
                                <button
                                  key={opt.id}
                                  type="button"
                                  onClick={() => setDaiMode(row, opt.id)}
                                  className="inline-flex items-center justify-center gap-1 rounded-md px-2 py-1 text-[11px] font-bold transition-all cursor-pointer"
                                  style={
                                    isActive
                                      ? {
                                          backgroundColor: 'var(--bg-surface)',
                                          color: 'var(--accent-primary)',
                                          boxShadow: '0 1px 2px rgba(0,0,0,0.08)',
                                        }
                                      : {
                                          color: 'var(--text-muted)',
                                        }
                                  }
                                >
                                  <Icon className="h-3 w-3 shrink-0" />
                                  <span>{opt.label}</span>
                                </button>
                              );
                            })}
                          </div>

                          {/* Nilai Nominal sesuai mode yang dipilih untuk Dai ini */}
                          {cfg.mode === 'full' && (
                            <div
                              className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface)',
                              }}
                            >
                              <span
                                className="text-xs font-extrabold tabular-nums"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {formatRupiah(effNominal)}
                              </span>
                              <span
                                className="text-[10px] font-semibold"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                100% sisa
                              </span>
                            </div>
                          )}

                          {cfg.mode === 'percent' && (
                            <div className="flex items-center gap-2">
                              <div className="relative w-24 shrink-0">
                                <NumericInput
                                  value={cfg.percent}
                                  min={0}
                                  max={100}
                                  emptyFallback={0}
                                  onValueChange={(v) => setDaiPercent(row, v)}
                                  placeholder="50"
                                  className="input-field w-full pl-2.5 pr-6 py-1.5 text-xs font-bold tabular-nums"
                                  aria-label={`Persentase nominal untuk ${row.namaDai}`}
                                />
                                <span
                                  className="absolute right-2 top-1/2 -translate-y-1/2 text-[11px] font-bold pointer-events-none"
                                  style={{ color: 'var(--text-muted)' }}
                                >
                                  %
                                </span>
                              </div>
                              <div
                                className="flex-1 rounded-lg border px-2.5 py-1.5 text-right text-xs font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 truncate"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-surface)',
                                }}
                                title={`Hasil ${cfg.percent}% dari ${
                                  percentBase === 'tagihan' ? 'Tagihan Lajnah' : 'Sisa Tagihan'
                                }: ${formatRupiah(effNominal)}`}
                              >
                                {formatRupiah(effNominal)}
                              </div>
                            </div>
                          )}

                          {cfg.mode === 'manual' && (
                            <div className="relative">
                              <span
                                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-[11px] font-bold pointer-events-none"
                                style={{ color: 'var(--text-muted)' }}
                              >
                                Rp
                              </span>
                              <NumericInput
                                value={cfg.manualAmount}
                                min={0}
                                formatThousands
                                emptyFallback={0}
                                onValueChange={(v) => setDaiManualAmount(row, v)}
                                placeholder="Ketik nominal..."
                                className="input-field w-full pl-8 pr-2.5 py-1.5 text-xs font-bold tabular-nums"
                                aria-label={`Nominal manual untuk ${row.namaDai}`}
                              />
                            </div>
                          )}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 align-top pt-3">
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
