import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  CloudUpload,
  Download,
  ExternalLink,
  Image as ImageIcon,
  Link2,
  Loader2,
  Mail,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Sliders,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import {
  downloadDataUrlAsFile,
  generateLinkPreviewBannerDataUrl,
  loadBranding,
  OG_BANNER_THEMES,
  resolveLinkPreviewTheme,
} from '../../services/brandingService';
import type {
  WaLinkPreviewConfig,
  WaLinkPreviewCornerStyle,
  WaLinkPreviewFrameSize,
  WaLinkPreviewRenderMode,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
} from '../../types/sapadai';
import { DEFAULT_LINK_PREVIEW_CONFIG } from './waNotifDefaults';

interface WaLinkPreviewStudioTabProps {
  config: WaNotifAutomationConfig;
  savingConfig: boolean;
  groups: WaLiveGroupItem[];
  loadingGroups: boolean;
  actor: { actorId: string; actorName: string; actorRole: string };
  onChangeConfig: (next: WaNotifAutomationConfig) => void;
  onSaveConfig: (next?: WaNotifAutomationConfig) => Promise<boolean>;
  onRefreshGroups: () => void;
  onToast: (msg: string) => void;
}

const FRAME_PRESETS: Array<{
  id: WaLinkPreviewFrameSize;
  label: string;
  sub: string;
  w: number;
  h: number;
}> = [
  { id: 'compact', label: 'Compact', sub: '1200×400', w: 1200, h: 400 },
  { id: 'standard', label: 'Standar OG', sub: '1200×630', w: 1200, h: 630 },
  { id: 'wide_16_9', label: 'Sinematik 16:9', sub: '1280×720', w: 1280, h: 720 },
  { id: 'square', label: 'Kotak 1:1', sub: '1080×1080', w: 1080, h: 1080 },
  { id: 'custom', label: 'Ukuran Bebas', sub: 'Kustom px', w: 1200, h: 630 },
];

export const WaLinkPreviewStudioTab: React.FC<WaLinkPreviewStudioTabProps> = ({
  config,
  savingConfig,
  groups,
  loadingGroups,
  actor,
  onChangeConfig,
  onSaveConfig,
  onRefreshGroups,
  onToast,
}) => {
  const lp: WaLinkPreviewConfig = useMemo(
    () => ({ ...DEFAULT_LINK_PREVIEW_CONFIG, ...(config.linkPreview || {}) }),
    [config.linkPreview]
  );

  const brandingLogo = useMemo(() => {
    const b = loadBranding();
    return b.logoDataUrl || './logo-official.png';
  }, []);

  const [previewChannel, setPreviewChannel] = useState<'wa_group' | 'wa_japri' | 'email'>('wa_group');
  const [generatedBannerDataUrl, setGeneratedBannerDataUrl] = useState<string>('');
  const [generatingBanner, setGeneratingBanner] = useState(false);
  const [uploadingBanner, setUploadingBanner] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  // Live Test Sender state
  const [testChannel, setTestChannel] = useState<'wa_japri' | 'wa_group' | 'email'>('wa_japri');
  const [testTarget, setTestTarget] = useState('');
  const [testUrl, setTestUrl] = useState(lp.defaultUrl || 'https://sapadai.web.id');
  const [testMessage, setTestMessage] = useState('');
  const [sendingTest, setSendingTest] = useState(false);
  const [testFeedback, setTestFeedback] = useState<{ ok: boolean; msg: string } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const updateLp = useCallback(
    (patch: Partial<WaLinkPreviewConfig>) => {
      const nextLp: WaLinkPreviewConfig = { ...lp, ...patch };
      onChangeConfig({
        ...config,
        linkPreview: nextLp,
      });
    },
    [config, lp, onChangeConfig]
  );

  // Keep testUrl synced if user hasn't customized it away from previous default
  useEffect(() => {
    if (!testUrl && lp.defaultUrl) {
      setTestUrl(lp.defaultUrl);
    }
  }, [lp.defaultUrl, testUrl]);

  // Live debounced banner preview render whenever visual settings change
  useEffect(() => {
    let active = true;
    const timer = window.setTimeout(async () => {
      setGeneratingBanner(true);
      try {
        const dataUrl = await generateLinkPreviewBannerDataUrl(lp, brandingLogo);
        if (active && dataUrl) {
          setGeneratedBannerDataUrl(dataUrl);
        }
      } catch {
        // ignore canvas error
      } finally {
        if (active) setGeneratingBanner(false);
      }
    }, 180);
    return () => {
      active = false;
      window.clearTimeout(timer);
    };
  }, [
    lp.frameWidth,
    lp.frameHeight,
    lp.cornerStyle,
    lp.themeId,
    lp.customBgStart,
    lp.customBgEnd,
    lp.customAccentColor,
    lp.badgeText,
    lp.title,
    lp.subtitle,
    lp.description,
    lp.ctaText,
    lp.footerText,
    lp.showLogo,
    lp.showBadge,
    lp.showSubtitle,
    lp.showDescription,
    lp.showCta,
    lp.showFooter,
    brandingLogo,
  ]);

  const activeTheme = useMemo(() => resolveLinkPreviewTheme(lp), [lp]);

  const handleSelectFramePreset = (preset: (typeof FRAME_PRESETS)[number]) => {
    if (preset.id === 'custom') {
      updateLp({ frameSize: 'custom' });
    } else {
      updateLp({
        frameSize: preset.id,
        frameWidth: preset.w,
        frameHeight: preset.h,
      });
    }
  };

  const handleSave = async () => {
    const ok = await onSaveConfig({ ...config, linkPreview: lp });
    if (ok) {
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 2400);
    }
  };

  const handleGenerateAndUploadToDrive = async () => {
    setUploadingBanner(true);
    try {
      const dataUrl = await generateLinkPreviewBannerDataUrl(lp, brandingLogo);
      if (!dataUrl) {
        onToast('Gagal merender gambar banner preview.');
        return;
      }
      setGeneratedBannerDataUrl(dataUrl);
      const up = await apiService.waUploadAttachment({
        fileName: `sapadai_link_preview_${lp.frameWidth}x${lp.frameHeight}.png`,
        mimeType: 'image/png',
        base64: dataUrl,
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.actorRole,
      });
      if (up.ok && (up.lh3Url || up.url)) {
        const publicImgUrl = up.lh3Url || up.url || '';
        const nextConfig: WaNotifAutomationConfig = {
          ...config,
          linkPreview: {
            ...lp,
            imageUrl: publicImgUrl,
            imageFileId: up.fileId || '',
          },
        };
        onChangeConfig(nextConfig);
        await onSaveConfig(nextConfig);
        onToast('Banner preview berhasil dibuat, diunggah ke URL publik, dan langsung aktif untuk WA & Email.');
      } else {
        onToast(up.error || 'Gagal mengunggah banner ke Google Drive.');
      }
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleUploadCustomImage = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 6 * 1024 * 1024) {
      onToast('Ukuran gambar maksimal 6 MB.');
      return;
    }
    setUploadingBanner(true);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file gambar.'));
        reader.readAsDataURL(file);
      });
      const up = await apiService.waUploadAttachment({
        fileName: file.name || 'custom_preview_banner.png',
        mimeType: file.type || 'image/png',
        base64,
        actorId: actor.actorId,
        actorName: actor.actorName,
        actorRole: actor.actorRole,
      });
      if (up.ok && (up.lh3Url || up.url)) {
        const publicImgUrl = up.lh3Url || up.url || '';
        updateLp({
          imageUrl: publicImgUrl,
          imageFileId: up.fileId || '',
        });
        setGeneratedBannerDataUrl(base64);
        onToast('Gambar kustom berhasil diunggah. Klik "Simpan Pengaturan Preview" untuk menerapkan.');
      } else {
        onToast(up.error || 'Gagal mengunggah gambar kustom.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal memproses gambar.');
    } finally {
      setUploadingBanner(false);
    }
  };

  const handleSendTest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!testTarget.trim()) {
      onToast(
        testChannel === 'email'
          ? 'Masukkan alamat email tujuan uji.'
          : testChannel === 'wa_group'
            ? 'Pilih grup WhatsApp tujuan uji.'
            : 'Masukkan nomor WhatsApp tujuan uji (mis. 62812...).'
      );
      return;
    }
    setSendingTest(true);
    setTestFeedback(null);
    try {
      const res = await apiService.sendTestLinkPreview(
        {
          channel: testChannel,
          target: testTarget.trim(),
          url: (testUrl || lp.defaultUrl || 'https://sapadai.web.id').trim(),
          message: testMessage.trim() || undefined,
          linkPreview: lp,
        },
        actor
      );
      if (res.ok) {
        const label =
          testChannel === 'email'
            ? `Email ke ${testTarget.trim()}`
            : testChannel === 'wa_group'
              ? 'Grup WhatsApp terpilih'
              : `WA Japri ke ${testTarget.trim()}`;
        setTestFeedback({ ok: true, msg: `Berhasil mengirim uji preview link (${label}).` });
        onToast(`Uji preview link berhasil dikirim (${label}).`);
      } else {
        setTestFeedback({ ok: false, msg: res.error || 'Gagal mengirim uji preview link.' });
        onToast(res.error || 'Gagal mengirim uji preview link.');
      }
    } finally {
      setSendingTest(false);
    }
  };

  const previewRadiusClass =
    lp.cornerStyle === 'sharp'
      ? 'rounded-md'
      : lp.cornerStyle === 'pill_soft'
        ? 'rounded-3xl'
        : 'rounded-xl';

  const previewImgSrc = generatedBannerDataUrl || lp.imageUrl || './og-preview.png';
  const cleanDomain = (lp.defaultUrl || 'https://sapadai.web.id')
    .replace(/^https?:\/\//i, '')
    .split('/')[0];

  const inputStyle: React.CSSProperties = {
    borderColor: 'var(--border-subtle)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="space-y-4">
      {/* Top Action Header */}
      <div className="panel-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Studio Preview Link — WhatsApp (Japri &amp; Grup) &amp; Email
            </h2>
          </div>
          <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
            <span className={lp.enabled ? 'font-semibold text-emerald-700 dark:text-emerald-400' : 'font-semibold text-amber-700 dark:text-amber-400'}>
              {lp.enabled ? 'Aktif Otomatis' : 'Nonaktif'}
            </span>
            <span aria-hidden="true">·</span>
            <span>
              Jalur:{' '}
              {[
                lp.enableWaJapri && 'WA Japri',
                lp.enableWaGroup && 'WA Grup',
                lp.enableEmail && 'Email',
              ]
                .filter(Boolean)
                .join(', ') || 'Tidak ada'}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              Frame {Math.round(lp.frameWidth)}×{Math.round(lp.frameHeight)} px
            </span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => updateLp({ ...DEFAULT_LINK_PREVIEW_CONFIG })}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Reset Default</span>
          </button>
          <button
            type="button"
            disabled={savingConfig}
            onClick={handleSave}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap shrink-0"
          >
            {savingConfig ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : justSaved ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : (
              <Save className="h-3.5 w-3.5" />
            )}
            <span>{savingConfig ? 'Menyimpan...' : justSaved ? 'Tersimpan!' : 'Simpan Pengaturan Preview'}</span>
          </button>
        </div>
      </div>

      {/* Main 2-Column Studio Workspace */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
        {/* LEFT COLUMN: Configuration Controls */}
        <div className="xl:col-span-7 space-y-4">
          {/* 1. Aktivasi & Jalur Pengiriman */}
          <div className="panel-card p-4 space-y-3.5">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  1. Aktivasi &amp; Jalur Preview Link
                </h3>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Setiap pesan yang mengandung URL (portal SAPADAI, shortlink, maupun tautan lain) akan otomatis menampilkan kartu preview.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 cursor-pointer shrink-0">
                <input
                  type="checkbox"
                  checked={lp.enabled}
                  onChange={(e) => updateLp({ enabled: e.target.checked })}
                  className="h-4 w-4 rounded accent-emerald-600"
                />
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Aktif
                </span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              {(
                [
                  { key: 'enableWaJapri', label: 'WhatsApp Japri', sub: 'Notif personal, OTP, broadcast', icon: MessageCircle },
                  { key: 'enableWaGroup', label: 'WhatsApp Grup', sub: 'Pra-buka, countdown, rekap harian', icon: Users },
                  { key: 'enableEmail', label: 'Email HTML', sub: 'Kartu visual + tombol CTA', icon: Mail },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const checked = Boolean(lp[item.key]);
                return (
                  <label
                    key={item.key}
                    className="flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors"
                    style={{
                      borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={(e) => updateLp({ [item.key]: e.target.checked })}
                      className="mt-0.5 rounded accent-emerald-600 shrink-0"
                    />
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                        <span className="truncate">{item.label}</span>
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {item.sub}
                      </div>
                    </div>
                  </label>
                );
              })}
            </div>

            {/* Mode Tampilan di WhatsApp */}
            <div className="space-y-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Mode Tampilan Link di WhatsApp (Japri &amp; Grup)
                </label>
                <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={lp.largeThumbnail}
                    onChange={(e) => updateLp({ largeThumbnail: e.target.checked })}
                    className="rounded accent-emerald-600"
                  />
                  <span>Frame Thumbnail Besar di Atas Teks</span>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      id: 'native_og' as WaLinkPreviewRenderMode,
                      title: 'Link Preview WA Asli',
                      desc: 'Aktifkan linkPreview: true + rapikan format URL otomatis agar kartu OG tampil rapi.',
                    },
                    {
                      id: 'rich_banner_image' as WaLinkPreviewRenderMode,
                      title: 'Banner Visual + Link',
                      desc: 'Kirim banner desain studio ini sebagai gambar besar dengan pesan & link di caption (100% pasti tampil).',
                    },
                    {
                      id: 'auto' as WaLinkPreviewRenderMode,
                      title: 'Adaptif (Otomatis)',
                      desc: 'Kirim linkPreview: true beserta metadata judul, deskripsi & gambar ke gateway WAGate.',
                    },
                  ] as const
                ).map((modeOpt) => {
                  const active = lp.waRenderMode === modeOpt.id;
                  return (
                    <button
                      key={modeOpt.id}
                      type="button"
                      onClick={() => updateLp({ waRenderMode: modeOpt.id })}
                      className="rounded-xl border p-2.5 text-left transition-colors cursor-pointer"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-1 text-xs font-bold" style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                        <span>{modeOpt.title}</span>
                        {active && <Check className="h-3.5 w-3.5 shrink-0" />}
                      </div>
                      <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {modeOpt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {/* 2. Ukuran Frame & Gaya Sudut */}
          <div className="panel-card p-4 space-y-3.5">
            <div className="flex items-center gap-2">
              <Sliders className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                2. Ukuran Frame &amp; Sudut Kartu
              </h3>
            </div>

            <div className="flex flex-wrap gap-1.5">
              {FRAME_PRESETS.map((preset) => {
                const active = lp.frameSize === preset.id;
                return (
                  <button
                    key={preset.id}
                    type="button"
                    onClick={() => handleSelectFramePreset(preset)}
                    className="rounded-xl border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {preset.label} <span className="opacity-80 font-mono text-[11px]">({preset.sub})</span>
                  </button>
                );
              })}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <div className="flex items-center gap-2">
                <label className="flex-1 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Lebar (px)
                  <input
                    type="number"
                    min={400}
                    max={2400}
                    value={lp.frameWidth}
                    onChange={(e) =>
                      updateLp({
                        frameSize: 'custom',
                        frameWidth: Math.max(400, Math.min(2400, Number(e.target.value) || 1200)),
                      })
                    }
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-xs font-mono tabular-nums"
                    style={inputStyle}
                  />
                </label>
                <span className="mt-5 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>×</span>
                <label className="flex-1 text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Tinggi (px)
                  <input
                    type="number"
                    min={300}
                    max={2400}
                    value={lp.frameHeight}
                    onChange={(e) =>
                      updateLp({
                        frameSize: 'custom',
                        frameHeight: Math.max(300, Math.min(2400, Number(e.target.value) || 630)),
                      })
                    }
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-xs font-mono tabular-nums"
                    style={inputStyle}
                  />
                </label>
              </div>

              <div>
                <div className="text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Gaya Sudut Frame
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {(
                    [
                      { id: 'rounded' as WaLinkPreviewCornerStyle, label: 'Rounded' },
                      { id: 'pill_soft' as WaLinkPreviewCornerStyle, label: 'Soft Modern' },
                      { id: 'sharp' as WaLinkPreviewCornerStyle, label: 'Tegas' },
                    ] as const
                  ).map((cs) => {
                    const active = lp.cornerStyle === cs.id;
                    return (
                      <button
                        key={cs.id}
                        type="button"
                        onClick={() => updateLp({ cornerStyle: cs.id })}
                        className="rounded-xl border px-2 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {cs.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          </div>

          {/* 3. Tema Tampilan & Warna */}
          <div className="panel-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Palette className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  3. Tema Tampilan Kartu Preview
                </h3>
              </div>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Berlaku untuk Banner WA &amp; Kartu Email
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
              {OG_BANNER_THEMES.map((t) => {
                const active = lp.themeId === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => updateLp({ themeId: t.id })}
                    className="rounded-xl border p-2 text-left cursor-pointer transition-colors"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <div
                      className="h-7 w-full rounded-lg mb-1.5 border relative overflow-hidden"
                      style={{
                        background: `linear-gradient(135deg, ${t.swatches[0]} 0%, ${t.swatches[1]} 65%, ${t.swatches[2]} 100%)`,
                        borderColor: t.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.18)',
                      }}
                    >
                      <div className="absolute left-1.5 top-1.5 h-1 w-5 rounded-full" style={{ backgroundColor: t.accent }} />
                    </div>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-bold truncate" style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}>
                        {t.name}
                      </span>
                      {active && <Check className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />}
                    </div>
                  </button>
                );
              })}

              {/* Custom Palette Option */}
              <button
                type="button"
                onClick={() => updateLp({ themeId: 'custom_palette' })}
                className="rounded-xl border p-2 text-left cursor-pointer transition-colors"
                style={{
                  borderColor: lp.themeId === 'custom_palette' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: lp.themeId === 'custom_palette' ? 'var(--accent-soft)' : 'var(--bg-surface)',
                }}
              >
                <div
                  className="h-7 w-full rounded-lg mb-1.5 border relative overflow-hidden"
                  style={{
                    background: `linear-gradient(135deg, ${lp.customBgStart || '#014f45'} 0%, ${lp.customBgEnd || '#086575'} 70%, ${lp.customAccentColor || '#ebba06'} 100%)`,
                    borderColor: 'rgba(255,255,255,0.2)',
                  }}
                />
                <div className="flex items-center justify-between gap-1">
                  <span
                    className="text-[11px] font-bold truncate"
                    style={{ color: lp.themeId === 'custom_palette' ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                  >
                    Warna Kustom
                  </span>
                  {lp.themeId === 'custom_palette' && (
                    <Check className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  )}
                </div>
              </button>
            </div>

            {lp.themeId === 'custom_palette' && (
              <div className="grid grid-cols-3 gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Latar Awal
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={lp.customBgStart || '#014f45'}
                      onChange={(e) => updateLp({ customBgStart: e.target.value })}
                      className="h-8 w-10 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-[11px] font-mono">{lp.customBgStart || '#014f45'}</span>
                  </div>
                </label>
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Latar Akhir
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={lp.customBgEnd || '#086575'}
                      onChange={(e) => updateLp({ customBgEnd: e.target.value })}
                      className="h-8 w-10 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-[11px] font-mono">{lp.customBgEnd || '#086575'}</span>
                  </div>
                </label>
                <label className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Aksen &amp; Tombol
                  <div className="mt-1 flex items-center gap-2">
                    <input
                      type="color"
                      value={lp.customAccentColor || '#ebba06'}
                      onChange={(e) => updateLp({ customAccentColor: e.target.value })}
                      className="h-8 w-10 rounded cursor-pointer border-0 bg-transparent"
                    />
                    <span className="text-[11px] font-mono">{lp.customAccentColor || '#ebba06'}</span>
                  </div>
                </label>
              </div>
            )}
          </div>

          {/* 4. Isi Teks & Elemen Kartu */}
          <div className="panel-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                4. Isi Teks &amp; Elemen Preview Link
              </h3>
              <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={lp.showLogo}
                  onChange={(e) => updateLp({ showLogo: e.target.checked })}
                  className="rounded accent-emerald-600"
                />
                <span>Tampilkan Logo Resmi</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                URL Utama Portal
                <input
                  type="url"
                  value={lp.defaultUrl}
                  onChange={(e) => updateLp({ defaultUrl: e.target.value })}
                  placeholder="https://sapadai.web.id"
                  className="mt-1 w-full rounded-xl border px-3 py-2 font-mono text-xs"
                  style={inputStyle}
                />
              </label>

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Label / Kicker Atas
                  </span>
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={lp.showBadge}
                      onChange={(e) => updateLp({ showBadge: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    Tampil
                  </label>
                </div>
                <input
                  type="text"
                  value={lp.badgeText}
                  onChange={(e) => updateLp({ badgeText: e.target.value })}
                  placeholder="PORTAL RESMI LAJNAH DAI DPP WI"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>

              <label className="sm:col-span-2 block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Judul Utama Kartu Preview
                <input
                  type="text"
                  value={lp.title}
                  onChange={(e) => updateLp({ title: e.target.value })}
                  placeholder="SAPADAI — Sistem Administrasi & Layanan Dai Utusan"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs font-bold"
                  style={inputStyle}
                />
              </label>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Subjudul / Highlight Fitur
                  </span>
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={lp.showSubtitle}
                      onChange={(e) => updateLp({ showSubtitle: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    Tampil
                  </label>
                </div>
                <input
                  type="text"
                  value={lp.subtitle}
                  onChange={(e) => updateLp({ subtitle: e.target.value })}
                  placeholder="Laporan Kinerja · Kafalah · Perizinan · Data SDM"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>

              <div className="sm:col-span-2">
                <div className="flex items-center justify-between">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Deskripsi Kartu Preview
                  </span>
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={lp.showDescription}
                      onChange={(e) => updateLp({ showDescription: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    Tampil
                  </label>
                </div>
                <textarea
                  rows={2}
                  value={lp.description}
                  onChange={(e) => updateLp({ description: e.target.value })}
                  placeholder="Deskripsi singkat yang muncul pada kartu preview link..."
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Teks Tombol Aksi (CTA)
                  </span>
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={lp.showCta}
                      onChange={(e) => updateLp({ showCta: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    Tampil
                  </label>
                </div>
                <input
                  type="text"
                  value={lp.ctaText}
                  onChange={(e) => updateLp({ ctaText: e.target.value })}
                  placeholder="Buka Portal SAPADAI"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    Teks Footer / Domain
                  </span>
                  <label className="inline-flex items-center gap-1 text-[11px] cursor-pointer" style={{ color: 'var(--text-muted)' }}>
                    <input
                      type="checkbox"
                      checked={lp.showFooter}
                      onChange={(e) => updateLp({ showFooter: e.target.checked })}
                      className="rounded accent-emerald-600"
                    />
                    Tampil
                  </label>
                </div>
                <input
                  type="text"
                  value={lp.footerText}
                  onChange={(e) => updateLp({ footerText: e.target.value })}
                  placeholder="sapadai.web.id · Wahdah Islamiyah"
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          {/* 5. Gambar Banner Publik (Drive / OG Image) */}
          <div className="panel-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <ImageIcon className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  5. Gambar Banner Preview Publik
                </h3>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={handleGenerateAndUploadToDrive}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer disabled:opacity-60 whitespace-nowrap"
                >
                  {uploadingBanner ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <CloudUpload className="h-3.5 w-3.5" />
                  )}
                  <span>{uploadingBanner ? 'Mengunggah...' : 'Generate & Pasang ke URL Publik'}</span>
                </button>
                <button
                  type="button"
                  disabled={uploadingBanner}
                  onClick={() => fileInputRef.current?.click()}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Upload Gambar</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/jpeg,image/webp"
                  onChange={handleUploadCustomImage}
                  className="hidden"
                />
                {generatedBannerDataUrl && (
                  <button
                    type="button"
                    onClick={() => downloadDataUrlAsFile(generatedBannerDataUrl, 'og-preview.png')}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh og-preview.png</span>
                  </button>
                )}
              </div>
            </div>

            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              URL Gambar Preview Aktif (Dipakai Email HTML, Banner WA, &amp; OpenGraph)
              <input
                type="url"
                value={lp.imageUrl}
                onChange={(e) => updateLp({ imageUrl: e.target.value })}
                placeholder="https://sapadai.web.id/og-preview.png"
                className="mt-1 w-full rounded-xl border px-3 py-2 font-mono text-xs"
                style={inputStyle}
              />
            </label>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Klik <strong>Generate &amp; Pasang ke URL Publik</strong> setiap kali mengubah ukuran frame, tema, atau teks agar gambar banner terbaru otomatis tersimpan di Google Drive publik dan langsung tampil di setiap Email &amp; WhatsApp.
            </p>
          </div>
        </div>

        {/* RIGHT COLUMN: Live Multi-Channel Preview & Test Sender */}
        <div className="xl:col-span-5 xl:sticky xl:top-4 space-y-4">
          {/* Live Interactive Preview Box */}
          <div className="panel-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  Pratinjau Langsung
                </span>
                {generatingBanner && <Loader2 className="h-3 w-3 animate-spin text-emerald-600" />}
              </div>

              <div className="flex items-center gap-1 p-1 rounded-xl" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                {(
                  [
                    { id: 'wa_group', label: 'WA Grup' },
                    { id: 'wa_japri', label: 'WA Japri' },
                    { id: 'email', label: 'Email' },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setPreviewChannel(tab.id)}
                    className="rounded-lg px-2.5 py-1 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                    style={{
                      backgroundColor: previewChannel === tab.id ? 'var(--bg-surface)' : 'transparent',
                      color: previewChannel === tab.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {/* WhatsApp Preview Mockup (Group / Japri) */}
            {(previewChannel === 'wa_group' || previewChannel === 'wa_japri') && (
              <div
                className="rounded-2xl p-3.5 border space-y-2"
                style={{
                  backgroundColor: '#e5ddd5',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px] font-semibold text-slate-700 flex items-center justify-between">
                  <span>
                    {previewChannel === 'wa_group' ? 'DAI UTUSAN DPP WI 2026 (Grup)' : 'Ust. Abdullah (Japri)'}
                  </span>
                  <span className="font-mono text-[10px] text-slate-500">
                    {lp.waRenderMode === 'rich_banner_image' ? 'Mode Banner Visual' : 'Mode Link Preview WA'}
                  </span>
                </div>

                {/* Chat Bubble */}
                <div className="bg-white rounded-2xl rounded-tl-sm p-2.5 shadow-sm max-w-[360px] space-y-2 text-slate-800">
                  {previewChannel === 'wa_group' && (
                    <div className="text-[11px] font-bold text-emerald-700">Admin Lajnah Dai DPP WI</div>
                  )}

                  {lp.enabled &&
                  (previewChannel === 'wa_group' ? lp.enableWaGroup : lp.enableWaJapri) ? (
                    lp.waRenderMode === 'rich_banner_image' ? (
                      <div className={`${previewRadiusClass} overflow-hidden border border-slate-200`}>
                        <img
                          src={previewImgSrc}
                          alt={lp.title}
                          referrerPolicy="no-referrer"
                          className="w-full h-auto block object-cover"
                          style={{
                            aspectRatio: `${Math.max(400, lp.frameWidth)} / ${Math.max(300, lp.frameHeight)}`,
                            maxHeight: lp.frameSize === 'square' ? '300px' : '220px',
                          }}
                        />
                      </div>
                    ) : lp.frameSize === 'compact' || !lp.largeThumbnail ? (
                      <div
                        className={`${previewRadiusClass} overflow-hidden border border-slate-200 bg-slate-50 flex items-stretch`}
                      >
                        <div className="w-24 shrink-0 bg-slate-200 overflow-hidden">
                          <img
                            src={previewImgSrc}
                            alt={lp.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2 min-w-0 flex-1 space-y-0.5">
                          <div className="text-[11px] font-bold text-slate-900 line-clamp-1">{lp.title}</div>
                          {lp.showDescription && (
                            <div className="text-[10px] text-slate-600 line-clamp-2">{lp.description}</div>
                          )}
                          <div className="text-[10px] text-slate-400 truncate">{cleanDomain}</div>
                        </div>
                      </div>
                    ) : (
                      <div className={`${previewRadiusClass} overflow-hidden border border-slate-200 bg-slate-50`}>
                        <div
                          className="w-full overflow-hidden bg-slate-100"
                          style={{
                            aspectRatio: `${Math.max(400, lp.frameWidth)} / ${Math.max(300, lp.frameHeight)}`,
                            maxHeight: lp.frameSize === 'square' ? '280px' : '210px',
                          }}
                        >
                          <img
                            src={previewImgSrc}
                            alt={lp.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover"
                          />
                        </div>
                        <div className="p-2.5 space-y-0.5 bg-slate-50">
                          <div className="text-[12px] font-bold text-slate-900 line-clamp-1">{lp.title}</div>
                          {lp.showDescription && (
                            <div className="text-[11px] text-slate-600 line-clamp-2 leading-snug">
                              {lp.description}
                            </div>
                          )}
                          <div className="text-[10px] text-slate-500 font-medium truncate">{cleanDomain}</div>
                        </div>
                      </div>
                    )
                  ) : (
                    <div className="text-[11px] italic text-amber-700 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                      Preview link sedang dinonaktifkan untuk jalur ini.
                    </div>
                  )}

                  {/* Chat text body */}
                  <div className="text-[12px] leading-relaxed text-slate-800 space-y-1 px-0.5">
                    <div className="font-bold">PENGISIAN LAPORAN KINERJA DAI UTUSAN</div>
                    <div>
                      Silakan lengkapi laporan kinerja, karya unggulan, dan perizinan melalui portal resmi berikut:
                    </div>
                    <div className="text-sky-600 underline break-all font-medium">
                      {lp.defaultUrl || 'https://sapadai.web.id'}
                    </div>
                    <div className="text-[10px] text-slate-400 text-right">18:00 ✓✓</div>
                  </div>
                </div>
              </div>
            )}

            {/* Email Preview Mockup */}
            {previewChannel === 'email' && (
              <div
                className="rounded-2xl border p-4 bg-white text-slate-800 space-y-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="border-b border-slate-200 pb-2 space-y-0.5">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                    SAPADAI · Lajnah Dai DPP Wahdah Islamiyah
                  </div>
                  <div className="text-xs font-extrabold text-slate-900">
                    Pengingat Laporan Kinerja — Sisa 2 Hari
                  </div>
                  <div className="text-[11px] text-slate-500">
                    Dari: SAPADAI &lt;lajnahdai.dpp@gmail.com&gt;
                  </div>
                </div>

                <p className="text-xs leading-relaxed text-slate-600">
                  Assalamualaikum warahmatullahi wabarakatuh, silakan lengkapi Laporan Kinerja Anda melalui tautan resmi di bawah ini:
                </p>

                {lp.enabled && lp.enableEmail ? (
                  <div
                    className={`${previewRadiusClass} overflow-hidden border`}
                    style={{
                      maxWidth: lp.frameSize === 'square' ? '300px' : '100%',
                      borderColor: activeTheme.isLight ? 'rgba(15,23,42,0.14)' : `${activeTheme.accent}66`,
                      background: `linear-gradient(155deg, ${activeTheme.bgStops[0]}, ${activeTheme.bgStops[2]})`,
                    }}
                  >
                    {lp.frameSize === 'compact' ? (
                      <div className="flex items-center gap-3 p-3">
                        <img
                          src={previewImgSrc}
                          alt={lp.title}
                          referrerPolicy="no-referrer"
                          className="w-24 h-16 rounded-lg object-cover shrink-0 border border-white/15"
                        />
                        <div className="min-w-0 flex-1 space-y-1">
                          {lp.showBadge && lp.badgeText && (
                            <div className="text-[9px] font-bold uppercase tracking-wider" style={{ color: activeTheme.accent }}>
                              {lp.badgeText}
                            </div>
                          )}
                          <div className="text-xs font-extrabold line-clamp-1" style={{ color: activeTheme.textPrimary }}>
                            {lp.title}
                          </div>
                          {lp.showDescription && (
                            <div className="text-[10px] line-clamp-2" style={{ color: activeTheme.textSecondary }}>
                              {lp.description}
                            </div>
                          )}
                          {lp.showCta && lp.ctaText && (
                            <span
                              className="inline-flex items-center gap-1 mt-1 px-2.5 py-1 rounded-full text-[10px] font-bold"
                              style={{
                                backgroundColor: activeTheme.accent,
                                color: activeTheme.isLight ? '#ffffff' : '#0f172a',
                              }}
                            >
                              {lp.ctaText} →
                            </span>
                          )}
                        </div>
                      </div>
                    ) : (
                      <>
                        <div
                          className="w-full overflow-hidden"
                          style={{
                            aspectRatio: `${Math.max(400, lp.frameWidth)} / ${Math.max(300, lp.frameHeight)}`,
                            maxHeight: lp.frameSize === 'square' ? '260px' : '195px',
                          }}
                        >
                          <img
                            src={previewImgSrc}
                            alt={lp.title}
                            referrerPolicy="no-referrer"
                            className="w-full h-full object-cover block"
                          />
                        </div>
                        <div className="p-3.5 space-y-1.5">
                          {lp.showBadge && lp.badgeText && (
                            <div className="text-[9.5px] font-bold uppercase tracking-wider" style={{ color: activeTheme.accent }}>
                              {lp.badgeText}
                            </div>
                          )}
                          <div className="text-xs font-extrabold leading-snug" style={{ color: activeTheme.textPrimary }}>
                            {lp.title}
                          </div>
                          {lp.showSubtitle && lp.subtitle && (
                            <div className="text-[11px] font-bold" style={{ color: activeTheme.accent }}>
                              {lp.subtitle}
                            </div>
                          )}
                          {lp.showDescription && lp.description && (
                            <div className="text-[11px] leading-relaxed" style={{ color: activeTheme.textSecondary }}>
                              {lp.description}
                            </div>
                          )}
                          <div className="pt-1.5 flex items-center justify-between gap-2">
                            <span className="text-[10px] font-semibold truncate" style={{ color: activeTheme.textMuted }}>
                              {lp.showFooter ? lp.footerText : ''}
                            </span>
                            {lp.showCta && lp.ctaText && (
                              <span
                                className="inline-flex items-center gap-1 px-3 py-1 rounded-full text-[11px] font-bold whitespace-nowrap shrink-0"
                                style={{
                                  backgroundColor: activeTheme.accent,
                                  color: activeTheme.isLight ? '#ffffff' : '#0f172a',
                                }}
                              >
                                {lp.ctaText}
                                <ExternalLink className="h-3 w-3" />
                              </span>
                            )}
                          </div>
                        </div>
                      </>
                    )}
                  </div>
                ) : (
                  <div className="text-xs italic text-amber-700 bg-amber-50 border border-amber-200 rounded-xl p-2.5">
                    Preview link Email sedang dinonaktifkan.
                  </div>
                )}
              </div>
            )}
          </div>

          {/* Live Test Sender Card */}
          <form onSubmit={handleSendTest} className="panel-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <Send className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <h3 className="text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  Uji Kirim Preview Link Langsung
                </h3>
              </div>
              {testChannel === 'wa_group' && (
                <button
                  type="button"
                  disabled={loadingGroups}
                  onClick={onRefreshGroups}
                  className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <RefreshCw className={`h-3 w-3 ${loadingGroups ? 'animate-spin' : ''}`} />
                  Segarkan Grup
                </button>
              )}
            </div>

            <div className="grid grid-cols-3 gap-1.5">
              {(
                [
                  { id: 'wa_japri', label: 'WA Japri', icon: MessageCircle },
                  { id: 'wa_group', label: 'WA Grup', icon: Users },
                  { id: 'email', label: 'Email', icon: Mail },
                ] as const
              ).map((ch) => {
                const Icon = ch.icon;
                const active = testChannel === ch.id;
                return (
                  <button
                    key={ch.id}
                    type="button"
                    onClick={() => {
                      setTestChannel(ch.id);
                      setTestTarget('');
                      setTestFeedback(null);
                    }}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border py-2 px-2 text-xs font-bold cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <Icon className="h-3.5 w-3.5 shrink-0" />
                    <span>{ch.label}</span>
                  </button>
                );
              })}
            </div>

            <div className="space-y-2.5 text-xs">
              {testChannel === 'wa_group' ? (
                <label className="block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Pilih Grup WhatsApp Tujuan Uji
                  <select
                    value={testTarget}
                    onChange={(e) => setTestTarget(e.target.value)}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                    style={inputStyle}
                  >
                    <option value="">-- Pilih Grup WA ({groups.length} grup) --</option>
                    {groups.map((g) => (
                      <option key={g.jid} value={g.jid}>
                        {g.name} ({g.participantCount} anggota)
                      </option>
                    ))}
                  </select>
                </label>
              ) : (
                <label className="block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  {testChannel === 'email' ? 'Alamat Email Tujuan Uji' : 'Nomor WhatsApp Tujuan Uji'}
                  <input
                    type={testChannel === 'email' ? 'email' : 'text'}
                    value={testTarget}
                    onChange={(e) => setTestTarget(e.target.value)}
                    placeholder={testChannel === 'email' ? 'admin@contoh.id' : '6281234567890'}
                    className="mt-1 w-full rounded-xl border px-3 py-2 text-xs font-mono"
                    style={inputStyle}
                  />
                </label>
              )}

              <label className="block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Link yang Diuji
                <input
                  type="url"
                  value={testUrl}
                  onChange={(e) => setTestUrl(e.target.value)}
                  placeholder={lp.defaultUrl || 'https://sapadai.web.id'}
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs font-mono"
                  style={inputStyle}
                />
              </label>

              <label className="block font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Pesan Tambahan (Opsional)
                <textarea
                  rows={2}
                  value={testMessage}
                  onChange={(e) => setTestMessage(e.target.value)}
                  placeholder="Kosongkan untuk memakai contoh pesan resmi SAPADAI..."
                  className="mt-1 w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </label>
            </div>

            {testFeedback && (
              <div
                className={`rounded-xl border px-3 py-2 text-xs font-semibold ${
                  testFeedback.ok
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                    : 'border-rose-300 bg-rose-50 text-rose-800 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                }`}
              >
                {testFeedback.msg}
              </div>
            )}

            <button
              type="submit"
              disabled={sendingTest}
              className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {sendingTest ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Send className="h-3.5 w-3.5" />}
              <span>{sendingTest ? 'Mengirim Uji Preview...' : 'Kirim Uji Preview Sekarang'}</span>
            </button>
          </form>
        </div>
      </div>
    </div>
  );
};
