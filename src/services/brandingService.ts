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
  logoDataUrl: './logo-official.png',
  faviconDataUrl: './favicon.png',
  syncFaviconWithLogo: true,
  ogImageDataUrl: '',
  ogImagePublicUrl: 'https://sapadai.duwd.web.id/og-preview.png',
  ogImageWidth: 1200,
  ogImageHeight: 630,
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
      logoDataUrl: parsed.logoDataUrl?.trim() ? parsed.logoDataUrl : DEFAULT_BRANDING.logoDataUrl,
      faviconDataUrl: parsed.faviconDataUrl?.trim()
        ? parsed.faviconDataUrl
        : DEFAULT_BRANDING.faviconDataUrl,
    };
  } catch {
    return { ...DEFAULT_BRANDING };
  }
}

export function saveBrandingLocal(next: Partial<AppBrandingSettings>): AppBrandingSettings {
  const prev = loadBranding();
  const resolvedLogo =
    next.logoDataUrl !== undefined && next.logoDataUrl.trim() !== ''
      ? next.logoDataUrl
      : prev.logoDataUrl || DEFAULT_BRANDING.logoDataUrl;
  const resolvedFavicon =
    next.faviconDataUrl !== undefined && next.faviconDataUrl.trim() !== ''
      ? next.faviconDataUrl
      : prev.faviconDataUrl || DEFAULT_BRANDING.faviconDataUrl;
  const merged: AppBrandingSettings = {
    ...prev,
    ...next,
    logoDataUrl: resolvedLogo,
    faviconDataUrl: resolvedFavicon,
    // Keep existing ogImageDataUrl if incoming lite branding omits it
    ogImageDataUrl:
      next.ogImageDataUrl !== undefined && next.ogImageDataUrl !== ''
        ? next.ogImageDataUrl
        : prev.ogImageDataUrl || '',
    updatedAt: next.updatedAt || new Date().toISOString(),
  };
  try {
    const slimForStorage: AppBrandingSettings = { ...merged, ogImageDataUrl: '' };
    localStorage.setItem(BRANDING_STORAGE_KEY, JSON.stringify(slimForStorage));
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
  const ogW = Math.round(branding.ogImageWidth || 1200);
  const ogH = Math.round(branding.ogImageHeight || 630);
  if (ogW > 0 && ogH > 0) {
    upsertMetaTag('property', 'og:image:width', String(ogW));
    upsertMetaTag('property', 'og:image:height', String(ogH));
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
      const iconHref = effectiveFavicon
        ? effectiveFavicon.startsWith('data:')
          ? effectiveFavicon
          : new URL(effectiveFavicon, window.location.href).href
        : new URL('./pwa-512x512.png', window.location.href).href;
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

export async function resizeImageFileWithMeta(
  file: File,
  maxWidth: number,
  maxHeight: number,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.9
): Promise<{ dataUrl: string; width: number; height: number }> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error('Format gambar tidak didukung.'));
      img.onload = () => {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        const scale = Math.min(maxWidth / natW, maxHeight / natH, 1);
        const w = Math.max(1, Math.round(natW * scale));
        const h = Math.max(1, Math.round(natH * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve({ dataUrl: String(reader.result || ''), width: natW, height: natH });
          return;
        }
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        resolve({ dataUrl: canvas.toDataURL(mimeType, quality), width: w, height: h });
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  });
}

export async function resizeImageFileToDataUrl(
  file: File,
  maxWidth: number,
  maxHeight: number,
  mimeType: 'image/png' | 'image/jpeg' = 'image/png',
  quality = 0.9
): Promise<string> {
  const res = await resizeImageFileWithMeta(file, maxWidth, maxHeight, mimeType, quality);
  return res.dataUrl;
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
 * Generates a customizable WhatsApp / Open Graph preview banner PNG Data URL
 * using configured dimensions (ogImageWidth x ogImageHeight) while strictly
 * preserving the natural aspect ratio of any uploaded logo (anti-gepeng).
 */
export async function generateOgPreviewDataUrl(branding: AppBrandingSettings): Promise<string> {
  const W = Math.max(400, Math.min(2400, Math.round(branding.ogImageWidth || 1200)));
  const H = Math.max(300, Math.min(2400, Math.round(branding.ogImageHeight || 630)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  // Responsive typography & layout unit relative to canvas dimensions
  const u = Math.min(W / 1200, H / 630);
  const padX = Math.round(Math.max(36, W * 0.072));
  const padY = Math.round(Math.max(36, H * 0.085));
  const frameInset = Math.round(Math.max(18, Math.min(W, H) * 0.045));

  // Rich emerald-teal background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, '#014f45');
  bg.addColorStop(0.55, '#016a5c');
  bg.addColorStop(1, '#086575');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle geometric decorative diamonds (Syar'i ornament, right side)
  ctx.save();
  ctx.strokeStyle = 'rgba(235, 186, 6, 0.16)';
  ctx.lineWidth = Math.max(2, Math.round(3 * u));
  const ornSize = Math.round(Math.min(W, H) * 0.52);
  ctx.translate(W - Math.round(ornSize * 0.48), Math.round(H * 0.5));
  ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
  ctx.rotate(Math.PI / 4);
  ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
  ctx.restore();

  // Inner card border frame
  ctx.strokeStyle = 'rgba(235, 186, 6, 0.35)';
  ctx.lineWidth = Math.max(1.5, 2 * u);
  ctx.strokeRect(frameInset, frameInset, W - frameInset * 2, H - frameInset * 2);

  // Top gold accent bar
  const barY = Math.round(padY + 12 * u);
  ctx.fillStyle = '#ebba06';
  ctx.fillRect(padX, barY, Math.round(92 * u), Math.max(4, Math.round(6 * u)));

  const headerTopY = Math.round(barY + 26 * u);
  const isCompactStack = W / H < 1.15;

  // Draw logo strictly preserving natural aspect ratio (anti-gepeng)
  let logoRightX = padX;
  let logoBottomY = headerTopY;

  if (branding.logoDataUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;

        // Generous max bounding box that accommodates square, landscape, and portrait logos without stretching
        const maxLogoH = Math.round(Math.max(64, Math.min(120 * u, H * 0.22)));
        const maxLogoW = Math.round(
          Math.min(isCompactStack ? W - padX * 2 - 24 : W * 0.34, maxLogoH * 2.6)
        );
        const scale = Math.min(maxLogoW / natW, maxLogoH / natH);
        const drawW = Math.max(1, Math.round(natW * scale));
        const drawH = Math.max(1, Math.round(natH * scale));

        const boxPad = Math.max(8, Math.round(12 * u));
        const boxW = drawW + boxPad * 2;
        const boxH = drawH + boxPad * 2;
        const radius = Math.max(12, Math.round(20 * u));

        ctx.save();
        ctx.fillStyle = 'rgba(255,255,255,0.96)';
        ctx.beginPath();
        ctx.roundRect(padX, headerTopY, boxW, boxH, radius);
        ctx.fill();
        // Draw logo at exact proportional drawW x drawH (zero distortion)
        ctx.drawImage(img, padX + boxPad, headerTopY + boxPad, drawW, drawH);
        ctx.restore();

        logoRightX = padX + boxW + Math.round(24 * u);
        logoBottomY = headerTopY + boxH;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = branding.logoDataUrl;
    });
  } else {
    // Draw geometric SD badge (strict 1:1 square)
    const badgeSize = Math.round(Math.max(72, Math.min(120 * u, H * 0.22)));
    const radius = Math.max(12, Math.round(22 * u));
    ctx.save();
    ctx.fillStyle = '#033d36';
    ctx.beginPath();
    ctx.roundRect(padX, headerTopY, badgeSize, badgeSize, radius);
    ctx.fill();
    ctx.strokeStyle = '#ebba06';
    ctx.lineWidth = Math.max(2, Math.round(3 * u));
    const innerInset = Math.round(badgeSize * 0.17);
    ctx.strokeRect(
      padX + innerInset,
      headerTopY + innerInset,
      badgeSize - innerInset * 2,
      badgeSize - innerInset * 2
    );
    ctx.fillStyle = '#ffffff';
    ctx.font = `800 ${Math.round(badgeSize * 0.34)}px Montserrat, system-ui, sans-serif`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(
      (branding.appShortName || 'SD').slice(0, 2).toUpperCase(),
      padX + badgeSize / 2,
      headerTopY + badgeSize / 2 + 2
    );
    ctx.textAlign = 'left';
    ctx.textBaseline = 'alphabetic';
    ctx.restore();

    logoRightX = padX + badgeSize + Math.round(24 * u);
    logoBottomY = headerTopY + badgeSize;
  }

  // Brand title & subtitle next to logo (or stacked cleanly for square/narrow banners)
  const textX = isCompactStack ? padX : logoRightX;
  const subFont = Math.max(13, Math.round(22 * u));
  const nameFont = Math.max(28, Math.round(62 * u));
  const titleFont = Math.max(16, Math.round(27 * u));
  const descFont = Math.max(14, Math.round(23 * u));
  const footerFont = Math.max(12, Math.round(19 * u));

  const subY = isCompactStack ? logoBottomY + Math.round(36 * u) : headerTopY + Math.round(34 * u);
  const nameY = subY + Math.round(nameFont * 1.08);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = `700 ${subFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText((branding.appSubtitle || 'LAYANAN DAI UTUSAN').toUpperCase(), textX, subY);

  ctx.fillStyle = '#ffffff';
  ctx.font = `800 ${nameFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText(branding.appName || 'SAPADAI', textX, nameY);

  const contentMaxW = W - padX * 2;
  const titleY = Math.max(logoBottomY, nameY) + Math.round(52 * u);

  ctx.fillStyle = '#ebba06';
  ctx.font = `700 ${titleFont}px Montserrat, system-ui, sans-serif`;
  wrapCanvasText(
    ctx,
    branding.appTitle || 'Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan',
    padX,
    titleY,
    contentMaxW,
    Math.round(titleFont * 1.38),
    2
  );

  const descY = titleY + Math.round(titleFont * 1.38 * 2 + 18 * u);
  const footerY = H - Math.round(Math.max(frameInset + 22, padY * 0.85));

  if (descY + descFont < footerY - 12) {
    ctx.fillStyle = 'rgba(255,255,255,0.88)';
    ctx.font = `500 ${descFont}px Montserrat, system-ui, sans-serif`;
    const availableDescLines = Math.max(
      1,
      Math.min(3, Math.floor((footerY - descY - 14) / Math.round(descFont * 1.48)))
    );
    wrapCanvasText(
      ctx,
      branding.previewDescription || DEFAULT_BRANDING.previewDescription,
      padX,
      descY,
      contentMaxW,
      Math.round(descFont * 1.48),
      availableDescLines
    );
  }

  // Bottom domain footer
  ctx.fillStyle = 'rgba(255,255,255,0.68)';
  ctx.font = `600 ${footerFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText('sapadai.duwd.web.id  ·  Wahdah Islamiyah', padX, footerY);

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
