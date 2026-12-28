import React, { useMemo, useRef, useState } from 'react';
import {
  CalendarClock,
  CheckCircle2,
  FileText,
  Filter,
  Loader2,
  Paperclip,
  Plus,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaReportRecord,
  KinerjaVerifikasiRecord,
  UserAccount,
  WaDeviceItem,
  WaGroupAuditRule,
  WaLiveGroupItem,
} from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';
import { compareProvinsiByCode } from '../../services/wilayahService';

const BULAN_ID_NAMES = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

function isStatusAktif(status?: string): boolean {
  const s = String(status || 'Aktif').trim().toLowerCase();
  return s === '' || s === 'aktif';
}

function formatBulanLabel(ym: string): string {
  const m = String(ym || '').match(/^(\d{4})-(\d{2})$/);
  if (!m) return ym;
  const idx = Number(m[2]) - 1;
  return `${BULAN_ID_NAMES[idx] || m[2]} ${m[1]}`;
}

interface WaBroadcastComposeTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  devices: WaDeviceItem[];
  activeSessionId: string;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  auditRules: WaGroupAuditRule[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  tanggunganRules: KafalahTanggunganRule[];
  onSentSuccess: () => void;
  onToast: (msg: string) => void;
}

type TargetSource = 'smart_dai' | 'groups' | 'manual';

function currentMonthIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export const WaBroadcastComposeTab: React.FC<WaBroadcastComposeTabProps> = ({
  actor,
  devices,
  activeSessionId,
  users,
  kelompokList,
  groups,
  auditRules,
  reports,
  verifikasiList,
  tanggunganRules,
  onSentSuccess,
  onToast,
}) => {
  const [sessionId, setSessionId] = useState(activeSessionId || '');
  const [targetSource, setTargetSource] = useState<TargetSource>('smart_dai');

  // Smart Dai Filters
  const [kategoriFilter, setKategoriFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'Aktif' | 'Nonaktif' | 'Cuti' | 'Mutasi' | 'Semua'>('Aktif');
  const [kelompokFilter, setKelompokFilter] = useState('');
  const [provinsiFilter, setProvinsiFilter] = useState('');
  const [terminFilter, setTerminFilter] = useState('');
  const [kinerjaFilter, setKinerjaFilter] = useState<'all' | 'belum_isi' | 'sudah_isi' | 'menunggu' | 'terverifikasi'>('all');
  const [kinerjaBulan, setKinerjaBulan] = useState(() => {
    const months = Array.from(
      new Set(reports.map((r) => r.bulan_laporan).filter(Boolean))
    )
      .sort()
      .reverse();
    return months[0] || currentMonthIso();
  });
  const [excludedDaiIds, setExcludedDaiIds] = useState<string[]>([]);

  // Groups Target
  const [onlyControlledGroups, setOnlyControlledGroups] = useState(true);
  const [selectedGroupJids, setSelectedGroupJids] = useState<string[]>([]);
  const [tagAllGroup, setTagAllGroup] = useState(false);

  // Manual Target
  const [manualText, setManualText] = useState('');
  const [validatingManual, setValidatingManual] = useState(false);

  // Campaign Message & Scheduling
  const [title, setTitle] = useState('');
  const [messageVariants, setMessageVariants] = useState<string[]>(['']);
  const [scheduleType, setScheduleType] = useState<'now' | 'scheduled' | 'recurring'>('now');
  const [scheduledTimes, setScheduledTimes] = useState<string[]>(['']);
  const [recurrenceFreq, setRecurrenceFreq] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const [recurrenceTime, setRecurrenceTime] = useState('08:00');
  const [delayMinSec, setDelayMinSec] = useState(4);
  const [delayMaxSec, setDelayMaxSec] = useState(9);
  const [batchSize, setBatchSize] = useState(25);
  const [batchDelaySec, setBatchDelaySec] = useState(60);
  const [attachedFile, setAttachedFile] = useState<{
    fileName: string;
    mimeType: string;
    base64: string;
    sizeBytes: number;
  } | null>(null);
  const [sending, setSending] = useState(false);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const effectiveSessionId = sessionId || activeSessionId || devices.find((d) => d.connected)?.sessionId || '';

  const daiUsers = useMemo(
    () =>
      users.filter(
        (u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah')
      ),
    [users]
  );

  const availableMonths = useMemo(() => {
    const s = new Set<string>([currentMonthIso()]);
    reports.forEach((r) => {
      if (r.bulan_laporan) s.add(r.bulan_laporan);
    });
    return Array.from(s).sort().reverse();
  }, [reports]);

  const provinsiOptions = useMemo(() => {
    const s = new Set<string>();
    daiUsers.forEach((u) => {
      if (u.provinsiPenempatan) s.add(u.provinsiPenempatan);
    });
    return Array.from(s).sort(compareProvinsiByCode);
  }, [daiUsers]);

  const terminByUserId = useMemo(() => {
    const map = new Map<string, string>();
    tanggunganRules.forEach((r) => {
      if (r.kategori === 'termin' && r.status === 'Aktif' && r.daiId) {
        const raw = String(r.terminTanggal || r.keterangan || '').trim();
        const m = raw.match(/([123])/);
        map.set(r.daiId.trim().toUpperCase(), m ? m[1] : raw || '1');
      }
    });
    return map;
  }, [tanggunganRules]);

  const laporanStatusByUserId = useMemo(() => {
    const repSet = new Set<string>();
    const verMap = new Map<string, string>();
    reports
      .filter((r) => r.bulan_laporan === kinerjaBulan)
      .forEach((r) => repSet.add(String(r.id_pengguna || '').trim().toUpperCase()));
    verifikasiList
      .filter((v) => v.bulan_laporan === kinerjaBulan)
      .forEach((v) =>
        verMap.set(String(v.id_dai || '').trim().toUpperCase(), String(v.status || '').toLowerCase())
      );
    return { repSet, verMap };
  }, [reports, verifikasiList, kinerjaBulan]);

  const matchedDaiList = useMemo(() => {
    const kelObj = kelompokList.find((k) => k.id === kelompokFilter);
    const kelSet = kelObj ? new Set((kelObj.memberIds || []).map((id) => id.toUpperCase())) : null;

    return daiUsers.filter((u) => {
      if (!normalizeWhatsApp(u.whatsapp || '')) return false;
      if (kategoriFilter !== 'ALL' && u.gender !== kategoriFilter) return false;
      const st = String(u.statusKeaktifan || 'Aktif').trim().toLowerCase();
      if (statusFilter === 'Aktif' && !isStatusAktif(u.statusKeaktifan)) return false;
      if (statusFilter === 'Nonaktif' && isStatusAktif(u.statusKeaktifan)) return false;
      if (statusFilter === 'Cuti' && !st.includes('cuti')) return false;
      if (statusFilter === 'Mutasi' && !st.includes('mutasi')) return false;
      const uidUpper = u.id.trim().toUpperCase();
      if (kelSet && !kelSet.has(uidUpper)) return false;
      if (provinsiFilter && u.provinsiPenempatan !== provinsiFilter) return false;
      if (terminFilter) {
        const userTermin = terminByUserId.get(uidUpper) || '';
        if (terminFilter === 'NONE' && userTermin) return false;
        if (terminFilter !== 'NONE' && userTermin !== terminFilter) return false;
      }
      if (kinerjaFilter !== 'all') {
        const hasRep = laporanStatusByUserId.repSet.has(uidUpper);
        const verSt = laporanStatusByUserId.verMap.get(uidUpper) || '';
        if (kinerjaFilter === 'belum_isi' && hasRep) return false;
        if (kinerjaFilter === 'sudah_isi' && !hasRep) return false;
        if (kinerjaFilter === 'terverifikasi' && !verSt.includes('terima') && !verSt.includes('setuju') && !verSt.includes('verif')) return false;
        if (kinerjaFilter === 'menunggu' && (!hasRep || verSt.includes('terima') || verSt.includes('setuju') || verSt.includes('verif'))) return false;
      }
      return true;
    });
  }, [
    daiUsers,
    kategoriFilter,
    statusFilter,
    kelompokFilter,
    kelompokList,
    provinsiFilter,
    terminFilter,
    terminByUserId,
    kinerjaFilter,
    laporanStatusByUserId,
  ]);

  const activeSmartRecipients = useMemo(
    () => matchedDaiList.filter((u) => !excludedDaiIds.includes(u.id)),
    [matchedDaiList, excludedDaiIds]
  );

  const manualRecipients = useMemo(() => {
    const lines = manualText
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const out: Array<{ phone: string; name?: string }> = [];
    const seen = new Set<string>();
    lines.forEach((line) => {
      const parts = line.split('|').map((p) => p.trim());
      const ph = normalizeWhatsApp(parts[0] || '');
      if (ph && ph.length >= 10 && !seen.has(ph)) {
        seen.add(ph);
        out.push({ phone: ph, name: parts[1] || '' });
      }
    });
    return out;
  }, [manualText]);

  const controlledJidSet = useMemo(() => new Set(auditRules.map((r) => r.groupJid)), [auditRules]);
  const displayedGroups = useMemo(() => {
    if (!onlyControlledGroups) return groups;
    if (auditRules.length === 0) return groups;
    const fromRules: WaLiveGroupItem[] = auditRules.map((r) => {
      const live = groups.find((g) => g.jid === r.groupJid);
      return (
        live || {
          jid: r.groupJid,
          name: r.groupName,
          topic: '',
          ownerJid: '',
          inviteLink: '',
          participantCount: 0,
          participants: [],
        }
      );
    });
    return fromRules;
  }, [onlyControlledGroups, groups, auditRules]);

  const handleValidateManualNumbers = async () => {
    if (manualRecipients.length === 0) return;
    setValidatingManual(true);
    try {
      const res = await apiService.waCheckNumber({
        phones: manualRecipients.slice(0, 50).map((r) => r.phone),
        sessionId: effectiveSessionId,
      });
      if (!res.gatewayConnected) {
        onToast(res.message || 'Perangkat WA belum terhubung.');
        return;
      }
      const activeSet = new Set(
        res.results.filter((r) => r.isRegistered === true).map((r) => r.phone)
      );
      const inactiveCount = res.results.filter((r) => r.isRegistered === false).length;
      if (inactiveCount > 0) {
        const cleaned = manualRecipients
          .filter((r) => activeSet.has(r.phone))
          .map((r) => (r.name ? `${r.phone} | ${r.name}` : r.phone))
          .join('\n');
        setManualText(cleaned);
        onToast(`${inactiveCount} nomor tidak aktif di WhatsApp telah disaring. Tersisa ${activeSet.size} nomor aktif.`);
      } else {
        onToast(`Semua ${res.results.length} nomor terverifikasi aktif di WhatsApp.`);
      }
    } finally {
      setValidatingManual(false);
    }
  };

  const handleAttachFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      onToast('Ukuran file lampiran maksimal 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64: String(reader.result || ''),
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleDispatch = async () => {
    const cleanMessages = messageVariants.map((m) => m.trim()).filter(Boolean);
    if (cleanMessages.length === 0 && !attachedFile) {
      onToast('Isi pesan WhatsApp wajib diisi.');
      return;
    }
    if (!effectiveSessionId) {
      onToast('Pilih perangkat WhatsApp pengirim terlebih dahulu.');
      return;
    }

    setSending(true);
    try {
      // Case 1: Send to WA Groups
      if (targetSource === 'groups') {
        if (selectedGroupJids.length === 0) {
          onToast('Pilih minimal 1 grup WA tujuan.');
          return;
        }
        let okCount = 0;
        let failCount = 0;
        for (const gid of selectedGroupJids) {
          const res = await apiService.waSendGroupMessage({
            sessionId: effectiveSessionId,
            groupId: gid,
            message: cleanMessages[0] || '',
            tagAll: tagAllGroup,
            ...actor,
          });
          if (res.ok) okCount++;
          else failCount++;
        }
        onToast(`Pesan grup selesai: ${okCount} berhasil${failCount > 0 ? `, ${failCount} gagal` : ''}.`);
        if (okCount > 0) {
          setSelectedGroupJids([]);
          onSentSuccess();
        }
        return;
      }

      // Case 2: Broadcast to Smart Dai Filter or Manual Numbers
      const recipients =
        targetSource === 'smart_dai'
          ? activeSmartRecipients.map((u) => ({
              phone: normalizeWhatsApp(u.whatsapp || ''),
              name: u.namaLengkap,
            }))
          : manualRecipients;

      if (recipients.length === 0) {
        onToast('Daftar penerima masih kosong.');
        return;
      }

      const validTimes = scheduledTimes.filter(Boolean).map((dt) => new Date(dt).toISOString());
      if (scheduleType === 'scheduled' && validTimes.length === 0) {
        onToast('Pilih minimal 1 tanggal & jam jadwal pengiriman.');
        return;
      }

      const defaultTitle =
        title.trim() ||
        (targetSource === 'smart_dai'
          ? `BC Dai (${kinerjaFilter === 'belum_isi' ? `Belum Lapor ${formatBulanLabel(kinerjaBulan)}` : statusFilter}) · ${recipients.length} orang`
          : `BC Manual · ${recipients.length} nomor`);

      const res = await apiService.waCreateBroadcast({
        sessionId: effectiveSessionId,
        title: defaultTitle,
        recipients,
        messages: cleanMessages,
        scheduleType,
        scheduledAt: scheduleType === 'scheduled' && validTimes.length === 1 ? validTimes[0] : undefined,
        scheduledTimes: scheduleType === 'scheduled' && validTimes.length > 1 ? validTimes : undefined,
        recurrence:
          scheduleType === 'recurring'
            ? { frequency: recurrenceFreq, time: recurrenceTime }
            : undefined,
        delayMinSec,
        delayMaxSec,
        batchSize,
        batchDelaySec,
        fileBase64: attachedFile?.base64,
        fileName: attachedFile?.fileName,
        fileMimeType: attachedFile?.mimeType,
        ...actor,
      });

      if (res.ok) {
        onToast(`Broadcast "${defaultTitle}" berhasil dijadwalkan ke ${recipients.length} penerima di WAGate!`);
        setTitle('');
        setAttachedFile(null);
        onSentSuccess();
      } else {
        onToast(res.error || 'Gagal membuat kampanye broadcast.');
      }
    } finally {
      setSending(false);
    }
  };

  const previewText = useMemo(() => {
    const sampleName =
      targetSource === 'smart_dai' && activeSmartRecipients[0]
        ? activeSmartRecipients[0].namaLengkap
        : 'Ust. Ahmad Fauzan';
    return (messageVariants[0] || 'Pratinjau isi pesan WhatsApp akan tampil di sini...')
      .replace(/\{nama\}/gi, sampleName)
      .replace(/\{([^{}|]+)\|([^{}]+)\}/g, '$1');
  }, [messageVariants, targetSource, activeSmartRecipients]);

  const recipientCount =
    targetSource === 'smart_dai'
      ? activeSmartRecipients.length
      : targetSource === 'groups'
        ? selectedGroupJids.length
        : manualRecipients.length;

  return (
    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4">
      {/* LEFT 7 COLS: TARGET & COMPOSER */}
      <div className="xl:col-span-7 space-y-4">
        {/* Step 1: Perangkat & Sumber Penerima */}
        <div className="surface-card p-4 space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Filter className="w-4 h-4 text-[#00a884]" />
              1. Pilih Tujuan Pengiriman
            </h3>
            <select
              value={effectiveSessionId}
              onChange={(e) => setSessionId(e.target.value)}
              className="input-field w-auto min-w-[200px] text-xs py-1.5"
            >
              {devices.length === 0 && <option value="">Belum ada perangkat WA</option>}
              {devices.map((d) => (
                <option key={d.sessionId} value={d.sessionId}>
                  {d.connected ? '🟢' : '🔴'} {d.name || d.sessionId}
                </option>
              ))}
            </select>
          </div>

          <div className="grid grid-cols-3 gap-2">
            {[
              { id: 'smart_dai' as const, label: 'Filter Cerdas Dai', icon: Sparkles },
              { id: 'groups' as const, label: 'Grup WA Terdaftar', icon: Users },
              { id: 'manual' as const, label: 'Input Manual', icon: FileText },
            ].map((tab) => {
              const Icon = tab.icon;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setTargetSource(tab.id)}
                  className={`py-2 px-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                    targetSource === tab.id ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* SMART DAI FILTER */}
          {targetSource === 'smart_dai' && (
            <div className="space-y-3 pt-1">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                <select
                  className="input-field text-xs"
                  value={kategoriFilter}
                  onChange={(e) => setKategoriFilter(e.target.value as 'ALL' | 'L' | 'P')}
                >
                  <option value="ALL">Kategori: Dai & Daiyah</option>
                  <option value="L">Dai (Ikhwan) Saja</option>
                  <option value="P">Daiyah (Akhwat) Saja</option>
                </select>
                <select
                  className="input-field text-xs"
                  value={statusFilter}
                  onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
                >
                  <option value="Aktif">Status: Aktif</option>
                  <option value="Nonaktif">Status: Tidak Aktif</option>
                  <option value="Cuti">Status: Cuti</option>
                  <option value="Mutasi">Status: Mutasi</option>
                  <option value="Semua">Status: Semua</option>
                </select>
                <select
                  className="input-field text-xs"
                  value={kelompokFilter}
                  onChange={(e) => setKelompokFilter(e.target.value)}
                >
                  <option value="">Semua Kelompok</option>
                  {kelompokList.map((k) => (
                    <option key={k.id} value={k.id}>
                      {k.namaKelompok} ({k.memberIds?.length || 0})
                    </option>
                  ))}
                </select>
                <select
                  className="input-field text-xs"
                  value={provinsiFilter}
                  onChange={(e) => setProvinsiFilter(e.target.value)}
                >
                  <option value="">Semua Provinsi ({provinsiOptions.length})</option>
                  {provinsiOptions.map((p) => (
                    <option key={p} value={p}>
                      {p}
                    </option>
                  ))}
                </select>
                <select
                  className="input-field text-xs"
                  value={kinerjaFilter}
                  onChange={(e) => setKinerjaFilter(e.target.value as typeof kinerjaFilter)}
                >
                  <option value="all">Kinerja: Semua</option>
                  <option value="belum_isi">Belum Mengisi Laporan Kinerja</option>
                  <option value="sudah_isi">Sudah Mengisi Laporan Kinerja</option>
                  <option value="menunggu">Menunggu Verifikasi Laporan</option>
                  <option value="terverifikasi">Laporan Sudah Terverifikasi</option>
                </select>
                {kinerjaFilter !== 'all' ? (
                  <select
                    className="input-field text-xs"
                    value={kinerjaBulan}
                    onChange={(e) => setKinerjaBulan(e.target.value)}
                  >
                    {availableMonths.map((b) => (
                      <option key={b} value={b}>
                        Bulan: {formatBulanLabel(b)}
                      </option>
                    ))}
                  </select>
                ) : (
                  <select
                    className="input-field text-xs"
                    value={terminFilter}
                    onChange={(e) => setTerminFilter(e.target.value)}
                  >
                    <option value="">Semua Termin Kafalah</option>
                    <option value="1">Termin 1</option>
                    <option value="2">Termin 2</option>
                    <option value="3">Termin 3</option>
                    <option value="NONE">Belum Punya Termin</option>
                  </select>
                )}
              </div>

              <div className="surface-muted rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-bold">
                    Penerima Terpilih: <span className="text-[#00a884]">{activeSmartRecipients.length}</span> / {matchedDaiList.length} Dai
                  </span>
                  {excludedDaiIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setExcludedDaiIds([])}
                      className="text-[11px] font-semibold text-[#00a884] hover:underline"
                    >
                      Pilih Semua Lagi
                    </button>
                  )}
                </div>
                <div className="max-h-40 overflow-y-auto divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                  {matchedDaiList.slice(0, 100).map((u) => {
                    const checked = !excludedDaiIds.includes(u.id);
                    return (
                      <label key={u.id} className="flex items-center justify-between gap-2 py-1 cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            className="accent-[#00a884]"
                            checked={checked}
                            onChange={(e) => {
                              setExcludedDaiIds((prev) =>
                                e.target.checked ? prev.filter((x) => x !== u.id) : [...prev, u.id]
                              );
                            }}
                          />
                          <span className="truncate font-medium">{u.namaLengkap}</span>
                          <span className="text-[10px] opacity-60 shrink-0">{u.provinsiPenempatan || ''}</span>
                        </div>
                        <span className="font-mono text-[11px] opacity-75 shrink-0">{normalizeWhatsApp(u.whatsapp || '')}</span>
                      </label>
                    );
                  })}
                  {matchedDaiList.length > 100 && (
                    <div className="pt-1.5 text-[11px] text-center opacity-70">
                      + {matchedDaiList.length - 100} Dai lainnya tetap ikut terkirim.
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* GROUPS TARGET */}
          {targetSource === 'groups' && (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                  <input
                    type="checkbox"
                    className="accent-[#00a884]"
                    checked={onlyControlledGroups}
                    onChange={(e) => setOnlyControlledGroups(e.target.checked)}
                  />
                  Tampilkan Grup Terkontrol Saja ({auditRules.length})
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold text-[#00a884]">
                  <input
                    type="checkbox"
                    className="accent-[#00a884]"
                    checked={tagAllGroup}
                    onChange={(e) => setTagAllGroup(e.target.checked)}
                  />
                  Sebut Semua Anggota (@tagAll)
                </label>
              </div>
              <div className="max-h-48 overflow-y-auto border rounded-xl p-2 space-y-1 text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
                {displayedGroups.length === 0 ? (
                  <div className="p-4 text-center opacity-60">Belum ada grup WA terdaftar.</div>
                ) : (
                  displayedGroups.map((g) => {
                    const checked = selectedGroupJids.includes(g.jid);
                    return (
                      <label key={g.jid} className="flex items-center justify-between gap-2 p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer">
                        <div className="flex items-center gap-2 min-w-0">
                          <input
                            type="checkbox"
                            className="accent-[#00a884]"
                            checked={checked}
                            onChange={(e) =>
                              setSelectedGroupJids((prev) =>
                                e.target.checked ? [...prev, g.jid] : prev.filter((x) => x !== g.jid)
                              )
                            }
                          />
                          <span className="font-semibold truncate">{g.name}</span>
                        </div>
                        {controlledJidSet.has(g.jid) && (
                          <span className="text-[10px] font-bold px-1.5 py-0.5 rounded bg-[#00a884]/15 text-[#00a884]">
                            Terkontrol
                          </span>
                        )}
                      </label>
                    );
                  })
                )}
              </div>
            </div>
          )}

          {/* MANUAL INPUT */}
          {targetSource === 'manual' && (
            <div className="space-y-2 pt-1">
              <textarea
                rows={4}
                value={manualText}
                onChange={(e) => setManualText(e.target.value)}
                placeholder={'Masukkan nomor WA (1 per baris). Format opsional dengan nama: 081234567890 | Ust. Ahmad'}
                className="input-field text-xs font-mono"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <span style={{ color: 'var(--text-muted)' }}>
                  Terdeteksi <strong>{manualRecipients.length}</strong> nomor valid.
                </span>
                <button
                  type="button"
                  disabled={validatingManual || manualRecipients.length === 0}
                  onClick={() => void handleValidateManualNumbers()}
                  className="btn-secondary text-[11px] py-1 px-2.5"
                >
                  {validatingManual ? <Loader2 className="w-3 h-3 animate-spin" /> : <ShieldCheck className="w-3 h-3 text-[#00a884]" />}
                  Saring Hanya Nomor WA Aktif
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Step 2: Isi Pesan & Variasi */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
              2. Susun Pesan WhatsApp
            </h3>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => {
                  const copy = [...messageVariants];
                  copy[0] = (copy[0] || '') + ' {nama}';
                  setMessageVariants(copy);
                }}
                className="btn-secondary text-[11px] py-1 px-2"
              >
                + {'{nama}'}
              </button>
              {targetSource !== 'groups' && (
                <button
                  type="button"
                  onClick={() => setMessageVariants((prev) => [...prev, ''])}
                  className="btn-secondary text-[11px] py-1 px-2"
                >
                  <Plus className="w-3 h-3" />
                  Variasi Pesan
                </button>
              )}
            </div>
          </div>

          {targetSource !== 'groups' && (
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul Kampanye Broadcast (opsional, tampil di Riwayat BC)"
              className="input-field text-xs"
            />
          )}

          <div className="space-y-2.5">
            {messageVariants.map((val, idx) => (
              <div key={idx} className="space-y-1">
                {messageVariants.length > 1 && (
                  <div className="flex items-center justify-between text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    <span>Variasi Pesan #{idx + 1}</span>
                    <button
                      type="button"
                      onClick={() => setMessageVariants((prev) => prev.filter((_, i) => i !== idx))}
                      className="text-rose-500 hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                )}
                <textarea
                  rows={4}
                  value={val}
                  onChange={(e) => {
                    const next = [...messageVariants];
                    next[idx] = e.target.value;
                    setMessageVariants(next);
                  }}
                  placeholder="Assalamualaikum Ustadz {nama}, mohon berkenan mengisi laporan kinerja bulan ini..."
                  className="input-field text-xs leading-relaxed"
                />
              </div>
            ))}
          </div>

          {targetSource !== 'groups' && (
            <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
              <input ref={fileRef} type="file" className="hidden" onChange={handleAttachFile} />
              <button type="button" onClick={() => fileRef.current?.click()} className="btn-secondary text-xs">
                <Paperclip className="w-3.5 h-3.5" />
                {attachedFile ? 'Ganti Lampiran' : 'Lampirkan Gambar / PDF'}
              </button>
              {attachedFile && (
                <div className="flex items-center gap-2 text-xs surface-muted px-2.5 py-1 rounded-lg">
                  <span className="truncate max-w-[200px] font-semibold">{attachedFile.fileName}</span>
                  <button type="button" onClick={() => setAttachedFile(null)} className="text-rose-500">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* RIGHT 5 COLS: PREVIEW, SCHEDULE & ANTI-BAN */}
      <div className="xl:col-span-5 space-y-4">
        {/* WhatsApp Bubble Preview */}
        <div className="surface-card overflow-hidden">
          <div className="px-4 py-2.5 bg-[#008069] text-white text-xs font-bold flex items-center justify-between">
            <span>Pratinjau Pesan WhatsApp</span>
            <span className="text-[11px] opacity-90">{recipientCount} tujuan</span>
          </div>
          <div className="wa-chat-pattern p-4 min-h-[140px] flex flex-col justify-end">
            <div className="self-end max-w-[92%] rounded-xl rounded-tr-xs bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] px-3 py-2 text-xs shadow-xs whitespace-pre-wrap break-words">
              {attachedFile && (
                <div className="mb-1.5 rounded-lg bg-black/5 dark:bg-white/10 px-2 py-1 text-[11px] font-semibold flex items-center gap-1.5">
                  <Paperclip className="w-3 h-3 text-[#00a884]" />
                  {attachedFile.fileName}
                </div>
              )}
              {previewText}
              <div className="text-right text-[10px] opacity-60 mt-1">Sekarang ✓✓</div>
            </div>
          </div>
        </div>

        {/* Jadwal & Anti-Blokir (for Broadcast) */}
        {targetSource !== 'groups' && (
          <div className="surface-card p-4 space-y-3 text-xs">
            <h4 className="font-bold text-sm flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
              <CalendarClock className="w-4 h-4 text-[#00a884]" />
              3. Jadwal &amp; Keamanan Pengiriman
            </h4>

            <div className="grid grid-cols-3 gap-1.5">
              {[
                { id: 'now' as const, label: 'Kirim Sekarang' },
                { id: 'scheduled' as const, label: 'Terjadwal' },
                { id: 'recurring' as const, label: 'Berulang' },
              ].map((s) => (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => setScheduleType(s.id)}
                  className={`py-1.5 px-2 rounded-lg border font-bold ${
                    scheduleType === s.id ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                  }`}
                >
                  {s.label}
                </button>
              ))}
            </div>

            {scheduleType === 'scheduled' && (
              <div className="space-y-2">
                {scheduledTimes.map((val, i) => (
                  <div key={i} className="flex items-center gap-1.5">
                    <input
                      type="datetime-local"
                      value={val}
                      onChange={(e) => {
                        const next = [...scheduledTimes];
                        next[i] = e.target.value;
                        setScheduledTimes(next);
                      }}
                      className="input-field flex-1 text-xs"
                    />
                    {scheduledTimes.length > 1 && (
                      <button
                        type="button"
                        onClick={() => setScheduledTimes((prev) => prev.filter((_, idx) => idx !== i))}
                        className="p-2 text-rose-500"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                ))}
                <button
                  type="button"
                  onClick={() => setScheduledTimes((prev) => [...prev, ''])}
                  className="text-[11px] font-bold text-[#00a884] hover:underline flex items-center gap-1"
                >
                  <Plus className="w-3 h-3" />
                  Tambah Multi-Jadwal Tanggal/Jam
                </button>
              </div>
            )}

            {scheduleType === 'recurring' && (
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={recurrenceFreq}
                  onChange={(e) => setRecurrenceFreq(e.target.value as 'daily' | 'weekly' | 'monthly')}
                  className="input-field text-xs"
                >
                  <option value="daily">Setiap Hari</option>
                  <option value="weekly">Setiap Pekan</option>
                  <option value="monthly">Setiap Bulan</option>
                </select>
                <input
                  type="time"
                  value={recurrenceTime}
                  onChange={(e) => setRecurrenceTime(e.target.value)}
                  className="input-field text-xs"
                />
              </div>
            )}

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jeda Acak Min (detik)
                </label>
                <input
                  type="number"
                  min={1}
                  max={60}
                  value={delayMinSec}
                  onChange={(e) => setDelayMinSec(Math.max(1, Number(e.target.value) || 3))}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jeda Acak Maks (detik)
                </label>
                <input
                  type="number"
                  min={delayMinSec}
                  max={120}
                  value={delayMaxSec}
                  onChange={(e) => setDelayMaxSec(Math.max(delayMinSec, Number(e.target.value) || 8))}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Istirahat Tiap (pesan)
                </label>
                <input
                  type="number"
                  min={0}
                  max={200}
                  value={batchSize}
                  onChange={(e) => setBatchSize(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field text-xs"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Lama Istirahat (detik)
                </label>
                <input
                  type="number"
                  min={0}
                  max={600}
                  value={batchDelaySec}
                  onChange={(e) => setBatchDelaySec(Math.max(0, Number(e.target.value) || 0))}
                  className="input-field text-xs"
                />
              </div>
            </div>
          </div>
        )}

        {/* Submit Button */}
        <button
          type="button"
          disabled={sending || recipientCount === 0}
          onClick={() => void handleDispatch()}
          className="btn-primary w-full py-3 text-sm"
          style={{ backgroundColor: '#00a884', color: '#ffffff' }}
        >
          {sending ? (
            <Loader2 className="w-4 h-4 animate-spin" />
          ) : (
            <Send className="w-4 h-4" />
          )}
          {sending
            ? 'Memproses Pengiriman...'
            : targetSource === 'groups'
              ? `Kirim ke ${recipientCount} Grup WA`
              : scheduleType === 'now'
                ? `Kirim Broadcast Sekarang (${recipientCount} Penerima)`
                : `Jadwalkan Broadcast (${recipientCount} Penerima)`}
        </button>

        {targetSource === 'smart_dai' && kinerjaFilter === 'belum_isi' && (
          <div className="surface-muted p-3 rounded-xl text-[11px] flex items-start gap-2" style={{ color: 'var(--text-secondary)' }}>
            <CheckCircle2 className="w-4 h-4 text-[#00a884] shrink-0 mt-0.5" />
            <span>
              Filter <strong>Belum Mengisi Laporan Kinerja</strong> aktif untuk bulan <strong>{formatBulanLabel(kinerjaBulan)}</strong>.
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
