import { INITIAL_MOCK_DATA } from '../data/mockData';
import { loadBranding, saveBrandingLocal } from './brandingService';
import { OFFICIAL_UNITS } from './wilayahService';
import type {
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
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import {
  buildProfileFlatRecord,
  mergeFlatProfileIntoUser,
} from '../utils/profileHelpers';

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
        };
      }

      if (!raw || source === 'gas') {
        const init = cloneInitialData();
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
    if (idx >= 0) snap.users[idx] = normalized;
    else snap.users.unshift(normalized);

    if (previousId && previousId !== normalized.id && Array.isArray(snap.placementHistory)) {
      snap.placementHistory = snap.placementHistory.map((h) =>
        h.idDai === previousId
          ? { ...h, idDai: normalized.id, nama: normalized.namaLengkap }
          : h
      );
    }

    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('upsertSdm', {
      previousId: matchId,
      user: normalized,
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
    this.saveLocalSnapshot(snap);

    await this.postToGasIfEnabled('saveMutasi', {
      previousId: previousId || normalized.id,
      user: normalized,
      historyEntry: newHistoryEntry,
      recordHistory,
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
      return {
        ok: false,
        error:
          loginType === 'wa'
            ? 'Nomor WhatsApp tidak ditemukan di daftar akun.'
            : 'Alamat email tidak ditemukan di daftar akun.',
        source: 'local',
      };
    }

    if (matched.statusKeaktifan && matched.statusKeaktifan !== 'Aktif') {
      return {
        ok: false,
        error: `Status akun Anda "${matched.statusKeaktifan}". Hubungi Admin Lajnah Dai untuk aktivasi.`,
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
    if (idx >= 0) snap.users[idx] = finalUser;
    else snap.users.push(finalUser);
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
