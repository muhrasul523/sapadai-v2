import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Award,
  Briefcase,
  Building2,
  Calculator,
  Calendar,
  CalendarOff,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Coins,
  Download,
  Eye,
  HeartHandshake,
  Info,
  Loader2,
  MapPin,
  MinusCircle,
  PlusCircle,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Sparkles,
  Users,
  Wallet,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SortableHeader, type SortDirection } from '../components/DataTableControls';
import type {
  AuthRole,
  KafalahTanggunganRule,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  UserAccount,
} from '../types/sapadai';
import { formatDateId, formatNumberId, formatRupiah } from '../utils/formatters';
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
  getCurrentYearMonth,
  normalizeYearMonth,
  shiftYearMonth,
} from '../utils/kafalahTanggunganHelpers';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';
import {
  buildTrendMonthsFromOct2026,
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
  quotaCutiSemester?: number;
  isLoading: boolean;
  onRefresh?: () => Promise<void>;
  onNavigateToBobot?: () => void;
  onNavigateToTanggungan?: () => void;
  onToast: (msg: string) => void;
}

type KafalahSortKey =
  | 'namaDai'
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
  | 'totalKafalah';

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
  quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
  isLoading,
  onRefresh,
  onNavigateToBobot,
  onNavigateToTanggungan,
  onToast,
}) => {
  const isPersonalRole = role === 'dai' || role === 'daiyah';
  const isSuperAdmin = role === 'super_admin';
  const normalizedConfig = useMemo(
    () => normalizeKinerjaScoringConfig(scoringConfig),
    [scoringConfig]
  );

  // Daftar bulan tersedia
  const availableMonths = useMemo(() => {
    const ymSet = new Set<string>();
    const configuredBulan =
      kinerjaInit?.allBulan && kinerjaInit.allBulan.length > 0
        ? kinerjaInit.allBulan.map((b) => b.nama_bulan)
        : kinerjaInit?.bulan || [];
    const trendMonths = buildTrendMonthsFromOct2026(configuredBulan, reports);
    trendMonths.forEach((m) => {
      const ym = bulanLaporanToYearMonth(m.label);
      if (ym) ymSet.add(ym);
    });
    reports.forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym) ymSet.add(ym);
    });
    tanggunganRules.forEach((rule) => {
      const s = normalizeYearMonth(rule.bulanMulai);
      if (s) ymSet.add(s);
    });
    ymSet.add(getCurrentYearMonth());
    if (ymSet.size === 0) ymSet.add('2026-10');
    return Array.from(ymSet).sort((a, b) => b.localeCompare(a));
  }, [reports, kinerjaInit, tanggunganRules]);

  const defaultMonthYm = useMemo(() => {
    const reportedYms = new Set<string>();
    reports.forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym) reportedYms.add(ym);
    });
    const latestReported = availableMonths.find((ym) => reportedYms.has(ym));
    return latestReported || availableMonths[0] || getCurrentYearMonth();
  }, [availableMonths, reports]);

  const [selectedYm, setSelectedYm] = useState<string>(defaultMonthYm);
  const [hasUserChangedMonth, setHasUserChangedMonth] = useState(false);

  useEffect(() => {
    if (!hasUserChangedMonth && defaultMonthYm && selectedYm !== defaultMonthYm) {
      setSelectedYm(defaultMonthYm);
    }
  }, [defaultMonthYm, hasUserChangedMonth, selectedYm]);

  const handleChangeMonth = (nextYm: string) => {
    const norm = normalizeYearMonth(nextYm);
    if (!norm) return;
    setHasUserChangedMonth(true);
    setSelectedYm(norm);
  };

  // Filter admin
  const [searchQuery, setSearchQuery] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [provinsiFilter, setProvinsiFilter] = useState<string>('ALL');
  const [statusFilter, setStatusFilter] = useState<
    'ALL' | 'SUDAH_LAPOR' | 'BELUM_LAPOR' | 'DITERIMA' | 'KHUSUS' | 'ADA_IZIN'
  >('ALL');
  const [sortState, setSortState] = useState<{ key: KafalahSortKey; dir: SortDirection }>({
    key: 'totalKafalah',
    dir: 'desc',
  });
  const [personalSort, setPersonalSort] = useState<{
    key: PersonalHistorySortKey;
    dir: SortDirection;
  }>({ key: 'monthYm', dir: 'desc' });

  const [detailRow, setDetailRow] = useState<DaiKafalahCalculationRow | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  // Peristilahan dinamis sesuai role & filter aktif
  const terms = useMemo(() => getGenderTerms(role, genderFilter), [role, genderFilter]);

  const reportMaps = useMemo(() => buildLatestReportMaps(reports), [reports]);

  // Hitung daftar baris kafalah bulan terpilih
  const allMonthRows = useMemo<DaiKafalahCalculationRow[]>(() => {
    if (isPersonalRole) {
      const daiKey = String(currentUser.id || '').trim().toUpperCase();
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${selectedYm}`) || null;
      const latestAny = reportMaps.latestAnyByDai.get(daiKey) || null;
      return [
        computeDaiMonthlyKafalah({
          user: currentUser,
          monthYm: selectedYm,
          scoringConfig: normalizedConfig,
          tanggunganRules,
          verifikasiList,
          reportForMonth: rep,
          latestAnyReport: latestAny,
          leaves,
          quotaCutiSemester,
        }),
      ];
    }

    const candidates = scopedUsers.filter((u) => {
      if (u.role !== 'dai' && u.role !== 'daiyah') return false;
      if (isActiveDaiStatus(u.statusKeaktifan)) return true;
      const daiKey = String(u.id || '').trim().toUpperCase();
      if (reportMaps.byDaiAndYm.has(`${daiKey}::${selectedYm}`)) return true;
      return false;
    });

    return candidates.map((user) => {
      const daiKey = String(user.id || '').trim().toUpperCase();
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${selectedYm}`) || null;
      const latestAny = reportMaps.latestAnyByDai.get(daiKey) || null;
      return computeDaiMonthlyKafalah({
        user,
        monthYm: selectedYm,
        scoringConfig: normalizedConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth: rep,
        latestAnyReport: latestAny,
        leaves,
        quotaCutiSemester,
      });
    });
  }, [
    isPersonalRole,
    currentUser,
    scopedUsers,
    selectedYm,
    normalizedConfig,
    tanggunganRules,
    verifikasiList,
    reportMaps,
    leaves,
    quotaCutiSemester,
  ]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    allMonthRows.forEach((r) => {
      if (r.provinsiPenempatan) set.add(r.provinsiPenempatan);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [allMonthRows]);

  // Terapkan filter & sort
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allMonthRows.filter((row) => {
      if (isSuperAdmin && genderFilter !== 'ALL' && row.gender !== genderFilter) return false;
      if (provinsiFilter !== 'ALL' && row.provinsiPenempatan !== provinsiFilter) return false;
      if (statusFilter === 'SUDAH_LAPOR' && !row.hasReport) return false;
      if (statusFilter === 'BELUM_LAPOR' && row.hasReport) return false;
      if (statusFilter === 'DITERIMA' && row.verifikasiStatus !== 'Diterima') return false;
      if (statusFilter === 'KHUSUS' && !row.isKafalahKhusus) return false;
      if (statusFilter === 'ADA_IZIN' && row.potonganIzin <= 0) return false;
      if (q) {
        const hay = `${row.namaDai} ${row.daiId} ${row.provinsiPenempatan} ${row.kabupatenPenempatan} ${row.amanahLabel}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    const factor = sortState.dir === 'asc' ? 1 : -1;
    list.sort((a, b) => {
      let cmp = 0;
      if (sortState.key === 'namaDai') {
        cmp = a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
      } else {
        cmp = a[sortState.key] - b[sortState.key];
      }
      if (cmp !== 0) return cmp * factor;
      return a.namaDai.localeCompare(b.namaDai, 'id', { sensitivity: 'base' });
    });

    return list;
  }, [allMonthRows, isSuperAdmin, genderFilter, provinsiFilter, statusFilter, searchQuery, sortState]);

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
      if (r.hasReport) {
        reportedCount += 1;
        sumNilai += r.nilaiKinerja;
      }
      if (r.isKafalahKhusus) khususCount += 1;
      if (r.potonganIzin > 0) izinPotongCount += 1;
    });

    const avgNilai = reportedCount > 0 ? sumNilai / reportedCount : 0;
    const totalTunjanganLain = tunjanganAmanah + tunjanganWilayah + tunjanganKeluarga;

    return {
      count: filteredRows.length,
      reportedCount,
      khususCount,
      izinPotongCount,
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

  // Riwayat bulanan khusus tampilan pribadi
  const personalHistoryRows = useMemo(() => {
    if (!isPersonalRole) return [];
    const daiKey = String(currentUser.id || '').trim().toUpperCase();
    const latestAny = reportMaps.latestAnyByDai.get(daiKey) || null;
    const rows = availableMonths.map((ym) => {
      const rep = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
      return computeDaiMonthlyKafalah({
        user: currentUser,
        monthYm: ym,
        scoringConfig: normalizedConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth: rep,
        latestAnyReport: latestAny,
        leaves,
        quotaCutiSemester,
      });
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
    currentUser,
    availableMonths,
    reportMaps,
    normalizedConfig,
    tanggunganRules,
    verifikasiList,
    leaves,
    quotaCutiSemester,
    personalSort,
  ]);

  const toggleSort = (key: KafalahSortKey) => {
    setSortState((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      return { key, dir: key === 'namaDai' ? 'asc' : 'desc' };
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

  // ============================================================================
  // RENDER DETAIL MODAL (TRANSPARANSI PERHITUNGAN LENGKAP)
  // ============================================================================
  const renderDetailModal = () => {
    if (!detailRow) return null;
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
                </span>
                <span className="inline-flex items-center gap-1">
                  <Briefcase className="h-3 w-3 opacity-70 shrink-0" />
                  {detailRow.amanahLabel || 'Belum ada amanah'}
                  {detailRow.amanahSource === 'laporan_terakhir' ? ' (laporan terakhir)' : ''}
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

          {detailRow.isKafalahKhusus && (
            <div className="rounded-xl border border-amber-400/40 bg-amber-500/10 px-3.5 py-2.5 text-xs leading-relaxed text-amber-900 dark:text-amber-200">
              <strong>Mode Kafalah Khusus Aktif:</strong> Nominal dasar ditetapkan khusus sebesar{' '}
              <strong className="tabular-nums">{formatRupiah(detailRow.kafalahKhususNominal)}</strong>
              {detailRow.khususRule?.keterangan ? ` (${detailRow.khususRule.keterangan})` : ''}. Perhitungan
              nilai kinerja dan tunjangan lainnya diabaikan — hanya bertambah dari <strong>Bonus KUD</strong>{' '}
              dan berkurang karena <strong>Potongan Izin</strong>.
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

                {!detailRow.isKafalahKhusus && (
                  <div className="flex justify-between text-rose-600 dark:text-rose-400 font-bold">
                    <span>Dikurangi: Pengurang</span>
                    <span className="tabular-nums">-{formatRupiah(detailRow.totalPengurang)}</span>
                  </div>
                )}

                <div
                  className="pt-1.5 border-t flex justify-between font-extrabold"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <span>Subtotal Sebelum Izin</span>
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
              {!isPersonalRole && (
                <div
                  className="rounded-xl border p-3.5 space-y-2 text-xs"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="font-extrabold flex items-center gap-1.5 text-teal-700 dark:text-teal-400">
                    <Building2 className="h-4 w-4 shrink-0" />
                    Pembagian Tanggungan Kafalah
                  </div>
                  <div className="space-y-1.5">
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>Total Kafalah Hak {terms.dai}</span>
                      <span className="font-bold tabular-nums">{formatRupiah(detailRow.totalKafalah)}</span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Ditanggung DPW / DPD / Pihak Lain
                        {detailRow.tanggunganRulesList.length > 0 &&
                          ` (${detailRow.tanggunganRulesList.map((r) => r.pihakPenanggung || 'Lainnya').join(', ')})`}
                      </span>
                      <span className="font-bold tabular-nums text-indigo-700 dark:text-indigo-300 shrink-0">
                        -{formatRupiah(detailRow.tanggunganPihakLain)}
                      </span>
                    </div>
                    <div className="flex justify-between gap-2">
                      <span style={{ color: 'var(--text-secondary)' }}>
                        Ditanggung DPW/DPD Persaudaraan
                        {detailRow.persaudaraanRulesList.length > 0 &&
                          ` (${detailRow.persaudaraanRulesList
                            .map((r) =>
                              [r.persaudaraanTingkat, r.persaudaraanNamaWilayah].filter(Boolean).join(' ')
                            )
                            .filter(Boolean)
                            .join(', ')})`}
                      </span>
                      <span className="font-bold tabular-nums text-sky-700 dark:text-sky-300 shrink-0">
                        -{formatRupiah(detailRow.tanggunganPersaudaraan)}
                      </span>
                    </div>
                    <div
                      className="pt-2 border-t flex justify-between font-black text-sm text-teal-700 dark:text-teal-400"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <span>Ditanggung Lajnah Dai DPP</span>
                      <span className="tabular-nums">{formatRupiah(detailRow.tanggunganDpp)}</span>
                    </div>
                  </div>
                </div>
              )}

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

              {/* Rincian Penambah & Pengurang (jika bukan Khusus) */}
              {!detailRow.isKafalahKhusus &&
                (detailRow.penambahRules.length > 0 || detailRow.pengurangRules.length > 0) && (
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
                      <tfoot>
                        <tr
                          className="border-t font-extrabold"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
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
                Rincian Kafalah Saya
              </h1>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Perhitungan kafalah bulanan Anda berdasarkan laporan kinerja, Bonus KUD, tunjangan, dan perizinan.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <div className="inline-flex h-9 items-center rounded-xl border px-1" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => handleChangeMonth(shiftYearMonth(selectedYm, -1))}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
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
                {!availableMonths.includes(selectedYm) && (
                  <option value={selectedYm}>{formatYearMonthId(selectedYm)}</option>
                )}
                {availableMonths.map((ym) => (
                  <option key={ym} value={ym}>
                    {formatYearMonthId(ym)}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => handleChangeMonth(shiftYearMonth(selectedYm, 1))}
                className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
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

        {/* Kartu Ringkasan Bulan Aktif */}
        {myRow && (
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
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
                  {formatRupiah(myRow.totalKafalah)}
                </div>
                <div className="flex flex-wrap items-center gap-2 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {myRow.isKafalahKhusus ? (
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                      Kafalah Khusus
                    </span>
                  ) : (
                    <span>
                      Nilai Kinerja: <strong className="tabular-nums">{formatScoreId(myRow.nilaiKinerja)}</strong>
                    </span>
                  )}
                  {myRow.terminLabel && (
                    <span className="rounded-full px-2 py-0.5 text-[11px] font-bold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                      {myRow.terminLabel}
                    </span>
                  )}
                </div>
              </div>
              <button
                type="button"
                onClick={() => setDetailRow(myRow)}
                className="btn-primary text-xs w-full justify-center"
              >
                <Eye className="h-3.5 w-3.5" />
                Lihat Rincian Perhitungan
              </button>
            </div>

            <div className="surface-card p-5 lg:col-span-2 grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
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
                        <span style={{ color: 'var(--text-secondary)' }}>Tunjangan Amanah</span>
                        <span className="font-bold tabular-nums">{formatRupiah(myRow.tunjanganAmanah)}</span>
                      </div>
                      <div className="flex justify-between">
                        <span style={{ color: 'var(--text-secondary)' }}>Tunjangan Wilayah</span>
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

              <div className="flex flex-col justify-between space-y-3 border-t sm:border-t-0 sm:border-l pt-3 sm:pt-0 sm:pl-4" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="space-y-2">
                  <div className="font-extrabold text-rose-700 dark:text-rose-400 flex items-center gap-1.5">
                    <MinusCircle className="h-4 w-4 shrink-0" />
                    Komponen Pengurang
                  </div>
                  {!myRow.isKafalahKhusus && (
                    <div className="flex justify-between">
                      <span style={{ color: 'var(--text-secondary)' }}>Pengurang</span>
                      <span className="font-bold tabular-nums text-rose-600 dark:text-rose-400">
                        {myRow.pengurang > 0 ? `-${formatRupiah(myRow.pengurang)}` : formatRupiah(0)}
                      </span>
                    </div>
                  )}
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
                  <div className="flex justify-between pt-1 border-t font-extrabold text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}>
                    <span>Total Kafalah</span>
                    <span className="tabular-nums text-teal-700 dark:text-teal-400">
                      {formatRupiah(myRow.totalKafalah)}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Riwayat Kafalah Bulanan */}
        <section className="surface-card p-4 sm:p-5 space-y-3">
          <h2 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <Calendar className="h-4 w-4 text-teal-600 shrink-0" />
            Riwayat Perhitungan Kafalah Bulanan
          </h2>
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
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
                  <SortableHeader label="Periode" sortKey="monthYm" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} className="py-2.5 px-3" />
                  <SortableHeader label="Nilai" sortKey="nilaiKinerja" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Pokok / Khusus" sortKey="kafalahPokok" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Tunj. Kinerja" sortKey="tunjanganKinerja" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Bonus KUD" sortKey="bonusKud" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Tunj. Lain" sortKey="tunjanganLain" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Pot. Izin" sortKey="potonganIzin" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <SortableHeader label="Total Kafalah" sortKey="totalKafalah" activeKey={personalSort.key} direction={personalSort.dir} onToggle={togglePersonalSort} align="right" className="py-2.5 px-3" />
                  <th className="py-2.5 px-3 text-center">Rincian</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {personalHistoryRows.map((row) => {
                  const tunjLain = row.tunjanganAmanah + row.tunjanganWilayah + row.tunjanganKeluarga;
                  return (
                    <tr key={row.monthYm} className={row.monthYm === selectedYm ? 'bg-teal-500/5' : ''}>
                      <td className="py-2.5 px-3 font-bold whitespace-nowrap">{row.monthLabel}</td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold">
                        {row.isKafalahKhusus ? 'Khusus' : row.hasReport ? formatScoreId(row.nilaiKinerja) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatRupiah(row.isKafalahKhusus ? row.kafalahKhususNominal : row.kafalahPokok)}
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
                      <td className="py-2.5 px-3 text-right tabular-nums font-extrabold text-teal-700 dark:text-teal-400">
                        {formatRupiah(row.totalKafalah)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setDetailRow(row)}
                          className="btn-secondary text-[11px] py-1 px-2"
                        >
                          <Eye className="h-3.5 w-3.5" />
                          Detail
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </section>

        {renderDetailModal()}
      </div>
    );
  }

  // ============================================================================
  // TAMPILAN ADMIN, ADMIN MUSLIMAH & SUPER ADMIN
  // ============================================================================
  return (
    <div className="space-y-4">
      {/* Header & Aksi Utama */}
      <div className="surface-card p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3.5">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <Wallet className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight truncate" style={{ color: 'var(--text-primary)' }}>
              Perhitungan Kafalah {terms.dai}
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Kalkulasi otomatis bulanan (bulat ribuan) dari Nilai Kinerja, Bonus KUD, Tunjangan, Kafalah Khusus, Izin/Cuti, hingga beban Lajnah Dai DPP.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <div
            className="inline-flex h-9 items-center rounded-xl border px-1"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <button
              type="button"
              onClick={() => handleChangeMonth(shiftYearMonth(selectedYm, -1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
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
              {!availableMonths.includes(selectedYm) && (
                <option value={selectedYm}>{formatYearMonthId(selectedYm)}</option>
              )}
              {availableMonths.map((ym) => (
                <option key={ym} value={ym}>
                  {formatYearMonthId(ym)}
                </option>
              ))}
            </select>
            <button
              type="button"
              onClick={() => handleChangeMonth(shiftYearMonth(selectedYm, 1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
              aria-label="Bulan berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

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

          <button type="button" onClick={handleExportExcel} className="btn-secondary h-9 text-xs">
            <Download className="h-3.5 w-3.5" />
            Unduh Excel
          </button>

          {isSuperAdmin && onNavigateToBobot && (
            <button type="button" onClick={onNavigateToBobot} className="btn-primary h-9 text-xs">
              <SlidersHorizontal className="h-3.5 w-3.5" />
              Atur Tarif &amp; Bobot
            </button>
          )}
        </div>
      </div>

      {/* 4 Kartu Rekap KPI Utama (Tetap di atas, tidak ikut terscroll bersama tabel) */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3">
        {/* Card 1: Ditanggung Lajnah Dai DPP (Prioritas Utama) */}
        <div
          className="surface-card p-4 space-y-1.5 border-2"
          style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
        >
          <div className="flex items-center justify-between gap-2 text-[11px] font-extrabold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
            <span className="truncate">Ditanggung Lajnah Dai DPP</span>
            <Building2 className="h-4 w-4 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(totals.tanggunganDpp)}
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Dari total kafalah <strong>{formatRupiah(totals.totalKafalah)}</strong> ({formatNumberId(totals.count)} {terms.dai})
          </div>
        </div>

        {/* Card 2: Total Tanggungan Pihak Lain & Persaudaraan */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Tanggungan DPW/DPD &amp; Persaudaraan</span>
            {onNavigateToTanggungan ? (
              <button
                type="button"
                onClick={onNavigateToTanggungan}
                className="text-[10px] font-bold underline cursor-pointer text-teal-700 dark:text-teal-400 shrink-0"
              >
                Kelola
              </button>
            ) : (
              <HeartHandshake className="h-4 w-4 text-indigo-600 shrink-0" />
            )}
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums text-indigo-700 dark:text-indigo-400">
            {formatRupiah(totals.tanggunganPihakLain + totals.tanggunganPersaudaraan)}
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            DPW/DPD {formatRupiah(totals.tanggunganPihakLain)} · Persaudaraan {formatRupiah(totals.tanggunganPersaudaraan)}
          </div>
        </div>

        {/* Card 3: Pokok, Tunjangan Kinerja & Bonus KUD */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Kinerja &amp; Bonus KUD</span>
            <Award className="h-4 w-4 text-amber-600 shrink-0" />
          </div>
          <div className="text-xl sm:text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatRupiah(totals.tunjanganKinerja + totals.bonusKud)}
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Tunj. Kinerja {formatRupiah(totals.tunjanganKinerja)} · Bonus KUD {formatRupiah(totals.bonusKud)}
          </div>
        </div>

        {/* Card 4: Potongan Izin, Khusus & Penyesuaian */}
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            <span className="truncate">Potongan Izin &amp; Khusus</span>
            <CalendarOff className="h-4 w-4 text-rose-600 shrink-0" />
          </div>
          <div className="flex items-baseline gap-2.5 flex-wrap">
            <span className="text-xl font-black tabular-nums text-rose-600 dark:text-rose-400">
              -{formatRupiah(totals.potonganIzin)}
            </span>
            <span className="text-xs font-bold tabular-nums text-amber-700 dark:text-amber-300">
              ({formatNumberId(totals.khususCount)} Khusus)
            </span>
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            {formatNumberId(totals.izinPotongCount)} {terms.dai} terpotong izin · Rata² Nilai {formatScoreId(totals.avgNilai)}
          </div>
        </div>
      </div>

      {/* Filter Bar (Rata, Sejajar, Maksimalkan Ruang) + Tabel Scroll Terpisah */}
      <section className="surface-card p-4 sm:p-5 space-y-3.5">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(220px,1fr)_auto_auto_minmax(175px,220px)] gap-2.5 items-center">
          {/* Search */}
          <div className="relative min-w-0">
            <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={`Cari nama ${terms.dai}, ID, provinsi, amanah...`}
              className="input-field h-9 pl-8 pr-3 py-1.5 text-xs w-full"
            />
          </div>

          {/* Gender Switcher (Super Admin) */}
          {isSuperAdmin ? (
            <div
              className="inline-flex h-9 items-center rounded-lg border p-0.5 text-xs font-bold shrink-0"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              {([
                { key: 'ALL', label: 'Semua' },
                { key: 'L', label: 'Dai' },
                { key: 'P', label: 'Daiyah' },
              ] as const).map((g) => (
                <button
                  key={g.key}
                  type="button"
                  onClick={() => setGenderFilter(g.key)}
                  className={`h-full px-2.5 rounded-md transition cursor-pointer whitespace-nowrap ${
                    genderFilter === g.key
                      ? 'bg-teal-600 text-white shadow-xs'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {g.label}
                </button>
              ))}
            </div>
          ) : (
            <div className="hidden lg:block" />
          )}

          {/* Status & Kategori Switcher */}
          <div
            className="inline-flex h-9 items-center rounded-lg border p-0.5 text-xs font-bold overflow-x-auto max-w-full"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            {([
              { key: 'ALL', label: 'Semua' },
              { key: 'SUDAH_LAPOR', label: 'Lapor' },
              { key: 'BELUM_LAPOR', label: 'Belum' },
              { key: 'DITERIMA', label: 'Diterima' },
              { key: 'KHUSUS', label: 'Khusus' },
              { key: 'ADA_IZIN', label: 'Pot. Izin' },
            ] as const).map((st) => (
              <button
                key={st.key}
                type="button"
                onClick={() => setStatusFilter(st.key)}
                className={`h-full px-2.5 rounded-md transition cursor-pointer whitespace-nowrap ${
                  statusFilter === st.key
                    ? 'bg-teal-600 text-white shadow-xs'
                    : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
              >
                {st.label}
              </button>
            ))}
          </div>

          {/* Filter Provinsi */}
          <select
            value={provinsiFilter}
            onChange={(e) => setProvinsiFilter(e.target.value)}
            className="input-field h-9 py-1.5 px-2.5 text-xs font-semibold w-full"
          >
            <option value="ALL">Semua Provinsi ({formatNumberId(provinsiOptions.length)})</option>
            {provinsiOptions.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>
        </div>

        {/* Tabel Scroll Mandiri dengan Header Sticky & Sortable */}
        {isLoading && filteredRows.length === 0 ? (
          <div className="py-12 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <Loader2 className="h-4 w-4 animate-spin" />
            Menghitung data kafalah bulanan...
          </div>
        ) : (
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
                  <th className="py-2.5 px-2.5 text-center w-10">No.</th>
                  <SortableHeader
                    label={terms.dai}
                    sortKey="namaDai"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    className="py-2.5 px-3 min-w-[210px]"
                  />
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
                    label="Pot. Izin"
                    sortKey="potonganIzin"
                    activeKey={sortState.key}
                    direction={sortState.dir}
                    onToggle={toggleSort}
                    align="right"
                    className="py-2.5 px-2.5 min-w-[106px]"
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
                {filteredRows.length === 0 ? (
                  <tr>
                    <td colSpan={17} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada data {terms.dai} yang sesuai dengan filter saat ini.
                    </td>
                  </tr>
                ) : (
                  filteredRows.map((row, idx) => (
                    <tr
                      key={row.daiId}
                      className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td className="py-2.5 px-2.5 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {formatNumberId(idx + 1)}
                      </td>
                      <td className="py-2.5 px-3">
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
                        <div className="font-extrabold" style={{ color: row.hasReport ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {row.hasReport ? formatScoreId(row.nilaiKinerja) : '—'}
                        </div>
                        <div className="mt-0.5">{renderReportStatusPill(row)}</div>
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                        {row.isKafalahKhusus ? (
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
                        {!row.isKafalahKhusus && (row.jumlahIstri > 0 || row.jumlahAnak > 0) && (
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
                        {row.potonganIzin > 0 ? (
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
                      <td className="py-2.5 px-2.5 text-right tabular-nums font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {formatRupiah(row.totalKafalah)}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums text-indigo-700 dark:text-indigo-300 font-semibold">
                        {row.tanggunganPihakLain > 0 ? formatRupiah(row.tanggunganPihakLain) : '—'}
                      </td>
                      <td className="py-2.5 px-2.5 text-right tabular-nums text-sky-700 dark:text-sky-300 font-semibold">
                        {row.tanggunganPersaudaraan > 0 ? formatRupiah(row.tanggunganPersaudaraan) : '—'}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-black text-teal-700 dark:text-teal-400">
                        {formatRupiah(row.tanggunganDpp)}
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
                <tfoot>
                  <tr
                    className="border-t-2 font-extrabold"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      borderColor: 'var(--accent-primary)',
                      color: 'var(--text-primary)',
                    }}
                  >
                    <td className="py-3 px-3 whitespace-nowrap" colSpan={3}>
                      TOTAL ({formatNumberId(totals.count)} {terms.dai.toUpperCase()})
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
        )}
      </section>

      {renderDetailModal()}
    </div>
  );
};
