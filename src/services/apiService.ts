import { INITIAL_MOCK_DATA } from '../data/mockData';
import { OFFICIAL_UNITS } from './wilayahService';
import type {
  BackendConfig,
  ContactPerson,
  DocumentItem,
  KafalahRecord,
  LeaveRequest,
  MonthlyReport,
  PlacementHistoryItem,
  PlacementUnitItem,
  SapadaiStateSnapshot,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';

const DATA_STORAGE_KEY = 'sapadai_data_v1';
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
    const merged = { ...this.getConfig(), ...next };
    try {
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(merged));
    } catch {
      // ignore storage quota errors
    }
    return merged;
  },

  loadLocalSnapshot(): SapadaiStateSnapshot {
    try {
      const raw = localStorage.getItem(DATA_STORAGE_KEY);
      if (!raw) {
        const init = cloneInitialData();
        localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      const parsed = JSON.parse(raw) as SapadaiStateSnapshot;
      const fallback = cloneInitialData();
      if (Array.isArray(parsed.users)) {
        parsed.users = parsed.users.map((u) => ({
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
                    : [u.role],
        }));
      }
      if (!Array.isArray(parsed.units) || parsed.units.length === 0) {
        parsed.units = OFFICIAL_UNITS.map((u) => ({ ...u }));
      }
      if (!Array.isArray(parsed.placementHistory)) {
        parsed.placementHistory = fallback.placementHistory || [];
      }
      return parsed;
    } catch {
      return cloneInitialData();
    }
  },

  saveLocalSnapshot(snapshot: SapadaiStateSnapshot): void {
    try {
      localStorage.setItem(DATA_STORAGE_KEY, JSON.stringify(snapshot));
    } catch {
      // ignore storage quota errors
    }
  },

  resetSampleData(): SapadaiStateSnapshot {
    const fresh = cloneInitialData();
    this.saveLocalSnapshot(fresh);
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
            const localFallback = this.loadLocalSnapshot();
            const merged: SapadaiStateSnapshot = {
              users: json.data.users?.length ? json.data.users : localFallback.users,
              units: json.data.units?.length ? json.data.units : localFallback.units || OFFICIAL_UNITS,
              placementHistory: Array.isArray(json.data.placementHistory)
                ? json.data.placementHistory
                : localFallback.placementHistory || [],
              reports: json.data.reports?.length ? json.data.reports : localFallback.reports,
              kafalah: json.data.kafalah?.length ? json.data.kafalah : localFallback.kafalah,
              leaves: json.data.leaves?.length ? json.data.leaves : localFallback.leaves,
              documents: json.data.documents?.length ? json.data.documents : localFallback.documents,
              contacts: json.data.contacts?.length ? json.data.contacts : localFallback.contacts,
            };
            this.saveLocalSnapshot(merged);
            this.saveConfig({ lastSyncedAt: new Date().toISOString() });
            return { data: merged, source: 'gas' };
          }
        }
      } catch {
        return {
          data: this.loadLocalSnapshot(),
          source: 'mock',
          notice: 'Endpoint GAS belum terjangkau; menampilkan cache lokal.',
        };
      }
    }
    return { data: this.loadLocalSnapshot(), source: 'mock' };
  },

  async postToGasIfEnabled(action: string, payload: unknown): Promise<void> {
    const cfg = this.getConfig();
    if (cfg.mode !== 'gas' || !cfg.gasEndpointUrl) return;
    try {
      await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({ action, token: cfg.apiToken || undefined, payload }),
      });
      this.saveConfig({ lastSyncedAt: new Date().toISOString() });
    } catch {
      // Keep optimistic local update even if offline; user sees offline/sync state
    }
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
    snap.users.forEach((u, i) => byId.set(u.id, i));

    let added = 0;
    let updated = 0;
    const timestamp = nowTimestampWita();

    for (const incoming of importedUsers) {
      const cleanId = incoming.id.trim();
      if (!cleanId) continue;
      const normIncoming: UserAccount = {
        ...incoming,
        id: cleanId,
        whatsapp: normalizeWhatsApp(incoming.whatsapp),
        lastUpdatePenempatan: incoming.lastUpdatePenempatan || timestamp,
      };
      const existingIdx = byId.get(cleanId);
      if (existingIdx !== undefined) {
        const existing = snap.users[existingIdx];
        snap.users[existingIdx] = {
          ...existing,
          ...normIncoming,
          // Preserve existing multi-roles & detailed profile fields if already filled
          role: existing.role,
          roles: existing.roles?.length ? existing.roles : normIncoming.roles,
          profil: {
            ...normIncoming.profil,
            ...existing.profil,
            almamater: existing.profil.almamater || normIncoming.profil.almamater,
            tahunTugasMulai: existing.profil.tahunTugasMulai || normIncoming.profil.tahunTugasMulai,
          },
        };
        updated++;
      } else {
        snap.users.push(normIncoming);
        byId.set(cleanId, snap.users.length - 1);
        added++;
      }
    }

    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('batchImportPenempatan', { rows: importedUsers });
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
