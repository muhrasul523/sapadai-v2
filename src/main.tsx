import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { applyBrandingToDom, loadBranding } from './services/brandingService.ts';
import './index.css';

// Apply saved app branding (title, favicon, OG meta, PWA manifest) immediately on boot
applyBrandingToDom(loadBranding());

// Auto-detect newly deployed production build via version.json and self-heal stale SW/caches
const AUTO_UPDATE_GUARD_KEY = 'sapadai_auto_updated_build';
let lastVersionCheckAt = 0;
let versionCheckInFlight = false;

async function checkDeployedVersion(force = false): Promise<void> {
  if (typeof window === 'undefined' || !import.meta.env.PROD) return;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) return;

  const now = Date.now();
  if (!force && now - lastVersionCheckAt < 30_000) return;
  if (versionCheckInFlight) return;

  lastVersionCheckAt = now;
  versionCheckInFlight = true;

  try {
    const res = await fetch(`./version.json?_t=${now}`, { cache: 'no-store' });
    if (!res.ok) return;
    const data = (await res.json()) as { buildId?: string };
    const remoteBuildId = typeof data?.buildId === 'string' ? data.buildId.trim() : '';
    const currentBuildId = typeof __APP_BUILD_ID__ === 'string' ? __APP_BUILD_ID__ : '';

    if (!remoteBuildId || !currentBuildId || remoteBuildId === currentBuildId) {
      return;
    }

    try {
      if (window.sessionStorage.getItem(AUTO_UPDATE_GUARD_KEY) === remoteBuildId) {
        return;
      }
      window.sessionStorage.setItem(AUTO_UPDATE_GUARD_KEY, remoteBuildId);
    } catch {
      // ignore sessionStorage restrictions
    }

    if ('caches' in window) {
      try {
        const cacheKeys = await window.caches.keys();
        await Promise.all(cacheKeys.map((key) => window.caches.delete(key)));
      } catch {
        // ignore cache deletion error
      }
    }

    if ('serviceWorker' in navigator) {
      try {
        const regs = await navigator.serviceWorker.getRegistrations();
        await Promise.all(regs.map((reg) => reg.unregister()));
      } catch {
        // ignore unregister error
      }
    }

    window.location.reload();
  } catch {
    // ignore transient offline/network error
  } finally {
    versionCheckInFlight = false;
  }
}

// Run version check immediately on production boot & when returning to tab
if (typeof window !== 'undefined' && import.meta.env.PROD) {
  void checkDeployedVersion(true);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      void checkDeployedVersion(false);
    }
  });
}

// Automatic seamless PWA update on mobile & desktop without reinstall or manual cache clear
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let refreshing = false;

  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (refreshing) return;
    refreshing = true;
    window.location.reload();
  });

  const updateSW = registerSW({
    immediate: true,
    onNeedRefresh() {
      // Auto-apply newly deployed version immediately
      updateSW(true);
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      const checkUpdate = () => {
        registration.update().catch(() => {
          // ignore offline errors
        });
        void checkDeployedVersion(false);
      };
      // Check when user re-opens PWA from background / switches tab
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') {
          checkUpdate();
        }
      });
      // Periodic check every 5 minutes
      window.setInterval(checkUpdate, 5 * 60 * 1000);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
