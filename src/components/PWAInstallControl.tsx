import React, { useEffect, useState } from 'react';
import { Download, Monitor, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';

interface PWAInstallControlProps {
  variant?: 'topbar' | 'sidebar' | 'hero';
  collapsed?: boolean;
}

const MOBILE_BANNER_DISMISS_KEY = 'sapadai_pwa_banner_dismissed_until';

export const PWAInstallControl: React.FC<PWAInstallControlProps> = ({
  variant = 'topbar',
  collapsed = false,
}) => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [showGuide, setShowGuide] = useState(false);

  if (isInstalled) return null;

  const handleClick = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      {variant === 'sidebar' ? (
        <button
          type="button"
          onClick={handleClick}
          title="Install Aplikasi SAPADAI"
          className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer border border-white/15 hover:bg-white/10 ${
            collapsed ? 'justify-center px-2' : ''
          }`}
          style={{ color: 'var(--text-sidebar)' }}
        >
          <Download className="h-4 w-4 shrink-0 text-[#ebba06]" />
          {!collapsed && <span className="truncate">Install Aplikasi</span>}
        </button>
      ) : variant === 'hero' ? (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border"
          style={{
            borderColor: 'var(--border-strong)',
            color: 'var(--text-primary)',
            backgroundColor: 'var(--bg-surface)',
          }}
        >
          <Download className="h-4 w-4" />
          <span>Install Aplikasi (PWA)</span>
        </button>
      ) : (
        <button
          type="button"
          onClick={handleClick}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg px-2.5 sm:px-3 text-xs font-semibold transition-all active:scale-95 whitespace-nowrap shrink-0 cursor-pointer border"
          style={
            isInstallable
              ? {
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }
              : {
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }
          }
          title="Pasang SAPADAI ke layar utama perangkat"
        >
          <Download className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="sm:hidden">Install</span>
          <span className="hidden sm:inline">Install Aplikasi</span>
        </button>
      )}

      {showGuide && (
        <PWAInstallGuideModal
          isInstallable={isInstallable}
          isIOS={isIOS}
          onInstall={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

interface PWAInstallGuideModalProps {
  isInstallable: boolean;
  isIOS: boolean;
  onInstall: () => Promise<boolean>;
  onClose: () => void;
}

const PWAInstallGuideModal: React.FC<PWAInstallGuideModalProps> = ({
  isInstallable,
  isIOS,
  onInstall,
  onClose,
}) => (
  <div
    className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/55 p-0 sm:p-4 backdrop-blur-xs"
    role="dialog"
    aria-modal="true"
    aria-labelledby="pwa-guide-title"
  >
    <div className="surface-card w-full sm:max-w-lg rounded-t-2xl sm:rounded-2xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto">
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <BrandMark size={44} />
          <div>
            <h3 id="pwa-guide-title" className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
              Install Aplikasi SAPADAI
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Akses lebih cepat seperti aplikasi asli di HP Android, iPhone, &amp; Laptop
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="p-2 rounded-lg hover:opacity-75 cursor-pointer"
          style={{ color: 'var(--text-muted)' }}
          aria-label="Tutup panduan instalasi"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {isInstallable && (
        <div className="mt-4 surface-muted p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
            Perangkat Anda mendukung pemasangan langsung satu ketukan.
          </p>
          <button
            type="button"
            onClick={async () => {
              await onInstall();
              onClose();
            }}
            className="btn-primary rounded-lg px-4 py-2.5 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
          >
            Pasang Sekarang
          </button>
        </div>
      )}

      <div className="mt-4 space-y-3 text-xs" style={{ color: 'var(--text-secondary)' }}>
        <div className="surface-muted p-3.5">
          <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Smartphone className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span>HP Android (Google Chrome / Edge)</span>
          </div>
          <ol className="mt-2 list-decimal pl-5 space-y-1 leading-relaxed">
            <li>Buka situs SAPADAI di Google Chrome.</li>
            <li>Ketuk ikon menu titik tiga (⋮) di pojok kanan atas layar.</li>
            <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Install Aplikasi</strong>.</li>
          </ol>
        </div>

        <div className="surface-muted p-3.5">
          <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Share className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-secondary)' }} />
            <span>iPhone / iPad (Safari){isIOS ? ' — Perangkat Anda' : ''}</span>
          </div>
          <ol className="mt-2 list-decimal pl-5 space-y-1 leading-relaxed">
            <li>Pastikan situs SAPADAI dibuka menggunakan browser <strong>Safari</strong>.</li>
            <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bilah bawah Safari.</li>
            <li>Gulir ke bawah lalu pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>.</li>
          </ol>
        </div>

        <div className="surface-muted p-3.5">
          <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
            <Monitor className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold)' }} />
            <span>Laptop / Komputer (Chrome / Edge)</span>
          </div>
          <ol className="mt-2 list-decimal pl-5 space-y-1 leading-relaxed">
            <li>Klik ikon <strong>Install</strong> di sisi kanan bilah alamat browser.</li>
            <li>Konfirmasi dengan klik <strong>Install</strong> agar SAPADAI tampil seperti aplikasi mandiri.</li>
          </ol>
        </div>
      </div>

      <div className="mt-5 flex justify-end">
        <button
          type="button"
          onClick={onClose}
          className="btn-primary rounded-lg px-5 py-2.5 text-xs font-semibold cursor-pointer w-full sm:w-auto"
        >
          Mengerti
        </button>
      </div>
    </div>
  </div>
);

/**
 * Compact, dismissible 1-tap PWA install banner shown on mobile screens when not yet installed.
 */
export const MobileInstallBanner: React.FC = () => {
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [dismissed, setDismissed] = useState(true);
  const [showGuide, setShowGuide] = useState(false);

  useEffect(() => {
    try {
      const until = Number(localStorage.getItem(MOBILE_BANNER_DISMISS_KEY) || '0');
      setDismissed(Number.isFinite(until) && until > Date.now());
    } catch {
      setDismissed(false);
    }
  }, []);

  if (isInstalled || dismissed || (!isInstallable && !isIOS)) return null;

  const handleDismiss = () => {
    setDismissed(true);
    try {
      const sevenDays = Date.now() + 7 * 24 * 60 * 60 * 1000;
      localStorage.setItem(MOBILE_BANNER_DISMISS_KEY, String(sevenDays));
    } catch {
      // ignore storage error
    }
  };

  const handleInstallAction = async () => {
    if (isInstallable) {
      const ok = await install();
      if (!ok) setShowGuide(true);
    } else {
      setShowGuide(true);
    }
  };

  return (
    <>
      <div
        className="lg:hidden border-b px-3 py-2 flex items-center justify-between gap-2.5 text-xs"
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderColor: 'var(--border-subtle)',
          color: 'var(--text-primary)',
        }}
      >
        <div className="flex items-center gap-2 min-w-0">
          <Smartphone className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <div className="min-w-0 leading-tight">
            <div className="font-bold truncate">Pasang Aplikasi SAPADAI</div>
            <div className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
              {isIOS
                ? 'Tambahkan ke Layar Utama Safari agar lebih nyaman'
                : 'Buka lebih cepat dari layar utama HP Anda'}
            </div>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={handleInstallAction}
            className="btn-primary !min-h-0 h-8 px-3 text-[11px] font-bold rounded-lg whitespace-nowrap cursor-pointer"
          >
            {isIOS ? 'Cara Pasang' : 'Install'}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="p-1.5 rounded-lg opacity-70 hover:opacity-100 cursor-pointer"
            aria-label="Tutup banner pemasangan aplikasi"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {showGuide && (
        <PWAInstallGuideModal
          isInstallable={isInstallable}
          isIOS={isIOS}
          onInstall={install}
          onClose={() => setShowGuide(false)}
        />
      )}
    </>
  );
};

export const OfflineIndicator: React.FC = () => {
  const isOnline = useOnlineStatus();
  if (isOnline) return null;

  return (
    <div
      role="status"
      className="fixed bottom-20 lg:bottom-4 right-3 sm:right-4 z-50 flex items-center gap-2 rounded-xl px-3.5 py-2.5 text-xs font-semibold shadow-lg border"
      style={{
        backgroundColor: '#b45309',
        color: '#ffffff',
        borderColor: 'rgba(255,255,255,0.2)',
      }}
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>Koneksi terputus — Aplikasi sedang dalam mode offline</span>
    </div>
  );
};
