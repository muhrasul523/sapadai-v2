import React, { useCallback, useEffect, useState } from 'react';
import {
  ArrowRight,
  CheckCircle2,
  Clock,
  ExternalLink,
  History,
  Mail,
  MessageCircle,
  RefreshCw,
  ShieldAlert,
  UserPen,
} from 'lucide-react';
import { SyariAvatar } from '../components/BrandMark';
import { SelfServiceAccountPortal } from '../components/SelfServiceAccountPortal';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import type {
  AccountEditHistoryItem,
  MenuKey,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { formatDateId, normalizeWhatsApp, roleLabel } from '../utils/formatters';

interface AccountManagementProps {
  currentUser: UserAccount;
  isMaintenanceReadOnly?: boolean;
  gateway?: Partial<WaGatewaySettings>;
  onSnapshotUpdated?: (snapshot: SapadaiStateSnapshot) => void;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onNavigate?: (menu: MenuKey) => void;
  onToast: (msg: string) => void;
}

/**
 * Menu Akun Dai — Khusus Dai & Daiyah (Layanan Mandiri Akun Sendiri).
 * Mendukung 3 layanan inti: Ganti WA (+ Sandi), Ganti / Lupa Kata Sandi, Cek Akun,
 * serta menampilkan Riwayat Perubahan Akun milik sendiri.
 */
export const AccountManagementView: React.FC<AccountManagementProps> = ({
  currentUser,
  isMaintenanceReadOnly = false,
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

  const [historyItems, setHistoryItems] = useState<AccountEditHistoryItem[]>(() =>
    apiService.loadCachedAccountEditHistory(currentUser.id)
  );
  const [historyLoading, setHistoryLoading] = useState(false);

  const loadMyHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const res = await apiService.listAccountEditHistory({
        daiId: currentUser.id,
        limit: 100,
        actor: {
          id: currentUser.id,
          name: currentUser.namaLengkap,
          role: currentUser.role,
        },
      });
      if (res.ok) {
        setHistoryItems(res.items);
      }
    } finally {
      setHistoryLoading(false);
    }
  }, [currentUser.id, currentUser.namaLengkap, currentUser.role]);

  useEffect(() => {
    loadMyHistory();
  }, [loadMyHistory]);

  const handleWrappedSnapshotUpdated = useCallback(
    (snap: SapadaiStateSnapshot) => {
      onSnapshotUpdated?.(snap);
      void loadMyHistory();
    },
    [onSnapshotUpdated, loadMyHistory]
  );

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Manajemen Akun Dai
        </h1>
        <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
          Kelola nomor WhatsApp, ganti/reset kata sandi dengan kode verifikasi 5 menit melalui WhatsApp &amp; Email resmi{' '}
          <span className="font-mono-code font-semibold">
            {gateway?.emailSenderAlias || 'Email Resmi Lembaga'}
          </span>
          , serta pantau riwayat perubahan akun Anda.
        </p>
      </div>

      {/* Ringkasan Identitas Akun Saat Ini */}
      <div className="surface-card p-3.5 sm:p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4 min-w-0">
        <div className="flex items-start sm:items-center gap-3 sm:gap-3.5 min-w-0 flex-1">
          <SyariAvatar
            name={currentUser.namaLengkap}
            gender={currentUser.gender}
            photoUrl={currentUser.profil?.fotoWajahUrl}
            size="md"
          />
          <div className="min-w-0 flex-1 space-y-1">
            <div className="flex flex-wrap items-center gap-2 min-w-0">
              <p className="text-sm font-extrabold break-words" style={{ color: 'var(--text-primary)' }}>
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
              className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs min-w-0"
              style={{ color: 'var(--text-secondary)' }}
            >
              <span className="inline-flex items-center gap-1.5 font-mono-code tabular-nums">
                <MessageCircle className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                {currentUser.whatsapp ? normalizeWhatsApp(currentUser.whatsapp) : 'WA belum terdaftar'}
              </span>
              <span className="inline-flex items-center gap-1.5 font-mono-code min-w-0 break-all">
                <Mail className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                {currentUser.email || 'Email belum diatur'}
              </span>
            </div>
            <div
              className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
              style={{ color: 'var(--text-muted)' }}
            >
              <span
                className="inline-flex items-center gap-1 font-semibold"
                style={{ color: isActive ? 'var(--semantic-success-text)' : 'var(--semantic-error-text)' }}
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
      {isMaintenanceReadOnly ? (
        <div className="rounded-2xl border border-amber-300 bg-amber-50/80 p-5 flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center shrink-0">
            <ShieldAlert className="w-5 h-5" />
          </div>
          <div className="space-y-1">
            <p className="text-sm font-extrabold text-amber-950">
              Perubahan Akun Dinonaktifkan Sementara
            </p>
            <p className="text-xs text-amber-900/90 leading-relaxed">
              Selama masa pemeliharaan aplikasi, penggantian nomor WhatsApp dan kata sandi ditutup sementara. Anda tetap dapat melihat informasi akun dan riwayat perubahan di bawah ini.
            </p>
          </div>
        </div>
      ) : (
        <SelfServiceAccountPortal
          lockedUser={currentUser}
          initialTab="ganti_sandi"
          gateway={gateway}
          onSnapshotUpdated={handleWrappedSnapshotUpdated}
          onNotificationLogged={onNotificationLogged}
          onToast={onToast}
        />
      )}

      {/* Riwayat Edit & Perubahan Akun Milik Sendiri (03_Akun_Riwayat) */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <h2
              className="text-sm font-extrabold flex items-center gap-2"
              style={{ color: 'var(--text-primary)' }}
            >
              <History className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Riwayat Perubahan Akun Saya</span>
              <span
                className="rounded-md px-2 py-0.5 text-[11px] font-bold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-secondary)',
                }}
              >
                {historyItems.length}
              </span>
            </h2>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Catatan audit setiap perubahan nomor WA, kata sandi (terlindungi), email, maupun status akun Anda.
            </p>
          </div>
          <button
            type="button"
            disabled={historyLoading}
            onClick={loadMyHistory}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            {historyLoading ? (
              <SmartLoader size="xs" inline tone="accent" context="my-account-history" label="Memuat..." />
            ) : (
              <>
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Muat Ulang</span>
              </>
            )}
          </button>
        </div>

        {historyLoading && historyItems.length === 0 ? (
          <div className="p-8 flex justify-center">
            <SmartLoader size="md" context="my-account-history-init" label="Memuat riwayat perubahan akun..." />
          </div>
        ) : historyItems.length === 0 ? (
          <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Belum ada catatan perubahan akun yang terekam pada akun Anda.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b text-left"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Waktu</th>
                  <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Jenis Perubahan</th>
                  <th className="py-2.5 px-4 font-semibold">Data Awal → Perubahan</th>
                  <th className="py-2.5 px-4 font-semibold whitespace-nowrap">Diperbarui Oleh</th>
                </tr>
              </thead>
              <tbody>
                {historyItems.slice(0, 30).map((item) => (
                  <tr
                    key={item.id}
                    className="border-b last:border-b-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td
                      className="py-2.5 px-4 font-mono-code text-[11px] tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      <span className="inline-flex items-center gap-1">
                        <Clock className="h-3 w-3 opacity-65 shrink-0" />
                        <span>{item.timestamp || '-'}</span>
                      </span>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {item.perubahanData || '-'}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {item.sumber || '-'}
                      </div>
                    </td>
                    <td className="py-2.5 px-4">
                      <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[11px]">
                        <span
                          className="rounded-md px-2 py-0.5 line-through opacity-75"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {item.dataAwal || '-'}
                        </span>
                        <ArrowRight className="h-3 w-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        <span
                          className="rounded-md px-2 py-0.5 font-bold"
                          style={{
                            backgroundColor: 'var(--semantic-success-bg)',
                            color: 'var(--semantic-success-text)',
                          }}
                        >
                          {item.dataPerubahan || '-'}
                        </span>
                      </div>
                    </td>
                    <td className="py-2.5 px-4 whitespace-nowrap">
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {item.actorName || 'Sistem'}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {item.actorRole ? roleLabel(item.actorRole as never) || item.actorRole : '-'}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
