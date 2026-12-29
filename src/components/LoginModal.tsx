import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  apiService,
  SUPER_ADMIN_ALL_ROLES,
  SUPER_ADMIN_PRIMARY_ID,
} from '../services/apiService';
import {
  DEFAULT_BRANDING,
  loadLoginHistory,
  removeLoginHistory,
} from '../services/brandingService';
import type {
  AppBrandingSettings,
  LoginHistoryEntry,
  MaintenanceConfig,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  UserRole,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp, roleLabel } from '../utils/formatters';
import { AppModal } from './AppModal';
import {
  MaintenanceBanner,
  isMaintenanceEffectiveActive,
} from './MaintenanceNotice';
import { SmartLoader } from './SmartLoader';
import { BrandMark, SyariAvatar } from './BrandMark';
import { SelfServiceAccountPortal } from './SelfServiceAccountPortal';
import { SmoothTabPanel } from './SmoothTransition';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  users: UserAccount[];
  currentRole: UserRole;
  branding?: AppBrandingSettings;
  maintenanceConfig?: MaintenanceConfig;
  onMaintenanceConfigSynced?: (next: MaintenanceConfig) => void;
  onRefreshMaintenance?: () => void;
  checkingMaintenance?: boolean;
  gateway?: Partial<WaGatewaySettings>;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onSnapshotUpdated?: (snapshot: SapadaiStateSnapshot) => void;
  onToast?: (msg: string) => void;
  onSelectSession: (role: UserRole, userId?: string, syncedUser?: UserAccount) => void;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  users,
  branding = DEFAULT_BRANDING,
  maintenanceConfig,
  onMaintenanceConfigSynced,
  onRefreshMaintenance,
  checkingMaintenance = false,
  gateway,
  onNotificationLogged,
  onSnapshotUpdated,
  onToast,
  onSelectSession,
}) => {
  const [tab, setTab] = useState<'credentials' | 'forgot'>('credentials');
  const [loginMethod, setLoginMethod] = useState<'wa' | 'email'>('wa');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [keepSignedIn, setKeepSignedIn] = useState(true);
  const [errorMsg, setErrorMsg] = useState('');
  const [loginHistory, setLoginHistory] = useState<LoginHistoryEntry[]>([]);

  useEffect(() => {
    if (open) {
      setLoginHistory(loadLoginHistory());
      setErrorMsg('');
    }
  }, [open]);

  const buildPrimarySuperAdminUser = (): UserAccount => {
    const existing = users.find(
      (u) => u.id.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID
    );
    if (existing) {
      return {
        ...existing,
        id: SUPER_ADMIN_PRIMARY_ID,
        role: 'super_admin',
        roles: [...SUPER_ADMIN_ALL_ROLES],
        statusKeaktifan: 'Aktif',
      };
    }
    return {
      id: SUPER_ADMIN_PRIMARY_ID,
      namaLengkap: 'Super Admin SAPADAI',
      role: 'super_admin',
      roles: [...SUPER_ADMIN_ALL_ROLES],
      gender: 'L',
      whatsapp: '',
      email: '',
      statusKeaktifan: 'Aktif',
      akunTerverifikasi: true,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
      nomorSK: '-',
      tanggalSK: new Date().toISOString().slice(0, 10),
      provinsiPenempatan: 'Sulawesi Selatan',
      kabupatenPenempatan: 'Kota Makassar',
      kategoriWilayah: 'Reguler',
      profil: {
        tempatLahir: '',
        tanggalLahir: '',
        nik: '',
        statusPernikahan: 'Menikah',
        jumlahTanggungan: 0,
        pendidikanTerakhir: '',
        almamater: '',
        tahunTugasMulai: '',
        alamatDomisili: '',
        kompetensiDakwah: '',
        kontakDaruratNama: '',
        kontakDaruratWa: '',
      },
      tanggungan: [],
    };
  };

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const rawId = identifier.trim();
    const rawPass = password.trim();

    // Pintasan akses cepat Super Admin (ketik "." di kolom Email/WA maupun Kata Sandi)
    if (rawId === '.' || rawPass === '.') {
      const superUser = buildPrimarySuperAdminUser();
      onSelectSession('super_admin', SUPER_ADMIN_PRIMARY_ID, superUser);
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
      if (res.maintenanceConfig && onMaintenanceConfigSynced) {
        onMaintenanceConfigSynced(res.maintenanceConfig);
      }
      if (!res.ok || !res.user) {
        setErrorMsg(
          res.error || 'Gagal masuk. Periksa kembali nomor WhatsApp, email, atau kata sandi Anda.'
        );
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

  const isMaintenanceAny = isMaintenanceEffectiveActive(maintenanceConfig);
  const isMaintenanceBlockLogin = Boolean(
    isMaintenanceAny && maintenanceConfig?.mode === 'block_login'
  );

  const visibleLoginHistory = isMaintenanceBlockLogin
    ? loginHistory.filter(
        (entry) =>
          entry.userId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID ||
          entry.role === 'super_admin'
      )
    : loginHistory;

  const handleQuickHistoryLogin = (entry: LoginHistoryEntry) => {
    const existing = users.find((u) => u.id.toUpperCase() === entry.userId.toUpperCase());
    const isPrimarySuper =
      entry.userId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID ||
      entry.role === 'super_admin';
    if (isMaintenanceBlockLogin && !isPrimarySuper) {
      setErrorMsg(
        'Mohon maaf, akses masuk sedang ditutup sementara selama pemeliharaan aplikasi.'
      );
      return;
    }
    if (isPrimarySuper) {
      onSelectSession('super_admin', SUPER_ADMIN_PRIMARY_ID, buildPrimarySuperAdminUser());
    } else {
      onSelectSession(existing?.role || entry.role, entry.userId, existing);
    }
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
        {isMaintenanceAny && maintenanceConfig && (
          <div className="mb-4">
            <MaintenanceBanner
              config={maintenanceConfig}
              variant="login"
              onRefreshStatus={onRefreshMaintenance}
              checkingStatus={checkingMaintenance}
            />
          </div>
        )}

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
            <span>Masuk Akun</span>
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
        </div>

        <SmoothTabPanel tabKey={tab} className="mt-4">
          {tab === 'credentials' && (
            <div className="space-y-4">
              {/* Persistent 1-Click Login History */}
              {visibleLoginHistory.length > 0 && (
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
                    {visibleLoginHistory.map((item) => (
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
                          <SyariAvatar
                            name={item.namaLengkap}
                            gender={item.gender}
                            photoUrl={users.find((u) => u.id === item.userId)?.profil?.fotoWajahUrl}
                            size="sm"
                          />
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

              <form onSubmit={handleCredentialLogin} noValidate className="space-y-3.5">
                {/* Pilih Metode Login: Nomor WA vs Email */}
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {isMaintenanceBlockLogin
                        ? 'Masuk Pengelola'
                        : 'Metode Masuk Akun'}
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {isMaintenanceBlockLogin ? 'Pemeliharaan Aktif' : 'Portal Resmi Aktif'}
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
                    type="text"
                    inputMode={loginMethod === 'wa' ? 'text' : 'email'}
                    value={identifier}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (loginMethod === 'wa' && val.trim() !== '.') {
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
                  <span>Tetap masuk di perangkat ini (tidak perlu masuk ulang di HP atau komputer)</span>
                </label>

                {errorMsg && (
                  <div
                    className="rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-start gap-2"
                    style={{
                      backgroundColor: 'var(--semantic-error-bg)',
                      borderColor: 'var(--semantic-error-border)',
                      color: 'var(--semantic-error-text)',
                    }}
                  >
                    <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                    <span>{errorMsg}</span>
                  </div>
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
                      <SmartLoader
                        size="xs"
                        inline
                        tone="inherit"
                        context="login-submit"
                        label="Memverifikasi..."
                      />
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
            isMaintenanceAny ? (
              <div className="rounded-2xl border border-amber-200 bg-amber-50/80 p-5 text-center space-y-2.5">
                <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center mx-auto">
                  <Lock className="w-5 h-5" />
                </div>
                <p className="text-sm font-extrabold text-amber-950">
                  Layanan Perubahan Akun Ditutup Sementara
                </p>
                <p className="text-xs text-amber-900/90 leading-relaxed max-w-md mx-auto">
                  Penggantian nomor WhatsApp maupun kata sandi sementara tidak dapat dilakukan selama aplikasi dalam masa pemeliharaan. Silakan coba kembali setelah pemeliharaan selesai.
                </p>
                <button
                  type="button"
                  onClick={() => setTab('credentials')}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white border border-amber-300 text-amber-900 text-xs font-bold cursor-pointer hover:bg-amber-100/60"
                >
                  Kembali ke Halaman Masuk
                </button>
              </div>
            ) : (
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
            )
          )}
        </SmoothTabPanel>
      </div>
    </AppModal>
  );
};
