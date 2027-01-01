import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Clock,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
} from 'lucide-react';
import { apiService, SUPER_ADMIN_PRIMARY_ID } from '../services/apiService';
import { DEFAULT_BRANDING } from '../services/brandingService';
import type {
  AppBrandingSettings,
  MaintenanceConfig,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { BrandMark } from './BrandMark';
import type { LoginSessionMeta } from './LoginModal';
import {
  MaintenanceBanner,
  isMaintenanceEffectiveActive,
} from './MaintenanceNotice';
import { SmartLoader } from './SmartLoader';

interface PjTransferPortalGateProps {
  branding?: AppBrandingSettings;
  maintenanceConfig?: MaintenanceConfig;
  onMaintenanceConfigSynced?: (next: MaintenanceConfig) => void;
  onRefreshMaintenance?: () => void;
  checkingMaintenance?: boolean;
  onSelectSession: (
    role: UserRole,
    userId?: string,
    syncedUser?: UserAccount,
    sessionMeta?: LoginSessionMeta
  ) => void;
  onExitToMainPortal: () => void;
}

const ALLOWED_PORTAL_ROLES: Set<UserRole> = new Set([
  'pj_transfer',
  'super_admin',
  'admin',
  'admin_muslimah',
]);

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const PjTransferPortalGate: React.FC<PjTransferPortalGateProps> = ({
  branding = DEFAULT_BRANDING,
  maintenanceConfig,
  onMaintenanceConfigSynced,
  onRefreshMaintenance,
  checkingMaintenance = false,
  onSelectSession,
  onExitToMainPortal,
}) => {
  const [loginMethod, setLoginMethod] = useState<'wa' | 'email'>('wa');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [authenticating, setAuthenticating] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  // Super Admin OTP step
  const [otpChallenge, setOtpChallenge] = useState<{
    challengeId: string;
    maskedWa: string;
    expiresAtMs: number;
    deviceName: string;
  } | null>(null);
  const [otpCode, setOtpCode] = useState('');
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [resendingOtp, setResendingOtp] = useState(false);
  const [otpRemainingSec, setOtpRemainingSec] = useState(0);
  const [resendCooldownSec, setResendCooldownSec] = useState(0);

  const isMaintenanceActive = isMaintenanceEffectiveActive(maintenanceConfig);
  const isMaintenanceBlockLogin = Boolean(
    isMaintenanceActive && maintenanceConfig?.mode === 'block_login'
  );

  useEffect(() => {
    if (!otpChallenge) {
      setOtpRemainingSec(0);
      return;
    }
    const tick = () => {
      setOtpRemainingSec(Math.max(0, Math.ceil((otpChallenge.expiresAtMs - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [otpChallenge]);

  useEffect(() => {
    if (resendCooldownSec <= 0) return;
    const id = window.setInterval(() => {
      setResendCooldownSec((p) => (p > 0 ? p - 1 : 0));
    }, 1000);
    return () => window.clearInterval(id);
  }, [resendCooldownSec]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');

    const rawId = identifier.trim();
    const rawPass = password.trim();

    if (!rawId) {
      setErrorMsg(
        loginMethod === 'wa'
          ? 'Masukkan nomor WhatsApp yang terdaftar untuk akun PJ Transfer.'
          : 'Masukkan alamat email yang terdaftar untuk akun PJ Transfer.'
      );
      return;
    }
    if (!rawPass) {
      setErrorMsg('Masukkan kode akses / kata sandi akun Anda.');
      return;
    }

    setAuthenticating(true);
    try {
      const res = await apiService.loginWithCredentials(loginMethod, rawId, rawPass);
      if (res.maintenanceConfig && onMaintenanceConfigSynced) {
        onMaintenanceConfigSynced(res.maintenanceConfig);
      }
      if (res.ok && res.requiresOtp && res.challengeId) {
        setOtpChallenge({
          challengeId: res.challengeId,
          maskedWa: res.maskedWa || '62853••••0658',
          expiresAtMs: res.expiresAtMs || Date.now() + (res.ttlSeconds || 300) * 1000,
          deviceName: res.deviceName || apiService.collectClientDeviceInfo().deviceName,
        });
        setOtpCode('');
        setResendCooldownSec(30);
        return;
      }
      if (!res.ok || !res.user) {
        setErrorMsg(
          res.error || 'Gagal masuk. Periksa kembali nomor WhatsApp, email, atau kode akses Anda.'
        );
        return;
      }

      const isSuperAdmin =
        res.user.role === 'super_admin' ||
        res.user.id.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID;

      if (isSuperAdmin && !res.sessionToken) {
        setErrorMsg(
          'Keamanan OTP Super Admin wajib aktif. Silakan deploy versi terbaru backend Google Apps Script terlebih dahulu.'
        );
        return;
      }

      if (!ALLOWED_PORTAL_ROLES.has(res.user.role)) {
        setErrorMsg(
          'Portal ini khusus untuk PJ Transfer Kafalah dan Pengelola. Akun Dai/Daiyah silakan masuk melalui Portal Utama.'
        );
        return;
      }

      if (isMaintenanceBlockLogin && !isSuperAdmin) {
        setErrorMsg(
          'Mohon maaf, akses masuk sedang ditutup sementara selama pemeliharaan aplikasi.'
        );
        return;
      }

      onSelectSession(res.user.role, res.user.id, res.user, {
        superAdminSessionToken: res.sessionToken,
        superAdminSessionId: res.sessionId,
        keepSignedIn: true,
      });
      setIdentifier('');
      setPassword('');
    } finally {
      setAuthenticating(false);
    }
  };

  const handleVerifyOtp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!otpChallenge) return;
    setErrorMsg('');
    const cleanOtp = otpCode.replace(/\D+/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Masukkan 6 digit kode OTP yang dikirim ke WhatsApp Super Admin.');
      return;
    }
    setVerifyingOtp(true);
    try {
      const res = await apiService.verifySuperAdminLoginOtp(otpChallenge.challengeId, cleanOtp);
      if (!res.ok || !res.user || !res.sessionToken) {
        setErrorMsg(res.error || 'Kode OTP tidak sesuai atau sudah kedaluwarsa.');
        return;
      }
      onSelectSession('super_admin', res.user.id, res.user, {
        superAdminSessionToken: res.sessionToken,
        superAdminSessionId: res.sessionId,
        keepSignedIn: true,
      });
      setOtpChallenge(null);
      setOtpCode('');
      setIdentifier('');
      setPassword('');
    } finally {
      setVerifyingOtp(false);
    }
  };

  const handleResendOtp = async () => {
    if (!otpChallenge || resendCooldownSec > 0 || resendingOtp) return;
    setErrorMsg('');
    setResendingOtp(true);
    try {
      const res = await apiService.resendSuperAdminLoginOtp(otpChallenge.challengeId);
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal mengirim ulang OTP.');
        return;
      }
      setOtpChallenge((prev) =>
        prev
          ? {
              ...prev,
              expiresAtMs: res.expiresAtMs || Date.now() + 300000,
            }
          : null
      );
      setResendCooldownSec(30);
    } finally {
      setResendingOtp(false);
    }
  };

  return (
    <div
      className="min-h-screen flex flex-col items-center justify-center p-4 sm:p-6"
      style={{ backgroundColor: 'var(--bg-canvas)' }}
    >
      <div className="w-full max-w-md space-y-4">
        {/* Top Brand + Back Link */}
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark
              size={38}
              logoUrl={branding.logoDataUrl}
              shortLabel={branding.appShortName}
              alt={branding.appName}
            />
            <div className="min-w-0">
              <div
                className="text-sm font-extrabold tracking-tight truncate"
                style={{ color: 'var(--text-primary)' }}
              >
                {branding.appName || 'SAPADAI'}
              </div>
              <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {branding.appSubtitle || 'Lajnah Dai Utusan'}
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={onExitToMainPortal}
            className="btn-secondary text-xs px-3 py-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
            <span>Portal Utama</span>
          </button>
        </div>

        {/* Main Card */}
        <div className="surface-card p-5 sm:p-6 space-y-5 shadow-lg">
          <div className="space-y-2">
            <div
              className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-bold"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Banknote className="h-3.5 w-3.5 shrink-0" />
              <span>
                {otpChallenge ? 'Verifikasi OTP Super Admin' : 'Portal Khusus PJ Transfer Kafalah'}
              </span>
            </div>
            <h1
              className="text-xl font-extrabold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              {otpChallenge ? 'Masukkan Kode OTP WhatsApp' : 'Masuk Penyaluran Kafalah'}
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {otpChallenge ? (
                <>
                  Kode OTP 6 digit telah dikirim ke WhatsApp resmi{' '}
                  <strong className="font-mono-code">{otpChallenge.maskedWa}</strong> untuk
                  perangkat <strong>{otpChallenge.deviceName}</strong>.
                </>
              ) : (
                <>
                  Khusus akun <strong>PJ Transfer Kafalah</strong> (atau Pengelola) untuk mencatat
                  transfer per Dai maupun impor Excel penyaluran yang langsung tersinkron ke menu
                  Kafalah.
                </>
              )}
            </p>
          </div>

          {isMaintenanceActive && maintenanceConfig && !otpChallenge && (
            <MaintenanceBanner
              config={maintenanceConfig}
              variant="login"
              onRefreshStatus={onRefreshMaintenance}
              checkingStatus={checkingMaintenance}
            />
          )}

          {errorMsg && (
            <div
              role="alert"
              className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold flex items-start gap-2"
              style={{
                borderColor: 'var(--semantic-error-border)',
                backgroundColor: 'var(--semantic-error-bg)',
                color: 'var(--semantic-error-text)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{errorMsg}</span>
            </div>
          )}

          {otpChallenge ? (
            <form onSubmit={handleVerifyOtp} className="space-y-4">
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Kode OTP (6 Digit)
                  </label>
                  <span
                    className="inline-flex items-center gap-1 text-[11px] font-mono-code font-bold"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Clock className="h-3 w-3" />
                    <span>{formatCountdown(otpRemainingSec)}</span>
                  </span>
                </div>
                <input
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={6}
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D+/g, '').slice(0, 6))}
                  placeholder="• • • • • •"
                  className="input-field text-center text-lg font-extrabold font-mono-code tracking-[0.4em]"
                />
              </div>

              <button
                type="submit"
                disabled={verifyingOtp || otpCode.length !== 6}
                className="btn-primary w-full justify-center py-2.5 text-xs font-bold cursor-pointer disabled:opacity-55"
              >
                {verifyingOtp ? (
                  <SmartLoader size="sm" inline label="Memverifikasi OTP..." />
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Verifikasi & Masuk</span>
                  </>
                )}
              </button>

              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setOtpChallenge(null);
                    setOtpCode('');
                    setErrorMsg('');
                  }}
                  className="btn-secondary text-xs px-3 py-1.5 cursor-pointer"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Kembali</span>
                </button>
                <button
                  type="button"
                  onClick={handleResendOtp}
                  disabled={resendCooldownSec > 0 || resendingOtp}
                  className="btn-secondary text-xs px-3 py-1.5 cursor-pointer disabled:opacity-55"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${resendingOtp ? 'animate-spin' : ''}`} />
                  <span>
                    {resendCooldownSec > 0
                      ? `Kirim Ulang (${resendCooldownSec}d)`
                      : 'Kirim Ulang OTP'}
                  </span>
                </button>
              </div>
            </form>
          ) : (
            <form onSubmit={handleSubmit} className="space-y-4">
              {/* Metode Login */}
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
                    setErrorMsg('');
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer"
                  style={{
                    backgroundColor: loginMethod === 'wa' ? 'var(--accent-primary)' : 'transparent',
                    color: loginMethod === 'wa' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                  <span>Nomor WA</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setLoginMethod('email');
                    setErrorMsg('');
                  }}
                  className="flex items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold transition-colors cursor-pointer"
                  style={{
                    backgroundColor:
                      loginMethod === 'email' ? 'var(--accent-primary)' : 'transparent',
                    color: loginMethod === 'email' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Mail className="h-3.5 w-3.5 shrink-0" />
                  <span>Email</span>
                </button>
              </div>

              <div>
                <label
                  className="block text-xs font-bold mb-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {loginMethod === 'wa' ? 'Nomor WhatsApp PJ Transfer' : 'Email PJ Transfer'}
                </label>
                <input
                  type={loginMethod === 'wa' ? 'tel' : 'email'}
                  autoComplete={loginMethod === 'wa' ? 'tel' : 'email'}
                  value={identifier}
                  onChange={(e) => setIdentifier(e.target.value)}
                  placeholder={loginMethod === 'wa' ? '0812xxxxxxxx' : 'nama@email.com'}
                  className="input-field text-xs"
                  disabled={authenticating}
                />
              </div>

              <div>
                <label
                  className="block text-xs font-bold mb-1.5"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Kode Akses / Kata Sandi
                </label>
                <div className="relative">
                  <Lock
                    className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Masukkan kode akses dari Super Admin"
                    className="input-field pl-9 pr-10 text-xs"
                    disabled={authenticating}
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((s) => !s)}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label={showPassword ? 'Sembunyikan sandi' : 'Tampilkan sandi'}
                  >
                    {showPassword ? (
                      <EyeOff className="h-4 w-4" />
                    ) : (
                      <Eye className="h-4 w-4" />
                    )}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={authenticating}
                className="btn-primary w-full justify-center py-2.5 text-xs font-bold cursor-pointer"
              >
                {authenticating ? (
                  <SmartLoader
                    userId={identifier || 'PJ-TRANSFER'}
                    context="auth"
                    size="sm"
                    inline
                    label="Memverifikasi akses PJ Transfer..."
                  />
                ) : (
                  <>
                    <ShieldCheck className="h-4 w-4 shrink-0" />
                    <span>Masuk ke Penyaluran Kafalah</span>
                  </>
                )}
              </button>
            </form>
          )}

          <div
            className="rounded-xl border px-3 py-2.5 text-[11px] leading-relaxed"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
              color: 'var(--text-secondary)',
            }}
          >
            Belum memiliki akun PJ Transfer? Minta Super Admin menambahkannya melalui menu{' '}
            <strong>Admin</strong> dengan peran <strong>PJ Transfer Kafalah</strong>.
          </div>
        </div>
      </div>
    </div>
  );
};
