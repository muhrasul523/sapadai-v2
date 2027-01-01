import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { applyBrandingToDom, loadBranding } from './services/brandingService.ts';
import './index.css';

// Apply saved app branding (title, favicon, OG meta, PWA manifest) immediately on boot
applyBrandingToDom(loadBranding());

// Safe, non-disruptive PWA Service Worker registration:
// NEVER auto-reloads the page on visibilitychange, controllerchange, or background deploys,
// so forms and uploaded photos in progress are NEVER wiped mid-session.
// New versions activate naturally on the next fresh app launch or when the user explicitly requests refresh.
if (typeof window !== 'undefined' && 'serviceWorker' in navigator) {
  let pendingUpdateFn: ((reloadPage?: boolean) => Promise<void>) | null = null;

  const updateSW = registerSW({
    immediate: false,
    onNeedRefresh() {
      pendingUpdateFn = updateSW;
      window.dispatchEvent(
        new CustomEvent('sapadai:update-ready', {
          detail: {
            applyUpdate: async () => {
              try {
                if (pendingUpdateFn) {
                  await pendingUpdateFn(true);
                }
              } catch {
                window.location.reload();
              }
            },
          },
        })
      );
    },
    onRegisteredSW(_swUrl, registration) {
      if (!registration) return;
      // Check quietly once after initial load (no automatic reload, no visibilitychange trigger)
      window.setTimeout(() => {
        registration.update().catch(() => {
          // ignore offline errors
        });
      }, 15_000);
    },
  });
}

createRoot(document.getElementById('root')!).render(
  <ErrorBoundary>
    <App />
  </ErrorBoundary>
);
