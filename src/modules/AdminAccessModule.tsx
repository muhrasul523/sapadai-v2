import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit3,
  Eye,
  EyeOff,
  KeyRound,
  MessageCircle,
  Plus,
  RefreshCw,
  Search,
  Shield,
  ShieldCheck,
  Sparkles,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type { AdminAccount, GenderCode } from '../types/sapadai';
import {
  formatDateId,
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';

interface AdminAccessModuleProps {
  admins: AdminAccount[];
  isLoading?: boolean;
  onRefreshAdmins?: () => Promise<void>;
  onSaveAdmin: (
    payload: Omit<AdminAccount, 'id' | 'role'> & { id?: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteAdmin: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onToast: (msg: string) => void;
}

interface AdminFormState {
  id?: string;
  nama: string;
  whatsapp: string;
  kodeAkses: string;
  gender: GenderCode;
  email: string;
  kodeVerifikator: string;
  status: 'Aktif' | 'Nonaktif';
}

const EMPTY_FORM: AdminFormState = {
  nama: '',
  whatsapp: '',
  kodeAkses: '',
  gender: 'L',
  email: '',
  kodeVerifikator: '',
  status: 'Aktif',
};

function generateAccessCode(): string {
  const digits = Math.floor(100000 + Math.random() * 900000);
  return String(digits);
}

export const AdminAccessModule: React.FC<AdminAccessModuleProps> = ({
  admins,
  isLoading = false,
  onRefreshAdmins,
  onSaveAdmin,
  onDeleteAdmin,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | GenderCode>('ALL');
  const [filterStatus, setFilterStatus] = useState<'ALL' | 'Aktif' | 'Nonaktif'>('ALL');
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

  const stats = useMemo(() => {
    let total = admins.length;
    let ikhwan = 0;
    let akhwat = 0;
    let aktif = 0;
    for (const a of admins) {
      if (a.gender === 'P') akhwat++;
      else ikhwan++;
      if (a.status === 'Aktif') aktif++;
    }
    return { total, ikhwan, akhwat, aktif };
  }, [admins]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return admins.filter((a) => {
      if (filterGender !== 'ALL' && a.gender !== filterGender) return false;
      if (filterStatus !== 'ALL' && a.status !== filterStatus) return false;
      if (!q) return true;
      return (
        a.nama.toLowerCase().includes(q) ||
        a.id.toLowerCase().includes(q) ||
        (a.whatsapp || '').includes(q) ||
        (a.kodeVerifikator || '').toLowerCase().includes(q)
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
    setShowFormCode(true);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const openEditModal = (a: AdminAccount) => {
    setForm({
      id: a.id,
      nama: a.nama,
      whatsapp: a.whatsapp,
      kodeAkses: a.kodeAkses,
      gender: a.gender,
      email: a.email || '',
      kodeVerifikator: a.kodeVerifikator || '',
      status: a.status,
    });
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

    setSaveState('saving');
    try {
      const res = await onSaveAdmin({
        id: form.id,
        nama,
        whatsapp: wa,
        kodeAkses,
        gender: form.gender,
        email: form.email.trim(),
        kodeVerifikator: form.kodeVerifikator.trim().toUpperCase(),
        status: form.status,
      });
      if (!res.ok) {
        setFormError(res.error || 'Gagal menyimpan data Admin.');
        setSaveState('idle');
        return;
      }
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
      }, 380);
      onToast(
        form.id
          ? `Data Admin ${nama} berhasil diperbarui.`
          : `${form.gender === 'P' ? 'Admin Muslimah' : 'Admin'} ${nama} berhasil ditambahkan.`
      );
    } catch {
      setFormError('Terjadi kendala saat menyimpan data Admin.');
      setSaveState('idle');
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
    const roleText = a.gender === 'P' ? 'Admin Muslimah (Cakupan Daiyah)' : 'Admin (Cakupan Dai)';
    const text = [
      `Akses Login ${roleText} SAPADAI`,
      `Nama: ${a.nama}`,
      `Nomor WA: ${a.whatsapp}`,
      `Kode Akses: ${a.kodeAkses}`,
      `Alamat Portal: https://sapadai.duwd.web.id`,
    ].join('\n');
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
            Kelola akun Admin (Ikhwan) dan Admin Muslimah (Akhwat) secara terpisah dari data SDM. Jenis kelamin menentukan cakupan data Dai atau Daiyah.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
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
            onClick={openCreateModal}
            className="btn-primary text-xs"
          >
            <Plus className="h-4 w-4" />
            Tambah Admin
          </button>
        </div>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Total Admin</span>
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.total}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin (Laki-laki · Dai)</span>
            <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.ikhwan}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin Muslimah (Daiyah)</span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {stats.akhwat}
          </div>
        </div>
        <div className="surface-card p-4">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Akun Aktif</span>
            <UserCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
            {stats.aktif}
          </div>
        </div>
      </div>

      {/* Filter & Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(
              [
                ['ALL', 'Semua'],
                ['L', 'Admin (Laki-laki)'],
                ['P', 'Admin Muslimah (Perempuan)'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setFilterGender(val);
                  adminTable.setPage(1);
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: filterGender === val ? 'var(--accent-primary)' : 'transparent',
                  color: filterGender === val ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(
              [
                ['ALL', 'Semua Status'],
                ['Aktif', 'Aktif'],
                ['Nonaktif', 'Nonaktif'],
              ] as const
            ).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => {
                  setFilterStatus(val);
                  adminTable.setPage(1);
                }}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: filterStatus === val ? 'var(--accent-primary)' : 'transparent',
                  color: filterStatus === val ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        <div className="relative w-full lg:w-80">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              adminTable.setPage(1);
            }}
            placeholder="Cari nama, nomor WA, atau kode..."
            className="input-field w-full pl-10 pr-4 py-2 text-xs"
          />
        </div>
      </div>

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
                <TableSkeletonRows rows={5} columns={9} />
              ) : (
                <>
                  {adminTable.paginatedItems.map((a, idx) => {
                    const isRevealed = Boolean(revealedIds[a.id]);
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
                      <td colSpan={9} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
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
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Otomatis dinormalisasi ke 628...
              </p>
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
              Jenis Kelamin (Menentukan Cakupan Akses) <span className="text-rose-500">*</span>
            </label>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(
                [
                  {
                    val: 'L' as const,
                    title: 'Laki-laki (Admin)',
                    desc: 'Hanya melihat & memverifikasi data Dai (Ikhwan)',
                  },
                  {
                    val: 'P' as const,
                    title: 'Perempuan (Admin Muslimah)',
                    desc: 'Hanya melihat & memverifikasi data Daiyah (Akhwat)',
                  },
                ] as const
              ).map((opt) => {
                const active = form.gender === opt.val;
                return (
                  <button
                    key={opt.val}
                    type="button"
                    onClick={() => setForm((f) => ({ ...f, gender: opt.val }))}
                    className="text-left rounded-xl border p-3 transition-all cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {opt.title}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {opt.desc}
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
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

            <div>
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
          <strong>{deletingAdmin?.gender === 'P' ? 'Admin Muslimah' : 'Admin'}</strong>. Data SDM Dai/Daiyah dan riwayat verifikasi sebelumnya tetap aman.
        </p>
      </AppModal>
    </div>
  );
};
