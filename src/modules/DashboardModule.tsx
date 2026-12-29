import React from 'react';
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
  AlertTriangle,
  ArrowUpRight,
  BarChart3,
  CalendarClock,
  CheckCircle2,
  ClipboardCheck,
  FilePlus2,
  KeyRound,
  LayoutDashboard,
  PhoneCall,
  UserCheck,
  Users,
  Wallet,
} from 'lucide-react';
import { SortableHeader, type SortDirection } from '../components/DataTableControls';
import { KinerjaScheduleBanner } from '../components/KinerjaScheduleBanner';
import {
  MaintenanceBanner,
  isMaintenanceEffectiveActive,
} from '../components/MaintenanceNotice';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { SmartLoader } from '../components/SmartLoader';
import type {
  AppBrandingSettings,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  MaintenanceConfig,
  MenuKey,
  MonthlyReport,
  PlacementHistoryItem,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import {
  computeMasaPengabdian,
  formatDateId,
  formatNumberId,
  formatPeriodLabel,
  formatRupiah,
} from '../utils/formatters';
import { computeProfileCompleteness } from '../utils/profileHelpers';
import {
  getCanonicalDaiName,
  getVerifikasiStatusLabel,
  parseIndoTimestampMs,
  resolveDaiMonthVerificationStatus,
} from '../utils/kinerjaHelpers';
import { DEFAULT_KINERJA_SCORING_CONFIG } from '../utils/kinerjaScoring';
import { DaiVerificationStatusCard } from './KinerjaVerifikasiModule';
import { DashboardRekapBulananTab } from './DashboardRekapBulananTab';

interface DashboardModuleProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  isInactiveAccount?: boolean;
  maintenanceConfig?: MaintenanceConfig;
  isMaintenanceReadOnly?: boolean;
  onRefreshMaintenance?: () => void;
  checkingMaintenance?: boolean;
  scopedUsers: UserAccount[];
  roleScopedUsers?: UserAccount[];
  kelompokList?: KelompokDai[];
  scopedReports: MonthlyReport[];
  scopedKafalah: KafalahRecord[];
  scopedLeaves: LeaveRequest[];
  kinerjaInit?: KinerjaInitData | null;
  kinerjaReports?: KinerjaReportRecord[];
  kinerjaVerifikasi?: KinerjaVerifikasiRecord[];
  scoringConfig?: KinerjaScoringConfig;
  tanggunganRules?: KafalahTanggunganRule[];
  placementHistory?: PlacementHistoryItem[];
  disbursements?: KafalahPenyaluranItem[];
  quotaCutiSemester?: number;
  branding?: AppBrandingSettings;
  requireVerifiedForNilaiAndKafalah?: boolean;
  isLoading?: boolean;
  onNavigate: (menu: MenuKey) => void;
  onToast?: (msg: string) => void;
}

export const DashboardModule: React.FC<DashboardModuleProps> = ({
  role,
  currentUser,
  isInactiveAccount = false,
  maintenanceConfig,
  isMaintenanceReadOnly = false,
  onRefreshMaintenance,
  checkingMaintenance = false,
  scopedUsers,
  roleScopedUsers,
  kelompokList = [],
  scopedReports,
  scopedKafalah,
  scopedLeaves,
  kinerjaInit = null,
  kinerjaReports = [],
  kinerjaVerifikasi = [],
  scoringConfig,
  tanggunganRules = [],
  placementHistory = [],
  disbursements = [],
  quotaCutiSemester = 12,
  branding,
  requireVerifiedForNilaiAndKafalah = false,
  isLoading = false,
  onNavigate,
  onToast,
}) => {
  const isPersonal = role === 'dai' || role === 'daiyah';
  const [dashboardTab, setDashboardTab] = React.useState<'ringkasan' | 'rekap_bulanan'>('ringkasan');
  const [hasVisitedRekap, setHasVisitedRekap] = React.useState(false);
  React.useEffect(() => {
    if (dashboardTab === 'rekap_bulanan') setHasVisitedRekap(true);
  }, [dashboardTab]);
  const isInactivePersonal =
    isPersonal &&
    (isInactiveAccount || String(currentUser.statusKeaktifan || '').trim().toLowerCase() !== 'aktif');
  const canonicalName = getCanonicalDaiName(currentUser);
  const daiList = scopedUsers.filter((u) => u.role === 'dai' || u.role === 'daiyah');

  type RecentReportSortKey = 'nama' | 'periode' | 'wilayah' | 'binaan' | 'nilai' | 'status';
  const [recentSort, setRecentSort] = React.useState<{ key: RecentReportSortKey; dir: SortDirection } | null>(null);
  const toggleRecentSort = (key: RecentReportSortKey) => {
    setRecentSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isNumOrDate = key === 'periode' || key === 'binaan' || key === 'nilai';
      return { key, dir: isNumOrDate ? 'desc' : 'asc' };
    });
  };
  const sortedRecentReports = React.useMemo(() => {
    const list = [...scopedReports];
    if (recentSort) {
      const factor = recentSort.dir === 'asc' ? 1 : -1;
      list.sort((a, b) => {
        let cmp = 0;
        switch (recentSort.key) {
          case 'nama':
            cmp = String(a.namaPengirim || '').localeCompare(String(b.namaPengirim || ''), 'id', { sensitivity: 'base' });
            break;
          case 'periode':
            cmp = String(a.periodeBulan || '').localeCompare(String(b.periodeBulan || ''));
            break;
          case 'wilayah':
            cmp = String(a.wilayahPenempatan || '').localeCompare(String(b.wilayahPenempatan || ''), 'id', { sensitivity: 'base' });
            break;
          case 'binaan':
            cmp = (Number(a.jumlahBinaanAktif) || 0) - (Number(b.jumlahBinaanAktif) || 0);
            break;
          case 'nilai':
            cmp = (typeof a.nilaiKinerja === 'number' ? a.nilaiKinerja : -1) - (typeof b.nilaiKinerja === 'number' ? b.nilaiKinerja : -1);
            break;
          case 'status':
            cmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
            break;
        }
        return cmp * factor;
      });
    }
    return list.slice(0, 5);
  }, [scopedReports, recentSort]);

  // Hitung status verifikasi Kinerja terkini untuk Beranda Dai & Admin
  const activeKinerjaMonth =
    kinerjaInit?.bulan?.[0] ||
    kinerjaInit?.allBulan?.[0]?.nama_bulan ||
    kinerjaReports[0]?.bulan_laporan ||
    '';

  const personalLatestKinerjaReport = (() => {
    if (!isPersonal || !activeKinerjaMonth) return null;
    const myIdUpper = currentUser.id.trim().toUpperCase();
    const targetBulan = activeKinerjaMonth.trim().toLowerCase();
    const matches = kinerjaReports
      .filter(
        (r) =>
          String(r.id_pengguna || '').trim().toUpperCase() === myIdUpper &&
          String(r.bulan_laporan || '').trim().toLowerCase() === targetBulan
      )
      .sort((a, b) => parseIndoTimestampMs(b.timestamp) - parseIndoTimestampMs(a.timestamp));
    return matches[0] || null;
  })();

  const personalKinerjaVerif = resolveDaiMonthVerificationStatus(
    currentUser.id,
    activeKinerjaMonth,
    personalLatestKinerjaReport,
    kinerjaVerifikasi
  );

  const livePendingKinerjaCount = (() => {
    if (isPersonal || !activeKinerjaMonth || kinerjaReports.length === 0) return null;
    const scopedIds = new Set(daiList.map((d) => d.id.trim().toUpperCase()));
    const targetBulan = activeKinerjaMonth.trim().toLowerCase();
    const latestByDai = new Map<string, KinerjaReportRecord>();
    kinerjaReports.forEach((r) => {
      const uid = String(r.id_pengguna || '').trim().toUpperCase();
      if (role !== 'super_admin' && !scopedIds.has(uid)) return;
      if (String(r.bulan_laporan || '').trim().toLowerCase() !== targetBulan) return;
      const prev = latestByDai.get(uid);
      if (!prev || parseIndoTimestampMs(r.timestamp) >= parseIndoTimestampMs(prev.timestamp)) {
        latestByDai.set(uid, r);
      }
    });
    let pending = 0;
    latestByDai.forEach((rep, uid) => {
      const res = resolveDaiMonthVerificationStatus(uid, activeKinerjaMonth, rep, kinerjaVerifikasi);
      if (res.status === 'Menunggu Verifikasi') pending++;
    });
    return pending;
  })();

  const verifiedReports = scopedReports.filter((r) => r.status === 'Diverifikasi');
  const pendingReports = scopedReports.filter((r) => r.status === 'Menunggu Verifikasi');
  const revisionReports = scopedReports.filter((r) => r.status === 'Revisi');
  const pendingLeaves = scopedLeaves.filter((l) => l.status === 'Menunggu');

  const canDisplayScore = (r: MonthlyReport): boolean =>
    typeof r.nilaiKinerja === 'number' &&
    (!requireVerifiedForNilaiAndKafalah || r.status === 'Diverifikasi');

  const avgScore = (() => {
    const scored = scopedReports.filter((r) => canDisplayScore(r));
    if (scored.length === 0) return 0;
    return Math.round(
      scored.reduce((acc, r) => acc + (r.nilaiKinerja || 0), 0) / scored.length
    );
  })();

  const latestKafalah = scopedKafalah[0];
  const totalKafalahMonth = scopedKafalah
    .filter((k) => k.periodeBulan === '2026-11')
    .reduce((acc, k) => acc + k.totalDiterima, 0);

  const statusDistribution = [
    { name: 'Diverifikasi', jumlah: verifiedReports.length },
    { name: 'Menunggu', jumlah: pendingReports.length },
    { name: 'Revisi', jumlah: revisionReports.length },
    { name: 'Ditolak', jumlah: scopedReports.filter((r) => r.status === 'Ditolak').length },
  ];

  const personalTrend = scopedReports
    .slice()
    .reverse()
    .map((r) => ({
      bulan: formatPeriodLabel(r.periodeBulan).split(' ')[0].slice(0, 3),
      nilai: canDisplayScore(r) ? (r.nilaiKinerja ?? 0) : 0,
      binaan: r.jumlahBinaanAktif,
    }));

  const adminTrend = (() => {
    if (scopedReports.length === 0) return [];
    const byPeriod = new Map<string, { total: number; scoreSum: number; scoreCount: number }>();
    scopedReports.forEach((r) => {
      const p = String(r.periodeBulan || '').trim();
      if (!p) return;
      const cur = byPeriod.get(p) || { total: 0, scoreSum: 0, scoreCount: 0 };
      cur.total += 1;
      if (canDisplayScore(r)) {
        cur.scoreSum += r.nilaiKinerja as number;
        cur.scoreCount += 1;
      }
      byPeriod.set(p, cur);
    });
    const denom = Math.max(1, daiList.length);
    return Array.from(byPeriod.entries())
      .sort(([a], [b]) => a.localeCompare(b))
      .slice(-6)
      .map(([periode, stats]) => ({
        bulan: formatPeriodLabel(periode).split(' ')[0].slice(0, 3),
        laporanMasuk: Math.min(100, Math.round((stats.total / denom) * 100)),
        rataKinerja: stats.scoreCount > 0 ? Math.round(stats.scoreSum / stats.scoreCount) : 0,
      }));
  })();

  const scopeNotice =
    role === 'super_admin'
      ? 'Cakupan Penuh · Seluruh Dai, Daiyah, Admin & SK Penempatan'
      : role === 'admin'
        ? 'Cakupan Admin Lajnah Dai Pusat · Khusus Data Dai (Ikhwan)'
        : role === 'admin_muslimah'
          ? 'Cakupan Admin Muslimah · Terisolasi Khusus Data Daiyah (Akhwat)'
          : `${currentUser.kabupatenPenempatan}, ${currentUser.provinsiPenempatan} · SK ${currentUser.nomorSK}`;

  return (
    <div className="space-y-4">
      {/* Contextual Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div className="min-w-0">
          <p className="text-[11px] font-semibold truncate" style={{ color: 'var(--accent-primary)' }}>
            {scopeNotice}
          </p>
          <h1
            className="mt-0.5 text-xl sm:text-2xl font-extrabold tracking-tight truncate"
            style={{ color: 'var(--text-primary)' }}
          >
            Assalamu&apos;alaikum, {canonicalName}
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isPersonal
              ? `Status keaktifan Anda: ${currentUser.statusKeaktifan} · Pantau laporan kinerja bulanan, kafalah, dan layanan perizinan.`
              : 'Ringkasan pelaporan bulanan, capaian kinerja, serta antrean verifikasi administrasi.'}
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          {isPersonal ? (
            isInactivePersonal ? (
              <button
                type="button"
                onClick={() => onNavigate('narahubung')}
                className="inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer border-2"
                style={{
                  backgroundColor: 'var(--status-warning-bg)',
                  borderColor: 'var(--status-warning-border)',
                  color: 'var(--status-warning-text)',
                }}
              >
                <PhoneCall className="h-4 w-4 shrink-0" />
                <span>Hubungi Lajnah Dai</span>
              </button>
            ) : !isMaintenanceReadOnly ? (
              <button
                type="button"
                onClick={() => onNavigate('laporan')}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
              >
                <FilePlus2 className="h-4 w-4" />
                <span>
                  {personalKinerjaVerif.status === 'Ditolak'
                    ? 'Perbaiki Laporan Bulanan'
                    : 'Kirim Laporan Bulanan'}
                </span>
              </button>
            ) : null
          ) : !isMaintenanceReadOnly ? (
            <button
              type="button"
              onClick={() => onNavigate('verifikasi_laporan')}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold whitespace-nowrap cursor-pointer"
            >
              <ClipboardCheck className="h-4 w-4" />
              <span>
                Verifikasi Laporan ({livePendingKinerjaCount ?? pendingReports.length})
              </span>
            </button>
          ) : null}
        </div>
      </div>

      {/* Notifikasi Mode Pemeliharaan (Baca Saja + Countdown) di Beranda */}
      {isMaintenanceEffectiveActive(maintenanceConfig) && maintenanceConfig && role !== 'super_admin' && (
        <MaintenanceBanner
          config={maintenanceConfig}
          variant="beranda"
          onRefreshStatus={onRefreshMaintenance}
          checkingStatus={checkingMaintenance}
        />
      )}

      {/* Tab Khusus Beranda (Admin / Super Admin / PJ Transfer) */}
      {!isPersonal && (
        <div
          className="flex flex-wrap items-center gap-1.5 border-b pb-2.5"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setDashboardTab('ringkasan')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              dashboardTab === 'ringkasan' ? 'btn-primary shadow-sm' : 'btn-secondary'
            }`}
          >
            <LayoutDashboard className="h-3.5 w-3.5 shrink-0" />
            <span>Ringkasan Beranda</span>
          </button>
          <button
            type="button"
            onClick={() => setDashboardTab('rekap_bulanan')}
            className={`inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
              dashboardTab === 'rekap_bulanan' ? 'btn-primary shadow-sm' : 'btn-secondary'
            }`}
          >
            <BarChart3 className="h-3.5 w-3.5 shrink-0" />
            <span>Rekap Bulanan</span>
          </button>
        </div>
      )}

      {!isPersonal && hasVisitedRekap && (
        <div className={dashboardTab === 'rekap_bulanan' ? 'block' : 'hidden'}>
          <DashboardRekapBulananTab
            role={role}
            roleScopedUsers={roleScopedUsers && roleScopedUsers.length > 0 ? roleScopedUsers : scopedUsers}
            kelompokList={kelompokList}
            kinerjaReports={kinerjaReports}
            kinerjaVerifikasi={kinerjaVerifikasi}
            scoringConfig={scoringConfig || DEFAULT_KINERJA_SCORING_CONFIG}
            tanggunganRules={tanggunganRules}
            scopedLeaves={scopedLeaves}
            placementHistory={placementHistory}
            scopedKafalah={scopedKafalah}
            disbursements={disbursements}
            quotaCutiSemester={quotaCutiSemester}
            branding={branding}
            onNavigate={onNavigate}
            onToast={onToast}
          />
        </div>
      )}

      <div className={!isPersonal && dashboardTab === 'rekap_bulanan' ? 'hidden' : 'space-y-4'}>
      {/* Notifikasi Penting untuk Akun Dai / Daiyah Tidak Aktif */}
      {isInactivePersonal && (
        <div
          className="rounded-2xl border-2 p-4 sm:p-5 shadow-sm"
          style={{
            backgroundColor: 'var(--status-warning-bg)',
            borderColor: 'var(--status-warning-border)',
            color: 'var(--status-warning-text)',
          }}
        >
          <div className="flex flex-col sm:flex-row sm:items-start gap-3.5">
            <div
              className="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0 border"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--status-warning-border)',
                color: 'var(--status-warning)',
              }}
            >
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div className="flex-1 min-w-0 space-y-2">
              <div className="flex flex-wrap items-center gap-2">
                <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                  Status Akun Anda Saat Ini: Tidak Aktif
                </h2>
                <span
                  className="inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold border"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--status-warning-border)',
                    color: 'var(--status-warning-text)',
                  }}
                >
                  {currentUser.statusKeaktifan || 'Tidak Aktif'}
                </span>
              </div>
              <p className="text-xs sm:text-sm leading-relaxed opacity-95">
                Akun Anda saat ini berstatus <strong>{currentUser.statusKeaktifan || 'Tidak Aktif'}</strong>.{' '}
                <strong>Silakan hubungi Lajnah Dai</strong> untuk konfirmasi atau pengaktifan kembali status penugasan Anda.
                Selama status tidak aktif, seluruh menu bersifat <strong>baca saja</strong> (tidak dapat mengisi formulir atau mengubah data), kecuali menu <strong>Profil</strong> dan menu <strong>Akun</strong>.
              </p>
              <div className="pt-1 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => onNavigate('narahubung')}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--status-warning)',
                    borderColor: 'var(--status-warning)',
                    color: '#ffffff',
                  }}
                >
                  <PhoneCall className="h-3.5 w-3.5 shrink-0" />
                  <span>Hubungi Lajnah Dai</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('profil')}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--status-warning-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <UserCheck className="h-3.5 w-3.5 shrink-0" />
                  <span>Buka Menu Profil</span>
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('akun')}
                  className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border cursor-pointer transition hover:opacity-90"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--status-warning-border)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5 shrink-0" />
                  <span>Buka Menu Akun</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Filter Kelompok Dai Terpadu (khusus Admin / Super Admin) */}
      {!isPersonal && (
        <UnifiedFilterBar
          enableKelompokFilter
          resultCount={daiList.length}
          resultLabel="Dai / Daiyah"
          resetKelompokOnReset
        />
      )}

      {/* Live WITA Laporan Kinerja Schedule & Countdown Reminder */}
      <KinerjaScheduleBanner
        initData={kinerjaInit}
        role={role}
        userId={currentUser.id}
        statusKeaktifan={currentUser.statusKeaktifan}
        variant="dashboard"
        onActionClick={isInactivePersonal ? undefined : () => onNavigate('laporan')}
      />

      {/* Status & Progres Laporan Kinerja + Catatan Penting Revisi di Beranda Dai/Daiyah */}
      {isPersonal && activeKinerjaMonth && (
        <DaiVerificationStatusCard
          bulan={activeKinerjaMonth}
          report={personalLatestKinerjaReport}
          status={personalKinerjaVerif.status}
          latestVerif={personalKinerjaVerif.latestVerif}
          previousVerif={personalKinerjaVerif.previousVerif}
          onActionClick={() => onNavigate('laporan')}
          actionLabel={
            personalKinerjaVerif.status === 'Ditolak'
              ? 'Perbaiki Laporan Sekarang'
              : personalKinerjaVerif.status === 'Belum Masuk'
                ? 'Isi Laporan Kinerja'
                : 'Buka Laporan Kinerja'
          }
        />
      )}

      {isLoading && daiList.length === 0 && (
        <div className="surface-card px-4 py-3.5 flex items-center justify-center">
          <SmartLoader size="sm" inline label="Memuat ringkasan data SAPADAI terbaru..." context="dashboard" />
        </div>
      )}

      {/* Kelengkapan Profil & Masa Pengabdian (khusus Dai & Daiyah) */}
      {isPersonal && (() => {
        const comp = computeProfileCompleteness(currentUser);
        const masa = computeMasaPengabdian(currentUser.profil?.tanggalTibaTugas);
        const isComplete = comp.missingItems.length === 0;
        const barColor =
          comp.percent >= 85
            ? 'var(--status-success, #059669)'
            : comp.percent >= 50
              ? 'var(--status-warning, #d97706)'
              : 'var(--status-danger, #dc2626)';
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
            <div className="surface-card p-5 lg:col-span-8 flex flex-col justify-between gap-4">
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <UserCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      Kelengkapan Data Profil
                    </h2>
                  </div>
                  <div className="flex items-center gap-2">
                    <span
                      className="text-lg font-extrabold tabular-nums"
                      style={{ color: barColor }}
                    >
                      {comp.percent}%
                    </span>
                    <span
                      className="text-[11px] font-semibold tabular-nums"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      ({comp.filled}/{comp.total} poin)
                    </span>
                  </div>
                </div>

                {/* Progress Bar */}
                <div
                  className="mt-2.5 h-2.5 w-full rounded-full overflow-hidden"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div
                    className="h-full rounded-full transition-all duration-500"
                    style={{
                      width: `${Math.max(4, Math.min(100, comp.percent))}%`,
                      backgroundColor: barColor,
                    }}
                  />
                </div>

                {/* Daftar Poin Belum Lengkap */}
                {isComplete ? (
                  <div
                    className="mt-3 flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-semibold"
                    style={{
                      backgroundColor: 'var(--status-success-bg)',
                      borderColor: 'var(--status-success-border)',
                      color: 'var(--status-success-text)',
                    }}
                  >
                    <CheckCircle2 className="h-4 w-4 shrink-0" />
                    <span>MasyaAllah, seluruh data profil Anda sudah lengkap 100%.</span>
                  </div>
                ) : (
                  <div className="mt-3">
                    <p className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      Poin yang belum diisi / belum lengkap ({comp.missingItems.length}):
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {comp.missingItems.map((item) => (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => onNavigate('profil')}
                          className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-medium cursor-pointer transition hover:opacity-85"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <span
                            className="h-1.5 w-1.5 rounded-full shrink-0"
                            style={{ backgroundColor: barColor }}
                          />
                          <span>{item.label}</span>
                        </button>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              {!isComplete && (
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => onNavigate('profil')}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <span>Lengkapi Profil Sekarang</span>
                    <ArrowUpRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>

            {/* Kartu Masa Pengabdian */}
            <div className="surface-card p-5 lg:col-span-4 flex flex-col justify-between gap-3">
              <div>
                <div className="flex items-center justify-between gap-2 text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  <span>Masa Pengabdian</span>
                  <CalendarClock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                </div>
                {masa.valid ? (
                  <>
                    <p
                      className="mt-2.5 text-3xl font-extrabold tabular-nums tracking-tight"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {formatNumberId(masa.totalDays)}
                      <span className="ml-1.5 text-sm font-bold" style={{ color: 'var(--text-secondary)' }}>
                        hari
                      </span>
                    </p>
                    {masa.detailLabel && (
                      <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {masa.detailLabel}
                      </p>
                    )}
                    <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Tiba di tempat tugas: {masa.formattedArrivalDate}
                    </p>
                  </>
                ) : (
                  <>
                    <p className="mt-2.5 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      Belum diisi
                    </p>
                    <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Masukkan tanggal tiba di tempat tugas pada menu Profil untuk menampilkan jumlah hari bertugas Anda.
                    </p>
                  </>
                )}
              </div>
              <button
                type="button"
                onClick={() => onNavigate('profil')}
                className="inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition hover:opacity-85"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <span>{masa.valid ? 'Lihat / Ubah di Profil' : 'Isi Tanggal Tiba Tugas'}</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        );
      })()}

      {/* 4-Column KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-4">
        {isPersonal ? (
          <>
            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Rata-Rata Nilai Kinerja</span>
                <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <p className="mt-2.5 text-3xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {avgScore || '-'}
                <span className="text-sm font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>/ 100</span>
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Dari {verifiedReports.length} laporan terverifikasi
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Kafalah Periode Terakhir</span>
                <Wallet className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {latestKafalah ? formatRupiah(latestKafalah.totalDiterima) : 'Rp 0'}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {latestKafalah
                  ? `${formatPeriodLabel(latestKafalah.periodeBulan)} · ${latestKafalah.statusPenyaluran}`
                  : 'Belum ada data kafalah'}
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Status Laporan Terkini</span>
                <ClipboardCheck className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
              </div>
              <p
                className="mt-2.5 text-xl font-extrabold"
                style={{
                  color:
                    personalKinerjaVerif.status === 'Ditolak'
                      ? '#dc2626'
                      : personalKinerjaVerif.status === 'Diterima'
                        ? '#059669'
                        : 'var(--accent-primary)',
                }}
              >
                {activeKinerjaMonth
                  ? getVerifikasiStatusLabel(personalKinerjaVerif.status)
                  : scopedReports[0]?.status || 'Belum Ada'}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {activeKinerjaMonth
                  ? `Periode ${activeKinerjaMonth}`
                  : scopedReports[0]
                    ? `Periode ${formatPeriodLabel(scopedReports[0].periodeBulan)}`
                    : 'Silakan kirim laporan bulan ini'}
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Pengajuan Cuti / Izin</span>
                <CalendarClock className="h-4 w-4" style={{ color: 'var(--accent-tertiary)' }} />
              </div>
              <p className="mt-2.5 text-3xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {scopedLeaves.length}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {pendingLeaves.length} menunggu persetujuan
              </p>
            </div>
          </>
        ) : (
          <>
            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>{role === 'admin_muslimah' ? 'Total Daiyah Terdaftar' : role === 'admin' ? 'Total Dai Terdaftar' : 'Total Dai & Daiyah'}</span>
                <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <p className="mt-2.5 text-3xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading && daiList.length === 0 ? '…' : daiList.length}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {isLoading && daiList.length === 0
                  ? 'Memuat data SDM terbaru…'
                  : `${daiList.filter((d) => d.statusKeaktifan === 'Aktif').length} Aktif · ${daiList.filter((d) => d.statusKeaktifan !== 'Aktif').length} Cuti/Mutasi`}
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Menunggu Verifikasi</span>
                <ClipboardCheck className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
              </div>
              <p className="mt-2.5 text-3xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading && scopedReports.length === 0 ? '…' : pendingReports.length}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {verifiedReports.length} terverifikasi · {revisionReports.length} perlu revisi
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Rata-Rata Nilai Kinerja</span>
                <CheckCircle2 className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
              </div>
              <p className="mt-2.5 text-3xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading && scopedReports.length === 0 ? '…' : avgScore}
                <span className="text-sm font-semibold ml-1" style={{ color: 'var(--text-muted)' }}>/ 100</span>
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                Berdasarkan laporan yang dinilai
              </p>
            </div>

            <div className="surface-card p-5">
              <div className="flex items-center justify-between text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                <span>Rekap Kafalah Nov 2026</span>
                <Wallet className="h-4 w-4" style={{ color: 'var(--accent-tertiary)' }} />
              </div>
              <p className="mt-2.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {isLoading && scopedKafalah.length === 0 ? '…' : formatRupiah(totalKafalahMonth)}
              </p>
              <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                {pendingLeaves.length} pengajuan izin/cuti menunggu
              </p>
            </div>
          </>
        )}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <div className="surface-card p-5 lg:col-span-7">
          <div className="flex items-center justify-between gap-2 mb-4">
            <div>
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {isPersonal
                  ? 'Tren Nilai Kinerja & Binaan Bulanan'
                  : 'Tren Capaian Pelaporan & Rata-Rata Kinerja (6 Bulan)'}
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {isPersonal
                  ? 'Perkembangan nilai evaluasi laporan bulanan Anda'
                  : 'Persentase ketepatan laporan masuk dan nilai kinerja rata-rata'}
              </p>
            </div>
          </div>

          <div className="h-64 w-full">
            {!isPersonal && adminTrend.length === 0 ? (
              <div
                className="h-full w-full flex flex-col items-center justify-center rounded-xl border border-dashed text-center px-6"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Belum ada data laporan kinerja bulanan
                </p>
                <p className="mt-1 text-[11px]">
                  Grafik tren akan terisi otomatis setelah laporan kinerja bulanan masuk.
                </p>
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                {isPersonal ? (
                  <AreaChart data={personalTrend.length ? personalTrend : [{ bulan: 'Nov', nilai: 0, binaan: 0 }]}>
                    <defs>
                      <linearGradient id="sapadaiArea" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#0a7b8a" stopOpacity={0.35} />
                        <stop offset="95%" stopColor="#0a7b8a" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="nilai"
                      name="Nilai Kinerja"
                      stroke="#016a5c"
                      strokeWidth={2.5}
                      fill="url(#sapadaiArea)"
                    />
                  </AreaChart>
                ) : (
                  <AreaChart data={adminTrend}>
                    <defs>
                      <linearGradient id="gradMasuk" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#1ba7b8" stopOpacity={0.3} />
                        <stop offset="95%" stopColor="#1ba7b8" stopOpacity={0.02} />
                      </linearGradient>
                      <linearGradient id="gradNilai" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="#ebba06" stopOpacity={0.28} />
                        <stop offset="95%" stopColor="#ebba06" stopOpacity={0.02} />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                    <XAxis dataKey="bulan" tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                    <YAxis domain={[0, 100]} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        borderRadius: '10px',
                        fontSize: '12px',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="laporanMasuk"
                      name="Laporan Masuk (%)"
                      stroke="#0a7b8a"
                      strokeWidth={2.5}
                      fill="url(#gradMasuk)"
                    />
                    <Area
                      type="monotone"
                      dataKey="rataKinerja"
                      name="Rata-rata Kinerja"
                      stroke="#cf8b0c"
                      strokeWidth={2.5}
                      fill="url(#gradNilai)"
                    />
                  </AreaChart>
                )}
              </ResponsiveContainer>
            )}
          </div>
        </div>

        <div className="surface-card p-5 lg:col-span-5">
          <div className="mb-4">
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Distribusi Status Laporan
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Rekap status verifikasi sesuai cakupan akses Anda
            </p>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={statusDistribution} layout="vertical" margin={{ left: 12, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" horizontal={false} />
                <XAxis type="number" allowDecimals={false} tick={{ fontSize: 12, fill: 'var(--text-muted)' }} />
                <YAxis type="category" dataKey="name" width={88} tick={{ fontSize: 12, fill: 'var(--text-secondary)' }} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                    borderRadius: '10px',
                    fontSize: '12px',
                    color: 'var(--text-primary)',
                  }}
                />
                <Bar dataKey="jumlah" name="Jumlah Laporan" fill="#016a5c" radius={[0, 6, 6, 0]} barSize={24} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </div>

      {/* Recent Reports Summary Table */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-4"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Laporan Kinerja Terbaru
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Daftar kiriman laporan kinerja bulanan terakhir pada cakupan Anda
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('laporan')}
            className="inline-flex items-center gap-1 text-xs font-semibold hover:underline cursor-pointer whitespace-nowrap"
            style={{ color: 'var(--accent-primary)' }}
          >
            <span>Lihat Semua</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-muted)',
                }}
              >
                <SortableHeader label="Pengirim / ID" sortKey="nama" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'asc'} onToggle={toggleRecentSort} className="py-3 px-5 font-semibold" />
                <SortableHeader label="Periode" sortKey="periode" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'desc'} onToggle={toggleRecentSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Wilayah Tugas" sortKey="wilayah" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'asc'} onToggle={toggleRecentSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Binaan" sortKey="binaan" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'desc'} onToggle={toggleRecentSort} align="right" className="py-3 px-4 font-semibold" />
                <SortableHeader label="Nilai" sortKey="nilai" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'desc'} onToggle={toggleRecentSort} align="right" className="py-3 px-4 font-semibold" />
                <SortableHeader label="Status" sortKey="status" activeKey={recentSort?.key || ('' as RecentReportSortKey)} direction={recentSort?.dir || 'asc'} onToggle={toggleRecentSort} className="py-3 px-5 font-semibold" />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {sortedRecentReports.map((r) => (
                <tr key={r.id} className="hover:opacity-90">
                  <td className="py-3.5 px-5">
                    <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {r.namaPengirim}
                    </div>
                    <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {r.userId} · {formatDateId(r.tanggalKirim)}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                    {formatPeriodLabel(r.periodeBulan)}
                  </td>
                  <td className="py-3.5 px-4" style={{ color: 'var(--text-secondary)' }}>
                    {r.wilayahPenempatan}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums font-medium" style={{ color: 'var(--text-primary)' }}>
                    {r.jumlahBinaanAktif}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums font-bold" style={{ color: 'var(--text-primary)' }}>
                    {canDisplayScore(r) ? r.nilaiKinerja : '—'}
                  </td>
                  <td className="py-3.5 px-5 whitespace-nowrap">
                    <StatusText status={r.status} />
                  </td>
                </tr>
              ))}
              {scopedReports.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada laporan kinerja tercatat pada periode ini.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      </div>
    </div>
  );
};

export const StatusText: React.FC<{ status: string }> = ({ status }) => {
  const color =
    status === 'Diverifikasi' || status === 'Disetujui' || status === 'Tersalurkan' || status === 'Aktif'
      ? 'text-emerald-700 dark:text-emerald-400'
      : status === 'Menunggu Verifikasi' || status === 'Menunggu' || status === 'Diproses' || status === 'Cuti'
        ? 'text-amber-700 dark:text-amber-400'
        : status === 'Revisi' || status === 'Mutasi'
          ? 'text-sky-700 dark:text-sky-400'
          : 'text-red-700 dark:text-red-400';

  return <span className={`font-semibold text-xs ${color}`}>{status}</span>;
};
