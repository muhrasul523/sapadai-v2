import React, { useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Banknote,
  Eye,
  EyeOff,
  Lock,
  Mail,
  MessageCircle,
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
  onSelectSession: (role: UserRole, userId?: string, syncedUser?: UserAccount) => void;
  onExitToMainPortal: () => void;
}

const ALLOWED_PORTAL_ROLES: Set<UserRole> = new Set([
  'pj_transfer',
  'super_admin',
  'admin',
  'admin_muslimah',
]);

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

  const isMaintenanceActive = isMaintenanceEffectiveActive(maintenanceConfig);
  const isMaintenanceBlockLogin = Boolean(
    isMaintenanceActive && maintenanceConfig?.mode === 'block_login'
  );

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
      if (!res.ok || !res.user) {
        setErrorMsg(
          res.error || 'Gagal masuk. Periksa kembali nomor WhatsApp, email, atau kode akses Anda.'
        );
        return;
      }

      const isSuperAdmin =
        res.user.role === 'super_admin' ||
        res.user.id.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID;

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

      onSelectSession(res.user.role, res.user.id, res.user);
      setIdentifier('');
      setPassword('');
    } finally {
      setAuthenticating(false);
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
              <span>Portal Khusus PJ Transfer Kafalah</span>
            </div>
            <h1
              className="text-xl font-extrabold tracking-tight"
              style={{ color: 'var(--text-primary)' }}
            >
              Masuk Penyaluran Kafalah
            </h1>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Khusus akun <strong>PJ Transfer Kafalah</strong> (atau Pengelola) untuk mencatat transfer per Dai maupun impor Excel penyaluran yang langsung tersinkron ke menu Kafalah.
            </p>
          </div>

          {isMaintenanceActive && maintenanceConfig && (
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
