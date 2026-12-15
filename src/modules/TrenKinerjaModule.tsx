import React, { useEffect, useMemo, useRef, useState } from 'react';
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
  Calendar,
  CalendarOff,
  CheckCircle2,
  Eye,
  Filter,
  Loader2,
  Minus,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Table2,
  Target,
  TrendingUp,
  User,
  UserCheck,
  Users,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortIndicatorIcon,
  TablePagination,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import type {
  AuthRole,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  UserAccount,
} from '../types/sapadai';
import { formatDateId } from '../utils/formatters';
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
  TREND_START_ORDINAL,
  type KinerjaEvaluationResult,
} from '../utils/kinerjaScoring';
import {
  DEFAULT_SEMESTER_CUTI_QUOTA,
  getDaiMonthLeaveSummary,
  type DaiMonthLeaveSummary,
} from '../utils/leaveHelpers';

interface TrenKinerjaModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  kinerjaInit: KinerjaInitData | null;
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  leaves?: LeaveRequest[];
  quotaCutiSemester?: number;
  isLoading?: boolean;
  onRefresh: () => Promise<void>;
  onNavigateToBobot?: () => void;
}

type MetricGroup = 'overall' | 'karya' | 'indicator' | 'leave';

type MetricOption = {
  id: string;
  label: string;
  shortLabel: string;
  group: MetricGroup;
  satuan: string;
  target?: number;
};

interface DaiMonthCell {
  monthLabel: string;
  shortLabel: string;
  year: number;
  monthIndex: number;
  ordinal: number;
  report: KinerjaReportRecord | null;
  verifStatus: 'Belum Masuk' | 'Menunggu Verifikasi' | 'Diterima' | 'Ditolak';
  evalResult: KinerjaEvaluationResult | null;
  metricValue: number | null;
  leaveSummary: DaiMonthLeaveSummary;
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
  latestLevelShort: string;
  latestLevelColor: 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';
  avgMetricValue: number | null;
  lastActiveColumnValue: number | null;
  totalKaryaItems: number;
  totalLeaveDaysApproved: number;
  totalLeaveDaysPending: number;
  hasAnyLeaveInRange: boolean;
}

type SortKey = 'avg_desc' | 'avg_asc' | 'latest_desc' | 'latest_asc' | 'nama_asc';

/** Urutan indikator angka persis mengikuti urutan Formulir Laporan Kinerja */
const FORM_ORDER_INDICATORS: {
  key: keyof KinerjaReportRecord;
  label: string;
  shortLabel: string;
  satuan: string;
}[] = [
  { key: 'waktu_berkantor_jam', label: 'Waktu Berkantor', shortLabel: 'Berkantor', satuan: 'Jam' },
  { key: 'sharing_dai_jml', label: 'Sharing Sesama Dai', shortLabel: 'Sharing Dai', satuan: 'Kali' },
  { key: 'c1_halaqah', label: 'Halakah Tarbiah · Jumlah Halaqah', shortLabel: 'Hlk Tarbiah', satuan: 'Halaqah' },
  { key: 'c1_peserta', label: 'Halakah Tarbiah · Total Peserta', shortLabel: 'Pst Tarbiah', satuan: 'Orang' },
  { key: 'c1_aktif', label: 'Halakah Tarbiah · Peserta Aktif', shortLabel: 'Aktif Tarbiah', satuan: 'Orang' },
  { key: 'c2_total_halaqah', label: "Halakah Qur'an · Total Halaqah", shortLabel: "Hlk Qur'an", satuan: 'Halaqah' },
  { key: 'c2_total_peserta', label: "Halakah Qur'an · Total Peserta", shortLabel: "Pst Qur'an", satuan: 'Orang' },
  { key: 'c2_total_aktif', label: "Halakah Qur'an · Peserta Aktif", shortLabel: "Aktif Qur'an", satuan: 'Orang' },
  { key: 'khotbah_jumat', label: 'Khotbah Jumat', shortLabel: 'Khotbah Jumat', satuan: 'Kali' },
  { key: 'taklim_tablig', label: 'Dakwah Umum (Taklim & Tablig)', shortLabel: 'Dakwah Umum', satuan: 'Kali' },
  { key: 'silaturahmi_internal_jml', label: 'Silaturahmi Internal', shortLabel: 'Silaturahmi Int.', satuan: 'Kali' },
  { key: 'silaturahmi_eksternal_jml', label: 'Silaturahmi Eksternal', shortLabel: 'Silaturahmi Eks.', satuan: 'Kali' },
];

function shortenLevelLabel(nama: string, fallbackIndex: number): string {
  const m = String(nama || '').match(/Level\s*[0-9IVX]+/i);
  if (m) return m[0].replace(/\s+/g, ' ');
  return `Level ${fallbackIndex + 1}`;
}

function compareNullable(
  a: number | null,
  b: number | null,
  dir: 'desc' | 'asc'
): number {
  const aNull = a === null || a === undefined || !Number.isFinite(a);
  const bNull = b === null || b === undefined || !Number.isFinite(b);
  if (aNull && bNull) return 0;
  if (aNull) return 1; // Kosong / "—" SELALU di bagian paling bawah
  if (bNull) return -1;
  return dir === 'desc' ? (b as number) - (a as number) : (a as number) - (b as number);
}

export const TrenKinerjaModule: React.FC<TrenKinerjaModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  kinerjaInit,
  reports,
  verifikasiList,
  scoringConfig,
  leaves = [],
  quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
  isLoading = false,
  onRefresh,
  onNavigateToBobot,
}) => {
  const isPersonal = role === 'dai' || role === 'daiyah';
  const isSuperAdmin = role === 'super_admin';
  const isFemaleScope = role === 'admin_muslimah' || role === 'daiyah';

  // Susun daftar bulan kronologis HANYA untuk bulan yang benar-benar sudah memiliki data laporan
  const allTrendMonths = useMemo(() => {
    const byOrdinal = new Map<number, ReturnType<typeof parseBulanLaporan>>();
    reports.forEach((r) => {
      const parsed = parseBulanLaporan(r.bulan_laporan);
      if (parsed && !byOrdinal.has(parsed.ordinal)) {
        byOrdinal.set(parsed.ordinal, parsed);
      }
    });
    const list = Array.from(byOrdinal.values())
      .filter((m): m is NonNullable<typeof m> => Boolean(m))
      .sort((a, b) => a.ordinal - b.ordinal);
    if (list.length > 0) return list;
    const cfgMonths = (kinerjaInit?.allBulan || []).map((m) => m.nama_bulan);
    return buildTrendMonthsFromOct2026(cfgMonths, reports).slice(0, 1);
  }, [kinerjaInit?.allBulan, reports]);

  // Bulan terakhir yang BENAR-BENAR memiliki laporan masuk (agar grafik tidak penuh bulan kosong)
  const latestReportedOrdinal = useMemo(() => {
    if (allTrendMonths.length > 0) {
      return allTrendMonths[allTrendMonths.length - 1].ordinal;
    }
    return TREND_START_ORDINAL;
  }, [allTrendMonths]);

  const [metricId, setMetricId] = useState<string>('overall_score');
  const [startMonthOrd, setStartMonthOrd] = useState<number>(() =>
    allTrendMonths[0]?.ordinal || TREND_START_ORDINAL
  );
  const [endMonthOrd, setEndMonthOrd] = useState<number>(() => latestReportedOrdinal);
  const userChangedEndMonthRef = useRef(false);

  // Sinkronkan default bulan akhir saat laporan baru datang dari server (selama user belum mengubah manual)
  useEffect(() => {
    if (!userChangedEndMonthRef.current && latestReportedOrdinal >= TREND_START_ORDINAL) {
      setEndMonthOrd(latestReportedOrdinal);
    }
  }, [latestReportedOrdinal]);

  const requireVerified = Boolean(scoringConfig.kafalahTariff?.requireVerifiedForNilaiAndKafalah);
  const [verifFilter, setVerifFilter] = useState<'all_submitted' | 'approved_only'>('all_submitted');
  const effectiveVerifFilter: 'all_submitted' | 'approved_only' = requireVerified
    ? 'approved_only'
    : verifFilter;
  const [selectedProvinsi, setSelectedProvinsi] = useState<string>('ALL');
  const [selectedGender, setSelectedGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [selectedLevelId, setSelectedLevelId] = useState<string>('ALL');
  const [leaveFilter, setLeaveFilter] = useState<'ALL' | 'has_leave' | 'no_leave'>('ALL');
  const [selectedDaiId, setSelectedDaiId] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [sortBy, setSortBy] = useState<SortKey>('latest_desc');
  const [headerSort, setHeaderSort] = useState<{ key: string; dir: SortDirection } | null>(null);
  const [personalSort, setPersonalSort] = useState<{ key: string; dir: SortDirection }>({
    key: 'bulan',
    dir: 'asc',
  });
  const toggleHeaderSort = (key: string, defaultDir: SortDirection = 'desc') => {
    setHeaderSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };
  const togglePersonalSort = (key: string, defaultDir: SortDirection = 'desc') => {
    setPersonalSort((prev) =>
      prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };
  const [tableTab, setTableTab] = useState<'lintas_bulan' | 'rincian_bulan'>('lintas_bulan');
  const [rincianMonthLabel, setRincianMonthLabel] = useState<string>('');
  const [detailDaiId, setDetailDaiId] = useState<string | null>(null);
  const [detailMonthIdx, setDetailMonthIdx] = useState<number>(-1);
  const [refreshing, setRefreshing] = useState(false);

  // Pastikan rentang bulan valid
  const visibleMonths = useMemo(() => {
    if (allTrendMonths.length === 0) return [];
    const minOrd = allTrendMonths[0].ordinal;
    const maxOrd = allTrendMonths[allTrendMonths.length - 1].ordinal;
    const effStart = Math.max(minOrd, Math.min(startMonthOrd, maxOrd));
    const effEnd = Math.max(effStart, Math.min(endMonthOrd < minOrd ? latestReportedOrdinal : endMonthOrd, maxOrd));
    return allTrendMonths.filter((m) => m.ordinal >= effStart && m.ordinal <= effEnd);
  }, [allTrendMonths, startMonthOrd, endMonthOrd, latestReportedOrdinal]);

  const activeRincianMonth = useMemo(() => {
    if (rincianMonthLabel && visibleMonths.some((m) => m.label === rincianMonthLabel)) {
      return rincianMonthLabel;
    }
    return visibleMonths[visibleMonths.length - 1]?.label || allTrendMonths[0]?.label || 'Oktober 2026';
  }, [rincianMonthLabel, visibleMonths, allTrendMonths]);

  // Opsi Metrik / Indikator DIURUTKAN SESUAI URUTAN FORM LAPORAN KINERJA (Tanpa Kafalah/Rp)
  const metricOptions: MetricOption[] = useMemo(() => {
    const indConfigMap = new Map(
      scoringConfig.indicators.map((ind) => [String(ind.key), ind])
    );

    const opts: MetricOption[] = [
      {
        id: 'overall_score',
        label: 'Nilai Kinerja Keseluruhan (0–100)',
        shortLabel: 'Nilai Kinerja',
        group: 'overall',
        satuan: 'Poin',
        target: 100,
      },
      // Bagian A — Karya Unggulan (murni capaian jumlah, tanpa nominal Rp/Kafalah)
      {
        id: 'karya:total_item',
        label: 'A · Total Capaian Karya Unggulan (Item)',
        shortLabel: 'Karya Unggulan',
        group: 'karya',
        satuan: 'Item',
      },
      ...scoringConfig.karyaUnggulan.map((ku) => ({
        id: `karya:${ku.key}`,
        label: `${ku.kode} · ${ku.label} (${ku.satuan})`,
        shortLabel: `${ku.kode} · ${ku.label.slice(0, 22)}`,
        group: 'karya' as const,
        satuan: ku.satuan,
      })),
    ];

    // Bagian B, C, D, E — Indikator Laporan Kinerja persis urutan form
    FORM_ORDER_INDICATORS.forEach((item) => {
      const cfg = indConfigMap.get(String(item.key));
      const satuan = cfg?.satuan || item.satuan;
      opts.push({
        id: `ind:${String(item.key)}`,
        label: `${item.label} (${satuan})`,
        shortLabel: item.shortLabel,
        group: 'indicator',
        satuan,
        target: cfg && cfg.target > 0 ? cfg.target : undefined,
      });
    });

    // Bagian Perizinan & Cuti
    opts.push({
      id: 'leave:days',
      label: 'Perizinan & Cuti Disetujui (Hari)',
      shortLabel: 'Izin / Cuti',
      group: 'leave',
      satuan: 'Hari',
    });

    return opts;
  }, [scoringConfig]);

  const selectedMetric = useMemo(
    () => metricOptions.find((m) => m.id === metricId) || metricOptions[0],
    [metricOptions, metricId]
  );

  // Target pengguna sesuai role & filter gender/provinsi
  const targetUsers = useMemo(() => {
    if (isPersonal) return [currentUser];
    return scopedUsers.filter((u) => {
      const uidUp = String(u.id || '').trim().toUpperCase();
      if (u.role === 'super_admin' || u.role === 'admin' || u.role === 'admin_muslimah') {
        const hasRep = reports.some(
          (r) => String(r.id_pengguna || '').trim().toUpperCase() === uidUp
        );
        if (!hasRep) return false;
      }
      if (!isActiveDaiStatus(u.statusKeaktifan)) {
        const hasRep = reports.some(
          (r) => String(r.id_pengguna || '').trim().toUpperCase() === uidUp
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

  // Helper ekstrak nilai metrik terpilih
  const extractMetricValue = (
    report: KinerjaReportRecord | null,
    evalResult: KinerjaEvaluationResult | null,
    leaveSummary: DaiMonthLeaveSummary,
    mId: string
  ): number | null => {
    if (mId === 'leave:days') {
      return leaveSummary.totalHariDisetujui;
    }
    if (!report || !evalResult) return null;
    if (mId === 'overall_score') return evalResult.totalNilai;
    if (mId.startsWith('ind:')) {
      const k = mId.slice(4) as keyof KinerjaReportRecord;
      return Math.max(0, toSafeNumber(report[k]));
    }
    if (mId === 'karya:total_item') return evalResult.totalKaryaUnggulanItem;
    if (mId.startsWith('karya:')) {
      const k = mId.slice(6) as keyof KinerjaReportRecord;
      return Math.max(0, toSafeNumber(report[k]));
    }
    return evalResult.totalNilai;
  };

  // Hitung indeks bulan terakhir yang benar-benar ada laporan di visibleMonths
  const lastActiveMonthIdx = useMemo(() => {
    if (visibleMonths.length === 0) return -1;
    if (metricId === 'leave:days') return visibleMonths.length - 1;
    for (let idx = visibleMonths.length - 1; idx >= 0; idx--) {
      const m = visibleMonths[idx];
      const anyHasReport = targetUsers.some((u) => {
        const uid = String(u.id || '').trim().toUpperCase();
        const rep = reportIndex.get(`${uid}__${m.ordinal}`);
        if (!rep) return false;
        if (effectiveVerifFilter === 'approved_only') {
          return resolveDaiMonthVerificationStatus(u.id, m.label, rep, verifikasiList).status === 'Diterima';
        }
        return true;
      });
      if (anyHasReport) return idx;
    }
    return visibleMonths.length - 1;
  }, [visibleMonths, metricId, targetUsers, reportIndex, effectiveVerifFilter, verifikasiList]);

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
          rep !== null && (effectiveVerifFilter === 'all_submitted' || verif.status === 'Diterima');
        const evalResult = passesVerif ? evaluateKinerjaReport(rep, scoringConfig, u.gender) : null;
        const leaveSummary = getDaiMonthLeaveSummary(
          u.id,
          m.year,
          m.monthIndex,
          leaves,
          quotaCutiSemester
        );
        const metricValue = extractMetricValue(
          passesVerif ? rep : null,
          evalResult,
          leaveSummary,
          metricId
        );
        return {
          monthLabel: m.label,
          shortLabel: m.shortLabel,
          year: m.year,
          monthIndex: m.monthIndex,
          ordinal: m.ordinal,
          report: passesVerif ? rep : null,
          verifStatus: verif.status,
          evalResult,
          metricValue,
          leaveSummary,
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
      const lvlIdx = scoringConfig.levels.findIndex((l) => l.id === latestLevel.id);

      const metricCells = cells.filter((c) => c.metricValue !== null);
      const avgMetricValue =
        metricId === 'leave:days'
          ? cells.reduce((s, c) => s + c.leaveSummary.totalHariDisetujui, 0)
          : metricCells.length > 0
            ? Math.round(
                (metricCells.reduce((s, c) => s + (c.metricValue || 0), 0) / metricCells.length) * 100
              ) / 100
            : null;

      // Nilai TEPAT di kolom bulan terakhir yang aktif (bukan bulan lebih lama) -> cegah bug "—" di tengah sort!
      const lastActiveColumnValue =
        lastActiveMonthIdx >= 0 ? (cells[lastActiveMonthIdx]?.metricValue ?? null) : null;

      const totalKaryaItems = scoredCells.reduce(
        (s, c) => s + (c.evalResult?.totalKaryaUnggulanItem || 0),
        0
      );
      const totalLeaveDaysApproved = cells.reduce(
        (s, c) => s + c.leaveSummary.totalHariDisetujui,
        0
      );
      const totalLeaveDaysPending = cells.reduce(
        (s, c) => s + c.leaveSummary.totalHariMenunggu,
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
        latestLevelName: reportedMonths > 0 ? latestLevel.nama : 'Belum Lapor',
        latestLevelShort:
          reportedMonths > 0 ? shortenLevelLabel(latestLevel.nama, Math.max(0, lvlIdx)) : 'Belum Lapor',
        latestLevelColor: reportedMonths > 0 ? latestLevel.color : 'rose',
        avgMetricValue,
        lastActiveColumnValue,
        totalKaryaItems,
        totalLeaveDaysApproved,
        totalLeaveDaysPending,
        hasAnyLeaveInRange: totalLeaveDaysApproved > 0 || totalLeaveDaysPending > 0,
      };
    });
  }, [
    targetUsers,
    visibleMonths,
    reportIndex,
    verifikasiList,
    verifFilter,
    scoringConfig,
    leaves,
    quotaCutiSemester,
    metricId,
    lastActiveMonthIdx,
  ]);

  // Terapkan filter level, perizinan, individu, pencarian, dan pengurutan (strict null-last!)
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = allDaiTrendRows.filter((row) => {
      if (selectedLevelId !== 'ALL' && row.latestLevelId !== selectedLevelId) return false;
      if (!isPersonal && selectedDaiId !== 'ALL' && row.daiId !== selectedDaiId) return false;
      if (leaveFilter === 'has_leave' && !row.hasAnyLeaveInRange) return false;
      if (leaveFilter === 'no_leave' && row.hasAnyLeaveInRange) return false;
      if (q) {
        const hay = `${row.nama} ${row.daiId} ${row.wilayah} ${row.latestLevelName}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const rincianIdx =
      tableTab === 'rincian_bulan'
        ? visibleMonths.findIndex((m) => m.label === activeRincianMonth)
        : -1;

    list = [...list].sort((a, b) => {
      if (headerSort) {
        const { key, dir } = headerSort;
        let cmp = 0;
        if (key === 'nama') {
          cmp = compareSortValues(a.nama, b.nama, dir);
        } else if (key === 'wilayah') {
          cmp = compareSortValues(a.wilayah, b.wilayah, dir);
        } else if (key === 'avg') {
          cmp = compareNullable(a.avgMetricValue, b.avgMetricValue, dir);
        } else if (key === 'level') {
          cmp = compareSortValues(a.latestLevelShort || null, b.latestLevelShort || null, dir);
        } else if (key === 'leave') {
          const la = a.totalLeaveDaysApproved > 0 ? a.totalLeaveDaysApproved : null;
          const lb = b.totalLeaveDaysApproved > 0 ? b.totalLeaveDaysApproved : null;
          cmp = compareNullable(la, lb, dir);
        } else if (key.startsWith('month:')) {
          const mIdx = Number(key.slice(6));
          const va = a.cells[mIdx]?.metricValue ?? null;
          const vb = b.cells[mIdx]?.metricValue ?? null;
          cmp = compareNullable(va, vb, dir);
        } else if (rincianIdx >= 0) {
          const ca = a.cells[rincianIdx];
          const cb = b.cells[rincianIdx];
          const getRincianVal = (c: typeof ca): number | null => {
            if (!c) return null;
            if (key === 'r_nilai') return c.evalResult ? c.evalResult.totalNilai : null;
            if (key === 'r_karya') return c.evalResult ? c.evalResult.totalKaryaUnggulanItem : null;
            if (key === 'r_leave') return c.leaveSummary.totalHariDisetujui > 0 ? c.leaveSummary.totalHariDisetujui : null;
            if (!c.report) return null;
            switch (key) {
              case 'r_berkantor': return toSafeNumber(c.report.waktu_berkantor_jam);
              case 'r_tarbiah': return toSafeNumber(c.report.c1_aktif);
              case 'r_quran': return toSafeNumber(c.report.c2_total_aktif);
              case 'r_khotbah': return toSafeNumber(c.report.khotbah_jumat);
              case 'r_dakwah': return toSafeNumber(c.report.taklim_tablig);
              case 'r_silat': return toSafeNumber(c.report.silaturahmi_internal_jml) + toSafeNumber(c.report.silaturahmi_eksternal_jml);
              default: return null;
            }
          };
          cmp = compareNullable(getRincianVal(ca), getRincianVal(cb), dir);
        }
        if (cmp !== 0) return cmp;
        return a.nama.localeCompare(b.nama, 'id');
      }

      if (sortBy === 'nama_asc') return a.nama.localeCompare(b.nama, 'id');

      if (tableTab === 'rincian_bulan' && rincianIdx >= 0) {
        const va = a.cells[rincianIdx]?.metricValue ?? null;
        const vb = b.cells[rincianIdx]?.metricValue ?? null;
        const dir = sortBy === 'avg_asc' || sortBy === 'latest_asc' ? 'asc' : 'desc';
        const cmp = compareNullable(va, vb, dir);
        if (cmp !== 0) return cmp;
        return a.nama.localeCompare(b.nama, 'id');
      }

      if (sortBy === 'latest_desc') {
        const cmp = compareNullable(a.lastActiveColumnValue, b.lastActiveColumnValue, 'desc');
        if (cmp !== 0) return cmp;
        const cmpAvg = compareNullable(a.avgMetricValue, b.avgMetricValue, 'desc');
        if (cmpAvg !== 0) return cmpAvg;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (sortBy === 'latest_asc') {
        const cmp = compareNullable(a.lastActiveColumnValue, b.lastActiveColumnValue, 'asc');
        if (cmp !== 0) return cmp;
        const cmpAvg = compareNullable(a.avgMetricValue, b.avgMetricValue, 'asc');
        if (cmpAvg !== 0) return cmpAvg;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (sortBy === 'avg_asc') {
        const cmp = compareNullable(a.avgMetricValue, b.avgMetricValue, 'asc');
        if (cmp !== 0) return cmp;
        return a.nama.localeCompare(b.nama, 'id');
      }
      // avg_desc
      const cmp = compareNullable(a.avgMetricValue, b.avgMetricValue, 'desc');
      if (cmp !== 0) return cmp;
      const cmpLatest = compareNullable(a.lastActiveColumnValue, b.lastActiveColumnValue, 'desc');
      if (cmpLatest !== 0) return cmpLatest;
      return a.nama.localeCompare(b.nama, 'id');
    });
    return list;
  }, [
    allDaiTrendRows,
    selectedLevelId,
    isPersonal,
    selectedDaiId,
    leaveFilter,
    searchQuery,
    sortBy,
    headerSort,
    tableTab,
    visibleMonths,
    activeRincianMonth,
  ]);

  const sortedPersonalCells = useMemo(() => {
    const raw = (allDaiTrendRows[0]?.cells || []).map((cell, origIdx) => ({ cell, origIdx }));
    raw.sort((a, b) => {
      const { key, dir } = personalSort;
      const getVal = (item: typeof a): string | number | null => {
        const c = item.cell;
        if (key === 'bulan') return item.origIdx;
        if (key === 'nilai') return c.evalResult ? c.evalResult.totalNilai : null;
        if (key === 'level') return c.evalResult ? c.evalResult.level.nama : null;
        if (key === 'karya') return c.evalResult ? c.evalResult.totalKaryaUnggulanItem : null;
        if (key === 'leave') return c.leaveSummary.totalHariDisetujui > 0 ? c.leaveSummary.totalHariDisetujui : null;
        if (!c.report) return null;
        switch (key) {
          case 'berkantor': return toSafeNumber(c.report.waktu_berkantor_jam);
          case 'tarbiah': return toSafeNumber(c.report.c1_aktif);
          case 'quran': return toSafeNumber(c.report.c2_total_aktif);
          case 'khotbah': return toSafeNumber(c.report.khotbah_jumat);
          case 'silat': return toSafeNumber(c.report.silaturahmi_internal_jml) + toSafeNumber(c.report.silaturahmi_eksternal_jml);
          default: return item.origIdx;
        }
      };
      return compareSortValues(getVal(a), getVal(b), dir);
    });
    return raw;
  }, [allDaiTrendRows, personalSort]);

  // Pagination (default 20 baris per halaman)
  const {
    page,
    pageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    paginatedItems: paginatedRows,
    setPage,
    setPageSize,
  } = useTablePagination(filteredRows, {
    defaultPageSize: 20,
    resetDeps: [
      metricId,
      startMonthOrd,
      endMonthOrd,
      verifFilter,
      selectedProvinsi,
      selectedGender,
      selectedLevelId,
      leaveFilter,
      selectedDaiId,
      searchQuery,
      sortBy,
      headerSort?.key || '',
      headerSort?.dir || '',
      tableTab,
      activeRincianMonth,
    ],
  });

  // Fokus 1 Dai (personal atau dipilih di filter)
  const focusSingleRow = useMemo(() => {
    if (isPersonal) return allDaiTrendRows[0] || null;
    if (selectedDaiId !== 'ALL') {
      return allDaiTrendRows.find((r) => r.daiId === selectedDaiId) || null;
    }
    return null;
  }, [isPersonal, selectedDaiId, allDaiTrendRows]);

  // Data Grafik Tren Bulanan — mengikuti filteredRows agar selaras 100% dengan filter aktif!
  const monthlyChartData = useMemo(() => {
    const pool = filteredRows.length > 0 ? filteredRows : allDaiTrendRows;
    return visibleMonths.map((m, idx) => {
      const vals = pool
        .map((r) => r.cells[idx]?.metricValue)
        .filter((v): v is number => v !== null && v !== undefined);
      const avg =
        vals.length > 0
          ? Math.round((vals.reduce((s, v) => s + v, 0) / vals.length) * 100) / 100
          : null;
      const total =
        vals.length > 0 ? Math.round(vals.reduce((s, v) => s + v, 0) * 100) / 100 : null;
      const daiVal = focusSingleRow ? (focusSingleRow.cells[idx]?.metricValue ?? null) : null;

      return {
        bulan: m.shortLabel,
        fullBulan: m.label,
        rataRata: metricId === 'leave:days' ? total : avg,
        totalNilai: total,
        nilaiDai: daiVal,
        jumlahLaporan: vals.length,
        target: selectedMetric.target ?? null,
      };
    });
  }, [visibleMonths, filteredRows, allDaiTrendRows, focusSingleRow, selectedMetric.target, metricId]);

  const levelDistributionData = useMemo(() => {
    return scoringConfig.levels.map((lvl, idx) => {
      const count = filteredRows.filter((r) => r.latestLevelId === lvl.id).length;
      return {
        id: lvl.id,
        nama: shortenLevelLabel(lvl.nama, idx),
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

  // KPI Dinamis yang beradaptasi 100% terhadap metrik & filter aktif (TANPA Kafalah/Rp)
  const dynamicKpi = useMemo(() => {
    const activeSet = focusSingleRow ? [focusSingleRow] : filteredRows;
    const withScore = activeSet.filter((r) => r.avgScore !== null);
    const avgOverall =
      withScore.length > 0
        ? Math.round(
            (withScore.reduce((s, r) => s + (r.avgScore || 0), 0) / withScore.length) * 100
          ) / 100
        : 0;
    const dominantLevel = resolveLevelForScore(avgOverall, scoringConfig.levels);

    const totalReportsCount = activeSet.reduce((s, r) => s + r.reportedMonths, 0);
    const totalLeaveDaysApproved = activeSet.reduce((s, r) => s + r.totalLeaveDaysApproved, 0);
    const daiWithLeaveCount = activeSet.filter((r) => r.totalLeaveDaysApproved > 0).length;

    // Hitung metrik aktif (rata-rata, akumulasi, delta, capaian target, tertinggi)
    const allCellMetricVals: { val: number; nama: string; bulan: string }[] = [];
    activeSet.forEach((row) => {
      row.cells.forEach((c) => {
        if (c.metricValue !== null) {
          allCellMetricVals.push({ val: c.metricValue, nama: row.nama, bulan: c.shortLabel });
        }
      });
    });

    const metricCount = allCellMetricVals.length;
    const metricSum = allCellMetricVals.reduce((s, x) => s + x.val, 0);
    const metricAvg = metricCount > 0 ? Math.round((metricSum / metricCount) * 100) / 100 : 0;

    let highestEntry: { val: number; nama: string; bulan: string } | null = null;
    for (const entry of allCellMetricVals) {
      if (!highestEntry || entry.val > highestEntry.val) {
        highestEntry = entry;
      }
    }

    const targetVal = selectedMetric.target;
    const hitTargetCount =
      targetVal && targetVal > 0 && selectedMetric.group === 'indicator'
        ? allCellMetricVals.filter((x) => x.val >= targetVal).length
        : 0;
    const hitTargetPct =
      metricCount > 0 ? Math.round((hitTargetCount / metricCount) * 1000) / 10 : 0;

    // Delta bulan terakhir vs sebelumnya untuk metrik aktif
    const monthlySeries = visibleMonths.map((_, idx) => {
      const vals = activeSet
        .map((r) => r.cells[idx]?.metricValue)
        .filter((v): v is number => v !== null && v !== undefined);
      if (vals.length === 0) return null;
      return metricId === 'leave:days'
        ? vals.reduce((a, b) => a + b, 0)
        : vals.reduce((a, b) => a + b, 0) / vals.length;
    });
    const validMonthly = monthlySeries.filter((v): v is number => v !== null);
    const metricDelta =
      validMonthly.length >= 2
        ? Math.round((validMonthly[validMonthly.length - 1] - validMonthly[validMonthly.length - 2]) * 100) /
          100
        : null;

    return {
      hasScoreData: withScore.length > 0,
      avgOverall,
      dominantLevel,
      totalDaiWithReport: withScore.length,
      totalDaiInScope: activeSet.length,
      totalReportsCount,
      totalLeaveDaysApproved,
      daiWithLeaveCount,
      metricHasData: metricCount > 0,
      metricAvg,
      metricSum: Math.round(metricSum * 100) / 100,
      metricDelta,
      hitTargetCount,
      hitTargetPct,
      highestEntry,
    };
  }, [focusSingleRow, filteredRows, scoringConfig.levels, visibleMonths, selectedMetric, metricId]);

  const hasActiveFilters =
    metricId !== 'overall_score' ||
    verifFilter !== 'all_submitted' ||
    selectedProvinsi !== 'ALL' ||
    selectedGender !== 'ALL' ||
    selectedLevelId !== 'ALL' ||
    leaveFilter !== 'ALL' ||
    selectedDaiId !== 'ALL' ||
    searchQuery.trim() !== '';

  const resetAllFilters = () => {
    setMetricId('overall_score');
    setVerifFilter('all_submitted');
    setSelectedProvinsi('ALL');
    setSelectedGender('ALL');
    setSelectedLevelId('ALL');
    setLeaveFilter('ALL');
    setSelectedDaiId('ALL');
    setSearchQuery('');
    userChangedEndMonthRef.current = false;
    setStartMonthOrd(allTrendMonths[0]?.ordinal || TREND_START_ORDINAL);
    setEndMonthOrd(latestReportedOrdinal);
  };

  // Data Modal Detail 1 Dai
  const detailRow = useMemo(() => {
    if (!detailDaiId) return null;
    return allDaiTrendRows.find((r) => r.daiId === detailDaiId) || null;
  }, [detailDaiId, allDaiTrendRows]);

  const effectiveDetailCell = useMemo(() => {
    if (!detailRow) return null;
    if (detailMonthIdx >= 0 && detailRow.cells[detailMonthIdx]) {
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

  const lastActiveMonthShort =
    lastActiveMonthIdx >= 0 ? visibleMonths[lastActiveMonthIdx]?.shortLabel || 'Bulan Akhir' : 'Bulan Akhir';

  // Helper ringkasan rincian per bulan (mengelompokkan kolom terkait)
  const getTargetLabel = (key: keyof KinerjaReportRecord, fallback: string) => {
    const ind = scoringConfig.indicators.find((i) => i.key === key);
    return ind && ind.target > 0 ? `Tgt ${ind.target}` : fallback;
  };

  const getScoreByKey = (evalRes: KinerjaEvaluationResult | null, key: keyof KinerjaReportRecord): number => {
    if (!evalRes) return 0;
    return evalRes.indicatorBreakdown.find((b) => b.key === key)?.skor || 0;
  };

  const renderDeltaBadge = (delta: number | null, unit: string) => {
    if (delta === null) {
      return <span style={{ color: 'var(--text-muted)' }}>Periode {visibleMonths[0]?.shortLabel || 'Okt 2026'} – {visibleMonths[visibleMonths.length - 1]?.shortLabel || 'Okt 2026'}</span>;
    }
    if (delta > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-emerald-600 dark:text-emerald-400 tabular-nums">
          <ArrowUpRight className="h-3.5 w-3.5" />+{formatScoreId(delta)} {unit} dr bulan lalu
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-rose-600 dark:text-rose-400 tabular-nums">
          <ArrowDownRight className="h-3.5 w-3.5" />
          {formatScoreId(delta)} {unit} dr bulan lalu
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5" style={{ color: 'var(--text-muted)' }}>
        <Minus className="h-3.5 w-3.5" />
        Stabil dibanding bulan lalu
      </span>
    );
  };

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
              Analisis capaian &amp; nilai kinerja (0–100), level bulanan, serta catatan perizinan/cuti mulai Oktober 2026.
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

      {/* Filter Bar Ringkas & Interaktif (Tombol Ikon + Kontrol Inline) */}
      <div className="surface-card p-3.5 sm:p-4 space-y-3">
        {/* Baris 1: Indikator + Periode Bulan + Wilayah & Fokus Dai */}
        <div className="flex flex-wrap items-center gap-2">
          {/* Indikator / Metrik */}
          <div className="flex items-center gap-1.5 flex-1 min-w-[230px]">
            <Filter className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <select
              aria-label="Indikator atau Metrik yang Ditampilkan"
              value={metricId}
              onChange={(e) => setMetricId(e.target.value)}
              className="input-field w-full py-1.5 px-2.5 text-xs font-bold"
            >
              <optgroup label="Penilaian Utama">
                <option value="overall_score">Nilai Kinerja Keseluruhan (0–100)</option>
              </optgroup>
              <optgroup label="A. Karya Unggulan (Jumlah Capaian)">
                {metricOptions
                  .filter((o) => o.group === 'karya')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="B–E. Indikator Kinerja (Urutan Formulir)">
                {metricOptions
                  .filter((o) => o.group === 'indicator')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
              <optgroup label="Perizinan & Cuti">
                {metricOptions
                  .filter((o) => o.group === 'leave')
                  .map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.label}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          {/* Rentang Bulan Ringkas */}
          <div
            className="inline-flex items-center gap-1.5 rounded-xl border px-2 py-1"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <select
              aria-label="Dari Bulan"
              value={visibleMonths[0]?.ordinal || startMonthOrd}
              onChange={(e) => {
                const v = Number(e.target.value);
                setStartMonthOrd(v);
                if (endMonthOrd < v) {
                  userChangedEndMonthRef.current = true;
                  setEndMonthOrd(v);
                }
              }}
              className="bg-transparent text-xs font-bold outline-none cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {allTrendMonths.map((m) => (
                <option key={m.ordinal} value={m.ordinal}>
                  {m.shortLabel}
                </option>
              ))}
            </select>
            <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              –
            </span>
            <select
              aria-label="Sampai Bulan"
              value={visibleMonths[visibleMonths.length - 1]?.ordinal || endMonthOrd}
              onChange={(e) => {
                userChangedEndMonthRef.current = true;
                setEndMonthOrd(Number(e.target.value));
              }}
              className="bg-transparent text-xs font-bold outline-none cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {allTrendMonths
                .filter((m) => m.ordinal >= (visibleMonths[0]?.ordinal || 0))
                .map((m) => (
                  <option key={m.ordinal} value={m.ordinal}>
                    {m.shortLabel}
                  </option>
                ))}
            </select>
          </div>

          {!isPersonal && (
            <>
              <select
                aria-label="Filter Wilayah"
                value={selectedProvinsi}
                onChange={(e) => setSelectedProvinsi(e.target.value)}
                className="input-field !min-h-0 h-9 !w-full sm:!w-44 px-2.5 text-xs font-semibold"
              >
                <option value="ALL">Semua Wilayah</option>
                {provinceOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <select
                aria-label="Fokus Dai Tertentu"
                value={selectedDaiId}
                onChange={(e) => setSelectedDaiId(e.target.value)}
                className="input-field !min-h-0 h-9 !w-full sm:!w-52 px-2.5 text-xs font-semibold"
              >
                <option value="ALL">
                  Semua{' '}
                  {isFemaleScope || (isSuperAdmin && selectedGender === 'P')
                    ? 'Daiyah'
                    : isSuperAdmin && selectedGender === 'ALL'
                      ? 'Dai/Daiyah'
                      : 'Dai'}{' '}
                  ({targetUsers.length})
                </option>
                {allDaiTrendRows
                  .slice()
                  .sort((a, b) => a.nama.localeCompare(b.nama, 'id'))
                  .map((r) => (
                    <option key={r.daiId} value={r.daiId}>
                      {r.nama}
                    </option>
                  ))}
              </select>
            </>
          )}

          {hasActiveFilters && (
            <button
              type="button"
              onClick={resetAllFilters}
              className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold border hover:opacity-85 transition"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-surface)',
              }}
              title="Reset seluruh filter"
            >
              <RotateCcw className="h-3 w-3" />
              Reset
            </button>
          )}
        </div>

        {/* Baris 2: Tombol Ikon Ringkas (Gender, Level Kinerja, Verifikasi, Perizinan) */}
        <div className="flex flex-wrap items-center gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          {/* Tombol Gender (Khusus Super Admin) */}
          {isSuperAdmin && (
            <div
              className="inline-flex items-center rounded-lg p-0.5 border"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
              role="group"
              aria-label="Filter Gender"
            >
              {(
                [
                  { id: 'ALL', label: 'Semua', icon: Users },
                  { id: 'L', label: 'Dai', icon: User },
                  { id: 'P', label: 'Daiyah', icon: User },
                ] as const
              ).map((g) => {
                const Icon = g.icon;
                const active = selectedGender === g.id;
                return (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => setSelectedGender(g.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition"
                    style={
                      active
                        ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                        : { color: 'var(--text-secondary)' }
                    }
                  >
                    <Icon className="h-3 w-3" />
                    {g.label}
                  </button>
                );
              })}
            </div>
          )}

          {/* Tombol Level Kinerja (Admin & Super Admin) */}
          {!isPersonal && (
            <div className="inline-flex flex-wrap items-center gap-1" role="group" aria-label="Filter Level Kinerja">
              <button
                type="button"
                onClick={() => setSelectedLevelId('ALL')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition"
                style={
                  selectedLevelId === 'ALL'
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-on-primary)',
                        borderColor: 'var(--accent-primary)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                Semua Level
              </button>
              {scoringConfig.levels.map((lvl, idx) => {
                const c = getLevelColorClasses(lvl.color);
                const active = selectedLevelId === lvl.id;
                return (
                  <button
                    key={lvl.id}
                    type="button"
                    onClick={() => setSelectedLevelId(active ? 'ALL' : lvl.id)}
                    title={`${lvl.nama} (${formatScoreId(lvl.minScore)}–${formatScoreId(lvl.maxScore)})`}
                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-[11px] font-bold border transition"
                    style={
                      active
                        ? { backgroundColor: c.hex, color: '#ffffff', borderColor: c.hex }
                        : { backgroundColor: c.bg, color: c.text, borderColor: c.border }
                    }
                  >
                    <span
                      className="h-2 w-2 rounded-full shrink-0"
                      style={{ backgroundColor: active ? '#ffffff' : c.hex }}
                    />
                    {shortenLevelLabel(lvl.nama, idx)}
                  </button>
                );
              })}
              <button
                type="button"
                onClick={() => setSelectedLevelId(selectedLevelId === 'none' ? 'ALL' : 'none')}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition"
                style={
                  selectedLevelId === 'none'
                    ? { backgroundColor: '#64748b', color: '#ffffff', borderColor: '#64748b' }
                    : {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-muted)',
                        borderColor: 'var(--border-subtle)',
                      }
                }
              >
                Belum Lapor
              </button>
            </div>
          )}

          {/* Tombol Cakupan Verifikasi */}
          <div
            className="inline-flex items-center rounded-lg p-0.5 border"
            style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setVerifFilter('all_submitted')}
              className="px-2.5 py-1 rounded-md text-[11px] font-bold transition"
              style={
                verifFilter === 'all_submitted'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--text-primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              Semua Masuk
            </button>
            <button
              type="button"
              onClick={() => setVerifFilter('approved_only')}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-[11px] font-bold transition"
              style={
                verifFilter === 'approved_only'
                  ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                  : { color: 'var(--text-muted)' }
              }
            >
              <CheckCircle2 className="h-3 w-3" />
              Diterima
            </button>
          </div>

          {/* Tombol Filter Perizinan / Cuti */}
          {!isPersonal && (
            <div
              className="inline-flex items-center rounded-lg p-0.5 border"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
              role="group"
              aria-label="Filter Perizinan"
            >
              {(
                [
                  { id: 'ALL', label: 'Semua Izin' },
                  { id: 'has_leave', label: 'Ada Izin/Cuti' },
                  { id: 'no_leave', label: 'Tanpa Izin' },
                ] as const
              ).map((lf) => (
                <button
                  key={lf.id}
                  type="button"
                  onClick={() => setLeaveFilter(lf.id)}
                  className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-bold transition"
                  style={
                    leaveFilter === lf.id
                      ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                      : { color: 'var(--text-muted)' }
                  }
                >
                  {lf.id === 'has_leave' && <CalendarOff className="h-3 w-3" />}
                  {lf.label}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 4 KPI Summary Cards Dinamis (Sesuai Filter & Indikator Aktif — Tanpa Kafalah/Rp) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        {metricId === 'overall_score' ? (
          <>
            {/* KPI 1: Nilai Kinerja */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>{focusSingleRow ? 'Rata-rata Nilai Kinerja' : 'Rata-rata Nilai Kinerja'}</span>
                <Award className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {dynamicKpi.hasScoreData ? formatScoreId(dynamicKpi.avgOverall) : '—'}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  / 100
                </span>
              </div>
              <div className="text-[11px] font-semibold">
                {renderDeltaBadge(dynamicKpi.metricDelta, 'poin')}
              </div>
            </div>

            {/* KPI 2: Level Kinerja */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>{focusSingleRow ? 'Level Kinerja Saat Ini' : 'Level Rata-rata Filter'}</span>
                <BarChart3 className="h-4 w-4" style={{ color: getLevelColorClasses(dynamicKpi.dominantLevel.color).hex }} />
              </div>
              {dynamicKpi.hasScoreData ? (
                <>
                  <div className="pt-0.5">
                    <span
                      className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-extrabold border"
                      style={{
                        backgroundColor: getLevelColorClasses(dynamicKpi.dominantLevel.color).bg,
                        color: getLevelColorClasses(dynamicKpi.dominantLevel.color).text,
                        borderColor: getLevelColorClasses(dynamicKpi.dominantLevel.color).border,
                      }}
                    >
                      {dynamicKpi.dominantLevel.nama}
                    </span>
                  </div>
                  <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Rentang: {formatScoreId(dynamicKpi.dominantLevel.minScore)} – {formatScoreId(dynamicKpi.dominantLevel.maxScore)}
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
                {dynamicKpi.totalReportsCount}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  laporan
                </span>
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {isPersonal
                  ? `Dari ${visibleMonths.length} bulan pada rentang terpilih`
                  : `${dynamicKpi.totalDaiWithReport} dari ${dynamicKpi.totalDaiInScope} ${isFemaleScope ? 'daiyah' : 'dai'} memiliki laporan`}
              </p>
            </div>

            {/* KPI 4: Perizinan & Cuti pada Rentang Aktif */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>Perizinan &amp; Cuti Disetujui</span>
                <CalendarOff className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {dynamicKpi.totalLeaveDaysApproved}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  hari
                </span>
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {isPersonal
                  ? `Akumulasi izin/cuti disetujui pada rentang aktif`
                  : `${dynamicKpi.daiWithLeaveCount} ${isFemaleScope ? 'daiyah' : 'dai'} tercatat izin/cuti di rentang ini`}
              </p>
            </div>
          </>
        ) : (
          <>
            {/* KPI 1 Dinamis: Rata-rata Indikator Terpilih */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span className="truncate">Rata-rata {selectedMetric.shortLabel}</span>
                <TrendingUp className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {dynamicKpi.metricHasData ? formatMetricDisplay(dynamicKpi.metricAvg) : '—'}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {selectedMetric.satuan}
                </span>
              </div>
              <div className="text-[11px] font-semibold">
                {renderDeltaBadge(dynamicKpi.metricDelta, selectedMetric.satuan.toLowerCase())}
              </div>
            </div>

            {/* KPI 2 Dinamis: Total Akumulasi */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>Total Akumulasi Capaian</span>
                <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400" />
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {dynamicKpi.metricHasData ? formatMetricDisplay(dynamicKpi.metricSum) : '0'}
                </span>
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {selectedMetric.satuan}
                </span>
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {selectedMetric.target && selectedMetric.group === 'indicator'
                  ? `Target standar: ${selectedMetric.target} ${selectedMetric.satuan}/bulan`
                  : `Rentang ${visibleMonths[0]?.shortLabel || ''} – ${visibleMonths[visibleMonths.length - 1]?.shortLabel || ''}`}
              </p>
            </div>

            {/* KPI 3 Dinamis: Capaian Target ATAU Capaian Tertinggi */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>
                  {selectedMetric.target && selectedMetric.group === 'indicator'
                    ? 'Memenuhi Target'
                    : 'Capaian Tertinggi'}
                </span>
                <Target className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
              </div>
              {selectedMetric.target && selectedMetric.group === 'indicator' ? (
                <>
                  <div className="text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                    {dynamicKpi.hitTargetPct}%
                  </div>
                  <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {dynamicKpi.hitTargetCount} dari {dynamicKpi.totalReportsCount} laporan ≥ {selectedMetric.target} {selectedMetric.satuan}
                  </p>
                </>
              ) : (
                <>
                  <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {dynamicKpi.highestEntry ? formatMetricDisplay(dynamicKpi.highestEntry.val) : '—'}{' '}
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {selectedMetric.satuan}
                    </span>
                  </div>
                  <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                    {dynamicKpi.highestEntry
                      ? `${dynamicKpi.highestEntry.nama} (${dynamicKpi.highestEntry.bulan})`
                      : 'Belum ada data capaian'}
                  </p>
                </>
              )}
            </div>

            {/* KPI 4 Dinamis: Cakupan Laporan & Izin */}
            <div className="surface-card p-4 space-y-1.5">
              <div className="flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                <span>Cakupan &amp; Perizinan</span>
                <UserCheck className="h-4 w-4 text-sky-600 dark:text-sky-400" />
              </div>
              <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {dynamicKpi.totalReportsCount}{' '}
                <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  laporan
                </span>
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {dynamicKpi.totalDaiInScope} {isFemaleScope ? 'daiyah' : 'dai'} · {dynamicKpi.totalLeaveDaysApproved} hari izin/cuti
              </p>
            </div>
          </>
        )}
      </div>

      {/* GRAFIK UTAMA & GRAFIK PENDAMPING */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-4">
        {/* Grafik 1: Tren Bulan ke Bulan */}
        <div className="surface-card p-4 sm:p-5 xl:col-span-2 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Grafik Tren Bulanan — {selectedMetric.label}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {focusSingleRow
                  ? `Menampilkan tren ${focusSingleRow.nama}${!isPersonal ? ' dibanding rata-rata filter aktif' : ''}.`
                  : `Rentang ${visibleMonths[0]?.shortLabel || 'Okt 2026'} s.d. ${visibleMonths[visibleMonths.length - 1]?.shortLabel || 'Okt 2026'} (${filteredRows.length} ${isFemaleScope ? 'daiyah' : 'dai'} sesuai filter).`}
              </p>
            </div>
            {selectedMetric.target !== undefined && selectedMetric.group === 'indicator' && (
              <span
                className="rounded-lg px-2.5 py-0.5 text-[11px] font-bold tabular-nums"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                Target: {selectedMetric.target} {selectedMetric.satuan}
              </span>
            )}
          </div>

          <div className="h-[280px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              {focusSingleRow && !isPersonal ? (
                <LineChart data={monthlyChartData} margin={{ top: 12, right: 18, left: 0, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis dataKey="bulan" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <YAxis
                    domain={selectedMetric.id === 'overall_score' ? [0, 100] : ['auto', 'auto']}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    width={42}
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
                    name="Rata-rata Filter"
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
                    width={42}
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
                      isPersonal ? 'Capaian Saya' : metricId === 'leave:days' ? 'Total Hari' : 'Rata-rata',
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
                    name={isPersonal ? 'Capaian Saya' : metricId === 'leave:days' ? 'Total Hari' : 'Rata-rata'}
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

        {/* Grafik 2: Distribusi 4 Level ATAU Rincian Indikator Personal */}
        <div className="surface-card p-4 sm:p-5 space-y-3">
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {focusSingleRow ? 'Capaian Indikator vs Target (%)' : 'Sebaran 4 Level Kinerja'}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {focusSingleRow
                ? `Persentase capaian ${focusSingleRow.nama} (${focusSingleRow.latestMonthLabel}).`
                : `Jumlah ${isFemaleScope ? 'daiyah' : 'dai'} sesuai filter aktif pada laporan terakhir.`}
            </p>
          </div>

          <div className="h-[280px] w-full">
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
                <BarChart data={levelDistributionData} margin={{ top: 10, right: 12, left: -12, bottom: 16 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="nama"
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    interval={0}
                  />
                  <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '12px',
                      fontSize: '12px',
                    }}
                    formatter={(val: unknown, _name: unknown, props: { payload?: { fullNama?: string } }) => [
                      `${val} orang`,
                      props?.payload?.fullNama || 'Jumlah',
                    ]}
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
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <Table2 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {isPersonal ? 'Riwayat Nilai & Capaian Kinerja Saya' : 'Tabel Rekap Tren & Rincian Indikator'}
            </h2>
            {!isPersonal && (
              <div
                className="inline-flex rounded-lg p-0.5 border"
                style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
              >
                <button
                  type="button"
                  onClick={() => setTableTab('lintas_bulan')}
                  className="px-2.5 py-1 rounded-md text-xs font-bold transition"
                  style={
                    tableTab === 'lintas_bulan'
                      ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Tren Lintas Bulan
                </button>
                <button
                  type="button"
                  onClick={() => setTableTab('rincian_bulan')}
                  className="px-2.5 py-1 rounded-md text-xs font-bold transition"
                  style={
                    tableTab === 'rincian_bulan'
                      ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  Rincian Indikator Per Bulan
                </button>
              </div>
            )}
          </div>

          {!isPersonal && (
            <div className="grid grid-cols-1 sm:flex sm:flex-wrap items-center gap-2 w-full sm:w-auto">
              {tableTab === 'rincian_bulan' && (
                <select
                  aria-label="Pilih Bulan Rincian"
                  value={activeRincianMonth}
                  onChange={(e) => setRincianMonthLabel(e.target.value)}
                  className="input-field !min-h-0 h-9 !w-full sm:!w-40 px-2.5 text-xs font-bold"
                >
                  {visibleMonths.map((m) => (
                    <option key={m.ordinal} value={m.label}>
                      {m.label}
                    </option>
                  ))}
                </select>
              )}

              <div className="relative w-full sm:w-52">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Cari nama, ID, wilayah..."
                  className="input-field !min-h-0 h-9 w-full pl-8 pr-2.5 text-xs"
                />
              </div>

              <select
                aria-label="Urutkan Tabel"
                value={sortBy}
                onChange={(e) => {
                  setHeaderSort(null);
                  setSortBy(e.target.value as SortKey);
                }}
                className="input-field !min-h-0 h-9 !w-full sm:!w-48 px-2.5 text-xs font-semibold"
              >
                <option value="latest_desc">Tertinggi ({lastActiveMonthShort})</option>
                <option value="latest_asc">Terendah ({lastActiveMonthShort})</option>
                <option value="avg_desc">Rata-rata Tertinggi</option>
                <option value="avg_asc">Rata-rata Terendah</option>
                <option value="nama_asc">Nama A – Z</option>
              </select>
            </div>
          )}
        </div>

        {/* Mode Personal (Dai / Daiyah) */}
        {isPersonal ? (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{ backgroundColor: 'var(--bg-popover-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <th className="py-2.5 px-2.5 w-11 text-center font-bold">No.</th>
                  <th onClick={() => togglePersonalSort('bulan', 'asc')} className="py-2.5 px-3 font-bold min-w-[110px] cursor-pointer select-none">
                    <span className="inline-flex items-center gap-1">Bulan <SortIndicatorIcon active={personalSort.key === 'bulan'} direction={personalSort.dir} /></span>
                  </th>
                  <th onClick={() => togglePersonalSort('nilai', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[82px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-end gap-1">Nilai <SortIndicatorIcon active={personalSort.key === 'nilai'} direction={personalSort.dir} /></span>
                  </th>
                  <th onClick={() => togglePersonalSort('level', 'asc')} className="py-2.5 px-2.5 font-bold w-[110px] cursor-pointer select-none">
                    <span className="inline-flex items-center gap-1">Level <SortIndicatorIcon active={personalSort.key === 'level'} direction={personalSort.dir} /></span>
                  </th>
                  <th onClick={() => togglePersonalSort('berkantor', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[88px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-end gap-1">Berkantor <SortIndicatorIcon active={personalSort.key === 'berkantor'} direction={personalSort.dir} /></span>
                  </th>
                  <th onClick={() => togglePersonalSort('tarbiah', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[124px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-center gap-1">Halakah Tarbiah <SortIndicatorIcon active={personalSort.key === 'tarbiah'} direction={personalSort.dir} /></span>
                    <span className="block text-[9px] font-normal normal-case opacity-75">Hlk · Pst · Aktif</span>
                  </th>
                  <th onClick={() => togglePersonalSort('quran', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[124px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-center gap-1">Halakah Qur&apos;an <SortIndicatorIcon active={personalSort.key === 'quran'} direction={personalSort.dir} /></span>
                    <span className="block text-[9px] font-normal normal-case opacity-75">Hlk · Pst · Aktif</span>
                  </th>
                  <th onClick={() => togglePersonalSort('khotbah', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[84px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-end gap-1">Khotbah <SortIndicatorIcon active={personalSort.key === 'khotbah'} direction={personalSort.dir} /></span>
                    <span className="block text-[9px] font-normal normal-case opacity-75">Dakwah Umum</span>
                  </th>
                  <th onClick={() => togglePersonalSort('silat', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[96px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-center gap-1">Silaturahmi <SortIndicatorIcon active={personalSort.key === 'silat'} direction={personalSort.dir} /></span>
                    <span className="block text-[9px] font-normal normal-case opacity-75">Int · Eks</span>
                  </th>
                  <th onClick={() => togglePersonalSort('karya', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[88px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-end gap-1">Karya Ungg. <SortIndicatorIcon active={personalSort.key === 'karya'} direction={personalSort.dir} /></span>
                  </th>
                  <th onClick={() => togglePersonalSort('leave', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[82px] cursor-pointer select-none">
                    <span className="inline-flex items-center justify-center gap-1">Izin / Cuti <SortIndicatorIcon active={personalSort.key === 'leave'} direction={personalSort.dir} /></span>
                  </th>
                  <th className="py-2.5 px-2.5 font-bold text-center w-16">Detail</th>
                </tr>
              </thead>
              <tbody>
                {sortedPersonalCells.map(({ cell, origIdx }, idx) => {
                  const ev = cell.evalResult;
                  const rep = cell.report;
                  const lvlColors = ev ? getLevelColorClasses(ev.level.color) : null;
                  const lvlIdx = ev ? scoringConfig.levels.findIndex((l) => l.id === ev.level.id) : -1;
                  return (
                    <tr
                      key={cell.monthLabel}
                      className="border-b"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-2.5 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td className="py-2.5 px-3 font-bold" style={{ color: 'var(--text-primary)' }}>
                        {cell.monthLabel}
                      </td>
                      <td className="py-2.5 px-2.5 text-right font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {ev ? formatScoreId(ev.totalNilai) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5">
                        {ev && lvlColors ? (
                          <span
                            className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold border whitespace-nowrap"
                            style={{
                              backgroundColor: lvlColors.bg,
                              color: lvlColors.text,
                              borderColor: lvlColors.border,
                            }}
                          >
                            {shortenLevelLabel(ev.level.nama, Math.max(0, lvlIdx))}
                          </span>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Belum ada
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        {rep ? `${toSafeNumber(rep.waktu_berkantor_jam)} Jam` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center tabular-nums">
                        {rep
                          ? `${toSafeNumber(rep.c1_halaqah)} · ${toSafeNumber(rep.c1_peserta)} · ${toSafeNumber(rep.c1_aktif)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center tabular-nums">
                        {rep
                          ? `${toSafeNumber(rep.c2_total_halaqah)} · ${toSafeNumber(rep.c2_total_peserta)} · ${toSafeNumber(rep.c2_total_aktif)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        {rep ? (
                          <div>
                            <div className="font-bold">{toSafeNumber(rep.khotbah_jumat)}x Khb</div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {toSafeNumber(rep.taklim_tablig)}x Dkw
                            </div>
                          </div>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-center tabular-nums">
                        {rep
                          ? `${toSafeNumber(rep.silaturahmi_internal_jml)} · ${toSafeNumber(rep.silaturahmi_eksternal_jml)}`
                          : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                        {ev && ev.totalKaryaUnggulanItem > 0 ? `${ev.totalKaryaUnggulanItem} item` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-center tabular-nums">
                        {cell.leaveSummary.totalHariDisetujui > 0 ? (
                          <span className="inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            {cell.leaveSummary.totalHariDisetujui} hr
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        {ev ? (
                          <button
                            type="button"
                            onClick={() => {
                              setDetailDaiId(allDaiTrendRows[0].daiId);
                              setDetailMonthIdx(origIdx);
                            }}
                            className="inline-flex items-center justify-center h-7 w-7 rounded-lg border hover:opacity-80"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                            title="Lihat rincian nilai bulan ini"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        ) : tableTab === 'lintas_bulan' ? (
          /* TAB 1 ADMIN/SUPER ADMIN: TREN LINTAS BULAN */
          <div className="space-y-2">
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{ backgroundColor: 'var(--bg-popover-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <th
                      className="py-2.5 px-2.5 w-11 text-center font-bold sticky left-0 z-20"
                      style={{ backgroundColor: 'var(--bg-popover-muted)' }}
                    >
                      No.
                    </th>
                    <th
                      onClick={() => toggleHeaderSort('nama', 'asc')}
                      className="py-2.5 px-3 font-bold sticky left-11 z-20 min-w-[195px] max-w-[230px] border-r cursor-pointer select-none"
                      style={{
                        backgroundColor: 'var(--bg-popover-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: headerSort?.key === 'nama' ? 'var(--accent-primary)' : undefined,
                      }}
                    >
                      <span className="inline-flex items-center gap-1">
                        Nama {isFemaleScope ? 'Daiyah' : 'Dai'}
                        <SortIndicatorIcon active={headerSort?.key === 'nama'} direction={headerSort?.dir || 'asc'} />
                      </span>
                    </th>
                    <th
                      onClick={() => toggleHeaderSort('wilayah', 'asc')}
                      className="py-2.5 px-3 font-bold min-w-[130px] max-w-[170px] cursor-pointer select-none"
                      style={{ color: headerSort?.key === 'wilayah' ? 'var(--accent-primary)' : undefined }}
                    >
                      <span className="inline-flex items-center gap-1">
                        Wilayah
                        <SortIndicatorIcon active={headerSort?.key === 'wilayah'} direction={headerSort?.dir || 'asc'} />
                      </span>
                    </th>
                    {visibleMonths.map((m, mIdx) => {
                      const mKey = `month:${mIdx}`;
                      const isSorted = headerSort?.key === mKey;
                      return (
                        <th
                          key={m.ordinal}
                          onClick={() => toggleHeaderSort(mKey, 'desc')}
                          className="py-2.5 px-2.5 font-bold text-right w-[94px] whitespace-nowrap cursor-pointer select-none"
                          style={
                            isSorted || (!headerSort && mIdx === lastActiveMonthIdx)
                              ? { color: 'var(--accent-primary)' }
                              : undefined
                          }
                        >
                          <span className="inline-flex items-center justify-end gap-1">
                            {m.shortLabel}
                            <SortIndicatorIcon active={isSorted} direction={headerSort?.dir || 'desc'} />
                          </span>
                        </th>
                      );
                    })}
                    <th
                      onClick={() => toggleHeaderSort('avg', 'desc')}
                      className="py-2.5 px-2.5 font-bold text-right w-[96px] whitespace-nowrap cursor-pointer select-none"
                      style={{ color: headerSort?.key === 'avg' ? 'var(--accent-primary)' : undefined }}
                    >
                      <span className="inline-flex items-center justify-end gap-1">
                        {metricId === 'leave:days' ? 'Total Hari' : 'Rata-rata'}
                        <SortIndicatorIcon active={headerSort?.key === 'avg'} direction={headerSort?.dir || 'desc'} />
                      </span>
                    </th>
                    <th
                      onClick={() => toggleHeaderSort('level', 'asc')}
                      className="py-2.5 px-2.5 font-bold w-[108px] whitespace-nowrap cursor-pointer select-none"
                      style={{ color: headerSort?.key === 'level' ? 'var(--accent-primary)' : undefined }}
                    >
                      <span className="inline-flex items-center gap-1">
                        Level
                        <SortIndicatorIcon active={headerSort?.key === 'level'} direction={headerSort?.dir || 'asc'} />
                      </span>
                    </th>
                    <th
                      onClick={() => toggleHeaderSort('leave', 'desc')}
                      className="py-2.5 px-2.5 font-bold text-center w-[90px] whitespace-nowrap cursor-pointer select-none"
                      style={{ color: headerSort?.key === 'leave' ? 'var(--accent-primary)' : undefined }}
                    >
                      <span className="inline-flex items-center justify-center gap-1">
                        Izin/Cuti
                        <SortIndicatorIcon active={headerSort?.key === 'leave'} direction={headerSort?.dir || 'desc'} />
                      </span>
                    </th>
                    <th className="py-2.5 px-2.5 font-bold text-center w-14">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={visibleMonths.length + 7}
                        className="py-8 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Tidak ada data yang sesuai filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => {
                      const lvlColors =
                        row.latestLevelId !== 'none'
                          ? getLevelColorClasses(row.latestLevelColor)
                          : null;
                      return (
                        <tr
                          key={row.daiId}
                          className="border-b"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td
                            className="py-2.5 px-2.5 text-center tabular-nums font-semibold sticky left-0 z-10 sticky-cell-zebra"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {startIndex + idx + 1}
                          </td>
                          <td
                            className="py-2.5 px-3 sticky left-11 z-10 sticky-cell-zebra border-r"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="font-bold truncate max-w-[205px]" style={{ color: 'var(--text-primary)' }} title={row.nama}>
                              {row.nama}
                            </div>
                            <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {row.daiId}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 max-w-[165px] truncate" style={{ color: 'var(--text-secondary)' }} title={row.wilayah}>
                            {row.wilayah}
                          </td>
                          {row.cells.map((cell) => (
                            <td
                              key={cell.monthLabel}
                              className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap"
                              style={{
                                color:
                                  cell.metricValue !== null && (metricId !== 'leave:days' || cell.metricValue > 0)
                                    ? 'var(--text-primary)'
                                    : 'var(--text-muted)',
                              }}
                            >
                              {cell.metricValue !== null && (metricId !== 'leave:days' || cell.metricValue > 0) ? (
                                <span className="font-bold">{formatMetricDisplay(cell.metricValue)}</span>
                              ) : (
                                '—'
                              )}
                            </td>
                          ))}
                          <td className="py-2.5 px-2.5 text-right font-black tabular-nums whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                            {row.avgMetricValue !== null && (metricId !== 'leave:days' || row.avgMetricValue > 0)
                              ? formatMetricDisplay(row.avgMetricValue)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 whitespace-nowrap">
                            {lvlColors ? (
                              <span
                                className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold border"
                                style={{
                                  backgroundColor: lvlColors.bg,
                                  color: lvlColors.text,
                                  borderColor: lvlColors.border,
                                }}
                                title={row.latestLevelName}
                              >
                                {row.latestLevelShort}
                              </span>
                            ) : (
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Belum Lapor
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {row.totalLeaveDaysApproved > 0 ? (
                              <span className="inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                {row.totalLeaveDaysApproved} hr
                              </span>
                            ) : row.totalLeaveDaysPending > 0 ? (
                              <span className="inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                {row.totalLeaveDaysPending} hr?
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-2.5 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailDaiId(row.daiId);
                                setDetailMonthIdx(-1);
                              }}
                              className="inline-flex items-center justify-center h-7 w-7 rounded-lg border hover:opacity-80"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                              title="Lihat rincian capaian per indikator"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              totalPages={totalPages}
              startIndex={startIndex}
              endIndex={endIndex}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel={isFemaleScope ? 'daiyah' : 'dai'}
            />
          </div>
        ) : (
          /* TAB 2 ADMIN/SUPER ADMIN: RINCIAN INDIKATOR PER BULAN (KOLOM SERAGAM & TERKELOMPOK) */
          <div className="space-y-2">
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr
                    className="border-b text-[10px] uppercase tracking-wide"
                    style={{ backgroundColor: 'var(--bg-popover-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <th
                      className="py-2.5 px-2 w-11 text-center font-bold sticky left-0 z-20"
                      style={{ backgroundColor: 'var(--bg-popover-muted)' }}
                    >
                      No.
                    </th>
                    <th
                      onClick={() => toggleHeaderSort('nama', 'asc')}
                      className="py-2.5 px-3 font-bold sticky left-11 z-20 min-w-[185px] max-w-[220px] border-r cursor-pointer select-none"
                      style={{
                        backgroundColor: 'var(--bg-popover-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: headerSort?.key === 'nama' ? 'var(--accent-primary)' : undefined,
                      }}
                    >
                      <span className="inline-flex items-center gap-1">
                        Nama {isFemaleScope ? 'Daiyah' : 'Dai'}
                        <SortIndicatorIcon active={headerSort?.key === 'nama'} direction={headerSort?.dir || 'asc'} />
                      </span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_nilai', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[108px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_nilai' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Nilai &amp; <SortIndicatorIcon active={headerSort?.key === 'r_nilai'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-semibold opacity-75">Level</span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_berkantor', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[90px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_berkantor' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-end gap-1">Berkantor <SortIndicatorIcon active={headerSort?.key === 'r_berkantor'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">
                        {getTargetLabel('waktu_berkantor_jam', 'Jam')}
                      </span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_tarbiah', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[124px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_tarbiah' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Halakah Tarbiah <SortIndicatorIcon active={headerSort?.key === 'r_tarbiah'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">Hlk · Pst · Aktif</span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_quran', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[124px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_quran' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Halakah Qur&apos;an <SortIndicatorIcon active={headerSort?.key === 'r_quran'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">Hlk · Pst · Aktif</span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_khotbah', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[86px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_khotbah' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-end gap-1">Khotbah <SortIndicatorIcon active={headerSort?.key === 'r_khotbah'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">
                        {getTargetLabel('khotbah_jumat', 'Kali')}
                      </span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_dakwah', 'desc')} className="py-2.5 px-2.5 font-bold text-right w-[88px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_dakwah' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-end gap-1">Dakwah <SortIndicatorIcon active={headerSort?.key === 'r_dakwah'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">
                        {getTargetLabel('taklim_tablig', 'Kali')}
                      </span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_silat', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[104px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_silat' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Silaturahmi <SortIndicatorIcon active={headerSort?.key === 'r_silat'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">Int · Eks</span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_karya', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[96px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_karya' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Karya Ungg. <SortIndicatorIcon active={headerSort?.key === 'r_karya'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">Jumlah Item</span>
                    </th>
                    <th onClick={() => toggleHeaderSort('r_leave', 'desc')} className="py-2.5 px-2.5 font-bold text-center w-[84px] cursor-pointer select-none" style={{ color: headerSort?.key === 'r_leave' ? 'var(--accent-primary)' : undefined }}>
                      <span className="inline-flex items-center justify-center gap-1">Izin / Cuti <SortIndicatorIcon active={headerSort?.key === 'r_leave'} direction={headerSort?.dir || 'desc'} /></span>
                      <span className="block text-[9px] font-normal normal-case opacity-75">Bulan Ini</span>
                    </th>
                    <th className="py-2.5 px-2 font-bold text-center w-14">Detail</th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedRows.length === 0 ? (
                    <tr>
                      <td colSpan={12} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada data yang sesuai filter saat ini.
                      </td>
                    </tr>
                  ) : (
                    paginatedRows.map((row, idx) => {
                      const monthIdx = visibleMonths.findIndex((m) => m.label === activeRincianMonth);
                      const cell = monthIdx >= 0 ? row.cells[monthIdx] : null;
                      const ev = cell?.evalResult || null;
                      const rep = cell?.report || null;
                      const lvlColors = ev ? getLevelColorClasses(ev.level.color) : null;
                      const lvlIdx = ev ? scoringConfig.levels.findIndex((l) => l.id === ev.level.id) : -1;

                      const tarbiahScore =
                        getScoreByKey(ev, 'c1_halaqah') +
                        getScoreByKey(ev, 'c1_peserta') +
                        getScoreByKey(ev, 'c1_aktif');
                      const quranScore =
                        getScoreByKey(ev, 'c2_total_halaqah') +
                        getScoreByKey(ev, 'c2_total_peserta') +
                        getScoreByKey(ev, 'c2_total_aktif');
                      const silatScore =
                        getScoreByKey(ev, 'silaturahmi_internal_jml') +
                        getScoreByKey(ev, 'silaturahmi_eksternal_jml');
                      const karyaCodes = ev
                        ? ev.karyaUnggulanBreakdown
                            .filter((k) => k.jumlah > 0)
                            .map((k) => `${k.kode}:${k.jumlah}`)
                            .join(' ')
                        : '';

                      return (
                        <tr
                          key={row.daiId}
                          className="border-b"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td
                            className="py-2.5 px-2 text-center tabular-nums font-semibold sticky left-0 z-10 sticky-cell-zebra"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {startIndex + idx + 1}
                          </td>
                          <td
                            className="py-2.5 px-3 sticky left-11 z-10 sticky-cell-zebra border-r"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="font-bold truncate max-w-[195px]" style={{ color: 'var(--text-primary)' }} title={row.nama}>
                              {row.nama}
                            </div>
                            <div className="text-[10px] font-mono truncate max-w-[195px]" style={{ color: 'var(--text-muted)' }}>
                              {row.daiId} · {row.user.provinsiPenempatan || '-'}
                            </div>
                          </td>

                          {/* Nilai & Level */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums">
                            {ev && lvlColors ? (
                              <div className="flex flex-col items-center gap-0.5">
                                <span className="font-black text-xs" style={{ color: 'var(--accent-primary)' }}>
                                  {formatScoreId(ev.totalNilai)}
                                </span>
                                <span
                                  className="inline-flex rounded px-1.5 py-0.2 text-[9px] font-bold border"
                                  style={{
                                    backgroundColor: lvlColors.bg,
                                    color: lvlColors.text,
                                    borderColor: lvlColors.border,
                                  }}
                                >
                                  {shortenLevelLabel(ev.level.nama, Math.max(0, lvlIdx))}
                                </span>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Berkantor */}
                          <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.waktu_berkantor_jam)} Jam
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(getScoreByKey(ev, 'waktu_berkantor_jam'))})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Halakah Tarbiah (Gabungan Hlk · Pst · Aktif) */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.c1_halaqah)} · {toSafeNumber(rep.c1_peserta)} · {toSafeNumber(rep.c1_aktif)}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(tarbiahScore)})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Halakah Qur'an (Gabungan Hlk · Pst · Aktif) */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.c2_total_halaqah)} · {toSafeNumber(rep.c2_total_peserta)} · {toSafeNumber(rep.c2_total_aktif)}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(quranScore)})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Khotbah Jumat */}
                          <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.khotbah_jumat)}x
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(getScoreByKey(ev, 'khotbah_jumat'))})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Dakwah Umum */}
                          <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.taklim_tablig)}x
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(getScoreByKey(ev, 'taklim_tablig'))})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Silaturahmi (Gabungan Int · Eks) */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {rep && ev ? (
                              <div>
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {toSafeNumber(rep.silaturahmi_internal_jml)} · {toSafeNumber(rep.silaturahmi_eksternal_jml)}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--accent-primary)' }}>
                                  ({formatScoreId(silatScore)})
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Karya Unggulan (Item saja, tanpa Rp) */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {ev && ev.totalKaryaUnggulanItem > 0 ? (
                              <div>
                                <div className="font-bold text-amber-700 dark:text-amber-300">
                                  {ev.totalKaryaUnggulanItem} item
                                </div>
                                <div className="text-[9px]" style={{ color: 'var(--text-muted)' }}>
                                  {karyaCodes}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Perizinan / Cuti Bulan Ini */}
                          <td className="py-2.5 px-2.5 text-center tabular-nums whitespace-nowrap">
                            {cell && cell.leaveSummary.totalHariDisetujui > 0 ? (
                              <span className="inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                {cell.leaveSummary.totalHariDisetujui} hr
                              </span>
                            ) : cell && cell.leaveSummary.totalHariMenunggu > 0 ? (
                              <span className="inline-flex rounded-md px-1.5 py-0.5 text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                                {cell.leaveSummary.totalHariMenunggu} hr?
                              </span>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Detail */}
                          <td className="py-2.5 px-2 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailDaiId(row.daiId);
                                setDetailMonthIdx(monthIdx);
                              }}
                              className="inline-flex items-center justify-center h-7 w-7 rounded-lg border hover:opacity-80"
                              style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                              title="Lihat detail indikator & perizinan"
                            >
                              <Eye className="h-3.5 w-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={page}
              pageSize={pageSize}
              totalItems={totalItems}
              totalPages={totalPages}
              startIndex={startIndex}
              endIndex={endIndex}
              onPageChange={setPage}
              onPageSizeChange={setPageSize}
              itemLabel={isFemaleScope ? 'daiyah' : 'dai'}
            />
          </div>
        )}
      </div>

      {/* MODAL DETAIL NILAI & PERIZINAN PER DAI */}
      <AppModal
        open={Boolean(detailRow)}
        onClose={() => {
          setDetailDaiId(null);
          setDetailMonthIdx(-1);
        }}
        title={detailRow ? `Rincian Kinerja — ${detailRow.nama}` : 'Rincian Kinerja'}
        subtitle={detailRow ? `${detailRow.daiId} · ${detailRow.wilayah}` : undefined}
        maxWidthClass="max-w-3xl"
      >
        {detailRow && (
          <div className="space-y-4">
            {/* Pilih Bulan di Modal */}
            <div className="flex flex-wrap items-center gap-1.5">
              {detailRow.cells.map((c, idx) => {
                const isSelected = effectiveDetailCell?.monthLabel === c.monthLabel;
                return (
                  <button
                    key={c.monthLabel}
                    type="button"
                    onClick={() => setDetailMonthIdx(idx)}
                    className="px-2.5 py-1 rounded-lg text-xs font-bold border transition tabular-nums"
                    style={
                      isSelected
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-on-primary)',
                            borderColor: 'var(--accent-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-muted)',
                            color: c.evalResult ? 'var(--text-primary)' : 'var(--text-muted)',
                            borderColor: 'var(--border-subtle)',
                          }
                    }
                  >
                    {c.shortLabel}
                    {c.evalResult ? ` (${formatScoreId(c.evalResult.totalNilai)})` : ''}
                    {c.leaveSummary.totalHariDisetujui > 0 ? ` · ${c.leaveSummary.totalHariDisetujui}hr izin` : ''}
                  </button>
                );
              })}
            </div>

            {/* Ringkasan Perizinan & Cuti Bulan Terpilih */}
            {effectiveDetailCell && (
              <div
                className="rounded-xl p-3.5 border flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="space-y-0.5">
                  <div className="flex items-center gap-1.5 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    <CalendarOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400" />
                    Perizinan &amp; Cuti ({effectiveDetailCell.monthLabel})
                  </div>
                  {effectiveDetailCell.leaveSummary.approvedLeaves.length > 0 ? (
                    <div className="space-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {effectiveDetailCell.leaveSummary.approvedLeaves.map(({ leave, daysInMonth }) => (
                        <div key={leave.id}>
                          • <strong>{leave.jenisPengajuan}</strong> ({formatDateId(leave.tanggalMulai)} – {formatDateId(leave.tanggalSelesai)} · {daysInMonth} hr di bulan ini)
                        </div>
                      ))}
                    </div>
                  ) : (
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada perizinan/cuti disetujui pada bulan ini.
                    </div>
                  )}
                </div>
                <div className="text-right text-[11px] tabular-nums shrink-0">
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {effectiveDetailCell.leaveSummary.semesterBalance.semester.shortLabel}
                  </div>
                  <div style={{ color: 'var(--text-secondary)' }}>
                    Cuti: <strong>{effectiveDetailCell.leaveSummary.semesterBalance.cutiTerpakai}/{effectiveDetailCell.leaveSummary.semesterBalance.quotaCuti} hr</strong> · Sisa: <strong>{effectiveDetailCell.leaveSummary.semesterBalance.sisaCuti} hr</strong>
                    {effectiveDetailCell.leaveSummary.semesterBalance.hariIzin > 0 && (
                      <> · Izin: <strong className="text-amber-600 dark:text-amber-400">{effectiveDetailCell.leaveSummary.semesterBalance.hariIzin} hr</strong></>
                    )}
                  </div>
                </div>
              </div>
            )}

            {effectiveDetailCell?.evalResult ? (
              <>
                {/* Ringkasan Nilai & Level */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div
                    className="rounded-xl p-3.5 border"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Total Nilai Kinerja ({effectiveDetailCell.monthLabel})
                    </div>
                    <div className="mt-1 flex items-baseline gap-2">
                      <span className="text-2xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {formatScoreId(effectiveDetailCell.evalResult.totalNilai)}
                      </span>
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                        / 100
                      </span>
                    </div>
                  </div>

                  <div
                    className="rounded-xl p-3.5 border"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Level Kinerja
                    </div>
                    <div className="mt-1.5">
                      <span
                        className="inline-flex rounded-lg px-2.5 py-1 text-xs font-extrabold border"
                        style={{
                          backgroundColor: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).bg,
                          color: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).text,
                          borderColor: getLevelColorClasses(effectiveDetailCell.evalResult.level.color).border,
                        }}
                      >
                        {effectiveDetailCell.evalResult.level.nama}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Tabel Rincian Indikator Penilaian Kinerja */}
                <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-xs text-left border-collapse">
                    <thead>
                      <tr
                        className="border-b text-[11px]"
                        style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      >
                        <th className="py-2 px-2.5 w-10 text-center font-bold">No.</th>
                        <th className="py-2 px-3 font-bold">Indikator Kinerja</th>
                        <th className="py-2 px-2.5 font-bold text-right">Aktual</th>
                        <th className="py-2 px-2.5 font-bold text-right">Target</th>
                        <th className="py-2 px-2.5 font-bold text-right">Capaian</th>
                        <th className="py-2 px-2.5 font-bold text-right">Nilai</th>
                      </tr>
                    </thead>
                    <tbody>
                      {effectiveDetailCell.evalResult.indicatorBreakdown
                        .filter((b) => b.aktif)
                        .map((b, bIdx) => (
                          <tr key={String(b.key)} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                            <td className="py-2 px-2.5 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {bIdx + 1}
                            </td>
                            <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {b.label}
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums font-bold">
                              {b.aktual} {b.satuan}
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {b.target} {b.satuan}
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums">{b.capaianPct}%</td>
                            <td className="py-2 px-2.5 text-right tabular-nums font-black" style={{ color: 'var(--accent-primary)' }}>
                              {formatScoreId(b.skor)} / {formatScoreId(b.nilaiMaks)}
                            </td>
                          </tr>
                        ))}
                    </tbody>
                  </table>
                </div>

                {/* Bagian Karya Unggulan — Hanya Jumlah Capaian (Tanpa Rp/Kafalah) */}
                <div
                  className="rounded-xl p-3.5 border space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-muted)' }}
                >
                  <div className="flex items-center justify-between text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    <span>Capaian Karya Unggulan (Tidak Masuk Nilai 0–100)</span>
                    <span className="tabular-nums text-amber-700 dark:text-amber-300">
                      Total: {effectiveDetailCell.evalResult.totalKaryaUnggulanItem} item
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-xs">
                    {effectiveDetailCell.evalResult.karyaUnggulanBreakdown.map((k) => (
                      <div
                        key={k.key}
                        className="flex items-center justify-between rounded-lg px-2.5 py-1.5 border"
                        style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                      >
                        <span style={{ color: 'var(--text-secondary)' }}>
                          <strong>{k.kode}</strong> · {k.label}
                        </span>
                        <span className="font-bold tabular-nums" style={{ color: k.jumlah > 0 ? 'var(--accent-primary)' : 'var(--text-muted)' }}>
                          {k.jumlah} {k.satuan}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            ) : (
              <div className="py-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada laporan masuk pada bulan {effectiveDetailCell?.monthLabel || 'terpilih'}.
              </div>
            )}
          </div>
        )}
      </AppModal>
    </div>
  );
};
