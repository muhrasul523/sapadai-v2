import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Clock,
  KeyRound,
  Lock,
  Mail,
  MessageCircle,
  Send,
  Shield,
  UserCheck,
  Users,
  X,
} from 'lucide-react';
import {
  DEFAULT_EMAIL_ALIAS,
  requestPasswordOtpToken,
  verifyPasswordOtpToken,
} from '../services/notificationService';
import type {
  NotificationLogEntry,
  UserAccount,
  UserRole,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import { BrandMark } from './BrandMark';
import { SmartLoader } from './SmartLoader';
import { SMOOTH_EASE, SmoothTabPanel } from './SmoothTransition';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  users: UserAccount[];
  currentRole: UserRole;
  gateway?: Partial<WaGatewaySettings>;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onPasswordResetSuccess?: (userId: string) => void;
  onSelectSession: (role: UserRole, userId?: string) => void;
}

const DEMO_ROLES: {
  role: UserRole;
  label: string;
  userId?: string;
  multiNote?: string;
  desc: string;
}[] = [
  {
    role: 'super_admin',
    label: 'Super Admin',
    userId: 'SUP-001',
    multiNote: 'Multi-Role: Super Admin · Admin · Dai',
    desc: 'Kendali penuh: Gateway Wapisender, Grup WA Anti-Ban, Cek Nomor, AI RAG, Kuota, Code.gs, & SK.',
  },
  {
    role: 'admin',
    label: 'Admin (Lajnah Dai - Ikhwan)',
    userId: 'ADM-001',
    multiNote: 'Multi-Role: Admin · Dai',
    desc: 'Kelola & verifikasi data Dai (Ikhwan), nilai kinerja, kafalah, & bisa pindah cepat ke akses Dai.',
  },
  {
    role: 'admin_muslimah',
    label: 'Admin Muslimah',
    userId: 'ADM-M01',
    multiNote: 'Multi-Role: Admin Muslimah · Daiyah',
    desc: 'Scope khusus Daiyah (Akhwat) & bisa berpindah cepat ke peran Daiyah dari top bar.',
  },
  {
    role: 'dai',
    label: 'Dai Utusan',
    userId: 'DAI-2024-001',
    desc: 'Ust. Muhammad Arifuddin (Kab. Sigi) — kirim laporan, cek kafalah, ajukan izin.',
  },
  {
    role: 'daiyah',
    label: 'Daiyah Utusan',
    userId: 'DYT-2024-001',
    desc: 'Ustadzah Fathimah Az-Zahra (Kota Kendari) — layanan mandiri khusus Daiyah.',
  },
  {
    role: 'public',
    label: 'Publik (Tanpa Login)',
    desc: 'Halaman informasi publik SAPADAI, dokumen publik, & narahubung resmi.',
  },
];

function formatCountdown(seconds: number): string {
  const safe = Math.max(0, seconds);
  const mins = Math.floor(safe / 60);
  const secs = safe % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  users,
  currentRole,
  gateway,
  onNotificationLogged,
  onPasswordResetSuccess,
  onSelectSession,
}) => {
  const [tab, setTab] = useState<'credentials' | 'role' | 'forgot'>('credentials');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Forgot Password 5-Minute Dual-Channel Token (WA + Email)
  const [forgotQuery, setForgotQuery] = useState('');
  const [forgotUser, setForgotUser] = useState<UserAccount | null>(null);
  const [forgotOtp, setForgotOtp] = useState('');
  const [forgotNewPass, setForgotNewPass] = useState('');
  const [forgotError, setForgotError] = useState('');
  const [sendingOtp, setSendingOtp] = useState(false);
  const [verifyingOtp, setVerifyingOtp] = useState(false);
  const [otpExpiresAtMs, setOtpExpiresAtMs] = useState<number | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [previewOtp, setPreviewOtp] = useState<string | null>(null);
  const [resetSuccessMsg, setResetSuccessMsg] = useState('');

  const senderAlias = gateway?.emailSenderAlias || DEFAULT_EMAIL_ALIAS;

  useEffect(() => {
    if (!otpExpiresAtMs) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const left = Math.max(0, Math.ceil((otpExpiresAtMs - Date.now()) / 1000));
      setRemainingSec(left);
      if (left === 0) setPreviewOtp(null);
    };
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [otpExpiresAtMs]);

  const handleCredentialLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const rawId = identifier.trim();
    const rawPass = password.trim();

    if (rawId === '.' || (rawId === '' && rawPass === '.')) {
      const sup = users.find((u) => u.roles?.includes('super_admin') || u.role === 'super_admin');
      onSelectSession('super_admin', sup?.id || 'SUP-001');
      setIdentifier('');
      setPassword('');
      onClose();
      return;
    }

    const query = rawId.toLowerCase();
    const normWa = normalizeWhatsApp(rawId);
    const matched = users.find(
      (u) =>
        u.id.toLowerCase() === query ||
        u.email.toLowerCase() === query ||
        (normWa && u.whatsapp === normWa)
    );
    if (!matched) {
      setErrorMsg('ID Dai/Daiyah, Email, atau Nomor WhatsApp tidak ditemukan. (Tips Super Admin: ketik "." saja)');
      return;
    }
    if (rawPass !== '.' && rawPass.length < 1) {
      setErrorMsg('Masukkan kata sandi akun Anda (atau ketik "." untuk simulasi).');
      return;
    }
    onSelectSession(matched.role, matched.id);
    setIdentifier('');
    setPassword('');
    onClose();
  };

  const handleRequestForgotToken = async (e: React.FormEvent) => {
    e.preventDefault();
    setForgotError('');
    setResetSuccessMsg('');
    const q = forgotQuery.trim().toLowerCase();
    const normWa = normalizeWhatsApp(forgotQuery);
    const matched = users.find(
      (u) =>
        u.id.toLowerCase() === q ||
        u.email.toLowerCase() === q ||
        (normWa && u.whatsapp === normWa)
    );
    if (!matched) {
      setForgotError('Akun tidak ditemukan. Masukkan ID (mis. DAI-2024-001), nomor WA, atau email terdaftar.');
      return;
    }

    setSendingOtp(true);
    const res = await requestPasswordOtpToken(matched, 'lupa_sandi', gateway);
    setSendingOtp(false);
    setForgotUser(matched);
    setOtpExpiresAtMs(res.expiresAtMs);
    setPreviewOtp(res.previewCode || null);
    onNotificationLogged?.(res.logEntry);
  };

  const handleConfirmForgotReset = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!forgotUser) return;
    setForgotError('');
    if (remainingSec <= 0) {
      setForgotError('Token sudah kedaluwarsa (batas 5 menit). Kirim ulang token baru.');
      return;
    }
    if (forgotNewPass.length < 8) {
      setForgotError('Kata sandi baru minimal 8 karakter.');
      return;
    }
    setVerifyingOtp(true);
    const check = await verifyPasswordOtpToken(forgotUser.id, forgotOtp, forgotNewPass);
    setVerifyingOtp(false);
    if (!check.ok) {
      setForgotError(check.message);
      return;
    }
    setResetSuccessMsg(
      `Kata sandi akun ${forgotUser.id} berhasil diperbarui. Notifikasi konfirmasi dikirim ke WA & Email (${senderAlias}).`
    );
    setForgotOtp('');
    setForgotNewPass('');
    setOtpExpiresAtMs(null);
    setPreviewOtp(null);
    onPasswordResetSuccess?.(forgotUser.id);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: SMOOTH_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-labelledby="login-modal-title"
          onClick={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 20, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.97 }}
            transition={{ duration: 0.26, ease: SMOOTH_EASE }}
            className="surface-card w-full max-w-2xl p-6 my-6"
          >
            <div className="flex items-start justify-between gap-4">
              <div className="flex items-center gap-3">
                <BrandMark size={42} />
                <div>
                  <h2 id="login-modal-title" className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
                    Portal Akses SAPADAI
                  </h2>
                  <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Login Super Admin cukup ketik titik <span className="font-mono-code font-bold">&quot;.&quot;</span> atau pilih simulasi 6 role
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                className="p-1.5 rounded-lg hover:opacity-75 cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Tutup dialog masuk"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            {/* Segmented Control */}
            <div
              className="mt-5 flex items-center gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setTab('credentials')}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'credentials' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: tab === 'credentials' ? 'var(--bg-surface)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <Lock className="h-3.5 w-3.5" />
                <span>Login ID / Titik &quot;.&quot;</span>
              </button>
              <button
                type="button"
                onClick={() => setTab('role')}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'role' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: tab === 'role' ? 'var(--bg-surface)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <Users className="h-3.5 w-3.5" />
                <span>Simulasi 6 Role</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setTab('forgot');
                  setForgotError('');
                  setResetSuccessMsg('');
                }}
                className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                  tab === 'forgot' ? 'shadow-xs' : 'opacity-75 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: tab === 'forgot' ? 'var(--bg-surface)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                <span>Reset Token 5m</span>
              </button>
            </div>

            <SmoothTabPanel tabKey={tab} className="mt-5">
              {tab === 'credentials' && (
                <form onSubmit={handleCredentialLogin} className="space-y-4">
                  <div className="surface-muted p-3.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Akses cepat <strong>Super Admin</strong>: ketik tanda titik <span className="font-mono-code font-bold">.</span> pada kolom ID atau klik tombol di samping.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        onSelectSession('super_admin', 'SUP-001');
                        onClose();
                      }}
                      className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                      style={{
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      Masuk Cepat (.)
                    </button>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      ID Dai/Daiyah, WhatsApp (628...), atau titik &quot;.&quot; (Super Admin)
                    </label>
                    <input
                      type="text"
                      value={identifier}
                      onChange={(e) => setIdentifier(e.target.value)}
                      placeholder='Ketik "." untuk Super Admin, atau DAI-2024-001 / ADM-001'
                      className="input-field w-full px-3.5 py-2.5 text-sm"
                      required
                    />
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Akun Multi-Role contoh: <span className="font-mono-code">SUP-001</span> (Super Admin + Admin + Dai),{' '}
                      <span className="font-mono-code">ADM-001</span> (Admin + Dai),{' '}
                      <span className="font-mono-code">ADM-M01</span> (Admin Muslimah + Daiyah).
                    </p>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Kata Sandi (opsional jika login Super Admin pakai titik &quot;.&quot;)
                    </label>
                    <input
                      type="password"
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder='Ketik "." atau kata sandi akun'
                      className="input-field w-full px-3.5 py-2.5 text-sm"
                    />
                  </div>

                  {errorMsg && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-400">{errorMsg}</p>
                  )}

                  <div className="flex items-center justify-between pt-2">
                    <button
                      type="button"
                      onClick={() => setTab('forgot')}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Lupa sandi? Kirim Token 5 Menit
                    </button>
                    <button
                      type="submit"
                      className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      <UserCheck className="h-4 w-4" />
                      <span>Masuk ke SAPADAI</span>
                    </button>
                  </div>
                </form>
              )}

              {tab === 'role' && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {DEMO_ROLES.map((item) => {
                    const isCurrent = currentRole === item.role;
                    return (
                      <button
                        key={item.role}
                        type="button"
                        onClick={() => {
                          onSelectSession(item.role, item.userId);
                          onClose();
                        }}
                        className="text-left rounded-xl border p-4 transition-all cursor-pointer hover:border-teal-600/60"
                        style={{
                          borderColor: isCurrent ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: isCurrent ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                            {item.label}
                          </span>
                          {isCurrent ? (
                            <span
                              className="text-[11px] font-semibold"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              Aktif
                            </span>
                          ) : (
                            <ArrowRight className="h-3.5 w-3.5 opacity-60" style={{ color: 'var(--text-muted)' }} />
                          )}
                        </div>
                        {item.userId && (
                          <p className="mt-1 font-mono-code text-[11px]" style={{ color: 'var(--accent-secondary)' }}>
                            ID: {item.userId}
                          </p>
                        )}
                        {item.multiNote && (
                          <p className="mt-0.5 text-[11px] font-semibold" style={{ color: 'var(--accent-gold)' }}>
                            {item.multiNote}
                          </p>
                        )}
                        <p className="mt-1.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                          {item.desc}
                        </p>
                      </button>
                    );
                  })}
                </div>
              )}

              {tab === 'forgot' && (
                <div className="space-y-4">
                  <form onSubmit={handleRequestForgotToken} className="space-y-3">
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Masukkan ID Dai/Daiyah, nomor WhatsApp, atau Email terdaftar. Sistem akan mengirim{' '}
                      <strong>token 6 digit yang berlaku 5 menit</strong> sekaligus ke WhatsApp (Wapisender) dan Email (alias{' '}
                      <span className="font-mono-code font-semibold">{senderAlias}</span>).
                    </p>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={forgotQuery}
                        onChange={(e) => setForgotQuery(e.target.value)}
                        placeholder="Contoh: DAI-2024-001 atau 082188901101"
                        className="input-field flex-1 px-3.5 py-2.5 text-sm"
                        required
                      />
                      <button
                        type="submit"
                        disabled={sendingOtp}
                        className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim Token 5 Menit</span>
                      </button>
                    </div>
                  </form>

                  {sendingOtp && (
                    <SmartLoader
                      userId={forgotQuery || 'GUEST'}
                      context="otp"
                      size="sm"
                      label={`Mengirim token 5 menit ke WA & Email (${senderAlias})...`}
                    />
                  )}

                  {forgotUser && remainingSec > 0 && (
                    <form onSubmit={handleConfirmForgotReset} className="surface-muted p-4 space-y-3 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          Token Terkirim ke {forgotUser.namaLengkap}
                        </div>
                        <span
                          className="inline-flex items-center gap-1 font-bold tabular-nums"
                          style={{ color: remainingSec <= 60 ? 'var(--status-danger)' : 'var(--accent-primary)' }}
                        >
                          <Clock className="h-3.5 w-3.5" />
                          <span>Sisa {formatCountdown(remainingSec)}</span>
                        </span>
                      </div>

                      <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        <span className="inline-flex items-center gap-1">
                          <MessageCircle className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                          WA: <span className="font-mono-code">{forgotUser.whatsapp}</span>
                        </span>
                        <span>·</span>
                        <span className="inline-flex items-center gap-1">
                          <Mail className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                          Email: <span className="font-mono-code">{forgotUser.email}</span>
                        </span>
                      </div>

                      {previewOtp && (
                        <div className="rounded-lg border px-3 py-2 text-[11px]" style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}>
                          Kode Simulasi Lokal:{' '}
                          <span className="font-mono-code font-extrabold text-sm tracking-widest" style={{ color: 'var(--accent-primary)' }}>
                            {previewOtp}
                          </span>
                        </div>
                      )}

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                        <input
                          type="text"
                          inputMode="numeric"
                          maxLength={6}
                          value={forgotOtp}
                          onChange={(e) => setForgotOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
                          placeholder="Masukkan 6 digit token"
                          className="input-field px-3 py-2 text-sm font-mono-code tracking-widest"
                          required
                        />
                        <input
                          type="password"
                          value={forgotNewPass}
                          onChange={(e) => setForgotNewPass(e.target.value)}
                          placeholder="Kata sandi baru (min. 8 karakter)"
                          className="input-field px-3 py-2 text-sm"
                          required
                        />
                      </div>

                      <button
                        type="submit"
                        disabled={verifyingOtp}
                        className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
                      >
                        {verifyingOtp ? (
                          <SmartLoader userId={forgotUser.id} context="otp" size="sm" label="Memverifikasi..." />
                        ) : (
                          <>
                            <Shield className="h-3.5 w-3.5" />
                            <span>Verifikasi Token &amp; Reset Sandi</span>
                          </>
                        )}
                      </button>
                    </form>
                  )}

                  {forgotError && <p className="text-xs font-medium text-red-600 dark:text-red-400">{forgotError}</p>}

                  {resetSuccessMsg && (
                    <div className="surface-muted p-4 text-xs font-semibold" style={{ color: 'var(--status-success)' }}>
                      {resetSuccessMsg}
                    </div>
                  )}
                </div>
              )}
            </SmoothTabPanel>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
