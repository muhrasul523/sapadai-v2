import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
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
import { normalizeWhatsApp } from '../utils/formatters';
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
  WaSpecialContact,
} from '../types/sapadai';
import {
  normalizeWaPermissionConfig,
  resolveUserWaPermissions,
} from '../utils/waNumberValidation';
import { WaAdminAccessTab } from './whatsapp/WaAdminAccessTab';
import { WaBroadcastComposeTab } from './whatsapp/WaBroadcastComposeTab';
import { WaBroadcastHistoryTab } from './whatsapp/WaBroadcastHistoryTab';
import { WaCheckNumberTab } from './whatsapp/WaCheckNumberTab';
import { WaConnectWAGateTab } from './whatsapp/WaConnectWAGateTab';
import { WaControlledGroupsTab } from './whatsapp/WaControlledGroupsTab';
import { WaLiveChatWAGateTab } from './whatsapp/WaLiveChatWAGateTab';

type WaHubTabKey =
  | 'live_chat'
  | 'kirim_pesan'
  | 'riwayat_bc'
  | 'groups'
  | 'cek_nomor'
  | 'connect'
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

function extractParticipantMatchKeys(
  input: { phone?: string; jid?: string } | string
): string[] {
  const keys = new Set<string>();
  const addRaw = (rawVal?: string) => {
    const raw = String(rawVal || '').trim();
    if (!raw) return;
    const lower = raw.toLowerCase();
    if (lower.includes('@')) {
      keys.add(lower);
    }
    const base = lower.includes('@') ? lower.split('@')[0] : lower;
    if (!lower.endsWith('@lid')) {
      const norm = normalizeWhatsApp(base);
      if (norm && norm.length >= 8) {
        keys.add(norm);
        if (norm.length >= 10) keys.add(`tail:${norm.slice(-10)}`);
      }
      const digits = base.replace(/\D+/g, '');
      if (digits.length >= 8) {
        keys.add(digits);
        if (digits.length >= 10) keys.add(`tail:${digits.slice(-10)}`);
      }
    } else if (base) {
      keys.add(`lid:${base}`);
    }
  };
  if (typeof input === 'string') {
    addRaw(input);
  } else if (input) {
    addRaw(input.phone);
    addRaw(input.jid);
  }
  return Array.from(keys);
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
  const [visitedTabs, setVisitedTabs] = useState<WaHubTabKey[]>(() => {
    const first = availableTabs[0]?.key;
    return [first || 'live_chat'];
  });

  // Keep activeTab valid when permissions or role change, and track visited tabs
  useEffect(() => {
    if (availableTabs.length > 0 && !availableTabs.some((t) => t.key === activeTab)) {
      setActiveTab(availableTabs[0].key);
    }
  }, [availableTabs, activeTab]);

  useEffect(() => {
    setVisitedTabs((prev) => (prev.includes(activeTab) ? prev : [...prev, activeTab]));
  }, [activeTab]);

  const isDeviceConnected = useCallback(
    (d: WaDeviceItem) =>
      Boolean(d.connected) || String(d.status || '').toUpperCase() === 'CONNECTED',
    []
  );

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

  const [historyRefreshNonce, setHistoryRefreshNonce] = useState<number>(0);

  // Anti-bounce & serial queue state for WhatsApp group participant mutations
  const pendingRemovedByGroupRef = useRef<Map<string, Map<string, number>>>(new Map());
  const groupActionQueueRef = useRef<Map<string, Promise<void>>>(new Map());
  const activeGroupMutationCountRef = useRef<Map<string, number>>(new Map());
  const groupBatchStatsRef = useRef<
    Map<string, { removeOk: number; promoteOk: number; demoteOk: number; lastLabel: string }>
  >(new Map());
  const groupDetailSeqRef = useRef<Map<string, number>>(new Map());
  const groupRefreshTimerRef = useRef<Map<string, number>>(new Map());
  const [pendingGroupActionCounts, setPendingGroupActionCounts] = useState<Record<string, number>>(
    {}
  );

  useEffect(() => {
    const timers = groupRefreshTimerRef.current;
    return () => {
      timers.forEach((timerId) => window.clearTimeout(timerId));
      timers.clear();
    };
  }, []);

  const filterTombstonedGroup = useCallback(
    (groupJid: string, group: WaLiveGroupItem): WaLiveGroupItem => {
      const removedMap = pendingRemovedByGroupRef.current.get(groupJid);
      if (!removedMap || removedMap.size === 0 || !Array.isArray(group.participants)) {
        return group;
      }
      const now = Date.now();
      for (const [k, exp] of removedMap.entries()) {
        if (exp <= now) removedMap.delete(k);
      }
      if (removedMap.size === 0) return group;
      const filteredParticipants = group.participants.filter(
        (p) => !extractParticipantMatchKeys(p).some((k) => removedMap.has(k))
      );
      if (filteredParticipants.length === group.participants.length) return group;
      return {
        ...group,
        participants: filteredParticipants,
        participantCount: filteredParticipants.length,
      };
    },
    []
  );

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
          list.find((d) => isDeviceConnected(d))?.sessionId ||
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
  }, [actor, isDeviceConnected]);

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
      const seq = (groupDetailSeqRef.current.get(groupJid) || 0) + 1;
      groupDetailSeqRef.current.set(groupJid, seq);
      const res = await apiService.waGetGroupDetail(groupJid, {
        ...actor,
        sessionId: activeSessionId || undefined,
      });
      // Abaikan respons lama jika sudah ada mutasi atau muat ulang lebih baru
      if (groupDetailSeqRef.current.get(groupJid) !== seq) {
        return null;
      }
      if (res.ok && res.group) {
        const cleaned = filterTombstonedGroup(groupJid, res.group);
        setGroupDetailsMap((prev) => ({ ...prev, [groupJid]: cleaned }));
        setGroups((prev) =>
          prev.map((g) =>
            g.jid === groupJid
              ? {
                  ...g,
                  participantCount: cleaned.participants?.length ?? cleaned.participantCount ?? g.participantCount,
                }
              : g
          )
        );
        return cleaned;
      }
      if (res.error) onToast(res.error);
      return null;
    },
    [actor, activeSessionId, filterTombstonedGroup, onToast]
  );

  const handleGroupParticipantAction = useCallback(
    (params: {
      groupJid: string;
      target: string;
      action: 'remove' | 'promote' | 'demote';
      label?: string;
    }) => {
      const { groupJid, target, action, label } = params;
      if (!groupJid || !target) return;

      const targetKeys = extractParticipantMatchKeys(target);
      const targetKeySet = new Set(targetKeys);

      // 1. Batalkan respons loadGroupDetail in-flight & timer refresh tertunda agar data lama tidak menimpa UI
      groupDetailSeqRef.current.set(groupJid, (groupDetailSeqRef.current.get(groupJid) || 0) + 1);
      const existingTimer = groupRefreshTimerRef.current.get(groupJid);
      if (existingTimer) {
        window.clearTimeout(existingTimer);
        groupRefreshTimerRef.current.delete(groupJid);
      }

      // 2. Perbarui UI seketika secara optimistik + pasang tombstone untuk aksi keluarkan
      if (action === 'remove') {
        let removedMap = pendingRemovedByGroupRef.current.get(groupJid);
        if (!removedMap) {
          removedMap = new Map<string, number>();
          pendingRemovedByGroupRef.current.set(groupJid, removedMap);
        }
        const inFlightExpiry = Date.now() + 120_000;
        targetKeys.forEach((k) => removedMap!.set(k, inFlightExpiry));

        setGroupDetailsMap((prev) => {
          const cur = prev[groupJid];
          if (!cur || !Array.isArray(cur.participants)) return prev;
          const nextParticipants = cur.participants.filter(
            (p) => !extractParticipantMatchKeys(p).some((k) => targetKeySet.has(k))
          );
          if (nextParticipants.length === cur.participants.length) return prev;
          return {
            ...prev,
            [groupJid]: {
              ...cur,
              participants: nextParticipants,
              participantCount: nextParticipants.length,
            },
          };
        });
        setGroups((prev) =>
          prev.map((g) =>
            g.jid === groupJid
              ? { ...g, participantCount: Math.max(0, (g.participantCount || 0) - 1) }
              : g
          )
        );
      } else {
        setGroupDetailsMap((prev) => {
          const cur = prev[groupJid];
          if (!cur || !Array.isArray(cur.participants)) return prev;
          const isPromote = action === 'promote';
          const nextRole: 'Admin' | 'Anggota' = isPromote ? 'Admin' : 'Anggota';
          const nextParticipants = cur.participants.map((p) =>
            extractParticipantMatchKeys(p).some((k) => targetKeySet.has(k))
              ? { ...p, isAdmin: isPromote, role: nextRole }
              : p
          );
          return {
            ...prev,
            [groupJid]: { ...cur, participants: nextParticipants },
          };
        });
      }

      // 3. Antrekan eksekusi ke server secara serial per grup agar klik cepat berurutan tidak bentrok
      const nextCount = (activeGroupMutationCountRef.current.get(groupJid) || 0) + 1;
      activeGroupMutationCountRef.current.set(groupJid, nextCount);
      setPendingGroupActionCounts((prev) => ({ ...prev, [groupJid]: nextCount }));

      const prevChain = groupActionQueueRef.current.get(groupJid) || Promise.resolve();
      const nextChain = prevChain
        .catch(() => undefined)
        .then(async () => {
          try {
            const res = await apiService.waGroupParticipantsAction({
              groupJid,
              participantAction: action,
              participants: [target],
              sessionId: activeSessionId || undefined,
              ...actor,
            });
            if (res.ok) {
              if (action === 'remove') {
                const removedMap = pendingRemovedByGroupRef.current.get(groupJid);
                if (removedMap) {
                  const settledExpiry = Date.now() + 45_000;
                  targetKeys.forEach((k) => removedMap.set(k, settledExpiry));
                }
              }
              const stats = groupBatchStatsRef.current.get(groupJid) || {
                removeOk: 0,
                promoteOk: 0,
                demoteOk: 0,
                lastLabel: '',
              };
              if (action === 'remove') stats.removeOk += 1;
              else if (action === 'promote') stats.promoteOk += 1;
              else stats.demoteOk += 1;
              stats.lastLabel = label || target;
              groupBatchStatsRef.current.set(groupJid, stats);
            } else {
              if (action === 'remove') {
                const removedMap = pendingRemovedByGroupRef.current.get(groupJid);
                if (removedMap) {
                  targetKeys.forEach((k) => removedMap.delete(k));
                }
              }
              onToast(
                res.error ||
                  `Gagal memproses ${label || target} (pastikan nomor WA SAPADAI adalah Admin grup).`
              );
            }
          } finally {
            const remaining = Math.max(
              0,
              (activeGroupMutationCountRef.current.get(groupJid) || 1) - 1
            );
            activeGroupMutationCountRef.current.set(groupJid, remaining);
            setPendingGroupActionCounts((prev) => {
              if (remaining <= 0) {
                const copy = { ...prev };
                delete copy[groupJid];
                return copy;
              }
              return { ...prev, [groupJid]: remaining };
            });

            if (remaining === 0) {
              const stats = groupBatchStatsRef.current.get(groupJid);
              groupBatchStatsRef.current.delete(groupJid);
              if (stats) {
                if (stats.removeOk === 1 && stats.promoteOk === 0 && stats.demoteOk === 0) {
                  onToast(`${stats.lastLabel} berhasil dikeluarkan dari grup.`);
                } else if (stats.removeOk > 1) {
                  onToast(`${stats.removeOk} peserta berhasil dikeluarkan dari grup.`);
                } else if (stats.promoteOk > 0) {
                  onToast(
                    stats.promoteOk === 1
                      ? `${stats.lastLabel} berhasil dijadikan Admin grup.`
                      : `${stats.promoteOk} peserta berhasil dijadikan Admin grup.`
                  );
                } else if (stats.demoteOk > 0) {
                  onToast(
                    stats.demoteOk === 1
                      ? `${stats.lastLabel} diturunkan dari Admin grup.`
                      : `${stats.demoteOk} peserta diturunkan dari Admin grup.`
                  );
                }
              }

              const oldTimer = groupRefreshTimerRef.current.get(groupJid);
              if (oldTimer) window.clearTimeout(oldTimer);
              const timerId = window.setTimeout(() => {
                groupRefreshTimerRef.current.delete(groupJid);
                if ((activeGroupMutationCountRef.current.get(groupJid) || 0) === 0) {
                  void loadGroupDetail(groupJid);
                }
              }, 1600);
              groupRefreshTimerRef.current.set(groupJid, timerId);
            }
          }
        });

      groupActionQueueRef.current.set(groupJid, nextChain);
    },
    [actor, activeSessionId, loadGroupDetail, onToast]
  );

  const loadAuditConfig = useCallback(async () => {
    const res = await apiService.getWaAuditConfig(actor);
    if (res.ok) {
      setAuditRules(res.groupRules || []);
      setSpecialContacts(res.specialContacts || []);
    }
  }, [actor]);

  // Initial load
  useEffect(() => {
    void loadDevices();
    void loadAuditConfig();
  }, [loadDevices, loadAuditConfig]);

  // Load groups once activeSessionId resolves or when entering tabs that need groups
  useEffect(() => {
    if (activeTab === 'groups' || activeTab === 'kirim_pesan') {
      if (groups.length === 0 && !loadingGroups) {
        void loadGroups();
      }
    }
  }, [activeTab, groups.length, loadingGroups, loadGroups]);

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



  const activeDevice = useMemo(
    () =>
      devices.find((d) => d.sessionId === activeSessionId) ||
      devices.find((d) => isDeviceConnected(d)) ||
      devices[0] ||
      null,
    [devices, activeSessionId, isDeviceConnected]
  );

  const connectedCount = useMemo(
    () => devices.filter((d) => isDeviceConnected(d)).length,
    [devices, isDeviceConnected]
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
                    {isDeviceConnected(d) ? '🟢 ' : '⚪ '}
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

      {/* Keep-Alive Visited Tab Bodies (Filter & State Terjaga saat pindah tab) */}
      {visitedTabs.includes('live_chat') && userPerms.flags.live_chat && (
        <div className={activeTab === 'live_chat' ? 'block' : 'hidden'}>
          <WaLiveChatWAGateTab
            actor={actor}
            devices={devices}
            activeSessionId={activeSessionId}
            users={users}
            onToast={onToast}
          />
        </div>
      )}

      {visitedTabs.includes('kirim_pesan') && userPerms.flags.kirim_pesan && (
        <div className={activeTab === 'kirim_pesan' ? 'block' : 'hidden'}>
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
        </div>
      )}

      {visitedTabs.includes('riwayat_bc') && userPerms.flags.riwayat_bc && (
        <div className={activeTab === 'riwayat_bc' ? 'block' : 'hidden'}>
          <WaBroadcastHistoryTab
            key={`bc-hist-${historyRefreshNonce}`}
            actor={actor}
            onToast={onToast}
          />
        </div>
      )}

      {visitedTabs.includes('groups') && userPerms.flags.groups && (
        <div className={activeTab === 'groups' ? 'block' : 'hidden'}>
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
            pendingGroupActionCounts={pendingGroupActionCounts}
            onRefreshGroups={() => loadGroups()}
            onLoadGroupDetail={loadGroupDetail}
            onGroupParticipantAction={handleGroupParticipantAction}
            onSaveRule={handleSaveRule}
            onDeleteRule={handleDeleteRule}
            onSaveSpecialContact={handleSaveSpecialContact}
            onDeleteSpecialContact={handleDeleteSpecialContact}
            onToast={onToast}
          />
        </div>
      )}

      {visitedTabs.includes('cek_nomor') && userPerms.flags.cek_nomor && (
        <div className={activeTab === 'cek_nomor' ? 'block' : 'hidden'}>
          <WaCheckNumberTab
            activeSessionId={activeSessionId}
            users={users}
            kelompokList={kelompokList}
            onToast={onToast}
          />
        </div>
      )}

      {visitedTabs.includes('connect') && userPerms.flags.connect && (
        <div className={activeTab === 'connect' ? 'block' : 'hidden'}>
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
        </div>
      )}



      {visitedTabs.includes('admin_access') && isSuperAdmin && onSaveWaAdminPermissions && (
        <div className={activeTab === 'admin_access' ? 'block' : 'hidden'}>
          <WaAdminAccessTab
            admins={admins}
            config={normalizedPermissions}
            onSave={onSaveWaAdminPermissions}
            onToast={onToast}
          />
        </div>
      )}
    </div>
  );
};
