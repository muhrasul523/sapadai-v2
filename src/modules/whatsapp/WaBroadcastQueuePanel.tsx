import React, { useMemo, useState } from 'react';
import {
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  FileText,
  Image as ImageIcon,
  Loader2,
  Paperclip,
  Pause,
  Play,
  RotateCcw,
  Search,
  Send,
  Trash2,
  XCircle,
} from 'lucide-react';
import type {
  WaBroadcastCampaignJob,
  WaBroadcastJobItem,
  WaBroadcastRecipientStatus,
} from '../../types/sapadai';
import { formatNumberId } from '../../utils/formatters';
import { estimateBatchSchedule, formatFileSizeBytes } from './waAuditHelpers';

export type WaRecipientRowAction = 'pause' | 'resume' | 'cancel' | 'requeue' | 'send_now';

interface WaBroadcastQueuePanelProps {
  jobs: WaBroadcastCampaignJob[];
  onBulkStartNow: (jobIds: string[]) => void;
  onBulkPause: (jobIds: string[]) => void;
  onBulkCancel: (jobIds: string[]) => void;
  onRecipientAction: (jobId: string, itemKey: string, action: WaRecipientRowAction) => void;
  onRemoveJob: (jobId: string) => void;
}

const JOB_STATUS_STYLE: Record<
  WaBroadcastCampaignJob['status'],
  { label: string; bg: string; color: string }
> = {
  running: { label: 'Berjalan', bg: 'rgba(16,185,129,0.14)', color: '#047857' },
  queued: { label: 'Antri', bg: 'rgba(14,165,233,0.14)', color: '#0369a1' },
  paused: { label: 'Dijeda', bg: 'rgba(245,158,11,0.16)', color: '#b45309' },
  completed: { label: 'Selesai', bg: 'rgba(16,185,129,0.12)', color: '#065f46' },
  canceled: { label: 'Dibatalkan', bg: 'rgba(244,63,94,0.14)', color: '#be123c' },
};

const RECIPIENT_STATUS_META: Record<
  WaBroadcastRecipientStatus,
  { label: string; bg: string; color: string }
> = {
  queued: { label: 'Antri', bg: 'rgba(14,165,233,0.12)', color: '#0369a1' },
  paused: { label: 'Dijeda', bg: 'rgba(245,158,11,0.14)', color: '#b45309' },
  sending: { label: 'Mengirim...', bg: 'rgba(99,102,241,0.15)', color: '#4338ca' },
  sent: { label: 'Terkirim', bg: 'rgba(16,185,129,0.14)', color: '#047857' },
  failed: { label: 'Gagal', bg: 'rgba(244,63,94,0.14)', color: '#be123c' },
  canceled: { label: 'Cancel', bg: 'rgba(100,116,139,0.15)', color: '#475569' },
};

function computeJobStats(items: WaBroadcastJobItem[]) {
  let sent = 0;
  let failed = 0;
  let queued = 0;
  let paused = 0;
  let sending = 0;
  let canceled = 0;
  for (const it of items) {
    if (it.deliveryStatus === 'sent') sent++;
    else if (it.deliveryStatus === 'failed') failed++;
    else if (it.deliveryStatus === 'queued') queued++;
    else if (it.deliveryStatus === 'paused') paused++;
    else if (it.deliveryStatus === 'sending') sending++;
    else if (it.deliveryStatus === 'canceled') canceled++;
  }
  const total = items.length;
  const doneCount = sent + failed + canceled;
  const remainingCount = queued + sending + paused;
  const pct = total > 0 ? Math.round((doneCount / total) * 100) : 0;
  return { total, sent, failed, queued, paused, sending, canceled, doneCount, remainingCount, pct };
}

export const WaBroadcastQueuePanel: React.FC<WaBroadcastQueuePanelProps> = ({
  jobs,
  onBulkStartNow,
  onBulkPause,
  onBulkCancel,
  onRecipientAction,
  onRemoveJob,
}) => {
  const [selectedJobIds, setSelectedJobIds] = useState<Set<string>>(new Set());
  const [expandedJobIds, setExpandedJobIds] = useState<Set<string>>(new Set());
  const [searchByJob, setSearchByJob] = useState<Record<string, string>>({});
  const [filterByJob, setFilterByJob] = useState<
    Record<string, 'all' | WaBroadcastRecipientStatus>
  >({});

  const validSelectedIds = useMemo(() => {
    const idSet = new Set(jobs.map((j) => j.id));
    return Array.from(selectedJobIds).filter((id) => idSet.has(id));
  }, [jobs, selectedJobIds]);

  const allChecked = jobs.length > 0 && validSelectedIds.length === jobs.length;

  const toggleSelectJob = (jobId: string) => {
    setSelectedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  const toggleSelectAll = () => {
    if (allChecked) {
      setSelectedJobIds(new Set());
    } else {
      setSelectedJobIds(new Set(jobs.map((j) => j.id)));
    }
  };

  const toggleExpandJob = (jobId: string) => {
    setExpandedJobIds((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) next.delete(jobId);
      else next.add(jobId);
      return next;
    });
  };

  if (jobs.length === 0) return null;

  return (
    <div className="surface-card p-4 space-y-3">
      {/* Header & Bulk Actions Bar */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
        <div className="flex items-center gap-2.5 flex-wrap">
          <label className="inline-flex items-center gap-2 cursor-pointer text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            <input
              type="checkbox"
              checked={allChecked}
              onChange={toggleSelectAll}
              className="rounded"
            />
            <span>Antrean & Progres Broadcast ({formatNumberId(jobs.length)})</span>
          </label>
          {validSelectedIds.length > 0 && (
            <span
              className="text-[11px] font-bold px-2 py-0.5 rounded-md tabular-nums"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              {validSelectedIds.length} broadcast dipilih
            </span>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            disabled={validSelectedIds.length === 0}
            onClick={() => onBulkStartNow(validSelectedIds)}
            className="btn-primary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
          >
            <Send className="h-3.5 w-3.5" />
            Kirim Sekarang ({validSelectedIds.length})
          </button>
          <button
            type="button"
            disabled={validSelectedIds.length === 0}
            onClick={() => onBulkPause(validSelectedIds)}
            className="btn-secondary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
          >
            <Pause className="h-3.5 w-3.5" />
            Jeda Sekaligus
          </button>
          <button
            type="button"
            disabled={validSelectedIds.length === 0}
            onClick={() => onBulkCancel(validSelectedIds)}
            className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 disabled:opacity-45 inline-flex items-center gap-1 cursor-pointer"
          >
            <Ban className="h-3.5 w-3.5" />
            Cancel Sekaligus
          </button>
        </div>
      </div>

      {/* Broadcast Job Cards */}
      <div className="space-y-3">
        {jobs.map((job) => {
          const stats = computeJobStats(job.items);
          const statusMeta = JOB_STATUS_STYLE[job.status];
          const isChecked = selectedJobIds.has(job.id);
          const isExpanded = expandedJobIds.has(job.id);
          const searchQ = (searchByJob[job.id] || '').trim().toLowerCase();
          const statusFilter = filterByJob[job.id] || 'all';
          const canStartOrResume =
            job.status === 'queued' ||
            job.status === 'paused' ||
            (job.status === 'completed' && stats.queued + stats.paused > 0);
          const canPause = job.status === 'running' || job.status === 'queued';
          const canCancel = job.status === 'running' || job.status === 'queued' || job.status === 'paused';
          const canRemove = job.status === 'completed' || job.status === 'canceled';

          const remainingEstimate =
            stats.remainingCount > 0 && job.status !== 'canceled'
              ? estimateBatchSchedule({
                  totalTargets: stats.remainingCount,
                  batchSize: job.batchSize,
                  minDelaySec: job.minDelaySec,
                  maxDelaySec: job.maxDelaySec,
                  batchPauseSec: job.batchPauseSec,
                  delayPerItem: true,
                })
              : null;

          const filteredItems = isExpanded
            ? job.items.filter((it) => {
                if (statusFilter !== 'all' && it.deliveryStatus !== statusFilter) return false;
                if (!searchQ) return true;
                return (
                  it.nama.toLowerCase().includes(searchQ) ||
                  it.wa.includes(searchQ) ||
                  it.kelompok.toLowerCase().includes(searchQ) ||
                  it.unit.toLowerCase().includes(searchQ)
                );
              })
            : [];

          const sentPct = stats.total > 0 ? (stats.sent / stats.total) * 100 : 0;
          const failPct = stats.total > 0 ? (stats.failed / stats.total) * 100 : 0;
          const cancelPct = stats.total > 0 ? (stats.canceled / stats.total) * 100 : 0;

          return (
            <div
              key={job.id}
              className="rounded-xl border p-3.5 space-y-3 transition-colors"
              style={{
                borderColor: isChecked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: isChecked ? 'var(--accent-soft)' : 'var(--bg-subtle)',
              }}
            >
              {/* Top Row: Checkbox + Title + Status + Per-Job Controls */}
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-2.5">
                <div className="flex items-start gap-2.5 min-w-0">
                  <input
                    type="checkbox"
                    checked={isChecked}
                    onChange={() => toggleSelectJob(job.id)}
                    className="mt-1 rounded cursor-pointer"
                  />
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="text-xs sm:text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {job.title}
                      </span>
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md inline-flex items-center gap-1"
                        style={{ backgroundColor: statusMeta.bg, color: statusMeta.color }}
                      >
                        {job.status === 'running' && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                        {statusMeta.label}
                      </span>
                      {job.attachment && (
                        <span
                          className="text-[10px] font-semibold px-2 py-0.5 rounded-md inline-flex items-center gap-1 border"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-card)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {job.attachment.mediaType === 'image' ? (
                            <ImageIcon className="h-3 w-3" />
                          ) : (
                            <Paperclip className="h-3 w-3" />
                          )}
                          <span className="max-w-[140px] truncate">{job.attachment.fileName}</span>
                          <span className="opacity-70">({formatFileSizeBytes(job.attachment.sizeBytes)})</span>
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                      {job.statusText}
                    </p>
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      <span>Dibuat: {job.createdAt}</span>
                      <span>
                        Delay: {job.minDelaySec}–{job.maxDelaySec} dtk/pesan · {job.batchSize} pesan/batch · jeda batch {job.batchPauseSec} dtk
                      </span>
                      {remainingEstimate && (
                        <span className="inline-flex items-center gap-1 font-semibold" style={{ color: 'var(--accent-primary)' }}>
                          <Clock className="h-3 w-3" />
                          Est. sisa {remainingEstimate.durationLabel} (selesai ~{remainingEstimate.estimatedEndLabel})
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Per-Job Action Buttons */}
                <div className="flex flex-wrap items-center gap-1.5 shrink-0 pl-6 md:pl-0">
                  {canStartOrResume && (
                    <button
                      type="button"
                      onClick={() => onBulkStartNow([job.id])}
                      className="btn-primary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Play className="h-3 w-3" />
                      {job.status === 'paused' ? 'Lanjutkan' : 'Kirim Sekarang'}
                    </button>
                  )}
                  {canPause && (
                    <button
                      type="button"
                      onClick={() => onBulkPause([job.id])}
                      className="btn-secondary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <Pause className="h-3 w-3" />
                      Jeda
                    </button>
                  )}
                  {canCancel && (
                    <button
                      type="button"
                      onClick={() => onBulkCancel([job.id])}
                      className="px-2.5 py-1.5 rounded-lg text-[11px] font-semibold bg-rose-600 text-white hover:bg-rose-700 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <XCircle className="h-3 w-3" />
                      Cancel Semua
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => toggleExpandJob(job.id)}
                    className="btn-secondary px-2.5 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1"
                  >
                    {isExpanded ? <ChevronUp className="h-3.5 w-3.5" /> : <ChevronDown className="h-3.5 w-3.5" />}
                    Penerima ({stats.total})
                  </button>
                  {canRemove && (
                    <button
                      type="button"
                      onClick={() => onRemoveJob(job.id)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer"
                      title="Hapus broadcast ini dari tampilan antrean"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>

              {/* 5 Counters Grid + Segmented Progress Bar */}
              <div className="space-y-2">
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-1.5 text-center">
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>Target</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {formatNumberId(stats.total)}
                    </p>
                  </div>
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium text-emerald-600">Terkirim</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums text-emerald-600">
                      {formatNumberId(stats.sent)}
                    </p>
                  </div>
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium text-rose-600">Gagal</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums text-rose-600">
                      {formatNumberId(stats.failed)}
                    </p>
                  </div>
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium text-sky-600">Antri</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums text-sky-600">
                      {formatNumberId(stats.queued + stats.sending)}
                    </p>
                  </div>
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium text-amber-600">Dijeda</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums text-amber-600">
                      {formatNumberId(stats.paused)}
                    </p>
                  </div>
                  <div className="rounded-lg px-2 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}>
                    <p className="text-[10px] font-medium text-slate-500">Cancel</p>
                    <p className="text-xs sm:text-sm font-extrabold tabular-nums text-slate-500">
                      {formatNumberId(stats.canceled)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <div
                    className="flex-1 h-2.5 rounded-full overflow-hidden flex"
                    style={{ backgroundColor: 'var(--bg-card)' }}
                  >
                    {sentPct > 0 && (
                      <div className="h-full bg-emerald-500 transition-all duration-300" style={{ width: `${sentPct}%` }} />
                    )}
                    {failPct > 0 && (
                      <div className="h-full bg-rose-500 transition-all duration-300" style={{ width: `${failPct}%` }} />
                    )}
                    {cancelPct > 0 && (
                      <div className="h-full bg-slate-400 transition-all duration-300" style={{ width: `${cancelPct}%` }} />
                    )}
                  </div>
                  <span className="text-[11px] font-bold tabular-nums w-10 text-right" style={{ color: 'var(--text-secondary)' }}>
                    {stats.pct}%
                  </span>
                </div>
              </div>

              {/* Expandable Per-Person Queue & Controls */}
              {isExpanded && (
                <div
                  className="rounded-xl border p-3 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                >
                  <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                    <div className="relative flex-1">
                      <Search
                        className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={searchByJob[job.id] || ''}
                        onChange={(e) =>
                          setSearchByJob((prev) => ({ ...prev, [job.id]: e.target.value }))
                        }
                        placeholder="Cari nama, nomor WA, atau kelompok dalam broadcast ini..."
                        className="input-field pl-8 w-full text-xs"
                      />
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(
                        [
                          { id: 'all', label: `Semua (${stats.total})` },
                          { id: 'queued', label: `Antri (${stats.queued})` },
                          { id: 'paused', label: `Dijeda (${stats.paused})` },
                          { id: 'sent', label: `Terkirim (${stats.sent})` },
                          { id: 'failed', label: `Gagal (${stats.failed})` },
                          { id: 'canceled', label: `Cancel (${stats.canceled})` },
                        ] as const
                      ).map((chip) => {
                        const active = statusFilter === chip.id;
                        return (
                          <button
                            key={chip.id}
                            type="button"
                            onClick={() =>
                              setFilterByJob((prev) => ({ ...prev, [job.id]: chip.id }))
                            }
                            className="px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer tabular-nums"
                            style={{
                              borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                              backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                              color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {chip.label}
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  <div
                    className="max-h-72 overflow-y-auto rounded-lg border divide-y"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {filteredItems.length === 0 ? (
                      <p className="p-4 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada penerima pada filter status ini.
                      </p>
                    ) : (
                      filteredItems.slice(0, 200).map((it, idx) => {
                        const rMeta = RECIPIENT_STATUS_META[it.deliveryStatus];
                        const isQueued = it.deliveryStatus === 'queued';
                        const isPaused = it.deliveryStatus === 'paused';
                        const isSending = it.deliveryStatus === 'sending';
                        const isRetryable = it.deliveryStatus === 'failed' || it.deliveryStatus === 'canceled';
                        return (
                          <div
                            key={it.key}
                            className="px-3 py-2 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="flex items-center gap-1.5 flex-wrap">
                                <span className="text-[10px] tabular-nums opacity-60">#{idx + 1}</span>
                                <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {it.nama}
                                </span>
                                <span
                                  className="text-[10px] font-bold px-1.5 py-0.2 rounded inline-flex items-center gap-1"
                                  style={{ backgroundColor: rMeta.bg, color: rMeta.color }}
                                >
                                  {isSending && <Loader2 className="h-2.5 w-2.5 animate-spin" />}
                                  {it.deliveryStatus === 'sent' && <CheckCircle2 className="h-2.5 w-2.5" />}
                                  {rMeta.label}
                                </span>
                              </div>
                              <p className="text-[11px] tabular-nums truncate" style={{ color: 'var(--text-muted)' }}>
                                {it.wa}
                                {it.kelompok ? ` · ${it.kelompok}` : ''}
                                {it.sentAt ? ` · ${it.sentAt}` : ''}
                                {it.note ? ` · ${it.note}` : ''}
                              </p>
                            </div>

                            {/* Per-Person Action Controls */}
                            <div className="flex flex-wrap items-center gap-1 shrink-0">
                              {(isQueued || isPaused) && (
                                <button
                                  type="button"
                                  onClick={() => onRecipientAction(job.id, it.key, 'send_now')}
                                  className="px-2 py-1 rounded-md text-[10px] font-semibold border cursor-pointer inline-flex items-center gap-1 hover:opacity-85"
                                  style={{
                                    borderColor: 'var(--accent-primary)',
                                    backgroundColor: 'var(--accent-soft)',
                                    color: 'var(--accent-primary)',
                                  }}
                                  title="Kirim pesan ke orang ini sekarang juga"
                                >
                                  <Send className="h-2.5 w-2.5" />
                                  Kirim
                                </button>
                              )}
                              {isQueued && (
                                <button
                                  type="button"
                                  onClick={() => onRecipientAction(job.id, it.key, 'pause')}
                                  className="btn-secondary px-2 py-1 text-[10px] font-semibold inline-flex items-center gap-1"
                                  title="Jeda pengiriman khusus orang ini"
                                >
                                  <Pause className="h-2.5 w-2.5" />
                                  Jeda
                                </button>
                              )}
                              {isPaused && (
                                <button
                                  type="button"
                                  onClick={() => onRecipientAction(job.id, it.key, 'resume')}
                                  className="btn-secondary px-2 py-1 text-[10px] font-semibold inline-flex items-center gap-1"
                                  title="Lanjutkan pengiriman untuk orang ini"
                                >
                                  <Play className="h-2.5 w-2.5" />
                                  Lanjut
                                </button>
                              )}
                              {(isQueued || isPaused) && (
                                <button
                                  type="button"
                                  onClick={() => onRecipientAction(job.id, it.key, 'cancel')}
                                  className="px-2 py-1 rounded-md text-[10px] font-semibold text-rose-600 border border-rose-500/30 hover:bg-rose-500/10 cursor-pointer inline-flex items-center gap-1"
                                  title="Batalkan pengiriman ke orang ini"
                                >
                                  <XCircle className="h-2.5 w-2.5" />
                                  Cancel
                                </button>
                              )}
                              {isRetryable && (
                                <button
                                  type="button"
                                  onClick={() => onRecipientAction(job.id, it.key, 'requeue')}
                                  className="btn-secondary px-2 py-1 text-[10px] font-semibold inline-flex items-center gap-1"
                                  title="Masukkan kembali ke antrean kirim"
                                >
                                  <RotateCcw className="h-2.5 w-2.5" />
                                  Antrikan Ulang
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })
                    )}
                  </div>
                  {filteredItems.length > 200 && (
                    <p className="text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
                      Menampilkan 200 dari {formatNumberId(filteredItems.length)} penerima. Gunakan pencarian untuk menemukan penerima tertentu.
                    </p>
                  )}

                  {/* Message Template Preview inside expanded job */}
                  <div
                    className="rounded-lg p-2 text-[11px] flex items-start gap-2 border"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <FileText className="h-3.5 w-3.5 mt-0.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                    <p className="whitespace-pre-wrap line-clamp-3" style={{ color: 'var(--text-secondary)' }}>
                      {job.messageTemplate || '(Hanya lampiran file tanpa teks)'}
                    </p>
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
