import React, { useState } from 'react';
import { ArrowRight, KeyRound, Lock, Shield, UserCheck, Users, X } from 'lucide-react';
import type { UserAccount, UserRole } from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import { BrandMark } from './BrandMark';

interface LoginModalProps {
  open: boolean;
  onClose: () => void;
  users: UserAccount[];
  currentRole: UserRole;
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

export const LoginModal: React.FC<LoginModalProps> = ({
  open,
  onClose,
  users,
  currentRole,
  onSelectSession,
}) => {
  const [tab, setTab] = useState<'credentials' | 'role' | 'forgot'>('credentials');
  const [identifier, setIdentifier] = useState('');
  const [password, setPassword] = useState('');
  const [errorMsg, setErrorMsg] = useState('');
  const [forgotWa, setForgotWa] = useState('');
  const [forgotSubmitted, setForgotSubmitted] = useState(false);

  if (!open) return null;

  const handleCredentialLogin = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg('');
    const rawId = identifier.trim();
    const rawPass = password.trim();

    // Login Super Admin cepat menggunakan tanda titik "." saja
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

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      <div className="surface-card w-full max-w-2xl p-6 my-6">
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
              setForgotSubmitted(false);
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
            <span>Lupa Sandi</span>
          </button>
        </div>

        {tab === 'credentials' && (
          <form onSubmit={handleCredentialLogin} className="mt-5 space-y-4">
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
                Lupa kata sandi?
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
          <div className="mt-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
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
          <div className="mt-5 space-y-4">
            {!forgotSubmitted ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setForgotSubmitted(true);
                }}
                className="space-y-4"
              >
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Masukkan nomor WhatsApp terdaftar untuk mengajukan reset kata sandi melalui
                  verifikasi WhatsApp Lajnah Dai Pusat.
                </p>
                <div>
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Nomor WhatsApp Terdaftar (otomatis 628...)
                  </label>
                  <input
                    type="text"
                    value={forgotWa}
                    onChange={(e) => setForgotWa(e.target.value)}
                    placeholder="Contoh: 082188901101"
                    className="input-field w-full px-3.5 py-2.5 text-sm"
                    required
                  />
                  {forgotWa && (
                    <p className="mt-1 text-[11px] font-mono-code" style={{ color: 'var(--accent-primary)' }}>
                      Format tersimpan: {normalizeWhatsApp(forgotWa)}
                    </p>
                  )}
                </div>
                <div className="flex justify-end">
                  <button
                    type="submit"
                    className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
                  >
                    Ajukan Reset Kata Sandi
                  </button>
                </div>
              </form>
            ) : (
              <div className="surface-muted p-4 space-y-2">
                <div className="flex items-center gap-2 text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
                  <Shield className="h-4 w-4" />
                  <span>Permintaan Reset Tercatat</span>
                </div>
                <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  Tautan verifikasi reset kata sandi telah dijadwalkan untuk nomor{' '}
                  <span className="font-mono-code font-semibold">{normalizeWhatsApp(forgotWa)}</span>.
                </p>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
