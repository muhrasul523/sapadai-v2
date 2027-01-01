import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Award,
  Banknote,
  BarChart3,
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileCheck2,
  Handshake,
  ListChecks,
  Lock,
  LogOut,
  MapPin,
  Megaphone,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Star,
  Table2,
  TrendingUp,
  UserCheck,
  Users,
  Wallet,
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
import { AppModal } from '../components/AppModal';
import {
  PeriodRangeControlBar,
  type DisplayViewMode,
} from '../components/PeriodRangeControlBar';
import { SearchableSelect } from '../components/WilayahPicker';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import type {
  HistoricalArchiveRecord,
  KafalahPenyaluranStatus,
  MonitoringDaiUser,
  MonitoringDataPayload,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, formatRupiah, roundToRibuan } from '../utils/formatters';
import {
  buildHistoricalKafalahRow,
  resolveMonthsByRangePreset,
  type PeriodRangePreset,
} from '../utils/historicalArchiveHelpers';
import {
  buildLatestReportMaps,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import { formatYearMonthId } from '../utils/kafalahTanggunganHelpers';
import {
  DEFAULT_KINERJA_SCORING_CONFIG,
  formatScoreId,
  getLevelColorClasses,
  normalizeKinerjaScoringConfig,
} from '../utils/kinerjaScoring';
import { toDriveImagePreviewUrl } from '../utils/kinerjaHelpers';
import {
  MonitoringAllDaiNumericTab,
  MonitoringPerDaiTrendSection,
} from './MonitoringAnalyticsTabs';

interface MonitoringPortalPageProps {
  onExitToMain: () => void;
}

function toPseudoUserAccount(u: MonitoringDaiUser): UserAccount {
  return {
    id: u.id,
    namaLengkap: u.namaLengkap,
    gender: u.gender === 'P' ? 'P' : 'L',
    role: u.gender === 'P' ? 'daiyah' : 'dai',
    roles: [u.gender === 'P' ? 'daiyah' : 'dai'],
    whatsapp: '',
    email: '',
    statusKeaktifan: (u.statusKeaktifan as UserAccount['statusKeaktifan']) || 'Aktif',
    akunTerverifikasi: true,
    passwordUpdatedAt: '',
    provinsiPenempatan: u.provinsiPenempatan,
    kabupatenPenempatan: u.kabupatenPenempatan,
    kecamatanPenempatan: u.kecamatanPenempatan,
    unitPenempatan: u.unitPenempatan,
    kategoriWilayah: u.kategoriWilayah as UserAccount['kategoriWilayah'],
    skPenempatan: u.skPenempatan,
    nomorSK: u.nomorSK || '',
    tanggalSK: u.tanggalSK || '',
    tanggalMutasi: u.tanggalMutasi,
    profil: u.profil as UserAccount['profil'],
  };
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return 'D';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

function toNum(v: unknown): number {
  if (typeof v === 'number') return Number.isFinite(v) ? v : 0;
  const cleaned = String(v ?? '')
    .trim()
    .replace(',', '.');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

function splitReportLines(raw?: string | null): string[] {
  return String(raw || '')
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean);
}

function parseApprovalUrls(raw?: string | null): string[] {
  return String(raw || '')
    .split(/[\n,]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s));
}

interface KafalahSourceEntry {
  label: string;
  nominal: number;
  isFull: boolean;
  keterangan?: string;
}

interface MonitoringKafalahSources {
  totalKafalah: number;
  tanggunganLajnah: number;
  persaudaraan: number;
  persaudaraanItems: KafalahSourceEntry[];
  tanggunganDpw: number;
  tanggunganDpwItems: KafalahSourceEntry[];
  tanggunganDpd: number;
  tanggunganDpdItems: KafalahSourceEntry[];
  tanggunganLainnya: number;
  tanggunganLainnyaItems: KafalahSourceEntry[];
  totalNonLajnah: number;
  terbayarkanLajnah: number;
  sisaLajnah: number;
  lebihBayarLajnah: number;
  statusPenyaluran: KafalahPenyaluranStatus;
  summaryLabels: string[];
}

function classifyTanggunganPihak(pihakRaw?: string | null): 'dpw' | 'dpd' | 'lainnya' {
  const s = String(pihakRaw || '').trim().toLowerCase();
  if (!s) return 'lainnya';
  if (/\bdpw\b|wilayah|provinsi/.test(s)) return 'dpw';
  if (/\bdpd\b|daerah|kabupaten|kota/.test(s)) return 'dpd';
  return 'lainnya';
}

function extractMonitoringKafalahSources(calc: DaiKafalahCalculationRow): MonitoringKafalahSources {
  const hidden = Boolean(calc.nilaiTersembunyiBelumVerifikasi);
  const totalKafalah = hidden ? 0 : calc.totalKafalah;
  const tanggunganLajnah = hidden ? 0 : calc.tanggunganDpp;
  const persaudaraan = hidden ? 0 : calc.tanggunganPersaudaraan;

  const persaudaraanItems: KafalahSourceEntry[] = [];
  if (!hidden && persaudaraan > 0) {
    const rules = calc.persaudaraanRulesList || [];
    if (rules.length > 0) {
      const fixedSum = rules
        .filter((r) => !r.isFullTanggungan)
        .reduce((s, r) => s + roundToRibuan(Number(r.nominal) || 0), 0);
      const fullRules = rules.filter((r) => Boolean(r.isFullTanggungan));
      const fullShare =
        fullRules.length > 0
          ? roundToRibuan(Math.max(0, persaudaraan - fixedSum) / fullRules.length)
          : 0;
      rules.forEach((r) => {
        const wilayah =
          r.persaudaraanNamaWilayah ||
          r.persaudaraanKabupaten ||
          r.persaudaraanProvinsi ||
          r.pihakPenanggung ||
          '';
        const tingkat = r.persaudaraanTingkat ? `${r.persaudaraanTingkat} ` : '';
        const label = `Persaudaraan ${tingkat}${wilayah}`.trim() || 'Persaudaraan';
        const nom = r.isFullTanggungan ? fullShare : roundToRibuan(Number(r.nominal) || 0);
        persaudaraanItems.push({
          label,
          nominal: nom,
          isFull: Boolean(r.isFullTanggungan),
          keterangan: r.keterangan || undefined,
        });
      });
    } else {
      persaudaraanItems.push({
        label: 'Persaudaraan',
        nominal: persaudaraan,
        isFull: Boolean(calc.isFullPersaudaraan),
      });
    }
  }

  const tanggunganDpwItems: KafalahSourceEntry[] = [];
  const tanggunganDpdItems: KafalahSourceEntry[] = [];
  const tanggunganLainnyaItems: KafalahSourceEntry[] = [];

  if (!hidden && calc.tanggunganPihakLain > 0) {
    const rules = calc.tanggunganRulesList || [];
    if (rules.length > 0) {
      const fixedSum = rules
        .filter((r) => !r.isFullTanggungan)
        .reduce((s, r) => s + roundToRibuan(Number(r.nominal) || 0), 0);
      const fullRules = rules.filter((r) => Boolean(r.isFullTanggungan));
      const fullShare =
        fullRules.length > 0
          ? roundToRibuan(Math.max(0, calc.tanggunganPihakLain - fixedSum) / fullRules.length)
          : 0;
      rules.forEach((r) => {
        const pihak = String(r.pihakPenanggung || '').trim() || 'Pihak Lainnya';
        const bucket = classifyTanggunganPihak(pihak);
        const nom = r.isFullTanggungan ? fullShare : roundToRibuan(Number(r.nominal) || 0);
        const entry: KafalahSourceEntry = {
          label: pihak,
          nominal: nom,
          isFull: Boolean(r.isFullTanggungan),
          keterangan: r.keterangan || undefined,
        };
        if (bucket === 'dpw') tanggunganDpwItems.push(entry);
        else if (bucket === 'dpd') tanggunganDpdItems.push(entry);
        else tanggunganLainnyaItems.push(entry);
      });
    } else {
      tanggunganLainnyaItems.push({
        label: 'Tanggungan Lainnya',
        nominal: calc.tanggunganPihakLain,
        isFull: Boolean(calc.isFullTanggungan),
      });
    }
  }

  const tanggunganDpw = tanggunganDpwItems.reduce((s, i) => s + i.nominal, 0);
  const tanggunganDpd = tanggunganDpdItems.reduce((s, i) => s + i.nominal, 0);
  const tanggunganLainnya = tanggunganLainnyaItems.reduce((s, i) => s + i.nominal, 0);
  const totalNonLajnah = persaudaraan + tanggunganDpw + tanggunganDpd + tanggunganLainnya;

  const summaryLabels: string[] = [];
  if (tanggunganLajnah > 0) summaryLabels.push(`Lajnah ${formatRupiah(tanggunganLajnah)}`);
  if (persaudaraan > 0) summaryLabels.push(`Persaudaraan ${formatRupiah(persaudaraan)}`);
  if (tanggunganDpw > 0) summaryLabels.push(`DPW ${formatRupiah(tanggunganDpw)}`);
  if (tanggunganDpd > 0) summaryLabels.push(`DPD ${formatRupiah(tanggunganDpd)}`);
  if (tanggunganLainnya > 0) summaryLabels.push(`Lainnya ${formatRupiah(tanggunganLainnya)}`);

  return {
    totalKafalah,
    tanggunganLajnah,
    persaudaraan,
    persaudaraanItems,
    tanggunganDpw,
    tanggunganDpwItems,
    tanggunganDpd,
    tanggunganDpdItems,
    tanggunganLainnya,
    tanggunganLainnyaItems,
    totalNonLajnah,
    terbayarkanLajnah: calc.kafalahDisalurkan,
    sisaLajnah: calc.kafalahBelumTersalurkan,
    lebihBayarLajnah: calc.kafalahLebihDisalurkan,
    statusPenyaluran: calc.statusPenyaluran,
    summaryLabels,
  };
}

function getPenyaluranBadgeStyle(status: KafalahPenyaluranStatus): {
  bg: string;
  text: string;
  border: string;
} {
  switch (status) {
    case 'Lunas':
      return {
        bg: 'rgba(16, 185, 129, 0.14)',
        text: '#047857',
        border: 'rgba(16, 185, 129, 0.35)',
      };
    case 'Sebagian':
      return {
        bg: 'rgba(245, 158, 11, 0.15)',
        text: '#b45309',
        border: 'rgba(245, 158, 11, 0.38)',
      };
    case 'Ditanggung Daerah':
      return {
        bg: 'rgba(14, 165, 233, 0.14)',
        text: '#0369a1',
        border: 'rgba(14, 165, 233, 0.35)',
      };
    case 'Belum Disalurkan':
      return {
        bg: 'rgba(239, 68, 68, 0.12)',
        text: '#b91c1c',
        border: 'rgba(239, 68, 68, 0.32)',
      };
    default:
      return {
        bg: 'rgba(148, 163, 184, 0.14)',
        text: '#475569',
        border: 'rgba(148, 163, 184, 0.35)',
      };
  }
}

function getCurrentWitaYearMonth(): { nowYm: string; prevYm: string; day: number } {
  const nowWita = new Date(Date.now() + 8 * 3600 * 1000);
  const yr = nowWita.getUTCFullYear();
  const mo = nowWita.getUTCMonth() + 1;
  const day = nowWita.getUTCDate();
  const nowYm = `${yr}-${String(mo).padStart(2, '0')}`;
  const prevYr = mo === 1 ? yr - 1 : yr;
  const prevMo = mo === 1 ? 12 : mo - 1;
  const prevYm = `${prevYr}-${String(prevMo).padStart(2, '0')}`;
  return { nowYm, prevYm, day };
}

function resolveSmartDefaultMonth(data: MonitoringDataPayload): string {
  const { nowYm, prevYm, day } = getCurrentWitaYearMonth();
  const reportMaps = buildLatestReportMaps(data.reports || []);
  const populated = new Set<string>();
  reportMaps.byDaiAndYm.forEach((_rep, compositeKey) => {
    const ym = compositeKey.split('::')[1] || '';
    if (/^\d{4}-\d{2}$/.test(ym) && ym <= nowYm) populated.add(ym);
  });
  (data.penyaluranList || []).forEach((s) => {
    const ym = String(s.bulan || '').trim().slice(0, 7);
    if (/^\d{4}-\d{2}$/.test(ym) && ym <= nowYm) populated.add(ym);
  });
  (data.historicalArchive || []).forEach((h) => {
    const ym = String(h.bulanYm || '').trim();
    if (/^\d{4}-\d{2}$/.test(ym) && ym <= nowYm) populated.add(ym);
  });
  const sortedPop = Array.from(populated).sort((a, b) => b.localeCompare(a));
  if (sortedPop.length > 0) return sortedPop[0];
  if (data.selectedMonth && /^\d{4}-\d{2}$/.test(data.selectedMonth) && data.selectedMonth <= nowYm) {
    return data.selectedMonth;
  }
  const nonFuture = (data.months || [])
    .filter((ym) => /^\d{4}-\d{2}$/.test(ym) && ym <= nowYm)
    .sort((a, b) => b.localeCompare(a));
  if (nonFuture.length > 0) {
    if (day <= 10 && nonFuture.includes(prevYm)) return prevYm;
    return nonFuture[0];
  }
  return day <= 10 ? prevYm : nowYm;
}

type ReportStatusCategory = 'DITERIMA' | 'MENUNGGU' | 'DITOLAK' | 'BELUM';

function getReportStatusCategory(calc: DaiKafalahCalculationRow): ReportStatusCategory {
  if (!calc.hasReport) return 'BELUM';
  if (calc.verifikasiStatus === 'Diterima') return 'DITERIMA';
  if (calc.verifikasiStatus === 'Ditolak') return 'DITOLAK';
  return 'MENUNGGU';
}

function getReportStatusBadge(calc: DaiKafalahCalculationRow): {
  category: ReportStatusCategory;
  label: string;
  shortLabel: string;
  bg: string;
  text: string;
  border: string;
} {
  const cat = getReportStatusCategory(calc);
  switch (cat) {
    case 'DITERIMA':
      return {
        category: cat,
        label: 'Diterima',
        shortLabel: 'Diterima',
        bg: 'rgba(16, 185, 129, 0.14)',
        text: '#047857',
        border: 'rgba(16, 185, 129, 0.35)',
      };
    case 'DITOLAK':
      return {
        category: cat,
        label: 'Revisi / Ditolak',
        shortLabel: 'Revisi',
        bg: 'rgba(239, 68, 68, 0.13)',
        text: '#b91c1c',
        border: 'rgba(239, 68, 68, 0.35)',
      };
    case 'MENUNGGU':
      return {
        category: cat,
        label: 'Menunggu Verifikasi',
        shortLabel: 'Menunggu',
        bg: 'rgba(245, 158, 11, 0.15)',
        text: '#b45309',
        border: 'rgba(245, 158, 11, 0.38)',
      };
    default:
      return {
        category: cat,
        label: 'Belum Mengisi',
        shortLabel: 'Belum',
        bg: 'rgba(148, 163, 184, 0.14)',
        text: '#475569',
        border: 'rgba(148, 163, 184, 0.35)',
      };
  }
}

export const MonitoringPortalPage: React.FC<MonitoringPortalPageProps> = ({ onExitToMain }) => {
  // Token sesi disimpan eksklusif di memori React (bukan localStorage/sessionStorage)
  const [authToken, setAuthToken] = useState<string>('');
  const [payload, setPayload] = useState<MonitoringDataPayload | null>(null);

  // Form Login
  const [waInput, setWaInput] = useState('');
  const [passwordInput, setPasswordInput] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loggingIn, setLoggingIn] = useState(false);
  const [loginError, setLoginError] = useState('');

  // State Dashboard Monitoring (Default: Dai Aktif Saja, untuk seluruh kelompok)
  const [selectedMonth, setSelectedMonth] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKabupaten, setFilterKabupaten] = useState('ALL');
  const [filterKelompok, setFilterKelompok] = useState('ALL');
  const [filterStatusLapor, setFilterStatusLapor] = useState<
    'ALL' | 'DITERIMA' | 'MENUNGGU' | 'DITOLAK' | 'BELUM'
  >('ALL');
  const [filterStatusAktif, setFilterStatusAktif] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [mainSectionMode, setMainSectionMode] = useState<'monthly' | 'rincian_semua' | 'trend'>('monthly');
  const [regionalRangePreset, setRegionalRangePreset] = useState<PeriodRangePreset>('6m');
  const [regionalCustomStartYm, setRegionalCustomStartYm] = useState('');
  const [regionalCustomEndYm, setRegionalCustomEndYm] = useState('');
  const [regionalViewMode, setRegionalViewMode] = useState<DisplayViewMode>('both');

  // Detail Modal
  const [detailDaiId, setDetailDaiId] = useState<string | null>(null);
  const [detailTab, setDetailTab] = useState<'kinerja' | 'kafalah' | 'riwayat'>('kinerja');
  const [daiHistoryRangePreset, setDaiHistoryRangePreset] = useState<PeriodRangePreset>('6m');
  const [daiHistoryCustomStartYm, setDaiHistoryCustomStartYm] = useState('');
  const [daiHistoryCustomEndYm, setDaiHistoryCustomEndYm] = useState('');
  const [daiHistoryViewMode, setDaiHistoryViewMode] = useState<DisplayViewMode>('both');

  const lastRefreshMsRef = useRef<number>(0);
  const refreshingRef = useRef<boolean>(false);

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoginError('');
    if (!waInput.trim() || !passwordInput.trim()) {
      setLoginError('Masukkan nomor WhatsApp dan kata sandi terlebih dahulu.');
      return;
    }
    setLoggingIn(true);
    try {
      const res = await apiService.monitoringLogin({
        wa: waInput.trim(),
        password: passwordInput,
      });
      if (res.ok && res.token && res.data) {
        setAuthToken(res.token);
        setPayload(res.data);
        setSelectedMonth(resolveSmartDefaultMonth(res.data));
        lastRefreshMsRef.current = Date.now();
        setPasswordInput('');
      } else {
        setLoginError(res.error || 'Gagal masuk ke Portal Monitoring.');
      }
    } catch (err) {
      setLoginError(err instanceof Error ? err.message : 'Terjadi kesalahan saat menghubungi server.');
    } finally {
      setLoggingIn(false);
    }
  };

  const handleRefresh = useCallback(
    async (opts?: { silent?: boolean }) => {
      if (!authToken || refreshingRef.current) return;
      refreshingRef.current = true;
      if (!opts?.silent) {
        setRefreshing(true);
        setRefreshError('');
      }
      try {
        const res = await apiService.getMonitoringData({
          token: authToken,
          bulan: selectedMonth || undefined,
        });
        if (res.ok && res.data) {
          setPayload(res.data);
          lastRefreshMsRef.current = Date.now();
          if (!selectedMonth) {
            setSelectedMonth(resolveSmartDefaultMonth(res.data));
          }
          setRefreshError('');
        } else if (res.unauthorized) {
          setAuthToken('');
          setPayload(null);
          setLoginError(res.error || 'Sesi telah berakhir. Silakan login kembali.');
        } else if (!opts?.silent) {
          setRefreshError(res.error || 'Gagal memperbarui data monitoring.');
        }
      } finally {
        refreshingRef.current = false;
        if (!opts?.silent) setRefreshing(false);
      }
    },
    [authToken, selectedMonth]
  );

  // Sinkronisasi otomatis agar data /monitoring selalu terupdate saat tab kembali aktif, berkala 60 dtk, atau ada perubahan data
  useEffect(() => {
    if (!authToken) return;
    const onVisibility = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastRefreshMsRef.current > 20_000) {
        void handleRefresh({ silent: true });
      }
    };
    document.addEventListener('visibilitychange', onVisibility);
    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void handleRefresh({ silent: true });
      }
    }, 60_000);
    const unsubSync = apiService.onDomainSyncUpdated((ev) => {
      if (
        ev.type === 'kinerja_report' ||
        ev.type === 'kinerja_verifikasi' ||
        ev.type === 'penyaluran' ||
        ev.type === 'tanggungan' ||
        ev.type === 'scoring_config' ||
        ev.type === 'kelompok'
      ) {
        void handleRefresh({ silent: true });
      }
    });
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.clearInterval(intervalId);
      unsubSync();
    };
  }, [authToken, handleRefresh]);

  const handleLogout = () => {
    setAuthToken('');
    setPayload(null);
    setDetailDaiId(null);
    setPasswordInput('');
    setLoginError('');
    setRefreshError('');
  };

  const scoringConfig = useMemo(
    () => normalizeKinerjaScoringConfig(payload?.scoringConfig || DEFAULT_KINERJA_SCORING_CONFIG),
    [payload?.scoringConfig]
  );

  const reportMaps = useMemo(
    () => buildLatestReportMaps(payload?.reports || []),
    [payload?.reports]
  );

  // Peta Arsip Historis (2023-2025+): data laporan aktif SELALU menang jika ada bulan yang sama
  const historicalByDaiYm = useMemo(() => {
    const map = new Map<string, HistoricalArchiveRecord>();
    (payload?.historicalArchive || []).forEach((rec) => {
      const daiKey = String(rec.daiId || '').trim().toUpperCase();
      const ym = String(rec.bulanYm || '').trim();
      if (!daiKey || !/^\d{4}-\d{2}$/.test(ym)) return;
      const key = `${daiKey}::${ym}`;
      if (reportMaps.byDaiAndYm.has(key)) return;
      map.set(key, rec);
    });
    return map;
  }, [payload?.historicalArchive, reportMaps]);

  const availableMonths = useMemo(() => {
    const { nowYm, prevYm } = getCurrentWitaYearMonth();
    const populatedFuture = new Set<string>();
    reportMaps.byDaiAndYm.forEach((_rep, compositeKey) => {
      const ym = compositeKey.split('::')[1] || '';
      if (/^\d{4}-\d{2}$/.test(ym)) populatedFuture.add(ym);
    });
    (payload?.penyaluranList || []).forEach((s) => {
      const ym = String(s.bulan || '').trim().slice(0, 7);
      if (/^\d{4}-\d{2}$/.test(ym)) populatedFuture.add(ym);
    });
    const set = new Set<string>();
    (payload?.months || []).forEach((ym) => {
      if (!/^\d{4}-\d{2}$/.test(ym)) return;
      // Jangan tampilkan bulan masa depan yang kosong (mis. Nov 2027)
      if (ym <= nowYm || populatedFuture.has(ym)) set.add(ym);
    });
    populatedFuture.forEach((ym) => set.add(ym));
    historicalByDaiYm.forEach((rec) => {
      if (/^\d{4}-\d{2}$/.test(rec.bulanYm)) set.add(rec.bulanYm);
    });
    set.add(prevYm);
    set.add(nowYm);
    const list = Array.from(set).sort((a, b) => b.localeCompare(a));
    return list.length > 0 ? list : [prevYm];
  }, [payload?.months, payload?.penyaluranList, reportMaps, historicalByDaiYm]);

  const pseudoUsers = useMemo(
    () => (payload?.daiUsers || []).map(toPseudoUserAccount),
    [payload?.daiUsers]
  );

  const activeMonth = useMemo(() => {
    if (selectedMonth && availableMonths.includes(selectedMonth)) return selectedMonth;
    if (payload) return resolveSmartDefaultMonth(payload);
    return availableMonths[0] || getCurrentWitaYearMonth().prevYm;
  }, [selectedMonth, availableMonths, payload]);

  const calculatedRows = useMemo(() => {
    if (!payload) return [] as Array<{ raw: MonitoringDaiUser; calc: DaiKafalahCalculationRow }>;
    return payload.daiUsers.map((raw, idx) => {
      const user = pseudoUsers[idx];
      const daiKey = String(user.id || '').trim().toUpperCase();
      const reportForMonth = reportMaps.byDaiAndYm.get(`${daiKey}::${activeMonth}`) || null;
      const histRec = !reportForMonth ? historicalByDaiYm.get(`${daiKey}::${activeMonth}`) || null : null;
      if (histRec) {
        return {
          raw,
          calc: buildHistoricalKafalahRow({
            record: histRec,
            user,
            scoringConfig,
          }),
        };
      }
      const latestAnyReport = reportMaps.latestAnyByDai.get(daiKey) || null;
      const calc = computeDaiMonthlyKafalah({
        user,
        monthYm: activeMonth,
        scoringConfig,
        tanggunganRules: payload.tanggunganRules || [],
        verifikasiList: payload.verifikasiList || [],
        reportForMonth,
        latestAnyReport,
        leaves: payload.leaves || [],
        placementHistory: payload.placementHistory || [],
        disbursements: payload.penyaluranList || [],
      });
      return { raw, calc };
    });
  }, [payload, pseudoUsers, reportMaps, historicalByDaiYm, activeMonth, scoringConfig]);

  const kabupatenOptions = useMemo(() => {
    const set = new Set<string>();
    calculatedRows.forEach(({ calc }) => {
      const kab = String(calc.kabupatenPenempatan || '').trim();
      if (kab) set.add(kab);
    });
    return [
      { value: 'ALL', label: `Semua Kab/Kota (${set.size})` },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b, 'id'))
        .map((k) => ({ value: k, label: k })),
    ];
  }, [calculatedRows]);

  const kelompokOptions = useMemo(() => {
    const set = new Set<string>();
    calculatedRows.forEach(({ raw }) => {
      String(raw.kelompok || '')
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean)
        .forEach((k) => set.add(k));
    });
    return [
      { value: 'ALL', label: `Semua Kelompok (${set.size})` },
      ...Array.from(set)
        .sort((a, b) => a.localeCompare(b, 'id'))
        .map((k) => ({ value: k, label: k })),
    ];
  }, [calculatedRows]);

  const scopeStatusCounts = useMemo(() => {
    let aktif = 0;
    let lainnya = 0;
    for (const { raw } of calculatedRows) {
      if (String(raw.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif') {
        aktif++;
      } else {
        lainnya++;
      }
    }
    return { total: calculatedRows.length, aktif, lainnya };
  }, [calculatedRows]);

  // Baris sebelum filter status laporan (untuk hitungan pill status laporan yang akurat)
  const preStatusRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calculatedRows.filter(({ raw, calc }) => {
      if (filterKabupaten !== 'ALL' && calc.kabupatenPenempatan !== filterKabupaten) return false;
      if (filterKelompok !== 'ALL') {
        const kelParts = String(raw.kelompok || '')
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean);
        if (!kelParts.includes(filterKelompok)) return false;
      }
      const isAktif = String(raw.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif';
      if (filterStatusAktif === 'AKTIF' && !isAktif) return false;
      if (filterStatusAktif === 'NONAKTIF' && isAktif) return false;
      if (!q) return true;
      const hay = [
        calc.namaDai,
        raw.id,
        raw.kelompok,
        raw.skPenempatan,
        raw.nomorSK,
        calc.provinsiPenempatan,
        calc.kabupatenPenempatan,
        calc.unitPenempatan,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [calculatedRows, searchQuery, filterKabupaten, filterKelompok, filterStatusAktif]);

  const statusFilterCounts = useMemo(() => {
    let diterima = 0;
    let menunggu = 0;
    let ditolak = 0;
    let belum = 0;
    for (const { calc } of preStatusRows) {
      const cat = getReportStatusCategory(calc);
      if (cat === 'DITERIMA') diterima++;
      else if (cat === 'MENUNGGU') menunggu++;
      else if (cat === 'DITOLAK') ditolak++;
      else belum++;
    }
    return { total: preStatusRows.length, diterima, menunggu, ditolak, belum };
  }, [preStatusRows]);

  const filteredRows = useMemo(() => {
    if (filterStatusLapor === 'ALL') return preStatusRows;
    return preStatusRows.filter(({ calc }) => getReportStatusCategory(calc) === filterStatusLapor);
  }, [preStatusRows, filterStatusLapor]);

  const summary = useMemo(() => {
    const totalDai = filteredRows.length;
    let aktifCount = 0;
    let melaporCount = 0;
    let terverifikasiCount = 0;
    let menungguCount = 0;
    let ditolakCount = 0;
    let belumCount = 0;
    let sumNilai = 0;
    let nilaiCount = 0;
    let totalKafalah = 0;
    let totalTanggunganDaerah = 0;
    let totalLajnah = 0;
    let totalDisalurkan = 0;
    let totalSisaLajnah = 0;

    for (const { raw, calc } of filteredRows) {
      if (String(raw.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif') aktifCount++;
      const cat = getReportStatusCategory(calc);
      if (cat !== 'BELUM') melaporCount++;
      if (cat === 'DITERIMA') terverifikasiCount++;
      else if (cat === 'MENUNGGU') menungguCount++;
      else if (cat === 'DITOLAK') ditolakCount++;
      else belumCount++;
      if (calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation) {
        sumNilai += calc.nilaiKinerja;
        nilaiCount++;
      }
      const src = extractMonitoringKafalahSources(calc);
      totalKafalah += src.totalKafalah;
      totalTanggunganDaerah += src.totalNonLajnah;
      totalLajnah += src.tanggunganLajnah;
      totalDisalurkan += src.terbayarkanLajnah;
      totalSisaLajnah += src.sisaLajnah;
    }

    return {
      totalDai,
      aktifCount,
      melaporCount,
      terverifikasiCount,
      menungguCount,
      ditolakCount,
      belumCount,
      avgNilai: nilaiCount > 0 ? sumNilai / nilaiCount : 0,
      nilaiCount,
      totalKafalah,
      totalTanggunganDaerah,
      totalLajnah,
      totalDisalurkan,
      totalSisaLajnah,
    };
  }, [filteredRows]);

  const selectedDetailRow = useMemo(
    () => calculatedRows.find((r) => r.raw.id === detailDaiId) || null,
    [calculatedRows, detailDaiId]
  );

  const selectedDetailKafalahSources = useMemo(
    () => (selectedDetailRow ? extractMonitoringKafalahSources(selectedDetailRow.calc) : null),
    [selectedDetailRow]
  );

  // Tren multi-bulan wilayah (mengikuti filter Dai aktif & preset periode — default 6 bulan terakhir)
  const regionalMonthsAsc = useMemo(
    () => [...availableMonths].sort((a, b) => a.localeCompare(b)),
    [availableMonths]
  );

  const regionalSelectedMonthsAsc = useMemo(
    () =>
      resolveMonthsByRangePreset(
        regionalMonthsAsc,
        regionalRangePreset,
        regionalCustomStartYm,
        regionalCustomEndYm
      ),
    [regionalMonthsAsc, regionalRangePreset, regionalCustomStartYm, regionalCustomEndYm]
  );

  const regionalTrendSeries = useMemo(() => {
    if (!payload || mainSectionMode !== 'trend') return [];
    const targetDaiPairs = filteredRows.map(({ raw, calc }) => ({ raw, user: calc.user }));
    return regionalSelectedMonthsAsc.map((ym) => {
      let melapor = 0;
      let sumNilai = 0;
      let nilaiCount = 0;
      let totalKafalah = 0;
      let hasHistorical = false;

      targetDaiPairs.forEach(({ user }) => {
        const daiKey = String(user.id || '').trim().toUpperCase();
        const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
        const histRec = !rep ? historicalByDaiYm.get(`${daiKey}::${ym}`) || null : null;
        if (!rep && !histRec) return;

        const row = histRec
          ? buildHistoricalKafalahRow({ record: histRec, user, scoringConfig })
          : computeDaiMonthlyKafalah({
              user,
              monthYm: ym,
              scoringConfig,
              tanggunganRules: payload.tanggunganRules || [],
              verifikasiList: payload.verifikasiList || [],
              reportForMonth: rep,
              leaves: payload.leaves || [],
              placementHistory: payload.placementHistory || [],
              disbursements: payload.penyaluranList || [],
            });
        if (histRec) hasHistorical = true;
        if (row.hasReport) melapor++;
        if (row.hasReport && !row.nilaiTersembunyiBelumVerifikasi && row.evaluation) {
          sumNilai += row.nilaiKinerja;
          nilaiCount++;
        }
        totalKafalah += row.totalKafalah;
      });

      const fullLabel = formatYearMonthId(ym);
      const shortParts = fullLabel.split(' ');
      const shortLabel =
        shortParts.length >= 2
          ? `${shortParts[0].slice(0, 3)} ${shortParts[1].slice(2)}`
          : ym;

      return {
        monthYm: ym,
        monthLabel: fullLabel,
        shortLabel,
        melapor,
        nilaiCount,
        avgNilai: nilaiCount > 0 ? Math.round((sumNilai / nilaiCount) * 100) / 100 : 0,
        totalKafalah,
        totalKafalahJuta: Math.round((totalKafalah / 1_000_000) * 100) / 100,
        hasHistorical,
      };
    });
  }, [
    payload,
    mainSectionMode,
    filteredRows,
    regionalSelectedMonthsAsc,
    reportMaps,
    historicalByDaiYm,
    scoringConfig,
  ]);

  // Riwayat multi-bulan untuk Dai yang sedang dibuka di modal (hanya bulan yang punya data aktif/arsip)
  const selectedDaiAllHistoryAsc = useMemo(() => {
    if (!selectedDetailRow || !payload) return [];
    const user = selectedDetailRow.calc.user;
    const daiKey = String(user.id || '').trim().toUpperCase();
    const daiMonthsAsc = availableMonths
      .filter((ym) => {
        const key = `${daiKey}::${ym}`;
        return reportMaps.byDaiAndYm.has(key) || historicalByDaiYm.has(key);
      })
      .sort((a, b) => a.localeCompare(b));

    return daiMonthsAsc.map((ym) => {
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
      const histRec = !rep ? historicalByDaiYm.get(`${daiKey}::${ym}`) || null : null;
      if (histRec) {
        return buildHistoricalKafalahRow({
          record: histRec,
          user,
          scoringConfig,
        });
      }
      return computeDaiMonthlyKafalah({
        user,
        monthYm: ym,
        scoringConfig,
        tanggunganRules: payload.tanggunganRules || [],
        verifikasiList: payload.verifikasiList || [],
        reportForMonth: rep,
        leaves: payload.leaves || [],
        placementHistory: payload.placementHistory || [],
        disbursements: payload.penyaluranList || [],
      });
    });
  }, [selectedDetailRow, payload, availableMonths, reportMaps, historicalByDaiYm, scoringConfig]);

  const selectedDaiHistoryMonthsAsc = useMemo(
    () => selectedDaiAllHistoryAsc.map((h) => h.monthYm),
    [selectedDaiAllHistoryAsc]
  );

  const selectedDaiFilteredHistoryAsc = useMemo(() => {
    const allowed = new Set(
      resolveMonthsByRangePreset(
        selectedDaiHistoryMonthsAsc,
        daiHistoryRangePreset,
        daiHistoryCustomStartYm,
        daiHistoryCustomEndYm
      )
    );
    return selectedDaiAllHistoryAsc.filter((h) => allowed.has(h.monthYm));
  }, [
    selectedDaiAllHistoryAsc,
    selectedDaiHistoryMonthsAsc,
    daiHistoryRangePreset,
    daiHistoryCustomStartYm,
    daiHistoryCustomEndYm,
  ]);

  const selectedDaiChartData = useMemo(
    () =>
      selectedDaiFilteredHistoryAsc.map((h) => {
        const fullLabel = formatYearMonthId(h.monthYm);
        const parts = fullLabel.split(' ');
        const shortLabel =
          parts.length >= 2 ? `${parts[0].slice(0, 3)} ${parts[1].slice(2)}` : h.monthYm;
        return {
          monthYm: h.monthYm,
          monthLabel: fullLabel,
          shortLabel,
          nilaiKinerja:
            h.evaluation && !h.nilaiTersembunyiBelumVerifikasi
              ? Math.round(h.nilaiKinerja * 100) / 100
              : 0,
          totalKafalah: h.totalKafalah,
          totalKafalahJuta: Math.round((h.totalKafalah / 1_000_000) * 100) / 100,
          isHistoricalArchive: Boolean(h.isHistoricalArchive),
        };
      }),
    [selectedDaiFilteredHistoryAsc]
  );

  const monthIdx = availableMonths.indexOf(activeMonth);
  const canPrevMonth = Boolean(payload && monthIdx >= 0 && monthIdx < availableMonths.length - 1);
  const canNextMonth = Boolean(payload && monthIdx > 0);

  const handleExportExcel = () => {
    if (!payload || filteredRows.length === 0) return;
    const rows = filteredRows.map(({ raw, calc }, idx) => {
      const rep = calc.report;
      const kf = extractMonitoringKafalahSources(calc);
      return {
        No: idx + 1,
        'ID Dai': raw.id,
        'Nama Dai / Daiyah': calc.namaDai,
        Kategori: raw.gender === 'P' ? 'Daiyah' : 'Dai',
        Kelompok: raw.kelompok || '-',
        Status: raw.statusKeaktifan || 'Aktif',
        'SK Tugas': raw.skPenempatan || raw.nomorSK || '-',
        'Tanggal SK / Mutasi': raw.tanggalSK || raw.tanggalMutasi || '-',
        Provinsi: calc.provinsiPenempatan || '-',
        'Kabupaten / Kota': calc.kabupatenPenempatan || '-',
        'Unit Penempatan': calc.unitPenempatan || '-',
        'Status Laporan': getReportStatusBadge(calc).label,
        'Catatan Verifikasi': calc.verifikasiCatatan || '-',
        'Total Nilai Kinerja':
          calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation
            ? calc.nilaiKinerja
            : 0,
        'Level Kinerja':
          calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation
            ? calc.evaluation.level.nama
            : '-',
        Amanah: calc.amanahLabel || rep?.amanah || '-',
        'A1 Pengajar Al-Quran (Jml)': rep ? toNum(rep.a1_jml) : 0,
        'A1 Pengajar Al-Quran (Rincian)': rep?.a1_rincian || '-',
        'A2 Murabbi / Pra Murabbi (Jml)': rep ? toNum(rep.a2_jml) : 0,
        'A2 Murabbi / Pra Murabbi (Rincian)': rep?.a2_rincian || '-',
        'A3 Pengurus / Pra Pengurus (Jml)': rep ? toNum(rep.a3_jml) : 0,
        'A3 Pengurus / Pra Pengurus (Rincian)': rep?.a3_rincian || '-',
        'A4 Camaba STIBA (Jml)': rep ? toNum(rep.a4_jml) : 0,
        'A4 Camaba STIBA (Rincian)': rep?.a4_rincian || '-',
        'A5 Camaba Sekolah Dai (Jml)': rep ? toNum(rep.a5_jml) : 0,
        'A5 Camaba Sekolah Dai (Rincian)': rep?.a5_rincian || '-',
        'Waktu Berkantor (Jam)': rep ? toNum(rep.waktu_berkantor_jam) : 0,
        'Sharing Dai (Kali)': rep ? toNum(rep.sharing_dai_jml) : 0,
        'Rincian Sharing Dai': rep?.sharing_dai_rincian || '-',
        'C1 Halaqah Tarbiyah': rep ? toNum(rep.c1_halaqah) : 0,
        'C1 Peserta Tarbiyah': rep ? toNum(rep.c1_peserta) : 0,
        'C1 Peserta Aktif': rep ? toNum(rep.c1_aktif) : 0,
        'C1 Rincian Tarbiyah': rep?.c1_rincian || '-',
        'C2 Dirosa Halaqah': rep ? toNum(rep.c2_dirosa_halaqah) : 0,
        'C2 Dirosa Peserta': rep ? toNum(rep.c2_dirosa_peserta) : 0,
        'C2 Dirosa Aktif': rep ? toNum(rep.c2_dirosa_aktif) : 0,
        'C2 Tahsin Halaqah': rep ? toNum(rep.c2_tahsin_halaqah) : 0,
        'C2 Tahsin Peserta': rep ? toNum(rep.c2_tahsin_peserta) : 0,
        'C2 Tahsin Aktif': rep ? toNum(rep.c2_tahsin_aktif) : 0,
        'C2 Total Halaqah Quran': rep ? toNum(rep.c2_total_halaqah) : 0,
        'C2 Total Peserta Quran': rep ? toNum(rep.c2_total_peserta) : 0,
        'C2 Total Aktif Quran': rep ? toNum(rep.c2_total_aktif) : 0,
        'C2 Rincian Quran': rep?.c2_rincian || '-',
        'Khotbah Jumat': rep ? toNum(rep.khotbah_jumat) : 0,
        'Taklim / Tablig': rep ? toNum(rep.taklim_tablig) : 0,
        'Silaturahmi Internal (Jml)': rep ? toNum(rep.silaturahmi_internal_jml) : 0,
        'Silaturahmi Internal (Rincian)': rep?.silaturahmi_internal_rincian || '-',
        'Silaturahmi Eksternal (Jml)': rep ? toNum(rep.silaturahmi_eksternal_jml) : 0,
        'Silaturahmi Eksternal (Rincian)': rep?.silaturahmi_eksternal_rincian || '-',
        'Kegiatan Lainnya': rep?.kegiatan_lainnya || '-',
        Marhalah: rep?.marhalah || '-',
        'Ketidakhadiran Tarbiyah': rep ? toNum(rep.ketidakhadiran_tarbiyah) : 0,
        'Nama Murabbi / Murabbiyah': rep?.nama_murabbi || '-',
        'WA Murabbi / Murabbiyah': rep?.wa_murabbi || '-',
        'Nama Pimpinan': rep?.nama_pimpinan || '-',
        'Jabatan Pimpinan': rep?.jabatan_pimpinan || '-',
        'WA Pimpinan': rep?.wa_pimpinan || '-',
        'Tantangan Dakwah': [rep?.tantangan_kategori, rep?.tantangan_judul, rep?.tantangan_uraian]
          .filter(Boolean)
          .join(' — ') || '-',
        'Kisah Inspiratif': [rep?.kisah_kategori, rep?.kisah_judul, rep?.kisah_uraian]
          .filter(Boolean)
          .join(' — ') || '-',
        'Total Kafalah (Rp)': kf.totalKafalah,
        'Sumber: Tanggungan Lajnah (Rp)': kf.tanggunganLajnah,
        'Sumber: Persaudaraan (Rp)': kf.persaudaraan,
        'Sumber: Tanggungan DPW (Rp)': kf.tanggunganDpw,
        'Sumber: Tanggungan DPD (Rp)': kf.tanggunganDpd,
        'Sumber: Tanggungan Lainnya (Rp)': kf.tanggunganLainnya,
        'Rincian Sumber Kafalah':
          [
            ...kf.persaudaraanItems.map((i) => `${i.label} (${formatRupiah(i.nominal)})`),
            ...kf.tanggunganDpwItems.map((i) => `${i.label} (${formatRupiah(i.nominal)})`),
            ...kf.tanggunganDpdItems.map((i) => `${i.label} (${formatRupiah(i.nominal)})`),
            ...kf.tanggunganLainnyaItems.map((i) => `${i.label} (${formatRupiah(i.nominal)})`),
          ].join('; ') || (kf.tanggunganLajnah > 0 ? 'Tanggungan Lajnah (DPP)' : '-'),
        'Terbayarkan dari Lajnah (Rp)': kf.terbayarkanLajnah,
        'Sisa Belum Terbayar Lajnah (Rp)': kf.sisaLajnah,
        'Status Pembayaran Lajnah': kf.statusPenyaluran,
      };
    });
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Monitoring Dai');
    const safeScope = String(payload.session.jabatan || 'Monitoring')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .slice(0, 35);
    XLSX.writeFile(wb, `Monitoring_SAPADAI_${safeScope}_${activeMonth}.xlsx`);
  };

  /* ==========================================================================
     VIEW 1: HALAMAN LOGIN PORTAL MONITORING (/monitoring)
     ========================================================================== */
  if (!authToken || !payload) {
    return (
      <div
        className="min-h-screen flex flex-col items-center justify-center px-4 py-8"
        style={{
          background:
            'radial-gradient(circle at top left, rgba(1, 106, 92, 0.12), transparent 50%), radial-gradient(circle at bottom right, rgba(14, 165, 233, 0.10), transparent 50%), var(--bg-canvas)',
        }}
      >
        <div className="w-full max-w-md space-y-5">
          <div className="text-center space-y-2.5">
            <div className="inline-flex h-14 w-14 items-center justify-center rounded-2xl shadow-sm border mx-auto"
              style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
            >
              <img
                src="/logo-official.png"
                alt="SAPADAI"
                className="h-10 w-10 object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).style.display = 'none';
                }}
              />
            </div>
            <div>
              <span
                className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold tracking-wide uppercase"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                <ShieldCheck className="h-3.5 w-3.5" />
                <span>Portal Monitoring Khusus</span>
              </span>
              <h1
                className="mt-2.5 text-xl sm:text-2xl font-extrabold tracking-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                Monitoring Kinerja &amp; Kafalah Dai
              </h1>
              <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Khusus Ketua DPW &amp; Pengawas yang diberi akses oleh Super Admin Lajnah Dai DPP Wahdah Islamiyah.
              </p>
            </div>
          </div>

          <form
            onSubmit={handleLoginSubmit}
            className="surface-card p-6 sm:p-7 space-y-4 shadow-lg"
          >
            {loginError && (
              <div
                className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2 text-xs font-medium"
                style={{
                  backgroundColor: 'var(--semantic-danger-bg, rgba(239,68,68,0.08))',
                  borderColor: 'var(--semantic-danger-border, rgba(239,68,68,0.3))',
                  color: 'var(--status-danger, #dc2626)',
                }}
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{loginError}</span>
              </div>
            )}

            <div className="space-y-1.5">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Nomor WhatsApp Terdaftar
              </label>
              <div className="relative">
                <Phone
                  className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="username"
                  value={waInput}
                  onChange={(e) => setWaInput(e.target.value)}
                  placeholder="Contoh: 081234567890 atau 62812..."
                  className="w-full rounded-xl border pl-10 pr-3.5 py-2.5 text-sm font-medium focus:outline-none focus:ring-2"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Kata Sandi Monitoring
              </label>
              <div className="relative">
                <Lock
                  className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={passwordInput}
                  onChange={(e) => setPasswordInput(e.target.value)}
                  placeholder="Masukkan kata sandi dari Super Admin"
                  className="w-full rounded-xl border pl-10 pr-10 py-2.5 text-sm font-medium focus:outline-none focus:ring-2"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface)',
                    color: 'var(--text-primary)',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  className="absolute right-3 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={loggingIn}
              className="btn-primary w-full justify-center py-2.5 text-sm font-bold rounded-xl disabled:opacity-60"
            >
              {loggingIn ? (
                <SmartLoader inline size="xs" tone="inherit" label="Memverifikasi akses..." />
              ) : (
                <>
                  <ShieldCheck className="h-4 w-4" />
                  <span>Masuk ke Portal Monitoring</span>
                </>
              )}
            </button>

            <div className="pt-2 border-t text-center space-y-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Belum memiliki kata sandi atau nomor WA Ketua DPW belum terdaftar? Hubungi Super Admin Lajnah Dai DPP.
              </p>
              <button
                type="button"
                onClick={onExitToMain}
                className="inline-flex items-center gap-1.5 text-xs font-bold hover:underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Portal Utama SAPADAI</span>
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  }

  /* ==========================================================================
     VIEW 2: DASHBOARD PORTAL MONITORING (/monitoring)
     ========================================================================== */
  const { session, branding } = payload;

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Top Executive Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="w-full max-w-full mx-auto px-3 sm:px-5 lg:px-6 py-3 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <img
                src={toDriveImagePreviewUrl(branding.logoUrl, 256) || '/logo-official.png'}
                alt={branding.appName}
                className="h-7 w-7 object-contain"
                onError={(e) => {
                  (e.currentTarget as HTMLImageElement).src = '/logo-official.png';
                }}
              />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                <h1 className="text-sm sm:text-base font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                  Portal Monitoring {branding.appName || 'SAPADAI'}
                </h1>
                <span
                  className="rounded-md px-2 py-0.5 text-[10px] font-bold"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  {session.accountType === 'ketua_dpw' ? 'Ketua DPW' : 'Pengawas Khusus'}
                </span>
              </div>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                <strong>{session.nama}</strong> · {session.jabatan} · {formatNumberId(session.daiCount)} Dai dipantau
                {payload.timestamp ? ` · Update ${payload.timestamp}` : ''}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={refreshing}
              onClick={() => void handleRefresh()}
              className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold"
              title="Muat ulang data terbaru"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Perbarui</span>
            </button>
            <button
              type="button"
              disabled={filteredRows.length === 0}
              onClick={handleExportExcel}
              className="btn-secondary !min-h-0 h-9 px-3 text-xs font-bold disabled:opacity-50"
            >
              <Download className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Unduh Excel</span>
            </button>
            <button
              type="button"
              onClick={handleLogout}
              className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-colors"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--status-danger, #dc2626)',
              }}
            >
              <LogOut className="h-3.5 w-3.5" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-full mx-auto px-3 sm:px-5 lg:px-6 py-4 sm:py-5 space-y-4 min-w-0">
        {refreshError && (
          <div
            className="rounded-xl border px-3.5 py-2.5 flex items-center gap-2 text-xs font-semibold"
            style={{
              backgroundColor: 'var(--semantic-danger-bg, rgba(239,68,68,0.08))',
              borderColor: 'var(--semantic-danger-border, rgba(239,68,68,0.3))',
              color: 'var(--status-danger, #dc2626)',
            }}
          >
            <AlertCircle className="h-4 w-4 shrink-0" />
            <span>{refreshError}</span>
          </div>
        )}

        {/* Filter & Month Bar */}
        <div className="surface-card p-3.5 sm:p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          {/* Month Picker */}
          <div className="flex flex-wrap items-center gap-2">
            <div
              className="inline-flex items-center rounded-xl border h-9 px-1"
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                disabled={!canPrevMonth}
                onClick={() => canPrevMonth && setSelectedMonth(availableMonths[monthIdx + 1])}
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg disabled:opacity-35 cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
              <div className="flex items-center gap-1.5 px-2">
                <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <select
                  aria-label="Pilih bulan monitoring"
                  value={activeMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-xs font-extrabold focus:outline-none cursor-pointer"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {availableMonths.map((ym) => (
                    <option key={ym} value={ym} style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}>
                      {formatYearMonthId(ym)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!canNextMonth}
                onClick={() => canNextMonth && setSelectedMonth(availableMonths[monthIdx - 1])}
                className="h-7 w-7 inline-flex items-center justify-center rounded-lg disabled:opacity-35 cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            {session.provinsiList.length > 0 && (
              <div
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 h-9 text-xs font-bold"
                style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
              >
                <MapPin className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate max-w-[220px]">{session.provinsiList.join(', ')}</span>
              </div>
            )}
          </div>

          {/* Search & Filters */}
          <div className="flex flex-wrap items-center gap-2 min-w-0">
            <div className="relative flex-1 min-w-0 w-full sm:w-64 sm:min-w-[200px]">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari nama Dai, SK tugas, atau unit..."
                className="w-full h-9 rounded-xl border pl-8 pr-3 text-xs font-medium"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            {kabupatenOptions.length > 2 && (
              <div className="w-full sm:w-52">
                <SearchableSelect
                  value={filterKabupaten}
                  onChange={setFilterKabupaten}
                  options={kabupatenOptions}
                  placeholder="Semua Kab/Kota"
                  searchPlaceholder="Cari kabupaten/kota..."
                />
              </div>
            )}

            {kelompokOptions.length > 2 && (
              <div className="w-full sm:w-48">
                <SearchableSelect
                  value={filterKelompok}
                  onChange={setFilterKelompok}
                  options={kelompokOptions}
                  placeholder="Semua Kelompok"
                  searchPlaceholder="Cari kelompok..."
                />
              </div>
            )}

            <div
              className="inline-flex flex-wrap items-center rounded-xl border p-0.5 min-h-9 gap-0.5"
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
            >
              {(
                [
                  { id: 'ALL', label: `Semua (${statusFilterCounts.total})` },
                  { id: 'DITERIMA', label: `Diterima (${statusFilterCounts.diterima})` },
                  { id: 'MENUNGGU', label: `Menunggu (${statusFilterCounts.menunggu})` },
                  { id: 'DITOLAK', label: `Revisi (${statusFilterCounts.ditolak})` },
                  { id: 'BELUM', label: `Belum (${statusFilterCounts.belum})` },
                ] as const
              ).map((opt) => {
                const active = filterStatusLapor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterStatusLapor(opt.id)}
                    className="h-8 px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all whitespace-nowrap"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {opt.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filter status keaktifan"
              value={filterStatusAktif}
              onChange={(e) => setFilterStatusAktif(e.target.value as 'ALL' | 'AKTIF' | 'NONAKTIF')}
              className="h-9 w-full sm:w-auto rounded-xl border px-2.5 text-xs font-semibold cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="AKTIF">Aktif Saja (Default)</option>
              <option value="ALL">Semua Status ({formatNumberId(scopeStatusCounts.total)})</option>
              <option value="NONAKTIF">Nonaktif / Cuti ({formatNumberId(scopeStatusCounts.lainnya)})</option>
            </select>
          </div>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-2.5 sm:gap-3">
          <div className="surface-card p-3 sm:p-4 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">{filterStatusAktif === 'AKTIF' ? 'Dai Aktif Dipantau' : 'Dai Dipantau'}</span>
              <Users className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div className="text-xl sm:text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(summary.totalDai)}
            </div>
            <p className="text-[10.5px] sm:text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              {filterStatusAktif === 'AKTIF'
                ? `Semua kelompok · total ${formatNumberId(scopeStatusCounts.total)} (${formatNumberId(scopeStatusCounts.lainnya)} nonaktif/cuti)`
                : `${formatNumberId(summary.aktifCount)} aktif · ${formatNumberId(summary.totalDai - summary.aktifCount)} lainnya`}
            </p>
          </div>

          <div className="surface-card p-3 sm:p-4 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">Kepatuhan Lapor</span>
              <UserCheck className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-xl sm:text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(summary.melaporCount)}
              <span className="text-xs sm:text-sm font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>
                / {formatNumberId(summary.totalDai)}
              </span>
            </div>
            <p className="text-[10px] leading-snug tabular-nums" style={{ color: 'var(--text-muted)' }}>
              <strong className="text-emerald-700 dark:text-emerald-400">Diterima {formatNumberId(summary.terverifikasiCount)}</strong> ·{' '}
              <strong className="text-amber-600 dark:text-amber-400">Menunggu {formatNumberId(summary.menungguCount)}</strong> ·{' '}
              <strong className="text-rose-600 dark:text-rose-400">Revisi {formatNumberId(summary.ditolakCount)}</strong> ·{' '}
              <span>Belum {formatNumberId(summary.belumCount)}</span>
            </p>
          </div>

          <div className="surface-card p-3 sm:p-4 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">Rata-rata Kinerja</span>
              <Award className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="text-xl sm:text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {summary.nilaiCount > 0 ? formatScoreId(summary.avgNilai) : '-'}
            </div>
            <p className="text-[10.5px] sm:text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
              Dari {formatNumberId(summary.nilaiCount)} Dai dinilai bulan ini
            </p>
          </div>

          <div className="surface-card p-3 sm:p-4 space-y-1 min-w-0">
            <div className="flex items-center justify-between gap-1 text-[10px] sm:text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span className="truncate">Total Kafalah</span>
              <Banknote className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-base sm:text-xl lg:text-2xl font-black tabular-nums text-emerald-700 dark:text-emerald-400 break-words">
              {formatRupiah(summary.totalKafalah)}
            </div>
            <p className="text-[10px] sm:text-[11px] tabular-nums leading-snug" style={{ color: 'var(--text-muted)' }}>
              Lajnah: {formatRupiah(summary.totalLajnah)} · Daerah/Lain: {formatRupiah(summary.totalTanggunganDaerah)}
            </p>
            <p className="text-[10px] tabular-nums leading-snug" style={{ color: 'var(--text-muted)' }}>
              Terbayar Lajnah: <strong className="text-emerald-700 dark:text-emerald-400">{formatRupiah(summary.totalDisalurkan)}</strong> · Sisa:{' '}
              <strong className={summary.totalSisaLajnah > 0 ? 'text-amber-600 dark:text-amber-400' : ''}>
                {formatRupiah(summary.totalSisaLajnah)}
              </strong>
            </p>
          </div>
        </div>

        {/* Mode Switcher: Daftar Dai vs Rincian Keseluruhan Dai vs Tren Multi-Bulan (Wilayah & Per Dai) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex flex-wrap items-center rounded-xl border p-1 gap-1 max-w-full"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <button
              type="button"
              onClick={() => setMainSectionMode('monthly')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer"
              style={{
                backgroundColor: mainSectionMode === 'monthly' ? 'var(--accent-primary)' : 'transparent',
                color: mainSectionMode === 'monthly' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Table2 className="h-3.5 w-3.5 shrink-0" />
              <span>Daftar Dai ({formatYearMonthId(activeMonth)})</span>
            </button>
            <button
              type="button"
              onClick={() => setMainSectionMode('rincian_semua')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer"
              style={{
                backgroundColor: mainSectionMode === 'rincian_semua' ? 'var(--accent-primary)' : 'transparent',
                color: mainSectionMode === 'rincian_semua' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <ListChecks className="h-3.5 w-3.5 shrink-0" />
              <span>Rincian Keseluruhan Dai</span>
            </button>
            <button
              type="button"
              onClick={() => setMainSectionMode('trend')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-all cursor-pointer"
              style={{
                backgroundColor: mainSectionMode === 'trend' ? 'var(--accent-primary)' : 'transparent',
                color: mainSectionMode === 'trend' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <TrendingUp className="h-3.5 w-3.5 shrink-0" />
              <span>Tren Multi-Bulan &amp; Per Dai</span>
            </button>
          </div>
          {historicalByDaiYm.size > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 border-indigo-400/40 bg-indigo-500/10">
              <Archive className="h-3.5 w-3.5 shrink-0" />
              Mencakup {formatNumberId(historicalByDaiYm.size)} data arsip historis
            </span>
          )}
        </div>

        {/* Tab Baru: Rincian Keseluruhan Dai (Semua Item Angka Kinerja + Nilai & Kafalah) */}
        {mainSectionMode === 'rincian_semua' && (
          <MonitoringAllDaiNumericTab
            activeMonth={activeMonth}
            filteredRows={filteredRows}
            scopeLabel={session.jabatan}
            onOpenDaiDetail={(id, tab) => {
              setDetailDaiId(id);
              setDetailTab(tab);
            }}
          />
        )}

        {/* Tren Multi-Bulan Wilayah & Per Dai (Grafik & Tabel) */}
        {mainSectionMode === 'trend' && (
          <div className="space-y-4">
            <PeriodRangeControlBar
              availableMonthsAsc={regionalMonthsAsc}
              preset={regionalRangePreset}
              onChangePreset={setRegionalRangePreset}
              customStartYm={regionalCustomStartYm}
              customEndYm={regionalCustomEndYm}
              onChangeCustomStart={setRegionalCustomStartYm}
              onChangeCustomEnd={setRegionalCustomEndYm}
              viewMode={regionalViewMode}
              onChangeViewMode={setRegionalViewMode}
            />

            {(regionalViewMode === 'both' || regionalViewMode === 'chart') && (
              <div className="surface-card p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Grafik Tren Rata-rata Nilai Kinerja &amp; Total Kafalah
                    </h2>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Berdasarkan {formatNumberId(filteredRows.length)} Dai sesuai filter aktif ({regionalTrendSeries.length} bulan terpilih)
                    </p>
                  </div>
                </div>
                {regionalTrendSeries.length === 0 ? (
                  <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Belum ada data pada rentang periode terpilih.
                  </div>
                ) : (
                  <div className="h-72 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <ComposedChart data={regionalTrendSeries} margin={{ top: 10, right: 16, left: 0, bottom: 4 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                        <XAxis dataKey="shortLabel" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} />
                        <YAxis
                          yAxisId="left"
                          domain={[0, 100]}
                          tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                          label={{ value: 'Nilai', angle: -90, position: 'insideLeft', style: { fontSize: 10, fill: 'var(--text-muted)' } }}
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
                          formatter={(value, name) => {
                            const labelName = String(name ?? '');
                            if (labelName === 'Total Kafalah (Jt)') {
                              return [`Rp ${formatNumberId(Math.round(Number(value ?? 0) * 1_000_000))}`, 'Total Kafalah'];
                            }
                            return [formatScoreId(Number(value ?? 0)), labelName];
                          }}
                          labelFormatter={(label) => {
                            const found = regionalTrendSeries.find((r) => r.shortLabel === label);
                            return found ? found.monthLabel : String(label);
                          }}
                        />
                        <Legend wrapperStyle={{ fontSize: '11px' }} />
                        <Bar
                          yAxisId="right"
                          dataKey="totalKafalahJuta"
                          name="Total Kafalah (Jt)"
                          fill="#10b981"
                          fillOpacity={0.35}
                          radius={[6, 6, 0, 0]}
                        />
                        <Line
                          yAxisId="left"
                          type="monotone"
                          dataKey="avgNilai"
                          name="Rata-rata Nilai Kinerja"
                          stroke="#0f766e"
                          strokeWidth={2.5}
                          dot={{ r: 4 }}
                          activeDot={{ r: 6 }}
                        />
                      </ComposedChart>
                    </ResponsiveContainer>
                  </div>
                )}
              </div>
            )}

            {(regionalViewMode === 'both' || regionalViewMode === 'table') && (
              <div className="surface-card overflow-hidden">
                <div
                  className="px-4 py-3 border-b flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <h2 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Rekap Bulanan Kinerja &amp; Kafalah Wilayah
                  </h2>
                  <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {regionalTrendSeries.length} periode
                  </span>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr
                        className="text-[10px] font-bold uppercase border-b"
                        style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                      >
                        <th className="py-2.5 px-4">Periode</th>
                        <th className="py-2.5 px-3 text-right">Melapor</th>
                        <th className="py-2.5 px-3 text-right">Dinilai</th>
                        <th className="py-2.5 px-3 text-right">Rata-rata Kinerja</th>
                        <th className="py-2.5 px-4 text-right">Total Kafalah</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {[...regionalTrendSeries].reverse().map((row) => (
                        <tr key={row.monthYm} style={{ borderColor: 'var(--border-subtle)' }}>
                          <td className="py-2.5 px-4 font-bold" style={{ color: 'var(--text-primary)' }}>
                            <div className="flex items-center gap-1.5">
                              <span>{row.monthLabel}</span>
                              {row.hasHistorical && (
                                <span className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                  Arsip
                                </span>
                              )}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatNumberId(row.melapor)} Dai
                          </td>
                          <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            {formatNumberId(row.nilaiCount)} Dai
                          </td>
                          <td className="py-2.5 px-3 text-right font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            {row.nilaiCount > 0 ? formatScoreId(row.avgNilai) : '-'}
                          </td>
                          <td className="py-2.5 px-4 text-right font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(row.totalKafalah)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}
            {/* Matriks Tren Bulan ke Bulan Per Dai (Nilai & Kafalah Bersamaan + Indikator Angka) */}
            <MonitoringPerDaiTrendSection
              filteredRows={filteredRows}
              selectedMonthsAsc={regionalSelectedMonthsAsc}
              reportMaps={reportMaps}
              historicalByDaiYm={historicalByDaiYm}
              payload={payload}
              scoringConfig={scoringConfig}
              viewMode={regionalViewMode}
              onOpenDaiDetail={(id, tab) => {
                setDetailDaiId(id);
                setDetailTab(tab);
              }}
            />
          </div>
        )}

        {/* Main Data Table (Desktop) + Mobile Card List */}
        {mainSectionMode === 'monthly' && (
        <div className="surface-card overflow-hidden">
          <div
            className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div>
              <h2 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Daftar Kinerja &amp; Kafalah Dai — {formatYearMonthId(activeMonth)}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Klik tombol <strong>Rincian</strong> pada setiap Dai untuk melihat rincian kinerja lengkap, sumber &amp; status pembayaran kafalah, serta riwayat grafik.
              </p>
            </div>
            <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              Menampilkan {formatNumberId(filteredRows.length)} dari {formatNumberId(calculatedRows.length)} Dai
            </span>
          </div>

          {filteredRows.length === 0 ? (
            <div className="p-10 text-center space-y-2">
              <Users className="h-8 w-8 mx-auto opacity-40" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Tidak ada data Dai yang sesuai filter
              </p>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Coba ubah kata kunci pencarian, periode bulan, atau filter wilayah.
              </p>
            </div>
          ) : (
            <>
              {/* Desktop Table */}
              <div className="hidden md:block overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr
                      className="text-[10px] font-bold uppercase tracking-wider border-b"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      <th className="py-3 px-4">Nama Dai / Daiyah &amp; Penempatan</th>
                      <th className="py-3 px-3">SK Tugas</th>
                      <th className="py-3 px-3 text-center">Status Laporan</th>
                      <th className="py-3 px-3 text-center">Total Kinerja</th>
                      <th className="py-3 px-3 text-right">Total Kafalah &amp; Sumber</th>
                      <th className="py-3 px-3 text-right">Status Lajnah</th>
                      <th className="py-3 px-4 text-center w-32">Rincian</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {filteredRows.map(({ raw, calc }) => {
                      const fotoUrl = toDriveImagePreviewUrl(raw.profil?.fotoWajahUrl || '', 200);
                      const skNomor = raw.skPenempatan || raw.nomorSK || '-';
                      const skTanggal = raw.tanggalSK || raw.tanggalMutasi || '';
                      const showNilai =
                        calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && Boolean(calc.evaluation);
                      const levelStyle = showNilai && calc.evaluation
                        ? getLevelColorClasses(calc.evaluation.level.color)
                        : null;
                      const isAktif = String(raw.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif';
                      const kf = extractMonitoringKafalahSources(calc);
                      const payBadge = getPenyaluranBadgeStyle(kf.statusPenyaluran);
                      const repBadge = getReportStatusBadge(calc);

                      return (
                        <tr
                          key={raw.id}
                          className="transition-colors hover:bg-[var(--bg-surface-muted)]"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td className="py-3 px-4">
                            <div className="flex items-center gap-3 min-w-0">
                              <div
                                className="h-9 w-9 shrink-0 rounded-full overflow-hidden border flex items-center justify-center text-xs font-extrabold"
                                style={{
                                  backgroundColor: 'var(--accent-soft)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                {fotoUrl ? (
                                  <img
                                    src={fotoUrl}
                                    alt={calc.namaDai}
                                    className="h-full w-full object-cover object-top"
                                  />
                                ) : (
                                  getInitials(calc.namaDai)
                                )}
                              </div>
                              <div className="min-w-0">
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className="font-extrabold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                                    {calc.namaDai}
                                  </span>
                                  <span
                                    className="rounded px-1.5 py-0.5 text-[9px] font-bold shrink-0"
                                    style={{
                                      backgroundColor: isAktif ? 'rgba(16,185,129,0.12)' : 'rgba(245,158,11,0.14)',
                                      color: isAktif ? '#047857' : '#b45309',
                                    }}
                                  >
                                    {raw.statusKeaktifan || 'Aktif'}
                                  </span>
                                  {raw.kelompok && (
                                    <span
                                      className="rounded px-1.5 py-0.5 text-[9px] font-semibold shrink-0 border"
                                      style={{
                                        backgroundColor: 'var(--bg-surface-muted)',
                                        borderColor: 'var(--border-subtle)',
                                        color: 'var(--text-secondary)',
                                      }}
                                    >
                                      {raw.kelompok}
                                    </span>
                                  )}
                                </div>
                                <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                                  <span className="font-mono-code">{raw.id}</span> ·{' '}
                                  {calc.kabupatenPenempatan || calc.provinsiPenempatan || '-'}
                                  {calc.unitPenempatan ? ` (${calc.unitPenempatan})` : ''}
                                </div>
                              </div>
                            </div>
                          </td>

                          <td className="py-3 px-3">
                            <div className="text-xs font-bold font-mono-code" style={{ color: 'var(--text-primary)' }}>
                              {skNomor}
                            </div>
                            {skTanggal && (
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                Tgl: {skTanggal}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-3 text-center">
                            <div className="inline-flex flex-col items-center gap-1 max-w-[170px]">
                              <span
                                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border whitespace-nowrap"
                                style={{
                                  backgroundColor: repBadge.bg,
                                  color: repBadge.text,
                                  borderColor: repBadge.border,
                                }}
                                title={calc.verifikasiCatatan || repBadge.label}
                              >
                                {repBadge.category === 'DITERIMA' && <CheckCircle2 className="h-3 w-3 shrink-0" />}
                                {repBadge.category === 'DITOLAK' && <AlertCircle className="h-3 w-3 shrink-0" />}
                                {(repBadge.category === 'MENUNGGU' || repBadge.category === 'BELUM') && (
                                  <Clock className="h-3 w-3 shrink-0" />
                                )}
                                <span>{repBadge.label}</span>
                              </span>
                              {repBadge.category === 'DITOLAK' && calc.verifikasiCatatan && (
                                <span
                                  className="text-[10px] text-rose-700 dark:text-rose-300 line-clamp-2 leading-tight"
                                  title={calc.verifikasiCatatan}
                                >
                                  {calc.verifikasiCatatan}
                                </span>
                              )}
                              {calc.hasReport && calc.report?.timestamp && repBadge.category !== 'DITOLAK' && (
                                <span className="text-[9px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                  {calc.report.timestamp}
                                </span>
                              )}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-center">
                            {showNilai && calc.evaluation ? (
                              <div className="inline-flex flex-col items-center gap-1">
                                <span className="text-sm font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                  {formatScoreId(calc.nilaiKinerja)}
                                </span>
                                <span
                                  className="rounded-md px-2 py-0.5 text-[10px] font-bold border"
                                  style={
                                    levelStyle
                                      ? {
                                          backgroundColor: levelStyle.bg,
                                          color: levelStyle.text,
                                          borderColor: levelStyle.border,
                                        }
                                      : undefined
                                  }
                                >
                                  {calc.evaluation.level.nama}
                                </span>
                              </div>
                            ) : calc.hasReport ? (
                              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                {repBadge.category === 'DITOLAK' ? 'Perlu Revisi' : 'Menunggu Nilai'}
                              </span>
                            ) : (
                              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                                -
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="text-sm font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                              {formatRupiah(kf.totalKafalah)}
                            </div>
                            <div className="text-[10px] tabular-nums leading-snug" style={{ color: 'var(--text-muted)' }}>
                              {calc.isHistoricalArchive
                                ? 'Arsip Historis (Final)'
                                : kf.summaryLabels.length > 0
                                  ? kf.summaryLabels.join(' · ')
                                  : '-'}
                            </div>
                          </td>

                          <td className="py-3 px-3 text-right">
                            {calc.isHistoricalArchive ? (
                              <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                Arsip Historis
                              </span>
                            ) : (
                              <div className="inline-flex flex-col items-end gap-0.5">
                                <span
                                  className="rounded-md px-2 py-0.5 text-[10px] font-bold border"
                                  style={{
                                    backgroundColor: payBadge.bg,
                                    color: payBadge.text,
                                    borderColor: payBadge.border,
                                  }}
                                >
                                  {kf.statusPenyaluran}
                                </span>
                                {(kf.terbayarkanLajnah > 0 || kf.sisaLajnah > 0) && (
                                  <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                    Bayar: {formatRupiah(kf.terbayarkanLajnah)}
                                    {kf.sisaLajnah > 0 ? ` · Sisa: ${formatRupiah(kf.sisaLajnah)}` : ''}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          <td className="py-3 px-4 text-center">
                            <button
                              type="button"
                              onClick={() => {
                                setDetailDaiId(raw.id);
                                setDetailTab('kinerja');
                              }}
                              className="btn-secondary !min-h-0 h-8 px-3 text-[11px] font-bold"
                            >
                              <BarChart3 className="h-3.5 w-3.5" />
                              <span>Rincian</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              {/* Mobile Card List */}
              <div className="md:hidden divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {filteredRows.map(({ raw, calc }) => {
                  const skNomor = raw.skPenempatan || raw.nomorSK || '-';
                  const showNilai =
                    calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && Boolean(calc.evaluation);
                  const levelStyle = showNilai && calc.evaluation
                    ? getLevelColorClasses(calc.evaluation.level.color)
                    : null;
                  const kf = extractMonitoringKafalahSources(calc);
                  const payBadge = getPenyaluranBadgeStyle(kf.statusPenyaluran);
                  const repBadge = getReportStatusBadge(calc);
                  return (
                    <div key={raw.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5 flex-wrap">
                            <span className="font-extrabold text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                              {calc.namaDai}
                            </span>
                            <span
                              className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-bold border"
                              style={{
                                backgroundColor: repBadge.bg,
                                color: repBadge.text,
                                borderColor: repBadge.border,
                              }}
                            >
                              {repBadge.label}
                            </span>
                            {raw.kelompok && (
                              <span
                                className="rounded px-1.5 py-0.5 text-[9px] font-semibold border"
                                style={{
                                  backgroundColor: 'var(--bg-surface-muted)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {raw.kelompok}
                              </span>
                            )}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {raw.id} · {calc.kabupatenPenempatan || calc.provinsiPenempatan || '-'}
                            {calc.unitPenempatan ? ` (${calc.unitPenempatan})` : ''}
                          </div>
                          {repBadge.category === 'DITOLAK' && calc.verifikasiCatatan && (
                            <div className="text-[10px] text-rose-700 dark:text-rose-300 mt-1 leading-snug">
                              Catatan revisi: {calc.verifikasiCatatan}
                            </div>
                          )}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setDetailDaiId(raw.id);
                            setDetailTab('kinerja');
                          }}
                          className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px] font-bold shrink-0"
                        >
                          <BarChart3 className="h-3.5 w-3.5" />
                          <span>Rincian</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-3 gap-2 text-xs">
                        <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>SK Tugas</div>
                          <div className="font-bold font-mono-code text-[11px] truncate mt-0.5" style={{ color: 'var(--text-primary)' }}>
                            {skNomor}
                          </div>
                        </div>
                        <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>Kinerja</div>
                          <div className="font-black tabular-nums text-xs mt-0.5 flex items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                            {showNilai && calc.evaluation ? (
                              <>
                                <span>{formatScoreId(calc.nilaiKinerja)}</span>
                                <span
                                  className="rounded px-1 text-[9px] font-bold border"
                                  style={
                                    levelStyle
                                      ? {
                                          backgroundColor: levelStyle.bg,
                                          color: levelStyle.text,
                                          borderColor: levelStyle.border,
                                        }
                                      : undefined
                                  }
                                >
                                  {calc.evaluation.level.nama}
                                </span>
                              </>
                            ) : (
                              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                                {repBadge.shortLabel}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>Total Kafalah</div>
                          <div className="font-black tabular-nums text-xs mt-0.5 text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(kf.totalKafalah)}
                          </div>
                        </div>
                      </div>

                      {!calc.isHistoricalArchive && (
                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[10px]">
                          <span className="truncate" style={{ color: 'var(--text-muted)' }}>
                            {kf.summaryLabels.length > 0 ? kf.summaryLabels.join(' · ') : 'Belum ada sumber kafalah'}
                          </span>
                          <span
                            className="rounded px-1.5 py-0.5 font-bold border shrink-0"
                            style={{
                              backgroundColor: payBadge.bg,
                              color: payBadge.text,
                              borderColor: payBadge.border,
                            }}
                          >
                            {kf.statusPenyaluran}
                            {kf.sisaLajnah > 0 ? ` · Sisa ${formatRupiah(kf.sisaLajnah)}` : ''}
                          </span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </div>
        )}
      </main>

      {/* ====================================================================
          MODAL RINCIAN KINERJA & KAFALAH DAI
          ==================================================================== */}
      {selectedDetailRow && selectedDetailKafalahSources && (
        <AppModal
          open={Boolean(selectedDetailRow)}
          onClose={() => setDetailDaiId(null)}
          title={selectedDetailRow.calc.namaDai}
          subtitle={`${selectedDetailRow.raw.id}${selectedDetailRow.raw.kelompok ? ` · ${selectedDetailRow.raw.kelompok}` : ''} · ${selectedDetailRow.calc.kabupatenPenempatan || selectedDetailRow.calc.provinsiPenempatan || '-'} · SK: ${selectedDetailRow.raw.skPenempatan || selectedDetailRow.raw.nomorSK || '-'} · ${formatYearMonthId(activeMonth)}`}
          maxWidthClass="max-w-5xl"
        >
          <div className="space-y-4 text-xs">
            {/* Quick Summary Strip (Ringkasan Kinerja & Kafalah tanpa faktor internal) */}
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Total Kinerja</div>
                <div className="mt-1 text-lg font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {selectedDetailRow.calc.evaluation && !selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi
                    ? formatScoreId(selectedDetailRow.calc.nilaiKinerja)
                    : '-'}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedDetailRow.calc.evaluation && !selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi
                    ? `${selectedDetailRow.calc.evaluation.level.nama} (${selectedDetailRow.calc.verifikasiStatus})`
                    : selectedDetailRow.calc.hasReport
                      ? selectedDetailRow.calc.verifikasiStatus
                      : 'Belum Lapor'}
                </div>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Total Kafalah</div>
                <div className="mt-1 text-lg font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatRupiah(selectedDetailKafalahSources.totalKafalah)}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {selectedDetailRow.calc.isHistoricalArchive
                    ? 'Arsip Historis Final'
                    : `Lajnah: ${formatRupiah(selectedDetailKafalahSources.tanggunganLajnah)}`}
                </div>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Daerah / Persaudaraan</div>
                <div className="mt-1 text-lg font-black tabular-nums text-sky-700 dark:text-sky-400">
                  {formatRupiah(selectedDetailKafalahSources.totalNonLajnah)}
                </div>
                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                  {selectedDetailKafalahSources.persaudaraan > 0
                    ? `Persaudaraan: ${formatRupiah(selectedDetailKafalahSources.persaudaraan)}`
                    : selectedDetailKafalahSources.tanggunganDpw > 0
                      ? `DPW: ${formatRupiah(selectedDetailKafalahSources.tanggunganDpw)}`
                      : selectedDetailKafalahSources.tanggunganDpd > 0
                        ? `DPD: ${formatRupiah(selectedDetailKafalahSources.tanggunganDpd)}`
                        : selectedDetailKafalahSources.tanggunganLainnya > 0
                          ? `Lainnya: ${formatRupiah(selectedDetailKafalahSources.tanggunganLainnya)}`
                          : 'Sepenuhnya Lajnah'}
                </div>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Terbayar Lajnah</div>
                <div className="mt-1 text-lg font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(selectedDetailKafalahSources.terbayarkanLajnah)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedDetailKafalahSources.statusPenyaluran}
                  {selectedDetailKafalahSources.sisaLajnah > 0
                    ? ` · Sisa ${formatRupiah(selectedDetailKafalahSources.sisaLajnah)}`
                    : ''}
                </div>
              </div>
            </div>

            {/* Sub-Tabs */}
            <div
              className="inline-flex items-center rounded-xl border p-1 gap-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              {(
                [
                  { id: 'kinerja', label: 'Rincian Kinerja', icon: FileCheck2 },
                  { id: 'kafalah', label: 'Rincian Kafalah', icon: Banknote },
                  { id: 'riwayat', label: 'Riwayat Bulanan', icon: TrendingUp },
                ] as const
              ).map((tab) => {
                const Icon = tab.icon;
                const active = detailTab === tab.id;
                return (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setDetailTab(tab.id)}
                    className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold cursor-pointer transition-all"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5" />
                    <span>{tab.label}</span>
                  </button>
                );
              })}
            </div>

            {/* TAB 1: RINCIAN KINERJA LENGKAP (Karya Unggulan s.d. Pimpinan & Murabbi) */}
            {detailTab === 'kinerja' && (
              <div className="space-y-4">
                {!selectedDetailRow.calc.hasReport || !selectedDetailRow.calc.report ? (
                  <div className="rounded-xl border p-6 text-center" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <Clock className="h-7 w-7 mx-auto mb-2 opacity-50" style={{ color: 'var(--text-muted)' }} />
                    <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                      Belum Mengirim Laporan Kinerja
                    </div>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Dai/Daiyah ini belum mengirim laporan kinerja untuk periode {formatYearMonthId(activeMonth)}.
                    </p>
                  </div>
                ) : (() => {
                  const rep = selectedDetailRow.calc.report;
                  const isDaiyah = selectedDetailRow.raw.gender === 'P';
                  const approvalUrls = parseApprovalUrls(rep.upload_persetujuan);
                  const evalData =
                    !selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi &&
                    selectedDetailRow.calc.evaluation
                      ? selectedDetailRow.calc.evaluation
                      : null;

                  return (
                    <>
                      {/* Banner Status Verifikasi (Ditolak / Revisi atau Menunggu Verifikasi) */}
                      {selectedDetailRow.calc.verifikasiStatus === 'Ditolak' ? (
                        <div className="rounded-xl border border-rose-400/40 bg-rose-500/10 p-3 flex items-start gap-2.5 text-xs">
                          <AlertCircle className="h-4 w-4 shrink-0 text-rose-600 dark:text-rose-400 mt-0.5" />
                          <div>
                            <div className="font-bold text-rose-800 dark:text-rose-200">
                              Status Laporan: Revisi / Ditolak
                              {selectedDetailRow.calc.verifikatorNama
                                ? ` · Verifikator: ${selectedDetailRow.calc.verifikatorNama}`
                                : ''}
                            </div>
                            <p className="text-[11px] text-rose-900/85 dark:text-rose-200/85 mt-0.5">
                              {selectedDetailRow.calc.verifikasiCatatan ||
                                'Laporan memerlukan perbaikan oleh Dai/Daiyah dan pengiriman ulang.'}
                            </p>
                          </div>
                        </div>
                      ) : selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi ? (
                        <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 flex items-start gap-2.5 text-xs">
                          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                          <div>
                            <div className="font-bold text-amber-800 dark:text-amber-200">
                              Status Verifikasi: {selectedDetailRow.calc.verifikasiStatus}
                            </div>
                            <p className="text-[11px] text-amber-900/80 dark:text-amber-200/80 mt-0.5">
                              Skor akhir dan nominal kafalah tampil setelah diverifikasi oleh Verifikator. Rincian data laporan yang dikirim tetap dapat ditinjau di bawah ini.
                            </p>
                          </div>
                        </div>
                      ) : null}

                      {selectedDetailRow.calc.isHistoricalArchive && (
                        <div className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 p-3 flex items-center gap-2 text-xs font-semibold text-indigo-800 dark:text-indigo-200">
                          <Archive className="h-4 w-4 shrink-0" />
                          <span>Data ini berasal dari Arsip Historis ({formatYearMonthId(activeMonth)}).</span>
                        </div>
                      )}

                      {/* Ringkasan Identitas Laporan, Amanah & Persetujuan */}
                      <div
                        className="rounded-xl border p-3.5 space-y-2.5"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                      >
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                              Amanah di Lokasi Tugas
                            </div>
                            <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {selectedDetailRow.calc.amanahLabel || rep.amanah || '-'}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                              Status Laporan &amp; Verifikasi
                            </div>
                            <div className="mt-1 flex items-center gap-1.5 flex-wrap">
                              {(() => {
                                const rb = getReportStatusBadge(selectedDetailRow.calc);
                                return (
                                  <span
                                    className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold border"
                                    style={{
                                      backgroundColor: rb.bg,
                                      color: rb.text,
                                      borderColor: rb.border,
                                    }}
                                  >
                                    {rb.label}
                                  </span>
                                );
                              })()}
                            </div>
                          </div>
                          <div>
                            <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                              Waktu Kirim / Kode Laporan
                            </div>
                            <div className="font-semibold mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                              {rep.timestamp || '-'}
                              {rep.kode_laporan ? ` · ${rep.kode_laporan}` : ''}
                            </div>
                          </div>
                        </div>

                        {approvalUrls.length > 0 && (
                          <div className="pt-2 border-t flex flex-wrap items-center gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                            <span className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                              Lampiran Persetujuan:
                            </span>
                            {approvalUrls.map((url, idx) => (
                              <a
                                key={url}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold transition-colors hover:opacity-80"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                <span>Lampiran {idx + 1}</span>
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>

                      {/* Tabel Rekap Capaian Indikator & Skor (jika sudah diverifikasi) */}
                      {evalData && (
                        <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                          <table className="w-full text-left border-collapse">
                            <thead>
                              <tr
                                className="text-[10px] font-bold uppercase border-b"
                                style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                              >
                                <th className="py-2 px-3">Indikator Penilaian Kinerja</th>
                                <th className="py-2 px-3 text-right">Capaian</th>
                                <th className="py-2 px-3 text-right">Target</th>
                                <th className="py-2 px-3 text-right">Persen</th>
                                <th className="py-2 px-3 text-right">Skor</th>
                              </tr>
                            </thead>
                            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                              {evalData.indicatorBreakdown
                                .filter((b) => b.aktif)
                                .map((ind) => (
                                  <tr key={ind.key} style={{ borderColor: 'var(--border-subtle)' }}>
                                    <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                                      {ind.label}
                                      <span className="ml-1 text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                        ({ind.satuan})
                                      </span>
                                    </td>
                                    <td className="py-2 px-3 text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                      {formatNumberId(ind.aktual)}
                                    </td>
                                    <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                      {formatNumberId(ind.target)}
                                    </td>
                                    <td className="py-2 px-3 text-right tabular-nums font-semibold" style={{ color: 'var(--accent-primary)' }}>
                                      {ind.capaianPct.toFixed(0)}%
                                    </td>
                                    <td className="py-2 px-3 text-right font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                      {formatScoreId(ind.skor)}{' '}
                                      <span className="text-[10px] font-normal" style={{ color: 'var(--text-muted)' }}>
                                        / {formatScoreId(ind.nilaiMaks)}
                                      </span>
                                    </td>
                                  </tr>
                                ))}
                            </tbody>
                          </table>
                        </div>
                      )}

                      {/* A. Karya Unggulan Dai (A1–A5 Lengkap) */}
                      <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                          <Star className="h-4 w-4 text-amber-500 shrink-0" />
                          <span>A. Karya Unggulan Dai / KUD (A1–A5)</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          {[
                            { label: '1. Pengajar Al-Qur\'an', jml: rep.a1_jml, rincian: rep.a1_rincian },
                            {
                              label: isDaiyah ? '2. Murabbiyah / Pra Murabbiyah' : '2. Murabbi / Pra Murabbi',
                              jml: rep.a2_jml,
                              rincian: rep.a2_rincian,
                            },
                            { label: '3. Pengurus / Pra Pengurus', jml: rep.a3_jml, rincian: rep.a3_rincian },
                            { label: '4. Camaba STIBA', jml: rep.a4_jml, rincian: rep.a4_rincian },
                            { label: '5. Camaba Sekolah Dai', jml: rep.a5_jml, rincian: rep.a5_rincian },
                          ].map((item) => {
                            const lines = splitReportLines(item.rincian);
                            return (
                              <div
                                key={item.label}
                                className="rounded-xl border p-3 space-y-1.5"
                                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                    {item.label}
                                  </span>
                                  <span
                                    className="rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums"
                                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                                  >
                                    {formatNumberId(toNum(item.jml))}
                                  </span>
                                </div>
                                {lines.length === 0 ? (
                                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    Belum ada rincian.
                                  </p>
                                ) : (
                                  <ul className="space-y-0.5 text-[11px] list-decimal list-inside" style={{ color: 'var(--text-secondary)' }}>
                                    {lines.map((line, idx) => (
                                      <li key={idx} className="leading-relaxed">
                                        {line}
                                      </li>
                                    ))}
                                  </ul>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      </div>

                      {/* B. Aktivitas Berkantor & Sharing Dai */}
                      <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                          <Building2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                          <span>B. Aktivitas Berkantor &amp; Sharing Dai</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2.5">
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Jumlah Jam Berkantor</div>
                            <div className="text-base font-black tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {formatNumberId(toNum(rep.waktu_berkantor_jam))} Jam
                            </div>
                          </div>
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Sharing Bersama Dai DPW Lain</div>
                            <div className="text-base font-black tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {formatNumberId(toNum(rep.sharing_dai_jml))} Kali
                            </div>
                          </div>
                        </div>
                        {splitReportLines(rep.sharing_dai_rincian).length > 0 && (
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                              Rincian Sharing Inspirasi:
                            </div>
                            <ul className="space-y-0.5 text-[11px] list-decimal list-inside" style={{ color: 'var(--text-secondary)' }}>
                              {splitReportLines(rep.sharing_dai_rincian).map((line, idx) => (
                                <li key={idx}>{line}</li>
                              ))}
                            </ul>
                          </div>
                        )}
                      </div>

                      {/* C. Halaqah Tarbiyah (C1) & Halaqah Al-Qur'an (C2) */}
                      <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                          <Users className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                          <span>C. Halaqah Tarbiyah (C1) &amp; Halaqah Al-Qur&apos;an (C2)</span>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                          <div className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>Halaqah Tarbiyah (C1)</div>
                            <div className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              <strong>{formatNumberId(toNum(rep.c1_halaqah))}</strong> Halaqah ·{' '}
                              <strong>{formatNumberId(toNum(rep.c1_peserta))}</strong> Peserta ·{' '}
                              <strong>{formatNumberId(toNum(rep.c1_aktif))}</strong> Aktif
                            </div>
                            {splitReportLines(rep.c1_rincian).length > 0 && (
                              <ul className="space-y-0.5 text-[11px] pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                                {splitReportLines(rep.c1_rincian).map((l, idx) => (
                                  <li key={idx}>• {l}</li>
                                ))}
                              </ul>
                            )}
                          </div>

                          <div className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>Halaqah Al-Qur&apos;an (C2)</div>
                            <div className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              Total: <strong>{formatNumberId(toNum(rep.c2_total_halaqah))}</strong> HQ ·{' '}
                              <strong>{formatNumberId(toNum(rep.c2_total_peserta))}</strong> Peserta ·{' '}
                              <strong>{formatNumberId(toNum(rep.c2_total_aktif))}</strong> Aktif
                            </div>
                            <div className="text-[11px] tabular-nums space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                              <div>
                                Dirosa: {formatNumberId(toNum(rep.c2_dirosa_halaqah))} HQ ({formatNumberId(toNum(rep.c2_dirosa_peserta))} pst, {formatNumberId(toNum(rep.c2_dirosa_aktif))} aktif)
                              </div>
                              <div>
                                Tahsin: {formatNumberId(toNum(rep.c2_tahsin_halaqah))} HQ ({formatNumberId(toNum(rep.c2_tahsin_peserta))} pst, {formatNumberId(toNum(rep.c2_tahsin_aktif))} aktif)
                              </div>
                            </div>
                            {splitReportLines(rep.c2_rincian).length > 0 && (
                              <ul className="space-y-0.5 text-[11px] pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                                {splitReportLines(rep.c2_rincian).map((l, idx) => (
                                  <li key={idx}>• {l}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* D & E. Dakwah Umum & Silaturahmi */}
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                            <Megaphone className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                            <span>D. Dakwah Umum</span>
                          </div>
                          <div className="grid grid-cols-2 gap-2">
                            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Khotbah Jumat</div>
                              <div className="text-base font-black tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                                {formatNumberId(toNum(rep.khotbah_jumat))} kali
                              </div>
                            </div>
                            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Taklim / Tablig</div>
                              <div className="text-base font-black tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                                {formatNumberId(toNum(rep.taklim_tablig))} kali
                              </div>
                            </div>
                          </div>
                        </div>

                        <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                            <Handshake className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                            <span>E. Silaturahmi</span>
                          </div>
                          <div>
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Internal ({formatNumberId(toNum(rep.silaturahmi_internal_jml))})
                            </div>
                            {splitReportLines(rep.silaturahmi_internal_rincian).length === 0 ? (
                              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>-</p>
                            ) : (
                              <ul className="list-decimal list-inside text-[11px] mt-0.5 space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {splitReportLines(rep.silaturahmi_internal_rincian).map((l, idx) => (
                                  <li key={idx}>{l}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                          <div className="pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Eksternal ({formatNumberId(toNum(rep.silaturahmi_eksternal_jml))})
                            </div>
                            {splitReportLines(rep.silaturahmi_eksternal_rincian).length === 0 ? (
                              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>-</p>
                            ) : (
                              <ul className="list-decimal list-inside text-[11px] mt-0.5 space-y-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {splitReportLines(rep.silaturahmi_eksternal_rincian).map((l, idx) => (
                                  <li key={idx}>{l}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* F. Kegiatan Lainnya, Tarbiyah/Murabbi & Pimpinan Tempat Tugas */}
                      <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                        <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                          <ListChecks className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                          <span>F. Kegiatan Lainnya, Tarbiyah/Murabbi &amp; Pimpinan</span>
                        </div>
                        <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>Kegiatan Lainnya:</div>
                          <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                            {String(rep.kegiatan_lainnya || '').trim() || '-'}
                          </p>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Ketidakhadiran Tarbiyah</div>
                            <div className="font-extrabold text-sm tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {formatNumberId(toNum(rep.ketidakhadiran_tarbiyah))} kali
                            </div>
                            <div className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                              Marhalah: <strong style={{ color: 'var(--text-primary)' }}>{rep.marhalah || '-'}</strong>
                            </div>
                          </div>
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {isDaiyah ? 'Murabbiyah' : 'Murabbi'}
                            </div>
                            <div className="font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {rep.nama_murabbi || '-'}
                            </div>
                            <div className="text-[11px] font-mono-code mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                              {rep.wa_murabbi || '-'}
                            </div>
                          </div>
                          <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Pimpinan Tempat Tugas</div>
                            <div className="font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                              {rep.nama_pimpinan || '-'}
                            </div>
                            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                              {rep.jabatan_pimpinan || '-'}
                            </div>
                            <div className="text-[11px] font-mono-code mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                              {rep.wa_pimpinan || '-'}
                            </div>
                          </div>
                        </div>
                      </div>

                      {/* G. Tantangan Dakwah & Kisah Inspiratif */}
                      {(String(rep.tantangan_uraian || '').trim() ||
                        String(rep.tantangan_judul || '').trim() ||
                        String(rep.kisah_uraian || '').trim() ||
                        String(rep.kisah_judul || '').trim() ||
                        String(rep.evaluasi_pribadi || '').trim()) && (
                        <div className="rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center gap-2 font-extrabold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                            <BookOpen className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                            <span>G. Tantangan Dakwah &amp; Kisah Inspiratif</span>
                          </div>
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                            <div className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-bold text-amber-700 dark:text-amber-400">Tantangan Dakwah</span>
                                {rep.tantangan_kategori?.trim() && (
                                  <span
                                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                  >
                                    {rep.tantangan_kategori.trim()}
                                  </span>
                                )}
                              </div>
                              {rep.tantangan_judul?.trim() && (
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {rep.tantangan_judul.trim()}
                                </div>
                              )}
                              <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {rep.tantangan_uraian?.trim() || 'Belum diisi.'}
                              </p>
                            </div>
                            <div className="rounded-xl border p-3 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <span className="font-bold text-emerald-700 dark:text-emerald-400">Cerita Unik / Kisah Inspiratif</span>
                                {rep.kisah_kategori?.trim() && (
                                  <span
                                    className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                  >
                                    {rep.kisah_kategori.trim()}
                                  </span>
                                )}
                              </div>
                              {rep.kisah_judul?.trim() && (
                                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                  {rep.kisah_judul.trim()}
                                </div>
                              )}
                              <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {rep.kisah_uraian?.trim() || 'Belum diisi.'}
                              </p>
                            </div>
                          </div>
                          {rep.evaluasi_pribadi?.trim() && (
                            <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                                Catatan Evaluasi Pribadi:
                              </div>
                              <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {rep.evaluasi_pribadi.trim()}
                              </p>
                            </div>
                          )}
                        </div>
                      )}
                    </>
                  );
                })()}
              </div>
            )}

            {/* TAB 2: RINCIAN KAFALAH (Total Kafalah, Sumber Kafalah & Status Pembayaran Lajnah) */}
            {detailTab === 'kafalah' && (
              <div className="space-y-3.5">
                {selectedDetailRow.calc.isHistoricalArchive ? (
                  <div className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                      <Archive className="h-4 w-4 shrink-0" />
                      <span>Data Arsip Historis</span>
                    </div>
                    <p className="text-xs leading-relaxed text-indigo-900/90 dark:text-indigo-200/90">
                      Nominal kafalah bulan <strong>{formatYearMonthId(selectedDetailRow.calc.monthYm)}</strong> diambil langsung dari catatan arsip historis.
                    </p>
                    <div
                      className="rounded-xl border px-4 py-3 flex items-center justify-between gap-2"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Total Kafalah Final (Arsip)
                      </span>
                      <span className="text-lg font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(selectedDetailKafalahSources.totalKafalah)}
                      </span>
                    </div>
                    {selectedDetailRow.calc.historicalNote ? (
                      <div className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
                        Catatan arsip: {selectedDetailRow.calc.historicalNote}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <>
                    {selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi && (
                      <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 p-3 flex items-start gap-2 text-xs">
                        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
                        <span className="text-amber-900 dark:text-amber-200">
                          Laporan bulan ini masih berstatus <strong>{selectedDetailRow.calc.verifikasiStatus}</strong>. Nominal kafalah akan tampil setelah laporan diverifikasi (Diterima).
                        </span>
                      </div>
                    )}

                    {/* 1. Total Kafalah Bulanan */}
                    <div
                      className="rounded-xl border px-4 py-3.5 flex items-center justify-between gap-3"
                      style={{
                        borderColor: 'rgba(16, 185, 129, 0.35)',
                        backgroundColor: 'rgba(16, 185, 129, 0.08)',
                      }}
                    >
                      <div className="flex items-center gap-2.5">
                        <Wallet className="h-5 w-5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <div>
                          <div className="text-[11px] font-bold uppercase tracking-wide text-emerald-800 dark:text-emerald-300">
                            Total Kafalah Bulanan
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            Periode {formatYearMonthId(activeMonth)}
                          </div>
                        </div>
                      </div>
                      <span className="text-xl font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(selectedDetailKafalahSources.totalKafalah)}
                      </span>
                    </div>

                    {/* 2. Sumber Kafalah */}
                    <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div
                        className="px-4 py-2.5 border-b font-extrabold text-xs"
                        style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        Sumber Kafalah
                      </div>
                      <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {/* Tanggungan Lajnah (DPP) */}
                        <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <div>
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Tanggungan Lajnah (DPP)
                            </div>
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              Porsi kafalah yang ditanggung oleh Lajnah Dai DPP
                            </div>
                          </div>
                          <span className="font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                            {formatRupiah(selectedDetailKafalahSources.tanggunganLajnah)}
                          </span>
                        </div>

                        {/* Persaudaraan */}
                        <div className="px-4 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Persaudaraan
                            </div>
                            <span
                              className={`font-extrabold tabular-nums ${selectedDetailKafalahSources.persaudaraan > 0 ? 'text-teal-700 dark:text-teal-400' : ''}`}
                              style={selectedDetailKafalahSources.persaudaraan <= 0 ? { color: 'var(--text-muted)' } : undefined}
                            >
                              {formatRupiah(selectedDetailKafalahSources.persaudaraan)}
                            </span>
                          </div>
                          {selectedDetailKafalahSources.persaudaraanItems.length > 0 && (
                            <div className="pl-3 border-l-2 border-teal-500/40 space-y-1">
                              {selectedDetailKafalahSources.persaudaraanItems.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    {item.label}
                                    {item.isFull ? ' (Full 100%)' : ''}
                                    {item.keterangan ? ` · ${item.keterangan}` : ''}
                                  </span>
                                  <span className="font-bold tabular-nums text-teal-700 dark:text-teal-400">
                                    {formatRupiah(item.nominal)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Tanggungan DPW */}
                        <div className="px-4 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Tanggungan DPW
                            </div>
                            <span
                              className={`font-extrabold tabular-nums ${selectedDetailKafalahSources.tanggunganDpw > 0 ? 'text-sky-700 dark:text-sky-400' : ''}`}
                              style={selectedDetailKafalahSources.tanggunganDpw <= 0 ? { color: 'var(--text-muted)' } : undefined}
                            >
                              {formatRupiah(selectedDetailKafalahSources.tanggunganDpw)}
                            </span>
                          </div>
                          {selectedDetailKafalahSources.tanggunganDpwItems.length > 0 && (
                            <div className="pl-3 border-l-2 border-sky-500/40 space-y-1">
                              {selectedDetailKafalahSources.tanggunganDpwItems.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    {item.label}
                                    {item.isFull ? ' (Full 100%)' : ''}
                                    {item.keterangan ? ` · ${item.keterangan}` : ''}
                                  </span>
                                  <span className="font-bold tabular-nums text-sky-700 dark:text-sky-400">
                                    {formatRupiah(item.nominal)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Tanggungan DPD */}
                        <div className="px-4 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Tanggungan DPD
                            </div>
                            <span
                              className={`font-extrabold tabular-nums ${selectedDetailKafalahSources.tanggunganDpd > 0 ? 'text-indigo-700 dark:text-indigo-400' : ''}`}
                              style={selectedDetailKafalahSources.tanggunganDpd <= 0 ? { color: 'var(--text-muted)' } : undefined}
                            >
                              {formatRupiah(selectedDetailKafalahSources.tanggunganDpd)}
                            </span>
                          </div>
                          {selectedDetailKafalahSources.tanggunganDpdItems.length > 0 && (
                            <div className="pl-3 border-l-2 border-indigo-500/40 space-y-1">
                              {selectedDetailKafalahSources.tanggunganDpdItems.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    {item.label}
                                    {item.isFull ? ' (Full 100%)' : ''}
                                    {item.keterangan ? ` · ${item.keterangan}` : ''}
                                  </span>
                                  <span className="font-bold tabular-nums text-indigo-700 dark:text-indigo-400">
                                    {formatRupiah(item.nominal)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>

                        {/* Tanggungan Lainnya */}
                        <div className="px-4 py-2.5 space-y-1.5" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <div className="flex items-center justify-between gap-2">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              Tanggungan Lainnya
                            </div>
                            <span
                              className={`font-extrabold tabular-nums ${selectedDetailKafalahSources.tanggunganLainnya > 0 ? 'text-violet-700 dark:text-violet-400' : ''}`}
                              style={selectedDetailKafalahSources.tanggunganLainnya <= 0 ? { color: 'var(--text-muted)' } : undefined}
                            >
                              {formatRupiah(selectedDetailKafalahSources.tanggunganLainnya)}
                            </span>
                          </div>
                          {selectedDetailKafalahSources.tanggunganLainnyaItems.length > 0 && (
                            <div className="pl-3 border-l-2 border-violet-500/40 space-y-1">
                              {selectedDetailKafalahSources.tanggunganLainnyaItems.map((item, idx) => (
                                <div key={idx} className="flex items-center justify-between gap-2 text-[11px]">
                                  <span style={{ color: 'var(--text-secondary)' }}>
                                    {item.label}
                                    {item.isFull ? ' (Full 100%)' : ''}
                                    {item.keterangan ? ` · ${item.keterangan}` : ''}
                                  </span>
                                  <span className="font-bold tabular-nums text-violet-700 dark:text-violet-400">
                                    {formatRupiah(item.nominal)}
                                  </span>
                                </div>
                              ))}
                            </div>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* 3. Status Pembayaran / Penyaluran dari Lajnah */}
                    {(() => {
                      const payBadge = getPenyaluranBadgeStyle(selectedDetailKafalahSources.statusPenyaluran);
                      return (
                        <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                          <div
                            className="px-4 py-2.5 border-b flex items-center justify-between gap-2"
                            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                          >
                            <span className="font-extrabold text-xs flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                              <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 dark:text-emerald-400" />
                              <span>Status Pembayaran dari Lajnah</span>
                            </span>
                            <span
                              className="rounded-md px-2 py-0.5 text-[10px] font-bold border"
                              style={{
                                backgroundColor: payBadge.bg,
                                color: payBadge.text,
                                borderColor: payBadge.border,
                              }}
                            >
                              {selectedDetailKafalahSources.statusPenyaluran}
                            </span>
                          </div>
                          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                            <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                              <span style={{ color: 'var(--text-secondary)' }}>Tagihan Tanggungan Lajnah</span>
                              <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                {formatRupiah(selectedDetailKafalahSources.tanggunganLajnah)}
                              </span>
                            </div>
                            <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                              <span style={{ color: 'var(--text-secondary)' }}>Sudah Terbayarkan dari Lajnah</span>
                              <span className="font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                                {formatRupiah(selectedDetailKafalahSources.terbayarkanLajnah)}
                              </span>
                            </div>
                            <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                              <span style={{ color: 'var(--text-secondary)' }}>Sisa Belum Terbayar dari Lajnah</span>
                              <span
                                className={`font-extrabold tabular-nums ${
                                  selectedDetailKafalahSources.sisaLajnah > 0
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-700 dark:text-emerald-400'
                                }`}
                              >
                                {formatRupiah(selectedDetailKafalahSources.sisaLajnah)}
                              </span>
                            </div>
                            {selectedDetailKafalahSources.lebihBayarLajnah > 0 && (
                              <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                                <span style={{ color: 'var(--text-secondary)' }}>Lebih Bayar dari Lajnah</span>
                                <span className="font-bold tabular-nums text-sky-700 dark:text-sky-400">
                                  {formatRupiah(selectedDetailKafalahSources.lebihBayarLajnah)}
                                </span>
                              </div>
                            )}
                          </div>

                          {selectedDetailRow.calc.disbursementItems.length > 0 && (
                            <div
                              className="px-4 py-3 border-t space-y-2"
                              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                            >
                              <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                                Riwayat Penyaluran dari Lajnah ({selectedDetailRow.calc.disbursementItems.length} transaksi)
                              </div>
                              <div className="space-y-1.5">
                                {selectedDetailRow.calc.disbursementItems.map((tr) => (
                                  <div
                                    key={tr.id}
                                    className="rounded-lg border px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                                  >
                                    <div className="min-w-0">
                                      <div className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                        Tgl: {tr.tanggalPenyaluran || '-'}
                                      </div>
                                      {tr.keterangan && (
                                        <div className="truncate text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                          {tr.keterangan}
                                        </div>
                                      )}
                                    </div>
                                    <span className="font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 shrink-0">
                                      {formatRupiah(tr.nominal)}
                                    </span>
                                  </div>
                                ))}
                              </div>
                            </div>
                          )}
                        </div>
                      );
                    })()}
                  </>
                )}
              </div>
            )}

            {/* TAB 3: RIWAYAT BULANAN (GRAFIK & TABEL + FILTER PERIODE) */}
            {detailTab === 'riwayat' && (
              <div className="space-y-3">
                {selectedDaiAllHistoryAsc.length === 0 ? (
                  <div
                    className="rounded-xl border p-6 text-center text-xs"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                  >
                    Belum ada riwayat laporan aktif maupun arsip historis untuk Dai ini.
                  </div>
                ) : (
                  <>
                    <PeriodRangeControlBar
                      availableMonthsAsc={selectedDaiHistoryMonthsAsc}
                      preset={daiHistoryRangePreset}
                      onChangePreset={setDaiHistoryRangePreset}
                      customStartYm={daiHistoryCustomStartYm}
                      customEndYm={daiHistoryCustomEndYm}
                      onChangeCustomStart={setDaiHistoryCustomStartYm}
                      onChangeCustomEnd={setDaiHistoryCustomEndYm}
                      viewMode={daiHistoryViewMode}
                      onChangeViewMode={setDaiHistoryViewMode}
                      compact
                    />

                    {(daiHistoryViewMode === 'both' || daiHistoryViewMode === 'chart') &&
                      selectedDaiChartData.length > 0 && (
                        <div
                          className="rounded-xl border p-3.5 space-y-2"
                          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                        >
                          <div className="text-[11px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                            Grafik Nilai Kinerja &amp; Total Kafalah ({selectedDaiChartData.length} bulan dengan data)
                          </div>
                          <div className="h-56 w-full">
                            <ResponsiveContainer width="100%" height="100%">
                              <ComposedChart data={selectedDaiChartData} margin={{ top: 8, right: 12, left: -8, bottom: 0 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                                <XAxis dataKey="shortLabel" tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                                <YAxis yAxisId="left" domain={[0, 100]} tick={{ fontSize: 10, fill: 'var(--text-muted)' }} />
                                <YAxis
                                  yAxisId="right"
                                  orientation="right"
                                  tick={{ fontSize: 10, fill: 'var(--text-muted)' }}
                                  tickFormatter={(v) => `${v} jt`}
                                />
                                <Tooltip
                                  contentStyle={{
                                    backgroundColor: 'var(--bg-popover)',
                                    borderColor: 'var(--border-subtle)',
                                    borderRadius: '10px',
                                    fontSize: '11px',
                                  }}
                                  formatter={(value, name) => {
                                    const labelName = String(name ?? '');
                                    if (labelName === 'Total Kafalah (Jt)') {
                                      return [`Rp ${formatNumberId(Math.round(Number(value ?? 0) * 1_000_000))}`, 'Total Kafalah'];
                                    }
                                    return [formatScoreId(Number(value ?? 0)), labelName];
                                  }}
                                  labelFormatter={(label) => {
                                    const found = selectedDaiChartData.find((r) => r.shortLabel === label);
                                    return found ? found.monthLabel : String(label);
                                  }}
                                />
                                <Legend wrapperStyle={{ fontSize: '11px' }} />
                                <Bar
                                  yAxisId="right"
                                  dataKey="totalKafalahJuta"
                                  name="Total Kafalah (Jt)"
                                  fill="#10b981"
                                  fillOpacity={0.35}
                                  radius={[5, 5, 0, 0]}
                                />
                                <Line
                                  yAxisId="left"
                                  type="monotone"
                                  dataKey="nilaiKinerja"
                                  name="Nilai Kinerja"
                                  stroke="#0f766e"
                                  strokeWidth={2.5}
                                  dot={{ r: 3.5 }}
                                />
                              </ComposedChart>
                            </ResponsiveContainer>
                          </div>
                        </div>
                      )}

                    {(daiHistoryViewMode === 'both' || daiHistoryViewMode === 'table') && (
                      <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                        <table className="w-full text-left border-collapse">
                          <thead>
                            <tr
                              className="text-[10px] font-bold uppercase border-b"
                              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                            >
                              <th className="py-2 px-3">Periode</th>
                              <th className="py-2 px-3">Status Laporan</th>
                              <th className="py-2 px-3 text-right">Nilai Kinerja</th>
                              <th className="py-2 px-3 text-right">Total Kafalah</th>
                              <th className="py-2 px-3 text-right">Status Pembayaran Lajnah</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                            {[...selectedDaiFilteredHistoryAsc].reverse().map((h) => (
                              <tr key={h.monthYm} style={{ borderColor: 'var(--border-subtle)' }}>
                                <td className="py-2 px-3 font-bold" style={{ color: 'var(--text-primary)' }}>
                                  <div className="flex items-center gap-1.5">
                                    <span>{formatYearMonthId(h.monthYm)}</span>
                                    {h.isHistoricalArchive && (
                                      <span className="rounded px-1.5 py-0.5 text-[9px] font-bold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                        Arsip
                                      </span>
                                    )}
                                  </div>
                                </td>
                                <td className="py-2 px-3" style={{ color: 'var(--text-secondary)' }}>
                                  {h.hasReport ? h.verifikasiStatus : 'Belum Lapor'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                  {h.evaluation && !h.nilaiTersembunyiBelumVerifikasi
                                    ? `${formatScoreId(h.nilaiKinerja)} (${h.evaluation.level.nama})`
                                    : '-'}
                                </td>
                                <td className="py-2 px-3 text-right font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  {formatRupiah(h.totalKafalah)}
                                </td>
                                <td className="py-2 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                  {h.isHistoricalArchive
                                    ? 'Arsip Historis'
                                    : `${h.statusPenyaluran} · Bayar ${formatRupiah(h.kafalahDisalurkan)}${
                                        h.kafalahBelumTersalurkan > 0
                                          ? ` · Sisa ${formatRupiah(h.kafalahBelumTersalurkan)}`
                                          : ''
                                      }`}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}
          </div>
        </AppModal>
      )}
    </div>
  );
};
