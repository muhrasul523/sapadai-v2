import type { AppBrandingSettings, LoginHistoryEntry } from '../types/sapadai';

const BRANDING_STORAGE_KEY = 'sapadai_branding_v1';
const LOGIN_HISTORY_STORAGE_KEY = 'sapadai_login_history_v1';

export const DEFAULT_BRANDING: AppBrandingSettings = {
  appName: 'SAPADAI',
  appShortName: 'SAPADAI',
  appSubtitle: 'Layanan Dai Utusan',
  appTitle: 'SAPADAI — Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan',
  previewDescription:
    'Portal resmi administrasi SDM, penempatan wilayah, laporan kinerja bulanan, kafalah, dan layanan Dai & Daiyah Utusan Wahdah Islamiyah.',
  logoDataUrl: '',
  faviconDataUrl: '',
  syncFaviconWithLogo: true,
  ogImageDataUrl: '',
  ogImagePublicUrl: 'https://sapadai.duwd.web.id/og-preview.png',
  themeColor: '#016a5c',
  updatedAt: '',
};

let dynamicManifestBlobUrl: string | null = null;

export function loadBranding(): AppBrandingSettings {
  try {
    const raw = localStorage.getItem(BRANDING_STORAGE_KEY);
    if (!raw) return { ...DEFAULT_BRANDING };
    const parsed = JSON.parse(raw) as Partial<AppBrandingSettings>;
    return {
      ...DEFAULT_BRANDING,
      ...parsed,
    };
  } catch {
    return { ...DEFAULT_BRANDING };
  }
}

export function saveBrandingLocal(next: Partial<AppBrandingSettings>): AppBrandingSettings {
  const prev = loadBranding();
  const merged: AppBrandingSettings = {
    ...prev,
    ...next,
    updatedAt: next.updatedAt || new Date().toISOString(),
  };
  try {
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore quota error
  }
  applyBrandingToDom(merged);
  return merged;
}

function upsertMetaTag(attrName: 'name' | 'property', attrValue: string, content: string): void {
  if (typeof document === 'undefined' || !content) return;
  let el = document.querySelector(`meta[${attrName}="${attrValue}"]`) as HTMLMetaElement | null;
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function upsertLinkTag(rel: string, href: string, type?: string): void {
  if (typeof document === 'undefined' || !href) return;
  const selector = `link[rel="${rel}"]`;
  let el = document.querySelector(selector) as HTMLLinkElement | null;
  if (!el) {
    el = document.createElement('link');
    el.rel = rel;
    document.head.appendChild(el);
  }
  el.href = href;
  if (type) el.type = type;
}

export function applyBrandingToDom(branding: AppBrandingSettings): void {
  if (typeof document === 'undefined') return;

  const title = branding.appTitle?.trim() || `${branding.appName} — ${branding.appSubtitle}`;
  document.title = title;

  const desc = branding.previewDescription?.trim() || DEFAULT_BRANDING.previewDescription;
  upsertMetaTag('name', 'description', desc);
  upsertMetaTag('property', 'og:title', title);
  upsertMetaTag('property', 'og:description', desc);
  upsertMetaTag('name', 'twitter:title', title);
  upsertMetaTag('name', 'twitter:description', desc);
  upsertMetaTag('name', 'apple-mobile-web-app-title', branding.appShortName || branding.appName || 'SAPADAI');
  upsertMetaTag('name', 'theme-color', branding.themeColor || '#016a5c');

  const ogImg = branding.ogImagePublicUrl?.trim() || branding.ogImageDataUrl?.trim();
  if (ogImg) {
    upsertMetaTag('property', 'og:image', ogImg);
    upsertMetaTag('name', 'twitter:image', ogImg);
  }

  const effectiveFavicon =
    (branding.syncFaviconWithLogo ? branding.logoDataUrl : branding.faviconDataUrl) ||
    branding.faviconDataUrl ||
    branding.logoDataUrl;

  if (effectiveFavicon) {
    upsertLinkTag('icon', effectiveFavicon);
    upsertLinkTag('shortcut icon', effectiveFavicon);
    upsertLinkTag('apple-touch-icon', effectiveFavicon);
  }

  // Update dynamic PWA Web App Manifest when user customized name or icon
  try {
    const manifestLink = document.querySelector('link[rel="manifest"]') as HTMLLinkElement | null;
    if (manifestLink && (effectiveFavicon || branding.appName !== DEFAULT_BRANDING.appName)) {
      const iconHref = effectiveFavicon || new URL('./pwa-512x512.png', window.location.href).href;
      const manifestObj = {
        id: '/',
        name: title,
        short_name: branding.appShortName || branding.appName || 'SAPADAI',
        description: desc,
        theme_color: branding.themeColor || '#016a5c',
        background_color: '#f3f6f5',
        display: 'standalone',
        orientation: 'portrait-primary',
        start_url: window.location.origin + window.location.pathname,
        scope: window.location.origin + '/',
        lang: 'id',
        icons: [
          { src: iconHref, sizes: '192x192', type: 'image/png', purpose: 'any' },
          { src: iconHref, sizes: '512x512', type: 'image/png', purpose: 'any' },
        ],
      };
      const blob = new Blob([JSON.stringify(manifestObj)], { type: 'application/manifest+json' });
      if (dynamicManifestBlobUrl) URL.revokeObjectURL(dynamicManifestBlobUrl);
      dynamicManifestBlobUrl = URL.createObjectURL(blob);
      manifestLink.href = dynamicManifestBlobUrl;
    }
  } catch {
    // ignore blob manifest error
  }
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.9
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const scale = Math.min(maxWidth / img.width, maxHeight / img.height, 1);
        const w = Math.max(1, Math.round(img.width * scale));
        const h = Math.max(1, Math.round(img.height * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(String(reader.result || ''));
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve(canvas.toDataURL(mimeType, quality));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

function wrapCanvasText(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  maxWidth: number,
  lineHeight: number,
  maxLines: number
): void {
  const words = text.split(/\s+/);
  let line = '';
  let lineCount = 0;

  for (let n = 0; n < words.length; n++) {
    const testLine = line ? `${line} ${words[n]}` : words[n];
    const metrics = ctx.measureText(testLine);
    if (metrics.width > maxWidth && n > 0) {
      lineCount++;
      if (lineCount >= maxLines) {
        ctx.fillText(`${line.trim()}...`, x, y);
        return;
      }
      ctx.fillText(line.trim(), x, y);
      line = words[n];
      y += lineHeight;
    } else {
      line = testLine;
    }
  }
  if (line) {
    ctx.fillText(line.trim(), x, y);
  }
}

/**
 * Generates a crisp 1200x630 WhatsApp / Open Graph preview image PNG Data URL
 * using the current app branding (logo, name, subtitle, description).
 */
export async function generateOgPreviewDataUrl(branding: AppBrandingSettings): Promise<string> {
  const canvas = document.createElement('canvas');
  canvas.width = 1200;
  canvas.height = 630;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Rich emerald-teal background gradient
  const bg = ctx.createLinearGradient(0, 0, 1200, 630);
  bg.addColorStop(0, '#014f45');
  bg.addColorStop(0.55, '#016a5c');
  bg.addColorStop(1, '#086575');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 1200, 630);

  // Subtle geometric decorative diamonds (Syar'i ornament, right side)
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 186, 6, 0.16)';
  ctx.lineWidth = 3;
  ctx.translate(1030, 315);
  ctx.strokeRect(-170, -170, 340, 340);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-170, -170, 340, 340);
  ctx.restore();

  // Inner card border frame
  ctx.strokeStyle = 'rgba(235, 186, 6, 0.35)';
  ctx.lineWidth = 2;
  ctx.strokeRect(36, 36, 1128, 558);

  // Top gold accent bar
  ctx.fillStyle = '#ebba06';
  ctx.fillRect(88, 92, 92, 6);

  // Logo badge or uploaded custom logo
  const drawTextContent = () => {
    ctx.fillStyle = 'rgba(255,255,255,0.82)';
    ctx.font = '700 22px Montserrat, system-ui, sans-serif';
    ctx.fillText((branding.appSubtitle || 'LAYANAN DAI UTUSAN').toUpperCase(), 236, 145);

    ctx.fillStyle = '#ffffff';
    ctx.font = '800 66px Montserrat, system-ui, sans-serif';
    ctx.fillText(branding.appName || 'SAPADAI', 236, 212);

    ctx.fillStyle = '#ebba06';
    ctx.font = '700 28px Montserrat, system-ui, sans-serif';
    wrapCanvasText(
      ctx,
      branding.appTitle || 'Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan',
      88,
      305,
      980,
      38,
      2
    );

    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = '500 24px Montserrat, system-ui, sans-serif';
    wrapCanvasText(
      ctx,
      branding.previewDescription || DEFAULT_BRANDING.previewDescription,
      88,
      405,
      960,
      36,
      3
    );

    // Bottom domain footer
    ctx.fillStyle = 'rgba(255,255,255,0.68)';
    ctx.font = '600 20px Montserrat, system-ui, sans-serif';
    ctx.fillText('sapadai.duwd.web.id  ·  Wahdah Islamiyah', 88, 548);
  };

  if (branding.logoDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.beginPath();
        ctx.roundRect(88, 118, 120, 120, 24);
        ctx.fill();
        ctx.clip();
        ctx.drawImage(img, 96, 126, 104, 104);
        ctx.restore();
        resolve();
      };
      img.onerror = () => resolve();
      img.src = branding.logoDataUrl;
    });
  } else {
    // Draw geometric SD badge
    ctx.save();
    ctx.fillStyle = '#033d36';
    ctx.beginPath();
    ctx.roundRect(88, 118, 120, 120, 24);
    ctx.fill();
    ctx.strokeStyle = '#ebba06';
    ctx.lineWidth = 3;
    ctx.strokeRect(108, 138, 80, 80);
    ctx.fillStyle = '#ffffff';
    ctx.font = '800 40px Montserrat, system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText((branding.appShortName || 'SD').slice(0, 2).toUpperCase(), 148, 192);
    ctx.textAlign = 'left';
    ctx.restore();
  }

  drawTextContent();
  return canvas.toDataURL('image/png');
}

export function downloadDataUrlAsFile(dataUrl: string, filename: string): void {
  if (!dataUrl || typeof document === 'undefined') return;
  const a = document.createElement('a');
  a.href = dataUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
}

/* ============================================================================
   PERSISTENT LOGIN HISTORY (1-Click Re-Entry on Mobile / PWA)
   ============================================================================ */

export function loadLoginHistory(): LoginHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOGIN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function recordLoginHistory(entry: Omit<LoginHistoryEntry, 'lastLoginAt'>): LoginHistoryEntry[] {
  const prev = loadLoginHistory().filter((item) => item.userId !== entry.userId);
  const next: LoginHistoryEntry[] = [
    {
      ...entry,
      lastLoginAt: new Date().toISOString(),
    },
    ...prev,
  ].slice(0, 8);
  try {
    localStorage.setItem(LOGIN_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function removeLoginHistory(userId: string): LoginHistoryEntry[] {
  const next = loadLoginHistory().filter((item) => item.userId !== userId);
  try {
    localStorage.setItem(LOGIN_HISTORY_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

/* ============================================================================
   PWA AUTO-UPDATE CHECKER HELPER
   ============================================================================ */

export async function triggerPwaUpdateCheck(): Promise<{
  ok: boolean;
  updated: boolean;
  message: string;
}> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return {
      ok: false,
      updated: false,
      message: 'Browser ini tidak mendukung Service Worker PWA.',
    };
  }
  try {
    const reg = await navigator.serviceWorker.getRegistration();
    if (!reg) {
      return {
        ok: true,
        updated: false,
        message: 'Service Worker belum terdaftar (aplikasi akan otomatis mendaftar saat dibuka di HTTPS).',
      };
    }
    await reg.update();
    if (reg.waiting) {
      reg.waiting.postMessage({ type: 'SKIP_WAITING' });
      return {
        ok: true,
        updated: true,
        message: 'Versi terbaru ditemukan! Aplikasi akan memuat ulang otomatis.',
      };
    }
    return {
      ok: true,
      updated: false,
      message: 'Aplikasi sudah berada pada versi terbaru (PWA Auto-Update aktif).',
    };
  } catch {
    return {
      ok: false,
      updated: false,
      message: 'Gagal memeriksa pembaruan PWA. Pastikan perangkat terhubung ke internet.',
    };
  }
}
