import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { applyBrandingToDom, loadBranding } from './services/brandingService.ts';
import './index.css';

// Apply saved app branding (title, favicon, OG meta, PWA manifest) immediately on boot
applyBrandingToDom(loadBranding());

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
