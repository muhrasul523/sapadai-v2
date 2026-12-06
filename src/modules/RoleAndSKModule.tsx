import React, { useState } from 'react';
import { Edit3, FileBadge, Plus, ShieldCheck, UserPlus, X } from 'lucide-react';
import { SyariAvatar } from '../components/BrandMark';
import { ROLE_LABELS } from '../components/AppShell';
import type {
  AuthRole,
  GenderCode,
  KeaktifanStatus,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { formatDateId, formatWhatsAppDisplay, normalizeWhatsApp } from '../utils/formatters';
import { StatusText } from './DashboardModule';

interface RoleAndSKModuleProps {
  role: Exclude<UserRole, 'public'>;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  onSaveUser: (user: UserAccount) => Promise<void>;
  onToast: (msg: string) => void;
}

const ALL_AUTH_ROLES: AuthRole[] = ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'];

export const RoleAndSKModule: React.FC<RoleAndSKModuleProps> = ({
  role,
  allUsers,
  scopedUsers,
  onSaveUser,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const [tab, setTab] = useState<'dai_sk' | 'admins'>('dai_sk');
  const [editingSK, setEditingSK] = useState<UserAccount | null>(null);
  const [editingRolesUser, setEditingRolesUser] = useState<UserAccount | null>(null);
  const [selectedRoles, setSelectedRoles] = useState<AuthRole[]>([]);
  const [showRegisterModal, setShowRegisterModal] = useState(false);

  const defaultRegRole: AuthRole = role === 'admin_muslimah' ? 'daiyah' : 'dai';
  const [regRole, setRegRole] = useState<AuthRole>(defaultRegRole);
  const [regExtraRoles, setRegExtraRoles] = useState<AuthRole[]>([]);
  const [regId, setRegId] = useState('');
  const [regName, setRegName] = useState('');
  const [regWa, setRegWa] = useState('');
  const [regEmail, setRegEmail] = useState('');
  const [regProv, setRegProv] = useState('Sulawesi Selatan');
  const [regKab, setRegKab] = useState('');
  const [regSk, setRegSk] = useState('SK-LD/2026/001');
  const [regWilayahCat, setRegWilayahCat] =
    useState<UserAccount['kategoriWilayah']>('Reguler');

  const daiUsers = scopedUsers.filter(
    (u) => u.roles?.includes('dai') || u.roles?.includes('daiyah') || u.role === 'dai' || u.role === 'daiyah'
  );

  const generateNextId = (targetRole: AuthRole) => {
    const prefix =
      targetRole === 'dai'
        ? 'DAI-2026-'
        : targetRole === 'daiyah'
          ? 'DYT-2026-'
          : targetRole === 'admin_muslimah'
            ? 'ADM-M'
            : 'ADM-';
    const num = String(allUsers.length + 1).padStart(3, '0');
    return `${prefix}${num}`;
  };

  const openRegister = (targetRole: AuthRole) => {
    setRegRole(targetRole);
    setRegExtraRoles([targetRole]);
    setRegId(generateNextId(targetRole));
    setRegName('');
    setRegWa('');
    setRegEmail('');
    setRegKab('');
    setShowRegisterModal(true);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const combinedRoles: AuthRole[] = Array.from(new Set([regRole, ...regExtraRoles]));
    const gender: GenderCode =
      regRole === 'daiyah' || regRole === 'admin_muslimah' ? 'P' : 'L';
    const newAccount: UserAccount = {
      id: regId.trim() || generateNextId(regRole),
      namaLengkap: regName.trim(),
      role: regRole,
      roles: combinedRoles,
      gender,
      whatsapp: normalizeWhatsApp(regWa),
      email: regEmail.trim() || `${regId.toLowerCase()}@sapadai.wahdah.or.id`,
      statusKeaktifan: 'Aktif',
      akunTerverifikasi: true,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
      nomorSK: regSk.trim(),
      tanggalSK: new Date().toISOString().slice(0, 10),
      provinsiPenempatan: regProv.trim(),
      kabupatenPenempatan: regKab.trim() || 'Kantor Pusat',
      kategoriWilayah: regWilayahCat,
      profil: {
        tempatLahir: '',
        tanggalLahir: '',
        nik: '',
        statusPernikahan: 'Menikah',
        jumlahTanggungan: 0,
        pendidikanTerakhir: '',
        almamater: '',
        tahunTugasMulai: '2026',
        alamatDomisili: regKab.trim(),
        kompetensiDakwah: '',
        kontakDaruratNama: '',
        kontakDaruratWa: '',
      },
    };
    await onSaveUser(newAccount);
    setShowRegisterModal(false);
    onToast(`Akun ${newAccount.id} (${newAccount.namaLengkap}) berhasil didaftarkan dengan ${combinedRoles.length} peran.`);
  };

  const handleSaveSK = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSK) return;
    await onSaveUser(editingSK);
    setEditingSK(null);
    onToast(`SK Penempatan & status keaktifan ${editingSK.id} berhasil diperbarui.`);
  };

  const openMultiRoleEditor = (u: UserAccount) => {
    setEditingRolesUser(u);
    setSelectedRoles(u.roles?.length ? [...u.roles] : [u.role]);
  };

  const handleSaveMultiRoles = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRolesUser || selectedRoles.length === 0) return;
    const primaryRole = selectedRoles[0];
    await onSaveUser({
      ...editingRolesUser,
      role: primaryRole,
      roles: selectedRoles,
    });
    setEditingRolesUser(null);
    onToast(`Multi-role akun ${editingRolesUser.id} berhasil diperbarui (${selectedRoles.length} peran).`);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Manajemen Role, ID Dai/Daiyah & SK Penempatan
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isSuperAdmin
              ? 'Satu ID dapat memegang beberapa peran sekaligus (misal Admin + Dai) agar mudah berpindah akses tanpa logout.'
              : 'Kelola daftar ID, SK penempatan, dan status keaktifan sesuai cakupan divisi Anda.'}
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isSuperAdmin && tab === 'admins' ? (
            <button
              type="button"
              onClick={() => openRegister('admin')}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Pengelola</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => openRegister(role === 'admin_muslimah' ? 'daiyah' : 'dai')}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <UserPlus className="h-4 w-4" />
              <span>Daftarkan {role === 'admin_muslimah' ? 'Daiyah Baru' : 'Dai / Daiyah'}</span>
            </button>
          )}
        </div>
      </div>

      {/* Tabs */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setTab('dai_sk')}
          className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
          style={{
            backgroundColor: tab === 'dai_sk' ? 'var(--bg-surface)' : 'transparent',
            color: 'var(--text-primary)',
          }}
        >
          <FileBadge className="h-3.5 w-3.5" />
          <span>ID Dai/Daiyah, SK & Keaktifan ({daiUsers.length})</span>
        </button>
        {isSuperAdmin && (
          <button
            type="button"
            onClick={() => setTab('admins')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              backgroundColor: tab === 'admins' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            <span>Hak Akses Multi-Role Semua Akun ({allUsers.length})</span>
          </button>
        )}
      </div>

      {tab === 'dai_sk' ? (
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
                  <th className="py-3 px-5 font-semibold">ID & Nama Dai / Daiyah</th>
                  <th className="py-3 px-4 font-semibold">Nomor & Tgl SK</th>
                  <th className="py-3 px-4 font-semibold">Wilayah Penempatan</th>
                  <th className="py-3 px-4 font-semibold">Keaktifan</th>
                  <th className="py-3 px-5 font-semibold text-right">Atur SK</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {daiUsers.map((u) => (
                  <tr key={u.id}>
                    <td className="py-3.5 px-5">
                      <div className="flex items-center gap-3">
                        <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                        <div>
                          <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {u.namaLengkap}
                          </div>
                          <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {u.id} · {formatWhatsAppDisplay(u.whatsapp)}
                          </div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <div className="font-mono-code font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {u.nomorSK}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Berlaku: {formatDateId(u.tanggalSK)}
                      </div>
                    </td>
                    <td className="py-3.5 px-4">
                      <div style={{ color: 'var(--text-primary)' }}>{u.kabupatenPenempatan}</div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {u.provinsiPenempatan} · {u.kategoriWilayah}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap">
                      <StatusText status={u.statusKeaktifan} />
                    </td>
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => setEditingSK(u)}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>SK & Status</span>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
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
                  <th className="py-3 px-5 font-semibold">Akun & ID</th>
                  <th className="py-3 px-4 font-semibold">Daftar Peran Dimiliki (Multi-Role)</th>
                  <th className="py-3 px-4 font-semibold">WhatsApp</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-5 font-semibold text-right">Atur Multi-Role</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {allUsers.map((u) => {
                  const list = u.roles?.length ? u.roles : [u.role];
                  return (
                    <tr key={u.id}>
                      <td className="py-3.5 px-5">
                        <div className="flex items-center gap-3">
                          <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                          <div>
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {u.namaLengkap}
                            </div>
                            <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {u.id} · {u.email}
                            </div>
                          </div>
                        </div>
                      </td>
                      <td className="py-3.5 px-4">
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {list.map((r) => ROLE_LABELS[r]).join(' · ')}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                        {formatWhatsAppDisplay(u.whatsapp)}
                      </td>
                      <td className="py-3.5 px-4">
                        <StatusText status={u.statusKeaktifan} />
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openMultiRoleEditor(u)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                        >
                          <ShieldCheck className="h-3.5 w-3.5" />
                          <span>Atur Peran</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Multi-Role Editor Modal */}
      {editingRolesUser && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveMultiRoles} className="surface-card w-full max-w-md p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Atur Multi-Role Akun
                </h3>
                <p className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                  {editingRolesUser.id} · {editingRolesUser.namaLengkap}
                </p>
              </div>
              <button type="button" onClick={() => setEditingRolesUser(null)} className="cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <p style={{ color: 'var(--text-secondary)' }}>
              Centang satu atau beberapa peran untuk ID ini. Pengguna dapat langsung berpindah antar peran yang dicentang dari menu atas tanpa logout.
            </p>
            <div className="space-y-2">
              {ALL_AUTH_ROLES.map((r) => {
                const checked = selectedRoles.includes(r);
                return (
                  <label
                    key={r}
                    className="flex items-center justify-between rounded-xl border px-3.5 py-2.5 cursor-pointer"
                    style={{
                      borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    }}
                  >
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {ROLE_LABELS[r]}
                    </span>
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedRoles((prev) =>
                          prev.includes(r)
                            ? prev.length > 1
                              ? prev.filter((x) => x !== r)
                              : prev
                            : [...prev, r]
                        )
                      }
                    />
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingRolesUser(null)}
                className="rounded-lg border px-4 py-2 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button type="submit" className="btn-primary rounded-lg px-5 py-2 font-semibold cursor-pointer">
                Simpan Peran
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Register Modal */}
      {showRegisterModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overflow-y-auto">
          <form onSubmit={handleRegisterSubmit} className="surface-card w-full max-w-lg p-6 my-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                Pendaftaran Akun & ID Baru
              </h3>
              <button type="button" onClick={() => setShowRegisterModal(false)} className="cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Peran Utama</label>
                <select
                  value={regRole}
                  onChange={(e) => {
                    const next = e.target.value as AuthRole;
                    setRegRole(next);
                    setRegExtraRoles([next]);
                    setRegId(generateNextId(next));
                  }}
                  className="input-field w-full px-3 py-2"
                >
                  {role !== 'admin_muslimah' && <option value="dai">Dai Utusan (Ikhwan)</option>}
                  {(isSuperAdmin || role === 'admin_muslimah') && (
                    <option value="daiyah">Daiyah Utusan (Akhwat)</option>
                  )}
                  {isSuperAdmin && <option value="admin">Admin (Lajnah Dai - Ikhwan)</option>}
                  {isSuperAdmin && <option value="admin_muslimah">Admin Muslimah</option>}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>ID Resmi</label>
                <input
                  type="text"
                  required
                  value={regId}
                  onChange={(e) => setRegId(e.target.value)}
                  className="input-field w-full px-3 py-2 font-mono-code"
                />
              </div>

              {isSuperAdmin && (
                <div className="sm:col-span-2 surface-muted p-3">
                  <div className="font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
                    Peran Tambahan (Opsional Multi-Role untuk ID ini)
                  </div>
                  <div className="flex flex-wrap gap-3">
                    {ALL_AUTH_ROLES.map((r) => (
                      <label key={r} className="inline-flex items-center gap-1.5 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={regExtraRoles.includes(r) || regRole === r}
                          disabled={regRole === r}
                          onChange={() =>
                            setRegExtraRoles((prev) =>
                              prev.includes(r) ? prev.filter((x) => x !== r) : [...prev, r]
                            )
                          }
                        />
                        <span>{ROLE_LABELS[r]}</span>
                      </label>
                    ))}
                  </div>
                </div>
              )}

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nama Lengkap & Gelar</label>
                <input
                  type="text"
                  required
                  value={regName}
                  onChange={(e) => setRegName(e.target.value)}
                  placeholder="Contoh: Ust. Abdullah Al-Mubarak, S.Ag"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nomor WhatsApp (otomatis 628...)</label>
                <input
                  type="text"
                  required
                  value={regWa}
                  onChange={(e) => setRegWa(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className="input-field w-full px-3 py-2 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Email</label>
                <input
                  type="email"
                  value={regEmail}
                  onChange={(e) => setRegEmail(e.target.value)}
                  placeholder="nama@dai.wahdah.or.id"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Provinsi Penempatan</label>
                <input
                  type="text"
                  required
                  value={regProv}
                  onChange={(e) => setRegProv(e.target.value)}
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Kabupaten / Kota</label>
                <input
                  type="text"
                  required
                  value={regKab}
                  onChange={(e) => setRegKab(e.target.value)}
                  placeholder="Contoh: Kab. Luwu Timur"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nomor SK Penempatan</label>
                <input
                  type="text"
                  required
                  value={regSk}
                  onChange={(e) => setRegSk(e.target.value)}
                  className="input-field w-full px-3 py-2 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Kategori Wilayah</label>
                <select
                  value={regWilayahCat}
                  onChange={(e) => setRegWilayahCat(e.target.value as UserAccount['kategoriWilayah'])}
                  className="input-field w-full px-3 py-2"
                >
                  <option value="Reguler">Reguler</option>
                  <option value="Khusus">Khusus</option>
                  <option value="3T / Pedalaman">3T / Pedalaman</option>
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShowRegisterModal(false)}
                className="rounded-lg border px-4 py-2 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button type="submit" className="btn-primary rounded-lg px-5 py-2 font-semibold cursor-pointer">
                Daftarkan Akun
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Edit SK & Keaktifan Modal */}
      {editingSK && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs">
          <form onSubmit={handleSaveSK} className="surface-card w-full max-w-lg p-6 space-y-4 text-xs">
            <div className="flex items-center justify-between">
              <div>
                <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  SK Penempatan & Keaktifan
                </h3>
                <p className="font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                  {editingSK.id} · {editingSK.namaLengkap}
                </p>
              </div>
              <button type="button" onClick={() => setEditingSK(null)} className="cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                <X className="h-5 w-5" />
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nomor SK Penempatan</label>
                <input
                  type="text"
                  required
                  value={editingSK.nomorSK}
                  onChange={(e) => setEditingSK({ ...editingSK, nomorSK: e.target.value })}
                  className="input-field w-full px-3 py-2 font-mono-code"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Tanggal Berlaku SK</label>
                <input
                  type="date"
                  required
                  value={editingSK.tanggalSK}
                  onChange={(e) => setEditingSK({ ...editingSK, tanggalSK: e.target.value })}
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Provinsi Penempatan</label>
                <input
                  type="text"
                  required
                  value={editingSK.provinsiPenempatan}
                  onChange={(e) => setEditingSK({ ...editingSK, provinsiPenempatan: e.target.value })}
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Kabupaten / Kota</label>
                <input
                  type="text"
                  required
                  value={editingSK.kabupatenPenempatan}
                  onChange={(e) => setEditingSK({ ...editingSK, kabupatenPenempatan: e.target.value })}
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Kategori Wilayah</label>
                <select
                  value={editingSK.kategoriWilayah}
                  onChange={(e) =>
                    setEditingSK({
                      ...editingSK,
                      kategoriWilayah: e.target.value as UserAccount['kategoriWilayah'],
                    })
                  }
                  className="input-field w-full px-3 py-2"
                >
                  <option value="Reguler">Reguler</option>
                  <option value="Khusus">Khusus</option>
                  <option value="3T / Pedalaman">3T / Pedalaman</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Status Keaktifan</label>
                <select
                  value={editingSK.statusKeaktifan}
                  onChange={(e) =>
                    setEditingSK({
                      ...editingSK,
                      statusKeaktifan: e.target.value as KeaktifanStatus,
                    })
                  }
                  className="input-field w-full px-3 py-2"
                >
                  <option value="Aktif">Aktif</option>
                  <option value="Cuti">Cuti</option>
                  <option value="Mutasi">Mutasi</option>
                  <option value="Nonaktif">Nonaktif</option>
                </select>
              </div>
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Tautan File SK (Google Drive)</label>
                <input
                  type="url"
                  value={editingSK.linkSKDrive || ''}
                  onChange={(e) => setEditingSK({ ...editingSK, linkSKDrive: e.target.value })}
                  placeholder="https://drive.google.com/file/d/..."
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingSK(null)}
                className="rounded-lg border px-4 py-2 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button type="submit" className="btn-primary rounded-lg px-5 py-2 font-semibold cursor-pointer">
                Simpan SK & Keaktifan
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
