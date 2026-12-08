import React, { useMemo, useState } from 'react';
import { Edit3, MessageCircle, Search, UserPlus, Users } from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { generateSdmId } from '../services/wilayahService';
import type { AuthRole, GenderCode, UserAccount } from '../types/sapadai';
import {
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';
import { StatusText } from './DashboardModule';

interface SdmModuleProps {
  role: AuthRole;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  onSaveSdm: (user: UserAccount, previousId?: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const SdmModule: React.FC<SdmModuleProps> = ({
  role,
  allUsers,
  scopedUsers,
  onSaveSdm,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';

  const [search, setSearch] = useState('');
  const [filterGender, setFilterGender] = useState<'ALL' | GenderCode>('ALL');

  // Modal state (strictly 4 fields: ID, Jenis Kelamin, Nama Lengkap, Nomor WA)
  const [modalOpen, setModalOpen] = useState(false);
  const [editingOriginalId, setEditingOriginalId] = useState<string | undefined>(undefined);
  const [editingBaseUser, setEditingBaseUser] = useState<UserAccount | null>(null);
  const [formId, setFormId] = useState('');
  const [formGender, setFormGender] = useState<GenderCode>('L');
  const [formNama, setFormNama] = useState('');
  const [formWa, setFormWa] = useState('');
  const [idManuallyEdited, setIdManuallyEdited] = useState(false);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [formError, setFormError] = useState('');

  const sdmList = useMemo(() => {
    const base = isSuperAdmin ? allUsers : scopedUsers;
    // Show Dai & Daiyah SDM (plus Super Admin sees everyone in SDM)
    return base.filter((u) => {
      if (isSuperAdmin && filterGender !== 'ALL' && u.gender !== filterGender) return false;
      const q = search.trim().toLowerCase();
      if (!q) return true;
      return (
        u.namaLengkap.toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.whatsapp || '').includes(q)
      );
    });
  }, [allUsers, scopedUsers, isSuperAdmin, filterGender, search]);

  const stats = useMemo(() => {
    const base = isSuperAdmin ? allUsers : scopedUsers;
    const total = base.length;
    const laki = base.filter((u) => u.gender === 'L').length;
    const perempuan = base.filter((u) => u.gender === 'P').length;
    return { total, laki, perempuan };
  }, [allUsers, scopedUsers, isSuperAdmin]);

  const openCreateModal = () => {
    const defaultGender: GenderCode = 'L';
    setEditingOriginalId(undefined);
    setEditingBaseUser(null);
    setFormGender(defaultGender);
    setFormId(generateSdmId(allUsers, defaultGender));
    setFormNama('');
    setFormWa('');
    setIdManuallyEdited(false);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const openEditModal = (user: UserAccount) => {
    setEditingOriginalId(user.id);
    setEditingBaseUser(user);
    setFormId(user.id);
    setFormGender(user.gender);
    setFormNama(user.namaLengkap);
    setFormWa(user.whatsapp || '');
    setIdManuallyEdited(true);
    setFormError('');
    setSaveState('idle');
    setModalOpen(true);
  };

  const handleToggleGender = (nextGender: GenderCode) => {
    setFormGender(nextGender);
    if (!editingOriginalId) {
      if (!idManuallyEdited) {
        setFormId(generateSdmId(allUsers, nextGender));
      } else if (/^(SDI|SDA)/i.test(formId)) {
        const prefix = nextGender === 'P' ? 'SDA' : 'SDI';
        setFormId(prefix + formId.slice(3));
      }
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError('');
    const cleanId = formId.trim().toUpperCase();
    const cleanNama = formNama.trim();
    const cleanWa = normalizeWhatsApp(formWa);

    if (!cleanId) {
      setFormError('ID Dai / Daiyah wajib diisi.');
      return;
    }
    if (!cleanNama) {
      setFormError('Nama lengkap wajib diisi.');
      return;
    }
    if (!cleanWa || cleanWa.length < 10) {
      setFormError('Nomor WhatsApp tidak valid (minimal 10 digit).');
      return;
    }

    const duplicate = allUsers.find(
      (u) => u.id.toLowerCase() === cleanId.toLowerCase() && u.id !== editingOriginalId
    );
    if (duplicate) {
      setFormError(`ID ${cleanId} sudah digunakan oleh ${duplicate.namaLengkap}.`);
      return;
    }

    setSaveState('saving');
    try {
      const autoDaiRole: AuthRole = formGender === 'P' ? 'daiyah' : 'dai';
      let finalPrimaryRole: AuthRole = autoDaiRole;
      let finalRoles: AuthRole[] = [autoDaiRole];

      if (editingBaseUser) {
        // Preserve any admin/super_admin roles assigned from Admin & Muslimah menu
        const existingElevated = (editingBaseUser.roles || [editingBaseUser.role]).filter(
          (r) => r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
        );
        finalRoles = Array.from(new Set([...existingElevated, autoDaiRole]));
        finalPrimaryRole =
          existingElevated.length > 0 ? editingBaseUser.role : autoDaiRole;
      }

      const nextUser: UserAccount = editingBaseUser
        ? {
            ...editingBaseUser,
            id: cleanId,
            namaLengkap: cleanNama,
            whatsapp: cleanWa,
            gender: formGender,
            role: finalPrimaryRole,
            roles: finalRoles,
          }
        : {
            id: cleanId,
            namaLengkap: cleanNama,
            role: autoDaiRole,
            roles: [autoDaiRole],
            gender: formGender,
            whatsapp: cleanWa,
            email: '',
            statusKeaktifan: 'Aktif',
            akunTerverifikasi: true,
            passwordUpdatedAt: new Date().toISOString().slice(0, 10),
            nomorSK: '-',
            tanggalSK: new Date().toISOString().slice(0, 10),
            idPenempatan: '',
            unitPenempatan: '',
            idWilayah: '',
            pulauPenempatan: '',
            provinsiPenempatan: '',
            kabupatenPenempatan: '',
            kecamatanPenempatan: '',
            kelurahanPenempatan: '',
            skPenempatan: '',
            tanggalMutasi: '',
            kategoriWilayah: 'Reguler',
            profil: {
              tempatLahir: '',
              tanggalLahir: '',
              nik: '',
              statusPernikahan: 'Menikah',
              jumlahTanggungan: 0,
              pendidikanTerakhir: '',
              almamater: '',
              tahunTugasMulai: String(new Date().getFullYear()),
              alamatDomisili: '',
              kompetensiDakwah: '',
              kontakDaruratNama: '',
              kontakDaruratWa: '',
            },
            tanggungan: [],
          };

      await onSaveSdm(nextUser, editingOriginalId);
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setModalOpen(false);
      }, 450);
      onToast(
        editingOriginalId
          ? `Data SDM ${cleanNama} (${cleanId}) berhasil diperbarui.`
          : `Akun SDM ${cleanNama} (${cleanId}) berhasil ditambahkan.`
      );
    } catch {
      setSaveState('idle');
      setFormError('Gagal menyimpan data SDM. Silakan coba lagi.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            SDM Dai &amp; Daiyah
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isSuperAdmin
              ? 'Pendaftaran SDM dan pembuatan akun Dai/Daiyah dengan format ID otomatis (SDI / SDA).'
              : role === 'admin_muslimah'
                ? 'Daftar akun SDM Daiyah (Perempuan) — mode lihat saja.'
                : 'Daftar akun SDM Dai (Laki-laki) — mode lihat saja.'}
          </p>
        </div>

        {isSuperAdmin && (
          <button
            type="button"
            onClick={openCreateModal}
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap self-start"
          >
            <UserPlus className="h-4 w-4" />
            <span>Tambah SDM &amp; Akun</span>
          </button>
        )}
      </div>

      {/* Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
              Total SDM Terdaftar
            </span>
            <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.total}
          </div>
        </div>
        <div className="surface-card p-5">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Dai (Laki-laki · SDI)
          </span>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.laki}
          </div>
        </div>
        <div className="surface-card p-5">
          <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
            Daiyah (Perempuan · SDA)
          </span>
          <div className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-secondary)' }}>
            {stats.perempuan}
          </div>
        </div>
      </div>

      {/* Filter Bar (Instant-click gender toggle + Search) */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
        {isSuperAdmin ? (
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border self-start"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(
              [
                ['ALL', 'Semua'],
                ['L', 'Laki-laki (Dai)'],
                ['P', 'Perempuan (Daiyah)'],
              ] as const
            ).map(([val, label]) => {
              const active = filterGender === val;
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setFilterGender(val)}
                  className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap"
                  style={{
                    backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                    color: active ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {label}
                </button>
              );
            })}
          </div>
        ) : (
          <div />
        )}

        <div className="relative w-full md:w-80">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, ID SDI/SDA, atau nomor WA..."
            className="input-field w-full pl-10 pr-4 py-2 text-xs"
          />
        </div>
      </div>

      {/* SDM Table */}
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
                <th className="py-3 px-4 font-semibold w-12 text-center">No</th>
                <th className="py-3 px-4 font-semibold">ID Dai / Daiyah</th>
                <th className="py-3 px-4 font-semibold">Nama Lengkap</th>
                <th className="py-3 px-4 font-semibold">Jenis Kelamin</th>
                <th className="py-3 px-4 font-semibold">Nomor WhatsApp</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                {isSuperAdmin && <th className="py-3 px-5 font-semibold text-right">Aksi</th>}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {sdmList.map((u, idx) => (
                <tr key={u.id} className="hover:bg-black/[0.015] dark:hover:bg-white/[0.02]">
                  <td className="py-3.5 px-4 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {idx + 1}
                  </td>
                  <td className="py-3.5 px-4 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                    {u.id}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {u.namaLengkap}
                      </span>
                    </div>
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                    {u.gender === 'P' ? 'Perempuan (Daiyah)' : 'Laki-laki (Dai)'}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    {u.whatsapp ? (
                      <a
                        href={getWhatsAppUrl(u.whatsapp)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 font-mono-code hover:underline"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        <MessageCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                        <span>{formatWhatsAppDisplay(u.whatsapp)}</span>
                      </a>
                    ) : (
                      <span style={{ color: 'var(--text-muted)' }}>-</span>
                    )}
                  </td>
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <StatusText status={u.statusKeaktifan} />
                  </td>
                  {isSuperAdmin && (
                    <td className="py-3.5 px-5 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => openEditModal(u)}
                        className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                        <span>Edit</span>
                      </button>
                    </td>
                  )}
                </tr>
              ))}
              {sdmList.length === 0 && (
                <tr>
                  <td colSpan={isSuperAdmin ? 7 : 6} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada data SDM yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit SDM Modal — STRICTLY 4 FIELDS ONLY */}
      <AppModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        maxWidthClass="max-w-lg"
        title={editingOriginalId ? 'Edit Data SDM' : 'Tambah SDM & Buat Akun Baru'}
        subtitle="Akun Dai/Daiyah otomatis dibuat sesuai Jenis Kelamin. Pengaturan penempatan dilakukan di menu Penempatan Dai."
        onSubmit={handleSubmit}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label={editingOriginalId ? 'Simpan Perubahan' : 'Buat Akun SDM'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-4 text-xs">
          {/* 1. Jenis Kelamin (Default Laki-laki, Instant-click) */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Jenis Kelamin <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 gap-2">
              {(
                [
                  ['L', 'Laki-laki (Dai · SDI)'],
                  ['P', 'Perempuan (Daiyah · SDA)'],
                ] as const
              ).map(([code, label]) => {
                const active = formGender === code;
                return (
                  <button
                    key={code}
                    type="button"
                    onClick={() => handleToggleGender(code)}
                    className="rounded-xl border px-3.5 py-2.5 text-xs font-bold transition-all cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. ID Dai / Daiyah */}
          <div>
            <div className="flex items-center justify-between mb-1.5">
              <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                ID Dai / Daiyah <span className="text-red-500">*</span>
              </label>
              {!editingOriginalId && (
                <button
                  type="button"
                  onClick={() => {
                    setIdManuallyEdited(false);
                    setFormId(generateSdmId(allUsers, formGender));
                  }}
                  className="text-[11px] font-semibold hover:underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Generate Ulang Otomatis
                </button>
              )}
            </div>
            <input
              type="text"
              value={formId}
              onChange={(e) => {
                setFormId(e.target.value.toUpperCase());
                setIdManuallyEdited(true);
              }}
              placeholder="SDI140402260101"
              className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code font-bold"
              required
            />
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Format baku: <span className="font-mono-code font-semibold">SDI140402YYNNNN</span> (Dai) /{' '}
              <span className="font-mono-code font-semibold">SDA140402YYNNNN</span> (Daiyah). Urutan 4 digit otomatis berlanjut.
            </p>
          </div>

          {/* 3. Nama Lengkap */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nama Lengkap <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formNama}
              onChange={(e) => setFormNama(e.target.value)}
              placeholder={formGender === 'P' ? 'Contoh: Ustadzah Fathimah Az-Zahra' : 'Contoh: Ust. Muhammad Arifuddin'}
              className="input-field w-full px-3.5 py-2.5 text-sm"
              required
            />
          </div>

          {/* 4. Nomor WhatsApp */}
          <div>
            <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nomor WhatsApp <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              value={formWa}
              onChange={(e) => setFormWa(e.target.value)}
              placeholder="0812xxxxxxxx atau 62812xxxxxxxx"
              className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code"
              required
            />
            {formWa && (
              <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Otomatis tersimpan:{' '}
                <span className="font-mono-code font-bold" style={{ color: 'var(--accent-primary)' }}>
                  {normalizeWhatsApp(formWa)}
                </span>
              </p>
            )}
          </div>

          {formError && (
            <p className="text-xs font-semibold text-red-600 dark:text-red-400">{formError}</p>
          )}
        </div>
      </AppModal>
    </div>
  );
};
