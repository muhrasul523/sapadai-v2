import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  CheckCircle2,
  Copy,
  Download,
  Edit3,
  Loader2,
  Plus,
  RefreshCw,
  Search,
  Send,
  ShieldCheck,
  Trash2,
  UserCheck,
  UserPlus,
  UserX,
  UsersRound,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { apiService } from '../../services/apiService';
import type {
  KelompokDai,
  UserAccount,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaSpecialContact,
} from '../../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../../utils/formatters';
import { getCanonicalDaiName } from '../../utils/kinerjaHelpers';
import { computeGroupAudit, type WaExpectedTarget } from './waAuditHelpers';
import type { BatchMemberCandidate, GroupBatchJobState } from './WaGroupsTab';
import type { BroadcastRecipientItem } from './WaConnectChatTabs';

interface WaAuditMatrixTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  groupDetailsMap: Record<string, WaLiveGroupItem>;
  auditRules: WaGroupAuditRule[];
  specialContacts: WaSpecialContact[];
  loadingConfig: boolean;
  batchJob: GroupBatchJobState;
  ruleEditorSeedGroup: WaLiveGroupItem | null;
  onClearRuleEditorSeed: () => void;
  onAuditConfigUpdated: (rules: WaGroupAuditRule[], specials: WaSpecialContact[]) => void;
  onRefreshAuditConfig: () => Promise<void>;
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
  onStartInviteBroadcast: (params: {
    recipients: BroadcastRecipientItem[];
    messageTemplate: string;
    batchSize: number;
    minDelaySec: number;
    maxDelaySec: number;
    batchPauseSec: number;
    simulateTyping: boolean;
    targetSummary: string;
    linkGrup: string;
    namaGrup: string;
  }) => void;
  onGroupParticipantAction?: (params: {
    groupJid: string;
    target: string;
    action: 'remove' | 'promote' | 'demote';
    label?: string;
  }) => void;
  onToast: (msg: string) => void;
}

const DEFAULT_RULE_FORM: Omit<WaGroupAuditRule, 'id'> & { id?: string } = {
  id: '',
  groupJid: '',
  groupName: '',
  kategori: 'Koordinasi Utama',
  statuses: ['Aktif'],
  gender: 'ALL',
  kelompokIds: [],
  extraUserIds: [],
  excludedUserIds: [],
  specialContactIds: [],
  catatan: '',
};

export const WaAuditMatrixTab: React.FC<WaAuditMatrixTabProps> = ({
  actor,
  users,
  kelompokList,
  groups,
  groupDetailsMap,
  auditRules,
  specialContacts,
  loadingConfig,
  batchJob,
  ruleEditorSeedGroup,
  onClearRuleEditorSeed,
  onAuditConfigUpdated,
  onRefreshAuditConfig,
  onLoadGroupDetail,
  onRunBatchAdd,
  onStartInviteBroadcast,
  onGroupParticipantAction,
  onToast,
}) => {
  const [subView, setSubView] = useState<'audit' | 'special'>('audit');
  const [selectedRuleId, setSelectedRuleId] = useState<string>('');
  const [auditListTab, setAuditListTab] = useState<'missing' | 'joined' | 'unexpected'>('missing');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedMissingKeys, setSelectedMissingKeys] = useState<Set<string>>(new Set());
  const [syncingGroupJid, setSyncingGroupJid] = useState('');
  const [removingPhones, setRemovingPhones] = useState<Set<string>>(() => new Set());

  // Rule Editor Modal
  const [ruleModalOpen, setRuleModalOpen] = useState(false);
  const [ruleForm, setRuleForm] = useState<Omit<WaGroupAuditRule, 'id'> & { id?: string }>(
    DEFAULT_RULE_FORM
  );
  const [extraSearch, setExtraSearch] = useState('');
  const [savingRule, setSavingRule] = useState(false);
  const [confirmDeleteRule, setConfirmDeleteRule] = useState<WaGroupAuditRule | null>(null);

  // Special Contact Modal
  const [specialModalOpen, setSpecialModalOpen] = useState(false);
  const [specialForm, setSpecialForm] = useState<{
    id?: string;
    nama: string;
    wa: string;
    jabatan: string;
    catatan: string;
  }>({ nama: '', wa: '', jabatan: '', catatan: '' });
  const [savingSpecial, setSavingSpecial] = useState(false);
  const [confirmDeleteSpecial, setConfirmDeleteSpecial] = useState<WaSpecialContact | null>(null);

  // Open rule modal automatically when triggered from Group Manager tab
  React.useEffect(() => {
    if (!ruleEditorSeedGroup) return;
    const existing = auditRules.find((r) => r.groupJid === ruleEditorSeedGroup.jid);
    if (existing) {
      setRuleForm({ ...existing });
    } else {
      setRuleForm({
        ...DEFAULT_RULE_FORM,
        groupJid: ruleEditorSeedGroup.jid,
        groupName: ruleEditorSeedGroup.name,
      });
    }
    setRuleModalOpen(true);
    onClearRuleEditorSeed();
  }, [ruleEditorSeedGroup, auditRules, onClearRuleEditorSeed]);

  // Compute live audits for all monitored rules
  const auditSummaries = useMemo(() => {
    return auditRules.map((rule) => {
      const liveGroup = groupDetailsMap[rule.groupJid] || groups.find((g) => g.jid === rule.groupJid);
      return computeGroupAudit(rule, liveGroup, users, kelompokList, specialContacts);
    });
  }, [auditRules, groupDetailsMap, groups, users, kelompokList, specialContacts]);

  const activeAudit = useMemo(() => {
    if (auditSummaries.length === 0) return null;
    return (
      auditSummaries.find((a) => a.rule.id === selectedRuleId) || auditSummaries[0]
    );
  }, [auditSummaries, selectedRuleId]);

  const totalKpis = useMemo(() => {
    let expected = 0;
    let joined = 0;
    let missing = 0;
    let unexpected = 0;
    for (const s of auditSummaries) {
      expected += s.expectedTargets.length;
      joined += s.joinedTargets.length;
      missing += s.missingTargets.length;
      unexpected += s.unexpectedMembers.length;
    }
    return { expected, joined, missing, unexpected };
  }, [auditSummaries]);

  const filteredMissing = useMemo(() => {
    if (!activeAudit) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeAudit.missingTargets;
    return activeAudit.missingTargets.filter(
      (t) =>
        t.nama.toLowerCase().includes(q) ||
        t.wa.includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.kelompokNames.some((k) => k.toLowerCase().includes(q))
    );
  }, [activeAudit, searchQuery]);

  const filteredJoined = useMemo(() => {
    if (!activeAudit) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeAudit.joinedTargets;
    return activeAudit.joinedTargets.filter(
      (t) =>
        t.nama.toLowerCase().includes(q) ||
        t.wa.includes(q) ||
        t.id.toLowerCase().includes(q) ||
        t.kelompokNames.some((k) => k.toLowerCase().includes(q))
    );
  }, [activeAudit, searchQuery]);

  const filteredUnexpected = useMemo(() => {
    if (!activeAudit) return [];
    const q = searchQuery.trim().toLowerCase();
    if (!q) return activeAudit.unexpectedMembers;
    return activeAudit.unexpectedMembers.filter((m) => {
      const nm = m.matchedUser
        ? getCanonicalDaiName(m.matchedUser)
        : m.matchedSpecial
          ? m.matchedSpecial.nama
          : m.participant.displayName || m.participant.phone;
      return (
        nm.toLowerCase().includes(q) ||
        m.participant.phone.includes(q) ||
        m.reasonLabel.toLowerCase().includes(q)
      );
    });
  }, [activeAudit, searchQuery]);

  const extraUserPicker = useMemo(() => {
    const q = extraSearch.trim().toLowerCase();
    return users
      .filter((u) => {
        if (!q) return true;
        return (
          getCanonicalDaiName(u).toLowerCase().includes(q) ||
          u.id.toLowerCase().includes(q) ||
          normalizeWhatsApp(u.whatsapp).includes(q)
        );
      })
      .slice(0, 40);
  }, [users, extraSearch]);

  const handleOpenCreateRule = () => {
    setRuleForm({ ...DEFAULT_RULE_FORM });
    setExtraSearch('');
    setRuleModalOpen(true);
  };

  const handleOpenEditRule = (rule: WaGroupAuditRule) => {
    setRuleForm({ ...rule });
    setExtraSearch('');
    setRuleModalOpen(true);
  };

  const handleSaveRule = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!ruleForm.groupJid.trim() || !ruleForm.groupJid.includes('@g.us')) {
      onToast('Pilih grup WA atau masukkan Group JID yang valid (@g.us).');
      return;
    }
    setSavingRule(true);
    try {
      const res = await apiService.saveWaGroupRule(
        {
          ...ruleForm,
          groupJid: ruleForm.groupJid.trim(),
          groupName: ruleForm.groupName.trim() || ruleForm.groupJid.trim(),
        },
        actor
      );
      if (res.ok) {
        onAuditConfigUpdated(res.groupRules, res.specialContacts);
        setRuleModalOpen(false);
        onToast('Aturan Audit Grup berhasil disimpan.');
        void onLoadGroupDetail(ruleForm.groupJid.trim());
      } else {
        onToast(res.error || 'Gagal menyimpan aturan grup.');
      }
    } finally {
      setSavingRule(false);
    }
  };

  const handleDeleteRule = async (rule: WaGroupAuditRule) => {
    const res = await apiService.deleteWaGroupRule(rule.id, actor);
    if (res.ok) {
      onAuditConfigUpdated(res.groupRules, res.specialContacts);
      setConfirmDeleteRule(null);
      onToast(`Aturan grup "${rule.groupName}" dihapus.`);
    } else {
      onToast(res.error || 'Gagal menghapus aturan grup.');
    }
  };

  const handleSaveSpecial = async (e: React.FormEvent) => {
    e.preventDefault();
    const wa = normalizeWhatsApp(specialForm.wa);
    if (!specialForm.nama.trim() || !wa || wa.length < 10) {
      onToast('Nama dan nomor WhatsApp (628...) wajib diisi dengan valid.');
      return;
    }
    setSavingSpecial(true);
    try {
      const res = await apiService.saveWaSpecialContact(
        {
          id: specialForm.id,
          nama: specialForm.nama.trim(),
          wa,
          jabatan: specialForm.jabatan.trim() || 'Pengurus / Khusus',
          catatan: specialForm.catatan.trim(),
        },
        actor
      );
      if (res.ok) {
        onAuditConfigUpdated(res.groupRules, res.specialContacts);
        setSpecialModalOpen(false);
        setSpecialForm({ nama: '', wa: '', jabatan: '', catatan: '' });
        onToast('Kontak Orang Khusus berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan kontak khusus.');
      }
    } finally {
      setSavingSpecial(false);
    }
  };

  const handleDeleteSpecial = async (sc: WaSpecialContact) => {
    const res = await apiService.deleteWaSpecialContact(sc.id, actor);
    if (res.ok) {
      onAuditConfigUpdated(res.groupRules, res.specialContacts);
      setConfirmDeleteSpecial(null);
      onToast(`Kontak khusus "${sc.nama}" dihapus.`);
    } else {
      onToast(res.error || 'Gagal menghapus kontak khusus.');
    }
  };

  const handleRefreshGroupParticipants = async (groupJid: string) => {
    setSyncingGroupJid(groupJid);
    try {
      await onLoadGroupDetail(groupJid);
      onToast('Data peserta grup live berhasil disegarkan.');
    } finally {
      setSyncingGroupJid('');
    }
  };

  const handleBatchAddMissing = (targets: WaExpectedTarget[]) => {
    if (!activeAudit) return;
    const valid = targets.filter((t) => t.hasValidWa);
    if (valid.length === 0) {
      onToast('Tidak ada target dengan nomor WhatsApp valid.');
      return;
    }
    const members: BatchMemberCandidate[] = valid.map((t) => ({
      phone: t.wa,
      name: t.nama,
    }));
    onRunBatchAdd({
      groupJid: activeAudit.rule.groupJid,
      groupName: activeAudit.rule.groupName,
      members,
      batchSize: 3,
      minDelaySec: 6,
      maxDelaySec: 14,
      fallbackInvite: true,
      inviteMessageTemplate:
        'Assalamualaikum Ustadz/Ustadzah {nama}, silakan bergabung ke grup WhatsApp *{nama_grup}* melalui tautan berikut:\n{link_grup}',
    });
    setSelectedMissingKeys(new Set());
  };

  const handleSendInviteBroadcast = async (targets: WaExpectedTarget[]) => {
    if (!activeAudit) return;
    const valid = targets.filter((t) => t.hasValidWa);
    if (valid.length === 0) {
      onToast('Tidak ada target dengan nomor WhatsApp valid.');
      return;
    }
    let link = activeAudit.group?.inviteLink || '';
    if (!link) {
      const invRes = await apiService.waGetGroupInviteLink(activeAudit.rule.groupJid, actor);
      if (invRes.ok && invRes.inviteLink) {
        link = invRes.inviteLink;
      } else {
        onToast('Gagal mengambil link undangan grup. Pastikan akun WA Anda Admin di grup tersebut.');
        return;
      }
    }
    const recipients: BroadcastRecipientItem[] = valid.map((t) => ({
      key: t.key,
      nama: t.nama,
      wa: t.wa,
      id: t.id,
      kind: t.kind,
      provinsi: t.wilayah || '',
      kabupaten: '',
      unit: t.jabatan || '',
      kelompok: t.kelompokNames.join(', '),
      status: t.statusKeaktifan || t.jabatan || 'Aktif',
    }));

    onStartInviteBroadcast({
      recipients,
      messageTemplate:
        'Assalamualaikum warahmatullahi wabarakatuh Ustadz/Ustadzah {nama},\n\nMohon berkenan bergabung ke grup WhatsApp resmi *{nama_grup}* melalui tautan berikut:\n{link_grup}\n\nJazakumullahu khairan.',
      batchSize: 6,
      minDelaySec: 5,
      maxDelaySec: 10,
      batchPauseSec: 25,
      simulateTyping: true,
      targetSummary: `Undangan Grup: ${activeAudit.rule.groupName} (${recipients.length} orang)`,
      linkGrup: link,
      namaGrup: activeAudit.rule.groupName,
    });
    setSelectedMissingKeys(new Set());
  };

  const handleRemoveUnexpected = async (phone: string) => {
    if (!activeAudit) return;
    if (onGroupParticipantAction) {
      onGroupParticipantAction({
        groupJid: activeAudit.rule.groupJid,
        target: phone,
        action: 'remove',
        label: phone,
      });
      return;
    }
    setRemovingPhones((prev) => {
      const next = new Set(prev);
      next.add(phone);
      return next;
    });
    try {
      const res = await apiService.waGroupParticipantsAction({
        groupJid: activeAudit.rule.groupJid,
        participantAction: 'remove',
        participants: [phone],
        ...actor,
      });
      if (res.ok) {
        onToast(`Nomor ${phone} dikeluarkan dari grup.`);
        await onLoadGroupDetail(activeAudit.rule.groupJid);
      } else {
        onToast(res.error || 'Gagal mengeluarkan peserta.');
      }
    } finally {
      setRemovingPhones((prev) => {
        const next = new Set(prev);
        next.delete(phone);
        return next;
      });
    }
  };

  const handleCopyMissingList = () => {
    if (!activeAudit) return;
    const lines = activeAudit.missingTargets.map(
      (t, i) =>
        `${i + 1}. ${t.nama} (${t.wa || 'No WA kosong'}) — ${
          t.kind === 'special' ? t.jabatan || 'Orang Khusus' : `${t.statusKeaktifan} · ${t.kelompokNames.join(', ') || '-'}`
        }`
    );
    const header = `Daftar Belum Bergabung — ${activeAudit.rule.groupName} (${lines.length} orang):\n`;
    navigator.clipboard.writeText(header + lines.join('\n')).catch(() => {});
    onToast('Daftar yang belum bergabung berhasil disalin.');
  };

  const handleExportAuditExcel = () => {
    if (!activeAudit) return;
    const wb = XLSX.utils.book_new();
    const missingRows = activeAudit.missingTargets.map((t, i) => ({
      No: i + 1,
      Kategori: t.kind === 'special' ? 'Orang Khusus' : t.gender === 'P' ? 'Daiyah' : 'Dai',
      ID: t.id,
      Nama: t.nama,
      WhatsApp: t.wa || '-',
      Status: t.statusKeaktifan || t.jabatan || '-',
      Kelompok_Dai: t.kelompokNames.join(', ') || '-',
      Wilayah: t.wilayah || '-',
    }));
    const joinedRows = activeAudit.joinedTargets.map((t, i) => ({
      No: i + 1,
      Kategori: t.kind === 'special' ? 'Orang Khusus' : t.gender === 'P' ? 'Daiyah' : 'Dai',
      ID: t.id,
      Nama: t.nama,
      WhatsApp: t.wa,
      Peran_Grup: t.participant.role,
      Status: t.statusKeaktifan || t.jabatan || '-',
      Kelompok_Dai: t.kelompokNames.join(', ') || '-',
    }));
    const unexpRows = activeAudit.unexpectedMembers.map((m, i) => ({
      No: i + 1,
      WhatsApp: m.participant.phone,
      Nama: m.matchedUser
        ? getCanonicalDaiName(m.matchedUser)
        : m.matchedSpecial
          ? m.matchedSpecial.nama
          : m.participant.displayName || '-',
      Keterangan: m.reasonLabel,
      Peran_Grup: m.participant.role,
    }));

    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(missingRows), 'Belum_Bergabung');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(joinedRows), 'Sudah_Bergabung');
    XLSX.utils.book_append_sheet(wb, XLSX.utils.json_to_sheet(unexpRows), 'Luar_Target_NonAktif');
    const safeName = activeAudit.rule.groupName.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 32);
    XLSX.writeFile(wb, `Audit_Grup_WA_${safeName}.xlsx`);
    onToast('Laporan Excel Audit Grup berhasil diunduh.');
  };

  return (
    <div className="space-y-4">
      {/* Top Sub-View Switch & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl p-1 border"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setSubView('audit')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: subView === 'audit' ? 'var(--accent-primary)' : 'transparent',
              color: subView === 'audit' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <ShieldCheck className="h-3.5 w-3.5" />
            Audit Grup Terpantau ({auditRules.length})
          </button>
          <button
            type="button"
            onClick={() => setSubView('special')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: subView === 'special' ? 'var(--accent-primary)' : 'transparent',
              color: subView === 'special' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <UsersRound className="h-3.5 w-3.5" />
            Orang Khusus / Non-Dai ({specialContacts.length})
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void onRefreshAuditConfig()}
            disabled={loadingConfig}
            className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loadingConfig ? 'animate-spin' : ''}`} />
            Sinkron Aturan
          </button>
          {subView === 'audit' ? (
            <button
              type="button"
              onClick={handleOpenCreateRule}
              className="btn-primary px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Grup Terpantau
            </button>
          ) : (
            <button
              type="button"
              onClick={() => {
                setSpecialForm({ nama: '', wa: '', jabatan: '', catatan: '' });
                setSpecialModalOpen(true);
              }}
              className="btn-primary px-3.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Plus className="h-3.5 w-3.5" />
              Tambah Orang Khusus
            </button>
          )}
        </div>
      </div>

      {subView === 'special' ? (
        /* ==================== SPECIAL NON-DAI CONTACTS ==================== */
        <div className="surface-card p-4 space-y-3">
          <div>
            <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Daftar Orang Khusus (Non-Dai) Wajib Grup
            </h4>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Tambahkan pimpinan, pengurus, bendahara, atau staf non-Dai yang perlu masuk di grup WhatsApp tertentu lalu centang mereka pada Aturan Grup Terpantau.
            </p>
          </div>
          {specialContacts.length === 0 ? (
            <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Belum ada data Orang Khusus. Klik <strong>Tambah Orang Khusus</strong> di pojok kanan atas.
            </div>
          ) : (
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs">
                <thead style={{ backgroundColor: 'var(--bg-subtle)' }}>
                  <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    <th className="py-2 px-3">Nama & Jabatan</th>
                    <th className="py-2 px-3">WhatsApp</th>
                    <th className="py-2 px-3">Terdaftar di Grup</th>
                    <th className="py-2 px-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {specialContacts.map((sc) => {
                    const assignedRules = auditRules.filter((r) =>
                      (r.specialContactIds || []).includes(sc.id)
                    );
                    return (
                      <tr key={sc.id}>
                        <td className="py-2 px-3">
                          <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                            {sc.nama}
                          </p>
                          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {sc.jabatan || 'Pengurus / Khusus'} {sc.catatan ? `· ${sc.catatan}` : ''}
                          </p>
                        </td>
                        <td className="py-2 px-3 font-mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                          {sc.wa}
                        </td>
                        <td className="py-2 px-3">
                          {assignedRules.length === 0 ? (
                            <span style={{ color: 'var(--text-muted)' }}>Belum ditugaskan</span>
                          ) : (
                            <div className="flex flex-wrap gap-1">
                              {assignedRules.map((r) => (
                                <span
                                  key={r.id}
                                  className="px-1.5 py-0.5 rounded text-[10px] font-semibold"
                                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                                >
                                  {r.groupName}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                        <td className="py-2 px-3 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setSpecialForm({
                                id: sc.id,
                                nama: sc.nama,
                                wa: sc.wa,
                                jabatan: sc.jabatan,
                                catatan: sc.catatan || '',
                              });
                              setSpecialModalOpen(true);
                            }}
                            className="p-1.5 rounded-lg hover:bg-black/5 cursor-pointer"
                            style={{ color: 'var(--text-secondary)' }}
                            title="Edit"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSpecial(sc)}
                            className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            title="Hapus"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      ) : (
        /* ==================== AUDIT MATRIX VIEW ==================== */
        <>
          {/* Compact KPI Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="surface-card p-3">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Total Target Wajib
              </p>
              <p className="text-xl font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                {formatNumberId(totalKpis.expected)}
              </p>
            </div>
            <div className="surface-card p-3">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Sudah Bergabung
              </p>
              <p className="text-xl font-extrabold tabular-nums mt-0.5 text-emerald-600">
                {formatNumberId(totalKpis.joined)}
              </p>
            </div>
            <div className="surface-card p-3">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Belum Bergabung
              </p>
              <p className="text-xl font-extrabold tabular-nums mt-0.5 text-amber-600">
                {formatNumberId(totalKpis.missing)}
              </p>
            </div>
            <div className="surface-card p-3">
              <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                Luar Target / Non-Aktif
              </p>
              <p className="text-xl font-extrabold tabular-nums mt-0.5 text-rose-600">
                {formatNumberId(totalKpis.unexpected)}
              </p>
            </div>
          </div>

          {auditSummaries.length === 0 ? (
            <div className="surface-card p-10 text-center space-y-2">
              <ShieldCheck className="h-10 w-10 mx-auto opacity-30" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Belum Ada Grup Terpantau untuk Diaudit
              </p>
              <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                Tentukan grup mana saja yang wajib diikuti Dai Aktif, Kelompok Dai tertentu, atau Orang Khusus agar sistem otomatis mendeteksi siapa yang sudah & belum bergabung.
              </p>
              <button
                type="button"
                onClick={handleOpenCreateRule}
                className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 mt-2"
              >
                <Plus className="h-3.5 w-3.5" />
                Buat Aturan Grup Pertama
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Left: Monitored Groups Selector */}
              <div className="lg:col-span-4 space-y-2.5">
                {auditSummaries.map((s) => {
                  const isActive = activeAudit?.rule.id === s.rule.id;
                  return (
                    <div
                      key={s.rule.id}
                      onClick={() => {
                        setSelectedRuleId(s.rule.id);
                        setSelectedMissingKeys(new Set());
                        setSearchQuery('');
                      }}
                      className="surface-card p-3.5 cursor-pointer transition-all border"
                      style={{
                        borderColor: isActive ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        boxShadow: isActive ? '0 0 0 1px var(--accent-primary)' : undefined,
                      }}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {s.rule.groupName}
                          </p>
                          <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                            {s.rule.kategori} · {s.rule.statuses.join(', ')} ·{' '}
                            {s.rule.gender === 'ALL'
                              ? 'Dai & Daiyah'
                              : s.rule.gender === 'L'
                                ? 'Dai'
                                : 'Daiyah'}
                          </p>
                        </div>
                        <div className="flex items-center gap-0.5 shrink-0">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              void handleRefreshGroupParticipants(s.rule.groupJid);
                            }}
                            className="p-1 rounded hover:bg-black/5 cursor-pointer"
                            title="Muat Peserta Live"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <RefreshCw
                              className={`h-3.5 w-3.5 ${syncingGroupJid === s.rule.groupJid ? 'animate-spin' : ''}`}
                            />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleOpenEditRule(s.rule);
                            }}
                            className="p-1 rounded hover:bg-black/5 cursor-pointer"
                            title="Edit Aturan"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setConfirmDeleteRule(s.rule);
                            }}
                            className="p-1 rounded text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                            title="Hapus Aturan"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </div>

                      <div className="mt-2.5 space-y-1">
                        <div className="flex items-center justify-between text-[11px] tabular-nums">
                          <span style={{ color: 'var(--text-secondary)' }}>
                            {s.hasLiveParticipants
                              ? `${s.joinedTargets.length}/${s.expectedTargets.length} bergabung`
                              : 'Klik segarkan untuk cek peserta live'}
                          </span>
                          <span className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                            {s.compliancePct}%
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <div
                            className="h-full transition-all"
                            style={{
                              width: `${s.compliancePct}%`,
                              backgroundColor:
                                s.compliancePct >= 90
                                  ? '#10b981'
                                  : s.compliancePct >= 60
                                    ? 'var(--accent-primary)'
                                    : '#f59e0b',
                            }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[10px] tabular-nums pt-0.5">
                          <span className="text-amber-600 font-semibold">
                            Belum: {s.missingTargets.length}
                          </span>
                          <span className="text-rose-600 font-semibold">
                            Luar Target: {s.unexpectedMembers.length}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Right: Active Audited Group Breakdown */}
              {activeAudit && (
                <div className="lg:col-span-8 surface-card p-4 space-y-3 min-w-0">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="min-w-0">
                      <h4 className="text-sm sm:text-base font-bold break-words" style={{ color: 'var(--text-primary)' }}>
                        {activeAudit.rule.groupName}
                      </h4>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Target: {activeAudit.rule.statuses.join(', ')} ·{' '}
                        {activeAudit.rule.kelompokIds.length > 0
                          ? `${activeAudit.rule.kelompokIds.length} Kelompok Dai`
                          : 'Semua Kelompok'}{' '}
                        · {activeAudit.rule.specialContactIds.length} Orang Khusus
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleRefreshGroupParticipants(activeAudit.rule.groupJid)}
                        disabled={syncingGroupJid === activeAudit.rule.groupJid}
                        className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <RefreshCw
                          className={`h-3.5 w-3.5 ${syncingGroupJid === activeAudit.rule.groupJid ? 'animate-spin' : ''}`}
                        />
                        Cek Live WA
                      </button>
                      <button
                        type="button"
                        onClick={handleCopyMissingList}
                        className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Copy className="h-3.5 w-3.5" />
                        Salin Belum Gabung
                      </button>
                      <button
                        type="button"
                        onClick={handleExportAuditExcel}
                        className="btn-secondary px-2.5 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                      >
                        <Download className="h-3.5 w-3.5" />
                        Excel
                      </button>
                    </div>
                  </div>

                  {!activeAudit.hasLiveParticipants && (
                    <div
                      className="rounded-xl p-3 text-xs flex items-center justify-between gap-2 border"
                      style={{
                        borderColor: 'rgba(245,158,11,0.35)',
                        backgroundColor: 'rgba(245,158,11,0.08)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      <span className="inline-flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-amber-500 shrink-0" />
                        Peserta live grup ini belum dimuat dari Wapisender. Klik <strong>Cek Live WA</strong> agar hasil audit akurat.
                      </span>
                    </div>
                  )}

                  {/* Audit category subtabs */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div
                      className="inline-flex rounded-xl p-1 border"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <button
                        type="button"
                        onClick={() => setAuditListTab('missing')}
                        className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 tabular-nums"
                        style={{
                          backgroundColor: auditListTab === 'missing' ? '#d97706' : 'transparent',
                          color: auditListTab === 'missing' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <UserX className="h-3.5 w-3.5" />
                        Belum Gabung ({activeAudit.missingTargets.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuditListTab('joined')}
                        className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 tabular-nums"
                        style={{
                          backgroundColor: auditListTab === 'joined' ? '#059669' : 'transparent',
                          color: auditListTab === 'joined' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <UserCheck className="h-3.5 w-3.5" />
                        Sudah Gabung ({activeAudit.joinedTargets.length})
                      </button>
                      <button
                        type="button"
                        onClick={() => setAuditListTab('unexpected')}
                        className="px-3 py-1 rounded-lg text-xs font-semibold cursor-pointer inline-flex items-center gap-1 tabular-nums"
                        style={{
                          backgroundColor: auditListTab === 'unexpected' ? '#e11d48' : 'transparent',
                          color: auditListTab === 'unexpected' ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        <AlertTriangle className="h-3.5 w-3.5" />
                        Luar Target ({activeAudit.unexpectedMembers.length})
                      </button>
                    </div>

                    <div className="relative flex-1 min-w-[160px] max-w-xs">
                      <Search
                        className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        placeholder="Cari nama, WA, kelompok..."
                        className="input-field pl-8 w-full text-xs"
                      />
                    </div>
                  </div>

                  {/* Bulk actions for Missing tab */}
                  {auditListTab === 'missing' && filteredMissing.length > 0 && (
                    <div
                      className="flex flex-wrap items-center justify-between gap-2 p-2.5 rounded-xl border"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={
                            filteredMissing.length > 0 &&
                            filteredMissing.every((t) => selectedMissingKeys.has(t.key))
                          }
                          onChange={(e) => {
                            if (e.target.checked) {
                              setSelectedMissingKeys(new Set(filteredMissing.map((t) => t.key)));
                            } else {
                              setSelectedMissingKeys(new Set());
                            }
                          }}
                        />
                        Pilih semua ({selectedMissingKeys.size} dipilih)
                      </label>
                      <div className="flex flex-wrap gap-1.5">
                        <button
                          type="button"
                          disabled={batchJob.running}
                          onClick={() => {
                            const list =
                              selectedMissingKeys.size > 0
                                ? filteredMissing.filter((t) => selectedMissingKeys.has(t.key))
                                : filteredMissing;
                            handleBatchAddMissing(list);
                          }}
                          className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <UserPlus className="h-3.5 w-3.5" />
                          Tambah ke Grup (Batch)
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            const list =
                              selectedMissingKeys.size > 0
                                ? filteredMissing.filter((t) => selectedMissingKeys.has(t.key))
                                : filteredMissing;
                            void handleSendInviteBroadcast(list);
                          }}
                          className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1"
                        >
                          <Send className="h-3.5 w-3.5" />
                          Kirim Link Undangan WA
                        </button>
                      </div>
                    </div>
                  )}

                  {/* Audit Table */}
                  <div className="overflow-x-auto max-h-[380px] overflow-y-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                    {auditListTab === 'missing' && (
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                            <th className="py-2 px-3 w-8"></th>
                            <th className="py-2 px-2">Nama & Kategori</th>
                            <th className="py-2 px-2">WhatsApp</th>
                            <th className="py-2 px-3">Kelompok / Status</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          {filteredMissing.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-8 text-center text-emerald-600 font-semibold">
                                <CheckCircle2 className="h-5 w-5 mx-auto mb-1" />
                                Semua target wajib sudah bergabung di grup ini!
                              </td>
                            </tr>
                          ) : (
                            filteredMissing.map((t) => (
                              <tr key={t.key}>
                                <td className="py-2 px-3">
                                  <input
                                    type="checkbox"
                                    checked={selectedMissingKeys.has(t.key)}
                                    onChange={() =>
                                      setSelectedMissingKeys((prev) => {
                                        const next = new Set(prev);
                                        if (next.has(t.key)) next.delete(t.key);
                                        else next.add(t.key);
                                        return next;
                                      })
                                    }
                                  />
                                </td>
                                <td className="py-2 px-2">
                                  <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                    {t.nama}
                                  </p>
                                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    {t.kind === 'special'
                                      ? `Orang Khusus · ${t.jabatan || 'VIP'}`
                                      : `${t.id} · ${t.wilayah || '-'}`}
                                  </p>
                                </td>
                                <td className="py-2 px-2 font-mono tabular-nums" style={{ color: t.hasValidWa ? 'var(--text-secondary)' : '#e11d48' }}>
                                  {t.hasValidWa ? t.wa : 'No WA Kosong'}
                                </td>
                                <td className="py-2 px-3">
                                  <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                    {t.statusKeaktifan || 'Khusus'}
                                    {t.kelompokNames.length > 0 ? ` · ${t.kelompokNames.join(', ')}` : ''}
                                  </span>
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {auditListTab === 'joined' && (
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                            <th className="py-2 px-3">Nama & Identitas</th>
                            <th className="py-2 px-2">WhatsApp</th>
                            <th className="py-2 px-2">Kelompok / Status</th>
                            <th className="py-2 px-3 text-right">Peran Grup</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          {filteredJoined.length === 0 ? (
                            <tr>
                              <td colSpan={4} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                                Belum ada data anggota terverifikasi.
                              </td>
                            </tr>
                          ) : (
                            filteredJoined.map((t) => (
                              <tr key={t.key}>
                                <td className="py-2 px-3">
                                  <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                    {t.nama}
                                  </p>
                                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                    {t.kind === 'special' ? `Orang Khusus · ${t.jabatan}` : t.id}
                                  </p>
                                </td>
                                <td className="py-2 px-2 font-mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                                  {t.wa}
                                </td>
                                <td className="py-2 px-2 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                  {t.statusKeaktifan || 'Khusus'}
                                  {t.kelompokNames.length > 0 ? ` · ${t.kelompokNames.join(', ')}` : ''}
                                </td>
                                <td className="py-2 px-3 text-right font-semibold" style={{ color: 'var(--accent-primary)' }}>
                                  {t.participant.role}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    )}

                    {auditListTab === 'unexpected' && (
                      <table className="w-full text-xs">
                        <thead className="sticky top-0 z-10" style={{ backgroundColor: 'var(--bg-subtle)' }}>
                          <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                            <th className="py-2 px-3">Nama / Nomor</th>
                            <th className="py-2 px-2">Status Audit</th>
                            <th className="py-2 px-3 text-right">Aksi</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                          {filteredUnexpected.length === 0 ? (
                            <tr>
                              <td colSpan={3} className="py-8 text-center text-emerald-600 font-semibold">
                                Grup bersih — tidak ada anggota di luar target aturan.
                              </td>
                            </tr>
                          ) : (
                            filteredUnexpected.map((m) => {
                              const nm = m.matchedUser
                                ? getCanonicalDaiName(m.matchedUser)
                                : m.matchedSpecial
                                  ? m.matchedSpecial.nama
                                  : m.participant.displayName || m.participant.phone;
                              return (
                                <tr key={m.participant.jid || m.participant.phone}>
                                  <td className="py-2 px-3">
                                    <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                      {nm}
                                    </p>
                                    <p className="text-[11px] font-mono tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                      {m.participant.phone}
                                    </p>
                                  </td>
                                  <td className="py-2 px-2">
                                    <span
                                      className="text-[11px] font-semibold px-2 py-0.5 rounded"
                                      style={{
                                        backgroundColor:
                                          m.reason === 'non_aktif'
                                            ? 'rgba(244,63,94,0.14)'
                                            : 'rgba(245,158,11,0.14)',
                                        color: m.reason === 'non_aktif' ? '#be123c' : '#b45309',
                                      }}
                                    >
                                      {m.reasonLabel}
                                    </span>
                                  </td>
                                  <td className="py-2 px-3 text-right">
                                    {!m.participant.isSuperAdmin && (
                                      <button
                                        type="button"
                                        disabled={removingPhones.has(m.participant.phone)}
                                        onClick={() => void handleRemoveUnexpected(m.participant.phone)}
                                        className="px-2.5 py-1 rounded-lg bg-rose-600 text-white text-[11px] font-semibold hover:bg-rose-700 inline-flex items-center gap-1 cursor-pointer"
                                      >
                                        {removingPhones.has(m.participant.phone) ? (
                                          <Loader2 className="h-3 w-3 animate-spin" />
                                        ) : (
                                          <Trash2 className="h-3 w-3" />
                                        )}
                                        Keluarkan
                                      </button>
                                    )}
                                  </td>
                                </tr>
                              );
                            })
                          )}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </>
      )}

      {/* ==================== MODAL: ATURAN GRUP TERPANTAU ==================== */}
      <AppModal
        open={ruleModalOpen}
        onClose={() => setRuleModalOpen(false)}
        title={ruleForm.id ? 'Edit Aturan Grup Terpantau' : 'Tambah Grup Terpantau Baru'}
        subtitle="Atur siapa saja yang wajib bergabung di grup ini (Status Keaktifan, Kelompok Dai, Orang Khusus, dan pengecualian manual)."
        maxWidthClass="max-w-2xl"
        onSubmit={handleSaveRule}
        footer={
          <>
            <button
              type="button"
              onClick={() => setRuleModalOpen(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingRule}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {savingRule && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Aturan Grup
            </button>
          </>
        }
      >
        <div className="space-y-3.5">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Pilih dari Grup WA Live
              </label>
              <select
                value={groups.some((g) => g.jid === ruleForm.groupJid) ? ruleForm.groupJid : ''}
                onChange={(e) => {
                  const found = groups.find((g) => g.jid === e.target.value);
                  if (found) {
                    setRuleForm((prev) => ({
                      ...prev,
                      groupJid: found.jid,
                      groupName: found.name,
                    }));
                  }
                }}
                className="input-field w-full text-xs"
              >
                <option value="">-- Pilih Grup Live atau isi JID manual --</option>
                {groups.map((g) => (
                  <option key={g.jid} value={g.jid}>
                    {g.name} ({g.participantCount} org)
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Group JID (@g.us) *
              </label>
              <input
                type="text"
                value={ruleForm.groupJid}
                onChange={(e) => setRuleForm((prev) => ({ ...prev, groupJid: e.target.value }))}
                placeholder="120363...@g.us"
                required
                className="input-field w-full text-xs font-mono"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Nama Label Grup *
              </label>
              <input
                type="text"
                value={ruleForm.groupName}
                onChange={(e) => setRuleForm((prev) => ({ ...prev, groupName: e.target.value }))}
                placeholder="Mis. Grup Resmi Dai Aktif"
                required
                className="input-field w-full text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Kategori Grup
              </label>
              <input
                type="text"
                value={ruleForm.kategori}
                onChange={(e) => setRuleForm((prev) => ({ ...prev, kategori: e.target.value }))}
                placeholder="Koordinasi Utama / Kelompok PJ / Pimpinan"
                className="input-field w-full text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Status Keaktifan Dai Wajib Gabung
              </label>
              <div className="flex flex-wrap gap-1.5">
                {['Aktif', 'Cuti', 'Tidak Aktif', 'Mutasi'].map((st) => {
                  const on = ruleForm.statuses.includes(st);
                  return (
                    <button
                      key={st}
                      type="button"
                      onClick={() =>
                        setRuleForm((prev) => ({
                          ...prev,
                          statuses: prev.statuses.includes(st)
                            ? prev.statuses.filter((x) => x !== st)
                            : [...prev.statuses, st],
                        }))
                      }
                      className="px-2.5 py-1 rounded-md text-xs font-semibold border cursor-pointer"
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
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Kategori Gender
              </label>
              <select
                value={ruleForm.gender}
                onChange={(e) =>
                  setRuleForm((prev) => ({ ...prev, gender: e.target.value as 'ALL' | 'L' | 'P' }))
                }
                className="input-field w-full text-xs"
              >
                <option value="ALL">Semua (Dai & Daiyah)</option>
                <option value="L">Khusus Dai (Laki-laki)</option>
                <option value="P">Khusus Daiyah (Perempuan)</option>
              </select>
            </div>
          </div>

          {/* Kelompok Dai selector */}
          {kelompokList.length > 0 && (
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Pembagian Kelompok Dai / PJ Dai (Kosongkan = berlaku untuk semua kelompok)
              </label>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {kelompokList.map((k) => {
                  const on = ruleForm.kelompokIds.includes(k.id);
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() =>
                        setRuleForm((prev) => ({
                          ...prev,
                          kelompokIds: prev.kelompokIds.includes(k.id)
                            ? prev.kelompokIds.filter((x) => x !== k.id)
                            : [...prev.kelompokIds, k.id],
                        }))
                      }
                      className="px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer"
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

          {/* Special Non-Dai Contacts selector */}
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Orang Khusus (Non-Dai) yang Wajib Bergabung ({ruleForm.specialContactIds.length} dipilih)
            </label>
            {specialContacts.length === 0 ? (
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Belum ada kontak Orang Khusus. Tambahkan dulu pada tab <strong>Orang Khusus / Non-Dai</strong>.
              </p>
            ) : (
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {specialContacts.map((sc) => {
                  const on = ruleForm.specialContactIds.includes(sc.id);
                  return (
                    <button
                      key={sc.id}
                      type="button"
                      onClick={() =>
                        setRuleForm((prev) => ({
                          ...prev,
                          specialContactIds: prev.specialContactIds.includes(sc.id)
                            ? prev.specialContactIds.filter((x) => x !== sc.id)
                            : [...prev.specialContactIds, sc.id],
                        }))
                      }
                      className="px-2.5 py-1 rounded-md text-xs font-medium border cursor-pointer"
                      style={{
                        borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                        color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                      }}
                    >
                      {sc.nama} · {sc.jabatan || 'Khusus'}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Manual Pin / Exclude Dai */}
          <div className="space-y-1.5">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
              Tandai Manual Dai (Wajib Tambahan / Dikecualikan)
            </label>
            <input
              type="text"
              value={extraSearch}
              onChange={(e) => setExtraSearch(e.target.value)}
              placeholder="Cari nama/ID Dai untuk pin wajib atau kecualikan..."
              className="input-field w-full text-xs"
            />
            <div
              className="max-h-32 overflow-y-auto rounded-xl border divide-y"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              {extraUserPicker.map((u) => {
                const uid = u.id.toUpperCase();
                const isExtra = ruleForm.extraUserIds.includes(uid);
                const isExcl = ruleForm.excludedUserIds.includes(uid);
                return (
                  <div key={u.id} className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs">
                    <span className="truncate" style={{ color: 'var(--text-primary)' }}>
                      {getCanonicalDaiName(u)}{' '}
                      <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        ({u.statusKeaktifan})
                      </span>
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setRuleForm((prev) => ({
                            ...prev,
                            extraUserIds: isExtra
                              ? prev.extraUserIds.filter((x) => x !== uid)
                              : [...prev.extraUserIds, uid],
                            excludedUserIds: prev.excludedUserIds.filter((x) => x !== uid),
                          }))
                        }
                        className="px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer"
                        style={{
                          borderColor: isExtra ? '#059669' : 'var(--border-subtle)',
                          backgroundColor: isExtra ? 'rgba(16,185,129,0.14)' : 'transparent',
                          color: isExtra ? '#047857' : 'var(--text-muted)',
                        }}
                      >
                        + Wajib
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setRuleForm((prev) => ({
                            ...prev,
                            excludedUserIds: isExcl
                              ? prev.excludedUserIds.filter((x) => x !== uid)
                              : [...prev.excludedUserIds, uid],
                            extraUserIds: prev.extraUserIds.filter((x) => x !== uid),
                          }))
                        }
                        className="px-2 py-0.5 rounded text-[10px] font-semibold border cursor-pointer"
                        style={{
                          borderColor: isExcl ? '#e11d48' : 'var(--border-subtle)',
                          backgroundColor: isExcl ? 'rgba(244,63,94,0.14)' : 'transparent',
                          color: isExcl ? '#be123c' : 'var(--text-muted)',
                        }}
                      >
                        Kecualikan
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      </AppModal>

      {/* ==================== MODAL: ORANG KHUSUS ==================== */}
      <AppModal
        open={specialModalOpen}
        onClose={() => setSpecialModalOpen(false)}
        title={specialForm.id ? 'Edit Orang Khusus (Non-Dai)' : 'Tambah Orang Khusus (Non-Dai)'}
        subtitle="Pimpinan, pengurus, atau staf yang perlu masuk ke grup WhatsApp tertentu."
        maxWidthClass="max-w-md"
        onSubmit={handleSaveSpecial}
        footer={
          <>
            <button
              type="button"
              onClick={() => setSpecialModalOpen(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingSpecial}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {savingSpecial && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan Kontak
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Nama Lengkap *
            </label>
            <input
              type="text"
              value={specialForm.nama}
              onChange={(e) => setSpecialForm((prev) => ({ ...prev, nama: e.target.value }))}
              placeholder="Contoh: Ustadz Fulan (Ketua Lajnah)"
              required
              className="input-field w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Nomor WhatsApp (628... atau 08...) *
            </label>
            <input
              type="text"
              value={specialForm.wa}
              onChange={(e) => setSpecialForm((prev) => ({ ...prev, wa: e.target.value }))}
              placeholder="6281234567890"
              required
              className="input-field w-full text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Jabatan / Peran
            </label>
            <input
              type="text"
              value={specialForm.jabatan}
              onChange={(e) => setSpecialForm((prev) => ({ ...prev, jabatan: e.target.value }))}
              placeholder="Pimpinan / Sekretaris / Bendahara / IT"
              className="input-field w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={specialForm.catatan}
              onChange={(e) => setSpecialForm((prev) => ({ ...prev, catatan: e.target.value }))}
              placeholder="Keterangan singkat..."
              className="input-field w-full text-sm"
            />
          </div>
        </div>
      </AppModal>

      {/* Confirm Delete Rule Modal */}
      <AppModal
        open={Boolean(confirmDeleteRule)}
        onClose={() => setConfirmDeleteRule(null)}
        title="Hapus Aturan Grup Terpantau?"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteRule(null)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => confirmDeleteRule && void handleDeleteRule(confirmDeleteRule)}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Ya, Hapus
            </button>
          </>
        }
      >
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Aturan audit untuk <strong>{confirmDeleteRule?.groupName}</strong> akan dihapus dari Sheet{' '}
          <code>19_WA_Grup_Aturan</code>. Grup WhatsApp aslinya tidak ikut terhapus.
        </p>
      </AppModal>

      {/* Confirm Delete Special Contact Modal */}
      <AppModal
        open={Boolean(confirmDeleteSpecial)}
        onClose={() => setConfirmDeleteSpecial(null)}
        title="Hapus Kontak Orang Khusus?"
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmDeleteSpecial(null)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => confirmDeleteSpecial && void handleDeleteSpecial(confirmDeleteSpecial)}
              className="px-4 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold hover:bg-rose-700 cursor-pointer"
            >
              Ya, Hapus
            </button>
          </>
        }
      >
        <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
          Kontak <strong>{confirmDeleteSpecial?.nama}</strong> ({confirmDeleteSpecial?.wa}) akan dihapus dari daftar Orang Khusus.
        </p>
      </AppModal>
    </div>
  );
};
