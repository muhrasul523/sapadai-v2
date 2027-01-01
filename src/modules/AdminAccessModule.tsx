import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  MonitorSmartphone,
  Plus,
  RefreshCw,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UsersRound,
  X,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { KelompokDaiModal } from '../components/KelompokDaiModal';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SuperAdminSessionsPanel } from '../components/SuperAdminSessionsPanel';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { WaNumberValidatorInline } from '../components/WaNumberValidatedField';
import {
  DEFAULT_VIEWER_ALLOWED_MENUS,
  VIEWER_CONFIGURABLE_MENUS,
  type AdminAccount,
  type GenderCode,
  type KelompokDai,
  type MenuKey,
  type UserAccount,
  type WaAdminFeatureFlags,
  type WaAdminPermissionConfig,
} from '../types/sapadai';
import {
  formatDateId,
  formatNumberId,
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';
import { getCanonicalDaiName } from '../utils/kinerjaHelpers';
import {
  normalizeWaPermissionConfig,
  validateWaNumberActive,
  WA_ADMIN_FEATURE_META,
} from '../utils/waNumberValidation';

interface AdminAccessModuleProps {
  admins: AdminAccount[];
  allUsers?: UserAccount[];
  kelompokList?: KelompokDai[];
  isLoading?: boolean;
  onRefreshAdmins?: () => Promise<void>;
  onSaveAdmin: (
    payload: Omit<AdminAccount, 'id' | 'role'> & { id?: string; role?: AdminAccount['role'] }
  ) => Promise<{ ok: boolean; admin?: AdminAccount; error?: string }>;
  onDeleteAdmin: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onSaveKelompok?: (
    payload: Partial<KelompokDai> & {
      namaKelompok: string;
      pjNama: string;
      memberIds: string[];
    }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteKelompok?: (id: string) => Promise<{ ok: boolean; error?: string }>;
  waAdminPermissions?: WaAdminPermissionConfig;
  onSaveWaAdminPermissions?: (
    cfg: WaAdminPermissionConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  superAdminSessionToken?: string;
  superAdminSessionId?: string;
  onForceSuperAdminLogout?: (reason?: string) => void;
  onToast: (msg: string) => void;
}

interface AdminFormState {
  id?: string;
  nama: string;
  whatsapp: string;
  kodeAkses: string;
  gender: GenderCode;
  role: AdminAccount['role'];
  email: string;
  kodeVerifikator: string;
  status: 'Aktif' | 'Nonaktif';
  allowedMenus: MenuKey[];
  genderScope: 'ALL' | 'L' | 'P';
}

const EMPTY_FORM: AdminFormState = {
  nama: '',
  whatsapp: '',
  kodeAkses: '',
  gender: 'L',
  role: 'admin',
  email: '',
  kodeVerifikator: '',
  status: 'Aktif',
  allowedMenus: [...DEFAULT_VIEWER_ALLOWED_MENUS],
  genderScope: 'ALL',
};

function generateAccessCode(): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return String(digits);
}

export const AdminAccessModule: React.FC<AdminAccessModuleProps> = ({
  admins,
  allUsers = [],
  kelompokList = [],
  isLoading = false,
  onRefreshAdmins,
  onSaveAdmin,
  onDeleteAdmin,
  onSaveKelompok,
  onDeleteKelompok,
  waAdminPermissions,
  onSaveWaAdminPermissions,
  superAdminSessionToken,
  superAdminSessionId,
  onForceSuperAdminLogout,
  onToast,
}) => {
  const normalizedWaPerms = useMemo(
    () => normalizeWaPermissionConfig(waAdminPermissions),
    [waAdminPermissions]
  );
  const [waUseCustom, setWaUseCustom] = useState(false);
  const [waCustomFlags, setWaCustomFlags] = useState<WaAdminFeatureFlags>(
    () => normalizedWaPerms.defaultAdminPermissions
  );
  const [activeTab, setActiveTab] = useState<'admins' | 'kelompok' | 'keamanan'>('admins');
  const [search, setSearch] = useState('');
  const [searchKelompok, setSearchKelompok] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | 'L' | 'P' | 'PJ_TRANSFER' | 'ADMIN_VIEWER'>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Nonaktif'>('Aktif');
  const [modalOpen, setModalOpen] = useState(false);
  const [form, setForm] = useState<AdminFormState>(EMPTY_FORM);
  const [showFormCode, setShowFormCode] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [formError, setFormError] = useState('');
  const [deletingAdmin, setDeletingAdmin] = useState<AdminAccount | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [refreshing, setRefreshing] = useState(false);

  // PJ Dai / Kelompok Dai states
  const [newlyCreatedAdmin, setNewlyCreatedAdmin] = useState<AdminAccount | null>(null);
  const [kelompokModalOpen, setKelompokModalOpen] = useState(false);
  const [editingKelompok, setEditingKelompok] = useState<KelompokDai | null>(null);
  const [preselectedAdmin, setPreselectedAdmin] = useState<AdminAccount | null>(null);
  const [deletingKelompok, setDeletingKelompok] = useState<KelompokDai | null>(null);
  const [isDeletingKelompok, setIsDeletingKelompok] = useState(false);

  // Peta Admin -> daftar Kelompok Dai yang dipimpinnya
  const kelompokByAdminMap = useMemo(() => {
    const map = new Map<string, KelompokDai[]>();
    for (const adm of admins) {
      const admId = adm.id.trim().toUpperCase();
      const admWa = normalizeWhatsApp(adm.whatsapp || '');
      const admEmail = (adm.email || '').trim().toLowerCase();
      const matched = kelompokList.filter((k) => {
        if (k.pjAdminId && k.pjAdminId.trim().toUpperCase() === admId) return true;
        if (admWa && admWa.length >= 9 && normalizeWhatsApp(k.pjWa || '') === admWa) return true;
        if (admEmail && (k.pjEmail || '').trim().toLowerCase() === admEmail) return true;
        return false;
      });
      map.set(adm.id, matched);
    }
    return map;
  }, [admins, kelompokList]);

  const userByIdMap = useMemo(() => {
    const m = new Map<string, UserAccount>();
    for (const u of allUsers) {
      m.set(u.id.trim().toUpperCase(), u);
    }
    return m;
  }, [allUsers]);

  const filteredKelompok = useMemo(() => {
    const q = searchKelompok.trim().toLowerCase();
    if (!q) return kelompokList;
    return kelompokList.filter((k) => {
      const memberNames = (k.memberIds || [])
        .map((id) => {
          const u = userByIdMap.get(id.toUpperCase());
          return u ? `${getCanonicalDaiName(u)} ${u.id}` : id;
        })
        .join(' ');
      const hay = `${k.id} ${k.namaKelompok} ${k.pjNama} ${k.pjWa} ${k.catatan || ''} ${memberNames}`.toLowerCase();
      return hay.includes(q);
    });
  }, [kelompokList, searchKelompok, userByIdMap]);

  const stats = useMemo(() => {
    const total = admins.length;
    let ikhwan = 0;
    let akhwat = 0;
    let pjTransfer = 0;
    let viewer = 0;
    let aktif = 0;
    for (const a of admins) {
      if (a.role === 'pj_transfer') pjTransfer++;
      else if (a.role === 'admin_viewer') viewer++;
      else if (a.gender === 'P') akhwat++;
      else ikhwan++;
      if (a.status === 'Aktif') aktif++;
    }
    const uniqueDaiAssigned = new Set<string>();
    for (const k of kelompokList) {
      for (const id of k.memberIds || []) {
        if (id) uniqueDaiAssigned.add(id.toUpperCase());
      }
    }
    return {
      total,
      ikhwan,
      akhwat,
      pjTransfer,
      viewer,
      aktif,
      totalKelompok: kelompokList.length,
      totalDaiInKelompok: uniqueDaiAssigned.size,
    };
  }, [admins, kelompokList]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((a) => {
      if (filterGender === 'PJ_TRANSFER' && a.role !== 'pj_transfer') return false;
      if (filterGender === 'ADMIN_VIEWER' && a.role !== 'admin_viewer') return false;
      if (filterGender === 'L' && (a.role === 'pj_transfer' || a.role === 'admin_viewer' || a.gender !== 'L')) return false;
      if (filterGender === 'P' && (a.role === 'pj_transfer' || a.role === 'admin_viewer' || a.gender !== 'P')) return false;
      if (filterStatus !== 'ALL' && a.status !== filterStatus) return false;
      if (!q) return true;
      return (
        a.nama.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.whatsapp || '').includes(q) ||
        (a.kodeVerifikator || '').toLowerCase().includes(q) ||
        (a.role === 'pj_transfer' && 'pj transfer kafalah'.includes(q)) ||
        (a.role === 'admin_viewer' && 'admin pemantau lihat saja viewer read only'.includes(q))
      );
    });
  }, [admins, filterGender, filterStatus, search]);

  const adminTable = useDataTable<
    AdminAccount,
    'nama' | 'gender' | 'whatsapp' | 'kodeAkses' | 'kodeVerifikator' | 'status' | 'updatedAt'
  >({
    items: filtered,
    initialSortKey: 'nama',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (a, key) => {
      switch (key) {
        case 'nama':
          return a.nama;
        case 'gender':
          return a.gender;
        case 'whatsapp':
          return a.whatsapp || '';
        case 'kodeAkses':
          return a.kodeAkses || '';
        case 'status':
          return a.status;
        case 'kodeVerifikator':
          return a.kodeVerifikator || '';
        case 'updatedAt':
          return a.updatedAt || '';
      }
    },
  });

  const openCreateModal = () => {
    setForm({ ...EMPTY_FORM, kodeAkses: generateAccessCode() });
    setWaUseCustom(false);
    setWaCustomFlags({ ...normalizedWaPerms.defaultAdminPermissions });
    setShowFormCode(true);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const openEditModal = (a: AdminAccount) => {
    const resolvedRole: AdminAccount['role'] =
      a.role === 'pj_transfer'
        ? 'pj_transfer'
        : a.role === 'admin_viewer'
          ? 'admin_viewer'
          : a.gender === 'P'
            ? 'admin_muslimah'
            : 'admin';
    setForm({
      id: a.id,
      nama: a.nama,
      whatsapp: a.whatsapp,
      kodeAkses: a.kodeAkses,
      gender: a.gender,
      role: resolvedRole,
      email: a.email || '',
      kodeVerifikator: a.kodeVerifikator || '',
      status: a.status,
      allowedMenus:
        Array.isArray(a.allowedMenus) && a.allowedMenus.length > 0
          ? [...a.allowedMenus]
          : [...DEFAULT_VIEWER_ALLOWED_MENUS],
      genderScope: a.genderScope === 'L' || a.genderScope === 'P' ? a.genderScope : 'ALL',
    });
    const adminKey = a.id.trim().toUpperCase();
    const existingOverride = normalizedWaPerms.byAdminId[adminKey];
    setWaUseCustom(Boolean(existingOverride));
    setWaCustomFlags(
      existingOverride
        ? { ...existingOverride }
        : { ...normalizedWaPerms.defaultAdminPermissions }
    );
    setShowFormCode(false);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const nama = form.nama.trim();
    const wa = normalizeWhatsApp(form.whatsapp);
    const kodeAkses = form.kodeAkses.trim();

    if (!nama) {
      setFormError('Nama lengkap Admin wajib diisi.');
      return;
    }
    if (!wa || wa.length < 9) {
      setFormError('Nomor WhatsApp tidak valid (contoh: 0812xxxx atau 62812xxxx).');
      return;
    }
    if (!kodeAkses || kodeAkses.length < 3) {
      setFormError('Kode akses wajib diisi minimal 3 karakter.');
      return;
    }

    const resolvedRole: AdminAccount['role'] =
      form.role === 'pj_transfer'
        ? 'pj_transfer'
        : form.role === 'admin_viewer'
          ? 'admin_viewer'
          : form.gender === 'P'
            ? 'admin_muslimah'
            : 'admin';

    if (resolvedRole === 'admin_viewer' && form.allowedMenus.length === 0) {
      setFormError('Pilih minimal 1 menu yang boleh dilihat oleh Admin Pemantau.');
      return;
    }

    setSaveState('saving');
    try {
      // Validasi nomor WA aktif via WAGate sebelum simpan
      const waCheck = await validateWaNumberActive(wa);
      if (!waCheck.okToProceed) {
        setFormError(
          waCheck.message ||
            'Nomor WhatsApp tidak terdaftar/aktif di WhatsApp. Periksa kembali nomor WA Admin.'
        );
        setSaveState('idle');
        return;
      }

      const res = await onSaveAdmin({
        id: form.id,
        nama,
        whatsapp: wa,
        kodeAkses,
        gender: form.gender,
        role: resolvedRole,
        email: form.email.trim(),
        kodeVerifikator: form.kodeVerifikator.trim().toUpperCase(),
        status: form.status,
        readOnly: resolvedRole === 'admin_viewer',
        allowedMenus: resolvedRole === 'admin_viewer' ? form.allowedMenus : undefined,
        genderScope: resolvedRole === 'admin_viewer' ? form.genderScope : undefined,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal menyimpan data Admin.');
        setSaveState('idle');
        return;
      }

      // Simpan pengaturan hak akses menu WA khusus untuk Admin operasional (non PJ Transfer & non Pemantau) jika berubah
      const savedAdminId = (res.admin?.id || form.id || '').trim().toUpperCase();
      if (
        savedAdminId &&
        resolvedRole !== 'pj_transfer' &&
        resolvedRole !== 'admin_viewer' &&
        onSaveWaAdminPermissions &&
        waAdminPermissions
      ) {
        const hadOverride = Boolean(normalizedWaPerms.byAdminId[savedAdminId]);
        if (waUseCustom || hadOverride) {
          const nextByAdminId = { ...normalizedWaPerms.byAdminId };
          if (waUseCustom) {
            nextByAdminId[savedAdminId] = { ...waCustomFlags };
          } else {
            delete nextByAdminId[savedAdminId];
          }
          await onSaveWaAdminPermissions({
            ...normalizedWaPerms,
            byAdminId: nextByAdminId,
          });
        }
      }

      setSaveState('saved');
      const isNew = !form.id;
      const createdAdminObj: AdminAccount | null =
        isNew && resolvedRole !== 'pj_transfer' && resolvedRole !== 'admin_viewer'
          ? res.admin || {
              id: `ADM-${Date.now()}`,
              nama,
              whatsapp: wa,
              kodeAkses,
              gender: form.gender,
              role: resolvedRole,
              email: form.email.trim(),
              kodeVerifikator: form.kodeVerifikator.trim().toUpperCase(),
              status: form.status,
            }
          : null;
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
        if (createdAdminObj) {
          setNewlyCreatedAdmin(createdAdminObj);
        }
      }, 380);
      const roleToastLabel =
        resolvedRole === 'pj_transfer'
          ? 'PJ Transfer Kafalah'
          : resolvedRole === 'admin_viewer'
            ? 'Admin Pemantau (Lihat Saja)'
            : resolvedRole === 'admin_muslimah'
              ? 'Admin Muslimah'
              : 'Admin';
      onToast(
        form.id
          ? `Data ${roleToastLabel} ${nama} berhasil diperbarui.`
          : `${roleToastLabel} ${nama} berhasil ditambahkan.`
      );
    } catch {
      setFormError('Terjadi kendala saat menyimpan data Admin.');
      setSaveState('idle');
    }
  };

  const openCreateKelompokForAdmin = (admin?: AdminAccount | null) => {
    setEditingKelompok(null);
    setPreselectedAdmin(admin || null);
    setKelompokModalOpen(true);
  };

  const openEditKelompok = (kelompok: KelompokDai) => {
    setPreselectedAdmin(null);
    setEditingKelompok(kelompok);
    setKelompokModalOpen(true);
  };

  const handleSaveKelompokInternal = async (
    payload: Partial<KelompokDai> & {
      namaKelompok: string;
      pjNama: string;
      memberIds: string[];
    }
  ) => {
    if (!onSaveKelompok) {
      return { ok: false, error: 'Handler simpan Kelompok Dai belum tersedia.' };
    }
    const res = await onSaveKelompok(payload);
    if (res.ok) {
      setNewlyCreatedAdmin(null);
      onToast(
        payload.id
          ? `Kelompok Dai "${payload.namaKelompok}" berhasil diperbarui.`
          : `Kelompok Dai "${payload.namaKelompok}" (PJ: ${payload.pjNama}) berhasil ditambahkan.`
      );
    }
    return res;
  };

  const handleConfirmDeleteKelompok = async () => {
    if (!deletingKelompok || !onDeleteKelompok) return;
    setIsDeletingKelompok(true);
    try {
      const targetName = deletingKelompok.namaKelompok;
      const res = await onDeleteKelompok(deletingKelompok.id);
      if (res.ok) {
        onToast(`Kelompok Dai "${targetName}" berhasil dihapus.`);
      } else {
        onToast(res.error || 'Gagal menghapus Kelompok Dai.');
      }
      setDeletingKelompok(null);
    } finally {
      setIsDeletingKelompok(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingAdmin) return;
    setIsDeleting(true);
    try {
      const res = await onDeleteAdmin(deletingAdmin.id);
      if (res.ok) {
        onToast(`Akun Admin ${deletingAdmin.nama} berhasil dihapus.`);
        setDeletingAdmin(null);
      } else {
        onToast(res.error || 'Gagal menghapus Admin.');
      }
    } finally {
      setIsDeleting(false);
    }
  };

  const handleCopyCredentials = async (a: AdminAccount) => {
    const isPjTransfer = a.role === 'pj_transfer';
    const isViewer = a.role === 'admin_viewer';
    const viewerMenuLabels = isViewer
      ? (a.allowedMenus && a.allowedMenus.length > 0 ? a.allowedMenus : DEFAULT_VIEWER_ALLOWED_MENUS)
          .map((k) => VIEWER_CONFIGURABLE_MENUS.find((m) => m.key === k)?.label || k)
          .join(', ')
      : '';
    const roleText = isPjTransfer
      ? 'PJ Transfer Kafalah (Khusus Penyaluran Kafalah)'
      : isViewer
        ? 'Admin Pemantau (Lihat Saja · Unduh CSV/Excel/PDF)'
        : a.gender === 'P'
          ? 'Admin Muslimah (Cakupan Daiyah)'
          : 'Admin (Cakupan Dai)';
    const basePortalUrl =
      typeof window !== 'undefined' && window.location?.origin
        ? `${window.location.origin}${window.location.pathname}`
        : 'https://sapadai.duwd.web.id/';
    const portalUrl = isPjTransfer
      ? `${basePortalUrl.replace(/\/?$/, '')}?portal=pj-transfer`
      : basePortalUrl;
    const text = [
      `Akses Login ${roleText} SAPADAI`,
      `Nama: ${a.nama}`,
      `Nomor WA: ${a.whatsapp}`,
      `Kode Akses: ${a.kodeAkses}`,
      isViewer ? `Menu Akses (Baca Saja): ${viewerMenuLabels}` : '',
      `Alamat Portal: ${portalUrl}`,
    ]
      .filter(Boolean)
      .join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(a.id);
      window.setTimeout(() => setCopiedId(null), 1800);
      onToast(`Info login ${a.nama} disalin ke clipboard.`);
    } catch {
      onToast('Gagal menyalin info login.');
    }
  };

  const handleRefresh = async () => {
    if (!onRefreshAdmins) return;
    setRefreshing(true);
    try {
      await onRefreshAdmins();
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1
            className="text-2xl font-extrabold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            Admin
          </h1>
          <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kelola akun Admin (Ikhwan), Admin Muslimah (Akhwat), dan PJ Transfer Kafalah secara terpisah dari data SDM.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          {onRefreshAdmins && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="btn-secondary text-xs"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
          )}
          <button
            type="button"
            onClick={() => openCreateKelompokForAdmin(null)}
            className="btn-secondary text-xs"
            style={{
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
              backgroundColor: 'var(--accent-soft)',
            }}
          >
            <UsersRound className="h-3.5 w-3.5" />
            Tambah Kelompok Dai
          </button>
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            Tambah Admin
          </button>
        </div>
      </div>

      {/* Quick Banner: Setelah Menambah Admin, tawarkan langsung Tetapkan PJ Dai */}
      {newlyCreatedAdmin && (
        <div
          className="rounded-xl border px-4 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
          style={{
            borderColor: 'var(--accent-primary)',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-start sm:items-center gap-2.5">
            <UserPlus className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <span className="font-bold">Admin {newlyCreatedAdmin.nama} berhasil ditambahkan.</span>{' '}
              <span style={{ color: 'var(--text-secondary)' }}>
                Ingin langsung menetapkannya sebagai Penanggung Jawab (PJ Dai) dan memilih daftar Dai binaannya?
              </span>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => openCreateKelompokForAdmin(newlyCreatedAdmin)}
              className="btn-primary text-xs px-3 py-1.5"
            >
              <UsersRound className="h-3.5 w-3.5" />
              Tetapkan sebagai PJ Dai
            </button>
            <button
              type="button"
              onClick={() => setNewlyCreatedAdmin(null)}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              title="Tutup"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Akun</span>
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(stats.total)}
            </span>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
              ({formatNumberId(stats.aktif)} aktif)
            </span>
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin (Ikhwan)</span>
            <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {formatNumberId(stats.ikhwan)}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin Muslimah</span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {formatNumberId(stats.akhwat)}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin Pemantau</span>
            <Eye className="h-4 w-4 text-sky-600 dark:text-sky-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-sky-600 dark:text-sky-400">
            {formatNumberId(stats.viewer)}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>PJ Transfer Kafalah</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {formatNumberId(stats.pjTransfer)}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Kelompok Dai (PJ)</span>
            <UsersRound className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 flex items-baseline gap-2">
            <span className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {formatNumberId(stats.totalKelompok)}
            </span>
            <span className="text-[11px] font-medium tabular-nums" style={{ color: 'var(--text-muted)' }}>
              ({formatNumberId(stats.totalDaiInKelompok)} Dai)
            </span>
          </div>
        </div>
      </div>

      {/* Mode Switch Tabs: Daftar Admin vs Kelompok Dai (PJ Dai) */}
      <div
        className="inline-flex items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('admins')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
          style={{
            backgroundColor: activeTab === 'admins' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'admins' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          <ShieldCheck className="h-3.5 w-3.5" />
          <span>Daftar Admin ({formatNumberId(admins.length)})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('kelompok')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
          style={{
            backgroundColor: activeTab === 'kelompok' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'kelompok' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          <UsersRound className="h-3.5 w-3.5" />
          <span>Kelompok Dai / PJ Dai ({formatNumberId(kelompokList.length)})</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('keamanan')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors"
          style={{
            backgroundColor: activeTab === 'keamanan' ? 'var(--accent-primary)' : 'transparent',
            color: activeTab === 'keamanan' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          <MonitorSmartphone className="h-3.5 w-3.5" />
          <span>Perangkat &amp; OTP Super Admin</span>
        </button>
      </div>

      {activeTab === 'keamanan' ? (
        <SuperAdminSessionsPanel
          sessionToken={superAdminSessionToken}
          currentSessionId={superAdminSessionId}
          onForceLocalLogout={(reason) => onForceSuperAdminLogout?.(reason)}
          onToast={onToast}
        />
      ) : activeTab === 'admins' ? (
        <>
          {/* Baris Filter Terpadu Daftar Admin */}
          <UnifiedFilterBar
            searchValue={search}
            onSearchChange={setSearch}
            searchPlaceholder="Cari nama admin, nomor WA, atau kode..."
            fields={[
              {
                type: 'segmented',
                id: 'adm-status',
                label: 'Status Akun',
                value: filterStatus,
                defaultValue: 'Aktif',
                placement: 'inline',
                options: [
                  { value: 'Aktif', label: 'Aktif' },
                  { value: 'ALL', label: 'Semua' },
                  { value: 'Nonaktif', label: 'Nonaktif' },
                ],
                onChange: (v) => setFilterStatus(v as 'ALL' | 'Aktif' | 'Nonaktif'),
              },
              {
                type: 'segmented',
                id: 'adm-gender',
                label: 'Kategori Akun',
                value: filterGender,
                defaultValue: 'ALL',
                placement: 'popover',
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'L', label: 'Admin (L)' },
                  { value: 'P', label: 'Admin Muslimah (P)' },
                  { value: 'ADMIN_VIEWER', label: 'Admin Pemantau (Lihat Saja)' },
                  { value: 'PJ_TRANSFER', label: 'PJ Transfer' },
                ],
                onChange: (v) => setFilterGender(v as 'ALL' | 'L' | 'P' | 'PJ_TRANSFER' | 'ADMIN_VIEWER'),
              },
            ]}
            sort={{
              options: [
                { value: 'nama', label: 'Nama Admin' },
                { value: 'status', label: 'Status' },
                { value: 'kodeVerifikator', label: 'Kode Verifikator' },
                { value: 'updatedAt', label: 'Terakhir Diperbarui' },
              ],
              sortKey: adminTable.sortKey,
              sortDir: adminTable.sortDir,
              onChangeKey: (k) =>
                adminTable.setSort(
                  k as 'nama' | 'gender' | 'whatsapp' | 'kodeAkses' | 'kodeVerifikator' | 'status' | 'updatedAt',
                  k === 'updatedAt' ? 'desc' : 'asc'
                ),
              onToggleDir: () => adminTable.toggleSort(adminTable.sortKey),
            }}
            resultCount={filtered.length}
            totalCount={admins.length}
            resultLabel="admin"
            onResetAll={() => {
              setSearch('');
              setFilterGender('ALL');
              setFilterStatus('Aktif');
            }}
          />

      {/* Table */}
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
                <th className="py-3 px-4 font-semibold w-10 text-center">No</th>
                <SortableHeader
                  label="Nama Admin"
                  sortKey="nama"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Jenis Kelamin & Cakupan"
                  sortKey="gender"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Nomor WhatsApp"
                  sortKey="whatsapp"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Kode Akses"
                  sortKey="kodeAkses"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Kode Verifikator"
                  sortKey="kodeVerifikator"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <th className="py-3 px-4 font-semibold">Kelompok PJ Dai</th>
                <SortableHeader
                  label="Status"
                  sortKey="status"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Diperbarui"
                  sortKey="updatedAt"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && adminTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={5} columns={10} />
              ) : (
                <>
                  {adminTable.paginatedItems.map((a, idx) => {
                    const isRevealed = Boolean(revealedIds[a.id]);
                    const ledGroups = kelompokByAdminMap.get(a.id) || [];
                    return (
                      <tr key={a.id} className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]">
                        <td className="py-3.5 px-4 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {adminTable.startIndex + idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <SyariAvatar name={a.nama} gender={a.gender} size="sm" />
                            <div>
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {a.nama}
                              </div>
                              <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {a.id}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {a.role === 'pj_transfer' ? (
                            <>
                              <div className="font-bold text-emerald-700 dark:text-emerald-300">
                                PJ Transfer Kafalah
                              </div>
                              <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                                Khusus Penyaluran Kafalah · Dai &amp; Daiyah
                              </div>
                            </>
                          ) : a.role === 'admin_viewer' ? (
                            <>
                              <div className="font-bold text-sky-700 dark:text-sky-300">
                                Admin Pemantau (Lihat Saja)
                              </div>
                              <div className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                                {a.genderScope === 'L'
                                  ? 'Khusus Dai (L)'
                                  : a.genderScope === 'P'
                                    ? 'Khusus Daiyah (P)'
                                    : 'Dai & Daiyah'}{' '}
                                · {(a.allowedMenus && a.allowedMenus.length > 0 ? a.allowedMenus : DEFAULT_VIEWER_ALLOWED_MENUS).length} menu
                              </div>
                            </>
                          ) : (
                            <>
                              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {a.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                              </div>
                              <div
                                className="text-[11px] font-medium"
                                style={{
                                  color: a.gender === 'P' ? 'var(--accent-secondary)' : 'var(--accent-primary)',
                                }}
                              >
                                {a.gender === 'P' ? 'Admin Muslimah · Lihat Daiyah' : 'Admin · Lihat Dai'}
                              </div>
                            </>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          {a.whatsapp ? (
                            <a
                              href={getWhatsAppUrl(a.whatsapp)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1.5 font-mono-code text-[11px] font-semibold hover:underline"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              <MessageCircle className="h-3.5 w-3.5" />
                              {formatWhatsAppDisplay(a.whatsapp)}
                            </a>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>-</span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            <span className="font-mono-code text-[11px] px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                              {isRevealed ? a.kodeAkses : '••••••••'}
                            </span>
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({ ...prev, [a.id]: !prev[a.id] }))
                              }
                              className="p-1 rounded hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                              title={isRevealed ? 'Sembunyikan kode akses' : 'Lihat kode akses'}
                            >
                              {isRevealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className="font-mono-code text-[11px] font-bold px-2 py-0.5 rounded-md"
                            style={{
                              backgroundColor: 'var(--accent-soft)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            {a.kodeVerifikator || '-'}
                          </span>
                        </td>
                        <td className="py-3.5 px-4">
                          {a.role === 'pj_transfer' ? (
                            <span className="inline-flex items-center rounded-md bg-emerald-500/10 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:text-emerald-300">
                              Khusus Transfer Kafalah
                            </span>
                          ) : a.role === 'admin_viewer' ? (
                            <div className="flex flex-wrap gap-1 max-w-[230px]">
                              {(a.allowedMenus && a.allowedMenus.length > 0
                                ? a.allowedMenus
                                : DEFAULT_VIEWER_ALLOWED_MENUS
                              )
                                .slice(0, 3)
                                .map((mk) => {
                                  const meta = VIEWER_CONFIGURABLE_MENUS.find((m) => m.key === mk);
                                  return (
                                    <span
                                      key={mk}
                                      className="inline-flex items-center rounded-md bg-sky-500/10 border border-sky-500/30 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:text-sky-300"
                                    >
                                      {meta?.label || mk}
                                    </span>
                                  );
                                })}
                              {(a.allowedMenus?.length || 0) > 3 && (
                                <span
                                  className="inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                                >
                                  +{(a.allowedMenus?.length || 0) - 3}
                                </span>
                              )}
                            </div>
                          ) : ledGroups.length > 0 ? (
                            <div className="flex flex-wrap gap-1 max-w-[230px]">
                              {ledGroups.map((g) => (
                                <button
                                  key={g.id}
                                  type="button"
                                  onClick={() => openEditKelompok(g)}
                                  className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold cursor-pointer hover:opacity-85 transition-opacity"
                                  style={{
                                    borderColor: 'var(--accent-primary)',
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent-primary)',
                                  }}
                                  title="Klik untuk kelola anggota kelompok ini"
                                >
                                  <UsersRound className="h-3 w-3 shrink-0" />
                                  <span className="truncate max-w-[130px]">{g.namaKelompok}</span>
                                  <span className="tabular-nums opacity-80">({g.memberIds.length})</span>
                                </button>
                              ))}
                            </div>
                          ) : (
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Belum jadi PJ
                            </span>
                          )}
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap">
                          <span
                            className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                              a.status === 'Aktif'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            }`}
                          >
                            {a.status}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {formatDateId(a.updatedAt || a.createdAt)}
                        </td>
                        <td className="py-3.5 px-4 text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-1.5">
                            {a.role !== 'pj_transfer' && a.role !== 'admin_viewer' && (
                              <button
                                type="button"
                                onClick={() => openCreateKelompokForAdmin(a)}
                                className="btn-secondary text-[11px] px-2.5 py-1.5"
                                style={{
                                  borderColor: 'var(--accent-primary)',
                                  color: 'var(--accent-primary)',
                                  backgroundColor: 'var(--accent-soft)',
                                }}
                                title={
                                  ledGroups.length > 0
                                    ? 'Tambah Kelompok Dai baru untuk PJ ini'
                                    : 'Tetapkan Admin ini sebagai PJ Dai & pilih Dai binaannya'
                                }
                              >
                                <UsersRound className="h-3.5 w-3.5" />
                                {ledGroups.length > 0 ? '+ Kelompok PJ' : 'Tetapkan PJ Dai'}
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => handleCopyCredentials(a)}
                              className="btn-secondary text-[11px] px-2.5 py-1.5"
                              title="Salin info login Admin"
                            >
                              {copiedId === a.id ? (
                                <Check className="h-3.5 w-3.5 text-emerald-600" />
                              ) : (
                                <Copy className="h-3.5 w-3.5" />
                              )}
                              Salin
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditModal(a)}
                              className="btn-secondary text-[11px] px-2.5 py-1.5"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              <Edit3 className="h-3.5 w-3.5" />
                              Ubah
                            </button>
                            <button
                              type="button"
                              onClick={() => setDeletingAdmin(a)}
                              className="btn-secondary text-[11px] px-2.5 py-1.5 text-rose-600 dark:text-rose-400"
                              title="Hapus Admin"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {adminTable.paginatedItems.length === 0 && (
                    <tr>
                      <td colSpan={10} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                        <div className="space-y-2">
                          <p className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            Belum ada akun Admin terdaftar.
                          </p>
                          <p className="text-xs">
                            Klik tombol <strong>Tambah Admin</strong> di kanan atas untuk menambahkan Admin (Laki-laki) atau Admin Muslimah (Perempuan) secara terpisah dari SDM.
                          </p>
                        </div>
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={adminTable.page}
          totalPages={adminTable.totalPages}
          pageSize={adminTable.pageSize}
          totalItems={adminTable.totalItems}
          startIndex={adminTable.startIndex}
          endIndex={adminTable.endIndex}
          onPageChange={adminTable.setPage}
          onPageSizeChange={adminTable.setPageSize}
          itemLabel="admin"
        />
      </div>
        </>
      ) : (
        /* TAB 2: KELOMPOK DAI / PJ DAI */
        <div className="space-y-4">
          <UnifiedFilterBar
            searchValue={searchKelompok}
            onSearchChange={setSearchKelompok}
            searchPlaceholder="Cari nama kelompok, nama PJ, nomor WA, atau nama Dai..."
            trailingSlot={
              <button
                type="button"
                onClick={() => openCreateKelompokForAdmin(null)}
                className="btn-primary !min-h-0 h-9 px-3 text-xs shrink-0 whitespace-nowrap"
              >
                <Plus className="h-3.5 w-3.5" />
                Tambah Kelompok Dai
              </button>
            }
            resultCount={filteredKelompok.length}
            totalCount={kelompokList.length}
            resultLabel="kelompok"
            onResetAll={() => setSearchKelompok('')}
          />

          {filteredKelompok.length === 0 ? (
            <div className="surface-card p-10 text-center space-y-2.5">
              <UsersRound
                className="h-9 w-9 mx-auto opacity-50"
                style={{ color: 'var(--text-muted)' }}
              />
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                {kelompokList.length === 0
                  ? 'Belum ada Kelompok Dai (PJ Dai) yang dibuat'
                  : 'Tidak ada Kelompok Dai yang cocok dengan pencarian'}
              </p>
              <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-secondary)' }}>
                Buat Kelompok Dai untuk menetapkan Admin sebagai PJ Dai dan memilih Dai binaannya. Saat PJ login, data seluruh menu akan otomatis menampilkan Dai kelompoknya terlebih dahulu.
              </p>
              <div className="pt-1">
                <button
                  type="button"
                  onClick={() => openCreateKelompokForAdmin(null)}
                  className="btn-primary text-xs"
                >
                  <Plus className="h-4 w-4" />
                  Buat Kelompok Dai Pertama
                </button>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {filteredKelompok.map((klp) => {
                const memberUsers = (klp.memberIds || [])
                  .map((id) => userByIdMap.get(id.toUpperCase()))
                  .filter((u): u is UserAccount => Boolean(u));
                const previewMembers = memberUsers.slice(0, 6);
                const extraCount = Math.max(0, (klp.memberIds || []).length - previewMembers.length);

                return (
                  <div
                    key={klp.id}
                    className="surface-card p-4 flex flex-col justify-between gap-3.5"
                  >
                    <div className="space-y-2.5">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span
                              className="font-mono-code text-[10px] font-bold px-1.5 py-0.5 rounded"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent-primary)',
                              }}
                            >
                              {klp.id}
                            </span>
                            <span
                              className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-full"
                              style={{
                                backgroundColor: 'var(--bg-surface-muted)',
                                color: 'var(--text-primary)',
                              }}
                            >
                              {formatNumberId(klp.memberIds.length)} Dai
                            </span>
                          </div>
                          <h3
                            className="mt-1.5 text-sm font-extrabold leading-snug break-words"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {klp.namaKelompok}
                          </h3>
                        </div>
                      </div>

                      <div
                        className="rounded-lg border px-3 py-2 text-xs space-y-1"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            PJ Dai
                          </span>
                          <span className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {klp.pjNama}
                          </span>
                        </div>
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            WhatsApp PJ
                          </span>
                          {klp.pjWa ? (
                            <a
                              href={getWhatsAppUrl(klp.pjWa)}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 font-mono-code text-[11px] font-semibold hover:underline"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              <MessageCircle className="h-3 w-3" />
                              {formatWhatsAppDisplay(klp.pjWa)}
                            </a>
                          ) : (
                            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              -
                            </span>
                          )}
                        </div>
                      </div>

                      {/* Preview Anggota */}
                      <div>
                        <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                          Daftar Anggota ({formatNumberId(klp.memberIds.length)}):
                        </div>
                        {previewMembers.length > 0 ? (
                          <div className="flex flex-wrap gap-1">
                            {previewMembers.map((u) => (
                              <span
                                key={u.id}
                                className="inline-flex items-center rounded-md border px-2 py-0.5 text-[10px] font-medium"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                {getCanonicalDaiName(u)}
                              </span>
                            ))}
                            {extraCount > 0 && (
                              <span
                                className="inline-flex items-center rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums"
                                style={{
                                  backgroundColor: 'var(--accent-soft)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                +{formatNumberId(extraCount)} lainnya
                              </span>
                            )}
                          </div>
                        ) : klp.memberIds.length > 0 ? (
                          <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                            {formatNumberId(klp.memberIds.length)} ID Dai terdaftar.
                          </p>
                        ) : (
                          <p className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                            Belum ada Dai dipilih. Klik Kelola Anggota untuk memilih Dai.
                          </p>
                        )}
                      </div>
                    </div>

                    <div
                      className="pt-3 border-t flex items-center justify-between gap-2"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <button
                        type="button"
                        onClick={() => openEditKelompok(klp)}
                        className="btn-secondary text-[11px] px-3 py-1.5 flex-1 justify-center"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        Kelola Anggota &amp; PJ
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingKelompok(klp)}
                        className="btn-secondary text-[11px] px-2.5 py-1.5 text-rose-600 dark:text-rose-400"
                        title="Hapus Kelompok Dai"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* Modal Tambah / Edit Admin */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        title={form.id ? `Ubah Data Admin · ${form.id}` : 'Tambah Admin Baru'}
        subtitle="Akun Admin tersimpan terpisah dari data SDM Dai & Daiyah."
        onSubmit={handleSave}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="btn-secondary text-xs"
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label={form.id ? 'Simpan Perubahan' : 'Simpan Admin'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {formError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-3.5 py-2.5 text-xs font-semibold text-rose-700 dark:text-rose-300">
              {formError}
            </div>
          )}

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nama Lengkap <span className="text-rose-500">*</span>
            </label>
            <input
              type="text"
              required
              value={form.nama}
              onChange={(e) => setForm((f) => ({ ...f, nama: e.target.value }))}
              placeholder="Contoh: Ahmad Fauzan"
              className="input-field text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Nomor WhatsApp (Login) <span className="text-rose-500">*</span>
              </label>
              <input
                type="tel"
                required
                value={form.whatsapp}
                onChange={(e) => setForm((f) => ({ ...f, whatsapp: e.target.value }))}
                placeholder="0812xxxxxxxx / 62812xxxx"
                className="input-field text-xs font-mono-code"
              />
              <WaNumberValidatorInline phone={form.whatsapp} compact />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Kode Akses (Kata Sandi) <span className="text-rose-500">*</span>
              </label>
              <div className="relative flex items-center gap-1.5">
                <div className="relative flex-1">
                  <KeyRound className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                  <input
                    type={showFormCode ? 'text' : 'password'}
                    required
                    value={form.kodeAkses}
                    onChange={(e) => setForm((f) => ({ ...f, kodeAkses: e.target.value }))}
                    placeholder="Masukkan kode akses"
                    className="input-field pl-9 pr-9 text-xs font-mono-code"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormCode((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title={showFormCode ? 'Sembunyikan' : 'Tampilkan'}
                  >
                    {showFormCode ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                  </button>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setForm((f) => ({ ...f, kodeAkses: generateAccessCode() }));
                    setShowFormCode(true);
                  }}
                  className="btn-secondary text-[11px] px-2.5 py-2 shrink-0"
                  title="Buat kode acak 6 digit"
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  Acak
                </button>
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Peran &amp; Cakupan Akses <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    roleVal: 'admin' as const,
                    genderVal: 'L' as const,
                    title: 'Admin (Ikhwan)',
                    desc: 'Kelola & verifikasi data Dai (Laki-laki)',
                  },
                  {
                    roleVal: 'admin_muslimah' as const,
                    genderVal: 'P' as const,
                    title: 'Admin Muslimah',
                    desc: 'Kelola & verifikasi data Daiyah (Perempuan)',
                  },
                  {
                    roleVal: 'admin_viewer' as const,
                    genderVal: form.gender,
                    title: 'Admin Pemantau (Lihat Saja)',
                    desc: 'Hanya baca & unduh CSV/Excel/PDF pada menu terpilih (tanpa bisa edit)',
                  },
                  {
                    roleVal: 'pj_transfer' as const,
                    genderVal: form.gender,
                    title: 'PJ Transfer Kafalah',
                    desc: 'Khusus transfer & impor penyaluran kafalah (Dai & Daiyah)',
                  },
                ] as const
              ).map((opt) => {
                const active = form.role === opt.roleVal;
                return (
                  <button
                    key={opt.roleVal}
                    type="button"
                    onClick={() =>
                      setForm((f) => ({
                        ...f,
                        role: opt.roleVal,
                        gender:
                          opt.roleVal === 'pj_transfer' || opt.roleVal === 'admin_viewer'
                            ? f.gender
                            : opt.genderVal,
                        allowedMenus:
                          opt.roleVal === 'admin_viewer' && f.allowedMenus.length === 0
                            ? [...DEFAULT_VIEWER_ALLOWED_MENUS]
                            : f.allowedMenus,
                      }))
                    }
                    className="text-left rounded-xl border p-3 transition-all cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {opt.title}
                    </div>
                    <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
            {form.role === 'admin_viewer' && (
              <div
                className="mt-2.5 rounded-xl border p-3.5 space-y-3 text-[11px]"
                style={{
                  borderColor: 'rgba(14,165,233,0.35)',
                  backgroundColor: 'rgba(14,165,233,0.06)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <div className="font-bold text-sky-700 dark:text-sky-300">
                      Hak Akses Khusus Admin Pemantau (Hanya Lihat &amp; Unduh)
                    </div>
                    <p className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Akun ini <strong>tidak dapat mengubah, menambah, atau menghapus data</strong> di mana pun, namun tetap bisa memantau dan mengunduh <strong>CSV, Excel, serta PDF</strong>.
                    </p>
                  </div>
                </div>

                {/* Cakupan Data Dai / Daiyah */}
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Cakupan Data:
                  </span>
                  {(
                    [
                      { value: 'ALL' as const, label: 'Semua (Dai & Daiyah)' },
                      { value: 'L' as const, label: 'Khusus Dai (L)' },
                      { value: 'P' as const, label: 'Khusus Daiyah (P)' },
                    ] as const
                  ).map((sc) => {
                    const active = form.genderScope === sc.value;
                    return (
                      <button
                        key={sc.value}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, genderScope: sc.value }))}
                        className="rounded-lg border px-2.5 py-1 font-bold cursor-pointer transition-colors"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {sc.label}
                      </button>
                    );
                  })}
                </div>

                {/* Pilih Menu yang Diizinkan */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Menu yang Dapat Dilihat ({form.allowedMenus.length} dipilih):
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({ ...f, allowedMenus: [...DEFAULT_VIEWER_ALLOWED_MENUS] }))
                        }
                        className="font-semibold underline cursor-pointer text-sky-700 dark:text-sky-300"
                      >
                        Default (Laporan &amp; Kisah Unik)
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setForm((f) => ({
                            ...f,
                            allowedMenus: VIEWER_CONFIGURABLE_MENUS.map((m) => m.key),
                          }))
                        }
                        className="font-semibold underline cursor-pointer"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        Pilih Semua
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-56 overflow-y-auto pr-0.5">
                    {VIEWER_CONFIGURABLE_MENUS.map((menuOpt) => {
                      const checked = form.allowedMenus.includes(menuOpt.key);
                      return (
                        <button
                          key={menuOpt.key}
                          type="button"
                          onClick={() =>
                            setForm((f) => {
                              const exists = f.allowedMenus.includes(menuOpt.key);
                              return {
                                ...f,
                                allowedMenus: exists
                                  ? f.allowedMenus.filter((k) => k !== menuOpt.key)
                                  : [...f.allowedMenus, menuOpt.key],
                              };
                            })
                          }
                          className="text-left rounded-lg border px-2.5 py-2 flex items-start gap-2 cursor-pointer transition-colors"
                          style={{
                            borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          }}
                        >
                          <span
                            className="mt-0.5 inline-flex h-4 w-4 items-center justify-center rounded border shrink-0"
                            style={{
                              borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong, var(--border-subtle))',
                              backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface)',
                              color: '#ffffff',
                            }}
                          >
                            {checked && <Check className="h-3 w-3 stroke-[3]" />}
                          </span>
                          <span className="min-w-0">
                            <span
                              className="block font-bold leading-snug"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {menuOpt.label}
                            </span>
                            <span
                              className="block text-[10px] leading-snug mt-0.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {menuOpt.desc}
                            </span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>
            )}
            {form.role === 'pj_transfer' && (
              <div
                className="mt-2.5 rounded-xl border p-3 space-y-2 text-[11px]"
                style={{
                  borderColor: 'rgba(16,185,129,0.35)',
                  backgroundColor: 'rgba(16,185,129,0.06)',
                }}
              >
                <div className="font-bold text-emerald-700 dark:text-emerald-300">
                  Akses Khusus Penyaluran Kafalah
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>
                  Akun ini hanya dapat membuka menu <strong>Penyaluran Kafalah</strong> (catat transfer per Dai &amp; impor Excel) dan otomatis tersinkron ke menu Kafalah. Bagikan link portal khusus melalui tombol <strong>Salin</strong> setelah tersimpan.
                </p>
                <div className="flex items-center gap-2 pt-0.5">
                  <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Jenis Kelamin Petugas:
                  </span>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, gender: 'L' }))}
                    className="rounded-lg border px-2.5 py-1 font-bold cursor-pointer"
                    style={{
                      borderColor: form.gender === 'L' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: form.gender === 'L' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      color: form.gender === 'L' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    Laki-laki
                  </button>
                  <button
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, gender: 'P' }))}
                    className="rounded-lg border px-2.5 py-1 font-bold cursor-pointer"
                    style={{
                      borderColor: form.gender === 'P' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: form.gender === 'P' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      color: form.gender === 'P' ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    Perempuan
                  </button>
                </div>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            {form.role !== 'admin_viewer' && (
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Kode Verifikator
                </label>
                <input
                  type="text"
                  value={form.kodeVerifikator}
                  onChange={(e) => setForm((f) => ({ ...f, kodeVerifikator: e.target.value }))}
                  placeholder="Otomatis (V-01)"
                  className="input-field text-xs font-mono-code uppercase"
                />
              </div>
            )}

            <div className={form.role === 'admin_viewer' ? 'sm:col-span-2' : ''}>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Email (Opsional)
              </label>
              <input
                type="email"
                value={form.email}
                onChange={(e) => setForm((f) => ({ ...f, email: e.target.value }))}
                placeholder="opsional@email.com"
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Status Akun
              </label>
              <select
                value={form.status}
                onChange={(e) =>
                  setForm((f) => ({ ...f, status: e.target.value as 'Aktif' | 'Nonaktif' }))
                }
                className="input-field text-xs"
              >
                <option value="Aktif">Aktif</option>
                <option value="Nonaktif">Nonaktif</option>
              </select>
            </div>
          </div>

          {form.role !== 'pj_transfer' && form.role !== 'admin_viewer' && waAdminPermissions && onSaveWaAdminPermissions && (
            <div
              className="rounded-xl border p-3 space-y-2.5"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <MessageCircle className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Hak Akses Menu WhatsApp
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Atur tab WhatsApp yang boleh dibuka oleh Admin ini.
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setWaUseCustom(false)}
                    className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      borderColor: !waUseCustom ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: !waUseCustom ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: !waUseCustom ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    Ikuti Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setWaUseCustom(true)}
                    className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                    style={{
                      borderColor: waUseCustom ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: waUseCustom ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: waUseCustom ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    Atur Khusus
                  </button>
                </div>
              </div>

              {waUseCustom ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {WA_ADMIN_FEATURE_META.map((feat) => {
                    const checked = Boolean(waCustomFlags[feat.key]);
                    return (
                      <label
                        key={feat.key}
                        className="flex items-start gap-2 rounded-lg border p-2 cursor-pointer text-[11px]"
                        style={{
                          borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) =>
                            setWaCustomFlags((prev) => ({
                              ...prev,
                              [feat.key]: e.target.checked,
                            }))
                          }
                          className="mt-0.5 rounded accent-emerald-600"
                        />
                        <div className="min-w-0">
                          <div className="font-bold leading-tight" style={{ color: 'var(--text-primary)' }}>
                            {feat.label}
                          </div>
                          <div className="text-[10px] leading-snug mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {feat.description}
                          </div>
                        </div>
                      </label>
                    );
                  })}
                </div>
              ) : (
                <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Mengikuti pengaturan default Admin dari menu <strong>WhatsApp → Hak Akses Admin</strong>.
                </p>
              )}
            </div>
          )}
        </div>
      </AppModal>

      {/* Modal Konfirmasi Hapus Admin */}
      <AppModal
        open={Boolean(deletingAdmin)}
        onClose={() => !isDeleting && setDeletingAdmin(null)}
        maxWidthClass="max-w-md"
        title="Hapus Akun Admin?"
        subtitle={deletingAdmin ? `${deletingAdmin.nama} (${deletingAdmin.id})` : undefined}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeleting}
              onClick={() => setDeletingAdmin(null)}
              className="btn-secondary text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeleting}
              onClick={handleConfirmDelete}
              className="btn-primary text-xs bg-rose-600 hover:bg-rose-700"
              style={{ backgroundColor: '#dc2626', color: '#ffffff' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isDeleting ? 'Menghapus...' : 'Ya, Hapus Admin'}
            </button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Akun <strong>{deletingAdmin?.nama}</strong> tidak akan lagi dapat masuk sebagai{' '}
          <strong>
            {deletingAdmin?.role === 'pj_transfer'
              ? 'PJ Transfer Kafalah'
              : deletingAdmin?.gender === 'P'
                ? 'Admin Muslimah'
                : 'Admin'}
          </strong>
          . Data SDM Dai/Daiyah dan riwayat sebelumnya tetap aman.
        </p>
      </AppModal>

      {/* Modal Tambah / Edit Kelompok Dai (PJ Dai) */}
      <KelompokDaiModal
        open={kelompokModalOpen}
        onClose={() => {
          setKelompokModalOpen(false);
          setEditingKelompok(null);
          setPreselectedAdmin(null);
        }}
        editingKelompok={editingKelompok}
        preselectedAdmin={preselectedAdmin}
        admins={admins}
        allUsers={allUsers}
        kelompokList={kelompokList}
        onSave={handleSaveKelompokInternal}
      />

      {/* Modal Konfirmasi Hapus Kelompok Dai */}
      <AppModal
        open={Boolean(deletingKelompok)}
        onClose={() => !isDeletingKelompok && setDeletingKelompok(null)}
        maxWidthClass="max-w-md"
        title="Hapus Kelompok Dai?"
        subtitle={
          deletingKelompok
            ? `${deletingKelompok.namaKelompok} · PJ ${deletingKelompok.pjNama}`
            : undefined
        }
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeletingKelompok}
              onClick={() => setDeletingKelompok(null)}
              className="btn-secondary text-xs"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeletingKelompok}
              onClick={handleConfirmDeleteKelompok}
              className="btn-primary text-xs bg-rose-600 hover:bg-rose-700"
              style={{ backgroundColor: '#dc2626', color: '#ffffff' }}
            >
              <Trash2 className="h-3.5 w-3.5" />
              {isDeletingKelompok ? 'Menghapus...' : 'Ya, Hapus Kelompok'}
            </button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Kelompok <strong>{deletingKelompok?.namaKelompok}</strong> akan dihapus. Akun Admin PJ dan data SDM Dai/Daiyah tetap aman dan tidak ikut terhapus.
        </p>
      </AppModal>
    </div>
  );
};
