import React, { useEffect, useMemo, useState } from 'react';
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
  Archive,
  Award,
  Banknote,
  BarChart3,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Coins,
  CreditCard,
  Download,
  Eye,
  EyeOff,
  HeartHandshake,
  Info,
  MapPin,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  ShieldAlert,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { sortProvinsiByCode } from '../services/wilayahService';
import {
  SortableHeader,
  TablePagination,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { NumericInput } from '../components/NumericInput';
import {
  PeriodRangeControlBar,
  type DisplayViewMode,
} from '../components/PeriodRangeControlBar';
import { SmartLoader } from '../components/SmartLoader';
import { KafalahTrendView } from './KafalahTrendView';
import type {
  AuthRole,
  HistoricalArchiveRecord,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganRule,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  PlacementHistoryItem,
  UserAccount,
} from '../types/sapadai';
import {
  buildHistoricalKafalahRow,
  resolveMonthsByRangePreset,
  type PeriodRangePreset,
} from '../utils/historicalArchiveHelpers';
import {
  formatDateId,
  formatNumberId,
  formatRupiah,
  roundToRibuan,
} from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';
import {
  buildLatestReportMaps,
  bulanLaporanToYearMonth,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import {
  formatRulePeriodLabel,
  formatYearMonthId,
  normalizeYearMonth,
  resolveDaiMonthKafalahRules,
} from '../utils/kafalahTanggunganHelpers';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';
import {
  formatScoreId,
  getLevelColorClasses,
  normalizeKinerjaScoringConfig,
} from '../utils/kinerjaScoring';
import { DEFAULT_SEMESTER_CUTI_QUOTA } from '../utils/leaveHelpers';

interface KafalahModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  kinerjaInit?: KinerjaInitData | null;
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  leaves: LeaveRequest[];
  placementHistory?: PlacementHistoryItem[];
  kafalahRecords?: KafalahRecord[];
  quotaCutiSemester?: number;
  isLoading: boolean;
  onRefresh?: () => Promise<void>;
  onNavigateToBobot?: () => void;
  onNavigateToSettings?: () => void;
  onNavigateToTanggungan?: () => void;
  disbursements?: KafalahPenyaluranItem[];
  historicalArchive?: HistoricalArchiveRecord[];
  onNavigateToPenyaluran?: () => void;
  onSaveKafalahCap?: (nextCapRp: number) => Promise<boolean>;
  onToggleShowRincianDai?: (nextShow: boolean) => Promise<boolean>;
  onOpenHistoricalImport?: () => void;
  onToast: (msg: string) => void;
}

type KafalahSortKey =
  | 'namaDai'
  | 'daiId'
  | 'nilaiKinerja'
  | 'kafalahPokok'
  | 'tunjanganKinerja'
  | 'bonusKud'
  | 'tunjanganAmanah'
  | 'tunjanganWilayah'
  | 'tunjanganKeluarga'
  | 'penambah'
  | 'pengurang'
  | 'potonganIzin'
  | 'totalKafalah'
  | 'tanggunganPihakLain'
  | 'tanggunganPersaudaraan'
  | 'tanggunganDpp';

type PersonalHistorySortKey =
  | 'monthYm'
  | 'nilaiKinerja'
  | 'kafalahPokok'
  | 'tunjanganKinerja'
  | 'bonusKud'
  | 'tunjanganLain'
  | 'potonganIzin'
  | 'totalKafalah'
  | 'tanggunganPihakLain'
  | 'tanggunganPersaudaraan'
  | 'tanggunganDpp'
  | 'kafalahDisalurkan'
  | 'kafalahBelumTersalurkan';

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

function formatTanggunganPihakLabel(rules: KafalahTanggunganRule[]): string {
  const labels = rules
    .map((r) => {
      const pihak = String(r.pihakPenanggung || '').trim();
      const ket = String(r.keterangan || '').trim();
      if (pihak && ket && !ket.toLowerCase().includes(pihak.toLowerCase())) {
        return `${pihak} (${ket})`;
      }
      return pihak || ket || 'Pihak Lain';
    })
    .filter(Boolean);
  return Array.from(new Set(labels)).join(', ');
}

function formatPersaudaraanWilayahLabel(rules: KafalahTanggunganRule[]): string {
  const labels = rules
    .map((r) => {
      const nama = String(r.persaudaraanNamaWilayah || '').trim();
      if (nama) return nama;
      const tingkat = String(r.persaudaraanTingkat || '').trim();
      const wil = String(r.persaudaraanKabupaten || r.persaudaraanProvinsi || '').trim();
      const combined = [tingkat, wil].filter(Boolean).join(' ');
      if (combined) return combined;
      return String(r.keterangan || '').trim() || 'DPW/DPD Persaudaraan';
    })
    .filter(Boolean);
  return Array.from(new Set(labels)).join(', ');
}

function renderReportStatusPill(row: DaiKafalahCalculationRow) {
  if (!row.hasReport) {
    return (
      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-slate-500/15 text-slate-600 dark:text-slate-300 whitespace-nowrap">
        Belum Lapor
      </span>
    );
  }
  if (row.verifikasiStatus === 'Diterima') {
    return (
      <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 whitespace-nowrap">
        <CheckCircle2 className="h-3 w-3 shrink-0" />
        Diterima
      </span>
    );
  }
  if (row.verifikasiStatus === 'Ditolak') {
    return (
      <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300 whitespace-nowrap">
        Revisi
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 whitespace-nowrap">
      Menunggu
    </span>
  );
}

export const KafalahModule: React.FC<KafalahModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  kinerjaInit,
  reports,
  verifikasiList,
  scoringConfig,
  tanggunganRules,
  leaves,
  placementHistory = [],
  kafalahRecords = [],
  disbursements = [],
  quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
  historicalArchive = [],
  isLoading,
  onRefresh,
  onOpenHistoricalImport,
  onNavigateToBobot,
  onNavigateToSettings,
  onNavigateToTanggungan,
  onNavigateToPenyaluran,
  onSaveKafalahCap,
  onToggleShowRincianDai,
  onToast,
}) => {
  const isPersonalRole = role === 'dai' || role === 'daiyah';
  const isSuperAdmin = role === 'super_admin';
  const normalizedConfig = useMemo(
    () => normalizeKinerjaScoringConfig(scoringConfig),
    [scoringConfig]
  );
  const activeCapRp = roundToRibuan(
    Math.max(0, Number(normalizedConfig.kafalahTariff.batasMaksimalKafalahRp ?? 3500000))
  );
  const showRincianToDai = Boolean(normalizedConfig.kafalahTariff.showRincianKafalahToDai);

  const [adminViewTab, setAdminViewTab] = useState<'rekap_bulanan' | 'tren_bulanan'>('rekap_bulanan');
  const [personalChartType, setPersonalChartType] = useState<'area' | 'bar'>('area');
  const [personalPeriodPreset, setPersonalPeriodPreset] = useState<PeriodRangePreset>('6m');
  const [personalCustomStartYm, setPersonalCustomStartYm] = useState<string>('');
  const [personalCustomEndYm, setPersonalCustomEndYm] = useState<string>('');
  const [personalViewMode, setPersonalViewMode] = useState<DisplayViewMode>('both');
  const [togglingRincian, setTogglingRincian] = useState(false);

  const reportMaps = useMemo(() => buildLatestReportMaps(reports), [reports]);

  // Peta Arsip Historis (hanya untuk pasangan Dai+Bulan yang belum ada di data aktif)
  const historicalByDaiYm = useMemo(() => {
    const map = new Map<string, HistoricalArchiveRecord>();
    (historicalArchive || []).forEach((rec) => {
      const daiKey = String(rec.daiId || '').trim().toUpperCase();
      const ym = String(rec.bulanYm || '').trim();
      if (!daiKey || !ym) return;
      const key = `${daiKey}::${ym}`;
      if (!reportMaps.byDaiAndYm.has(key)) {
        map.set(key, rec);
      }
    });
    return map;
  }, [historicalArchive, reportMaps]);

  // Daftar bulan tersedia HANYA untuk bulan yang benar-benar sudah memiliki data laporan / penyaluran
  const availableMonths = useMemo(() => {
    const ymSet = new Set<string>();
    reports.forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym) ymSet.add(ym);
    });
    kafalahRecords.forEach((rec) => {
      if (Number(rec.totalDiterima) > 0) {
        const ym = normalizeYearMonth(rec.periodeBulan);
        if (ym) ymSet.add(ym);
      }
    });
    disbursements.forEach((item) => {
      if (Number(item.nominal) > 0) {
        const ym = normalizeYearMonth(item.bulan);
        if (ym) ymSet.add(ym);
      }
    });
    (historicalArchive || []).forEach((rec) => {
      if (rec.bulanYm && /^\d{4}-\d{2}$/.test(rec.bulanYm)) ymSet.add(rec.bulanYm);
    });
    return Array.from(ymSet).sort((a, b) => b.localeCompare(a));
  }, [reports, kafalahRecords, disbursements, historicalArchive]);

  const availableMonthsAsc = useMemo(
    () => [...availableMonths].sort((a, b) => a.localeCompare(b)),
    [availableMonths]
  );

  // Khusus akun pribadi Dai/Daiyah: hanya tampilkan bulan yang benar-benar memiliki data bagi akun ini
  const personalAvailableMonths = useMemo(() => {
    if (!isPersonalRole) return availableMonths;
    const daiKey = String(currentUser.id || '').trim().toUpperCase();
    return availableMonths.filter((ym) => {
      if (reportMaps.byDaiAndYm.has(`${daiKey}::${ym}`)) return true;
      if (historicalByDaiYm.has(`${daiKey}::${ym}`)) return true;
      const hasDisbursement = kafalahRecords.some(
        (rec) =>
          String(rec.userId || '').trim().toUpperCase() === daiKey &&
          normalizeYearMonth(rec.periodeBulan) === ym &&
          Number(rec.totalDiterima) > 0
      );
      if (hasDisbursement) return true;
      const hasPenyaluran = disbursements.some(
        (item) =>
          String(item.daiId || '').trim().toUpperCase() === daiKey &&
          normalizeYearMonth(item.bulan) === ym &&
          Number(item.nominal) > 0
      );
      if (hasPenyaluran) return true;
      const rulesForMonth = resolveDaiMonthKafalahRules(currentUser.id, tanggunganRules, ym);
      if (rulesForMonth.khususRule && Number(rulesForMonth.khususRule.nominal) > 0) return true;
      return false;
    });
  }, [isPersonalRole, availableMonths, currentUser.id, reportMaps, historicalByDaiYm, kafalahRecords, disbursements, tanggunganRules]);

  const personalAvailableMonthsAsc = useMemo(
    () => [...personalAvailableMonths].sort((a, b) => a.localeCompare(b)),
    [personalAvailableMonths]
  );

  const activeMonthListDesc = isPersonalRole ? personalAvailableMonths : availableMonths;
  const activeMonthListAsc = isPersonalRole ? personalAvailableMonthsAsc : availableMonthsAsc;

  const defaultMonthYm = useMemo(() => {
    return activeMonthListDesc[0] || '';
  }, [activeMonthListDesc]);

  const [selectedYm, setSelectedYm] = useState<string>(defaultMonthYm);
  const [hasUserChangedMonth, setHasUserChangedMonth] = useState(false);

  useEffect(() => {
    if (activeMonthListDesc.length === 0) {
      if (selectedYm !== '') setSelectedYm('');
      return;
    }
    if (!activeMonthListDesc.includes(selectedYm)) {
      setSelectedYm(activeMonthListDesc[0]);
      setHasUserChangedMonth(false);
      return;
    }
    if (!hasUserChangedMonth && defaultMonthYm && selectedYm !== defaultMonthYm) {
      setSelectedYm(defaultMonthYm);
    }
  }, [activeMonthListDesc, defaultMonthYm, hasUserChangedMonth, selectedYm]);

  const handleChangeMonth = (nextYm: string) => {
    const norm = normalizeYearMonth(nextYm);
    if (!norm || !activeMonthListDesc.includes(norm)) return;
    setHasUserChangedMonth(true);
    setSelectedYm(norm);
  };

  const selectedMonthAscIndex = activeMonthListAsc.indexOf(selectedYm);
  const canStepPrevMonth = selectedMonthAscIndex > 0;
  const canStepNextMonth =
    selectedMonthAscIndex >= 0 && selectedMonthAscIndex < activeMonthListAsc.length - 1;

  const handleStepMonth = (delta: -1 | 1) => {
    if (selectedMonthAscIndex < 0) return;
    const nextIdx = selectedMonthAscIndex + delta;
    if (nextIdx >= 0 && nextIdx < activeMonthListAsc.length) {
      handleChangeMonth(activeMonthListAsc[nextIdx]);
    }
  };

  // Filter admin
  const [searchQuery, setSearchQuery] = useState('');
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [provinsiFilter, setProvinsiFilter] = useState<string>('ALL');
  const [terminFilter, setTerminFilter] = useState<string>('ALL');
  const [daiFilter, setDaiFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    | 'ALL'
    | 'SUDAH_LAPOR'
    | 'BELUM_LAPOR'
    | 'DITERIMA'
    | 'KHUSUS'
    | 'ADA_IZIN'
    | 'KENA_BATAS'
    | 'ADA_TANGGUNGAN'
  >('ALL');
  const [sortState, setSortState] = useState<{ key: KafalahSortKey; dir: SortDirection }>({
    key: 'totalKafalah',
    dir: 'desc',
  });
  const [personalSearch, setPersonalSearch] = useState('');
  const [personalStatusFilter, setPersonalStatusFilter] = useState<
    'ALL' | 'SUDAH_LAPOR' | 'ADA_IZIN' | 'KENA_BATAS'
  >('ALL');
  const [personalSort, setPersonalSort] = useState<{
    key: PersonalHistorySortKey;
    dir: SortDirection;
  }>({ key: 'monthYm', dir: 'desc' });

  const [detailRow, setDetailRow] = useState<DaiKafalahCalculationRow | null>(null);
  const [disbursementDetailRow, setDisbursementDetailRow] =
    useState<DaiKafalahCalculationRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Modal Pengaturan Batasan Maksimal Kafalah (untuk Admin & Super Admin)
  const [capModalOpen, setCapModalOpen] = useState(false);
  const [capDraftRp, setCapDraftRp] = useState<number>(activeCapRp);
  const [savingCap, setSavingCap] = useState(false);

  useEffect(() => {
    setCapDraftRp(activeCapRp);
  }, [activeCapRp]);

  // Peristilahan dinamis sesuai role & filter aktif
  const terms = useMemo(() => getGenderTerms(role, genderFilter), [role, genderFilter]);

  // Hitung daftar baris kafalah bulan terpilih (kosong jika belum ada bulan berdata)
  const allMonthRows = useMemo<DaiKafalahCalculationRow[]>(() => {
    if (!selectedYm) return [];
    if (isPersonalRole) {
      const daiKey = String(currentUser.id || '').trim().toUpperCase();
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${selectedYm}`) || null;
      const histRec = !rep ? historicalByDaiYm.get(`${daiKey}::${selectedYm}`) : undefined;
      if (histRec) {
        return [
          buildHistoricalKafalahRow({
            user: currentUser,
            record: histRec,
            scoringConfig: normalizedConfig,
          }),
        ];
      }
      return [
        computeDaiMonthlyKafalah({
          user: currentUser,
          monthYm: selectedYm,
          scoringConfig: normalizedConfig,
          tanggunganRules,
          verifikasiList,
          reportForMonth: rep,
          leaves,
          quotaCutiSemester,
          placementHistory,
          kafalahRecords,
          disbursements,
        }),
      ];
    }

    const candidates = scopedUsers.filter((u) => {
      if (u.role !== 'dai' && u.role !== 'daiyah') return false;
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF') return isAktif;
      if (statusKeaktifanFilter === 'NONAKTIF') return !isAktif;
      return true;
    });

    return candidates.map((user) => {
      const daiKey = String(user.id || '').trim().toUpperCase();
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${selectedYm}`) || null;
      const histRec = !rep ? historicalByDaiYm.get(`${daiKey}::${selectedYm}`) : undefined;
      if (histRec) {
        return buildHistoricalKafalahRow({
          user,
          record: histRec,
          scoringConfig: normalizedConfig,
        });
      }
      return computeDaiMonthlyKafalah({
        user,
        monthYm: selectedYm,
        scoringConfig: normalizedConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth: rep,
        leaves,
        quotaCutiSemester,
        placementHistory,
        kafalahRecords,
        disbursements,
      });
    });
  }, [
    isPersonalRole,
    currentUser,
    scopedUsers,
    statusKeaktifanFilter,
    selectedYm,
    normalizedConfig,
    tanggunganRules,
    verifikasiList,
    reportMaps,
    historicalByDaiYm,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
    disbursements,
  ]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    allMonthRows.forEach((r) => {
      if (r.provinsiPenempatan) set.add(r.provinsiPenempatan);
    });
    return sortProvinsiByCode(Array.from(set));
  }, [allMonthRows]);

  const terminOptions = useMemo(() => {
    const set = new Set<string>();
    allMonthRows.forEach((r) => {
      if (r.terminLabel) set.add(r.terminLabel);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id', { numeric: true }));
  }, [allMonthRows]);

  // Terapkan filter & sort
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allMonthRows.filter((row) => {
      if (isSuperAdmin && genderFilter !== 'ALL' && row.gender !== genderFilter) return false;
      if (daiFilter !== 'ALL' && row.daiId !== daiFilter) return false;
      if (provinsiFilter !== 'ALL' && row.provinsiPenempatan !== provinsiFilter) return false;
      if (terminFilter === 'TANPA_TERMIN' && row.terminLabel) return false;
      if (terminFilter !== 'ALL' && terminFilter !== 'TANPA_TERMIN' && row.terminLabel !== terminFilter) {
        return false;
      }
      if (statusFilter === 'SUDAH_LAPOR' && !row.hasReport) return false;
      if (statusFilter === 'BELUM_LAPOR' && row.hasReport) return false;
      if (statusFilter === 'DITERIMA' && row.verifikasiStatus !== 'Diterima') return false;
      if (statusFilter === 'KHUSUS' && !row.isKafalahKhusus) return false;
      if (statusFilter === 'ADA_IZIN' && row.potonganIzin <= 0) return false;
      if (statusFilter === 'KENA_BATAS' && !row.isTerkenaBatasMaksimal) return false;
      if (
        statusFilter === 'ADA_TANGGUNGAN' &&
        row.tanggunganPihakLain <= 0 &&
        row.tanggunganPersaudaraan <= 0
      ) {
        return false;
      }
      if (q) {
        const hay = `${row.namaDai} ${row.daiId} ${row.provinsiPenempatan} ${row.kabupatenPenempatan} ${row.amanahLabel} ${row.terminLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const factor = sortState.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortState.key === 'namaDai') {
        cmp = a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
      } else if (sortState.key === 'daiId') {
        cmp = (a.daiId || '').localeCompare(b.daiId || '', 'id', { numeric: true, sensitivity: 'base' });
      } else {
        cmp = a[sortState.key] - b[sortState.key];
      }
      if (cmp !== 0) return cmp * factor;
      return a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
    });

    return list;
  }, [
    allMonthRows,
    isSuperAdmin,
    genderFilter,
    daiFilter,
    provinsiFilter,
    terminFilter,
    statusFilter,
    searchQuery,
    sortState,
  ]);

  const adminPagination = useTablePagination(filteredRows, {
    defaultPageSize: 20,
    resetDeps: [
      selectedYm,
      searchQuery,
      statusKeaktifanFilter,
      genderFilter,
      daiFilter,
      provinsiFilter,
      terminFilter,
      statusFilter,
      sortState.key,
      sortState.dir,
    ],
  });

  const hasActiveAdminFilters =
    Boolean(searchQuery.trim()) ||
    statusKeaktifanFilter !== 'AKTIF' ||
    genderFilter !== 'ALL' ||
    daiFilter !== 'ALL' ||
    provinsiFilter !== 'ALL' ||
    terminFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  const resetAdminFilters = () => {
    setSearchQuery('');
    setStatusKeaktifanFilter('AKTIF');
    setGenderFilter('ALL');
    setDaiFilter('ALL');
    setProvinsiFilter('ALL');
    setTerminFilter('ALL');
    setStatusFilter('ALL');
  };

  // Rekap total seluruh baris terfilter
  const totals = useMemo(() => {
    let kafalahPokok = 0;
    let tunjanganKinerja = 0;
    let bonusKud = 0;
    let tunjanganAmanah = 0;
    let tunjanganWilayah = 0;
    let tunjanganKeluarga = 0;
    let penambah = 0;
    let pengurang = 0;
    let potonganIzin = 0;
    let totalKafalah = 0;
    let tanggunganPihakLain = 0;
    let tanggunganPersaudaraan = 0;
    let tanggunganDpp = 0;
    let reportedCount = 0;
    let khususCount = 0;
    let izinPotongCount = 0;
    let kenaBatasCount = 0;
    let selisihBatasTotal = 0;
    let sumNilai = 0;

    filteredRows.forEach((r) => {
      kafalahPokok += r.kafalahPokok;
      tunjanganKinerja += r.tunjanganKinerja;
      bonusKud += r.bonusKud;
      tunjanganAmanah += r.tunjanganAmanah;
      tunjanganWilayah += r.tunjanganWilayah;
      tunjanganKeluarga += r.tunjanganKeluarga;
      penambah += r.penambah;
      pengurang += r.pengurang;
      potonganIzin += r.potonganIzin;
      totalKafalah += r.totalKafalah;
      tanggunganPihakLain += r.tanggunganPihakLain;
      tanggunganPersaudaraan += r.tanggunganPersaudaraan;
      tanggunganDpp += r.tanggunganDpp;
      if (r.hasReport && !r.nilaiTersembunyiBelumVerifikasi) {
        reportedCount += 1;
        sumNilai += r.nilaiKinerja;
      }
      if (r.isKafalahKhusus) khususCount += 1;
      if (r.potonganIzin > 0) izinPotongCount += 1;
      if (r.isTerkenaBatasMaksimal) {
        kenaBatasCount += 1;
        selisihBatasTotal += r.selisihBatasMaksimal;
      }
    });

    const avgNilai = reportedCount > 0 ? sumNilai / reportedCount : 0;
    const totalTunjanganLain = tunjanganAmanah + tunjanganWilayah + tunjanganKeluarga;

    return {
      count: filteredRows.length,
      reportedCount,
      khususCount,
      izinPotongCount,
      kenaBatasCount,
      selisihBatasTotal,
      avgNilai,
      kafalahPokok,
      tunjanganKinerja,
      bonusKud,
      tunjanganAmanah,
      tunjanganWilayah,
      tunjanganKeluarga,
      totalTunjanganLain,
      penambah,
      pengurang,
      potonganIzin,
      totalKafalah,
      tanggunganPihakLain,
      tanggunganPersaudaraan,
      tanggunganDpp,
    };
  }, [filteredRows]);

  const personalFilteredMonthsAsc = useMemo(
    () =>
      resolveMonthsByRangePreset(
        personalAvailableMonthsAsc,
        personalPeriodPreset,
        personalCustomStartYm,
        personalCustomEndYm
      ),
    [personalAvailableMonthsAsc, personalPeriodPreset, personalCustomStartYm, personalCustomEndYm]
  );

  // Seluruh riwayat bulanan pribadi sesuai rentang filter (default 6 Bulan Terakhir, hanya bulan berdata)
  const personalAllMonthsAsc = useMemo(() => {
    if (!isPersonalRole || personalFilteredMonthsAsc.length === 0) return [];
    const daiKey = String(currentUser.id || '').trim().toUpperCase();
    return personalFilteredMonthsAsc.map((ym) => {
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
      const histRec = !rep ? historicalByDaiYm.get(`${daiKey}::${ym}`) : undefined;
      if (histRec) {
        return buildHistoricalKafalahRow({
          user: currentUser,
          record: histRec,
          scoringConfig: normalizedConfig,
        });
      }
      return computeDaiMonthlyKafalah({
        user: currentUser,
        monthYm: ym,
        scoringConfig: normalizedConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth: rep,
        leaves,
        quotaCutiSemester,
        placementHistory,
        kafalahRecords,
        disbursements,
      });
    });
  }, [
    isPersonalRole,
    currentUser,
    personalFilteredMonthsAsc,
    reportMaps,
    historicalByDaiYm,
    normalizedConfig,
    tanggunganRules,
    verifikasiList,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
    disbursements,
  ]);

  const personalChartData = useMemo(() => {
    return personalAllMonthsAsc.map((row) => ({
      ym: row.monthYm,
      shortLabel: formatShortYm(row.monthYm),
      fullLabel: row.monthLabel,
      totalKafalah: row.totalKafalah,
      tanggunganDpp: row.tanggunganDpp,
      disalurkan: row.kafalahDisalurkan,
      belumTersalurkan: row.kafalahBelumTersalurkan,
    }));
  }, [personalAllMonthsAsc]);

  // Riwayat bulanan khusus tampilan pribadi (terfilter & tersortir untuk tabel)
  const personalHistoryRows = useMemo(() => {
    if (!isPersonalRole) return [];
    const q = personalSearch.trim().toLowerCase();
    const rows = personalAllMonthsAsc.filter((row) => {
      if (personalStatusFilter === 'SUDAH_LAPOR' && !row.hasReport) return false;
      if (personalStatusFilter === 'ADA_IZIN' && row.potonganIzin <= 0) return false;
      if (personalStatusFilter === 'KENA_BATAS' && !row.isTerkenaBatasMaksimal) return false;
      if (q && !row.monthLabel.toLowerCase().includes(q) && !row.monthYm.includes(q)) {
        return false;
      }
      return true;
    });

    const factor = personalSort.dir === 'asc' ? 1 : -1;
    rows.sort((a, b) => {
      let cmp = 0;
      if (personalSort.key === 'monthYm') {
        cmp = a.monthYm.localeCompare(b.monthYm);
      } else if (personalSort.key === 'tunjanganLain') {
        cmp =
          a.tunjanganAmanah +
          a.tunjanganWilayah +
          a.tunjanganKeluarga -
          (b.tunjanganAmanah + b.tunjanganWilayah + b.tunjanganKeluarga);
      } else {
        cmp = a[personalSort.key] - b[personalSort.key];
      }
      return cmp * factor;
    });
    return rows;
  }, [
    isPersonalRole,
    personalAllMonthsAsc,
    personalSearch,
    personalStatusFilter,
    personalSort,
  ]);

  const personalPagination = useTablePagination(personalHistoryRows, {
    defaultPageSize: 12,
    resetDeps: [personalSearch, personalStatusFilter, personalSort.key, personalSort.dir],
  });

  const toggleSort = (key: KafalahSortKey) => {
    setSortState((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'namaDai' || key === 'daiId' ? 'asc' : 'desc' };
    });
  };

  const togglePersonalSort = (key: PersonalHistorySortKey) => {
    setPersonalSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: 'desc' };
    });
  };

  const handleRefresh = async () => {
    if (!onRefresh || refreshing) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  const handleExportExcel = () => {
    if (filteredRows.length === 0) {
      onToast('Tidak ada data kafalah untuk diekspor pada filter ini.');
      return;
    }
    const exportData = filteredRows.map((row, idx) => ({
      No: idx + 1,
      [`ID ${terms.dai}`]: row.daiId,
      'Nama Lengkap': row.namaDai,
      'L/P': row.gender,
      Provinsi: row.provinsiPenempatan || '-',
      'Kab/Kota': row.kabupatenPenempatan || '-',
      Amanah: row.amanahLabel || '-',
      'Jenis Kafalah': row.isKafalahKhusus ? 'Kafalah Khusus' : 'Reguler (Kinerja)',
      'Status Laporan': !row.hasReport
        ? 'Belum Lapor'
        : row.verifikasiStatus === 'Diterima'
          ? 'Diterima'
          : row.verifikasiStatus === 'Ditolak'
            ? 'Revisi'
            : 'Menunggu Verifikasi',
      'Nilai Kinerja': row.hasReport ? row.nilaiKinerja : 0,
      'Kafalah Pokok / Khusus (Rp)': row.isKafalahKhusus ? row.kafalahKhususNominal : row.kafalahPokok,
      'Tunjangan Kinerja (Rp)': row.tunjanganKinerja,
      'Bonus KUD (Rp)': row.bonusKud,
      'Tunjangan Amanah (Rp)': row.tunjanganAmanah,
      'Tunjangan Wilayah (Rp)': row.tunjanganWilayah,
      'Jml Istri': row.jumlahIstri,
      'Jml Anak': row.jumlahAnak,
      'Tunjangan Keluarga (Rp)': row.tunjanganKeluarga,
      'Penambah (Rp)': row.penambah,
      'Pengurang (Rp)': row.pengurang,
      'Subtotal Sebelum Batas (Rp)': row.kafalahSebelumBatas,
      'Batas Maksimal (Rp)': row.batasMaksimalKafalahRp > 0 ? row.batasMaksimalKafalahRp : 'Tanpa Batas',
      'Potongan Batas Maksimal (Rp)': row.selisihBatasMaksimal,
      'Subtotal Sebelum Izin (Rp)': row.kafalahSebelumIzin,
      'Izin Bulan Ini (Hari)': row.leaveDeduction.izinHariBulanIni,
      'Izin Memotong (Hari)': row.leaveDeduction.izinPotongHari,
      'Hari Efektif': `${row.leaveDeduction.hariKinerjaEfektif}/${row.leaveDeduction.daysInMonth}`,
      'Potongan Izin (Rp)': row.potonganIzin,
      'Total Kafalah (Rp)': row.totalKafalah,
      'Tanggungan DPW/DPD (Rp)': row.tanggunganPihakLain,
      'Persaudaraan DPW/DPD (Rp)': row.tanggunganPersaudaraan,
      'Ditanggung Lajnah Dai DPP (Rp)': row.tanggunganDpp,
      Termin: row.terminLabel || '-',
    }));

    const ws = XLSX.utils.json_to_sheet(exportData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Kafalah');
    XLSX.writeFile(wb, `Kafalah_${selectedYm}.xlsx`);
    onToast(`Rekap Kafalah ${formatYearMonthId(selectedYm)} berhasil diunduh.`);
  };

  const handleSaveCapModal = async () => {
    if (!onSaveKafalahCap || savingCap) return;
    setSavingCap(true);
    try {
      const cleanCap = roundToRibuan(Math.max(0, capDraftRp));
      const ok = await onSaveKafalahCap(cleanCap);
      if (ok) {
        setCapModalOpen(false);
        onToast(
          cleanCap > 0
            ? `Batasan maksimal kafalah berhasil diatur menjadi ${formatRupiah(cleanCap)}.`
            : 'Batasan maksimal kafalah dinonaktifkan (tanpa batas).'
        );
      }
    } finally {
      setSavingCap(false);
    }
  };

  const handleToggleRincianDai = async () => {
    if (!onToggleShowRincianDai || togglingRincian) return;
    const nextShow = !showRincianToDai;
    setTogglingRincian(true);
    try {
      const ok = await onToggleShowRincianDai(nextShow);
      if (ok) {
        onToast(
          nextShow
            ? 'Rincian komponen kafalah kini DITAMPILKAN di akun Dai & Daiyah.'
            : 'Rincian komponen kafalah kini DISEMBUNYIKAN di akun Dai & Daiyah (hanya tampil total, pembagian tanggungan & penyaluran).'
        );
      }
    } finally {
      setTogglingRincian(false);
    }
  };

  // ============================================================================
  // RENDER MODAL PENGATURAN BATAS MAKSIMAL KAFALAH
  // ============================================================================
  const renderCapModal = () => {
    if (!onSaveKafalahCap) return null;
    const previewCap = roundToRibuan(Math.max(0, capDraftRp));
    return (
      <AppModal
        open={capModalOpen}
        onClose={() => !savingCap && setCapModalOpen(false)}
        title="Atur Batasan Maksimal Kafalah"
        subtitle="Batas tertinggi nominal kafalah bulanan yang dapat diterima"
        maxWidthClass="max-w-md"
        footer={
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              disabled={savingCap}
              onClick={() => setCapModalOpen(false)}
              className="btn-secondary text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={savingCap}
              onClick={handleSaveCapModal}
              className="btn-primary text-xs"
            >
              {savingCap ? (
                <SmartLoader size="xs" inline tone="inherit" context="kafalah-save" />
              ) : (
                <Save className="h-3.5 w-3.5" />
              )}
              {savingCap ? 'Menyimpan...' : 'Simpan Batas'}
            </button>
          </div>
        }
      >
        <div className="space-y-4">
          <div
            className="rounded-xl border p-3.5 text-xs leading-relaxed"
            style={{
              borderColor: 'rgba(245,158,11,0.45)',
              backgroundColor: 'rgba(245,158,11,0.08)',
              color: 'var(--text-primary)',
            }}
          >
            Jika hasil perhitungan kafalah melebihi batas ini, nominal otomatis disesuaikan agar tidak melebihi batas maksimal.
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-extrabold block" style={{ color: 'var(--text-primary)' }}>
              Nominal Batas Maksimal (Rp)
            </label>
            <div className="flex items-center gap-2">
              <span className="text-sm font-extrabold" style={{ color: 'var(--text-muted)' }}>
                Rp
              </span>
              <NumericInput
                min={0}
                emptyFallback={0}
                formatThousands
                value={capDraftRp}
                onValueChange={setCapDraftRp}
                placeholder="3.500.000"
                className="input-field w-full py-2.5 px-3 text-base font-extrabold tabular-nums text-right"
              />
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 text-[11px]">
              <span style={{ color: 'var(--text-muted)' }}>
                {previewCap > 0
                  ? `Aktif: Maks ${formatRupiah(previewCap)} (bulat ribuan)`
                  : 'Isi 0 untuk menonaktifkan batas maksimal'}
              </span>
              <button
                type="button"
                onClick={() => setCapDraftRp(3500000)}
                className="font-bold text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
              >
                Gunakan Standar Rp 3.500.000
              </button>
            </div>
          </div>
        </div>
      </AppModal>
    );
  };

  // ============================================================================
  // RENDER DETAIL MODAL (TRANSPARANSI PERHITUNGAN LENGKAP)
  // ============================================================================
  const renderDetailModal = () => {
    if (!detailRow) return null;
    if (isPersonalRole && !showRincianToDai) return null;
    const tariff = normalizedConfig.kafalahTariff;
    const levelPalette = detailRow.evaluation
      ? getLevelColorClasses(detailRow.evaluation.level.color)
      : null;
    const ld = detailRow.leaveDeduction;

    return (
      <AppModal
        open={Boolean(detailRow)}
        onClose={() => setDetailRow(null)}
        title={`Rincian Kafalah · ${detailRow.namaDai}`}
        subtitle={`Periode ${detailRow.monthLabel} · ${detailRow.daiId}`}
        maxWidthClass="max-w-3xl"
        footer={
          <button type="button" onClick={() => setDetailRow(null)} className="btn-primary text-xs">
            Tutup Rincian
          </button>
        }
      >
        <div className="space-y-4">
          {/* Identitas & Ringkasan Atas */}
          <div
            className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div className="space-y-1 text-xs min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {detailRow.isKafalahKhusus && (
                  <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                    <Sparkles className="h-3 w-3" />
                    Kafalah Khusus
                  </span>
                )}
                {renderReportStatusPill(detailRow)}
                {detailRow.evaluation && levelPalette && !detailRow.isKafalahKhusus && (
                  <span
                    className="inline-flex rounded-full px-2.5 py-0.5 text-[10px] font-extrabold border"
                    style={{
                      backgroundColor: levelPalette.bg,
                      color: levelPalette.text,
                      borderColor: levelPalette.border,
                    }}
                  >
                    Nilai {formatScoreId(detailRow.nilaiKinerja)} · {detailRow.evaluation.level.nama}
                  </span>
                )}
                {detailRow.terminLabel && (
                  <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                    {detailRow.terminLabel}
                  </span>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                <span className="inline-flex items-center gap-1">
                  <MapPin className="h-3 w-3 opacity-70 shrink-0" />
                  {detailRow.provinsiPenempatan || 'Provinsi belum diisi'}
                  {detailRow.kabupatenPenempatan ? ` (${detailRow.kabupatenPenempatan})` : ''}
                  {detailRow.penempatanSource === 'riwayat_mutasi' && detailRow.penempatanEffectiveDate
                    ? ` · berlaku ${formatDateId(detailRow.penempatanEffectiveDate)}`
                    : ''}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3 w-3 opacity-70 shrink-0" />
                  {detailRow.amanahLabel || 'Belum ada amanah di laporan bulan ini'}
                </span>
                <span className="inline-flex items-center gap-1">
                  <Users className="h-3 w-3 opacity-70 shrink-0" />
                  {detailRow.gender === 'L' ? `${formatNumberId(detailRow.jumlahIstri)} Istri, ` : ''}
                  {formatNumberId(detailRow.jumlahAnak)} Anak
                </span>
              </div>
            </div>
            <div className="text-left sm:text-right shrink-0">
              <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Total Kafalah (Bulat Ribuan)
              </div>
              <div className="text-xl font-black tabular-nums text-teal-700 dark:text-teal-400">
                {formatRupiah(detailRow.totalKafalah)}
              </div>
            </div>
          </div>

          {detailRow.isHistoricalArchive && (
            <div className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-indigo-900 dark:text-indigo-200">
              <strong>Data Arsip Historis (Impor Excel):</strong> Nominal Total Kafalah sebesar{' '}
              <strong className="tabular-nums">{formatRupiah(detailRow.totalKafalah)}</strong>{' '}
              diambil langsung apa adanya dari catatan arsip historis (tidak memakai rumus pokok/tunjangan/tanggungan/penambah/pengurang sistem saat ini).
              Nilai &amp; Level Kinerja tetap dihitung otomatis dari capaian indikator arsip menggunakan rumus bobot aktif.
              {detailRow.historicalNote ? (
                <div className="mt-1 opacity-85">Catatan arsip: {detailRow.historicalNote}</div>
              ) : null}
            </div>
          )}

          {detailRow.isKafalahKhusus && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <strong>Mode Kafalah Khusus Aktif:</strong> Nominal dasar ditetapkan khusus sebesar{' '}
              <strong className="tabular-nums">{formatRupiah(detailRow.kafalahKhususNominal)}</strong>
              {detailRow.khususRule?.keterangan ? ` (${detailRow.khususRule.keterangan})` : ''}. Kafalah pokok
              dan tunjangan reguler diabaikan — namun tetap memperhitungkan <strong>Bonus KUD</strong>,{' '}
              <strong>Penambah</strong>, <strong>Pengurang</strong>, <strong>Batas Maksimal</strong>, dan{' '}
              <strong>Potongan Izin</strong>.
            </div>
          )}

          {/* Ringkasan Penambah, Pengurang, Potongan Izin & Pembagian Beban */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Kolom Kiri: Komponen Pembentuk Kafalah */}
            <div
              className="rounded-xl border p-3.5 space-y-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              <div className="flex items-center gap-1.5 text-xs font-extrabold text-emerald-700 dark:text-emerald-400">
                <PlusCircle className="h-4 w-4 shrink-0" />
                {detailRow.isKafalahKhusus ? 'Komponen Kafalah Khusus' : 'Faktor Penambah (7 Komponen)'}
              </div>
              <div className="space-y-1.5 text-xs">
                {detailRow.isKafalahKhusus ? (
                  <>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>1. Nominal Kafalah Khusus</span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.kafalahKhususNominal)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>2. Bonus KUD ({terms.kudFull})</span>
                      <span className="font-bold tabular-nums text-amber-700 dark:text-amber-300">
                        {formatRupiah(detailRow.bonusKud)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>3. Penambah Tambahan</span>
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(detailRow.penambah)}
                      </span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>1. Kafalah Pokok</span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.kafalahPokok)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        2. Tunjangan Kinerja ({formatScoreId(detailRow.nilaiKinerja)} × {formatRupiah(tariff.tunjanganKinerjaPerPoinRp)})
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.tunjanganKinerja)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>3. Bonus KUD</span>
                      <span className="font-bold tabular-nums text-amber-700 dark:text-amber-300">
                        {formatRupiah(detailRow.bonusKud)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        4. Tunjangan Amanah {detailRow.amanahLabel ? `(${detailRow.amanahLabel})` : ''}
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.tunjanganAmanah)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        5. Tunjangan Wilayah {detailRow.provinsiPenempatan ? `(${detailRow.provinsiPenempatan})` : ''}
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.tunjanganWilayah)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        6. Tunjangan Keluarga (
                        {detailRow.gender === 'L' ? `${formatNumberId(detailRow.jumlahIstri)} Istri, ` : ''}
                        {formatNumberId(detailRow.jumlahAnak)} Anak)
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.tunjanganKeluarga)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>7. Penambah Tambahan</span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.penambah)}</span>
                    </div>
                  </>
                )}

                <div
                  className="pt-2 mt-2 border-t flex justify-between font-extrabold"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span>Subtotal Penambah</span>
                  <span className="tabular-nums text-emerald-700 dark:text-emerald-400">
                    {formatRupiah(detailRow.totalPenambah)}
                  </span>
                </div>

                <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                  <span>Dikurangi: Pengurang</span>
                  <span className="tabular-nums">-{formatRupiah(detailRow.totalPengurang)}</span>
                </div>

                {detailRow.isTerkenaBatasMaksimal && (
                  <>
                    <div
                      className="pt-1.5 border-t flex justify-between font-bold"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span>Subtotal Sebelum Batas</span>
                      <span className="tabular-nums">{formatRupiah(detailRow.kafalahSebelumBatas)}</span>
                    </div>
                    <div className="flex justify-between text-amber-700 dark:text-amber-300 font-bold">
                      <span>
                        Batas Maksimal ({formatRupiah(detailRow.batasMaksimalKafalahRp)})
                      </span>
                      <span className="tabular-nums">-{formatRupiah(detailRow.selisihBatasMaksimal)}</span>
                    </div>
                  </>
                )}

                <div
                  className="pt-1.5 border-t flex justify-between font-extrabold"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span>
                    {detailRow.isTerkenaBatasMaksimal ? 'Subtotal Setelah Batas' : 'Subtotal Sebelum Izin'}
                  </span>
                  <span className="tabular-nums">{formatRupiah(detailRow.kafalahSebelumIzin)}</span>
                </div>

                {detailRow.potonganIzin > 0 && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                    <span>
                      Dikurangi: Potongan Izin ({formatNumberId(ld.izinPotongHari)}/{formatNumberId(ld.daysInMonth)} hari)
                    </span>
                    <span className="tabular-nums">-{formatRupiah(detailRow.potonganIzin)}</span>
                  </div>
                )}

                <div
                  className="pt-2 border-t flex justify-between font-black text-sm text-teal-700 dark:text-teal-400"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span>TOTAL KAFALAH</span>
                  <span className="tabular-nums">{formatRupiah(detailRow.totalKafalah)}</span>
                </div>
              </div>
            </div>

            {/* Kolom Kanan: Rincian Izin & Pembagian Beban Tanggungan */}
            <div className="space-y-3">
              {/* Pembagian Beban Tanggungan (DPW/DPD, Persaudaraan, & Lajnah Dai DPP) */}
              <div
                className="rounded-xl border p-3.5 space-y-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="font-extrabold flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                  <Building2 className="h-4 w-4 shrink-0" />
                  Pembagian Tanggungan &amp; Penyaluran
                </div>
                <div className="space-y-1.5">
                  <div className="flex justify-between gap-2">
                    <span style={{ color: 'var(--text-secondary)' }}>Total Kafalah</span>
                    <span className="font-bold tabular-nums">{formatRupiah(detailRow.totalKafalah)}</span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Tanggungan DPW / DPD / Pihak Lain
                      {detailRow.tanggunganRulesList.length > 0 &&
                        ` (${formatTanggunganPihakLabel(detailRow.tanggunganRulesList)})`}
                      {detailRow.isFullTanggungan && ' · Full 100%'}
                    </span>
                    <span className="font-bold tabular-nums text-indigo-700 dark:text-indigo-300 shrink-0">
                      -{formatRupiah(detailRow.tanggunganPihakLain)}
                    </span>
                  </div>
                  <div className="flex justify-between gap-2">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Tanggungan DPW/DPD Persaudaraan
                      {detailRow.persaudaraanRulesList.length > 0 &&
                        ` (${formatPersaudaraanWilayahLabel(detailRow.persaudaraanRulesList)})`}
                      {detailRow.isFullPersaudaraan && ' · Full 100%'}
                    </span>
                    <span className="font-bold tabular-nums text-sky-700 dark:text-sky-300 shrink-0">
                      -{formatRupiah(detailRow.tanggunganPersaudaraan)}
                    </span>
                  </div>
                  <div
                    className="pt-2 border-t flex justify-between font-black text-sm text-teal-700 dark:text-teal-400"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span>Total Tanggungan Lajnah Dai</span>
                    <span className="tabular-nums">{formatRupiah(detailRow.tanggunganDpp)}</span>
                  </div>
                  <div
                    className="pt-1.5 border-t grid grid-cols-2 gap-2 text-[11px]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="rounded-lg px-2 py-1.5 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300">
                      <div className="text-[10px] font-semibold opacity-80">Kafalah Disalurkan</div>
                      <div className="font-extrabold tabular-nums">{formatRupiah(detailRow.kafalahDisalurkan)}</div>
                    </div>
                    <div className="rounded-lg px-2 py-1.5 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                      <div className="text-[10px] font-semibold opacity-80">Sisa Belum Disalurkan</div>
                      <div className="font-extrabold tabular-nums">{formatRupiah(detailRow.kafalahBelumTersalurkan)}</div>
                    </div>
                  </div>
                  {detailRow.disbursementItems.length > 0 && (
                    <div
                      className="pt-2 border-t space-y-1.5"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                        Riwayat Penyaluran ({detailRow.disbursementItems.length})
                      </div>
                      {detailRow.disbursementItems.map((tx) => {
                        const isNeg = tx.nominal < 0;
                        return (
                          <div
                            key={tx.id}
                            className="rounded-lg border px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                            style={{
                              borderColor: isNeg ? 'rgba(244,63,94,0.4)' : 'var(--border-subtle)',
                              backgroundColor: isNeg ? 'rgba(244,63,94,0.06)' : 'var(--bg-surface-muted)',
                            }}
                          >
                            <div className="min-w-0">
                              <div className="font-semibold flex items-center gap-1.5 flex-wrap" style={{ color: 'var(--text-primary)' }}>
                                <span>
                                  {formatDateId(tx.tanggalPenyaluran)}
                                  {tx.rekeningBerkah ? ` · Rek ${tx.rekeningBerkah}` : ''}
                                </span>
                                {isNeg && (
                                  <span className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-rose-500/15 text-rose-700 dark:text-rose-300">
                                    Koreksi / Pengembalian
                                  </span>
                                )}
                              </div>
                              {tx.keterangan && (
                                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                                  {tx.keterangan}
                                </div>
                              )}
                            </div>
                            <span
                              className={`font-extrabold tabular-nums shrink-0 ${
                                isNeg
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {formatRupiah(tx.nominal)}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>

              {/* Rincian Izin & Cuti Semesteran */}
              <div
                className="rounded-xl border p-3.5 space-y-2 text-xs"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <CalendarOff className="h-4 w-4 text-rose-600 shrink-0" />
                  Perhitungan Izin &amp; Hak Cuti Semesteran
                </div>
                <div className="space-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  <div className="flex justify-between">
                    <span>Periode Semester</span>
                    <strong className="text-right">{ld.semester.shortLabel}</strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Jatah Cuti / Sisa Awal Bulan</span>
                    <strong className="tabular-nums">
                      {formatNumberId(ld.quotaCutiSemester)} hr / Sisa {formatNumberId(ld.sisaCutiAwalBulan)} hr
                    </strong>
                  </div>
                  <div className="flex justify-between">
                    <span>Total Izin Disetujui Bulan Ini</span>
                    <strong className="tabular-nums">{formatNumberId(ld.izinHariBulanIni)} hari</strong>
                  </div>
                  {ld.izinHariBulanIni > 0 && (
                    <>
                      <div className="flex justify-between">
                        <span>Diabaikan (Masuk Hak Cuti)</span>
                        <strong className="tabular-nums text-emerald-700 dark:text-emerald-400">
                          {formatNumberId(ld.izinTertutupCuti)} hari
                        </strong>
                      </div>
                      <div className="flex justify-between">
                        <span>Izin Berpengaruh pada Kafalah</span>
                        <strong className="tabular-nums text-rose-600 dark:text-rose-400">
                          {formatNumberId(ld.izinPotongHari)} hari
                        </strong>
                      </div>
                    </>
                  )}
                  <div className="flex justify-between">
                    <span>Hari Kinerja Efektif ({detailRow.monthLabel})</span>
                    <strong className="tabular-nums">
                      {formatNumberId(ld.hariKinerjaEfektif)} / {formatNumberId(ld.daysInMonth)} hari
                    </strong>
                  </div>

                  {ld.izinPotongHari > 0 && (
                    <div
                      className="mt-2 rounded-lg p-2 text-[11px] font-semibold tabular-nums"
                      style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}
                    >
                      Rumus: {formatRupiah(detailRow.kafalahSebelumIzin)} ÷ {formatNumberId(ld.daysInMonth)} × (
                      {formatNumberId(ld.daysInMonth)} − {formatNumberId(ld.izinPotongHari)}) ={' '}
                      <span className="text-teal-700 dark:text-teal-400 font-extrabold">
                        {formatRupiah(detailRow.totalKafalah)}
                      </span>
                    </div>
                  )}

                  {ld.approvedLeavesInMonth.length > 0 && (
                    <div className="pt-1.5 mt-1.5 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                      {ld.approvedLeavesInMonth.map(({ leave, daysInMonth }) => (
                        <div key={leave.id} className="flex justify-between gap-2 text-[10px]">
                          <span className="truncate">
                            {leave.jenisPengajuan} ({formatDateId(leave.tanggalMulai)} – {formatDateId(leave.tanggalSelesai)})
                          </span>
                          <span className="font-bold tabular-nums shrink-0">{formatNumberId(daysInMonth)} hr</span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Rincian Penambah & Pengurang (berlaku di mode Reguler maupun Khusus) */}
              {(detailRow.penambahRules.length > 0 || detailRow.pengurangRules.length > 0) && (
                  <div
                    className="rounded-xl border p-3.5 space-y-1.5 text-[11px]"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <div className="font-extrabold text-xs" style={{ color: 'var(--text-primary)' }}>
                      Rincian Penambah &amp; Pengurang Aktif
                    </div>
                    {detailRow.penambahRules.map((rule) => (
                      <div key={rule.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          + {rule.keterangan || 'Penambah'} ({formatRulePeriodLabel(rule)})
                        </span>
                        <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                          +{formatRupiah(rule.nominal)}
                        </span>
                      </div>
                    ))}
                    {detailRow.pengurangRules.map((rule) => (
                      <div key={rule.id} className="flex justify-between gap-2">
                        <span className="truncate">
                          − {rule.keterangan || 'Pengurang'} ({formatRulePeriodLabel(rule)})
                        </span>
                        <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400 shrink-0">
                          −{formatRupiah(rule.nominal)}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
            </div>
          </div>

          {/* Tabel Rincian Indikator Tunjangan Kinerja + Bonus KUD */}
          <div
            className="rounded-xl border p-3.5 space-y-2.5"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-1">
              <div className="text-xs font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <Calculator className="h-4 w-4 text-teal-600 shrink-0" />
                Rincian Indikator Kinerja &amp; Bonus KUD
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Capaian di atas target tetap tampil utuh, namun dihitung maks 100% target
              </span>
            </div>

            {!detailRow.evaluation ? (
              <div className="rounded-lg p-3 text-xs flex items-center gap-2 bg-amber-500/10 text-amber-800 dark:text-amber-300">
                <Info className="h-4 w-4 shrink-0" />
                Laporan kinerja bulan {detailRow.monthLabel} belum masuk, sehingga Tunjangan Kinerja dan Bonus KUD bernilai Rp 0.
              </div>
            ) : (
              <>
                {!detailRow.isKafalahKhusus && (
                  <div className="overflow-x-auto rounded-lg border" style={{ borderColor: 'var(--border-subtle)' }}>
                    <table className="w-full text-[11px] border-collapse">
                      <thead>
                        <tr
                          className="border-b font-extrabold uppercase"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          <th className="py-2 px-2.5 text-left">Indikator</th>
                          <th className="py-2 px-2.5 text-right">Capaian Laporan</th>
                          <th className="py-2 px-2.5 text-right">Target</th>
                          <th className="py-2 px-2.5 text-right">Dihitung Kafalah</th>
                          <th className="py-2 px-2.5 text-right">Nilai Maks</th>
                          <th className="py-2 px-2.5 text-right">Skor</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {detailRow.evaluation.indicatorBreakdown
                          .filter((b) => b.aktif)
                          .map((b) => (
                            <tr key={String(b.key)}>
                              <td className="py-1.5 px-2.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {b.label}
                              </td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums">
                                {formatNumberId(b.aktual)} {b.satuan}
                              </td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {formatNumberId(b.target)} {b.satuan}
                              </td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums font-bold">
                                {formatNumberId(b.aktualDihitung)} {b.satuan}
                                {b.isCapped && (
                                  <span className="ml-1 inline-flex rounded px-1 py-0.5 text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                    Maks Target
                                  </span>
                                )}
                              </td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {formatScoreId(b.nilaiMaks)}
                              </td>
                              <td className="py-1.5 px-2.5 text-right tabular-nums font-extrabold text-teal-700 dark:text-teal-400">
                                {formatScoreId(b.skor)}
                              </td>
                            </tr>
                          ))}
                      </tbody>
                      <tfoot className="sticky bottom-0 z-20">
                        <tr
                          className="border-t font-extrabold"
                          style={{
                            backgroundColor: 'var(--bg-popover-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <td className="py-2 px-2.5" colSpan={5}>
                            TUNJANGAN KINERJA ({formatScoreId(detailRow.nilaiKinerja)} ×{' '}
                            {formatRupiah(tariff.tunjanganKinerjaPerPoinRp)}, dibulatkan ribuan)
                          </td>
                          <td className="py-2 px-2.5 text-right tabular-nums text-teal-700 dark:text-teal-400">
                            {formatRupiah(detailRow.tunjanganKinerja)}
                          </td>
                        </tr>
                      </tfoot>
                    </table>
                  </div>
                )}

                {/* Bonus KUD */}
                <div className="pt-1 space-y-1.5">
                  <div className="text-xs font-extrabold flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                    <Coins className="h-3.5 w-3.5 shrink-0" />
                    Rincian Bonus KUD ({terms.kudFull} — 5 Poin)
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                    {detailRow.evaluation.karyaUnggulanBreakdown.map((ku) => (
                      <div
                        key={ku.key}
                        className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <span className="truncate">
                          <strong>{ku.kode}</strong> · {ku.label} ({formatNumberId(ku.jumlah)} × {formatRupiah(ku.nominalRp)})
                        </span>
                        <span className="font-extrabold tabular-nums shrink-0 text-amber-700 dark:text-amber-300">
                          {formatRupiah(ku.subtotalRp)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </>
            )}
          </div>
        </div>
      </AppModal>
    );
  };

  // ============================================================================
  // TAMPILAN PRIBADI UNTUK DAI / DAIYAH
  // ============================================================================
  if (isPersonalRole) {
    const myRow = allMonthRows[0];
    const myPihakLabel = myRow ? formatTanggunganPihakLabel(myRow.tanggunganRulesList) : '';
    const myPersaudaraanLabel = myRow
      ? formatPersaudaraanWilayahLabel(myRow.persaudaraanRulesList)
      : '';

    return (
      <div className="space-y-4">
        {/* Header Pribadi */}
        <div className="surface-card p-4 sm:p-5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <span
              className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Wallet className="h-5 w-5" />
            </span>
            <div className="min-w-0">
              <h1 className="text-lg sm:text-xl font-extrabold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
                Kafalah
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                {showRincianToDai
                  ? 'Ringkasan total kafalah, pembagian tanggungan, status penyaluran, dan rincian perhitungan bulanan Anda.'
                  : 'Ringkasan total kafalah bulanan, pembagian tanggungan, serta status penyaluran kafalah Anda.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {personalAvailableMonths.length > 0 && (
              <div className="inline-flex h-9 items-center rounded-xl border px-1" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  disabled={!canStepPrevMonth}
                  onClick={() => handleStepMonth(-1)}
                  className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label="Bulan sebelumnya"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
                <select
                  value={selectedYm}
                  onChange={(e) => handleChangeMonth(e.target.value)}
                  className="bg-transparent px-2 py-1 text-xs font-extrabold focus:outline-none cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {personalAvailableMonths.map((ym) => (
                    <option key={ym} value={ym}>
                      {formatYearMonthId(ym)}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  disabled={!canStepNextMonth}
                  onClick={() => handleStepMonth(1)}
                  className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                  aria-label="Bulan berikutnya"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              </div>
            )}
            {onRefresh && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing || isLoading}
                className="btn-secondary h-9 text-xs"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                Segarkan
              </button>
            )}
          </div>
        </div>

        {/* Empty state jika belum ada data kafalah pada akun ini */}
        {personalAvailableMonths.length === 0 && (
          <div className="surface-card p-8 text-center space-y-2">
            <div
              className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Wallet className="h-6 w-6" />
            </div>
            <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Belum Ada Data Kafalah
            </h2>
            <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Data kafalah hanya ditampilkan untuk periode bulan yang sudah memiliki laporan kinerja atau pencairan pada akun Anda.
            </p>
          </div>
        )}

        {/* Kartu Ringkasan Bulan Aktif (Total Kafalah, Tanggungan & Status Penyaluran) */}
        {myRow && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
            {/* Total Kafalah */}
            <div
              className="surface-card p-5 flex flex-col justify-between gap-4 border-2"
              style={{ borderColor: 'var(--accent-primary)' }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                    Total Kafalah · {myRow.monthLabel}
                  </span>
                  {renderReportStatusPill(myRow)}
                </div>
                <div className="text-3xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {myRow.nilaiTersembunyiBelumVerifikasi ? '—' : formatRupiah(myRow.totalKafalah)}
                </div>
                {myRow.nilaiTersembunyiBelumVerifikasi ? (
                  <div className="text-xs font-semibold text-amber-700 dark:text-amber-300">
                    Nilai kinerja &amp; kafalah akan tampil setelah laporan diverifikasi.
                  </div>
                ) : (
                  <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    {showRincianToDai && (
                      myRow.isKafalahKhusus ? (
                        <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                          Kafalah Khusus
                        </span>
                      ) : (
                        <span>
                          Nilai Kinerja: <strong className="tabular-nums">{formatScoreId(myRow.nilaiKinerja)}</strong>
                        </span>
                      )
                    )}
                    {myRow.terminLabel && (
                      <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                        {myRow.terminLabel}
                      </span>
                    )}
                  </div>
                )}
              </div>

              {showRincianToDai && !myRow.nilaiTersembunyiBelumVerifikasi && (
                <button
                  type="button"
                  onClick={() => setDetailRow(myRow)}
                  className="btn-primary text-xs w-full justify-center"
                >
                  <Eye className="h-3.5 w-3.5" />
                  Lihat Rincian Perhitungan
                </button>
              )}
            </div>

            {/* Pembagian Tanggungan + Status Penyaluran (Selalu Tampil) */}
            <div className="surface-card p-5 lg:col-span-2 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              {/* Pembagian Tanggungan */}
              <div className="space-y-2.5 flex flex-col justify-between">
                <div className="space-y-2.5">
                  <div className="font-extrabold flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                    <Building2 className="h-4 w-4 shrink-0" />
                    Pembagian Tanggungan Kafalah
                  </div>

                  {/* Tanggungan DPW/DPD/Pihak Lain */}
                  <div
                    className="rounded-xl border p-3 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Tanggungan DPW / DPD {myRow.isFullTanggungan ? '(Full 100%)' : ''}
                      </span>
                      <span className="font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300">
                        {formatRupiah(myRow.tanggunganPihakLain)}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Penanggung:{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {myPihakLabel || 'Tidak ada'}
                      </strong>
                    </div>
                  </div>

                  {/* Tanggungan DPW/DPD Persaudaraan */}
                  <div
                    className="rounded-xl border p-3 space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Tanggungan DPW / DPD Persaudaraan
                      </span>
                      <span className="font-extrabold tabular-nums text-sky-700 dark:text-sky-300">
                        {formatRupiah(myRow.tanggunganPersaudaraan)}
                      </span>
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Dari:{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {myPersaudaraanLabel || 'Tidak ada'}
                      </strong>
                    </div>
                  </div>
                </div>

                {/* Total Tanggungan Lajnah Dai (BOLD & Menonjol) */}
                <div
                  className="rounded-xl border-2 px-3.5 py-3 flex items-center justify-between gap-2"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  <span className="font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                    Total Tanggungan Lajnah Dai
                  </span>
                  <span className="font-black text-base sm:text-lg tabular-nums text-teal-700 dark:text-teal-400 shrink-0">
                    {formatRupiah(myRow.tanggunganDpp)}
                  </span>
                </div>
              </div>

              {/* Status Penyaluran Kafalah */}
              <div
                className="flex flex-col justify-between gap-3 border-t md:border-t-0 md:border-l pt-3 md:pt-0 md:pl-4"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <div className="font-extrabold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                      Status Penyaluran Kafalah
                    </div>
                    <span
                      className={`inline-flex items-center rounded-lg px-2 py-0.5 text-[11px] font-bold ${
                        myRow.statusPenyaluran === 'Lunas'
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : myRow.statusPenyaluran === 'Sebagian'
                            ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            : myRow.statusPenyaluran === 'Ditanggung Daerah'
                              ? 'bg-blue-500/15 text-blue-700 dark:text-blue-300'
                              : myRow.statusPenyaluran === 'Belum Disalurkan'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {myRow.statusPenyaluran}
                    </span>
                  </div>

                  <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-emerald-800 dark:text-emerald-300">
                      <span>Sudah Disalurkan</span>
                      <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
                    </div>
                    <div className="text-xl font-black tabular-nums text-emerald-700 dark:text-emerald-300">
                      {formatRupiah(myRow.kafalahDisalurkan)}
                    </div>
                    {myRow.disbursementItems.length > 0 && (
                      <div className="text-[11px] text-emerald-800/80 dark:text-emerald-200/80">
                        {myRow.disbursementItems.length}x penyaluran · terakhir{' '}
                        {formatDateId(myRow.disbursementItems[0].tanggalPenyaluran)}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3.5 space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[11px] font-bold text-amber-800 dark:text-amber-300">
                      <span>Sisa Belum Disalurkan</span>
                      <Clock className="h-3.5 w-3.5 shrink-0" />
                    </div>
                    <div className="text-xl font-black tabular-nums text-amber-800 dark:text-amber-300">
                      {formatRupiah(myRow.kafalahBelumTersalurkan)}
                    </div>
                  </div>
                </div>

                <div className="space-y-2">
                  <button
                    type="button"
                    onClick={() => setDisbursementDetailRow(myRow)}
                    className="btn-secondary w-full justify-center py-2 text-xs font-bold cursor-pointer"
                  >
                    <Banknote className="h-3.5 w-3.5 shrink-0" />
                    <span>
                      Rincian Penyaluran
                      {myRow.disbursementItems.length > 0 ? ` (${myRow.disbursementItems.length})` : ''}
                    </span>
                  </button>
                  <div className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                    Nominal penyaluran otomatis diperbarui saat pencairan kafalah periode{' '}
                    <strong style={{ color: 'var(--text-primary)' }}>{myRow.monthLabel}</strong> dicatat oleh Lajnah Dai.
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Rincian Komponen Penambah & Pengurang (HANYA Tampil Jika Diaktifkan oleh Admin/Super Admin) */}
        {myRow && showRincianToDai && (
          <div className="surface-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            <div className="space-y-2">
              <div className="font-extrabold text-emerald-700 dark:text-emerald-400 flex items-center gap-1.5">
                <PlusCircle className="h-4 w-4 shrink-0" />
                Komponen Penambah
              </div>
              <div className="space-y-1.5">
                {myRow.isKafalahKhusus ? (
                  <>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Kafalah Khusus</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.kafalahKhususNominal)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Bonus KUD</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.bonusKud)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Penambah</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.penambah)}</span>
                    </div>
                  </>
                ) : (
                  <>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Kafalah Pokok</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.kafalahPokok)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Tunjangan Kinerja</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.tunjanganKinerja)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Bonus KUD</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.bonusKud)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Tunjangan Amanah {myRow.amanahLabel ? `(${myRow.amanahLabel})` : ''}
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.tunjanganAmanah)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Tunjangan Wilayah {myRow.provinsiPenempatan ? `(${myRow.provinsiPenempatan})` : ''}
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.tunjanganWilayah)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Tunjangan Keluarga ({myRow.gender === 'L' ? `${formatNumberId(myRow.jumlahIstri)} Istri, ` : ''}
                        {formatNumberId(myRow.jumlahAnak)} Anak)
                      </span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.tunjanganKeluarga)}</span>
                    </div>
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Penambah</span>
                      <span className="font-bold tabular-nums">{formatRupiah(myRow.penambah)}</span>
                    </div>
                  </>
                )}
              </div>
            </div>

            <div
              className="flex flex-col justify-between space-y-3 border-t md:border-t-0 md:border-l pt-3 md:pt-0 md:pl-4"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="space-y-2">
                <div className="font-extrabold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                  <MinusCircle className="h-4 w-4 shrink-0" />
                  Komponen Pengurang
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>Pengurang</span>
                  <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {myRow.pengurang > 0 ? `-${formatRupiah(myRow.pengurang)}` : formatRupiah(0)}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Potongan Izin
                    {myRow.leaveDeduction.izinPotongHari > 0
                      ? ` (${formatNumberId(myRow.leaveDeduction.izinPotongHari)}/${formatNumberId(myRow.leaveDeduction.daysInMonth)} hr)`
                      : ''}
                  </span>
                  <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                    {myRow.potonganIzin > 0 ? `-${formatRupiah(myRow.potonganIzin)}` : formatRupiah(0)}
                  </span>
                </div>
              </div>

              <div
                className="rounded-xl p-3 space-y-1 text-[11px]"
                style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}
              >
                {myRow.isTerkenaBatasMaksimal && (
                  <div className="flex justify-between text-amber-700 dark:text-amber-300">
                    <span>Penyesuaian Batas Maks ({formatRupiah(myRow.batasMaksimalKafalahRp)})</span>
                    <strong className="tabular-nums">-{formatRupiah(myRow.selisihBatasMaksimal)}</strong>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Subtotal Sebelum Izin</span>
                  <strong className="tabular-nums">{formatRupiah(myRow.kafalahSebelumIzin)}</strong>
                </div>
                <div className="flex justify-between">
                  <span>Potongan Izin</span>
                  <strong className="tabular-nums text-rose-600 dark:text-rose-400">
                    -{formatRupiah(myRow.potonganIzin)}
                  </strong>
                </div>
                <div
                  className="flex justify-between pt-1 border-t font-extrabold text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <span>Total Kafalah</span>
                  <span className="tabular-nums text-teal-700 dark:text-teal-400">
                    {formatRupiah(myRow.totalKafalah)}
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Preset Rentang Periode (Default 6 Bulan Terakhir, Per Tahun, Semua) & Mode Grafik/Tabel */}
        {personalAvailableMonthsAsc.length > 0 && (
          <PeriodRangeControlBar
            availableMonthsAsc={personalAvailableMonthsAsc}
            preset={personalPeriodPreset}
            onChangePreset={setPersonalPeriodPreset}
            customStartYm={personalCustomStartYm}
            customEndYm={personalCustomEndYm}
            onChangeCustomStart={setPersonalCustomStartYm}
            onChangeCustomEnd={setPersonalCustomEndYm}
            viewMode={personalViewMode}
            onChangeViewMode={setPersonalViewMode}
          />
        )}

        {/* Grafik Tren Kafalah Bulanan (Pribadi) */}
        {personalChartData.length > 0 && personalViewMode !== 'table' && (
          <section className="surface-card p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
              <div>
                <h2 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <BarChart3 className="h-4 w-4 text-teal-600 shrink-0" />
                  Grafik Kafalah per Bulan
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Perkembangan Total Kafalah Anda dari bulan ke bulan.
                </p>
              </div>
              <div
                className="inline-flex h-8 items-center rounded-lg border p-0.5 text-[11px] font-bold self-start sm:self-auto"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <button
                  type="button"
                  onClick={() => setPersonalChartType('area')}
                  className={`h-full px-2.5 rounded-md transition cursor-pointer ${
                    personalChartType === 'area'
                      ? 'bg-teal-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Garis
                </button>
                <button
                  type="button"
                  onClick={() => setPersonalChartType('bar')}
                  className={`h-full px-2.5 rounded-md transition cursor-pointer ${
                    personalChartType === 'bar'
                      ? 'bg-teal-600 text-white'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  Batang
                </button>
              </div>
            </div>

            <div className="h-[220px] sm:h-[250px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                {personalChartType === 'area' ? (
                  <AreaChart data={personalChartData} margin={{ top: 10, right: 14, left: 4, bottom: 2 }}>
                    <defs>
                      <linearGradient id="personalKafalahGrad" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0d9488" stopOpacity={0.32} />
                        <stop offset="95%" stopColor="#0d9488" stopOpacity={0.02} />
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
                      width={58}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const d = payload[0].payload as (typeof personalChartData)[number];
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
                            <div className="flex justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Total Kafalah</span>
                              <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                                {formatRupiah(d.totalKafalah)}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Tangg. Lajnah Dai</span>
                              <strong className="tabular-nums">{formatRupiah(d.tanggunganDpp)}</strong>
                            </div>
                            <div className="flex justify-between gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              <span>Disalurkan</span>
                              <span className="tabular-nums text-emerald-600 font-bold">{formatRupiah(d.disalurkan)}</span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="totalKafalah"
                      stroke="#0d9488"
                      strokeWidth={2.5}
                      fill="url(#personalKafalahGrad)"
                      dot={{ r: 3.5, fill: '#0d9488', strokeWidth: 1.5, stroke: '#ffffff' }}
                      activeDot={{ r: 5.5, fill: '#0d9488' }}
                    />
                  </AreaChart>
                ) : (
                  <BarChart data={personalChartData} margin={{ top: 10, right: 14, left: 4, bottom: 2 }}>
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
                      width={58}
                    />
                    <Tooltip
                      content={({ active, payload }) => {
                        if (!active || !payload || !payload.length) return null;
                        const d = payload[0].payload as (typeof personalChartData)[number];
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
                            <div className="flex justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Total Kafalah</span>
                              <strong className="tabular-nums text-teal-700 dark:text-teal-400">
                                {formatRupiah(d.totalKafalah)}
                              </strong>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span style={{ color: 'var(--text-secondary)' }}>Tangg. Lajnah Dai</span>
                              <strong className="tabular-nums">{formatRupiah(d.tanggunganDpp)}</strong>
                            </div>
                            <div className="flex justify-between gap-4 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              <span>Disalurkan</span>
                              <span className="tabular-nums text-emerald-600 font-bold">{formatRupiah(d.disalurkan)}</span>
                            </div>
                          </div>
                        );
                      }}
                    />
                    <Bar dataKey="totalKafalah" fill="#0d9488" radius={[6, 6, 0, 0]} maxBarSize={44} />
                  </BarChart>
                )}
              </ResponsiveContainer>
            </div>
          </section>
        )}

        {/* Daftar Kafalah Bulanan — hanya tampil jika Dai/Daiyah memiliki bulan dengan data */}
        {personalAvailableMonths.length > 0 && personalViewMode !== 'chart' && (
        <section className="surface-card p-4 sm:p-5 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
            <h2 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Calendar className="h-4 w-4 text-teal-600 shrink-0" />
              Daftar Kafalah per Bulan
            </h2>
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative min-w-[170px] flex-1 sm:flex-initial">
                <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
                <input
                  type="text"
                  value={personalSearch}
                  onChange={(e) => setPersonalSearch(e.target.value)}
                  placeholder="Cari bulan / tahun..."
                  className="input-field !min-h-0 h-8 pl-8 pr-2.5 text-xs w-full"
                />
              </div>
              {showRincianToDai && (
                <div
                  className="inline-flex h-8 items-center rounded-lg border p-0.5 text-[11px] font-bold"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  {([
                    { key: 'ALL', label: 'Semua' },
                    { key: 'SUDAH_LAPOR', label: 'Ada Laporan' },
                    { key: 'ADA_IZIN', label: 'Izin' },
                    { key: 'KENA_BATAS', label: 'Kena Batas' },
                  ] as const).map((opt) => (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setPersonalStatusFilter(opt.key)}
                      className={`h-full px-2 rounded-md transition cursor-pointer whitespace-nowrap ${
                        personalStatusFilter === opt.key
                          ? 'bg-teal-600 text-white'
                          : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          </div>

          <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] font-extrabold uppercase"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <SortableHeader
                      label="Periode"
                      sortKey="monthYm"
                      activeKey={personalSort.key}
                      direction={personalSort.dir}
                      onToggle={togglePersonalSort}
                      className="py-2.5 px-3 min-w-[120px] sm:min-w-[130px] sticky left-0 z-30 border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                      style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                    />
                    {showRincianToDai && (
                      <>
                        <SortableHeader label="Nilai" sortKey="nilaiKinerja" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                        <SortableHeader label="Pokok / Khusus" sortKey="kafalahPokok" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                        <SortableHeader label="Tunj. Kinerja" sortKey="tunjanganKinerja" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                        <SortableHeader label="Bonus KUD" sortKey="bonusKud" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                        <SortableHeader label="Tunj. Lain" sortKey="tunjanganLain" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                        <SortableHeader label="Izin" sortKey="potonganIzin" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                      </>
                    )}
                    <SortableHeader label="Total Kafalah" sortKey="totalKafalah" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[120px]" />
                    <SortableHeader label="Tangg. DPW/DPD" sortKey="tanggunganPihakLain" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[140px]" />
                    <SortableHeader label="Persaudaraan" sortKey="tanggunganPersaudaraan" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[145px]" />
                    <SortableHeader label="Tangg. Lajnah Dai" sortKey="tanggunganDpp" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[138px]" />
                    <SortableHeader label="Disalurkan" sortKey="kafalahDisalurkan" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[116px]" />
                    <SortableHeader label="Sisa" sortKey="kafalahBelumTersalurkan" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3 min-w-[120px]" />
                    <th className="py-2.5 px-3 text-center whitespace-nowrap">Rincian</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {personalPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td
                        colSpan={showRincianToDai ? 14 : 8}
                        className="py-8 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Tidak ada riwayat kafalah yang cocok dengan filter.
                      </td>
                    </tr>
                  ) : (
                    personalPagination.paginatedItems.map((row) => {
                      const tunjLain = row.tunjanganAmanah + row.tunjanganWilayah + row.tunjanganKeluarga;
                      const pihakText = formatTanggunganPihakLabel(row.tanggunganRulesList);
                      const persaudaraanText = formatPersaudaraanWilayahLabel(row.persaudaraanRulesList);
                      return (
                        <tr key={row.monthYm} className={row.monthYm === selectedYm ? 'bg-teal-500/5' : ''}>
                          <td
                            className="py-2.5 px-3 font-bold whitespace-nowrap sticky left-0 z-10 sticky-cell-zebra border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <button
                              type="button"
                              onClick={() => handleChangeMonth(row.monthYm)}
                              className="text-left hover:underline cursor-pointer"
                            >
                              {row.monthLabel}
                            </button>
                          </td>
                          {showRincianToDai && (
                            <>
                              <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                                {row.nilaiTersembunyiBelumVerifikasi
                                  ? '—'
                                  : row.isKafalahKhusus
                                    ? 'Khusus'
                                    : row.hasReport
                                      ? formatScoreId(row.nilaiKinerja)
                                      : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums">
                                {row.nilaiTersembunyiBelumVerifikasi
                                  ? '—'
                                  : formatRupiah(row.isKafalahKhusus ? row.kafalahKhususNominal : row.kafalahPokok)}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums">
                                {row.tunjanganKinerja > 0 ? formatRupiah(row.tunjanganKinerja) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-amber-700 dark:text-amber-300 font-semibold">
                                {row.bonusKud > 0 ? formatRupiah(row.bonusKud) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums">
                                {tunjLain > 0 ? formatRupiah(tunjLain) : '—'}
                              </td>
                              <td className="py-2.5 px-3 text-right tabular-nums text-rose-600 dark:text-rose-400">
                                {row.potonganIzin > 0 ? `-${formatRupiah(row.potonganIzin)}` : '—'}
                              </td>
                            </>
                          )}
                          <td className="py-2.5 px-3 text-right tabular-nums font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            {row.nilaiTersembunyiBelumVerifikasi ? (
                              <span className="inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                Belum Diverifikasi
                              </span>
                            ) : (
                              <>
                                <div>{formatRupiah(row.totalKafalah)}</div>
                                {showRincianToDai && row.isTerkenaBatasMaksimal && (
                                  <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                                    Kena Batas
                                  </span>
                                )}
                              </>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            <div className="font-semibold text-indigo-700 dark:text-indigo-300">
                              {row.tanggunganPihakLain > 0 ? formatRupiah(row.tanggunganPihakLain) : '—'}
                            </div>
                            {row.isFullTanggungan && (
                              <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mt-0.5">
                                Full 100%
                              </span>
                            )}
                            {!row.nilaiTersembunyiBelumVerifikasi && pihakText && (
                              <div className="text-[10px] truncate max-w-[160px] ml-auto" style={{ color: 'var(--text-muted)' }}>
                                {pihakText}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums">
                            <div className="font-semibold text-sky-700 dark:text-sky-300">
                              {row.tanggunganPersaudaraan > 0 ? formatRupiah(row.tanggunganPersaudaraan) : '—'}
                            </div>
                            {row.isFullPersaudaraan && (
                              <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-sky-500/15 text-sky-700 dark:text-sky-300 mt-0.5">
                                Full 100%
                              </span>
                            )}
                            {!row.nilaiTersembunyiBelumVerifikasi && persaudaraanText && (
                              <div className="text-[10px] truncate max-w-[165px] ml-auto" style={{ color: 'var(--text-muted)' }}>
                                {persaudaraanText}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-black text-teal-700 dark:text-teal-400">
                            {row.nilaiTersembunyiBelumVerifikasi ? '—' : formatRupiah(row.tanggunganDpp)}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                            {row.disbursementItems.length > 0 || row.kafalahDisalurkan !== 0
                              ? formatRupiah(row.kafalahDisalurkan)
                              : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                            {row.kafalahBelumTersalurkan > 0 ? formatRupiah(row.kafalahBelumTersalurkan) : '—'}
                          </td>
                          <td className="py-2.5 px-3 text-center whitespace-nowrap">
                            <div className="inline-flex items-center justify-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDisbursementDetailRow(row)}
                                className="btn-secondary text-[11px] py-1 px-2 cursor-pointer"
                                title="Lihat rincian penyaluran kafalah bulan ini"
                              >
                                <Banknote className="h-3.5 w-3.5 shrink-0" />
                                <span>
                                  Penyaluran
                                  {row.disbursementItems.length > 0
                                    ? ` (${row.disbursementItems.length})`
                                    : ''}
                                </span>
                              </button>
                              {showRincianToDai && !row.nilaiTersembunyiBelumVerifikasi && (
                                <button
                                  type="button"
                                  onClick={() => setDetailRow(row)}
                                  className="btn-secondary text-[11px] py-1 px-2 cursor-pointer"
                                >
                                  <Eye className="h-3.5 w-3.5 shrink-0" />
                                  <span>Detail</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={personalPagination.page}
              totalPages={personalPagination.totalPages}
              pageSize={personalPagination.pageSize}
              totalItems={personalPagination.totalItems}
              startIndex={personalPagination.startIndex}
              endIndex={personalPagination.endIndex}
              onPageChange={personalPagination.setPage}
              onPageSizeChange={personalPagination.setPageSize}
              itemLabel="periode"
            />
          </div>
        </section>
        )}

        {renderDetailModal()}
        <AppModal
          open={Boolean(disbursementDetailRow)}
          onClose={() => setDisbursementDetailRow(null)}
          title={
            disbursementDetailRow
              ? `Rincian Penyaluran Kafalah · ${disbursementDetailRow.monthLabel}`
              : 'Rincian Penyaluran Kafalah'
          }
          subtitle={
            disbursementDetailRow
              ? `${disbursementDetailRow.namaDai} (${disbursementDetailRow.daiId}) · Status: ${disbursementDetailRow.statusPenyaluran}`
              : ''
          }
          maxWidthClass="max-w-xl"
          footer={
            <button
              type="button"
              onClick={() => setDisbursementDetailRow(null)}
              className="btn-primary text-xs px-4 py-2 cursor-pointer"
            >
              Tutup
            </button>
          }
        >
          {disbursementDetailRow && (
            <div className="space-y-4 text-xs">
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
                <div
                  className="rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Total Kafalah
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                    {disbursementDetailRow.nilaiTersembunyiBelumVerifikasi
                      ? 'Menunggu Verifikasi'
                      : formatRupiah(disbursementDetailRow.totalKafalah)}
                  </div>
                </div>
                <div
                  className="rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Tanggungan DPW/DPD
                  </div>
                  <div className="text-sm font-bold tabular-nums mt-0.5 text-indigo-700 dark:text-indigo-300">
                    {formatRupiah(disbursementDetailRow.tanggunganPihakLain)}
                  </div>
                </div>
                <div
                  className="rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Tanggungan Persaudaraan
                  </div>
                  <div className="text-sm font-bold tabular-nums mt-0.5 text-sky-700 dark:text-sky-300">
                    {formatRupiah(disbursementDetailRow.tanggunganPersaudaraan)}
                  </div>
                </div>
                <div
                  className="rounded-xl border p-3"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                  }}
                >
                  <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                    Tanggungan Lajnah Dai
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5 text-teal-700 dark:text-teal-300">
                    {formatRupiah(disbursementDetailRow.tanggunganDpp)}
                  </div>
                </div>
                <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-3">
                  <div className="text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                    Sudah Disalurkan
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5 text-emerald-700 dark:text-emerald-300">
                    {formatRupiah(disbursementDetailRow.kafalahDisalurkan)}
                  </div>
                </div>
                <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 p-3">
                  <div className="text-[10px] font-semibold text-amber-800 dark:text-amber-300">
                    Sisa Belum Disalurkan
                  </div>
                  <div className="text-sm font-extrabold tabular-nums mt-0.5 text-amber-800 dark:text-amber-300">
                    {formatRupiah(disbursementDetailRow.kafalahBelumTersalurkan)}
                  </div>
                </div>
              </div>

              <div className="space-y-2">
                <div className="font-bold flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
                  <span>Daftar Penyaluran ({disbursementDetailRow.disbursementItems.length})</span>
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Periode {disbursementDetailRow.monthLabel}
                  </span>
                </div>

                {disbursementDetailRow.disbursementItems.length === 0 ? (
                  <div
                    className="rounded-xl border border-dashed p-6 text-center space-y-1"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    <Banknote className="h-7 w-7 mx-auto opacity-35" />
                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Belum ada catatan penyaluran pada periode ini
                    </p>
                    <p className="text-[11px]">
                      Rincian tanggal, rekening Berkah, nominal, dan keterangan akan muncul otomatis setelah penyaluran dicatat.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-2">
                    {disbursementDetailRow.disbursementItems.map((tx, idx) => {
                      const isNeg = tx.nominal < 0;
                      return (
                        <div
                          key={tx.id}
                          className="rounded-xl border p-3.5 space-y-1.5"
                          style={{
                            borderColor: isNeg ? 'rgba(244,63,94,0.45)' : 'var(--border-subtle)',
                            backgroundColor: isNeg ? 'rgba(244,63,94,0.05)' : 'var(--bg-surface)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <div className="flex items-center gap-2 flex-wrap">
                              <span
                                className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-bold tabular-nums"
                                style={{
                                  backgroundColor: isNeg ? 'rgba(244,63,94,0.14)' : 'var(--accent-soft)',
                                  color: isNeg ? '#be123c' : 'var(--accent-primary)',
                                }}
                              >
                                {idx + 1}
                              </span>
                              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {formatDateId(tx.tanggalPenyaluran)}
                              </span>
                              {isNeg && (
                                <span className="inline-flex items-center rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:text-rose-300">
                                  Koreksi / Pengembalian
                                </span>
                              )}
                            </div>
                            <span
                              className={`text-sm font-black tabular-nums ${
                                isNeg
                                  ? 'text-rose-700 dark:text-rose-300'
                                  : 'text-emerald-700 dark:text-emerald-300'
                              }`}
                            >
                              {formatRupiah(tx.nominal)}
                            </span>
                          </div>
                          {tx.rekeningBerkah && (
                            <div
                              className="inline-flex items-center gap-1.5 text-[11px] font-mono-code"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              <CreditCard className="h-3.5 w-3.5 text-emerald-600 shrink-0" />
                              <span>Rek. Berkah: {tx.rekeningBerkah}</span>
                            </div>
                          )}
                          {tx.keterangan && (
                            <div className="text-[11px]" style={{ color: 'var(--text-primary)' }}>
                              {tx.keterangan}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}
        </AppModal>
      </div>
    );
  }

  // ============================================================================
  // TAMPILAN ADMIN, ADMIN MUSLIMAH & SUPER ADMIN
  // ============================================================================
  return (
    <div className="space-y-4">
      {/* Header & Aksi Utama — Rapi tanpa meluber */}
      <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <Wallet className="h-4.5 w-4.5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Kafalah
            </h1>
            <p className="text-xs leading-snug" style={{ color: 'var(--text-muted)' }}>
              Rekap bulanan nilai kinerja, tunjangan, izin/cuti, dan pembagian tanggungan.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {adminViewTab === 'rekap_bulanan' && availableMonths.length > 0 && (
            <div
              className="inline-flex h-9 items-center rounded-xl border px-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <button
                type="button"
                disabled={!canStepPrevMonth}
                onClick={() => handleStepMonth(-1)}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <select
                value={selectedYm}
                onChange={(e) => handleChangeMonth(e.target.value)}
                className="bg-transparent px-1.5 py-1 text-xs font-extrabold focus:outline-none cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatYearMonthId(ym)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={!canStepNextMonth}
                onClick={() => handleStepMonth(1)}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || isLoading}
              className="btn-secondary h-9 px-3 text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          )}

          {adminViewTab === 'rekap_bulanan' && (
            <button type="button" onClick={handleExportExcel} className="btn-secondary h-9 px-3 text-xs">
              <Download className="h-3.5 w-3.5" />
              Excel
            </button>
          )}

          {role === 'super_admin' && onOpenHistoricalImport && (
            <button
              type="button"
              onClick={onOpenHistoricalImport}
              className="btn-secondary h-9 px-3 text-xs cursor-pointer"
              title="Impor Arsip Historis Kinerja & Kafalah 2023-2025 via Excel"
            >
              <Archive className="h-3.5 w-3.5" />
              Arsip 2023–2025
              {historicalArchive && historicalArchive.length > 0 && (
                <span
                  className="ml-0.5 rounded px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  {historicalArchive.length}
                </span>
              )}
            </button>
          )}

          {onNavigateToPenyaluran && (
            <button
              type="button"
              onClick={onNavigateToPenyaluran}
              className="btn-secondary h-9 px-3 text-xs cursor-pointer"
              title="Buka menu Penyaluran Kafalah untuk mencatat atau mengimpor penyaluran"
            >
              <Banknote className="h-3.5 w-3.5" />
              Penyaluran
            </button>
          )}

          {isSuperAdmin && (onNavigateToSettings || onNavigateToBobot) && (
            <button
              type="button"
              onClick={onNavigateToSettings || onNavigateToBobot}
              className="btn-primary h-9 px-3 text-xs"
              title="Buka menu Pengaturan terpusat (Rincian Dai, Wajib Verifikasi, Batas Maks & Tarif)"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Pengaturan
            </button>
          )}
        </div>
      </div>

      {/* Info ringkas aturan aktif */}
      <div className="flex flex-wrap items-center gap-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
        <span
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          {showRincianToDai ? <Eye className="h-3 w-3 text-teal-600" /> : <EyeOff className="h-3 w-3 opacity-70" />}
          Rincian {terms.dai}: <strong>{showRincianToDai ? 'Tampil' : 'Sembunyi'}</strong>
        </span>
        <span
          className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 font-semibold tabular-nums"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <ShieldAlert className="h-3 w-3 text-amber-600" />
          Batas Maks: <strong>{activeCapRp > 0 ? formatRupiah(activeCapRp) : 'Tanpa Batas'}</strong>
        </span>
        {Boolean(normalizedConfig.kafalahTariff.requireVerifiedForNilaiAndKafalah) && (
          <span className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/35 bg-amber-500/10 px-2.5 py-1 font-semibold text-amber-800 dark:text-amber-300">
            <CheckCircle2 className="h-3 w-3" />
            Wajib Verifikasi Laporan Aktif
          </span>
        )}
      </div>

      {/* Tab Switcher: Rekap Bulanan vs Daftar & Grafik per Bulan */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex h-9 items-center rounded-xl border p-1 text-xs font-extrabold"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <button
            type="button"
            onClick={() => setAdminViewTab('rekap_bulanan')}
            className="inline-flex h-full items-center gap-1.5 px-3.5 rounded-lg transition cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: adminViewTab === 'rekap_bulanan' ? 'var(--accent-primary)' : 'transparent',
              color:
                adminViewTab === 'rekap_bulanan'
                  ? 'var(--accent-on-primary, #ffffff)'
                  : 'var(--text-secondary)',
            }}
          >
            <Calendar className="h-3.5 w-3.5 shrink-0" />
            Rekap Bulanan
          </button>
          <button
            type="button"
            onClick={() => setAdminViewTab('tren_bulanan')}
            className="inline-flex h-full items-center gap-1.5 px-3.5 rounded-lg transition cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: adminViewTab === 'tren_bulanan' ? 'var(--accent-primary)' : 'transparent',
              color:
                adminViewTab === 'tren_bulanan'
                  ? 'var(--accent-on-primary, #ffffff)'
                  : 'var(--text-secondary)',
            }}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            Daftar &amp; Grafik per Bulan
          </button>
        </div>

        <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
          {adminViewTab === 'rekap_bulanan'
            ? `Periode aktif: ${formatYearMonthId(selectedYm)}`
            : `Rentang tersedia: ${formatNumberId(availableMonthsAsc.length)} bulan`}
        </div>
      </div>

      {adminViewTab === 'tren_bulanan' ? (
        <KafalahTrendView
          role={role}
          scopedUsers={scopedUsers}
          availableMonthsAsc={availableMonthsAsc}
          reportMaps={reportMaps}
          scoringConfig={normalizedConfig}
          tanggunganRules={tanggunganRules}
          verifikasiList={verifikasiList}
          leaves={leaves}
          placementHistory={placementHistory}
          kafalahRecords={kafalahRecords}
          quotaCutiSemester={quotaCutiSemester}
          historicalByDaiYm={historicalByDaiYm}
          onSelectDetailRow={(row) => setDetailRow(row)}
          onToast={onToast}
        />
      ) : (
        <>
      {/* 4 Kartu Rekap KPI Utama (Tetap di atas, tidak ikut terscroll bersama tabel) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-2.5">
        {/* Card 1: Ditanggung Lajnah Dai DPP (Prioritas Utama) */}
        <div
          className="surface-card p-3.5 space-y-1 border-2 min-w-0"
          style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
            <span className="truncate">Ditanggung Lajnah Dai DPP</span>
            <Building2 className="h-4 w-4 shrink-0" />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums truncate" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(totals.tanggunganDpp)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            Total <strong>{formatRupiah(totals.totalKafalah)}</strong> · {formatNumberId(totals.count)} {terms.dai}
          </div>
        </div>

        {/* Card 2: Total Tanggungan Pihak Lain & Persaudaraan */}
        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Tanggungan DPW/DPD &amp; Persaudaraan</span>
            {onNavigateToTanggungan ? (
              <button
                type="button"
                onClick={onNavigateToTanggungan}
                className="text-[10px] font-bold underline cursor-pointer shrink-0"
                style={{ color: 'var(--accent-primary)' }}
              >
                Kelola
              </button>
            ) : (
              <HeartHandshake className="h-4 w-4 text-indigo-600 shrink-0" />
            )}
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums text-indigo-700 dark:text-indigo-400 truncate">
            {formatRupiah(totals.tanggunganPihakLain + totals.tanggunganPersaudaraan)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            DPW/DPD {formatRupiah(totals.tanggunganPihakLain)} · Persaudaraan {formatRupiah(totals.tanggunganPersaudaraan)}
          </div>
        </div>

        {/* Card 3: Pokok, Tunjangan Kinerja & Bonus KUD */}
        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Kinerja &amp; Bonus KUD</span>
            <Award className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-lg sm:text-xl font-black tabular-nums truncate" style={{ color: 'var(--text-primary)' }}>
            {formatRupiah(totals.tunjanganKinerja + totals.bonusKud)}
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            Kinerja {formatRupiah(totals.tunjanganKinerja)} · KUD {formatRupiah(totals.bonusKud)}
          </div>
        </div>

        {/* Card 4: Izin, Khusus & Batas Maksimal */}
        <div className="surface-card p-3.5 space-y-1 min-w-0">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Izin &amp; Batas Maks</span>
            <CalendarOff className="h-4 w-4 text-rose-600 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2 flex-wrap">
            <span className="text-lg sm:text-xl font-black tabular-nums text-rose-600 dark:text-rose-400">
              -{formatRupiah(totals.potonganIzin)}
            </span>
            <span className="text-[11px] font-bold tabular-nums text-amber-700 dark:text-amber-300">
              ({formatNumberId(totals.khususCount)} Khusus
              {totals.kenaBatasCount > 0 ? ` · ${formatNumberId(totals.kenaBatasCount)} Batas` : ''})
            </span>
          </div>
          <div className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-secondary)' }}>
            {formatNumberId(totals.izinPotongCount)} {terms.dai} izin · Rata² Nilai {formatScoreId(totals.avgNilai)}
          </div>
        </div>
      </div>

      {/* Info cepat untuk Super Admin jika tarif Tunjangan Amanah atau Wilayah masih belum diisi */}
      {isSuperAdmin &&
        onNavigateToBobot &&
        (Object.keys(normalizedConfig.kafalahTariff.tunjanganAmanah || {}).length === 0 ||
          Object.keys(normalizedConfig.kafalahTariff.tunjanganWilayah || {}).length === 0) && (
          <div
            className="rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5 text-xs"
            style={{
              borderColor: 'rgba(14,165,233,0.4)',
              backgroundColor: 'rgba(14,165,233,0.08)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-start gap-2 min-w-0">
              <Info className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0 mt-0.5" />
              <span className="leading-relaxed">
                Tarif{' '}
                <strong>
                  {[
                    Object.keys(normalizedConfig.kafalahTariff.tunjanganAmanah || {}).length === 0
                      ? 'Tunjangan Amanah'
                      : '',
                    Object.keys(normalizedConfig.kafalahTariff.tunjanganWilayah || {}).length === 0
                      ? 'Tunjangan Wilayah'
                      : '',
                  ]
                    .filter(Boolean)
                    .join(' dan ')}
                </strong>{' '}
                saat ini masih kosong (Rp 0), sehingga kolomnya tampil &ldquo;—&rdquo;. Isi nominal per Amanah &amp; Provinsi di menu{' '}
                <strong>Bobot &amp; Level Kinerja</strong> agar otomatis terhitung.
              </span>
            </div>
            <button
              type="button"
              onClick={onNavigateToBobot}
              className="btn-primary h-8 px-3 text-xs whitespace-nowrap shrink-0 self-start sm:self-auto"
            >
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Atur Tarif Sekarang
            </button>
          </div>
        )}

      {/* Baris Filter & Urutan Terpadu (1 Baris) + Tabel Berhalaman */}
      <section className="surface-card p-3 sm:p-4 space-y-3">
        <UnifiedFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={`Cari nama ${terms.dai}, ID, provinsi, amanah, termin...`}
          enableKelompokFilter
          fields={[
            {
              type: 'segmented',
              id: 'kaf-keaktifan',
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
              id: 'kaf-gender',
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
              id: 'kaf-status',
              label: 'Cakupan Laporan & Kondisi Kafalah',
              value: statusFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: 'Semua' },
                { value: 'SUDAH_LAPOR', label: 'Mengisi Laporan' },
                { value: 'DITERIMA', label: 'Terverifikasi' },
                { value: 'BELUM_LAPOR', label: 'Belum Lapor' },
                { value: 'KHUSUS', label: 'Khusus' },
                { value: 'ADA_IZIN', label: 'Ada Izin' },
                { value: 'KENA_BATAS', label: 'Kena Batas' },
                { value: 'ADA_TANGGUNGAN', label: 'Ada Tanggungan' },
              ],
              onChange: (v) => setStatusFilter(v as typeof statusFilter),
            },
            {
              type: 'select',
              id: 'kaf-provinsi',
              label: 'Provinsi Penempatan',
              value: provinsiFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: `Semua Provinsi (${formatNumberId(provinsiOptions.length)})` },
                ...provinsiOptions.map((prov) => ({ value: prov, label: prov })),
              ],
              onChange: setProvinsiFilter,
            },
            {
              type: 'select',
              id: 'kaf-termin',
              label: 'Termin Pencairan',
              value: terminFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: 'Semua Termin' },
                ...terminOptions.map((t) => ({ value: t, label: t })),
                { value: 'TANPA_TERMIN', label: 'Belum Ada Termin' },
              ],
              onChange: setTerminFilter,
            },
            {
              type: 'select',
              id: 'kaf-dai',
              label: `Fokus ${terms.dai} Tertentu`,
              value: daiFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: `Semua ${terms.dai} (${formatNumberId(allMonthRows.length)})` },
                ...[...allMonthRows]
                  .sort((a, b) => a.namaDai.localeCompare(b.namaDai, 'id'))
                  .map((r) => ({
                    value: r.daiId,
                    label: `${r.namaDai} (${r.daiId})`,
                  })),
              ],
              onChange: setDaiFilter,
            },
          ]}
          sort={{
            sortKey: sortState.key,
            sortDir: sortState.dir,
            options: [
              { value: 'namaDai', label: 'Urut: Nama' },
              { value: 'daiId', label: 'Urut: ID Dai' },
              { value: 'totalKafalah', label: 'Urut: Total Kafalah' },
              { value: 'tanggunganDpp', label: 'Urut: Tangg. Lajnah Dai' },
              { value: 'nilaiKinerja', label: 'Urut: Nilai Kinerja' },
              { value: 'tanggunganPihakLain', label: 'Urut: Tangg. DPW/DPD' },
              { value: 'tanggunganPersaudaraan', label: 'Urut: Persaudaraan' },
            ],
            onChangeKey: (k) =>
              setSortState({
                key: k as KafalahSortKey,
                dir: k === 'namaDai' || k === 'daiId' ? 'asc' : 'desc',
              }),
            onToggleDir: () => toggleSort(sortState.key),
          }}
          resultCount={filteredRows.length}
          totalCount={allMonthRows.length}
          resultLabel={terms.dai}
          onResetAll={resetAdminFilters}
          resetKelompokOnReset
        />

        {/* Tabel Scroll Mandiri dengan Header Sticky, Sortable & Pagination */}
        {isLoading && filteredRows.length === 0 ? (
          <div className="py-12 flex items-center justify-center">
            <SmartLoader size="md" label="Menghitung data kafalah bulanan..." context="kafalah" />
          </div>
        ) : (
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
                    className="py-2.5 px-1.5 sm:px-2 text-center w-9 sm:w-11 min-w-[36px] sm:min-w-[44px] sm:sticky sm:left-0 z-30"
                    style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    No.
                  </th>
                  <th
                    className="py-2.5 px-2.5 sm:px-3 min-w-[155px] max-w-[180px] sm:min-w-[215px] sm:max-w-[250px] sticky left-0 sm:left-11 z-30 border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)] text-left"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleSort('namaDai')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: sortState.key === 'namaDai' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        <span>{terms.dai}</span>
                        <span className="text-[10px]">
                          {sortState.key === 'namaDai' ? (sortState.dir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                      <span className="opacity-35">·</span>
                      <button
                        type="button"
                        onClick={() => toggleSort('daiId')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: sortState.key === 'daiId' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                        title="Urutkan berdasarkan ID Dai"
                      >
                        <span>ID Dai</span>
                        <span className="text-[10px]">
                          {sortState.key === 'daiId' ? (sortState.dir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                    </div>
                  </th>
                  <SortableHeader
                    label="Nilai"
                    sortKey="nilaiKinerja"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[88px]"
                  />
                  <SortableHeader
                    label="Pokok / Khusus"
                    sortKey="kafalahPokok"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[116px]"
                  />
                  <SortableHeader
                    label="Tunj. Kinerja"
                    sortKey="tunjanganKinerja"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[108px]"
                  />
                  <SortableHeader
                    label="Bonus KUD"
                    sortKey="bonusKud"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[104px]"
                  />
                  <SortableHeader
                    label="Tunj. Amanah"
                    sortKey="tunjanganAmanah"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[104px]"
                  />
                  <SortableHeader
                    label="Tunj. Wilayah"
                    sortKey="tunjanganWilayah"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[104px]"
                  />
                  <SortableHeader
                    label="Tunj. Keluarga"
                    sortKey="tunjanganKeluarga"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[108px]"
                  />
                  <SortableHeader
                    label="Penambah"
                    sortKey="penambah"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[100px]"
                  />
                  <SortableHeader
                    label="Pengurang"
                    sortKey="pengurang"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[100px]"
                  />
                  <SortableHeader
                    label="Izin"
                    sortKey="potonganIzin"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[100px]"
                  />
                  <SortableHeader
                    label="Total Kafalah"
                    sortKey="totalKafalah"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[116px]"
                  />
                  <SortableHeader
                    label="Tangg. DPW/DPD"
                    sortKey="tanggunganPihakLain"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[112px]"
                  />
                  <SortableHeader
                    label="Persaudaraan"
                    sortKey="tanggunganPersaudaraan"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[108px]"
                  />
                  <SortableHeader
                    label="Beban DPP"
                    sortKey="tanggunganDpp"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-3 min-w-[120px]"
                  />
                  <th className="py-2.5 px-2.5 text-center w-16">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {adminPagination.paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada data {terms.dai} yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  adminPagination.paginatedItems.map((row, idx) => (
                    <tr
                      key={row.daiId}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td
                        className="py-2.5 px-1.5 sm:px-2 text-center tabular-nums sm:sticky sm:left-0 z-10 sticky-cell-zebra"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {formatNumberId(adminPagination.startIndex + idx + 1)}
                      </td>
                      <td
                        className="py-2.5 px-2.5 sm:px-3 sticky left-0 sm:left-11 z-10 sticky-cell-zebra border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.08)]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {row.namaDai}
                          </span>
                          {row.isKafalahKhusus && (
                            <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300">
                              Khusus
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] flex flex-wrap items-center gap-1.5 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono">{row.daiId}</span>
                          {row.provinsiPenempatan && <span>· {row.provinsiPenempatan}</span>}
                          {row.amanahLabel && <span>· {row.amanahLabel}</span>}
                        </div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        <div
                          className="font-extrabold"
                          style={{
                            color:
                              row.hasReport && !row.nilaiTersembunyiBelumVerifikasi
                                ? 'var(--text-primary)'
                                : 'var(--text-muted)',
                          }}
                        >
                          {row.hasReport && !row.nilaiTersembunyiBelumVerifikasi
                            ? formatScoreId(row.nilaiKinerja)
                            : '—'}
                        </div>
                        <div className="mt-0.5">{renderReportStatusPill(row)}</div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                        {row.nilaiTersembunyiBelumVerifikasi ? (
                          <span style={{ color: 'var(--text-muted)' }}>—</span>
                        ) : row.isKafalahKhusus ? (
                          <div>
                            <span className="text-amber-700 dark:text-amber-300 font-extrabold">
                              {formatRupiah(row.kafalahKhususNominal)}
                            </span>
                            <div className="text-[9px] font-bold text-amber-700/80 dark:text-amber-400">
                              Kafalah Khusus
                            </div>
                          </div>
                        ) : (
                          formatRupiah(row.kafalahPokok)
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                        {row.tunjanganKinerja > 0 ? formatRupiah(row.tunjanganKinerja) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold text-amber-700 dark:text-amber-300">
                        {row.bonusKud > 0 ? formatRupiah(row.bonusKud) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        {row.tunjanganAmanah > 0 ? formatRupiah(row.tunjanganAmanah) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        {row.tunjanganWilayah > 0 ? formatRupiah(row.tunjanganWilayah) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        <div className="font-medium">
                          {row.tunjanganKeluarga > 0 ? formatRupiah(row.tunjanganKeluarga) : '—'}
                        </div>
                        {!row.nilaiTersembunyiBelumVerifikasi &&
                          !row.isKafalahKhusus &&
                          (row.jumlahIstri > 0 || row.jumlahAnak > 0) && (
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {row.gender === 'L' ? `${formatNumberId(row.jumlahIstri)}I · ` : ''}
                              {formatNumberId(row.jumlahAnak)}A
                            </div>
                          )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold text-emerald-700 dark:text-emerald-400">
                        {row.penambah > 0 ? `+${formatRupiah(row.penambah)}` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold text-rose-600 dark:text-rose-400">
                        {row.pengurang > 0 ? `-${formatRupiah(row.pengurang)}` : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums">
                        {row.nilaiTersembunyiBelumVerifikasi ? (
                          '—'
                        ) : row.potonganIzin > 0 ? (
                          <div>
                            <div className="font-bold text-rose-600 dark:text-rose-400">
                              -{formatRupiah(row.potonganIzin)}
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {formatNumberId(row.leaveDeduction.izinPotongHari)} hr ({formatNumberId(row.leaveDeduction.hariKinerjaEfektif)}/{formatNumberId(row.leaveDeduction.daysInMonth)})
                            </div>
                          </div>
                        ) : row.leaveDeduction.izinHariBulanIni > 0 ? (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            Cuti {formatNumberId(row.leaveDeduction.izinHariBulanIni)} hr
                          </span>
                        ) : (
                          '—'
                        )}
                      </td>
                      <td
                        className="py-2.5 px-2.5 text-right tabular-nums font-extrabold"
                        style={{ color: 'var(--text-primary)' }}
                        title={
                          row.isTerkenaBatasMaksimal
                            ? `Sebelum batas maksimal: ${formatRupiah(row.kafalahSebelumBatas)}`
                            : undefined
                        }
                      >
                        {row.nilaiTersembunyiBelumVerifikasi ? (
                          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                            —
                          </span>
                        ) : (
                          <>
                            <div>{formatRupiah(row.totalKafalah)}</div>
                            {row.isTerkenaBatasMaksimal && (
                              <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-amber-500/20 text-amber-800 dark:text-amber-300 mt-0.5">
                                Kena Batas
                              </span>
                            )}
                          </>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums text-indigo-700 dark:text-indigo-300 font-semibold">
                        <div>{row.tanggunganPihakLain > 0 ? formatRupiah(row.tanggunganPihakLain) : '—'}</div>
                        {row.isFullTanggungan && (
                          <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mt-0.5">
                            Full 100%
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums text-sky-700 dark:text-sky-300 font-semibold">
                        <div>{row.tanggunganPersaudaraan > 0 ? formatRupiah(row.tanggunganPersaudaraan) : '—'}</div>
                        {row.isFullPersaudaraan && (
                          <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-sky-500/15 text-sky-700 dark:text-sky-300 mt-0.5">
                            Full 100%
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-black text-teal-700 dark:text-teal-400">
                        {row.nilaiTersembunyiBelumVerifikasi ? '—' : formatRupiah(row.tanggunganDpp)}
                      </td>
                      <td className="py-2.5 px-2.5 text-center">
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="btn-secondary text-[11px] py-1 px-2"
                          title="Lihat rincian perhitungan"
                        >
                          <Eye className="h-3.5 w-3.5" />
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
              {filteredRows.length > 0 && (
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
                      className="py-3 px-3 whitespace-nowrap sticky left-0 z-30 border-r shadow-[2px_0_6px_-2px_rgba(0,0,0,0.12)]"
                      colSpan={2}
                      style={{
                        backgroundColor: 'color-mix(in srgb, var(--accent-primary) 15%, var(--bg-popover))',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      TOTAL ({formatNumberId(totals.count)} {terms.dai.toUpperCase()})
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {totals.reportedCount > 0 ? `Rata² ${formatScoreId(totals.avgNilai)}` : '—'}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums">
                      {formatRupiah(
                        filteredRows.reduce(
                          (s, r) => s + (r.isKafalahKhusus ? r.kafalahKhususNominal : r.kafalahPokok),
                          0
                        )
                      )}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums">{formatRupiah(totals.tunjanganKinerja)}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-amber-700 dark:text-amber-300">
                      {formatRupiah(totals.bonusKud)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums">{formatRupiah(totals.tunjanganAmanah)}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums">{formatRupiah(totals.tunjanganWilayah)}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums">{formatRupiah(totals.tunjanganKeluarga)}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      +{formatRupiah(totals.penambah)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                      -{formatRupiah(totals.pengurang)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-rose-600 dark:text-rose-400">
                      -{formatRupiah(totals.potonganIzin)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums">{formatRupiah(totals.totalKafalah)}</td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-indigo-700 dark:text-indigo-300">
                      {formatRupiah(totals.tanggunganPihakLain)}
                    </td>
                    <td className="py-3 px-2.5 text-right tabular-nums text-sky-700 dark:text-sky-300">
                      {formatRupiah(totals.tanggunganPersaudaraan)}
                    </td>
                    <td className="py-3 px-3 text-right tabular-nums text-sm text-teal-700 dark:text-teal-400">
                      {formatRupiah(totals.tanggunganDpp)}
                    </td>
                    <td className="py-3 px-2.5" />
                  </tr>
                </tfoot>
              )}
              </table>
            </div>
            <TablePagination
              page={adminPagination.page}
              totalPages={adminPagination.totalPages}
              pageSize={adminPagination.pageSize}
              totalItems={adminPagination.totalItems}
              startIndex={adminPagination.startIndex}
              endIndex={adminPagination.endIndex}
              onPageChange={adminPagination.setPage}
              onPageSizeChange={adminPagination.setPageSize}
              itemLabel={terms.dai}
            />
          </div>
        )}
      </section>
        </>
      )}

      {renderDetailModal()}
      {renderCapModal()}
    </div>
  );
};
