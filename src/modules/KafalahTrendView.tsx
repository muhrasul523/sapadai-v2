import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  BarChart3,
  Building2,
  Calendar,
  Download,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import {
  SortableHeader,
  TablePagination,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import {
  PeriodRangeControlBar,
  type DisplayViewMode,
} from '../components/PeriodRangeControlBar';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { sortProvinsiByCode } from '../services/wilayahService';
import type {
  AuthRole,
  HistoricalArchiveRecord,
  KafalahRecord,
  KafalahTanggunganRule,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  PlacementHistoryItem,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, formatRupiah, roundToRibuan } from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';
import {
  buildHistoricalKafalahRow,
  resolveMonthsByRangePreset,
  type PeriodRangePreset,
} from '../utils/historicalArchiveHelpers';
import {
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import { formatYearMonthId } from '../utils/kafalahTanggunganHelpers';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';

export type KafalahTrendMetricKey =
  | 'totalKafalah'
  | 'tanggunganDpp'
  | 'tanggunganPihakLain'
  | 'tanggunganPersaudaraan'
  | 'tunjanganKinerja'
  | 'bonusKud'
  | 'tunjanganWilayah'
  | 'potonganIzin';

const METRIC_OPTIONS: {
  key: KafalahTrendMetricKey;
  label: string;
  shortLabel: string;
  color: string;
}[] = [
  { key: 'totalKafalah', label: 'Total Kafalah', shortLabel: 'Total Kafalah', color: '#0d9488' },
  { key: 'tanggunganDpp', label: 'Tanggungan Lajnah Dai', shortLabel: 'Lajnah Dai', color: '#0f766e' },
  { key: 'tanggunganPihakLain', label: 'Tanggungan DPW/DPD', shortLabel: 'DPW/DPD', color: '#4f46e5' },
  { key: 'tanggunganPersaudaraan', label: 'Persaudaraan', shortLabel: 'Persaudaraan', color: '#0284c7' },
  { key: 'tunjanganKinerja', label: 'Tunjangan Kinerja', shortLabel: 'Tunj. Kinerja', color: '#10b981' },
  { key: 'bonusKud', label: 'Bonus KUD', shortLabel: 'Bonus KUD', color: '#d97706' },
  { key: 'tunjanganWilayah', label: 'Tunjangan Wilayah', shortLabel: 'Tunj. Wilayah', color: '#0ea5e9' },
  { key: 'potonganIzin', label: 'Izin', shortLabel: 'Izin', color: '#e11d48' },
];

const SHORT_MONTHS_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

function formatShortYm(ym: string): string {
  const parts = ym.split('-');
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const monthIdx = Number(parts[1]) - 1;
  if (!year || monthIdx < 0 || monthIdx > 11) return ym;
  return `${SHORT_MONTHS_ID[monthIdx]} ${year}`;
}

function formatCompactRp(value: number): string {
  const abs = Math.abs(value);
  if (abs >= 1_000_000_000) {
    return `${(value / 1_000_000_000).toFixed(1).replace('.', ',')} M`;
  }
  if (abs >= 1_000_000) {
    return `${(value / 1_000_000).toFixed(abs >= 10_000_000 ? 0 : 1).replace('.', ',')} jt`;
  }
  if (abs >= 1_000) {
    return `${Math.round(value / 1_000)} rb`;
  }
  return formatNumberId(value);
}

interface KafalahTrendViewProps {
  role: AuthRole;
  scopedUsers: UserAccount[];
  availableMonthsAsc: string[];
  reportMaps: {
    byDaiAndYm: Map<string, KinerjaReportRecord>;
    latestAnyByDai: Map<string, KinerjaReportRecord>;
  };
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  verifikasiList: KinerjaVerifikasiRecord[];
  leaves: LeaveRequest[];
  placementHistory: PlacementHistoryItem[];
  kafalahRecords: KafalahRecord[];
  quotaCutiSemester: number;
  historicalByDaiYm?: Map<string, HistoricalArchiveRecord>;
  onSelectDetailRow: (row: DaiKafalahCalculationRow) => void;
  onToast: (msg: string) => void;
}

export const KafalahTrendView: React.FC<KafalahTrendViewProps> = ({
  role,
  scopedUsers,
  availableMonthsAsc,
  reportMaps,
  scoringConfig,
  tanggunganRules,
  verifikasiList,
  leaves,
  placementHistory,
  kafalahRecords,
  quotaCutiSemester,
  historicalByDaiYm,
  onSelectDetailRow,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';

  const [metricKey, setMetricKey] = useState<KafalahTrendMetricKey>('totalKafalah');
  const [chartType, setChartType] = useState<'area' | 'bar'>('area');
  const [periodPreset, setPeriodPreset] = useState<PeriodRangePreset>('6m');
  const [customStartYm, setCustomStartYm] = useState<string>('');
  const [customEndYm, setCustomEndYm] = useState<string>('');
  const [viewMode, setViewMode] = useState<DisplayViewMode>('both');
  const [searchQuery, setSearchQuery] = useState('');
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [reportScopeFilter, setReportScopeFilter] = useState<'ALL' | 'HAS_REPORT' | 'VERIFIED_ONLY' | 'NO_REPORT'>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [provinsiFilters, setProvinsiFilters] = useState<string[]>([]);
  const [selectedDaiId, setSelectedDaiId] = useState<string>('ALL');
  const [sortState, setSortState] = useState<{ key: string; dir: SortDirection }>({
    key: 'total',
    dir: 'desc',
  });

  const terms = useMemo(() => getGenderTerms(role, genderFilter), [role, genderFilter]);

  const activeMetric = useMemo(
    () => METRIC_OPTIONS.find((m) => m.key === metricKey) || METRIC_OPTIONS[0],
    [metricKey]
  );

  // Bulan yang ditampilkan dalam urutan kronologis naik (default: 6 Bulan Terakhir)
  const visibleMonths = useMemo(
    () => resolveMonthsByRangePreset(availableMonthsAsc, periodPreset, customStartYm, customEndYm),
    [availableMonthsAsc, periodPreset, customStartYm, customEndYm]
  );

  // Daftar kandidat Dai/Daiyah sesuai filter status keaktifan
  const candidateUsers = useMemo(() => {
    return scopedUsers.filter((u) => {
      if (u.role !== 'dai' && u.role !== 'daiyah') return false;
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF') return isAktif;
      if (statusKeaktifanFilter === 'NONAKTIF') return !isAktif;
      return true;
    });
  }, [scopedUsers, statusKeaktifanFilter]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    candidateUsers.forEach((u) => {
      const p = String(u.provinsiPenempatan || '').trim();
      if (p) set.add(p);
    });
    placementHistory.forEach((h) => {
      const p = String(h.provinsi || '').trim();
      if (p) set.add(p);
    });
    return sortProvinsiByCode(Array.from(set));
  }, [candidateUsers, placementHistory]);

  // Hitung matriks kafalah per Dai x Bulan
  const matrixRows = useMemo(() => {
    return candidateUsers.map((user) => {
      const daiKey = String(user.id || '').trim().toUpperCase();
      const byMonth: Record<string, DaiKafalahCalculationRow> = {};
      let latestProv = String(user.provinsiPenempatan || '').trim();

      visibleMonths.forEach((ym) => {
        const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
        const histRec = !rep ? historicalByDaiYm?.get(`${daiKey}::${ym}`) : undefined;
        const calc = histRec
          ? buildHistoricalKafalahRow({ user, record: histRec, scoringConfig })
          : computeDaiMonthlyKafalah({
              user,
              monthYm: ym,
              scoringConfig,
              tanggunganRules,
              verifikasiList,
              reportForMonth: rep,
              leaves,
              quotaCutiSemester,
              placementHistory,
              kafalahRecords,
            });
        byMonth[ym] = calc;
        if (calc.provinsiPenempatan) latestProv = calc.provinsiPenempatan;
      });

      const sample = visibleMonths.length > 0 ? byMonth[visibleMonths[visibleMonths.length - 1]] : null;
      return {
        daiId: user.id,
        namaDai: sample?.namaDai || user.namaLengkap,
        gender: user.gender,
        provinsiPenempatan: latestProv,
        byMonth,
      };
    });
  }, [
    candidateUsers,
    visibleMonths,
    reportMaps,
    historicalByDaiYm,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
  ]);

  // Filter + Hitung Total & Rata-rata sesuai metrik aktif + Sort
  const filteredAndSorted = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = matrixRows
      .filter((item) => {
        if (isSuperAdmin && genderFilter !== 'ALL' && item.gender !== genderFilter) return false;
        if (selectedDaiId !== 'ALL' && item.daiId !== selectedDaiId) return false;
        if (reportScopeFilter !== 'ALL') {
          const hasAnyRep = visibleMonths.some((ym) => Boolean(item.byMonth[ym]?.hasReport));
          const hasAnyVerified = visibleMonths.some(
            (ym) => Boolean(item.byMonth[ym]?.hasReport) && item.byMonth[ym]?.verifikasiStatus === 'Diterima'
          );
          if (reportScopeFilter === 'HAS_REPORT' && !hasAnyRep) return false;
          if (reportScopeFilter === 'NO_REPORT' && hasAnyRep) return false;
          if (reportScopeFilter === 'VERIFIED_ONLY' && !hasAnyVerified) return false;
        }
        if (provinsiFilters.length > 0) {
          const matchesAnyMonthProv =
            provinsiFilters.includes(item.provinsiPenempatan) ||
            visibleMonths.some((ym) => provinsiFilters.includes(item.byMonth[ym]?.provinsiPenempatan || ''));
          if (!matchesAnyMonthProv) return false;
        }
        if (q) {
          const hay = `${item.namaDai} ${item.daiId} ${item.provinsiPenempatan}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .map((item) => {
        let total = 0;
        let activeMonthsCount = 0;
        let totalDpp = 0;
        visibleMonths.forEach((ym) => {
          const row = item.byMonth[ym];
          if (!row) return;
          const val = Number(row[metricKey]) || 0;
          total += val;
          totalDpp += row.tanggunganDpp;
          if (val > 0) activeMonthsCount += 1;
        });
        const avg = visibleMonths.length > 0 ? roundToRibuan(total / visibleMonths.length) : 0;
        return {
          ...item,
          total,
          avg,
          activeMonthsCount,
          totalDpp,
        };
      });

    const factor = sortState.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortState.key === 'namaDai') {
        cmp = a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
      } else if (sortState.key === 'daiId') {
        cmp = a.daiId.localeCompare(b.daiId, 'id', { numeric: true, sensitivity: 'base' });
      } else if (sortState.key === 'total') {
        cmp = a.total - b.total;
      } else if (sortState.key === 'avg') {
        cmp = a.avg - b.avg;
      } else if (sortState.key.startsWith('ym:')) {
        const ym = sortState.key.slice(3);
        const va = Number(a.byMonth[ym]?.[metricKey] || 0);
        const vb = Number(b.byMonth[ym]?.[metricKey] || 0);
        cmp = va - vb;
      }
      if (cmp !== 0) return cmp * factor;
      return a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
    });

    return list;
  }, [
    matrixRows,
    isSuperAdmin,
    genderFilter,
    selectedDaiId,
    reportScopeFilter,
    provinsiFilters,
    searchQuery,
    visibleMonths,
    metricKey,
    sortState,
  ]);

  const pagination = useTablePagination(filteredAndSorted, {
    defaultPageSize: 20,
    resetDeps: [
      metricKey,
      periodPreset,
      customStartYm,
      customEndYm,
      searchQuery,
      statusKeaktifanFilter,
      reportScopeFilter,
      genderFilter,
      selectedDaiId,
      provinsiFilters.join('|'),
      sortState.key,
      sortState.dir,
    ],
  });

  // Data Grafik Bulanan & KPI
  const { chartData, kpi, footerTotalsByYm, grandTotal, grandAvg } = useMemo(() => {
    const totalsByYm: Record<string, number> = {};
    const dppByYm: Record<string, number> = {};
    const countNonZeroByYm: Record<string, number> = {};

    visibleMonths.forEach((ym) => {
      totalsByYm[ym] = 0;
      dppByYm[ym] = 0;
      countNonZeroByYm[ym] = 0;
    });

    filteredAndSorted.forEach((item) => {
      visibleMonths.forEach((ym) => {
        const row = item.byMonth[ym];
        if (!row) return;
        const v = Number(row[metricKey]) || 0;
        totalsByYm[ym] += v;
        dppByYm[ym] += row.tanggunganDpp;
        if (v > 0) countNonZeroByYm[ym] += 1;
      });
    });

    const series = visibleMonths.map((ym) => {
      const totalVal = totalsByYm[ym] || 0;
      const dppVal = dppByYm[ym] || 0;
      const penerima = countNonZeroByYm[ym] || 0;
      return {
        ym,
        shortLabel: formatShortYm(ym),
        fullLabel: formatYearMonthId(ym),
        value: totalVal,
        dppValue: dppVal,
        penerima,
        avgPerOrang: penerima > 0 ? roundToRibuan(totalVal / penerima) : 0,
      };
    });

    const totalAkumulasi = series.reduce((s, d) => s + d.value, 0);
    const totalDppAkumulasi = series.reduce((s, d) => s + d.dppValue, 0);
    const avgPerBulan = series.length > 0 ? roundToRibuan(totalAkumulasi / series.length) : 0;

    let peak = series[0] || null;
    series.forEach((d) => {
      if (!peak || d.value > peak.value) peak = d;
    });

    const totalAvgAll =
      filteredAndSorted.length > 0 && visibleMonths.length > 0
        ? roundToRibuan(totalAkumulasi / visibleMonths.length)
        : 0;

    return {
      chartData: series,
      kpi: {
        totalAkumulasi,
        totalDppAkumulasi,
        avgPerBulan,
        peakLabel: peak ? peak.fullLabel : '—',
        peakValue: peak ? peak.value : 0,
      },
      footerTotalsByYm: totalsByYm,
      grandTotal: totalAkumulasi,
      grandAvg: totalAvgAll,
    };
  }, [filteredAndSorted, visibleMonths, metricKey]);

  const toggleSort = (key: string) => {
    setSortState((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'namaDai' ? 'asc' : 'desc' };
    });
  };

  const resetFilters = () => {
    setSearchQuery('');
    setStatusKeaktifanFilter('AKTIF');
    setReportScopeFilter('ALL');
    setGenderFilter('ALL');
    setProvinsiFilters([]);
    setSelectedDaiId('ALL');
    setPeriodPreset('6m');
    setCustomStartYm('');
    setCustomEndYm('');
  };

  const handleExportMatrixExcel = () => {
    if (filteredAndSorted.length === 0) {
      onToast('Tidak ada data tren kafalah untuk diekspor.');
      return;
    }
    const rows = filteredAndSorted.map((item, idx) => {
      const rec: Record<string, string | number> = {
        No: idx + 1,
        [`ID ${terms.dai}`]: item.daiId,
        'Nama Lengkap': item.namaDai,
        'L/P': item.gender,
        Provinsi: item.provinsiPenempatan || '-',
      };
      visibleMonths.forEach((ym) => {
        rec[formatShortYm(ym)] = Number(item.byMonth[ym]?.[metricKey] || 0);
      });
      rec[`Total (${activeMetric.shortLabel})`] = item.total;
      rec['Rata-rata / Bulan'] = item.avg;
      return rec;
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tren Kafalah');
    XLSX.writeFile(wb, `Daftar_Kafalah_Per_Bulan_${metricKey}.xlsx`);
    onToast(`Daftar ${activeMetric.label} per bulan berhasil diunduh.`);
  };

  return (
    <div className="space-y-4">
      {/* Baris Filter Terpadu (Mengatur KPI, Grafik, dan Tabel Matriks sekaligus) */}
      <UnifiedFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder={`Cari nama ${terms.dai}, ID, atau provinsi...`}
        enableKelompokFilter
        fields={[
          {
            type: 'segmented',
            id: 'kaf-trend-keaktifan',
            label: 'Status Keaktifan',
            value: statusKeaktifanFilter,
            defaultValue: 'AKTIF',
            placement: 'inline',
            options: [
              { value: 'AKTIF', label: 'Aktif' },
              { value: 'ALL', label: 'Semua' },
              { value: 'NONAKTIF', label: 'Nonaktif' },
            ],
            onChange: (v) => setStatusKeaktifanFilter(v as 'AKTIF' | 'ALL' | 'NONAKTIF'),
          },
          {
            type: 'segmented',
            id: 'kaf-trend-gender',
            label: 'Kategori (Dai / Daiyah)',
            value: genderFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            hidden: !isSuperAdmin,
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'L', label: 'Dai Saja' },
              { value: 'P', label: 'Daiyah Saja' },
            ],
            onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
          },
          {
            type: 'segmented',
            id: 'kaf-trend-report-scope',
            label: 'Cakupan & Hitung Laporan',
            value: reportScopeFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'HAS_REPORT', label: 'Mengisi Laporan' },
              { value: 'VERIFIED_ONLY', label: 'Terverifikasi' },
              { value: 'NO_REPORT', label: 'Belum Lapor' },
            ],
            onChange: (v) =>
              setReportScopeFilter(v as 'ALL' | 'HAS_REPORT' | 'VERIFIED_ONLY' | 'NO_REPORT'),
          },
          {
            type: 'select',
            id: 'kaf-trend-dai',
            label: `Fokus ${terms.dai} Tertentu`,
            value: selectedDaiId,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: `Semua ${terms.dai} (${formatNumberId(matrixRows.length)})` },
              ...[...matrixRows]
                .sort((a, b) => a.namaDai.localeCompare(b.namaDai, 'id'))
                .map((r) => ({ value: r.daiId, label: `${r.namaDai} (${r.daiId})` })),
            ],
            onChange: setSelectedDaiId,
          },
          {
            type: 'multiselect',
            id: 'kaf-trend-prov',
            label: 'Provinsi Penempatan',
            values: provinsiFilters,
            options: provinsiOptions.map((prov) => ({ value: prov, label: prov })),
            onChange: setProvinsiFilters,
            placeholder: `Semua Provinsi (${formatNumberId(provinsiOptions.length)})`,
            searchable: true,
          },
        ]}
        sort={{
          options: [
            { value: 'total', label: 'Total Akumulasi' },
            { value: 'avg', label: 'Rata-rata / Bulan' },
            { value: 'namaDai', label: `Nama ${terms.dai}` },
            { value: 'daiId', label: `ID ${terms.dai}` },
          ],
          sortKey: sortState.key.startsWith('ym:') ? 'total' : sortState.key,
          sortDir: sortState.dir,
          onChangeKey: (k) =>
            setSortState({ key: k, dir: k === 'namaDai' || k === 'daiId' ? 'asc' : 'desc' }),
          onToggleDir: () =>
            setSortState((prev) => ({
              key: prev.key,
              dir: prev.dir === 'asc' ? 'desc' : 'asc',
            })),
        }}
        resultCount={filteredAndSorted.length}
        totalCount={matrixRows.length}
        resultLabel={terms.dai}
        onResetAll={() => {
          setPeriodPreset('6m');
          setCustomStartYm('');
          setCustomEndYm('');
          resetFilters();
        }}
        resetKelompokOnReset
      />

      {/* Preset Periode (Default 6 Bulan Terakhir, Per Tahun, Semua, Rentang) & Mode Grafik/Tabel */}
      <PeriodRangeControlBar
        availableMonthsAsc={availableMonthsAsc}
        preset={periodPreset}
        onChangePreset={setPeriodPreset}
        customStartYm={customStartYm}
        customEndYm={customEndYm}
        onChangeCustomStart={setCustomStartYm}
        onChangeCustomEnd={setCustomEndYm}
        viewMode={viewMode}
        onChangeViewMode={setViewMode}
      />

      {/* 4 Kartu KPI Multi-Bulan */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        <div
          className="surface-card p-3.5 space-y-1 border-2 min-w-0"
          style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
        >
          <div
            className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider"
            style={{ color: 'var(--accent-primary)' }}
          >
            <span className="truncate">Akumulasi · {activeMetric.shortLabel}</span>
            <Wallet className="h-4 w-4 shrink-0" />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums truncate" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(kpi.totalAkumulasi)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            {formatNumberId(visibleMonths.length)} bulan · {formatNumberId(filteredAndSorted.length)} {terms.dai}
          </div>
        </div>

        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Total Beban Lajnah Dai</span>
            <Building2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums truncate" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(kpi.totalDppAkumulasi)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            Akumulasi tanggungan DPP ({formatNumberId(visibleMonths.length)} bulan)
          </div>
        </div>

        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Rata-rata per Bulan</span>
            <TrendingUp className="h-4 w-4 text-sky-600 shrink-0" />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums truncate" style={{ color: 'var(--text-primary)' }}>
            {formatRupiah(kpi.avgPerBulan)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            Metrik aktif: {activeMetric.label}
          </div>
        </div>

        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Bulan Tertinggi</span>
            <Calendar className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-amber-700 dark:text-amber-300 truncate">
            {formatRupiah(kpi.peakValue)}
          </div>
          <div className="text-[11px] font-semibold truncate" style={{ color: 'var(--text-secondary)' }}>
            Periode {kpi.peakLabel}
          </div>
        </div>
      </div>

      {/* Panel Grafik Tren Kafalah Bulanan */}
      {viewMode !== 'table' && (
      <section className="surface-card p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2 truncate" style={{ color: 'var(--text-primary)' }}>
              <BarChart3 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span className="truncate">Grafik Tren Bulanan — {activeMetric.label}</span>
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Perbandingan total {activeMetric.label.toLowerCase()} antar bulan sesuai filter aktif.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Jenis Grafik */}
            <div
              className="inline-flex h-8 items-center rounded-lg border p-0.5 text-[11px] font-bold"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <button
                type="button"
                onClick={() => setChartType('area')}
                className="h-full px-2.5 rounded-md transition cursor-pointer"
                style={{
                  backgroundColor: chartType === 'area' ? 'var(--accent-primary)' : 'transparent',
                  color: chartType === 'area' ? 'var(--accent-on-primary, #ffffff)' : 'var(--text-secondary)',
                }}
              >
                Garis
              </button>
              <button
                type="button"
                onClick={() => setChartType('bar')}
                className="h-full px-2.5 rounded-md transition cursor-pointer"
                style={{
                  backgroundColor: chartType === 'bar' ? 'var(--accent-primary)' : 'transparent',
                  color: chartType === 'bar' ? 'var(--accent-on-primary, #ffffff)' : 'var(--text-secondary)',
                }}
              >
                Batang
              </button>
            </div>
          </div>
        </div>

        {/* Pilihan Metrik Kafalah */}
        <div className="flex flex-wrap gap-1.5">
          {METRIC_OPTIONS.map((m) => {
            const active = m.key === metricKey;
            return (
              <button
                key={m.key}
                type="button"
                onClick={() => setMetricKey(m.key)}
                className={`px-3 py-1.5 rounded-lg text-xs font-bold border transition cursor-pointer whitespace-nowrap ${
                  active
                    ? 'text-white shadow-xs'
                    : 'border-[var(--border-subtle)] bg-[var(--bg-surface-muted)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                style={
                  active
                    ? { backgroundColor: m.color, borderColor: m.color }
                    : undefined
                }
              >
                {m.shortLabel}
              </button>
            );
          })}
        </div>

        {/* Recharts Canvas */}
        <div className="h-[260px] sm:h-[300px] w-full pt-2">
          {chartData.length === 0 ? (
            <div className="h-full flex items-center justify-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada periode bulan yang tersedia untuk ditampilkan.
            </div>
          ) : (
            <ResponsiveContainer width="100%" height="100%">
              {chartType === 'area' ? (
                <AreaChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                  <defs>
                    <linearGradient id="kafalahMetricGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor={activeMetric.color} stopOpacity={0.32} />
                      <stop offset="95%" stopColor={activeMetric.color} stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={{ stroke: 'var(--border-subtle)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactRp(Number(v) || 0)}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload as (typeof chartData)[number];
                      return (
                        <div
                          className="rounded-xl border p-3 shadow-lg text-xs space-y-1"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <div className="font-extrabold">{d.fullLabel}</div>
                          <div className="flex items-center justify-between gap-4">
                            <span style={{ color: 'var(--text-secondary)' }}>{activeMetric.label}</span>
                            <strong className="tabular-nums" style={{ color: activeMetric.color }}>
                              {formatRupiah(d.value)}
                            </strong>
                          </div>
                          {metricKey === 'totalKafalah' && (
                            <div className="flex items-center justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Beban Lajnah Dai</span>
                              <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                                {formatRupiah(d.dppValue)}
                              </strong>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            <span>Penerima ({formatNumberId(d.penerima)} org)</span>
                            <span className="tabular-nums">Rata² {formatRupiah(d.avgPerOrang)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="value"
                    stroke={activeMetric.color}
                    strokeWidth={2.5}
                    fill="url(#kafalahMetricGrad)"
                    dot={{ r: 3.5, fill: activeMetric.color, strokeWidth: 1.5, stroke: '#ffffff' }}
                    activeDot={{ r: 5.5, fill: activeMetric.color }}
                  />
                </AreaChart>
              ) : (
                <BarChart data={chartData} margin={{ top: 10, right: 16, left: 6, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={{ stroke: 'var(--border-subtle)' }}
                    tickLine={false}
                  />
                  <YAxis
                    tickFormatter={(v) => formatCompactRp(Number(v) || 0)}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    axisLine={false}
                    tickLine={false}
                    width={64}
                  />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || !payload.length) return null;
                      const d = payload[0].payload as (typeof chartData)[number];
                      return (
                        <div
                          className="rounded-xl border p-3 shadow-lg text-xs space-y-1"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <div className="font-extrabold">{d.fullLabel}</div>
                          <div className="flex items-center justify-between gap-4">
                            <span style={{ color: 'var(--text-secondary)' }}>{activeMetric.label}</span>
                            <strong className="tabular-nums" style={{ color: activeMetric.color }}>
                              {formatRupiah(d.value)}
                            </strong>
                          </div>
                          {metricKey === 'totalKafalah' && (
                            <div className="flex items-center justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Beban Lajnah Dai</span>
                              <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                                {formatRupiah(d.dppValue)}
                              </strong>
                            </div>
                          )}
                          <div className="flex items-center justify-between gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            <span>Penerima ({formatNumberId(d.penerima)} org)</span>
                            <span className="tabular-nums">Rata² {formatRupiah(d.avgPerOrang)}</span>
                          </div>
                        </div>
                      );
                    }}
                  />
                  <Bar
                    dataKey="value"
                    fill={activeMetric.color}
                    radius={[6, 6, 0, 0]}
                    maxBarSize={48}
                  />
                </BarChart>
              )}
            </ResponsiveContainer>
          )}
        </div>
      </section>
      )}

      {/* Tabel Matriks Daftar Kafalah per Bulan (Sticky No & Nama + Sort Per Kolom + Pagination) */}
      {viewMode !== 'chart' && (
      <section className="surface-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Daftar {activeMetric.label} per Bulan
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Klik angka pada bulan tertentu untuk melihat rincian lengkap perhitungan kafalah bulan tersebut.
            </p>
          </div>
          <button
            type="button"
            onClick={handleExportMatrixExcel}
            className="btn-secondary h-9 text-xs shrink-0 self-start lg:self-auto"
          >
            <Download className="h-3.5 w-3.5" />
            Unduh Excel Matriks
          </button>
        </div>

        {/* Matriks Scroll Mandiri dengan Sticky No & Nama */}
        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <th
                    className="py-2.5 px-2 text-center w-11 min-w-[44px] sticky left-0 z-30"
                    style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    No.
                  </th>
                  <SortableHeader
                    label={terms.dai}
                    sortKey="namaDai"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    className="py-2.5 px-3 min-w-[205px] max-w-[240px] sticky left-11 z-30 border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  />
                  {visibleMonths.map((ym) => (
                    <SortableHeader
                      key={ym}
                      label={formatShortYm(ym)}
                      sortKey={`ym:${ym}`}
                      activeKey={sortState.key}
                      direction={sortState.dir}
                      onToggle={toggleSort}
                      align="right"
                      className="py-2.5 px-2.5 min-w-[112px]"
                    />
                  ))}
                  <SortableHeader
                    label="Total"
                    sortKey="total"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-3 min-w-[124px]"
                  />
                  <SortableHeader
                    label="Rata² / Bln"
                    sortKey="avg"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-3 min-w-[116px]"
                  />
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {pagination.paginatedItems.length === 0 ? (
                  <tr>
                    <td
                      colSpan={visibleMonths.length + 4}
                      className="py-8 text-center text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Tidak ada data {terms.dai} yang sesuai dengan filter.
                    </td>
                  </tr>
                ) : (
                  pagination.paginatedItems.map((item, idx) => (
                    <tr
                      key={item.daiId}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td
                        className="py-2.5 px-2 text-center tabular-nums sticky left-0 z-10 sticky-cell-zebra"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatNumberId(pagination.startIndex + idx + 1)}
                      </td>
                      <td
                        className="py-2.5 px-3 sticky left-11 z-10 sticky-cell-zebra border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="font-bold leading-snug truncate max-w-[220px]" style={{ color: 'var(--text-primary)' }}>
                          {item.namaDai}
                        </div>
                        <div className="text-[10px] truncate max-w-[220px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono">{item.daiId}</span>
                          {item.provinsiPenempatan ? ` · ${item.provinsiPenempatan}` : ''}
                        </div>
                      </td>
                      {visibleMonths.map((ym) => {
                        const cellRow = item.byMonth[ym];
                        const val = cellRow ? Number(cellRow[metricKey]) || 0 : 0;
                        return (
                          <td key={ym} className="py-2 px-2.5 text-right tabular-nums">
                            {cellRow ? (
                              <button
                                type="button"
                                onClick={() => onSelectDetailRow(cellRow)}
                                className="w-full text-right rounded-md px-1.5 py-1 hover:bg-teal-500/10 transition cursor-pointer"
                                title={`Klik untuk rincian ${item.namaDai} · ${cellRow.monthLabel} (${cellRow.provinsiPenempatan || 'Wilayah belum diisi'})`}
                              >
                                <span
                                  className={val > 0 ? 'font-bold' : 'opacity-45'}
                                  style={{
                                    color:
                                      val > 0
                                        ? metricKey === 'potonganIzin'
                                          ? '#e11d48'
                                          : 'var(--text-primary)'
                                        : 'var(--text-muted)',
                                  }}
                                >
                                  {val > 0
                                    ? metricKey === 'potonganIzin'
                                      ? `-${formatRupiah(val)}`
                                      : formatRupiah(val)
                                    : '—'}
                                </span>
                              </button>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                        );
                      })}
                      <td className="py-2.5 px-3 text-right tabular-nums font-black text-teal-700 dark:text-teal-400">
                        {formatRupiah(item.total)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {formatRupiah(item.avg)}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredAndSorted.length > 0 && (
                <tfoot className="sticky bottom-0 z-20">
                  <tr
                    className="border-t-2 font-extrabold"
                    style={{
                      backgroundColor: 'color-mix(in srgb, var(--accent-primary) 11%, var(--bg-popover))',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <td
                      colSpan={2}
                      className="py-3 px-3 whitespace-nowrap sticky left-0 z-30 border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.12)]"
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-popover))',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      TOTAL ({formatNumberId(filteredAndSorted.length)} {terms.dai.toUpperCase()})
                    </td>
                    {visibleMonths.map((ym) => (
                      <td key={ym} className="py-3 px-2.5 text-right tabular-nums">
                        {formatRupiah(footerTotalsByYm[ym] || 0)}
                      </td>
                    ))}
                    <td className="py-3 px-3 text-right tabular-nums text-teal-700 dark:text-teal-400">
                      {formatRupiah(grandTotal)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums">
                      {formatRupiah(grandAvg)}
                    </td>
                  </tr>
                </tfoot>
              )}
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
            itemLabel={terms.dai}
          />
        </div>
      </section>
      )}
    </div>
  );
};
