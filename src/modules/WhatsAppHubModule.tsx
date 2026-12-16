import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  MessageCircle,
  MessageSquareText,
  PlusCircle,
  QrCode,
  Send,
  ShieldCheck,
  Users,
  Wifi,
  WifiOff,
} from 'lucide-react';
import { apiService } from '../services/apiService';
import type {
  ActiveGroupJobBanner,
  AuthRole,
  GroupCreationHistoryItem,
  KelompokDai,
  UserAccount,
  WaBroadcastHistoryItem,
  WaDeviceStatusResponse,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaSpecialContact,
} from '../types/sapadai';
import {
  WaChatBroadcastTab,
  WaConnectTab,
  type BroadcastJobState,
  type BroadcastRecipientItem,
} from './whatsapp/WaConnectChatTabs';
import {
  WaCreateGroupTab,
  WaGroupsManagerTab,
  type BatchMemberCandidate,
  type GroupBatchJobState,
} from './whatsapp/WaGroupsTab';
import { WaAuditMatrixTab } from './whatsapp/WaAuditMatrixTab';
import {
  WaGroupActivityTab,
  WaLiveChatTab,
} from './whatsapp/WaLiveChatAndActivityTabs';
import {
  buildTemplateVarsFromUser,
  interpolateWaTemplate,
  randomDelayMs,
  sleepMs,
} from './whatsapp/waAuditHelpers';

type WaTabKey = 'connect' | 'live_chat' | 'chat' | 'groups' | 'create_group' | 'audit' | 'activity';

interface WhatsAppHubModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  onActiveJobChange?: (job: ActiveGroupJobBanner | null) => void;
  onToast: (msg: string) => void;
}

const EMPTY_BROADCAST_JOB: BroadcastJobState = {
  running: false,
  paused: false,
  total: 0,
  processed: 0,
  sent: 0,
  failed: 0,
  currentName: '',
  statusText: '',
  logs: [],
};

const EMPTY_BATCH_JOB: GroupBatchJobState = {
  running: false,
  groupJid: '',
  groupName: '',
  actionLabel: 'Tambah Peserta Batch',
  total: 0,
  processed: 0,
  added: 0,
  invited: 0,
  failed: 0,
  statusText: '',
  logs: [],
};

export const WhatsAppHubModule: React.FC<WhatsAppHubModuleProps> = ({
  role,
  currentUser,
  users,
  kelompokList,
  onActiveJobChange,
  onToast,
}) => {
  const actor = useMemo(
    () => ({
      actorId: currentUser.id,
      actorName: currentUser.namaLengkap,
      actorRole: role,
    }),
    [currentUser.id, currentUser.namaLengkap, role]
  );

  const [activeTab, setActiveTab] = useState<WaTabKey>(
    role === 'super_admin' ? 'connect' : 'chat'
  );

  // Shared Wapisender Live State
  const [deviceStatus, setDeviceStatus] = useState<WaDeviceStatusResponse | null>(null);
  const [checkingStatus, setCheckingStatus] = useState(false);

  const [groups, setGroups] = useState<WaLiveGroupItem[]>([]);
  const [groupDetailsMap, setGroupDetailsMap] = useState<Record<string, WaLiveGroupItem>>({});
  const [loadingGroups, setLoadingGroups] = useState(false);

  // Persisted Audit Matrix Config (Sheet 19_WA_Grup_Aturan)
  const cachedAudit = useMemo(() => apiService.getCachedWaAuditConfig(), []);
  const [auditRules, setAuditRules] = useState<WaGroupAuditRule[]>(cachedAudit.groupRules);
  const [specialContacts, setSpecialContacts] = useState<WaSpecialContact[]>(
    cachedAudit.specialContacts
  );
  const [loadingAuditConfig, setLoadingAuditConfig] = useState(false);
  const [ruleEditorSeedGroup, setRuleEditorSeedGroup] = useState<WaLiveGroupItem | null>(null);

  // Background Job Runners (persist across tab switches)
  const [broadcastJob, setBroadcastJob] = useState<BroadcastJobState>(EMPTY_BROADCAST_JOB);
  const [broadcastHistory, setBroadcastHistory] = useState<WaBroadcastHistoryItem[]>([]);
  const bcStopRef = useRef(false);
  const bcPauseRef = useRef(false);

  const [batchJob, setBatchJob] = useState<GroupBatchJobState>(EMPTY_BATCH_JOB);
  const [groupHistory, setGroupHistory] = useState<GroupCreationHistoryItem[]>([]);
  const batchStopRef = useRef(false);

  const refreshStatus = useCallback(async () => {
    setCheckingStatus(true);
    try {
      const res = await apiService.waGetStatus(actor);
      setDeviceStatus(res);
    } finally {
      setCheckingStatus(false);
    }
  }, [actor]);

  const refreshGroups = useCallback(async () => {
    setLoadingGroups(true);
    try {
      const res = await apiService.waListGroups(actor);
      if (res.ok) {
        setGroups(res.groups);
        setGroupDetailsMap((prev) => {
          const next = { ...prev };
          for (const g of res.groups) {
            if (g.participants && g.participants.length > 0) {
              next[g.jid] = g;
            }
          }
          return next;
        });
      } else if (res.error) {
        onToast(res.error);
      }
    } finally {
      setLoadingGroups(false);
    }
  }, [actor, onToast]);

  const loadGroupDetail = useCallback(
    async (groupJid: string): Promise<WaLiveGroupItem | null> => {
      const res = await apiService.waGetGroupDetail(groupJid, actor);
      if (res.ok && res.group) {
        const g = res.group;
        setGroupDetailsMap((prev) => ({ ...prev, [g.jid]: g }));
        setGroups((prev) => {
          const idx = prev.findIndex((x) => x.jid === g.jid);
          if (idx >= 0) {
            const copy = [...prev];
            copy[idx] = { ...copy[idx], ...g };
            return copy;
          }
          return [g, ...prev];
        });
        return g;
      }
      if (res.error) onToast(res.error);
      return null;
    },
    [actor, onToast]
  );

  const refreshAuditConfig = useCallback(async () => {
    setLoadingAuditConfig(true);
    try {
      const res = await apiService.getWaAuditConfig(actor);
      setAuditRules(res.groupRules);
      setSpecialContacts(res.specialContacts);
    } finally {
      setLoadingAuditConfig(false);
    }
  }, [actor]);

  // Initial load
  useEffect(() => {
    void refreshStatus();
    void refreshAuditConfig();
  }, [refreshStatus, refreshAuditConfig]);

  // Load groups automatically once device is detected connected
  const autoLoadedGroupsRef = useRef(false);
  useEffect(() => {
    if (deviceStatus?.connected && !autoLoadedGroupsRef.current) {
      autoLoadedGroupsRef.current = true;
      void refreshGroups();
    }
  }, [deviceStatus?.connected, refreshGroups]);

  // Broadcast Anti-Ban Runner
  const handleStartBroadcast = useCallback(
    async (params: {
      recipients: BroadcastRecipientItem[];
      messageTemplate: string;
      batchSize: number;
      minDelaySec: number;
      maxDelaySec: number;
      batchPauseSec: number;
      simulateTyping: boolean;
      targetSummary: string;
      linkGrup?: string;
      namaGrup?: string;
    }) => {
      bcStopRef.current = false;
      bcPauseRef.current = false;
      const total = params.recipients.length;
      let sent = 0;
      let failed = 0;

      setBroadcastJob({
        running: true,
        paused: false,
        total,
        processed: 0,
        sent: 0,
        failed: 0,
        currentName: '',
        statusText: `Memulai broadcast ke ${total} penerima...`,
        logs: [],
      });

      for (let i = 0; i < total; i++) {
        if (bcStopRef.current) break;

        while (bcPauseRef.current && !bcStopRef.current) {
          setBroadcastJob((prev) => ({
            ...prev,
            paused: true,
            statusText: `Dijeda pada penerima ke-${i + 1} dari ${total}...`,
          }));
          await sleepMs(600);
        }
        if (bcStopRef.current) break;

        const r = params.recipients[i];
        setBroadcastJob((prev) => ({
          ...prev,
          paused: false,
          currentName: r.nama,
          statusText: `Mengirim ke ${r.nama} (${i + 1}/${total})...`,
        }));

        const templateVars = r.user
          ? buildTemplateVarsFromUser(r.user, r.kelompok, {
              linkGrup: params.linkGrup || '',
              namaGrup: params.namaGrup || '',
            })
          : {
              nama: r.nama,
              id: r.id,
              wa: r.wa,
              provinsi: r.provinsi,
              kabupaten: r.kabupaten,
              unit: r.unit,
              kelompok: r.kelompok,
              status: r.status,
              linkGrup: params.linkGrup || '',
              namaGrup: params.namaGrup || '',
            };
        const text = interpolateWaTemplate(params.messageTemplate, templateVars);

        const res = await apiService.waSendMessage({
          to: r.wa,
          targetName: r.nama,
          message: text,
          simulateTyping: params.simulateTyping,
          isPriority: false,
          ...actor,
        });

        const nowTime = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });
        if (res.ok) sent++;
        else failed++;

        const processed = i + 1;
        setBroadcastJob((prev) => ({
          ...prev,
          processed,
          sent,
          failed,
          logs: [
            {
              time: nowTime,
              target: `${r.nama} (${r.wa})`,
              ok: res.ok,
              note: res.ok ? 'Terkirim' : res.error || 'Gagal',
            },
            ...prev.logs,
          ].slice(0, 60),
        }));

        if (processed < total && !bcStopRef.current) {
          const isBatchEnd = processed % params.batchSize === 0;
          const waitMs = isBatchEnd
            ? params.batchPauseSec * 1000
            : randomDelayMs(params.minDelaySec, params.maxDelaySec);
          setBroadcastJob((prev) => ({
            ...prev,
            statusText: isBatchEnd
              ? `Istirahat antar batch ${params.batchPauseSec} detik (${processed}/${total})...`
              : `Menunggu jeda aman ${Math.round(waitMs / 1000)} detik sebelum pesan berikutnya...`,
          }));
          await sleepMs(waitMs);
        }
      }

      const stopped = bcStopRef.current;
      const finalStatus: WaBroadcastHistoryItem['status'] = stopped ? 'Dihentikan' : 'Selesai';
      setBroadcastJob((prev) => ({
        ...prev,
        running: false,
        paused: false,
        statusText: `${finalStatus}: ${sent} terkirim, ${failed} gagal dari ${total} target.`,
      }));
      setBroadcastHistory((prev) => [
        {
          id: `BC-${Date.now().toString(36).toUpperCase()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          mode: 'broadcast',
          targetSummary: params.targetSummary,
          messagePreview: params.messageTemplate.slice(0, 90),
          total,
          sent,
          failed,
          status: finalStatus,
        },
        ...prev,
      ]);
      onToast(`Broadcast ${finalStatus.toLowerCase()}: ${sent} terkirim, ${failed} gagal.`);
    },
    [actor, onToast]
  );

  // Batch Add Group Participants Anti-Ban Runner
  const handleRunBatchAdd = useCallback(
    async (params: {
      groupJid: string;
      groupName: string;
      members: BatchMemberCandidate[];
      batchSize: number;
      minDelaySec: number;
      maxDelaySec: number;
      fallbackInvite: boolean;
      inviteMessageTemplate: string;
    }) => {
      batchStopRef.current = false;
      const total = params.members.length;
      let processed = 0;
      let added = 0;
      let invited = 0;
      let failed = 0;
      let cachedInviteLink =
        groupDetailsMap[params.groupJid]?.inviteLink ||
        groups.find((g) => g.jid === params.groupJid)?.inviteLink ||
        '';

      const emitBanner = (running: boolean, statusText: string) => {
        onActiveJobChange?.(
          running
            ? {
                running: true,
                groupName: params.groupName,
                processed,
                total,
                added,
                invited,
                statusText,
              }
            : null
        );
      };

      setBatchJob({
        running: true,
        groupJid: params.groupJid,
        groupName: params.groupName,
        actionLabel: 'Tambah Peserta Batch Anti-Ban',
        total,
        processed: 0,
        added: 0,
        invited: 0,
        failed: 0,
        statusText: `Memproses ${total} peserta ke grup ${params.groupName}...`,
        logs: [],
      });
      emitBanner(true, `Menambahkan ${total} peserta secara bertahap...`);

      for (let i = 0; i < total; i += params.batchSize) {
        if (batchStopRef.current) break;
        const chunk = params.members.slice(i, i + params.batchSize);
        const batchIdx = Math.floor(i / params.batchSize) + 1;
        const totalBatches = Math.ceil(total / params.batchSize);

        const stepText = `Batch ${batchIdx}/${totalBatches} (${chunk.length} peserta)...`;
        setBatchJob((prev) => ({ ...prev, statusText: stepText }));
        emitBanner(true, stepText);

        const res = await apiService.waGroupParticipantsAction({
          groupJid: params.groupJid,
          participantAction: 'add',
          participants: chunk.map((c) => c.phone),
          ...actor,
        });

        const nowTime = new Date().toLocaleTimeString('id-ID', {
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
        });

        const failedChunk: BatchMemberCandidate[] = [];
        for (const c of chunk) {
          const itemRes = res.ok && res.results ? res.results[c.phone] : undefined;
          const isOk = Boolean(res.ok && (!itemRes || itemRes.ok));
          if (isOk) {
            added++;
            processed++;
            setBatchJob((prev) => ({
              ...prev,
              processed,
              added,
              logs: [
                { time: nowTime, phone: c.phone, name: c.name, status: 'ok' as const, note: 'Masuk grup' },
                ...prev.logs,
              ].slice(0, 80),
            }));
          } else {
            failedChunk.push(c);
          }
        }

        // Fallback: Send group invite link via private WA message for privacy-restricted numbers
        if (failedChunk.length > 0 && params.fallbackInvite && !batchStopRef.current) {
          if (!cachedInviteLink) {
            const invRes = await apiService.waGetGroupInviteLink(params.groupJid, actor);
            if (invRes.ok && invRes.inviteLink) cachedInviteLink = invRes.inviteLink;
          }

          for (const fc of failedChunk) {
            if (batchStopRef.current) break;
            if (cachedInviteLink) {
              const msg = interpolateWaTemplate(params.inviteMessageTemplate, {
                nama: fc.name,
                namaGrup: params.groupName,
                linkGrup: cachedInviteLink,
              });
              const sendRes = await apiService.waSendMessage({
                to: fc.phone,
                targetName: fc.name,
                message: msg,
                simulateTyping: true,
                isPriority: false,
                ...actor,
              });
              processed++;
              if (sendRes.ok) {
                invited++;
                setBatchJob((prev) => ({
                  ...prev,
                  processed,
                  invited,
                  logs: [
                    {
                      time: nowTime,
                      phone: fc.phone,
                      name: fc.name,
                      status: 'invited' as const,
                      note: 'Link undangan dikirim',
                    },
                    ...prev.logs,
                  ].slice(0, 80),
                }));
              } else {
                failed++;
                setBatchJob((prev) => ({
                  ...prev,
                  processed,
                  failed,
                  logs: [
                    {
                      time: nowTime,
                      phone: fc.phone,
                      name: fc.name,
                      status: 'fail' as const,
                      note: sendRes.error || 'Gagal kirim undangan',
                    },
                    ...prev.logs,
                  ].slice(0, 80),
                }));
              }
              await sleepMs(2500);
            } else {
              processed++;
              failed++;
              setBatchJob((prev) => ({
                ...prev,
                processed,
                failed,
                logs: [
                  {
                    time: nowTime,
                    phone: fc.phone,
                    name: fc.name,
                    status: 'fail' as const,
                    note: 'Privasi grup / gagal ambil link',
                  },
                  ...prev.logs,
                ].slice(0, 80),
              }));
            }
          }
        } else if (failedChunk.length > 0) {
          for (const fc of failedChunk) {
            processed++;
            failed++;
            setBatchJob((prev) => ({
              ...prev,
              processed,
              failed,
              logs: [
                {
                  time: nowTime,
                  phone: fc.phone,
                  name: fc.name,
                  status: 'fail' as const,
                  note: res.error || 'Gagal tambah peserta',
                },
                ...prev.logs,
              ].slice(0, 80),
            }));
          }
        }

        if (i + params.batchSize < total && !batchStopRef.current) {
          const waitMs = randomDelayMs(params.minDelaySec, params.maxDelaySec);
          const waitText = `Jeda Anti-Ban ${Math.round(waitMs / 1000)} detik sebelum batch berikutnya (${processed}/${total})...`;
          setBatchJob((prev) => ({ ...prev, statusText: waitText }));
          emitBanner(true, waitText);
          await sleepMs(waitMs);
        }
      }

      const stopped = batchStopRef.current;
      const doneText = `${stopped ? 'Dihentikan' : 'Selesai'}: ${added} masuk langsung, ${invited} dikirim link undangan, ${failed} gagal.`;
      setBatchJob((prev) => ({ ...prev, running: false, statusText: doneText }));
      emitBanner(false, doneText);
      onToast(doneText);
      void loadGroupDetail(params.groupJid);
      return { added, invited, failed, stopped };
    },
    [actor, groupDetailsMap, groups, loadGroupDetail, onActiveJobChange, onToast]
  );

  // Create Group + Staged Anti-Ban Batch Addition + Optional Auto-Audit Rule
  const handleCreateGroupWithBatch = useCallback(
    async (params: {
      groupName: string;
      description: string;
      initialMembers: BatchMemberCandidate[];
      stagedMembers: BatchMemberCandidate[];
      batchSize: number;
      minDelaySec: number;
      maxDelaySec: number;
      fallbackInvite: boolean;
      inviteTemplate: string;
      autoMonitorAudit: boolean;
      auditStatuses: string[];
      auditGender: 'ALL' | 'L' | 'P';
      auditKelompokIds: string[];
      auditSpecialIds: string[];
    }) => {
      const createRes = await apiService.waCreateGroup({
        name: params.groupName,
        description: params.description,
        participants: params.initialMembers.map((m) => m.phone),
        ...actor,
      });
      if (!createRes.ok || !createRes.group?.jid) {
        onToast(createRes.error || 'Gagal membuat grup WhatsApp baru.');
        return;
      }

      const newGroup = createRes.group;
      setGroups((prev) => [newGroup, ...prev.filter((x) => x.jid !== newGroup.jid)]);
      setGroupDetailsMap((prev) => ({ ...prev, [newGroup.jid]: newGroup }));
      onToast(`Grup "${newGroup.name}" berhasil dibuat (${newGroup.jid}).`);

      // Auto-register into Audit Matrix Sheet 19_WA_Grup_Aturan if checked
      if (params.autoMonitorAudit) {
        const ruleRes = await apiService.saveWaGroupRule(
          {
            groupJid: newGroup.jid,
            groupName: newGroup.name,
            kategori: 'Grup Baru',
            statuses: params.auditStatuses,
            gender: params.auditGender,
            kelompokIds: params.auditKelompokIds,
            extraUserIds: [],
            excludedUserIds: [],
            specialContactIds: params.auditSpecialIds,
            catatan: params.description,
          },
          actor
        );
        if (ruleRes.ok) {
          setAuditRules(ruleRes.groupRules);
          setSpecialContacts(ruleRes.specialContacts);
        }
      }

      const histId = `GRP-${Date.now().toString(36).toUpperCase()}`;
      const nowStr = new Date().toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });
      setGroupHistory((prev) => [
        {
          id: histId,
          groupName: newGroup.name,
          groupJid: newGroup.jid,
          inviteLink: newGroup.inviteLink || '',
          createdAtWita: nowStr,
          status: params.stagedMembers.length > 0 ? 'Berjalan' : 'Selesai',
          totalTarget: params.initialMembers.length + params.stagedMembers.length,
          addedCount: params.initialMembers.length,
          inviteSentCount: 0,
          failedCount: 0,
        },
        ...prev,
      ]);

      if (params.stagedMembers.length > 0) {
        setActiveTab('groups');
        const result = await handleRunBatchAdd({
          groupJid: newGroup.jid,
          groupName: newGroup.name,
          members: params.stagedMembers,
          batchSize: params.batchSize,
          minDelaySec: params.minDelaySec,
          maxDelaySec: params.maxDelaySec,
          fallbackInvite: params.fallbackInvite,
          inviteMessageTemplate: params.inviteTemplate,
        });
        if (result) {
          setGroupHistory((prev) =>
            prev.map((h) =>
              h.id === histId
                ? {
                    ...h,
                    status: result.stopped ? 'Dihentikan' : 'Selesai',
                    addedCount: params.initialMembers.length + result.added,
                    inviteSentCount: result.invited,
                    failedCount: result.failed,
                  }
                : h
            )
          );
        }
      }
    },
    [actor, handleRunBatchAdd, onToast]
  );

  const tabs: { key: WaTabKey; label: string; icon: React.FC<{ className?: string }>; badge?: string }[] = [
    {
      key: 'connect',
      label: 'Koneksi & Webhook',
      icon: QrCode,
      badge: deviceStatus?.connected ? 'Aktif' : undefined,
    },
    {
      key: 'live_chat',
      label: 'Live Chat',
      icon: MessageSquareText,
    },
    {
      key: 'chat',
      label: 'Chat & Broadcast',
      icon: Send,
      badge: broadcastJob.running ? `${broadcastJob.processed}/${broadcastJob.total}` : undefined,
    },
    {
      key: 'groups',
      label: 'Daftar Grup WA',
      icon: Users,
      badge: groups.length > 0 ? String(groups.length) : undefined,
    },
    {
      key: 'create_group',
      label: 'Buat Grup Baru',
      icon: PlusCircle,
    },
    {
      key: 'audit',
      label: 'Audit & Matriks Grup',
      icon: ShieldCheck,
      badge: auditRules.length > 0 ? String(auditRules.length) : undefined,
    },
    {
      key: 'activity',
      label: 'Keaktifan Grup',
      icon: BarChart3,
    },
  ];

  return (
    <div className="space-y-4">
      {/* Compact Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <MessageCircle className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-lg sm:text-xl font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
              Pusat WhatsApp & Grup (Wapisender)
            </h2>
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Koneksi QR/Passkey, Webhook, Live Chat masuk/keluar, broadcast personal, manajemen grup, audit keanggotaan, dan analitik keaktifan grup.
          </p>
        </div>

        {/* Live Connection Pill */}
        <button
          type="button"
          onClick={() => setActiveTab('connect')}
          className="self-start sm:self-auto px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          style={{
            borderColor: deviceStatus?.connected ? 'rgba(16,185,129,0.4)' : 'var(--border-subtle)',
            backgroundColor: deviceStatus?.connected ? 'rgba(16,185,129,0.1)' : 'var(--bg-card)',
            color: deviceStatus?.connected ? '#047857' : 'var(--text-secondary)',
          }}
        >
          {deviceStatus?.connected ? (
            <Wifi className="h-3.5 w-3.5 text-emerald-600" />
          ) : (
            <WifiOff className="h-3.5 w-3.5 text-rose-500" />
          )}
          <span>
            {deviceStatus?.connected
              ? `Terhubung${deviceStatus.phone ? ` · ${deviceStatus.phone}` : ''}`
              : 'Belum Terhubung'}
          </span>
        </button>
      </div>

      {/* Unified Horizontal Tab Bar */}
      <div
        className="flex flex-wrap gap-1.5 p-1.5 rounded-2xl border"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
      >
        {tabs.map((t) => {
          const Icon = t.icon;
          const active = activeTab === t.key;
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className="px-3 py-2 rounded-xl text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
              style={{
                backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              <Icon className="h-3.5 w-3.5 shrink-0" />
              <span>{t.label}</span>
              {t.badge && (
                <span
                  className="text-[10px] font-bold px-1.5 py-0.2 rounded-md tabular-nums"
                  style={{
                    backgroundColor: active ? 'rgba(255,255,255,0.22)' : 'var(--bg-subtle)',
                    color: active ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {t.badge}
                </span>
              )}
            </button>
          );
        })}
      </div>

      {/* Active Tab Content */}
      {activeTab === 'connect' && (
        <WaConnectTab
          role={role}
          actor={actor}
          deviceStatus={deviceStatus}
          checkingStatus={checkingStatus}
          onRefreshStatus={refreshStatus}
          onToast={onToast}
        />
      )}

      {activeTab === 'live_chat' && (
        <WaLiveChatTab
          actor={actor}
          deviceStatus={deviceStatus}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          specialContacts={specialContacts}
          onGoToWebhookSetup={() => setActiveTab('connect')}
          onToast={onToast}
        />
      )}

      {activeTab === 'chat' && (
        <WaChatBroadcastTab
          actor={actor}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          groupDetailsMap={groupDetailsMap}
          auditRules={auditRules}
          specialContacts={specialContacts}
          broadcastJob={broadcastJob}
          broadcastHistory={broadcastHistory}
          onStartBroadcast={(p) => void handleStartBroadcast(p)}
          onTogglePauseBroadcast={() => {
            bcPauseRef.current = !bcPauseRef.current;
            setBroadcastJob((prev) => ({ ...prev, paused: bcPauseRef.current }));
          }}
          onStopBroadcast={() => {
            bcStopRef.current = true;
            bcPauseRef.current = false;
          }}
          onAppendSingleHistory={(item) => setBroadcastHistory((prev) => [item, ...prev])}
          onToast={onToast}
        />
      )}

      {activeTab === 'groups' && (
        <WaGroupsManagerTab
          actor={actor}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          groupDetailsMap={groupDetailsMap}
          auditRules={auditRules}
          specialContacts={specialContacts}
          loadingGroups={loadingGroups}
          batchJob={batchJob}
          onRefreshGroups={refreshGroups}
          onLoadGroupDetail={loadGroupDetail}
          onRunBatchAdd={(p) => void handleRunBatchAdd(p)}
          onStopBatchJob={() => {
            batchStopRef.current = true;
          }}
          onOpenRuleEditorForGroup={(g) => {
            setRuleEditorSeedGroup(g);
            setActiveTab('audit');
          }}
          onToast={onToast}
        />
      )}

      {activeTab === 'create_group' && (
        <WaCreateGroupTab
          actor={actor}
          users={users}
          kelompokList={kelompokList}
          specialContacts={specialContacts}
          batchJob={batchJob}
          history={groupHistory}
          onCreateGroupWithBatch={handleCreateGroupWithBatch}
          onToast={onToast}
        />
      )}

      {activeTab === 'audit' && (
        <WaAuditMatrixTab
          actor={actor}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          groupDetailsMap={groupDetailsMap}
          auditRules={auditRules}
          specialContacts={specialContacts}
          loadingConfig={loadingAuditConfig}
          batchJob={batchJob}
          ruleEditorSeedGroup={ruleEditorSeedGroup}
          onClearRuleEditorSeed={() => setRuleEditorSeedGroup(null)}
          onAuditConfigUpdated={(nextRules, nextSpecials) => {
            setAuditRules(nextRules);
            setSpecialContacts(nextSpecials);
          }}
          onRefreshAuditConfig={refreshAuditConfig}
          onLoadGroupDetail={loadGroupDetail}
          onRunBatchAdd={(p) => void handleRunBatchAdd(p)}
          onStartInviteBroadcast={(p) => {
            setActiveTab('chat');
            void handleStartBroadcast(p);
          }}
          onToast={onToast}
        />
      )}

      {activeTab === 'activity' && (
        <WaGroupActivityTab
          actor={actor}
          deviceStatus={deviceStatus}
          users={users}
          kelompokList={kelompokList}
          groups={groups}
          groupDetailsMap={groupDetailsMap}
          specialContacts={specialContacts}
          onLoadGroupDetail={loadGroupDetail}
          onGoToWebhookSetup={() => setActiveTab('connect')}
          onToast={onToast}
        />
      )}
    </div>
  );
};
