import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarClock,
  Check,
  CheckCircle2,
  ClipboardEdit,
  Copy,
  ExternalLink,
  History,
  KeyRound,
  Lock,
  MessageCircle,
  Pencil,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Table2,
  Trash2,
  User,
  UserCheck,
  UserCog,
  Users,
  X,
} from 'lucide-react';
import { KinerjaScheduleBanner } from '../components/KinerjaScheduleBanner';
import { NumericInput } from '../components/NumericInput';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import type {
  AdminAccount,
  AuthRole,
  KinerjaConfig,
  KinerjaInitData,
  KinerjaMonthItem,
  KinerjaReportRecord,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  UserAccount,
  VerifikatorAssignment,
} from '../types/sapadai';
import {
  buildLajnahConfirmUrl,
  buildPimpinanWaMessage,
  buildPimpinanWaUrl,
  DEFAULT_LAJNAH_WA_TEMPLATE,
  DEFAULT_MIN_URAIAN_CHARS,
  formatIndoDateTimeShort,
  formatPenempatanLabel,
  getCanonicalDaiName,
  getEffectiveKisahSettings,
  isActiveDaiStatus,
  parseIndoTimestampMs,
  resolveDaiMonthVerificationStatus,
  splitPhotoUrls,
} from '../utils/kinerjaHelpers';
import { KinerjaAdminMonitor, type AdminMonitorTab } from './KinerjaAdminMonitor';
import { KinerjaFormSection } from './KinerjaFormSection';
import {
  DaiVerificationStatusCard,
  KinerjaVerifikasiWorkspace,
  PembagianVerifikatorPanel,
  RekapVerifikatorPanel,
  renderVerifikasiStatusBadge,
} from './KinerjaVerifikasiModule';

interface KinerjaReportModuleProps {
  mode?: 'laporan' | 'verifikasi';
  role: AuthRole;
  currentUser: UserAccount;
  isInactiveAccount?: boolean;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  admins?: AdminAccount[];
  leaves?: LeaveRequest[];
  quotaCutiSemester?: number;
  externalInitData?: KinerjaInitData | null;
  onInitDataUpdated?: (data: KinerjaInitData) => void;
  externalVerifikasiList?: KinerjaVerifikasiRecord[];
  onVerifikasiUpdated?: (list: KinerjaVerifikasiRecord[]) => void;
  externalReports?: KinerjaReportRecord[];
  onReportsUpdated?: (list: KinerjaReportRecord[]) => void;
  onToast: (msg: string) => void;
}

type DaiTab = 'input' | 'riwayat';
type AdminLaporanTab = 'keseluruhan' | 'per_orang' | 'akses_insidentil';
type SuperAdminLaporanTab = 'keseluruhan' | 'per_orang' | 'input' | 'pengaturan';
type VerifikasiMenuTab = 'verifikasi' | 'rekap_verifikator' | 'pembagian_verifikator';

function toNum(v: number | string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function normalizeDateTimeLocalValue(raw?: string): string {
  const v = String(raw || '').trim();
  if (!v) return '';
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/.test(v)) return v.slice(0, 16);
  const m = v.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})\s+(\d{1,2}):(\d{2})/);
  if (m) {
    return `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}T${m[4].padStart(2, '0')}:${m[5]}`;
  }
  return '';
}

function moveArrayItem<T>(list: T[], fromIndex: number, direction: -1 | 1): T[] {
  const toIndex = fromIndex + direction;
  if (toIndex < 0 || toIndex >= list.length) return list;
  const next = [...list];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  return next;
}

function defaultConfigFrom(src?: Partial<KinerjaConfig> | null): KinerjaConfig {
  const kisahSettings = getEffectiveKisahSettings(src);
  return {
    nama_tombol_sukses: src?.nama_tombol_sukses || 'Konfirmasi ke Lajnah Dai',
    link_tombol_sukses: src?.link_tombol_sukses || '',
    pesan_tombol_lajnah: src?.pesan_tombol_lajnah || DEFAULT_LAJNAH_WA_TEMPLATE,
    durasi_redirect: Number(src?.durasi_redirect || 0),
    nama_tombol_pimpinan: src?.nama_tombol_pimpinan || 'Konfirmasi ke Pimpinan',
    pimpinan_tampilkan_tombol:
      src?.pimpinan_tampilkan_tombol !== undefined ? Boolean(src.pimpinan_tampilkan_tombol) : true,
    pimpinan_catatan_tambahan: src?.pimpinan_catatan_tambahan || '',
    rutinAktif: src?.rutinAktif !== undefined ? Boolean(src.rutinAktif) : true,
    rutinTanggalMulai: Number(src?.rutinTanggalMulai || 1),
    rutinJamMulai: src?.rutinJamMulai || '00:00',
    rutinTanggalSelesai: Number(src?.rutinTanggalSelesai || 5),
    rutinJamSelesai: src?.rutinJamSelesai || '23:59',
    insidentilAktif: Boolean(src?.insidentilAktif),
    insidentilJudul: src?.insidentilJudul || 'Jadwal Insidentil / Susulan',
    insidentilBuka: normalizeDateTimeLocalValue(src?.insidentilBuka),
    insidentilTutup: normalizeDateTimeLocalValue(src?.insidentilTutup),
    insidentilUserIds: Array.isArray(src?.insidentilUserIds)
      ? src.insidentilUserIds.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
      : [],
    akses_1: src?.akses_1 || '',
    akses_2: src?.akses_2 || '',
    jadwal: Array.isArray(src?.jadwal) ? src.jadwal : [],
    kategori_tantangan: kisahSettings.kategoriTantangan,
    kategori_kisah: kisahSettings.kategoriKisah,
    min_uraian_chars: kisahSettings.minUraianChars,
  };
}

export const KinerjaReportModule: React.FC<KinerjaReportModuleProps> = ({
  mode = 'laporan',
  role,
  currentUser,
  isInactiveAccount = false,
  allUsers,
  scopedUsers,
  admins = [],
  leaves = [],
  quotaCutiSemester,
  externalInitData = null,
  onInitDataUpdated,
  externalVerifikasiList,
  onVerifikasiUpdated,
  externalReports,
  onReportsUpdated,
  onToast,
}) => {
  const isDaiRole = role === 'dai' || role === 'daiyah';
  const isViewerRole = role === 'admin_viewer';
  const isAdminRole = role === 'admin' || role === 'admin_muslimah' || isViewerRole;
  const isSuperAdmin = role === 'super_admin';

  const [daiTab, setDaiTab] = useState<DaiTab>('input');
  const [adminTab, setAdminTab] = useState<AdminLaporanTab>('keseluruhan');
  const [superTab, setSuperTab] = useState<SuperAdminLaporanTab>('keseluruhan');
  const [verifMenuTab, setVerifMenuTab] = useState<VerifikasiMenuTab>('verifikasi');

  const [initData, setInitData] = useState<KinerjaInitData | null>(
    () => externalInitData || apiService.loadCachedKinerjaInit()
  );
  const [initLoading, setInitLoading] = useState<boolean>(!externalInitData);
  const [reports, setReports] = useState<KinerjaReportRecord[]>(
    () => externalReports || []
  );
  const [reportsLoading, setReportsLoading] = useState<boolean>(
    !(externalReports && externalReports.length > 0)
  );
  const [verifikasiList, setVerifikasiList] = useState<KinerjaVerifikasiRecord[]>(
    () => externalVerifikasiList || apiService.loadCachedKinerjaVerifikasi()
  );
  const [verifLoading, setVerifLoading] = useState<boolean>(false);
  const [assignments, setAssignments] = useState<VerifikatorAssignment[]>(() =>
    apiService.loadCachedVerifikatorAssignments()
  );

  // Settings & Incidental Access Picker State
  const [editMonths, setEditMonths] = useState<KinerjaMonthItem[]>(
    () => externalInitData?.allBulan || []
  );
  const [newMonthName, setNewMonthName] = useState<string>('');
  const [editAmanah, setEditAmanah] = useState<string[]>(() => externalInitData?.amanah || []);
  const [newAmanahName, setNewAmanahName] = useState<string>('');
  const [editConfig, setEditConfig] = useState<KinerjaConfig>(() =>
    defaultConfigFrom(externalInitData?.config)
  );
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [newTantanganCat, setNewTantanganCat] = useState<string>('');
  const [newKisahCat, setNewKisahCat] = useState<string>('');
  const [editingCat, setEditingCat] = useState<{
    group: 'tantangan' | 'kisah';
    index: number;
    value: string;
  } | null>(null);

  // Incidental User Picker Filter
  const [pickerSearch, setPickerSearch] = useState<string>('');
  const [pickerFilter, setPickerFilter] = useState<'all' | 'selected' | 'unreported' | 'L' | 'P'>('all');

  const syncEditorFromInit = useCallback((data: KinerjaInitData) => {
    setInitData(data);
    setEditMonths(data.allBulan || []);
    setEditAmanah(data.amanah || []);
    setEditConfig(defaultConfigFrom(data.config));
  }, []);

  const hasInitRef = React.useRef<boolean>(Boolean(initData));
  hasInitRef.current = Boolean(initData);
  const hasReportsRef = React.useRef<boolean>(reports.length > 0);
  hasReportsRef.current = reports.length > 0;

  const loadInit = useCallback(async (forceSpinner = false) => {
    if (forceSpinner || !hasInitRef.current) {
      setInitLoading(true);
    }
    try {
      const res = await apiService.getKinerjaInit();
      if (res.ok && res.data) {
        syncEditorFromInit(res.data);
        onInitDataUpdated?.(res.data);
      } else if (res.error && !hasInitRef.current) {
        onToast(`Gagal memuat konfigurasi Laporan Kinerja: ${res.error}`);
      }
    } catch (err) {
      if (!hasInitRef.current) {
        onToast(
          err instanceof Error
            ? `Gagal memuat konfigurasi Laporan Kinerja: ${err.message}`
            : 'Gagal memuat konfigurasi Laporan Kinerja.'
        );
      }
    } finally {
      setInitLoading(false);
    }
  }, [onToast, onInitDataUpdated, syncEditorFromInit]);

  const loadReports = useCallback(async (forceSpinner = false) => {
    if (forceSpinner || !hasReportsRef.current) {
      setReportsLoading(true);
    }
    try {
      const res = await apiService.listKinerjaReports();
      if (res.ok) {
        const list = res.reports || [];
        setReports(list);
        onReportsUpdated?.(list);
      } else if (res.error && !hasReportsRef.current) {
        onToast(`Gagal memuat daftar Laporan Kinerja: ${res.error}`);
      }
    } catch (err) {
      if (!hasReportsRef.current) {
        onToast(
          err instanceof Error
            ? `Gagal memuat daftar Laporan Kinerja: ${err.message}`
            : 'Gagal memuat daftar Laporan Kinerja.'
        );
      }
    } finally {
      setReportsLoading(false);
    }
  }, [onToast, onReportsUpdated]);

  const loadVerifikasi = useCallback(async () => {
    setVerifLoading(true);
    try {
      const [verRes, assRes] = await Promise.all([
        apiService.listKinerjaVerifikasi(),
        apiService.getVerifikatorAssignments(),
      ]);
      if (verRes.ok) {
        setVerifikasiList(verRes.records || []);
        onVerifikasiUpdated?.(verRes.records || []);
      }
      if (assRes.ok || assRes.assignments.length > 0) {
        setAssignments(assRes.assignments || []);
      }
    } catch {
      // keep cached state silently
    } finally {
      setVerifLoading(false);
    }
  }, [onVerifikasiUpdated]);

  const handleVerifikasiSaved = useCallback(
    (record: KinerjaVerifikasiRecord) => {
      setVerifikasiList((prev) => {
        const next = [...prev, record];
        onVerifikasiUpdated?.(next);
        return next;
      });
    },
    [onVerifikasiUpdated]
  );

  const didInitialLoadRef = React.useRef<boolean>(false);
  useEffect(() => {
    if (didInitialLoadRef.current) return;
    didInitialLoadRef.current = true;
    void loadInit(false);
    void loadReports(false);
    void loadVerifikasi();
  }, [loadInit, loadReports, loadVerifikasi]);

  // Strict RBAC gender/user scoping
  const userById = useMemo(() => {
    const map = new Map<string, UserAccount>();
    allUsers.forEach((u) => map.set(u.id.toUpperCase(), u));
    return map;
  }, [allUsers]);

  const scopedUserIdSet = useMemo(() => {
    const set = new Set<string>();
    scopedUsers.forEach((u) => {
      const id = String(u.id || '').trim().toUpperCase();
      if (id) set.add(id);
    });
    return set;
  }, [scopedUsers]);

  const scopedKinerjaReports = useMemo(() => {
    const myIdUpper = currentUser.id.toUpperCase();
    return reports.filter((rec) => {
      const recUid = String(rec.id_pengguna || '').toUpperCase();
      if (isDaiRole) return recUid === myIdUpper;
      if (!scopedUserIdSet.has(recUid)) return false;
      if (isSuperAdmin) return true;
      const u = userById.get(recUid);
      const gender = rec.gender || u?.gender || '';
      if (role === 'admin') return gender === 'L' || gender === '';
      if (role === 'admin_muslimah') return gender === 'P';
      return true;
    });
  }, [reports, currentUser.id, isDaiRole, isSuperAdmin, role, userById, scopedUserIdSet]);

  const availableMonths = useMemo(() => {
    const fromInit = (initData?.allBulan || []).map((b) => b.nama_bulan);
    const fromReports = scopedKinerjaReports.map((r) => r.bulan_laporan);
    return Array.from(new Set([...fromInit, ...fromReports].filter(Boolean)));
  }, [initData, scopedKinerjaReports]);

  const activeMonthPrimary = useMemo(() => {
    return initData?.bulan?.[0] || availableMonths[0] || '';
  }, [initData, availableMonths]);

  const reportedInActiveMonthSet = useMemo(() => {
    const set = new Set<string>();
    if (!activeMonthPrimary) return set;
    const target = activeMonthPrimary.trim().toLowerCase();
    reports.forEach((r) => {
      if (String(r.bulan_laporan || '').trim().toLowerCase() === target) {
        set.add(String(r.id_pengguna || '').trim().toUpperCase());
      }
    });
    return set;
  }, [reports, activeMonthPrimary]);

  // Eligible Dai/Daiyah list for Jadwal 2 Insidentil picker: HANYA Dai/Daiyah berstatus AKTIF
  const pickerPool = useMemo(() => {
    const source = scopedUsers;
    return source
      .filter((u) => {
        if (!u.id || !u.namaLengkap) return false;
        const isDai =
          u.role === 'dai' ||
          u.role === 'daiyah' ||
          u.roles?.includes('dai') ||
          u.roles?.includes('daiyah');
        if (!isDai) return false;
        if (!isActiveDaiStatus(u.statusKeaktifan)) return false;
        if (role === 'admin') return u.gender === 'L';
        if (role === 'admin_muslimah') return u.gender === 'P';
        return true;
      })
      .sort((a, b) => a.namaLengkap.localeCompare(b.namaLengkap, 'id'));
  }, [scopedUsers, role]);

  const selectedIncidentalSet = useMemo(() => {
    return new Set(
      (editConfig.insidentilUserIds || []).map((id) => String(id).trim().toUpperCase())
    );
  }, [editConfig.insidentilUserIds]);

  const scopedSelectedCount = useMemo(() => {
    return pickerPool.filter((u) => selectedIncidentalSet.has(u.id.toUpperCase())).length;
  }, [pickerPool, selectedIncidentalSet]);

  const filteredPickerUsers = useMemo(() => {
    const q = pickerSearch.trim().toLowerCase();
    return pickerPool.filter((u) => {
      const uid = u.id.toUpperCase();
      if (pickerFilter === 'selected' && !selectedIncidentalSet.has(uid)) return false;
      if (pickerFilter === 'unreported' && reportedInActiveMonthSet.has(uid)) return false;
      if (pickerFilter === 'L' && u.gender !== 'L') return false;
      if (pickerFilter === 'P' && u.gender !== 'P') return false;
      if (!q) return true;
      const pen = formatPenempatanLabel(u).toLowerCase();
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        pen.includes(q)
      );
    });
  }, [pickerPool, pickerSearch, pickerFilter, selectedIncidentalSet, reportedInActiveMonthSet]);

  const toggleIncidentalUser = (userId: string) => {
    const uid = userId.trim().toUpperCase();
    setEditConfig((prev) => {
      const cur = new Set((prev.insidentilUserIds || []).map((s) => s.toUpperCase()));
      if (cur.has(uid)) cur.delete(uid);
      else cur.add(uid);
      return { ...prev, insidentilUserIds: Array.from(cur) };
    });
  };

  const selectAllUnreportedInPool = () => {
    const unreportedIds = pickerPool
      .filter((u) => !reportedInActiveMonthSet.has(u.id.toUpperCase()))
      .map((u) => u.id.toUpperCase());
    setEditConfig((prev) => {
      const cur = new Set((prev.insidentilUserIds || []).map((s) => s.toUpperCase()));
      unreportedIds.forEach((id) => cur.add(id));
      return { ...prev, insidentilUserIds: Array.from(cur) };
    });
    onToast(
      `Menambahkan ${unreportedIds.length} Dai/Daiyah Aktif yang belum melapor bulan ${activeMonthPrimary || 'aktif'}.`
    );
  };

  const clearPoolSelection = () => {
    const poolIds = new Set(pickerPool.map((u) => u.id.toUpperCase()));
    setEditConfig((prev) => ({
      ...prev,
      insidentilUserIds: (prev.insidentilUserIds || []).filter(
        (id) => !poolIds.has(id.toUpperCase())
      ),
    }));
  };

  const handleReportSaved = (savedRecord: KinerjaReportRecord) => {
    setReports((prev) => {
      const kode = savedRecord.kode_laporan;
      const idx = prev.findIndex((r) => r.kode_laporan === kode);
      if (idx >= 0) {
        const next = [...prev];
        next[idx] = savedRecord;
        return next;
      }
      return [savedRecord, ...prev];
    });
  };

  const handleSaveSuperAdminSettings = async () => {
    setSavingConfig(true);
    try {
      const res = await apiService.saveKinerjaConfig({
        scopeGender: 'ALL',
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        allBulan: editMonths,
        amanah: editAmanah,
        config: editConfig,
      });
      if (res.ok && res.data) {
        syncEditorFromInit(res.data);
        onInitDataUpdated?.(res.data);
        onToast('Pengaturan Jadwal, Amanah, dan Tombol Konfirmasi berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan Laporan Kinerja.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.');
    } finally {
      setSavingConfig(false);
    }
  };

  // Admin & Admin Muslimah dapat membuka/mengatur Jadwal 2 (Insidentil) + memilih Dai/Daiyah Aktif cakupannya
  const handleSaveAdminIncidentalSchedule = async () => {
    if (editConfig.insidentilAktif && (!editConfig.insidentilBuka || !editConfig.insidentilTutup)) {
      onToast('Isi Waktu Buka dan Waktu Tutup (WITA) terlebih dahulu sebelum mengaktifkan Jadwal Insidentil.');
      return;
    }
    setSavingConfig(true);
    try {
      const scopeGender: 'L' | 'P' = role === 'admin_muslimah' ? 'P' : 'L';
      const scopedSelectedIds = pickerPool
        .filter((u) => selectedIncidentalSet.has(u.id.toUpperCase()))
        .map((u) => u.id.toUpperCase());

      const res = await apiService.saveKinerjaConfig({
        scopeGender,
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        insidentilUserIds: scopedSelectedIds,
        config: {
          ...editConfig,
          insidentilAktif: Boolean(editConfig.insidentilAktif),
          insidentilJudul: editConfig.insidentilJudul || 'Jadwal Insidentil / Susulan',
          insidentilBuka: editConfig.insidentilBuka || '',
          insidentilTutup: editConfig.insidentilTutup || '',
        },
      });
      if (res.ok && res.data) {
        syncEditorFromInit(res.data);
        onInitDataUpdated?.(res.data);
        onToast(
          `Jadwal Insidentil berhasil diperbarui (${scopedSelectedIds.length} ${
            scopeGender === 'P' ? 'Daiyah Aktif' : 'Dai Aktif'
          } terpilih).`
        );
      } else {
        onToast(res.error || 'Gagal menyimpan Jadwal Insidentil.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal menyimpan Jadwal Insidentil.');
    } finally {
      setSavingConfig(false);
    }
  };

  // Shared Searchable Picker JSX for Jadwal 2 Insidentil (Active Dai/Daiyah only)
  const renderIncidentalUserPicker = () => (
    <div
      className="p-4 rounded-xl border space-y-3.5"
      style={{
        backgroundColor: 'var(--bg-surface)',
        borderColor: 'var(--border-subtle)',
      }}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div>
          <div className="flex items-center gap-2 flex-wrap">
            <UserCheck className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <h4 className="text-xs font-bold">
              Pilih Dai / Daiyah Aktif Akses Jadwal 2 (Insidentil)
            </h4>
            <span
              className="px-2.5 py-0.5 rounded-full text-[11px] font-bold tabular-nums"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              {scopedSelectedCount} terpilih
            </span>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Hanya menampilkan Dai/Daiyah berstatus <strong>Aktif</strong> ({pickerPool.length} orang). Jadwal 1 Rutin otomatis untuk semua Dai/Daiyah Aktif.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {activeMonthPrimary && (
            <button
              type="button"
              onClick={selectAllUnreportedInPool}
              className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
            >
              <Sparkles className="w-3.5 h-3.5" />
              Pilih Belum Lapor ({activeMonthPrimary})
            </button>
          )}
          <button
            type="button"
            onClick={clearPoolSelection}
            className="btn-secondary text-xs py-2 px-3 text-rose-600"
          >
            Bersihkan
          </button>
        </div>
      </div>

      {/* Search & Filter Row */}
      <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5">
        <div className="sm:col-span-7 relative">
          <Search
            className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={pickerSearch}
            onChange={(e) => setPickerSearch(e.target.value)}
            placeholder="Cari nama Dai/Daiyah, ID, atau wilayah penempatan..."
            className="input-field pl-9 text-xs"
          />
        </div>
        <div className="sm:col-span-5">
          <select
            value={pickerFilter}
            onChange={(e) =>
              setPickerFilter(e.target.value as 'all' | 'selected' | 'unreported' | 'L' | 'P')
            }
            className="input-field text-xs"
          >
            <option value="all">Semua Aktif ({pickerPool.length})</option>
            <option value="selected">Sudah Dipilih ({scopedSelectedCount})</option>
            <option value="unreported">
              Belum Lapor {activeMonthPrimary ? `(${activeMonthPrimary})` : ''}
            </option>
            {isSuperAdmin && <option value="L">Khusus Dai Aktif (Ikhwan)</option>}
            {isSuperAdmin && <option value="P">Khusus Daiyah Aktif (Akhwat)</option>}
          </select>
        </div>
      </div>

      {/* Checklist */}
      <div
        className="max-h-72 overflow-y-auto rounded-xl border divide-y"
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {filteredPickerUsers.length === 0 ? (
          <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Tidak ada Dai/Daiyah Aktif yang cocok dengan pencarian/filter.
          </div>
        ) : (
          filteredPickerUsers.slice(0, 150).map((u) => {
            const uid = u.id.toUpperCase();
            const checked = selectedIncidentalSet.has(uid);
            const hasReported = reportedInActiveMonthSet.has(uid);
            return (
              <button
                key={u.id}
                type="button"
                onClick={() => toggleIncidentalUser(u.id)}
                className="w-full text-left px-3.5 py-2.5 flex items-center justify-between gap-2 transition-colors hover:opacity-90 cursor-pointer"
                style={{
                  backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="w-4 h-4 rounded border flex items-center justify-center shrink-0"
                    style={
                      checked
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            borderColor: 'var(--accent-primary)',
                            color: 'var(--accent-on-primary)',
                          }
                        : { borderColor: 'var(--border-strong)' }
                    }
                  >
                    {checked && <Check className="w-3 h-3" />}
                  </span>
                  <div className="min-w-0">
                    <div className="text-xs font-bold truncate">{u.namaLengkap}</div>
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      <span className="font-mono" style={{ color: 'var(--accent-primary)' }}>
                        {u.id}
                      </span>{' '}
                      · {formatPenempatanLabel(u)}
                    </div>
                  </div>
                </div>
                <div className="shrink-0 flex items-center gap-1.5">
                  {hasReported ? (
                    <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Sudah Lapor
                    </span>
                  ) : (
                    <span className="text-[10px] font-semibold px-2.5 py-0.5 rounded-full bg-amber-500/15 text-amber-700 dark:text-amber-300">
                      Belum Lapor
                    </span>
                  )}
                </div>
              </button>
            );
          })
        )}
        {filteredPickerUsers.length > 150 && (
          <div className="p-2.5 text-center text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Menampilkan 150 dari {filteredPickerUsers.length} orang. Gunakan pencarian untuk menyaring lebih spesifik.
          </div>
        )}
      </div>
    </div>
  );

  // Shared Jadwal 2 Insidentil Controls (accessible by Super Admin, Admin, AND Admin Muslimah)
  const renderIncidentalScheduleFields = () => (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h3 className="text-xs font-bold uppercase tracking-wider text-indigo-600 dark:text-indigo-400">
              Jadwal Insidentil / Susulan (Waktu 2 · Khusus Dai/Daiyah Aktif Terpilih)
            </h3>
          </div>
          <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
            Dapat dibuka sewaktu-waktu oleh Super Admin, Admin, atau Admin Muslimah khusus untuk Dai/Daiyah Aktif yang dipilih di bawah ini.
          </p>
        </div>
        <label className="inline-flex items-center gap-2.5 text-xs font-bold cursor-pointer select-none px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
          <input
            type="checkbox"
            checked={Boolean(editConfig.insidentilAktif)}
            onChange={(e) =>
              setEditConfig((prev) => ({ ...prev, insidentilAktif: e.target.checked }))
            }
            className="w-4 h-4 accent-indigo-600"
          />
          <span>{editConfig.insidentilAktif ? 'Dibuka / Terjadwal' : 'Nonaktif'}</span>
        </label>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-3.5">
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
            Nama / Label Jadwal Insidentil
          </label>
          <input
            type="text"
            value={editConfig.insidentilJudul || ''}
            onChange={(e) =>
              setEditConfig((prev) => ({ ...prev, insidentilJudul: e.target.value }))
            }
            placeholder="Contoh: Perpanjangan Susulan Desember"
            className="input-field text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
            Waktu Buka (WITA)
          </label>
          <input
            type="datetime-local"
            value={editConfig.insidentilBuka || ''}
            onChange={(e) =>
              setEditConfig((prev) => ({ ...prev, insidentilBuka: e.target.value }))
            }
            className="input-field text-xs tabular-nums"
          />
        </div>
        <div>
          <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
            Waktu Tutup (WITA)
          </label>
          <input
            type="datetime-local"
            value={editConfig.insidentilTutup || ''}
            onChange={(e) =>
              setEditConfig((prev) => ({ ...prev, insidentilTutup: e.target.value }))
            }
            className="input-field text-xs tabular-nums"
          />
        </div>
      </div>

      {renderIncidentalUserPicker()}
    </div>
  );

  // ============================================================================
  // VIEW 0: MENU KHUSUS VERIFIKASI LAPORAN (ADMIN, ADMIN MUSLIMAH, SUPER ADMIN)
  // ============================================================================
  if (mode === 'verifikasi' && !isDaiRole) {
    const verifTabs: { key: VerifikasiMenuTab; label: string; icon: React.FC<{ className?: string }> }[] =
      isSuperAdmin
        ? [
            { key: 'verifikasi', label: 'Verifikasi Laporan', icon: ShieldCheck },
            { key: 'rekap_verifikator', label: 'Rekap Verifikator', icon: BarChart3 },
            { key: 'pembagian_verifikator', label: 'Pembagian Verifikator', icon: UserCog },
          ]
        : [
            { key: 'verifikasi', label: 'Verifikasi Laporan', icon: ShieldCheck },
            { key: 'rekap_verifikator', label: 'Rekap Verifikator', icon: BarChart3 },
          ];

    return (
      <div className="space-y-4">
        <div className="surface-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap p-1 rounded-xl border gap-1"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {verifTabs.map((item) => {
              const Icon = item.icon;
              const active = verifMenuTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setVerifMenuTab(item.key)}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-on-primary)',
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {verifMenuTab === 'verifikasi' && (
          <KinerjaVerifikasiWorkspace
            role={role}
            currentUser={currentUser}
            allUsers={allUsers}
            scopedUsers={scopedUsers}
            reports={scopedKinerjaReports}
            verifikasiList={verifikasiList}
            assignments={assignments}
            leaves={leaves}
            quotaCutiSemester={quotaCutiSemester}
            availableMonths={availableMonths}
            activeMonthPrimary={activeMonthPrimary}
            loading={reportsLoading || verifLoading}
            onRefresh={() => {
              void loadInit();
              void loadReports();
              void loadVerifikasi();
            }}
            onVerifikasiSaved={handleVerifikasiSaved}
            onToast={onToast}
          />
        )}

        {verifMenuTab === 'rekap_verifikator' && (
          <RekapVerifikatorPanel
            allUsers={scopedUsers}
            admins={admins}
            reports={scopedKinerjaReports}
            verifikasiList={verifikasiList}
            assignments={assignments}
            availableMonths={availableMonths}
            activeMonthPrimary={activeMonthPrimary}
          />
        )}

        {isSuperAdmin && verifMenuTab === 'pembagian_verifikator' && (
          <PembagianVerifikatorPanel
            allUsers={allUsers}
            admins={admins}
            currentUser={currentUser}
            assignments={assignments}
            onAssignmentsSaved={(next) => setAssignments(next)}
            onToast={onToast}
          />
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW A: ADMIN & ADMIN MUSLIMAH — MENU LAPORAN KINERJA
  // (Banner Countdown + Keseluruhan + Per Orang + Jadwal Insidentil & Akses)
  // ============================================================================
  if (isAdminRole) {
    return (
      <div className="space-y-4">
        <KinerjaScheduleBanner
          initData={initData}
          role={role}
          userId={currentUser.id}
          statusKeaktifan={currentUser.statusKeaktifan}
          variant="module"
        />

        <div className="surface-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex flex-wrap p-1 rounded-xl border gap-1"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {[
              { key: 'keseluruhan' as const, label: 'Keseluruhan (Tabel)', icon: Table2 },
              { key: 'per_orang' as const, label: 'Per Orang', icon: User },
              ...(!isViewerRole
                ? [
                    {
                      key: 'akses_insidentil' as const,
                      label: `Jadwal Insidentil (${scopedSelectedCount})`,
                      icon: KeyRound,
                    },
                  ]
                : []),
            ].map((item) => {
              const Icon = item.icon;
              const active = adminTab === item.key;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setAdminTab(item.key)}
                  className="px-3.5 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                  style={
                    active
                      ? {
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-on-primary)',
                        }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>

        {(adminTab === 'keseluruhan' || adminTab === 'per_orang' || isViewerRole) && (
          <KinerjaAdminMonitor
            role={role}
            reports={scopedKinerjaReports}
            verifikasiList={verifikasiList}
            scopedUsers={scopedUsers}
            months={availableMonths}
            isLoading={reportsLoading}
            activeTab={(adminTab === 'per_orang' ? 'per_orang' : 'keseluruhan') as AdminMonitorTab}
            onChangeTab={(nextTab) => setAdminTab(nextTab)}
            hideInternalTabs
            onRefresh={() => {
              void loadInit();
              void loadReports();
              void loadVerifikasi();
            }}
            onToast={onToast}
          />
        )}

        {!isViewerRole && adminTab === 'akses_insidentil' && (
          <div className="surface-card p-5 space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold">
                  Kelola Jadwal Insidentil (Waktu 2) —{' '}
                  {role === 'admin_muslimah' ? 'Khusus Daiyah Aktif' : 'Khusus Dai Aktif'}
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Anda dapat membuka/menutup Jadwal Insidentil, mengatur waktu buka-tutup (WITA), serta memilih{' '}
                  {role === 'admin_muslimah' ? 'Daiyah Aktif' : 'Dai Aktif'} dalam cakupan Anda.
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={handleSaveAdminIncidentalSchedule}
                className="btn-primary text-xs py-2.5 px-4 inline-flex items-center gap-2 shrink-0"
              >
                <Save className="w-4 h-4" />
                {savingConfig ? 'Menyimpan...' : 'Simpan Jadwal Insidentil'}
              </button>
            </div>

            <div
              className="p-3.5 rounded-xl border text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="font-bold">Info Jadwal 1 · Rutin Bulanan (Semua Dai & Daiyah Aktif)</div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                {editConfig.rutinAktif
                  ? `Aktif otomatis setiap tanggal ${editConfig.rutinTanggalMulai} (${editConfig.rutinJamMulai} WITA) s.d. tanggal ${editConfig.rutinTanggalSelesai} (${editConfig.rutinJamSelesai} WITA).`
                  : 'Saat ini Jadwal Rutin sedang dinonaktifkan oleh Super Admin.'}
              </p>
            </div>

            <div
              className="p-4 sm:p-5 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {renderIncidentalScheduleFields()}
            </div>
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW B: DAI & DAIYAH (BANNER COUNTDOWN + INPUT LAPORAN + RIWAYAT SAYA)
  // ============================================================================
  if (isDaiRole) {
    const isInactiveDaiLocked =
      Boolean(isInactiveAccount) || !isActiveDaiStatus(currentUser.statusKeaktifan);
    const effectiveDaiTab: DaiTab = isInactiveDaiLocked ? 'riwayat' : daiTab;

    // Tentukan bulan fokus & status verifikasi terbaru untuk kartu progres / peringatan revisi
    const myActiveMonth = activeMonthPrimary || scopedKinerjaReports[0]?.bulan_laporan || '';
    const myReportsForActiveMonth = scopedKinerjaReports
      .filter((r) => String(r.bulan_laporan || '').trim().toLowerCase() === myActiveMonth.trim().toLowerCase())
      .sort((a, b) => parseIndoTimestampMs(b.timestamp) - parseIndoTimestampMs(a.timestamp));
    const myLatestReportForActive = myReportsForActiveMonth[0] || null;
    const myActiveVerif = resolveDaiMonthVerificationStatus(
      currentUser.id,
      myActiveMonth,
      myLatestReportForActive,
      verifikasiList
    );

    return (
      <div className="space-y-4">
        <KinerjaScheduleBanner
          initData={initData}
          role={role}
          userId={currentUser.id}
          statusKeaktifan={currentUser.statusKeaktifan}
          variant="module"
        />

        {/* Kartu Progres & Status Verifikasi Laporan Bulan Aktif (dengan Peringatan Revisi jika Ditolak) */}
        {myActiveMonth && (
          <DaiVerificationStatusCard
            bulan={myActiveMonth}
            report={myLatestReportForActive}
            status={myActiveVerif.status}
            latestVerif={myActiveVerif.latestVerif}
            previousVerif={myActiveVerif.previousVerif}
            onActionClick={
              !isInactiveDaiLocked && (myActiveVerif.status === 'Ditolak' || myActiveVerif.status === 'Belum Masuk')
                ? () => setDaiTab('input')
                : () => setDaiTab('riwayat')
            }
            actionLabel={
              isInactiveDaiLocked
                ? 'Lihat Riwayat Saya'
                : myActiveVerif.status === 'Ditolak'
                  ? 'Perbaiki Laporan Sekarang'
                  : myActiveVerif.status === 'Belum Masuk'
                    ? 'Isi Laporan Sekarang'
                    : 'Lihat Riwayat Saya'
            }
          />
        )}

        {/* Compact Mode Switcher */}
        <div className="surface-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div
            className="inline-flex p-1 rounded-xl border gap-1 self-start"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              disabled={isInactiveDaiLocked}
              title={
                isInactiveDaiLocked
                  ? `Pengisian laporan dinonaktifkan karena status akun tidak aktif (${currentUser.statusKeaktifan || 'Tidak Aktif'}).`
                  : undefined
              }
              onClick={() => {
                if (isInactiveDaiLocked) {
                  onToast('Status akun Anda tidak aktif. Pengisian Laporan Kinerja dinonaktifkan. Silakan hubungi Lajnah Dai.');
                  return;
                }
                setDaiTab('input');
              }}
              className={`px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 ${
                isInactiveDaiLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
              }`}
              style={
                effectiveDaiTab === 'input'
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-on-primary)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              {isInactiveDaiLocked ? <Lock className="w-4 h-4" /> : <ClipboardEdit className="w-4 h-4" />}
              Input Laporan Kinerja
            </button>
            <button
              type="button"
              onClick={() => setDaiTab('riwayat')}
              className="px-4 py-2 rounded-lg text-xs font-bold transition-all flex items-center gap-2 cursor-pointer"
              style={
                effectiveDaiTab === 'riwayat'
                  ? {
                      backgroundColor: 'var(--accent-primary)',
                      color: 'var(--accent-on-primary)',
                    }
                  : { color: 'var(--text-secondary)' }
              }
            >
              <History className="w-4 h-4" />
              Riwayat Saya ({scopedKinerjaReports.length})
            </button>
          </div>

          <button
            type="button"
            onClick={() => {
              void loadInit();
              void loadReports();
              void loadVerifikasi();
            }}
            className="btn-secondary text-xs py-2 px-3 flex items-center gap-1.5 self-start sm:self-auto"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${initLoading || reportsLoading || verifLoading ? 'animate-spin' : ''}`} />
            Segarkan Data
          </button>
        </div>

        {effectiveDaiTab === 'input' && !isInactiveDaiLocked ? (
          <KinerjaFormSection
            role={role}
            currentUser={currentUser}
            allUsers={allUsers}
            existingReports={scopedKinerjaReports}
            verifikasiList={verifikasiList}
            initData={initData}
            initLoading={initLoading}
            onReloadInit={loadInit}
            onReportSaved={handleReportSaved}
            onToast={onToast}
          />
        ) : (
          <div className="space-y-3">
            {reportsLoading && scopedKinerjaReports.length === 0 ? (
              <div className="surface-card p-10 flex items-center justify-center">
                <SmartLoader size="md" label="Memuat riwayat laporan kinerja Anda..." context="kinerja-riwayat" />
              </div>
            ) : scopedKinerjaReports.length === 0 ? (
              <div className="surface-card p-8 text-center space-y-2">
                <Calendar className="w-8 h-8 mx-auto" style={{ color: 'var(--text-muted)' }} />
                <p className="text-sm font-bold">Belum Ada Riwayat Laporan Kinerja</p>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Silakan buka tab <strong>Input Laporan Kinerja</strong> untuk mengirimkan laporan bulanan Anda.
                </p>
              </div>
            ) : (
              scopedKinerjaReports.map((rec) => {
                const penempatan = formatPenempatanLabel(currentUser);
                const waPimpinan = rec.wa_pimpinan || currentUser.profil?.waPimpinan || '';
                const pimpinanText = buildPimpinanWaMessage(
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
                  rec.upload_persetujuan,
                  initData?.config?.pimpinan_catatan_tambahan
                );
                const pimpinanWaUrl = buildPimpinanWaUrl(waPimpinan, pimpinanText);
                const lajnahUrl = buildLajnahConfirmUrl(initData?.config, {
                  namaDai: rec.nama_dai,
                  daiId: rec.id_pengguna,
                  bulan: rec.bulan_laporan,
                  penempatan,
                });
                const photos = splitPhotoUrls(rec.upload_persetujuan);
                const showPimpinanBtn = initData?.config?.pimpinan_tampilkan_tombol !== false;
                const resolvedVerif = resolveDaiMonthVerificationStatus(
                  rec.id_pengguna,
                  rec.bulan_laporan,
                  rec,
                  verifikasiList
                );

                return (
                  <div key={rec.kode_laporan || rec.bulan_laporan} className="surface-card p-4 sm:p-5 space-y-3">
                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                      <div>
                        <div className="flex items-center gap-2 flex-wrap">
                          {renderVerifikasiStatusBadge(resolvedVerif.status)}
                          <h3 className="text-base font-bold">{rec.bulan_laporan}</h3>
                        </div>
                        <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                          Nama: <strong>{getCanonicalDaiName(currentUser, rec.nama_dai)}</strong> · Amanah:{' '}
                          <strong>{rec.amanah || '-'}</strong> · Masuk:{' '}
                          <strong className="tabular-nums">{formatIndoDateTimeShort(rec.timestamp)}</strong>
                          {resolvedVerif.latestVerif?.timestamp && (
                            <>
                              {' '}
                              · Diverifikasi:{' '}
                              <strong className="tabular-nums">
                                {formatIndoDateTimeShort(resolvedVerif.latestVerif.timestamp)}
                              </strong>
                            </>
                          )}
                        </p>
                      </div>
                      {photos.length > 0 && (
                        <a
                          href={photos[0]}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-xs font-semibold inline-flex items-center gap-1 hover:underline"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {photos.length} Foto Persetujuan
                          <ExternalLink className="w-3.5 h-3.5" />
                        </a>
                      )}
                    </div>

                    {resolvedVerif.latestVerif && (
                      <div
                        className="rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
                        style={{
                          borderColor:
                            resolvedVerif.status === 'Ditolak'
                              ? 'rgba(239,68,68,0.45)'
                              : 'rgba(16,185,129,0.35)',
                          backgroundColor:
                            resolvedVerif.status === 'Ditolak'
                              ? 'rgba(239,68,68,0.08)'
                              : 'rgba(16,185,129,0.06)',
                        }}
                      >
                        <div className="font-bold text-[11px] mb-0.5">
                          {resolvedVerif.status === 'Ditolak'
                            ? 'Catatan Penting Verifikator (Perlu Perbaikan):'
                            : 'Catatan Verifikator:'}{' '}
                          <span className="font-normal" style={{ color: 'var(--text-muted)' }}>
                            ({resolvedVerif.latestVerif.nama_verifikator || resolvedVerif.latestVerif.id_verifikator} ·{' '}
                            {formatIndoDateTimeShort(resolvedVerif.latestVerif.timestamp)})
                          </span>
                        </div>
                        <div style={{ color: 'var(--text-primary)' }}>
                          {resolvedVerif.latestVerif.catatan || 'Tidak ada catatan tambahan.'}
                        </div>
                      </div>
                    )}

                    <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 text-xs">
                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Karya Unggulan</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {toNum(rec.a1_jml) + toNum(rec.a2_jml) + toNum(rec.a3_jml) + toNum(rec.a4_jml) + toNum(rec.a5_jml)}
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Jam Berkantor</div>
                        <div className="font-bold tabular-nums mt-0.5">{toNum(rec.waktu_berkantor_jam)} jam</div>
                      </div>
                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Halaqah Tarbiyah</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {toNum(rec.c1_halaqah)} HQ ({toNum(rec.c1_peserta)} pst)
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Halaqah Quran</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {toNum(rec.c2_total_halaqah)} HQ ({toNum(rec.c2_total_peserta)} pst)
                        </div>
                      </div>
                      <div className="p-2.5 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Khotbah / Taklim</div>
                        <div className="font-bold tabular-nums mt-0.5">
                          {toNum(rec.khotbah_jumat)} / {toNum(rec.taklim_tablig)}
                        </div>
                      </div>
                    </div>

                    {(rec.evaluasi_pribadi?.trim() ||
                      rec.tantangan_judul?.trim() ||
                      rec.tantangan_uraian?.trim() ||
                      rec.kisah_judul?.trim() ||
                      rec.kisah_uraian?.trim()) && (
                      <div
                        className="rounded-xl border p-3 sm:p-3.5 space-y-2.5 text-xs"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {rec.evaluasi_pribadi?.trim() && (
                          <div>
                            <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                              Evaluasi &amp; Perbaikan Pribadi
                            </div>
                            <p className="mt-1 whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                              {rec.evaluasi_pribadi.trim()}
                            </p>
                          </div>
                        )}
                        {(rec.tantangan_judul?.trim() || rec.tantangan_uraian?.trim() || rec.tantangan_kategori?.trim()) && (
                          <div
                            className={rec.evaluasi_pribadi?.trim() ? 'pt-2 border-t' : ''}
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-amber-700 dark:text-amber-400">
                                Tantangan Dakwah
                              </span>
                              {rec.tantangan_kategori?.trim() && (
                                <span
                                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {rec.tantangan_kategori.trim()}
                                </span>
                              )}
                            </div>
                            {rec.tantangan_judul?.trim() && (
                              <div className="font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                                {rec.tantangan_judul.trim()}
                              </div>
                            )}
                            {rec.tantangan_uraian?.trim() && (
                              <p className="mt-0.5 whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {rec.tantangan_uraian.trim()}
                              </p>
                            )}
                          </div>
                        )}
                        {(rec.kisah_judul?.trim() || rec.kisah_uraian?.trim() || rec.kisah_kategori?.trim()) && (
                          <div
                            className={
                              rec.evaluasi_pribadi?.trim() ||
                              rec.tantangan_judul?.trim() ||
                              rec.tantangan_uraian?.trim()
                                ? 'pt-2 border-t'
                                : ''
                            }
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <div className="flex items-center gap-2 flex-wrap">
                              <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                                Cerita Unik / Kisah Inspiratif
                              </span>
                              {rec.kisah_kategori?.trim() && (
                                <span
                                  className="text-[10px] font-semibold px-2 py-0.5 rounded-md border"
                                  style={{
                                    backgroundColor: 'var(--bg-surface)',
                                    borderColor: 'var(--border-subtle)',
                                    color: 'var(--text-secondary)',
                                  }}
                                >
                                  {rec.kisah_kategori.trim()}
                                </span>
                              )}
                            </div>
                            {rec.kisah_judul?.trim() && (
                              <div className="font-bold mt-1" style={{ color: 'var(--text-primary)' }}>
                                {rec.kisah_judul.trim()}
                              </div>
                            )}
                            {rec.kisah_uraian?.trim() && (
                              <p className="mt-0.5 whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                                {rec.kisah_uraian.trim()}
                              </p>
                            )}
                          </div>
                        )}
                      </div>
                    )}

                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <a
                        href={lajnahUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        {initData?.config?.nama_tombol_sukses || 'Konfirmasi ke Lajnah Dai'}
                      </a>
                      {showPimpinanBtn && pimpinanWaUrl ? (
                        <a
                          href={pimpinanWaUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold bg-emerald-600 text-white hover:bg-emerald-700 transition-colors"
                        >
                          <Send className="w-3.5 h-3.5" />
                          {initData?.config?.nama_tombol_pimpinan || 'Konfirmasi ke Pimpinan'}
                        </a>
                      ) : null}
                      <button
                        type="button"
                        onClick={async () => {
                          try {
                            await navigator.clipboard.writeText(pimpinanText);
                            onToast('Teks lengkap laporan kinerja disalin untuk dikirim ke Pimpinan.');
                          } catch {
                            onToast('Gagal menyalin teks.');
                          }
                        }}
                        className="btn-secondary text-xs py-2 px-3 inline-flex items-center gap-1.5"
                      >
                        <Copy className="w-3.5 h-3.5" />
                        Salin Teks Laporan
                      </button>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}
      </div>
    );
  }

  // ============================================================================
  // VIEW C: SUPER ADMIN (BANNER + KESELURUHAN, PER ORANG, INPUT, PENGATURAN)
  // ============================================================================
  return (
    <div className="space-y-4">
      <KinerjaScheduleBanner
        initData={initData}
        role={role}
        userId={currentUser.id}
        statusKeaktifan={currentUser.statusKeaktifan}
        variant="module"
      />

      <div className="surface-card p-3 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div
          className="inline-flex flex-wrap p-1 rounded-xl border gap-1"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {[
            { key: 'keseluruhan' as const, label: 'Keseluruhan (Tabel)', icon: Table2 },
            { key: 'per_orang' as const, label: 'Per Orang', icon: User },
            { key: 'input' as const, label: 'Form Input', icon: ClipboardEdit },
            { key: 'pengaturan' as const, label: 'Jadwal, Akses & Amanah', icon: Settings2 },
          ].map((item) => {
            const Icon = item.icon;
            const active = superTab === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => setSuperTab(item.key)}
                className="px-3.5 py-2 rounded-lg text-xs font-bold transition-all inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        color: 'var(--accent-on-primary)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Icon className="w-3.5 h-3.5 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </div>
      </div>

      {(superTab === 'keseluruhan' || superTab === 'per_orang') && (
        <KinerjaAdminMonitor
          role={role}
          reports={scopedKinerjaReports}
          verifikasiList={verifikasiList}
          scopedUsers={scopedUsers}
          months={availableMonths}
          isLoading={reportsLoading}
          activeTab={superTab as AdminMonitorTab}
          onChangeTab={(nextTab) => setSuperTab(nextTab)}
          hideInternalTabs
          onRefresh={() => {
            void loadInit();
            void loadReports();
            void loadVerifikasi();
          }}
          onToast={onToast}
        />
      )}

      {superTab === 'input' && (
        <KinerjaFormSection
          role={role}
          currentUser={currentUser}
          allUsers={allUsers}
          existingReports={scopedKinerjaReports}
          verifikasiList={verifikasiList}
          initData={initData}
          initLoading={initLoading}
          onReloadInit={loadInit}
          onReportSaved={handleReportSaved}
          onToast={onToast}
        />
      )}

      {superTab === 'pengaturan' && (
        <div className="space-y-4">
          <div className="surface-card p-5 sm:p-6 space-y-6">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h2 className="text-base sm:text-lg font-bold">
                  Pengaturan Jadwal, Akses, Amanah & Tombol Konfirmasi
                </h2>
                <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Perubahan yang disimpan langsung berlaku untuk seluruh pengguna.
                </p>
              </div>
              <button
                type="button"
                disabled={savingConfig}
                onClick={handleSaveSuperAdminSettings}
                className="btn-primary text-xs py-2.5 px-4 inline-flex items-center gap-2 shrink-0"
              >
                <Save className="w-4 h-4" />
                {savingConfig ? 'Menyimpan...' : 'Simpan Semua Pengaturan'}
              </button>
            </div>

            {/* 1. JADWAL 1: RUTIN BULANAN (TGL 1-5 — SEMUA DAI & DAIYAH AKTIF) */}
            <div
              className="p-4 sm:p-5 rounded-xl border space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <div className="flex items-center gap-2">
                    <CalendarClock className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                    <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                      1. Jadwal Rutin Bulanan (Waktu 1 · Semua Dai & Daiyah Aktif)
                    </h3>
                  </div>
                  <p className="text-xs mt-1" style={{ color: 'var(--text-secondary)' }}>
                    Otomatis berulang setiap bulan (default tgl 1–5 WITA) dan langsung membuka akses untuk <strong>seluruh Dai & Daiyah berstatus Aktif</strong>.
                  </p>
                </div>
                <label className="inline-flex items-center gap-2.5 text-xs font-bold cursor-pointer select-none px-3 py-2 rounded-xl border" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                  <input
                    type="checkbox"
                    checked={Boolean(editConfig.rutinAktif)}
                    onChange={(e) =>
                      setEditConfig((prev) => ({ ...prev, rutinAktif: e.target.checked }))
                    }
                    className="w-4 h-4 accent-emerald-600"
                  />
                  <span>{editConfig.rutinAktif ? 'Aktif' : 'Nonaktif'}</span>
                </label>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3.5">
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Tanggal Mulai (1–31)
                  </label>
                  <NumericInput
                    min={1}
                    max={31}
                    emptyFallback={1}
                    value={editConfig.rutinTanggalMulai ?? 1}
                    onValueChange={(val) =>
                      setEditConfig((prev) => ({
                        ...prev,
                        rutinTanggalMulai: val,
                      }))
                    }
                    className="input-field text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Jam Mulai (WITA)
                  </label>
                  <input
                    type="time"
                    value={editConfig.rutinJamMulai || '00:00'}
                    onChange={(e) =>
                      setEditConfig((prev) => ({ ...prev, rutinJamMulai: e.target.value }))
                    }
                    className="input-field text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Tanggal Selesai (1–31)
                  </label>
                  <NumericInput
                    min={1}
                    max={31}
                    emptyFallback={5}
                    value={editConfig.rutinTanggalSelesai ?? 5}
                    onValueChange={(val) =>
                      setEditConfig((prev) => ({
                        ...prev,
                        rutinTanggalSelesai: val,
                      }))
                    }
                    className="input-field text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Jam Selesai (WITA)
                  </label>
                  <input
                    type="time"
                    value={editConfig.rutinJamSelesai || '23:59'}
                    onChange={(e) =>
                      setEditConfig((prev) => ({ ...prev, rutinJamSelesai: e.target.value }))
                    }
                    className="input-field text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            {/* 2. JADWAL 2: INSIDENTIL (KHUSUS DAI/DAIYAH AKTIF TERPILIH) */}
            <div
              className="p-4 sm:p-5 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {renderIncidentalScheduleFields()}
            </div>

            {/* 3. DAFTAR AMANAH & 4. PERIODE BULAN (DENGAN URUTAN NAIK / TURUN) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 3. Daftar Amanah */}
              <div
                className="p-4 sm:p-5 rounded-xl border space-y-3.5"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Users className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    3. Daftar Amanah Struktural (Urutan Bisa Diatur)
                  </h3>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Gunakan tombol panah naik/turun untuk mengatur urutan tampilan pada formulir Laporan Kinerja.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newAmanahName}
                    onChange={(e) => setNewAmanahName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = newAmanahName.trim();
                        if (!val) return;
                        if (editAmanah.some((a) => a.toLowerCase() === val.toLowerCase())) {
                          onToast('Amanah tersebut sudah ada di daftar.');
                          return;
                        }
                        setEditAmanah((prev) => [...prev, val]);
                        setNewAmanahName('');
                      }
                    }}
                    placeholder="Contoh: Ketua DPD / Pengurus MWC..."
                    className="input-field text-xs flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newAmanahName.trim();
                      if (!val) return;
                      if (editAmanah.some((a) => a.toLowerCase() === val.toLowerCase())) {
                        onToast('Amanah tersebut sudah ada di daftar.');
                        return;
                      }
                      setEditAmanah((prev) => [...prev, val]);
                      setNewAmanahName('');
                    }}
                    className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </div>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                  {editAmanah.map((a, idx) => (
                    <div
                      key={`${a}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[10px] font-bold tabular-nums w-5 text-center shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {idx + 1}.
                        </span>
                        <span className="font-medium truncate">{a}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => setEditAmanah((prev) => moveArrayItem(prev, idx, -1))}
                          className="p-1.5 rounded-md border hover:opacity-80 disabled:opacity-30 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Geser Naik"
                          aria-label="Geser Amanah Naik"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editAmanah.length - 1}
                          onClick={() => setEditAmanah((prev) => moveArrayItem(prev, idx, 1))}
                          className="p-1.5 rounded-md border hover:opacity-80 disabled:opacity-30 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Geser Turun"
                          aria-label="Geser Amanah Turun"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditAmanah((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Hapus Amanah"
                          aria-label="Hapus Amanah"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* 4. Periode Bulan Pelaporan Aktif */}
              <div
                className="p-4 sm:p-5 rounded-xl border space-y-3.5"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2">
                  <Calendar className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    4. Periode Bulan Pelaporan (Urutan Bisa Diatur)
                  </h3>
                </div>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Bulan berstatus <strong>Aktif</strong> akan tampil pada pilihan formulir sesuai urutan dari atas ke bawah.
                </p>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={newMonthName}
                    onChange={(e) => setNewMonthName(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        const val = newMonthName.trim();
                        if (!val) return;
                        if (editMonths.some((m) => m.nama_bulan.toLowerCase() === val.toLowerCase())) {
                          onToast('Bulan tersebut sudah ada di daftar.');
                          return;
                        }
                        setEditMonths((prev) => [{ nama_bulan: val, status: 'Aktif' }, ...prev]);
                        setNewMonthName('');
                      }
                    }}
                    placeholder="Contoh: Januari 2027"
                    className="input-field text-xs flex-1"
                  />
                  <button
                    type="button"
                    onClick={() => {
                      const val = newMonthName.trim();
                      if (!val) return;
                      if (editMonths.some((m) => m.nama_bulan.toLowerCase() === val.toLowerCase())) {
                        onToast('Bulan tersebut sudah ada di daftar.');
                        return;
                      }
                      setEditMonths((prev) => [{ nama_bulan: val, status: 'Aktif' }, ...prev]);
                      setNewMonthName('');
                    }}
                    className="btn-primary text-xs py-2 px-3.5 inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Tambah
                  </button>
                </div>
                <div className="space-y-1.5 max-h-72 overflow-y-auto pr-0.5">
                  {editMonths.map((item, idx) => (
                    <div
                      key={`${item.nama_bulan}-${idx}`}
                      className="flex items-center justify-between gap-2 px-3 py-2 rounded-lg border text-xs"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className="text-[10px] font-bold tabular-nums w-5 text-center shrink-0"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {idx + 1}.
                        </span>
                        <span className="font-semibold truncate">{item.nama_bulan}</span>
                      </div>
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            setEditMonths((prev) =>
                              prev.map((m, i) =>
                                i === idx
                                  ? { ...m, status: m.status === 'Aktif' ? 'Tidak Aktif' : 'Aktif' }
                                  : m
                              )
                            )
                          }
                          className={`px-2.5 py-1 rounded-full text-[10px] font-bold cursor-pointer ${
                            item.status === 'Aktif'
                              ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                              : 'bg-slate-500/15 text-slate-600 dark:text-slate-300'
                          }`}
                        >
                          {item.status}
                        </button>
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => setEditMonths((prev) => moveArrayItem(prev, idx, -1))}
                          className="p-1.5 rounded-md border hover:opacity-80 disabled:opacity-30 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Geser Naik"
                          aria-label="Geser Bulan Naik"
                        >
                          <ArrowUp className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === editMonths.length - 1}
                          onClick={() => setEditMonths((prev) => moveArrayItem(prev, idx, 1))}
                          className="p-1.5 rounded-md border hover:opacity-80 disabled:opacity-30 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Geser Turun"
                          aria-label="Geser Bulan Turun"
                        >
                          <ArrowDown className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditMonths((prev) => prev.filter((_, i) => i !== idx))}
                          className="p-1.5 rounded-md text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                          title="Hapus Bulan"
                          aria-label="Hapus Bulan"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* 5. TOMBOL KONFIRMASI LAJNAH DAI & 6. TOMBOL KONFIRMASI PIMPINAN TEMPAT TUGAS */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* 5. Tombol Konfirmasi ke Lajnah Dai */}
              <div
                className="p-4 sm:p-5 rounded-xl border space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center gap-2">
                  <MessageCircle className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    5. Tombol Konfirmasi ke Lajnah Dai
                  </h3>
                </div>
                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Label Tombol Lajnah Dai
                    </label>
                    <input
                      type="text"
                      value={editConfig.nama_tombol_sukses}
                      onChange={(e) =>
                        setEditConfig((prev) => ({ ...prev, nama_tombol_sukses: e.target.value }))
                      }
                      className="input-field text-xs"
                      placeholder="Konfirmasi ke Lajnah Dai"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Link WhatsApp / Tujuan Lajnah Dai
                    </label>
                    <input
                      type="url"
                      value={editConfig.link_tombol_sukses}
                      onChange={(e) =>
                        setEditConfig((prev) => ({ ...prev, link_tombol_sukses: e.target.value }))
                      }
                      className="input-field text-xs"
                      placeholder="https://wa.me/62812xxxxxxxx"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Teks Pesan Otomatis ke Lajnah Dai
                    </label>
                    <textarea
                      rows={4}
                      value={editConfig.pesan_tombol_lajnah || ''}
                      onChange={(e) =>
                        setEditConfig((prev) => ({ ...prev, pesan_tombol_lajnah: e.target.value }))
                      }
                      className="input-field text-xs leading-relaxed"
                      placeholder={DEFAULT_LAJNAH_WA_TEMPLATE}
                    />
                    <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                      Variabel otomatis: <code>{'{nama}'}</code>, <code>{'{id}'}</code>, <code>{'{bulan}'}</code>, <code>{'{penempatan}'}</code>.
                    </p>
                  </div>
                </div>
              </div>

              {/* 6. Tombol Konfirmasi ke Pimpinan Tempat Tugas */}
              <div
                className="p-4 sm:p-5 rounded-xl border space-y-4"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <Send className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                    <h3 className="text-xs font-bold uppercase tracking-wider text-emerald-700 dark:text-emerald-400">
                      6. Tombol Konfirmasi ke Pimpinan Tempat Tugas
                    </h3>
                  </div>
                  <label className="inline-flex items-center gap-2 text-xs font-bold cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={editConfig.pimpinan_tampilkan_tombol !== false}
                      onChange={(e) =>
                        setEditConfig((prev) => ({
                          ...prev,
                          pimpinan_tampilkan_tombol: e.target.checked,
                        }))
                      }
                      className="w-4 h-4 accent-emerald-600"
                    />
                    <span>Tampilkan</span>
                  </label>
                </div>

                <div className="space-y-3.5">
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Label Tombol Pimpinan Tempat Tugas
                    </label>
                    <input
                      type="text"
                      value={editConfig.nama_tombol_pimpinan || ''}
                      onChange={(e) =>
                        setEditConfig((prev) => ({
                          ...prev,
                          nama_tombol_pimpinan: e.target.value,
                        }))
                      }
                      className="input-field text-xs"
                      placeholder="Konfirmasi ke Pimpinan"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Catatan Tambahan Pesan WA Pimpinan (Opsional)
                    </label>
                    <input
                      type="text"
                      value={editConfig.pimpinan_catatan_tambahan || ''}
                      onChange={(e) =>
                        setEditConfig((prev) => ({
                          ...prev,
                          pimpinan_catatan_tambahan: e.target.value,
                        }))
                      }
                      className="input-field text-xs"
                      placeholder="Nomor WA tujuan & daftar isian laporan otomatis diambil dari profil & formulir"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* 7. Kategori Tantangan Dakwah, Kisah Inspiratif & Minimal Karakter Uraian */}
            <div
              className="p-4 sm:p-5 rounded-xl border space-y-4"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <BookOpen className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  <h3 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    7. Kategori Tantangan Dakwah, Kisah Inspiratif &amp; Batas Karakter Uraian
                  </h3>
                </div>
                <div className="flex items-center gap-2">
                  <label
                    htmlFor="min-uraian-chars-input"
                    className="text-xs font-semibold whitespace-nowrap"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Minimal Karakter Uraian:
                  </label>
                  <NumericInput
                    id="min-uraian-chars-input"
                    min={0}
                    max={2000}
                    emptyFallback={0}
                    value={editConfig.min_uraian_chars ?? DEFAULT_MIN_URAIAN_CHARS}
                    onValueChange={(val) => {
                      setEditConfig((prev) => ({ ...prev, min_uraian_chars: val }));
                    }}
                    className="input-field w-24 text-xs text-center font-bold tabular-nums"
                  />
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    karakter (default 50)
                  </span>
                </div>
              </div>

              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Atur daftar kategori pilihan untuk <strong>Tantangan Dakwah</strong> dan{' '}
                <strong>Cerita Unik / Kisah Inspiratif</strong> serta batas minimal panjang karakter teks uraian &amp; evaluasi pribadi. Klik <strong>Simpan Pengaturan</strong> di atas untuk menerapkan.
              </p>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                {(
                  [
                    {
                      group: 'tantangan' as const,
                      title: 'Daftar Kategori Tantangan Dakwah',
                      items: editConfig.kategori_tantangan || [],
                      draft: newTantanganCat,
                      setDraft: setNewTantanganCat,
                      placeholder: 'Tambah kategori tantangan baru...',
                      fieldKey: 'kategori_tantangan' as const,
                    },
                    {
                      group: 'kisah' as const,
                      title: 'Daftar Kategori Cerita Unik / Kisah Inspiratif',
                      items: editConfig.kategori_kisah || [],
                      draft: newKisahCat,
                      setDraft: setNewKisahCat,
                      placeholder: 'Tambah kategori kisah baru...',
                      fieldKey: 'kategori_kisah' as const,
                    },
                  ] as const
                ).map((cfg) => (
                  <div
                    key={cfg.group}
                    className="p-3.5 rounded-xl border space-y-3"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {cfg.title}
                      </span>
                      <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {cfg.items.length} kategori
                      </span>
                    </div>

                    <div className="flex gap-2">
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
                            setEditConfig((prev) => ({
                              ...prev,
                              [cfg.fieldKey]: [...(prev[cfg.fieldKey] || []), clean],
                            }));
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
                          setEditConfig((prev) => ({
                            ...prev,
                            [cfg.fieldKey]: [...(prev[cfg.fieldKey] || []), clean],
                          }));
                          cfg.setDraft('');
                        }}
                        className="btn-primary text-xs px-3 py-2 inline-flex items-center gap-1 shrink-0"
                      >
                        <Plus className="w-3.5 h-3.5" />
                        Tambah
                      </button>
                    </div>

                    <div className="space-y-1.5 max-h-60 overflow-y-auto pr-1">
                      {cfg.items.length === 0 ? (
                        <div className="text-xs py-4 text-center" style={{ color: 'var(--text-muted)' }}>
                          Belum ada kategori.
                        </div>
                      ) : (
                        cfg.items.map((cat, idx) => {
                          const isEditingThis =
                            editingCat?.group === cfg.group && editingCat.index === idx;
                          return (
                            <div
                              key={`${cfg.group}-${idx}-${cat}`}
                              className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg border text-xs"
                              style={{
                                backgroundColor: 'var(--bg-surface-muted)',
                                borderColor: 'var(--border-subtle)',
                              }}
                            >
                              {isEditingThis ? (
                                <div className="flex items-center gap-1.5 flex-1">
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
                                        setEditConfig((prev) => {
                                          const arr = [...(prev[cfg.fieldKey] || [])];
                                          arr[idx] = clean;
                                          return { ...prev, [cfg.fieldKey]: arr };
                                        });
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
                                      setEditConfig((prev) => {
                                        const arr = [...(prev[cfg.fieldKey] || [])];
                                        arr[idx] = clean;
                                        return { ...prev, [cfg.fieldKey]: arr };
                                      });
                                      setEditingCat(null);
                                    }}
                                    className="p-1.5 rounded-md text-emerald-600 hover:bg-emerald-500/10 cursor-pointer"
                                    title="Simpan nama kategori"
                                  >
                                    <Check className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingCat(null)}
                                    className="p-1.5 rounded-md hover:bg-black/5 cursor-pointer"
                                    style={{ color: 'var(--text-muted)' }}
                                    title="Batal"
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <span className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                                    <span className="tabular-nums mr-1.5" style={{ color: 'var(--text-muted)' }}>
                                      {idx + 1}.
                                    </span>
                                    {cat}
                                  </span>
                                  <div className="flex items-center gap-0.5 shrink-0">
                                    <button
                                      type="button"
                                      disabled={idx === 0}
                                      onClick={() =>
                                        setEditConfig((prev) => ({
                                          ...prev,
                                          [cfg.fieldKey]: moveArrayItem(prev[cfg.fieldKey] || [], idx, -1),
                                        }))
                                      }
                                      className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                                      title="Naikkan urutan"
                                    >
                                      <ArrowUp className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      disabled={idx === cfg.items.length - 1}
                                      onClick={() =>
                                        setEditConfig((prev) => ({
                                          ...prev,
                                          [cfg.fieldKey]: moveArrayItem(prev[cfg.fieldKey] || [], idx, 1),
                                        }))
                                      }
                                      className="p-1 rounded hover:bg-black/5 disabled:opacity-30 cursor-pointer"
                                      title="Turunkan urutan"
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
                                      title="Ubah nama kategori"
                                    >
                                      <Pencil className="w-3.5 h-3.5" />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() =>
                                        setEditConfig((prev) => ({
                                          ...prev,
                                          [cfg.fieldKey]: (prev[cfg.fieldKey] || []).filter(
                                            (_, i) => i !== idx
                                          ),
                                        }))
                                      }
                                      className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                      title="Hapus kategori"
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
          </div>
        </div>
      )}
    </div>
  );
};
