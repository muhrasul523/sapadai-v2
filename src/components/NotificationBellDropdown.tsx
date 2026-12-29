import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertTriangle,
  Bell,
  BellRing,
  CheckCheck,
  ExternalLink,
  RefreshCw,
  Smartphone,
} from 'lucide-react';
import { SMOOTH_EASE } from './SmoothTransition';
import { usePWAInstall } from '../hooks/usePWAInstall';
import type { MenuKey, UserPushNotificationItem } from '../types/sapadai';

interface NotificationBellDropdownProps {
  items: UserPushNotificationItem[];
  unreadCount: number;
  loading?: boolean;
  onRefresh: () => void;
  onMarkRead: (id: string) => void;
  onMarkAllRead: () => void;
  onNavigateMenu: (menuKey: MenuKey) => void;
  onOpenInstallPopup: () => void;
}

const VALID_MENU_LABEL: Record<string, string> = {
  dashboard: 'Beranda',
  laporan: 'Laporan Kinerja',
  verifikasi_laporan: 'Verifikasi Laporan',
  kinerja_kafalah: 'Kafalah',
  penyaluran_kafalah: 'Penyaluran Kafalah',
  perizinan: 'Perizinan',
  profil: 'Profil',
  penempatan: 'Penempatan',
  rekening_berkah: 'Rekening Berkah',
  dokumen: 'Dokumen',
};

export const NotificationBellDropdown: React.FC<NotificationBellDropdownProps> = ({
  items,
  unreadCount,
  loading = false,
  onRefresh,
  onMarkRead,
  onMarkAllRead,
  onNavigateMenu,
  onOpenInstallPopup,
}) => {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const { isStandalone, installedEver, notificationPermission } = usePWAInstall();

  const needsSetup = !(isStandalone || installedEver) || notificationPermission !== 'granted';

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleClickItem = (item: UserPushNotificationItem) => {
    if (!item.isRead) {
      onMarkRead(item.id);
    }
    if (item.targetMenu && item.targetMenu !== 'none') {
      onNavigateMenu(item.targetMenu as MenuKey);
    }
    setOpen(false);
  };

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => {
          const next = !open;
          setOpen(next);
          if (next) onRefresh();
        }}
        className="relative inline-flex h-8 w-8 sm:h-9 sm:w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0"
        style={{
          borderColor: unreadCount > 0 ? 'var(--accent-primary)' : 'var(--border-subtle)',
          backgroundColor: unreadCount > 0 ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
          color: unreadCount > 0 ? 'var(--accent-primary)' : 'var(--text-primary)',
        }}
        title={unreadCount > 0 ? `${unreadCount} notifikasi belum dibaca` : 'Kotak Notifikasi'}
        aria-label="Notifikasi SAPADAI"
      >
        {unreadCount > 0 ? (
          <BellRing className="h-4 w-4" />
        ) : (
          <Bell className="h-4 w-4" />
        )}
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-rose-600 px-1 text-[10px] font-extrabold text-white shadow-sm">
            {unreadCount > 99 ? '99+' : unreadCount}
          </span>
        )}
      </button>

      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: -8, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.97 }}
            transition={{ duration: 0.16, ease: SMOOTH_EASE }}
            className="surface-card fixed sm:absolute top-13 sm:top-auto right-2 left-2 sm:left-auto sm:right-0 sm:mt-2 sm:w-96 max-w-[calc(100vw-1rem)] z-50 shadow-2xl overflow-hidden flex flex-col max-h-[78vh]"
            style={{
              backgroundColor: 'var(--bg-popover)',
              borderColor: 'var(--border-strong)',
            }}
          >
            {/* Header */}
            <div
              className="flex items-center justify-between gap-2 px-3.5 py-2.5 border-b"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2">
                <Bell className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Notifikasi Masuk
                </span>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                    {unreadCount} baru
                  </span>
                )}
              </div>
              <div className="flex items-center gap-1">
                {unreadCount > 0 && (
                  <button
                    type="button"
                    onClick={onMarkAllRead}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer hover:opacity-80"
                    style={{ color: 'var(--accent-primary)' }}
                    title="Tandai semua sudah dibaca"
                  >
                    <CheckCheck className="h-3.5 w-3.5" />
                    Baca semua
                  </button>
                )}
                <button
                  type="button"
                  onClick={onRefresh}
                  disabled={loading}
                  className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                  title="Muat ulang notifikasi"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
                </button>
              </div>
            </div>

            {/* Notification List */}
            <div className="overflow-y-auto divide-y flex-1" style={{ borderColor: 'var(--border-subtle)' }}>
              {items.length === 0 ? (
                <div className="py-10 px-4 text-center space-y-1.5">
                  <Bell className="h-7 w-7 mx-auto opacity-30" style={{ color: 'var(--text-muted)' }} />
                  <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Belum ada notifikasi masuk
                  </div>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Pengumuman dari Admin dan Super Admin akan muncul otomatis di sini.
                  </p>
                </div>
              ) : (
                items.map((item) => {
                  const isUrgent = item.priority === 'mendesak';
                  const isImportant = item.priority === 'penting';
                  const targetLabel = VALID_MENU_LABEL[item.targetMenu] || '';
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => handleClickItem(item)}
                      className="w-full text-left px-3.5 py-3 transition-colors cursor-pointer hover:bg-black/[0.03] dark:hover:bg-white/[0.04]"
                      style={{
                        backgroundColor: !item.isRead ? 'var(--accent-soft)' : 'transparent',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-1.5 min-w-0">
                          {!item.isRead && (
                            <span className="h-2 w-2 rounded-full bg-emerald-500 shrink-0" />
                          )}
                          <span
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {item.title}
                          </span>
                        </div>
                        {(isUrgent || isImportant) && (
                          <span
                            className={`inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold shrink-0 ${
                              isUrgent
                                ? 'bg-rose-100 text-rose-700 dark:bg-rose-900/40 dark:text-rose-300'
                                : 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300'
                            }`}
                          >
                            {isUrgent && <AlertTriangle className="h-2.5 w-2.5" />}
                            {isUrgent ? 'Mendesak' : 'Penting'}
                          </span>
                        )}
                      </div>
                      <p
                        className="mt-1 text-[11px] leading-relaxed whitespace-pre-line line-clamp-3"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {item.body}
                      </p>
                      <div
                        className="mt-1.5 flex items-center justify-between gap-2 text-[10px]"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span className="truncate">
                          {item.senderName} · {item.createdAt}
                        </span>
                        {targetLabel && (
                          <span
                            className="inline-flex items-center gap-0.5 font-semibold shrink-0"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            {targetLabel}
                            <ExternalLink className="h-2.5 w-2.5" />
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })
              )}
            </div>

            {/* Footer: Quick access to App Install & Notification Setup */}
            <div
              className="px-3.5 py-2.5 border-t flex items-center justify-between gap-2"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {needsSetup
                  ? 'Pasang App / Aktifkan Notif HP'
                  : 'App & Notifikasi perangkat aktif'}
              </span>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenInstallPopup();
                }}
                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Smartphone className="h-3 w-3" />
                {needsSetup ? 'Atur Sekarang' : 'Cek Status'}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
};
