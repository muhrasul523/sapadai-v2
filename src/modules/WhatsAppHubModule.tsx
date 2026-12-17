import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  BarChart3,
  BellRing,
  CalendarClock,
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
  WaBroadcastCampaignJob,
  WaBroadcastHistoryItem,
  WaBroadcastJobItem,
  WaDeviceStatusResponse,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaMediaAttachment,
  WaNotifAutomationConfig,
  WaSpecialContact,
} from '../types/sapadai';
import {
  WaChatBroadcastTab,
  WaConnectTab,
  type BroadcastRecipientItem,
  type CreateBroadcastJobParams,
} from './whatsapp/WaConnectChatTabs';
import type { WaRecipientRowAction } from './whatsapp/WaBroadcastQueuePanel';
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
import { WaAutoNotifTab } from './whatsapp/WaAutoNotifTab';
import { WaKinerjaReminderTab } from './whatsapp/WaKinerjaReminderTab';
import { mergeClientWaNotifConfig } from './whatsapp/waNotifDefaults';

type WaTabKey =
  | 'connect'
  | 'live_chat'
  | 'chat'
  | 'auto_notif'
  | 'reminder_kinerja'
  | 'groups'
  | 'create_group'
  | 'audit'
  | 'activity';

interface WhatsAppHubModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  onActiveJobChange?: (job: ActiveGroupJobBanner | null) => void;
  onToast: (msg: string) => void;
}

const EMPTY_BATCH_JOB: GroupBatchJobState = {
  running: false,
  paused: false,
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

function nowTimeId(): string {
  return new Date().toLocaleTimeString('id-ID', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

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

  // WA Auto-Notification & Kinerja Reminder Config (Sheet 17_Pengaturan_Sistem)
  const [waNotifConfig, setWaNotifConfig] = useState<WaNotifAutomationConfig>(() =>
    mergeClientWaNotifConfig(apiService.getCachedWaNotifConfig())
  );
  const [triggersStatus, setTriggersStatus] = useState<{
    queueTriggerActive: boolean;
    reminderTriggerActive: boolean;
  } | null>(null);
  const [loadingNotifConfig, setLoadingNotifConfig] = useState(false);
  const [savingNotifConfig, setSavingNotifConfig] = useState(false);
  const [syncingTriggers, setSyncingTriggers] = useState(false);

  // Multi-Broadcast Queue & Live Progress (persists across tab switches)
  const [broadcastJobs, setBroadcastJobs] = useState<WaBroadcastCampaignJob[]>([]);
  const broadcastJobsRef = useRef<WaBroadcastCampaignJob[]>([]);
  const dispatcherRunningRef = useRef(false);
  const skipWaitJobIdRef = useRef<string | null>(null);
  const [broadcastHistory, setBroadcastHistory] = useState<WaBroadcastHistoryItem[]>([]);

  const updateBroadcastJobs = useCallback(
    (updater: (prev: WaBroadcastCampaignJob[]) => WaBroadcastCampaignJob[]) => {
      setBroadcastJobs((prev) => {
        const next = updater(prev);
        broadcastJobsRef.current = next;
        return next;
      });
    },
    []
  );

  const [batchJob, setBatchJob] = useState<GroupBatchJobState>(EMPTY_BATCH_JOB);
  const [groupHistory, setGroupHistory] = useState<GroupCreationHistoryItem[]>([]);
  const batchStopRef = useRef(false);
  const batchPauseRef = useRef(false);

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

  const refreshWaNotifConfig = useCallback(async () => {
    if (role !== 'super_admin') return;
    setLoadingNotifConfig(true);
    try {
      const res = await apiService.getWaNotifConfig(actor);
      if (res.config) {
        setWaNotifConfig(mergeClientWaNotifConfig(res.config));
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
  }, [actor, role]);

  const handleSaveWaNotifConfig = useCallback(
    async (override?: WaNotifAutomationConfig) => {
      const toSave = override || waNotifConfig;
      setSavingNotifConfig(true);
      try {
        const res = await apiService.saveWaNotifConfig(toSave, actor);
        if (res.ok && res.config) {
          setWaNotifConfig(mergeClientWaNotifConfig(res.config));
          if (res.triggers) {
            setTriggersStatus({
              queueTriggerActive: Boolean(res.triggers.queueTriggerActive),
              reminderTriggerActive: Boolean(res.triggers.reminderTriggerActive),
            });
          }
          onToast('Pengaturan Notifikasi Otomatis & Reminder Laporan berhasil disimpan ke server.');
        } else {
          onToast(res.error || 'Gagal menyimpan pengaturan notifikasi WA ke server.');
        }
      } finally {
        setSavingNotifConfig(false);
      }
    },
    [actor, onToast, waNotifConfig]
  );

  const handleSyncWaTriggers = useCallback(async () => {
    setSyncingTriggers(true);
    try {
      const res = await apiService.syncWaAutomationTriggers(actor);
      if (res.ok) {
        if (res.triggers) {
          setTriggersStatus({
            queueTriggerActive: Boolean(res.triggers.queueTriggerActive),
            reminderTriggerActive: Boolean(res.triggers.reminderTriggerActive),
          });
        }
        onToast(res.message || 'Trigger otomatis GAS berhasil dipasang.');
      } else {
        onToast(res.error || 'Gagal menyinkronkan trigger otomatis GAS.');
      }
    } finally {
      setSyncingTriggers(false);
    }
  }, [actor, onToast]);

  // Initial load
  useEffect(() => {
    void refreshStatus();
    void refreshAuditConfig();
    if (role === 'super_admin') {
      void refreshWaNotifConfig();
    }
  }, [refreshStatus, refreshAuditConfig, refreshWaNotifConfig, role]);

  // Load groups automatically once device is detected connected
  const autoLoadedGroupsRef = useRef(false);
  useEffect(() => {
    if (deviceStatus?.connected && !autoLoadedGroupsRef.current) {
      autoLoadedGroupsRef.current = true;
      void refreshGroups();
    }
  }, [deviceStatus?.connected, refreshGroups]);

  // Helper: Upload attachment ONCE per broadcast job before first send
  const ensureJobAttachmentUploaded = useCallback(
    async (jobId: string): Promise<{ ok: boolean; attachment?: WaMediaAttachment | null; error?: string }> => {
      const currentJob = broadcastJobsRef.current.find((j) => j.id === jobId);
      if (!currentJob) return { ok: false, error: 'Broadcast tidak ditemukan.' };
      const att = currentJob.attachment;
      if (!att) return { ok: true, attachment: null };
      if (att.uploadedUrl) return { ok: true, attachment: att };
      if (!att.base64) return { ok: false, error: 'Data lampiran tidak ditemukan.' };

      updateBroadcastJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? { ...j, statusText: `Mengunggah lampiran "${att.fileName}" ke Google Drive...` }
            : j
        )
      );

      const upRes = await apiService.waUploadAttachment({
        fileName: att.fileName,
        mimeType: att.mimeType,
        base64: att.base64,
        ...actor,
      });

      if (!upRes.ok || !upRes.url) {
        const errMsg = upRes.error || 'Gagal mengunggah lampiran file.';
        updateBroadcastJobs((prev) =>
          prev.map((j) =>
            j.id === jobId
              ? { ...j, status: 'paused', statusText: `Gagal unggah lampiran: ${errMsg}` }
              : j
          )
        );
        onToast(`Gagal unggah lampiran: ${errMsg}`);
        return { ok: false, error: errMsg };
      }

      const uploadedAtt: WaMediaAttachment = {
        ...att,
        uploadedUrl: upRes.url,
        fileId: upRes.fileId,
        mediaType: upRes.mediaType || att.mediaType,
      };
      updateBroadcastJobs((prev) =>
        prev.map((j) =>
          j.id === jobId
            ? {
                ...j,
                attachment: uploadedAtt,
                statusText: `Lampiran "${uploadedAtt.fileName}" siap. Memulai pengiriman...`,
              }
            : j
        )
      );
      return { ok: true, attachment: uploadedAtt };
    },
    [actor, onToast, updateBroadcastJobs]
  );

  // Helper: Send single recipient inside a broadcast job
  const sendSingleBroadcastItem = useCallback(
    async (job: WaBroadcastCampaignJob, item: WaBroadcastJobItem, attachment?: WaMediaAttachment | null) => {
      const templateVars = item.user
        ? buildTemplateVarsFromUser(item.user, item.kelompok, {
            linkGrup: job.linkGrup || '',
            namaGrup: job.namaGrup || '',
          })
        : {
            nama: item.nama,
            id: item.id,
            wa: item.wa,
            provinsi: item.provinsi,
            kabupaten: item.kabupaten,
            unit: item.unit,
            kelompok: item.kelompok,
            status: item.statusKeaktifan,
            linkGrup: job.linkGrup || '',
            namaGrup: job.namaGrup || '',
          };
      const text = interpolateWaTemplate(job.messageTemplate, templateVars);

      const res = await apiService.waSendMessage({
        to: item.wa,
        targetName: item.nama,
        message: text,
        mediaUrl: attachment?.uploadedUrl || undefined,
        mediaType: attachment?.uploadedUrl ? attachment.mediaType : undefined,
        mediaFilename: attachment?.uploadedUrl ? attachment.fileName : undefined,
        mediaMimeType: attachment?.uploadedUrl ? attachment.mimeType : undefined,
        simulateTyping: job.simulateTyping,
        isPriority: false,
        ...actor,
      });

      const sentAt = nowTimeId();
      updateBroadcastJobs((prev) =>
        prev.map((j) => {
          if (j.id !== job.id) return j;
          return {
            ...j,
            items: j.items.map((it) =>
              it.key === item.key
                ? {
                    ...it,
                    deliveryStatus: res.ok ? 'sent' : 'failed',
                    note: res.ok
                      ? attachment?.uploadedUrl
                        ? `Terkirim + ${attachment.fileName}`
                        : 'Terkirim'
                      : res.error || 'Gagal kirim',
                    sentAt,
                  }
                : it
            ),
          };
        })
      );

      return res.ok;
    },
    [actor, updateBroadcastJobs]
  );

  // Interruptible wait for broadcast anti-ban loop
  const waitInterruptibleBroadcastMs = useCallback(async (ms: number, jobId: string) => {
    const endAt = Date.now() + ms;
    while (Date.now() < endAt) {
      if (skipWaitJobIdRef.current === jobId || skipWaitJobIdRef.current === '*') {
        skipWaitJobIdRef.current = null;
        return;
      }
      const cur = broadcastJobsRef.current.find((j) => j.id === jobId);
      if (!cur || cur.status !== 'running') return;
      await sleepMs(Math.min(250, Math.max(40, endAt - Date.now())));
    }
  }, []);

  // Single Anti-Ban Multi-Broadcast Dispatcher Loop
  const ensureDispatcherRunning = useCallback(() => {
    if (dispatcherRunningRef.current) return;
    dispatcherRunningRef.current = true;

    const runLoop = async () => {
      try {
        while (true) {
          // Pick oldest running job (or first running in array order)
          const activeJob = broadcastJobsRef.current.find((j) => j.status === 'running');
          if (!activeJob) break;

          // Ensure attachment uploaded once before sending
          let activeAttachment = activeJob.attachment || null;
          if (activeAttachment && !activeAttachment.uploadedUrl) {
            const up = await ensureJobAttachmentUploaded(activeJob.id);
            if (!up.ok) {
              continue;
            }
            activeAttachment = up.attachment || null;
          }

          let sentInSession = 0;

          while (true) {
            const latestJob = broadcastJobsRef.current.find((j) => j.id === activeJob.id);
            if (!latestJob || latestJob.status !== 'running') break;

            const nextItem = latestJob.items.find((it) => it.deliveryStatus === 'queued');
            if (!nextItem) {
              // No more queued items: check if any individual items are paused
              const pausedCount = latestJob.items.filter((it) => it.deliveryStatus === 'paused').length;
              const sentCount = latestJob.items.filter((it) => it.deliveryStatus === 'sent').length;
              const failedCount = latestJob.items.filter((it) => it.deliveryStatus === 'failed').length;
              const canceledCount = latestJob.items.filter((it) => it.deliveryStatus === 'canceled').length;

              if (pausedCount > 0) {
                updateBroadcastJobs((prev) =>
                  prev.map((j) =>
                    j.id === latestJob.id
                      ? {
                          ...j,
                          status: 'paused',
                          statusText: `Sisa ${pausedCount} penerima yang dijeda manual. Lanjutkan penerima tersebut untuk mengirim.`,
                        }
                      : j
                  )
                );
              } else {
                updateBroadcastJobs((prev) =>
                  prev.map((j) =>
                    j.id === latestJob.id
                      ? {
                          ...j,
                          status: 'completed',
                          finishedAtMs: Date.now(),
                          statusText: `Selesai: ${sentCount} terkirim, ${failedCount} gagal, ${canceledCount} cancel.`,
                        }
                      : j
                  )
                );
                setBroadcastHistory((prev) => [
                  {
                    id: latestJob.id,
                    timestamp: nowTimeId(),
                    mode: 'broadcast',
                    targetSummary: latestJob.title,
                    messagePreview:
                      latestJob.messageTemplate.slice(0, 90) ||
                      (latestJob.attachment ? `[Lampiran: ${latestJob.attachment.fileName}]` : ''),
                    attachmentName: latestJob.attachment?.fileName,
                    total: latestJob.items.length,
                    sent: sentCount,
                    failed: failedCount,
                    canceled: canceledCount,
                    status: 'Selesai',
                  },
                  ...prev.filter((h) => h.id !== latestJob.id),
                ]);
                onToast(
                  `Broadcast "${latestJob.title}" selesai: ${sentCount} terkirim, ${failedCount} gagal.`
                );
              }
              break;
            }

            const total = latestJob.items.length;
            const doneBefore = latestJob.items.filter(
              (it) =>
                it.deliveryStatus === 'sent' ||
                it.deliveryStatus === 'failed' ||
                it.deliveryStatus === 'canceled'
            ).length;

            // Mark current item as sending
            updateBroadcastJobs((prev) =>
              prev.map((j) =>
                j.id === latestJob.id
                  ? {
                      ...j,
                      startedAtMs: j.startedAtMs || Date.now(),
                      statusText: `Mengirim ke ${nextItem.nama} (${doneBefore + 1}/${total})...`,
                      items: j.items.map((it) =>
                        it.key === nextItem.key
                          ? { ...it, deliveryStatus: 'sending', note: 'Sedang mengirim...' }
                          : it
                      ),
                    }
                  : j
              )
            );

            await sendSingleBroadcastItem(latestJob, nextItem, activeAttachment);
            sentInSession++;

            const afterJob = broadcastJobsRef.current.find((j) => j.id === latestJob.id);
            if (!afterJob || afterJob.status !== 'running') break;

            const hasMoreQueued = afterJob.items.some((it) => it.deliveryStatus === 'queued');
            if (hasMoreQueued) {
              const isBatchEnd = sentInSession % Math.max(1, afterJob.batchSize) === 0;
              const waitMs = isBatchEnd
                ? Math.max(1, afterJob.batchPauseSec) * 1000
                : randomDelayMs(afterJob.minDelaySec, afterJob.maxDelaySec);
              const waitSec = Math.round(waitMs / 1000);
              const doneNow = afterJob.items.filter(
                (it) =>
                  it.deliveryStatus === 'sent' ||
                  it.deliveryStatus === 'failed' ||
                  it.deliveryStatus === 'canceled'
              ).length;

              updateBroadcastJobs((prev) =>
                prev.map((j) =>
                  j.id === afterJob.id
                    ? {
                        ...j,
                        statusText: isBatchEnd
                          ? `Istirahat antar batch ${waitSec} detik (${doneNow}/${total})...`
                          : `Menunggu jeda aman ${waitSec} detik sebelum pesan berikutnya (${doneNow}/${total})...`,
                      }
                    : j
                )
              );

              await waitInterruptibleBroadcastMs(waitMs, afterJob.id);
            }
          }
        }
      } finally {
        dispatcherRunningRef.current = false;
        // Re-check in case another job became running right as we exited
        if (broadcastJobsRef.current.some((j) => j.status === 'running')) {
          ensureDispatcherRunning();
        }
      }
    };

    void runLoop();
  }, [
    ensureJobAttachmentUploaded,
    onToast,
    sendSingleBroadcastItem,
    updateBroadcastJobs,
    waitInterruptibleBroadcastMs,
  ]);

  // Create & optionally immediately start a broadcast campaign job
  const handleCreateBroadcastJob = useCallback(
    (params: CreateBroadcastJobParams) => {
      const startImmediately = params.startImmediately !== false;
      const nowMs = Date.now();
      const jobId = `BC-${nowMs.toString(36).toUpperCase()}-${Math.random().toString(36).slice(2, 5).toUpperCase()}`;

      const items: WaBroadcastJobItem[] = params.recipients.map((r) => ({
        key: r.key,
        nama: r.nama,
        wa: r.wa,
        id: r.id,
        kind: r.kind,
        provinsi: r.provinsi,
        kabupaten: r.kabupaten,
        unit: r.unit,
        kelompok: r.kelompok,
        statusKeaktifan: r.status,
        user: r.user,
        deliveryStatus: 'queued',
      }));

      const title = (params.title || '').trim() || params.targetSummary || `Broadcast (${items.length} target)`;

      const newJob: WaBroadcastCampaignJob = {
        id: jobId,
        title,
        createdAt: nowTimeId(),
        createdAtMs: nowMs,
        startedAtMs: startImmediately ? nowMs : undefined,
        status: startImmediately ? 'running' : 'queued',
        messageTemplate: params.messageTemplate,
        attachment: params.attachment || null,
        batchSize: Math.max(1, Math.min(30, params.batchSize)),
        minDelaySec: Math.max(2, params.minDelaySec),
        maxDelaySec: Math.max(params.minDelaySec, params.maxDelaySec),
        batchPauseSec: Math.max(3, params.batchPauseSec),
        simulateTyping: params.simulateTyping,
        targetSummary: params.targetSummary,
        linkGrup: params.linkGrup,
        namaGrup: params.namaGrup,
        statusText: startImmediately
          ? `Memulai broadcast ke ${items.length} penerima...`
          : `Tersimpan di antrean (${items.length} target). Klik Kirim Sekarang atau centang untuk kirim massal.`,
        items,
      };

      updateBroadcastJobs((prev) => [newJob, ...prev]);

      if (startImmediately) {
        onToast(`Broadcast "${title}" dimulai (${items.length} target).`);
        ensureDispatcherRunning();
      } else {
        onToast(`Broadcast "${title}" ditambahkan ke antrean (${items.length} target).`);
      }
    },
    [ensureDispatcherRunning, onToast, updateBroadcastJobs]
  );

  // Bulk Start Now / Resume Selected Broadcasts
  const handleBulkStartNow = useCallback(
    (jobIds: string[]) => {
      if (jobIds.length === 0) return;
      const targetSet = new Set(jobIds);
      let activated = 0;

      updateBroadcastJobs((prev) =>
        prev.map((j) => {
          if (!targetSet.has(j.id)) return j;
          const hasActionable = j.items.some(
            (it) => it.deliveryStatus === 'queued' || it.deliveryStatus === 'paused'
          );
          if (!hasActionable) return j;
          activated++;
          return {
            ...j,
            status: 'running',
            startedAtMs: j.startedAtMs || Date.now(),
            statusText: 'Siap mengirim (aktif dalam antrean berjalan)...',
            // If all remaining items were paused individually and user clicked Start Now on job, resume them too
            items: j.items.some((it) => it.deliveryStatus === 'queued')
              ? j.items
              : j.items.map((it) =>
                  it.deliveryStatus === 'paused'
                    ? { ...it, deliveryStatus: 'queued', note: '' }
                    : it
                ),
          };
        })
      );

      if (activated > 0) {
        skipWaitJobIdRef.current = '*';
        ensureDispatcherRunning();
        onToast(`${activated} broadcast diaktifkan untuk pengiriman sekarang.`);
      } else {
        onToast('Tidak ada penerima antri/dijeda pada broadcast yang dipilih.');
      }
    },
    [ensureDispatcherRunning, onToast, updateBroadcastJobs]
  );

  // Bulk Pause Selected Broadcasts
  const handleBulkPause = useCallback(
    (jobIds: string[]) => {
      if (jobIds.length === 0) return;
      const targetSet = new Set(jobIds);
      let pausedCount = 0;

      updateBroadcastJobs((prev) =>
        prev.map((j) => {
          if (!targetSet.has(j.id)) return j;
          if (j.status !== 'running' && j.status !== 'queued') return j;
          pausedCount++;
          return {
            ...j,
            status: 'paused',
            statusText: 'Dijeda oleh admin. Klik Lanjutkan untuk meneruskan sisa antrean.',
          };
        })
      );

      if (pausedCount > 0) {
        skipWaitJobIdRef.current = '*';
        onToast(`${pausedCount} broadcast dijeda.`);
      }
    },
    [onToast, updateBroadcastJobs]
  );

  // Bulk Cancel Selected Broadcasts
  const handleBulkCancel = useCallback(
    (jobIds: string[]) => {
      if (jobIds.length === 0) return;
      const targetSet = new Set(jobIds);
      const newlyCanceled: WaBroadcastHistoryItem[] = [];

      updateBroadcastJobs((prev) =>
        prev.map((j) => {
          if (!targetSet.has(j.id)) return j;
          if (j.status === 'completed' || j.status === 'canceled') return j;
          const nextItems = j.items.map((it) =>
            it.deliveryStatus === 'queued' || it.deliveryStatus === 'paused'
              ? { ...it, deliveryStatus: 'canceled' as const, note: 'Dibatalkan' }
              : it
          );
          const sent = nextItems.filter((it) => it.deliveryStatus === 'sent').length;
          const failed = nextItems.filter((it) => it.deliveryStatus === 'failed').length;
          const canceled = nextItems.filter((it) => it.deliveryStatus === 'canceled').length;

          newlyCanceled.push({
            id: j.id,
            timestamp: nowTimeId(),
            mode: 'broadcast',
            targetSummary: j.title,
            messagePreview:
              j.messageTemplate.slice(0, 90) ||
              (j.attachment ? `[Lampiran: ${j.attachment.fileName}]` : ''),
            attachmentName: j.attachment?.fileName,
            total: nextItems.length,
            sent,
            failed,
            canceled,
            status: 'Dihentikan',
          });

          return {
            ...j,
            status: 'canceled',
            finishedAtMs: Date.now(),
            statusText: `Dibatalkan: ${sent} terkirim, ${failed} gagal, ${canceled} cancel.`,
            items: nextItems,
          };
        })
      );

      if (newlyCanceled.length > 0) {
        skipWaitJobIdRef.current = '*';
        setBroadcastHistory((prev) => {
          const existingIds = new Set(newlyCanceled.map((x) => x.id));
          return [...newlyCanceled, ...prev.filter((h) => !existingIds.has(h.id))];
        });
        onToast(`${newlyCanceled.length} broadcast dibatalkan.`);
      }
    },
    [onToast, updateBroadcastJobs]
  );

  // Per-Recipient Action inside a Broadcast Job (Pause / Resume / Cancel / Requeue / Send Now)
  const handleRecipientAction = useCallback(
    (jobId: string, itemKey: string, action: WaRecipientRowAction) => {
      if (action === 'send_now') {
        const job = broadcastJobsRef.current.find((j) => j.id === jobId);
        const item = job?.items.find((it) => it.key === itemKey);
        if (!job || !item) return;

        void (async () => {
          let att = job.attachment || null;
          if (att && !att.uploadedUrl) {
            const up = await ensureJobAttachmentUploaded(job.id);
            if (!up.ok) return;
            att = up.attachment || null;
          }
          updateBroadcastJobs((prev) =>
            prev.map((j) =>
              j.id === jobId
                ? {
                    ...j,
                    items: j.items.map((it) =>
                      it.key === itemKey
                        ? { ...it, deliveryStatus: 'sending', note: 'Mengirim langsung...' }
                        : it
                    ),
                  }
                : j
            )
          );
          const ok = await sendSingleBroadcastItem(job, item, att);
          onToast(
            ok
              ? `Pesan ke ${item.nama} berhasil dikirim.`
              : `Gagal mengirim pesan ke ${item.nama}.`
          );
        })();
        return;
      }

      updateBroadcastJobs((prev) =>
        prev.map((j) => {
          if (j.id !== jobId) return j;
          const nextItems = j.items.map((it) => {
            if (it.key !== itemKey) return it;
            if (action === 'pause') {
              return { ...it, deliveryStatus: 'paused' as const, note: 'Dijeda per orang' };
            }
            if (action === 'resume') {
              return { ...it, deliveryStatus: 'queued' as const, note: 'Dilanjutkan' };
            }
            if (action === 'cancel') {
              return { ...it, deliveryStatus: 'canceled' as const, note: 'Dibatalkan per orang' };
            }
            if (action === 'requeue') {
              return { ...it, deliveryStatus: 'queued' as const, note: 'Diantrikan ulang', sentAt: undefined };
            }
            return it;
          });

          const nextStatus =
            (action === 'requeue' || action === 'resume') &&
            (j.status === 'completed' || j.status === 'canceled')
              ? 'paused'
              : j.status;

          return {
            ...j,
            status: nextStatus,
            items: nextItems,
          };
        })
      );
    },
    [ensureJobAttachmentUploaded, onToast, sendSingleBroadcastItem, updateBroadcastJobs]
  );

  const handleRemoveBroadcastJob = useCallback(
    (jobId: string) => {
      updateBroadcastJobs((prev) => prev.filter((j) => j.id !== jobId));
    },
    [updateBroadcastJobs]
  );

  // Interruptible wait for Group Batch Add
  const waitInterruptibleBatchMs = useCallback(async (ms: number) => {
    const endAt = Date.now() + ms;
    while (Date.now() < endAt) {
      if (batchStopRef.current) return;
      while (batchPauseRef.current && !batchStopRef.current) {
        await sleepMs(300);
      }
      if (batchStopRef.current) return;
      await sleepMs(Math.min(250, Math.max(40, endAt - Date.now())));
    }
  }, []);

  // Batch Add Group Participants Anti-Ban Runner
  const handleRunBatchAdd = useCallback(
    async (params: {
      groupJid: string;
      groupName: string;
      members: BatchMemberCandidate[];
      batchSize: number;
      minDelaySec: number;
      maxDelaySec: number;
      longPauseEveryBatches?: number;
      longPauseSec?: number;
      fallbackInvite: boolean;
      inviteMessageTemplate: string;
    }) => {
      batchStopRef.current = false;
      batchPauseRef.current = false;
      const total = params.members.length;
      const safeBatchSize = Math.max(1, Math.min(20, params.batchSize || 3));
      const longEvery = Math.max(0, Number(params.longPauseEveryBatches) || 0);
      const longPauseSec = Math.max(0, Number(params.longPauseSec) || 0);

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
        paused: false,
        groupJid: params.groupJid,
        groupName: params.groupName,
        actionLabel: 'Tambah Peserta Batch Anti-Ban',
        total,
        processed: 0,
        added: 0,
        invited: 0,
        failed: 0,
        statusText: `Memproses ${total} peserta ke grup ${params.groupName} (${safeBatchSize} orang/batch)...`,
        logs: [],
      });
      emitBanner(true, `Menambahkan ${total} peserta secara bertahap...`);

      for (let i = 0; i < total; i += safeBatchSize) {
        if (batchStopRef.current) break;

        while (batchPauseRef.current && !batchStopRef.current) {
          const pauseTxt = `Dijeda oleh admin (${processed}/${total} diproses)...`;
          setBatchJob((prev) => ({ ...prev, paused: true, statusText: pauseTxt }));
          emitBanner(true, pauseTxt);
          await sleepMs(350);
        }
        if (batchStopRef.current) break;

        const chunk = params.members.slice(i, i + safeBatchSize);
        const batchIdx = Math.floor(i / safeBatchSize) + 1;
        const totalBatches = Math.ceil(total / safeBatchSize);

        const stepText = `Batch ${batchIdx}/${totalBatches} (${chunk.length} peserta)...`;
        setBatchJob((prev) => ({ ...prev, paused: false, statusText: stepText }));
        emitBanner(true, stepText);

        const res = await apiService.waGroupParticipantsAction({
          groupJid: params.groupJid,
          participantAction: 'add',
          participants: chunk.map((c) => c.phone),
          ...actor,
        });

        const nowTime = nowTimeId();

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
            while (batchPauseRef.current && !batchStopRef.current) {
              setBatchJob((prev) => ({ ...prev, paused: true, statusText: `Dijeda saat kirim undangan (${processed}/${total})...` }));
              await sleepMs(350);
            }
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
                      time: nowTimeId(),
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
                      time: nowTimeId(),
                      phone: fc.phone,
                      name: fc.name,
                      status: 'fail' as const,
                      note: sendRes.error || 'Gagal kirim undangan',
                    },
                    ...prev.logs,
                  ].slice(0, 80),
                }));
              }
              await waitInterruptibleBatchMs(2500);
            } else {
              processed++;
              failed++;
              setBatchJob((prev) => ({
                ...prev,
                processed,
                failed,
                logs: [
                  {
                    time: nowTimeId(),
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

        if (i + safeBatchSize < total && !batchStopRef.current) {
          const isLongPause = longEvery > 0 && longPauseSec > 0 && batchIdx % longEvery === 0;
          const waitMs = isLongPause
            ? longPauseSec * 1000
            : randomDelayMs(params.minDelaySec, params.maxDelaySec);
          const waitText = isLongPause
            ? `Istirahat panjang anti-ban ${longPauseSec} detik setelah batch ke-${batchIdx} (${processed}/${total})...`
            : `Jeda antar batch ${Math.round(waitMs / 1000)} detik sebelum batch ${batchIdx + 1}/${totalBatches} (${processed}/${total})...`;
          setBatchJob((prev) => ({ ...prev, statusText: waitText }));
          emitBanner(true, waitText);
          await waitInterruptibleBatchMs(waitMs);
        }
      }

      const stopped = batchStopRef.current;
      const doneText = `${stopped ? 'Dihentikan' : 'Selesai'}: ${added} masuk langsung, ${invited} dikirim link undangan, ${failed} gagal.`;
      setBatchJob((prev) => ({ ...prev, running: false, paused: false, statusText: doneText }));
      emitBanner(false, doneText);
      onToast(doneText);
      void loadGroupDetail(params.groupJid);
      return { added, invited, failed, stopped };
    },
    [actor, groupDetailsMap, groups, loadGroupDetail, onActiveJobChange, onToast, waitInterruptibleBatchMs]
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
      longPauseEveryBatches?: number;
      longPauseSec?: number;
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
      setGroupHistory((prev) => [
        {
          id: histId,
          groupName: newGroup.name,
          groupJid: newGroup.jid,
          inviteLink: newGroup.inviteLink || '',
          createdAtWita: nowTimeId(),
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
          longPauseEveryBatches: params.longPauseEveryBatches,
          longPauseSec: params.longPauseSec,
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

  const activeBroadcastSummary = useMemo(() => {
    const runningJobs = broadcastJobs.filter((j) => j.status === 'running');
    const pendingJobs = broadcastJobs.filter(
      (j) => j.status === 'running' || j.status === 'queued' || j.status === 'paused'
    );
    if (runningJobs.length > 0) {
      const first = runningJobs[0];
      const done = first.items.filter(
        (it) =>
          it.deliveryStatus === 'sent' ||
          it.deliveryStatus === 'failed' ||
          it.deliveryStatus === 'canceled'
      ).length;
      return `${done}/${first.items.length}`;
    }
    if (pendingJobs.length > 0) {
      return `${pendingJobs.length} antri`;
    }
    return undefined;
  }, [broadcastJobs]);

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
      badge: activeBroadcastSummary,
    },
    ...(role === 'super_admin'
      ? [
          {
            key: 'auto_notif' as WaTabKey,
            label: 'Notifikasi Otomatis',
            icon: BellRing,
            badge:
              waNotifConfig.enabledAdminGroup || waNotifConfig.enabledDai ? 'Aktif' : undefined,
          },
          {
            key: 'reminder_kinerja' as WaTabKey,
            label: 'Reminder Laporan',
            icon: CalendarClock,
            badge: waNotifConfig.kinerjaReminder.enabled ? 'Aktif' : undefined,
          },
        ]
      : []),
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
            Koneksi QR/Passkey, Webhook, Live Chat masuk/keluar, broadcast lampiran file & antrean multi-broadcast, manajemen grup batch, audit keanggotaan, dan analitik keaktifan grup.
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
          broadcastJobs={broadcastJobs}
          broadcastHistory={broadcastHistory}
          onCreateBroadcastJob={handleCreateBroadcastJob}
          onBulkStartNow={handleBulkStartNow}
          onBulkPause={handleBulkPause}
          onBulkCancel={handleBulkCancel}
          onRecipientAction={handleRecipientAction}
          onRemoveBroadcastJob={handleRemoveBroadcastJob}
          onAppendSingleHistory={(item) => setBroadcastHistory((prev) => [item, ...prev])}
          onToast={onToast}
        />
      )}

      {activeTab === 'auto_notif' && role === 'super_admin' && (
        <WaAutoNotifTab
          config={waNotifConfig}
          triggersStatus={triggersStatus}
          loadingConfig={loadingNotifConfig}
          savingConfig={savingNotifConfig}
          syncingTriggers={syncingTriggers}
          groups={groups}
          loadingGroups={loadingGroups}
          actor={actor}
          onChangeConfig={setWaNotifConfig}
          onSaveConfig={handleSaveWaNotifConfig}
          onSyncTriggers={handleSyncWaTriggers}
          onRefreshGroups={refreshGroups}
          onToast={onToast}
        />
      )}

      {activeTab === 'reminder_kinerja' && role === 'super_admin' && (
        <WaKinerjaReminderTab
          config={waNotifConfig}
          triggersStatus={triggersStatus}
          loadingConfig={loadingNotifConfig}
          savingConfig={savingNotifConfig}
          syncingTriggers={syncingTriggers}
          groups={groups}
          loadingGroups={loadingGroups}
          kelompokList={kelompokList}
          actor={actor}
          onChangeConfig={setWaNotifConfig}
          onSaveConfig={handleSaveWaNotifConfig}
          onSyncTriggers={handleSyncWaTriggers}
          onRefreshGroups={refreshGroups}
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
          onTogglePauseBatchJob={() => {
            batchPauseRef.current = !batchPauseRef.current;
            setBatchJob((prev) => ({ ...prev, paused: batchPauseRef.current }));
          }}
          onStopBatchJob={() => {
            batchStopRef.current = true;
            batchPauseRef.current = false;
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
          onStartInviteBroadcast={(p: {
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
            setActiveTab('chat');
            handleCreateBroadcastJob({
              ...p,
              startImmediately: true,
            });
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
