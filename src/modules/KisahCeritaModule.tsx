import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BookOpen,
  Check,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  LayoutGrid,
  MapPin,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Settings2,
  Sparkles,
  Table2,
  Trash2,
  X,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortIndicatorIcon,
  TablePagination,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { UnifiedFilterBar, type UnifiedFilterField } from '../components/UnifiedFilterBar';
import { NumericInput } from '../components/NumericInput';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import {
  buildKabupatenCodeMap,
  compareKabupatenByCode,
  compareProvinsiByCode,
} from '../services/wilayahService';
import type {
  AuthRole,
  KinerjaInitData,
  KinerjaReportRecord,
  UserAccount,
} from '../types/sapadai';
import { exportRowsToExcel, exportRowsToPdf } from '../utils/exportTableHelper';
import { formatNumberId, getWhatsAppUrl } from '../utils/formatters';
import {
  DEFAULT_MIN_URAIAN_CHARS,
  formatIndoDateTimeShort,
  formatPenempatanLabel,
  getCanonicalDaiName,
  getEffectiveKisahSettings,
  isActiveDaiStatus,
  parseIndoTimestampMs,
} from '../utils/kinerjaHelpers';

interface KisahCeritaModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  reports: KinerjaReportRecord[];
  kinerjaInit: KinerjaInitData | null;
  onInitDataUpdated?: (data: KinerjaInitData) => void;
  isLoading: boolean;
  onRefresh: () => void;
  onToast: (msg: string) => void;
}

interface KisahStoryEntry {
  id: string;
  record: KinerjaReportRecord;
  user?: UserAccount;
  daiId: string;
  nama: string;
  gender: 'L' | 'P';
  statusAktif: boolean;
  statusLabel: string;
  whatsapp: string;
  penempatan: string;
  provinsi: string;
  kabupaten: string;
  unit: string;
  tahunDiutus: string;
  bulan: string;
  timestampMs: number;
  tantanganKategori: string;
  tantanganJudul: string;
  tantanganUraian: string;
  hasTantangan: boolean;
  kisahKategori: string;
  kisahJudul: string;
  kisahUraian: string;
  hasKisah: boolean;
}

type KisahSortKey =
  | 'terbaru'
  | 'nama'
  | 'id'
  | 'tahun'
  | 'penempatan'
  | 'bulan'
  | 'tantangan_kategori'
  | 'kisah_kategori';

function extractTahunDiutus(u?: UserAccount): string {
  if (!u) return '';
  const candidates = [
    u.profil?.tahunDiutus,
    u.profil?.tahunTugasMulai,
    u.tahunAngkatan,
  ];
  for (const raw of candidates) {
    const clean = String(raw || '').trim();
    if (clean) {
      const m = clean.match(/\b(19|20)\d{2}\b/);
      return m ? m[0] : clean;
    }
  }
  const fromSk = String(u.skPenempatan || '').match(/\b(19|20)\d{2}\b/);
  return fromSk ? fromSk[0] : '';
}

function moveItem<T>(list: T[], fromIndex: number, dir: -1 | 1): T[] {
  const toIndex = fromIndex + dir;
  if (toIndex < 0 || toIndex >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function escapeCsvCell(value: string): string {
  const s = String(value ?? '');
  if (/[",\r\n]/.test(s)) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

function truncateText(text: string, maxLen = 150): string {
  const clean = text.trim();
  if (clean.length <= maxLen) return clean;
  return `${clean.slice(0, maxLen).trimEnd()}…`;
}

export const KisahCeritaModule: React.FC<KisahCeritaModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  reports,
  kinerjaInit,
  onInitDataUpdated,
  isLoading,
  onRefresh,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';

  // Filter & view state
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedMonth, setSelectedMonth] = useState<string>('ALL');
  const [contentType, setContentType] = useState<'ALL' | 'tantangan' | 'kisah'>('ALL');
  const [selectedTantanganCats, setSelectedTantanganCats] = useState<string[]>([]);
  const [selectedKisahCats, setSelectedKisahCats] = useState<string[]>([]);
  const [selectedProvinces, setSelectedProvinces] = useState<string[]>([]);
  const [selectedKabupaten, setSelectedKabupaten] = useState<string[]>([]);
  const [selectedYears, setSelectedYears] = useState<string[]>([]);
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [viewMode, setViewMode] = useState<'table' | 'cards'>('table');

  // Sort state
  const [sortKey, setSortKey] = useState<KisahSortKey>('terbaru');
  const [sortDir, setSortDir] = useState<SortDirection>('desc');

  // Detail reader modal
  const [activeEntry, setActiveEntry] = useState<KisahStoryEntry | null>(null);

  // Super Admin category & min-length settings modal
  const [settingsOpen, setSettingsOpen] = useState<boolean>(false);
  const [draftTantanganCats, setDraftTantanganCats] = useState<string[]>([]);
  const [draftKisahCats, setDraftKisahCats] = useState<string[]>([]);
  const [draftMinChars, setDraftMinChars] = useState<number>(DEFAULT_MIN_URAIAN_CHARS);
  const [newTantanganInput, setNewTantanganInput] = useState<string>('');
  const [newKisahInput, setNewKisahInput] = useState<string>('');
  const [editingCat, setEditingCat] = useState<{
    group: 'tantangan' | 'kisah';
    index: number;
    value: string;
  } | null>(null);
  const [savingSettings, setSavingSettings] = useState<boolean>(false);

  const kisahSettings = useMemo(
    () => getEffectiveKisahSettings(kinerjaInit?.config),
    [kinerjaInit?.config]
  );

  const openSettingsModal = () => {
    setDraftTantanganCats([...kisahSettings.kategoriTantangan]);
    setDraftKisahCats([...kisahSettings.kategoriKisah]);
    setDraftMinChars(kisahSettings.minUraianChars);
    setNewTantanganInput('');
    setNewKisahInput('');
    setEditingCat(null);
    setSettingsOpen(true);
  };

  const handleSaveSettings = async () => {
    if (!isSuperAdmin) return;
    setSavingSettings(true);
    try {
      const existingCfg = kinerjaInit?.config;
      const res = await apiService.saveKinerjaConfig({
        scopeGender: 'ALL',
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        config: {
          nama_tombol_sukses: existingCfg?.nama_tombol_sukses || 'Konfirmasi ke Lajnah Dai',
          link_tombol_sukses: existingCfg?.link_tombol_sukses || '',
          durasi_redirect: Number(existingCfg?.durasi_redirect || 0),
          jadwal: Array.isArray(existingCfg?.jadwal) ? existingCfg.jadwal : [],
          ...(existingCfg || {}),
          kategori_tantangan: draftTantanganCats.map((s) => s.trim()).filter(Boolean),
          kategori_kisah: draftKisahCats.map((s) => s.trim()).filter(Boolean),
          min_uraian_chars: Math.max(0, Math.min(2000, Math.floor(Number(draftMinChars) || 0))),
        },
      });
      if (res.ok && res.data) {
        onInitDataUpdated?.(res.data);
        setSettingsOpen(false);
        onToast('Pengaturan kategori Tantangan, Kisah & minimal karakter berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan kategori.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan kategori.');
    } finally {
      setSavingSettings(false);
    }
  };

  // Map scoped users by uppercase ID
  const userMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    scopedUsers.forEach((u) => map.set(u.id.toUpperCase(), u));
    return map;
  }, [scopedUsers]);

  // Build story entries — STRICTLY EXCLUDING evaluasi_pribadi everywhere in this module
  const allEntries = useMemo<KisahStoryEntry[]>(() => {
    const allowedGender =
      role === 'admin' ? 'L' : role === 'admin_muslimah' ? 'P' : null;
    const list: KisahStoryEntry[] = [];

    reports.forEach((rec, idx) => {
      const tantanganKategori = String(rec.tantangan_kategori || '').trim();
      const tantanganJudul = String(rec.tantangan_judul || '').trim();
      const tantanganUraian = String(rec.tantangan_uraian || '').trim();
      const kisahKategori = String(rec.kisah_kategori || '').trim();
      const kisahJudul = String(rec.kisah_judul || '').trim();
      const kisahUraian = String(rec.kisah_uraian || '').trim();

      const hasTantangan = Boolean(tantanganKategori || tantanganJudul || tantanganUraian);
      const hasKisah = Boolean(kisahKategori || kisahJudul || kisahUraian);
      if (!hasTantangan && !hasKisah) return;

      const uid = String(rec.id_pengguna || '').trim().toUpperCase();
      const u = userMap.get(uid);
      const gender: 'L' | 'P' =
        (u?.gender === 'P' || String(rec.gender || '').toUpperCase() === 'P') ? 'P' : 'L';
      if (allowedGender && gender !== allowedGender) return;

      const statusRaw = u?.statusKeaktifan || 'Aktif';
      const statusAktif = u ? isActiveDaiStatus(u.statusKeaktifan) : true;
      const provinsi = String(u?.provinsiPenempatan || '').trim();
      const kabupaten = String(u?.kabupatenPenempatan || '').trim();
      const unit = String(u?.unitPenempatan || '').trim();

      list.push({
        id: rec.kode_laporan || `${uid}-${rec.bulan_laporan}-${idx}`,
        record: rec,
        user: u,
        daiId: rec.id_pengguna || '-',
        nama: getCanonicalDaiName(u, rec.nama_dai),
        gender,
        statusAktif,
        statusLabel: statusRaw,
        whatsapp: String(u?.whatsapp || '').trim(),
        penempatan: formatPenempatanLabel(u),
        provinsi,
        kabupaten,
        unit,
        tahunDiutus: extractTahunDiutus(u),
        bulan: String(rec.bulan_laporan || '').trim(),
        timestampMs: parseIndoTimestampMs(rec.timestamp),
        tantanganKategori,
        tantanganJudul,
        tantanganUraian,
        hasTantangan,
        kisahKategori,
        kisahJudul,
        kisahUraian,
        hasKisah,
      });
    });

    return list;
  }, [reports, userMap, role]);

  // Dynamic filter option lists
  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    (kinerjaInit?.allBulan || []).forEach((m) => {
      if (m.nama_bulan && m.nama_bulan.trim()) set.add(m.nama_bulan.trim());
    });
    allEntries.forEach((e) => {
      if (e.bulan) set.add(e.bulan);
    });
    return Array.from(set);
  }, [kinerjaInit?.allBulan, allEntries]);

  const tantanganCatOptions = useMemo(() => {
    const counts = new Map<string, number>();
    kisahSettings.kategoriTantangan.forEach((c) => counts.set(c, 0));
    allEntries.forEach((e) => {
      if (e.tantanganKategori) {
        counts.set(e.tantanganKategori, (counts.get(e.tantanganKategori) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).map(([value, count]) => ({
      value,
      label: value,
      count,
    }));
  }, [kisahSettings.kategoriTantangan, allEntries]);

  const kisahCatOptions = useMemo(() => {
    const counts = new Map<string, number>();
    kisahSettings.kategoriKisah.forEach((c) => counts.set(c, 0));
    allEntries.forEach((e) => {
      if (e.kisahKategori) {
        counts.set(e.kisahKategori, (counts.get(e.kisahKategori) || 0) + 1);
      }
    });
    return Array.from(counts.entries()).map(([value, count]) => ({
      value,
      label: value,
      count,
    }));
  }, [kisahSettings.kategoriKisah, allEntries]);

  const kabupatenCodeMap = useMemo(() => buildKabupatenCodeMap(scopedUsers), [scopedUsers]);

  const provinceOptions = useMemo(() => {
    const counts = new Map<string, number>();
    allEntries.forEach((e) => {
      if (e.provinsi) counts.set(e.provinsi, (counts.get(e.provinsi) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => compareProvinsiByCode(a[0], b[0]))
      .map(([value, count]) => ({ value, label: value, count }));
  }, [allEntries]);

  const kabupatenOptions = useMemo(() => {
    const counts = new Map<string, number>();
    const kabProvMap = new Map<string, string>();
    allEntries.forEach((e) => {
      if (selectedProvinces.length > 0 && !selectedProvinces.includes(e.provinsi)) return;
      if (e.kabupaten) {
        counts.set(e.kabupaten, (counts.get(e.kabupaten) || 0) + 1);
        if (e.provinsi && !kabProvMap.has(e.kabupaten)) kabProvMap.set(e.kabupaten, e.provinsi);
      }
    });
    return Array.from(counts.entries())
      .sort((a, b) =>
        compareKabupatenByCode(a[0], b[0], {
          provA: kabProvMap.get(a[0]),
          provB: kabProvMap.get(b[0]),
          codeMap: kabupatenCodeMap,
        })
      )
      .map(([value, count]) => ({ value, label: value, count }));
  }, [allEntries, selectedProvinces, kabupatenCodeMap]);

  const yearOptions = useMemo(() => {
    const counts = new Map<string, number>();
    allEntries.forEach((e) => {
      if (e.tahunDiutus) counts.set(e.tahunDiutus, (counts.get(e.tahunDiutus) || 0) + 1);
    });
    return Array.from(counts.entries())
      .sort((a, b) => b[0].localeCompare(a[0], 'id', { numeric: true }))
      .map(([value, count]) => ({ value, label: value, count }));
  }, [allEntries]);

  const toggleColumnSort = (key: KisahSortKey, defaultDir: SortDirection = 'asc') => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(defaultDir);
    }
  };

  // Filtered + Sorted entries (search strictly excludes evaluasi_pribadi)
  const filteredEntries = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = allEntries.filter((e) => {
      if (selectedMonth !== 'ALL' && e.bulan !== selectedMonth) return false;
      if (contentType === 'tantangan' && !e.hasTantangan) return false;
      if (contentType === 'kisah' && !e.hasKisah) return false;
      if (statusFilter === 'AKTIF' && !e.statusAktif) return false;
      if (statusFilter === 'NONAKTIF' && e.statusAktif) return false;
      if (isSuperAdmin && genderFilter !== 'ALL' && e.gender !== genderFilter) return false;
      if (
        selectedTantanganCats.length > 0 &&
        !selectedTantanganCats.includes(e.tantanganKategori)
      ) {
        return false;
      }
      if (selectedKisahCats.length > 0 && !selectedKisahCats.includes(e.kisahKategori)) {
        return false;
      }
      if (selectedProvinces.length > 0 && !selectedProvinces.includes(e.provinsi)) {
        return false;
      }
      if (selectedKabupaten.length > 0 && !selectedKabupaten.includes(e.kabupaten)) {
        return false;
      }
      if (selectedYears.length > 0 && !selectedYears.includes(e.tahunDiutus)) {
        return false;
      }
      if (!q) return true;
      return (
        e.nama.toLowerCase().includes(q) ||
        e.daiId.toLowerCase().includes(q) ||
        e.whatsapp.toLowerCase().includes(q) ||
        e.penempatan.toLowerCase().includes(q) ||
        e.provinsi.toLowerCase().includes(q) ||
        e.kabupaten.toLowerCase().includes(q) ||
        e.tahunDiutus.toLowerCase().includes(q) ||
        e.bulan.toLowerCase().includes(q) ||
        e.tantanganKategori.toLowerCase().includes(q) ||
        e.tantanganJudul.toLowerCase().includes(q) ||
        e.tantanganUraian.toLowerCase().includes(q) ||
        e.kisahKategori.toLowerCase().includes(q) ||
        e.kisahJudul.toLowerCase().includes(q) ||
        e.kisahUraian.toLowerCase().includes(q)
      );
    });

    return [...list].sort((a, b) => {
      const getVal = (x: KisahStoryEntry): string | number | null => {
        switch (sortKey) {
          case 'terbaru':
            return x.timestampMs;
          case 'nama':
            return x.nama;
          case 'id':
            return x.daiId;
          case 'tahun':
            return x.tahunDiutus ? Number(x.tahunDiutus) || x.tahunDiutus : null;
          case 'penempatan':
            return x.penempatan === '-' ? null : x.penempatan;
          case 'bulan':
            return x.bulan || null;
          case 'tantangan_kategori':
            return x.tantanganKategori || null;
          case 'kisah_kategori':
            return x.kisahKategori || null;
          default:
            return x.timestampMs;
        }
      };
      const primary = compareSortValues(getVal(a), getVal(b), sortDir);
      if (primary !== 0) return primary;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [
    allEntries,
    searchQuery,
    selectedMonth,
    contentType,
    statusFilter,
    isSuperAdmin,
    genderFilter,
    selectedTantanganCats,
    selectedKisahCats,
    selectedProvinces,
    selectedKabupaten,
    selectedYears,
    sortKey,
    sortDir,
  ]);

  const pagination = useTablePagination(filteredEntries, {
    defaultPageSize: 20,
    resetDeps: [
      searchQuery,
      selectedMonth,
      contentType,
      statusFilter,
      genderFilter,
      selectedTantanganCats.join('|'),
      selectedKisahCats.join('|'),
      selectedProvinces.join('|'),
      selectedKabupaten.join('|'),
      selectedYears.join('|'),
      sortKey,
      sortDir,
    ],
  });

  // Compact summary metrics
  const stats = useMemo(() => {
    let tantanganCount = 0;
    let kisahCount = 0;
    const uniqueDai = new Set<string>();
    filteredEntries.forEach((e) => {
      if (e.hasTantangan) tantanganCount += 1;
      if (e.hasKisah) kisahCount += 1;
      uniqueDai.add(e.daiId.toUpperCase());
    });
    return {
      total: filteredEntries.length,
      tantanganCount,
      kisahCount,
      uniqueDai: uniqueDai.size,
    };
  }, [filteredEntries]);

  const filterFields = useMemo<UnifiedFilterField[]>(() => {
    const fields: UnifiedFilterField[] = [
      {
        type: 'segmented',
        id: 'content-type',
        label: 'Jenis Konten',
        value: contentType,
        defaultValue: 'ALL',
        placement: 'inline',
        options: [
          { value: 'ALL', label: 'Semua' },
          { value: 'tantangan', label: 'Tantangan Dakwah' },
          { value: 'kisah', label: 'Cerita & Kisah' },
        ],
        onChange: (v) => setContentType(v as 'ALL' | 'tantangan' | 'kisah'),
      },
      {
        type: 'multiselect',
        id: 'tantangan-cat',
        label: 'Kategori Tantangan Dakwah',
        values: selectedTantanganCats,
        options: tantanganCatOptions,
        onChange: setSelectedTantanganCats,
        placeholder: 'Pilih kategori tantangan...',
        searchable: true,
        placement: 'popover',
      },
      {
        type: 'multiselect',
        id: 'kisah-cat',
        label: 'Kategori Cerita / Kisah Inspiratif',
        values: selectedKisahCats,
        options: kisahCatOptions,
        onChange: setSelectedKisahCats,
        placeholder: 'Pilih kategori kisah...',
        searchable: true,
        placement: 'popover',
      },
      {
        type: 'multiselect',
        id: 'provinsi',
        label: 'Provinsi Penempatan',
        values: selectedProvinces,
        options: provinceOptions,
        onChange: setSelectedProvinces,
        placeholder: 'Pilih provinsi...',
        searchable: true,
        placement: 'popover',
      },
      {
        type: 'multiselect',
        id: 'kabupaten',
        label: 'Kabupaten / Kota Penempatan',
        values: selectedKabupaten,
        options: kabupatenOptions,
        onChange: setSelectedKabupaten,
        placeholder: 'Pilih kabupaten/kota...',
        searchable: true,
        placement: 'popover',
      },
      {
        type: 'multiselect',
        id: 'tahun-diutus',
        label: 'Tahun Diutus',
        values: selectedYears,
        options: yearOptions,
        onChange: setSelectedYears,
        placeholder: 'Pilih tahun diutus...',
        searchable: true,
        placement: 'popover',
      },
      {
        type: 'select',
        id: 'status-aktif',
        label: 'Status Keaktifan Dai',
        value: statusFilter,
        defaultValue: 'AKTIF',
        placement: 'popover',
        options: [
          { value: 'AKTIF', label: 'Aktif Saja' },
          { value: 'ALL', label: 'Semua Status' },
          { value: 'NONAKTIF', label: 'Nonaktif / Cuti / Purna' },
        ],
        onChange: (v) => setStatusFilter(v as 'ALL' | 'AKTIF' | 'NONAKTIF'),
      },
    ];

    if (isSuperAdmin) {
      fields.push({
        type: 'select',
        id: 'gender',
        label: 'Kategori Dai / Daiyah',
        value: genderFilter,
        defaultValue: 'ALL',
        placement: 'popover',
        options: [
          { value: 'ALL', label: 'Semua (Dai & Daiyah)' },
          { value: 'L', label: 'Dai (Ikhwan)' },
          { value: 'P', label: 'Daiyah (Akhwat)' },
        ],
        onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
      });
    }
    return fields;
  }, [
    contentType,
    selectedTantanganCats,
    tantanganCatOptions,
    selectedKisahCats,
    kisahCatOptions,
    selectedProvinces,
    provinceOptions,
    selectedKabupaten,
    kabupatenOptions,
    selectedYears,
    yearOptions,
    statusFilter,
    isSuperAdmin,
    genderFilter,
  ]);

  const handleResetAllFilters = () => {
    setSearchQuery('');
    setSelectedMonth('ALL');
    setContentType('ALL');
    setSelectedTantanganCats([]);
    setSelectedKisahCats([]);
    setSelectedProvinces([]);
    setSelectedKabupaten([]);
    setSelectedYears([]);
    setStatusFilter('AKTIF');
    setGenderFilter('ALL');
  };

  // CSV Export — STRICTLY EXCLUDES evaluasi_pribadi
  const handleExportCsv = () => {
    if (filteredEntries.length === 0) {
      onToast('Tidak ada data kisah atau tantangan untuk diekspor.');
      return;
    }
    const headers = [
      'No',
      'Bulan Laporan',
      'ID Dai',
      'Nama Dai',
      'Nomor WA',
      'Penempatan',
      'Provinsi',
      'Kabupaten/Kota',
      'Tahun Diutus',
      'Kategori Tantangan Dakwah',
      'Judul Tantangan Dakwah',
      'Uraian Tantangan Dakwah',
      'Kategori Cerita / Kisah Inspiratif',
      'Judul Cerita / Kisah Inspiratif',
      'Uraian Cerita / Kisah Inspiratif',
    ];
    const rows = filteredEntries.map((e, i) =>
      [
        String(i + 1),
        e.bulan,
        e.daiId,
        e.nama,
        e.whatsapp,
        e.penempatan,
        e.provinsi,
        e.kabupaten,
        e.tahunDiutus,
        e.tantanganKategori,
        e.tantanganJudul,
        e.tantanganUraian,
        e.kisahKategori,
        e.kisahJudul,
        e.kisahUraian,
      ]
        .map(escapeCsvCell)
        .join(',')
    );
    const csv = `\uFEFF${headers.map(escapeCsvCell).join(',')}\n${rows.join('\n')}`;
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    const suffix = selectedMonth === 'ALL' ? 'Semua_Bulan' : selectedMonth.replace(/\s+/g, '_');
    a.download = `Kisah_Tantangan_Dakwah_SAPADAI_${suffix}.csv`;
    a.click();
    URL.revokeObjectURL(url);
    onToast(`Berhasil mengekspor ${filteredEntries.length} catatan Kisah & Tantangan Dakwah ke CSV.`);
  };

  // Excel (.xlsx) Export — STRICTLY EXCLUDES evaluasi_pribadi
  const handleExportExcel = () => {
    if (filteredEntries.length === 0) {
      onToast('Tidak ada data kisah atau tantangan untuk diekspor.');
      return;
    }
    const headers = [
      'No',
      'Bulan Laporan',
      'ID Dai',
      'Nama Dai',
      'Nomor WA',
      'Penempatan',
      'Provinsi',
      'Kabupaten/Kota',
      'Tahun Diutus',
      'Kategori Tantangan Dakwah',
      'Judul Tantangan Dakwah',
      'Uraian Tantangan Dakwah',
      'Kategori Cerita / Kisah Inspiratif',
      'Judul Cerita / Kisah Inspiratif',
      'Uraian Cerita / Kisah Inspiratif',
    ];
    const rows = filteredEntries.map((e, i) => [
      i + 1,
      e.bulan,
      e.daiId,
      e.nama,
      e.whatsapp,
      e.penempatan,
      e.provinsi,
      e.kabupaten,
      e.tahunDiutus,
      e.tantanganKategori,
      e.tantanganJudul,
      e.tantanganUraian,
      e.kisahKategori,
      e.kisahJudul,
      e.kisahUraian,
    ]);
    const suffix = selectedMonth === 'ALL' ? 'Semua_Bulan' : selectedMonth.replace(/\s+/g, '_');
    exportRowsToExcel({
      filename: `Kisah_Tantangan_Dakwah_SAPADAI_${suffix}.xlsx`,
      sheetName: 'Kisah_Dakwah',
      headers,
      rows,
    });
    onToast(`Berhasil mengekspor ${filteredEntries.length} catatan Kisah & Tantangan Dakwah ke Excel (.xlsx).`);
  };

  // PDF Export — STRICTLY EXCLUDES evaluasi_pribadi
  const handleExportPdf = () => {
    if (filteredEntries.length === 0) {
      onToast('Tidak ada data kisah atau tantangan untuk dicetak ke PDF.');
      return;
    }
    const periodeLabel = selectedMonth === 'ALL' ? 'Semua Periode Bulan' : `Periode ${selectedMonth}`;
    const headers = [
      'No',
      'Bulan',
      'Dai / Penempatan',
      'Tantangan Dakwah',
      'Cerita Unik / Kisah Inspiratif',
    ];
    const rows = filteredEntries.map((e, i) => {
      const tantanganText = e.hasTantangan
        ? [
            e.tantanganKategori ? `[${e.tantanganKategori}]` : '',
            e.tantanganJudul || '',
            e.tantanganUraian || '',
          ]
            .filter(Boolean)
            .join('\n')
        : '-';
      const kisahText = e.hasKisah
        ? [
            e.kisahKategori ? `[${e.kisahKategori}]` : '',
            e.kisahJudul || '',
            e.kisahUraian || '',
          ]
            .filter(Boolean)
            .join('\n')
        : '-';
      return [
        i + 1,
        e.bulan,
        `${e.nama} (${e.daiId})\n${e.penempatan}${e.tahunDiutus ? `\nThn Diutus: ${e.tahunDiutus}` : ''}`,
        tantanganText,
        kisahText,
      ];
    });
    exportRowsToPdf({
      title: 'Kisah & Cerita Dakwah — SAPADAI',
      subtitle: `${periodeLabel} · ${scopeLabel}`,
      headers,
      rows,
      orientation: 'landscape',
      columnWidths: ['28px', '72px', '145px', '260px', '260px'],
      summaryBadges: [
        { label: 'Total Catatan', value: formatNumberId(stats.total) },
        { label: 'Tantangan Dakwah', value: formatNumberId(stats.tantanganCount) },
        { label: 'Kisah Inspiratif', value: formatNumberId(stats.kisahCount) },
        { label: 'Kontributor', value: formatNumberId(stats.uniqueDai) },
      ],
    });
    onToast(`Menyiapkan dokumen PDF untuk ${filteredEntries.length} catatan Kisah & Cerita Dakwah...`);
  };

  const handleCopyText = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text);
      onToast(`${label} berhasil disalin.`);
    } catch {
      onToast('Gagal menyalin teks ke clipboard.');
    }
  };

  const buildCopyBlock = (entry: KisahStoryEntry, part: 'tantangan' | 'kisah' | 'both'): string => {
    const header = [
      `Nama: ${entry.nama} (${entry.daiId})`,
      `Penempatan: ${entry.penempatan}`,
      entry.tahunDiutus ? `Tahun Diutus: ${entry.tahunDiutus}` : '',
      entry.whatsapp ? `Nomor WA: ${entry.whatsapp}` : '',
      `Bulan Laporan: ${entry.bulan}`,
    ]
      .filter(Boolean)
      .join('\n');

    const sections: string[] = [header];
    if ((part === 'tantangan' || part === 'both') && entry.hasTantangan) {
      sections.push(
        [
          '--- TANTANGAN DAKWAH ---',
          entry.tantanganKategori ? `Kategori: ${entry.tantanganKategori}` : '',
          entry.tantanganJudul ? `Judul: ${entry.tantanganJudul}` : '',
          entry.tantanganUraian || '',
        ]
          .filter(Boolean)
          .join('\n')
      );
    }
    if ((part === 'kisah' || part === 'both') && entry.hasKisah) {
      sections.push(
        [
          '--- CERITA UNIK / KISAH INSPIRATIF ---',
          entry.kisahKategori ? `Kategori: ${entry.kisahKategori}` : '',
          entry.kisahJudul ? `Judul: ${entry.kisahJudul}` : '',
          entry.kisahUraian || '',
        ]
          .filter(Boolean)
          .join('\n')
      );
    }
    return sections.join('\n\n');
  };

  const scopeLabel =
    role === 'admin'
      ? 'Dai (Ikhwan)'
      : role === 'admin_muslimah'
        ? 'Daiyah (Akhwat)'
        : role === 'admin_viewer'
          ? 'Mode Pemantau (Lihat & Unduh Saja)'
          : 'Seluruh Dai & Daiyah';

  const showTantanganCol = contentType !== 'kisah';
  const showKisahCol = contentType !== 'tantangan';

  return (
    <div className="space-y-4">
      {/* Header & Compact KPI Strip */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-lg sm:text-xl font-bold tracking-tight">
                Kisah &amp; Cerita Dakwah
              </h1>
              <span
                className="text-[11px] font-semibold px-2.5 py-0.5 rounded-md border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                {scopeLabel}
              </span>
            </div>
            <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
              Kumpulan catatan <strong>Tantangan Dakwah</strong> dan{' '}
              <strong>Cerita Unik / Kisah Inspiratif</strong> dari laporan kinerja bulanan di lapangan.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={openSettingsModal}
                className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
              >
                <Settings2 className="w-3.5 h-3.5" />
                Atur Kategori
              </button>
            )}
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
            <button
              type="button"
              onClick={handleExportCsv}
              className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
              title="Unduh data Kisah & Tantangan Dakwah dalam format CSV"
            >
              <Download className="w-3.5 h-3.5" />
              CSV
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
              title="Unduh data Kisah & Tantangan Dakwah dalam format Microsoft Excel (.xlsx)"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
              Excel
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="btn-primary text-xs py-2 px-3 inline-flex items-center gap-1.5"
              title="Cetak atau simpan data Kisah & Tantangan Dakwah sebagai PDF"
            >
              <FileText className="w-3.5 h-3.5" />
              PDF
            </button>
          </div>
        </div>

        {/* Metric Strip */}
        <div
          className="grid grid-cols-2 lg:grid-cols-4 gap-3 pt-3 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div
            className="p-3 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Total Catatan Tampil
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatNumberId(stats.total)}
            </div>
          </div>
          <div
            className="p-3 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] text-amber-700 dark:text-amber-400 font-semibold">
              Tantangan Dakwah
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatNumberId(stats.tantanganCount)}
            </div>
          </div>
          <div
            className="p-3 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
              Cerita Unik / Kisah Inspiratif
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatNumberId(stats.kisahCount)}
            </div>
          </div>
          <div
            className="p-3 rounded-xl border"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Dai / Daiyah Kontributor
            </div>
            <div className="text-xl font-bold tabular-nums mt-0.5">
              {formatNumberId(stats.uniqueDai)}
            </div>
          </div>
        </div>
      </div>

      {/* Unified Filter, Search & Sort Bar */}
      <UnifiedFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari nama, ID, nomor WA, wilayah, tahun diutus, kategori, judul, atau isi kisah..."
        enableKelompokFilter
        fields={filterFields}
        leadingSlot={
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="input-field text-xs py-2 min-w-[148px]"
            aria-label="Filter bulan laporan"
          >
            <option value="ALL">Semua Bulan</option>
            {monthOptions.map((m) => (
              <option key={m} value={m}>
                {m}
              </option>
            ))}
          </select>
        }
        trailingSlot={
          <div
            className="inline-flex items-center rounded-xl border p-0.5"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'table' ? 'shadow-sm' : 'opacity-70 hover:opacity-100'
              }`}
              style={
                viewMode === 'table'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
              title="Tampilan Tabel"
            >
              <Table2 className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Tabel</span>
            </button>
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer ${
                viewMode === 'cards' ? 'shadow-sm' : 'opacity-70 hover:opacity-100'
              }`}
              style={
                viewMode === 'cards'
                  ? { backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }
                  : { color: 'var(--text-secondary)' }
              }
              title="Tampilan Kartu Baca"
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Kartu</span>
            </button>
          </div>
        }
        sort={{
          options: [
            { value: 'terbaru', label: 'Waktu Laporan' },
            { value: 'nama', label: 'Nama Dai' },
            { value: 'id', label: 'ID Dai' },
            { value: 'tahun', label: 'Tahun Diutus' },
            { value: 'penempatan', label: 'Wilayah Penempatan' },
            { value: 'bulan', label: 'Bulan Laporan' },
            { value: 'tantangan_kategori', label: 'Kategori Tantangan' },
            { value: 'kisah_kategori', label: 'Kategori Kisah' },
          ],
          sortKey,
          sortDir,
          onChangeKey: (k) => {
            const nextKey = k as KisahSortKey;
            setSortKey(nextKey);
            setSortDir(nextKey === 'terbaru' || nextKey === 'tahun' ? 'desc' : 'asc');
          },
          onToggleDir: () => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc')),
        }}
        resultCount={filteredEntries.length}
        totalCount={allEntries.length}
        resultLabel="catatan"
        onResetAll={handleResetAllFilters}
      />

      {/* Main Content: Loading / Empty / Table / Cards */}
      {isLoading && allEntries.length === 0 ? (
        <div className="surface-card p-12 flex items-center justify-center">
          <SmartLoader size="md" label="Memuat kisah dan tantangan dakwah..." context="kisah-cerita" />
        </div>
      ) : filteredEntries.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <BookOpen className="w-9 h-9 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
          <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Belum ada catatan Tantangan Dakwah atau Kisah Inspiratif yang cocok
          </div>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
            {allEntries.length === 0
              ? 'Catatan akan muncul otomatis setelah Dai / Daiyah mengisi bagian Tantangan Dakwah atau Cerita Unik / Kisah Inspiratif pada Laporan Kinerja.'
              : 'Coba ubah kata kunci pencarian atau reset filter kategori, wilayah penempatan, maupun tahun diutus.'}
          </p>
        </div>
      ) : viewMode === 'table' ? (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <th className="py-3 px-3 w-10 text-center">No</th>
                  <th className="py-3 px-3 min-w-[180px]">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort('nama', 'asc')}
                      className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <span>Nama &amp; ID Dai</span>
                      <SortIndicatorIcon active={sortKey === 'nama'} direction={sortDir} />
                    </button>
                  </th>
                  <th className="py-3 px-3 min-w-[140px]">Nomor WA</th>
                  <th className="py-3 px-3 min-w-[190px]">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort('penempatan', 'asc')}
                      className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <span>Penempatan</span>
                      <SortIndicatorIcon active={sortKey === 'penempatan'} direction={sortDir} />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap text-center">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort('tahun', 'desc')}
                      className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <span>Tahun Diutus</span>
                      <SortIndicatorIcon active={sortKey === 'tahun'} direction={sortDir} />
                    </button>
                  </th>
                  <th className="py-3 px-3 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => toggleColumnSort('bulan', 'desc')}
                      className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                    >
                      <span>Bulan</span>
                      <SortIndicatorIcon active={sortKey === 'bulan'} direction={sortDir} />
                    </button>
                  </th>
                  {showTantanganCol && (
                    <th className="py-3 px-3 min-w-[270px]">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort('tantangan_kategori', 'asc')}
                        className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                      >
                        <span>Tantangan Dakwah</span>
                        <SortIndicatorIcon
                          active={sortKey === 'tantangan_kategori'}
                          direction={sortDir}
                        />
                      </button>
                    </th>
                  )}
                  {showKisahCol && (
                    <th className="py-3 px-3 min-w-[270px]">
                      <button
                        type="button"
                        onClick={() => toggleColumnSort('kisah_kategori', 'asc')}
                        className="inline-flex items-center gap-1 hover:opacity-80 cursor-pointer"
                      >
                        <span>Cerita Unik / Kisah Inspiratif</span>
                        <SortIndicatorIcon
                          active={sortKey === 'kisah_kategori'}
                          direction={sortDir}
                        />
                      </button>
                    </th>
                  )}
                  <th className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {pagination.paginatedItems.map((entry, idx) => {
                  const rowNum = pagination.startIndex + idx + 1;
                  const waHref = entry.whatsapp ? getWhatsAppUrl(entry.whatsapp) : '';
                  return (
                    <tr
                      key={entry.id}
                      className="align-top hover:bg-black/[0.02] dark:hover:bg-white/[0.02] transition-colors"
                    >
                      <td
                        className="py-3 px-3 text-center tabular-nums font-medium"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        {rowNum}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {entry.nama}
                        </div>
                        <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {entry.daiId}
                          {!entry.statusAktif && (
                            <span className="ml-1.5 text-rose-600 font-sans font-semibold">
                              · {entry.statusLabel}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {entry.whatsapp ? (
                          <div className="flex items-center gap-1.5">
                            <a
                              href={waHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono tabular-nums font-semibold text-emerald-700 dark:text-emerald-400 hover:underline"
                              title="Buka WhatsApp"
                            >
                              <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                              <span>{entry.whatsapp}</span>
                            </a>
                            <button
                              type="button"
                              onClick={() => handleCopyText(entry.whatsapp, 'Nomor WA')}
                              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="Salin nomor WA"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>-</span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        <div className="leading-snug" style={{ color: 'var(--text-primary)' }}>
                          {entry.penempatan || '-'}
                        </div>
                      </td>
                      <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums font-semibold">
                        {entry.tahunDiutus || <span style={{ color: 'var(--text-muted)' }}>-</span>}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {entry.bulan || '-'}
                        </div>
                        <div className="text-[10px] tabular-nums mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {formatIndoDateTimeShort(entry.record.timestamp)}
                        </div>
                      </td>
                      {showTantanganCol && (
                        <td className="py-3 px-3">
                          {entry.hasTantangan ? (
                            <div className="space-y-1">
                              {entry.tantanganKategori && (
                                <div className="text-[10px] font-bold uppercase tracking-wide text-amber-700 dark:text-amber-400">
                                  {entry.tantanganKategori}
                                </div>
                              )}
                              {entry.tantanganJudul && (
                                <div className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                                  {entry.tantanganJudul}
                                </div>
                              )}
                              {entry.tantanganUraian && (
                                <p
                                  className="text-[11px] leading-relaxed"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  {truncateText(entry.tantanganUraian, 140)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                          )}
                        </td>
                      )}
                      {showKisahCol && (
                        <td className="py-3 px-3">
                          {entry.hasKisah ? (
                            <div className="space-y-1">
                              {entry.kisahKategori && (
                                <div className="text-[10px] font-bold uppercase tracking-wide text-emerald-700 dark:text-emerald-400">
                                  {entry.kisahKategori}
                                </div>
                              )}
                              {entry.kisahJudul && (
                                <div className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                                  {entry.kisahJudul}
                                </div>
                              )}
                              {entry.kisahUraian && (
                                <p
                                  className="text-[11px] leading-relaxed"
                                  style={{ color: 'var(--text-secondary)' }}
                                >
                                  {truncateText(entry.kisahUraian, 140)}
                                </p>
                              )}
                            </div>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                          )}
                        </td>
                      )}
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setActiveEntry(entry)}
                            className="btn-secondary text-[11px] py-1.5 px-2.5 inline-flex items-center gap-1"
                            title="Baca lengkap"
                          >
                            <Eye className="w-3.5 h-3.5" />
                            Baca
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              handleCopyText(buildCopyBlock(entry, 'both'), `Catatan ${entry.nama}`)
                            }
                            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                            title="Salin Tantangan & Kisah"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <TablePagination
            page={pagination.page}
            totalPages={pagination.totalPages}
            totalItems={pagination.totalItems}
            pageSize={pagination.pageSize}
            startIndex={pagination.startIndex}
            endIndex={pagination.endIndex}
            onPageChange={pagination.setPage}
            onPageSizeChange={pagination.setPageSize}
            itemLabel="catatan"
          />
        </div>
      ) : (
        <div className="space-y-4">
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {pagination.paginatedItems.map((entry) => {
              const waHref = entry.whatsapp ? getWhatsAppUrl(entry.whatsapp) : '';
              return (
                <article
                  key={entry.id}
                  className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                >
                  <div className="space-y-3">
                    {/* Card Header */}
                    <div
                      className="flex items-start justify-between gap-3 pb-3 border-b"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h3 className="text-sm font-bold leading-snug">{entry.nama}</h3>
                          <span
                            className="text-[11px] font-mono"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {entry.daiId}
                          </span>
                        </div>
                        <div
                          className="text-xs mt-1 flex items-center gap-1.5 flex-wrap"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          <MapPin className="w-3.5 h-3.5 shrink-0 opacity-70" />
                          <span>{entry.penempatan || '-'}</span>
                          {entry.tahunDiutus && (
                            <span className="tabular-nums font-semibold">
                              · Diutus {entry.tahunDiutus}
                            </span>
                          )}
                        </div>
                      </div>
                      <div className="text-right shrink-0">
                        <div className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                          {entry.bulan}
                        </div>
                        {entry.whatsapp && (
                          <a
                            href={waHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="text-[11px] font-mono tabular-nums inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 hover:underline mt-0.5"
                          >
                            <MessageCircle className="w-3 h-3" />
                            {entry.whatsapp}
                          </a>
                        )}
                      </div>
                    </div>

                    {/* Tantangan Dakwah */}
                    {showTantanganCol && entry.hasTantangan && (
                      <div
                        className="p-3 rounded-xl border space-y-1"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                            Tantangan Dakwah
                          </span>
                          {entry.tantanganKategori && (
                            <span
                              className="text-[10px] font-semibold"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {entry.tantanganKategori}
                            </span>
                          )}
                        </div>
                        {entry.tantanganJudul && (
                          <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                            {entry.tantanganJudul}
                          </div>
                        )}
                        {entry.tantanganUraian && (
                          <p
                            className="text-xs leading-relaxed whitespace-pre-wrap"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {truncateText(entry.tantanganUraian, 260)}
                          </p>
                        )}
                      </div>
                    )}

                    {/* Cerita Unik / Kisah Inspiratif */}
                    {showKisahCol && entry.hasKisah && (
                      <div
                        className="p-3 rounded-xl border space-y-1"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2 flex-wrap">
                          <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                            Cerita Unik / Kisah Inspiratif
                          </span>
                          {entry.kisahKategori && (
                            <span
                              className="text-[10px] font-semibold"
                              style={{ color: 'var(--text-secondary)' }}
                            >
                              {entry.kisahKategori}
                            </span>
                          )}
                        </div>
                        {entry.kisahJudul && (
                          <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                            {entry.kisahJudul}
                          </div>
                        )}
                        {entry.kisahUraian && (
                          <p
                            className="text-xs leading-relaxed whitespace-pre-wrap"
                            style={{ color: 'var(--text-secondary)' }}
                          >
                            {truncateText(entry.kisahUraian, 260)}
                          </p>
                        )}
                      </div>
                    )}
                  </div>

                  {/* Card Footer */}
                  <div
                    className="flex items-center justify-between gap-2 pt-2.5 border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      Masuk: {formatIndoDateTimeShort(entry.record.timestamp)}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() =>
                          handleCopyText(buildCopyBlock(entry, 'both'), `Catatan ${entry.nama}`)
                        }
                        className="btn-secondary text-[11px] py-1.5 px-2.5 inline-flex items-center gap-1"
                      >
                        <Copy className="w-3 h-3" />
                        Salin
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveEntry(entry)}
                        className="btn-primary text-[11px] py-1.5 px-2.5 inline-flex items-center gap-1"
                      >
                        <Eye className="w-3 h-3" />
                        Baca Lengkap
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          <div className="surface-card overflow-hidden">
            <TablePagination
              page={pagination.page}
              totalPages={pagination.totalPages}
              totalItems={pagination.totalItems}
              pageSize={pagination.pageSize}
              startIndex={pagination.startIndex}
              endIndex={pagination.endIndex}
              onPageChange={pagination.setPage}
              onPageSizeChange={pagination.setPageSize}
              itemLabel="catatan"
            />
          </div>
        </div>
      )}

      {/* Full Reader Modal — STRICTLY NO evaluasi_pribadi */}
      <AppModal
        open={Boolean(activeEntry)}
        onClose={() => setActiveEntry(null)}
        maxWidthClass="max-w-2xl"
        title={activeEntry ? `${activeEntry.nama} (${activeEntry.daiId})` : ''}
        subtitle={
          activeEntry
            ? `${activeEntry.penempatan}${
                activeEntry.tahunDiutus ? ` · Tahun Diutus ${activeEntry.tahunDiutus}` : ''
              } · Laporan ${activeEntry.bulan}`
            : ''
        }
        footer={
          activeEntry ? (
            <div className="flex flex-wrap items-center justify-between gap-2 w-full">
              <div className="flex flex-wrap items-center gap-2">
                {activeEntry.hasTantangan && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(buildCopyBlock(activeEntry, 'tantangan'), 'Tantangan Dakwah')
                    }
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Tantangan
                  </button>
                )}
                {activeEntry.hasKisah && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(buildCopyBlock(activeEntry, 'kisah'), 'Kisah Inspiratif')
                    }
                    className="btn-secondary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Kisah
                  </button>
                )}
                {activeEntry.hasTantangan && activeEntry.hasKisah && (
                  <button
                    type="button"
                    onClick={() =>
                      handleCopyText(buildCopyBlock(activeEntry, 'both'), 'Tantangan & Kisah')
                    }
                    className="btn-primary text-xs py-1.5 px-3 inline-flex items-center gap-1.5"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Keduanya
                  </button>
                )}
              </div>
              <button
                type="button"
                onClick={() => setActiveEntry(null)}
                className="btn-secondary text-xs py-1.5 px-3"
              >
                Tutup
              </button>
            </div>
          ) : null
        }
      >
        {activeEntry && (
          <div className="space-y-4 text-xs">
            {/* Dai Meta Bar */}
            <div
              className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 p-3 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Nomor WhatsApp
                </div>
                {activeEntry.whatsapp ? (
                  <a
                    href={getWhatsAppUrl(activeEntry.whatsapp)}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="font-mono tabular-nums font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1 mt-0.5 hover:underline"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    {activeEntry.whatsapp}
                  </a>
                ) : (
                  <div className="font-semibold mt-0.5">-</div>
                )}
              </div>
              <div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Tahun Diutus
                </div>
                <div className="font-bold tabular-nums mt-0.5">
                  {activeEntry.tahunDiutus || '-'}
                </div>
              </div>
              <div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Waktu Laporan Masuk
                </div>
                <div className="font-semibold tabular-nums mt-0.5">
                  {formatIndoDateTimeShort(activeEntry.record.timestamp)}
                </div>
              </div>
            </div>

            {/* Full Tantangan Dakwah */}
            {activeEntry.hasTantangan && (
              <div
                className="p-4 rounded-xl border space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                    Tantangan Dakwah
                  </span>
                  {activeEntry.tantanganKategori && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {activeEntry.tantanganKategori}
                    </span>
                  )}
                </div>
                {activeEntry.tantanganJudul && (
                  <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {activeEntry.tantanganJudul}
                  </h4>
                )}
                <p
                  className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeEntry.tantanganUraian || '-'}
                </p>
              </div>
            )}

            {/* Full Cerita Unik / Kisah Inspiratif */}
            {activeEntry.hasKisah && (
              <div
                className="p-4 rounded-xl border space-y-2"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1">
                    <Sparkles className="w-3.5 h-3.5" />
                    Cerita Unik / Kisah Inspiratif
                  </span>
                  {activeEntry.kisahKategori && (
                    <span
                      className="text-[11px] font-semibold px-2 py-0.5 rounded-md border"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {activeEntry.kisahKategori}
                    </span>
                  )}
                </div>
                {activeEntry.kisahJudul && (
                  <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    {activeEntry.kisahJudul}
                  </h4>
                )}
                <p
                  className="text-xs sm:text-[13px] leading-relaxed whitespace-pre-wrap"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {activeEntry.kisahUraian || '-'}
                </p>
              </div>
            )}
          </div>
        )}
      </AppModal>

      {/* Super Admin Category & Character Length Settings Modal */}
      {isSuperAdmin && (
        <AppModal
          open={settingsOpen}
          onClose={() => setSettingsOpen(false)}
          maxWidthClass="max-w-3xl"
          title="Pengaturan Kategori & Batas Karakter Uraian"
          subtitle="Diterapkan ke formulir Laporan Kinerja dan filter menu Kisah & Cerita"
          footer={
            <div className="flex items-center justify-end gap-2 w-full">
              <button
                type="button"
                onClick={() => setSettingsOpen(false)}
                className="btn-secondary text-xs py-2 px-3.5"
              >
                Batal
              </button>
              <button
                type="button"
                disabled={savingSettings}
                onClick={handleSaveSettings}
                className="btn-primary text-xs py-2 px-4 inline-flex items-center gap-1.5"
              >
                <Save className="w-3.5 h-3.5" />
                {savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}
              </button>
            </div>
          }
        >
          <div className="space-y-4">
            <div
              className="p-3.5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-2.5"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Minimal Karakter Teks Uraian &amp; Evaluasi
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Berlaku untuk isian paragraf Evaluasi Pribadi, Uraian Tantangan Dakwah, dan Uraian Kisah Inspiratif (default 50 karakter).
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <NumericInput
                  min={0}
                  max={2000}
                  emptyFallback={0}
                  value={draftMinChars}
                  onValueChange={setDraftMinChars}
                  className="input-field w-24 text-xs text-center font-bold tabular-nums"
                />
                <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  karakter
                </span>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {(
                [
                  {
                    group: 'tantangan' as const,
                    title: 'Kategori Tantangan Dakwah',
                    items: draftTantanganCats,
                    setItems: setDraftTantanganCats,
                    draft: newTantanganInput,
                    setDraft: setNewTantanganInput,
                    placeholder: 'Tambah kategori tantangan...',
                  },
                  {
                    group: 'kisah' as const,
                    title: 'Kategori Cerita Unik / Kisah Inspiratif',
                    items: draftKisahCats,
                    setItems: setDraftKisahCats,
                    draft: newKisahInput,
                    setDraft: setNewKisahInput,
                    placeholder: 'Tambah kategori kisah...',
                  },
                ] as const
              ).map((cfg) => (
                <div
                  key={cfg.group}
                  className="p-3.5 rounded-xl border space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {cfg.title}
                    </span>
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {cfg.items.length} item
                    </span>
                  </div>

                  <div className="flex gap-1.5">
                    <input
                      type="text"
                      value={cfg.draft}
                      onChange={(e) => cfg.setDraft(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          const clean = cfg.draft.trim();
                          if (!clean) return;
                          if (cfg.items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
                            onToast(`Kategori "${clean}" sudah ada.`);
                            return;
                          }
                          cfg.setItems([...cfg.items, clean]);
                          cfg.setDraft('');
                        }
                      }}
                      placeholder={cfg.placeholder}
                      className="input-field text-xs flex-1"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const clean = cfg.draft.trim();
                        if (!clean) return;
                        if (cfg.items.some((x) => x.toLowerCase() === clean.toLowerCase())) {
                          onToast(`Kategori "${clean}" sudah ada.`);
                          return;
                        }
                        cfg.setItems([...cfg.items, clean]);
                        cfg.setDraft('');
                      }}
                      className="btn-primary text-xs px-2.5 py-1.5 inline-flex items-center gap-1 shrink-0"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Tambah
                    </button>
                  </div>

                  <div className="space-y-1.5 max-h-64 overflow-y-auto pr-1">
                    {cfg.items.length === 0 ? (
                      <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                        Belum ada kategori.
                      </div>
                    ) : (
                      cfg.items.map((cat, idx) => {
                        const isEditing =
                          editingCat?.group === cfg.group && editingCat.index === idx;
                        return (
                          <div
                            key={`${cfg.group}-${idx}-${cat}`}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                            }}
                          >
                            {isEditing ? (
                              <div className="flex items-center gap-1 flex-1">
                                <input
                                  type="text"
                                  value={editingCat.value}
                                  onChange={(e) =>
                                    setEditingCat({ ...editingCat, value: e.target.value })
                                  }
                                  onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                      e.preventDefault();
                                      const clean = editingCat.value.trim();
                                      if (!clean) return;
                                      const next = [...cfg.items];
                                      next[idx] = clean;
                                      cfg.setItems(next);
                                      setEditingCat(null);
                                    } else if (e.key === 'Escape') {
                                      setEditingCat(null);
                                    }
                                  }}
                                  className="input-field text-xs py-1 flex-1"
                                  autoFocus
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    const clean = editingCat.value.trim();
                                    if (!clean) return;
                                    const next = [...cfg.items];
                                    next[idx] = clean;
                                    cfg.setItems(next);
                                    setEditingCat(null);
                                  }}
                                  className="p-1 rounded text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                                  title="Simpan"
                                >
                                  <Check className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setEditingCat(null)}
                                  className="p-1 rounded hover:bg-black/5 cursor-pointer"
                                  style={{ color: 'var(--text-muted)' }}
                                  title="Batal"
                                >
                                  <X className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            ) : (
                              <>
                                <span className="truncate font-medium">
                                  <span
                                    className="tabular-nums mr-1.5"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {idx + 1}.
                                  </span>
                                  {cat}
                                </span>
                                <div className="flex items-center gap-0.5 shrink-0">
                                  <button
                                    type="button"
                                    disabled={idx === 0}
                                    onClick={() => cfg.setItems(moveItem(cfg.items, idx, -1))}
                                    className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                                    title="Naikkan"
                                  >
                                    <ArrowUp className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={idx === cfg.items.length - 1}
                                    onClick={() => cfg.setItems(moveItem(cfg.items, idx, 1))}
                                    className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                                    title="Turunkan"
                                  >
                                    <ArrowDown className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setEditingCat({ group: cfg.group, index: idx, value: cat })
                                    }
                                    className="p-1 rounded hover:bg-black/5 cursor-pointer"
                                    style={{ color: 'var(--text-secondary)' }}
                                    title="Ubah"
                                  >
                                    <Pencil className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() =>
                                      cfg.setItems(cfg.items.filter((_, i) => i !== idx))
                                    }
                                    className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                    title="Hapus"
                                  >
                                    <Trash2 className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        </AppModal>
      )}
    </div>
  );
};
