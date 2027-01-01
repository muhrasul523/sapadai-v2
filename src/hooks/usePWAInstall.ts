import { useCallback, useEffect, useState } from 'react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

export type AppNotificationPermission = 'granted' | 'denied' | 'default' | 'unsupported';

const INSTALLED_EVER_KEY = 'sapadai_pwa_installed_ever_v1';

// Singleton module-level store agar event beforeinstallprompt tidak pernah terlewat
// meski browser menembakkannya sebelum komponen React selesai mount.
let globalDeferredPrompt: BeforeInstallPromptEvent | null = null;
let globalIsInstalled = false;
let globalInstalledEver = false;
const subscribers = new Set<() => void>();

const PWA_LAUNCH_SESSION_KEY = 'sapadai_pwa_launched_session_v1';

// Latch ?source=pwa query marker into sessionStorage once and strip it cleanly from URL
if (typeof window !== 'undefined') {
  try {
    const url = new URL(window.location.href);
    if (url.searchParams.get('source') === 'pwa') {
      sessionStorage.setItem(PWA_LAUNCH_SESSION_KEY, '1');
      localStorage.setItem(INSTALLED_EVER_KEY, '1');
      url.searchParams.delete('source');
      window.history.replaceState({}, '', url.pathname + url.search + url.hash);
    }
  } catch {
    // ignore URL parse/history errors
  }
}

export function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  let launchedFromPwaSession = false;
  try {
    launchedFromPwaSession = sessionStorage.getItem(PWA_LAUNCH_SESSION_KEY) === '1';
  } catch {
    launchedFromPwaSession = false;
  }
  return (
    launchedFromPwaSession ||
    window.matchMedia('(display-mode: standalone)').matches ||
    window.matchMedia('(display-mode: fullscreen)').matches ||
    window.matchMedia('(display-mode: minimal-ui)').matches ||
    window.matchMedia('(display-mode: window-controls-overlay)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true ||
    (typeof document !== 'undefined' && document.referrer.startsWith('android-app://'))
  );
}

export function detectDevicePlatform(): {
  isIOS: boolean;
  isAndroid: boolean;
  isMobileDevice: boolean;
  isTouchPhone: boolean;
  isDesktopModeOnPhone: boolean;
  platformLabel: string;
  userAgentShort: string;
} {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isMobileDevice: false,
      isTouchPhone: false,
      isDesktopModeOnPhone: false,
      platformLabel: 'Desktop',
      userAgentShort: '',
    };
  }
  const ua = window.navigator.userAgent || '';
  const uaLower = ua.toLowerCase();
  const isIOS =
    /iphone|ipad|ipod/.test(uaLower) ||
    (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
  const isAndroid = /android/.test(uaLower);
  const minScreen = Math.min(window.screen?.width || 9999, window.screen?.height || 9999);
  const hasTouch = (navigator.maxTouchPoints || 0) > 0 || window.matchMedia('(pointer: coarse)').matches;
  const isTouchPhone =
    (hasTouch && minScreen <= 540) ||
    /iphone|ipod|android.*mobile|windows phone/.test(uaLower);
  const isMobileDevice = isIOS || isAndroid || isTouchPhone || /mobile|tablet/.test(uaLower);
  // Deteksi ketika HP menyalakan "Situs Desktop / Desktop site" sehingga innerWidth melebar jauh dari layar fisik HP
  const isDesktopModeOnPhone =
    hasTouch && minScreen <= 540 && window.innerWidth > minScreen * 1.45;

  let browser = 'Browser';
  if (/edg\//.test(uaLower)) browser = 'Edge';
  else if (/chrome|crios/.test(uaLower)) browser = 'Chrome';
  else if (/firefox|fxios/.test(uaLower)) browser = 'Firefox';
  else if (/safari/.test(uaLower)) browser = 'Safari';

  const osLabel = isAndroid ? 'Android' : isIOS ? 'iPhone/iPad (iOS)' : isTouchPhone ? 'Mobile' : 'Desktop';
  return {
    isIOS,
    isAndroid,
    isMobileDevice,
    isTouchPhone,
    isDesktopModeOnPhone,
    platformLabel: `${osLabel} · ${browser}`,
    userAgentShort: ua.slice(0, 120),
  };
}

export function readNotificationPermission(): AppNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as AppNotificationPermission;
}

function resolveNotificationAssetUrl(fileName: string): string {
  if (typeof window === 'undefined') return `./${fileName}`;
  try {
    return new URL(`./${fileName}`, window.location.href).href;
  } catch {
    return `./${fileName}`;
  }
}

async function getReadyServiceWorkerRegistration(
  timeoutMs = 4000
): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return null;
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing && existing.active) return existing;
    const readyPromise = navigator.serviceWorker.ready.catch(() => null);
    const timeoutPromise = new Promise<null>((resolve) =>
      window.setTimeout(() => resolve(null), timeoutMs)
    );
    const readyReg = await Promise.race([readyPromise, timeoutPromise]);
    if (readyReg) return readyReg;
    return existing || null;
  } catch {
    return null;
  }
}

export async function showSystemNotification(params: {
  title: string;
  body: string;
  tag?: string;
  menuKey?: string;
  notificationId?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  const iconUrl = resolveNotificationAssetUrl('notif-icon.png');
  const badgeUrl = resolveNotificationAssetUrl('notif-badge.png');
  const tag = params.tag || 'sapadai-push';
  try {
    const reg = await getReadyServiceWorkerRegistration(4000);
    if (reg && typeof reg.showNotification === 'function') {
      const swOptions: NotificationOptions & {
        renotify?: boolean;
        vibrate?: number[];
        timestamp?: number;
      } = {
        body: params.body,
        icon: iconUrl,
        badge: badgeUrl,
        tag,
        renotify: true,
        silent: false,
        vibrate: [180, 80, 180],
        timestamp: Date.now(),
        data: {
          menuKey: params.menuKey || 'dashboard',
          notificationId: params.notificationId || '',
          url: './',
        },
      };
      await reg.showNotification(params.title, swOptions);
      return true;
    }
    // Fallback untuk browser desktop yang belum memiliki Service Worker aktif
    const n = new Notification(params.title, {
      body: params.body,
      icon: iconUrl,
      badge: badgeUrl,
      tag,
    });
    n.onclick = () => {
      window.focus();
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}

export async function syncServiceWorkerPushMeta(
  params: { gasUrl: string; userId: string } | null
): Promise<void> {
  if (typeof window === 'undefined' || !('serviceWorker' in navigator)) return;
  try {
    const reg = await getReadyServiceWorkerRegistration(3000);
    const worker = reg?.active || navigator.serviceWorker.controller;
    if (worker) {
      if (params && params.gasUrl && params.userId) {
        worker.postMessage({
          type: 'SAPADAI_SYNC_PUSH_META',
          gasUrl: params.gasUrl,
          userId: params.userId,
        });
      } else {
        worker.postMessage({ type: 'SAPADAI_CLEAR_PUSH_META' });
      }
    }
    if (params && params.gasUrl && params.userId && reg && 'periodicSync' in reg) {
      const pSync = (reg as ServiceWorkerRegistration & {
        periodicSync?: { register: (tag: string, opts: { minInterval: number }) => Promise<void> };
      }).periodicSync;
      if (pSync && typeof pSync.register === 'function') {
        try {
          const permStatus = await navigator.permissions.query({
            name: 'periodic-background-sync' as PermissionName,
          });
          if (permStatus.state === 'granted') {
            await pSync.register('sapadai-push-check', {
              minInterval: 15 * 60 * 1000,
            });
          }
        } catch {
          // Periodic background sync bersifat opsional pada Chrome Android terpasang
        }
      }
    }
  } catch {
    // ignore SW metadata sync errors
  }
}

/**
 * Sinkronkan angka badge ikon aplikasi (Android/iOS/Desktop PWA) dan bersihkan
 * notifikasi OS yang masih menempel di tray ketika semua notifikasi sudah dibaca.
 */
export async function syncAppIconBadge(
  unreadCount: number,
  options?: { closeTag?: string; closeAllWhenZero?: boolean }
): Promise<void> {
  if (typeof window === 'undefined' || typeof navigator === 'undefined') return;
  const count = Math.max(0, Math.floor(Number(unreadCount || 0)));
  const navAny = navigator as Navigator & {
    setAppBadge?: (contents?: number) => Promise<void>;
    clearAppBadge?: () => Promise<void>;
  };
  try {
    if (count > 0) {
      if (typeof navAny.setAppBadge === 'function') {
        await navAny.setAppBadge(count);
      }
    } else {
      if (typeof navAny.clearAppBadge === 'function') {
        await navAny.clearAppBadge();
      } else if (typeof navAny.setAppBadge === 'function') {
        await navAny.setAppBadge(0);
      }
    }
  } catch {
    // ignore unsupported badge errors
  }

  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.getNotifications === 'function') {
        if (options?.closeTag) {
          const list = await reg.getNotifications({ tag: options.closeTag });
          list.forEach((n) => n.close());
        } else if (count === 0 && options?.closeAllWhenZero !== false) {
          const list = await reg.getNotifications();
          list.forEach((n) => {
            if (!n.tag || n.tag.startsWith('sapadai-push')) {
              n.close();
            }
          });
        }
      }
    }
  } catch {
    // ignore SW notification cleanup errors
  }
}

function markInstalledEver(): void {
  globalInstalledEver = true;
  try {
    localStorage.setItem(INSTALLED_EVER_KEY, '1');
  } catch {
    // ignore
  }
}

function notifySubscribers(): void {
  subscribers.forEach((cb) => cb());
}

if (typeof window !== 'undefined') {
  globalIsInstalled = checkStandaloneMode();
  try {
    globalInstalledEver = globalIsInstalled || localStorage.getItem(INSTALLED_EVER_KEY) === '1';
  } catch {
    globalInstalledEver = globalIsInstalled;
  }
  if (globalIsInstalled) {
    markInstalledEver();
  }

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    globalDeferredPrompt = e as BeforeInstallPromptEvent;
    notifySubscribers();
  });

  window.addEventListener('appinstalled', () => {
    globalIsInstalled = true;
    globalDeferredPrompt = null;
    markInstalledEver();
    notifySubscribers();
  });

  const displayModeQuery = window.matchMedia('(display-mode: standalone)');
  if (typeof displayModeQuery.addEventListener === 'function') {
    displayModeQuery.addEventListener('change', (ev) => {
      if (ev.matches) {
        globalIsInstalled = true;
        globalDeferredPrompt = null;
        markInstalledEver();
        notifySubscribers();
      }
    });
  }

  // Deteksi aplikasi PWA yang sudah terpasang via Chrome Android getInstalledRelatedApps
  const navWithRelated = navigator as Navigator & {
    getInstalledRelatedApps?: () => Promise<Array<{ platform?: string; url?: string }>>;
  };
  if (typeof navWithRelated.getInstalledRelatedApps === 'function') {
    navWithRelated
      .getInstalledRelatedApps()
      .then((apps) => {
        if (Array.isArray(apps) && apps.length > 0 && !globalInstalledEver) {
          markInstalledEver();
          notifySubscribers();
        }
      })
      .catch(() => {});
  }
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [platformInfo, setPlatformInfo] = useState(() => detectDevicePlatform());
  const [notificationPermission, setNotificationPermission] = useState<AppNotificationPermission>(
    () => readNotificationPermission()
  );

  useEffect(() => {
    const syncPlatformAndAttrs = () => {
      globalIsInstalled = checkStandaloneMode();
      if (globalIsInstalled) markInstalledEver();
      const info = detectDevicePlatform();
      setPlatformInfo(info);
      setNotificationPermission(readNotificationPermission());
      const shouldForceMobile = info.isTouchPhone || (globalIsInstalled && info.isMobileDevice);
      if (typeof document !== 'undefined') {
        if (shouldForceMobile) {
          document.documentElement.setAttribute('data-mobile-app', 'true');
        } else {
          document.documentElement.removeAttribute('data-mobile-app');
        }
      }
    };

    syncPlatformAndAttrs();

    const listener = () => {
      syncPlatformAndAttrs();
      setTick((t) => t + 1);
    };
    subscribers.add(listener);
    window.addEventListener('resize', syncPlatformAndAttrs);
    window.addEventListener('orientationchange', syncPlatformAndAttrs);
    return () => {
      subscribers.delete(listener);
      window.removeEventListener('resize', syncPlatformAndAttrs);
      window.removeEventListener('orientationchange', syncPlatformAndAttrs);
    };
  }, []);

  const install = useCallback(async (): Promise<boolean> => {
    if (!globalDeferredPrompt) return false;
    try {
      await globalDeferredPrompt.prompt();
      const { outcome } = await globalDeferredPrompt.userChoice;
      if (outcome === 'accepted') {
        globalIsInstalled = true;
        globalDeferredPrompt = null;
        markInstalledEver();
        notifySubscribers();
        return true;
      }
      return false;
    } catch {
      return false;
    }
  }, []);

  const requestNotificationPermission = useCallback(async (): Promise<AppNotificationPermission> => {
    if (typeof window === 'undefined' || !('Notification' in window)) {
      setNotificationPermission('unsupported');
      return 'unsupported';
    }
    try {
      const perm = (await Notification.requestPermission()) as AppNotificationPermission;
      setNotificationPermission(perm);
      notifySubscribers();
      if (perm === 'granted') {
        await showSystemNotification({
          title: 'Notifikasi SAPADAI Aktif',
          body: 'Alhamdulillah, perangkat Anda kini siap menerima pemberitahuan penting dari Lajnah Dai.',
          tag: 'sapadai-notif-welcome',
          menuKey: 'dashboard',
        });
      }
      return perm;
    } catch {
      const cur = readNotificationPermission();
      setNotificationPermission(cur);
      return cur;
    }
  }, []);

  const forceMobileLayout =
    platformInfo.isTouchPhone || (globalIsInstalled && platformInfo.isMobileDevice);

  return {
    isInstallable: Boolean(globalDeferredPrompt),
    isInstalled: globalIsInstalled,
    isStandalone: globalIsInstalled,
    installedEver: globalInstalledEver || globalIsInstalled,
    isIOS: platformInfo.isIOS,
    isAndroid: platformInfo.isAndroid,
    isMobileDevice: platformInfo.isMobileDevice,
    isTouchPhone: platformInfo.isTouchPhone,
    isDesktopModeOnPhone: platformInfo.isDesktopModeOnPhone,
    forceMobileLayout,
    platformLabel: platformInfo.platformLabel,
    userAgentShort: platformInfo.userAgentShort,
    notificationPermission,
    notificationSupported: notificationPermission !== 'unsupported',
    install,
    requestNotificationPermission,
  };
}

export function useOnlineStatus() {
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  useEffect(() => {
    const handleOnline = () => setIsOnline(true);
    const handleOffline = () => setIsOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return isOnline;
}
