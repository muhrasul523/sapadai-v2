import { apiService } from '../services/apiService';
import {
  DEFAULT_WA_ADMIN_FEATURE_FLAGS,
  type AuthRole,
  type WaAdminFeatureFlags,
  type WaAdminFeatureKey,
  type WaAdminPermissionConfig,
} from '../types/sapadai';
import { normalizeWhatsApp } from './formatters';

export interface WaValidationOutcome {
  okToProceed: boolean;
  status: 'idle' | 'checking' | 'active' | 'inactive' | 'invalid_format' | 'gateway_offline' | 'error';
  normalizedPhone: string;
  displayName?: string;
  avatarUrl?: string;
  about?: string;
  message: string;
}

const WA_CHECK_CACHE_TTL_MS = 5 * 60 * 1000;
const waCheckCache = new Map<string, { outcome: WaValidationOutcome; expiresAt: number }>();

export function clearWaCheckCache(phone?: string): void {
  if (!phone) {
    waCheckCache.clear();
    return;
  }
  const clean = normalizeWhatsApp(phone);
  if (clean) waCheckCache.delete(clean);
}

export async function validateWaNumberActive(
  phone: string,
  options?: { forceRefresh?: boolean; sessionId?: string }
): Promise<WaValidationOutcome> {
  const raw = String(phone || '').trim();
  const clean = normalizeWhatsApp(raw);

  if (!clean || clean.length < 10 || clean.length > 15 || !/^\d+$/.test(clean)) {
    return {
      okToProceed: false,
      status: 'invalid_format',
      normalizedPhone: clean,
      message: 'Format nomor WhatsApp tidak valid (gunakan 10–15 digit, misal 0812... atau 62812...).',
    };
  }

  if (!options?.forceRefresh) {
    const hit = waCheckCache.get(clean);
    if (hit && hit.expiresAt > Date.now()) {
      return hit.outcome;
    }
  }

  try {
    const res = await apiService.waCheckNumber({
      phone: clean,
      sessionId: options?.sessionId,
      forceRefresh: Boolean(options?.forceRefresh),
    });

    if (!res.ok) {
      return {
        okToProceed: true,
        status: 'gateway_offline',
        normalizedPhone: clean,
        message: res.error || 'Gateway WA belum dapat dihubungi; validasi format lolos.',
      };
    }

    if (!res.gatewayConnected || res.isRegistered === null) {
      return {
        okToProceed: true,
        status: 'gateway_offline',
        normalizedPhone: clean,
        message:
          res.message ||
          res.result?.message ||
          'Perangkat WA Gateway belum terhubung; sementara hanya validasi format nomor yang diterapkan.',
      };
    }

    if (res.isRegistered === true) {
      const outcome: WaValidationOutcome = {
        okToProceed: true,
        status: 'active',
        normalizedPhone: res.result?.phone || clean,
        displayName: res.result?.name || '',
        avatarUrl: res.result?.avatarUrl || '',
        about: res.result?.about || '',
        message: res.result?.name
          ? `Nomor WA aktif (${res.result.name}).`
          : 'Nomor WhatsApp aktif & terdaftar.',
      };
      waCheckCache.set(clean, { outcome, expiresAt: Date.now() + WA_CHECK_CACHE_TTL_MS });
      return outcome;
    }

    const inactiveOutcome: WaValidationOutcome = {
      okToProceed: false,
      status: 'inactive',
      normalizedPhone: res.result?.phone || clean,
      message:
        res.result?.message ||
        'Nomor ini tidak terdaftar / tidak aktif di WhatsApp. Mohon gunakan nomor WA yang aktif.',
    };
    waCheckCache.set(clean, {
      outcome: inactiveOutcome,
      expiresAt: Date.now() + 60 * 1000,
    });
    return inactiveOutcome;
  } catch (err) {
    return {
      okToProceed: true,
      status: 'error',
      normalizedPhone: clean,
      message: err instanceof Error ? err.message : 'Gagal menghubungi server pengecekan WA.',
    };
  }
}

export async function validateMultipleWaNumbers(
  entries: Array<{ label: string; phone: string; required?: boolean }>
): Promise<{
  ok: boolean;
  blockingMessage?: string;
  warningMessage?: string;
  results: Record<string, WaValidationOutcome>;
}> {
  const results: Record<string, WaValidationOutcome> = {};
  const warnings: string[] = [];

  for (const item of entries) {
    const trimmed = String(item.phone || '').trim();
    if (!trimmed) {
      if (item.required) {
        return {
          ok: false,
          blockingMessage: `${item.label} wajib diisi.`,
          results,
        };
      }
      continue;
    }
    const outcome = await validateWaNumberActive(trimmed);
    results[item.label] = outcome;
    if (!outcome.okToProceed) {
      return {
        ok: false,
        blockingMessage: `${item.label} (${outcome.normalizedPhone || trimmed}): ${outcome.message}`,
        results,
      };
    }
    if (outcome.status === 'gateway_offline') {
      warnings.push(`${item.label}: WA Gateway belum terhubung (lolos format).`);
    }
  }

  return {
    ok: true,
    warningMessage: warnings.length > 0 ? warnings[0] : undefined,
    results,
  };
}

export function normalizeWaPermissionConfig(
  cfg?: Partial<WaAdminPermissionConfig> | null
): WaAdminPermissionConfig {
  const srcDef: Partial<WaAdminFeatureFlags> = cfg?.defaultAdminPermissions || {};
  const defaultAdminPermissions: WaAdminFeatureFlags = {
    connect: Boolean(srcDef.connect ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.connect),
    live_chat: Boolean(srcDef.live_chat ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.live_chat),
    cek_nomor: Boolean(srcDef.cek_nomor ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.cek_nomor),
    groups: Boolean(srcDef.groups ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.groups),
    kirim_pesan: Boolean(srcDef.kirim_pesan ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.kirim_pesan),
    riwayat_bc: Boolean(srcDef.riwayat_bc ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.riwayat_bc),
    auto_notif: Boolean(srcDef.auto_notif ?? DEFAULT_WA_ADMIN_FEATURE_FLAGS.auto_notif),
  };

  const byAdminId: Record<string, WaAdminFeatureFlags> = {};
  if (cfg?.byAdminId && typeof cfg.byAdminId === 'object') {
    for (const [k, val] of Object.entries(cfg.byAdminId)) {
      const id = String(k || '').trim();
      if (!id || !val) continue;
      byAdminId[id] = {
        connect: Boolean(val.connect),
        live_chat: Boolean(val.live_chat),
        cek_nomor: Boolean(val.cek_nomor),
        groups: Boolean(val.groups),
        kirim_pesan: Boolean(val.kirim_pesan),
        riwayat_bc: Boolean(val.riwayat_bc),
        auto_notif: Boolean(val.auto_notif),
      };
    }
  }

  return {
    defaultAdminPermissions,
    byAdminId,
    updatedAt: cfg?.updatedAt || '',
    updatedBy: cfg?.updatedBy || '',
  };
}

export function resolveUserWaPermissions(
  role: AuthRole,
  userId: string,
  config?: WaAdminPermissionConfig | null
): {
  isSuperAdmin: boolean;
  flags: WaAdminFeatureFlags;
  hasAnyAccess: boolean;
  allowedKeys: WaAdminFeatureKey[];
} {
  if (role === 'super_admin') {
    const allTrue: WaAdminFeatureFlags = {
      connect: true,
      live_chat: true,
      cek_nomor: true,
      groups: true,
      kirim_pesan: true,
      riwayat_bc: true,
      auto_notif: true,
    };
    return {
      isSuperAdmin: true,
      flags: allTrue,
      hasAnyAccess: true,
      allowedKeys: Object.keys(allTrue) as WaAdminFeatureKey[],
    };
  }

  if (role === 'admin' || role === 'admin_muslimah') {
    const norm = normalizeWaPermissionConfig(config);
    const uid = String(userId || '').trim();
    const eff = (uid && norm.byAdminId[uid]) ? norm.byAdminId[uid] : norm.defaultAdminPermissions;
    const allowedKeys = (Object.keys(eff) as WaAdminFeatureKey[]).filter((k) => eff[k] === true);
    return {
      isSuperAdmin: false,
      flags: eff,
      hasAnyAccess: allowedKeys.length > 0,
      allowedKeys,
    };
  }

  const allFalse: WaAdminFeatureFlags = {
    connect: false,
    live_chat: false,
    cek_nomor: false,
    groups: false,
    kirim_pesan: false,
    riwayat_bc: false,
    auto_notif: false,
  };
  return {
    isSuperAdmin: false,
    flags: allFalse,
    hasAnyAccess: false,
    allowedKeys: [],
  };
}

export const WA_ADMIN_FEATURE_META: Array<{
  key: WaAdminFeatureKey;
  label: string;
  description: string;
}> = [
  {
    key: 'live_chat',
    label: 'Obrolan WA',
    description: 'Melihat inbox, membaca riwayat pesan, dan membalas chat WhatsApp langsung.',
  },
  {
    key: 'kirim_pesan',
    label: 'Kirim Pesan & Broadcast',
    description: 'Mengirim pesan massal / terjadwal ke Dai, grup terdaftar, atau input manual.',
  },
  {
    key: 'riwayat_bc',
    label: 'Riwayat BC & Log Pesan',
    description: 'Memantau progres broadcast, rincian penerima, jeda/batalkan, dan log pesan.',
  },
  {
    key: 'groups',
    label: 'Grup WA Terkontrol & Audit',
    description: 'Mengelola grup terpilih, cek Dai belum bergabung, dan audit keanggotaan di luar kelompok.',
  },
  {
    key: 'cek_nomor',
    label: 'Cek Nomor WA Aktif',
    description: 'Memeriksa keaktifan nomor WhatsApp secara tunggal maupun massal.',
  },
  {
    key: 'connect',
    label: 'Perangkat & Konek WA',
    description: 'Melihat perangkat WA, scan QR, kode 8 digit, atau logout perangkat.',
  },
  {
    key: 'auto_notif',
    label: 'Notifikasi Otomatis & Reminder',
    description: 'Mengatur notifikasi otomatis sistem dan jadwal pengingat laporan kinerja.',
  },
];
