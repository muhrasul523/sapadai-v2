import React, { useState } from 'react';
import { Download, Monitor, Share, Smartphone, WifiOff, X } from 'lucide-react';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { BrandMark } from './BrandMark';

interface PWAInstallControlProps {
  variant?: 'topbar' | 'sidebar' | 'hero';
  collapsed?: boolean;
}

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
          className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer border"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
            color: 'var(--text-primary)',
          }}
          title="Pasang SAPADAI ke layar utama perangkat"
        >
          <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span className="hidden sm:inline">Install Aplikasi</span>
        </button>
      )}

      {showGuide && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          aria-labelledby="pwa-guide-title"
        >
          <div className="surface-card w-full max-w-lg p-6">
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark size={44} />
                <div>
                  <h3 id="pwa-guide-title" className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                    Install Aplikasi SAPADAI
                  </h3>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Akses lebih cepat seperti aplikasi native di Android, iOS, & Desktop
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Tutup panduan instalasi"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {isInstallable && (
              <div className="mt-4 surface-muted p-4 flex items-center justify-between gap-3">
                <p className="text-xs font-medium" style={{ color: 'var(--text-secondary)' }}>
                  Perangkat Anda mendukung instalasi langsung satu klik.
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await install();
                    setShowGuide(false);
                  }}
                  className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Pasang Sekarang
                </button>
              </div>
            )}

            <div className="mt-5 space-y-3.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <div className="surface-muted p-3.5">
                <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Smartphone className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Android (Google Chrome / Edge)</span>
                </div>
                <ol className="mt-2 list-decimal pl-5 space-y-1 leading-relaxed">
                  <li>Buka situs SAPADAI di Chrome.</li>
                  <li>Ketuk ikon menu titik tiga (⋮) di pojok kanan atas browser.</li>
                  <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Install Aplikasi</strong>.</li>
                </ol>
              </div>

              <div className="surface-muted p-3.5">
                <div className="flex items-center gap-2 font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <Share className="h-4 w-4" style={{ color: 'var(--accent-secondary)' }} />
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
                  <Monitor className="h-4 w-4" style={{ color: 'var(--accent-gold)' }} />
                  <span>Desktop (Chrome / Edge / Brave)</span>
                </div>
                <ol className="mt-2 list-decimal pl-5 space-y-1 leading-relaxed">
                  <li>Klik ikon <strong>Install</strong> di sisi kanan bilah alamat (address bar).</li>
                  <li>Konfirmasi dengan klik <strong>Install</strong> agar SAPADAI tampil sebagai jendela aplikasi mandiri.</li>
                </ol>
              </div>
            </div>

            <div className="mt-5 flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuide(false)}
                className="btn-primary rounded-lg px-5 py-2 text-xs font-semibold cursor-pointer"
              >
                Mengerti
              </button>
            </div>
          </div>
        </div>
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
      className="fixed bottom-4 right-4 z-50 flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-semibold shadow-lg border"
      style={{
        backgroundColor: '#b45309',
        color: '#ffffff',
        borderColor: 'rgba(255,255,255,0.2)',
      }}
    >
      <WifiOff className="h-4 w-4 shrink-0" />
      <span>Mode Offline — Data tersimpan lokal tetap dapat diakses</span>
    </div>
  );
};
