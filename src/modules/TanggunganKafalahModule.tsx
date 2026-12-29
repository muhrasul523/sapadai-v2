import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Building2,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  HeartHandshake,
  Lock,
  MapPin,
  MinusCircle,
  Pencil,
  Plus,
  PlusCircle,
  RefreshCw,
  Scissors,
  Search,
  Settings,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  X,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { SearchableSelect, type SearchableOption } from '../components/WilayahPicker';
import { sortProvinsiByCode, wilayahService, type WilayahMaster } from '../services/wilayahService';
import type {
  AuthRole,
  KafalahTanggunganCategory,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  PersaudaraanTingkat,
  TerminOptionItem,
  UserAccount,
} from '../types/sapadai';
import {
  exportToCSV,
  formatNumberId,
  formatRupiah,
  sanitizeWholeNumberText,
} from '../utils/formatters';
import {
  CATEGORY_META_MAP,
  KAFALAH_TANGGUNGAN_CATEGORIES,
  clampDayOfMonth,
  closeRuleBeforeMonth,
  compareYearMonth,
  countInclusiveMonths,
  describeRuleValidityForMonth,
  formatRulePeriodLabel,
  formatRupiahInputValue,
  formatTerminDateRange,
  formatTerminOptionLabel,
  formatYearMonthId,
  formatYearMonthShortId,
  getCurrentYearMonth,
  getMonthOptions,
  getYearOptions,
  isRuleActiveInMonth,
  matchTerminOptionForRule,
  parseRupiahInput,
  parseYearMonth,
  resolveDaiMonthKafalahRules,
  shiftYearMonth,
  toYearMonth,
  type DaiMonthlyKafalahSummary,
} from '../utils/kafalahTanggunganHelpers';
import { getCanonicalDaiName, isActiveDaiStatus } from '../utils/kinerjaHelpers';
import {
  downloadKafalahFlatTemplate,
  parseKafalahExcelWorkbook,
  type KafalahImportParseResult,
} from '../utils/kafalahImportHelper';

interface TanggunganKafalahModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  rules: KafalahTanggunganRule[];
  config: KafalahTanggunganConfig;
  isLoading?: boolean;
  onSaveRules: (
    items: KafalahTanggunganRule | KafalahTanggunganRule[],
    options?: { dedupeByKey?: boolean; skipReturnItems?: boolean }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteRule: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveConfig?: (
    nextConfig: KafalahTanggunganConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  onRefresh?: () => Promise<void>;
  onToast: (msg: string) => void;
}

type MainTab = 'rekap' | 'daftar' | 'pengaturan';
type PeriodMode = 'seterusnya' | 'satu_bulan' | 'rentang';

interface DaiMatrixRow {
  user: UserAccount;
  nama: string;
  wilayah: string;
  provinsi: string;
  kabupaten: string;
  unitPenempatan: string;
  penempatanUtama: string;
  penempatanSub: string;
  penempatanLengkap: string;
  summary: DaiMonthlyKafalahSummary;
}

const MONTH_OPTIONS = getMonthOptions();

export const TanggunganKafalahModule: React.FC<TanggunganKafalahModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  rules,
  config,
  isLoading = false,
  onSaveRules,
  onDeleteRule,
  onSaveConfig,
  onRefresh,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const isAdminIkhwan = role === 'admin';
  const isAdminMuslimah = role === 'admin_muslimah';
  const isAllowedRole = isSuperAdmin || isAdminIkhwan || isAdminMuslimah;

  const canEdit =
    isSuperAdmin ||
    (isAdminIkhwan && Boolean(config.allowAdminEdit)) ||
    (isAdminMuslimah && Boolean(config.allowAdminMuslimahEdit));

  // State bulan aktif yang sedang dilihat / dikelola (YYYY-MM)
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getCurrentYearMonth());
  const [activeTab, setActiveTab] = useState<MainTab>('rekap');

  // Filter bersama
  const [search, setSearch] = useState('');
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [wilayahFilter, setWilayahFilter] = useState<string>('ALL');
  const [categoryFilter, setCategoryFilter] = useState<'ALL' | 'HAS_ANY' | KafalahTanggunganCategory>('ALL');
  const [daftarScope, setDaftarScope] = useState<'active_month' | 'all_history'>('active_month');
  const [refreshing, setRefreshing] = useState(false);

  // Master wilayah resmi Kemendagri (untuk Persaudaraan DPW / DPD)
  const [wilayahMaster, setWilayahMaster] = useState<WilayahMaster | null>(null);
  useEffect(() => {
    let active = true;
    wilayahService
      .loadMaster()
      .then((m) => {
        if (active) setWilayahMaster(m);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  // Modal Kelola 1 Dai
  const [manageDaiId, setManageDaiId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [stoppingRuleId, setStoppingRuleId] = useState<string | null>(null);

  // Modal Tambah / Edit Aturan
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingRuleId, setEditingRuleId] = useState<string | null>(null);
  const [splitSourceRule, setSplitSourceRule] = useState<KafalahTanggunganRule | null>(null);
  const [formDaiId, setFormDaiId] = useState<string>('');
  const [formKategori, setFormKategori] = useState<KafalahTanggunganCategory>('tanggungan');
  const [formBulanMulai, setFormBulanMulai] = useState<string>(selectedMonth);
  const [formPeriodMode, setFormPeriodMode] = useState<PeriodMode>('seterusnya');
  const [formBulanSelesai, setFormBulanSelesai] = useState<string>(selectedMonth);
  const [formNominalText, setFormNominalText] = useState<string>('');
  const [formIsFullTanggungan, setFormIsFullTanggungan] = useState<boolean>(false);
  const [formTerminTanggal, setFormTerminTanggal] = useState<string>(() =>
    config.terminOptions[0]
      ? formatTerminOptionLabel(config.terminOptions[0])
      : 'Termin 1 (Tgl 1–5)'
  );
  const [formPihakPenanggung, setFormPihakPenanggung] = useState<string>(
    config.pihakPenanggungOptions[0] || 'DPW'
  );
  const [formPersaudaraanTingkat, setFormPersaudaraanTingkat] = useState<PersaudaraanTingkat>('DPW');
  const [formPersaudaraanKode, setFormPersaudaraanKode] = useState<string>('');
  const [formPersaudaraanNama, setFormPersaudaraanNama] = useState<string>('');
  const [formPersaudaraanProv, setFormPersaudaraanProv] = useState<string>('');
  const [formPersaudaraanKab, setFormPersaudaraanKab] = useState<string>('');
  const [formKeterangan, setFormKeterangan] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');

  // Pengaturan Super Admin (editable draft)
  const [cfgAllowAdmin, setCfgAllowAdmin] = useState<boolean>(config.allowAdminEdit);
  const [cfgAllowMuslimah, setCfgAllowMuslimah] = useState<boolean>(config.allowAdminMuslimahEdit);
  const [cfgPihakList, setCfgPihakList] = useState<string[]>(config.pihakPenanggungOptions);
  const [cfgTerminOptions, setCfgTerminOptions] = useState<TerminOptionItem[]>(config.terminOptions);
  const [newPihakInput, setNewPihakInput] = useState('');
  const [editingPihakIdx, setEditingPihakIdx] = useState<number | null>(null);
  const [editingPihakVal, setEditingPihakVal] = useState('');
  const [newTerminNama, setNewTerminNama] = useState('');
  const [newTerminStart, setNewTerminStart] = useState<number>(1);
  const [newTerminEnd, setNewTerminEnd] = useState<number>(5);
  const [editingTerminId, setEditingTerminId] = useState<string | null>(null);
  const [editingTerminNama, setEditingTerminNama] = useState('');
  const [editingTerminStart, setEditingTerminStart] = useState<number>(1);
  const [editingTerminEnd, setEditingTerminEnd] = useState<number>(5);
  const [cfgSaveState, setCfgSaveState] = useState<SaveVisualState>('idle');
  const [togglingPerm, setTogglingPerm] = useState<'admin' | 'muslimah' | null>(null);

  useEffect(() => {
    setCfgAllowAdmin(config.allowAdminEdit);
    setCfgAllowMuslimah(config.allowAdminMuslimahEdit);
    setCfgPihakList(config.pihakPenanggungOptions);
    setCfgTerminOptions(config.terminOptions);
  }, [config]);

  // Modal Impor Excel (mendukung format 6-tab matriks bulanan & format daftar datar)
  const [importModalOpen, setImportModalOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [importBuffer, setImportBuffer] = useState<ArrayBuffer | null>(null);
  const [importTreatOngoing, setImportTreatOngoing] = useState(true);
  const [importDefaultPihak, setImportDefaultPihak] = useState<string>(
    config.pihakPenanggungOptions[0] || 'DPW'
  );
  const [importResult, setImportResult] = useState<KafalahImportParseResult | null>(null);
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ saved: number; total: number; batch: number; totalBatches: number } | null>(null);

  useEffect(() => {
    if (!importBuffer) return;
    try {
      const parsed = parseKafalahExcelWorkbook(importBuffer, {
        users: scopedUsers,
        config,
        wilayahMaster,
        treatLastMonthAsOngoing: importTreatOngoing,
        defaultTanggunganPihak: importDefaultPihak || config.pihakPenanggungOptions[0] || 'DPW',
        actorLabel: currentUser.namaLengkap || 'Super Admin',
      });
      setImportResult(parsed);
      setImportError(
        parsed.rules.length === 0
          ? 'Tidak ditemukan data yang dapat diimpor dari berkas tersebut. Pastikan nama lembar atau judul kolom sesuai.'
          : ''
      );
    } catch {
      setImportResult(null);
      setImportError('Berkas Excel tidak dapat dibaca. Pastikan berkas berformat .xlsx atau .xls yang valid.');
    }
  }, [
    importBuffer,
    importTreatOngoing,
    importDefaultPihak,
    scopedUsers,
    config,
    wilayahMaster,
    currentUser.namaLengkap,
  ]);

  const openImportModal = () => {
    setImportFileName('');
    setImportBuffer(null);
    setImportResult(null);
    setImportError('');
    setImportProgress(null);
    setImportDefaultPihak(config.pihakPenanggungOptions[0] || 'DPW');
    setImportModalOpen(true);
  };

  const handleImportFileSelected = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportFileName(file.name);
    setImportError('');
    try {
      const buf = await file.arrayBuffer();
      setImportBuffer(buf);
    } catch {
      setImportError('Gagal membaca berkas yang dipilih. Silakan coba pilih ulang.');
    }
  };

  const handleConfirmImport = async () => {
    if (!importResult || importResult.rules.length === 0 || importing) return;
    setImporting(true);
    setImportError('');
    const allRules = importResult.rules;
    const chunkSize = 80;
    const totalBatches = Math.ceil(allRules.length / chunkSize);
    setImportProgress({ saved: 0, total: allRules.length, batch: 1, totalBatches });

    try {
      for (let b = 0; b < totalBatches; b++) {
        const start = b * chunkSize;
        const slice = allRules.slice(start, start + chunkSize);
        const isLast = b === totalBatches - 1;
        setImportProgress({
          saved: start,
          total: allRules.length,
          batch: b + 1,
          totalBatches,
        });
        const res = await onSaveRules(slice, {
          dedupeByKey: true,
          skipReturnItems: !isLast,
        });
        if (!res.ok) {
          setImportError(
            res.error ||
              `Penyimpanan terhenti pada gelombang ${b + 1} dari ${totalBatches}. Sebagian data mungkin sudah tersimpan.`
          );
          setImporting(false);
          return;
        }
      }
      setImportProgress({
        saved: allRules.length,
        total: allRules.length,
        batch: totalBatches,
        totalBatches,
      });
      onToast(`Berhasil mengimpor ${allRules.length} data Tanggungan & Penyesuaian Kafalah.`);
      setImportModalOpen(false);
    } catch {
      setImportError('Terjadi kendala saat menyimpan data impor. Silakan coba lagi.');
    } finally {
      setImporting(false);
    }
  };

  // Daftar Dai/Daiyah sesuai RBAC role aktif (tidak menampilkan Super Admin / akun non-Dai)
  const directoryDai = useMemo(() => {
    return scopedUsers
      .filter((u) => {
        if (u.role === 'super_admin') return false;
        if (isAdminIkhwan && u.gender !== 'L') return false;
        if (isAdminMuslimah && u.gender !== 'P') return false;
        return true;
      })
      .sort((a, b) => getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id'));
  }, [scopedUsers, isAdminIkhwan, isAdminMuslimah]);

  const daiMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    directoryDai.forEach((u) => map.set(u.id.trim().toUpperCase(), u));
    return map;
  }, [directoryDai]);

  // Rules scoped by gender (Admin Ikhwan hanya lihat L, Admin Muslimah hanya lihat P)
  const scopedRules = useMemo(() => {
    return rules.filter((r) => {
      if (isAdminIkhwan && r.gender !== 'L') return false;
      if (isAdminMuslimah && r.gender !== 'P') return false;
      return true;
    });
  }, [rules, isAdminIkhwan, isAdminMuslimah]);

  // Opsi filter wilayah provinsi (diurutkan berdasarkan kode wilayah resmi)
  const wilayahOptions = useMemo(() => {
    const set = new Set<string>();
    directoryDai.forEach((u) => {
      const p = (u.provinsiPenempatan || '').trim();
      if (p) set.add(p);
    });
    return sortProvinsiByCode(Array.from(set));
  }, [directoryDai]);

  // Matriks Rekap Bulanan per Dai
  const allMatrixRows = useMemo<DaiMatrixRow[]>(() => {
    return directoryDai.map((u) => {
      const nama = getCanonicalDaiName(u);
      const unitPenempatan = (u.unitPenempatan || '').trim();
      const kabupaten = (u.kabupatenPenempatan || '').trim();
      const provinsiRaw = (u.provinsiPenempatan || '').trim();
      const provinsi = provinsiRaw || 'Belum Diatur';
      const wilayah = [kabupaten, provinsiRaw].filter(Boolean).join(', ') || 'Belum Diatur';
      const penempatanUtama = unitPenempatan || kabupaten || provinsiRaw || 'Belum Diatur';
      const penempatanSub = unitPenempatan
        ? [kabupaten, provinsiRaw].filter(Boolean).join(', ')
        : kabupaten && provinsiRaw
          ? provinsiRaw
          : '';
      const penempatanLengkap =
        [unitPenempatan, kabupaten, provinsiRaw].filter(Boolean).join(' · ') || 'Belum Diatur';
      const summary = resolveDaiMonthKafalahRules(u.id, scopedRules, selectedMonth);
      return {
        user: u,
        nama,
        wilayah,
        provinsi,
        kabupaten,
        unitPenempatan,
        penempatanUtama,
        penempatanSub,
        penempatanLengkap,
        summary,
      };
    });
  }, [directoryDai, scopedRules, selectedMonth]);

  const filteredMatrixRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allMatrixRows.filter((row) => {
      const isAktif = isActiveDaiStatus(row.user.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      if (isSuperAdmin && genderFilter !== 'ALL' && row.user.gender !== genderFilter) return false;
      if (wilayahFilter !== 'ALL' && row.provinsi !== wilayahFilter) return false;
      if (categoryFilter === 'HAS_ANY' && !row.summary.hasAnyRule) return false;
      if (categoryFilter === 'termin' && !row.summary.terminRule) return false;
      if (categoryFilter === 'penambah' && row.summary.penambahList.length === 0) return false;
      if (categoryFilter === 'pengurang' && row.summary.pengurangList.length === 0) return false;
      if (categoryFilter === 'khusus' && !row.summary.khususRule) return false;
      if (categoryFilter === 'tanggungan' && row.summary.tanggunganList.length === 0) return false;
      if (categoryFilter === 'persaudaraan' && row.summary.persaudaraanList.length === 0) return false;

      if (q) {
        const rulesText = row.summary.allActiveRules
          .map((r) => `${r.terminTanggal || ''} ${r.pihakPenanggung || ''} ${r.isFullTanggungan ? 'full 100%' : ''} ${r.persaudaraanNamaWilayah || ''} ${r.persaudaraanKodeWilayah || ''} ${r.keterangan || ''}`)
          .join(' ');
        const hay = `${row.nama} ${row.user.id} ${row.unitPenempatan} ${row.kabupaten} ${row.provinsi} ${row.wilayah} ${rulesText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [allMatrixRows, statusKeaktifanFilter, isSuperAdmin, genderFilter, wilayahFilter, categoryFilter, search]);

  type MatrixSortKey =
    | 'nama'
    | 'daiId'
    | 'penempatan'
    | 'termin'
    | 'penambah'
    | 'pengurang'
    | 'khusus'
    | 'tanggungan'
    | 'persaudaraan';
  const [matrixSortKey, setMatrixSortKey] = useState<MatrixSortKey>('nama');
  const [matrixSortDir, setMatrixSortDir] = useState<SortDirection>('asc');
  const toggleMatrixSort = (key: MatrixSortKey) => {
    if (matrixSortKey === key) {
      setMatrixSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setMatrixSortKey(key);
      setMatrixSortDir(
        key === 'nama' || key === 'daiId' || key === 'penempatan' || key === 'termin' ? 'asc' : 'desc'
      );
    }
  };

  const sortedMatrixRows = useMemo(() => {
    const copy = [...filteredMatrixRows];
    copy.sort((a, b) => {
      const valOf = (row: DaiMatrixRow): string | number | null => {
        switch (matrixSortKey) {
          case 'nama':
            return row.nama;
          case 'daiId':
            return row.user.id || '';
          case 'penempatan':
            return row.penempatanLengkap === 'Belum Diatur' ? null : row.penempatanLengkap;
          case 'termin':
            return row.summary.terminRule?.terminTanggal || null;
          case 'penambah':
            return row.summary.totalPenambah > 0 ? row.summary.totalPenambah : null;
          case 'pengurang':
            return row.summary.totalPengurang > 0 ? row.summary.totalPengurang : null;
          case 'khusus':
            return row.summary.khususRule?.nominal ? row.summary.khususRule.nominal : null;
          case 'tanggungan':
            return row.summary.hasFullTanggungan
              ? Number.MAX_SAFE_INTEGER
              : row.summary.totalTanggungan > 0
                ? row.summary.totalTanggungan
                : null;
          case 'persaudaraan':
            return row.summary.hasFullPersaudaraan
              ? Number.MAX_SAFE_INTEGER
              : row.summary.totalPersaudaraan > 0
                ? row.summary.totalPersaudaraan
                : null;
        }
      };
      const primary = compareSortValues(valOf(a), valOf(b), matrixSortDir);
      if (primary !== 0) return primary;
      return compareSortValues(a.nama, b.nama, 'asc');
    });
    return copy;
  }, [filteredMatrixRows, matrixSortKey, matrixSortDir]);

  const matrixPagination = useTablePagination(sortedMatrixRows, {
    defaultPageSize: 20,
    resetDeps: [selectedMonth, search, statusKeaktifanFilter, genderFilter, wilayahFilter, categoryFilter, matrixSortKey, matrixSortDir],
  });

  // Daftar Aturan & Riwayat (Flat)
  type DaftarSortKey = 'nama' | 'daiId' | 'penempatan' | 'kategori' | 'nominal' | 'detail' | 'periode';
  const [daftarSortKey, setDaftarSortKey] = useState<DaftarSortKey>('periode');
  const [daftarSortDir, setDaftarSortDir] = useState<SortDirection>('desc');
  const toggleDaftarSort = (key: DaftarSortKey) => {
    if (daftarSortKey === key) {
      setDaftarSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setDaftarSortKey(key);
      setDaftarSortDir(key === 'nominal' || key === 'periode' ? 'desc' : 'asc');
    }
  };

  const filteredFlatRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedRules
      .filter((r) => {
        if (daftarScope === 'active_month' && !isRuleActiveInMonth(r, selectedMonth)) return false;
        const u = daiMap.get(r.daiId.trim().toUpperCase());
        const isAktif = u ? isActiveDaiStatus(u.statusKeaktifan) : true;
        if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
        if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
        if (isSuperAdmin && genderFilter !== 'ALL' && r.gender !== genderFilter) return false;
        if (wilayahFilter !== 'ALL') {
          if ((u?.provinsiPenempatan || 'Belum Diatur') !== wilayahFilter) return false;
        }
        if (
          categoryFilter !== 'ALL' &&
          categoryFilter !== 'HAS_ANY' &&
          r.kategori !== categoryFilter
        ) {
          return false;
        }
        if (q) {
          const penempatanText = u
            ? `${u.unitPenempatan || ''} ${u.kabupatenPenempatan || ''} ${u.provinsiPenempatan || ''}`
            : '';
          const hay = `${r.namaDai} ${u ? getCanonicalDaiName(u) : ''} ${r.daiId} ${penempatanText} ${r.kategori} ${r.terminTanggal || ''} ${r.pihakPenanggung || ''} ${r.isFullTanggungan ? 'full 100%' : ''} ${r.persaudaraanNamaWilayah || ''} ${r.persaudaraanKodeWilayah || ''} ${r.keterangan || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const valOf = (r: KafalahTanggunganRule): string | number | null => {
          const u = daiMap.get(r.daiId.trim().toUpperCase());
          switch (daftarSortKey) {
            case 'nama':
              return u ? getCanonicalDaiName(u) : r.namaDai || r.daiId;
            case 'daiId':
              return r.daiId || '';
            case 'penempatan': {
              const p = [u?.unitPenempatan, u?.kabupatenPenempatan, u?.provinsiPenempatan]
                .map((x) => (x || '').trim())
                .filter(Boolean)
                .join(' · ');
              return p || null;
            }
            case 'kategori':
              return CATEGORY_META_MAP[r.kategori]?.shortLabel || r.kategori;
            case 'nominal':
              return r.kategori === 'termin'
                ? (r.terminTanggal || null)
                : r.isFullTanggungan
                  ? Number.MAX_SAFE_INTEGER
                  : r.nominal;
            case 'detail':
              return (
                r.pihakPenanggung ||
                r.persaudaraanNamaWilayah ||
                r.keterangan ||
                null
              );
            case 'periode':
              return r.bulanMulai || null;
          }
        };
        const primary = compareSortValues(valOf(a), valOf(b), daftarSortDir);
        if (primary !== 0) return primary;
        return String(b.updatedAt || b.createdAt || '').localeCompare(
          String(a.updatedAt || a.createdAt || '')
        );
      });
  }, [
    scopedRules,
    daftarScope,
    selectedMonth,
    statusKeaktifanFilter,
    isSuperAdmin,
    genderFilter,
    wilayahFilter,
    categoryFilter,
    search,
    daiMap,
    daftarSortKey,
    daftarSortDir,
  ]);

  const daftarPagination = useTablePagination(filteredFlatRules, {
    defaultPageSize: 20,
    resetDeps: [selectedMonth, daftarScope, search, statusKeaktifanFilter, genderFilter, wilayahFilter, categoryFilter, daftarSortKey, daftarSortDir],
  });

  // KPI Dinamis untuk bulan & filter aktif
  const kpi = useMemo(() => {
    let totalPenambah = 0;
    let countPenambahDai = 0;
    let totalPengurang = 0;
    let countPengurangDai = 0;
    let totalKhusus = 0;
    let countKhususDai = 0;
    let totalTanggungan = 0;
    let countTanggunganDai = 0;
    let totalPersaudaraan = 0;
    let countPersaudaraanDai = 0;
    let countTerminDai = 0;
    let unmatchedTerminCount = 0;

    const terminCounts = new Map<string, number>();
    config.terminOptions.forEach((opt) => terminCounts.set(opt.id, 0));

    for (const row of filteredMatrixRows) {
      const s = row.summary;
      if (s.terminRule) {
        countTerminDai++;
        const matched = matchTerminOptionForRule(
          s.terminRule.terminTanggal,
          config.terminOptions
        );
        if (matched) {
          terminCounts.set(matched.id, (terminCounts.get(matched.id) || 0) + 1);
        } else {
          unmatchedTerminCount++;
        }
      }
      if (s.totalPenambah > 0) {
        totalPenambah += s.totalPenambah;
        countPenambahDai++;
      }
      if (s.totalPengurang > 0) {
        totalPengurang += s.totalPengurang;
        countPengurangDai++;
      }
      if (s.khususRule && s.khususRule.nominal > 0) {
        totalKhusus += s.khususRule.nominal;
        countKhususDai++;
      }
      if (s.totalTanggungan > 0 || s.hasFullTanggungan) {
        totalTanggungan += s.totalTanggungan;
        countTanggunganDai++;
      }
      if (s.totalPersaudaraan > 0 || s.hasFullPersaudaraan) {
        totalPersaudaraan += s.totalPersaudaraan;
        countPersaudaraanDai++;
      }
    }

    const terminBreakdown = config.terminOptions.map((opt) => ({
      option: opt,
      count: terminCounts.get(opt.id) || 0,
    }));

    return {
      totalPenambah,
      countPenambahDai,
      totalPengurang,
      countPengurangDai,
      totalKhusus,
      countKhususDai,
      totalTanggungan,
      countTanggunganDai,
      totalPersaudaraan,
      countPersaudaraanDai,
      countTerminDai,
      terminBreakdown,
      unmatchedTerminCount,
      totalDaiTeratur: filteredMatrixRows.filter((r) => r.summary.hasAnyRule).length,
    };
  }, [filteredMatrixRows, config.terminOptions]);

  // Opsi SearchableSelect Dai (memuat penempatan saat ini agar mudah dikenali & dicari)
  const daiSelectOptions = useMemo<SearchableOption[]>(() => {
    return directoryDai.map((u) => {
      const penempatan = [u.unitPenempatan, u.kabupatenPenempatan, u.provinsiPenempatan]
        .map((x) => (x || '').trim())
        .filter(Boolean)
        .join(', ');
      return {
        value: u.id,
        label: getCanonicalDaiName(u),
        sublabel: `${u.id} · ${penempatan || 'Penempatan belum diatur'}`,
      };
    });
  }, [directoryDai]);

  // Opsi SearchableSelect Wilayah DPW (Provinsi) & DPD (Kabupaten/Kota)
  const dpwOptions = useMemo<SearchableOption[]>(() => {
    if (!wilayahMaster) return [];
    return wilayahMaster.provinsi.map((p) => ({
      value: p.id,
      label: `DPW ${p.nama}`,
      sublabel: `Kode ${p.id} · ${p.pulau}`,
    }));
  }, [wilayahMaster]);

  const dpdOptions = useMemo<SearchableOption[]>(() => {
    if (!wilayahMaster) return [];
    return wilayahMaster.kabupaten.map((k) => ({
      value: k.id,
      label: `DPD ${k.nama}`,
      sublabel: `${k.prov} · Kode ${k.id}`,
    }));
  }, [wilayahMaster]);

  const handleSelectPersaudaraanWilayah = (code: string) => {
    if (!code || !wilayahMaster) {
      setFormPersaudaraanKode('');
      setFormPersaudaraanNama('');
      setFormPersaudaraanProv('');
      setFormPersaudaraanKab('');
      return;
    }
    if (formPersaudaraanTingkat === 'DPW') {
      const prov = wilayahMaster.provinsi.find((p) => p.id === code);
      if (prov) {
        setFormPersaudaraanKode(prov.id);
        setFormPersaudaraanNama(`DPW ${prov.nama}`);
        setFormPersaudaraanProv(prov.nama);
        setFormPersaudaraanKab('');
      }
    } else {
      const kab = wilayahMaster.kabupaten.find((k) => k.id === code);
      if (kab) {
        setFormPersaudaraanKode(kab.id);
        setFormPersaudaraanNama(`DPD ${kab.nama}`);
        setFormPersaudaraanProv(kab.prov);
        setFormPersaudaraanKab(kab.nama);
      }
    }
  };

  // Helper buka Modal Tambah
  const openAddModal = (
    presetDaiId?: string,
    presetKategori: KafalahTanggunganCategory = 'tanggungan'
  ) => {
    if (!canEdit) {
      onToast('Mode lihat saja. Hubungi Super Admin untuk membuka izin pengeditan.');
      return;
    }
    setEditingRuleId(null);
    setSplitSourceRule(null);
    setFormDaiId(presetDaiId || directoryDai[0]?.id || '');
    setFormKategori(presetKategori);
    setFormBulanMulai(selectedMonth);
    setFormPeriodMode('seterusnya');
    setFormBulanSelesai(selectedMonth);
    setFormNominalText('');
    setFormIsFullTanggungan(false);
    const defaultTerminLabel = config.terminOptions[0]
      ? formatTerminOptionLabel(config.terminOptions[0])
      : 'Termin 1 (Tgl 1–5)';
    setFormTerminTanggal(defaultTerminLabel);
    setFormPihakPenanggung(config.pihakPenanggungOptions[0] || 'DPW');
    setFormPersaudaraanTingkat('DPW');
    setFormPersaudaraanKode('');
    setFormPersaudaraanNama('');
    setFormPersaudaraanProv('');
    setFormPersaudaraanKab('');
    setFormKeterangan('');
    setFormError('');
    setSaveState('idle');
    setEditorOpen(true);
  };

  // Helper buka Modal Edit langsung aturan
  const openEditModal = (rule: KafalahTanggunganRule) => {
    if (!canEdit) return;
    const defaultTerminLabel = config.terminOptions[0]
      ? formatTerminOptionLabel(config.terminOptions[0])
      : 'Termin 1 (Tgl 1–5)';
    const matchedTermin = matchTerminOptionForRule(rule.terminTanggal, config.terminOptions);
    setEditingRuleId(rule.id);
    setSplitSourceRule(null);
    setFormDaiId(rule.daiId);
    setFormKategori(rule.kategori);
    setFormBulanMulai(rule.bulanMulai || selectedMonth);
    if (!rule.bulanSelesai) {
      setFormPeriodMode('seterusnya');
      setFormBulanSelesai(rule.bulanMulai || selectedMonth);
    } else if (rule.bulanSelesai === rule.bulanMulai) {
      setFormPeriodMode('satu_bulan');
      setFormBulanSelesai(rule.bulanSelesai);
    } else {
      setFormPeriodMode('rentang');
      setFormBulanSelesai(
        compareYearMonth(rule.bulanSelesai, rule.bulanMulai || selectedMonth) < 0
          ? rule.bulanMulai || selectedMonth
          : rule.bulanSelesai
      );
    }
    setFormNominalText(rule.nominal > 0 ? formatRupiahInputValue(rule.nominal) : '');
    setFormIsFullTanggungan(
      Boolean(rule.isFullTanggungan) &&
        (rule.kategori === 'tanggungan' || rule.kategori === 'persaudaraan')
    );
    setFormTerminTanggal(
      matchedTermin
        ? formatTerminOptionLabel(matchedTermin)
        : rule.terminTanggal || defaultTerminLabel
    );
    setFormPihakPenanggung(rule.pihakPenanggung || config.pihakPenanggungOptions[0] || 'DPW');
    setFormPersaudaraanTingkat(rule.persaudaraanTingkat || 'DPW');
    setFormPersaudaraanKode(rule.persaudaraanKodeWilayah || '');
    setFormPersaudaraanNama(rule.persaudaraanNamaWilayah || '');
    setFormPersaudaraanProv(rule.persaudaraanProvinsi || '');
    setFormPersaudaraanKab(rule.persaudaraanKabupaten || '');
    setFormKeterangan(rule.keterangan || '');
    setFormError('');
    setSaveState('idle');
    setEditorOpen(true);
  };

  // Helper buka Modal Ubah Mulai Bulan Terpilih (Split aturan tanpa ubah bulan sebelumnya!)
  const openSplitFromSelectedMonth = (rule: KafalahTanggunganRule) => {
    if (!canEdit) return;
    const defaultTerminLabel = config.terminOptions[0]
      ? formatTerminOptionLabel(config.terminOptions[0])
      : 'Termin 1 (Tgl 1–5)';
    const matchedTermin = matchTerminOptionForRule(rule.terminTanggal, config.terminOptions);
    setEditingRuleId(null);
    setSplitSourceRule(rule);
    setFormDaiId(rule.daiId);
    setFormKategori(rule.kategori);
    setFormBulanMulai(selectedMonth);
    if (!rule.bulanSelesai) {
      setFormPeriodMode('seterusnya');
      setFormBulanSelesai(selectedMonth);
    } else if (compareYearMonth(rule.bulanSelesai, selectedMonth) > 0) {
      setFormPeriodMode('rentang');
      setFormBulanSelesai(rule.bulanSelesai);
    } else {
      setFormPeriodMode('satu_bulan');
      setFormBulanSelesai(selectedMonth);
    }
    setFormNominalText(rule.nominal > 0 ? formatRupiahInputValue(rule.nominal) : '');
    setFormIsFullTanggungan(
      Boolean(rule.isFullTanggungan) &&
        (rule.kategori === 'tanggungan' || rule.kategori === 'persaudaraan')
    );
    setFormTerminTanggal(
      matchedTermin
        ? formatTerminOptionLabel(matchedTermin)
        : rule.terminTanggal || defaultTerminLabel
    );
    setFormPihakPenanggung(rule.pihakPenanggung || config.pihakPenanggungOptions[0] || 'DPW');
    setFormPersaudaraanTingkat(rule.persaudaraanTingkat || 'DPW');
    setFormPersaudaraanKode(rule.persaudaraanKodeWilayah || '');
    setFormPersaudaraanNama(rule.persaudaraanNamaWilayah || '');
    setFormPersaudaraanProv(rule.persaudaraanProvinsi || '');
    setFormPersaudaraanKab(rule.persaudaraanKabupaten || '');
    setFormKeterangan(rule.keterangan || '');
    setFormError('');
    setSaveState('idle');
    setEditorOpen(true);
  };

  // Hentikan aturan mulai bulan terpilih (tutup bulanSelesai ke bulan sebelumnya)
  const handleStopRuleFromSelectedMonth = async (rule: KafalahTanggunganRule) => {
    if (!canEdit) return;
    setStoppingRuleId(rule.id);
    try {
      const closed = closeRuleBeforeMonth(
        rule,
        selectedMonth,
        `${currentUser.namaLengkap} (${currentUser.id})`
      );
      const res = await onSaveRules(closed);
      if (res.ok) {
        onToast(
          `Aturan ${CATEGORY_META_MAP[rule.kategori].shortLabel} dihentikan mulai ${formatYearMonthShortId(selectedMonth)} (riwayat sebelumnya tetap terjaga).`
        );
      } else {
        onToast(res.error || 'Gagal menghentikan aturan.');
      }
    } finally {
      setStoppingRuleId(null);
    }
  };

  const handleConfirmDelete = async (rule: KafalahTanggunganRule) => {
    if (!canEdit) return;
    setDeletingId(rule.id);
    try {
      const res = await onDeleteRule(rule.id);
      if (res.ok) {
        onToast(`Data ${CATEGORY_META_MAP[rule.kategori].shortLabel} untuk ${rule.namaDai} dihapus.`);
        setConfirmDeleteId(null);
      } else {
        onToast(res.error || 'Gagal menghapus data.');
      }
    } finally {
      setDeletingId(null);
    }
  };

  // Simpan Form Tambah / Edit / Split
  const handleSubmitForm = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');

    const targetDai = directoryDai.find((u) => u.id === formDaiId);
    if (!targetDai) {
      setFormError('Pilih Dai / Daiyah terlebih dahulu.');
      return;
    }

    const nominalNum = parseRupiahInput(formNominalText);
    const meta = CATEGORY_META_MAP[formKategori];
    const effectiveFullTanggungan =
      (formKategori === 'tanggungan' || formKategori === 'persaudaraan') &&
      Boolean(formIsFullTanggungan);

    if (formKategori === 'termin') {
      if (!formTerminTanggal.trim()) {
        setFormError('Tentukan tanggal pencairan termin terlebih dahulu.');
        return;
      }
    } else if (meta.requiresNominal && !effectiveFullTanggungan && nominalNum <= 0) {
      setFormError('Masukkan nominal Rupiah lebih dari 0 atau pilih opsi Full 100% Kafalah.');
      return;
    }

    if (formKategori === 'tanggungan' && !formPihakPenanggung.trim()) {
      setFormError('Pilih pihak penanggung kafalah terlebih dahulu.');
      return;
    }

    if (formKategori === 'persaudaraan') {
      if (!formPersaudaraanTingkat) {
        setFormError('Pilih tingkat persaudaraan (DPW atau DPD).');
        return;
      }
      if (!formPersaudaraanKode || !formPersaudaraanNama) {
        setFormError(
          `Pilih nama ${formPersaudaraanTingkat === 'DPW' ? 'Provinsi (DPW)' : 'Kabupaten/Kota (DPD)'} berdasarkan kode wilayah.`
        );
        return;
      }
    }

    const computedBulanSelesai =
      formPeriodMode === 'seterusnya'
        ? ''
        : formPeriodMode === 'satu_bulan'
          ? formBulanMulai
          : formBulanSelesai;

    if (
      formPeriodMode === 'rentang' &&
      (!computedBulanSelesai || compareYearMonth(computedBulanSelesai, formBulanMulai) < 0)
    ) {
      setFormError('Bulan selesai tidak boleh lebih awal dari bulan mulai.');
      return;
    }

    setSaveState('saving');
    try {
      const nowIso = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const actorLabel = `${currentUser.namaLengkap} (${currentUser.id})`;
      const existingObj = editingRuleId ? rules.find((r) => r.id === editingRuleId) : null;

      const newRule: KafalahTanggunganRule = {
        id: existingObj?.id || `TKF-${Date.now()}-${Math.floor(Math.random() * 900 + 100)}`,
        daiId: targetDai.id,
        namaDai: getCanonicalDaiName(targetDai),
        gender: targetDai.gender,
        kategori: formKategori,
        bulanMulai: formBulanMulai,
        bulanSelesai: computedBulanSelesai,
        nominal: formKategori === 'termin' || effectiveFullTanggungan ? 0 : nominalNum,
        isFullTanggungan: effectiveFullTanggungan,
        terminTanggal: formKategori === 'termin' ? formTerminTanggal.trim() : '',
        pihakPenanggung: formKategori === 'tanggungan' ? formPihakPenanggung.trim() : '',
        persaudaraanTingkat: formKategori === 'persaudaraan' ? formPersaudaraanTingkat : '',
        persaudaraanKodeWilayah: formKategori === 'persaudaraan' ? formPersaudaraanKode : '',
        persaudaraanNamaWilayah: formKategori === 'persaudaraan' ? formPersaudaraanNama : '',
        persaudaraanProvinsi: formKategori === 'persaudaraan' ? formPersaudaraanProv : '',
        persaudaraanKabupaten: formKategori === 'persaudaraan' ? formPersaudaraanKab : '',
        keterangan: formKeterangan.trim(),
        status: 'Aktif',
        createdAt: existingObj?.createdAt || nowIso,
        createdBy: existingObj?.createdBy || actorLabel,
        updatedAt: nowIso,
        updatedBy: actorLabel,
      };

      const payloadBatch: KafalahTanggunganRule[] = [];
      if (splitSourceRule && compareYearMonth(formBulanMulai, splitSourceRule.bulanMulai) > 0) {
        payloadBatch.push(closeRuleBeforeMonth(splitSourceRule, formBulanMulai, actorLabel));
      }
      payloadBatch.push(newRule);

      const res = await onSaveRules(payloadBatch.length === 1 ? payloadBatch[0] : payloadBatch);
      if (res.ok) {
        setSaveState('saved');
        onToast(
          splitSourceRule
            ? `${meta.label} diperbarui mulai ${formatYearMonthShortId(formBulanMulai)} tanpa mengubah riwayat sebelumnya.`
            : `${meta.label} untuk ${newRule.namaDai} berhasil disimpan.`
        );
        window.setTimeout(() => {
          setSaveState('idle');
          setEditorOpen(false);
        }, 350);
      } else {
        setSaveState('idle');
        onToast(res.error || 'Data belum berhasil disimpan penuh. Silakan coba lagi.');
      }
    } catch {
      setSaveState('idle');
      setFormError('Terjadi kendala saat menyimpan data. Silakan coba lagi.');
    }
  };

  // Toggle cepat izin edit Admin / Admin Muslimah oleh Super Admin
  const handleQuickTogglePermission = async (target: 'admin' | 'muslimah') => {
    if (!isSuperAdmin || !onSaveConfig || togglingPerm) return;
    setTogglingPerm(target);
    try {
      const nextCfg: KafalahTanggunganConfig = {
        ...config,
        allowAdminEdit: target === 'admin' ? !config.allowAdminEdit : config.allowAdminEdit,
        allowAdminMuslimahEdit:
          target === 'muslimah' ? !config.allowAdminMuslimahEdit : config.allowAdminMuslimahEdit,
      };
      const res = await onSaveConfig(nextCfg);
      if (res.ok) {
        const who = target === 'admin' ? 'Admin (Ikhwan)' : 'Admin Muslimah';
        const enabled = target === 'admin' ? nextCfg.allowAdminEdit : nextCfg.allowAdminMuslimahEdit;
        onToast(`Izin edit ${who} sekarang ${enabled ? 'DIAKTIFKAN' : 'DINONAKTIFKAN (hanya lihat)'}.`);
      } else {
        onToast(res.error || 'Gagal memperbarui izin edit.');
      }
    } finally {
      setTogglingPerm(null);
    }
  };

  // Simpan seluruh pengaturan Super Admin
  const handleSaveSettings = async () => {
    if (!isSuperAdmin || !onSaveConfig) return;
    if (cfgPihakList.length === 0) {
      onToast('Minimal harus ada 1 pilihan pihak penanggung.');
      return;
    }
    if (cfgTerminOptions.length === 0) {
      onToast('Minimal harus ada 1 pilihan termin pencairan.');
      return;
    }
    setCfgSaveState('saving');
    try {
      const res = await onSaveConfig({
        allowAdminEdit: cfgAllowAdmin,
        allowAdminMuslimahEdit: cfgAllowMuslimah,
        pihakPenanggungOptions: cfgPihakList,
        terminOptions: cfgTerminOptions,
        terminPresets: cfgTerminOptions.map((t) => formatTerminOptionLabel(t)),
      });
      if (res.ok) {
        setCfgSaveState('saved');
        onToast('Pengaturan Tanggungan Kafalah & hak akses edit berhasil disimpan.');
        window.setTimeout(() => setCfgSaveState('idle'), 900);
      } else {
        setCfgSaveState('idle');
        onToast(res.error || 'Gagal menyimpan pengaturan.');
      }
    } catch {
      setCfgSaveState('idle');
    }
  };

  const handleAddPihak = () => {
    const val = newPihakInput.trim();
    if (!val) return;
    if (cfgPihakList.some((x) => x.toLowerCase() === val.toLowerCase())) {
      onToast('Pihak penanggung tersebut sudah ada.');
      return;
    }
    setCfgPihakList((prev) => [...prev, val]);
    setNewPihakInput('');
  };

  const handleMovePihak = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= cfgPihakList.length) return;
    const next = [...cfgPihakList];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCfgPihakList(next);
  };

  const handleCommitEditPihak = (index: number) => {
    const val = editingPihakVal.trim();
    if (!val) {
      setEditingPihakIdx(null);
      return;
    }
    const next = [...cfgPihakList];
    next[index] = val;
    setCfgPihakList(next);
    setEditingPihakIdx(null);
  };

  const handleAddTermin = () => {
    const nama = newTerminNama.trim();
    if (!nama) {
      onToast('Isi nama termin terlebih dahulu (mis. Termin 1).');
      return;
    }
    if (cfgTerminOptions.some((x) => x.nama.toLowerCase() === nama.toLowerCase())) {
      onToast('Nama termin tersebut sudah ada.');
      return;
    }
    const start = clampDayOfMonth(newTerminStart, 1);
    const end = Math.max(start, clampDayOfMonth(newTerminEnd, start));
    setCfgTerminOptions((prev) => [
      ...prev,
      {
        id: `TRM-${Date.now()}-${Math.floor(Math.random() * 100)}`,
        nama,
        tanggalMulai: start,
        tanggalSelesai: end,
      },
    ]);
    setNewTerminNama('');
    setNewTerminStart(Math.min(31, end + 1));
    setNewTerminEnd(Math.min(31, end + 5));
  };

  const handleMoveTermin = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= cfgTerminOptions.length) return;
    const next = [...cfgTerminOptions];
    const [moved] = next.splice(index, 1);
    next.splice(target, 0, moved);
    setCfgTerminOptions(next);
  };

  const handleStartEditTermin = (opt: TerminOptionItem) => {
    setEditingTerminId(opt.id);
    setEditingTerminNama(opt.nama);
    setEditingTerminStart(opt.tanggalMulai);
    setEditingTerminEnd(opt.tanggalSelesai);
  };

  const handleCommitEditTermin = (id: string) => {
    const nama = editingTerminNama.trim();
    if (!nama) {
      setEditingTerminId(null);
      return;
    }
    const start = clampDayOfMonth(editingTerminStart, 1);
    const end = Math.max(start, clampDayOfMonth(editingTerminEnd, start));
    setCfgTerminOptions((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, nama, tanggalMulai: start, tanggalSelesai: end }
          : item
      )
    );
    setEditingTerminId(null);
  };

  const handleExportCsv = () => {
    exportToCSV(
      `tanggungan-kafalah-${selectedMonth}.csv`,
      [
        'No',
        'ID Dai',
        'Nama Dai/Daiyah',
        'Gender',
        'Unit Penempatan',
        'Kabupaten / Kota',
        'Provinsi',
        'Bulan',
        'Termin Pencairan',
        'Penambah (Rp)',
        'Pengurang (Rp)',
        'Kafalah Khusus (Rp)',
        'Tanggungan Pihak Lain (Rp)',
        'Pihak Penanggung',
        'Persaudaraan DPW/DPD (Rp)',
        'DPW/DPD Persaudaraan',
      ],
      filteredMatrixRows.map((row, idx) => [
        idx + 1,
        row.user.id,
        row.nama,
        row.user.gender === 'P' ? 'Daiyah' : 'Dai',
        row.unitPenempatan || '-',
        row.kabupaten || '-',
        row.provinsi,
        formatYearMonthId(selectedMonth),
        row.summary.terminRule?.terminTanggal || '-',
        row.summary.totalPenambah,
        row.summary.totalPengurang,
        row.summary.khususRule?.nominal || 0,
        row.summary.hasFullTanggungan ? 'Full 100% (Lajnah Rp 0)' : row.summary.totalTanggungan,
        row.summary.tanggunganList
          .map((t) => `${t.pihakPenanggung || '-'}${t.isFullTanggungan ? ' [Full 100%]' : ''}${t.keterangan ? ` (${t.keterangan})` : ''}`)
          .join('; ') || '-',
        row.summary.hasFullPersaudaraan ? 'Full 100% (Lajnah Rp 0)' : row.summary.totalPersaudaraan,
        row.summary.persaudaraanList
          .map((p) => `${p.persaudaraanNamaWilayah || '-'}${p.isFullTanggungan ? ' [Full 100%]' : ''}${p.persaudaraanKodeWilayah ? ` [${p.persaudaraanKodeWilayah}]` : ''}`)
          .join('; ') || '-',
      ])
    );
    onToast(`Rekap Tanggungan Kafalah ${formatYearMonthId(selectedMonth)} berhasil diekspor.`);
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

  // Guard jika Dai/Daiyah entah bagaimana membuka menu ini
  if (!isAllowedRole) {
    return (
      <div className="surface-card p-8 text-center space-y-2">
        <Lock className="h-8 w-8 mx-auto" style={{ color: 'var(--text-muted)' }} />
        <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Akses Terbatas
        </h2>
        <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
          Menu Tanggungan &amp; Penyesuaian Kafalah hanya dapat diakses oleh pengelola.
        </p>
      </div>
    );
  }

  const parsedSelMonth = parseYearMonth(selectedMonth) || {
    year: new Date().getFullYear(),
    month: new Date().getMonth() + 1,
  };
  const yearOptions = getYearOptions(parsedSelMonth.year);

  const managedRow = manageDaiId
    ? allMatrixRows.find((r) => r.user.id === manageDaiId) || null
    : null;

  const parsedFormStart = parseYearMonth(formBulanMulai) || parsedSelMonth;
  const safeFormBulanSelesai =
    compareYearMonth(formBulanSelesai, formBulanMulai) < 0 ? formBulanMulai : formBulanSelesai;
  const parsedFormEnd = parseYearMonth(safeFormBulanSelesai) || parsedFormStart;
  const formYearOptions = getYearOptions(Math.max(parsedFormStart.year, parsedFormEnd.year));
  const validEndYears = formYearOptions.filter((y) => y >= parsedFormStart.year);
  const validEndMonths =
    parsedFormEnd.year === parsedFormStart.year
      ? MONTH_OPTIONS.filter((m) => m.value >= parsedFormStart.month)
      : MONTH_OPTIONS;
  const DAY_OF_MONTH_OPTIONS = Array.from({ length: 31 }, (_, i) => i + 1);

  return (
    <div className="space-y-3.5">
      {/* =====================================================================
          HEADER & PEMILIH BULAN DINAMIS + TOMBOL IZIN EDIT TERPISAH
         ===================================================================== */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
        <div className="min-w-0 space-y-0.5">
          <h1
            className="text-lg sm:text-xl font-extrabold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Tanggungan &amp; Penyesuaian Kafalah
          </h1>
          <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
            Atur termin, penambah/pengurang, kafalah khusus, tanggungan pihak lain, dan persaudaraan per bulan.
          </p>
        </div>

        {/* Pemilih Bulan Aktif + Aksi Utama */}
        <div className="flex flex-wrap items-center gap-1.5 min-w-0">
          <div
            className="inline-flex items-center gap-1 rounded-xl border p-1"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, -1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              title="Bulan Sebelumnya"
              aria-label="Bulan Sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="inline-flex items-center gap-1 px-1">
              <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <select
                aria-label="Pilih Bulan"
                value={parsedSelMonth.month}
                onChange={(e) =>
                  setSelectedMonth(toYearMonth(parsedSelMonth.year, Number(e.target.value)))
                }
                className="bg-transparent text-xs font-bold outline-none cursor-pointer"
                style={{ color: 'var(--text-primary)' }}
              >
                {MONTH_OPTIONS.map((m) => (
                  <option key={m.value} value={m.value}>
                    {m.label}
                  </option>
                ))}
              </select>
              <select
                aria-label="Pilih Tahun"
                value={parsedSelMonth.year}
                onChange={(e) =>
                  setSelectedMonth(toYearMonth(Number(e.target.value), parsedSelMonth.month))
                }
                className="bg-transparent text-xs font-bold outline-none cursor-pointer tabular-nums"
                style={{ color: 'var(--text-primary)' }}
              >
                {yearOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonth((prev) => shiftYearMonth(prev, 1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
              title="Bulan Berikutnya"
              aria-label="Bulan Berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          {onRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh Rekap</span>
          </button>

          {canEdit && (
            <button
              type="button"
              onClick={openImportModal}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: 'var(--border-accent)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Upload className="h-3.5 w-3.5" />
              <span>Impor Excel</span>
            </button>
          )}

          {canEdit && (
            <button
              type="button"
              onClick={() => openAddModal()}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Data</span>
            </button>
          )}
        </div>
      </div>

      {/* =====================================================================
          BAR HAK AKSES EDIT (SUPER ADMIN: 2 TOMBOL TERPISAH; ADMIN: STATUS MODE)
         ===================================================================== */}
      {isSuperAdmin ? (
        <div className="surface-card px-3.5 py-2.5 flex flex-col md:flex-row md:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 min-w-0">
            <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <div className="text-xs">
              <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                Izin Edit Pengelola:
              </span>{' '}
              <span style={{ color: 'var(--text-secondary)' }}>
                Atur akses edit terpisah untuk Admin (Dai) dan Admin Muslimah (Daiyah).
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={togglingPerm === 'admin'}
              onClick={() => handleQuickTogglePermission('admin')}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap disabled:opacity-60 ${
                config.allowAdminEdit
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
              }`}
            >
              {config.allowAdminEdit ? (
                <Unlock className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>Admin (Ikhwan): {config.allowAdminEdit ? 'Boleh Edit' : 'Hanya Lihat'}</span>
            </button>

            <button
              type="button"
              disabled={togglingPerm === 'muslimah'}
              onClick={() => handleQuickTogglePermission('muslimah')}
              className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap disabled:opacity-60 ${
                config.allowAdminMuslimahEdit
                  ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                  : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
              }`}
            >
              {config.allowAdminMuslimahEdit ? (
                <Unlock className="h-3.5 w-3.5 shrink-0" />
              ) : (
                <Lock className="h-3.5 w-3.5 shrink-0" />
              )}
              <span>
                Admin Muslimah: {config.allowAdminMuslimahEdit ? 'Boleh Edit' : 'Hanya Lihat'}
              </span>
            </button>
          </div>
        </div>
      ) : (
        <div className="surface-card px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2">
            {canEdit ? (
              <Unlock className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
            ) : (
              <Eye className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
            )}
            <span style={{ color: 'var(--text-secondary)' }}>
              {canEdit ? (
                <>
                  <strong style={{ color: 'var(--text-primary)' }}>Mode Edit Diizinkan</strong> — Anda dapat menambahkan dan memperbarui data tanggungan kafalah {isAdminMuslimah ? 'Daiyah' : 'Dai'}.
                </>
              ) : (
                <>
                  <strong style={{ color: 'var(--text-primary)' }}>Mode Lihat Saja</strong> — Anda dapat memantau data tanggungan kafalah {isAdminMuslimah ? 'Daiyah' : 'Dai'}. Perubahan data dibuka oleh Super Admin.
                </>
              )}
            </span>
          </div>
        </div>
      )}

      {/* =====================================================================
          6 KARTU REKAP BULAN AKTIF (TERMIN, KHUSUS, PENAMBAH, PENGURANG, TANGGUNGAN, PERSAUDARAAN)
         ===================================================================== */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6 gap-3">
        {/* 1. TERMIN */}
        <div className="surface-card p-3.5 flex flex-col gap-2 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Termin
            </span>
            <CalendarClock className="h-4 w-4 text-sky-600 dark:text-sky-400 shrink-0" />
          </div>
          <div className="space-y-1">
            {kpi.terminBreakdown.map(({ option, count }) => (
              <div
                key={option.id}
                className="flex items-center justify-between gap-2 text-xs min-w-0"
              >
                <span className="truncate font-medium min-w-0" style={{ color: 'var(--text-secondary)' }}>
                  <strong style={{ color: 'var(--text-primary)' }}>{option.nama}</strong>{' '}
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    ({formatTerminDateRange(option)})
                  </span>
                </span>
                <span className="font-extrabold tabular-nums text-sky-700 dark:text-sky-300 shrink-0 whitespace-nowrap">
                  {formatNumberId(count)} org
                </span>
              </div>
            ))}
            {kpi.unmatchedTerminCount > 0 && (
              <div className="flex items-center justify-between gap-2 text-xs">
                <span className="font-medium truncate" style={{ color: 'var(--text-muted)' }}>
                  Lainnya
                </span>
                <span className="font-bold tabular-nums shrink-0 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                  {formatNumberId(kpi.unmatchedTerminCount)} org
                </span>
              </div>
            )}
          </div>
        </div>

        {/* 2. KHUSUS */}
        <div className="surface-card p-3.5 flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Khusus
            </span>
            <Sparkles className="h-4 w-4 text-amber-600 dark:text-amber-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums text-amber-700 dark:text-amber-300 truncate">
            {formatRupiah(kpi.totalKhusus)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatNumberId(kpi.countKhususDai)} orang
            </span>
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              {formatYearMonthShortId(selectedMonth)}
            </span>
          </div>
        </div>

        {/* 3. PENAMBAH */}
        <div className="surface-card p-3.5 flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Penambah
            </span>
            <PlusCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400 truncate">
            +{formatRupiah(kpi.totalPenambah)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatNumberId(kpi.countPenambahDai)} orang
            </span>
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              Faktor (+)
            </span>
          </div>
        </div>

        {/* 4. PENGURANG */}
        <div className="surface-card p-3.5 flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Pengurang
            </span>
            <MinusCircle className="h-4 w-4 text-rose-600 dark:text-rose-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums text-rose-700 dark:text-rose-400 truncate">
            -{formatRupiah(kpi.totalPengurang)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatNumberId(kpi.countPengurangDai)} orang
            </span>
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              Faktor (−)
            </span>
          </div>
        </div>

        {/* 5. TANGGUNGAN (DPW / DPD & LAINNYA) */}
        <div className="surface-card p-3.5 flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Tanggungan
            </span>
            <Building2 className="h-4 w-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums text-indigo-700 dark:text-indigo-300 truncate">
            {formatRupiah(kpi.totalTanggungan)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatNumberId(kpi.countTanggunganDai)} orang
            </span>
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              DPW / DPD
            </span>
          </div>
        </div>

        {/* 6. PERSAUDARAAN */}
        <div className="surface-card p-3.5 flex flex-col gap-1.5 min-w-0">
          <div className="flex items-center justify-between gap-2">
            <span
              className="text-[11px] font-extrabold uppercase tracking-wider truncate"
              style={{ color: 'var(--text-muted)' }}
            >
              Persaudaraan
            </span>
            <HeartHandshake className="h-4 w-4 text-teal-600 dark:text-teal-400 shrink-0" />
          </div>
          <div className="text-base sm:text-lg font-extrabold tabular-nums text-teal-700 dark:text-teal-300 truncate">
            {formatRupiah(kpi.totalPersaudaraan)}
          </div>
          <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums">
            <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
              {formatNumberId(kpi.countPersaudaraanDai)} orang
            </span>
            <span className="truncate" style={{ color: 'var(--text-muted)' }}>
              DPW / DPD
            </span>
          </div>
        </div>
      </div>

      {/* =====================================================================
          NAVIGASI TAB UTAMA
         ===================================================================== */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border overflow-x-auto max-w-full"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('rekap')}
            className="rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === 'rekap' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'rekap' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            Rekap {formatYearMonthShortId(selectedMonth)} ({filteredMatrixRows.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('daftar')}
            className="rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
            style={{
              backgroundColor: activeTab === 'daftar' ? 'var(--accent-primary)' : 'transparent',
              color: activeTab === 'daftar' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            Daftar Aturan &amp; Riwayat ({scopedRules.length})
          </button>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('pengaturan')}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
              style={{
                backgroundColor: activeTab === 'pengaturan' ? 'var(--accent-primary)' : 'transparent',
                color: activeTab === 'pengaturan' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Settings className="h-3.5 w-3.5" />
              <span>Pengaturan &amp; Pihak Penanggung</span>
            </button>
          )}
        </div>

        <div className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
          Periode aktif: <strong style={{ color: 'var(--text-primary)' }}>{formatYearMonthId(selectedMonth)}</strong> · {kpi.totalDaiTeratur} dari {filteredMatrixRows.length} memiliki catatan
        </div>
      </div>

      {/* =====================================================================
          FILTER BAR RINGKAS (UNTUK TAB REKAP & DAFTAR)
         ===================================================================== */}
      {activeTab !== 'pengaturan' && (
        <UnifiedFilterBar
          searchValue={search}
          onSearchChange={setSearch}
          searchPlaceholder="Cari nama Dai/Daiyah, ID, wilayah, pihak penanggung, atau DPW/DPD..."
          enableKelompokFilter
          fields={[
            {
              type: 'segmented',
              id: 'tk-keaktifan',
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
              id: 'tk-scope',
              label: 'Periode',
              value: daftarScope,
              defaultValue: 'active_month',
              placement: 'inline',
              hidden: activeTab !== 'daftar',
              options: [
                { value: 'active_month', label: `Aktif ${formatYearMonthShortId(selectedMonth)}` },
                { value: 'all_history', label: 'Semua Periode' },
              ],
              onChange: (v) => setDaftarScope(v as 'active_month' | 'all_history'),
            },
            {
              type: 'segmented',
              id: 'tk-gender',
              label: 'Kategori (Dai / Daiyah)',
              value: genderFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              hidden: !isSuperAdmin,
              options: [
                { value: 'ALL', label: 'Semua' },
                { value: 'L', label: 'Dai (L)' },
                { value: 'P', label: 'Daiyah (P)' },
              ],
              onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
            },
            {
              type: 'segmented',
              id: 'tk-category',
              label: 'Komponen Penyesuaian',
              value: categoryFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: 'Semua' },
                ...(activeTab === 'rekap'
                  ? [{ value: 'HAS_ANY', label: 'Ada Catatan', count: kpi.totalDaiTeratur }]
                  : []),
                ...KAFALAH_TANGGUNGAN_CATEGORIES.map((cat) => ({
                  value: cat.key,
                  label: cat.shortLabel,
                })),
              ],
              onChange: (v) =>
                setCategoryFilter(v as 'ALL' | 'HAS_ANY' | KafalahTanggunganCategory),
            },
            {
              type: 'select',
              id: 'tk-wilayah',
              label: 'Provinsi / Wilayah',
              value: wilayahFilter,
              defaultValue: 'ALL',
              placement: 'popover',
              options: [
                { value: 'ALL', label: 'Semua Wilayah' },
                ...wilayahOptions.map((w) => ({ value: w, label: w })),
              ],
              onChange: setWilayahFilter,
            },
          ]}
          sort={
            activeTab === 'rekap'
              ? {
                  sortKey: matrixSortKey,
                  sortDir: matrixSortDir,
                  options: [
                    { value: 'nama', label: 'Urut: Nama' },
                    { value: 'daiId', label: 'Urut: ID Dai' },
                    { value: 'penempatan', label: 'Urut: Penempatan' },
                    { value: 'termin', label: 'Urut: Termin' },
                    { value: 'penambah', label: 'Urut: Penambah' },
                    { value: 'pengurang', label: 'Urut: Pengurang' },
                    { value: 'khusus', label: 'Urut: Khusus' },
                    { value: 'tanggungan', label: 'Urut: Tanggungan' },
                    { value: 'persaudaraan', label: 'Urut: Persaudaraan' },
                  ],
                  onChangeKey: (k) => toggleMatrixSort(k as MatrixSortKey),
                  onToggleDir: () => toggleMatrixSort(matrixSortKey),
                }
              : {
                  sortKey: daftarSortKey,
                  sortDir: daftarSortDir,
                  options: [
                    { value: 'periode', label: 'Urut: Periode' },
                    { value: 'nama', label: 'Urut: Nama' },
                    { value: 'daiId', label: 'Urut: ID Dai' },
                    { value: 'penempatan', label: 'Urut: Penempatan' },
                    { value: 'kategori', label: 'Urut: Kategori' },
                    { value: 'nominal', label: 'Urut: Nominal' },
                  ],
                  onChangeKey: (k) => toggleDaftarSort(k as DaftarSortKey),
                  onToggleDir: () => toggleDaftarSort(daftarSortKey),
                }
          }
          resultCount={activeTab === 'rekap' ? sortedMatrixRows.length : filteredFlatRules.length}
          totalCount={activeTab === 'rekap' ? allMatrixRows.length : scopedRules.length}
          resultLabel={activeTab === 'rekap' ? 'Dai' : 'aturan'}
          resetKelompokOnReset
        />
      )}

      {/* =====================================================================
          TAB 1: REKAP BULANAN PER DAI (MATRIKS 6 KOMPONEN)
         ===================================================================== */}
      {activeTab === 'rekap' && (
        <div className="surface-card overflow-hidden">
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
                  <th
                    className="py-3 px-2.5 w-11 text-center font-semibold sticky left-0 z-20"
                    style={{ backgroundColor: 'var(--bg-popover-muted)' }}
                  >
                    No.
                  </th>
                  <th
                    className="py-3 px-3.5 min-w-[205px] max-w-[240px] sticky left-11 z-20 border-r"
                    style={{
                      backgroundColor: 'var(--bg-popover-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleMatrixSort('nama')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: matrixSortKey === 'nama' ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                      >
                        <span>Dai / Daiyah</span>
                        <span className="text-[10px]">
                          {matrixSortKey === 'nama' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                      <span className="opacity-35">·</span>
                      <button
                        type="button"
                        onClick={() => toggleMatrixSort('daiId')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: matrixSortKey === 'daiId' ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                        title="Urutkan berdasarkan ID Dai"
                      >
                        <span>ID Dai</span>
                        <span className="text-[10px]">
                          {matrixSortKey === 'daiId' ? (matrixSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                    </div>
                  </th>
                  <SortableHeader
                    label="Penempatan Saat Ini"
                    sortKey="penempatan"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    className="py-3 px-3 min-w-[205px]"
                  />
                  <SortableHeader
                    label="Termin"
                    sortKey="termin"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    className="py-3 px-3 min-w-[115px]"
                  />
                  <SortableHeader
                    label="Penambah"
                    sortKey="penambah"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    align="right"
                    className="py-3 px-3 min-w-[130px]"
                  />
                  <SortableHeader
                    label="Pengurang"
                    sortKey="pengurang"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    align="right"
                    className="py-3 px-3 min-w-[130px]"
                  />
                  <SortableHeader
                    label="Khusus"
                    sortKey="khusus"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    align="right"
                    className="py-3 px-3 min-w-[135px]"
                  />
                  <SortableHeader
                    label="Tanggungan Pihak Lain"
                    sortKey="tanggungan"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    className="py-3 px-3 min-w-[175px]"
                  />
                  <SortableHeader
                    label="Persaudaraan DPW / DPD"
                    sortKey="persaudaraan"
                    activeKey={matrixSortKey}
                    direction={matrixSortDir}
                    onToggle={toggleMatrixSort}
                    className="py-3 px-3 min-w-[185px]"
                  />
                  <th className="py-3 px-3.5 text-right font-semibold min-w-[100px]">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {isLoading && matrixPagination.paginatedItems.length === 0 ? (
                  <TableSkeletonRows rows={6} columns={10} />
                ) : (
                  <>
                    {matrixPagination.paginatedItems.map((row, idx) => {
                      const s = row.summary;
                      return (
                        <tr key={row.user.id}>
                          <td className="py-3 px-2.5 text-center tabular-nums font-semibold sticky left-0 z-10 sticky-cell-zebra" style={{ color: 'var(--text-muted)' }}>
                            {matrixPagination.startIndex + idx + 1}
                          </td>
                          <td
                            className="py-3 px-3.5 sticky left-11 z-10 sticky-cell-zebra border-r"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center gap-2.5 min-w-0">
                              <SyariAvatar
                                name={row.nama}
                                gender={row.user.gender}
                                photoUrl={row.user.profil?.fotoWajahUrl}
                                size="sm"
                              />
                              <div className="min-w-0">
                                <div className="font-bold truncate max-w-[170px]" style={{ color: 'var(--text-primary)' }} title={row.nama}>
                                  {row.nama}
                                </div>
                                <div className="text-[10px] truncate max-w-[170px]" style={{ color: 'var(--text-muted)' }} title={row.user.id}>
                                  <span className="font-mono-code">{row.user.id}</span>
                                </div>
                              </div>
                            </div>
                          </td>

                          {/* Penempatan Saat Ini */}
                          <td className="py-3 px-3" title={row.penempatanLengkap}>
                            {row.penempatanLengkap === 'Belum Diatur' ? (
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Belum Diatur
                              </span>
                            ) : (
                              <div className="min-w-0 max-w-[230px]">
                                <div
                                  className="font-semibold text-[11px] leading-snug truncate flex items-center gap-1"
                                  style={{ color: 'var(--text-primary)' }}
                                >
                                  <MapPin className="h-3 w-3 shrink-0 opacity-70" style={{ color: 'var(--accent-primary)' }} />
                                  <span className="truncate">{row.penempatanUtama}</span>
                                </div>
                                {row.penempatanSub && (
                                  <div
                                    className="text-[10px] leading-snug truncate pl-4"
                                    style={{ color: 'var(--text-muted)' }}
                                  >
                                    {row.penempatanSub}
                                  </div>
                                )}
                              </div>
                            )}
                          </td>

                          {/* Termin */}
                          <td className="py-3 px-3 whitespace-nowrap">
                            {s.terminRule ? (
                              <div>
                                <div className="font-bold text-sky-700 dark:text-sky-300">
                                  {s.terminRule.terminTanggal}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {describeRuleValidityForMonth(s.terminRule, selectedMonth)}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Penambah */}
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {s.totalPenambah > 0 ? (
                              <div>
                                <div className="font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                                  +{formatRupiah(s.totalPenambah)}
                                </div>
                                <div className="text-[10px] truncate max-w-[140px] ml-auto" style={{ color: 'var(--text-muted)' }} title={s.penambahList.map((x) => x.keterangan).filter(Boolean).join(', ')}>
                                  {s.penambahList.length > 1
                                    ? `${s.penambahList.length} item`
                                    : s.penambahList[0]?.keterangan || describeRuleValidityForMonth(s.penambahList[0], selectedMonth)}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Pengurang */}
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {s.totalPengurang > 0 ? (
                              <div>
                                <div className="font-bold tabular-nums text-rose-700 dark:text-rose-400">
                                  -{formatRupiah(s.totalPengurang)}
                                </div>
                                <div className="text-[10px] truncate max-w-[140px] ml-auto" style={{ color: 'var(--text-muted)' }} title={s.pengurangList.map((x) => x.keterangan).filter(Boolean).join(', ')}>
                                  {s.pengurangList.length > 1
                                    ? `${s.pengurangList.length} item`
                                    : s.pengurangList[0]?.keterangan || describeRuleValidityForMonth(s.pengurangList[0], selectedMonth)}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Khusus */}
                          <td className="py-3 px-3 text-right whitespace-nowrap">
                            {s.khususRule ? (
                              <div>
                                <div className="font-bold tabular-nums text-amber-700 dark:text-amber-300">
                                  {formatRupiah(s.khususRule.nominal)}
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Non-kinerja · {formatYearMonthShortId(s.khususRule.bulanMulai)}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Tanggungan Pihak Lain */}
                          <td className="py-3 px-3">
                            {s.tanggunganList.length > 0 ? (
                              <div className="space-y-0.5">
                                {s.hasFullTanggungan ? (
                                  <div className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                    Full 100% Kafalah
                                  </div>
                                ) : (
                                  <div className="font-bold tabular-nums text-indigo-700 dark:text-indigo-300">
                                    {formatRupiah(s.totalTanggungan)}
                                  </div>
                                )}
                                <div className="text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                                  {s.tanggunganList
                                    .map((t) =>
                                      t.keterangan
                                        ? `${t.pihakPenanggung} (${t.keterangan})`
                                        : t.pihakPenanggung
                                    )
                                    .join(' · ')}
                                  {s.hasFullTanggungan && ' · Lajnah Rp 0'}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Persaudaraan DPW / DPD */}
                          <td className="py-3 px-3">
                            {s.persaudaraanList.length > 0 ? (
                              <div className="space-y-0.5">
                                {s.hasFullPersaudaraan ? (
                                  <div className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-extrabold bg-teal-500/15 text-teal-700 dark:text-teal-300">
                                    Full 100% Kafalah
                                  </div>
                                ) : (
                                  <div className="font-bold tabular-nums text-teal-700 dark:text-teal-300">
                                    {formatRupiah(s.totalPersaudaraan)}
                                  </div>
                                )}
                                <div className="text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                                  {s.persaudaraanList
                                    .map((p) =>
                                      p.persaudaraanKodeWilayah
                                        ? `${p.persaudaraanNamaWilayah} (${p.persaudaraanKodeWilayah})`
                                        : p.persaudaraanNamaWilayah
                                    )
                                    .join(' · ')}
                                  {s.hasFullPersaudaraan && ' · Lajnah Rp 0'}
                                </div>
                              </div>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>

                          {/* Aksi */}
                          <td className="py-3 px-3.5 text-right whitespace-nowrap">
                            <button
                              type="button"
                              onClick={() => setManageDaiId(row.user.id)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap hover:opacity-85"
                              style={{
                                borderColor: s.hasAnyRule ? 'var(--accent-primary)' : 'var(--border-subtle)',
                                backgroundColor: s.hasAnyRule ? 'var(--accent-soft)' : 'var(--bg-surface)',
                                color: s.hasAnyRule ? 'var(--accent-primary)' : 'var(--text-primary)',
                              }}
                            >
                              {canEdit ? <Edit3 className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                              <span>{canEdit ? 'Kelola' : 'Rincian'}</span>
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                    {matrixPagination.totalItems === 0 && (
                      <tr>
                        <td colSpan={10} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                          Tidak ada Dai/Daiyah yang cocok dengan filter pencarian pada bulan {formatYearMonthId(selectedMonth)}.
                        </td>
                      </tr>
                    )}
                  </>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            page={matrixPagination.page}
            totalPages={matrixPagination.totalPages}
            pageSize={matrixPagination.pageSize}
            totalItems={matrixPagination.totalItems}
            startIndex={matrixPagination.startIndex}
            endIndex={matrixPagination.endIndex}
            onPageChange={matrixPagination.setPage}
            onPageSizeChange={matrixPagination.setPageSize}
            itemLabel={isAdminMuslimah ? 'Daiyah' : 'Dai'}
          />
        </div>
      )}

      {/* =====================================================================
          TAB 2: DAFTAR ATURAN & RIWAYAT PER BULAN
         ===================================================================== */}
      {activeTab === 'daftar' && (
        <div className="surface-card overflow-hidden">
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
                  <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                  <th className="py-3 px-3.5 min-w-[190px]">
                    <div className="inline-flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => toggleDaftarSort('nama')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: daftarSortKey === 'nama' ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                      >
                        <span>Dai / Daiyah</span>
                        <span className="text-[10px]">
                          {daftarSortKey === 'nama' ? (daftarSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                      <span className="opacity-35">·</span>
                      <button
                        type="button"
                        onClick={() => toggleDaftarSort('daiId')}
                        className="inline-flex items-center gap-1 font-semibold cursor-pointer hover:opacity-80"
                        style={{
                          color: daftarSortKey === 'daiId' ? 'var(--accent-primary)' : 'var(--text-muted)',
                        }}
                        title="Urutkan berdasarkan ID Dai"
                      >
                        <span>ID Dai</span>
                        <span className="text-[10px]">
                          {daftarSortKey === 'daiId' ? (daftarSortDir === 'asc' ? '↑' : '↓') : '↕'}
                        </span>
                      </button>
                    </div>
                  </th>
                  <SortableHeader
                    label="Penempatan Saat Ini"
                    sortKey="penempatan"
                    activeKey={daftarSortKey}
                    direction={daftarSortDir}
                    onToggle={toggleDaftarSort}
                    className="py-3 px-3 min-w-[195px]"
                  />
                  <SortableHeader
                    label="Kategori"
                    sortKey="kategori"
                    activeKey={daftarSortKey}
                    direction={daftarSortDir}
                    onToggle={toggleDaftarSort}
                    className="py-3 px-3 min-w-[125px]"
                  />
                  <SortableHeader
                    label="Nominal / Termin"
                    sortKey="nominal"
                    activeKey={daftarSortKey}
                    direction={daftarSortDir}
                    onToggle={toggleDaftarSort}
                    align="right"
                    className="py-3 px-3 min-w-[135px]"
                  />
                  <SortableHeader
                    label="Pihak / Wilayah & Keterangan"
                    sortKey="detail"
                    activeKey={daftarSortKey}
                    direction={daftarSortDir}
                    onToggle={toggleDaftarSort}
                    className="py-3 px-3 min-w-[210px]"
                  />
                  <SortableHeader
                    label="Periode Berlaku"
                    sortKey="periode"
                    activeKey={daftarSortKey}
                    direction={daftarSortDir}
                    onToggle={toggleDaftarSort}
                    className="py-3 px-3 min-w-[165px]"
                  />
                  {canEdit && <th className="py-3 px-3.5 text-right font-semibold min-w-[140px]">Aksi</th>}
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {daftarPagination.paginatedItems.map((rule, idx) => {
                  const meta = CATEGORY_META_MAP[rule.kategori];
                  const u = daiMap.get(rule.daiId.trim().toUpperCase());
                  const unitP = (u?.unitPenempatan || '').trim();
                  const kabP = (u?.kabupatenPenempatan || '').trim();
                  const provP = (u?.provinsiPenempatan || '').trim();
                  const penempatanUtama = unitP || kabP || provP || '';
                  const penempatanSub = unitP
                    ? [kabP, provP].filter(Boolean).join(', ')
                    : kabP && provP
                      ? provP
                      : '';
                  const penempatanFull = [unitP, kabP, provP].filter(Boolean).join(' · ');
                  const canSplitAtSelected =
                    isRuleActiveInMonth(rule, selectedMonth) &&
                    compareYearMonth(selectedMonth, rule.bulanMulai) > 0;
                  return (
                    <tr key={rule.id}>
                      <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {daftarPagination.startIndex + idx + 1}
                      </td>
                      <td className="py-3 px-3.5">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {u ? getCanonicalDaiName(u) : rule.namaDai || rule.daiId}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono-code">{rule.daiId}</span>
                        </div>
                      </td>
                      <td className="py-3 px-3" title={penempatanFull || 'Belum Diatur'}>
                        {penempatanUtama ? (
                          <div className="min-w-0 max-w-[220px]">
                            <div
                              className="font-semibold text-[11px] leading-snug truncate flex items-center gap-1"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              <MapPin className="h-3 w-3 shrink-0 opacity-70" style={{ color: 'var(--accent-primary)' }} />
                              <span className="truncate">{penempatanUtama}</span>
                            </div>
                            {penempatanSub && (
                              <div className="text-[10px] leading-snug truncate pl-4" style={{ color: 'var(--text-muted)' }}>
                                {penempatanSub}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            Belum Diatur
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <span className={`font-bold ${meta.accentText}`}>{meta.shortLabel}</span>
                      </td>
                      <td className="py-3 px-3 text-right whitespace-nowrap">
                        {rule.kategori === 'termin' ? (
                          <span className="font-bold text-sky-700 dark:text-sky-300">
                            {rule.terminTanggal || '-'}
                          </span>
                        ) : rule.isFullTanggungan ? (
                          <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                            Full 100%
                          </span>
                        ) : (
                          <span className={`font-bold tabular-nums ${meta.accentText}`}>
                            {rule.kategori === 'pengurang' ? '-' : rule.kategori === 'penambah' ? '+' : ''}
                            {formatRupiah(rule.nominal)}
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-3">
                        {rule.kategori === 'tanggungan' && rule.pihakPenanggung && (
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            Pihak: {rule.pihakPenanggung}
                          </div>
                        )}
                        {rule.kategori === 'persaudaraan' && rule.persaudaraanNamaWilayah && (
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {rule.persaudaraanNamaWilayah}{' '}
                            {rule.persaudaraanKodeWilayah && (
                              <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                ({rule.persaudaraanKodeWilayah})
                              </span>
                            )}
                          </div>
                        )}
                        <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                          {rule.keterangan || (rule.kategori === 'tanggungan' || rule.kategori === 'persaudaraan' ? '' : '—')}
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        <div className="font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {formatRulePeriodLabel(rule)}
                        </div>
                        {rule.updatedBy && (
                          <div className="text-[10px] truncate max-w-[160px]" style={{ color: 'var(--text-muted)' }}>
                            Oleh {rule.updatedBy}
                          </div>
                        )}
                      </td>
                      {canEdit && (
                        <td className="py-3 px-3.5 text-right whitespace-nowrap">
                          {confirmDeleteId === rule.id ? (
                            <div className="inline-flex items-center gap-1">
                              <button
                                type="button"
                                disabled={deletingId === rule.id}
                                onClick={() => handleConfirmDelete(rule)}
                                className="rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                              >
                                {deletingId === rule.id ? '...' : 'Hapus'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                              >
                                Batal
                              </button>
                            </div>
                          ) : (
                            <div className="inline-flex items-center gap-1">
                              {canSplitAtSelected && (
                                <button
                                  type="button"
                                  onClick={() => openSplitFromSelectedMonth(rule)}
                                  className="p-1.5 rounded-lg border cursor-pointer"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                                  title={`Ubah mulai ${formatYearMonthShortId(selectedMonth)} (jaga riwayat bulan sebelumnya)`}
                                >
                                  <Scissors className="h-3.5 w-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(rule)}
                                className="p-1.5 rounded-lg border cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                title="Edit aturan"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(rule.id)}
                                className="p-1.5 rounded-lg border cursor-pointer text-rose-600 dark:text-rose-400"
                                style={{ borderColor: 'var(--border-subtle)' }}
                                title="Hapus permanen"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          )}
                        </td>
                      )}
                    </tr>
                  );
                })}
                {daftarPagination.totalItems === 0 && (
                  <tr>
                    <td
                      colSpan={canEdit ? 8 : 7}
                      className="py-10 text-center"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Belum ada catatan tanggungan atau penyesuaian kafalah pada filter ini.
                      {canEdit && ' Klik "Tambah Data" untuk membuat aturan baru.'}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            page={daftarPagination.page}
            totalPages={daftarPagination.totalPages}
            pageSize={daftarPagination.pageSize}
            totalItems={daftarPagination.totalItems}
            startIndex={daftarPagination.startIndex}
            endIndex={daftarPagination.endIndex}
            onPageChange={daftarPagination.setPage}
            onPageSizeChange={daftarPagination.setPageSize}
            itemLabel="aturan"
          />
        </div>
      )}

      {/* =====================================================================
          TAB 3: PENGATURAN & HAK AKSES (KHUSUS SUPER ADMIN)
         ===================================================================== */}
      {activeTab === 'pengaturan' && isSuperAdmin && (
        <div className="space-y-5">
          {/* 1. Hak Akses Edit Admin & Admin Muslimah (Terpisah) */}
          <div className="surface-card p-5 space-y-4">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Hak Akses Edit Pengelola (Terpisah)
              </h2>
              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Secara bawaan, Admin dan Admin Muslimah hanya dapat melihat data. Aktifkan izin di bawah jika ingin memberikan wewenang edit sesuai cakupannya masing-masing.
              </p>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
              <div
                className="rounded-xl border p-4 flex items-center justify-between gap-3"
                style={{
                  borderColor: cfgAllowAdmin ? 'var(--status-success)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Admin (Ikhwan) — Cakupan Dai
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {cfgAllowAdmin
                      ? 'Diizinkan menambah, mengubah, dan menghapus data Dai.'
                      : 'Hanya dapat melihat data Dai (tidak bisa mengedit).'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCfgAllowAdmin((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    cfgAllowAdmin
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {cfgAllowAdmin ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  <span>{cfgAllowAdmin ? 'Diizinkan' : 'Terkunci'}</span>
                </button>
              </div>

              <div
                className="rounded-xl border p-4 flex items-center justify-between gap-3"
                style={{
                  borderColor: cfgAllowMuslimah ? 'var(--status-success)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="space-y-0.5">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Admin Muslimah (Akhwat) — Cakupan Daiyah
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {cfgAllowMuslimah
                      ? 'Diizinkan menambah, mengubah, dan menghapus data Daiyah.'
                      : 'Hanya dapat melihat data Daiyah (tidak bisa mengedit).'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setCfgAllowMuslimah((prev) => !prev)}
                  className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap shrink-0 transition-colors ${
                    cfgAllowMuslimah
                      ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                  }`}
                >
                  {cfgAllowMuslimah ? <Unlock className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
                  <span>{cfgAllowMuslimah ? 'Diizinkan' : 'Terkunci'}</span>
                </button>
              </div>
            </div>
          </div>

          {/* 2. Daftar Pihak Penanggung (Kategori Tanggungan) */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            <div className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Daftar Pihak Penanggung (Kategori Tanggungan)
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Pilihan pihak selain DPP yang menanggung kafalah Dai/Daiyah. Dapat ditambah, diubah namanya, atau diatur urutannya.
                </p>
              </div>

              <div className="flex gap-2">
                <input
                  type="text"
                  value={newPihakInput}
                  onChange={(e) => setNewPihakInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddPihak();
                    }
                  }}
                  placeholder="Tambah pihak penanggung baru (mis. Yayasan / Muhsinin)..."
                  className="input-field flex-1 px-3 py-2 text-xs"
                />
                <button
                  type="button"
                  onClick={handleAddPihak}
                  className="btn-primary inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah</span>
                </button>
              </div>

              <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                {cfgPihakList.map((item, idx) => (
                  <div
                    key={`${item}-${idx}`}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    {editingPihakIdx === idx ? (
                      <div className="flex items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingPihakVal}
                          onChange={(e) => setEditingPihakVal(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitEditPihak(idx);
                            if (e.key === 'Escape') setEditingPihakIdx(null);
                          }}
                          className="input-field flex-1 px-2.5 py-1 text-xs"
                          autoFocus
                        />
                        <button
                          type="button"
                          onClick={() => handleCommitEditPihak(idx)}
                          className="p-1.5 rounded-lg bg-emerald-600 text-white cursor-pointer"
                          title="Simpan nama"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingPihakIdx(null)}
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                          title="Batal"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="tabular-nums text-[11px] font-semibold w-5" style={{ color: 'var(--text-muted)' }}>
                            {idx + 1}.
                          </span>
                          <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                            {item}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMovePihak(idx, -1)}
                            className="p-1 rounded border cursor-pointer disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            title="Naikkan"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === cfgPihakList.length - 1}
                            onClick={() => handleMovePihak(idx, 1)}
                            className="p-1 rounded border cursor-pointer disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            title="Turunkan"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setEditingPihakIdx(idx);
                              setEditingPihakVal(item);
                            }}
                            className="p-1 rounded border cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                            title="Ubah nama"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={cfgPihakList.length <= 1}
                            onClick={() =>
                              setCfgPihakList((prev) => prev.filter((_, i) => i !== idx))
                            }
                            className="p-1 rounded border cursor-pointer text-rose-600 dark:text-rose-400 disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)' }}
                            title="Hapus"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>

            {/* 3. Daftar Termin Pencairan (Nama + Rentang Tanggal) */}
            <div className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Pengaturan Daftar Termin Pencairan
                </h2>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  Tambahkan, ubah nama, dan atur rentang tanggal (dari tanggal berapa sampai tanggal berapa) untuk setiap termin pencairan kafalah.
                </p>
              </div>

              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2 items-end">
                  <div className="sm:col-span-5">
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Nama Termin
                    </label>
                    <input
                      type="text"
                      value={newTerminNama}
                      onChange={(e) => setNewTerminNama(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleAddTermin();
                        }
                      }}
                      placeholder={`Mis. Termin ${cfgTerminOptions.length + 1}`}
                      className="input-field w-full px-3 py-2 text-xs"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Dari Tgl
                    </label>
                    <select
                      value={newTerminStart}
                      onChange={(e) => {
                        const s = clampDayOfMonth(Number(e.target.value), 1);
                        setNewTerminStart(s);
                        if (newTerminEnd < s) setNewTerminEnd(s);
                      }}
                      className="input-field w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
                    >
                      {DAY_OF_MONTH_OPTIONS.map((d) => (
                        <option key={d} value={d}>
                          Tgl {d}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="sm:col-span-4 flex items-end gap-1.5">
                    <div className="flex-1">
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                        Sampai Tgl
                      </label>
                      <select
                        value={Math.max(newTerminStart, newTerminEnd)}
                        onChange={(e) => setNewTerminEnd(clampDayOfMonth(Number(e.target.value), newTerminStart))}
                        className="input-field w-full px-2.5 py-2 text-xs font-semibold tabular-nums"
                      >
                        {DAY_OF_MONTH_OPTIONS.filter((d) => d >= newTerminStart).map((d) => (
                          <option key={d} value={d}>
                            Tgl {d}
                          </option>
                        ))}
                      </select>
                    </div>
                    <button
                      type="button"
                      onClick={handleAddTermin}
                      className="btn-primary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
                    >
                      <Plus className="h-3.5 w-3.5" />
                      <span>Tambah</span>
                    </button>
                  </div>
                </div>
              </div>

              <div className="divide-y rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                {cfgTerminOptions.map((opt, idx) => (
                  <div
                    key={opt.id}
                    className="px-3 py-2.5 flex items-center justify-between gap-2 text-xs"
                    style={{ backgroundColor: 'var(--bg-surface)' }}
                  >
                    {editingTerminId === opt.id ? (
                      <div className="flex flex-wrap items-center gap-1.5 flex-1">
                        <input
                          type="text"
                          value={editingTerminNama}
                          onChange={(e) => setEditingTerminNama(e.target.value)}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter') handleCommitEditTermin(opt.id);
                            if (e.key === 'Escape') setEditingTerminId(null);
                          }}
                          className="input-field flex-1 min-w-[110px] px-2.5 py-1 text-xs font-semibold"
                          autoFocus
                        />
                        <select
                          aria-label="Dari tanggal"
                          value={editingTerminStart}
                          onChange={(e) => {
                            const s = clampDayOfMonth(Number(e.target.value), 1);
                            setEditingTerminStart(s);
                            if (editingTerminEnd < s) setEditingTerminEnd(s);
                          }}
                          className="input-field px-2 py-1 text-xs font-semibold tabular-nums"
                        >
                          {DAY_OF_MONTH_OPTIONS.map((d) => (
                            <option key={d} value={d}>
                              Tgl {d}
                            </option>
                          ))}
                        </select>
                        <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>s.d.</span>
                        <select
                          aria-label="Sampai tanggal"
                          value={Math.max(editingTerminStart, editingTerminEnd)}
                          onChange={(e) =>
                            setEditingTerminEnd(clampDayOfMonth(Number(e.target.value), editingTerminStart))
                          }
                          className="input-field px-2 py-1 text-xs font-semibold tabular-nums"
                        >
                          {DAY_OF_MONTH_OPTIONS.filter((d) => d >= editingTerminStart).map((d) => (
                            <option key={d} value={d}>
                              Tgl {d}
                            </option>
                          ))}
                        </select>
                        <button
                          type="button"
                          onClick={() => handleCommitEditTermin(opt.id)}
                          className="p-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white cursor-pointer"
                          title="Simpan termin"
                        >
                          <Check className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingTerminId(null)}
                          className="p-1.5 rounded-lg border cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          title="Batal"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="tabular-nums text-[11px] font-semibold w-5 shrink-0" style={{ color: 'var(--text-muted)' }}>
                            {idx + 1}.
                          </span>
                          <CalendarClock className="h-3.5 w-3.5 text-sky-600 dark:text-sky-400 shrink-0" />
                          <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {opt.nama}
                          </span>
                          <span
                            className="text-[11px] font-semibold tabular-nums px-2 py-0.5 rounded-md border shrink-0"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface-muted)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {formatTerminDateRange(opt)}
                          </span>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            disabled={idx === 0}
                            onClick={() => handleMoveTermin(idx, -1)}
                            className="p-1 rounded border cursor-pointer disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            title="Naikkan"
                          >
                            <ArrowUp className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={idx === cfgTerminOptions.length - 1}
                            onClick={() => handleMoveTermin(idx, 1)}
                            className="p-1 rounded border cursor-pointer disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            title="Turunkan"
                          >
                            <ArrowDown className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            onClick={() => handleStartEditTermin(opt)}
                            className="p-1 rounded border cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                            title="Ubah termin"
                          >
                            <Pencil className="h-3 w-3" />
                          </button>
                          <button
                            type="button"
                            disabled={cfgTerminOptions.length <= 1}
                            onClick={() =>
                              setCfgTerminOptions((prev) => prev.filter((item) => item.id !== opt.id))
                            }
                            className="p-1 rounded border cursor-pointer text-rose-600 dark:text-rose-400 disabled:opacity-30"
                            style={{ borderColor: 'var(--border-subtle)' }}
                            title="Hapus"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </div>
                      </>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>

          <div className="flex justify-end">
            <SaveButton
              type="button"
              onClick={handleSaveSettings}
              state={cfgSaveState}
              label="Simpan Semua Pengaturan"
              savingLabel="Menyimpan..."
              savedLabel="Pengaturan Tersimpan!"
            />
          </div>
        </div>
      )}

      {/* =====================================================================
          MODAL 1: KELOLA / RINCIAN 6 KOMPONEN UNTUK 1 DAI PADA BULAN TERPILIH
         ===================================================================== */}
      <AppModal
        open={Boolean(managedRow)}
        onClose={() => {
          setManageDaiId(null);
          setConfirmDeleteId(null);
        }}
        maxWidthClass="max-w-3xl"
        title={managedRow ? `${managedRow.nama}` : 'Rincian Tanggungan Kafalah'}
        subtitle={
          managedRow
            ? `${managedRow.user.id} · Periode ${formatYearMonthId(selectedMonth)}`
            : undefined
        }
        footer={
          <div className="flex items-center justify-between gap-2">
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Perubahan yang dibuat mulai {formatYearMonthShortId(selectedMonth)} tidak akan merusak catatan bulan sebelumnya.
            </div>
            <button
              type="button"
              onClick={() => setManageDaiId(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Tutup
            </button>
          </div>
        }
      >
        {managedRow && (
          <div className="space-y-4">
            {/* Informasi Penempatan Saat Ini */}
            <div
              className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <MapPin className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
              <div className="min-w-0">
                <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  Penempatan Saat Ini
                </div>
                <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {managedRow.penempatanUtama}
                </div>
                {managedRow.penempatanSub && (
                  <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {managedRow.penempatanSub}
                  </div>
                )}
              </div>
            </div>

            {KAFALAH_TANGGUNGAN_CATEGORIES.map((cat) => {
              const items = managedRow.summary.allActiveRules.filter((r) => r.kategori === cat.key);
              return (
                <div
                  key={cat.key}
                  className="rounded-xl border overflow-hidden"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="px-3.5 py-2.5 flex items-center justify-between gap-2 border-b"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div>
                      <div className={`text-xs font-extrabold ${cat.accentText}`}>
                        {cat.label}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {cat.description}
                      </div>
                    </div>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => openAddModal(managedRow.user.id, cat.key)}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer whitespace-nowrap shrink-0"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Plus className="h-3 w-3" />
                        <span>Tambah {cat.shortLabel}</span>
                      </button>
                    )}
                  </div>

                  <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {items.length === 0 ? (
                      <div className="px-3.5 py-3 text-xs" style={{ color: 'var(--text-muted)' }}>
                        Belum ada pengaturan {cat.shortLabel.toLowerCase()} pada {formatYearMonthId(selectedMonth)}.
                      </div>
                    ) : (
                      items.map((rule) => {
                        const isInherited = compareYearMonth(selectedMonth, rule.bulanMulai) > 0;
                        return (
                          <div
                            key={rule.id}
                            className="px-3.5 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 text-xs"
                            style={{ backgroundColor: 'var(--bg-surface)' }}
                          >
                            <div className="space-y-0.5 min-w-0">
                              <div className="flex flex-wrap items-center gap-2">
                                <span className={`font-extrabold tabular-nums ${cat.accentText}`}>
                                  {rule.kategori === 'termin'
                                    ? rule.terminTanggal
                                    : rule.isFullTanggungan
                                      ? 'Full 100% Kafalah (Lajnah Rp 0)'
                                      : `${rule.kategori === 'pengurang' ? '-' : rule.kategori === 'penambah' ? '+' : ''}${formatRupiah(rule.nominal)}`}
                                </span>
                                <span style={{ color: 'var(--text-muted)' }}>·</span>
                                <span className="font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                  {formatRulePeriodLabel(rule)}
                                </span>
                              </div>
                              {rule.kategori === 'tanggungan' && rule.pihakPenanggung && (
                                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  Pihak Penanggung: {rule.pihakPenanggung}
                                </div>
                              )}
                              {rule.kategori === 'persaudaraan' && rule.persaudaraanNamaWilayah && (
                                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {rule.persaudaraanNamaWilayah}
                                  {rule.persaudaraanKodeWilayah
                                    ? ` · Kode Wilayah ${rule.persaudaraanKodeWilayah}`
                                    : ''}
                                </div>
                              )}
                              {rule.keterangan && (
                                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  {rule.keterangan}
                                </div>
                              )}
                            </div>

                            {canEdit && (
                              <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                                {isInherited && (
                                  <>
                                    <button
                                      type="button"
                                      onClick={() => openSplitFromSelectedMonth(rule)}
                                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                                      style={{
                                        borderColor: 'var(--accent-primary)',
                                        color: 'var(--accent-primary)',
                                        backgroundColor: 'var(--accent-soft)',
                                      }}
                                    >
                                      <Scissors className="h-3 w-3" />
                                      <span>Ubah Mulai {formatYearMonthShortId(selectedMonth)}</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={stoppingRuleId === rule.id}
                                      onClick={() => handleStopRuleFromSelectedMonth(rule)}
                                      className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap text-amber-700 dark:text-amber-300"
                                      style={{ borderColor: 'var(--border-subtle)' }}
                                    >
                                      <span>
                                        {stoppingRuleId === rule.id
                                          ? 'Menghentikan...'
                                          : `Hentikan di ${formatYearMonthShortId(selectedMonth)}`}
                                      </span>
                                    </button>
                                  </>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openEditModal(rule)}
                                  className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                >
                                  <Edit3 className="h-3 w-3" />
                                  <span>Edit</span>
                                </button>
                                {confirmDeleteId === rule.id ? (
                                  <button
                                    type="button"
                                    disabled={deletingId === rule.id}
                                    onClick={() => handleConfirmDelete(rule)}
                                    className="rounded-lg bg-rose-600 px-2.5 py-1 text-[11px] font-semibold text-white cursor-pointer"
                                  >
                                    {deletingId === rule.id ? '...' : 'Ya, Hapus'}
                                  </button>
                                ) : (
                                  <button
                                    type="button"
                                    onClick={() => setConfirmDeleteId(rule.id)}
                                    className="p-1.5 rounded-lg border cursor-pointer text-rose-600 dark:text-rose-400"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                    title="Hapus permanen"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                )}
                              </div>
                            )}
                          </div>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </AppModal>

      {/* =====================================================================
          MODAL 2: FORM TAMBAH / EDIT / SPLIT ATURAN TANGGUNGAN KAFALAH
         ===================================================================== */}
      <AppModal
        open={editorOpen}
        onClose={() => setEditorOpen(false)}
        maxWidthClass="max-w-xl"
        title={
          splitSourceRule
            ? `Ubah Mulai ${formatYearMonthId(formBulanMulai)}`
            : editingRuleId
              ? 'Ubah Data Tanggungan & Penyesuaian Kafalah'
              : 'Tambah Data Tanggungan & Penyesuaian Kafalah'
        }
        subtitle="Atur berlaku seterusnya atau hanya pada rentang bulan tertentu sesuai kebutuhan."
        onSubmit={handleSubmitForm}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditorOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label={splitSourceRule ? 'Terapkan Perubahan' : 'Simpan Data'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {splitSourceRule && (
            <div
              className="rounded-xl border p-3 text-xs"
              style={{
                borderColor: 'var(--accent-primary)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--text-primary)',
              }}
            >
              <strong>Mode Perbarui Mulai Bulan Ini:</strong> Aturan lama (sejak{' '}
              {formatYearMonthShortId(splitSourceRule.bulanMulai)}) otomatis dihentikan pada{' '}
              <strong>{formatYearMonthShortId(shiftYearMonth(formBulanMulai, -1))}</strong> agar riwayat bulan sebelumnya tetap utuh, lalu aturan baru di bawah mulai berlaku pada{' '}
              <strong>{formatYearMonthShortId(formBulanMulai)}</strong>.
            </div>
          )}

          {formError && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          {/* 1. Pilih Dai / Daiyah */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Dai / Daiyah <span className="text-rose-500">*</span>
            </label>
            <SearchableSelect
              value={formDaiId}
              onChange={setFormDaiId}
              options={daiSelectOptions}
              placeholder="Cari nama, ID, atau penempatan Dai/Daiyah..."
              searchPlaceholder="Ketik nama, ID, lembaga, atau wilayah..."
              disabled={Boolean(editingRuleId || splitSourceRule)}
              clearable={false}
            />
            {(() => {
              const selectedDai = formDaiId ? daiMap.get(formDaiId.trim().toUpperCase()) : undefined;
              if (!selectedDai) return null;
              const unitP = (selectedDai.unitPenempatan || '').trim();
              const kabP = (selectedDai.kabupatenPenempatan || '').trim();
              const provP = (selectedDai.provinsiPenempatan || '').trim();
              const utama = unitP || kabP || provP || 'Belum Diatur';
              const sub = unitP
                ? [kabP, provP].filter(Boolean).join(', ')
                : kabP && provP
                  ? provP
                  : '';
              return (
                <div
                  className="mt-2 rounded-xl border px-3 py-2 flex items-start gap-2"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <MapPin className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
                  <div className="min-w-0 text-[11px] leading-snug">
                    <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Penempatan Saat Ini:{' '}
                    </span>
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {utama}
                    </span>
                    {sub && (
                      <span style={{ color: 'var(--text-secondary)' }}> — {sub}</span>
                    )}
                  </div>
                </div>
              );
            })()}
          </div>

          {/* 2. Pilih Kategori (6 Poin) */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Kategori Pengaturan <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {KAFALAH_TANGGUNGAN_CATEGORIES.map((cat) => {
                const active = formKategori === cat.key;
                return (
                  <button
                    key={cat.key}
                    type="button"
                    disabled={Boolean(splitSourceRule)}
                    onClick={() => {
                      setFormKategori(cat.key);
                      setFormError('');
                    }}
                    className="rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer disabled:opacity-60"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <div
                      className="font-bold text-xs"
                      style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                    >
                      {cat.shortLabel}
                    </div>
                    <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                      {cat.key === 'termin'
                        ? 'Tanggal pencairan'
                        : cat.key === 'penambah'
                          ? 'Di luar kinerja'
                          : cat.key === 'pengurang'
                            ? 'Potongan kafalah'
                            : cat.key === 'khusus'
                              ? 'Non-nilai kinerja'
                              : cat.key === 'tanggungan'
                                ? 'Selain DPP'
                                : 'Program DPW/DPD'}
                    </div>
                  </button>
                );
              })}
            </div>
            <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {CATEGORY_META_MAP[formKategori].description}
            </p>
          </div>

          {/* 3A. Field Khusus TERMIN */}
          {formKategori === 'termin' && (
            <div className="space-y-2.5">
              <label className="block font-semibold" style={{ color: 'var(--text-primary)' }}>
                Pilih Termin Pencairan <span className="text-rose-500">*</span>
              </label>
              <div className="grid grid-cols-2 gap-2">
                {config.terminOptions.map((opt) => {
                  const fullLabel = formatTerminOptionLabel(opt);
                  const active =
                    formTerminTanggal === fullLabel ||
                    matchTerminOptionForRule(formTerminTanggal, [opt]) !== null;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFormTerminTanggal(fullLabel)}
                      className="rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <div
                        className="font-bold text-xs"
                        style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                      >
                        {opt.nama}
                      </div>
                      <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatTerminDateRange(opt)}
                      </div>
                    </button>
                  );
                })}
              </div>
              <select
                aria-label="Pilih Termin Pencairan"
                value={formTerminTanggal}
                onChange={(e) => setFormTerminTanggal(e.target.value)}
                className="input-field w-full px-3 py-2 text-xs font-semibold"
              >
                {!config.terminOptions.some(
                  (opt) => formatTerminOptionLabel(opt) === formTerminTanggal
                ) &&
                  formTerminTanggal && (
                    <option value={formTerminTanggal}>{formTerminTanggal}</option>
                  )}
                {config.terminOptions.map((opt) => {
                  const fullLabel = formatTerminOptionLabel(opt);
                  return (
                    <option key={opt.id} value={fullLabel}>
                      {fullLabel}
                    </option>
                  );
                })}
              </select>
            </div>
          )}

          {/* 3B. Field Nominal Rupiah (Penambah, Pengurang, Khusus, Tanggungan, Persaudaraan) */}
          {formKategori !== 'termin' && (
            <div className="space-y-2.5">
              {(formKategori === 'tanggungan' || formKategori === 'persaudaraan') && (
                <div>
                  <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Skema Tanggungan <span className="text-rose-500">*</span>
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setFormIsFullTanggungan(false);
                        setFormError('');
                      }}
                      className="rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer"
                      style={{
                        borderColor: !formIsFullTanggungan
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                        backgroundColor: !formIsFullTanggungan
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                      }}
                    >
                      <div
                        className="font-bold text-xs"
                        style={{
                          color: !formIsFullTanggungan
                            ? 'var(--accent-primary)'
                            : 'var(--text-primary)',
                        }}
                      >
                        Nominal Tetap (Rp)
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Sebagian nominal; sisa ditanggung Lajnah
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setFormIsFullTanggungan(true);
                        setFormNominalText('');
                        setFormError('');
                      }}
                      className="rounded-xl border px-3 py-2 text-left transition-colors cursor-pointer"
                      style={{
                        borderColor: formIsFullTanggungan
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                        backgroundColor: formIsFullTanggungan
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface)',
                      }}
                    >
                      <div
                        className="font-bold text-xs"
                        style={{
                          color: formIsFullTanggungan
                            ? 'var(--accent-primary)'
                            : 'var(--text-primary)',
                        }}
                      >
                        Full 100% Kafalah
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        Ditanggung penuh · Lajnah otomatis Rp 0
                      </div>
                    </button>
                  </div>
                </div>
              )}

              {(formKategori === 'tanggungan' || formKategori === 'persaudaraan') &&
              formIsFullTanggungan ? (
                <div
                  className="rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5"
                  style={{
                    borderColor: 'var(--border-accent)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--text-primary)',
                  }}
                >
                  <CheckCircle2
                    className="h-4 w-4 shrink-0 mt-0.5"
                    style={{ color: 'var(--accent-primary)' }}
                  />
                  <div className="space-y-0.5">
                    <div className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                      Tanggungan Penuh 100% Kafalah Aktif
                    </div>
                    <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Seluruh nominal kafalah Dai/Daiyah pada bulan berjalan akan otomatis menjadi tanggungan pihak penanggung yang dipilih, sehingga <strong>tanggungan Lajnah Dai otomatis menjadi Rp 0</strong>.
                    </p>
                  </div>
                </div>
              ) : (
                <div>
                  <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Nominal {CATEGORY_META_MAP[formKategori].label} (Rp) <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <span
                      className="absolute left-3 top-1/2 -translate-y-1/2 font-bold text-xs"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formNominalText}
                      onChange={(e) => {
                        const clean = sanitizeWholeNumberText(e.target.value);
                        if (clean === '') {
                          setFormNominalText('');
                          return;
                        }
                        if (clean === '0') {
                          setFormNominalText('0');
                          return;
                        }
                        setFormNominalText(formatRupiahInputValue(Number(clean)));
                      }}
                      placeholder="Contoh: 500.000"
                      className="input-field w-full pl-9 pr-3 py-2.5 text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 3C. Field Khusus TANGGUNGAN: Pihak Penanggung */}
          {formKategori === 'tanggungan' && (
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Pihak yang Menanggung Kafalah <span className="text-rose-500">*</span>
              </label>
              <div className="flex flex-wrap gap-1.5 mb-2">
                {config.pihakPenanggungOptions.map((pihak) => (
                  <button
                    key={pihak}
                    type="button"
                    onClick={() => setFormPihakPenanggung(pihak)}
                    className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                    style={{
                      borderColor:
                        formPihakPenanggung === pihak
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        formPihakPenanggung === pihak ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color:
                        formPihakPenanggung === pihak
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {pihak}
                  </button>
                ))}
              </div>
              <select
                value={formPihakPenanggung}
                onChange={(e) => setFormPihakPenanggung(e.target.value)}
                className="input-field w-full px-3 py-2 text-xs"
              >
                {config.pihakPenanggungOptions.map((pihak) => (
                  <option key={pihak} value={pihak}>
                    {pihak}
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* 3D. Field Khusus PERSAUDARAAN: Pilih DPW (Provinsi) atau DPD (Kabupaten/Kota) berbasis Kode Wilayah */}
          {formKategori === 'persaudaraan' && (
            <div className="space-y-3 rounded-xl border p-3.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
              <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                <MapPin className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                <span>Wilayah Program Persaudaraan (Kode Wilayah Resmi)</span>
              </div>

              <div className="grid grid-cols-2 gap-2">
                {(['DPW', 'DPD'] as const).map((tingkat) => (
                  <button
                    key={tingkat}
                    type="button"
                    onClick={() => {
                      if (formPersaudaraanTingkat !== tingkat) {
                        setFormPersaudaraanTingkat(tingkat);
                        setFormPersaudaraanKode('');
                        setFormPersaudaraanNama('');
                        setFormPersaudaraanProv('');
                        setFormPersaudaraanKab('');
                      }
                    }}
                    className="rounded-lg border py-2 px-3 text-xs font-bold cursor-pointer"
                    style={{
                      borderColor:
                        formPersaudaraanTingkat === tingkat
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        formPersaudaraanTingkat === tingkat ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color:
                        formPersaudaraanTingkat === tingkat
                          ? 'var(--accent-primary)'
                          : 'var(--text-secondary)',
                    }}
                  >
                    {tingkat === 'DPW' ? 'DPW (Tingkat Provinsi)' : 'DPD (Tingkat Kab / Kota)'}
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-semibold mb-1 text-xs" style={{ color: 'var(--text-primary)' }}>
                  {formPersaudaraanTingkat === 'DPW'
                    ? 'Pilih DPW (Provinsi)'
                    : 'Pilih DPD (Kabupaten / Kota)'}{' '}
                  <span className="text-rose-500">*</span>
                </label>
                <SearchableSelect
                  value={formPersaudaraanKode}
                  onChange={handleSelectPersaudaraanWilayah}
                  options={formPersaudaraanTingkat === 'DPW' ? dpwOptions : dpdOptions}
                  selectedLabelOverride={formPersaudaraanNama || undefined}
                  placeholder={
                    formPersaudaraanTingkat === 'DPW'
                      ? 'Ketik nama provinsi (mis. Sulawesi Selatan, Jawa Barat)...'
                      : 'Ketik nama kabupaten/kota (mis. Kota Makassar, Gowa, Bandung)...'
                  }
                  loading={!wilayahMaster}
                />
              </div>

              {formPersaudaraanKode && (
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  <div className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Kode Wilayah: </span>
                    <strong className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
                      {formPersaudaraanKode}
                    </strong>
                  </div>
                  <div className="rounded-lg border px-2.5 py-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                    <span style={{ color: 'var(--text-muted)' }}>Provinsi: </span>
                    <strong style={{ color: 'var(--text-primary)' }}>{formPersaudaraanProv || '-'}</strong>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* 4. Pengaturan Periode Berlaku Dinamis */}
          <div
            className="rounded-xl border p-3.5 space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center gap-1.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
              <Sparkles className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Periode Berlaku (Dinamis per Bulan)</span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Mulai Berlaku Bulan <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={parsedFormStart.month}
                    onChange={(e) => {
                      const nextStart = toYearMonth(parsedFormStart.year, Number(e.target.value));
                      setFormBulanMulai(nextStart);
                      if (compareYearMonth(formBulanSelesai, nextStart) < 0) {
                        setFormBulanSelesai(nextStart);
                      }
                    }}
                    className="input-field px-2.5 py-2 text-xs font-semibold"
                  >
                    {MONTH_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    value={parsedFormStart.year}
                    onChange={(e) => {
                      const nextStart = toYearMonth(Number(e.target.value), parsedFormStart.month);
                      setFormBulanMulai(nextStart);
                      if (compareYearMonth(formBulanSelesai, nextStart) < 0) {
                        setFormBulanSelesai(nextStart);
                      }
                    }}
                    className="input-field px-2.5 py-2 text-xs font-semibold tabular-nums"
                  >
                    {formYearOptions.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Masa Berlaku
                </label>
                <div className="grid grid-cols-3 gap-1">
                  {(
                    [
                      ['seterusnya', 'Seterusnya'],
                      ['satu_bulan', '1 Bulan'],
                      ['rentang', 'Rentang'],
                    ] as const
                  ).map(([mKey, mLabel]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => {
                        setFormPeriodMode(mKey);
                        if (mKey === 'rentang' && compareYearMonth(formBulanSelesai, formBulanMulai) < 0) {
                          setFormBulanSelesai(shiftYearMonth(formBulanMulai, 2));
                        }
                      }}
                      className="rounded-lg border py-2 px-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor:
                          formPeriodMode === mKey ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor:
                          formPeriodMode === mKey ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color:
                          formPeriodMode === mKey ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {mLabel}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {formPeriodMode === 'rentang' && (
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Sampai Dengan Bulan (Inklusif) <span className="text-rose-500">*</span>
                </label>
                <div className="grid grid-cols-2 gap-1.5 max-w-xs">
                  <select
                    aria-label="Bulan Selesai"
                    value={parsedFormEnd.month}
                    onChange={(e) => {
                      const nextEnd = toYearMonth(parsedFormEnd.year, Number(e.target.value));
                      setFormBulanSelesai(
                        compareYearMonth(nextEnd, formBulanMulai) < 0 ? formBulanMulai : nextEnd
                      );
                    }}
                    className="input-field px-2.5 py-2 text-xs font-semibold"
                  >
                    {validEndMonths.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                  <select
                    aria-label="Tahun Selesai"
                    value={parsedFormEnd.year}
                    onChange={(e) => {
                      const nextYear = Number(e.target.value);
                      const clampedMonth =
                        nextYear === parsedFormStart.year &&
                        parsedFormEnd.month < parsedFormStart.month
                          ? parsedFormStart.month
                          : parsedFormEnd.month;
                      setFormBulanSelesai(toYearMonth(nextYear, clampedMonth));
                    }}
                    className="input-field px-2.5 py-2 text-xs font-semibold tabular-nums"
                  >
                    {validEndYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            )}

            <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              {formPeriodMode === 'seterusnya' ? (
                <>
                  Berlaku mulai <strong>{formatYearMonthId(formBulanMulai)}</strong> dan{' '}
                  <strong>otomatis mengikuti</strong> pada bulan-bulan berikutnya sampai diubah atau dihentikan.
                </>
              ) : formPeriodMode === 'satu_bulan' ? (
                <>
                  Hanya berlaku khusus pada bulan <strong>{formatYearMonthId(formBulanMulai)}</strong> saja.
                </>
              ) : (
                <>
                  Berlaku mulai <strong>{formatYearMonthId(formBulanMulai)}</strong> s.d.{' '}
                  <strong>{formatYearMonthId(safeFormBulanSelesai)}</strong> (
                  {countInclusiveMonths(formBulanMulai, safeFormBulanSelesai)} bulan).
                </>
              )}
            </div>
          </div>

          {/* 5. Keterangan / Rincian */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              {formKategori === 'tanggungan'
                ? 'Nama Lembaga / Keterangan Tambahan (Opsional)'
                : 'Keterangan / Alasan (Opsional)'}
            </label>
            <textarea
              rows={2}
              value={formKeterangan}
              onChange={(e) => setFormKeterangan(e.target.value)}
              placeholder={
                formKategori === 'tanggungan'
                  ? 'Contoh: Ponpes Tahfidz Al-Hidayah / Sekolah Islam Terpadu...'
                  : formKategori === 'persaudaraan'
                    ? 'Contoh: Program Persaudaraan Tahap I'
                    : formKategori === 'penambah'
                      ? 'Contoh: Tunjangan daerah 3T / Amanah koordinator'
                      : formKategori === 'pengurang'
                        ? 'Contoh: Potongan cicilan / penyesuaian administrasi'
                        : formKategori === 'khusus'
                          ? 'Contoh: Kebijakan khusus tugas belajar / masa adaptasi'
                          : 'Contoh: Pencairan gelombang pertama'
              }
              className="input-field w-full px-3 py-2 text-xs"
            />
          </div>
        </div>
      </AppModal>

      {/* =====================================================================
          MODAL IMPOR EXCEL (FORMAT MATRIKS 6 TAB & FORMAT DAFTAR)
         ===================================================================== */}
      <AppModal
        open={importModalOpen}
        onClose={() => {
          if (!importing) setImportModalOpen(false);
        }}
        title="Impor Data Tanggungan & Penyesuaian Kafalah"
        subtitle="Unggah langsung file Excel 6 tab (Termin, Penambah, Pengurang, Khusus, Tanggungan, Persaudaraan) atau gunakan template daftar."
        maxWidthClass="max-w-3xl"
        footer={
          <div className="flex flex-wrap items-center justify-between gap-2 w-full">
            <button
              type="button"
              onClick={() => downloadKafalahFlatTemplate(config)}
              disabled={importing}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Unduh Template Excel</span>
            </button>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setImportModalOpen(false)}
                disabled={importing}
                className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleConfirmImport}
                disabled={importing || !importResult || importResult.rules.length === 0}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {importing
                    ? 'Menyimpan Data...'
                    : importResult && importResult.rules.length > 0
                      ? `Simpan ${importResult.rules.length.toLocaleString('id-ID')} Data`
                      : 'Simpan Data'}
                </span>
              </button>
            </div>
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* Panduan ringkas */}
          <div
            className="rounded-xl border p-3.5 space-y-1.5"
            style={{
              borderColor: 'var(--border-accent)',
              backgroundColor: 'var(--accent-soft)',
            }}
          >
            <div className="font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
              <FileSpreadsheet className="h-4 w-4 shrink-0" />
              <span>Dua Cara Cepat Memasukkan Data Lama Tanpa Mengisi ID Baris</span>
            </div>
            <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--text-secondary)' }}>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Langsung dari File 6 Tab (Matriks Bulanan):</strong>{' '}
                Unduh file Anda sebagai <strong>Microsoft Excel (.xlsx)</strong> yang berisi lembar{' '}
                <strong>TERMIN, PENAMBAH, PENGURANG, KHUSUS, TANGGUNGAN, PERSAUDARAAN</strong> dengan kolom bulan (mis.{' '}
                <em>Oktober 2026</em>, <em>November 2026</em>, dst.), lalu pilih berkasnya di bawah. Bulan berurutan dengan nilai sama akan otomatis diringkas menjadi 1 aturan rapi.
              </li>
              <li>
                <strong style={{ color: 'var(--text-primary)' }}>Template Daftar Sederhana:</strong>{' '}
                Klik tombol <strong>Unduh Template Excel</strong> di kiri bawah, isi kolom yang diperlukan (tanpa perlu mengisi ID unik), lalu unggah di sini.
              </li>
            </ul>
          </div>

          {/* Zona pilih file */}
          <label
            className="flex flex-col items-center justify-center gap-2 rounded-2xl border-2 border-dashed p-5 text-center cursor-pointer transition-colors"
            style={{
              borderColor: importFileName ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-subtle)',
            }}
          >
            <input
              type="file"
              accept=".xlsx,.xls"
              onChange={handleImportFileSelected}
              disabled={importing}
              className="hidden"
            />
            <div
              className="flex h-10 w-10 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Upload className="h-5 w-5" />
            </div>
            <div>
              <p className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                {importFileName ? importFileName : 'Klik untuk Memilih File Excel (.xlsx / .xls)'}
              </p>
              <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                {importFileName
                  ? 'Klik lagi untuk mengganti file yang dipilih.'
                  : 'Seluruh ID unik setiap aturan akan dibuat otomatis saat disimpan.'}
              </p>
            </div>
          </label>

          {/* Opsi pembacaan matriks */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <label
              className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <input
                type="checkbox"
                checked={importTreatOngoing}
                onChange={(e) => setImportTreatOngoing(e.target.checked)}
                disabled={importing}
                className="mt-0.5 h-4 w-4 rounded accent-emerald-600 cursor-pointer"
              />
              <div>
                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Berlaku Seterusnya jika aktif sampai bulan terakhir
                </div>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Contoh: nilai yang sama terus aktif sampai kolom bulan terakhir dianggap berlanjut ke bulan berikutnya, sedangkan nilai 1 bulan tetap berakhir di bulan tersebut.
                </p>
              </div>
            </label>

            <div
              className="rounded-xl border p-3 space-y-1.5"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              <label className="block font-semibold" style={{ color: 'var(--text-primary)' }}>
                Pihak Penanggung Bawaan (Lembar TANGGUNGAN)
              </label>
              <select
                value={importDefaultPihak}
                onChange={(e) => setImportDefaultPihak(e.target.value)}
                disabled={importing}
                className="input-field w-full px-3 py-1.5 text-xs"
              >
                {config.pihakPenanggungOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Dipakai jika lembar TANGGUNGAN belum memiliki kolom nama pihak penanggung.
              </p>
            </div>
          </div>

          {/* Pesan kesalahan */}
          {importError && (
            <div
              className="flex items-start gap-2 rounded-xl border p-3"
              style={{
                borderColor: 'var(--status-danger-border)',
                backgroundColor: 'var(--status-danger-bg)',
                color: 'var(--status-danger-text)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {/* Progress simpan per gelombang */}
          {importing && importProgress && (
            <div
              className="rounded-xl border p-3.5 space-y-2"
              style={{
                borderColor: 'var(--border-accent)',
                backgroundColor: 'var(--accent-soft)',
              }}
            >
              <div className="flex items-center justify-between gap-2 font-semibold" style={{ color: 'var(--accent-primary)' }}>
                <span>
                  Menyimpan gelombang {importProgress.batch} dari {importProgress.totalBatches}...
                </span>
                <span className="tabular-nums">
                  {Math.min(importProgress.saved, importProgress.total).toLocaleString('id-ID')} /{' '}
                  {importProgress.total.toLocaleString('id-ID')} data
                </span>
              </div>
              <div className="h-2 w-full rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface)' }}>
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.max(8, Math.round((importProgress.batch / Math.max(1, importProgress.totalBatches)) * 100))}%`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              </div>
            </div>
          )}

          {/* Pratinjau hasil pembacaan */}
          {importResult && importResult.sheetsSummary.length > 0 && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text-primary)' }}>
                  <CheckCircle2 className="h-4 w-4 text-emerald-600 shrink-0" />
                  <span>
                    Ditemukan {importResult.rules.length.toLocaleString('id-ID')} aturan siap disimpan
                  </span>
                </div>
                <span
                  className="rounded-lg border px-2.5 py-0.5 text-[11px] font-semibold"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {importResult.formatDetected === 'matriks_multi_tab'
                    ? 'Format Matriks Multi-Tab'
                    : importResult.formatDetected === 'daftar_flat'
                      ? 'Format Daftar Sederhana'
                      : 'Format Gabungan'}
                </span>
              </div>

              {/* Ringkasan per lembar */}
              <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
                {importResult.sheetsSummary.map((sh) => {
                  const meta =
                    sh.kategori !== 'campuran' ? CATEGORY_META_MAP[sh.kategori] : null;
                  return (
                    <div
                      key={sh.sheetName}
                      className="rounded-xl border p-2.5"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {sh.sheetName}
                        </span>
                        <span
                          className="tabular-nums font-extrabold"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {sh.rulesGenerated.toLocaleString('id-ID')}
                        </span>
                      </div>
                      <div className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                        {sh.format === 'matriks' && sh.firstMonth && sh.lastMonth
                          ? `${formatYearMonthShortId(sh.firstMonth)} – ${formatYearMonthShortId(sh.lastMonth)}`
                          : meta?.shortLabel || 'Daftar Data'}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Peringatan ringan */}
              {importResult.warnings.length > 0 && (
                <div
                  className="rounded-xl border p-3 space-y-1 text-[11px]"
                  style={{
                    borderColor: 'var(--status-warning-border)',
                    backgroundColor: 'var(--status-warning-bg)',
                    color: 'var(--status-warning-text)',
                  }}
                >
                  {importResult.warnings.map((w, i) => (
                    <div key={i}>• {w}</div>
                  ))}
                </div>
              )}

              {/* Sampel data pratinjau */}
              {importResult.rules.length > 0 && (
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div
                    className="px-3 py-2 text-[11px] font-bold border-b"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    Contoh Data yang Akan Disimpan (menampilkan {Math.min(10, importResult.rules.length)} dari{' '}
                    {importResult.rules.length.toLocaleString('id-ID')} aturan)
                  </div>
                  <div className="overflow-x-auto max-h-56">
                    <table className="w-full text-left border-collapse text-[11px]">
                      <thead>
                        <tr
                          className="border-b"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <th className="px-3 py-2 font-semibold">Dai / Daiyah</th>
                          <th className="px-3 py-2 font-semibold">Kategori</th>
                          <th className="px-3 py-2 font-semibold">Periode Berlaku</th>
                          <th className="px-3 py-2 font-semibold text-right">Nilai / Detail</th>
                        </tr>
                      </thead>
                      <tbody>
                        {importResult.rules.slice(0, 10).map((r) => {
                          const meta = CATEGORY_META_MAP[r.kategori];
                          return (
                            <tr
                              key={r.id}
                              className="border-b last:border-b-0"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <td className="px-3 py-2">
                                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {r.namaDai}
                                </div>
                                <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                                  {r.daiId}
                                </div>
                              </td>
                              <td className="px-3 py-2 font-semibold" style={{ color: 'var(--text-secondary)' }}>
                                {meta?.shortLabel || r.kategori}
                              </td>
                              <td className="px-3 py-2" style={{ color: 'var(--text-secondary)' }}>
                                {formatRulePeriodLabel(r)}
                              </td>
                              <td className="px-3 py-2 text-right font-semibold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                                {r.kategori === 'termin'
                                  ? r.terminTanggal
                                  : `${formatRupiah(r.nominal)}${
                                      r.pihakPenanggung
                                        ? ` · ${r.pihakPenanggung}`
                                        : r.persaudaraanNamaWilayah
                                          ? ` · ${r.persaudaraanNamaWilayah}`
                                          : ''
                                    }`}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </div>
              )}
            </div>
          )}
        </div>
      </AppModal>
    </div>
  );
};
