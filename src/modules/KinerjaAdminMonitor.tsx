import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Building2,
  Calendar,
  CheckCircle2,
  Clock,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileSpreadsheet,
  FileText,
  Handshake,
  ListChecks,
  Megaphone,
  MessageCircle,
  RefreshCw,
  Star,
  Table2,
  User,
  Users,
} from 'lucide-react';
import {
  SortIndicatorIcon,
  TablePagination,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { SmartLoader } from '../components/SmartLoader';
import type {
  AuthRole,
  KinerjaReportRecord,
  KinerjaVerifikasiRecord,
  UserAccount,
} from '../types/sapadai';
import {
  buildPimpinanWaMessage,
  buildPimpinanWaUrl,
  exportKinerjaToCsv,
  formatIndoDateTimeShort,
  formatPenempatanLabel,
  getCanonicalDaiName,
  isActiveDaiStatus,
  resolveDaiMonthVerificationStatus,
  splitPhotoUrls,
} from '../utils/kinerjaHelpers';
import { renderVerifikasiStatusBadge } from './KinerjaVerifikasiModule';
import { exportRowsToExcel, exportRowsToPdf } from '../utils/exportTableHelper';
import { formatNumberId } from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';

export type AdminMonitorTab = 'keseluruhan' | 'per_orang';

interface KinerjaAdminMonitorProps {
  role: AuthRole;
  reports: KinerjaReportRecord[];
  verifikasiList?: KinerjaVerifikasiRecord[];
  scopedUsers: UserAccount[];
  months: string[];
  isLoading: boolean;
  activeTab?: AdminMonitorTab;
  onChangeTab?: (tab: AdminMonitorTab) => void;
  hideInternalTabs?: boolean;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

function toNum(v: number | string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function splitLines(text?: string): string[] {
  const clean = String(text || '').trim();
  if (!clean || clean === '-') return [];
  return clean
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l !== '' && l !== '-');
}

export const KinerjaAdminMonitor: React.FC<KinerjaAdminMonitorProps> = ({
  role,
  reports,
  verifikasiList = [],
  scopedUsers,
  months,
  isLoading,
  activeTab: controlledTab,
  onChangeTab,
  hideInternalTabs = false,
  onRefresh,
  onToast,
}) => {
  const [internalTab, setInternalTab] = useState<AdminMonitorTab>('keseluruhan');
  const activeTab = controlledTab ?? internalTab;
  const setActiveTab = (tab: AdminMonitorTab) => {
    if (onChangeTab) onChangeTab(tab);
    else setInternalTab(tab);
  };

  // Filters
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [personFilter, setPersonFilter] = useState<'all' | 'reported' | 'unreported'>('all');

  // Per-orang selection
  const [selectedDaiId, setSelectedDaiId] = useState<string>('');
  const [selectedPersonMonth, setSelectedPersonMonth] = useState<string>('');

  const userMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    scopedUsers.forEach((u) => {
      map.set(u.id.toUpperCase(), u);
    });
    return map;
  }, [scopedUsers]);

  // All available months (union of init months and report months)
  const availableMonths = useMemo(() => {
    const set = new Set<string>();
    months.forEach((m) => {
      if (m && m.trim()) set.add(m.trim());
    });
    reports.forEach((r) => {
      if (r.bulan_laporan && r.bulan_laporan.trim()) set.add(r.bulan_laporan.trim());
    });
    return Array.from(set);
  }, [months, reports]);

  const [tableSort, setTableSort] = useState<{ key: string; dir: SortDirection } | null>(null);
  const toggleTableSort = (key: string, defaultDir: SortDirection = 'desc') => {
    setTableSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: defaultDir }
    );
  };

  // Filtered reports for Keseluruhan table
  const filteredReports = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = reports.filter((r) => {
      if (selectedMonth !== 'ALL' && r.bulan_laporan !== selectedMonth) return false;
      const u = userMap.get(String(r.id_pengguna || '').toUpperCase());
      const isAktif = u ? isActiveDaiStatus(u.statusKeaktifan) : true;
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      if (!q) return true;
      const penempatan = formatPenempatanLabel(u).toLowerCase();
      return (
        String(r.nama_dai || '').toLowerCase().includes(q) ||
        String(r.id_pengguna || '').toLowerCase().includes(q) ||
        String(r.amanah || '').toLowerCase().includes(q) ||
        String(r.bulan_laporan || '').toLowerCase().includes(q) ||
        String(r.nama_pimpinan || '').toLowerCase().includes(q) ||
        String(r.tantangan_kategori || '').toLowerCase().includes(q) ||
        String(r.tantangan_judul || '').toLowerCase().includes(q) ||
        String(r.kisah_kategori || '').toLowerCase().includes(q) ||
        String(r.kisah_judul || '').toLowerCase().includes(q) ||
        penempatan.includes(q)
      );
    });
    if (!tableSort) return list;
    const { key, dir } = tableSort;
    return [...list].sort((a, b) => {
      const valOf = (rec: KinerjaReportRecord): string | number | null => {
        const u = userMap.get(String(rec.id_pengguna || '').toUpperCase());
        const verif = resolveDaiMonthVerificationStatus(rec.id_pengguna, rec.bulan_laporan, rec, verifikasiList);
        switch (key) {
          case 'nama': return getCanonicalDaiName(u, rec.nama_dai);
          case 'id': return rec.id_pengguna || null;
          case 'bulan': return rec.bulan_laporan || null;
          case 'status': return verif.status || null;
          case 'amanah': return rec.amanah || null;
          case 'persetujuan': return splitPhotoUrls(rec.upload_persetujuan).length;
          case 'a1': return toNum(rec.a1_jml);
          case 'a2': return toNum(rec.a2_jml);
          case 'a3': return toNum(rec.a3_jml);
          case 'a4': return toNum(rec.a4_jml);
          case 'a5': return toNum(rec.a5_jml);
          case 'jam': return toNum(rec.waktu_berkantor_jam);
          case 'sharing': return toNum(rec.sharing_dai_jml);
          case 'ht': return toNum(rec.c1_aktif);
          case 'dirosa': return toNum(rec.c2_dirosa_aktif);
          case 'tahsin': return toNum(rec.c2_tahsin_aktif);
          case 'total_hq': return toNum(rec.c2_total_aktif);
          case 'khotbah': return toNum(rec.khotbah_jumat);
          case 'taklim': return toNum(rec.taklim_tablig);
          case 'sila_int': return toNum(rec.silaturahmi_internal_jml);
          case 'sila_eks': return toNum(rec.silaturahmi_eksternal_jml);
          case 'absen': return toNum(rec.ketidakhadiran_tarbiyah);
          case 'marhalah': return `${rec.marhalah || ''} ${rec.nama_murabbi || ''}`.trim() || null;
          case 'pimpinan': return rec.nama_pimpinan || null;
          case 'waktu_masuk': return rec.timestamp || null;
          case 'waktu_verif': return verif.latestVerif?.timestamp || null;
          default: return null;
        }
      };
      const primary = compareSortValues(valOf(a), valOf(b), dir);
      if (primary !== 0) return primary;
      return String(a.nama_dai || '').localeCompare(String(b.nama_dai || ''), 'id');
    });
  }, [reports, selectedMonth, statusKeaktifanFilter, searchQuery, userMap, tableSort, verifikasiList]);

  // Flexible pagination (default 20 baris per halaman)
  const reportPagination = useTablePagination(filteredReports, {
    defaultPageSize: 20,
    resetDeps: [selectedMonth, statusKeaktifanFilter, searchQuery, tableSort?.key || '', tableSort?.dir || ''],
  });
  const paginatedReports = reportPagination.paginatedItems;

  // Aggregate KPI stats for filtered reports
  const kpi = useMemo(() => {
    const uniqueReporters = new Set<string>();
    let totalKarya = 0;
    let totalHt = 0;
    let totalHtPeserta = 0;
    let totalHq = 0;
    let totalHqPeserta = 0;
    let totalJam = 0;
    let totalKhotbah = 0;
    let totalTaklim = 0;

    filteredReports.forEach((r) => {
      uniqueReporters.add(String(r.id_pengguna || '').toUpperCase());
      totalKarya +=
        toNum(r.a1_jml) +
        toNum(r.a2_jml) +
        toNum(r.a3_jml) +
        toNum(r.a4_jml) +
        toNum(r.a5_jml);
      totalHt += toNum(r.c1_halaqah);
      totalHtPeserta += toNum(r.c1_peserta);
      totalHq += toNum(r.c2_total_halaqah);
      totalHqPeserta += toNum(r.c2_total_peserta);
      totalJam += toNum(r.waktu_berkantor_jam);
      totalKhotbah += toNum(r.khotbah_jumat);
      totalTaklim += toNum(r.taklim_tablig);
    });

    const avgJam =
      filteredReports.length > 0 ? Math.round((totalJam / filteredReports.length) * 10) / 10 : 0;

    const scopedDaiPool = scopedUsers.filter((u) => {
      const isDai = u.role === 'dai' || u.role === 'daiyah';
      if (!isDai) return false;
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      return true;
    });

    return {
      totalReports: filteredReports.length,
      uniqueReporters: uniqueReporters.size,
      totalScopedDai: scopedDaiPool.length || scopedUsers.length,
      totalKarya,
      totalHt,
      totalHtPeserta,
      totalHq,
      totalHqPeserta,
      avgJam,
      totalKhotbah,
      totalTaklim,
    };
  }, [filteredReports, scopedUsers, statusKeaktifanFilter]);

  // Directory of people for Tab Per Orang (merge scopedUsers + any extra reporter IDs)
  const personDirectory = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        nama: string;
        penempatan: string;
        gender: string;
        user?: UserAccount;
        reports: KinerjaReportRecord[];
      }
    >();

    scopedUsers.forEach((u) => {
      // Only include dai/daiyah or users who have submitted reports
      const key = u.id.toUpperCase();
      if (u.role === 'dai' || u.role === 'daiyah' || role === 'super_admin') {
        map.set(key, {
          id: u.id,
          nama: u.namaLengkap,
          penempatan: formatPenempatanLabel(u),
          gender: u.gender,
          user: u,
          reports: [],
        });
      }
    });

    reports.forEach((r) => {
      const key = String(r.id_pengguna || '').toUpperCase();
      if (!key) return;
      const existing = map.get(key);
      if (existing) {
        existing.reports.push(r);
      } else {
        const u = userMap.get(key);
        map.set(key, {
          id: r.id_pengguna,
          nama: r.nama_dai || u?.namaLengkap || r.id_pengguna,
          penempatan: formatPenempatanLabel(u),
          gender: r.gender || u?.gender || 'L',
          user: u,
          reports: [r],
        });
      }
    });

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((entry) => {
        const isAktif = entry.user ? isActiveDaiStatus(entry.user.statusKeaktifan) : true;
        if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
        if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
        const hasInSelectedMonth =
          selectedMonth === 'ALL'
            ? entry.reports.length > 0
            : entry.reports.some((r) => r.bulan_laporan === selectedMonth);

        if (personFilter === 'reported' && !hasInSelectedMonth) return false;
        if (personFilter === 'unreported' && hasInSelectedMonth) return false;
        if (!q) return true;
        return (
          entry.nama.toLowerCase().includes(q) ||
          entry.id.toLowerCase().includes(q) ||
          entry.penempatan.toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        // Put people with reports first, then alphabetical
        if (b.reports.length !== a.reports.length) return b.reports.length - a.reports.length;
        return a.nama.localeCompare(b.nama, 'id');
      });
  }, [scopedUsers, reports, userMap, statusKeaktifanFilter, searchQuery, selectedMonth, personFilter, role]);

  const activePerson = useMemo(() => {
    if (personDirectory.length === 0) return null;
    if (selectedDaiId) {
      const found = personDirectory.find(
        (p) => p.id.toUpperCase() === selectedDaiId.toUpperCase()
      );
      if (found) return found;
    }
    return personDirectory[0];
  }, [personDirectory, selectedDaiId]);

  const activePersonReports = useMemo(() => {
    if (!activePerson) return [];
    if (selectedMonth !== 'ALL') {
      const exact = activePerson.reports.filter((r) => r.bulan_laporan === selectedMonth);
      if (exact.length > 0) return exact;
    }
    return activePerson.reports;
  }, [activePerson, selectedMonth]);

  const activeRecord: KinerjaReportRecord | null = useMemo(() => {
    if (activePersonReports.length === 0) return null;
    if (selectedPersonMonth) {
      const match = activePersonReports.find((r) => r.bulan_laporan === selectedPersonMonth);
      if (match) return match;
    }
    return activePersonReports[0];
  }, [activePersonReports, selectedPersonMonth]);

  const handleJumpToPerson = (rec: KinerjaReportRecord) => {
    setSelectedDaiId(rec.id_pengguna);
    setSelectedPersonMonth(rec.bulan_laporan);
    setActiveTab('per_orang');
  };

  const handleExportCsv = () => {
    if (filteredReports.length === 0) {
      onToast('Tidak ada data laporan kinerja untuk diekspor.');
      return;
    }
    const suffix = selectedMonth === 'ALL' ? 'Semua_Bulan' : selectedMonth.replace(/\s+/g, '_');
    exportKinerjaToCsv(filteredReports, `Laporan_Kinerja_SAPADAI_${suffix}.csv`);
    onToast(`Berhasil mengekspor ${filteredReports.length} data laporan kinerja ke CSV.`);
  };

  const handleExportExcel = () => {
    if (filteredReports.length === 0) {
      onToast('Tidak ada data laporan kinerja untuk diekspor.');
      return;
    }
    const suffix = selectedMonth === 'ALL' ? 'Semua_Bulan' : selectedMonth.replace(/\s+/g, '_');
    const headers = [
      'No',
      'Bulan Laporan',
      'ID Dai',
      'Nama Dai',
      'Penempatan',
      'Amanah',
      'Status Verifikasi',
      'Waktu Berkantor (Jam)',
      'Sharing Dai',
      'C1 Halaqah',
      'C1 Peserta',
      'C1 Aktif',
      'C2 Dirosa Halaqah',
      'C2 Dirosa Peserta',
      'C2 Tahsin Halaqah',
      'C2 Tahsin Peserta',
      'C2 Total Halaqah',
      'C2 Total Peserta',
      'Khotbah Jumat',
      'Taklim & Tablig',
      'Silaturahmi Internal',
      'Silaturahmi Eksternal',
      'A1',
      'A2',
      'A3',
      'A4',
      'A5',
      'Marhalah',
      'Nama Murabbi',
      'Ketidakhadiran Tarbiyah',
      'Nama Pimpinan',
      'Jabatan Pimpinan',
      'Tanggal Kirim',
    ];
    const rows = filteredReports.map((r, i) => {
      const u = userMap.get(String(r.id_pengguna || '').toUpperCase());
      const ver = resolveDaiMonthVerificationStatus(r.id_pengguna, r.bulan_laporan, r, verifikasiList);
      return [
        i + 1,
        r.bulan_laporan,
        r.id_pengguna,
        u ? getCanonicalDaiName(u) : r.nama_dai,
        formatPenempatanLabel(u),
        r.amanah || '-',
        ver.status || 'Menunggu',
        toNum(r.waktu_berkantor_jam),
        toNum(r.sharing_dai_jml),
        toNum(r.c1_halaqah),
        toNum(r.c1_peserta),
        toNum(r.c1_aktif),
        toNum(r.c2_dirosa_halaqah),
        toNum(r.c2_dirosa_peserta),
        toNum(r.c2_tahsin_halaqah),
        toNum(r.c2_tahsin_peserta),
        toNum(r.c2_total_halaqah),
        toNum(r.c2_total_peserta),
        toNum(r.khotbah_jumat),
        toNum(r.taklim_tablig),
        toNum(r.silaturahmi_internal_jml),
        toNum(r.silaturahmi_eksternal_jml),
        toNum(r.a1_jml),
        toNum(r.a2_jml),
        toNum(r.a3_jml),
        toNum(r.a4_jml),
        toNum(r.a5_jml),
        r.marhalah || '-',
        r.nama_murabbi || '-',
        toNum(r.ketidakhadiran_tarbiyah),
        r.nama_pimpinan || '-',
        r.jabatan_pimpinan || '-',
        formatIndoDateTimeShort(r.timestamp),
      ];
    });
    exportRowsToExcel({
      filename: `Laporan_Kinerja_SAPADAI_${suffix}.xlsx`,
      sheetName: 'Laporan_Kinerja',
      headers,
      rows,
    });
    onToast(`Berhasil mengekspor ${filteredReports.length} data laporan kinerja ke Excel (.xlsx).`);
  };

  const handleExportPdf = () => {
    if (filteredReports.length === 0) {
      onToast('Tidak ada data laporan kinerja untuk dicetak ke PDF.');
      return;
    }
    const periodeText = selectedMonth === 'ALL' ? 'Semua Periode Bulan' : `Periode ${selectedMonth}`;
    const headers = [
      'No',
      'Bulan',
      'Nama Dai / ID',
      'Penempatan',
      'Status',
      'Kantor (Jam)',
      'Halaqah C1 (H/P/A)',
      'Al-Quran C2 (H/P)',
      'Khotbah / Taklim',
      'Silaturahmi (Int/Eks)',
      'Karya A1-A5',
    ];
    const rows = filteredReports.map((r, i) => {
      const u = userMap.get(String(r.id_pengguna || '').toUpperCase());
      const ver = resolveDaiMonthVerificationStatus(r.id_pengguna, r.bulan_laporan, r, verifikasiList);
      const karyaTotal =
        toNum(r.a1_jml) + toNum(r.a2_jml) + toNum(r.a3_jml) + toNum(r.a4_jml) + toNum(r.a5_jml);
      return [
        i + 1,
        r.bulan_laporan,
        `${u ? getCanonicalDaiName(u) : r.nama_dai}\n(${r.id_pengguna})`,
        formatPenempatanLabel(u),
        ver.status || 'Menunggu',
        `${toNum(r.waktu_berkantor_jam)} jam`,
        `${toNum(r.c1_halaqah)} / ${toNum(r.c1_peserta)} / ${toNum(r.c1_aktif)}`,
        `${toNum(r.c2_total_halaqah)} / ${toNum(r.c2_total_peserta)}`,
        `${toNum(r.khotbah_jumat)} / ${toNum(r.taklim_tablig)}`,
        `${toNum(r.silaturahmi_internal_jml)} / ${toNum(r.silaturahmi_eksternal_jml)}`,
        `${karyaTotal} (${toNum(r.a1_jml)}/${toNum(r.a2_jml)}/${toNum(r.a3_jml)}/${toNum(r.a4_jml)}/${toNum(r.a5_jml)})`,
      ];
    });
    exportRowsToPdf({
      title: 'Rekap Laporan Kinerja Dai — SAPADAI',
      subtitle: `${periodeText} · ${scopeBadgeLabel}`,
      headers,
      rows,
      orientation: 'landscape',
      columnWidths: ['28px', '72px', '125px', '115px', '58px', '52px', '72px', '66px', '64px', '70px', '78px'],
    });
    onToast(`Menyiapkan dokumen PDF untuk ${filteredReports.length} laporan kinerja...`);
  };

  const handleCopyPersonSummary = async (rec: KinerjaReportRecord, penempatan: string) => {
    const text = buildPimpinanWaMessage(
      {
        id_pengguna: rec.id_pengguna,
        nama_dai: rec.nama_dai,
        bulan_laporan: rec.bulan_laporan,
        amanah: rec.amanah,
        a1_jml: toNum(rec.a1_jml),
        a1_rincian: rec.a1_rincian,
        a2_jml: toNum(rec.a2_jml),
        a2_rincian: rec.a2_rincian,
        a3_jml: toNum(rec.a3_jml),
        a3_rincian: rec.a3_rincian,
        a4_jml: toNum(rec.a4_jml),
        a4_rincian: rec.a4_rincian,
        a5_jml: toNum(rec.a5_jml),
        a5_rincian: rec.a5_rincian,
        waktu_berkantor_jam: String(rec.waktu_berkantor_jam || '0'),
        sharing_dai_jml: toNum(rec.sharing_dai_jml),
        sharing_dai_rincian: rec.sharing_dai_rincian,
        c1_halaqah: toNum(rec.c1_halaqah),
        c1_peserta: toNum(rec.c1_peserta),
        c1_aktif: toNum(rec.c1_aktif),
        c1_rincian: rec.c1_rincian,
        c2_dirosa_halaqah: toNum(rec.c2_dirosa_halaqah),
        c2_dirosa_peserta: toNum(rec.c2_dirosa_peserta),
        c2_dirosa_aktif: toNum(rec.c2_dirosa_aktif),
        c2_tahsin_halaqah: toNum(rec.c2_tahsin_halaqah),
        c2_tahsin_peserta: toNum(rec.c2_tahsin_peserta),
        c2_tahsin_aktif: toNum(rec.c2_tahsin_aktif),
        c2_total_halaqah: toNum(rec.c2_total_halaqah),
        c2_total_peserta: toNum(rec.c2_total_peserta),
        c2_total_aktif: toNum(rec.c2_total_aktif),
        c2_rincian: rec.c2_rincian,
        khotbah_jumat: String(rec.khotbah_jumat || '0'),
        taklim_tablig: String(rec.taklim_tablig || '0'),
        silaturahmi_internal_jml: toNum(rec.silaturahmi_internal_jml),
        silaturahmi_internal_rincian: rec.silaturahmi_internal_rincian,
        silaturahmi_eksternal_jml: toNum(rec.silaturahmi_eksternal_jml),
        silaturahmi_eksternal_rincian: rec.silaturahmi_eksternal_rincian,
        kegiatan_lainnya: rec.kegiatan_lainnya,
        marhalah: rec.marhalah,
        nama_murabbi: rec.nama_murabbi,
        wa_murabbi: rec.wa_murabbi,
        ketidakhadiran_tarbiyah: String(rec.ketidakhadiran_tarbiyah || '0'),
        nama_pimpinan: rec.nama_pimpinan,
        jabatan_pimpinan: rec.jabatan_pimpinan,
        evaluasi_pribadi: rec.evaluasi_pribadi,
        tantangan_kategori: rec.tantangan_kategori,
        tantangan_judul: rec.tantangan_judul,
        tantangan_uraian: rec.tantangan_uraian,
        kisah_kategori: rec.kisah_kategori,
        kisah_judul: rec.kisah_judul,
        kisah_uraian: rec.kisah_uraian,
      },
      penempatan,
      rec.upload_persetujuan
    );
    try {
      await navigator.clipboard.writeText(text);
      onToast(`Ringkasan laporan ${rec.nama_dai} (${rec.bulan_laporan}) berhasil disalin.`);
    } catch {
      onToast('Gagal menyalin teks secara otomatis.');
    }
  };

  const scopeBadgeLabel =
    role === 'admin'
      ? 'Cakupan: Seluruh Dai (Ikhwan)'
      : role === 'admin_muslimah'
        ? 'Cakupan: Seluruh Daiyah (Akhwat)'
        : role === 'admin_viewer'
          ? 'Mode Pemantau (Lihat & Unduh Saja)'
          : 'Cakupan: Seluruh Dai & Daiyah';

  return (
    <div className="space-y-4">
      {/* Header & Controls */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="text-lg sm:text-xl font-bold tracking-tight">
                Pantauan Laporan Kinerja Dai
              </h2>
              <span
                className="text-[11px] font-semibold px-2.5 py-0.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {scopeBadgeLabel}
              </span>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Pantau capaian kinerja bulanan secara menyeluruh dalam tabel (kolom nama tetap menempel) atau telusuri rincian per orang.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Muat Ulang
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5"
              title="Unduh laporan kinerja dalam format CSV"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5"
              title="Unduh laporan kinerja dalam format Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="btn-primary text-xs py-2 px-3 flex items-center gap-1.5"
              title="Cetak atau simpan laporan kinerja sebagai PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* 2 Primary Tabs: Keseluruhan & Per Orang */}
        {!hideInternalTabs && (
          <div
            className="inline-flex p-1 rounded-xl border gap-1"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('keseluruhan')}
              className="px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2"
              style={
                activeTab === 'keseluruhan'
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-on-primary)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <Table2 className="w-4 h-4" />
              Keseluruhan (Tabel)
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('per_orang')}
              className="px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2"
              style={
                activeTab === 'per_orang'
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-on-primary)',
                      boxShadow: '0 2px 6px rgba(0,0,0,0.12)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <User className="w-4 h-4" />
              Per Orang
            </button>
          </div>
        )}

        {/* Baris Filter Terpadu */}
        <UnifiedFilterBar
          className="!p-2.5 !shadow-none"
          searchValue={searchQuery}
          onSearchChange={setSearchQuery}
          searchPlaceholder="Cari nama dai, ID, amanah, wilayah, pimpinan..."
          enableKelompokFilter
          leadingSlot={
            <select
              value={selectedMonth}
              onChange={(e) => setSelectedMonth(e.target.value)}
              className="input-field !min-h-0 h-9 py-1 px-2.5 text-xs font-bold"
              aria-label="Filter Bulan Laporan"
            >
              <option value="ALL">Semua Bulan ({reports.length})</option>
              {availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m} ({reports.filter((r) => r.bulan_laporan === m).length})
                </option>
              ))}
            </select>
          }
          fields={[
            {
              type: 'segmented',
              id: 'kinerja-mon-keaktifan',
              label: 'Keaktifan Dai',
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
              id: 'kinerja-mon-person',
              label: 'Status Lapor',
              value: personFilter,
              defaultValue: 'all',
              placement: 'inline',
              hidden: activeTab !== 'per_orang',
              options: [
                { value: 'all', label: 'Semua' },
                { value: 'reported', label: 'Sudah Lapor' },
                { value: 'unreported', label: 'Belum' },
              ],
              onChange: (v) => setPersonFilter(v as 'all' | 'reported' | 'unreported'),
            },
          ]}
          sort={
            activeTab === 'keseluruhan'
              ? {
                  options: [
                    { value: 'waktu_masuk', label: 'Waktu Masuk' },
                    { value: 'nama', label: `Nama ${getGenderTerms(role).dai}` },
                    { value: 'id', label: `ID ${getGenderTerms(role).dai}` },
                    { value: 'bulan', label: 'Bulan Laporan' },
                    { value: 'status', label: 'Status Verifikasi' },
                    { value: 'jam', label: 'Jam Berkantor' },
                  ],
                  sortKey: tableSort?.key || 'waktu_masuk',
                  sortDir: tableSort?.dir || 'desc',
                  onChangeKey: (k) =>
                    setTableSort({
                      key: k,
                      dir: k === 'nama' || k === 'id' ? 'asc' : 'desc',
                    }),
                  onToggleDir: () =>
                    setTableSort((prev) =>
                      prev
                        ? { key: prev.key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
                        : { key: 'waktu_masuk', dir: 'asc' }
                    ),
                }
              : undefined
          }
          resultCount={activeTab === 'keseluruhan' ? filteredReports.length : personDirectory.length}
          totalCount={activeTab === 'keseluruhan' ? reports.length : undefined}
          resultLabel={activeTab === 'keseluruhan' ? 'laporan' : getGenderTerms(role).dai}
          onResetAll={() => {
            setSearchQuery('');
            setSelectedMonth('ALL');
            setStatusKeaktifanFilter('AKTIF');
            setPersonFilter('all');
          }}
          resetKelompokOnReset
        />
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2.5">
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Laporan Masuk
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">{formatNumberId(kpi.totalReports)}</div>
          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpi.uniqueReporters} / {kpi.totalScopedDai} Dai unik
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Karya Unggulan
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">{kpi.totalKarya}</div>
          <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Total A1–A5
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Halaqah Tarbiyah
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">{kpi.totalHt}</div>
          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpi.totalHtPeserta} peserta
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Halaqah Quran
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">{kpi.totalHq}</div>
          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpi.totalHqPeserta} peserta
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Dakwah Umum
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">
            {kpi.totalKhotbah + kpi.totalTaklim}
          </div>
          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpi.totalKhotbah} Khotbah · {kpi.totalTaklim} Taklim
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-medium" style={{ color: 'var(--text-secondary)' }}>
            Rata-rata Kantor
          </div>
          <div className="text-xl font-bold tabular-nums mt-1">{kpi.avgJam} jam</div>
          <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Per laporan bulanan
          </div>
        </div>
      </div>

      {/* ===================================================================
          TAB 1: KESELURUHAN (TABEL DENGAN KOLOM NAMA STICKY / FREEZE)
         =================================================================== */}
      {activeTab === 'keseluruhan' && (
        <div className="surface-card p-3 sm:p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap px-1">
            <div className="flex items-center gap-2 text-xs font-semibold">
              <FileSpreadsheet className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
              <span>
                Tabel Kinerja Keseluruhan ({filteredReports.length} laporan)
              </span>
            </div>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Geser tabel ke kanan atau kiri — kolom <strong>Nama Dai</strong> tetap di sisi kiri agar mudah dibaca.
            </span>
          </div>

          {isLoading && reports.length === 0 ? (
            <div className="py-12 flex items-center justify-center">
              <SmartLoader size="md" label="Memuat daftar laporan kinerja..." context="kinerja-monitor" />
            </div>
          ) : paginatedReports.length === 0 ? (
            <div
              className="py-12 text-center rounded-xl border border-dashed"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <p className="text-sm font-semibold">Belum ada laporan kinerja pada filter ini.</p>
              <p className="text-xs mt-1">
                Coba ubah filter bulan, kata kunci pencarian, atau klik Muat Ulang.
              </p>
            </div>
          ) : (
            <div
              className="overflow-x-auto relative rounded-xl border"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <table className="w-max min-w-full border-separate border-spacing-0 text-xs">
                <thead>
                  <tr>
                    {/* STICKY NO COLUMN */}
                    <th
                      className="sticky left-0 z-30 text-center font-bold px-2.5 py-3 w-11 min-w-[44px] border-b whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-popover-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-muted)',
                      }}
                    >
                      No.
                    </th>
                    {/* STICKY FROZEN NAME COLUMN */}
                    <th
                      onClick={() => toggleTableSort('nama', 'asc')}
                      className="sticky left-11 z-30 text-left font-bold px-3.5 py-3 min-w-[215px] max-w-[245px] border-b border-r whitespace-nowrap cursor-pointer select-none"
                      style={{
                        backgroundColor: 'var(--bg-popover-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: tableSort?.key === 'nama' ? 'var(--accent-primary)' : 'var(--text-primary)',
                        boxShadow: '4px 0 10px -4px rgba(15, 23, 42, 0.16)',
                      }}
                    >
                      <span className="inline-flex items-center gap-1.5">
                        Nama {getGenderTerms(role).dai} (Terkunci)
                        <SortIndicatorIcon active={tableSort?.key === 'nama'} direction={tableSort?.dir || 'asc'} />
                      </span>
                    </th>
                    {[
                      { key: 'bulan', label: 'Bulan', align: 'left', defDir: 'desc' as SortDirection },
                      { key: 'status', label: 'Status Verifikasi', align: 'left', defDir: 'asc' as SortDirection },
                      { key: 'amanah', label: 'Amanah', align: 'left', defDir: 'asc' as SortDirection },
                      { key: 'persetujuan', label: 'Persetujuan', align: 'center', defDir: 'desc' as SortDirection },
                      { key: 'a1', label: 'A1 Quran', align: 'right', defDir: 'desc' as SortDirection, title: 'A1: Pengajar Al-Quran' },
                      {
                        key: 'a2',
                        label: `A2 ${getGenderTerms(role).murabbi}`,
                        align: 'right',
                        defDir: 'desc' as SortDirection,
                        title: `A2: ${getGenderTerms(role).murabbi} / Pra ${getGenderTerms(role).murabbi}`,
                      },
                      { key: 'a3', label: 'A3 Pengurus', align: 'right', defDir: 'desc' as SortDirection, title: 'A3: Pengurus / Pra Pengurus' },
                      { key: 'a4', label: 'A4 STIBA', align: 'right', defDir: 'desc' as SortDirection, title: 'A4: Camaba STIBA' },
                      { key: 'a5', label: 'A5 Sek.Dai', align: 'right', defDir: 'desc' as SortDirection, title: 'A5: Camaba Sekolah Dai' },
                      { key: 'jam', label: 'Jam Kantor', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'sharing', label: `Sharing ${getGenderTerms(role).dai}`, align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'ht', label: 'HT (HQ/Pst/Akt)', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'dirosa', label: 'Dirosa (HQ/Pst/Akt)', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'tahsin', label: 'Tahsin (HQ/Pst/Akt)', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'total_hq', label: 'Total HQ (HQ/Pst/Akt)', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'khotbah', label: 'Khotbah', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'taklim', label: 'Taklim', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'sila_int', label: 'Sila. Int', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'sila_eks', label: 'Sila. Eks', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'absen', label: 'Absen HT', align: 'right', defDir: 'desc' as SortDirection },
                      { key: 'marhalah', label: `Marhalah & ${getGenderTerms(role).murabbi}`, align: 'left', defDir: 'asc' as SortDirection },
                      { key: 'pimpinan', label: 'Pimpinan Tempat Tugas', align: 'left', defDir: 'asc' as SortDirection },
                      { key: 'waktu_masuk', label: 'Waktu Masuk', align: 'left', defDir: 'desc' as SortDirection },
                      { key: 'waktu_verif', label: 'Waktu Diverifikasi', align: 'left', defDir: 'desc' as SortDirection },
                    ].map((col) => {
                      const isActive = tableSort?.key === col.key;
                      return (
                        <th
                          key={col.key}
                          onClick={() => toggleTableSort(col.key, col.defDir)}
                          title={col.title || `Urutkan berdasarkan ${col.label}`}
                          className={`font-semibold px-3 py-3 border-b whitespace-nowrap cursor-pointer select-none ${
                            col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'
                          }`}
                          style={{
                            backgroundColor: 'var(--bg-popover-muted)',
                            borderColor: 'var(--border-subtle)',
                            color: isActive ? 'var(--accent-primary)' : undefined,
                          }}
                        >
                          <span className={`inline-flex items-center gap-1 ${col.align === 'right' ? 'justify-end' : col.align === 'center' ? 'justify-center' : 'justify-start'}`}>
                            {col.label}
                            <SortIndicatorIcon active={isActive} direction={tableSort?.dir || col.defDir} />
                          </span>
                        </th>
                      );
                    })}
                    <th
                      className="text-center font-semibold px-3 py-3 border-b whitespace-nowrap"
                      style={{
                        backgroundColor: 'var(--bg-popover-muted)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      Detail
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {paginatedReports.map((rec, idx) => {
                    const u = userMap.get(String(rec.id_pengguna || '').toUpperCase());
                    const canonicalNama = getCanonicalDaiName(u, rec.nama_dai);
                    const penempatan = formatPenempatanLabel(u);
                    const photoUrls = splitPhotoUrls(rec.upload_persetujuan);
                    const rowBg = idx % 2 === 1 ? 'var(--bg-surface-muted)' : 'var(--bg-surface)';
                    const resolvedVerif = resolveDaiMonthVerificationStatus(
                      rec.id_pengguna,
                      rec.bulan_laporan,
                      rec,
                      verifikasiList
                    );

                    return (
                      <tr key={rec.kode_laporan || `${rec.id_pengguna}-${rec.bulan_laporan}-${idx}`}>
                        {/* STICKY NO CELL */}
                        <td
                          className="sticky left-0 z-20 px-2.5 py-2.5 border-b text-center align-top tabular-nums font-semibold w-11 min-w-[44px]"
                          style={{
                            backgroundColor: rowBg,
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          {reportPagination.startIndex + idx + 1}
                        </td>
                        {/* STICKY FROZEN NAME CELL */}
                        <td
                          className="sticky left-11 z-20 px-3.5 py-2.5 border-b border-r align-top min-w-[215px] max-w-[245px]"
                          style={{
                            backgroundColor: rowBg,
                            borderColor: 'var(--border-subtle)',
                            boxShadow: '4px 0 10px -4px rgba(15, 23, 42, 0.12)',
                          }}
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToPerson(rec)}
                            className="text-left group block w-full"
                          >
                            <div
                              className="font-bold truncate group-hover:underline"
                              style={{ color: 'var(--text-primary)' }}
                              title={canonicalNama}
                            >
                              {canonicalNama || '-'}
                            </div>
                            <div
                              className="text-[10px] font-mono mt-0.5 truncate"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              {rec.id_pengguna}
                            </div>
                            {penempatan !== '-' && (
                              <div
                                className="text-[10px] truncate mt-0.5"
                                style={{ color: 'var(--text-muted)' }}
                                title={penempatan}
                              >
                                {penempatan}
                              </div>
                            )}
                          </button>
                        </td>

                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {rec.bulan_laporan || '-'}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                          title={resolvedVerif.latestVerif?.catatan || ''}
                        >
                          {renderVerifikasiStatusBadge(resolvedVerif.status, true)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b max-w-[180px] truncate"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                          title={rec.amanah}
                        >
                          {rec.amanah || '-'}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-center whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {photoUrls.length > 0 ? (
                            <a
                              href={photoUrls[0]}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 hover:underline"
                            >
                              {photoUrls.length} Foto
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                          )}
                        </td>

                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.a1_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.a2_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.a3_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.a4_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.a5_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.waktu_berkantor_jam)} jam
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.sharing_dai_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="font-bold">{toNum(rec.c1_halaqah)}</span> /{' '}
                          {toNum(rec.c1_peserta)} / {toNum(rec.c1_aktif)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="font-bold">{toNum(rec.c2_dirosa_halaqah)}</span> /{' '}
                          {toNum(rec.c2_dirosa_peserta)} / {toNum(rec.c2_dirosa_aktif)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <span className="font-bold">{toNum(rec.c2_tahsin_halaqah)}</span> /{' '}
                          {toNum(rec.c2_tahsin_peserta)} / {toNum(rec.c2_tahsin_aktif)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums whitespace-nowrap font-semibold"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.c2_total_halaqah)} / {toNum(rec.c2_total_peserta)} /{' '}
                          {toNum(rec.c2_total_aktif)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.khotbah_jumat)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.taklim_tablig)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.silaturahmi_internal_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.silaturahmi_eksternal_jml)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-right tabular-nums"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          {toNum(rec.ketidakhadiran_tarbiyah)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="font-medium">{rec.marhalah || '-'}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {rec.nama_murabbi || '-'}
                          </div>
                        </td>
                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <div className="font-medium">{rec.nama_pimpinan || '-'}</div>
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {rec.jabatan_pimpinan || rec.wa_pimpinan || '-'}
                          </div>
                        </td>
                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap tabular-nums text-[11px]"
                          style={{
                            backgroundColor: rowBg,
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {formatIndoDateTimeShort(rec.timestamp)}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b whitespace-nowrap tabular-nums text-[11px]"
                          style={{
                            backgroundColor: rowBg,
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {resolvedVerif.latestVerif?.timestamp ? (
                            <div>
                              <div className="font-medium">
                                {formatIndoDateTimeShort(resolvedVerif.latestVerif.timestamp)}
                              </div>
                              {resolvedVerif.latestVerif.nama_verifikator && (
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {resolvedVerif.latestVerif.nama_verifikator}
                                </div>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                          )}
                        </td>
                        <td
                          className="px-3 py-2.5 border-b text-center whitespace-nowrap"
                          style={{ backgroundColor: rowBg, borderColor: 'var(--border-subtle)' }}
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToPerson(rec)}
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors hover:opacity-85"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-primary)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Per Orang
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}

          {/* Flexible Pagination (default 20) */}
          <TablePagination
            page={reportPagination.page}
            pageSize={reportPagination.pageSize}
            totalItems={reportPagination.totalItems}
            totalPages={reportPagination.totalPages}
            startIndex={reportPagination.startIndex}
            endIndex={reportPagination.endIndex}
            onPageChange={reportPagination.setPage}
            onPageSizeChange={reportPagination.setPageSize}
            itemLabel="laporan"
          />
        </div>
      )}

      {/* ===================================================================
          TAB 2: PER ORANG (DIREKTORI DAI + RINCIAN LENGKAP PER ORANG)
         =================================================================== */}
      {activeTab === 'per_orang' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Column: Searchable Dai/Daiyah List */}
          <div className="lg:col-span-4 surface-card p-3 sm:p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Daftar {getGenderTerms(role).dai} ({formatNumberId(personDirectory.length)})
              </h3>
            </div>

            <div className="space-y-1.5 max-h-[65vh] overflow-y-auto pr-1">
              {personDirectory.length === 0 ? (
                <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Tidak ada {getGenderTerms(role).dai} yang cocok dengan pencarian.
                </div>
              ) : (
                personDirectory.slice(0, 150).map((person) => {
                  const isSelected = activePerson?.id.toUpperCase() === person.id.toUpperCase();
                  const hasReportInMonth =
                    selectedMonth === 'ALL'
                      ? person.reports.length > 0
                      : person.reports.some((r) => r.bulan_laporan === selectedMonth);

                  return (
                    <button
                      key={person.id}
                      type="button"
                      onClick={() => {
                        setSelectedDaiId(person.id);
                        setSelectedPersonMonth('');
                      }}
                      className="w-full text-left p-2.5 rounded-xl border transition-all flex items-start justify-between gap-2"
                      style={{
                        backgroundColor: isSelected ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        borderColor: isSelected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate">{person.nama}</div>
                        <div
                          className="text-[10px] font-mono mt-0.5 truncate"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {person.id}
                        </div>
                        <div
                          className="text-[10px] truncate mt-0.5"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {person.penempatan}
                        </div>
                      </div>
                      <div className="shrink-0 flex flex-col items-end gap-1">
                        {hasReportInMonth ? (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                            <CheckCircle2 className="w-3 h-3" />
                            {person.reports.length} bln
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                            <Clock className="w-3 h-3" />
                            Belum
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
              {personDirectory.length > 150 && (
                <div className="text-[11px] text-center py-2" style={{ color: 'var(--text-muted)' }}>
                  Menampilkan 150 dari {personDirectory.length} orang. Gunakan kolom pencarian untuk menyaring lebih spesifik.
                </div>
              )}
            </div>
          </div>

          {/* Right Column: Detailed Report View for Selected Person */}
          <div className="lg:col-span-8 space-y-4">
            {!activePerson ? (
              <div className="surface-card p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Pilih salah satu nama Dai/Daiyah di daftar sebelah kiri untuk melihat rincian kinerjanya.
              </div>
            ) : (
              <>
                {/* Person Header Card */}
                <div className="surface-card p-4 sm:p-5 space-y-3">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div>
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-base sm:text-lg font-bold">{activePerson.nama}</h3>
                        <span
                          className="text-[11px] font-mono font-semibold px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          {activePerson.id}
                        </span>
                      </div>
                      <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                        Penempatan: <strong>{activePerson.penempatan}</strong>
                      </p>
                    </div>

                    {activeRecord && (
                      <div className="flex items-center gap-2 flex-wrap">
                        <button
                          type="button"
                          onClick={() => handleCopyPersonSummary(activeRecord, activePerson.penempatan)}
                          className="btn-secondary text-xs py-1.5 px-3 flex items-center gap-1.5"
                        >
                          <Copy className="w-3.5 h-3.5" />
                          Salin Ringkasan
                        </button>
                        {(() => {
                          const waPimp =
                            activeRecord.wa_pimpinan || activePerson.user?.profil?.waPimpinan || '';
                          const msg = buildPimpinanWaMessage(
                            {
                              id_pengguna: activeRecord.id_pengguna,
                              nama_dai: activeRecord.nama_dai,
                              bulan_laporan: activeRecord.bulan_laporan,
                              amanah: activeRecord.amanah,
                              a1_jml: toNum(activeRecord.a1_jml),
                              a1_rincian: activeRecord.a1_rincian,
                              a2_jml: toNum(activeRecord.a2_jml),
                              a2_rincian: activeRecord.a2_rincian,
                              a3_jml: toNum(activeRecord.a3_jml),
                              a3_rincian: activeRecord.a3_rincian,
                              a4_jml: toNum(activeRecord.a4_jml),
                              a4_rincian: activeRecord.a4_rincian,
                              a5_jml: toNum(activeRecord.a5_jml),
                              a5_rincian: activeRecord.a5_rincian,
                              waktu_berkantor_jam: String(activeRecord.waktu_berkantor_jam || '0'),
                              sharing_dai_jml: toNum(activeRecord.sharing_dai_jml),
                              sharing_dai_rincian: activeRecord.sharing_dai_rincian,
                              c1_halaqah: toNum(activeRecord.c1_halaqah),
                              c1_peserta: toNum(activeRecord.c1_peserta),
                              c1_aktif: toNum(activeRecord.c1_aktif),
                              c1_rincian: activeRecord.c1_rincian,
                              c2_dirosa_halaqah: toNum(activeRecord.c2_dirosa_halaqah),
                              c2_dirosa_peserta: toNum(activeRecord.c2_dirosa_peserta),
                              c2_dirosa_aktif: toNum(activeRecord.c2_dirosa_aktif),
                              c2_tahsin_halaqah: toNum(activeRecord.c2_tahsin_halaqah),
                              c2_tahsin_peserta: toNum(activeRecord.c2_tahsin_peserta),
                              c2_tahsin_aktif: toNum(activeRecord.c2_tahsin_aktif),
                              c2_total_halaqah: toNum(activeRecord.c2_total_halaqah),
                              c2_total_peserta: toNum(activeRecord.c2_total_peserta),
                              c2_total_aktif: toNum(activeRecord.c2_total_aktif),
                              c2_rincian: activeRecord.c2_rincian,
                              khotbah_jumat: String(activeRecord.khotbah_jumat || '0'),
                              taklim_tablig: String(activeRecord.taklim_tablig || '0'),
                              silaturahmi_internal_jml: toNum(activeRecord.silaturahmi_internal_jml),
                              silaturahmi_internal_rincian: activeRecord.silaturahmi_internal_rincian,
                              silaturahmi_eksternal_jml: toNum(activeRecord.silaturahmi_eksternal_jml),
                              silaturahmi_eksternal_rincian: activeRecord.silaturahmi_eksternal_rincian,
                              kegiatan_lainnya: activeRecord.kegiatan_lainnya,
                              marhalah: activeRecord.marhalah,
                              nama_murabbi: activeRecord.nama_murabbi,
                              wa_murabbi: activeRecord.wa_murabbi,
                              ketidakhadiran_tarbiyah: String(
                                activeRecord.ketidakhadiran_tarbiyah || '0'
                              ),
                              nama_pimpinan: activeRecord.nama_pimpinan,
                              jabatan_pimpinan: activeRecord.jabatan_pimpinan,
                            },
                            activePerson.penempatan,
                            activeRecord.upload_persetujuan
                          );
                          const waUrl = buildPimpinanWaUrl(waPimp, msg);
                          if (!waUrl) return null;
                          return (
                            <a
                              href={waUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                            >
                              <MessageCircle className="w-3.5 h-3.5" />
                              WA Pimpinan
                            </a>
                          );
                        })()}
                      </div>
                    )}
                  </div>

                  {/* Month Pills for this Person */}
                  {activePerson.reports.length > 0 && (
                    <div className="flex items-center gap-1.5 flex-wrap pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <Calendar className="w-3.5 h-3.5" style={{ color: 'var(--text-muted)' }} />
                      <span className="text-[11px] font-semibold mr-1" style={{ color: 'var(--text-secondary)' }}>
                        Riwayat Bulan:
                      </span>
                      {activePerson.reports.map((r) => {
                        const isCur = activeRecord?.bulan_laporan === r.bulan_laporan;
                        return (
                          <button
                            key={r.kode_laporan || r.bulan_laporan}
                            type="button"
                            onClick={() => setSelectedPersonMonth(r.bulan_laporan)}
                            className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors"
                            style={
                              isCur
                                ? {
                                    backgroundColor: 'var(--accent-primary)',
                                    color: 'var(--accent-on-primary)',
                                    borderColor: 'var(--accent-primary)',
                                  }
                                : {
                                    backgroundColor: 'var(--bg-surface-muted)',
                                    color: 'var(--text-secondary)',
                                    borderColor: 'var(--border-subtle)',
                                  }
                            }
                          >
                            {r.bulan_laporan}
                          </button>
                        );
                      })}
                    </div>
                  )}
                </div>

                {!activeRecord ? (
                  <div className="surface-card p-8 text-center">
                    <Clock className="w-8 h-8 mx-auto mb-2 text-amber-500" />
                    <p className="text-sm font-bold">Belum Ada Laporan Kinerja</p>
                    <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                      {activePerson.nama} belum mengirimkan laporan kinerja
                      {selectedMonth !== 'ALL' ? ` untuk bulan ${selectedMonth}` : ''}.
                    </p>
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Meta + Verification Status + Approval Photos */}
                    {(() => {
                      const personVerif = resolveDaiMonthVerificationStatus(
                        activeRecord.id_pengguna,
                        activeRecord.bulan_laporan,
                        activeRecord,
                        verifikasiList
                      );
                      return (
                        <div className="surface-card p-4 space-y-3">
                          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 text-xs">
                            <div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Bulan Laporan
                              </div>
                              <div className="font-bold mt-0.5">{activeRecord.bulan_laporan}</div>
                            </div>
                            <div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Status Verifikasi
                              </div>
                              <div className="mt-1">
                                {renderVerifikasiStatusBadge(personVerif.status, true)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Amanah Struktural
                              </div>
                              <div className="font-bold mt-0.5">{activeRecord.amanah || '-'}</div>
                            </div>
                            <div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Waktu Masuk
                              </div>
                              <div className="font-semibold mt-0.5 tabular-nums">
                                {formatIndoDateTimeShort(activeRecord.timestamp)}
                              </div>
                            </div>
                            <div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Waktu Diverifikasi
                              </div>
                              <div className="font-semibold mt-0.5 tabular-nums">
                                {personVerif.latestVerif?.timestamp
                                  ? formatIndoDateTimeShort(personVerif.latestVerif.timestamp)
                                  : '-'}
                              </div>
                              {personVerif.latestVerif?.nama_verifikator && (
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Oleh: {personVerif.latestVerif.nama_verifikator}
                                </div>
                              )}
                            </div>
                          </div>

                          {personVerif.latestVerif?.catatan && (
                            <div
                              className="rounded-xl border px-3 py-2 text-xs"
                              style={{
                                borderColor:
                                  personVerif.status === 'Ditolak'
                                    ? 'rgba(239,68,68,0.35)'
                                    : 'rgba(16,185,129,0.3)',
                                backgroundColor:
                                  personVerif.status === 'Ditolak'
                                    ? 'rgba(239,68,68,0.06)'
                                    : 'rgba(16,185,129,0.05)',
                              }}
                            >
                              <span className="font-bold text-[11px]">Catatan Verifikator: </span>
                              <span style={{ color: 'var(--text-secondary)' }}>
                                {personVerif.latestVerif.catatan}
                              </span>
                            </div>
                          )}

                      {splitPhotoUrls(activeRecord.upload_persetujuan).length > 0 && (
                        <div className="pt-2.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                            Bukti Foto Persetujuan Pimpinan:
                          </div>
                          <div className="flex flex-wrap gap-2">
                            {splitPhotoUrls(activeRecord.upload_persetujuan).map((url, i) => (
                              <a
                                key={url}
                                href={url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold border transition-colors hover:opacity-85"
                                style={{
                                  backgroundColor: 'var(--bg-surface-muted)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                Lampiran Foto {i + 1}
                                <ExternalLink className="w-3.5 h-3.5" />
                              </a>
                            ))}
                          </div>
                        </div>
                      )}
                        </div>
                      );
                    })()}

                    {/* A. Karya Unggulan */}
                    <div className="surface-card p-4 space-y-3">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <Star className="w-4 h-4 text-amber-500" />
                        <span>A. Karya Unggulan Dai / KUD (A1–A5)</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        {[
                          { label: '1. Pengajar Al-Quran', jml: activeRecord.a1_jml, rincian: activeRecord.a1_rincian },
                          {
                            label: activePerson?.user?.gender === 'P' ? '2. Murabbiyah / Pra Murabbiyah' : '2. Murabbi / Pra Murabbi',
                            jml: activeRecord.a2_jml,
                            rincian: activeRecord.a2_rincian,
                          },
                          { label: '3. Pengurus / Pra Pengurus', jml: activeRecord.a3_jml, rincian: activeRecord.a3_rincian },
                          { label: '4. Camaba STIBA', jml: activeRecord.a4_jml, rincian: activeRecord.a4_rincian },
                          { label: '5. Camaba Sekolah Dai', jml: activeRecord.a5_jml, rincian: activeRecord.a5_rincian },
                        ].map((item) => {
                          const lines = splitLines(item.rincian);
                          return (
                            <div
                              key={item.label}
                              className="p-3 rounded-xl border text-xs"
                              style={{
                                backgroundColor: 'var(--bg-surface-muted)',
                                borderColor: 'var(--border-subtle)',
                              }}
                            >
                              <div className="flex items-center justify-between gap-2 mb-1.5">
                                <span className="font-bold">{item.label}</span>
                                <span
                                  className="px-2 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
                                  style={{
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent-primary)',
                                  }}
                                >
                                  {toNum(item.jml)}
                                </span>
                              </div>
                              {lines.length === 0 ? (
                                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  Belum ada rincian.
                                </p>
                              ) : (
                                <ul className="space-y-1 text-[11px] list-decimal list-inside">
                                  {lines.map((line, i) => (
                                    <li key={i} className="leading-relaxed">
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

                    {/* B. Berkantor & Sharing */}
                    <div className="surface-card p-4 space-y-3">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <Building2 className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                        <span>B. Aktivitas Berkantor & Sharing Dai</span>
                      </div>
                      <div className="grid grid-cols-2 gap-3 text-xs">
                        <div
                          className="p-3 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Jumlah Jam Berkantor
                          </div>
                          <div className="text-lg font-bold tabular-nums mt-0.5">
                            {toNum(activeRecord.waktu_berkantor_jam)} Jam
                          </div>
                        </div>
                        <div
                          className="p-3 rounded-xl border"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Sharing Bersama Dai DPW Lain
                          </div>
                          <div className="text-lg font-bold tabular-nums mt-0.5">
                            {toNum(activeRecord.sharing_dai_jml)} Kali
                          </div>
                        </div>
                      </div>
                      {splitLines(activeRecord.sharing_dai_rincian).length > 0 && (
                        <div
                          className="p-3 rounded-xl border text-xs"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="font-bold mb-1.5">Rincian Sharing Inspirasi:</div>
                          <ul className="space-y-1 text-[11px] list-decimal list-inside">
                            {splitLines(activeRecord.sharing_dai_rincian).map((line, i) => (
                              <li key={i}>{line}</li>
                            ))}
                          </ul>
                        </div>
                      )}
                    </div>

                    {/* C. Halaqah Tarbiyah & Quran */}
                    <div className="surface-card p-4 space-y-3">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <Users className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                        <span>C. Halaqah Tarbiyah & Halaqah Quran</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                        <div
                          className="p-3 rounded-xl border space-y-1.5"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="font-bold">Halaqah Tarbiyah (C1)</div>
                          <div className="tabular-nums">
                            <strong>{toNum(activeRecord.c1_halaqah)}</strong> Halaqah ·{' '}
                            <strong>{toNum(activeRecord.c1_peserta)}</strong> Peserta ·{' '}
                            <strong>{toNum(activeRecord.c1_aktif)}</strong> Aktif
                          </div>
                          {splitLines(activeRecord.c1_rincian).length > 0 && (
                            <ul className="space-y-0.5 text-[11px] pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                              {splitLines(activeRecord.c1_rincian).map((l, i) => (
                                <li key={i}>• {l}</li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div
                          className="p-3 rounded-xl border space-y-1.5"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            borderColor: 'var(--border-subtle)',
                          }}
                        >
                          <div className="font-bold">Halaqah Quran (C2)</div>
                          <div className="tabular-nums">
                            Total: <strong>{toNum(activeRecord.c2_total_halaqah)}</strong> HQ ·{' '}
                            <strong>{toNum(activeRecord.c2_total_peserta)}</strong> Peserta ·{' '}
                            <strong>{toNum(activeRecord.c2_total_aktif)}</strong> Aktif
                          </div>
                          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                            Dirosa: {toNum(activeRecord.c2_dirosa_halaqah)} HQ ({toNum(activeRecord.c2_dirosa_peserta)} pst, {toNum(activeRecord.c2_dirosa_aktif)} aktif)
                            <br />
                            Tahsin: {toNum(activeRecord.c2_tahsin_halaqah)} HQ ({toNum(activeRecord.c2_tahsin_peserta)} pst, {toNum(activeRecord.c2_tahsin_aktif)} aktif)
                          </div>
                          {splitLines(activeRecord.c2_rincian).length > 0 && (
                            <ul className="space-y-0.5 text-[11px] pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                              {splitLines(activeRecord.c2_rincian).map((l, i) => (
                                <li key={i}>• {l}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* D & E. Dakwah Umum & Silaturahmi */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                      <div className="surface-card p-4 space-y-2.5 text-xs">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <Megaphone className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                          <span>D. Dakwah Umum</span>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Khotbah Jumat</div>
                            <div className="text-base font-bold tabular-nums">{toNum(activeRecord.khotbah_jumat)} kali</div>
                          </div>
                          <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Taklim / Tablig</div>
                            <div className="text-base font-bold tabular-nums">{toNum(activeRecord.taklim_tablig)} kali</div>
                          </div>
                        </div>
                      </div>

                      <div className="surface-card p-4 space-y-2.5 text-xs">
                        <div className="flex items-center gap-2 font-bold text-sm">
                          <Handshake className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                          <span>E. Silaturahmi</span>
                        </div>
                        <div>
                          <div className="font-bold">
                            Internal ({toNum(activeRecord.silaturahmi_internal_jml)})
                          </div>
                          {splitLines(activeRecord.silaturahmi_internal_rincian).length === 0 ? (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>-</p>
                          ) : (
                            <ul className="list-decimal list-inside text-[11px] mt-0.5 space-y-0.5">
                              {splitLines(activeRecord.silaturahmi_internal_rincian).map((l, i) => (
                                <li key={i}>{l}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                        <div className="pt-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                          <div className="font-bold">
                            Eksternal ({toNum(activeRecord.silaturahmi_eksternal_jml)})
                          </div>
                          {splitLines(activeRecord.silaturahmi_eksternal_rincian).length === 0 ? (
                            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>-</p>
                          ) : (
                            <ul className="list-decimal list-inside text-[11px] mt-0.5 space-y-0.5">
                              {splitLines(activeRecord.silaturahmi_eksternal_rincian).map((l, i) => (
                                <li key={i}>{l}</li>
                              ))}
                            </ul>
                          )}
                        </div>
                      </div>
                    </div>

                    {/* F. Lainnya, Murabbi & Pimpinan */}
                    <div className="surface-card p-4 space-y-3 text-xs">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <ListChecks className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                        <span>F. Lainnya, Pembinaan & Pimpinan</span>
                      </div>
                      <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="font-bold mb-1">Kegiatan Lainnya:</div>
                        <p className="whitespace-pre-wrap leading-relaxed">
                          {activeRecord.kegiatan_lainnya?.trim() || '-'}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Ketidakhadiran Tarbiyah</div>
                          <div className="font-bold text-sm tabular-nums mt-0.5">
                            {toNum(activeRecord.ketidakhadiran_tarbiyah)} kali
                          </div>
                          <div className="text-[11px] mt-1">
                            Marhalah: <strong>{activeRecord.marhalah || '-'}</strong>
                          </div>
                        </div>
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {activePerson?.user?.gender === 'P' ? 'Murabbiyah' : 'Murabbi'}
                          </div>
                          <div className="font-bold mt-0.5">{activeRecord.nama_murabbi || '-'}</div>
                          <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                            {activeRecord.wa_murabbi || '-'}
                          </div>
                        </div>
                        <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Pimpinan Tempat Tugas</div>
                          <div className="font-bold mt-0.5">{activeRecord.nama_pimpinan || '-'}</div>
                          <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {activeRecord.jabatan_pimpinan || '-'}
                          </div>
                          <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                            {activeRecord.wa_pimpinan || '-'}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* G. Evaluasi Pribadi, Tantangan Dakwah & Kisah Inspiratif */}
                    <div className="surface-card p-4 space-y-3 text-xs">
                      <div className="flex items-center gap-2 font-bold text-sm">
                        <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                        <span>G. Evaluasi Pribadi, Tantangan Dakwah &amp; Kisah Inspiratif</span>
                      </div>
                      <div className="p-3 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="font-bold mb-1">Hal yang Perlu Dievaluasi &amp; Diperbaiki Secara Pribadi:</div>
                        <p className="whitespace-pre-wrap leading-relaxed" style={{ color: activeRecord.evaluasi_pribadi?.trim() ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {activeRecord.evaluasi_pribadi?.trim() || 'Belum diisi.'}
                        </p>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                        <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-amber-700 dark:text-amber-400">Tantangan Dakwah</span>
                            {activeRecord.tantangan_kategori?.trim() && (
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {activeRecord.tantangan_kategori.trim()}
                              </span>
                            )}
                          </div>
                          {activeRecord.tantangan_judul?.trim() && (
                            <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                              {activeRecord.tantangan_judul.trim()}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap leading-relaxed" style={{ color: activeRecord.tantangan_uraian?.trim() ? 'var(--text-secondary)' : 'var(--text-muted)' }}>
                            {activeRecord.tantangan_uraian?.trim() || 'Belum diisi.'}
                          </p>
                        </div>
                        <div className="p-3 rounded-xl border space-y-1.5" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                          <div className="flex items-center justify-between gap-2 flex-wrap">
                            <span className="font-bold text-emerald-700 dark:text-emerald-400">Cerita Unik / Kisah Inspiratif</span>
                            {activeRecord.kisah_kategori?.trim() && (
                              <span
                                className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {activeRecord.kisah_kategori.trim()}
                              </span>
                            )}
                          </div>
                          {activeRecord.kisah_judul?.trim() && (
                            <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                              {activeRecord.kisah_judul.trim()}
                            </div>
                          )}
                          <p className="whitespace-pre-wrap leading-relaxed" style={{ color: activeRecord.kisah_uraian?.trim() ? 'var(--text-secondary)' : 'var(--text-muted)' }}>
                            {activeRecord.kisah_uraian?.trim() || 'Belum diisi.'}
                          </p>
                        </div>
                      </div>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
