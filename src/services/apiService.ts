import { INITIAL_MOCK_DATA } from '../data/mockData';
import type {
  BackendConfig,
  ContactPerson,
  DocumentItem,
  KafalahRecord,
  LeaveRequest,
  MonthlyReport,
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
 * Ensures Admin Muslimah ONLY sees Daiyah (gender === 'P'),
 * Admin (Ikhwan) manages Dai (gender === 'L'),
 * Dai/Daiyah only see their own records,
 * and Super Admin has complete visibility.
 */
export function filterUsersByRole(
  users: UserAccount[],
  role: UserRole,
  currentUserId: string
): UserAccount[] {
  if (role === 'super_admin') return users;
  if (role === 'admin') return users.filter((u) => u.role === 'dai');
  if (role === 'admin_muslimah') return users.filter((u) => u.role === 'daiyah');
  if (role === 'dai' || role === 'daiyah') return users.filter((u) => u.id === currentUserId);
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
