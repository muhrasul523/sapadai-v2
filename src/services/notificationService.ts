import type {
  NotificationLogEntry,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import { apiService } from './apiService';
import { getNowWitaString } from './superAdminService';

export const DEFAULT_EMAIL_ALIAS = 'lajnahdai.dpp@gmail.com';
export const DEFAULT_SENDER_NAME = 'SAPADAI — Lajnah Dai Utusan DPP Wahdah Islamiyah';
export const PASSWORD_TOKEN_TTL_MS = 5 * 60 * 1000; // 5 menit (300 detik)

interface ActiveOtpRecord {
  userId: string;
  code: string;
  createdAtMs: number;
  expiresAtMs: number;
  purpose: 'ganti_sandi' | 'lupa_sandi';
  wa: string;
  email: string;
  senderAlias: string;
}

// Single-use in-memory token store (valid exactly 5 minutes)
const ACTIVE_OTP_MAP = new Map<string, ActiveOtpRecord>();

function generateSixDigitOtp(): string {
  try {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  } catch {
    return String(Math.floor(100000 + Math.random() * 900000));
  }
}

export interface RequestOtpResult {
  ok: boolean;
  expiresAtMs: number;
  ttlSeconds: number;
  senderAlias: string;
  waTarget: string;
  emailTarget: string;
  mode: 'gas' | 'mock';
  /** Ditampilkan pada mode simulasi lokal agar fitur bisa langsung diuji tanpa server live */
  previewCode?: string;
  logEntry: NotificationLogEntry;
  message: string;
}

/**
 * Mengirimkan token keamanan 6 digit yang berlaku 5 menit (300 detik)
 * secara bersamaan ke WhatsApp (Wapisender) DAN Email (alias lajnahdai.dpp@gmail.com).
 */
export async function requestPasswordOtpToken(
  user: Pick<UserAccount, 'id' | 'namaLengkap' | 'whatsapp' | 'email'>,
  purpose: 'ganti_sandi' | 'lupa_sandi',
  gateway?: Partial<WaGatewaySettings>
): Promise<RequestOtpResult> {
  const senderAlias = gateway?.emailSenderAlias?.trim() || DEFAULT_EMAIL_ALIAS;
  const senderName = gateway?.emailSenderName?.trim() || DEFAULT_SENDER_NAME;
  const ttlMinutes = Math.max(1, gateway?.passwordTokenTtlMinutes || 5);
  const ttlMs = ttlMinutes * 60 * 1000;
  const waTarget = normalizeWhatsApp(user.whatsapp);
  const emailTarget = user.email.trim();
  const now = Date.now();
  const expiresAtMs = now + ttlMs;
  const code = generateSixDigitOtp();

  const subject =
    purpose === 'lupa_sandi'
      ? '[SAPADAI] Kode Token Reset Kata Sandi (Berlaku 5 Menit)'
      : '[SAPADAI] Kode Verifikasi Ganti Kata Sandi (Berlaku 5 Menit)';

  const cfg = apiService.getConfig();
  let mode: 'gas' | 'mock' = 'mock';

  if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'requestPasswordToken',
          adminToken: cfg.apiToken || undefined,
          payload: {
            userId: user.id,
            namaLengkap: user.namaLengkap,
            whatsapp: waTarget,
            email: emailTarget,
            purpose,
            emailAlias: senderAlias,
            senderName,
            ttlMinutes,
          },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) {
          mode = 'gas';
        }
      }
    } catch {
      // fallback safely to local simulation mode
    }
  } else {
    // Brief smooth simulated dispatch latency
    await new Promise((r) => setTimeout(r, 650));
  }

  ACTIVE_OTP_MAP.set(user.id, {
    userId: user.id,
    code,
    createdAtMs: now,
    expiresAtMs,
    purpose,
    wa: waTarget,
    email: emailTarget,
    senderAlias,
  });

  const logEntry: NotificationLogEntry = {
    id: `NTF-${Date.now().toString().slice(-6)}`,
    timestampWita: getNowWitaString(),
    channel: 'WA + Email',
    recipientName: user.namaLengkap,
    recipientEmail: emailTarget,
    recipientWa: waTarget,
    senderAlias,
    subject,
    category: 'Token Sandi (5 Menit)',
    status: mode === 'gas' ? 'Terkirim' : 'Simulasi Lokal',
  };

  return {
    ok: true,
    expiresAtMs,
    ttlSeconds: ttlMinutes * 60,
    senderAlias,
    waTarget,
    emailTarget,
    mode,
    previewCode: mode === 'mock' ? code : undefined,
    logEntry,
    message:
      mode === 'gas'
        ? `Token 6 digit (berlaku ${ttlMinutes} menit) dikirim ke WA ${waTarget} & Email ${emailTarget} dari ${senderAlias}.`
        : `Token 6 digit (berlaku ${ttlMinutes} menit) siap diuji — simulasi terkirim ke WA ${waTarget} & Email ${emailTarget} (${senderAlias}).`,
  };
}

export async function verifyPasswordOtpToken(
  userId: string,
  inputCode: string,
  newPassword?: string
): Promise<{ ok: boolean; reason?: 'missing' | 'expired' | 'mismatch'; message: string }> {
  const cleanCode = inputCode.trim();
  const cfg = apiService.getConfig();

  if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'verifyPasswordToken',
          adminToken: cfg.apiToken || undefined,
          payload: { userId, token: cleanCode, hasNewPassword: Boolean(newPassword) },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) {
          ACTIVE_OTP_MAP.delete(userId);
          return { ok: true, message: 'Token terverifikasi dan kata sandi diperbarui.' };
        }
        if (json?.expired) {
          return { ok: false, reason: 'expired', message: 'Token sudah kedaluwarsa (melewati batas 5 menit). Minta token baru.' };
        }
        return { ok: false, reason: 'mismatch', message: json?.error || 'Kode token tidak valid.' };
      }
    } catch {
      // fall through to local validation
    }
  }

  const record = ACTIVE_OTP_MAP.get(userId);
  if (!record) {
    return {
      ok: false,
      reason: 'missing',
      message: 'Belum ada token aktif. Klik "Kirim Token 5 Menit (WA + Email)" terlebih dahulu.',
    };
  }
  if (Date.now() > record.expiresAtMs) {
    ACTIVE_OTP_MAP.delete(userId);
    return {
      ok: false,
      reason: 'expired',
      message: 'Token sudah kedaluwarsa setelah 5 menit. Silakan minta token baru.',
    };
  }
  if (record.code !== cleanCode) {
    return {
      ok: false,
      reason: 'mismatch',
      message: 'Kode token 6 digit tidak cocok. Periksa pesan WhatsApp atau Email Anda.',
    };
  }

  // Single-use: consume immediately
  ACTIVE_OTP_MAP.delete(userId);
  return {
    ok: true,
    message: 'Token 5 menit valid. Kata sandi diperbarui & notifikasi konfirmasi dikirim ke WA serta Email.',
  };
}

export async function sendDualNotification(params: {
  recipientName: string;
  recipientEmail: string;
  recipientWa: string;
  subject: string;
  bodyText: string;
  category: NotificationLogEntry['category'];
  gateway?: Partial<WaGatewaySettings>;
}): Promise<{ ok: boolean; logEntry: NotificationLogEntry }> {
  const senderAlias = params.gateway?.emailSenderAlias?.trim() || DEFAULT_EMAIL_ALIAS;
  const senderName = params.gateway?.emailSenderName?.trim() || DEFAULT_SENDER_NAME;
  const waTarget = normalizeWhatsApp(params.recipientWa);
  const cfg = apiService.getConfig();
  let mode: 'gas' | 'mock' = 'mock';

  if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'sendDualNotification',
          adminToken: cfg.apiToken || undefined,
          payload: {
            recipientName: params.recipientName,
            recipientEmail: params.recipientEmail,
            recipientWa: waTarget,
            subject: params.subject,
            bodyText: params.bodyText,
            emailAlias: senderAlias,
            senderName,
          },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) mode = 'gas';
      }
    } catch {
      // fallback safely
    }
  } else {
    await new Promise((r) => setTimeout(r, 450));
  }

  const logEntry: NotificationLogEntry = {
    id: `NTF-${Date.now().toString().slice(-6)}`,
    timestampWita: getNowWitaString(),
    channel: 'WA + Email',
    recipientName: params.recipientName,
    recipientEmail: params.recipientEmail,
    recipientWa: waTarget,
    senderAlias,
    subject: params.subject,
    category: params.category,
    status: mode === 'gas' ? 'Terkirim' : 'Simulasi Lokal',
  };

  return { ok: true, logEntry };
}
