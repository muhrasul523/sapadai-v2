import React, { useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Link2,
  Loader2,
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
  parsePhoneListText,
} from './waAuditHelpers';

export interface GroupBatchJobState {
  running: boolean;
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
    fallbackInvite: boolean;
    inviteMessageTemplate: string;
  }) => void;
  onStopBatchJob: () => void;
  onOpenRuleEditorForGroup: (group: WaLiveGroupItem) => void;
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
  onStopBatchJob,
  onOpenRuleEditorForGroup,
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
  const [rowBusyPhone, setRowBusyPhone] = useState('');
  const [confirmRemoveTarget, setConfirmRemoveTarget] = useState<WaLiveGroupParticipant | null>(null);

  // Batch Add Modal State
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [addStatusFilter, setAddStatusFilter] = useState<string>('Aktif');
  const [addGenderFilter, setAddGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [addKelompokFilter, setAddKelompokFilter] = useState<string>('ALL');
  const [addSearch, setAddSearch] = useState('');
  const [selectedPhonesToAdd, setSelectedPhonesToAdd] = useState<Set<string>>(new Set());
  const [pastePhonesText, setPastePhonesText] = useState('');
  const [addBatchSize, setAddBatchSize] = useState(3);
  const [addMinDelay, setAddMinDelay] = useState(6);
  const [addMaxDelay, setAddMaxDelay] = useState(14);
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
    setRowBusyPhone(targetPhone);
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
      setRowBusyPhone('');
    }
  };

  const handleSubmitBatchAdd = () => {
    if (!activeGroup) return;
    const candidateMap = new Map<string, string>();
    for (const c of addCandidates) {
      if (selectedPhonesToAdd.has(c.phone) && !c.alreadyIn) {
        candidateMap.set(c.phone, c.name);
      }
    }
    for (const rawPh of parsePhoneListText(pastePhonesText)) {
      if (!existingPhonesSet.has(rawPh) && !candidateMap.has(rawPh)) {
        const u = userByPhone.get(rawPh);
        const s = specialByPhone.get(rawPh);
        candidateMap.set(rawPh, u ? getCanonicalDaiName(u) : s ? s.nama : rawPh);
      }
    }
    const members: BatchMemberCandidate[] = Array.from(candidateMap.entries()).map(([phone, name]) => ({
      phone,
      name,
    }));
    if (members.length === 0) {
      onToast('Pilih minimal 1 peserta yang belum berada di grup.');
      return;
    }
    setAddModalOpen(false);
    setSelectedPhonesToAdd(new Set());
    setPastePhonesText('');
    onRunBatchAdd({
      groupJid: activeGroup.jid,
      groupName: activeGroup.name,
      members,
      batchSize: Math.max(1, Math.min(10, addBatchSize)),
      minDelaySec: Math.max(2, addMinDelay),
      maxDelaySec: Math.max(addMinDelay, addMaxDelay),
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
            <div className="flex items-center gap-3 text-xs font-bold tabular-nums">
              <span className="text-emerald-600">Masuk: {batchJob.added}</span>
              <span className="text-sky-600">Undangan WA: {batchJob.invited}</span>
              <span className="text-rose-600">Gagal: {batchJob.failed}</span>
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
                          const busy = rowBusyPhone === item.phone;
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

      {/* Batch Add Participants Modal */}
      <AppModal
        open={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title={`Tambah Peserta (Batch Anti-Ban) — ${activeGroup?.name || ''}`}
        subtitle="Penambahan bertahap dengan jeda acak + opsi kirim link undangan otomatis jika nomor membatasi privasi grup."
        maxWidthClass="max-w-3xl"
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
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <UserPlus className="h-3.5 w-3.5" />
              Mulai Tambah Peserta ({selectedPhonesToAdd.size + parsePhoneListText(pastePhonesText).length})
            </button>
          </>
        }
      >
        <div className="space-y-3">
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

          <div className="flex items-center gap-2">
            <input
              type="text"
              value={addSearch}
              onChange={(e) => setAddSearch(e.target.value)}
              placeholder="Cari Dai/Daiyah atau Orang Khusus..."
              className="input-field flex-1 text-xs"
            />
            <button
              type="button"
              onClick={() => {
                const next = new Set(selectedPhonesToAdd);
                addCandidates.forEach((c) => {
                  if (!c.alreadyIn) next.add(c.phone);
                });
                setSelectedPhonesToAdd(next);
              }}
              className="btn-secondary px-2.5 py-1.5 text-[11px] font-semibold"
            >
              Pilih Semua yg Belum Masuk
            </button>
            <button
              type="button"
              onClick={() => setSelectedPhonesToAdd(new Set())}
              className="btn-secondary px-2.5 py-1.5 text-[11px] font-semibold"
            >
              Reset
            </button>
          </div>

          <div
            className="max-h-48 overflow-y-auto rounded-xl border divide-y"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            {addCandidates.slice(0, 150).map((c) => {
              const checked = selectedPhonesToAdd.has(c.phone);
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
                  {c.alreadyIn && (
                    <span className="text-[10px] font-semibold text-emerald-600 shrink-0">
                      Sudah di grup
                    </span>
                  )}
                </label>
              );
            })}
          </div>

          <div>
            <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Tempel Nomor Tambahan Manual (pisahkan baris atau koma, opsional)
            </label>
            <textarea
              rows={2}
              value={pastePhonesText}
              onChange={(e) => setPastePhonesText(e.target.value)}
              placeholder="62812..., 62813..."
              className="input-field w-full text-xs font-mono"
            />
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Peserta / Batch (1–5 aman)
              </label>
              <input
                type="number"
                min={1}
                max={10}
                value={addBatchSize}
                onChange={(e) => setAddBatchSize(Number(e.target.value) || 3)}
                className="input-field w-full text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Jeda Min (dtk)
              </label>
              <input
                type="number"
                min={2}
                max={60}
                value={addMinDelay}
                onChange={(e) => setAddMinDelay(Number(e.target.value) || 6)}
                className="input-field w-full text-xs tabular-nums"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Jeda Max (dtk)
              </label>
              <input
                type="number"
                min={3}
                max={120}
                value={addMaxDelay}
                onChange={(e) => setAddMaxDelay(Number(e.target.value) || 14)}
                className="input-field w-full text-xs tabular-nums"
              />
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

  const [stagedStatuses, setStagedStatuses] = useState<string[]>(['Aktif']);
  const [stagedGender, setStagedGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [stagedKelompokIds, setStagedKelompokIds] = useState<string[]>([]);
  const [stagedSpecialIds, setStagedSpecialIds] = useState<string[]>([]);
  const [stagedPaste, setStagedPaste] = useState('');

  const [batchSize, setBatchSize] = useState(3);
  const [minDelaySec, setMinDelaySec] = useState(8);
  const [maxDelaySec, setMaxDelaySec] = useState(16);
  const [fallbackInvite, setFallbackInvite] = useState(true);
  const [autoMonitorAudit, setAutoMonitorAudit] = useState(true);
  const [inviteTemplate, setInviteTemplate] = useState(
    'Assalamualaikum Ustadz/Ustadzah {nama}, silakan bergabung ke grup WhatsApp *{nama_grup}* melalui tautan berikut:\n{link_grup}'
  );
  const [creating, setCreating] = useState(false);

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

  const stagedCandidates = useMemo(() => {
    const initialSet = new Set([...selectedInitialPhones, ...parsePhoneListText(initialPhonesText)]);
    const statusSet = new Set(stagedStatuses.map((s) => s.toLowerCase()));
    const klpMembers = new Set<string>();
    if (stagedKelompokIds.length > 0) {
      for (const k of kelompokList) {
        if (stagedKelompokIds.includes(k.id)) {
          k.memberIds.forEach((id) => klpMembers.add(id.toUpperCase()));
        }
      }
    }
    const map = new Map<string, string>();
    for (const u of users) {
      const ph = normalizeWhatsApp(u.whatsapp);
      if (!ph || ph.length < 10 || initialSet.has(ph)) continue;
      const st = String(u.statusKeaktifan || 'Aktif').toLowerCase();
      if (statusSet.size > 0 && !statusSet.has(st)) continue;
      if (stagedGender !== 'ALL' && u.gender !== stagedGender) continue;
      if (stagedKelompokIds.length > 0 && !klpMembers.has(u.id.toUpperCase())) continue;
      if (!map.has(ph)) map.set(ph, getCanonicalDaiName(u));
    }
    for (const sc of specialContacts) {
      if (!stagedSpecialIds.includes(sc.id)) continue;
      const ph = normalizeWhatsApp(sc.wa);
      if (!ph || ph.length < 10 || initialSet.has(ph)) continue;
      if (!map.has(ph)) map.set(ph, sc.nama);
    }
    for (const ph of parsePhoneListText(stagedPaste)) {
      if (!initialSet.has(ph) && !map.has(ph)) map.set(ph, ph);
    }
    return Array.from(map.entries()).map(([phone, name]) => ({ phone, name }));
  }, [
    users,
    kelompokList,
    specialContacts,
    selectedInitialPhones,
    initialPhonesText,
    stagedStatuses,
    stagedGender,
    stagedKelompokIds,
    stagedSpecialIds,
    stagedPaste,
  ]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!groupName.trim()) {
      onToast('Nama grup WhatsApp wajib diisi.');
      return;
    }
    const initPhones = Array.from(
      new Set([...selectedInitialPhones, ...parsePhoneListText(initialPhonesText)])
    );
    if (initPhones.length === 0) {
      onToast('Pilih minimal 1 peserta awal (disarankan 1–3 kontak yang saling simpan).');
      return;
    }
    const initialMembers: BatchMemberCandidate[] = initPhones.map((ph) => ({
      phone: ph,
      name: initialPickerOptions.find((x) => x.phone === ph)?.name || ph,
    }));

    setCreating(true);
    try {
      await onCreateGroupWithBatch({
        groupName: groupName.trim(),
        description: description.trim(),
        initialMembers,
        stagedMembers: stagedCandidates,
        batchSize: Math.max(1, Math.min(8, batchSize)),
        minDelaySec: Math.max(3, minDelaySec),
        maxDelaySec: Math.max(minDelaySec, maxDelaySec),
        fallbackInvite,
        inviteTemplate,
        autoMonitorAudit,
        auditStatuses: stagedStatuses.length > 0 ? stagedStatuses : ['Aktif'],
        auditGender: stagedGender,
        auditKelompokIds: stagedKelompokIds,
        auditSpecialIds: stagedSpecialIds,
      });
      setGroupName('');
      setDescription('');
      setInitialPhonesText('');
      setSelectedInitialPhones([]);
      setStagedPaste('');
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
              className="max-h-36 overflow-y-auto rounded-xl border divide-y"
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

        {/* Step 2: Staged Batch Participants & Anti-Ban Config */}
        <div className="lg:col-span-7 surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                2. Target Peserta Bertahap (Batch + Jeda Anti-Ban)
              </h4>
              <span
                className="text-xs font-bold tabular-nums px-2 py-0.5 rounded-md"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                {formatNumberId(stagedCandidates.length)} peserta bertahap
              </span>
            </div>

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
                  Kelompok Dai / PJ Dai (kosong = semua sesuai status & gender)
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

            {specialContacts.length > 0 && (
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Sertakan Orang Khusus (Non-Dai)
                </label>
                <div className="flex flex-wrap gap-1.5 max-h-20 overflow-y-auto">
                  {specialContacts.map((sc) => {
                    const on = stagedSpecialIds.includes(sc.id);
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() =>
                          setStagedSpecialIds((prev) =>
                            prev.includes(sc.id) ? prev.filter((x) => x !== sc.id) : [...prev, sc.id]
                          )
                        }
                        className="px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer"
                        style={{
                          borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                          color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                        }}
                      >
                        {sc.nama} ({sc.jabatan || 'Khusus'})
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Nomor Tambahan Manual (Opsional, pisah baris/koma)
              </label>
              <textarea
                rows={2}
                value={stagedPaste}
                onChange={(e) => setStagedPaste(e.target.value)}
                placeholder="62812..., 62813..."
                className="input-field w-full text-xs font-mono"
              />
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Ukuran Batch
                </label>
                <input
                  type="number"
                  min={1}
                  max={8}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Number(e.target.value) || 3)}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Jeda Min (dtk)
                </label>
                <input
                  type="number"
                  min={3}
                  max={60}
                  value={minDelaySec}
                  onChange={(e) => setMinDelaySec(Number(e.target.value) || 8)}
                  className="input-field w-full text-xs tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Jeda Max (dtk)
                </label>
                <input
                  type="number"
                  min={4}
                  max={120}
                  value={maxDelaySec}
                  onChange={(e) => setMaxDelaySec(Number(e.target.value) || 16)}
                  className="input-field w-full text-xs tabular-nums"
                />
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
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={autoMonitorAudit}
                  onChange={(e) => setAutoMonitorAudit(e.target.checked)}
                />
                Otomatis daftarkan ke Matriks Audit Grup Terpantau (Sheet 19_WA_Grup_Aturan)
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
              Buat Grup & Jalankan Batch Anti-Ban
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
