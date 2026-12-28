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

export function checkStandaloneMode(): boolean {
  if (typeof window === 'undefined') return false;
  return (
    window.matchMedia('(display-mode: standalone)').matches ||
    (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );
}

export function detectDevicePlatform(): {
  isIOS: boolean;
  isAndroid: boolean;
  isMobileDevice: boolean;
  platformLabel: string;
  userAgentShort: string;
} {
  if (typeof window === 'undefined') {
    return {
      isIOS: false,
      isAndroid: false,
      isMobileDevice: false,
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
  const isMobileDevice = isIOS || isAndroid || /mobile|tablet/.test(uaLower);
  let browser = 'Browser';
  if (/edg\//.test(uaLower)) browser = 'Edge';
  else if (/chrome|crios/.test(uaLower)) browser = 'Chrome';
  else if (/firefox|fxios/.test(uaLower)) browser = 'Firefox';
  else if (/safari/.test(uaLower)) browser = 'Safari';

  const osLabel = isAndroid ? 'Android' : isIOS ? 'iPhone/iPad (iOS)' : 'Desktop';
  return {
    isIOS,
    isAndroid,
    isMobileDevice,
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

export async function showSystemNotification(params: {
  title: string;
  body: string;
  tag?: string;
  menuKey?: string;
  notificationId?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) return false;
  if (Notification.permission !== 'granted') return false;
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          icon: './pwa-192x192.png',
          badge: './pwa-192x192.png',
          tag: params.tag || 'sapadai-push',
          data: {
            menuKey: params.menuKey || 'dashboard',
            notificationId: params.notificationId || '',
            url: './',
          },
        });
        return true;
      }
    }
    // Fallback to window.Notification if SW not ready yet
    const n = new Notification(params.title, {
      body: params.body,
      icon: './pwa-192x192.png',
      tag: params.tag || 'sapadai-push',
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
}

export function usePWAInstall() {
  const [, setTick] = useState(0);
  const [platformInfo, setPlatformInfo] = useState(() => detectDevicePlatform());
  const [notificationPermission, setNotificationPermission] = useState<AppNotificationPermission>(
    () => readNotificationPermission()
  );

  useEffect(() => {
    globalIsInstalled = checkStandaloneMode();
    if (globalIsInstalled) markInstalledEver();
    setPlatformInfo(detectDevicePlatform());
    setNotificationPermission(readNotificationPermission());

    const listener = () => {
      setNotificationPermission(readNotificationPermission());
      setTick((t) => t + 1);
    };
    subscribers.add(listener);
    listener();
    return () => {
      subscribers.delete(listener);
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

  return {
    isInstallable: Boolean(globalDeferredPrompt),
    isInstalled: globalIsInstalled,
    isStandalone: globalIsInstalled,
    installedEver: globalInstalledEver || globalIsInstalled,
    isIOS: platformInfo.isIOS,
    isAndroid: platformInfo.isAndroid,
    isMobileDevice: platformInfo.isMobileDevice,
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
