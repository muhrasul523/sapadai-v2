import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  ArrowDown,
  ArrowDownRight,
  ArrowUp,
  ArrowUpDown,
  ArrowUpRight,
  BarChart3,
  Columns3,
  Download,
  LineChart as LineChartIcon,
  Minus,
  Table2,
  X,
} from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  ComposedChart,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { DisplayViewMode } from '../components/PeriodRangeControlBar';
import type {
  HistoricalArchiveRecord,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  MonitoringDaiUser,
  MonitoringDataPayload,
} from '../types/sapadai';
import { formatNumberId, formatRupiah } from '../utils/formatters';
import { buildHistoricalKafalahRow } from '../utils/historicalArchiveHelpers';
import {
  buildLatestReportMaps,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import { formatYearMonthId } from '../utils/kafalahTanggunganHelpers';
import { formatScoreId, getLevelColorClasses } from '../utils/kinerjaScoring';

function toNum(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v ?? '')
    .trim()
    .replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function shortMonthLabel(ym: string): string {
  const full = formatYearMonthId(ym);
  const parts = full.split(' ');
  return parts.length >= 2 ? `${parts[0].slice(0, 3)} ${parts[1].slice(2)}` : ym;
}

function formatCompactRp(value: number): string {
  if (!value) return 'Rp 0';
  return formatRupiah(value);
}

function compareNullableNum(a: number | null, b: number | null, dir: 'asc' | 'desc'): number {
  const aNull = a === null || a === undefined || !Number.isFinite(a);
  const bNull = b === null || b === undefined || !Number.isFinite(b);
  if (aNull && bNull) return 0;
  if (aNull) return 1;
  if (bNull) return -1;
  return dir === 'desc' ? b - a : a - b;
}

interface NumericIndicatorDef {
  id: string;
  label: string;
  shortLabel: string;
  group: string;
  satuan: string;
  extract: (rep: KinerjaReportRecord | null) => number | null;
}

const NUMERIC_INDICATOR_DEFS: NumericIndicatorDef[] = [
  {
    id: 'karya_total',
    label: 'A · Total Karya Unggulan (A1–A5)',
    shortLabel: 'Tot. KUD',
    group: 'A. Karya Unggulan',
    satuan: 'Item',
    extract: (rep) =>
      rep
        ? toNum(rep.a1_jml) +
          toNum(rep.a2_jml) +
          toNum(rep.a3_jml) +
          toNum(rep.a4_jml) +
          toNum(rep.a5_jml)
        : null,
  },
  {
    id: 'a1_jml',
    label: "A1 · Pengajar Al-Qur'an",
    shortLabel: 'A1 Qur\'an',
    group: 'A. Karya Unggulan',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.a1_jml) : null),
  },
  {
    id: 'a2_jml',
    label: 'A2 · Murabbi / Pra Murabbi',
    shortLabel: 'A2 Murabbi',
    group: 'A. Karya Unggulan',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.a2_jml) : null),
  },
  {
    id: 'a3_jml',
    label: 'A3 · Pengurus / Pra Pengurus',
    shortLabel: 'A3 Pengurus',
    group: 'A. Karya Unggulan',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.a3_jml) : null),
  },
  {
    id: 'a4_jml',
    label: 'A4 · Camaba STIBA',
    shortLabel: 'A4 STIBA',
    group: 'A. Karya Unggulan',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.a4_jml) : null),
  },
  {
    id: 'a5_jml',
    label: 'A5 · Camaba Sekolah Dai',
    shortLabel: 'A5 Sek.Dai',
    group: 'A. Karya Unggulan',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.a5_jml) : null),
  },
  {
    id: 'waktu_berkantor_jam',
    label: 'B1 · Waktu Berkantor (Jam)',
    shortLabel: 'Berkantor',
    group: 'B. Aktivitas',
    satuan: 'Jam',
    extract: (rep) => (rep ? toNum(rep.waktu_berkantor_jam) : null),
  },
  {
    id: 'sharing_dai_jml',
    label: 'B2 · Sharing Sesama Dai (Kali)',
    shortLabel: 'Sharing',
    group: 'B. Aktivitas',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.sharing_dai_jml) : null),
  },
  {
    id: 'c1_halaqah',
    label: 'C1 · Halakah Tarbiah (Halaqah)',
    shortLabel: 'C1 Hlk',
    group: 'C1. Halakah Tarbiah',
    satuan: 'Hlk',
    extract: (rep) => (rep ? toNum(rep.c1_halaqah) : null),
  },
  {
    id: 'c1_peserta',
    label: 'C1 · Peserta Tarbiah (Orang)',
    shortLabel: 'C1 Pst',
    group: 'C1. Halakah Tarbiah',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.c1_peserta) : null),
  },
  {
    id: 'c1_aktif',
    label: 'C1 · Peserta Tarbiah Aktif (Orang)',
    shortLabel: 'C1 Aktif',
    group: 'C1. Halakah Tarbiah',
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.c1_aktif) : null),
  },
  {
    id: 'c2_total_halaqah',
    label: "C2 · Halakah Qur'an Total (Halaqah)",
    shortLabel: 'C2 Hlk',
    group: "C2. Halakah Qur'an",
    satuan: 'Hlk',
    extract: (rep) => (rep ? toNum(rep.c2_total_halaqah) : null),
  },
  {
    id: 'c2_total_peserta',
    label: "C2 · Peserta Qur'an Total (Orang)",
    shortLabel: 'C2 Pst',
    group: "C2. Halakah Qur'an",
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.c2_total_peserta) : null),
  },
  {
    id: 'c2_total_aktif',
    label: "C2 · Peserta Qur'an Aktif (Orang)",
    shortLabel: 'C2 Aktif',
    group: "C2. Halakah Qur'an",
    satuan: 'Org',
    extract: (rep) => (rep ? toNum(rep.c2_total_aktif) : null),
  },
  {
    id: 'khotbah_jumat',
    label: 'D1 · Khotbah Jumat (Kali)',
    shortLabel: 'Khotbah',
    group: 'D. Dakwah Umum',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.khotbah_jumat) : null),
  },
  {
    id: 'taklim_tablig',
    label: 'D2 · Taklim / Tablig (Kali)',
    shortLabel: 'Taklim',
    group: 'D. Dakwah Umum',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.taklim_tablig) : null),
  },
  {
    id: 'silaturahmi_internal_jml',
    label: 'E1 · Silaturahmi Internal (Kali)',
    shortLabel: 'Silat. Int',
    group: 'E. Silaturahmi',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.silaturahmi_internal_jml) : null),
  },
  {
    id: 'silaturahmi_eksternal_jml',
    label: 'E2 · Silaturahmi Eksternal (Kali)',
    shortLabel: 'Silat. Eks',
    group: 'E. Silaturahmi',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.silaturahmi_eksternal_jml) : null),
  },
  {
    id: 'ketidakhadiran_tarbiyah',
    label: 'F · Ketidakhadiran Tarbiah (Kali)',
    shortLabel: 'Absen Trb',
    group: 'F. Tarbiah Pribadi',
    satuan: 'Kali',
    extract: (rep) => (rep ? toNum(rep.ketidakhadiran_tarbiyah) : null),
  },
];

function SortIcon({ active, dir }: { active: boolean; dir: 'asc' | 'desc' }) {
  if (!active) return <ArrowUpDown className="h-3 w-3 opacity-40 shrink-0" />;
  return dir === 'asc' ? (
    <ArrowUp className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
  ) : (
    <ArrowDown className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
  );
}

/* ============================================================================
   SECTION A: TREN PER DAI BULAN KE BULAN (NILAI & KAFALAH BERSAMAAN + INDIKATOR)
   ============================================================================ */

export interface MonitoringPerDaiTrendSectionProps {
  filteredRows: Array<{ raw: MonitoringDaiUser; calc: DaiKafalahCalculationRow }>;
  selectedMonthsAsc: string[];
  reportMaps: ReturnType<typeof buildLatestReportMaps>;
  historicalByDaiYm: Map<string, HistoricalArchiveRecord>;
  payload: MonitoringDataPayload;
  scoringConfig: KinerjaScoringConfig;
  viewMode: DisplayViewMode;
  onOpenDaiDetail: (daiId: string, tab: 'kinerja' | 'kafalah' | 'riwayat') => void;
}

interface PerDaiMonthCell {
  monthYm: string;
  shortLabel: string;
  calc: DaiKafalahCalculationRow | null;
  nilai: number | null;
  kafalah: number | null;
  indicatorValue: number | null;
  statusTag: 'DITERIMA' | 'MENUNGGU' | 'DITOLAK' | 'ARSIP' | 'BELUM';
}

interface PerDaiTrendMatrixRow {
  raw: MonitoringDaiUser;
  namaDai: string;
  kabupaten: string;
  unit: string;
  cells: PerDaiMonthCell[];
  avgNilai: number | null;
  totalKafalah: number;
  avgKafalah: number | null;
  avgIndicator: number | null;
  sumIndicator: number;
  deltaNilai: number | null;
  deltaKafalah: number | null;
  deltaIndicator: number | null;
  reportedMonths: number;
}

export const MonitoringPerDaiTrendSection: React.FC<MonitoringPerDaiTrendSectionProps> = ({
  filteredRows,
  selectedMonthsAsc,
  reportMaps,
  historicalByDaiYm,
  payload,
  scoringConfig,
  viewMode,
  onOpenDaiDetail,
}) => {
  const [metricMode, setMetricMode] = useState<string>('nilai_kafalah');
  const [focusedDaiId, setFocusedDaiId] = useState<string>('');
  const [sortState, setSortState] = useState<{ key: string; dir: 'asc' | 'desc' }>({
    key: 'avg_nilai',
    dir: 'desc',
  });

  const activeIndicatorDef = useMemo(
    () => NUMERIC_INDICATOR_DEFS.find((d) => d.id === metricMode) || null,
    [metricMode]
  );

  const toggleSort = (key: string, defaultDir: 'asc' | 'desc' = 'desc') => {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const matrixRows: PerDaiTrendMatrixRow[] = useMemo(() => {
    return filteredRows.map(({ raw, calc: activeCalc }) => {
      const user = activeCalc.user;
      const daiKey = String(user.id || '').trim().toUpperCase();
      const latestAny = reportMaps.latestAnyByDai.get(daiKey) || null;

      let nilaiSum = 0;
      let nilaiCount = 0;
      let kafalahSum = 0;
      let kafalahCount = 0;
      let indSum = 0;
      let indCount = 0;
      let reportedMonths = 0;

      const validNilaiVals: number[] = [];
      const validKafalahVals: number[] = [];
      const validIndVals: number[] = [];

      const cells: PerDaiMonthCell[] = selectedMonthsAsc.map((ym) => {
        const key = `${daiKey}::${ym}`;
        const rep = reportMaps.byDaiAndYm.get(key) || null;
        const histRec = !rep ? historicalByDaiYm.get(key) || null : null;

        if (!rep && !histRec) {
          return {
            monthYm: ym,
            shortLabel: shortMonthLabel(ym),
            calc: null,
            nilai: null,
            kafalah: null,
            indicatorValue: null,
            statusTag: 'BELUM',
          };
        }

        const row = histRec
          ? buildHistoricalKafalahRow({ record: histRec, user, scoringConfig })
          : computeDaiMonthlyKafalah({
              user,
              monthYm: ym,
              scoringConfig,
              tanggunganRules: payload.tanggunganRules || [],
              verifikasiList: payload.verifikasiList || [],
              reportForMonth: rep,
              latestAnyReport: latestAny,
              leaves: payload.leaves || [],
              placementHistory: payload.placementHistory || [],
              disbursements: payload.penyaluranList || [],
            });

        if (row.hasReport) reportedMonths++;

        const statusTag: PerDaiMonthCell['statusTag'] = row.isHistoricalArchive
          ? 'ARSIP'
          : !row.hasReport
            ? 'BELUM'
            : row.verifikasiStatus === 'Diterima'
              ? 'DITERIMA'
              : row.verifikasiStatus === 'Ditolak'
                ? 'DITOLAK'
                : 'MENUNGGU';

        const showNilai =
          row.hasReport && !row.nilaiTersembunyiBelumVerifikasi && Boolean(row.evaluation);
        const nilai = showNilai ? Math.round(row.nilaiKinerja * 100) / 100 : null;
        const kafalah = row.nilaiTersembunyiBelumVerifikasi ? null : row.totalKafalah;
        const indVal = activeIndicatorDef ? activeIndicatorDef.extract(row.report) : null;

        if (nilai !== null) {
          nilaiSum += nilai;
          nilaiCount++;
          validNilaiVals.push(nilai);
        }
        if (kafalah !== null && kafalah > 0) {
          kafalahSum += kafalah;
          kafalahCount++;
          validKafalahVals.push(kafalah);
        } else if (kafalah === 0 && showNilai) {
          validKafalahVals.push(0);
        }
        if (indVal !== null) {
          indSum += indVal;
          indCount++;
          validIndVals.push(indVal);
        }

        return {
          monthYm: ym,
          shortLabel: shortMonthLabel(ym),
          calc: row,
          nilai,
          kafalah,
          indicatorValue: indVal,
          statusTag,
        };
      });

      const deltaNilai =
        validNilaiVals.length >= 2
          ? Math.round((validNilaiVals[validNilaiVals.length - 1] - validNilaiVals[validNilaiVals.length - 2]) * 100) /
            100
          : null;
      const deltaKafalah =
        validKafalahVals.length >= 2
          ? validKafalahVals[validKafalahVals.length - 1] - validKafalahVals[validKafalahVals.length - 2]
          : null;
      const deltaIndicator =
        validIndVals.length >= 2
          ? Math.round((validIndVals[validIndVals.length - 1] - validIndVals[validIndVals.length - 2]) * 100) / 100
          : null;

      return {
        raw,
        namaDai: activeCalc.namaDai,
        kabupaten: activeCalc.kabupatenPenempatan || activeCalc.provinsiPenempatan || '-',
        unit: activeCalc.unitPenempatan || '',
        cells,
        avgNilai: nilaiCount > 0 ? Math.round((nilaiSum / nilaiCount) * 100) / 100 : null,
        totalKafalah: kafalahSum,
        avgKafalah: kafalahCount > 0 ? Math.round(kafalahSum / kafalahCount) : null,
        avgIndicator: indCount > 0 ? Math.round((indSum / indCount) * 100) / 100 : null,
        sumIndicator: Math.round(indSum * 100) / 100,
        deltaNilai,
        deltaKafalah,
        deltaIndicator,
        reportedMonths,
      };
    });
  }, [
    filteredRows,
    selectedMonthsAsc,
    reportMaps,
    historicalByDaiYm,
    payload,
    scoringConfig,
    activeIndicatorDef,
  ]);

  const sortedMatrixRows = useMemo(() => {
    const list = [...matrixRows];
    list.sort((a, b) => {
      const { key, dir } = sortState;
      if (key === 'nama') {
        const cmp = a.namaDai.localeCompare(b.namaDai, 'id');
        return dir === 'asc' ? cmp : -cmp;
      }
      if (key === 'avg_nilai') {
        const cmp = compareNullableNum(a.avgNilai, b.avgNilai, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      if (key === 'total_kafalah') {
        const cmp = compareNullableNum(a.totalKafalah || null, b.totalKafalah || null, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      if (key === 'avg_ind') {
        const cmp = compareNullableNum(a.avgIndicator, b.avgIndicator, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      if (key === 'sum_ind') {
        const cmp = compareNullableNum(a.reportedMonths > 0 ? a.sumIndicator : null, b.reportedMonths > 0 ? b.sumIndicator : null, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      if (key === 'delta') {
        const da = activeIndicatorDef
          ? a.deltaIndicator
          : metricMode === 'kafalah'
            ? a.deltaKafalah
            : a.deltaNilai;
        const db = activeIndicatorDef
          ? b.deltaIndicator
          : metricMode === 'kafalah'
            ? b.deltaKafalah
            : b.deltaNilai;
        const cmp = compareNullableNum(da, db, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      if (key.startsWith('month:')) {
        const idx = Number(key.slice(6));
        const ca = a.cells[idx];
        const cb = b.cells[idx];
        const va = activeIndicatorDef
          ? (ca?.indicatorValue ?? null)
          : metricMode === 'kafalah'
            ? (ca?.kafalah ?? null)
            : (ca?.nilai ?? null);
        const vb = activeIndicatorDef
          ? (cb?.indicatorValue ?? null)
          : metricMode === 'kafalah'
            ? (cb?.kafalah ?? null)
            : (cb?.nilai ?? null);
        const cmp = compareNullableNum(va, vb, dir);
        return cmp !== 0 ? cmp : a.namaDai.localeCompare(b.namaDai, 'id');
      }
      return a.namaDai.localeCompare(b.namaDai, 'id');
    });
    return list;
  }, [matrixRows, sortState, activeIndicatorDef, metricMode]);

  const monthlyFooterSummary = useMemo(() => {
    const perMonth = selectedMonthsAsc.map((ym, idx) => {
      let nSum = 0;
      let nCnt = 0;
      let kSum = 0;
      let iSum = 0;
      let iCnt = 0;
      matrixRows.forEach((row) => {
        const cell = row.cells[idx];
        if (!cell) return;
        if (cell.nilai !== null) {
          nSum += cell.nilai;
          nCnt++;
        }
        if (cell.kafalah !== null) {
          kSum += cell.kafalah;
        }
        if (cell.indicatorValue !== null) {
          iSum += cell.indicatorValue;
          iCnt++;
        }
      });
      return {
        monthYm: ym,
        avgNilai: nCnt > 0 ? Math.round((nSum / nCnt) * 100) / 100 : null,
        totalKafalah: kSum,
        sumInd: Math.round(iSum * 100) / 100,
        avgInd: iCnt > 0 ? Math.round((iSum / iCnt) * 100) / 100 : null,
      };
    });

    const allAvgNilais = matrixRows.map((r) => r.avgNilai).filter((v): v is number => v !== null);
    const grandAvgNilai =
      allAvgNilais.length > 0
        ? Math.round((allAvgNilais.reduce((s, v) => s + v, 0) / allAvgNilais.length) * 100) / 100
        : null;
    const grandTotalKafalah = matrixRows.reduce((s, r) => s + r.totalKafalah, 0);
    const allAvgInds = matrixRows.map((r) => r.avgIndicator).filter((v): v is number => v !== null);
    const grandAvgInd =
      allAvgInds.length > 0
        ? Math.round((allAvgInds.reduce((s, v) => s + v, 0) / allAvgInds.length) * 100) / 100
        : null;
    const grandSumInd = Math.round(matrixRows.reduce((s, r) => s + r.sumIndicator, 0) * 100) / 100;

    return { perMonth, grandAvgNilai, grandTotalKafalah, grandAvgInd, grandSumInd };
  }, [matrixRows, selectedMonthsAsc]);

  const focusedRow = useMemo(
    () => (focusedDaiId ? matrixRows.find((r) => r.raw.id === focusedDaiId) || null : null),
    [focusedDaiId, matrixRows]
  );

  const focusedChartData = useMemo(() => {
    if (!focusedRow) return [];
    return focusedRow.cells.map((cell, idx) => {
      const regAvg = monthlyFooterSummary.perMonth[idx]?.avgNilai ?? null;
      const regIndAvg = monthlyFooterSummary.perMonth[idx]?.avgInd ?? null;
      return {
        shortLabel: cell.shortLabel,
        monthLabel: formatYearMonthId(cell.monthYm),
        nilai: cell.nilai,
        rataWilayah: regAvg,
        kafalahJuta: cell.kafalah !== null ? Math.round((cell.kafalah / 1_000_000) * 100) / 100 : null,
        kafalahRp: cell.kafalah ?? 0,
        indVal: cell.indicatorValue,
        indAvgWilayah: regIndAvg,
      };
    });
  }, [focusedRow, monthlyFooterSummary]);

  const handleExportTrendExcel = () => {
    if (sortedMatrixRows.length === 0) return;
    const exportRows = sortedMatrixRows.map((row, idx) => {
      const obj: Record<string, string | number> = {
        No: idx + 1,
        'ID Dai': row.raw.id,
        'Nama Dai / Daiyah': row.namaDai,
        Kelompok: row.raw.kelompok || '-',
        Wilayah: row.kabupaten,
      };
      row.cells.forEach((cell) => {
        if (activeIndicatorDef) {
          obj[`${cell.shortLabel} (${activeIndicatorDef.shortLabel})`] =
            cell.indicatorValue !== null ? cell.indicatorValue : '';
        } else {
          obj[`${cell.shortLabel} - Nilai`] = cell.nilai !== null ? cell.nilai : '';
          obj[`${cell.shortLabel} - Kafalah (Rp)`] = cell.kafalah !== null ? cell.kafalah : '';
        }
      });
      if (activeIndicatorDef) {
        obj[`Rata-rata (${activeIndicatorDef.satuan})`] = row.avgIndicator ?? '';
        obj[`Total (${activeIndicatorDef.satuan})`] = row.sumIndicator;
      } else {
        obj['Rata-rata Nilai'] = row.avgNilai ?? '';
        obj['Total Kafalah (Rp)'] = row.totalKafalah;
      }
      return obj;
    });

    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Tren Per Dai');
    const safeScope = String(payload.session.jabatan || 'Monitoring')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 30);
    XLSX.writeFile(wb, `Tren_Per_Dai_${safeScope}.xlsx`);
  };

  return (
    <div className="space-y-4">
      {/* Fokus Grafik 1 Dai (muncul saat memilih Dai di dropdown atau klik ikon grafik di baris) */}
      {focusedRow && viewMode !== 'table' && (
        <div className="surface-card p-4 space-y-3 border-2" style={{ borderColor: 'var(--accent-primary)' }}>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <span
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  <LineChartIcon className="h-3 w-3" />
                  Fokus Tren Per Dai
                </span>
                <h3 className="text-xs sm:text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  {focusedRow.namaDai}
                </h3>
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  ({focusedRow.kabupaten})
                </span>
              </div>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {activeIndicatorDef
                  ? `Tren bulanan ${activeIndicatorDef.label} dibanding rata-rata wilayah.`
                  : 'Perbandingan Nilai Kinerja (garis) & Total Kafalah (batang) dari bulan ke bulan.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onOpenDaiDetail(focusedRow.raw.id, 'riwayat')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px] font-bold"
              >
                <BarChart3 className="h-3.5 w-3.5" />
                Buka Rincian
              </button>
              <button
                type="button"
                onClick={() => setFocusedDaiId('')}
                className="inline-flex items-center gap-1 h-8 px-2.5 rounded-lg border text-[11px] font-bold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-secondary)',
                }}
              >
                <X className="h-3.5 w-3.5" />
                Tutup
              </button>
            </div>
          </div>

          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={focusedChartData} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                {activeIndicatorDef ? (
                  <>
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-popover)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val, name) => [
                        `${formatNumberId(Number(val ?? 0))} ${activeIndicatorDef.satuan}`,
                        String(name),
                      ]}
                      labelFormatter={(lbl) => {
                        const found = focusedChartData.find((d) => d.shortLabel === lbl);
                        return found ? found.monthLabel : String(lbl);
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Line
                      type="monotone"
                      dataKey="indVal"
                      name={`${focusedRow.namaDai} (${activeIndicatorDef.shortLabel})`}
                      stroke="#0f766e"
                      strokeWidth={3}
                      dot={{ r: 4 }}
                      connectNulls
                    />
                    <Line
                      type="monotone"
                      dataKey="indAvgWilayah"
                      name="Rata-rata Wilayah"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </>
                ) : (
                  <>
                    <YAxis
                      yAxisId="left"
                      domain={[0, 100]}
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    />
                    <YAxis
                      yAxisId="right"
                      orientation="right"
                      tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      tickFormatter={(v) => `${v} jt`}
                    />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-popover)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val, name) => {
                        const nm = String(name ?? '');
                        if (nm === 'Kafalah (Jt)') {
                          return [
                            `Rp ${formatNumberId(Math.round(Number(val ?? 0) * 1_000_000))}`,
                            'Total Kafalah',
                          ];
                        }
                        return [formatScoreId(Number(val ?? 0)), nm];
                      }}
                      labelFormatter={(lbl) => {
                        const found = focusedChartData.find((d) => d.shortLabel === lbl);
                        return found ? found.monthLabel : String(lbl);
                      }}
                    />
                    <Legend wrapperStyle={{ fontSize: '11px' }} />
                    <Bar
                      yAxisId="right"
                      dataKey="kafalahJuta"
                      name="Kafalah (Jt)"
                      fill="#10b981"
                      fillOpacity={0.35}
                      radius={[6, 6, 0, 0]}
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="nilai"
                      name="Nilai Kinerja Dai"
                      stroke="#0f766e"
                      strokeWidth={2.8}
                      dot={{ r: 4.5 }}
                      connectNulls
                    />
                    <Line
                      yAxisId="left"
                      type="monotone"
                      dataKey="rataWilayah"
                      name="Rata-rata Wilayah"
                      stroke="#94a3b8"
                      strokeWidth={2}
                      strokeDasharray="5 4"
                      dot={{ r: 3 }}
                      connectNulls
                    />
                  </>
                )}
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Matriks Tren Bulan ke Bulan Per Dai */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-4 py-3 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
        >
          <div className="min-w-0">
            <h2 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Tren Bulan ke Bulan Per Dai —{' '}
              {activeIndicatorDef
                ? activeIndicatorDef.label
                : metricMode === 'nilai'
                  ? 'Nilai Kinerja (0–100)'
                  : metricMode === 'kafalah'
                    ? 'Total Kafalah (Rp)'
                    : 'Nilai Kinerja & Kafalah Bersamaan'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Menampilkan {formatNumberId(sortedMatrixRows.length)} Dai lintas{' '}
              {selectedMonthsAsc.length} periode. Klik header kolom untuk mengurutkan atau klik ikon grafik untuk menyorot tren 1 Dai.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <select
              aria-label="Pilih metrik tren per dai"
              value={metricMode}
              onChange={(e) => {
                setMetricMode(e.target.value);
                if (e.target.value === 'kafalah') {
                  setSortState({ key: 'total_kafalah', dir: 'desc' });
                } else if (e.target.value === 'nilai' || e.target.value === 'nilai_kafalah') {
                  setSortState({ key: 'avg_nilai', dir: 'desc' });
                } else {
                  setSortState({ key: 'avg_ind', dir: 'desc' });
                }
              }}
              className="h-9 rounded-xl border px-2.5 text-xs font-bold cursor-pointer max-w-full sm:max-w-[270px]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <optgroup label="Ringkasan Utama">
                <option value="nilai_kafalah">Nilai Kinerja &amp; Kafalah (Bersamaan)</option>
                <option value="nilai">Nilai Kinerja Saja (0–100)</option>
                <option value="kafalah">Total Kafalah Saja (Rp)</option>
              </optgroup>
              <optgroup label="A. Karya Unggulan (Angka)">
                {NUMERIC_INDICATOR_DEFS.filter((d) => d.group === 'A. Karya Unggulan').map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
              <optgroup label="B–F. Indikator Kinerja (Angka)">
                {NUMERIC_INDICATOR_DEFS.filter((d) => d.group !== 'A. Karya Unggulan').map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.label}
                  </option>
                ))}
              </optgroup>
            </select>

            <select
              aria-label="Sorot grafik 1 Dai"
              value={focusedDaiId}
              onChange={(e) => setFocusedDaiId(e.target.value)}
              className="h-9 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer max-w-full sm:max-w-[210px]"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="">Sorot Grafik Per Dai...</option>
              {sortedMatrixRows.map((r) => (
                <option key={r.raw.id} value={r.raw.id}>
                  {r.namaDai}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleExportTrendExcel}
              disabled={sortedMatrixRows.length === 0}
              className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Excel Tren</span>
            </button>
          </div>
        </div>

        <div className="md:hidden px-3.5 py-2 text-[10.5px] font-semibold border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)', backgroundColor: 'var(--bg-surface)' }}>
          Geser tabel ke samping untuk melihat seluruh bulan &amp; kolom ringkasan.
        </div>

        {sortedMatrixRows.length === 0 || selectedMonthsAsc.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Belum ada data tren Dai pada filter &amp; periode yang dipilih.
          </div>
        ) : (
          <div className="overflow-x-auto w-full">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="text-[10px] font-bold uppercase tracking-wider border-b"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="py-2.5 px-2.5 text-center w-10">No</th>
                  <th
                    onClick={() => toggleSort('nama', 'asc')}
                    className="py-2.5 px-3 min-w-[205px] max-w-[260px] md:sticky md:left-0 md:z-20 border-r cursor-pointer select-none"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <span className="inline-flex items-center gap-1">
                      Nama Dai / Penempatan
                      <SortIcon active={sortState.key === 'nama'} dir={sortState.dir} />
                    </span>
                  </th>

                  {selectedMonthsAsc.map((ym, mIdx) => {
                    const mKey = `month:${mIdx}`;
                    return (
                      <th
                        key={ym}
                        onClick={() => toggleSort(mKey, 'desc')}
                        className={`py-2.5 px-2.5 text-right whitespace-nowrap cursor-pointer select-none ${
                          metricMode === 'nilai_kafalah' ? 'min-w-[116px]' : 'min-w-[92px]'
                        }`}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          {shortMonthLabel(ym)}
                          <SortIcon active={sortState.key === mKey} dir={sortState.dir} />
                        </span>
                        {metricMode === 'nilai_kafalah' && (
                          <span className="block text-[9px] font-normal normal-case opacity-75">
                            Nilai · Kafalah
                          </span>
                        )}
                      </th>
                    );
                  })}

                  {activeIndicatorDef ? (
                    <>
                      <th
                        onClick={() => toggleSort('avg_ind', 'desc')}
                        className="py-2.5 px-3 text-right whitespace-nowrap cursor-pointer select-none min-w-[90px] border-l"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          Rata-rata
                          <SortIcon active={sortState.key === 'avg_ind'} dir={sortState.dir} />
                        </span>
                      </th>
                      <th
                        onClick={() => toggleSort('sum_ind', 'desc')}
                        className="py-2.5 px-3 text-right whitespace-nowrap cursor-pointer select-none min-w-[90px]"
                      >
                        <span className="inline-flex items-center justify-end gap-1">
                          Total
                          <SortIcon active={sortState.key === 'sum_ind'} dir={sortState.dir} />
                        </span>
                      </th>
                    </>
                  ) : (
                    <>
                      {metricMode !== 'kafalah' && (
                        <th
                          onClick={() => toggleSort('avg_nilai', 'desc')}
                          className="py-2.5 px-3 text-right whitespace-nowrap cursor-pointer select-none min-w-[92px] border-l"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="inline-flex items-center justify-end gap-1">
                            Rata2 Nilai
                            <SortIcon active={sortState.key === 'avg_nilai'} dir={sortState.dir} />
                          </span>
                        </th>
                      )}
                      {metricMode !== 'nilai' && (
                        <th
                          onClick={() => toggleSort('total_kafalah', 'desc')}
                          className={`py-2.5 px-3 text-right whitespace-nowrap cursor-pointer select-none min-w-[120px] ${
                            metricMode === 'kafalah' ? 'border-l' : ''
                          }`}
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="inline-flex items-center justify-end gap-1">
                            Total Kafalah
                            <SortIcon active={sortState.key === 'total_kafalah'} dir={sortState.dir} />
                          </span>
                        </th>
                      )}
                    </>
                  )}

                  <th
                    onClick={() => toggleSort('delta', 'desc')}
                    className="py-2.5 px-2.5 text-center whitespace-nowrap cursor-pointer select-none min-w-[82px]"
                  >
                    <span className="inline-flex items-center justify-center gap-1">
                      Tren
                      <SortIcon active={sortState.key === 'delta'} dir={sortState.dir} />
                    </span>
                  </th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap w-24">Aksi</th>
                </tr>
              </thead>

              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {sortedMatrixRows.map((row, idx) => {
                  const isFocused = focusedDaiId === row.raw.id;
                  const activeDelta = activeIndicatorDef
                    ? row.deltaIndicator
                    : metricMode === 'kafalah'
                      ? row.deltaKafalah
                      : row.deltaNilai;

                  return (
                    <tr
                      key={row.raw.id}
                      className="transition-colors hover:bg-[var(--bg-surface-muted)]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: isFocused ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <td className="py-2.5 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td
                        className="py-2.5 px-3 md:sticky md:left-0 md:z-10 border-r"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: isFocused ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        }}
                      >
                        <div className="font-extrabold text-xs leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {row.namaDai}
                        </div>
                        <div className="text-[10px] truncate max-w-[235px]" style={{ color: 'var(--text-muted)' }}>
                          {row.kabupaten}
                          {row.raw.kelompok ? ` · ${row.raw.kelompok}` : ''}
                        </div>
                      </td>

                      {row.cells.map((cell) => {
                        const lvlColors =
                          cell.calc?.evaluation && cell.nilai !== null
                            ? getLevelColorClasses(cell.calc.evaluation.level.color)
                            : null;

                        return (
                          <td
                            key={cell.monthYm}
                            className="py-2 px-2.5 text-right tabular-nums align-middle whitespace-nowrap"
                          >
                            {activeIndicatorDef ? (
                              cell.indicatorValue !== null ? (
                                <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                  {formatNumberId(cell.indicatorValue)}
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )
                            ) : metricMode === 'nilai' ? (
                              cell.nilai !== null ? (
                                <div className="inline-flex flex-col items-end gap-0.5">
                                  <span
                                    className="font-black text-xs"
                                    style={{ color: lvlColors ? lvlColors.text : 'var(--text-primary)' }}
                                  >
                                    {formatScoreId(cell.nilai)}
                                  </span>
                                  {cell.statusTag === 'ARSIP' && (
                                    <span className="text-[9px] font-bold text-indigo-600 dark:text-indigo-400">
                                      Arsip
                                    </span>
                                  )}
                                </div>
                              ) : cell.statusTag === 'MENUNGGU' ? (
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                  Menunggu
                                </span>
                              ) : cell.statusTag === 'DITOLAK' ? (
                                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                  Revisi
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )
                            ) : metricMode === 'kafalah' ? (
                              cell.kafalah !== null && cell.kafalah > 0 ? (
                                <span className="font-extrabold text-emerald-700 dark:text-emerald-400">
                                  {formatCompactRp(cell.kafalah)}
                                </span>
                              ) : cell.statusTag === 'MENUNGGU' ? (
                                <span className="text-[10px] font-semibold text-amber-600 dark:text-amber-400">
                                  Menunggu
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )
                            ) : (
                              /* DEFAULT: NILAI & KAFALAH BERSAMAAN */
                              cell.nilai !== null || (cell.kafalah !== null && cell.kafalah > 0) ? (
                                <div className="inline-flex flex-col items-end leading-tight gap-0.5">
                                  <span
                                    className="font-black text-xs"
                                    style={{ color: lvlColors ? lvlColors.text : 'var(--text-primary)' }}
                                  >
                                    {cell.nilai !== null ? formatScoreId(cell.nilai) : '-'}
                                    {cell.statusTag === 'ARSIP' && (
                                      <span className="ml-1 text-[8.5px] font-bold text-indigo-600 dark:text-indigo-400">
                                        Arsip
                                      </span>
                                    )}
                                  </span>
                                  <span className="text-[10.5px] font-bold text-emerald-700 dark:text-emerald-400">
                                    {cell.kafalah !== null ? formatCompactRp(cell.kafalah) : 'Rp 0'}
                                  </span>
                                </div>
                              ) : cell.statusTag === 'MENUNGGU' ? (
                                <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400">
                                  Menunggu
                                </span>
                              ) : cell.statusTag === 'DITOLAK' ? (
                                <span className="text-[10px] font-bold text-rose-600 dark:text-rose-400">
                                  Revisi
                                </span>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )
                            )}
                          </td>
                        );
                      })}

                      {activeIndicatorDef ? (
                        <>
                          <td
                            className="py-2.5 px-3 text-right font-extrabold tabular-nums border-l"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                          >
                            {row.avgIndicator !== null ? formatScoreId(row.avgIndicator) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            {row.reportedMonths > 0 ? formatNumberId(row.sumIndicator) : '—'}
                          </td>
                        </>
                      ) : (
                        <>
                          {metricMode !== 'kafalah' && (
                            <td
                              className="py-2.5 px-3 text-right font-black tabular-nums border-l"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                            >
                              {row.avgNilai !== null ? formatScoreId(row.avgNilai) : '—'}
                            </td>
                          )}
                          {metricMode !== 'nilai' && (
                            <td
                              className={`py-2.5 px-3 text-right font-black tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap ${
                                metricMode === 'kafalah' ? 'border-l' : ''
                              }`}
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <div>{formatRupiah(row.totalKafalah)}</div>
                              {row.avgKafalah !== null && row.avgKafalah > 0 && (
                                <div className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                  ~{formatRupiah(row.avgKafalah)}/bln
                                </div>
                              )}
                            </td>
                          )}
                        </>
                      )}

                      <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                        {activeDelta === null ? (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            —
                          </span>
                        ) : activeDelta > 0 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-400">
                            <ArrowUpRight className="h-3 w-3" />
                            {metricMode === 'kafalah'
                              ? `+${formatNumberId(Math.round(activeDelta / 1000))}rb`
                              : `+${formatScoreId(activeDelta)}`}
                          </span>
                        ) : activeDelta < 0 ? (
                          <span className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-400">
                            <ArrowDownRight className="h-3 w-3" />
                            {metricMode === 'kafalah'
                              ? `${formatNumberId(Math.round(activeDelta / 1000))}rb`
                              : formatScoreId(activeDelta)}
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
                            style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}
                          >
                            <Minus className="h-3 w-3" />0
                          </span>
                        )}
                      </td>

                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setFocusedDaiId(isFocused ? '' : row.raw.id)}
                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg border cursor-pointer transition-colors"
                            style={{
                              borderColor: isFocused ? 'var(--accent-primary)' : 'var(--border-subtle)',
                              backgroundColor: isFocused ? 'var(--accent-primary)' : 'var(--bg-surface)',
                              color: isFocused ? '#ffffff' : 'var(--accent-primary)',
                            }}
                            title="Sorot grafik tren Dai ini"
                          >
                            <LineChartIcon className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDaiDetail(row.raw.id, 'riwayat')}
                            className="btn-secondary !min-h-0 h-7 px-2 text-[10px] font-bold"
                            title="Buka rincian lengkap Dai ini"
                          >
                            Rincian
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>

              <tfoot>
                <tr
                  className="border-t-2 font-extrabold text-[11px]"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <td className="py-2.5 px-2.5 text-center">Σ</td>
                  <td
                    className="py-2.5 px-3 md:sticky md:left-0 md:z-10 border-r"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    {activeIndicatorDef
                      ? `Total / Rata2 (${formatNumberId(sortedMatrixRows.length)} Dai)`
                      : `Rata2 Nilai & Total Kafalah (${formatNumberId(sortedMatrixRows.length)} Dai)`}
                  </td>

                  {monthlyFooterSummary.perMonth.map((m) => (
                    <td key={m.monthYm} className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                      {activeIndicatorDef ? (
                        <div>
                          <div>{formatNumberId(m.sumInd)}</div>
                          <div className="text-[9.5px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                            Ø {m.avgInd !== null ? formatScoreId(m.avgInd) : '-'}
                          </div>
                        </div>
                      ) : metricMode === 'nilai' ? (
                        <span>{m.avgNilai !== null ? formatScoreId(m.avgNilai) : '—'}</span>
                      ) : metricMode === 'kafalah' ? (
                        <span className="text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(m.totalKafalah)}
                        </span>
                      ) : (
                        <div className="leading-tight">
                          <div>{m.avgNilai !== null ? formatScoreId(m.avgNilai) : '—'}</div>
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(m.totalKafalah)}
                          </div>
                        </div>
                      )}
                    </td>
                  ))}

                  {activeIndicatorDef ? (
                    <>
                      <td
                        className="py-2.5 px-3 text-right tabular-nums border-l"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                      >
                        {monthlyFooterSummary.grandAvgInd !== null
                          ? formatScoreId(monthlyFooterSummary.grandAvgInd)
                          : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatNumberId(monthlyFooterSummary.grandSumInd)}
                      </td>
                    </>
                  ) : (
                    <>
                      {metricMode !== 'kafalah' && (
                        <td
                          className="py-2.5 px-3 text-right tabular-nums border-l"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                        >
                          {monthlyFooterSummary.grandAvgNilai !== null
                            ? formatScoreId(monthlyFooterSummary.grandAvgNilai)
                            : '—'}
                        </td>
                      )}
                      {metricMode !== 'nilai' && (
                        <td
                          className={`py-2.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400 whitespace-nowrap ${
                            metricMode === 'kafalah' ? 'border-l' : ''
                          }`}
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          {formatRupiah(monthlyFooterSummary.grandTotalKafalah)}
                        </td>
                      )}
                    </>
                  )}
                  <td colSpan={2} className="py-2.5 px-2.5" />
                </tr>
              </tfoot>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

/* ============================================================================
   SECTION B: TAB BARU "RINCIAN KESELURUHAN DAI" (SEMUA ITEM ANGKA KINERJA)
   ============================================================================ */

export interface MonitoringAllDaiNumericTabProps {
  activeMonth: string;
  filteredRows: Array<{ raw: MonitoringDaiUser; calc: DaiKafalahCalculationRow }>;
  scopeLabel: string;
  onOpenDaiDetail: (daiId: string, tab: 'kinerja' | 'kafalah' | 'riwayat') => void;
}

interface AllDaiNumericRow {
  raw: MonitoringDaiUser;
  calc: DaiKafalahCalculationRow;
  hasReport: boolean;
  statusLabel: string;
  statusTone: 'emerald' | 'amber' | 'rose' | 'slate';
  nilai: number | null;
  kafalah: number;
  a1: number | null;
  a2: number | null;
  a3: number | null;
  a4: number | null;
  a5: number | null;
  totKud: number | null;
  berkantor: number | null;
  sharing: number | null;
  c1Hlk: number | null;
  c1Pst: number | null;
  c1Akt: number | null;
  c2DirHlk: number | null;
  c2DirPst: number | null;
  c2DirAkt: number | null;
  c2TahHlk: number | null;
  c2TahPst: number | null;
  c2TahAkt: number | null;
  c2Hlk: number | null;
  c2Pst: number | null;
  c2Akt: number | null;
  khotbah: number | null;
  taklim: number | null;
  silatInt: number | null;
  silatEks: number | null;
  absenTrb: number | null;
}

type NumericColKey =
  | 'nama'
  | 'nilai'
  | 'kafalah'
  | 'a1'
  | 'a2'
  | 'a3'
  | 'a4'
  | 'a5'
  | 'totKud'
  | 'berkantor'
  | 'sharing'
  | 'c1Hlk'
  | 'c1Pst'
  | 'c1Akt'
  | 'c2DirHlk'
  | 'c2DirPst'
  | 'c2DirAkt'
  | 'c2TahHlk'
  | 'c2TahPst'
  | 'c2TahAkt'
  | 'c2Hlk'
  | 'c2Pst'
  | 'c2Akt'
  | 'khotbah'
  | 'taklim'
  | 'silatInt'
  | 'silatEks'
  | 'absenTrb';

export const MonitoringAllDaiNumericTab: React.FC<MonitoringAllDaiNumericTabProps> = ({
  activeMonth,
  filteredRows,
  scopeLabel,
  onOpenDaiDetail,
}) => {
  const [showDirosaTahsin, setShowDirosaTahsin] = useState(false);
  const [sortState, setSortState] = useState<{ key: NumericColKey; dir: 'asc' | 'desc' }>({
    key: 'nilai',
    dir: 'desc',
  });

  const toggleSort = (key: NumericColKey, defaultDir: 'asc' | 'desc' = 'desc') => {
    setSortState((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  const rows: AllDaiNumericRow[] = useMemo(() => {
    return filteredRows.map(({ raw, calc }) => {
      const rep = calc.report;
      const hasReport = Boolean(calc.hasReport && rep);
      const showNilai =
        calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && Boolean(calc.evaluation);
      const nilai = showNilai ? Math.round(calc.nilaiKinerja * 100) / 100 : null;
      const kafalah = calc.nilaiTersembunyiBelumVerifikasi ? 0 : calc.totalKafalah;

      let statusLabel = 'Belum';
      let statusTone: AllDaiNumericRow['statusTone'] = 'slate';
      if (calc.hasReport) {
        if (calc.verifikasiStatus === 'Diterima') {
          statusLabel = 'Diterima';
          statusTone = 'emerald';
        } else if (calc.verifikasiStatus === 'Ditolak') {
          statusLabel = 'Revisi';
          statusTone = 'rose';
        } else {
          statusLabel = 'Menunggu';
          statusTone = 'amber';
        }
      }

      const a1 = hasReport ? toNum(rep!.a1_jml) : null;
      const a2 = hasReport ? toNum(rep!.a2_jml) : null;
      const a3 = hasReport ? toNum(rep!.a3_jml) : null;
      const a4 = hasReport ? toNum(rep!.a4_jml) : null;
      const a5 = hasReport ? toNum(rep!.a5_jml) : null;
      const totKud = hasReport ? (a1 || 0) + (a2 || 0) + (a3 || 0) + (a4 || 0) + (a5 || 0) : null;

      return {
        raw,
        calc,
        hasReport,
        statusLabel,
        statusTone,
        nilai,
        kafalah,
        a1,
        a2,
        a3,
        a4,
        a5,
        totKud,
        berkantor: hasReport ? toNum(rep!.waktu_berkantor_jam) : null,
        sharing: hasReport ? toNum(rep!.sharing_dai_jml) : null,
        c1Hlk: hasReport ? toNum(rep!.c1_halaqah) : null,
        c1Pst: hasReport ? toNum(rep!.c1_peserta) : null,
        c1Akt: hasReport ? toNum(rep!.c1_aktif) : null,
        c2DirHlk: hasReport ? toNum(rep!.c2_dirosa_halaqah) : null,
        c2DirPst: hasReport ? toNum(rep!.c2_dirosa_peserta) : null,
        c2DirAkt: hasReport ? toNum(rep!.c2_dirosa_aktif) : null,
        c2TahHlk: hasReport ? toNum(rep!.c2_tahsin_halaqah) : null,
        c2TahPst: hasReport ? toNum(rep!.c2_tahsin_peserta) : null,
        c2TahAkt: hasReport ? toNum(rep!.c2_tahsin_aktif) : null,
        c2Hlk: hasReport ? toNum(rep!.c2_total_halaqah) : null,
        c2Pst: hasReport ? toNum(rep!.c2_total_peserta) : null,
        c2Akt: hasReport ? toNum(rep!.c2_total_aktif) : null,
        khotbah: hasReport ? toNum(rep!.khotbah_jumat) : null,
        taklim: hasReport ? toNum(rep!.taklim_tablig) : null,
        silatInt: hasReport ? toNum(rep!.silaturahmi_internal_jml) : null,
        silatEks: hasReport ? toNum(rep!.silaturahmi_eksternal_jml) : null,
        absenTrb: hasReport ? toNum(rep!.ketidakhadiran_tarbiyah) : null,
      };
    });
  }, [filteredRows]);

  const sortedRows = useMemo(() => {
    const list = [...rows];
    list.sort((a, b) => {
      const { key, dir } = sortState;
      if (key === 'nama') {
        const cmp = a.calc.namaDai.localeCompare(b.calc.namaDai, 'id');
        return dir === 'asc' ? cmp : -cmp;
      }
      if (key === 'kafalah') {
        const cmp = compareNullableNum(a.kafalah > 0 ? a.kafalah : null, b.kafalah > 0 ? b.kafalah : null, dir);
        return cmp !== 0 ? cmp : a.calc.namaDai.localeCompare(b.calc.namaDai, 'id');
      }
      const va = a[key] as number | null;
      const vb = b[key] as number | null;
      const cmp = compareNullableNum(va, vb, dir);
      return cmp !== 0 ? cmp : a.calc.namaDai.localeCompare(b.calc.namaDai, 'id');
    });
    return list;
  }, [rows, sortState]);

  const totals = useMemo(() => {
    const sumField = (getter: (r: AllDaiNumericRow) => number | null) => {
      let sum = 0;
      let count = 0;
      rows.forEach((r) => {
        const v = getter(r);
        if (v !== null) {
          sum += v;
          count++;
        }
      });
      return {
        sum: Math.round(sum * 100) / 100,
        avg: count > 0 ? Math.round((sum / count) * 100) / 100 : null,
        count,
      };
    };
    const totalKafalah = rows.reduce((s, r) => s + r.kafalah, 0);
    const kafalahPaidCount = rows.filter((r) => r.kafalah > 0).length;
    return {
      nilai: sumField((r) => r.nilai),
      totalKafalah,
      avgKafalah: kafalahPaidCount > 0 ? Math.round(totalKafalah / kafalahPaidCount) : 0,
      a1: sumField((r) => r.a1),
      a2: sumField((r) => r.a2),
      a3: sumField((r) => r.a3),
      a4: sumField((r) => r.a4),
      a5: sumField((r) => r.a5),
      totKud: sumField((r) => r.totKud),
      berkantor: sumField((r) => r.berkantor),
      sharing: sumField((r) => r.sharing),
      c1Hlk: sumField((r) => r.c1Hlk),
      c1Pst: sumField((r) => r.c1Pst),
      c1Akt: sumField((r) => r.c1Akt),
      c2DirHlk: sumField((r) => r.c2DirHlk),
      c2DirPst: sumField((r) => r.c2DirPst),
      c2DirAkt: sumField((r) => r.c2DirAkt),
      c2TahHlk: sumField((r) => r.c2TahHlk),
      c2TahPst: sumField((r) => r.c2TahPst),
      c2TahAkt: sumField((r) => r.c2TahAkt),
      c2Hlk: sumField((r) => r.c2Hlk),
      c2Pst: sumField((r) => r.c2Pst),
      c2Akt: sumField((r) => r.c2Akt),
      khotbah: sumField((r) => r.khotbah),
      taklim: sumField((r) => r.taklim),
      silatInt: sumField((r) => r.silatInt),
      silatEks: sumField((r) => r.silatEks),
      absenTrb: sumField((r) => r.absenTrb),
    };
  }, [rows]);

  const handleExportAllNumericExcel = () => {
    if (sortedRows.length === 0) return;
    const data = sortedRows.map((r, idx) => ({
      No: idx + 1,
      'ID Dai': r.raw.id,
      'Nama Dai / Daiyah': r.calc.namaDai,
      Kelompok: r.raw.kelompok || '-',
      Wilayah: r.calc.kabupatenPenempatan || r.calc.provinsiPenempatan || '-',
      'Status Laporan': r.statusLabel,
      'Nilai Kinerja': r.nilai ?? '',
      'Total Kafalah (Rp)': r.kafalah,
      'A1 Pengajar Quran': r.a1 ?? '',
      'A2 Murabbi': r.a2 ?? '',
      'A3 Pengurus': r.a3 ?? '',
      'A4 Camaba STIBA': r.a4 ?? '',
      'A5 Camaba Sekolah Dai': r.a5 ?? '',
      'Total Karya Unggulan': r.totKud ?? '',
      'Berkantor (Jam)': r.berkantor ?? '',
      'Sharing Dai (Kali)': r.sharing ?? '',
      'C1 Tarbiah Halaqah': r.c1Hlk ?? '',
      'C1 Tarbiah Peserta': r.c1Pst ?? '',
      'C1 Tarbiah Aktif': r.c1Akt ?? '',
      'C2 Dirosa Halaqah': r.c2DirHlk ?? '',
      'C2 Dirosa Peserta': r.c2DirPst ?? '',
      'C2 Dirosa Aktif': r.c2DirAkt ?? '',
      'C2 Tahsin Halaqah': r.c2TahHlk ?? '',
      'C2 Tahsin Peserta': r.c2TahPst ?? '',
      'C2 Tahsin Aktif': r.c2TahAkt ?? '',
      'C2 Total Halaqah Quran': r.c2Hlk ?? '',
      'C2 Total Peserta Quran': r.c2Pst ?? '',
      'C2 Total Aktif Quran': r.c2Akt ?? '',
      'Khotbah Jumat': r.khotbah ?? '',
      'Taklim / Tablig': r.taklim ?? '',
      'Silaturahmi Internal': r.silatInt ?? '',
      'Silaturahmi Eksternal': r.silatEks ?? '',
      'Ketidakhadiran Tarbiah': r.absenTrb ?? '',
    }));

    const ws = XLSX.utils.json_to_sheet(data);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rincian Angka Dai');
    const safeScope = String(scopeLabel || 'Monitoring')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 30);
    XLSX.writeFile(wb, `Rincian_Keseluruhan_Dai_${safeScope}_${activeMonth}.xlsx`);
  };

  const renderNum = (val: number | null, bold = false) => {
    if (val === null) return <span style={{ color: 'var(--text-muted)' }}>—</span>;
    return (
      <span
        className={bold ? 'font-extrabold' : 'font-semibold'}
        style={{ color: val > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}
      >
        {formatNumberId(val)}
      </span>
    );
  };

  const renderColHead = (key: NumericColKey, label: string, sub?: string) => (
    <th
      onClick={() => toggleSort(key, 'desc')}
      className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none min-w-[58px]"
    >
      <span className="inline-flex items-center justify-end gap-0.5">
        {label}
        <SortIcon active={sortState.key === key} dir={sortState.dir} />
      </span>
      {sub && <span className="block text-[8.5px] font-normal normal-case opacity-75">{sub}</span>}
    </th>
  );

  const toneBadge = (tone: AllDaiNumericRow['statusTone']) => {
    if (tone === 'emerald')
      return { bg: 'rgba(16,185,129,0.14)', text: '#047857', border: 'rgba(16,185,129,0.35)' };
    if (tone === 'rose')
      return { bg: 'rgba(239,68,68,0.13)', text: '#b91c1c', border: 'rgba(239,68,68,0.35)' };
    if (tone === 'amber')
      return { bg: 'rgba(245,158,11,0.15)', text: '#b45309', border: 'rgba(245,158,11,0.38)' };
    return { bg: 'rgba(148,163,184,0.14)', text: '#475569', border: 'rgba(148,163,184,0.35)' };
  };

  return (
    <div className="surface-card overflow-hidden">
      <div
        className="px-4 py-3 border-b flex flex-col lg:flex-row lg:items-center justify-between gap-3"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <Table2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Rincian Keseluruhan Dai (Capaian Angka Kinerja, Nilai &amp; Kafalah) — {formatYearMonthId(activeMonth)}
            </h2>
          </div>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Seluruh item kinerja berbasis angka ({formatNumberId(sortedRows.length)} Dai sesuai filter aktif). Klik judul kolom untuk mengurutkan peringkat.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setShowDirosaTahsin((v) => !v)}
            className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
            style={{
              borderColor: showDirosaTahsin ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: showDirosaTahsin ? 'var(--accent-soft)' : 'var(--bg-surface)',
              color: showDirosaTahsin ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <Columns3 className="h-3.5 w-3.5" />
            <span>{showDirosaTahsin ? 'Sembunyikan Dirosa/Tahsin' : 'Rincian Dirosa & Tahsin'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportAllNumericExcel}
            disabled={sortedRows.length === 0}
            className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold disabled:opacity-50"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh Excel Rincian</span>
          </button>
        </div>
      </div>

      <div
        className="md:hidden px-3.5 py-2 text-[10.5px] font-semibold border-b"
        style={{
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-muted)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        Geser tabel ke samping untuk melihat seluruh item angka kinerja.
      </div>

      {sortedRows.length === 0 ? (
        <div className="p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Tidak ada data Dai yang sesuai filter saat ini.
        </div>
      ) : (
        <div className="overflow-x-auto w-full">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              {/* Baris Grup Header */}
              <tr
                className="text-[9.5px] font-extrabold uppercase tracking-wider border-b"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <th colSpan={5} className="py-1.5 px-3 text-left border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  Identitas, Nilai &amp; Kafalah
                </th>
                <th
                  colSpan={6}
                  className="py-1.5 px-2 text-center border-r text-amber-700 dark:text-amber-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(245,158,11,0.07)' }}
                >
                  A. Karya Unggulan
                </th>
                <th
                  colSpan={2}
                  className="py-1.5 px-2 text-center border-r text-sky-700 dark:text-sky-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(14,165,233,0.07)' }}
                >
                  B. Aktivitas
                </th>
                <th
                  colSpan={3}
                  className="py-1.5 px-2 text-center border-r text-emerald-700 dark:text-emerald-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(16,185,129,0.07)' }}
                >
                  C1. Halakah Tarbiah
                </th>
                <th
                  colSpan={showDirosaTahsin ? 9 : 3}
                  className="py-1.5 px-2 text-center border-r text-teal-700 dark:text-teal-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(20,184,166,0.07)' }}
                >
                  C2. Halakah Al-Qur&apos;an
                </th>
                <th
                  colSpan={2}
                  className="py-1.5 px-2 text-center border-r text-indigo-700 dark:text-indigo-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(99,102,241,0.07)' }}
                >
                  D. Dakwah
                </th>
                <th
                  colSpan={2}
                  className="py-1.5 px-2 text-center border-r text-purple-700 dark:text-purple-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(168,85,247,0.07)' }}
                >
                  E. Silaturahmi
                </th>
                <th
                  colSpan={1}
                  className="py-1.5 px-2 text-center border-r text-rose-700 dark:text-rose-400"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(244,63,94,0.07)' }}
                >
                  F. Trb
                </th>
                <th className="py-1.5 px-2 text-center">Detail</th>
              </tr>

              {/* Baris Kolom */}
              <tr
                className="text-[10px] font-bold uppercase tracking-wider border-b"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-2 px-2 text-center w-9">No</th>
                <th
                  onClick={() => toggleSort('nama', 'asc')}
                  className="py-2 px-3 min-w-[200px] max-w-[250px] md:sticky md:left-0 md:z-20 border-r cursor-pointer select-none"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span className="inline-flex items-center gap-1">
                    Nama Dai
                    <SortIcon active={sortState.key === 'nama'} dir={sortState.dir} />
                  </span>
                </th>
                <th className="py-2 px-2 text-center whitespace-nowrap">Status</th>
                {renderColHead('nilai', 'Nilai')}
                <th
                  onClick={() => toggleSort('kafalah', 'desc')}
                  className="py-2 px-2.5 text-right whitespace-nowrap cursor-pointer select-none min-w-[106px] border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-1">
                    Kafalah
                    <SortIcon active={sortState.key === 'kafalah'} dir={sortState.dir} />
                  </span>
                </th>

                {renderColHead('a1', 'A1', "Qur'an")}
                {renderColHead('a2', 'A2', 'Mrb')}
                {renderColHead('a3', 'A3', 'Pngrs')}
                {renderColHead('a4', 'A4', 'STIBA')}
                {renderColHead('a5', 'A5', 'S.Dai')}
                <th
                  onClick={() => toggleSort('totKud', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Tot
                    <SortIcon active={sortState.key === 'totKud'} dir={sortState.dir} />
                  </span>
                  <span className="block text-[8.5px] font-normal normal-case opacity-75">KUD</span>
                </th>

                {renderColHead('berkantor', 'Kantor', 'Jam')}
                <th
                  onClick={() => toggleSort('sharing', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Share
                    <SortIcon active={sortState.key === 'sharing'} dir={sortState.dir} />
                  </span>
                  <span className="block text-[8.5px] font-normal normal-case opacity-75">Kali</span>
                </th>

                {renderColHead('c1Hlk', 'Hlk')}
                {renderColHead('c1Pst', 'Pst')}
                <th
                  onClick={() => toggleSort('c1Akt', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Aktif
                    <SortIcon active={sortState.key === 'c1Akt'} dir={sortState.dir} />
                  </span>
                </th>

                {showDirosaTahsin && (
                  <>
                    {renderColHead('c2DirHlk', 'Dir', 'Hlk')}
                    {renderColHead('c2DirPst', 'Dir', 'Pst')}
                    {renderColHead('c2DirAkt', 'Dir', 'Akt')}
                    {renderColHead('c2TahHlk', 'Tah', 'Hlk')}
                    {renderColHead('c2TahPst', 'Tah', 'Pst')}
                    {renderColHead('c2TahAkt', 'Tah', 'Akt')}
                  </>
                )}
                {renderColHead('c2Hlk', 'Hlk', 'Tot')}
                {renderColHead('c2Pst', 'Pst', 'Tot')}
                <th
                  onClick={() => toggleSort('c2Akt', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Aktif
                    <SortIcon active={sortState.key === 'c2Akt'} dir={sortState.dir} />
                  </span>
                  <span className="block text-[8.5px] font-normal normal-case opacity-75">Tot</span>
                </th>

                {renderColHead('khotbah', 'Khb', 'Jumat')}
                <th
                  onClick={() => toggleSort('taklim', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Taklim
                    <SortIcon active={sortState.key === 'taklim'} dir={sortState.dir} />
                  </span>
                </th>

                {renderColHead('silatInt', 'Int')}
                <th
                  onClick={() => toggleSort('silatEks', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Eks
                    <SortIcon active={sortState.key === 'silatEks'} dir={sortState.dir} />
                  </span>
                </th>

                <th
                  onClick={() => toggleSort('absenTrb', 'desc')}
                  className="py-2 px-2 text-right whitespace-nowrap cursor-pointer select-none border-r"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span className="inline-flex items-center justify-end gap-0.5">
                    Absen
                    <SortIcon active={sortState.key === 'absenTrb'} dir={sortState.dir} />
                  </span>
                </th>

                <th className="py-2 px-2.5 text-center whitespace-nowrap">Aksi</th>
              </tr>
            </thead>

            <tbody className="divide-y tabular-nums" style={{ borderColor: 'var(--border-subtle)' }}>
              {sortedRows.map((r, idx) => {
                const badge = toneBadge(r.statusTone);
                const lvlColors =
                  r.calc.evaluation && r.nilai !== null
                    ? getLevelColorClasses(r.calc.evaluation.level.color)
                    : null;

                return (
                  <tr
                    key={r.raw.id}
                    className="transition-colors hover:bg-[var(--bg-surface-muted)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-2 px-2 text-center font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}
                    </td>
                    <td
                      className="py-2 px-3 md:sticky md:left-0 md:z-10 border-r"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => onOpenDaiDetail(r.raw.id, 'kinerja')}
                        className="text-left hover:underline cursor-pointer"
                      >
                        <div className="font-extrabold text-xs leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {r.calc.namaDai}
                        </div>
                      </button>
                      <div className="text-[10px] truncate max-w-[230px]" style={{ color: 'var(--text-muted)' }}>
                        {r.calc.kabupatenPenempatan || r.calc.provinsiPenempatan || '-'}
                        {r.raw.kelompok ? ` · ${r.raw.kelompok}` : ''}
                      </div>
                    </td>
                    <td className="py-2 px-2 text-center whitespace-nowrap">
                      <span
                        className="inline-flex rounded px-1.5 py-0.5 text-[9.5px] font-bold border"
                        style={{ backgroundColor: badge.bg, color: badge.text, borderColor: badge.border }}
                      >
                        {r.statusLabel}
                      </span>
                    </td>
                    <td className="py-2 px-2 text-right whitespace-nowrap">
                      {r.nilai !== null ? (
                        <span
                          className="font-black text-xs"
                          style={{ color: lvlColors ? lvlColors.text : 'var(--text-primary)' }}
                        >
                          {formatScoreId(r.nilai)}
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td
                      className="py-2 px-2.5 text-right font-extrabold whitespace-nowrap border-r text-emerald-700 dark:text-emerald-400"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {r.kafalah > 0 ? formatRupiah(r.kafalah) : <span style={{ color: 'var(--text-muted)' }}>Rp 0</span>}
                    </td>

                    <td className="py-2 px-2 text-right">{renderNum(r.a1)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.a2)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.a3)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.a4)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.a5)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(245,158,11,0.04)' }}
                    >
                      {renderNum(r.totKud, true)}
                    </td>

                    <td className="py-2 px-2 text-right">{renderNum(r.berkantor)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {renderNum(r.sharing)}
                    </td>

                    <td className="py-2 px-2 text-right">{renderNum(r.c1Hlk)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.c1Pst)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(16,185,129,0.04)' }}
                    >
                      {renderNum(r.c1Akt, true)}
                    </td>

                    {showDirosaTahsin && (
                      <>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2DirHlk)}</td>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2DirPst)}</td>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2DirAkt)}</td>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2TahHlk)}</td>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2TahPst)}</td>
                        <td className="py-2 px-2 text-right">{renderNum(r.c2TahAkt)}</td>
                      </>
                    )}
                    <td className="py-2 px-2 text-right">{renderNum(r.c2Hlk)}</td>
                    <td className="py-2 px-2 text-right">{renderNum(r.c2Pst)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'rgba(20,184,166,0.04)' }}
                    >
                      {renderNum(r.c2Akt, true)}
                    </td>

                    <td className="py-2 px-2 text-right">{renderNum(r.khotbah)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {renderNum(r.taklim)}
                    </td>

                    <td className="py-2 px-2 text-right">{renderNum(r.silatInt)}</td>
                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {renderNum(r.silatEks)}
                    </td>

                    <td
                      className="py-2 px-2 text-right border-r"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {r.absenTrb !== null && r.absenTrb > 0 ? (
                        <span className="font-extrabold text-rose-600 dark:text-rose-400">
                          {formatNumberId(r.absenTrb)}
                        </span>
                      ) : (
                        renderNum(r.absenTrb)
                      )}
                    </td>

                    <td className="py-2 px-2.5 text-center whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => onOpenDaiDetail(r.raw.id, 'kinerja')}
                        className="btn-secondary !min-h-0 h-7 px-2 text-[10px] font-bold"
                      >
                        Rincian
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>

            <tfoot className="tabular-nums text-[11px]">
              {/* Row 1: Total Keseluruhan */}
              <tr
                className="border-t-2 font-extrabold"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
              >
                <td className="py-2.5 px-2 text-center">Σ</td>
                <td
                  className="py-2.5 px-3 md:sticky md:left-0 md:z-10 border-r"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  TOTAL KESELURUHAN ({formatNumberId(sortedRows.length)} Dai)
                </td>
                <td className="py-2.5 px-2 text-center text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(totals.berkantor.count)} Lapor
                </td>
                <td className="py-2.5 px-2 text-right" style={{ color: 'var(--accent-primary)' }}>
                  {totals.nilai.avg !== null ? `Ø ${formatScoreId(totals.nilai.avg)}` : '—'}
                </td>
                <td
                  className="py-2.5 px-2.5 text-right whitespace-nowrap border-r text-emerald-700 dark:text-emerald-400"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {formatRupiah(totals.totalKafalah)}
                </td>

                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.a1.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.a2.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.a3.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.a4.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.a5.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.totKud.sum)}
                </td>

                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.berkantor.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.sharing.sum)}
                </td>

                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c1Hlk.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c1Pst.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.c1Akt.sum)}
                </td>

                {showDirosaTahsin && (
                  <>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2DirHlk.sum)}</td>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2DirPst.sum)}</td>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2DirAkt.sum)}</td>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2TahHlk.sum)}</td>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2TahPst.sum)}</td>
                    <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2TahAkt.sum)}</td>
                  </>
                )}
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2Hlk.sum)}</td>
                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.c2Pst.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.c2Akt.sum)}
                </td>

                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.khotbah.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.taklim.sum)}
                </td>

                <td className="py-2.5 px-2 text-right">{formatNumberId(totals.silatInt.sum)}</td>
                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.silatEks.sum)}
                </td>

                <td className="py-2.5 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {formatNumberId(totals.absenTrb.sum)}
                </td>
                <td className="py-2.5 px-2" />
              </tr>

              {/* Row 2: Rata-rata per Dai yang Melapor */}
              <tr
                className="border-t font-bold text-[10.5px]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-secondary)',
                }}
              >
                <td className="py-2 px-2 text-center">Ø</td>
                <td
                  className="py-2 px-3 md:sticky md:left-0 md:z-10 border-r"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                  }}
                >
                  RATA-RATA (DAI MELAPOR)
                </td>
                <td className="py-2 px-2 text-center">—</td>
                <td className="py-2 px-2 text-right font-extrabold" style={{ color: 'var(--accent-primary)' }}>
                  {totals.nilai.avg !== null ? formatScoreId(totals.nilai.avg) : '—'}
                </td>
                <td
                  className="py-2 px-2.5 text-right whitespace-nowrap border-r text-emerald-700 dark:text-emerald-400"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {formatRupiah(totals.avgKafalah)}
                </td>

                <td className="py-2 px-2 text-right">{totals.a1.avg !== null ? formatScoreId(totals.a1.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.a2.avg !== null ? formatScoreId(totals.a2.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.a3.avg !== null ? formatScoreId(totals.a3.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.a4.avg !== null ? formatScoreId(totals.a4.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.a5.avg !== null ? formatScoreId(totals.a5.avg) : '—'}</td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.totKud.avg !== null ? formatScoreId(totals.totKud.avg) : '—'}
                </td>

                <td className="py-2 px-2 text-right">
                  {totals.berkantor.avg !== null ? formatScoreId(totals.berkantor.avg) : '—'}
                </td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.sharing.avg !== null ? formatScoreId(totals.sharing.avg) : '—'}
                </td>

                <td className="py-2 px-2 text-right">{totals.c1Hlk.avg !== null ? formatScoreId(totals.c1Hlk.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.c1Pst.avg !== null ? formatScoreId(totals.c1Pst.avg) : '—'}</td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.c1Akt.avg !== null ? formatScoreId(totals.c1Akt.avg) : '—'}
                </td>

                {showDirosaTahsin && (
                  <>
                    <td className="py-2 px-2 text-right">{totals.c2DirHlk.avg !== null ? formatScoreId(totals.c2DirHlk.avg) : '—'}</td>
                    <td className="py-2 px-2 text-right">{totals.c2DirPst.avg !== null ? formatScoreId(totals.c2DirPst.avg) : '—'}</td>
                    <td className="py-2 px-2 text-right">{totals.c2DirAkt.avg !== null ? formatScoreId(totals.c2DirAkt.avg) : '—'}</td>
                    <td className="py-2 px-2 text-right">{totals.c2TahHlk.avg !== null ? formatScoreId(totals.c2TahHlk.avg) : '—'}</td>
                    <td className="py-2 px-2 text-right">{totals.c2TahPst.avg !== null ? formatScoreId(totals.c2TahPst.avg) : '—'}</td>
                    <td className="py-2 px-2 text-right">{totals.c2TahAkt.avg !== null ? formatScoreId(totals.c2TahAkt.avg) : '—'}</td>
                  </>
                )}
                <td className="py-2 px-2 text-right">{totals.c2Hlk.avg !== null ? formatScoreId(totals.c2Hlk.avg) : '—'}</td>
                <td className="py-2 px-2 text-right">{totals.c2Pst.avg !== null ? formatScoreId(totals.c2Pst.avg) : '—'}</td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.c2Akt.avg !== null ? formatScoreId(totals.c2Akt.avg) : '—'}
                </td>

                <td className="py-2 px-2 text-right">{totals.khotbah.avg !== null ? formatScoreId(totals.khotbah.avg) : '—'}</td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.taklim.avg !== null ? formatScoreId(totals.taklim.avg) : '—'}
                </td>

                <td className="py-2 px-2 text-right">{totals.silatInt.avg !== null ? formatScoreId(totals.silatInt.avg) : '—'}</td>
                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.silatEks.avg !== null ? formatScoreId(totals.silatEks.avg) : '—'}
                </td>

                <td className="py-2 px-2 text-right border-r" style={{ borderColor: 'var(--border-subtle)' }}>
                  {totals.absenTrb.avg !== null ? formatScoreId(totals.absenTrb.avg) : '—'}
                </td>
                <td className="py-2 px-2" />
              </tr>
            </tfoot>
          </table>
        </div>
      )}
    </div>
  );
};
