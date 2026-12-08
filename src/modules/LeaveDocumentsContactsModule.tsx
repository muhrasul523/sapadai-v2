import React, { useMemo, useState } from 'react';
import {
  Check,
  Edit3,
  ExternalLink,
  FileText,
  MessageCircle,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  CardGridSkeleton,
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type {
  ContactPerson,
  DocumentItem,
  DocumentVisibility,
  LeaveRequest,
  LeaveStatus,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import {
  formatDateId,
  formatWhatsAppDisplay,
  getWhatsAppUrl,
  normalizeWhatsApp,
} from '../utils/formatters';
import { StatusText } from './DashboardModule';

/* ============================================================================
   1. PERIZINAN & CUTI
   ============================================================================ */
interface LeaveModuleProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  leaves: LeaveRequest[];
  isLoading?: boolean;
  onSaveLeave: (item: LeaveRequest) => Promise<void>;
  onToast: (msg: string) => void;
}

type LeaveSortKey = 'namaPemohon' | 'jenisPengajuan' | 'alasan' | 'status';

export const LeaveModuleView: React.FC<LeaveModuleProps> = ({
  role,
  currentUser,
  leaves,
  isLoading = false,
  onSaveLeave,
  onToast,
}) => {
  const canApprove = role === 'super_admin';
  const canSubmit = role === 'dai' || role === 'daiyah' || role === 'super_admin';

  const [jenis, setJenis] = useState<LeaveRequest['jenisPengajuan']>('Cuti Tahunan');
  const [mulai, setMulai] = useState('2026-12-20');
  const [selesai, setSelesai] = useState('2026-12-24');
  const [alasan, setAlasan] = useState('');
  const [lampiran, setLampiran] = useState('');

  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'Semua' | LeaveStatus>('Semua');
  const [jenisFilter, setJenisFilter] = useState<'Semua' | LeaveRequest['jenisPengajuan']>('Semua');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');

  const [reviewItem, setReviewItem] = useState<LeaveRequest | null>(null);
  const [decisionStatus, setDecisionStatus] = useState<LeaveStatus>('Disetujui');
  const [decisionNotes, setDecisionNotes] = useState('');
  const [submitState, setSubmitState] = useState<SaveVisualState>('idle');
  const [decisionSaveState, setDecisionSaveState] = useState<SaveVisualState>('idle');

  const filteredLeaves = useMemo(() => {
    const q = search.trim().toLowerCase();
    return leaves.filter((l) => {
      if (statusFilter !== 'Semua' && l.status !== statusFilter) return false;
      if (jenisFilter !== 'Semua' && l.jenisPengajuan !== jenisFilter) return false;
      if (genderFilter !== 'ALL' && l.gender !== genderFilter) return false;
      if (
        q &&
        !l.namaPemohon.toLowerCase().includes(q) &&
        !l.userId.toLowerCase().includes(q) &&
        !l.wilayahPenempatan.toLowerCase().includes(q) &&
        !l.alasan.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [leaves, statusFilter, jenisFilter, genderFilter, search]);

  const leaveTable = useDataTable<LeaveRequest, LeaveSortKey>({
    items: filteredLeaves,
    initialSortKey: 'jenisPengajuan',
    initialSortDir: 'desc',
    defaultPageSize: 20,
    getSortValue: (l, key) => {
      switch (key) {
        case 'namaPemohon':
          return l.namaPemohon;
        case 'jenisPengajuan':
          return `${l.tanggalMulai} ${l.jenisPengajuan}`;
        case 'alasan':
          return l.alasan;
        case 'status':
          return l.status;
      }
    },
  });

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitState('saving');
    try {
      const newItem: LeaveRequest = {
        id: `IZN-2026-${Date.now().toString().slice(-3)}`,
        userId: currentUser.id,
        namaPemohon: currentUser.namaLengkap,
        gender: currentUser.gender,
        wilayahPenempatan: `${currentUser.kabupatenPenempatan}, ${currentUser.provinsiPenempatan}`,
        jenisPengajuan: jenis,
        tanggalMulai: mulai,
        tanggalSelesai: selesai,
        alasan: alasan.trim(),
        lampiranUrl: lampiran.trim() || undefined,
        tanggalPengajuan: new Date().toISOString().slice(0, 10),
        status: 'Menunggu',
      };
      await onSaveLeave(newItem);
      setAlasan('');
      setLampiran('');
      setSubmitState('saved');
      window.setTimeout(() => setSubmitState('idle'), 2000);
      onToast('Pengajuan cuti/perizinan berhasil dikirim dan menunggu persetujuan.');
    } catch {
      setSubmitState('idle');
    }
  };

  const handleSaveDecision = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reviewItem) return;
    setDecisionSaveState('saving');
    try {
      await onSaveLeave({
        ...reviewItem,
        status: decisionStatus,
        catatanKeputusan: decisionNotes.trim(),
        diputuskanOleh: currentUser.namaLengkap,
      });
      setDecisionSaveState('saved');
      window.setTimeout(() => {
        setDecisionSaveState('idle');
        setReviewItem(null);
      }, 450);
      onToast(`Pengajuan ${reviewItem.id} diperbarui menjadi "${decisionStatus}".`);
    } catch {
      setDecisionSaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Perizinan & Cuti
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          {canApprove
            ? 'Tinjau dan proses permohonan cuti serta perizinan tugas sesuai cakupan akses Anda.'
            : 'Ajukan permohonan cuti atau izin keluar wilayah tugas dan pantau status persetujuannya.'}
        </p>
      </div>

      {canSubmit && (
        <form onSubmit={handleSubmitLeave} className="surface-card p-6 space-y-4">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Formulir Pengajuan Cuti / Perizinan Baru
          </h2>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Jenis Pengajuan
              </label>
              <select
                value={jenis}
                onChange={(e) => setJenis(e.target.value as LeaveRequest['jenisPengajuan'])}
                className="input-field w-full px-3 py-2.5"
              >
                <option value="Cuti Tahunan">Cuti Tahunan</option>
                <option value="Cuti Sakit">Cuti Sakit</option>
                <option value="Cuti Keluarga / Melahirkan">Cuti Keluarga / Melahirkan</option>
                <option value="Izin Tugas Luar">Izin Tugas Luar</option>
                <option value="Izin Kembali Sementara">Izin Kembali Sementara</option>
              </select>
            </div>
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Tanggal Mulai
              </label>
              <input
                type="date"
                value={mulai}
                onChange={(e) => setMulai(e.target.value)}
                required
                className="input-field w-full px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Tanggal Selesai
              </label>
              <input
                type="date"
                value={selesai}
                onChange={(e) => setSelesai(e.target.value)}
                required
                className="input-field w-full px-3 py-2.5"
              />
            </div>
            <div className="md:col-span-2">
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Alasan & Keterangan Badal Halaqah
              </label>
              <textarea
                rows={2}
                value={alasan}
                onChange={(e) => setAlasan(e.target.value)}
                placeholder="Jelaskan keperluan izin/cuti serta pengampu badal kegiatan selama ditinggalkan..."
                required
                className="input-field w-full px-3 py-2.5"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Lampiran Surat (Opsional URL Drive)
              </label>
              <input
                type="url"
                value={lampiran}
                onChange={(e) => setLampiran(e.target.value)}
                placeholder="https://drive.google.com/..."
                className="input-field w-full px-3 py-2.5"
              />
            </div>
          </div>
          <div className="flex justify-end">
            <SaveButton
              type="submit"
              state={submitState}
              label="Kirim Pengajuan"
              savingLabel="Mengirim..."
              savedLabel="Pengajuan Terkirim!"
            />
          </div>
        </form>
      )}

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
              placeholder="Cari pemohon, ID, wilayah, atau alasan..."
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
              {(['Semua', 'Menunggu', 'Disetujui', 'Ditolak'] as const).map((st) => (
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

            <select
              value={jenisFilter}
              onChange={(e) =>
                setJenisFilter(e.target.value as 'Semua' | LeaveRequest['jenisPengajuan'])
              }
              className="input-field px-3 py-1.5 text-xs"
              aria-label="Filter jenis pengajuan"
            >
              <option value="Semua">Semua Jenis Izin</option>
              <option value="Cuti Tahunan">Cuti Tahunan</option>
              <option value="Cuti Sakit">Cuti Sakit</option>
              <option value="Cuti Keluarga / Melahirkan">Cuti Keluarga / Melahirkan</option>
              <option value="Izin Tugas Luar">Izin Tugas Luar</option>
              <option value="Izin Kembali Sementara">Izin Kembali Sementara</option>
            </select>
          </div>
        </div>
      </div>

      {/* History & Approval Table */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Riwayat &amp; Status Pengajuan ({filteredLeaves.length})
          </h2>
        </div>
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
                  label="Pemohon"
                  sortKey="namaPemohon"
                  activeKey={leaveTable.sortKey}
                  direction={leaveTable.sortDir}
                  onToggle={leaveTable.toggleSort}
                  className="px-5"
                />
                <SortableHeader
                  label="Jenis & Rentang Tanggal"
                  sortKey="jenisPengajuan"
                  activeKey={leaveTable.sortKey}
                  direction={leaveTable.sortDir}
                  onToggle={leaveTable.toggleSort}
                />
                <SortableHeader
                  label="Alasan & Catatan"
                  sortKey="alasan"
                  activeKey={leaveTable.sortKey}
                  direction={leaveTable.sortDir}
                  onToggle={leaveTable.toggleSort}
                />
                <SortableHeader
                  label="Status"
                  sortKey="status"
                  activeKey={leaveTable.sortKey}
                  direction={leaveTable.sortDir}
                  onToggle={leaveTable.toggleSort}
                />
                {canApprove && <th className="py-3 px-5 font-semibold text-right">Proses</th>}
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && leaveTable.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={canApprove ? 5 : 4} />
              ) : (
                <>
                  {leaveTable.paginatedItems.map((l) => (
                    <tr key={l.id}>
                      <td className="py-3.5 px-5">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {l.namaPemohon}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono-code">{l.userId}</span> · {l.wilayahPenempatan}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {l.jenisPengajuan}
                        </div>
                        <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {formatDateId(l.tanggalMulai)} – {formatDateId(l.tanggalSelesai)}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-sm">
                        <p style={{ color: 'var(--text-secondary)' }}>{l.alasan}</p>
                        {l.catatanKeputusan && (
                          <p className="mt-1 text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                            Keputusan: {l.catatanKeputusan}
                          </p>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <StatusText status={l.status} />
                      </td>
                      {canApprove && (
                        <td className="py-3.5 px-5 text-right whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => {
                              setReviewItem(l);
                              setDecisionStatus(l.status === 'Menunggu' ? 'Disetujui' : l.status);
                              setDecisionNotes(l.catatanKeputusan || '');
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                            style={{
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--accent-primary)',
                            }}
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Tinjau</span>
                          </button>
                        </td>
                      )}
                    </tr>
                  ))}
                  {leaveTable.totalItems === 0 && (
                    <tr>
                      <td colSpan={canApprove ? 5 : 4} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada pengajuan perizinan atau cuti yang cocok dengan filter ini.
                      </td>
                    </tr>
                  )}
                </>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={leaveTable.page}
          totalPages={leaveTable.totalPages}
          pageSize={leaveTable.pageSize}
          totalItems={leaveTable.totalItems}
          startIndex={leaveTable.startIndex}
          endIndex={leaveTable.endIndex}
          onPageChange={leaveTable.setPage}
          onPageSizeChange={leaveTable.setPageSize}
          itemLabel="pengajuan"
        />
      </div>

      <AppModal
        open={Boolean(reviewItem)}
        onClose={() => setReviewItem(null)}
        maxWidthClass="max-w-md"
        title={reviewItem ? `Keputusan Perizinan (${reviewItem.id})` : 'Keputusan Perizinan'}
        onSubmit={handleSaveDecision}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setReviewItem(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={decisionSaveState}
              label="Simpan Keputusan"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {reviewItem && (
          <div className="space-y-4">
            <div className="surface-muted p-3 text-xs space-y-1">
              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {reviewItem.namaPemohon}
              </div>
              <div style={{ color: 'var(--text-secondary)' }}>
                {reviewItem.jenisPengajuan} · {formatDateId(reviewItem.tanggalMulai)} – {formatDateId(reviewItem.tanggalSelesai)}
              </div>
              <p className="pt-1" style={{ color: 'var(--text-muted)' }}>
                {reviewItem.alasan}
              </p>
            </div>
            <div className="text-xs space-y-3">
              <div>
                <label className="block font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Status Keputusan
                </label>
                <div
                  className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  {(['Disetujui', 'Ditolak', 'Menunggu'] as LeaveStatus[]).map((st) => {
                    const active = decisionStatus === st;
                    return (
                      <button
                        key={st}
                        type="button"
                        onClick={() => setDecisionStatus(st)}
                        className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer transition-all"
                        style={{
                          backgroundColor: active
                            ? st === 'Ditolak'
                              ? 'var(--status-danger)'
                              : 'var(--accent-primary)'
                            : 'transparent',
                          color: active ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {st}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Catatan Persetujuan / Penolakan
                </label>
                <textarea
                  rows={3}
                  value={decisionNotes}
                  onChange={(e) => setDecisionNotes(e.target.value)}
                  placeholder="Tuliskan arahan atau keterangan keputusan..."
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};

/* ============================================================================
   2. DOKUMEN PENTING (Unduh + Kelola untuk Admin/Muslimah/Super Admin)
   ============================================================================ */
interface DocumentsModuleProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  documents: DocumentItem[];
  contacts?: ContactPerson[];
  isLoading?: boolean;
  onSaveDocument: (doc: DocumentItem) => Promise<void>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onSaveContact?: (c: ContactPerson) => Promise<void>;
  onToast: (msg: string) => void;
}

type DocSortKey = 'updatedAt' | 'judul' | 'kategori' | 'formatFile';

export const DocumentsModuleView: React.FC<DocumentsModuleProps> = ({
  role,
  currentUser,
  documents,
  contacts,
  isLoading = false,
  onSaveDocument,
  onDeleteDocument,
  onSaveContact,
  onToast,
}) => {
  const canManage = role === 'super_admin';
  const [subTab, setSubTab] = useState<'dokumen' | 'narahubung'>('dokumen');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');
  const [visFilter, setVisFilter] = useState<'Semua' | DocumentVisibility>('Semua');
  const [editing, setEditing] = useState<DocumentItem | null>(null);
  const [docSaveState, setDocSaveState] = useState<SaveVisualState>('idle');

  const visibleDocs = useMemo(() => {
    return documents.filter((d) => {
      if (role === 'dai' && (d.visibility === 'Khusus Daiyah' || d.visibility === 'Khusus Admin')) {
        return false;
      }
      if (role === 'daiyah' && d.visibility === 'Khusus Admin') {
        return false;
      }
      if (catFilter !== 'Semua' && d.kategori !== catFilter) return false;
      if (visFilter !== 'Semua' && d.visibility !== visFilter) return false;
      const q = search.trim().toLowerCase();
      if (
        q &&
        !d.judul.toLowerCase().includes(q) &&
        !d.deskripsi.toLowerCase().includes(q) &&
        !(d.nomorDokumen || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [documents, role, catFilter, visFilter, search]);

  const docTable = useDataTable<DocumentItem, DocSortKey>({
    items: visibleDocs,
    initialSortKey: 'updatedAt',
    initialSortDir: 'desc',
    defaultPageSize: 20,
    getSortValue: (d, key) => {
      switch (key) {
        case 'updatedAt':
          return d.updatedAt || '';
        case 'judul':
          return d.judul;
        case 'kategori':
          return d.kategori;
        case 'formatFile':
          return d.formatFile;
      }
    },
  });

  const categories = ['Semua', 'SK & Regulasi', 'Panduan Pelaporan', 'SOP Kafalah', 'Formulir', 'Kurikulum Dakwah'];

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setDocSaveState('saving');
    try {
      await onSaveDocument({
        ...editing,
        updatedAt: new Date().toISOString().slice(0, 10),
        diunggahOleh: currentUser.namaLengkap,
      });
      setDocSaveState('saved');
      window.setTimeout(() => {
        setDocSaveState('idle');
        setEditing(null);
      }, 450);
      onToast('Dokumen berhasil disimpan.');
    } catch {
      setDocSaveState('idle');
    }
  };

  if (subTab === 'narahubung' && contacts && onSaveContact) {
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
            onClick={() => setSubTab('dokumen')}
            className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'transparent', color: 'var(--text-secondary)' }}
          >
            Dokumen &amp; Panduan ({visibleDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('narahubung')}
            className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-primary)', color: '#ffffff' }}
          >
            Narahubung Resmi ({contacts.length})
          </button>
        </div>
        <ContactsModuleView
          role={role}
          contacts={contacts}
          isLoading={isLoading}
          onSaveContact={onSaveContact}
          onToast={onToast}
        />
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {contacts && onSaveContact && (
        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setSubTab('dokumen')}
            className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'var(--accent-primary)', color: '#ffffff' }}
          >
            Dokumen &amp; Panduan ({visibleDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('narahubung')}
            className="rounded-lg px-4 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'transparent', color: 'var(--text-secondary)' }}
          >
            Narahubung Resmi ({contacts.length})
          </button>
        </div>
      )}

      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Dokumen &amp; Informasi Resmi
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Unduh panduan pelaporan, SOP kafalah, formulir, dan dokumen resmi dari Google Drive.
          </p>
        </div>
        {canManage && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                id: `DOC-${Date.now().toString().slice(-3)}`,
                judul: '',
                kategori: 'Panduan Pelaporan',
                deskripsi: '',
                nomorDokumen: '',
                visibility: 'Internal Dai & Daiyah',
                fileUrl: '',
                formatFile: 'PDF',
                ukuranFile: '1,0 MB',
                updatedAt: new Date().toISOString().slice(0, 10),
                diunggahOleh: currentUser.namaLengkap,
              })
            }
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Dokumen</span>
          </button>
        )}
      </div>

      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari judul, nomor dokumen, atau deskripsi..."
              className="input-field w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={visFilter}
              onChange={(e) => setVisFilter(e.target.value as 'Semua' | DocumentVisibility)}
              className="input-field px-3 py-1.5 text-xs"
              aria-label="Filter visibilitas dokumen"
            >
              <option value="Semua">Semua Akses</option>
              <option value="Publik">Publik</option>
              <option value="Internal Dai & Daiyah">Internal Dai &amp; Daiyah</option>
              <option value="Khusus Daiyah">Khusus Daiyah</option>
              {(role === 'super_admin' || role === 'admin' || role === 'admin_muslimah') && (
                <option value="Khusus Admin">Khusus Admin</option>
              )}
            </select>

            <select
              value={docTable.sortKey}
              onChange={(e) => docTable.toggleSort(e.target.value as DocSortKey)}
              className="input-field px-3 py-1.5 text-xs"
              aria-label="Urutkan dokumen"
            >
              <option value="updatedAt">Urut: Tanggal Update</option>
              <option value="judul">Urut: Judul</option>
              <option value="kategori">Urut: Kategori</option>
              <option value="formatFile">Urut: Format File</option>
            </select>
            <button
              type="button"
              onClick={() => docTable.toggleSort(docTable.sortKey)}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
              title="Balik urutan"
            >
              {docTable.sortDir === 'asc' ? 'A → Z' : 'Z → A'}
            </button>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(cat)}
              className="rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: catFilter === cat ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: catFilter === cat ? 'var(--accent-soft)' : 'var(--bg-surface)',
                color: catFilter === cat ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              {cat}
            </button>
          ))}
        </div>
      </div>

      {isLoading && docTable.paginatedItems.length === 0 ? (
        <CardGridSkeleton count={4} gridClassName="grid-cols-1 md:grid-cols-2" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {docTable.paginatedItems.map((doc) => (
            <div key={doc.id} className="surface-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>
                    {doc.kategori} · {doc.visibility}
                  </span>
                  <span className="font-mono-code">
                    {doc.formatFile} ({doc.ukuranFile})
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  {doc.judul}
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {doc.deskripsi}
                </p>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {doc.nomorDokumen ? `${doc.nomorDokumen} · ` : ''}
                  {formatDateId(doc.updatedAt)}
                </span>

                <div className="flex items-center gap-1.5">
                  {canManage && (
                    <>
                      <button
                        type="button"
                        onClick={() => setEditing(doc)}
                        className="p-1.5 rounded-lg border cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        title="Edit Dokumen"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={async () => {
                          await onDeleteDocument(doc.id);
                          onToast(`Dokumen "${doc.judul}" dihapus.`);
                        }}
                        className="p-1.5 rounded-lg border cursor-pointer text-red-600 dark:text-red-400"
                        style={{ borderColor: 'var(--border-subtle)' }}
                        title="Hapus Dokumen"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </>
                  )}
                  <a
                    href={doc.fileUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap"
                  >
                    <FileText className="h-3.5 w-3.5" />
                    <span>Unduh</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                </div>
              </div>
            </div>
          ))}
          {docTable.totalItems === 0 && (
            <div className="surface-card p-10 md:col-span-2 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Tidak ada dokumen yang tersedia untuk filter ini.
            </div>
          )}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <TablePagination
          page={docTable.page}
          totalPages={docTable.totalPages}
          pageSize={docTable.pageSize}
          totalItems={docTable.totalItems}
          startIndex={docTable.startIndex}
          endIndex={docTable.endIndex}
          onPageChange={docTable.setPage}
          onPageSizeChange={docTable.setPageSize}
          itemLabel="dokumen"
        />
      </div>

      <AppModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        maxWidthClass="max-w-lg"
        title="Kelola Dokumen"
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
              state={docSaveState}
              label="Simpan Dokumen"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editing && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Judul Dokumen</label>
              <input
                type="text"
                required
                value={editing.judul}
                onChange={(e) => setEditing({ ...editing, judul: e.target.value })}
                className="input-field w-full px-3 py-2"
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Kategori</label>
                <select
                  value={editing.kategori}
                  onChange={(e) => setEditing({ ...editing, kategori: e.target.value as DocumentItem['kategori'] })}
                  className="input-field w-full px-3 py-2"
                >
                  <option value="SK & Regulasi">SK & Regulasi</option>
                  <option value="Panduan Pelaporan">Panduan Pelaporan</option>
                  <option value="SOP Kafalah">SOP Kafalah</option>
                  <option value="Formulir">Formulir</option>
                  <option value="Kurikulum Dakwah">Kurikulum Dakwah</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Hak Akses / Visibilitas</label>
                <select
                  value={editing.visibility}
                  onChange={(e) => setEditing({ ...editing, visibility: e.target.value as DocumentVisibility })}
                  className="input-field w-full px-3 py-2"
                >
                  <option value="Publik">Publik (Tampil di Beranda Umum)</option>
                  <option value="Internal Dai & Daiyah">Internal Dai & Daiyah</option>
                  <option value="Khusus Daiyah">Khusus Daiyah</option>
                  <option value="Khusus Admin">Khusus Admin</option>
                </select>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nomor Dokumen</label>
                <input
                  type="text"
                  value={editing.nomorDokumen || ''}
                  onChange={(e) => setEditing({ ...editing, nomorDokumen: e.target.value })}
                  placeholder="Contoh: SOP-LD/009/2026"
                  className="input-field w-full px-3 py-2"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Format & Ukuran</label>
                <input
                  type="text"
                  value={editing.ukuranFile}
                  onChange={(e) => setEditing({ ...editing, ukuranFile: e.target.value })}
                  placeholder="Contoh: 1,5 MB"
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>URL File Google Drive</label>
              <input
                type="url"
                required
                value={editing.fileUrl}
                onChange={(e) => setEditing({ ...editing, fileUrl: e.target.value })}
                placeholder="https://drive.google.com/file/d/..."
                className="input-field w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Deskripsi Ringkas</label>
              <textarea
                rows={2}
                required
                value={editing.deskripsi}
                onChange={(e) => setEditing({ ...editing, deskripsi: e.target.value })}
                className="input-field w-full px-3 py-2"
              />
            </div>
          </div>
        )}
      </AppModal>
    </div>
  );
};

/* ============================================================================
   3. NARAHUBUNG RESMI (Akses Cepat WhatsApp wa.me/628...)
   ============================================================================ */
interface ContactsModuleProps {
  role: Exclude<UserRole, 'public'>;
  contacts: ContactPerson[];
  isLoading?: boolean;
  onSaveContact: (c: ContactPerson) => Promise<void>;
  onToast: (msg: string) => void;
}

type ContactSortKey = 'nama' | 'divisi' | 'cakupan';

export const ContactsModuleView: React.FC<ContactsModuleProps> = ({
  role,
  contacts,
  isLoading = false,
  onSaveContact,
  onToast,
}) => {
  const canEdit = role === 'super_admin';
  const [search, setSearch] = useState('');
  const [cakupanFilter, setCakupanFilter] = useState<'Semua' | ContactPerson['cakupan']>('Semua');
  const [editing, setEditing] = useState<ContactPerson | null>(null);
  const [contactSaveState, setContactSaveState] = useState<SaveVisualState>('idle');

  const visibleContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (role === 'dai' && c.cakupan === 'Khusus Daiyah (Akhwat)') return false;
      if (role === 'daiyah' && c.cakupan === 'Khusus Dai (Ikhwan)') return false;
      if (cakupanFilter !== 'Semua' && c.cakupan !== cakupanFilter) return false;
      if (
        q &&
        !c.nama.toLowerCase().includes(q) &&
        !c.jabatan.toLowerCase().includes(q) &&
        !c.divisi.toLowerCase().includes(q) &&
        !c.whatsapp.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [contacts, role, cakupanFilter, search]);

  const contactTable = useDataTable<ContactPerson, ContactSortKey>({
    items: visibleContacts,
    initialSortKey: 'nama',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue: (c, key) => {
      switch (key) {
        case 'nama':
          return c.nama;
        case 'divisi':
          return c.divisi;
        case 'cakupan':
          return c.cakupan;
      }
    },
  });

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setContactSaveState('saving');
    try {
      await onSaveContact({
        ...editing,
        whatsapp: normalizeWhatsApp(editing.whatsapp),
      });
      setContactSaveState('saved');
      window.setTimeout(() => {
        setContactSaveState('idle');
        setEditing(null);
      }, 450);
      onToast('Narahubung resmi berhasil disimpan.');
    } catch {
      setContactSaveState('idle');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Narahubung Resmi
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kontak koordinasi Lajnah Dai Pusat, Divisi Muslimah, dan Bagian Kafalah dengan akses langsung WhatsApp.
          </p>
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={() =>
              setEditing({
                id: `CNT-${Date.now().toString().slice(-3)}`,
                nama: '',
                jabatan: '',
                divisi: 'Lajnah Dai DPP Wahdah Islamiyah',
                whatsapp: '',
                jamLayanan: 'Senin–Sabtu · 08.00–16.00 WITA',
                cakupan: 'Publik & Umum',
                publik: false,
              })
            }
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="h-4 w-4" />
            <span>Tambah Narahubung</span>
          </button>
        )}
      </div>

      {/* Filter & Sort Bar */}
      <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="relative flex-1 max-w-md">
          <Search className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama, jabatan, divisi, atau WA..."
            className="input-field w-full pl-10 pr-4 py-2 text-xs"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={cakupanFilter}
            onChange={(e) => setCakupanFilter(e.target.value as 'Semua' | ContactPerson['cakupan'])}
            className="input-field px-3 py-1.5 text-xs"
            aria-label="Filter cakupan narahubung"
          >
            <option value="Semua">Semua Cakupan</option>
            <option value="Publik & Umum">Publik &amp; Umum</option>
            <option value="Khusus Dai (Ikhwan)">Khusus Dai (Ikhwan)</option>
            <option value="Khusus Daiyah (Akhwat)">Khusus Daiyah (Akhwat)</option>
            <option value="Administrasi & Kafalah">Administrasi &amp; Kafalah</option>
          </select>

          <select
            value={contactTable.sortKey}
            onChange={(e) => contactTable.toggleSort(e.target.value as ContactSortKey)}
            className="input-field px-3 py-1.5 text-xs"
            aria-label="Urutkan narahubung"
          >
            <option value="nama">Urut: Nama</option>
            <option value="divisi">Urut: Divisi</option>
            <option value="cakupan">Urut: Cakupan</option>
          </select>
          <button
            type="button"
            onClick={() => contactTable.toggleSort(contactTable.sortKey)}
            className="rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            {contactTable.sortDir === 'asc' ? 'A → Z' : 'Z → A'}
          </button>
        </div>
      </div>

      {isLoading && contactTable.paginatedItems.length === 0 ? (
        <CardGridSkeleton count={4} gridClassName="grid-cols-1 md:grid-cols-2" />
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {contactTable.paginatedItems.map((c) => (
            <div key={c.id} className="surface-card p-5 flex flex-col justify-between gap-4">
              <div>
                <div className="flex items-center justify-between gap-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  <span>{c.cakupan}</span>
                  <span>{c.publik ? 'Tampil Publik' : 'Internal Portal'}</span>
                </div>
                <h3 className="mt-1.5 text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  {c.nama}
                </h3>
                <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                  {c.jabatan} · {c.divisi}
                </p>
                <p className="text-xs mt-2" style={{ color: 'var(--text-muted)' }}>
                  Jam layanan: {c.jamLayanan}
                </p>
              </div>

              <div
                className="pt-3 border-t flex items-center justify-between gap-3"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <span className="font-mono-code text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {formatWhatsAppDisplay(c.whatsapp)}
                </span>
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      onClick={() => setEditing(c)}
                      className="p-2 rounded-lg border cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      title="Edit Narahubung"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                  )}
                  <a
                    href={getWhatsAppUrl(
                      c.whatsapp,
                      `Assalamu'alaikum warahmatullahi wabarakatuh, saya ingin berkoordinasi melalui layanan SAPADAI.`
                    )}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap"
                  >
                    <MessageCircle className="h-3.5 w-3.5" />
                    <span>Chat WhatsApp</span>
                  </a>
                </div>
              </div>
            </div>
          ))}
          {contactTable.totalItems === 0 && (
            <div className="surface-card p-10 md:col-span-2 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
              Tidak ada narahubung yang cocok dengan filter ini.
            </div>
          )}
        </div>
      )}

      <div className="surface-card overflow-hidden">
        <TablePagination
          page={contactTable.page}
          totalPages={contactTable.totalPages}
          pageSize={contactTable.pageSize}
          totalItems={contactTable.totalItems}
          startIndex={contactTable.startIndex}
          endIndex={contactTable.endIndex}
          onPageChange={contactTable.setPage}
          onPageSizeChange={contactTable.setPageSize}
          itemLabel="narahubung"
        />
      </div>

      <AppModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        maxWidthClass="max-w-md"
        title="Kelola Narahubung"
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
              state={contactSaveState}
              label="Simpan"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editing && (
          <div className="space-y-3 text-xs">
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nama / Unit Layanan</label>
              <input
                type="text"
                required
                value={editing.nama}
                onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                className="input-field w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Jabatan / Peran</label>
              <input
                type="text"
                required
                value={editing.jabatan}
                onChange={(e) => setEditing({ ...editing, jabatan: e.target.value })}
                className="input-field w-full px-3 py-2"
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Nomor WhatsApp (otomatis 628...)</label>
              <input
                type="text"
                required
                value={editing.whatsapp}
                onChange={(e) => setEditing({ ...editing, whatsapp: e.target.value })}
                placeholder="0812xxxxxxxx"
                className="input-field w-full px-3 py-2 font-mono-code"
              />
              {editing.whatsapp && (
                <p className="mt-1 font-mono-code text-[11px]" style={{ color: 'var(--accent-primary)' }}>
                  Tersimpan: {normalizeWhatsApp(editing.whatsapp)}
                </p>
              )}
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>Cakupan Layanan</label>
              <select
                value={editing.cakupan}
                onChange={(e) => setEditing({ ...editing, cakupan: e.target.value as ContactPerson['cakupan'] })}
                className="input-field w-full px-3 py-2"
              >
                <option value="Publik & Umum">Publik & Umum</option>
                <option value="Khusus Dai (Ikhwan)">Khusus Dai (Ikhwan)</option>
                <option value="Khusus Daiyah (Akhwat)">Khusus Daiyah (Akhwat)</option>
                <option value="Administrasi & Kafalah">Administrasi & Kafalah</option>
              </select>
            </div>
            <label className="flex items-center gap-2 pt-1 cursor-pointer" style={{ color: 'var(--text-primary)' }}>
              <input
                type="checkbox"
                checked={editing.publik}
                onChange={(e) => setEditing({ ...editing, publik: e.target.checked })}
              />
              <span>Tampilkan di halaman Publik (tanpa login)</span>
            </label>
          </div>
        )}
      </AppModal>
    </div>
  );
};
