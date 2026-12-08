import React, { useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MessageCircle,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import {
  DEFAULT_BRANDING,
  loadLoginHistory,
  removeLoginHistory,
} from '../services/brandingService';
import type {
  AppBrandingSettings,
  LoginHistoryEntry,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  UserRole,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp, roleLabel } from '../utils/formatters';
import { AppModal } from './AppModal';
import { BrandMark, SyariAvatar } from './BrandMark';
import { SelfServiceAccountPortal } from './SelfServiceAccountPortal';
import { SmoothTabPanel } from './SmoothTransition';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  users: UserAccount[];
  currentRole: UserRole;
  branding?: AppBrandingSettings;
  gateway?: Partial<WaGatewaySettings>;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onSnapshotUpdated?: (snapshot: SapadaiStateSnapshot) => void;
  onToast?: (msg: string) => void;
  onSelectSession: (role: UserRole, userId?: string, syncedUser?: UserAccount) => void;
}

const DEMO_ROLES: {
  role: UserRole;
  label: string;
  userId?: string;
  multiNote?: string;
  desc: string;
}[] = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    userId: 'SUP-001',
    multiNote: 'Akses Penuh Laki-laki & Perempuan',
    desc: 'Kendali penuh: SDM, Penempatan Dai, Kelola Akun, Rekening Berkah, Riwayat Aktivitas, Admin & Pengaturan.',
  },
  {
    role: 'admin',
    label: 'Admin (Lajnah Dai - Ikhwan)',
    userId: 'ADM-001',
    multiNote: 'Scope Dai (Laki-laki) — Lihat Data',
    desc: 'Melihat data Dai (Ikhwan): SDM, penempatan, profil, laporan kinerja, kafalah, tanggungan, dan perizinan.',
  },
  {
    role: 'admin_muslimah',
    label: 'Admin Muslimah',
    userId: 'ADM-M01',
    multiNote: 'Scope Daiyah (Perempuan) — Lihat Data',
    desc: 'Melihat data Daiyah (Akhwat): SDM, penempatan, profil, laporan kinerja, kafalah, tanggungan, dan perizinan.',
  },
  {
    role: 'dai',
    label: 'Dai Utusan',
    userId: 'DAI-2024-001',
    desc: 'Layanan mandiri Dai: kelola akun, profil, laporan kinerja, tanggungan kafalah, & perizinan diri sendiri.',
  },
  {
    role: 'daiyah',
    label: 'Daiyah Utusan',
    userId: 'DYT-2024-001',
    desc: 'Layanan mandiri khusus Daiyah: kelola akun, profil, laporan kinerja, tanggungan kafalah, & perizinan.',
  },
  {
    role: 'public',
    label: 'Publik (Tanpa Login)',
    desc: 'Halaman informasi publik, dokumen publik, & narahubung resmi.',
  },
];

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  users,
  currentRole,
  branding = DEFAULT_BRANDING,
  gateway,
  onNotificationLogged,
  onSnapshotUpdated,
  onToast,
  onSelectSession,
}) => {
  const [tab, setTab] = useState<'credentials' | 'role' | 'forgot'>('credentials');
  const [loginMethod, setLoginMethod] = useState<'wa' | 'email'>('wa');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);

  const isLiveGas = apiService.getConfig().mode === 'gas';

  useEffect(() => {
    if (open) {
      setLoginHistory(loadLoginHistory());
      setErrorMsg('');
    }
  }, [open]);

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const rawId = identifier.trim();
    const rawPass = password.trim();

    // Shortcut Super Admin simulasi (hanya jika ketik titik ".")
    if (rawId === '.' || (rawId === '' && rawPass === '.')) {
      const sup = users.find((u) => u.roles?.includes('super_admin') || u.role === 'super_admin');
      onSelectSession('super_admin', sup?.id || 'SUP-001');
      setIdentifier('');
      setPassword('');
      onClose();
      return;
    }

    if (!rawId) {
      setErrorMsg(
        loginMethod === 'wa'
          ? 'Masukkan nomor WhatsApp terdaftar Anda.'
          : 'Masukkan alamat email terdaftar Anda.'
      );
      return;
    }
    if (!rawPass) {
      setErrorMsg('Masukkan kata sandi akun Anda.');
      return;
    }

    setAuthenticating(true);
    try {
      const res = await apiService.loginWithCredentials(loginMethod, rawId, rawPass);
      if (!res.ok || !res.user) {
        setErrorMsg(res.error || 'Login gagal. Periksa kembali kredensial Anda.');
        return;
      }
      onSelectSession(res.user.role, res.user.id, res.user);
      setIdentifier('');
      setPassword('');
      onClose();
    } finally {
      setAuthenticating(false);
    }
  };

  const handleQuickHistoryLogin = (entry: LoginHistoryEntry) => {
    const existing = users.find((u) => u.id === entry.userId);
    const isSuper =
      existing?.role === 'super_admin' ||
      existing?.roles?.includes('super_admin') ||
      entry.role === 'super_admin';
    if (existing && !isSuper && existing.statusKeaktifan !== 'Aktif') {
      setErrorMsg(
        `Akun ${existing.namaLengkap} berstatus "${existing.statusKeaktifan}". Hanya Dai/Daiyah aktif yang dapat login.`
      );
      return;
    }
    onSelectSession(existing?.role || entry.role, entry.userId);
    onClose();
  };

  const handleRemoveHistory = (userId: string) => {
    setLoginHistory(removeLoginHistory(userId));
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-2xl"
      title={`Portal Akses ${branding.appName || 'SAPADAI'}`}
      subtitle="Masuk dengan Nomor WhatsApp / Email, atau kelola akun & lupa kata sandi"
      headerLeft={
        <BrandMark
          size={40}
          logoUrl={branding.logoDataUrl}
          shortLabel={branding.appShortName}
          alt={branding.appName}
        />
      }
    >
      <div>
        {/* Segmented Control */}
        <div
          className="flex items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setTab('credentials')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'credentials' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
            }`}
            style={{
              backgroundColor: tab === 'credentials' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <Lock className="h-3.5 w-3.5" />
            <span>Login Akun</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('forgot')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'forgot' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
            }`}
            style={{
              backgroundColor: tab === 'forgot' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <KeyRound className="h-3.5 w-3.5" />
            <span>Manajemen Akun / Lupa Sandi</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('role')}
            className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
              tab === 'role' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
            }`}
            style={{
              backgroundColor: tab === 'role' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <Users className="h-3.5 w-3.5" />
            <span>Simulasi Role</span>
          </button>
        </div>

        <SmoothTabPanel tabKey={tab} className="mt-4">
          {tab === 'credentials' && (
            <div className="space-y-4">
              {/* Persistent 1-Click Login History */}
              {loginHistory.length > 0 && (
                <div className="surface-muted p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      <History className="h-3.5 w-3.5" />
                      <span>Riwayat Akun di Perangkat Ini (Masuk 1 Klik)</span>
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {loginHistory.map((item) => (
                      <div
                        key={item.userId}
                        className="flex items-center justify-between gap-2 rounded-xl border px-3 py-2 transition-colors hover:border-teal-600/50"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <button
                          type="button"
                          onClick={() => handleQuickHistoryLogin(item)}
                          className="flex items-center gap-2.5 text-left min-w-0 flex-1 cursor-pointer"
                        >
                          <SyariAvatar name={item.namaLengkap} gender={item.gender} size="sm" />
                          <div className="min-w-0">
                            <p
                              className="text-xs font-bold truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.namaLengkap}
                            </p>
                            <p
                              className="text-[10px] font-mono-code truncate"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {item.userId} · {roleLabel(item.role)}
                            </p>
                          </div>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleRemoveHistory(item.userId)}
                          title="Hapus dari riwayat perangkat"
                          className="p-1.5 rounded-lg opacity-55 hover:opacity-100 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <form onSubmit={handleCredentialLogin} className="space-y-3.5">
                {/* Pilih Metode Login: Nomor WA vs Email */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Metode Login (Hanya Dai/Daiyah Aktif)
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {isLiveGas ? 'Terhubung ke Sheet Akun (Live)' : 'Mode Simulasi Lokal'}
                    </span>
                  </div>
                  <div
                    className="grid grid-cols-2 gap-1.5 p-1 rounded-xl border"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('wa');
                        setIdentifier('');
                        setErrorMsg('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer"
                      style={{
                        backgroundColor:
                          loginMethod === 'wa' ? 'var(--bg-surface)' : 'transparent',
                        color:
                          loginMethod === 'wa'
                            ? 'var(--accent-primary)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      <MessageCircle className="h-3.5 w-3.5" />
                      <span>Nomor WhatsApp</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setLoginMethod('email');
                        setIdentifier('');
                        setErrorMsg('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-all cursor-pointer"
                      style={{
                        backgroundColor:
                          loginMethod === 'email' ? 'var(--bg-surface)' : 'transparent',
                        color:
                          loginMethod === 'email'
                            ? 'var(--accent-primary)'
                            : 'var(--text-secondary)',
                      }}
                    >
                      <Mail className="h-3.5 w-3.5" />
                      <span>Email Terdaftar</span>
                    </button>
                  </div>
                </div>

                <div>
                  <label
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {loginMethod === 'wa'
                      ? 'Nomor WhatsApp (otomatis format 628...)'
                      : 'Alamat Email Aktif'}
                  </label>
                  <input
                    type={loginMethod === 'email' ? 'email' : 'text'}
                    inputMode={loginMethod === 'wa' ? 'numeric' : 'email'}
                    value={identifier}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (loginMethod === 'wa' && val !== '.') {
                        setIdentifier(val.replace(/[^\d+]/g, ''));
                      } else {
                        setIdentifier(val);
                      }
                    }}
                    onBlur={() => {
                      if (loginMethod === 'wa' && identifier.trim() && identifier.trim() !== '.') {
                        setIdentifier(normalizeWhatsApp(identifier));
                      }
                    }}
                    placeholder={
                      loginMethod === 'wa'
                        ? 'Contoh: 081234567890 atau 62812...'
                        : 'Contoh: nama@gmail.com'
                    }
                    className={`input-field w-full px-3.5 py-2.5 text-sm ${
                      loginMethod === 'wa' ? 'font-mono-code tabular-nums' : ''
                    }`}
                    required
                  />
                </div>

                <div>
                  <label
                    className="block text-xs font-semibold mb-1.5"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    Kata Sandi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? 'text' : 'password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Masukkan kata sandi akun Anda"
                      className="input-field w-full pl-3.5 pr-10 py-2.5 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((prev) => !prev)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
                      style={{ color: 'var(--text-secondary)' }}
                      aria-label={showPassword ? 'Sembunyikan sandi' : 'Lihat sandi'}
                    >
                      {showPassword ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                    </button>
                  </div>
                </div>

                {!isLiveGas && (
                  <div className="surface-muted p-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Mode Simulasi: akses cepat <strong>Super Admin</strong> tersedia di samping.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        const sup = users.find(
                          (u) => u.roles?.includes('super_admin') || u.role === 'super_admin'
                        );
                        onSelectSession('super_admin', sup?.id || 'SUP-001');
                        onClose();
                      }}
                      className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      Masuk Super Admin
                    </button>
                  </div>
                )}

                <label
                  className="inline-flex items-center gap-2 text-xs cursor-pointer select-none"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  <input
                    type="checkbox"
                    checked={keepSignedIn}
                    onChange={(e) => setKeepSignedIn(e.target.checked)}
                    className="rounded border-slate-300 accent-teal-700"
                  />
                  <CheckCircle2 className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                  <span>Tetap masuk di perangkat ini (tidak perlu login ulang di HP/PWA)</span>
                </label>

                {errorMsg && (
                  <p className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
                )}

                <div className="flex items-center justify-between pt-1">
                  <button
                    type="button"
                    onClick={() => setTab('forgot')}
                    className="text-xs font-semibold hover:underline cursor-pointer"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    Lupa sandi / Ganti WA / Cek Akun?
                  </button>
                  <button
                    type="submit"
                    disabled={authenticating}
                    className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    {authenticating ? (
                      <>
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span>Memverifikasi...</span>
                      </>
                    ) : (
                      <>
                        <UserCheck className="h-4 w-4" />
                        <span>Masuk</span>
                      </>
                    )}
                  </button>
                </div>
              </form>
            </div>
          )}

          {tab === 'forgot' && (
            <SelfServiceAccountPortal
              allUsers={users}
              initialTab="ganti_sandi"
              compact
              gateway={gateway}
              onSnapshotUpdated={onSnapshotUpdated}
              onNotificationLogged={onNotificationLogged}
              onToast={onToast}
              onBackToLogin={() => setTab('credentials')}
            />
          )}

          {tab === 'role' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {DEMO_ROLES.map((item) => {
                const isCurrent = currentRole === item.role;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => {
                      const targetRole = item.role;
                      const matched =
                        targetRole !== 'public'
                          ? users.find((u) => u.role === targetRole || u.roles?.includes(targetRole))
                          : undefined;
                      onSelectSession(targetRole, matched?.id || item.userId);
                      onClose();
                    }}
                    className="text-left rounded-xl border p-3.5 transition-all cursor-pointer hover:border-teal-600/60"
                    style={{
                      borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {item.label}
                      </span>
                      {isCurrent ? (
                        <span
                          className="text-[11px] font-semibold"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          Aktif
                        </span>
                      ) : (
                        <ArrowRight className="h-3.5 w-3.5 opacity-60" style={{ color: 'var(--text-muted)' }} />
                      )}
                    </div>
                    {item.multiNote && (
                      <p className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                        {item.multiNote}
                      </p>
                    )}
                    <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>
          )}
        </SmoothTabPanel>
      </div>
    </AppModal>
  );
};
