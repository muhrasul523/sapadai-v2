import React, { useMemo, useRef, useState } from 'react';
import {
  Check,
  Clock,
  Copy,
  Crown,
  Download,
  FileSpreadsheet,
  Link2,
  ListChecks,
  ListPlus,
  Loader2,
  Pause,
  Play,
  Plus,
  RefreshCw,
  Search,
  ShieldCheck,
  ShieldMinus,
  Square,
  Trash2,
  UserPlus,
  Users,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { NumericInput } from '../../components/NumericInput';
import { SmartLoader } from '../../components/SmartLoader';
import { apiService } from '../../services/apiService';
import type {
  GroupCreationHistoryItem,
  KelompokDai,
  UserAccount,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaLiveGroupParticipant,
  WaSpecialContact,
} from '../../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../../utils/formatters';
import { getCanonicalDaiName } from '../../utils/kinerjaHelpers';
import {
  buildPhoneLookupMaps,
  buildUserKelompokNamesMap,
  downloadWaRecipientsExcelTemplate,
  estimateBatchSchedule,
  formatDurationId,
  parseManualRecipientsText,
  parsePhoneListText,
  parseWaRecipientsExcelFile,
  type ImportedWaRecipient,
} from './waAuditHelpers';

export interface GroupBatchJobState {
  running: boolean;
  paused?: boolean;
  groupJid: string;
  groupName: string;
  actionLabel: string;
  total: number;
  processed: number;
  added: number;
  invited: number;
  failed: number;
  statusText: string;
  logs: { time: string; phone: string; name: string; status: 'ok' | 'invited' | 'fail'; note: string }[];
}

export interface BatchMemberCandidate {
  phone: string;
  name: string;
  source?: 'sdm' | 'special' | 'manual' | 'excel';
  sub?: string;
}

interface WaGroupsManagerTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  groupDetailsMap: Record<string, WaLiveGroupItem>;
  auditRules: WaGroupAuditRule[];
  specialContacts: WaSpecialContact[];
  loadingGroups: boolean;
  batchJob: GroupBatchJobState;
  onRefreshGroups: () => Promise<void>;
  onLoadGroupDetail: (groupJid: string) => Promise<WaLiveGroupItem | null>;
  onRunBatchAdd: (params: {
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
  }) => void;
  onTogglePauseBatchJob?: () => void;
  onStopBatchJob: () => void;
  onOpenRuleEditorForGroup: (group: WaLiveGroupItem) => void;
  onGroupParticipantAction?: (params: {
    groupJid: string;
    target: string;
    action: 'remove' | 'promote' | 'demote';
    label?: string;
  }) => void;
  onToast: (msg: string) => void;
}

export const WaGroupsManagerTab: React.FC<WaGroupsManagerTabProps> = ({
  actor,
  users,
  kelompokList,
  groups,
  groupDetailsMap,
  auditRules,
  specialContacts,
  loadingGroups,
  batchJob,
  onRefreshGroups,
  onLoadGroupDetail,
  onRunBatchAdd,
  onTogglePauseBatchJob,
  onStopBatchJob,
  onOpenRuleEditorForGroup,
  onGroupParticipantAction,
  onToast,
}) => {
  const [groupSearch, setGroupSearch] = useState('');
  const [manualJid, setManualJid] = useState('');
  const [selectedJid, setSelectedJid] = useState('');
  const [loadingDetailJid, setLoadingDetailJid] = useState('');
  const [copiedJid, setCopiedJid] = useState('');
  const [inviteLinkLoading, setInviteLinkLoading] = useState(false);

  const [memberSearch, setMemberSearch] = useState('');
  const [memberRoleFilter, setMemberRoleFilter] = useState<'ALL' | 'ADMIN' | 'DAI' | 'NON_AKTIF' | 'SPECIAL' | 'UNKNOWN'>('ALL');
  const [busyPhones, setBusyPhones] = useState<Set<string>>(() => new Set());
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<WaLiveGroupParticipant | null>(null);

  // Batch Add Modal State (with Source Tabs, Excel Import, Staging List & Full Batch Delay)
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addSourceTab, setAddSourceTab] = useState<'sdm' | 'manual' | 'excel'>('sdm');
  const [addStatusFilter, setAddStatusFilter] = useState<string>('Aktif');
  const [addGenderFilter, setAddGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [addKelompokFilter, setAddKelompokFilter] = useState<string>('ALL');
  const [addSearch, setAddSearch] = useState('');
  const [selectedPhonesToAdd, setSelectedPhonesToAdd] = useState<Set<string>>(new Set());
  const [pastePhonesText, setPastePhonesText] = useState('');
  const [addExcelFileName, setAddExcelFileName] = useState('');
  const [addExcelItems, setAddExcelItems] = useState<ImportedWaRecipient[]>([]);
  const [addExcelSkipped, setAddExcelSkipped] = useState(0);
  const [addExcelLoading, setAddExcelLoading] = useState(false);
  const addExcelInputRef = useRef<HTMLInputElement | null>(null);

  // Final Staging List for Existing Group Add
  const [stagedGroupMembers, setStagedGroupMembers] = useState<BatchMemberCandidate[]>([]);
  const [stagedGroupSearch, setStagedGroupSearch] = useState('');

  // Complete Batch Delay Settings
  const [addBatchSize, setAddBatchSize] = useState(3);
  const [addMinDelay, setAddMinDelay] = useState(6);
  const [addMaxDelay, setAddMaxDelay] = useState(14);
  const [addLongPauseEvery, setAddLongPauseEvery] = useState(5);
  const [addLongPauseSec, setAddLongPauseSec] = useState(30);
  const [addFallbackInvite, setAddFallbackInvite] = useState(true);
  const [addInviteMsg, setAddInviteMsg] = useState(
    'Assalamualaikum Ustadz/Ustadzah {nama}, silakan bergabung ke grup WhatsApp *{nama_grup}* melalui tautan berikut:\n{link_grup}'
  );

  const { userByPhone, specialByPhone } = useMemo(
    () => buildPhoneLookupMaps(users, specialContacts),
    [users, specialContacts]
  );
  const userKelompokMap = useMemo(() => buildUserKelompokNamesMap(kelompokList), [kelompokList]);
  const monitoredJidSet = useMemo(() => new Set(auditRules.map((r) => r.groupJid)), [auditRules]);

  const filteredGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    if (!q) return groups;
    return groups.filter(
      (g) => g.name.toLowerCase().includes(q) || g.jid.toLowerCase().includes(q)
    );
  }, [groups, groupSearch]);

  const activeGroup = useMemo(() => {
    if (!selectedJid) return null;
    return groupDetailsMap[selectedJid] || groups.find((g) => g.jid === selectedJid) || null;
  }, [selectedJid, groupDetailsMap, groups]);

  const existingPhonesSet = useMemo(() => {
    const set = new Set<string>();
    (activeGroup?.participants || []).forEach((p) => {
      const ph = normalizeWhatsApp(p.phone);
      if (ph) set.add(ph);
    });
    return set;
  }, [activeGroup]);

  const enrichedParticipants = useMemo(() => {
    const list = (activeGroup?.participants || []).map((p) => {
      const ph = normalizeWhatsApp(p.phone);
      const matchedUser = ph ? userByPhone.get(ph) : undefined;
      const matchedSpecial = ph ? specialByPhone.get(ph) : undefined;
      const kelompoks = matchedUser ? userKelompokMap.get(matchedUser.id.toUpperCase()) || [] : [];
      const displayName = matchedUser
        ? getCanonicalDaiName(matchedUser)
        : matchedSpecial
          ? matchedSpecial.nama
          : p.displayName || ph || p.jid;
      return {
        participant: p,
        phone: ph,
        displayName,
        matchedUser,
        matchedSpecial,
        kelompoks,
      };
    });

    const q = memberSearch.trim().toLowerCase();
    return list.filter((item) => {
      if (memberRoleFilter === 'ADMIN' && !item.participant.isAdmin && !item.participant.isSuperAdmin)
        return false;
      if (memberRoleFilter === 'DAI' && !item.matchedUser) return false;
      if (
        memberRoleFilter === 'NON_AKTIF' &&
        (!item.matchedUser || String(item.matchedUser.statusKeaktifan || '').toLowerCase() === 'aktif')
      )
        return false;
      if (memberRoleFilter === 'SPECIAL' && !item.matchedSpecial) return false;
      if (memberRoleFilter === 'UNKNOWN' && (item.matchedUser || item.matchedSpecial)) return false;

      if (!q) return true;
      return (
        item.displayName.toLowerCase().includes(q) ||
        item.phone.includes(q) ||
        (item.matchedUser?.id || '').toLowerCase().includes(q) ||
        item.kelompoks.some((k) => k.toLowerCase().includes(q))
      );
    });
  }, [activeGroup, userByPhone, specialByPhone, userKelompokMap, memberSearch, memberRoleFilter]);

  const addCandidates = useMemo(() => {
    const klp = addKelompokFilter !== 'ALL' ? kelompokList.find((k) => k.id === addKelompokFilter) : null;
    const klpIds = klp ? new Set(klp.memberIds.map((x) => x.toUpperCase())) : null;
    const q = addSearch.trim().toLowerCase();

    const rows: { key: string; phone: string; name: string; sub: string; alreadyIn: boolean }[] = [];
    const seen = new Set<string>();

    for (const u of users) {
      const ph = normalizeWhatsApp(u.whatsapp);
      if (!ph || ph.length < 10 || seen.has(ph)) continue;
      if (addStatusFilter !== 'ALL') {
        const st = String(u.statusKeaktifan || 'Aktif').toLowerCase();
        if (st !== addStatusFilter.toLowerCase()) continue;
      }
      if (addGenderFilter !== 'ALL' && u.gender !== addGenderFilter) continue;
      if (klpIds && !klpIds.has(u.id.toUpperCase())) continue;

      const name = getCanonicalDaiName(u);
      const sub = `${u.id} · ${ph} · ${u.statusKeaktifan}`;
      if (q && !name.toLowerCase().includes(q) && !sub.toLowerCase().includes(q)) continue;
      seen.add(ph);
      rows.push({
        key: `DAI:${u.id}`,
        phone: ph,
        name,
        sub,
        alreadyIn: existingPhonesSet.has(ph),
      });
    }

    for (const sc of specialContacts) {
      const ph = normalizeWhatsApp(sc.wa);
      if (!ph || ph.length < 10 || seen.has(ph)) continue;
      const sub = `Orang Khusus · ${sc.jabatan || '-'} · ${ph}`;
      if (q && !sc.nama.toLowerCase().includes(q) && !sub.toLowerCase().includes(q)) continue;
      seen.add(ph);
      rows.push({
        key: `SPC:${sc.id}`,
        phone: ph,
        name: sc.nama,
        sub,
        alreadyIn: existingPhonesSet.has(ph),
      });
    }

    return rows;
  }, [
    users,
    specialContacts,
    kelompokList,
    addStatusFilter,
    addGenderFilter,
    addKelompokFilter,
    addSearch,
    existingPhonesSet,
  ]);

  const handleSelectGroup = async (jid: string) => {
    setSelectedJid(jid);
    setMemberSearch('');
    setMemberRoleFilter('ALL');
    if (!groupDetailsMap[jid] || (groupDetailsMap[jid].participants || []).length === 0) {
      setLoadingDetailJid(jid);
      try {
        await onLoadGroupDetail(jid);
      } finally {
        setLoadingDetailJid('');
      }
    }
  };

  const handleOpenManualJid = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = manualJid.trim();
    if (!cleaned || !cleaned.includes('@g.us')) {
      onToast('Masukkan Group JID yang valid (berakhiran @g.us).');
      return;
    }
    setSelectedJid(cleaned);
    setLoadingDetailJid(cleaned);
    try {
      await onLoadGroupDetail(cleaned);
    } finally {
      setLoadingDetailJid('');
    }
  };

  const handleCopyText = (val: string, label: string) => {
    navigator.clipboard.writeText(val).catch(() => {});
    setCopiedJid(val);
    onToast(`${label} berhasil disalin.`);
    setTimeout(() => setCopiedJid(''), 1600);
  };

  const handleGetInviteLink = async () => {
    if (!activeGroup) return;
    setInviteLinkLoading(true);
    try {
      const res = await apiService.waGetGroupInviteLink(activeGroup.jid, actor);
      if (res.ok && res.inviteLink) {
        navigator.clipboard.writeText(res.inviteLink).catch(() => {});
        onToast(`Link undangan grup disalin: ${res.inviteLink}`);
        await onLoadGroupDetail(activeGroup.jid);
      } else {
        onToast(res.error || 'Gagal mengambil link undangan grup.');
      }
    } finally {
      setInviteLinkLoading(false);
    }
  };

  const handleParticipantAction = async (
    participant: WaLiveGroupParticipant,
    action: 'promote' | 'demote' | 'remove'
  ) => {
    if (!activeGroup) return;
    const targetPhone = normalizeWhatsApp(participant.phone);
    if (!targetPhone) {
      onToast('Nomor peserta tidak valid.');
      return;
    }
    if (onGroupParticipantAction) {
      setConfirmRemoveTarget(null);
      onGroupParticipantAction({
        groupJid: activeGroup.jid,
        target: targetPhone,
        action,
        label: participant.displayName || targetPhone,
      });
      return;
    }
    setBusyPhones((prev) => {
      const next = new Set(prev);
      next.add(targetPhone);
      return next;
    });
    try {
      const res = await apiService.waGroupParticipantsAction({
        groupJid: activeGroup.jid,
        participantAction: action,
        participants: [targetPhone],
        ...actor,
      });
      if (res.ok) {
        const msgMap = {
          promote: 'Berhasil menjadikan Admin grup.',
          demote: 'Berhasil menurunkan dari Admin grup.',
          remove: 'Peserta berhasil dikeluarkan dari grup.',
        };
        onToast(msgMap[action]);
        setConfirmRemoveTarget(null);
        await onLoadGroupDetail(activeGroup.jid);
      } else {
        onToast(res.error || 'Gagal memperbarui status peserta grup.');
      }
    } finally {
      setBusyPhones((prev) => {
        const next = new Set(prev);
        next.delete(targetPhone);
        return next;
      });
    }
  };

  const parsedAddManual = useMemo(
    () => parseManualRecipientsText(pastePhonesText),
    [pastePhonesText]
  );

  const eligibleVisibleCandidates = useMemo(
    () => addCandidates.filter((c) => !c.alreadyIn),
    [addCandidates]
  );

  const checkedVisibleAddCandidates = useMemo(
    () => eligibleVisibleCandidates.filter((c) => selectedPhonesToAdd.has(c.phone)),
    [eligibleVisibleCandidates, selectedPhonesToAdd]
  );

  const stagedGroupPhoneSet = useMemo(
    () => new Set(stagedGroupMembers.map((m) => m.phone)),
    [stagedGroupMembers]
  );

  const filteredStagedGroupMembers = useMemo(() => {
    const q = stagedGroupSearch.trim().toLowerCase();
    if (!q) return stagedGroupMembers;
    return stagedGroupMembers.filter(
      (m) =>
        m.name.toLowerCase().includes(q) ||
        m.phone.includes(q) ||
        (m.sub || '').toLowerCase().includes(q)
    );
  }, [stagedGroupMembers, stagedGroupSearch]);

  const addBatchSchedule = useMemo(() => {
    const base = estimateBatchSchedule({
      totalTargets: stagedGroupMembers.length,
      batchSize: Math.max(1, Math.min(20, addBatchSize)),
      minDelaySec: Math.max(2, addMinDelay),
      maxDelaySec: Math.max(addMinDelay, addMaxDelay),
      batchPauseSec: 0,
      delayPerItem: false,
    });
    const extraPauses =
      addLongPauseEvery > 0 && addLongPauseSec > 0
        ? Math.floor(Math.max(0, base.totalBatches - 1) / addLongPauseEvery) *
          Math.max(0, addLongPauseSec - (addMinDelay + addMaxDelay) / 2)
        : 0;
    const totalSec = Math.max(0, base.avgDurationSec + extraPauses);
    return {
      totalBatches: base.totalBatches,
      durationLabel: formatDurationId(totalSec),
      estimatedEndLabel: new Date(Date.now() + totalSec * 1000).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }, [stagedGroupMembers.length, addBatchSize, addMinDelay, addMaxDelay, addLongPauseEvery, addLongPauseSec]);

  const appendToStagedGroupMembers = (incoming: BatchMemberCandidate[], sourceLabel: string) => {
    if (incoming.length === 0) {
      onToast(`Belum ada peserta yang dipilih dari ${sourceLabel}.`);
      return;
    }
    const existingStaged = new Set(stagedGroupMembers.map((m) => m.phone));
    const toAdd: BatchMemberCandidate[] = [];
    let skippedInGroup = 0;
    let skippedDup = 0;
    for (const item of incoming) {
      const ph = normalizeWhatsApp(item.phone);
      if (!ph || ph.length < 10) continue;
      if (existingPhonesSet.has(ph)) {
        skippedInGroup++;
        continue;
      }
      if (existingStaged.has(ph)) {
        skippedDup++;
        continue;
      }
      existingStaged.add(ph);
      toAdd.push({ ...item, phone: ph });
    }
    if (toAdd.length === 0) {
      onToast(
        `Tidak ada peserta baru ditambahkan (${skippedInGroup} sudah di grup, ${skippedDup} sudah di daftar).`
      );
      return;
    }
    setStagedGroupMembers((prev) => [...prev, ...toAdd]);
    onToast(
      `${formatNumberId(toAdd.length)} peserta dari ${sourceLabel} ditambahkan ke Daftar Peserta${
        skippedInGroup > 0 ? ` (${skippedInGroup} sudah di grup dilewati)` : ''
      }${skippedDup > 0 ? ` (${skippedDup} duplikat dilewati)` : ''}.`
    );
  };

  const handleAddExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setAddExcelLoading(true);
    try {
      const parsed = await parseWaRecipientsExcelFile(file);
      if (parsed.error) {
        onToast(parsed.error);
        setAddExcelItems([]);
        setAddExcelFileName('');
        setAddExcelSkipped(0);
      } else {
        setAddExcelFileName(file.name);
        setAddExcelItems(parsed.items);
        setAddExcelSkipped(parsed.skipped);
        onToast(`File "${file.name}" terbaca: ${parsed.items.length} nomor valid.`);
      }
    } finally {
      setAddExcelLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmitBatchAdd = () => {
    if (!activeGroup) return;
    const members = stagedGroupMembers.filter((m) => !existingPhonesSet.has(m.phone));
    if (members.length === 0) {
      onToast(
        'Daftar Peserta masih kosong. Pilih peserta atau impor manual/Excel lalu klik "Tambahkan ke Daftar Peserta".'
      );
      return;
    }
    setAddModalOpen(false);
    setSelectedPhonesToAdd(new Set());
    setPastePhonesText('');
    setAddExcelItems([]);
    setAddExcelFileName('');
    setStagedGroupMembers([]);
    onRunBatchAdd({
      groupJid: activeGroup.jid,
      groupName: activeGroup.name,
      members,
      batchSize: Math.max(1, Math.min(20, addBatchSize)),
      minDelaySec: Math.max(2, addMinDelay),
      maxDelaySec: Math.max(addMinDelay, addMaxDelay),
      longPauseEveryBatches: Math.max(0, addLongPauseEvery),
      longPauseSec: Math.max(0, addLongPauseSec),
      fallbackInvite: addFallbackInvite,
      inviteMessageTemplate: addInviteMsg,
    });
  };

  return (
    <div className="space-y-4">
      {/* Batch Add Progress Banner */}
      {(batchJob.running || batchJob.processed > 0) && (
        <div className="surface-card p-4 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {batchJob.actionLabel} — {batchJob.groupName}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {batchJob.statusText}
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-bold tabular-nums">
              <span className="text-emerald-600">Masuk: {batchJob.added}</span>
              <span className="text-sky-600">Undangan WA: {batchJob.invited}</span>
              <span className="text-rose-600">Gagal: {batchJob.failed}</span>
              {batchJob.running && onTogglePauseBatchJob && (
                <button
                  type="button"
                  onClick={onTogglePauseBatchJob}
                  className="btn-secondary px-2.5 py-1 text-xs font-semibold inline-flex items-center gap-1"
                >
                  {batchJob.paused ? (
                    <>
                      <Play className="h-3 w-3" /> Lanjut
                    </>
                  ) : (
                    <>
                      <Pause className="h-3 w-3" /> Jeda
                    </>
                  )}
                </button>
              )}
              {batchJob.running && (
                <button
                  type="button"
                  onClick={onStopBatchJob}
                  className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-xs font-semibold inline-flex items-center gap-1 cursor-pointer"
                >
                  <Square className="h-3 w-3" /> Stop
                </button>
              )}
            </div>
          </div>
          <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
            <div
              className="h-full transition-all duration-300"
              style={{
                width: `${batchJob.total > 0 ? Math.round((batchJob.processed / batchJob.total) * 100) : 0}%`,
                backgroundColor: 'var(--accent-primary)',
              }}
            />
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: All Groups List with Group IDs */}
        <div className="lg:col-span-5 surface-card p-4 flex flex-col gap-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Daftar Grup WhatsApp ({formatNumberId(groups.length)})
              </h4>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Tampilkan semua grup aktif beserta ID (@g.us)
              </p>
            </div>
            <button
              type="button"
              onClick={() => void onRefreshGroups()}
              disabled={loadingGroups}
              className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGroups ? 'animate-spin' : ''}`} />
              Muat Grup
            </button>
          </div>

          <div className="relative">
            <Search
              className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={groupSearch}
              onChange={(e) => setGroupSearch(e.target.value)}
              placeholder="Cari nama grup atau ID @g.us..."
              className="input-field pl-8 w-full text-xs"
            />
          </div>

          <form onSubmit={handleOpenManualJid} className="flex gap-1.5">
            <input
              type="text"
              value={manualJid}
              onChange={(e) => setManualJid(e.target.value)}
              placeholder="Buka manual via JID: 120363...@g.us"
              className="input-field flex-1 text-xs font-mono"
            />
            <button type="submit" className="btn-secondary px-2.5 py-1.5 text-xs font-semibold shrink-0">
              Buka
            </button>
          </form>

          <div
            className="max-h-[460px] overflow-y-auto rounded-xl border divide-y"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {loadingGroups && groups.length === 0 ? (
              <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" />
                Mengambil daftar grup dari Wapisender...
              </div>
            ) : filteredGroups.length === 0 ? (
              <div className="p-6 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada grup tampil. Pastikan perangkat WhatsApp sudah terhubung lalu klik <strong>Muat Grup</strong>.
              </div>
            ) : (
              filteredGroups.map((g) => {
                const isSelected = selectedJid === g.jid;
                const isMonitored = monitoredJidSet.has(g.jid);
                const liveDetail = groupDetailsMap[g.jid];
                const count = liveDetail?.participants?.length || g.participantCount || 0;
                return (
                  <div
                    key={g.jid}
                    onClick={() => void handleSelectGroup(g.jid)}
                    className="px-3 py-2.5 cursor-pointer transition-colors"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <p
                            className="text-xs font-bold truncate"
                            style={{ color: 'var(--text-primary)' }}
                          >
                            {g.name}
                          </p>
                          {isMonitored && (
                            <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                              Terpantau
                            </span>
                          )}
                        </div>
                        <div className="mt-1 flex items-center gap-1.5">
                          <code
                            className="text-[10px] font-mono truncate max-w-[200px]"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {g.jid}
                          </code>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleCopyText(g.jid, 'ID Grup');
                            }}
                            className="p-0.5 rounded hover:bg-black/5 cursor-pointer"
                            title="Salin ID Grup"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {copiedJid === g.jid ? (
                              <Check className="h-3 w-3 text-emerald-600" />
                            ) : (
                              <Copy className="h-3 w-3" />
                            )}
                          </button>
                        </div>
                      </div>
                      <span
                        className="text-[11px] font-semibold tabular-nums shrink-0"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        {formatNumberId(count)} org
                      </span>
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>

        {/* Right: Selected Group Detail & Participants */}
        <div className="lg:col-span-7 surface-card p-4 flex flex-col gap-3 min-w-0">
          {!activeGroup ? (
            <div className="py-16 text-center space-y-2">
              <Users className="h-10 w-10 mx-auto opacity-30" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Pilih Grup WhatsApp di Sebelah Kiri
              </p>
              <p className="text-xs max-w-sm mx-auto" style={{ color: 'var(--text-muted)' }}>
                Klik salah satu grup untuk melihat daftar peserta, status Dai/Daiyah, atur Admin grup, salin link undangan, atau tambah peserta secara batch.
              </p>
            </div>
          ) : (
            <>
              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="min-w-0">
                  <h4 className="text-sm sm:text-base font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                    {activeGroup.name}
                  </h4>
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-[11px]">
                    <code
                      className="font-mono px-1.5 py-0.5 rounded border"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      {activeGroup.jid}
                    </code>
                    <button
                      type="button"
                      onClick={() => handleCopyText(activeGroup.jid, 'Group JID')}
                      className="text-[11px] font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Salin ID
                    </button>
                    <span className="tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      · {formatNumberId(activeGroup.participants?.length || activeGroup.participantCount)} peserta
                    </span>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => {
                      setLoadingDetailJid(activeGroup.jid);
                      void onLoadGroupDetail(activeGroup.jid).finally(() => setLoadingDetailJid(''));
                    }}
                    disabled={loadingDetailJid === activeGroup.jid}
                    className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <RefreshCw className={`h-3.5 w-3.5 ${loadingDetailJid === activeGroup.jid ? 'animate-spin' : ''}`} />
                    Segarkan
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleGetInviteLink()}
                    disabled={inviteLinkLoading}
                    className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    {inviteLinkLoading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Link2 className="h-3.5 w-3.5" />}
                    Link Undangan
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenRuleEditorForGroup(activeGroup)}
                    className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <ShieldCheck className="h-3.5 w-3.5" />
                    Atur Audit
                  </button>
                  <button
                    type="button"
                    onClick={() => setAddModalOpen(true)}
                    disabled={batchJob.running}
                    className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                  >
                    <UserPlus className="h-3.5 w-3.5" />
                    Tambah Peserta
                  </button>
                </div>
              </div>

              {/* Participant filter row */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="relative flex-1 min-w-[180px]">
                  <Search
                    className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={memberSearch}
                    onChange={(e) => setMemberSearch(e.target.value)}
                    placeholder="Cari nama, ID Dai, nomor WA, atau kelompok..."
                    className="input-field pl-8 w-full text-xs"
                  />
                </div>
                <select
                  value={memberRoleFilter}
                  onChange={(e) => setMemberRoleFilter(e.target.value as typeof memberRoleFilter)}
                  className="input-field text-xs"
                >
                  <option value="ALL">Semua Peserta ({activeGroup.participants?.length || 0})</option>
                  <option value="ADMIN">Admin Grup</option>
                  <option value="DAI">Dai / Daiyah</option>
                  <option value="NON_AKTIF">Dai Non-Aktif / Cuti</option>
                  <option value="SPECIAL">Orang Khusus</option>
                  <option value="UNKNOWN">Belum Terdaftar</option>
                </select>
              </div>

              {/* Participant table */}
              {loadingDetailJid === activeGroup.jid ? (
                <div className="py-12 flex items-center justify-center">
                  <SmartLoader size="md" label="Memuat daftar peserta dari Wapisender..." context="wa-groups" />
                </div>
              ) : (
                <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-xs">
                    <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                      <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                        <th className="py-2 px-3">Peserta & Identitas</th>
                        <th className="py-2 px-2">Peran</th>
                        <th className="py-2 px-3 text-right">Aksi Admin Grup</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {enrichedParticipants.length === 0 ? (
                        <tr>
                          <td colSpan={3} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada peserta yang cocok.
                          </td>
                        </tr>
                      ) : (
                        enrichedParticipants.map((item) => {
                          const busy = busyPhones.has(item.phone);
                          return (
                            <tr key={item.participant.jid || item.phone}>
                              <td className="py-2 px-3">
                                <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {item.displayName}
                                </p>
                                <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                  <span>{item.phone || item.participant.jid}</span>
                                  {item.matchedUser && (
                                    <span
                                      className="px-1.5 py-0.2 rounded font-semibold"
                                      style={{
                                        backgroundColor:
                                          String(item.matchedUser.statusKeaktifan).toLowerCase() === 'aktif'
                                            ? 'rgba(16,185,129,0.12)'
                                            : 'rgba(244,63,94,0.12)',
                                        color:
                                          String(item.matchedUser.statusKeaktifan).toLowerCase() === 'aktif'
                                            ? '#047857'
                                            : '#be123c',
                                      }}
                                    >
                                      {item.matchedUser.gender === 'P' ? 'Daiyah' : 'Dai'} · {item.matchedUser.statusKeaktifan}
                                    </span>
                                  )}
                                  {item.matchedSpecial && (
                                    <span className="px-1.5 py-0.2 rounded font-semibold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300">
                                      Khusus · {item.matchedSpecial.jabatan || 'VIP'}
                                    </span>
                                  )}
                                  {item.kelompoks.length > 0 && (
                                    <span style={{ color: 'var(--text-secondary)' }}>
                                      · {item.kelompoks.slice(0, 2).join(', ')}
                                    </span>
                                  )}
                                </div>
                              </td>
                              <td className="py-2 px-2 whitespace-nowrap">
                                <span
                                  className="inline-flex items-center gap-1 text-[11px] font-semibold"
                                  style={{
                                    color: item.participant.isSuperAdmin
                                      ? '#b45309'
                                      : item.participant.isAdmin
                                        ? 'var(--accent-primary)'
                                        : 'var(--text-muted)',
                                  }}
                                >
                                  {(item.participant.isAdmin || item.participant.isSuperAdmin) && (
                                    <Crown className="h-3 w-3" />
                                  )}
                                  {item.participant.role}
                                </span>
                              </td>
                              <td className="py-2 px-3 text-right whitespace-nowrap">
                                {!item.participant.isSuperAdmin && (
                                  <div className="inline-flex items-center gap-1">
                                    {item.participant.isAdmin ? (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleParticipantAction(item.participant, 'demote')}
                                        className="btn-secondary px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                                        title="Turunkan dari Admin"
                                      >
                                        <ShieldMinus className="h-3 w-3" />
                                        Turunkan
                                      </button>
                                    ) : (
                                      <button
                                        type="button"
                                        disabled={busy}
                                        onClick={() => void handleParticipantAction(item.participant, 'promote')}
                                        className="btn-secondary px-2 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                                        title="Jadikan Admin Grup"
                                      >
                                        <Crown className="h-3 w-3" />
                                        Admin
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => setConfirmRemoveTarget(item.participant)}
                                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                                      title="Keluarkan dari Grup"
                                    >
                                      {busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Trash2 className="h-3.5 w-3.5" />}
                                    </button>
                                  </div>
                                )}
                              </td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* Confirm Remove Participant Modal */}
      <AppModal
        open={Boolean(confirmRemoveTarget)}
        onClose={() => setConfirmRemoveTarget(null)}
        title="Keluarkan Peserta dari Grup?"
        subtitle={activeGroup?.name}
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmRemoveTarget(null)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() =>
                confirmRemoveTarget && void handleParticipantAction(confirmRemoveTarget, 'remove')
              }
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Ya, Keluarkan
            </button>
          </>
        }
      >
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Nomor <strong>{confirmRemoveTarget?.phone}</strong> akan dikeluarkan dari grup{' '}
          <strong>{activeGroup?.name}</strong>. Pastikan perangkat WhatsApp Anda adalah Admin di grup tersebut.
        </p>
      </AppModal>

      {/* Batch Add Participants Modal (with Filter Select All/Deselect All, Manual/Excel Import, Staging List & Full Batch Delays) */}
      <AppModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={`Tambah Peserta (Batch Anti-Ban) — ${activeGroup?.name || ''}`}
        subtitle="Pilih dari SDM, impor manual, atau Excel → tinjau Daftar Peserta → atur batch & jeda anti-ban."
        maxWidthClass="max-w-4xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleSubmitBatchAdd}
              disabled={stagedGroupMembers.length === 0}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Mulai Tambah Peserta ({formatNumberId(stagedGroupMembers.length)})
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Source Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div
              className="inline-flex rounded-lg p-0.5 border text-xs"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
            >
              {(
                [
                  { id: 'sdm', label: 'Data SDM & Khusus' },
                  { id: 'manual', label: 'Impor Manual / Copas' },
                  { id: 'excel', label: 'Impor Excel / CSV' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setAddSourceTab(t.id)}
                  className="px-3 py-1.5 rounded-md font-semibold cursor-pointer transition-colors"
                  style={{
                    backgroundColor: addSourceTab === t.id ? 'var(--accent-primary)' : 'transparent',
                    color: addSourceTab === t.id ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
            <span
              className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              Daftar Peserta Final: {formatNumberId(stagedGroupMembers.length)} orang
            </span>
          </div>

          {addSourceTab === 'sdm' && (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                <select
                  value={addStatusFilter}
                  onChange={(e) => setAddStatusFilter(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="ALL">Semua Status Keaktifan</option>
                  <option value="Aktif">Status: Aktif</option>
                  <option value="Cuti">Status: Cuti</option>
                  <option value="Tidak Aktif">Status: Tidak Aktif</option>
                </select>
                <select
                  value={addGenderFilter}
                  onChange={(e) => setAddGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
                  className="input-field text-xs"
                >
                  <option value="ALL">Dai & Daiyah</option>
                  <option value="L">Khusus Dai</option>
                  <option value="P">Khusus Daiyah</option>
                </select>
                <select
                  value={addKelompokFilter}
                  onChange={(e) => setAddKelompokFilter(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="ALL">Semua Kelompok Dai</option>
                  {kelompokList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.namaKelompok} ({k.memberIds.length})
                    </option>
                  ))}
                </select>
              </div>

              <div className="relative">
                <Search
                  className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                  style={{ color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={addSearch}
                  onChange={(e) => setAddSearch(e.target.value)}
                  placeholder="Cari nama, ID Dai, nomor WA, atau Orang Khusus..."
                  className="input-field pl-8 w-full text-xs"
                />
              </div>

              <div className="flex flex-wrap items-center justify-between gap-1.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhonesToAdd((prev) => {
                        const next = new Set(prev);
                        eligibleVisibleCandidates.forEach((c) => next.add(c.phone));
                        return next;
                      });
                    }}
                    disabled={eligibleVisibleCandidates.length === 0}
                    className="btn-secondary px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    <ListChecks className="h-3.5 w-3.5" />
                    Pilih Semua ({formatNumberId(eligibleVisibleCandidates.length)})
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedPhonesToAdd((prev) => {
                        const next = new Set(prev);
                        eligibleVisibleCandidates.forEach((c) => next.delete(c.phone));
                        return next;
                      });
                    }}
                    disabled={checkedVisibleAddCandidates.length === 0}
                    className="btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                  >
                    Batal Pilih Semua
                  </button>
                </div>
                <button
                  type="button"
                  disabled={checkedVisibleAddCandidates.length === 0}
                  onClick={() => {
                    appendToStagedGroupMembers(
                      checkedVisibleAddCandidates.map((c) => ({
                        phone: c.phone,
                        name: c.name,
                        source: c.key.startsWith('SPC:') ? 'special' : 'sdm',
                        sub: c.sub,
                      })),
                      'Filter SDM'
                    );
                  }}
                  className="btn-primary px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Tambahkan ke Daftar Peserta ({formatNumberId(checkedVisibleAddCandidates.length)})
                </button>
              </div>

              <div
                className="max-h-44 overflow-y-auto rounded-xl border divide-y"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {addCandidates.length === 0 ? (
                  <p className="p-4 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada kandidat sesuai filter aktif.
                  </p>
                ) : (
                  addCandidates.slice(0, 150).map((c) => {
                    const checked = selectedPhonesToAdd.has(c.phone);
                    const inStaging = stagedGroupPhoneSet.has(c.phone);
                    return (
                      <label
                        key={c.key}
                        className={`flex items-center justify-between gap-2 px-3 py-1.5 text-xs ${
                          c.alreadyIn ? 'opacity-50' : 'cursor-pointer hover:bg-black/[0.02]'
                        }`}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            disabled={c.alreadyIn}
                            checked={c.alreadyIn || checked}
                            onChange={() => {
                              setSelectedPhonesToAdd((prev) => {
                                const next = new Set(prev);
                                if (next.has(c.phone)) next.delete(c.phone);
                                else next.add(c.phone);
                                return next;
                              });
                            }}
                          />
                          <div className="min-w-0">
                            <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {c.name}
                            </p>
                            <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              {c.sub}
                            </p>
                          </div>
                        </div>
                        {c.alreadyIn ? (
                          <span className="text-[10px] font-semibold text-emerald-600 shrink-0">
                            Sudah di grup
                          </span>
                        ) : inStaging ? (
                          <span className="text-[10px] font-semibold text-sky-600 shrink-0">
                            Di Daftar
                          </span>
                        ) : null}
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {addSourceTab === 'manual' && (
            <div className="space-y-2">
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Tempel daftar nomor atau format <code>Nama - 0812...</code> / salinan kolom Excel (1 per baris atau pisah koma).
              </p>
              <textarea
                rows={4}
                value={pastePhonesText}
                onChange={(e) => setPastePhonesText(e.target.value)}
                placeholder={`Ustadz Ahmad - 081234567890\n6285298765432, Ustadzah Fatimah`}
                className="input-field w-full text-xs font-mono"
              />
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  Terdeteksi: {formatNumberId(parsedAddManual.length)} nomor valid
                </span>
                <button
                  type="button"
                  disabled={parsedAddManual.length === 0}
                  onClick={() => {
                    appendToStagedGroupMembers(
                      parsedAddManual.map((m) => {
                        const u = userByPhone.get(m.wa);
                        const s = specialByPhone.get(m.wa);
                        return {
                          phone: m.wa,
                          name: m.nama !== m.wa ? m.nama : u ? getCanonicalDaiName(u) : s ? s.nama : m.wa,
                          source: 'manual',
                          sub: m.keterangan || 'Impor Manual',
                        };
                      }),
                      'Impor Manual'
                    );
                    setPastePhonesText('');
                  }}
                  className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <ListPlus className="h-3.5 w-3.5" />
                  Tambahkan ke Daftar Peserta ({formatNumberId(parsedAddManual.length)})
                </button>
              </div>
            </div>
          )}

          {addSourceTab === 'excel' && (
            <div className="space-y-2.5">
              <div
                className="rounded-xl border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <div className="text-xs">
                  <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Template Excel Peserta Grup WA
                  </p>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Kolom: Nama, Nomor_WA (wajib), Keterangan.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => downloadWaRecipientsExcelTemplate('group')}
                  className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                >
                  <Download className="h-3.5 w-3.5" />
                  Unduh Template (.xlsx)
                </button>
              </div>
              <input
                ref={addExcelInputRef}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => void handleAddExcelUpload(e)}
              />
              <button
                type="button"
                onClick={() => addExcelInputRef.current?.click()}
                disabled={addExcelLoading}
                className="w-full py-4 px-3 rounded-xl border-2 border-dashed text-center cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <FileSpreadsheet className="h-5 w-5 mx-auto mb-1" style={{ color: 'var(--accent-primary)' }} />
                <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  {addExcelLoading
                    ? 'Membaca file Excel...'
                    : addExcelFileName
                      ? `Terunggah: ${addExcelFileName} (${addExcelItems.length} valid)`
                      : 'Klik untuk unggah file Excel (.xlsx / .xls / .csv)'}
                </p>
              </button>
              {addExcelItems.length > 0 && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tabular-nums text-emerald-600">
                    {formatNumberId(addExcelItems.length)} nomor valid
                    {addExcelSkipped > 0 ? ` (${addExcelSkipped} dilewati)` : ''}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      appendToStagedGroupMembers(
                        addExcelItems.map((m) => ({
                          phone: m.wa,
                          name: m.nama,
                          source: 'excel',
                          sub: m.keterangan || 'Impor Excel',
                        })),
                        `Excel (${addExcelFileName})`
                      );
                      setAddExcelItems([]);
                      setAddExcelFileName('');
                      setAddExcelSkipped(0);
                    }}
                    className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    Tambahkan ke Daftar Peserta ({formatNumberId(addExcelItems.length)})
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Staging List (Daftar Peserta Final yang akan ditambahkan ke grup) */}
          <div
            className="rounded-xl border p-3 space-y-2"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Daftar Peserta Akan Ditambahkan ({formatNumberId(stagedGroupMembers.length)} orang)
              </p>
              {stagedGroupMembers.length > 0 && (
                <button
                  type="button"
                  onClick={() => setStagedGroupMembers([])}
                  className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                >
                  <Trash2 className="h-3 w-3" /> Kosongkan
                </button>
              )}
            </div>

            {stagedGroupMembers.length === 0 ? (
              <p className="text-[11px] text-center py-2" style={{ color: 'var(--text-muted)' }}>
                Belum ada peserta di daftar final. Pilih peserta di atas lalu klik <strong>Tambahkan ke Daftar Peserta</strong> untuk meninjau sebelum dikirim.
              </p>
            ) : (
              <>
                <input
                  type="text"
                  value={stagedGroupSearch}
                  onChange={(e) => setStagedGroupSearch(e.target.value)}
                  placeholder="Cari dalam daftar peserta final..."
                  className="input-field w-full text-xs"
                />
                <div
                  className="max-h-36 overflow-y-auto rounded-lg border divide-y"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                >
                  {filteredStagedGroupMembers.slice(0, 150).map((m, idx) => (
                    <div key={m.phone} className="px-2.5 py-1.5 flex items-center justify-between gap-2 text-xs">
                      <div className="min-w-0 flex-1">
                        <span className="text-[10px] opacity-60 mr-1.5 tabular-nums">{idx + 1}.</span>
                        <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{m.name}</span>
                        <span className="text-[11px] ml-1.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          ({m.phone})
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setStagedGroupMembers((prev) => prev.filter((x) => x.phone !== m.phone))
                        }
                        className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                        title="Hapus dari daftar"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </>
            )}
          </div>

          {/* Complete Batch & Delay Settings */}
          <div
            className="rounded-xl border p-3 space-y-2.5"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                Pengaturan Batch & Jeda Anti-Ban
              </p>
              {stagedGroupMembers.length > 0 && (
                <span className="text-[11px] font-semibold tabular-nums inline-flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
                  <Clock className="h-3 w-3" />
                  {addBatchSchedule.totalBatches} batch · ~{addBatchSchedule.durationLabel} (selesai ~{addBatchSchedule.estimatedEndLabel})
                </span>
              )}
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Orang / Batch
                </label>
                <NumericInput
                  min={1}
                  max={20}
                  emptyFallback={3}
                  value={addBatchSize}
                  onValueChange={setAddBatchSize}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Jeda Batch Min (dtk)
                </label>
                <NumericInput
                  min={2}
                  max={120}
                  emptyFallback={6}
                  value={addMinDelay}
                  onValueChange={setAddMinDelay}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Jeda Batch Max (dtk)
                </label>
                <NumericInput
                  min={3}
                  max={240}
                  emptyFallback={14}
                  value={addMaxDelay}
                  onValueChange={setAddMaxDelay}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Istirahat Tiap (Batch)
                </label>
                <NumericInput
                  min={0}
                  max={50}
                  emptyFallback={0}
                  value={addLongPauseEvery}
                  onValueChange={setAddLongPauseEvery}
                  className="input-field w-full text-xs tabular-nums"
                  title="0 = nonaktifkan istirahat panjang"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Durasi Istirahat (dtk)
                </label>
                <NumericInput
                  min={0}
                  max={600}
                  emptyFallback={0}
                  value={addLongPauseSec}
                  onValueChange={setAddLongPauseSec}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
              <input
                type="checkbox"
                checked={addFallbackInvite}
                onChange={(e) => setAddFallbackInvite(e.target.checked)}
              />
              Otomatis kirim Link Undangan via japri WA jika nomor menolak dimasukkan langsung (privasi)
            </label>
            {addFallbackInvite && (
              <textarea
                rows={2}
                value={addInviteMsg}
                onChange={(e) => setAddInviteMsg(e.target.value)}
                className="input-field w-full text-xs"
              />
            )}
          </div>
        </div>
      </AppModal>
    </div>
  );
};

/* ============================================================================
   TAB 4: BUAT GRUP BARU ANTI-BAN (1-3 AWAL + BATCH BERTAHAP + RIWAYAT)
   ============================================================================ */

interface WaCreateGroupTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  users: UserAccount[];
  kelompokList: KelompokDai[];
  specialContacts: WaSpecialContact[];
  batchJob: GroupBatchJobState;
  history: GroupCreationHistoryItem[];
  onCreateGroupWithBatch: (params: {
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
  }) => Promise<void>;
  onToast: (msg: string) => void;
}

export const WaCreateGroupTab: React.FC<WaCreateGroupTabProps> = ({
  users,
  kelompokList,
  specialContacts,
  batchJob,
  history,
  onCreateGroupWithBatch,
  onToast,
}) => {
  const [groupName, setGroupName] = useState('');
  const [description, setDescription] = useState('');
  const [initialPhonesText, setInitialPhonesText] = useState('');
  const [selectedInitialPhones, setSelectedInitialPhones] = useState<string[]>([]);
  const [initialSearch, setInitialSearch] = useState('');

  // Staged Participants Source Tabs, Filters, Manual/Excel Import & Final Staging List
  const [stagedSourceTab, setStagedSourceTab] = useState<'sdm' | 'manual' | 'excel'>('sdm');
  const [stagedStatuses, setStagedStatuses] = useState<string[]>(['Aktif']);
  const [stagedGender, setStagedGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [stagedKelompokIds, setStagedKelompokIds] = useState<string[]>([]);
  const [stagedIncludeSpecial, setStagedIncludeSpecial] = useState(false);
  const [stagedFilterSearch, setStagedFilterSearch] = useState('');
  const [stagedCheckedPhones, setStagedCheckedPhones] = useState<Set<string>>(new Set());

  const [stagedPaste, setStagedPaste] = useState('');
  const [stagedExcelFileName, setStagedExcelFileName] = useState('');
  const [stagedExcelItems, setStagedExcelItems] = useState<ImportedWaRecipient[]>([]);
  const [stagedExcelSkipped, setStagedExcelSkipped] = useState(0);
  const [stagedExcelLoading, setStagedExcelLoading] = useState(false);
  const stagedExcelInputRef = useRef<HTMLInputElement | null>(null);

  // Final Staging List for New Group Batch Addition
  const [finalStagedMembers, setFinalStagedMembers] = useState<BatchMemberCandidate[]>([]);
  const [finalStagedSearch, setFinalStagedSearch] = useState('');

  // Complete Batch Delay Settings
  const [batchSize, setBatchSize] = useState(3);
  const [minDelaySec, setMinDelaySec] = useState(8);
  const [maxDelaySec, setMaxDelaySec] = useState(16);
  const [longPauseEveryBatches, setLongPauseEveryBatches] = useState(5);
  const [longPauseSec, setLongPauseSec] = useState(30);
  const [fallbackInvite, setFallbackInvite] = useState(true);
  const [autoMonitorAudit, setAutoMonitorAudit] = useState(true);
  const [inviteTemplate, setInviteTemplate] = useState(
    'Assalamualaikum Ustadz/Ustadzah {nama}, silakan bergabung ke grup WhatsApp *{nama_grup}* melalui tautan berikut:\n{link_grup}'
  );
  const [creating, setCreating] = useState(false);

  const initialPhoneSet = useMemo(
    () => new Set([...selectedInitialPhones, ...parsePhoneListText(initialPhonesText)]),
    [selectedInitialPhones, initialPhonesText]
  );

  const initialPickerOptions = useMemo(() => {
    const q = initialSearch.trim().toLowerCase();
    const list: { phone: string; name: string; tag: string }[] = [];
    const seen = new Set<string>();
    for (const s of specialContacts) {
      const ph = normalizeWhatsApp(s.wa);
      if (!ph || ph.length < 10 || seen.has(ph)) continue;
      if (q && !s.nama.toLowerCase().includes(q) && !ph.includes(q)) continue;
      seen.add(ph);
      list.push({ phone: ph, name: s.nama, tag: s.jabatan || 'Khusus' });
    }
    for (const u of users) {
      const ph = normalizeWhatsApp(u.whatsapp);
      if (!ph || ph.length < 10 || seen.has(ph)) continue;
      const nm = getCanonicalDaiName(u);
      if (q && !nm.toLowerCase().includes(q) && !ph.includes(q) && !u.id.toLowerCase().includes(q)) continue;
      seen.add(ph);
      list.push({ phone: ph, name: nm, tag: u.id });
    }
    return list.slice(0, 40);
  }, [users, specialContacts, initialSearch]);

  const filteredStagedCandidates = useMemo(() => {
    const statusSet = new Set(stagedStatuses.map((s) => s.toLowerCase()));
    const klpMembers = new Set<string>();
    if (stagedKelompokIds.length > 0) {
      for (const k of kelompokList) {
        if (stagedKelompokIds.includes(k.id)) {
          k.memberIds.forEach((id) => klpMembers.add(id.toUpperCase()));
        }
      }
    }
    const q = stagedFilterSearch.trim().toLowerCase();
    const rows: BatchMemberCandidate[] = [];
    const seen = new Set<string>();

    for (const u of users) {
      const ph = normalizeWhatsApp(u.whatsapp);
      if (!ph || ph.length < 10 || initialPhoneSet.has(ph) || seen.has(ph)) continue;
      const st = String(u.statusKeaktifan || 'Aktif').toLowerCase();
      if (statusSet.size > 0 && !statusSet.has(st)) continue;
      if (stagedGender !== 'ALL' && u.gender !== stagedGender) continue;
      if (stagedKelompokIds.length > 0 && !klpMembers.has(u.id.toUpperCase())) continue;
      const name = getCanonicalDaiName(u);
      const sub = `${u.id} · ${ph} · ${u.statusKeaktifan}`;
      if (q && !name.toLowerCase().includes(q) && !sub.toLowerCase().includes(q)) continue;
      seen.add(ph);
      rows.push({ phone: ph, name, source: 'sdm', sub });
    }

    if (stagedIncludeSpecial) {
      for (const sc of specialContacts) {
        const ph = normalizeWhatsApp(sc.wa);
        if (!ph || ph.length < 10 || initialPhoneSet.has(ph) || seen.has(ph)) continue;
        const sub = `Orang Khusus · ${sc.jabatan || '-'} · ${ph}`;
        if (q && !sc.nama.toLowerCase().includes(q) && !sub.toLowerCase().includes(q)) continue;
        seen.add(ph);
        rows.push({ phone: ph, name: sc.nama, source: 'special', sub });
      }
    }

    return rows;
  }, [
    users,
    kelompokList,
    specialContacts,
    initialPhoneSet,
    stagedStatuses,
    stagedGender,
    stagedKelompokIds,
    stagedIncludeSpecial,
    stagedFilterSearch,
  ]);

  const checkedVisibleStaged = useMemo(
    () => filteredStagedCandidates.filter((c) => stagedCheckedPhones.has(c.phone)),
    [filteredStagedCandidates, stagedCheckedPhones]
  );

  const parsedStagedManual = useMemo(
    () => parseManualRecipientsText(stagedPaste),
    [stagedPaste]
  );

  const finalStagedPhoneSet = useMemo(
    () => new Set(finalStagedMembers.map((m) => m.phone)),
    [finalStagedMembers]
  );

  const visibleFinalStaged = useMemo(() => {
    const q = finalStagedSearch.trim().toLowerCase();
    const list = finalStagedMembers.filter((m) => !initialPhoneSet.has(m.phone));
    if (!q) return list;
    return list.filter(
      (m) => m.name.toLowerCase().includes(q) || m.phone.includes(q)
    );
  }, [finalStagedMembers, finalStagedSearch, initialPhoneSet]);

  const createBatchSchedule = useMemo(() => {
    const count = finalStagedMembers.filter((m) => !initialPhoneSet.has(m.phone)).length;
    const base = estimateBatchSchedule({
      totalTargets: count,
      batchSize: Math.max(1, Math.min(20, batchSize)),
      minDelaySec: Math.max(3, minDelaySec),
      maxDelaySec: Math.max(minDelaySec, maxDelaySec),
      batchPauseSec: 0,
      delayPerItem: false,
    });
    const extraPauses =
      longPauseEveryBatches > 0 && longPauseSec > 0
        ? Math.floor(Math.max(0, base.totalBatches - 1) / longPauseEveryBatches) *
          Math.max(0, longPauseSec - (minDelaySec + maxDelaySec) / 2)
        : 0;
    const totalSec = Math.max(0, base.avgDurationSec + extraPauses);
    return {
      count,
      totalBatches: base.totalBatches,
      durationLabel: formatDurationId(totalSec),
      estimatedEndLabel: new Date(Date.now() + totalSec * 1000).toLocaleTimeString('id-ID', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      }),
    };
  }, [
    finalStagedMembers,
    initialPhoneSet,
    batchSize,
    minDelaySec,
    maxDelaySec,
    longPauseEveryBatches,
    longPauseSec,
  ]);

  const appendToFinalStaged = (incoming: BatchMemberCandidate[], sourceLabel: string) => {
    if (incoming.length === 0) {
      onToast(`Belum ada peserta yang dipilih dari ${sourceLabel}.`);
      return;
    }
    const existingSet = new Set(finalStagedMembers.map((m) => m.phone));
    const toAdd: BatchMemberCandidate[] = [];
    let skippedInit = 0;
    let skippedDup = 0;
    for (const item of incoming) {
      const ph = normalizeWhatsApp(item.phone);
      if (!ph || ph.length < 10) continue;
      if (initialPhoneSet.has(ph)) {
        skippedInit++;
        continue;
      }
      if (existingSet.has(ph)) {
        skippedDup++;
        continue;
      }
      existingSet.add(ph);
      toAdd.push({ ...item, phone: ph });
    }
    if (toAdd.length === 0) {
      onToast(
        `Tidak ada peserta baru ditambahkan (${skippedInit} sudah di peserta awal, ${skippedDup} duplikat).`
      );
      return;
    }
    setFinalStagedMembers((prev) => [...prev, ...toAdd]);
    onToast(
      `${formatNumberId(toAdd.length)} peserta dari ${sourceLabel} ditambahkan ke Daftar Peserta Bertahap.`
    );
  };

  const handleStagedExcelUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setStagedExcelLoading(true);
    try {
      const parsed = await parseWaRecipientsExcelFile(file);
      if (parsed.error) {
        onToast(parsed.error);
        setStagedExcelItems([]);
        setStagedExcelFileName('');
        setStagedExcelSkipped(0);
      } else {
        setStagedExcelFileName(file.name);
        setStagedExcelItems(parsed.items);
        setStagedExcelSkipped(parsed.skipped);
        onToast(`File "${file.name}" terbaca: ${parsed.items.length} nomor valid.`);
      }
    } finally {
      setStagedExcelLoading(false);
      e.target.value = '';
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      onToast('Nama grup WhatsApp wajib diisi.');
      return;
    }
    const initPhones = Array.from(initialPhoneSet);
    if (initPhones.length === 0) {
      onToast('Pilih minimal 1 peserta awal (disarankan 1–3 kontak yang saling simpan).');
      return;
    }
    const initialMembers: BatchMemberCandidate[] = initPhones.map((ph) => ({
      phone: ph,
      name: initialPickerOptions.find((x) => x.phone === ph)?.name || ph,
    }));
    const stagedClean = finalStagedMembers.filter((m) => !initialPhoneSet.has(m.phone));

    setCreating(true);
    try {
      await onCreateGroupWithBatch({
        groupName: groupName.trim(),
        description: description.trim(),
        initialMembers,
        stagedMembers: stagedClean,
        batchSize: Math.max(1, Math.min(20, batchSize)),
        minDelaySec: Math.max(3, minDelaySec),
        maxDelaySec: Math.max(minDelaySec, maxDelaySec),
        longPauseEveryBatches: Math.max(0, longPauseEveryBatches),
        longPauseSec: Math.max(0, longPauseSec),
        fallbackInvite,
        inviteTemplate,
        autoMonitorAudit,
        auditStatuses: stagedStatuses.length > 0 ? stagedStatuses : ['Aktif'],
        auditGender: stagedGender,
        auditKelompokIds: stagedKelompokIds,
        auditSpecialIds: stagedIncludeSpecial ? specialContacts.map((s) => s.id) : [],
      });
      setGroupName('');
      setDescription('');
      setInitialPhonesText('');
      setSelectedInitialPhones([]);
      setStagedPaste('');
      setFinalStagedMembers([]);
      setStagedCheckedPhones(new Set());
    } finally {
      setCreating(false);
    }
  };

  return (
    <div className="space-y-4">
      <form onSubmit={handleSubmit} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Step 1: Group Info & 1-3 Initial Contacts */}
        <div className="lg:col-span-5 surface-card p-4 space-y-3">
          <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            1. Identitas & Peserta Awal (1–3 Kontak)
          </h4>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Nama Grup WhatsApp *
            </label>
            <input
              type="text"
              value={groupName}
              onChange={(e) => setGroupName(e.target.value)}
              placeholder="Contoh: Koordinasi Dai Utusan 2026"
              required
              className="input-field w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Deskripsi / Topik Grup (Opsional)
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Grup resmi koordinasi laporan kinerja dan pembinaan..."
              className="input-field w-full text-xs"
            />
          </div>
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Pilih 1–3 Peserta Awal (Aman Anti-Ban) — {selectedInitialPhones.length} dipilih
            </label>
            <input
              type="text"
              value={initialSearch}
              onChange={(e) => setInitialSearch(e.target.value)}
              placeholder="Cari admin/pengurus/dai untuk peserta awal..."
              className="input-field w-full text-xs"
            />
            <div
              className="max-h-40 overflow-y-auto rounded-xl border divide-y"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {initialPickerOptions.map((o) => {
                const on = selectedInitialPhones.includes(o.phone);
                return (
                  <label
                    key={o.phone}
                    className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-black/[0.02]"
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <input
                        type="checkbox"
                        checked={on}
                        onChange={() =>
                          setSelectedInitialPhones((prev) =>
                            prev.includes(o.phone)
                              ? prev.filter((x) => x !== o.phone)
                              : [...prev, o.phone]
                          )
                        }
                      />
                      <span className="truncate font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {o.name}
                      </span>
                    </div>
                    <span className="text-[11px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                      {o.phone}
                    </span>
                  </label>
                );
              })}
            </div>
            <input
              type="text"
              value={initialPhonesText}
              onChange={(e) => setInitialPhonesText(e.target.value)}
              placeholder="Atau ketik nomor awal pisah koma: 62812..."
              className="input-field w-full text-xs font-mono"
            />
          </div>
        </div>

        {/* Step 2: Staged Batch Participants, Import, Staging List & Complete Anti-Ban Delay Config */}
        <div className="lg:col-span-7 surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                2. Target Peserta Bertahap (Batch + Jeda Anti-Ban)
              </h4>
              <div
                className="inline-flex rounded-lg p-0.5 border text-[11px]"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {(
                  [
                    { id: 'sdm', label: 'Data SDM' },
                    { id: 'manual', label: 'Impor Manual' },
                    { id: 'excel', label: 'Impor Excel' },
                  ] as const
                ).map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStagedSourceTab(t.id)}
                    className="px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                    style={{
                      backgroundColor: stagedSourceTab === t.id ? 'var(--accent-primary)' : 'transparent',
                      color: stagedSourceTab === t.id ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            </div>

            {stagedSourceTab === 'sdm' && (
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Status Keaktifan Dai
                    </label>
                    <div className="flex flex-wrap gap-1.5">
                      {['Aktif', 'Cuti', 'Tidak Aktif'].map((st) => {
                        const on = stagedStatuses.includes(st);
                        return (
                          <button
                            key={st}
                            type="button"
                            onClick={() =>
                              setStagedStatuses((prev) =>
                                prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
                              )
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer"
                            style={{
                              borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                              backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                              color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {st}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Kategori Gender
                    </label>
                    <select
                      value={stagedGender}
                      onChange={(e) => setStagedGender(e.target.value as 'ALL' | 'L' | 'P')}
                      className="input-field w-full text-xs"
                    >
                      <option value="ALL">Semua (Dai & Daiyah)</option>
                      <option value="L">Khusus Dai (Laki-laki)</option>
                      <option value="P">Khusus Daiyah (Perempuan)</option>
                    </select>
                  </div>
                </div>

                {kelompokList.length > 0 && (
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Kelompok Dai (kosong = semua kelompok)
                    </label>
                    <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                      {kelompokList.map((k) => {
                        const on = stagedKelompokIds.includes(k.id);
                        return (
                          <button
                            key={k.id}
                            type="button"
                            onClick={() =>
                              setStagedKelompokIds((prev) =>
                                prev.includes(k.id) ? prev.filter((x) => x !== k.id) : [...prev, k.id]
                              )
                            }
                            className="px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer"
                            style={{
                              borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                              backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                              color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {k.namaKelompok} ({k.memberIds.length})
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={stagedIncludeSpecial}
                    onChange={(e) => setStagedIncludeSpecial(e.target.checked)}
                  />
                  Tampilkan juga Orang Khusus / Non-Dai ({specialContacts.length} kontak)
                </label>

                <div className="relative">
                  <Search
                    className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={stagedFilterSearch}
                    onChange={(e) => setStagedFilterSearch(e.target.value)}
                    placeholder="Cari nama, ID Dai, atau WA dalam hasil filter..."
                    className="input-field pl-8 w-full text-xs"
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => {
                        setStagedCheckedPhones((prev) => {
                          const next = new Set(prev);
                          filteredStagedCandidates.forEach((c) => next.add(c.phone));
                          return next;
                        });
                      }}
                      disabled={filteredStagedCandidates.length === 0}
                      className="btn-secondary px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <ListChecks className="h-3.5 w-3.5" />
                      Pilih Semua ({formatNumberId(filteredStagedCandidates.length)})
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setStagedCheckedPhones((prev) => {
                          const next = new Set(prev);
                          filteredStagedCandidates.forEach((c) => next.delete(c.phone));
                          return next;
                        });
                      }}
                      disabled={checkedVisibleStaged.length === 0}
                      className="btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                    >
                      Batal Pilih Semua
                    </button>
                  </div>
                  <button
                    type="button"
                    disabled={checkedVisibleStaged.length === 0}
                    onClick={() => appendToFinalStaged(checkedVisibleStaged, 'Filter SDM')}
                    className="btn-primary px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    Tambahkan ke Daftar Peserta ({formatNumberId(checkedVisibleStaged.length)})
                  </button>
                </div>

                <div
                  className="max-h-36 overflow-y-auto rounded-xl border divide-y"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {filteredStagedCandidates.length === 0 ? (
                    <p className="p-3 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada kandidat sesuai filter aktif.
                    </p>
                  ) : (
                    filteredStagedCandidates.slice(0, 150).map((c) => {
                      const checked = stagedCheckedPhones.has(c.phone);
                      const inFinal = finalStagedPhoneSet.has(c.phone);
                      return (
                        <label
                          key={c.phone}
                          className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-black/[0.02]"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => {
                                setStagedCheckedPhones((prev) => {
                                  const next = new Set(prev);
                                  if (next.has(c.phone)) next.delete(c.phone);
                                  else next.add(c.phone);
                                  return next;
                                });
                              }}
                            />
                            <div className="min-w-0">
                              <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                {c.name}
                              </p>
                              <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                {c.sub || c.phone}
                              </p>
                            </div>
                          </div>
                          {inFinal && (
                            <span className="text-[10px] font-semibold text-emerald-600 shrink-0">
                              Di Daftar
                            </span>
                          )}
                        </label>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {stagedSourceTab === 'manual' && (
              <div className="space-y-2">
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Tempel daftar nomor WA atau <code>Nama - 0812...</code> (pisah baris/koma/tab Excel).
                </p>
                <textarea
                  rows={4}
                  value={stagedPaste}
                  onChange={(e) => setStagedPaste(e.target.value)}
                  placeholder={`Ustadz Ahmad - 081234567890\n6285298765432, Ustadzah Fatimah`}
                  className="input-field w-full text-xs font-mono"
                />
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    Terdeteksi: {formatNumberId(parsedStagedManual.length)} nomor valid
                  </span>
                  <button
                    type="button"
                    disabled={parsedStagedManual.length === 0}
                    onClick={() => {
                      appendToFinalStaged(
                        parsedStagedManual.map((m) => ({
                          phone: m.wa,
                          name: m.nama,
                          source: 'manual',
                          sub: m.keterangan,
                        })),
                        'Impor Manual'
                      );
                      setStagedPaste('');
                    }}
                    className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                  >
                    <ListPlus className="h-3.5 w-3.5" />
                    Tambahkan ke Daftar Peserta ({formatNumberId(parsedStagedManual.length)})
                  </button>
                </div>
              </div>
            )}

            {stagedSourceTab === 'excel' && (
              <div className="space-y-2.5">
                <div
                  className="rounded-xl border p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="text-xs">
                    <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Template Excel Peserta Grup WA
                    </p>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Kolom: Nama, Nomor_WA (wajib), Keterangan.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => downloadWaRecipientsExcelTemplate('group')}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    <Download className="h-3.5 w-3.5" />
                    Unduh Template (.xlsx)
                  </button>
                </div>
                <input
                  ref={stagedExcelInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  className="hidden"
                  onChange={(e) => void handleStagedExcelUpload(e)}
                />
                <button
                  type="button"
                  onClick={() => stagedExcelInputRef.current?.click()}
                  disabled={stagedExcelLoading}
                  className="w-full py-4 px-3 rounded-xl border-2 border-dashed text-center cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <FileSpreadsheet className="h-5 w-5 mx-auto mb-1" style={{ color: 'var(--accent-primary)' }} />
                  <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {stagedExcelLoading
                      ? 'Membaca file Excel...'
                      : stagedExcelFileName
                        ? `Terunggah: ${stagedExcelFileName} (${stagedExcelItems.length} valid)`
                        : 'Klik untuk unggah file Excel (.xlsx / .xls / .csv)'}
                  </p>
                </button>
                {stagedExcelItems.length > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums text-emerald-600">
                      {formatNumberId(stagedExcelItems.length)} nomor valid
                      {stagedExcelSkipped > 0 ? ` (${stagedExcelSkipped} dilewati)` : ''}
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        appendToFinalStaged(
                          stagedExcelItems.map((m) => ({
                            phone: m.wa,
                            name: m.nama,
                            source: 'excel',
                            sub: m.keterangan,
                          })),
                          `Excel (${stagedExcelFileName})`
                        );
                        setStagedExcelItems([]);
                        setStagedExcelFileName('');
                        setStagedExcelSkipped(0);
                      }}
                      className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Tambahkan ke Daftar Peserta ({formatNumberId(stagedExcelItems.length)})
                    </button>
                  </div>
                )}
              </div>
            )}

            {/* Final Staging List for New Group */}
            <div
              className="rounded-xl border p-3 space-y-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Daftar Peserta Bertahap Final ({formatNumberId(createBatchSchedule.count)} orang)
                </p>
                {finalStagedMembers.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setFinalStagedMembers([])}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" /> Kosongkan
                  </button>
                )}
              </div>
              {createBatchSchedule.count === 0 ? (
                <p className="text-[11px] text-center py-2" style={{ color: 'var(--text-muted)' }}>
                  Opsional: pilih atau impor peserta di atas lalu klik <strong>Tambahkan ke Daftar Peserta</strong> agar otomatis dimasukkan bertahap setelah grup dibuat.
                </p>
              ) : (
                <>
                  <input
                    type="text"
                    value={finalStagedSearch}
                    onChange={(e) => setFinalStagedSearch(e.target.value)}
                    placeholder="Cari dalam daftar peserta bertahap..."
                    className="input-field w-full text-xs"
                  />
                  <div
                    className="max-h-32 overflow-y-auto rounded-lg border divide-y"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                  >
                    {visibleFinalStaged.slice(0, 150).map((m, idx) => (
                      <div key={m.phone} className="px-2.5 py-1 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0 flex-1">
                          <span className="text-[10px] opacity-60 mr-1.5 tabular-nums">{idx + 1}.</span>
                          <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>{m.name}</span>
                          <span className="text-[11px] ml-1.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            ({m.phone})
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setFinalStagedMembers((prev) => prev.filter((x) => x.phone !== m.phone))
                          }
                          className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          title="Hapus dari daftar"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                </>
              )}
            </div>

            {/* Complete Batch Delay Controls for New Group */}
            <div
              className="rounded-xl border p-3 space-y-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Pengaturan Batch & Jeda Anti-Ban
                </p>
                {createBatchSchedule.count > 0 && (
                  <span className="text-[11px] font-semibold tabular-nums inline-flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
                    <Clock className="h-3 w-3" />
                    {createBatchSchedule.totalBatches} batch · ~{createBatchSchedule.durationLabel} (selesai ~{createBatchSchedule.estimatedEndLabel})
                  </span>
                )}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Orang / Batch
                  </label>
                  <NumericInput
                    min={1}
                    max={20}
                    emptyFallback={3}
                    value={batchSize}
                    onValueChange={setBatchSize}
                    className="input-field w-full text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Jeda Batch Min (dtk)
                  </label>
                  <NumericInput
                    min={3}
                    max={120}
                    emptyFallback={8}
                    value={minDelaySec}
                    onValueChange={setMinDelaySec}
                    className="input-field w-full text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Jeda Batch Max (dtk)
                  </label>
                  <NumericInput
                    min={4}
                    max={240}
                    emptyFallback={16}
                    value={maxDelaySec}
                    onValueChange={setMaxDelaySec}
                    className="input-field w-full text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Istirahat Tiap (Batch)
                  </label>
                  <NumericInput
                    min={0}
                    max={50}
                    emptyFallback={0}
                    value={longPauseEveryBatches}
                    onValueChange={setLongPauseEveryBatches}
                    className="input-field w-full text-xs tabular-nums"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Durasi Istirahat (dtk)
                  </label>
                  <NumericInput
                    min={0}
                    max={600}
                    emptyFallback={0}
                    value={longPauseSec}
                    onValueChange={setLongPauseSec}
                    className="input-field w-full text-xs tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="flex flex-col gap-1.5">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={fallbackInvite}
                  onChange={(e) => setFallbackInvite(e.target.checked)}
                />
                Fallback kirim link undangan via WA jika nomor membatasi privasi grup
              </label>
              {fallbackInvite && (
                <textarea
                  rows={2}
                  value={inviteTemplate}
                  onChange={(e) => setInviteTemplate(e.target.value)}
                  className="input-field w-full text-xs"
                />
              )}
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={autoMonitorAudit}
                  onChange={(e) => setAutoMonitorAudit(e.target.checked)}
                />
                Otomatis daftarkan ke Matriks Audit Grup Terpantau
              </label>
            </div>
          </div>

          <div className="flex justify-end pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="submit"
              disabled={creating || batchJob.running}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {creating ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}
              Buat Grup & Jalankan Batch Anti-Ban ({formatNumberId(createBatchSchedule.count)} bertahap)
            </button>
          </div>
        </div>
      </form>

      {history.length > 0 && (
        <div className="surface-card p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Riwayat Pembuatan Grup Sesi Ini
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="py-1.5 pr-3">Waktu</th>
                  <th className="py-1.5 pr-3">Nama Grup & JID</th>
                  <th className="py-1.5 pr-3 text-right">Masuk / Undangan / Gagal</th>
                  <th className="py-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {history.map((h) => (
                  <tr key={h.id}>
                    <td className="py-1.5 pr-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      {h.createdAtWita}
                    </td>
                    <td className="py-1.5 pr-3">
                      <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>{h.groupName}</p>
                      <code className="text-[10px]" style={{ color: 'var(--text-muted)' }}>{h.groupJid}</code>
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums whitespace-nowrap">
                      <span className="text-emerald-600 font-semibold">{h.addedCount}</span> /{' '}
                      <span className="text-sky-600 font-semibold">{h.inviteSentCount}</span> /{' '}
                      <span className="text-rose-600 font-semibold">{h.failedCount}</span>
                    </td>
                    <td className="py-1.5 text-right font-semibold">{h.status}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
