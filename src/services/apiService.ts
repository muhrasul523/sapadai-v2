import { INITIAL_MOCK_DATA } from '../data/mockData';
import { loadBranding, saveBrandingLocal } from './brandingService';
import { OFFICIAL_UNITS } from './wilayahService';
import type {
  AccountCredentialRow,
  ActivityLogItem,
  AppBrandingSettings,
  AuthRole,
  BackendConfig,
  ContactPerson,
  DocumentItem,
  KafalahRecord,
  LeaveRequest,
  LoginAuthResponse,
  MonthlyReport,
  PlacementHistoryItem,
  PlacementUnitItem,
  ProfileSaveExtras,
  SapadaiStateSnapshot,
  UserAccount,
  UserRole,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import {
  buildProfileFlatRecord,
  mergeFlatProfileIntoUser,
} from '../utils/profileHelpers';

const MOCK_PASSWORDS_KEY = 'sapadai_mock_passwords_v1';
const DEFAULT_PLACEHOLDER_PASS = '*Silakan ganti kata sandi sekarang*';

interface LocalOtpEntry {
  otp: string;
  expiresAt: number;
  userId: string;
  nama: string;
  waLama?: string;
  waBaru?: string;
  email?: string;
}

const LOCAL_ACCOUNT_OTP_CACHE = new Map<string, LocalOtpEntry>();

function loadMockPasswords(): Record<string, string> {
  try {
    const raw = localStorage.getItem(MOCK_PASSWORDS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

function saveMockPasswords(map: Record<string, string>): void {
  try {
    localStorage.setItem(MOCK_PASSWORDS_KEY, JSON.stringify(map));
  } catch {
    // ignore
  }
}

function generateLocalOtp6(): string {
  try {
    const arr = new Uint32Array(1);
    crypto.getRandomValues(arr);
    return String(100000 + (arr[0] % 900000));
  } catch {
    return String(Math.floor(100000 + Math.random() * 900000));
  }
}

function readCurrentActorMeta(snap: SapadaiStateSnapshot): {
  actorId: string;
  actorName: string;
  actorRole: string;
} {
  try {
    const raw = localStorage.getItem('sapadai_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { userId?: string; role?: string };
      const u = snap.users.find((x) => x.id === parsed.userId);
      return {
        actorId: parsed.userId || u?.id || 'SYSTEM',
        actorName: u?.namaLengkap || parsed.userId || 'Sistem',
        actorRole: parsed.role || u?.role || 'public',
      };
    }
  } catch {
    // ignore
  }
  return { actorId: 'SYSTEM', actorName: 'Sistem', actorRole: 'public' };
}

function pushLocalActivity(
  snap: SapadaiStateSnapshot,
  entry: Omit<ActivityLogItem, 'id' | 'timestamp'>
): ActivityLogItem {
  const item: ActivityLogItem = {
    id: `ACT-${Date.now().toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`,
    timestamp: `${nowTimestampWita()} WITA`,
    ...entry,
  };
  const existing = Array.isArray(snap.activityLogs) ? snap.activityLogs : [];
  snap.activityLogs = [item, ...existing].slice(0, 600);
  return item;
}

const DATA_STORAGE_KEY = 'sapadai_data_v1';
const DATA_SOURCE_KEY = 'sapadai_data_source_v1';
const CONFIG_STORAGE_KEY = 'sapadai_backend_config_v1';

const DEFAULT_CONFIG: BackendConfig = {
  mode: 'mock',
  gasEndpointUrl: '',
  apiToken: '',
  driveFolderId: '',
  lastSyncedAt: null,
};

function cloneInitialData(): SapadaiStateSnapshot {
  return JSON.parse(JSON.stringify(INITIAL_MOCK_DATA));
}

export function createEmptyLiveSnapshot(): SapadaiStateSnapshot {
  return {
    users: [],
    units: OFFICIAL_UNITS.map((u) => ({ ...u })),
    placementHistory: [],
    reports: [],
    kafalah: [],
    leaves: [],
    documents: [],
    contacts: [],
    activityLogs: [],
  };
}

function normalizeUserRolesList(users: UserAccount[]): UserAccount[] {
  return users.map((u) => ({
    ...u,
    roles:
      Array.isArray(u.roles) && u.roles.length > 0
        ? u.roles
        : u.role === 'super_admin'
          ? ['super_admin', 'admin', 'dai']
          : u.role === 'admin'
            ? ['admin', 'dai']
            : u.role === 'admin_muslimah'
              ? ['admin_muslimah', 'daiyah']
              : [u.role || 'dai'],
  }));
}

function nowTimestampWita(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  const ss = String(d.getSeconds()).padStart(2, '0');
  return `${y}-${m}-${day} ${hh}:${mm}:${ss}`;
}

export const apiService = {
  getConfig(): BackendConfig {
    try {
      const raw = localStorage.getItem(CONFIG_STORAGE_KEY);
      if (!raw) return { ...DEFAULT_CONFIG };
      return { ...DEFAULT_CONFIG, ...JSON.parse(raw) };
    } catch {
      return { ...DEFAULT_CONFIG };
    }
  },

  saveConfig(next: Partial<BackendConfig>): BackendConfig {
    const prev = this.getConfig();
    const merged = { ...prev, ...next };
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
      // When switching into Live GAS mode, never keep old mock dummy rows in local cache
      if (merged.mode === 'gas' && localStorage.getItem(DATA_SOURCE_KEY) !== 'gas') {
        const emptyLive = createEmptyLiveSnapshot();
        localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(emptyLive));
        localStorage.setItem(DATA_SOURCE_KEY, 'gas');
      }
    } catch {
      // ignore storage quota errors
    }
    return merged;
  },

  loadLocalSnapshot(): SapadaiStateSnapshot {
    const cfg = this.getConfig();
    try {
      const source = localStorage.getItem(DATA_SOURCE_KEY);
      const raw = localStorage.getItem(DATA_STORAGE_KEY);

      // Strict Live Mode guard: NEVER display mock dummy data when Mode Live GAS is active
      if (cfg.mode === 'gas') {
        if (!raw || source !== 'gas') {
          const emptyLive = createEmptyLiveSnapshot();
          localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(emptyLive));
          localStorage.setItem(DATA_SOURCE_KEY, 'gas');
          return emptyLive;
        }
        const parsedLive = JSON.parse(raw) as SapadaiStateSnapshot;
        return {
          users: Array.isArray(parsedLive.users) ? normalizeUserRolesList(parsedLive.users) : [],
          units:
            Array.isArray(parsedLive.units) && parsedLive.units.length > 0
              ? parsedLive.units
              : OFFICIAL_UNITS.map((u) => ({ ...u })),
          placementHistory: Array.isArray(parsedLive.placementHistory) ? parsedLive.placementHistory : [],
          reports: Array.isArray(parsedLive.reports) ? parsedLive.reports : [],
          kafalah: Array.isArray(parsedLive.kafalah) ? parsedLive.kafalah : [],
          leaves: Array.isArray(parsedLive.leaves) ? parsedLive.leaves : [],
          documents: Array.isArray(parsedLive.documents) ? parsedLive.documents : [],
          contacts: Array.isArray(parsedLive.contacts) ? parsedLive.contacts : [],
          branding: parsedLive.branding || loadBranding(),
          activityLogs: Array.isArray(parsedLive.activityLogs) ? parsedLive.activityLogs : [],
        };
      }

      if (!raw || source === 'gas') {
        const init = cloneInitialData();
        init.activityLogs = init.activityLogs || [];
        localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(init));
        localStorage.setItem(DATA_SOURCE_KEY, 'mock');
        return init;
      }
      const parsed = JSON.parse(raw) as SapadaiStateSnapshot;
      const fallback = cloneInitialData();
      if (Array.isArray(parsed.users)) {
        parsed.users = normalizeUserRolesList(parsed.users);
      }
      if (!Array.isArray(parsed.units) || parsed.units.length === 0) {
        parsed.units = OFFICIAL_UNITS.map((u) => ({ ...u }));
      }
      if (!Array.isArray(parsed.placementHistory)) {
        parsed.placementHistory = fallback.placementHistory || [];
      }
      if (!Array.isArray(parsed.activityLogs)) {
        parsed.activityLogs = [];
      }
      return parsed;
    } catch {
      return cfg.mode === 'gas' ? createEmptyLiveSnapshot() : cloneInitialData();
    }
  },

  saveLocalSnapshot(snapshot: SapadaiStateSnapshot, sourceOverride?: 'gas' | 'mock'): void {
    try {
      const cfg = this.getConfig();
      localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(snapshot));
      localStorage.setItem(DATA_SOURCE_KEY, sourceOverride || cfg.mode);
    } catch {
      // ignore storage quota errors
    }
  },

  clearMockDataForLiveMode(): SapadaiStateSnapshot {
    const empty = createEmptyLiveSnapshot();
    this.saveLocalSnapshot(empty, 'gas');
    return empty;
  },

  resetSampleData(): SapadaiStateSnapshot {
    const fresh = cloneInitialData();
    this.saveLocalSnapshot(fresh, 'mock');
    return fresh;
  },

  async testGasConnection(url: string): Promise<{ ok: boolean; message: string }> {
    if (!url || !url.startsWith('https://script.google.com/')) {
      return {
        ok: false,
        message: 'Masukkan URL Web App Google Apps Script yang valid (https://script.google.com/macros/s/.../exec).',
      };
    }
    try {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}action=ping`);
      if (!res.ok) {
        return { ok: false, message: `Server merespons dengan status HTTP ${res.status}.` };
      }
      const data = await res.json();
      if (data?.ok) {
        return { ok: true, message: `Terhubung ke ${data.app || 'SAPADAI GAS API'} (${data.timestamp || 'OK'}).` };
      }
      return { ok: false, message: data?.error || 'Respons GAS tidak sesuai format SAPADAI.' };
    } catch {
      return {
        ok: false,
        message: 'Gagal menghubungi endpoint GAS. Pastikan Web App di-deploy dengan akses "Anyone" dan URL sudah benar.',
      };
    }
  },

  async bootstrap(): Promise<{ data: SapadaiStateSnapshot; source: 'mock' | 'gas'; notice?: string }> {
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
      try {
        const res = await fetch(
          `${cfg.gasEndpointUrl}${cfg.gasEndpointUrl.includes('?') ? '&' : '?'}action=bootstrap`
        );
        if (res.ok) {
          const json = await res.json();
          if (json?.ok && json.data) {
            // Strict Live Mode: trust GAS arrays 100% — NEVER inject dummy/mock rows when a sheet is empty!
            const liveSnapshot: SapadaiStateSnapshot = {
              users: Array.isArray(json.data.users) ? normalizeUserRolesList(json.data.users) : [],
              units:
                Array.isArray(json.data.units) && json.data.units.length > 0
                  ? json.data.units
                  : OFFICIAL_UNITS.map((u) => ({ ...u })),
              placementHistory: Array.isArray(json.data.placementHistory)
                ? json.data.placementHistory
                : [],
              reports: Array.isArray(json.data.reports) ? json.data.reports : [],
              kafalah: Array.isArray(json.data.kafalah) ? json.data.kafalah : [],
              leaves: Array.isArray(json.data.leaves) ? json.data.leaves : [],
              documents: Array.isArray(json.data.documents) ? json.data.documents : [],
              contacts: Array.isArray(json.data.contacts) ? json.data.contacts : [],
              branding: json.data.branding
                ? saveBrandingLocal(json.data.branding as Partial<AppBrandingSettings>)
                : loadBranding(),
              activityLogs: Array.isArray(json.data.activityLogs) ? json.data.activityLogs : [],
            };
            this.saveLocalSnapshot(liveSnapshot, 'gas');
            this.saveConfig({ lastSyncedAt: new Date().toISOString() });
            return { data: liveSnapshot, source: 'gas' };
          }
        }
        return {
          data: this.loadLocalSnapshot(),
          source: 'gas',
          notice: 'Endpoint GAS merespons error; menampilkan cache data live terakhir (tanpa data dummy).',
        };
      } catch {
        return {
          data: this.loadLocalSnapshot(),
          source: 'gas',
          notice: 'Endpoint GAS belum terjangkau; menampilkan cache data live terakhir (tanpa data dummy).',
        };
      }
    }
    return { data: this.loadLocalSnapshot(), source: 'mock' };
  },

  async postToGasIfEnabled(
    action: string,
    payload: unknown
  ): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
    const cfg = this.getConfig();
    if (cfg.mode !== 'gas' || !cfg.gasEndpointUrl) return { ok: true };
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          adminToken: cfg.apiToken || undefined,
          token: cfg.apiToken || undefined,
          payload,
        }),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        return { ok: false, error: `Respons GAS bukan JSON valid (HTTP ${res.status})` };
      }
      if (json.ok) {
        this.saveConfig({ lastSyncedAt: new Date().toISOString() });
        return { ok: true, data: json };
      }
      return { ok: false, error: String(json.error || `Gagal menjalankan ${action}`), data: json };
    } catch {
      return { ok: false, error: 'Gagal menghubungi URL Web App GAS. Periksa koneksi & akses "Anyone".' };
    }
  },

  async saveGatewayConfigToGas(payload: {
    wapisenderBaseUrl?: string;
    wapisenderApiKey?: string;
    wapisenderDeviceKey?: string;
    emailSenderAlias?: string;
    emailSenderName?: string;
    driveFolderId?: string;
  }): Promise<{ ok: boolean; message: string }> {
    const cfg = this.getConfig();
    if (cfg.mode !== 'gas' || !cfg.gasEndpointUrl) {
      return { ok: true, message: 'Tersimpan lokal (Mode Simulasi).' };
    }
    const res = await this.postToGasIfEnabled('saveGatewayConfig', payload);
    if (res.ok) {
      return { ok: true, message: 'Konfigurasi Wapisender & Email berhasil disimpan ke Script Properties GAS.' };
    }
    return { ok: false, message: res.error || 'Gagal menyinkronkan konfigurasi ke GAS.' };
  },

  // --- CRUD Mutations (update local store immediately + sync GAS if configured) ---

  async upsertUser(user: UserAccount): Promise<SapadaiStateSnapshot> {
    const normalized: UserAccount = {
      ...user,
      whatsapp: normalizeWhatsApp(user.whatsapp),
      profil: {
        ...user.profil,
        kontakDaruratWa: normalizeWhatsApp(user.profil.kontakDaruratWa),
      },
    };
    const snap = this.loadLocalSnapshot();
    const idx = snap.users.findIndex((u) => u.id === normalized.id);
    if (idx >= 0) snap.users[idx] = normalized;
    else snap.users.unshift(normalized);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertUser', normalized);
    return snap;
  },

  async upsertSdmAccount(
    user: UserAccount,
    previousId?: string
  ): Promise<SapadaiStateSnapshot> {
    const normalized: UserAccount = {
      ...user,
      whatsapp: normalizeWhatsApp(user.whatsapp),
      profil: {
        ...user.profil,
        kontakDaruratWa: normalizeWhatsApp(user.profil.kontakDaruratWa),
      },
    };
    const snap = this.loadLocalSnapshot();
    const matchId = previousId || normalized.id;
    const idx = snap.users.findIndex((u) => u.id === matchId);
    const beforeUser = idx >= 0 ? snap.users[idx] : null;
    if (idx >= 0) snap.users[idx] = normalized;
    else snap.users.unshift(normalized);

    if (previousId && previousId !== normalized.id && Array.isArray(snap.placementHistory)) {
      snap.placementHistory = snap.placementHistory.map((h) =>
        h.idDai === previousId
          ? { ...h, idDai: normalized.id, nama: normalized.namaLengkap }
          : h
      );
    }

    const actor = readCurrentActorMeta(snap);
    pushLocalActivity(snap, {
      ...actor,
      module: 'SDM',
      action: beforeUser ? 'EDIT' : 'TAMBAH',
      targetId: normalized.id,
      summary: beforeUser
        ? `Memperbarui data SDM ${normalized.namaLengkap} (${normalized.id})`
        : `Menambahkan SDM baru ${normalized.namaLengkap} (${normalized.id})`,
      beforeJson: beforeUser
        ? JSON.stringify({
            id: beforeUser.id,
            nama: beforeUser.namaLengkap,
            wa: beforeUser.whatsapp,
            gender: beforeUser.gender,
          })
        : undefined,
      afterJson: JSON.stringify({
        id: normalized.id,
        nama: normalized.namaLengkap,
        wa: normalized.whatsapp,
        gender: normalized.gender,
      }),
      status: 'BERHASIL',
    });

    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertSdm', {
      previousId: matchId,
      user: normalized,
      actor,
    });
    return snap;
  },

  async saveBranding(
    branding: Partial<AppBrandingSettings>
  ): Promise<{ branding: AppBrandingSettings; synced: boolean; message: string }> {
    const saved = saveBrandingLocal(branding);
    const snap = this.loadLocalSnapshot();
    snap.branding = saved;
    this.saveLocalSnapshot(snap);
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
      const res = await this.postToGasIfEnabled('saveBranding', saved);
      if (res.ok) {
        return {
          branding: saved,
          synced: true,
          message: 'Identitas aplikasi, logo, favicon & preview link tersimpan ke perangkat dan Google Sheets.',
        };
      }
      return {
        branding: saved,
        synced: false,
        message: `Tersimpan lokal, namun sinkronisasi GAS gagal: ${res.error || 'Periksa endpoint GAS.'}`,
      };
    }
    return {
      branding: saved,
      synced: true,
      message: 'Identitas aplikasi, logo, favicon & preview link berhasil diperbarui.',
    };
  },

  async savePlacementMutation(params: {
    user: UserAccount;
    previousId?: string;
    recordHistory: boolean;
  }): Promise<SapadaiStateSnapshot> {
    const { user, previousId, recordHistory } = params;
    const timestamp = nowTimestampWita();
    const normalized: UserAccount = {
      ...user,
      whatsapp: normalizeWhatsApp(user.whatsapp),
      lastUpdatePenempatan: timestamp,
      profil: {
        ...user.profil,
        kontakDaruratWa: normalizeWhatsApp(user.profil.kontakDaruratWa),
      },
    };

    const snap = this.loadLocalSnapshot();
    const matchId = previousId || normalized.id;
    const idx = snap.users.findIndex((u) => u.id === matchId);
    const beforeUser = idx >= 0 ? snap.users[idx] : null;
    if (idx >= 0) snap.users[idx] = normalized;
    else snap.users.unshift(normalized);

    // If ID_Dai was edited by Super Admin, update references in placementHistory too
    const history = Array.isArray(snap.placementHistory) ? [...snap.placementHistory] : [];
    if (previousId && previousId !== normalized.id) {
      for (let i = 0; i < history.length; i++) {
        if (history[i].idDai === previousId) {
          history[i] = { ...history[i], idDai: normalized.id, nama: normalized.namaLengkap };
        }
      }
    }

    let newHistoryEntry: PlacementHistoryItem | null = null;
    if (recordHistory) {
      newHistoryEntry = {
        idRiwayat: `RWY-${Date.now()}`,
        idDai: normalized.id,
        nama: normalized.namaLengkap,
        gender: normalized.gender,
        status: normalized.statusKeaktifan,
        idPenempatan: normalized.idPenempatan || '',
        unit: normalized.unitPenempatan || '',
        idWilayah: normalized.idWilayah || '',
        pulau: normalized.pulauPenempatan || '',
        provinsi: normalized.provinsiPenempatan || '',
        kabupaten: normalized.kabupatenPenempatan || '',
        kecamatan: normalized.kecamatanPenempatan || '',
        kelurahan: normalized.kelurahanPenempatan || '',
        skPenempatan: normalized.skPenempatan || normalized.nomorSK || '',
        tanggalMutasi: normalized.tanggalMutasi || normalized.tanggalSK || new Date().toISOString().slice(0, 10),
      };
      history.unshift(newHistoryEntry);
    }

    snap.placementHistory = history;
    const actor = readCurrentActorMeta(snap);
    pushLocalActivity(snap, {
      ...actor,
      module: 'Penempatan',
      action: beforeUser ? 'EDIT' : 'TAMBAH',
      targetId: normalized.id,
      summary: `Penempatan ${normalized.namaLengkap}: ${normalized.statusKeaktifan} · ${normalized.unitPenempatan || '-'} (${normalized.kabupatenPenempatan || normalized.provinsiPenempatan || '-'})`,
      beforeJson: beforeUser
        ? JSON.stringify({
            status: beforeUser.statusKeaktifan,
            unit: beforeUser.unitPenempatan || '',
            provinsi: beforeUser.provinsiPenempatan || '',
            kabupaten: beforeUser.kabupatenPenempatan || '',
            sk: beforeUser.skPenempatan || beforeUser.nomorSK || '',
          })
        : undefined,
      afterJson: JSON.stringify({
        status: normalized.statusKeaktifan,
        unit: normalized.unitPenempatan || '',
        provinsi: normalized.provinsiPenempatan || '',
        kabupaten: normalized.kabupatenPenempatan || '',
        sk: normalized.skPenempatan || normalized.nomorSK || '',
      }),
      status: 'BERHASIL',
    });

    this.saveLocalSnapshot(snap);

    await this.postToGasIfEnabled('saveMutasi', {
      previousId: previousId || normalized.id,
      user: normalized,
      historyEntry: newHistoryEntry,
      recordHistory,
      actor,
    });
    return snap;
  },

  async batchImportPlacements(importedUsers: UserAccount[]): Promise<{
    snapshot: SapadaiStateSnapshot;
    added: number;
    updated: number;
  }> {
    const snap = this.loadLocalSnapshot();
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.trim().toUpperCase(), i));

    let added = 0;
    let updated = 0;
    const timestamp = nowTimestampWita();
    const normalizedBatch: UserAccount[] = [];

    for (const incoming of importedUsers) {
      const cleanId = incoming.id.trim().toUpperCase();
      if (!cleanId) continue;

      const existingIdx = byId.get(cleanId);
      if (existingIdx !== undefined) {
        const existing = snap.users[existingIdx];
        const mergedUser: UserAccount = {
          ...existing,
          id: existing.id,
          namaLengkap: existing.namaLengkap || incoming.namaLengkap,
          whatsapp: existing.whatsapp || normalizeWhatsApp(incoming.whatsapp),
          email: existing.email || incoming.email,
          gender: existing.gender || incoming.gender,
          role: existing.role,
          roles: existing.roles?.length ? existing.roles : incoming.roles,
          statusKeaktifan: incoming.statusKeaktifan || existing.statusKeaktifan,
          idPenempatan: incoming.idPenempatan || existing.idPenempatan,
          unitPenempatan: incoming.unitPenempatan || existing.unitPenempatan,
          idWilayah: incoming.idWilayah || existing.idWilayah,
          pulauPenempatan: incoming.pulauPenempatan ?? existing.pulauPenempatan,
          provinsiPenempatan: incoming.provinsiPenempatan ?? existing.provinsiPenempatan,
          kabupatenPenempatan: incoming.kabupatenPenempatan ?? existing.kabupatenPenempatan,
          kecamatanPenempatan: incoming.kecamatanPenempatan ?? existing.kecamatanPenempatan,
          kelurahanPenempatan: incoming.kelurahanPenempatan ?? existing.kelurahanPenempatan,
          skPenempatan: incoming.skPenempatan || existing.skPenempatan,
          nomorSK: incoming.skPenempatan || incoming.nomorSK || existing.nomorSK,
          tanggalMutasi: incoming.tanggalMutasi || existing.tanggalMutasi,
          tanggalSK: incoming.tanggalMutasi || incoming.tanggalSK || existing.tanggalSK,
          lastUpdatePenempatan: incoming.lastUpdatePenempatan || timestamp,
          profil: {
            ...incoming.profil,
            ...existing.profil,
            almamater: existing.profil.almamater || incoming.profil.almamater,
            tahunTugasMulai: existing.profil.tahunTugasMulai || incoming.profil.tahunTugasMulai,
          },
          tanggungan: existing.tanggungan?.length ? existing.tanggungan : incoming.tanggungan,
        };
        snap.users[existingIdx] = mergedUser;
        normalizedBatch.push(mergedUser);
        updated++;
      } else {
        const normIncoming: UserAccount = {
          ...incoming,
          id: cleanId,
          whatsapp: normalizeWhatsApp(incoming.whatsapp),
          lastUpdatePenempatan: incoming.lastUpdatePenempatan || timestamp,
        };
        snap.users.push(normIncoming);
        byId.set(cleanId, snap.users.length - 1);
        normalizedBatch.push(normIncoming);
        added++;
      }
    }

    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('batchImportPenempatan', { rows: normalizedBatch });
    return { snapshot: snap, added, updated };
  },

  async batchImportSdm(importedUsers: UserAccount[]): Promise<{
    snapshot: SapadaiStateSnapshot;
    added: number;
    updated: number;
  }> {
    const snap = this.loadLocalSnapshot();
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.toUpperCase(), i));

    let added = 0;
    let updated = 0;
    const normalizedBatch: UserAccount[] = [];

    for (const incoming of importedUsers) {
      const cleanId = incoming.id.trim().toUpperCase();
      const cleanNama = incoming.namaLengkap.trim();
      if (!cleanId || !cleanNama) continue;

      const normIncoming: UserAccount = {
        ...incoming,
        id: cleanId,
        namaLengkap: cleanNama,
        whatsapp: normalizeWhatsApp(incoming.whatsapp),
      };

      const existingIdx = byId.get(cleanId);
      if (existingIdx !== undefined) {
        const existing = snap.users[existingIdx];
        const autoDaiRole: AuthRole = normIncoming.gender === 'P' ? 'daiyah' : 'dai';
        const elevated = (existing.roles || [existing.role]).filter(
          (r) => r === 'super_admin' || r === 'admin' || r === 'admin_muslimah'
        );
        const mergedUser: UserAccount = {
          ...existing,
          namaLengkap: normIncoming.namaLengkap,
          gender: normIncoming.gender,
          whatsapp: normIncoming.whatsapp || existing.whatsapp,
          role: elevated.length > 0 ? existing.role : autoDaiRole,
          roles: Array.from(new Set([...elevated, autoDaiRole])),
        };
        snap.users[existingIdx] = mergedUser;
        normalizedBatch.push(mergedUser);
        updated++;
      } else {
        snap.users.push(normIncoming);
        byId.set(cleanId, snap.users.length - 1);
        normalizedBatch.push(normIncoming);
        added++;
      }
    }

    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('batchImportSdm', { rows: normalizedBatch });
    return { snapshot: snap, added, updated };
  },

  async upsertUnit(unit: PlacementUnitItem): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const list = Array.isArray(snap.units) ? [...snap.units] : OFFICIAL_UNITS.map((u) => ({ ...u }));
    const idx = list.findIndex((u) => u.unit.toLowerCase() === unit.unit.trim().toLowerCase());
    const clean = { kode: unit.kode.trim(), unit: unit.unit.trim() };
    if (idx >= 0) list[idx] = clean;
    else list.push(clean);
    snap.units = list;
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertUnit', clean);
    return snap;
  },

  async deleteUnit(unitName: string): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.units = (snap.units || OFFICIAL_UNITS).filter((u) => u.unit !== unitName);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('deleteUnit', { unit: unitName });
    return snap;
  },

  async upsertReport(report: MonthlyReport): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.reports.findIndex((r) => r.id === report.id);
    if (idx >= 0) snap.reports[idx] = report;
    else snap.reports.unshift(report);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertReport', report);
    return snap;
  },

  async upsertKafalah(record: KafalahRecord): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.kafalah.findIndex((k) => k.id === record.id);
    if (idx >= 0) snap.kafalah[idx] = record;
    else snap.kafalah.unshift(record);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertKafalah', record);
    return snap;
  },

  async upsertLeave(leave: LeaveRequest): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.leaves.findIndex((l) => l.id === leave.id);
    if (idx >= 0) snap.leaves[idx] = leave;
    else snap.leaves.unshift(leave);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertLeave', leave);
    return snap;
  },

  async upsertDocument(doc: DocumentItem): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.documents.findIndex((d) => d.id === doc.id);
    if (idx >= 0) snap.documents[idx] = doc;
    else snap.documents.unshift(doc);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertDocument', doc);
    return snap;
  },

  async deleteDocument(docId: string): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.documents = snap.documents.filter((d) => d.id !== docId);
    this.saveLocalSnapshot(snap);
    return snap;
  },

  async upsertContact(contact: ContactPerson): Promise<SapadaiStateSnapshot> {
    const normalized: ContactPerson = {
      ...contact,
      whatsapp: normalizeWhatsApp(contact.whatsapp),
    };
    const snap = this.loadLocalSnapshot();
    const idx = snap.contacts.findIndex((c) => c.id === normalized.id);
    if (idx >= 0) snap.contacts[idx] = normalized;
    else snap.contacts.push(normalized);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertContact', normalized);
    return snap;
  },

  /**
   * Login dengan metode Nomor WA atau Email (sesuai Sheet Akun di GAS saat Mode Live, atau lokal saat Simulasi).
   */
  async loginWithCredentials(
    loginType: 'wa' | 'email',
    rawIdentifier: string,
    password: string
  ): Promise<LoginAuthResponse> {
    const cfg = this.getConfig();
    const cleanId =
      loginType === 'wa' ? normalizeWhatsApp(rawIdentifier) : rawIdentifier.trim().toLowerCase();

    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      try {
        const res = await fetch(cfg.gasEndpointUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'processLogin',
            token: cfg.apiToken || undefined,
            payload: {
              loginType,
              userInput: cleanId,
              password,
            },
          }),
        });
        const json = await res.json();
        if (json?.ok && json?.user) {
          const snap = this.loadLocalSnapshot();
          const serverUser = json.user as UserAccount;
          const idx = snap.users.findIndex(
            (u) => u.id.toUpperCase() === serverUser.id.toUpperCase()
          );
          if (idx >= 0) {
            snap.users[idx] = { ...snap.users[idx], ...serverUser };
          } else {
            snap.users.push(serverUser);
          }
          this.saveLocalSnapshot(snap);
          return { ok: true, user: serverUser, source: 'gas' };
        }
        return {
          ok: false,
          error: json?.error || json?.message || 'Kredensial login tidak valid.',
          source: 'gas',
        };
      } catch (err) {
        return {
          ok: false,
          error: `Gagal menghubungi server login GAS: ${err instanceof Error ? err.message : 'Koneksi terputus.'}`,
          source: 'gas',
        };
      }
    }

    // Fallback Mode Simulasi (Lokal)
    const snap = this.loadLocalSnapshot();
    const matched = snap.users.find((u) => {
      if (loginType === 'wa') {
        const normU = normalizeWhatsApp(u.whatsapp);
        return (
          (cleanId && normU === cleanId) ||
          u.id.toLowerCase() === rawIdentifier.trim().toLowerCase()
        );
      }
      return (
        u.email.toLowerCase() === cleanId ||
        u.id.toLowerCase() === rawIdentifier.trim().toLowerCase()
      );
    });

    if (!matched) {
      pushLocalActivity(snap, {
        actorId: '-',
        actorName: rawIdentifier,
        actorRole: 'public',
        module: 'Login',
        action: 'LOGIN',
        targetId: cleanId || rawIdentifier,
        summary: `Login gagal (${loginType.toUpperCase()}): akun tidak ditemukan`,
        status: 'GAGAL',
      });
      this.saveLocalSnapshot(snap);
      return {
        ok: false,
        error:
          loginType === 'wa'
            ? 'Nomor WhatsApp tidak ditemukan di daftar akun.'
            : 'Alamat email tidak ditemukan di daftar akun.',
        source: 'local',
      };
    }

    const isSuper = matched.role === 'super_admin' || matched.roles?.includes('super_admin');
    if (!isSuper && matched.statusKeaktifan && matched.statusKeaktifan !== 'Aktif') {
      pushLocalActivity(snap, {
        actorId: matched.id,
        actorName: matched.namaLengkap,
        actorRole: matched.role,
        module: 'Login',
        action: 'LOGIN',
        targetId: matched.id,
        summary: `Login ditolak: status keaktifan "${matched.statusKeaktifan}"`,
        status: 'GAGAL',
      });
      this.saveLocalSnapshot(snap);
      return {
        ok: false,
        error: `Akun Anda berstatus "${matched.statusKeaktifan}". Hanya Dai/Daiyah aktif yang dapat login. Hubungi Admin Lajnah Dai.`,
        source: 'local',
      };
    }

    if (!password.trim()) {
      return {
        ok: false,
        error: 'Masukkan kata sandi akun Anda.',
        source: 'local',
      };
    }

    const mockPw = loadMockPasswords();
    const storedPw = mockPw[matched.id.toUpperCase()];
    if (storedPw && storedPw !== password.trim()) {
      pushLocalActivity(snap, {
        actorId: matched.id,
        actorName: matched.namaLengkap,
        actorRole: matched.role,
        module: 'Login',
        action: 'LOGIN',
        targetId: matched.id,
        summary: `Login gagal (${loginType.toUpperCase()}): kata sandi tidak cocok`,
        status: 'GAGAL',
      });
      this.saveLocalSnapshot(snap);
      return {
        ok: false,
        error: 'Kata sandi yang Anda masukkan salah.',
        source: 'local',
      };
    }

    pushLocalActivity(snap, {
      actorId: matched.id,
      actorName: matched.namaLengkap,
      actorRole: matched.role,
      module: 'Login',
      action: 'LOGIN',
      targetId: matched.id,
      summary: `Login berhasil via ${loginType === 'wa' ? 'WhatsApp' : 'Email'}`,
      status: 'BERHASIL',
    });
    this.saveLocalSnapshot(snap);

    return { ok: true, user: matched, source: 'local' };
  },

  /**
   * Menyimpan Profil Dai/Daiyah lengkap (69 kolom Update_Profil + Upload Foto KTP & Wajah ke Drive + Riwayat_Edit).
   */
  async saveDetailedProfile(
    user: UserAccount,
    extras?: ProfileSaveExtras
  ): Promise<{
    snapshot: SapadaiStateSnapshot;
    savedUser: UserAccount;
    synced: boolean;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const nowTimestamp = new Date().toLocaleString('id-ID', {
      timeZone: 'Asia/Makassar',
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

    let finalUser: UserAccount = {
      ...user,
      whatsapp: normalizeWhatsApp(user.whatsapp),
      profil: {
        ...user.profil,
        profileUpdatedAt: nowTimestamp,
        fotoKtpUrl: extras?.base64Ktp ? extras.base64Ktp : user.profil.fotoKtpUrl,
        fotoWajahUrl: extras?.base64Wajah ? extras.base64Wajah : user.profil.fotoWajahUrl,
      },
    };

    let synced = false;
    let error: string | undefined;

    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      try {
        const flat = buildProfileFlatRecord(finalUser);
        const res = await fetch(cfg.gasEndpointUrl.trim(), {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=utf-8' },
          body: JSON.stringify({
            action: 'saveProfile',
            token: cfg.apiToken || undefined,
            payload: {
              ...flat,
              base64_ktp: extras?.base64Ktp || '',
              file_name_ktp: extras?.fileNameKtp || '',
              base64_wajah: extras?.base64Wajah || '',
              file_name_wajah: extras?.fileNameWajah || '',
              editor_email: extras?.editorEmail || finalUser.email || '',
            },
          }),
        });
        const json = await res.json();
        if (json?.ok) {
          synced = true;
          finalUser = {
            ...finalUser,
            profil: {
              ...finalUser.profil,
              profileUpdatedAt: json.timestamp || nowTimestamp,
              fotoKtpUrl: json.foto_ktp_url || finalUser.profil.fotoKtpUrl,
              fotoWajahUrl: json.foto_wajah_url || finalUser.profil.fotoWajahUrl,
            },
          };
        } else {
          error = json?.error || json?.message || 'Gagal menyimpan profil ke Google Sheets.';
        }
      } catch (err) {
        error = err instanceof Error ? err.message : 'Gagal terhubung ke Web App GAS.';
      }
    }

    const snap = this.loadLocalSnapshot();
    const idx = snap.users.findIndex((u) => u.id.toUpperCase() === finalUser.id.toUpperCase());
    const prevUser = idx >= 0 ? snap.users[idx] : null;
    if (idx >= 0) snap.users[idx] = finalUser;
    else snap.users.push(finalUser);

    const beforeFlat = prevUser ? buildProfileFlatRecord(prevUser) : {};
    const afterFlat = buildProfileFlatRecord(finalUser);
    const beforeDiff: Record<string, string | number> = {};
    const afterDiff: Record<string, string | number> = {};
    const changedKeys: string[] = [];
    for (const k of Object.keys(afterFlat)) {
      if (k === 'timestamp' || k === 'dai_id') continue;
      const ov = String(beforeFlat[k] ?? '').trim();
      const nv = String(afterFlat[k] ?? '').trim();
      if (ov !== nv) {
        changedKeys.push(k);
        beforeDiff[k] = ov;
        afterDiff[k] = nv;
      }
    }
    const actor = readCurrentActorMeta(snap);
    pushLocalActivity(snap, {
      ...actor,
      module: 'Profil Dai',
      action: prevUser ? 'EDIT' : 'TAMBAH',
      targetId: finalUser.id,
      summary:
        changedKeys.length > 0
          ? `Memperbarui ${changedKeys.length} kolom profil (${changedKeys.slice(0, 4).join(', ')}${changedKeys.length > 4 ? ', ...' : ''})`
          : `Menyimpan profil ${finalUser.namaLengkap}`,
      beforeJson: JSON.stringify(beforeDiff),
      afterJson: JSON.stringify(afterDiff),
      status: 'BERHASIL',
    });

    this.saveLocalSnapshot(snap);

    return { snapshot: snap, savedUser: finalUser, synced, error };
  },

  /**
   * Import massal 69 kolom profil (kompatibel langsung dengan 03 - EDIT PROFIL - Update Profil.csv).
   * Di Mode Live GAS, data dikirim per batch (15 baris) agar duplikasi foto ke Google Drive berjalan aman tanpa timeout.
   */
  async batchImportProfiles(
    flatRows: Record<string, unknown>[],
    onProgress?: (info: {
      processed: number;
      total: number;
      photosCopied: number;
      photosSkipped: number;
    }) => void
  ): Promise<{
    snapshot: SapadaiStateSnapshot;
    added: number;
    updated: number;
    photosCopied: number;
    photosSkipped: number;
    photoErrors: number;
  }> {
    const snap = this.loadLocalSnapshot();
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.toUpperCase(), i));

    let added = 0;
    let updated = 0;
    const syncedFlatRows: Record<string, string | number>[] = [];

    for (const raw of flatRows) {
      const daiId = String(raw.dai_id || raw.id || raw.ID_Dai || '').trim().toUpperCase();
      if (!daiId) continue;

      const existingIdx = byId.get(daiId);
      let mergedUser: UserAccount;
      if (existingIdx !== undefined) {
        mergedUser = mergeFlatProfileIntoUser(snap.users[existingIdx], raw);
        snap.users[existingIdx] = mergedUser;
        updated++;
      } else {
        const isFemale = daiId.startsWith('SDA') || daiId.startsWith('DYT');
        const gender = isFemale ? 'P' : 'L';
        const defaultRole: AuthRole = isFemale ? 'daiyah' : 'dai';
        const skeleton: UserAccount = {
          id: daiId,
          namaLengkap:
            String(raw.nama_lengkap_tanpa_gelar || raw.nama_sesuai_ktp || daiId).trim(),
          role: defaultRole,
          roles: [defaultRole],
          gender,
          whatsapp: '',
          email: String(raw.email || '').trim(),
          statusKeaktifan: 'Aktif',
          akunTerverifikasi: true,
          passwordUpdatedAt: new Date().toISOString().slice(0, 10),
          nomorSK: '-',
          tanggalSK: new Date().toISOString().slice(0, 10),
          provinsiPenempatan: String(raw.domisili_prov || '').trim(),
          kabupatenPenempatan: String(raw.domisili_kabkota || '').trim(),
          kategoriWilayah: 'Reguler',
          profil: {
            tempatLahir: '',
            tanggalLahir: '',
            nik: '',
            statusPernikahan: 'BELUM MENIKAH',
            jumlahTanggungan: 0,
            pendidikanTerakhir: '',
            almamater: '',
            tahunTugasMulai: '',
            alamatDomisili: '',
            kompetensiDakwah: '',
            kontakDaruratNama: '',
            kontakDaruratWa: '',
          },
          tanggungan: [],
        };
        mergedUser = mergeFlatProfileIntoUser(skeleton, raw);
        snap.users.push(mergedUser);
        byId.set(daiId, snap.users.length - 1);
        added++;
      }

      syncedFlatRows.push(buildProfileFlatRecord(mergedUser));
    }

    this.saveLocalSnapshot(snap);

    let photosCopied = 0;
    let photosSkipped = 0;
    let photoErrors = 0;

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim() && syncedFlatRows.length > 0) {
      const CHUNK_SIZE = 15;
      for (let start = 0; start < syncedFlatRows.length; start += CHUNK_SIZE) {
        const chunk = syncedFlatRows.slice(start, start + CHUNK_SIZE);
        const res = await this.postToGasIfEnabled('batchImportProfiles', {
          rows: chunk,
          duplicatePhotos: true,
        });
        if (res.ok && res.data && typeof res.data === 'object') {
          const d = res.data as Record<string, unknown>;
          photosCopied += Number(d.photosCopied || 0);
          photosSkipped += Number(d.photosSkipped || 0);
          photoErrors += Number(d.photoErrors || 0);

          const photoMap = d.updatedPhotoMap as
            | Record<string, { foto_ktp_url?: string; foto_wajah_url?: string }>
            | undefined;
          if (photoMap && typeof photoMap === 'object') {
            for (const [idKey, urls] of Object.entries(photoMap)) {
              const userIdx = byId.get(idKey.trim().toUpperCase());
              if (userIdx !== undefined && snap.users[userIdx]) {
                snap.users[userIdx] = {
                  ...snap.users[userIdx],
                  profil: {
                    ...snap.users[userIdx].profil,
                    fotoKtpUrl: urls.foto_ktp_url || snap.users[userIdx].profil.fotoKtpUrl,
                    fotoWajahUrl: urls.foto_wajah_url || snap.users[userIdx].profil.fotoWajahUrl,
                  },
                };
              }
            }
          }
        }
        onProgress?.({
          processed: Math.min(start + chunk.length, syncedFlatRows.length),
          total: syncedFlatRows.length,
          photosCopied,
          photosSkipped,
        });
      }
      this.saveLocalSnapshot(snap);
    } else {
      onProgress?.({
        processed: syncedFlatRows.length,
        total: syncedFlatRows.length,
        photosCopied: 0,
        photosSkipped: 0,
      });
    }

    return { snapshot: snap, added, updated, photosCopied, photosSkipped, photoErrors };
  },

  /**
   * Pembaruan khusus Rekening Berkah Mobile (satuan maupun massal) oleh Super Admin.
   */
  async batchUpdateBerkahMobile(
    entries: { daiId: string; rekeningBerkahMobile: string }[]
  ): Promise<{
    snapshot: SapadaiStateSnapshot;
    updated: number;
    notFound: number;
    synced: boolean;
    error?: string;
  }> {
    const snap = this.loadLocalSnapshot();
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.trim().toUpperCase(), i));

    let updated = 0;
    let notFound = 0;
    const cleanedRows: { dai_id: string; rekening_berkah_mobile: string }[] = [];

    for (const item of entries) {
      const cleanId = String(item.daiId || '').trim().toUpperCase();
      if (!cleanId) continue;
      const cleanRek = String(item.rekeningBerkahMobile || '').replace(/\D/g, '');
      const idx = byId.get(cleanId);
      if (idx === undefined) {
        notFound++;
        continue;
      }
      const existing = snap.users[idx];
      snap.users[idx] = {
        ...existing,
        profil: {
          ...existing.profil,
          rekeningBerkahMobile: cleanRek,
        },
      };
      cleanedRows.push({
        dai_id: existing.id,
        rekening_berkah_mobile: cleanRek,
      });
      updated++;
    }

    this.saveLocalSnapshot(snap);

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim() && cleanedRows.length > 0) {
      const res = await this.postToGasIfEnabled('batchUpdateBerkahMobile', {
        rows: cleanedRows,
      });
      return {
        snapshot: snap,
        updated,
        notFound,
        synced: res.ok,
        error: res.ok ? undefined : res.error || 'Gagal sinkronisasi ke Google Sheets.',
      };
    }

    return { snapshot: snap, updated, notFound, synced: true };
  },

  /* ==========================================================================
     MANAJEMEN AKUN MANDIRI (GANTI WA, GANTI/LUPA SANDI, CEK AKUN)
     ========================================================================== */

  async accountRequestOtpWa(params: {
    daiId?: string;
    nama: string;
    waLama: string;
    waBaru: string;
    gateway?: Partial<WaGatewaySettings>;
  }): Promise<{
    ok: boolean;
    message: string;
    email?: string;
    waSent?: boolean;
    emailSent?: boolean;
    previewOtp?: string;
    ttlMinutes?: number;
  }> {
    const waLama = normalizeWhatsApp(params.waLama);
    const waBaru = normalizeWhatsApp(params.waBaru);
    const nama = params.nama.trim();
    const ttlMinutes = Math.max(1, params.gateway?.passwordTokenTtlMinutes || 5);
    if (!nama || !waLama || !waBaru) {
      return { ok: false, message: 'Nama, Nomor WA Lama, dan Nomor WA Baru wajib diisi.' };
    }
    if (waLama === waBaru) {
      return { ok: false, message: 'Nomor WA Baru tidak boleh sama dengan Nomor WA Lama.' };
    }

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountRequestOtpWa', {
        daiId: params.daiId || '',
        nama,
        waLama,
        waBaru,
        ttlMinutes,
        emailAlias: params.gateway?.emailSenderAlias || 'lajnahdai.dpp@gmail.com',
        senderName: params.gateway?.emailSenderName || 'Lajnah Dai DPP WI',
        wapisenderBaseUrl: params.gateway?.wapisenderBaseUrl || undefined,
        wapisenderApiKey: params.gateway?.wapisenderApiKey || undefined,
        wapisenderDeviceKey: params.gateway?.wapisenderDeviceKey || undefined,
      });
      if (res.ok && res.data) {
        return {
          ok: true,
          message: String(res.data.message || 'Token OTP berhasil dikirim ke WA Baru dan Email.'),
          email: String(res.data.email || ''),
          waSent: Boolean(res.data.waSent),
          emailSent: Boolean(res.data.emailSent),
          ttlMinutes,
        };
      }
      return { ok: false, message: res.error || 'Gagal mengirim token OTP Ganti WA.' };
    }

    // Mode Simulasi Lokal
    const snap = this.loadLocalSnapshot();
    const user = snap.users.find(
      (u) =>
        (params.daiId && u.id.toUpperCase() === params.daiId.toUpperCase()) ||
        u.namaLengkap.trim().toLowerCase() === nama.toLowerCase()
    );
    if (!user) {
      return { ok: false, message: 'Nama Dai/Daiyah tidak ditemukan di database.' };
    }
    const isSuper = user.role === 'super_admin' || user.roles?.includes('super_admin');
    if (!isSuper && user.statusKeaktifan !== 'Aktif') {
      return {
        ok: false,
        message: `Akun Anda berstatus "${user.statusKeaktifan}". Hanya Dai/Daiyah aktif yang dapat menggunakan layanan ini.`,
      };
    }
    if (normalizeWhatsApp(user.whatsapp) !== waLama) {
      return { ok: false, message: 'Nomor WA Lama tidak cocok dengan data yang terdaftar.' };
    }
    const dup = snap.users.find(
      (u) => u.id !== user.id && normalizeWhatsApp(u.whatsapp) === waBaru
    );
    if (dup) {
      return {
        ok: false,
        message: `Nomor WA Baru (${waBaru}) sudah terdaftar pada akun lain (${dup.namaLengkap}).`,
      };
    }

    const otp = generateLocalOtp6();
    LOCAL_ACCOUNT_OTP_CACHE.set(`WA_${waBaru}`, {
      otp,
      expiresAt: Date.now() + ttlMinutes * 60 * 1000,
      userId: user.id,
      nama: user.namaLengkap,
      waLama,
      waBaru,
      email: user.email,
    });
    pushLocalActivity(snap, {
      actorId: user.id,
      actorName: user.namaLengkap,
      actorRole: user.role,
      module: 'Akun Dai',
      action: 'OTP',
      targetId: user.id,
      summary: `Meminta OTP Ganti WA (${waLama} → ${waBaru})`,
      status: 'BERHASIL',
      waInfo: waBaru,
      emailInfo: user.email || '-',
    });
    this.saveLocalSnapshot(snap);

    return {
      ok: true,
      message: `Mode Simulasi: Token OTP dikirim ke WA Baru (${waBaru})${user.email ? ` & Email (${user.email})` : ''}.`,
      email: user.email,
      waSent: true,
      emailSent: Boolean(user.email),
      previewOtp: otp,
      ttlMinutes,
    };
  },

  async accountVerifyOtp(params: {
    jenis: 'wa' | 'sandi';
    key: string;
    token: string;
  }): Promise<{ ok: boolean; message: string }> {
    const cleanKey = normalizeWhatsApp(params.key);
    const cleanToken = params.token.trim();
    if (!cleanKey || cleanToken.length !== 6) {
      return { ok: false, message: 'Masukkan kode token OTP 6 digit dengan benar.' };
    }
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountVerifyOtp', {
        jenis: params.jenis,
        key: cleanKey,
        token: cleanToken,
      });
      return {
        ok: res.ok,
        message: res.ok
          ? String(res.data?.message || 'Token valid. Silakan buat kata sandi baru.')
          : res.error || 'Token OTP tidak valid atau sudah kedaluwarsa.',
      };
    }

    const prefix = params.jenis === 'wa' ? 'WA_' : 'PASS_';
    const entry = LOCAL_ACCOUNT_OTP_CACHE.get(prefix + cleanKey);
    if (!entry) {
      return { ok: false, message: 'Token tidak ditemukan atau sudah kedaluwarsa (5 menit).' };
    }
    if (Date.now() > entry.expiresAt) {
      LOCAL_ACCOUNT_OTP_CACHE.delete(prefix + cleanKey);
      return { ok: false, message: 'Token OTP sudah kedaluwarsa. Silakan kirim ulang.' };
    }
    if (entry.otp !== cleanToken) {
      return { ok: false, message: 'Kode token OTP salah. Periksa kembali pesan Anda.' };
    }
    return { ok: true, message: 'Token valid. Silakan buat kata sandi baru.' };
  },

  async accountExecuteChangeWa(params: {
    daiId?: string;
    nama: string;
    waLama: string;
    waBaru: string;
    token: string;
    sandiBaru: string;
    gateway?: Partial<WaGatewaySettings>;
  }): Promise<{ ok: boolean; message: string; snapshot?: SapadaiStateSnapshot }> {
    const waLama = normalizeWhatsApp(params.waLama);
    const waBaru = normalizeWhatsApp(params.waBaru);
    const sandiBaru = params.sandiBaru.trim();
    if (sandiBaru.length < 6) {
      return { ok: false, message: 'Kata sandi baru minimal 6 karakter.' };
    }

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountExecuteChangeWa', {
        daiId: params.daiId || '',
        nama: params.nama.trim(),
        waLama,
        waBaru,
        token: params.token.trim(),
        sandiBaru,
        emailAlias: params.gateway?.emailSenderAlias || 'lajnahdai.dpp@gmail.com',
        senderName: params.gateway?.emailSenderName || 'Lajnah Dai DPP WI',
        wapisenderBaseUrl: params.gateway?.wapisenderBaseUrl || undefined,
        wapisenderApiKey: params.gateway?.wapisenderApiKey || undefined,
        wapisenderDeviceKey: params.gateway?.wapisenderDeviceKey || undefined,
      });
      if (res.ok) {
        const snap = this.loadLocalSnapshot();
        const idx = snap.users.findIndex(
          (u) =>
            (params.daiId && u.id.toUpperCase() === params.daiId.toUpperCase()) ||
            normalizeWhatsApp(u.whatsapp) === waLama
        );
        if (idx >= 0) {
          snap.users[idx] = {
            ...snap.users[idx],
            whatsapp: waBaru,
            passwordUpdatedAt: new Date().toISOString().slice(0, 10),
          };
          this.saveLocalSnapshot(snap);
        }
        return {
          ok: true,
          message: String(
            res.data?.message ||
              'Nomor WA dan Kata Sandi berhasil diperbarui. Notifikasi keamanan telah dikirim ke WA Lama & Email.'
          ),
          snapshot: snap,
        };
      }
      return { ok: false, message: res.error || 'Gagal memperbarui nomor WA dan kata sandi.' };
    }

    // Mode Simulasi Lokal
    const cacheKey = `WA_${waBaru}`;
    const entry = LOCAL_ACCOUNT_OTP_CACHE.get(cacheKey);
    if (!entry || Date.now() > entry.expiresAt || entry.otp !== params.token.trim()) {
      return { ok: false, message: 'Token OTP tidak valid atau sudah kedaluwarsa.' };
    }

    const snap = this.loadLocalSnapshot();
    const idx = snap.users.findIndex((u) => u.id === entry.userId);
    if (idx < 0) return { ok: false, message: 'Akun tidak ditemukan.' };
    const before = snap.users[idx];
    snap.users[idx] = {
      ...before,
      whatsapp: waBaru,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
    };
    const pwMap = loadMockPasswords();
    pwMap[before.id.toUpperCase()] = sandiBaru;
    saveMockPasswords(pwMap);
    LOCAL_ACCOUNT_OTP_CACHE.delete(cacheKey);

    pushLocalActivity(snap, {
      actorId: before.id,
      actorName: before.namaLengkap,
      actorRole: before.role,
      module: 'Akun Dai',
      action: 'EDIT',
      targetId: before.id,
      summary: `Mengganti Nomor WA (${waLama} → ${waBaru}) & Kata Sandi`,
      beforeJson: JSON.stringify({ wa: waLama, sandi: '••••••••' }),
      afterJson: JSON.stringify({ wa: waBaru, sandi: 'Diperbarui' }),
      status: 'BERHASIL',
      waInfo: `${waLama} -> ${waBaru}`,
      emailInfo: before.email || '-',
    });
    this.saveLocalSnapshot(snap);

    return {
      ok: true,
      message: 'Nomor WA dan Kata Sandi berhasil diperbarui!',
      snapshot: snap,
    };
  },

  async accountCheckWaForPassword(waRaw: string): Promise<{
    ok: boolean;
    id?: string;
    nama?: string;
    wa?: string;
    email?: string;
    message?: string;
  }> {
    const wa = normalizeWhatsApp(waRaw);
    if (!wa || wa.length < 10) {
      return { ok: false, message: 'Masukkan nomor WhatsApp yang valid (mis. 0812... atau 62812...).' };
    }
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountCheckWaForPassword', { wa });
      if (res.ok && res.data) {
        return {
          ok: true,
          id: String(res.data.id || ''),
          nama: String(res.data.nama || ''),
          wa: String(res.data.wa || wa),
          email: String(res.data.email || ''),
        };
      }
      return { ok: false, message: res.error || 'Nomor WhatsApp tidak ditemukan.' };
    }

    const snap = this.loadLocalSnapshot();
    const user = snap.users.find((u) => normalizeWhatsApp(u.whatsapp) === wa);
    if (!user) {
      return { ok: false, message: 'Nomor WhatsApp tidak ditemukan di daftar akun.' };
    }
    const isSuper = user.role === 'super_admin' || user.roles?.includes('super_admin');
    if (!isSuper && user.statusKeaktifan !== 'Aktif') {
      return {
        ok: false,
        message: `Akun "${user.namaLengkap}" berstatus ${user.statusKeaktifan}. Hanya Dai/Daiyah aktif yang dapat mengakses layanan ini.`,
      };
    }
    return {
      ok: true,
      id: user.id,
      nama: user.namaLengkap,
      wa: normalizeWhatsApp(user.whatsapp),
      email: user.email || '',
    };
  },

  async accountRequestOtpPassword(params: {
    wa: string;
    gateway?: Partial<WaGatewaySettings>;
  }): Promise<{
    ok: boolean;
    message: string;
    waSent?: boolean;
    emailSent?: boolean;
    previewOtp?: string;
    ttlMinutes?: number;
  }> {
    const wa = normalizeWhatsApp(params.wa);
    const ttlMinutes = Math.max(1, params.gateway?.passwordTokenTtlMinutes || 5);
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountRequestOtpPassword', {
        wa,
        ttlMinutes,
        emailAlias: params.gateway?.emailSenderAlias || 'lajnahdai.dpp@gmail.com',
        senderName: params.gateway?.emailSenderName || 'Lajnah Dai DPP WI',
        wapisenderBaseUrl: params.gateway?.wapisenderBaseUrl || undefined,
        wapisenderApiKey: params.gateway?.wapisenderApiKey || undefined,
        wapisenderDeviceKey: params.gateway?.wapisenderDeviceKey || undefined,
      });
      if (res.ok && res.data) {
        return {
          ok: true,
          message: String(res.data.message || 'Token OTP Ganti Sandi berhasil dikirim ke WA & Email.'),
          waSent: Boolean(res.data.waSent),
          emailSent: Boolean(res.data.emailSent),
          ttlMinutes,
        };
      }
      return { ok: false, message: res.error || 'Gagal mengirim token OTP Ganti Sandi.' };
    }

    const snap = this.loadLocalSnapshot();
    const user = snap.users.find((u) => normalizeWhatsApp(u.whatsapp) === wa);
    if (!user) return { ok: false, message: 'Nomor WhatsApp tidak terdaftar.' };
    const isSuper = user.role === 'super_admin' || user.roles?.includes('super_admin');
    if (!isSuper && user.statusKeaktifan !== 'Aktif') {
      return {
        ok: false,
        message: `Akun berstatus "${user.statusKeaktifan}". Hubungi Admin Lajnah Dai.`,
      };
    }

    const otp = generateLocalOtp6();
    LOCAL_ACCOUNT_OTP_CACHE.set(`PASS_${wa}`, {
      otp,
      expiresAt: Date.now() + ttlMinutes * 60 * 1000,
      userId: user.id,
      nama: user.namaLengkap,
      email: user.email,
    });
    pushLocalActivity(snap, {
      actorId: user.id,
      actorName: user.namaLengkap,
      actorRole: user.role,
      module: 'Akun Dai',
      action: 'OTP',
      targetId: user.id,
      summary: `Meminta OTP Ganti/Lupa Kata Sandi via WA (${wa})`,
      status: 'BERHASIL',
      waInfo: wa,
      emailInfo: user.email || '-',
    });
    this.saveLocalSnapshot(snap);

    return {
      ok: true,
      message: `Mode Simulasi: Token OTP dikirim ke WA (${wa})${user.email ? ` & Email (${user.email})` : ''}.`,
      waSent: true,
      emailSent: Boolean(user.email),
      previewOtp: otp,
      ttlMinutes,
    };
  },

  async accountExecuteChangePassword(params: {
    wa: string;
    token: string;
    sandiBaru: string;
  }): Promise<{ ok: boolean; message: string; snapshot?: SapadaiStateSnapshot }> {
    const wa = normalizeWhatsApp(params.wa);
    const sandiBaru = params.sandiBaru.trim();
    if (sandiBaru.length < 6) {
      return { ok: false, message: 'Kata sandi baru minimal 6 karakter.' };
    }
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountExecuteChangePassword', {
        wa,
        token: params.token.trim(),
        sandiBaru,
      });
      if (res.ok) {
        const snap = this.loadLocalSnapshot();
        const idx = snap.users.findIndex((u) => normalizeWhatsApp(u.whatsapp) === wa);
        if (idx >= 0) {
          snap.users[idx] = {
            ...snap.users[idx],
            passwordUpdatedAt: new Date().toISOString().slice(0, 10),
          };
          this.saveLocalSnapshot(snap);
        }
        return {
          ok: true,
          message: String(res.data?.message || 'Kata sandi berhasil diperbarui!'),
          snapshot: snap,
        };
      }
      return { ok: false, message: res.error || 'Gagal memperbarui kata sandi.' };
    }

    const cacheKey = `PASS_${wa}`;
    const entry = LOCAL_ACCOUNT_OTP_CACHE.get(cacheKey);
    if (!entry || Date.now() > entry.expiresAt || entry.otp !== params.token.trim()) {
      return { ok: false, message: 'Token OTP tidak valid atau sudah kedaluwarsa.' };
    }
    const snap = this.loadLocalSnapshot();
    const idx = snap.users.findIndex((u) => u.id === entry.userId);
    if (idx < 0) return { ok: false, message: 'Akun tidak ditemukan.' };
    const before = snap.users[idx];
    snap.users[idx] = {
      ...before,
      passwordUpdatedAt: new Date().toISOString().slice(0, 10),
    };
    const pwMap = loadMockPasswords();
    pwMap[before.id.toUpperCase()] = sandiBaru;
    saveMockPasswords(pwMap);
    LOCAL_ACCOUNT_OTP_CACHE.delete(cacheKey);

    pushLocalActivity(snap, {
      actorId: before.id,
      actorName: before.namaLengkap,
      actorRole: before.role,
      module: 'Akun Dai',
      action: 'EDIT',
      targetId: before.id,
      summary: `Mengganti kata sandi akun (${before.id}) via OTP 5 menit`,
      beforeJson: JSON.stringify({ sandi: '••••••••' }),
      afterJson: JSON.stringify({ sandi: 'Diperbarui' }),
      status: 'BERHASIL',
      waInfo: wa,
      emailInfo: before.email || '-',
    });
    this.saveLocalSnapshot(snap);

    return {
      ok: true,
      message: 'Kata sandi berhasil diperbarui! Silakan login dengan kata sandi baru.',
      snapshot: snap,
    };
  },

  async accountSendInfo(params: {
    wa: string;
    gateway?: Partial<WaGatewaySettings>;
  }): Promise<{ ok: boolean; message: string; waSent?: boolean; emailSent?: boolean }> {
    const wa = normalizeWhatsApp(params.wa);
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('accountSendInfo', {
        wa,
        emailAlias: params.gateway?.emailSenderAlias || 'lajnahdai.dpp@gmail.com',
        senderName: params.gateway?.emailSenderName || 'Lajnah Dai DPP WI',
        wapisenderBaseUrl: params.gateway?.wapisenderBaseUrl || undefined,
        wapisenderApiKey: params.gateway?.wapisenderApiKey || undefined,
        wapisenderDeviceKey: params.gateway?.wapisenderDeviceKey || undefined,
      });
      if (res.ok && res.data) {
        return {
          ok: true,
          message: String(res.data.message || 'Rincian akun berhasil dikirim ke WhatsApp & Email Anda.'),
          waSent: Boolean(res.data.waSent),
          emailSent: Boolean(res.data.emailSent),
        };
      }
      return { ok: false, message: res.error || 'Gagal mengirim rincian akun.' };
    }

    const snap = this.loadLocalSnapshot();
    const user = snap.users.find((u) => normalizeWhatsApp(u.whatsapp) === wa);
    if (!user) return { ok: false, message: 'Nomor WhatsApp tidak ditemukan.' };
    pushLocalActivity(snap, {
      actorId: user.id,
      actorName: user.namaLengkap,
      actorRole: user.role,
      module: 'Akun Dai',
      action: 'INFO_AKUN',
      targetId: user.id,
      summary: `Mengirim rincian informasi akun ke WA (${wa}) & Email`,
      status: 'BERHASIL',
      waInfo: wa,
      emailInfo: user.email || '-',
    });
    this.saveLocalSnapshot(snap);
    return {
      ok: true,
      message: `Mode Simulasi: Rincian akun ${user.namaLengkap} dikirim ke WA (${wa})${user.email ? ` & Email (${user.email})` : ''}.`,
      waSent: true,
      emailSent: Boolean(user.email),
    };
  },

  /* ==========================================================================
     SUPER ADMIN: KELOLA AKUN DAI (LIHAT, EDIT, IMPORT MASSAL CSV/EXCEL)
     ========================================================================== */

  async fetchAccountsList(): Promise<{
    ok: boolean;
    rows: AccountCredentialRow[];
    source: 'gas' | 'local';
    error?: string;
  }> {
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('getAccountsList', {});
      if (res.ok && res.data && Array.isArray(res.data.rows)) {
        return {
          ok: true,
          rows: res.data.rows as AccountCredentialRow[],
          source: 'gas',
        };
      }
      return {
        ok: false,
        rows: [],
        source: 'gas',
        error: res.error || 'Gagal mengambil daftar akun dari Sheet Akun.',
      };
    }

    const snap = this.loadLocalSnapshot();
    const pwMap = loadMockPasswords();
    const rows: AccountCredentialRow[] = snap.users.map((u) => {
      const pw = pwMap[u.id.toUpperCase()] || 'sapadai2026';
      return {
        id: u.id,
        nama: u.namaLengkap,
        wa: normalizeWhatsApp(u.whatsapp),
        email: u.email || '',
        password: pw,
        jenisKelamin: u.gender === 'P' ? 'Perempuan' : 'Laki-laki',
        status: u.statusKeaktifan || 'Aktif',
        role: u.role,
        updatedAt: u.passwordUpdatedAt || '',
        hasDefaultPassword: pw === DEFAULT_PLACEHOLDER_PASS || !pw,
      };
    });
    return { ok: true, rows, source: 'local' };
  },

  async adminUpdateAccount(params: {
    id: string;
    wa: string;
    password: string;
    nama?: string;
  }): Promise<{
    ok: boolean;
    snapshot: SapadaiStateSnapshot;
    message: string;
  }> {
    const cleanId = params.id.trim().toUpperCase();
    const cleanWa = normalizeWhatsApp(params.wa);
    const cleanPass = params.password.trim();
    const snap = this.loadLocalSnapshot();
    const actor = readCurrentActorMeta(snap);

    const idx = snap.users.findIndex((u) => u.id.toUpperCase() === cleanId);
    const prevWa = idx >= 0 ? normalizeWhatsApp(snap.users[idx].whatsapp) : '';
    const targetName = params.nama?.trim() || (idx >= 0 ? snap.users[idx].namaLengkap : cleanId);

    if (idx >= 0) {
      snap.users[idx] = {
        ...snap.users[idx],
        whatsapp: cleanWa,
        passwordUpdatedAt: new Date().toISOString().slice(0, 10),
      };
    }

    const pwMap = loadMockPasswords();
    const prevPw = pwMap[cleanId] || '';
    if (cleanPass) {
      pwMap[cleanId] = cleanPass;
      saveMockPasswords(pwMap);
    }

    pushLocalActivity(snap, {
      ...actor,
      module: 'Kelola Akun',
      action: 'EDIT',
      targetId: cleanId,
      summary: `Super Admin memperbarui akun ${targetName} (${cleanId})`,
      beforeJson: JSON.stringify({
        wa: prevWa,
        kata_sandi: prevPw ? 'Diatur' : '-',
      }),
      afterJson: JSON.stringify({
        wa: cleanWa,
        kata_sandi: cleanPass ? 'Diperbarui' : 'Tetap',
      }),
      status: 'BERHASIL',
      waInfo: cleanWa,
    });
    this.saveLocalSnapshot(snap);

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('adminUpdateAccount', {
        id: cleanId,
        nama: targetName,
        wa: cleanWa,
        password: cleanPass,
        actor,
      });
      if (!res.ok) {
        return {
          ok: false,
          snapshot: snap,
          message: res.error || 'Gagal menyimpan perubahan akun ke Sheet Akun.',
        };
      }
    }

    return {
      ok: true,
      snapshot: snap,
      message: `Akun ${targetName} (${cleanId}) berhasil diperbarui & disinkronkan.`,
    };
  },

  async batchImportAccounts(
    rows: { id: string; nama: string; wa: string; email: string; password: string; updatedAt?: string }[],
    onProgress?: (info: { processed: number; total: number }) => void
  ): Promise<{
    snapshot: SapadaiStateSnapshot;
    added: number;
    updated: number;
    synced: boolean;
    error?: string;
  }> {
    const snap = this.loadLocalSnapshot();
    const pwMap = loadMockPasswords();
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.trim().toUpperCase(), i));

    let added = 0;
    let updated = 0;
    const todayIso = new Date().toISOString().slice(0, 10);
    const cleanedRows: {
      id: string;
      nama: string;
      wa: string;
      email: string;
      password: string;
      gender: 'L' | 'P';
      status: string;
      role: string;
      updatedAt: string;
    }[] = [];

    for (const r of rows) {
      const cleanId = String(r.id || '').trim().toUpperCase();
      if (!cleanId) continue;
      const cleanNama = String(r.nama || '').trim();
      const cleanWa = normalizeWhatsApp(r.wa || '');
      const cleanEmail = String(r.email || '').trim();
      const cleanPass = String(r.password || '').trim();
      const cleanUpd = String(r.updatedAt || '').trim() || todayIso;

      const existingIdx = byId.get(cleanId);
      if (existingIdx !== undefined) {
        const existing = snap.users[existingIdx];
        snap.users[existingIdx] = {
          ...existing,
          namaLengkap: existing.namaLengkap || cleanNama || cleanId,
          whatsapp: cleanWa || existing.whatsapp,
          email: existing.email || cleanEmail,
          passwordUpdatedAt: cleanUpd,
        };
        if (cleanPass) pwMap[cleanId] = cleanPass;
        cleanedRows.push({
          id: existing.id,
          nama: existing.namaLengkap || cleanNama,
          wa: cleanWa || normalizeWhatsApp(existing.whatsapp),
          email: existing.email || cleanEmail,
          password: cleanPass,
          gender: existing.gender,
          status: existing.statusKeaktifan || 'Aktif',
          role: existing.role,
          updatedAt: cleanUpd,
        });
        updated++;
      } else {
        const isFemale = cleanId.startsWith('SDA') || cleanId.startsWith('DYT');
        const gender: 'L' | 'P' = isFemale ? 'P' : 'L';
        const defaultRole: AuthRole = isFemale ? 'daiyah' : 'dai';
        const newUser: UserAccount = {
          id: cleanId,
          namaLengkap: cleanNama || cleanId,
          role: defaultRole,
          roles: [defaultRole],
          gender,
          whatsapp: cleanWa,
          email: cleanEmail,
          statusKeaktifan: 'Aktif',
          akunTerverifikasi: true,
          passwordUpdatedAt: cleanUpd,
          nomorSK: '-',
          tanggalSK: todayIso,
          provinsiPenempatan: '',
          kabupatenPenempatan: '',
          kategoriWilayah: 'Reguler',
          profil: {
            tempatLahir: '',
            tanggalLahir: '',
            nik: '',
            statusPernikahan: 'BELUM MENIKAH',
            jumlahTanggungan: 0,
            pendidikanTerakhir: '',
            almamater: '',
            tahunTugasMulai: '',
            alamatDomisili: '',
            kompetensiDakwah: '',
            kontakDaruratNama: '',
            kontakDaruratWa: '',
          },
          tanggungan: [],
        };
        snap.users.push(newUser);
        byId.set(cleanId, snap.users.length - 1);
        if (cleanPass) pwMap[cleanId] = cleanPass;
        cleanedRows.push({
          id: cleanId,
          nama: newUser.namaLengkap,
          wa: cleanWa,
          email: cleanEmail,
          password: cleanPass,
          gender,
          status: 'Aktif',
          role: defaultRole,
          updatedAt: cleanUpd,
        });
        added++;
      }
    }

    saveMockPasswords(pwMap);
    const actor = readCurrentActorMeta(snap);
    pushLocalActivity(snap, {
      ...actor,
      module: 'Kelola Akun',
      action: 'IMPORT',
      targetId: `BATCH-${cleanedRows.length}`,
      summary: `Import massal ${cleanedRows.length} akun (${added} baru, ${updated} diperbarui)`,
      afterJson: JSON.stringify({ total: cleanedRows.length, added, updated }),
      status: 'BERHASIL',
    });
    this.saveLocalSnapshot(snap);

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim() && cleanedRows.length > 0) {
      const CHUNK_SIZE = 60;
      let lastError: string | undefined;
      for (let start = 0; start < cleanedRows.length; start += CHUNK_SIZE) {
        const chunk = cleanedRows.slice(start, start + CHUNK_SIZE);
        const res = await this.postToGasIfEnabled('batchImportAccounts', {
          rows: chunk,
          actor,
        });
        if (!res.ok) lastError = res.error;
        onProgress?.({
          processed: Math.min(start + chunk.length, cleanedRows.length),
          total: cleanedRows.length,
        });
      }
      return {
        snapshot: snap,
        added,
        updated,
        synced: !lastError,
        error: lastError,
      };
    }

    onProgress?.({ processed: cleanedRows.length, total: cleanedRows.length });
    return { snapshot: snap, added, updated, synced: true };
  },

  /* ==========================================================================
     SUPER ADMIN: RIWAYAT AKTIVITAS PENGGUNA (AUDIT LOG TERPADU)
     ========================================================================== */

  async fetchActivityLogs(): Promise<{
    ok: boolean;
    logs: ActivityLogItem[];
    source: 'gas' | 'local';
    error?: string;
  }> {
    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('getActivityLogs', { limit: 600 });
      if (res.ok && res.data && Array.isArray(res.data.logs)) {
        const logs = res.data.logs as ActivityLogItem[];
        const snap = this.loadLocalSnapshot();
        snap.activityLogs = logs;
        this.saveLocalSnapshot(snap);
        return { ok: true, logs, source: 'gas' };
      }
      return {
        ok: false,
        logs: this.loadLocalSnapshot().activityLogs || [],
        source: 'gas',
        error: res.error || 'Gagal memuat riwayat aktivitas dari Google Sheets.',
      };
    }
    return {
      ok: true,
      logs: this.loadLocalSnapshot().activityLogs || [],
      source: 'local',
    };
  },
};

/**
 * RBAC Data-Scoping Helper:
 * - Super Admin: sees ALL (Laki-laki & Perempuan)
 * - Admin (Ikhwan): sees all Dai (gender === 'L', role/roles includes 'dai')
 * - Admin Muslimah: sees all Daiyah (gender === 'P', role/roles includes 'daiyah')
 * - Dai / Daiyah: sees ONLY their own record (id === currentUserId)
 */
export function filterUsersByRole(
  users: UserAccount[],
  role: UserRole,
  currentUserId: string
): UserAccount[] {
  if (role === 'super_admin') return users;
  if (role === 'admin') {
    return users.filter(
      (u) => u.gender === 'L' && (u.role === 'dai' || u.roles?.includes('dai'))
    );
  }
  if (role === 'admin_muslimah') {
    return users.filter(
      (u) => u.gender === 'P' && (u.role === 'daiyah' || u.roles?.includes('daiyah'))
    );
  }
  if (role === 'dai' || role === 'daiyah') {
    return users.filter((u) => u.id === currentUserId);
  }
  return [];
}

export function filterRecordsByRole<T extends { userId: string; gender: 'L' | 'P' }>(
  records: T[],
  role: UserRole,
  currentUserId: string
): T[] {
  if (role === 'super_admin') return records;
  if (role === 'admin') return records.filter((r) => r.gender === 'L');
  if (role === 'admin_muslimah') return records.filter((r) => r.gender === 'P');
  if (role === 'dai' || role === 'daiyah') return records.filter((r) => r.userId === currentUserId);
  return [];
}
