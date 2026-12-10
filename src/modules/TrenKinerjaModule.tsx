import React, { useMemo, useState } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  ArrowDownRight,
  ArrowUpRight,
  Award,
  BarChart3,
  Coins,
  Eye,
  Filter,
  Loader2,
  Minus,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Table2,
  TrendingUp,
  UserCheck,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import type {
  AuthRole,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  UserAccount,
} from '../types/sapadai';
import { formatRupiah as formatCurrencyId } from '../utils/formatters';
import {
  getCanonicalDaiName,
  isActiveDaiStatus,
  parseIndoTimestampMs,
  resolveDaiMonthVerificationStatus,
} from '../utils/kinerjaHelpers';
import {
  buildTrendMonthsFromOct2026,
  evaluateKinerjaReport,
  formatScoreId,
  getLevelColorClasses,
  parseBulanLaporan,
  resolveLevelForScore,
  toSafeNumber,
  type KinerjaEvaluationResult,
} from '../utils/kinerjaScoring';

interface TrenKinerjaModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  kinerjaInit: KinerjaInitData | null;
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
  onNavigateToBobot?: () => void;
}

type MetricOption = {
  id: string;
  label: string;
  group: 'overall' | 'indicator' | 'karya';
  satuan: string;
  target?: number;
  isCurrency?: boolean;
};

interface DaiMonthCell {
  monthLabel: string;
  shortLabel: string;
  report: KinerjaReportRecord | null;
  verifStatus: 'Belum Masuk' | 'Menunggu Verifikasi' | 'Diterima' | 'Ditolak';
  evalResult: KinerjaEvaluationResult | null;
  metricValue: number | null;
}

interface DaiTrendSummaryRow {
  user: UserAccount;
  daiId: string;
  nama: string;
  wilayah: string;
  cells: DaiMonthCell[];
  reportedMonths: number;
  avgScore: number | null;
  latestScore: number | null;
  latestMonthLabel: string;
  deltaScore: number | null;
  latestLevelId: string;
  latestLevelName: string;
  latestLevelColor: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';
  avgMetricValue: number | null;
  latestMetricValue: number | null;
  totalKaryaRp: number;
  totalKaryaItems: number;
}

export const TrenKinerjaModule: React.FC<TrenKinerjaModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  kinerjaInit,
  reports,
  verifikasiList,
  scoringConfig,
  isLoading = false,
  onRefresh,
  onNavigateToBobot,
}) => {
  const isPersonal = role === 'dai' || role === 'daiyah';
  const isSuperAdmin = role === 'super_admin';
  const isFemaleScope = role === 'admin_muslimah' || role === 'daiyah';

  // Susun daftar bulan kronologis MULAI OKTOBER 2026
  const allTrendMonths = useMemo(() => {
    const cfgMonths = (kinerjaInit?.allBulan || []).map((m) => m.nama_bulan);
    return buildTrendMonthsFromOct2026(cfgMonths, reports);
  }, [kinerjaInit?.allBulan, reports]);

  const [metricId, setMetricId] = useState<string>('overall_score');
  const [startMonthOrd, setStartMonthOrd] = useState<number>(() =>
    allTrendMonths[0]?.ordinal || 24321
  );
  const [endMonthOrd, setEndMonthOrd] = useState<number>(() =>
    allTrendMonths[allTrendMonths.length - 1]?.ordinal || 24321
  );
  const [verifFilter, setVerifFilter] = useState<'all_submitted' | 'approved_only'>('all_submitted');
  const [selectedProvinsi, setSelectedProvinsi] = useState<string>('ALL');
  const [selectedGender, setSelectedGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [selectedLevelId, setSelectedLevelId] = useState<string>('ALL');
  const [selectedDaiId, setSelectedDaiId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<'avg_desc' | 'avg_asc' | 'latest_desc' | 'nama_asc'>('avg_desc');
  const [tableTab, setTableTab] = useState<'lintas_bulan' | 'rincian_bulan'>('lintas_bulan');
  const [rincianMonthLabel, setRincianMonthLabel] = useState<string>('');
  const [detailDaiId, setDetailDaiId] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Pastikan rentang bulan valid saat data baru masuk
  const visibleMonths = useMemo(() => {
    if (allTrendMonths.length === 0) return [];
    const minOrd = allTrendMonths[0].ordinal;
    const maxOrd = allTrendMonths[allTrendMonths.length - 1].ordinal;
    const effStart = Math.max(minOrd, Math.min(startMonthOrd, maxOrd));
    const effEnd = Math.max(effStart, Math.min(endMonthOrd < minOrd ? maxOrd : endMonthOrd, maxOrd));
    return allTrendMonths.filter((m) => m.ordinal >= effStart && m.ordinal <= effEnd);
  }, [allTrendMonths, startMonthOrd, endMonthOrd]);

  const activeRincianMonth = useMemo(() => {
    if (rincianMonthLabel && visibleMonths.some((m) => m.label === rincianMonthLabel)) {
      return rincianMonthLabel;
    }
    return visibleMonths[visibleMonths.length - 1]?.label || allTrendMonths[0]?.label || 'Oktober 2026';
  }, [rincianMonthLabel, visibleMonths, allTrendMonths]);

  // Daftar opsi metrik / indikator yang bisa difilter
  const metricOptions: MetricOption[] = useMemo(() => {
    const opts: MetricOption[] = [
      {
        id: 'overall_score',
        label: 'Nilai Kinerja Keseluruhan (0–100)',
        group: 'overall',
        satuan: 'Poin',
        target: 100,
      },
    ];
    scoringConfig.indicators.forEach((ind) => {
      opts.push({
        id: `ind:${String(ind.key)}`,
        label: `${ind.label} (${ind.satuan})`,
        group: 'indicator',
        satuan: ind.satuan,
        target: ind.target,
      });
    });
    opts.push({
      id: 'karya:total_rp',
      label: 'Total Tunjangan Karya Unggulan (Rp · Terpisah)',
      group: 'karya',
      satuan: 'Rp',
      isCurrency: true,
    });
    opts.push({
      id: 'karya:total_item',
      label: 'Total Capaian Karya Unggulan (Item · Terpisah)',
      group: 'karya',
      satuan: 'Item',
    });
    scoringConfig.karyaUnggulan.forEach((ku) => {
      opts.push({
        id: `karya:${ku.key}`,
        label: `${ku.kode} · ${ku.label} (${ku.satuan})`,
        group: 'karya',
        satuan: ku.satuan,
      });
    });
    return opts;
  }, [scoringConfig]);

  const selectedMetric = useMemo(
    () => metricOptions.find((m) => m.id === metricId) || metricOptions[0],
    [metricOptions, metricId]
  );

  // Target pengguna sesuai role (Dai/Daiyah hanya lihat dirinya sendiri; Admin lihat semua Dai aktif; Admin Muslimah lihat semua Daiyah aktif; Super Admin lihat semua)
  const targetUsers = useMemo(() => {
    if (isPersonal) return [currentUser];
    return scopedUsers.filter((u) => {
      if (u.role === 'super_admin' || u.role === 'admin' || u.role === 'admin_muslimah') {
        // Hanya ikutkan jika juga memiliki data laporan / berperan dai
        const hasRep = reports.some(
          (r) => String(r.id_pengguna || '').trim().toUpperCase() === String(u.id || '').trim().toUpperCase()
        );
        if (!hasRep) return false;
      }
      if (!isActiveDaiStatus(u.statusKeaktifan)) {
        const hasRep = reports.some(
          (r) => String(r.id_pengguna || '').trim().toUpperCase() === String(u.id || '').trim().toUpperCase()
        );
        if (!hasRep) return false;
      }
      if (isSuperAdmin && selectedGender !== 'ALL' && u.gender !== selectedGender) return false;
      if (selectedProvinsi !== 'ALL' && (u.provinsiPenempatan || 'Belum Diatur') !== selectedProvinsi) {
        return false;
      }
      return true;
    });
  }, [isPersonal, currentUser, scopedUsers, reports, isSuperAdmin, selectedGender, selectedProvinsi]);

  const provinceOptions = useMemo(() => {
    const set = new Set<string>();
    scopedUsers.forEach((u) => {
      if (u.provinsiPenempatan) set.add(u.provinsiPenempatan);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [scopedUsers]);

  // Index laporan terbaru per (daiId + bulanOrdinal)
  const reportIndex = useMemo(() => {
    const map = new Map<string, KinerjaReportRecord>();
    reports.forEach((r) => {
      const parsed = parseBulanLaporan(r.bulan_laporan);
      if (!parsed) return;
      const key = `${String(r.id_pengguna || '').trim().toUpperCase()}__${parsed.ordinal}`;
      const existing = map.get(key);
      if (!existing || parseIndoTimestampMs(r.timestamp) >= parseIndoTimestampMs(existing.timestamp)) {
        map.set(key, r);
      }
    });
    return map;
  }, [reports]);

  // Helper ekstrak nilai metrik terpilih dari hasil evaluasi & laporan
  const extractMetricValue = (
    report: KinerjaReportRecord,
    evalResult: KinerjaEvaluationResult,
    mId: string
  ): number => {
    if (mId === 'overall_score') return evalResult.totalNilai;
    if (mId.startsWith('ind:')) {
      const k = mId.slice(4) as keyof KinerjaReportRecord;
      return Math.max(0, toSafeNumber(report[k]));
    }
    if (mId === 'karya:total_rp') return evalResult.totalKaryaUnggulanRp;
    if (mId === 'karya:total_item') return evalResult.totalKaryaUnggulanItem;
    if (mId.startsWith('karya:')) {
      const k = mId.slice(6) as keyof KinerjaReportRecord;
      return Math.max(0, toSafeNumber(report[k]));
    }
    return evalResult.totalNilai;
  };

  // Hitung baris tren lengkap per Dai
  const allDaiTrendRows: DaiTrendSummaryRow[] = useMemo(() => {
    return targetUsers.map((u) => {
      const uid = String(u.id || '').trim().toUpperCase();
      const nama = getCanonicalDaiName(u);
      const wilayah = [u.kabupatenPenempatan, u.provinsiPenempatan].filter(Boolean).join(', ') || '-';

      const cells: DaiMonthCell[] = visibleMonths.map((m) => {
        const rep = reportIndex.get(`${uid}__${m.ordinal}`) || null;
        const verif = resolveDaiMonthVerificationStatus(u.id, m.label, rep, verifikasiList);
        const passesVerif =
          rep !== null && (verifFilter === 'all_submitted' || verif.status === 'Diterima');
        const evalResult = passesVerif ? evaluateKinerjaReport(rep, scoringConfig, u.gender) : null;
        const metricValue =
          passesVerif && rep && evalResult ? extractMetricValue(rep, evalResult, metricId) : null;
        return {
          monthLabel: m.label,
          shortLabel: m.shortLabel,
          report: passesVerif ? rep : null,
          verifStatus: verif.status,
          evalResult,
          metricValue,
        };
      });

      const scoredCells = cells.filter((c) => c.evalResult !== null);
      const reportedMonths = scoredCells.length;
      const avgScore =
        reportedMonths > 0
          ? Math.round(
              (scoredCells.reduce((s, c) => s + (c.evalResult?.totalNilai || 0), 0) / reportedMonths) *
                100
            ) / 100
          : null;
      const latestCell = scoredCells[scoredCells.length - 1] || null;
      const prevCell = scoredCells.length >= 2 ? scoredCells[scoredCells.length - 2] : null;
      const latestScore = latestCell?.evalResult?.totalNilai ?? null;
      const deltaScore =
        latestCell?.evalResult && prevCell?.evalResult
          ? Math.round((latestCell.evalResult.totalNilai - prevCell.evalResult.totalNilai) * 100) / 100
          : null;

      const latestLevel =
        latestCell?.evalResult?.level ||
        resolveLevelForScore(avgScore ?? 0, scoringConfig.levels);

      const metricCells = cells.filter((c) => c.metricValue !== null);
      const avgMetricValue =
        metricCells.length > 0
          ? Math.round(
              (metricCells.reduce((s, c) => s + (c.metricValue || 0), 0) / metricCells.length) * 100
            ) / 100
          : null;
      const latestMetricValue = metricCells[metricCells.length - 1]?.metricValue ?? null;

      const totalKaryaRp = scoredCells.reduce(
        (s, c) => s + (c.evalResult?.totalKaryaUnggulanRp || 0),
        0
      );
      const totalKaryaItems = scoredCells.reduce(
        (s, c) => s + (c.evalResult?.totalKaryaUnggulanItem || 0),
        0
      );

      return {
        user: u,
        daiId: u.id,
        nama,
        wilayah,
        cells,
        reportedMonths,
        avgScore,
        latestScore,
        latestMonthLabel: latestCell?.shortLabel || '-',
        deltaScore,
        latestLevelId: reportedMonths > 0 ? latestLevel.id : 'none',
        latestLevelName: reportedMonths > 0 ? latestLevel.nama : 'Belum Ada Laporan',
        latestLevelColor: reportedMonths > 0 ? latestLevel.color : 'rose',
        avgMetricValue,
        latestMetricValue,
        totalKaryaRp,
        totalKaryaItems,
      };
    });
  }, [targetUsers, visibleMonths, reportIndex, verifikasiList, verifFilter, scoringConfig, metricId]);

  // Terapkan filter level, individu, pencarian, dan pengurutan
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = allDaiTrendRows.filter((row) => {
      if (selectedLevelId !== 'ALL' && row.latestLevelId !== selectedLevelId) return false;
      if (!isPersonal && selectedDaiId !== 'ALL' && row.daiId !== selectedDaiId) return false;
      if (q) {
        const hay = `${row.nama} ${row.daiId} ${row.wilayah} ${row.latestLevelName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    list = [...list].sort((a, b) => {
      if (sortBy === 'nama_asc') return a.nama.localeCompare(b.nama, 'id');
      if (sortBy === 'avg_asc') {
        const va = a.avgMetricValue ?? -1;
        const vb = b.avgMetricValue ?? -1;
        return va - vb;
      }
      if (sortBy === 'latest_desc') {
        const va = a.latestMetricValue ?? -1;
        const vb = b.latestMetricValue ?? -1;
        return vb - va;
      }
      const va = a.avgMetricValue ?? -1;
      const vb = b.avgMetricValue ?? -1;
      return vb - va;
    });
    return list;
  }, [allDaiTrendRows, selectedLevelId, isPersonal, selectedDaiId, searchQuery, sortBy]);

  // Data untuk Grafik Tren Bulan ke Bulan
  const monthlyChartData = useMemo(() => {
    const focusDai =
      !isPersonal && selectedDaiId !== 'ALL'
        ? allDaiTrendRows.find((r) => r.daiId === selectedDaiId) || null
        : isPersonal
          ? allDaiTrendRows[0] || null
          : null;

    return visibleMonths.map((m, idx) => {
      const vals = allDaiTrendRows
        .map((r) => r.cells[idx]?.metricValue)
        .filter((v): v is number => v !== null && v !== undefined);
      const avg =
        vals.length > 0
          ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) / 100
          : null;
      const total =
        vals.length > 0 ? Math.round(vals.reduce((s, v) => s + v, 0) * 100) / 100 : null;
      const daiVal = focusDai ? focusDai.cells[idx]?.metricValue ?? null : null;

      return {
        bulan: m.shortLabel,
        fullBulan: m.label,
        rataRata: avg,
        totalNilai: total,
        nilaiDai: daiVal,
        jumlahLaporan: vals.length,
        target: selectedMetric.target ?? null,
      };
    });
  }, [visibleMonths, allDaiTrendRows, isPersonal, selectedDaiId, selectedMetric.target]);

  // Data Grafik Kedua: Distribusi 4 Level (untuk Admin/Super Admin) ATAU Rincian Indikator (untuk Personal / 1 Dai)
  const focusSingleRow = useMemo(() => {
    if (isPersonal) return allDaiTrendRows[0] || null;
    if (selectedDaiId !== 'ALL') {
      return allDaiTrendRows.find((r) => r.daiId === selectedDaiId) || null;
    }
    return null;
  }, [isPersonal, selectedDaiId, allDaiTrendRows]);

  const levelDistributionData = useMemo(() => {
    return scoringConfig.levels.map((lvl) => {
      const count = filteredRows.filter((r) => r.latestLevelId === lvl.id).length;
      return {
        id: lvl.id,
        nama: lvl.nama.length > 22 ? `${lvl.nama.slice(0, 20)}…` : lvl.nama,
        fullNama: lvl.nama,
        jumlah: count,
        hex: getLevelColorClasses(lvl.color).hex,
      };
    });
  }, [scoringConfig.levels, filteredRows]);

  const singleDaiIndicatorChart = useMemo(() => {
    if (!focusSingleRow) return [];
    const latestScored = [...focusSingleRow.cells].reverse().find((c) => c.evalResult !== null);
    if (!latestScored?.evalResult) return [];
    return latestScored.evalResult.indicatorBreakdown
      .filter((b) => b.aktif)
      .map((b) => ({
        nama: b.label.length > 20 ? `${b.label.slice(0, 18)}…` : b.label,
        fullNama: b.label,
        capaianPct: Math.min(120, Math.round(b.capaianPct)),
        aktual: b.aktual,
        target: b.target,
        skor: b.skor,
        nilaiMaks: Math.round(b.nilaiMaks * 100) / 100,
      }));
  }, [focusSingleRow]);

  // KPI Ringkasan Utama
  const kpiSummary = useMemo(() => {
    const activeSet = focusSingleRow ? [focusSingleRow] : filteredRows;
    const withScore = activeSet.filter((r) => r.avgScore !== null);
    const avgOverall =
      withScore.length > 0
        ? Math.round(
            (withScore.reduce((s, r) => s + (r.avgScore || 0), 0) / withScore.length) * 100
          ) / 100
        : 0;
    const dominantLevel = resolveLevelForScore(avgOverall, scoringConfig.levels);

    // Delta bulan terakhir vs bulan sebelumnya dari monthlyChartData (khusus overall_score)
    const overallMonthly = visibleMonths.map((_, idx) => {
      const vals = activeSet
        .map((r) => r.cells[idx]?.evalResult?.totalNilai)
        .filter((v): v is number => v !== undefined);
      return vals.length > 0 ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
    });
    const validMonths = overallMonthly.filter((v): v is number => v !== null);
    const delta =
      validMonths.length >= 2
        ? Math.round((validMonths[validMonths.length - 1] - validMonths[validMonths.length - 2]) * 100) /
          100
        : null;

    const totalReportsCount = activeSet.reduce((s, r) => s + r.reportedMonths, 0);
    const totalKaryaRp = activeSet.reduce((s, r) => s + r.totalKaryaRp, 0);
    const totalKaryaItems = activeSet.reduce((s, r) => s + r.totalKaryaItems, 0);

    return {
      avgOverall,
      hasData: withScore.length > 0,
      dominantLevel,
      delta,
      totalDaiWithReport: withScore.length,
      totalDaiInScope: activeSet.length,
      totalReportsCount,
      totalKaryaRp,
      totalKaryaItems,
    };
  }, [focusSingleRow, filteredRows, scoringConfig.levels, visibleMonths]);

  // Data Modal Detail 1 Dai
  const detailRow = useMemo(() => {
    if (!detailDaiId) return null;
    return allDaiTrendRows.find((r) => r.daiId === detailDaiId) || null;
  }, [detailDaiId, allDaiTrendRows]);

  const [detailMonthIdx, setDetailMonthIdx] = useState<number>(-1);
  const effectiveDetailCell = useMemo(() => {
    if (!detailRow) return null;
    if (detailMonthIdx >= 0 && detailRow.cells[detailMonthIdx]?.evalResult) {
      return detailRow.cells[detailMonthIdx];
    }
    return [...detailRow.cells].reverse().find((c) => c.evalResult !== null) || detailRow.cells[0] || null;
  }, [detailRow, detailMonthIdx]);

  const handleRefresh = async () => {
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const formatMetricDisplay = (val: number | null) => {
    if (val === null || val === undefined) return '—';
    if (selectedMetric.isCurrency) return formatCurrencyId(val);
    if (selectedMetric.id === 'overall_score') return formatScoreId(val);
    return Number.isInteger(val) ? val.toLocaleString('id-ID') : formatScoreId(val);
  };

  const pageTitle = isPersonal
    ? 'Tren & Nilai Kinerja Saya'
    : isFemaleScope
      ? 'Tren & Nilai Kinerja Daiyah'
      : isSuperAdmin
        ? 'Tren & Nilai Kinerja Dai & Daiyah'
        : 'Tren & Nilai Kinerja Dai';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3">
          <span
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <TrendingUp className="h-5 w-5" />
          </span>
          <div>
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {pageTitle}
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Pantau perkembangan nilai kinerja (skala 0–100), level capaian, dan indikator bulanan mulai Oktober 2026.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && onNavigateToBobot && (
            <button
              type="button"
              onClick={onNavigateToBobot}
              className="btn-secondary text-xs"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Atur Bobot &amp; Level
            </button>
          )}
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing || isLoading}
            className="btn-primary text-xs"
          >
            {refreshing || isLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <RefreshCw className="h-3.5 w-3.5" />
            )}
            Segarkan
          </button>
        </div>
      </div>

      {/* Filter Panel */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
          <Filter className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          Filter Grafik &amp; Tabel Tren
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          {/* Indikator / Metrik */}
          <div className="sm:col-span-2 lg:col-span-2">
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Indikator / Metrik yang Ditampilkan
            </label>
            <select
              value={metricId}
              onChange={(e) => setMetricId(e.target.value)}
              className="input-field w-full py-2 px-3 text-xs font-semibold"
            >
              <optgroup label="Penilaian Utama">
                <option value="overall_score">Nilai Kinerja Keseluruhan (0–100)</option>
              </optgroup>
              <optgroup label="Indikator Laporan Kinerja">
                {metricOptions
                  .filter((o) => o.group === 'indicator')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Karya Unggulan (Terpisah — Kafalah)">
                {metricOptions
                  .filter((o) => o.group === 'karya')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {/* Rentang Bulan Mulai (Okt 2026+) */}
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Dari Bulan
            </label>
            <select
              value={visibleMonths[0]?.ordinal || startMonthOrd}
              onChange={(e) => {
                const v = Number(e.target.value);
                setStartMonthOrd(v);
                if (endMonthOrd < v) setEndMonthOrd(v);
              }}
              className="input-field w-full py-2 px-3 text-xs font-semibold"
            >
              {allTrendMonths.map((m) => (
                <option key={m.ordinal} value={m.ordinal}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>

          {/* Rentang Bulan Akhir */}
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Sampai Bulan
            </label>
            <select
              value={visibleMonths[visibleMonths.length - 1]?.ordinal || endMonthOrd}
              onChange={(e) => setEndMonthOrd(Number(e.target.value))}
              className="input-field w-full py-2 px-3 text-xs font-semibold"
            >
              {allTrendMonths
                .filter((m) => m.ordinal >= (visibleMonths[0]?.ordinal || 0))
                .map((m) => (
                  <option key={m.ordinal} value={m.ordinal}>
                    {m.label}
                  </option>
                ))}
            </select>
          </div>
        </div>

        {/* Baris Filter Tambahan (Status Verifikasi + Khusus Admin/Super Admin) */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
          <div>
            <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Cakupan Laporan
            </label>
            <select
              value={verifFilter}
              onChange={(e) => setVerifFilter(e.target.value as 'all_submitted' | 'approved_only')}
              className="input-field w-full py-2 px-3 text-xs font-semibold"
            >
              <option value="all_submitted">Semua Laporan Masuk</option>
              <option value="approved_only">Hanya Terverifikasi (Diterima)</option>
            </select>
          </div>

          {!isPersonal && (
            <>
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Fokus {isFemaleScope ? 'Daiyah' : 'Dai'} Tertentu
                </label>
                <select
                  value={selectedDaiId}
                  onChange={(e) => setSelectedDaiId(e.target.value)}
                  className="input-field w-full py-2 px-3 text-xs font-semibold"
                >
                  <option value="ALL">Semua {isFemaleScope ? 'Daiyah' : 'Dai'} ({targetUsers.length})</option>
                  {allDaiTrendRows
                    .slice()
                    .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
                    .map((r) => (
                      <option key={r.daiId} value={r.daiId}>
                        {r.nama} ({r.daiId})
                      </option>
                    ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Wilayah / Provinsi
                </label>
                <select
                  value={selectedProvinsi}
                  onChange={(e) => setSelectedProvinsi(e.target.value)}
                  className="input-field w-full py-2 px-3 text-xs font-semibold"
                >
                  <option value="ALL">Semua Wilayah</option>
                  {provinceOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Filter Level Kinerja
                </label>
                <select
                  value={selectedLevelId}
                  onChange={(e) => setSelectedLevelId(e.target.value)}
                  className="input-field w-full py-2 px-3 text-xs font-semibold"
                >
                  <option value="ALL">Semua Level</option>
                  {scoringConfig.levels.map((lvl) => (
                    <option key={lvl.id} value={lvl.id}>
                      {lvl.nama}
                    </option>
                  ))}
                  <option value="none">Belum Ada Laporan</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  {isSuperAdmin ? 'Gender' : 'Cari Nama / ID'}
                </label>
                {isSuperAdmin ? (
                  <select
                    value={selectedGender}
                    onChange={(e) => setSelectedGender(e.target.value as 'ALL' | 'L' | 'P')}
                    className="input-field w-full py-2 px-3 text-xs font-semibold"
                  >
                    <option value="ALL">Dai &amp; Daiyah</option>
                    <option value="L">Dai (Laki-laki)</option>
                    <option value="P">Daiyah (Perempuan)</option>
                  </select>
                ) : (
                  <div className="relative">
                    <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Cari nama atau ID..."
                      className="input-field w-full py-2 pl-8 pr-2.5 text-xs"
                    />
                  </div>
                )}
              </div>
            </>
          )}
        </div>
      </div>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {/* KPI 1: Nilai Kinerja */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span>{focusSingleRow ? 'Rata-rata Nilai Kinerja' : 'Rata-rata Nilai Keseluruhan'}</span>
            <Award className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {kpiSummary.hasData ? formatScoreId(kpiSummary.avgOverall) : '—'}
            </span>
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              / 100
            </span>
          </div>
          <div className="flex items-center gap-1.5 text-[11px] font-semibold">
            {kpiSummary.delta !== null ? (
              kpiSummary.delta > 0 ? (
                <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
                  <ArrowUpRight className="h-3.5 w-3.5" />+{formatScoreId(kpiSummary.delta)} poin dr bulan lalu
                </span>
              ) : kpiSummary.delta < 0 ? (
                <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 tabular-nums">
                  <ArrowDownRight className="h-3.5 w-3.5" />
                  {formatScoreId(kpiSummary.delta)} poin dr bulan lalu
                </span>
              ) : (
                <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
                  <Minus className="h-3.5 w-3.5" />
                  Stabil dibanding bulan lalu
                </span>
              )
            ) : (
              <span style={{ color: 'var(--text-muted)' }}>Periode mulai Oktober 2026</span>
            )}
          </div>
        </div>

        {/* KPI 2: Level Kinerja */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span>{focusSingleRow ? 'Level Kinerja Saat Ini' : 'Level Rata-rata'}</span>
            <BarChart3 className="h-4 w-4" style={{ color: getLevelColorClasses(kpiSummary.dominantLevel.color).hex }} />
          </div>
          {kpiSummary.hasData ? (
            <>
              <div className="pt-0.5">
                <span
                  className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold border"
                  style={{
                    backgroundColor: getLevelColorClasses(kpiSummary.dominantLevel.color).bg,
                    color: getLevelColorClasses(kpiSummary.dominantLevel.color).text,
                    borderColor: getLevelColorClasses(kpiSummary.dominantLevel.color).border,
                  }}
                >
                  {kpiSummary.dominantLevel.nama}
                </span>
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                Rentang: {formatScoreId(kpiSummary.dominantLevel.minScore)} – {formatScoreId(kpiSummary.dominantLevel.maxScore)}
              </p>
            </>
          ) : (
            <div className="text-sm font-bold pt-1" style={{ color: 'var(--text-muted)' }}>
              Belum ada laporan dinilai
            </div>
          )}
        </div>

        {/* KPI 3: Laporan Dinilai */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            <span>{isPersonal ? 'Bulan Dilaporkan' : 'Cakupan Laporan Dinilai'}</span>
            <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {kpiSummary.totalReportsCount}{' '}
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              laporan
            </span>
          </div>
          <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {isPersonal
              ? `Dari ${visibleMonths.length} bulan pada rentang terpilih`
              : `${kpiSummary.totalDaiWithReport} dari ${kpiSummary.totalDaiInScope} ${isFemaleScope ? 'daiyah' : 'dai'} memiliki laporan`}
          </p>
        </div>

        {/* KPI 4: Karya Unggulan (Terpisah) */}
        <div className="surface-card p-4 space-y-1.5 border-l-4" style={{ borderLeftColor: '#d97706' }}>
          <div className="flex items-center justify-between text-xs font-semibold text-amber-700 dark:text-amber-400">
            <span>Karya Unggulan (Terpisah)</span>
            <Coins className="h-4 w-4" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums text-amber-700 dark:text-amber-300">
            {formatCurrencyId(kpiSummary.totalKaryaRp)}
          </div>
          <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpiSummary.totalKaryaItems} capaian · Dihitung terpisah untuk Kafalah
          </p>
        </div>
      </div>

      {/* GRAFIK UTAMA & GRAFIK PENDAMPING */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Grafik 1: Tren Bulan ke Bulan (2 kolom di layar lebar) */}
        <div className="surface-card p-4 sm:p-5 xl:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Grafik Tren Bulanan — {selectedMetric.label}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {focusSingleRow
                  ? `Menampilkan tren ${focusSingleRow.nama}${!isPersonal ? ' dibanding rata-rata keseluruhan' : ''}.`
                  : `Menampilkan rata-rata capaian bulan ke bulan (${visibleMonths[0]?.shortLabel || 'Okt 2026'} s.d. ${visibleMonths[visibleMonths.length - 1]?.shortLabel || 'Okt 2026'}).`}
              </p>
            </div>
            {selectedMetric.target !== undefined && selectedMetric.group === 'indicator' && (
              <span
                className="rounded-full px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                Target: {selectedMetric.target} {selectedMetric.satuan}
              </span>
            )}
          </div>

          <div className="h-[290px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {focusSingleRow && !isPersonal ? (
                <LineChart data={monthlyChartData} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis
                    domain={selectedMetric.id === 'overall_score' ? [0, 100] : ['auto', 'auto']}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    width={selectedMetric.isCurrency ? 76 : 44}
                    tickFormatter={(v) =>
                      selectedMetric.isCurrency ? `${Math.round(Number(v) / 1000)}rb` : String(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown, name: unknown) => [
                      formatMetricDisplay(typeof val === 'number' ? val : null),
                      String(name),
                    ]}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  {selectedMetric.group === 'indicator' && selectedMetric.target ? (
                    <ReferenceLine
                      y={selectedMetric.target}
                      stroke="#d97706"
                      strokeDasharray="5 4"
                      label={{ value: `Target (${selectedMetric.target})`, position: 'insideTopRight', fontSize: 10, fill: '#d97706' }}
                    />
                  ) : null}
                  <Line
                    type="monotone"
                    dataKey="nilaiDai"
                    name={focusSingleRow.nama}
                    stroke="#0d9488"
                    strokeWidth={3}
                    dot={{ r: 5 }}
                    connectNulls
                  />
                  <Line
                    type="monotone"
                    dataKey="rataRata"
                    name="Rata-rata Keseluruhan"
                    stroke="#94a3b8"
                    strokeWidth={2}
                    strokeDasharray="5 4"
                    dot={{ r: 3 }}
                    connectNulls
                  />
                </LineChart>
              ) : (
                <AreaChart data={monthlyChartData} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                  <defs>
                    <linearGradient id="trenGradPrimary" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#0d9488" stopOpacity={0.32} />
                      <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis
                    domain={selectedMetric.id === 'overall_score' ? [0, 100] : ['auto', 'auto']}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    width={selectedMetric.isCurrency ? 76 : 44}
                    tickFormatter={(v) =>
                      selectedMetric.isCurrency ? `${Math.round(Number(v) / 1000)}rb` : String(v)
                    }
                  />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [
                      formatMetricDisplay(typeof val === 'number' ? val : null),
                      isPersonal ? 'Capaian Saya' : 'Rata-rata',
                    ]}
                  />
                  {selectedMetric.id === 'overall_score' &&
                    scoringConfig.levels.slice(0, 3).map((lvl) => (
                      <ReferenceLine
                        key={lvl.id}
                        y={lvl.minScore}
                        stroke={getLevelColorClasses(lvl.color).hex}
                        strokeDasharray="4 4"
                        strokeOpacity={0.55}
                      />
                    ))}
                  {selectedMetric.group === 'indicator' && selectedMetric.target ? (
                    <ReferenceLine
                      y={selectedMetric.target}
                      stroke="#d97706"
                      strokeDasharray="5 4"
                      label={{ value: `Target (${selectedMetric.target})`, position: 'insideTopRight', fontSize: 10, fill: '#d97706' }}
                    />
                  ) : null}
                  <Area
                    type="monotone"
                    dataKey={isPersonal ? 'nilaiDai' : 'rataRata'}
                    name={isPersonal ? 'Capaian Saya' : 'Rata-rata'}
                    stroke="#0d9488"
                    strokeWidth={3}
                    fill="url(#trenGradPrimary)"
                    dot={{ r: 5, fill: '#0d9488' }}
                    connectNulls
                  />
                </AreaChart>
              )}
            </ResponsiveContainer>
          </div>
        </div>

        {/* Grafik 2: Distribusi 4 Level (Admin) ATAU Rincian Capaian Indikator (Personal / 1 Dai) */}
        <div className="surface-card p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {focusSingleRow ? 'Capaian Indikator vs Target (%)' : 'Sebaran 4 Level Kinerja'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {focusSingleRow
                ? `Rincian persentase capaian ${focusSingleRow.nama} pada laporan terakhir (${focusSingleRow.latestMonthLabel}).`
                : 'Jumlah dai/daiyah berdasarkan level kinerja bulan laporan terakhir.'}
            </p>
          </div>

          <div className="h-[290px] w-full">
            {focusSingleRow ? (
              singleDaiIndicatorChart.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={singleDaiIndicatorChart}
                    layout="vertical"
                    margin={{ top: 4, right: 16, left: 4, bottom: 4 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis type="number" domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} unit="%" />
                    <YAxis dataKey="nama" type="category" width={112} tick={{ fontSize: 10, fill: 'var(--text-secondary)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '12px',
                        fontSize: '12px',
                      }}
                      formatter={(val: unknown) => [`${val}%`, 'Capaian']}
                    />
                    <Bar dataKey="capaianPct" radius={[0, 6, 6, 0]} fill="#0d9488" />
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-xs text-center px-4" style={{ color: 'var(--text-muted)' }}>
                  Belum ada laporan masuk mulai Oktober 2026 untuk menampilkan grafik indikator.
                </div>
              )
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={levelDistributionData} margin={{ top: 10, right: 12, left: -12, bottom: 24 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="nama"
                    tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                    interval={0}
                    angle={-12}
                    textAnchor="end"
                    height={52}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown) => [`${val} orang`, 'Jumlah']}
                  />
                  <Bar dataKey="jumlah" radius={[8, 8, 0, 0]}>
                    {levelDistributionData.map((entry) => (
                      <Cell key={entry.id} fill={entry.hex} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>
      </div>

      {/* TABEL TREN & RINCIAN */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center md:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Table2 className="h-4.5 w-4.5" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {isPersonal ? 'Tabel Riwayat Nilai & Capaian Bulanan Saya' : 'Tabel Rekap Tren & Nilai Kinerja'}
            </h2>
            {!isPersonal && (
              <div
                className="inline-flex rounded-xl p-1 border ml-1"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <button
                  type="button"
                  onClick={() => setTableTab('lintas_bulan')}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: tableTab === 'lintas_bulan' ? 'var(--bg-surface)' : 'transparent',
                    color: tableTab === 'lintas_bulan' ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  Tren Lintas Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('rincian_bulan')}
                  className="rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: tableTab === 'rincian_bulan' ? 'var(--bg-surface)' : 'transparent',
                    color: tableTab === 'rincian_bulan' ? 'var(--accent-primary)' : 'var(--text-muted)',
                  }}
                >
                  Rincian Indikator Per Bulan
                </button>
              </div>
            )}
          </div>

          {!isPersonal && (
            <div className="flex flex-wrap items-center gap-2">
              {isSuperAdmin && (
                <div className="relative">
                  <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50" />
                  <input
                    type="text"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama / ID / wilayah..."
                    className="input-field py-1.5 pl-8 pr-2.5 text-xs w-48"
                  />
                </div>
              )}

              {tableTab === 'rincian_bulan' ? (
                <select
                  value={activeRincianMonth}
                  onChange={(e) => setRincianMonthLabel(e.target.value)}
                  className="input-field py-1.5 px-2.5 text-xs font-semibold"
                >
                  {visibleMonths.map((m) => (
                    <option key={m.label} value={m.label}>
                      Bulan: {m.label}
                    </option>
                  ))}
                </select>
              ) : (
                <select
                  value={sortBy}
                  onChange={(e) =>
                    setSortBy(e.target.value as 'avg_desc' | 'avg_asc' | 'latest_desc' | 'nama_asc')
                  }
                  className="input-field py-1.5 px-2.5 text-xs font-semibold"
                >
                  <option value="avg_desc">Urut: Rata-rata Tertinggi</option>
                  <option value="avg_asc">Urut: Rata-rata Terendah</option>
                  <option value="latest_desc">Urut: Bulan Terakhir Tertinggi</option>
                  <option value="nama_asc">Urut: Nama A–Z</option>
                </select>
              )}
            </div>
          )}
        </div>

        {/* TAMPILAN TABEL KHUSUS DAI / DAIYAH (PERSONAL) */}
        {isPersonal && allDaiTrendRows[0] && (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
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
                  <th className="py-2.5 px-3 text-left sticky left-0 z-10" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                    Bulan
                  </th>
                  <th className="py-2.5 px-3 text-center">Status</th>
                  <th className="py-2.5 px-3 text-right">Nilai Kinerja</th>
                  <th className="py-2.5 px-3 text-left">Level</th>
                  {scoringConfig.indicators
                    .filter((i) => i.aktif && i.prioritas > 0)
                    .map((ind) => (
                      <th key={String(ind.key)} className="py-2.5 px-3 text-right whitespace-nowrap">
                        {ind.label}
                      </th>
                    ))}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700 dark:text-amber-400">
                    Karya Unggulan (Rp)
                  </th>
                  <th className="py-2.5 px-3 text-center">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {allDaiTrendRows[0].cells.map((cell, idx) => {
                  const ev = cell.evalResult;
                  const pal = ev ? getLevelColorClasses(ev.level.color) : null;
                  return (
                    <tr key={cell.monthLabel} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td
                        className="py-2.5 px-3 font-bold whitespace-nowrap sticky left-0 z-10"
                        style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }}
                      >
                        {cell.monthLabel}
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <span
                          className="rounded-full px-2 py-0.5 text-[10px] font-bold"
                          style={{
                            backgroundColor:
                              cell.verifStatus === 'Diterima'
                                ? 'rgba(16,185,129,0.14)'
                                : cell.verifStatus === 'Ditolak'
                                  ? 'rgba(244,63,94,0.14)'
                                  : cell.verifStatus === 'Menunggu Verifikasi'
                                    ? 'rgba(245,158,11,0.16)'
                                    : 'var(--bg-surface-muted)',
                            color:
                              cell.verifStatus === 'Diterima'
                                ? '#047857'
                                : cell.verifStatus === 'Ditolak'
                                  ? '#be123c'
                                  : cell.verifStatus === 'Menunggu Verifikasi'
                                    ? '#b45309'
                                    : 'var(--text-muted)',
                          }}
                        >
                          {cell.verifStatus}
                        </span>
                      </td>
                      <td className="py-2.5 px-3 text-right font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {ev ? formatScoreId(ev.totalNilai) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {ev && pal ? (
                          <span
                            className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-extrabold border"
                            style={{ backgroundColor: pal.bg, color: pal.text, borderColor: pal.border }}
                          >
                            {ev.level.nama}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      {scoringConfig.indicators
                        .filter((i) => i.aktif && i.prioritas > 0)
                        .map((ind) => {
                          const found = ev?.indicatorBreakdown.find((b) => b.key === ind.key);
                          return (
                            <td key={String(ind.key)} className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                              {found ? (
                                <span>
                                  <strong>{found.aktual}</strong>
                                  <span className="text-[10px] opacity-60"> / {found.target}</span>
                                </span>
                              ) : (
                                '—'
                              )}
                            </td>
                          );
                        })}
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                        {ev ? formatCurrencyId(ev.totalKaryaUnggulanRp) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          disabled={!ev}
                          onClick={() => {
                            setDetailDaiId(allDaiTrendRows[0].daiId);
                            setDetailMonthIdx(idx);
                          }}
                          className="btn-secondary text-[11px] py-1 px-2.5 disabled:opacity-40"
                        >
                          <Eye className="h-3 w-3" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}

        {/* TAMPILAN TABEL ADMIN / ADMIN MUSLIMAH / SUPER ADMIN */}
        {!isPersonal && tableTab === 'lintas_bulan' && (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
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
                    className="py-2.5 px-3 text-left sticky left-0 z-20 min-w-[200px] border-r"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    Nama {isFemaleScope ? 'Daiyah' : 'Dai'}
                  </th>
                  <th className="py-2.5 px-3 text-left min-w-[140px]">Wilayah</th>
                  {visibleMonths.map((m) => (
                    <th key={m.ordinal} className="py-2.5 px-3 text-right whitespace-nowrap">
                      {m.shortLabel}
                    </th>
                  ))}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Rata-rata</th>
                  <th className="py-2.5 px-3 text-center whitespace-nowrap">Tren</th>
                  <th className="py-2.5 px-3 text-left whitespace-nowrap">Level Terakhir</th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700 dark:text-amber-400">
                    Karya Unggulan (Rp)
                  </th>
                  <th className="py-2.5 px-3 text-center">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={visibleMonths.length + 7} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada data yang cocok dengan filter terpilih.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row) => {
                    const pal = getLevelColorClasses(row.latestLevelColor);
                    return (
                      <tr key={row.daiId} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                        <td
                          className="py-2.5 px-3 sticky left-0 z-10 border-r"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="font-bold truncate max-w-[210px]" style={{ color: 'var(--text-primary)' }}>
                            {row.nama}
                          </div>
                          <div className="text-[10px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                            {row.daiId}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 text-[11px] truncate max-w-[160px]" style={{ color: 'var(--text-secondary)' }}>
                          {row.wilayah}
                        </td>
                        {row.cells.map((c) => (
                          <td key={c.monthLabel} className="py-2.5 px-3 text-right font-semibold tabular-nums whitespace-nowrap">
                            {c.metricValue !== null ? (
                              <span style={{ color: 'var(--text-primary)' }}>
                                {formatMetricDisplay(c.metricValue)}
                              </span>
                            ) : (
                              <span className="opacity-35">—</span>
                            )}
                          </td>
                        ))}
                        <td className="py-2.5 px-3 text-right font-black tabular-nums whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                          {formatMetricDisplay(row.avgMetricValue)}
                        </td>
                        <td className="py-2.5 px-3 text-center tabular-nums whitespace-nowrap">
                          {row.deltaScore !== null ? (
                            row.deltaScore > 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-emerald-600 dark:text-emerald-400">
                                <ArrowUpRight className="h-3.5 w-3.5" />+{formatScoreId(row.deltaScore)}
                              </span>
                            ) : row.deltaScore < 0 ? (
                              <span className="inline-flex items-center gap-0.5 text-[11px] font-bold text-rose-600 dark:text-rose-400">
                                <ArrowDownRight className="h-3.5 w-3.5" />
                                {formatScoreId(row.deltaScore)}
                              </span>
                            ) : (
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                0,00
                              </span>
                            )
                          ) : (
                            <span className="opacity-40">—</span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 whitespace-nowrap">
                          {row.reportedMonths > 0 ? (
                            <span
                              className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-extrabold border"
                              style={{ backgroundColor: pal.bg, color: pal.text, borderColor: pal.border }}
                            >
                              {row.latestLevelName}
                            </span>
                          ) : (
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Belum Ada
                            </span>
                          )}
                        </td>
                        <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                          {row.totalKaryaRp > 0 ? formatCurrencyId(row.totalKaryaRp) : '—'}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          <button
                            type="button"
                            onClick={() => {
                              setDetailDaiId(row.daiId);
                              setDetailMonthIdx(-1);
                            }}
                            className="btn-secondary text-[11px] py-1 px-2.5"
                          >
                            <Eye className="h-3 w-3" />
                            Detail
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}

        {/* TAB 2 ADMIN: RINCIAN INDIKATOR BULAN TERPILIH */}
        {!isPersonal && tableTab === 'rincian_bulan' && (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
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
                    className="py-2.5 px-3 text-left sticky left-0 z-20 min-w-[200px] border-r"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    Nama {isFemaleScope ? 'Daiyah' : 'Dai'}
                  </th>
                  <th className="py-2.5 px-3 text-right whitespace-nowrap">Nilai ({activeRincianMonth})</th>
                  <th className="py-2.5 px-3 text-left whitespace-nowrap">Level</th>
                  {scoringConfig.indicators
                    .filter((i) => i.aktif && i.prioritas > 0)
                    .map((ind) => (
                      <th key={String(ind.key)} className="py-2.5 px-3 text-right whitespace-nowrap">
                        {ind.label}
                        <div className="text-[9px] font-semibold opacity-70 normal-case">
                          Target {ind.target} {ind.satuan}
                        </div>
                      </th>
                    ))}
                  <th className="py-2.5 px-3 text-right whitespace-nowrap text-amber-700 dark:text-amber-400">
                    Karya Unggulan (Rp)
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredRows.map((row) => {
                  const cell = row.cells.find((c) => c.monthLabel === activeRincianMonth);
                  const ev = cell?.evalResult || null;
                  const pal = ev ? getLevelColorClasses(ev.level.color) : null;
                  return (
                    <tr key={row.daiId} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                      <td
                        className="py-2.5 px-3 sticky left-0 z-10 border-r"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="font-bold truncate max-w-[210px]" style={{ color: 'var(--text-primary)' }}>
                          {row.nama}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {row.wilayah}
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-right font-black tabular-nums whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                        {ev ? formatScoreId(ev.totalNilai) : '—'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        {ev && pal ? (
                          <span
                            className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-extrabold border"
                            style={{ backgroundColor: pal.bg, color: pal.text, borderColor: pal.border }}
                          >
                            {ev.level.nama}
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      {scoringConfig.indicators
                        .filter((i) => i.aktif && i.prioritas > 0)
                        .map((ind) => {
                          const found = ev?.indicatorBreakdown.find((b) => b.key === ind.key);
                          return (
                            <td key={String(ind.key)} className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                              {found ? (
                                <div>
                                  <span className="font-bold">{found.aktual}</span>
                                  <span className="text-[10px] ml-1 text-emerald-700 dark:text-emerald-400">
                                    ({formatScoreId(found.skor)})
                                  </span>
                                </div>
                              ) : (
                                <span className="opacity-35">—</span>
                              )}
                            </td>
                          );
                        })}
                      <td className="py-2.5 px-3 text-right font-bold tabular-nums whitespace-nowrap text-amber-700 dark:text-amber-300">
                        {ev && ev.totalKaryaUnggulanRp > 0 ? formatCurrencyId(ev.totalKaryaUnggulanRp) : '—'}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* MODAL DETAIL PER DAI */}
      <AppModal
        open={Boolean(detailRow)}
        onClose={() => setDetailDaiId(null)}
        title={detailRow ? `Rincian Nilai Kinerja — ${detailRow.nama}` : 'Rincian Nilai Kinerja'}
        subtitle={detailRow ? `${detailRow.daiId} · ${detailRow.wilayah}` : ''}
        maxWidthClass="max-w-4xl"
      >
        {detailRow && (
          <div className="space-y-4">
            {/* Selector Bulan di dalam Modal */}
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap gap-1.5">
                {detailRow.cells.map((c, idx) => {
                  const isSel = effectiveDetailCell?.monthLabel === c.monthLabel;
                  return (
                    <button
                      key={c.monthLabel}
                      type="button"
                      onClick={() => setDetailMonthIdx(idx)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-bold border cursor-pointer transition-colors tabular-nums"
                      style={{
                        borderColor: isSel ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: isSel ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                        color: isSel ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {c.shortLabel} {c.evalResult ? `· ${formatScoreId(c.evalResult.totalNilai)}` : '· —'}
                    </button>
                  );
                })}
              </div>
            </div>

            {effectiveDetailCell?.evalResult ? (
              <div className="space-y-4">
                {/* Ringkasan Nilai & Level Bulan Terpilih */}
                <div
                  className="rounded-xl border p-4 flex flex-wrap items-center justify-between gap-3"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div>
                    <div className="text-[11px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Nilai Kinerja · {effectiveDetailCell.monthLabel}
                    </div>
                    <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                      {formatScoreId(effectiveDetailCell.evalResult.totalNilai)}{' '}
                      <span className="text-xs font-semibold opacity-60">/ 100</span>
                    </div>
                  </div>
                  <span
                    className="rounded-xl px-3.5 py-1.5 text-xs font-extrabold border"
                    style={{
                      backgroundColor: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).bg,
                      color: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).text,
                      borderColor: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).border,
                    }}
                  >
                    {effectiveDetailCell.evalResult.level.nama}
                  </span>
                </div>

                {/* Tabel Rincian Indikator (0-100) */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider mb-2" style={{ color: 'var(--text-secondary)' }}>
                    1. Rincian Penilaian Indikator Kinerja (Skala 0–100)
                  </h3>
                  <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr
                          className="border-b text-[11px] font-bold"
                          style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                        >
                          <th className="py-2 px-3 text-left">Indikator</th>
                          <th className="py-2 px-3 text-right">Capaian</th>
                          <th className="py-2 px-3 text-right">Target</th>
                          <th className="py-2 px-3 text-right">Nilai Maks</th>
                          <th className="py-2 px-3 text-right">Skor Diperoleh</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {effectiveDetailCell.evalResult.indicatorBreakdown
                          .filter((b) => b.aktif)
                          .map((b) => (
                            <tr key={String(b.key)}>
                              <td className="py-2 px-3 font-semibold">{b.label}</td>
                              <td className="py-2 px-3 text-right font-bold tabular-nums">
                                {b.aktual} {b.satuan}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {b.target} {b.satuan}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {formatScoreId(b.nilaiMaks)}
                              </td>
                              <td className="py-2 px-3 text-right font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                                {formatScoreId(b.skor)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {/* Tabel Terpisah: Karya Unggulan (Kafalah) */}
                <div>
                  <h3 className="text-xs font-extrabold uppercase tracking-wider mb-2 text-amber-700 dark:text-amber-400">
                    2. Karya Unggulan (Terpisah — Perhitungan Kafalah)
                  </h3>
                  <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'rgba(245,158,11,0.35)' }}>
                    <table className="w-full text-xs border-collapse">
                      <thead>
                        <tr
                          className="border-b text-[11px] font-bold"
                          style={{ backgroundColor: 'rgba(245,158,11,0.08)', borderColor: 'rgba(245,158,11,0.3)' }}
                        >
                          <th className="py-2 px-3 text-left">Karya Unggulan</th>
                          <th className="py-2 px-3 text-right">Jumlah</th>
                          <th className="py-2 px-3 text-right">Nominal / Satuan</th>
                          <th className="py-2 px-3 text-right">Subtotal Kafalah</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {effectiveDetailCell.evalResult.karyaUnggulanBreakdown.map((k) => (
                          <tr key={k.key}>
                            <td className="py-2 px-3 font-semibold">
                              <span className="font-extrabold text-amber-700 dark:text-amber-400 mr-1.5">{k.kode}</span>
                              {k.label}
                            </td>
                            <td className="py-2 px-3 text-right font-bold tabular-nums">
                              {k.jumlah} {k.satuan}
                            </td>
                            <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {formatCurrencyId(k.nominalRp)}
                            </td>
                            <td className="py-2 px-3 text-right font-extrabold tabular-nums text-amber-700 dark:text-amber-300">
                              {formatCurrencyId(k.subtotalRp)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                      <tfoot>
                        <tr style={{ backgroundColor: 'rgba(245,158,11,0.10)' }} className="font-extrabold">
                          <td className="py-2.5 px-3" colSpan={3}>
                            TOTAL TUNJANGAN KARYA UNGGULAN
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums text-amber-700 dark:text-amber-300">
                            {formatCurrencyId(effectiveDetailCell.evalResult.totalKaryaUnggulanRp)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                </div>
              </div>
            ) : (
              <div className="rounded-xl border border-dashed p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada laporan kinerja pada bulan {effectiveDetailCell?.monthLabel || 'terpilih'}.
              </div>
            )}
          </div>
        )}
      </AppModal>
    </div>
  );
};
