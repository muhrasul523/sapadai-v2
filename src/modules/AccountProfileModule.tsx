import React from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Mail,
  MessageCircle,
  ShieldAlert,
  UserPen,
} from 'lucide-react';
import { SyariAvatar } from '../components/BrandMark';
import { SelfServiceAccountPortal } from '../components/SelfServiceAccountPortal';
import type {
  MenuKey,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { formatDateId, normalizeWhatsApp } from '../utils/formatters';

interface AccountManagementProps {
  currentUser: UserAccount;
  gateway?: Partial<WaGatewaySettings>;
  onSnapshotUpdated?: (snapshot: SapadaiStateSnapshot) => void;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onNavigate?: (menu: MenuKey) => void;
  onToast: (msg: string) => void;
}

/**
 * Menu Akun Dai — Khusus Dai & Daiyah (Layanan Mandiri Akun Sendiri).
 * Mendukung 3 layanan inti: Ganti WA (+ Sandi), Ganti / Lupa Kata Sandi, dan Cek Akun.
 * Pengubahan Email diarahkan ke menu Profil Dai.
 */
export const AccountManagementView: React.FC<AccountManagementProps> = ({
  currentUser,
  gateway,
  onSnapshotUpdated,
  onNotificationLogged,
  onNavigate,
  onToast,
}) => {
  const isActive =
    currentUser.statusKeaktifan === 'Aktif' ||
    currentUser.role === 'super_admin' ||
    currentUser.roles?.includes('super_admin');

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Manajemen Akun Dai
        </h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
          Kelola nomor WhatsApp, ganti/reset kata sandi dengan verifikasi token 5 menit (Wapisender WA &amp; Email resmi{' '}
          <span className="font-mono-code font-semibold">
            {gateway?.emailSenderAlias || 'lajnahdai.dpp@gmail.com'}
          </span>
          ), serta cek status akun Anda.
        </p>
      </div>

      {/* Ringkasan Identitas Akun Saat Ini */}
      <div className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-start sm:items-center gap-3.5 min-w-0">
          <SyariAvatar name={currentUser.namaLengkap} gender={currentUser.gender} size="md" />
          <div className="min-w-0 space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <p className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                {currentUser.namaLengkap}
              </p>
              <span
                className="font-mono-code text-[11px] font-bold"
                style={{ color: 'var(--accent-primary)' }}
              >
                {currentUser.id}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-mono-code tabular-nums">
                <MessageCircle className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                {currentUser.whatsapp ? normalizeWhatsApp(currentUser.whatsapp) : 'WA belum terdaftar'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono-code">
                <Mail className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                {currentUser.email || 'Email belum diatur'}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              <span
                className="inline-flex items-center gap-1 font-semibold"
                style={{ color: isActive ? 'var(--status-success)' : 'var(--status-danger)' }}
              >
                {isActive ? <CheckCircle2 className="h-3.5 w-3.5" /> : <ShieldAlert className="h-3.5 w-3.5" />}
                Status Keaktifan: {currentUser.statusKeaktifan || 'Aktif'}
              </span>
              {currentUser.passwordUpdatedAt && (
                <span>· Sandi diperbarui: {formatDateId(currentUser.passwordUpdatedAt)}</span>
              )}
            </div>
          </div>
        </div>

        {onNavigate && (
          <button
            type="button"
            onClick={() => onNavigate('profil')}
            className="btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer shrink-0"
          >
            <UserPen className="h-3.5 w-3.5" />
            <span>Ubah Email di Profil Dai</span>
            <ExternalLink className="h-3 w-3 opacity-70" />
          </button>
        )}
      </div>

      {/* Portal 3-Tab Manajemen Akun Mandiri (Terkunci ke Akun Pengguna Aktif) */}
      <SelfServiceAccountPortal
        lockedUser={currentUser}
        initialTab="ganti_sandi"
        gateway={gateway}
        onSnapshotUpdated={onSnapshotUpdated}
        onNotificationLogged={onNotificationLogged}
        onToast={onToast}
      />
    </div>
  );
};
