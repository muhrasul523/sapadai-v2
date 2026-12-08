import React, { useMemo, useState } from 'react';
import { CheckCircle2, Edit3, Search, Shield, ShieldCheck, Users } from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { ROLE_LABELS } from '../components/AppShell';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type { AuthRole, GenderCode, UserAccount } from '../types/sapadai';

interface AdminAccessModuleProps {
  allUsers: UserAccount[];
  isLoading?: boolean;
  onSaveUser: (user: UserAccount) => Promise<void>;
  onToast: (msg: string) => void;
}

const ELEVATED_ROLES: { role: AuthRole; label: string; desc: string }[] = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    desc: 'Akses penuh seluruh data Laki-laki & Perempuan, SDM, Penempatan, Pengaturan & Admin.',
  },
  {
    role: 'admin',
    label: 'Admin (Ikhwan)',
    desc: 'Melihat seluruh data Dai (Laki-laki): SDM, Penempatan, Laporan, Kafalah, Tanggungan & Perizinan.',
  },
  {
    role: 'admin_muslimah',
    label: 'Admin Muslimah (Akhwat)',
    desc: 'Melihat seluruh data Daiyah (Perempuan): SDM, Penempatan, Laporan, Kafalah, Tanggungan & Perizinan.',
  },
  {
    role: 'dai',
    label: 'Dai Utusan',
    desc: 'Akses layanan mandiri pribadi Dai.',
  },
  {
    role: 'daiyah',
    label: 'Daiyah Utusan',
    desc: 'Akses layanan mandiri pribadi Daiyah.',
  },
];

export const AdminAccessModule: React.FC<AdminAccessModuleProps> = ({
  allUsers,
  isLoading = false,
  onSaveUser,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [filterScope, setFilterScope] = useState<'pengurus' | 'semua'>('pengurus');
  const [filterGender, setFilterGender] = useState<'ALL' | GenderCode>('ALL');
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<AuthRole[]>([]);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');

  const isAdminAccount = (u: UserAccount) => {
    const roles = u.roles?.length ? u.roles : [u.role];
    return (
      roles.includes('super_admin') ||
      roles.includes('admin') ||
      roles.includes('admin_muslimah')
    );
  };

  const stats = useMemo(() => {
    let superAdmin = 0;
    let admin = 0;
    let adminMuslimah = 0;
    for (const u of allUsers) {
      const roles = u.roles?.length ? u.roles : [u.role];
      if (roles.includes('super_admin')) superAdmin++;
      if (roles.includes('admin')) admin++;
      if (roles.includes('admin_muslimah')) adminMuslimah++;
    }
    return { superAdmin, admin, adminMuslimah };
  }, [allUsers]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (filterScope === 'pengurus' && !isAdminAccount(u)) return false;
      if (filterGender !== 'ALL' && u.gender !== filterGender) return false;
      if (!q) return true;
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.whatsapp || '').includes(q)
      );
    });
  }, [allUsers, filterScope, filterGender, search]);

  const adminTable = useDataTable<UserAccount, 'namaLengkap' | 'gender' | 'roles'>({
    items: filtered,
    initialSortKey: 'namaLengkap',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (u, key) => {
      switch (key) {
        case 'namaLengkap':
          return u.namaLengkap;
        case 'gender':
          return u.gender;
        case 'roles':
          return (u.roles?.length ? u.roles : [u.role]).join(',');
      }
    },
  });

  const openEditor = (u: UserAccount) => {
    setEditingUser(u);
    setSelectedRoles(u.roles?.length ? [...u.roles] : [u.role]);
    setSaveState('idle');
  };

  const toggleRole = (r: AuthRole) => {
    setSelectedRoles((prev) =>
      prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
    );
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    const defaultRole: AuthRole = editingUser.gender === 'P' ? 'daiyah' : 'dai';
    const nextRoles: AuthRole[] = selectedRoles.length > 0 ? selectedRoles : [defaultRole];
    const primaryRole: AuthRole = nextRoles.includes('super_admin')
      ? 'super_admin'
      : nextRoles.includes('admin')
        ? 'admin'
        : nextRoles.includes('admin_muslimah')
          ? 'admin_muslimah'
          : nextRoles[0];

    setSaveState('saving');
    try {
      await onSaveUser({
        ...editingUser,
        role: primaryRole,
        roles: nextRoles,
      });
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setEditingUser(null);
      }, 450);
      onToast(`Hak akses ${editingUser.namaLengkap} berhasil diperbarui.`);
    } catch {
      setSaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Admin &amp; Admin Muslimah
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Atur penetapan Super Admin, Admin (Ikhwan), dan Admin Muslimah (Akhwat) secara terpisah dari menu SDM &amp; Penempatan.
        </p>
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Super Admin</span>
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.superAdmin}
          </div>
        </div>
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin (Ikhwan)</span>
            <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.admin}
          </div>
        </div>
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs" style={{ color: 'var(--text-muted)' }}>Admin Muslimah (Akhwat)</span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {stats.adminMuslimah}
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
            <button
              type="button"
              onClick={() => {
                setFilterScope('pengurus');
                adminTable.setPage(1);
              }}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: filterScope === 'pengurus' ? 'var(--accent-primary)' : 'transparent',
                color: filterScope === 'pengurus' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              Daftar Pengurus &amp; Admin
            </button>
            <button
              type="button"
              onClick={() => {
                setFilterScope('semua');
                adminTable.setPage(1);
              }}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: filterScope === 'semua' ? 'var(--accent-primary)' : 'transparent',
                color: filterScope === 'semua' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              Semua Akun SDM ({allUsers.length})
            </button>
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
                ['ALL', 'Semua JK'],
                ['L', 'Laki-laki'],
                ['P', 'Perempuan'],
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
            placeholder="Cari nama atau ID untuk dijadikan Admin..."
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
                  label="Akun SDM"
                  sortKey="namaLengkap"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Jenis Kelamin"
                  sortKey="gender"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <SortableHeader
                  label="Hak Akses Aktif"
                  sortKey="roles"
                  activeKey={adminTable.sortKey}
                  direction={adminTable.sortDir}
                  onToggle={adminTable.toggleSort}
                />
                <th className="py-3 px-5 font-semibold text-right">Kelola Akses</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && adminTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={5} />
              ) : (
                <>
                  {adminTable.paginatedItems.map((u, idx) => {
                    const roles = u.roles?.length ? u.roles : [u.role];
                    return (
                      <tr key={u.id}>
                        <td className="py-3.5 px-4 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {adminTable.startIndex + idx + 1}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex items-center gap-2.5">
                            <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                            <div>
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {u.namaLengkap}
                              </div>
                              <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {u.id}
                              </div>
                            </div>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                          {u.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                        </td>
                        <td className="py-3.5 px-4">
                          <div className="flex flex-wrap gap-1.5">
                            {roles.map((r) => (
                              <span
                                key={r}
                                className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-semibold"
                                style={{
                                  borderColor:
                                    r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
                                      ? 'var(--accent-primary)'
                                      : 'var(--border-subtle)',
                                  backgroundColor:
                                    r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
                                      ? 'var(--accent-soft)'
                                      : 'transparent',
                                  color:
                                    r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
                                      ? 'var(--accent-primary)'
                                      : 'var(--text-secondary)',
                                }}
                              >
                                {ROLE_LABELS[r]}
                              </span>
                            ))}
                          </div>
                        </td>
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => openEditor(u)}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>Atur Role</span>
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {adminTable.paginatedItems.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada akun yang cocok. Pilih tab &quot;Semua Akun SDM&quot; untuk mengangkat SDM menjadi Admin.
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
          itemLabel="akun"
        />
      </div>

      {/* Role Modal */}
      <AppModal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        maxWidthClass="max-w-lg"
        title={editingUser ? `Hak Akses · ${editingUser.namaLengkap}` : 'Atur Hak Akses'}
        subtitle={editingUser ? `${editingUser.id} · ${editingUser.gender === 'P' ? 'Perempuan' : 'Laki-laki'}` : undefined}
        onSubmit={handleSave}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditingUser(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label="Simpan Hak Akses"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-2.5 text-xs">
          {ELEVATED_ROLES.map((item) => {
            const active = selectedRoles.includes(item.role);
            return (
              <button
                key={item.role}
                type="button"
                onClick={() => toggleRole(item.role)}
                className="w-full text-left rounded-xl border p-3.5 flex items-start justify-between gap-3 transition-all cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                }}
              >
                <div>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {item.label}
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {item.desc}
                  </div>
                </div>
                <CheckCircle2
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{
                    color: active ? 'var(--accent-primary)' : 'var(--border-strong)',
                    opacity: active ? 1 : 0.35,
                  }}
                />
              </button>
            );
          })}
        </div>
      </AppModal>
    </div>
  );
};
