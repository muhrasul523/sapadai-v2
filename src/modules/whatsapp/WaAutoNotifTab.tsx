import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Bell,
  BellRing,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ListChecks,
  Mail,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  ShieldAlert,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Tag,
  Timer,
  Trash2,
  User,
  Users,
  Zap,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { NumericInput } from '../../components/NumericInput';
import { SmartLoader } from '../../components/SmartLoader';
import { apiService } from '../../services/apiService';
import type {
  WaLiveGroupItem,
  WaNotifAutomationConfig,
  WaNotifEventKey,
  WaNotifQueueItem,
} from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';
import {
  buildSampleNotifVars,
  DEFAULT_WA_NOTIF_EVENTS,
  interpolateClientNotifTemplate,
  WA_NOTIF_EVENT_META,
  WA_NOTIF_PLACEHOLDERS,
  WA_SAFE_MODE_DAI_EVENTS,
} from './waNotifDefaults';

interface WaAutoNotifTabProps {
  config: WaNotifAutomationConfig;
  triggersStatus?: { queueTriggerActive: boolean; reminderTriggerActive: boolean } | null;
  loadingConfig: boolean;
  savingConfig: boolean;
  syncingTriggers: boolean;
  groups: WaLiveGroupItem[];
  loadingGroups: boolean;
  actor: { actorId: string; actorName: string; actorRole: string };
  onChangeConfig: (next: WaNotifAutomationConfig) => void;
  onSaveConfig: (next?: WaNotifAutomationConfig) => Promise<void>;
  onSyncTriggers: () => Promise<void>;
  onRefreshGroups: () => Promise<void>;
  onToast: (msg: string) => void;
}

function formatSecBadge(sec: number): string {
  const safe = Math.max(0, Math.floor(sec));
  const m = Math.floor(safe / 60);
  const s = safe % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export const WaAutoNotifTab: React.FC<WaAutoNotifTabProps> = ({
  config,
  triggersStatus,
  loadingConfig,
  savingConfig,
  syncingTriggers,
  groups,
  loadingGroups,
  actor,
  onChangeConfig,
  onSaveConfig,
  onSyncTriggers,
  onRefreshGroups,
  onToast,
}) => {
  const [selectedEvent, setSelectedEvent] = useState<WaNotifEventKey>('laporan_input');
  const [eventSearch, setEventSearch] = useState('');
  const [focusedField, setFocusedField] = useState<'admin' | 'dai'>('admin');
  const adminTextareaRef = useRef<HTMLTextAreaElement | null>(null);
  const daiTextareaRef = useRef<HTMLTextAreaElement | null>(null);

  // Placeholder Directory Modal
  const [showPlaceholderModal, setShowPlaceholderModal] = useState(false);
  const [placeholderSearch, setPlaceholderSearch] = useState('');
  const [placeholderCategory, setPlaceholderCategory] = useState<string>('ALL');
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Test Send State
  const [testDaiPhone, setTestDaiPhone] = useState('');
  const [sendingTestTarget, setSendingTestTarget] = useState<'admin' | 'dai' | null>(null);

  // Background Queue Monitor
  const [queueItems, setQueueItems] = useState<WaNotifQueueItem[]>([]);
  const [queueCounts, setQueueCounts] = useState({ queued: 0, sent: 0, failed: 0, cancelled: 0 });
  const [loadingQueue, setLoadingQueue] = useState(false);
  const [processingQueue, setProcessingQueue] = useState(false);
  const [queueFilter, setQueueFilter] = useState<'ALL' | 'QUEUED' | 'SENT' | 'FAILED' | 'CANCELED'>('ALL');
  const [serverOffsetMs, setServerOffsetMs] = useState(0);
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());

  const loadQueue = useCallback(async () => {
    setLoadingQueue(true);
    try {
      const res = await apiService.getWaNotifQueue(actor, 120);
      if (res.ok) {
        setQueueItems(res.items);
        setQueueCounts(res.counts);
        setServerOffsetMs(res.serverNowMs - Date.now());
      }
    } finally {
      setLoadingQueue(false);
    }
  }, [actor]);

  useEffect(() => {
    void loadQueue();
  }, [loadQueue]);

  // 1-second live countdown ticker when there are queued items
  useEffect(() => {
    if (queueCounts.queued <= 0) return;
    const t = window.setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => window.clearInterval(t);
  }, [queueCounts.queued]);

  const currentEventMeta = useMemo(
    () => WA_NOTIF_EVENT_META.find((e) => e.key === selectedEvent) || WA_NOTIF_EVENT_META[0],
    [selectedEvent]
  );

  const currentEventCfg = config.events[selectedEvent] || DEFAULT_WA_NOTIF_EVENTS[selectedEvent];

  const filteredEvents = useMemo(() => {
    const q = eventSearch.trim().toLowerCase();
    if (!q) return WA_NOTIF_EVENT_META;
    return WA_NOTIF_EVENT_META.filter(
      (ev) =>
        ev.label.toLowerCase().includes(q) ||
        ev.category.toLowerCase().includes(q) ||
        ev.description.toLowerCase().includes(q)
    );
  }, [eventSearch]);

  const placeholderCategories = useMemo(
    () => ['ALL', ...Array.from(new Set(WA_NOTIF_PLACEHOLDERS.map((p) => p.category)))],
    []
  );

  const filteredPlaceholders = useMemo(() => {
    const q = placeholderSearch.trim().toLowerCase();
    return WA_NOTIF_PLACEHOLDERS.filter((p) => {
      if (placeholderCategory !== 'ALL' && p.category !== placeholderCategory) return false;
      if (!q) return true;
      return (
        p.token.toLowerCase().includes(q) ||
        p.label.toLowerCase().includes(q) ||
        p.description.toLowerCase().includes(q)
      );
    });
  }, [placeholderCategory, placeholderSearch]);

  const sampleVars = useMemo(() => buildSampleNotifVars(selectedEvent), [selectedEvent]);

  const adminPreviewText = useMemo(
    () => interpolateClientNotifTemplate(currentEventCfg.templateAdminGroup, sampleVars),
    [currentEventCfg.templateAdminGroup, sampleVars]
  );

  const daiPreviewText = useMemo(
    () => interpolateClientNotifTemplate(currentEventCfg.templateDai, sampleVars),
    [currentEventCfg.templateDai, sampleVars]
  );

  const updateEventConfig = (
    patch: Partial<typeof currentEventCfg>,
    targetKey: WaNotifEventKey = selectedEvent
  ) => {
    const baseCfg = config.events[targetKey] || DEFAULT_WA_NOTIF_EVENTS[targetKey];
    onChangeConfig({
      ...config,
      events: {
        ...config.events,
        [targetKey]: {
          ...baseCfg,
          ...patch,
        },
      },
    });
  };

  const masterEmailEnabled = config.enabledDaiEmail !== false;
  const masterAppEnabled = config.enabledDaiApp !== false;

  const channelCounts = useMemo(() => {
    let wa = 0;
    let email = 0;
    let app = 0;
    let admin = 0;
    for (const meta of WA_NOTIF_EVENT_META) {
      const ev = config.events[meta.key] || DEFAULT_WA_NOTIF_EVENTS[meta.key];
      if (ev.enabledAdminGroup) admin++;
      if (ev.enabledDai) wa++;
      if (ev.enabledDaiEmail !== false) email++;
      if (ev.enabledDaiApp !== false) app++;
    }
    return { wa, email, app, admin, total: WA_NOTIF_EVENT_META.length };
  }, [config.events]);

  const applyDaiChannelPreset = (mode: 'safe_wa' | 'all_email_app' | 'mute_all_wa' | 'all_on') => {
    const nextEvents = { ...config.events };
    for (const meta of WA_NOTIF_EVENT_META) {
      const prev = nextEvents[meta.key] || DEFAULT_WA_NOTIF_EVENTS[meta.key];
      if (mode === 'safe_wa') {
        nextEvents[meta.key] = {
          ...prev,
          enabledDai: WA_SAFE_MODE_DAI_EVENTS.includes(meta.key),
          enabledDaiEmail: true,
          enabledDaiApp: true,
        };
      } else if (mode === 'all_email_app') {
        nextEvents[meta.key] = {
          ...prev,
          enabledDaiEmail: true,
          enabledDaiApp: true,
        };
      } else if (mode === 'mute_all_wa') {
        nextEvents[meta.key] = {
          ...prev,
          enabledDai: false,
          enabledDaiEmail: prev.enabledDaiEmail !== false,
          enabledDaiApp: prev.enabledDaiApp !== false,
        };
      } else {
        nextEvents[meta.key] = {
          ...prev,
          enabledDai: true,
          enabledDaiEmail: true,
          enabledDaiApp: true,
        };
      }
    }
    onChangeConfig({
      ...config,
      enabledDai: mode === 'mute_all_wa' ? false : true,
      enabledDaiEmail: true,
      enabledDaiApp: true,
      events: nextEvents,
    });
    const labelMap = {
      safe_wa: 'Mode Aman WA (hanya event krusial via WA; semua Email & Aplikasi aktif)',
      all_email_app: 'Semua notifikasi Email & Aplikasi ke Dai diaktifkan',
      mute_all_wa: 'Semua WA otomatis ke Dai dinonaktifkan (Email & Aplikasi tetap aktif)',
      all_on: 'Semua kanal WA, Email & Aplikasi diaktifkan',
    };
    onToast(`${labelMap[mode]}. Klik "Simpan Pengaturan Notifikasi" untuk menerapkan ke server.`);
  };

  const insertPlaceholderIntoFocused = (token: string) => {
    const field = focusedField;
    const refEl = field === 'admin' ? adminTextareaRef.current : daiTextareaRef.current;
    const prevValue =
      field === 'admin' ? currentEventCfg.templateAdminGroup : currentEventCfg.templateDai;

    let nextValue = `${prevValue}${prevValue && !prevValue.endsWith(' ') && !prevValue.endsWith('\n') ? ' ' : ''}${token}`;
    if (refEl && typeof refEl.selectionStart === 'number') {
      const start = refEl.selectionStart;
      const end = refEl.selectionEnd ?? start;
      nextValue = prevValue.slice(0, start) + token + prevValue.slice(end);
      window.setTimeout(() => {
        refEl.focus();
        const pos = start + token.length;
        refEl.setSelectionRange(pos, pos);
      }, 20);
    }

    if (field === 'admin') {
      updateEventConfig({ templateAdminGroup: nextValue });
    } else {
      updateEventConfig({ templateDai: nextValue });
    }
    onToast(`Placeholder ${token} disisipkan ke template ${field === 'admin' ? 'Grup Admin' : 'Dai Terkait'}.`);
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

  const handleTestSend = async (target: 'admin' | 'dai') => {
    const dest = target === 'admin' ? config.adminGroupJid.trim() : normalizeWhatsApp(testDaiPhone);
    if (!dest) {
      onToast(
        target === 'admin'
          ? 'Pilih Grup Admin tujuan terlebih dahulu.'
          : 'Masukkan nomor WA tujuan uji kirim untuk template Dai.'
      );
      return;
    }
    setSendingTestTarget(target);
    try {
      const msg = target === 'admin' ? adminPreviewText : daiPreviewText;
      const res = await apiService.sendTestWaNotif(dest, msg, actor);
      if (res.ok) {
        onToast(`Uji kirim template ${target === 'admin' ? 'Grup Admin' : 'Dai'} berhasil dikirim.`);
      } else {
        onToast(res.error || 'Gagal mengirim pesan uji.');
      }
    } finally {
      setSendingTestTarget(null);
    }
  };

  const handleProcessQueue = async (forceNow: boolean) => {
    setProcessingQueue(true);
    try {
      const res = await apiService.processWaNotifQueueNow(actor, forceNow);
      if (res.ok) {
        onToast(
          `Antrean diproses: ${res.sent} terkirim, ${res.failed} gagal, ${res.remaining} masih menunggu jadwal.`
        );
        await loadQueue();
      } else {
        onToast(res.error || 'Gagal memproses antrean.');
      }
    } finally {
      setProcessingQueue(false);
    }
  };

  const handleCancelQueueItem = async (id?: string, cancelAll = false) => {
    setProcessingQueue(true);
    try {
      const res = await apiService.cancelWaNotifQueueItem(actor, id, cancelAll);
      if (res.ok) {
        onToast(`${res.cancelled} item antrean dibatalkan.`);
        await loadQueue();
      } else {
        onToast(res.error || 'Gagal membatalkan item antrean.');
      }
    } finally {
      setProcessingQueue(false);
    }
  };

  const filteredQueueItems = useMemo(() => {
    if (queueFilter === 'ALL') return queueItems;
    return queueItems.filter((it) => String(it.status).toUpperCase() === queueFilter);
  }, [queueFilter, queueItems]);

  const inputStyle: React.CSSProperties = {
    borderColor: 'var(--border-subtle)',
    backgroundColor: 'var(--bg-surface)',
    color: 'var(--text-primary)',
  };

  if (loadingConfig) {
    return (
      <div className="surface-card p-10 flex items-center justify-center">
        <SmartLoader label="Memuat pengaturan notifikasi WhatsApp otomatis..." />
      </div>
    );
  }

  return (
    <div className="space-y-5 text-xs">
      {/* ====================================================================
          HEADER + MASTER SWITCHES + SIMPAN
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <BellRing className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Notifikasi Otomatis WhatsApp (Grup Admin &amp; Dai Terkait)</span>
            </h2>
            <p className="mt-1 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Setiap penginputan di seluruh menu aplikasi (edit profil, laporan kinerja, verifikasi, perizinan, SDM, mutasi, kafalah, tanggungan, akun, hingga pengaturan) akan otomatis masuk ke antrean pengiriman WhatsApp di latar belakang — tanpa menghambat pengisian data Dai maupun Admin.
            </p>
          </div>
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void onSaveConfig()}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 shrink-0"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingConfig ? 'Menyimpan...' : 'Simpan Pengaturan Notifikasi'}</span>
          </button>
        </div>

        {/* 4 Master Toggle Cards (WA Grup Admin, WA Dai, Email Dai, Aplikasi Dai) */}
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
          {/* Master Toggle 1: Grup Admin */}
          <div
            className="rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 transition-all"
            style={{
              borderColor: config.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: config.enabledAdminGroup ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: config.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Users className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-xs flex flex-wrap items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                  <span>WA Grup Admin</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: config.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--bg-surface)',
                      color: config.enabledAdminGroup ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    {config.enabledAdminGroup ? 'AKTIF' : 'OFF'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Notifikasi aktivitas ke Grup WA Admin ({channelCounts.admin}/{channelCounts.total} menu).
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={config.enabledAdminGroup}
                onChange={(e) => onChangeConfig({ ...config, enabledAdminGroup: e.target.checked })}
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{
                  backgroundColor: config.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--border-subtle)',
                }}
              />
            </label>
          </div>

          {/* Master Toggle 2: WA Japri Dai */}
          <div
            className="rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 transition-all"
            style={{
              borderColor: config.enabledDai ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: config.enabledDai ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: config.enabledDai ? '#059669' : 'var(--text-muted)',
                }}
              >
                <MessageSquare className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-xs flex flex-wrap items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                  <span>WA ke Dai</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: config.enabledDai ? '#059669' : 'var(--bg-surface)',
                      color: config.enabledDai ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    {config.enabledDai ? 'AKTIF' : 'OFF'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Japri WhatsApp Dai ({channelCounts.wa}/{channelCounts.total} menu). Batasi agar WA aman dari ban.
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={config.enabledDai}
                onChange={(e) => onChangeConfig({ ...config, enabledDai: e.target.checked })}
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{
                  backgroundColor: config.enabledDai ? '#059669' : 'var(--border-subtle)',
                }}
              />
            </label>
          </div>

          {/* Master Toggle 3: Email Dai */}
          <div
            className="rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 transition-all"
            style={{
              borderColor: masterEmailEnabled ? '#2563eb' : 'var(--border-subtle)',
              backgroundColor: masterEmailEnabled ? 'rgba(37,99,235,0.08)' : 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: masterEmailEnabled ? '#2563eb' : 'var(--text-muted)',
                }}
              >
                <Mail className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-xs flex flex-wrap items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                  <span>Email ke Dai</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: masterEmailEnabled ? '#2563eb' : 'var(--bg-surface)',
                      color: masterEmailEnabled ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    {masterEmailEnabled ? 'AKTIF' : 'OFF'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Kirim via lajnahdai.dpp@gmail.com ({channelCounts.email}/{channelCounts.total} menu).
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={masterEmailEnabled}
                onChange={(e) => onChangeConfig({ ...config, enabledDaiEmail: e.target.checked })}
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{
                  backgroundColor: masterEmailEnabled ? '#2563eb' : 'var(--border-subtle)',
                }}
              />
            </label>
          </div>

          {/* Master Toggle 4: Notifikasi Aplikasi Dai */}
          <div
            className="rounded-2xl border p-3.5 flex items-start justify-between gap-2.5 transition-all"
            style={{
              borderColor: masterAppEnabled ? '#7c3aed' : 'var(--border-subtle)',
              backgroundColor: masterAppEnabled ? 'rgba(124,58,237,0.08)' : 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-start gap-2.5 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  color: masterAppEnabled ? '#7c3aed' : 'var(--text-muted)',
                }}
              >
                <Smartphone className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div className="font-bold text-xs flex flex-wrap items-center gap-1" style={{ color: 'var(--text-primary)' }}>
                  <span>Aplikasi (Push)</span>
                  <span
                    className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                    style={{
                      backgroundColor: masterAppEnabled ? '#7c3aed' : 'var(--bg-surface)',
                      color: masterAppEnabled ? '#ffffff' : 'var(--text-muted)',
                    }}
                  >
                    {masterAppEnabled ? 'AKTIF' : 'OFF'}
                  </span>
                </div>
                <p className="mt-0.5 text-[10px] leading-snug" style={{ color: 'var(--text-secondary)' }}>
                  Lonceng &amp; notifikasi app SAPADAI ({channelCounts.app}/{channelCounts.total} menu).
                </p>
              </div>
            </div>
            <label className="relative inline-flex items-center cursor-pointer shrink-0 mt-0.5">
              <input
                type="checkbox"
                className="sr-only peer"
                checked={masterAppEnabled}
                onChange={(e) => onChangeConfig({ ...config, enabledDaiApp: e.target.checked })}
              />
              <div
                className="w-10 h-5 rounded-full transition-colors after:content-[''] after:absolute after:top-0.5 after:left-0.5 after:bg-white after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:after:translate-x-5"
                style={{
                  backgroundColor: masterAppEnabled ? '#7c3aed' : 'var(--border-subtle)',
                }}
              />
            </label>
          </div>
        </div>

        {/* Grup Admin Selector */}
        <div
          className="rounded-2xl border p-4 space-y-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                Pilih Grup WhatsApp Admin Tujuan
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Semua notifikasi target <strong>Grup Admin</strong> akan dikirimkan ke grup yang dipilih di bawah ini.
              </div>
            </div>
            <button
              type="button"
              disabled={loadingGroups}
              onClick={() => void onRefreshGroups()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-1.5 text-[11px] font-semibold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingGroups ? 'animate-spin' : ''}`} />
              <span>{loadingGroups ? 'Memuat Grup...' : `Muat Daftar Grup (${groups.length})`}</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                Pilih dari Grup WhatsApp Aktif
              </label>
              <select
                value={groups.some((g) => g.jid === config.adminGroupJid) ? config.adminGroupJid : ''}
                onChange={(e) => {
                  const jid = e.target.value;
                  const found = groups.find((g) => g.jid === jid);
                  onChangeConfig({
                    ...config,
                    adminGroupJid: jid,
                    adminGroupName: found?.name || '',
                  });
                }}
                className="w-full rounded-xl border px-3 py-2 text-xs"
                style={inputStyle}
              >
                <option value="">-- Pilih Grup Admin dari Wapisender --</option>
                {groups.map((g) => (
                  <option key={g.jid} value={g.jid}>
                    {g.name} ({g.participantCount} anggota)
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                ID / JID Grup Admin (Otomatis atau Manual)
              </label>
              <input
                type="text"
                value={config.adminGroupJid}
                onChange={(e) =>
                  onChangeConfig({
                    ...config,
                    adminGroupJid: e.target.value,
                    adminGroupName:
                      groups.find((g) => g.jid === e.target.value)?.name || config.adminGroupName || 'Grup Admin',
                  })
                }
                placeholder="Contoh: 120363xxxxxxxx@g.us"
                className="w-full rounded-xl border px-3 py-2 font-mono-code text-xs"
                style={inputStyle}
              />
            </div>
          </div>

          {config.enabledAdminGroup && !config.adminGroupJid.trim() && (
            <div className="flex items-center gap-1.5 text-[11px] font-semibold" style={{ color: 'var(--status-warning)' }}>
              <AlertCircle className="h-3.5 w-3.5 shrink-0" />
              <span>Notifikasi ke Grup Admin aktif, namun Grup Admin tujuan belum dipilih.</span>
            </div>
          )}
        </div>
      </div>

      {/* ====================================================================
          PENGATURAN JEDA ANTI-SPAM ANTREAN, OTP RATE-LIMIT & TRIGGER GAS
          ==================================================================== */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card Delay Antrean Latar Belakang */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <Timer className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <div>
              <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Jeda Antrean Latar Belakang
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Tidak memblokir penginputan data; antrean dikirim otomatis oleh server.
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                Jeda Request Berulang 1 Orang (detik)
              </label>
              <div className="flex items-center gap-2">
                <NumericInput
                  min={5}
                  max={3600}
                  emptyFallback={60}
                  value={config.samePersonDelaySec}
                  onValueChange={(val) =>
                    onChangeConfig({
                      ...config,
                      samePersonDelaySec: val,
                    })
                  }
                  className="w-28 rounded-xl border px-3 py-2 font-mono-code font-bold tabular-nums"
                  style={inputStyle}
                />
                <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  = {formatSecBadge(config.samePersonDelaySec)} (Default: 60 dtk / 1 mnt)
                </span>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1 text-[11px]" style={{ color: 'var(--text-primary)' }}>
                Jeda Antrean Banyak Dai Bersamaan (detik)
              </label>
              <div className="flex items-center gap-2">
                <NumericInput
                  min={5}
                  max={3600}
                  emptyFallback={120}
                  value={config.crossUserDelaySec}
                  onValueChange={(val) =>
                    onChangeConfig({
                      ...config,
                      crossUserDelaySec: val,
                    })
                  }
                  className="w-28 rounded-xl border px-3 py-2 font-mono-code font-bold tabular-nums"
                  style={inputStyle}
                />
                <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  = {formatSecBadge(config.crossUserDelaySec)} (Default: 120 dtk / 2 mnt)
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Card Batas Permintaan Token OTP */}
        <div className="surface-card p-4 space-y-3">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0" style={{ color: 'var(--status-warning)' }} />
            <div>
              <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Countdown Batas Token OTP (Ganti WA/Sandi)
              </h3>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Khusus permintaan token verifikasi, hitung mundur ditampilkan langsung di layar Dai.
              </p>
            </div>
          </div>

          <div className="grid grid-cols-3 gap-2">
            <div>
              <label className="block font-semibold mb-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                Jeda Ulang (dtk)
              </label>
              <NumericInput
                min={15}
                max={600}
                emptyFallback={60}
                value={config.otpCooldownSec}
                onValueChange={(val) =>
                  onChangeConfig({
                    ...config,
                    otpCooldownSec: val,
                  })
                }
                className="w-full rounded-xl border px-2.5 py-2 font-mono-code font-bold tabular-nums"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                Maks Permintaan
              </label>
              <NumericInput
                min={1}
                max={20}
                emptyFallback={3}
                value={config.otpMaxPerWindow}
                onValueChange={(val) =>
                  onChangeConfig({
                    ...config,
                    otpMaxPerWindow: val,
                  })
                }
                className="w-full rounded-xl border px-2.5 py-2 font-mono-code font-bold tabular-nums"
                style={inputStyle}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1 text-[10px]" style={{ color: 'var(--text-secondary)' }}>
                Per Rentang (mnt)
              </label>
              <NumericInput
                min={5}
                max={120}
                emptyFallback={15}
                value={config.otpWindowMinutes}
                onValueChange={(val) =>
                  onChangeConfig({
                    ...config,
                    otpWindowMinutes: val,
                  })
                }
                className="w-full rounded-xl border px-2.5 py-2 font-mono-code font-bold tabular-nums"
                style={inputStyle}
              />
            </div>
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Saat ini: maks <strong>{config.otpMaxPerWindow}x</strong> minta OTP per{' '}
            <strong>{config.otpWindowMinutes} menit</strong>, dengan jeda <strong>{config.otpCooldownSec} detik</strong> antar permintaan.
          </p>
        </div>

        {/* Card Status Trigger Otomatis GAS */}
        <div className="surface-card p-4 flex flex-col justify-between gap-3">
          <div className="space-y-2">
            <div className="flex items-center gap-2">
              <Zap className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <div>
                <h3 className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Mesin Pengiriman Otomatis Terjadwal
                </h3>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Mengirim antrean notifikasi tiap 1 menit &amp; mengecek jadwal pengingat tiap 15 menit.
                </p>
              </div>
            </div>

            <div className="space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Trigger Antrean (1 menit)</span>
                <span
                  className="font-bold"
                  style={{
                    color: triggersStatus?.queueTriggerActive
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {triggersStatus?.queueTriggerActive ? 'Aktif' : 'Belum Aktif'}
                </span>
              </div>
              <div className="flex items-center justify-between rounded-lg px-2.5 py-1.5" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                <span style={{ color: 'var(--text-secondary)' }}>Trigger Reminder (15 menit)</span>
                <span
                  className="font-bold"
                  style={{
                    color: triggersStatus?.reminderTriggerActive
                      ? 'var(--status-success)'
                      : 'var(--status-warning)',
                  }}
                >
                  {triggersStatus?.reminderTriggerActive ? 'Aktif' : 'Belum Aktif'}
                </span>
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={syncingTriggers}
            onClick={() => void onSyncTriggers()}
            className="btn-secondary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
          >
            <Zap className={`h-3.5 w-3.5 ${syncingTriggers ? 'animate-pulse' : ''}`} />
            <span>{syncingTriggers ? 'Menyinkronkan Jadwal...' : 'Aktifkan / Sinkronkan Jadwal Otomatis'}</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          MATRIKS KONTROL KANAL NOTIFIKASI KE DAI (WA · EMAIL · APLIKASI)
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ShieldCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <span>Kontrol Kanal Notifikasi ke Dai (WA · Email · Aplikasi)</span>
            </h3>
            <p className="mt-0.5 text-[11px] leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Atur notifikasi apa saja yang boleh dikirim ke Dai per saluran. Nonaktifkan <strong>WA</strong> pada aktivitas rutin (seperti edit profil/SDM) agar nomor WhatsApp tidak terkena limit atau disconnect, sementara <strong>Email</strong> dan <strong>Aplikasi</strong> tetap aktif tanpa batas ban.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => applyDaiChannelPreset('safe_wa')}
              className="btn-primary !min-h-0 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
              title="Aktifkan WA hanya untuk event penting (akun, verifikasi, izin, kafalah); Email & Aplikasi aktif semua"
            >
              Mode Aman WA (Anti-Ban)
            </button>
            <button
              type="button"
              onClick={() => applyDaiChannelPreset('all_email_app')}
              className="btn-secondary !min-h-0 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              Aktifkan Semua Email &amp; App
            </button>
            <button
              type="button"
              onClick={() => applyDaiChannelPreset('mute_all_wa')}
              className="btn-secondary !min-h-0 rounded-xl px-3 py-1.5 text-[11px] font-bold cursor-pointer"
            >
              Matikan Semua WA Dai
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border" style={{ borderColor: 'var(--border-subtle)' }}>
          <table className="w-full text-left border-collapse min-w-[640px]">
            <thead>
              <tr
                className="text-[10px] font-bold uppercase tracking-wider border-b"
                style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <th className="py-2.5 px-3.5">Jenis Aktivitas / Perubahan</th>
                <th className="py-2.5 px-3 text-center w-24">WA Grup Admin</th>
                <th className="py-2.5 px-3 text-center w-24">WA Dai</th>
                <th className="py-2.5 px-3 text-center w-24">Email Dai</th>
                <th className="py-2.5 px-3 text-center w-24">Aplikasi Dai</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {WA_NOTIF_EVENT_META.map((ev) => {
                const evCfg = config.events[ev.key] || DEFAULT_WA_NOTIF_EVENTS[ev.key];
                const emailOn = evCfg.enabledDaiEmail !== false;
                const appOn = evCfg.enabledDaiApp !== false;
                const isSafeKey = WA_SAFE_MODE_DAI_EVENTS.includes(ev.key);
                return (
                  <tr
                    key={ev.key}
                    className="transition-colors hover:bg-[var(--bg-surface-muted)]"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <td className="py-2.5 px-3.5">
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setSelectedEvent(ev.key)}
                          className="font-bold text-xs text-left hover:underline cursor-pointer"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {ev.label}
                        </button>
                        {isSafeKey && (
                          <span
                            className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                          >
                            Prioritas
                          </span>
                        )}
                      </div>
                      <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {ev.category} · {ev.description}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={evCfg.enabledAdminGroup}
                        aria-label={`Toggle WA Grup Admin untuk ${ev.label}`}
                        onClick={() => updateEventConfig({ enabledAdminGroup: !evCfg.enabledAdminGroup }, ev.key)}
                        className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all border"
                        style={{
                          backgroundColor: evCfg.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--bg-surface)',
                          borderColor: evCfg.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: evCfg.enabledAdminGroup ? '#ffffff' : 'var(--text-muted)',
                          opacity: config.enabledAdminGroup ? 1 : 0.45,
                        }}
                      >
                        {evCfg.enabledAdminGroup ? 'ON' : 'OFF'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={evCfg.enabledDai}
                        aria-label={`Toggle WA Dai untuk ${ev.label}`}
                        onClick={() => updateEventConfig({ enabledDai: !evCfg.enabledDai }, ev.key)}
                        className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all border"
                        style={{
                          backgroundColor: evCfg.enabledDai ? '#059669' : 'var(--bg-surface)',
                          borderColor: evCfg.enabledDai ? '#059669' : 'var(--border-subtle)',
                          color: evCfg.enabledDai ? '#ffffff' : 'var(--text-muted)',
                          opacity: config.enabledDai ? 1 : 0.45,
                        }}
                      >
                        {evCfg.enabledDai ? 'WA ON' : 'WA OFF'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={emailOn}
                        aria-label={`Toggle Email Dai untuk ${ev.label}`}
                        onClick={() => updateEventConfig({ enabledDaiEmail: !emailOn }, ev.key)}
                        className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all border"
                        style={{
                          backgroundColor: emailOn ? '#2563eb' : 'var(--bg-surface)',
                          borderColor: emailOn ? '#2563eb' : 'var(--border-subtle)',
                          color: emailOn ? '#ffffff' : 'var(--text-muted)',
                          opacity: masterEmailEnabled ? 1 : 0.45,
                        }}
                      >
                        {emailOn ? 'Email ON' : 'OFF'}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-center">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={appOn}
                        aria-label={`Toggle Notifikasi Aplikasi Dai untuk ${ev.label}`}
                        onClick={() => updateEventConfig({ enabledDaiApp: !appOn }, ev.key)}
                        className="inline-flex items-center justify-center rounded-lg px-2.5 py-1 text-[10px] font-bold cursor-pointer transition-all border"
                        style={{
                          backgroundColor: appOn ? '#7c3aed' : 'var(--bg-surface)',
                          borderColor: appOn ? '#7c3aed' : 'var(--border-subtle)',
                          color: appOn ? '#ffffff' : 'var(--text-muted)',
                          opacity: masterAppEnabled ? 1 : 0.45,
                        }}
                      >
                        {appOn ? 'App ON' : 'OFF'}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <span>
            Ringkasan aktif: <strong style={{ color: 'var(--text-primary)' }}>WA Dai {channelCounts.wa}/{channelCounts.total}</strong> ·{' '}
            <strong style={{ color: 'var(--text-primary)' }}>Email {channelCounts.email}/{channelCounts.total}</strong> ·{' '}
            <strong style={{ color: 'var(--text-primary)' }}>Aplikasi {channelCounts.app}/{channelCounts.total}</strong>
          </span>
          <button
            type="button"
            disabled={savingConfig}
            onClick={() => void onSaveConfig()}
            className="btn-primary !min-h-0 inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-[11px] font-bold cursor-pointer disabled:opacity-60"
          >
            <Save className="h-3.5 w-3.5" />
            <span>{savingConfig ? 'Menyimpan...' : 'Simpan Perubahan Kanal'}</span>
          </button>
        </div>
      </div>

      {/* ====================================================================
          TEMPLATE EDITOR PER JENIS AKTIVITAS (15 EVENT) + PLACEHOLDER MODAL
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>Pengaturan Format &amp; Template Notifikasi per Aktivitas ({WA_NOTIF_EVENT_META.length} Menu)</span>
            </h3>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Format pesan ke <strong>Grup Admin</strong> dan format pesan ke <strong>Dai Terkait</strong> diatur terpisah untuk setiap jenis aktivitas.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowPlaceholderModal(true)}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Tag className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Daftar Personalisasi ({WA_NOTIF_PLACEHOLDERS.length} Placeholder)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left: Event Selector List */}
          <div className="lg:col-span-4 space-y-2.5">
            <div className="relative">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={eventSearch}
                onChange={(e) => setEventSearch(e.target.value)}
                placeholder="Cari jenis aktivitas..."
                className="w-full rounded-xl border pl-8 pr-3 py-2 text-xs"
                style={inputStyle}
              />
            </div>

            <div className="max-h-[540px] overflow-y-auto space-y-1.5 pr-1">
              {filteredEvents.map((ev) => {
                const evCfg = config.events[ev.key] || DEFAULT_WA_NOTIF_EVENTS[ev.key];
                const active = selectedEvent === ev.key;
                return (
                  <button
                    key={ev.key}
                    type="button"
                    onClick={() => setSelectedEvent(ev.key)}
                    className="w-full text-left rounded-xl border px-3 py-2.5 transition-all cursor-pointer"
                    style={{
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="font-bold text-xs truncate" style={{ color: 'var(--text-primary)' }}>
                          {ev.label}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {ev.category}
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center justify-end gap-1 shrink-0">
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                          style={{
                            backgroundColor: evCfg.enabledAdminGroup ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                            color: evCfg.enabledAdminGroup ? '#ffffff' : 'var(--text-muted)',
                          }}
                          title="WA Grup Admin"
                        >
                          Adm
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                          style={{
                            backgroundColor: evCfg.enabledDai ? '#059669' : 'var(--bg-surface-muted)',
                            color: evCfg.enabledDai ? '#ffffff' : 'var(--text-muted)',
                          }}
                          title="WA ke Dai"
                        >
                          WA
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                          style={{
                            backgroundColor: evCfg.enabledDaiEmail !== false ? '#2563eb' : 'var(--bg-surface-muted)',
                            color: evCfg.enabledDaiEmail !== false ? '#ffffff' : 'var(--text-muted)',
                          }}
                          title="Email ke Dai"
                        >
                          Mail
                        </span>
                        <span
                          className="rounded px-1.5 py-0.5 text-[9px] font-bold"
                          style={{
                            backgroundColor: evCfg.enabledDaiApp !== false ? '#7c3aed' : 'var(--bg-surface-muted)',
                            color: evCfg.enabledDaiApp !== false ? '#ffffff' : 'var(--text-muted)',
                          }}
                          title="Notifikasi Aplikasi Dai"
                        >
                          App
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right: Active Event Dual Template Editor */}
          <div className="lg:col-span-8 space-y-4">
            <div
              className="rounded-2xl border p-4 space-y-3"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    {currentEventMeta.category}
                  </div>
                  <h4 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    {currentEventMeta.label}
                  </h4>
                  <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                    {currentEventMeta.description}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    updateEventConfig({
                      templateAdminGroup: DEFAULT_WA_NOTIF_EVENTS[selectedEvent].templateAdminGroup,
                      templateDai: DEFAULT_WA_NOTIF_EVENTS[selectedEvent].templateDai,
                    });
                    onToast(`Template "${currentEventMeta.label}" dikembalikan ke default.`);
                  }}
                  className="btn-secondary inline-flex items-center gap-1 rounded-xl px-3 py-1.5 text-[11px] font-semibold cursor-pointer"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Reset Default</span>
                </button>
              </div>

              {/* Per-Event Toggles */}
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-1">
                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={currentEventCfg.enabledAdminGroup}
                    onChange={(e) => updateEventConfig({ enabledAdminGroup: e.target.checked })}
                    className="h-4 w-4 rounded accent-[var(--accent-primary)]"
                  />
                  <span>WA Grup Admin</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={currentEventCfg.enabledDai}
                    onChange={(e) => updateEventConfig({ enabledDai: e.target.checked })}
                    className="h-4 w-4 rounded accent-emerald-600"
                  />
                  <span>WA Dai</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={currentEventCfg.enabledDaiEmail !== false}
                    onChange={(e) => updateEventConfig({ enabledDaiEmail: e.target.checked })}
                    className="h-4 w-4 rounded accent-blue-600"
                  />
                  <span>Email Dai</span>
                </label>

                <label className="inline-flex items-center gap-2 cursor-pointer font-semibold" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={currentEventCfg.enabledDaiApp !== false}
                    onChange={(e) => updateEventConfig({ enabledDaiApp: e.target.checked })}
                    className="h-4 w-4 rounded accent-violet-600"
                  />
                  <span>Aplikasi Dai</span>
                </label>
              </div>
            </div>

            {/* Dual Editor Grid */}
            <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
              {/* Template 1: Grup Admin */}
              <div
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  borderColor: focusedField === 'admin' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-xs flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <Users className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    <span>Format ke Grup Admin</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedField('admin');
                      setShowPlaceholderModal(true);
                    }}
                    className="text-[11px] font-bold underline cursor-pointer"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    + Sisipkan Personalisasi
                  </button>
                </div>

                <textarea
                  ref={adminTextareaRef}
                  rows={7}
                  value={currentEventCfg.templateAdminGroup}
                  onFocus={() => setFocusedField('admin')}
                  onChange={(e) => updateEventConfig({ templateAdminGroup: e.target.value })}
                  className="w-full rounded-xl border p-3 font-mono-code text-[11px] leading-relaxed"
                  style={inputStyle}
                />

                <div
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                    Pratinjau Pesan Grup Admin
                  </div>
                  <pre
                    className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {adminPreviewText}
                  </pre>
                </div>

                <button
                  type="button"
                  disabled={sendingTestTarget !== null || !config.adminGroupJid.trim()}
                  onClick={() => void handleTestSend('admin')}
                  className="btn-secondary w-full inline-flex items-center justify-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50"
                >
                  <Send className="h-3.5 w-3.5" />
                  <span>
                    {sendingTestTarget === 'admin'
                      ? 'Mengirim Uji ke Grup Admin...'
                      : 'Uji Kirim Format Ini ke Grup Admin'}
                  </span>
                </button>
              </div>

              {/* Template 2: Dai Terkait */}
              <div
                className="rounded-2xl border p-4 space-y-3"
                style={{
                  borderColor: focusedField === 'dai' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="font-bold text-xs flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                    <User className="h-3.5 w-3.5" style={{ color: 'var(--status-success)' }} />
                    <span>Format ke Dai Terkait</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setFocusedField('dai');
                      setShowPlaceholderModal(true);
                    }}
                    className="text-[11px] font-bold underline cursor-pointer"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    + Sisipkan Personalisasi
                  </button>
                </div>

                <textarea
                  ref={daiTextareaRef}
                  rows={7}
                  value={currentEventCfg.templateDai}
                  onFocus={() => setFocusedField('dai')}
                  onChange={(e) => updateEventConfig({ templateDai: e.target.value })}
                  className="w-full rounded-xl border p-3 font-mono-code text-[11px] leading-relaxed"
                  style={inputStyle}
                />

                <div
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[10px] font-bold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                    Pratinjau Pesan Dai Terkait
                  </div>
                  <pre
                    className="whitespace-pre-wrap font-sans text-[11px] leading-relaxed"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {daiPreviewText}
                  </pre>
                </div>

                <div className="flex items-center gap-2">
                  <input
                    type="tel"
                    value={testDaiPhone}
                    onChange={(e) => setTestDaiPhone(e.target.value)}
                    placeholder="No. WA uji (mis. 0812...)"
                    className="flex-1 rounded-xl border px-3 py-2 font-mono-code text-[11px] tabular-nums"
                    style={inputStyle}
                  />
                  <button
                    type="button"
                    disabled={sendingTestTarget !== null || !testDaiPhone.trim()}
                    onClick={() => void handleTestSend('dai')}
                    className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{sendingTestTarget === 'dai' ? 'Mengirim...' : 'Uji Kirim'}</span>
                  </button>
                </div>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                disabled={savingConfig}
                onClick={() => void onSaveConfig()}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{savingConfig ? 'Menyimpan...' : 'Simpan Semua Template & Pengaturan'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* ====================================================================
          ANTREAN NOTIFIKASI LATAR BELAKANG (21_WA_Notif_Queue)
          ==================================================================== */}
      <div className="surface-card p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <ListChecks className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              <span>Pantauan Antrean Notifikasi Latar Belakang</span>
            </h3>
            <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Antrean pengiriman otomatis tersimpan di Sheet <span className="font-mono-code">21_WA_Notif_Queue</span> dan berjalan di balik layar dengan hitung mundur jeda anti-spam.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={loadingQueue}
              onClick={() => void loadQueue()}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingQueue ? 'animate-spin' : ''}`} />
              <span>Segarkan</span>
            </button>
            <button
              type="button"
              disabled={processingQueue || queueCounts.queued === 0}
              onClick={() => void handleProcessQueue(false)}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              <span>Proses Jatuh Tempo</span>
            </button>
            <button
              type="button"
              disabled={processingQueue || queueCounts.queued === 0}
              onClick={() => void handleProcessQueue(true)}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50"
            >
              <Send className="h-3.5 w-3.5" />
              <span>Kirim Paksa Sekarang</span>
            </button>
            {queueCounts.queued > 0 && (
              <button
                type="button"
                disabled={processingQueue}
                onClick={() => void handleCancelQueueItem(undefined, true)}
                className="rounded-xl border px-3 py-2 text-[11px] font-bold cursor-pointer disabled:opacity-50 inline-flex items-center gap-1.5"
                style={{
                  borderColor: 'var(--status-danger)',
                  color: 'var(--status-danger)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>Batalkan Semua Antri</span>
              </button>
            )}
          </div>
        </div>

        {/* Filter & Summary Counters */}
        <div className="flex flex-wrap items-center gap-2">
          {(
            [
              { key: 'ALL', label: 'Semua', count: queueItems.length },
              { key: 'QUEUED', label: 'Antri', count: queueCounts.queued },
              { key: 'SENT', label: 'Terkirim', count: queueCounts.sent },
              { key: 'FAILED', label: 'Gagal', count: queueCounts.failed },
              { key: 'CANCELED', label: 'Dibatalkan', count: queueCounts.cancelled },
            ] as const
          ).map((f) => {
            const active = queueFilter === f.key;
            return (
              <button
                key={f.key}
                type="button"
                onClick={() => setQueueFilter(f.key)}
                className="rounded-xl border px-3 py-1.5 text-[11px] font-bold tabular-nums transition-all cursor-pointer"
                style={{
                  borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                  color: active ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {f.label} ({f.count})
              </button>
            );
          })}
        </div>

        {loadingQueue ? (
          <div className="py-8 flex justify-center">
            <SmartLoader label="Memuat antrean notifikasi..." />
          </div>
        ) : filteredQueueItems.length === 0 ? (
          <div
            className="rounded-xl border border-dashed p-6 text-center text-[11px]"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
          >
            <Bell className="h-6 w-6 mx-auto mb-1.5 opacity-50" />
            Belum ada data antrean notifikasi untuk filter ini.
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-left border-collapse text-[11px]">
              <thead>
                <tr style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>
                  <th className="px-3 py-2.5 font-bold">Status &amp; Countdown</th>
                  <th className="px-3 py-2.5 font-bold">Aktivitas</th>
                  <th className="px-3 py-2.5 font-bold">Tujuan</th>
                  <th className="px-3 py-2.5 font-bold">Cuplikan Pesan</th>
                  <th className="px-3 py-2.5 font-bold">Jadwal / Terkirim</th>
                  <th className="px-3 py-2.5 font-bold text-right">Aksi</th>
                </tr>
              </thead>
              <tbody>
                {filteredQueueItems.slice(0, 60).map((item) => {
                  const st = String(item.status || '').toUpperCase();
                  const remainSec =
                    st === 'QUEUED' && item.scheduledAtMs
                      ? Math.max(0, Math.ceil((item.scheduledAtMs - (nowTickMs + serverOffsetMs)) / 1000))
                      : 0;
                  const evMeta = WA_NOTIF_EVENT_META.find((m) => m.key === item.eventKey);
                  return (
                    <tr
                      key={item.id}
                      className="border-t"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                    >
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <div className="flex flex-col gap-1">
                          <span
                            className="inline-flex w-fit items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor:
                                st === 'SENT'
                                  ? 'rgba(16,185,129,0.14)'
                                  : st === 'FAILED'
                                    ? 'rgba(239,68,68,0.14)'
                                    : st === 'QUEUED'
                                      ? 'var(--accent-soft)'
                                      : 'var(--bg-surface-muted)',
                              color:
                                st === 'SENT'
                                  ? 'var(--status-success)'
                                  : st === 'FAILED'
                                    ? 'var(--status-danger)'
                                    : st === 'QUEUED'
                                      ? 'var(--accent-primary)'
                                      : 'var(--text-muted)',
                            }}
                          >
                            {st === 'SENT' && <CheckCircle2 className="h-3 w-3" />}
                            {st === 'QUEUED' && <Clock className="h-3 w-3" />}
                            <span>{st}</span>
                          </span>
                          {st === 'QUEUED' && (
                            <span
                              className="font-mono-code text-[10px] font-bold tabular-nums"
                              style={{ color: remainSec > 0 ? 'var(--status-warning)' : 'var(--status-success)' }}
                            >
                              {remainSec > 0 ? `Jeda ${formatSecBadge(remainSec)}` : 'Siap Kirim'}
                            </span>
                          )}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-bold">{evMeta?.label || item.eventKey}</div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          Pelaku: {item.actorName || '-'}
                        </div>
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold">
                          {item.targetType === 'admin_group' ? 'Grup Admin' : item.targetName || item.daiName || 'Dai'}
                        </div>
                        <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {item.targetJidOrPhone}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 max-w-xs">
                        <div className="line-clamp-2 whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
                          {item.message}
                        </div>
                        {item.lastError && (
                          <div className="mt-0.5 text-[10px] font-semibold" style={{ color: 'var(--status-danger)' }}>
                            {item.lastError}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap font-mono-code text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        <div>Jadwal: {item.scheduledAt || '-'}</div>
                        {item.sentAt && <div>Kirim: {item.sentAt}</div>}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        {st === 'QUEUED' ? (
                          <button
                            type="button"
                            disabled={processingQueue}
                            onClick={() => void handleCancelQueueItem(item.id, false)}
                            className="rounded-lg border px-2 py-1 text-[10px] font-bold cursor-pointer disabled:opacity-50"
                            style={{
                              borderColor: 'var(--status-danger)',
                              color: 'var(--status-danger)',
                            }}
                          >
                            Batal
                          </button>
                        ) : (
                          <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            —
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* ====================================================================
          MODAL DAFTAR PERSONALISASI LENGKAP (32 PLACEHOLDER)
          ==================================================================== */}
      <AppModal
        open={showPlaceholderModal}
        onClose={() => setShowPlaceholderModal(false)}
        maxWidthClass="max-w-3xl"
        title="Daftar Lengkap Personalisasi (Placeholder) Notifikasi"
        subtitle={`Klik "Sisipkan" untuk menambahkan langsung ke template ${focusedField === 'admin' ? 'Grup Admin' : 'Dai Terkait'} yang sedang aktif.`}
      >
        <div className="space-y-3.5 text-xs">
          {/* Active Target Switcher inside modal */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <span className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Target sisipan:
              </span>
              <button
                type="button"
                onClick={() => setFocusedField('admin')}
                className="rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                style={{
                  borderColor: focusedField === 'admin' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: focusedField === 'admin' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  color: focusedField === 'admin' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                Template Grup Admin
              </button>
              <button
                type="button"
                onClick={() => setFocusedField('dai')}
                className="rounded-lg border px-2.5 py-1 text-[11px] font-bold cursor-pointer"
                style={{
                  borderColor: focusedField === 'dai' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: focusedField === 'dai' ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  color: focusedField === 'dai' ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                Template Dai Terkait
              </button>
            </div>

            <div className="relative w-full sm:w-60">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={placeholderSearch}
                onChange={(e) => setPlaceholderSearch(e.target.value)}
                placeholder="Cari placeholder..."
                className="w-full rounded-xl border pl-8 pr-3 py-1.5 text-xs"
                style={inputStyle}
              />
            </div>
          </div>

          {/* Category Tabs */}
          <div className="flex flex-wrap gap-1.5">
            {placeholderCategories.map((cat) => {
              const active = placeholderCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setPlaceholderCategory(cat)}
                  className="rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer"
                  style={{
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {cat === 'ALL' ? `Semua (${WA_NOTIF_PLACEHOLDERS.length})` : cat}
                </button>
              );
            })}
          </div>

          {/* Placeholder Grid */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {filteredPlaceholders.map((ph) => (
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
                  <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Contoh: <span className="font-medium">{ph.sample}</span>
                  </div>
                </div>
                <div className="flex items-center gap-1.5 pt-1">
                  <button
                    type="button"
                    onClick={() => insertPlaceholderIntoFocused(ph.token)}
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
        </div>
      </AppModal>
    </div>
  );
};
