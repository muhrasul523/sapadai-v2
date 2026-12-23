import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Eye,
  Lock,
  LogOut,
  RefreshCw,
  Settings2,
  ShieldAlert,
  Wrench,
} from 'lucide-react';
import type { AppBrandingSettings, MaintenanceConfig } from '../types/sapadai';
import { replaceMingguWithAhad } from '../utils/formatters';
import { SmartLoader } from './SmartLoader';

export const DEFAULT_MAINTENANCE_CONFIG: MaintenanceConfig = {
  enabled: false,
  mode: 'read_only',
  title: 'Aplikasi Sedang dalam Pemeliharaan',
  message:
    'Mohon maaf atas ketidaknyamanannya. Saat ini sedang dilakukan peningkatan layanan agar aplikasi semakin nyaman digunakan.',
  estimatedEndAt: '',
  afterEstimateAction: 'keep_locked',
  updatedAt: '',
  updatedBy: '',
};

export function normalizeMaintenanceConfig(
  raw?: Partial<MaintenanceConfig> | null
): MaintenanceConfig {
  const src = raw && typeof raw === 'object' ? raw : {};
  const mode = src.mode === 'block_login' ? 'block_login' : 'read_only';
  const estRaw = String(src.estimatedEndAt || '').trim();
  const estimatedEndAt = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(estRaw)
    ? estRaw.slice(0, 16)
    : '';
  const afterEstimateAction =
    src.afterEstimateAction === 'auto_open' ? 'auto_open' : 'keep_locked';
  return {
    enabled: Boolean(src.enabled),
    mode,
    title:
      String(src.title ?? '').trim() || DEFAULT_MAINTENANCE_CONFIG.title,
    message:
      String(src.message ?? '').trim() || DEFAULT_MAINTENANCE_CONFIG.message,
    estimatedEndAt,
    afterEstimateAction,
    updatedAt: String(src.updatedAt || ''),
    updatedBy: String(src.updatedBy || ''),
  };
}

/**
 * Mengembalikan true jika mode pemeliharaan sedang benar-benar aktif saat ini.
 * Jika opsi `afterEstimateAction === 'auto_open'` dan waktu estimasi WITA sudah terlewati,
 * aplikasi otomatis dianggap tidak lagi dalam pemeliharaan.
 */
export function isMaintenanceEffectiveActive(
  config?: Partial<MaintenanceConfig> | null,
  nowMs: number = Date.now()
): boolean {
  if (!config || !config.enabled) return false;
  if (config.estimatedEndAt && config.afterEstimateAction === 'auto_open') {
    const targetMs = parseWitaDateTimeMs(config.estimatedEndAt);
    if (targetMs !== null && nowMs >= targetMs) {
      return false;
    }
  }
  return true;
}

/**
 * Menafsirkan string `YYYY-MM-DDTHH:mm` sebagai waktu WITA (UTC+08:00)
 * agar hitung mundur seragam di seluruh perangkat.
 */
export function parseWitaDateTimeMs(value?: string): number | null {
  const clean = String(value || '').trim();
  if (!clean) return null;
  const match = clean.match(
    /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/
  );
  if (!match) return null;
  const [, y, m, d, hh, mm, ss = '00'] = match;
  const isoWita = `${y}-${m}-${d}T${hh}:${mm}:${ss}+08:00`;
  const ms = Date.parse(isoWita);
  return Number.isFinite(ms) ? ms : null;
}

export function formatWitaEstimateLabel(value?: string): string {
  const ms = parseWitaDateTimeMs(value);
  if (!ms) return '';
  try {
    const dt = new Date(ms);
    const formatted = dt.toLocaleString('id-ID', {
      timeZone: 'Asia/Makassar',
      weekday: 'long',
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return `${replaceMingguWithAhad(formatted).replace(/\./g, ':')} WITA`;
  } catch {
    return `${replaceMingguWithAhad(String(value || '')).replace('T', ' ')} WITA`;
  }
}

export interface MaintenanceCountdownState {
  hasEstimate: boolean;
  expired: boolean;
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  totalMs: number;
}

export function useMaintenanceCountdown(
  estimatedEndAt?: string
): MaintenanceCountdownState {
  const targetMs = useMemo(
    () => parseWitaDateTimeMs(estimatedEndAt),
    [estimatedEndAt]
  );
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!targetMs) return;
    setNowMs(Date.now());
    const id = window.setInterval(() => {
      setNowMs(Date.now());
    }, 1000);
    return () => window.clearInterval(id);
  }, [targetMs]);

  if (!targetMs) {
    return {
      hasEstimate: false,
      expired: false,
      days: 0,
      hours: 0,
      minutes: 0,
      seconds: 0,
      totalMs: 0,
    };
  }

  const diff = Math.max(0, targetMs - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const minutes = Math.floor((totalSec % 3600) / 60);
  const seconds = totalSec % 60;

  return {
    hasEstimate: true,
    expired: diff <= 0,
    days,
    hours,
    minutes,
    seconds,
    totalMs: diff,
  };
}

function pad2(n: number): string {
  return String(Math.max(0, Math.floor(n))).padStart(2, '0');
}

interface MaintenanceCountdownProps {
  estimatedEndAt?: string;
  compact?: boolean;
  tone?: 'amber' | 'rose' | 'indigo';
}

export const MaintenanceCountdown: React.FC<MaintenanceCountdownProps> = ({
  estimatedEndAt,
  compact = false,
  tone = 'amber',
}) => {
  const cd = useMaintenanceCountdown(estimatedEndAt);
  const estimateText = useMemo(
    () => formatWitaEstimateLabel(estimatedEndAt),
    [estimatedEndAt]
  );

  if (!cd.hasEstimate) return null;

  const boxTone =
    tone === 'rose'
      ? 'bg-white/95 border-rose-200 text-rose-900'
      : tone === 'indigo'
        ? 'bg-white/95 border-indigo-200 text-indigo-950'
        : 'bg-white/95 border-amber-200 text-amber-950';

  const labelTone =
    tone === 'rose'
      ? 'text-rose-700'
      : tone === 'indigo'
        ? 'text-indigo-700'
        : 'text-amber-700';

  if (cd.expired) {
    return (
      <div
        className={`rounded-xl border px-3 py-2 text-xs font-medium flex items-center gap-2 ${boxTone}`}
      >
        <Clock className="w-4 h-4 shrink-0" />
        <span>
          Pemeliharaan sistem masih berlangsung. Mohon kesabarannya hingga
          layanan kembali normal.
        </span>
      </div>
    );
  }

  const units = [
    ...(cd.days > 0 ? [{ label: 'Hari', value: String(cd.days) }] : []),
    { label: 'Jam', value: pad2(cd.hours) },
    { label: 'Menit', value: pad2(cd.minutes) },
    { label: 'Detik', value: pad2(cd.seconds) },
  ];

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-semibold">
        <Clock className={`w-3.5 h-3.5 shrink-0 ${labelTone}`} />
        <span className={labelTone}>Perkiraan selesai:</span>
        <span className="text-slate-800 font-bold">{estimateText}</span>
      </div>
      <div
        className={`grid ${
          units.length === 4 ? 'grid-cols-4' : 'grid-cols-3'
        } gap-2 ${compact ? 'max-w-[300px]' : 'max-w-[360px]'}`}
      >
        {units.map((u) => (
          <div
            key={u.label}
            className={`rounded-xl border text-center shadow-xs ${boxTone} ${
              compact ? 'py-1.5 px-2' : 'py-2.5 px-2.5'
            }`}
          >
            <div
              className={`font-black tabular-nums leading-none ${
                compact ? 'text-base sm:text-lg' : 'text-xl sm:text-2xl'
              }`}
            >
              {u.value}
            </div>
            <div
              className={`mt-1 font-semibold uppercase tracking-wider ${labelTone} ${
                compact ? 'text-[9px]' : 'text-[10px]'
              }`}
            >
              {u.label}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
};

interface MaintenanceBannerProps {
  config: MaintenanceConfig;
  variant?: 'beranda' | 'compact' | 'landing' | 'login' | 'super_admin_notice';
  isPreview?: boolean;
  onManageClick?: () => void;
  onRefreshStatus?: () => void;
  checkingStatus?: boolean;
}

export const MaintenanceBanner: React.FC<MaintenanceBannerProps> = ({
  config,
  variant = 'beranda',
  isPreview = false,
  onManageClick,
  onRefreshStatus,
  checkingStatus = false,
}) => {
  const effectiveActive = isPreview ? config.enabled : isMaintenanceEffectiveActive(config);
  const estTargetMs = useMemo(
    () => parseWitaDateTimeMs(config.estimatedEndAt),
    [config.estimatedEndAt]
  );
  const isEstimateExpired = estTargetMs !== null && Date.now() >= estTargetMs;

  if (!effectiveActive) return null;

  const isBlockLogin = config.mode === 'block_login';
  const isAutoOpen = config.afterEstimateAction === 'auto_open';

  if (variant === 'super_admin_notice') {
    return (
      <div className="rounded-2xl border-2 border-indigo-300 bg-indigo-50/95 px-4 py-3 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-indigo-600 text-white flex items-center justify-center shrink-0">
            <Wrench className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-extrabold uppercase tracking-wide text-indigo-900">
                Mode Pemeliharaan Sedang Aktif
              </span>
              <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-indigo-100 text-indigo-800 border border-indigo-200">
                {isBlockLogin
                  ? 'Tutup Akses Login'
                  : 'Mode Baca Saja'}
              </span>
              {config.estimatedEndAt && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-white text-indigo-800 border border-indigo-200">
                  {isAutoOpen ? 'Otomatis Terbuka Saat Waktu Habis' : 'Tetap Terkunci Hingga Dimatikan'}
                </span>
              )}
            </div>
            <p className="text-xs text-indigo-900/85 mt-0.5 leading-relaxed">
              Anda tetap dapat mengelola aplikasi penuh sebagai Super Admin.
              Pengguna lain sedang melihat pemberitahuan pemeliharaan.
              {config.estimatedEndAt
                ? isEstimateExpired
                  ? ' Waktu estimasi telah lewat dan aplikasi tetap terkunci sesuai pengaturan.'
                  : ` Estimasi selesai: ${formatWitaEstimateLabel(config.estimatedEndAt)}.`
                : ''}
            </p>
          </div>
        </div>
        {onManageClick && (
          <button
            type="button"
            onClick={onManageClick}
            className="inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-bold shrink-0 transition-colors cursor-pointer"
          >
            <Settings2 className="w-3.5 h-3.5" />
            <span>Kelola Pemeliharaan</span>
          </button>
        )}
      </div>
    );
  }

  if (variant === 'compact') {
    return (
      <div className="rounded-2xl border border-amber-300 bg-amber-50/95 px-3.5 py-2.5 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2.5">
        <div className="flex items-start gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-amber-100 border border-amber-200 text-amber-800 flex items-center justify-center shrink-0 mt-0.5">
            <Eye className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <p className="text-xs font-extrabold text-amber-950 leading-snug">
              Mode Pemeliharaan — Tampilan Baca Saja
            </p>
            <p className="text-[11px] text-amber-900/90 mt-0.5 leading-relaxed">
              Anda tetap dapat melihat data, namun pengisian dan perubahan data
              ditutup sementara.
              {config.estimatedEndAt && !isEstimateExpired
                ? ` Estimasi selesai: ${formatWitaEstimateLabel(config.estimatedEndAt)}.`
                : ''}
            </p>
          </div>
        </div>
        {onRefreshStatus && (
          <button
            type="button"
            onClick={onRefreshStatus}
            disabled={checkingStatus}
            className="inline-flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-xl bg-white hover:bg-amber-100 text-amber-900 border border-amber-300 text-xs font-bold shrink-0 transition-colors cursor-pointer disabled:opacity-60"
          >
            {checkingStatus ? (
              <SmartLoader size="xs" />
            ) : (
              <RefreshCw className="w-3.5 h-3.5" />
            )}
            <span>Periksa Status</span>
          </button>
        )}
      </div>
    );
  }

  const wrapperClass = isBlockLogin
    ? 'border-rose-300 bg-gradient-to-br from-rose-50 via-white to-amber-50/60'
    : 'border-amber-300 bg-gradient-to-br from-amber-50 via-white to-orange-50/50';

  const iconBgClass = isBlockLogin
    ? 'bg-rose-600 text-white'
    : 'bg-amber-500 text-white';

  const badgeClass = isBlockLogin
    ? 'bg-rose-100 text-rose-800 border-rose-200'
    : 'bg-amber-100 text-amber-900 border-amber-200';

  const headingClass = isBlockLogin ? 'text-rose-950' : 'text-amber-950';
  const bodyClass = isBlockLogin ? 'text-rose-900/90' : 'text-amber-900/90';

  return (
    <div
      className={`rounded-2xl border-2 p-4 sm:p-5 shadow-sm ${wrapperClass}`}
      role="status"
      aria-live="polite"
    >
      <div className="flex flex-col sm:flex-row sm:items-start gap-3.5">
        <div
          className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 shadow-xs ${iconBgClass}`}
        >
          {isBlockLogin ? (
            <Lock className="w-5 h-5" />
          ) : (
            <Wrench className="w-5 h-5" />
          )}
        </div>
        <div className="flex-1 min-w-0 space-y-2.5">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className={`text-sm sm:text-base font-extrabold leading-snug ${headingClass}`}>
              {config.title}
            </h3>
            <span
              className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${badgeClass}`}
            >
              {isBlockLogin ? (
                <>
                  <Lock className="w-3 h-3" />
                  <span>Akses Masuk Ditutup Sementara</span>
                </>
              ) : (
                <>
                  <Eye className="w-3 h-3" />
                  <span>Mode Baca Saja</span>
                </>
              )}
            </span>
          </div>

          <p className={`text-xs sm:text-sm leading-relaxed whitespace-pre-line ${bodyClass}`}>
            {config.message}
          </p>

          {!isBlockLogin && (
            <div className="rounded-xl bg-white/80 border border-amber-200/80 px-3 py-2 text-xs text-amber-950 flex items-start gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                Seluruh menu tetap dapat dibuka untuk melihat informasi, namun{' '}
                <strong>pengisian formulir dan perubahan data dinonaktifkan sementara</strong>{' '}
                hingga pemeliharaan selesai.
              </span>
            </div>
          )}

          {config.estimatedEndAt && (
            <div className="pt-1">
              <MaintenanceCountdown
                estimatedEndAt={config.estimatedEndAt}
                compact={variant === 'login'}
                tone={isBlockLogin ? 'rose' : 'amber'}
              />
            </div>
          )}

          {onRefreshStatus && (
            <div className="pt-1">
              <button
                type="button"
                onClick={onRefreshStatus}
                disabled={checkingStatus}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white hover:bg-slate-50 text-slate-800 border border-slate-300 text-xs font-bold shadow-xs transition-colors cursor-pointer disabled:opacity-60"
              >
                {checkingStatus ? (
                  <SmartLoader size="xs" />
                ) : (
                  <RefreshCw className="w-3.5 h-3.5" />
                )}
                <span>Periksa Status Terbaru</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

interface MaintenanceFullScreenGateProps {
  config: MaintenanceConfig;
  branding: AppBrandingSettings;
  userName?: string;
  onRefreshStatus: () => void;
  onLogout: () => void;
  checkingStatus?: boolean;
}

export const MaintenanceFullScreenGate: React.FC<
  MaintenanceFullScreenGateProps
> = ({
  config,
  branding,
  userName,
  onRefreshStatus,
  onLogout,
  checkingStatus = false,
}) => {
  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-amber-50/40 to-slate-100 flex items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-slate-200/90 shadow-xl overflow-hidden">
        <div className="bg-gradient-to-r from-amber-600 to-orange-600 px-6 py-5 text-white flex items-center gap-3.5">
          {branding.logoDataUrl ? (
            <img
              src={branding.logoDataUrl}
              alt={branding.appName}
              className="w-12 h-12 rounded-2xl object-contain bg-white p-1.5 shadow-sm shrink-0"
            />
          ) : (
            <div className="w-12 h-12 rounded-2xl bg-white/15 backdrop-blur-xs flex items-center justify-center shrink-0">
              <Wrench className="w-6 h-6 text-white" />
            </div>
          )}
          <div className="min-w-0">
            <div className="text-[11px] font-bold uppercase tracking-wider text-amber-100">
              {branding.appName || 'SAPADAI'}
            </div>
            <h1 className="text-lg sm:text-xl font-extrabold leading-tight">
              {config.title}
            </h1>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-5">
          {userName && (
            <div className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2.5">
              Assalamu&apos;alaikum, <strong className="text-slate-900">{userName}</strong>.
              Akses aplikasi sedang ditutup sementara untuk pemeliharaan.
            </div>
          )}

          <p className="text-sm text-slate-700 leading-relaxed whitespace-pre-line">
            {config.message}
          </p>

          {config.estimatedEndAt ? (
            <div className="rounded-2xl border border-amber-200 bg-amber-50/70 p-4">
              <MaintenanceCountdown
                estimatedEndAt={config.estimatedEndAt}
                tone="amber"
              />
            </div>
          ) : (
            <div className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-3 text-xs text-slate-600 flex items-center gap-2">
              <Clock className="w-4 h-4 text-slate-500 shrink-0" />
              <span>
                Silakan periksa kembali secara berkala untuk mengetahui kapan
                layanan sudah dibuka kembali.
              </span>
            </div>
          )}

          <div className="flex flex-col sm:flex-row gap-2.5 pt-1">
            <button
              type="button"
              onClick={onRefreshStatus}
              disabled={checkingStatus}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-sm font-bold shadow-sm transition-colors cursor-pointer disabled:opacity-60"
            >
              {checkingStatus ? (
                <SmartLoader size="xs" />
              ) : (
                <RefreshCw className="w-4 h-4" />
              )}
              <span>Periksa Status Terbaru</span>
            </button>
            <button
              type="button"
              onClick={onLogout}
              className="inline-flex items-center justify-center gap-2 px-4 py-3 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 text-sm font-bold transition-colors cursor-pointer"
            >
              <LogOut className="w-4 h-4" />
              <span>Keluar</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
