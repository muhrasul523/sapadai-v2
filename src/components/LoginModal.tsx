import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  History,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Trash2,
  UserCheck,
} from 'lucide-react';
import {
  apiService,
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

export interface LoginSessionMeta {
  superAdminSessionToken?: string;
  superAdminSessionId?: string;
  keepSignedIn?: boolean;
}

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
  onSelectSession: (
    role: UserRole,
    userId?: string,
    syncedUser?: UserAccount,
    sessionMeta?: LoginSessionMeta
  ) => void;
}

interface PendingOtpChallenge {
  challengeId: string;
  maskedWa: string;
  expiresAtMs: number;
  deviceName: string;
  waSent: boolean;
}

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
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

  // 2FA OTP Super Admin states
  const [otpChallenge, setOtpChallenge] = useState<PendingOtpChallenge | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [otpRemainingSec, setOtpRemainingSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);
  const [otpInfoMsg, setOtpInfoMsg] = useState('');
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setLoginHistory(loadLoginHistory());
      setErrorMsg('');
      setOtpInfoMsg('');
    } else {
      setOtpChallenge(null);
      setOtpCode('');
      setOtpInfoMsg('');
      setResendCooldownSec(0);
    }
  }, [open]);

  useEffect(() => {
    if (!otpChallenge) {
      setOtpRemainingSec(0);
      return;
    }
    const updateTick = () => {
      const rem = Math.max(0, Math.ceil((otpChallenge.expiresAtMs - Date.now()) / 1000));
      setOtpRemainingSec(rem);
    };
    updateTick();
    const timer = window.setInterval(updateTick, 1000);
    return () => window.clearInterval(timer);
  }, [otpChallenge]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const timer = window.setInterval(() => {
      setResendCooldownSec((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, [resendCooldownSec]);

  useEffect(() => {
    if (otpChallenge && otpInputRef.current) {
      window.setTimeout(() => otpInputRef.current?.focus(), 80);
    }
  }, [otpChallenge]);

  const handleCredentialLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    setOtpInfoMsg('');
    const rawId = identifier.trim();
    const rawPass = password.trim();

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

      // Alur 2FA OTP Khusus Super Admin
      if (res.ok && res.requiresOtp && res.challengeId) {
        setOtpChallenge({
          challengeId: res.challengeId,
          maskedWa: res.maskedWa || '62853••••0658',
          expiresAtMs: res.expiresAtMs || Date.now() + (res.ttlSeconds || 300) * 1000,
          deviceName: res.deviceName || apiService.collectClientDeviceInfo().deviceName,
          waSent: res.waSent !== false,
        });
        setOtpCode('');
        setResendCooldownSec(30);
        setOtpInfoMsg(
          `Kode OTP 6 digit telah dikirim ke WhatsApp Super Admin (${res.maskedWa || '62853••••0658'}).`
        );
        return;
      }

      if (!res.ok || !res.user) {
        setErrorMsg(
          res.error || 'Gagal masuk. Periksa kembali nomor WhatsApp, email, atau kata sandi Anda.'
        );
        return;
      }

      // Tolak jika server lama meloloskan Super Admin tanpa verifikasi OTP & token sesi
      const isSuperAdminResponse =
        res.user.role === 'super_admin' ||
        res.user.id.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
      if (isSuperAdminResponse && !res.sessionToken) {
        setErrorMsg(
          'Keamanan OTP Super Admin wajib aktif. Silakan deploy versi terbaru backend Google Apps Script terlebih dahulu.'
        );
        return;
      }

      onSelectSession(res.user.role, res.user.id, res.user, {
        superAdminSessionToken: res.sessionToken,
        superAdminSessionId: res.sessionId,
        keepSignedIn,
      });
      setIdentifier('');
      setPassword('');
      onClose();
    } finally {
      setAuthenticating(false);
    }
  };

  const handleVerifySuperAdminOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setErrorMsg('');
    setOtpInfoMsg('');

    const cleanOtp = otpCode.replace(/\D+/g, '').trim();
    if (cleanOtp.length !== 6) {
      setErrorMsg('Masukkan 6 digit angka kode OTP yang dikirim ke WhatsApp.');
      return;
    }
    if (otpRemainingSec <= 0) {
      setErrorMsg('Kode OTP sudah kedaluwarsa. Klik "Kirim Ulang OTP" untuk mendapatkan kode baru.');
      return;
    }

    setVerifyingOtp(true);
    try {
      const res = await apiService.verifySuperAdminLoginOtp(otpChallenge.challengeId, cleanOtp);
      if (!res.ok || !res.user || !res.sessionToken) {
        setErrorMsg(res.error || 'Kode OTP tidak valid. Periksa kembali pesan WhatsApp Anda.');
        return;
      }

      onSelectSession('super_admin', res.user.id, res.user, {
        superAdminSessionToken: res.sessionToken,
        superAdminSessionId: res.sessionId,
        keepSignedIn,
      });
      setOtpChallenge(null);
      setOtpCode('');
      setIdentifier('');
      setPassword('');
      onToast?.('Berhasil masuk sebagai Super Admin dengan verifikasi OTP WhatsApp.');
      onClose();
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge || resendCooldownSec > 0 || resendingOtp) return;
    setErrorMsg('');
    setOtpInfoMsg('');
    setResendingOtp(true);
    try {
      const res = await apiService.resendSuperAdminLoginOtp(otpChallenge.challengeId);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mengirim ulang kode OTP.');
        return;
      }
      setOtpChallenge((prev) =>
        prev
          ? {
              ...prev,
              maskedWa: res.maskedWa || prev.maskedWa,
              expiresAtMs: res.expiresAtMs || Date.now() + (res.ttlSeconds || 300) * 1000,
              waSent: true,
            }
          : null
      );
      setOtpCode('');
      setResendCooldownSec(30);
      setOtpInfoMsg(`Kode OTP baru telah dikirim ulang ke WhatsApp ${res.maskedWa || otpChallenge.maskedWa}.`);
    } finally {
      setResendingOtp(false);
    }
  };

  const isMaintenanceAny = isMaintenanceEffectiveActive(maintenanceConfig);
  const isMaintenanceBlockLogin = Boolean(
    isMaintenanceAny && maintenanceConfig?.mode === 'block_login'
  );

  // Akun Super Admin TIDAK PERNAH ditampilkan di riwayat 1-klik perangkat
  const visibleLoginHistory = isMaintenanceBlockLogin
    ? []
    : loginHistory.filter(
        (entry) =>
          entry.role !== 'super_admin' &&
          entry.userId.trim().toUpperCase() !== SUPER_ADMIN_PRIMARY_ID
      );

  const handleQuickHistoryLogin = (entry: LoginHistoryEntry) => {
    const isPrimarySuper =
      entry.userId.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID ||
      entry.role === 'super_admin';
    if (isPrimarySuper) {
      // Hapus otomatis jika ada sisa data lama — Super Admin wajib sandi + OTP WA
      setLoginHistory(removeLoginHistory(entry.userId));
      setErrorMsg('Akun Super Admin wajib masuk menggunakan Kata Sandi dan kode OTP WhatsApp.');
      return;
    }
    if (isMaintenanceBlockLogin) {
      setErrorMsg(
        'Mohon maaf, akses masuk sedang ditutup sementara selama pemeliharaan aplikasi.'
      );
      return;
    }
    const existing = users.find((u) => u.id.toUpperCase() === entry.userId.toUpperCase());
    onSelectSession(existing?.role || entry.role, entry.userId, existing, { keepSignedIn: true });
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
      title={otpChallenge ? 'Verifikasi OTP Super Admin' : `Portal Akses ${branding.appName || 'SAPADAI'}`}
      subtitle={
        otpChallenge
          ? 'Keamanan ganda aktif: masukkan 6 digit OTP yang dikirim ke WhatsApp resmi'
          : 'Masuk dengan Nomor WhatsApp / Email, atau kelola akun & lupa kata sandi'
      }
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
        {isMaintenanceAny && maintenanceConfig && !otpChallenge && (
          <div className="mb-4">
            <MaintenanceBanner
              config={maintenanceConfig}
              variant="login"
              onRefreshStatus={onRefreshMaintenance}
              checkingStatus={checkingMaintenance}
            />
          </div>
        )}

        {otpChallenge ? (
          <form onSubmit={handleVerifySuperAdminOtp} noValidate className="space-y-4">
            <div
              className="rounded-2xl border p-4 space-y-2.5"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--accent-primary)',
              }}
            >
              <div className="flex items-start gap-3">
                <div
                  className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                  style={{
                    backgroundColor: 'var(--accent-primary)',
                    color: '#ffffff',
                  }}
                >
                  <ShieldCheck className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1 space-y-1">
                  <p className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Autentikasi 2 Langkah Khusus Super Admin
                  </p>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Kode OTP 6 digit dikirim via WhatsApp ke nomor resmi{' '}
                    <strong className="font-mono-code">{otpChallenge.maskedWa}</strong>.
                  </p>
                  <div
                    className="inline-flex items-center gap-1.5 text-[11px] font-semibold pt-0.5"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    <Smartphone className="h-3.5 w-3.5 shrink-0" />
                    <span className="truncate">Perangkat: {otpChallenge.deviceName}</span>
                  </div>
                </div>
              </div>
            </div>

            {otpInfoMsg && (
              <div
                className="rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-start gap-2"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <CheckCircle2
                  className="h-4 w-4 shrink-0 mt-0.5"
                  style={{ color: 'var(--status-success)' }}
                />
                <span>{otpInfoMsg}</span>
              </div>
            )}

            <div>
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <label
                  htmlFor="superadmin-otp-input"
                  className="block text-xs font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Masukkan 6 Digit Kode OTP WhatsApp
                </label>
                <span
                  className="inline-flex items-center gap-1 text-[11px] font-mono-code font-bold"
                  style={{
                    color:
                      otpRemainingSec > 60
                        ? 'var(--accent-primary)'
                        : 'var(--semantic-error-text)',
                  }}
                >
                  <Clock className="h-3 w-3" />
                  <span>
                    {otpRemainingSec > 0
                      ? `Berlaku ${formatCountdown(otpRemainingSec)}`
                      : 'Kedaluwarsa'}
                  </span>
                </span>
              </div>
              <input
                ref={otpInputRef}
                id="superadmin-otp-input"
                type="text"
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                value={otpCode}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D+/g, '').slice(0, 6);
                  setOtpCode(digits);
                  if (errorMsg) setErrorMsg('');
                }}
                placeholder="• • • • • •"
                className="input-field w-full px-4 py-3 text-center text-xl font-extrabold font-mono-code tracking-[0.45em] tabular-nums"
              />
            </div>

            {errorMsg && (
              <div
                role="alert"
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

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChallenge(null);
                    setOtpCode('');
                    setErrorMsg('');
                    setOtpInfoMsg('');
                  }}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Kembali</span>
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldownSec > 0 || resendingOtp}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                  <span>
                    {resendingOtp
                      ? 'Mengirim...'
                      : resendCooldownSec > 0
                        ? `Kirim Ulang (${resendCooldownSec}d)`
                        : 'Kirim Ulang OTP'}
                  </span>
                </button>
              </div>
              <button
                type="submit"
                disabled={verifyingOtp || otpCode.length !== 6}
                className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-55"
              >
                {verifyingOtp ? (
                  <SmartLoader
                    size="xs"
                    inline
                    tone="inherit"
                    context="login-otp-verify"
                    label="Memverifikasi OTP..."
                  />
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4" />
                    <span>Verifikasi & Masuk</span>
                  </>
                )}
              </button>
            </div>
          </form>
        ) : (
          <>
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
                  {/* Persistent 1-Click Login History (Hanya non-Super Admin) */}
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
                        type={loginMethod === 'wa' ? 'tel' : 'email'}
                        inputMode={loginMethod === 'wa' ? 'tel' : 'email'}
                        value={identifier}
                        onChange={(e) => {
                          const val = e.target.value;
                          if (loginMethod === 'wa') {
                            setIdentifier(val.replace(/[^\d+]/g, ''));
                          } else {
                            setIdentifier(val);
                          }
                        }}
                        onBlur={() => {
                          if (loginMethod === 'wa' && identifier.trim()) {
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
          </>
        )}
      </div>
    </AppModal>
  );
};
