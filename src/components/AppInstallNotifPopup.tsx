import React, { useState } from 'react';
import {
  Bell,
  BellOff,
  BellRing,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Download,
  Monitor,
  Share,
  Smartphone,
} from 'lucide-react';
import { AppModal } from './AppModal';
import { BrandMark } from './BrandMark';
import { showSystemNotification, usePWAInstall } from '../hooks/usePWAInstall';
import { DEFAULT_BRANDING } from '../services/brandingService';
import type { AppBrandingSettings, AppPushPopupConfig } from '../types/sapadai';

interface AppInstallNotifPopupProps {
  open: boolean;
  config: AppPushPopupConfig;
  branding?: AppBrandingSettings;
  onClose: () => void;
  onDeviceStatusChanged?: () => void;
  onToast?: (msg: string) => void;
}

export const AppInstallNotifPopup: React.FC<AppInstallNotifPopupProps> = ({
  open,
  config,
  branding = DEFAULT_BRANDING,
  onClose,
  onDeviceStatusChanged,
  onToast,
}) => {
  const {
    isInstallable,
    isStandalone,
    installedEver,
    isIOS,
    isAndroid,
    notificationPermission,
    notificationSupported,
    install,
    requestNotificationPermission,
  } = usePWAInstall();

  const [showManualGuide, setShowManualGuide] = useState(false);
  const [installing, setInstalling] = useState(false);
  const [requestingNotif, setRequestingNotif] = useState(false);
  const [testingNotif, setTestingNotif] = useState(false);

  const appReady = isStandalone || installedEver;
  const notifReady = notificationPermission === 'granted';
  const bothReady = appReady && notifReady;

  const handleInstallClick = async () => {
    if (isInstallable) {
      setInstalling(true);
      try {
        const ok = await install();
        if (ok) {
          onToast?.('Alhamdulillah, aplikasi SAPADAI berhasil dipasang di perangkat Anda.');
          onDeviceStatusChanged?.();
        } else {
          setShowManualGuide(true);
        }
      } finally {
        setInstalling(false);
      }
    } else {
      setShowManualGuide((prev) => !prev);
    }
  };

  const handleEnableNotifClick = async () => {
    setRequestingNotif(true);
    try {
      const perm = await requestNotificationPermission();
      onDeviceStatusChanged?.();
      if (perm === 'granted') {
        onToast?.('Notifikasi SAPADAI berhasil diaktifkan.');
      } else if (perm === 'denied') {
        onToast?.('Izin notifikasi ditolak browser. Aktifkan lewat pengaturan izin situs di browser.');
      } else if (perm === 'unsupported') {
        onToast?.(
          isIOS
            ? 'Di iPhone/iPad, pasang aplikasi ke Layar Utama Safari terlebih dahulu agar notifikasi aktif.'
            : 'Browser ini belum mendukung notifikasi sistem.'
        );
      }
    } finally {
      setRequestingNotif(false);
    }
  };

  const handleTestNotifClick = async () => {
    setTestingNotif(true);
    try {
      const ok = await showSystemNotification({
        title: 'Uji Notifikasi SAPADAI',
        body: 'Notifikasi perangkat aktif dan tampil dengan logo resmi SAPADAI.',
        tag: `sapadai-notif-test-${Date.now()}`,
        menuKey: 'dashboard',
      });
      if (ok) {
        onToast?.('Notifikasi uji dikirim ke bilah notifikasi perangkat Anda.');
      } else {
        onToast?.('Gagal menampilkan notifikasi uji. Pastikan izin notifikasi & mode Jangan Ganggu tidak memblokir browser.');
      }
    } finally {
      setTestingNotif(false);
    }
  };

  return (
    <AppModal
      open={open}
      onClose={onClose}
      maxWidthClass="max-w-lg"
      title={config.customTitle || 'Pasang Aplikasi & Aktifkan Notifikasi SAPADAI'}
      subtitle="Pengalaman lebih cepat seperti aplikasi mobile & info pengumuman real-time"
      footer={
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {bothReady
              ? 'Perangkat Anda sudah terpasang & siap menerima notifikasi.'
              : 'Anda tetap dapat menutup jendela ini kapan saja.'}
          </span>
          <button
            type="button"
            onClick={onClose}
            className={bothReady ? 'btn-primary text-xs px-4 py-2' : 'btn-secondary text-xs px-4 py-2'}
          >
            {bothReady ? 'Selesai & Masuk Beranda' : 'Nanti Saja / Tutup'}
          </button>
        </div>
      }
    >
      <div className="space-y-3.5">
        {/* Intro Banner */}
        <div
          className="flex items-start gap-3 rounded-2xl border p-3.5"
          style={{
            background: 'linear-gradient(135deg, rgba(1,106,92,0.08), rgba(16,185,129,0.04))',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <BrandMark
            size={44}
            logoUrl={branding.logoDataUrl || DEFAULT_BRANDING.logoDataUrl}
            alt={branding.appName || 'SAPADAI'}
            shortLabel={branding.appShortName || 'SAPADAI'}
          />
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {config.customMessage ||
              'Pasang SAPADAI ke layar utama HP Anda agar akses lebih cepat seperti aplikasi mobile, serta aktifkan notifikasi untuk menerima pengumuman penting dari Lajnah Dai.'}
          </p>
        </div>

        {/* Kartu 1: Pasang Aplikasi Mobile */}
        <div
          className="rounded-2xl border p-3.5 space-y-2.5 transition-all"
          style={{
            borderColor: appReady ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)',
            backgroundColor: appReady ? 'rgba(16,185,129,0.05)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: appReady ? 'rgba(16,185,129,0.16)' : 'var(--accent-soft)',
                  color: appReady ? '#059669' : 'var(--accent-primary)',
                }}
              >
                {appReady ? <CheckCircle2 className="h-5 w-5" /> : <Smartphone className="h-5 w-5" />}
              </div>
              <div className="min-w-0">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    1. Pasang Aplikasi Mobile (PWA)
                  </span>
                  <span
                    className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                      appReady
                        ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                        : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                    }`}
                  >
                    {isStandalone
                      ? 'Aktif (Mode Aplikasi)'
                      : appReady
                        ? 'Sudah Terpasang'
                        : 'Belum Terpasang'}
                  </span>
                </div>
                <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  {isStandalone
                    ? 'Anda sudah membuka SAPADAI langsung melalui aplikasi mobile yang terpasang.'
                    : appReady
                      ? 'Aplikasi terdeteksi sudah pernah dipasang. Buka lewat ikon SAPADAI di layar utama HP Anda.'
                      : 'Tambahkan ikon SAPADAI ke layar utama HP/Laptop agar terbuka layar penuh tanpa browser.'}
                </p>
              </div>
            </div>
          </div>

          {!isStandalone && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              <button
                type="button"
                disabled={installing}
                onClick={() => void handleInstallClick()}
                className="btn-primary text-xs py-2 px-3.5 flex-1 sm:flex-none"
              >
                <Download className="h-3.5 w-3.5" />
                {installing
                  ? 'Memasang...'
                  : isInstallable
                    ? 'Pasang Aplikasi Sekarang'
                    : isIOS
                      ? 'Lihat Cara Pasang di iPhone'
                      : 'Cara Pasang ke Layar Utama'}
              </button>
              <button
                type="button"
                onClick={() => setShowManualGuide((v) => !v)}
                className="btn-secondary text-[11px] py-2 px-2.5"
              >
                {showManualGuide ? (
                  <>
                    Sembunyikan Panduan <ChevronUp className="h-3.5 w-3.5" />
                  </>
                ) : (
                  <>
                    Panduan Manual <ChevronDown className="h-3.5 w-3.5" />
                  </>
                )}
              </button>
            </div>
          )}

          {showManualGuide && !isStandalone && (
            <div
              className="rounded-xl border p-3 text-[11px] space-y-2"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              {isIOS ? (
                <div>
                  <div className="flex items-center gap-1.5 font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    <Share className="h-3.5 w-3.5 text-sky-600" />
                    iPhone / iPad (Safari)
                  </div>
                  <ol className="list-decimal pl-4 space-y-0.5">
                    <li>Pastikan membuka SAPADAI di browser <strong>Safari</strong>.</li>
                    <li>Ketuk tombol <strong>Bagikan (Share)</strong> di bagian bawah layar.</li>
                    <li>Pilih <strong>Tambahkan ke Layar Utama (Add to Home Screen)</strong>, lalu ketuk <strong>Tambah</strong>.</li>
                  </ol>
                </div>
              ) : isAndroid ? (
                <div>
                  <div className="flex items-center gap-1.5 font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    <Smartphone className="h-3.5 w-3.5 text-emerald-600" />
                    HP Android (Chrome / Edge)
                  </div>
                  <ol className="list-decimal pl-4 space-y-0.5">
                    <li>Ketuk ikon menu <strong>titik tiga (⋮)</strong> di pojok kanan atas Chrome.</li>
                    <li>Pilih <strong>Tambahkan ke layar utama</strong> atau <strong>Instal aplikasi</strong>.</li>
                    <li>Konfirmasi pemasangan, lalu buka SAPADAI dari ikon di layar utama HP.</li>
                  </ol>
                </div>
              ) : (
                <div>
                  <div className="flex items-center gap-1.5 font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    <Monitor className="h-3.5 w-3.5 text-emerald-600" />
                    Laptop / Komputer (Chrome / Edge)
                  </div>
                  <ol className="list-decimal pl-4 space-y-0.5">
                    <li>Klik ikon <strong>Pasang / Install</strong> di pojok kanan bilah alamat browser.</li>
                    <li>Klik <strong>Install</strong> agar SAPADAI muncul di desktop / menu aplikasi.</li>
                  </ol>
                </div>
              )}
            </div>
          )}
        </div>

        {/* Kartu 2: Aktifkan Notifikasi */}
        <div
          className="rounded-2xl border p-3.5 space-y-2.5 transition-all"
          style={{
            borderColor: notifReady ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)',
            backgroundColor: notifReady ? 'rgba(16,185,129,0.05)' : 'var(--bg-surface)',
          }}
        >
          <div className="flex items-start gap-2.5">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: notifReady
                  ? 'rgba(16,185,129,0.16)'
                  : notificationPermission === 'denied'
                    ? 'rgba(239,68,68,0.12)'
                    : 'rgba(14,165,233,0.12)',
                color: notifReady
                  ? '#059669'
                  : notificationPermission === 'denied'
                    ? '#dc2626'
                    : '#0284c7',
              }}
            >
              {notifReady ? (
                <BellRing className="h-5 w-5" />
              ) : notificationPermission === 'denied' ? (
                <BellOff className="h-5 w-5" />
              ) : (
                <Bell className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  2. Aktifkan Push Notifikasi
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-bold ${
                    notifReady
                      ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                      : notificationPermission === 'denied'
                        ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                        : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                  }`}
                >
                  {notifReady
                    ? 'Notifikasi Aktif'
                    : notificationPermission === 'denied'
                      ? 'Diblokir Browser'
                      : !notificationSupported
                        ? isIOS
                          ? 'Pasang App Dulu'
                          : 'Tidak Didukung'
                        : 'Belum Aktif'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                {notifReady
                  ? 'Perangkat ini sudah diizinkan menerima push notifikasi pengumuman, laporan, dan kafalah.'
                  : notificationPermission === 'denied'
                    ? 'Izin notifikasi sedang diblokir. Ketuk ikon pengaturan/gembok di bilah alamat browser lalu ubah Izin Notifikasi menjadi Izinkan.'
                    : !notificationSupported && isIOS
                      ? 'Pada iPhone/iPad (iOS 16.4+), pasang SAPADAI ke Layar Utama terlebih dahulu lalu buka dari ikon aplikasi untuk mengaktifkan notifikasi.'
                      : 'Aktifkan notifikasi agar pengumuman resmi dari Admin & Lajnah Dai langsung muncul di perangkat Anda.'}
              </p>
            </div>
          </div>

          {!notifReady && notificationSupported && notificationPermission !== 'denied' && (
            <div className="pt-0.5">
              <button
                type="button"
                disabled={requestingNotif}
                onClick={() => void handleEnableNotifClick()}
                className="btn-primary text-xs py-2 px-3.5 w-full sm:w-auto"
              >
                <BellRing className="h-3.5 w-3.5" />
                {requestingNotif ? 'Meminta Izin...' : 'Aktifkan Notifikasi Sekarang'}
              </button>
            </div>
          )}

          {notifReady && (
            <div className="pt-0.5">
              <button
                type="button"
                disabled={testingNotif}
                onClick={() => void handleTestNotifClick()}
                className="btn-secondary text-xs py-1.5 px-3 w-full sm:w-auto"
              >
                <BellRing className="h-3.5 w-3.5" />
                {testingNotif ? 'Mengirim Uji...' : 'Uji Notifikasi di HP / Perangkat Ini'}
              </button>
            </div>
          )}
        </div>
      </div>
    </AppModal>
  );
};
