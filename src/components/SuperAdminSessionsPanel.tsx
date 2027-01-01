import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Globe,
  Laptop,
  LogOut,
  MonitorSmartphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Tablet,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import type { SuperAdminSessionItem } from '../types/sapadai';
import { AppModal } from './AppModal';
import { SmartLoader } from './SmartLoader';

interface SuperAdminSessionsPanelProps {
  sessionToken?: string;
  currentSessionId?: string;
  onForceLocalLogout: (reason?: string) => void;
  onToast: (msg: string) => void;
}

type RevokeTarget =
  | { mode: 'single'; session: SuperAdminSessionItem }
  | { mode: 'all_others'; count: number };

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const SuperAdminSessionsPanel: React.FC<SuperAdminSessionsPanelProps> = ({
  sessionToken = '',
  currentSessionId = '',
  onForceLocalLogout,
  onToast,
}) => {
  const [sessions, setSessions] = useState<SuperAdminSessionItem[]>([]);
  const [otpWaMasked, setOtpWaMasked] = useState('62853••••0658');
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all');

  // Revoke OTP modal state
  const [revokeTarget, setRevokeTarget] = useState<RevokeTarget | null>(null);
  const [revokeStep, setRevokeStep] = useState<'confirm' | 'otp'>('confirm');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [confirmingRevoke, setConfirmingRevoke] = useState(false);
  const [revokeChallengeId, setRevokeChallengeId] = useState('');
  const [revokeMaskedWa, setRevokeMaskedWa] = useState('62853••••0658');
  const [revokeExpiresAtMs, setRevokeExpiresAtMs] = useState(0);
  const [revokeRemainingSec, setRevokeRemainingSec] = useState(0);
  const [revokeOtp, setRevokeOtp] = useState('');
  const [revokeError, setRevokeError] = useState('');
  const otpInputRef = useRef<HTMLInputElement | null>(null);

  const loadSessions = useCallback(async () => {
    if (!sessionToken.trim()) {
      setErrorMsg('Token sesi Super Admin belum tersedia. Silakan masuk ulang dengan OTP WhatsApp.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const res = await apiService.listSuperAdminSessions(sessionToken);
      if (res.revoked) {
        onForceLocalLogout(res.error || 'Sesi Super Admin di perangkat ini telah dikeluarkan.');
        return;
      }
      if (!res.ok) {
        setErrorMsg(res.error || 'Gagal memuat riwayat perangkat Super Admin.');
        return;
      }
      setSessions(res.sessions);
      if (res.otpWaMasked) setOtpWaMasked(res.otpWaMasked);
    } finally {
      setLoading(false);
    }
  }, [sessionToken, onForceLocalLogout]);

  useEffect(() => {
    void loadSessions();
  }, [loadSessions]);

  useEffect(() => {
    if (!revokeTarget || revokeStep !== 'otp' || !revokeExpiresAtMs) {
      setRevokeRemainingSec(0);
      return;
    }
    const tick = () => {
      setRevokeRemainingSec(Math.max(0, Math.ceil((revokeExpiresAtMs - Date.now()) / 1000)));
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [revokeTarget, revokeStep, revokeExpiresAtMs]);

  useEffect(() => {
    if (revokeTarget && revokeStep === 'otp' && otpInputRef.current) {
      window.setTimeout(() => otpInputRef.current?.focus(), 80);
    }
  }, [revokeTarget, revokeStep]);

  const stats = useMemo(() => {
    const active = sessions.filter((s) => s.status === 'active');
    const otherActive = active.filter(
      (s) => !s.isCurrent && (!currentSessionId || s.sessionId !== currentSessionId)
    );
    const inactive = sessions.filter((s) => s.status !== 'active');
    return {
      total: sessions.length,
      activeCount: active.length,
      otherActiveCount: otherActive.length,
      inactiveCount: inactive.length,
    };
  }, [sessions, currentSessionId]);

  const filteredSessions = useMemo(() => {
    if (statusFilter === 'active') return sessions.filter((s) => s.status === 'active');
    if (statusFilter === 'inactive') return sessions.filter((s) => s.status !== 'active');
    return sessions;
  }, [sessions, statusFilter]);

  const openRevokeModal = (target: RevokeTarget) => {
    setRevokeTarget(target);
    setRevokeStep('confirm');
    setRevokeChallengeId('');
    setRevokeOtp('');
    setRevokeError('');
    setRevokeExpiresAtMs(0);
  };

  const closeRevokeModal = () => {
    if (sendingOtp || confirmingRevoke) return;
    setRevokeTarget(null);
    setRevokeStep('confirm');
    setRevokeChallengeId('');
    setRevokeOtp('');
    setRevokeError('');
  };

  const handleRequestRevokeOtp = async () => {
    if (!revokeTarget || !sessionToken.trim()) return;
    setSendingOtp(true);
    setRevokeError('');
    try {
      const res = await apiService.requestSuperAdminRevokeOtp(
        sessionToken,
        revokeTarget.mode === 'all_others'
          ? { revokeAllOthers: true }
          : { targetSessionId: revokeTarget.session.sessionId }
      );
      if (res.revoked) {
        closeRevokeModal();
        onForceLocalLogout(res.error || 'Sesi Super Admin Anda telah berakhir.');
        return;
      }
      if (!res.ok || !res.challengeId) {
        setRevokeError(res.error || 'Gagal mengirim OTP konfirmasi ke WhatsApp.');
        return;
      }
      setRevokeChallengeId(res.challengeId);
      setRevokeMaskedWa(res.maskedWa || otpWaMasked);
      setRevokeExpiresAtMs(res.expiresAtMs || Date.now() + (res.ttlSeconds || 300) * 1000);
      setRevokeOtp('');
      setRevokeStep('otp');
      onToast(`Kode OTP konfirmasi telah dikirim ke WhatsApp ${res.maskedWa || otpWaMasked}.`);
    } finally {
      setSendingOtp(false);
    }
  };

  const handleConfirmRevoke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revokeChallengeId || !sessionToken.trim()) return;
    const cleanOtp = revokeOtp.replace(/\D+/g, '');
    if (cleanOtp.length !== 6) {
      setRevokeError('Masukkan 6 digit angka kode OTP dari WhatsApp.');
      return;
    }
    if (revokeRemainingSec <= 0) {
      setRevokeError('Kode OTP sudah kedaluwarsa. Kirim ulang OTP untuk melanjutkan.');
      return;
    }
    setConfirmingRevoke(true);
    setRevokeError('');
    try {
      const res = await apiService.confirmSuperAdminRevokeSession(
        sessionToken,
        revokeChallengeId,
        cleanOtp
      );
      if (res.revoked) {
        closeRevokeModal();
        onForceLocalLogout(res.error || 'Sesi Super Admin Anda telah berakhir.');
        return;
      }
      if (!res.ok) {
        setRevokeError(res.error || 'Kode OTP tidak sesuai.');
        return;
      }
      if (Array.isArray(res.sessions)) {
        setSessions(res.sessions);
      } else {
        void loadSessions();
      }
      const count = res.revokedCount || 1;
      setRevokeTarget(null);
      setRevokeChallengeId('');
      setRevokeOtp('');
      if (res.selfRevoked) {
        onForceLocalLogout('Perangkat ini telah dikeluarkan dari akun Super Admin.');
      } else {
        onToast(`${count} perangkat Super Admin berhasil dikeluarkan secara paksa.`);
      }
    } finally {
      setConfirmingRevoke(false);
    }
  };

  const renderDeviceIcon = (type: SuperAdminSessionItem['deviceType']) => {
    if (type === 'mobile') return <Smartphone className="h-5 w-5" />;
    if (type === 'tablet') return <Tablet className="h-5 w-5" />;
    return <Laptop className="h-5 w-5" />;
  };

  return (
    <div className="space-y-4">
      {/* Header Security Banner */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3">
            <div
              className="h-11 w-11 rounded-2xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <MonitorSmartphone className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h2
                  className="text-base font-extrabold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Keamanan &amp; Perangkat Login Super Admin
                </h2>
                <span
                  className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold"
                  style={{
                    backgroundColor: 'rgba(16, 185, 129, 0.14)',
                    color: '#047857',
                  }}
                >
                  <ShieldCheck className="h-3 w-3" />
                  <span>2FA OTP WA Aktif</span>
                </span>
              </div>
              <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Setiap login Super Admin dan pengeluaran perangkat wajib verifikasi OTP 6 digit ke
                WhatsApp resmi <strong className="font-mono-code">{otpWaMasked}</strong>. Akun Super
                Admin tidak pernah disimpan pada riwayat 1-klik perangkat.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void loadSessions()}
              disabled={loading}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            {stats.otherActiveCount > 0 && (
              <button
                type="button"
                onClick={() =>
                  openRevokeModal({ mode: 'all_others', count: stats.otherActiveCount })
                }
                className="inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer border transition-colors"
                style={{
                  backgroundColor: 'var(--semantic-error-bg)',
                  borderColor: 'var(--semantic-error-border)',
                  color: 'var(--semantic-error-text)',
                }}
              >
                <LogOut className="h-3.5 w-3.5" />
                <span>Keluarkan Semua Perangkat Lain ({stats.otherActiveCount})</span>
              </button>
            )}
          </div>
        </div>

        {/* Summary KPI Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div className="surface-muted p-3.5 rounded-xl">
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Perangkat Aktif Saat Ini
            </p>
            <p
              className="text-2xl font-extrabold mt-0.5 tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {stats.activeCount}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {stats.otherActiveCount > 0
                ? `${stats.otherActiveCount} perangkat selain perangkat ini`
                : 'Hanya perangkat ini yang aktif'}
            </p>
          </div>

          <div className="surface-muted p-3.5 rounded-xl">
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Total Riwayat Login Tercatat
            </p>
            <p
              className="text-2xl font-extrabold mt-0.5 tabular-nums"
              style={{ color: 'var(--text-primary)' }}
            >
              {stats.total}
            </p>
            <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Menyimpan hingga 60 riwayat sesi terakhir
            </p>
          </div>

          <div className="surface-muted p-3.5 rounded-xl">
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Nomor WhatsApp OTP Resmi
            </p>
            <p
              className="text-base font-extrabold font-mono-code mt-1"
              style={{ color: 'var(--text-primary)' }}
            >
              {otpWaMasked}
            </p>
            <p className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
              Digunakan untuk OTP login &amp; keluarkan perangkat
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Sessions List */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Daftar Perangkat &amp; Riwayat Login
            </h3>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Perangkat yang dikeluarkan akan langsung terputus otomatis dari akun Super Admin.
            </p>
          </div>

          <div
            className="inline-flex items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {(
              [
                { id: 'all', label: `Semua (${stats.total})` },
                { id: 'active', label: `Aktif (${stats.activeCount})` },
                { id: 'inactive', label: `Selesai / Dikeluarkan (${stats.inactiveCount})` },
              ] as const
            ).map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setStatusFilter(opt.id)}
                className="px-2.5 py-1.5 rounded-lg text-[11px] font-bold transition-colors cursor-pointer"
                style={{
                  backgroundColor: statusFilter === opt.id ? 'var(--bg-surface)' : 'transparent',
                  color:
                    statusFilter === opt.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        {errorMsg && (
          <div
            className="rounded-xl border px-3.5 py-3 text-xs font-semibold flex items-start gap-2"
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

        {loading && sessions.length === 0 ? (
          <div className="py-10 flex items-center justify-center">
            <SmartLoader size="sm" label="Memuat daftar perangkat Super Admin..." />
          </div>
        ) : filteredSessions.length === 0 ? (
          <div
            className="rounded-2xl border border-dashed p-8 text-center space-y-1.5"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Belum ada data sesi pada filter ini
            </p>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Riwayat perangkat akan tercatat otomatis setiap kali Super Admin masuk menggunakan OTP
              WhatsApp.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {filteredSessions.map((item) => {
              const isCurrent =
                Boolean(item.isCurrent) ||
                (Boolean(currentSessionId) && item.sessionId === currentSessionId);
              const isActive = item.status === 'active';
              const isRevoked = item.status === 'revoked';

              return (
                <div
                  key={item.sessionId}
                  className="rounded-2xl border p-3.5 sm:p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors"
                  style={{
                    backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-start gap-3 min-w-0 flex-1">
                    <div
                      className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
                      style={{
                        backgroundColor: isActive
                          ? 'var(--bg-surface)'
                          : 'var(--bg-surface-muted)',
                        color: isActive ? 'var(--accent-primary)' : 'var(--text-muted)',
                      }}
                    >
                      {renderDeviceIcon(item.deviceType)}
                    </div>

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <p
                          className="text-xs sm:text-sm font-extrabold break-words"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {item.deviceName || 'Perangkat Tidak Dikenal'}
                        </p>
                        {isCurrent && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: '#ffffff',
                            }}
                          >
                            <CheckCircle2 className="h-3 w-3" />
                            <span>Perangkat Ini</span>
                          </span>
                        )}
                        {isActive ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: 'rgba(16, 185, 129, 0.14)',
                              color: '#047857',
                            }}
                          >
                            <span>Aktif</span>
                          </span>
                        ) : isRevoked ? (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: 'var(--semantic-error-bg)',
                              color: 'var(--semantic-error-text)',
                            }}
                          >
                            <span>Dikeluarkan</span>
                          </span>
                        ) : (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: 'var(--bg-surface-muted)',
                              color: 'var(--text-muted)',
                            }}
                          >
                            <span>Keluar Normal</span>
                          </span>
                        )}
                        {item.isPwa && (
                          <span
                            className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold border"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span>Aplikasi Terpasang</span>
                          </span>
                        )}
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <span className="inline-flex items-center gap-1">
                          <Globe className="h-3 w-3 opacity-70" />
                          <span>
                            {item.browser} · {item.os}
                            {item.screenSize ? ` (${item.screenSize})` : ''}
                          </span>
                        </span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-3 w-3 opacity-70" />
                          <span>Masuk: {item.loginAt || '-'}</span>
                        </span>
                        <span>Aktivitas terakhir: {item.lastActiveAt || '-'}</span>
                      </div>

                      <div
                        className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] font-mono-code"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        <span>ID Sesi: {item.sessionId}</span>
                        {item.loginMethod && (
                          <span>
                            Via: {item.loginMethod === 'email' ? 'Email' : 'WhatsApp'}
                          </span>
                        )}
                        {!isActive && item.revokedAt && (
                          <span>
                            {isRevoked ? 'Dikeluarkan' : 'Keluar'}: {item.revokedAt}
                          </span>
                        )}
                      </div>

                      {!isActive && item.revokedReason && (
                        <p className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                          Keterangan: {item.revokedReason}
                        </p>
                      )}
                    </div>
                  </div>

                  {isActive && (
                    <div className="shrink-0">
                      <button
                        type="button"
                        onClick={() => openRevokeModal({ mode: 'single', session: item })}
                        className="inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer border transition-colors"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--semantic-error-border)',
                          color: 'var(--semantic-error-text)',
                        }}
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>{isCurrent ? 'Keluarkan Perangkat Ini (OTP)' : 'Keluarkan (OTP)'}</span>
                      </button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Modal Konfirmasi & OTP Pengeluaran Perangkat */}
      <AppModal
        open={Boolean(revokeTarget)}
        onClose={closeRevokeModal}
        maxWidthClass="max-w-md"
        title={
          revokeStep === 'confirm'
            ? 'Konfirmasi Keluarkan Perangkat'
            : 'Verifikasi OTP Keluarkan Perangkat'
        }
        subtitle={
          revokeStep === 'confirm'
            ? 'Tindakan ini memerlukan verifikasi OTP ke WhatsApp resmi Super Admin'
            : `Masukkan 6 digit OTP yang dikirim ke WhatsApp ${revokeMaskedWa}`
        }
      >
        {revokeTarget && (
          <div className="space-y-4">
            <div
              className="rounded-xl border p-3.5 flex items-start gap-3"
              style={{
                backgroundColor: 'var(--semantic-error-bg)',
                borderColor: 'var(--semantic-error-border)',
                color: 'var(--semantic-error-text)',
              }}
            >
              <ShieldAlert className="h-5 w-5 shrink-0 mt-0.5" />
              <div className="text-xs leading-relaxed space-y-1">
                {revokeTarget.mode === 'all_others' ? (
                  <>
                    <p className="font-extrabold">
                      Keluarkan semua perangkat lain ({revokeTarget.count} sesi aktif)?
                    </p>
                    <p>
                      Seluruh HP, tablet, atau komputer lain yang sedang login ke akun Super Admin
                      akan langsung terputus dan harus login ulang dengan sandi + OTP WhatsApp.
                    </p>
                  </>
                ) : (
                  <>
                    <p className="font-extrabold">Keluarkan perangkat berikut?</p>
                    <p className="font-bold">{revokeTarget.session.deviceName}</p>
                    <p className="font-mono-code text-[11px]">
                      ID Sesi: {revokeTarget.session.sessionId} · Masuk:{' '}
                      {revokeTarget.session.loginAt}
                    </p>
                  </>
                )}
              </div>
            </div>

            {revokeError && (
              <div
                className="rounded-xl border px-3 py-2.5 text-xs font-semibold flex items-start gap-2"
                style={{
                  backgroundColor: 'var(--semantic-error-bg)',
                  borderColor: 'var(--semantic-error-border)',
                  color: 'var(--semantic-error-text)',
                }}
              >
                <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
                <span>{revokeError}</span>
              </div>
            )}

            {revokeStep === 'confirm' ? (
              <div className="space-y-3">
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Untuk memastikan hanya pemegang nomor resmi yang dapat mengeluarkan perangkat,
                  sistem akan mengirimkan <strong>kode OTP 6 digit</strong> ke WhatsApp{' '}
                  <strong className="font-mono-code">{otpWaMasked}</strong>.
                </p>
                <div className="flex items-center justify-end gap-2 pt-1">
                  <button
                    type="button"
                    onClick={closeRevokeModal}
                    disabled={sendingOtp}
                    className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                  >
                    Batal
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleRequestRevokeOtp()}
                    disabled={sendingOtp}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {sendingOtp ? (
                      <SmartLoader size="xs" inline tone="inherit" label="Mengirim OTP..." />
                    ) : (
                      <>
                        <ShieldCheck className="h-4 w-4" />
                        <span>Kirim Kode OTP ke WhatsApp</span>
                      </>
                    )}
                  </button>
                </div>
              </div>
            ) : (
              <form onSubmit={handleConfirmRevoke} className="space-y-4">
                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Masukkan 6 Digit Kode OTP
                    </label>
                    <span
                      className="inline-flex items-center gap-1 text-[11px] font-mono-code font-bold"
                      style={{
                        color:
                          revokeRemainingSec > 60
                            ? 'var(--accent-primary)'
                            : 'var(--semantic-error-text)',
                      }}
                    >
                      <Clock className="h-3 w-3" />
                      <span>
                        {revokeRemainingSec > 0
                          ? `Berlaku ${formatCountdown(revokeRemainingSec)}`
                          : 'Kedaluwarsa'}
                      </span>
                    </span>
                  </div>
                  <input
                    ref={otpInputRef}
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    value={revokeOtp}
                    onChange={(e) => {
                      setRevokeOtp(e.target.value.replace(/\D+/g, '').slice(0, 6));
                      if (revokeError) setRevokeError('');
                    }}
                    placeholder="• • • • • •"
                    className="input-field w-full px-4 py-3 text-center text-xl font-extrabold font-mono-code tracking-[0.45em]"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => void handleRequestRevokeOtp()}
                    disabled={sendingOtp || confirmingRevoke}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-55"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${sendingOtp ? 'animate-spin' : ''}`} />
                    <span>{sendingOtp ? 'Mengirim...' : 'Kirim Ulang OTP'}</span>
                  </button>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={closeRevokeModal}
                      disabled={confirmingRevoke}
                      className="btn-secondary rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      Batal
                    </button>
                    <button
                      type="submit"
                      disabled={confirmingRevoke || revokeOtp.length !== 6}
                      className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-55"
                      style={{
                        backgroundColor: '#dc2626',
                        color: '#ffffff',
                      }}
                    >
                      {confirmingRevoke ? (
                        <SmartLoader size="xs" inline tone="inherit" label="Mengeluarkan..." />
                      ) : (
                        <>
                          <LogOut className="h-3.5 w-3.5" />
                          <span>Konfirmasi &amp; Keluarkan</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </form>
            )}
          </div>
        )}
      </AppModal>
    </div>
  );
};
