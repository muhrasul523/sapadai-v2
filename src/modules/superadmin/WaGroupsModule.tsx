import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FileSpreadsheet,
  History,
  Link2,
  PhoneForwarded,
  Play,
  Plus,
  Search,
  Shield,
  Square,
  Trash2,
  Upload,
  UserMinus,
  UserPlus,
  UsersRound,
  X,
} from 'lucide-react';
import { SortableHeader, type SortDirection } from '../../components/DataTableControls';
import { NumericInput } from '../../components/NumericInput';
import {
  downloadContactsTemplateXlsx,
  exportRowsToXlsx,
  extractPhonesFromText,
  getNowWitaString,
  parseContactsFromSpreadsheet,
} from '../../services/superAdminService';
import type {
  ActiveGroupJobBanner,
  GroupCreationHistoryItem,
  NumberCheckEntry,
  SuperAdminSuiteState,
  UserAccount,
  WaGroupInfo,
  WaGroupParticipant,
} from '../../types/sapadai';
import { formatWhatsAppDisplay, normalizeWhatsApp } from '../../utils/formatters';

interface WaGroupsModuleProps {
  suite: SuperAdminSuiteState;
  users: UserAccount[];
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onSendToNumberChecker: (entries: NumberCheckEntry[]) => void;
  incomingVerifiedNumbers: NumberCheckEntry[];
  onClearIncomingNumbers: () => void;
  onJobBannerChange: (banner: ActiveGroupJobBanner | null) => void;
  onToast: (msg: string) => void;
}

interface BatchTargetItem {
  name: string;
  phone: string;
  state: 'Menunggu' | 'Masuk Otomatis' | 'Link Undangan Terkirim' | 'Gagal';
}

export const WaGroupsModule: React.FC<WaGroupsModuleProps> = ({
  suite,
  users,
  onUpdateSuite,
  onSendToNumberChecker,
  incomingVerifiedNumbers,
  onClearIncomingNumbers,
  onJobBannerChange,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'list' | 'create' | 'history'>('list');
  const [selectedJid, setSelectedJid] = useState<string>(suite.groups[0]?.jid || '');
  const [directJidInput, setDirectJidInput] = useState('');
  const [memberSearch, setMemberSearch] = useState('');
  const [newMemberPhone, setNewMemberPhone] = useState('');
  const [newMemberName, setNewMemberName] = useState('');

  // Create Group Anti-Ban Form State
  const [groupName, setGroupName] = useState('');
  const [groupTopic, setGroupTopic] = useState('');
  const [initialSavedPhones, setInitialSavedPhones] = useState('628114410001, 628124120010');
  const [pasteInput, setPasteInput] = useState('');
  const [batchSize, setBatchSize] = useState(4);
  const [delayMinSec, setDelayMinSec] = useState(2);
  const [delayMaxSec, setDelayMaxSec] = useState(4);
  const [autoInviteFallback, setAutoInviteFallback] = useState(true);
  const [targets, setTargets] = useState<BatchTargetItem[]>([]);
  const [jobRunning, setJobRunning] = useState(false);
  const [jobProgress, setJobProgress] = useState({ processed: 0, total: 0, added: 0, invited: 0, failed: 0 });
  const stopFlagRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Absorb incoming verified active numbers from Number Checker tab
  useEffect(() => {
    if (incomingVerifiedNumbers.length > 0) {
      setTargets((prev) => {
        const seen = new Set(prev.map((x) => x.phone));
        const merged = [...prev];
        for (const item of incomingVerifiedNumbers) {
          if (!seen.has(item.phone)) {
            seen.add(item.phone);
            merged.push({ name: item.name, phone: item.phone, state: 'Menunggu' });
          }
        }
        return merged;
      });
      setSubTab('create');
      onClearIncomingNumbers();
    }
  }, [incomingVerifiedNumbers, onClearIncomingNumbers]);

  const activeGroup: WaGroupInfo | undefined = useMemo(
    () => suite.groups.find((g) => g.jid === selectedJid) || suite.groups[0],
    [suite.groups, selectedJid]
  );

  type ParticipantSortKey = 'name' | 'role' | 'activity';
  type GroupHistorySortKey = 'name' | 'waktu' | 'hasil' | 'status';
  const [participantSort, setParticipantSort] = useState<{ key: ParticipantSortKey; dir: SortDirection } | null>(null);
  const [historySort, setHistorySort] = useState<{ key: GroupHistorySortKey; dir: SortDirection } | null>(null);

  const toggleParticipantSort = (key: ParticipantSortKey) => {
    setParticipantSort((prev) => {
      if (prev && prev.key === key) return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      return { key, dir: key === 'activity' ? 'desc' : 'asc' };
    });
  };

  const toggleHistorySort = (key: GroupHistorySortKey) => {
    setHistorySort((prev) => {
      if (prev && prev.key === key) return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      return { key, dir: key === 'waktu' || key === 'hasil' ? 'desc' : 'asc' };
    });
  };

  const filteredParticipants = useMemo(() => {
    if (!activeGroup) return [];
    const q = memberSearch.trim().toLowerCase();
    const list = activeGroup.participants.filter(
      (p) => !q || p.displayName.toLowerCase().includes(q) || p.phone.includes(q)
    );
    if (!participantSort) return list;
    const factor = participantSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (participantSort.key) {
        case 'name':
          cmp = a.displayName.localeCompare(b.displayName, 'id', { sensitivity: 'base' });
          break;
        case 'role':
          cmp = a.role.localeCompare(b.role, 'id', { sensitivity: 'base' });
          break;
        case 'activity':
          cmp = (a.messageCount ?? 0) - (b.messageCount ?? 0);
          break;
      }
      return cmp * factor;
    });
  }, [activeGroup, memberSearch, participantSort]);

  const sortedGroupHistory = useMemo(() => {
    if (!historySort) return suite.groupHistory;
    const factor = historySort.dir === 'asc' ? 1 : -1;
    return [...suite.groupHistory].sort((a, b) => {
      let cmp = 0;
      switch (historySort.key) {
        case 'name':
          cmp = a.groupName.localeCompare(b.groupName, 'id', { sensitivity: 'base' });
          break;
        case 'waktu':
          cmp = a.createdAtWita.localeCompare(b.createdAtWita);
          break;
        case 'hasil':
          cmp = a.addedCount - b.addedCount || a.totalTarget - b.totalTarget;
          break;
        case 'status':
          cmp = a.status.localeCompare(b.status, 'id', { sensitivity: 'base' });
          break;
      }
      return cmp * factor;
    });
  }, [suite.groupHistory, historySort]);

  const handleOpenByDirectJid = (e: React.FormEvent) => {
    e.preventDefault();
    const raw = directJidInput.trim();
    if (!raw.endsWith('@g.us')) {
      onToast('Masukkan JID grup mentah berakhiran @g.us (tanpa encode %40).');
      return;
    }
    const existing = suite.groups.find((g) => g.jid === raw);
    if (existing) {
      setSelectedJid(existing.jid);
      onToast(`Membuka grup ${existing.name}.`);
      return;
    }
    const fetchedGroup: WaGroupInfo = {
      jid: raw,
      name: `Grup ${raw.slice(0, 12)}`,
      topic: 'Dimuat langsung melalui raw Group JID Wapisender.',
      ownerJid: '628114410001@s.whatsapp.net',
      inviteLink: `https://chat.whatsapp.com/${raw.slice(0, 10)}`,
      participants: [
        {
          phone: '628114410001',
          jid: '628114410001@s.whatsapp.net',
          displayName: 'Ust. H. Abdurrahman Al-Qadri, Lc., M.Ag',
          role: 'Pemilik / Super Admin',
          messageCount: 1,
        },
      ],
      joinRequests: [],
    };
    onUpdateSuite((prev) => ({ ...prev, groups: [fetchedGroup, ...prev.groups] }));
    setSelectedJid(raw);
    setDirectJidInput('');
    onToast(`Grup JID mentah ${raw} berhasil dibuka.`);
  };

  const handleAddSingleParticipant = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeGroup) return;
    const phone = normalizeWhatsApp(newMemberPhone);
    if (phone.length < 10) {
      onToast('Nomor WhatsApp tidak valid.');
      return;
    }
    if (activeGroup.participants.some((p) => p.phone === phone)) {
      onToast('Nomor tersebut sudah berada dalam grup.');
      return;
    }
    const dirMatch = users.find((u) => u.whatsapp === phone);
    const nextParticipant: WaGroupParticipant = {
      phone,
      jid: `${phone}@s.whatsapp.net`,
      displayName: newMemberName.trim() || dirMatch?.namaLengkap || `Anggota ${phone.slice(-4)}`,
      role: 'Anggota',
      messageCount: 0,
    };
    onUpdateSuite((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.jid === activeGroup.jid
          ? { ...g, participants: [...g.participants, nextParticipant] }
          : g
      ),
    }));
    setNewMemberPhone('');
    setNewMemberName('');
    onToast(`Peserta ${phone} ditambahkan ke ${activeGroup.name}.`);
  };

  const handleToggleParticipantAdmin = (phone: string) => {
    if (!activeGroup) return;
    onUpdateSuite((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.jid === activeGroup.jid
          ? {
              ...g,
              participants: g.participants.map((p) =>
                p.phone === phone
                  ? { ...p, role: p.role === 'Admin' ? 'Anggota' : 'Admin' }
                  : p
              ),
            }
          : g
      ),
    }));
    onToast(`Status admin peserta ${phone} diperbarui.`);
  };

  const handleRemoveParticipant = (phone: string) => {
    if (!activeGroup) return;
    onUpdateSuite((prev) => ({
      ...prev,
      groups: prev.groups.map((g) =>
        g.jid === activeGroup.jid
          ? { ...g, participants: g.participants.filter((p) => p.phone !== phone) }
          : g
      ),
    }));
    onToast(`Peserta ${phone} dikeluarkan dari grup.`);
  };

  const handleJoinRequest = (reqId: string, approve: boolean) => {
    if (!activeGroup) return;
    const req = activeGroup.joinRequests.find((r) => r.id === reqId);
    if (!req) return;
    onUpdateSuite((prev) => ({
      ...prev,
      groups: prev.groups.map((g) => {
        if (g.jid !== activeGroup.jid) return g;
        const remaining = g.joinRequests.filter((r) => r.id !== reqId);
        const nextParticipants = approve
          ? [
              ...g.participants,
              {
                phone: req.phone,
                jid: `${req.phone}@s.whatsapp.net`,
                displayName: req.displayName,
                role: 'Anggota' as const,
                messageCount: 0,
              },
            ]
          : g.participants;
        return { ...g, joinRequests: remaining, participants: nextParticipants };
      }),
    }));
    onToast(approve ? `Permintaan ${req.displayName} disetujui.` : `Permintaan ${req.displayName} ditolak.`);
  };

  const handleExportGroupMembers = () => {
    if (!activeGroup) return;
    exportRowsToXlsx(
      `peserta-${activeGroup.name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}.xlsx`,
      'PesertaGrup',
      activeGroup.participants.map((p, idx) => ({
        No: idx + 1,
        Nama: p.displayName,
        'Nomor WA': p.phone,
        JID: p.jid,
        Peran: p.role,
        'Aktivitas Pesan': p.messageCount ?? 0,
      }))
    );
    onToast(`Daftar peserta ${activeGroup.name} diekspor ke Excel (.xlsx).`);
  };

  // --- Create Group Anti-Ban Target Import Helpers ---
  const appendTargets = (entries: { name: string; phone: string }[]) => {
    setTargets((prev) => {
      const seen = new Set(prev.map((x) => x.phone));
      const merged = [...prev];
      let added = 0;
      for (const e of entries) {
        const phone = normalizeWhatsApp(e.phone);
        if (phone.length < 10 || seen.has(phone)) continue;
        seen.add(phone);
        merged.push({ name: e.name, phone, state: 'Menunggu' });
        added++;
      }
      onToast(`${added} nomor unik ditambahkan ke antrean grup (duplikat diabaikan).`);
      return merged;
    });
  };

  const handleImportPaste = () => {
    const parsed = extractPhonesFromText(pasteInput, 'Manual');
    if (parsed.length === 0) {
      onToast('Tidak ditemukan nomor WhatsApp Indonesia pada teks tersebut.');
      return;
    }
    appendTargets(parsed);
    setPasteInput('');
  };

  const handleImportDirectory = (filter: 'all' | 'dai' | 'daiyah') => {
    const picked = users.filter((u) => {
      if (filter === 'dai') return u.gender === 'L' && (u.role === 'dai' || u.roles?.includes('dai'));
      if (filter === 'daiyah') return u.gender === 'P' && (u.role === 'daiyah' || u.roles?.includes('daiyah'));
      return true;
    });
    appendTargets(picked.map((u) => ({ name: u.namaLengkap, phone: u.whatsapp })));
  };

  const handleUploadExcel = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const parsed = await parseContactsFromSpreadsheet(file);
      if (parsed.length === 0) {
        onToast('Tidak ditemukan kolom nomor WA yang valid di file Excel/CSV.');
      } else {
        appendTargets(parsed);
      }
    } catch {
      onToast('Gagal membaca file Excel/CSV. Pastikan format sesuai template.');
    }
    e.target.value = '';
  };

  // --- Anti-Ban Batch Group Creation Engine (runs even when switching tabs!) ---
  const handleStartAntiBanCreate = async () => {
    if (!groupName.trim()) {
      onToast('Masukkan nama grup baru terlebih dahulu.');
      return;
    }
    const seedEntries = extractPhonesFromText(initialSavedPhones, 'Manual').slice(0, 3);
    const seedPhones = new Set(seedEntries.map((s) => s.phone));
    const batchTargets = targets.filter((t) => !seedPhones.has(t.phone));
    const totalCount = seedEntries.length + batchTargets.length;
    if (totalCount === 0) {
      onToast('Tambahkan minimal 1 peserta awal atau antrean peserta.');
      return;
    }

    stopFlagRef.current = false;
    setJobRunning(true);

    const newJid = `120363${Date.now().toString().slice(-12)}@g.us`;
    const newInvite = `https://chat.whatsapp.com/Sapadai${Date.now().toString().slice(-6)}`;
    const histId = `GH-${Date.now().toString().slice(-5)}`;
    const createdAtWita = getNowWitaString();

    const initialParticipants: WaGroupParticipant[] = seedEntries.map((s, idx) => ({
      phone: s.phone,
      jid: `${s.phone}@s.whatsapp.net`,
      displayName: users.find((u) => u.whatsapp === s.phone)?.namaLengkap || s.name,
      role: idx === 0 ? 'Pemilik / Super Admin' : 'Admin',
      messageCount: 0,
    }));

    const createdGroup: WaGroupInfo = {
      jid: newJid,
      name: groupName.trim(),
      topic: groupTopic.trim() || 'Grup koordinasi dibuat melalui SAPADAI Anti-Ban.',
      ownerJid: initialParticipants[0]?.jid || '628114410001@s.whatsapp.net',
      inviteLink: newInvite,
      participants: initialParticipants,
      joinRequests: [],
    };

    const initialHistory: GroupCreationHistoryItem = {
      id: histId,
      groupName: createdGroup.name,
      groupJid: newJid,
      inviteLink: newInvite,
      createdAtWita,
      status: 'Berjalan',
      totalTarget: totalCount,
      addedCount: initialParticipants.length,
      inviteSentCount: 0,
      failedCount: 0,
    };

    onUpdateSuite((prev) => ({
      ...prev,
      groups: [createdGroup, ...prev.groups],
      groupHistory: [initialHistory, ...prev.groupHistory].slice(0, 30),
    }));

    let added = initialParticipants.length;
    let invited = 0;
    let failed = 0;
    let processed = initialParticipants.length;

    setJobProgress({ processed, total: totalCount, added, invited, failed });
    onJobBannerChange({
      running: true,
      groupName: createdGroup.name,
      processed,
      total: totalCount,
      added,
      invited,
      statusText: 'Memproses batch peserta anti-ban...',
    });

    const knownPhones = new Set(users.map((u) => u.whatsapp));
    const safeBatchSize = Math.max(1, Math.min(10, batchSize));

    for (let i = 0; i < batchTargets.length; i += safeBatchSize) {
      if (stopFlagRef.current) break;

      const minMs = Math.max(500, delayMinSec * 1000);
      const maxMs = Math.max(minMs, delayMaxSec * 1000);
      const jitterMs = Math.round(minMs + Math.random() * (maxMs - minMs));
      await new Promise((r) => setTimeout(r, jitterMs));
      if (stopFlagRef.current) break;

      const slice = batchTargets.slice(i, i + safeBatchSize);
      const addedThisBatch: WaGroupParticipant[] = [];
      const updatedMap = new Map<string, BatchTargetItem['state']>();

      for (const item of slice) {
        // Simulate saved contacts vs unsaved/privacy-restricted numbers
        const isPrivacyRestricted =
          !knownPhones.has(item.phone) && Number(item.phone.slice(-1)) % 4 === 0;
        if (!isPrivacyRestricted) {
          added++;
          updatedMap.set(item.phone, 'Masuk Otomatis');
          addedThisBatch.push({
            phone: item.phone,
            jid: `${item.phone}@s.whatsapp.net`,
            displayName: users.find((u) => u.whatsapp === item.phone)?.namaLengkap || item.name,
            role: 'Anggota',
            messageCount: 0,
          });
        } else if (autoInviteFallback) {
          invited++;
          updatedMap.set(item.phone, 'Link Undangan Terkirim');
        } else {
          failed++;
          updatedMap.set(item.phone, 'Gagal');
        }
        processed++;
      }

      setTargets((prev) =>
        prev.map((t) => (updatedMap.has(t.phone) ? { ...t, state: updatedMap.get(t.phone)! } : t))
      );

      setJobProgress({ processed, total: totalCount, added, invited, failed });
      onJobBannerChange({
        running: true,
        groupName: createdGroup.name,
        processed,
        total: totalCount,
        added,
        invited,
        statusText: `Batch ${Math.floor(i / safeBatchSize) + 1} selesai...`,
      });

      onUpdateSuite((prev) => ({
        ...prev,
        groups: prev.groups.map((g) =>
          g.jid === newJid ? { ...g, participants: [...g.participants, ...addedThisBatch] } : g
        ),
        groupHistory: prev.groupHistory.map((h) =>
          h.id === histId
            ? { ...h, addedCount: added, inviteSentCount: invited, failedCount: failed }
            : h
        ),
      }));
    }

    const finalStatus: GroupCreationHistoryItem['status'] = stopFlagRef.current
      ? 'Dihentikan'
      : 'Selesai';

    onUpdateSuite((prev) => ({
      ...prev,
      groupHistory: prev.groupHistory.map((h) =>
        h.id === histId
          ? {
              ...h,
              status: finalStatus,
              addedCount: added,
              inviteSentCount: invited,
              failedCount: failed,
            }
          : h
      ),
    }));

    setJobRunning(false);
    onJobBannerChange(null);
    onToast(
      finalStatus === 'Selesai'
        ? `Grup "${createdGroup.name}" selesai dibuat (${added} masuk, ${invited} dikirim link undangan).`
        : `Proses pembuatan grup "${createdGroup.name}" dihentikan.`
    );
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <p className="text-xs font-semibold" style={{ color: 'var(--accent-primary)' }}>
            Khusus Super Admin · Wapisender Group Manager
          </p>
          <h1 className="mt-1 text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Grup WA & Buat Grup Anti-Ban
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kelola peserta grup (raw JID & parser Whatsmeow), buat grup bertahap dengan jeda acak + fallback link undangan, dan tetap berjalan di background saat pindah tab.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border self-start"
          style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
        >
          {[
            { id: 'list', label: `Daftar Grup (${suite.groups.length})`, icon: UsersRound },
            { id: 'create', label: 'Buat Grup Anti-Ban', icon: Plus },
            { id: 'history', label: `Riwayat (${suite.groupHistory.length})`, icon: History },
          ].map((t) => {
            const Icon = t.icon;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id as typeof subTab)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: subTab === t.id ? 'var(--bg-surface)' : 'transparent',
                  color: 'var(--text-primary)',
                }}
              >
                <Icon className="h-3.5 w-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* SUB-TAB 1: DAFTAR GRUP & DETAIL PESERTA */}
      {subTab === 'list' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Group List Left Column */}
          <div className="lg:col-span-4 space-y-4">
            <form onSubmit={handleOpenByDirectJid} className="surface-card p-4 space-y-2.5 text-xs">
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                Buka Grup via ID Mentah (@g.us)
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={directJidInput}
                  onChange={(e) => setDirectJidInput(e.target.value)}
                  placeholder="120363...@g.us"
                  className="input-field flex-1 px-3 py-2 font-mono-code text-xs"
                />
                <button
                  type="submit"
                  className="btn-primary rounded-lg px-3 py-2 font-semibold cursor-pointer whitespace-nowrap"
                >
                  Buka
                </button>
              </div>
            </form>

            <div className="surface-card p-3 space-y-1.5">
              <div className="px-2 py-1 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Grup Terhubung Wapisender
              </div>
              {suite.groups.map((g) => {
                const active = activeGroup?.jid === g.jid;
                return (
                  <button
                    key={g.jid}
                    type="button"
                    onClick={() => setSelectedJid(g.jid)}
                    className="w-full text-left rounded-xl p-3 transition-colors cursor-pointer border"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'transparent',
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {g.name}
                    </div>
                    <div className="mt-1 flex items-center justify-between text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      <span className="font-mono-code truncate max-w-[175px]">{g.jid}</span>
                      <span className="tabular-nums font-semibold">{g.participants.length} org</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Group Detail Right Column */}
          <div className="lg:col-span-8 space-y-4">
            {activeGroup ? (
              <>
                <div className="surface-card p-5 space-y-4">
                  <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                        {activeGroup.name}
                      </h2>
                      <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                        {activeGroup.topic}
                      </p>
                      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="font-mono-code">{activeGroup.jid}</span>
                        <span>·</span>
                        <span className="tabular-nums">{activeGroup.participants.length} peserta</span>
                        <span>·</span>
                        <a
                          href={activeGroup.inviteLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1 font-semibold hover:underline"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          <Link2 className="h-3 w-3" />
                          <span>Link Undangan</span>
                        </a>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          navigator.clipboard?.writeText(activeGroup.jid);
                          onToast(`ID Grup ${activeGroup.jid} disalin (gunakan di tab Gateway & Pengaturan untuk Grup Admin Bot).`);
                        }}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <Copy className="h-3.5 w-3.5" />
                        <span>Salin ID Grup</span>
                      </button>
                      <button
                        type="button"
                        onClick={handleExportGroupMembers}
                        className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                      >
                        <Download className="h-3.5 w-3.5" />
                        <span>Excel</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          onSendToNumberChecker(
                            activeGroup.participants.map((p) => ({
                              id: `SCR-${p.phone}`,
                              name: p.displayName,
                              phone: p.phone,
                              source: 'Scrap Grup',
                              status: 'Menunggu',
                            }))
                          );
                        }}
                        className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                      >
                        <PhoneForwarded className="h-3.5 w-3.5" />
                        <span>Cek Keaktifan Peserta</span>
                      </button>
                    </div>
                  </div>

                  {/* Join Requests if any */}
                  {activeGroup.joinRequests.length > 0 && (
                    <div className="surface-muted p-3.5 space-y-2 text-xs">
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Permintaan Gabung ({activeGroup.joinRequests.length})
                      </div>
                      {activeGroup.joinRequests.map((req) => (
                        <div key={req.id} className="flex items-center justify-between gap-2">
                          <div>
                            <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {req.displayName}
                            </span>{' '}
                            <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                              ({req.phone})
                            </span>
                          </div>
                          <div className="flex items-center gap-1.5">
                            <button
                              type="button"
                              onClick={() => handleJoinRequest(req.id, true)}
                              className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                            >
                              <Check className="h-3 w-3" /> Setujui
                            </button>
                            <button
                              type="button"
                              onClick={() => handleJoinRequest(req.id, false)}
                              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer text-red-600 dark:text-red-400"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <X className="h-3 w-3" /> Tolak
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  {/* Quick Add Single Participant */}
                  <form onSubmit={handleAddSingleParticipant} className="grid grid-cols-1 sm:grid-cols-12 gap-2 text-xs pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <input
                      type="text"
                      value={newMemberName}
                      onChange={(e) => setNewMemberName(e.target.value)}
                      placeholder="Nama peserta (opsional)"
                      className="input-field sm:col-span-5 px-3 py-2"
                    />
                    <input
                      type="text"
                      value={newMemberPhone}
                      onChange={(e) => setNewMemberPhone(e.target.value)}
                      placeholder="Nomor WA (08... / 628...)"
                      className="input-field sm:col-span-4 px-3 py-2 font-mono-code"
                      required
                    />
                    <button
                      type="submit"
                      className="btn-primary sm:col-span-3 inline-flex items-center justify-center gap-1.5 rounded-lg px-3 py-2 font-semibold cursor-pointer"
                    >
                      <UserPlus className="h-3.5 w-3.5" />
                      <span>Tambah Peserta</span>
                    </button>
                  </form>
                </div>

                {/* Participants Table */}
                <div className="surface-card overflow-hidden">
                  <div className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="relative flex-1 min-w-[200px]">
                      <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                      <input
                        type="text"
                        value={memberSearch}
                        onChange={(e) => setMemberSearch(e.target.value)}
                        placeholder="Cari peserta atau nomor WA..."
                        className="input-field w-full pl-9 pr-3 py-1.5 text-xs"
                      />
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        navigator.clipboard?.writeText(activeGroup.participants.map((p) => p.phone).join('\n'));
                        onToast(`${activeGroup.participants.length} nomor peserta disalin ke clipboard.`);
                      }}
                      className="text-xs font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Salin Semua Nomor
                    </button>
                  </div>

                  <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                      <thead>
                        <tr
                          className="border-b"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--text-muted)',
                          }}
                        >
                          <SortableHeader label="Nama & Nomor" sortKey="name" activeKey={participantSort?.key || ('' as ParticipantSortKey)} direction={participantSort?.dir || 'asc'} onToggle={toggleParticipantSort} className="py-2.5 px-4 font-semibold" />
                          <SortableHeader label="Peran" sortKey="role" activeKey={participantSort?.key || ('' as ParticipantSortKey)} direction={participantSort?.dir || 'asc'} onToggle={toggleParticipantSort} className="py-2.5 px-3 font-semibold" />
                          <SortableHeader label="Keaktifan" sortKey="activity" activeKey={participantSort?.key || ('' as ParticipantSortKey)} direction={participantSort?.dir || 'desc'} onToggle={toggleParticipantSort} align="right" className="py-2.5 px-3 font-semibold" />
                          <th className="py-2.5 px-4 font-semibold text-right">Aksi</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                        {filteredParticipants.map((p) => (
                          <tr key={p.phone}>
                            <td className="py-3 px-4">
                              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {p.displayName}
                              </div>
                              <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                {formatWhatsAppDisplay(p.phone)}
                              </div>
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              {p.role}
                            </td>
                            <td className="py-3 px-3 text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>
                              {p.messageCount ?? 0} pesan
                            </td>
                            <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                              {p.role !== 'Pemilik / Super Admin' && (
                                <>
                                  <button
                                    type="button"
                                    onClick={() => handleToggleParticipantAdmin(p.phone)}
                                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer"
                                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                                    title={p.role === 'Admin' ? 'Copot Admin' : 'Jadikan Admin'}
                                  >
                                    <Shield className="h-3 w-3" />
                                    <span>{p.role === 'Admin' ? 'Copot' : 'Admin'}</span>
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => handleRemoveParticipant(p.phone)}
                                    className="inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-semibold cursor-pointer text-red-600 dark:text-red-400"
                                    style={{ borderColor: 'var(--border-subtle)' }}
                                    title="Keluarkan"
                                  >
                                    <UserMinus className="h-3 w-3" />
                                  </button>
                                </>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>
              </>
            ) : (
              <div className="surface-card p-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                Pilih grup di sebelah kiri atau masukkan Group JID mentah.
              </div>
            )}
          </div>
        </div>
      )}

      {/* SUB-TAB 2: BUAT GRUP BARU ANTI-BAN */}
      {subTab === 'create' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          <div className="lg:col-span-6 space-y-4">
            <div className="surface-card p-5 space-y-4 text-xs">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                1. Identitas Grup & Pengaman Anti-Ban
              </h2>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nama Grup Baru</label>
                <input
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="Contoh: Koordinasi Dai Utusan Wilayah Kalimantan 2026"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Deskripsi / Topik Grup</label>
                <input
                  type="text"
                  value={groupTopic}
                  onChange={(e) => setGroupTopic(e.target.value)}
                  placeholder="Informasi pelaporan bulanan & koordinasi dakwah"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  1–3 Nomor Awal Saat Buat Grup (Sebaiknya Saling Simpan Kontak)
                </label>
                <input
                  type="text"
                  value={initialSavedPhones}
                  onChange={(e) => setInitialSavedPhones(e.target.value)}
                  placeholder="628114410001, 628124120010"
                  className="input-field w-full px-3 py-2 font-mono-code"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Ukuran Batch</label>
                  <NumericInput
                    min={1}
                    max={10}
                    emptyFallback={3}
                    value={batchSize}
                    onValueChange={setBatchSize}
                    className="input-field w-full px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Jeda Min (dtk)</label>
                  <NumericInput
                    min={1}
                    max={60}
                    emptyFallback={5}
                    value={delayMinSec}
                    onValueChange={setDelayMinSec}
                    className="input-field w-full px-3 py-2 tabular-nums"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Jeda Maks (dtk)</label>
                  <NumericInput
                    min={1}
                    max={90}
                    emptyFallback={10}
                    value={delayMaxSec}
                    onValueChange={setDelayMaxSec}
                    className="input-field w-full px-3 py-2 tabular-nums"
                  />
                </div>
              </div>

              <label className="flex items-start gap-2.5 cursor-pointer pt-1">
                <input
                  type="checkbox"
                  checked={autoInviteFallback}
                  onChange={(e) => setAutoInviteFallback(e.target.checked)}
                  className="mt-0.5"
                />
                <span style={{ color: 'var(--text-secondary)' }}>
                  <strong>Fallback Link Undangan Otomatis</strong>: Jika nomor belum disave / privasi grup ketat, otomatis kirim link undangan grup secara sopan dengan jeda aman.
                </span>
              </label>
            </div>

            <div className="surface-card p-5 space-y-3 text-xs">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                2. Tambah Sumber Daftar Peserta
              </h2>
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => handleImportDirectory('dai')}
                  className="rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  + Direktori Dai ({users.filter((u) => u.gender === 'L' && u.role === 'dai').length})
                </button>
                <button
                  type="button"
                  onClick={() => handleImportDirectory('daiyah')}
                  className="rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  + Direktori Daiyah ({users.filter((u) => u.gender === 'P' && u.role === 'daiyah').length})
                </button>
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Impor Excel/CSV</span>
                </button>
                <button
                  type="button"
                  onClick={() => downloadContactsTemplateXlsx()}
                  className="inline-flex items-center gap-1 rounded-lg border px-3 py-1.5 font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <FileSpreadsheet className="h-3.5 w-3.5" />
                  <span>Template .xlsx</span>
                </button>
                <input
                  ref={fileInputRef}
                  type="file"
                  accept=".xlsx,.xls,.csv"
                  onChange={handleUploadExcel}
                  className="hidden"
                />
              </div>

              <textarea
                rows={3}
                value={pasteInput}
                onChange={(e) => setPasteInput(e.target.value)}
                placeholder={'Tempel daftar nomor (1 baris per nomor atau "Nama, 0812...")'}
                className="input-field w-full px-3 py-2"
              />
              <button
                type="button"
                onClick={handleImportPaste}
                className="rounded-lg border px-3.5 py-2 font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-strong)', color: 'var(--text-primary)' }}
              >
                Ekstrak Nomor ke Antrean
              </button>
            </div>
          </div>

          {/* Right Column: Queue & Live Progress */}
          <div className="lg:col-span-6 surface-card p-5 flex flex-col justify-between gap-4">
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Antrean Peserta Batch ({targets.length} nomor)
                </h2>
                {targets.length > 0 && !jobRunning && (
                  <button
                    type="button"
                    onClick={() => setTargets([])}
                    className="inline-flex items-center gap-1 text-xs font-semibold text-red-600 dark:text-red-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" /> Kosongkan
                  </button>
                )}
              </div>

              {jobProgress.total > 0 && (
                <div className="surface-muted p-3.5 space-y-2 text-xs">
                  <div className="flex items-center justify-between font-semibold tabular-nums">
                    <span>
                      Progres: {jobProgress.processed} / {jobProgress.total}
                    </span>
                    <span style={{ color: 'var(--accent-primary)' }}>
                      {Math.round((jobProgress.processed / jobProgress.total) * 100)}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--border-subtle)' }}>
                    <div
                      className="h-full transition-all"
                      style={{
                        width: `${Math.round((jobProgress.processed / jobProgress.total) * 100)}%`,
                        backgroundColor: 'var(--accent-primary)',
                      }}
                    />
                  </div>
                  <div className="flex flex-wrap gap-3 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    <span>Masuk Otomatis: <strong>{jobProgress.added}</strong></span>
                    <span>Link Undangan: <strong>{jobProgress.invited}</strong></span>
                    <span>Gagal: <strong>{jobProgress.failed}</strong></span>
                  </div>
                </div>
              )}

              <div className="max-h-72 overflow-y-auto divide-y border rounded-xl" style={{ borderColor: 'var(--border-subtle)' }}>
                {targets.map((t) => (
                  <div key={t.phone} className="px-3.5 py-2.5 flex items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                        {t.name}
                      </div>
                      <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {t.phone}
                      </div>
                    </div>
                    <span
                      className={`text-[11px] font-semibold whitespace-nowrap ${
                        t.state === 'Masuk Otomatis'
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : t.state === 'Link Undangan Terkirim'
                            ? 'text-sky-700 dark:text-sky-400'
                            : t.state === 'Gagal'
                              ? 'text-red-600 dark:text-red-400'
                              : ''
                      }`}
                      style={t.state === 'Menunggu' ? { color: 'var(--text-muted)' } : undefined}
                    >
                      {t.state}
                    </span>
                  </div>
                ))}
                {targets.length === 0 && (
                  <div className="p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Belum ada antrean peserta. Impor dari Direktori SAPADAI, Excel/CSV, Cek Nomor WA, atau tempel daftar nomor.
                  </div>
                )}
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              {jobRunning ? (
                <button
                  type="button"
                  onClick={() => {
                    stopFlagRef.current = true;
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 text-white px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <Square className="h-3.5 w-3.5" />
                  <span>Hentikan Batch</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleStartAntiBanCreate}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
                >
                  <Play className="h-3.5 w-3.5" />
                  <span>Mulai Buat Grup Anti-Ban</span>
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      {/* SUB-TAB 3: RIWAYAT GRUP DIBUAT */}
      {subTab === 'history' && (
        <div className="surface-card overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr
                  className="border-b"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <SortableHeader label="Nama Grup & JID" sortKey="name" activeKey={historySort?.key || ('' as GroupHistorySortKey)} direction={historySort?.dir || 'asc'} onToggle={toggleHistorySort} className="py-3 px-5 font-semibold" />
                  <SortableHeader label="Waktu (WITA)" sortKey="waktu" activeKey={historySort?.key || ('' as GroupHistorySortKey)} direction={historySort?.dir || 'desc'} onToggle={toggleHistorySort} className="py-3 px-4 font-semibold" />
                  <SortableHeader label="Hasil Peserta" sortKey="hasil" activeKey={historySort?.key || ('' as GroupHistorySortKey)} direction={historySort?.dir || 'desc'} onToggle={toggleHistorySort} align="right" className="py-3 px-4 font-semibold" />
                  <SortableHeader label="Status" sortKey="status" activeKey={historySort?.key || ('' as GroupHistorySortKey)} direction={historySort?.dir || 'asc'} onToggle={toggleHistorySort} className="py-3 px-4 font-semibold" />
                  <th className="py-3 px-5 font-semibold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {sortedGroupHistory.map((h) => (
                  <tr key={h.id}>
                    <td className="py-3.5 px-5">
                      <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                        {h.groupName}
                      </div>
                      <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {h.groupJid}
                      </div>
                    </td>
                    <td className="py-3.5 px-4 whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {h.createdAtWita}
                    </td>
                    <td className="py-3.5 px-4 text-right tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {h.addedCount} masuk · {h.inviteSentCount} undangan · {h.failedCount} gagal (dari {h.totalTarget})
                    </td>
                    <td className="py-3.5 px-4 font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      {h.status}
                    </td>
                    <td className="py-3.5 px-5 text-right">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedJid(h.groupJid);
                          setSubTab('list');
                        }}
                        className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                      >
                        Lihat Peserta
                      </button>
                    </td>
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
