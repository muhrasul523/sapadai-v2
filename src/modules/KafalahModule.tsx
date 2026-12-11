import React, { useMemo, useState } from 'react';
import { Download, Edit3, Plus, Search } from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type { KafalahRecord, UserAccount, UserRole } from '../types/sapadai';
import {
  exportToCSV,
  formatDateId,
  formatPeriodLabel,
  formatRupiah,
  getPredikatKinerja,
} from '../utils/formatters';
import { StatusText } from './DashboardModule';

interface KafalahModuleProps {
  role: Exclude<UserRole, 'public'>;
  scopedUsers: UserAccount[];
  records: KafalahRecord[];
  isLoading?: boolean;
  onSaveRecord: (record: KafalahRecord) => Promise<void>;
  onToast: (msg: string) => void;
}

type KafalahSortKey =
  | 'namaPenerima'
  | 'nilaiKinerja'
  | 'kafalahPokok'
  | 'tunjanganWilayah'
  | 'tunjanganKinerja'
  | 'potongan'
  | 'totalDiterima'
  | 'statusPenyaluran';

export const KafalahModule: React.FC<KafalahModuleProps> = ({
  role,
  scopedUsers,
  records,
  isLoading = false,
  onSaveRecord,
  onToast,
}) => {
  const canManage = role === 'super_admin';
  const [periodFilter, setPeriodFilter] = useState('Semua');
  const [statusFilter, setStatusFilter] = useState<'Semua' | KafalahRecord['statusPenyaluran']>('Semua');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [search, setSearch] = useState('');
  const [editing, setEditing] = useState<KafalahRecord | null>(null);
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');

  const periods = useMemo(
    () => ['Semua', ...Array.from(new Set(records.map((r) => r.periodeBulan))).sort((a, b) => b.localeCompare(a))],
    [records]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return records.filter((r) => {
      if (periodFilter !== 'Semua' && r.periodeBulan !== periodFilter) return false;
      if (statusFilter !== 'Semua' && r.statusPenyaluran !== statusFilter) return false;
      if (genderFilter !== 'ALL' && r.gender !== genderFilter) return false;
      if (
        q &&
        !r.namaPenerima.toLowerCase().includes(q) &&
        !r.userId.toLowerCase().includes(q) &&
        !r.wilayahPenempatan.toLowerCase().includes(q) &&
        !r.predikatKinerja.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [records, periodFilter, statusFilter, genderFilter, search]);

  const kafalahTable = useDataTable<KafalahRecord, KafalahSortKey>({
    items: filtered,
    initialSortKey: 'namaPenerima',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (r, key) => {
      switch (key) {
        case 'namaPenerima':
          return `${r.periodeBulan} ${r.namaPenerima}`;
        case 'nilaiKinerja':
          return r.nilaiKinerja;
        case 'kafalahPokok':
          return r.kafalahPokok;
        case 'tunjanganWilayah':
          return r.tunjanganWilayah;
        case 'tunjanganKinerja':
          return r.tunjanganKinerja;
        case 'potongan':
          return r.potongan;
        case 'totalDiterima':
          return r.totalDiterima;
        case 'statusPenyaluran':
          return r.statusPenyaluran;
      }
    },
  });

  const summary = useMemo(() => {
    const totalNominal = filtered.reduce((acc, r) => acc + r.totalDiterima, 0);
    const avgScore =
      filtered.length > 0
        ? Math.round(filtered.reduce((acc, r) => acc + r.nilaiKinerja, 0) / filtered.length)
        : 0;
    const tersalurkan = filtered.filter((r) => r.statusPenyaluran === 'Tersalurkan').length;
    return { totalNominal, avgScore, tersalurkan };
  }, [filtered]);

  const daiCandidates = scopedUsers.filter((u) => u.role === 'dai' || u.role === 'daiyah');

  const openNewForm = () => {
    const firstUser = daiCandidates[0];
    setEditing({
      id: `KAF-202612-${Date.now().toString().slice(-3)}`,
      userId: firstUser?.id || '',
      namaPenerima: firstUser?.namaLengkap || '',
      gender: firstUser?.gender || 'L',
      wilayahPenempatan: firstUser
        ? `${firstUser.kabupatenPenempatan}, ${firstUser.provinsiPenempatan}`
        : '',
      periodeBulan: '2026-12',
      nilaiKinerja: 90,
      predikatKinerja: 'Sangat Baik',
      kafalahPokok: 2500000,
      tunjanganWilayah: 500000,
      tunjanganKinerja: 450000,
      potongan: 0,
      totalDiterima: 3450000,
      statusPenyaluran: 'Diproses',
      catatan: '',
    });
  };

  const handleExport = () => {
    exportToCSV(
      `rekap-kinerja-kafalah-${periodFilter}.csv`,
      [
        'ID',
        'ID Dai/Daiyah',
        'Nama',
        'Periode',
        'Nilai Kinerja',
        'Predikat',
        'Kafalah Pokok',
        'Tunjangan Wilayah',
        'Tunjangan Kinerja',
        'Potongan',
        'Total Diterima',
        'Status',
      ],
      filtered.map((r) => [
        r.id,
        r.userId,
        r.namaPenerima,
        r.periodeBulan,
        r.nilaiKinerja,
        r.predikatKinerja,
        r.kafalahPokok,
        r.tunjanganWilayah,
        r.tunjanganKinerja,
        r.potongan,
        r.totalDiterima,
        r.statusPenyaluran,
      ])
    );
    onToast('Rekap Kinerja & Kafalah berhasil diunduh (CSV).');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setSaveState('saving');
    try {
      const total =
        Number(editing.kafalahPokok || 0) +
        Number(editing.tunjanganWilayah || 0) +
        Number(editing.tunjanganKinerja || 0) -
        Number(editing.potongan || 0);
      await onSaveRecord({
        ...editing,
        predikatKinerja: getPredikatKinerja(Number(editing.nilaiKinerja || 0)),
        totalDiterima: Math.max(0, total),
      });
      setSaveState('saved');
      window.setTimeout(() => {
        setSaveState('idle');
        setEditing(null);
      }, 450);
      onToast('Data nilai kinerja & kafalah berhasil disimpan.');
    } catch {
      setSaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Kinerja & Kafalah
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Rekapitulasi nilai kinerja bulanan dan rincian penyaluran kafalah secara transparan.
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={handleExport}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor CSV</span>
          </button>
          {canManage && daiCandidates.length > 0 && (
            <button
              type="button"
              onClick={openNewForm}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Input Kafalah</span>
            </button>
          )}
        </div>
      </div>

      {/* Summary Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div className="surface-card p-5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Total Kafalah ({periodFilter === 'Semua' ? 'Semua Periode' : formatPeriodLabel(periodFilter)})
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {formatRupiah(summary.totalNominal)}
          </p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Rata-Rata Nilai Kinerja
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {summary.avgScore} <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>/ 100</span>
          </p>
        </div>
        <div className="surface-card p-5">
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            Status Tersalurkan
          </p>
          <p className="mt-2 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {summary.tersalurkan} / {filtered.length}
          </p>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama penerima, ID Dai, atau wilayah..."
              className="input-field w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {role === 'super_admin' && (
              <div
                className="inline-flex items-center gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                {(
                  [
                    ['ALL', 'Semua'],
                    ['L', 'Dai (L)'],
                    ['P', 'Daiyah (P)'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setGenderFilter(val)}
                    className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    style={{
                      backgroundColor: genderFilter === val ? 'var(--accent-primary)' : 'transparent',
                      color: genderFilter === val ? '#ffffff' : 'var(--text-secondary)',
                    }}
                  >
                    {label}
                  </button>
                ))}
              </div>
            )}

            <div
              className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              {(['Semua', 'Tersalurkan', 'Diproses', 'Ditunda'] as const).map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => setStatusFilter(st)}
                  className="rounded-lg px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  style={{
                    backgroundColor: statusFilter === st ? 'var(--accent-primary)' : 'transparent',
                    color: statusFilter === st ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  {st}
                </button>
              ))}
            </div>
          </div>
        </div>

        {periods.length > 1 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {periods.length <= 5 ? (
              periods.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPeriodFilter(p)}
                  className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                  style={{
                    borderColor: periodFilter === p ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor: periodFilter === p ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    color: periodFilter === p ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {p === 'Semua' ? 'Semua Periode' : formatPeriodLabel(p)}
                </button>
              ))
            ) : (
              <select
                value={periodFilter}
                onChange={(e) => setPeriodFilter(e.target.value)}
                className="input-field px-3 py-1.5 text-xs"
              >
                {periods.map((p) => (
                  <option key={p} value={p}>
                    {p === 'Semua' ? 'Semua Periode' : formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
            )}
          </div>
        )}
      </div>

      {/* Kafalah Table */}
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
                <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                <SortableHeader
                  label="Penerima & Periode"
                  sortKey="namaPenerima"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  className="px-5"
                />
                <SortableHeader
                  label="Kinerja"
                  sortKey="nilaiKinerja"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                  className="px-3"
                />
                <SortableHeader
                  label="Pokok"
                  sortKey="kafalahPokok"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                  className="px-3"
                />
                <SortableHeader
                  label="Tunj. Wilayah"
                  sortKey="tunjanganWilayah"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                  className="px-3"
                />
                <SortableHeader
                  label="Tunj. Kinerja"
                  sortKey="tunjanganKinerja"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                  className="px-3"
                />
                <SortableHeader
                  label="Potongan"
                  sortKey="potongan"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                  className="px-3"
                />
                <SortableHeader
                  label="Total Diterima"
                  sortKey="totalDiterima"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                  align="right"
                />
                <SortableHeader
                  label="Penyaluran"
                  sortKey="statusPenyaluran"
                  activeKey={kafalahTable.sortKey}
                  direction={kafalahTable.sortDir}
                  onToggle={kafalahTable.toggleSort}
                />
                {canManage && <th className="py-3 px-4 font-semibold text-right">Edit</th>}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && kafalahTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={canManage ? 10 : 9} />
              ) : (
                <>
                  {kafalahTable.paginatedItems.map((r, idx) => (
                    <tr key={r.id}>
                      <td className="py-3.5 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {kafalahTable.startIndex + idx + 1}
                      </td>
                      <td className="py-3.5 px-5">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {r.namaPenerima}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono-code">{r.userId}</span> · {formatPeriodLabel(r.periodeBulan)}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {r.nilaiKinerja}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {r.predikatKinerja}
                        </div>
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatRupiah(r.kafalahPokok)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatRupiah(r.tunjanganWilayah)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatRupiah(r.tunjanganKinerja)}
                      </td>
                      <td className="py-3.5 px-3 text-right tabular-nums text-red-600 dark:text-red-400">
                        {r.potongan > 0 ? `-${formatRupiah(r.potongan)}` : '-'}
                      </td>
                      <td className="py-3.5 px-4 text-right tabular-nums font-extrabold" style={{ color: 'var(--accent-primary)' }}>
                        {formatRupiah(r.totalDiterima)}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusText status={r.statusPenyaluran} />
                        {r.tanggalTransfer && (
                          <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                            {formatDateId(r.tanggalTransfer)}
                          </div>
                        )}
                      </td>
                      {canManage && (
                        <td className="py-3.5 px-4 text-right">
                          <button
                            type="button"
                            onClick={() => setEditing(r)}
                            className="p-1.5 rounded-lg border cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                            title="Edit Kafalah"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {kafalahTable.totalItems === 0 && (
                    <tr>
                      <td colSpan={canManage ? 9 : 8} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Belum ada catatan kafalah untuk filter ini.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={kafalahTable.page}
          totalPages={kafalahTable.totalPages}
          pageSize={kafalahTable.pageSize}
          totalItems={kafalahTable.totalItems}
          startIndex={kafalahTable.startIndex}
          endIndex={kafalahTable.endIndex}
          onPageChange={kafalahTable.setPage}
          onPageSizeChange={kafalahTable.setPageSize}
          itemLabel="kafalah"
        />
      </div>

      {/* Add / Edit Kafalah Modal */}
      <AppModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        maxWidthClass="max-w-xl"
        title="Kelola Nilai Kinerja & Kafalah"
        onSubmit={handleSave}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setEditing(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={saveState}
              label="Simpan Data"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editing && (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Pilih Dai / Daiyah
                </label>
                <select
                  value={editing.userId}
                  onChange={(e) => {
                    const u = daiCandidates.find((x) => x.id === e.target.value);
                    if (u) {
                      setEditing({
                        ...editing,
                        userId: u.id,
                        namaPenerima: u.namaLengkap,
                        gender: u.gender,
                        wilayahPenempatan: `${u.kabupatenPenempatan}, ${u.provinsiPenempatan}`,
                      });
                    }
                  }}
                  className="input-field w-full px-3 py-2"
                >
                  {daiCandidates.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.id} — {u.namaLengkap}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Periode Bulan
                </label>
                <input
                  type="month"
                  value={editing.periodeBulan}
                  onChange={(e) => setEditing({ ...editing, periodeBulan: e.target.value })}
                  className="input-field w-full px-3 py-2"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nilai Kinerja (0–100)
                </label>
                <input
                  type="number"
                  min={0}
                  max={100}
                  value={editing.nilaiKinerja}
                  onChange={(e) => setEditing({ ...editing, nilaiKinerja: Number(e.target.value) })}
                  className="input-field w-full px-3 py-2 tabular-nums"
                  required
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Kafalah Pokok (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={editing.kafalahPokok}
                  onChange={(e) => setEditing({ ...editing, kafalahPokok: Number(e.target.value) })}
                  className="input-field w-full px-3 py-2 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Tunjangan Wilayah / 3T (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={editing.tunjanganWilayah}
                  onChange={(e) => setEditing({ ...editing, tunjanganWilayah: Number(e.target.value) })}
                  className="input-field w-full px-3 py-2 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Tunjangan Kinerja (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={50000}
                  value={editing.tunjanganKinerja}
                  onChange={(e) => setEditing({ ...editing, tunjanganKinerja: Number(e.target.value) })}
                  className="input-field w-full px-3 py-2 tabular-nums"
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Potongan / Penyesuaian (Rp)
                </label>
                <input
                  type="number"
                  min={0}
                  step={25000}
                  value={editing.potongan}
                  onChange={(e) => setEditing({ ...editing, potongan: Number(e.target.value) })}
                  className="input-field w-full px-3 py-2 tabular-nums"
                />
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Status Penyaluran
                </label>
                <div
                  className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(['Tersalurkan', 'Diproses', 'Ditunda'] as KafalahRecord['statusPenyaluran'][]).map((st) => {
                    const active = editing.statusPenyaluran === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setEditing({ ...editing, statusPenyaluran: st })}
                        className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-all"
                        style={{
                          backgroundColor: active ? 'var(--accent-primary)' : 'transparent',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="sm:col-span-2">
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Tanggal Transfer (Opsional)
                </label>
                <input
                  type="date"
                  value={editing.tanggalTransfer || ''}
                  onChange={(e) => setEditing({ ...editing, tanggalTransfer: e.target.value })}
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>

            <div className="surface-muted p-3.5 flex items-center justify-between text-xs">
              <span style={{ color: 'var(--text-secondary)' }}>Estimasi Total Diterima</span>
              <span className="text-base font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                {formatRupiah(
                  Math.max(
                    0,
                    Number(editing.kafalahPokok || 0) +
                      Number(editing.tunjanganWilayah || 0) +
                      Number(editing.tunjanganKinerja || 0) -
                      Number(editing.potongan || 0)
                  )
                )}
              </span>
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};
