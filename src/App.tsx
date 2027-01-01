import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react';
import { AppShell, ROLE_LABELS, SIDEBAR_NAV_ITEMS } from './components/AppShell';
import { AppInstallNotifPopup } from './components/AppInstallNotifPopup';
import { GlobalAutoSearchSelect } from './components/GlobalAutoSearchSelect';
import { HistoricalArchiveImportModal } from './components/HistoricalArchiveImportModal';
import { LoginModal } from './components/LoginModal';
import {
  MaintenanceBanner,
  MaintenanceFullScreenGate,
  isMaintenanceEffectiveActive,
  parseWitaDateTimeMs,
} from './components/MaintenanceNotice';
import { BackgroundSyncIndicator } from './components/BackgroundSyncIndicator';
import { OfflineIndicator } from './components/PWAInstallControl';
import { PjTransferPortalGate } from './components/PjTransferPortalGate';
import { PublicLandingPage } from './components/PublicLandingPage';
import { SmartLoader } from './components/SmartLoader';
import {
  SMOOTH_EASE,
  SmoothPageSlide,
  TopTransitionBar,
} from './components/SmoothTransition';
import { backgroundSyncQueue } from './services/backgroundSyncQueue';
import { KelompokFilterProvider } from './contexts/KelompokFilterContext';
import {
  checkStandaloneMode,
  detectDevicePlatform,
  readNotificationPermission,
  showSystemNotification,
  syncAppIconBadge,
  syncServiceWorkerPushMeta,
  usePWAInstall,
} from './hooks/usePWAInstall';
import { useTheme } from './hooks/useTheme';
import { AccountAdminModule } from './modules/AccountAdminModule';
import { AccountManagementView } from './modules/AccountProfileModule';
import { ActivityLogModule } from './modules/ActivityLogModule';
import { AdminAccessModule } from './modules/AdminAccessModule';
import { BackendConfigModule } from './modules/BackendConfigModule';
import { BobotKinerjaModule } from './modules/BobotKinerjaModule';
import { DashboardModule } from './modules/DashboardModule';
import { KafalahModule } from './modules/KafalahModule';
import { LandingPhotosModule } from './modules/LandingPhotosModule';
import {
  ContactsModuleView,
  DocumentsModuleView,
} from './modules/LeaveDocumentsContactsModule';
import { PenyaluranKafalahModule } from './modules/PenyaluranKafalahModule';
import { MonitoringAdminModule } from './modules/MonitoringAdminModule';
import { MonitoringPortalPage } from './modules/MonitoringPortalPage';
const CodeGsCopyPage = lazy(() => import('./modules/CodeGsCopyPage'));
import { PerizinanModule } from './modules/PerizinanModule';
import { PlacementModule } from './modules/PlacementModule';
import { ProfileModule } from './modules/ProfileModule';
import { PushNotificationModule } from './modules/PushNotificationModule';
import { RekapDpwDpdModule } from './modules/RekapDpwDpdModule';
import { RekeningBerkahModule } from './modules/RekeningBerkahModule';
import { KinerjaReportModule } from './modules/KinerjaReportModule';
import { KisahCeritaModule } from './modules/KisahCeritaModule';
import { SdmModule } from './modules/SdmModule';
import { TanggunganKafalahModule } from './modules/TanggunganKafalahModule';
import { TrenKinerjaModule } from './modules/TrenKinerjaModule';
import { WhatsAppHubModule } from './modules/WhatsAppHubModule';
import { formatNotifNameWithUstaz } from './modules/whatsapp/waNotifDefaults';
import {
  apiService,
  filterRecordsByRole,
  filterUsersByRole,
  SUPER_ADMIN_ALL_ROLES,
  SUPER_ADMIN_PRIMARY_ID,
} from './services/apiService';
import {
  applyBrandingToDom,
  loadBranding,
  recordLoginHistory,
} from './services/brandingService';
import { sendDualNotification } from './services/notificationService';
import { superAdminService } from './services/superAdminService';
import type {
  ActiveGroupJobBanner,
  AdminAccount,
  AppBrandingSettings,
  AppDeviceStatusItem,
  AppPushPopupConfig,
  AuthRole,
  ContactPerson,
  DocumentCategoryItem,
  DocumentItem,
  HistoricalArchiveRecord,
  KafalahPenyaluranItem,
  LandingPhotoItem,
  LandingPhotosConfig,
  KafalahRecord,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveConfig,
  LeaveRequest,
  LeaveUploadFile,
  MenuKey,
  NotificationLogEntry,
  PlacementUnitItem,
  ProfileSaveExtras,
  SapadaiStateSnapshot,
  SuperAdminSuiteState,
  UiExperienceConfig,
  UserAccount,
  UserPushNotificationItem,
  UserRole,
  WaAdminPermissionConfig,
} from './types/sapadai';
import {
  filterRecordsByDaiIds,
  filterUsersByKelompok,
  getKelompokAllowedDaiIdSet,
  getKelompokForUser,
  KELOMPOK_FILTER_ALL,
  KELOMPOK_FILTER_MY_PJ,
} from './utils/kelompokHelpers';
import {
  normalizeWaPermissionConfig,
  resolveUserWaPermissions,
} from './utils/waNumberValidation';
import {
  broadcastRealtimeUpdate,
  subscribeRealtimeUpdates,
} from './utils/realtimeSync';

const SESSION_KEY = 'sapadai_session_v1';

interface SavedSession {
  role: UserRole;
  userId: string;
  superAdminSessionToken?: string;
  superAdminSessionId?: string;
  keepSignedIn?: boolean;
}

const FALLBACK_LIVE_SESSION_USER: UserAccount = {
  id: SUPER_ADMIN_PRIMARY_ID,
  namaLengkap: 'Super Admin SAPADAI',
  role: 'super_admin',
  roles: [...SUPER_ADMIN_ALL_ROLES],
  gender: 'L',
  whatsapp: '',
  email: '',
  statusKeaktifan: 'Aktif',
  akunTerverifikasi: true,
  passwordUpdatedAt: new Date().toISOString().slice(0, 10),
  nomorSK: '-',
  tanggalSK: new Date().toISOString().slice(0, 10),
  provinsiPenempatan: 'Sulawesi Selatan',
  kabupatenPenempatan: 'Kota Makassar',
  kategoriWilayah: 'Reguler',
  profil: {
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
  },
  tanggungan: [],
};

function buildSafePlaceholderUser(role: UserRole, userId: string): UserAccount {
  const safeRole: AuthRole = role === 'public' ? 'dai' : role;
  return {
    ...FALLBACK_LIVE_SESSION_USER,
    id: userId || '',
    namaLengkap: role === 'public' ? 'Pengunjung Publik' : 'Memuat akun...',
    role: safeRole,
    roles: [safeRole],
    profil: {
      ...FALLBACK_LIVE_SESSION_USER.profil,
    },
    tanggungan: [],
  };
}

function getDefaultUserIdForRole(role: UserRole, users: UserAccount[]): string {
  if (role === 'public') return '';
  if (role === 'super_admin') return SUPER_ADMIN_PRIMARY_ID;
  const primaryMatch = users.find(
    (u) => u.role === role && u.id.trim().toUpperCase() !== SUPER_ADMIN_PRIMARY_ID
  );
  if (primaryMatch) return primaryMatch.id;
  const multiMatch = users.find(
    (u) =>
      Array.isArray(u.roles) &&
      u.roles.includes(role) &&
      u.id.trim().toUpperCase() !== SUPER_ADMIN_PRIMARY_ID
  );
  return multiMatch?.id || '';
}

function readIsPjTransferPortalFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const params = new URLSearchParams(window.location.search);
    return params.get('portal') === 'pj-transfer';
  } catch {
    return false;
  }
}

function readIsMonitoringPortalFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const path = window.location.pathname || '';
    const hash = window.location.hash || '';
    const params = new URLSearchParams(window.location.search);
    if (/(^|\/)monitoring\/?$/i.test(path)) return true;
    if (/^#\/?monitoring(\/|\?|$)/i.test(hash)) return true;
    if (params.get('portal') === 'monitoring' || params.get('view') === 'monitoring') return true;
    return false;
  } catch {
    return false;
  }
}

function readIsCodeGsPortalFromUrl(): boolean {
  if (typeof window === 'undefined') return false;
  try {
    const path = window.location.pathname || '';
    const hash = window.location.hash || '';
    const params = new URLSearchParams(window.location.search);
    if (/(^|\/)p\/?$/i.test(path)) return true;
    if (/^#\/?p(\/|\?|$)/i.test(hash)) return true;
    if (params.get('portal') === 'p' || params.get('view') === 'p') return true;
    return false;
  } catch {
    return false;
  }
}

export default function App() {
  const [isPjTransferPortal, setIsPjTransferPortal] = useState<boolean>(() =>
    readIsPjTransferPortalFromUrl()
  );
  const [isMonitoringPortal, setIsMonitoringPortal] = useState<boolean>(() =>
    readIsMonitoringPortalFromUrl()
  );
  const [isCodeGsPortal, setIsCodeGsPortal] = useState<boolean>(() =>
    readIsCodeGsPortalFromUrl()
  );
  const [activeMenu, setActiveMenu] = useState<MenuKey>(() =>
    readIsPjTransferPortalFromUrl() ? 'penyaluran_kafalah' : 'dashboard'
  );
  const [visitedMenus, setVisitedMenus] = useState<MenuKey[]>(() => [
    readIsPjTransferPortalFromUrl() ? 'penyaluran_kafalah' : 'dashboard',
  ]);
  const [uiExperienceConfig, setUiExperienceConfig] = useState<UiExperienceConfig>(() =>
    apiService.getCachedUiExperienceConfig()
  );
  const [maintenanceConfig, setMaintenanceConfig] = useState(() =>
    apiService.getCachedMaintenanceConfig()
  );
  const [checkingMaintenance, setCheckingMaintenance] = useState(false);
  const [openMaintenanceTabNonce, setOpenMaintenanceTabNonce] = useState(0);
  const {
    theme,
    paletteId,
    isUserOverride,
    systemTheme,
    setTheme,
    setPalette,
    clearUserThemeOverride,
    mode,
    toggleMode,
    previewFont,
    activeSidebar,
    activeToggleStyle,
  } = useTheme(uiExperienceConfig, activeMenu);

  const [snapshot, setSnapshot] = useState<SapadaiStateSnapshot>(() =>
    apiService.loadLocalSnapshot()
  );

  const [branding, setBranding] = useState<AppBrandingSettings>(() => loadBranding());
  const [kinerjaInit, setKinerjaInit] = useState<KinerjaInitData | null>(() =>
    apiService.loadCachedKinerjaInit()
  );
  const [kinerjaReports, setKinerjaReports] = useState<KinerjaReportRecord[]>([]);
  const [kinerjaVerifikasi, setKinerjaVerifikasi] = useState<KinerjaVerifikasiRecord[]>(() =>
    apiService.loadCachedKinerjaVerifikasi()
  );
  const [kinerjaScoringConfig, setKinerjaScoringConfig] = useState<KinerjaScoringConfig>(() =>
    apiService.getCachedKinerjaScoringConfig()
  );
  const [leaveConfig, setLeaveConfig] = useState<LeaveConfig>(() =>
    apiService.getCachedLeaveConfig()
  );
  const [kafalahTanggunganRules, setKafalahTanggunganRules] = useState<KafalahTanggunganRule[]>(
    () => apiService.getCachedKafalahTanggunganRules()
  );
  const [kafalahTanggunganConfig, setKafalahTanggunganConfig] = useState<KafalahTanggunganConfig>(
    () => apiService.getCachedKafalahTanggunganConfig()
  );
  const [penyaluranKafalahList, setPenyaluranKafalahList] = useState<KafalahPenyaluranItem[]>(
    () => apiService.getCachedPenyaluranKafalah()
  );
  const [historicalArchive, setHistoricalArchive] = useState<HistoricalArchiveRecord[]>(
    () => apiService.getCachedHistoricalArchive()
  );
  const [historicalImportOpen, setHistoricalImportOpen] = useState(false);
  const [savingScoringConfig, setSavingScoringConfig] = useState(false);

  // Super Admin Control Center State (Wapisender, Email Alias, Notification Logs)
  const [suite, setSuite] = useState<SuperAdminSuiteState>(() =>
    superAdminService.loadSuite()
  );
  const [activeGroupJob, setActiveGroupJob] = useState<ActiveGroupJobBanner | null>(null);
  const [waAdminPermissions, setWaAdminPermissions] = useState<WaAdminPermissionConfig>(() =>
    normalizeWaPermissionConfig(apiService.getCachedWaAdminPermissions())
  );

  // Mobile App (PWA) Install & Push Notification States
  const pwaStatus = usePWAInstall();
  const [appPushPopupConfig, setAppPushPopupConfig] = useState<AppPushPopupConfig>(() =>
    apiService.getCachedAppPushConfig()
  );
  const [installPopupOpen, setInstallPopupOpen] = useState(false);
  const [berandaVisitSeq, setBerandaVisitSeq] = useState(1);
  const [myPushNotifications, setMyPushNotifications] = useState<UserPushNotificationItem[]>([]);
  const [myPushUnreadCount, setMyPushUnreadCount] = useState(0);
  const [loadingMyPush, setLoadingMyPush] = useState(false);
  const [myDeviceStatus, setMyDeviceStatus] = useState<AppDeviceStatusItem | null>(null);
  const popupOpenedManuallyRef = useRef<boolean>(false);
  const seenOsNotifIdsRef = useRef<Set<string>>(
    (() => {
      try {
        const raw = localStorage.getItem('sapadai_os_notified_ids_v1');
        if (raw) return new Set<string>(JSON.parse(raw) as string[]);
      } catch {
        // ignore
      }
      return new Set<string>();
    })()
  );
  const lastDeviceReportKeyRef = useRef<string>('');
  const lastLoginReportUserRef = useRef<string>('');
  const lastPopupTriggeredKeyRef = useRef<string>('');

  const [session, setSession] = useState<SavedSession>(() => {
    try {
      const raw = localStorage.getItem(SESSION_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as SavedSession;
        if (parsed?.role) {
          const normalizedUid =
            parsed.userId === 'SUP-001' ? SUPER_ADMIN_PRIMARY_ID : String(parsed.userId || '').trim();
          const isSuperSession =
            parsed.role === 'super_admin' ||
            normalizedUid.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
          // Keamanan Wajib: sesi Super Admin tanpa token OTP server langsung dikeluarkan!
          if (isSuperSession && !String(parsed.superAdminSessionToken || '').trim()) {
            try {
              localStorage.removeItem(SESSION_KEY);
            } catch {
              // ignore
            }
            return { role: 'public', userId: '' };
          }
          return {
            ...parsed,
            userId: normalizedUid,
          };
        }
      }
    } catch {
      // ignore
    }
    return { role: 'public', userId: '' };
  });

  const [slideDir, setSlideDir] = useState<number>(1);
  const [navTransitioning, setNavTransitioning] = useState(false);
  const [syncingOverlay, setSyncingOverlay] = useState<{
    active: boolean;
    label: string;
    seed: number;
  }>({
    active: false,
    label: '',
    seed: 0,
  });
  const [isBootstrapping, setIsBootstrapping] = useState<boolean>(() => {
    const hasEndpoint = Boolean(apiService.getConfig().gasEndpointUrl.trim());
    const snap = apiService.loadLocalSnapshot();
    const hasCached = snap.users.length > 0 || snap.reports.length > 0 || snap.documents.length > 0;
    return hasEndpoint && !hasCached;
  });
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const navTimerRef = useRef<number | null>(null);

  // Kelompok Dai (PJ Dai) state & global filter across ALL menus
  const [kelompokList, setKelompokList] = useState<KelompokDai[]>(() =>
    apiService.getCachedKelompokDai()
  );
  const [activeKelompokFilter, setActiveKelompokFilter] = useState<string>(KELOMPOK_FILTER_ALL);
  const pjAutoScopeAppliedRef = useRef<string>('');

  const showToast = useCallback((msg: string) => {
    setToast(msg);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => setToast(null), 4000);
    return () => clearTimeout(t);
  }, [toast]);

  // Apply app branding to DOM (title, favicon, OG tags, dynamic PWA manifest)
  useEffect(() => {
    applyBrandingToDom(branding);
  }, [branding]);

  useEffect(() => {
    const onRouteChange = () => {
      setIsPjTransferPortal(readIsPjTransferPortalFromUrl());
      setIsMonitoringPortal(readIsMonitoringPortalFromUrl());
      setIsCodeGsPortal(readIsCodeGsPortalFromUrl());
    };
    window.addEventListener('popstate', onRouteChange);
    window.addEventListener('hashchange', onRouteChange);
    return () => {
      window.removeEventListener('popstate', onRouteChange);
      window.removeEventListener('hashchange', onRouteChange);
    };
  }, []);

  const handleOpenMonitoringPortal = useCallback(() => {
    setIsMonitoringPortal(true);
    try {
      const base = (import.meta.env.BASE_URL || '/').replace(/\/+$/, '');
      const target = `${base}/monitoring`;
      window.history.pushState({}, '', target);
    } catch {
      // ignore
    }
  }, []);

  const handleExitMonitoringPortal = useCallback(() => {
    setIsMonitoringPortal(false);
    try {
      const base = import.meta.env.BASE_URL || '/';
      window.history.pushState({}, '', base);
    } catch {
      // ignore
    }
  }, []);

  const handleExitCodeGsPortal = useCallback(() => {
    setIsCodeGsPortal(false);
    try {
      const base = import.meta.env.BASE_URL || '/';
      window.history.pushState({}, '', base);
    } catch {
      // ignore
    }
  }, []);

  const handleExitPjTransferPortal = useCallback(() => {
    setIsPjTransferPortal(false);
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('portal');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    } catch {
      // ignore
    }
  }, []);

  // Sinkronisasi diam-diam saat proses simpan latar belakang selesai (URL foto/berkas/data terbaru dari pusat)
  useEffect(() => {
    const unsubSnap = apiService.onSnapshotUpdated((nextSnap) => {
      setSnapshot(nextSnap);
    });
    const unsubDomain = apiService.onDomainSyncUpdated((ev) => {
      switch (ev.type) {
        case 'tanggungan':
          setKafalahTanggunganRules(ev.items);
          if (ev.config) setKafalahTanggunganConfig(ev.config);
          break;
        case 'penyaluran':
          setPenyaluranKafalahList(ev.items);
          break;
        case 'tanggungan_config':
          setKafalahTanggunganConfig(ev.config);
          break;
        case 'leave_config':
          setLeaveConfig(ev.config);
          break;
        case 'ui_config':
          setUiExperienceConfig(ev.config);
          break;
        case 'maintenance_config':
          setMaintenanceConfig(ev.config);
          break;
        case 'scoring_config':
          setKinerjaScoringConfig(ev.config);
          break;
        case 'kinerja_init':
          setKinerjaInit(ev.data);
          break;
        case 'kinerja_verifikasi':
          setKinerjaVerifikasi((prev) => [...prev, ev.record]);
          break;
        case 'kinerja_report':
          setKinerjaReports((prev) => {
            const key = `${String(ev.record.id_pengguna || '').toUpperCase()}__${String(ev.record.bulan_laporan || '').toLowerCase()}`;
            const idx = prev.findIndex(
              (r) =>
                `${String(r.id_pengguna || '').toUpperCase()}__${String(r.bulan_laporan || '').toLowerCase()}` ===
                key
            );
            if (idx >= 0) {
              const copy = [...prev];
              copy[idx] = ev.record;
              return copy;
            }
            return [ev.record, ...prev];
          });
          break;
        case 'kelompok':
          setKelompokList(ev.items);
          break;
      }
    });
    const unsubRealtime = subscribeRealtimeUpdates((msg) => {
      if (msg.kind === 'branding_updated' && msg.branding) {
        setBranding(msg.branding);
      } else if (msg.kind === 'wa_permissions_updated' && msg.config) {
        setWaAdminPermissions(normalizeWaPermissionConfig(msg.config));
      } else if (msg.kind === 'app_push_config_updated' && msg.config) {
        setAppPushPopupConfig(msg.config);
      } else if (msg.kind === 'push_notifications_updated') {
        void fetchMyPushNotificationsRef.current(false);
      }
    });
    const unsubEvents = backgroundSyncQueue.onEvent((ev) => {
      if (ev.type === 'batch_done') {
        if (ev.batchCount === 1) {
          showToast(`${ev.lastLabel} berhasil tersimpan.`);
        } else {
          showToast(`${ev.batchCount} perubahan data berhasil tersimpan.`);
        }
      } else if (ev.type === 'task_error') {
        showToast(`Gagal menyimpan ${ev.task.label}: ${ev.error}`);
      }
    });
    return () => {
      unsubSnap();
      unsubDomain();
      unsubRealtime();
      unsubEvents();
    };
  }, [showToast]);

  // Simpan activeMenu terkini di ref agar sinkronisasi latar belakang tidak mengganggu formulir yang sedang diisi
  const activeMenuRef = useRef<MenuKey>(activeMenu);
  activeMenuRef.current = activeMenu;

  // Sinkronisasi ringan lintas perangkat tiap 5 menit (HANYA saat antrean kosong dan user TIDAK sedang mengisi formulir)
  const lastSilentCloudSyncRef = useRef<number>(Date.now());
  useEffect(() => {
    if (session.role === 'public') return;
    let cancelled = false;

    const isUserActivelyEditingForm = (): boolean => {
      const formMenus: MenuKey[] = ['laporan', 'perizinan', 'profil', 'akun', 'push_notifikasi', 'whatsapp_hub'];
      if (formMenus.includes(activeMenuRef.current)) return true;
      const el = document.activeElement as HTMLElement | null;
      if (!el) return false;
      const tag = el.tagName;
      return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || el.isContentEditable;
    };

    const runSilentCloudRefresh = async (minGapMs: number) => {
      if (cancelled) return;
      if (document.visibilityState !== 'visible') return;
      if (isUserActivelyEditingForm()) return;
      if (backgroundSyncQueue.getPendingCount() > 0) return;
      // Jangan timpa data lokal sesaat setelah antrean simpan baru selesai agar tidak bentrok dengan cache server
      const bgState = backgroundSyncQueue.getState();
      if (bgState.lastAllDoneAt > 0 && Date.now() - bgState.lastAllDoneAt < 25000) return;
      const now = Date.now();
      if (now - lastSilentCloudSyncRef.current < minGapMs) return;
      lastSilentCloudSyncRef.current = now;
      const refreshStartedAt = Date.now();

      try {
        const [bootRes, tangRes, penyaluranRes, repRes, verRes, histRes] = await Promise.all([
          apiService.bootstrap({ lite: true }),
          apiService.listKafalahTanggungan(),
          apiService.listPenyaluranKafalah(),
          apiService.listKinerjaReports(),
          apiService.listKinerjaVerifikasi(),
          apiService.listHistoricalArchive(),
        ]);
        if (cancelled || isUserActivelyEditingForm()) return;
        // Jika ada mutasi baru yang masuk atau baru selesai saat refresh berjalan, abaikan hasil refresh lama ini
        const latestBg = backgroundSyncQueue.getState();
        if (latestBg.pendingCount > 0 || latestBg.lastAllDoneAt >= refreshStartedAt) return;
        if (bootRes?.data) {
          setSnapshot(bootRes.data);
          if (Array.isArray(bootRes.data.kelompokDai)) {
            setKelompokList(bootRes.data.kelompokDai);
          }
          if (bootRes.data.branding) setBranding(bootRes.data.branding);
          if (bootRes.data.maintenanceConfig) setMaintenanceConfig(bootRes.data.maintenanceConfig);
        }
        if (Array.isArray(tangRes.items)) setKafalahTanggunganRules(tangRes.items);
        if (tangRes.config) setKafalahTanggunganConfig(tangRes.config);
        if (Array.isArray(penyaluranRes.items)) setPenyaluranKafalahList(penyaluranRes.items);
        if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
        if (verRes.ok && Array.isArray(verRes.records)) setKinerjaVerifikasi(verRes.records);
        if (histRes.ok && Array.isArray(histRes.records)) setHistoricalArchive(histRes.records);
      } catch {
        // abaikan jika sedang offline
      }
    };

    const intervalId = window.setInterval(() => {
      void runSilentCloudRefresh(295000);
    }, 300000);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
    };
  }, [session.role]);

  // Smooth directional menu selection
  const handleSelectMenu = useCallback(
    (nextMenu: MenuKey) => {
      if (nextMenu === activeMenu) return;
      const oldIdx = SIDEBAR_NAV_ITEMS.findIndex((i) => i.key === activeMenu);
      const newIdx = SIDEBAR_NAV_ITEMS.findIndex((i) => i.key === nextMenu);
      setSlideDir(newIdx >= oldIdx ? 1 : -1);
      setActiveMenu(nextMenu);
      if (nextMenu === 'dashboard') {
        setBerandaVisitSeq((n) => n + 1);
      }
      setNavTransitioning(true);
      if (navTimerRef.current) window.clearTimeout(navTimerRef.current);
      navTimerRef.current = window.setTimeout(() => setNavTransitioning(false), 320);
      window.scrollTo({ top: 0, behavior: 'smooth' });
      const desktopScroller = document.querySelector<HTMLElement>('[data-app-scroll-container="true"]');
      if (desktopScroller) {
        desktopScroller.scrollTo({ top: 0, behavior: 'smooth' });
      }
    },
    [activeMenu]
  );

  // Initial 2-stage bootstrap: instant IndexedDB hydrate + fast publicBootstrap -> Lite sync -> silent full details sync
  useEffect(() => {
    let cancelled = false;
    let liveArrived = false;

    void apiService.hydrateFromStore().then((stored) => {
      if (cancelled || liveArrived || !stored) return;
      setSnapshot(stored);
      if (stored.branding) setBranding(stored.branding);
      setIsBootstrapping(false);
    });

    // Fast ~1s public hydration so brand-new browsers immediately get latest logo, branding, contacts, landing photos, public stats & maintenance
    void apiService.fetchPublicBootstrap().then((pub) => {
      if (cancelled || liveArrived || !pub) return;
      if (pub.branding) setBranding(pub.branding);
      if (pub.maintenanceConfig) setMaintenanceConfig(pub.maintenanceConfig);
      setSnapshot((prev) => ({
        ...prev,
        documents: pub.documents ?? prev.documents,
        contacts: pub.contacts ?? prev.contacts,
        landingPhotos: pub.landingPhotos ?? prev.landingPhotos,
        landingPhotosConfig: pub.landingPhotosConfig ?? prev.landingPhotosConfig,
        publicStats: pub.publicStats ?? prev.publicStats,
        units: pub.units ?? prev.units,
        branding: pub.branding ?? prev.branding,
      }));
    });

    // Pastikan status Mode Pemeliharaan selalu segar di semua perangkat
    void apiService.getMaintenanceConfig().then((mRes) => {
      if (!cancelled && mRes.config) {
        setMaintenanceConfig(mRes.config);
      }
    });

    // Load live Laporan Kinerja schedule, reports & verification status for Dashboard & Kinerja module
    void apiService.getKinerjaInit().then((kRes) => {
      if (!cancelled && kRes.ok && kRes.data) {
        setKinerjaInit(kRes.data);
      }
    });
    void apiService.listKinerjaReports().then((rRes) => {
      if (!cancelled && rRes.ok && Array.isArray(rRes.reports)) {
        setKinerjaReports(rRes.reports);
      }
    });
    void apiService.listKinerjaVerifikasi().then((vRes) => {
      if (!cancelled && vRes.ok && Array.isArray(vRes.records)) {
        setKinerjaVerifikasi(vRes.records);
      }
    });
    void apiService.listHistoricalArchive().then((hRes) => {
      if (!cancelled && hRes.ok && Array.isArray(hRes.records)) {
        setHistoricalArchive(hRes.records);
      }
    });
    void apiService.getKinerjaScoringConfig().then((sRes) => {
      if (!cancelled && sRes.config) {
        setKinerjaScoringConfig(sRes.config);
      }
    });
    void apiService.getLeaveConfig().then((lRes) => {
      if (!cancelled && lRes.config) {
        setLeaveConfig(lRes.config);
      }
    });
    void apiService.getUiExperienceConfig().then((uiRes) => {
      if (!cancelled && uiRes.config) {
        setUiExperienceConfig(uiRes.config);
      }
    });
    void apiService.listKafalahTanggungan().then((ktRes) => {
      if (!cancelled) {
        if (Array.isArray(ktRes.items)) setKafalahTanggunganRules(ktRes.items);
        if (ktRes.config) setKafalahTanggunganConfig(ktRes.config);
      }
    });
    void apiService.listPenyaluranKafalah().then((pkRes) => {
      if (!cancelled && Array.isArray(pkRes.items)) {
        setPenyaluranKafalahList(pkRes.items);
      }
    });
    void apiService.listKelompokDai().then((klpRes) => {
      if (!cancelled && Array.isArray(klpRes.items)) {
        setKelompokList(klpRes.items);
      }
    });
    void apiService.getAppPushConfig().then((cfgRes) => {
      if (!cancelled && cfgRes.config) {
        setAppPushPopupConfig(cfgRes.config);
      }
    });

    apiService
      .bootstrap({ lite: true })
      .then((res) => {
        if (cancelled) return;
        liveArrived = true;
        setSnapshot(res.data);
        if (Array.isArray(res.data.kelompokDai)) {
          setKelompokList(res.data.kelompokDai);
        }
        if (res.data.branding) {
          setBranding(res.data.branding);
        }
        if (res.data.maintenanceConfig) {
          setMaintenanceConfig(res.data.maintenanceConfig);
        }
        if (res.notice) showToast(res.notice);
        setIsBootstrapping(false);

        // Stage 2: hydrate full 69-column profiles & placement history silently in background
        if (res.mode === 'lite') {
          void apiService.bootstrapDetails(res.data).then((fullSnap) => {
            if (!cancelled && fullSnap) {
              setSnapshot(fullSnap);
            }
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsBootstrapping(false);
      });

    return () => {
      cancelled = true;
    };
  }, [showToast]);

  // Persist active session (kecuali Super Admin memilih tidak tetap masuk di perangkat ini)
  useEffect(() => {
    try {
      if (session.role === 'super_admin' && session.keepSignedIn === false) {
        localStorage.setItem(SESSION_KEY, JSON.stringify({ role: 'public', userId: '' }));
      } else {
        localStorage.setItem(SESSION_KEY, JSON.stringify(session));
      }
    } catch {
      // ignore
    }
  }, [session]);

  const handleForceSuperAdminLogout = useCallback(
    (reason?: string) => {
      try {
        localStorage.removeItem(SESSION_KEY);
      } catch {
        // ignore
      }
      setSession({ role: 'public', userId: '' });
      setActiveMenu('dashboard');
      showToast(
        reason ||
          'Sesi Super Admin di perangkat ini telah dikeluarkan. Silakan masuk ulang menggunakan Kata Sandi & OTP WhatsApp.'
      );
    },
    [showToast]
  );

  // Verifikasi berkala sesi Super Admin ke server agar fitur "Keluarkan Perangkat" langsung memutus perangkat target
  useEffect(() => {
    const isSuperOwnedSession =
      session.role === 'super_admin' ||
      (session.userId || '').trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
    if (!isSuperOwnedSession) return;

    const token = String(session.superAdminSessionToken || '').trim();
    if (!token) {
      handleForceSuperAdminLogout(
        'Sesi Super Admin memerlukan verifikasi OTP WhatsApp. Silakan masuk ulang.'
      );
      return;
    }

    let cancelled = false;
    const checkNow = async () => {
      const res = await apiService.verifySuperAdminSession(token);
      if (cancelled) return;
      if (!res.ok && res.revoked) {
        handleForceSuperAdminLogout(
          res.error ||
            'Sesi Super Admin di perangkat ini telah dikeluarkan dari jarak jauh. Silakan masuk ulang dengan OTP WhatsApp.'
        );
      }
    };

    void checkNow();
    const intervalId = window.setInterval(() => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkNow();
      }
    }, 45_000);

    const handleResumeCheck = () => {
      if (typeof document === 'undefined' || document.visibilityState === 'visible') {
        void checkNow();
      }
    };
    window.addEventListener('focus', handleResumeCheck);
    document.addEventListener('visibilitychange', handleResumeCheck);

    return () => {
      cancelled = true;
      window.clearInterval(intervalId);
      window.removeEventListener('focus', handleResumeCheck);
      document.removeEventListener('visibilitychange', handleResumeCheck);
    };
  }, [session.role, session.userId, session.superAdminSessionToken, handleForceSuperAdminLogout]);

  const handleUpdateSuite = useCallback(
    (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => {
      setSuite((prev) => {
        const next = updater(prev);
        superAdminService.saveSuite(next);
        return next;
      });
    },
    []
  );

  const handleAppendNotificationLog = useCallback(
    (entry: NotificationLogEntry) => {
      handleUpdateSuite((prev) => ({
        ...prev,
        notificationLogs: [entry, ...(prev.notificationLogs || [])].slice(0, 60),
      }));
    },
    [handleUpdateSuite]
  );

  const currentUser: UserAccount = useMemo(() => {
    const sessionUidUpper = (session.userId || '').trim().toUpperCase();
    // 1. Cek di daftar Admin terpisah (Sheet 13_Admin)
    const matchedAdmin = (snapshot.admins || []).find(
      (a) => a.id.trim().toUpperCase() === sessionUidUpper
    );
    if (matchedAdmin) {
      const aRole: AuthRole =
        matchedAdmin.role === 'pj_transfer'
          ? 'pj_transfer'
          : matchedAdmin.role === 'admin_viewer'
            ? 'admin_viewer'
            : matchedAdmin.gender === 'P'
              ? 'admin_muslimah'
              : 'admin';
      const isViewer = aRole === 'admin_viewer';
      return {
        ...FALLBACK_LIVE_SESSION_USER,
        id: matchedAdmin.id,
        namaLengkap: matchedAdmin.nama,
        role: aRole,
        roles: [aRole],
        gender: matchedAdmin.gender,
        whatsapp: matchedAdmin.whatsapp,
        email: matchedAdmin.email || '',
        statusKeaktifan: matchedAdmin.status === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        readOnly: isViewer,
        allowedMenus: isViewer
          ? Array.isArray(matchedAdmin.allowedMenus) && matchedAdmin.allowedMenus.length > 0
            ? matchedAdmin.allowedMenus
            : ['laporan', 'kisah_cerita']
          : undefined,
        genderScope: isViewer
          ? matchedAdmin.genderScope === 'L' || matchedAdmin.genderScope === 'P'
            ? matchedAdmin.genderScope
            : 'ALL'
          : undefined,
        nomorSK: matchedAdmin.kodeVerifikator || '',
        profil: {
          ...FALLBACK_LIVE_SESSION_USER.profil,
          namaLengkapTanpaGelar: matchedAdmin.nama,
        },
      };
    }

    if (session.role === 'public' || !sessionUidUpper) {
      return buildSafePlaceholderUser('public', '');
    }

    // 2. Cek di daftar SDM Dai/Daiyah & Super Admin
    const byId = snapshot.users.find((u) => u.id.toUpperCase() === sessionUidUpper);
    if (byId) {
      if (byId.id.toUpperCase() === SUPER_ADMIN_PRIMARY_ID) {
        return {
          ...byId,
          id: SUPER_ADMIN_PRIMARY_ID,
          role: 'super_admin',
          roles: [...SUPER_ADMIN_ALL_ROLES],
          statusKeaktifan: 'Aktif',
        };
      }
      return byId;
    }
    if (sessionUidUpper === SUPER_ADMIN_PRIMARY_ID && session.superAdminSessionToken) {
      return FALLBACK_LIVE_SESSION_USER;
    }
    // JANGAN PERNAH jatuh balik (fallback) ke users[0] atau Super Admin saat data masih dimuat!
    return buildSafePlaceholderUser(session.role, session.userId);
  }, [snapshot.users, snapshot.admins, session.userId, session.role, session.superAdminSessionToken]);

  const monitoringActor = useMemo(
    () => ({
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    }),
    [currentUser.id, currentUser.namaLengkap, session.role]
  );

  // Automatically record active authenticated non-Super Admin account to local 1-click Login History
  useEffect(() => {
    const sessionUid = (session.userId || '').trim().toUpperCase();
    const curUid = (currentUser?.id || '').trim().toUpperCase();
    if (
      session.role !== 'public' &&
      session.role !== 'super_admin' &&
      sessionUid !== '' &&
      curUid === sessionUid &&
      curUid !== SUPER_ADMIN_PRIMARY_ID &&
      currentUser.namaLengkap !== 'Memuat akun...' &&
      currentUser.namaLengkap !== 'Pengunjung Publik'
    ) {
      recordLoginHistory({
        userId: currentUser.id,
        namaLengkap: currentUser.namaLengkap,
        role: session.role,
        gender: currentUser.gender,
      });
    }
  }, [session.role, session.userId, currentUser.id, currentUser.namaLengkap, currentUser.gender]);

  // Muat konfigurasi hak akses menu WhatsApp untuk Admin dari backend
  useEffect(() => {
    if (
      session.role !== 'super_admin' &&
      session.role !== 'admin' &&
      session.role !== 'admin_muslimah'
    ) {
      return;
    }
    let cancelled = false;
    apiService
      .getWaAdminPermissions({
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        actorRole: session.role,
      })
      .then((res) => {
        if (!cancelled && res.config) {
          setWaAdminPermissions(normalizeWaPermissionConfig(res.config));
        }
      })
      .catch(() => {
        // gunakan cache lokal
      });
    return () => {
      cancelled = true;
    };
  }, [session.role, currentUser.id, currentUser.namaLengkap]);

  const handleSaveWaAdminPermissions = useCallback(
    async (nextCfg: WaAdminPermissionConfig) => {
      const normalized = normalizeWaPermissionConfig(nextCfg);
      setWaAdminPermissions(normalized);
      const res = await apiService.saveWaAdminPermissions(normalized, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        actorRole: session.role,
      });
      if (res.ok && res.config) {
        const finalCfg = normalizeWaPermissionConfig(res.config);
        setWaAdminPermissions(finalCfg);
        broadcastRealtimeUpdate({
          kind: 'wa_permissions_updated',
          config: finalCfg,
          updatedAt: Date.now(),
        });
      } else {
        broadcastRealtimeUpdate({
          kind: 'wa_permissions_updated',
          config: normalized,
          updatedAt: Date.now(),
        });
      }
      return { ok: res.ok, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap, session.role]
  );

  const canAccessWhatsAppHub = useMemo(() => {
    if (session.role === 'public') return false;
    return resolveUserWaPermissions(
      session.role as AuthRole,
      currentUser.id,
      waAdminPermissions
    ).hasAnyAccess;
  }, [session.role, currentUser.id, waAdminPermissions]);

  // Simpan pengaturan pop-up Beranda (khusus Super Admin)
  const handleSaveAppPushPopupConfig = useCallback(
    async (nextCfg: AppPushPopupConfig) => {
      setAppPushPopupConfig(nextCfg);
      const res = await apiService.saveAppPushConfig(nextCfg, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        actorRole: session.role,
      });
      if (res.config) {
        setAppPushPopupConfig(res.config);
        broadcastRealtimeUpdate({
          kind: 'app_push_config_updated',
          config: res.config,
          updatedAt: Date.now(),
        });
      } else {
        broadcastRealtimeUpdate({
          kind: 'app_push_config_updated',
          config: nextCfg,
          updatedAt: Date.now(),
        });
      }
      return { ok: res.ok, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap, session.role]
  );

  // Penjaga agar polling lama tidak mengembalikan status belum dibaca / badge 1 setelah klik Baca Semua
  const locallyReadNotifIdsRef = useRef<Set<string>>(new Set());
  const markedAllReadBeforeMsRef = useRef<number>(0);
  const pushFetchSeqRef = useRef<number>(0);
  const fetchMyPushNotificationsRef = useRef<(triggerOsNotify?: boolean) => Promise<void>>(async () => {});

  // Reset penjaga lokal saat berganti pengguna
  useEffect(() => {
    locallyReadNotifIdsRef.current = new Set();
    markedAllReadBeforeMsRef.current = 0;
  }, [currentUser.id]);

  // Laporkan status instalasi PWA, mode login mobile app, & izin notifikasi perangkat pengguna
  const reportCurrentUserDeviceStatus = useCallback(
    async (forceLoginEvent = false) => {
      if (session.role === 'public' || !currentUser?.id) return;
      const standalone = checkStandaloneMode();
      const installedApp = standalone || pwaStatus.installedEver || pwaStatus.isInstalled;
      const platform = detectDevicePlatform();
      const notifPerm = readNotificationPermission();
      const loginKey = `${currentUser.id.toUpperCase()}:${session.role}`;
      const isLoginEvent = forceLoginEvent || lastLoginReportUserRef.current !== loginKey;
      const sig = `${loginKey}|${standalone ? 1 : 0}|${installedApp ? 1 : 0}|${notifPerm}|${platform.platformLabel}`;

      if (!isLoginEvent && lastDeviceReportKeyRef.current === sig) return;
      lastDeviceReportKeyRef.current = sig;
      lastLoginReportUserRef.current = loginKey;

      const res = await apiService.reportUserAppDeviceStatus({
        userId: currentUser.id,
        namaLengkap: currentUser.namaLengkap,
        role: session.role,
        gender: currentUser.gender || 'L',
        isStandalone: standalone,
        installedApp,
        isMobileDevice: platform.isMobileDevice,
        loggedInViaMobileApp: standalone,
        isLoginEvent,
        platform: platform.platformLabel,
        notificationPermission: notifPerm,
        userAgentShort: platform.userAgentShort,
      });
      if (res.ok && res.item) {
        setMyDeviceStatus(res.item);
        try {
          localStorage.setItem(
            `sapadai_my_device_status_v1_${currentUser.id.toUpperCase()}`,
            JSON.stringify(res.item)
          );
        } catch {
          // ignore
        }
        broadcastRealtimeUpdate({
          kind: 'app_device_status_updated',
          updatedAt: Date.now(),
        });
      } else {
        // Jika gagal terkirim (jaringan/server sibuk), reset signature agar otomatis mencoba ulang saat aktif kembali
        if (lastDeviceReportKeyRef.current === sig) {
          lastDeviceReportKeyRef.current = '';
        }
        if (isLoginEvent && lastLoginReportUserRef.current === loginKey) {
          lastLoginReportUserRef.current = '';
        }
      }
    },
    [
      session.role,
      currentUser.id,
      currentUser.namaLengkap,
      currentUser.gender,
      pwaStatus.installedEver,
      pwaStatus.isInstalled,
    ]
  );

  // Muat cepat status perangkat tercatat milik akun yang login dari cache lokal
  useEffect(() => {
    if (session.role === 'public' || !currentUser?.id) {
      setMyDeviceStatus(null);
      return;
    }
    try {
      const raw = localStorage.getItem(
        `sapadai_my_device_status_v1_${currentUser.id.toUpperCase()}`
      );
      if (raw) {
        const parsed = JSON.parse(raw) as AppDeviceStatusItem;
        if (parsed?.userId?.toUpperCase() === currentUser.id.toUpperCase()) {
          setMyDeviceStatus(parsed);
          return;
        }
      }
    } catch {
      // ignore
    }
    setMyDeviceStatus(null);
  }, [session.role, currentUser.id]);

  useEffect(() => {
    if (session.role === 'public' || !currentUser?.id) {
      lastDeviceReportKeyRef.current = '';
      lastLoginReportUserRef.current = '';
      return;
    }
    void reportCurrentUserDeviceStatus(false);
  }, [
    session.role,
    currentUser.id,
    pwaStatus.isInstalled,
    pwaStatus.installedEver,
    pwaStatus.notificationPermission,
    reportCurrentUserDeviceStatus,
  ]);

  // Ambil daftar push notifikasi pengguna + tampilkan notifikasi sistem OS jika izin aktif
  const fetchMyPushNotifications = useCallback(
    async (triggerOsNotify = true) => {
      if (session.role === 'public' || !currentUser?.id) {
        setMyPushNotifications([]);
        setMyPushUnreadCount(0);
        void syncAppIconBadge(0);
        return;
      }
      const seq = ++pushFetchSeqRef.current;
      setLoadingMyPush(true);
      try {
        const res = await apiService.getMyPushNotifications(currentUser.id);
        if (seq !== pushFetchSeqRef.current) return;
        if (res.ok) {
          const mergedItems = res.items.map((item) => {
            const locallyRead =
              item.isRead ||
              locallyReadNotifIdsRef.current.has(item.id) ||
              (markedAllReadBeforeMsRef.current > 0 &&
                (item.createdAtMs || 0) <= markedAllReadBeforeMsRef.current);
            return locallyRead === item.isRead ? item : { ...item, isRead: true };
          });
          const mergedUnread = mergedItems.filter((it) => !it.isRead).length;
          setMyPushNotifications(mergedItems);
          setMyPushUnreadCount(mergedUnread);
          void syncAppIconBadge(mergedUnread);

          if (triggerOsNotify && readNotificationPermission() === 'granted') {
            let changed = false;
            const unreadFresh = mergedItems.filter(
              (item) => !item.isRead && !seenOsNotifIdsRef.current.has(item.id)
            );
            for (const item of unreadFresh.slice(0, 3)) {
              const shown = await showSystemNotification({
                title: item.title,
                body: item.body,
                tag: `sapadai-push-${item.id}`,
                menuKey: item.targetMenu || 'dashboard',
                notificationId: item.id,
              });
              if (shown) {
                seenOsNotifIdsRef.current.add(item.id);
                changed = true;
              }
            }
            if (changed) {
              try {
                const arr = Array.from(seenOsNotifIdsRef.current).slice(-120);
                localStorage.setItem('sapadai_os_notified_ids_v1', JSON.stringify(arr));
              } catch {
                // ignore
              }
            }
          }
        }
      } finally {
        if (seq === pushFetchSeqRef.current) {
          setLoadingMyPush(false);
        }
      }
    },
    [session.role, currentUser.id]
  );

  useEffect(() => {
    fetchMyPushNotificationsRef.current = fetchMyPushNotifications;
  }, [fetchMyPushNotifications]);

  const handleMarkPushRead = useCallback(
    async (notificationId: string) => {
      if (session.role === 'public' || !currentUser?.id || !notificationId) return;
      locallyReadNotifIdsRef.current.add(notificationId);
      let nextUnread = 0;
      setMyPushNotifications((prev) => {
        const nextList = prev.map((item) =>
          item.id === notificationId ? { ...item, isRead: true } : item
        );
        nextUnread = nextList.filter((it) => !it.isRead).length;
        setMyPushUnreadCount(nextUnread);
        void syncAppIconBadge(nextUnread, { closeTag: `sapadai-push-${notificationId}` });
        return nextList;
      });

      let res = await apiService.markPushNotificationRead({
        userId: currentUser.id,
        notificationId,
      });
      if (!res.ok) {
        await new Promise((r) => window.setTimeout(r, 1200));
        res = await apiService.markPushNotificationRead({
          userId: currentUser.id,
          notificationId,
        });
      }
      if (res.ok) {
        broadcastRealtimeUpdate({
          kind: 'push_notifications_updated',
          updatedAt: Date.now(),
        });
      }
    },
    [session.role, currentUser.id]
  );

  const handleMarkAllPushRead = useCallback(async () => {
    if (session.role === 'public' || !currentUser?.id) return;
    markedAllReadBeforeMsRef.current = Date.now() + 5000;
    setMyPushNotifications((prev) => {
      prev.forEach((item) => locallyReadNotifIdsRef.current.add(item.id));
      return prev.map((item) => ({ ...item, isRead: true }));
    });
    setMyPushUnreadCount(0);
    void syncAppIconBadge(0, { closeAllWhenZero: true });

    let res = await apiService.markPushNotificationRead({
      userId: currentUser.id,
      markAll: true,
    });
    if (!res.ok) {
      await new Promise((r) => window.setTimeout(r, 1200));
      res = await apiService.markPushNotificationRead({
        userId: currentUser.id,
        markAll: true,
      });
    }
    if (res.ok) {
      broadcastRealtimeUpdate({
        kind: 'push_notifications_updated',
        updatedAt: Date.now(),
      });
    }
  }, [session.role, currentUser.id]);

  // Jika dibuka dari klik notifikasi OS via ?notifId=..., tandai otomatis sudah dibaca
  useEffect(() => {
    if (session.role === 'public' || !currentUser?.id || typeof window === 'undefined') return;
    try {
      const url = new URL(window.location.href);
      const notifId = url.searchParams.get('notifId');
      if (notifId) {
        url.searchParams.delete('notifId');
        window.history.replaceState({}, '', url.pathname + url.search + url.hash);
        void handleMarkPushRead(notifId);
      }
    } catch {
      // ignore
    }
  }, [session.role, currentUser.id, handleMarkPushRead]);

  useEffect(() => {
    if (session.role === 'public' || !currentUser?.id) {
      setMyPushNotifications([]);
      setMyPushUnreadCount(0);
      void syncAppIconBadge(0);
      void syncServiceWorkerPushMeta(null);
      return;
    }
    let cancelled = false;
    let lastPushCheckAt = Date.now();
    void fetchMyPushNotifications(true);

    if (readNotificationPermission() === 'granted') {
      const gasUrl = apiService.getConfig().gasEndpointUrl;
      void syncServiceWorkerPushMeta({ gasUrl, userId: currentUser.id });
    }

    // Begitu Service Worker selesai aktif, pastikan notifikasi belum dibaca langsung muncul di tray HP
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker.ready
        .then(() => {
          if (cancelled) return;
          if (readNotificationPermission() === 'granted') {
            const gasUrl = apiService.getConfig().gasEndpointUrl;
            void syncServiceWorkerPushMeta({ gasUrl, userId: currentUser.id });
            void fetchMyPushNotifications(true);
          }
        })
        .catch(() => {});
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        lastPushCheckAt = Date.now();
        void fetchMyPushNotifications(true);
      }
    }, 35000);
    const handleVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPushCheckAt >= 12000) {
        lastPushCheckAt = Date.now();
        void fetchMyPushNotifications(true);
      }
    };
    const handleFocus = () => {
      if (Date.now() - lastPushCheckAt >= 15000) {
        lastPushCheckAt = Date.now();
        void fetchMyPushNotifications(true);
      }
    };
    const handleOnline = () => {
      lastPushCheckAt = Date.now();
      void fetchMyPushNotifications(true);
    };
    document.addEventListener('visibilitychange', handleVisible);
    window.addEventListener('focus', handleFocus);
    window.addEventListener('online', handleOnline);
    return () => {
      cancelled = true;
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', handleVisible);
      window.removeEventListener('focus', handleFocus);
      window.removeEventListener('online', handleOnline);
    };
  }, [session.role, currentUser.id, pwaStatus.notificationPermission, fetchMyPushNotifications]);

  // Dengarkan klik notifikasi sistem dari Service Worker untuk navigasi langsung ke menu terkait
  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const onSwMessage = (event: MessageEvent) => {
      const data = event.data as
        | { type?: string; menuKey?: string; notificationId?: string }
        | undefined;
      if (!data || data.type !== 'SAPADAI_PUSH_NAVIGATE') return;
      if (data.notificationId) {
        void handleMarkPushRead(data.notificationId);
      }
      if (data.menuKey && data.menuKey !== 'none') {
        handleSelectMenu(data.menuKey as MenuKey);
      }
    };
    navigator.serviceWorker.addEventListener('message', onSwMessage);
    return () => {
      navigator.serviceWorker.removeEventListener('message', onSwMessage);
    };
  }, [handleMarkPushRead, handleSelectMenu]);

  // Logika Pop-up Instalasi Mobile App & Aktifkan Notifikasi di Beranda (dikontrol Super Admin)
  useEffect(() => {
    if (session.role === 'public' || !currentUser?.id) {
      popupOpenedManuallyRef.current = false;
      setInstallPopupOpen(false);
      lastPopupTriggeredKeyRef.current = '';
      return;
    }

    const uidKey = currentUser.id.toUpperCase();
    const standaloneNow = checkStandaloneMode();
    const appAlreadyInstalled =
      standaloneNow || pwaStatus.installedEver || pwaStatus.isInstalled;
    const notifAlreadyGranted = readNotificationPermission() === 'granted';

    const recordedCompleteOnServer = Boolean(
      myDeviceStatus &&
        myDeviceStatus.userId?.toUpperCase() === uidKey &&
        myDeviceStatus.installedApp &&
        myDeviceStatus.loggedInViaMobileApp &&
        myDeviceStatus.notificationPermission === 'granted'
    );
    const completeOnCurrentDevice = standaloneNow && notifAlreadyGranted;

    // Jika Dai sudah tercatat install, sudah login lewat Mobile App, dan sudah mengaktifkan notifikasi -> selalu sembunyikan pop-up otomatis
    if (recordedCompleteOnServer || completeOnCurrentDevice) {
      if (!popupOpenedManuallyRef.current) {
        setInstallPopupOpen(false);
      }
      return;
    }

    if (activeMenu !== 'dashboard') return;
    if (!appPushPopupConfig.enabled || appPushPopupConfig.frequency === 'disabled') return;

    if (
      appPushPopupConfig.targetRoles === 'dai_only' &&
      session.role !== 'dai' &&
      session.role !== 'daiyah'
    ) {
      return;
    }

    if (appPushPopupConfig.hideWhenBothActive && appAlreadyInstalled && notifAlreadyGranted) {
      if (!popupOpenedManuallyRef.current) {
        setInstallPopupOpen(false);
      }
      return;
    }

    const visitKey = `${uidKey}:${session.role}:${berandaVisitSeq}:${appPushPopupConfig.frequency}`;
    if (lastPopupTriggeredKeyRef.current === visitKey) return;

    if (appPushPopupConfig.frequency === 'once_per_session') {
      try {
        if (sessionStorage.getItem(`sapadai_install_popup_seen_${uidKey}`) === '1') {
          return;
        }
      } catch {
        // ignore
      }
    } else if (appPushPopupConfig.frequency === 'once_per_day') {
      try {
        const lastTs = Number(localStorage.getItem(`sapadai_install_popup_seen_at_${uidKey}`) || '0');
        if (lastTs && Date.now() - lastTs < 24 * 60 * 60 * 1000) {
          return;
        }
      } catch {
        // ignore
      }
    }

    lastPopupTriggeredKeyRef.current = visitKey;
    const timer = window.setTimeout(() => {
      popupOpenedManuallyRef.current = false;
      setInstallPopupOpen(true);
      try {
        if (appPushPopupConfig.frequency === 'once_per_session') {
          sessionStorage.setItem(`sapadai_install_popup_seen_${uidKey}`, '1');
        } else if (appPushPopupConfig.frequency === 'once_per_day') {
          localStorage.setItem(`sapadai_install_popup_seen_at_${uidKey}`, String(Date.now()));
        }
      } catch {
        // ignore
      }
    }, 850);

    return () => window.clearTimeout(timer);
  }, [
    session.role,
    currentUser.id,
    activeMenu,
    berandaVisitSeq,
    appPushPopupConfig,
    myDeviceStatus,
    pwaStatus.installedEver,
    pwaStatus.isInstalled,
    pwaStatus.notificationPermission,
  ]);

  const isReadOnlyViewer = session.role === 'admin_viewer';
  const viewerAllowedMenus = useMemo<MenuKey[]>(() => {
    if (!isReadOnlyViewer) return [];
    const list = currentUser.allowedMenus;
    return Array.isArray(list) && list.length > 0 ? list : ['laporan', 'kisah_cerita'];
  }, [isReadOnlyViewer, currentUser.allowedMenus]);

  const viewerGenderScope: 'ALL' | 'L' | 'P' =
    isReadOnlyViewer && (currentUser.genderScope === 'L' || currentUser.genderScope === 'P')
      ? currentUser.genderScope
      : 'ALL';

  // Keep activeMenu valid when switching roles or when admin_viewer menus change
  useEffect(() => {
    if (session.role === 'public') return;
    const allowed = SIDEBAR_NAV_ITEMS.filter((item) => {
      if (session.role === 'admin_viewer') {
        return viewerAllowedMenus.includes(item.key);
      }
      if (item.key === 'whatsapp_hub') return canAccessWhatsAppHub;
      return item.roles.includes(session.role as AuthRole);
    }).map((i) => i.key);
    if (!allowed.includes(activeMenu)) {
      setActiveMenu(allowed[0] || 'laporan');
    }
  }, [session.role, activeMenu, canAccessWhatsAppHub, viewerAllowedMenus]);

  // Reset daftar menu yang pernah dibuka HANYA saat berganti sesi / akun (gunakan session.userId agar hidrasi snapshot tidak pernah me-reset modul)
  const sessionMenuOwnerKey = `${session.role}:${(session.userId || currentUser.id || 'ANON').trim().toUpperCase()}`;
  const prevMenuOwnerKeyRef = useRef<string>(sessionMenuOwnerKey);
  useEffect(() => {
    if (prevMenuOwnerKeyRef.current !== sessionMenuOwnerKey) {
      prevMenuOwnerKeyRef.current = sessionMenuOwnerKey;
      setVisitedMenus([activeMenu]);
      return;
    }
    setVisitedMenus((prev) => (prev.includes(activeMenu) ? prev : [...prev, activeMenu]));
  }, [activeMenu, sessionMenuOwnerKey]);

  // Strictly RBAC-scoped data views (pre-Kelompok filter)
  const roleScopedUsers = useMemo(
    () => filterUsersByRole(snapshot.users, session.role, currentUser?.id || '', viewerGenderScope),
    [snapshot.users, session.role, currentUser?.id, viewerGenderScope]
  );

  const roleScopedReports = useMemo(
    () => filterRecordsByRole(snapshot.reports, session.role, currentUser?.id || '', viewerGenderScope),
    [snapshot.reports, session.role, currentUser?.id, viewerGenderScope]
  );

  const roleScopedKafalah = useMemo(
    () => filterRecordsByRole(snapshot.kafalah, session.role, currentUser?.id || '', viewerGenderScope),
    [snapshot.kafalah, session.role, currentUser?.id, viewerGenderScope]
  );

  const roleScopedLeaves = useMemo(
    () => filterRecordsByRole(snapshot.leaves, session.role, currentUser?.id || '', viewerGenderScope),
    [snapshot.leaves, session.role, currentUser?.id, viewerGenderScope]
  );

  // Kelompok Dai yang dipimpin oleh user yang sedang login (PJ Dai)
  const myPjKelompoks = useMemo(() => {
    if (session.role === 'public') return [];
    return getKelompokForUser(kelompokList, currentUser, session.role);
  }, [kelompokList, currentUser, session.role]);

  // Saat PJ Dai (Admin / Admin Muslimah) login, default filter otomatis menampilkan Dai yang menjadi PJ-nya saja
  useEffect(() => {
    if (session.role === 'public') {
      pjAutoScopeAppliedRef.current = '';
      setActiveKelompokFilter(KELOMPOK_FILTER_ALL);
      return;
    }
    const isAdminPjRole = session.role === 'admin' || session.role === 'admin_muslimah';
    const sessionScopeKey = `${session.role}:${currentUser.id.toUpperCase()}:${myPjKelompoks.map((k) => k.id).join(',')}`;

    if (pjAutoScopeAppliedRef.current === sessionScopeKey) return;

    if (isAdminPjRole && myPjKelompoks.length > 0) {
      const defaultVal =
        myPjKelompoks.length === 1 ? myPjKelompoks[0].id : KELOMPOK_FILTER_MY_PJ;
      setActiveKelompokFilter(defaultVal);
      pjAutoScopeAppliedRef.current = sessionScopeKey;
    } else if (!pjAutoScopeAppliedRef.current.startsWith(`${session.role}:${currentUser.id.toUpperCase()}:`)) {
      setActiveKelompokFilter(KELOMPOK_FILTER_ALL);
      pjAutoScopeAppliedRef.current = sessionScopeKey;
    }
  }, [session.role, currentUser.id, myPjKelompoks]);

  // Set ID Dai yang aktif sesuai Filter Kelompok Dai (null = tampilkan semua sesuai role)
  const allowedKelompokDaiIds = useMemo(() => {
    if (session.role === 'public' || session.role === 'dai' || session.role === 'daiyah') {
      return null;
    }
    return getKelompokAllowedDaiIdSet(
      activeKelompokFilter,
      kelompokList,
      myPjKelompoks,
      roleScopedUsers
    );
  }, [session.role, activeKelompokFilter, kelompokList, myPjKelompoks, roleScopedUsers]);

  // Effective filtered views applied consistently across ALL menus
  const scopedUsers = useMemo(
    () => filterUsersByKelompok(roleScopedUsers, allowedKelompokDaiIds),
    [roleScopedUsers, allowedKelompokDaiIds]
  );

  const scopedReports = useMemo(
    () => filterRecordsByDaiIds(roleScopedReports, allowedKelompokDaiIds, (r) => r.userId),
    [roleScopedReports, allowedKelompokDaiIds]
  );

  const scopedKafalah = useMemo(
    () => filterRecordsByDaiIds(roleScopedKafalah, allowedKelompokDaiIds, (k) => k.userId),
    [roleScopedKafalah, allowedKelompokDaiIds]
  );

  const scopedLeaves = useMemo(
    () => filterRecordsByDaiIds(roleScopedLeaves, allowedKelompokDaiIds, (l) => l.userId),
    [roleScopedLeaves, allowedKelompokDaiIds]
  );

  const effectiveKinerjaReports = useMemo(
    () => filterRecordsByDaiIds(kinerjaReports, allowedKelompokDaiIds, (r) => r.id_pengguna),
    [kinerjaReports, allowedKelompokDaiIds]
  );

  const effectiveKinerjaVerifikasi = useMemo(
    () => filterRecordsByDaiIds(kinerjaVerifikasi, allowedKelompokDaiIds, (v) => v.id_dai),
    [kinerjaVerifikasi, allowedKelompokDaiIds]
  );

  const effectiveTanggunganRules = useMemo(
    () => filterRecordsByDaiIds(kafalahTanggunganRules, allowedKelompokDaiIds, (r) => r.daiId),
    [kafalahTanggunganRules, allowedKelompokDaiIds]
  );

  const effectiveDisbursements = useMemo(
    () => filterRecordsByDaiIds(penyaluranKafalahList, allowedKelompokDaiIds, (d) => d.daiId),
    [penyaluranKafalahList, allowedKelompokDaiIds]
  );

  const effectivePlacementHistory = useMemo(
    () =>
      filterRecordsByDaiIds(
        snapshot.placementHistory || [],
        allowedKelompokDaiIds,
        (h) => h.idDai
      ),
    [snapshot.placementHistory, allowedKelompokDaiIds]
  );

  const effectiveActivityLogs = useMemo(() => {
    const logs = snapshot.activityLogs || [];
    if (!allowedKelompokDaiIds) return logs;
    return logs.filter((log) => {
      const target = String(log.targetId || '').trim().toUpperCase();
      const actor = String(log.actorId || '').trim().toUpperCase();
      return allowedKelompokDaiIds.has(target) || allowedKelompokDaiIds.has(actor);
    });
  }, [snapshot.activityLogs, allowedKelompokDaiIds]);

  const kelompokFilterCtxValue = useMemo(() => {
    const canUseKelompokFilter =
      session.role === 'super_admin' ||
      session.role === 'admin' ||
      session.role === 'admin_muslimah';
    const selectedKelompok =
      kelompokList.find((k) => k.id === activeKelompokFilter) || null;
    return {
      canUseKelompokFilter,
      kelompokList,
      myPjKelompoks,
      activeKelompokFilter,
      setActiveKelompokFilter,
      totalRoleScopedCount: roleScopedUsers.length,
      filteredScopedCount: scopedUsers.length,
      isKelompokFiltered: activeKelompokFilter !== KELOMPOK_FILTER_ALL,
      selectedKelompok,
    };
  }, [
    session.role,
    kelompokList,
    myPjKelompoks,
    activeKelompokFilter,
    roleScopedUsers.length,
    scopedUsers.length,
  ]);

  const triggerBriefLoader = useCallback((label: string, durationMs = 360) => {
    setSyncingOverlay((prev) => ({ active: true, label, seed: prev.seed + 1 }));
    window.setTimeout(() => {
      setSyncingOverlay((prev) => ({ ...prev, active: false }));
    }, durationMs);
  }, []);

  const handleRefreshAdmins = useCallback(async () => {
    const [admRes, klpRes] = await Promise.all([
      apiService.listAdmins(),
      apiService.listKelompokDai(),
    ]);
    if (admRes.ok) {
      setSnapshot((prev) => ({ ...prev, admins: admRes.admins }));
    }
    if (Array.isArray(klpRes.items)) {
      setKelompokList(klpRes.items);
    }
  }, []);

  const handleSaveAdmin = useCallback(
    async (
      payload: Omit<AdminAccount, 'id' | 'role'> & { id?: string; role?: AdminAccount['role'] }
    ) => {
      const res = await apiService.saveAdmin(payload, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
      });
      if (res.ok) {
        setSnapshot((prev) => ({ ...prev, admins: res.admins }));
      }
      return { ok: res.ok, admin: res.admin, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap]
  );

  const handleDeleteAdmin = useCallback(
    async (id: string) => {
      const res = await apiService.deleteAdmin(id, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
      });
      if (res.ok) {
        setSnapshot((prev) => ({ ...prev, admins: res.admins }));
      }
      return { ok: res.ok, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap]
  );

  const handleSaveKelompok = useCallback(
    async (
      payload: Partial<KelompokDai> & {
        namaKelompok: string;
        pjNama: string;
        memberIds: string[];
      }
    ) => {
      const res = await apiService.saveKelompokDai(payload, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
      });
      if (Array.isArray(res.items)) {
        setKelompokList(res.items);
      }
      return { ok: res.ok, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap]
  );

  const handleDeleteKelompok = useCallback(
    async (id: string) => {
      const res = await apiService.deleteKelompokDai(id, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
      });
      if (Array.isArray(res.items)) {
        setKelompokList(res.items);
      }
      if (activeKelompokFilter === id) {
        setActiveKelompokFilter(KELOMPOK_FILTER_ALL);
      }
      return { ok: res.ok, error: res.error };
    },
    [currentUser.id, currentUser.namaLengkap, activeKelompokFilter]
  );

  const handleSelectSession = (
    role: UserRole,
    userId?: string,
    syncedUser?: UserAccount,
    sessionMeta?: {
      superAdminSessionToken?: string;
      superAdminSessionId?: string;
      keepSignedIn?: boolean;
    }
  ) => {
    const previousSuperToken = session.superAdminSessionToken;
    if (role === 'public' && previousSuperToken) {
      void apiService.logoutSuperAdminSession(previousSuperToken);
    }

    const targetUidCandidate = (syncedUser?.id || userId || '').trim().toUpperCase();
    const isEnteringSuperAdmin =
      role === 'super_admin' || targetUidCandidate === SUPER_ADMIN_PRIMARY_ID;
    const resolvedSuperToken =
      sessionMeta?.superAdminSessionToken ||
      (isEnteringSuperAdmin && session.userId.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID
        ? session.superAdminSessionToken
        : undefined);
    const resolvedSuperSessionId =
      sessionMeta?.superAdminSessionId ||
      (isEnteringSuperAdmin && session.userId.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID
        ? session.superAdminSessionId
        : undefined);

    if (isEnteringSuperAdmin && !resolvedSuperToken) {
      showToast('Masuk ke akun Super Admin wajib melalui Kata Sandi dan OTP WhatsApp.');
      return;
    }

    if (syncedUser) {
      const isSeparatedAdmin =
        /^ADM-/i.test(syncedUser.id) &&
        (syncedUser.role === 'admin' ||
          syncedUser.role === 'admin_muslimah' ||
          syncedUser.role === 'pj_transfer' ||
          syncedUser.role === 'admin_viewer');
      if (isSeparatedAdmin) {
        setSnapshot((prev) => {
          const list = Array.isArray(prev.admins) ? [...prev.admins] : [];
          const idx = list.findIndex((a) => a.id.toUpperCase() === syncedUser.id.toUpperCase());
          const resolvedAdminRole: AdminAccount['role'] =
            syncedUser.role === 'pj_transfer'
              ? 'pj_transfer'
              : syncedUser.role === 'admin_viewer'
                ? 'admin_viewer'
                : syncedUser.gender === 'P'
                  ? 'admin_muslimah'
                  : 'admin';
          const isViewer = resolvedAdminRole === 'admin_viewer';
          const entry: AdminAccount = {
            id: syncedUser.id,
            nama: syncedUser.namaLengkap,
            whatsapp: syncedUser.whatsapp,
            kodeAkses: list[idx]?.kodeAkses || '',
            gender: syncedUser.gender,
            role: resolvedAdminRole,
            email: syncedUser.email,
            status: 'Aktif',
            kodeVerifikator: syncedUser.nomorSK || list[idx]?.kodeVerifikator || '',
            readOnly: isViewer,
            allowedMenus: isViewer
              ? syncedUser.allowedMenus && syncedUser.allowedMenus.length > 0
                ? syncedUser.allowedMenus
                : list[idx]?.allowedMenus || ['laporan', 'kisah_cerita']
              : undefined,
            genderScope: isViewer
              ? syncedUser.genderScope || list[idx]?.genderScope || 'ALL'
              : undefined,
          };
          if (idx >= 0) list[idx] = { ...list[idx], ...entry };
          else list.push(entry);
          return { ...prev, admins: list };
        });
      } else {
        setSnapshot((prev) => {
          const idx = prev.users.findIndex(
            (u) => u.id.toUpperCase() === syncedUser.id.toUpperCase()
          );
          const nextUsers = [...prev.users];
          if (idx >= 0) nextUsers[idx] = { ...nextUsers[idx], ...syncedUser };
          else nextUsers.push(syncedUser);
          return { ...prev, users: nextUsers };
        });
      }
    }
    const resolvedId = syncedUser?.id || userId || getDefaultUserIdForRole(role, snapshot.users);
    triggerBriefLoader(
      role === 'public'
        ? `Membuka Halaman Publik ${branding.appName || 'SAPADAI'}...`
        : `Menyiapkan ruang kerja ${ROLE_LABELS[role]}...`,
      380
    );
    setSession(
      role === 'public'
        ? { role: 'public', userId: '' }
        : {
            role,
            userId: resolvedId,
            superAdminSessionToken: isEnteringSuperAdmin ? resolvedSuperToken : undefined,
            superAdminSessionId: isEnteringSuperAdmin ? resolvedSuperSessionId : undefined,
            keepSignedIn: sessionMeta?.keepSignedIn !== false,
          }
    );
    const shouldLandOnPenyaluran =
      role === 'pj_transfer' ||
      (isPjTransferPortal &&
        (role === 'super_admin' || role === 'admin' || role === 'admin_muslimah'));
    const viewerFirstMenu: MenuKey =
      role === 'admin_viewer'
        ? syncedUser?.allowedMenus?.[0] ||
          (snapshot.admins || []).find((a) => a.id.toUpperCase() === resolvedId.toUpperCase())
            ?.allowedMenus?.[0] ||
          'laporan'
        : 'dashboard';
    setActiveMenu(
      shouldLandOnPenyaluran
        ? 'penyaluran_kafalah'
        : role === 'admin_viewer'
          ? viewerFirstMenu
          : 'dashboard'
    );
    if (role !== 'public' && !shouldLandOnPenyaluran && role !== 'admin_viewer') {
      setBerandaVisitSeq((n) => n + 1);
    }
    showToast(
      role === 'public'
        ? 'Anda telah keluar (Log Out) dari akun SAPADAI.'
        : isEnteringSuperAdmin
          ? `Masuk sebagai ${ROLE_LABELS[role]} (${resolvedId}) dengan verifikasi OTP WhatsApp.`
          : `Masuk sebagai ${ROLE_LABELS[role]} (${resolvedId}). Sesi tersimpan di perangkat ini.`
    );
  };

  // Seamless 1-click role switching under the SAME ID
  const handleSwitchOwnRole = (nextRole: AuthRole) => {
    const isPrimarySuper = currentUser.id.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
    if (nextRole === 'super_admin' && !session.superAdminSessionToken) {
      showToast('Akses Super Admin wajib melalui verifikasi OTP WhatsApp.');
      return;
    }
    const allowedRoles = isPrimarySuper
      ? SUPER_ADMIN_ALL_ROLES
      : Array.isArray(currentUser.roles) && currentUser.roles.length > 0
        ? currentUser.roles
        : [currentUser.role];
    if (!allowedRoles.includes(nextRole)) {
      showToast('ID Anda tidak memiliki hak akses untuk peran tersebut.');
      return;
    }
    setSession((prev) => ({ ...prev, role: nextRole }));
    showToast(`Akses aktif ID ${currentUser.id} berpindah ke ${ROLE_LABELS[nextRole]}.`);
  };

  // Mutation handlers
  const handleSaveUser = async (user: UserAccount) => {
    const next = await apiService.upsertUser(user);
    setSnapshot(next);
  };

  const handleSaveDetailedProfile = async (
    user: UserAccount,
    extras: ProfileSaveExtras
  ): Promise<{ synced: boolean; error?: string }> => {
    const res = await apiService.saveDetailedProfile(user, extras);
    setSnapshot(res.snapshot);
    return { synced: res.synced, error: res.error };
  };

  const handleBatchImportProfiles = async (
    flatRows: Record<string, unknown>[],
    onProgress?: (info: {
      processed: number;
      total: number;
      photosCopied: number;
      photosSkipped: number;
    }) => void
  ): Promise<{
    added: number;
    updated: number;
    photosCopied: number;
    photosSkipped: number;
    photoErrors: number;
  }> => {
    const res = await apiService.batchImportProfiles(flatRows, onProgress);
    setSnapshot(res.snapshot);
    return {
      added: res.added,
      updated: res.updated,
      photosCopied: res.photosCopied,
      photosSkipped: res.photosSkipped,
      photoErrors: res.photoErrors,
    };
  };

  const handleBatchUpdateBerkahMobile = async (
    entries: { daiId: string; rekeningBerkahMobile: string }[],
    options?: { label?: string; clearAll?: boolean; fileName?: string }
  ) => {
    const res = await apiService.batchUpdateBerkahMobile(entries, options);
    setSnapshot(res.snapshot);
    return {
      updated: res.updated,
      notFound: res.notFound,
      synced: res.synced,
      error: res.error,
    };
  };

  const handleSaveSdm = async (user: UserAccount, previousId?: string) => {
    const next = await apiService.upsertSdmAccount(user, previousId);
    setSnapshot(next);
    if (previousId && previousId === session.userId && previousId !== user.id) {
      setSession((prev) => ({ ...prev, userId: user.id }));
    }
  };

  const handleSavePlacement = async (params: {
    user: UserAccount;
    previousId?: string;
    recordHistory: boolean;
  }) => {
    const next = await apiService.savePlacementMutation(params);
    setSnapshot(next);
    if (
      params.previousId &&
      params.previousId === session.userId &&
      params.previousId !== params.user.id
    ) {
      setSession((prev) => ({ ...prev, userId: params.user.id }));
    }
  };

  const handleBatchImportPlacements = async (
    rows: UserAccount[]
  ): Promise<{ added: number; updated: number }> => {
    const res = await apiService.batchImportPlacements(rows);
    setSnapshot(res.snapshot);
    return { added: res.added, updated: res.updated };
  };

  const handleBatchImportSdm = async (
    rows: UserAccount[]
  ): Promise<{ added: number; updated: number }> => {
    const res = await apiService.batchImportSdm(rows);
    setSnapshot(res.snapshot);
    return { added: res.added, updated: res.updated };
  };

  const handleSaveUnit = async (unit: PlacementUnitItem) => {
    const next = await apiService.upsertUnit(unit);
    setSnapshot(next);
  };

  const handleDeleteUnit = async (unitName: string) => {
    const next = await apiService.deleteUnit(unitName);
    setSnapshot(next);
  };

  const handleSaveBranding = async (nextBranding: Partial<AppBrandingSettings>) => {
    const res = await apiService.saveBranding(nextBranding);
    setBranding(res.branding);
    broadcastRealtimeUpdate({
      kind: 'branding_updated',
      branding: res.branding,
      updatedAt: Date.now(),
    });
    showToast(res.message);
    return res;
  };

  const handleSaveKafalah = async (record: KafalahRecord) => {
    const next = await apiService.upsertKafalah(record);
    setSnapshot(next);

    if (
      suite.gateway.emailNotificationEnabled !== false &&
      suite.gateway.notifyEmailOnKafalah !== false &&
      record.statusPenyaluran === 'Tersalurkan'
    ) {
      const targetUser = next.users.find((u) => u.id === record.userId);
      if (targetUser) {
        const res = await sendDualNotification({
          recipientName: targetUser.namaLengkap,
          recipientEmail: targetUser.email,
          recipientWa: targetUser.whatsapp,
          subject: `[${branding.appShortName || 'SAPADAI'}] Penyaluran Kafalah Periode ${record.periodeBulan}`,
          bodyText: `Yth. ${formatNotifNameWithUstaz(targetUser.namaLengkap, targetUser.gender)}, kafalah periode ${record.periodeBulan} sebesar Rp ${record.totalDiterima.toLocaleString('id-ID')} berstatus Tersalurkan.`,
          category: 'Kafalah',
          gateway: suite.gateway,
        });
        handleAppendNotificationLog(res.logEntry);
      }
    }
  };

  const handleSaveLeave = async (
    leave: LeaveRequest,
    files?: LeaveUploadFile[]
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.upsertLeave(leave, files, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role === 'public' ? undefined : session.role,
    });
    setSnapshot(res.snapshot);

    if (
      suite.gateway.emailNotificationEnabled !== false &&
      suite.gateway.notifyEmailOnLeave !== false &&
      (leave.status === 'Disetujui' || leave.status === 'Ditolak')
    ) {
      const targetUser = res.snapshot.users.find((u) => u.id === leave.userId);
      if (targetUser) {
        const notifRes = await sendDualNotification({
          recipientName: targetUser.namaLengkap,
          recipientEmail: targetUser.email,
          recipientWa: targetUser.whatsapp,
          subject: `[${branding.appShortName || 'SAPADAI'}] Keputusan ${leave.jenisPengajuan}: ${leave.status}`,
          bodyText: `Yth. ${formatNotifNameWithUstaz(targetUser.namaLengkap, targetUser.gender)}, pengajuan ${leave.jenisPengajuan} (${leave.tanggalMulai} s.d. ${leave.tanggalSelesai}) telah ${leave.status}. Catatan: ${leave.catatanKeputusan || '-'}.`,
          category: 'Perizinan',
          gateway: suite.gateway,
        });
        handleAppendNotificationLog(notifRes.logEntry);
      }
    }
    return { ok: res.ok, error: res.error };
  };

  const handleSaveLeaveConfig = async (
    cfg: LeaveConfig
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.saveLeaveConfig(cfg, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
    });
    setLeaveConfig(res.config);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveKafalahTanggunganRules = async (
    items: KafalahTanggunganRule | KafalahTanggunganRule[],
    options?: { dedupeByKey?: boolean; skipReturnItems?: boolean }
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.upsertKafalahTanggungan(
      items,
      {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        actorRole: session.role === 'public' ? undefined : session.role,
      },
      options
    );
    if (!options?.skipReturnItems) {
      if (Array.isArray(res.items)) setKafalahTanggunganRules(res.items);
      if (res.config) setKafalahTanggunganConfig(res.config);
    }
    return { ok: res.ok, error: res.error };
  };

  const handleDeleteKafalahTanggunganRule = async (
    id: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.deleteKafalahTanggungan(id, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role === 'public' ? undefined : session.role,
    });
    if (Array.isArray(res.items)) setKafalahTanggunganRules(res.items);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveKafalahTanggunganConfig = async (
    cfg: KafalahTanggunganConfig
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.saveKafalahTanggunganConfig(cfg, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
    });
    if (res.config) setKafalahTanggunganConfig(res.config);
    return { ok: res.ok, error: res.error };
  };

  const handleSavePenyaluranKafalah = async (
    items: KafalahPenyaluranItem | KafalahPenyaluranItem[],
    meta?: { fileName?: string }
  ): Promise<{ ok: boolean; savedCount?: number; error?: string }> => {
    const res = await apiService.upsertPenyaluranKafalah(
      items,
      {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
        actorRole: session.role === 'public' ? undefined : session.role,
      },
      meta
    );
    if (Array.isArray(res.items)) setPenyaluranKafalahList(res.items);
    return { ok: res.ok, savedCount: res.savedCount, error: res.error };
  };

  const handleDeletePenyaluranKafalah = async (
    id: string
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.deletePenyaluranKafalah(id, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role === 'public' ? undefined : session.role,
    });
    if (Array.isArray(res.items)) setPenyaluranKafalahList(res.items);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveDocument = async (
    doc: DocumentItem,
    fileData?: { name: string; mimeType: string; dataUrl: string }
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.upsertDocument(doc, {
      fileData: fileData
        ? {
            name: fileData.name,
            mimeType: fileData.mimeType,
            base64: fileData.dataUrl,
          }
        : null,
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleDeleteDocument = async (docId: string) => {
    const next = await apiService.deleteDocument(docId, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(next);
  };

  const handleSaveDocumentCategories = async (
    categories: DocumentCategoryItem[],
    renamedMap?: Record<string, string>
  ): Promise<{ ok: boolean; error?: string }> => {
    const res = await apiService.saveDocumentCategories(categories, renamedMap, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveContact = async (contact: ContactPerson) => {
    const next = await apiService.upsertContact(contact);
    setSnapshot(next);
  };

  const handleDeleteContact = async (contactId: string) => {
    const next = await apiService.deleteContact(contactId, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(next);
  };

  const handleReorderContacts = async (orderedContacts: ContactPerson[]) => {
    const next = await apiService.saveContactsOrder(orderedContacts);
    setSnapshot(next);
  };

  const handleUploadLandingPhoto = async (payload: {
    base64: string;
    fileName: string;
    caption: string;
    active: boolean;
  }) => {
    const res = await apiService.saveLandingPhoto(payload, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleUpdateLandingPhotos = async (photos: LandingPhotoItem[]) => {
    const res = await apiService.updateLandingPhotosBatch(photos);
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleDeleteLandingPhoto = async (photoId: string) => {
    const res = await apiService.deleteLandingPhoto(photoId, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleSaveLandingPhotosConfig = async (cfg: LandingPhotosConfig) => {
    const res = await apiService.saveLandingPhotosConfig(cfg, {
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: session.role,
    });
    setSnapshot(res.snapshot);
    return { ok: res.ok, error: res.error };
  };

  const handleReloadData = async () => {
    setSyncingOverlay((prev) => ({
      active: true,
      label: 'Memuat data terbaru...',
      seed: prev.seed + 1,
    }));
    const res = await apiService.bootstrap({ lite: true });
    setSnapshot(res.data);
    if (res.data.branding) setBranding(res.data.branding);
    setSyncingOverlay((prev) => ({ ...prev, active: false }));
    showToast(res.notice || 'Data terbaru berhasil dimuat.');
    if (res.mode === 'lite') {
      void apiService.bootstrapDetails(res.data).then((fullSnap) => {
        if (fullSnap) setSnapshot(fullSnap);
      });
    }
  };

  const handleResetSuperAdminSuite = () => {
    const fresh = superAdminService.resetSuite();
    setSuite(fresh);
    showToast('Pengaturan notifikasi dikembalikan ke default.');
  };

  const hasAnyCachedRows =
    snapshot.users.length > 0 ||
    snapshot.reports.length > 0 ||
    snapshot.kafalah.length > 0 ||
    snapshot.leaves.length > 0 ||
    snapshot.documents.length > 0;
  const isDataLoading = isBootstrapping && !hasAnyCachedRows;

  const isInactiveDaiAccount =
    (session.role === 'dai' || session.role === 'daiyah') &&
    String(currentUser.statusKeaktifan || '').trim().toLowerCase() !== 'aktif';

  const isSuperAdminSession =
    session.role === 'super_admin' ||
    currentUser.id.trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
  const isMaintenanceActiveNow = isMaintenanceEffectiveActive(maintenanceConfig);
  const isMaintenanceBlockLoginForUser = Boolean(
    isMaintenanceActiveNow &&
      maintenanceConfig.mode === 'block_login' &&
      !isSuperAdminSession
  );
  const isMaintenanceReadOnlyForUser = Boolean(
    isMaintenanceActiveNow &&
      maintenanceConfig.mode === 'read_only' &&
      !isSuperAdminSession
  );
  const isWriteLockedNonSuper =
    isInactiveDaiAccount || isMaintenanceReadOnlyForUser || isReadOnlyViewer;

  // Jika opsi "Langsung Terbuka Otomatis" dipilih, lepaskan mode pemeliharaan otomatis tepat saat waktu estimasi habis
  useEffect(() => {
    if (
      !maintenanceConfig.enabled ||
      !maintenanceConfig.estimatedEndAt ||
      maintenanceConfig.afterEstimateAction !== 'auto_open'
    ) {
      return;
    }
    const targetMs = parseWitaDateTimeMs(maintenanceConfig.estimatedEndAt);
    if (targetMs === null) return;

    const releaseNow = () => {
      setMaintenanceConfig((prev) =>
        prev.enabled ? { ...prev, enabled: false } : prev
      );
      showToast('Pemeliharaan telah selesai. Aplikasi kini beroperasi normal kembali.');
      void apiService.getMaintenanceConfig().then((res) => {
        if (res.config) setMaintenanceConfig(res.config);
      });
    };

    const remainingMs = targetMs - Date.now();
    if (remainingMs <= 0) {
      releaseNow();
      return;
    }

    const waitMs = Math.min(remainingMs + 250, 2147483647);
    const timer = window.setTimeout(() => {
      if (Date.now() >= targetMs) {
        releaseNow();
      }
    }, waitMs);

    return () => window.clearTimeout(timer);
  }, [
    maintenanceConfig.enabled,
    maintenanceConfig.estimatedEndAt,
    maintenanceConfig.afterEstimateAction,
    showToast,
  ]);

  const handleRefreshMaintenanceStatus = useCallback(async () => {
    setCheckingMaintenance(true);
    try {
      const res = await apiService.getMaintenanceConfig();
      if (res.config) {
        setMaintenanceConfig(res.config);
        if (!isMaintenanceEffectiveActive(res.config)) {
          showToast('Pemeliharaan telah selesai. Aplikasi kini beroperasi normal kembali.');
        } else {
          showToast('Mode pemeliharaan masih berlangsung. Mohon tunggu hingga layanan kembali normal.');
        }
      }
    } finally {
      setCheckingMaintenance(false);
    }
  }, [showToast]);

  const handleSaveMaintenanceConfig = useCallback(
    async (nextCfg: typeof maintenanceConfig) => {
      const res = await apiService.saveMaintenanceConfig(nextCfg, {
        actorId: currentUser.id,
        actorName: currentUser.namaLengkap,
      });
      setMaintenanceConfig(res.config);
      if (res.ok) {
        const autoSuffix =
          res.config.enabled && res.config.estimatedEndAt
            ? res.config.afterEstimateAction === 'auto_open'
              ? ' (otomatis terbuka saat estimasi selesai).'
              : ' (tetap terkunci hingga dimatikan manual).'
            : '.';
        showToast(
          res.config.enabled
            ? res.config.mode === 'block_login'
              ? `Mode Pemeliharaan aktif: akses masuk ditutup sementara untuk pengguna${autoSuffix}`
              : `Mode Pemeliharaan aktif: pengguna masuk dalam mode baca saja${autoSuffix}`
            : 'Mode Pemeliharaan dimatikan. Aplikasi kembali beroperasi normal.'
        );
        return true;
      }
      showToast(res.error || 'Gagal menyimpan pengaturan Mode Pemeliharaan.');
      return false;
    },
    [currentUser.id, currentUser.namaLengkap, showToast]
  );

  const renderStandardModule = (menuKey: MenuKey) => {
    if (session.role === 'public') return null;

    switch (menuKey) {
      case 'dashboard':
        return (
          <DashboardModule
            role={session.role}
            currentUser={currentUser}
            isInactiveAccount={isInactiveDaiAccount}
            maintenanceConfig={maintenanceConfig}
            isMaintenanceReadOnly={isMaintenanceReadOnlyForUser}
            onRefreshMaintenance={handleRefreshMaintenanceStatus}
            checkingMaintenance={checkingMaintenance}
            scopedUsers={scopedUsers}
            roleScopedUsers={roleScopedUsers}
            kelompokList={kelompokList}
            scopedReports={scopedReports}
            scopedKafalah={scopedKafalah}
            scopedLeaves={scopedLeaves}
            kinerjaInit={kinerjaInit}
            kinerjaReports={effectiveKinerjaReports}
            kinerjaVerifikasi={effectiveKinerjaVerifikasi}
            scoringConfig={kinerjaScoringConfig}
            tanggunganRules={effectiveTanggunganRules}
            placementHistory={effectivePlacementHistory}
            disbursements={effectiveDisbursements}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            branding={branding}
            requireVerifiedForNilaiAndKafalah={Boolean(
              kinerjaScoringConfig.kafalahTariff?.requireVerifiedForNilaiAndKafalah
            )}
            isLoading={isDataLoading}
            onNavigate={handleSelectMenu}
            onToast={showToast}
          />
        );
      case 'sdm':
        return (
          <SdmModule
            role={session.role}
            allUsers={snapshot.users}
            scopedUsers={scopedUsers}
            isLoading={isDataLoading}
            onSaveSdm={handleSaveSdm}
            onBatchImportSdm={handleBatchImportSdm}
            onToast={showToast}
          />
        );
      case 'penempatan':
        return (
          <PlacementModule
            role={session.role}
            currentUser={currentUser}
            allUsers={snapshot.users}
            scopedUsers={scopedUsers}
            units={snapshot.units || []}
            placementHistory={effectivePlacementHistory}
            dpwDpdMaster={snapshot.dpwDpdMaster}
            isLoading={isDataLoading}
            onSavePlacement={handleSavePlacement}
            onBatchImportPlacements={handleBatchImportPlacements}
            onSaveUnit={handleSaveUnit}
            onDeleteUnit={handleDeleteUnit}
            onToast={showToast}
          />
        );
      case 'akun':
        return session.role === 'super_admin' ? (
          <AccountAdminModule
            allUsers={allowedKelompokDaiIds ? scopedUsers : snapshot.users}
            currentUser={currentUser}
            gateway={suite.gateway}
            isLoading={isDataLoading}
            onSnapshotUpdated={(nextSnap) => setSnapshot(nextSnap)}
            onNotificationLogged={handleAppendNotificationLog}
            onNavigate={handleSelectMenu}
            superAdminSessionToken={session.superAdminSessionToken}
            superAdminSessionId={session.superAdminSessionId}
            onForceSuperAdminLogout={handleForceSuperAdminLogout}
            onToast={showToast}
          />
        ) : session.role === 'dai' || session.role === 'daiyah' ? (
          <AccountManagementView
            currentUser={currentUser}
            isMaintenanceReadOnly={isMaintenanceReadOnlyForUser}
            gateway={suite.gateway}
            onSnapshotUpdated={(nextSnap) => setSnapshot(nextSnap)}
            onNotificationLogged={handleAppendNotificationLog}
            onNavigate={handleSelectMenu}
            onToast={showToast}
          />
        ) : null;
      case 'profil':
        return (
          <ProfileModule
            role={session.role}
            currentUser={currentUser}
            isMaintenanceReadOnly={isMaintenanceReadOnlyForUser}
            scopedUsers={scopedUsers}
            kelompokList={kelompokList}
            activeKelompokFilter={activeKelompokFilter}
            onChangeKelompokFilter={
              session.role === 'super_admin' ||
              session.role === 'admin' ||
              session.role === 'admin_muslimah'
                ? setActiveKelompokFilter
                : undefined
            }
            myPjKelompoks={myPjKelompoks}
            isLoading={isDataLoading}
            onSaveDetailedProfile={handleSaveDetailedProfile}
            onBatchImportProfiles={handleBatchImportProfiles}
            onToast={showToast}
          />
        );
      case 'laporan':
      case 'status_laporan':
        return (
          <KinerjaReportModule
            mode="laporan"
            role={session.role}
            currentUser={currentUser}
            isInactiveAccount={isWriteLockedNonSuper}
            allUsers={snapshot.users}
            scopedUsers={scopedUsers}
            admins={snapshot.admins || []}
            leaves={scopedLeaves}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            externalInitData={kinerjaInit}
            onInitDataUpdated={setKinerjaInit}
            externalReports={kinerjaReports}
            onReportsUpdated={setKinerjaReports}
            externalVerifikasiList={kinerjaVerifikasi}
            onVerifikasiUpdated={setKinerjaVerifikasi}
            onToast={showToast}
          />
        );
      case 'verifikasi_laporan':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ? (
          <KinerjaReportModule
            mode="verifikasi"
            role={session.role}
            currentUser={currentUser}
            allUsers={snapshot.users}
            scopedUsers={scopedUsers}
            admins={snapshot.admins || []}
            leaves={scopedLeaves}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            externalInitData={kinerjaInit}
            onInitDataUpdated={setKinerjaInit}
            externalReports={kinerjaReports}
            onReportsUpdated={setKinerjaReports}
            externalVerifikasiList={kinerjaVerifikasi}
            onVerifikasiUpdated={setKinerjaVerifikasi}
            onToast={showToast}
          />
        ) : null;
      case 'kisah_cerita':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ||
          session.role === 'admin_viewer' ? (
          <KisahCeritaModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            reports={effectiveKinerjaReports}
            kinerjaInit={kinerjaInit}
            onInitDataUpdated={setKinerjaInit}
            isLoading={isDataLoading}
            onRefresh={async () => {
              const [initRes, repRes] = await Promise.all([
                apiService.getKinerjaInit(),
                apiService.listKinerjaReports(),
              ]);
              if (initRes.ok && initRes.data) setKinerjaInit(initRes.data);
              if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
              showToast('Data Kisah & Cerita Dakwah berhasil diperbarui.');
            }}
            onToast={showToast}
          />
        ) : null;
      case 'tren_kinerja':
        return (
          <TrenKinerjaModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            kinerjaInit={kinerjaInit}
            reports={effectiveKinerjaReports}
            verifikasiList={effectiveKinerjaVerifikasi}
            scoringConfig={kinerjaScoringConfig}
            leaves={scopedLeaves}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            historicalArchive={historicalArchive}
            isLoading={isDataLoading}
            onRefresh={async () => {
              const [initRes, repRes, verRes, cfgRes, leaveCfgRes, histRes] = await Promise.all([
                apiService.getKinerjaInit(),
                apiService.listKinerjaReports(),
                apiService.listKinerjaVerifikasi(),
                apiService.getKinerjaScoringConfig(),
                apiService.getLeaveConfig(),
                apiService.listHistoricalArchive(),
              ]);
              if (initRes.ok && initRes.data) setKinerjaInit(initRes.data);
              if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
              if (verRes.ok && Array.isArray(verRes.records)) setKinerjaVerifikasi(verRes.records);
              if (cfgRes.config) setKinerjaScoringConfig(cfgRes.config);
              if (leaveCfgRes.config) setLeaveConfig(leaveCfgRes.config);
              if (histRes.ok && Array.isArray(histRes.records)) setHistoricalArchive(histRes.records);
              showToast('Data tren & nilai kinerja berhasil diperbarui.');
            }}
            onOpenHistoricalImport={
              session.role === 'super_admin' ? () => setHistoricalImportOpen(true) : undefined
            }
            onNavigateToBobot={
              session.role === 'super_admin' ? () => handleSelectMenu('bobot_kinerja') : undefined
            }
          />
        );
      case 'bobot_kinerja':
        return session.role === 'super_admin' ? (
          <BobotKinerjaModule
            currentUser={currentUser}
            config={kinerjaScoringConfig}
            kinerjaInit={kinerjaInit}
            reports={kinerjaReports}
            allUsers={snapshot.users}
            isSaving={savingScoringConfig}
            onRefreshAmanah={async () => {
              const initRes = await apiService.getKinerjaInit();
              if (initRes.ok && initRes.data) {
                setKinerjaInit(initRes.data);
                showToast('Daftar Amanah berhasil disinkronkan dari menu Laporan Kinerja.');
              }
            }}
            onSaveConfig={async (nextCfg) => {
              setSavingScoringConfig(true);
              setKinerjaScoringConfig(nextCfg);
              try {
                const res = await apiService.saveKinerjaScoringConfig(nextCfg, {
                  actorId: currentUser.id,
                  actorName: currentUser.namaLengkap,
                  actorRole: session.role,
                });
                setKinerjaScoringConfig(res.config);
                if (!res.ok && res.error) {
                  showToast(res.error);
                  return false;
                }
                if (res.backendNeedsRedeploy && session.role === 'super_admin') {
                  showToast(
                    'Tersimpan sementara di perangkat ini, namun server Apps Script masih versi lama. Salin Code.gs terbaru, jalankan setupSheets, lalu Deploy -> New Version agar tersimpan permanen di Sheet 17_Pengaturan_Sistem.'
                  );
                  return false;
                }
                if (res.savedToSheet && session.role === 'super_admin') {
                  showToast(
                    `Pengaturan Bobot, Level, Bonus KUD & Tarif Kafalah berhasil tersimpan di Sheet ${res.savedToSheet}.`
                  );
                  return false;
                }
                return true;
              } finally {
                setSavingScoringConfig(false);
              }
            }}
            onToast={(msg) => showToast(msg)}
          />
        ) : null;
      case 'kinerja_kafalah':
        return (
          <KafalahModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            kinerjaInit={kinerjaInit}
            reports={effectiveKinerjaReports}
            verifikasiList={effectiveKinerjaVerifikasi}
            scoringConfig={kinerjaScoringConfig}
            tanggunganRules={effectiveTanggunganRules}
            leaves={scopedLeaves}
            placementHistory={effectivePlacementHistory}
            kafalahRecords={scopedKafalah}
            disbursements={effectiveDisbursements}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            historicalArchive={historicalArchive}
            isLoading={isDataLoading}
            onRefresh={async () => {
              const [initRes, repRes, verRes, cfgRes, tangRes, penyaluranRes, leaveCfgRes, detailsSnap, histRes] =
                await Promise.all([
                  apiService.getKinerjaInit(),
                  apiService.listKinerjaReports(),
                  apiService.listKinerjaVerifikasi(),
                  apiService.getKinerjaScoringConfig(),
                  apiService.listKafalahTanggungan(),
                  apiService.listPenyaluranKafalah(),
                  apiService.getLeaveConfig(),
                  apiService.bootstrapDetails(snapshot),
                  apiService.listHistoricalArchive(),
                ]);
              if (initRes.ok && initRes.data) setKinerjaInit(initRes.data);
              if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
              if (verRes.ok && Array.isArray(verRes.records)) setKinerjaVerifikasi(verRes.records);
              if (cfgRes.config) setKinerjaScoringConfig(cfgRes.config);
              if (Array.isArray(tangRes.items)) setKafalahTanggunganRules(tangRes.items);
              if (tangRes.config) setKafalahTanggunganConfig(tangRes.config);
              if (Array.isArray(penyaluranRes.items)) setPenyaluranKafalahList(penyaluranRes.items);
              if (leaveCfgRes.config) setLeaveConfig(leaveCfgRes.config);
              if (detailsSnap) setSnapshot(detailsSnap);
              if (histRes.ok && Array.isArray(histRes.records)) setHistoricalArchive(histRes.records);
              showToast('Data perhitungan & penyaluran kafalah berhasil diperbarui.');
            }}
            onOpenHistoricalImport={
              session.role === 'super_admin' ? () => setHistoricalImportOpen(true) : undefined
            }
            onNavigateToBobot={
              session.role === 'super_admin' ? () => handleSelectMenu('bobot_kinerja') : undefined
            }
            onNavigateToSettings={
              session.role === 'super_admin' ? () => handleSelectMenu('bobot_kinerja') : undefined
            }
            onNavigateToTanggungan={
              session.role === 'super_admin' ||
              session.role === 'admin' ||
              session.role === 'admin_muslimah'
                ? () => handleSelectMenu('tanggungan_kafalah')
                : undefined
            }
            onNavigateToPenyaluran={
              session.role === 'super_admin' ||
              session.role === 'admin' ||
              session.role === 'admin_muslimah'
                ? () => handleSelectMenu('penyaluran_kafalah')
                : undefined
            }
            onSaveKafalahCap={
              session.role === 'super_admin' ||
              session.role === 'admin' ||
              session.role === 'admin_muslimah'
                ? async (nextCapRp: number) => {
                    const nextCfg: KinerjaScoringConfig = {
                      ...kinerjaScoringConfig,
                      kafalahTariff: {
                        ...kinerjaScoringConfig.kafalahTariff,
                        batasMaksimalKafalahRp: Math.max(0, Math.round(nextCapRp)),
                      },
                    };
                    setSavingScoringConfig(true);
                    setKinerjaScoringConfig(nextCfg);
                    try {
                      const res = await apiService.saveKinerjaScoringConfig(nextCfg, {
                        actorId: currentUser.id,
                        actorName: currentUser.namaLengkap,
                        actorRole: session.role,
                      });
                      setKinerjaScoringConfig(res.config);
                      if (!res.ok && res.error) {
                        showToast(res.error);
                        return false;
                      }
                      return true;
                    } finally {
                      setSavingScoringConfig(false);
                    }
                  }
                : undefined
            }
            onToggleShowRincianDai={
              session.role === 'super_admin' ||
              session.role === 'admin' ||
              session.role === 'admin_muslimah'
                ? async (nextShow: boolean) => {
                    const nextCfg: KinerjaScoringConfig = {
                      ...kinerjaScoringConfig,
                      kafalahTariff: {
                        ...kinerjaScoringConfig.kafalahTariff,
                        showRincianKafalahToDai: nextShow,
                      },
                    };
                    setSavingScoringConfig(true);
                    setKinerjaScoringConfig(nextCfg);
                    try {
                      const res = await apiService.saveKinerjaScoringConfig(nextCfg, {
                        actorId: currentUser.id,
                        actorName: currentUser.namaLengkap,
                        actorRole: session.role,
                      });
                      setKinerjaScoringConfig(res.config);
                      if (!res.ok && res.error) {
                        showToast(res.error);
                        return false;
                      }
                      if (res.backendNeedsRedeploy && session.role === 'super_admin') {
                        showToast(
                          nextShow
                            ? 'Rincian ditampilkan di perangkat ini. Perbarui deploy Code.gs (New Version) agar sinkron ke semua akun Dai/Daiyah.'
                            : 'Rincian disembunyikan di perangkat ini. Perbarui deploy Code.gs (New Version) agar sinkron ke semua akun Dai/Daiyah.'
                        );
                        return false;
                      }
                      return true;
                    } finally {
                      setSavingScoringConfig(false);
                    }
                  }
                : undefined
            }
            onToast={showToast}
          />
        );
      case 'penyaluran_kafalah':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ||
          session.role === 'pj_transfer' ||
          session.role === 'admin_viewer' ? (
          <PenyaluranKafalahModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            allUsers={snapshot.users}
            kelompokList={kelompokList}
            reports={effectiveKinerjaReports}
            verifikasiList={effectiveKinerjaVerifikasi}
            scoringConfig={kinerjaScoringConfig}
            tanggunganRules={effectiveTanggunganRules}
            leaves={scopedLeaves}
            placementHistory={effectivePlacementHistory}
            kafalahRecords={scopedKafalah}
            disbursements={effectiveDisbursements}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            isLoading={isDataLoading}
            onSaveDisbursements={handleSavePenyaluranKafalah}
            onDeleteDisbursement={handleDeletePenyaluranKafalah}
            onNavigateToAdmin={
              session.role === 'super_admin' ? () => handleSelectMenu('manajemen_admin') : undefined
            }
            onNavigateToHistory={
              session.role === 'super_admin' ? () => handleSelectMenu('riwayat_aktivitas') : undefined
            }
            onRefresh={async () => {
              const [repRes, verRes, cfgRes, tangRes, penyaluranRes, leaveCfgRes, detailsSnap] =
                await Promise.all([
                  apiService.listKinerjaReports(),
                  apiService.listKinerjaVerifikasi(),
                  apiService.getKinerjaScoringConfig(),
                  apiService.listKafalahTanggungan(),
                  apiService.listPenyaluranKafalah(),
                  apiService.getLeaveConfig(),
                  apiService.bootstrapDetails(snapshot),
                ]);
              if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
              if (verRes.ok && Array.isArray(verRes.records)) setKinerjaVerifikasi(verRes.records);
              if (cfgRes.config) setKinerjaScoringConfig(cfgRes.config);
              if (Array.isArray(tangRes.items)) setKafalahTanggunganRules(tangRes.items);
              if (tangRes.config) setKafalahTanggunganConfig(tangRes.config);
              if (Array.isArray(penyaluranRes.items)) setPenyaluranKafalahList(penyaluranRes.items);
              if (leaveCfgRes.config) setLeaveConfig(leaveCfgRes.config);
              if (detailsSnap) setSnapshot(detailsSnap);
              showToast('Data Penyaluran Kafalah berhasil diperbarui.');
            }}
            onToast={(_type, text) => showToast(text)}
          />
        ) : null;
      case 'tanggungan_kafalah':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ||
          session.role === 'admin_viewer' ? (
          <TanggunganKafalahModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            rules={effectiveTanggunganRules}
            config={kafalahTanggunganConfig}
            isLoading={isDataLoading}
            onSaveRules={handleSaveKafalahTanggunganRules}
            onDeleteRule={handleDeleteKafalahTanggunganRule}
            onSaveConfig={
              session.role === 'super_admin' ? handleSaveKafalahTanggunganConfig : undefined
            }
            onRefresh={async () => {
              const res = await apiService.listKafalahTanggungan();
              if (Array.isArray(res.items)) setKafalahTanggunganRules(res.items);
              if (res.config) setKafalahTanggunganConfig(res.config);
              showToast('Data Tanggungan & Penyesuaian Kafalah berhasil disegarkan.');
            }}
            onToast={showToast}
          />
        ) : null;
      case 'rekap_dpw_dpd':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ||
          session.role === 'admin_viewer' ? (
          <RekapDpwDpdModule
            role={session.role}
            currentUser={currentUser}
            scopedUsers={scopedUsers}
            allUsers={snapshot.users}
            monitoringActor={monitoringActor}
            onOpenMonitoringPortal={
              session.role === 'super_admin' ? handleOpenMonitoringPortal : undefined
            }
            kinerjaInit={kinerjaInit}
            reports={effectiveKinerjaReports}
            verifikasiList={effectiveKinerjaVerifikasi}
            scoringConfig={kinerjaScoringConfig}
            tanggunganRules={effectiveTanggunganRules}
            leaves={scopedLeaves}
            placementHistory={effectivePlacementHistory}
            kafalahRecords={scopedKafalah}
            disbursements={effectiveDisbursements}
            quotaCutiSemester={leaveConfig.jatahCutiSemester}
            dpwDpdMaster={snapshot.dpwDpdMaster}
            isLoading={isDataLoading}
            onSyncDpwDpdMaster={async (force = true) => {
              const res = await apiService.getDpwDpdMaster(force);
              if (res.master) {
                setSnapshot((prev) => ({ ...prev, dpwDpdMaster: res.master }));
                const dpwFormed = res.master.dpwList.filter((x) => x.isFormed).length;
                const dpdFormed = res.master.dpdList.filter((x) => x.isFormed).length;
                if (res.master.syncError && res.master.dpwList.length === 0 && res.master.dpdList.length === 0) {
                  showToast(`Gagal sinkron DB DPW/DPD: ${res.master.syncError}`);
                } else {
                  showToast(
                    `DB DPW/DPD tersinkron (${dpwFormed} DPW · ${dpdFormed} DPD resmi).`
                  );
                }
              } else {
                showToast(res.error || 'Gagal menyinkronkan database DPW/DPD.');
              }
            }}
            onSaveDpwDpdMasterConfig={async (cfg) => {
              const res = await apiService.saveDpwDpdMasterConfig(cfg);
              if (res.ok && res.master) {
                setSnapshot((prev) => ({ ...prev, dpwDpdMaster: res.master }));
                showToast('Pengaturan Spreadsheet DPW/DPD disimpan & berhasil disinkronkan.');
                return { ok: true };
              }
              return { ok: false, error: res.error || 'Gagal menyimpan pengaturan Spreadsheet DPW/DPD.' };
            }}
            onRefresh={async () => {
              const [
                repRes,
                verRes,
                cfgRes,
                tangRes,
                penyaluranRes,
                leaveCfgRes,
                detailsSnap,
                masterRes,
              ] = await Promise.all([
                apiService.listKinerjaReports(),
                apiService.listKinerjaVerifikasi(),
                apiService.getKinerjaScoringConfig(),
                apiService.listKafalahTanggungan(),
                apiService.listPenyaluranKafalah(),
                apiService.getLeaveConfig(),
                apiService.bootstrapDetails(snapshot),
                apiService.getDpwDpdMaster(true),
              ]);
              if (repRes.ok && Array.isArray(repRes.reports)) setKinerjaReports(repRes.reports);
              if (verRes.ok && Array.isArray(verRes.records)) setKinerjaVerifikasi(verRes.records);
              if (cfgRes.config) setKinerjaScoringConfig(cfgRes.config);
              if (Array.isArray(tangRes.items)) setKafalahTanggunganRules(tangRes.items);
              if (tangRes.config) setKafalahTanggunganConfig(tangRes.config);
              if (Array.isArray(penyaluranRes.items)) setPenyaluranKafalahList(penyaluranRes.items);
              if (leaveCfgRes.config) setLeaveConfig(leaveCfgRes.config);
              if (detailsSnap) {
                setSnapshot({
                  ...detailsSnap,
                  dpwDpdMaster: masterRes.master ?? detailsSnap.dpwDpdMaster,
                });
              } else if (masterRes.master) {
                setSnapshot((prev) => ({ ...prev, dpwDpdMaster: masterRes.master }));
              }
              showToast('Data DPW DPD berhasil diperbarui.');
            }}
            onToast={showToast}
          />
        ) : null;
      case 'perizinan':
        return (
          <PerizinanModule
            role={session.role}
            currentUser={currentUser}
            isInactiveAccount={isWriteLockedNonSuper}
            scopedUsers={scopedUsers}
            leaves={scopedLeaves}
            leaveConfig={leaveConfig}
            isLoading={isDataLoading}
            onSaveLeave={handleSaveLeave}
            onSaveLeaveConfig={session.role === 'super_admin' ? handleSaveLeaveConfig : undefined}
            onRefresh={async () => {
              const [bootRes, lCfg] = await Promise.all([
                apiService.bootstrap({ lite: true }),
                apiService.getLeaveConfig(),
              ]);
              setSnapshot(bootRes.data);
              if (lCfg.config) setLeaveConfig(lCfg.config);
              showToast('Data perizinan & cuti berhasil disegarkan.');
            }}
            onToast={showToast}
          />
        );
      case 'dokumen':
        return (
          <DocumentsModuleView
            role={session.role}
            currentUser={currentUser}
            documents={snapshot.documents}
            documentCategories={snapshot.documentCategories}
            contacts={snapshot.contacts}
            isLoading={isDataLoading}
            onSaveDocument={handleSaveDocument}
            onDeleteDocument={handleDeleteDocument}
            onSaveCategories={handleSaveDocumentCategories}
            onSaveContact={handleSaveContact}
            onDeleteContact={handleDeleteContact}
            onReorderContacts={handleReorderContacts}
            onToast={showToast}
          />
        );
      case 'narahubung':
        return (
          <ContactsModuleView
            role={session.role}
            contacts={snapshot.contacts}
            isLoading={isDataLoading}
            onSaveContact={handleSaveContact}
            onDeleteContact={handleDeleteContact}
            onReorderContacts={handleReorderContacts}
            onToast={showToast}
          />
        );
      case 'galeri_landing':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ? (
          <LandingPhotosModule
            role={session.role}
            currentUser={currentUser}
            photos={snapshot.landingPhotos || []}
            config={snapshot.landingPhotosConfig}
            isLoading={isDataLoading}
            onUploadPhoto={handleUploadLandingPhoto}
            onUpdatePhotos={handleUpdateLandingPhotos}
            onDeletePhoto={handleDeleteLandingPhoto}
            onSaveConfig={handleSaveLandingPhotosConfig}
            onToast={showToast}
          />
        ) : null;
      case 'kelola_akun':
        return session.role === 'super_admin' ? (
          <AccountAdminModule
            allUsers={allowedKelompokDaiIds ? scopedUsers : snapshot.users}
            currentUser={currentUser}
            gateway={suite.gateway}
            isLoading={isDataLoading}
            onSnapshotUpdated={(nextSnap) => setSnapshot(nextSnap)}
            onNotificationLogged={handleAppendNotificationLog}
            onNavigate={handleSelectMenu}
            superAdminSessionToken={session.superAdminSessionToken}
            superAdminSessionId={session.superAdminSessionId}
            onForceSuperAdminLogout={handleForceSuperAdminLogout}
            onToast={showToast}
          />
        ) : null;
      case 'rekening_berkah':
        return session.role === 'super_admin' ? (
          <RekeningBerkahModule
            allUsers={allowedKelompokDaiIds ? scopedUsers : snapshot.users}
            isLoading={isDataLoading}
            onBatchUpdateBerkah={handleBatchUpdateBerkahMobile}
            onNavigateToHistory={() => handleSelectMenu('riwayat_aktivitas')}
            onToast={showToast}
          />
        ) : null;
      case 'riwayat_aktivitas':
        return session.role === 'super_admin' ? (
          <ActivityLogModule
            initialLogs={effectiveActivityLogs}
            currentUser={currentUser}
            isLoading={isDataLoading}
            onLogsRefreshed={(logs) =>
              setSnapshot((prev) => ({
                ...prev,
                activityLogs: logs,
              }))
            }
            onAfterRollback={async () => {
              const [bootRes, repRes, verRes, tangRes, penyaluranRes] = await Promise.all([
                apiService.bootstrap({ lite: false }),
                apiService.listKinerjaReports(),
                apiService.listKinerjaVerifikasi(),
                apiService.listKafalahTanggungan(),
                apiService.listPenyaluranKafalah(),
              ]);
              if (bootRes.data) {
                setSnapshot(bootRes.data);
                const detailsSnap = await apiService.bootstrapDetails(bootRes.data);
                if (detailsSnap) setSnapshot(detailsSnap);
              }
              if (repRes.ok) setKinerjaReports(repRes.reports);
              if (verRes.ok) setKinerjaVerifikasi(verRes.records);
              if (tangRes.ok) setKafalahTanggunganRules(tangRes.items);
              if (penyaluranRes.ok) setPenyaluranKafalahList(penyaluranRes.items);
            }}
            onToast={showToast}
          />
        ) : null;
      case 'manajemen_admin':
        return session.role === 'super_admin' ? (
          <AdminAccessModule
            admins={snapshot.admins || []}
            allUsers={snapshot.users}
            kelompokList={kelompokList}
            isLoading={isDataLoading}
            onRefreshAdmins={handleRefreshAdmins}
            onSaveAdmin={handleSaveAdmin}
            onDeleteAdmin={handleDeleteAdmin}
            onSaveKelompok={handleSaveKelompok}
            onDeleteKelompok={handleDeleteKelompok}
            waAdminPermissions={waAdminPermissions}
            onSaveWaAdminPermissions={handleSaveWaAdminPermissions}
            superAdminSessionToken={session.superAdminSessionToken}
            superAdminSessionId={session.superAdminSessionId}
            onForceSuperAdminLogout={handleForceSuperAdminLogout}
            onToast={showToast}
          />
        ) : null;
      case 'whatsapp_hub':
        return canAccessWhatsAppHub ? (
          <WhatsAppHubModule
            role={session.role as AuthRole}
            currentUser={currentUser}
            users={scopedUsers}
            kelompokList={kelompokList}
            admins={snapshot.admins || []}
            reports={kinerjaReports}
            verifikasiList={kinerjaVerifikasi}
            tanggunganRules={kafalahTanggunganRules}
            waAdminPermissions={waAdminPermissions}
            onSaveWaAdminPermissions={handleSaveWaAdminPermissions}
            onActiveJobChange={setActiveGroupJob}
            onToast={showToast}
          />
        ) : null;
      case 'push_notifikasi':
        return session.role === 'super_admin' ||
          session.role === 'admin' ||
          session.role === 'admin_muslimah' ? (
          <PushNotificationModule
            role={session.role}
            currentUser={currentUser}
            users={roleScopedUsers}
            kelompokList={kelompokList}
            popupConfig={appPushPopupConfig}
            onSavePopupConfig={handleSaveAppPushPopupConfig}
            onPreviewPopup={() => {
              popupOpenedManuallyRef.current = true;
              setInstallPopupOpen(true);
            }}
            onAfterSendPush={() => void fetchMyPushNotifications(false)}
            onToast={showToast}
          />
        ) : null;
      case 'monitoring_admin':
        return session.role === 'super_admin' ? (
          <MonitoringAdminModule
            users={snapshot.users}
            dpwDpdMaster={snapshot.dpwDpdMaster}
            actor={monitoringActor}
            onOpenMonitoringPortal={handleOpenMonitoringPortal}
            onToast={showToast}
          />
        ) : null;
      case 'konfigurasi_gas':
        return session.role === 'super_admin' ? (
          <BackendConfigModule
            suite={suite}
            branding={branding}
            onSaveBranding={handleSaveBranding}
            uiExperienceConfig={uiExperienceConfig}
            onSaveUiExperienceConfig={async (nextUiCfg) => {
              setUiExperienceConfig(nextUiCfg);
              const res = await apiService.saveUiExperienceConfig(nextUiCfg, {
                actorId: currentUser.id,
                actorName: currentUser.namaLengkap,
              });
              setUiExperienceConfig(res.config);
              if (!res.ok && res.error) {
                showToast(res.error);
              }
              return true;
            }}
            maintenanceConfig={maintenanceConfig}
            onSaveMaintenanceConfig={handleSaveMaintenanceConfig}
            openMaintenanceTabNonce={openMaintenanceTabNonce}
            onPreviewTheme={(tId, palId) => {
              setTheme(tId, palId);
            }}
            onPreviewFont={(fontId) => {
              previewFont(fontId);
            }}
            scoringConfig={kinerjaScoringConfig}
            savingScoringConfig={savingScoringConfig}
            onSaveScoringConfig={async (nextCfg) => {
              setSavingScoringConfig(true);
              setKinerjaScoringConfig(nextCfg);
              try {
                const res = await apiService.saveKinerjaScoringConfig(nextCfg, {
                  actorId: currentUser.id,
                  actorName: currentUser.namaLengkap,
                  actorRole: session.role,
                });
                setKinerjaScoringConfig(res.config);
                if (!res.ok && res.error) {
                  showToast(res.error);
                  return false;
                }
                if (res.backendNeedsRedeploy) {
                  showToast(
                    'Pengaturan tersimpan di perangkat ini. Silakan perbarui layanan pusat agar tersinkron ke seluruh perangkat.'
                  );
                  return false;
                }
                return true;
              } finally {
                setSavingScoringConfig(false);
              }
            }}
            tanggunganConfig={kafalahTanggunganConfig}
            onSaveTanggunganConfig={handleSaveKafalahTanggunganConfig}
            leaveConfig={leaveConfig}
            onSaveLeaveConfig={handleSaveLeaveConfig}
            onNavigate={handleSelectMenu}
            onUpdateSuite={handleUpdateSuite}
            onReloadData={handleReloadData}
            onResetSuperAdminSuite={handleResetSuperAdminSuite}
            onToast={showToast}
          />
        ) : null;
      default:
        return null;
    }
  };

  return (
    <>
      <TopTransitionBar active={navTransitioning || syncingOverlay.active || isBootstrapping} />

      <AnimatePresence mode="wait" initial={false}>
        {isCodeGsPortal ? (
          <motion.div
            key="portal-code-gs"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
          >
            <Suspense
              fallback={
                <div className="min-h-screen flex items-center justify-center p-6">
                  <SmartLoader label="Menyiapkan Code.gs..." context="code-gs" />
                </div>
              }
            >
              <CodeGsCopyPage onExitToMain={handleExitCodeGsPortal} />
            </Suspense>
          </motion.div>
        ) : isMonitoringPortal ? (
          <motion.div
            key="portal-monitoring"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.25, ease: SMOOTH_EASE }}
          >
            <MonitoringPortalPage onExitToMain={handleExitMonitoringPortal} />
          </motion.div>
        ) : session.role === 'public' && isPjTransferPortal ? (
          <motion.div
            key="portal-pj-transfer"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
          >
            <PjTransferPortalGate
              branding={branding}
              maintenanceConfig={maintenanceConfig}
              onMaintenanceConfigSynced={setMaintenanceConfig}
              onRefreshMaintenance={handleRefreshMaintenanceStatus}
              checkingMaintenance={checkingMaintenance}
              onSelectSession={handleSelectSession}
              onExitToMainPortal={handleExitPjTransferPortal}
            />
          </motion.div>
        ) : session.role === 'public' ? (
          <motion.div
            key="portal-public"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
          >
            <PublicLandingPage
              contacts={snapshot.contacts}
              landingPhotos={snapshot.landingPhotos || []}
              landingPhotosConfig={snapshot.landingPhotosConfig}
              publicStats={snapshot.publicStats || null}
              isLoadingPublic={isBootstrapping}
              branding={branding}
              maintenanceConfig={maintenanceConfig}
              onRefreshMaintenance={handleRefreshMaintenanceStatus}
              checkingMaintenance={checkingMaintenance}
              onOpenLogin={() => setLoginModalOpen(true)}
              theme={theme}
              paletteId={paletteId}
              isUserOverride={isUserOverride}
              systemTheme={systemTheme}
              setTheme={setTheme}
              setPalette={setPalette}
              clearUserThemeOverride={clearUserThemeOverride}
              mode={mode}
              toggleMode={toggleMode}
              uiConfig={uiExperienceConfig}
              activeToggleStyle={activeToggleStyle}
            />
          </motion.div>
        ) : isMaintenanceBlockLoginForUser ? (
          <motion.div
            key="portal-maintenance-lock"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.24, ease: SMOOTH_EASE }}
          >
            <MaintenanceFullScreenGate
              config={maintenanceConfig}
              branding={branding}
              userName={currentUser.namaLengkap}
              onRefreshStatus={handleRefreshMaintenanceStatus}
              onLogout={() => handleSelectSession('public')}
              checkingStatus={checkingMaintenance}
            />
          </motion.div>
        ) : (
          <motion.div
            key="portal-authenticated"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
          >
            <KelompokFilterProvider value={kelompokFilterCtxValue}>
              <AppShell
                role={session.role}
                currentUser={currentUser}
                branding={branding}
                activeMenu={activeMenu}
                onSelectMenu={handleSelectMenu}
                onSwitchOwnRole={handleSwitchOwnRole}
                onOpenRoleSwitcher={() => setLoginModalOpen(true)}
                onLogoutToPublic={() => handleSelectSession('public')}
                activeGroupJob={activeGroupJob}
                theme={theme}
                paletteId={paletteId}
                isUserOverride={isUserOverride}
                systemTheme={systemTheme}
                setTheme={setTheme}
                setPalette={setPalette}
                clearUserThemeOverride={clearUserThemeOverride}
                mode={mode}
                toggleMode={toggleMode}
                sidebarStyle={activeSidebar}
                uiConfig={uiExperienceConfig}
                activeToggleStyle={activeToggleStyle}
                kelompokList={kelompokList}
                myPjKelompoks={myPjKelompoks}
                activeKelompokFilter={activeKelompokFilter}
                onChangeKelompokFilter={setActiveKelompokFilter}
                totalRoleScopedCount={roleScopedUsers.length}
                filteredScopedCount={scopedUsers.length}
                canAccessWhatsAppHub={canAccessWhatsAppHub}
                allowedMenusOverride={isReadOnlyViewer ? viewerAllowedMenus : undefined}
                pushNotifications={myPushNotifications}
                pushUnreadCount={myPushUnreadCount}
                loadingPushNotifications={loadingMyPush}
                onRefreshPushNotifications={() => void fetchMyPushNotifications(false)}
                onMarkPushRead={(id) => void handleMarkPushRead(id)}
                onMarkAllPushRead={() => void handleMarkAllPushRead()}
                onOpenAppInstallPopup={() => {
                  popupOpenedManuallyRef.current = true;
                  setInstallPopupOpen(true);
                }}
              >
                <SmoothPageSlide
                  pageKey={`${session.role}-${currentUser.id}`}
                  direction={slideDir}
                >
                  {isMaintenanceActiveNow && isSuperAdminSession && (
                    <div className="mb-4">
                      <MaintenanceBanner
                        config={maintenanceConfig}
                        variant="super_admin_notice"
                        onManageClick={() => {
                          setOpenMaintenanceTabNonce((n) => n + 1);
                          handleSelectMenu('konfigurasi_gas');
                        }}
                      />
                    </div>
                  )}

                  {isMaintenanceReadOnlyForUser && activeMenu !== 'dashboard' && (
                    <div className="mb-4">
                      <MaintenanceBanner
                        config={maintenanceConfig}
                        variant="compact"
                        onRefreshStatus={handleRefreshMaintenanceStatus}
                        checkingStatus={checkingMaintenance}
                      />
                    </div>
                  )}

                  {isInactiveDaiAccount &&
                    activeMenu !== 'dashboard' &&
                    activeMenu !== 'profil' &&
                    activeMenu !== 'akun' && (
                      <div
                        className="mb-4 rounded-2xl border-2 px-4 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                        style={{
                          backgroundColor: 'var(--status-warning-bg)',
                          borderColor: 'var(--status-warning-border)',
                          color: 'var(--status-warning-text)',
                        }}
                      >
                        <div className="min-w-0">
                          <div className="text-xs sm:text-sm font-extrabold">
                            Mode Baca Saja · Status Akun Anda Tidak Aktif ({currentUser.statusKeaktifan || 'Tidak Aktif'})
                          </div>
                          <p className="text-xs mt-0.5 opacity-95">
                            Pengisian formulir dan perubahan data dinonaktifkan pada menu ini. Silakan hubungi Lajnah Dai. Anda tetap dapat mengedit data di menu <strong>Profil</strong> dan menu <strong>Akun</strong>.
                          </p>
                        </div>
                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <button
                            type="button"
                            onClick={() => handleSelectMenu('narahubung')}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--status-warning-border)',
                              color: 'var(--status-warning-text)',
                            }}
                          >
                            Hubungi Lajnah Dai
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectMenu('profil')}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            Profil
                          </button>
                          <button
                            type="button"
                            onClick={() => handleSelectMenu('akun')}
                            className="px-3 py-1.5 rounded-xl text-xs font-bold border transition cursor-pointer"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            Akun
                          </button>
                        </div>
                      </div>
                    )}
                  {isReadOnlyViewer && (
                    <div
                      className="mb-4 rounded-2xl border px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
                      style={{
                        borderColor: 'rgba(14,165,233,0.35)',
                        backgroundColor: 'rgba(14,165,233,0.08)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <div className="font-semibold">
                        <span className="font-extrabold text-sky-700 dark:text-sky-300">
                          Mode Admin Pemantau (Lihat Saja)
                        </span>{' '}
                        · Anda dapat memantau seluruh data pada menu yang diizinkan serta mengunduh laporan <strong>CSV, Excel, dan PDF</strong> tanpa mengubah data.
                      </div>
                    </div>
                  )}
                  <div
                    onSubmitCapture={(e) => {
                      if (isReadOnlyViewer) {
                        e.preventDefault();
                        e.stopPropagation();
                        showToast(
                          'Akun Admin Pemantau bersifat Hanya Lihat (Read-Only). Perubahan data tidak diizinkan.'
                        );
                        return;
                      }
                      if (isMaintenanceReadOnlyForUser) {
                        e.preventDefault();
                        e.stopPropagation();
                        showToast(
                          'Aplikasi sedang dalam pemeliharaan. Pengisian dan perubahan data sementara tidak dapat dilakukan.'
                        );
                      }
                    }}
                  >
                    {visitedMenus.map((menuKey) => {
                      const isActive = menuKey === activeMenu;
                      return (
                        <div
                          key={`${sessionMenuOwnerKey}-${menuKey}`}
                          className={
                            isActive
                              ? `block ${slideDir >= 0 ? 'sapadai-menu-slide-next' : 'sapadai-menu-slide-prev'}`
                              : 'hidden'
                          }
                          aria-hidden={!isActive}
                        >
                          {renderStandardModule(menuKey)}
                        </div>
                      );
                    })}
                  </div>
                </SmoothPageSlide>
              </AppShell>
            </KelompokFilterProvider>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Brief Rotating Per-Dai SmartLoader Toast Overlay during Role Switch / Sync / Bootstrap */}
      <AnimatePresence>
        {(syncingOverlay.active || isBootstrapping) && (
          <motion.div
            initial={{ opacity: 0, y: -14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -12, scale: 0.96 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
            className="fixed top-4 left-1/2 -translate-x-1/2 max-w-[calc(100vw-1.5rem)] z-[990] surface-card px-4 py-2.5 shadow-xl border"
          >
            <SmartLoader
              userId={currentUser?.id || 'GUEST'}
              context={syncingOverlay.active ? 'navigation' : 'bootstrap'}
              stepSeed={syncingOverlay.active ? syncingOverlay.seed : activeMenu}
              size="sm"
              inline
              label={syncingOverlay.active ? syncingOverlay.label : 'Menyinkronkan data SAPADAI...'}
            />
          </motion.div>
        )}
      </AnimatePresence>

      <LoginModal
        open={loginModalOpen}
        onClose={() => setLoginModalOpen(false)}
        users={snapshot.users}
        currentRole={session.role}
        branding={branding}
        maintenanceConfig={maintenanceConfig}
        onMaintenanceConfigSynced={setMaintenanceConfig}
        onRefreshMaintenance={handleRefreshMaintenanceStatus}
        checkingMaintenance={checkingMaintenance}
        gateway={suite.gateway}
        onNotificationLogged={handleAppendNotificationLog}
        onSnapshotUpdated={(nextSnap) => setSnapshot(nextSnap)}
        onToast={showToast}
        onSelectSession={handleSelectSession}
      />

      {session.role !== 'public' && !isMaintenanceBlockLoginForUser && (
        <AppInstallNotifPopup
          open={installPopupOpen}
          config={appPushPopupConfig}
          branding={branding}
          onClose={() => {
            popupOpenedManuallyRef.current = false;
            setInstallPopupOpen(false);
          }}
          onDeviceStatusChanged={() => void reportCurrentUserDeviceStatus(false)}
          onToast={showToast}
        />
      )}

      {session.role === 'super_admin' && (
        <HistoricalArchiveImportModal
          open={historicalImportOpen}
          onClose={() => setHistoricalImportOpen(false)}
          users={snapshot.users}
          scoringConfig={kinerjaScoringConfig}
          existingRecords={historicalArchive}
          actor={{
            actorId: currentUser.id,
            actorName: currentUser.namaLengkap,
            actorRole: session.role,
          }}
          onReloadArchive={async () => {
            const res = await apiService.listHistoricalArchive();
            if (res.ok && Array.isArray(res.records)) {
              setHistoricalArchive(res.records);
            }
          }}
          onToast={showToast}
        />
      )}

      <GlobalAutoSearchSelect />
      <OfflineIndicator />
      {session.role !== 'public' && <BackgroundSyncIndicator />}

      <AnimatePresence>
        {toast && (() => {
          const lower = toast.toLowerCase();
          const isError =
            /\b(gagal|error|ditolak|tidak valid|tidak ditemukan|tidak sesuai|kedaluwarsa|kadaluwarsa|salah|belum terdaftar|duplikat|penuh|dibatalkan)\b/.test(
              lower
            );
          const isWarning =
            !isError &&
            /\b(peringatan|sementara|tunggu|jeda|belum tersimpan|belum sinkron|belum lengkap|belum ada|wajib|mohon|periksa)\b/.test(
              lower
            );
          const isSuccess =
            !isError &&
            !isWarning &&
            /\b(berhasil|tersimpan|disimpan|diperbarui|terkirim|dikirim|disalurkan|selesai|aktif|diaktifkan|disinkronkan|sinkron|ditambahkan|dihapus|diterima|disetujui|siap|diunduh|disalin)\b/.test(
              lower
            );
          const tone: 'error' | 'warning' | 'success' | 'info' = isError
            ? 'error'
            : isWarning
              ? 'warning'
              : isSuccess
                ? 'success'
                : 'info';
          const ToneIcon =
            tone === 'error'
              ? AlertCircle
              : tone === 'warning'
                ? AlertTriangle
                : tone === 'success'
                  ? CheckCircle2
                  : Info;
          const toneLabel =
            tone === 'error'
              ? 'Gagal'
              : tone === 'warning'
                ? 'Perhatian'
                : tone === 'success'
                  ? 'Berhasil'
                  : 'Info';
          const borderVar = `var(--semantic-${tone}-border)`;
          const solidVar = `var(--semantic-${tone}-solid)`;
          const badgeBgVar = `var(--semantic-${tone}-badge-bg)`;
          const textVar = `var(--semantic-${tone}-text)`;

          return (
            <motion.div
              key={toast}
              role="status"
              initial={{ opacity: 0, y: 18, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 12, scale: 0.96 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="fixed bottom-16 lg:bottom-5 left-1/2 -translate-x-1/2 z-[999] rounded-xl pl-3 pr-4 py-2.5 text-xs font-semibold shadow-2xl border max-w-[92vw] sm:max-w-lg flex items-center gap-2.5 text-left"
              style={{
                backgroundColor: 'var(--bg-popover)',
                color: 'var(--text-primary)',
                borderColor: borderVar,
                borderLeftWidth: '4px',
                borderLeftColor: solidVar,
              }}
            >
              <span
                className="inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0"
                style={{ backgroundColor: badgeBgVar, color: solidVar }}
              >
                <ToneIcon className="h-3.5 w-3.5 stroke-[2.4]" />
              </span>
              <div className="min-w-0 leading-snug">
                <span
                  className="text-[10px] font-extrabold uppercase tracking-wider mr-1.5"
                  style={{ color: textVar }}
                >
                  {toneLabel}
                </span>
                <span>{toast}</span>
              </div>
            </motion.div>
          );
        })()}
      </AnimatePresence>
    </>
  );
}
