import type { AppBrandingSettings, LoginHistoryEntry, WaLinkPreviewConfig } from '../types/sapadai';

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
  ogImagePublicUrl: 'https://sapadai.web.id/og-preview.png',
  ogImageWidth: 1200,
  ogImageHeight: 630,
  themeColor: '#016a5c',
  updatedAt: '',
};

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
    // Hanya timpa apple-touch-icon (180x180) jika admin mengunggah gambar kustom baru;
    // untuk aset bawaan tetap gunakan ./apple-touch-icon.png agar rasio 1:1 iOS terjaga.
    if (effectiveFavicon.startsWith('data:')) {
      upsertLinkTag('apple-touch-icon', effectiveFavicon);
    }
  }
  // Penting: Jangan menimpa <link rel="manifest"> dengan blob: URL agar Chrome/Edge/Android
  // tetap membaca manifest.webmanifest statis (ikon 192x192, 512x512, maskable) dan memicu native PWA install.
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

export interface OgBannerThemeOption {
  id: string;
  name: string;
  subtitle: string;
  isLight?: boolean;
  swatches: [string, string, string];
  bgStops: [string, string, string];
  accent: string;
  secondaryAccent: string;
  textPrimary: string;
  textSecondary: string;
  textMuted: string;
  logoBoxBg: string;
  logoBoxBorder: string;
  ornamentStyle: 'diamond' | 'aurora' | 'waves' | 'dots' | 'editorial' | 'ribbons' | 'grid' | 'corners';
}

export const OG_BANNER_THEMES: OgBannerThemeOption[] = [
  {
    id: 'sync_active_theme',
    name: 'Ikuti Tema Aktif',
    subtitle: 'Menyesuaikan warna tema aplikasi yang aktif',
    swatches: ['#016a5c', '#1ba7b8', '#ebba06'],
    bgStops: ['#014d43', '#016a5c', '#086575'],
    accent: '#ebba06',
    secondaryAccent: '#1ba7b8',
    textPrimary: '#ffffff',
    textSecondary: 'rgba(255,255,255,0.88)',
    textMuted: 'rgba(255,255,255,0.72)',
    logoBoxBg: 'rgba(255,255,255,0.96)',
    logoBoxBorder: 'rgba(255,255,255,0.35)',
    ornamentStyle: 'aurora',
  },
  {
    id: 'wahdah_emerald',
    name: 'Zamrud Klasik',
    subtitle: 'Hijau zamrud elegan & bingkai emas',
    swatches: ['#014f45', '#016a5c', '#ebba06'],
    bgStops: ['#014f45', '#016a5c', '#086575'],
    accent: '#ebba06',
    secondaryAccent: '#1ba7b8',
    textPrimary: '#ffffff',
    textSecondary: 'rgba(255,255,255,0.88)',
    textMuted: 'rgba(255,255,255,0.70)',
    logoBoxBg: 'rgba(255,255,255,0.96)',
    logoBoxBorder: 'rgba(235,186,6,0.45)',
    ornamentStyle: 'diamond',
  },
  {
    id: 'royal_sapphire',
    name: 'Samudra Safir',
    subtitle: 'Biru laut modern dengan pita kaca',
    swatches: ['#0c2d57', '#0369a1', '#38bdf8'],
    bgStops: ['#09203f', '#0c4a6e', '#0369a1'],
    accent: '#38bdf8',
    secondaryAccent: '#fbbf24',
    textPrimary: '#ffffff',
    textSecondary: 'rgba(240,249,255,0.90)',
    textMuted: 'rgba(186,230,253,0.78)',
    logoBoxBg: 'rgba(255,255,255,0.97)',
    logoBoxBorder: 'rgba(56,189,248,0.45)',
    ornamentStyle: 'ribbons',
  },
  {
    id: 'midnight_aurora',
    name: 'Aurora Malam',
    subtitle: 'Indigo gelap & pendar aurora modern',
    swatches: ['#111827', '#312e81', '#10b981'],
    bgStops: ['#0f172a', '#1e1b4b', '#134e4a'],
    accent: '#34d399',
    secondaryAccent: '#818cf8',
    textPrimary: '#f8fafc',
    textSecondary: 'rgba(226,232,240,0.88)',
    textMuted: 'rgba(148,163,184,0.86)',
    logoBoxBg: 'rgba(255,255,255,0.96)',
    logoBoxBorder: 'rgba(52,211,153,0.45)',
    ornamentStyle: 'aurora',
  },
  {
    id: 'warm_editorial',
    name: 'Pasir Editorial',
    subtitle: 'Tampilan terang hangat & tipografi tegas',
    isLight: true,
    swatches: ['#faf6ee', '#0f5132', '#c27803'],
    bgStops: ['#fdfbf7', '#f7f1e3', '#efe4cf'],
    accent: '#b45309',
    secondaryAccent: '#0f5132',
    textPrimary: '#14332a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    logoBoxBg: '#ffffff',
    logoBoxBorder: 'rgba(180,83,9,0.25)',
    ornamentStyle: 'editorial',
  },
  {
    id: 'minimal_ivory',
    name: 'Putih Minimalis',
    subtitle: 'Kartu bersih ala portal modern',
    isLight: true,
    swatches: ['#ffffff', '#0284c7', '#0f172a'],
    bgStops: ['#ffffff', '#f8fafc', '#eef6ff'],
    accent: '#0284c7',
    secondaryAccent: '#0f766e',
    textPrimary: '#0f172a',
    textSecondary: '#334155',
    textMuted: '#64748b',
    logoBoxBg: '#ffffff',
    logoBoxBorder: 'rgba(2,132,199,0.22)',
    ornamentStyle: 'dots',
  },
  {
    id: 'crimson_gold',
    name: 'Marun Eksekutif',
    subtitle: 'Merah marun hangat & sudut emas',
    swatches: ['#4c0519', '#881337', '#f59e0b'],
    bgStops: ['#3b0716', '#6b102c', '#9f1239'],
    accent: '#fbbf24',
    secondaryAccent: '#fda4af',
    textPrimary: '#ffffff',
    textSecondary: 'rgba(255,241,242,0.90)',
    textMuted: 'rgba(254,205,211,0.76)',
    logoBoxBg: 'rgba(255,255,255,0.97)',
    logoBoxBorder: 'rgba(251,191,36,0.50)',
    ornamentStyle: 'corners',
  },
  {
    id: 'deep_obsidian',
    name: 'Obsidian Karbon',
    subtitle: 'Gelap profesional dengan grid halus',
    swatches: ['#09090b', '#18181b', '#f59e0b'],
    bgStops: ['#09090b', '#18181b', '#27272a'],
    accent: '#f59e0b',
    secondaryAccent: '#10b981',
    textPrimary: '#fafafa',
    textSecondary: 'rgba(228,228,231,0.88)',
    textMuted: 'rgba(161,161,170,0.82)',
    logoBoxBg: 'rgba(255,255,255,0.97)',
    logoBoxBorder: 'rgba(245,158,11,0.45)',
    ornamentStyle: 'grid',
  },
  {
    id: 'teal_wave',
    name: 'Gelombang Toska',
    subtitle: 'Lengkung ombak segar & cerah',
    swatches: ['#0f766e', '#0891b2', '#fde047'],
    bgStops: ['#115e59', '#0f766e', '#0284c7'],
    accent: '#fde047',
    secondaryAccent: '#5eead4',
    textPrimary: '#ffffff',
    textSecondary: 'rgba(240,253,250,0.92)',
    textMuted: 'rgba(204,251,241,0.78)',
    logoBoxBg: 'rgba(255,255,255,0.97)',
    logoBoxBorder: 'rgba(94,234,212,0.45)',
    ornamentStyle: 'waves',
  },
];

function resolveOgTheme(themeId?: string): OgBannerThemeOption {
  const chosen = OG_BANNER_THEMES.find((t) => t.id === themeId) || OG_BANNER_THEMES[0];
  if (chosen.id !== 'sync_active_theme' || typeof window === 'undefined') {
    return chosen;
  }
  try {
    const cs = window.getComputedStyle(document.documentElement);
    const sidebarBg = cs.getPropertyValue('--bg-sidebar').trim() || '#014d43';
    const primary = cs.getPropertyValue('--accent-primary').trim() || '#016a5c';
    const secondary = cs.getPropertyValue('--accent-secondary').trim() || '#086575';
    const gold = cs.getPropertyValue('--accent-gold').trim() || '#ebba06';
    return {
      ...chosen,
      bgStops: [sidebarBg, primary, secondary],
      accent: gold,
      secondaryAccent: secondary,
      swatches: [sidebarBg, primary, gold],
    };
  } catch {
    return chosen;
  }
}

/**
 * Generates a customizable WhatsApp / Open Graph preview banner PNG Data URL
 * using configured dimensions (ogImageWidth x ogImageHeight) and selected visual theme
 * while strictly preserving the natural aspect ratio of any uploaded logo (anti-gepeng).
 */
export async function generateOgPreviewDataUrl(branding: AppBrandingSettings): Promise<string> {
  const W = Math.max(400, Math.min(2400, Math.round(branding.ogImageWidth || 1200)));
  const H = Math.max(300, Math.min(2400, Math.round(branding.ogImageHeight || 630)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = resolveOgTheme(branding.ogThemeId || 'wahdah_emerald');

  // Responsive typography & layout unit relative to canvas dimensions
  const u = Math.min(W / 1200, H / 630);
  const padX = Math.round(Math.max(36, W * 0.072));
  const padY = Math.round(Math.max(36, H * 0.085));
  const frameInset = Math.round(Math.max(18, Math.min(W, H) * 0.042));

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, theme.bgStops[0]);
  bg.addColorStop(0.55, theme.bgStops[1]);
  bg.addColorStop(1, theme.bgStops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Theme-specific decorative backdrop ornaments
  ctx.save();
  if (theme.ornamentStyle === 'diamond') {
    ctx.strokeStyle = 'rgba(235, 186, 6, 0.18)';
    ctx.lineWidth = Math.max(2, Math.round(3 * u));
    const ornSize = Math.round(Math.min(W, H) * 0.52);
    ctx.translate(W - Math.round(ornSize * 0.45), Math.round(H * 0.5));
    ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
  } else if (theme.ornamentStyle === 'aurora') {
    const g1 = ctx.createRadialGradient(W * 0.86, H * 0.22, 10, W * 0.86, H * 0.22, Math.max(W, H) * 0.48);
    g1.addColorStop(0, `${theme.secondaryAccent}55`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);

    const g2 = ctx.createRadialGradient(W * 0.14, H * 0.92, 10, W * 0.14, H * 0.92, Math.max(W, H) * 0.42);
    g2.addColorStop(0, `${theme.accent}33`);
    g2.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g2;
    ctx.fillRect(0, 0, W, H);
  } else if (theme.ornamentStyle === 'ribbons') {
    ctx.fillStyle = 'rgba(255,255,255,0.06)';
    ctx.beginPath();
    ctx.moveTo(W * 0.62, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H);
    ctx.lineTo(W * 0.46, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(56,189,248,0.12)';
    ctx.beginPath();
    ctx.moveTo(W * 0.78, 0);
    ctx.lineTo(W, 0);
    ctx.lineTo(W, H);
    ctx.lineTo(W * 0.64, H);
    ctx.closePath();
    ctx.fill();
  } else if (theme.ornamentStyle === 'waves') {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78);
    ctx.bezierCurveTo(W * 0.28, H * 0.62, W * 0.65, H * 0.96, W, H * 0.68);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = 'rgba(94,234,212,0.12)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.88);
    ctx.bezierCurveTo(W * 0.35, H * 0.74, W * 0.72, H * 1.02, W, H * 0.8);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  } else if (theme.ornamentStyle === 'dots') {
    ctx.fillStyle = 'rgba(2, 132, 199, 0.11)';
    const step = Math.max(20, Math.round(32 * u));
    for (let dx = Math.round(W * 0.58); dx < W - 24; dx += step) {
      for (let dy = 28; dy < H - 28; dy += step) {
        ctx.beginPath();
        ctx.arc(dx, dy, Math.max(1.5, 2.4 * u), 0, Math.PI * 2);
        ctx.fill();
      }
    }
    // Crisp top accent ribbon
    const rib = ctx.createLinearGradient(0, 0, W, 0);
    rib.addColorStop(0, theme.accent);
    rib.addColorStop(1, theme.secondaryAccent);
    ctx.fillStyle = rib;
    ctx.fillRect(0, 0, W, Math.max(8, Math.round(12 * u)));
  } else if (theme.ornamentStyle === 'editorial') {
    // Editorial double border & subtle warm circle
    ctx.fillStyle = 'rgba(180, 83, 9, 0.06)';
    ctx.beginPath();
    ctx.arc(W * 0.88, H * 0.28, Math.min(W, H) * 0.34, 0, Math.PI * 2);
    ctx.fill();
    ctx.strokeStyle = 'rgba(15, 81, 50, 0.18)';
    ctx.lineWidth = Math.max(1.5, 2 * u);
    ctx.strokeRect(frameInset + 6, frameInset + 6, W - (frameInset + 6) * 2, H - (frameInset + 6) * 2);
  } else if (theme.ornamentStyle === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const step = Math.max(28, Math.round(48 * u));
    for (let x = 0; x <= W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
    const glow = ctx.createRadialGradient(W * 0.85, H * 0.25, 10, W * 0.85, H * 0.25, Math.max(W, H) * 0.42);
    glow.addColorStop(0, 'rgba(245,158,11,0.22)');
    glow.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, W, H);
  } else if (theme.ornamentStyle === 'corners') {
    const cLen = Math.round(Math.min(W, H) * 0.12);
    ctx.strokeStyle = 'rgba(251,191,36,0.55)';
    ctx.lineWidth = Math.max(3, Math.round(4 * u));
    // 4 corner brackets
    const corners: Array<[number, number, number, number]> = [
      [frameInset, frameInset, 1, 1],
      [W - frameInset, frameInset, -1, 1],
      [frameInset, H - frameInset, 1, -1],
      [W - frameInset, H - frameInset, -1, -1],
    ];
    corners.forEach(([cx, cy, sx, sy]) => {
      ctx.beginPath();
      ctx.moveTo(cx, cy + sy * cLen);
      ctx.lineTo(cx, cy);
      ctx.lineTo(cx + sx * cLen, cy);
      ctx.stroke();
    });
  }
  ctx.restore();

  // Outer subtle border frame
  ctx.save();
  ctx.strokeStyle = theme.isLight ? 'rgba(15,23,42,0.12)' : `${theme.accent}44`;
  ctx.lineWidth = Math.max(1.5, 2 * u);
  ctx.strokeRect(frameInset, frameInset, W - frameInset * 2, H - frameInset * 2);
  ctx.restore();

  // Top accent bar (split two-tone for modern richness)
  const barY = Math.round(padY + 10 * u);
  const barH = Math.max(4, Math.round(6 * u));
  ctx.fillStyle = theme.accent;
  ctx.fillRect(padX, barY, Math.round(76 * u), barH);
  ctx.fillStyle = theme.secondaryAccent;
  ctx.fillRect(padX + Math.round(82 * u), barY, Math.round(28 * u), barH);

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
        if (theme.isLight) {
          ctx.shadowColor = 'rgba(15, 23, 42, 0.12)';
          ctx.shadowBlur = Math.round(18 * u);
          ctx.shadowOffsetY = Math.round(6 * u);
        }
        ctx.fillStyle = theme.logoBoxBg;
        ctx.beginPath();
        ctx.roundRect(padX, headerTopY, boxW, boxH, radius);
        ctx.fill();
        ctx.shadowColor = 'transparent';
        ctx.strokeStyle = theme.logoBoxBorder;
        ctx.lineWidth = Math.max(1.5, 2 * u);
        ctx.stroke();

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
    const badgeSize = Math.round(Math.max(72, Math.min(120 * u, H * 0.22)));
    const radius = Math.max(12, Math.round(22 * u));
    ctx.save();
    ctx.fillStyle = theme.isLight ? theme.secondaryAccent : 'rgba(0,0,0,0.28)';
    ctx.beginPath();
    ctx.roundRect(padX, headerTopY, badgeSize, badgeSize, radius);
    ctx.fill();
    ctx.strokeStyle = theme.accent;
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

  ctx.fillStyle = theme.textMuted;
  ctx.font = `700 ${subFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText((branding.appSubtitle || 'LAYANAN DAI UTUSAN').toUpperCase(), textX, subY);

  ctx.fillStyle = theme.textPrimary;
  ctx.font = `800 ${nameFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText(branding.appName || 'SAPADAI', textX, nameY);

  const contentMaxW = W - padX * 2;
  const titleY = Math.max(logoBottomY, nameY) + Math.round(52 * u);

  ctx.fillStyle = theme.accent;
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
    ctx.fillStyle = theme.textSecondary;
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

  // Bottom domain footer + subtle accent dot
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(padX + Math.round(5 * u), footerY - Math.round(6 * u), Math.max(3, Math.round(4.5 * u)), 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.textMuted;
  ctx.font = `600 ${footerFont}px Montserrat, system-ui, sans-serif`;
  ctx.fillText('sapadai.web.id  ·  Wahdah Islamiyah', padX + Math.round(18 * u), footerY);

  return canvas.toDataURL('image/png');
}

export function resolveLinkPreviewTheme(lp: Partial<WaLinkPreviewConfig>): OgBannerThemeOption {
  if (lp.themeId === 'custom_palette') {
    const bgStart = lp.customBgStart || '#014f45';
    const bgEnd = lp.customBgEnd || '#086575';
    const accent = lp.customAccentColor || '#ebba06';
    return {
      id: 'custom_palette',
      name: 'Warna Kustom',
      subtitle: 'Palet warna pilihan Superadmin',
      isLight: false,
      swatches: [bgStart, bgEnd, accent],
      bgStops: [bgStart, bgEnd, bgEnd],
      accent,
      secondaryAccent: accent,
      textPrimary: '#ffffff',
      textSecondary: 'rgba(255,255,255,0.90)',
      textMuted: 'rgba(255,255,255,0.74)',
      logoBoxBg: 'rgba(255,255,255,0.96)',
      logoBoxBorder: `${accent}66`,
      ornamentStyle: 'aurora',
    };
  }
  return resolveOgTheme(lp.themeId || 'wahdah_emerald');
}

/**
 * Generates a customizable Link Preview Banner PNG Data URL driven by WaLinkPreviewConfig
 * (frame size, corner style, visual theme/custom colors, badge, title, subtitle, description, CTA, footer, logo).
 */
export async function generateLinkPreviewBannerDataUrl(
  lp: WaLinkPreviewConfig,
  logoUrl = './logo-official.png'
): Promise<string> {
  const W = Math.max(400, Math.min(2400, Math.round(lp.frameWidth || 1200)));
  const H = Math.max(300, Math.min(2400, Math.round(lp.frameHeight || 630)));

  const canvas = document.createElement('canvas');
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  const theme = resolveLinkPreviewTheme(lp);
  const u = Math.min(W / 1200, H / 630);
  const padX = Math.round(Math.max(34, W * 0.068));
  const padY = Math.round(Math.max(30, H * 0.075));
  const frameInset = Math.round(Math.max(14, Math.min(W, H) * 0.038));
  const cornerR =
    lp.cornerStyle === 'sharp'
      ? Math.round(6 * u)
      : lp.cornerStyle === 'pill_soft'
        ? Math.round(28 * u)
        : Math.round(16 * u);

  // Background gradient
  const bg = ctx.createLinearGradient(0, 0, W, H);
  bg.addColorStop(0, theme.bgStops[0]);
  bg.addColorStop(0.55, theme.bgStops[1]);
  bg.addColorStop(1, theme.bgStops[2]);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);

  // Subtle decorative geometry matching theme
  ctx.save();
  if (theme.ornamentStyle === 'diamond') {
    ctx.strokeStyle = `${theme.accent}2e`;
    ctx.lineWidth = Math.max(2, Math.round(3 * u));
    const ornSize = Math.round(Math.min(W, H) * 0.52);
    ctx.translate(W - Math.round(ornSize * 0.42), Math.round(H * 0.5));
    ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
    ctx.rotate(Math.PI / 4);
    ctx.strokeRect(-ornSize / 2, -ornSize / 2, ornSize, ornSize);
  } else if (theme.ornamentStyle === 'waves') {
    ctx.fillStyle = 'rgba(255,255,255,0.08)';
    ctx.beginPath();
    ctx.moveTo(0, H * 0.78);
    ctx.bezierCurveTo(W * 0.3, H * 0.62, W * 0.65, H * 0.96, W, H * 0.68);
    ctx.lineTo(W, H);
    ctx.lineTo(0, H);
    ctx.closePath();
    ctx.fill();
  } else if (theme.ornamentStyle === 'grid') {
    ctx.strokeStyle = 'rgba(255,255,255,0.05)';
    ctx.lineWidth = 1;
    const step = Math.max(28, Math.round(48 * u));
    for (let x = 0; x <= W; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y <= H; y += step) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }
  } else {
    const g1 = ctx.createRadialGradient(W * 0.86, H * 0.2, 10, W * 0.86, H * 0.2, Math.max(W, H) * 0.48);
    g1.addColorStop(0, `${theme.secondaryAccent}44`);
    g1.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = g1;
    ctx.fillRect(0, 0, W, H);
  }
  ctx.restore();

  // Inner subtle hairline frame
  ctx.save();
  ctx.strokeStyle = theme.isLight ? 'rgba(15,23,42,0.12)' : `${theme.accent}44`;
  ctx.lineWidth = Math.max(1.5, 2 * u);
  ctx.beginPath();
  ctx.roundRect(frameInset, frameInset, W - frameInset * 2, H - frameInset * 2, cornerR);
  ctx.stroke();
  ctx.restore();

  // Top accent bar
  const barY = Math.round(padY + 6 * u);
  const barH = Math.max(4, Math.round(6 * u));
  ctx.fillStyle = theme.accent;
  ctx.fillRect(padX, barY, Math.round(72 * u), barH);
  ctx.fillStyle = theme.secondaryAccent;
  ctx.fillRect(padX + Math.round(78 * u), barY, Math.round(24 * u), barH);

  let cursorY = Math.round(barY + 26 * u);
  const isCompactStack = W / H < 1.15;
  let textLeftX = padX;
  let logoBottomY = cursorY;

  if (lp.showLogo && logoUrl) {
    await new Promise<void>((resolve) => {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      img.onload = () => {
        const natW = img.naturalWidth || img.width || 1;
        const natH = img.naturalHeight || img.height || 1;
        const maxLogoH = Math.round(Math.max(54, Math.min(108 * u, H * 0.21)));
        const maxLogoW = Math.round(Math.min(W * 0.3, maxLogoH * 2.4));
        const scale = Math.min(maxLogoW / natW, maxLogoH / natH);
        const drawW = Math.max(1, Math.round(natW * scale));
        const drawH = Math.max(1, Math.round(natH * scale));
        const boxPad = Math.max(8, Math.round(11 * u));
        const boxW = drawW + boxPad * 2;
        const boxH = drawH + boxPad * 2;
        const boxR = Math.max(10, Math.round(cornerR * 0.9));

        ctx.save();
        ctx.fillStyle = theme.logoBoxBg;
        ctx.beginPath();
        ctx.roundRect(padX, cursorY, boxW, boxH, boxR);
        ctx.fill();
        ctx.strokeStyle = theme.logoBoxBorder;
        ctx.lineWidth = Math.max(1.5, 2 * u);
        ctx.stroke();
        ctx.drawImage(img, padX + boxPad, cursorY + boxPad, drawW, drawH);
        ctx.restore();

        if (!isCompactStack) {
          textLeftX = padX + boxW + Math.round(24 * u);
        }
        logoBottomY = cursorY + boxH;
        resolve();
      };
      img.onerror = () => resolve();
      img.src = logoUrl;
    });
  }

  const badgeFont = Math.max(12, Math.round(19 * u));
  const titleFont = Math.max(22, Math.round(42 * u));
  const subFont = Math.max(14, Math.round(23 * u));
  const descFont = Math.max(13, Math.round(21 * u));
  const footerFont = Math.max(12, Math.round(18 * u));

  let headerTextY = isCompactStack && lp.showLogo ? logoBottomY + Math.round(30 * u) : cursorY + Math.round(28 * u);
  if (lp.showBadge && lp.badgeText.trim()) {
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${badgeFont}px Montserrat, system-ui, sans-serif`;
    ctx.fillText(lp.badgeText.trim().toUpperCase(), textLeftX, headerTextY);
    headerTextY += Math.round(titleFont * 1.15);
  } else {
    headerTextY += Math.round(titleFont * 0.55);
  }

  const headerMaxW = W - textLeftX - padX;
  ctx.fillStyle = theme.textPrimary;
  ctx.font = `800 ${titleFont}px Montserrat, system-ui, sans-serif`;
  wrapCanvasText(
    ctx,
    lp.title.trim() || 'SAPADAI — Layanan Dai Utusan',
    textLeftX,
    headerTextY,
    headerMaxW,
    Math.round(titleFont * 1.24),
    2
  );

  const footerY = H - Math.round(Math.max(frameInset + 22, padY * 0.8));
  let bodyY = Math.max(logoBottomY, headerTextY + Math.round(titleFont * 1.35)) + Math.round(30 * u);
  const fullMaxW = W - padX * 2;

  if (lp.showSubtitle && lp.subtitle.trim() && bodyY + subFont < footerY - 40 * u) {
    ctx.fillStyle = theme.accent;
    ctx.font = `700 ${subFont}px Montserrat, system-ui, sans-serif`;
    wrapCanvasText(ctx, lp.subtitle.trim(), padX, bodyY, fullMaxW, Math.round(subFont * 1.35), 1);
    bodyY += Math.round(subFont * 1.7);
  }

  if (lp.showDescription && lp.description.trim() && bodyY + descFont < footerY - (lp.showCta ? 58 * u : 24 * u)) {
    ctx.fillStyle = theme.textSecondary;
    ctx.font = `500 ${descFont}px Montserrat, system-ui, sans-serif`;
    const maxDescH = footerY - bodyY - (lp.showCta ? 56 * u : 22 * u);
    const linesAvail = Math.max(1, Math.min(3, Math.floor(maxDescH / Math.round(descFont * 1.44))));
    wrapCanvasText(ctx, lp.description.trim(), padX, bodyY, fullMaxW, Math.round(descFont * 1.44), linesAvail);
  }

  // Footer row: domain on left, CTA pill button on right
  if (lp.showFooter && lp.footerText.trim()) {
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.arc(padX + Math.round(5 * u), footerY - Math.round(6 * u), Math.max(3, Math.round(4.5 * u)), 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = theme.textMuted;
    ctx.font = `600 ${footerFont}px Montserrat, system-ui, sans-serif`;
    ctx.fillText(lp.footerText.trim(), padX + Math.round(18 * u), footerY);
  }

  if (lp.showCta && lp.ctaText.trim()) {
    const ctaLabel = `${lp.ctaText.trim()}  →`;
    ctx.font = `700 ${Math.max(12, Math.round(18 * u))}px Montserrat, system-ui, sans-serif`;
    const tw = ctx.measureText(ctaLabel).width;
    const btnPadX = Math.round(22 * u);
    const btnH = Math.max(34, Math.round(44 * u));
    const btnW = Math.round(tw + btnPadX * 2);
    const btnX = W - padX - btnW;
    const btnY = footerY - Math.round(btnH * 0.72);
    const btnR = lp.cornerStyle === 'sharp' ? 6 : Math.round(btnH / 2);

    ctx.save();
    ctx.fillStyle = theme.accent;
    ctx.beginPath();
    ctx.roundRect(btnX, btnY, btnW, btnH, btnR);
    ctx.fill();
    ctx.fillStyle = theme.isLight ? '#ffffff' : '#0f172a';
    ctx.textBaseline = 'middle';
    ctx.fillText(ctaLabel, btnX + btnPadX, btnY + btnH / 2 + 1);
    ctx.restore();
  }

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

const BLOCKED_QUICK_LOGIN_ID = 'SDI140420260100';

function isBlockedQuickLoginEntry(entry: Partial<LoginHistoryEntry> | null | undefined): boolean {
  if (!entry) return true;
  const uid = String(entry.userId || '').trim().toUpperCase();
  const role = String(entry.role || '').trim().toLowerCase();
  return !uid || role === 'super_admin' || uid === BLOCKED_QUICK_LOGIN_ID;
}

export function loadLoginHistory(): LoginHistoryEntry[] {
  try {
    const raw = localStorage.getItem(LOGIN_HISTORY_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    const filtered = (parsed as LoginHistoryEntry[]).filter((item) => !isBlockedQuickLoginEntry(item));
    // Auto-purge leaked Super Admin entries from devices immediately
    if (filtered.length !== parsed.length) {
      try {
        localStorage.setItem(LOGIN_HISTORY_STORAGE_KEY, JSON.stringify(filtered));
      } catch {
        // ignore storage errors
      }
    }
    return filtered;
  } catch {
    return [];
  }
}

export function recordLoginHistory(entry: Omit<LoginHistoryEntry, 'lastLoginAt'>): LoginHistoryEntry[] {
  // Akun Super Admin TIDAK PERNAH disimpan di riwayat masuk 1-klik perangkat
  if (isBlockedQuickLoginEntry(entry)) {
    return loadLoginHistory();
  }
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
