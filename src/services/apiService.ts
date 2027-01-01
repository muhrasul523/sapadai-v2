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
  AppDeviceStatusItem,
  AppPushPopupConfig,
  AuthRole,
  BackendConfig,
  ClientDeviceInfo,
  ContactPerson,
  DocumentCategoryItem,
  DocumentItem,
  DpwDpdMasterConfig,
  DpwDpdMasterSyncData,
  DriveFolderEntry,
  HistoricalArchiveRecord,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaConfig,
  KinerjaInitData,
  KinerjaMonthItem,
  KinerjaReminderSendMode,
  KinerjaReportRecord,
  KinerjaSavePayload,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveConfig,
  LeaveRequest,
  LeaveUploadFile,
  LoginAuthResponse,
  MaintenanceConfig,
  MonitoringDataPayload,
  MonitoringPortalConfig,
  MonthlyReport,
  PlacementHistoryItem,
  PlacementUnitItem,
  ProfileSaveExtras,
  PushNotificationCampaign,
  RollbackBatchDetail,
  RollbackBatchItem,
  RollbackResult,
  SapadaiStateSnapshot,
  SuperAdminSessionItem,
  UiExperienceConfig,
  UserAccount,
  UserPushNotificationItem,
  UserRole,
  VerifikatorAssignment,
  WaAdminPermissionConfig,
  WaAuditConfigResponse,
  WaBroadcastCampaign,
  WaBroadcastRecipient,
  WaChatListItem,
  WaChatLogMessage,
  WaChatMessageItem,
  WaCheckNumberResult,
  WaDeviceItem,
  WaDeviceListItem,
  WaDeviceSettings,
  WaDeviceStatusResponse,
  WaGatewayMeta,
  WaGatewaySettings,
  WaGroupActivityGroupStat,
  WaGroupAuditRule,
  WaKinerjaReminderPreviewBundle,
  WaKinerjaReminderPreviewItem,
  WaLiveGroupItem,
  WaMessageLogItem,
  WaNotifAutomationConfig,
  WaNotifQueueItem,
  WaPairingCodeResponse,
  WaParticipantActionResult,
  WaParticipantJob,
  WaQrResponse,
  WaSpecialContact,
} from '../types/sapadai';
import { DEFAULT_APP_PUSH_POPUP_CONFIG } from '../types/sapadai';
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
  isMaintenanceEffectiveActive,
  normalizeMaintenanceConfig,
} from '../components/MaintenanceNotice';
import {
  backgroundSyncQueue,
  type BackgroundSyncExecutionResult,
  type BackgroundSyncSuccessContext,
} from './backgroundSyncQueue';
import {
  broadcastRealtimeUpdate,
  subscribeRealtimeUpdates,
} from '../utils/realtimeSync';

export type DomainSyncEvent =
  | { type: 'tanggungan'; items: KafalahTanggunganRule[]; config?: KafalahTanggunganConfig }
  | { type: 'penyaluran'; items: KafalahPenyaluranItem[] }
  | { type: 'tanggungan_config'; config: KafalahTanggunganConfig }
  | { type: 'leave_config'; config: LeaveConfig }
  | { type: 'ui_config'; config: UiExperienceConfig }
  | { type: 'maintenance_config'; config: MaintenanceConfig }
  | { type: 'scoring_config'; config: KinerjaScoringConfig }
  | { type: 'kinerja_init'; data: KinerjaInitData }
  | { type: 'kinerja_verifikasi'; record: KinerjaVerifikasiRecord }
  | { type: 'kinerja_report'; record: KinerjaReportRecord }
  | { type: 'kelompok'; items: KelompokDai[] };

const snapshotUpdateListeners = new Set<(snap: SapadaiStateSnapshot) => void>();
const domainSyncListeners = new Set<(event: DomainSyncEvent) => void>();
const tempToRealPhotoIdMap = new Map<string, string>();
let waKickHandlerBound = false;
let directWaKickTimer: number | null = null;
let realtimeCrossTabBound = false;

function emitSnapshotUpdated(snap: SapadaiStateSnapshot, fromRemote = false): void {
  snapshotUpdateListeners.forEach((fn) => {
    try {
      fn(snap);
    } catch {
      // ignore listener errors
    }
  });
  if (!fromRemote) {
    broadcastRealtimeUpdate({ kind: 'snapshot_saved', updatedAt: Date.now() });
  }
}

function mirrorDomainEventToLocalCache(event: DomainSyncEvent): void {
  try {
    switch (event.type) {
      case 'tanggungan':
        localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(event.items));
        if (event.config) {
          localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(event.config));
        }
        break;
      case 'penyaluran':
        localStorage.setItem('sapadai_penyaluran_kafalah_v1', JSON.stringify(event.items));
        break;
      case 'tanggungan_config':
        localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(event.config));
        break;
      case 'leave_config':
        localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(event.config));
        break;
      case 'ui_config':
        localStorage.setItem('sapadai_ui_experience_v1', JSON.stringify(event.config));
        setLiveUiExperienceConfig(event.config);
        break;
      case 'maintenance_config':
        saveCachedMaintenanceConfigSafe(event.config);
        break;
      case 'scoring_config':
        localStorage.setItem('sapadai_kinerja_scoring_config_v1', JSON.stringify(event.config));
        break;
      case 'kinerja_init':
        localStorage.setItem('sapadai_kinerja_init_v1', JSON.stringify(event.data));
        break;
      case 'kelompok':
        localStorage.setItem('sapadai_kelompok_dai_v1', JSON.stringify(event.items));
        break;
      default:
        break;
    }
  } catch {
    // ignore storage quota errors
  }
}

function emitDomainSyncUpdated(event: DomainSyncEvent, fromRemote = false): void {
  if (fromRemote) {
    mirrorDomainEventToLocalCache(event);
  }
  domainSyncListeners.forEach((fn) => {
    try {
      fn(event);
    } catch {
      // ignore listener errors
    }
  });
  if (!fromRemote) {
    broadcastRealtimeUpdate({
      kind: 'domain_event',
      event: event as unknown as Record<string, unknown>,
      updatedAt: Date.now(),
    });
  }
}

const MAINTENANCE_CONFIG_CACHE_KEY = 'sapadai_maintenance_config_v1';

const MAINTENANCE_CLIENT_READ_EXEMPT = new Set<string>([
  'processLogin',
  'verifySuperAdminLoginOtp',
  'resendSuperAdminLoginOtp',
  'verifySuperAdminSession',
  'listSuperAdminSessions',
  'requestSuperAdminRevokeOtp',
  'confirmSuperAdminRevokeSession',
  'logoutSuperAdminSession',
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
  'listRollbackBatches',
  'getRollbackBatchDetail',
  'waGetStatus',
  'waListDevices',
  'waGetDeviceSettings',
  'waCheckNumber',
  'waChatList',
  'waChatMessages',
  'waChatAvatar',
  'waChatInfo',
  'waChatMedia',
  'waListBroadcasts',
  'waGetBroadcastRecipients',
  'waGetMessageLogs',
  'waListGroups',
  'waGetGroupDetail',
  'waGetGroupInviteLink',
  'waGetGroupSettings',
  'waListParticipantJobs',
  'waGetParticipantJobDetail',
  'getWaAuditConfig',
  'getWaAdminPermissions',
  'waGetLiveChats',
  'waGetGroupActivityStats',
  'getWaNotifConfig',
  'getWaNotifQueue',
  'previewKinerjaReminder',
  'accountCheckWaForPassword',
  'accountSendInfo',
  'getAppPushConfig',
  'listAppDeviceStatus',
  'listPushNotifications',
  'getMyPushNotifications',
  'reportUserAppDeviceStatus',
  'markPushNotificationRead',
  'getMonitoringConfig',
  'monitoringLogin',
  'getMonitoringData',
  'listHistoricalArchive',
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
    documentCategories: Array.isArray(raw.documentCategories) ? raw.documentCategories : undefined,
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    landingPhotos: Array.isArray(raw.landingPhotos) ? raw.landingPhotos : [],
    landingPhotosConfig:
      raw.landingPhotosConfig && typeof raw.landingPhotosConfig === 'object'
        ? raw.landingPhotosConfig
        : undefined,
    publicStats:
      raw.publicStats && typeof raw.publicStats === 'object' ? raw.publicStats : undefined,
    branding: raw.branding || loadBranding(),
    maintenanceConfig: raw.maintenanceConfig,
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

  saveLocalSnapshot(snapshot: SapadaiStateSnapshot, options?: { silentBroadcast?: boolean }): void {
    const normalized = normalizeSnapshot(snapshot);
    memorySnapshot = normalized;
    void writeSnapshotToIdb(normalized).then(() => {
      if (!options?.silentBroadcast) {
        broadcastRealtimeUpdate({ kind: 'snapshot_saved', updatedAt: Date.now() });
      }
    });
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
    if (!options?.silentBroadcast) {
      snapshotUpdateListeners.forEach((fn) => {
        try {
          fn(normalized);
        } catch {
          // ignore
        }
      });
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
    landingPhotos?: import('../types/sapadai').LandingPhotoItem[];
    landingPhotosConfig?: import('../types/sapadai').LandingPhotosConfig;
    publicStats?: import('../types/sapadai').PublicLandingStats;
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
        landingPhotos: Array.isArray(json.data.landingPhotos) ? json.data.landingPhotos : undefined,
        landingPhotosConfig:
          json.data.landingPhotosConfig && typeof json.data.landingPhotosConfig === 'object'
            ? json.data.landingPhotosConfig
            : undefined,
        publicStats:
          json.data.publicStats && typeof json.data.publicStats === 'object'
            ? json.data.publicStats
            : undefined,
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
              landingPhotos: Array.isArray(json.data.landingPhotos)
                ? json.data.landingPhotos
                : prevSnap.landingPhotos || [],
              landingPhotosConfig:
                json.data.landingPhotosConfig && typeof json.data.landingPhotosConfig === 'object'
                  ? json.data.landingPhotosConfig
                  : prevSnap.landingPhotosConfig,
              publicStats:
                json.data.publicStats && typeof json.data.publicStats === 'object'
                  ? json.data.publicStats
                  : prevSnap.publicStats,
              branding: json.data.branding
                ? saveBrandingLocal(json.data.branding as Partial<AppBrandingSettings>)
                : loadBranding(),
              maintenanceConfig: json.data.maintenanceConfig
                ? saveCachedMaintenanceConfigSafe(
                    json.data.maintenanceConfig as Partial<MaintenanceConfig>
                  )
                : loadCachedMaintenanceConfigSafe(),
              dpwDpdMaster:
                json.data.dpwDpdMaster && typeof json.data.dpwDpdMaster === 'object'
                  ? (json.data.dpwDpdMaster as DpwDpdMasterSyncData)
                  : prevSnap.dpwDpdMaster || null,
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
      if (isMaintenanceEffectiveActive(cachedMaint)) {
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
        const waQueuedCount = Number(json.waEnqueued ?? json._waEnqueued ?? 0);
        if (waQueuedCount > 0 && action !== 'processWaNotifQueueNow' && typeof window !== 'undefined') {
          if (directWaKickTimer !== null) {
            window.clearTimeout(directWaKickTimer);
          }
          directWaKickTimer = window.setTimeout(() => {
            directWaKickTimer = null;
            void this.postToGasIfEnabled('processWaNotifQueueNow', {
              forceNow: false,
              nearDueWindowMs: 15000,
              maxPerRun: 6,
              actorId: 'SYSTEM',
              actorName: 'Latar Belakang',
              actorRole: 'super_admin',
            });
          }, 2600);
        }
        return { ok: true, data: json };
      }
      return { ok: false, error: String(json.error || 'Proses belum berhasil. Silakan coba kembali.'), data: json };
    } catch {
      return { ok: false, error: 'Koneksi internet sedang terkendala. Silakan periksa jaringan Anda lalu coba lagi.' };
    }
  },

  ensureCrossTabRealtimeSync(): void {
    if (realtimeCrossTabBound || typeof window === 'undefined') return;
    realtimeCrossTabBound = true;
    subscribeRealtimeUpdates((msg) => {
      if (msg.kind === 'snapshot_saved') {
        if (backgroundSyncQueue.getPendingCount() > 0) return;
        void this.hydrateFromStore().then((fresh) => {
          if (fresh && backgroundSyncQueue.getPendingCount() === 0) {
            emitSnapshotUpdated(fresh, true);
          }
        });
      } else if (msg.kind === 'domain_event' && msg.event && typeof msg.event === 'object') {
        const evType = String((msg.event as Record<string, unknown>).type || '');
        if (evType && backgroundSyncQueue.hasPendingForScope(evType)) return;
        emitDomainSyncUpdated(msg.event as unknown as DomainSyncEvent, true);
      } else if (msg.kind === 'server_mutation_done') {
        if (msg.action === 'tanggungan') {
          if (backgroundSyncQueue.hasPendingForScope('tanggungan')) return;
          void this.listKafalahTanggungan().then((r) => {
            if (r.ok && !backgroundSyncQueue.hasPendingForScope('tanggungan')) {
              emitDomainSyncUpdated({ type: 'tanggungan', items: r.items, config: r.config }, true);
            }
          });
        } else if (msg.action === 'penyaluran') {
          if (backgroundSyncQueue.hasPendingForScope('penyaluran')) return;
          void this.listPenyaluranKafalah().then((r) => {
            if (r.ok && !backgroundSyncQueue.hasPendingForScope('penyaluran')) {
              emitDomainSyncUpdated({ type: 'penyaluran', items: r.items }, true);
            }
          });
        } else if (msg.action === 'kelompok') {
          if (backgroundSyncQueue.hasPendingForScope('kelompok')) return;
          void this.listKelompokDai().then((r) => {
            if (r.ok && !backgroundSyncQueue.hasPendingForScope('kelompok')) {
              emitDomainSyncUpdated({ type: 'kelompok', items: r.items }, true);
            }
          });
        }
      }
    });
  },

  onSnapshotUpdated(listener: (snap: SapadaiStateSnapshot) => void): () => void {
    this.ensureCrossTabRealtimeSync();
    snapshotUpdateListeners.add(listener);
    return () => {
      snapshotUpdateListeners.delete(listener);
    };
  },

  onDomainSyncUpdated(listener: (event: DomainSyncEvent) => void): () => void {
    this.ensureCrossTabRealtimeSync();
    domainSyncListeners.add(listener);
    return () => {
      domainSyncListeners.delete(listener);
    };
  },

  checkMaintenanceWriteBlocked(action: string): { blocked: boolean; error?: string } {
    const sessionActor = readSessionActorQuick();
    if (
      sessionActor.role === 'admin_viewer' &&
      !MAINTENANCE_CLIENT_READ_EXEMPT.has(action)
    ) {
      return {
        blocked: true,
        error:
          'Akun Admin Pemantau bersifat Hanya Lihat (Read-Only). Perubahan data tidak diizinkan.',
      };
    }
    const isSuperAdminActor =
      sessionActor.role === 'super_admin' ||
      sessionActor.userId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
    if (!isSuperAdminActor && !MAINTENANCE_CLIENT_READ_EXEMPT.has(action)) {
      const cachedMaint = loadCachedMaintenanceConfigSafe();
      if (isMaintenanceEffectiveActive(cachedMaint)) {
        return {
          blocked: true,
          error:
            'Mohon maaf, aplikasi sedang dalam pemeliharaan. Pengisian dan perubahan data sementara tidak dapat dilakukan.',
        };
      }
    }
    return { blocked: false };
  },

  enqueueGasWrite(
    action: string,
    payloadOrFactory: unknown | (() => unknown),
    options: {
      label: string;
      scope?: string;
      dedupeKey?: string;
      onSuccess?: (res: BackgroundSyncExecutionResult, ctx: BackgroundSyncSuccessContext) => void;
      onError?: (err: string) => void;
    }
  ): { ok: boolean; queued?: boolean; error?: string } {
    const guard = this.checkMaintenanceWriteBlocked(action);
    if (guard.blocked) {
      return { ok: false, error: guard.error };
    }

    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, queued: false };
    }

    if (!waKickHandlerBound) {
      waKickHandlerBound = true;
      backgroundSyncQueue.setWaQueueKickHandler(() => {
        void this.postToGasIfEnabled('processWaNotifQueueNow', {
          forceNow: false,
          nearDueWindowMs: 15000,
          maxPerRun: 6,
          actorId: 'SYSTEM',
          actorName: 'Latar Belakang',
          actorRole: 'super_admin',
        });
      });
    }

    backgroundSyncQueue.enqueue({
      label: options.label,
      action,
      scope: options.scope,
      dedupeKey: options.dedupeKey,
      executor: async () => {
        const resolvedPayload =
          typeof payloadOrFactory === 'function'
            ? (payloadOrFactory as () => unknown)()
            : payloadOrFactory;
        const res = await this.postToGasIfEnabled(action, resolvedPayload);
        return {
          ok: res.ok,
          data: res.data,
          error: res.error,
          maintenanceBlocked: Boolean(res.data && res.data.maintenanceBlocked),
        };
      },
      onSuccess: options.onSuccess,
      onError: options.onError,
    });

    return { ok: true, queued: true };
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
    const q = this.enqueueGasWrite('saveGatewayConfig', payload, {
      label: 'Pengaturan WhatsApp & Email',
      dedupeKey: 'saveGatewayConfig',
    });
    if (!q.ok) {
      return { ok: false, message: q.error || 'Gagal menyimpan pengaturan.' };
    }
    return { ok: true, message: 'Pengaturan WhatsApp dan Email sedang disimpan di latar belakang.' };
  },

  // --- CRUD Mutations (update local store immediately + sync GAS in background queue) ---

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
    this.enqueueGasWrite('upsertUser', normalized, {
      label: `Data ${normalized.namaLengkap || normalized.id}`,
      dedupeKey: `upsertUser:${normalized.id}`,
    });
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
    this.enqueueGasWrite(
      'upsertSdm',
      {
        previousId: matchId,
        user: normalized,
        actor,
      },
      {
        label: `Data SDM ${normalized.namaLengkap || normalized.id}`,
        dedupeKey: `upsertSdm:${matchId}`,
      }
    );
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
      const q = this.enqueueGasWrite('saveBranding', saved, {
        label: 'Identitas & Logo Aplikasi',
        dedupeKey: 'saveBranding',
      });
      if (!q.ok) {
        return {
          branding: saved,
          synced: false,
          message: q.error || 'Gagal menyimpan perubahan identitas aplikasi.',
        };
      }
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

    this.enqueueGasWrite(
      'saveMutasi',
      {
        previousId: previousId || normalized.id,
        user: normalized,
        historyEntry: newHistoryEntry,
        recordHistory,
        actor,
      },
      {
        label: `Penempatan ${normalized.namaLengkap || normalized.id}`,
        dedupeKey: `saveMutasi:${normalized.id}`,
      }
    );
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
    this.enqueueGasWrite('upsertUnit', clean, {
      label: `Unit ${clean.unit}`,
      dedupeKey: `upsertUnit:${clean.unit.toLowerCase()}`,
    });
    return snap;
  },

  async deleteUnit(unitName: string): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.units = (snap.units || OFFICIAL_UNITS).filter((u) => u.unit !== unitName);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite(
      'deleteUnit',
      { unit: unitName },
      { label: `Hapus Unit ${unitName}` }
    );
    return snap;
  },

  async upsertReport(report: MonthlyReport): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.reports.findIndex((r) => r.id === report.id);
    if (idx >= 0) snap.reports[idx] = report;
    else snap.reports.unshift(report);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite('upsertReport', report, {
      label: `Laporan ${report.periodeBulan || report.namaPengirim || ''}`.trim(),
      dedupeKey: `upsertReport:${report.id}`,
    });
    return snap;
  },

  async upsertKafalah(record: KafalahRecord): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    const idx = snap.kafalah.findIndex((k) => k.id === record.id);
    if (idx >= 0) snap.kafalah[idx] = record;
    else snap.kafalah.unshift(record);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite('upsertKafalah', record, {
      label: `Kafalah ${record.namaPenerima || record.periodeBulan || ''}`.trim(),
      dedupeKey: `upsertKafalah:${record.id}`,
    });
    return snap;
  },

  async upsertLeave(
    leave: LeaveRequest,
    files?: LeaveUploadFile[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; savedLeave: LeaveRequest; ok: boolean; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('saveLeaveWithFiles');
    if (guard.blocked) {
      return {
        snapshot: this.loadLocalSnapshot(),
        savedLeave: leave,
        ok: false,
        error: guard.error,
      };
    }

    const snap = this.loadLocalSnapshot();
    const idx = snap.leaves.findIndex((l) => l.id === leave.id);
    if (idx >= 0) snap.leaves[idx] = leave;
    else snap.leaves.unshift(leave);
    this.saveLocalSnapshot(snap);

    this.enqueueGasWrite(
      'saveLeaveWithFiles',
      {
        leave,
        files: Array.isArray(files) ? files.slice(0, 2) : [],
        actorId: actor?.actorId || leave.userId,
        actorName: actor?.actorName || leave.namaPemohon,
        actorRole: actor?.actorRole || 'user',
      },
      {
        label: `Perizinan ${leave.namaPemohon || leave.jenisPengajuan}`,
        scope: `leave:${leave.id}`,
        dedupeKey: `leave:${leave.id}`,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.leave) {
            const serverLeave = res.data.leave as LeaveRequest;
            const latest = this.loadLocalSnapshot();
            const lIdx = latest.leaves.findIndex((l) => l.id === serverLeave.id);
            if (lIdx >= 0) latest.leaves[lIdx] = serverLeave;
            else latest.leaves.unshift(serverLeave);
            this.saveLocalSnapshot(latest);
            emitSnapshotUpdated(latest);
          }
        },
      }
    );

    return {
      snapshot: snap,
      savedLeave: leave,
      ok: true,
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
    const guard = this.checkMaintenanceWriteBlocked('saveLeaveConfig');
    if (guard.blocked) return { ok: false, config, error: guard.error };
    try {
      localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(config));
    } catch {
      // ignore
    }
    this.enqueueGasWrite(
      'saveLeaveConfig',
      {
        config,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Pengaturan Perizinan',
        scope: 'leave_config',
        dedupeKey: 'saveLeaveConfig',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.config) {
            const next = res.data.config as LeaveConfig;
            try {
              localStorage.setItem('sapadai_leave_config_v1', JSON.stringify(next));
            } catch {
              // ignore
            }
            emitDomainSyncUpdated({ type: 'leave_config', config: next });
          }
        },
      }
    );
    return { ok: true, config };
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
    const q = this.enqueueGasWrite(
      'saveUiExperienceConfig',
      {
        config: localSaved,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Pengaturan Tampilan & Tema',
        scope: 'ui_config',
        dedupeKey: 'saveUiExperienceConfig',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.config) {
            const next = setLiveUiExperienceConfig(
              normalizeUiExperienceConfig(res.data.config as Partial<UiExperienceConfig>)
            );
            emitDomainSyncUpdated({ type: 'ui_config', config: next });
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, config: localSaved, error: q.error };
    }
    return { ok: true, config: localSaved };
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
    const savedLocal = saveCachedMaintenanceConfigSafe(normalized);
    this.enqueueGasWrite(
      'saveMaintenanceConfig',
      {
        config: normalized,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
        actorRole: 'super_admin',
      },
      {
        label: 'Pengaturan Mode Pemeliharaan',
        scope: 'maintenance_config',
        dedupeKey: 'saveMaintenanceConfig',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.config) {
            const synced = saveCachedMaintenanceConfigSafe(
              res.data.config as Partial<MaintenanceConfig>
            );
            emitDomainSyncUpdated({ type: 'maintenance_config', config: synced });
          }
        },
      }
    );
    return { ok: true, config: savedLocal };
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
    emitDomainSyncUpdated({ type: 'tanggungan', items: localList });

    // Import batch besar tetap ditunggu agar progres import tetap akurat; edit satuan/kecil langsung berjalan di latar belakang
    const isBulkImport = batch.length > 5 || Boolean(options?.skipReturnItems);
    if (!isBulkImport) {
      const q = this.enqueueGasWrite(
        'upsertKafalahTanggungan',
        {
          items: batch,
          dedupeByKey: Boolean(options?.dedupeByKey),
          skipReturnItems: false,
          actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
          actorName: actor?.actorName || 'Super Admin',
          actorRole: actor?.actorRole || 'super_admin',
        },
        {
          label:
            batch.length === 1
              ? `Tanggungan Kafalah ${batch[0].namaDai || batch[0].daiId}`
              : `${batch.length} Data Tanggungan Kafalah`,
          scope: 'tanggungan',
          dedupeKey: batch.length === 1 ? `tanggungan:${batch[0].id}` : undefined,
          onSuccess: (res, ctx) => {
            if (ctx.hasMorePendingInScope) return;
            if (res.ok && res.data && Array.isArray(res.data.items)) {
              const synced = res.data.items.map((x: Partial<KafalahTanggunganRule>) =>
                sanitizeRule(x)
              );
              const nextCfg = res.data.config
                ? normalizeKafalahTanggunganConfig(res.data.config)
                : undefined;
              try {
                localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(synced));
                if (nextCfg) {
                  localStorage.setItem(
                    'sapadai_kafalah_tanggungan_config_v1',
                    JSON.stringify(nextCfg)
                  );
                }
              } catch {
                // ignore
              }
              emitDomainSyncUpdated({ type: 'tanggungan', items: synced, config: nextCfg });
            }
          },
        }
      );
      if (!q.ok) {
        return { ok: false, items: localList, error: q.error };
      }
      return { ok: true, items: localList };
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
        emitDomainSyncUpdated({ type: 'tanggungan', items: synced, config: nextCfg });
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
    emitDomainSyncUpdated({ type: 'tanggungan', items: localList });

    const q = this.enqueueGasWrite(
      'deleteKafalahTanggungan',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: 'Hapus Tanggungan Kafalah',
        scope: 'tanggungan',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.items)) {
            const synced = res.data.items.map((x: Partial<KafalahTanggunganRule>) =>
              sanitizeRule(x)
            );
            try {
              localStorage.setItem('sapadai_kafalah_tanggungan_rules_v1', JSON.stringify(synced));
            } catch {
              // ignore
            }
            emitDomainSyncUpdated({ type: 'tanggungan', items: synced });
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, items: localList, error: q.error };
    }
    return { ok: true, items: localList };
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
              nominal: Math.round(Number(x.nominal) || 0),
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
              nominal: Math.round(Number(x.nominal) || 0),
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
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    meta?: { fileName?: string }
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
        nominal: Math.round(Number(x.nominal) || 0),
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
    emitDomainSyncUpdated({ type: 'penyaluran', items: localList });

    // Import Excel massal tetap ditunggu agar ringkasan validasi rekening akurat; input satuan langsung di latar belakang
    if (batch.length <= 3) {
      const q = this.enqueueGasWrite(
        'upsertPenyaluranKafalah',
        {
          items: batch,
          fileName: meta?.fileName || '',
          actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
          actorName: actor?.actorName || 'Super Admin',
          actorRole: actor?.actorRole || 'super_admin',
        },
        {
          label:
            batch.length === 1
              ? `Penyaluran Kafalah ${batch[0].namaDai || batch[0].daiId}`
              : `${batch.length} Data Penyaluran Kafalah`,
          scope: 'penyaluran',
          dedupeKey: batch.length === 1 ? `penyaluran:${batch[0].id}` : undefined,
          onSuccess: (res, ctx) => {
            if (ctx.hasMorePendingInScope) return;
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
                  nominal: Math.round(Number(x.nominal) || 0),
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
              emitDomainSyncUpdated({ type: 'penyaluran', items: synced });
            }
          },
        }
      );
      if (!q.ok) {
        return { ok: false, items: localList, error: q.error };
      }
      return {
        ok: true,
        items: localList,
        savedCount: batch.length,
        skippedErrors: [],
      };
    }

    const res = await this.postToGasIfEnabled('upsertPenyaluranKafalah', {
      items: batch,
      fileName: meta?.fileName || '',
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
          nominal: Math.round(Number(x.nominal) || 0),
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
      emitDomainSyncUpdated({ type: 'penyaluran', items: synced });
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
    emitDomainSyncUpdated({ type: 'penyaluran', items: localList });

    const q = this.enqueueGasWrite(
      'deletePenyaluranKafalah',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: 'Hapus Penyaluran Kafalah',
        scope: 'penyaluran',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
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
                nominal: Math.round(Number(x.nominal) || 0),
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
            emitDomainSyncUpdated({ type: 'penyaluran', items: synced });
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, items: localList, error: q.error };
    }
    return { ok: true, items: localList };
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
    const q = this.enqueueGasWrite(
      'saveKafalahTanggunganConfig',
      {
        config: normalized,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Pengaturan Tanggungan Kafalah',
        scope: 'tanggungan_config',
        dedupeKey: 'saveKafalahTanggunganConfig',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.config) {
            const synced = normalizeKafalahTanggunganConfig(res.data.config);
            try {
              localStorage.setItem('sapadai_kafalah_tanggungan_config_v1', JSON.stringify(synced));
            } catch {
              // ignore
            }
            emitDomainSyncUpdated({ type: 'tanggungan_config', config: synced });
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, config: normalized, error: q.error };
    }
    return { ok: true, config: normalized };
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
    const guard = this.checkMaintenanceWriteBlocked('saveDocumentWithFile');
    if (guard.blocked) {
      return { snapshot: this.loadLocalSnapshot(), ok: false, error: guard.error, document: doc };
    }

    const snap = this.loadLocalSnapshot();
    const idx = snap.documents.findIndex((d) => d.id === doc.id);
    if (idx >= 0) snap.documents[idx] = doc;
    else snap.documents.unshift(doc);
    this.saveLocalSnapshot(snap);

    this.enqueueGasWrite(
      'saveDocumentWithFile',
      {
        document: doc,
        fileData: options?.fileData || null,
        actorId: options?.actorId,
        actorName: options?.actorName,
        actorRole: options?.actorRole,
      },
      {
        label: `Dokumen ${doc.judul || doc.id}`,
        scope: 'documents',
        dedupeKey: `doc:${doc.id}`,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && res.data.document) {
            const savedDoc = res.data.document as DocumentItem;
            const latest = this.loadLocalSnapshot();
            const dIdx = latest.documents.findIndex((d) => d.id === savedDoc.id);
            if (dIdx >= 0) latest.documents[dIdx] = savedDoc;
            else return;
            this.saveLocalSnapshot(latest);
            emitSnapshotUpdated(latest);
          }
        },
      }
    );

    return {
      snapshot: snap,
      ok: true,
      document: doc,
    };
  },

  async deleteDocument(
    docId: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.documents = snap.documents.filter((d) => d.id !== docId);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite(
      'deleteDocument',
      {
        id: docId,
        actorId: actor?.actorId,
        actorName: actor?.actorName,
        actorRole: actor?.actorRole,
      },
      { label: 'Hapus Dokumen', scope: 'documents' }
    );
    return snap;
  },

  async saveDocumentCategories(
    categories: DocumentCategoryItem[],
    renamedMap?: Record<string, string>,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('saveDocumentCategories');
    if (guard.blocked) {
      return { snapshot: this.loadLocalSnapshot(), ok: false, error: guard.error };
    }

    const ordered = categories.map((c, idx) => ({ ...c, urutan: idx + 1 }));
    const snap = this.loadLocalSnapshot();
    snap.documentCategories = ordered;
    if (renamedMap && Object.keys(renamedMap).length > 0) {
      snap.documents = snap.documents.map((d) =>
        renamedMap[d.kategori] ? { ...d, kategori: renamedMap[d.kategori] } : d
      );
    }
    this.saveLocalSnapshot(snap);

    this.enqueueGasWrite(
      'saveDocumentCategories',
      {
        categories: ordered,
        renamedMap: renamedMap || {},
        actorId: actor?.actorId,
        actorName: actor?.actorName,
        actorRole: actor?.actorRole,
      },
      {
        label: 'Kategori Dokumen',
        scope: 'documents',
        dedupeKey: 'saveDocumentCategories',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.categories)) {
            const latest = this.loadLocalSnapshot();
            latest.documentCategories = res.data.categories as DocumentCategoryItem[];
            this.saveLocalSnapshot(latest);
            emitSnapshotUpdated(latest);
          }
        },
      }
    );

    return { snapshot: snap, ok: true };
  },

  async upsertContact(contact: ContactPerson): Promise<SapadaiStateSnapshot> {
    const cat = String(contact.kategori || contact.divisi || 'Umum').trim() || 'Umum';
    const normalized: ContactPerson = {
      ...contact,
      kategori: cat,
      divisi: cat,
      whatsapp: normalizeWhatsApp(contact.whatsapp),
    };
    const snap = this.loadLocalSnapshot();
    const idx = snap.contacts.findIndex((c) => c.id === normalized.id);
    if (idx >= 0) snap.contacts[idx] = normalized;
    else snap.contacts.push(normalized);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite('upsertContact', normalized, {
      label: `Narahubung ${normalized.nama}`,
      dedupeKey: `contact:${normalized.id}`,
    });
    return snap;
  },

  async deleteContact(
    contactId: string,
    actor?: { actorId: string; actorName: string; actorRole: string }
  ): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.contacts = snap.contacts.filter((c) => c.id !== contactId);
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite(
      'deleteContact',
      { id: contactId, ...(actor || {}) },
      { label: 'Hapus Narahubung' }
    );
    return snap;
  },

  async saveContactsOrder(orderedContacts: ContactPerson[]): Promise<SapadaiStateSnapshot> {
    const snap = this.loadLocalSnapshot();
    snap.contacts = orderedContacts;
    this.saveLocalSnapshot(snap);
    this.enqueueGasWrite(
      'saveContactsOrder',
      { contacts: orderedContacts },
      {
        label: 'Urutan Narahubung',
        dedupeKey: 'saveContactsOrder',
      }
    );
    return snap;
  },

  async saveLandingPhoto(
    payload: {
      base64: string;
      fileName: string;
      caption: string;
      active: boolean;
    },
    actor?: { actorId: string; actorName: string; actorRole: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('saveLandingPhoto');
    if (guard.blocked) {
      return { snapshot: this.loadLocalSnapshot(), ok: false, error: guard.error };
    }

    const snap = this.loadLocalSnapshot();
    const nextOrder = (snap.landingPhotos?.length || 0) + 1;
    const optimisticId = `LPH-${Date.now()}`;
    const optimisticPhoto: import('../types/sapadai').LandingPhotoItem = {
      id: optimisticId,
      url: payload.base64,
      caption: String(payload.caption || '').trim(),
      active: payload.active !== false,
      urutan: nextOrder,
      uploadedBy: actor?.actorName || 'Pengelola',
      uploadedAt: new Date().toISOString().slice(0, 10),
    };
    snap.landingPhotos = [...(snap.landingPhotos || []), optimisticPhoto];
    this.saveLocalSnapshot(snap);

    this.enqueueGasWrite(
      'saveLandingPhoto',
      {
        id: optimisticId,
        ...payload,
        ...(actor || {}),
      },
      {
        label: payload.caption ? `Foto "${payload.caption}"` : 'Unggah Foto Halaman Depan',
        scope: 'landing_photos',
        onSuccess: (res) => {
          const uploadedPhoto = res.data?.photo as
            | import('../types/sapadai').LandingPhotoItem
            | undefined;
          if (uploadedPhoto && uploadedPhoto.url) {
            if (uploadedPhoto.id && uploadedPhoto.id !== optimisticId) {
              tempToRealPhotoIdMap.set(optimisticId, uploadedPhoto.id);
            }
            const latest = this.loadLocalSnapshot();
            const list = Array.isArray(latest.landingPhotos) ? [...latest.landingPhotos] : [];
            const pIdx = list.findIndex((p) => p.id === optimisticId || p.id === uploadedPhoto.id);
            if (pIdx >= 0) {
              list[pIdx] = {
                ...uploadedPhoto,
                caption: list[pIdx].caption,
                active: list[pIdx].active,
                urutan: list[pIdx].urutan,
              };
              latest.landingPhotos = list;
              this.saveLocalSnapshot(latest);
              emitSnapshotUpdated(latest);
            }
          }
        },
      }
    );

    return { snapshot: snap, ok: true };
  },

  async updateLandingPhotosBatch(
    photos: import('../types/sapadai').LandingPhotoItem[]
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const snap = this.loadLocalSnapshot();
    snap.landingPhotos = photos;
    this.saveLocalSnapshot(snap);
    const q = this.enqueueGasWrite(
      'updateLandingPhotosBatch',
      () => ({
        photos: photos.map((p) => ({
          ...p,
          id: tempToRealPhotoIdMap.get(p.id) || p.id,
        })),
      }),
      {
        label: 'Daftar Foto Halaman Depan',
        scope: 'landing_photos',
        dedupeKey: 'updateLandingPhotosBatch',
      }
    );
    return { snapshot: snap, ok: q.ok, error: q.error };
  },

  async deleteLandingPhoto(
    photoId: string,
    actor?: { actorId: string; actorName: string; actorRole: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const snap = this.loadLocalSnapshot();
    snap.landingPhotos = (snap.landingPhotos || []).filter((p) => p.id !== photoId);
    this.saveLocalSnapshot(snap);
    const q = this.enqueueGasWrite(
      'deleteLandingPhoto',
      () => ({
        id: tempToRealPhotoIdMap.get(photoId) || photoId,
        ...(actor || {}),
      }),
      { label: 'Hapus Foto Halaman Depan', scope: 'landing_photos' }
    );
    return { snapshot: snap, ok: q.ok, error: q.error };
  },

  async saveLandingPhotosConfig(
    config: import('../types/sapadai').LandingPhotosConfig,
    actor?: { actorId: string; actorName: string; actorRole: string }
  ): Promise<{ snapshot: SapadaiStateSnapshot; ok: boolean; error?: string }> {
    const snap = this.loadLocalSnapshot();
    snap.landingPhotosConfig = {
      ...config,
      updatedAt: new Date().toISOString().slice(0, 10),
      updatedBy: actor?.actorName || config.updatedBy || 'Pengelola',
    };
    this.saveLocalSnapshot(snap);
    const q = this.enqueueGasWrite(
      'saveLandingPhotosConfig',
      {
        ...config,
        ...(actor || {}),
      },
      {
        label: 'Pengaturan Foto Halaman Depan',
        scope: 'landing_photos',
        dedupeKey: 'saveLandingPhotosConfig',
      }
    );
    return { snapshot: snap, ok: q.ok, error: q.error };
  },

  collectClientDeviceInfo(): ClientDeviceInfo {
    if (typeof navigator === 'undefined') {
      return {
        deviceName: 'Perangkat Tidak Dikenal',
        deviceType: 'desktop',
        os: 'Tidak diketahui',
        browser: 'Browser',
        platform: '',
        screenSize: '',
        isPwa: false,
        userAgent: '',
      };
    }
    const ua = String(navigator.userAgent || '');
    const uaLower = ua.toLowerCase();
    let os = 'Sistem Lainnya';
    if (/android/i.test(ua)) {
      const m = ua.match(/Android\s+([0-9.]+)/i);
      os = m ? `Android ${m[1]}` : 'Android';
    } else if (/iphone|ipad|ipod/i.test(ua)) {
      const m = ua.match(/OS\s+([0-9_]+)/i);
      os = /ipad/i.test(ua)
        ? `iPadOS${m ? ` ${m[1].replace(/_/g, '.')}` : ''}`
        : `iOS${m ? ` ${m[1].replace(/_/g, '.')}` : ''}`;
    } else if (/windows nt 10/i.test(ua)) {
      os = 'Windows 10/11';
    } else if (/windows/i.test(ua)) {
      os = 'Windows';
    } else if (/mac os x|macintosh/i.test(ua)) {
      os = 'macOS';
    } else if (/cros/i.test(ua)) {
      os = 'ChromeOS';
    } else if (/linux/i.test(ua)) {
      os = 'Linux';
    }

    let browser = 'Browser';
    if (/samsungbrowser/i.test(ua)) browser = 'Samsung Internet';
    else if (/edg\//i.test(ua) || /edga\//i.test(ua) || /edgios\//i.test(ua)) browser = 'Microsoft Edge';
    else if (/opr\//i.test(ua) || /opera/i.test(ua)) browser = 'Opera';
    else if (/firefox|fxios/i.test(ua)) browser = 'Firefox';
    else if (/crios/i.test(ua) || (/chrome/i.test(ua) && !/edg/i.test(ua))) browser = 'Google Chrome';
    else if (/safari/i.test(ua) && !/chrome|crios|android/i.test(ua)) browser = 'Safari';

    let deviceType: 'mobile' | 'tablet' | 'desktop' = 'desktop';
    if (/ipad|tablet|playbook|silk/i.test(ua) || (/android/i.test(ua) && !/mobile/i.test(ua))) {
      deviceType = 'tablet';
    } else if (/iphone|ipod|android.*mobile|windows phone|blackberry|mobile/i.test(uaLower)) {
      deviceType = 'mobile';
    }

    let modelLabel = '';
    if (/iphone/i.test(ua)) {
      modelLabel = 'iPhone';
    } else if (/ipad/i.test(ua)) {
      modelLabel = 'iPad';
    } else if (/android/i.test(ua)) {
      const m = ua.match(/Android[^;]*;\s*([^;)]+)/i);
      const rawModel = m && m[1] ? m[1].replace(/\s*Build\/.*/i, '').trim() : '';
      if (rawModel && rawModel.toUpperCase() !== 'K' && rawModel.length >= 2 && rawModel.length <= 40) {
        modelLabel = rawModel;
      } else {
        modelLabel = deviceType === 'tablet' ? 'Tablet Android' : 'HP Android';
      }
    }

    const isPwa = Boolean(
      typeof window !== 'undefined' &&
        (window.matchMedia?.('(display-mode: standalone)')?.matches ||
          (navigator as Navigator & { standalone?: boolean }).standalone === true)
    );
    const screenSize =
      typeof window !== 'undefined' && window.screen
        ? `${window.screen.width}x${window.screen.height}`
        : '';
    const platform = String(navigator.platform || '');
    const kindPrefix =
      modelLabel ||
      (deviceType === 'mobile' ? 'HP' : deviceType === 'tablet' ? 'Tablet' : 'Komputer / Laptop');
    const deviceName = `${kindPrefix} · ${browser} (${os})${isPwa ? ' [Aplikasi]' : ''}`;

    return {
      deviceName,
      deviceType,
      os,
      browser,
      platform,
      screenSize,
      isPwa,
      userAgent: ua.slice(0, 260),
    };
  },

  /**
   * Login dengan metode Nomor WA atau Email (langsung melalui Sheet Akun di GAS).
   * Khusus Super Admin, server akan selalu meminta verifikasi OTP WhatsApp 6 digit.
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
      const deviceInfo = this.collectClientDeviceInfo();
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
            deviceInfo,
          },
        }),
      });
      const json = await res.json();
      if (json?.ok && json?.requiresOtp && json?.challengeId) {
        return {
          ok: true,
          requiresOtp: true,
          challengeId: String(json.challengeId),
          maskedWa: String(json.maskedWa || '62853••••0658'),
          ttlSeconds: Number(json.ttlSeconds || 300),
          expiresAtMs: Number(json.expiresAtMs || Date.now() + 300000),
          deviceName: String(json.deviceName || deviceInfo.deviceName),
          waSent: json.waSent !== false,
          source: 'gas',
        };
      }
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
        return {
          ok: true,
          user: serverUser,
          sessionToken: json.sessionToken ? String(json.sessionToken) : undefined,
          sessionId: json.sessionId ? String(json.sessionId) : undefined,
          source: 'gas',
        };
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

  async verifySuperAdminLoginOtp(
    challengeId: string,
    otp: string
  ): Promise<LoginAuthResponse> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: false, error: 'Layanan masuk belum aktif.', source: 'gas' };
    }
    try {
      const deviceInfo = this.collectClientDeviceInfo();
      const res = await fetch(cfg.gasEndpointUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'verifySuperAdminLoginOtp',
          token: cfg.apiToken || undefined,
          payload: {
            challengeId: String(challengeId || '').trim(),
            otp: String(otp || '').replace(/\D+/g, ''),
            deviceInfo,
          },
        }),
      });
      const json = await res.json();
      if (json?.ok && json?.user && json?.sessionToken) {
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
        return {
          ok: true,
          user: serverUser,
          sessionToken: String(json.sessionToken),
          sessionId: String(json.sessionId || ''),
          deviceName: String(json.deviceName || deviceInfo.deviceName),
          source: 'gas',
        };
      }
      return {
        ok: false,
        error: json?.error || 'Kode OTP tidak valid atau sudah kedaluwarsa.',
        source: 'gas',
      };
    } catch {
      return {
        ok: false,
        error: 'Koneksi sedang terputus. Coba verifikasi OTP kembali.',
        source: 'gas',
      };
    }
  },

  async resendSuperAdminLoginOtp(challengeId: string): Promise<{
    ok: boolean;
    maskedWa?: string;
    ttlSeconds?: number;
    expiresAtMs?: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('resendSuperAdminLoginOtp', {
      challengeId: String(challengeId || '').trim(),
    });
    if (!res.ok) {
      return { ok: false, error: res.error || 'Gagal mengirim ulang OTP.' };
    }
    const d = res.data || {};
    return {
      ok: true,
      maskedWa: d.maskedWa ? String(d.maskedWa) : undefined,
      ttlSeconds: d.ttlSeconds ? Number(d.ttlSeconds) : 300,
      expiresAtMs: d.expiresAtMs ? Number(d.expiresAtMs) : Date.now() + 300000,
    };
  },

  async verifySuperAdminSession(sessionToken: string): Promise<{
    ok: boolean;
    revoked?: boolean;
    sessionId?: string;
    deviceName?: string;
    error?: string;
    networkError?: boolean;
  }> {
    const token = String(sessionToken || '').trim();
    if (!token) {
      return { ok: false, revoked: true, error: 'Token sesi Super Admin tidak ditemukan.' };
    }
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true };
    }
    try {
      const res = await fetch(cfg.gasEndpointUrl.trim(), {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'verifySuperAdminSession',
          token: cfg.apiToken || undefined,
          payload: { sessionToken: token },
        }),
      });
      const text = await res.text();
      let json: Record<string, unknown> = {};
      try {
        json = JSON.parse(text);
      } catch {
        return { ok: true, networkError: true };
      }
      if (json.ok) {
        return {
          ok: true,
          sessionId: json.sessionId ? String(json.sessionId) : undefined,
          deviceName: json.deviceName ? String(json.deviceName) : undefined,
        };
      }
      return {
        ok: false,
        revoked: Boolean(json.revoked),
        error: json.error ? String(json.error) : 'Sesi Super Admin tidak berlaku lagi.',
      };
    } catch {
      // Saat offline sementara, jangan tendang sesi aktif secara salah
      return { ok: true, networkError: true };
    }
  },

  async listSuperAdminSessions(sessionToken: string): Promise<{
    ok: boolean;
    sessions: SuperAdminSessionItem[];
    activeCount: number;
    totalCount: number;
    otpWaMasked?: string;
    revoked?: boolean;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('listSuperAdminSessions', {
      sessionToken: String(sessionToken || '').trim(),
    });
    const d = res.data || {};
    if (!res.ok) {
      return {
        ok: false,
        sessions: [],
        activeCount: 0,
        totalCount: 0,
        revoked: Boolean(d.revoked),
        error: res.error || 'Gagal memuat daftar perangkat Super Admin.',
      };
    }
    const rawList = Array.isArray(d.sessions) ? (d.sessions as SuperAdminSessionItem[]) : [];
    return {
      ok: true,
      sessions: rawList,
      activeCount: Number(d.activeCount ?? rawList.filter((s) => s.status === 'active').length),
      totalCount: Number(d.totalCount ?? rawList.length),
      otpWaMasked: d.otpWaMasked ? String(d.otpWaMasked) : '62853••••0658',
    };
  },

  async requestSuperAdminRevokeOtp(
    sessionToken: string,
    params: { targetSessionId?: string; revokeAllOthers?: boolean }
  ): Promise<{
    ok: boolean;
    challengeId?: string;
    maskedWa?: string;
    ttlSeconds?: number;
    expiresAtMs?: number;
    targetLabel?: string;
    targetCount?: number;
    revoked?: boolean;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('requestSuperAdminRevokeOtp', {
      sessionToken: String(sessionToken || '').trim(),
      targetSessionId: params.targetSessionId || '',
      revokeAllOthers: Boolean(params.revokeAllOthers),
    });
    const d = res.data || {};
    if (!res.ok) {
      return {
        ok: false,
        revoked: Boolean(d.revoked),
        error: res.error || 'Gagal mengirim OTP konfirmasi pengeluaran perangkat.',
      };
    }
    return {
      ok: true,
      challengeId: d.challengeId ? String(d.challengeId) : undefined,
      maskedWa: d.maskedWa ? String(d.maskedWa) : '62853••••0658',
      ttlSeconds: Number(d.ttlSeconds || 300),
      expiresAtMs: Number(d.expiresAtMs || Date.now() + 300000),
      targetLabel: d.targetLabel ? String(d.targetLabel) : '',
      targetCount: Number(d.targetCount || 1),
    };
  },

  async confirmSuperAdminRevokeSession(
    sessionToken: string,
    challengeId: string,
    otp: string
  ): Promise<{
    ok: boolean;
    revokedCount?: number;
    selfRevoked?: boolean;
    sessions?: SuperAdminSessionItem[];
    revoked?: boolean;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('confirmSuperAdminRevokeSession', {
      sessionToken: String(sessionToken || '').trim(),
      challengeId: String(challengeId || '').trim(),
      otp: String(otp || '').replace(/\D+/g, ''),
    });
    const d = res.data || {};
    if (!res.ok) {
      return {
        ok: false,
        revoked: Boolean(d.revoked),
        error: res.error || 'Kode OTP tidak sesuai atau gagal mengeluarkan perangkat.',
      };
    }
    return {
      ok: true,
      revokedCount: Number(d.revokedCount || 0),
      selfRevoked: Boolean(d.selfRevoked),
      sessions: Array.isArray(d.sessions) ? (d.sessions as SuperAdminSessionItem[]) : undefined,
    };
  },

  async logoutSuperAdminSession(sessionToken: string): Promise<{ ok: boolean }> {
    const token = String(sessionToken || '').trim();
    if (!token) return { ok: true };
    const res = await this.postToGasIfEnabled('logoutSuperAdminSession', {
      sessionToken: token,
    });
    return { ok: res.ok };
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
    const guard = this.checkMaintenanceWriteBlocked('saveProfile');
    if (guard.blocked) {
      return {
        snapshot: this.loadLocalSnapshot(),
        savedUser: user,
        synced: false,
        error: guard.error,
      };
    }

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
    const finalUser: UserAccount = {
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

    const flat = buildProfileFlatRecord(finalUser);
    this.enqueueGasWrite(
      'saveProfile',
      {
        ...flat,
        base64_ktp: extras?.base64Ktp || '',
        file_name_ktp: extras?.fileNameKtp || '',
        base64_wajah: extras?.base64Wajah || '',
        file_name_wajah: extras?.fileNameWajah || '',
        editor_email: extras?.editorEmail || finalUser.email || '',
      },
      {
        label: `Profil ${finalUser.namaLengkap || finalUser.id}`,
        scope: `profile:${finalUser.id.toUpperCase()}`,
        dedupeKey: `saveProfile:${finalUser.id.toUpperCase()}`,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          const json = res.data || {};
          const serverKtp = typeof json.foto_ktp_url === 'string' ? json.foto_ktp_url : '';
          const serverWajah = typeof json.foto_wajah_url === 'string' ? json.foto_wajah_url : '';
          const serverTs = typeof json.timestamp === 'string' ? json.timestamp : '';
          if (serverKtp || serverWajah || serverTs) {
            const latest = this.loadLocalSnapshot();
            const uIdx = latest.users.findIndex(
              (u) => u.id.toUpperCase() === finalUser.id.toUpperCase()
            );
            if (uIdx >= 0) {
              latest.users[uIdx] = {
                ...latest.users[uIdx],
                profil: {
                  ...latest.users[uIdx].profil,
                  profileUpdatedAt: serverTs || latest.users[uIdx].profil.profileUpdatedAt,
                  fotoKtpUrl: serverKtp || latest.users[uIdx].profil.fotoKtpUrl,
                  fotoWajahUrl: serverWajah || latest.users[uIdx].profil.fotoWajahUrl,
                },
              };
              this.saveLocalSnapshot(latest);
              emitSnapshotUpdated(latest);
            }
          }
        },
      }
    );

    return { snapshot: snap, savedUser: finalUser, synced: true };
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
   * Pembaruan & penghapusan khusus Rekening Berkah Mobile (satuan maupun massal) oleh Pengelola.
   */
  async batchUpdateBerkahMobile(
    entries: { daiId: string; rekeningBerkahMobile: string }[],
    options?: { label?: string; clearAll?: boolean; fileName?: string }
  ): Promise<{
    snapshot: SapadaiStateSnapshot;
    updated: number;
    notFound: number;
    synced: boolean;
    error?: string;
  }> {
    const snap = this.loadLocalSnapshot();
    const guard = this.checkMaintenanceWriteBlocked('batchUpdateBerkahMobile');
    if (guard.blocked) {
      return {
        snapshot: snap,
        updated: 0,
        notFound: 0,
        synced: false,
        error: guard.error,
      };
    }

    const byId = new Map<string, number>();
    snap.users.forEach((u, i) => byId.set(u.id.trim().toUpperCase(), i));

    let updated = 0;
    let notFound = 0;
    const cleanedRows: { dai_id: string; rekening_berkah_mobile: string }[] = [];
    const seenDai = new Set<string>();

    if (options?.clearAll) {
      for (let i = 0; i < snap.users.length; i++) {
        const existing = snap.users[i];
        const prevRek = String(existing.profil?.rekeningBerkahMobile || '').replace(/\D/g, '');
        if (!prevRek) continue;
        snap.users[i] = {
          ...existing,
          profil: {
            ...existing.profil,
            rekeningBerkahMobile: '',
          },
        };
        cleanedRows.push({
          dai_id: existing.id,
          rekening_berkah_mobile: '',
        });
        updated++;
      }
    } else {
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
        if (seenDai.has(cleanId)) {
          const prevIdx = cleanedRows.findIndex((r) => r.dai_id.trim().toUpperCase() === cleanId);
          if (prevIdx >= 0) cleanedRows[prevIdx].rekening_berkah_mobile = cleanRek;
        } else {
          seenDai.add(cleanId);
          cleanedRows.push({
            dai_id: existing.id,
            rekening_berkah_mobile: cleanRek,
          });
          updated++;
        }
      }
    }

    this.saveLocalSnapshot(snap);

    const cfg = this.getConfig();
    if (cfg.mode === 'gas' && cfg.gasEndpointUrl.trim() && (cleanedRows.length > 0 || options?.clearAll)) {
      const sessionQuick = readSessionActorQuick();
      const queued = this.enqueueGasWrite(
        'batchUpdateBerkahMobile',
        {
          rows: cleanedRows,
          clearAll: Boolean(options?.clearAll),
          fileName: options?.fileName || '',
          actorId: sessionQuick.userId || SUPER_ADMIN_PRIMARY_ID,
          actorRole: sessionQuick.role || 'super_admin',
        },
        {
          label: options?.label || `Rekening Berkah (${cleanedRows.length} data)`,
        }
      );
      return {
        snapshot: snap,
        updated,
        notFound,
        synced: queued.ok,
        error: queued.ok ? undefined : queued.error || 'Data belum berhasil disimpan. Silakan coba lagi.',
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
    email?: string;
    nama?: string;
  }): Promise<{
    ok: boolean;
    snapshot: SapadaiStateSnapshot;
    message: string;
    duplicateId?: string;
    duplicateNama?: string;
  }> {
    const cleanId = params.id.trim().toUpperCase();
    const cleanWa = normalizeWhatsApp(params.wa);
    const cleanPass = cleanPlainText(params.password);
    const hasEmailParam = params.email !== undefined;
    const cleanEmail = hasEmailParam ? cleanPlainText(params.email).toLowerCase() : undefined;
    const snap = this.loadLocalSnapshot();
    const actor = readCurrentActorMeta(snap);

    const idx = snap.users.findIndex((u) => u.id.toUpperCase() === cleanId);
    const cached = this.loadCachedAccounts();
    const cIdx = cached.findIndex((r) => r.id.toUpperCase() === cleanId);

    const prevWa = normalizeWhatsApp(
      (cIdx >= 0 ? cached[cIdx].wa : '') || (idx >= 0 ? snap.users[idx].whatsapp : '')
    );
    const prevEmail =
      (cIdx >= 0 ? cached[cIdx].email : '') || (idx >= 0 ? snap.users[idx].email || '' : '');
    const prevPass = cIdx >= 0 ? cleanPlainText(cached[cIdx].password) : '';
    const targetName =
      params.nama?.trim() ||
      (idx >= 0 ? snap.users[idx].namaLengkap : '') ||
      (cIdx >= 0 ? cached[cIdx].nama : '') ||
      cleanId;

    // 1. Validasi cepat nomor WA ganda di cache lokal sebelum mengirim ke server
    if (cleanWa) {
      const dupInCache = cached.find(
        (r) => r.id.trim().toUpperCase() !== cleanId && normalizeWhatsApp(r.wa) === cleanWa
      );
      if (dupInCache) {
        return {
          ok: false,
          snapshot: snap,
          duplicateId: dupInCache.id,
          duplicateNama: dupInCache.nama,
          message: `Nomor WhatsApp ${cleanWa} sudah digunakan oleh akun ${dupInCache.nama || dupInCache.id} (${dupInCache.id}). Ubah dulu nomor WA akun tersebut agar tidak terjadi data ganda.`,
        };
      }
      const dupInSnap = snap.users.find(
        (u) => u.id.trim().toUpperCase() !== cleanId && normalizeWhatsApp(u.whatsapp) === cleanWa
      );
      if (dupInSnap) {
        return {
          ok: false,
          snapshot: snap,
          duplicateId: dupInSnap.id,
          duplicateNama: dupInSnap.namaLengkap,
          message: `Nomor WhatsApp ${cleanWa} sudah digunakan oleh akun ${dupInSnap.namaLengkap || dupInSnap.id} (${dupInSnap.id}). Ubah dulu nomor WA akun tersebut agar tidak terjadi data ganda.`,
        };
      }
    }

    // 2. Kirim sinkron ke GAS agar validasi LockService & anti-duplikat WA di server selalu ditegakkan
    const cfg = this.getConfig();
    if (cfg.gasEndpointUrl.trim()) {
      const res = await this.postToGasIfEnabled('adminUpdateAccount', {
        id: cleanId,
        nama: targetName,
        wa: cleanWa,
        email: cleanEmail,
        password: cleanPass,
        actor,
      });
      if (!res.ok) {
        return {
          ok: false,
          snapshot: snap,
          duplicateId: res.data?.duplicateId ? String(res.data.duplicateId) : undefined,
          duplicateNama: res.data?.duplicateNama ? String(res.data.duplicateNama) : undefined,
          message:
            String((res.data && res.data.error) || res.error || 'Gagal menyimpan perubahan akun.'),
        };
      }
    }

    // 3. Hanya perbarui snapshot & cache lokal setelah server menyetujui
    if (idx >= 0) {
      snap.users[idx] = {
        ...snap.users[idx],
        whatsapp: cleanWa,
        ...(hasEmailParam ? { email: cleanEmail || '' } : {}),
        passwordUpdatedAt: new Date().toISOString().slice(0, 10),
      };
    }

    if (cIdx >= 0) {
      cached[cIdx] = {
        ...cached[cIdx],
        wa: cleanWa,
        ...(hasEmailParam ? { email: cleanEmail || '' } : {}),
        password: cleanPass || cached[cIdx].password,
        updatedAt: nowTimestampWita(),
        hasDefaultPassword: isPlaceholderPassword(cleanPass || cached[cIdx].password),
      };
      this.saveCachedAccounts(cached);
    }

    const changeParts: string[] = [];
    const beforeObj: Record<string, string> = {};
    const afterObj: Record<string, string> = {};
    if (prevWa !== cleanWa) {
      changeParts.push(`WA: ${prevWa || '(kosong)'} → ${cleanWa}`);
      beforeObj.wa = prevWa || '(kosong)';
      afterObj.wa = cleanWa;
    }
    if (hasEmailParam && prevEmail.trim().toLowerCase() !== (cleanEmail || '')) {
      changeParts.push(`Email: ${prevEmail || '(kosong)'} → ${cleanEmail || '(kosong)'}`);
      beforeObj.email = prevEmail || '(kosong)';
      afterObj.email = cleanEmail || '(kosong)';
    }
    if (cleanPass && cleanPass !== prevPass) {
      changeParts.push(`Kata Sandi: ${prevPass || '(default/kosong)'} → ${cleanPass}`);
      beforeObj.kata_sandi = prevPass || '(default/kosong)';
      afterObj.kata_sandi = cleanPass;
    }

    pushLocalActivity(snap, {
      ...actor,
      module: 'Kelola Akun',
      action: 'EDIT',
      targetId: cleanId,
      summary:
        changeParts.length > 0
          ? `${actor.actorName || 'Super Admin'} mengubah akun ${targetName} (${cleanId}): ${changeParts.join(' | ')}`
          : `${actor.actorName || 'Super Admin'} memperbarui akun ${targetName} (${cleanId})`,
      beforeJson: JSON.stringify(beforeObj),
      afterJson: JSON.stringify(afterObj),
      status: 'BERHASIL',
      waInfo: cleanWa,
    });
    this.saveLocalSnapshot(snap);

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
     SUPER ADMIN: RIWAYAT IMPOR, PENCATATAN & PEMULIHAN DATA (ROLLBACK)
     ========================================================================== */

  async listRollbackBatches(
    actor?: { actorId?: string; actorName?: string; actorRole?: string },
    limit = 150
  ): Promise<{ ok: boolean; items: RollbackBatchItem[]; error?: string }> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return { ok: true, items: [] };
    }
    const res = await this.postToGasIfEnabled('listRollbackBatches', {
      limit,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      return { ok: true, items: res.data.items as RollbackBatchItem[] };
    }
    return {
      ok: false,
      items: [],
      error: res.error || 'Gagal memuat riwayat impor & pencatatan.',
    };
  },

  async getRollbackBatchDetail(
    batchId: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; detail?: RollbackBatchDetail; error?: string }> {
    const res = await this.postToGasIfEnabled('getRollbackBatchDetail', {
      batchId,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.detail) {
      return { ok: true, detail: res.data.detail as RollbackBatchDetail };
    }
    return {
      ok: false,
      error: res.error || 'Gagal memuat rincian riwayat pemulihan.',
    };
  },

  async rollbackImportBatch(
    batchId: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<RollbackResult> {
    const res = await this.postToGasIfEnabled('rollbackImportBatch', {
      batchId,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        batchId: String(res.data.batchId || batchId),
        deletedCount: Number(res.data.deletedCount || 0),
        restoredCount: Number(res.data.restoredCount || 0),
        reinsertedCount: Number(res.data.reinsertedCount || 0),
        restoreSummary: String(res.data.restoreSummary || ''),
        restoredAt: String(res.data.restoredAt || ''),
        restoredBy: String(res.data.restoredBy || ''),
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal mengembalikan data ke kondisi semula.',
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
    const guard = this.checkMaintenanceWriteBlocked('saveKinerjaLaporan');
    if (guard.blocked) {
      return { ok: false, error: guard.error };
    }

    const nowTs = nowTimestampWita();
    const optimisticId = `LAP-${Date.now()}`;
    const optimisticRecord: KinerjaReportRecord = {
      timestamp: nowTs,
      kode_laporan: `${payload.id_pengguna}-${payload.bulan_laporan}`,
      id_laporan: optimisticId,
      bulan_laporan: payload.bulan_laporan,
      id_pengguna: payload.id_pengguna,
      nama_dai: payload.nama_dai,
      amanah: payload.amanah,
      upload_persetujuan: payload.existing_file_urls || '',
      a1_jml: payload.a1_jml,
      a1_rincian: payload.a1_rincian,
      a2_jml: payload.a2_jml,
      a2_rincian: payload.a2_rincian,
      a3_jml: payload.a3_jml,
      a3_rincian: payload.a3_rincian,
      a4_jml: payload.a4_jml,
      a4_rincian: payload.a4_rincian,
      a5_jml: payload.a5_jml,
      a5_rincian: payload.a5_rincian,
      waktu_berkantor_jam: payload.waktu_berkantor_jam,
      sharing_dai_jml: payload.sharing_dai_jml,
      sharing_dai_rincian: payload.sharing_dai_rincian,
      c1_halaqah: payload.c1_halaqah,
      c1_peserta: payload.c1_peserta,
      c1_aktif: payload.c1_aktif,
      c1_rincian: payload.c1_rincian,
      c2_dirosa_halaqah: payload.c2_dirosa_halaqah,
      c2_dirosa_peserta: payload.c2_dirosa_peserta,
      c2_dirosa_aktif: payload.c2_dirosa_aktif,
      c2_tahsin_halaqah: payload.c2_tahsin_halaqah,
      c2_tahsin_peserta: payload.c2_tahsin_peserta,
      c2_tahsin_aktif: payload.c2_tahsin_aktif,
      c2_total_halaqah: payload.c2_total_halaqah,
      c2_total_peserta: payload.c2_total_peserta,
      c2_total_aktif: payload.c2_total_aktif,
      c2_rincian: payload.c2_rincian,
      khotbah_jumat: payload.khotbah_jumat,
      taklim_tablig: payload.taklim_tablig,
      silaturahmi_internal_jml: payload.silaturahmi_internal_jml,
      silaturahmi_internal_rincian: payload.silaturahmi_internal_rincian,
      silaturahmi_eksternal_jml: payload.silaturahmi_eksternal_jml,
      silaturahmi_eksternal_rincian: payload.silaturahmi_eksternal_rincian,
      kegiatan_lainnya: payload.kegiatan_lainnya,
      marhalah: payload.marhalah,
      nama_murabbi: payload.nama_murabbi,
      wa_murabbi: payload.wa_murabbi,
      ketidakhadiran_tarbiyah: payload.ketidakhadiran_tarbiyah,
      nama_pimpinan: payload.nama_pimpinan,
      jabatan_pimpinan: payload.jabatan_pimpinan,
      wa_pimpinan: payload.wa_pimpinan,
      evaluasi_pribadi: payload.evaluasi_pribadi,
      tantangan_kategori: payload.tantangan_kategori,
      tantangan_judul: payload.tantangan_judul,
      tantangan_uraian: payload.tantangan_uraian,
      kisah_kategori: payload.kisah_kategori,
      kisah_judul: payload.kisah_judul,
      kisah_uraian: payload.kisah_uraian,
    };

    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl.trim()) {
      return {
        ok: true,
        id_laporan: optimisticId,
        upload_persetujuan: payload.existing_file_urls || '',
        record: optimisticRecord,
        message: `Laporan bulan ${payload.bulan_laporan} tersimpan di mode lokal.`,
      };
    }

    // Kirim langsung & tunggu konfirmasi server (dengan 1x retry otomatis) agar unggahan foto persetujuan
    // benar-benar masuk ke Google Drive dan tidak pernah hilang jika pengguna menutup browser HP.
    let res = await this.postToGasIfEnabled('saveKinerjaLaporan', payload);
    if (!res.ok && !(res.data && res.data.maintenanceBlocked)) {
      await new Promise((r) => window.setTimeout(r, 1500));
      res = await this.postToGasIfEnabled('saveKinerjaLaporan', payload);
    }

    if (!res.ok) {
      return {
        ok: false,
        error:
          res.error ||
          'Gagal mengirim laporan & foto ke server. Isian Anda tetap tersimpan di draf—silakan tekan Kirim kembali.',
      };
    }

    const serverData = (res.data || {}) as Record<string, unknown>;
    const savedRecord = (serverData.record as KinerjaReportRecord | undefined) || {
      ...optimisticRecord,
      id_laporan: String(serverData.id_laporan || optimisticId),
      upload_persetujuan: String(
        serverData.upload_persetujuan || payload.existing_file_urls || ''
      ),
    };

    emitDomainSyncUpdated({
      type: 'kinerja_report',
      record: savedRecord,
    });

    return {
      ok: true,
      id_laporan: String(serverData.id_laporan || savedRecord.id_laporan || optimisticId),
      upload_persetujuan: String(
        serverData.upload_persetujuan || savedRecord.upload_persetujuan || payload.existing_file_urls || ''
      ),
      record: savedRecord,
      message: String(
        serverData.message || `Laporan bulan ${payload.bulan_laporan} berhasil dikirim dan tersimpan.`
      ),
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
    const guard = this.checkMaintenanceWriteBlocked('saveKinerjaConfig');
    if (guard.blocked) {
      return { ok: false, error: guard.error };
    }

    const cached = this.loadCachedKinerjaInit();
    const nextAllBulan = payload.allBulan || cached?.allBulan || [];
    const nextBulan = nextAllBulan
      .filter((b) => String(b.status || '').toLowerCase() === 'aktif')
      .map((b) => b.nama_bulan);
    const optimisticData: KinerjaInitData = {
      bulan: nextBulan.length > 0 ? nextBulan : cached?.bulan || [],
      allBulan: nextAllBulan,
      amanah: payload.amanah || cached?.amanah || [],
      config: payload.config || cached?.config || {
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
        insidentilUserIds: payload.insidentilUserIds || [],
        jadwal: [],
        min_uraian_chars: 50,
      },
      serverTimeWita: new Date().toISOString(),
    };
    try {
      localStorage.setItem('sapadai_kinerja_init_v1', JSON.stringify(optimisticData));
    } catch {
      // ignore
    }

    this.enqueueGasWrite('saveKinerjaConfig', payload, {
      label: 'Pengaturan Jadwal & Laporan Kinerja',
      scope: 'kinerja_init',
      dedupeKey: 'saveKinerjaConfig',
      onSuccess: (res, ctx) => {
        if (ctx.hasMorePendingInScope) return;
        if (res.ok && res.data) {
          const data: KinerjaInitData = {
            bulan: Array.isArray(res.data.bulan) ? (res.data.bulan as string[]) : optimisticData.bulan,
            allBulan: Array.isArray(res.data.allBulan)
              ? (res.data.allBulan as KinerjaMonthItem[])
              : optimisticData.allBulan,
            amanah: Array.isArray(res.data.amanah)
              ? (res.data.amanah as string[])
              : optimisticData.amanah,
            config: (res.data.config as KinerjaConfig) || optimisticData.config,
            serverTimeWita: String(res.data.serverTimeWita || new Date().toISOString()),
          };
          try {
            localStorage.setItem('sapadai_kinerja_init_v1', JSON.stringify(data));
          } catch {
            // ignore
          }
          emitDomainSyncUpdated({ type: 'kinerja_init', data });
        }
      },
    });

    return { ok: true, data: optimisticData };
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
    const q = this.enqueueGasWrite(
      'saveKinerjaScoringConfig',
      {
        config: normalizedLocal,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: 'Bobot Penilaian & Tarif Kafalah',
        scope: 'scoring_config',
        dedupeKey: 'saveKinerjaScoringConfig',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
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

            if (serverHasTariff && serverHasRincianFlag && tariffMapsPreserved) {
              try {
                localStorage.removeItem('sapadai_kafalah_tariff_override_v1');
                localStorage.setItem(
                  'sapadai_kinerja_scoring_config_v1',
                  JSON.stringify(normalizedServer)
                );
              } catch {
                // ignore
              }
              emitDomainSyncUpdated({ type: 'scoring_config', config: normalizedServer });
            } else {
              const mergedPreserved = normalizeKinerjaScoringConfig({
                ...serverCfg,
                kafalahTariff: normalizedLocal.kafalahTariff,
              });
              try {
                localStorage.setItem(
                  'sapadai_kafalah_tariff_override_v1',
                  JSON.stringify(normalizedLocal.kafalahTariff)
                );
                localStorage.setItem(
                  'sapadai_kinerja_scoring_config_v1',
                  JSON.stringify(mergedPreserved)
                );
              } catch {
                // ignore
              }
              emitDomainSyncUpdated({ type: 'scoring_config', config: mergedPreserved });
            }
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, config: normalizedLocal, error: q.error };
    }
    return { ok: true, config: normalizedLocal, backendNeedsRedeploy: false };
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
    const q = this.enqueueGasWrite(
      'saveDriveFolders',
      {
        folders,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Pengaturan Folder Arsip',
        scope: 'drive_folders',
        dedupeKey: 'saveDriveFolders',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.folders)) {
            try {
              localStorage.setItem(
                'sapadai_drive_folders_v1',
                JSON.stringify(res.data.folders as DriveFolderEntry[])
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, folders, error: q.error };
    }
    return { ok: true, folders };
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
    const guard = this.checkMaintenanceWriteBlocked('saveKinerjaVerifikasi');
    if (guard.blocked) {
      return { ok: false, error: guard.error };
    }

    const optimisticRec: KinerjaVerifikasiRecord = {
      timestamp: nowTimestampWita(),
      id_verifikator: payload.id_verifikator,
      nama_verifikator: payload.nama_verifikator,
      bulan_laporan: payload.bulan_laporan,
      id_dai: payload.id_dai,
      id_laporan: payload.id_laporan,
      status: payload.status,
      catatan: payload.catatan,
    };

    try {
      const prev = this.loadCachedKinerjaVerifikasi();
      localStorage.setItem('sapadai_kinerja_verifikasi_v1', JSON.stringify([...prev, optimisticRec]));
    } catch {
      // ignore
    }

    this.enqueueGasWrite('saveKinerjaVerifikasi', payload, {
      label: `Verifikasi ${payload.nama_dai || payload.id_dai} (${payload.status})`,
      scope: `verif:${payload.id_laporan || payload.id_dai}:${payload.bulan_laporan}`,
      dedupeKey: `verif:${payload.id_laporan || payload.id_dai}:${payload.bulan_laporan}`,
      onSuccess: (res, ctx) => {
        if (ctx.hasMorePendingInScope) return;
        if (res.ok && res.data && res.data.record) {
          const rec = res.data.record as KinerjaVerifikasiRecord;
          try {
            const prev = this.loadCachedKinerjaVerifikasi().filter(
              (r) =>
                !(
                  r.id_laporan === rec.id_laporan &&
                  r.bulan_laporan === rec.bulan_laporan &&
                  r.id_dai === rec.id_dai &&
                  r.status === rec.status &&
                  r.catatan === rec.catatan
                )
            );
            localStorage.setItem('sapadai_kinerja_verifikasi_v1', JSON.stringify([...prev, rec]));
          } catch {
            // ignore
          }
          emitDomainSyncUpdated({ type: 'kinerja_verifikasi', record: rec });
        }
      },
    });

    return { ok: true, record: optimisticRec };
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
    const q = this.enqueueGasWrite(
      'saveVerifikatorAssignments',
      {
        assignments,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Pembagian Verifikator Laporan',
        scope: 'verifikator_assignments',
        dedupeKey: 'saveVerifikatorAssignments',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.assignments)) {
            try {
              localStorage.setItem(
                'sapadai_verifikator_assignments_v1',
                JSON.stringify(res.data.assignments as VerifikatorAssignment[])
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return { ok: false, assignments, error: q.error };
    }
    return { ok: true, assignments };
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
    payload: Omit<AdminAccount, 'id' | 'role'> & { id?: string; role?: AdminAccount['role'] },
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; admin?: AdminAccount; admins: AdminAccount[]; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('saveAdmin');
    if (guard.blocked) {
      return { ok: false, admins: loadCachedAdminsSafe(), error: guard.error };
    }

    const existingList = loadCachedAdminsSafe();
    const optimisticId = payload.id || `ADM-${String(existingList.length + 1).padStart(3, '0')}`;
    const resolvedRole: AdminAccount['role'] =
      payload.role === 'pj_transfer'
        ? 'pj_transfer'
        : payload.role === 'admin_viewer'
          ? 'admin_viewer'
          : payload.gender === 'P'
            ? 'admin_muslimah'
            : 'admin';
    const isViewer = resolvedRole === 'admin_viewer';
    const resolvedAllowedMenus = isViewer
      ? Array.isArray(payload.allowedMenus) && payload.allowedMenus.length > 0
        ? payload.allowedMenus
        : (['laporan', 'kisah_cerita'] as AdminAccount['allowedMenus'])
      : undefined;
    const resolvedGenderScope: 'ALL' | 'L' | 'P' | undefined = isViewer
      ? payload.genderScope === 'L' || payload.genderScope === 'P'
        ? payload.genderScope
        : 'ALL'
      : undefined;
    const optimisticAdmin: AdminAccount = {
      ...payload,
      id: optimisticId,
      role: resolvedRole,
      readOnly: isViewer,
      allowedMenus: resolvedAllowedMenus,
      genderScope: resolvedGenderScope,
      updatedAt: nowTimestampWita(),
    };
    const nextList = [...existingList];
    const idx = nextList.findIndex((a) => a.id === optimisticId);
    if (idx >= 0) nextList[idx] = optimisticAdmin;
    else nextList.push(optimisticAdmin);

    try {
      localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(nextList));
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    this.saveLocalSnapshot({ ...snap, admins: nextList });

    this.enqueueGasWrite(
      'saveAdmin',
      {
        ...payload,
        role: resolvedRole,
        readOnly: isViewer,
        allowedMenus: resolvedAllowedMenus,
        genderScope: resolvedGenderScope,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: `Admin ${payload.nama || optimisticId}`,
        scope: 'admins',
        dedupeKey: payload.id ? `saveAdmin:${payload.id}` : undefined,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.admins)) {
            const list = res.data.admins as AdminAccount[];
            try {
              localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(list));
            } catch {
              // ignore
            }
            const latest = this.loadLocalSnapshot();
            const nextSnap: SapadaiStateSnapshot = { ...latest, admins: list };
            this.saveLocalSnapshot(nextSnap);
            emitSnapshotUpdated(nextSnap);
          }
        },
      }
    );

    return { ok: true, admin: optimisticAdmin, admins: nextList };
  },

  async deleteAdmin(
    id: string,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; admins: AdminAccount[]; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('deleteAdmin');
    if (guard.blocked) {
      return { ok: false, admins: loadCachedAdminsSafe(), error: guard.error };
    }

    const nextList = loadCachedAdminsSafe().filter((a) => a.id !== id);
    try {
      localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(nextList));
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    this.saveLocalSnapshot({ ...snap, admins: nextList });

    this.enqueueGasWrite(
      'deleteAdmin',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Hapus Data Admin',
        scope: 'admins',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.admins)) {
            const list = res.data.admins as AdminAccount[];
            try {
              localStorage.setItem('sapadai_admins_cache_v1', JSON.stringify(list));
            } catch {
              // ignore
            }
            const latest = this.loadLocalSnapshot();
            const nextSnap: SapadaiStateSnapshot = { ...latest, admins: list };
            this.saveLocalSnapshot(nextSnap);
            emitSnapshotUpdated(nextSnap);
          }
        },
      }
    );

    return { ok: true, admins: nextList };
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
    const guard = this.checkMaintenanceWriteBlocked('saveKelompokDai');
    if (guard.blocked) {
      return { ok: false, items: this.getCachedKelompokDai(), error: guard.error };
    }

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

    const existingIdx = localList.findIndex((x) => x.id === optimistic.id);
    if (existingIdx >= 0) localList[existingIdx] = optimistic;
    else localList.push(optimistic);
    try {
      localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    this.saveLocalSnapshot({ ...snap, kelompokDai: localList });

    this.enqueueGasWrite(
      'saveKelompokDai',
      {
        kelompok: {
          ...cleanInput,
          id: cleanInput.id || '',
        },
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: `Kelompok ${cleanInput.namaKelompok}`,
        scope: 'kelompok',
        dedupeKey: cleanInput.id ? `kelompok:${cleanInput.id}` : undefined,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.items)) {
            const items = res.data.items.map((x: Record<string, unknown>) =>
              normalizeKelompokDai(x)
            );
            try {
              localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(items));
            } catch {
              // ignore
            }
            const latest = this.loadLocalSnapshot();
            this.saveLocalSnapshot({ ...latest, kelompokDai: items });
            emitDomainSyncUpdated({ type: 'kelompok', items });
          }
        },
      }
    );

    return { ok: true, item: optimistic, items: localList };
  },

  async deleteKelompokDai(
    id: string,
    actor?: { actorId?: string; actorName?: string }
  ): Promise<{ ok: boolean; items: KelompokDai[]; error?: string }> {
    const guard = this.checkMaintenanceWriteBlocked('deleteKelompokDai');
    if (guard.blocked) {
      return { ok: false, items: this.getCachedKelompokDai(), error: guard.error };
    }

    const localList = this.getCachedKelompokDai().filter((x) => x.id !== id);
    try {
      localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(localList));
    } catch {
      // ignore
    }
    const snap = this.loadLocalSnapshot();
    this.saveLocalSnapshot({ ...snap, kelompokDai: localList });

    this.enqueueGasWrite(
      'deleteKelompokDai',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Super Admin',
      },
      {
        label: 'Hapus Kelompok Dai',
        scope: 'kelompok',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data && Array.isArray(res.data.items)) {
            const items = res.data.items.map((x: Record<string, unknown>) =>
              normalizeKelompokDai(x)
            );
            try {
              localStorage.setItem('sapadai_kelompok_dai_cache_v1', JSON.stringify(items));
            } catch {
              // ignore
            }
            const latest = this.loadLocalSnapshot();
            this.saveLocalSnapshot({ ...latest, kelompokDai: items });
            emitDomainSyncUpdated({ type: 'kelompok', items });
          }
        },
      }
    );

    return { ok: true, items: localList };
  },

  /* ==========================================================================
     WHATSAPP HUB (WAPISENDER LIVE PROXY & AUDIT GRUP 19_WA_Grup_Aturan)
     ========================================================================== */

  async waGetStatus(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    sessionId?: string;
  }): Promise<WaDeviceStatusResponse & { sessionId?: string; quota?: { used: number; max: number } }> {
    const res = await this.postToGasIfEnabled('waGetStatus', {
      sessionId: actor?.sessionId || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        connected: Boolean(res.data.connected),
        status: String(res.data.status || (res.data.connected ? 'connected' : 'disconnected')),
        sessionId: String(res.data.sessionId || ''),
        phone: String(res.data.phone || ''),
        pushName: String(res.data.pushName || res.data.deviceName || ''),
        platform: String(res.data.platform || ''),
        battery: res.data.battery !== undefined && res.data.battery !== null ? Number(res.data.battery) : null,
        groupCount: res.data.groupCount !== undefined && res.data.groupCount !== null ? Number(res.data.groupCount) : undefined,
        availableDevices: Array.isArray(res.data.availableDevices)
          ? (res.data.availableDevices as WaDeviceListItem[])
          : undefined,
        quota: res.data.quota as { used: number; max: number } | undefined,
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

  async waListDevices(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    configured?: boolean;
    devices: WaDeviceItem[];
    quota?: { used: number; max: number };
    activeSessionId?: string;
    gatewayMeta?: WaGatewayMeta;
    message?: string;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waListDevices', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        configured: res.data.configured !== false,
        devices: Array.isArray(res.data.devices) ? (res.data.devices as WaDeviceItem[]) : [],
        quota: res.data.quota as { used: number; max: number } | undefined,
        activeSessionId: String(res.data.activeSessionId || ''),
        gatewayMeta: res.data.gatewayMeta as WaGatewayMeta | undefined,
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, devices: [], error: res.error || 'Gagal mengambil daftar perangkat WAGate.' };
  },

  async waStartSession(params: {
    sessionId?: string;
    name?: string;
    phoneNumber?: string;
    setAsActive?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    sessionId?: string;
    name?: string;
    status?: string;
    connected?: boolean;
    qrCode?: string;
    qrImage?: string;
    pairingCode?: string;
    message?: string;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waStartSession', {
      sessionId: params.sessionId || '',
      name: params.name || '',
      phoneNumber: params.phoneNumber ? normalizeWhatsApp(params.phoneNumber) : '',
      setAsActive: params.setAsActive !== false,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        sessionId: String(res.data.sessionId || ''),
        name: String(res.data.name || ''),
        status: String(res.data.status || ''),
        connected: Boolean(res.data.connected),
        qrCode: String(res.data.qrCode || res.data.qrImage || ''),
        qrImage: String(res.data.qrImage || res.data.qrCode || ''),
        pairingCode: String(res.data.pairingCode || ''),
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, error: res.error || 'Gagal memulai sesi perangkat WA.' };
  },

  async waSetActiveSession(
    sessionId: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; sessionId?: string; message?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waSetActiveSession', {
      sessionId,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        sessionId: String(res.data.sessionId || sessionId),
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return { ok: false, error: res.error || 'Gagal mengganti perangkat aktif.' };
  },

  async waDeviceUpdate(params: {
    sessionId: string;
    name?: string;
    webhookUrl?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waDeviceUpdate', {
      sessionId: params.sessionId,
      name: params.name,
      webhookUrl: params.webhookUrl,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return {
      ok: Boolean(res.ok && res.data?.ok),
      error: String(res.data?.error || res.error || ''),
    };
  },

  async waGetDeviceSettings(
    sessionId?: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; settings?: WaDeviceSettings; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetDeviceSettings', {
      sessionId: sessionId || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const s = (res.data.settings || {}) as Partial<WaDeviceSettings>;
      return {
        ok: true,
        settings: {
          autoRead: Boolean(s.autoRead),
          typingIndicator: Boolean(s.typingIndicator),
          alwaysOnline: Boolean(s.alwaysOnline),
        },
      };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal memuat pengaturan perangkat WA.') };
  },

  async waSaveDeviceSettings(params: {
    sessionId?: string;
    autoRead?: boolean;
    typingIndicator?: boolean;
    alwaysOnline?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; settings?: WaDeviceSettings; error?: string }> {
    const res = await this.postToGasIfEnabled('waSaveDeviceSettings', {
      sessionId: params.sessionId || '',
      autoRead: params.autoRead,
      typingIndicator: params.typingIndicator,
      alwaysOnline: params.alwaysOnline,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Super Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return { ok: true, settings: res.data.settings as WaDeviceSettings };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal menyimpan pengaturan perangkat WA.') };
  },

  async waGetQr(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
    sessionId?: string;
    name?: string;
  }): Promise<WaQrResponse> {
    const res = await this.postToGasIfEnabled('waGetQr', {
      sessionId: actor?.sessionId || '',
      name: actor?.name || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.data) {
      return {
        ok: Boolean(res.data.ok),
        connected: Boolean(res.data.connected),
        status: String(res.data.status || ''),
        qrImage: String(res.data.qrImage || res.data.qrCode || ''),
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
    return { ok: false, error: res.error || 'Gagal mengambil QR Code dari WAGate.' };
  },

  async waRequestPairingCode(
    phone: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string; name?: string }
  ): Promise<WaPairingCodeResponse> {
    const res = await this.postToGasIfEnabled('waRequestPairingCode', {
      phone: normalizeWhatsApp(phone),
      phoneNumber: normalizeWhatsApp(phone),
      sessionId: actor?.sessionId || '',
      name: actor?.name || '',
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
    return { ok: false, error: res.error || 'Gagal meminta kode 8 digit.' };
  },

  async waDeviceAction(
    command: 'reconnect' | 'logout' | 'delete',
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string }
  ): Promise<{ ok: boolean; message?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waDeviceAction', {
      command,
      sessionId: actor?.sessionId || '',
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

  /* ==========================================================================
     CEK NOMOR WA AKTIF (SINGLE & BULK) + OBROLAN WA + BROADCAST + HAK AKSES ADMIN
     ========================================================================== */

  async waCheckNumber(params: {
    phone?: string;
    phones?: string[];
    sessionId?: string;
    forceRefresh?: boolean;
  }): Promise<{
    ok: boolean;
    gatewayConnected: boolean;
    checked: boolean;
    isRegistered: boolean | null;
    result: WaCheckNumberResult | null;
    results: WaCheckNumberResult[];
    message?: string;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waCheckNumber', {
      phone: params.phone || '',
      phones: params.phones,
      sessionId: params.sessionId || '',
      forceRefresh: Boolean(params.forceRefresh),
    });
    if (res.data) {
      const results = Array.isArray(res.data.results)
        ? (res.data.results as WaCheckNumberResult[])
        : [];
      return {
        ok: Boolean(res.data.ok),
        gatewayConnected: Boolean(res.data.gatewayConnected),
        checked: Boolean(res.data.checked),
        isRegistered:
          res.data.isRegistered === true
            ? true
            : res.data.isRegistered === false
              ? false
              : null,
        result: (res.data.result as WaCheckNumberResult) || results[0] || null,
        results,
        message: String(res.data.message || ''),
        error: res.data.error ? String(res.data.error) : res.error,
      };
    }
    return {
      ok: false,
      gatewayConnected: false,
      checked: false,
      isRegistered: null,
      result: null,
      results: [],
      error: res.error || 'Gagal memeriksa keaktifan nomor WhatsApp.',
    };
  },

  async waChatList(params: {
    sessionId?: string;
    filter?: 'all' | 'unread' | 'groups' | 'archived';
    search?: string;
    page?: number;
    pageSize?: number;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    sessionId?: string;
    items: WaChatListItem[];
    total: number;
    hasMore: boolean;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waChatList', {
      sessionId: params.sessionId || '',
      filter: params.filter || 'all',
      search: params.search || '',
      page: params.page || 1,
      pageSize: params.pageSize || 50,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const rawItems = Array.isArray(res.data.items) ? (res.data.items as Record<string, unknown>[]) : [];
      const toFlag = (v: unknown): boolean => v === true || v === 1 || v === '1' || v === 'true';
      const items: WaChatListItem[] = rawItems.map((it) => {
        const jid = String(it.jid || it.chatJid || it.chat_jid || it.id || '');
        const rawTs =
          it.lastTimestampMs ??
          it.last_message_ts ??
          it.lastMessageTs ??
          it.lastMessageAt ??
          it.last_message_at ??
          it.timestamp ??
          it.updatedAt ??
          it.updated_at ??
          0;
        const numTs = Number(rawTs);
        const tsMs =
          Number.isFinite(numTs) && numTs > 0
            ? numTs < 1e12
              ? numTs * 1000
              : numTs
            : rawTs
              ? Date.parse(String(rawTs)) || 0
              : 0;
        return {
          jid,
          name: String(
            it.name || it.pushName || it.push_name || it.subject || jid.split('@')[0] || 'Kontak WA'
          ),
          phone: String(it.phone || (jid.includes('@s.whatsapp.net') ? jid.split('@')[0] : '')),
          isGroup: toFlag(it.isGroup ?? it.is_group) || jid.endsWith('@g.us'),
          unreadCount: Number(it.unreadCount ?? it.unread_count ?? 0),
          lastMessage: String(
            it.lastMessage ?? it.last_message ?? it.lastMessageText ?? it.last_message_text ?? it.preview ?? ''
          ),
          lastMessageType: String(it.lastMessageType ?? it.last_message_type ?? it.msg_type ?? ''),
          lastMessageAt: String(it.lastMessageAt ?? it.last_message_at ?? it.updatedAt ?? it.updated_at ?? ''),
          lastTimestampMs: tsMs,
          isPinned: toFlag(it.isPinned ?? it.is_pinned),
          isArchived: toFlag(it.isArchived ?? it.is_archived),
          isMuted: toFlag(it.isMuted ?? it.is_muted),
          avatarUrl: String(
            it.avatarUrl || it.avatar_url || it.profilePicUrl || it.profile_pic_url || it.avatar || ''
          ),
        };
      });
      return {
        ok: true,
        sessionId: String(res.data.sessionId || params.sessionId || ''),
        items,
        total: Number(res.data.total || items.length),
        hasMore: Boolean(res.data.hasMore),
      };
    }
    return {
      ok: false,
      items: [],
      total: 0,
      hasMore: false,
      error: String(res.data?.error || res.error || 'Gagal memuat daftar obrolan WA.'),
    };
  },

  async waChatMessages(params: {
    sessionId?: string;
    jid: string;
    limit?: number;
    beforeId?: number;
    search?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    items: WaChatMessageItem[];
    hasMore: boolean;
    oldestId: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waChatMessages', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      limit: params.limit || 80,
      beforeId: params.beforeId || 0,
      search: params.search || '',
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const rawItems = Array.isArray(res.data.items) ? (res.data.items as Record<string, unknown>[]) : [];
      const toFlag = (v: unknown): boolean => v === true || v === 1 || v === '1' || v === 'true';
      const items: WaChatMessageItem[] = rawItems.map((m) => {
        const rawTs = m.timestampMs ?? m.timestamp_ms ?? m.timestamp ?? m.createdAt ?? m.created_at ?? 0;
        const numTs = Number(rawTs);
        const tsMs =
          Number.isFinite(numTs) && numTs > 0
            ? numTs < 1e12
              ? numTs * 1000
              : numTs
            : rawTs
              ? Date.parse(String(rawTs)) || 0
              : 0;
        const msgId = String(m.msg_id || m.messageId || m.msgId || m.waMessageId || m.id || '');

        let quoted: { id?: string; senderName?: string; text?: string } | null = null;
        if (m.quotedMessage && typeof m.quotedMessage === 'object') {
          quoted = m.quotedMessage as { id?: string; senderName?: string; text?: string };
        } else if (m.quoted_message && typeof m.quoted_message === 'object') {
          const qm = m.quoted_message as Record<string, unknown>;
          quoted = {
            id: String(qm.id || qm.msg_id || ''),
            senderName: String(qm.senderName || qm.sender_name || ''),
            text: String(qm.text || qm.body || ''),
          };
        } else if (m.quoted_body || m.quoted_msg_id || m.quotedBody) {
          quoted = {
            id: String(m.quoted_msg_id || m.quotedMsgId || ''),
            senderName: String(m.quoted_sender || m.quotedSender || ''),
            text: String(m.quoted_body || m.quotedBody || ''),
          };
        }

        // Parse reactions: can be array OR map { senderKey: emoji } OR JSON string
        let parsedReactions: Array<{ emoji: string; count?: number; sender?: string }> = [];
        let rawReact = m.reactions;
        if (typeof rawReact === 'string' && rawReact.trim().startsWith('{')) {
          try {
            rawReact = JSON.parse(rawReact);
          } catch {
            // ignore
          }
        }
        if (Array.isArray(rawReact)) {
          parsedReactions = rawReact as Array<{ emoji: string; count?: number; sender?: string }>;
        } else if (rawReact && typeof rawReact === 'object') {
          const counts = new Map<string, number>();
          Object.values(rawReact as Record<string, unknown>).forEach((em) => {
            const s = String(em || '').trim();
            if (s) counts.set(s, (counts.get(s) || 0) + 1);
          });
          parsedReactions = Array.from(counts.entries()).map(([emoji, count]) => ({ emoji, count }));
        }

        const dirUpper = String(m.direction || '').toUpperCase();
        const isFromMe =
          toFlag(m.fromMe) ||
          toFlag(m.from_me) ||
          toFlag(m.isFromMe) ||
          toFlag(m.is_from_me) ||
          dirUpper === 'OUT' ||
          dirUpper === 'OUTGOING';

        const rawType = String(m.msg_type || m.type || m.messageType || m.message_type || 'text').toLowerCase();
        const hasMediaFlag = toFlag(m.has_media ?? m.hasMedia);
        const resolvedType =
          hasMediaFlag && (rawType === 'text' || rawType === '') ? 'document' : rawType;

        return {
          id: String(m.id || msgId),
          messageId: msgId,
          chatJid: String(m.chatJid || m.chat_jid || m.jid || params.jid),
          fromMe: isFromMe,
          senderJid: String(m.senderJid || m.sender_jid || m.participant || ''),
          senderName: String(m.senderName || m.sender_name || m.pushName || m.push_name || ''),
          senderPhone: String(m.senderPhone || m.sender_phone || ''),
          type: resolvedType,
          text: String(m.body ?? m.text ?? m.content ?? m.caption ?? ''),
          caption: String(m.caption || ''),
          mediaUrl: String(m.mediaUrl || m.media_url || ''),
          fileName: String(m.fileName || m.file_name || m.filename || m.media_filename || ''),
          mimeType: String(m.mimeType || m.mime_type || m.mimetype || m.media_mime || ''),
          quotedMessage: quoted,
          reactions: parsedReactions,
          status: String(m.status || '').toLowerCase(),
          timestamp: String(m.timestamp || m.createdAt || m.created_at || ''),
          timestampMs: tsMs,
          isEdited: toFlag(m.isEdited ?? m.is_edited),
          isDeleted: toFlag(m.isDeleted ?? m.is_deleted),
        };
      });
      return {
        ok: true,
        items,
        hasMore: Boolean(res.data.hasMore),
        oldestId: Number(res.data.oldestId || 0),
      };
    }
    return {
      ok: false,
      items: [],
      hasMore: false,
      oldestId: 0,
      error: String(res.data?.error || res.error || 'Gagal memuat riwayat pesan obrolan.'),
    };
  },

  async waChatLoadOlder(params: {
    sessionId?: string;
    jid: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatLoadOlder', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatAvatar(params: {
    sessionId?: string;
    jid: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; url: string }> {
    const res = await this.postToGasIfEnabled('waChatAvatar', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok), url: String(res.data?.url || '') };
  },

  async waChatInfo(params: {
    sessionId?: string;
    jid: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; info?: Record<string, unknown>; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatInfo', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return { ok: true, info: (res.data.info || {}) as Record<string, unknown> };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal memuat detail kontak.') };
  },

  async waChatMedia(params: {
    sessionId?: string;
    jid?: string;
    msgId: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; dataUrl?: string; mimeType?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatMedia', {
      sessionId: params.sessionId || '',
      jid: params.jid || '',
      msgId: params.msgId,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.dataUrl) {
      return {
        ok: true,
        dataUrl: String(res.data.dataUrl),
        mimeType: String(res.data.mimeType || ''),
      };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal memuat media pesan.') };
  },

  async waChatSend(params: {
    sessionId?: string;
    jid: string;
    text?: string;
    quotedMsgId?: string;
    fileBase64?: string;
    fileName?: string;
    fileMimeType?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; data?: Record<string, unknown>; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatSend', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      text: params.text || '',
      quotedMsgId: params.quotedMsgId || '',
      fileBase64: params.fileBase64 || '',
      fileName: params.fileName || '',
      fileMimeType: params.fileMimeType || '',
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, data: (res.data.data || {}) as Record<string, unknown> };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal mengirim pesan.') };
  },

  async waChatSyncGroups(params: {
    sessionId?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatSyncGroups', {
      sessionId: params.sessionId || '',
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatRead(params: {
    sessionId?: string;
    jid: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean }> {
    const res = await this.postToGasIfEnabled('waChatRead', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok) };
  },

  async waChatUpdate(params: {
    sessionId?: string;
    jid: string;
    isPinned?: boolean;
    isArchived?: boolean;
    isMuted?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatUpdate', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      isPinned: params.isPinned,
      isArchived: params.isArchived,
      isMuted: params.isMuted,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatReact(params: {
    sessionId?: string;
    jid: string;
    msgId: string;
    emoji: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatReact', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      msgId: params.msgId,
      emoji: params.emoji,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatEditMessage(params: {
    sessionId?: string;
    jid: string;
    msgId: string;
    text: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatEditMessage', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      msgId: params.msgId,
      text: params.text,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatDeleteMessage(params: {
    sessionId?: string;
    jid: string;
    msgId: string;
    scope?: 'everyone' | 'me';
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatDeleteMessage', {
      sessionId: params.sessionId || '',
      jid: params.jid,
      msgId: params.msgId,
      scope: params.scope || 'everyone',
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waChatForward(params: {
    sessionId?: string;
    sourceJid: string;
    msgId: string;
    targetJids: string[];
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waChatForward', {
      sessionId: params.sessionId || '',
      sourceJid: params.sourceJid,
      msgId: params.msgId,
      targetJids: params.targetJids,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waSendGroupMessage(params: {
    sessionId?: string;
    groupId: string;
    message: string;
    tagAll?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waSendGroupMessage', {
      sessionId: params.sessionId || '',
      groupId: params.groupId,
      message: params.message,
      tagAll: Boolean(params.tagAll),
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waCreateBroadcast(params: {
    sessionId?: string;
    title: string;
    recipients: Array<{ phone: string; name?: string } | string>;
    messages: string[];
    scheduleType?: 'now' | 'scheduled' | 'recurring';
    scheduledAt?: string;
    scheduledTimes?: string[];
    recurrence?: Record<string, unknown>;
    delayMinSec?: number;
    delayMaxSec?: number;
    batchSize?: number;
    batchDelaySec?: number;
    fileBase64?: string;
    fileName?: string;
    fileMimeType?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; broadcast?: Record<string, unknown>; error?: string }> {
    const res = await this.postToGasIfEnabled('waCreateBroadcast', {
      ...params,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, broadcast: (res.data.broadcast || {}) as Record<string, unknown> };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal membuat kampanye broadcast.') };
  },

  async waListBroadcasts(params?: {
    page?: number;
    pageSize?: number;
    status?: string;
    sessionId?: string;
    search?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    items: WaBroadcastCampaign[];
    total: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('waListBroadcasts', {
      page: params?.page || 1,
      pageSize: params?.pageSize || 30,
      status: params?.status || '',
      sessionId: params?.sessionId || '',
      search: params?.search || '',
      actorId: params?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params?.actorName || 'Admin',
      actorRole: params?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const raw = Array.isArray(res.data.items) ? (res.data.items as Record<string, unknown>[]) : [];
      const items: WaBroadcastCampaign[] = raw.map((b) => {
        const totalR = Number(b.totalRecipients ?? b.total ?? b.recipientCount ?? 0);
        const sentC = Number(b.sentCount ?? b.sent ?? 0);
        const failedC = Number(b.failedCount ?? b.failed ?? 0);
        return {
          id: String(b.id || b._id || ''),
          name: String(b.title || b.name || 'Broadcast WA'),
          sessionId: String(b.sessionId || ''),
          status: String(b.status || 'UNKNOWN').toUpperCase(),
          message: String(b.message || (Array.isArray(b.messages) ? b.messages[0] : '') || ''),
          messages: Array.isArray(b.messages) ? (b.messages as string[]) : undefined,
          totalRecipients: totalR,
          sentCount: sentC,
          failedCount: failedC,
          pendingCount: Number(b.pendingCount ?? Math.max(0, totalR - sentC - failedC)),
          minDelaySec: b.delayMinSec !== undefined ? Number(b.delayMinSec) : undefined,
          maxDelaySec: b.delayMaxSec !== undefined ? Number(b.delayMaxSec) : undefined,
          batchSize: b.batchSize !== undefined ? Number(b.batchSize) : undefined,
          batchDelaySec: b.batchDelaySec !== undefined ? Number(b.batchDelaySec) : undefined,
          scheduledAt: String(b.scheduledAt || ''),
          scheduledTimes: Array.isArray(b.scheduledTimes) ? (b.scheduledTimes as string[]) : undefined,
          recurrence: b.recurrence ? JSON.stringify(b.recurrence) : undefined,
          createdAt: String(b.createdAt || ''),
          updatedAt: String(b.updatedAt || ''),
          completedAt: String(b.completedAt || ''),
          mediaName: String(b.mediaName || b.fileName || ''),
        };
      });
      return { ok: true, items, total: Number(res.data.total || items.length) };
    }
    return {
      ok: false,
      items: [],
      total: 0,
      error: String(res.data?.error || res.error || 'Gagal memuat riwayat broadcast.'),
    };
  },

  async waGetBroadcastRecipients(params: {
    id: string;
    page?: number;
    pageSize?: number;
    status?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; items: WaBroadcastRecipient[]; total: number; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetBroadcastRecipients', {
      id: params.id,
      page: params.page || 1,
      pageSize: params.pageSize || 100,
      status: params.status || '',
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const raw = Array.isArray(res.data.items) ? (res.data.items as Record<string, unknown>[]) : [];
      const items: WaBroadcastRecipient[] = raw.map((r, i) => ({
        id: String(r.id || `${params.id}-${i}`),
        phone: String(r.phone || r.to || r.number || ''),
        name: String(r.name || ''),
        status: String(r.status || 'PENDING').toUpperCase(),
        error: String(r.error || r.errorMessage || ''),
        sentAt: String(r.sentAt || r.updatedAt || ''),
      }));
      return { ok: true, items, total: Number(res.data.total || items.length) };
    }
    return { ok: false, items: [], total: 0, error: String(res.data?.error || res.error || '') };
  },

  async waBroadcastAction(params: {
    id: string;
    broadcastAction: 'pause' | 'resume' | 'send_now' | 'cancel';
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waBroadcastAction', {
      id: params.id,
      broadcastAction: params.broadcastAction,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waDeleteBroadcast(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waDeleteBroadcast', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waBulkDeleteBroadcasts(
    ids: string[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waBulkDeleteBroadcasts', {
      ids,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waGetMessageLogs(params?: {
    limit?: number;
    direction?: string;
    sessionId?: string;
    search?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; items: WaMessageLogItem[]; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetMessageLogs', {
      limit: params?.limit || 100,
      direction: params?.direction || '',
      sessionId: params?.sessionId || '',
      search: params?.search || '',
      actorId: params?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params?.actorName || 'Admin',
      actorRole: params?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const raw = Array.isArray(res.data.items) ? (res.data.items as Record<string, unknown>[]) : [];
      const items: WaMessageLogItem[] = raw.map((it, idx) => ({
        id: String(it.id || idx),
        sessionId: String(it.sessionId || ''),
        to: String(it.to || it.phone || it.jid || ''),
        targetName: String(it.targetName || it.name || ''),
        type: String(it.type || it.direction || 'OUT'),
        message: String(it.message || it.text || it.content || ''),
        status: String(it.status || 'SENT'),
        error: String(it.error || ''),
        createdAt: String(it.createdAt || it.timestamp || ''),
      }));
      return { ok: true, items };
    }
    return { ok: false, items: [], error: String(res.data?.error || res.error || '') };
  },

  async waRevokeGroupInvite(
    groupJid: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string }
  ): Promise<{ ok: boolean; inviteLink?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waRevokeGroupInvite', {
      groupJid,
      sessionId: actor?.sessionId || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, inviteLink: String(res.data.inviteLink || '') };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal mereset link grup.') };
  },

  async waGetGroupSettings(
    groupJid: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string }
  ): Promise<{ ok: boolean; settings?: Record<string, unknown>; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetGroupSettings', {
      groupJid,
      sessionId: actor?.sessionId || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      return { ok: true, settings: (res.data.settings || {}) as Record<string, unknown> };
    }
    return { ok: false, error: String(res.data?.error || res.error || '') };
  },

  async waUpdateGroupSettings(params: {
    groupJid: string;
    sessionId?: string;
    announce?: boolean;
    announcementMessage?: string;
    subject?: string;
    description?: string;
    restrict?: boolean;
    joinApprovalMode?: boolean;
    memberAddMode?: boolean;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waUpdateGroupSettings', {
      ...params,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  async waAddParticipantsBatch(params: {
    groupJid: string;
    groupName?: string;
    sessionId?: string;
    participants: Array<{ phone: string; name?: string } | string>;
    batchSize?: number;
    batchDelaySec?: number;
    delayMinSec?: number;
    delayMaxSec?: number;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; job?: WaParticipantJob; count?: number; error?: string }> {
    const res = await this.postToGasIfEnabled('waAddParticipantsBatch', {
      ...params,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      return {
        ok: true,
        job: res.data.job as WaParticipantJob | undefined,
        count: Number(res.data.count || params.participants.length),
      };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal menjadwalkan tambah peserta.') };
  },

  async waListParticipantJobs(
    sessionId?: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; jobs: WaParticipantJob[]; error?: string }> {
    const res = await this.postToGasIfEnabled('waListParticipantJobs', {
      sessionId: sessionId || '',
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      const raw = Array.isArray(res.data.jobs) ? (res.data.jobs as Record<string, unknown>[]) : [];
      const jobs: WaParticipantJob[] = raw.map((j) => ({
        id: String(j.id || ''),
        sessionId: String(j.sessionId || ''),
        groupJid: String(j.groupJid || j.groupId || ''),
        groupName: String(j.groupName || ''),
        action: String(j.action || 'add'),
        status: String(j.status || 'PENDING').toUpperCase(),
        total: Number(j.total || 0),
        processed: Number(j.processed || 0),
        successCount: Number(j.successCount ?? j.added ?? 0),
        failedCount: Number(j.failedCount ?? j.failed ?? 0),
        createdAt: String(j.createdAt || ''),
        updatedAt: String(j.updatedAt || ''),
      }));
      return { ok: true, jobs };
    }
    return { ok: false, jobs: [], error: String(res.data?.error || res.error || '') };
  },

  async waParticipantJobAction(params: {
    id: string;
    jobAction: 'pause' | 'resume' | 'cancel';
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('waParticipantJobAction', {
      id: params.id,
      jobAction: params.jobAction,
      actorId: params.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: params.actorName || 'Admin',
      actorRole: params.actorRole || 'super_admin',
    });
    return { ok: Boolean(res.ok && res.data?.ok), error: String(res.data?.error || res.error || '') };
  },

  getCachedWaAdminPermissions(): WaAdminPermissionConfig | null {
    try {
      const raw = localStorage.getItem('sapadai_wa_admin_permissions_v1');
      if (raw) return JSON.parse(raw) as WaAdminPermissionConfig;
    } catch {
      // ignore
    }
    return null;
  },

  async getWaAdminPermissions(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; config?: WaAdminPermissionConfig; error?: string }> {
    const res = await this.postToGasIfEnabled('getWaAdminPermissions', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.config) {
      const cfg = res.data.config as WaAdminPermissionConfig;
      try {
        localStorage.setItem('sapadai_wa_admin_permissions_v1', JSON.stringify(cfg));
      } catch {
        // ignore
      }
      return { ok: true, config: cfg };
    }
    return {
      ok: false,
      config: this.getCachedWaAdminPermissions() || undefined,
      error: String(res.data?.error || res.error || ''),
    };
  },

  async saveWaAdminPermissions(
    config: WaAdminPermissionConfig,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; config?: WaAdminPermissionConfig; error?: string }> {
    try {
      localStorage.setItem('sapadai_wa_admin_permissions_v1', JSON.stringify(config));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveWaAdminPermissions', {
      config,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok) {
      const saved = (res.data.config || config) as WaAdminPermissionConfig;
      try {
        localStorage.setItem('sapadai_wa_admin_permissions_v1', JSON.stringify(saved));
      } catch {
        // ignore
      }
      return { ok: true, config: saved };
    }
    return { ok: false, error: String(res.data?.error || res.error || 'Gagal menyimpan hak akses WA Admin.') };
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
    lh3Url?: string;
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
        lh3Url: String(res.data.lh3Url || res.data.url || ''),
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
    sessionId?: string;
  }): Promise<{ ok: boolean; groups: WaLiveGroupItem[]; error?: string }> {
    const res = await this.postToGasIfEnabled('waListGroups', {
      sessionId: actor?.sessionId || '',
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
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string }
  ): Promise<{ ok: boolean; group?: WaLiveGroupItem; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetGroupDetail', {
      groupJid: groupJid.trim(),
      sessionId: actor?.sessionId || '',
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
    actor?: { actorId?: string; actorName?: string; actorRole?: string; sessionId?: string }
  ): Promise<{ ok: boolean; inviteLink?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('waGetGroupInviteLink', {
      groupJid: groupJid.trim(),
      sessionId: actor?.sessionId || '',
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
    sessionId?: string;
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; group?: WaLiveGroupItem; error?: string }> {
    const res = await this.postToGasIfEnabled('waCreateGroup', {
      name: params.name.trim(),
      description: (params.description || '').trim(),
      participants: params.participants.map((p) => normalizeWhatsApp(p)).filter(Boolean),
      sessionId: params.sessionId || '',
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
    sessionId?: string;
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
      sessionId: params.sessionId || '',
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
    const cached = this.getCachedWaAuditConfig();
    const optimisticRule: WaGroupAuditRule = {
      ...rule,
      id: rule.id || `WGR-${Date.now()}`,
    };
    const nextRules = [...cached.groupRules];
    const rIdx = nextRules.findIndex((r) => r.id === optimisticRule.id);
    if (rIdx >= 0) nextRules[rIdx] = optimisticRule;
    else nextRules.push(optimisticRule);
    try {
      localStorage.setItem(
        'sapadai_wa_audit_config_v1',
        JSON.stringify({ groupRules: nextRules, specialContacts: cached.specialContacts })
      );
    } catch {
      // ignore
    }

    const q = this.enqueueGasWrite(
      'saveWaGroupRule',
      {
        rule: optimisticRule,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: `Aturan Grup WA ${rule.groupName || ''}`.trim(),
        scope: 'wa_audit',
        dedupeKey: `waGroupRule:${optimisticRule.id}`,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data) {
            const groupRules = Array.isArray(res.data.groupRules)
              ? (res.data.groupRules as WaGroupAuditRule[])
              : nextRules;
            const specialContacts = Array.isArray(res.data.specialContacts)
              ? (res.data.specialContacts as WaSpecialContact[])
              : cached.specialContacts;
            try {
              localStorage.setItem(
                'sapadai_wa_audit_config_v1',
                JSON.stringify({ groupRules, specialContacts })
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return {
        ok: false,
        groupRules: cached.groupRules,
        specialContacts: cached.specialContacts,
        error: q.error,
      };
    }
    return { ok: true, groupRules: nextRules, specialContacts: cached.specialContacts };
  },

  async deleteWaGroupRule(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const cached = this.getCachedWaAuditConfig();
    const nextRules = cached.groupRules.filter((r) => r.id !== id);
    try {
      localStorage.setItem(
        'sapadai_wa_audit_config_v1',
        JSON.stringify({ groupRules: nextRules, specialContacts: cached.specialContacts })
      );
    } catch {
      // ignore
    }

    const q = this.enqueueGasWrite(
      'deleteWaGroupRule',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: 'Hapus Aturan Grup WA',
        scope: 'wa_audit',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data) {
            const groupRules = Array.isArray(res.data.groupRules)
              ? (res.data.groupRules as WaGroupAuditRule[])
              : nextRules;
            const specialContacts = Array.isArray(res.data.specialContacts)
              ? (res.data.specialContacts as WaSpecialContact[])
              : cached.specialContacts;
            try {
              localStorage.setItem(
                'sapadai_wa_audit_config_v1',
                JSON.stringify({ groupRules, specialContacts })
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return {
        ok: false,
        groupRules: cached.groupRules,
        specialContacts: cached.specialContacts,
        error: q.error,
      };
    }
    return { ok: true, groupRules: nextRules, specialContacts: cached.specialContacts };
  },

  async saveWaSpecialContact(
    contact: Omit<WaSpecialContact, 'id'> & { id?: string },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const cached = this.getCachedWaAuditConfig();
    const optimisticContact: WaSpecialContact = {
      ...contact,
      id: contact.id || `WSC-${Date.now()}`,
      wa: normalizeWhatsApp(contact.wa),
    };
    const nextContacts = [...cached.specialContacts];
    const cIdx = nextContacts.findIndex((c) => c.id === optimisticContact.id);
    if (cIdx >= 0) nextContacts[cIdx] = optimisticContact;
    else nextContacts.push(optimisticContact);
    try {
      localStorage.setItem(
        'sapadai_wa_audit_config_v1',
        JSON.stringify({ groupRules: cached.groupRules, specialContacts: nextContacts })
      );
    } catch {
      // ignore
    }

    const q = this.enqueueGasWrite(
      'saveWaSpecialContact',
      {
        contact: optimisticContact,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: `Kontak Khusus WA ${contact.nama || ''}`.trim(),
        scope: 'wa_audit',
        dedupeKey: `waSpecialContact:${optimisticContact.id}`,
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data) {
            const groupRules = Array.isArray(res.data.groupRules)
              ? (res.data.groupRules as WaGroupAuditRule[])
              : cached.groupRules;
            const specialContacts = Array.isArray(res.data.specialContacts)
              ? (res.data.specialContacts as WaSpecialContact[])
              : nextContacts;
            try {
              localStorage.setItem(
                'sapadai_wa_audit_config_v1',
                JSON.stringify({ groupRules, specialContacts })
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return {
        ok: false,
        groupRules: cached.groupRules,
        specialContacts: cached.specialContacts,
        error: q.error,
      };
    }
    return { ok: true, groupRules: cached.groupRules, specialContacts: nextContacts };
  },

  async deleteWaSpecialContact(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<WaAuditConfigResponse> {
    const cached = this.getCachedWaAuditConfig();
    const nextContacts = cached.specialContacts.filter((c) => c.id !== id);
    try {
      localStorage.setItem(
        'sapadai_wa_audit_config_v1',
        JSON.stringify({ groupRules: cached.groupRules, specialContacts: nextContacts })
      );
    } catch {
      // ignore
    }

    const q = this.enqueueGasWrite(
      'deleteWaSpecialContact',
      {
        id,
        actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
        actorName: actor?.actorName || 'Admin',
        actorRole: actor?.actorRole || 'super_admin',
      },
      {
        label: 'Hapus Kontak Khusus WA',
        scope: 'wa_audit',
        onSuccess: (res, ctx) => {
          if (ctx.hasMorePendingInScope) return;
          if (res.ok && res.data) {
            const groupRules = Array.isArray(res.data.groupRules)
              ? (res.data.groupRules as WaGroupAuditRule[])
              : cached.groupRules;
            const specialContacts = Array.isArray(res.data.specialContacts)
              ? (res.data.specialContacts as WaSpecialContact[])
              : nextContacts;
            try {
              localStorage.setItem(
                'sapadai_wa_audit_config_v1',
                JSON.stringify({ groupRules, specialContacts })
              );
            } catch {
              // ignore
            }
          }
        },
      }
    );
    if (!q.ok) {
      return {
        ok: false,
        groupRules: cached.groupRules,
        specialContacts: cached.specialContacts,
        error: q.error,
      };
    }
    return { ok: true, groupRules: cached.groupRules, specialContacts: nextContacts };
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
    triggers?: { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers?: number };
    error?: string;
  }> {
    this.saveCachedWaNotifConfig(config);
    const res = await this.postToGasIfEnabled('saveWaNotifConfig', {
      config,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok) {
      const savedCfg =
        res.data && res.data.config
          ? (res.data.config as WaNotifAutomationConfig)
          : config;
      this.saveCachedWaNotifConfig(savedCfg);
      return {
        ok: true,
        config: savedCfg,
        triggers: res.data?.triggers as
          | { queueTriggerActive: boolean; reminderTriggerActive: boolean; totalTriggers?: number }
          | undefined,
      };
    }
    return {
      ok: false,
      config,
      error: String(
        (res.data && res.data.error) ||
          res.error ||
          'Gagal menyimpan pengaturan notifikasi ke Google Sheets.'
      ),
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

  async sendTestLinkPreview(
    params: {
      channel: 'wa_japri' | 'wa_group' | 'email';
      target: string;
      url?: string;
      message?: string;
      linkPreview?: WaNotifAutomationConfig['linkPreview'];
    },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; channel?: string; target?: string; error?: string }> {
    const res = await this.postToGasIfEnabled('sendTestLinkPreview', {
      channel: params.channel,
      target: params.target,
      url: params.url,
      message: params.message,
      linkPreview: params.linkPreview,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data?.ok !== false) {
      return {
        ok: true,
        channel: String(res.data?.channel || params.channel),
        target: String(res.data?.target || params.target),
      };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal mengirim uji preview link.'),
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
    bulanKapital?: string;
    countdownInfo?: WaKinerjaReminderPreviewBundle['countdownInfo'];
    preOpenPreviews?: WaKinerjaReminderPreviewBundle['preOpenPreviews'];
    countdownPreviews?: WaKinerjaReminderPreviewBundle['countdownPreviews'];
    personalPreview?: WaKinerjaReminderPreviewBundle['personalPreview'];
    previews: WaKinerjaReminderPreviewItem[];
    timestamp?: string;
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
        bulan: String(res.data.bulan || res.data.bulanLabel || ''),
        bulanLabel: String(res.data.bulanLabel || ''),
        bulanKapital: String(res.data.bulanKapital || ''),
        countdownInfo: res.data.countdownInfo as WaKinerjaReminderPreviewBundle['countdownInfo'],
        preOpenPreviews: Array.isArray(res.data.preOpenPreviews)
          ? (res.data.preOpenPreviews as WaKinerjaReminderPreviewBundle['preOpenPreviews'])
          : undefined,
        countdownPreviews: res.data.countdownPreviews as WaKinerjaReminderPreviewBundle['countdownPreviews'],
        personalPreview: res.data.personalPreview as WaKinerjaReminderPreviewBundle['personalPreview'],
        previews: Array.isArray(res.data.previews)
          ? (res.data.previews as WaKinerjaReminderPreviewItem[])
          : [],
        timestamp: String(res.data.timestamp || ''),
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
    bulan?: string,
    mode: KinerjaReminderSendMode = 'daily_recap'
  ): Promise<{
    ok: boolean;
    mode?: KinerjaReminderSendMode;
    bulanLabel?: string;
    sentCount: number;
    failedCount: number;
    queuedCount?: number;
    remainingQueued?: number;
    emailSent?: number;
    appSent?: number;
    waQueued?: number;
    message?: string;
    results: Array<{ groupName: string; ok: boolean; error?: string }>;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('sendKinerjaReminderNow', {
      config,
      bulan: bulan || '',
      mode,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        mode: (res.data.mode as KinerjaReminderSendMode) || mode,
        bulanLabel: String(res.data.bulanLabel || ''),
        sentCount: Number(res.data.sent ?? res.data.sentCount ?? 0),
        failedCount: Number(res.data.failed ?? res.data.failedCount ?? 0),
        queuedCount: Number(res.data.queuedCount ?? 0),
        remainingQueued: Number(res.data.remainingQueued ?? 0),
        emailSent: Number(res.data.emailSent ?? 0),
        appSent: Number(res.data.appSent ?? 0),
        waQueued: Number(res.data.waQueued ?? 0),
        message: String(res.data.message || ''),
        results: Array.isArray(res.data.details)
          ? (res.data.details as Array<{ groupName: string; ok: boolean; error?: string }>)
          : [],
      };
    }
    return {
      ok: false,
      mode,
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

  /* ==========================================================================
     MOBILE APP (PWA) INSTALL TRACKING, POPUP BERANDA & PUSH NOTIFIKASI
     ========================================================================== */

  getCachedAppPushConfig(): AppPushPopupConfig {
    try {
      const raw = localStorage.getItem('sapadai_app_push_popup_cfg_v1');
      if (raw) {
        return { ...DEFAULT_APP_PUSH_POPUP_CONFIG, ...(JSON.parse(raw) as Partial<AppPushPopupConfig>) };
      }
    } catch {
      // ignore
    }
    return { ...DEFAULT_APP_PUSH_POPUP_CONFIG };
  },

  async getAppPushConfig(): Promise<{ ok: boolean; config: AppPushPopupConfig; error?: string }> {
    const cached = this.getCachedAppPushConfig();
    const res = await this.postToGasIfEnabled('getAppPushConfig', {});
    if (res.ok && res.data && res.data.config) {
      const cfg = { ...DEFAULT_APP_PUSH_POPUP_CONFIG, ...(res.data.config as Partial<AppPushPopupConfig>) };
      try {
        localStorage.setItem('sapadai_app_push_popup_cfg_v1', JSON.stringify(cfg));
      } catch {
        // ignore
      }
      return { ok: true, config: cfg };
    }
    return { ok: false, config: cached, error: res.error };
  },

  async saveAppPushConfig(
    config: AppPushPopupConfig,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; config: AppPushPopupConfig; error?: string }> {
    const merged = { ...DEFAULT_APP_PUSH_POPUP_CONFIG, ...config };
    try {
      localStorage.setItem('sapadai_app_push_popup_cfg_v1', JSON.stringify(merged));
    } catch {
      // ignore
    }
    const res = await this.postToGasIfEnabled('saveAppPushConfig', {
      config: merged,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      const saved = { ...DEFAULT_APP_PUSH_POPUP_CONFIG, ...(res.data.config as Partial<AppPushPopupConfig>) };
      try {
        localStorage.setItem('sapadai_app_push_popup_cfg_v1', JSON.stringify(saved));
      } catch {
        // ignore
      }
      return { ok: true, config: saved };
    }
    return {
      ok: false,
      config: merged,
      error: String((res.data && res.data.error) || res.error || 'Gagal menyimpan pengaturan pop-up aplikasi.'),
    };
  },

  async reportUserAppDeviceStatus(payload: {
    userId: string;
    namaLengkap: string;
    role: string;
    gender: string;
    isStandalone: boolean;
    installedApp: boolean;
    isMobileDevice: boolean;
    loggedInViaMobileApp: boolean;
    isLoginEvent?: boolean;
    platform: string;
    notificationPermission: string;
    userAgentShort?: string;
    appBuildId?: string;
  }): Promise<{ ok: boolean; item?: AppDeviceStatusItem; error?: string }> {
    const res = await this.postToGasIfEnabled('reportUserAppDeviceStatus', payload);
    if (res.ok && res.data) {
      return { ok: true, item: res.data.item as AppDeviceStatusItem | undefined };
    }
    return { ok: false, error: res.error };
  },

  async listAppDeviceStatus(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; items: AppDeviceStatusItem[]; error?: string }> {
    const res = await this.postToGasIfEnabled('listAppDeviceStatus', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      return { ok: true, items: res.data.items as AppDeviceStatusItem[] };
    }
    return {
      ok: false,
      items: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat status instalasi aplikasi.'),
    };
  },

  async createPushNotification(
    payload: {
      title: string;
      body: string;
      priority: 'normal' | 'penting' | 'mendesak';
      targetMenu: string;
      targetType: 'all' | 'kelompok' | 'provinsi' | 'person';
      targetSummary: string;
      targetUserIds: string[];
      recipientCount: number;
      channels?: ('app' | 'wa' | 'email')[];
    },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    notification?: PushNotificationCampaign;
    delivery?: Record<string, unknown>;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('createPushNotification', {
      ...payload,
      channels: payload.channels && payload.channels.length > 0 ? payload.channels : ['app'],
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.notification) {
      return {
        ok: true,
        notification: res.data.notification as PushNotificationCampaign,
        delivery: (res.data.delivery as Record<string, unknown>) || undefined,
      };
    }
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal mengirim notifikasi.'),
    };
  },

  async listPushNotifications(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{ ok: boolean; items: PushNotificationCampaign[]; error?: string }> {
    const res = await this.postToGasIfEnabled('listPushNotifications', {
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      return { ok: true, items: res.data.items as PushNotificationCampaign[] };
    }
    return {
      ok: false,
      items: [],
      error: String((res.data && res.data.error) || res.error || 'Gagal memuat riwayat push notifikasi.'),
    };
  },

  async deletePushNotification(
    id: string,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{ ok: boolean; error?: string }> {
    const res = await this.postToGasIfEnabled('deletePushNotification', {
      id,
      actorId: actor?.actorId || SUPER_ADMIN_PRIMARY_ID,
      actorName: actor?.actorName || 'Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok) return { ok: true };
    return {
      ok: false,
      error: String((res.data && res.data.error) || res.error || 'Gagal menghapus push notifikasi.'),
    };
  },

  async getMyPushNotifications(
    userId: string
  ): Promise<{ ok: boolean; items: UserPushNotificationItem[]; unreadCount: number; error?: string }> {
    const res = await this.postToGasIfEnabled('getMyPushNotifications', { userId });
    if (res.ok && res.data && Array.isArray(res.data.items)) {
      return {
        ok: true,
        items: res.data.items as UserPushNotificationItem[],
        unreadCount: Number(res.data.unreadCount || 0),
      };
    }
    return { ok: false, items: [], unreadCount: 0, error: res.error };
  },

  async markPushNotificationRead(params: {
    userId: string;
    notificationId?: string;
    markAll?: boolean;
  }): Promise<{ ok: boolean; updated?: number; error?: string }> {
    const res = await this.postToGasIfEnabled('markPushNotificationRead', params);
    if (res.ok) {
      return { ok: true, updated: Number(res.data?.updated || 0) };
    }
    return { ok: false, error: res.error };
  },

  async getDpwDpdMaster(force = false): Promise<{
    ok: boolean;
    master?: DpwDpdMasterSyncData;
    error?: string;
  }> {
    const cfg = this.getConfig();
    if (!cfg.gasEndpointUrl) {
      const snap = this.loadLocalSnapshot();
      return {
        ok: Boolean(snap.dpwDpdMaster),
        master: snap.dpwDpdMaster || undefined,
        error: 'Endpoint GAS belum dikonfigurasi.',
      };
    }
    try {
      const sep = cfg.gasEndpointUrl.includes('?') ? '&' : '?';
      const forceParam = force ? '&force=1' : '';
      const res = await fetch(
        `${cfg.gasEndpointUrl}${sep}action=getDpwDpdMaster${forceParam}&_t=${Date.now()}`,
        { cache: 'no-store' }
      );
      if (res.ok) {
        const json = (await res.json()) as DpwDpdMasterSyncData & { error?: string };
        if (json && typeof json === 'object' && ('dpwList' in json || 'dpdList' in json)) {
          const snap = this.loadLocalSnapshot();
          snap.dpwDpdMaster = json;
          this.saveLocalSnapshot(snap);
          return {
            ok: Boolean(json.ok),
            master: json,
            error: json.syncError || json.error,
          };
        }
      }
      return { ok: false, error: 'Gagal memuat status DPW & DPD dari server.' };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'Gagal terhubung ke server GAS.',
      };
    }
  },

  async saveDpwDpdMasterConfig(
    payload: Partial<DpwDpdMasterConfig> & { actorName?: string }
  ): Promise<{
    ok: boolean;
    master?: DpwDpdMasterSyncData;
    config?: DpwDpdMasterConfig;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('saveDpwDpdMasterConfig', payload);
    if (res.ok && res.data) {
      const master = (res.data.master as DpwDpdMasterSyncData | undefined) || undefined;
      if (master) {
        const snap = this.loadLocalSnapshot();
        snap.dpwDpdMaster = master;
        this.saveLocalSnapshot(snap);
      }
      return {
        ok: true,
        master,
        config: res.data.config as DpwDpdMasterConfig | undefined,
        error: typeof res.data.syncError === 'string' && res.data.syncError ? res.data.syncError : undefined,
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal menyimpan pengaturan sumber Spreadsheet DPW/DPD.',
    };
  },

  async getMonitoringConfig(actor?: {
    actorId?: string;
    actorName?: string;
    actorRole?: string;
  }): Promise<{
    ok: boolean;
    config?: MonitoringPortalConfig;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('getMonitoringConfig', {
      actorId: actor?.actorId || '',
      actorName: actor?.actorName || '',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      return {
        ok: true,
        config: res.data.config as MonitoringPortalConfig,
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal memuat konfigurasi Portal Monitoring.',
    };
  },

  async saveMonitoringConfig(
    config: Partial<MonitoringPortalConfig>,
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    config?: MonitoringPortalConfig;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('saveMonitoringConfig', {
      config,
      actorId: actor?.actorId || '',
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data && res.data.config) {
      return {
        ok: true,
        config: res.data.config as MonitoringPortalConfig,
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal menyimpan konfigurasi Portal Monitoring.',
    };
  },

  async monitoringLogin(params: {
    wa: string;
    password: string;
    bulan?: string;
  }): Promise<{
    ok: boolean;
    token?: string;
    expiresAtMs?: number;
    data?: MonitoringDataPayload;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('monitoringLogin', params);
    if (res.ok && res.data && res.data.token && res.data.data) {
      return {
        ok: true,
        token: String(res.data.token),
        expiresAtMs: Number(res.data.expiresAtMs || 0),
        data: res.data.data as MonitoringDataPayload,
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal masuk ke Portal Monitoring.',
    };
  },

  async getMonitoringData(params: {
    token: string;
    bulan?: string;
  }): Promise<{
    ok: boolean;
    unauthorized?: boolean;
    data?: MonitoringDataPayload;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('getMonitoringData', params);
    if (res.ok && res.data && res.data.data) {
      return {
        ok: true,
        data: res.data.data as MonitoringDataPayload,
      };
    }
    return {
      ok: false,
      unauthorized: Boolean(res.data && res.data.unauthorized),
      error: res.error || 'Gagal memuat data monitoring.',
    };
  },

  /* ========================================================================
     ARSIP HISTORIS KINERJA & KAFALAH (2023 - 2025+)
     ======================================================================== */

  getCachedHistoricalArchive(): HistoricalArchiveRecord[] {
    try {
      const raw = localStorage.getItem('sapadai_historical_archive_v1');
      if (!raw) return [];
      const parsed = JSON.parse(raw);
      return Array.isArray(parsed) ? (parsed as HistoricalArchiveRecord[]) : [];
    } catch {
      return [];
    }
  },

  saveCachedHistoricalArchive(records: HistoricalArchiveRecord[]): void {
    try {
      localStorage.setItem('sapadai_historical_archive_v1', JSON.stringify(records || []));
    } catch {
      // ignore quota
    }
  },

  async listHistoricalArchive(daiId?: string): Promise<{
    ok: boolean;
    records: HistoricalArchiveRecord[];
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('listHistoricalArchive', daiId ? { daiId } : {});
    if (res.ok && res.data && Array.isArray(res.data.records)) {
      const records = res.data.records as HistoricalArchiveRecord[];
      if (!daiId) {
        this.saveCachedHistoricalArchive(records);
      }
      return { ok: true, records };
    }
    return {
      ok: false,
      records: this.getCachedHistoricalArchive(),
      error: res.error || 'Gagal memuat Arsip Historis dari server.',
    };
  },

  async saveHistoricalArchiveBatch(
    rows: Partial<HistoricalArchiveRecord>[],
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    inserted?: number;
    updated?: number;
    skipped?: number;
    totalRecords?: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('saveHistoricalArchiveBatch', {
      rows,
      actorId: actor?.actorId || '',
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        inserted: Number(res.data.inserted || 0),
        updated: Number(res.data.updated || 0),
        skipped: Number(res.data.skipped || 0),
        totalRecords: Number(res.data.totalRecords || 0),
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal menyimpan batch Arsip Historis.',
    };
  },

  async deleteHistoricalArchive(
    params: { year?: string; bulanYm?: string; ids?: string[]; all?: boolean },
    actor?: { actorId?: string; actorName?: string; actorRole?: string }
  ): Promise<{
    ok: boolean;
    removed?: number;
    remaining?: number;
    error?: string;
  }> {
    const res = await this.postToGasIfEnabled('deleteHistoricalArchive', {
      ...params,
      actorId: actor?.actorId || '',
      actorName: actor?.actorName || 'Super Admin',
      actorRole: actor?.actorRole || 'super_admin',
    });
    if (res.ok && res.data) {
      return {
        ok: true,
        removed: Number(res.data.removed || 0),
        remaining: Number(res.data.remaining || 0),
      };
    }
    return {
      ok: false,
      error: res.error || 'Gagal menghapus Arsip Historis.',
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
  currentUserId: string,
  viewerGenderScope: 'ALL' | 'L' | 'P' = 'ALL'
): UserAccount[] {
  if (role === 'super_admin') return users;
  if (role === 'pj_transfer') {
    return users.filter(
      (u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah')
    );
  }
  if (role === 'admin_viewer') {
    return users.filter((u) => {
      const isDaiOrDaiyah =
        u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah');
      if (!isDaiOrDaiyah) return false;
      if (viewerGenderScope === 'L') return u.gender === 'L';
      if (viewerGenderScope === 'P') return u.gender === 'P';
      return true;
    });
  }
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
  currentUserId: string,
  viewerGenderScope: 'ALL' | 'L' | 'P' = 'ALL'
): T[] {
  if (role === 'super_admin' || role === 'pj_transfer') return records;
  if (role === 'admin_viewer') {
    if (viewerGenderScope === 'L') return records.filter((r) => r.gender === 'L');
    if (viewerGenderScope === 'P') return records.filter((r) => r.gender === 'P');
    return records;
  }
  if (role === 'admin') return records.filter((r) => r.gender === 'L');
  if (role === 'admin_muslimah') return records.filter((r) => r.gender === 'P');
  if (role === 'dai' || role === 'daiyah') return records.filter((r) => r.userId === currentUserId);
  return [];
}
