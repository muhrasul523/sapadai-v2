import React, { useMemo, useState } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Eye,
  Search,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import {
  REPORT_FORM_SCHEMA,
  type MonthlyReport,
  type ReportStatus,
  type UserAccount,
  type UserRole,
} from '../types/sapadai';
import { formatDateId, formatPeriodLabel, sanitizeWholeNumberText } from '../utils/formatters';
import { StatusText } from './DashboardModule';

/* ============================================================================
   1. FORM LAPORAN KINERJA BULANAN (Modular Schema-Driven)
   ============================================================================ */
interface ReportSubmitProps {
  currentUser: UserAccount;
  onSubmitReport: (report: MonthlyReport) => Promise<void>;
  onNavigateStatus: () => void;
  onToast: (msg: string) => void;
}

export const ReportSubmitView: React.FC<ReportSubmitProps> = ({
  currentUser,
  onSubmitReport,
  onNavigateStatus,
  onToast,
}) => {
  const [periodeBulan, setPeriodeBulan] = useState('2026-12');
  const [values, setValues] = useState<Record<string, string | number>>({
    jumlahHalaqah: 5,
    jumlahBinaanAktif: 45,
    jumlahKajianUmum: 8,
    jumlahKhutbahAtauTaklim: 6,
    programSosial: '',
    ringkasanCapaian: '',
    kendalaLapangan: '',
    usulanProgram: '',
    lampiranDriveUrl: '',
  });
  const [submitted, setSubmitted] = useState(false);
  const [submitState, setSubmitState] = useState<SaveVisualState>('idle');

  const sections = useMemo(() => {
    const names = Array.from(new Set(REPORT_FORM_SCHEMA.map((f) => f.section)));
    return names.map((name) => ({
      name,
      fields: REPORT_FORM_SCHEMA.filter((f) => f.section === name),
    }));
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitState('saving');
    try {
      const id = `LAP-${periodeBulan.replace('-', '')}-${Date.now().toString().slice(-3)}`;
      const newReport: MonthlyReport = {
        id,
        userId: currentUser.id,
        namaPengirim: currentUser.namaLengkap,
        gender: currentUser.gender,
        wilayahPenempatan: `${currentUser.kabupatenPenempatan}, ${currentUser.provinsiPenempatan}`,
        periodeBulan,
        tanggalKirim: new Date().toISOString().slice(0, 10),
        status: 'Menunggu Verifikasi',
        nilaiKinerja: null,
        catatanVerifikator: '',
        jumlahHalaqah: Number(values.jumlahHalaqah || 0),
        jumlahBinaanAktif: Number(values.jumlahBinaanAktif || 0),
        jumlahKajianUmum: Number(values.jumlahKajianUmum || 0),
        jumlahKhutbahAtauTaklim: Number(values.jumlahKhutbahAtauTaklim || 0),
        programSosial: String(values.programSosial || ''),
        ringkasanCapaian: String(values.ringkasanCapaian || ''),
        kendalaLapangan: String(values.kendalaLapangan || ''),
        usulanProgram: String(values.usulanProgram || ''),
        lampiranDriveUrl: String(values.lampiranDriveUrl || ''),
      };
      await onSubmitReport(newReport);
      setSubmitState('saved');
      window.setTimeout(() => {
        setSubmitState('idle');
        setSubmitted(true);
      }, 450);
      onToast(`Laporan kinerja periode ${formatPeriodLabel(periodeBulan)} berhasil dikirim.`);
    } catch {
      setSubmitState('idle');
    }
  };

  if (submitted) {
    return (
      <div className="surface-card p-8 max-w-xl mx-auto text-center space-y-4">
        <div
          className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <CheckCircle2 className="h-6 w-6" />
        </div>
        <h2 className="text-lg font-bold" style={{ color: 'var(--text-primary)' }}>
          Laporan Kinerja Bulanan Terkirim
        </h2>
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Laporan periode <strong>{formatPeriodLabel(periodeBulan)}</strong> telah masuk ke antrean
          verifikasi {currentUser.gender === 'P' ? 'Admin Muslimah' : 'Admin Lajnah Dai Pusat'}.
        </p>
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            onClick={onNavigateStatus}
            className="btn-primary rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
          >
            Cek Status Laporan
          </button>
          <button
            type="button"
            onClick={() => setSubmitted(false)}
            className="rounded-xl border px-4 py-2.5 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            Kirim Periode Lain
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Kirim Laporan Kinerja Bulanan
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Struktur formulir modular — rincian pertanyaan dan indikator capaian dapat diperluas bertahap sesuai standar Lajnah Dai.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-5">
        <div className="surface-card p-6 grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Periode Laporan (Bulan & Tahun)
            </label>
            <input
              type="month"
              value={periodeBulan}
              onChange={(e) => setPeriodeBulan(e.target.value)}
              required
              className="input-field w-full px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              ID & Nama Pengirim
            </label>
            <div className="surface-muted px-3.5 py-2.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currentUser.id} · {currentUser.namaLengkap}
            </div>
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-muted)' }}>
              Wilayah Penempatan Aktif
            </label>
            <div className="surface-muted px-3.5 py-2.5 text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              {currentUser.kabupatenPenempatan}, {currentUser.provinsiPenempatan}
            </div>
          </div>
        </div>

        {sections.map((section) => (
          <div key={section.name} className="surface-card p-6">
            <h2 className="text-sm font-bold mb-4" style={{ color: 'var(--text-primary)' }}>
              {section.name}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {section.fields.map((field) => (
                <div
                  key={field.key}
                  className={field.type === 'textarea' || field.type === 'url' ? 'md:col-span-2' : ''}
                >
                  <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    {field.label}
                    {field.required && <span className="text-red-500 ml-0.5">*</span>}
                  </label>
                  {field.type === 'textarea' ? (
                    <textarea
                      rows={3}
                      value={String(values[field.key] ?? '')}
                      onChange={(e) =>
                        setValues((prev) => ({ ...prev, [field.key]: e.target.value }))
                      }
                      placeholder={field.placeholder}
                      required={field.required}
                      className="input-field w-full px-3.5 py-2.5 text-sm"
                    />
                  ) : (
                    <input
                      type={field.type}
                      min={field.type === 'number' ? 0 : undefined}
                      value={values[field.key] ?? ''}
                      onChange={(e) =>
                        setValues((prev) => ({
                          ...prev,
                          [field.key]:
                            field.type === 'number' ? Number(e.target.value) : e.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      required={field.required}
                      className="input-field w-full px-3.5 py-2.5 text-sm"
                    />
                  )}
                  {field.helperText && (
                    <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {field.helperText}
                    </p>
                  )}
                </div>
              ))}
            </div>
          </div>
        ))}

        <div className="flex justify-end">
          <SaveButton
            type="submit"
            state={submitState}
            label="Kirim Laporan Kinerja"
            savingLabel="Mengirim Laporan..."
            savedLabel="Laporan Terkirim!"
            className="px-6 py-3"
          />
        </div>
      </form>
    </div>
  );
};

/* ============================================================================
   2. STATUS & VERIFIKASI LAPORAN KINERJA
   ============================================================================ */
interface ReportStatusProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  reports: MonthlyReport[];
  isLoading?: boolean;
  onVerifyReport: (updated: MonthlyReport) => Promise<void>;
  onToast: (msg: string) => void;
}

type ReportSortKey = 'namaPengirim' | 'jumlahBinaanAktif' | 'status' | 'nilaiKinerja';

const STATUS_FILTERS: ('Semua' | ReportStatus)[] = [
  'Semua',
  'Menunggu Verifikasi',
  'Diverifikasi',
  'Revisi',
  'Ditolak',
];

export const ReportStatusView: React.FC<ReportStatusProps> = ({
  role,
  currentUser,
  reports,
  isLoading = false,
  onVerifyReport,
  onToast,
}) => {
  const canVerify = role === 'super_admin';
  const [statusFilter, setStatusFilter] = useState<'Semua' | ReportStatus>('Semua');
  const [periodeFilter, setPeriodeFilter] = useState<string>('Semua');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [search, setSearch] = useState('');
  const [selected, setSelected] = useState<MonthlyReport | null>(null);

  const [reviewStatus, setReviewStatus] = useState<ReportStatus>('Diverifikasi');
  const [reviewScore, setReviewScore] = useState<string>('90');
  const [reviewNotes, setReviewNotes] = useState('');
  const [verifySaveState, setVerifySaveState] = useState<SaveVisualState>('idle');

  const availablePeriods = useMemo(() => {
    const unique = Array.from(new Set(reports.map((r) => r.periodeBulan).filter(Boolean))).sort((a, b) =>
      b.localeCompare(a)
    );
    return ['Semua', ...unique];
  }, [reports]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return reports.filter((r) => {
      if (statusFilter !== 'Semua' && r.status !== statusFilter) return false;
      if (periodeFilter !== 'Semua' && r.periodeBulan !== periodeFilter) return false;
      if (genderFilter !== 'ALL' && r.gender !== genderFilter) return false;
      if (
        q &&
        !r.namaPengirim.toLowerCase().includes(q) &&
        !r.userId.toLowerCase().includes(q) &&
        !r.wilayahPenempatan.toLowerCase().includes(q) &&
        !r.periodeBulan.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [reports, statusFilter, periodeFilter, genderFilter, search]);

  const reportTable = useDataTable<MonthlyReport, ReportSortKey>({
    items: filtered,
    initialSortKey: 'namaPengirim',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (r, key) => {
      switch (key) {
        case 'namaPengirim':
          return `${r.periodeBulan} ${r.namaPengirim}`;
        case 'jumlahBinaanAktif':
          return r.jumlahBinaanAktif;
        case 'status':
          return r.status;
        case 'nilaiKinerja':
          return r.nilaiKinerja ?? -1;
      }
    },
  });

  const openDetail = (r: MonthlyReport) => {
    setSelected(r);
    setReviewStatus(r.status === 'Menunggu Verifikasi' ? 'Diverifikasi' : r.status);
    setReviewScore(r.nilaiKinerja !== null ? String(r.nilaiKinerja) : '88');
    setReviewNotes(r.catatanVerifikator || '');
  };

  const handleSaveVerification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setVerifySaveState('saving');
    try {
      const numericScore =
        reviewStatus === 'Ditolak' ? 0 : Math.min(100, Math.max(0, Number(reviewScore || 0)));

      await onVerifyReport({
        ...selected,
        status: reviewStatus,
        nilaiKinerja: numericScore,
        catatanVerifikator: reviewNotes.trim(),
        verifikatorNama: currentUser.namaLengkap,
      });
      setVerifySaveState('saved');
      window.setTimeout(() => {
        setVerifySaveState('idle');
        setSelected(null);
      }, 450);
      onToast(`Laporan ${selected.id} diperbarui menjadi "${reviewStatus}" (Nilai: ${numericScore}).`);
    } catch {
      setVerifySaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Status Laporan Kinerja
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {canVerify
            ? 'Tinjau, nilai, dan berikan catatan verifikasi pada laporan kinerja bulanan sesuai cakupan Anda.'
            : 'Pantau perkembangan verifikasi laporan bulanan beserta catatan pembinaan dari verifikator.'}
        </p>
      </div>

      {/* Filter Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div
            className="flex flex-wrap items-center gap-1 p-1 rounded-xl border"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            {STATUS_FILTERS.map((st) => (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                style={{
                  backgroundColor: statusFilter === st ? 'var(--accent-primary)' : 'transparent',
                  color: statusFilter === st ? '#ffffff' : 'var(--text-secondary)',
                }}
              >
                {st}
              </button>
            ))}
          </div>

          <div className="relative w-full lg:w-72">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, ID, wilayah, periode..."
              className="input-field w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>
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

          {availablePeriods.length > 1 &&
            (availablePeriods.length <= 4 ? (
              <div className="flex flex-wrap items-center gap-1.5">
                {availablePeriods.map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setPeriodeFilter(p)}
                    className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
                    style={{
                      borderColor: periodeFilter === p ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: periodeFilter === p ? 'var(--accent-soft)' : 'var(--bg-surface)',
                      color: periodeFilter === p ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    {p === 'Semua' ? 'Semua Periode' : formatPeriodLabel(p)}
                  </button>
                ))}
              </div>
            ) : (
              <select
                value={periodeFilter}
                onChange={(e) => setPeriodeFilter(e.target.value)}
                className="input-field px-3 py-1.5 text-xs"
              >
                {availablePeriods.map((p) => (
                  <option key={p} value={p}>
                    {p === 'Semua' ? 'Semua Periode' : formatPeriodLabel(p)}
                  </option>
                ))}
              </select>
            ))}
        </div>
      </div>

      {/* Table */}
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
                <SortableHeader
                  label="Pengirim & Periode"
                  sortKey="namaPengirim"
                  activeKey={reportTable.sortKey}
                  direction={reportTable.sortDir}
                  onToggle={reportTable.toggleSort}
                  className="px-5"
                />
                <SortableHeader
                  label="Ringkasan Kuantitatif"
                  sortKey="jumlahBinaanAktif"
                  activeKey={reportTable.sortKey}
                  direction={reportTable.sortDir}
                  onToggle={reportTable.toggleSort}
                />
                <SortableHeader
                  label="Status & Catatan"
                  sortKey="status"
                  activeKey={reportTable.sortKey}
                  direction={reportTable.sortDir}
                  onToggle={reportTable.toggleSort}
                />
                <SortableHeader
                  label="Nilai"
                  sortKey="nilaiKinerja"
                  activeKey={reportTable.sortKey}
                  direction={reportTable.sortDir}
                  onToggle={reportTable.toggleSort}
                  align="right"
                />
                <th className="py-3 px-5 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && reportTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={5} />
              ) : (
                <>
                  {reportTable.paginatedItems.map((r) => (
                    <tr key={r.id}>
                      <td className="py-3.5 px-5">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {r.namaPengirim}
                        </div>
                        <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono-code">{r.userId}</span> · {formatPeriodLabel(r.periodeBulan)} · Kirim{' '}
                          {formatDateId(r.tanggalKirim)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {r.jumlahHalaqah} Halaqah · {r.jumlahBinaanAktif} Binaan · {r.jumlahKajianUmum} Kajian
                      </td>
                      <td className="py-3.5 px-4 max-w-xs">
                        <StatusText status={r.status} />
                        {r.catatanVerifikator && (
                          <p className="mt-0.5 text-[11px] line-clamp-2" style={{ color: 'var(--text-muted)' }}>
                            {r.catatanVerifikator}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {r.nilaiKinerja ?? '-'}
                      </td>
                      <td className="py-3.5 px-5 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openDetail(r)}
                          className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          <Eye className="h-3.5 w-3.5" />
                          <span>{canVerify ? 'Tinjau / Nilai' : 'Detail'}</span>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {reportTable.totalItems === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada laporan yang cocok dengan filter saat ini.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={reportTable.page}
          totalPages={reportTable.totalPages}
          pageSize={reportTable.pageSize}
          totalItems={reportTable.totalItems}
          startIndex={reportTable.startIndex}
          endIndex={reportTable.endIndex}
          onPageChange={reportTable.setPage}
          onPageSizeChange={reportTable.setPageSize}
          itemLabel="laporan"
        />
      </div>

      {/* Report Detail + Verification Modal */}
      <AppModal
        open={Boolean(selected)}
        onClose={() => setSelected(null)}
        maxWidthClass="max-w-2xl"
        title={selected?.namaPengirim || 'Detail Laporan'}
        subtitle={
          selected
            ? `${selected.id} · ${formatPeriodLabel(selected.periodeBulan)} · ${selected.wilayahPenempatan} · Dikirim ${formatDateId(selected.tanggalKirim)}`
            : undefined
        }
        onSubmit={canVerify ? handleSaveVerification : undefined}
        footer={
          canVerify ? (
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                Batal
              </button>
              <SaveButton
                type="submit"
                state={verifySaveState}
                label="Simpan Verifikasi"
                savingLabel="Menyimpan..."
                savedLabel="Tersimpan!"
              />
            </div>
          ) : (
            <div className="flex items-center justify-between gap-3 text-xs w-full">
              <div>
                <span style={{ color: 'var(--text-muted)' }}>Catatan Verifikator: </span>
                <span className="font-medium" style={{ color: 'var(--text-primary)' }}>
                  {selected?.catatanVerifikator || 'Belum ada catatan.'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="btn-primary rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer shrink-0"
              >
                Tutup
              </button>
            </div>
          )
        }
      >
        {selected && (
          <div className="space-y-5">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              {[
                ['Halaqah', selected.jumlahHalaqah],
                ['Binaan Aktif', selected.jumlahBinaanAktif],
                ['Kajian Umum', selected.jumlahKajianUmum],
                ['Khutbah / Taklim', selected.jumlahKhutbahAtauTaklim],
              ].map(([label, val]) => (
                <div key={String(label)} className="surface-muted p-3">
                  <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {label}
                  </div>
                  <div className="mt-1 text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    {val}
                  </div>
                </div>
              ))}
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Ringkasan Capaian Utama
                </div>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                  {selected.ringkasanCapaian || '-'}
                </p>
              </div>
              <div>
                <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Program Sosial & Keummatan
                </div>
                <p className="mt-1 leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                  {selected.programSosial || '-'}
                </p>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="surface-muted p-3">
                  <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Kendala Lapangan
                  </div>
                  <p className="mt-1" style={{ color: 'var(--text-primary)' }}>
                    {selected.kendalaLapangan || '-'}
                  </p>
                </div>
                <div className="surface-muted p-3">
                  <div className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Usulan Program
                  </div>
                  <p className="mt-1" style={{ color: 'var(--text-primary)' }}>
                    {selected.usulanProgram || '-'}
                  </p>
                </div>
              </div>
              {selected.lampiranDriveUrl && (
                <a
                  href={selected.lampiranDriveUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <span>Buka Lampiran Berkas</span>
                  <ExternalLink className="h-3.5 w-3.5" />
                </a>
              )}
            </div>

            {canVerify && (
              <div
                className="pt-4 border-t space-y-4"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Panel Verifikasi & Penilaian Kinerja
                </h4>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Keputusan Status
                    </label>
                    <select
                      value={reviewStatus}
                      onChange={(e) => setReviewStatus(e.target.value as ReportStatus)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="Diverifikasi">Diverifikasi (Diterima)</option>
                      <option value="Revisi">Revisi (Perlu Perbaikan)</option>
                      <option value="Ditolak">Ditolak</option>
                      <option value="Menunggu Verifikasi">Menunggu Verifikasi</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Nilai Kinerja (0 – 100)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      value={reviewScore}
                      onChange={(e) => {
                        const clean = sanitizeWholeNumberText(e.target.value);
                        if (clean === '') {
                          setReviewScore('');
                          return;
                        }
                        const num = Math.min(100, Number(clean));
                        setReviewScore(String(num));
                      }}
                      className="input-field w-full px-3 py-2 text-xs tabular-nums"
                      required
                    />
                  </div>
                </div>
                <div>
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Catatan Verifikator
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNotes}
                    onChange={(e) => setReviewNotes(e.target.value)}
                    placeholder="Berikan apresiasi, arahan pembinaan, atau catatan revisi..."
                    className="input-field w-full px-3 py-2 text-xs"
                  />
                </div>
              </div>
            )}
          </div>
        )}
      </AppModal>
    </div>
  );
};

/* ============================================================================
   3. UNIFIED LAPORAN KINERJA DAI (Tab Input + Tab Riwayat & Status)
   ============================================================================ */
interface ReportsUnifiedProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  reports: MonthlyReport[];
  isLoading?: boolean;
  onSubmitReport: (report: MonthlyReport) => Promise<void>;
  onVerifyReport: (updated: MonthlyReport) => Promise<void>;
  onToast: (msg: string) => void;
}

export const ReportsUnifiedView: React.FC<ReportsUnifiedProps> = ({
  role,
  currentUser,
  reports,
  isLoading = false,
  onSubmitReport,
  onVerifyReport,
  onToast,
}) => {
  const canInput = role === 'dai' || role === 'daiyah' || role === 'super_admin';
  const [subTab, setSubTab] = useState<'input' | 'status'>(
    role === 'dai' || role === 'daiyah' ? 'input' : 'status'
  );

  if (!canInput) {
    return (
      <ReportStatusView
        role={role}
        currentUser={currentUser}
        reports={reports}
        isLoading={isLoading}
        onVerifyReport={onVerifyReport}
        onToast={onToast}
      />
    );
  }

  return (
    <div className="space-y-5">
      <div
        className="inline-flex items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <button
          type="button"
          onClick={() => setSubTab('input')}
          className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap"
          style={{
            backgroundColor: subTab === 'input' ? 'var(--accent-primary)' : 'transparent',
            color: subTab === 'input' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          Input Laporan Bulanan
        </button>
        <button
          type="button"
          onClick={() => setSubTab('status')}
          className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer transition-all whitespace-nowrap"
          style={{
            backgroundColor: subTab === 'status' ? 'var(--accent-primary)' : 'transparent',
            color: subTab === 'status' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          Riwayat &amp; Status ({reports.length})
        </button>
      </div>

      {subTab === 'input' ? (
        <ReportSubmitView
          currentUser={currentUser}
          onSubmitReport={onSubmitReport}
          onNavigateStatus={() => setSubTab('status')}
          onToast={onToast}
        />
      ) : (
        <ReportStatusView
          role={role}
          currentUser={currentUser}
          reports={reports}
          isLoading={isLoading}
          onVerifyReport={onVerifyReport}
          onToast={onToast}
        />
      )}
    </div>
  );
};
