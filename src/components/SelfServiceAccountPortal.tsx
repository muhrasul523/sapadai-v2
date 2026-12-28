import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Eye,
  EyeOff,
  Info,
  KeyRound,
  Mail,
  MessageCircle,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Smartphone,
  Timer,
  UserCheck,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import { DEFAULT_EMAIL_ALIAS } from '../services/notificationService';
import { getNowWitaString } from '../services/superAdminService';
import type {
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import { validateWaNumberActive } from '../utils/waNumberValidation';
import { SmoothTabPanel } from './SmoothTransition';
import { SmartLoader } from './SmartLoader';
import { WaNumberValidatorInline } from './WaNumberValidatedField';

export type SelfServiceTab = 'ganti_wa' | 'ganti_sandi' | 'cek_akun';

interface SelfServiceAccountPortalProps {
  /** If provided (logged-in Dai/Daiyah), locks self-service actions to this account only */
  lockedUser?: UserAccount | null;
  /** Active user directory for autocomplete when opened from public Forgot Password */
  allUsers?: UserAccount[];
  initialTab?: SelfServiceTab;
  compact?: boolean;
  gateway?: Partial<WaGatewaySettings>;
  onSnapshotUpdated?: (snapshot: SapadaiStateSnapshot) => void;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onToast?: (msg: string) => void;
  onBackToLogin?: () => void;
}

function formatCountdown(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

const OTP_COOLDOWN_KEY_WA = 'sapadai_otp_cooldown_wa_until';
const OTP_COOLDOWN_KEY_PASS = 'sapadai_otp_cooldown_pass_until';

function readStoredCooldownSec(storageKey: string): number {
  try {
    const raw = sessionStorage.getItem(storageKey);
    if (!raw) return 0;
    const until = Number(raw);
    if (!Number.isFinite(until)) return 0;
    return Math.max(0, Math.ceil((until - Date.now()) / 1000));
  } catch {
    return 0;
  }
}

function writeStoredCooldownSec(storageKey: string, sec: number): void {
  try {
    if (sec <= 0) {
      sessionStorage.removeItem(storageKey);
    } else {
      sessionStorage.setItem(storageKey, String(Date.now() + sec * 1000));
    }
  } catch {
    // ignore storage quota errors
  }
}

export const SelfServiceAccountPortal: React.FC<SelfServiceAccountPortalProps> = ({
  lockedUser,
  allUsers = [],
  initialTab = 'ganti_sandi',
  compact = false,
  gateway,
  onSnapshotUpdated,
  onNotificationLogged,
  onToast,
  onBackToLogin,
}) => {
  const [activeTab, setActiveTab] = useState<SelfServiceTab>(initialTab);
  const [alert, setAlert] = useState<{ type: 'error' | 'success' | 'info'; text: string } | null>(
    null
  );
  const [successScreen, setSuccessScreen] = useState<{ title: string; desc: string } | null>(null);

  // ---------------- TAB 1: GANTI WA ----------------
  const [waStep, setWaStep] = useState<1 | 2 | 3>(1);
  const [waSelectedId, setWaSelectedId] = useState<string>(lockedUser?.id || '');
  const [waNamaQuery, setWaNamaQuery] = useState<string>(lockedUser?.namaLengkap || '');
  const [showNameDropdown, setShowNameDropdown] = useState(false);
  const [waLama, setWaLama] = useState<string>(
    lockedUser?.whatsapp ? normalizeWhatsApp(lockedUser.whatsapp) : ''
  );
  const [waBaru, setWaBaru] = useState<string>('');
  const [waToken, setWaToken] = useState<string>('');
  const [waCountdown, setWaCountdown] = useState<number>(0);
  const [waResendCooldown, setWaResendCooldown] = useState<number>(() =>
    readStoredCooldownSec(OTP_COOLDOWN_KEY_WA)
  );
  const [waRateLimitInfo, setWaRateLimitInfo] = useState<string | null>(null);
  const [waSandiBaru, setWaSandiBaru] = useState<string>('');
  const [waSandiKonfirm, setWaSandiKonfirm] = useState<string>('');
  const [showWaSandi1, setShowWaSandi1] = useState(false);
  const [showWaSandi2, setShowWaSandi2] = useState(false);
  const [waLoading, setWaLoading] = useState(false);

  // ---------------- TAB 2: GANTI / LUPA SANDI ----------------
  const [passStep, setPassStep] = useState<1 | 2 | 3>(1);
  const [passWaInput, setPassWaInput] = useState<string>(
    lockedUser?.whatsapp ? normalizeWhatsApp(lockedUser.whatsapp) : ''
  );
  const [passFoundAccount, setPassFoundAccount] = useState<{
    id: string;
    nama: string;
    wa: string;
    email: string;
  } | null>(null);
  const [passToken, setPassToken] = useState<string>('');
  const [passCountdown, setPassCountdown] = useState<number>(0);
  const [passResendCooldown, setPassResendCooldown] = useState<number>(() =>
    readStoredCooldownSec(OTP_COOLDOWN_KEY_PASS)
  );
  const [passRateLimitInfo, setPassRateLimitInfo] = useState<string | null>(null);
  const [passSandiBaru, setPassSandiBaru] = useState<string>('');
  const [passSandiKonfirm, setPassSandiKonfirm] = useState<string>('');
  const [showPass1, setShowPass1] = useState(false);
  const [showPass2, setShowPass2] = useState(false);
  const [passLoading, setPassLoading] = useState(false);

  // ---------------- TAB 3: CEK AKUN ----------------
  const [cekWaInput, setCekWaInput] = useState<string>(
    lockedUser?.whatsapp ? normalizeWhatsApp(lockedUser.whatsapp) : ''
  );
  const [cekFoundAccount, setCekFoundAccount] = useState<{
    id: string;
    nama: string;
    wa: string;
    email: string;
  } | null>(null);
  const [cekLoading, setCekLoading] = useState(false);

  const dropdownRef = useRef<HTMLDivElement | null>(null);
  const senderAlias = gateway?.emailSenderAlias?.trim() || DEFAULT_EMAIL_ALIAS;

  useEffect(() => {
    setActiveTab(initialTab);
  }, [initialTab]);

  useEffect(() => {
    if (lockedUser) {
      setWaSelectedId(lockedUser.id);
      setWaNamaQuery(lockedUser.namaLengkap);
      const normWa = normalizeWhatsApp(lockedUser.whatsapp || '');
      setWaLama(normWa);
      setPassWaInput(normWa);
      setCekWaInput(normWa);
    }
  }, [lockedUser]);

  // Close autocomplete dropdown on outside click
  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowNameDropdown(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  // Countdown timers
  useEffect(() => {
    if (waCountdown <= 0) return;
    const t = window.setInterval(() => setWaCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [waCountdown]);

  useEffect(() => {
    if (waResendCooldown <= 0) {
      writeStoredCooldownSec(OTP_COOLDOWN_KEY_WA, 0);
      setWaRateLimitInfo(null);
      return;
    }
    const t = window.setInterval(() => {
      setWaResendCooldown((c) => {
        const next = Math.max(0, c - 1);
        if (next === 0) writeStoredCooldownSec(OTP_COOLDOWN_KEY_WA, 0);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [waResendCooldown > 0]);

  useEffect(() => {
    if (passCountdown <= 0) return;
    const t = window.setInterval(() => setPassCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => window.clearInterval(t);
  }, [passCountdown]);

  useEffect(() => {
    if (passResendCooldown <= 0) {
      writeStoredCooldownSec(OTP_COOLDOWN_KEY_PASS, 0);
      setPassRateLimitInfo(null);
      return;
    }
    const t = window.setInterval(() => {
      setPassResendCooldown((c) => {
        const next = Math.max(0, c - 1);
        if (next === 0) writeStoredCooldownSec(OTP_COOLDOWN_KEY_PASS, 0);
        return next;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [passResendCooldown > 0]);

  const activeCandidates = useMemo(() => {
    const q = waNamaQuery.trim().toLowerCase();
    return allUsers
      .filter((u) => {
        if (!q) return true;
        return (
          u.namaLengkap.toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q)
        );
      })
      .slice(0, 12);
  }, [allUsers, waNamaQuery]);

  const switchTab = (next: SelfServiceTab) => {
    setActiveTab(next);
    setAlert(null);
    setSuccessScreen(null);
  };

  const resetAllSteps = () => {
    setAlert(null);
    setSuccessScreen(null);
    setWaStep(1);
    setWaBaru('');
    setWaToken('');
    setWaCountdown(0);
    setWaSandiBaru('');
    setWaSandiKonfirm('');
    setPassStep(1);
    setPassFoundAccount(null);
    setPassToken('');
    setPassCountdown(0);
    setPassSandiBaru('');
    setPassSandiKonfirm('');
    setCekFoundAccount(null);
  };

  /* ===================== HANDLERS: TAB 1 (GANTI WA) ===================== */

  const triggerRequestOtpWa = async () => {
    setAlert(null);
    if (waResendCooldown > 0) {
      setAlert({
        type: 'error',
        text: `Permintaan kode terlalu cepat. Tunggu ${formatCountdown(waResendCooldown)} sebelum meminta kode verifikasi baru.`,
      });
      return;
    }
    const normLama = normalizeWhatsApp(waLama);
    const normBaru = normalizeWhatsApp(waBaru);
    setWaLama(normLama);
    setWaBaru(normBaru);

    if (!waNamaQuery.trim()) {
      setAlert({ type: 'error', text: 'Pilih atau masukkan Nama Dai/Daiyah terlebih dahulu.' });
      return;
    }
    if (!normLama || normLama.length < 10) {
      setAlert({ type: 'error', text: 'Nomor WA Lama tidak valid (minimal 10 digit).' });
      return;
    }
    if (!normBaru || normBaru.length < 10) {
      setAlert({ type: 'error', text: 'Nomor WA Baru tidak valid (minimal 10 digit).' });
      return;
    }
    if (normLama === normBaru) {
      setAlert({ type: 'error', text: 'Nomor WA Baru harus berbeda dari Nomor WA Lama.' });
      return;
    }

    setWaLoading(true);
    const waCheck = await validateWaNumberActive(normBaru);
    if (!waCheck.okToProceed) {
      setWaLoading(false);
      setAlert({
        type: 'error',
        text: `Validasi Nomor WA Baru gagal: ${waCheck.message}`,
      });
      return;
    }
    const res = await apiService.accountRequestOtpWa({
      daiId: lockedUser?.id || waSelectedId,
      nama: waNamaQuery.trim(),
      waLama: normLama,
      waBaru: normBaru,
      gateway,
    });
    setWaLoading(false);

    if (!res.ok) {
      if (res.rateLimited && res.retryAfterSec && res.retryAfterSec > 0) {
        const waitSec = Math.ceil(res.retryAfterSec);
        setWaResendCooldown(waitSec);
        writeStoredCooldownSec(OTP_COOLDOWN_KEY_WA, waitSec);
        setWaRateLimitInfo(res.message);
      }
      setAlert({ type: 'error', text: res.message });
      return;
    }

    const cooldown = Math.max(15, Number(res.resendCooldownSec || 60));
    setWaResendCooldown(cooldown);
    writeStoredCooldownSec(OTP_COOLDOWN_KEY_WA, cooldown);
    setWaRateLimitInfo(null);
    setWaStep(2);
    setWaCountdown((res.ttlMinutes || 5) * 60);
    setAlert({ type: 'success', text: res.message });
    onNotificationLogged?.({
      id: `NTF-${Date.now().toString().slice(-6)}`,
      timestampWita: getNowWitaString(),
      channel: res.waSent && res.emailSent ? 'WA + Email' : res.waSent ? 'WhatsApp' : 'Email',
      recipientName: waNamaQuery.trim(),
      recipientEmail: res.email || '-',
      recipientWa: normBaru,
      senderAlias,
      subject: '[SAPADAI] Kode OTP Ganti Nomor WhatsApp (5 Menit)',
      category: 'Token Sandi (5 Menit)',
      status: 'Terkirim',
    });
    onToast?.('Kode verifikasi ganti WA berhasil dikirim (berlaku 5 menit).');
  };

  const handleRequestOtpWa = async (e: React.FormEvent) => {
    e.preventDefault();
    await triggerRequestOtpWa();
  };

  const handleVerifyOtpWa = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    if (waToken.trim().length !== 6) {
      setAlert({ type: 'error', text: 'Masukkan 6 digit kode verifikasi.' });
      return;
    }
    setWaLoading(true);
    const res = await apiService.accountVerifyOtp({
      jenis: 'wa',
      key: normalizeWhatsApp(waBaru),
      token: waToken.trim(),
    });
    setWaLoading(false);
    if (!res.ok) {
      setAlert({ type: 'error', text: res.message });
      return;
    }
    setWaStep(3);
    setAlert({ type: 'info', text: 'Kode verifikasi cocok. Silakan buat kata sandi baru Anda.' });
  };

  const handleExecuteChangeWa = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    if (waSandiBaru.trim().length < 6) {
      setAlert({ type: 'error', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (waSandiBaru.trim() !== waSandiKonfirm.trim()) {
      setAlert({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    setWaLoading(true);
    const res = await apiService.accountExecuteChangeWa({
      daiId: lockedUser?.id || waSelectedId,
      nama: waNamaQuery.trim(),
      waLama: normalizeWhatsApp(waLama),
      waBaru: normalizeWhatsApp(waBaru),
      token: waToken.trim(),
      sandiBaru: waSandiBaru.trim(),
      gateway,
    });
    setWaLoading(false);
    if (!res.ok) {
      setAlert({ type: 'error', text: res.message });
      return;
    }
    if (res.snapshot) onSnapshotUpdated?.(res.snapshot);
    setSuccessScreen({
      title: 'Nomor WA & Kata Sandi Diperbarui',
      desc: res.message,
    });
    onToast?.('Nomor WA dan Kata Sandi berhasil diperbarui.');
  };

  /* ===================== HANDLERS: TAB 2 (GANTI / LUPA SANDI) ===================== */

  const handleCheckWaForPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    const norm = normalizeWhatsApp(passWaInput);
    setPassWaInput(norm);
    if (!norm || norm.length < 10) {
      setAlert({ type: 'error', text: 'Masukkan nomor WhatsApp terdaftar yang valid.' });
      return;
    }
    if (lockedUser && normalizeWhatsApp(lockedUser.whatsapp) !== norm) {
      setAlert({
        type: 'error',
        text: 'Anda hanya dapat mengatur kata sandi untuk nomor WhatsApp akun Anda sendiri.',
      });
      return;
    }
    setPassLoading(true);
    const res = await apiService.accountCheckWaForPassword(norm);
    setPassLoading(false);
    if (!res.ok) {
      setPassFoundAccount(null);
      setAlert({ type: 'error', text: res.message || 'Nomor WhatsApp tidak ditemukan.' });
      return;
    }
    setPassFoundAccount({
      id: res.id || '',
      nama: res.nama || '',
      wa: res.wa || norm,
      email: res.email || '',
    });
    setAlert(null);
  };

  const handleRequestOtpPass = async () => {
    if (!passFoundAccount) return;
    setAlert(null);
    if (passResendCooldown > 0) {
      setAlert({
        type: 'error',
        text: `Permintaan kode terlalu cepat. Tunggu ${formatCountdown(passResendCooldown)} sebelum meminta kode verifikasi baru.`,
      });
      return;
    }
    setPassLoading(true);
    const res = await apiService.accountRequestOtpPassword({
      wa: passFoundAccount.wa,
      gateway,
    });
    setPassLoading(false);
    if (!res.ok) {
      if (res.rateLimited && res.retryAfterSec && res.retryAfterSec > 0) {
        const waitSec = Math.ceil(res.retryAfterSec);
        setPassResendCooldown(waitSec);
        writeStoredCooldownSec(OTP_COOLDOWN_KEY_PASS, waitSec);
        setPassRateLimitInfo(res.message);
      }
      setAlert({ type: 'error', text: res.message });
      return;
    }
    const cooldown = Math.max(15, Number(res.resendCooldownSec || 60));
    setPassResendCooldown(cooldown);
    writeStoredCooldownSec(OTP_COOLDOWN_KEY_PASS, cooldown);
    setPassRateLimitInfo(null);
    setPassStep(2);
    setPassCountdown((res.ttlMinutes || 5) * 60);
    setAlert({ type: 'success', text: res.message });
    onNotificationLogged?.({
      id: `NTF-${Date.now().toString().slice(-6)}`,
      timestampWita: getNowWitaString(),
      channel: res.waSent && res.emailSent ? 'WA + Email' : res.waSent ? 'WhatsApp' : 'Email',
      recipientName: passFoundAccount.nama,
      recipientEmail: passFoundAccount.email || '-',
      recipientWa: passFoundAccount.wa,
      senderAlias,
      subject: '[SAPADAI] Kode OTP Ganti / Reset Kata Sandi (5 Menit)',
      category: 'Token Sandi (5 Menit)',
      status: 'Terkirim',
    });
    onToast?.('Kode verifikasi ganti sandi terkirim (berlaku 5 menit).');
  };

  const handleVerifyOtpPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    if (!passFoundAccount || passToken.trim().length !== 6) {
      setAlert({ type: 'error', text: 'Masukkan 6 digit kode verifikasi.' });
      return;
    }
    setPassLoading(true);
    const res = await apiService.accountVerifyOtp({
      jenis: 'sandi',
      key: passFoundAccount.wa,
      token: passToken.trim(),
    });
    setPassLoading(false);
    if (!res.ok) {
      setAlert({ type: 'error', text: res.message });
      return;
    }
    setPassStep(3);
    setAlert({ type: 'info', text: 'Kode verifikasi cocok. Silakan buat kata sandi baru Anda.' });
  };

  const handleExecuteChangePass = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    if (!passFoundAccount) return;
    if (passSandiBaru.trim().length < 6) {
      setAlert({ type: 'error', text: 'Kata sandi baru minimal 6 karakter.' });
      return;
    }
    if (passSandiBaru.trim() !== passSandiKonfirm.trim()) {
      setAlert({ type: 'error', text: 'Konfirmasi kata sandi baru tidak cocok.' });
      return;
    }
    setPassLoading(true);
    const res = await apiService.accountExecuteChangePassword({
      wa: passFoundAccount.wa,
      token: passToken.trim(),
      sandiBaru: passSandiBaru.trim(),
    });
    setPassLoading(false);
    if (!res.ok) {
      setAlert({ type: 'error', text: res.message });
      return;
    }
    if (res.snapshot) onSnapshotUpdated?.(res.snapshot);
    setSuccessScreen({
      title: 'Kata Sandi Berhasil Diperbarui',
      desc: res.message,
    });
    onToast?.('Kata sandi berhasil diperbarui.');
  };

  /* ===================== HANDLERS: TAB 3 (CEK AKUN) ===================== */

  const handleLookupAccount = async (e: React.FormEvent) => {
    e.preventDefault();
    setAlert(null);
    const norm = normalizeWhatsApp(cekWaInput);
    setCekWaInput(norm);
    if (!norm || norm.length < 10) {
      setAlert({ type: 'error', text: 'Masukkan nomor WhatsApp yang valid.' });
      return;
    }
    if (lockedUser && normalizeWhatsApp(lockedUser.whatsapp) !== norm) {
      setAlert({
        type: 'error',
        text: 'Anda hanya dapat memeriksa informasi akun untuk nomor WhatsApp Anda sendiri.',
      });
      return;
    }
    setCekLoading(true);
    const res = await apiService.accountCheckWaForPassword(norm);
    setCekLoading(false);
    if (!res.ok) {
      setCekFoundAccount(null);
      setAlert({ type: 'error', text: res.message || 'Akun tidak ditemukan.' });
      return;
    }
    setCekFoundAccount({
      id: res.id || '',
      nama: res.nama || '',
      wa: res.wa || norm,
      email: res.email || '',
    });
  };

  const handleSendAccountInfo = async () => {
    if (!cekFoundAccount) return;
    setAlert(null);
    setCekLoading(true);
    const res = await apiService.accountSendInfo({
      wa: cekFoundAccount.wa,
      gateway,
    });
    setCekLoading(false);
    if (!res.ok) {
      setAlert({ type: 'error', text: res.message });
      return;
    }
    setSuccessScreen({
      title: 'Informasi Akun Terkirim',
      desc: res.message,
    });
    onToast?.('Rincian akun dikirim ke WhatsApp & Email Anda.');
  };

  const inputStyle: React.CSSProperties = {
    borderColor: 'var(--border-subtle)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
  };

  const tabs: { key: SelfServiceTab; label: string; icon: React.FC<{ className?: string }> }[] = [
    { key: 'ganti_wa', label: 'Ganti WA', icon: Smartphone },
    { key: 'ganti_sandi', label: 'Ganti / Lupa Sandi', icon: KeyRound },
    { key: 'cek_akun', label: 'Cek Akun', icon: Search },
  ];

  return (
    <div className="space-y-4">
      {/* 3-Tab Switcher */}
      <div
        className="grid grid-cols-3 gap-1.5 rounded-xl border p-1"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
        }}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => switchTab(t.key)}
              className="flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-bold transition-all cursor-pointer"
              style={{
                backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span className="truncate">{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* Email Policy Notice */}
      <div
        className="rounded-xl border px-3.5 py-2.5 text-[11px] flex items-start gap-2"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
          color: 'var(--text-secondary)',
        }}
      >
        <Info className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
        <div>
          Kode verifikasi (berlaku 5 menit) dikirim melalui WhatsApp &amp; Email resmi{' '}
          <strong className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
            {senderAlias}
          </strong>
          . Perubahan alamat email tetap dilakukan melalui menu <strong>Profil Dai</strong>.
        </div>
      </div>

      {/* Alert Banner (Theme-Independent Semantic Colors) */}
      {alert && !successScreen && (
        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs font-medium flex items-start gap-2.5"
          style={{
            borderColor:
              alert.type === 'error'
                ? 'var(--semantic-error-border)'
                : alert.type === 'success'
                  ? 'var(--semantic-success-border)'
                  : 'var(--semantic-info-border)',
            backgroundColor:
              alert.type === 'error'
                ? 'var(--semantic-error-bg)'
                : alert.type === 'success'
                  ? 'var(--semantic-success-bg)'
                  : 'var(--semantic-info-bg)',
            color:
              alert.type === 'error'
                ? 'var(--semantic-error-text)'
                : alert.type === 'success'
                  ? 'var(--semantic-success-text)'
                  : 'var(--semantic-info-text)',
          }}
        >
          <span
            className="inline-flex h-5 w-5 items-center justify-center rounded-full shrink-0 mt-0.5"
            style={{
              backgroundColor:
                alert.type === 'error'
                  ? 'var(--semantic-error-badge-bg)'
                  : alert.type === 'success'
                    ? 'var(--semantic-success-badge-bg)'
                    : 'var(--semantic-info-badge-bg)',
              color:
                alert.type === 'error'
                  ? 'var(--semantic-error-solid)'
                  : alert.type === 'success'
                    ? 'var(--semantic-success-solid)'
                    : 'var(--semantic-info-solid)',
            }}
          >
            {alert.type === 'error' ? (
              <AlertCircle className="h-3.5 w-3.5" />
            ) : alert.type === 'success' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Info className="h-3.5 w-3.5" />
            )}
          </span>
          <div className="min-w-0">
            <span className="font-extrabold mr-1">
              {alert.type === 'error'
                ? 'Gagal:'
                : alert.type === 'success'
                  ? 'Berhasil:'
                  : 'Info:'}
            </span>
            <span>{alert.text}</span>
          </div>
        </div>
      )}

      {/* Success Screen (Always Semantic Emerald — Never Red/Orange on Warm Themes) */}
      {successScreen ? (
        <div
          className="rounded-2xl border-2 p-6 text-center space-y-3 shadow-sm"
          style={{
            borderColor: 'var(--semantic-success-border)',
            backgroundColor: 'var(--bg-surface)',
            backgroundImage: 'linear-gradient(180deg, var(--semantic-success-bg) 0%, transparent 48%)',
          }}
        >
          <div
            className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border shadow-xs"
            style={{
              backgroundColor: 'var(--semantic-success-badge-bg)',
              borderColor: 'var(--semantic-success-border)',
              color: 'var(--semantic-success-solid)',
            }}
          >
            <CheckCircle2 className="h-7 w-7 stroke-[2.4]" />
          </div>
          <div
            className="inline-flex items-center gap-1.5 rounded-md px-2.5 py-0.5 text-[10px] font-extrabold uppercase tracking-wider"
            style={{
              backgroundColor: 'var(--semantic-success-badge-bg)',
              color: 'var(--semantic-success-text)',
            }}
          >
            <CheckCircle2 className="h-3 w-3" />
            <span>Proses Berhasil</span>
          </div>
          <h3 className="text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
            {successScreen.title}
          </h3>
          <p className="text-xs max-w-md mx-auto leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {successScreen.desc}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-2 pt-2">
            {onBackToLogin && (
              <button
                type="button"
                onClick={onBackToLogin}
                className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer shadow-sm transition-opacity hover:opacity-95"
                style={{
                  backgroundColor: 'var(--semantic-success-solid)',
                  color: '#ffffff',
                }}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                <span>Kembali ke Halaman Login</span>
              </button>
            )}
            <button
              type="button"
              onClick={resetAllSteps}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <span>Lakukan Layanan Lainnya</span>
            </button>
          </div>
        </div>
      ) : (
        <SmoothTabPanel tabKey={activeTab}>
          {/* ======================== TAB 1: GANTI WA ======================== */}
          {activeTab === 'ganti_wa' && (
            <div className={compact ? 'space-y-3.5' : 'surface-card p-5 space-y-4'}>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Smartphone className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Ganti Nomor WhatsApp &amp; Kata Sandi</span>
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Kode verifikasi 6 digit (berlaku 5 menit) akan dikirim ke WA Baru &amp; Email. Setelah berhasil, pemberitahuan keamanan dikirim ke WA Lama &amp; Email.
                </p>
              </div>

              {/* Step Indicator */}
              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {[
                  { n: 1, label: '1. Data WA' },
                  { n: 2, label: '2. Kode Verifikasi' },
                  { n: 3, label: '3. Sandi Baru' },
                ].map((s) => (
                  <div
                    key={s.n}
                    className="rounded-lg border px-2.5 py-1.5 text-center font-bold"
                    style={{
                      borderColor: waStep >= s.n ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: waStep === s.n ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      color: waStep >= s.n ? 'var(--accent-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {s.label}
                  </div>
                ))}
              </div>

              {waStep === 1 && (
                <form onSubmit={handleRequestOtpWa} className="space-y-3 text-xs">
                  <div className="relative" ref={dropdownRef}>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Nama Dai / Daiyah <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={waNamaQuery}
                      readOnly={Boolean(lockedUser)}
                      onFocus={() => !lockedUser && setShowNameDropdown(true)}
                      onChange={(e) => {
                        setWaNamaQuery(e.target.value);
                        setWaSelectedId('');
                        setShowNameDropdown(true);
                      }}
                      placeholder="Ketik nama Anda lalu pilih dari daftar..."
                      className="w-full rounded-xl border px-3.5 py-2.5 disabled:opacity-70"
                      style={{
                        ...inputStyle,
                        backgroundColor: lockedUser ? 'var(--bg-surface-muted)' : 'var(--bg-surface)',
                      }}
                    />
                    {!lockedUser && showNameDropdown && activeCandidates.length > 0 && (
                      <div
                        className="absolute z-40 mt-1 w-full max-h-52 overflow-y-auto rounded-xl border shadow-xl"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      >
                        {activeCandidates.map((u) => (
                          <button
                            key={u.id}
                            type="button"
                            onClick={() => {
                              setWaSelectedId(u.id);
                              setWaNamaQuery(u.namaLengkap);
                              setShowNameDropdown(false);
                            }}
                            className="w-full px-3.5 py-2 text-left flex items-center justify-between gap-2 hover:opacity-90 border-b last:border-b-0 cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            <span className="font-semibold truncate">{u.namaLengkap}</span>
                            <span className="font-mono-code text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {u.id}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Nomor WA Lama (Terdaftar) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        value={waLama}
                        onChange={(e) => setWaLama(e.target.value)}
                        onBlur={() => setWaLama((v) => (v ? normalizeWhatsApp(v) : ''))}
                        placeholder="Contoh: 6281234567890"
                        className="w-full rounded-xl border px-3.5 py-2.5 font-mono-code tabular-nums"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Nomor WA Baru <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="tel"
                        value={waBaru}
                        onChange={(e) => setWaBaru(e.target.value)}
                        onBlur={() => setWaBaru((v) => (v ? normalizeWhatsApp(v) : ''))}
                        placeholder="Contoh: 0813... (otomatis 628...)"
                        className="w-full rounded-xl border px-3.5 py-2.5 font-mono-code tabular-nums"
                        style={inputStyle}
                      />
                      <WaNumberValidatorInline phone={waBaru} compact />
                    </div>
                  </div>

                  {waResendCooldown > 0 && (
                    <div
                      className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs"
                      style={{
                        borderColor: 'var(--status-warning)',
                        backgroundColor: 'var(--bg-surface-muted)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        <Timer className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--status-warning)' }} />
                        <span>
                          {waRateLimitInfo ||
                            'Jeda keamanan pengiriman kode OTP sedang berjalan. Mohon tunggu hingga hitung mundur selesai.'}
                        </span>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono-code font-extrabold tabular-nums shrink-0"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          color: 'var(--status-warning)',
                        }}
                      >
                        <Clock className="h-3.5 w-3.5" />
                        {formatCountdown(waResendCooldown)}
                      </span>
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={waLoading || waResendCooldown > 0}
                    className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {waLoading ? (
                      <SmartLoader size="xs" inline tone="inherit" context="wa-request-otp" label="Mengirim Kode..." />
                    ) : waResendCooldown > 0 ? (
                      <>
                        <Clock className="h-3.5 w-3.5" />
                        <span className="tabular-nums">
                          Tunggu {formatCountdown(waResendCooldown)} untuk Minta Kode Baru
                        </span>
                      </>
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim Kode Verifikasi ke WA Baru &amp; Email</span>
                      </>
                    )}
                  </button>
                </form>
              )}

              {waStep === 2 && (
                <form onSubmit={handleVerifyOtpWa} className="space-y-3 text-xs">
                  <div
                    className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div>
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Kode verifikasi dikirim ke WA Baru: <span className="font-mono-code">{waBaru}</span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Cek WhatsApp baru atau kotak masuk Email Anda.
                      </div>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono-code font-bold tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: waCountdown > 0 ? 'var(--accent-primary)' : 'var(--status-danger)',
                      }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {waCountdown > 0 ? formatCountdown(waCountdown) : 'Kedaluwarsa'}
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Masukkan Kode Verifikasi (6 Digit)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={waToken}
                      onChange={(e) => setWaToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="______"
                      className="w-full rounded-xl border px-4 py-3 text-center font-mono-code text-lg font-extrabold tracking-[0.4em] tabular-nums"
                      style={inputStyle}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setWaStep(1)}
                      className="btn-secondary rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      Ubah Nomor WA
                    </button>
                    <button
                      type="button"
                      disabled={waLoading || waResendCooldown > 0}
                      onClick={triggerRequestOtpWa}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {waLoading ? (
                        <SmartLoader size="xs" inline tone="accent" context="wa-resend-otp" label="Mengirim..." />
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span className="tabular-nums">
                            {waResendCooldown > 0
                              ? `Kirim Ulang (${formatCountdown(waResendCooldown)})`
                              : 'Kirim Ulang Kode'}
                          </span>
                        </>
                      )}
                    </button>
                    <button
                      type="submit"
                      disabled={waLoading || waToken.length !== 6}
                      className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {waLoading ? (
                        <SmartLoader size="xs" inline tone="inherit" context="wa-verify-otp" label="Memverifikasi..." />
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verifikasi Kode</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {waStep === 3 && (
                <form onSubmit={handleExecuteChangeWa} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Kata Sandi Baru (Min. 6 Karakter) <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showWaSandi1 ? 'text' : 'password'}
                          value={waSandiBaru}
                          onChange={(e) => setWaSandiBaru(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full rounded-xl border pl-3.5 pr-9 py-2.5"
                          style={inputStyle}
                        />
                        <button
                          type="button"
                          onClick={() => setShowWaSandi1((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showWaSandi1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Konfirmasi Kata Sandi Baru <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showWaSandi2 ? 'text' : 'password'}
                          value={waSandiKonfirm}
                          onChange={(e) => setWaSandiKonfirm(e.target.value)}
                          placeholder="Ulangi kata sandi baru"
                          className="w-full rounded-xl border pl-3.5 pr-9 py-2.5"
                          style={inputStyle}
                        />
                        <button
                          type="button"
                          onClick={() => setShowWaSandi2((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showWaSandi2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={waLoading}
                    className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {waLoading ? (
                      <SmartLoader size="xs" inline tone="inherit" context="wa-save" label="Menyimpan Perubahan..." />
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Simpan Nomor WA &amp; Kata Sandi Baru</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ======================== TAB 2: GANTI / LUPA SANDI ======================== */}
          {activeTab === 'ganti_sandi' && (
            <div className={compact ? 'space-y-3.5' : 'surface-card p-5 space-y-4'}>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <KeyRound className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Ganti / Lupa Kata Sandi (Kode 5 Menit)</span>
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Masukkan nomor WhatsApp terdaftar Anda untuk menerima kode verifikasi 6 digit melalui WhatsApp &amp; Email.
                </p>
              </div>

              <div className="grid grid-cols-3 gap-2 text-[11px]">
                {[
                  { n: 1, label: '1. Cek Nomor WA' },
                  { n: 2, label: '2. Kode Verifikasi' },
                  { n: 3, label: '3. Sandi Baru' },
                ].map((s) => (
                  <div
                    key={s.n}
                    className="rounded-lg border px-2.5 py-1.5 text-center font-bold"
                    style={{
                      borderColor: passStep >= s.n ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: passStep === s.n ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      color: passStep >= s.n ? 'var(--accent-primary)' : 'var(--text-muted)',
                    }}
                  >
                    {s.label}
                  </div>
                ))}
              </div>

              {passStep === 1 && (
                <div className="space-y-3 text-xs">
                  <form onSubmit={handleCheckWaForPass} className="space-y-2.5">
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Nomor WhatsApp Terdaftar <span className="text-red-500">*</span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="tel"
                          value={passWaInput}
                          readOnly={Boolean(lockedUser && lockedUser.whatsapp)}
                          onChange={(e) => {
                            setPassWaInput(e.target.value);
                            setPassFoundAccount(null);
                          }}
                          onBlur={() => setPassWaInput((v) => (v ? normalizeWhatsApp(v) : ''))}
                          placeholder="Contoh: 081234567890 atau 62812..."
                          className="flex-1 rounded-xl border px-3.5 py-2.5 font-mono-code tabular-nums"
                          style={{
                            ...inputStyle,
                            backgroundColor:
                              lockedUser && lockedUser.whatsapp
                                ? 'var(--bg-surface-muted)'
                                : 'var(--bg-surface)',
                          }}
                        />
                        <button
                          type="submit"
                          disabled={passLoading}
                          className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
                        >
                          {passLoading ? (
                            <SmartLoader size="xs" inline tone="accent" context="pass-check-wa" label="Mengecek..." />
                          ) : (
                            <>
                              <Search className="h-3.5 w-3.5" />
                              <span>Cek WA</span>
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                  </form>

                  {passFoundAccount && (
                    <div
                      className="rounded-xl border p-4 space-y-3"
                      style={{
                        borderColor: 'var(--accent-primary)',
                        backgroundColor: 'var(--bg-surface-muted)',
                      }}
                    >
                      <div className="flex items-center gap-2 font-bold text-xs" style={{ color: 'var(--accent-primary)' }}>
                        <UserCheck className="h-4 w-4" />
                        <span>Akun Aktif Ditemukan</span>
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                        <div>
                          <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--text-muted)' }}>
                            Nama Lengkap
                          </div>
                          <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                            {passFoundAccount.nama}
                          </div>
                          <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {passFoundAccount.id}
                          </div>
                        </div>
                        <div className="space-y-1">
                          <div className="flex items-center gap-1.5 font-mono-code" style={{ color: 'var(--text-primary)' }}>
                            <MessageCircle className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                            <span>{passFoundAccount.wa}</span>
                          </div>
                          <div className="flex items-center gap-1.5 font-mono-code" style={{ color: 'var(--text-secondary)' }}>
                            <Mail className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                            <span>{passFoundAccount.email || 'Belum ada email (atur di Profil Dai)'}</span>
                          </div>
                        </div>
                      </div>
                      {passResendCooldown > 0 && (
                        <div
                          className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2 text-[11px]"
                          style={{
                            borderColor: 'var(--status-warning)',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          <div className="flex items-start gap-1.5 min-w-0">
                            <Timer className="h-3.5 w-3.5 shrink-0 mt-0.5" style={{ color: 'var(--status-warning)' }} />
                            <span>
                              {passRateLimitInfo ||
                                'Jeda permintaan token aktif. Tunggu hingga hitung mundur selesai.'}
                            </span>
                          </div>
                          <span
                            className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 font-mono-code font-extrabold tabular-nums shrink-0"
                            style={{
                              backgroundColor: 'var(--bg-surface-muted)',
                              color: 'var(--status-warning)',
                            }}
                          >
                            <Clock className="h-3 w-3" />
                            {formatCountdown(passResendCooldown)}
                          </span>
                        </div>
                      )}
                      <button
                        type="button"
                        disabled={passLoading || passResendCooldown > 0}
                        onClick={handleRequestOtpPass}
                        className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                      >
                        {passLoading ? (
                          <SmartLoader size="xs" inline tone="inherit" context="pass-request-otp" label="Mengirim Kode..." />
                        ) : passResendCooldown > 0 ? (
                          <>
                            <Clock className="h-3.5 w-3.5" />
                            <span className="tabular-nums">
                              Tunggu {formatCountdown(passResendCooldown)} untuk Minta Kode Baru
                            </span>
                          </>
                        ) : (
                          <>
                            <Send className="h-3.5 w-3.5" />
                            <span>Kirim Kode Verifikasi (5 Menit) ke WA &amp; Email</span>
                          </>
                        )}
                      </button>
                    </div>
                  )}
                </div>
              )}

              {passStep === 2 && passFoundAccount && (
                <form onSubmit={handleVerifyOtpPass} className="space-y-3 text-xs">
                  <div
                    className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div>
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Kode verifikasi dikirim ke <span className="font-mono-code">{passFoundAccount.wa}</span>
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {passFoundAccount.email
                          ? `Salinan juga dikirim ke ${passFoundAccount.email}`
                          : 'Periksa pesan WhatsApp Anda.'}
                      </div>
                    </div>
                    <span
                      className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1 font-mono-code font-bold tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: passCountdown > 0 ? 'var(--accent-primary)' : 'var(--status-danger)',
                      }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {passCountdown > 0 ? formatCountdown(passCountdown) : 'Kedaluwarsa'}
                    </span>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Masukkan Kode Verifikasi (6 Digit)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={6}
                      value={passToken}
                      onChange={(e) => setPassToken(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="______"
                      className="w-full rounded-xl border px-4 py-3 text-center font-mono-code text-lg font-extrabold tracking-[0.4em] tabular-nums"
                      style={inputStyle}
                    />
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setPassStep(1)}
                      className="btn-secondary rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
                    >
                      Kembali
                    </button>
                    <button
                      type="button"
                      disabled={passLoading || passResendCooldown > 0}
                      onClick={handleRequestOtpPass}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      {passLoading ? (
                        <SmartLoader size="xs" inline tone="accent" context="pass-resend-otp" label="Mengirim..." />
                      ) : (
                        <>
                          <RefreshCw className="h-3.5 w-3.5" />
                          <span className="tabular-nums">
                            {passResendCooldown > 0
                              ? `Kirim Ulang (${formatCountdown(passResendCooldown)})`
                              : 'Kirim Ulang Kode'}
                          </span>
                        </>
                      )}
                    </button>
                    <button
                      type="submit"
                      disabled={passLoading || passToken.length !== 6}
                      className="btn-primary flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                    >
                      {passLoading ? (
                        <SmartLoader size="xs" inline tone="inherit" context="pass-verify-otp" label="Memverifikasi..." />
                      ) : (
                        <>
                          <ShieldCheck className="h-4 w-4" />
                          <span>Verifikasi Kode</span>
                        </>
                      )}
                    </button>
                  </div>
                </form>
              )}

              {passStep === 3 && (
                <form onSubmit={handleExecuteChangePass} className="space-y-3 text-xs">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Kata Sandi Baru (Min. 6 Karakter) <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPass1 ? 'text' : 'password'}
                          value={passSandiBaru}
                          onChange={(e) => setPassSandiBaru(e.target.value)}
                          placeholder="Minimal 6 karakter"
                          className="w-full rounded-xl border pl-3.5 pr-9 py-2.5"
                          style={inputStyle}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass1((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showPass1 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Konfirmasi Kata Sandi Baru <span className="text-red-500">*</span>
                      </label>
                      <div className="relative">
                        <input
                          type={showPass2 ? 'text' : 'password'}
                          value={passSandiKonfirm}
                          onChange={(e) => setPassSandiKonfirm(e.target.value)}
                          placeholder="Ulangi kata sandi baru"
                          className="w-full rounded-xl border pl-3.5 pr-9 py-2.5"
                          style={inputStyle}
                        />
                        <button
                          type="button"
                          onClick={() => setShowPass2((v) => !v)}
                          className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                          style={{ color: 'var(--text-muted)' }}
                        >
                          {showPass2 ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                        </button>
                      </div>
                    </div>
                  </div>
                  <button
                    type="submit"
                    disabled={passLoading}
                    className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {passLoading ? (
                      <SmartLoader size="xs" inline tone="inherit" context="pass-save" label="Menyimpan Kata Sandi..." />
                    ) : (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Simpan Kata Sandi Baru</span>
                      </>
                    )}
                  </button>
                </form>
              )}
            </div>
          )}

          {/* ======================== TAB 3: CEK AKUN ======================== */}
          {activeTab === 'cek_akun' && (
            <div className={compact ? 'space-y-3.5' : 'surface-card p-5 space-y-4'}>
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Search className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Cek Status &amp; Kirim Rincian Akun</span>
                </h3>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Periksa status keaktifan akun Anda berdasarkan nomor WhatsApp dan kirim rincian login secara privat ke WhatsApp &amp; Email terdaftar.
                </p>
              </div>

              <form onSubmit={handleLookupAccount} className="space-y-2.5 text-xs">
                <label className="block font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Nomor WhatsApp Terdaftar <span className="text-red-500">*</span>
                </label>
                <div className="flex gap-2">
                  <input
                    type="tel"
                    value={cekWaInput}
                    readOnly={Boolean(lockedUser && lockedUser.whatsapp)}
                    onChange={(e) => {
                      setCekWaInput(e.target.value);
                      setCekFoundAccount(null);
                    }}
                    onBlur={() => setCekWaInput((v) => (v ? normalizeWhatsApp(v) : ''))}
                    placeholder="Contoh: 081234567890 atau 62812..."
                    className="flex-1 rounded-xl border px-3.5 py-2.5 font-mono-code tabular-nums"
                    style={{
                      ...inputStyle,
                      backgroundColor:
                        lockedUser && lockedUser.whatsapp
                          ? 'var(--bg-surface-muted)'
                          : 'var(--bg-surface)',
                    }}
                  />
                  <button
                    type="submit"
                    disabled={cekLoading}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer shrink-0 disabled:opacity-60"
                  >
                    {cekLoading ? (
                      <SmartLoader size="xs" inline tone="accent" context="cek-search" label="Mencari..." />
                    ) : (
                      <>
                        <Search className="h-3.5 w-3.5" />
                        <span>Cari Akun</span>
                      </>
                    )}
                  </button>
                </div>
              </form>

              {cekFoundAccount && (
                <div
                  className="rounded-xl border p-4 space-y-3 text-xs"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
                      <UserCheck className="h-4 w-4" />
                      <span>Akun Terdaftar &amp; Aktif</span>
                    </span>
                    <span className="font-mono-code text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                      {cekFoundAccount.id}
                    </span>
                  </div>
                  <div className="space-y-1.5">
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Nama: </span>
                      <strong style={{ color: 'var(--text-primary)' }}>{cekFoundAccount.nama}</strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>WhatsApp: </span>
                      <strong className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
                        {cekFoundAccount.wa}
                      </strong>
                    </div>
                    <div>
                      <span style={{ color: 'var(--text-muted)' }}>Email: </span>
                      <strong className="font-mono-code" style={{ color: 'var(--text-primary)' }}>
                        {cekFoundAccount.email || 'Belum diisi (atur di menu Profil Dai)'}
                      </strong>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={cekLoading}
                    onClick={handleSendAccountInfo}
                    className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                  >
                    {cekLoading ? (
                      <SmartLoader size="xs" inline tone="inherit" context="cek-send-info" label="Mengirim Rincian..." />
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim Rincian Akun ke WA &amp; Email Saya</span>
                      </>
                    )}
                  </button>
                </div>
              )}
            </div>
          )}
        </SmoothTabPanel>
      )}
    </div>
  );
};
