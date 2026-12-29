import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ModalOverlayPortal } from '../../components/AppModal';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Link2,
  Loader2,
  Lock,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  Settings2,
  ShieldAlert,
  ShieldCheck,
  Trash2,
  Unlock,
  UserMinus,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  KelompokDai,
  UserAccount,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaParticipantJob,
  WaSpecialContact,
} from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';
import { compareProvinsiByCode } from '../../services/wilayahService';
import { WaNumberValidatorInline } from '../../components/WaNumberValidatedField';
import { validateWaNumberActive } from '../../utils/waNumberValidation';

interface WaControlledGroupsTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  activeSessionId: string;
  groups: WaLiveGroupItem[];
  groupDetailsMap: Record<string, WaLiveGroupItem>;
  loadingGroups: boolean;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  auditRules: WaGroupAuditRule[];
  specialContacts: WaSpecialContact[];
  pendingGroupActionCounts?: Record<string, number>;
  onRefreshGroups: () => Promise<void>;
  onLoadGroupDetail: (groupJid: string) => Promise<WaLiveGroupItem | null>;
  onGroupParticipantAction?: (params: {
    groupJid: string;
    target: string;
    action: 'remove' | 'promote' | 'demote';
    label?: string;
  }) => void;
  onSaveRule: (rule: Omit<WaGroupAuditRule, 'id'> & { id?: string }) => Promise<void>;
  onDeleteRule: (ruleId: string) => Promise<void>;
  onSaveSpecialContact: (c: Omit<WaSpecialContact, 'id'> & { id?: string }) => Promise<void>;
  onDeleteSpecialContact: (id: string) => Promise<void>;
  onToast: (msg: string) => void;
}

const STATUS_OPTIONS = ['Aktif', 'Cuti', 'Mutasi', 'Tidak Aktif'];

export const WaControlledGroupsTab: React.FC<WaControlledGroupsTabProps> = ({
  actor,
  activeSessionId,
  groups,
  groupDetailsMap,
  loadingGroups,
  users,
  kelompokList,
  auditRules,
  specialContacts,
  onRefreshGroups,
  onLoadGroupDetail,
  onGroupParticipantAction,
  onSaveRule,
  onDeleteRule,
  onSaveSpecialContact,
  onDeleteSpecialContact,
  onToast,
}) => {
  const [subView, setSubView] = useState<'controlled' | 'select_groups' | 'whitelist'>('controlled');
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [auditInnerTab, setAuditInnerTab] = useState<'missing' | 'intruders' | 'joined'>('missing');
  const [groupSearch, setGroupSearch] = useState('');
  const [loadingDetailJid, setLoadingDetailJid] = useState('');
  const autoFetchedJidsRef = useRef<Set<string>>(new Set());

  // Rule Editor Modal
  const [editingRule, setEditingRule] = useState<(Omit<WaGroupAuditRule, 'id'> & { id?: string }) | null>(null);
  const [savingRule, setSavingRule] = useState(false);

  // Batch Add & Kick states
  const [selectedMissingPhones, setSelectedMissingPhones] = useState<string[]>([]);
  const [batchSize, setBatchSize] = useState(5);
  const [batchDelaySec, setBatchDelaySec] = useState(25);
  const [submittingBatch, setSubmittingBatch] = useState(false);
  const [kickingPhones, setKickingPhones] = useState<Set<string>>(() => new Set());
  const [participantJobs, setParticipantJobs] = useState<WaParticipantJob[]>([]);
  const [loadingJobs, setLoadingJobs] = useState(false);

  // Group Settings & Invite Link
  const [inviteLinks, setInviteLinks] = useState<Record<string, string>>({});
  const [groupAnnounceMap, setGroupAnnounceMap] = useState<Record<string, boolean>>({});
  const [togglingLock, setTogglingLock] = useState(false);

  // Create Group Modal
  const [createGroupOpen, setCreateGroupOpen] = useState(false);
  const [newGroupName, setNewGroupName] = useState('');
  const [newGroupDesc, setNewGroupDesc] = useState('');
  const [newGroupKelompokId, setNewGroupKelompokId] = useState('');
  const [creatingGroup, setCreatingGroup] = useState(false);

  // Special Contact (Whitelist) Form
  const [scName, setScName] = useState('');
  const [scWa, setScWa] = useState('');
  const [scJabatan, setScJabatan] = useState('');
  const [savingSc, setSavingSc] = useState(false);

  const daiUsers = useMemo(
    () =>
      users.filter(
        (u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah')
      ),
    [users]
  );

  const provinsiOptions = useMemo(() => {
    const s = new Set<string>();
    daiUsers.forEach((u) => {
      if (u.provinsiPenempatan) s.add(u.provinsiPenempatan);
    });
    return Array.from(s).sort(compareProvinsiByCode);
  }, [daiUsers]);

  const rulesByJid = useMemo(() => {
    const m = new Map<string, WaGroupAuditRule>();
    auditRules.forEach((r) => m.set(r.groupJid, r));
    return m;
  }, [auditRules]);

  const activeRule = useMemo(() => {
    if (selectedRuleId) {
      const found = auditRules.find((r) => r.id === selectedRuleId);
      if (found) return found;
    }
    return auditRules[0] || null;
  }, [auditRules, selectedRuleId]);

  const activeLiveGroup = useMemo(() => {
    if (!activeRule) return null;
    return (
      groupDetailsMap[activeRule.groupJid] ||
      groups.find((g) => g.jid === activeRule.groupJid) ||
      null
    );
  }, [activeRule, groupDetailsMap, groups]);

  const refreshJobs = useCallback(async () => {
    setLoadingJobs(true);
    try {
      const res = await apiService.waListParticipantJobs(activeSessionId, actor);
      if (res.ok) setParticipantJobs(res.jobs);
    } finally {
      setLoadingJobs(false);
    }
  }, [activeSessionId, actor]);

  useEffect(() => {
    if (subView === 'controlled' && activeRule) {
      void refreshJobs();
    }
  }, [subView, activeRule, refreshJobs]);

  const handleLoadLiveParticipants = useCallback(
    async (groupJid: string) => {
      if (!groupJid) return;
      setLoadingDetailJid(groupJid);
      try {
        await onLoadGroupDetail(groupJid);
        const st = await apiService.waGetGroupSettings(groupJid, { ...actor, sessionId: activeSessionId });
        if (st.ok && st.settings) {
          setGroupAnnounceMap((prev) => ({ ...prev, [groupJid]: Boolean(st.settings?.announce) }));
        }
      } finally {
        setLoadingDetailJid((cur) => (cur === groupJid ? '' : cur));
      }
    },
    [activeSessionId, actor, onLoadGroupDetail]
  );

  // Otomatis tarik daftar peserta live saat grup terkontrol dipilih pertama kali
  useEffect(() => {
    if (subView !== 'controlled' || !activeRule?.groupJid) return;
    const jid = activeRule.groupJid;
    const existingDetail = groupDetailsMap[jid];
    if (existingDetail && existingDetail.participants && existingDetail.participants.length > 0) {
      autoFetchedJidsRef.current.add(jid);
      return;
    }
    if (autoFetchedJidsRef.current.has(jid)) return;
    autoFetchedJidsRef.current.add(jid);
    void handleLoadLiveParticipants(jid);
  }, [subView, activeRule?.groupJid, groupDetailsMap, handleLoadLiveParticipants]);

  // Compute Expected Members vs Actual Participants for activeRule
  const auditResult = useMemo(() => {
    if (!activeRule) {
      return {
        expectedDai: [] as UserAccount[],
        joinedDai: [] as UserAccount[],
        missingDai: [] as UserAccount[],
        intruders: [] as WaLiveGroupItem['participants'],
      };
    }

    const extractDigits = (val: string): string => String(val || '').replace(/\D+/g, '');
    const toMatchKeys = (raw: string): string[] => {
      const keys: string[] = [];
      const norm = normalizeWhatsApp(raw);
      if (norm && norm.length >= 8) {
        keys.push(norm);
        if (norm.length >= 10) keys.push(`tail:${norm.slice(-10)}`);
      } else {
        const d = extractDigits(raw);
        if (d.length >= 9) {
          keys.push(d);
          if (d.length >= 10) keys.push(`tail:${d.slice(-10)}`);
        }
      }
      return keys;
    };

    const allowedKelompokMemberIds = new Set<string>();
    if (activeRule.kelompokIds && activeRule.kelompokIds.length > 0) {
      kelompokList
        .filter((k) => activeRule.kelompokIds.includes(k.id))
        .forEach((k) => (k.memberIds || []).forEach((mid) => allowedKelompokMemberIds.add(mid)));
    }

    const excludedSet = new Set(activeRule.excludedUserIds || []);
    const extraSet = new Set(activeRule.extraUserIds || []);
    const allowedStatuses = (activeRule.statuses && activeRule.statuses.length > 0
      ? activeRule.statuses
      : ['Aktif']
    ).map((s) => s.toLowerCase());
    const provSet = new Set(activeRule.provinsiList || []);

    const expectedDai = daiUsers.filter((u) => {
      if (excludedSet.has(u.id)) return false;
      if (extraSet.has(u.id)) return true;
      if (activeRule.gender !== 'ALL' && u.gender !== activeRule.gender) return false;
      const st = String(u.statusKeaktifan || 'Aktif').trim().toLowerCase();
      if (!allowedStatuses.some((s) => st === s || (s === 'aktif' && !u.statusKeaktifan))) return false;
      if (activeRule.kelompokIds && activeRule.kelompokIds.length > 0 && !allowedKelompokMemberIds.has(u.id)) {
        return false;
      }
      if (provSet.size > 0 && !provSet.has(u.provinsiPenempatan || '')) return false;
      return true;
    });

    const participants = activeLiveGroup?.participants || [];
    const participantKeySet = new Set<string>();
    participants.forEach((p) => {
      const rawPhone = p.phone || (p.jid && !p.jid.includes('@lid') ? p.jid.split('@')[0] : '');
      toMatchKeys(rawPhone).forEach((k) => participantKeySet.add(k));
    });

    const expectedKeySet = new Set<string>();
    const joinedDai: UserAccount[] = [];
    const missingDai: UserAccount[] = [];
    expectedDai.forEach((u) => {
      const keys = toMatchKeys(u.whatsapp || '');
      keys.forEach((k) => expectedKeySet.add(k));
      const isJoined = keys.some((k) => participantKeySet.has(k));
      if (isJoined) {
        joinedDai.push(u);
      } else {
        missingDai.push(u);
      }
    });

    const whitelistKeySet = new Set<string>();
    specialContacts.forEach((sc) => {
      toMatchKeys(sc.wa || '').forEach((k) => whitelistKeySet.add(k));
    });

    // Anggota di Luar Kelompok = peserta yang nomornya belum terdaftar pada aturan kelompok & belum masuk whitelist
    const intruders = participants.filter((p) => {
      const rawPhone = p.phone || (p.jid && !p.jid.includes('@lid') ? p.jid.split('@')[0] : '');
      const keys = toMatchKeys(rawPhone);
      if (keys.length === 0) return false;
      if (keys.some((k) => expectedKeySet.has(k))) return false;
      if (keys.some((k) => whitelistKeySet.has(k))) return false;
      return true;
    });

    return { expectedDai, joinedDai, missingDai, intruders };
  }, [activeRule, activeLiveGroup, daiUsers, kelompokList, specialContacts]);

  const handleOpenRuleEditor = (g: WaLiveGroupItem, existing?: WaGroupAuditRule) => {
    if (existing) {
      setEditingRule({ ...existing, provinsiList: existing.provinsiList || [] });
    } else {
      setEditingRule({
        groupJid: g.jid,
        groupName: g.name,
        kategori: 'Grup Koordinasi Dai',
        statuses: ['Aktif'],
        gender: 'ALL',
        kelompokIds: [],
        provinsiList: [],
        extraUserIds: [],
        excludedUserIds: [],
        specialContactIds: [],
        catatan: '',
      });
    }
  };

  const handleSaveRuleSubmit = async () => {
    if (!editingRule) return;
    setSavingRule(true);
    try {
      await onSaveRule(editingRule);
      setEditingRule(null);
      setSubView('controlled');
    } finally {
      setSavingRule(false);
    }
  };

  const handleBatchAddMissing = async () => {
    if (!activeRule) return;
    const targets = auditResult.missingDai
      .filter((u) => {
        const ph = normalizeWhatsApp(u.whatsapp || '');
        return ph && (selectedMissingPhones.length === 0 || selectedMissingPhones.includes(ph));
      })
      .map((u) => ({ phone: normalizeWhatsApp(u.whatsapp || ''), name: u.namaLengkap }));

    if (targets.length === 0) {
      onToast('Tidak ada Dai dengan nomor WA valid yang dipilih.');
      return;
    }
    setSubmittingBatch(true);
    try {
      const res = await apiService.waAddParticipantsBatch({
        groupJid: activeRule.groupJid,
        groupName: activeRule.groupName,
        sessionId: activeSessionId,
        participants: targets,
        batchSize,
        batchDelaySec,
        ...actor,
      });
      if (res.ok) {
        onToast(`Antrean tambah ${targets.length} Dai ke grup "${activeRule.groupName}" dimulai di WAGate.`);
        setSelectedMissingPhones([]);
        await refreshJobs();
      } else {
        onToast(res.error || 'Gagal menjadwalkan tambah peserta grup.');
      }
    } finally {
      setSubmittingBatch(false);
    }
  };

  const handleKickIntruder = async (phoneOrJid: string, label: string) => {
    if (!activeRule) return;
    if (onGroupParticipantAction) {
      onGroupParticipantAction({
        groupJid: activeRule.groupJid,
        target: phoneOrJid,
        action: 'remove',
        label,
      });
      return;
    }
    setKickingPhones((prev) => {
      const next = new Set(prev);
      next.add(phoneOrJid);
      return next;
    });
    try {
      const res = await apiService.waGroupParticipantsAction({
        groupJid: activeRule.groupJid,
        participantAction: 'remove',
        participants: [phoneOrJid],
        sessionId: activeSessionId,
        ...actor,
      });
      if (res.ok) {
        onToast(`${label} berhasil dikeluarkan dari grup.`);
        await onLoadGroupDetail(activeRule.groupJid);
      } else {
        onToast(res.error || 'Gagal mengeluarkan peserta dari grup (pastikan nomor WA SAPADAI adalah Admin grup).');
      }
    } finally {
      setKickingPhones((prev) => {
        const next = new Set(prev);
        next.delete(phoneOrJid);
        return next;
      });
    }
  };

  const handleWhitelistIntruder = async (phone: string, displayName: string) => {
    await onSaveSpecialContact({
      nama: displayName || `Kontak ${phone}`,
      wa: normalizeWhatsApp(phone),
      jabatan: 'Whitelist Grup WA',
      catatan: `Ditambahkan dari audit grup ${activeRule?.groupName || ''}`,
    });
    onToast(`${displayName || phone} ditambahkan ke daftar Orang Khusus (Whitelist Grup WA).`);
  };

  const handleFetchInviteLink = async (groupJid: string, revoke = false) => {
    const res = revoke
      ? await apiService.waRevokeGroupInvite(groupJid, { ...actor, sessionId: activeSessionId })
      : await apiService.waGetGroupInviteLink(groupJid, { ...actor, sessionId: activeSessionId });
    if (res.ok && res.inviteLink) {
      setInviteLinks((prev) => ({ ...prev, [groupJid]: res.inviteLink! }));
      void navigator.clipboard.writeText(res.inviteLink);
      onToast(revoke ? 'Link undangan direset & disalin.' : 'Link undangan grup disalin ke clipboard.');
    } else {
      onToast(res.error || 'Gagal mengambil link undangan grup.');
    }
  };

  const handleToggleGroupLock = async (groupJid: string) => {
    const nextLocked = !groupAnnounceMap[groupJid];
    setTogglingLock(true);
    try {
      const res = await apiService.waUpdateGroupSettings({
        groupJid,
        sessionId: activeSessionId,
        announce: nextLocked,
        ...actor,
      });
      if (res.ok) {
        setGroupAnnounceMap((prev) => ({ ...prev, [groupJid]: nextLocked }));
        onToast(nextLocked ? 'Grup dikunci (hanya Admin yang dapat mengirim pesan).' : 'Grup dibuka (semua anggota dapat mengirim pesan).');
      } else {
        onToast(res.error || 'Gagal mengubah kunci grup.');
      }
    } finally {
      setTogglingLock(false);
    }
  };

  const handleCreateGroup = async () => {
    if (!newGroupName.trim()) {
      onToast('Nama grup baru wajib diisi.');
      return;
    }
    const kelObj = kelompokList.find((k) => k.id === newGroupKelompokId);
    const participants = kelObj
      ? daiUsers
          .filter((u) => (kelObj.memberIds || []).includes(u.id))
          .map((u) => normalizeWhatsApp(u.whatsapp || ''))
          .filter(Boolean)
      : [];

    setCreatingGroup(true);
    try {
      const res = await apiService.waCreateGroup({
        name: newGroupName.trim(),
        description: newGroupDesc.trim(),
        participants,
        sessionId: activeSessionId,
        ...actor,
      });
      if (res.ok && res.group) {
        onToast(`Grup "${res.group.name}" berhasil dibuat.`);
        if (kelObj) {
          await onSaveRule({
            groupJid: res.group.jid,
            groupName: res.group.name,
            kategori: 'Grup Kelompok Dai',
            statuses: ['Aktif'],
            gender: 'ALL',
            kelompokIds: [kelObj.id],
            provinsiList: [],
            extraUserIds: [],
            excludedUserIds: [],
            specialContactIds: [],
          });
        }
        setCreateGroupOpen(false);
        setNewGroupName('');
        setNewGroupDesc('');
        setNewGroupKelompokId('');
        await onRefreshGroups();
      } else {
        onToast(res.error || 'Gagal membuat grup WA baru.');
      }
    } finally {
      setCreatingGroup(false);
    }
  };

  const handleAddSpecialContact = async () => {
    if (!scName.trim() || !scWa.trim()) {
      onToast('Nama dan nomor WA wajib diisi.');
      return;
    }
    setSavingSc(true);
    try {
      const chk = await validateWaNumberActive(scWa.trim());
      if (!chk.okToProceed) {
        onToast(`Nomor WA tidak valid / tidak aktif: ${chk.message}`);
        return;
      }
      await onSaveSpecialContact({
        nama: scName.trim(),
        wa: normalizeWhatsApp(scWa.trim()),
        jabatan: scJabatan.trim() || 'Pengurus / Tamu',
      });
      setScName('');
      setScWa('');
      setScJabatan('');
    } finally {
      setSavingSc(false);
    }
  };

  const filteredAllGroups = useMemo(() => {
    const q = groupSearch.trim().toLowerCase();
    return groups.filter((g) => !q || g.name.toLowerCase().includes(q) || g.jid.toLowerCase().includes(q));
  }, [groups, groupSearch]);

  return (
    <div className="space-y-4">
      {/* Top Bar */}
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubView('controlled')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              subView === 'controlled' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            Grup Terkontrol ({auditRules.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setSubView('select_groups');
              if (groups.length === 0) void onRefreshGroups();
            }}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              subView === 'select_groups' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
            }`}
          >
            <Users className="w-3.5 h-3.5" />
            Pilih Grup dari WA ({groups.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('whitelist')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              subView === 'whitelist' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
            }`}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            Orang Khusus / Whitelist ({specialContacts.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefreshGroups()}
            disabled={loadingGroups}
            className="btn-secondary text-xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loadingGroups ? 'animate-spin' : ''}`} />
            Muat Grup WA
          </button>
          <button
            type="button"
            onClick={() => setCreateGroupOpen(true)}
            className="btn-primary text-xs"
            style={{ backgroundColor: '#00a884', color: '#ffffff' }}
          >
            <Plus className="w-3.5 h-3.5" />
            Buat Grup Baru
          </button>
        </div>
      </div>

      {/* VIEW 1: GRUP TERKONTROL + AUDIT */}
      {subView === 'controlled' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Controlled Group Sidebar */}
          <div className="lg:col-span-4 space-y-2.5">
            {auditRules.length === 0 ? (
              <div className="surface-card p-6 text-center space-y-2.5">
                <Users className="w-9 h-9 mx-auto opacity-40" style={{ color: 'var(--text-muted)' }} />
                <div className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  Belum Ada Grup Terkontrol
                </div>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Pilih grup WA tertentu yang ingin dikontrol dan diaudit anggotanya agar grup pribadi tidak ikut tercampur.
                </p>
                <button
                  type="button"
                  onClick={() => {
                    setSubView('select_groups');
                    void onRefreshGroups();
                  }}
                  className="btn-primary text-xs mx-auto"
                  style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                >
                  Pilih Grup WA Sekarang
                </button>
              </div>
            ) : (
              auditRules.map((rule) => {
                const isSelected = activeRule?.id === rule.id;
                const live = groupDetailsMap[rule.groupJid] || groups.find((g) => g.jid === rule.groupJid);
                const kelNames = kelompokList
                  .filter((k) => rule.kelompokIds?.includes(k.id))
                  .map((k) => k.namaKelompok);
                return (
                  <div
                    key={rule.id}
                    onClick={() => {
                      setSelectedRuleId(rule.id);
                      setSelectedMissingPhones([]);
                    }}
                    className="surface-card p-3.5 cursor-pointer transition-all"
                    style={{
                      borderColor: isSelected ? '#00a884' : undefined,
                      borderWidth: isSelected ? '1.5px' : undefined,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs sm:text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                          {rule.groupName}
                        </div>
                        <div className="text-[11px] mt-0.5 flex flex-wrap gap-1" style={{ color: 'var(--text-muted)' }}>
                          <span>{rule.gender === 'L' ? 'Dai' : rule.gender === 'P' ? 'Daiyah' : 'Dai & Daiyah'}</span>
                          <span>·</span>
                          <span>{(rule.statuses || ['Aktif']).join(', ')}</span>
                        </div>
                      </div>
                      <span className="text-[11px] font-bold px-2 py-0.5 rounded-md surface-muted shrink-0">
                        {live?.participants && live.participants.length > 0
                          ? live.participants.length
                          : live?.participantCount || 0}{' '}
                        anggota
                      </span>
                    </div>
                    {kelNames.length > 0 && (
                      <div className="mt-2 flex flex-wrap gap-1">
                        {kelNames.map((kn) => (
                          <span
                            key={kn}
                            className="text-[10px] font-semibold px-1.5 py-0.5 rounded bg-[#00a884]/12 text-[#008069] dark:text-[#25d366]"
                          >
                            {kn}
                          </span>
                        ))}
                      </div>
                    )}
                    {rule.provinsiList && rule.provinsiList.length > 0 && (
                      <div className="mt-1 text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        Provinsi: {rule.provinsiList.join(', ')}
                      </div>
                    )}
                  </div>
                );
              })
            )}
          </div>

          {/* Selected Controlled Group Audit & Controls */}
          <div className="lg:col-span-8 space-y-4">
            {activeRule && (
              <>
                <div className="surface-card p-4 space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h4 className="font-bold text-sm sm:text-base" style={{ color: 'var(--text-primary)' }}>
                        {activeRule.groupName}
                      </h4>
                      <div className="text-[11px] font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {activeRule.groupJid}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => void handleLoadLiveParticipants(activeRule.groupJid)}
                        disabled={loadingDetailJid === activeRule.groupJid}
                        className="btn-primary text-xs py-1.5 px-3"
                        style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                      >
                        {loadingDetailJid === activeRule.groupJid ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <RefreshCw className="w-3.5 h-3.5" />
                        )}
                        Tarik Anggota Live
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          handleOpenRuleEditor(
                            activeLiveGroup || {
                              jid: activeRule.groupJid,
                              name: activeRule.groupName,
                              topic: '',
                              ownerJid: '',
                              inviteLink: '',
                              participantCount: 0,
                              participants: [],
                            },
                            activeRule
                          )
                        }
                        className="btn-secondary text-xs py-1.5 px-2.5"
                      >
                        <Settings2 className="w-3.5 h-3.5" />
                        Atur Kelompok
                      </button>
                      <button
                        type="button"
                        disabled={togglingLock}
                        onClick={() => void handleToggleGroupLock(activeRule.groupJid)}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                        title="Kunci / Buka obrolan grup"
                      >
                        {groupAnnounceMap[activeRule.groupJid] ? (
                          <>
                            <Unlock className="w-3.5 h-3.5 text-emerald-600" />
                            Buka Chat
                          </>
                        ) : (
                          <>
                            <Lock className="w-3.5 h-3.5 text-amber-600" />
                            Kunci Chat
                          </>
                        )}
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleFetchInviteLink(activeRule.groupJid, false)}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                        title="Salin Link Undangan Grup"
                      >
                        <Link2 className="w-3.5 h-3.5" />
                        Link
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleFetchInviteLink(activeRule.groupJid, true)}
                        className="btn-secondary text-xs py-1.5 px-2.5"
                        title="Reset Link Undangan Grup"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void onDeleteRule(activeRule.id)}
                        className="btn-secondary text-xs py-1.5 px-2 text-rose-600"
                        title="Berhenti kontrol grup ini"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {inviteLinks[activeRule.groupJid] && (
                    <div className="surface-muted px-3 py-2 flex items-center justify-between gap-2 text-xs">
                      <span className="font-mono truncate">{inviteLinks[activeRule.groupJid]}</span>
                      <button
                        type="button"
                        onClick={() => {
                          void navigator.clipboard.writeText(inviteLinks[activeRule.groupJid]);
                          onToast('Link disalin.');
                        }}
                        className="btn-secondary text-[11px] py-1 px-2 shrink-0"
                      >
                        <Copy className="w-3 h-3" />
                        Salin
                      </button>
                    </div>
                  )}

                  {loadingDetailJid === activeRule.groupJid ? (
                    <div
                      className="rounded-xl border p-3 text-xs flex items-center gap-2"
                      style={{
                        backgroundColor: 'var(--semantic-info-bg)',
                        borderColor: 'var(--semantic-info-border)',
                        color: 'var(--semantic-info-text)',
                      }}
                    >
                      <Loader2 className="w-4 h-4 shrink-0 animate-spin" />
                      <span>
                        Sedang menyinkronkan daftar anggota grup live dari WhatsApp...
                      </span>
                    </div>
                  ) : (
                    (!activeLiveGroup || activeLiveGroup.participants.length === 0) && (
                      <div
                        className="rounded-xl border p-3 text-xs flex items-center gap-2"
                        style={{
                          backgroundColor: 'var(--semantic-info-bg)',
                          borderColor: 'var(--semantic-info-border)',
                          color: 'var(--semantic-info-text)',
                        }}
                      >
                        <AlertTriangle className="w-4 h-4 shrink-0" />
                        <span>
                          Daftar anggota live belum tersedia. Klik <strong>Tarik Anggota Live</strong> di atas untuk menyinkronkan peserta grup terbaru &amp; memverifikasi keanggotaan kelompok.
                        </span>
                      </div>
                    )
                  )}

                  {/* Audit KPI Cards */}
                  <div className="grid grid-cols-3 gap-2.5">
                    <button
                      type="button"
                      onClick={() => setAuditInnerTab('joined')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        auditInnerTab === 'joined' ? 'ring-2 ring-emerald-500' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--semantic-success-bg)',
                        borderColor: 'var(--semantic-success-border)',
                      }}
                    >
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--semantic-success-text)' }}>
                        Sudah Bergabung
                      </div>
                      <div className="text-xl font-bold mt-0.5" style={{ color: 'var(--semantic-success-text)' }}>
                        {auditResult.joinedDai.length}
                      </div>
                      <div className="text-[10px] opacity-80" style={{ color: 'var(--semantic-success-text)' }}>
                        dari {auditResult.expectedDai.length} wajib
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAuditInnerTab('missing')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        auditInnerTab === 'missing' ? 'ring-2 ring-amber-500' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--semantic-warning-bg)',
                        borderColor: 'var(--semantic-warning-border)',
                      }}
                    >
                      <div className="text-[11px] font-semibold" style={{ color: 'var(--semantic-warning-text)' }}>
                        Belum Bergabung
                      </div>
                      <div className="text-xl font-bold mt-0.5" style={{ color: 'var(--semantic-warning-text)' }}>
                        {auditResult.missingDai.length}
                      </div>
                      <div className="text-[10px] opacity-80" style={{ color: 'var(--semantic-warning-text)' }}>
                        Siap ditambah batch
                      </div>
                    </button>

                    <button
                      type="button"
                      onClick={() => setAuditInnerTab('intruders')}
                      className={`p-3 rounded-xl border text-left transition-all ${
                        auditInnerTab === 'intruders' ? 'ring-2 ring-rose-500' : ''
                      }`}
                      style={{
                        backgroundColor: 'var(--semantic-error-bg)',
                        borderColor: 'var(--semantic-error-border)',
                      }}
                    >
                      <div className="text-[11px] font-semibold flex items-center gap-1" style={{ color: 'var(--semantic-error-text)' }}>
                        <ShieldAlert className="w-3.5 h-3.5" />
                        Anggota di Luar Kelompok
                      </div>
                      <div className="text-xl font-bold mt-0.5" style={{ color: 'var(--semantic-error-text)' }}>
                        {auditResult.intruders.length}
                      </div>
                      <div className="text-[10px] opacity-80" style={{ color: 'var(--semantic-error-text)' }}>
                        Belum terdaftar di aturan grup
                      </div>
                    </button>
                  </div>
                </div>

                {/* AUDIT LIST PANEL */}
                <div className="surface-card p-4 space-y-3">
                  {auditInnerTab === 'missing' && (
                    <>
                      <div className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          Dai Belum Bergabung ({auditResult.missingDai.length})
                        </div>
                        <div className="flex flex-wrap items-center gap-2 text-xs">
                          <label className="flex items-center gap-1">
                            <span style={{ color: 'var(--text-muted)' }}>Batch:</span>
                            <input
                              type="number"
                              min={1}
                              max={20}
                              value={batchSize}
                              onChange={(e) => setBatchSize(Math.max(1, Number(e.target.value) || 5))}
                              className="input-field w-14 py-1 px-2 text-xs"
                            />
                          </label>
                          <label className="flex items-center gap-1">
                            <span style={{ color: 'var(--text-muted)' }}>Jeda (dtk):</span>
                            <input
                              type="number"
                              min={5}
                              max={120}
                              value={batchDelaySec}
                              onChange={(e) => setBatchDelaySec(Math.max(5, Number(e.target.value) || 25))}
                              className="input-field w-16 py-1 px-2 text-xs"
                            />
                          </label>
                          <button
                            type="button"
                            disabled={submittingBatch || auditResult.missingDai.length === 0}
                            onClick={() => void handleBatchAddMissing()}
                            className="btn-primary text-xs py-1.5"
                            style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                          >
                            {submittingBatch ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <UserPlus className="w-3.5 h-3.5" />}
                            Tambah {selectedMissingPhones.length > 0 ? selectedMissingPhones.length : auditResult.missingDai.length} ke Grup
                          </button>
                        </div>
                      </div>

                      <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {auditResult.missingDai.length === 0 ? (
                          <div className="py-6 text-center text-xs text-emerald-600 font-semibold">
                            Alhamdulillah, seluruh Dai sesuai aturan sudah bergabung di grup ini.
                          </div>
                        ) : (
                          auditResult.missingDai.map((u) => {
                            const ph = normalizeWhatsApp(u.whatsapp || '');
                            const checked = selectedMissingPhones.includes(ph);
                            return (
                              <label key={u.id} className="flex items-center justify-between gap-2 py-2 text-xs cursor-pointer">
                                <div className="flex items-center gap-2.5 min-w-0">
                                  <input
                                    type="checkbox"
                                    disabled={!ph}
                                    checked={checked}
                                    onChange={(e) => {
                                      setSelectedMissingPhones((prev) =>
                                        e.target.checked ? [...prev, ph] : prev.filter((x) => x !== ph)
                                      );
                                    }}
                                    className="accent-[#00a884]"
                                  />
                                  <div className="min-w-0">
                                    <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                      {u.namaLengkap}
                                    </div>
                                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                      {u.id} · {u.provinsiPenempatan || '—'}
                                    </div>
                                  </div>
                                </div>
                                <span className="font-mono text-[11px] shrink-0" style={{ color: ph ? 'var(--text-secondary)' : 'var(--status-danger)' }}>
                                  {ph || 'Belum ada nomor WA'}
                                </span>
                              </label>
                            );
                          })
                        )}
                      </div>
                    </>
                  )}

                  {auditInnerTab === 'intruders' && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        Anggota di Luar Kelompok ({auditResult.intruders.length})
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {auditResult.intruders.length === 0 ? (
                          <div className="py-6 text-center text-xs text-emerald-600 font-semibold">
                            Alhamdulillah, seluruh anggota di grup ini sudah sesuai dengan daftar kelompok / whitelist.
                          </div>
                        ) : (
                          auditResult.intruders.map((p) => {
                            const ph = normalizeWhatsApp(p.phone || p.jid.split('@')[0]);
                            const busy = kickingPhones.has(p.jid) || kickingPhones.has(ph);
                            return (
                              <div key={p.jid} className="flex flex-wrap items-center justify-between gap-2 py-2 text-xs">
                                <div className="min-w-0">
                                  <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                    {p.displayName || ph}
                                  </div>
                                  <div className="text-[11px] font-mono" style={{ color: 'var(--text-muted)' }}>
                                    +{ph} · {p.role}
                                  </div>
                                </div>
                                <div className="flex items-center gap-1.5">
                                  <button
                                    type="button"
                                    onClick={() => void handleWhitelistIntruder(ph, p.displayName)}
                                    className="btn-secondary text-[11px] py-1 px-2"
                                  >
                                    <CheckCircle2 className="w-3 h-3 text-emerald-600" />
                                    Whitelist
                                  </button>
                                  {!p.isSuperAdmin && (
                                    <button
                                      type="button"
                                      disabled={busy}
                                      onClick={() => void handleKickIntruder(p.jid || ph, p.displayName || ph)}
                                      className="btn-secondary text-[11px] py-1 px-2 text-rose-600"
                                    >
                                      {busy ? <Loader2 className="w-3 h-3 animate-spin" /> : <UserMinus className="w-3 h-3" />}
                                      Keluarkan
                                    </button>
                                  )}
                                </div>
                              </div>
                            );
                          })
                        )}
                      </div>
                    </div>
                  )}

                  {auditInnerTab === 'joined' && (
                    <div className="space-y-2">
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        Dai Sudah Bergabung ({auditResult.joinedDai.length})
                      </div>
                      <div className="max-h-80 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {auditResult.joinedDai.map((u) => (
                          <div key={u.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                            <div>
                              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {u.namaLengkap}
                              </div>
                              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {u.id} · {u.provinsiPenempatan || '—'}
                              </div>
                            </div>
                            <span className="font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
                              {normalizeWhatsApp(u.whatsapp || '')}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>

                {/* LIVE PARTICIPANT JOBS MONITOR */}
                {participantJobs.length > 0 && (
                  <div className="surface-card p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        Antrean Tambah Peserta di WAGate ({participantJobs.length})
                      </div>
                      <button type="button" onClick={() => void refreshJobs()} disabled={loadingJobs} className="btn-secondary text-[11px] py-1 px-2">
                        <RefreshCw className={`w-3 h-3 ${loadingJobs ? 'animate-spin' : ''}`} />
                        Refresh
                      </button>
                    </div>
                    <div className="space-y-2">
                      {participantJobs.slice(0, 5).map((j) => (
                        <div key={j.id} className="surface-muted p-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <div className="font-semibold">{j.groupName || j.groupJid}</div>
                            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                              Status: <strong>{j.status}</strong> · Progres {j.processed}/{j.total} (Sukses {j.successCount}, Gagal {j.failedCount})
                            </div>
                          </div>
                          {(j.status === 'RUNNING' || j.status === 'PAUSED') && (
                            <div className="flex gap-1">
                              <button
                                type="button"
                                onClick={() =>
                                  void apiService
                                    .waParticipantJobAction({
                                      id: j.id,
                                      jobAction: j.status === 'RUNNING' ? 'pause' : 'resume',
                                      ...actor,
                                    })
                                    .then(() => refreshJobs())
                                }
                                className="btn-secondary text-[11px] py-1 px-2"
                              >
                                {j.status === 'RUNNING' ? 'Jeda' : 'Lanjut'}
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  void apiService
                                    .waParticipantJobAction({ id: j.id, jobAction: 'cancel', ...actor })
                                    .then(() => refreshJobs())
                                }
                                className="btn-secondary text-[11px] py-1 px-2 text-rose-600"
                              >
                                Batal
                              </button>
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </>
            )}
          </div>
        </div>
      )}

      {/* VIEW 2: PILIH GRUP DARI SEMUA GRUP WA */}
      {subView === 'select_groups' && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                Pilih Grup WA yang Ingin Dikontrol
              </h4>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Hanya grup yang Anda pilih yang akan masuk ke daftar Grup Terkontrol &amp; Audit Keanggotaan Grup.
              </p>
            </div>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
              <input
                type="text"
                value={groupSearch}
                onChange={(e) => setGroupSearch(e.target.value)}
                placeholder="Cari nama grup WA..."
                className="input-field pl-8 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3 max-h-[540px] overflow-y-auto">
            {filteredAllGroups.length === 0 ? (
              <div className="md:col-span-2 xl:col-span-3 py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {loadingGroups
                  ? 'Mengambil daftar grup dari WAGate...'
                  : 'Belum ada grup WA dimuat. Klik "Muat Grup WA" di kanan atas.'}
              </div>
            ) : (
              filteredAllGroups.map((g) => {
                const existingRule = rulesByJid.get(g.jid);
                return (
                  <div
                    key={g.jid}
                    className="surface-muted p-3.5 rounded-xl flex flex-col justify-between gap-2.5"
                    style={{
                      borderColor: existingRule ? '#00a884' : undefined,
                      borderWidth: existingRule ? '1.5px' : undefined,
                    }}
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="font-bold text-xs line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                          {g.name}
                        </div>
                        {existingRule && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00a884] text-white shrink-0">
                            Terkontrol
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                        {g.participantCount || g.participants.length} peserta
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleOpenRuleEditor(g, existingRule)}
                        className="btn-primary text-[11px] py-1.5 flex-1"
                        style={{ backgroundColor: existingRule ? undefined : '#00a884', color: '#ffffff' }}
                      >
                        {existingRule ? 'Ubah Aturan' : '+ Kontrol Grup Ini'}
                      </button>
                      {existingRule && (
                        <button
                          type="button"
                          onClick={() => void onDeleteRule(existingRule.id)}
                          className="btn-secondary text-[11px] py-1.5 px-2 text-rose-600"
                          title="Hapus dari grup terkontrol"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* VIEW 3: ORANG KHUSUS / WHITELIST */}
      {subView === 'whitelist' && (
        <div className="surface-card p-4 space-y-4">
          <div>
            <h4 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
              Daftar Orang Khusus (Whitelist Non-Dai)
            </h4>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Nomor pengurus, pimpinan, atau tamu yang diperbolehkan berada di grup WA agar tidak ditandai sebagai anggota di luar kelompok.
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5 items-start">
            <input
              type="text"
              value={scName}
              onChange={(e) => setScName(e.target.value)}
              placeholder="Nama lengkap"
              className="input-field text-xs"
            />
            <div>
              <input
                type="tel"
                value={scWa}
                onChange={(e) => setScWa(e.target.value)}
                placeholder="Nomor WA (0812... / 62812...)"
                className="input-field text-xs font-mono"
              />
              <WaNumberValidatorInline phone={scWa} compact />
            </div>
            <input
              type="text"
              value={scJabatan}
              onChange={(e) => setScJabatan(e.target.value)}
              placeholder="Jabatan / Keterangan"
              className="input-field text-xs"
            />
            <button
              type="button"
              disabled={savingSc}
              onClick={() => void handleAddSpecialContact()}
              className="btn-primary text-xs h-[38px]"
              style={{ backgroundColor: '#00a884', color: '#ffffff' }}
            >
              {savingSc ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Plus className="w-3.5 h-3.5" />}
              Tambah Whitelist
            </button>
          </div>

          <div className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {specialContacts.map((sc) => (
              <div key={sc.id} className="flex items-center justify-between gap-2 py-2.5 text-xs">
                <div>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {sc.nama}
                  </div>
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    +{sc.wa} · {sc.jabatan || 'Orang Khusus'}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => void onDeleteSpecialContact(sc.id)}
                  className="btn-secondary text-[11px] py-1 px-2 text-rose-600"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* MODAL: ATUR ATURAN GRUP TERKONTROL */}
      <ModalOverlayPortal open={Boolean(editingRule)} onClose={() => setEditingRule(null)} ariaLabel="Aturan Kontrol Grup WA">
        {editingRule && (
          <div className="surface-card w-full max-w-lg p-4 max-h-[92dvh] overflow-y-auto space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h4 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                  Aturan Kontrol Grup WA
                </h4>
                <div className="text-xs font-semibold text-[#00a884]">{editingRule.groupName}</div>
              </div>
              <button type="button" onClick={() => setEditingRule(null)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Kategori Anggota</label>
                <div className="grid grid-cols-3 gap-2">
                  {[
                    { id: 'ALL' as const, label: 'Semua' },
                    { id: 'L' as const, label: 'Dai (Ikhwan)' },
                    { id: 'P' as const, label: 'Daiyah (Akhwat)' },
                  ].map((g) => (
                    <button
                      key={g.id}
                      type="button"
                      onClick={() => setEditingRule({ ...editingRule, gender: g.id })}
                      className={`py-1.5 rounded-lg border font-bold ${
                        editingRule.gender === g.id ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                      }`}
                    >
                      {g.label}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">Status Keaktifan Dai</label>
                <div className="flex flex-wrap gap-2">
                  {STATUS_OPTIONS.map((st) => {
                    const checked = (editingRule.statuses || []).includes(st);
                    return (
                      <label key={st} className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#00a884]"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked
                              ? [...(editingRule.statuses || []), st]
                              : (editingRule.statuses || []).filter((x) => x !== st);
                            setEditingRule({ ...editingRule, statuses: next.length ? next : ['Aktif'] });
                          }}
                        />
                        <span>{st}</span>
                      </label>
                    );
                  })}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Pembagian Kelompok Dai (kosongkan = semua kelompok)
                </label>
                <div className="max-h-36 overflow-y-auto border rounded-xl p-2 space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  {kelompokList.length === 0 ? (
                    <div className="text-[11px] opacity-60 p-1">Belum ada data kelompok.</div>
                  ) : (
                    kelompokList.map((k) => {
                      const checked = (editingRule.kelompokIds || []).includes(k.id);
                      return (
                        <label key={k.id} className="flex items-center gap-2 py-0.5 cursor-pointer">
                          <input
                            type="checkbox"
                            className="accent-[#00a884]"
                            checked={checked}
                            onChange={(e) => {
                              const next = e.target.checked
                                ? [...(editingRule.kelompokIds || []), k.id]
                                : (editingRule.kelompokIds || []).filter((x) => x !== k.id);
                              setEditingRule({ ...editingRule, kelompokIds: next });
                            }}
                          />
                          <span className="font-medium">{k.namaKelompok}</span>
                          <span className="text-[10px] opacity-60">({k.memberIds?.length || 0} Dai)</span>
                        </label>
                      );
                    })
                  )}
                </div>
              </div>

              <div>
                <label className="block font-bold mb-1">
                  Filter Provinsi (kosongkan = semua provinsi, urut kode wilayah)
                </label>
                <div className="max-h-36 overflow-y-auto border rounded-xl p-2 grid grid-cols-1 sm:grid-cols-2 gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
                  {provinsiOptions.map((prov) => {
                    const checked = (editingRule.provinsiList || []).includes(prov);
                    return (
                      <label key={prov} className="flex items-center gap-1.5 py-0.5 cursor-pointer">
                        <input
                          type="checkbox"
                          className="accent-[#00a884]"
                          checked={checked}
                          onChange={(e) => {
                            const cur = editingRule.provinsiList || [];
                            const next = e.target.checked ? [...cur, prov] : cur.filter((x) => x !== prov);
                            setEditingRule({ ...editingRule, provinsiList: next });
                          }}
                        />
                        <span className="truncate">{prov}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button type="button" onClick={() => setEditingRule(null)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={savingRule}
                onClick={() => void handleSaveRuleSubmit()}
                className="btn-primary text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {savingRule && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan Aturan Grup
              </button>
            </div>
          </div>
        )}
      </ModalOverlayPortal>

      {/* MODAL: BUAT GRUP BARU */}
      <ModalOverlayPortal open={createGroupOpen} onClose={() => setCreateGroupOpen(false)} ariaLabel="Buat Grup WhatsApp Baru">
          <div className="surface-card w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-bold text-sm">Buat Grup WhatsApp Baru</h4>
              <button type="button" onClick={() => setCreateGroupOpen(false)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold mb-1">Nama Grup *</label>
                <input
                  type="text"
                  value={newGroupName}
                  onChange={(e) => setNewGroupName(e.target.value)}
                  placeholder="Contoh: Koordinasi Dai Kelompok 1"
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Deskripsi Grup (Opsional)</label>
                <textarea
                  rows={2}
                  value={newGroupDesc}
                  onChange={(e) => setNewGroupDesc(e.target.value)}
                  placeholder="Deskripsi singkat tujuan grup..."
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block font-bold mb-1">Isi Anggota Otomatis dari Kelompok (Opsional)</label>
                <select
                  value={newGroupKelompokId}
                  onChange={(e) => setNewGroupKelompokId(e.target.value)}
                  className="input-field text-xs"
                >
                  <option value="">-- Buat grup kosong dulu --</option>
                  {kelompokList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.namaKelompok} ({k.memberIds?.length || 0} Dai)
                    </option>
                  ))}
                </select>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setCreateGroupOpen(false)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={creatingGroup || !newGroupName.trim()}
                onClick={() => void handleCreateGroup()}
                className="btn-primary text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {creatingGroup && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Buat Grup WA
              </button>
            </div>
          </div>
      </ModalOverlayPortal>
    </div>
  );
};
