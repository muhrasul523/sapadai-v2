import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  CheckCircle2,
  Clock,
  Eye,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Search,
  Send,
  ShieldCheck,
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
import { SmartLoader } from '../components/SmartLoader';
import { SMOOTH_EASE, SmoothTabPanel } from '../components/SmoothTransition';
import { WilayahPicker } from '../components/WilayahPicker';
import {
  DEFAULT_EMAIL_ALIAS,
  requestPasswordOtpToken,
  verifyPasswordOtpToken,
} from '../services/notificationService';
import {
  wilayahService,
  type WilayahMaster,
  type WilayahSelection,
} from '../services/wilayahService';
import {
  PROFILE_FORM_SCHEMA,
  type NotificationLogEntry,
  type UserAccount,
  type UserRole,
  type WaGatewaySettings,
} from '../types/sapadai';
import {
  formatDateId,
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';
import { StatusText } from './DashboardModule';

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/* ============================================================================
   1. MANAJEMEN AKUN (Ganti Sandi Token 5 Menit WA + Email, Ganti WA 628...)
   ============================================================================ */
interface AccountManagementProps {
  currentUser: UserAccount;
  gateway?: Partial<WaGatewaySettings>;
  onUpdateUser: (updated: UserAccount) => Promise<void>;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onToast: (msg: string) => void;
}

export const AccountManagementView: React.FC<AccountManagementProps> = ({
  currentUser,
  gateway,
  onUpdateUser,
  onNotificationLogged,
  onToast,
}) => {
  const [waInput, setWaInput] = useState(currentUser.whatsapp);
  const [emailInput, setEmailInput] = useState(currentUser.email);
  const [contactSaveState, setContactSaveState] = useState<SaveVisualState>('idle');

  // 5-Minute OTP Token Password Change State
  const [oldPass, setOldPass] = useState('');
  const [newPass, setNewPass] = useState('');
  const [confirmPass, setConfirmPass] = useState('');
  const [otpInput, setOtpInput] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingPass, setVerifyingPass] = useState(false);
  const [otpExpiresAtMs, setOtpExpiresAtMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [sentToAlias, setSentToAlias] = useState(gateway?.emailSenderAlias || DEFAULT_EMAIL_ALIAS);
  const [passError, setPassError] = useState('');
  const [otpStepSeed, setOtpStepSeed] = useState(0);

  useEffect(() => {
    setWaInput(currentUser.whatsapp);
    setEmailInput(currentUser.email);
  }, [currentUser.id, currentUser.whatsapp, currentUser.email]);

  useEffect(() => {
    if (!otpExpiresAtMs) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((otpExpiresAtMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) {
        setPreviewOtp(null);
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [otpExpiresAtMs]);

  const normalizedPreview = normalizeWhatsApp(waInput);
  const senderAlias = gateway?.emailSenderAlias || DEFAULT_EMAIL_ALIAS;

  const handleSaveContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!normalizedPreview || normalizedPreview.length < 10) {
      onToast('Nomor WhatsApp tidak valid. Masukkan minimal 10 digit.');
      return;
    }
    setContactSaveState('saving');
    try {
      await onUpdateUser({
        ...currentUser,
        whatsapp: normalizedPreview,
        email: emailInput.trim(),
      });
      setWaInput(normalizedPreview);
      setContactSaveState('saved');
      window.setTimeout(() => setContactSaveState('idle'), 2000);
      onToast(`Kontak diperbarui (WA: ${normalizedPreview}, Email: ${emailInput.trim()}).`);
    } catch {
      setContactSaveState('idle');
    }
  };

  const handleRequestOtp = async (purpose: 'ganti_sandi' | 'lupa_sandi') => {
    setPassError('');
    setSendingOtp(true);
    setOtpStepSeed((s) => s + 1);
    const res = await requestPasswordOtpToken(
      {
        id: currentUser.id,
        namaLengkap: currentUser.namaLengkap,
        whatsapp: normalizedPreview || currentUser.whatsapp,
        email: emailInput.trim() || currentUser.email,
      },
      purpose,
      gateway
    );
    setSendingOtp(false);
    setOtpExpiresAtMs(res.expiresAtMs);
    setPreviewOtp(res.previewCode || null);
    setSentToAlias(res.senderAlias);
    onNotificationLogged?.(res.logEntry);
    onToast(res.message);
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setPassError('');

    if (!otpExpiresAtMs || remainingSec <= 0) {
      setPassError('Minta kode token 5 menit terlebih dahulu (dikirim ke WhatsApp & Email Anda).');
      return;
    }
    if (otpInput.trim().length !== 6) {
      setPassError('Masukkan 6 digit kode token yang dikirim ke WhatsApp / Email Anda.');
      return;
    }
    if (newPass.length < 8) {
      setPassError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    if (newPass !== confirmPass) {
      setPassError('Konfirmasi kata sandi baru tidak cocok.');
      return;
    }

    setVerifyingPass(true);
    const check = await verifyPasswordOtpToken(currentUser.id, otpInput, newPass);
    if (!check.ok) {
      setVerifyingPass(false);
      setPassError(check.message);
      return;
    }

    await onUpdateUser({
      ...currentUser,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
    });

    setVerifyingPass(false);
    setOldPass('');
    setNewPass('');
    setConfirmPass('');
    setOtpInput('');
    setOtpExpiresAtMs(null);
    setPreviewOtp(null);
    onToast(check.message);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Manajemen Akun
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Kelola keamanan kata sandi dengan verifikasi token 5 menit (terkirim ke WhatsApp &amp; Email resmi{' '}
          <span className="font-mono-code font-semibold">{senderAlias}</span>) serta pembaruan nomor WhatsApp 628.
        </p>
      </div>

      {/* Account Verification & SK Overview */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <SyariAvatar name={currentUser.namaLengkap} gender={currentUser.gender} size="lg" />
          <div>
            <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              {currentUser.namaLengkap}
            </h2>
            <div className="mt-1 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
              <span className="font-mono-code font-semibold" style={{ color: 'var(--accent-primary)' }}>
                {currentUser.id}
              </span>
              <span>·</span>
              <span>SK: {currentUser.nomorSK}</span>
              <span>·</span>
              <span>Penempatan: {currentUser.kabupatenPenempatan}</span>
            </div>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
              <span className="inline-flex items-center gap-1 font-semibold text-emerald-700 dark:text-emerald-400">
                <CheckCircle2 className="h-3.5 w-3.5" />
                {currentUser.akunTerverifikasi ? 'Akun Terverifikasi' : 'Menunggu Verifikasi'}
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span style={{ color: 'var(--text-secondary)' }}>
                Keaktifan: <StatusText status={currentUser.statusKeaktifan} />
              </span>
              <span style={{ color: 'var(--text-muted)' }}>·</span>
              <span style={{ color: 'var(--text-muted)' }}>
                Sandi diubah: {formatDateId(currentUser.passwordUpdatedAt)}
              </span>
            </div>
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {/* Update WhatsApp & Email */}
        <form onSubmit={handleSaveContact} className="surface-card p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Ubah Nomor WhatsApp &amp; Email Notifikasi
            </h3>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Nomor WhatsApp Aktif
            </label>
            <input
              type="text"
              value={waInput}
              onChange={(e) => setWaInput(e.target.value)}
              placeholder="Contoh: 082188901101 atau 6282188901101"
              className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code"
              required
            />
            <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
              Tersimpan ke Google Sheets sebagai teks:{' '}
              <span className="font-mono-code font-bold" style={{ color: 'var(--accent-primary)' }}>
                {normalizedPreview || '-'}
              </span>
            </p>
          </div>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Alamat Email Penerima Notifikasi &amp; Token
            </label>
            <input
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              className="input-field w-full px-3.5 py-2.5 text-sm"
              required
            />
            <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Notifikasi email dikirim atas nama alias{' '}
              <span className="font-mono-code font-semibold">{senderAlias}</span>.
            </p>
          </div>

          <SaveButton
            type="submit"
            state={contactSaveState}
            label="Simpan Perubahan Kontak"
            savingLabel="Menyimpan..."
            savedLabel="Tersimpan!"
          />
        </form>

        {/* Change Password with 5-Minute Dual-Channel Token (WA + Email) */}
        <div className="surface-card p-6 space-y-4">
          <form onSubmit={handleChangePassword} className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Lock className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Ganti Kata Sandi (Token 5 Menit WA &amp; Email)
                </h3>
              </div>
              {remainingSec > 0 && (
                <span
                  className="inline-flex items-center gap-1 text-xs font-bold tabular-nums"
                  style={{ color: remainingSec <= 60 ? 'var(--status-danger)' : 'var(--accent-primary)' }}
                >
                  <Clock className="h-3.5 w-3.5" />
                  <span>Berlaku {formatCountdown(remainingSec)}</span>
                </span>
              )}
            </div>

            {/* Step 1: Request 5-Minute Token */}
            <div className="surface-muted p-3.5 space-y-2.5 text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div style={{ color: 'var(--text-secondary)' }}>
                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                    Langkah 1 · Kirim Token Verifikasi (Berlaku 5 Menit)
                  </div>
                  <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    WA: <span className="font-mono-code">{normalizedPreview}</span> · Email:{' '}
                    <span className="font-mono-code">{emailInput}</span>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={sendingOtp}
                  onClick={() => handleRequestOtp('ganti_sandi')}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{remainingSec > 0 ? 'Kirim Ulang Token' : 'Kirim Token 5 Menit'}</span>
                </button>
              </div>

              {sendingOtp && (
                <div className="pt-1">
                  <SmartLoader
                    userId={currentUser.id}
                    context="otp"
                    stepSeed={otpStepSeed}
                    size="sm"
                    label={`Mengirim token ke WA & Email (${senderAlias})...`}
                  />
                </div>
              )}

              <AnimatePresence>
                {otpExpiresAtMs && remainingSec > 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, y: -4 }}
                    transition={{ duration: 0.22, ease: SMOOTH_EASE }}
                    className="rounded-lg border p-3 space-y-1.5"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--status-success)' }}>
                        <MessageCircle className="h-3.5 w-3.5" />
                        WA Terkirim
                      </span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--status-success)' }}>
                        <Mail className="h-3.5 w-3.5" />
                        Email Terkirim ({sentToAlias})
                      </span>
                    </div>
                    {previewOtp && (
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Pratinjau Kode Simulasi Lokal:{' '}
                        <span
                          className="font-mono-code font-extrabold text-sm tracking-widest"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {previewOtp}
                        </span>{' '}
                        (hangus otomatis dalam {formatCountdown(remainingSec)})
                      </div>
                    )}
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Step 2: Enter Token + New Password */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Kode Token 6 Digit (WA / Email)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={6}
                  value={otpInput}
                  onChange={(e) => setOtpInput(e.target.value.replace(/\D/g, '').slice(0, 6))}
                  placeholder="6 digit token"
                  className="input-field w-full px-3.5 py-2 text-sm font-mono-code tracking-widest"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Kata Sandi Saat Ini (Opsional jika lupa)
                </label>
                <input
                  type="password"
                  value={oldPass}
                  onChange={(e) => setOldPass(e.target.value)}
                  placeholder="Kosongkan jika reset"
                  className="input-field w-full px-3.5 py-2 text-sm"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Kata Sandi Baru
                </label>
                <input
                  type="password"
                  value={newPass}
                  onChange={(e) => setNewPass(e.target.value)}
                  placeholder="Min. 8 karakter"
                  className="input-field w-full px-3.5 py-2 text-sm"
                  required
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Konfirmasi Sandi Baru
                </label>
                <input
                  type="password"
                  value={confirmPass}
                  onChange={(e) => setConfirmPass(e.target.value)}
                  placeholder="Ulangi sandi baru"
                  className="input-field w-full px-3.5 py-2 text-sm"
                  required
                />
              </div>
            </div>

            {passError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{passError}</p>}

            <div className="flex flex-wrap items-center justify-between gap-3">
              <button
                type="submit"
                disabled={verifyingPass}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {verifyingPass ? (
                  <SmartLoader userId={currentUser.id} context="otp" size="sm" label="Memverifikasi token..." />
                ) : (
                  <>
                    <KeyRound className="h-4 w-4" />
                    <span>Verifikasi Token &amp; Perbarui Sandi</span>
                  </>
                )}
              </button>

              <button
                type="button"
                disabled={sendingOtp}
                onClick={() => handleRequestOtp('lupa_sandi')}
                className="text-xs font-semibold hover:underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                Lupa Sandi? Kirim Token Reset
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   2. EDIT PROFIL (Modular Schema Form + Admin Directory Inspector)
   ============================================================================ */
interface ProfileManagementProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  isLoading?: boolean;
  onUpdateUser: (updated: UserAccount) => Promise<void>;
  onToast: (msg: string) => void;
}

type ProfileSortKey = 'namaLengkap' | 'kabupatenPenempatan' | 'whatsapp' | 'statusKeaktifan';

export const ProfileManagementView: React.FC<ProfileManagementProps> = ({
  role,
  currentUser,
  scopedUsers,
  isLoading = false,
  onUpdateUser,
  onToast,
}) => {
  const isAdminRole = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const [activeTab, setActiveTab] = useState<'directory' | 'own'>(isAdminRole ? 'directory' : 'own');
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Aktif' | 'Tidak Aktif'>('ALL');
  const [inspectUser, setInspectUser] = useState<UserAccount | null>(null);
  const [profileSaveState, setProfileSaveState] = useState<SaveVisualState>('idle');

  const toFormRecord = (profil: UserAccount['profil']): Record<string, string | number> => ({
    tempatLahir: profil.tempatLahir,
    tanggalLahir: profil.tanggalLahir,
    nik: profil.nik,
    statusPernikahan: profil.statusPernikahan,
    jumlahTanggungan: profil.jumlahTanggungan,
    pendidikanTerakhir: profil.pendidikanTerakhir,
    almamater: profil.almamater,
    tahunTugasMulai: profil.tahunTugasMulai,
    alamatDomisili: profil.alamatDomisili,
    kompetensiDakwah: profil.kompetensiDakwah,
    kontakDaruratNama: profil.kontakDaruratNama,
    kontakDaruratWa: profil.kontakDaruratWa,
    ...(profil.customFields || {}),
  });

  const [wilayahMaster, setWilayahMaster] = useState<WilayahMaster | null>(null);
  const [domisiliWilayah, setDomisiliWilayah] = useState<WilayahSelection>({
    provId: currentUser.profil.domisiliProvId || '',
    provinsi: currentUser.profil.domisiliProvinsi || '',
    pulau: '',
    kabId: currentUser.profil.domisiliKabId || '',
    kabupaten: currentUser.profil.domisiliKabupaten || '',
    kecId: currentUser.profil.domisiliKecId || '',
    kecamatan: currentUser.profil.domisiliKecamatan || '',
    kelId: currentUser.profil.domisiliKelId || '',
    kelurahan: currentUser.profil.domisiliKelurahan || '',
  });

  useEffect(() => {
    wilayahService
      .loadMaster()
      .then((m) => setWilayahMaster(m))
      .catch(() => {});
  }, []);

  const [formValues, setFormValues] = useState<Record<string, string | number>>(() =>
    toFormRecord(currentUser.profil)
  );

  // Sync when switching role/user
  React.useEffect(() => {
    setFormValues(toFormRecord(currentUser.profil));
    setDomisiliWilayah({
      provId: currentUser.profil.domisiliProvId || '',
      provinsi: currentUser.profil.domisiliProvinsi || '',
      pulau: '',
      kabId: currentUser.profil.domisiliKabId || '',
      kabupaten: currentUser.profil.domisiliKabupaten || '',
      kecId: currentUser.profil.domisiliKecId || '',
      kecamatan: currentUser.profil.domisiliKecamatan || '',
      kelId: currentUser.profil.domisiliKelId || '',
      kelurahan: currentUser.profil.domisiliKelurahan || '',
    });
    setActiveTab(isAdminRole ? 'directory' : 'own');
    setInspectUser(null);
  }, [currentUser.id, currentUser.profil, isAdminRole]);

  const sections = useMemo(() => {
    const names = Array.from(new Set(PROFILE_FORM_SCHEMA.map((f) => f.section)));
    return names.map((name) => ({
      name,
      fields: PROFILE_FORM_SCHEMA.filter((f) => f.section === name),
    }));
  }, []);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedUsers
      .filter((u) => (role === 'super_admin' ? true : u.role === 'dai' || u.role === 'daiyah'))
      .filter((u) => {
        if (genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
        if (statusFilter === 'Aktif' && u.statusKeaktifan !== 'Aktif') return false;
        if (statusFilter === 'Tidak Aktif' && u.statusKeaktifan === 'Aktif') return false;
        if (
          q &&
          !u.namaLengkap.toLowerCase().includes(q) &&
          !u.id.toLowerCase().includes(q) &&
          !u.kabupatenPenempatan.toLowerCase().includes(q) &&
          !u.provinsiPenempatan.toLowerCase().includes(q) &&
          !u.whatsapp.includes(q)
        ) {
          return false;
        }
        return true;
      });
  }, [scopedUsers, search, role, genderFilter, statusFilter]);

  const profileTable = useDataTable<UserAccount, ProfileSortKey>({
    items: filteredDirectory,
    initialSortKey: 'namaLengkap',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (u, key) => {
      switch (key) {
        case 'namaLengkap':
          return u.namaLengkap;
        case 'kabupatenPenempatan':
          return `${u.kabupatenPenempatan} ${u.provinsiPenempatan}`;
        case 'whatsapp':
          return u.whatsapp;
        case 'statusKeaktifan':
          return u.statusKeaktifan;
      }
    },
  });

  const handleSaveOwnProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileSaveState('saving');
    try {
      const updated: UserAccount = {
        ...currentUser,
        profil: {
          ...currentUser.profil,
          tempatLahir: String(formValues.tempatLahir || ''),
          tanggalLahir: String(formValues.tanggalLahir || ''),
          nik: String(formValues.nik || ''),
          statusPernikahan:
            formValues.statusPernikahan === 'Belum Menikah' ? 'Belum Menikah' : 'Menikah',
          jumlahTanggungan: Number(formValues.jumlahTanggungan || 0),
          pendidikanTerakhir: String(formValues.pendidikanTerakhir || ''),
          almamater: String(formValues.almamater || ''),
          tahunTugasMulai: String(formValues.tahunTugasMulai || ''),
          alamatDomisili: String(formValues.alamatDomisili || ''),
          domisiliProvId: domisiliWilayah.provId || undefined,
          domisiliProvinsi: domisiliWilayah.provinsi || undefined,
          domisiliKabId: domisiliWilayah.kabId || undefined,
          domisiliKabupaten: domisiliWilayah.kabupaten || undefined,
          domisiliKecId: domisiliWilayah.kecId || undefined,
          domisiliKecamatan: domisiliWilayah.kecamatan || undefined,
          domisiliKelId: domisiliWilayah.kelId || undefined,
          domisiliKelurahan: domisiliWilayah.kelurahan || undefined,
          kompetensiDakwah: String(formValues.kompetensiDakwah || ''),
          kontakDaruratNama: String(formValues.kontakDaruratNama || ''),
          kontakDaruratWa: normalizeWhatsApp(String(formValues.kontakDaruratWa || '')),
        },
      };
      await onUpdateUser(updated);
      setProfileSaveState('saved');
      window.setTimeout(() => setProfileSaveState('idle'), 2000);
      onToast('Profil & Kode Wilayah domisili berhasil disimpan dan disinkronkan.');
    } catch {
      setProfileSaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            {isAdminRole
              ? role === 'admin_muslimah'
                ? 'Direktori & Profil Daiyah'
                : 'Direktori Profil Dai & Akun Pribadi'
              : 'Edit Profil Saya'}
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            {isAdminRole
              ? 'Tinjau biodata lengkap sesuai cakupan role Anda atau perbarui profil akun pribadi.'
              : 'Lengkapi biodata, riwayat pendidikan, domisili penugasan, dan kontak darurat Anda.'}
          </p>
        </div>

        {isAdminRole && (
          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl border self-start"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setActiveTab('directory')}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: activeTab === 'directory' ? 'var(--bg-surface)' : 'transparent',
                color: 'var(--text-primary)',
              }}
            >
              {role === 'admin_muslimah' ? 'Daftar Profil Daiyah' : 'Daftar Profil Dai/Daiyah'}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('own')}
              className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: activeTab === 'own' ? 'var(--bg-surface)' : 'transparent',
                color: 'var(--text-primary)',
              }}
            >
              Profil Pribadi Saya
            </button>
          </div>
        )}
      </div>

      <SmoothTabPanel tabKey={activeTab}>
      {activeTab === 'directory' && isAdminRole ? (
        <div className="space-y-4">
          <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search
                className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari nama, ID, WA, atau wilayah penempatan..."
                className="input-field w-full pl-10 pr-4 py-2 text-xs"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {role === 'super_admin' && (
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
                      ['L', 'Dai (L)'],
                      ['P', 'Daiyah (P)'],
                    ] as const
                  ).map(([val, label]) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setGenderFilter(val)}
                      className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: genderFilter === val ? 'var(--accent-primary)' : 'transparent',
                        color: genderFilter === val ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {label}
                    </button>
                  ))}
                </div>
              )}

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
                    ['Tidak Aktif', 'Tidak Aktif'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setStatusFilter(val)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: statusFilter === val ? 'var(--accent-primary)' : 'transparent',
                      color: statusFilter === val ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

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
                    <SortableHeader
                      label="Nama & ID"
                      sortKey="namaLengkap"
                      activeKey={profileTable.sortKey}
                      direction={profileTable.sortDir}
                      onToggle={profileTable.toggleSort}
                      className="px-5"
                    />
                    <SortableHeader
                      label="Penempatan & SK"
                      sortKey="kabupatenPenempatan"
                      activeKey={profileTable.sortKey}
                      direction={profileTable.sortDir}
                      onToggle={profileTable.toggleSort}
                    />
                    <SortableHeader
                      label="WhatsApp"
                      sortKey="whatsapp"
                      activeKey={profileTable.sortKey}
                      direction={profileTable.sortDir}
                      onToggle={profileTable.toggleSort}
                    />
                    <SortableHeader
                      label="Keaktifan"
                      sortKey="statusKeaktifan"
                      activeKey={profileTable.sortKey}
                      direction={profileTable.sortDir}
                      onToggle={profileTable.toggleSort}
                    />
                    <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {isLoading || profileTable.isTransitioning ? (
                    <TableSkeletonRows rows={6} columns={5} />
                  ) : (
                    <>
                      {profileTable.paginatedItems.map((u) => (
                        <tr key={u.id}>
                          <td className="py-3.5 px-5">
                            <div className="flex items-center gap-3">
                              <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                              <div>
                                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {u.namaLengkap}
                                </div>
                                <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  {u.id} · {u.gender === 'P' ? 'Daiyah' : 'Dai'}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td className="py-3.5 px-4">
                            <div style={{ color: 'var(--text-primary)' }}>{u.kabupatenPenempatan}</div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              {u.provinsiPenempatan} · {u.nomorSK}
                            </div>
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
                              onClick={() => setInspectUser(u)}
                              className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--accent-primary)',
                              }}
                            >
                              <Eye className="h-3.5 w-3.5" />
                              <span>Detail Profil</span>
                            </button>
                          </td>
                        </tr>
                      ))}
                      {profileTable.totalItems === 0 && (
                        <tr>
                          <td colSpan={5} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada profil ditemukan untuk pencarian atau filter tersebut.
                          </td>
                        </tr>
                      )}
                    </>
                  )}
                </tbody>
              </table>
            </div>
            <TablePagination
              page={profileTable.page}
              totalPages={profileTable.totalPages}
              pageSize={profileTable.pageSize}
              totalItems={profileTable.totalItems}
              startIndex={profileTable.startIndex}
              endIndex={profileTable.endIndex}
              onPageChange={profileTable.setPage}
              onPageSizeChange={profileTable.setPageSize}
              itemLabel="profil"
            />
          </div>
        </div>
      ) : (
        <form onSubmit={handleSaveOwnProfile} className="space-y-5">
          {sections.map((section) => (
            <div key={section.name} className="surface-card p-6">
              <h2 className="text-sm font-bold mb-4" style={{ color: 'var(--text-primary)' }}>
                {section.name}
              </h2>
              {section.name.toLowerCase().includes('domisili') && (
                <div className="mb-4">
                  <div className="text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Wilayah Domisili Resmi (Kode Wilayah Kemendagri)
                  </div>
                  <p className="text-[11px] mb-2.5" style={{ color: 'var(--text-muted)' }}>
                    Pilih Provinsi, Kabupaten/Kota, Kecamatan, hingga Kelurahan/Desa domisili sesuai kode wilayah nasional.
                  </p>
                  <WilayahPicker
                    master={wilayahMaster}
                    mode="full"
                    value={domisiliWilayah}
                    onChange={setDomisiliWilayah}
                  />
                </div>
              )}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {section.fields.map((field) => (
                  <div
                    key={field.key}
                    className={field.type === 'textarea' ? 'md:col-span-2' : ''}
                  >
                    <label
                      className="block text-xs font-semibold mb-1.5"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {field.label}
                      {field.required && <span className="text-red-500 ml-0.5">*</span>}
                    </label>
                    {field.type === 'textarea' ? (
                      <textarea
                        rows={3}
                        value={String(formValues[field.key] ?? '')}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        placeholder={field.placeholder}
                        required={field.required}
                        className="input-field w-full px-3.5 py-2.5 text-sm"
                      />
                    ) : field.type === 'select' && field.options && field.options.length <= 3 ? (
                      <div
                        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {field.options.map((opt) => {
                          const selected =
                            String(formValues[field.key] ?? field.options?.[0] ?? '') === opt;
                          return (
                            <button
                              key={opt}
                              type="button"
                              onClick={() =>
                                setFormValues((prev) => ({ ...prev, [field.key]: opt }))
                              }
                              className="rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer transition-all"
                              style={{
                                backgroundColor: selected ? 'var(--accent-primary)' : 'transparent',
                                color: selected ? '#ffffff' : 'var(--text-secondary)',
                              }}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                    ) : field.type === 'select' ? (
                      <select
                        value={String(formValues[field.key] ?? field.options?.[0] ?? '')}
                        onChange={(e) =>
                          setFormValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                        }
                        className="input-field w-full px-3.5 py-2.5 text-sm"
                      >
                        {field.options?.map((opt) => (
                          <option key={opt} value={opt}>
                            {opt}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <input
                        type={field.type}
                        value={formValues[field.key] ?? ''}
                        onChange={(e) =>
                          setFormValues((prev) => ({
                            ...prev,
                            [field.key]:
                              field.type === 'number' ? Number(e.target.value) : e.target.value,
                          }))
                        }
                        placeholder={field.placeholder}
                        required={field.required}
                        className="input-field w-full px-3.5 py-2.5 text-sm"
                      />
                    )}
                    {field.helperText && (
                      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {field.helperText}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          ))}

          <div className="flex justify-end">
            <SaveButton
              type="submit"
              state={profileSaveState}
              label="Simpan Profil Lengkap"
              savingLabel="Menyimpan Profil..."
              savedLabel="Profil Tersimpan!"
              className="px-6 py-3"
            />
          </div>
        </form>
      )}
      </SmoothTabPanel>

      {/* Detail Inspector Modal for Admin / Admin Muslimah / Super Admin */}
      <AppModal
        open={Boolean(inspectUser)}
        onClose={() => setInspectUser(null)}
        maxWidthClass="max-w-2xl"
        title={inspectUser?.namaLengkap || 'Detail Profil'}
        subtitle={inspectUser ? `${inspectUser.id} · SK ${inspectUser.nomorSK}` : undefined}
        headerLeft={
          inspectUser ? (
            <SyariAvatar name={inspectUser.namaLengkap} gender={inspectUser.gender} size="md" />
          ) : undefined
        }
        footer={
          inspectUser ? (
            <div className="flex items-center justify-between w-full">
              <a
                href={getWhatsAppUrl(inspectUser.whatsapp)}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                <MessageCircle className="h-4 w-4" />
                <span>Hubungi via WhatsApp</span>
              </a>
              <button
                type="button"
                onClick={() => setInspectUser(null)}
                className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          ) : undefined
        }
      >
        {inspectUser && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {[
              ['Wilayah Penempatan', `${inspectUser.kabupatenPenempatan}, ${inspectUser.provinsiPenempatan}`],
              ['Kategori Wilayah', inspectUser.kategoriWilayah],
              ['Status Keaktifan', inspectUser.statusKeaktifan],
              ['WhatsApp', formatWhatsAppDisplay(inspectUser.whatsapp)],
              ['Tempat, Tgl Lahir', `${inspectUser.profil.tempatLahir}, ${formatDateId(inspectUser.profil.tanggalLahir)}`],
              ['NIK', inspectUser.profil.nik],
              ['Pendidikan & Almamater', `${inspectUser.profil.pendidikanTerakhir} · ${inspectUser.profil.almamater}`],
              ['Status & Tanggungan', `${inspectUser.profil.statusPernikahan} (${inspectUser.profil.jumlahTanggungan} tanggungan)`],
              ['Kompetensi Dakwah', inspectUser.profil.kompetensiDakwah],
              ['Kontak Darurat', `${inspectUser.profil.kontakDaruratNama} (${formatWhatsAppDisplay(inspectUser.profil.kontakDaruratWa)})`],
            ].map(([label, value]) => (
              <div key={label} className="surface-muted p-3">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {label}
                </div>
                <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {value || '-'}
                </div>
              </div>
            ))}
            <div className="surface-muted p-3 sm:col-span-2">
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Alamat Domisili Penugasan
              </div>
              <div className="mt-0.5 font-semibold" style={{ color: 'var(--text-primary)' }}>
                {inspectUser.profil.alamatDomisili || '-'}
              </div>
              {(inspectUser.profil.domisiliKelurahan ||
                inspectUser.profil.domisiliKecamatan ||
                inspectUser.profil.domisiliKabupaten ||
                inspectUser.profil.domisiliProvinsi) && (
                <div className="mt-1 text-[11px] font-mono-code" style={{ color: 'var(--accent-primary)' }}>
                  {[
                    inspectUser.profil.domisiliKelurahan,
                    inspectUser.profil.domisiliKecamatan,
                    inspectUser.profil.domisiliKabupaten,
                    inspectUser.profil.domisiliProvinsi,
                  ]
                    .filter(Boolean)
                    .join(', ')}
                  {inspectUser.profil.domisiliKelId ||
                  inspectUser.profil.domisiliKecId ||
                  inspectUser.profil.domisiliKabId
                    ? ` (${inspectUser.profil.domisiliKelId || inspectUser.profil.domisiliKecId || inspectUser.profil.domisiliKabId})`
                    : ''}
                </div>
              )}
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
