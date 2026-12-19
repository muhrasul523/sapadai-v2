import { loadBranding, saveBrandingLocal } from './brandingService';
import {
  clearSnapshotFromIdb,
  readSnapshotFromIdb,
  writeSnapshotToIdb,
} from './snapshotStore';
import { OFFICIAL_UNITS } from './wilayahService';
import type {
  AccountCredentialRow,
  AccountEditHistoryItem,
  ActivityLogItem,
  AdminAccount,
  AppBrandingSettings,
  AuthRole,
  BackendConfig,
  ContactPerson,
  DocumentCategoryItem,
  DocumentItem,
  DriveFolderEntry,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaConfig,
  KinerjaInitData,
  KinerjaMonthItem,
  KinerjaReportRecord,
  KinerjaSavePayload,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveConfig,
  LeaveRequest,
  LeaveUploadFile,
  LoginAuthResponse,
  MaintenanceConfig,
  MonthlyReport,
  PlacementHistoryItem,
  PlacementUnitItem,
  ProfileSaveExtras,
  SapadaiStateSnapshot,
  UiExperienceConfig,
  UserAccount,
  UserRole,
  VerifikatorAssignment,
  WaAuditConfigResponse,
  WaChatLogMessage,
  WaDeviceListItem,
  WaDeviceStatusResponse,
  WaGatewayMeta,
  WaGatewaySettings,
  WaGroupActivityGroupStat,
  WaGroupAuditRule,
  WaKinerjaReminderPreviewItem,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
  WaNotifQueueItem,
  WaPairingCodeResponse,
  WaParticipantActionResult,
  WaQrResponse,
  WaSpecialContact,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import {
  DEFAULT_KAFALAH_TANGGUNGAN_CONFIG,
  normalizeKafalahTanggunganConfig,
  sanitizeRule,
} from '../utils/kafalahTanggunganHelpers';
import { normalizeKinerjaScoringConfig } from '../utils/kinerjaScoring';
import {
  loadCachedUiExperienceConfig,
  normalizeUiExperienceConfig,
  setLiveUiExperienceConfig,
} from '../utils/uiExperience';
import {
  buildProfileFlatRecord,
  mergeFlatProfileIntoUser,
} from '../utils/profileHelpers';
import { normalizeKelompokDai } from '../utils/kelompokHelpers';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  normalizeMaintenanceConfig,
} from '../components/MaintenanceNotice';

const MAINTENANCE_CONFIG_CACHE_KEY = 'sapadai_maintenance_config_v1';

const MAINTENANCE_CLIENT_READ_EXEMPT = new Set<string>([
  'processLogin',
  'getMaintenanceConfig',
  'saveMaintenanceConfig',
  'getUiExperienceConfig',
  'getLeaveConfig',
  'getKinerjaInit',
  'checkKinerjaBulan',
  'listKinerjaReports',
  'listKinerjaVerifikasi',
  'getVerifikatorAssignments',
  'getKinerjaScoringConfig',
  'listKafalahTanggungan',
  'listPenyaluranKafalah',
  'getKafalahTanggunganConfig',
  'getDriveFolders',
  'listAdmins',
  'listKelompokDai',
  'getAccountsList',
  'listAccountEditHistory',
  'getActivityLogs',
  'waGetStatus',
  'waListGroups',
  'waGetGroupDetail',
  'getWaAuditConfig',
  'waGetLiveChats',
  'waGetGroupActivityStats',
  'getWaNotifConfig',
  'getWaNotifQueue',
  'previewKinerjaReminder',
  'accountCheckWaForPassword',
  'accountSendInfo',
]);

function readSessionActorQuick(): { userId: string; role: string } {
  try {
    const raw = localStorage.getItem('sapadai_session_v1');
    if (raw) {
      const parsed = JSON.parse(raw) as { userId?: string; role?: string };
      return {
        userId: String(parsed.userId || '').trim(),
        role: String(parsed.role || 'public').trim().toLowerCase(),
      };
    }
  } catch {
    // ignore
  }
  return { userId: '', role: 'public' };
}

function loadCachedMaintenanceConfigSafe(): MaintenanceConfig {
  try {
    const raw = localStorage.getItem(MAINTENANCE_CONFIG_CACHE_KEY);
    if (raw) {
      return normalizeMaintenanceConfig(JSON.parse(raw) as Partial<MaintenanceConfig>);
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_MAINTENANCE_CONFIG };
}

function saveCachedMaintenanceConfigSafe(cfg: Partial<MaintenanceConfig> | null | undefined): MaintenanceConfig {
  const normalized = normalizeMaintenanceConfig(cfg);
  try {
    localStorage.setItem(MAINTENANCE_CONFIG_CACHE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore
  }
  return normalized;
}

export const SUPER_ADMIN_PRIMARY_ID = 'SDI140420260100';
export const DEFAULT_DRIVE_FOLDERS: DriveFolderEntry[] = [
  {
    key: 'draf',
    label: 'Draf (Semua File Asli)',
    folderId: '',
    folderUrl: '',
    role: 'draf',
    namingFormat: 'YYYYMMDD_HHmmss_<ID_DAI>_<nama_file_asli>',
    description: 'Menyimpan seluruh file asli (ukuran & resolusi penuh tanpa kompresi) dari setiap unggahan di aplikasi.',
    isSystem: true,
    active: true,
  },
  {
    key: 'ktp_wajah',
    label: 'Foto KTP dan Wajah',
    folderId: '',
    folderUrl: '',
    role: 'formatted',
    namingFormat: 'KTP / PASFOTO - <ID_DAI> - <NAMA_DAI>.<ext>',
    description: 'Salinan foto KTP dan Pas Foto Wajah Dai/Daiyah dengan nama file terformat rapi.',
    isSystem: true,
    active: true,
  },
  {
    key: 'persetujuan_pimpinan',
    label: 'Foto Screenshot Laporan (Persetujuan Pimpinan)',
    folderId: '',
    folderUrl: '',
    role: 'formatted',
    namingFormat: 'PERSETUJUAN - <BULAN> - <ID_DAI> - <NAMA_DAI> - <NO>.<ext>',
    description: 'Salinan screenshot persetujuan pimpinan pada Laporan Kinerja dengan nama file terformat rapi.',
    isSystem: true,
    active: true,
  },
  {
    key: 'perizinan_pimpinan',
    label: 'Bukti Persetujuan Perizinan & Cuti',
    folderId: '',
    folderUrl: '',
    role: 'formatted',
    namingFormat: 'IZIN - <TANGGAL> - <ID_DAI> - <NAMA_DAI> - <NO>.<ext>',
    description: 'Bukti persetujuan pimpinan untuk pengajuan Perizinan & Cuti Dai/Daiyah (maksimal 2 foto).',
    isSystem: true,
    active: true,
  },
  {
    key: 'dokumen_resmi',
    label: 'Dokumen & Panduan Resmi (PDF/JPG/PNG)',
    folderId: '',
    folderUrl: '',
    role: 'formatted',
    namingFormat: 'DOKUMEN - <KATEGORI> - <JUDUL>.<ext>',
    description: 'Menyimpan berkas PDF, JPG, atau PNG yang diunggah melalui menu Dokumen.',
    isSystem: true,
    active: true,
  },
];

export const SUPER_ADMIN_ALL_ROLES: AuthRole[] = [
  'super_admin',
  'admin',
  'admin_muslimah',
  'dai',
  'daiyah',
];
const ACCOUNTS_CACHE_KEY = 'sapadai_accounts_cache_v1';
const DEFAULT_PLACEHOLDER_PASS = '*Silakan ganti kata sandi sekarang*';

function cleanPlainText(val: unknown): string {
  if (val === undefined || val === null) return '';
  return String(val).replace(/^'+/, '').trim();
}

function isPlaceholderPassword(pw: string): boolean {
  const s = cleanPlainText(pw);
  if (!s) return true;
  return s.toLowerCase().includes('silakan ganti kata sandi');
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

// Disuntikkan hanya saat build dari GitHub Secrets / .env.local — tidak pernah hardcoded di repositori
export const DEFAULT_GAS_ENDPOINT_URL = (import.meta.env.VITE_GAS_ENDPOINT_URL || '').trim();

let memoryApiToken = '';

let memorySnapshot: SapadaiStateSnapshot | null = null;

function normalizeSnapshot(raw: Partial<SapadaiStateSnapshot> | null | undefined): SapadaiStateSnapshot {
  if (!raw) return createEmptyLiveSnapshot();
  return {
    users: Array.isArray(raw.users) ? normalizeUserRolesList(raw.users) : [],
    admins: Array.isArray(raw.admins) ? raw.admins : loadCachedAdminsSafe(),
    units:
      Array.isArray(raw.units) && raw.units.length > 0
        ? raw.units
        : OFFICIAL_UNITS.map((u) => ({ ...u })),
    placementHistory: Array.isArray(raw.placementHistory) ? raw.placementHistory : [],
    reports: Array.isArray(raw.reports) ? raw.reports : [],
    kafalah: Array.isArray(raw.kafalah) ? raw.kafalah : [],
    leaves: Array.isArray(raw.leaves) ? raw.leaves : [],
    documents: Array.isArray(raw.documents) ? raw.documents : [],
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    branding: raw.branding || loadBranding(),
    activityLogs: Array.isArray(raw.activityLogs) ? raw.activityLogs : [],
  };
}

function loadCachedAdminsSafe(): AdminAccount[] {
  try {
    const raw = localStorage.getItem('sapadai_admins_cache_v1');
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as AdminAccount[]) : [];
  } catch {
    return [];
  }
}

const DEFAULT_CONFIG: BackendConfig = {
  mode: 'gas',
  gasEndpointUrl: DEFAULT_GAS_ENDPOINT_URL,
  apiToken: '',
  driveFolderId: '',
  lastSyncedAt: null,
};

export function createEmptyLiveSnapshot(): SapadaiStateSnapshot {
  return {
    users: [],
    admins: [],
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

const EMPTY_USER_PROFIL: UserAccount['profil'] = {
  tempatLahir: '',
  tanggalLahir: '',
  nik: '',
  statusPernikahan: 'Menikah',
  jumlahTanggungan: 0,
  pendidikanTerakhir: '',
  almamater: '',
  tahunTugasMulai: '',
  alamatDomisili: '',
  kompetensiDakwah: '',
  kontakDaruratNama: '',
  kontakDaruratWa: '',
};

function normalizeUserRolesList(users: UserAccount[]): UserAccount[] {
  return users.map((u) => {
    const uid = String(u.id || '').trim().toUpperCase();
    const safeProfil: UserAccount['profil'] = {
      ...EMPTY_USER_PROFIL,
      ...(u.profil && typeof u.profil === 'object' ? u.profil : {}),
    };
    const safeTanggungan = Array.isArray(u.tanggungan) ? u.tanggungan : [];
    const canonicalName =
      String(safeProfil.namaLengkapTanpaGelar || '').trim() ||
      String(u.namaLengkap || '').trim() ||
      uid;
    if (uid === SUPER_ADMIN_PRIMARY_ID) {
      return {
        ...u,
        id: SUPER_ADMIN_PRIMARY_ID,
        namaLengkap: canonicalName,
        role: 'super_admin',
        roles: [...SUPER_ADMIN_ALL_ROLES],
        statusKeaktifan: 'Aktif',
        profil: safeProfil,
        tanggungan: safeTanggungan,
      };
    }
    return {
      ...u,
      namaLengkap: canonicalName,
      profil: safeProfil,
      tanggungan: safeTanggungan,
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
    };
  });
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
      if (!raw) return { ...DEFAULT_CONFIG, apiToken: memoryApiToken };
      const parsed = JSON.parse(raw) as Partial<BackendConfig>;
      const rawUrl = String(parsed.gasEndpointUrl || '').trim();
      const resolvedUrl = rawUrl || DEFAULT_GAS_ENDPOINT_URL;
      return {
        ...DEFAULT_CONFIG,
        ...parsed,
        gasEndpointUrl: resolvedUrl,
        apiToken: memoryApiToken,
        mode: 'gas',
      };
    } catch {
      return { ...DEFAULT_CONFIG, apiToken: memoryApiToken };
    }
  },

  saveConfig(next: Partial<BackendConfig>): BackendConfig {
    const prev = this.getConfig();
    if (next.apiToken !== undefined) {
      memoryApiToken = String(next.apiToken || '').trim();
    }
    const merged: BackendConfig = {
      ...prev,
      ...next,
      gasEndpointUrl:
        String(next.gasEndpointUrl ?? prev.gasEndpointUrl ?? '').trim() || DEFAULT_GAS_ENDPOINT_URL,
      apiToken: memoryApiToken,
      mode: 'gas',
    };
    try {
      // Jangan pernah menyimpan apiToken ke localStorage — simpan hanya di memori sesi
      const safeToStore: BackendConfig = {
        ...merged,
        apiToken: '',
      };
      localStorage.setItem(CONFIG_STORAGE_KEY, JSON.stringify(safeToStore));
      if (localStorage.getItem(DATA_SOURCE_KEY) !== 'gas') {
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
    if (memorySnapshot) {
      return memorySnapshot;
    }
    try {
      const source = localStorage.getItem(DATA_SOURCE_KEY);
      const raw = localStorage.getItem(DATA_STORAGE_KEY);
      if (!raw || source !== 'gas') {
        const emptyLive = createEmptyLiveSnapshot();
        memorySnapshot = emptyLive;
        return emptyLive;
      }
      const parsedLive = JSON.parse(raw) as SapadaiStateSnapshot;
      const normalized = normalizeSnapshot(parsedLive);
      memorySnapshot = normalized;
      return normalized;
    } catch {
      const emptyLive = createEmptyLiveSnapshot();
      memorySnapshot = emptyLive;
      return emptyLive;
    }
  },

  async hydrateFromStore(): Promise<SapadaiStateSnapshot | null> {
    try {
      const idbSnap = await readSnapshotFromIdb();
      if (idbSnap && Array.isArray(idbSnap.users) && idbSnap.users.length > 0) {
        const normalized = normalizeSnapshot(idbSnap);
        memorySnapshot = normalized;
        return normalized;
      }
    } catch {
      // ignore idb errors
    }
    return null;
  },

  saveLocalSnapshot(snapshot: SapadaiStateSnapshot): void {
    const normalized = normalizeSnapshot(snapshot);
    memorySnapshot = normalized;
    void writeSnapshotToIdb(normalized);
    try {
      localStorage.setItem(DATA_SOURCE_KEY, 'gas');
      // Only mirror small snapshots to localStorage; large 812+ snapshots live safely in IndexedDB
      const serialized = JSON.stringify(normalized);
      if (serialized.length < 1_200_000) {
        localStorage.setItem(DATA_STORAGE_KEY, serialized);
      } else {
        localStorage.removeItem(DATA_STORAGE_KEY);
      }
    } catch {
      try {
        localStorage.removeItem(DATA_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
  },

  clearMockDataForLiveMode(): SapadaiStateSnapshot {
    const empty = createEmptyLiveSnapshot();
    memorySnapshot = empty;
    void clearSnapshotFromIdb();
    try {
      localStorage.removeItem(DATA_STORAGE_KEY);
      localStorage.setItem(DATA_SOURCE_KEY, 'gas');
    } catch {
      // ignore
    }
    return empty;
  },

  async testGasConnection(url: string): Promise<{ ok: boolean; message: string }> {
    if (!url || !url.startsWith('https://script.google.com/')) {
      return {
        ok: false,
        message: 'Masukkan tautan layanan data yang valid.',
      };
    }
    try {
      const res = await fetch(`${url}${url.includes('?') ? '&' : '?'}action=ping&_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (!res.ok) {
        return { ok: false, message: 'Layanan sedang tidak merespons. Silakan coba beberapa saat lagi.' };
      }
      const data = await res.json();
      if (data?.ok) {
        return { ok: true, message: `Koneksi layanan data aktif (${data.timestamp || 'Siap'}).` };
      }
      return { ok: false, message: data?.error || 'Respons layanan belum sesuai format aplikasi.' };
    } catch {
      return {
        ok: false,
        message: 'Gagal terhubung ke layanan data. Pastikan tautan sudah benar dan akses publik diaktifkan.',
      };
    }
  },

  async fetchPublicBootstrap(): Promise<{
    branding?: AppBrandingSettings;
    documents?: DocumentItem[];
    contacts?: ContactPerson[];
    units?: PlacementUnitItem[];
    maintenanceConfig?: MaintenanceConfig;
  } | null> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl) return null;
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=publicBootstrap&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return null;
      const json = await res.json();
      if (!json?.ok || !json.data) return null;
      const branding = json.data.branding
        ? saveBrandingLocal(json.data.branding as Partial<AppBrandingSettings>)
        : undefined;
      const maintenanceConfig = json.data.maintenanceConfig
        ? saveCachedMaintenanceConfigSafe(json.data.maintenanceConfig as Partial<MaintenanceConfig>)
        : undefined;
      return {
        branding,
        documents: Array.isArray(json.data.documents) ? json.data.documents : undefined,
        contacts: Array.isArray(json.data.contacts) ? json.data.contacts : undefined,
        units: Array.isArray(json.data.units) && json.data.units.length > 0 ? json.data.units : undefined,
        maintenanceConfig,
      };
    } catch {
      return null;
    }
  },

  async bootstrap(opts?: { lite?: boolean }): Promise<{
    data: SapadaiStateSnapshot;
    source: 'gas';
    mode: 'lite' | 'full';
    notice?: string;
  }> {
    const cfg = this.getConfig();
    const useLite = opts?.lite !== false;
    if (cfg.gasEndpointUrl) {
      try {
        const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
        const modeParam = useLite ? '&mode=lite' : '';
        const res = await fetch(
          `${cfg.gasEndpointUrl}${sep}action=bootstrap${modeParam}&_t=${Date.now()}`,
          { cache: 'no-store' }
        );
        if (res.ok) {
          const json = await res.json();
          if (json?.ok && json.data) {
            const responseMode: 'lite' | 'full' = json.mode === 'lite' ? 'lite' : 'full';
            const prevSnap = this.loadLocalSnapshot();
            const prevUserById = new Map(
              prevSnap.users.map((u) => [u.id.trim().toUpperCase(), u])
            );

            const incomingUsers = Array.isArray(json.data.users)
              ? normalizeUserRolesList(json.data.users)
              : [];

            // Preserve detailed profile fields & tanggungan already loaded in IndexedDB while Stage 2 hydrates
            const mergedUsers =
              responseMode === 'lite'
                ? incomingUsers.map((u) => {
                    const prev = prevUserById.get(u.id.trim().toUpperCase());
                    if (!prev) return u;
                    return {
                      ...u,
                      profil: {
                        ...prev.profil,
                        ...Object.fromEntries(
                          Object.entries(u.profil || {}).filter(([, val]) =>
                            val !== '' && val !== undefined && val !== null
                          )
                        ),
                      },
                      tanggungan:
                        Array.isArray(u.tanggungan) && u.tanggungan.length > 0
                          ? u.tanggungan
                          : prev.tanggungan || [],
                    };
                  })
                : incomingUsers;

            const incomingHistory = Array.isArray(json.data.placementHistory)
              ? json.data.placementHistory
              : [];

            const liveSnapshot: SapadaiStateSnapshot = {
              users: mergedUsers,
              units:
                Array.isArray(json.data.units) && json.data.units.length > 0
                  ? json.data.units
                  : OFFICIAL_UNITS.map((u) => ({ ...u })),
              placementHistory:
                responseMode === 'lite' && incomingHistory.length === 0
                  ? prevSnap.placementHistory
                  : incomingHistory,
              reports: Array.isArray(json.data.reports) ? json.data.reports : [],
              kafalah: Array.isArray(json.data.kafalah) ? json.data.kafalah : [],
              leaves: Array.isArray(json.data.leaves) ? json.data.leaves : [],
              documents: Array.isArray(json.data.documents) ? json.data.documents : [],
              documentCategories: Array.isArray(json.data.documentCategories)
                ? json.data.documentCategories
                : prevSnap.documentCategories,
              contacts: Array.isArray(json.data.contacts) ? json.data.contacts : [],
              branding: json.data.branding
                ? saveBrandingLocal(json.data.branding as Partial<AppBrandingSettings>)
                : loadBranding(),
              maintenanceConfig: json.data.maintenanceConfig
                ? saveCachedMaintenanceConfigSafe(
                    json.data.maintenanceConfig as Partial<MaintenanceConfig>
                  )
                : loadCachedMaintenanceConfigSafe(),
              activityLogs: Array.isArray(json.data.activityLogs)
                ? json.data.activityLogs
                : prevSnap.activityLogs || [],
            };
            this.saveLocalSnapshot(liveSnapshot);
            this.saveConfig({ lastSyncedAt: new Date().toISOString() });
            return { data: liveSnapshot, source: 'gas', mode: responseMode };
          }
        }
        return {
          data: this.loadLocalSnapshot(),
          source: 'gas',
          mode: 'full',
          notice: 'Sebagian data belum dapat dimuat saat ini. Silakan coba muat ulang beberapa saat lagi.',
        };
      } catch {
        return {
          data: this.loadLocalSnapshot(),
          source: 'gas',
          mode: 'full',
          notice: 'Koneksi sedang terkendala. Menampilkan data terakhir yang tersimpan di perangkat.',
        };
      }
    }
    return { data: this.loadLocalSnapshot(), source: 'gas', mode: 'full' };
  },

  async bootstrapDetails(baseSnapshot?: SapadaiStateSnapshot): Promise<SapadaiStateSnapshot | null> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl) return null;
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=bootstrapDetails&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return null;
      const json = await res.json();
      if (!json?.ok || !json.data) return null;

      const current = baseSnapshot ? normalizeSnapshot(baseSnapshot) : this.loadLocalSnapshot();
      const detailsMap = (json.data.profileDetails || {}) as Record<
        string,
        {
          id?: string;
          namaLengkap?: string;
          email?: string;
          profil?: UserAccount['profil'];
          tanggungan?: UserAccount['tanggungan'];
        }
      >;

      const detailsLookup = new Map<string, (typeof detailsMap)[string]>();
      Object.entries(detailsMap).forEach(([k, v]) => {
        if (k) detailsLookup.set(k.trim().toUpperCase(), v);
      });

      const mergedUsers = current.users.map((u) => {
        const det = detailsLookup.get(u.id.trim().toUpperCase());
        if (!det) return u;
        const mergedProfil = {
          ...u.profil,
          ...(det.profil || {}),
        };
        const canonicalName =
          String(mergedProfil.namaLengkapTanpaGelar || '').trim() ||
          String(det.namaLengkap || '').trim() ||
          u.namaLengkap;
        return {
          ...u,
          namaLengkap: canonicalName,
          email: det.email || u.email,
          profil: mergedProfil,
          tanggungan:
            Array.isArray(det.tanggungan) && det.tanggungan.length > 0
              ? det.tanggungan
              : u.tanggungan || [],
        };
      });

      const mergedSnapshot: SapadaiStateSnapshot = {
        ...current,
        users: normalizeUserRolesList(mergedUsers),
        placementHistory: Array.isArray(json.data.placementHistory)
          ? json.data.placementHistory
          : current.placementHistory,
      };
      this.saveLocalSnapshot(mergedSnapshot);
      return mergedSnapshot;
    } catch {
      return null;
    }
  },

  async fetchFullBranding(): Promise<AppBrandingSettings | null> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl) return null;
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getBrandingFull&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (!res.ok) return null;
      const json = await res.json();
      if (json?.ok && json.branding) {
        return {
          ...loadBranding(),
          ...(json.branding as Partial<AppBrandingSettings>),
        };
      }
      return null;
    } catch {
      return null;
    }
  },

  async postToGasIfEnabled(
    action: string,
    payload: unknown
  ): Promise<{ ok: boolean; error?: string; data?: Record<string, unknown> }> {
    const cfg = this.getConfig();
    const sessionActor = readSessionActorQuick();
    const isSuperAdminActor =
      sessionActor.role === 'super_admin' ||
      sessionActor.userId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;

    // Penjaga cepat sisi perangkat: tolak pengiriman/perubahan data bagi non-Super Admin saat Mode Pemeliharaan aktif
    if (!isSuperAdminActor && !MAINTENANCE_CLIENT_READ_EXEMPT.has(action)) {
      const cachedMaint = loadCachedMaintenanceConfigSafe();
      if (cachedMaint.enabled) {
        return {
          ok: false,
          error:
            'Mohon maaf, aplikasi sedang dalam pemeliharaan. Pengisian dan perubahan data sementara tidak dapat dilakukan.',
        };
      }
    }

    if (!cfg.gasEndpointUrl) return { ok: true };
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action,
          _actorRole: sessionActor.role || undefined,
          _actorId: sessionActor.userId || undefined,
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
        return { ok: false, error: 'Layanan sedang sibuk. Silakan coba beberapa saat lagi.' };
      }
      if (json.maintenanceConfig && typeof json.maintenanceConfig === 'object') {
        saveCachedMaintenanceConfigSafe(json.maintenanceConfig as Partial<MaintenanceConfig>);
      }
      if (json.ok) {
        this.saveConfig({ lastSyncedAt: new Date().toISOString() });
        return { ok: true, data: json };
      }
      return { ok: false, error: String(json.error || 'Proses belum berhasil. Silakan coba kembali.'), data: json };
    } catch {
      return { ok: false, error: 'Koneksi internet sedang terkendala. Silakan periksa jaringan Anda lalu coba lagi.' };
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
    if (!cfg.gasEndpointUrl) {
      return { ok: false, message: 'Masukkan dan simpan tautan layanan data terlebih dahulu.' };
    }
    const res = await this.postToGasIfEnabled('saveGatewayConfig', payload);
    if (res.ok) {
      return { ok: true, message: 'Pengaturan WhatsApp dan Email berhasil disimpan.' };
    }
    return { ok: false, message: res.error || 'Gagal menyimpan pengaturan. Silakan coba kembali.' };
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
          message: 'Identitas aplikasi, logo, dan gambar pratinjau berhasil disimpan.',
        };
      }
      return {
        branding: saved,
        synced: false,
        message: `Gagal menyimpan perubahan: ${res.error || 'Silakan coba beberapa saat lagi.'}`,
      };
    }
    return {
      branding: saved,
      synced: true,
      message: 'Identitas aplikasi, logo, dan gambar pratinjau berhasil diperbarui.',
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

    const prevProv = String(beforeUser?.provinsiPenempatan || '').trim();
    const nextProv = String(normalized.provinsiPenempatan || '').trim();
    const prevKab = String(beforeUser?.kabupatenPenempatan || '').trim();
    const nextKab = String(normalized.kabupatenPenempatan || '').trim();
    const prevUnit = String(beforeUser?.unitPenempatan || '').trim();
    const nextUnit = String(normalized.unitPenempatan || '').trim();
    const locationChanged = Boolean(
      beforeUser &&
        prevProv &&
        (prevProv.toLowerCase() !== nextProv.toLowerCase() ||
          prevKab.toLowerCase() !== nextKab.toLowerCase() ||
          prevUnit.toLowerCase() !== nextUnit.toLowerCase())
    );

    if (locationChanged && beforeUser) {
      const hasOldProvEntry = history.some(
        (h) =>
          h.idDai.trim().toUpperCase() === normalized.id.trim().toUpperCase() &&
          String(h.provinsi || '').trim().toLowerCase() === prevProv.toLowerCase()
      );
      if (!hasOldProvEntry) {
        history.push({
          idRiwayat: `RWY-BASE-${Date.now()}`,
          idDai: normalized.id,
          nama: beforeUser.namaLengkap,
          gender: beforeUser.gender,
          status: beforeUser.statusKeaktifan,
          idPenempatan: beforeUser.idPenempatan || '',
          unit: prevUnit,
          idWilayah: beforeUser.idWilayah || '',
          pulau: beforeUser.pulauPenempatan || '',
          provinsi: prevProv,
          kabupaten: prevKab,
          kecamatan: beforeUser.kecamatanPenempatan || '',
          kelurahan: beforeUser.kelurahanPenempatan || '',
          skPenempatan: beforeUser.skPenempatan || beforeUser.nomorSK || '',
          tanggalMutasi: beforeUser.tanggalMutasi || beforeUser.tanggalSK || '2026-01-01',
        });
      }
    }

    let newHistoryEntry: PlacementHistoryItem | null = null;
    if (recordHistory || locationChanged) {
      newHistoryEntry = {
        idRiwayat: `RWY-${Date.now() + 1}`,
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

  async upsertLeave(
    leave: LeaveRequest,
    files?: LeaveUploadFile[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; savedLeave: LeaveRequest; ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('saveLeaveWithFiles', {
      leave,
      files: Array.isArray(files) ? files.slice(0, 2) : [],
      actorId: actor?.actorId || leave.userId,
      actorName: actor?.actorName || leave.namaPemohon,
      actorRole: actor?.actorRole || 'user',
    });
    const finalLeave: LeaveRequest =
      res.ok && res.data && res.data.leave
        ? (res.data.leave as LeaveRequest)
        : leave;
    const snap = this.loadLocalSnapshot();
    const idx = snap.leaves.findIndex((l) => l.id === finalLeave.id);
    if (idx >= 0) snap.leaves[idx] = finalLeave;
    else snap.leaves.unshift(finalLeave);
    this.saveLocalSnapshot(snap);
    return {
      snapshot: snap,
      savedLeave: finalLeave,
      ok: res.ok,
      error: res.error,
    };
  },

  getCachedLeaveConfig(): LeaveConfig {
    const fallback: LeaveConfig = {
      jenisPerizinan: [
        'Izin berobat/sakit',
        'Cuti semesteran',
        'Izin keperluan pribadi',
        'Izin keperluan keluarga',
      ],
      jatahCutiSemester: 14,
    };
    try {
      const raw = localStorage.getItem('sapadai_leave_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw) as Partial<LeaveConfig>;
        if (Array.isArray(parsed.jenisPerizinan) && parsed.jenisPerizinan.length > 0) {
          return {
            jenisPerizinan: parsed.jenisPerizinan,
            jatahCutiSemester: Math.max(1, Number(parsed.jatahCutiSemester) || 14),
            updatedAt: parsed.updatedAt,
            updatedBy: parsed.updatedBy,
          };
        }
      }
    } catch {
      // ignore
    }
    return fallback;
  },

  async getLeaveConfig(): Promise<{ ok: boolean; config: LeaveConfig; error?: string }> {
    const cfg = this.getConfig();
    const cached = this.getCachedLeaveConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, config: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${cfg.gasEndpointUrl}${sep}action=getLeaveConfig&_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.config && Array.isArray(json.config.jenisPerizinan)) {
          const next: LeaveConfig = {
            jenisPerizinan: json.config.jenisPerizinan,
            jatahCutiSemester: Math.max(1, Number(json.config.jatahCutiSemester) || 14),
            updatedAt: json.config.updatedAt,
            updatedBy: json.config.updatedBy,
          };
          try {
            localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return { ok: true, config: next };
        }
      }
    } catch {
      // fallback
    }
    return { ok: false, config: cached };
  },

  async saveLeaveConfig(
    config: LeaveConfig,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; config: LeaveConfig; error?: string }> {
    try {
      localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(config));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveLeaveConfig', {
      config,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && res.data.config) {
      const next = res.data.config as LeaveConfig;
      try {
        localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(next));
      } catch {
        // ignore
      }
      return { ok: true, config: next };
    }
    return {
      ok: false,
      config,
      error: res.error || 'Tersimpan lokal, gagal menyinkronkan ke layanan pusat.',
    };
  },

  getCachedUiExperienceConfig(): UiExperienceConfig {
    return loadCachedUiExperienceConfig();
  },

  async getUiExperienceConfig(): Promise<{
    ok: boolean;
    config: UiExperienceConfig;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cached = loadCachedUiExperienceConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, config: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getUiExperienceConfig&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.config && typeof json.config === 'object') {
          const next = setLiveUiExperienceConfig(
            normalizeUiExperienceConfig(json.config as Partial<UiExperienceConfig>)
          );
          return { ok: true, config: next };
        }
      }
    } catch {
      // fallback to local cache
    }
    return { ok: false, config: cached };
  },

  async saveUiExperienceConfig(
    config: UiExperienceConfig,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; config: UiExperienceConfig; error?: string }> {
    const localSaved = setLiveUiExperienceConfig(config);
    const res = await this.postToGasIfEnabled('saveUiExperienceConfig', {
      config: localSaved,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && res.data.config) {
      const next = setLiveUiExperienceConfig(
        normalizeUiExperienceConfig(res.data.config as Partial<UiExperienceConfig>)
      );
      return { ok: true, config: next };
    }
    return {
      ok: false,
      config: localSaved,
      error:
        res.error ||
        'Tersimpan sementara di perangkat ini, namun belum tersinkron ke layanan pusat.',
    };
  },

  /* --------------------------------------------------------------------------
     MODE PEMELIHARAAN APLIKASI (KHUSUS SUPER ADMIN)
     -------------------------------------------------------------------------- */
  getCachedMaintenanceConfig(): MaintenanceConfig {
    return loadCachedMaintenanceConfigSafe();
  },

  async getMaintenanceConfig(): Promise<{
    ok: boolean;
    config: MaintenanceConfig;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cached = loadCachedMaintenanceConfigSafe();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, config: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getMaintenanceConfig&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.config && typeof json.config === 'object') {
          const next = saveCachedMaintenanceConfigSafe(
            json.config as Partial<MaintenanceConfig>
          );
          return { ok: true, config: next };
        }
      }
    } catch {
      // gunakan data terakhir di perangkat
    }
    return { ok: false, config: cached };
  },

  async saveMaintenanceConfig(
    config: MaintenanceConfig,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; config: MaintenanceConfig; error?: string }> {
    const normalized = normalizeMaintenanceConfig(config);
    const res = await this.postToGasIfEnabled('saveMaintenanceConfig', {
      config: normalized,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      const synced = saveCachedMaintenanceConfigSafe(
        res.data.config as Partial<MaintenanceConfig>
      );
      return { ok: true, config: synced };
    }
    if (res.ok) {
      const savedLocal = saveCachedMaintenanceConfigSafe(normalized);
      return { ok: true, config: savedLocal };
    }
    return {
      ok: false,
      config: loadCachedMaintenanceConfigSafe(),
      error:
        res.error ||
        'Gagal menyimpan pengaturan Mode Pemeliharaan. Silakan coba lagi.',
    };
  },

  /* --------------------------------------------------------------------------
     TANGGUNGAN & PENYESUAIAN KAFALAH BULANAN + IZIN EDIT ADMIN TERPISAH
     -------------------------------------------------------------------------- */
  getCachedKafalahTanggunganRules(): KafalahTanggunganRule[] {
    try {
      const raw = localStorage.getItem('sapadai_kafalah_tanggungan_rules_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => sanitizeRule(item));
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  getCachedKafalahTanggunganConfig(): KafalahTanggunganConfig {
    try {
      const raw = localStorage.getItem('sapadai_kafalah_tanggungan_config_v1');
      if (raw) {
        return normalizeKafalahTanggunganConfig(JSON.parse(raw));
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_KAFALAH_TANGGUNGAN_CONFIG };
  },

  async listKafalahTanggungan(): Promise<{
    ok: boolean;
    items: KafalahTanggunganRule[];
    config: KafalahTanggunganConfig;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cachedItems = this.getCachedKafalahTanggunganRules();
    const cachedConfig = this.getCachedKafalahTanggunganConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, items: cachedItems, config: cachedConfig };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=listKafalahTanggungan&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.items)) {
          const cleanItems = json.items.map((x: Partial<KafalahTanggunganRule>) => sanitizeRule(x));
          const cleanConfig = json.config
            ? normalizeKafalahTanggunganConfig(json.config)
            : cachedConfig;
          try {
            localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(cleanItems));
            localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(cleanConfig));
          } catch {
            // ignore
          }
          return { ok: true, items: cleanItems, config: cleanConfig };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, items: cachedItems, config: cachedConfig };
  },

  async upsertKafalahTanggungan(
    itemsInput: KafalahTanggunganRule | KafalahTanggunganRule[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    options?: { dedupeByKey?: boolean; skipReturnItems?: boolean }
  ): Promise<{
    ok: boolean;
    items: KafalahTanggunganRule[];
    config?: KafalahTanggunganConfig;
    error?: string;
  }> {
    const batch = (Array.isArray(itemsInput) ? itemsInput : [itemsInput]).map((item) =>
      sanitizeRule(item)
    );
    const localList = [...this.getCachedKafalahTanggunganRules()];
    for (const entry of batch) {
      const idx = localList.findIndex((x) => x.id === entry.id);
      if (idx >= 0) localList[idx] = entry;
      else localList.unshift(entry);
    }
    try {
      localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }

    const res = await this.postToGasIfEnabled('upsertKafalahTanggungan', {
      items: batch,
      dedupeByKey: Boolean(options?.dedupeByKey),
      skipReturnItems: Boolean(options?.skipReturnItems),
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });

    if (res.ok && res.data) {
      if (Array.isArray(res.data.items)) {
        const synced = res.data.items.map((x: Partial<KafalahTanggunganRule>) => sanitizeRule(x));
        const nextCfg = res.data.config
          ? normalizeKafalahTanggunganConfig(res.data.config)
          : undefined;
        try {
          localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(synced));
          if (nextCfg) {
            localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(nextCfg));
          }
        } catch {
          // ignore
        }
        return { ok: true, items: synced, config: nextCfg };
      }
      if (options?.skipReturnItems) {
        return { ok: true, items: localList };
      }
    }

    return {
      ok: false,
      items: localList,
      error: res.error || 'Tersimpan sementara, namun gagal menyinkronkan ke pusat.',
    };
  },

  async deleteKafalahTanggungan(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    items: KafalahTanggunganRule[];
    error?: string;
  }> {
    const localList = this.getCachedKafalahTanggunganRules().filter((x) => x.id !== id);
    try {
      localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }

    const res = await this.postToGasIfEnabled('deleteKafalahTanggungan', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });

    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const synced = res.data.items.map((x: Partial<KafalahTanggunganRule>) => sanitizeRule(x));
      try {
        localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(synced));
      } catch {
        // ignore
      }
      return { ok: true, items: synced };
    }

    return {
      ok: false,
      items: localList,
      error: res.error || 'Dihapus sementara, namun gagal menyinkronkan ke pusat.',
    };
  },

  /* --------------------------------------------------------------------------
     PENYALURAN KAFALAH BULANAN (22_Penyaluran_Kafalah)
     -------------------------------------------------------------------------- */
  getCachedPenyaluranKafalah(): KafalahPenyaluranItem[] {
    try {
      const raw = localStorage.getItem('sapadai_penyaluran_kafalah_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed
            .filter((x) => x && typeof x === 'object')
            .map((x) => ({
              id: String(x.id || '').trim(),
              daiId: String(x.daiId || '').trim(),
              namaDai: String(x.namaDai || '').trim(),
              gender: x.gender === 'P' ? 'P' : 'L',
              rekeningBerkah: String(x.rekeningBerkah || '').replace(/\D/g, ''),
              bulan: String(x.bulan || '').trim(),
              tanggalPenyaluran: String(x.tanggalPenyaluran || '').trim(),
              nominal: Math.max(0, Math.round(Number(x.nominal) || 0)),
              keterangan: String(x.keterangan || '').trim(),
              sumber: x.sumber === 'import' ? 'import' : 'manual',
              createdAt: String(x.createdAt || ''),
              createdBy: String(x.createdBy || ''),
              updatedAt: String(x.updatedAt || ''),
              updatedBy: String(x.updatedBy || ''),
            }));
        }
      }
    } catch {
      // ignore
    }
    return [];
  },

  async listPenyaluranKafalah(actor?: {
    actorId?: string;
    actorRole?: string;
    bulan?: string;
  }): Promise<{
    ok: boolean;
    items: KafalahPenyaluranItem[];
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cachedItems = this.getCachedPenyaluranKafalah();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, items: cachedItems };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const qs = new URLSearchParams({
        action: 'listPenyaluranKafalah',
        _t: String(Date.now()),
      });
      if (actor?.actorRole) qs.set('actorRole', actor.actorRole);
      if (actor?.actorId) qs.set('actorId', actor.actorId);
      if (actor?.bulan) qs.set('bulan', actor.bulan);
      const res = await fetch(`${cfg.gasEndpointUrl}${sep}${qs.toString()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.items)) {
          const cleanItems: KafalahPenyaluranItem[] = json.items
            .filter((x: unknown) => x && typeof x === 'object')
            .map((x: Partial<KafalahPenyaluranItem>) => ({
              id: String(x.id || '').trim(),
              daiId: String(x.daiId || '').trim(),
              namaDai: String(x.namaDai || '').trim(),
              gender: x.gender === 'P' ? 'P' : 'L',
              rekeningBerkah: String(x.rekeningBerkah || '').replace(/\D/g, ''),
              bulan: String(x.bulan || '').trim(),
              tanggalPenyaluran: String(x.tanggalPenyaluran || '').trim(),
              nominal: Math.max(0, Math.round(Number(x.nominal) || 0)),
              keterangan: String(x.keterangan || '').trim(),
              sumber: x.sumber === 'import' ? 'import' : 'manual',
              createdAt: String(x.createdAt || ''),
              createdBy: String(x.createdBy || ''),
              updatedAt: String(x.updatedAt || ''),
              updatedBy: String(x.updatedBy || ''),
            }));
          if (!actor?.bulan) {
            try {
              localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(cleanItems));
            } catch {
              // ignore
            }
          }
          return { ok: true, items: cleanItems };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, items: cachedItems };
  },

  async upsertPenyaluranKafalah(
    itemsInput: KafalahPenyaluranItem | KafalahPenyaluranItem[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    items: KafalahPenyaluranItem[];
    savedCount?: number;
    skippedErrors?: string[];
    error?: string;
  }> {
    const batch: KafalahPenyaluranItem[] = (Array.isArray(itemsInput) ? itemsInput : [itemsInput]).map(
      (x) => ({
        id: String(x.id || '').trim() || `PKF-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
        daiId: String(x.daiId || '').trim(),
        namaDai: String(x.namaDai || '').trim(),
        gender: x.gender === 'P' ? 'P' : 'L',
        rekeningBerkah: String(x.rekeningBerkah || '').replace(/\D/g, ''),
        bulan: String(x.bulan || '').trim(),
        tanggalPenyaluran: String(x.tanggalPenyaluran || '').trim(),
        nominal: Math.max(0, Math.round(Number(x.nominal) || 0)),
        keterangan: String(x.keterangan || '').trim(),
        sumber: x.sumber === 'import' ? 'import' : 'manual',
        createdAt: x.createdAt || '',
        createdBy: x.createdBy || actor?.actorName || '',
        updatedAt: x.updatedAt || '',
        updatedBy: actor?.actorName || '',
      })
    );

    const localList = [...this.getCachedPenyaluranKafalah()];
    for (const entry of batch) {
      const idx = localList.findIndex((x) => x.id === entry.id);
      if (idx >= 0) localList[idx] = entry;
      else localList.unshift(entry);
    }
    try {
      localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }

    const res = await this.postToGasIfEnabled('upsertPenyaluranKafalah', {
      items: batch,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });

    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const synced: KafalahPenyaluranItem[] = res.data.items.map(
        (x: Partial<KafalahPenyaluranItem>) => ({
          id: String(x.id || '').trim(),
          daiId: String(x.daiId || '').trim(),
          namaDai: String(x.namaDai || '').trim(),
          gender: x.gender === 'P' ? 'P' : 'L',
          rekeningBerkah: String(x.rekeningBerkah || '').replace(/\D/g, ''),
          bulan: String(x.bulan || '').trim(),
          tanggalPenyaluran: String(x.tanggalPenyaluran || '').trim(),
          nominal: Math.max(0, Math.round(Number(x.nominal) || 0)),
          keterangan: String(x.keterangan || '').trim(),
          sumber: x.sumber === 'import' ? 'import' : 'manual',
          createdAt: String(x.createdAt || ''),
          createdBy: String(x.createdBy || ''),
          updatedAt: String(x.updatedAt || ''),
          updatedBy: String(x.updatedBy || ''),
        })
      );
      try {
        localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(synced));
      } catch {
        // ignore
      }
      return {
        ok: true,
        items: synced,
        savedCount: Number(res.data.savedCount || batch.length),
        skippedErrors: Array.isArray(res.data.skippedErrors) ? res.data.skippedErrors : [],
      };
    }

    return {
      ok: false,
      items: localList,
      error: res.error || 'Data penyaluran kafalah belum tersimpan ke pusat. Silakan coba kembali.',
    };
  },

  async deletePenyaluranKafalah(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    items: KafalahPenyaluranItem[];
    error?: string;
  }> {
    const localList = this.getCachedPenyaluranKafalah().filter((x) => x.id !== id);
    try {
      localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }

    const res = await this.postToGasIfEnabled('deletePenyaluranKafalah', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });

    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const synced: KafalahPenyaluranItem[] = res.data.items.map(
        (x: Partial<KafalahPenyaluranItem>) => ({
          id: String(x.id || '').trim(),
          daiId: String(x.daiId || '').trim(),
          namaDai: String(x.namaDai || '').trim(),
          gender: x.gender === 'P' ? 'P' : 'L',
          rekeningBerkah: String(x.rekeningBerkah || '').replace(/\D/g, ''),
          bulan: String(x.bulan || '').trim(),
          tanggalPenyaluran: String(x.tanggalPenyaluran || '').trim(),
          nominal: Math.max(0, Math.round(Number(x.nominal) || 0)),
          keterangan: String(x.keterangan || '').trim(),
          sumber: x.sumber === 'import' ? 'import' : 'manual',
          createdAt: String(x.createdAt || ''),
          createdBy: String(x.createdBy || ''),
          updatedAt: String(x.updatedAt || ''),
          updatedBy: String(x.updatedBy || ''),
        })
      );
      try {
        localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(synced));
      } catch {
        // ignore
      }
      return { ok: true, items: synced };
    }

    return {
      ok: false,
      items: localList,
      error: res.error || 'Data belum dapat dihapus dari penyimpanan pusat. Silakan coba kembali.',
    };
  },

  async getKafalahTanggunganConfig(): Promise<{
    ok: boolean;
    config: KafalahTanggunganConfig;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cached = this.getCachedKafalahTanggunganConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, config: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getKafalahTanggunganConfig&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.config) {
          const next = normalizeKafalahTanggunganConfig(json.config);
          try {
            localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(next));
          } catch {
            // ignore
          }
          return { ok: true, config: next };
        }
      }
    } catch {
      // fallback
    }
    return { ok: false, config: cached };
  },

  async saveKafalahTanggunganConfig(
    config: KafalahTanggunganConfig,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; config: KafalahTanggunganConfig; error?: string }> {
    const normalized = normalizeKafalahTanggunganConfig(config);
    try {
      localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(normalized));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveKafalahTanggunganConfig', {
      config: normalized,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && res.data.config) {
      const synced = normalizeKafalahTanggunganConfig(res.data.config);
      try {
        localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(synced));
      } catch {
        // ignore
      }
      return { ok: true, config: synced };
    }
    return {
      ok: false,
      config: normalized,
      error: res.error || 'Tersimpan sementara, namun gagal menyinkronkan ke pusat.',
    };
  },

  async upsertDocument(
    doc: DocumentItem,
    options?: {
      fileData?: { name: string; mimeType: string; base64: string } | null;
      actorId?: string;
      actorName?: string;
      actorRole?: string;
    }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string; document?: DocumentItem }> {
    const res = await this.postToGasIfEnabled('saveDocumentWithFile', {
      document: doc,
      fileData: options?.fileData || null,
      actorId: options?.actorId,
      actorName: options?.actorName,
      actorRole: options?.actorRole,
    });
    const savedDoc: DocumentItem =
      res.ok && res.data && res.data.document
        ? (res.data.document as DocumentItem)
        : doc;
    const snap = this.loadLocalSnapshot();
    const idx = snap.documents.findIndex((d) => d.id === savedDoc.id);
    if (idx >= 0) snap.documents[idx] = savedDoc;
    else snap.documents.unshift(savedDoc);
    this.saveLocalSnapshot(snap);
    return {
      snapshot: snap,
      ok: res.ok,
      error: res.error,
      document: savedDoc,
    };
  },

  async deleteDocument(
    docId: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.documents = snap.documents.filter((d) => d.id !== docId);
    this.saveLocalSnapshot(snap);
    await this.postToGasIfEnabled('deleteDocument', {
      id: docId,
      actorId: actor?.actorId,
      actorName: actor?.actorName,
      actorRole: actor?.actorRole,
    });
    return snap;
  },

  async saveDocumentCategories(
    categories: DocumentCategoryItem[],
    renamedMap?: Record<string, string>,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const ordered = categories.map((c, idx) => ({ ...c, urutan: idx + 1 }));
    const res = await this.postToGasIfEnabled('saveDocumentCategories', {
      categories: ordered,
      renamedMap: renamedMap || {},
      actorId: actor?.actorId,
      actorName: actor?.actorName,
      actorRole: actor?.actorRole,
    });
    const finalCats: DocumentCategoryItem[] =
      res.ok && res.data && Array.isArray(res.data.categories)
        ? (res.data.categories as DocumentCategoryItem[])
        : ordered;
    const snap = this.loadLocalSnapshot();
    snap.documentCategories = finalCats;
    if (renamedMap && Object.keys(renamedMap).length > 0) {
      snap.documents = snap.documents.map((d) =>
        renamedMap[d.kategori] ? { ...d, kategori: renamedMap[d.kategori] } : d
      );
    }
    this.saveLocalSnapshot(snap);
    return { snapshot: snap, ok: res.ok, error: res.error };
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
   * Login dengan metode Nomor WA atau Email (langsung melalui Sheet Akun di GAS).
   */
  async loginWithCredentials(
    loginType: 'wa' | 'email',
    rawIdentifier: string,
    password: string
  ): Promise<LoginAuthResponse> {
    const cfg = this.getConfig();
    const cleanId =
      loginType === 'wa' ? normalizeWhatsApp(rawIdentifier) : rawIdentifier.trim().toLowerCase();

    if (!cfg.gasEndpointUrl.trim()) {
      return {
        ok: false,
        error:
          'Layanan masuk belum aktif. Silakan hubungi pengelola aplikasi.',
        source: 'gas',
      };
    }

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
        const serverUser = normalizeUserRolesList([json.user as UserAccount])[0];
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
      if (json?.maintenanceConfig && typeof json.maintenanceConfig === 'object') {
        saveCachedMaintenanceConfigSafe(
          json.maintenanceConfig as Partial<MaintenanceConfig>
        );
      }
      return {
        ok: false,
        error: json?.error || json?.message || 'Nomor WhatsApp, email, atau kata sandi tidak sesuai.',
        maintenanceBlocked: Boolean(json?.maintenanceBlocked),
        maintenanceConfig:
          json?.maintenanceConfig && typeof json.maintenanceConfig === 'object'
            ? normalizeMaintenanceConfig(json.maintenanceConfig as Partial<MaintenanceConfig>)
            : undefined,
        source: 'gas',
      };
    } catch {
      return {
        ok: false,
        error: 'Koneksi sedang terputus. Periksa jaringan internet Anda lalu coba masuk kembali.',
        source: 'gas',
      };
    }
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

    const canonicalNama =
      String(user.profil?.namaLengkapTanpaGelar || '').trim() || user.namaLengkap;
    let finalUser: UserAccount = {
      ...user,
      namaLengkap: canonicalNama,
      whatsapp: normalizeWhatsApp(user.whatsapp),
      profil: {
        ...user.profil,
        namaLengkapTanpaGelar: canonicalNama,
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
          error = json?.error || json?.message || 'Profil belum berhasil tersimpan. Silakan coba kembali.';
        }
      } catch (err) {
        error = err instanceof Error ? err.message : 'Koneksi terganggu. Silakan coba beberapa saat lagi.';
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
        error: res.ok ? undefined : res.error || 'Data belum berhasil disimpan. Silakan coba lagi.',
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
    rateLimited?: boolean;
    retryAfterSec?: number;
    resendCooldownSec?: number;
    attemptsUsed?: number;
    maxAttempts?: number;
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
    if (!cfg.gasEndpointUrl.trim()) {
      return {
        ok: false,
        message: 'Layanan belum tersedia saat ini. Silakan hubungi pengelola.',
      };
    }

    const res = await this.postToGasIfEnabled('accountRequestOtpWa', {
      daiId: params.daiId || '',
      nama,
      waLama,
      waBaru,
      ttlMinutes,
      emailAlias: params.gateway?.emailSenderAlias || '',
      senderName: params.gateway?.emailSenderName || 'SAPADAI',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        message: String(res.data.message || 'Kode verifikasi berhasil dikirim ke WA Baru dan Email.'),
        email: String(res.data.email || ''),
        waSent: Boolean(res.data.waSent),
        emailSent: Boolean(res.data.emailSent),
        ttlMinutes,
        resendCooldownSec: Number(res.data.resendCooldownSec || res.data.cooldownSec || 60),
        attemptsUsed: res.data.attemptsUsed !== undefined ? Number(res.data.attemptsUsed) : undefined,
        maxAttempts: res.data.maxAttempts !== undefined ? Number(res.data.maxAttempts) : undefined,
      };
    }
    return {
      ok: false,
      message: res.error || 'Gagal mengirim kode verifikasi ganti WA.',
      rateLimited: Boolean(res.data?.rateLimited),
      retryAfterSec: res.data?.retryAfterSec !== undefined ? Number(res.data.retryAfterSec) : undefined,
      resendCooldownSec: res.data?.cooldownSec !== undefined ? Number(res.data.cooldownSec) : undefined,
      attemptsUsed: res.data?.attemptsUsed !== undefined ? Number(res.data.attemptsUsed) : undefined,
      maxAttempts: res.data?.maxAttempts !== undefined ? Number(res.data.maxAttempts) : undefined,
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
      return { ok: false, message: 'Masukkan 6 digit kode verifikasi dengan benar.' };
    }
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }
    const res = await this.postToGasIfEnabled('accountVerifyOtp', {
      jenis: params.jenis,
      key: cleanKey,
      token: cleanToken,
    });
    return {
      ok: res.ok,
      message: res.ok
        ? String(res.data?.message || 'Kode verifikasi cocok. Silakan buat kata sandi baru.')
        : res.error || 'Kode verifikasi tidak cocok atau sudah kedaluwarsa.',
    };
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
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }

    const res = await this.postToGasIfEnabled('accountExecuteChangeWa', {
      daiId: params.daiId || '',
      nama: params.nama.trim(),
      waLama,
      waBaru,
      token: params.token.trim(),
      sandiBaru,
      emailAlias: params.gateway?.emailSenderAlias || '',
      senderName: params.gateway?.emailSenderName || 'SAPADAI',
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
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }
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
    rateLimited?: boolean;
    retryAfterSec?: number;
    resendCooldownSec?: number;
    attemptsUsed?: number;
    maxAttempts?: number;
  }> {
    const wa = normalizeWhatsApp(params.wa);
    const ttlMinutes = Math.max(1, params.gateway?.passwordTokenTtlMinutes || 5);
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }
    const res = await this.postToGasIfEnabled('accountRequestOtpPassword', {
      wa,
      ttlMinutes,
      emailAlias: params.gateway?.emailSenderAlias || '',
      senderName: params.gateway?.emailSenderName || 'SAPADAI',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        message: String(res.data.message || 'Kode verifikasi ganti sandi berhasil dikirim ke WA & Email.'),
        waSent: Boolean(res.data.waSent),
        emailSent: Boolean(res.data.emailSent),
        ttlMinutes,
        resendCooldownSec: Number(res.data.resendCooldownSec || res.data.cooldownSec || 60),
        attemptsUsed: res.data.attemptsUsed !== undefined ? Number(res.data.attemptsUsed) : undefined,
        maxAttempts: res.data.maxAttempts !== undefined ? Number(res.data.maxAttempts) : undefined,
      };
    }
    return {
      ok: false,
      message: res.error || 'Gagal mengirim kode verifikasi ganti sandi.',
      rateLimited: Boolean(res.data?.rateLimited),
      retryAfterSec: res.data?.retryAfterSec !== undefined ? Number(res.data.retryAfterSec) : undefined,
      resendCooldownSec: res.data?.cooldownSec !== undefined ? Number(res.data.cooldownSec) : undefined,
      attemptsUsed: res.data?.attemptsUsed !== undefined ? Number(res.data.attemptsUsed) : undefined,
      maxAttempts: res.data?.maxAttempts !== undefined ? Number(res.data.maxAttempts) : undefined,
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
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }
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
  },

  async accountSendInfo(params: {
    wa: string;
    gateway?: Partial<WaGatewaySettings>;
  }): Promise<{ ok: boolean; message: string; waSent?: boolean; emailSent?: boolean }> {
    const wa = normalizeWhatsApp(params.wa);
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, message: 'Layanan belum tersedia saat ini.' };
    }
    const res = await this.postToGasIfEnabled('accountSendInfo', {
      wa,
      emailAlias: params.gateway?.emailSenderAlias || '',
      senderName: params.gateway?.emailSenderName || 'SAPADAI',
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
  },

  /* ==========================================================================
     SUPER ADMIN: KELOLA AKUN DAI (LIHAT, EDIT, IMPORT MASSAL CSV/EXCEL)
     ========================================================================== */

  loadCachedAccounts(): AccountCredentialRow[] {
    try {
      const raw = localStorage.getItem(ACCOUNTS_CACHE_KEY);
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      return parsed.map((r) => {
        const pw = cleanPlainText(r?.password);
        return {
          ...r,
          id: cleanPlainText(r?.id).toUpperCase(),
          nama: cleanPlainText(r?.nama),
          wa: normalizeWhatsApp(cleanPlainText(r?.wa)),
          email: cleanPlainText(r?.email),
          password: pw,
          hasDefaultPassword: isPlaceholderPassword(pw),
        };
      });
    } catch {
      return [];
    }
  },

  saveCachedAccounts(rows: AccountCredentialRow[]): void {
    try {
      localStorage.setItem(ACCOUNTS_CACHE_KEY, JSON.stringify(rows));
    } catch {
      // ignore
    }
  },

  async fetchAccountsList(opts?: {
    offset?: number;
    limit?: number;
  }): Promise<{
    ok: boolean;
    rows: AccountCredentialRow[];
    total: number;
    offset: number;
    source: 'gas';
    error?: string;
  }> {
    const cfg = this.getConfig();
    if (cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('getAccountsList', opts || {});
      if (res.ok && res.data && Array.isArray(res.data.rows)) {
        const normalizedRows: AccountCredentialRow[] = (
          res.data.rows as AccountCredentialRow[]
        ).map((r) => {
          const pw = cleanPlainText(r.password);
          return {
            ...r,
            id: cleanPlainText(r.id).toUpperCase(),
            nama: cleanPlainText(r.nama),
            wa: normalizeWhatsApp(cleanPlainText(r.wa)),
            email: cleanPlainText(r.email),
            password: pw,
            hasDefaultPassword: isPlaceholderPassword(pw),
          };
        });
        if (!opts?.limit) {
          this.saveCachedAccounts(normalizedRows);
        }
        return {
          ok: true,
          rows: normalizedRows,
          total: Number(res.data.total ?? normalizedRows.length),
          offset: Number(res.data.offset ?? opts?.offset ?? 0),
          source: 'gas',
        };
      }
      return {
        ok: false,
        rows: this.loadCachedAccounts(),
        total: 0,
        offset: opts?.offset ?? 0,
        source: 'gas',
        error: res.error || 'Gagal memuat daftar akun.',
      };
    }

    const cached = this.loadCachedAccounts();
    return { ok: true, rows: cached, total: cached.length, offset: 0, source: 'gas' };
  },

  loadCachedAccountEditHistory(daiId?: string): AccountEditHistoryItem[] {
    try {
      const raw = localStorage.getItem('sapadai_account_edit_history_cache_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      if (!Array.isArray(parsed)) return [];
      const items = parsed as AccountEditHistoryItem[];
      if (daiId && daiId.trim()) {
        const key = daiId.trim().toUpperCase();
        return items.filter((it) => String(it.daiId || '').toUpperCase() === key);
      }
      return items;
    } catch {
      return [];
    }
  },

  async listAccountEditHistory(opts?: {
    daiId?: string;
    limit?: number;
    actor?: { id?: string; name?: string; role?: string };
  }): Promise<{
    ok: boolean;
    items: AccountEditHistoryItem[];
    total: number;
    error?: string;
  }> {
    const fallbackActor = readCurrentActorMeta(this.loadLocalSnapshot());
    const resolvedActorId = opts?.actor?.id || fallbackActor.actorId || '';
    const resolvedActorName = opts?.actor?.name || fallbackActor.actorName || '';
    const resolvedActorRole = opts?.actor?.role || fallbackActor.actorRole || '';
    const cached = this.loadCachedAccountEditHistory(opts?.daiId);
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, items: cached, total: cached.length };
    }
    const res = await this.postToGasIfEnabled('listAccountEditHistory', {
      daiId: opts?.daiId || '',
      limit: opts?.limit || 600,
      actor: { id: resolvedActorId, name: resolvedActorName, role: resolvedActorRole },
      actorId: resolvedActorId,
      actorRole: resolvedActorRole,
    });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const items = res.data.items as AccountEditHistoryItem[];
      if (!opts?.daiId) {
        try {
          localStorage.setItem('sapadai_account_edit_history_cache_v1', JSON.stringify(items));
        } catch {
          // ignore
        }
      }
      return { ok: true, items, total: Number(res.data.total ?? items.length) };
    }
    return {
      ok: false,
      items: cached,
      total: cached.length,
      error: res.error || 'Gagal memuat riwayat edit akun.',
    };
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
    const cleanPass = cleanPlainText(params.password);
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

    // Update cached accounts immediately so UI stays instant
    const cached = this.loadCachedAccounts();
    const cIdx = cached.findIndex((r) => r.id.toUpperCase() === cleanId);
    if (cIdx >= 0) {
      cached[cIdx] = {
        ...cached[cIdx],
        wa: cleanWa,
        password: cleanPass || cached[cIdx].password,
        updatedAt: nowTimestampWita(),
        hasDefaultPassword: isPlaceholderPassword(cleanPass || cached[cIdx].password),
      };
      this.saveCachedAccounts(cached);
    }

    pushLocalActivity(snap, {
      ...actor,
      module: 'Kelola Akun',
      action: 'EDIT',
      targetId: cleanId,
      summary: `Super Admin memperbarui akun ${targetName} (${cleanId})`,
      beforeJson: JSON.stringify({
        wa: prevWa,
        kata_sandi: '••••••••',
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
    if (cfg.gasEndpointUrl.trim()) {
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
          message: res.error || 'Gagal menyimpan perubahan akun.',
        };
      }
    }

    return {
      ok: true,
      snapshot: snap,
      message: `Akun ${targetName} (${cleanId}) berhasil diperbarui.`,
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
    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.trim().toUpperCase(), i));

    const cached = this.loadCachedAccounts();
    const cacheById = new Map<string, number>();
    cached.forEach((r, i) => cacheById.set(r.id.trim().toUpperCase(), i));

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
      const cleanId = cleanPlainText(r.id).toUpperCase();
      if (!cleanId) continue;
      const cleanNama = cleanPlainText(r.nama);
      const cleanWa = normalizeWhatsApp(cleanPlainText(r.wa));
      const cleanEmail = cleanPlainText(r.email);
      const cleanPass = cleanPlainText(r.password);
      const cleanUpd = cleanPlainText(r.updatedAt) || todayIso;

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
        const rowPayload = {
          id: existing.id,
          nama: existing.namaLengkap || cleanNama,
          wa: cleanWa || normalizeWhatsApp(existing.whatsapp),
          email: existing.email || cleanEmail,
          password: cleanPass,
          gender: existing.gender,
          status: existing.statusKeaktifan || 'Aktif',
          role: existing.role,
          updatedAt: cleanUpd,
        };
        cleanedRows.push(rowPayload);
        const cIdx = cacheById.get(cleanId);
        const cacheEntry: AccountCredentialRow = {
          id: rowPayload.id,
          nama: rowPayload.nama,
          wa: rowPayload.wa,
          email: rowPayload.email,
          password: cleanPass !== '' ? cleanPass : (cIdx !== undefined ? cached[cIdx].password : DEFAULT_PLACEHOLDER_PASS),
          jenisKelamin: existing.gender === 'P' ? 'Perempuan' : 'Laki-laki',
          status: rowPayload.status,
          role: rowPayload.role,
          updatedAt: cleanUpd,
          hasDefaultPassword: isPlaceholderPassword(
            cleanPass !== '' ? cleanPass : (cIdx !== undefined ? cached[cIdx].password : '')
          ),
        };
        if (cIdx !== undefined) cached[cIdx] = cacheEntry;
        else {
          cached.push(cacheEntry);
          cacheById.set(cleanId, cached.length - 1);
        }
        updated++;
      } else {
        const isFemale = cleanId.startsWith('SDA') || cleanId.startsWith('DYT');
        const gender: 'L' | 'P' = isFemale ? 'P' : 'L';
        const isPrimarySuper = cleanId === SUPER_ADMIN_PRIMARY_ID;
        const defaultRole: AuthRole = isPrimarySuper
          ? 'super_admin'
          : isFemale
            ? 'daiyah'
            : 'dai';
        const rolesList: AuthRole[] = isPrimarySuper ? [...SUPER_ADMIN_ALL_ROLES] : [defaultRole];
        const newUser: UserAccount = {
          id: cleanId,
          namaLengkap: cleanNama || cleanId,
          role: defaultRole,
          roles: rolesList,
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
        const effPass = cleanPass !== '' ? cleanPass : DEFAULT_PLACEHOLDER_PASS;
        const cacheEntry: AccountCredentialRow = {
          id: cleanId,
          nama: newUser.namaLengkap,
          wa: cleanWa,
          email: cleanEmail,
          password: effPass,
          jenisKelamin: gender === 'P' ? 'Perempuan' : 'Laki-laki',
          status: 'Aktif',
          role: defaultRole,
          updatedAt: cleanUpd,
          hasDefaultPassword: isPlaceholderPassword(effPass),
        };
        const cIdx = cacheById.get(cleanId);
        if (cIdx !== undefined) cached[cIdx] = cacheEntry;
        else {
          cached.push(cacheEntry);
          cacheById.set(cleanId, cached.length - 1);
        }
        added++;
      }
    }

    this.saveCachedAccounts(cached);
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
    if (cfg.gasEndpointUrl.trim() && cleanedRows.length > 0) {
      const CHUNK_SIZE = 80;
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
    source: 'gas';
    error?: string;
  }> {
    const cfg = this.getConfig();
    if (cfg.gasEndpointUrl.trim()) {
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
        error: res.error || 'Gagal memuat riwayat aktivitas terbaru.',
      };
    }
    return {
      ok: true,
      logs: this.loadLocalSnapshot().activityLogs || [],
      source: 'gas',
    };
  },

  /* ==========================================================================
     LAPORAN KINERJA DAI V2 (Bulan, Amanah, Jadwal, Form, Riwayat, Monitoring)
     ========================================================================== */

  loadCachedKinerjaInit(): KinerjaInitData | null {
    try {
      const raw = localStorage.getItem('sapadai_kinerja_init_v1');
      if (!raw) return null;
      return JSON.parse(raw) as KinerjaInitData;
    } catch {
      return null;
    }
  },

  async getKinerjaInit(): Promise<{ ok: boolean; data?: KinerjaInitData; error?: string }> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, error: 'Layanan laporan belum tersedia saat ini.' };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${cfg.gasEndpointUrl}${sep}action=getKinerjaInit&_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok) {
          const data: KinerjaInitData = {
            bulan: Array.isArray(json.bulan) ? json.bulan : [],
            allBulan: Array.isArray(json.allBulan) ? json.allBulan : [],
            amanah: Array.isArray(json.amanah) ? json.amanah : [],
            config: json.config || {
              nama_tombol_sukses: 'Konfirmasi ke Lajnah Dai',
              link_tombol_sukses: '',
              durasi_redirect: 0,
              rutinAktif: true,
              rutinTanggalMulai: 1,
              rutinJamMulai: '00:00',
              rutinTanggalSelesai: 5,
              rutinJamSelesai: '23:59',
              insidentilAktif: false,
              insidentilJudul: 'Jadwal Insidentil / Susulan',
              insidentilBuka: '',
              insidentilTutup: '',
              insidentilUserIds: [],
              jadwal: [],
              min_uraian_chars: 50,
            },
            registeredDaiWa: Array.isArray(json.registeredDaiWa)
              ? json.registeredDaiWa
                  .filter((item: unknown): item is { wa: string; id: string; nama: string } =>
                    Boolean(item && typeof item === 'object' && 'wa' in (item as Record<string, unknown>))
                  )
                  .map((item: { wa: unknown; id?: unknown; nama?: unknown }) => ({
                    wa: String(item.wa || '').trim(),
                    id: String(item.id || '').trim(),
                    nama: String(item.nama || '').trim(),
                  }))
              : [],
            serverTimeWita: json.serverTimeWita || new Date().toISOString(),
          };
          try {
            localStorage.setItem('sapadai_kinerja_init_v1', JSON.stringify(data));
          } catch {
            // ignore storage quota errors
          }
          return { ok: true, data };
        }
        return { ok: false, error: json?.error || 'Data pengaturan laporan kinerja belum dapat dimuat.' };
      }
      return { ok: false, error: 'Layanan sedang sibuk. Silakan coba beberapa saat lagi.' };
    } catch {
      return { ok: false, error: 'Gagal memuat jadwal dan pengaturan laporan kinerja.' };
    }
  },

  async checkKinerjaBulan(
    daiId: string,
    bulan: string
  ): Promise<{
    ok: boolean;
    found: boolean;
    data: KinerjaReportRecord | null;
    latest_karya: Partial<KinerjaReportRecord> | null;
    latest_karya_bulan?: string;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('checkKinerjaBulan', {
      dai_id: daiId,
      bulan,
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        found: Boolean(res.data.found),
        data: (res.data.data as KinerjaReportRecord | null) || null,
        latest_karya: (res.data.latest_karya as Partial<KinerjaReportRecord> | null) || null,
        latest_karya_bulan: String(res.data.latest_karya_bulan || '').trim(),
      };
    }
    return {
      ok: false,
      found: false,
      data: null,
      latest_karya: null,
      latest_karya_bulan: '',
      error: res.error || 'Gagal mengecek riwayat laporan bulan ini.',
    };
  },

  async saveKinerjaLaporan(payload: KinerjaSavePayload): Promise<{
    ok: boolean;
    id_laporan?: string;
    upload_persetujuan?: string;
    record?: KinerjaReportRecord;
    message?: string;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('saveKinerjaLaporan', payload);
    if (res.ok && res.data) {
      return {
        ok: true,
        id_laporan: String(res.data.id_laporan || ''),
        upload_persetujuan: String(res.data.upload_persetujuan || payload.existing_file_urls || ''),
        record: res.data.record as KinerjaReportRecord | undefined,
        message: String(res.data.message || `Laporan bulan ${payload.bulan_laporan} berhasil dikirim.`),
      };
    }
    return {
      ok: false,
      error: res.error || 'Laporan kinerja belum berhasil disimpan. Silakan coba kembali.',
    };
  },

  async listKinerjaReports(
    bulan?: string
  ): Promise<{ ok: boolean; reports: KinerjaReportRecord[]; error?: string }> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, reports: [], error: 'Layanan pelaporan belum aktif.' };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const bParam = bulan ? `&bulan=${encodeURIComponent(bulan)}` : '';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=listKinerjaReports${bParam}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.reports)) {
          return { ok: true, reports: json.reports as KinerjaReportRecord[] };
        }
        return { ok: false, reports: [], error: json?.error || 'Daftar laporan belum dapat dibaca.' };
      }
      return { ok: false, reports: [], error: `Koneksi bermasalah (${res.status})` };
    } catch {
      return { ok: false, reports: [], error: 'Gagal memuat daftar laporan kinerja. Periksa koneksi internet Anda.' };
    }
  },

  async saveKinerjaConfig(payload: {
    scopeGender?: 'L' | 'P' | 'ALL';
    actorId?: string;
    actorName?: string;
    allBulan?: KinerjaMonthItem[];
    amanah?: string[];
    insidentilUserIds?: string[];
    config?: KinerjaConfig;
  }): Promise<{ ok: boolean; data?: KinerjaInitData; error?: string }> {
    const res = await this.postToGasIfEnabled('saveKinerjaConfig', payload);
    if (res.ok && res.data) {
      const data: KinerjaInitData = {
        bulan: Array.isArray(res.data.bulan) ? (res.data.bulan as string[]) : [],
        allBulan: Array.isArray(res.data.allBulan) ? (res.data.allBulan as KinerjaMonthItem[]) : [],
        amanah: Array.isArray(res.data.amanah) ? (res.data.amanah as string[]) : [],
        config: (res.data.config as KinerjaConfig) || {
          nama_tombol_sukses: 'Konfirmasi ke Lajnah Dai',
          link_tombol_sukses: '',
          durasi_redirect: 0,
          rutinAktif: true,
          rutinTanggalMulai: 1,
          rutinJamMulai: '00:00',
          rutinTanggalSelesai: 5,
          rutinJamSelesai: '23:59',
          insidentilAktif: false,
          insidentilJudul: 'Jadwal Insidentil / Susulan',
          insidentilBuka: '',
          insidentilTutup: '',
          insidentilUserIds: [],
          jadwal: [],
          min_uraian_chars: 50,
        },
        serverTimeWita: String(res.data.serverTimeWita || new Date().toISOString()),
      };
      try {
        localStorage.setItem('sapadai_kinerja_init_v1', JSON.stringify(data));
      } catch {
        // ignore
      }
      return { ok: true, data };
    }
    return { ok: false, error: res.error || 'Gagal menyimpan pengaturan Laporan Kinerja.' };
  },

  getCachedKinerjaScoringConfig(): KinerjaScoringConfig {
    try {
      const raw = localStorage.getItem('sapadai_kinerja_scoring_config_v1');
      if (raw) {
        return normalizeKinerjaScoringConfig(JSON.parse(raw));
      }
    } catch {
      // ignore
    }
    return normalizeKinerjaScoringConfig(null);
  },

  async getKinerjaScoringConfig(): Promise<{
    ok: boolean;
    config: KinerjaScoringConfig;
    backendNeedsRedeploy?: boolean;
    savedToSheet?: string;
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cached = this.getCachedKinerjaScoringConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, config: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getKinerjaScoringConfig&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.config) {
          const rawServerTariff = json.config.kafalahTariff as Record<string, unknown> | undefined;
          const serverHasTariff = Boolean(rawServerTariff && typeof rawServerTariff === 'object');
          const serverHasRincianFlag = Boolean(
            serverHasTariff && typeof rawServerTariff?.showRincianKafalahToDai === 'boolean'
          );
          const serverSchemaVersion = Number(json.tariffSchemaVersion || 0);
          const serverSavedToSheet =
            typeof json.savedToSheet === 'string' && json.savedToSheet.trim()
              ? json.savedToSheet.trim()
              : undefined;
          const serverSupportsFullTariff =
            serverSchemaVersion >= 2 || (serverHasTariff && serverHasRincianFlag);

          let localOverride: Partial<KinerjaScoringConfig['kafalahTariff']> | null = null;
          try {
            const rawOv = localStorage.getItem('sapadai_kafalah_tariff_override_v1');
            if (rawOv) localOverride = JSON.parse(rawOv);
          } catch {
            // ignore
          }

          let normalized = normalizeKinerjaScoringConfig(json.config);
          if (serverSupportsFullTariff) {
            // Server sudah versi terbaru — bersihkan override lokal agar data di Sheet 17_Pengaturan_Sistem jadi sumber utama
            try {
              localStorage.removeItem('sapadai_kafalah_tariff_override_v1');
            } catch {
              // ignore
            }
          } else {
            // Server belum menyimpan field terbaru — pertahankan nilai lokal agar tidak ter-reset
            const fallbackTariff = localOverride || cached.kafalahTariff;
            normalized = normalizeKinerjaScoringConfig({
              ...normalized,
              kafalahTariff: {
                ...normalized.kafalahTariff,
                ...(serverHasTariff ? {} : fallbackTariff),
                showRincianKafalahToDai: serverHasRincianFlag
                  ? normalized.kafalahTariff.showRincianKafalahToDai
                  : Boolean(fallbackTariff.showRincianKafalahToDai),
                tunjanganAmanah:
                  serverHasTariff && Object.keys(normalized.kafalahTariff.tunjanganAmanah || {}).length > 0
                    ? normalized.kafalahTariff.tunjanganAmanah
                    : fallbackTariff.tunjanganAmanah || {},
                tunjanganWilayah:
                  serverHasTariff && Object.keys(normalized.kafalahTariff.tunjanganWilayah || {}).length > 0
                    ? normalized.kafalahTariff.tunjanganWilayah
                    : fallbackTariff.tunjanganWilayah || {},
              },
            });
          }

          try {
            localStorage.setItem('sapadai_kinerja_scoring_config_v1', JSON.stringify(normalized));
          } catch {
            // ignore
          }
          return {
            ok: true,
            config: normalized,
            backendNeedsRedeploy: !serverSupportsFullTariff,
            savedToSheet: serverSavedToSheet,
          };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, config: cached, error: 'Menggunakan pengaturan bobot tersimpan lokal.' };
  },

  async saveKinerjaScoringConfig(
    config: KinerjaScoringConfig,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    config: KinerjaScoringConfig;
    backendNeedsRedeploy?: boolean;
    savedToSheet?: string;
    error?: string;
  }> {
    const normalizedLocal = normalizeKinerjaScoringConfig(config);
    try {
      localStorage.setItem('sapadai_kinerja_scoring_config_v1', JSON.stringify(normalizedLocal));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveKinerjaScoringConfig', {
      config: normalizedLocal,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      const serverCfg = res.data.config as Partial<KinerjaScoringConfig>;
      const rawServerTariff = serverCfg.kafalahTariff as Record<string, unknown> | undefined;
      const serverHasTariff = Boolean(rawServerTariff && typeof rawServerTariff === 'object');
      const serverHasRincianFlag = Boolean(
        serverHasTariff && typeof rawServerTariff?.showRincianKafalahToDai === 'boolean'
      );
      const normalizedServer = normalizeKinerjaScoringConfig(serverCfg);
      const localAmanahCount = Object.keys(normalizedLocal.kafalahTariff.tunjanganAmanah || {}).length;
      const localWilayahCount = Object.keys(normalizedLocal.kafalahTariff.tunjanganWilayah || {}).length;
      const serverAmanahCount = Object.keys(normalizedServer.kafalahTariff.tunjanganAmanah || {}).length;
      const serverWilayahCount = Object.keys(normalizedServer.kafalahTariff.tunjanganWilayah || {}).length;
      const tariffMapsPreserved =
        (localAmanahCount === 0 || serverAmanahCount > 0) &&
        (localWilayahCount === 0 || serverWilayahCount > 0);
      const serverSavedToSheet =
        typeof res.data.savedToSheet === 'string' && res.data.savedToSheet.trim()
          ? res.data.savedToSheet.trim()
          : undefined;

      if (serverHasTariff && serverHasRincianFlag && tariffMapsPreserved) {
        try {
          localStorage.removeItem('sapadai_kafalah_tariff_override_v1');
          localStorage.setItem('sapadai_kinerja_scoring_config_v1', JSON.stringify(normalizedServer));
        } catch {
          // ignore
        }
        return {
          ok: true,
          config: normalizedServer,
          backendNeedsRedeploy: false,
          savedToSheet: serverSavedToSheet,
        };
      }

      // Server masih versi lama yang belum menyimpan showRincianKafalahToDai / Tunjangan Amanah & Wilayah:
      // Jangan timpa perubahan yang baru saja dipilih pengguna!
      const mergedPreserved = normalizeKinerjaScoringConfig({
        ...serverCfg,
        kafalahTariff: normalizedLocal.kafalahTariff,
      });
      try {
        localStorage.setItem(
          'sapadai_kafalah_tariff_override_v1',
          JSON.stringify(normalizedLocal.kafalahTariff)
        );
        localStorage.setItem('sapadai_kinerja_scoring_config_v1', JSON.stringify(mergedPreserved));
      } catch {
        // ignore
      }
      return {
        ok: true,
        config: mergedPreserved,
        backendNeedsRedeploy: true,
      };
    }
    return {
      ok: false,
      config: normalizedLocal,
      error: res.error || 'Tersimpan lokal, namun gagal menyinkronkan ke layanan pusat.',
    };
  },

  getCachedDriveFolders(): DriveFolderEntry[] {
    try {
      const raw = localStorage.getItem('sapadai_drive_folders_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed as DriveFolderEntry[];
      }
    } catch {
      // ignore
    }
    return DEFAULT_DRIVE_FOLDERS;
  },

  async getDriveFolders(): Promise<{ ok: boolean; folders: DriveFolderEntry[]; error?: string }> {
    const cfg = this.getConfig();
    const cached = this.getCachedDriveFolders();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, folders: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(`${cfg.gasEndpointUrl}${sep}action=getDriveFolders&_t=${Date.now()}`, {
        cache: 'no-store',
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.folders)) {
          const list = json.folders as DriveFolderEntry[];
          try {
            localStorage.setItem('sapadai_drive_folders_v1', JSON.stringify(list));
          } catch {
            // ignore
          }
          return { ok: true, folders: list };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, folders: cached, error: 'Menggunakan daftar folder tersimpan lokal.' };
  },

  async saveDriveFolders(
    folders: DriveFolderEntry[],
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; folders: DriveFolderEntry[]; error?: string }> {
    try {
      localStorage.setItem('sapadai_drive_folders_v1', JSON.stringify(folders));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveDriveFolders', {
      folders,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.folders)) {
      const list = res.data.folders as DriveFolderEntry[];
      try {
        localStorage.setItem('sapadai_drive_folders_v1', JSON.stringify(list));
      } catch {
        // ignore
      }
      return { ok: true, folders: list };
    }
    return {
      ok: false,
      folders,
      error: res.error || 'Perubahan belum berhasil disimpan penuh. Silakan coba lagi.',
    };
  },

  /* ==========================================================================
     VERIFIKASI LAPORAN KINERJA & PEMBAGIAN VERIFIKATOR
     ========================================================================== */

  loadCachedKinerjaVerifikasi(): KinerjaVerifikasiRecord[] {
    try {
      const raw = localStorage.getItem('sapadai_kinerja_verifikasi_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as KinerjaVerifikasiRecord[]) : [];
    } catch {
      return [];
    }
  },

  async listKinerjaVerifikasi(
    bulan?: string
  ): Promise<{ ok: boolean; records: KinerjaVerifikasiRecord[]; error?: string }> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, records: this.loadCachedKinerjaVerifikasi() };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const bParam = bulan ? `&bulan=${encodeURIComponent(bulan)}` : '';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=listKinerjaVerifikasi${bParam}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.records)) {
          const list = json.records as KinerjaVerifikasiRecord[];
          if (!bulan) {
            try {
              localStorage.setItem('sapadai_kinerja_verifikasi_v1', JSON.stringify(list));
            } catch {
              // ignore quota
            }
          }
          return { ok: true, records: list };
        }
        return {
          ok: false,
          records: this.loadCachedKinerjaVerifikasi(),
          error: json?.error || 'Riwayat verifikasi belum dapat dimuat.',
        };
      }
      return {
        ok: false,
        records: this.loadCachedKinerjaVerifikasi(),
        error: `Koneksi bermasalah (${res.status})`,
      };
    } catch {
      return {
        ok: false,
        records: this.loadCachedKinerjaVerifikasi(),
        error: 'Gagal memuat riwayat verifikasi laporan.',
      };
    }
  },

  async saveKinerjaVerifikasi(payload: {
    id_verifikator: string;
    nama_verifikator: string;
    actor_role?: string;
    bulan_laporan: string;
    id_dai: string;
    nama_dai?: string;
    id_laporan: string;
    status: 'Diterima' | 'Ditolak';
    catatan: string;
  }): Promise<{ ok: boolean; record?: KinerjaVerifikasiRecord; error?: string }> {
    const res = await this.postToGasIfEnabled('saveKinerjaVerifikasi', payload);
    if (res.ok && res.data && res.data.record) {
      const rec = res.data.record as KinerjaVerifikasiRecord;
      try {
        const prev = this.loadCachedKinerjaVerifikasi();
        localStorage.setItem('sapadai_kinerja_verifikasi_v1', JSON.stringify([...prev, rec]));
      } catch {
        // ignore
      }
      return { ok: true, record: rec };
    }
    return {
      ok: false,
      error: res.error || 'Gagal menyimpan hasil verifikasi laporan.',
    };
  },

  loadCachedVerifikatorAssignments(): VerifikatorAssignment[] {
    try {
      const raw = localStorage.getItem('sapadai_verifikator_assignments_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as VerifikatorAssignment[]) : [];
    } catch {
      return [];
    }
  },

  async getVerifikatorAssignments(): Promise<{
    ok: boolean;
    assignments: VerifikatorAssignment[];
    error?: string;
  }> {
    const cfg = this.getConfig();
    const cached = this.loadCachedVerifikatorAssignments();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, assignments: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getVerifikatorAssignments&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.assignments)) {
          const list = json.assignments as VerifikatorAssignment[];
          try {
            localStorage.setItem('sapadai_verifikator_assignments_v1', JSON.stringify(list));
          } catch {
            // ignore
          }
          return { ok: true, assignments: list };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, assignments: cached };
  },

  async saveVerifikatorAssignments(
    assignments: VerifikatorAssignment[],
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; assignments: VerifikatorAssignment[]; error?: string }> {
    try {
      localStorage.setItem('sapadai_verifikator_assignments_v1', JSON.stringify(assignments));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveVerifikatorAssignments', {
      assignments,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.assignments)) {
      const list = res.data.assignments as VerifikatorAssignment[];
      try {
        localStorage.setItem('sapadai_verifikator_assignments_v1', JSON.stringify(list));
      } catch {
        // ignore
      }
      return { ok: true, assignments: list };
    }
    return {
      ok: false,
      assignments,
      error: res.error || 'Pembagian verifikator belum berhasil disimpan. Coba simpan ulang.',
    };
  },

  loadCachedAdmins(): AdminAccount[] {
    return loadCachedAdminsSafe();
  },

  async listAdmins(): Promise<{ ok: boolean; admins: AdminAccount[]; error?: string }> {
    const cfg = this.getConfig();
    const cached = loadCachedAdminsSafe();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, admins: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=listAdmins&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.admins)) {
          const list = json.admins as AdminAccount[];
          try {
            localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(list));
          } catch {
            // ignore
          }
          return { ok: true, admins: list };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, admins: cached };
  },

  async saveAdmin(
    payload: Omit<AdminAccount, 'id' | 'role'> & { id?: string },
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; admin?: AdminAccount; admins: AdminAccount[]; error?: string }> {
    const res = await this.postToGasIfEnabled('saveAdmin', {
      ...payload,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data) {
      const list = Array.isArray(res.data.admins)
        ? (res.data.admins as AdminAccount[])
        : loadCachedAdminsSafe();
      try {
        localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(list));
      } catch {
        // ignore
      }
      const snap = this.loadLocalSnapshot();
      const nextSnap: SapadaiStateSnapshot = { ...snap, admins: list };
      this.saveLocalSnapshot(nextSnap);
      return {
        ok: true,
        admin: res.data.admin as AdminAccount | undefined,
        admins: list,
      };
    }
    return {
      ok: false,
      admins: loadCachedAdminsSafe(),
      error: res.error || 'Gagal menyimpan data Admin.',
    };
  },

  async deleteAdmin(
    id: string,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; admins: AdminAccount[]; error?: string }> {
    const res = await this.postToGasIfEnabled('deleteAdmin', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data) {
      const list = Array.isArray(res.data.admins)
        ? (res.data.admins as AdminAccount[])
        : loadCachedAdminsSafe().filter((a) => a.id !== id);
      try {
        localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(list));
      } catch {
        // ignore
      }
      const snap = this.loadLocalSnapshot();
      const nextSnap: SapadaiStateSnapshot = { ...snap, admins: list };
      this.saveLocalSnapshot(nextSnap);
      return { ok: true, admins: list };
    }
    return {
      ok: false,
      admins: loadCachedAdminsSafe(),
      error: res.error || 'Gagal menghapus data Admin.',
    };
  },

  /* ==========================================================================
     MANAJEMEN KELOMPOK DAI / PJ DAI (Sheet 18_Kelompok_Dai)
     ========================================================================== */

  getCachedKelompokDai(): KelompokDai[] {
    try {
      const raw = localStorage.getItem('sapadai_kelompok_dai_cache_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        if (Array.isArray(parsed)) {
          return parsed.map((item) => normalizeKelompokDai(item));
        }
      }
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    return Array.isArray(snap.kelompokDai)
      ? snap.kelompokDai.map((item) => normalizeKelompokDai(item as unknown as Record<string, unknown>))
      : [];
  },

  async listKelompokDai(): Promise<{ ok: boolean; items: KelompokDai[]; error?: string }> {
    const cfg = this.getConfig();
    const cached = this.getCachedKelompokDai();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, items: cached };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=listKelompokDai&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && Array.isArray(json.items)) {
          const items = json.items.map((x: Record<string, unknown>) => normalizeKelompokDai(x));
          try {
            localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(items));
          } catch {
            // ignore
          }
          const snap = this.loadLocalSnapshot();
          this.saveLocalSnapshot({ ...snap, kelompokDai: items });
          return { ok: true, items };
        }
      }
    } catch {
      // fallback to cache
    }
    return { ok: false, items: cached };
  },

  async saveKelompokDai(
    kelompok: Partial<KelompokDai> & { namaKelompok: string; pjNama: string; memberIds: string[] },
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; item?: KelompokDai; items: KelompokDai[]; error?: string }> {
    const localList = [...this.getCachedKelompokDai()];
    const cleanInput = normalizeKelompokDai(kelompok as unknown as Record<string, unknown>);
    const tempId =
      cleanInput.id || `KLP-${String(localList.length + 1).padStart(3, '0')}`;
    const optimistic: KelompokDai = {
      ...cleanInput,
      id: tempId,
      updatedAt: new Date().toISOString().slice(0, 19).replace('T', ' '),
      updatedBy: actor?.actorName || 'Super Admin',
    };

    const res = await this.postToGasIfEnabled('saveKelompokDai', {
      kelompok: {
        ...cleanInput,
        id: cleanInput.id || '',
      },
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });

    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const items = res.data.items.map((x: Record<string, unknown>) => normalizeKelompokDai(x));
      try {
        localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(items));
      } catch {
        // ignore
      }
      const snap = this.loadLocalSnapshot();
      this.saveLocalSnapshot({ ...snap, kelompokDai: items });
      return {
        ok: true,
        item: res.data.item
          ? normalizeKelompokDai(res.data.item as Record<string, unknown>)
          : optimistic,
        items,
      };
    }

    // Jika endpoint GAS aktif namun gagal menyimpan, JANGAN buat data bayangan di cache lokal
    const hasGas = Boolean(this.getConfig().gasEndpointUrl.trim());
    if (hasGas) {
      return {
        ok: false,
        items: localList,
        error:
          res.error ||
          'Gagal menyimpan Kelompok Dai. Silakan coba beberapa saat lagi.',
      };
    }

    const existingIdx = localList.findIndex((x) => x.id === optimistic.id);
    if (existingIdx >= 0) localList[existingIdx] = optimistic;
    else localList.push(optimistic);
    try {
      localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }
    return {
      ok: true,
      item: optimistic,
      items: localList,
    };
  },

  async deleteKelompokDai(
    id: string,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; items: KelompokDai[]; error?: string }> {
    const res = await this.postToGasIfEnabled('deleteKelompokDai', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      const items = res.data.items.map((x: Record<string, unknown>) => normalizeKelompokDai(x));
      try {
        localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(items));
      } catch {
        // ignore
      }
      const snap = this.loadLocalSnapshot();
      this.saveLocalSnapshot({ ...snap, kelompokDai: items });
      return { ok: true, items };
    }
    // Bersihkan dari cache lokal bila data memang sudah tidak ada di server/sheet
    const localList = this.getCachedKelompokDai().filter((x) => x.id !== id);
    try {
      localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    this.saveLocalSnapshot({ ...snap, kelompokDai: localList });

    const errMsg = String(res.error || '');
    const isAlreadyMissing =
      !this.getConfig().gasEndpointUrl.trim() ||
      /tidak ditemukan/i.test(errMsg);
    if (isAlreadyMissing) {
      return { ok: true, items: localList };
    }
    return {
      ok: false,
      items: localList,
      error: res.error || 'Gagal menghapus Kelompok Dai di server.',
    };
  },

  /* ==========================================================================
     WHATSAPP HUB (WAPISENDER LIVE PROXY & AUDIT GRUP 19_WA_Grup_Aturan)
     ========================================================================== */

  async waGetStatus(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<WaDeviceStatusResponse> {
    const res = await this.postToGasIfEnabled('waGetStatus', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        connected: Boolean(res.data.connected),
        status: String(res.data.status || (res.data.connected ? 'connected' : 'disconnected')),
        phone: String(res.data.phone || ''),
        pushName: String(res.data.pushName || ''),
        platform: String(res.data.platform || ''),
        battery: res.data.battery !== undefined && res.data.battery !== null ? Number(res.data.battery) : null,
        groupCount: res.data.groupCount !== undefined && res.data.groupCount !== null ? Number(res.data.groupCount) : undefined,
        availableDevices: Array.isArray(res.data.availableDevices)
          ? (res.data.availableDevices as WaDeviceListItem[])
          : undefined,
        qrCode: String(res.data.qrCode || ''),
        pairingCode: String(res.data.pairingCode || ''),
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
        timestamp: String(res.data.timestamp || ''),
      };
    }
    return {
      ok: false,
      connected: false,
      status: 'error',
      error: res.error || 'Gagal terhubung ke server untuk memeriksa status WhatsApp.',
    };
  },

  async waGetQr(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<WaQrResponse> {
    const res = await this.postToGasIfEnabled('waGetQr', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        connected: Boolean(res.data.connected),
        status: String(res.data.status || ''),
        qrImage: String(res.data.qrImage || ''),
        qrString: String(res.data.qrString || ''),
        expiresInSec:
          res.data.expiresInSec !== undefined && res.data.expiresInSec !== null
            ? Number(res.data.expiresInSec)
            : undefined,
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
        timestamp: String(res.data.timestamp || ''),
      };
    }
    return { ok: false, error: res.error || 'Gagal mengambil QR Code dari Wapisender.' };
  },

  async waRequestPairingCode(
    phone: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaPairingCodeResponse> {
    const res = await this.postToGasIfEnabled('waRequestPairingCode', {
      phone: normalizeWhatsApp(phone),
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        phone: String(res.data.phone || normalizeWhatsApp(phone)),
        pairingCode: String(res.data.pairingCode || ''),
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
        timestamp: String(res.data.timestamp || ''),
      };
    }
    return { ok: false, error: res.error || 'Gagal meminta kode Pairing / Passkey.' };
  },

  async waDeviceAction(
    command: 'reconnect' | 'logout',
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; message?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waDeviceAction', {
      command,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, error: res.error || `Gagal menjalankan perintah ${command}.` };
  },

  async waUploadAttachment(params: {
    fileName: string;
    mimeType: string;
    base64: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    fileId?: string;
    url?: string;
    fileName?: string;
    mimeType?: string;
    mediaType?: 'image' | 'document' | 'video' | 'audio';
    sizeBytes?: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waUploadAttachment', {
      fileName: params.fileName,
      mimeType: params.mimeType,
      base64: params.base64,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        fileId: String(res.data.fileId || ''),
        url: String(res.data.url || ''),
        fileName: String(res.data.fileName || params.fileName),
        mimeType: String(res.data.mimeType || params.mimeType),
        mediaType: (res.data.mediaType as 'image' | 'document' | 'video' | 'audio') || 'document',
        sizeBytes: Number(res.data.sizeBytes || 0),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, error: res.error || 'Gagal mengunggah file lampiran WhatsApp.' };
  },

  async waSendMessage(params: {
    to?: string;
    group?: string;
    targetName?: string;
    message: string;
    mediaUrl?: string;
    mediaType?: 'image' | 'document' | 'video' | 'audio';
    mediaFilename?: string;
    mediaMimeType?: string;
    simulateTyping?: boolean;
    isPriority?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; target?: string; messageId?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waSendMessage', {
      to: params.to ? normalizeWhatsApp(params.to) : '',
      group: params.group || '',
      targetName: params.targetName || '',
      message: params.message,
      mediaUrl: params.mediaUrl || '',
      mediaType: params.mediaType || '',
      mediaFilename: params.mediaFilename || '',
      mediaMimeType: params.mediaMimeType || '',
      simulateTyping: Boolean(params.simulateTyping),
      isPriority: params.isPriority !== false,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        target: String(res.data.target || params.group || params.to || ''),
        messageId: String(res.data.messageId || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, error: res.error || 'Gagal mengirim pesan WhatsApp.' };
  },

  async waSaveWebhookSecret(params: {
    webhookSecret?: string;
    clearSecret?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; gatewayMeta?: WaGatewayMeta; error?: string }> {
    const res = await this.postToGasIfEnabled('waSaveWebhookSecret', {
      webhookSecret: params.webhookSecret || '',
      clearSecret: Boolean(params.clearSecret),
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
      };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyimpan Webhook Secret.'),
    };
  },

  async waGetLiveChats(params?: {
    limit?: number;
    chatJid?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    messages: WaChatLogMessage[];
    totalLogged: number;
    gatewayMeta?: WaGatewayMeta;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waGetLiveChats', {
      limit: params?.limit || 800,
      chatJid: params?.chatJid || '',
      actorId: params?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params?.actorName || 'Super Admin',
      actorRole: params?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        messages: Array.isArray(res.data.messages)
          ? (res.data.messages as WaChatLogMessage[])
          : [],
        totalLogged: Number(res.data.totalLogged || 0),
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
      };
    }
    return {
      ok: false,
      messages: [],
      totalLogged: 0,
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat riwayat Live Chat WA.'),
    };
  },

  async waGetGroupActivityStats(params?: {
    groupJid?: string;
    startMs?: number;
    endMs?: number;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    groups: WaGroupActivityGroupStat[];
    gatewayMeta?: WaGatewayMeta;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waGetGroupActivityStats', {
      groupJid: params?.groupJid || '',
      startMs: params?.startMs || 0,
      endMs: params?.endMs || 0,
      actorId: params?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params?.actorName || 'Super Admin',
      actorRole: params?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        groups: Array.isArray(res.data.groups)
          ? (res.data.groups as WaGroupActivityGroupStat[])
          : [],
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
      };
    }
    return {
      ok: false,
      groups: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat analitik keaktifan grup WA.'),
    };
  },

  async waListGroups(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; groups: WaLiveGroupItem[]; error?: string }> {
    const res = await this.postToGasIfEnabled('waListGroups', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.groups)) {
      return { ok: true, groups: res.data.groups as WaLiveGroupItem[] };
    }
    return {
      ok: false,
      groups: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat daftar grup WhatsApp.'),
    };
  },

  async waGetGroupDetail(
    groupJid: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; group?: WaLiveGroupItem; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetGroupDetail', {
      groupJid: groupJid.trim(),
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.group) {
      return { ok: true, group: res.data.group as WaLiveGroupItem };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat detail peserta grup.'),
    };
  },

  async waGetGroupInviteLink(
    groupJid: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; inviteLink?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetGroupInviteLink', {
      groupJid: groupJid.trim(),
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.inviteLink) {
      return { ok: true, inviteLink: String(res.data.inviteLink) };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal mengambil link undangan grup.'),
    };
  },

  async waCreateGroup(params: {
    name: string;
    description?: string;
    participants: string[];
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; group?: WaLiveGroupItem; error?: string }> {
    const res = await this.postToGasIfEnabled('waCreateGroup', {
      name: params.name.trim(),
      description: (params.description || '').trim(),
      participants: params.participants.map((p) => normalizeWhatsApp(p)).filter(Boolean),
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.group) {
      return { ok: true, group: res.data.group as WaLiveGroupItem };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal membuat grup WhatsApp baru.'),
    };
  },

  async waGroupParticipantsAction(params: {
    groupJid: string;
    participantAction: 'add' | 'remove' | 'promote' | 'demote';
    participants: string[];
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    results?: Record<string, WaParticipantActionResult>;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waGroupParticipantsAction', {
      groupJid: params.groupJid.trim(),
      participantAction: params.participantAction,
      participants: params.participants.map((p) => normalizeWhatsApp(p)).filter(Boolean),
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        results: (res.data.results || {}) as Record<string, WaParticipantActionResult>,
      };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal memproses peserta grup.'),
    };
  },

  getCachedWaAuditConfig(): { groupRules: WaGroupAuditRule[]; specialContacts: WaSpecialContact[] } {
    try {
      const raw = localStorage.getItem('sapadai_wa_audit_config_v1');
      if (raw) {
        const parsed = JSON.parse(raw);
        return {
          groupRules: Array.isArray(parsed.groupRules) ? (parsed.groupRules as WaGroupAuditRule[]) : [],
          specialContacts: Array.isArray(parsed.specialContacts)
            ? (parsed.specialContacts as WaSpecialContact[])
            : [],
        };
      }
    } catch {
      // ignore
    }
    return { groupRules: [], specialContacts: [] };
  },

  async getWaAuditConfig(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<WaAuditConfigResponse> {
    const cached = this.getCachedWaAuditConfig();
    const res = await this.postToGasIfEnabled('getWaAuditConfig', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const groupRules = Array.isArray(res.data.groupRules)
        ? (res.data.groupRules as WaGroupAuditRule[])
        : [];
      const specialContacts = Array.isArray(res.data.specialContacts)
        ? (res.data.specialContacts as WaSpecialContact[])
        : [];
      try {
        localStorage.setItem(
          'sapadai_wa_audit_config_v1',
          JSON.stringify({ groupRules, specialContacts })
        );
      } catch {
        // ignore
      }
      return { ok: true, groupRules, specialContacts, timestamp: String(res.data.timestamp || '') };
    }
    return {
      ok: false,
      groupRules: cached.groupRules,
      specialContacts: cached.specialContacts,
      error: res.error,
    };
  },

  async saveWaGroupRule(
    rule: Omit<WaGroupAuditRule, 'id'> & { id?: string },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const res = await this.postToGasIfEnabled('saveWaGroupRule', {
      rule,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const groupRules = Array.isArray(res.data.groupRules)
        ? (res.data.groupRules as WaGroupAuditRule[])
        : [];
      const specialContacts = Array.isArray(res.data.specialContacts)
        ? (res.data.specialContacts as WaSpecialContact[])
        : [];
      try {
        localStorage.setItem(
          'sapadai_wa_audit_config_v1',
          JSON.stringify({ groupRules, specialContacts })
        );
      } catch {
        // ignore
      }
      return { ok: true, groupRules, specialContacts };
    }
    const cached = this.getCachedWaAuditConfig();
    return {
      ok: false,
      groupRules: cached.groupRules,
      specialContacts: cached.specialContacts,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyimpan aturan grup WA.'),
    };
  },

  async deleteWaGroupRule(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const res = await this.postToGasIfEnabled('deleteWaGroupRule', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const groupRules = Array.isArray(res.data.groupRules)
        ? (res.data.groupRules as WaGroupAuditRule[])
        : [];
      const specialContacts = Array.isArray(res.data.specialContacts)
        ? (res.data.specialContacts as WaSpecialContact[])
        : [];
      try {
        localStorage.setItem(
          'sapadai_wa_audit_config_v1',
          JSON.stringify({ groupRules, specialContacts })
        );
      } catch {
        // ignore
      }
      return { ok: true, groupRules, specialContacts };
    }
    const cached = this.getCachedWaAuditConfig();
    return {
      ok: false,
      groupRules: cached.groupRules,
      specialContacts: cached.specialContacts,
      error: String((res.data && res.data.error) || res.error || 'Gagal menghapus aturan grup WA.'),
    };
  },

  async saveWaSpecialContact(
    contact: Omit<WaSpecialContact, 'id'> & { id?: string },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const res = await this.postToGasIfEnabled('saveWaSpecialContact', {
      contact: { ...contact, wa: normalizeWhatsApp(contact.wa) },
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const groupRules = Array.isArray(res.data.groupRules)
        ? (res.data.groupRules as WaGroupAuditRule[])
        : [];
      const specialContacts = Array.isArray(res.data.specialContacts)
        ? (res.data.specialContacts as WaSpecialContact[])
        : [];
      try {
        localStorage.setItem(
          'sapadai_wa_audit_config_v1',
          JSON.stringify({ groupRules, specialContacts })
        );
      } catch {
        // ignore
      }
      return { ok: true, groupRules, specialContacts };
    }
    const cached = this.getCachedWaAuditConfig();
    return {
      ok: false,
      groupRules: cached.groupRules,
      specialContacts: cached.specialContacts,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyimpan kontak khusus WA.'),
    };
  },

  async deleteWaSpecialContact(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const res = await this.postToGasIfEnabled('deleteWaSpecialContact', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const groupRules = Array.isArray(res.data.groupRules)
        ? (res.data.groupRules as WaGroupAuditRule[])
        : [];
      const specialContacts = Array.isArray(res.data.specialContacts)
        ? (res.data.specialContacts as WaSpecialContact[])
        : [];
      try {
        localStorage.setItem(
          'sapadai_wa_audit_config_v1',
          JSON.stringify({ groupRules, specialContacts })
        );
      } catch {
        // ignore
      }
      return { ok: true, groupRules, specialContacts };
    }
    const cached = this.getCachedWaAuditConfig();
    return {
      ok: false,
      groupRules: cached.groupRules,
      specialContacts: cached.specialContacts,
      error: String((res.data && res.data.error) || res.error || 'Gagal menghapus kontak khusus WA.'),
    };
  },

  /* ==========================================================================
     WHATSAPP AUTO-NOTIFICATIONS, ANTREAN LATAR BELAKANG & REMINDER KINERJA
     ========================================================================== */

  getCachedWaNotifConfig(): WaNotifAutomationConfig | null {
    try {
      const raw = localStorage.getItem('sapadai_wa_notif_config_v1');
      if (raw) {
        return JSON.parse(raw) as WaNotifAutomationConfig;
      }
    } catch {
      // ignore
    }
    return null;
  },

  saveCachedWaNotifConfig(config: WaNotifAutomationConfig): void {
    try {
      localStorage.setItem('sapadai_wa_notif_config_v1', JSON.stringify(config));
    } catch {
      // ignore
    }
  },

  async getWaNotifConfig(
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    config?: WaNotifAutomationConfig;
    triggers?: { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers: number };
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('getWaNotifConfig', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      const config = res.data.config as WaNotifAutomationConfig;
      this.saveCachedWaNotifConfig(config);
      return {
        ok: true,
        config,
        triggers: res.data.triggers as
          | { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers: number }
          | undefined,
      };
    }
    return {
      ok: false,
      config: this.getCachedWaNotifConfig() || undefined,
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat konfigurasi notifikasi WA.'),
    };
  },

  async saveWaNotifConfig(
    config: WaNotifAutomationConfig,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    config?: WaNotifAutomationConfig;
    triggers?: { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers: number };
    error?: string;
  }> {
    this.saveCachedWaNotifConfig(config);
    const res = await this.postToGasIfEnabled('saveWaNotifConfig', {
      config,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      const saved = res.data.config as WaNotifAutomationConfig;
      this.saveCachedWaNotifConfig(saved);
      return {
        ok: true,
        config: saved,
        triggers: res.data.triggers as
          | { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers: number }
          | undefined,
      };
    }
    return {
      ok: false,
      config,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyimpan konfigurasi notifikasi WA ke server.'),
    };
  },

  async getWaNotifQueue(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    limit = 100
  ): Promise<{
    ok: boolean;
    items: WaNotifQueueItem[];
    counts: { queued: number; sent: number; failed: number; cancelled: number };
    serverNowMs: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('getWaNotifQueue', {
      limit,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const items = Array.isArray(res.data.items) ? (res.data.items as WaNotifQueueItem[]) : [];
      const counts = items.reduce(
        (acc, it) => {
          const st = String(it.status || '').toUpperCase();
          if (st === 'QUEUED') acc.queued++;
          else if (st === 'SENT') acc.sent++;
          else if (st === 'FAILED') acc.failed++;
          else if (st === 'CANCELED') acc.cancelled++;
          return acc;
        },
        { queued: 0, sent: 0, failed: 0, cancelled: 0 }
      );
      return {
        ok: true,
        items,
        counts,
        serverNowMs: Number(res.data.serverNowMs || Date.now()),
      };
    }
    return {
      ok: false,
      items: [],
      counts: { queued: 0, sent: 0, failed: 0, cancelled: 0 },
      serverNowMs: Date.now(),
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat antrean notifikasi WA.'),
    };
  },

  async processWaNotifQueueNow(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    forceNow = false
  ): Promise<{
    ok: boolean;
    processed: number;
    sent: number;
    failed: number;
    remaining: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('processWaNotifQueueNow', {
      forceNow,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        processed: Number(res.data.processed || 0),
        sent: Number(res.data.sent || 0),
        failed: Number(res.data.failed || 0),
        remaining: Number(res.data.remaining || 0),
      };
    }
    return {
      ok: false,
      processed: 0,
      sent: 0,
      failed: 0,
      remaining: 0,
      error: String((res.data && res.data.error) || res.error || 'Gagal memproses antrean notifikasi.'),
    };
  },

  async cancelWaNotifQueueItem(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    id?: string,
    cancelAllQueued = false
  ): Promise<{ ok: boolean; cancelled: number; error?: string }> {
    const res = await this.postToGasIfEnabled('cancelWaNotifQueueItem', {
      id: id || '',
      cancelAllQueued,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return { ok: true, cancelled: Number(res.data.canceled ?? res.data.cancelled ?? 0) };
    }
    return {
      ok: false,
      cancelled: 0,
      error: String((res.data && res.data.error) || res.error || 'Gagal membatalkan antrean notifikasi.'),
    };
  },

  async sendTestWaNotif(
    target: string,
    message: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; target?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('sendTestWaNotif', {
      target,
      message,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok) {
      return { ok: true, target: String(res.data?.target || target) };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal mengirim pesan uji notifikasi.'),
    };
  },

  async previewKinerjaReminder(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    config?: WaNotifAutomationConfig,
    bulan?: string
  ): Promise<{
    ok: boolean;
    bulan?: string;
    bulanLabel?: string;
    previews: WaKinerjaReminderPreviewItem[];
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('previewKinerjaReminder', {
      config,
      bulan: bulan || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        bulan: String(res.data.bulan || ''),
        bulanLabel: String(res.data.bulanLabel || ''),
        previews: Array.isArray(res.data.previews)
          ? (res.data.previews as WaKinerjaReminderPreviewItem[])
          : [],
      };
    }
    return {
      ok: false,
      previews: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat preview rekap reminder kinerja.'),
    };
  },

  async sendKinerjaReminderNow(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    config?: WaNotifAutomationConfig,
    bulan?: string
  ): Promise<{
    ok: boolean;
    bulanLabel?: string;
    sentCount: number;
    failedCount: number;
    results: Array<{ groupName: string; ok: boolean; error?: string }>;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('sendKinerjaReminderNow', {
      config,
      bulan: bulan || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        bulanLabel: String(res.data.bulanLabel || ''),
        sentCount: Number(res.data.sent ?? res.data.sentCount ?? 0),
        failedCount: Number(res.data.failed ?? res.data.failedCount ?? 0),
        results: Array.isArray(res.data.details)
          ? (res.data.details as Array<{ groupName: string; ok: boolean; error?: string }>)
          : [],
      };
    }
    return {
      ok: false,
      sentCount: 0,
      failedCount: 0,
      results: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal mengirim reminder laporan kinerja.'),
    };
  },

  async syncWaAutomationTriggers(
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    message?: string;
    triggers?: { queueTriggerActive: boolean; reminderTriggerActive: boolean };
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('syncWaAutomationTriggers', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        message: String(res.data.message || 'Jadwal pengiriman otomatis berhasil disinkronkan.'),
        triggers: res.data.triggers as
          | { queueTriggerActive: boolean; reminderTriggerActive: boolean }
          | undefined,
      };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyinkronkan jadwal pengiriman otomatis.'),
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
