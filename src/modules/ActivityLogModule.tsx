import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  DatabaseBackup,
  Download,
  Eye,
  FileDiff,
  FileSpreadsheet,
  History,
  KeyRound,
  Loader2,
  LogIn,
  RefreshCw,
  RotateCcw,
  ShieldCheck,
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
import type {
  ActivityLogItem,
  RollbackBatchDetail,
  RollbackBatchItem,
  UserAccount,
} from '../types/sapadai';

interface ActivityLogModuleProps {
  initialLogs: ActivityLogItem[];
  currentUser?: UserAccount;
  isLoading?: boolean;
  onLogsRefreshed?: (logs: ActivityLogItem[]) => void;
  onAfterRollback?: () => Promise<void> | void;
  onToast: (msg: string) => void;
}

type LogSortKey = 'timestamp' | 'actorName' | 'module' | 'action' | 'summary' | 'status';
type BatchSortKey = 'timestamp' | 'module' | 'operationType' | 'actorName' | 'totalCount' | 'status';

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
  currentUser,
  isLoading = false,
  onLogsRefreshed,
  onAfterRollback,
  onToast,
}) => {
  const [activeTab, setActiveTab] = useState<'rollback' | 'activity'>('rollback');

  // === Tab 1: Riwayat Impor & Pencatatan (Rollback) ===
  const [batches, setBatches] = useState<RollbackBatchItem[]>([]);
  const [batchesLoading, setBatchesLoading] = useState(false);
  const [batchSearch, setBatchSearch] = useState('');
  const [batchCategory, setBatchCategory] = useState<'ALL' | 'IMPORT' | 'PENCATATAN'>('ALL');
  const [batchModuleFilter, setBatchModuleFilter] = useState('ALL');
  const [batchStatusFilter, setBatchStatusFilter] = useState<'ALL' | 'AKTIF' | 'DIKEMBALIKAN'>('ALL');

  // Detail & Confirm Rollback Modal
  const [inspectBatch, setInspectBatch] = useState<RollbackBatchItem | null>(null);
  const [inspectMode, setInspectMode] = useState<'detail' | 'confirm'>('detail');
  const [batchDetail, setBatchDetail] = useState<RollbackBatchDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState('');
  const [rollingBack, setRollingBack] = useState(false);

  // === Tab 2: Log Aktivitas Umum ===
  const [logs, setLogs] = useState<ActivityLogItem[]>(initialLogs);
  const [refreshing, setRefreshing] = useState(false);

  // Filters Tab 2
  const [search, setSearch] = useState('');
  const [moduleFilter, setModuleFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'BERHASIL' | 'GAGAL'>('ALL');

  // Detail Diff Modal Tab 2
  const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

  const actorInfo = useMemo(
    () => ({
      actorId: currentUser?.id || 'SUPER_ADMIN',
      actorName: currentUser?.namaLengkap || 'Super Admin',
      actorRole: 'super_admin',
    }),
    [currentUser?.id, currentUser?.namaLengkap]
  );

  useEffect(() => {
    setLogs(initialLogs);
  }, [initialLogs]);

  const loadRollbackBatches = useCallback(
    async (silent = false) => {
      setBatchesLoading(true);
      try {
        const res = await apiService.listRollbackBatches(actorInfo, 150);
        if (res.ok) {
          setBatches(res.items);
          if (!silent) {
            onToast(`Memuat ${res.items.length} riwayat impor & pencatatan.`);
          }
        } else if (res.error && !silent) {
          onToast(res.error);
        }
      } finally {
        setBatchesLoading(false);
      }
    },
    [actorInfo, onToast]
  );

  const handleRefreshLogs = useCallback(
    async (silent = false) => {
      setRefreshing(true);
      try {
        const res = await apiService.fetchActivityLogs();
        setLogs(res.logs);
        onLogsRefreshed?.(res.logs);
        if (!res.ok && res.error) {
          if (!silent) onToast(res.error);
        } else if (res.source === 'gas' && !silent) {
          onToast(`Berhasil memuat ${res.logs.length} riwayat aktivitas terbaru.`);
        }
      } finally {
        setRefreshing(false);
      }
    },
    [onLogsRefreshed, onToast]
  );

  useEffect(() => {
    if (apiService.getConfig().mode === 'gas') {
      loadRollbackBatches(true);
      handleRefreshLogs(true);
    }
  }, [loadRollbackBatches, handleRefreshLogs]);

  const handleRefreshAll = async () => {
    if (activeTab === 'rollback') {
      await loadRollbackBatches(false);
    } else {
      await handleRefreshLogs(false);
    }
  };

  const openBatchModal = async (item: RollbackBatchItem, mode: 'detail' | 'confirm') => {
    setInspectBatch(item);
    setInspectMode(mode);
    setBatchDetail(null);
    setDetailError('');
    setDetailLoading(true);
    try {
      const res = await apiService.getRollbackBatchDetail(item.batchId, actorInfo);
      if (res.ok && res.detail) {
        setBatchDetail(res.detail);
      } else {
        setDetailError(res.error || 'Rincian cadangan tidak dapat dimuat.');
      }
    } finally {
      setDetailLoading(false);
    }
  };

  const handleExecuteRollback = async () => {
    if (!inspectBatch || rollingBack) return;
    setRollingBack(true);
    try {
      const res = await apiService.rollbackImportBatch(inspectBatch.batchId, actorInfo);
      if (!res.ok) {
        onToast(res.error || 'Gagal mengembalikan data ke kondisi semula.');
        return;
      }
      setBatches((prev) =>
        prev.map((b) =>
          b.batchId === inspectBatch.batchId
            ? {
                ...b,
                status: 'DIKEMBALIKAN',
                canRollback: false,
                restoredAt: res.restoredAt || '',
                restoredBy: res.restoredBy || actorInfo.actorName,
                restoreSummary: res.restoreSummary || 'Data dikembalikan ke kondisi semula',
              }
            : b
        )
      );
      setInspectBatch(null);
      onToast(
        `Berhasil! Data dikembalikan seperti semula (${res.restoreSummary || 'selesai'}). Menyegarkan tampilan...`
      );
      await onAfterRollback?.();
      await Promise.all([loadRollbackBatches(true), handleRefreshLogs(true)]);
    } finally {
      setRollingBack(false);
    }
  };

  // === Computed for Tab 1 (Rollback Batches) ===
  const batchModuleOptions = useMemo(() => {
    const set = new Set<string>();
    batches.forEach((b) => {
      if (b.module) set.add(b.module);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [batches]);

  const batchStats = useMemo(() => {
    const total = batches.length;
    const imports = batches.filter((b) => b.operationType === 'IMPORT').length;
    const activeCount = batches.filter((b) => b.status === 'AKTIF' && b.canRollback).length;
    const restoredCount = batches.filter((b) => b.status === 'DIKEMBALIKAN').length;
    return { total, imports, activeCount, restoredCount };
  }, [batches]);

  const filteredBatches = useMemo(() => {
    const q = batchSearch.trim().toLowerCase();
    return batches.filter((b) => {
      if (batchCategory !== 'ALL' && b.operationType !== batchCategory) return false;
      if (batchModuleFilter !== 'ALL' && b.module !== batchModuleFilter) return false;
      if (batchStatusFilter !== 'ALL' && b.status !== batchStatusFilter) return false;
      if (!q) return true;
      return (
        b.batchId.toLowerCase().includes(q) ||
        b.module.toLowerCase().includes(q) ||
        b.actionLabel.toLowerCase().includes(q) ||
        b.summary.toLowerCase().includes(q) ||
        b.fileName.toLowerCase().includes(q) ||
        b.actorName.toLowerCase().includes(q) ||
        b.actorId.toLowerCase().includes(q)
      );
    });
  }, [batches, batchSearch, batchCategory, batchModuleFilter, batchStatusFilter]);

  const getBatchSortValue = useCallback((item: RollbackBatchItem, key: BatchSortKey) => {
    switch (key) {
      case 'timestamp':
        return item.timestamp;
      case 'module':
        return item.module;
      case 'operationType':
        return item.operationType;
      case 'actorName':
        return item.actorName;
      case 'totalCount':
        return item.totalCount;
      case 'status':
        return item.status;
    }
  }, []);

  const batchTable = useDataTable<RollbackBatchItem, BatchSortKey>({
    items: filteredBatches,
    initialSortKey: 'timestamp',
    initialSortDir: 'desc',
    defaultPageSize: 15,
    getSortValue: getBatchSortValue,
  });

  // === Computed for Tab 2 (General Logs) ===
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
      ['EDIT', 'TAMBAH', 'HAPUS', 'IMPORT', 'ROLLBACK'].includes(l.action.toUpperCase())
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
    if (activeTab === 'rollback') {
      const out = filteredBatches.map((b) => ({
        Kode: b.batchId,
        'Waktu (WITA)': b.timestamp,
        Kategori: b.operationType === 'IMPORT' ? 'Impor Massal' : 'Pencatatan',
        Modul: b.module,
        Aksi: b.actionLabel,
        'Nama Berkas': b.fileName || '-',
        Ringkasan: b.summary,
        'Total Baris': b.totalCount,
        Baru: b.addedCount,
        Diubah: b.updatedCount,
        Dihapus: b.deletedCount,
        Pelaku: `${b.actorName} (${b.actorId})`,
        Status: b.status === 'DIKEMBALIKAN' ? 'Sudah Dikembalikan' : 'Aktif',
        'Waktu Dikembalikan': b.restoredAt || '-',
        'Dikembalikan Oleh': b.restoredBy || '-',
      }));
      const ws = XLSX.utils.json_to_sheet(out);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Riwayat Impor');
      XLSX.writeFile(wb, `Riwayat_Impor_Pencatatan_${new Date().toISOString().slice(0, 10)}.xlsx`);
      onToast(`Berhasil mengekspor ${out.length} riwayat impor & pencatatan ke Excel.`);
      return;
    }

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

  const showBatchSkeleton = (isLoading || batchesLoading) && batchTable.paginatedItems.length === 0;
  const showLogSkeleton = (isLoading || refreshing) && table.paginatedItems.length === 0;

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Riwayat Impor, Pencatatan &amp; Aktivitas
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Khusus Super Admin — Pantau setiap impor massal dan pencatatan di semua menu, serta kembalikan data ke kondisi semula bila terjadi kekeliruan.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleRefreshAll}
            disabled={refreshing || batchesLoading}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing || batchesLoading ? 'animate-spin' : ''}`} />
            <span>{refreshing || batchesLoading ? 'Memuat...' : 'Segarkan Data'}</span>
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
          >
            <Download className="h-3.5 w-3.5" />
            <span>Unduh Excel</span>
          </button>
        </div>
      </div>

      {/* Tab Switcher */}
      <div
        className="inline-flex flex-wrap items-center gap-1.5 rounded-2xl border p-1.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setActiveTab('rollback')}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer"
          style={
            activeTab === 'rollback'
              ? { backgroundColor: 'var(--accent-primary)', color: '#ffffff' }
              : { color: 'var(--text-secondary)' }
          }
        >
          <DatabaseBackup className="h-3.5 w-3.5" />
          <span>Riwayat Impor &amp; Pencatatan</span>
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums"
            style={
              activeTab === 'rollback'
                ? { backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff' }
                : { backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }
            }
          >
            {batchStats.activeCount}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('activity')}
          className="inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold transition-all cursor-pointer"
          style={
            activeTab === 'activity'
              ? { backgroundColor: 'var(--accent-primary)', color: '#ffffff' }
              : { color: 'var(--text-secondary)' }
          }
        >
          <History className="h-3.5 w-3.5" />
          <span>Log Aktivitas Umum</span>
          <span
            className="rounded-md px-1.5 py-0.5 text-[10px] font-extrabold tabular-nums"
            style={
              activeTab === 'activity'
                ? { backgroundColor: 'rgba(255,255,255,0.2)', color: '#ffffff' }
                : { backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }
            }
          >
            {stats.total}
          </span>
        </button>
      </div>

      {activeTab === 'rollback' ? (
        <div className="space-y-4">
          {/* KPI Cards Tab 1 */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Total Tercatat',
                value: batchStats.total,
                icon: DatabaseBackup,
                accent: 'var(--accent-primary)',
              },
              {
                label: 'Impor Massal',
                value: batchStats.imports,
                icon: FileSpreadsheet,
                accent: '#2563eb',
              },
              {
                label: 'Siap Dikembalikan',
                value: batchStats.activeCount,
                icon: RotateCcw,
                accent: '#d97706',
              },
              {
                label: 'Sudah Dikembalikan',
                value: batchStats.restoredCount,
                icon: ShieldCheck,
                accent: 'var(--status-success)',
              },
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

          {/* Info Box */}
          <div
            className="rounded-2xl border p-3.5 text-xs flex items-start gap-2.5"
            style={{
              backgroundColor: 'rgba(37, 99, 235, 0.06)',
              borderColor: 'rgba(37, 99, 235, 0.22)',
              color: 'var(--text-secondary)',
            }}
          >
            <ShieldCheck className="h-4 w-4 shrink-0 mt-0.5 text-blue-600 dark:text-blue-400" />
            <div>
              <strong style={{ color: 'var(--text-primary)' }}>Pemulihan Aman &amp; Tepat Sasaran:</strong>{' '}
              Setiap kali terjadi impor massal maupun pencatatan/penghapusan data di menu Rekening Berkah, Penyaluran Kafalah, Tanggungan Kafalah, Laporan Kinerja, Verifikasi, SDM, Penempatan, Profil, Akun, atau Perizinan, salinan data sebelumnya disimpan otomatis. Klik{' '}
              <strong style={{ color: 'var(--text-primary)' }}>Kembalikan Semula</strong> jika ada kekeliruan — hanya data yang terpengaruh oleh riwayat tersebut yang dipulihkan tanpa mengganggu data lain.
            </div>
          </div>

          {/* Filter Bar Tab 1 */}
          <UnifiedFilterBar
            searchValue={batchSearch}
            onSearchChange={setBatchSearch}
            searchPlaceholder="Cari nama berkas, menu, pelaku, ringkasan, atau kode..."
            fields={[
              {
                type: 'segmented',
                id: 'rb-cat',
                label: 'Jenis',
                value: batchCategory,
                defaultValue: 'ALL',
                placement: 'inline',
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'IMPORT', label: 'Impor Massal' },
                  { value: 'PENCATATAN', label: 'Pencatatan' },
                ],
                onChange: (v) => setBatchCategory(v as 'ALL' | 'IMPORT' | 'PENCATATAN'),
              },
              {
                type: 'segmented',
                id: 'rb-status',
                label: 'Status',
                value: batchStatusFilter,
                defaultValue: 'ALL',
                placement: 'inline',
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'AKTIF', label: 'Aktif' },
                  { value: 'DIKEMBALIKAN', label: 'Dikembalikan' },
                ],
                onChange: (v) => setBatchStatusFilter(v as 'ALL' | 'AKTIF' | 'DIKEMBALIKAN'),
              },
              {
                type: 'select',
                id: 'rb-module',
                label: 'Menu / Modul',
                value: batchModuleFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                options: [
                  { value: 'ALL', label: 'Semua Menu' },
                  ...batchModuleOptions.map((m) => ({ value: m, label: m })),
                ],
                onChange: setBatchModuleFilter,
              },
            ]}
            sort={{
              options: [
                { value: 'timestamp', label: 'Waktu' },
                { value: 'module', label: 'Menu' },
                { value: 'operationType', label: 'Jenis' },
                { value: 'totalCount', label: 'Jumlah Data' },
                { value: 'status', label: 'Status' },
              ],
              sortKey: batchTable.sortKey,
              sortDir: batchTable.sortDir,
              onChangeKey: (k) =>
                batchTable.setSort(k as BatchSortKey, k === 'timestamp' || k === 'totalCount' ? 'desc' : 'asc'),
              onToggleDir: () => batchTable.toggleSort(batchTable.sortKey),
            }}
            resultCount={filteredBatches.length}
            totalCount={batches.length}
            resultLabel="riwayat"
            onResetAll={() => {
              setBatchSearch('');
              setBatchCategory('ALL');
              setBatchModuleFilter('ALL');
              setBatchStatusFilter('ALL');
            }}
          />

          {/* Table Tab 1 */}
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
                      activeKey={batchTable.sortKey}
                      direction={batchTable.sortDir}
                      onToggle={batchTable.toggleSort}
                    />
                    <SortableHeader
                      label="Menu & Jenis"
                      sortKey="module"
                      activeKey={batchTable.sortKey}
                      direction={batchTable.sortDir}
                      onToggle={batchTable.toggleSort}
                    />
                    <th className="py-3 px-4 text-left font-semibold">Ringkasan &amp; Dampak Data</th>
                    <SortableHeader
                      label="Pelaku"
                      sortKey="actorName"
                      activeKey={batchTable.sortKey}
                      direction={batchTable.sortDir}
                      onToggle={batchTable.toggleSort}
                    />
                    <SortableHeader
                      label="Status"
                      sortKey="status"
                      activeKey={batchTable.sortKey}
                      direction={batchTable.sortDir}
                      onToggle={batchTable.toggleSort}
                    />
                    <th className="py-3 px-4 text-right font-semibold">Tindakan</th>
                  </tr>
                </thead>
                <tbody>
                  {showBatchSkeleton ? (
                    <TableSkeletonRows rows={6} columns={7} />
                  ) : batchTable.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-12 text-center" style={{ color: 'var(--text-muted)' }}>
                        <DatabaseBackup className="h-7 w-7 mx-auto mb-2 opacity-35" />
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          Belum ada riwayat impor atau pencatatan yang tercatat.
                        </div>
                        <div className="text-[11px] mt-1">
                          Riwayat akan terisi otomatis mulai dari setiap impor atau pencatatan data baru setelah pembaruan server diterapkan.
                        </div>
                      </td>
                    </tr>
                  ) : (
                    batchTable.paginatedItems.map((item, idx) => {
                      const isImport = item.operationType === 'IMPORT';
                      const isRestored = item.status === 'DIKEMBALIKAN';
                      return (
                        <tr
                          key={item.batchId}
                          className="border-b last:border-b-0 transition-colors"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        >
                          <td
                            className="py-3 px-3 text-center tabular-nums font-semibold"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {batchTable.startIndex + idx + 1}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div
                              className="font-mono-code text-[11px] font-semibold tabular-nums"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {item.timestamp}
                            </div>
                            <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {item.batchId}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {item.module}
                            </div>
                            <div className="mt-1 flex items-center gap-1.5">
                              <span
                                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold"
                                style={
                                  isImport
                                    ? { backgroundColor: 'rgba(37, 99, 235, 0.12)', color: '#1d4ed8' }
                                    : { backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }
                                }
                              >
                                {isImport ? 'Impor Massal' : 'Pencatatan'}
                              </span>
                            </div>
                          </td>
                          <td className="py-3 px-4 max-w-md">
                            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {item.summary || item.actionLabel}
                            </div>
                            {item.fileName && (
                              <div
                                className="mt-0.5 text-[11px] inline-flex items-center gap-1"
                                style={{ color: 'var(--text-secondary)' }}
                              >
                                <FileSpreadsheet className="h-3 w-3 shrink-0" />
                                <span className="truncate max-w-xs">{item.fileName}</span>
                              </div>
                            )}
                            <div className="mt-1 flex flex-wrap items-center gap-1.5 text-[10px] font-bold tabular-nums">
                              {item.addedCount > 0 && (
                                <span className="rounded px-1.5 py-0.5 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                                  +{item.addedCount.toLocaleString('id-ID')} baru
                                </span>
                              )}
                              {item.updatedCount > 0 && (
                                <span className="rounded px-1.5 py-0.5 bg-blue-500/12 text-blue-700 dark:text-blue-300">
                                  ~{item.updatedCount.toLocaleString('id-ID')} diubah
                                </span>
                              )}
                              {item.deletedCount > 0 && (
                                <span className="rounded px-1.5 py-0.5 bg-rose-500/12 text-rose-700 dark:text-rose-300">
                                  -{item.deletedCount.toLocaleString('id-ID')} dihapus
                                </span>
                              )}
                            </div>
                            {isRestored && item.restoreSummary && (
                              <div className="mt-1 text-[11px] text-emerald-700 dark:text-emerald-300">
                                Pemulihan: {item.restoreSummary}
                              </div>
                            )}
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {item.actorName || item.actorId}
                            </div>
                            <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {item.actorId}
                            </div>
                          </td>
                          <td className="py-3 px-4 whitespace-nowrap">
                            {isRestored ? (
                              <div>
                                <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                                  <CheckCircle2 className="h-3 w-3" />
                                  Sudah Dikembalikan
                                </span>
                                {item.restoredAt && (
                                  <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                    {item.restoredAt}
                                    {item.restoredBy ? ` · ${item.restoredBy}` : ''}
                                  </div>
                                )}
                              </div>
                            ) : (
                              <span className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold bg-amber-500/12 text-amber-700 dark:text-amber-300">
                                <RotateCcw className="h-3 w-3" />
                                Bisa Dikembalikan
                              </span>
                            )}
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center justify-end gap-1.5">
                              <button
                                type="button"
                                onClick={() => openBatchModal(item, 'detail')}
                                className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                              >
                                <Eye className="h-3 w-3" />
                                <span>Rincian</span>
                              </button>
                              {item.canRollback && !isRestored && (
                                <button
                                  type="button"
                                  onClick={() => openBatchModal(item, 'confirm')}
                                  className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-bold cursor-pointer transition-colors text-rose-700 dark:text-rose-300 hover:bg-rose-500/10"
                                  style={{
                                    borderColor: 'rgba(225, 29, 72, 0.32)',
                                    backgroundColor: 'rgba(225, 29, 72, 0.05)',
                                  }}
                                >
                                  <RotateCcw className="h-3 w-3" />
                                  <span>Kembalikan Semula</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <TablePagination
              page={batchTable.page}
              totalPages={batchTable.totalPages}
              pageSize={batchTable.pageSize}
              totalItems={batchTable.totalItems}
              startIndex={batchTable.startIndex}
              endIndex={batchTable.endIndex}
              onPageChange={batchTable.setPage}
              onPageSizeChange={batchTable.setPageSize}
              itemLabel="riwayat"
            />
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {/* KPI Cards Tab 2 */}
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

          {/* Baris Filter Terpadu Tab 2 */}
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

          {/* Table Tab 2 */}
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
                  {showLogSkeleton ? (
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
                          <td
                            className="py-3 px-3 text-center tabular-nums font-semibold"
                            style={{ color: 'var(--text-muted)' }}
                          >
                            {table.startIndex + idx + 1}
                          </td>
                          <td
                            className="py-3 px-4 font-mono-code text-[11px] whitespace-nowrap tabular-nums"
                            style={{ color: 'var(--text-secondary)' }}
                          >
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
                              <span>{hasDiff ? 'Lihat Perubahan' : 'Detail'}</span>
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
        </div>
      )}

      {/* Modal Rincian & Konfirmasi Kembalikan Data Semula */}
      <AppModal
        open={Boolean(inspectBatch)}
        onClose={() => {
          if (!rollingBack) setInspectBatch(null);
        }}
        title={
          inspectMode === 'confirm'
            ? 'Konfirmasi Kembalikan Data Seperti Semula'
            : 'Rincian Riwayat Impor & Pencatatan'
        }
        subtitle={
          inspectBatch
            ? `${inspectBatch.timestamp} · ${inspectBatch.module} (${inspectBatch.batchId})`
            : ''
        }
        maxWidthClass="max-w-2xl"
      >
        {inspectBatch && (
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
                  Menu &amp; Tindakan
                </div>
                <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {inspectBatch.module} — {inspectBatch.actionLabel}
                </div>
                {inspectBatch.fileName && (
                  <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    Berkas: <strong>{inspectBatch.fileName}</strong>
                  </div>
                )}
              </div>
              <div>
                <div className="text-[10px] uppercase font-bold" style={{ color: 'var(--text-muted)' }}>
                  Pelaku &amp; Status
                </div>
                <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {inspectBatch.actorName} ({inspectBatch.actorId})
                </div>
                <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {inspectBatch.status === 'DIKEMBALIKAN'
                    ? `Sudah dikembalikan pada ${inspectBatch.restoredAt || '-'}`
                    : 'Aktif — Siap dikembalikan bila perlu'}
                </div>
              </div>
            </div>

            <div
              className="rounded-xl border p-3"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="text-[10px] uppercase font-bold mb-1" style={{ color: 'var(--text-muted)' }}>
                Ringkasan
              </div>
              <div className="font-semibold">{inspectBatch.summary}</div>
            </div>

            {detailLoading ? (
              <div className="py-6 text-center" style={{ color: 'var(--text-secondary)' }}>
                <Loader2 className="h-5 w-5 animate-spin mx-auto mb-2" style={{ color: 'var(--accent-primary)' }} />
                Memuat rincian data cadangan...
              </div>
            ) : detailError ? (
              <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-3 text-rose-700 dark:text-rose-300">
                {detailError}
              </div>
            ) : batchDetail ? (
              <div className="space-y-3">
                {batchDetail.affectedTargets.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      Dampak Jika Dikembalikan Seperti Semula:
                    </div>
                    <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                      <table className="w-full text-[11px]">
                        <thead>
                          <tr style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>
                            <th className="py-2 px-3 text-left">Bagian Data</th>
                            <th className="py-2 px-3 text-right">Data Baru Dibatalkan</th>
                            <th className="py-2 px-3 text-right">Data Lama Dipulihkan</th>
                          </tr>
                        </thead>
                        <tbody>
                          {batchDetail.affectedTargets.map((t, i) => (
                            <tr key={i} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                              <td className="py-2 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {t.targetLabel}
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-bold text-rose-600 dark:text-rose-400">
                                {t.willDeleteCount.toLocaleString('id-ID')} baris
                              </td>
                              <td className="py-2 px-3 text-right tabular-nums font-bold text-emerald-700 dark:text-emerald-300">
                                {t.willRestoreCount.toLocaleString('id-ID')} baris
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                {batchDetail.previewSamples.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                      Contoh Data yang Tercatat ({batchDetail.previewSamples.length} dari {inspectBatch.totalCount} baris):
                    </div>
                    <div
                      className="rounded-xl border p-3 max-h-40 overflow-auto space-y-1 text-[11px]"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface-muted)',
                        color: 'var(--text-primary)',
                      }}
                    >
                      {batchDetail.previewSamples.map((sample, i) => (
                        <div key={i} className="flex items-start gap-2">
                          <span className="font-mono-code text-[10px] opacity-60">{i + 1}.</span>
                          <span>{sample}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ) : null}

            {inspectBatch.canRollback && inspectBatch.status !== 'DIKEMBALIKAN' && (
              <div
                className="rounded-xl border p-3 flex items-start gap-2 text-[11px]"
                style={{
                  borderColor: 'rgba(217, 119, 6, 0.3)',
                  backgroundColor: 'rgba(245, 158, 11, 0.08)',
                  color: 'var(--text-primary)',
                }}
              >
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600 dark:text-amber-400" />
                <div>
                  Mengembalikan data akan menghapus baris baru yang dimasukkan pada riwayat ini dan mengembalikan baris yang sempat berubah/terhapus ke nilai sebelum riwayat ini dijalankan. Data lain di luar riwayat ini tetap aman.
                </div>
              </div>
            )}

            <div
              className="flex flex-wrap items-center justify-end gap-2 pt-3 border-t"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                disabled={rollingBack}
                onClick={() => setInspectBatch(null)}
                className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Tutup
              </button>
              {inspectBatch.canRollback && inspectBatch.status !== 'DIKEMBALIKAN' && (
                <button
                  type="button"
                  disabled={rollingBack || detailLoading || Boolean(detailError)}
                  onClick={handleExecuteRollback}
                  className="inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold text-white cursor-pointer disabled:opacity-50 transition-colors bg-rose-600 hover:bg-rose-700"
                >
                  {rollingBack ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      <span>Mengembalikan Data...</span>
                    </>
                  ) : (
                    <>
                      <RotateCcw className="h-3.5 w-3.5" />
                      <span>Ya, Kembalikan Seperti Semula</span>
                    </>
                  )}
                </button>
              )}
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal Detail & Perbandingan Sebelum vs Sesudah (Tab 2) */}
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
                        <th className="py-2 px-3 text-left">Kolom</th>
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
