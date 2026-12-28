import React, { useCallback, useEffect, useState } from 'react';
import { ModalOverlayPortal } from '../../components/AppModal';
import {
  CheckCircle2,
  Clock,
  Eye,
  History,
  Loader2,
  Pause,
  Play,
  RefreshCw,
  Search,
  Send,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  WaBroadcastCampaign,
  WaBroadcastRecipient,
  WaMessageLogItem,
} from '../../types/sapadai';

interface WaBroadcastHistoryTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  onToast: (msg: string) => void;
}

const STATUS_STYLE: Record<string, { label: string; cls: string }> = {
  RUNNING: { label: 'Berjalan', cls: 'bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300' },
  SCHEDULED: { label: 'Terjadwal', cls: 'bg-violet-100 text-violet-800 dark:bg-violet-900/40 dark:text-violet-300' },
  PAUSED: { label: 'Dijeda', cls: 'bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300' },
  COMPLETED: { label: 'Selesai', cls: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300' },
  CANCELED: { label: 'Dibatalkan', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-300' },
  FAILED: { label: 'Gagal', cls: 'bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300' },
};

export const WaBroadcastHistoryTab: React.FC<WaBroadcastHistoryTabProps> = ({
  actor,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'campaigns' | 'logs'>('campaigns');
  const [statusFilter, setStatusFilter] = useState('');
  const [search, setSearch] = useState('');
  const [campaigns, setCampaigns] = useState<WaBroadcastCampaign[]>([]);
  const [loading, setLoading] = useState(false);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [actingId, setActingId] = useState('');

  // Recipients Modal
  const [detailCampaign, setDetailCampaign] = useState<WaBroadcastCampaign | null>(null);
  const [recipients, setRecipients] = useState<WaBroadcastRecipient[]>([]);
  const [loadingRecipients, setLoadingRecipients] = useState(false);
  const [recipientStatusFilter, setRecipientStatusFilter] = useState('');

  // Message Logs
  const [logs, setLogs] = useState<WaMessageLogItem[]>([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [logSearch, setLogSearch] = useState('');

  const loadCampaigns = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiService.waListBroadcasts({
          status: statusFilter,
          search: search.trim(),
          pageSize: 40,
          ...actor,
        });
        if (res.ok) {
          setCampaigns(res.items);
        } else if (!silent && res.error) {
          onToast(res.error);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [statusFilter, search, actor, onToast]
  );

  const loadLogs = useCallback(async () => {
    setLoadingLogs(true);
    try {
      const res = await apiService.waGetMessageLogs({
        limit: 100,
        search: logSearch.trim(),
        ...actor,
      });
      if (res.ok) setLogs(res.items);
      else if (res.error) onToast(res.error);
    } finally {
      setLoadingLogs(false);
    }
  }, [logSearch, actor, onToast]);

  useEffect(() => {
    if (subTab === 'campaigns') void loadCampaigns(false);
    else void loadLogs();
  }, [subTab, loadCampaigns, loadLogs]);

  // Auto-refresh while any broadcast is RUNNING
  useEffect(() => {
    if (subTab !== 'campaigns') return;
    const hasRunning = campaigns.some((c) => c.status === 'RUNNING');
    if (!hasRunning) return;
    const id = window.setInterval(() => void loadCampaigns(true), 8000);
    return () => window.clearInterval(id);
  }, [subTab, campaigns, loadCampaigns]);

  const openRecipientsModal = async (camp: WaBroadcastCampaign, st = '') => {
    setDetailCampaign(camp);
    setRecipientStatusFilter(st);
    setLoadingRecipients(true);
    try {
      const res = await apiService.waGetBroadcastRecipients({
        id: camp.id,
        status: st,
        pageSize: 100,
        ...actor,
      });
      if (res.ok) setRecipients(res.items);
      else onToast(res.error || 'Gagal memuat rincian penerima.');
    } finally {
      setLoadingRecipients(false);
    }
  };

  const handleAction = async (
    id: string,
    broadcastAction: 'pause' | 'resume' | 'send_now' | 'cancel'
  ) => {
    setActingId(id);
    try {
      const res = await apiService.waBroadcastAction({ id, broadcastAction, ...actor });
      if (res.ok) {
        onToast('Status broadcast diperbarui.');
        await loadCampaigns(true);
      } else {
        onToast(res.error || 'Gagal mengubah status broadcast.');
      }
    } finally {
      setActingId('');
    }
  };

  const handleDeleteOne = async (id: string) => {
    setActingId(id);
    try {
      const res = await apiService.waDeleteBroadcast(id, actor);
      if (res.ok) {
        onToast('Riwayat broadcast dihapus.');
        setSelectedIds((prev) => prev.filter((x) => x !== id));
        await loadCampaigns(true);
      } else {
        onToast(res.error || 'Gagal menghapus riwayat broadcast.');
      }
    } finally {
      setActingId('');
    }
  };

  const handleBulkDelete = async () => {
    if (selectedIds.length === 0) return;
    setLoading(true);
    try {
      const res = await apiService.waBulkDeleteBroadcasts(selectedIds, actor);
      if (res.ok) {
        onToast(`${selectedIds.length} riwayat broadcast berhasil dihapus.`);
        setSelectedIds([]);
        await loadCampaigns(false);
      } else {
        onToast(res.error || 'Gagal menghapus massal riwayat broadcast.');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          <button
            type="button"
            onClick={() => setSubTab('campaigns')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              subTab === 'campaigns' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            Riwayat Broadcast ({campaigns.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('logs')}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border flex items-center gap-1.5 ${
              subTab === 'logs' ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
            }`}
          >
            <Send className="w-3.5 h-3.5" />
            Log Pesan Terkirim
          </button>
        </div>

        <button
          type="button"
          onClick={() => (subTab === 'campaigns' ? void loadCampaigns(false) : void loadLogs())}
          disabled={loading || loadingLogs}
          className="btn-secondary text-xs"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading || loadingLogs ? 'animate-spin' : ''}`} />
          Segarkan
        </button>
      </div>

      {/* SUBTAB 1: RIWAYAT BROADCAST */}
      {subTab === 'campaigns' && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <div className="relative">
                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari judul broadcast..."
                  className="input-field pl-8 text-xs w-56"
                />
              </div>
              <select
                value={statusFilter}
                onChange={(e) => setStatusFilter(e.target.value)}
                className="input-field text-xs w-auto"
              >
                <option value="">Semua Status</option>
                <option value="RUNNING">Berjalan</option>
                <option value="SCHEDULED">Terjadwal</option>
                <option value="PAUSED">Dijeda</option>
                <option value="COMPLETED">Selesai</option>
                <option value="CANCELED">Dibatalkan</option>
                <option value="FAILED">Gagal</option>
              </select>
            </div>
            {selectedIds.length > 0 && (
              <button
                type="button"
                onClick={() => void handleBulkDelete()}
                className="btn-secondary text-xs text-rose-600"
              >
                <Trash2 className="w-3.5 h-3.5" />
                Hapus Terpilih ({selectedIds.length})
              </button>
            )}
          </div>

          <div className="space-y-2.5">
            {campaigns.length === 0 ? (
              <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                {loading ? 'Memuat riwayat broadcast dari WAGate...' : 'Belum ada riwayat broadcast.'}
              </div>
            ) : (
              campaigns.map((c) => {
                const stMeta = STATUS_STYLE[c.status] || {
                  label: c.status,
                  cls: 'bg-slate-100 text-slate-700',
                };
                const total = Math.max(1, c.totalRecipients);
                const sentPct = Math.round((c.sentCount / total) * 100);
                const failPct = Math.round((c.failedCount / total) * 100);
                const busy = actingId === c.id;
                return (
                  <div key={c.id} className="surface-muted rounded-xl p-3.5 space-y-2.5">
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <input
                          type="checkbox"
                          className="mt-1 accent-[#00a884]"
                          checked={selectedIds.includes(c.id)}
                          onChange={(e) =>
                            setSelectedIds((prev) =>
                              e.target.checked ? [...prev, c.id] : prev.filter((x) => x !== c.id)
                            )
                          }
                        />
                        <div className="min-w-0">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="font-bold text-xs sm:text-sm" style={{ color: 'var(--text-primary)' }}>
                              {c.name}
                            </span>
                            <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${stMeta.cls}`}>
                              {stMeta.label}
                            </span>
                          </div>
                          <p className="text-xs line-clamp-1 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                            {c.message || '—'}
                          </p>
                          <div className="text-[11px] mt-1 flex flex-wrap gap-x-3 gap-y-0.5" style={{ color: 'var(--text-muted)' }}>
                            <span>Perangkat: {c.sessionId || '—'}</span>
                            <span>Terkirim: <strong className="text-emerald-600">{c.sentCount}</strong></span>
                            <span>Gagal: <strong className="text-rose-600">{c.failedCount}</strong></span>
                            <span>Total: <strong>{c.totalRecipients}</strong></span>
                            {c.createdAt && <span>Dibuat: {new Date(c.createdAt).toLocaleString('id-ID')}</span>}
                          </div>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => void openRecipientsModal(c)}
                          className="btn-secondary text-[11px] py-1 px-2"
                        >
                          <Eye className="w-3 h-3" />
                          Rincian
                        </button>
                        {c.status === 'RUNNING' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAction(c.id, 'pause')}
                            className="btn-secondary text-[11px] py-1 px-2 text-amber-700"
                          >
                            <Pause className="w-3 h-3" />
                            Jeda
                          </button>
                        )}
                        {c.status === 'PAUSED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAction(c.id, 'resume')}
                            className="btn-secondary text-[11px] py-1 px-2 text-emerald-700"
                          >
                            <Play className="w-3 h-3" />
                            Lanjut
                          </button>
                        )}
                        {c.status === 'SCHEDULED' && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAction(c.id, 'send_now')}
                            className="btn-secondary text-[11px] py-1 px-2 text-[#00a884]"
                          >
                            <Send className="w-3 h-3" />
                            Kirim Sekarang
                          </button>
                        )}
                        {(c.status === 'RUNNING' || c.status === 'PAUSED' || c.status === 'SCHEDULED') && (
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void handleAction(c.id, 'cancel')}
                            className="btn-secondary text-[11px] py-1 px-2 text-rose-600"
                          >
                            <XCircle className="w-3 h-3" />
                            Batal
                          </button>
                        )}
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDeleteOne(c.id)}
                          className="btn-secondary text-[11px] py-1 px-2 text-rose-600"
                          title="Hapus riwayat"
                        >
                          <Trash2 className="w-3 h-3" />
                        </button>
                      </div>
                    </div>

                    {/* Progress bar */}
                    <div className="h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10 flex">
                      <div className="h-full bg-emerald-500 transition-all" style={{ width: `${sentPct}%` }} />
                      <div className="h-full bg-rose-500 transition-all" style={{ width: `${failPct}%` }} />
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* SUBTAB 2: LOG PESAN */}
      {subTab === 'logs' && (
        <div className="surface-card p-4 space-y-3">
          <div className="relative max-w-xs">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 opacity-60" />
            <input
              type="text"
              value={logSearch}
              onChange={(e) => setLogSearch(e.target.value)}
              placeholder="Cari nomor atau isi pesan..."
              className="input-field pl-8 text-xs"
            />
          </div>
          <div className="overflow-x-auto max-h-[480px]">
            <table className="w-full text-xs">
              <thead className="sticky top-0 bg-[var(--bg-surface-muted)]">
                <tr>
                  <th className="text-left px-3 py-2 font-semibold">Waktu</th>
                  <th className="text-left px-3 py-2 font-semibold">Tujuan</th>
                  <th className="text-left px-3 py-2 font-semibold">Pesan</th>
                  <th className="text-left px-3 py-2 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={4} className="py-8 text-center opacity-60">
                      {loadingLogs ? 'Memuat log pesan...' : 'Belum ada log pesan.'}
                    </td>
                  </tr>
                ) : (
                  logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 whitespace-nowrap text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {l.createdAt ? new Date(l.createdAt).toLocaleString('id-ID') : '—'}
                      </td>
                      <td className="px-3 py-2 font-mono text-[11px]">{l.to}</td>
                      <td className="px-3 py-2 max-w-md truncate">{l.message}</td>
                      <td className="px-3 py-2">
                        <span className="text-[11px] font-bold">{l.status}</span>
                        {l.error && <div className="text-[10px] text-rose-500">{l.error}</div>}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* MODAL: RINCIAN PENERIMA BROADCAST */}
      <ModalOverlayPortal open={Boolean(detailCampaign)} onClose={() => setDetailCampaign(null)} ariaLabel="Rincian Penerima Broadcast">
        {detailCampaign && (
          <div className="surface-card w-full max-w-2xl p-4 max-h-[90dvh] flex flex-col gap-3">
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h4 className="font-bold text-sm">{detailCampaign.name}</h4>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Terkirim {detailCampaign.sentCount} · Gagal {detailCampaign.failedCount} · Total {detailCampaign.totalRecipients}
                </div>
              </div>
              <button type="button" onClick={() => setDetailCampaign(null)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex flex-wrap gap-1.5 text-xs">
              {[
                { id: '', label: 'Semua' },
                { id: 'SENT', label: 'Terkirim' },
                { id: 'FAILED', label: 'Gagal' },
                { id: 'PENDING', label: 'Antre' },
              ].map((st) => (
                <button
                  key={st.id || 'all'}
                  type="button"
                  onClick={() => void openRecipientsModal(detailCampaign, st.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold border ${
                    recipientStatusFilter === st.id ? 'bg-[#00a884] text-white border-[#00a884]' : 'surface-muted'
                  }`}
                >
                  {st.label}
                </button>
              ))}
            </div>

            <div className="flex-1 overflow-y-auto divide-y text-xs" style={{ borderColor: 'var(--border-subtle)' }}>
              {loadingRecipients ? (
                <div className="py-8 flex items-center justify-center gap-2 opacity-70">
                  <Loader2 className="w-4 h-4 animate-spin" />
                  Memuat daftar penerima...
                </div>
              ) : recipients.length === 0 ? (
                <div className="py-8 text-center opacity-60">Tidak ada data penerima pada filter ini.</div>
              ) : (
                recipients.map((r) => (
                  <div key={r.id} className="flex items-center justify-between gap-2 py-2">
                    <div>
                      <div className="font-semibold">{r.name || r.phone}</div>
                      <div className="text-[11px] font-mono opacity-70">{r.phone}</div>
                      {r.error && <div className="text-[11px] text-rose-600">{r.error}</div>}
                    </div>
                    <span className="inline-flex items-center gap-1 text-[11px] font-bold">
                      {r.status === 'SENT' ? (
                        <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />
                      ) : r.status === 'FAILED' ? (
                        <XCircle className="w-3.5 h-3.5 text-rose-600" />
                      ) : (
                        <Clock className="w-3.5 h-3.5 text-amber-600" />
                      )}
                      {r.status}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        )}
      </ModalOverlayPortal>
    </div>
  );
};
