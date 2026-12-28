import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BellRing,
  CalendarClock,
  CheckCircle2,
  History,
  Lock,
  MessageCircle,
  MessageSquareText,
  PhoneCall,
  QrCode,
  RefreshCw,
  Send,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import type {
  ActiveGroupJobBanner,
  AdminAccount,
  AuthRole,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaReportRecord,
  KinerjaVerifikasiRecord,
  UserAccount,
  WaAdminPermissionConfig,
  WaDeviceItem,
  WaGatewayMeta,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
  WaSpecialContact,
} from '../types/sapadai';
import {
  normalizeWaPermissionConfig,
  resolveUserWaPermissions,
} from '../utils/waNumberValidation';
import { WaAdminAccessTab } from './whatsapp/WaAdminAccessTab';
import { WaAutoNotifTab } from './whatsapp/WaAutoNotifTab';
import { WaBroadcastComposeTab } from './whatsapp/WaBroadcastComposeTab';
import { WaBroadcastHistoryTab } from './whatsapp/WaBroadcastHistoryTab';
import { WaCheckNumberTab } from './whatsapp/WaCheckNumberTab';
import { WaConnectWAGateTab } from './whatsapp/WaConnectWAGateTab';
import { WaControlledGroupsTab } from './whatsapp/WaControlledGroupsTab';
import { WaKinerjaReminderTab } from './whatsapp/WaKinerjaReminderTab';
import { WaLiveChatWAGateTab } from './whatsapp/WaLiveChatWAGateTab';
import { mergeClientWaNotifConfig } from './whatsapp/waNotifDefaults';

type WaHubTabKey =
  | 'live_chat'
  | 'kirim_pesan'
  | 'riwayat_bc'
  | 'groups'
  | 'cek_nomor'
  | 'connect'
  | 'auto_notif'
  | 'admin_access';

interface WhatsAppHubModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  admins?: AdminAccount[];
  reports?: KinerjaReportRecord[];
  verifikasiList?: KinerjaVerifikasiRecord[];
  tanggunganRules?: KafalahTanggunganRule[];
  waAdminPermissions?: WaAdminPermissionConfig;
  onSaveWaAdminPermissions?: (
    cfg: WaAdminPermissionConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  onActiveJobChange?: (job: ActiveGroupJobBanner | null) => void;
  onToast: (msg: string) => void;
}

export const WhatsAppHubModule: React.FC<WhatsAppHubModuleProps> = ({
  role,
  currentUser,
  users,
  kelompokList,
  admins = [],
  reports = [],
  verifikasiList = [],
  tanggunganRules = [],
  waAdminPermissions,
  onSaveWaAdminPermissions,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';

  const actor = useMemo(
    () => ({
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: role,
    }),
    [currentUser.id, currentUser.namaLengkap, role]
  );

  const normalizedPermissions = useMemo(
    () => normalizeWaPermissionConfig(waAdminPermissions),
    [waAdminPermissions]
  );

  const userPerms = useMemo(
    () => resolveUserWaPermissions(role, currentUser.id, normalizedPermissions),
    [role, currentUser.id, normalizedPermissions]
  );

  const availableTabs = useMemo(() => {
    const defs: Array<{
      key: WaHubTabKey;
      label: string;
      shortLabel: string;
      icon: React.FC<{ className?: string }>;
      allowed: boolean;
    }> = [
      {
        key: 'live_chat',
        label: 'Obrolan WA',
        shortLabel: 'Obrolan',
        icon: MessageSquareText,
        allowed: userPerms.flags.live_chat,
      },
      {
        key: 'kirim_pesan',
        label: 'Kirim Pesan',
        shortLabel: 'Kirim',
        icon: Send,
        allowed: userPerms.flags.kirim_pesan,
      },
      {
        key: 'riwayat_bc',
        label: 'Riwayat BC',
        shortLabel: 'Riwayat BC',
        icon: History,
        allowed: userPerms.flags.riwayat_bc,
      },
      {
        key: 'groups',
        label: 'Grup WA Terkontrol',
        shortLabel: 'Grup WA',
        icon: Users,
        allowed: userPerms.flags.groups,
      },
      {
        key: 'cek_nomor',
        label: 'Cek Nomor WA',
        shortLabel: 'Cek Nomor',
        icon: PhoneCall,
        allowed: userPerms.flags.cek_nomor,
      },
      {
        key: 'connect',
        label: 'Perangkat & Konek WA',
        shortLabel: 'Konek WA',
        icon: QrCode,
        allowed: userPerms.flags.connect,
      },
      {
        key: 'auto_notif',
        label: 'Notifikasi Otomatis',
        shortLabel: 'Notif Auto',
        icon: BellRing,
        allowed: userPerms.flags.auto_notif,
      },
      {
        key: 'admin_access',
        label: 'Hak Akses Admin',
        shortLabel: 'Akses Admin',
        icon: ShieldCheck,
        allowed: isSuperAdmin,
      },
    ];
    return defs.filter((d) => d.allowed);
  }, [userPerms.flags, isSuperAdmin]);

  const [activeTab, setActiveTab] = useState<WaHubTabKey>(() => {
    const first = availableTabs[0]?.key;
    return first || 'live_chat';
  });
  const [autoNotifSubTab, setAutoNotifSubTab] = useState<'events' | 'reminder'>('events');

  // Keep activeTab valid when permissions or role change
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  // WAGate Device state
  const [devices, setDevices] = useState<WaDeviceItem[]>([]);
  const [activeSessionId, setActiveSessionId] = useState<string>('');
  const [quota, setQuota] = useState<{ used: number; max: number } | undefined>(undefined);
  const [gatewayMeta, setGatewayMeta] = useState<WaGatewayMeta | undefined>(undefined);
  const [configured, setConfigured] = useState<boolean>(true);
  const [loadingDevices, setLoadingDevices] = useState<boolean>(false);

  // Groups & Audit Rules state
  const [groups, setGroups] = useState<WaLiveGroupItem[]>([]);
  const [groupDetailsMap, setGroupDetailsMap] = useState<Record<string, WaLiveGroupItem>>({});
  const [loadingGroups, setLoadingGroups] = useState<boolean>(false);
  const [auditRules, setAuditRules] = useState<WaGroupAuditRule[]>(
    () => apiService.getCachedWaAuditConfig().groupRules
  );
  const [specialContacts, setSpecialContacts] = useState<WaSpecialContact[]>(
    () => apiService.getCachedWaAuditConfig().specialContacts
  );

  // Auto-Notif & Reminder Kinerja state
  const [notifConfig, setNotifConfig] = useState<WaNotifAutomationConfig>(() =>
    mergeClientWaNotifConfig(apiService.getCachedWaNotifConfig())
  );
  const [triggersStatus, setTriggersStatus] = useState<{
    queueTriggerActive: boolean;
    reminderTriggerActive: boolean;
  } | null>(null);
  const [loadingNotifConfig, setLoadingNotifConfig] = useState<boolean>(false);
  const [savingNotifConfig, setSavingNotifConfig] = useState<boolean>(false);
  const [syncingTriggers, setSyncingTriggers] = useState<boolean>(false);
  const [historyRefreshNonce, setHistoryRefreshNonce] = useState<number>(0);

  const loadDevices = useCallback(async () => {
    setLoadingDevices(true);
    try {
      const res = await apiService.waListDevices(actor);
      setConfigured(res.configured !== false);
      if (res.gatewayMeta) setGatewayMeta(res.gatewayMeta);
      if (res.quota) setQuota(res.quota);
      if (res.ok) {
        const list = res.devices || [];
        setDevices(list);
        const preferred =
          res.activeSessionId ||
          list.find((d) => d.status === 'CONNECTED')?.sessionId ||
          list[0]?.sessionId ||
          '';
        setActiveSessionId((prev) => {
          if (prev && list.some((d) => d.sessionId === prev)) return prev;
          return preferred;
        });
      }
    } finally {
      setLoadingDevices(false);
    }
  }, [actor]);

  const loadGroups = useCallback(
    async (sessionOverride?: string) => {
      const sid = sessionOverride !== undefined ? sessionOverride : activeSessionId;
      setLoadingGroups(true);
      try {
        const res = await apiService.waListGroups({
          ...actor,
          sessionId: sid || undefined,
        });
        if (res.ok) {
          setGroups(res.groups || []);
        }
      } finally {
        setLoadingGroups(false);
      }
    },
    [actor, activeSessionId]
  );

  const loadGroupDetail = useCallback(
    async (groupJid: string): Promise<WaLiveGroupItem | null> => {
      const res = await apiService.waGetGroupDetail(groupJid, {
        ...actor,
        sessionId: activeSessionId || undefined,
      });
      if (res.ok && res.group) {
        setGroupDetailsMap((prev) => ({ ...prev, [groupJid]: res.group! }));
        return res.group;
      }
      if (res.error) onToast(res.error);
      return null;
    },
    [actor, activeSessionId, onToast]
  );

  const loadAuditConfig = useCallback(async () => {
    const res = await apiService.getWaAuditConfig(actor);
    if (res.ok) {
      setAuditRules(res.groupRules || []);
      setSpecialContacts(res.specialContacts || []);
    }
  }, [actor]);

  const loadNotifConfig = useCallback(async () => {
    if (!userPerms.flags.auto_notif) return;
    setLoadingNotifConfig(true);
    try {
      const res = await apiService.getWaNotifConfig(actor);
      if (res.config) {
        setNotifConfig(mergeClientWaNotifConfig(res.config));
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
  }, [actor, userPerms.flags.auto_notif]);

  // Initial load
  useEffect(() => {
    void loadDevices();
    void loadAuditConfig();
  }, [loadDevices, loadAuditConfig]);

  // Load groups once activeSessionId resolves or when entering tabs that need groups
  useEffect(() => {
    if (
      activeTab === 'groups' ||
      activeTab === 'kirim_pesan' ||
      activeTab === 'auto_notif'
    ) {
      if (groups.length === 0 && !loadingGroups) {
        void loadGroups();
      }
    }
  }, [activeTab, groups.length, loadingGroups, loadGroups]);

  // Load Auto-Notif config when entering auto_notif tab
  useEffect(() => {
    if (activeTab === 'auto_notif' && userPerms.flags.auto_notif) {
      void loadNotifConfig();
    }
  }, [activeTab, userPerms.flags.auto_notif, loadNotifConfig]);

  const handleSelectActiveSession = useCallback(
    async (sessionId: string) => {
      setActiveSessionId(sessionId);
      setGroupDetailsMap({});
      if (isSuperAdmin) {
        const res = await apiService.waSetActiveSession(sessionId, actor);
        if (res.ok) {
          onToast(`Perangkat aktif diubah ke ${sessionId}.`);
        } else if (res.error) {
          onToast(res.error);
        }
      }
      void loadGroups(sessionId);
    },
    [actor, isSuperAdmin, loadGroups, onToast]
  );

  const handleSaveRule = useCallback(
    async (rule: Omit<WaGroupAuditRule, 'id'> & { id?: string }) => {
      const res = await apiService.saveWaGroupRule(rule, actor);
      if (res.ok) {
        setAuditRules(res.groupRules);
        onToast(`Grup terkontrol "${rule.groupName}" berhasil disimpan.`);
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan grup terkontrol.');
      }
    },
    [actor, onToast]
  );

  const handleDeleteRule = useCallback(
    async (ruleId: string) => {
      const res = await apiService.deleteWaGroupRule(ruleId, actor);
      if (res.ok) {
        setAuditRules(res.groupRules);
        onToast('Grup dilepas dari daftar kontrol.');
      } else {
        onToast(res.error || 'Gagal menghapus aturan grup.');
      }
    },
    [actor, onToast]
  );

  const handleSaveSpecialContact = useCallback(
    async (c: Omit<WaSpecialContact, 'id'> & { id?: string }) => {
      const res = await apiService.saveWaSpecialContact(c, actor);
      if (res.ok) {
        setSpecialContacts(res.specialContacts);
        onToast(`Kontak pengecualian "${c.nama}" disimpan.`);
      } else {
        onToast(res.error || 'Gagal menyimpan daftar pengecualian.');
      }
    },
    [actor, onToast]
  );

  const handleDeleteSpecialContact = useCallback(
    async (id: string) => {
      const res = await apiService.deleteWaSpecialContact(id, actor);
      if (res.ok) {
        setSpecialContacts(res.specialContacts);
        onToast('Kontak dihapus dari daftar pengecualian.');
      } else {
        onToast(res.error || 'Gagal menghapus kontak pengecualian.');
      }
    },
    [actor, onToast]
  );

  const handleSaveNotifConfig = useCallback(
    async (next?: WaNotifAutomationConfig) => {
      const payload = next || notifConfig;
      setSavingNotifConfig(true);
      try {
        const res = await apiService.saveWaNotifConfig(payload, actor);
        if (res.ok) {
          if (res.config) setNotifConfig(mergeClientWaNotifConfig(res.config));
          onToast('Pengaturan notifikasi otomatis berhasil disimpan.');
        } else {
          onToast(res.error || 'Gagal menyimpan pengaturan notifikasi otomatis.');
        }
      } finally {
        setSavingNotifConfig(false);
      }
    },
    [actor, notifConfig, onToast]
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

  const activeDevice = useMemo(
    () =>
      devices.find((d) => d.sessionId === activeSessionId) ||
      devices.find((d) => d.status === 'CONNECTED') ||
      devices[0] ||
      null,
    [devices, activeSessionId]
  );

  const connectedCount = useMemo(
    () => devices.filter((d) => d.status === 'CONNECTED').length,
    [devices]
  );

  if (!userPerms.hasAnyAccess || availableTabs.length === 0) {
    return (
      <div className="panel-card p-8 text-center space-y-3">
        <div
          className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl"
          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
        >
          <Lock className="h-6 w-6" />
        </div>
        <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Akses Menu WhatsApp Belum Diaktifkan
        </h2>
        <p className="mx-auto max-w-md text-xs" style={{ color: 'var(--text-secondary)' }}>
          Super Admin belum mengaktifkan fitur WhatsApp untuk akun Anda. Hubungi Super Admin jika Anda memerlukan akses Obrolan WA, Kirim Pesan, Grup WA, atau Cek Nomor.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {/* Compact WAGate Top Bar */}
      <div className="panel-card p-3 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-2xl bg-emerald-600 text-white shadow-sm">
              <MessageCircle className="h-5 w-5" />
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h1 className="text-base font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                  WhatsApp Gateway
                </h1>
                {!configured ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800 dark:bg-amber-900/40 dark:text-amber-300">
                    <WifiOff className="h-3 w-3" />
                    Token Belum Diatur
                  </span>
                ) : connectedCount > 0 ? (
                  <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300">
                    <Wifi className="h-3 w-3" />
                    {connectedCount} Perangkat Terhubung
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-[11px] font-bold text-rose-800 dark:bg-rose-900/40 dark:text-rose-300">
                    <WifiOff className="h-3 w-3" />
                    Belum Terhubung
                  </span>
                )}
              </div>
              <p className="text-[11px] truncate" style={{ color: 'var(--text-secondary)' }}>
                {activeDevice
                  ? `Perangkat aktif: ${activeDevice.name || activeDevice.sessionId}${activeDevice.phone ? ` (${activeDevice.phone})` : ''}`
                  : 'Koneksi WA, Obrolan Langsung, Cek Nomor Aktif, Kontrol Grup, Broadcast & Riwayat'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {devices.length > 1 && (
              <select
                value={activeSessionId}
                onChange={(e) => void handleSelectActiveSession(e.target.value)}
                className="input-field py-1.5 text-xs max-w-[210px]"
                title="Pilih perangkat WA aktif"
              >
                {devices.map((d) => (
                  <option key={d.sessionId} value={d.sessionId}>
                    {d.status === 'CONNECTED' ? '🟢 ' : '⚪ '}
                    {d.name || d.sessionId}
                    {d.phone ? ` (${d.phone})` : ''}
                  </option>
                ))}
              </select>
            )}
            <button
              type="button"
              onClick={() => void loadDevices()}
              disabled={loadingDevices}
              className="btn-secondary text-xs py-1.5 px-2.5"
              title="Muat ulang status perangkat WA"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingDevices ? 'animate-spin' : ''}`} />
              <span className="hidden sm:inline">Segarkan</span>
            </button>
          </div>
        </div>

        {/* Navigation Tabs (filtered by role & Super Admin permission settings) */}
        <div
          className="flex items-center gap-1.5 overflow-x-auto pb-0.5 pt-1 border-t"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          {availableTabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold transition-all cursor-pointer ${
                  active ? 'shadow-sm' : 'hover:opacity-90'
                }`}
                style={{
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span className="hidden md:inline">{tab.label}</span>
                <span className="md:hidden">{tab.shortLabel}</span>
                {tab.key === 'groups' && auditRules.length > 0 && (
                  <span
                    className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold leading-none"
                    style={{
                      backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'var(--bg-surface)',
                      color: active ? '#ffffff' : 'var(--accent-primary)',
                    }}
                  >
                    {auditRules.length}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </div>

      {/* Active Tab Body */}
      {activeTab === 'live_chat' && userPerms.flags.live_chat && (
        <WaLiveChatWAGateTab
          actor={actor}
          devices={devices}
          activeSessionId={activeSessionId}
          users={users}
          onToast={onToast}
        />
      )}

      {activeTab === 'kirim_pesan' && userPerms.flags.kirim_pesan && (
        <WaBroadcastComposeTab
          actor={actor}
          devices={devices}
          activeSessionId={activeSessionId}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          auditRules={auditRules}
          reports={reports}
          verifikasiList={verifikasiList}
          tanggunganRules={tanggunganRules}
          onSentSuccess={() => {
            setHistoryRefreshNonce((n) => n + 1);
            if (userPerms.flags.riwayat_bc) {
              setActiveTab('riwayat_bc');
            }
          }}
          onToast={onToast}
        />
      )}

      {activeTab === 'riwayat_bc' && userPerms.flags.riwayat_bc && (
        <WaBroadcastHistoryTab
          key={`bc-hist-${historyRefreshNonce}`}
          actor={actor}
          onToast={onToast}
        />
      )}

      {activeTab === 'groups' && userPerms.flags.groups && (
        <WaControlledGroupsTab
          actor={actor}
          activeSessionId={activeSessionId}
          groups={groups}
          groupDetailsMap={groupDetailsMap}
          loadingGroups={loadingGroups}
          users={users}
          kelompokList={kelompokList}
          auditRules={auditRules}
          specialContacts={specialContacts}
          onRefreshGroups={() => loadGroups()}
          onLoadGroupDetail={loadGroupDetail}
          onSaveRule={handleSaveRule}
          onDeleteRule={handleDeleteRule}
          onSaveSpecialContact={handleSaveSpecialContact}
          onDeleteSpecialContact={handleDeleteSpecialContact}
          onToast={onToast}
        />
      )}

      {activeTab === 'cek_nomor' && userPerms.flags.cek_nomor && (
        <WaCheckNumberTab
          activeSessionId={activeSessionId}
          users={users}
          kelompokList={kelompokList}
          onToast={onToast}
        />
      )}

      {activeTab === 'connect' && userPerms.flags.connect && (
        <WaConnectWAGateTab
          actor={actor}
          isSuperAdmin={isSuperAdmin}
          devices={devices}
          activeSessionId={activeSessionId}
          quota={quota}
          gatewayMeta={gatewayMeta}
          configured={configured}
          loading={loadingDevices}
          onRefresh={loadDevices}
          onSelectActiveSession={handleSelectActiveSession}
          onToast={onToast}
        />
      )}

      {activeTab === 'auto_notif' && userPerms.flags.auto_notif && (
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
                Notifikasi Event & Antrean
              </button>
              <button
                type="button"
                onClick={() => setAutoNotifSubTab('reminder')}
                className="inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-bold cursor-pointer"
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
            </div>
            {triggersStatus && (
              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300">
                <CheckCircle2 className="h-3.5 w-3.5" />
                Antrean: {triggersStatus.queueTriggerActive ? 'Aktif' : 'Nonaktif'} • Reminder:{' '}
                {triggersStatus.reminderTriggerActive ? 'Aktif' : 'Nonaktif'}
              </span>
            )}
          </div>

          {autoNotifSubTab === 'events' ? (
            <WaAutoNotifTab
              config={notifConfig}
              triggersStatus={triggersStatus}
              loadingConfig={loadingNotifConfig}
              savingConfig={savingNotifConfig}
              syncingTriggers={syncingTriggers}
              groups={groups}
              loadingGroups={loadingGroups}
              actor={actor}
              onChangeConfig={setNotifConfig}
              onSaveConfig={handleSaveNotifConfig}
              onSyncTriggers={handleSyncTriggers}
              onRefreshGroups={() => loadGroups()}
              onToast={onToast}
            />
          ) : (
            <WaKinerjaReminderTab
              config={notifConfig}
              triggersStatus={triggersStatus}
              loadingConfig={loadingNotifConfig}
              savingConfig={savingNotifConfig}
              syncingTriggers={syncingTriggers}
              groups={groups}
              loadingGroups={loadingGroups}
              kelompokList={kelompokList}
              actor={actor}
              onChangeConfig={setNotifConfig}
              onSaveConfig={handleSaveNotifConfig}
              onSyncTriggers={handleSyncTriggers}
              onRefreshGroups={() => loadGroups()}
              onToast={onToast}
            />
          )}
        </div>
      )}

      {activeTab === 'admin_access' && isSuperAdmin && onSaveWaAdminPermissions && (
        <WaAdminAccessTab
          admins={admins}
          config={normalizedPermissions}
          onSave={onSaveWaAdminPermissions}
          onToast={onToast}
        />
      )}
    </div>
  );
};
