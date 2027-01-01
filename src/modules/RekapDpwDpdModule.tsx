import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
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
import {
  AlertTriangle,
  Award,
  BarChart3,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Database,
  Download,
  Eye,
  HeartHandshake,
  Layers,
  MapPin,
  RefreshCw,
  Search,
  Settings2,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { MonitoringAdminModule } from './MonitoringAdminModule';
import {
  SortableHeader,
  TablePagination,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { SmartLoader } from '../components/SmartLoader';
import { UnifiedFilterBar, type UnifiedFilterField } from '../components/UnifiedFilterBar';
import {
  buildKabupatenCodeMap,
  compareKabupatenByCode,
  compareProvinsiByCode,
} from '../services/wilayahService';
import type {
  AuthRole,
  DpwDpdMasterConfig,
  DpwDpdMasterSyncData,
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
  computeDpwDpdAggregation,
  formatShortYmLabel,
  getPlacementCategoryLabel,
  getSubRegionTypeLabel,
  type DpwDpdDaiDetailRow,
  type DpwDpdRegionSummary,
  type PlacementCategory,
  type SubRegionType,
} from '../utils/dpwDpdAggregation';
import { formatNumberId, formatRupiah } from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';
import { bulanLaporanToYearMonth } from '../utils/kafalahCalculation';
import {
  formatYearMonthId,
  getCurrentYearMonth,
  normalizeYearMonth,
} from '../utils/kafalahTanggunganHelpers';
import {
  formatScoreId,
  getLevelColorClasses,
} from '../utils/kinerjaScoring';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';

interface RekapDpwDpdModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  kinerjaInit: KinerjaInitData | null;
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  leaves: LeaveRequest[];
  placementHistory: PlacementHistoryItem[];
  kafalahRecords: KafalahRecord[];
  disbursements: KafalahPenyaluranItem[];
  quotaCutiSemester: number;
  dpwDpdMaster?: DpwDpdMasterSyncData | null;
  allUsers?: UserAccount[];
  monitoringActor?: { actorId: string; actorName: string; actorRole: string };
  onOpenMonitoringPortal?: () => void;
  initialSection?: 'rekap' | 'monitoring';
  isLoading?: boolean;
  onRefresh?: () => Promise<void>;
  onSyncDpwDpdMaster?: (force?: boolean) => Promise<void>;
  onSaveDpwDpdMasterConfig?: (
    config: Partial<DpwDpdMasterConfig>
  ) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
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

function formatDpwPlacementBreakdown(row: DpwDpdRegionSummary, daiLabel: string): string {
  const parts: string[] = [`${formatNumberId(row.jumlahDpd)} DPD`];
  if (row.jumlahNonDpd > 0) {
    parts.push(`${formatNumberId(row.jumlahNonDpd)} Non DPD`);
  }
  if (row.jumlahDaiDpw > 0) {
    parts.push(`${formatNumberId(row.jumlahDaiDpw)} ${daiLabel} di DPW`);
  }
  if (row.jumlahDaiNonDpw > 0) {
    parts.push(`${formatNumberId(row.jumlahDaiNonDpw)} ${daiLabel} di Non DPW`);
  }
  if (row.jumlahDaiUnitLain > 0) {
    parts.push(`${formatNumberId(row.jumlahDaiUnitLain)} Unit Lain`);
  }
  return parts.join(' • ');
}

function formatSyncTimestamp(iso?: string): string {
  if (!iso) return 'Belum pernah';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  try {
    return d.toLocaleString('id-ID', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso;
  }
}

function getPlacementBadgeStyle(category: PlacementCategory | SubRegionType): {
  bg: string;
  color: string;
  border: string;
} {
  if (category === 'dpd') {
    return {
      bg: 'rgba(16, 185, 129, 0.12)',
      color: '#047857',
      border: 'rgba(16, 185, 129, 0.28)',
    };
  }
  if (category === 'non_dpd') {
    return {
      bg: 'rgba(245, 158, 11, 0.14)',
      color: '#b45309',
      border: 'rgba(245, 158, 11, 0.34)',
    };
  }
  if (category === 'dpw' || category === 'dpw_direct') {
    return {
      bg: 'rgba(37, 99, 235, 0.12)',
      color: '#1d4ed8',
      border: 'rgba(37, 99, 235, 0.28)',
    };
  }
  if (category === 'non_dpw' || category === 'non_dpw_direct') {
    return {
      bg: 'rgba(225, 29, 72, 0.11)',
      color: '#be123c',
      border: 'rgba(225, 29, 72, 0.28)',
    };
  }
  return {
    bg: 'rgba(100, 116, 139, 0.13)',
    color: 'var(--text-secondary)',
    border: 'rgba(100, 116, 139, 0.26)',
  };
}

function DeltaBadge({
  delta,
  formatter,
}: {
  delta: number | null;
  formatter: (val: number) => string;
}) {
  if (delta === null || Math.abs(delta) < 0.01) {
    return (
      <span
        className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-semibold"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          color: 'var(--text-muted)',
        }}
      >
        Stabil
      </span>
    );
  }
  const positive = delta > 0;
  return (
    <span
      className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold"
      style={{
        backgroundColor: positive ? 'rgba(22, 163, 74, 0.12)' : 'rgba(225, 29, 72, 0.12)',
        color: positive ? '#15803d' : '#be123c',
      }}
    >
      {positive ? <TrendingUp className="h-3 w-3" /> : <TrendingDown className="h-3 w-3" />}
      {positive ? '+' : ''}
      {formatter(delta)}
    </span>
  );
}

export const RekapDpwDpdModule: React.FC<RekapDpwDpdModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  allUsers,
  monitoringActor,
  onOpenMonitoringPortal,
  initialSection = 'rekap',
  kinerjaInit,
  reports,
  verifikasiList,
  scoringConfig,
  tanggunganRules,
  leaves,
  placementHistory,
  kafalahRecords,
  disbursements,
  quotaCutiSemester,
  dpwDpdMaster = null,
  isLoading = false,
  onRefresh,
  onSyncDpwDpdMaster,
  onSaveDpwDpdMasterConfig,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const canAccessMonitoring = isSuperAdmin && Boolean(onOpenMonitoringPortal);
  const [topSection, setTopSection] = useState<'rekap' | 'monitoring'>(
    initialSection === 'monitoring' && canAccessMonitoring ? 'monitoring' : 'rekap'
  );
  useEffect(() => {
    if (initialSection === 'monitoring' && canAccessMonitoring) {
      setTopSection('monitoring');
    } else if (initialSection === 'rekap') {
      setTopSection('rekap');
    }
  }, [initialSection, canAccessMonitoring]);
  const terms = getGenderTerms(role);

  // Daftar bulan tersedia HANYA dari bulan yang benar-benar memiliki data laporan kinerja / kafalah / penyaluran
  // (sama persis dengan menu Kafalah agar tidak pernah otomatis melompat ke bulan masa depan kosong seperti Oktober 2027)
  const availableMonthsAsc = useMemo(() => {
    const set = new Set<string>();
    (reports || []).forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym && ym >= '2026-10') set.add(ym);
    });
    (kafalahRecords || []).forEach((rec) => {
      if (Number(rec.totalDiterima) > 0) {
        const ym = normalizeYearMonth(rec.periodeBulan);
        if (ym && ym >= '2026-10') set.add(ym);
      }
    });
    (disbursements || []).forEach((d) => {
      if (Number(d.nominal) !== 0) {
        const ym = normalizeYearMonth(d.bulan);
        if (ym && ym >= '2026-10') set.add(ym);
      }
    });
    const curYm = getCurrentYearMonth();
    if (curYm >= '2026-10') {
      set.add(curYm);
    }
    if (set.size === 0) {
      set.add('2026-10');
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [reports, kafalahRecords, disbursements]);

  const availableMonthsDesc = useMemo(
    () => [...availableMonthsAsc].reverse(),
    [availableMonthsAsc]
  );

  // Bulan default: utamakan bulan TERBARU yang sudah memiliki laporan terverifikasi (Diterima),
  // jika belum ada maka bulan terbaru yang memiliki laporan masuk
  const defaultReportYm = useMemo(() => {
    const verifiedMonths = new Set<string>();
    (verifikasiList || []).forEach((v) => {
      if (String(v.status || '').trim().toLowerCase() === 'diterima') {
        const ym = bulanLaporanToYearMonth(v.bulan_laporan);
        if (ym && ym >= '2026-10') verifiedMonths.add(ym);
      }
    });
    const verifiedDesc = Array.from(verifiedMonths)
      .filter((ym) => availableMonthsAsc.includes(ym))
      .sort((a, b) => b.localeCompare(a));
    if (verifiedDesc.length > 0) {
      return verifiedDesc[0];
    }

    const reportMonths = new Set<string>();
    (reports || []).forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym && ym >= '2026-10') reportMonths.add(ym);
    });
    const reportsDesc = Array.from(reportMonths).sort((a, b) => b.localeCompare(a));
    if (reportsDesc.length > 0) {
      return reportsDesc[0];
    }
    return availableMonthsDesc[0] || '2026-10';
  }, [verifikasiList, reports, availableMonthsAsc, availableMonthsDesc]);

  const [selectedYm, setSelectedYm] = useState<string>(defaultReportYm);
  const [hasUserPickedMonth, setHasUserPickedMonth] = useState(false);

  useEffect(() => {
    if (!availableMonthsAsc.includes(selectedYm)) {
      setSelectedYm(defaultReportYm);
      setHasUserPickedMonth(false);
      return;
    }
    if (!hasUserPickedMonth && defaultReportYm && selectedYm !== defaultReportYm) {
      setSelectedYm(defaultReportYm);
    }
  }, [availableMonthsAsc, defaultReportYm, hasUserPickedMonth, selectedYm]);

  const effectiveSelectedYm = availableMonthsAsc.includes(selectedYm)
    ? selectedYm
    : defaultReportYm;

  const [activeTab, setActiveTab] = useState<'dpw' | 'dpd'>('dpw');
  const [dpdViewMode, setDpdViewMode] = useState<'grouped' | 'flat'>('grouped');
  const [trendRange, setTrendRange] = useState<'ALL' | '3' | '6' | '12'>('6');
  const [showOverviewPanel, setShowOverviewPanel] = useState<'trend' | 'indikator'>('trend');
  const [reportScope, setReportScope] = useState<'VERIFIED' | 'ALL_REPORTS'>('VERIFIED');
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [onlyWithTanggungan, setOnlyWithTanggungan] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [dpdProvinceFilter, setDpdProvinceFilter] = useState<string>('ALL');
  const [dpdPlacementTypeFilter, setDpdPlacementTypeFilter] = useState<'ALL' | SubRegionType>('ALL');
  const [refreshing, setRefreshing] = useState(false);

  // Sort states
  const [dpwSort, setDpwSort] = useState<{ key: string; dir: SortDirection }>({
    key: 'daiAktif',
    dir: 'desc',
  });
  const [dpdSort, setDpdSort] = useState<{ key: string; dir: SortDirection }>({
    key: 'provinsi',
    dir: 'asc',
  });

  // Collapsed province groups for grouped DPD view
  const [collapsedProvinces, setCollapsedProvinces] = useState<Record<string, boolean>>({});

  // Detail modal state
  const [detailState, setDetailState] = useState<{
    region: DpwDpdRegionSummary;
    tab: 'dai' | 'indikator' | 'tren';
  } | null>(null);
  const [modalSearch, setModalSearch] = useState('');
  const [modalDaiFilter, setModalDaiFilter] = useState<
    'ALL' | 'AKTIF' | 'NONAKTIF' | 'TERTANGGUNG' | 'MELAPOR' | 'DPD' | 'NON_DPD' | 'DPW' | 'NON_DPW' | 'LAINNYA'
  >('ALL');
  const [expandedDaiIds, setExpandedDaiIds] = useState<Record<string, boolean>>({});

  // Master Spreadsheet sync state
  const [syncingMaster, setSyncingMaster] = useState(false);
  const [masterConfigOpen, setMasterConfigOpen] = useState(false);
  const [masterSaving, setMasterSaving] = useState(false);
  const [cfgEnabled, setCfgEnabled] = useState(true);
  const [cfgSpreadsheetId, setCfgSpreadsheetId] = useState('1Stw9GsN1wmwq4KZuyZHH24NhiOcqrrZGpXx9n1lV6Hw');
  const [cfgDpwSheetName, setCfgDpwSheetName] = useState('DPW');
  const [cfgDpdSheetName, setCfgDpdSheetName] = useState('DPD');
  const [cfgCacheMinutes, setCfgCacheMinutes] = useState(5);

  const openMasterConfigModal = () => {
    const cur = dpwDpdMaster?.config;
    setCfgEnabled(cur ? cur.enabled !== false : true);
    setCfgSpreadsheetId(cur?.spreadsheetId || '1Stw9GsN1wmwq4KZuyZHH24NhiOcqrrZGpXx9n1lV6Hw');
    setCfgDpwSheetName(cur?.dpwSheetName || 'DPW');
    setCfgDpdSheetName(cur?.dpdSheetName || 'DPD');
    setCfgCacheMinutes(Math.max(1, Math.round((cur?.cacheTtlSeconds || 300) / 60)));
    setMasterConfigOpen(true);
  };

  const handleSyncMasterNow = async () => {
    if (!onSyncDpwDpdMaster || syncingMaster) return;
    setSyncingMaster(true);
    try {
      await onSyncDpwDpdMaster(true);
    } finally {
      setSyncingMaster(false);
    }
  };

  const handleSaveMasterConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveDpwDpdMasterConfig || masterSaving) return;
    setMasterSaving(true);
    try {
      const res = await onSaveDpwDpdMasterConfig({
        enabled: cfgEnabled,
        spreadsheetId: cfgSpreadsheetId.trim(),
        dpwSheetName: cfgDpwSheetName.trim() || 'DPW',
        dpdSheetName: cfgDpdSheetName.trim() || 'DPD',
        cacheTtlSeconds: Math.max(1, Math.min(60, Number(cfgCacheMinutes) || 5)) * 60,
      });
      if (res.ok) {
        setMasterConfigOpen(false);
      } else if (res.error) {
        onToast(res.error);
      }
    } finally {
      setMasterSaving(false);
    }
  };

  const masterStats = useMemo(() => {
    const dpwList = dpwDpdMaster?.dpwList || [];
    const dpdList = dpwDpdMaster?.dpdList || [];
    return {
      hasData: dpwList.length > 0 || dpdList.length > 0,
      enabled: dpwDpdMaster?.config?.enabled !== false,
      dpwTotal: dpwList.length,
      dpwFormed: dpwList.filter((x) => x.isFormed).length,
      dpdTotal: dpdList.length,
      dpdFormed: dpdList.filter((x) => x.isFormed).length,
      syncedAt: dpwDpdMaster?.syncedAt || '',
      source: dpwDpdMaster?.source || '',
      syncError: dpwDpdMaster?.syncError || '',
    };
  }, [dpwDpdMaster]);

  // Rentang bulan tren berakhir di bulan terpilih
  const trendMonthsAsc = useMemo(() => {
    const upToSelected = availableMonthsAsc.filter((ym) => ym <= effectiveSelectedYm);
    const base = upToSelected.length > 0 ? upToSelected : [effectiveSelectedYm];
    if (trendRange === 'ALL') return base;
    const limit = Number(trendRange) || 6;
    return base.slice(-limit);
  }, [availableMonthsAsc, effectiveSelectedYm, trendRange]);

  const filteredUsers = useMemo(() => {
    return (scopedUsers || []).filter((u) => {
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      if (isSuperAdmin && genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      return true;
    });
  }, [scopedUsers, statusKeaktifanFilter, isSuperAdmin, genderFilter]);

  const aggregation = useMemo(
    () =>
      computeDpwDpdAggregation({
        users: filteredUsers,
        selectedYm: effectiveSelectedYm,
        trendMonthsAsc,
        reports,
        verifikasiList,
        scoringConfig,
        tanggunganRules,
        leaves,
        placementHistory,
        kafalahRecords,
        disbursements,
        quotaCutiSemester,
        verifiedOnly: reportScope === 'VERIFIED',
        dpwDpdMaster,
      }),
    [
      filteredUsers,
      effectiveSelectedYm,
      trendMonthsAsc,
      reports,
      verifikasiList,
      scoringConfig,
      tanggunganRules,
      leaves,
      placementHistory,
      kafalahRecords,
      disbursements,
      quotaCutiSemester,
      reportScope,
      dpwDpdMaster,
    ]
  );

  // Filter & Sort DPW
  const filteredDpwRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = aggregation.dpwRows.filter((row) => {
      if (onlyWithTanggungan && row.totalTanggunganDpwDpd <= 0) return false;
      if (!q) return true;
      return (
        row.provinsi.toLowerCase().includes(q) ||
        row.pihakPenanggungSummary.some((p) => p.nama.toLowerCase().includes(q)) ||
        row.daiList.some(
          (d) =>
            d.namaDai.toLowerCase().includes(q) ||
            d.kabupaten.toLowerCase().includes(q) ||
            d.daiId.toLowerCase().includes(q)
        )
      );
    });

    const kabCodeMap = buildKabupatenCodeMap(scopedUsers);
    const dir = dpwSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (dpwSort.key) {
        case 'provinsi':
          return compareProvinsiByCode(a.provinsi, b.provinsi) * dir;
        case 'jumlahDpd':
          return (a.jumlahDpd - b.jumlahDpd) * dir;
        case 'totalDai':
          return (a.totalDai - b.totalDai) * dir;
        case 'daiAktif':
          return (a.daiAktif - b.daiAktif) * dir || compareProvinsiByCode(a.provinsi, b.provinsi);
        case 'tanggungan':
          return (a.totalTanggunganDpwDpd - b.totalTanggunganDpwDpd) * dir;
        case 'kinerja':
          return (a.rataRataKinerja - b.rataRataKinerja) * dir;
        case 'kafalah':
          return (a.rataRataKafalah - b.rataRataKafalah) * dir;
        case 'totalKafalah':
          return (a.totalKafalah - b.totalKafalah) * dir;
        default:
          return (a.daiAktif - b.daiAktif) * dir || compareKabupatenByCode(a.kabupaten, b.kabupaten, { provA: a.provinsi, provB: b.provinsi, codeMap: kabCodeMap });
      }
    });
  }, [aggregation.dpwRows, scopedUsers, searchQuery, onlyWithTanggungan, dpwSort]);

  const kabupatenCodeMap = useMemo(() => buildKabupatenCodeMap(scopedUsers), [scopedUsers]);

  // Filter & Sort DPD / Sub-Penempatan
  const filteredDpdRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = aggregation.dpdRows.filter((row) => {
      if (dpdProvinceFilter !== 'ALL' && row.provinsi !== dpdProvinceFilter) return false;
      if (dpdPlacementTypeFilter !== 'ALL' && (row.subRegionType || 'dpd') !== dpdPlacementTypeFilter) {
        return false;
      }
      if (onlyWithTanggungan && row.totalTanggunganDpwDpd <= 0) return false;
      if (!q) return true;
      return (
        row.displayName.toLowerCase().includes(q) ||
        row.kabupaten.toLowerCase().includes(q) ||
        row.provinsi.toLowerCase().includes(q) ||
        getSubRegionTypeLabel(row.subRegionType).toLowerCase().includes(q) ||
        row.pihakPenanggungSummary.some((p) => p.nama.toLowerCase().includes(q)) ||
        row.daiList.some(
          (d) =>
            d.namaDai.toLowerCase().includes(q) ||
            d.daiId.toLowerCase().includes(q) ||
            d.unitPenempatan.toLowerCase().includes(q)
        )
      );
    });

    const subOrder: Record<SubRegionType, number> = {
      dpd: 0,
      non_dpd: 1,
      dpw_direct: 2,
      non_dpw_direct: 3,
      unit_lain: 4,
    };

    const dir = dpdSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (dpdSort.key) {
        case 'kabupaten':
          return (
            (subOrder[a.subRegionType || 'dpd'] - subOrder[b.subRegionType || 'dpd']) ||
            compareKabupatenByCode(a.kabupaten, b.kabupaten, {
              provA: a.provinsi,
              provB: b.provinsi,
              codeMap: kabupatenCodeMap,
            }) * dir
          );
        case 'provinsi':
          return (
            compareProvinsiByCode(a.provinsi, b.provinsi) * dir ||
            (subOrder[a.subRegionType || 'dpd'] - subOrder[b.subRegionType || 'dpd']) ||
            compareKabupatenByCode(a.kabupaten, b.kabupaten, {
              provA: a.provinsi,
              provB: b.provinsi,
              codeMap: kabupatenCodeMap,
            })
          );
        case 'totalDai':
          return (a.totalDai - b.totalDai) * dir;
        case 'daiAktif':
          return (a.daiAktif - b.daiAktif) * dir;
        case 'tanggungan':
          return (a.totalTanggunganDpwDpd - b.totalTanggunganDpwDpd) * dir;
        case 'kinerja':
          return (a.rataRataKinerja - b.rataRataKinerja) * dir;
        case 'kafalah':
          return (a.rataRataKafalah - b.rataRataKafalah) * dir;
        case 'totalKafalah':
          return (a.totalKafalah - b.totalKafalah) * dir;
        default:
          return compareProvinsiByCode(a.provinsi, b.provinsi) * dir;
      }
    });
  }, [
    aggregation.dpdRows,
    dpdProvinceFilter,
    dpdPlacementTypeFilter,
    onlyWithTanggungan,
    searchQuery,
    dpdSort,
    kabupatenCodeMap,
  ]);

  const filteredDpdOnlyCount = useMemo(
    () => filteredDpdRows.filter((r) => (r.subRegionType || 'dpd') === 'dpd').length,
    [filteredDpdRows]
  );

  // Grouped DPD & Penempatan per Provinsi
  const groupedDpdByProvince = useMemo(() => {
    const map = new Map<
      string,
      {
        provinsi: string;
        dpwSummary: DpwDpdRegionSummary | null;
        dpdList: DpwDpdRegionSummary[];
        dpdCount: number;
        nonDpdCount: number;
        dpwDirectDaiCount: number;
        nonDpwDirectDaiCount: number;
        unitLainCount: number;
      }
    >();
    const dpwLookup = new Map(aggregation.dpwRows.map((d) => [d.provinsi, d]));

    filteredDpdRows.forEach((dpd) => {
      const subType = dpd.subRegionType || 'dpd';
      const existing = map.get(dpd.provinsi);
      if (existing) {
        existing.dpdList.push(dpd);
        if (subType === 'dpd') existing.dpdCount += 1;
        else if (subType === 'non_dpd') existing.nonDpdCount += 1;
        else if (subType === 'dpw_direct') existing.dpwDirectDaiCount += dpd.totalDai;
        else if (subType === 'non_dpw_direct') existing.nonDpwDirectDaiCount += dpd.totalDai;
        else existing.unitLainCount += 1;
      } else {
        map.set(dpd.provinsi, {
          provinsi: dpd.provinsi,
          dpwSummary: dpwLookup.get(dpd.provinsi) || null,
          dpdList: [dpd],
          dpdCount: subType === 'dpd' ? 1 : 0,
          nonDpdCount: subType === 'non_dpd' ? 1 : 0,
          dpwDirectDaiCount: subType === 'dpw_direct' ? dpd.totalDai : 0,
          nonDpwDirectDaiCount: subType === 'non_dpw_direct' ? dpd.totalDai : 0,
          unitLainCount: subType === 'unit_lain' ? 1 : 0,
        });
      }
    });

    return Array.from(map.values()).sort(
      (a, b) =>
        compareProvinsiByCode(a.provinsi, b.provinsi) ||
        (b.dpwSummary?.daiAktif || 0) - (a.dpwSummary?.daiAktif || 0)
    );
  }, [filteredDpdRows, aggregation.dpwRows]);

  // Pagination hooks
  const dpwPagination = useTablePagination(filteredDpwRows, {
    defaultPageSize: 15,
    resetDeps: [effectiveSelectedYm, searchQuery, statusKeaktifanFilter, genderFilter, onlyWithTanggungan, dpwSort.key, dpwSort.dir],
  });
  const dpdFlatPagination = useTablePagination(filteredDpdRows, {
    defaultPageSize: 20,
    resetDeps: [
      effectiveSelectedYm,
      searchQuery,
      statusKeaktifanFilter,
      genderFilter,
      dpdProvinceFilter,
      dpdPlacementTypeFilter,
      onlyWithTanggungan,
      dpdSort.key,
      dpdSort.dir,
    ],
  });
  const dpdGroupPagination = useTablePagination(groupedDpdByProvince, {
    defaultPageSize: 10,
    resetDeps: [
      effectiveSelectedYm,
      searchQuery,
      statusKeaktifanFilter,
      genderFilter,
      dpdProvinceFilter,
      dpdPlacementTypeFilter,
      onlyWithTanggungan,
    ],
  });

  const provinceOptions = useMemo(
    () =>
      aggregation.dpwRows
        .map((r) => ({
          value: r.provinsi,
          label: `${r.provinsi} (${r.jumlahDpd} DPD${r.jumlahNonDpd > 0 ? `, ${r.jumlahNonDpd} Non DPD` : ''})`,
          count: r.daiAktif,
        }))
        .sort((a, b) => compareProvinsiByCode(a.value, b.value)),
    [aggregation.dpwRows]
  );

  // FilterBar config
  const filterFields: UnifiedFilterField[] = useMemo(() => {
    const fields: UnifiedFilterField[] = [
      {
        type: 'segmented',
        id: 'keaktifan_dai',
        label: 'Keaktifan Dai',
        value: statusKeaktifanFilter,
        defaultValue: 'AKTIF',
        options: [
          { value: 'AKTIF', label: 'Aktif' },
          { value: 'ALL', label: 'Semua' },
          { value: 'NONAKTIF', label: 'Nonaktif' },
        ],
        onChange: (val) => setStatusKeaktifanFilter(val as 'AKTIF' | 'ALL' | 'NONAKTIF'),
        placement: 'inline',
      },
      {
        type: 'select',
        id: 'periode_bulan',
        label: 'Periode Bulan',
        value: effectiveSelectedYm,
        defaultValue: defaultReportYm,
        options: availableMonthsDesc.map((ym) => ({
          value: ym,
          label: formatYearMonthId(ym),
        })),
        onChange: (val) => {
          setHasUserPickedMonth(true);
          setSelectedYm(val);
        },
        placement: 'inline',
        minWidthClass: 'min-w-[165px]',
      },
      {
        type: 'segmented',
        id: 'cakupan_laporan',
        label: 'Cakupan Laporan Kinerja',
        value: reportScope,
        defaultValue: 'VERIFIED',
        options: [
          { value: 'VERIFIED', label: 'Terverifikasi (Diterima)' },
          { value: 'ALL_REPORTS', label: 'Semua Laporan Masuk' },
        ],
        onChange: (val) => setReportScope(val as 'VERIFIED' | 'ALL_REPORTS'),
        placement: 'popover',
      },
      {
        type: 'select',
        id: 'rentang_tren',
        label: 'Rentang Tren',
        value: trendRange,
        defaultValue: '6',
        options: [
          { value: '3', label: 'Tren 3 Bulan' },
          { value: '6', label: 'Tren 6 Bulan' },
          { value: '12', label: 'Tren 12 Bulan' },
          { value: 'ALL', label: 'Semua Periode' },
        ],
        onChange: (val) => setTrendRange(val as 'ALL' | '3' | '6' | '12'),
        placement: 'popover',
      },
    ];

    if (activeTab === 'dpd') {
      fields.push({
        type: 'select',
        id: 'filter_provinsi_dpd',
        label: 'Provinsi / DPW',
        value: dpdProvinceFilter,
        defaultValue: 'ALL',
        options: [{ value: 'ALL', label: 'Semua Provinsi / DPW' }, ...provinceOptions],
        onChange: (val) => setDpdProvinceFilter(val),
        placement: 'inline',
        minWidthClass: 'min-w-[190px]',
      });
      fields.push({
        type: 'select',
        id: 'filter_jenis_penempatan_dpd',
        label: 'Jenis Penempatan',
        value: dpdPlacementTypeFilter,
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Semua Penempatan' },
          { value: 'dpd', label: 'DPD Resmi Saja' },
          { value: 'non_dpd', label: 'Non DPD (Belum Terbentuk)' },
          { value: 'dpw_direct', label: 'Langsung DPW' },
          { value: 'non_dpw_direct', label: 'Langsung Non DPW' },
          { value: 'unit_lain', label: 'Unit Lainnya' },
        ],
        onChange: (val) => setDpdPlacementTypeFilter(val as 'ALL' | SubRegionType),
        placement: 'inline',
        minWidthClass: 'min-w-[165px]',
      });
    }

    if (isSuperAdmin) {
      fields.push({
        type: 'segmented',
        id: 'filter_gender',
        label: 'Kategori SDM',
        value: genderFilter,
        defaultValue: 'ALL',
        options: [
          { value: 'ALL', label: 'Semua' },
          { value: 'L', label: 'Dai' },
          { value: 'P', label: 'Daiyah' },
        ],
        onChange: (val) => setGenderFilter(val as 'ALL' | 'L' | 'P'),
        placement: 'popover',
      });
    }

    fields.push({
      type: 'switch',
      id: 'only_tanggungan',
      label: 'Hanya Wilayah dengan Tanggungan DPW/DPD',
      description: 'Tampilkan wilayah yang memiliki nominal tanggungan DPW/DPD pada periode ini',
      checked: onlyWithTanggungan,
      onChange: setOnlyWithTanggungan,
      placement: 'popover',
    });

    return fields;
  }, [
    statusKeaktifanFilter,
    effectiveSelectedYm,
    defaultReportYm,
    availableMonthsDesc,
    reportScope,
    trendRange,
    activeTab,
    dpdProvinceFilter,
    dpdPlacementTypeFilter,
    provinceOptions,
    isSuperAdmin,
    genderFilter,
    onlyWithTanggungan,
  ]);

  const handleSortDpw = (key: string) => {
    setDpwSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const handleSortDpd = (key: string) => {
    setDpdSort((prev) =>
      prev.key === key ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' } : { key, dir: 'desc' }
    );
  };

  const openRegionDetail = (
    region: DpwDpdRegionSummary,
    tab: 'dai' | 'indikator' | 'tren' = 'dai'
  ) => {
    setModalSearch('');
    setModalDaiFilter('ALL');
    setExpandedDaiIds({});
    setDetailState({ region, tab });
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

  // Export Excel Rekap Lengkap (DPW + DPD + Indikator)
  const handleExportAllExcel = () => {
    try {
      const wb = XLSX.utils.book_new();
      const periodText = formatYearMonthId(effectiveSelectedYm);

      const dpwSheetData = filteredDpwRows.map((r, idx) => {
        const base: Record<string, string | number> = {
          No: idx + 1,
          'DPW / Provinsi': r.provinsi,
          'Status DPW': r.isDpwFormed ? 'DPW Terbentuk' : 'Non DPW',
          'Ketua DPW': r.pengurusInfo?.namaKetua || '-',
          'Sekretaris DPW': r.pengurusInfo?.namaSekretaris || '-',
          'Jumlah DPD': r.jumlahDpd,
          'Jumlah Non DPD': r.jumlahNonDpd,
          'Dai di DPD': r.jumlahDaiDpd,
          'Dai di Non DPD': r.jumlahDaiNonDpd,
          'Dai di DPW': r.jumlahDaiDpw,
          'Dai di Non DPW': r.jumlahDaiNonDpw,
          'Dai di Unit Lain': r.jumlahDaiUnitLain,
          'Total Dai': r.totalDai,
          'Dai Aktif': r.daiAktif,
          'Dai Nonaktif': r.daiNonAktif,
          'Persen Aktif (%)': r.persenAktif,
          'Melapor Bulan Ini': r.daiMelapor,
          'Terverifikasi': r.daiTerverifikasi,
          'Dai Tertanggung DPW/DPD': r.jumlahDaiTertanggungDpwDpd,
          'Total Tanggungan DPW/DPD (Rp)': r.totalTanggunganDpwDpd,
          'Total Tanggungan Persaudaraan (Rp)': r.totalTanggunganPersaudaraan,
          'Total Tanggungan Lajnah Dai (Rp)': r.totalTanggunganLajnah,
          'Rata-rata Kinerja': r.rataRataKinerja,
          'Rata-rata Kafalah (Rp)': r.rataRataKafalah,
          'Total Kafalah (Rp)': r.totalKafalah,
          'Sudah Disalurkan (Rp)': r.totalDisalurkan,
        };
        r.indicators.forEach((ind) => {
          base[`Rata-rata ${ind.label} (${ind.satuan})`] = ind.avgAktual;
          base[`Capaian ${ind.label} (%)`] = ind.avgCapaianPct;
        });
        return base;
      });

      const dpdSheetData = filteredDpdRows.map((r, idx) => {
        const base: Record<string, string | number> = {
          No: idx + 1,
          'DPW / Provinsi': r.provinsi,
          'Kategori Penempatan': getSubRegionTypeLabel(r.subRegionType),
          'DPD / Wilayah Penempatan': r.displayName,
          'Total Dai': r.totalDai,
          'Dai Aktif': r.daiAktif,
          'Dai Nonaktif': r.daiNonAktif,
          'Melapor Bulan Ini': r.daiMelapor,
          'Dai Tertanggung DPW/DPD': r.jumlahDaiTertanggungDpwDpd,
          'Total Tanggungan DPW/DPD (Rp)': r.totalTanggunganDpwDpd,
          'Total Tanggungan Persaudaraan (Rp)': r.totalTanggunganPersaudaraan,
          'Total Tanggungan Lajnah Dai (Rp)': r.totalTanggunganLajnah,
          'Rata-rata Kinerja': r.rataRataKinerja,
          'Rata-rata Kafalah (Rp)': r.rataRataKafalah,
          'Total Kafalah (Rp)': r.totalKafalah,
          'Sudah Disalurkan (Rp)': r.totalDisalurkan,
        };
        r.indicators.forEach((ind) => {
          base[`Rata-rata ${ind.label} (${ind.satuan})`] = ind.avgAktual;
          base[`Capaian ${ind.label} (%)`] = ind.avgCapaianPct;
        });
        return base;
      });

      const trendSheetData = aggregation.globalTrend.map((t) => ({
        Periode: t.label,
        'Total Dai': t.totalDai,
        'Dai Aktif': t.daiAktif,
        'Melapor': t.daiMelapor,
        'Rata-rata Kinerja': t.rataRataKinerja,
        'Rata-rata Kafalah (Rp)': t.rataRataKafalah,
        'Total Kafalah (Rp)': t.totalKafalah,
        'Tanggungan DPW/DPD (Rp)': t.totalTanggunganDpwDpd,
        'Tanggungan Persaudaraan (Rp)': t.totalTanggunganPersaudaraan,
        'Tanggungan Lajnah Dai (Rp)': t.totalTanggunganLajnah,
      }));

      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dpwSheetData), 'Rekap DPW');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(dpdSheetData), 'Rekap DPD');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trendSheetData), 'Tren Bulanan');

      const safeFile = `Rekap_DPW_DPD_${effectiveSelectedYm}.xlsx`;
      XLSX.writeFile(wb, safeFile);
      onToast(`File Excel rekap DPW & DPD periode ${periodText} berhasil diunduh.`);
    } catch {
      onToast('Gagal mengekspor data Excel. Silakan coba lagi.');
    }
  };

  // Export Excel Rincian 1 DPW/DPD tertentu
  const handleExportRegionExcel = (region: DpwDpdRegionSummary) => {
    try {
      const wb = XLSX.utils.book_new();
      const daiRows = region.daiList.map((d, idx) => {
        const base: Record<string, string | number> = {
          No: idx + 1,
          'ID Dai': d.daiId,
          'Nama Lengkap': d.namaDai,
          'L/P': d.gender,
          'Provinsi (DPW)': d.provinsi,
          'Kategori Penempatan': getPlacementCategoryLabel(d.placementCategory),
          'Kabupaten/Kota / Lokasi': d.penempatanLabel,
          'Unit Penempatan': d.unitPenempatan || '-',
          'Status Keaktifan': d.statusKeaktifan,
          'Status Laporan': d.calc.hasReport ? d.calc.verifikasiStatus : 'Belum Melapor',
          'Nilai Kinerja': d.effectiveNilaiKinerja,
          'Level Kinerja': d.levelNama,
          'Pihak Penanggung DPW/DPD':
            d.tanggunganPihakLainNames.length > 0
              ? `${d.tanggunganPihakLainNames.join(', ')}${d.isFullTanggungan ? ' (Full 100%)' : ''}`
              : d.isFullTanggungan
                ? 'Full 100%'
                : '-',
          'Tanggungan DPW/DPD (Rp)': d.tanggunganDpwDpdRp,
          'Tanggungan Persaudaraan (Rp)': d.tanggunganPersaudaraanRp,
          'Tanggungan Lajnah Dai (Rp)': d.calc.tanggunganDpp,
          'Total Kafalah (Rp)': d.calc.totalKafalah,
          'Sudah Disalurkan (Rp)': d.calc.kafalahDisalurkan,
          'Sisa Belum Disalurkan (Rp)': d.calc.kafalahBelumTersalurkan,
        };
        d.effectiveEvaluation?.indicatorBreakdown.forEach((b) => {
          if (!b.aktif) return;
          base[`${b.label} (${b.satuan})`] = b.aktual;
        });
        return base;
      });

      const indRows = region.indicators.map((ind) => ({
        Indikator: ind.label,
        Satuan: ind.satuan,
        'Target Standar': ind.target,
        'Total Aktual': ind.totalAktual,
        'Rata-rata per Pelapor': ind.avgAktual,
        'Rata-rata Capaian (%)': ind.avgCapaianPct,
        'Rata-rata Poin': ind.avgSkor,
        'Jumlah Pelapor': ind.jumlahPelapor,
      }));

      const trendRows = region.trendPoints.map((t) => ({
        Periode: t.label,
        'Total Dai': t.totalDai,
        'Dai Aktif': t.daiAktif,
        Melapor: t.daiMelapor,
        'Rata-rata Kinerja': t.rataRataKinerja,
        'Rata-rata Kafalah (Rp)': t.rataRataKafalah,
        'Total Kafalah (Rp)': t.totalKafalah,
        'Tanggungan DPW/DPD (Rp)': t.totalTanggunganDpwDpd,
        'Tanggungan Lajnah Dai (Rp)': t.totalTanggunganLajnah,
      }));

      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(daiRows), 'Rincian Dai');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(indRows), 'Indikator Kinerja');
      XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(trendRows), 'Tren Wilayah');

      const slug = `${region.regionType.toUpperCase()}_${region.displayName}`
        .replace(/[^a-zA-Z0-9]+/g, '_')
        .slice(0, 40);
      XLSX.writeFile(wb, `Rincian_${slug}_${effectiveSelectedYm}.xlsx`);
      onToast(`Rincian Excel untuk ${region.displayName} berhasil diunduh.`);
    } catch {
      onToast('Gagal mengekspor rincian wilayah.');
    }
  };

  // Filtered Dai list inside detail modal
  const modalFilteredDaiList: DpwDpdDaiDetailRow[] = useMemo(() => {
    if (!detailState) return [];
    const q = modalSearch.trim().toLowerCase();
    return detailState.region.daiList.filter((d) => {
      if (modalDaiFilter === 'AKTIF' && !d.isAktif) return false;
      if (modalDaiFilter === 'NONAKTIF' && d.isAktif) return false;
      if (modalDaiFilter === 'TERTANGGUNG' && d.tanggunganDpwDpdRp <= 0 && !d.isFullTanggungan) return false;
      if (modalDaiFilter === 'MELAPOR' && !d.calc.hasReport) return false;
      if (modalDaiFilter === 'DPD' && d.placementCategory !== 'dpd') return false;
      if (modalDaiFilter === 'NON_DPD' && d.placementCategory !== 'non_dpd') return false;
      if (modalDaiFilter === 'DPW' && d.placementCategory !== 'dpw') return false;
      if (modalDaiFilter === 'NON_DPW' && d.placementCategory !== 'non_dpw') return false;
      if (modalDaiFilter === 'LAINNYA' && d.placementCategory !== 'lainnya') return false;
      if (!q) return true;
      return (
        d.namaDai.toLowerCase().includes(q) ||
        d.daiId.toLowerCase().includes(q) ||
        d.kabupaten.toLowerCase().includes(q) ||
        d.penempatanLabel.toLowerCase().includes(q) ||
        d.unitPenempatan.toLowerCase().includes(q) ||
        getPlacementCategoryLabel(d.placementCategory).toLowerCase().includes(q) ||
        d.tanggunganPihakLainNames.some((n) => n.toLowerCase().includes(q))
      );
    });
  }, [detailState, modalSearch, modalDaiFilter]);

  const resetAllFilters = () => {
    setSearchQuery('');
    setStatusKeaktifanFilter('AKTIF');
    setGenderFilter('ALL');
    setDpdProvinceFilter('ALL');
    setDpdPlacementTypeFilter('ALL');
    setOnlyWithTanggungan(false);
    setReportScope('VERIFIED');
    setTrendRange('6');
    setHasUserPickedMonth(false);
    setSelectedYm(defaultReportYm);
  };

  const renderRegionRowCells = (row: DpwDpdRegionSummary, showProvinceSub = false) => {
    const subBadgeStyle =
      row.regionType === 'dpd' && row.subRegionType
        ? getPlacementBadgeStyle(row.subRegionType)
        : row.regionType === 'dpw' && !row.isDpwFormed
          ? getPlacementBadgeStyle('non_dpw')
          : null;
    return (
      <>
        <td className="px-3 py-3 align-top">
          <div className="flex items-start gap-2">
            <div
              className="mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg"
              style={{
                backgroundColor: subBadgeStyle ? subBadgeStyle.bg : 'var(--accent-soft)',
                color: subBadgeStyle ? subBadgeStyle.color : 'var(--accent-primary)',
              }}
            >
              {row.regionType === 'dpw' ||
              row.subRegionType === 'dpw_direct' ||
              row.subRegionType === 'non_dpw_direct' ? (
                <Building2 className="h-4 w-4" />
              ) : (
                <MapPin className="h-4 w-4" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs sm:text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {row.displayName}
                </span>
                {row.regionType === 'dpw' && !row.isDpwFormed && subBadgeStyle && (
                  <span
                    className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold border"
                    style={{
                      backgroundColor: subBadgeStyle.bg,
                      color: subBadgeStyle.color,
                      borderColor: subBadgeStyle.border,
                    }}
                    title="Belum terbentuk DPW resmi berdasarkan database master DPW/DPD"
                  >
                    Non DPW
                  </span>
                )}
                {row.regionType === 'dpd' && row.subRegionType && subBadgeStyle && (
                  <span
                    className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-bold border"
                    style={{
                      backgroundColor: subBadgeStyle.bg,
                      color: subBadgeStyle.color,
                      borderColor: subBadgeStyle.border,
                    }}
                  >
                    {getSubRegionTypeLabel(row.subRegionType)}
                  </span>
                )}
              </div>
              <div className="text-[11px] mt-0.5 flex flex-wrap items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                {row.regionType === 'dpw' ? (
                  <span>{formatDpwPlacementBreakdown(row, terms.dai)}</span>
                ) : showProvinceSub ? (
                  <span>{row.isDpwFormed ? `DPW ${row.provinsi}` : `Non DPW ${row.provinsi}`}</span>
                ) : null}
                {row.pihakPenanggungSummary.length > 0 && (
                  <span
                    className="inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    {row.pihakPenanggungSummary.length} pihak penanggung
                  </span>
                )}
              </div>
            </div>
          </div>
        </td>

      <td className="px-3 py-3 align-top text-center">
        <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
          {formatNumberId(row.daiAktif)}
          <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {' '}
            / {formatNumberId(row.totalDai)}
          </span>
        </div>
        <div className="text-[10px] font-semibold mt-0.5" style={{ color: '#15803d' }}>
          {row.persenAktif.toFixed(1).replace('.', ',')}% Aktif
          {row.daiNonAktif > 0 ? ` • ${row.daiNonAktif} Nonaktif` : ''}
        </div>
        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Melapor: {formatNumberId(row.daiMelapor)} ({formatNumberId(row.daiTerverifikasi)} terverif)
        </div>
      </td>

      <td className="px-3 py-3 align-top text-right">
        <div
          className="text-xs sm:text-sm font-extrabold tabular-nums"
          style={{ color: row.totalTanggunganDpwDpd > 0 ? 'var(--accent-primary)' : 'var(--text-muted)' }}
        >
          {formatRupiah(row.totalTanggunganDpwDpd)}
        </div>
        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
          {formatNumberId(row.jumlahDaiTertanggungDpwDpd)} {terms.dai} tertanggung
        </div>
        {(row.totalTanggunganPersaudaraan > 0 || row.totalTanggunganLajnah > 0) && (
          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Lajnah: {formatCompactRp(row.totalTanggunganLajnah)}
            {row.totalTanggunganPersaudaraan > 0
              ? ` • Persaudaraan: ${formatCompactRp(row.totalTanggunganPersaudaraan)}`
              : ''}
          </div>
        )}
      </td>

      <td className="px-3 py-3 align-top text-center">
        <div className="inline-flex flex-col items-center gap-1">
          <span
            className="text-sm font-extrabold tabular-nums"
            style={{ color: 'var(--text-primary)' }}
          >
            {row.jumlahDaiDinilai > 0 ? formatScoreId(row.rataRataKinerja) : '-'}
          </span>
          <DeltaBadge
            delta={row.deltaKinerja}
            formatter={(v) => `${formatScoreId(v)} poin`}
          />
          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
            {formatNumberId(row.jumlahDaiDinilai)} dinilai
          </span>
        </div>
      </td>

      <td className="px-3 py-3 align-top text-right">
        <div className="flex flex-col items-end gap-1">
          <span
            className="text-xs sm:text-sm font-extrabold tabular-nums"
            style={{ color: 'var(--text-primary)' }}
          >
            {row.rataRataKafalah > 0 ? formatRupiah(row.rataRataKafalah) : 'Rp 0'}
          </span>
          <DeltaBadge
            delta={row.deltaKafalah}
            formatter={(v) => formatCompactRp(v)}
          />
          <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Total: {formatRupiah(row.totalKafalah)}
          </span>
        </div>
      </td>

      <td className="px-3 py-3 align-top text-right">
        <div className="flex flex-wrap items-center justify-end gap-1.5">
          <button
            type="button"
            onClick={() => openRegionDetail(row, 'dai')}
            className="btn-primary !min-h-0 py-1.5 px-2.5 text-[11px] whitespace-nowrap"
            title={`Lihat rincian lengkap ${terms.daiLong} di ${row.displayName}`}
          >
            <Eye className="h-3.5 w-3.5" />
            <span>Rincian {terms.dai}</span>
          </button>
          <button
            type="button"
            onClick={() => openRegionDetail(row, 'indikator')}
            className="btn-secondary !min-h-0 py-1.5 px-2 text-[11px] whitespace-nowrap"
            title="Lihat capaian per indikator kinerja & tren bulanan"
          >
            <BarChart3 className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Indikator</span>
          </button>
        </div>
      </td>
    </>
    );
  };

  return (
    <div className="space-y-4 sm:space-y-5">
      {canAccessMonitoring && (
        <div className="surface-card p-1.5 inline-flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setTopSection('rekap')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              topSection === 'rekap' ? 'shadow-sm' : 'hover:opacity-90'
            }`}
            style={{
              backgroundColor: topSection === 'rekap' ? 'var(--accent-primary)' : 'transparent',
              color: topSection === 'rekap' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Building2 className="h-3.5 w-3.5" />
            <span>Rekap DPW &amp; DPD</span>
          </button>
          <button
            type="button"
            onClick={() => setTopSection('monitoring')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all ${
              topSection === 'monitoring' ? 'shadow-sm' : 'hover:opacity-90'
            }`}
            style={{
              backgroundColor: topSection === 'monitoring' ? 'var(--accent-primary)' : 'transparent',
              color: topSection === 'monitoring' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Portal Monitoring</span>
          </button>
        </div>
      )}

      {canAccessMonitoring && topSection === 'monitoring' && onOpenMonitoringPortal ? (
        <MonitoringAdminModule
          users={allUsers || scopedUsers}
          dpwDpdMaster={dpwDpdMaster}
          actor={
            monitoringActor || {
              actorId: currentUser.id,
              actorName: currentUser.namaLengkap,
              actorRole: role,
            }
          }
          onOpenMonitoringPortal={onOpenMonitoringPortal}
          onToast={onToast}
        />
      ) : (
        <>
      {/* Header */}
      <div className="surface-card p-4 sm:p-5 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Building2 className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base sm:text-lg font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  DPW DPD
                </h1>
                <span
                  className="inline-flex items-center gap-1 rounded-lg px-2 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Calendar className="h-3 w-3" />
                  {formatYearMonthId(effectiveSelectedYm)}
                </span>
              </div>
              <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                Rincian tanggungan kafalah, jumlah {terms.daiLong} aktif, rata-rata &amp; capaian per indikator kinerja, rata-rata kafalah, serta tren bulanan per provinsi (DPW) dan kabupaten/kota (DPD).
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSyncDpwDpdMaster && (
              <button
                type="button"
                onClick={handleSyncMasterNow}
                disabled={syncingMaster || isLoading}
                className="btn-secondary text-xs py-2 px-3 disabled:opacity-60"
                title="Ambil ulang status terbaru DPW / Non DPW & DPD / Non DPD langsung dari Spreadsheet sumber"
              >
                <Database className={`h-3.5 w-3.5 ${syncingMaster ? 'animate-pulse' : ''}`} />
                <span>{syncingMaster ? 'Menyinkronkan...' : 'Sinkron DB DPW/DPD'}</span>
              </button>
            )}
            {isSuperAdmin && onSaveDpwDpdMasterConfig && (
              <button
                type="button"
                onClick={openMasterConfigModal}
                className="btn-secondary text-xs py-2 px-3"
                title="Atur ID Spreadsheet & nama tab master DPW/DPD"
              >
                <Settings2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sumber Sheet</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleExportAllExcel}
              className="btn-secondary text-xs py-2 px-3"
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Excel</span>
            </button>
            {onRefresh && (
              <button
                type="button"
                onClick={handleRefresh}
                disabled={refreshing || isLoading}
                className="btn-secondary text-xs py-2 px-3 disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
                <span>Segarkan</span>
              </button>
            )}
          </div>
        </div>

        {/* Status Sinkronisasi Realtime DB DPW/DPD */}
        <div
          className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            {!masterStats.enabled ? (
              <span className="inline-flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-muted)' }}>
                <AlertTriangle className="h-3.5 w-3.5 text-amber-500" />
                <span>Sinkronisasi Spreadsheet DB DPW/DPD sedang dinonaktifkan.</span>
              </span>
            ) : masterStats.hasData ? (
              <>
                <span
                  className="inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 font-bold"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.12)',
                    color: '#047857',
                  }}
                >
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>Sinkron DB DPW/DPD Aktif</span>
                </span>
                <span style={{ color: 'var(--text-secondary)' }}>
                  Master:{' '}
                  <strong>
                    {formatNumberId(masterStats.dpwFormed)}/{formatNumberId(masterStats.dpwTotal)} DPW
                  </strong>{' '}
                  •{' '}
                  <strong>
                    {formatNumberId(masterStats.dpdFormed)}/{formatNumberId(masterStats.dpdTotal)} DPD
                  </strong>{' '}
                  resmi
                </span>
                {masterStats.syncedAt && (
                  <span style={{ color: 'var(--text-muted)' }}>
                    · Update: {formatSyncTimestamp(masterStats.syncedAt)}
                    {masterStats.source === 'backup_sheet' ? ' (cadangan)' : ''}
                  </span>
                )}
              </>
            ) : (
              <span className="inline-flex items-center gap-1.5 font-semibold text-amber-700 dark:text-amber-400">
                <AlertTriangle className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {masterStats.syncError
                    ? `Belum tersinkron ke Spreadsheet DPW/DPD: ${masterStats.syncError}`
                    : 'Status DPW/Non DPW & DPD/Non DPD siap disinkronkan dari Spreadsheet sumber.'}
                </span>
              </span>
            )}
          </div>
          {masterStats.hasData && masterStats.syncError && (
            <span className="text-[10.5px] font-medium text-amber-700 dark:text-amber-400">
              Catatan sinkron terakhir: {masterStats.syncError}
            </span>
          )}
        </div>
      </div>

      {/* Executive KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-5 gap-3">
        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Wilayah Binaan
            </span>
            <Building2 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="text-xl font-extrabold tabular-nums flex flex-wrap items-baseline gap-1.5" style={{ color: 'var(--text-primary)' }}>
            <span>
              {formatNumberId(aggregation.totals.totalDpw)}{' '}
              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                DPW
              </span>
            </span>
            {aggregation.totals.totalNonDpw > 0 && (
              <span className="text-xs font-bold" style={{ color: '#be123c' }}>
                • {formatNumberId(aggregation.totals.totalNonDpw)} Non DPW
              </span>
            )}
          </div>
          <div className="text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
            <strong>{formatNumberId(aggregation.totals.totalDpd)}</strong> DPD resmi
            {aggregation.totals.totalNonDpd > 0
              ? ` • ${formatNumberId(aggregation.totals.totalNonDpd)} Non DPD`
              : ''}
            {aggregation.totals.totalDaiDpw > 0
              ? ` • ${formatNumberId(aggregation.totals.totalDaiDpw)} ${terms.dai} di DPW`
              : ''}
          </div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              {terms.daiLong} Aktif
            </span>
            <Users className="h-4 w-4" style={{ color: '#059669' }} />
          </div>
          <div className="text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatNumberId(aggregation.totals.daiAktif)}
            <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
              {' '}
              / {formatNumberId(aggregation.totals.totalDai)}
            </span>
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            <strong style={{ color: '#15803d' }}>
              {aggregation.totals.persenAktif.toFixed(1).replace('.', ',')}% aktif
            </strong>{' '}
            • Melapor: {formatNumberId(aggregation.totals.daiMelapor)}
          </div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Tanggungan DPW / DPD
            </span>
            <HeartHandshake className="h-4 w-4" style={{ color: '#4f46e5' }} />
          </div>
          <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(aggregation.totals.totalTanggunganDpwDpd)}
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            {formatNumberId(aggregation.totals.jumlahDaiTertanggungDpwDpd)} {terms.dai} • Lajnah:{' '}
            <strong>{formatCompactRp(aggregation.totals.totalTanggunganLajnah)}</strong>
          </div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Rata-rata Kinerja
            </span>
            <Award className="h-4 w-4" style={{ color: '#d97706' }} />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatScoreId(aggregation.totals.rataRataKinerja)}
            </span>
            <DeltaBadge
              delta={aggregation.totals.deltaKinerja}
              formatter={(v) => formatScoreId(v)}
            />
          </div>
          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Skala 0–100 • Terverifikasi: {formatNumberId(aggregation.totals.daiTerverifikasi)}
          </div>
        </div>

        <div className="surface-card p-4 space-y-1">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Rata-rata Kafalah
            </span>
            <Wallet className="h-4 w-4" style={{ color: '#0284c7' }} />
          </div>
          <div className="flex items-baseline gap-1.5 flex-wrap">
            <span className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatRupiah(aggregation.totals.rataRataKafalah)}
            </span>
            <DeltaBadge
              delta={aggregation.totals.deltaKafalah}
              formatter={(v) => formatCompactRp(v)}
            />
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Total: <strong>{formatCompactRp(aggregation.totals.totalKafalah)}</strong> • Disalurkan:{' '}
            {formatCompactRp(aggregation.totals.totalDisalurkan)}
          </div>
        </div>
      </div>

      {/* Interactive Trend & Indicator Overview Panel */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              {showOverviewPanel === 'trend'
                ? 'Tren Kinerja & Kafalah Bulanan'
                : `Rata-rata Capaian per Indikator Kinerja (${formatYearMonthId(effectiveSelectedYm)})`}
            </h2>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {showOverviewPanel === 'trend'
                ? `Perkembangan rata-rata nilai kinerja, rata-rata kafalah, dan tanggungan DPW/DPD (${aggregation.trendMonths.length} bulan terakhir).`
                : 'Rata-rata pencapaian setiap indikator kinerja aktif & karya unggulan dakwah secara menyeluruh.'}
            </p>
          </div>
          <div
            className="inline-flex rounded-xl p-1 border self-start sm:self-auto"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setShowOverviewPanel('trend')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all"
              style={{
                backgroundColor: showOverviewPanel === 'trend' ? 'var(--bg-surface)' : 'transparent',
                color: showOverviewPanel === 'trend' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <TrendingUp className="h-3.5 w-3.5" />
              <span>Grafik Tren</span>
            </button>
            <button
              type="button"
              onClick={() => setShowOverviewPanel('indikator')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer transition-all"
              style={{
                backgroundColor:
                  showOverviewPanel === 'indikator' ? 'var(--bg-surface)' : 'transparent',
                color:
                  showOverviewPanel === 'indikator' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <BarChart3 className="h-3.5 w-3.5" />
              <span>Capaian Indikator</span>
            </button>
          </div>
        </div>

        {showOverviewPanel === 'trend' ? (
          <div className="h-64 sm:h-72 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart
                data={aggregation.globalTrend}
                margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                <XAxis
                  dataKey="shortLabel"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                />
                <YAxis
                  yAxisId="left"
                  domain={[0, 100]}
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  tickFormatter={(v) => `${v}`}
                  width={36}
                />
                <YAxis
                  yAxisId="right"
                  orientation="right"
                  tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                  tickFormatter={(v) => formatCompactRp(Number(v) || 0)}
                  width={62}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-popover)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                  formatter={(value: unknown, name: unknown) => {
                    const num = Number(value) || 0;
                    const label = String(name || '');
                    if (label.includes('Kinerja')) return [formatScoreId(num), label];
                    return [formatRupiah(num), label];
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11 }} />
                <Bar
                  yAxisId="right"
                  dataKey="rataRataKafalah"
                  name="Rata-rata Kafalah"
                  fill="#0284c7"
                  radius={[6, 6, 0, 0]}
                  maxBarSize={38}
                  fillOpacity={0.82}
                />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="rataRataKinerja"
                  name="Rata-rata Nilai Kinerja"
                  stroke="#059669"
                  strokeWidth={2.5}
                  dot={{ r: 4 }}
                  activeDot={{ r: 6 }}
                />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
              {aggregation.globalIndicators.map((ind) => {
                const clampedPct = Math.min(100, Math.max(0, ind.avgCapaianPct));
                return (
                  <div
                    key={ind.key}
                    className="rounded-xl p-3 border space-y-2"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="text-xs font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                        {ind.label}
                      </span>
                      <span
                        className="text-xs font-extrabold tabular-nums shrink-0"
                        style={{
                          color:
                            ind.avgCapaianPct >= 85
                              ? '#15803d'
                              : ind.avgCapaianPct >= 60
                                ? '#b45309'
                                : '#be123c',
                        }}
                      >
                        {ind.avgCapaianPct.toFixed(1).replace('.', ',')}%
                      </span>
                    </div>
                    <div
                      className="h-2 w-full rounded-full overflow-hidden"
                      style={{ backgroundColor: 'var(--bg-surface)' }}
                    >
                      <div
                        className="h-full rounded-full transition-all"
                        style={{
                          width: `${clampedPct}%`,
                          backgroundColor:
                            ind.avgCapaianPct >= 85
                              ? '#16a34a'
                              : ind.avgCapaianPct >= 60
                                ? '#d97706'
                                : '#e11d48',
                        }}
                      />
                    </div>
                    <div className="flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span>
                        Rata-rata:{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          {ind.avgAktual.toFixed(1).replace('.', ',')}
                        </strong>{' '}
                        / {ind.target} {ind.satuan}
                      </span>
                      <span>Total: {formatNumberId(ind.totalAktual)}</span>
                    </div>
                  </div>
                );
              })}
            </div>

            {aggregation.globalKaryaUnggulan.length > 0 && (
              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px] font-extrabold uppercase tracking-wide mb-2" style={{ color: 'var(--text-secondary)' }}>
                  Rekap Karya Unggulan Dakwah ({formatYearMonthId(effectiveSelectedYm)})
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                  {aggregation.globalKaryaUnggulan.map((k) => (
                    <div
                      key={k.key}
                      className="rounded-lg p-2.5 border"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="text-[11px] font-bold leading-snug line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                        {k.label}
                      </div>
                      <div className="mt-1 flex items-baseline justify-between gap-1">
                        <span className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                          {formatNumberId(k.totalJumlah)}
                        </span>
                        <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {k.jumlahDaiBerkarya} {terms.dai}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Main Tabs Switcher: Tab 1 Rekap DPW (Provinsi) vs Tab 2 Rekap DPD per Provinsi */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('dpw')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor: activeTab === 'dpw' ? 'var(--bg-surface)' : 'transparent',
                color: activeTab === 'dpw' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <Building2 className="h-3.5 w-3.5" />
              <span>Rekap per DPW / Provinsi ({formatNumberId(filteredDpwRows.length)})</span>
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('dpd')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor: activeTab === 'dpd' ? 'var(--bg-surface)' : 'transparent',
                color: activeTab === 'dpd' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <MapPin className="h-3.5 w-3.5" />
              <span>
                Rekap DPD &amp; Penempatan ({formatNumberId(filteredDpdOnlyCount)} DPD
                {filteredDpdRows.length > filteredDpdOnlyCount
                  ? ` · ${formatNumberId(filteredDpdRows.length)} total`
                  : ''}
                )
              </span>
            </button>
          </div>

          {activeTab === 'dpd' && (
            <div
              className="inline-flex items-center gap-1 p-1 rounded-xl border self-start md:self-auto"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setDpdViewMode('grouped')}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: dpdViewMode === 'grouped' ? 'var(--bg-surface)' : 'transparent',
                  color: dpdViewMode === 'grouped' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Layers className="h-3.5 w-3.5" />
                <span>Kelompok per Provinsi</span>
              </button>
              <button
                type="button"
                onClick={() => setDpdViewMode('flat')}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                style={{
                  backgroundColor: dpdViewMode === 'flat' ? 'var(--bg-surface)' : 'transparent',
                  color: dpdViewMode === 'flat' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <BarChart3 className="h-3.5 w-3.5" />
                <span>Tabel Gabungan</span>
              </button>
            </div>
          )}
        </div>

        {/* Unified Filter Bar */}
        <UnifiedFilterBar
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder={
            activeTab === 'dpw'
              ? 'Cari provinsi / DPW, nama Dai, atau pihak penanggung...'
              : 'Cari DPD / kabupaten-kota, provinsi, atau nama Dai...'
          }
          fields={filterFields}
          onResetAll={resetAllFilters}
          resultCount={activeTab === 'dpw' ? filteredDpwRows.length : filteredDpdRows.length}
          totalCount={activeTab === 'dpw' ? aggregation.dpwRows.length : aggregation.dpdRows.length}
          resultLabel={activeTab === 'dpw' ? 'DPW / Provinsi' : 'DPD'}
        />

        {isLoading ? (
          <div className="py-10 flex justify-center">
            <SmartLoader label="Menyiapkan rekap DPW & DPD..." />
          </div>
        ) : activeTab === 'dpw' ? (
          /* TAB 1: REKAP PER DPW (PROVINSI) */
          <div className="space-y-3">
            {dpwPagination.paginatedItems.length === 0 ? (
              <div
                className="rounded-xl p-8 text-center border text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Tidak ada data DPW / Provinsi yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr
                      className="text-[11px] font-bold uppercase tracking-wide border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <th className="px-3 py-2.5">
                        <SortableHeader
                          label="DPW / Provinsi"
                          sortKey="provinsi"
                          activeKey={dpwSort.key}
                          direction={dpwSort.dir}
                          onToggle={handleSortDpw}
                        />
                      </th>
                      <th className="px-3 py-2.5 text-center">
                        <SortableHeader
                          label={`Jumlah ${terms.dai} (Aktif)`}
                          sortKey="daiAktif"
                          activeKey={dpwSort.key}
                          direction={dpwSort.dir}
                          onToggle={handleSortDpw}
                          align="center"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        <SortableHeader
                          label="Tanggungan DPW/DPD"
                          sortKey="tanggungan"
                          activeKey={dpwSort.key}
                          direction={dpwSort.dir}
                          onToggle={handleSortDpw}
                          align="right"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-center">
                        <SortableHeader
                          label="Rata-rata Kinerja"
                          sortKey="kinerja"
                          activeKey={dpwSort.key}
                          direction={dpwSort.dir}
                          onToggle={handleSortDpw}
                          align="center"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        <SortableHeader
                          label="Rata-rata Kafalah"
                          sortKey="kafalah"
                          activeKey={dpwSort.key}
                          direction={dpwSort.dir}
                          onToggle={handleSortDpw}
                          align="right"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {dpwPagination.paginatedItems.map((row) => (
                      <tr key={row.regionKey} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                        {renderRegionRowCells(row, false)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <TablePagination
              page={dpwPagination.page}
              totalPages={dpwPagination.totalPages}
              totalItems={dpwPagination.totalItems}
              startIndex={dpwPagination.startIndex}
              endIndex={dpwPagination.endIndex}
              pageSize={dpwPagination.pageSize}
              onPageChange={dpwPagination.setPage}
              onPageSizeChange={dpwPagination.setPageSize}
              itemLabel="DPW / Provinsi"
            />
          </div>
        ) : dpdViewMode === 'grouped' ? (
          /* TAB 2A: REKAP DPD DIKELOMPOKKAN PER PROVINSI */
          <div className="space-y-3.5">
            {dpdGroupPagination.paginatedItems.length === 0 ? (
              <div
                className="rounded-xl p-8 text-center border text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Tidak ada data DPD yang cocok dengan filter saat ini.
              </div>
            ) : (
              dpdGroupPagination.paginatedItems.map((group) => {
                const isCollapsed = Boolean(collapsedProvinces[group.provinsi]);
                const dpw = group.dpwSummary;
                return (
                  <div
                    key={group.provinsi}
                    className="rounded-2xl border overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className="px-4 py-3 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setCollapsedProvinces((prev) => ({
                            ...prev,
                            [group.provinsi]: !prev[group.provinsi],
                          }))
                        }
                        className="flex items-center gap-2 text-left cursor-pointer min-w-0"
                      >
                        {isCollapsed ? (
                          <ChevronRight className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        ) : (
                          <ChevronDown className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                        )}
                        <Building2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                        <span className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                          {dpw && !dpw.isDpwFormed ? `Non DPW ${group.provinsi}` : `DPW ${group.provinsi}`}
                        </span>
                        {dpw && !dpw.isDpwFormed && (
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: 'rgba(225, 29, 72, 0.11)',
                              color: '#be123c',
                            }}
                          >
                            Belum DPW
                          </span>
                        )}
                        <span
                          className="rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0"
                          style={{
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {formatNumberId(group.dpdCount)} DPD
                        </span>
                        {group.nonDpdCount > 0 && (
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: 'rgba(245, 158, 11, 0.14)',
                              color: '#b45309',
                            }}
                          >
                            {formatNumberId(group.nonDpdCount)} Non DPD
                          </span>
                        )}
                        {group.dpwDirectDaiCount > 0 && (
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: 'rgba(37, 99, 235, 0.12)',
                              color: '#1d4ed8',
                            }}
                          >
                            {formatNumberId(group.dpwDirectDaiCount)} {terms.dai} di DPW
                          </span>
                        )}
                        {group.nonDpwDirectDaiCount > 0 && (
                          <span
                            className="rounded-md px-2 py-0.5 text-[10px] font-bold shrink-0"
                            style={{
                              backgroundColor: 'rgba(225, 29, 72, 0.11)',
                              color: '#be123c',
                            }}
                          >
                            {formatNumberId(group.nonDpwDirectDaiCount)} {terms.dai} di Non DPW
                          </span>
                        )}
                      </button>

                      {dpw && (
                        <div className="flex flex-wrap items-center gap-3 text-[11px]">
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Aktif: <strong style={{ color: 'var(--text-primary)' }}>{dpw.daiAktif}/{dpw.totalDai}</strong>
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Tanggungan DPW/DPD:{' '}
                            <strong style={{ color: 'var(--accent-primary)' }}>
                              {formatRupiah(dpw.totalTanggunganDpwDpd)}
                            </strong>
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Rata-rata Kinerja:{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {dpw.jumlahDaiDinilai > 0 ? formatScoreId(dpw.rataRataKinerja) : '-'}
                            </strong>
                          </span>
                          <span style={{ color: 'var(--text-secondary)' }}>
                            Rata-rata Kafalah:{' '}
                            <strong style={{ color: 'var(--text-primary)' }}>
                              {formatRupiah(dpw.rataRataKafalah)}
                            </strong>
                          </span>
                          <button
                            type="button"
                            onClick={() => openRegionDetail(dpw, 'dai')}
                            className="btn-secondary !min-h-0 py-1 px-2.5 text-[11px]"
                          >
                            <Eye className="h-3 w-3" />
                            <span>Rincian Provinsi</span>
                          </button>
                        </div>
                      )}
                    </div>

                    {!isCollapsed && (
                      <div className="overflow-x-auto">
                        <table className="w-full text-left border-collapse min-w-[820px]">
                          <thead>
                            <tr
                              className="text-[10px] font-bold uppercase tracking-wide border-b"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-muted)',
                              }}
                            >
                              <th className="px-3 py-2">DPD / Kabupaten-Kota</th>
                              <th className="px-3 py-2 text-center">Jumlah {terms.dai} (Aktif)</th>
                              <th className="px-3 py-2 text-right">Tanggungan DPW/DPD</th>
                              <th className="px-3 py-2 text-center">Rata-rata Kinerja</th>
                              <th className="px-3 py-2 text-right">Rata-rata Kafalah</th>
                              <th className="px-3 py-2 text-right">Rincian</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                            {group.dpdList.map((dpdRow) => (
                              <tr
                                key={dpdRow.regionKey}
                                className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                              >
                                {renderRegionRowCells(dpdRow, false)}
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </div>
                );
              })
            )}

            <TablePagination
              page={dpdGroupPagination.page}
              totalPages={dpdGroupPagination.totalPages}
              totalItems={dpdGroupPagination.totalItems}
              startIndex={dpdGroupPagination.startIndex}
              endIndex={dpdGroupPagination.endIndex}
              pageSize={dpdGroupPagination.pageSize}
              onPageChange={dpdGroupPagination.setPage}
              onPageSizeChange={dpdGroupPagination.setPageSize}
              itemLabel="Provinsi"
            />
          </div>
        ) : (
          /* TAB 2B: REKAP DPD TABEL GABUNGAN DENGAN SORT & PAGINATION */
          <div className="space-y-3">
            {dpdFlatPagination.paginatedItems.length === 0 ? (
              <div
                className="rounded-xl p-8 text-center border text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                Tidak ada data DPD yang cocok dengan filter saat ini.
              </div>
            ) : (
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-left border-collapse min-w-[820px]">
                  <thead>
                    <tr
                      className="text-[11px] font-bold uppercase tracking-wide border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      <th className="px-3 py-2.5">
                        <SortableHeader
                          label="DPD / Kab-Kota"
                          sortKey="kabupaten"
                          activeKey={dpdSort.key}
                          direction={dpdSort.dir}
                          onToggle={handleSortDpd}
                        />
                      </th>
                      <th className="px-3 py-2.5 text-center">
                        <SortableHeader
                          label={`Jumlah ${terms.dai} (Aktif)`}
                          sortKey="daiAktif"
                          activeKey={dpdSort.key}
                          direction={dpdSort.dir}
                          onToggle={handleSortDpd}
                          align="center"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        <SortableHeader
                          label="Tanggungan DPW/DPD"
                          sortKey="tanggungan"
                          activeKey={dpdSort.key}
                          direction={dpdSort.dir}
                          onToggle={handleSortDpd}
                          align="right"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-center">
                        <SortableHeader
                          label="Rata-rata Kinerja"
                          sortKey="kinerja"
                          activeKey={dpdSort.key}
                          direction={dpdSort.dir}
                          onToggle={handleSortDpd}
                          align="center"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">
                        <SortableHeader
                          label="Rata-rata Kafalah"
                          sortKey="kafalah"
                          activeKey={dpdSort.key}
                          direction={dpdSort.dir}
                          onToggle={handleSortDpd}
                          align="right"
                        />
                      </th>
                      <th className="px-3 py-2.5 text-right">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {dpdFlatPagination.paginatedItems.map((row) => (
                      <tr key={row.regionKey} className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                        {renderRegionRowCells(row, true)}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}

            <TablePagination
              page={dpdFlatPagination.page}
              totalPages={dpdFlatPagination.totalPages}
              totalItems={dpdFlatPagination.totalItems}
              startIndex={dpdFlatPagination.startIndex}
              endIndex={dpdFlatPagination.endIndex}
              pageSize={dpdFlatPagination.pageSize}
              onPageChange={dpdFlatPagination.setPage}
              onPageSizeChange={dpdFlatPagination.setPageSize}
              itemLabel="DPD"
            />
          </div>
        )}
      </div>

      {/* ====================================================================
          MODAL RINCIAN LENGKAP PER DPW / DPD (NAMA DAI, INDIKATOR, & TREN)
         ==================================================================== */}
      <AppModal
        open={Boolean(detailState)}
        onClose={() => setDetailState(null)}
        maxWidthClass="max-w-6xl"
        title={
          detailState ? (
            <div className="flex items-center gap-2 flex-wrap">
              <span>
                {detailState.region.regionType === 'dpw'
                  ? detailState.region.isDpwFormed
                    ? `Rincian DPW ${detailState.region.provinsi}`
                    : `Rincian Non DPW ${detailState.region.provinsi}`
                  : detailState.region.subRegionType === 'dpw_direct' ||
                      detailState.region.subRegionType === 'non_dpw_direct'
                    ? `Rincian ${detailState.region.displayName}`
                    : detailState.region.subRegionType === 'non_dpd'
                      ? `Rincian Non DPD ${detailState.region.displayName}`
                      : detailState.region.subRegionType === 'unit_lain'
                        ? `Rincian Unit ${detailState.region.displayName}`
                        : `Rincian DPD ${detailState.region.kabupaten}`}
              </span>
              <span
                className="rounded-lg px-2 py-0.5 text-[11px] font-bold"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                {formatYearMonthId(effectiveSelectedYm)}
              </span>
            </div>
          ) : undefined
        }
        subtitle={
          detailState
            ? detailState.region.regionType === 'dpw'
              ? `${formatDpwPlacementBreakdown(detailState.region, terms.dai)} • ${formatNumberId(detailState.region.daiAktif)} aktif dari ${formatNumberId(detailState.region.totalDai)} ${terms.daiLong}`
              : `${getSubRegionTypeLabel(detailState.region.subRegionType)} • Provinsi ${detailState.region.provinsi} • ${formatNumberId(detailState.region.daiAktif)} aktif dari ${formatNumberId(detailState.region.totalDai)} ${terms.daiLong}`
            : undefined
        }
        headerExtra={
          detailState ? (
            <button
              type="button"
              onClick={() => handleExportRegionExcel(detailState.region)}
              className="btn-secondary !min-h-0 py-1.5 px-2.5 text-xs"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Unduh Excel</span>
            </button>
          ) : undefined
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setDetailState(null)}
              className="btn-secondary text-xs py-2 px-4"
            >
              Tutup
            </button>
          </div>
        }
      >
        {detailState && (
          <div className="space-y-4">
            {/* Ringkasan Angka Wilayah */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5">
              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  {terms.daiLong} Aktif / Total
                </div>
                <div className="text-base font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {formatNumberId(detailState.region.daiAktif)} / {formatNumberId(detailState.region.totalDai)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Melapor: {formatNumberId(detailState.region.daiMelapor)} • Terverif:{' '}
                  {formatNumberId(detailState.region.daiTerverifikasi)}
                </div>
              </div>

              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Tanggungan DPW / DPD
                </div>
                <div className="text-base font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                  {formatRupiah(detailState.region.totalTanggunganDpwDpd)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {formatNumberId(detailState.region.jumlahDaiTertanggungDpwDpd)} {terms.dai} • Lajnah:{' '}
                  {formatCompactRp(detailState.region.totalTanggunganLajnah)}
                </div>
              </div>

              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Rata-rata Kinerja
                </div>
                <div className="flex items-center gap-1.5 mt-0.5">
                  <span className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {detailState.region.jumlahDaiDinilai > 0
                      ? formatScoreId(detailState.region.rataRataKinerja)
                      : '-'}
                  </span>
                  <DeltaBadge
                    delta={detailState.region.deltaKinerja}
                    formatter={(v) => formatScoreId(v)}
                  />
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Dari {formatNumberId(detailState.region.jumlahDaiDinilai)} {terms.dai} dinilai
                </div>
              </div>

              <div
                className="rounded-xl p-3 border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Rata-rata &amp; Total Kafalah
                </div>
                <div className="text-base font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(detailState.region.rataRataKafalah)}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Total: {formatRupiah(detailState.region.totalKafalah)}
                </div>
              </div>
            </div>

            {/* Info Pengurus Wilayah/Daerah dari DB DPW/DPD (jika tersedia) */}
            {detailState.region.pengurusInfo &&
              (detailState.region.pengurusInfo.namaKetua ||
                detailState.region.pengurusInfo.namaSekretaris) && (
                <div
                  className="rounded-xl p-3 border flex flex-wrap items-center gap-x-4 gap-y-1.5 text-[11px]"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <span
                    className="inline-flex items-center gap-1.5 font-bold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <UserCheck className="h-3.5 w-3.5" />
                    <span>Pengurus (DB DPW/DPD):</span>
                  </span>
                  {detailState.region.pengurusInfo.namaKetua && (
                    <span style={{ color: 'var(--text-primary)' }}>
                      Ketua: <strong>{detailState.region.pengurusInfo.namaKetua}</strong>
                      {detailState.region.pengurusInfo.waKetua ? (
                        <span className="font-mono-code ml-1" style={{ color: 'var(--text-muted)' }}>
                          ({detailState.region.pengurusInfo.waKetua})
                        </span>
                      ) : null}
                    </span>
                  )}
                  {detailState.region.pengurusInfo.namaSekretaris && (
                    <span style={{ color: 'var(--text-primary)' }}>
                      Sekretaris: <strong>{detailState.region.pengurusInfo.namaSekretaris}</strong>
                      {detailState.region.pengurusInfo.waSekretaris ? (
                        <span className="font-mono-code ml-1" style={{ color: 'var(--text-muted)' }}>
                          ({detailState.region.pengurusInfo.waSekretaris})
                        </span>
                      ) : null}
                    </span>
                  )}
                </div>
              )}

            {/* Rincian Pihak Penanggung (jika ada) */}
            {detailState.region.pihakPenanggungSummary.length > 0 && (
              <div
                className="rounded-xl p-3 border flex flex-wrap items-center gap-2"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                  Rincian Pihak Penanggung:
                </span>
                {detailState.region.pihakPenanggungSummary.map((p) => (
                  <span
                    key={p.nama}
                    className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-semibold border"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <span>{p.nama}</span>
                    <span className="font-extrabold" style={{ color: 'var(--accent-primary)' }}>
                      {formatRupiah(p.totalNominal)}
                    </span>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      ({p.jumlahDai})
                    </span>
                  </span>
                ))}
              </div>
            )}

            {/* Sub-tab di dalam Modal */}
            <div
              className="flex flex-wrap items-center gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {[
                {
                  id: 'dai' as const,
                  label: `Daftar Nama ${terms.dai} (${formatNumberId(detailState.region.totalDai)})`,
                  icon: Users,
                },
                {
                  id: 'indikator' as const,
                  label: `Capaian Indikator Kinerja (${detailState.region.indicators.length})`,
                  icon: BarChart3,
                },
                {
                  id: 'tren' as const,
                  label: `Tren Kinerja & Kafalah (${detailState.region.trendPoints.length} Bln)`,
                  icon: TrendingUp,
                },
              ].map((t) => {
                const Icon = t.icon;
                const active = detailState.tab === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setDetailState((prev) => (prev ? { ...prev, tab: t.id } : null))}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>

            {/* SUB-TAB 1: DAFTAR NAMA DAI */}
            {detailState.tab === 'dai' && (
              <div className="space-y-3">
                <div className="flex flex-col sm:flex-row gap-2 sm:items-center justify-between">
                  <div className="relative flex-1 max-w-md">
                    <Search
                      className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      value={modalSearch}
                      onChange={(e) => setModalSearch(e.target.value)}
                      placeholder={`Cari nama ${terms.dai}, ID, DPD, atau pihak penanggung...`}
                      className="input-field !pl-9 text-xs"
                    />
                  </div>
                  <div className="flex flex-wrap items-center gap-1">
                    {(
                      [
                        { id: 'ALL', label: 'Semua' },
                        { id: 'AKTIF', label: 'Aktif' },
                        { id: 'NONAKTIF', label: 'Nonaktif' },
                        { id: 'TERTANGGUNG', label: 'Ada Tanggungan' },
                        { id: 'MELAPOR', label: 'Melapor' },
                        ...(detailState.region.regionType === 'dpw' && detailState.region.jumlahDaiDpd > 0
                          ? [{ id: 'DPD' as const, label: `DPD (${detailState.region.jumlahDaiDpd})` }]
                          : []),
                        ...(detailState.region.regionType === 'dpw' && detailState.region.jumlahDaiNonDpd > 0
                          ? [{ id: 'NON_DPD' as const, label: `Non DPD (${detailState.region.jumlahDaiNonDpd})` }]
                          : []),
                        ...(detailState.region.regionType === 'dpw' && detailState.region.jumlahDaiDpw > 0
                          ? [{ id: 'DPW' as const, label: `DPW (${detailState.region.jumlahDaiDpw})` }]
                          : []),
                        ...(detailState.region.regionType === 'dpw' && detailState.region.jumlahDaiNonDpw > 0
                          ? [{ id: 'NON_DPW' as const, label: `Non DPW (${detailState.region.jumlahDaiNonDpw})` }]
                          : []),
                        ...(detailState.region.regionType === 'dpw' && detailState.region.jumlahDaiUnitLain > 0
                          ? [{ id: 'LAINNYA' as const, label: `Unit Lain (${detailState.region.jumlahDaiUnitLain})` }]
                          : []),
                      ] as const
                    ).map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        onClick={() => setModalDaiFilter(f.id)}
                        className="rounded-lg px-2.5 py-1 text-[11px] font-semibold border cursor-pointer"
                        style={{
                          backgroundColor:
                            modalDaiFilter === f.id ? 'var(--accent-primary)' : 'var(--bg-surface)',
                          color:
                            modalDaiFilter === f.id
                              ? 'var(--accent-on-primary)'
                              : 'var(--text-secondary)',
                          borderColor:
                            modalDaiFilter === f.id
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                        }}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-left border-collapse min-w-[820px]">
                    <thead>
                      <tr
                        className="text-[10px] font-bold uppercase tracking-wide border-b"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <th className="px-3 py-2.5">Nama {terms.dai} &amp; Penempatan</th>
                        <th className="px-3 py-2.5 text-center">Status</th>
                        <th className="px-3 py-2.5 text-center">Nilai Kinerja</th>
                        <th className="px-3 py-2.5 text-right">Tanggungan DPW/DPD</th>
                        <th className="px-3 py-2.5 text-right">Tanggungan Lajnah</th>
                        <th className="px-3 py-2.5 text-right">Total Kafalah</th>
                        <th className="px-3 py-2.5 text-right">Indikator</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {modalFilteredDaiList.length === 0 ? (
                        <tr>
                          <td
                            colSpan={7}
                            className="px-4 py-8 text-center text-xs"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            Tidak ada {terms.dai} yang sesuai filter.
                          </td>
                        </tr>
                      ) : (
                        modalFilteredDaiList.map((d) => {
                          const isExpanded = Boolean(expandedDaiIds[d.daiId]);
                          const activeInds =
                            d.effectiveEvaluation?.indicatorBreakdown.filter((b) => b.aktif) || [];
                          return (
                            <React.Fragment key={d.daiId}>
                              <tr className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]">
                                <td className="px-3 py-2.5 align-top">
                                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                                    {d.namaDai}
                                  </div>
                                  <div className="text-[10px] mt-0.5 flex flex-wrap items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                                    <span className="font-mono-code font-semibold">{d.daiId}</span>
                                    <span>• {d.penempatanLabel}</span>
                                    {(() => {
                                      const st = getPlacementBadgeStyle(d.placementCategory);
                                      const badgeText =
                                        d.placementCategory === 'non_dpd'
                                          ? 'Non DPD'
                                          : d.placementCategory === 'non_dpw'
                                            ? 'Non DPW'
                                            : d.unitPenempatan || getPlacementCategoryLabel(d.placementCategory);
                                      return (
                                        <span
                                          className="inline-flex items-center rounded px-1.5 py-0.25 text-[9.5px] font-bold border"
                                          style={{
                                            backgroundColor: st.bg,
                                            color: st.color,
                                            borderColor: st.border,
                                          }}
                                          title={
                                            d.placementCategory === 'non_dpd' || d.placementCategory === 'non_dpw'
                                              ? `Unit di SAPADAI: ${d.unitPenempatan || '-'} • Status dari DB DPW/DPD: ${getPlacementCategoryLabel(d.placementCategory)}`
                                              : undefined
                                          }
                                        >
                                          {badgeText}
                                        </span>
                                      );
                                    })()}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 align-top text-center">
                                  <span
                                    className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold"
                                    style={{
                                      backgroundColor: d.isAktif
                                        ? 'rgba(22, 163, 74, 0.12)'
                                        : 'rgba(100, 116, 139, 0.15)',
                                      color: d.isAktif ? '#15803d' : 'var(--text-muted)',
                                    }}
                                  >
                                    {d.statusKeaktifan}
                                  </span>
                                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                    {d.calc.hasReport ? d.calc.verifikasiStatus : 'Belum Lapor'}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 align-top text-center">
                                  <div className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                    {d.effectiveEvaluation ? formatScoreId(d.effectiveNilaiKinerja) : '-'}
                                  </div>
                                  {d.effectiveEvaluation && (() => {
                                    const lvlCls = getLevelColorClasses(d.effectiveEvaluation.level.color);
                                    return (
                                      <span
                                        className={`mt-0.5 inline-flex rounded px-1.5 py-0.5 text-[9px] font-bold border ${lvlCls.bg} ${lvlCls.text} ${lvlCls.border}`}
                                      >
                                        {d.effectiveEvaluation.level.nama.split('—')[0].trim()}
                                      </span>
                                    );
                                  })()}
                                </td>
                                <td className="px-3 py-2.5 align-top text-right">
                                  <div
                                    className="text-xs font-extrabold tabular-nums"
                                    style={{
                                      color:
                                        d.tanggunganDpwDpdRp > 0 || d.isFullTanggungan
                                          ? 'var(--accent-primary)'
                                          : 'var(--text-muted)',
                                    }}
                                  >
                                    {formatRupiah(d.tanggunganDpwDpdRp)}
                                  </div>
                                  {d.isFullTanggungan && (
                                    <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mt-0.5">
                                      Full 100%
                                    </span>
                                  )}
                                  {d.tanggunganPihakLainNames.length > 0 && (
                                    <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                      {d.tanggunganPihakLainNames.join(', ')}
                                    </div>
                                  )}
                                  {(d.tanggunganPersaudaraanRp > 0 || d.isFullPersaudaraan) && (
                                    <div className="text-[10px] tabular-nums" style={{ color: '#0284c7' }}>
                                      Persaudaraan: {formatRupiah(d.tanggunganPersaudaraanRp)}
                                      {d.isFullPersaudaraan ? ' (Full 100%)' : ''}
                                    </div>
                                  )}
                                </td>
                                <td className="px-3 py-2.5 align-top text-right">
                                  <div className="text-xs font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                    {formatRupiah(d.calc.tanggunganDpp)}
                                  </div>
                                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                    Disalurkan: {formatCompactRp(d.calc.kafalahDisalurkan)}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 align-top text-right">
                                  <div className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                    {formatRupiah(d.calc.totalKafalah)}
                                  </div>
                                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    {d.calc.statusPenyaluran}
                                  </div>
                                </td>
                                <td className="px-3 py-2.5 align-top text-right">
                                  <button
                                    type="button"
                                    disabled={activeInds.length === 0}
                                    onClick={() =>
                                      setExpandedDaiIds((prev) => ({
                                        ...prev,
                                        [d.daiId]: !prev[d.daiId],
                                      }))
                                    }
                                    className="btn-secondary !min-h-0 py-1 px-2 text-[10px] disabled:opacity-40"
                                  >
                                    {isExpanded ? 'Tutup' : 'Capaian'}
                                  </button>
                                </td>
                              </tr>
                              {isExpanded && activeInds.length > 0 && (
                                <tr>
                                  <td
                                    colSpan={7}
                                    className="px-4 py-3"
                                    style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                                  >
                                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                      {activeInds.map((ind) => (
                                        <div
                                          key={ind.key}
                                          className="rounded-lg p-2 border text-[11px]"
                                          style={{
                                            backgroundColor: 'var(--bg-surface)',
                                            borderColor: 'var(--border-subtle)',
                                          }}
                                        >
                                          <div className="font-semibold truncate" style={{ color: 'var(--text-secondary)' }}>
                                            {ind.label}
                                          </div>
                                          <div className="flex items-baseline justify-between mt-0.5 tabular-nums">
                                            <span className="font-extrabold" style={{ color: 'var(--text-primary)' }}>
                                              {ind.aktual} / {ind.target} {ind.satuan}
                                            </span>
                                            <span className="text-[10px] font-bold" style={{ color: 'var(--accent-primary)' }}>
                                              {ind.capaianPct.toFixed(0)}%
                                            </span>
                                          </div>
                                        </div>
                                      ))}
                                    </div>
                                  </td>
                                </tr>
                              )}
                            </React.Fragment>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* SUB-TAB 2: CAPAIAN PER INDIKATOR KINERJA */}
            {detailState.tab === 'indikator' && (
              <div className="space-y-4">
                <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-left border-collapse min-w-[640px]">
                    <thead>
                      <tr
                        className="text-[10px] font-bold uppercase tracking-wide border-b"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <th className="px-3 py-2.5">Indikator Kinerja</th>
                        <th className="px-3 py-2.5 text-center">Target Standar</th>
                        <th className="px-3 py-2.5 text-right">Total Aktual Wilayah</th>
                        <th className="px-3 py-2.5 text-right">Rata-rata / Pelapor</th>
                        <th className="px-3 py-2.5 text-center w-48">Rata-rata Capaian</th>
                        <th className="px-3 py-2.5 text-right">Rata-rata Poin</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {detailState.region.indicators.map((ind) => {
                        const pct = Math.min(100, Math.max(0, ind.avgCapaianPct));
                        return (
                          <tr key={ind.key}>
                            <td className="px-3 py-2.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                              {ind.label}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-center tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                              {formatNumberId(ind.target)} {ind.satuan}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {formatNumberId(ind.totalAktual)} {ind.satuan}
                            </td>
                            <td className="px-3 py-2.5 text-xs text-right font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                              {ind.avgAktual.toFixed(1).replace('.', ',')} {ind.satuan}
                            </td>
                            <td className="px-3 py-2.5">
                              <div className="flex items-center gap-2">
                                <div
                                  className="h-2 flex-1 rounded-full overflow-hidden"
                                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                                >
                                  <div
                                    className="h-full rounded-full"
                                    style={{
                                      width: `${pct}%`,
                                      backgroundColor:
                                        ind.avgCapaianPct >= 85
                                          ? '#16a34a'
                                          : ind.avgCapaianPct >= 60
                                            ? '#d97706'
                                            : '#e11d48',
                                    }}
                                  />
                                </div>
                                <span className="text-xs font-extrabold tabular-nums w-12 text-right">
                                  {ind.avgCapaianPct.toFixed(1).replace('.', ',')}%
                                </span>
                              </div>
                            </td>
                            <td className="px-3 py-2.5 text-xs text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {formatScoreId(ind.avgSkor)}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {detailState.region.karyaUnggulan.length > 0 && (
                  <div className="space-y-2">
                    <h4 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                      Capaian Karya Unggulan Dakwah
                    </h4>
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
                      {detailState.region.karyaUnggulan.map((k) => (
                        <div
                          key={k.key}
                          className="rounded-xl p-3 border"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="text-[11px] font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {k.label}
                          </div>
                          <div className="text-base font-extrabold tabular-nums mt-1" style={{ color: 'var(--accent-primary)' }}>
                            {formatNumberId(k.totalJumlah)}{' '}
                            <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {k.satuan}
                            </span>
                          </div>
                          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {k.jumlahDaiBerkarya} {terms.dai} • Bonus {formatCompactRp(k.totalBonusRp)}
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* SUB-TAB 3: TREN KINERJA & KAFALAH WILAYAH */}
            {detailState.tab === 'tren' && (
              <div className="space-y-4">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart
                      data={detailState.region.trendPoints}
                      margin={{ top: 10, right: 12, left: 4, bottom: 4 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="rgba(148,163,184,0.25)" />
                      <XAxis
                        dataKey="shortLabel"
                        tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                      />
                      <YAxis
                        yAxisId="left"
                        domain={[0, 100]}
                        tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                        width={36}
                      />
                      <YAxis
                        yAxisId="right"
                        orientation="right"
                        tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                        tickFormatter={(v) => formatCompactRp(Number(v) || 0)}
                        width={62}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: 'var(--bg-popover)',
                          borderColor: 'var(--border-subtle)',
                          borderRadius: 12,
                          fontSize: 12,
                        }}
                        formatter={(value: unknown, name: unknown) => {
                          const num = Number(value) || 0;
                          const label = String(name || '');
                          if (label.includes('Kinerja')) return [formatScoreId(num), label];
                          return [formatRupiah(num), label];
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11 }} />
                      <Bar
                        yAxisId="right"
                        dataKey="rataRataKafalah"
                        name="Rata-rata Kafalah"
                        fill="#0284c7"
                        radius={[6, 6, 0, 0]}
                        maxBarSize={36}
                        fillOpacity={0.82}
                      />
                      <Line
                        yAxisId="left"
                        type="monotone"
                        dataKey="rataRataKinerja"
                        name="Rata-rata Nilai Kinerja"
                        stroke="#059669"
                        strokeWidth={2.5}
                        dot={{ r: 4 }}
                      />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>

                <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-left border-collapse min-w-[680px]">
                    <thead>
                      <tr
                        className="text-[10px] font-bold uppercase tracking-wide border-b"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <th className="px-3 py-2">Periode</th>
                        <th className="px-3 py-2 text-center">Aktif / Melapor</th>
                        <th className="px-3 py-2 text-center">Rata-rata Kinerja</th>
                        <th className="px-3 py-2 text-right">Tanggungan DPW/DPD</th>
                        <th className="px-3 py-2 text-right">Rata-rata Kafalah</th>
                        <th className="px-3 py-2 text-right">Total Kafalah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {[...detailState.region.trendPoints].reverse().map((tp) => (
                        <tr key={tp.ym}>
                          <td className="px-3 py-2 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                            {formatShortYmLabel(tp.ym)}
                          </td>
                          <td className="px-3 py-2 text-xs text-center tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatNumberId(tp.daiAktif)} / {formatNumberId(tp.daiMelapor)}
                          </td>
                          <td className="px-3 py-2 text-xs text-center font-extrabold tabular-nums" style={{ color: '#15803d' }}>
                            {tp.daiMelapor > 0 ? formatScoreId(tp.rataRataKinerja) : '-'}
                          </td>
                          <td className="px-3 py-2 text-xs text-right font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                            {formatRupiah(tp.totalTanggunganDpwDpd)}
                          </td>
                          <td className="px-3 py-2 text-xs text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            {formatRupiah(tp.rataRataKafalah)}
                          </td>
                          <td className="px-3 py-2 text-xs text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatRupiah(tp.totalKafalah)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
          </div>
        )}
      </AppModal>

      {/* ====================================================================
          MODAL PENGATURAN SUMBER SPREADSHEET MASTER DPW / DPD (SUPER ADMIN)
         ==================================================================== */}
      <AppModal
        open={masterConfigOpen}
        onClose={() => !masterSaving && setMasterConfigOpen(false)}
        maxWidthClass="max-w-xl"
        title="Sumber Spreadsheet Database DPW & DPD"
        subtitle="Status terbentuk/belum terbentuk (DPW/Non DPW & DPD/Non DPD) diambil otomatis secara realtime dari spreadsheet ini."
      >
        <form onSubmit={handleSaveMasterConfig} className="space-y-4 text-xs">
          <label
            className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <input
              type="checkbox"
              checked={cfgEnabled}
              onChange={(e) => setCfgEnabled(e.target.checked)}
              className="mt-0.5 rounded"
            />
            <div>
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                Aktifkan Sinkronisasi Realtime DB DPW &amp; DPD
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Hanya mengatur klasifikasi DPW / Non DPW dan DPD / Non DPD. Unit lain (Pondok, STIBA, WIZ, Eksternal, dll.) tetap berjalan seperti biasa.
              </div>
            </div>
          </label>

          <div>
            <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
              ID atau URL Google Spreadsheet Sumber
            </label>
            <input
              type="text"
              value={cfgSpreadsheetId}
              onChange={(e) => setCfgSpreadsheetId(e.target.value)}
              placeholder="1Stw9GsN1wmwq4KZuyZHH24NhiOcqrrZGpXx9n1lV6Hw"
              className="input-field w-full px-3 py-2 font-mono-code text-xs"
              required
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Tab DPW
              </label>
              <input
                type="text"
                value={cfgDpwSheetName}
                onChange={(e) => setCfgDpwSheetName(e.target.value)}
                placeholder="DPW"
                className="input-field w-full px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Tab DPD
              </label>
              <input
                type="text"
                value={cfgDpdSheetName}
                onChange={(e) => setCfgDpdSheetName(e.target.value)}
                placeholder="DPD"
                className="input-field w-full px-3 py-2 text-xs"
                required
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Cache (Menit)
              </label>
              <input
                type="number"
                min={1}
                max={60}
                value={cfgCacheMinutes}
                onChange={(e) => setCfgCacheMinutes(Number(e.target.value) || 5)}
                className="input-field w-full px-3 py-2 text-xs tabular-nums"
              />
            </div>
          </div>

          <div
            className="rounded-xl p-3 border text-[11px] leading-relaxed space-y-1"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
              Struktur Kolom yang Dibaca Otomatis:
            </div>
            <div>
              • Tab <strong>DPW</strong>: <code>id</code>, <code>nama provinsi</code>, <code>status</code> (isi <code>dpw</code> = terbentuk, kosong = Non DPW), <code>nama ketua</code>, <code>nama sekretaris</code>.
            </div>
            <div>
              • Tab <strong>DPD</strong>: <code>id</code>, <code>nama kabupaten/kota</code>, <code>nama provinsi</code>, <code>stat</code> (isi <code>dpd</code> = terbentuk, kosong = Non DPD), <code>nama ketua</code>, <code>nama sekretaris</code>.
            </div>
            <div style={{ color: 'var(--text-muted)' }}>
              Pastikan akun Google pemilik Apps Script SAPADAI memiliki minimal akses <strong>Lihat (Viewer)</strong> pada spreadsheet tersebut.
            </div>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={() => setMasterConfigOpen(false)}
              disabled={masterSaving}
              className="btn-secondary text-xs py-2 px-4"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={masterSaving}
              className="btn-primary text-xs py-2 px-4 disabled:opacity-60"
            >
              <Database className={`h-3.5 w-3.5 ${masterSaving ? 'animate-pulse' : ''}`} />
              <span>{masterSaving ? 'Menyimpan & Menyinkronkan...' : 'Simpan & Sinkronkan'}</span>
            </button>
          </div>
        </form>
      </AppModal>
        </>
      )}
    </div>
  );
};
