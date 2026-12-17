import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  Eye,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Tag,
  Trash2,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { SmartLoader } from '../../components/SmartLoader';
import { apiService } from '../../services/apiService';
import type {
  KelompokDai,
  WaKinerjaReminderConfig,
  WaKinerjaReminderGroupTarget,
  WaKinerjaReminderPreviewItem,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
} from '../../types/sapadai';
import {
  DEFAULT_REMINDER_TEMPLATE,
  WA_REMINDER_PLACEHOLDERS,
} from './waNotifDefaults';

interface WaKinerjaReminderTabProps {
  config: WaNotifAutomationConfig;
  triggersStatus?: { queueTriggerActive: boolean; reminderTriggerActive: boolean } | null;
  loadingConfig: boolean;
  savingConfig: boolean;
  syncingTriggers: boolean;
  groups: WaLiveGroupItem[];
  loadingGroups: boolean;
  kelompokList: KelompokDai[];
  actor: { actorId: string; actorName: string; actorRole: string };
  onChangeConfig: (next: WaNotifAutomationConfig) => void;
  onSaveConfig: (next?: WaNotifAutomationConfig) => Promise<void>;
  onSyncTriggers: () => Promise<void>;
  onRefreshGroups: () => Promise<void>;
  onToast: (msg: string) => void;
}

export const WaKinerjaReminderTab: React.FC<WaKinerjaReminderTabProps> = ({
  config,
  triggersStatus,
  loadingConfig,
  savingConfig,
  syncingTriggers,
  groups,
  loadingGroups,
  kelompokList,
  actor,
  onChangeConfig,
  onSaveConfig,
  onSyncTriggers,
  onRefreshGroups,
  onToast,
}) => {
  const rem = config.kinerjaReminder;
  const tplRef = useRef<HTMLTextAreaElement | null>(null);

  // Add hour form
  const [newHour, setNewHour] = useState('12:00');

  // Add target group form
  const [pickGroupJid, setPickGroupJid] = useState('');
  const [manualGroupJid, setManualGroupJid] = useState('');
  const [manualGroupName, setManualGroupName] = useState('');
  const [pickGender, setPickGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [pickKelompok, setPickKelompok] = useState('');

  // Placeholder modal
  const [showPlaceholderModal, setShowPlaceholderModal] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Preview & Send Now
  const [bulanOverride, setBulanOverride] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previews, setPreviews] = useState<WaKinerjaReminderPreviewItem[]>([]);
  const [previewBulanLabel, setPreviewBulanLabel] = useState('');
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [sendingNow, setSendingNow] = useState(false);

  const updateRem = (patch: Partial<WaKinerjaReminderConfig>) => {
    onChangeConfig({
      ...config,
      kinerjaReminder: {
        ...rem,
        ...patch,
      },
    });
  };

  const uniqueKelompokNames = useMemo(
    () => Array.from(new Set(kelompokList.map((k) => k.namaKelompok).filter(Boolean))).sort(),
    [kelompokList]
  );

  const handleAddHour = () => {
    const clean = newHour.trim();
    if (!/^\d{2}:\d{2}$/.test(clean)) {
      onToast('Format jam tidak valid (gunakan HH:mm).');
      return;
    }
    if (rem.sendHours.includes(clean)) {
      onToast(`Jam ${clean} WITA sudah ada di daftar jadwal.`);
      return;
    }
    updateRem({ sendHours: [...rem.sendHours, clean].sort() });
  };

  const handleRemoveHour = (hr: string) => {
    if (rem.sendHours.length <= 1) {
      onToast('Minimal harus ada 1 jam pengiriman.');
      return;
    }
    updateRem({ sendHours: rem.sendHours.filter((h) => h !== hr) });
  };

  const handleAddTargetGroup = () => {
    const selectedLive = groups.find((g) => g.jid === pickGroupJid);
    const jid = (selectedLive?.jid || manualGroupJid).trim();
    const name = (selectedLive?.name || manualGroupName || jid).trim();
    if (!jid) {
      onToast('Pilih grup dari daftar Wapisender atau masukkan ID/JID Grup secara manual.');
      return;
    }
    const duplicate = rem.targetGroups.some(
      (g) =>
        g.jid === jid &&
        g.genderFilter === pickGender &&
        (g.kelompokFilter || '') === pickKelompok
    );
    if (duplicate) {
      onToast('Grup dengan filter yang sama sudah terdaftar.');
      return;
    }
    const nextItem: WaKinerjaReminderGroupTarget = {
      jid,
      name,
      genderFilter: pickGender,
      kelompokFilter: pickKelompok || undefined,
    };
    updateRem({ targetGroups: [...rem.targetGroups, nextItem] });
    setPickGroupJid('');
    setManualGroupJid('');
    setManualGroupName('');
    setPickKelompok('');
    onToast(`Grup "${name}" ditambahkan ke daftar tujuan reminder.`);
  };

  const handleRemoveTargetGroup = (idx: number) => {
    updateRem({ targetGroups: rem.targetGroups.filter((_, i) => i !== idx) });
  };

  const insertPlaceholder = (token: string) => {
    const el = tplRef.current;
    const prev = rem.template || '';
    let next = `${prev}${prev && !prev.endsWith(' ') && !prev.endsWith('\n') ? ' ' : ''}${token}`;
    if (el && typeof el.selectionStart === 'number') {
      const start = el.selectionStart;
      const end = el.selectionEnd ?? start;
      next = prev.slice(0, start) + token + prev.slice(end);
      window.setTimeout(() => {
        el.focus();
        const pos = start + token.length;
        el.setSelectionRange(pos, pos);
      }, 20);
    }
    updateRem({ template: next });
    onToast(`Placeholder ${token} disisipkan ke template reminder.`);
  };

  const copyPlaceholder = async (token: string) => {
    try {
      await navigator.clipboard.writeText(token);
      setCopiedToken(token);
      window.setTimeout(() => setCopiedToken(null), 1500);
    } catch {
      onToast(`Salin manual: ${token}`);
    }
  };

  const handleLoadPreview = async () => {
    setLoadingPreview(true);
    try {
      const res = await apiService.previewKinerjaReminder(actor, config, bulanOverride.trim());
      if (res.ok) {
        setPreviews(res.previews);
        setPreviewBulanLabel(res.bulanLabel || '');
        onToast(`Preview rekap periode ${res.bulanLabel || ''} berhasil dimuat dari Google Sheets.`);
      } else {
        onToast(res.error || 'Gagal memuat preview rekap reminder.');
      }
    } finally {
      setLoadingPreview(false);
    }
  };

  const handleSendReminderNow = async () => {
    setSendingNow(true);
    try {
      const res = await apiService.sendKinerjaReminderNow(actor, config, bulanOverride.trim());
      setConfirmSendOpen(false);
      if (res.ok) {
        onToast(
          `Reminder Laporan Kinerja (${res.bulanLabel || ''}) terkirim ke ${res.sentCount} grup${res.failedCount > 0 ? `, gagal ${res.failedCount}` : ''}.`
        );
      } else {
        onToast(res.error || 'Gagal mengirim reminder laporan kinerja.');
      }
    } finally {
      setSendingNow(false);
    }
  };

  const inputStyle: React.CSSProperties = {
    borderColor: 'var(--border-subtle)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
  };

  if (loadingConfig) {
    return (
      <div className="surface-card p-10 flex items-center justify-center">
        <SmartLoader label="Memuat pengaturan reminder laporan kinerja..." />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {/* ====================================================================
          HEADER + MASTER SWITCH + SAVE & TRIGGER SYNC
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <CalendarClock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Reminder Otomatis Laporan Kinerja ke Grup Dai</span>
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Mengirim rekap otomatis ke Grup WhatsApp Dai berisi daftar nama yang <strong>Sudah Mengisi</strong>, <strong>Belum Mengisi</strong>, dan <strong>Ditolak / Perlu Revisi</strong> secara berkala pada rentang tanggal dan jam WITA yang ditentukan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              disabled={syncingTriggers}
              onClick={() => void onSyncTriggers()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>
                {syncingTriggers
                  ? 'Menyinkronkan...'
                  : triggersStatus?.reminderTriggerActive
                    ? 'Trigger GAS Aktif'
                    : 'Aktifkan Trigger GAS'}
              </span>
            </button>
            <button
              type="button"
              disabled={savingConfig}
              onClick={() => void onSaveConfig()}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Save className="h-3.5 w-3.5" />
              <span>{savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Reminder'}</span>
            </button>
          </div>
        </div>

        {/* Master Toggle Banner */}
        <div
          className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3 transition-all"
          style={{
            borderColor: rem.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
            backgroundColor: rem.enabled ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
          }}
        >
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl"
              style={{
                backgroundColor: 'var(--bg-surface)',
                color: rem.enabled ? 'var(--accent-primary)' : 'var(--text-muted)',
              }}
            >
              <CalendarClock className="h-4 w-4" />
            </div>
            <div>
              <div className="font-bold text-xs flex flex-wrap items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                <span>Status Pengiriman Reminder Otomatis</span>
                <span
                  className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                  style={{
                    backgroundColor: rem.enabled ? 'var(--accent-primary)' : 'var(--bg-surface)',
                    color: rem.enabled ? '#ffffff' : 'var(--text-muted)',
                  }}
                >
                  {rem.enabled ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </div>
              <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Jadwal aktif: setiap <strong>tanggal {rem.startDay} s/d {rem.endDay}</strong> setiap bulan pada jam{' '}
                <strong className="font-mono-code">{rem.sendHours.join(', ')} WITA</strong> untuk periode{' '}
                <strong>{rem.targetPeriodMode === 'prev_month' ? 'Bulan Sebelumnya' : 'Bulan Berjalan'}</strong>.
              </p>
            </div>
          </div>
          <label className="relative inline-flex items-center cursor-pointer shrink-0">
            <input
              type="checkbox"
              className="sr-only peer"
              checked={rem.enabled}
              onChange={(e) => updateRem({ enabled: e.target.checked })}
            />
            <div
              className="w-11 h-6 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:after:translate-x-5"
              style={{
                backgroundColor: rem.enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
              }}
            />
          </label>
        </div>
      </div>

      {/* ====================================================================
          JADWAL TANGGAL & JAM + DAFTAR GRUP DAI TUJUAN
          ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Schedule Settings */}
        <div className="lg:col-span-5 surface-card p-5 space-y-4">
          <div className="flex items-center gap-2">
            <Clock className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              1. Jadwal Tanggal &amp; Jam (WITA)
            </h3>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                Mulai Tanggal
              </label>
              <input
                type="number"
                min={1}
                max={28}
                value={rem.startDay}
                onChange={(e) => {
                  const v = Math.max(1, Math.min(28, Number(e.target.value) || 1));
                  updateRem({ startDay: v, endDay: Math.max(v, rem.endDay) });
                }}
                className="w-full rounded-xl border px-3 py-2 font-mono-code font-bold tabular-nums"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                Sampai Tanggal
              </label>
              <input
                type="number"
                min={rem.startDay}
                max={31}
                value={rem.endDay}
                onChange={(e) => {
                  const v = Math.max(rem.startDay, Math.min(31, Number(e.target.value) || 5));
                  updateRem({ endDay: v });
                }}
                className="w-full rounded-xl border px-3 py-2 font-mono-code font-bold tabular-nums"
                style={inputStyle}
              />
            </div>
          </div>

          <div>
            <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-primary)' }}>
              Periode Laporan yang Diingatkan
            </label>
            <select
              value={rem.targetPeriodMode}
              onChange={(e) =>
                updateRem({
                  targetPeriodMode: e.target.value === 'current_month' ? 'current_month' : 'prev_month',
                })
              }
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={inputStyle}
            >
              <option value="prev_month">Bulan Sebelumnya (Disarankan untuk tgl 1–5)</option>
              <option value="current_month">Bulan Berjalan (Untuk reminder akhir bulan)</option>
            </select>
          </div>

          {/* Multi-Hour List */}
          <div className="space-y-2">
            <label className="block font-semibold text-[11px]" style={{ color: 'var(--text-primary)' }}>
              Jam Kirim Harian (WITA)
            </label>
            <div className="flex flex-wrap gap-1.5">
              {rem.sendHours.map((hr) => (
                <span
                  key={hr}
                  className="inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1 font-mono-code font-bold tabular-nums text-[11px]"
                  style={{
                    borderColor: 'var(--accent-primary)',
                    backgroundColor: 'var(--accent-soft)',
                    color: 'var(--accent-primary)',
                  }}
                >
                  <Clock className="h-3 w-3" />
                  <span>{hr} WITA</span>
                  <button
                    type="button"
                    onClick={() => handleRemoveHour(hr)}
                    className="hover:opacity-70 cursor-pointer"
                    aria-label={`Hapus jam ${hr}`}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </span>
              ))}
            </div>

            <div className="flex items-center gap-2 pt-1">
              <input
                type="time"
                value={newHour}
                onChange={(e) => setNewHour(e.target.value)}
                className="rounded-xl border px-3 py-1.5 font-mono-code text-xs"
                style={inputStyle}
              />
              <button
                type="button"
                onClick={handleAddHour}
                className="btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Jam</span>
              </button>
            </div>
          </div>

          {/* Content checkboxes */}
          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div className="font-bold text-[11px]" style={{ color: 'var(--text-primary)' }}>
              Rincian Nama yang Ditampilkan di Pesan Rekap
            </div>
            <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={rem.includeSubmittedNames}
                onChange={(e) => updateRem({ includeSubmittedNames: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--accent-primary)]"
              />
              <span>Tampilkan daftar nama <strong>Sudah Mengisi</strong></span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={rem.includeNotSubmittedNames}
                onChange={(e) => updateRem({ includeNotSubmittedNames: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--accent-primary)]"
              />
              <span>Tampilkan daftar nama <strong>Belum Mengisi</strong></span>
            </label>
            <label className="flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={rem.includeRejectedNames}
                onChange={(e) => updateRem({ includeRejectedNames: e.target.checked })}
                className="h-4 w-4 rounded accent-[var(--accent-primary)]"
              />
              <span>Tampilkan daftar nama <strong>Ditolak / Perlu Revisi</strong></span>
            </label>
          </div>
        </div>

        {/* Right: Target Groups Manager */}
        <div className="lg:col-span-7 surface-card p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <div>
                <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  2. Grup Dai Tujuan Reminder ({rem.targetGroups.length})
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Bisa pilih lebih dari 1 grup dengan filter Dai (Ikhwan), Daiyah (Akhwat), atau Kelompok tertentu.
                </p>
              </div>
            </div>
            <button
              type="button"
              disabled={loadingGroups}
              onClick={() => void onRefreshGroups()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGroups ? 'animate-spin' : ''}`} />
              <span>{loadingGroups ? 'Memuat...' : `Segarkan Grup (${groups.length})`}</span>
            </button>
          </div>

          {/* Add Group Form */}
          <div
            className="rounded-2xl border p-3.5 space-y-3"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Pilih Grup WhatsApp
                </label>
                <select
                  value={pickGroupJid}
                  onChange={(e) => setPickGroupJid(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                >
                  <option value="">-- Pilih dari Daftar Grup Wapisender --</option>
                  {groups.map((g) => (
                    <option key={g.jid} value={g.jid}>
                      {g.name} ({g.participantCount} anggota)
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Atau JID Grup Manual (Opsional)
                </label>
                <input
                  type="text"
                  value={manualGroupJid}
                  onChange={(e) => setManualGroupJid(e.target.value)}
                  placeholder="120363xxxxxxxx@g.us"
                  disabled={Boolean(pickGroupJid)}
                  className="w-full rounded-xl border px-3 py-2 font-mono-code text-xs disabled:opacity-50"
                  style={inputStyle}
                />
              </div>
            </div>

            {!pickGroupJid && manualGroupJid.trim() && (
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Nama Tampilan Grup Manual
                </label>
                <input
                  type="text"
                  value={manualGroupName}
                  onChange={(e) => setManualGroupName(e.target.value)}
                  placeholder="Contoh: Grup Dai Utusan Pusat"
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                />
              </div>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end">
              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Cakupan Dai / Daiyah
                </label>
                <select
                  value={pickGender}
                  onChange={(e) => setPickGender(e.target.value as 'ALL' | 'L' | 'P')}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                >
                  <option value="ALL">Semua (Dai &amp; Daiyah)</option>
                  <option value="L">Khusus Dai (Ikhwan)</option>
                  <option value="P">Khusus Daiyah (Akhwat)</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Filter Kelompok (Opsional)
                </label>
                <select
                  value={pickKelompok}
                  onChange={(e) => setPickKelompok(e.target.value)}
                  className="w-full rounded-xl border px-3 py-2 text-xs"
                  style={inputStyle}
                >
                  <option value="">Semua Kelompok</option>
                  {uniqueKelompokNames.map((namaKel) => (
                    <option key={namaKel} value={namaKel}>
                      {namaKel}
                    </option>
                  ))}
                </select>
              </div>

              <button
                type="button"
                onClick={handleAddTargetGroup}
                className="btn-primary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Grup</span>
              </button>
            </div>
          </div>

          {/* Configured Groups List */}
          {rem.targetGroups.length === 0 ? (
            <div
              className="rounded-xl border border-dashed p-5 text-center text-[11px]"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
            >
              <AlertCircle className="h-5 w-5 mx-auto mb-1 opacity-60" />
              Belum ada Grup Dai tujuan dipilih. Tambahkan minimal 1 grup di atas agar reminder dapat dikirim.
            </div>
          ) : (
            <div className="space-y-2">
              {rem.targetGroups.map((grp, idx) => (
                <div
                  key={`${grp.jid}-${idx}`}
                  className="rounded-xl border px-3.5 py-2.5 flex items-center justify-between gap-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="min-w-0">
                    <div className="font-bold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                      {grp.name}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10px]">
                      <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                        {grp.jid}
                      </span>
                      <span
                        className="rounded px-1.5 py-0.5 font-bold"
                        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                      >
                        {grp.genderFilter === 'L'
                          ? 'Khusus Dai'
                          : grp.genderFilter === 'P'
                            ? 'Khusus Daiyah'
                            : 'Semua Dai & Daiyah'}
                      </span>
                      {grp.kelompokFilter && (
                        <span
                          className="rounded px-1.5 py-0.5 font-bold"
                          style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}
                        >
                          {grp.kelompokFilter}
                        </span>
                      )}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleRemoveTargetGroup(idx)}
                    className="p-1.5 rounded-lg cursor-pointer hover:opacity-80 shrink-0"
                    style={{ color: 'var(--status-danger)' }}
                    aria-label="Hapus grup tujuan"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* ====================================================================
          TEMPLATE PESAN REMINDER
          ==================================================================== */}
      <div className="surface-card p-5 space-y-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              3. Format Template Pesan Reminder Kinerja
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Sesuaikan redaksi pesan pengingat. Gunakan tombol daftar personalisasi untuk menyisipkan jumlah &amp; daftar nama otomatis.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowPlaceholderModal(true)}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer"
            >
              <Tag className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Daftar Personalisasi ({WA_REMINDER_PLACEHOLDERS.length} Placeholder)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                updateRem({ template: DEFAULT_REMINDER_TEMPLATE });
                onToast('Template reminder dikembalikan ke format default.');
              }}
              className="btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-2 text-[11px] font-semibold cursor-pointer"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Reset Default</span>
            </button>
          </div>
        </div>

        <textarea
          ref={tplRef}
          rows={12}
          value={rem.template}
          onChange={(e) => updateRem({ template: e.target.value })}
          className="w-full rounded-xl border p-3.5 font-mono-code text-[11px] leading-relaxed"
          style={inputStyle}
        />
      </div>

      {/* ====================================================================
          PREVIEW DATA AKTUAL GOOGLE SHEETS & KIRIM SEKARANG
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Eye className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>4. Preview Rekap Aktual &amp; Kirim Manual</span>
            </h3>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Tarik data nyata dari Google Sheets (<span className="font-mono-code">01_SDM</span>, <span className="font-mono-code">05_Laporan_Kinerja</span>, &amp; <span className="font-mono-code">16_Verifikasi_Kinerja</span>) untuk melihat isi pesan persis seperti yang akan diterima grup.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <input
              type="text"
              value={bulanOverride}
              onChange={(e) => setBulanOverride(e.target.value)}
              placeholder="Periode opsional (mis. November 2026)"
              className="w-56 rounded-xl border px-3 py-2 text-xs"
              style={inputStyle}
            />
            <button
              type="button"
              disabled={loadingPreview}
              onClick={() => void handleLoadPreview()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{loadingPreview ? 'Memuat Data...' : 'Muat Preview Rekap'}</span>
            </button>
            <button
              type="button"
              disabled={sendingNow || rem.targetGroups.length === 0}
              onClick={() => setConfirmSendOpen(true)}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Kirim Reminder Sekarang</span>
            </button>
          </div>
        </div>

        {loadingPreview ? (
          <div className="py-8 flex justify-center">
            <SmartLoader label="Menghitung rekap laporan Dai dari Google Sheets..." />
          </div>
        ) : previews.length > 0 ? (
          <div className="space-y-4">
            {previewBulanLabel && (
              <div className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                Periode Rekap: {previewBulanLabel}
              </div>
            )}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
              {previews.map((pv, idx) => (
                <div
                  key={`${pv.groupJid}-${idx}`}
                  className="rounded-2xl border p-4 space-y-3"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <div className="font-bold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                      {pv.groupName}
                    </div>
                    <span
                      className="rounded-md px-2 py-0.5 text-[10px] font-bold tabular-nums"
                      style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                    >
                      {pv.persenSudah}% Selesai
                    </span>
                  </div>

                  {/* Stats row */}
                  <div className="grid grid-cols-4 gap-2 text-center">
                    <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Total</div>
                      <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {pv.totalDai}
                      </div>
                    </div>
                    <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--status-success)' }}>Sudah</div>
                      <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--status-success)' }}>
                        {pv.jmlSudah}
                      </div>
                    </div>
                    <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--status-warning)' }}>Belum</div>
                      <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--status-warning)' }}>
                        {pv.jmlBelum}
                      </div>
                    </div>
                    <div className="rounded-xl p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                      <div className="text-[10px]" style={{ color: 'var(--status-danger)' }}>Ditolak</div>
                      <div className="text-sm font-extrabold tabular-nums" style={{ color: 'var(--status-danger)' }}>
                        {pv.jmlDitolak}
                      </div>
                    </div>
                  </div>

                  <div
                    className="rounded-xl border p-3 max-h-80 overflow-y-auto"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                  >
                    <pre
                      className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {pv.renderedMessage}
                    </pre>
                  </div>
                </div>
              ))}
            </div>
          </div>
        ) : (
          <div
            className="rounded-xl border border-dashed p-5 text-center text-[11px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            Klik <strong>Muat Preview Rekap</strong> untuk melihat statistik &amp; isi pesan aktual dari data Google Sheets.
          </div>
        )}
      </div>

      {/* ====================================================================
          MODAL DAFTAR PERSONALISASI REMINDER
          ==================================================================== */}
      <AppModal
        open={showPlaceholderModal}
        onClose={() => setShowPlaceholderModal(false)}
        maxWidthClass="max-w-3xl"
        title="Daftar Personalisasi (Placeholder) Reminder Kinerja"
        subtitle="Klik Sisipkan untuk memasukkan variabel rekap otomatis ke template pesan reminder."
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
          {WA_REMINDER_PLACEHOLDERS.map((ph) => (
            <div
              key={ph.token}
              className="rounded-xl border p-3 flex flex-col justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <code
                    className="rounded-md px-2 py-0.5 font-mono-code text-[11px] font-bold"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    {ph.token}
                  </code>
                  <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {ph.category}
                  </span>
                </div>
                <div className="mt-1 font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                  {ph.label}
                </div>
                <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {ph.description}
                </div>
                <div className="mt-1 text-[10px] whitespace-pre-line" style={{ color: 'var(--text-muted)' }}>
                  Contoh: {ph.sample}
                </div>
              </div>
              <div className="flex items-center gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={() => insertPlaceholder(ph.token)}
                  className="btn-primary flex-1 rounded-lg px-2.5 py-1.5 text-[11px] font-bold cursor-pointer"
                >
                  Sisipkan
                </button>
                <button
                  type="button"
                  onClick={() => void copyPlaceholder(ph.token)}
                  className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  {copiedToken === ph.token ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                  <span>{copiedToken === ph.token ? 'Disalin' : 'Salin'}</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      </AppModal>

      {/* ====================================================================
          MODAL KONFIRMASI KIRIM SEKARANG
          ==================================================================== */}
      <AppModal
        open={confirmSendOpen}
        onClose={() => !sendingNow && setConfirmSendOpen(false)}
        maxWidthClass="max-w-md"
        title="Konfirmasi Kirim Reminder Laporan Kinerja"
        footer={
          <>
            <button
              type="button"
              disabled={sendingNow}
              onClick={() => setConfirmSendOpen(false)}
              className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Batal
            </button>
            <button
              type="button"
              disabled={sendingNow}
              onClick={() => void handleSendReminderNow()}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              <span>{sendingNow ? 'Mengirim ke Grup...' : 'Ya, Kirim Sekarang'}</span>
            </button>
          </>
        }
      >
        <div className="space-y-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <p>
            Pesan rekap laporan kinerja akan langsung dikirimkan sekarang melalui Wapisender ke{' '}
            <strong style={{ color: 'var(--text-primary)' }}>{rem.targetGroups.length} grup tujuan</strong>:
          </p>
          <ul className="list-disc pl-5 space-y-1">
            {rem.targetGroups.map((g, idx) => (
              <li key={`${g.jid}-${idx}`} style={{ color: 'var(--text-primary)' }}>
                <strong>{g.name}</strong>{' '}
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  ({g.genderFilter === 'L' ? 'Dai' : g.genderFilter === 'P' ? 'Daiyah' : 'Semua'}
                  {g.kelompokFilter ? ` · ${g.kelompokFilter}` : ''})
                </span>
              </li>
            ))}
          </ul>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Pastikan Anda sudah menekan tombol <strong>Simpan Pengaturan Reminder</strong> jika ingin jadwal &amp; template terbaru juga aktif untuk pengiriman otomatis.
          </p>
        </div>
      </AppModal>
    </div>
  );
};
