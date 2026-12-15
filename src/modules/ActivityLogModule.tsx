import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  ArrowRight,
  CheckCircle2,
  Download,
  Eye,
  FileDiff,
  History,
  KeyRound,
  LogIn,
  RefreshCw,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { apiService } from '../services/apiService';
import type { ActivityLogItem } from '../types/sapadai';

interface ActivityLogModuleProps {
  initialLogs: ActivityLogItem[];
  isLoading?: boolean;
  onLogsRefreshed?: (logs: ActivityLogItem[]) => void;
  onToast: (msg: string) => void;
}

type LogSortKey = 'timestamp' | 'actorName' | 'module' | 'action' | 'summary' | 'status';

function parseJsonObjectSafe(raw?: string): Record<string, string> {
  if (!raw || !raw.trim()) return {};
  try {
    const parsed = JSON.parse(raw);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      const out: Record<string, string> = {};
      for (const [k, v] of Object.entries(parsed)) {
        out[k] = v === null || v === undefined ? '' : String(v);
      }
      return out;
    }
    return { nilai: String(raw) };
  } catch {
    return { keterangan: raw };
  }
}

export const ActivityLogModule: React.FC<ActivityLogModuleProps> = ({
  initialLogs,
  isLoading = false,
  onLogsRefreshed,
  onToast,
}) => {
  const [logs, setLogs] = useState<ActivityLogItem[]>(initialLogs);
  const [refreshing, setRefreshing] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'BERHASIL' | 'GAGAL'>('ALL');

  // Detail Diff Modal
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  const handleRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      const res = await apiService.fetchActivityLogs();
      setLogs(res.logs);
      onLogsRefreshed?.(res.logs);
      if (!res.ok && res.error) {
        onToast(res.error);
      } else if (res.source === 'gas') {
        onToast(`Berhasil memuat ${res.logs.length} riwayat aktivitas terbaru.`);
      }
    } finally {
      setRefreshing(false);
    }
  }, [onLogsRefreshed, onToast]);

  useEffect(() => {
    if (apiService.getConfig().mode === 'gas') {
      handleRefresh();
    }
  }, [handleRefresh]);

  const moduleOptions = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => {
      if (l.module) set.add(l.module);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [logs]);

  const actionOptions = useMemo(() => {
    const set = new Set<string>();
    logs.forEach((l) => {
      if (l.action) set.add(l.action.toUpperCase());
    });
    return Array.from(set).sort();
  }, [logs]);

  const stats = useMemo(() => {
    const total = logs.length;
    const logins = logs.filter((l) => l.action.toUpperCase() === 'LOGIN').length;
    const mutations = logs.filter((l) =>
      ['EDIT', 'TAMBAH', 'HAPUS', 'IMPORT'].includes(l.action.toUpperCase())
    ).length;
    const accountOps = logs.filter(
      (l) =>
        ['OTP', 'INFO_AKUN'].includes(l.action.toUpperCase()) ||
        l.module.toLowerCase().includes('akun')
    ).length;
    return { total, logins, mutations, accountOps };
  }, [logs]);

  const filteredLogs = useMemo(() => {
    const q = search.trim().toLowerCase();
    return logs.filter((l) => {
      if (moduleFilter !== 'ALL' && l.module !== moduleFilter) return false;
      if (actionFilter !== 'ALL' && l.action.toUpperCase() !== actionFilter) return false;
      if (statusFilter === 'BERHASIL' && l.status.toUpperCase() !== 'BERHASIL') return false;
      if (statusFilter === 'GAGAL' && l.status.toUpperCase() === 'BERHASIL') return false;
      if (!q) return true;
      return (
        l.actorName.toLowerCase().includes(q) ||
        l.actorId.toLowerCase().includes(q) ||
        l.targetId.toLowerCase().includes(q) ||
        l.summary.toLowerCase().includes(q) ||
        l.module.toLowerCase().includes(q) ||
        (l.waInfo || '').toLowerCase().includes(q) ||
        (l.emailInfo || '').toLowerCase().includes(q)
      );
    });
  }, [logs, search, moduleFilter, actionFilter, statusFilter]);

  const getSortValue = useCallback((item: ActivityLogItem, key: LogSortKey) => {
    switch (key) {
      case 'timestamp':
        return item.timestamp;
      case 'actorName':
        return item.actorName;
      case 'module':
        return item.module;
      case 'action':
        return item.action;
      case 'summary':
        return item.summary;
      case 'status':
        return item.status;
    }
  }, []);

  const table = useDataTable<ActivityLogItem, LogSortKey>({
    items: filteredLogs,
    initialSortKey: 'timestamp',
    initialSortDir: 'desc',
    defaultPageSize: 20,
    getSortValue,
  });

  const diffRows = useMemo(() => {
    if (!selectedLog) return [];
    const beforeObj = parseJsonObjectSafe(selectedLog.beforeJson);
    const afterObj = parseJsonObjectSafe(selectedLog.afterJson);
    const keys = Array.from(new Set([...Object.keys(beforeObj), ...Object.keys(afterObj)]));
    return keys.map((k) => ({
      field: k,
      before: beforeObj[k] ?? '',
      after: afterObj[k] ?? '',
      changed: (beforeObj[k] ?? '') !== (afterObj[k] ?? ''),
    }));
  }, [selectedLog]);

  const handleExportExcel = () => {
    const out = filteredLogs.map((l) => ({
      Waktu: l.timestamp,
      'ID Pengguna': l.actorId,
      'Nama Pengguna': l.actorName,
      Peran: l.actorRole,
      Modul: l.module,
      Aksi: l.action,
      'ID Target': l.targetId,
      Ringkasan: l.summary,
      'Data Sebelum': l.beforeJson || '',
      'Data Setelahnya': l.afterJson || '',
      Status: l.status,
      WA: l.waInfo || '',
      Email: l.emailInfo || '',
    }));
    const ws = XLSX.utils.json_to_sheet(out);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Aktivitas');
    XLSX.writeFile(wb, `Riwayat_Aktivitas_SAPADAI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengekspor ${out.length} riwayat aktivitas ke Excel.`);
  };

  const showSkeleton = (isLoading || refreshing) && table.paginatedItems.length === 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Riwayat Aktivitas Pengguna
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Khusus Super Admin — Pantau seluruh aktivitas pengguna (login, ganti WA/sandi, tambah, edit, hapus) lengkap dengan perbandingan data sebelum dan setelahnya.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefresh}
            disabled={refreshing}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            <span>{refreshing ? 'Memuat...' : 'Refresh Live'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: 'Total Aktivitas', value: stats.total, icon: History, accent: 'var(--accent-primary)' },
          { label: 'Aktivitas Login', value: stats.logins, icon: LogIn, accent: 'var(--status-success)' },
          { label: 'Edit / Tambah / Hapus', value: stats.mutations, icon: FileDiff, accent: 'var(--accent-gold)' },
          { label: 'Layanan Akun & OTP', value: stats.accountOps, icon: KeyRound, accent: 'var(--accent-primary)' },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <div key={card.label} className="surface-card p-4 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  {card.label}
                </span>
                <Icon className="h-4 w-4 shrink-0" style={{ color: card.accent }} />
              </div>
              <div className="text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {card.value.toLocaleString('id-ID')}
              </div>
            </div>
          );
        })}
      </div>

      {/* Baris Filter Terpadu */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari pengguna, ID Dai, ringkasan, nomor WA..."
        enableKelompokFilter
        fields={[
          {
            type: 'segmented',
            id: 'log-status',
            label: 'Status Aktivitas',
            value: statusFilter,
            defaultValue: 'ALL',
            placement: 'inline',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'BERHASIL', label: 'Berhasil' },
              { value: 'GAGAL', label: 'Gagal' },
            ],
            onChange: (v) => setStatusFilter(v as 'ALL' | 'BERHASIL' | 'GAGAL'),
          },
          {
            type: 'select',
            id: 'log-module',
            label: 'Modul',
            value: moduleFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua Modul' },
              ...moduleOptions.map((m) => ({ value: m, label: m })),
            ],
            onChange: setModuleFilter,
          },
          {
            type: 'select',
            id: 'log-action',
            label: 'Jenis Aksi',
            value: actionFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua Aksi' },
              ...actionOptions.map((a) => ({ value: a, label: a })),
            ],
            onChange: setActionFilter,
          },
        ]}
        sort={{
          options: [
            { value: 'timestamp', label: 'Waktu' },
            { value: 'actorName', label: 'Pengguna' },
            { value: 'module', label: 'Modul' },
            { value: 'action', label: 'Aksi' },
            { value: 'status', label: 'Status' },
          ],
          sortKey: table.sortKey,
          sortDir: table.sortDir,
          onChangeKey: (k) => table.setSort(k as LogSortKey, k === 'timestamp' ? 'desc' : 'asc'),
          onToggleDir: () => table.toggleSort(table.sortKey),
        }}
        resultCount={filteredLogs.length}
        totalCount={logs.length}
        resultLabel="aktivitas"
        onResetAll={() => {
          setSearch('');
          setModuleFilter('ALL');
          setActionFilter('ALL');
          setStatusFilter('ALL');
        }}
        resetKelompokOnReset
      />

      {/* Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr
                className="border-b"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-secondary)',
                }}
              >
                <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                <SortableHeader
                  label="Waktu (WITA)"
                  sortKey="timestamp"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Pengguna"
                  sortKey="actorName"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Modul"
                  sortKey="module"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Aksi"
                  sortKey="action"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Ringkasan Perubahan"
                  sortKey="summary"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Status"
                  sortKey="status"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <th className="py-3 px-4 text-right font-semibold">Detail</th>
              </tr>
            </thead>
            <tbody>
              {showSkeleton ? (
                <TableSkeletonRows rows={8} columns={8} />
              ) : table.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                    <Activity className="h-6 w-6 mx-auto mb-2 opacity-40" />
                    Belum ada riwayat aktivitas yang cocok dengan filter.
                  </td>
                </tr>
              ) : (
                table.paginatedItems.map((log, idx) => {
                  const isSuccess = log.status.toUpperCase() === 'BERHASIL';
                  const hasDiff = Boolean(
                    (log.beforeJson && log.beforeJson !== '{}') ||
                      (log.afterJson && log.afterJson !== '{}')
                  );
                  return (
                    <tr
                      key={log.id}
                      className="border-b last:border-b-0 transition-colors"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {table.startIndex + idx + 1}
                      </td>
                      <td className="py-3 px-4 font-mono-code text-[11px] whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {log.timestamp}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {log.actorName || log.actorId}
                        </div>
                        <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {log.actorId} · {log.actorRole}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                        {log.module}
                      </td>
                      <td className="py-3 px-4 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                        {log.action}
                      </td>
                      <td className="py-3 px-4 max-w-md">
                        <div className="line-clamp-2" style={{ color: 'var(--text-primary)' }}>
                          {log.summary}
                        </div>
                        {log.targetId && log.targetId !== log.actorId && (
                          <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            Target: {log.targetId}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1 font-bold text-[11px]"
                          style={{
                            color: isSuccess ? 'var(--status-success)' : 'var(--status-danger)',
                          }}
                        >
                          {isSuccess ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <XCircle className="h-3.5 w-3.5" />
                          )}
                          {log.status}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => setSelectedLog(log)}
                          className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          {hasDiff ? <FileDiff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                          <span>{hasDiff ? 'Lihat Diff' : 'Detail'}</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        <TablePagination
          page={table.page}
          totalPages={table.totalPages}
          pageSize={table.pageSize}
          totalItems={table.totalItems}
          startIndex={table.startIndex}
          endIndex={table.endIndex}
          onPageChange={table.setPage}
          onPageSizeChange={table.setPageSize}
          itemLabel="aktivitas"
        />
      </div>

      {/* Modal Detail & Diff Sebelum vs Sesudah */}
      <AppModal
        open={Boolean(selectedLog)}
        onClose={() => setSelectedLog(null)}
        title="Detail Riwayat Aktivitas"
        subtitle={selectedLog ? `${selectedLog.timestamp} · ${selectedLog.module} (${selectedLog.action})` : ''}
        maxWidthClass="max-w-2xl"
      >
        {selectedLog && (
          <div className="space-y-4 text-xs">
            <div
              className="rounded-xl border p-3.5 grid grid-cols-1 sm:grid-cols-2 gap-3"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <div>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--text-muted)' }}>
                  Pelaku Aktivitas
                </div>
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  {selectedLog.actorName}
                </div>
                <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  {selectedLog.actorId} · {selectedLog.actorRole}
                </div>
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--text-muted)' }}>
                  Target &amp; Status
                </div>
                <div className="font-mono-code font-bold" style={{ color: 'var(--text-primary)' }}>
                  {selectedLog.targetId || '-'}
                </div>
                <div
                  className="font-bold text-[11px]"
                  style={{
                    color:
                      selectedLog.status.toUpperCase() === 'BERHASIL'
                        ? 'var(--status-success)'
                        : 'var(--status-danger)',
                  }}
                >
                  {selectedLog.status}
                  {selectedLog.waInfo ? ` · WA: ${selectedLog.waInfo}` : ''}
                </div>
              </div>
            </div>

            <div>
              <div className="text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Ringkasan Aktivitas
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {selectedLog.summary}
              </div>
            </div>

            {diffRows.length > 0 && (
              <div className="space-y-2">
                <div className="text-[11px] font-bold flex items-center gap-1.5" style={{ color: 'var(--text-secondary)' }}>
                  <FileDiff className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                  <span>Perbandingan Data (Sebelum vs Setelahnya)</span>
                </div>
                <div className="max-h-72 overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                  <table className="w-full text-[11px]">
                    <thead>
                      <tr style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>
                        <th className="py-2 px-3 text-left">Kolom / Field</th>
                        <th className="py-2 px-3 text-left">Sebelum</th>
                        <th className="py-2 px-2 text-center w-6"></th>
                        <th className="py-2 px-3 text-left">Setelahnya</th>
                      </tr>
                    </thead>
                    <tbody>
                      {diffRows.map((d) => (
                        <tr
                          key={d.field}
                          className="border-t align-top"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td className="py-2 px-3 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                            {d.field}
                          </td>
                          <td
                            className="py-2 px-3 break-words"
                            style={{
                              color: d.changed ? 'var(--status-danger)' : 'var(--text-muted)',
                            }}
                          >
                            {d.before || <span className="italic opacity-60">(kosong)</span>}
                          </td>
                          <td className="py-2 px-1 text-center" style={{ color: 'var(--text-muted)' }}>
                            <ArrowRight className="h-3 w-3 inline" />
                          </td>
                          <td
                            className="py-2 px-3 font-semibold break-words"
                            style={{
                              color: d.changed ? 'var(--status-success)' : 'var(--text-primary)',
                            }}
                          >
                            {d.after || <span className="italic opacity-60">(kosong)</span>}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            <div className="flex justify-end pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setSelectedLog(null)}
                className="btn-primary rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                Tutup
              </button>
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
