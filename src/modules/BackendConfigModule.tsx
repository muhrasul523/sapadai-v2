import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  ArrowRight,
  Check,
  CheckCircle2,
  Clock,
  Code2,
  Copy,
  Database,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FolderOpen,
  FolderPlus,
  Image as ImageIcon,
  Lock,
  Mail,
  MessageCircle,
  Palette,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sliders,
  Smartphone,
  Sparkles,
  Trash2,
  Unlock,
  Upload,
  Wallet,
  Wifi,
  Wrench,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { BrandMark } from '../components/BrandMark';
import {
  DEFAULT_MAINTENANCE_CONFIG,
  MaintenanceBanner,
  formatWitaEstimateLabel,
  isMaintenanceEffectiveActive,
  normalizeMaintenanceConfig,
  parseWitaDateTimeMs,
} from '../components/MaintenanceNotice';
import { NumericInput } from '../components/NumericInput';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { SmoothTabPanel } from '../components/SmoothTransition';
import { UiExperienceStudioTab } from './UiExperienceStudioTab';
import {
  GAS_CODE_GS_TEMPLATE,
  GOOGLE_SHEETS_SCHEMA_REFERENCE,
} from '../data/gasTemplate';
import { apiService, DEFAULT_DRIVE_FOLDERS } from '../services/apiService';
import {
  DEFAULT_BRANDING,
  OG_BANNER_THEMES,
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
  DriveFolderEntry,
  KafalahTanggunganConfig,
  KinerjaScoringConfig,
  LeaveConfig,
  MaintenanceConfig,
  MenuKey,
  NotificationLogEntry,
  SuperAdminSuiteState,
  ThemeId,
  UiExperienceConfig,
  FontStyleId,
  WaGatewaySettings,
} from '../types/sapadai';
import { downloadTextFile, formatNumberId, formatRupiah } from '../utils/formatters';
import { extractDriveFolderIdFromUrl } from '../utils/kinerjaHelpers';
import { DEFAULT_KAFALAH_TARIFF_CONFIG } from '../utils/kinerjaScoring';
import { DEFAULT_UI_EXPERIENCE_CONFIG } from '../utils/uiExperience';

interface BackendConfigModuleProps {
  suite: SuperAdminSuiteState;
  branding?: AppBrandingSettings;
  onSaveBranding?: (
    next: Partial<AppBrandingSettings>
  ) => Promise<{ branding: AppBrandingSettings; synced: boolean; message: string }>;
  uiExperienceConfig?: UiExperienceConfig;
  onSaveUiExperienceConfig?: (next: UiExperienceConfig) => Promise<boolean>;
  maintenanceConfig?: MaintenanceConfig;
  onSaveMaintenanceConfig?: (next: MaintenanceConfig) => Promise<boolean>;
  openMaintenanceTabNonce?: number;
  onPreviewTheme?: (themeId: ThemeId, paletteId?: string) => void;
  onPreviewFont?: (fontId: FontStyleId | null) => void;
  scoringConfig?: KinerjaScoringConfig;
  onSaveScoringConfig?: (next: KinerjaScoringConfig) => Promise<boolean>;
  savingScoringConfig?: boolean;
  tanggunganConfig?: KafalahTanggunganConfig;
  onSaveTanggunganConfig?: (next: KafalahTanggunganConfig) => Promise<boolean | { ok: boolean; error?: string }>;
  leaveConfig?: LeaveConfig;
  onSaveLeaveConfig?: (next: LeaveConfig) => Promise<boolean | { ok: boolean; error?: string }>;
  onNavigate?: (menu: MenuKey) => void;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onReloadData: () => Promise<void>;
  onResetSuperAdminSuite: () => void;
  onToast: (msg: string) => void;
}

export const BackendConfigModule: React.FC<BackendConfigModuleProps> = ({
  suite,
  branding = DEFAULT_BRANDING,
  onSaveBranding,
  uiExperienceConfig = DEFAULT_UI_EXPERIENCE_CONFIG,
  onSaveUiExperienceConfig,
  maintenanceConfig = DEFAULT_MAINTENANCE_CONFIG,
  onSaveMaintenanceConfig,
  openMaintenanceTabNonce = 0,
  onPreviewTheme,
  onPreviewFont,
  scoringConfig,
  onSaveScoringConfig,
  savingScoringConfig = false,
  onNavigate,
  onUpdateSuite,
  onReloadData,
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

  // Operational settings drafts (Kinerja & Kafalah)
  const effectiveTariff = {
    ...DEFAULT_KAFALAH_TARIFF_CONFIG,
    ...(scoringConfig?.kafalahTariff || {}),
  };
  const [capInput, setCapInput] = useState<string>(() =>
    String(effectiveTariff.batasMaksimalKafalahRp ?? 3500000)
  );
  const [savingCap, setSavingCap] = useState(false);
  const [togglingRule, setTogglingRule] = useState<'verif' | 'rincian' | null>(null);

  useEffect(() => {
    if (scoringConfig?.kafalahTariff) {
      setCapInput(String(scoringConfig.kafalahTariff.batasMaksimalKafalahRp ?? 3500000));
    }
  }, [scoringConfig?.kafalahTariff?.batasMaksimalKafalahRp]);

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
    | 'kinerja_kafalah'
    | 'maintenance'
    | 'ui_experience'
    | 'branding'
    | 'drive'
    | 'backend'
    | 'notifications'
    | 'codegs'
  >('kinerja_kafalah');

  // Super Admin: Pengaturan Mode Pemeliharaan (Maintenance Mode)
  const [draftMaintenance, setDraftMaintenance] = useState<MaintenanceConfig>(() =>
    normalizeMaintenanceConfig(maintenanceConfig)
  );
  const [maintenanceSaveState, setMaintenanceSaveState] = useState<SaveVisualState>('idle');
  const [maintenanceConfirmOpen, setMaintenanceConfirmOpen] = useState(false);

  useEffect(() => {
    setDraftMaintenance(normalizeMaintenanceConfig(maintenanceConfig));
  }, [maintenanceConfig]);

  useEffect(() => {
    if (openMaintenanceTabNonce > 0) {
      setActiveTab('maintenance');
    }
  }, [openMaintenanceTabNonce]);

  const applyQuickMaintenanceEstimate = (addMinutes: number | 'tomorrow_08') => {
    const nowWitaMs = Date.now() + 8 * 60 * 60 * 1000;
    const base = new Date(nowWitaMs);
    let target: Date;
    if (addMinutes === 'tomorrow_08') {
      target = new Date(
        Date.UTC(base.getUTCFullYear(), base.getUTCMonth(), base.getUTCDate() + 1, 8, 0, 0)
      );
    } else {
      target = new Date(nowWitaMs + addMinutes * 60 * 1000);
    }
    const y = target.getUTCFullYear();
    const m = String(target.getUTCMonth() + 1).padStart(2, '0');
    const d = String(target.getUTCDate()).padStart(2, '0');
    const hh = String(target.getUTCHours()).padStart(2, '0');
    const mm = String(target.getUTCMinutes()).padStart(2, '0');
    setDraftMaintenance((prev) => ({
      ...prev,
      estimatedEndAt: `${y}-${m}-${d}T${hh}:${mm}`,
    }));
  };

  const executeSaveMaintenance = async (cfgToSave: MaintenanceConfig) => {
    if (!onSaveMaintenanceConfig) return;
    setMaintenanceSaveState('saving');
    const ok = await onSaveMaintenanceConfig(normalizeMaintenanceConfig(cfgToSave));
    if (ok) {
      setMaintenanceSaveState('saved');
      window.setTimeout(() => setMaintenanceSaveState('idle'), 2000);
    } else {
      setMaintenanceSaveState('idle');
    }
  };

  const handleSaveMaintenance = async () => {
    if (!onSaveMaintenanceConfig) return;
    const normalizedDraft = normalizeMaintenanceConfig(draftMaintenance);
    // Jika mode pemeliharaan aktif dan waktu estimasi diterapkan, tanyakan konfirmasi sebelum menyimpan
    if (normalizedDraft.enabled && normalizedDraft.estimatedEndAt) {
      setMaintenanceConfirmOpen(true);
      return;
    }
    await executeSaveMaintenance(normalizedDraft);
  };

  // Super Admin: Kelola Folder Penyimpanan Google Drive
  const [driveFolders, setDriveFolders] = useState<DriveFolderEntry[]>(() =>
    apiService.getCachedDriveFolders()
  );
  const [loadingDriveFolders, setLoadingDriveFolders] = useState(false);
  const [driveSaveState, setDriveSaveState] = useState<SaveVisualState>('idle');
  const [newFolderLabel, setNewFolderLabel] = useState('');
  const [newFolderKey, setNewFolderKey] = useState('');
  const [newFolderUrl, setNewFolderUrl] = useState('');
  const [newFolderFormat, setNewFolderFormat] = useState('');
  const [newFolderDesc, setNewFolderDesc] = useState('');

  useEffect(() => {
    if (activeTab !== 'drive') return;
    let cancelled = false;
    setLoadingDriveFolders(true);
    void apiService.getDriveFolders().then((res) => {
      if (!cancelled && res.folders.length > 0) {
        setDriveFolders(res.folders);
      }
      if (!cancelled) setLoadingDriveFolders(false);
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  useEffect(() => {
    if (activeTab !== 'branding') return;
    let cancelled = false;
    void apiService.fetchFullBranding().then((full) => {
      if (!cancelled && full && full.ogImageDataUrl) {
        setDraftBranding((prev) => ({
          ...prev,
          ogImageDataUrl: prev.ogImageDataUrl || full.ogImageDataUrl,
        }));
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab]);

  // Visual save button states
  const [backendSaveState, setBackendSaveState] = useState<SaveVisualState>('idle');
  const [notifSaveState, setNotifSaveState] = useState<SaveVisualState>('idle');

  // GAS Ping & Sync
  const [testingGas, setTestingGas] = useState(false);
  const [syncingLive, setSyncingLive] = useState(false);
  const [gasTestResult, setGasTestResult] = useState<{ ok: boolean; message: string } | null>(null);

  // WA / Email Real Test
  const [showApiKey, setShowApiKey] = useState(false);
  const [testingChannel, setTestingChannel] = useState<'wa' | 'email' | 'both' | null>(null);
  const [testEmailTarget, setTestEmailTarget] = useState('');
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

  const handleAutoGenerateOg = async (overrideThemeId?: string) => {
    setGeneratingOg(true);
    try {
      const targetW = Math.max(400, Math.min(2400, Math.round(draftBranding.ogImageWidth || 1200)));
      const targetH = Math.max(300, Math.min(2400, Math.round(draftBranding.ogImageHeight || 630)));
      const nextThemeId = overrideThemeId || draftBranding.ogThemeId || 'wahdah_emerald';
      const nextDraft = {
        ...draftBranding,
        ogThemeId: nextThemeId,
        ogImageWidth: targetW,
        ogImageHeight: targetH,
      };
      const dataUrl = await generateOgPreviewDataUrl(nextDraft);
      if (dataUrl) {
        setDraftBranding((prev) => ({
          ...prev,
          ogThemeId: nextThemeId,
          ogImageDataUrl: dataUrl,
          ogImageWidth: targetW,
          ogImageHeight: targetH,
        }));
        const themeObj = OG_BANNER_THEMES.find((t) => t.id === nextThemeId);
        onToast(
          `Banner preview (${targetW}×${targetH} px${themeObj ? ` · ${themeObj.name}` : ''}) berhasil diperbarui!`
        );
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
    if (!config.gasEndpointUrl.trim()) {
      onToast('Masukkan URL Web App Google Apps Script (/exec) terlebih dahulu.');
      return;
    }

    setBackendSaveState('saving');
    try {
      const savedGas = apiService.saveConfig({
        ...config,
        mode: 'gas',
        gasEndpointUrl: config.gasEndpointUrl.trim(),
        apiToken: '',
        driveFolderId: '',
      });
      setConfig(savedGas);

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
        });
      }
      await onReloadData();
      flashSaved(setBackendSaveState);
      onToast('Konfigurasi Live GAS disimpan & data Spreadsheet berhasil disinkronkan.');
    } catch {
      setBackendSaveState('idle');
      onToast('Gagal menyimpan konfigurasi backend. Periksa koneksi Anda.');
    }
  };

  const handleSaveNotifications = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotifSaveState('saving');
    try {
      const rawApiKey = (gateway.wapisenderApiKey || '').trim();
      const masked = rawApiKey
        ? `${rawApiKey.slice(0, 4)}••••${rawApiKey.slice(-4)}`
        : gateway.wapisenderApiKeyMasked || 'Belum diatur';

      const safeGatewayForClient: WaGatewaySettings = {
        ...gateway,
        wapisenderBaseUrl: (gateway.wapisenderBaseUrl || 'https://wapisender.id/api').trim(),
        // Jangan pernah simpan API Key asli di state/localStorage browser
        wapisenderApiKey: '',
        wapisenderApiKeyMasked: masked,
        wapisenderDeviceKey: (gateway.wapisenderDeviceKey || '').trim(),
        emailSenderAlias: (gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS).trim(),
        emailSenderName: (gateway.emailSenderName || DEFAULT_SENDER_NAME).trim(),
      };

      // Simpan langsung ke Script Properties Code.gs jika URL GAS sudah dikonfigurasi
      const activeCfg = apiService.getConfig();
      if (activeCfg.gasEndpointUrl) {
        const pushRes = await apiService.saveGatewayConfigToGas({
          wapisenderBaseUrl: safeGatewayForClient.wapisenderBaseUrl,
          wapisenderApiKey: rawApiKey || undefined,
          wapisenderDeviceKey: safeGatewayForClient.wapisenderDeviceKey,
          emailSenderAlias: safeGatewayForClient.emailSenderAlias,
          emailSenderName: safeGatewayForClient.emailSenderName,
        });
        if (!pushRes.ok) {
          setNotifSaveState('idle');
          onToast(`Gagal sinkronisasi ke Script Properties GAS: ${pushRes.message}`);
          return;
        }
        setGateway(safeGatewayForClient);
        onUpdateSuite((prev) => ({
          ...prev,
          gateway: { ...prev.gateway, ...safeGatewayForClient },
        }));
        flashSaved(setNotifSaveState);
        onToast('Pengaturan Wapisender & Email resmi tersimpan aman di Script Properties server Code.gs.');
      } else {
        setNotifSaveState('idle');
        onToast('Isi URL Web App GAS di tab Backend & Data Live untuk menyimpan ke server.');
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

    if (!activeCfg.gasEndpointUrl) {
      onToast('URL Web App GAS belum diatur — lengkapi URL di tab Backend & Data Live untuk kirim WA/Email nyata.');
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

  const handleUpdateDriveFolderField = (
    key: string,
    field: keyof DriveFolderEntry,
    value: string | boolean
  ) => {
    setDriveFolders((prev) =>
      prev.map((item) => {
        if (item.key !== key) return item;
        if (field === 'folderUrl') {
          const rawUrl = String(value);
          const extracted = extractDriveFolderIdFromUrl(rawUrl);
          return {
            ...item,
            folderUrl: rawUrl,
            folderId: extracted || item.folderId,
          };
        }
        return { ...item, [field]: value };
      })
    );
  };

  const handleAddCustomDriveFolder = () => {
    const label = newFolderLabel.trim();
    if (!label) {
      onToast('Isi nama folder terlebih dahulu.');
      return;
    }
    const rawKey = (newFolderKey.trim() || label)
      .toLowerCase()
      .replace(/[^a-z0-9_]+/g, '_')
      .replace(/^_|_$/g, '');
    if (!rawKey) {
      onToast('Kunci folder tidak valid.');
      return;
    }
    if (driveFolders.some((f) => f.key === rawKey)) {
      onToast(`Kunci folder "${rawKey}" sudah terdaftar. Gunakan nama/kunci lain.`);
      return;
    }
    const fid = extractDriveFolderIdFromUrl(newFolderUrl);
    if (!fid) {
      onToast('Tempelkan tautan folder Google Drive atau ID folder yang valid.');
      return;
    }
    const entry: DriveFolderEntry = {
      key: rawKey,
      label,
      folderId: fid,
      folderUrl: `https://drive.google.com/drive/folders/${fid}?usp=drive_link`,
      role: 'formatted',
      namingFormat: newFolderFormat.trim() || '<KATEGORI> - <ID_DAI> - <NAMA_DAI>.<ext>',
      description: newFolderDesc.trim() || `Folder salinan terformat untuk ${label}.`,
      isSystem: false,
      active: true,
    };
    setDriveFolders((prev) => [...prev, entry]);
    setNewFolderLabel('');
    setNewFolderKey('');
    setNewFolderUrl('');
    setNewFolderFormat('');
    setNewFolderDesc('');
    onToast(`Folder "${label}" ditambahkan. Klik Simpan Semua Folder untuk menerapkannya.`);
  };

  const handleRemoveCustomDriveFolder = (key: string) => {
    setDriveFolders((prev) => prev.filter((f) => f.isSystem || f.key !== key));
  };

  const handleResetDefaultDriveFolders = () => {
    setDriveFolders(DEFAULT_DRIVE_FOLDERS);
    onToast('Daftar folder dikembalikan ke bawaan (Draf, Foto KTP/Wajah, Persetujuan Pimpinan). Klik Simpan untuk menerapkan.');
  };

  const handleSaveDriveFolders = async (e: React.FormEvent) => {
    e.preventDefault();
    const invalid = driveFolders.find((f) => !extractDriveFolderIdFromUrl(f.folderUrl || f.folderId));
    if (invalid) {
      onToast(`Tautan/ID Google Drive untuk "${invalid.label}" belum valid.`);
      return;
    }
    setDriveSaveState('saving');
    const normalized = driveFolders.map((f) => {
      const fid = extractDriveFolderIdFromUrl(f.folderUrl || f.folderId);
      return {
        ...f,
        folderId: fid,
        folderUrl: `https://drive.google.com/drive/folders/${fid}?usp=drive_link`,
      };
    });
    const res = await apiService.saveDriveFolders(normalized);
    if (res.ok) {
      setDriveFolders(res.folders);
      flashSaved(setDriveSaveState);
      onToast('Seluruh konfigurasi folder Google Drive berhasil disimpan & disinkronkan.');
    } else {
      setDriveSaveState('idle');
      onToast(res.error || 'Gagal menyimpan konfigurasi folder Drive.');
    }
  };

  const handleToggleRequireVerified = async () => {
    if (!scoringConfig || !onSaveScoringConfig) return;
    const nextVal = !Boolean(effectiveTariff.requireVerifiedForNilaiAndKafalah);
    setTogglingRule('verif');
    try {
      const ok = await onSaveScoringConfig({
        ...scoringConfig,
        kafalahTariff: {
          ...effectiveTariff,
          requireVerifiedForNilaiAndKafalah: nextVal,
        },
      });
      if (ok) {
        onToast(
          nextVal
            ? 'Aturan Wajib Verifikasi aktif: laporan belum diverifikasi tidak menampilkan Nilai & Kafalah.'
            : 'Aturan Wajib Verifikasi dimatikan: nilai sementara tetap tampil meski belum diverifikasi.'
        );
      }
    } finally {
      setTogglingRule(null);
    }
  };

  const handleToggleShowRincian = async () => {
    if (!scoringConfig || !onSaveScoringConfig) return;
    const nextVal = !Boolean(effectiveTariff.showRincianKafalahToDai);
    setTogglingRule('rincian');
    try {
      const ok = await onSaveScoringConfig({
        ...scoringConfig,
        kafalahTariff: {
          ...effectiveTariff,
          showRincianKafalahToDai: nextVal,
        },
      });
      if (ok) {
        onToast(
          nextVal
            ? 'Rincian komponen kafalah sekarang ditampilkan di akun Dai / Daiyah.'
            : 'Rincian komponen kafalah disembunyikan di akun Dai / Daiyah.'
        );
      }
    } finally {
      setTogglingRule(null);
    }
  };

  const handleSaveCap = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!scoringConfig || !onSaveScoringConfig) return;
    const parsed = Math.max(0, Math.round(Number(String(capInput).replace(/[^\d]/g, '')) || 0));
    setSavingCap(true);
    try {
      const ok = await onSaveScoringConfig({
        ...scoringConfig,
        kafalahTariff: {
          ...effectiveTariff,
          batasMaksimalKafalahRp: parsed,
        },
      });
      if (ok) {
        onToast(
          parsed > 0
            ? `Batas maksimal kafalah disimpan: ${formatRupiah(parsed)}.`
            : 'Batas maksimal kafalah dinonaktifkan (tanpa batas).'
        );
      }
    } finally {
      setSavingCap(false);
    }
  };

  const inputStyle = {
    backgroundColor: 'var(--bg-surface-muted)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  const recentNotifications: NotificationLogEntry[] = (suite.notificationLogs || []).slice(0, 5);
  const hasGasEndpoint = Boolean(config.gasEndpointUrl.trim());

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Pengaturan Sistem
          </h1>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Pusat pengaturan sistem: aturan Kinerja &amp; Kafalah, Tampilan/PWA, Folder Drive, Gateway WA &amp; Email, dan <span className="font-mono-code font-semibold">Code.gs</span>. (Pengaturan Tanggungan ada di menu Tanggungan Kafalah &amp; Pengaturan Perizinan ada di menu Perizinan.)
          </p>
        </div>

        <span
          className="inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs font-bold self-start sm:self-center shrink-0 whitespace-nowrap"
          style={{
            borderColor: hasGasEndpoint ? 'var(--status-success)' : 'var(--border-subtle)',
            backgroundColor: hasGasEndpoint ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            color: hasGasEndpoint ? 'var(--accent-primary)' : 'var(--text-secondary)',
          }}
        >
          <span
            className="h-2 w-2 rounded-full"
            style={{ backgroundColor: hasGasEndpoint ? 'var(--status-success)' : 'var(--text-muted)' }}
          />
          {hasGasEndpoint ? 'Live GAS Terhubung' : 'URL GAS Belum Diatur'}
        </span>
      </div>

      {/* Category Tabs — Grouped Operational & System Settings */}
      <div
        className="flex flex-wrap items-center gap-1 p-1 rounded-xl border max-w-full"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {[
          { id: 'kinerja_kafalah' as const, label: 'Kinerja & Kafalah', icon: Wallet },
          { id: 'maintenance' as const, label: 'Mode Pemeliharaan', icon: Wrench, badge: isMaintenanceEffectiveActive(maintenanceConfig) ? 'AKTIF' : undefined },
          { id: 'ui_experience' as const, label: 'Tema, Font & Efek Tampilan', icon: Sparkles },
          { id: 'branding' as const, label: 'Identitas & Logo', icon: Palette },
          { id: 'drive' as const, label: 'Folder Drive', icon: FolderOpen },
          { id: 'backend' as const, label: 'Koneksi Layanan', icon: Database },
          { id: 'notifications' as const, label: 'WA & Email', icon: Mail },
          { id: 'codegs' as const, label: 'Skrip Code.gs', icon: Code2 },
        ].map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.id;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
              style={{
                backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.label}</span>
              {'badge' in t && t.badge && (
                <span className="ml-1 px-1.5 py-0.5 rounded-full text-[10px] font-extrabold bg-amber-500 text-white leading-none">
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      <SmoothTabPanel tabKey={activeTab}>
        {/* ================================================================
            TAB MODE PEMELIHARAAN (MAINTENANCE MODE — KHUSUS SUPER ADMIN)
            ================================================================ */}
        {activeTab === 'maintenance' && (
          <div className="space-y-5">
            <div
              className="rounded-2xl border p-4 sm:p-6 shadow-xs space-y-5"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: draftMaintenance.enabled ? '#f59e0b' : 'var(--border-subtle)',
              }}
            >
              {/* Status & Saklar Utama */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-start gap-3">
                  <div
                    className={`w-11 h-11 rounded-2xl flex items-center justify-center shrink-0 ${
                      draftMaintenance.enabled
                        ? 'bg-amber-500 text-white'
                        : 'bg-slate-100 text-slate-600'
                    }`}
                  >
                    <Wrench className="w-5 h-5" />
                  </div>
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      <h2 className="text-base sm:text-lg font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        Pengaturan Mode Pemeliharaan
                      </h2>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                          draftMaintenance.enabled
                            ? 'bg-amber-100 text-amber-900 border-amber-300'
                            : 'bg-emerald-50 text-emerald-800 border-emerald-200'
                        }`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            draftMaintenance.enabled ? 'bg-amber-600' : 'bg-emerald-600'
                          }`}
                        />
                        {draftMaintenance.enabled ? 'Pemeliharaan Aktif' : 'Aplikasi Berjalan Normal'}
                      </span>
                    </div>
                    <p className="text-xs mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Aktifkan saat sedang melakukan perbaikan atau pembaruan aplikasi. Akun <strong>Super Admin</strong> tetap dapat masuk dan mengelola aplikasi secara penuh.
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setDraftMaintenance((prev) => ({ ...prev, enabled: !prev.enabled }))
                  }
                  className={`inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl text-xs sm:text-sm font-bold border transition-all cursor-pointer shrink-0 ${
                    draftMaintenance.enabled
                      ? 'bg-amber-600 hover:bg-amber-700 text-white border-amber-700'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-800 border-slate-300'
                  }`}
                >
                  {draftMaintenance.enabled ? (
                    <>
                      <Unlock className="w-4 h-4" />
                      <span>Matikan Pemeliharaan</span>
                    </>
                  ) : (
                    <>
                      <Lock className="w-4 h-4" />
                      <span>Aktifkan Pemeliharaan</span>
                    </>
                  )}
                </button>
              </div>

              {/* Pilihan 2 Jenis Mode Pemeliharaan */}
              <div className="space-y-2.5">
                <label className="block text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Pilih Jenis Pembatasan
                </label>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() =>
                      setDraftMaintenance((prev) => ({ ...prev, mode: 'block_login' }))
                    }
                    className={`text-left rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                      draftMaintenance.mode === 'block_login'
                        ? 'border-rose-500 bg-rose-50/70 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          draftMaintenance.mode === 'block_login'
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Lock className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            1. Tutup Akses Login
                          </span>
                          {draftMaintenance.mode === 'block_login' && (
                            <CheckCircle2 className="w-4 h-4 text-rose-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Seluruh pengguna selain Super Admin <strong>tidak bisa masuk sama sekali</strong>. Pengguna yang sedang membuka aplikasi langsung melihat layar pemberitahuan pemeliharaan.
                        </p>
                      </div>
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() =>
                      setDraftMaintenance((prev) => ({ ...prev, mode: 'read_only' }))
                    }
                    className={`text-left rounded-2xl border-2 p-4 transition-all cursor-pointer ${
                      draftMaintenance.mode === 'read_only'
                        ? 'border-amber-500 bg-amber-50/70 shadow-xs'
                        : 'border-slate-200 hover:border-slate-300 bg-white'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      <div
                        className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${
                          draftMaintenance.mode === 'read_only'
                            ? 'bg-amber-500 text-white'
                            : 'bg-slate-100 text-slate-600'
                        }`}
                      >
                        <Eye className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="text-sm font-extrabold text-slate-900">
                            2. Boleh Masuk — Mode Baca Saja
                          </span>
                          {draftMaintenance.mode === 'read_only' && (
                            <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                          )}
                        </div>
                        <p className="text-xs text-slate-600 mt-1 leading-relaxed">
                          Pengguna tetap dapat masuk dan melihat data, namun <strong>tidak bisa mengedit atau mengisi data apa pun</strong> di seluruh menu, disertai pemberitahuan jelas di Beranda.
                        </p>
                      </div>
                    </div>
                  </button>
                </div>
              </div>

              {/* Judul, Pesan & Estimasi Waktu Selesai */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                <div className="space-y-3">
                  <div>
                    <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Judul Pemberitahuan
                    </label>
                    <input
                      type="text"
                      value={draftMaintenance.title}
                      onChange={(e) =>
                        setDraftMaintenance((prev) => ({ ...prev, title: e.target.value }))
                      }
                      placeholder="Contoh: Aplikasi Sedang dalam Pemeliharaan"
                      className="w-full rounded-xl border px-3.5 py-2.5 text-sm"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                      Pesan untuk Pengguna
                    </label>
                    <textarea
                      rows={4}
                      value={draftMaintenance.message}
                      onChange={(e) =>
                        setDraftMaintenance((prev) => ({ ...prev, message: e.target.value }))
                      }
                      placeholder="Sampaikan informasi pemeliharaan dengan bahasa yang ramah dan mudah dipahami..."
                      className="w-full rounded-xl border px-3.5 py-2.5 text-sm leading-relaxed"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                  </div>
                </div>

                <div className="space-y-3">
                  <div>
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        Estimasi Waktu Selesai — WITA (Opsional)
                      </label>
                      {draftMaintenance.estimatedEndAt && (
                        <button
                          type="button"
                          onClick={() =>
                            setDraftMaintenance((prev) => ({ ...prev, estimatedEndAt: '' }))
                          }
                          className="text-[11px] font-bold text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          Kosongkan Estimasi
                        </button>
                      )}
                    </div>
                    <input
                      type="datetime-local"
                      value={draftMaintenance.estimatedEndAt}
                      onChange={(e) =>
                        setDraftMaintenance((prev) => ({
                          ...prev,
                          estimatedEndAt: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border px-3.5 py-2.5 text-sm tabular-nums"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-primary)',
                      }}
                    />
                    <p className="text-[11px] mt-1.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Jika diisi, pengguna akan melihat <strong>hitung mundur (countdown)</strong> otomatis baik di HP maupun laptop. Biarkan kosong jika waktu selesai belum dapat dipastikan.
                    </p>
                  </div>

                  <div>
                    <div className="text-[11px] font-bold mb-1.5" style={{ color: 'var(--text-secondary)' }}>
                      Pilih Cepat Estimasi (WITA):
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {[
                        { label: '+30 Menit', val: 30 as const },
                        { label: '+1 Jam', val: 60 as const },
                        { label: '+2 Jam', val: 120 as const },
                        { label: '+4 Jam', val: 240 as const },
                        { label: 'Besok 08:00', val: 'tomorrow_08' as const },
                      ].map((p) => (
                        <button
                          key={p.label}
                          type="button"
                          onClick={() => applyQuickMaintenanceEstimate(p.val)}
                          className="px-2.5 py-1.5 rounded-lg border text-xs font-semibold hover:bg-slate-100 transition-colors cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>
                  {draftMaintenance.estimatedEndAt && (
                    <div
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      <div className="text-[11px] font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        Saat Waktu Estimasi Habis:
                      </div>
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraftMaintenance((prev) => ({
                              ...prev,
                              afterEstimateAction: 'auto_open',
                            }))
                          }
                          className={`text-left rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer ${
                            draftMaintenance.afterEstimateAction === 'auto_open'
                              ? 'border-emerald-500 bg-emerald-50/90 text-emerald-950 font-bold'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <Unlock className="w-3.5 h-3.5 shrink-0 text-emerald-600" />
                            <span>Terbuka Otomatis</span>
                          </div>
                          <p className="text-[10px] font-normal text-slate-600 mt-0.5 leading-snug">
                            Pemeliharaan langsung selesai saat waktu habis.
                          </p>
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setDraftMaintenance((prev) => ({
                              ...prev,
                              afterEstimateAction: 'keep_locked',
                            }))
                          }
                          className={`text-left rounded-xl border px-3 py-2 text-xs transition-all cursor-pointer ${
                            draftMaintenance.afterEstimateAction !== 'auto_open'
                              ? 'border-amber-500 bg-amber-50/90 text-amber-950 font-bold'
                              : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                          }`}
                        >
                          <div className="flex items-center gap-1.5">
                            <Lock className="w-3.5 h-3.5 shrink-0 text-amber-600" />
                            <span>Tetap Lanjut Terkunci</span>
                          </div>
                          <p className="text-[10px] font-normal text-slate-600 mt-0.5 leading-snug">
                            Tetap maintenance sampai Anda matikan manual.
                          </p>
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Pratinjau Langsung Tampilan Pengguna */}
              <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Pratinjau Pemberitahuan yang Dilihat Pengguna (HP &amp; Laptop)
                </div>
                <MaintenanceBanner
                  config={{ ...draftMaintenance, enabled: true }}
                  variant="beranda"
                  isPreview
                />
              </div>

              {/* Tombol Simpan */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  {maintenanceConfig.updatedAt
                    ? `Terakhir diperbarui: ${maintenanceConfig.updatedAt} oleh ${maintenanceConfig.updatedBy || 'Super Admin'}`
                    : 'Perubahan akan langsung berlaku untuk semua perangkat setelah disimpan.'}
                </div>
                <SaveButton
                  state={maintenanceSaveState}
                  onClick={handleSaveMaintenance}
                  label="Simpan Pengaturan Pemeliharaan"
                  savingLabel="Menyimpan..."
                  savedLabel="Tersimpan!"
                />
              </div>
            </div>
          </div>
        )}

        {/* ================================================================
            TAB UI EXPERIENCE: TEMA MULTI-GAYA, SIDEBAR, LOADING, TOMBOL & TOGGLE
            ================================================================ */}
        {activeTab === 'ui_experience' && (
          <UiExperienceStudioTab
            uiConfig={uiExperienceConfig}
            onSaveUiConfig={async (next) => {
              if (!onSaveUiExperienceConfig) return false;
              return onSaveUiExperienceConfig(next);
            }}
            onPreviewTheme={onPreviewTheme}
            onPreviewFont={onPreviewFont}
            onToast={onToast}
          />
        )}

        {/* ================================================================
            TAB 1: PENGATURAN KINERJA & KAFALAH (TERPUSAT)
            ================================================================ */}
        {activeTab === 'kinerja_kafalah' && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Aturan Wajib Verifikasi Laporan */}
              <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Wajib Verifikasi Laporan
                    </h2>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Jika aktif, laporan yang <strong>belum diverifikasi (Diterima)</strong> tidak akan menampilkan <strong>Nilai Kinerja</strong> maupun <strong>Nilai Kafalah</strong> di seluruh menu.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Status: <strong style={{ color: effectiveTariff.requireVerifiedForNilaiAndKafalah ? '#047857' : 'var(--text-primary)' }}>
                      {effectiveTariff.requireVerifiedForNilaiAndKafalah ? 'Aktif (Wajib Diterima)' : 'Nonaktif'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={savingScoringConfig || togglingRule === 'verif' || !onSaveScoringConfig}
                    onClick={handleToggleRequireVerified}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition whitespace-nowrap disabled:opacity-60 ${
                      effectiveTariff.requireVerifiedForNilaiAndKafalah
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {effectiveTariff.requireVerifiedForNilaiAndKafalah ? <Lock className="h-3.5 w-3.5" /> : <Unlock className="h-3.5 w-3.5" />}
                    <span>{togglingRule === 'verif' ? 'Menyimpan...' : effectiveTariff.requireVerifiedForNilaiAndKafalah ? 'Aktif' : 'Aktifkan'}</span>
                  </button>
                </div>
              </div>

              {/* Visibilitas Rincian Kafalah di Akun Dai / Daiyah */}
              <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-4">
                <div className="space-y-1.5">
                  <div className="flex items-center gap-2">
                    {effectiveTariff.showRincianKafalahToDai ? (
                      <Eye className="h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <EyeOff className="h-4 w-4 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    )}
                    <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Rincian Kafalah di Akun Dai / Daiyah
                    </h2>
                  </div>
                  <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                    Jika disembunyikan, Dai/Daiyah hanya melihat Total Kafalah, Tanggungan DPW/DPD, Persaudaraan, Tanggungan Lajnah Dai, serta status penyaluran.
                  </p>
                </div>
                <div className="flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Status: <strong style={{ color: effectiveTariff.showRincianKafalahToDai ? '#047857' : 'var(--text-primary)' }}>
                      {effectiveTariff.showRincianKafalahToDai ? 'Tampil ke Dai' : 'Disembunyikan'}
                    </strong>
                  </span>
                  <button
                    type="button"
                    disabled={savingScoringConfig || togglingRule === 'rincian' || !onSaveScoringConfig}
                    onClick={handleToggleShowRincian}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition whitespace-nowrap disabled:opacity-60 ${
                      effectiveTariff.showRincianKafalahToDai
                        ? 'bg-emerald-600 hover:bg-emerald-700 text-white border-emerald-700'
                        : 'bg-white dark:bg-slate-800 hover:bg-slate-50 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-100 border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {effectiveTariff.showRincianKafalahToDai ? <Eye className="h-3.5 w-3.5" /> : <EyeOff className="h-3.5 w-3.5" />}
                    <span>{togglingRule === 'rincian' ? 'Menyimpan...' : effectiveTariff.showRincianKafalahToDai ? 'Tampil' : 'Tampilkan'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {/* Batas Maksimal Kafalah */}
              <form onSubmit={handleSaveCap} className="surface-card p-4 sm:p-5 space-y-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Wallet className="h-4 w-4 shrink-0 text-amber-600" />
                    <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Batasan Maksimal Kafalah Bulanan
                    </h2>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Plafon tertinggi kafalah per bulan sebelum potongan izin. Isi <code>0</code> untuk tanpa batasan.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2">
                  <div className="relative flex-1">
                    <span className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold" style={{ color: 'var(--text-muted)' }}>
                      Rp
                    </span>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={formatNumberId(Number(String(capInput).replace(/[^\d]/g, '')) || 0)}
                      onChange={(e) => setCapInput(e.target.value.replace(/[^\d]/g, ''))}
                      className="input-field w-full pl-9 pr-3 py-2 text-xs font-bold tabular-nums"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={savingCap || savingScoringConfig || !onSaveScoringConfig}
                    className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer whitespace-nowrap disabled:opacity-60"
                  >
                    <Save className="h-3.5 w-3.5" />
                    <span>{savingCap ? 'Menyimpan...' : 'Simpan Batas'}</span>
                  </button>
                </div>
              </form>

              {/* Shortcut ke Bobot & Tarif Lengkap */}
              <div className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <Sliders className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                    <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Bobot, Level, Bonus KUD &amp; Tarif Lengkap
                    </h2>
                  </div>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Atur bobot indikator kinerja, 4 level kinerja, kafalah pokok, tarif per poin, bonus KUD, tunjangan amanah, wilayah (38+ provinsi), dan keluarga.
                  </p>
                </div>
                {onNavigate && (
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      onClick={() => onNavigate('bobot_kinerja')}
                      className="btn-secondary inline-flex items-center gap-1.5 text-xs font-bold"
                    >
                      <span>Buka Bobot &amp; Tarif Kafalah</span>
                      <ArrowRight className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Tab Tanggungan dipindahkan ke menu Tanggungan Kafalah & Tab Perizinan dipindahkan ke menu Perizinan */}

        {/* ================================================================
            TAB DRIVE: KELOLA FOLDER PENYIMPANAN GOOGLE DRIVE (SUPER ADMIN)
            ================================================================ */}
        {activeTab === 'drive' && (
          <form onSubmit={handleSaveDriveFolders} className="space-y-5 text-xs">
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h2 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                    <FolderOpen className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                    <span>Manajemen Folder Penyimpanan Google Drive</span>
                  </h2>
                  <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
                    Setiap berkas yang diunggah akan disimpan <strong>2 kali secara otomatis</strong>: berkas asli tanpa kompresi di folder <strong>Draf</strong>, dan salinan dengan nama file terformat rapi ke folder kategori tujuannya.
                  </p>
                </div>
                <div className="flex items-center gap-2 self-start sm:self-center">
                  <button
                    type="button"
                    onClick={handleResetDefaultDriveFolders}
                    className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span>Bawaan</span>
                  </button>
                  <SaveButton
                    type="submit"
                    state={driveSaveState}
                    label="Simpan Semua Folder"
                    savingLabel="Menyimpan..."
                    savedLabel="Tersimpan!"
                    className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
                  />
                </div>
              </div>

              {loadingDriveFolders ? (
                <SmartLoader
                  variant="wifi"
                  size="sm"
                  label="Memuat konfigurasi folder Google Drive..."
                />
              ) : (
                <div className="space-y-3">
                  {driveFolders.map((folder) => {
                    const extractedId = extractDriveFolderIdFromUrl(folder.folderUrl || folder.folderId);
                    const isDraf = folder.key === 'draf' || folder.role === 'draf';
                    return (
                      <div
                        key={folder.key}
                        className="rounded-xl border p-4 space-y-3"
                        style={{
                          borderColor: isDraf ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: isDraf ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                        }}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 flex-wrap">
                            <span
                              className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-[11px] font-bold"
                              style={{
                                backgroundColor: isDraf ? 'var(--accent-primary)' : 'var(--bg-surface)',
                                color: isDraf ? '#ffffff' : 'var(--accent-primary)',
                              }}
                            >
                              <FolderOpen className="h-3 w-3" />
                              <span>{isDraf ? 'FOLDER DRAF (ASLI)' : 'FOLDER SALINAN TERFORMAT'}</span>
                            </span>
                            <span className="font-mono-code text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                              key: {folder.key}
                            </span>
                            {folder.isSystem && (
                              <span
                                className="rounded-md px-2 py-0.5 text-[10px] font-semibold"
                                style={{
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--text-secondary)',
                                }}
                              >
                                Folder Inti
                              </span>
                            )}
                          </div>

                          <div className="flex items-center gap-2">
                            {extractedId && (
                              <a
                                href={`https://drive.google.com/drive/folders/${extractedId}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:opacity-90"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  backgroundColor: 'var(--bg-surface)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                <ExternalLink className="h-3 w-3" />
                                <span>Buka Folder</span>
                              </a>
                            )}
                            {!folder.isSystem && (
                              <button
                                type="button"
                                onClick={() => handleRemoveCustomDriveFolder(folder.key)}
                                className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                                title="Hapus folder kustom"
                              >
                                <Trash2 className="h-3 w-3" />
                                <span>Hapus</span>
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                          <div>
                            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                              Nama Folder / Kegunaan
                            </label>
                            <input
                              type="text"
                              value={folder.label}
                              onChange={(e) => handleUpdateDriveFolderField(folder.key, 'label', e.target.value)}
                              className="w-full rounded-xl border px-3 py-2 text-xs font-medium"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                              Link Folder Google Drive atau ID Folder
                            </label>
                            <input
                              type="text"
                              value={folder.folderUrl}
                              onChange={(e) => handleUpdateDriveFolderField(folder.key, 'folderUrl', e.target.value)}
                              placeholder="https://drive.google.com/drive/folders/..."
                              className="w-full rounded-xl border px-3 py-2 text-xs font-mono-code"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: extractedId ? 'var(--border-subtle)' : '#ef4444',
                                color: 'var(--text-primary)',
                              }}
                            />
                            <div className="mt-1 flex items-center gap-1.5 text-[10px]">
                              {extractedId ? (
                                <span style={{ color: 'var(--status-success)' }}>
                                  ID Folder terdeteksi: <strong className="font-mono-code">{extractedId}</strong>
                                </span>
                              ) : (
                                <span className="text-red-500 font-semibold">
                                  Link/ID Google Drive belum valid.
                                </span>
                              )}
                            </div>
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                              Format Penamaan File
                            </label>
                            <input
                              type="text"
                              value={folder.namingFormat}
                              onChange={(e) => handleUpdateDriveFolderField(folder.key, 'namingFormat', e.target.value)}
                              className="w-full rounded-xl border px-3 py-2 text-xs font-mono-code"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          </div>

                          <div>
                            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                              Keterangan
                            </label>
                            <input
                              type="text"
                              value={folder.description}
                              onChange={(e) => handleUpdateDriveFolderField(folder.key, 'description', e.target.value)}
                              className="w-full rounded-xl border px-3 py-2 text-xs"
                              style={{
                                backgroundColor: 'var(--bg-surface)',
                                borderColor: 'var(--border-subtle)',
                                color: 'var(--text-primary)',
                              }}
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Tambah Folder Baru untuk Pengembangan Fitur Mendatang */}
            <div className="surface-card p-5 space-y-4">
              <div>
                <h3 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <FolderPlus className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <span>Tambah Folder Kategori Baru</span>
                </h3>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Siapkan folder tujuan baru seiring bertambahnya fitur aplikasi (mis. SK Penempatan, Bukti Kafalah, Surat Izin/Cuti, atau Dokumen Kurikulum).
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Nama Folder *
                  </label>
                  <input
                    type="text"
                    value={newFolderLabel}
                    onChange={(e) => setNewFolderLabel(e.target.value)}
                    placeholder="Contoh: Arsip SK Penempatan"
                    className="w-full rounded-xl border px-3 py-2 text-xs"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Kunci Folder (opsional, otomatis dari nama)
                  </label>
                  <input
                    type="text"
                    value={newFolderKey}
                    onChange={(e) => setNewFolderKey(e.target.value)}
                    placeholder="Contoh: sk_penempatan"
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div className="md:col-span-2">
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Link Folder Google Drive atau ID Folder *
                  </label>
                  <input
                    type="text"
                    value={newFolderUrl}
                    onChange={(e) => setNewFolderUrl(e.target.value)}
                    placeholder="https://drive.google.com/drive/folders/..."
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Pola Penamaan File
                  </label>
                  <input
                    type="text"
                    value={newFolderFormat}
                    onChange={(e) => setNewFolderFormat(e.target.value)}
                    placeholder="SK - <TAHUN> - <ID_DAI> - <NAMA_DAI>.pdf"
                    className="w-full rounded-xl border px-3 py-2 text-xs font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Keterangan Singkat
                  </label>
                  <input
                    type="text"
                    value={newFolderDesc}
                    onChange={(e) => setNewFolderDesc(e.target.value)}
                    placeholder="Digunakan untuk menyimpan salinan SK resmi"
                    className="w-full rounded-xl border px-3 py-2 text-xs"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={handleAddCustomDriveFolder}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-4 py-2 text-xs font-bold cursor-pointer"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>Tambahkan ke Daftar</span>
                </button>
              </div>
            </div>
          </form>
        )}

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
                    onClick={() => handleAutoGenerateOg()}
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

              {/* Multi-Theme Visual Selector for WhatsApp Link Preview */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    <Palette className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    <span>Pilih Gaya &amp; Tema Tampilan Preview ({OG_BANNER_THEMES.length} Opsi)</span>
                  </div>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Klik salah satu gaya untuk langsung mengganti tampilan banner
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                  {OG_BANNER_THEMES.map((themeOpt) => {
                    const active = (draftBranding.ogThemeId || 'wahdah_emerald') === themeOpt.id;
                    return (
                      <button
                        key={themeOpt.id}
                        type="button"
                        disabled={generatingOg}
                        onClick={() => handleAutoGenerateOg(themeOpt.id)}
                        className="group rounded-xl border p-2 text-left transition-all cursor-pointer disabled:opacity-60 hover:scale-[1.01]"
                        style={{
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                          boxShadow: active ? '0 0 0 1px var(--accent-primary)' : undefined,
                        }}
                      >
                        <div
                          className="h-8 w-full rounded-lg mb-1.5 relative overflow-hidden border"
                          style={{
                            background: `linear-gradient(135deg, ${themeOpt.swatches[0]} 0%, ${themeOpt.swatches[1]} 65%, ${themeOpt.swatches[2]} 100%)`,
                            borderColor: themeOpt.isLight ? 'rgba(15,23,42,0.12)' : 'rgba(255,255,255,0.15)',
                          }}
                        >
                          <div
                            className="absolute left-1.5 top-1.5 h-1 w-6 rounded-full"
                            style={{ backgroundColor: themeOpt.accent }}
                          />
                          <div
                            className="absolute right-1.5 bottom-1.5 h-2.5 w-2.5 rounded-full opacity-80"
                            style={{ backgroundColor: themeOpt.secondaryAccent }}
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-[11px] font-bold truncate"
                            style={{ color: active ? 'var(--accent-primary)' : 'var(--text-primary)' }}
                          >
                            {themeOpt.name}
                          </span>
                          {active && <Check className="h-3 w-3 shrink-0" style={{ color: 'var(--accent-primary)' }} />}
                        </div>
                        <div className="text-[10px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {themeOpt.subtitle}
                        </div>
                      </button>
                    );
                  })}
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
                    <NumericInput
                      min={400}
                      max={2400}
                      emptyFallback={1200}
                      value={draftBranding.ogImageWidth ?? 1200}
                      onValueChange={(val) =>
                        setDraftBranding((b) => ({
                          ...b,
                          ogImageWidth: val,
                        }))
                      }
                      className="w-20 rounded-lg border px-2 py-1 font-mono-code text-xs tabular-nums"
                      style={inputStyle}
                    />
                  </label>
                  <span className="text-xs font-bold" style={{ color: 'var(--text-muted)' }}>×</span>
                  <label className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                    <span>Tinggi</span>
                    <NumericInput
                      min={300}
                      max={2400}
                      emptyFallback={630}
                      value={draftBranding.ogImageHeight ?? 630}
                      onValueChange={(val) =>
                        setDraftBranding((b) => ({
                          ...b,
                          ogImageHeight: val,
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
                      className="w-full max-h-72 flex items-center justify-center overflow-hidden"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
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
                  Endpoint Live Google Apps Script
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Aplikasi berjalan langsung dengan <strong>Live Google Apps Script</strong> untuk sinkronisasi real-time Google Sheets, Google Drive, Wapisender WA, &amp; Gmail alias.
                </p>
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
                  <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Demi keamanan, URL Web App GAS tidak pernah ditulis permanen di kode GitHub. Simpan URL produksi pada <strong>GitHub Repository Secrets</strong> (<span className="font-mono-code">VITE_GAS_ENDPOINT_URL</span>) atau isi manual di perangkat ini untuk pengujian.
                  </p>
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
                    label="Simpan & Aktifkan Data Live"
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
              </div>
            </div>
          </form>
        )}

        {/* ================================================================
            TAB 2: NOTIFIKASI WHATSAPP (WAPISENDER) & EMAIL RESMI
            ================================================================ */}
        {activeTab === 'notifications' && (
          <div className="space-y-5 text-xs">
            {!hasGasEndpoint && (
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
                  <div className="font-bold">URL Web App Google Apps Script belum diatur.</div>
                  <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    Pengiriman WhatsApp (Wapisender) dan Email nyata berjalan melalui server Google Apps Script (
                    <span className="font-mono-code">Code.gs</span>). Isi URL GAS di tab <em>Backend &amp; Data Live</em> agar pesan dapat dikirim.
                  </p>
                </div>
              </div>
            )}

            {onNavigate && (
              <div
                className="rounded-xl border p-3.5 flex flex-wrap items-center justify-between gap-3"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                }}
              >
                <div className="flex items-start gap-2.5 min-w-0">
                  <MessageCircle className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      Pengaturan Notifikasi Otomatis WA &amp; Reminder Laporan Kinerja
                    </div>
                    <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      Atur template pesan ke Grup Admin &amp; ke Dai, jeda anti-spam latar belakang, batas OTP, dan jadwal reminder laporan kinerja bulanan langsung di menu <strong>WhatsApp</strong>.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => onNavigate('whatsapp_hub')}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer shrink-0"
                >
                  <span>Buka Menu WhatsApp</span>
                  <ArrowRight className="h-3.5 w-3.5" />
                </button>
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
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Standar resmi Wapisender: <span className="font-mono-code">https://wapisender.id/api</span> (endpoint kirim pesan teks: <span className="font-mono-code">/message/send</span>).
                    </p>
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
                      placeholder="admin@domain-lembaga.org"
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
                      <NumericInput
                        min={1}
                        max={15}
                        emptyFallback={5}
                        value={gateway.passwordTokenTtlMinutes}
                        onValueChange={(val) =>
                          setGateway((g) => ({ ...g, passwordTokenTtlMinutes: val }))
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
            TAB 1: SKRIP CODE.GS & STRUKTUR SPREADSHEET
            ================================================================ */}
        {activeTab === 'codegs' && (
          <div className="space-y-5 text-xs">
            {/* Code.gs Copy & Preview — PALING ATAS AGAR MUDAH COPAS */}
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
                    Tempel di Apps Script, jalankan{' '}
                    <span className="font-mono-code font-semibold">setupSheets()</span> (membuat sheet termasuk Akun &amp; Update_Profil serta otorisasi Drive + Gmail), lalu Deploy New Version.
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

            {/* Struktur Sheet Terpadu */}
            <div className="surface-card p-5 space-y-4">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Struktur Spreadsheet ({GOOGLE_SHEETS_SCHEMA_REFERENCE.length} Sheet Terpadu)
                </h2>
                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Seluruh sheet dibuat otomatis oleh <span className="font-mono-code">setupSheets()</span> dengan pemetaan kolom dinamis berdasarkan header, proteksi angka (NIK/WA/Rekening), dan <span className="font-mono-code">LockService</span>.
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
          </div>
        )}
      </SmoothTabPanel>

      {/* Modal Konfirmasi Sebelum Simpan Saat Estimasi Pemeliharaan Diterapkan */}
      <AppModal
        open={maintenanceConfirmOpen}
        onClose={() => setMaintenanceConfirmOpen(false)}
        maxWidthClass="max-w-lg"
        title="Konfirmasi Waktu Estimasi Pemeliharaan"
        subtitle="Pilih tindakan aplikasi saat hitung mundur estimasi selesai."
        footer={
          <>
            <button
              type="button"
              onClick={() => setMaintenanceConfirmOpen(false)}
              className="btn-secondary text-xs px-4 py-2"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => {
                setMaintenanceConfirmOpen(false);
                void executeSaveMaintenance(draftMaintenance);
              }}
              className="btn-primary text-xs px-4 py-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5" />
              <span>Konfirmasi &amp; Simpan</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2.5"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <Clock className="w-4 h-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                Estimasi selesai: {formatWitaEstimateLabel(draftMaintenance.estimatedEndAt)}
              </div>
              <div className="mt-0.5">
                Mode: <strong>{draftMaintenance.mode === 'block_login' ? 'Tutup Akses Login' : 'Mode Baca Saja'}</strong>
              </div>
            </div>
          </div>

          <div className="space-y-2.5">
            <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Jika waktu estimasi habis, apakah aplikasi langsung terbuka otomatis atau tetap lanjut terkunci?
            </p>

            <button
              type="button"
              onClick={() =>
                setDraftMaintenance((prev) => ({ ...prev, afterEstimateAction: 'auto_open' }))
              }
              className={`w-full text-left rounded-2xl border-2 p-3.5 transition-all cursor-pointer ${
                draftMaintenance.afterEstimateAction === 'auto_open'
                  ? 'border-emerald-500 bg-emerald-50/80 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    draftMaintenance.afterEstimateAction === 'auto_open'
                      ? 'bg-emerald-600 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Unlock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                      1. Langsung Terbuka Otomatis
                    </span>
                    {draftMaintenance.afterEstimateAction === 'auto_open' && (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Begitu waktu estimasi habis, mode pemeliharaan langsung berhenti otomatis dan seluruh pengguna dapat kembali masuk serta menggunakan aplikasi seperti biasa.
                  </p>
                </div>
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setDraftMaintenance((prev) => ({ ...prev, afterEstimateAction: 'keep_locked' }))
              }
              className={`w-full text-left rounded-2xl border-2 p-3.5 transition-all cursor-pointer ${
                draftMaintenance.afterEstimateAction !== 'auto_open'
                  ? 'border-amber-500 bg-amber-50/80 shadow-xs'
                  : 'border-slate-200 hover:border-slate-300 bg-white'
              }`}
            >
              <div className="flex items-start gap-3">
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${
                    draftMaintenance.afterEstimateAction !== 'auto_open'
                      ? 'bg-amber-500 text-white'
                      : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  <Lock className="w-4 h-4" />
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="text-xs sm:text-sm font-extrabold text-slate-900">
                      2. Tetap Lanjut Terkunci
                    </span>
                    {draftMaintenance.afterEstimateAction !== 'auto_open' && (
                      <CheckCircle2 className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] text-slate-600 mt-0.5 leading-relaxed">
                    Aplikasi tetap dalam mode pemeliharaan hingga Anda mematikannya secara manual. Jika waktu estimasi lewat, halaman masuk hanya menampilkan informasi umum bahwa pemeliharaan masih berlangsung.
                  </p>
                </div>
              </div>
            </button>

            {draftMaintenance.afterEstimateAction === 'auto_open' &&
              (() => {
                const tMs = parseWitaDateTimeMs(draftMaintenance.estimatedEndAt);
                return tMs !== null && tMs <= Date.now();
              })() && (
                <div className="rounded-xl border border-amber-300 bg-amber-50 px-3 py-2 text-[11px] text-amber-900 flex items-start gap-2">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-amber-600" />
                  <span>
                    Perhatian: Waktu estimasi yang dipilih sudah terlewat. Jika memilih <strong>Langsung Terbuka Otomatis</strong>, mode pemeliharaan akan segera berakhir otomatis.
                  </span>
                </div>
              )}
          </div>
        </div>
      </AppModal>
    </div>
  );
};
