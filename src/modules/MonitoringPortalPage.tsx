import React, { useCallback, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  Archive,
  ArrowLeft,
  Award,
  Banknote,
  BarChart3,
  Calendar,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  Eye,
  EyeOff,
  FileCheck2,
  Lock,
  LogOut,
  MapPin,
  Phone,
  RefreshCw,
  Search,
  ShieldCheck,
  Table2,
  TrendingUp,
  UserCheck,
  Users,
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
  MonitoringDaiUser,
  MonitoringDataPayload,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, formatRupiah } from '../utils/formatters';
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

  // State Dashboard Monitoring
  const [selectedMonth, setSelectedMonth] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [refreshError, setRefreshError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [filterKabupaten, setFilterKabupaten] = useState('ALL');
  const [filterStatusLapor, setFilterStatusLapor] = useState<'ALL' | 'SUDAH' | 'BELUM'>('ALL');
  const [filterStatusAktif, setFilterStatusAktif] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('ALL');
  const [mainSectionMode, setMainSectionMode] = useState<'monthly' | 'trend'>('monthly');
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
        setSelectedMonth(res.data.selectedMonth || res.data.months[0] || '');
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

  const handleRefresh = useCallback(async () => {
    if (!authToken) return;
    setRefreshing(true);
    setRefreshError('');
    try {
      const res = await apiService.getMonitoringData({
        token: authToken,
        bulan: selectedMonth || undefined,
      });
      if (res.ok && res.data) {
        setPayload(res.data);
        if (!selectedMonth && res.data.selectedMonth) {
          setSelectedMonth(res.data.selectedMonth);
        }
      } else if (res.unauthorized) {
        setAuthToken('');
        setPayload(null);
        setLoginError(res.error || 'Sesi telah berakhir. Silakan login kembali.');
      } else {
        setRefreshError(res.error || 'Gagal memperbarui data monitoring.');
      }
    } finally {
      setRefreshing(false);
    }
  }, [authToken, selectedMonth]);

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
    const set = new Set<string>(payload?.months || []);
    historicalByDaiYm.forEach((rec) => {
      if (/^\d{4}-\d{2}$/.test(rec.bulanYm)) set.add(rec.bulanYm);
    });
    const list = Array.from(set).sort((a, b) => b.localeCompare(a));
    return list.length > 0 ? list : [payload?.selectedMonth || '2026-10'];
  }, [payload?.months, payload?.selectedMonth, historicalByDaiYm]);

  const pseudoUsers = useMemo(
    () => (payload?.daiUsers || []).map(toPseudoUserAccount),
    [payload?.daiUsers]
  );

  const activeMonth = selectedMonth || payload?.selectedMonth || availableMonths[0] || '2026-10';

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

  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return calculatedRows.filter(({ raw, calc }) => {
      if (filterKabupaten !== 'ALL' && calc.kabupatenPenempatan !== filterKabupaten) return false;
      if (filterStatusLapor === 'SUDAH' && !calc.hasReport) return false;
      if (filterStatusLapor === 'BELUM' && calc.hasReport) return false;
      const isAktif = String(raw.statusKeaktifan || 'Aktif').toLowerCase() === 'aktif';
      if (filterStatusAktif === 'AKTIF' && !isAktif) return false;
      if (filterStatusAktif === 'NONAKTIF' && isAktif) return false;
      if (!q) return true;
      const hay = [
        calc.namaDai,
        raw.id,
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
  }, [calculatedRows, searchQuery, filterKabupaten, filterStatusLapor, filterStatusAktif]);

  const summary = useMemo(() => {
    const totalDai = filteredRows.length;
    let aktifCount = 0;
    let melaporCount = 0;
    let terverifikasiCount = 0;
    let sumNilai = 0;
    let nilaiCount = 0;
    let totalKafalah = 0;
    let totalTanggunganDaerah = 0;
    let totalLajnah = 0;
    let totalDisalurkan = 0;

    for (const { raw, calc } of filteredRows) {
      if (String(raw.statusKeaktifan || 'Aktif').toLowerCase() === 'aktif') aktifCount++;
      if (calc.hasReport) melaporCount++;
      if (calc.verifikasiStatus === 'Diterima') terverifikasiCount++;
      if (calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation) {
        sumNilai += calc.nilaiKinerja;
        nilaiCount++;
      }
      totalKafalah += calc.totalKafalah;
      totalTanggunganDaerah += calc.tanggunganPihakLain + calc.tanggunganPersaudaraan;
      totalLajnah += calc.tanggunganDpp;
      totalDisalurkan += calc.kafalahDisalurkan;
    }

    return {
      totalDai,
      aktifCount,
      melaporCount,
      terverifikasiCount,
      avgNilai: nilaiCount > 0 ? sumNilai / nilaiCount : 0,
      nilaiCount,
      totalKafalah,
      totalTanggunganDaerah,
      totalLajnah,
      totalDisalurkan,
    };
  }, [filteredRows]);

  const selectedDetailRow = useMemo(
    () => calculatedRows.find((r) => r.raw.id === detailDaiId) || null,
    [calculatedRows, detailDaiId]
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
    const rows = filteredRows.map(({ raw, calc }, idx) => ({
      No: idx + 1,
      'ID Dai': raw.id,
      'Nama Dai / Daiyah': calc.namaDai,
      Kategori: raw.gender === 'P' ? 'Daiyah' : 'Dai',
      Status: raw.statusKeaktifan || 'Aktif',
      'SK Tugas': raw.skPenempatan || raw.nomorSK || '-',
      'Tanggal SK / Mutasi': raw.tanggalSK || raw.tanggalMutasi || '-',
      Provinsi: calc.provinsiPenempatan || '-',
      'Kabupaten / Kota': calc.kabupatenPenempatan || '-',
      'Unit Penempatan': calc.unitPenempatan || '-',
      'Status Laporan': calc.hasReport ? calc.verifikasiStatus : 'Belum Lapor',
      'Total Nilai Kinerja':
        calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation
          ? calc.nilaiKinerja
          : 0,
      'Level Kinerja':
        calc.hasReport && !calc.nilaiTersembunyiBelumVerifikasi && calc.evaluation
          ? calc.evaluation.level.nama
          : '-',
      'Total Kafalah (Rp)': calc.totalKafalah,
      'Tanggungan DPW/DPD/Lain (Rp)': calc.tanggunganPihakLain + calc.tanggunganPersaudaraan,
      'Tagihan Lajnah (Rp)': calc.tanggunganDpp,
      'Sudah Disalurkan (Rp)': calc.kafalahDisalurkan,
      'Status Penyaluran': calc.statusPenyaluran,
    }));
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
    <div className="min-h-screen flex flex-col" style={{ backgroundColor: 'var(--bg-canvas)' }}>
      {/* Top Executive Header */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="max-w-7xl mx-auto px-3 sm:px-5 py-3 flex flex-wrap items-center justify-between gap-3">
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
      <main className="flex-1 max-w-7xl w-full mx-auto px-3 sm:px-5 py-5 space-y-4">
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
          <div className="flex flex-wrap items-center gap-2">
            <div className="relative flex-1 min-w-[200px] sm:w-64">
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

            <div
              className="inline-flex items-center rounded-xl border p-0.5 h-9"
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
            >
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'SUDAH', label: 'Sudah Lapor' },
                  { id: 'BELUM', label: 'Belum Lapor' },
                ] as const
              ).map((opt) => {
                const active = filterStatusLapor === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setFilterStatusLapor(opt.id)}
                    className="h-full px-2.5 rounded-lg text-[11px] font-bold cursor-pointer transition-all"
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
              className="h-9 rounded-xl border px-2.5 text-xs font-semibold cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="ALL">Semua Status</option>
              <option value="AKTIF">Aktif Saja</option>
              <option value="NONAKTIF">Nonaktif / Cuti</option>
            </select>
          </div>
        </div>

        {/* 4 KPI Summary Cards */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div className="surface-card p-4 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span>Dai Dipantau</span>
              <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(summary.totalDai)}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {formatNumberId(summary.aktifCount)} aktif · {formatNumberId(summary.totalDai - summary.aktifCount)} lainnya
            </p>
          </div>

          <div className="surface-card p-4 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span>Kepatuhan Lapor</span>
              <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(summary.melaporCount)}
              <span className="text-sm font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>
                / {formatNumberId(summary.totalDai)}
              </span>
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Terverifikasi (Diterima): <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(summary.terverifikasiCount)}</strong>
            </p>
          </div>

          <div className="surface-card p-4 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span>Rata-rata Kinerja</span>
              <Award className="h-4 w-4 text-amber-600 dark:text-amber-400" />
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {summary.nilaiCount > 0 ? formatScoreId(summary.avgNilai) : '-'}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Dari {formatNumberId(summary.nilaiCount)} Dai dinilai bulan ini
            </p>
          </div>

          <div className="surface-card p-4 space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              <span>Total Kafalah</span>
              <Banknote className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
            </div>
            <div className="text-xl sm:text-2xl font-black tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatRupiah(summary.totalKafalah)}
            </div>
            <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Lajnah: {formatRupiah(summary.totalLajnah)} · Daerah: {formatRupiah(summary.totalTanggunganDaerah)}
            </p>
          </div>
        </div>

        {/* Mode Switcher: Bulan Aktif (Tabel Dai) vs Tren Multi-Bulan (Grafik & Tabel) */}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div
            className="inline-flex items-center rounded-xl border p-1"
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
              <Table2 className="h-3.5 w-3.5" />
              Daftar Dai ({formatYearMonthId(activeMonth)})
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
              <TrendingUp className="h-3.5 w-3.5" />
              Tren Multi-Bulan (Grafik &amp; Tabel)
            </button>
          </div>
          {historicalByDaiYm.size > 0 && (
            <span className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold text-indigo-700 dark:text-indigo-300 border-indigo-400/40 bg-indigo-500/10">
              <Archive className="h-3.5 w-3.5" />
              Mencakup {formatNumberId(historicalByDaiYm.size)} data arsip historis
            </span>
          )}
        </div>

        {/* Tren Multi-Bulan Wilayah (Grafik & Tabel) */}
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
                Klik tombol <strong>Rincian</strong> pada setiap Dai untuk melihat capaian indikator kinerja, breakdown kafalah &amp; riwayat grafik.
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
                      <th className="py-3 px-3 text-center">Total Kinerja</th>
                      <th className="py-3 px-3 text-right">Total Kafalah</th>
                      <th className="py-3 px-4 text-center w-36">Rincian</th>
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
                      const isAktif = String(raw.statusKeaktifan || 'Aktif').toLowerCase() === 'aktif';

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
                                <div className="flex items-center gap-1.5">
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
                              <div className="inline-flex flex-col items-center gap-0.5">
                                <span className="text-xs font-bold text-amber-600 dark:text-amber-400">
                                  {calc.verifikasiStatus}
                                </span>
                                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Menunggu verifikasi
                                </span>
                              </div>
                            ) : (
                              <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                                Belum Lapor
                              </span>
                            )}
                          </td>

                          <td className="py-3 px-3 text-right">
                            <div className="text-sm font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {formatRupiah(calc.totalKafalah)}
                            </div>
                            <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {calc.isHistoricalArchive
                                ? 'Arsip Historis (Final Excel)'
                                : `${
                                    calc.tanggunganPihakLain + calc.tanggunganPersaudaraan > 0
                                      ? `Daerah ${formatRupiah(calc.tanggunganPihakLain + calc.tanggunganPersaudaraan)} · `
                                      : ''
                                  }${calc.statusPenyaluran}`}
                            </div>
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
                  return (
                    <div key={raw.id} className="p-3.5 space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="font-extrabold text-sm leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {calc.namaDai}
                          </div>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {raw.id} · {calc.kabupatenPenempatan || calc.provinsiPenempatan || '-'}
                            {calc.unitPenempatan ? ` (${calc.unitPenempatan})` : ''}
                          </div>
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
                                {calc.hasReport ? calc.verifikasiStatus : 'Belum'}
                              </span>
                            )}
                          </div>
                        </div>
                        <div className="rounded-lg border p-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>Kafalah</div>
                          <div className="font-black tabular-nums text-xs mt-0.5 text-emerald-700 dark:text-emerald-400">
                            {formatRupiah(calc.totalKafalah)}
                          </div>
                        </div>
                      </div>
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
      {selectedDetailRow && (
        <AppModal
          open={Boolean(selectedDetailRow)}
          onClose={() => setDetailDaiId(null)}
          title={selectedDetailRow.calc.namaDai}
          subtitle={`${selectedDetailRow.raw.id} · ${selectedDetailRow.calc.kabupatenPenempatan || selectedDetailRow.calc.provinsiPenempatan || '-'} · SK: ${selectedDetailRow.raw.skPenempatan || selectedDetailRow.raw.nomorSK || '-'} · ${formatYearMonthId(activeMonth)}`}
          maxWidthClass="max-w-4xl"
        >
          <div className="space-y-4 text-xs">
            {/* Quick Summary Strip */}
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
                  {formatRupiah(selectedDetailRow.calc.totalKafalah)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedDetailRow.calc.isKafalahKhusus ? 'Kafalah Khusus' : 'Formula Kinerja'}
                </div>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Tanggungan Daerah</div>
                <div className="mt-1 text-lg font-black tabular-nums text-sky-700 dark:text-sky-400">
                  {formatRupiah(
                    selectedDetailRow.calc.tanggunganPihakLain +
                      selectedDetailRow.calc.tanggunganPersaudaraan
                  )}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Lajnah: {formatRupiah(selectedDetailRow.calc.tanggunganDpp)}
                </div>
              </div>

              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>Penyaluran</div>
                <div className="mt-1 text-lg font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(selectedDetailRow.calc.kafalahDisalurkan)}
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Status: {selectedDetailRow.calc.statusPenyaluran}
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

            {/* TAB 1: RINCIAN KINERJA */}
            {detailTab === 'kinerja' && (
              <div className="space-y-4">
                {!selectedDetailRow.calc.hasReport ? (
                  <div className="rounded-xl border p-6 text-center" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <Clock className="h-7 w-7 mx-auto mb-2 opacity-50" style={{ color: 'var(--text-muted)' }} />
                    <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                      Belum Mengirim Laporan Kinerja
                    </div>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Dai/Daiyah ini belum mengirim laporan kinerja untuk periode {formatYearMonthId(activeMonth)}.
                    </p>
                  </div>
                ) : selectedDetailRow.calc.nilaiTersembunyiBelumVerifikasi || !selectedDetailRow.calc.evaluation ? (
                  <div className="rounded-xl border p-6 text-center" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <AlertCircle className="h-7 w-7 mx-auto mb-2 text-amber-500" />
                    <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                      Laporan Menunggu Verifikasi ({selectedDetailRow.calc.verifikasiStatus})
                    </div>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                      Rincian skor dan kafalah akan tampil setelah laporan diverifikasi oleh Verifikator.
                    </p>
                  </div>
                ) : (
                  <>
                    {/* Indikator Utama */}
                    <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                      <table className="w-full text-left border-collapse">
                        <thead>
                          <tr
                            className="text-[10px] font-bold uppercase border-b"
                            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                          >
                            <th className="py-2 px-3">Indikator Kinerja</th>
                            <th className="py-2 px-3 text-right">Capaian</th>
                            <th className="py-2 px-3 text-right">Target</th>
                            <th className="py-2 px-3 text-right">Persen</th>
                            <th className="py-2 px-3 text-right">Skor</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          {selectedDetailRow.calc.evaluation.indicatorBreakdown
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

                    {/* Karya Unggulan Dai */}
                    {selectedDetailRow.calc.evaluation.karyaUnggulanBreakdown.some((k) => k.jumlah > 0) && (
                      <div className="rounded-xl border p-3.5 space-y-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                        <div className="font-bold text-xs flex items-center justify-between" style={{ color: 'var(--text-primary)' }}>
                          <span>Karya Unggulan Dai (KUD)</span>
                          <span className="text-emerald-700 dark:text-emerald-400 tabular-nums">
                            +{formatRupiah(selectedDetailRow.calc.evaluation.totalKaryaUnggulanRp)}
                          </span>
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                          {selectedDetailRow.calc.evaluation.karyaUnggulanBreakdown
                            .filter((k) => k.jumlah > 0)
                            .map((k) => (
                              <div
                                key={k.key}
                                className="rounded-lg border px-2.5 py-2 flex items-center justify-between gap-2"
                                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                              >
                                <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {k.label} ({k.jumlah} {k.satuan})
                                </span>
                                <span className="font-bold tabular-nums shrink-0 text-emerald-700 dark:text-emerald-400">
                                  {formatRupiah(k.subtotalRp)}
                                </span>
                              </div>
                            ))}
                        </div>
                      </div>
                    )}

                    {/* Amanah & Catatan Laporan */}
                    {selectedDetailRow.calc.report && (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <div className="rounded-xl border p-3 space-y-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                            Amanah di Lokasi Tugas
                          </div>
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {selectedDetailRow.calc.amanahLabel || '-'}
                          </div>
                        </div>
                        <div className="rounded-xl border p-3 space-y-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                          <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                            Kendala / Catatan Lapangan
                          </div>
                          <div style={{ color: 'var(--text-secondary)' }}>
                            {String(
                              selectedDetailRow.calc.report.tantangan_uraian ||
                                selectedDetailRow.calc.report.evaluasi_pribadi ||
                                selectedDetailRow.calc.report.kegiatan_lainnya ||
                                '-'
                            )}
                          </div>
                        </div>
                      </div>
                    )}
                  </>
                )}
              </div>
            )}

            {/* TAB 2: RINCIAN KAFALAH */}
            {detailTab === 'kafalah' && (
              <div className="space-y-3">
                {selectedDetailRow.calc.isHistoricalArchive ? (
                  <div className="rounded-xl border border-indigo-400/40 bg-indigo-500/10 p-4 space-y-2.5">
                    <div className="flex items-center gap-2 text-xs font-extrabold text-indigo-800 dark:text-indigo-200">
                      <Archive className="h-4 w-4 shrink-0" />
                      <span>Data Arsip Historis (Impor Excel)</span>
                    </div>
                    <p className="text-xs leading-relaxed text-indigo-900/90 dark:text-indigo-200/90">
                      Nominal kafalah bulan <strong>{formatYearMonthId(selectedDetailRow.calc.monthYm)}</strong> diambil langsung dari catatan arsip historis (tidak memakai rumus pokok, tunjangan, tanggungan, atau potongan sistem saat ini).
                    </p>
                    <div
                      className="rounded-xl border px-4 py-3 flex items-center justify-between gap-2"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                    >
                      <span className="text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                        Total Kafalah Final (Arsip)
                      </span>
                      <span className="text-lg font-black tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(selectedDetailRow.calc.totalKafalah)}
                      </span>
                    </div>
                    {selectedDetailRow.calc.historicalNote ? (
                      <div className="text-[11px] text-indigo-900/80 dark:text-indigo-200/80">
                        Catatan arsip: {selectedDetailRow.calc.historicalNote}
                      </div>
                    ) : null}
                  </div>
                ) : (
                  <div className="rounded-xl border divide-y overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                    {[
                      selectedDetailRow.calc.isKafalahKhusus
                        ? { label: 'Nominal Kafalah Khusus', val: selectedDetailRow.calc.kafalahKhususNominal }
                        : { label: 'Kafalah Pokok', val: selectedDetailRow.calc.kafalahPokok },
                      ...(!selectedDetailRow.calc.isKafalahKhusus
                        ? [
                            { label: 'Tunjangan Kinerja', val: selectedDetailRow.calc.tunjanganKinerja },
                            { label: 'Tunjangan Amanah', val: selectedDetailRow.calc.tunjanganAmanah },
                            { label: 'Tunjangan Wilayah', val: selectedDetailRow.calc.tunjanganWilayah },
                            {
                              label: `Tunjangan Keluarga (${selectedDetailRow.calc.jumlahIstri} Istri, ${selectedDetailRow.calc.jumlahAnak} Anak)`,
                              val: selectedDetailRow.calc.tunjanganKeluarga,
                            },
                          ]
                        : []),
                      { label: 'Bonus Karya Unggulan Dai (KUD)', val: selectedDetailRow.calc.bonusKud },
                      ...(selectedDetailRow.calc.totalPenambah > 0
                        ? [{ label: 'Penambah Kafalah', val: selectedDetailRow.calc.totalPenambah }]
                        : []),
                      ...(selectedDetailRow.calc.totalPengurang > 0
                        ? [{ label: 'Pengurang Kafalah', val: -selectedDetailRow.calc.totalPengurang }]
                        : []),
                      ...(selectedDetailRow.calc.potonganIzin > 0
                        ? [{ label: 'Potongan Izin / Cuti', val: -selectedDetailRow.calc.potonganIzin }]
                        : []),
                    ].map((row) => (
                      <div
                        key={row.label}
                        className="px-4 py-2.5 flex items-center justify-between gap-2"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                      >
                        <span className="font-medium" style={{ color: 'var(--text-secondary)' }}>{row.label}</span>
                        <span
                          className={`font-bold tabular-nums ${
                            row.val < 0 ? 'text-rose-600 dark:text-rose-400' : ''
                          }`}
                          style={row.val >= 0 ? { color: 'var(--text-primary)' } : undefined}
                        >
                          {row.val < 0 ? `- ${formatRupiah(Math.abs(row.val))}` : formatRupiah(row.val)}
                        </span>
                      </div>
                    ))}

                    <div
                      className="px-4 py-3 flex items-center justify-between gap-2 font-extrabold"
                      style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}
                    >
                      <span>Total Kafalah Bulanan</span>
                      <span className="text-base tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(selectedDetailRow.calc.totalKafalah)}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Ditanggung DPW / DPD / Pihak Lain</span>
                      <span className="font-bold tabular-nums text-sky-700 dark:text-sky-400">
                        {formatRupiah(
                          selectedDetailRow.calc.tanggunganPihakLain +
                            selectedDetailRow.calc.tanggunganPersaudaraan
                        )}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Tagihan Lajnah Dai DPP</span>
                      <span className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {formatRupiah(selectedDetailRow.calc.tanggunganDpp)}
                      </span>
                    </div>
                    <div className="px-4 py-2.5 flex items-center justify-between gap-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <span style={{ color: 'var(--text-secondary)' }}>Sudah Disalurkan ({selectedDetailRow.calc.statusPenyaluran})</span>
                      <span className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(selectedDetailRow.calc.kafalahDisalurkan)}
                      </span>
                    </div>
                  </div>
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
                              <th className="py-2 px-3 text-right">Keterangan</th>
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
                                    ? 'Final Arsip Excel'
                                    : `${formatRupiah(h.kafalahDisalurkan)} (${h.statusPenyaluran})`}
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
