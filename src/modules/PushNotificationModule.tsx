import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Bell,
  BellOff,
  BellRing,
  CalendarClock,
  CheckCircle2,
  Clock,
  Download,
  Eye,
  Filter,
  Globe,
  Info,
  Layers,
  Link2,
  Loader2,
  Mail,
  MapPin,
  MessageCircle,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  Smartphone,
  Trash2,
  UserCheck,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { apiService } from '../services/apiService';
import { compareProvinsiByCode } from '../services/wilayahService';
import type {
  AppDeviceStatusItem,
  AppPushPopupConfig,
  AppPushPopupFrequency,
  AuthRole,
  KelompokDai,
  NotificationChannelType,
  PushNotificationCampaign,
  PushNotificationPriority,
  PushNotificationTargetType,
  UserAccount,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
} from '../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../utils/formatters';
import { getCanonicalDaiName, isActiveDaiStatus } from '../utils/kinerjaHelpers';
import {
  broadcastRealtimeUpdate,
  subscribeRealtimeUpdates,
} from '../utils/realtimeSync';
import { WaAutoNotifTab } from './whatsapp/WaAutoNotifTab';
import { WaKinerjaReminderTab } from './whatsapp/WaKinerjaReminderTab';
import { WaLinkPreviewStudioTab } from './whatsapp/WaLinkPreviewStudioTab';
import { mergeClientWaNotifConfig } from './whatsapp/waNotifDefaults';

interface PushNotificationModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  popupConfig: AppPushPopupConfig;
  onSavePopupConfig: (
    next: AppPushPopupConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  onPreviewPopup: () => void;
  onAfterSendPush?: () => void;
  onToast: (msg: string) => void;
}

type ModuleTab = 'compose' | 'auto_notif' | 'device_status' | 'popup_settings';

const TARGET_MENU_OPTIONS: Array<{ value: string; label: string }> = [
  { value: 'dashboard', label: 'Beranda' },
  { value: 'laporan', label: 'Laporan Kinerja' },
  { value: 'kinerja_kafalah', label: 'Kafalah' },
  { value: 'penyaluran_kafalah', label: 'Penyaluran Kafalah' },
  { value: 'perizinan', label: 'Perizinan' },
  { value: 'profil', label: 'Profil' },
  { value: 'penempatan', label: 'Penempatan' },
  { value: 'rekening_berkah', label: 'Rekening Berkah' },
  { value: 'dokumen', label: 'Dokumen' },
  { value: 'none', label: 'Tanpa Tautan Menu' },
];

export const PushNotificationModule: React.FC<PushNotificationModuleProps> = ({
  role,
  currentUser,
  users,
  kelompokList,
  popupConfig,
  onSavePopupConfig,
  onPreviewPopup,
  onAfterSendPush,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const actorNameCanonical = getCanonicalDaiName(currentUser);
  const actor = useMemo(
    () => ({
      actorId: currentUser.id,
      actorName: actorNameCanonical,
      actorRole: role,
    }),
    [currentUser.id, actorNameCanonical, role]
  );

  const [activeTab, setActiveTab] = useState<ModuleTab>('compose');

  // Data from backend
  const [campaigns, setCampaigns] = useState<PushNotificationCampaign[]>([]);
  const [loadingCampaigns, setLoadingCampaigns] = useState(false);
  const [deviceItems, setDeviceItems] = useState<AppDeviceStatusItem[]>([]);
  const [loadingDevices, setLoadingDevices] = useState(false);

  // Composer state
  const [selectedChannels, setSelectedChannels] = useState<NotificationChannelType[]>(['app']);
  const [targetType, setTargetType] = useState<PushNotificationTargetType>('all');
  const [allGenderScope, setAllGenderScope] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [onlyActiveTarget, setOnlyActiveTarget] = useState<boolean>(true);
  const [selectedKelompokIds, setSelectedKelompokIds] = useState<string[]>([]);
  const [selectedProvinsiList, setSelectedProvinsiList] = useState<string[]>([]);
  const [selectedUserIds, setSelectedUserIds] = useState<string[]>([]);
  const [personSearch, setPersonSearch] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [priority, setPriority] = useState<PushNotificationPriority>('normal');
  const [targetMenu, setTargetMenu] = useState<string>('dashboard');
  const [sending, setSending] = useState(false);
  const [deletingId, setDeletingId] = useState('');
  const [detailCampaign, setDetailCampaign] = useState<PushNotificationCampaign | null>(null);

  // Unified Auto-Notif & Reminder Kinerja state
  const [autoNotifSubTab, setAutoNotifSubTab] = useState<'events' | 'reminder' | 'link_preview'>('events');
  const [notifConfig, setNotifConfig] = useState<WaNotifAutomationConfig>(() =>
    mergeClientWaNotifConfig(apiService.getCachedWaNotifConfig())
  );
  const [triggersStatus, setTriggersStatus] = useState<{
    queueTriggerActive: boolean;
    reminderTriggerActive: boolean;
  } | null>(null);
  const [loadingNotifConfig, setLoadingNotifConfig] = useState(false);
  const [savingNotifConfig, setSavingNotifConfig] = useState(false);
  const [syncingTriggers, setSyncingTriggers] = useState(false);
  const [waGroups, setWaGroups] = useState<WaLiveGroupItem[]>([]);
  const [loadingWaGroups, setLoadingWaGroups] = useState(false);
  const hasLoadedAutoNotifRef = useRef(false);
  const hasLoadedWaGroupsRef = useRef(false);
  const notifConfigDirtyRef = useRef(false);
  const notifConfigRef = useRef(notifConfig);
  notifConfigRef.current = notifConfig;

  // Device Status filter state
  const [devStatusFilter, setDevStatusFilter] = useState<
    | 'ALL'
    | 'INSTALLED'
    | 'MOBILE_LOGIN'
    | 'NOT_INSTALLED'
    | 'NOT_MOBILE_LOGIN'
    | 'NOTIF_ON'
    | 'NOTIF_OFF'
  >('ALL');
  const [devActiveFilter, setDevActiveFilter] = useState<'Aktif' | 'Semua'>('Aktif');
  const [devGenderFilter, setDevGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [devKelompokFilter, setDevKelompokFilter] = useState<string>('');
  const [devProvinsiFilter, setDevProvinsiFilter] = useState<string>('');
  const [devSearch, setDevSearch] = useState('');
  const [devPage, setDevPage] = useState(1);
  const DEV_PAGE_SIZE = 25;

  // Popup settings draft (Super Admin)
  const [popupDraft, setPopupDraft] = useState<AppPushPopupConfig>(popupConfig);
  const [savingPopup, setSavingPopup] = useState(false);

  useEffect(() => {
    setPopupDraft(popupConfig);
  }, [popupConfig]);

  const loadCampaigns = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingCampaigns(true);
      try {
        const res = await apiService.listPushNotifications(actor);
        if (res.ok) setCampaigns(res.items);
      } finally {
        if (!silent) setLoadingCampaigns(false);
      }
    },
    [actor]
  );

  const loadDeviceStatus = useCallback(
    async (silent = false) => {
      if (!silent) setLoadingDevices(true);
      try {
        const res = await apiService.listAppDeviceStatus(actor);
        if (res.ok) setDeviceItems(res.items);
      } finally {
        if (!silent) setLoadingDevices(false);
      }
    },
    [actor]
  );

  const handleChangeNotifConfig = useCallback((next: WaNotifAutomationConfig) => {
    notifConfigDirtyRef.current = true;
    notifConfigRef.current = next;
    setNotifConfig(next);
    apiService.saveCachedWaNotifConfig(next);
  }, []);

  const loadNotifAutomationConfig = useCallback(async (forceOverwrite = false) => {
    setLoadingNotifConfig(true);
    try {
      const res = await apiService.getWaNotifConfig(actor);
      if (res.config && (forceOverwrite || !notifConfigDirtyRef.current)) {
        const merged = mergeClientWaNotifConfig(res.config);
        notifConfigRef.current = merged;
        setNotifConfig(merged);
      }
      if (res.triggers) {
        setTriggersStatus({
          queueTriggerActive: Boolean(res.triggers.queueTriggerActive),
          reminderTriggerActive: Boolean(res.triggers.reminderTriggerActive),
        });
      }
    } finally {
      setLoadingNotifConfig(false);
    }
  }, [actor]);

  const loadWaGroups = useCallback(async () => {
    setLoadingWaGroups(true);
    try {
      const res = await apiService.waListGroups(actor);
      if (res.ok) setWaGroups(res.groups || []);
    } finally {
      setLoadingWaGroups(false);
    }
  }, [actor]);

  const handleSaveNotifConfig = useCallback(
    async (next?: WaNotifAutomationConfig) => {
      const payload = next || notifConfigRef.current;
      setSavingNotifConfig(true);
      try {
        const res = await apiService.saveWaNotifConfig(payload, actor);
        if (res.ok) {
          notifConfigDirtyRef.current = false;
          if (res.config) {
            const merged = mergeClientWaNotifConfig(res.config);
            notifConfigRef.current = merged;
            setNotifConfig(merged);
          }
          if (res.triggers) {
            setTriggersStatus({
              queueTriggerActive: Boolean(res.triggers.queueTriggerActive),
              reminderTriggerActive: Boolean(res.triggers.reminderTriggerActive),
            });
          }
          onToast('Pengaturan notifikasi & reminder berhasil disimpan ke Google Sheets.');
          return true;
        } else {
          onToast(res.error || 'Gagal menyimpan pengaturan notifikasi otomatis.');
          return false;
        }
      } catch (err) {
        onToast(err instanceof Error ? err.message : 'Gagal menyimpan pengaturan notifikasi otomatis.');
        return false;
      } finally {
        setSavingNotifConfig(false);
      }
    },
    [actor, onToast]
  );

  const handleSyncTriggers = useCallback(async () => {
    setSyncingTriggers(true);
    try {
      const res = await apiService.syncWaAutomationTriggers(actor);
      if (res.ok) {
        if (res.triggers) setTriggersStatus(res.triggers);
        onToast(res.message || 'Jadwal pengiriman otomatis berhasil disinkronkan.');
      } else {
        onToast(res.error || 'Gagal menyinkronkan jadwal otomatis.');
      }
    } finally {
      setSyncingTriggers(false);
    }
  }, [actor, onToast]);

  useEffect(() => {
    void loadCampaigns();
    void loadDeviceStatus();
  }, [loadCampaigns, loadDeviceStatus]);

  // Sinkronisasi realtime: perbarui riwayat baca notifikasi & status instalasi mobile app secara otomatis
  useEffect(() => {
    const unsub = subscribeRealtimeUpdates((msg) => {
      if (msg.kind === 'push_notifications_updated') {
        void loadCampaigns(true);
      } else if (msg.kind === 'app_device_status_updated') {
        void loadDeviceStatus(true);
      }
    });
    const refreshLive = () => {
      if (document.visibilityState !== 'visible') return;
      if (activeTab === 'compose') {
        void loadCampaigns(true);
      } else if (activeTab === 'device_status') {
        void loadDeviceStatus(true);
      } else {
        void loadCampaigns(true);
        void loadDeviceStatus(true);
      }
    };
    const interval = window.setInterval(refreshLive, 20000);
    window.addEventListener('focus', refreshLive);
    document.addEventListener('visibilitychange', refreshLive);
    return () => {
      unsub();
      window.clearInterval(interval);
      window.removeEventListener('focus', refreshLive);
      document.removeEventListener('visibilitychange', refreshLive);
    };
  }, [activeTab, loadCampaigns, loadDeviceStatus]);

  // Jika modal detail pembaca sedang terbuka, ikut perbarui realtime saat daftar kampanye berubah
  useEffect(() => {
    if (!detailCampaign) return;
    const latest = campaigns.find((c) => c.id === detailCampaign.id);
    if (latest && (latest.readCount !== detailCampaign.readCount || latest.readBy.length !== detailCampaign.readBy.length)) {
      setDetailCampaign(latest);
    }
  }, [campaigns, detailCampaign]);

  useEffect(() => {
    if (activeTab !== 'auto_notif') return;
    if (!hasLoadedAutoNotifRef.current) {
      hasLoadedAutoNotifRef.current = true;
      void loadNotifAutomationConfig(false);
    }
    if (!hasLoadedWaGroupsRef.current) {
      hasLoadedWaGroupsRef.current = true;
      void loadWaGroups();
    }
  }, [activeTab, loadNotifAutomationConfig, loadWaGroups]);

  // Scoped Dai/Daiyah list (already role-scoped by App.tsx; exclude pure non-dai if needed)
  const daiUsers = useMemo(
    () =>
      users.filter(
        (u) =>
          u.role === 'dai' ||
          u.role === 'daiyah' ||
          u.roles?.includes('dai') ||
          u.roles?.includes('daiyah')
      ),
    [users]
  );

  const userByIdMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    users.forEach((u) => map.set(u.id.trim().toUpperCase(), u));
    return map;
  }, [users]);

  const deviceByUserId = useMemo(() => {
    const map = new Map<string, AppDeviceStatusItem>();
    deviceItems.forEach((d) => map.set(d.userId.trim().toUpperCase(), d));
    return map;
  }, [deviceItems]);

  const kelompokNamesByUserId = useMemo(() => {
    const map = new Map<string, string[]>();
    kelompokList.forEach((k) => {
      (k.memberIds || []).forEach((id) => {
        const key = id.trim().toUpperCase();
        const arr = map.get(key) || [];
        arr.push(k.namaKelompok);
        map.set(key, arr);
      });
    });
    return map;
  }, [kelompokList]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    daiUsers.forEach((u) => {
      if (u.provinsiPenempatan) set.add(u.provinsiPenempatan);
    });
    return Array.from(set).sort(compareProvinsiByCode);
  }, [daiUsers]);

  // Resolved push notification targets
  const resolvedTargets = useMemo(() => {
    const basePool = daiUsers.filter((u) =>
      onlyActiveTarget ? isActiveDaiStatus(u.statusKeaktifan) : true
    );

    if (targetType === 'all') {
      const list = basePool.filter((u) =>
        isSuperAdmin && allGenderScope !== 'ALL' ? u.gender === allGenderScope : true
      );
      const summaryLabel =
        isSuperAdmin && allGenderScope === 'L'
          ? 'Semua Dai'
          : isSuperAdmin && allGenderScope === 'P'
            ? 'Semua Daiyah'
            : role === 'admin'
              ? 'Semua Dai (Ikhwan)'
              : role === 'admin_muslimah'
                ? 'Semua Daiyah (Akhwat)'
                : 'Semua Pengguna / Dai';
      return {
        users: list,
        summary: `${summaryLabel}${onlyActiveTarget ? ' Aktif' : ''}`,
      };
    }

    if (targetType === 'kelompok') {
      const selectedKels = kelompokList.filter((k) => selectedKelompokIds.includes(k.id));
      const memberSet = new Set<string>();
      selectedKels.forEach((k) =>
        (k.memberIds || []).forEach((id) => memberSet.add(id.trim().toUpperCase()))
      );
      const list = basePool.filter((u) => memberSet.has(u.id.trim().toUpperCase()));
      const names = selectedKels.map((k) => k.namaKelompok);
      return {
        users: list,
        summary:
          names.length === 0
            ? 'Belum ada kelompok dipilih'
            : `Kelompok: ${names.slice(0, 3).join(', ')}${names.length > 3 ? ` +${names.length - 3}` : ''}`,
      };
    }

    if (targetType === 'provinsi') {
      const provSet = new Set(selectedProvinsiList);
      const list = basePool.filter((u) => provSet.has(u.provinsiPenempatan || ''));
      return {
        users: list,
        summary:
          selectedProvinsiList.length === 0
            ? 'Belum ada provinsi dipilih'
            : `Provinsi: ${selectedProvinsiList.slice(0, 3).join(', ')}${selectedProvinsiList.length > 3 ? ` +${selectedProvinsiList.length - 3}` : ''}`,
      };
    }

    // person
    const idSet = new Set(selectedUserIds.map((id) => id.trim().toUpperCase()));
    const list = users.filter((u) => idSet.has(u.id.trim().toUpperCase()));
    const sampleNames = list.slice(0, 2).map((u) => getCanonicalDaiName(u));
    return {
      users: list,
      summary:
        list.length === 0
          ? 'Belum ada penerima dipilih'
          : list.length <= 2
            ? sampleNames.join(', ')
            : `${sampleNames.join(', ')} +${list.length - 2} lainnya`,
    };
  }, [
    daiUsers,
    users,
    onlyActiveTarget,
    targetType,
    isSuperAdmin,
    allGenderScope,
    role,
    kelompokList,
    selectedKelompokIds,
    selectedProvinsiList,
    selectedUserIds,
  ]);

  const filteredPersonOptions = useMemo(() => {
    const q = personSearch.trim().toLowerCase();
    return daiUsers.filter((u) => {
      if (onlyActiveTarget && !isActiveDaiStatus(u.statusKeaktifan)) return false;
      if (!q) return true;
      return (
        getCanonicalDaiName(u).toLowerCase().includes(q) ||
        u.id.toLowerCase().includes(q) ||
        (u.provinsiPenempatan || '').toLowerCase().includes(q)
      );
    });
  }, [daiUsers, onlyActiveTarget, personSearch]);

  const targetChannelStats = useMemo(() => {
    let hasWa = 0;
    let hasEmail = 0;
    resolvedTargets.users.forEach((u) => {
      const wa = normalizeWhatsApp(u.whatsapp || '');
      if (wa && wa.length >= 10) hasWa++;
      const em = String(u.email || '').trim();
      if (em && em.includes('@') && em.includes('.')) hasEmail++;
    });
    return { total: resolvedTargets.users.length, hasWa, hasEmail };
  }, [resolvedTargets.users]);

  const toggleChannel = (ch: NotificationChannelType) => {
    setSelectedChannels((prev) => {
      if (prev.includes(ch)) {
        if (prev.length === 1) {
          onToast('Minimal satu jalur notifikasi harus dipilih.');
          return prev;
        }
        return prev.filter((x) => x !== ch);
      }
      return [...prev, ch];
    });
  };

  const handleSendPush = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !body.trim()) {
      onToast('Judul dan isi pesan notifikasi wajib diisi.');
      return;
    }
    if (selectedChannels.length === 0) {
      onToast('Pilih minimal satu jalur pengiriman notifikasi.');
      return;
    }
    const targetIds = resolvedTargets.users.map((u) => u.id.trim().toUpperCase());
    if (targetIds.length === 0) {
      onToast('Tidak ada penerima yang cocok dengan target yang dipilih.');
      return;
    }
    setSending(true);
    try {
      const res = await apiService.createPushNotification(
        {
          title: title.trim(),
          body: body.trim(),
          priority,
          targetMenu,
          targetType,
          targetSummary: resolvedTargets.summary,
          targetUserIds: targetIds,
          recipientCount: targetIds.length,
          channels: selectedChannels,
        },
        actor
      );
      if (res.ok && res.notification) {
        setCampaigns((prev) => [res.notification!, ...prev]);
        setTitle('');
        setBody('');
        const summaryNote = res.notification.deliverySummary
          ? ` (${res.notification.deliverySummary})`
          : '';
        onToast(
          `Notifikasi berhasil dikirim ke ${formatNumberId(targetIds.length)} penerima${summaryNote}.`
        );
        broadcastRealtimeUpdate({
          kind: 'push_notifications_updated',
          updatedAt: Date.now(),
        });
        onAfterSendPush?.();
      } else {
        onToast(res.error || 'Gagal mengirim notifikasi.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleDeleteCampaign = async (id: string) => {
    setDeletingId(id);
    try {
      const res = await apiService.deletePushNotification(id, actor);
      if (res.ok) {
        setCampaigns((prev) => prev.filter((c) => c.id !== id));
        broadcastRealtimeUpdate({
          kind: 'push_notifications_updated',
          updatedAt: Date.now(),
        });
        onToast('Riwayat push notifikasi dihapus.');
      } else {
        onToast(res.error || 'Gagal menghapus notifikasi.');
      }
    } finally {
      setDeletingId('');
    }
  };

  // Device status merged rows (every Dai/Daiyah + live AppDeviceStatus record)
  const mergedDeviceRows = useMemo(() => {
    const kelObj = kelompokList.find((k) => k.id === devKelompokFilter);
    const kelSet = kelObj
      ? new Set((kelObj.memberIds || []).map((id) => id.trim().toUpperCase()))
      : null;
    const q = devSearch.trim().toLowerCase();

    return daiUsers
      .filter((u) => {
        if (devActiveFilter === 'Aktif' && !isActiveDaiStatus(u.statusKeaktifan)) return false;
        if (isSuperAdmin && devGenderFilter !== 'ALL' && u.gender !== devGenderFilter) return false;
        if (kelSet && !kelSet.has(u.id.trim().toUpperCase())) return false;
        if (devProvinsiFilter && u.provinsiPenempatan !== devProvinsiFilter) return false;
        if (q) {
          const name = getCanonicalDaiName(u).toLowerCase();
          if (
            !name.includes(q) &&
            !u.id.toLowerCase().includes(q) &&
            !(u.provinsiPenempatan || '').toLowerCase().includes(q)
          ) {
            return false;
          }
        }
        return true;
      })
      .map((u) => {
        const key = u.id.trim().toUpperCase();
        const dev = deviceByUserId.get(key) || null;
        return {
          user: u,
          device: dev,
          installedApp: Boolean(dev?.installedApp),
          loggedInViaMobileApp: Boolean(dev?.loggedInViaMobileApp),
          notifActive: dev?.notificationPermission === 'granted',
          kelompokNames: kelompokNamesByUserId.get(key) || [],
        };
      });
  }, [
    daiUsers,
    kelompokList,
    devKelompokFilter,
    devSearch,
    devActiveFilter,
    isSuperAdmin,
    devGenderFilter,
    devProvinsiFilter,
    deviceByUserId,
    kelompokNamesByUserId,
  ]);

  const deviceKpis = useMemo(() => {
    const total = mergedDeviceRows.length;
    let installed = 0;
    let mobileLogin = 0;
    let notifOn = 0;
    let notInstalled = 0;
    mergedDeviceRows.forEach((r) => {
      if (r.installedApp) installed++;
      else notInstalled++;
      if (r.loggedInViaMobileApp) mobileLogin++;
      if (r.notifActive) notifOn++;
    });
    return { total, installed, mobileLogin, notifOn, notInstalled };
  }, [mergedDeviceRows]);

  const filteredDeviceRows = useMemo(() => {
    return mergedDeviceRows.filter((r) => {
      if (devStatusFilter === 'INSTALLED') return r.installedApp;
      if (devStatusFilter === 'MOBILE_LOGIN') return r.loggedInViaMobileApp;
      if (devStatusFilter === 'NOT_INSTALLED') return !r.installedApp;
      if (devStatusFilter === 'NOT_MOBILE_LOGIN') return !r.loggedInViaMobileApp;
      if (devStatusFilter === 'NOTIF_ON') return r.notifActive;
      if (devStatusFilter === 'NOTIF_OFF') return !r.notifActive;
      return true;
    });
  }, [mergedDeviceRows, devStatusFilter]);

  useEffect(() => {
    setDevPage(1);
  }, [
    devStatusFilter,
    devActiveFilter,
    devGenderFilter,
    devKelompokFilter,
    devProvinsiFilter,
    devSearch,
  ]);

  const devTotalPages = Math.max(1, Math.ceil(filteredDeviceRows.length / DEV_PAGE_SIZE));
  const pagedDeviceRows = useMemo(() => {
    const start = (devPage - 1) * DEV_PAGE_SIZE;
    return filteredDeviceRows.slice(start, start + DEV_PAGE_SIZE);
  }, [filteredDeviceRows, devPage]);

  const handleExportDevicesExcel = () => {
    if (filteredDeviceRows.length === 0) {
      onToast('Tidak ada data untuk diekspor.');
      return;
    }
    const rows = filteredDeviceRows.map((r, idx) => ({
      No: idx + 1,
      'ID Dai': r.user.id,
      'Nama Lengkap': getCanonicalDaiName(r.user),
      Kategori: r.user.gender === 'P' ? 'Daiyah' : 'Dai',
      Provinsi: r.user.provinsiPenempatan || '',
      Kelompok: r.kelompokNames.join(', '),
      'Status Keaktifan': r.user.statusKeaktifan || 'Aktif',
      'Install App': r.installedApp ? 'Sudah Install' : 'Belum Install',
      'Login Mobile App': r.loggedInViaMobileApp ? 'Sudah Login App' : 'Belum Login App',
      'Status Notifikasi':
        r.device?.notificationPermission === 'granted'
          ? 'Aktif'
          : r.device?.notificationPermission === 'denied'
            ? 'Diblokir'
            : 'Belum Aktif',
      'Mode Akses Terakhir': r.device?.lastAccessMode || 'Belum Tercatat',
      Perangkat: r.device?.lastPlatform || '-',
      'Login Mobile App Terakhir': r.device?.lastMobileAppLoginAt || '-',
      'Terakhir Aktif': r.device?.updatedAt || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Status_App_Dai');
    XLSX.writeFile(wb, `Status_Instalasi_App_SAPADAI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengunduh Excel (${rows.length} baris).`);
  };

  const handlePushToFilteredDevices = () => {
    if (filteredDeviceRows.length === 0) {
      onToast('Daftar hasil filter kosong.');
      return;
    }
    setTargetType('person');
    setSelectedUserIds(filteredDeviceRows.map((r) => r.user.id));
    if (devStatusFilter === 'NOT_INSTALLED' || devStatusFilter === 'NOT_MOBILE_LOGIN') {
      setTitle('Ajakan Memasang Aplikasi Mobile SAPADAI');
      setBody(
        'Assalamu’alaikum warahmatullahi wabarakatuh. Mohon berkenan memasang aplikasi SAPADAI di layar utama HP Anda dan mengaktifkan notifikasi agar informasi laporan & kafalah dapat diterima lebih cepat.'
      );
    }
    setActiveTab('compose');
    onToast(
      `${formatNumberId(filteredDeviceRows.length)} penerima dipindahkan ke formulir Push Notifikasi.`
    );
  };

  const handleSavePopupSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingPopup(true);
    try {
      const res = await onSavePopupConfig(popupDraft);
      if (res.ok) {
        onToast('Pengaturan pop-up Install App & Notifikasi di Beranda berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan pop-up.');
      }
    } finally {
      setSavingPopup(false);
    }
  };

  const pct = (part: number, total: number) =>
    total > 0 ? `${Math.round((part / total) * 100)}%` : '0%';

  return (
    <div className="space-y-3">
      {/* Header & Tabs */}
      <div className="panel-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div
              className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl text-white shadow-sm"
              style={{ backgroundColor: 'var(--accent-primary)' }}
            >
              <BellRing className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Pusat Notifikasi Terpadu
              </h1>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                Kirim notifikasi multi-jalur (Aplikasi, WhatsApp, Email), kelola pengingat otomatis, pantau instalasi app, &amp; atur pop-up Beranda
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                void loadCampaigns();
                void loadDeviceStatus();
                if (activeTab === 'auto_notif') void loadNotifAutomationConfig();
              }}
              disabled={loadingCampaigns || loadingDevices || loadingNotifConfig}
              className="btn-secondary text-xs py-1.5 px-2.5"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${loadingCampaigns || loadingDevices || loadingNotifConfig ? 'animate-spin' : ''}`}
              />
              <span>Segarkan</span>
            </button>
          </div>
        </div>

        {/* Tab Bar */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setActiveTab('compose')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor: activeTab === 'compose' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
              color: activeTab === 'compose' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Send className="h-3.5 w-3.5" />
            <span>Kirim &amp; Riwayat Notifikasi</span>
            {campaigns.length > 0 && (
              <span
                className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
                style={{
                  backgroundColor:
                    activeTab === 'compose' ? 'rgba(255,255,255,0.22)' : 'var(--bg-surface)',
                  color: activeTab === 'compose' ? '#ffffff' : 'var(--accent-primary)',
                }}
              >
                {campaigns.length}
              </span>
            )}
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('auto_notif')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor:
                  activeTab === 'auto_notif' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                color: activeTab === 'auto_notif' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <CalendarClock className="h-3.5 w-3.5" />
              <span>Notifikasi Otomatis &amp; Reminder</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setActiveTab('device_status')}
            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-all"
            style={{
              backgroundColor:
                activeTab === 'device_status' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
              color: activeTab === 'device_status' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Smartphone className="h-3.5 w-3.5" />
            <span>Status Instalasi &amp; Login App Dai</span>
            <span
              className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
              style={{
                backgroundColor:
                  activeTab === 'device_status' ? 'rgba(255,255,255,0.22)' : 'var(--bg-surface)',
                color: activeTab === 'device_status' ? '#ffffff' : 'var(--accent-primary)',
              }}
            >
              {deviceKpis.installed}/{deviceKpis.total}
            </span>
          </button>

          {isSuperAdmin && (
            <button
              type="button"
              onClick={() => setActiveTab('popup_settings')}
              className="inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold cursor-pointer transition-all"
              style={{
                backgroundColor:
                  activeTab === 'popup_settings' ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                color: activeTab === 'popup_settings' ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Settings2 className="h-3.5 w-3.5" />
              <span>Pengaturan Pop-up Beranda</span>
            </button>
          )}
        </div>
      </div>

      {/* ================================================================
          TAB 1: KIRIM PUSH NOTIFIKASI & RIWAYAT
          ================================================================ */}
      {activeTab === 'compose' && (
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-3.5 items-start">
          {/* Form Kirim Multi-Channel */}
          <form onSubmit={handleSendPush} className="xl:col-span-7 panel-card p-4 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Buat &amp; Kirim Notifikasi Multi-Jalur
              </div>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={onlyActiveTarget}
                  onChange={(e) => setOnlyActiveTarget(e.target.checked)}
                  className="rounded accent-emerald-600"
                />
                <span>Hanya Dai berstatus Aktif</span>
              </label>
            </div>

            {/* Pilihan Jalur Pengiriman (Bisa 1, 2, atau Ketiganya Sekaligus) */}
            <div className="space-y-2">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                1. Pilih Jalur Pengiriman (bisa pilih 1, 2, atau ketiganya sekaligus)
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {(
                  [
                    {
                      key: 'app' as NotificationChannelType,
                      label: 'Aplikasi / Browser',
                      sub: `${formatNumberId(targetChannelStats.total)} akun target`,
                      icon: BellRing,
                      accentColor: '#0284c7',
                    },
                    {
                      key: 'wa' as NotificationChannelType,
                      label: 'WhatsApp',
                      sub: `${formatNumberId(targetChannelStats.hasWa)} punya no. WA`,
                      icon: MessageCircle,
                      accentColor: '#00a884',
                    },
                    {
                      key: 'email' as NotificationChannelType,
                      label: 'Email',
                      sub: `${formatNumberId(targetChannelStats.hasEmail)} punya email`,
                      icon: Mail,
                      accentColor: '#7c3aed',
                    },
                  ] as const
                ).map((ch) => {
                  const Icon = ch.icon;
                  const active = selectedChannels.includes(ch.key);
                  return (
                    <label
                      key={ch.key}
                      className="flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-all"
                      style={{
                        borderColor: active ? ch.accentColor : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={active}
                        onChange={() => toggleChannel(ch.key)}
                        className="mt-0.5 rounded accent-emerald-600 shrink-0"
                      />
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          <Icon className="h-3.5 w-3.5 shrink-0" style={{ color: ch.accentColor }} />
                          <span>{ch.label}</span>
                        </div>
                        <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {ch.sub}
                        </div>
                      </div>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Pilihan Mode Sasaran */}
            <div className="space-y-2">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                2. Pilih Sasaran Penerima
              </label>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {(
                  [
                    { key: 'all', label: 'Semua', icon: Globe },
                    { key: 'kelompok', label: 'Per Kelompok', icon: Layers },
                    { key: 'provinsi', label: 'Per Provinsi', icon: MapPin },
                    { key: 'person', label: 'Pilih Orang', icon: Users },
                  ] as const
                ).map((opt) => {
                  const Icon = opt.icon;
                  const active = targetType === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setTargetType(opt.key)}
                      className="flex items-center justify-center gap-1.5 rounded-xl border px-2.5 py-2.5 text-xs font-bold cursor-pointer transition-all"
                      style={{
                        borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                        color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      <Icon className="h-3.5 w-3.5 shrink-0" />
                      <span>{opt.label}</span>
                    </button>
                  );
                })}
              </div>

              {/* Sub-panel Sasaran */}
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                {targetType === 'all' && (
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Mengirim ke seluruh <strong>{resolvedTargets.summary}</strong>.
                    </div>
                    {isSuperAdmin && (
                      <div className="flex items-center gap-1.5">
                        {(
                          [
                            { val: 'ALL', label: 'Dai & Daiyah' },
                            { val: 'L', label: 'Dai Saja' },
                            { val: 'P', label: 'Daiyah Saja' },
                          ] as const
                        ).map((g) => (
                          <button
                            key={g.val}
                            type="button"
                            onClick={() => setAllGenderScope(g.val)}
                            className="rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                            style={{
                              borderColor:
                                allGenderScope === g.val
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-subtle)',
                              backgroundColor:
                                allGenderScope === g.val
                                  ? 'var(--accent-primary)'
                                  : 'var(--bg-surface)',
                              color:
                                allGenderScope === g.val ? '#ffffff' : 'var(--text-secondary)',
                            }}
                          >
                            {g.label}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {targetType === 'kelompok' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Centang satu atau beberapa Kelompok ({selectedKelompokIds.length} dipilih):
                      </span>
                      {selectedKelompokIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedKelompokIds([])}
                          className="font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    {kelompokList.length === 0 ? (
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Belum ada data Kelompok Dai.
                      </p>
                    ) : (
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 max-h-48 overflow-y-auto">
                        {kelompokList.map((k) => {
                          const checked = selectedKelompokIds.includes(k.id);
                          return (
                            <label
                              key={k.id}
                              className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-xs cursor-pointer"
                              style={{
                                borderColor: checked
                                  ? 'var(--accent-primary)'
                                  : 'var(--border-subtle)',
                                backgroundColor: checked
                                  ? 'var(--accent-soft)'
                                  : 'var(--bg-surface)',
                              }}
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={(e) =>
                                    setSelectedKelompokIds((prev) =>
                                      e.target.checked
                                        ? [...prev, k.id]
                                        : prev.filter((x) => x !== k.id)
                                    )
                                  }
                                  className="rounded accent-emerald-600"
                                />
                                <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {k.namaKelompok}
                                </span>
                              </div>
                              <span className="text-[10px] font-bold shrink-0" style={{ color: 'var(--text-muted)' }}>
                                {k.memberIds?.length || 0} Dai
                              </span>
                            </label>
                          );
                        })}
                      </div>
                    )}
                  </div>
                )}

                {targetType === 'provinsi' && (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between text-[11px]">
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        Pilih satu atau beberapa Provinsi ({selectedProvinsiList.length} dipilih · urut kode wilayah):
                      </span>
                      {selectedProvinsiList.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedProvinsiList([])}
                          className="font-bold text-rose-600 hover:underline cursor-pointer"
                        >
                          Reset
                        </button>
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-1.5 max-h-52 overflow-y-auto">
                      {provinsiOptions.map((prov) => {
                        const checked = selectedProvinsiList.includes(prov);
                        return (
                          <label
                            key={prov}
                            className="flex items-center gap-2 rounded-lg border px-2.5 py-1.5 text-xs cursor-pointer"
                            style={{
                              borderColor: checked
                                ? 'var(--accent-primary)'
                                : 'var(--border-subtle)',
                              backgroundColor: checked
                                ? 'var(--accent-soft)'
                                : 'var(--bg-surface)',
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={(e) =>
                                setSelectedProvinsiList((prev) =>
                                  e.target.checked
                                    ? [...prev, prov]
                                    : prev.filter((x) => x !== prov)
                                )
                              }
                              className="rounded accent-emerald-600"
                            />
                            <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                              {prov}
                            </span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}

                {targetType === 'person' && (
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <div className="relative flex-1 min-w-[180px]">
                        <Search
                          className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                          style={{ color: 'var(--text-muted)' }}
                        />
                        <input
                          type="text"
                          value={personSearch}
                          onChange={(e) => setPersonSearch(e.target.value)}
                          placeholder="Cari nama, ID Dai, atau provinsi..."
                          className="input-field pl-8 py-1.5 text-xs"
                        />
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setSelectedUserIds(
                            Array.from(
                              new Set([
                                ...selectedUserIds,
                                ...filteredPersonOptions.map((u) => u.id),
                              ])
                            )
                          )
                        }
                        className="btn-secondary text-[11px] py-1.5 px-2.5"
                      >
                        Pilih Hasil ({filteredPersonOptions.length})
                      </button>
                      {selectedUserIds.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedUserIds([])}
                          className="btn-secondary text-[11px] py-1.5 px-2.5 text-rose-600"
                        >
                          Kosongkan ({selectedUserIds.length})
                        </button>
                      )}
                    </div>

                    {selectedUserIds.length > 0 && (
                      <div className="flex flex-wrap gap-1 max-h-20 overflow-y-auto">
                        {selectedUserIds.slice(0, 24).map((uid) => {
                          const u = userByIdMap.get(uid.toUpperCase());
                          return (
                            <span
                              key={uid}
                              className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold"
                              style={{
                                backgroundColor: 'var(--accent-soft)',
                                color: 'var(--accent-primary)',
                              }}
                            >
                              {u ? getCanonicalDaiName(u) : uid}
                              <button
                                type="button"
                                onClick={() =>
                                  setSelectedUserIds((prev) => prev.filter((x) => x !== uid))
                                }
                                className="hover:opacity-75 cursor-pointer"
                              >
                                <X className="h-2.5 w-2.5" />
                              </button>
                            </span>
                          );
                        })}
                        {selectedUserIds.length > 24 && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5" style={{ color: 'var(--text-muted)' }}>
                            +{selectedUserIds.length - 24} lainnya
                          </span>
                        )}
                      </div>
                    )}

                    <div
                      className="max-h-48 overflow-y-auto divide-y rounded-lg border"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      {filteredPersonOptions.slice(0, 80).map((u) => {
                        const checked = selectedUserIds.includes(u.id);
                        const dev = deviceByUserId.get(u.id.trim().toUpperCase());
                        return (
                          <label
                            key={u.id}
                            className="flex items-center justify-between gap-2 px-2.5 py-1.5 text-xs cursor-pointer hover:bg-black/[0.02] dark:hover:bg-white/[0.03]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={(e) =>
                                  setSelectedUserIds((prev) =>
                                    e.target.checked
                                      ? [...prev, u.id]
                                      : prev.filter((x) => x !== u.id)
                                  )
                                }
                                className="rounded accent-emerald-600"
                              />
                              <div className="min-w-0">
                                <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {getCanonicalDaiName(u)}
                                </div>
                                <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                                  {u.id} · {u.provinsiPenempatan || '—'}
                                </div>
                              </div>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {dev?.installedApp && (
                                <span
                                  className="rounded-md bg-emerald-100 px-1.5 py-0.5 text-[9px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300"
                                  title="Sudah install app"
                                >
                                  App
                                </span>
                              )}
                              {dev?.notificationPermission === 'granted' && (
                                <span
                                  className="rounded-md bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300"
                                  title="Notifikasi aktif"
                                >
                                  Notif
                                </span>
                              )}
                            </div>
                          </label>
                        );
                      })}
                      {filteredPersonOptions.length > 80 && (
                        <div className="px-2.5 py-1.5 text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
                          Ketik nama/ID untuk mempersempit dari {filteredPersonOptions.length} hasil.
                        </div>
                      )}
                    </div>
                  </div>
                )}

                <div className="flex items-center justify-between pt-1 border-t text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                  <span style={{ color: 'var(--text-secondary)' }}>Ringkasan sasaran:</span>
                  <span className="font-extrabold" style={{ color: 'var(--accent-primary)' }}>
                    {formatNumberId(resolvedTargets.users.length)} Penerima
                  </span>
                </div>
              </div>
            </div>

            {/* Isi Notifikasi */}
            <div className="space-y-3">
              <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                3. Isi Pesan Notifikasi
              </label>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Judul Notifikasi <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  maxLength={140}
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Contoh: Batas Akhir Pengisian Laporan Kinerja Bulan Ini"
                  className="input-field text-xs"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Pesan Notifikasi <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  maxLength={1000}
                  value={body}
                  onChange={(e) => setBody(e.target.value)}
                  placeholder="Tulis isi pengumuman atau instruksi singkat yang akan muncul di perangkat penerima..."
                  className="input-field text-xs resize-y"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Prioritas
                  </label>
                  <select
                    value={priority}
                    onChange={(e) => setPriority(e.target.value as PushNotificationPriority)}
                    className="input-field text-xs"
                  >
                    <option value="normal">Normal</option>
                    <option value="penting">Penting</option>
                    <option value="mendesak">Mendesak</option>
                  </select>
                </div>

                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Buka Menu Saat Diklik
                  </label>
                  <select
                    value={targetMenu}
                    onChange={(e) => setTargetMenu(e.target.value)}
                    className="input-field text-xs"
                  >
                    {TARGET_MENU_OPTIONS.map((m) => (
                      <option key={m.value} value={m.value}>
                        {m.label}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
            </div>

            {/* Pratinjau & Tombol Kirim */}
            {(title.trim() || body.trim()) && (
              <div
                className="rounded-xl border p-3 space-y-1"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                <div className="flex items-center justify-between text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                  <span>Pratinjau Notifikasi HP</span>
                  <span>SAPADAI · Baru saja</span>
                </div>
                <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {title.trim() || 'Judul Notifikasi'}
                </div>
                <div className="text-[11px] whitespace-pre-line line-clamp-3" style={{ color: 'var(--text-secondary)' }}>
                  {body.trim() || 'Isi pesan notifikasi akan tampil di sini.'}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Jalur aktif:{' '}
                <strong>
                  {selectedChannels
                    .map((c) => (c === 'app' ? 'Aplikasi' : c === 'wa' ? 'WhatsApp' : 'Email'))
                    .join(' + ')}
                </strong>
                . Email dikirim dari lajnahdai.dpp@gmail.com.
              </span>
              <button
                type="submit"
                disabled={sending || resolvedTargets.users.length === 0 || selectedChannels.length === 0}
                className="btn-primary text-xs px-4 py-2.5 shrink-0"
              >
                {sending ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                <span>
                  {sending
                    ? 'Mengirim...'
                    : `Kirim Notifikasi (${formatNumberId(resolvedTargets.users.length)})`}
                </span>
              </button>
            </div>
          </form>

          {/* Riwayat Notifikasi Terkirim */}
          <div className="xl:col-span-5 panel-card p-4 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div>
                <div className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Riwayat Notifikasi Terkirim
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Total {campaigns.length} notifikasi tercatat
                </div>
              </div>
              <button
                type="button"
                onClick={() => void loadCampaigns()}
                disabled={loadingCampaigns}
                className="btn-secondary text-[11px] py-1.5 px-2.5"
              >
                <RefreshCw className={`h-3 w-3 ${loadingCampaigns ? 'animate-spin' : ''}`} />
                Muat Ulang
              </button>
            </div>

            {loadingCampaigns && campaigns.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
                Memuat riwayat push notifikasi...
              </div>
            ) : campaigns.length === 0 ? (
              <div className="py-10 text-center space-y-1.5">
                <Bell className="h-7 w-7 mx-auto opacity-30" style={{ color: 'var(--text-muted)' }} />
                <div className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Belum ada push notifikasi terkirim
                </div>
              </div>
            ) : (
              <div className="space-y-2.5 max-h-[640px] overflow-y-auto pr-0.5">
                {campaigns.map((c) => {
                  const canDelete =
                    isSuperAdmin || c.senderId.trim().toUpperCase() === currentUser.id.trim().toUpperCase();
                  return (
                    <div
                      key={c.id}
                      className="rounded-xl border p-3 space-y-2"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <span className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                              {c.title}
                            </span>
                            {c.priority === 'mendesak' && (
                              <span className="inline-flex items-center gap-0.5 rounded-full bg-rose-100 px-1.5 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                <AlertTriangle className="h-2.5 w-2.5" />
                                Mendesak
                              </span>
                            )}
                            {c.priority === 'penting' && (
                              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                Penting
                              </span>
                            )}
                          </div>
                          <p className="mt-1 text-[11px] line-clamp-2 whitespace-pre-line" style={{ color: 'var(--text-secondary)' }}>
                            {c.body}
                          </p>
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => setDetailCampaign(c)}
                            className="p-1.5 rounded-lg border hover:opacity-80 cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                            title="Lihat detail & pembaca"
                          >
                            <Eye className="h-3.5 w-3.5" />
                          </button>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={deletingId === c.id}
                              onClick={() => void handleDeleteCampaign(c.id)}
                              className="p-1.5 rounded-lg border text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                              style={{ borderColor: 'var(--border-subtle)' }}
                              title="Hapus notifikasi"
                            >
                              {deletingId === c.id ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Trash2 className="h-3.5 w-3.5" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Channel Badges & Delivery Summary */}
                      <div className="flex flex-wrap items-center gap-1.5">
                        {(c.channels && c.channels.length > 0 ? c.channels : (['app'] as NotificationChannelType[])).map((ch) => (
                          <span
                            key={ch}
                            className={`inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold ${
                              ch === 'wa'
                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300'
                                : ch === 'email'
                                  ? 'bg-violet-100 text-violet-700 dark:bg-violet-900/40 dark:text-violet-300'
                                  : 'bg-sky-100 text-sky-700 dark:bg-sky-900/40 dark:text-sky-300'
                            }`}
                          >
                            {ch === 'wa' ? 'WhatsApp' : ch === 'email' ? 'Email' : 'Aplikasi'}
                          </span>
                        ))}
                        {c.deliverySummary && (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            · {c.deliverySummary}
                          </span>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t text-[10px]" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        <span className="truncate">
                          Sasaran: <strong>{c.targetSummary}</strong>
                        </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400 shrink-0">
                          Dibaca {formatNumberId(c.readCount)} / {formatNumberId(c.recipientCount)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        <span>Oleh: {c.senderName}</span>
                        <span className="inline-flex items-center gap-1">
                          <Clock className="h-2.5 w-2.5" />
                          {c.createdAt}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 2: NOTIFIKASI OTOMATIS & REMINDER KINERJA (TERPADU)
          ================================================================ */}
      {activeTab === 'auto_notif' && isSuperAdmin && (
        <div className="space-y-3">
          <div className="panel-card p-2.5 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setAutoNotifSubTab('events')}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
                style={{
                  backgroundColor:
                    autoNotifSubTab === 'events' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    autoNotifSubTab === 'events'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <BellRing className="h-3.5 w-3.5" />
                Notifikasi Event &amp; Antrean
              </button>
              <button
                type="button"
                onClick={() => setAutoNotifSubTab('reminder')}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    autoNotifSubTab === 'reminder' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    autoNotifSubTab === 'reminder'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <CalendarClock className="h-3.5 w-3.5" />
                Reminder Laporan Kinerja
              </button>
              <button
                type="button"
                onClick={() => setAutoNotifSubTab('link_preview')}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor:
                    autoNotifSubTab === 'link_preview' ? 'var(--accent-soft)' : 'transparent',
                  color:
                    autoNotifSubTab === 'link_preview'
                      ? 'var(--accent-primary)'
                      : 'var(--text-secondary)',
                }}
              >
                <Link2 className="h-3.5 w-3.5" />
                Preview Link (WA &amp; Email)
              </button>
            </div>
            {triggersStatus && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Antrean: {triggersStatus.queueTriggerActive ? 'Aktif' : 'Nonaktif'} • Reminder:{' '}
                {triggersStatus.reminderTriggerActive ? 'Aktif' : 'Nonaktif'}
              </span>
            )}
          </div>

          <div className={autoNotifSubTab === 'events' ? 'block' : 'hidden'}>
            <WaAutoNotifTab
              config={notifConfig}
              triggersStatus={triggersStatus}
              loadingConfig={loadingNotifConfig}
              savingConfig={savingNotifConfig}
              syncingTriggers={syncingTriggers}
              groups={waGroups}
              loadingGroups={loadingWaGroups}
              actor={actor}
              onChangeConfig={handleChangeNotifConfig}
              onSaveConfig={handleSaveNotifConfig}
              onSyncTriggers={handleSyncTriggers}
              onRefreshGroups={() => loadWaGroups()}
              onToast={onToast}
            />
          </div>
          <div className={autoNotifSubTab === 'reminder' ? 'block' : 'hidden'}>
            <WaKinerjaReminderTab
              config={notifConfig}
              triggersStatus={triggersStatus}
              loadingConfig={loadingNotifConfig}
              savingConfig={savingNotifConfig}
              syncingTriggers={syncingTriggers}
              groups={waGroups}
              loadingGroups={loadingWaGroups}
              kelompokList={kelompokList}
              actor={actor}
              onChangeConfig={handleChangeNotifConfig}
              onSaveConfig={handleSaveNotifConfig}
              onSyncTriggers={handleSyncTriggers}
              onRefreshGroups={() => loadWaGroups()}
              onToast={onToast}
            />
          </div>
          <div className={autoNotifSubTab === 'link_preview' ? 'block' : 'hidden'}>
            <WaLinkPreviewStudioTab
              config={notifConfig}
              savingConfig={savingNotifConfig}
              groups={waGroups}
              loadingGroups={loadingWaGroups}
              actor={actor}
              onChangeConfig={handleChangeNotifConfig}
              onSaveConfig={handleSaveNotifConfig}
              onRefreshGroups={() => loadWaGroups()}
              onToast={onToast}
            />
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 3: STATUS INSTALASI & LOGIN MOBILE APP DAI
          ================================================================ */}
      {activeTab === 'device_status' && (
        <div className="space-y-3">
          {/* Penjelasan Mekanisme Pelacakan Install App */}
          <div
            className="rounded-xl border p-3 flex items-start gap-2.5 text-xs"
            style={{
              backgroundColor: 'var(--semantic-info-bg)',
              borderColor: 'var(--semantic-info-border)',
              color: 'var(--semantic-info-text)',
            }}
          >
            <Info className="h-4 w-4 shrink-0 mt-0.5" />
            <div className="space-y-0.5">
              <div className="font-bold">Info Pencatatan Status Instalasi Aplikasi Mobile</div>
              <p className="text-[11px] opacity-90">
                Jika seorang Dai baru memasang aplikasi SAPADAI di HP namun <strong>belum pernah login</strong> di dalam aplikasi tersebut, sistem belum mengetahui pemilik perangkat sehingga statusnya masih tampil <strong>Belum</strong>. Begitu Dai login minimal 1x melalui aplikasi mobile yang terpasang, status <strong>Install App</strong> dan <strong>Login Mobile App</strong> akan otomatis tercatat <strong>Sudah</strong>.
              </p>
            </div>
          </div>

          {/* KPI Cards */}
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
            <div className="panel-card p-3">
              <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Total Dai ({devActiveFilter})
              </div>
              <div className="mt-1 text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatNumberId(deviceKpis.total)}
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Sesuai filter wilayah/kelompok
              </div>
            </div>

            <button
              type="button"
              onClick={() =>
                setDevStatusFilter((prev) => (prev === 'INSTALLED' ? 'ALL' : 'INSTALLED'))
              }
              className="panel-card p-3 text-left cursor-pointer transition-all"
              style={{
                borderColor: devStatusFilter === 'INSTALLED' ? '#059669' : undefined,
              }}
            >
              <div className="text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                Sudah Install App
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold tabular-nums text-emerald-700 dark:text-emerald-400">
                  {formatNumberId(deviceKpis.installed)}
                </span>
                <span className="text-xs font-bold text-emerald-600">
                  ({pct(deviceKpis.installed, deviceKpis.total)})
                </span>
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Klik untuk filter daftar
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setDevStatusFilter((prev) => (prev === 'MOBILE_LOGIN' ? 'ALL' : 'MOBILE_LOGIN'))
              }
              className="panel-card p-3 text-left cursor-pointer transition-all"
              style={{
                borderColor: devStatusFilter === 'MOBILE_LOGIN' ? '#0284c7' : undefined,
              }}
            >
              <div className="text-[11px] font-semibold text-sky-700 dark:text-sky-400">
                Login via Mobile App
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold tabular-nums text-sky-700 dark:text-sky-400">
                  {formatNumberId(deviceKpis.mobileLogin)}
                </span>
                <span className="text-xs font-bold text-sky-600">
                  ({pct(deviceKpis.mobileLogin, deviceKpis.total)})
                </span>
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Pernah masuk mode aplikasi
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setDevStatusFilter((prev) => (prev === 'NOTIF_ON' ? 'ALL' : 'NOTIF_ON'))
              }
              className="panel-card p-3 text-left cursor-pointer transition-all"
              style={{
                borderColor: devStatusFilter === 'NOTIF_ON' ? '#7c3aed' : undefined,
              }}
            >
              <div className="text-[11px] font-semibold text-violet-700 dark:text-violet-400">
                Notifikasi Aktif
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold tabular-nums text-violet-700 dark:text-violet-400">
                  {formatNumberId(deviceKpis.notifOn)}
                </span>
                <span className="text-xs font-bold text-violet-600">
                  ({pct(deviceKpis.notifOn, deviceKpis.total)})
                </span>
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Izin notifikasi diizinkan
              </div>
            </button>

            <button
              type="button"
              onClick={() =>
                setDevStatusFilter((prev) => (prev === 'NOT_INSTALLED' ? 'ALL' : 'NOT_INSTALLED'))
              }
              className="panel-card p-3 text-left cursor-pointer transition-all"
              style={{
                borderColor: devStatusFilter === 'NOT_INSTALLED' ? '#e11d48' : undefined,
              }}
            >
              <div className="text-[11px] font-semibold text-rose-700 dark:text-rose-400">
                Belum Install App
              </div>
              <div className="mt-1 flex items-baseline gap-1.5">
                <span className="text-xl font-extrabold tabular-nums text-rose-700 dark:text-rose-400">
                  {formatNumberId(deviceKpis.notInstalled)}
                </span>
                <span className="text-xs font-bold text-rose-600">
                  ({pct(deviceKpis.notInstalled, deviceKpis.total)})
                </span>
              </div>
              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Belum terdeteksi pasang app
              </div>
            </button>
          </div>

          {/* Filter & Action Bar */}
          <div className="panel-card p-3 space-y-2.5">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-2">
              <div className="relative lg:col-span-2">
                <Search
                  className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={devSearch}
                  onChange={(e) => setDevSearch(e.target.value)}
                  placeholder="Cari nama Dai, ID, atau provinsi..."
                  className="input-field pl-8 py-1.5 text-xs"
                />
              </div>

              <select
                value={devStatusFilter}
                onChange={(e) => setDevStatusFilter(e.target.value as typeof devStatusFilter)}
                className="input-field py-1.5 text-xs"
              >
                <option value="ALL">Status App: Semua</option>
                <option value="INSTALLED">Sudah Install App</option>
                <option value="MOBILE_LOGIN">Sudah Login via Mobile App</option>
                <option value="NOT_INSTALLED">Belum Install App</option>
                <option value="NOT_MOBILE_LOGIN">Belum Login via Mobile App</option>
                <option value="NOTIF_ON">Notifikasi Aktif</option>
                <option value="NOTIF_OFF">Notifikasi Belum Aktif</option>
              </select>

              <select
                value={devKelompokFilter}
                onChange={(e) => setDevKelompokFilter(e.target.value)}
                className="input-field py-1.5 text-xs"
              >
                <option value="">Semua Kelompok</option>
                {kelompokList.map((k) => (
                  <option key={k.id} value={k.id}>
                    {k.namaKelompok}
                  </option>
                ))}
              </select>

              <select
                value={devProvinsiFilter}
                onChange={(e) => setDevProvinsiFilter(e.target.value)}
                className="input-field py-1.5 text-xs"
              >
                <option value="">Semua Provinsi ({provinsiOptions.length})</option>
                {provinsiOptions.map((p) => (
                  <option key={p} value={p}>
                    {p}
                  </option>
                ))}
              </select>

              <div className="flex items-center gap-1.5">
                <select
                  value={devActiveFilter}
                  onChange={(e) => setDevActiveFilter(e.target.value as 'Aktif' | 'Semua')}
                  className="input-field py-1.5 text-xs flex-1"
                >
                  <option value="Aktif">Dai Aktif</option>
                  <option value="Semua">Semua Status</option>
                </select>
                {isSuperAdmin && (
                  <select
                    value={devGenderFilter}
                    onChange={(e) => setDevGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
                    className="input-field py-1.5 text-xs flex-1"
                  >
                    <option value="ALL">Semua</option>
                    <option value="L">Dai</option>
                    <option value="P">Daiyah</option>
                  </select>
                )}
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                <Filter className="h-3.5 w-3.5" />
                <span>
                  Menampilkan <strong>{formatNumberId(filteredDeviceRows.length)}</strong> dari{' '}
                  {formatNumberId(deviceKpis.total)} Dai
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handlePushToFilteredDevices}
                  disabled={filteredDeviceRows.length === 0}
                  className="btn-primary text-xs py-1.5 px-3"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>Push ke Daftar Ini ({formatNumberId(filteredDeviceRows.length)})</span>
                </button>
                <button
                  type="button"
                  onClick={handleExportDevicesExcel}
                  disabled={filteredDeviceRows.length === 0}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh Excel</span>
                </button>
              </div>
            </div>
          </div>

          {/* Table */}
          <div className="panel-card overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] font-extrabold uppercase tracking-wider"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <th className="py-2.5 px-3 text-left">No</th>
                    <th className="py-2.5 px-3 text-left">Nama &amp; ID Dai</th>
                    <th className="py-2.5 px-3 text-left">Wilayah &amp; Kelompok</th>
                    <th className="py-2.5 px-3 text-center">Install App</th>
                    <th className="py-2.5 px-3 text-center">Login Mobile App</th>
                    <th className="py-2.5 px-3 text-center">Notifikasi</th>
                    <th className="py-2.5 px-3 text-left">Akses &amp; Perangkat Terakhir</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {pagedDeviceRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada data Dai yang cocok dengan filter ini.
                      </td>
                    </tr>
                  ) : (
                    pagedDeviceRows.map((row, idx) => {
                      const rowNum = (devPage - 1) * DEV_PAGE_SIZE + idx + 1;
                      const perm = row.device?.notificationPermission || 'default';
                      return (
                        <tr
                          key={row.user.id}
                          className="hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                        >
                          <td className="py-2.5 px-3 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {rowNum}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {getCanonicalDaiName(row.user)}
                            </div>
                            <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {row.user.id}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div style={{ color: 'var(--text-primary)' }}>
                              {row.user.provinsiPenempatan || '—'}
                            </div>
                            {row.kelompokNames.length > 0 && (
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {row.kelompokNames.join(', ')}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {row.installedApp ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2 py-0.5 text-[10px] font-bold text-emerald-700 dark:bg-emerald-900/40 dark:text-emerald-300">
                                <CheckCircle2 className="h-3 w-3" />
                                Sudah
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                                <XCircle className="h-3 w-3" />
                                Belum
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {row.loggedInViaMobileApp ? (
                              <div className="inline-flex flex-col items-center">
                                <span className="inline-flex items-center gap-1 rounded-full bg-sky-100 px-2 py-0.5 text-[10px] font-bold text-sky-700 dark:bg-sky-900/40 dark:text-sky-300">
                                  <UserCheck className="h-3 w-3" />
                                  Sudah ({row.device?.mobileAppLogins || 1}x)
                                </span>
                                {row.device?.lastMobileAppLoginAt && (
                                  <span className="text-[9px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                    {row.device.lastMobileAppLoginAt}
                                  </span>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                                Belum
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            {perm === 'granted' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-violet-100 px-2 py-0.5 text-[10px] font-bold text-violet-700 dark:bg-violet-900/40 dark:text-violet-300">
                                <BellRing className="h-3 w-3" />
                                Aktif
                              </span>
                            ) : perm === 'denied' ? (
                              <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2 py-0.5 text-[10px] font-bold text-rose-700 dark:bg-rose-900/40 dark:text-rose-300">
                                <BellOff className="h-3 w-3" />
                                Diblokir
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600 dark:bg-slate-800 dark:text-slate-400">
                                Belum
                              </span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {row.device ? (
                              <div>
                                <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {row.device.lastAccessMode || 'Browser Web'} ·{' '}
                                  <span className="font-normal">{row.device.lastPlatform || '-'}</span>
                                </div>
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  Terakhir aktif: {row.device.updatedAt || '-'} ({row.device.totalLogins || 1}x login)
                                </div>
                              </div>
                            ) : (
                              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                Belum tercatat login sejak pelacakan aktif
                              </span>
                            )}
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            {devTotalPages > 1 && (
              <div
                className="flex items-center justify-between gap-2 px-3 py-2.5 border-t text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span style={{ color: 'var(--text-muted)' }}>
                  Halaman {devPage} dari {devTotalPages}
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    disabled={devPage <= 1}
                    onClick={() => setDevPage((p) => Math.max(1, p - 1))}
                    className="btn-secondary text-xs py-1 px-2.5"
                  >
                    Sebelumnya
                  </button>
                  <button
                    type="button"
                    disabled={devPage >= devTotalPages}
                    onClick={() => setDevPage((p) => Math.min(devTotalPages, p + 1))}
                    className="btn-secondary text-xs py-1 px-2.5"
                  >
                    Berikutnya
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 3: PENGATURAN POP-UP BERANDA (KHUSUS SUPER ADMIN)
          ================================================================ */}
      {activeTab === 'popup_settings' && isSuperAdmin && (
        <form onSubmit={handleSavePopupSettings} className="panel-card p-4 space-y-3.5 w-full">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Pengaturan Pop-up Install App &amp; Aktifkan Notifikasi di Beranda
              </h2>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Atur apakah pop-up otomatis dimunculkan saat pengguna login atau membuka halaman Beranda.
              </p>
            </div>
            <button
              type="button"
              onClick={onPreviewPopup}
              className="btn-secondary text-xs py-1.5 px-3"
            >
              <Eye className="h-3.5 w-3.5" />
              Pratinjau Pop-up
            </button>
          </div>

          {/* Master Toggle */}
          <label
            className="flex items-center justify-between gap-3 rounded-xl border p-3.5 cursor-pointer"
            style={{
              borderColor: popupDraft.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: popupDraft.enabled ? 'var(--accent-soft)' : 'var(--bg-subtle)',
            }}
          >
            <div>
              <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Aktifkan Pop-up Otomatis di Beranda
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                Jika dimatikan, pop-up tidak muncul otomatis namun pengguna tetap bisa memasang aplikasi melalui tombol topbar / lonceng notifikasi.
              </div>
            </div>
            <input
              type="checkbox"
              checked={popupDraft.enabled}
              onChange={(e) => setPopupDraft((d) => ({ ...d, enabled: e.target.checked }))}
              className="h-5 w-5 rounded accent-emerald-600 shrink-0"
            />
          </label>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Frekuensi Kemunculan Pop-up
              </label>
              <select
                value={popupDraft.frequency}
                onChange={(e) =>
                  setPopupDraft((d) => ({
                    ...d,
                    frequency: e.target.value as AppPushPopupFrequency,
                  }))
                }
                className="input-field text-xs"
              >
                <option value="every_visit">Setiap kali login / membuka Beranda</option>
                <option value="once_per_session">Sekali saja per sesi login</option>
                <option value="once_per_day">Maksimal sekali sehari (tiap 24 jam)</option>
                <option value="disabled">Jangan munculkan otomatis</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Target Peran Pengguna
              </label>
              <select
                value={popupDraft.targetRoles}
                onChange={(e) =>
                  setPopupDraft((d) => ({
                    ...d,
                    targetRoles: e.target.value as 'all' | 'dai_only',
                  }))
                }
                className="input-field text-xs"
              >
                <option value="all">Semua Pengguna (Dai, Daiyah, Admin, Super Admin)</option>
                <option value="dai_only">Khusus Dai &amp; Daiyah Saja</option>
              </select>
            </div>
          </div>

          <label
            className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer text-xs"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-subtle)',
            }}
          >
            <input
              type="checkbox"
              checked={popupDraft.hideWhenBothActive}
              onChange={(e) =>
                setPopupDraft((d) => ({ ...d, hideWhenBothActive: e.target.checked }))
              }
              className="mt-0.5 rounded accent-emerald-600"
            />
            <div>
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                Sembunyikan otomatis jika App sudah terpasang & Notifikasi sudah aktif
              </div>
              <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                Dai yang sudah tercatat memasang aplikasi, login lewat Mobile App, dan mengaktifkan notifikasi selalu otomatis disembunyikan pop-up-nya saat login. Opsi ini juga menyembunyikan pop-up di perangkat yang keduanya sudah aktif.
              </div>
            </div>
          </label>

          <div className="space-y-2.5">
            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                Judul Pop-up
              </label>
              <input
                type="text"
                maxLength={140}
                value={popupDraft.customTitle}
                onChange={(e) => setPopupDraft((d) => ({ ...d, customTitle: e.target.value }))}
                className="input-field text-xs"
              />
            </div>

            <div>
              <label className="block text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                Pesan Ajakan
              </label>
              <textarea
                rows={3}
                maxLength={600}
                value={popupDraft.customMessage}
                onChange={(e) => setPopupDraft((d) => ({ ...d, customMessage: e.target.value }))}
                className="input-field text-xs resize-y"
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {popupConfig.updatedAt
                ? `Terakhir diperbarui: ${popupConfig.updatedAt} oleh ${popupConfig.updatedBy || 'Super Admin'}`
                : 'Belum pernah diubah'}
            </span>
            <button type="submit" disabled={savingPopup} className="btn-primary text-xs px-4 py-2">
              {savingPopup ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
              <span>{savingPopup ? 'Menyimpan...' : 'Simpan Pengaturan Pop-up'}</span>
            </button>
          </div>
        </form>
      )}

      {/* Modal Detail Pembaca Push Notifikasi */}
      <AppModal
        open={Boolean(detailCampaign)}
        onClose={() => setDetailCampaign(null)}
        maxWidthClass="max-w-lg"
        title={detailCampaign?.title || 'Detail Push Notifikasi'}
        subtitle={
          detailCampaign
            ? `Dikirim oleh ${detailCampaign.senderName} · ${detailCampaign.createdAt}`
            : undefined
        }
        footer={
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setDetailCampaign(null)}
              className="btn-secondary text-xs px-4 py-2"
            >
              Tutup
            </button>
          </div>
        }
      >
        {detailCampaign && (
          <div className="space-y-3 text-xs">
            <div
              className="rounded-xl border p-3 whitespace-pre-line leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {detailCampaign.body}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Sasaran</div>
                <div className="font-bold mt-0.5">{detailCampaign.targetSummary}</div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {formatNumberId(detailCampaign.recipientCount)} Penerima
                </div>
              </div>
              <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Sudah Dibaca</div>
                <div className="font-extrabold text-emerald-600 text-base mt-0.5">
                  {formatNumberId(detailCampaign.readCount)} / {formatNumberId(detailCampaign.recipientCount)}
                </div>
              </div>
            </div>

            <div>
              <div className="font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Daftar Pembaca ({detailCampaign.readBy.length})
              </div>
              {detailCampaign.readBy.length === 0 ? (
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Belum ada penerima yang menandai notifikasi ini dibaca.
                </p>
              ) : (
                <div
                  className="max-h-48 overflow-y-auto divide-y rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {detailCampaign.readBy.map((uid) => {
                    const u = userByIdMap.get(uid.trim().toUpperCase());
                    return (
                      <div key={uid} className="flex items-center justify-between px-3 py-1.5">
                        <span className="font-semibold">
                          {u ? getCanonicalDaiName(u) : uid}
                        </span>
                        <span className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {uid}
                        </span>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
