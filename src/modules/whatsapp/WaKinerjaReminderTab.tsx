import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  CalendarClock,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Eye,
  FileText,
  Mail,
  MapPin,
  MessageSquare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldAlert,
  Smartphone,
  Tag,
  Timer,
  Trash2,
  UserCheck,
  Users,
  X,
  Zap,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { NumericInput } from '../../components/NumericInput';
import { apiService } from '../../services/apiService';
import type {
  KelompokDai,
  KinerjaReminderSendMode,
  WaKinerjaCountdownConfig,
  WaKinerjaPersonalReminderConfig,
  WaKinerjaPreOpenConfig,
  WaKinerjaReminderConfig,
  WaKinerjaReminderGroupTarget,
  WaKinerjaReminderPreviewBundle,
  WaLiveGroupItem,
  WaNotifAutomationConfig,
} from '../../types/sapadai';
import {
  DEFAULT_COUNTDOWN_CLOSE_TEMPLATE,
  DEFAULT_COUNTDOWN_OPEN_TEMPLATE,
  DEFAULT_COUNTDOWN_REMINDER_TEMPLATE,
  DEFAULT_KINERJA_REMINDER_CONFIG,
  DEFAULT_PERSONAL_MESSAGE,
  DEFAULT_PERSONAL_REJECTED_MESSAGE,
  DEFAULT_PERSONAL_SUBJECT,
  DEFAULT_PREOPEN_ARAHAN_UMUM,
  DEFAULT_PREOPEN_FORMAT_LAPORAN,
  DEFAULT_PREOPEN_FORMAT_PERSETUJUAN,
  DEFAULT_REMINDER_TEMPLATE,
  WA_REMINDER_PLACEHOLDERS,
  interpolateClientNotifTemplate,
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
  onSaveConfig: (next?: WaNotifAutomationConfig) => Promise<boolean | void>;
  onSyncTriggers: () => Promise<void>;
  onRefreshGroups: () => Promise<void>;
  onToast: (msg: string) => void;
}

type ReminderSubTab = 'pre_open' | 'countdown' | 'personal' | 'daily_recap';

function computeClientPreOpenHour(pre: WaKinerjaPreOpenConfig, cd: WaKinerjaCountdownConfig): string {
  const manual = String(pre.manualSendHour || '').trim();
  if (/^\d{2}:\d{2}$/.test(manual)) return manual;
  const parts = String(cd.openTime || '00:00').split(':');
  const openMin = (Number(parts[0]) || 0) * 60 + (Number(parts[1]) || 0);
  const shift = Math.max(1, Math.min(48, Number(pre.hoursBeforeOpen) || 6)) * 60;
  const res = (((openMin - shift) % 1440) + 1440) % 1440;
  return `${String(Math.floor(res / 60)).padStart(2, '0')}:${String(res % 60).padStart(2, '0')}`;
}

function generateIntervalHours(intervalHours: number): string[] {
  const step = Math.max(1, Math.min(12, Math.round(intervalHours) || 6));
  const list: string[] = [];
  for (let h = 0; h < 24; h += step) {
    list.push(`${String(h).padStart(2, '0')}:00`);
  }
  return list;
}

/** Komponen kecil pratinjau gelembung pesan bergaya WhatsApp / Email */
const LiveMessagePreviewBox: React.FC<{
  title: string;
  badge?: string;
  content: string;
  subtitle?: string;
  variant?: 'whatsapp' | 'email';
  subject?: string;
  maxHeightClass?: string;
}> = ({ title, badge, content, subtitle, variant = 'whatsapp', subject, maxHeightClass = 'max-h-[380px]' }) => {
  return (
    <div
      className="rounded-xl border overflow-hidden flex flex-col"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: variant === 'whatsapp' ? 'color-mix(in srgb, var(--status-success) 5%, var(--surface-card))' : 'var(--surface-muted)',
      }}
    >
      <div
        className="px-3.5 py-2 border-b flex flex-wrap items-center justify-between gap-2"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--surface-card)',
        }}
      >
        <div className="min-w-0">
          <div className="text-[11.5px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
            <Eye className="w-3.5 h-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="truncate">{title}</span>
          </div>
          {subtitle && (
            <p className="text-[10.5px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
              {subtitle}
            </p>
          )}
        </div>
        {badge && (
          <span
            className="text-[10px] font-bold px-2 py-0.5 rounded-full shrink-0"
            style={{
              backgroundColor: 'color-mix(in srgb, var(--accent-primary) 12%, transparent)',
              color: 'var(--accent-primary)',
            }}
          >
            {badge}
          </span>
        )}
      </div>
      <div className={`p-3.5 overflow-y-auto ${maxHeightClass}`}>
        {variant === 'email' && subject && (
          <div
            className="mb-2.5 pb-2 border-b text-[11.5px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>Subjek: </span>
            <span className="font-bold">{subject}</span>
          </div>
        )}
        <div
          className="rounded-xl p-3 border text-[12px] leading-relaxed whitespace-pre-wrap break-words font-sans shadow-xs"
          style={{
            backgroundColor: 'var(--surface-card)',
            borderColor: 'var(--border-subtle)',
            color: 'var(--text-primary)',
          }}
        >
          {content || '_(Template kosong)_'}
        </div>
      </div>
    </div>
  );
};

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
  const preOpen: WaKinerjaPreOpenConfig = rem.preOpen || DEFAULT_KINERJA_REMINDER_CONFIG.preOpen!;
  const countdown: WaKinerjaCountdownConfig = rem.countdown || DEFAULT_KINERJA_REMINDER_CONFIG.countdown!;
  const personal: WaKinerjaPersonalReminderConfig = rem.personal || DEFAULT_KINERJA_REMINDER_CONFIG.personal!;

  const [activeSubTab, setActiveSubTab] = useState<ReminderSubTab>('pre_open');
  const [groupsExpanded, setGroupsExpanded] = useState<boolean>(rem.targetGroups.length === 0);

  // Add hour states
  const [newRecapHour, setNewRecapHour] = useState('12:00');
  const [newCdDailyHour, setNewCdDailyHour] = useState('16:00');
  const [newCdLastDayHour, setNewCdLastDayHour] = useState('21:00');

  // Add target group states
  const [pickGroupJid, setPickGroupJid] = useState('');
  const [manualGroupJid, setManualGroupJid] = useState('');
  const [manualGroupName, setManualGroupName] = useState('');
  const [pickGender, setPickGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [pickKelompok, setPickKelompok] = useState('');

  // Placeholder picker modal
  const [showPlaceholderModal, setShowPlaceholderModal] = useState(false);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);
  const activeFieldInsertRef = useRef<((token: string) => void) | null>(null);

  // Realtime Preview Bundle
  const [bulanOverride, setBulanOverride] = useState('');
  const [loadingPreview, setLoadingPreview] = useState(false);
  const [previewBundle, setPreviewBundle] = useState<WaKinerjaReminderPreviewBundle | null>(null);
  const [selectedPersonalIdx, setSelectedPersonalIdx] = useState(0);
  const [selectedRecapGroupIdx, setSelectedRecapGroupIdx] = useState(0);
  const didAutoLoadRef = useRef(false);

  // Confirm Send Modal & Save visual feedback
  const [confirmMode, setConfirmMode] = useState<KinerjaReminderSendMode | null>(null);
  const [sendingMode, setSendingMode] = useState<KinerjaReminderSendMode | null>(null);
  const [hasUnsaved, setHasUnsaved] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const updateRem = (patch: Partial<WaKinerjaReminderConfig>) => {
    setHasUnsaved(true);
    setJustSaved(false);
    onChangeConfig({
      ...config,
      kinerjaReminder: {
        ...rem,
        ...patch,
      },
    });
  };

  const handleSaveClick = async () => {
    const ok = await onSaveConfig(config);
    if (ok !== false) {
      setHasUnsaved(false);
      setJustSaved(true);
      window.setTimeout(() => setJustSaved(false), 3500);
    }
  };

  const updatePreOpen = (patch: Partial<WaKinerjaPreOpenConfig>) => {
    updateRem({ preOpen: { ...preOpen, ...patch } });
  };

  const updateCountdown = (patch: Partial<WaKinerjaCountdownConfig>) => {
    updateRem({ countdown: { ...countdown, ...patch } });
  };

  const updatePersonal = (patch: Partial<WaKinerjaPersonalReminderConfig>) => {
    updateRem({ personal: { ...personal, ...patch } });
  };

  const uniqueKelompokNames = useMemo(
    () => Array.from(new Set(kelompokList.map((k) => k.namaKelompok).filter(Boolean))).sort(),
    [kelompokList]
  );

  const lastPreviewFetchAtRef = useRef<number>(0);
  const previewInFlightRef = useRef<boolean>(false);

  const handleLoadPreview = useCallback(
    async (silent = false) => {
      if (previewInFlightRef.current && silent) return;
      previewInFlightRef.current = true;
      setLoadingPreview(true);
      try {
        const res = await apiService.previewKinerjaReminder(actor, config, bulanOverride.trim());
        if (res.ok) {
          const nextPreviews = res.previews || [];
          const nextSamples = res.personalPreview?.samples || [];
          lastPreviewFetchAtRef.current = Date.now();
          setPreviewBundle({
            bulanLabel: res.bulanLabel || res.bulan || '',
            bulanKapital: res.bulanKapital || (res.bulanLabel || '').toUpperCase(),
            countdownInfo: res.countdownInfo,
            preOpenPreviews: res.preOpenPreviews,
            countdownPreviews: res.countdownPreviews,
            personalPreview: res.personalPreview,
            previews: nextPreviews,
            timestamp: res.timestamp,
          });
          setSelectedPersonalIdx((prev) =>
            nextSamples.length > 0 ? Math.min(prev, nextSamples.length - 1) : 0
          );
          setSelectedRecapGroupIdx((prev) =>
            nextPreviews.length > 0 ? Math.min(prev, nextPreviews.length - 1) : 0
          );
          if (!silent) {
            onToast(`Preview realtime periode ${res.bulanLabel || 'aktif'} berhasil diperbarui dari Google Sheets.`);
          }
        } else if (!silent) {
          onToast(res.error || 'Gagal memuat preview realtime.');
        }
      } catch (err) {
        if (!silent) {
          onToast(err instanceof Error ? err.message : 'Gagal memuat preview realtime.');
        }
      } finally {
        previewInFlightRef.current = false;
        setLoadingPreview(false);
      }
    },
    [actor, bulanOverride, config, onToast]
  );

  const handleLoadPreviewRef = useRef(handleLoadPreview);
  useEffect(() => {
    handleLoadPreviewRef.current = handleLoadPreview;
  }, [handleLoadPreview]);

  useEffect(() => {
    if (!didAutoLoadRef.current) {
      didAutoLoadRef.current = true;
      void handleLoadPreviewRef.current(true);
    }
  }, []);

  // Sinkronisasi realtime otomatis saat ada laporan masuk, verifikasi baru, atau perubahan kelompok
  useEffect(() => {
    const unsub = apiService.onDomainSyncUpdated((ev) => {
      if (
        ev.type === 'kinerja_report' ||
        ev.type === 'kinerja_verifikasi' ||
        ev.type === 'kelompok'
      ) {
        void handleLoadPreviewRef.current(true);
      }
    });
    return unsub;
  }, []);

  // Muat ulang diam-diam saat pindah ke sub-tab Rekap Harian / Pengingat Personal bila data > 15 detik
  useEffect(() => {
    if (activeSubTab !== 'daily_recap' && activeSubTab !== 'personal') return;
    if (Date.now() - lastPreviewFetchAtRef.current > 15_000) {
      void handleLoadPreviewRef.current(true);
    }
  }, [activeSubTab]);

  // Auto-refresh lembut tiap 45 detik saat membuka Rekap Harian / Personal dan saat kembali ke tab browser
  useEffect(() => {
    const onVisible = () => {
      if (document.visibilityState === 'visible' && Date.now() - lastPreviewFetchAtRef.current > 20_000) {
        void handleLoadPreviewRef.current(true);
      }
    };
    document.addEventListener('visibilitychange', onVisible);
    const timer = window.setInterval(() => {
      if (
        document.visibilityState === 'visible' &&
        (activeSubTab === 'daily_recap' || activeSubTab === 'personal') &&
        Date.now() - lastPreviewFetchAtRef.current > 40_000
      ) {
        void handleLoadPreviewRef.current(true);
      }
    }, 45_000);
    return () => {
      document.removeEventListener('visibilitychange', onVisible);
      window.clearInterval(timer);
    };
  }, [activeSubTab]);

  // Base live variables combining real backend data + instant edits
  const liveBaseVars = useMemo<Record<string, string | number>>(() => {
    const cd = previewBundle?.countdownInfo;
    const now = new Date();
    const bulanLabel = previewBundle?.bulanLabel || bulanOverride.trim() || 'Bulan Laporan';
    const sampleGrp = rem.targetGroups[0];
    return {
      bulan: bulanLabel,
      bulan_kapital: bulanLabel.toUpperCase(),
      hari_tanggal_contoh: cd?.hariTanggalContoh || 'Selasa, 1 Desember 2026',
      tgl_buka: countdown.openDay,
      tgl_tutup: countdown.closeDay,
      sisa_hari: cd?.sisaHari ?? 3,
      sisa_jam: cd?.sisaJam ?? 12,
      sisa_menit: cd?.sisaMenit ?? 30,
      sisa_waktu: cd?.sisaWaktuTeks || '3 hari, 12 jam, 30 menit',
      nama_grup: sampleGrp?.name || 'Contoh Grup Kelompok Dai',
      kelompok: sampleGrp?.kelompokFilter || 'Semua Kelompok',
      tanggal: now.toLocaleDateString('id-ID'),
      jam: now.toTimeString().slice(0, 5),
      waktu_wita: previewBundle?.timestamp || `${now.toLocaleDateString('id-ID')} ${now.toTimeString().slice(0, 5)} WITA`,
      tahun: now.getFullYear(),
      nama_aplikasi: 'SAPADAI',
      link_aplikasi: rem.appShortLink || 'https://s.wahdah.or.id/sapadai',
    };
  }, [previewBundle, bulanOverride, countdown.openDay, countdown.closeDay, rem.targetGroups, rem.appShortLink]);

  // Live rendered Pre-Open messages (instant update as admin types!)
  const livePreOpen = useMemo(
    () => ({
      formatLaporan: interpolateClientNotifTemplate(preOpen.templateFormatLaporan, liveBaseVars),
      formatPersetujuan: interpolateClientNotifTemplate(preOpen.templateFormatPersetujuan, liveBaseVars),
      arahanUmum: interpolateClientNotifTemplate(preOpen.templateArahanUmum, liveBaseVars),
      computedHour: computeClientPreOpenHour(preOpen, countdown),
    }),
    [preOpen, countdown, liveBaseVars]
  );

  // Live rendered Countdown messages (instant update as admin types!)
  const liveCountdown = useMemo(
    () => ({
      open: interpolateClientNotifTemplate(countdown.templateOpen, liveBaseVars),
      countdown: interpolateClientNotifTemplate(countdown.templateCountdown, liveBaseVars),
      close: interpolateClientNotifTemplate(countdown.templateClose, liveBaseVars),
    }),
    [countdown.templateOpen, countdown.templateCountdown, countdown.templateClose, liveBaseVars]
  );

  // Live rendered Personal message for selected real Dai sample
  const personalSamples = previewBundle?.personalPreview?.samples || [];
  const activePersonalSample = personalSamples[selectedPersonalIdx] || personalSamples[0] || null;
  const livePersonalPreview = useMemo(() => {
    const isRejected = activePersonalSample
      ? activePersonalSample.statusLaporan.toLowerCase().includes('tolak')
      : false;
    const pVars: Record<string, string | number> = {
      ...liveBaseVars,
      nama_dai: activePersonalSample?.namaDai || 'Ustaz Ahmad bin Muhammad (Contoh)',
      id_dai: activePersonalSample?.idDai || 'SDI140420260101',
      kelompok: activePersonalSample?.kelompok || 'Kelompok A',
      provinsi: activePersonalSample?.provinsi || 'Sulawesi Selatan',
      status_laporan: activePersonalSample?.statusLaporan || 'Belum Masuk',
      catatan_tolak: activePersonalSample?.catatanTolak || 'Mohon lengkapi dokumentasi kegiatan halaqah.',
    };
    const tpl = isRejected ? personal.rejectedMessageTemplate : personal.messageTemplate;
    return {
      isRejected,
      subject: interpolateClientNotifTemplate(personal.subjectTemplate, pVars),
      body: interpolateClientNotifTemplate(tpl, pVars),
    };
  }, [activePersonalSample, liveBaseVars, personal.subjectTemplate, personal.messageTemplate, personal.rejectedMessageTemplate]);

  // Helper add/remove hours
  const addHourToList = (current: string[], hourVal: string, setter: (next: string[]) => void) => {
    const clean = hourVal.trim();
    if (!/^\d{2}:\d{2}$/.test(clean)) {
      onToast('Format jam tidak valid (gunakan HH:mm, mis. 08:00).');
      return;
    }
    if (current.includes(clean)) {
      onToast(`Jam ${clean} WITA sudah ada.`);
      return;
    }
    setter([...current, clean].sort());
  };

  const removeHourFromList = (current: string[], hourVal: string, setter: (next: string[]) => void) => {
    if (current.length <= 1) {
      onToast('Minimal harus ada 1 jam kirim.');
      return;
    }
    setter(current.filter((h) => h !== hourVal));
  };

  // Target group handlers
  const handleAddTargetGroup = () => {
    let jid = '';
    let name = '';
    if (pickGroupJid) {
      const found = groups.find((g) => g.jid === pickGroupJid);
      jid = pickGroupJid;
      name = found?.name || pickGroupJid;
    } else if (manualGroupJid.trim()) {
      jid = manualGroupJid.trim();
      name = manualGroupName.trim() || jid;
    } else {
      onToast('Pilih Grup WAGate terlebih dahulu atau masukkan JID Grup secara manual.');
      return;
    }
    if (rem.targetGroups.some((t) => t.jid === jid && t.kelompokFilter === pickKelompok)) {
      onToast('Grup dengan filter kelompok tersebut sudah ada di daftar tujuan.');
      return;
    }
    const nextGroup: WaKinerjaReminderGroupTarget = {
      jid,
      name,
      genderFilter: pickGender,
      kelompokFilter: pickKelompok,
    };
    updateRem({ targetGroups: [...rem.targetGroups, nextGroup] });
    setPickGroupJid('');
    setManualGroupJid('');
    setManualGroupName('');
    setPickKelompok('');
    onToast(`Grup "${name}" ditambahkan ke daftar tujuan reminder.`);
  };

  const handleRemoveTargetGroup = (idx: number) => {
    updateRem({ targetGroups: rem.targetGroups.filter((_, i) => i !== idx) });
  };

  const handleCopyToken = (token: string) => {
    if (activeFieldInsertRef.current) {
      activeFieldInsertRef.current(token);
      setShowPlaceholderModal(false);
      onToast(`Placeholder ${token} disisipkan.`);
      return;
    }
    if (navigator.clipboard) {
      navigator.clipboard.writeText(token).catch(() => {});
    }
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 1500);
  };

  const openPlaceholderPicker = (onInsert?: (token: string) => void) => {
    activeFieldInsertRef.current = onInsert || null;
    setShowPlaceholderModal(true);
  };

  const handleConfirmSendNow = async () => {
    if (!confirmMode) return;
    const mode = confirmMode;
    setSendingMode(mode);
    try {
      const res = await apiService.sendKinerjaReminderNow(actor, config, bulanOverride.trim(), mode);
      if (res.ok) {
        onToast(res.message || `Pengiriman (${mode}) berhasil diproses.`);
        setConfirmMode(null);
      } else {
        onToast(res.error || 'Gagal mengirim pengingat.');
      }
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal mengirim pengingat.');
    } finally {
      setSendingMode(null);
    }
  };

  const placeholderCategories = useMemo(() => {
    const map = new Map<string, typeof WA_REMINDER_PLACEHOLDERS>();
    for (const ph of WA_REMINDER_PLACEHOLDERS) {
      const list = map.get(ph.category) || [];
      list.push(ph);
      map.set(ph.category, list);
    }
    return Array.from(map.entries());
  }, []);

  const allTriggersActive = Boolean(triggersStatus?.queueTriggerActive && triggersStatus?.reminderTriggerActive);
  const activeGroupCount = rem.targetGroups.length;
  const activePreOpenFormatsCount =
    (preOpen.sendFormatLaporan ? 1 : 0) +
    (preOpen.sendFormatPersetujuan ? 1 : 0) +
    (preOpen.sendArahanUmum ? 1 : 0);

  const confirmModeMeta: Record<
    KinerjaReminderSendMode,
    { title: string; summary: string; detail: string; btnLabel: string }
  > = {
    pre_open: {
      title: 'Kirim Paket Format Pra-Buka Sekarang?',
      summary: `Akan menjadwalkan ${activePreOpenFormatsCount} pesan format (Laporan, Persetujuan, Arahan Umum) ke ${activeGroupCount} grup kelompok.`,
      detail: `Grup pertama langsung terkirim sekarang, grup berikutnya menyusul otomatis setiap jeda ${preOpen.groupDelayMinutes} menit via Antrean WAGate (jeda antar pesan ${preOpen.messageStepDelaySec} detik).`,
      btnLabel: 'Ya, Kirim Paket Pra-Buka',
    },
    open: {
      title: 'Kirim Notifikasi Pembukaan Laporan?',
      summary: `Mengirim pemberitahuan bahwa pengisian Laporan Kinerja ${liveBaseVars.bulan} resmi DIBUKA ke ${activeGroupCount} grup kelompok.`,
      detail: `Jeda antar grup ${countdown.groupDelayMinutes} menit melalui Antrean WAGate.`,
      btnLabel: 'Ya, Kirim Notif Pembukaan',
    },
    countdown: {
      title: 'Kirim Pengingat Hitung Mundur Sekarang?',
      summary: `Mengirim pengingat sisa waktu (${liveBaseVars.sisa_waktu}) ke ${activeGroupCount} grup kelompok.`,
      detail: `Jeda antar grup ${countdown.groupDelayMinutes} menit melalui Antrean WAGate.`,
      btnLabel: 'Ya, Kirim Countdown',
    },
    close: {
      title: 'Kirim Notifikasi Penutupan Laporan?',
      summary: `Mengirim pemberitahuan bahwa pengisian Laporan Kinerja ${liveBaseVars.bulan} resmi DITUTUP ke ${activeGroupCount} grup kelompok.`,
      detail: `Jeda antar grup ${countdown.groupDelayMinutes} menit melalui Antrean WAGate.`,
      btnLabel: 'Ya, Kirim Notif Penutupan',
    },
    personal: {
      title: 'Kirim Pengingat Personal ke Dai Belum/Ditolak?',
      summary: `Menargetkan ${previewBundle?.personalPreview?.totalEligible ?? '?'} Dai aktif yang berstatus Belum Masuk atau Ditolak pada periode ${liveBaseVars.bulan}.`,
      detail: `Jalur aktif: ${[
        personal.sendEmail ? 'Email (lajnahdai.dpp@gmail.com)' : null,
        personal.sendApp ? 'Notifikasi Aplikasi' : null,
        personal.sendWaJapri ? 'WA Japri (Antrean Terjadwal)' : null,
      ]
        .filter(Boolean)
        .join(' + ') || 'Tidak ada jalur aktif'}.`,
      btnLabel: 'Ya, Kirim Pengingat Personal',
    },
    daily_recap: {
      title: 'Kirim Rekap Harian per Provinsi ke Grup?',
      summary: `Mengirim rekap 4 status (Belum, Ditolak, Menunggu, Diterima) yang dikelompokkan per Provinsi (urut Kode Wilayah) ke ${activeGroupCount} grup kelompok.`,
      detail: `Jeda antar grup ${rem.dailyRecapGroupDelayMinutes ?? 2} menit melalui Antrean WAGate.`,
      btnLabel: 'Ya, Kirim Rekap Harian',
    },
  };

  const currentRecapPreviews = previewBundle?.previews || [];
  const activeRecapItem = currentRecapPreviews[selectedRecapGroupIdx] || currentRecapPreviews[0] || null;

  return (
    <div className="space-y-4">
      {/* 1. HEADER & MASTER CONTROLS */}
      <div
        className="rounded-2xl border p-4 sm:p-5 space-y-4"
        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div>
            <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <CalendarClock className="w-5 h-5" style={{ color: 'var(--accent-primary)' }} />
              Sistem Reminder Otomatis Laporan Kinerja (4 Modul Terpadu)
            </h3>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Mengelola Format Pra-Buka (H-1), Pembukaan/Countdown/Penutupan, Pengingat Personal (Email &amp; Aplikasi), dan Rekap Harian per Provinsi (WAGate).
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void onSyncTriggers()}
              disabled={syncingTriggers}
              className="px-3 py-2 rounded-xl border text-xs font-semibold flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-50"
              style={{
                borderColor: allTriggersActive ? 'var(--status-success)' : 'var(--border-subtle)',
                color: allTriggersActive ? 'var(--status-success)' : 'var(--text-primary)',
                backgroundColor: allTriggersActive
                  ? 'color-mix(in srgb, var(--status-success) 8%, var(--surface-card))'
                  : 'var(--surface-muted)',
              }}
            >
              <Zap className={`w-3.5 h-3.5 ${syncingTriggers ? 'animate-pulse' : ''}`} />
              {syncingTriggers
                ? 'Menyinkronkan...'
                : allTriggersActive
                  ? 'Jadwal Otomatis GAS Aktif'
                  : 'Aktifkan Jadwal Otomatis GAS'}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveClick()}
              disabled={savingConfig}
              className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 shadow-sm transition hover:opacity-95 disabled:opacity-60 cursor-pointer"
              style={{
                backgroundColor: justSaved
                  ? 'var(--status-success)'
                  : 'var(--accent-primary)',
              }}
            >
              {savingConfig ? (
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
              ) : justSaved ? (
                <Check className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              {savingConfig
                ? 'Menyimpan...'
                : justSaved
                  ? 'Tersimpan!'
                  : hasUnsaved
                    ? 'Simpan Perubahan •'
                    : 'Simpan Semua Pengaturan'}
            </button>
          </div>
        </div>
        {(config.updatedAt || loadingConfig) && (
          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] -mt-2" style={{ color: 'var(--text-muted)' }}>
            <span>
              {config.updatedAt
                ? `Terakhir disimpan: ${config.updatedAt}${config.updatedBy ? ` oleh ${config.updatedBy}` : ''}`
                : 'Belum pernah disimpan ke server'}
            </span>
            {loadingConfig && (
              <span className="inline-flex items-center gap-1" style={{ color: 'var(--accent-primary)' }}>
                <RefreshCw className="w-3 h-3 animate-spin" /> Menyinkronkan pengaturan server...
              </span>
            )}
          </div>
        )}

        {/* Master Switch + Global Config Bar */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
          <div
            className="lg:col-span-5 rounded-xl border p-3.5 flex items-center justify-between gap-3"
            style={{
              borderColor: rem.enabled ? 'var(--status-success)' : 'var(--border-subtle)',
              backgroundColor: rem.enabled
                ? 'color-mix(in srgb, var(--status-success) 6%, var(--surface-card))'
                : 'var(--surface-muted)',
            }}
          >
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Master Pengiriman Otomatis
                </span>
                <span
                  className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                  style={{
                    backgroundColor: rem.enabled
                      ? 'color-mix(in srgb, var(--status-success) 16%, transparent)'
                      : 'var(--surface-card)',
                    color: rem.enabled ? 'var(--status-success)' : 'var(--text-muted)',
                  }}
                >
                  {rem.enabled ? 'AKTIF' : 'NONAKTIF'}
                </span>
              </div>
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                {rem.enabled
                  ? 'Semua modul yang diaktifkan akan berjalan otomatis sesuai jadwal WITA.'
                  : 'Aktifkan saklar ini lalu simpan agar Trigger GAS menjalankan jadwal otomatis.'}
              </p>
            </div>
            <button
              type="button"
              onClick={() => updateRem({ enabled: !rem.enabled })}
              aria-label="Toggle Master Reminder"
              className="w-12 h-6 rounded-full p-0.5 transition-colors flex items-center shrink-0"
              style={{
                backgroundColor: rem.enabled ? 'var(--status-success)' : 'var(--border-subtle)',
                justifyContent: rem.enabled ? 'flex-end' : 'flex-start',
              }}
            >
              <span className="w-5 h-5 rounded-full bg-white shadow-sm block" />
            </button>
          </div>

          <div
            className="lg:col-span-7 rounded-xl border p-3.5 grid grid-cols-1 sm:grid-cols-3 gap-2.5 items-end"
            style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
          >
            <div>
              <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Periode Laporan Target
              </label>
              <select
                value={rem.targetPeriodMode}
                onChange={(e) => updateRem({ targetPeriodMode: e.target.value as 'prev_month' | 'current_month' })}
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-medium"
                style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <option value="prev_month">Bulan Sebelumnya (Tgl 1–5)</option>
                <option value="current_month">Bulan Berjalan</option>
              </select>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Link Portal ({'{link_aplikasi}'})
              </label>
              <input
                type="text"
                value={rem.appShortLink || 'https://s.wahdah.or.id/sapadai'}
                onChange={(e) => updateRem({ appShortLink: e.target.value })}
                placeholder="https://s.wahdah.or.id/sapadai"
                className="w-full px-2.5 py-1.5 rounded-lg border text-xs"
                style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            </div>
            <div className="flex gap-1.5">
              <input
                type="text"
                value={bulanOverride}
                onChange={(e) => setBulanOverride(e.target.value)}
                placeholder="Preview bln (opsional)"
                className="w-full min-w-0 px-2.5 py-1.5 rounded-lg border text-xs"
                style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <button
                type="button"
                onClick={() => void handleLoadPreview(false)}
                disabled={loadingPreview}
                title="Muat ulang data realtime dari Google Sheets"
                className="px-3 py-1.5 rounded-lg text-xs font-bold text-white flex items-center gap-1 shrink-0 transition hover:opacity-90 disabled:opacity-50"
                style={{ backgroundColor: 'var(--accent-primary)' }}
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingPreview ? 'animate-spin' : ''}`} />
                <span className="hidden sm:inline">Realtime</span>
              </button>
            </div>
          </div>
        </div>

        {/* Live Realtime Status Strip */}
        <div
          className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-[11px]"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'color-mix(in srgb, var(--accent-primary) 5%, var(--surface-card))',
          }}
        >
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span className="font-bold" style={{ color: 'var(--accent-primary)' }}>
              Periode Preview: {liveBaseVars.bulan}
            </span>
            <span style={{ color: 'var(--text-primary)' }}>
              ⏳ Hitung Mundur Realtime: <strong>{liveBaseVars.sisa_waktu}</strong>
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              Pra-Buka: <strong style={{ color: 'var(--text-primary)' }}>H-1 · {livePreOpen.computedHour} WITA</strong>
            </span>
            <span style={{ color: 'var(--text-muted)' }}>
              Buka–Tutup: <strong style={{ color: 'var(--text-primary)' }}>Tgl {countdown.openDay} ({countdown.openTime}) – Tgl {countdown.closeDay} ({countdown.closeTime}:59 WITA)</strong>
            </span>
          </div>
          <div className="flex items-center gap-2">
            {loadingPreview ? (
              <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                Menyinkronkan data realtime...
              </span>
            ) : previewBundle?.timestamp ? (
              <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                Data Sheets per {previewBundle.timestamp}
              </span>
            ) : (
              <span className="text-[10.5px]" style={{ color: 'var(--status-warning)' }}>
                Klik "Realtime" untuk memuat data aktual
              </span>
            )}
          </div>
        </div>
      </div>

      {/* 2. SHARED TARGET GROUPS MANAGER (WAGate) */}
      <div
        className="rounded-2xl border overflow-hidden"
        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
      >
        <div
          className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 cursor-pointer"
          style={{ backgroundColor: 'var(--surface-muted)' }}
          onClick={() => setGroupsExpanded((v) => !v)}
        >
          <div className="flex items-center gap-2">
            <Users className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Daftar Grup Kelompok Dai Tujuan WAGate ({activeGroupCount} Grup)
            </span>
            {activeGroupCount === 0 && (
              <span
                className="text-[10px] font-bold px-2 py-0.5 rounded-full"
                style={{
                  backgroundColor: 'color-mix(in srgb, var(--status-warning) 18%, transparent)',
                  color: 'var(--status-warning)',
                }}
              >
                Wajib dipilih minimal 1 grup
              </span>
            )}
          </div>
          <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
            <button
              type="button"
              onClick={() => void onRefreshGroups()}
              disabled={loadingGroups}
              className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-card)', color: 'var(--text-primary)' }}
            >
              <RefreshCw className={`w-3 h-3 ${loadingGroups ? 'animate-spin' : ''}`} />
              Segarkan Grup WAGate ({groups.length})
            </button>
            <button
              type="button"
              onClick={() => setGroupsExpanded((v) => !v)}
              className="p-1 rounded-lg border"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-card)', color: 'var(--text-muted)' }}
            >
              {groupsExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
            </button>
          </div>
        </div>

        {!groupsExpanded && activeGroupCount > 0 && (
          <div className="px-4 py-2.5 flex flex-wrap gap-1.5 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            {rem.targetGroups.map((tg, idx) => (
              <span
                key={`${tg.jid}-${idx}`}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-[11px] font-semibold"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
              >
                <span>{tg.name}</span>
                <span className="text-[10px] px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  {tg.kelompokFilter || 'Semua Kelompok'}
                </span>
              </span>
            ))}
          </div>
        )}

        {groupsExpanded && (
          <div className="p-4 space-y-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Petakan setiap <strong>Grup WhatsApp (WAGate)</strong> ke <strong>Kelompok Dai</strong> masing-masing agar Modul 4 (Rekap Harian Provinsi) hanya menampilkan anggota kelompok tersebut di grup yang bersangkutan.
            </p>
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5 items-end">
              <div className="md:col-span-4">
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Pilih Grup WhatsApp (WAGate)
                </label>
                <select
                  value={pickGroupJid}
                  onChange={(e) => {
                    setPickGroupJid(e.target.value);
                    if (e.target.value) setManualGroupJid('');
                  }}
                  className="w-full px-2.5 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <option value="">-- Pilih dari Daftar Grup WAGate --</option>
                  {groups.map((g) => (
                    <option key={g.jid} value={g.jid}>
                      {g.name} ({g.participantCount || 0} anggota)
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-3">
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Atau JID Grup Manual (Opsional)
                </label>
                <input
                  type="text"
                  value={manualGroupJid}
                  onChange={(e) => {
                    setManualGroupJid(e.target.value);
                    if (e.target.value) setPickGroupJid('');
                  }}
                  placeholder="120363xxxxxxxx@g.us"
                  className="w-full px-2.5 py-2 rounded-xl border text-xs font-mono"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="md:col-span-2">
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Filter Kelompok
                </label>
                <select
                  value={pickKelompok}
                  onChange={(e) => setPickKelompok(e.target.value)}
                  className="w-full px-2.5 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <option value="">Semua Kelompok</option>
                  {uniqueKelompokNames.map((kn) => (
                    <option key={kn} value={kn}>
                      {kn}
                    </option>
                  ))}
                </select>
              </div>
              <div className="md:col-span-1">
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Cakupan
                </label>
                <select
                  value={pickGender}
                  onChange={(e) => setPickGender(e.target.value as 'ALL' | 'L' | 'P')}
                  className="w-full px-2 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  <option value="ALL">Semua</option>
                  <option value="L">Dai (L)</option>
                  <option value="P">Daiyah (P)</option>
                </select>
              </div>
              <div className="md:col-span-2">
                <button
                  type="button"
                  onClick={handleAddTargetGroup}
                  className="w-full py-2 px-3 rounded-xl text-xs font-bold text-white flex items-center justify-center gap-1 transition hover:opacity-90"
                  style={{ backgroundColor: 'var(--accent-primary)' }}
                >
                  <Plus className="w-3.5 h-3.5" /> Tambah Grup
                </button>
              </div>
            </div>

            {manualGroupJid.trim() && (
              <input
                type="text"
                value={manualGroupName}
                onChange={(e) => setManualGroupName(e.target.value)}
                placeholder="Label nama grup manual (contoh: DAI UTUSAN KELOMPOK A)"
                className="w-full px-3 py-1.5 rounded-xl border text-xs"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
            )}

            {rem.targetGroups.length === 0 ? (
              <div
                className="rounded-xl border border-dashed p-4 text-center text-xs"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <AlertCircle className="w-4 h-4 mx-auto mb-1 opacity-70" />
                Belum ada Grup Kelompok tujuan dipilih. Tambahkan minimal 1 grup WAGate di atas.
              </div>
            ) : (
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                {rem.targetGroups.map((tg, idx) => (
                  <div
                    key={`${tg.jid}-${idx}`}
                    className="rounded-xl border px-3 py-2 flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {idx + 1}. {tg.name}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                        <span className="font-mono truncate max-w-[160px]">{tg.jid}</span>
                        <span>•</span>
                        <span className="font-semibold" style={{ color: 'var(--accent-primary)' }}>
                          {tg.kelompokFilter || 'Semua Kelompok'}
                        </span>
                        <span>•</span>
                        <span>{tg.genderFilter === 'L' ? 'Dai' : tg.genderFilter === 'P' ? 'Daiyah' : 'Semua'}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveTargetGroup(idx)}
                      className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 shrink-0"
                      title="Hapus grup dari daftar tujuan"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* 3. SUB-TAB NAVIGATION FOR THE 4 REMINDER MODULES */}
      <div
        className="rounded-2xl border p-1.5 grid grid-cols-2 lg:grid-cols-4 gap-1.5"
        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
      >
        {(
          [
            {
              id: 'pre_open' as const,
              num: '1',
              title: 'Format Pra-Buka',
              sub: `H-1 · ${livePreOpen.computedHour} WITA (Jeda ${preOpen.groupDelayMinutes}m)`,
              icon: FileText,
              enabled: preOpen.enabled,
            },
            {
              id: 'countdown' as const,
              num: '2',
              title: 'Buka, Countdown & Tutup',
              sub: `Tgl ${countdown.openDay}–${countdown.closeDay} · Tgl ${countdown.closeDay} tiap ${countdown.lastDayIntervalHours}j`,
              icon: Timer,
              enabled: countdown.enabled,
            },
            {
              id: 'personal' as const,
              num: '3',
              title: 'Personal (Email & App)',
              sub: `${personal.sendEmail ? 'Email' : ''}${personal.sendEmail && personal.sendApp ? ' + ' : ''}${personal.sendApp ? 'App' : ''}${personal.sendWaJapri ? ' + WA' : ' (WA Off)'}`,
              icon: Mail,
              enabled: personal.enabled,
            },
            {
              id: 'daily_recap' as const,
              num: '4',
              title: 'Rekap Harian Provinsi',
              sub: `4 Status · Urut Kode Wilayah`,
              icon: MapPin,
              enabled: rem.dailyRecapEnabled !== false,
            },
          ] as const
        ).map((tab) => {
          const Icon = tab.icon;
          const isActive = activeSubTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveSubTab(tab.id)}
              className="rounded-xl p-2.5 text-left transition flex items-start gap-2.5 border"
              style={{
                backgroundColor: isActive ? 'var(--accent-primary)' : 'transparent',
                borderColor: isActive ? 'var(--accent-primary)' : 'transparent',
                color: isActive ? '#ffffff' : 'var(--text-primary)',
              }}
            >
              <div
                className="w-7 h-7 rounded-lg flex items-center justify-center shrink-0 mt-0.5"
                style={{
                  backgroundColor: isActive ? 'rgba(255,255,255,0.2)' : 'var(--surface-muted)',
                  color: isActive ? '#ffffff' : 'var(--accent-primary)',
                }}
              >
                <Icon className="w-4 h-4" />
              </div>
              <div className="min-w-0 flex-1">
                <div className="flex items-center justify-between gap-1">
                  <span className="text-xs font-bold truncate">
                    {tab.num}. {tab.title}
                  </span>
                  <span
                    className={`w-2 h-2 rounded-full shrink-0 ${
                      tab.enabled ? (isActive ? 'bg-emerald-200' : 'bg-emerald-500') : isActive ? 'bg-white/40' : 'bg-slate-400'
                    }`}
                  />
                </div>
                <p
                  className="text-[10.5px] truncate mt-0.5"
                  style={{ color: isActive ? 'rgba(255,255,255,0.85)' : 'var(--text-muted)' }}
                >
                  {tab.sub}
                </p>
              </div>
            </button>
          );
        })}
      </div>

      {/* =====================================================================
          TAB 1: MODUL PRA-BUKA (3 FORMAT + JEDA 5 MENIT ANTAR GRUP)
         ===================================================================== */}
      {activeSubTab === 'pre_open' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <FileText className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  1. Notif Umum Pra-Buka di Semua Grup Dai (Format Laporan, Persetujuan &amp; Arahan)
                </h4>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Dikirim otomatis 6 jam sebelum pengisian dibuka (H-1 jam 18:00 WITA) dengan jeda antar grup 5 menit melalui Antrean WAGate. Semua format dapat diubah setiap bulan.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={preOpen.enabled}
                    onChange={(e) => updatePreOpen({ enabled: e.target.checked })}
                    className="rounded"
                  />
                  Aktifkan Modul Pra-Buka
                </label>
                <button
                  type="button"
                  onClick={() => setConfirmMode('pre_open')}
                  disabled={activeGroupCount === 0 || sendingMode !== null}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Pra-Buka Sekarang
                </button>
              </div>
            </div>

            {/* Schedule & Delay Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jam Sebelum Buka (Default 6 Jam)
                </label>
                <NumericInput
                  value={preOpen.hoursBeforeOpen}
                  onValueChange={(v) => updatePreOpen({ hoursBeforeOpen: Math.max(1, Math.min(48, Number(v) || 6)) })}
                  min={1}
                  max={48}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jam Kirim Manual (WITA)
                </label>
                <input
                  type="time"
                  value={preOpen.manualSendHour || '18:00'}
                  onChange={(e) => updatePreOpen({ manualSendHour: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                  style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jeda Antar Grup (Menit)
                </label>
                <NumericInput
                  value={preOpen.groupDelayMinutes}
                  onValueChange={(v) => updatePreOpen({ groupDelayMinutes: Math.max(0, Math.min(60, Number(v) || 0)) })}
                  min={0}
                  max={60}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jeda Antar 3 Pesan (Detik)
                </label>
                <NumericInput
                  value={preOpen.messageStepDelaySec}
                  onValueChange={(v) => updatePreOpen({ messageStepDelaySec: Math.max(2, Math.min(120, Number(v) || 8)) })}
                  min={2}
                  max={120}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
            </div>

            {/* Estimasi Antrean Jeda Antar Grup */}
            {activeGroupCount > 0 && (
              <div
                className="rounded-xl border px-3.5 py-2.5 text-[11px] flex flex-wrap items-center gap-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
              >
                <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Simulasi Urutan Kirim ({activePreOpenFormatsCount} pesan/grup):
                </span>
                {rem.targetGroups.map((g, idx) => (
                  <span
                    key={`${g.jid}-tl-${idx}`}
                    className="px-2 py-0.5 rounded-md border text-[10.5px] font-semibold"
                    style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {g.name}: +{idx * preOpen.groupDelayMinutes} mnt
                  </span>
                ))}
              </div>
            )}
          </div>

          {/* 3 Format Cards: Editor + Live Realtime Preview Side-by-Side */}
          {(
            [
              {
                key: 'laporan',
                title: 'Pesan 1: Format Laporan Kinerja Dai via WA',
                enabled: preOpen.sendFormatLaporan,
                onToggle: (v: boolean) => updatePreOpen({ sendFormatLaporan: v }),
                value: preOpen.templateFormatLaporan,
                onChange: (v: string) => updatePreOpen({ templateFormatLaporan: v }),
                onReset: () => updatePreOpen({ templateFormatLaporan: DEFAULT_PREOPEN_FORMAT_LAPORAN }),
                preview: livePreOpen.formatLaporan,
                rows: 16,
              },
              {
                key: 'persetujuan',
                title: 'Pesan 2: Format Persetujuan Pimpinan Tempat Tugas',
                enabled: preOpen.sendFormatPersetujuan,
                onToggle: (v: boolean) => updatePreOpen({ sendFormatPersetujuan: v }),
                value: preOpen.templateFormatPersetujuan,
                onChange: (v: string) => updatePreOpen({ templateFormatPersetujuan: v }),
                onReset: () => updatePreOpen({ templateFormatPersetujuan: DEFAULT_PREOPEN_FORMAT_PERSETUJUAN }),
                preview: livePreOpen.formatPersetujuan,
                rows: 10,
              },
              {
                key: 'arahan',
                title: 'Pesan 3: Format Arahan Umum & Link Portal SAPADAI',
                enabled: preOpen.sendArahanUmum,
                onToggle: (v: boolean) => updatePreOpen({ sendArahanUmum: v }),
                value: preOpen.templateArahanUmum,
                onChange: (v: string) => updatePreOpen({ templateArahanUmum: v }),
                onReset: () => updatePreOpen({ templateArahanUmum: DEFAULT_PREOPEN_ARAHAN_UMUM }),
                preview: livePreOpen.arahanUmum,
                rows: 9,
              },
            ] as const
          ).map((item) => (
            <div
              key={item.key}
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={(e) => item.onToggle(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {item.title}
                  </span>
                </label>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPlaceholderPicker((tk) => item.onChange(item.value + tk))}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                  >
                    <Tag className="w-3 h-3" /> Placeholder
                  </button>
                  <button
                    type="button"
                    onClick={item.onReset}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    <RotateCcw className="w-3 h-3" /> Default
                  </button>
                </div>
              </div>
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <div>
                  <div className="text-[11px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    Editor Template (Bisa diedit tiap bulan)
                  </div>
                  <textarea
                    rows={item.rows}
                    value={item.value}
                    onChange={(e) => item.onChange(e.target.value)}
                    className="w-full rounded-xl border p-3 text-xs font-mono leading-relaxed"
                    style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                </div>
                <LiveMessagePreviewBox
                  title="Preview Realtime WhatsApp"
                  badge={item.enabled ? 'Aktif Dikirim' : 'Nonaktif'}
                  subtitle={`Periode ${liveBaseVars.bulan} · ${liveBaseVars.hari_tanggal_contoh}`}
                  content={item.preview}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =====================================================================
          TAB 2: MODUL PEMBUKAAN, HITUNG MUNDUR (COUNTDOWN) & PENUTUPAN
         ===================================================================== */}
      {activeSubTab === 'countdown' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <Timer className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  2. Notif Pembukaan, Pengingat Hitung Mundur &amp; Penutupan di Grup
                </h4>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Menghitung otomatis sisa hari, jam, dan menit hingga batas akhir. Dikirim harian tgl 1–5, dan khusus hari terakhir (tgl 5) otomatis tiap 6 jam.
                </p>
              </div>
              <label
                className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border shrink-0"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
              >
                <input
                  type="checkbox"
                  checked={countdown.enabled}
                  onChange={(e) => updateCountdown({ enabled: e.target.checked })}
                  className="rounded"
                />
                Aktifkan Modul Countdown
              </label>
            </div>

            {/* Tanggal & Jam Buka/Tutup */}
            <div className="grid grid-cols-2 lg:grid-cols-5 gap-3">
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Tanggal Buka
                </label>
                <NumericInput
                  value={countdown.openDay}
                  onValueChange={(v) => updateCountdown({ openDay: Math.max(1, Math.min(28, Number(v) || 1)) })}
                  min={1}
                  max={28}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jam Buka (WITA)
                </label>
                <input
                  type="time"
                  value={countdown.openTime}
                  onChange={(e) => updateCountdown({ openTime: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                  style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Tanggal Tutup
                </label>
                <NumericInput
                  value={countdown.closeDay}
                  onValueChange={(v) => updateCountdown({ closeDay: Math.max(countdown.openDay, Math.min(31, Number(v) || 5)) })}
                  min={1}
                  max={31}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
              <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jam Tutup (WITA :59)
                </label>
                <input
                  type="time"
                  value={countdown.closeTime}
                  onChange={(e) => updateCountdown({ closeTime: e.target.value })}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                  style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
              <div className="rounded-xl border p-3 col-span-2 lg:col-span-1" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                  Jeda Antar Grup (Mnt)
                </label>
                <NumericInput
                  value={countdown.groupDelayMinutes}
                  onValueChange={(v) => updateCountdown({ groupDelayMinutes: Math.max(0, Math.min(60, Number(v) || 0)) })}
                  min={0}
                  max={60}
                  className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                />
              </div>
            </div>

            {/* Jam Kirim Harian & Khusus Hari Terakhir (Tgl 5 tiap 6 jam) */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                  <Clock className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                  Jam Kirim Harian (Tgl {countdown.openDay}–{Math.max(countdown.openDay, countdown.closeDay - 1)})
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {countdown.dailySendHours.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold"
                      style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                    >
                      {h} WITA
                      <button
                        type="button"
                        onClick={() => removeHourFromList(countdown.dailySendHours, h, (next) => updateCountdown({ dailySendHours: next }))}
                        className="hover:text-rose-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={newCdDailyHour}
                    onChange={(e) => setNewCdDailyHour(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => addHourToList(countdown.dailySendHours, newCdDailyHour, (next) => updateCountdown({ dailySendHours: next }))}
                    className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1"
                    style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Jam
                  </button>
                </div>
              </div>

              <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="inline-flex items-center gap-1.5 text-xs font-bold cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={countdown.enableLastDayInterval}
                      onChange={(e) => updateCountdown({ enableLastDayInterval: e.target.checked })}
                      className="rounded"
                    />
                    Khusus Hari Terakhir (Tgl {countdown.closeDay}) Lebih Sering
                  </label>
                  <div className="flex items-center gap-1">
                    {[6, 4, 3].map((intv) => (
                      <button
                        key={intv}
                        type="button"
                        onClick={() =>
                          updateCountdown({
                            enableLastDayInterval: true,
                            lastDayIntervalHours: intv,
                            lastDaySendHours: generateIntervalHours(intv),
                          })
                        }
                        className="px-2 py-0.5 rounded-md text-[10.5px] font-bold border transition"
                        style={{
                          backgroundColor:
                            countdown.lastDayIntervalHours === intv ? 'var(--accent-primary)' : 'var(--surface-card)',
                          borderColor:
                            countdown.lastDayIntervalHours === intv ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: countdown.lastDayIntervalHours === intv ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        Tiap {intv} Jam
                      </button>
                    ))}
                  </div>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {countdown.lastDaySendHours.map((h) => (
                    <span
                      key={h}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold"
                      style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--status-warning)' }}
                    >
                      {h} WITA
                      <button
                        type="button"
                        onClick={() => removeHourFromList(countdown.lastDaySendHours, h, (next) => updateCountdown({ lastDaySendHours: next }))}
                        className="hover:text-rose-500"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </span>
                  ))}
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="time"
                    value={newCdLastDayHour}
                    onChange={(e) => setNewCdLastDayHour(e.target.value)}
                    className="px-2.5 py-1.5 rounded-lg border text-xs"
                    style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  />
                  <button
                    type="button"
                    onClick={() => addHourToList(countdown.lastDaySendHours, newCdLastDayHour, (next) => updateCountdown({ lastDaySendHours: next }))}
                    className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1"
                    style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    <Plus className="w-3.5 h-3.5" /> Tambah Jam Tgl {countdown.closeDay}
                  </button>
                </div>
              </div>
            </div>
          </div>

          {/* 3 Countdown Templates: Open, Daily Countdown, Close */}
          {(
            [
              {
                mode: 'open' as const,
                title: `A. Notif Pembukaan Pengisian (Tgl ${countdown.openDay} · ${countdown.openTime} WITA)`,
                enabled: countdown.enableOpenNotif,
                onToggle: (v: boolean) => updateCountdown({ enableOpenNotif: v }),
                value: countdown.templateOpen,
                onChange: (v: string) => updateCountdown({ templateOpen: v }),
                onReset: () => updateCountdown({ templateOpen: DEFAULT_COUNTDOWN_OPEN_TEMPLATE }),
                preview: liveCountdown.open,
                sendBtn: 'Kirim Notif Pembukaan',
              },
              {
                mode: 'countdown' as const,
                title: `B. Pengingat Sisa Waktu / Hitung Mundur (Tgl ${countdown.openDay}–${countdown.closeDay})`,
                enabled: countdown.enableDailyCountdown,
                onToggle: (v: boolean) => updateCountdown({ enableDailyCountdown: v }),
                value: countdown.templateCountdown,
                onChange: (v: string) => updateCountdown({ templateCountdown: v }),
                onReset: () => updateCountdown({ templateCountdown: DEFAULT_COUNTDOWN_REMINDER_TEMPLATE }),
                preview: liveCountdown.countdown,
                sendBtn: 'Kirim Countdown Sekarang',
              },
              {
                mode: 'close' as const,
                title: `C. Notif Penutupan Pengisian (Tgl ${countdown.closeDay} · ${countdown.closeTime}:59 WITA)`,
                enabled: countdown.enableCloseNotif,
                onToggle: (v: boolean) => updateCountdown({ enableCloseNotif: v }),
                value: countdown.templateClose,
                onChange: (v: string) => updateCountdown({ templateClose: v }),
                onReset: () => updateCountdown({ templateClose: DEFAULT_COUNTDOWN_CLOSE_TEMPLATE }),
                preview: liveCountdown.close,
                sendBtn: 'Kirim Notif Penutupan',
              },
            ] as const
          ).map((blk) => (
            <div
              key={blk.mode}
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={blk.enabled}
                    onChange={(e) => blk.onToggle(e.target.checked)}
                    className="rounded"
                  />
                  <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {blk.title}
                  </span>
                </label>
                <div className="flex flex-wrap items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPlaceholderPicker((tk) => blk.onChange(blk.value + tk))}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                  >
                    <Tag className="w-3 h-3" /> Placeholder
                  </button>
                  <button
                    type="button"
                    onClick={blk.onReset}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    <RotateCcw className="w-3 h-3" /> Default
                  </button>
                  <button
                    type="button"
                    onClick={() => setConfirmMode(blk.mode)}
                    disabled={activeGroupCount === 0 || sendingMode !== null}
                    className="px-3 py-1 rounded-lg text-[11px] font-bold text-white flex items-center gap-1 disabled:opacity-50"
                    style={{ backgroundColor: 'var(--accent-primary)' }}
                  >
                    <Send className="w-3 h-3" /> {blk.sendBtn}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                <textarea
                  rows={8}
                  value={blk.value}
                  onChange={(e) => blk.onChange(e.target.value)}
                  className="w-full rounded-xl border p-3 text-xs font-mono leading-relaxed"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
                <LiveMessagePreviewBox
                  title="Preview Realtime WhatsApp"
                  badge={`Sisa: ${liveBaseVars.sisa_waktu}`}
                  subtitle={`Contoh Grup: ${liveBaseVars.nama_grup}`}
                  content={blk.preview}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* =====================================================================
          TAB 3: MODUL PERSONAL (EMAIL, APLIKASI & OPSI WA JAPRI)
         ===================================================================== */}
      {activeSubTab === 'personal' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <UserCheck className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  3. Pengingat Personal (Email &amp; Aplikasi — Khusus Dai Belum Masuk / Ditolak)
                </h4>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Menyebut nama masing-masing Dai secara personal. Terkirim HANYA kepada Dai aktif yang belum mengisi laporan atau laporannya ditolak/revisi.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                >
                  <input
                    type="checkbox"
                    checked={personal.enabled}
                    onChange={(e) => updatePersonal({ enabled: e.target.checked })}
                    className="rounded"
                  />
                  Aktifkan Modul Personal
                </label>
                <button
                  type="button"
                  onClick={() => setConfirmMode('personal')}
                  disabled={sendingMode !== null || (!personal.sendEmail && !personal.sendApp && !personal.sendWaJapri)}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Personal Sekarang
                </button>
              </div>
            </div>

            {/* 3 Channel Cards */}
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <label
                className="rounded-xl border p-3.5 flex items-start justify-between gap-3 cursor-pointer"
                style={{
                  borderColor: personal.sendEmail ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: personal.sendEmail
                    ? 'color-mix(in srgb, var(--accent-primary) 6%, var(--surface-card))'
                    : 'var(--surface-muted)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <Mail className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Email Resmi (Disarankan)
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Kirim otomatis via <span className="font-mono">lajnahdai.dpp@gmail.com</span> ke email masing-masing Dai.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={personal.sendEmail}
                  onChange={(e) => updatePersonal({ sendEmail: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>

              <label
                className="rounded-xl border p-3.5 flex items-start justify-between gap-3 cursor-pointer"
                style={{
                  borderColor: personal.sendApp ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: personal.sendApp
                    ? 'color-mix(in srgb, var(--accent-primary) 6%, var(--surface-card))'
                    : 'var(--surface-muted)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <Smartphone className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Notifikasi Aplikasi (Disarankan)
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Masuk realtime ke lonceng notifikasi aplikasi mobile &amp; web SAPADAI Dai.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={personal.sendApp}
                  onChange={(e) => updatePersonal({ sendApp: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>

              <label
                className="rounded-xl border p-3.5 flex items-start justify-between gap-3 cursor-pointer"
                style={{
                  borderColor: personal.sendWaJapri ? 'var(--status-warning)' : 'var(--border-subtle)',
                  backgroundColor: personal.sendWaJapri
                    ? 'color-mix(in srgb, var(--status-warning) 8%, var(--surface-card))'
                    : 'var(--surface-muted)',
                }}
              >
                <div className="flex items-start gap-2.5">
                  <ShieldAlert
                    className="w-4 h-4 mt-0.5 shrink-0"
                    style={{ color: personal.sendWaJapri ? 'var(--status-warning)' : 'var(--text-muted)' }}
                  />
                  <div>
                    <div className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                      WA Japri (Default NONAKTIF)
                    </div>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Dinonaktifkan default agar akun WA tidak kena limit/ban. Aktifkan hanya atas kebijakan Super Admin.
                    </p>
                  </div>
                </div>
                <input
                  type="checkbox"
                  checked={personal.sendWaJapri}
                  onChange={(e) => updatePersonal({ sendWaJapri: e.target.checked })}
                  className="mt-1 rounded"
                />
              </label>
            </div>

            {/* Filter & Schedule Options */}
            <div className="flex flex-wrap gap-3 text-xs">
              <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={personal.onlyNotSubmittedOrRejected}
                  onChange={(e) => updatePersonal({ onlyNotSubmittedOrRejected: e.target.checked })}
                  className="rounded"
                />
                <span>Hanya kirim ke Dai yang <strong>Belum Masuk</strong> atau <strong>Ditolak / Perlu Revisi</strong></span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={personal.followCountdownSchedule}
                  onChange={(e) => updatePersonal({ followCountdownSchedule: e.target.checked })}
                  className="rounded"
                />
                <span>Ikuti jadwal Countdown (harian Tgl {countdown.openDay}–{countdown.closeDay} &amp; Tgl {countdown.closeDay} tiap {countdown.lastDayIntervalHours} jam)</span>
              </label>
              <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={personal.includeOpenNotif}
                  onChange={(e) => updatePersonal({ includeOpenNotif: e.target.checked })}
                  className="rounded"
                />
                <span>Kirim juga saat Pembukaan (Tgl {countdown.openDay} · {countdown.openTime} WITA)</span>
              </label>
            </div>

            {/* Realtime Recipient Stats */}
            {previewBundle?.personalPreview && (
              <div className="grid grid-cols-2 sm:grid-cols-5 gap-2.5">
                {[
                  { label: 'Total Target Personal', val: previewBundle.personalPreview.totalEligible, tone: 'var(--accent-primary)' },
                  { label: 'Belum Masuk', val: previewBundle.personalPreview.totalBelum, tone: 'var(--status-warning)' },
                  { label: 'Ditolak / Revisi', val: previewBundle.personalPreview.totalDitolak, tone: 'var(--status-danger)' },
                  { label: 'Memiliki Email Aktif', val: previewBundle.personalPreview.totalWithEmail, tone: 'var(--status-success)' },
                  { label: 'Memiliki Nomor WA', val: previewBundle.personalPreview.totalWithWa, tone: 'var(--text-secondary)' },
                ].map((stat) => (
                  <div
                    key={stat.label}
                    className="rounded-xl border p-2.5 text-center"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div className="text-lg font-extrabold" style={{ color: stat.tone }}>
                      {stat.val}
                    </div>
                    <div className="text-[10.5px] font-medium" style={{ color: 'var(--text-muted)' }}>
                      {stat.label}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Editors + Live Realtime Preview with Real Dai Picker */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Template Pengingat Personal
                </span>
                <button
                  type="button"
                  onClick={() => openPlaceholderPicker((tk) => updatePersonal({ messageTemplate: personal.messageTemplate + tk }))}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                >
                  <Tag className="w-3 h-3" /> Placeholder
                </button>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Subjek Email / Judul Notifikasi Aplikasi
                  </label>
                  <button
                    type="button"
                    onClick={() => updatePersonal({ subjectTemplate: DEFAULT_PERSONAL_SUBJECT })}
                    className="text-[10.5px] font-semibold hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Reset
                  </button>
                </div>
                <input
                  type="text"
                  value={personal.subjectTemplate}
                  onChange={(e) => updatePersonal({ subjectTemplate: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl border text-xs"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Isi Pesan — Status BELUM MASUK
                  </label>
                  <button
                    type="button"
                    onClick={() => updatePersonal({ messageTemplate: DEFAULT_PERSONAL_MESSAGE })}
                    className="text-[10.5px] font-semibold hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Reset Default
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={personal.messageTemplate}
                  onChange={(e) => updatePersonal({ messageTemplate: e.target.value })}
                  className="w-full rounded-xl border p-3 text-xs font-mono leading-relaxed"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Isi Pesan — Status DITOLAK / PERLU REVISI ({'{catatan_tolak}'})
                  </label>
                  <button
                    type="button"
                    onClick={() => updatePersonal({ rejectedMessageTemplate: DEFAULT_PERSONAL_REJECTED_MESSAGE })}
                    className="text-[10.5px] font-semibold hover:underline"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    Reset Default
                  </button>
                </div>
                <textarea
                  rows={8}
                  value={personal.rejectedMessageTemplate}
                  onChange={(e) => updatePersonal({ rejectedMessageTemplate: e.target.value })}
                  className="w-full rounded-xl border p-3 text-xs font-mono leading-relaxed"
                  style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                />
              </div>
            </div>

            {/* Live Realtime Personal Preview */}
            <div
              className="rounded-2xl border p-4 space-y-3 flex flex-col"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <Bell className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                    Preview Realtime Data Dai Aktual
                  </span>
                  <span className="text-[10.5px]" style={{ color: 'var(--text-muted)' }}>
                    {personalSamples.length} sampel dari Sheets
                  </span>
                </div>

                {personalSamples.length > 0 ? (
                  <select
                    value={selectedPersonalIdx}
                    onChange={(e) => setSelectedPersonalIdx(Number(e.target.value))}
                    className="w-full px-3 py-2 rounded-xl border text-xs font-semibold"
                    style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                  >
                    {personalSamples.map((s, idx) => (
                      <option key={`${s.idDai}-${idx}`} value={idx}>
                        [{s.statusLaporan}] {s.namaDai} · {s.provinsi} ({s.email || 'Tanpa Email'})
                      </option>
                    ))}
                  </select>
                ) : (
                  <div
                    className="rounded-xl border px-3 py-2 text-xs"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    {previewBundle
                      ? 'Alhamdulillah, semua Dai aktif sudah mengirim laporan pada periode ini (menampilkan contoh simulasi).'
                      : 'Klik tombol "Realtime" di atas untuk memuat daftar Dai Belum Masuk / Ditolak aktual.'}
                  </div>
                )}

                {activePersonalSample && (
                  <div className="flex flex-wrap gap-1.5 text-[10.5px]">
                    <span className="px-2 py-0.5 rounded-md border font-mono" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}>
                      {activePersonalSample.idDai}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}>
                      📍 {activePersonalSample.provinsi}
                    </span>
                    <span className="px-2 py-0.5 rounded-md border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}>
                      📧 {activePersonalSample.email || 'Belum ada email'}
                    </span>
                    <span
                      className="px-2 py-0.5 rounded-md font-bold"
                      style={{
                        backgroundColor: livePersonalPreview.isRejected
                          ? 'color-mix(in srgb, var(--status-danger) 15%, transparent)'
                          : 'color-mix(in srgb, var(--status-warning) 15%, transparent)',
                        color: livePersonalPreview.isRejected ? 'var(--status-danger)' : 'var(--status-warning)',
                      }}
                    >
                      {activePersonalSample.statusLaporan}
                    </span>
                  </div>
                )}
              </div>

              <LiveMessagePreviewBox
                title="Preview Realtime Email & Notifikasi Aplikasi"
                badge={livePersonalPreview.isRejected ? 'Template Ditolak' : 'Template Belum Masuk'}
                subtitle={`Dari: lajnahdai.dpp@gmail.com → ${activePersonalSample?.email || 'email-dai@contoh.id'}`}
                variant="email"
                subject={livePersonalPreview.subject}
                content={livePersonalPreview.body}
                maxHeightClass="max-h-[460px]"
              />
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4: MODUL UPDATE REKAP HARIAN PER PROVINSI (GRUP KELOMPOK)
         ===================================================================== */}
      {activeSubTab === 'daily_recap' && (
        <div className="space-y-4">
          <div
            className="rounded-2xl border p-4 sm:p-5 space-y-4"
            style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
          >
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <h4 className="text-sm font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                  <MapPin className="w-4 h-4" style={{ color: 'var(--accent-primary)' }} />
                  4. Update Harian Rekap &amp; Rincian per Provinsi di Semua Grup Kelompok
                </h4>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Menampilkan rekap 4 status (Belum Masuk, Ditolak, Menunggu Verifikasi, Diterima) yang dikelompokkan per Provinsi sesuai urutan <strong>Kode Wilayah resmi (11 Aceh s.d. 96 Papua Barat Daya)</strong> dan nama Dai urut abjad A–Z sesuai kelompok tiap grup.
                </p>
              </div>
              <div className="flex items-center gap-2">
                <label
                  className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer px-3 py-1.5 rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                >
                  <input
                    type="checkbox"
                    checked={rem.dailyRecapEnabled !== false}
                    onChange={(e) => updateRem({ dailyRecapEnabled: e.target.checked })}
                    className="rounded"
                  />
                  Aktifkan Rekap Harian
                </label>
                <button
                  type="button"
                  onClick={() => setConfirmMode('daily_recap')}
                  disabled={activeGroupCount === 0 || sendingMode !== null}
                  className="px-3.5 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 transition hover:opacity-90 disabled:opacity-50"
                  style={{ backgroundColor: 'var(--status-success)' }}
                >
                  <Send className="w-3.5 h-3.5" />
                  Kirim Rekap Sekarang
                </button>
              </div>
            </div>

            {/* Schedule & 4-Status Checkboxes */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              <div className="lg:col-span-6 rounded-xl border p-3.5 space-y-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <div className="grid grid-cols-3 gap-2.5">
                  <div>
                    <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Mulai Tanggal
                    </label>
                    <NumericInput
                      value={rem.startDay}
                      onValueChange={(v) => updateRem({ startDay: Math.max(1, Math.min(28, Number(v) || 1)) })}
                      min={1}
                      max={28}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Sampai Tanggal
                    </label>
                    <NumericInput
                      value={rem.endDay}
                      onValueChange={(v) => updateRem({ endDay: Math.max(rem.startDay, Math.min(31, Number(v) || 5)) })}
                      min={1}
                      max={31}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                    />
                  </div>
                  <div>
                    <label className="block text-[10.5px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Jeda Grup (Mnt)
                    </label>
                    <NumericInput
                      value={rem.dailyRecapGroupDelayMinutes ?? 2}
                      onValueChange={(v) => updateRem({ dailyRecapGroupDelayMinutes: Math.max(0, Math.min(60, Number(v) || 0)) })}
                      min={0}
                      max={60}
                      className="w-full px-2.5 py-1.5 rounded-lg border text-xs font-bold"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10.5px] font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
                    Jam Kirim Rekap Harian (WITA)
                  </label>
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {rem.sendHours.map((h) => (
                      <span
                        key={h}
                        className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs font-bold"
                        style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                      >
                        {h} WITA
                        <button
                          type="button"
                          onClick={() => removeHourFromList(rem.sendHours, h, (next) => updateRem({ sendHours: next }))}
                          className="hover:text-rose-500"
                        >
                          <X className="w-3 h-3" />
                        </button>
                      </span>
                    ))}
                  </div>
                  <div className="flex items-center gap-2">
                    <input
                      type="time"
                      value={newRecapHour}
                      onChange={(e) => setNewRecapHour(e.target.value)}
                      className="px-2.5 py-1.5 rounded-lg border text-xs"
                      style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    />
                    <button
                      type="button"
                      onClick={() => addHourToList(rem.sendHours, newRecapHour, (next) => updateRem({ sendHours: next }))}
                      className="px-3 py-1.5 rounded-lg border text-xs font-semibold flex items-center gap-1"
                      style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <Plus className="w-3.5 h-3.5" /> Tambah Jam
                    </button>
                  </div>
                </div>
              </div>

              <div className="lg:col-span-6 rounded-xl border p-3.5 space-y-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}>
                <div className="text-xs font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Rincian Nama &amp; Pengelompokan Provinsi
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={rem.includeNotSubmittedNames}
                      onChange={(e) => updateRem({ includeNotSubmittedNames: e.target.checked })}
                      className="rounded"
                    />
                    <span>⏳ Belum Masuk</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={rem.includeRejectedNames}
                      onChange={(e) => updateRem({ includeRejectedNames: e.target.checked })}
                      className="rounded"
                    />
                    <span>⚠️ Ditolak / Revisi</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={rem.includePendingNames !== false}
                      onChange={(e) => updateRem({ includePendingNames: e.target.checked })}
                      className="rounded"
                    />
                    <span>🟡 Menunggu Verifikasi</span>
                  </label>
                  <label className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                    <input
                      type="checkbox"
                      checked={rem.includeApprovedNames !== false}
                      onChange={(e) => updateRem({ includeApprovedNames: e.target.checked, includeSubmittedNames: e.target.checked })}
                      className="rounded"
                    />
                    <span>✅ Diterima</span>
                  </label>
                </div>
                <div className="pt-2 mt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                  <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer" style={{ color: 'var(--accent-primary)' }}>
                    <input
                      type="checkbox"
                      checked={rem.groupByProvinceCode !== false}
                      onChange={(e) => updateRem({ groupByProvinceCode: e.target.checked })}
                      className="rounded"
                    />
                    <span>Gabungkan per Provinsi 1x (urut Kode Wilayah 11–96, Pusat → Lainnya paling bawah, ikon status &amp; nama A–Z)</span>
                  </label>
                </div>
              </div>
            </div>
          </div>

          {/* Template Editor + Live Realtime Preview per Group */}
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Template Pesan Rekap Harian Grup
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => openPlaceholderPicker((tk) => updateRem({ template: rem.template + tk }))}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
                  >
                    <Tag className="w-3 h-3" /> Placeholder ({WA_REMINDER_PLACEHOLDERS.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => updateRem({ template: DEFAULT_REMINDER_TEMPLATE })}
                    className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-muted)' }}
                  >
                    <RotateCcw className="w-3 h-3" /> Default
                  </button>
                </div>
              </div>
              <textarea
                rows={18}
                value={rem.template}
                onChange={(e) => updateRem({ template: e.target.value })}
                className="w-full rounded-xl border p-3 text-xs font-mono leading-relaxed"
                style={{ backgroundColor: 'var(--surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              />
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Setelah mengubah template atau centang rincian di atas, klik tombol <strong>"Realtime"</strong> di bagian atas untuk merender ulang daftar nama per Provinsi dari Google Sheets.
              </p>
            </div>

            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ backgroundColor: 'var(--surface-card)', borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <MessageSquare className="w-3.5 h-3.5" style={{ color: 'var(--accent-primary)' }} />
                    Preview Realtime per Grup Kelompok
                  </span>
                  {previewBundle?.timestamp && (
                    <span className="block text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Sinkron otomatis · Update terakhir: {previewBundle.timestamp}
                    </span>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => void handleLoadPreview(false)}
                  disabled={loadingPreview}
                  className="px-2.5 py-1 rounded-lg border text-[11px] font-semibold flex items-center gap-1"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--accent-primary)' }}
                >
                  <RefreshCw className={`w-3 h-3 ${loadingPreview ? 'animate-spin' : ''}`} />
                  Perbarui Preview
                </button>
              </div>

              {currentRecapPreviews.length > 1 && (
                <div className="flex flex-wrap gap-1.5">
                  {currentRecapPreviews.map((p, idx) => (
                    <button
                      key={`${p.groupJid}-${idx}`}
                      type="button"
                      onClick={() => setSelectedRecapGroupIdx(idx)}
                      className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition"
                      style={{
                        backgroundColor: selectedRecapGroupIdx === idx ? 'var(--accent-primary)' : 'var(--surface-muted)',
                        borderColor: selectedRecapGroupIdx === idx ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        color: selectedRecapGroupIdx === idx ? '#ffffff' : 'var(--text-primary)',
                      }}
                    >
                      {p.groupName} ({p.totalDai})
                    </button>
                  ))}
                </div>
              )}

              {activeRecapItem ? (
                <>
                  <div className="grid grid-cols-5 gap-1.5 text-center">
                    {[
                      { label: 'Diterima', val: activeRecapItem.jmlDiterima ?? activeRecapItem.jmlSudah, color: 'var(--status-success)' },
                      { label: 'Menunggu', val: activeRecapItem.jmlMenunggu ?? 0, color: '#d97706' },
                      { label: 'Ditolak', val: activeRecapItem.jmlDitolak, color: 'var(--status-danger)' },
                      { label: 'Belum', val: activeRecapItem.jmlBelum, color: 'var(--text-secondary)' },
                      { label: 'Progres', val: `${activeRecapItem.persenSudah}%`, color: 'var(--accent-primary)' },
                    ].map((s) => (
                      <div
                        key={s.label}
                        className="rounded-xl border py-1.5 px-1"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
                      >
                        <div className="text-sm font-extrabold" style={{ color: s.color }}>
                          {s.val}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {s.label}
                        </div>
                      </div>
                    ))}
                  </div>
                  <LiveMessagePreviewBox
                    title={activeRecapItem.groupName}
                    badge={`${activeRecapItem.kelompokFilter || 'Semua Kelompok'} · ${activeRecapItem.provinceCount ?? 0} Provinsi`}
                    subtitle={`Periode ${activeRecapItem.bulanLabel} · Total ${activeRecapItem.totalDai} Dai Aktif`}
                    content={activeRecapItem.renderedMessage}
                    maxHeightClass="max-h-[430px]"
                  />
                </>
              ) : (
                <div
                  className="rounded-xl border border-dashed p-8 text-center text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  Klik <strong>"Perbarui Preview"</strong> untuk memuat daftar rekap per Provinsi secara realtime dari Google Sheets.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* PLACEHOLDER PICKER MODAL */}
      <AppModal
        open={showPlaceholderModal}
        onClose={() => setShowPlaceholderModal(false)}
        title="Daftar Placeholder Personalisasi Reminder"
        subtitle="Klik salah satu token untuk menyisipkan atau menyalin ke template."
        maxWidthClass="max-w-2xl"
      >
        <div className="space-y-4 max-h-[65vh] overflow-y-auto pr-1">
          {placeholderCategories.map(([category, list]) => (
            <div key={category} className="space-y-2">
              <div className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                {category}
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {list.map((ph) => (
                  <button
                    key={ph.token}
                    type="button"
                    onClick={() => handleCopyToken(ph.token)}
                    className="rounded-xl border p-2.5 text-left transition hover:border-emerald-500/60"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)' }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <code className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                        {ph.token}
                      </code>
                      {copiedToken === ph.token ? (
                        <Check className="w-3.5 h-3.5 text-emerald-500" />
                      ) : (
                        <Copy className="w-3 h-3 opacity-60" />
                      )}
                    </div>
                    <div className="text-[11px] font-semibold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {ph.label}
                    </div>
                    <div className="text-[10px] mt-0.5 line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                      {ph.description}
                    </div>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      </AppModal>

      {/* CONFIRMATION MODAL FOR MANUAL SEND */}
      <AppModal
        open={confirmMode !== null}
        onClose={() => !sendingMode && setConfirmMode(null)}
        title={confirmMode ? confirmModeMeta[confirmMode].title : ''}
        maxWidthClass="max-w-md"
      >
        {confirmMode && (
          <div className="space-y-4">
            <div
              className="rounded-xl border p-3.5 space-y-2 text-xs"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--surface-muted)', color: 'var(--text-primary)' }}
            >
              <p className="font-semibold">{confirmModeMeta[confirmMode].summary}</p>
              <p style={{ color: 'var(--text-muted)' }}>{confirmModeMeta[confirmMode].detail}</p>
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setConfirmMode(null)}
                disabled={sendingMode !== null}
                className="px-3.5 py-2 rounded-xl border text-xs font-semibold"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => void handleConfirmSendNow()}
                disabled={sendingMode !== null}
                className="px-4 py-2 rounded-xl text-xs font-bold text-white flex items-center gap-1.5 disabled:opacity-50"
                style={{ backgroundColor: 'var(--status-success)' }}
              >
                <CheckCircle2 className="w-3.5 h-3.5" />
                {sendingMode ? 'Memproses...' : confirmModeMeta[confirmMode].btnLabel}
              </button>
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
