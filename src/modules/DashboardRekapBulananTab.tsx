import React, { useEffect, useMemo, useState } from 'react';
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
  ArrowUpRight,
  Banknote,
  BarChart3,
  Calendar,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  GitCompare,
  Layers,
  ListChecks,
  Users,
  Wallet,
} from 'lucide-react';
import type {
  AppBrandingSettings,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  MenuKey,
  PlacementHistoryItem,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { formatNumberId, formatRupiah } from '../utils/formatters';
import {
  buildLatestReportMaps,
  bulanLaporanToYearMonth,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import {
  compareYearMonth,
  formatYearMonthId,
  formatYearMonthShortId,
  getCurrentYearMonth,
  normalizeYearMonth,
} from '../utils/kafalahTanggunganHelpers';
import { isActiveDaiStatus } from '../utils/kinerjaHelpers';
import {
  exportMonthlyRekapPng,
  exportMultiMonthComparisonPng,
  type MultiMonthRekapItem,
  type RekapKelompokComparisonRow,
  type RekapTerminBreakdownItem,
} from '../utils/dashboardRekapPngExport';

export interface DashboardRekapBulananTabProps {
  role: Exclude<UserRole, 'public'>;
  roleScopedUsers: UserAccount[];
  kelompokList: KelompokDai[];
  kinerjaReports: KinerjaReportRecord[];
  kinerjaVerifikasi: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  scopedLeaves: LeaveRequest[];
  placementHistory: PlacementHistoryItem[];
  scopedKafalah: KafalahRecord[];
  disbursements: KafalahPenyaluranItem[];
  quotaCutiSemester: number;
  branding?: AppBrandingSettings;
  onNavigate: (menu: MenuKey) => void;
  onToast?: (msg: string) => void;
}

interface AggregatedMonthMetrics {
  totalDai: number;
  daiAktif: number;
  daiNonaktif: number;
  daiPunyaTermin: number;
  daiDikafalahiBulanIni: number;
  daiFullDaerahCount: number;
  totalKafalahDpp: number;
  totalKafalahBruto: number;
  totalTanggunganDaerah: number;
  lunasCount: number;
  sebagianCount: number;
  belumSamaSekaliCount: number;
  totalDisalurkan: number;
  totalBelumDisalurkan: number;
  totalLebihDisalurkan: number;
  outsideCohortDisbursementCount: number;
  outsideCohortDisbursementRp: number;
  terminRows: RekapTerminBreakdownItem[];
}

function aggregateMonthlyRows(
  users: UserAccount[],
  calcRows: DaiKafalahCalculationRow[]
): AggregatedMonthMetrics {
  const totalDai = users.length;
  let daiAktif = 0;
  users.forEach((u) => {
    if (isActiveDaiStatus(u.statusKeaktifan)) daiAktif += 1;
  });

  let daiPunyaTermin = 0;
  let daiDikafalahiBulanIni = 0;
  let daiFullDaerahCount = 0;
  let totalKafalahDpp = 0;
  let totalKafalahBruto = 0;
  let totalTanggunganDaerah = 0;
  let lunasCount = 0;
  let sebagianCount = 0;
  let belumSamaSekaliCount = 0;
  let totalDisalurkan = 0;
  let totalBelumDisalurkan = 0;
  let totalLebihDisalurkan = 0;
  let outsideCohortDisbursementCount = 0;
  let outsideCohortDisbursementRp = 0;

  const terminMap = new Map<string, RekapTerminBreakdownItem>();

  calcRows.forEach((row) => {
    const isAktif = isActiveDaiStatus(row.user?.statusKeaktifan);
    const hasTermin = Boolean(row.terminLabel && row.terminLabel.trim());

    // 1. Dai Dikafalahi (Memiliki Termin): HANYA Dai yang berstatus Aktif dan memiliki Termin
    //    (walaupun belum lapor / nominal kafalah bulan ini 0 tetap dihitung).
    const isAktifBertermin = isAktif && hasTermin;
    if (isAktifBertermin) {
      daiPunyaTermin += 1;
    }

    // 2. Dai Dikafalahi Bulan Ini: subset dari Aktif + Bertermin yang memiliki nominal tagihan kafalah Lajnah DPP > 0
    //    (jika 100% full ditanggung DPW/DPD sehingga tanggunganDpp = 0, dicatat terpisah sebagai info tambahan).
    if (isAktifBertermin && row.tanggunganDpp <= 0 && row.totalKafalah > 0) {
      daiFullDaerahCount += 1;
    }

    const isDikafalahiBulanIni = isAktifBertermin && row.tanggunganDpp > 0;

    if (isDikafalahiBulanIni) {
      daiDikafalahiBulanIni += 1;
      totalKafalahDpp += row.tanggunganDpp;
      totalKafalahBruto += row.totalKafalah;
      totalTanggunganDaerah += row.tanggunganPihakLain + row.tanggunganPersaudaraan;

      // 3. Penyaluran Kafalah Dai: dihitung pada populasi yang PERSIS SAMA dengan Dai Dikafalahi Bulan Ini
      //    sehingga (Lunas + Sebagian) + Belum Sama Sekali === daiDikafalahiBulanIni
      //    dan Total Disalurkan + Total Belum Disalurkan (- Lebih Bayar) === Total Kafalah DPP.
      totalDisalurkan += row.kafalahDisalurkan;
      totalBelumDisalurkan += row.kafalahBelumTersalurkan;
      totalLebihDisalurkan += row.kafalahLebihDisalurkan;

      if (row.kafalahDisalurkan >= row.tanggunganDpp) {
        lunasCount += 1;
      } else if (row.kafalahDisalurkan > 0) {
        sebagianCount += 1;
      } else {
        belumSamaSekaliCount += 1;
      }

      const tKey = row.terminLabel.trim();
      const existing = terminMap.get(tKey) || {
        terminLabel: tKey,
        daiCount: 0,
        totalKafalahDpp: 0,
        totalKafalahBruto: 0,
        disalurkan: 0,
        sisa: 0,
      };
      existing.daiCount += 1;
      existing.totalKafalahDpp += row.tanggunganDpp;
      existing.totalKafalahBruto += row.totalKafalah;
      existing.disalurkan += row.kafalahDisalurkan;
      existing.sisa += row.kafalahBelumTersalurkan;
      terminMap.set(tKey, existing);
    } else if (row.kafalahDisalurkan > 0) {
      // Catat secara terpisah jika ada penyaluran di luar Dai Aktif Bertermin (tidak mencampuri total sinkron)
      outsideCohortDisbursementCount += 1;
      outsideCohortDisbursementRp += row.kafalahDisalurkan;
    }
  });

  const terminRows = Array.from(terminMap.values()).sort((a, b) =>
    a.terminLabel.localeCompare(b.terminLabel, 'id', { numeric: true })
  );

  return {
    totalDai,
    daiAktif,
    daiNonaktif: Math.max(0, totalDai - daiAktif),
    daiPunyaTermin,
    daiDikafalahiBulanIni,
    daiFullDaerahCount,
    totalKafalahDpp,
    totalKafalahBruto,
    totalTanggunganDaerah,
    lunasCount,
    sebagianCount,
    belumSamaSekaliCount,
    totalDisalurkan,
    totalBelumDisalurkan,
    totalLebihDisalurkan,
    outsideCohortDisbursementCount,
    outsideCohortDisbursementRp,
    terminRows,
  };
}

function formatPctLabel(num: number, denom: number): string {
  if (denom <= 0) return '0%';
  const pct = (num / denom) * 100;
  return `${pct.toFixed(pct >= 100 || pct === 0 ? 0 : 1).replace('.', ',')}%`;
}

function formatCompactAxisRp(val: number): string {
  if (val >= 1_000_000_000) return `${(val / 1_000_000_000).toFixed(1).replace('.', ',')}M`;
  if (val >= 1_000_000) return `${(val / 1_000_000).toFixed(0)}Jt`;
  if (val >= 1_000) return `${Math.round(val / 1_000)}Rb`;
  return String(val);
}

export const DashboardRekapBulananTab: React.FC<DashboardRekapBulananTabProps> = ({
  role,
  roleScopedUsers,
  kelompokList,
  kinerjaReports,
  kinerjaVerifikasi,
  scoringConfig,
  tanggunganRules,
  scopedLeaves,
  placementHistory,
  scopedKafalah,
  disbursements,
  quotaCutiSemester,
  branding,
  onNavigate,
  onToast,
}) => {
  const canSwitchGender = role === 'super_admin' || role === 'pj_transfer';
  const defaultGender: 'L' | 'P' | 'ALL' = role === 'admin_muslimah' ? 'P' : 'L';
  const [genderFilter, setGenderFilter] = useState<'L' | 'P' | 'ALL'>(defaultGender);
  const [selectedKelompokId, setSelectedKelompokId] = useState<string>('ALL');
  const [showTerminBreakdown, setShowTerminBreakdown] = useState<boolean>(false);
  const [showCompareAllKelompok, setShowCompareAllKelompok] = useState<boolean>(false);
  const [exportingType, setExportingType] = useState<'monthly' | 'range' | null>(null);

  // Sync locked gender if role changes
  useEffect(() => {
    if (role === 'admin') setGenderFilter('L');
    else if (role === 'admin_muslimah') setGenderFilter('P');
  }, [role]);

  // Hanya Dai & Daiyah dari seluruh roleScopedUsers
  const allDaiInRole = useMemo(
    () => roleScopedUsers.filter((u) => u.role === 'dai' || u.role === 'daiyah'),
    [roleScopedUsers]
  );

  // Filter berdasarkan Dai / Daiyah
  const genderFilteredUsers = useMemo(() => {
    if (genderFilter === 'ALL') return allDaiInRole;
    return allDaiInRole.filter((u) => u.gender === genderFilter);
  }, [allDaiInRole, genderFilter]);

  const genderUserIdSet = useMemo(
    () => new Set(genderFilteredUsers.map((u) => String(u.id || '').trim().toUpperCase())),
    [genderFilteredUsers]
  );

  // Daftar kelompok yang relevan (memiliki anggota pada gender terpilih)
  const relevantKelompoks = useMemo(() => {
    return kelompokList
      .map((k) => {
        const matchedMemberIds = (k.memberIds || []).filter((id) =>
          genderUserIdSet.has(String(id || '').trim().toUpperCase())
        );
        return {
          ...k,
          matchedCount: matchedMemberIds.length,
          matchedSet: new Set(matchedMemberIds.map((id) => String(id || '').trim().toUpperCase())),
        };
      })
      .filter((k) => k.matchedCount > 0)
      .sort((a, b) => a.namaKelompok.localeCompare(b.namaKelompok, 'id'));
  }, [kelompokList, genderUserIdSet]);

  // Reset kelompok filter jika kelompok terpilih tidak ada lagi di gender terpilih
  useEffect(() => {
    if (
      selectedKelompokId !== 'ALL' &&
      !relevantKelompoks.some((k) => k.id === selectedKelompokId)
    ) {
      setSelectedKelompokId('ALL');
    }
  }, [selectedKelompokId, relevantKelompoks]);

  // Target pengguna aktif (setelah filter gender + filter kelompok)
  const activeUsers = useMemo(() => {
    if (selectedKelompokId === 'ALL') return genderFilteredUsers;
    const found = relevantKelompoks.find((k) => k.id === selectedKelompokId);
    if (!found) return genderFilteredUsers;
    return genderFilteredUsers.filter((u) =>
      found.matchedSet.has(String(u.id || '').trim().toUpperCase())
    );
  }, [genderFilteredUsers, selectedKelompokId, relevantKelompoks]);

  // Map laporan terbaru per (daiId + YYYY-MM)
  const reportMaps = useMemo(() => buildLatestReportMaps(kinerjaReports), [kinerjaReports]);

  // Kumpulkan HANYA bulan yang benar-benar ada datanya (Laporan Kinerja, Penyaluran, atau Rekam Kafalah)
  const availableMonths = useMemo(() => {
    const monthSet = new Set<string>();
    kinerjaReports.forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym) monthSet.add(ym);
    });
    disbursements.forEach((d) => {
      const ym = normalizeYearMonth(d.bulan);
      if (ym) monthSet.add(ym);
    });
    scopedKafalah.forEach((k) => {
      const ym = normalizeYearMonth(k.periodeBulan);
      if (ym) monthSet.add(ym);
    });

    const sortedDesc = Array.from(monthSet).sort((a, b) => compareYearMonth(b, a));
    if (sortedDesc.length === 0) {
      return [getCurrentYearMonth()];
    }
    return sortedDesc;
  }, [kinerjaReports, disbursements, scopedKafalah]);

  // Chronological ascending list for range selectors & charts
  const availableMonthsAsc = useMemo(
    () => [...availableMonths].sort((a, b) => compareYearMonth(a, b)),
    [availableMonths]
  );

  // Default bulan: bulan sekarang jika ada datanya, jika tidak bulan terbaru yang ada datanya
  const defaultMonth = useMemo(() => {
    const nowYm = getCurrentYearMonth();
    if (availableMonths.includes(nowYm)) return nowYm;
    return availableMonths[0];
  }, [availableMonths]);

  const [selectedMonth, setSelectedMonth] = useState<string>(() => defaultMonth);

  useEffect(() => {
    if (!availableMonths.includes(selectedMonth)) {
      setSelectedMonth(defaultMonth);
    }
  }, [availableMonths, selectedMonth, defaultMonth]);

  // Rentang bulan untuk bagian Rekap Per Bulan
  const defaultFromYm = useMemo(() => {
    if (availableMonthsAsc.length <= 6) return availableMonthsAsc[0];
    return availableMonthsAsc[availableMonthsAsc.length - 6];
  }, [availableMonthsAsc]);
  const defaultToYm = availableMonthsAsc[availableMonthsAsc.length - 1];

  const [rangeFromYm, setRangeFromYm] = useState<string>(() => defaultFromYm);
  const [rangeToYm, setRangeToYm] = useState<string>(() => defaultToYm);

  useEffect(() => {
    if (!availableMonthsAsc.includes(rangeFromYm)) {
      setRangeFromYm(defaultFromYm);
    }
    if (!availableMonthsAsc.includes(rangeToYm)) {
      setRangeToYm(defaultToYm);
    }
  }, [availableMonthsAsc, rangeFromYm, rangeToYm, defaultFromYm, defaultToYm]);

  const effectiveRangeMonths = useMemo(() => {
    const start = compareYearMonth(rangeFromYm, rangeToYm) <= 0 ? rangeFromYm : rangeToYm;
    const end = compareYearMonth(rangeFromYm, rangeToYm) <= 0 ? rangeToYm : rangeFromYm;
    return availableMonthsAsc.filter(
      (ym) => compareYearMonth(ym, start) >= 0 && compareYearMonth(ym, end) <= 0
    );
  }, [availableMonthsAsc, rangeFromYm, rangeToYm]);

  // Helper kalkulasi baris kafalah bulanan untuk sekelompok user & 1 bulan
  const computeRowsForMonth = useMemo(() => {
    return (users: UserAccount[], ym: string): DaiKafalahCalculationRow[] =>
      users.map((user) => {
        const key = `${String(user.id || '').trim().toUpperCase()}::${ym}`;
        const reportForMonth = reportMaps.byDaiAndYm.get(key) || null;
        return computeDaiMonthlyKafalah({
          user,
          monthYm: ym,
          scoringConfig,
          tanggunganRules,
          verifikasiList: kinerjaVerifikasi,
          reportForMonth,
          leaves: scopedLeaves,
          quotaCutiSemester,
          placementHistory,
          kafalahRecords: scopedKafalah,
          disbursements,
        });
      });
  }, [
    reportMaps,
    scoringConfig,
    tanggunganRules,
    kinerjaVerifikasi,
    scopedLeaves,
    quotaCutiSemester,
    placementHistory,
    scopedKafalah,
    disbursements,
  ]);

  // Kalkulasi semua user di gender scope pada bulan terpilih (dipakai juga untuk perbandingan semua kelompok!)
  const allGenderMonthRows = useMemo(
    () => computeRowsForMonth(genderFilteredUsers, selectedMonth),
    [computeRowsForMonth, genderFilteredUsers, selectedMonth]
  );

  const monthRowByDaiId = useMemo(() => {
    const map = new Map<string, DaiKafalahCalculationRow>();
    allGenderMonthRows.forEach((r) => map.set(String(r.daiId || '').trim().toUpperCase(), r));
    return map;
  }, [allGenderMonthRows]);

  // Kalkulasi aktif (sesuai filter kelompok)
  const activeMonthCalcRows = useMemo(() => {
    if (selectedKelompokId === 'ALL') return allGenderMonthRows;
    return activeUsers
      .map((u) => monthRowByDaiId.get(String(u.id || '').trim().toUpperCase()))
      .filter((r): r is DaiKafalahCalculationRow => Boolean(r));
  }, [selectedKelompokId, allGenderMonthRows, activeUsers, monthRowByDaiId]);

  const metrics = useMemo(
    () => aggregateMonthlyRows(activeUsers, activeMonthCalcRows),
    [activeUsers, activeMonthCalcRows]
  );

  // Perbandingan Seluruh Kelompok (dihitung hanya saat mode perbandingan dibuka)
  const allKelompokComparison = useMemo(() => {
    if (!showCompareAllKelompok) {
      return {
        rows: [] as RekapKelompokComparisonRow[],
        grandTotal: null as Omit<RekapKelompokComparisonRow, 'id' | 'namaKelompok' | 'pjNama'> | null,
        hasMultiGroupMember: false,
      };
    }

    const memberGroupCount = new Map<string, number>();
    relevantKelompoks.forEach((k) => {
      k.matchedSet.forEach((uid) => {
        memberGroupCount.set(uid, (memberGroupCount.get(uid) || 0) + 1);
      });
    });

    const rows: RekapKelompokComparisonRow[] = relevantKelompoks.map((k) => {
      const members = genderFilteredUsers.filter((u) =>
        k.matchedSet.has(String(u.id || '').trim().toUpperCase())
      );
      const memberCalcRows = members
        .map((u) => monthRowByDaiId.get(String(u.id || '').trim().toUpperCase()))
        .filter((r): r is DaiKafalahCalculationRow => Boolean(r));
      const agg = aggregateMonthlyRows(members, memberCalcRows);
      return {
        id: k.id,
        namaKelompok: k.namaKelompok,
        pjNama: k.pjNama,
        totalDai: agg.totalDai,
        daiAktif: agg.daiAktif,
        daiPunyaTermin: agg.daiPunyaTermin,
        daiDikafalahiBulanIni: agg.daiDikafalahiBulanIni,
        totalKafalahDpp: agg.totalKafalahDpp,
        lunasCount: agg.lunasCount,
        sebagianCount: agg.sebagianCount,
        belumSamaSekaliCount: agg.belumSamaSekaliCount,
        totalDisalurkan: agg.totalDisalurkan,
        totalBelumDisalurkan: agg.totalBelumDisalurkan,
      };
    });

    // Cek anggota yang belum masuk kelompok mana pun
    const unassignedUsers = genderFilteredUsers.filter(
      (u) => !memberGroupCount.has(String(u.id || '').trim().toUpperCase())
    );
    if (unassignedUsers.length > 0) {
      const unassignedRows = unassignedUsers
        .map((u) => monthRowByDaiId.get(String(u.id || '').trim().toUpperCase()))
        .filter((r): r is DaiKafalahCalculationRow => Boolean(r));
      const agg = aggregateMonthlyRows(unassignedUsers, unassignedRows);
      rows.push({
        id: '__UNASSIGNED__',
        namaKelompok: 'Belum Masuk Kelompok',
        pjNama: '—',
        totalDai: agg.totalDai,
        daiAktif: agg.daiAktif,
        daiPunyaTermin: agg.daiPunyaTermin,
        daiDikafalahiBulanIni: agg.daiDikafalahiBulanIni,
        totalKafalahDpp: agg.totalKafalahDpp,
        lunasCount: agg.lunasCount,
        sebagianCount: agg.sebagianCount,
        belumSamaSekaliCount: agg.belumSamaSekaliCount,
        totalDisalurkan: agg.totalDisalurkan,
        totalBelumDisalurkan: agg.totalBelumDisalurkan,
      });
    }

    const totalAllAgg = aggregateMonthlyRows(genderFilteredUsers, allGenderMonthRows);
    const hasMultiGroupMember = Array.from(memberGroupCount.values()).some((c) => c > 1);

    return {
      rows,
      grandTotal: {
        totalDai: totalAllAgg.totalDai,
        daiAktif: totalAllAgg.daiAktif,
        daiPunyaTermin: totalAllAgg.daiPunyaTermin,
        daiDikafalahiBulanIni: totalAllAgg.daiDikafalahiBulanIni,
        totalKafalahDpp: totalAllAgg.totalKafalahDpp,
        lunasCount: totalAllAgg.lunasCount,
        sebagianCount: totalAllAgg.sebagianCount,
        belumSamaSekaliCount: totalAllAgg.belumSamaSekaliCount,
        totalDisalurkan: totalAllAgg.totalDisalurkan,
        totalBelumDisalurkan: totalAllAgg.totalBelumDisalurkan,
      },
      hasMultiGroupMember,
    };
  }, [
    showCompareAllKelompok,
    relevantKelompoks,
    genderFilteredUsers,
    monthRowByDaiId,
    allGenderMonthRows,
  ]);

  // Kalkulasi Rekap Perbandingan Per Bulan (untuk rentang bulan terpilih)
  const multiMonthRows = useMemo<MultiMonthRekapItem[]>(() => {
    return effectiveRangeMonths.map((ym) => {
      const rows = computeRowsForMonth(activeUsers, ym);
      const agg = aggregateMonthlyRows(activeUsers, rows);
      return {
        ym,
        label: formatYearMonthId(ym),
        shortLabel: formatYearMonthShortId(ym),
        daiPunyaTermin: agg.daiPunyaTermin,
        daiDikafalahi: agg.daiDikafalahiBulanIni,
        totalKafalahDpp: agg.totalKafalahDpp,
        totalKafalahBruto: agg.totalKafalahBruto,
        totalDisalurkan: agg.totalDisalurkan,
        totalBelumDisalurkan: agg.totalBelumDisalurkan,
        lunasCount: agg.lunasCount,
        sebagianCount: agg.sebagianCount,
        belumSamaSekaliCount: agg.belumSamaSekaliCount,
      };
    });
  }, [effectiveRangeMonths, computeRowsForMonth, activeUsers]);

  const multiMonthTotals = useMemo(() => {
    const count = multiMonthRows.length;
    const sumKafalah = multiMonthRows.reduce((s, r) => s + r.totalKafalahDpp, 0);
    const sumDisalurkan = multiMonthRows.reduce((s, r) => s + r.totalDisalurkan, 0);
    const sumSisa = multiMonthRows.reduce((s, r) => s + r.totalBelumDisalurkan, 0);
    const avgDai =
      count > 0
        ? Math.round(multiMonthRows.reduce((s, r) => s + r.daiDikafalahi, 0) / count)
        : 0;
    return {
      count,
      sumKafalah,
      sumDisalurkan,
      sumSisa,
      avgDai,
      avgKafalah: count > 0 ? Math.round(sumKafalah / count) : 0,
      avgDisalurkan: count > 0 ? Math.round(sumDisalurkan / count) : 0,
      avgSisa: count > 0 ? Math.round(sumSisa / count) : 0,
    };
  }, [multiMonthRows]);

  // Label kontekstual
  const entityLabel =
    genderFilter === 'L' ? 'Dai' : genderFilter === 'P' ? 'Daiyah' : 'Dai & Daiyah';
  const genderLabel =
    genderFilter === 'L' ? 'Dai (Ikhwan)' : genderFilter === 'P' ? 'Daiyah (Akhwat)' : 'Semua (Dai & Daiyah)';
  const kelompokLabel = useMemo(() => {
    if (selectedKelompokId === 'ALL') {
      return relevantKelompoks.length > 0
        ? `Semua Kelompok (${formatNumberId(relevantKelompoks.length)})`
        : 'Semua Kelompok';
    }
    const found = relevantKelompoks.find((k) => k.id === selectedKelompokId);
    return found ? found.namaKelompok : 'Semua Kelompok';
  }, [selectedKelompokId, relevantKelompoks]);

  const selectedMonthIdx = availableMonths.indexOf(selectedMonth);
  const canPrevMonth = selectedMonthIdx >= 0 && selectedMonthIdx < availableMonths.length - 1;
  const canNextMonth = selectedMonthIdx > 0;

  const canAccessSdm = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const canAccessTanggungan = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const canAccessKafalah = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';

  // Sudah Disalurkan = Lunas + Sebagian; Belum Disalurkan = Belum Sama Sekali
  // sehingga sudahDisalurkanCount + belumSamaSekaliCount === metrics.daiDikafalahiBulanIni (100% sinkron!)
  const sudahDisalurkanCount = metrics.lunasCount + metrics.sebagianCount;
  const belumDisalurkanCount = metrics.belumSamaSekaliCount;
  const totalMasihAdaSisaCount = metrics.belumSamaSekaliCount + metrics.sebagianCount;
  const pctDisalurkanNum =
    metrics.totalKafalahDpp > 0
      ? Math.min(100, Math.max(0, (metrics.totalDisalurkan / metrics.totalKafalahDpp) * 100))
      : 0;

  const handleDownloadMonthlyPng = () => {
    setExportingType('monthly');
    try {
      exportMonthlyRekapPng({
        appName: branding?.appName || 'SAPADAI',
        monthYm: selectedMonth,
        monthLabel: formatYearMonthId(selectedMonth),
        genderLabel,
        kelompokLabel,
        entityLabel,
        totalDai: metrics.totalDai,
        daiAktif: metrics.daiAktif,
        daiPunyaTermin: metrics.daiPunyaTermin,
        daiDikafalahiBulanIni: metrics.daiDikafalahiBulanIni,
        totalKafalahDpp: metrics.totalKafalahDpp,
        totalKafalahBruto: metrics.totalKafalahBruto,
        totalTanggunganDaerah: metrics.totalTanggunganDaerah,
        showTerminBreakdown,
        terminRows: metrics.terminRows,
        lunasCount: metrics.lunasCount,
        sebagianCount: metrics.sebagianCount,
        belumSamaSekaliCount: metrics.belumSamaSekaliCount,
        totalDisalurkan: metrics.totalDisalurkan,
        totalBelumDisalurkan: metrics.totalBelumDisalurkan,
        includeKelompokComparison: showCompareAllKelompok,
        kelompokRows: allKelompokComparison.rows,
        kelompokGrandTotal: allKelompokComparison.grandTotal || undefined,
      });
      onToast?.(`Gambar PNG Rekap ${formatYearMonthId(selectedMonth)} berhasil diunduh.`);
    } finally {
      window.setTimeout(() => setExportingType(null), 250);
    }
  };

  const handleDownloadRangePng = () => {
    if (multiMonthRows.length === 0) return;
    setExportingType('range');
    try {
      const first = multiMonthRows[0];
      const last = multiMonthRows[multiMonthRows.length - 1];
      exportMultiMonthComparisonPng({
        appName: branding?.appName || 'SAPADAI',
        fromYm: first.ym,
        toYm: last.ym,
        fromLabel: first.label,
        toLabel: last.label,
        genderLabel,
        kelompokLabel,
        entityLabel,
        rows: multiMonthRows,
      });
      onToast?.(`Gambar PNG Rekap Perbandingan (${first.shortLabel} – ${last.shortLabel}) berhasil diunduh.`);
    } finally {
      window.setTimeout(() => setExportingType(null), 250);
    }
  };

  return (
    <div className="space-y-5">
      {/* =====================================================================
          TOOLBAR FILTER UTAMA (BULAN, DAI/DAIYAH, KELOMPOK, BANDINGKAN & PNG)
         ===================================================================== */}
      <section className="surface-card p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2">
            {/* Filter Bulan (hanya bulan yang memiliki data) */}
            <div
              className="inline-flex items-center rounded-xl border h-9 overflow-hidden"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                disabled={!canPrevMonth}
                onClick={() => canPrevMonth && setSelectedMonth(availableMonths[selectedMonthIdx + 1])}
                className="h-full px-2 inline-flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                title="Bulan sebelumnya"
                aria-label="Bulan sebelumnya"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <div className="flex items-center gap-1.5 px-1.5">
                <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <select
                  aria-label="Pilih bulan rekap"
                  value={selectedMonth}
                  onChange={(e) => setSelectedMonth(e.target.value)}
                  className="bg-transparent text-xs font-bold focus:outline-none cursor-pointer pr-1"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {availableMonths.map((ym) => (
                    <option
                      key={ym}
                      value={ym}
                      style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}
                    >
                      {formatYearMonthId(ym)}
                    </option>
                  ))}
                </select>
              </div>
              <button
                type="button"
                disabled={!canNextMonth}
                onClick={() => canNextMonth && setSelectedMonth(availableMonths[selectedMonthIdx - 1])}
                className="h-full px-2 inline-flex items-center justify-center hover:bg-black/5 dark:hover:bg-white/10 disabled:opacity-30 cursor-pointer disabled:cursor-not-allowed transition-colors"
                title="Bulan berikutnya"
                aria-label="Bulan berikutnya"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>

            {/* Filter Dai / Daiyah (Default: Dai) */}
            {canSwitchGender ? (
              <div
                className="inline-flex items-center rounded-xl border p-0.5 h-9"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
                role="group"
                aria-label="Filter kategori Dai atau Daiyah"
              >
                {(
                  [
                    { value: 'L', label: 'Dai' },
                    { value: 'P', label: 'Daiyah' },
                    { value: 'ALL', label: 'Semua' },
                  ] as const
                ).map((opt) => {
                  const active = genderFilter === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setGenderFilter(opt.value)}
                      className="h-full px-3 rounded-lg text-xs font-bold cursor-pointer transition-all whitespace-nowrap"
                      style={{
                        backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                        color: active ? 'var(--accent-on-primary, #ffffff)' : 'var(--text-secondary)',
                      }}
                    >
                      {opt.label}
                    </button>
                  );
                })}
              </div>
            ) : (
              <span
                className="inline-flex items-center h-9 px-3 rounded-xl border text-xs font-bold"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                {genderLabel}
              </span>
            )}

            {/* Filter Kelompok (Default: Semuanya) */}
            <div
              className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 h-9"
              style={{
                backgroundColor:
                  selectedKelompokId !== 'ALL' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor:
                  selectedKelompokId !== 'ALL' ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            >
              <Layers
                className="h-3.5 w-3.5 shrink-0"
                style={{
                  color:
                    selectedKelompokId !== 'ALL' ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              />
              <select
                aria-label="Filter kelompok"
                value={selectedKelompokId}
                onChange={(e) => setSelectedKelompokId(e.target.value)}
                className="bg-transparent text-xs font-semibold focus:outline-none cursor-pointer max-w-[220px]"
                style={{ color: 'var(--text-primary)' }}
              >
                <option
                  value="ALL"
                  style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}
                >
                  Semua Kelompok ({formatNumberId(relevantKelompoks.length)})
                </option>
                {relevantKelompoks.map((k) => (
                  <option
                    key={k.id}
                    value={k.id}
                    style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}
                  >
                    {k.namaKelompok} ({formatNumberId(k.matchedCount)})
                  </option>
                ))}
              </select>
            </div>

            {/* Tombol Bandingkan Seluruh Kelompok */}
            {relevantKelompoks.length > 0 && (
              <button
                type="button"
                onClick={() => setShowCompareAllKelompok((v) => !v)}
                className="inline-flex items-center gap-1.5 h-9 px-3 rounded-xl border text-xs font-bold cursor-pointer transition-all whitespace-nowrap"
                style={{
                  backgroundColor: showCompareAllKelompok
                    ? 'var(--accent-primary)'
                    : 'var(--bg-surface)',
                  borderColor: showCompareAllKelompok
                    ? 'var(--accent-primary)'
                    : 'var(--border-subtle)',
                  color: showCompareAllKelompok
                    ? 'var(--accent-on-primary, #ffffff)'
                    : 'var(--text-primary)',
                }}
              >
                <GitCompare className="h-3.5 w-3.5 shrink-0" />
                <span>
                  {showCompareAllKelompok ? 'Tutup Perbandingan Kelompok' : 'Bandingkan Semua Kelompok'}
                </span>
              </button>
            )}
          </div>

          {/* Tombol Download PNG Rekap Bulan Ini */}
          <button
            type="button"
            onClick={handleDownloadMonthlyPng}
            disabled={exportingType === 'monthly'}
            className="btn-primary !min-h-0 h-9 px-3.5 text-xs whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5 shrink-0" />
            <span>
              {exportingType === 'monthly'
                ? 'Menyiapkan PNG...'
                : `Unduh PNG Rekap ${formatYearMonthShortId(selectedMonth)}`}
            </span>
          </button>
        </div>

        {/* Info cakupan aktif */}
        <div
          className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t text-[11px]"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
        >
          <span>
            Menampilkan rekap <strong style={{ color: 'var(--text-primary)' }}>{formatYearMonthId(selectedMonth)}</strong> · Kategori{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{genderLabel}</strong> ·{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{kelompokLabel}</strong>
          </span>
          <span className="tabular-nums">
            {formatNumberId(availableMonths.length)} bulan tersedia dengan data aktif
          </span>
        </div>
      </section>

      {/* =====================================================================
          BAGIAN 1: DATA DAI
         ===================================================================== */}
      <section className="surface-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Users className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                1. Data {entityLabel}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Ringkasan jumlah {entityLabel.toLowerCase()}, status keaktifan, dan kepemilikan termin kafalah
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {canAccessSdm && (
              <button
                type="button"
                onClick={() => onNavigate('sdm')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
              >
                <span>Detail Data SDM</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
            {canAccessTanggungan && (
              <button
                type="button"
                onClick={() => onNavigate('tanggungan_kafalah')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
              >
                <span>Detail Termin &amp; Tanggungan</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
          {/* Jml Dai */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Jumlah {entityLabel}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(metrics.totalDai)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Orang
              </span>
            </div>
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Seluruh {entityLabel.toLowerCase()} terdaftar pada filter aktif
            </p>
          </div>

          {/* Jml Dai Aktif */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Jumlah {entityLabel} Aktif
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-black tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatNumberId(metrics.daiAktif)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Orang
              </span>
            </div>
            <p className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {formatPctLabel(metrics.daiAktif, metrics.totalDai)} aktif · {formatNumberId(metrics.daiNonaktif)} nonaktif / cuti / mutasi
            </p>
          </div>

          {/* Jml Dai Dikafalahi (Memiliki Termin) */}
          <div
            className="rounded-xl border p-4"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {entityLabel} Dikafalahi (Memiliki Termin)
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-black tabular-nums text-sky-700 dark:text-sky-400">
              {formatNumberId(metrics.daiPunyaTermin)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Orang
              </span>
            </div>
            <p className="mt-1 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {formatPctLabel(metrics.daiPunyaTermin, metrics.daiAktif)} dari {formatNumberId(metrics.daiAktif)} {entityLabel.toLowerCase()} aktif memiliki termin pada {formatYearMonthShortId(selectedMonth)}
            </p>
          </div>
        </div>
      </section>

      {/* =====================================================================
          BAGIAN 2: DAI DIKAFALAHI (SESUAI BULAN DIPILIH + TOGGLE RINCIAN TERMIN)
         ===================================================================== */}
      <section className="surface-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(2, 132, 199, 0.12)', color: '#0284c7' }}
            >
              <Wallet className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                2. {entityLabel} Dikafalahi — {formatYearMonthId(selectedMonth)}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {entityLabel} yang memiliki termin serta memiliki nominal kafalah pada bulan terpilih
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Checkbox / Toggle Tampilkan Rincian per Termin */}
            <label
              className="inline-flex items-center gap-2 h-8 px-3 rounded-lg border text-xs font-semibold cursor-pointer select-none transition-colors"
              style={{
                backgroundColor: showTerminBreakdown ? 'var(--accent-soft)' : 'var(--bg-surface)',
                borderColor: showTerminBreakdown ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: showTerminBreakdown ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
            >
              <input
                type="checkbox"
                checked={showTerminBreakdown}
                onChange={(e) => setShowTerminBreakdown(e.target.checked)}
                className="h-3.5 w-3.5 rounded accent-teal-700 cursor-pointer"
              />
              <ListChecks className="h-3.5 w-3.5 shrink-0" />
              <span>Tampilkan Rincian per Termin</span>
            </label>

            {canAccessKafalah && (
              <button
                type="button"
                onClick={() => onNavigate('kinerja_kafalah')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
              >
                <span>Lihat Detail Kafalah</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Jml Dai Memiliki Termin & Ada Nominal */}
          <div
            className="rounded-xl border p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              {entityLabel} Bertermin &amp; Ada Nominal ({formatYearMonthShortId(selectedMonth)})
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(metrics.daiDikafalahiBulanIni)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                dari {formatNumberId(metrics.daiPunyaTermin)} bertermin
              </span>
            </div>
            <p className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {metrics.daiFullDaerahCount > 0
                ? `Seluruhnya aktif bertermin & memiliki tagihan Lajnah DPP (+ ${formatNumberId(metrics.daiFullDaerahCount)} full ditanggung DPW/DPD)`
                : `Aktif bertermin dengan nominal tagihan Lajnah DPP pada ${formatYearMonthId(selectedMonth)}`}
            </p>
          </div>

          {/* Total Nominal Kafalah */}
          <div
            className="rounded-xl border p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                Total Nominal Kafalah (Tagihan Lajnah DPP)
              </span>
              {metrics.terminRows.length > 0 && (
                <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {formatNumberId(metrics.terminRows.length)} Termin
                </span>
              )}
            </div>
            <div className="mt-1.5 text-2xl sm:text-3xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatRupiah(metrics.totalKafalahDpp)}
            </div>
            <p className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
              {metrics.totalTanggunganDaerah > 0 ? (
                <>
                  Total Kafalah Bruto <strong>{formatRupiah(metrics.totalKafalahBruto)}</strong> · Tanggungan DPW/DPD{' '}
                  <strong>{formatRupiah(metrics.totalTanggunganDaerah)}</strong>
                </>
              ) : (
                <>Rata-rata {formatRupiah(metrics.daiDikafalahiBulanIni > 0 ? Math.round(metrics.totalKafalahDpp / metrics.daiDikafalahiBulanIni) : 0)} per {entityLabel.toLowerCase()}</>
              )}
            </p>
          </div>
        </div>

        {/* Rincian per Termin & Total (ketika toggle/centang aktif) */}
        {showTerminBreakdown && (
          <div
            className="rounded-xl border overflow-hidden"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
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
                    <th className="py-2.5 px-3.5 text-left">Termin Pencairan</th>
                    <th className="py-2.5 px-3 text-right">Jml {entityLabel}</th>
                    <th className="py-2.5 px-3 text-right">Total Kafalah (DPP)</th>
                    <th className="py-2.5 px-3 text-right">Sudah Disalurkan</th>
                    <th className="py-2.5 px-3 text-right">Belum Disalurkan</th>
                    <th className="py-2.5 px-3.5 text-right">Capaian</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {metrics.terminRows.length === 0 ? (
                    <tr>
                      <td
                        colSpan={6}
                        className="py-6 text-center text-xs"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Belum ada data termin dengan nominal kafalah pada {formatYearMonthId(selectedMonth)}.
                      </td>
                    </tr>
                  ) : (
                    metrics.terminRows.map((tr) => (
                      <tr key={tr.terminLabel} className="hover:opacity-95">
                        <td className="py-2.5 px-3.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                          {tr.terminLabel}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-semibold">
                          {formatNumberId(tr.daiCount)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {formatRupiah(tr.totalKafalahDpp)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(tr.disalurkan)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold text-amber-700 dark:text-amber-400">
                          {formatRupiah(tr.sisa)}
                        </td>
                        <td className="py-2.5 px-3.5 text-right tabular-nums font-bold" style={{ color: 'var(--accent-primary)' }}>
                          {formatPctLabel(tr.disalurkan, tr.totalKafalahDpp)}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
                {metrics.terminRows.length > 0 && (
                  <tfoot className="sticky bottom-0 z-20">
                    <tr className="font-extrabold">
                      <td className="py-2.5 px-3.5">TOTAL SELURUH TERMIN</td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatNumberId(metrics.terminRows.reduce((s, r) => s + r.daiCount, 0))}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums">
                        {formatRupiah(metrics.terminRows.reduce((s, r) => s + r.totalKafalahDpp, 0))}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(metrics.terminRows.reduce((s, r) => s + r.disalurkan, 0))}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums text-amber-700 dark:text-amber-400">
                        {formatRupiah(metrics.terminRows.reduce((s, r) => s + r.sisa, 0))}
                      </td>
                      <td className="py-2.5 px-3.5 text-right tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {formatPctLabel(
                          metrics.terminRows.reduce((s, r) => s + r.disalurkan, 0),
                          metrics.terminRows.reduce((s, r) => s + r.totalKafalahDpp, 0)
                        )}
                      </td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>
        )}
      </section>

      {/* =====================================================================
          BAGIAN 3: PENYALURAN KAFALAH DAI (TERPISAH LUNAS/SEBAGIAN & BELUM)
         ===================================================================== */}
      <section className="surface-card p-4 sm:p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'rgba(5, 150, 105, 0.12)', color: '#059669' }}
            >
              <Banknote className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                3. Penyaluran Kafalah {entityLabel} — {formatYearMonthId(selectedMonth)}
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Rincian penerima yang sudah disalurkan (lunas &amp; sebagian) serta yang belum tersalurkan
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onNavigate('penyaluran_kafalah')}
            className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
          >
            <span>Lihat Detail Penyaluran</span>
            <ArrowUpRight className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
          {/* Sudah Disalurkan (Lunas & Sebagian dipisah) */}
          <div
            className="rounded-xl border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Sudah Disalurkan
              </span>
              <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(sudahDisalurkanCount)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {entityLabel}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Lunas
                </div>
                <div className="text-base font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatNumberId(metrics.lunasCount)}
                </div>
              </div>
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Sebagian
                </div>
                <div className="text-base font-extrabold tabular-nums text-sky-700 dark:text-sky-400">
                  {formatNumberId(metrics.sebagianCount)}
                </div>
              </div>
            </div>
          </div>

          {/* Belum Disalurkan (Headline: Belum Sama Sekali agar Sudah + Belum === Dai Dikafalahi) */}
          <div
            className="rounded-xl border p-4 space-y-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                Belum Disalurkan
              </span>
              <Clock className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
            </div>
            <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(belumDisalurkanCount)}
              <span className="ml-1.5 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                {entityLabel}
              </span>
            </div>
            <div className="grid grid-cols-2 gap-2 pt-1">
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="text-[10px] font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                  Belum Sama Sekali
                </div>
                <div className="text-base font-extrabold tabular-nums text-rose-600 dark:text-rose-400">
                  {formatNumberId(metrics.belumSamaSekaliCount)}
                </div>
              </div>
              <div
                className="rounded-lg border px-2.5 py-2"
                style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                title="Sudah masuk hitungan Sudah Disalurkan (Sebagian), namun masih memiliki sisa tagihan"
              >
                <div className="text-[10px] font-semibold truncate" style={{ color: 'var(--text-muted)' }}>
                  Belum Lunas (Seb.)
                </div>
                <div className="text-base font-extrabold tabular-nums text-amber-700 dark:text-amber-400">
                  {formatNumberId(metrics.sebagianCount)}
                </div>
              </div>
            </div>
            {metrics.sebagianCount > 0 && (
              <p className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                Total masih ada sisa: <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(totalMasihAdaSisaCount)}</strong> ({formatNumberId(metrics.belumSamaSekaliCount)} belum + {formatNumberId(metrics.sebagianCount)} sebagian)
              </p>
            )}
          </div>

          {/* Total Nominal Disalurkan */}
          <div
            className="rounded-xl border p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--semantic-success-bg)',
              borderColor: 'var(--semantic-success-border)',
            }}
          >
            <div
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--semantic-success-text)' }}
            >
              Total Nominal Disalurkan
            </div>
            <div
              className="mt-2 text-2xl font-black tabular-nums"
              style={{ color: 'var(--semantic-success-text)' }}
            >
              {formatRupiah(metrics.totalDisalurkan)}
            </div>
            <p className="mt-2 text-[11px] font-semibold tabular-nums" style={{ color: 'var(--semantic-success-text)' }}>
              {formatPctLabel(metrics.totalDisalurkan, metrics.totalKafalahDpp)} dari tagihan Lajnah bulan ini
            </p>
          </div>

          {/* Total Nominal Belum Disalurkan */}
          <div
            className="rounded-xl border p-4 flex flex-col justify-between"
            style={{
              backgroundColor: 'var(--semantic-warning-bg)',
              borderColor: 'var(--semantic-warning-border)',
            }}
          >
            <div
              className="text-[11px] font-bold uppercase tracking-wider"
              style={{ color: 'var(--semantic-warning-text)' }}
            >
              Total Nominal Belum Disalurkan
            </div>
            <div
              className="mt-2 text-2xl font-black tabular-nums"
              style={{ color: 'var(--semantic-warning-text)' }}
            >
              {formatRupiah(metrics.totalBelumDisalurkan)}
            </div>
            <p className="mt-2 text-[11px] font-semibold tabular-nums" style={{ color: 'var(--semantic-warning-text)' }}>
              {formatPctLabel(metrics.totalBelumDisalurkan, metrics.totalKafalahDpp)} sisa tagihan yang perlu disalurkan
            </p>
          </div>
        </div>

        {/* Progres Bar Penyaluran */}
        <div
          className="rounded-xl border px-3.5 py-2.5 space-y-1.5"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
              Progres Penyaluran {formatYearMonthId(selectedMonth)}
            </span>
            <span className="font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
              {pctDisalurkanNum.toFixed(1).replace('.', ',')}% Tersalurkan
            </span>
          </div>
          <div className="h-2.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${pctDisalurkanNum}%`,
                backgroundColor: 'var(--semantic-success-solid)',
              }}
            />
          </div>
          <div
            className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            <span>
              Sinkronisasi penerima:{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(sudahDisalurkanCount)}</strong> sudah disalurkan ({formatNumberId(metrics.lunasCount)} lunas + {formatNumberId(metrics.sebagianCount)} sebagian) +{' '}
              <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(belumDisalurkanCount)}</strong> belum disalurkan ={' '}
              <strong style={{ color: 'var(--accent-primary)' }}>{formatNumberId(metrics.daiDikafalahiBulanIni)} {entityLabel}</strong>
            </span>
            {metrics.totalLebihDisalurkan > 0 && (
              <span className="font-semibold text-amber-700 dark:text-amber-400">
                Lebih bayar: {formatRupiah(metrics.totalLebihDisalurkan)}
              </span>
            )}
          </div>
          {metrics.outsideCohortDisbursementCount > 0 && (
            <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Catatan: terdapat {formatNumberId(metrics.outsideCohortDisbursementCount)} {entityLabel.toLowerCase()} di luar daftar aktif bertermin yang memiliki catatan penyaluran ({formatRupiah(metrics.outsideCohortDisbursementRp)}).
            </p>
          )}
        </div>
      </section>

      {/* =====================================================================
          BAGIAN OPSIONAL: PERBANDINGAN SELURUH KELOMPOK + TOTAL
         ===================================================================== */}
      {showCompareAllKelompok && (
        <section className="surface-card p-4 sm:p-5 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2.5">
              <span
                className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
                style={{ backgroundColor: 'rgba(124, 58, 237, 0.12)', color: '#7c3aed' }}
              >
                <GitCompare className="h-4 w-4" />
              </span>
              <div>
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Perbandingan Seluruh Kelompok — {formatYearMonthId(selectedMonth)}
                </h2>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Bandingkan capaian setiap kelompok berdampingan beserta total keseluruhan ({genderLabel})
                </p>
              </div>
            </div>

            {selectedKelompokId !== 'ALL' && (
              <button
                type="button"
                onClick={() => setSelectedKelompokId('ALL')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
              >
                Tampilkan Semua Kelompok di Kartu Utama
              </button>
            )}
          </div>

          <div
            className="rounded-xl border overflow-hidden"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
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
                    <th className="py-2.5 px-3.5 text-left sticky left-0 z-30">Kelompok</th>
                    <th className="py-2.5 px-2.5 text-right">Jml {entityLabel}</th>
                    <th className="py-2.5 px-2.5 text-right">Aktif</th>
                    <th className="py-2.5 px-2.5 text-right">Dikafalahi</th>
                    <th className="py-2.5 px-2.5 text-right">Mengisi Laporan</th>
                    <th className="py-2.5 px-2.5 text-right">Total Kafalah</th>
                    <th className="py-2.5 px-2.5 text-right">Lunas / Seb / Blm</th>
                    <th className="py-2.5 px-2.5 text-right">Disalurkan</th>
                    <th className="py-2.5 px-2.5 text-right">Sisa</th>
                    <th className="py-2.5 px-3 text-right">Capaian</th>
                    <th className="py-2.5 px-3 text-center">Fokus</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {allKelompokComparison.rows.map((kr) => {
                    const isFocused = selectedKelompokId === kr.id;
                    return (
                      <tr
                        key={kr.id}
                        style={{
                          backgroundColor: isFocused ? 'var(--accent-soft)' : undefined,
                        }}
                      >
                        <td
                          className="py-2.5 px-3.5 sticky left-0 z-10 sticky-cell-zebra border-r"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                            {kr.namaKelompok}
                          </div>
                          {kr.pjNama && kr.pjNama !== '—' && (
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              PJ: {kr.pjNama}
                            </div>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                          {formatNumberId(kr.totalDai)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400 font-semibold">
                          {formatNumberId(kr.daiAktif)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums font-semibold">
                          {formatNumberId(kr.daiPunyaTermin)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums text-sky-700 dark:text-sky-400 font-bold">
                          {formatNumberId(kr.daiDikafalahiBulanIni)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums font-extrabold">
                          {formatRupiah(kr.totalKafalahDpp)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums whitespace-nowrap">
                          <span className="text-emerald-700 dark:text-emerald-400 font-bold">{kr.lunasCount}</span>
                          {' / '}
                          <span className="text-sky-700 dark:text-sky-400 font-bold">{kr.sebagianCount}</span>
                          {' / '}
                          <span className="text-rose-600 dark:text-rose-400 font-bold">{kr.belumSamaSekaliCount}</span>
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                          {formatRupiah(kr.totalDisalurkan)}
                        </td>
                        <td className="py-2.5 px-2.5 text-right tabular-nums font-bold text-amber-700 dark:text-amber-400">
                          {formatRupiah(kr.totalBelumDisalurkan)}
                        </td>
                        <td className="py-2.5 px-3 text-right tabular-nums font-bold" style={{ color: 'var(--accent-primary)' }}>
                          {formatPctLabel(kr.totalDisalurkan, kr.totalKafalahDpp)}
                        </td>
                        <td className="py-2.5 px-3 text-center">
                          {kr.id !== '__UNASSIGNED__' ? (
                            <button
                              type="button"
                              onClick={() =>
                                setSelectedKelompokId(isFocused ? 'ALL' : kr.id)
                              }
                              className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                              style={{
                                backgroundColor: isFocused
                                  ? 'var(--accent-primary)'
                                  : 'var(--bg-surface)',
                                borderColor: isFocused
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-subtle)',
                                color: isFocused
                                  ? 'var(--accent-on-primary, #ffffff)'
                                  : 'var(--text-primary)',
                              }}
                            >
                              {isFocused ? 'Aktif' : 'Pilih'}
                            </button>
                          ) : (
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              —
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
                {allKelompokComparison.grandTotal && (
                  <tfoot className="sticky bottom-0 z-20">
                    <tr className="font-extrabold">
                      <td
                        className="py-3 px-3.5 whitespace-nowrap sticky left-0 z-30 border-r"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        TOTAL SELURUH KELOMPOK
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums">
                        {formatNumberId(allKelompokComparison.grandTotal.totalDai)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatNumberId(allKelompokComparison.grandTotal.daiAktif)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums">
                        {formatNumberId(allKelompokComparison.grandTotal.daiPunyaTermin)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-sky-700 dark:text-sky-400">
                        {formatNumberId(allKelompokComparison.grandTotal.daiDikafalahiBulanIni)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums">
                        {formatRupiah(allKelompokComparison.grandTotal.totalKafalahDpp)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums whitespace-nowrap">
                        {allKelompokComparison.grandTotal.lunasCount} / {allKelompokComparison.grandTotal.sebagianCount} / {allKelompokComparison.grandTotal.belumSamaSekaliCount}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(allKelompokComparison.grandTotal.totalDisalurkan)}
                      </td>
                      <td className="py-3 px-2.5 text-right tabular-nums text-amber-700 dark:text-amber-400">
                        {formatRupiah(allKelompokComparison.grandTotal.totalBelumDisalurkan)}
                      </td>
                      <td className="py-3 px-3 text-right tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        {formatPctLabel(
                          allKelompokComparison.grandTotal.totalDisalurkan,
                          allKelompokComparison.grandTotal.totalKafalahDpp
                        )}
                      </td>
                      <td className="py-3 px-3" />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {allKelompokComparison.hasMultiGroupMember && (
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Catatan: Baris Total Seluruh Kelompok menghitung setiap {entityLabel.toLowerCase()} secara unik agar tidak terjadi penghitungan ganda apabila ada anggota yang terdaftar di lebih dari satu kelompok.
            </p>
          )}
        </section>
      )}

      {/* =====================================================================
          BAGIAN 4: REKAP PERBANDINGAN PER BULAN (PILIH DARI BULAN — SAMPAI BULAN)
         ===================================================================== */}
      <section className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <span
              className="h-8 w-8 rounded-xl flex items-center justify-center shrink-0"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <BarChart3 className="h-4 w-4" />
            </span>
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                4. Rekap Perbandingan Per Bulan
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Perbandingan jumlah {entityLabel.toLowerCase()} dikafalahi, total kafalah, sudah disalurkan, dan sisa tiap bulan
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Rentang Dari Bulan s/d Sampai Bulan */}
            <div
              className="inline-flex flex-wrap items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                Dari
              </span>
              <select
                aria-label="Dari bulan"
                value={rangeFromYm}
                onChange={(e) => setRangeFromYm(e.target.value)}
                className="bg-transparent font-bold focus:outline-none cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                {availableMonthsAsc.map((ym) => (
                  <option
                    key={ym}
                    value={ym}
                    style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}
                  >
                    {formatYearMonthId(ym)}
                  </option>
                ))}
              </select>
              <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                s/d
              </span>
              <select
                aria-label="Sampai bulan"
                value={rangeToYm}
                onChange={(e) => setRangeToYm(e.target.value)}
                className="bg-transparent font-bold focus:outline-none cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                {availableMonthsAsc.map((ym) => (
                  <option
                    key={ym}
                    value={ym}
                    style={{ backgroundColor: 'var(--bg-popover)', color: 'var(--text-primary)' }}
                  >
                    {formatYearMonthId(ym)}
                  </option>
                ))}
              </select>
            </div>

            {canAccessKafalah && (
              <button
                type="button"
                onClick={() => onNavigate('kinerja_kafalah')}
                className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
              >
                <span>Detail Kafalah</span>
                <ArrowUpRight className="h-3.5 w-3.5" />
              </button>
            )}
            <button
              type="button"
              onClick={() => onNavigate('penyaluran_kafalah')}
              className="btn-secondary !min-h-0 h-8 px-2.5 text-[11px]"
            >
              <span>Detail Penyaluran</span>
              <ArrowUpRight className="h-3.5 w-3.5" />
            </button>

            <button
              type="button"
              onClick={handleDownloadRangePng}
              disabled={multiMonthRows.length === 0 || exportingType === 'range'}
              className="btn-primary !min-h-0 h-8 px-3 text-[11px] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5 shrink-0" />
              <span>
                {exportingType === 'range' ? 'Menyiapkan PNG...' : 'Unduh PNG Perbandingan'}
              </span>
            </button>
          </div>
        </div>

        {/* Ringkasan Akumulasi Rentang */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Rata² {entityLabel} Dikafalahi
            </div>
            <div className="mt-1 text-xl font-black tabular-nums text-sky-700 dark:text-sky-400">
              {formatNumberId(multiMonthTotals.avgDai)}{' '}
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                / bln
              </span>
            </div>
          </div>

          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Akumulasi Total Kafalah
            </div>
            <div className="mt-1 text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatRupiah(multiMonthTotals.sumKafalah)}
            </div>
          </div>

          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Akumulasi Disalurkan
            </div>
            <div className="mt-1 text-xl font-black tabular-nums text-emerald-700 dark:text-emerald-400">
              {formatRupiah(multiMonthTotals.sumDisalurkan)}
            </div>
          </div>

          <div
            className="rounded-xl border p-3"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
              Akumulasi Sisa Tagihan
            </div>
            <div className="mt-1 text-xl font-black tabular-nums text-amber-700 dark:text-amber-400">
              {formatRupiah(multiMonthTotals.sumSisa)}
            </div>
          </div>
        </div>

        {/* Grafik Perbandingan Antar Bulan */}
        {multiMonthRows.length > 0 && (
          <div
            className="rounded-xl border p-3.5"
            style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={multiMonthRows} margin={{ top: 8, right: 12, left: 4, bottom: 4 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" />
                  <XAxis
                    dataKey="shortLabel"
                    tick={{ fontSize: 11, fill: 'var(--text-secondary)' }}
                  />
                  <YAxis
                    yAxisId="rp"
                    tickFormatter={(v) => formatCompactAxisRp(Number(v) || 0)}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    width={54}
                  />
                  <YAxis
                    yAxisId="count"
                    orientation="right"
                    allowDecimals={false}
                    tick={{ fontSize: 11, fill: 'var(--text-muted)' }}
                    width={42}
                  />
                  <Tooltip
                    formatter={(value, name) => {
                      const num = Number(value) || 0;
                      const label = String(name ?? '');
                      if (label.includes('Dikafalahi')) {
                        return [`${formatNumberId(num)} Orang`, label];
                      }
                      return [formatRupiah(num), label];
                    }}
                    contentStyle={{
                      backgroundColor: 'var(--bg-popover)',
                      borderColor: 'var(--border-subtle)',
                      borderRadius: '10px',
                      fontSize: '12px',
                      color: 'var(--text-primary)',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '11px' }} />
                  <Bar
                    yAxisId="rp"
                    dataKey="totalKafalahDpp"
                    name="Total Kafalah (DPP)"
                    fill="#0284c7"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    yAxisId="rp"
                    dataKey="totalDisalurkan"
                    name="Sudah Disalurkan"
                    fill="#059669"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                  <Bar
                    yAxisId="rp"
                    dataKey="totalBelumDisalurkan"
                    name="Sisa Belum Disalurkan"
                    fill="#f59e0b"
                    radius={[5, 5, 0, 0]}
                    maxBarSize={28}
                  />
                  <Line
                    yAxisId="count"
                    type="monotone"
                    dataKey="daiDikafalahi"
                    name={`Jml ${entityLabel} Dikafalahi`}
                    stroke="#7c3aed"
                    strokeWidth={2.5}
                    dot={{ r: 4, fill: '#7c3aed' }}
                  />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {/* Tabel Rekap Per Bulan */}
        <div
          className="rounded-xl border overflow-hidden"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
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
                  <th className="py-2.5 px-3.5 text-left">Bulan</th>
                  <th className="py-2.5 px-3 text-right">{entityLabel} Dikafalahi</th>
                  <th className="py-2.5 px-3 text-right">Total Kafalah (DPP)</th>
                  <th className="py-2.5 px-3 text-right">Sudah Disalurkan</th>
                  <th className="py-2.5 px-3 text-right">Sisa Belum Disalurkan</th>
                  <th className="py-2.5 px-3 text-right">Lunas / Seb / Blm</th>
                  <th className="py-2.5 px-3 text-right">Capaian</th>
                  <th className="py-2.5 px-3 text-center">Pilih</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {multiMonthRows.map((row) => {
                  const isCurrentSelected = row.ym === selectedMonth;
                  return (
                    <tr
                      key={row.ym}
                      style={{
                        backgroundColor: isCurrentSelected ? 'var(--accent-soft)' : undefined,
                      }}
                    >
                      <td className="py-2.5 px-3.5 font-bold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                        {row.label}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-sky-700 dark:text-sky-400">
                        {formatNumberId(row.daiDikafalahi)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {formatRupiah(row.totalKafalahDpp)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-400">
                        {formatRupiah(row.totalDisalurkan)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold text-amber-700 dark:text-amber-400">
                        {formatRupiah(row.totalBelumDisalurkan)}
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums whitespace-nowrap">
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">{row.lunasCount}</span>
                        {' / '}
                        <span className="text-sky-700 dark:text-sky-400 font-bold">{row.sebagianCount}</span>
                        {' / '}
                        <span className="text-rose-600 dark:text-rose-400 font-bold">{row.belumSamaSekaliCount}</span>
                      </td>
                      <td className="py-2.5 px-3 text-right tabular-nums font-bold" style={{ color: 'var(--accent-primary)' }}>
                        {formatPctLabel(row.totalDisalurkan, row.totalKafalahDpp)}
                      </td>
                      <td className="py-2.5 px-3 text-center">
                        <button
                          type="button"
                          onClick={() => setSelectedMonth(row.ym)}
                          className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                          style={{
                            backgroundColor: isCurrentSelected
                              ? 'var(--accent-primary)'
                              : 'var(--bg-surface)',
                            borderColor: isCurrentSelected
                              ? 'var(--accent-primary)'
                              : 'var(--border-subtle)',
                            color: isCurrentSelected
                              ? 'var(--accent-on-primary, #ffffff)'
                              : 'var(--text-primary)',
                          }}
                        >
                          {isCurrentSelected ? 'Aktif' : 'Lihat'}
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {multiMonthRows.length > 0 && (
                <tfoot className="sticky bottom-0 z-20">
                  <tr className="font-extrabold">
                    <td className="py-2.5 px-3.5 whitespace-nowrap">
                      TOTAL ({multiMonthTotals.count} BULAN)
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-sky-700 dark:text-sky-400">
                      Rata² {formatNumberId(multiMonthTotals.avgDai)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums">
                      {formatRupiah(multiMonthTotals.sumKafalah)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-emerald-700 dark:text-emerald-400">
                      {formatRupiah(multiMonthTotals.sumDisalurkan)}
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums text-amber-700 dark:text-amber-400">
                      {formatRupiah(multiMonthTotals.sumSisa)}
                    </td>
                    <td className="py-2.5 px-3 text-right text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Rata² {formatRupiah(multiMonthTotals.avgKafalah)}/bln
                    </td>
                    <td className="py-2.5 px-3 text-right tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                      {formatPctLabel(multiMonthTotals.sumDisalurkan, multiMonthTotals.sumKafalah)}
                    </td>
                    <td className="py-2.5 px-3" />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        </div>
      </section>
    </div>
  );
};
