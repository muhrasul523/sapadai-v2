import React, { useMemo, useState } from 'react';
import { ModalOverlayPortal } from '../../components/AppModal';
import {
  Activity,
  Download,
  Eye,
  Radio,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { SortableHeader, type SortDirection } from '../../components/DataTableControls';
import {
  exportRowsToXlsx,
  getNowWitaString,
} from '../../services/superAdminService';
import type {
  BotChatLog,
  BotLogStatus,
  SuperAdminSuiteState,
} from '../../types/sapadai';

interface BotLogsDiagnosticsModuleProps {
  suite: SuperAdminSuiteState;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onToast: (msg: string) => void;
}

const STATUS_OPTIONS: Array<'Semua' | BotLogStatus> = [
  'Semua',
  'SENT',
  'TEST_OK',
  'RATE_LIMITED',
  'NOT_FOUND',
  'QUOTA_EXHAUSTED',
  'ERROR',
];

export const BotLogsDiagnosticsModule: React.FC<BotLogsDiagnosticsModuleProps> = ({
  suite,
  onUpdateSuite,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [chatTypeFilter, setChatTypeFilter] = useState<'Semua' | 'group' | 'private' | 'web_test'>('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | BotLogStatus>('Semua');
  const [selectedLog, setSelectedLog] = useState<BotChatLog | null>(null);
  type BotLogSortKey = 'waktu' | 'pengirim' | 'pertanyaan' | 'status' | 'latensi';
  const [logSort, setLogSort] = useState<{ key: BotLogSortKey; dir: SortDirection } | null>(null);

  const toggleLogSort = (key: BotLogSortKey) => {
    setLogSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isDescDefault = key === 'waktu' || key === 'latensi';
      return { key, dir: isDescDefault ? 'desc' : 'asc' };
    });
  };

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = suite.chatLogs.filter((l) => {
      if (chatTypeFilter !== 'Semua' && l.chatType !== chatTypeFilter) return false;
      if (statusFilter !== 'Semua' && l.status !== statusFilter) return false;
      if (!q) return true;
      return (
        l.senderName.toLowerCase().includes(q) ||
        l.senderId.toLowerCase().includes(q) ||
        l.groupName.toLowerCase().includes(q) ||
        l.question.toLowerCase().includes(q) ||
        l.answer.toLowerCase().includes(q)
      );
    });
    if (!logSort) return list;
    const factor = logSort.dir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      let cmp = 0;
      switch (logSort.key) {
        case 'waktu':
          cmp = String(a.timestampWita || '').localeCompare(String(b.timestampWita || ''));
          break;
        case 'pengirim':
          cmp = String(a.senderName || '').localeCompare(String(b.senderName || ''), 'id', { sensitivity: 'base' });
          break;
        case 'pertanyaan':
          cmp = String(a.question || '').localeCompare(String(b.question || ''), 'id', { sensitivity: 'base' });
          break;
        case 'status':
          cmp = String(a.status || '').localeCompare(String(b.status || ''), 'id', { sensitivity: 'base' });
          break;
        case 'latensi':
          cmp = (Number(a.responseMs) || 0) - (Number(b.responseMs) || 0);
          break;
      }
      return cmp * factor;
    });
  }, [suite.chatLogs, search, chatTypeFilter, statusFilter, logSort]);

  const handleExportLogs = () => {
    if (filteredLogs.length === 0) {
      onToast('Tidak ada data log untuk diekspor.');
      return;
    }
    exportRowsToXlsx(
      `riwayat-log-bot-sapadai-${new Date().toISOString().slice(0, 10)}.xlsx`,
      'ChatLogs',
      filteredLogs.map((l) => ({
        LogID: l.logId,
        WaktuWITA: l.timestampWita,
        Jalur: l.chatType,
        Pengirim: l.senderName,
        SenderID: l.senderId,
        Grup: l.groupName,
        Pertanyaan: l.question,
        Jawaban: l.answer,
        Sitasi: l.citations.join('; '),
        Status: l.status,
        ResponseMs: l.responseMs,
        MatchedChunks: l.matchedChunks,
        ErrorDetail: l.errorDetail || '',
      }))
    );
    onToast(`${filteredLogs.length} baris log bot diekspor ke Excel (.xlsx).`);
  };

  const handleSimulateWebhookStatusEvent = () => {
    onUpdateSuite((prev) => ({
      ...prev,
      diagnostics: {
        ...prev.diagnostics,
        lastStatusWebhook: {
          timestampWita: getNowWitaString(),
          status: 'ACK_RECEIVED',
          reason: 'Event status/receipt Wapisender dipisahkan agar tidak menimpa jejak pesan masuk',
          chatType: 'status',
          senderId: 'wapisender-system',
          groupId: '-',
          textPreview: 'message.ack: DELIVERED (quoted_id terverifikasi)',
          payloadKeys: 'event, device_key, ack, message_id, timestamp',
          sendOk: true,
        },
      },
    }));
    onToast('Simulasi event status webhook masuk ke jalur terpisah (lastStatusWebhook) tanpa menimpa pesan masuk.');
  };

  const handleClearWebTestLogs = () => {
    onUpdateSuite((prev) => ({
      ...prev,
      chatLogs: prev.chatLogs.filter((l) => l.chatType !== 'web_test'),
    }));
    onToast('Log simulasi web_test dibersihkan; log percakapan WA tetap dipertahankan.');
  };

  const statusColor = (status: BotLogStatus): string => {
    if (status === 'SENT' || status === 'TEST_OK') return 'var(--status-success)';
    if (status === 'RATE_LIMITED' || status === 'NOT_FOUND') return 'var(--status-warning)';
    return 'var(--status-danger)';
  };

  const diagCards = [
    {
      title: '1. Webhook Masuk Terakhir (lastWebhook)',
      entry: suite.diagnostics.lastWebhook,
    },
    {
      title: '2. Jejak Proses & Kirim AI (lastWebhookTrace)',
      entry: suite.diagnostics.lastWebhookTrace,
    },
    {
      title: '3. Event Status / Ack Sistem (lastStatusWebhook)',
      entry: suite.diagnostics.lastStatusWebhook,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Riwayat Log Bot &amp; Diagnostik Webhook 3 Jalur
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Audit seluruh interaksi WhatsApp &amp; Uji Web lengkap dengan pemisahan 3 jalur diagnostik webhook agar event status sistem tidak menimpa jejak pesan masuk.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleSimulateWebhookStatusEvent}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Uji Jalur Status Webhook</span>
          </button>
          <button
            type="button"
            onClick={handleExportLogs}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor Excel (.xlsx)</span>
          </button>
        </div>
      </div>

      {/* 3-Channel Webhook Diagnostics */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {diagCards.map((c) => (
          <div key={c.title} className="surface-card p-4 space-y-2 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 min-w-0">
                <Activity className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <h2 className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                  {c.title}
                </h2>
              </div>
              <span className="font-mono-code text-[10px] shrink-0" style={{ color: 'var(--text-muted)' }}>
                {c.entry.status}
              </span>
            </div>

            <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {c.entry.timestampWita} · {c.entry.chatType} · {c.entry.senderId}
            </div>

            <div
              className="rounded-lg p-2.5 text-[11px] leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--text-secondary)',
              }}
            >
              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                {c.entry.reason}
              </div>
              <div className="mt-1 truncate">{c.entry.textPreview}</div>
              <div className="mt-1 font-mono-code text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                Keys: {c.entry.payloadKeys}
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Filters & Log Table */}
      <div className="surface-card overflow-hidden">
        <div
          className="p-4 border-b flex flex-wrap items-center justify-between gap-3"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
            <div className="relative flex-1 min-w-[200px] max-w-sm">
              <Search
                className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari pengirim, pertanyaan, jawaban, grup..."
                className="w-full rounded-xl border pl-8 pr-3 py-2 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <select
              value={chatTypeFilter}
              onChange={(e) => setChatTypeFilter(e.target.value as typeof chatTypeFilter)}
              className="rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="Semua">Semua Jalur</option>
              <option value="group">Grup WA</option>
              <option value="private">Chat Pribadi</option>
              <option value="web_test">Uji Web</option>
            </select>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as typeof statusFilter)}
              className="rounded-xl border px-3 py-2 text-xs font-medium"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              {STATUS_OPTIONS.map((s) => (
                <option key={s} value={s}>
                  {s === 'Semua' ? 'Semua Status' : s}
                </option>
              ))}
            </select>
          </div>

          <button
            type="button"
            onClick={handleClearWebTestLogs}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Log Uji Web</span>
          </button>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <SortableHeader label="Waktu (WITA)" sortKey="waktu" activeKey={logSort?.key || ('' as BotLogSortKey)} direction={logSort?.dir || 'desc'} onToggle={toggleLogSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Jalur & Pengirim" sortKey="pengirim" activeKey={logSort?.key || ('' as BotLogSortKey)} direction={logSort?.dir || 'asc'} onToggle={toggleLogSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Pertanyaan" sortKey="pertanyaan" activeKey={logSort?.key || ('' as BotLogSortKey)} direction={logSort?.dir || 'asc'} onToggle={toggleLogSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Status" sortKey="status" activeKey={logSort?.key || ('' as BotLogSortKey)} direction={logSort?.dir || 'asc'} onToggle={toggleLogSort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Latensi / Chunk" sortKey="latensi" activeKey={logSort?.key || ('' as BotLogSortKey)} direction={logSort?.dir || 'desc'} onToggle={toggleLogSort} align="right" className="py-3 px-4 font-semibold" />
                <th className="py-3 px-4 font-semibold text-right">Detail</th>
              </tr>
            </thead>
            <tbody>
              {filteredLogs.map((log) => (
                <tr
                  key={log.logId}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <td className="py-3 px-4 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    <div>{log.timestampWita}</div>
                    <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {log.logId}
                    </div>
                  </td>
                  <td className="py-3 px-4">
                    <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {log.senderName}
                    </div>
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {log.chatType} · {log.groupName !== '-' ? log.groupName : log.senderId}
                    </div>
                  </td>
                  <td className="py-3 px-4 max-w-[300px]">
                    <div className="truncate font-medium" style={{ color: 'var(--text-primary)' }}>
                      {log.question}
                    </div>
                    <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {log.answer}
                    </div>
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap font-bold" style={{ color: statusColor(log.status) }}>
                    {log.status}
                  </td>
                  <td className="py-3 px-4 whitespace-nowrap text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                    {log.responseMs} ms · {log.matchedChunks} ch
                  </td>
                  <td className="py-3 px-4 text-right">
                    <button
                      type="button"
                      onClick={() => setSelectedLog(log)}
                      className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                    >
                      <Eye className="h-3 w-3" />
                      <span>Lihat</span>
                    </button>
                  </td>
                </tr>
              ))}
              {filteredLogs.length === 0 && (
                <tr>
                  <td colSpan={6} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada log percakapan yang sesuai dengan filter.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Log Detail Modal */}
      <ModalOverlayPortal open={Boolean(selectedLog)} onClose={() => setSelectedLog(null)} ariaLabel="Detail Percakapan Bot">
        {selectedLog && (
          <div className="surface-card w-full max-w-2xl max-h-[88vh] flex flex-col overflow-hidden shadow-2xl">
            <div
              className="px-5 py-4 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div>
                <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Detail Percakapan · {selectedLog.logId}
                </h3>
                <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {selectedLog.timestampWita} · {selectedLog.chatType} · {selectedLog.senderName} ({selectedLog.senderId})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="p-1.5 rounded-lg cursor-pointer"
                style={{ color: 'var(--text-muted)' }}
                aria-label="Tutup detail log"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="p-5 overflow-y-auto space-y-4 text-xs">
              <div>
                <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Pertanyaan Masuk
                </div>
                <div
                  className="rounded-xl p-3 leading-relaxed"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {selectedLog.question}
                </div>
              </div>

              <div>
                <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jawaban Bot
                </div>
                <div
                  className="rounded-xl p-3 leading-relaxed whitespace-pre-wrap"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {selectedLog.answer}
                </div>
              </div>

              {selectedLog.citations.length > 0 && (
                <div>
                  <div className="font-bold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Sumber Sitasi
                  </div>
                  <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--text-secondary)' }}>
                    {selectedLog.citations.map((c) => (
                      <li key={c}>{c}</li>
                    ))}
                  </ul>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 pt-2 border-t text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Status</div>
                  <div className="font-bold" style={{ color: statusColor(selectedLog.status) }}>
                    {selectedLog.status}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Latensi</div>
                  <div className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {selectedLog.responseMs} ms
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Chunk Cocok</div>
                  <div className="font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {selectedLog.matchedChunks}
                  </div>
                </div>
                <div>
                  <div style={{ color: 'var(--text-muted)' }}>Optimasi</div>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    {selectedLog.usedSmallTalk
                      ? 'Small-Talk 0-Token'
                      : selectedLog.usedCache
                        ? 'Answer Cache'
                        : 'Gemini RAG'}
                  </div>
                </div>
              </div>

              {selectedLog.errorDetail && (
                <div
                  className="rounded-xl p-3 text-[11px] font-mono-code"
                  style={{
                    backgroundColor: 'rgba(220,38,38,0.08)',
                    color: 'var(--status-danger)',
                  }}
                >
                  Error: {selectedLog.errorDetail}
                </div>
              )}
            </div>
          </div>
        )}
      </ModalOverlayPortal>
    </div>
  );
};
