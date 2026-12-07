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
  waSent?: boolean;
  waError?: string;
  emailSent?: boolean;
  emailError?: string;
  previewCode?: string;
  logEntry: NotificationLogEntry;
  message: string;
}

export interface SendNotificationResult {
  ok: boolean;
  mode: 'gas' | 'mock';
  waSent: boolean;
  waError?: string;
  emailSent: boolean;
  emailError?: string;
  usedAlias?: string;
  message: string;
  logEntry: NotificationLogEntry;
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
            wapisenderBaseUrl: gateway?.wapisenderBaseUrl?.trim() || undefined,
            wapisenderApiKey: gateway?.wapisenderApiKey?.trim() || undefined,
            wapisenderDeviceKey: gateway?.wapisenderDeviceKey?.trim() || undefined,
          },
        }),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(`Respons GAS tidak valid (HTTP ${res.status})`);
      }

      const waSent = Boolean(json.waSent);
      const emailSent = Boolean(json.emailSent);
      const waError = json.waError ? String(json.waError) : undefined;
      const emailError = json.emailError ? String(json.emailError) : undefined;
      const anySuccess = Boolean(json.ok) && (waSent || emailSent);

      const parts: string[] = [];
      parts.push(waSent ? `WA terkirim (${waTarget})` : `WA gagal: ${waError || 'belum dikonfigurasi'}`);
      parts.push(
        emailSent ? `Email terkirim (${emailTarget})` : `Email gagal: ${emailError || 'belum diotorisasi'}`
      );

      const logEntry: NotificationLogEntry = {
        id: `NTF-${Date.now().toString().slice(-6)}`,
        timestampWita: getNowWitaString(),
        channel: waSent && emailSent ? 'WA + Email' : waSent ? 'WhatsApp' : 'Email',
        recipientName: user.namaLengkap,
        recipientEmail: emailTarget,
        recipientWa: waTarget,
        senderAlias,
        subject,
        category: 'Token Sandi (5 Menit)',
        status: anySuccess ? 'Terkirim' : 'Gagal',
      };

      return {
        ok: anySuccess,
        expiresAtMs,
        ttlSeconds: ttlMinutes * 60,
        senderAlias,
        waTarget,
        emailTarget,
        mode: 'gas',
        waSent,
        waError,
        emailSent,
        emailError,
        logEntry,
        message: anySuccess
          ? `Token 6 digit (berlaku ${ttlMinutes} menit): ${parts.join(' · ')}.`
          : `Pengiriman token gagal — ${parts.join(' · ')}.`,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi Web App GAS';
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
        status: 'Gagal',
      };
      return {
        ok: false,
        expiresAtMs,
        ttlSeconds: ttlMinutes * 60,
        senderAlias,
        waTarget,
        emailTarget,
        mode: 'gas',
        waSent: false,
        waError: errMsg,
        emailSent: false,
        emailError: errMsg,
        logEntry,
        message: `Gagal menghubungi endpoint GAS: ${errMsg}`,
      };
    }
  }

  // Mock simulation mode ONLY when cfg.mode === 'mock'
  await new Promise((r) => setTimeout(r, 500));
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
    status: 'Simulasi Lokal',
  };

  return {
    ok: true,
    expiresAtMs,
    ttlSeconds: ttlMinutes * 60,
    senderAlias,
    waTarget,
    emailTarget,
    mode: 'mock',
    waSent: true,
    emailSent: true,
    previewCode: code,
    logEntry,
    message: `Mode Simulasi: Token 6 digit (berlaku ${ttlMinutes} menit) siap diuji.`,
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
          return {
            ok: false,
            reason: 'expired',
            message: 'Token sudah kedaluwarsa (melewati batas 5 menit). Minta token baru.',
          };
        }
        return { ok: false, reason: 'mismatch', message: json?.error || 'Kode token tidak valid.' };
      }
      return { ok: false, reason: 'mismatch', message: `GAS merespons HTTP ${res.status}.` };
    } catch {
      return {
        ok: false,
        reason: 'mismatch',
        message: 'Gagal menghubungi server GAS untuk verifikasi token.',
      };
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

  ACTIVE_OTP_MAP.delete(userId);
  return {
    ok: true,
    message: 'Token 5 menit valid. Kata sandi diperbarui.',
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
  channelMode?: 'both' | 'wa' | 'email';
}): Promise<SendNotificationResult> {
  const senderAlias = params.gateway?.emailSenderAlias?.trim() || DEFAULT_EMAIL_ALIAS;
  const senderName = params.gateway?.emailSenderName?.trim() || DEFAULT_SENDER_NAME;
  const channelMode = params.channelMode || 'both';
  const waTarget = channelMode === 'email' ? '' : normalizeWhatsApp(params.recipientWa);
  const emailTarget = channelMode === 'wa' ? '' : params.recipientEmail.trim();
  const cfg = apiService.getConfig();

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
            recipientEmail: emailTarget,
            recipientWa: waTarget,
            subject: params.subject,
            bodyText: params.bodyText,
            emailAlias: senderAlias,
            senderName,
            channelMode,
            wapisenderBaseUrl: params.gateway?.wapisenderBaseUrl?.trim() || undefined,
            wapisenderApiKey: params.gateway?.wapisenderApiKey?.trim() || undefined,
            wapisenderDeviceKey: params.gateway?.wapisenderDeviceKey?.trim() || undefined,
          },
        }),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        throw new Error(
          `Respons GAS bukan JSON valid (HTTP ${res.status}). Pastikan Code.gs sudah di-deploy ulang (New version) dengan akses Anyone.`
        );
      }

      const waSent = Boolean(json.waSent);
      const emailSent = Boolean(json.emailSent);
      const waError = json.waError ? String(json.waError) : undefined;
      const emailError = json.emailError ? String(json.emailError) : undefined;
      const usedAlias = json.usedAlias ? String(json.usedAlias) : senderAlias;

      const ok =
        channelMode === 'wa'
          ? waSent
          : channelMode === 'email'
            ? emailSent
            : waSent && emailSent;
      const partialOk = waSent || emailSent;

      const details: string[] = [];
      if (channelMode !== 'email') {
        details.push(waSent ? `WA terkirim ke ${waTarget}` : `WA gagal: ${waError || 'Periksa API Key & Device Key Wapisender'}`);
      }
      if (channelMode !== 'wa') {
        details.push(
          emailSent
            ? `Email terkirim ke ${emailTarget} (pengirim: ${usedAlias})`
            : `Email gagal: ${emailError || 'Jalankan setupSheets() di Apps Script untuk otorisasi Gmail'}`
        );
      }

      const logEntry: NotificationLogEntry = {
        id: `NTF-${Date.now().toString().slice(-6)}`,
        timestampWita: getNowWitaString(),
        channel: channelMode === 'wa' ? 'WhatsApp' : channelMode === 'email' ? 'Email' : 'WA + Email',
        recipientName: params.recipientName,
        recipientEmail: emailTarget,
        recipientWa: waTarget,
        senderAlias: usedAlias,
        subject: params.subject,
        category: params.category,
        status: partialOk ? 'Terkirim' : 'Gagal',
      };

      return {
        ok,
        mode: 'gas',
        waSent,
        waError,
        emailSent,
        emailError,
        usedAlias,
        message: details.join(' | '),
        logEntry,
      };
    } catch (err) {
      const errMsg = err instanceof Error ? err.message : 'Gagal menghubungi endpoint GAS.';
      const logEntry: NotificationLogEntry = {
        id: `NTF-${Date.now().toString().slice(-6)}`,
        timestampWita: getNowWitaString(),
        channel: channelMode === 'wa' ? 'WhatsApp' : channelMode === 'email' ? 'Email' : 'WA + Email',
        recipientName: params.recipientName,
        recipientEmail: emailTarget,
        recipientWa: waTarget,
        senderAlias,
        subject: params.subject,
        category: params.category,
        status: 'Gagal',
      };
      return {
        ok: false,
        mode: 'gas',
        waSent: false,
        waError: errMsg,
        emailSent: false,
        emailError: errMsg,
        message: errMsg,
        logEntry,
      };
    }
  }

  // Mock mode ONLY
  await new Promise((r) => setTimeout(r, 450));
  const logEntry: NotificationLogEntry = {
    id: `NTF-${Date.now().toString().slice(-6)}`,
    timestampWita: getNowWitaString(),
    channel: channelMode === 'wa' ? 'WhatsApp' : channelMode === 'email' ? 'Email' : 'WA + Email',
    recipientName: params.recipientName,
    recipientEmail: emailTarget,
    recipientWa: waTarget,
    senderAlias,
    subject: params.subject,
    category: params.category,
    status: 'Simulasi Lokal',
  };

  return {
    ok: true,
    mode: 'mock',
    waSent: channelMode !== 'email',
    emailSent: channelMode !== 'wa',
    usedAlias: senderAlias,
    message: 'Mode Simulasi Lokal aktif (belum mengirim ke server live). Aktifkan Mode Live GAS untuk pengiriman nyata.',
    logEntry,
  };
}
