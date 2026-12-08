import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Check,
  CheckCircle2,
  Code2,
  Copy,
  Database,
  Download,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Mail,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Send,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Wifi,
  XCircle,
} from 'lucide-react';
import { BrandMark } from '../components/BrandMark';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { SmoothTabPanel } from '../components/SmoothTransition';
import {
  GAS_CODE_GS_TEMPLATE,
  GOOGLE_SHEETS_SCHEMA_REFERENCE,
} from '../data/gasTemplate';
import { apiService } from '../services/apiService';
import {
  DEFAULT_BRANDING,
  downloadDataUrlAsFile,
  generateOgPreviewDataUrl,
  resizeImageFileToDataUrl,
  resizeImageFileWithMeta,
  triggerPwaUpdateCheck,
} from '../services/brandingService';
import {
  DEFAULT_EMAIL_ALIAS,
  DEFAULT_SENDER_NAME,
  sendDualNotification,
  type SendNotificationResult,
} from '../services/notificationService';
import type {
  AppBrandingSettings,
  BackendConfig,
  NotificationLogEntry,
  SuperAdminSuiteState,
  WaGatewaySettings,
} from '../types/sapadai';
import { downloadTextFile } from '../utils/formatters';

interface BackendConfigModuleProps {
  suite: SuperAdminSuiteState;
  branding?: AppBrandingSettings;
  onSaveBranding?: (
    next: Partial<AppBrandingSettings>
  ) => Promise<{ branding: AppBrandingSettings; synced: boolean; message: string }>;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onReloadData: () => Promise<void>;
  onClearDummyData: () => void;
  onResetSampleData: () => void;
  onResetSuperAdminSuite: () => void;
  onToast: (msg: string) => void;
}

export const BackendConfigModule: React.FC<BackendConfigModuleProps> = ({
  suite,
  branding = DEFAULT_BRANDING,
  onSaveBranding,
  onUpdateSuite,
  onReloadData,
  onClearDummyData,
  onResetSampleData,
  onToast,
}) => {
  const [config, setConfig] = useState<BackendConfig>(() => apiService.getConfig());
  const [draftBranding, setDraftBranding] = useState<AppBrandingSettings>(() => ({
    ...DEFAULT_BRANDING,
    ...branding,
  }));
  const [brandingSaveState, setBrandingSaveState] = useState<SaveVisualState>('idle');
  const [generatingOg, setGeneratingOg] = useState(false);
  const [checkingPwa, setCheckingPwa] = useState(false);
  const [pwaCheckMsg, setPwaCheckMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraftBranding({ ...DEFAULT_BRANDING, ...branding });
  }, [branding]);
  const [gateway, setGateway] = useState<WaGatewaySettings>(() => ({
    ...suite.gateway,
    wapisenderBaseUrl: suite.gateway.wapisenderBaseUrl || 'https://wapisender.id/api',
    wapisenderApiKey: suite.gateway.wapisenderApiKey || '',
    wapisenderDeviceKey: suite.gateway.wapisenderDeviceKey || '',
    emailNotificationEnabled: suite.gateway.emailNotificationEnabled ?? true,
    emailSenderAlias: suite.gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS,
    emailSenderName: suite.gateway.emailSenderName || DEFAULT_SENDER_NAME,
    passwordTokenTtlMinutes: suite.gateway.passwordTokenTtlMinutes || 5,
    notifyEmailOnReport: suite.gateway.notifyEmailOnReport ?? true,
    notifyEmailOnLeave: suite.gateway.notifyEmailOnLeave ?? true,
    notifyEmailOnKafalah: suite.gateway.notifyEmailOnKafalah ?? true,
  }));

  const [activeTab, setActiveTab] = useState<
    'branding' | 'backend' | 'notifications' | 'codegs'
  >('branding');

  // Visual save button states
  const [backendSaveState, setBackendSaveState] = useState<SaveVisualState>('idle');
  const [notifSaveState, setNotifSaveState] = useState<SaveVisualState>('idle');

  // GAS Ping & Sync
  const [testingGas, setTestingGas] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [gasTestResult, setGasTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // WA / Email Real Test
  const [showApiKey, setShowApiKey] = useState(false);
  const [showAdminToken, setShowAdminToken] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'wa' | 'email' | 'both' | null>(null);
  const [testEmailTarget, setTestEmailTarget] = useState('lajnahdai.dpp@gmail.com');
  const [testWaTarget, setTestWaTarget] = useState('');
  const [notifTestResult, setNotifTestResult] = useState<SendNotificationResult | null>(null);

  // Code.gs copy
  const [copied, setCopied] = useState(false);

  const flashSaved = (setter: React.Dispatch<React.SetStateAction<SaveVisualState>>) => {
    setter('saved');
    window.setTimeout(() => setter('idle'), 2200);
  };

  const handleUploadBrandingImage = async (
    e: React.ChangeEvent<HTMLInputElement>,
    field: 'logoDataUrl' | 'faviconDataUrl' | 'ogImageDataUrl'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      if (field === 'ogImageDataUrl') {
        const res = await resizeImageFileWithMeta(file, 2400, 2400, 'image/png', 0.92);
        setDraftBranding((prev) => ({
          ...prev,
          ogImageDataUrl: res.dataUrl,
          ogImageWidth: res.width,
          ogImageHeight: res.height,
        }));
        onToast(
          `Banner kustom (${res.width}×${res.height} px) berhasil dimuat sesuai proporsi aslinya. Klik Simpan untuk menerapkan.`
        );
      } else {
        const dataUrl =
          field === 'faviconDataUrl'
            ? await resizeImageFileToDataUrl(file, 192, 192, 'image/png', 0.95)
            : await resizeImageFileToDataUrl(file, 512, 512, 'image/png', 0.95);
        setDraftBranding((prev) => ({ ...prev, [field]: dataUrl }));
        onToast(
          field === 'logoDataUrl'
            ? 'Logo aplikasi berhasil dimuat tanpa mengubah proporsi. Klik Simpan untuk menerapkan.'
            : 'Favicon berhasil dimuat. Klik Simpan untuk menerapkan.'
        );
      }
    } catch {
      onToast('Gagal memproses file gambar. Gunakan format PNG/JPG/SVG/WEBP.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAutoGenerateOg = async () => {
    setGeneratingOg(true);
    try {
      const targetW = Math.max(400, Math.min(2400, Math.round(draftBranding.ogImageWidth || 1200)));
      const targetH = Math.max(300, Math.min(2400, Math.round(draftBranding.ogImageHeight || 630)));
      const nextDraft = { ...draftBranding, ogImageWidth: targetW, ogImageHeight: targetH };
      const dataUrl = await generateOgPreviewDataUrl(nextDraft);
      if (dataUrl) {
        setDraftBranding((prev) => ({
          ...prev,
          ogImageDataUrl: dataUrl,
          ogImageWidth: targetW,
          ogImageHeight: targetH,
        }));
        onToast(`Banner preview (${targetW}×${targetH} px) otomatis dibuat dengan proporsi logo asli!`);
      }
    } finally {
      setGeneratingOg(false);
    }
  };

  const handleSaveBrandingForm = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveBranding) return;
    setBrandingSaveState('saving');
    try {
      await onSaveBranding(draftBranding);
      flashSaved(setBrandingSaveState);
    } catch {
      setBrandingSaveState('idle');
      onToast('Gagal menyimpan identitas aplikasi.');
    }
  };

  const handleCheckPwaUpdate = async () => {
    setCheckingPwa(true);
    setPwaCheckMsg(null);
    const res = await triggerPwaUpdateCheck();
    setPwaCheckMsg(res.message);
    setCheckingPwa(false);
    onToast(res.message);
  };

  const handleSaveBackend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (config.mode === 'gas' && !config.gasEndpointUrl.trim()) {
      onToast('Masukkan URL Web App Google Apps Script (/exec) sebelum mengaktifkan Mode Live.');
      return;
    }

    setBackendSaveState('saving');
    try {
      const savedGas = apiService.saveConfig({
        ...config,
        gasEndpointUrl: config.gasEndpointUrl.trim(),
        apiToken: config.apiToken.trim(),
        driveFolderId: config.driveFolderId.trim(),
      });
      setConfig(savedGas);

      if (savedGas.mode === 'gas') {
        // Segera bersihkan data dummy agar tidak pernah muncul di mode live, lalu tarik data Spreadsheet live
        onClearDummyData();
        // Sinkronkan juga konfigurasi gateway jika sudah diisi
        if (
          gateway.wapisenderApiKey?.trim() ||
          gateway.wapisenderDeviceKey?.trim() ||
          gateway.emailSenderAlias?.trim()
        ) {
          await apiService.saveGatewayConfigToGas({
            wapisenderBaseUrl: gateway.wapisenderBaseUrl,
            wapisenderApiKey: gateway.wapisenderApiKey,
            wapisenderDeviceKey: gateway.wapisenderDeviceKey,
            emailSenderAlias: gateway.emailSenderAlias,
            emailSenderName: gateway.emailSenderName,
            driveFolderId: savedGas.driveFolderId,
          });
        }
        await onReloadData();
        flashSaved(setBackendSaveState);
        onToast('Mode Live GAS aktif! Data dummy dihapus dan data live Spreadsheet telah disinkronkan.');
      } else {
        flashSaved(setBackendSaveState);
        onToast('Pengaturan backend tersimpan (Mode Simulasi Lokal).');
      }
    } catch {
      setBackendSaveState('idle');
      onToast('Gagal menyimpan konfigurasi backend. Periksa koneksi Anda.');
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifSaveState('saving');
    try {
      const masked = gateway.wapisenderApiKey?.trim()
        ? `${gateway.wapisenderApiKey.trim().slice(0, 6)}••••${gateway.wapisenderApiKey.trim().slice(-4)}`
        : gateway.wapisenderApiKeyMasked || 'Belum diatur';

      const nextGateway: WaGatewaySettings = {
        ...gateway,
        wapisenderBaseUrl: (gateway.wapisenderBaseUrl || 'https://wapisender.id/api').trim(),
        wapisenderApiKey: (gateway.wapisenderApiKey || '').trim(),
        wapisenderApiKeyMasked: masked,
        wapisenderDeviceKey: (gateway.wapisenderDeviceKey || '').trim(),
        emailSenderAlias: (gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS).trim(),
        emailSenderName: (gateway.emailSenderName || DEFAULT_SENDER_NAME).trim(),
      };
      setGateway(nextGateway);

      onUpdateSuite((prev) => ({
        ...prev,
        gateway: { ...prev.gateway, ...nextGateway },
      }));

      // Jika Mode Live GAS aktif, simpan langsung ke Script Properties Code.gs agar WA & Email langsung bekerja
      const activeCfg = apiService.getConfig();
      if (activeCfg.mode === 'gas' && activeCfg.gasEndpointUrl) {
        const pushRes = await apiService.saveGatewayConfigToGas({
          wapisenderBaseUrl: nextGateway.wapisenderBaseUrl,
          wapisenderApiKey: nextGateway.wapisenderApiKey,
          wapisenderDeviceKey: nextGateway.wapisenderDeviceKey,
          emailSenderAlias: nextGateway.emailSenderAlias,
          emailSenderName: nextGateway.emailSenderName,
          driveFolderId: activeCfg.driveFolderId,
        });
        if (!pushRes.ok) {
          setNotifSaveState('idle');
          onToast(`Tersimpan di browser, tetapi gagal sinkron ke Script Properties GAS: ${pushRes.message}`);
          return;
        }
        flashSaved(setNotifSaveState);
        onToast('Pengaturan Wapisender & Email resmi tersimpan sekaligus disinkronkan ke server Code.gs.');
      } else {
        flashSaved(setNotifSaveState);
        onToast('Pengaturan Wapisender & Email resmi tersimpan (aktifkan Mode Live GAS untuk kirim nyata).');
      }
    } catch {
      setNotifSaveState('idle');
      onToast('Gagal menyimpan pengaturan notifikasi.');
    }
  };

  const handleTestGas = async () => {
    setTestingGas(true);
    setGasTestResult(null);
    const res = await apiService.testGasConnection(config.gasEndpointUrl);
    setGasTestResult(res);
    setTestingGas(false);
  };

  const handleSyncLive = async () => {
    setSyncingLive(true);
    try {
      await onReloadData();
    } finally {
      setSyncingLive(false);
    }
  };

  const handleTestNotification = async (channelMode: 'wa' | 'email' | 'both') => {
    if ((channelMode === 'wa' || channelMode === 'both') && !testWaTarget.trim()) {
      onToast('Isi nomor WhatsApp tujuan uji terlebih dahulu (mis. 0812... atau 62812...).');
      return;
    }
    if ((channelMode === 'email' || channelMode === 'both') && !testEmailTarget.trim()) {
      onToast('Isi alamat email tujuan uji terlebih dahulu.');
      return;
    }

    setTestingChannel(channelMode);
    setNotifTestResult(null);

    const activeCfg = apiService.getConfig();
    const res = await sendDualNotification({
      recipientName: 'Super Admin SAPADAI',
      recipientEmail: testEmailTarget.trim(),
      recipientWa: testWaTarget.trim(),
      subject: '[SAPADAI] Uji Koneksi Notifikasi Resmi',
      bodyText: `Assalamu'alaikum warahmatullahi wabarakatuh.\n\nIni adalah pesan uji pengiriman nyata dari Portal SAPADAI (Lajnah Dai DPP Wahdah Islamiyah).\nWaktu uji: ${new Date().toLocaleString('id-ID')}.\nAlias Email: ${gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS}.`,
      category: 'Uji Notifikasi',
      gateway,
      channelMode,
    });

    setTestingChannel(null);
    setNotifTestResult(res);
    onUpdateSuite((prev) => ({
      ...prev,
      notificationLogs: [res.logEntry, ...(prev.notificationLogs || [])].slice(0, 60),
    }));

    if (activeCfg.mode !== 'gas') {
      onToast('Mode Simulasi Lokal aktif — aktifkan Mode Live GAS di tab Backend & Data Live untuk kirim WA/Email nyata.');
    } else if (res.ok) {
      onToast(res.message);
    } else {
      onToast(res.message);
    }
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_CODE_GS_TEMPLATE);
      setCopied(true);
      onToast('Seluruh kode Code.gs berhasil disalin ke clipboard.');
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.');
    }
  };

  const inputStyle = {
    backgroundColor: 'var(--bg-surface-muted)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  const recentNotifications: NotificationLogEntry[] = (suite.notificationLogs || []).slice(0, 5);
  const isLiveMode = config.mode === 'gas';

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Pengaturan
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kelola identitas, logo, favicon, preview link, koneksi Backend GAS, notifikasi WA/Email, serta skrip{' '}
            <span className="font-mono-code font-semibold">Code.gs</span> (7 sheet ramping).
          </p>
        </div>

        <span
          className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold self-start"
          style={{
            borderColor: isLiveMode ? 'var(--status-success)' : 'var(--border-subtle)',
            backgroundColor: isLiveMode ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            color: isLiveMode ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: isLiveMode ? 'var(--status-success)' : 'var(--text-muted)' }}
          />
          {isLiveMode ? 'Mode Live GAS Aktif' : 'Mode Simulasi Lokal'}
        </span>
      </div>

      {/* Category Tabs — 4 Direct Click Groups */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {[
          { id: 'branding' as const, label: 'Identitas, Logo & PWA', icon: Palette },
          { id: 'backend' as const, label: 'Backend & Data Live (GAS)', icon: Database },
          { id: 'notifications' as const, label: 'Notifikasi WA & Email', icon: Mail },
          { id: 'codegs' as const, label: 'Skrip Code.gs (7 Sheet)', icon: Code2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      <SmoothTabPanel tabKey={activeTab}>
        {/* ================================================================
            TAB 0: IDENTITAS APLIKASI, LOGO, FAVICON, PREVIEW LINK & PWA
            ================================================================ */}
        {activeTab === 'branding' && (
          <form onSubmit={handleSaveBrandingForm} className="space-y-5 text-xs">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
              {/* Card 1: Nama, Judul & Deskripsi Preview */}
              <div className="surface-card p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    1. Identitas &amp; Nama Aplikasi
                  </h2>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Otomatis memperbarui judul tab browser, sidebar, halaman publik, dan nama ikon PWA.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Nama Aplikasi
                    </label>
                    <input
                      type="text"
                      value={draftBranding.appName}
                      onChange={(e) => setDraftBranding((b) => ({ ...b, appName: e.target.value }))}
                      placeholder="SAPADAI"
                      className="w-full rounded-xl border px-3 py-2.5 font-semibold"
                      style={inputStyle}
                      required
                    />
                  </div>
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Nama Singkat (Ikon HP / PWA)
                    </label>
                    <input
                      type="text"
                      value={draftBranding.appShortName}
                      onChange={(e) => setDraftBranding((b) => ({ ...b, appShortName: e.target.value }))}
                      placeholder="SAPADAI"
                      className="w-full rounded-xl border px-3 py-2.5"
                      style={inputStyle}
                      required
                    />
                  </div>
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Subjudul (Sidebar &amp; Footer)
                  </label>
                  <input
                    type="text"
                    value={draftBranding.appSubtitle}
                    onChange={(e) => setDraftBranding((b) => ({ ...b, appSubtitle: e.target.value }))}
                    placeholder="Layanan Dai Utusan"
                    className="w-full rounded-xl border px-3 py-2.5"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Judul Tab Browser &amp; Judul Preview Link
                  </label>
                  <input
                    type="text"
                    value={draftBranding.appTitle}
                    onChange={(e) => setDraftBranding((b) => ({ ...b, appTitle: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5"
                    style={inputStyle}
                  />
                </div>

                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Deskripsi Preview Link (WhatsApp / Sosial Media)
                  </label>
                  <textarea
                    rows={3}
                    value={draftBranding.previewDescription}
                    onChange={(e) =>
                      setDraftBranding((b) => ({ ...b, previewDescription: e.target.value }))
                    }
                    className="w-full rounded-xl border px-3 py-2.5"
                    style={inputStyle}
                  />
                </div>
              </div>

              {/* Card 2: Logo Aplikasi & Favicon */}
              <div className="surface-card p-5 space-y-4">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    2. Logo Aplikasi &amp; Favicon Browser
                  </h2>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Unggah logo PNG/JPG transparan (disarankan rasio 1:1). Langsung tampil di seluruh aplikasi &amp; tab browser.
                  </p>
                </div>

                <div className="surface-muted p-4 flex items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <BrandMark
                      size={56}
                      logoUrl={draftBranding.logoDataUrl}
                      shortLabel={draftBranding.appShortName}
                      alt={draftBranding.appName}
                    />
                    <div>
                      <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                        {draftBranding.appName || 'SAPADAI'}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {draftBranding.logoDataUrl ? 'Menggunakan logo kustom' : 'Logo geometris bawaan'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <label className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Logo</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadBrandingImage(e, 'logoDataUrl')}
                        className="hidden"
                      />
                    </label>
                    {draftBranding.logoDataUrl && (
                      <>
                        <button
                          type="button"
                          onClick={() =>
                            downloadDataUrlAsFile(draftBranding.logoDataUrl, 'pwa-512x512.png')
                          }
                          className="rounded-xl border p-2 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                          title="Unduh Logo PNG (untuk public/pwa-512x512.png)"
                        >
                          <Download className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDraftBranding((b) => ({ ...b, logoDataUrl: '' }))}
                          className="rounded-xl border p-2 cursor-pointer text-red-600 dark:text-red-400"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          title="Reset ke Logo Bawaan"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </>
                    )}
                  </div>
                </div>

                {/* Sync Favicon Toggle */}
                <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={draftBranding.syncFaviconWithLogo}
                    onChange={(e) =>
                      setDraftBranding((b) => ({ ...b, syncFaviconWithLogo: e.target.checked }))
                    }
                    className="rounded accent-teal-700"
                  />
                  <span className="font-semibold">Samakan Favicon Browser &amp; Ikon PWA dengan Logo Aplikasi</span>
                </label>

                {!draftBranding.syncFaviconWithLogo && (
                  <div className="surface-muted p-3.5 flex items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <BrandMark
                        size={36}
                        logoUrl={draftBranding.faviconDataUrl}
                        shortLabel={draftBranding.appShortName}
                        alt="Favicon"
                      />
                      <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Favicon Khusus (192×192)
                      </span>
                    </div>
                    <label className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer">
                      <Upload className="h-3.5 w-3.5" />
                      <span>Upload Favicon</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={(e) => handleUploadBrandingImage(e, 'faviconDataUrl')}
                        className="hidden"
                      />
                    </label>
                  </div>
                )}

                {/* PWA Auto-Update Info Box */}
                <div
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-bold" style={{ color: 'var(--text-primary)' }}>
                      <Smartphone className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                      <span>Pembaruan Otomatis PWA (HP &amp; Desktop)</span>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-emerald-600/15 text-emerald-700 dark:text-emerald-400">
                      Auto-Update Aktif
                    </span>
                  </div>
                  <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Aplikasi HP yang sudah di-install otomatis memeriksa dan memuat versi terbaru setiap kali dibuka tanpa perlu hapus cache atau install ulang.
                  </p>
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      disabled={checkingPwa}
                      onClick={handleCheckPwaUpdate}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                    >
                      <RefreshCw className={`h-3.5 w-3.5 ${checkingPwa ? 'animate-spin' : ''}`} />
                      <span>{checkingPwa ? 'Memeriksa...' : 'Cek Update PWA Sekarang'}</span>
                    </button>
                    {pwaCheckMsg && (
                      <span className="text-[11px] font-medium" style={{ color: 'var(--accent-primary)' }}>
                        {pwaCheckMsg}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Card 3: Preview Link WhatsApp / Banner Kustom (Ukuran Bebas) */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div>
                  <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <ImageIcon className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    <span>
                      3. Banner &amp; Preview Link WhatsApp ({Math.round(draftBranding.ogImageWidth || 1200)} ×{' '}
                      {Math.round(draftBranding.ogImageHeight || 630)} px)
                    </span>
                  </h2>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Ukuran banner bebas disesuaikan (tidak dikunci 1200×630) dan proporsi asli logo tetap terjaga tanpa gepeng. Untuk crawler statis WhatsApp di GitHub Pages, unduh{' '}
                    <span className="font-mono-code">og-preview.png</span> lalu gantikan di folder{' '}
                    <span className="font-mono-code">public/</span>.
                  </p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={generatingOg}
                    onClick={handleAutoGenerateOg}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>{generatingOg ? 'Membuat...' : 'Generate Otomatis'}</span>
                  </button>
                  <label className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer">
                    <Upload className="h-3.5 w-3.5" />
                    <span>Upload Banner</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={(e) => handleUploadBrandingImage(e, 'ogImageDataUrl')}
                      className="hidden"
                    />
                  </label>
                  {draftBranding.ogImageDataUrl && (
                    <button
                      type="button"
                      onClick={() =>
                        downloadDataUrlAsFile(draftBranding.ogImageDataUrl, 'og-preview.png')
                      }
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <Download className="h-3.5 w-3.5" />
                      <span>Unduh og-preview.png</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Customizable Banner Size Controls */}
              <div
                className="rounded-xl border p-3.5 flex flex-col lg:flex-row lg:items-center justify-between gap-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="text-[11px] font-semibold mr-1" style={{ color: 'var(--text-secondary)' }}>
                    Preset Ukuran:
                  </span>
                  {(
                    [
                      [1200, 630, '1200×630 (Standar WA)'],
                      [1280, 720, '1280×720 (16:9)'],
                      [1080, 1080, '1080×1080 (1:1)'],
                      [1200, 400, '1200×400 (Header)'],
                    ] as const
                  ).map(([w, h, label]) => {
                    const active =
                      Math.round(draftBranding.ogImageWidth || 1200) === w &&
                      Math.round(draftBranding.ogImageHeight || 630) === h;
                    return (
                      <button
                        key={label}
                        type="button"
                        onClick={() =>
                          setDraftBranding((b) => ({
                            ...b,
                            ogImageWidth: w,
                            ogImageHeight: h,
                          }))
                        }
                        className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>

                <div className="flex items-center gap-2">
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>Lebar</span>
                    <input
                      type="number"
                      min={400}
                      max={2400}
                      step={10}
                      value={draftBranding.ogImageWidth ?? 1200}
                      onChange={(e) =>
                        setDraftBranding((b) => ({
                          ...b,
                          ogImageWidth: Number(e.target.value) || 1200,
                        }))
                      }
                      className="w-20 rounded-lg border px-2 py-1 font-mono-code text-xs tabular-nums"
                      style={inputStyle}
                    />
                  </label>
                  <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>×</span>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>Tinggi</span>
                    <input
                      type="number"
                      min={300}
                      max={2400}
                      step={10}
                      value={draftBranding.ogImageHeight ?? 630}
                      onChange={(e) =>
                        setDraftBranding((b) => ({
                          ...b,
                          ogImageHeight: Number(e.target.value) || 630,
                        }))
                      }
                      className="w-20 rounded-lg border px-2 py-1 font-mono-code text-xs tabular-nums"
                      style={inputStyle}
                    />
                  </label>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>px</span>
                </div>
              </div>

              {/* Live WhatsApp Link Preview Card Mockup */}
              <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-center">
                <div className="lg:col-span-6">
                  <div
                    className="rounded-xl overflow-hidden border max-w-md shadow-xs"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div
                      className="w-full max-h-72 bg-[#016a5c] flex items-center justify-center overflow-hidden"
                      style={{
                        aspectRatio: `${Math.max(400, Math.round(draftBranding.ogImageWidth || 1200))} / ${Math.max(300, Math.round(draftBranding.ogImageHeight || 630))}`,
                      }}
                    >
                      <img
                        src={draftBranding.ogImageDataUrl || './og-preview.png'}
                        alt="Pratinjau Link WhatsApp"
                        className="w-full h-full object-contain"
                      />
                    </div>
                    <div className="p-3 space-y-1">
                      <div className="text-[10px] uppercase tracking-wider font-mono-code" style={{ color: 'var(--text-muted)' }}>
                        sapadai.duwd.web.id
                      </div>
                      <div className="font-bold text-xs line-clamp-1" style={{ color: 'var(--text-primary)' }}>
                        {draftBranding.appTitle}
                      </div>
                      <div className="text-[11px] line-clamp-2" style={{ color: 'var(--text-secondary)' }}>
                        {draftBranding.previewDescription}
                      </div>
                    </div>
                  </div>
                </div>

                <div className="lg:col-span-6 space-y-3">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      URL Publik Gambar Preview (<span className="font-mono-code">og:image</span>)
                    </label>
                    <input
                      type="url"
                      value={draftBranding.ogImagePublicUrl}
                      onChange={(e) =>
                        setDraftBranding((b) => ({ ...b, ogImagePublicUrl: e.target.value }))
                      }
                      placeholder="https://sapadai.duwd.web.id/og-preview.png"
                      className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                      style={inputStyle}
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setDraftBranding({ ...DEFAULT_BRANDING })}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Reset Default SAPADAI</span>
                    </button>
                    <SaveButton
                      type="submit"
                      state={brandingSaveState}
                      label="Simpan Identitas & Logo"
                      savingLabel="Menyimpan..."
                      savedLabel="Tersimpan!"
                    />
                  </div>
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ================================================================
            TAB 1: BACKEND & DATA LIVE (GOOGLE APPS SCRIPT)
            ================================================================ */}
        {activeTab === 'backend' && (
          <form onSubmit={handleSaveBackend} className="space-y-5 text-xs">
            <div className="surface-card p-5 space-y-5">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Mode Sumber Data &amp; Endpoint Google Apps Script
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Saat <strong>Live Google Apps Script</strong> disimpan, seluruh data dummy langsung dibersihkan dan aplikasi hanya menampilkan data asli dari Spreadsheet Anda.
                </p>
              </div>

              {/* 2-Option Direct Click Mode Selector */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {(['mock', 'gas'] as const).map((m) => {
                  const selected = config.mode === m;
                  return (
                    <button
                      key={m}
                      type="button"
                      onClick={() => setConfig((prev) => ({ ...prev, mode: m }))}
                      className="rounded-xl border p-3.5 text-left cursor-pointer transition-all"
                      style={{
                        borderColor: selected ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: selected ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                          {m === 'mock' ? 'Simulasi Lokal (Data Contoh)' : 'Live Google Apps Script (Produksi)'}
                        </span>
                        {selected && <CheckCircle2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />}
                      </div>
                      <p className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {m === 'mock'
                          ? 'Menggunakan data contoh lokal di browser tanpa menghubungi server GAS.'
                          : 'Terhubung penuh ke Google Sheets, Google Drive, Wapisender WA, & Gmail alias.'}
                      </p>
                    </button>
                  );
                })}
              </div>

              <div className="space-y-3.5">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    URL Web App Google Apps Script (<span className="font-mono-code">/exec</span>)
                  </label>
                  <input
                    type="url"
                    value={config.gasEndpointUrl}
                    onChange={(e) => setConfig((prev) => ({ ...prev, gasEndpointUrl: e.target.value }))}
                    placeholder="https://script.google.com/macros/s/AKfycb.../exec"
                    className="w-full rounded-xl border px-3.5 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Admin Token (Opsional — Script Properties <span className="font-mono-code">ADMIN_TOKEN</span>)
                    </label>
                    <div className="relative">
                      <input
                        type={showAdminToken ? 'text' : 'password'}
                        value={config.apiToken}
                        onChange={(e) => setConfig((prev) => ({ ...prev, apiToken: e.target.value }))}
                        placeholder="Kosongkan jika ADMIN_TOKEN belum diset"
                        className="w-full rounded-xl border pl-3.5 pr-9 py-2.5 font-mono-code"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={() => setShowAdminToken((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="Tampilkan atau sembunyikan Admin Token"
                      >
                        {showAdminToken ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      ID Folder Google Drive Lampiran
                    </label>
                    <input
                      type="text"
                      value={config.driveFolderId}
                      onChange={(e) => setConfig((prev) => ({ ...prev, driveFolderId: e.target.value }))}
                      placeholder="1AbCdEfGhIjKlMn..."
                      className="w-full rounded-xl border px-3.5 py-2.5 font-mono-code"
                      style={inputStyle}
                    />
                  </div>
                </div>
              </div>

              {testingGas && (
                <SmartLoader variant="wifi" size="sm" label="Menghubungi endpoint Google Apps Script..." />
              )}

              {gasTestResult && (
                <div
                  className="rounded-xl p-3 text-xs font-medium border flex items-start gap-2"
                  style={{
                    borderColor: gasTestResult.ok ? 'var(--status-success)' : 'var(--status-danger)',
                    color: gasTestResult.ok ? 'var(--status-success)' : 'var(--status-danger)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  {gasTestResult.ok ? (
                    <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="h-4 w-4 shrink-0 mt-0.5" />
                  )}
                  <span>{gasTestResult.message}</span>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex flex-wrap items-center gap-2">
                  <SaveButton
                    type="submit"
                    state={backendSaveState}
                    label={config.mode === 'gas' ? 'Simpan & Aktifkan Data Live' : 'Simpan Pengaturan Backend'}
                    savingLabel="Menyimpan & Sinkron..."
                    savedLabel="Tersimpan!"
                  />
                  <button
                    type="button"
                    onClick={handleTestGas}
                    disabled={testingGas}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <Wifi className="h-3.5 w-3.5" />
                    <span>{testingGas ? 'Menguji...' : 'Tes Ping GAS'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={handleSyncLive}
                    disabled={syncingLive}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-semibold cursor-pointer disabled:opacity-60"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${syncingLive ? 'animate-spin' : ''}`} />
                    <span>{syncingLive ? 'Menyinkronkan...' : 'Tarik Data Live'}</span>
                  </button>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={onClearDummyData}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                    style={{ color: 'var(--status-danger)' }}
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>Bersihkan Data Dummy</span>
                  </button>
                  {!isLiveMode && (
                    <button
                      type="button"
                      onClick={onResetSampleData}
                      className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
                    >
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Muat Ulang Data Contoh</span>
                    </button>
                  )}
                </div>
              </div>
            </div>
          </form>
        )}

        {/* ================================================================
            TAB 2: NOTIFIKASI WHATSAPP (WAPISENDER) & EMAIL RESMI
            ================================================================ */}
        {activeTab === 'notifications' && (
          <div className="space-y-5 text-xs">
            {!isLiveMode && (
              <div
                className="rounded-xl border p-3.5 flex items-start gap-2.5"
                style={{
                  borderColor: 'var(--status-warning)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--status-warning)' }} />
                <div>
                  <div className="font-bold">Saat ini Mode Simulasi Lokal masih aktif.</div>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Pengiriman WhatsApp (Wapisender) dan Email nyata berjalan melalui server Google Apps Script (
                    <span className="font-mono-code">Code.gs</span>). Simpan kredensial di bawah lalu aktifkan{' '}
                    <strong>Live Google Apps Script</strong> di tab <em>Backend &amp; Data Live</em> agar pesan benar-benar terkirim.
                  </p>
                </div>
              </div>
            )}

            <form onSubmit={handleSaveNotifications} className="space-y-5">
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
                {/* Card A: Wapisender WA Gateway */}
                <div className="surface-card p-5 space-y-4">
                  <div className="flex items-center gap-2">
                    <MessageCircle className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    <div>
                      <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        1. Gateway WhatsApp (Wapisender)
                      </h2>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        API Key &amp; Device Key dikirim dalam JSON body Wapisender dan disinkronkan ke Script Properties GAS.
                      </p>
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Base URL Wapisender
                    </label>
                    <input
                      type="url"
                      value={gateway.wapisenderBaseUrl}
                      onChange={(e) => setGateway((g) => ({ ...g, wapisenderBaseUrl: e.target.value }))}
                      placeholder="https://wapisender.id/api"
                      className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                      style={inputStyle}
                    />
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      API Key Wapisender <span className="text-red-500">*</span>
                    </label>
                    <div className="relative">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        value={gateway.wapisenderApiKey || ''}
                        onChange={(e) => setGateway((g) => ({ ...g, wapisenderApiKey: e.target.value }))}
                        placeholder="Tempel API Key asli dari dashboard wapisender.id"
                        className="w-full rounded-xl border pl-3 pr-9 py-2.5 font-mono-code"
                        style={inputStyle}
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((v) => !v)}
                        className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                        aria-label="Tampilkan atau sembunyikan API Key Wapisender"
                      >
                        {showApiKey ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                      </button>
                    </div>
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Otomatis tersimpan ke <span className="font-mono-code">WAPISENDER_API_KEY</span> di Script Properties saat tombol Simpan ditekan.
                    </p>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Device Key Wapisender <span className="text-red-500">*</span>
                    </label>
                    <input
                      type="text"
                      value={gateway.wapisenderDeviceKey}
                      onChange={(e) => setGateway((g) => ({ ...g, wapisenderDeviceKey: e.target.value }))}
                      placeholder="Contoh: 1a2b3c4d..."
                      className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                      style={inputStyle}
                    />
                  </div>
                </div>

                {/* Card B: Official Email Alias */}
                <div className="surface-card p-5 space-y-4">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Mail className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                      <div>
                        <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                          2. Email Resmi &amp; Token Sandi
                        </h2>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          Dikirim melalui GmailApp (Send-As alias terdaftar di akun pemilik GAS).
                        </p>
                      </div>
                    </div>

                    {/* 2-Choice Direct Toggle */}
                    <div
                      className="inline-flex rounded-lg border p-0.5 shrink-0"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                    >
                      {[
                        { val: true, label: 'Aktif' },
                        { val: false, label: 'Nonaktif' },
                      ].map((opt) => (
                        <button
                          key={opt.label}
                          type="button"
                          onClick={() => setGateway((g) => ({ ...g, emailNotificationEnabled: opt.val }))}
                          className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-all"
                          style={{
                            backgroundColor:
                              gateway.emailNotificationEnabled === opt.val
                                ? 'var(--accent-primary)'
                                : 'transparent',
                            color:
                              gateway.emailNotificationEnabled === opt.val
                                ? '#ffffff'
                                : 'var(--text-secondary)',
                          }}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                      Alias Pengirim Email (Gmail Send-As)
                    </label>
                    <input
                      type="email"
                      value={gateway.emailSenderAlias}
                      onChange={(e) => setGateway((g) => ({ ...g, emailSenderAlias: e.target.value }))}
                      placeholder="lajnahdai.dpp@gmail.com"
                      className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                      style={inputStyle}
                    />
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="sm:col-span-2">
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Nama Pengirim Email
                      </label>
                      <input
                        type="text"
                        value={gateway.emailSenderName}
                        onChange={(e) => setGateway((g) => ({ ...g, emailSenderName: e.target.value }))}
                        className="w-full rounded-xl border px-3 py-2.5"
                        style={inputStyle}
                      />
                    </div>
                    <div>
                      <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                        Token (Menit)
                      </label>
                      <input
                        type="number"
                        min={1}
                        max={15}
                        value={gateway.passwordTokenTtlMinutes}
                        onChange={(e) =>
                          setGateway((g) => ({ ...g, passwordTokenTtlMinutes: Number(e.target.value) || 5 }))
                        }
                        className="w-full rounded-xl border px-3 py-2.5 tabular-nums font-bold"
                        style={inputStyle}
                      />
                    </div>
                  </div>

                  <div className="space-y-1.5 pt-1">
                    {[
                      { key: 'notifyEmailOnReport' as const, label: 'Notifikasi WA + Email saat Laporan Diverifikasi / Revisi' },
                      { key: 'notifyEmailOnKafalah' as const, label: 'Notifikasi WA + Email saat Kafalah Tersalurkan' },
                      { key: 'notifyEmailOnLeave' as const, label: 'Notifikasi WA + Email saat Perizinan/Cuti Diputuskan' },
                    ].map((opt) => (
                      <label key={opt.key} className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={gateway[opt.key]}
                          onChange={(e) => setGateway((g) => ({ ...g, [opt.key]: e.target.checked }))}
                        />
                        <span>{opt.label}</span>
                      </label>
                    ))}
                  </div>
                </div>
              </div>

              <div className="flex items-center justify-end">
                <SaveButton
                  type="submit"
                  state={notifSaveState}
                  label="Simpan Pengaturan WA & Email"
                  savingLabel="Menyimpan ke Server..."
                  savedLabel="Tersimpan!"
                />
              </div>
            </form>

            {/* Card C: Live Real Send Diagnostic Panel */}
            <div className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  3. Uji Kirim Nyata (WhatsApp &amp; Email)
                </h2>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Uji pengiriman terpisah atau serentak. Status di bawah menampilkan respons asli dari server Wapisender dan GmailApp (tidak pernah disamarkan).
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Nomor WhatsApp Tujuan Uji
                  </label>
                  <input
                    type="text"
                    value={testWaTarget}
                    onChange={(e) => setTestWaTarget(e.target.value)}
                    placeholder="Contoh: 081234567890 atau 6281234567890"
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Alamat Email Tujuan Uji
                  </label>
                  <input
                    type="email"
                    value={testEmailTarget}
                    onChange={(e) => setTestEmailTarget(e.target.value)}
                    placeholder="email-anda@gmail.com"
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={testingChannel !== null}
                  onClick={() => handleTestNotification('wa')}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <MessageCircle className="h-3.5 w-3.5" />
                  <span>{testingChannel === 'wa' ? 'Mengirim WA...' : 'Tes Kirim WA'}</span>
                </button>
                <button
                  type="button"
                  disabled={testingChannel !== null}
                  onClick={() => handleTestNotification('email')}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Mail className="h-3.5 w-3.5" />
                  <span>{testingChannel === 'email' ? 'Mengirim Email...' : 'Tes Kirim Email'}</span>
                </button>
                <button
                  type="button"
                  disabled={testingChannel !== null}
                  onClick={() => handleTestNotification('both')}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>{testingChannel === 'both' ? 'Mengirim WA + Email...' : 'Tes Kirim WA + Email'}</span>
                </button>
              </div>

              {testingChannel && (
                <SmartLoader
                  variant="percent"
                  size="sm"
                  label="Menghubungi Google Apps Script untuk pengiriman nyata..."
                />
              )}

              {notifTestResult && (
                <div
                  className="rounded-xl border p-4 space-y-2"
                  style={{
                    borderColor: notifTestResult.ok ? 'var(--status-success)' : 'var(--status-danger)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="flex items-center gap-2 font-bold" style={{ color: notifTestResult.ok ? 'var(--status-success)' : 'var(--status-danger)' }}>
                    {notifTestResult.ok ? <CheckCircle2 className="h-4 w-4" /> : <XCircle className="h-4 w-4" />}
                    <span>{notifTestResult.message}</span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1 text-[11px]">
                    <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Status WhatsApp (Wapisender)
                      </div>
                      <div
                        className="mt-0.5 font-medium"
                        style={{
                          color: notifTestResult.waSent
                            ? 'var(--status-success)'
                            : notifTestResult.waError
                            ? 'var(--status-danger)'
                            : 'var(--text-muted)',
                        }}
                      >
                        {notifTestResult.waSent
                          ? 'Terkirim nyata ke WhatsApp'
                          : notifTestResult.waError || 'Tidak dijalankan pada pengujian ini'}
                      </div>
                    </div>
                    <div className="rounded-lg border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Status Email ({notifTestResult.usedAlias || gateway.emailSenderAlias})
                      </div>
                      <div
                        className="mt-0.5 font-medium"
                        style={{
                          color: notifTestResult.emailSent
                            ? 'var(--status-success)'
                            : notifTestResult.emailError
                            ? 'var(--status-danger)'
                            : 'var(--text-muted)',
                        }}
                      >
                        {notifTestResult.emailSent
                          ? `Terkirim nyata via ${notifTestResult.usedAlias || 'Gmail'}`
                          : notifTestResult.emailError || 'Tidak dijalankan pada pengujian ini'}
                      </div>
                    </div>
                  </div>
                </div>
              )}

              {recentNotifications.length > 0 && (
                <div className="pt-3 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Riwayat Pengiriman Notifikasi Terbaru
                  </div>
                  {recentNotifications.map((n) => (
                    <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                      <span style={{ color: 'var(--text-primary)' }}>
                        <strong>{n.category}</strong> · {n.recipientEmail || '-'} / {n.recipientWa || '-'}
                      </span>
                      <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                        {n.timestampWita} · {n.status}
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}

        {/* ================================================================
            TAB 4: SKRIP CODE.GS & 7 SHEET RAMPING
            ================================================================ */}
        {activeTab === 'codegs' && (
          <div className="space-y-5 text-xs">
            {/* Compact 7 Sheets Schema */}
            <div className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Struktur Spreadsheet Ramping ({GOOGLE_SHEETS_SCHEMA_REFERENCE.length} Sheet Terpadu)
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Database disederhanakan menjadi 7 sheet utama (<span className="font-mono-code">SDM</span>,{' '}
                  <span className="font-mono-code">Penempatan</span>, <span className="font-mono-code">Riwayat</span>,{' '}
                  <span className="font-mono-code">LaporanKinerja</span>, <span className="font-mono-code">Kafalah</span>,{' '}
                  <span className="font-mono-code">Perizinan</span>, dan{' '}
                  <span className="font-mono-code">InformasiPublik</span> yang menggabungkan Dokumen, Narahubung, Master Unit, &amp; Identitas/Logo/PWA).
                  Sheet lama seperti <span className="font-mono-code">Users</span>, <span className="font-mono-code">Unit</span>,{' '}
                  <span className="font-mono-code">Dokumen</span>, &amp; <span className="font-mono-code">Narahubung</span> otomatis dimigrasikan oleh{' '}
                  <span className="font-mono-code">setupSheets()</span>.
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {GOOGLE_SHEETS_SCHEMA_REFERENCE.map((sh) => (
                  <div
                    key={sh.sheetName}
                    className="rounded-xl border p-3.5 space-y-1.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="font-bold font-mono-code" style={{ color: 'var(--accent-primary)' }}>
                      {sh.sheetName}
                    </div>
                    <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {sh.purpose}
                    </p>
                    <div className="text-[10px] font-mono-code leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {sh.headers.join(' · ')}
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Code.gs Copy & Preview */}
            <div className="surface-card overflow-hidden">
              <div
                className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Skrip Backend <span className="font-mono-code">Code.gs</span> (Siap Copy-Paste)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Setelah ditempel di Apps Script, jalankan fungsi{' '}
                    <span className="font-mono-code font-semibold">setupSheets()</span> (sekaligus otorisasi Gmail), opsional{' '}
                    <span className="font-mono-code font-semibold">cleanupUnusedSheets()</span>, lalu Deploy New Version.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleCopyCode}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  >
                    {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    <span>{copied ? 'Tersalin' : 'Salin Code.gs'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadTextFile('Code.gs', GAS_CODE_GS_TEMPLATE)}
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Unduh Code.gs</span>
                  </button>
                </div>
              </div>
              <pre
                className="p-5 overflow-x-auto text-[11px] leading-relaxed font-mono-code max-h-[520px]"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
              >
                {GAS_CODE_GS_TEMPLATE}
              </pre>
            </div>
          </div>
        )}
      </SmoothTabPanel>
    </div>
  );
};
