import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Download,
  Edit3,
  ExternalLink,
  Eye,
  FileImage,
  FileText,
  FolderCog,
  Link2,
  Lock,
  MessageCircle,
  Plus,
  Trash2,
  Upload,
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
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import type {
  ContactPerson,
  DocumentCategoryItem,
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
import { WaNumberValidatorInline } from '../components/WaNumberValidatedField';
import { validateWaNumberActive } from '../utils/waNumberValidation';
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
                Tautan Lampiran Surat (Opsional)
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

      {/* Baris Filter Terpadu */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari pemohon, ID, wilayah, atau alasan..."
        fields={[
          {
            type: 'segmented',
            id: 'lv-status',
            label: 'Status Pengajuan',
            value: statusFilter,
            defaultValue: 'Semua',
            placement: 'inline',
            options: [
              { value: 'Semua', label: 'Semua' },
              { value: 'Menunggu', label: 'Menunggu' },
              { value: 'Disetujui', label: 'Disetujui' },
              { value: 'Ditolak', label: 'Ditolak' },
            ],
            onChange: (v) => setStatusFilter(v as 'Semua' | LeaveStatus),
          },
          {
            type: 'segmented',
            id: 'lv-gender',
            label: 'Kategori (Dai / Daiyah)',
            value: genderFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            hidden: role !== 'super_admin',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'L', label: 'Dai (L)' },
              { value: 'P', label: 'Daiyah (P)' },
            ],
            onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
          },
          {
            type: 'select',
            id: 'lv-jenis',
            label: 'Jenis Pengajuan',
            value: jenisFilter,
            defaultValue: 'Semua',
            placement: 'popover',
            options: [
              { value: 'Semua', label: 'Semua Jenis Izin' },
              { value: 'Cuti Tahunan', label: 'Cuti Tahunan' },
              { value: 'Cuti Sakit', label: 'Cuti Sakit' },
              { value: 'Cuti Keluarga / Melahirkan', label: 'Cuti Keluarga / Melahirkan' },
              { value: 'Izin Tugas Luar', label: 'Izin Tugas Luar' },
              { value: 'Izin Kembali Sementara', label: 'Izin Kembali Sementara' },
            ],
            onChange: (v) => setJenisFilter(v as 'Semua' | LeaveRequest['jenisPengajuan']),
          },
        ]}
        resultCount={filteredLeaves.length}
        totalCount={leaves.length}
        resultLabel="pengajuan"
        onResetAll={() => {
          setSearch('');
          setStatusFilter('Semua');
          setJenisFilter('Semua');
          setGenderFilter('ALL');
        }}
      />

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
   2. DOKUMEN PENTING (Kategori Terkelola, Role Visibility, Preview & Unduh)
   ============================================================================ */
const DEFAULT_DOC_CATEGORIES: DocumentCategoryItem[] = [
  { id: 'CAT-01', nama: 'SK & Regulasi', deskripsi: 'Surat keputusan dan regulasi resmi lembaga', urutan: 1 },
  { id: 'CAT-02', nama: 'Panduan Pelaporan', deskripsi: 'Juknis dan panduan pelaporan kinerja bulanan', urutan: 2 },
  { id: 'CAT-03', nama: 'SOP Kafalah', deskripsi: 'Standar operasional pencairan dan ketentuan kafalah', urutan: 3 },
  { id: 'CAT-04', nama: 'Formulir', deskripsi: 'Format berkas administratif Dai dan Daiyah', urutan: 4 },
  { id: 'CAT-05', nama: 'Kurikulum Dakwah', deskripsi: 'Silabus, materi pembinaan, dan rujukan dakwah', urutan: 5 },
];

const MAX_DOC_UPLOAD_BYTES = 10 * 1024 * 1024; // 10 MB

function extractDriveFileId(url: string): string | null {
  const s = String(url || '').trim();
  if (!s) return null;
  const m1 = s.match(/\/file\/d\/([a-zA-Z0-9_-]+)/);
  if (m1?.[1]) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]+)/);
  if (m2?.[1]) return m2[1];
  const m3 = s.match(/\/d\/([a-zA-Z0-9_-]+)/);
  if (m3?.[1] && s.includes('drive.google.com')) return m3[1];
  return null;
}

function getDocumentUrls(doc: DocumentItem): {
  previewUrl: string;
  downloadUrl: string;
  imagePreviewUrl: string | null;
  isDrive: boolean;
  isImage: boolean;
  isPdf: boolean;
  isLink: boolean;
} {
  const raw = String(doc.fileUrl || '').trim();
  const fmt = String(doc.formatFile || '').toUpperCase();
  const driveId = extractDriveFileId(raw);
  const lower = raw.toLowerCase();
  const isImage =
    fmt === 'JPG' ||
    fmt === 'JPEG' ||
    fmt === 'PNG' ||
    /\.(jpg|jpeg|png)(\?|$)/i.test(lower) ||
    raw.startsWith('data:image/');
  const isPdf =
    fmt === 'PDF' ||
    /\.pdf(\?|$)/i.test(lower) ||
    raw.startsWith('data:application/pdf');
  const isLink = fmt === 'LINK' || (!isImage && !isPdf && !driveId);

  if (driveId) {
    return {
      previewUrl: `https://drive.google.com/file/d/${driveId}/preview`,
      downloadUrl: `https://drive.google.com/uc?export=download&id=${driveId}`,
      imagePreviewUrl: isImage ? `https://drive.google.com/thumbnail?id=${driveId}&sz=w1600` : null,
      isDrive: true,
      isImage,
      isPdf: isPdf || !isImage,
      isLink: false,
    };
  }
  return {
    previewUrl: raw,
    downloadUrl: raw,
    imagePreviewUrl: isImage ? raw : null,
    isDrive: false,
    isImage,
    isPdf,
    isLink,
  };
}

function formatBytesLabel(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '-';
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function getVisibilityShortLabel(vis: DocumentVisibility): string {
  switch (vis) {
    case 'Khusus Dai':
      return 'Khusus Dai';
    case 'Khusus Daiyah':
      return 'Khusus Daiyah';
    case 'Internal Dai & Daiyah':
      return 'Dai & Daiyah';
    case 'Khusus Admin':
      return 'Khusus Admin';
    default:
      return 'Publik';
  }
}

interface DocumentsModuleProps {
  role: Exclude<UserRole, 'public'>;
  currentUser: UserAccount;
  documents: DocumentItem[];
  documentCategories?: DocumentCategoryItem[];
  contacts?: ContactPerson[];
  isLoading?: boolean;
  onSaveDocument: (
    doc: DocumentItem,
    fileData?: { name: string; mimeType: string; dataUrl: string }
  ) => Promise<{ ok: boolean; error?: string }>;
  onDeleteDocument: (docId: string) => Promise<void>;
  onSaveCategories?: (
    categories: DocumentCategoryItem[],
    renamedMap?: Record<string, string>
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveContact?: (c: ContactPerson) => Promise<void>;
  onDeleteContact?: (contactId: string) => Promise<void>;
  onReorderContacts?: (orderedContacts: ContactPerson[]) => Promise<void>;
  onToast: (msg: string) => void;
}

type DocSortKey = 'urutanKategori' | 'updatedAt' | 'judul' | 'formatFile';

export const DocumentsModuleView: React.FC<DocumentsModuleProps> = ({
  role,
  currentUser,
  documents,
  documentCategories,
  contacts,
  isLoading = false,
  onSaveDocument,
  onDeleteDocument,
  onSaveCategories,
  onSaveContact,
  onDeleteContact,
  onReorderContacts,
  onToast,
}) => {
  const canManage = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const [subTab, setSubTab] = useState<'dokumen' | 'narahubung'>('dokumen');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('Semua');
  const [visFilter, setVisFilter] = useState<'Semua' | DocumentVisibility>('Semua');
  const [formatFilter, setFormatFilter] = useState<'Semua' | 'PDF' | 'GAMBAR' | 'LINK'>('Semua');

  // Add / Edit document state
  const [editing, setEditing] = useState<DocumentItem | null>(null);
  const [sourceMode, setSourceMode] = useState<'upload' | 'link'>('upload');
  const [uploadFile, setUploadFile] = useState<{
    name: string;
    mimeType: string;
    dataUrl: string;
    size: number;
    format: 'PDF' | 'JPG' | 'PNG';
  } | null>(null);
  const [docFormError, setDocFormError] = useState('');
  const [docSaveState, setDocSaveState] = useState<SaveVisualState>('idle');

  // Preview & delete state
  const [previewDoc, setPreviewDoc] = useState<DocumentItem | null>(null);
  const [previewImgFallback, setPreviewImgFallback] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<DocumentItem | null>(null);
  const [isDeletingDoc, setIsDeletingDoc] = useState(false);

  // Category manager modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [catDraft, setCatDraft] = useState<DocumentCategoryItem[]>([]);
  const [catOriginalNames, setCatOriginalNames] = useState<Record<string, string>>({});
  const [newCatName, setNewCatName] = useState('');
  const [newCatDesc, setNewCatDesc] = useState('');
  const [catSaveState, setCatSaveState] = useState<SaveVisualState>('idle');

  const orderedCategories = useMemo<DocumentCategoryItem[]>(() => {
    const base =
      Array.isArray(documentCategories) && documentCategories.length > 0
        ? documentCategories
        : DEFAULT_DOC_CATEGORIES;
    const sorted = [...base].sort((a, b) => (a.urutan || 0) - (b.urutan || 0));
    // Include any document category not yet registered in the master list
    const known = new Set(sorted.map((c) => c.nama.toLowerCase()));
    const extra: DocumentCategoryItem[] = [];
    documents.forEach((d) => {
      const k = (d.kategori || '').trim();
      if (k && !known.has(k.toLowerCase())) {
        known.add(k.toLowerCase());
        extra.push({ id: `CAT-AUTO-${extra.length + 1}`, nama: k, urutan: sorted.length + extra.length + 1 });
      }
    });
    return [...sorted, ...extra];
  }, [documentCategories, documents]);

  const categoryOrderMap = useMemo(() => {
    const m = new Map<string, number>();
    orderedCategories.forEach((c, idx) => m.set(c.nama.toLowerCase(), idx + 1));
    return m;
  }, [orderedCategories]);

  // Role-level visibility check (who can SEE each document)
  const roleScopedDocs = useMemo(() => {
    return documents.filter((d) => {
      if (role === 'super_admin') return true;
      if (role === 'admin') {
        return d.visibility !== 'Khusus Daiyah';
      }
      if (role === 'admin_muslimah') {
        return d.visibility !== 'Khusus Dai';
      }
      if (role === 'dai') {
        return (
          d.visibility === 'Publik' ||
          d.visibility === 'Internal Dai & Daiyah' ||
          d.visibility === 'Khusus Dai'
        );
      }
      if (role === 'daiyah') {
        return (
          d.visibility === 'Publik' ||
          d.visibility === 'Internal Dai & Daiyah' ||
          d.visibility === 'Khusus Daiyah'
        );
      }
      return d.visibility === 'Publik';
    });
  }, [documents, role]);

  // Who can EDIT / DELETE a specific document
  const canEditDoc = (doc: DocumentItem): boolean => {
    if (role === 'super_admin') return true;
    if (role === 'admin') return doc.visibility === 'Khusus Dai';
    if (role === 'admin_muslimah') return doc.visibility === 'Khusus Daiyah';
    return false;
  };

  // Document count per category (within role scope)
  const categoryCountMap = useMemo(() => {
    const m = new Map<string, number>();
    roleScopedDocs.forEach((d) => {
      const k = (d.kategori || '').trim().toLowerCase();
      m.set(k, (m.get(k) || 0) + 1);
    });
    return m;
  }, [roleScopedDocs]);

  const visibleDocs = useMemo(() => {
    return roleScopedDocs.filter((d) => {
      if (catFilter !== 'Semua' && d.kategori.toLowerCase() !== catFilter.toLowerCase()) return false;
      if (visFilter !== 'Semua' && d.visibility !== visFilter) return false;
      if (formatFilter !== 'Semua') {
        const urls = getDocumentUrls(d);
        if (formatFilter === 'PDF' && !urls.isPdf) return false;
        if (formatFilter === 'GAMBAR' && !urls.isImage) return false;
        if (formatFilter === 'LINK' && !urls.isLink) return false;
      }
      const q = search.trim().toLowerCase();
      if (
        q &&
        !d.judul.toLowerCase().includes(q) &&
        !d.deskripsi.toLowerCase().includes(q) &&
        !d.kategori.toLowerCase().includes(q) &&
        !(d.nomorDokumen || '').toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [roleScopedDocs, catFilter, visFilter, formatFilter, search]);

  const docTable = useDataTable<DocumentItem, DocSortKey>({
    items: visibleDocs,
    initialSortKey: 'urutanKategori',
    initialSortDir: 'asc',
    defaultPageSize: 24,
    getSortValue: (d, key) => {
      switch (key) {
        case 'urutanKategori': {
          const order = categoryOrderMap.get((d.kategori || '').toLowerCase()) ?? 999;
          return `${String(order).padStart(4, '0')}_${d.updatedAt || ''}_${d.judul}`;
        }
        case 'updatedAt':
          return d.updatedAt || '';
        case 'judul':
          return d.judul;
        case 'formatFile':
          return d.formatFile;
      }
    },
  });

  const openAddModal = () => {
    const defaultVisibility: DocumentVisibility =
      role === 'admin'
        ? 'Khusus Dai'
        : role === 'admin_muslimah'
          ? 'Khusus Daiyah'
          : 'Internal Dai & Daiyah';
    const firstCat = orderedCategories[0]?.nama || 'Panduan Pelaporan';
    setDocFormError('');
    setUploadFile(null);
    setSourceMode('upload');
    setEditing({
      id: `DOC-${Date.now().toString().slice(-5)}`,
      judul: '',
      kategori: firstCat,
      deskripsi: '',
      nomorDokumen: '',
      visibility: defaultVisibility,
      fileUrl: '',
      formatFile: 'PDF',
      ukuranFile: '',
      updatedAt: new Date().toISOString().slice(0, 10),
      diunggahOleh: currentUser.namaLengkap,
      diunggahOlehRole: role,
    });
  };

  const openEditModal = (doc: DocumentItem) => {
    setDocFormError('');
    setUploadFile(null);
    setSourceMode(String(doc.formatFile || '').toUpperCase() === 'LINK' ? 'link' : 'upload');
    setEditing({ ...doc });
  };

  const handleSelectUploadFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    setDocFormError('');
    const file = e.target.files?.[0];
    if (!file) return;
    const ext = (file.name.split('.').pop() || '').toLowerCase();
    const mime = (file.type || '').toLowerCase();
    const isPdf = ext === 'pdf' || mime === 'application/pdf';
    const isJpg = ext === 'jpg' || ext === 'jpeg' || mime === 'image/jpeg';
    const isPng = ext === 'png' || mime === 'image/png';
    if (!isPdf && !isJpg && !isPng) {
      setDocFormError('Format berkas hanya boleh PDF, JPG, atau PNG.');
      e.target.value = '';
      return;
    }
    if (file.size > MAX_DOC_UPLOAD_BYTES) {
      setDocFormError('Ukuran berkas maksimal 10 MB.');
      e.target.value = '';
      return;
    }
    const format: 'PDF' | 'JPG' | 'PNG' = isPdf ? 'PDF' : isPng ? 'PNG' : 'JPG';
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result || '');
      setUploadFile({
        name: file.name,
        mimeType: file.type || (isPdf ? 'application/pdf' : isPng ? 'image/png' : 'image/jpeg'),
        dataUrl,
        size: file.size,
        format,
      });
      setEditing((prev) =>
        prev
          ? {
              ...prev,
              formatFile: format,
              ukuranFile: formatBytesLabel(file.size),
            }
          : prev
      );
    };
    reader.readAsDataURL(file);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    setDocFormError('');

    if (!editing.judul.trim()) {
      setDocFormError('Judul dokumen wajib diisi.');
      return;
    }
    if (!editing.kategori.trim()) {
      setDocFormError('Kategori dokumen wajib dipilih.');
      return;
    }

    // Enforce visibility on client as well as server
    const finalVisibility: DocumentVisibility =
      role === 'admin'
        ? 'Khusus Dai'
        : role === 'admin_muslimah'
          ? 'Khusus Daiyah'
          : editing.visibility;

    if (sourceMode === 'link') {
      const url = editing.fileUrl.trim();
      if (!url || !/^https?:\/\//i.test(url)) {
        setDocFormError('Masukkan tautan (Link) yang valid diawali https:// atau http://');
        return;
      }
    } else {
      // Upload mode: either a new file OR an existing PDF/JPG/PNG URL when editing
      const existingUrl = editing.fileUrl.trim();
      if (!uploadFile && !existingUrl) {
        setDocFormError('Pilih berkas PDF, JPG, atau PNG untuk diunggah, atau gunakan tab Tautan (Link).');
        return;
      }
    }

    const nextDoc: DocumentItem = {
      ...editing,
      judul: editing.judul.trim(),
      deskripsi: editing.deskripsi.trim(),
      kategori: editing.kategori.trim(),
      visibility: finalVisibility,
      formatFile:
        sourceMode === 'link'
          ? 'LINK'
          : uploadFile
            ? uploadFile.format
            : (['PDF', 'JPG', 'PNG'].includes(String(editing.formatFile).toUpperCase())
                ? (String(editing.formatFile).toUpperCase() as 'PDF' | 'JPG' | 'PNG')
                : 'PDF'),
      ukuranFile:
        sourceMode === 'link'
          ? 'Tautan'
          : uploadFile
            ? formatBytesLabel(uploadFile.size)
            : editing.ukuranFile || 'Berkas',
      updatedAt: new Date().toISOString().slice(0, 10),
      diunggahOleh: currentUser.namaLengkap,
      diunggahOlehRole: role,
    };

    setDocSaveState('saving');
    try {
      const res = await onSaveDocument(
        nextDoc,
        sourceMode === 'upload' && uploadFile
          ? { name: uploadFile.name, mimeType: uploadFile.mimeType, dataUrl: uploadFile.dataUrl }
          : undefined
      );
      if (!res.ok) {
        setDocSaveState('idle');
        setDocFormError(res.error || 'Gagal menyimpan dokumen ke server.');
        return;
      }
      setDocSaveState('saved');
      window.setTimeout(() => {
        setDocSaveState('idle');
        setEditing(null);
        setUploadFile(null);
      }, 420);
      onToast('Dokumen berhasil disimpan.');
    } catch {
      setDocSaveState('idle');
      setDocFormError('Terjadi kendala saat menyimpan dokumen.');
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeletingDoc(true);
    try {
      await onDeleteDocument(deleteTarget.id);
      onToast(`Dokumen "${deleteTarget.judul}" berhasil dihapus.`);
      setDeleteTarget(null);
    } finally {
      setIsDeletingDoc(false);
    }
  };

  // Category manager helpers
  const openCategoryManager = () => {
    const cloned = orderedCategories.map((c, idx) => ({ ...c, urutan: idx + 1 }));
    const orig: Record<string, string> = {};
    cloned.forEach((c) => {
      orig[c.id] = c.nama;
    });
    setCatDraft(cloned);
    setCatOriginalNames(orig);
    setNewCatName('');
    setNewCatDesc('');
    setCatModalOpen(true);
  };

  const handleAddCatDraft = () => {
    const name = newCatName.trim();
    if (!name) return;
    if (catDraft.some((c) => c.nama.toLowerCase() === name.toLowerCase())) {
      onToast('Nama kategori sudah ada.');
      return;
    }
    setCatDraft((prev) => [
      ...prev,
      {
        id: `CAT-${Date.now().toString().slice(-5)}`,
        nama: name,
        deskripsi: newCatDesc.trim(),
        urutan: prev.length + 1,
      },
    ]);
    setNewCatName('');
    setNewCatDesc('');
  };

  const handleMoveCat = (idx: number, dir: -1 | 1) => {
    setCatDraft((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(target, 0, item);
      return next.map((c, i) => ({ ...c, urutan: i + 1 }));
    });
  };

  const handleSaveCategoriesModal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!onSaveCategories) return;
    const cleaned = catDraft
      .map((c, idx) => ({ ...c, nama: c.nama.trim(), deskripsi: (c.deskripsi || '').trim(), urutan: idx + 1 }))
      .filter((c) => c.nama.length > 0);
    if (cleaned.length === 0) {
      onToast('Minimal harus ada 1 kategori dokumen.');
      return;
    }
    const renamedMap: Record<string, string> = {};
    cleaned.forEach((c) => {
      const prevName = catOriginalNames[c.id];
      if (prevName && prevName !== c.nama) {
        renamedMap[prevName] = c.nama;
      }
    });
    setCatSaveState('saving');
    try {
      const res = await onSaveCategories(cleaned, renamedMap);
      if (!res.ok) {
        setCatSaveState('idle');
        onToast(res.error || 'Gagal menyimpan kategori dokumen.');
        return;
      }
      setCatSaveState('saved');
      window.setTimeout(() => {
        setCatSaveState('idle');
        setCatModalOpen(false);
      }, 400);
      onToast('Daftar & urutan kategori dokumen tersimpan.');
    } catch {
      setCatSaveState('idle');
      onToast('Terjadi kendala saat menyimpan kategori.');
    }
  };

  // Group paginated docs by category order when viewing All categories + default order
  const groupedDocs = useMemo(() => {
    const items = docTable.paginatedItems;
    if (catFilter !== 'Semua' || docTable.sortKey !== 'urutanKategori') {
      return null;
    }
    const groups = new Map<string, DocumentItem[]>();
    orderedCategories.forEach((c) => groups.set(c.nama, []));
    items.forEach((d) => {
      const matchedCat = orderedCategories.find(
        (c) => c.nama.toLowerCase() === (d.kategori || '').toLowerCase()
      );
      const key = matchedCat ? matchedCat.nama : d.kategori || 'Lainnya';
      const arr = groups.get(key) || [];
      arr.push(d);
      groups.set(key, arr);
    });
    return Array.from(groups.entries()).filter(([, arr]) => arr.length > 0);
  }, [docTable.paginatedItems, docTable.sortKey, catFilter, orderedCategories]);

  if (subTab === 'narahubung' && contacts && onSaveContact) {
    return (
      <div className="space-y-4">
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
            className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
            style={{ backgroundColor: 'transparent', color: 'var(--text-secondary)' }}
          >
            Dokumen &amp; Panduan ({roleScopedDocs.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('narahubung')}
            className="rounded-lg px-3.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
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
          onDeleteContact={onDeleteContact}
          onReorderContacts={onReorderContacts}
          onToast={onToast}
        />
      </div>
    );
  }

  const renderDocCard = (doc: DocumentItem) => {
    const urls = getDocumentUrls(doc);
    const editable = canEditDoc(doc);
    const FormatIcon = urls.isImage ? FileImage : urls.isLink ? Link2 : FileText;
    const formatLabel = urls.isImage
      ? String(doc.formatFile || 'JPG').toUpperCase()
      : urls.isLink
        ? 'LINK'
        : 'PDF';

    return (
      <div
        key={doc.id}
        className="surface-card p-4 flex flex-col justify-between gap-3 transition-colors"
      >
        <div className="min-w-0">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-center gap-2 min-w-0">
              <div
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                }}
              >
                <FormatIcon className="h-4 w-4" />
              </div>
              <div className="min-w-0">
                <div
                  className="text-[11px] font-medium truncate"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {doc.kategori} · {getVisibilityShortLabel(doc.visibility)}
                </div>
                <h3
                  className="text-sm font-bold leading-snug line-clamp-2"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {doc.judul}
                </h3>
              </div>
            </div>
            <span
              className="shrink-0 font-mono-code text-[11px] font-semibold tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {formatLabel}
            </span>
          </div>
          {doc.deskripsi && (
            <p
              className="mt-2 text-xs leading-relaxed line-clamp-2"
              style={{ color: 'var(--text-secondary)' }}
            >
              {doc.deskripsi}
            </p>
          )}
        </div>

        <div
          className="pt-2.5 border-t flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <span
            className="text-[11px] truncate min-w-0"
            style={{ color: 'var(--text-muted)' }}
          >
            {doc.nomorDokumen ? `${doc.nomorDokumen} · ` : ''}
            {formatDateId(doc.updatedAt)}
            {doc.ukuranFile && doc.ukuranFile !== 'Tautan' ? ` · ${doc.ukuranFile}` : ''}
          </span>

          <div className="flex items-center gap-1.5 shrink-0">
            {editable && (
              <>
                <button
                  type="button"
                  onClick={() => openEditModal(doc)}
                  className="p-1.5 rounded-lg border cursor-pointer transition-colors hover:opacity-80"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  title="Edit Dokumen"
                >
                  <Edit3 className="h-3.5 w-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => setDeleteTarget(doc)}
                  className="p-1.5 rounded-lg border cursor-pointer text-red-600 dark:text-red-400 transition-colors hover:opacity-80"
                  style={{ borderColor: 'var(--border-subtle)' }}
                  title="Hapus Dokumen"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </>
            )}
            <button
              type="button"
              onClick={() => {
                setPreviewImgFallback(false);
                setPreviewDoc(doc);
              }}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors hover:opacity-85"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--text-primary)',
              }}
            >
              <Eye className="h-3.5 w-3.5" />
              <span>Pratinjau</span>
            </button>
            <a
              href={urls.isLink ? urls.previewUrl : urls.downloadUrl}
              target="_blank"
              rel="noopener noreferrer"
              download={!urls.isLink && !urls.isDrive ? doc.judul : undefined}
              className="btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold whitespace-nowrap"
            >
              {urls.isLink ? (
                <>
                  <ExternalLink className="h-3.5 w-3.5" />
                  <span>Buka</span>
                </>
              ) : (
                <>
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh</span>
                </>
              )}
            </a>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Dokumen &amp; Informasi Resmi
            </h1>
            {contacts && onSaveContact && (
              <div
                className="inline-flex items-center gap-1 p-0.5 rounded-lg border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => setSubTab('dokumen')}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'var(--accent-primary)', color: '#ffffff' }}
                >
                  Dokumen ({roleScopedDocs.length})
                </button>
                <button
                  type="button"
                  onClick={() => setSubTab('narahubung')}
                  className="rounded-md px-2.5 py-1 text-[11px] font-semibold cursor-pointer whitespace-nowrap"
                  style={{ backgroundColor: 'transparent', color: 'var(--text-secondary)' }}
                >
                  Narahubung ({contacts.length})
                </button>
              </div>
            )}
          </div>
          <p className="mt-0.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
            Pratinjau dan unduh dokumen PDF, gambar (JPG/PNG), dan tautan resmi sesuai kategori.
          </p>
        </div>

        {canManage && (
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {onSaveCategories && (
              <button
                type="button"
                onClick={openCategoryManager}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <FolderCog className="h-3.5 w-3.5" />
                <span>Kelola Kategori</span>
              </button>
            )}
            <button
              type="button"
              onClick={openAddModal}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
            >
              <Plus className="h-4 w-4" />
              <span>Tambah Dokumen</span>
            </button>
          </div>
        )}
      </div>

      {/* Navigasi Cepat Kategori Terurut */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        <button
          type="button"
          onClick={() => setCatFilter('Semua')}
          className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
          style={{
            backgroundColor: catFilter === 'Semua' ? 'var(--accent-primary)' : 'var(--bg-surface)',
            borderColor: catFilter === 'Semua' ? 'var(--accent-primary)' : 'var(--border-subtle)',
            color: catFilter === 'Semua' ? '#ffffff' : 'var(--text-secondary)',
          }}
        >
          Semua <span className="ml-1 opacity-80 tabular-nums">{roleScopedDocs.length}</span>
        </button>
        {orderedCategories.map((cat) => {
          const active = catFilter.toLowerCase() === cat.nama.toLowerCase();
          const count = categoryCountMap.get(cat.nama.toLowerCase()) || 0;
          return (
            <button
              key={cat.id}
              type="button"
              onClick={() => setCatFilter(cat.nama)}
              className="shrink-0 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer transition-colors"
              style={{
                backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface)',
                borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                color: active ? '#ffffff' : 'var(--text-secondary)',
              }}
            >
              {cat.nama} <span className="ml-1 opacity-80 tabular-nums">{count}</span>
            </button>
          );
        })}
      </div>

      {/* Baris Filter Terpadu Dokumen */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari judul, kategori, nomor, atau deskripsi..."
        fields={[
          {
            type: 'segmented',
            id: 'doc-format',
            label: 'Format',
            value: formatFilter,
            defaultValue: 'Semua',
            placement: 'inline',
            options: [
              { value: 'Semua', label: 'Semua' },
              { value: 'PDF', label: 'PDF' },
              { value: 'GAMBAR', label: 'JPG/PNG' },
              { value: 'LINK', label: 'Link' },
            ],
            onChange: (v) => setFormatFilter(v as 'Semua' | 'PDF' | 'GAMBAR' | 'LINK'),
          },
          {
            type: 'select',
            id: 'doc-cat',
            label: 'Kategori Dokumen',
            value: catFilter,
            defaultValue: 'Semua',
            placement: 'popover',
            options: [
              { value: 'Semua', label: 'Semua Kategori' },
              ...orderedCategories.map((cat) => ({
                value: cat.nama,
                label: `${cat.urutan}. ${cat.nama}`,
              })),
            ],
            onChange: setCatFilter,
          },
          ...(canManage
            ? [
                {
                  type: 'select' as const,
                  id: 'doc-vis',
                  label: 'Target Tampil (Visibilitas)',
                  value: visFilter,
                  defaultValue: 'Semua',
                  placement: 'popover' as const,
                  options: [
                    { value: 'Semua', label: 'Semua Target' },
                    { value: 'Internal Dai & Daiyah', label: 'Dai & Daiyah (Keduanya)' },
                    ...(role !== 'admin_muslimah' ? [{ value: 'Khusus Dai', label: 'Khusus Dai' }] : []),
                    ...(role !== 'admin' ? [{ value: 'Khusus Daiyah', label: 'Khusus Daiyah' }] : []),
                    { value: 'Publik', label: 'Publik' },
                    { value: 'Khusus Admin', label: 'Khusus Admin' },
                  ],
                  onChange: (v: string) => setVisFilter(v as 'Semua' | DocumentVisibility),
                },
              ]
            : []),
        ]}
        sort={{
          options: [
            { value: 'urutanKategori', label: 'Urutan Kategori' },
            { value: 'updatedAt', label: 'Terbaru' },
            { value: 'judul', label: 'Judul A-Z' },
            { value: 'formatFile', label: 'Format' },
          ],
          sortKey: docTable.sortKey,
          sortDir: docTable.sortDir,
          onChangeKey: (k) => docTable.setSort(k as DocSortKey, k === 'updatedAt' ? 'desc' : 'asc'),
          onToggleDir: () => docTable.toggleSort(docTable.sortKey),
        }}
        resultCount={visibleDocs.length}
        totalCount={roleScopedDocs.length}
        resultLabel="dokumen"
        onResetAll={() => {
          setSearch('');
          setCatFilter('Semua');
          setVisFilter('Semua');
          setFormatFilter('Semua');
        }}
      />

      {isLoading && docTable.paginatedItems.length === 0 ? (
        <CardGridSkeleton count={4} gridClassName="grid-cols-1 md:grid-cols-2" />
      ) : docTable.totalItems === 0 ? (
        <div className="surface-card p-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
          Tidak ada dokumen yang sesuai filter saat ini.
        </div>
      ) : groupedDocs ? (
        <div className="space-y-5">
          {groupedDocs.map(([catName, items]) => {
            const catMeta = orderedCategories.find((c) => c.nama === catName);
            return (
              <section key={catName} className="space-y-2.5">
                <div className="flex items-baseline justify-between gap-2 px-0.5">
                  <div className="flex items-baseline gap-2 min-w-0">
                    <h2 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {catName}
                    </h2>
                    {catMeta?.deskripsi && (
                      <span className="hidden sm:inline text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                        · {catMeta.deskripsi}
                      </span>
                    )}
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                    {items.length} dokumen
                  </span>
                </div>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  {items.map((doc) => renderDocCard(doc))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {docTable.paginatedItems.map((doc) => renderDocCard(doc))}
        </div>
      )}

      {docTable.totalPages > 1 && (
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
      )}

      {/* Modal Tambah / Edit Dokumen */}
      <AppModal
        open={Boolean(editing)}
        onClose={() => {
          setEditing(null);
          setUploadFile(null);
          setDocFormError('');
        }}
        maxWidthClass="max-w-lg"
        title={editing && documents.some((d) => d.id === editing.id) ? 'Edit Dokumen' : 'Tambah Dokumen Baru'}
        onSubmit={handleSave}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => {
                setEditing(null);
                setUploadFile(null);
                setDocFormError('');
              }}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={docSaveState}
              label="Simpan Dokumen"
              savingLabel="Mengunggah..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        {editing && (
          <div className="space-y-3 text-xs">
            {docFormError && (
              <div
                className="rounded-xl border px-3 py-2 text-xs font-medium"
                style={{
                  borderColor: 'var(--status-danger)',
                  backgroundColor: 'rgba(220, 38, 38, 0.08)',
                  color: 'var(--status-danger)',
                }}
              >
                {docFormError}
              </div>
            )}

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Judul Dokumen *
              </label>
              <input
                type="text"
                required
                value={editing.judul}
                onChange={(e) => setEditing({ ...editing, judul: e.target.value })}
                placeholder="Contoh: Panduan Pelaporan Kinerja 2026"
                className="input-field w-full px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Kategori Dokumen *
                </label>
                <select
                  required
                  value={editing.kategori}
                  onChange={(e) => setEditing({ ...editing, kategori: e.target.value })}
                  className="input-field w-full px-3 py-2"
                >
                  {orderedCategories.map((cat) => (
                    <option key={cat.id} value={cat.nama}>
                      {cat.urutan}. {cat.nama}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor Dokumen (Opsional)
                </label>
                <input
                  type="text"
                  value={editing.nomorDokumen || ''}
                  onChange={(e) => setEditing({ ...editing, nomorDokumen: e.target.value })}
                  placeholder="Contoh: SK-LD/012/2026"
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>

            {/* Pengaturan Tampil Sesuai Peran */}
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Tampilkan Dokumen Untuk
              </label>
              {role === 'super_admin' ? (
                <div className="grid grid-cols-2 gap-1.5">
                  {(
                    [
                      { value: 'Internal Dai & Daiyah', label: 'Dai & Daiyah (Keduanya)' },
                      { value: 'Khusus Dai', label: 'Khusus Dai Saja' },
                      { value: 'Khusus Daiyah', label: 'Khusus Daiyah Saja' },
                      { value: 'Publik', label: 'Publik (Umum)' },
                    ] as Array<{ value: DocumentVisibility; label: string }>
                  ).map((opt) => {
                    const active = editing.visibility === opt.value;
                    return (
                      <button
                        key={opt.value}
                        type="button"
                        onClick={() => setEditing({ ...editing, visibility: opt.value })}
                        className="rounded-lg border px-3 py-2 text-left text-xs font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                          borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: active ? '#ffffff' : 'var(--text-primary)',
                        }}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              ) : (
                <div
                  className="flex items-center gap-2 rounded-xl border px-3 py-2 text-xs font-medium"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <span>
                    {role === 'admin'
                      ? 'Otomatis hanya tampil untuk Dai (Ikhwan).'
                      : 'Otomatis hanya tampil untuk Daiyah (Akhwat).'}
                  </span>
                </div>
              )}
            </div>

            {/* Sumber Dokumen: Upload PDF/JPG/PNG atau Link */}
            <div className="space-y-2">
              <label className="block font-semibold" style={{ color: 'var(--text-primary)' }}>
                Jenis Dokumen (PDF, JPG/PNG, atau Link) *
              </label>
              <div
                className="grid grid-cols-2 gap-1 p-1 rounded-xl border"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('upload');
                    setDocFormError('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: sourceMode === 'upload' ? 'var(--accent-primary)' : 'transparent',
                    color: sourceMode === 'upload' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Unggah PDF / JPG / PNG</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSourceMode('link');
                    setUploadFile(null);
                    setDocFormError('');
                  }}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-semibold cursor-pointer"
                  style={{
                    backgroundColor: sourceMode === 'link' ? 'var(--accent-primary)' : 'transparent',
                    color: sourceMode === 'link' ? '#ffffff' : 'var(--text-secondary)',
                  }}
                >
                  <Link2 className="h-3.5 w-3.5" />
                  <span>Tautan (Link)</span>
                </button>
              </div>

              {sourceMode === 'upload' ? (
                <div
                  className="rounded-xl border border-dashed p-3.5 space-y-2"
                  style={{
                    borderColor: 'var(--border-strong)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <input
                    type="file"
                    accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png"
                    onChange={handleSelectUploadFile}
                    className="block w-full text-xs cursor-pointer file:mr-3 file:rounded-lg file:border-0 file:px-3 file:py-1.5 file:text-xs file:font-semibold file:cursor-pointer"
                    style={{ color: 'var(--text-secondary)' }}
                  />
                  {uploadFile ? (
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                      Siap diunggah: {uploadFile.name} ({uploadFile.format} · {formatBytesLabel(uploadFile.size)})
                    </div>
                  ) : editing.fileUrl ? (
                    <div className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                      Berkas tersimpan saat ini ({editing.formatFile}): {editing.fileUrl}
                    </div>
                  ) : (
                    <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Hanya menerima berkas PDF, JPG, atau PNG (maks. 10 MB). Berkas otomatis tersimpan di Google Drive.
                    </div>
                  )}
                </div>
              ) : (
                <div>
                  <input
                    type="url"
                    required={sourceMode === 'link'}
                    value={editing.fileUrl}
                    onChange={(e) => setEditing({ ...editing, fileUrl: e.target.value, formatFile: 'LINK' })}
                    placeholder="https://drive.google.com/... atau https://..."
                    className="input-field w-full px-3 py-2"
                  />
                  <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Mendukung tautan Google Drive, formulir online, atau halaman informasi resmi.
                  </p>
                </div>
              )}
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Deskripsi Ringkas *
              </label>
              <textarea
                rows={2}
                required
                value={editing.deskripsi}
                onChange={(e) => setEditing({ ...editing, deskripsi: e.target.value })}
                placeholder="Penjelasan singkat isi dokumen..."
                className="input-field w-full px-3 py-2"
              />
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal Kelola Kategori Dokumen (Tambah / Edit / Hapus / Urutkan) */}
      <AppModal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        maxWidthClass="max-w-lg"
        title="Kelola Kategori Dokumen"
        onSubmit={handleSaveCategoriesModal}
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setCatModalOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={catSaveState}
              label="Simpan Urutan & Kategori"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        }
      >
        <div className="space-y-3 text-xs">
          <div
            className="rounded-xl border p-3 space-y-2"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Tambah Kategori Baru
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
              <input
                type="text"
                value={newCatName}
                onChange={(e) => setNewCatName(e.target.value)}
                placeholder="Nama kategori..."
                className="input-field px-2.5 py-1.5"
              />
              <input
                type="text"
                value={newCatDesc}
                onChange={(e) => setNewCatDesc(e.target.value)}
                placeholder="Keterangan singkat (opsional)"
                className="input-field px-2.5 py-1.5"
              />
              <button
                type="button"
                onClick={handleAddCatDraft}
                className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                + Tambah
              </button>
            </div>
          </div>

          <div className="space-y-2 max-h-72 overflow-y-auto pr-0.5">
            {catDraft.map((cat, idx) => (
              <div
                key={cat.id}
                className="flex items-center gap-2 rounded-xl border p-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                <span
                  className="w-6 text-center font-mono-code font-bold tabular-nums shrink-0"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {idx + 1}
                </span>
                <div className="flex-1 min-w-0 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  <input
                    type="text"
                    value={cat.nama}
                    onChange={(e) =>
                      setCatDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, nama: e.target.value } : item))
                      )
                    }
                    className="input-field px-2 py-1 text-xs font-semibold"
                  />
                  <input
                    type="text"
                    value={cat.deskripsi || ''}
                    onChange={(e) =>
                      setCatDraft((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, deskripsi: e.target.value } : item))
                      )
                    }
                    placeholder="Deskripsi opsional"
                    className="input-field px-2 py-1 text-xs"
                  />
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => handleMoveCat(idx, -1)}
                    className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-30"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    title="Naikkan Urutan"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === catDraft.length - 1}
                    onClick={() => handleMoveCat(idx, 1)}
                    className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-30"
                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    title="Turunkan Urutan"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={catDraft.length <= 1}
                    onClick={() =>
                      setCatDraft((prev) =>
                        prev.filter((_, i) => i !== idx).map((c, i) => ({ ...c, urutan: i + 1 }))
                      )
                    }
                    className="p-1.5 rounded-lg border cursor-pointer text-red-600 dark:text-red-400 disabled:opacity-30"
                    style={{ borderColor: 'var(--border-subtle)' }}
                    title="Hapus Kategori"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Mengubah nama kategori akan otomatis memperbarui kategori pada seluruh dokumen terkait.
          </p>
        </div>
      </AppModal>

      {/* Modal Pratinjau Dokumen (PDF, JPG/PNG, Link) */}
      <AppModal
        open={Boolean(previewDoc)}
        onClose={() => setPreviewDoc(null)}
        maxWidthClass="max-w-4xl"
        title={previewDoc ? previewDoc.judul : 'Pratinjau Dokumen'}
        footer={
          previewDoc ? (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {previewDoc.kategori} · {getVisibilityShortLabel(previewDoc.visibility)} · {formatDateId(previewDoc.updatedAt)}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPreviewDoc(null)}
                  className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
                >
                  Tutup
                </button>
                {(() => {
                  const urls = getDocumentUrls(previewDoc);
                  return (
                    <>
                      <a
                        href={previewDoc.fileUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-primary)',
                        }}
                      >
                        <ExternalLink className="h-3.5 w-3.5" />
                        <span>Buka Tab Baru</span>
                      </a>
                      {!urls.isLink && (
                        <a
                          href={urls.downloadUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          download={!urls.isDrive ? previewDoc.judul : undefined}
                          className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>Unduh Berkas</span>
                        </a>
                      )}
                    </>
                  );
                })()}
              </div>
            </div>
          ) : null
        }
      >
        {previewDoc && (() => {
          const urls = getDocumentUrls(previewDoc);
          if (urls.isImage && urls.imagePreviewUrl && !previewImgFallback) {
            return (
              <div
                className="rounded-xl border overflow-hidden flex items-center justify-center p-2 max-h-[70vh]"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <img
                  src={urls.imagePreviewUrl}
                  alt={previewDoc.judul}
                  referrerPolicy="no-referrer"
                  onError={() => setPreviewImgFallback(true)}
                  className="max-h-[66vh] w-auto max-w-full object-contain rounded-lg"
                />
              </div>
            );
          }
          if (urls.isPdf || urls.isDrive) {
            return (
              <div
                className="rounded-xl border overflow-hidden"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <iframe
                  src={urls.previewUrl}
                  title={previewDoc.judul}
                  className="w-full h-[65vh] border-0"
                  allow="autoplay"
                />
              </div>
            );
          }
          return (
            <div
              className="rounded-xl border p-5 space-y-3 text-xs"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <div className="flex items-center gap-2 font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
                <Link2 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span>Tautan Eksternal</span>
              </div>
              {previewDoc.deskripsi && (
                <p style={{ color: 'var(--text-secondary)' }}>{previewDoc.deskripsi}</p>
              )}
              <div
                className="rounded-lg border px-3 py-2 font-mono-code text-[11px] break-all"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {previewDoc.fileUrl}
              </div>
              <a
                href={previewDoc.fileUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span>Buka Tautan Sekarang</span>
              </a>
            </div>
          );
        })()}
      </AppModal>

      {/* Modal Konfirmasi Hapus Dokumen */}
      <AppModal
        open={Boolean(deleteTarget)}
        onClose={() => !isDeletingDoc && setDeleteTarget(null)}
        maxWidthClass="max-w-sm"
        title="Hapus Dokumen?"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              disabled={isDeletingDoc}
              onClick={() => setDeleteTarget(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={isDeletingDoc}
              onClick={handleConfirmDelete}
              className="rounded-xl px-4 py-2 text-xs font-semibold text-white cursor-pointer disabled:opacity-50"
              style={{ backgroundColor: 'var(--status-danger)' }}
            >
              {isDeletingDoc ? 'Menghapus...' : 'Ya, Hapus'}
            </button>
          </div>
        }
      >
        {deleteTarget && (
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Dokumen <strong style={{ color: 'var(--text-primary)' }}>{deleteTarget.judul}</strong> akan dihapus permanen dari daftar dokumen.
          </p>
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
  onDeleteContact?: (contactId: string) => Promise<void>;
  onReorderContacts?: (orderedContacts: ContactPerson[]) => Promise<void>;
  onToast: (msg: string) => void;
}

const DEFAULT_CONTACT_CATEGORIES = [
  'Lajnah Dai Pusat',
  'Divisi Muslimah',
  'Kafalah & Keuangan',
  'Pelaporan & Administrasi',
  'Layanan Teknis',
];

function getContactCategoryName(c: ContactPerson): string {
  return String(c.kategori || c.divisi || 'Umum').trim() || 'Umum';
}

export const ContactsModuleView: React.FC<ContactsModuleProps> = ({
  role,
  contacts,
  isLoading = false,
  onSaveContact,
  onDeleteContact,
  onReorderContacts,
  onToast,
}) => {
  const canEdit = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const isSuperAdmin = role === 'super_admin';

  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('Semua');
  const [cakupanFilter, setCakupanFilter] = useState<'Semua' | ContactPerson['cakupan']>('Semua');
  const [editing, setEditing] = useState<ContactPerson | null>(null);
  const [customCategoryInput, setCustomCategoryInput] = useState('');
  const [useNewCategory, setUseNewCategory] = useState(false);
  const [contactSaveState, setContactSaveState] = useState<SaveVisualState>('idle');
  const [deletingContact, setDeletingContact] = useState<ContactPerson | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  // Kumpulkan semua kategori beserta urutan kategorinya
  const allCategoryMeta = useMemo(() => {
    const map = new Map<string, { name: string; minCatOrder: number; firstSeenIdx: number }>();
    contacts.forEach((c, idx) => {
      const name = getContactCategoryName(c);
      const key = name.toLowerCase();
      const catOrd = typeof c.urutanKategori === 'number' && c.urutanKategori > 0 ? c.urutanKategori : 9999;
      const existing = map.get(key);
      if (!existing) {
        map.set(key, { name, minCatOrder: catOrd, firstSeenIdx: idx });
      } else if (catOrd < existing.minCatOrder) {
        existing.minCatOrder = catOrd;
      }
    });
    return Array.from(map.values()).sort((a, b) => {
      if (a.minCatOrder !== b.minCatOrder) return a.minCatOrder - b.minCatOrder;
      return a.firstSeenIdx - b.firstSeenIdx;
    });
  }, [contacts]);

  const existingCategoryNames = useMemo(() => {
    const list: string[] = [];
    const seen = new Set<string>();
    allCategoryMeta.forEach((m) => {
      const k = m.name.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(m.name);
      }
    });
    DEFAULT_CONTACT_CATEGORIES.forEach((def) => {
      const k = def.toLowerCase();
      if (!seen.has(k)) {
        seen.add(k);
        list.push(def);
      }
    });
    return list;
  }, [allCategoryMeta]);

  const visibleContacts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return contacts.filter((c) => {
      if (role === 'dai' && c.cakupan === 'Khusus Daiyah (Akhwat)') return false;
      if (role === 'daiyah' && c.cakupan === 'Khusus Dai (Ikhwan)') return false;
      const catName = getContactCategoryName(c);
      if (categoryFilter !== 'Semua' && catName.toLowerCase() !== categoryFilter.toLowerCase()) return false;
      if (cakupanFilter !== 'Semua' && c.cakupan !== cakupanFilter) return false;
      if (
        q &&
        !c.nama.toLowerCase().includes(q) &&
        !(c.jabatan || '').toLowerCase().includes(q) &&
        !catName.toLowerCase().includes(q) &&
        !(c.divisi || '').toLowerCase().includes(q) &&
        !c.whatsapp.includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [contacts, role, categoryFilter, cakupanFilter, search]);

  // Kelompokkan berdasarkan kategori sesuai urutanKategori lalu urutan item
  const groupedContacts = useMemo(() => {
    const catRankMap = new Map<string, number>();
    allCategoryMeta.forEach((m, idx) => catRankMap.set(m.name.toLowerCase(), idx + 1));

    const groupsMap = new Map<string, { category: string; order: number; items: ContactPerson[] }>();
    visibleContacts.forEach((c) => {
      const catName = getContactCategoryName(c);
      const key = catName.toLowerCase();
      const group = groupsMap.get(key) || {
        category: catName,
        order: catRankMap.get(key) ?? 9999,
        items: [],
      };
      group.items.push(c);
      groupsMap.set(key, group);
    });

    const groups = Array.from(groupsMap.values()).sort((a, b) => a.order - b.order);
    groups.forEach((g) => {
      g.items.sort((a, b) => {
        const ua = typeof a.urutan === 'number' && a.urutan > 0 ? a.urutan : 9999;
        const ub = typeof b.urutan === 'number' && b.urutan > 0 ? b.urutan : 9999;
        if (ua !== ub) return ua - ub;
        return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
      });
    });
    return groups;
  }, [visibleContacts, allCategoryMeta]);

  const openAddModal = () => {
    const defaultCat = existingCategoryNames[0] || 'Lajnah Dai Pusat';
    setUseNewCategory(false);
    setCustomCategoryInput('');
    setEditing({
      id: `CNT-${Date.now().toString().slice(-5)}`,
      nama: '',
      kategori: defaultCat,
      jabatan: '',
      divisi: defaultCat,
      whatsapp: '',
      jamLayanan: 'Senin–Sabtu · 08.00–16.00 WITA',
      cakupan:
        role === 'admin_muslimah'
          ? 'Khusus Daiyah (Akhwat)'
          : role === 'admin'
            ? 'Khusus Dai (Ikhwan)'
            : 'Publik & Umum',
      publik: false,
      urutan: contacts.length + 1,
      urutanKategori: allCategoryMeta.length + 1,
    });
  };

  const openEditModal = (c: ContactPerson) => {
    const cat = getContactCategoryName(c);
    setUseNewCategory(false);
    setCustomCategoryInput('');
    setEditing({
      ...c,
      kategori: cat,
      divisi: c.divisi || cat,
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const finalCategory = (useNewCategory ? customCategoryInput : editing.kategori || '').trim() || 'Umum';
    const cleanName = editing.nama.trim();
    const cleanWa = normalizeWhatsApp(editing.whatsapp);
    if (!cleanName || !cleanWa) {
      onToast('Nama dan nomor WhatsApp narahubung wajib diisi.');
      return;
    }

    // Tentukan urutanKategori sesuai daftar kategori yang ada
    const catIdx = allCategoryMeta.findIndex((m) => m.name.toLowerCase() === finalCategory.toLowerCase());
    const urutanKategori = catIdx >= 0 ? catIdx + 1 : allCategoryMeta.length + 1;

    // Jika non-SuperAdmin mengedit kontak lama, pertahankan nilai publik aslinya
    const existingOld = contacts.find((c) => c.id === editing.id);
    const finalPublik = isSuperAdmin
      ? Boolean(editing.publik)
      : existingOld
        ? Boolean(existingOld.publik)
        : false;

    const sameCatItems = contacts.filter(
      (c) => c.id !== editing.id && getContactCategoryName(c).toLowerCase() === finalCategory.toLowerCase()
    );
    const finalUrutan =
      existingOld && getContactCategoryName(existingOld).toLowerCase() === finalCategory.toLowerCase()
        ? existingOld.urutan || sameCatItems.length + 1
        : sameCatItems.length + 1;

    setContactSaveState('saving');
    try {
      const waCheck = await validateWaNumberActive(cleanWa);
      if (!waCheck.okToProceed) {
        setContactSaveState('idle');
        onToast(`Nomor WhatsApp Narahubung tidak aktif: ${waCheck.message}`);
        return;
      }
      await onSaveContact({
        ...editing,
        nama: cleanName,
        kategori: finalCategory,
        divisi: finalCategory,
        jabatan: (editing.jabatan || '').trim(),
        whatsapp: cleanWa,
        jamLayanan: (editing.jamLayanan || '').trim(),
        publik: finalPublik,
        urutan: finalUrutan,
        urutanKategori,
      });
      setContactSaveState('saved');
      window.setTimeout(() => {
        setContactSaveState('idle');
        setEditing(null);
      }, 420);
      onToast('Narahubung berhasil disimpan.');
    } catch {
      setContactSaveState('idle');
    }
  };

  const persistOrderedContacts = async (nextList: ContactPerson[], msg: string) => {
    if (onReorderContacts) {
      await onReorderContacts(nextList);
    } else {
      for (const item of nextList) {
        await onSaveContact(item);
      }
    }
    onToast(msg);
  };

  const handleMoveCategory = async (categoryName: string, direction: -1 | 1) => {
    const names = allCategoryMeta.map((m) => m.name);
    const idx = names.findIndex((n) => n.toLowerCase() === categoryName.toLowerCase());
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= names.length) return;

    const reorderedNames = [...names];
    const [moved] = reorderedNames.splice(idx, 1);
    reorderedNames.splice(targetIdx, 0, moved);

    const rankMap = new Map<string, number>();
    reorderedNames.forEach((n, i) => rankMap.set(n.toLowerCase(), i + 1));

    const updated = contacts.map((c) => {
      const cat = getContactCategoryName(c);
      return {
        ...c,
        kategori: cat,
        divisi: cat,
        urutanKategori: rankMap.get(cat.toLowerCase()) ?? 99,
      };
    });

    setBusyId(`cat:${categoryName}`);
    try {
      await persistOrderedContacts(updated, `Urutan kategori "${categoryName}" diperbarui.`);
    } finally {
      setBusyId(null);
    }
  };

  const handleMoveContactInCategory = async (
    categoryName: string,
    contactId: string,
    direction: -1 | 1
  ) => {
    const catKey = categoryName.toLowerCase();
    const catItems = contacts
      .filter((c) => getContactCategoryName(c).toLowerCase() === catKey)
      .sort((a, b) => {
        const ua = typeof a.urutan === 'number' && a.urutan > 0 ? a.urutan : 9999;
        const ub = typeof b.urutan === 'number' && b.urutan > 0 ? b.urutan : 9999;
        if (ua !== ub) return ua - ub;
        return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
      });

    const idx = catItems.findIndex((c) => c.id === contactId);
    const targetIdx = idx + direction;
    if (idx < 0 || targetIdx < 0 || targetIdx >= catItems.length) return;

    const reordered = [...catItems];
    const [moved] = reordered.splice(idx, 1);
    reordered.splice(targetIdx, 0, moved);

    const itemOrderMap = new Map<string, number>();
    reordered.forEach((c, i) => itemOrderMap.set(c.id, i + 1));

    const catRank =
      allCategoryMeta.findIndex((m) => m.name.toLowerCase() === catKey) + 1 || 1;

    const updated = contacts.map((c) => {
      if (!itemOrderMap.has(c.id)) return c;
      const cat = getContactCategoryName(c);
      return {
        ...c,
        kategori: cat,
        divisi: cat,
        urutan: itemOrderMap.get(c.id)!,
        urutanKategori: catRank,
      };
    });

    setBusyId(contactId);
    try {
      await persistOrderedContacts(updated, 'Urutan narahubung diperbarui.');
    } finally {
      setBusyId(null);
    }
  };

  const handleToggleLandingVisibility = async (c: ContactPerson) => {
    if (!isSuperAdmin) return;
    setBusyId(c.id);
    try {
      const cat = getContactCategoryName(c);
      await onSaveContact({
        ...c,
        kategori: cat,
        divisi: cat,
        publik: !c.publik,
      });
      onToast(
        !c.publik
          ? `"${c.nama}" ditampilkan di Landing Page.`
          : `"${c.nama}" disembunyikan dari Landing Page.`
      );
    } finally {
      setBusyId(null);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingContact || !onDeleteContact) return;
    setBusyId(deletingContact.id);
    try {
      await onDeleteContact(deletingContact.id);
      onToast(`Narahubung "${deletingContact.nama}" berhasil dihapus.`);
      setDeletingContact(null);
    } finally {
      setBusyId(null);
    }
  };

  const publicCount = contacts.filter((c) => c.publik).length;
  const isFiltered = Boolean(search.trim()) || categoryFilter !== 'Semua' || cakupanFilter !== 'Semua';

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Narahubung Resmi
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Daftar kontak layanan yang dikelompokkan berdasarkan kategori. Klik nomor atau tombol WhatsApp untuk menghubungi langsung.
          </p>
          {isSuperAdmin && (
            <p className="mt-1 text-xs font-medium" style={{ color: 'var(--accent-primary)' }}>
              {publicCount} dari {contacts.length} narahubung saat ini ditampilkan di Landing Page.
            </p>
          )}
        </div>
        {canEdit && (
          <button
            type="button"
            onClick={openAddModal}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap self-start"
          >
            <Plus className="h-4 w-4 shrink-0" />
            <span>Tambah Narahubung</span>
          </button>
        )}
      </div>

      {/* Baris Filter Terpadu Narahubung */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama, kategori, jabatan, atau nomor WA..."
        fields={[
          {
            type: 'select',
            id: 'cnt-kategori',
            label: 'Kategori',
            value: categoryFilter,
            defaultValue: 'Semua',
            placement: 'inline',
            options: [
              { value: 'Semua', label: 'Semua Kategori' },
              ...allCategoryMeta.map((m) => ({ value: m.name, label: m.name })),
            ],
            onChange: setCategoryFilter,
            minWidthClass: 'min-w-[165px]',
          },
          {
            type: 'select',
            id: 'cnt-cakupan',
            label: 'Cakupan',
            value: cakupanFilter,
            defaultValue: 'Semua',
            placement: 'inline',
            options: [
              { value: 'Semua', label: 'Semua Cakupan' },
              { value: 'Publik & Umum', label: 'Publik & Umum' },
              { value: 'Khusus Dai (Ikhwan)', label: 'Khusus Dai (Ikhwan)' },
              { value: 'Khusus Daiyah (Akhwat)', label: 'Khusus Daiyah (Akhwat)' },
              { value: 'Administrasi & Kafalah', label: 'Administrasi & Kafalah' },
            ],
            onChange: (v) => setCakupanFilter(v as 'Semua' | ContactPerson['cakupan']),
            minWidthClass: 'min-w-[165px]',
          },
        ]}
        resultCount={visibleContacts.length}
        totalCount={contacts.length}
        resultLabel="narahubung"
        onResetAll={() => {
          setSearch('');
          setCategoryFilter('Semua');
          setCakupanFilter('Semua');
        }}
      />

      {isLoading && contacts.length === 0 ? (
        <CardGridSkeleton count={4} gridClassName="grid-cols-1 md:grid-cols-2" />
      ) : groupedContacts.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Belum ada narahubung yang cocok
          </p>
          <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
            {canEdit
              ? 'Tambahkan narahubung baru agar Dai dan Daiyah mudah berkoordinasi.'
              : 'Belum ada data narahubung yang tersedia untuk filter ini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-6">
          {groupedContacts.map((group, gIdx) => (
            <section key={group.category} className="space-y-3">
              {/* Header Kategori + Kontrol Urutan Kategori */}
              <div
                className="flex flex-wrap items-center justify-between gap-2 pb-2 border-b"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    className="inline-flex h-6 min-w-6 items-center justify-center rounded-lg px-2 text-[11px] font-bold tabular-nums"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {gIdx + 1}
                  </span>
                  <h2
                    className="text-sm sm:text-base font-extrabold tracking-tight truncate"
                    style={{ color: 'var(--text-primary)' }}
                  >
                    {group.category}
                  </h2>
                  <span
                    className="text-[11px] font-semibold tabular-nums"
                    style={{ color: 'var(--text-muted)' }}
                  >
                    ({group.items.length} kontak)
                  </span>
                </div>

                {canEdit && !isFiltered && groupedContacts.length > 1 && (
                  <div className="flex items-center gap-1">
                    <span className="text-[11px] mr-1 hidden sm:inline" style={{ color: 'var(--text-muted)' }}>
                      Urutan kategori:
                    </span>
                    <button
                      type="button"
                      disabled={gIdx === 0 || busyId !== null}
                      onClick={() => handleMoveCategory(group.category, -1)}
                      className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      title="Naikkan urutan kategori"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={gIdx === groupedContacts.length - 1 || busyId !== null}
                      onClick={() => handleMoveCategory(group.category, 1)}
                      className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      title="Turunkan urutan kategori"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                  </div>
                )}
              </div>

              {/* Daftar Narahubung dalam Kategori */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                {group.items.map((c, cIdx) => {
                  const waHref = getWhatsAppUrl(
                    c.whatsapp,
                    `Assalamu'alaikum warahmatullahi wabarakatuh, saya ingin berkoordinasi melalui layanan SAPADAI.`
                  );
                  return (
                    <div
                      key={c.id}
                      className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5">
                              <h3
                                className="text-sm sm:text-base font-bold leading-snug"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {c.nama}
                              </h3>
                              {c.publik && (
                                <span
                                  className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10px] font-bold border"
                                  style={{
                                    backgroundColor: 'var(--status-success-bg)',
                                    borderColor: 'var(--status-success-border)',
                                    color: 'var(--status-success-text)',
                                  }}
                                >
                                  <Eye className="h-2.5 w-2.5" />
                                  <span>Landing Page</span>
                                </span>
                              )}
                            </div>
                            {c.jabatan && (
                              <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                                {c.jabatan}
                              </p>
                            )}
                          </div>

                          {canEdit && (
                            <div className="flex items-center gap-1 shrink-0">
                              {!isFiltered && group.items.length > 1 && (
                                <>
                                  <button
                                    type="button"
                                    disabled={cIdx === 0 || busyId !== null}
                                    onClick={() => handleMoveContactInCategory(group.category, c.id, -1)}
                                    className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                    title="Pindah ke atas"
                                  >
                                    <ArrowUp className="h-3.5 w-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    disabled={cIdx === group.items.length - 1 || busyId !== null}
                                    onClick={() => handleMoveContactInCategory(group.category, c.id, 1)}
                                    className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
                                    style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                    title="Pindah ke bawah"
                                  >
                                    <ArrowDown className="h-3.5 w-3.5" />
                                  </button>
                                </>
                              )}
                              <button
                                type="button"
                                onClick={() => openEditModal(c)}
                                className="p-1.5 rounded-lg border cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                                title="Edit Narahubung"
                              >
                                <Edit3 className="h-3.5 w-3.5" />
                              </button>
                              {onDeleteContact && (
                                <button
                                  type="button"
                                  onClick={() => setDeletingContact(c)}
                                  className="p-1.5 rounded-lg border cursor-pointer text-red-600"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                  title="Hapus Narahubung"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span>{c.cakupan}</span>
                          {c.jamLayanan && (
                            <>
                              <span>·</span>
                              <span>{c.jamLayanan}</span>
                            </>
                          )}
                        </div>

                        {isSuperAdmin && (
                          <div className="pt-1">
                            <button
                              type="button"
                              disabled={busyId === c.id}
                              onClick={() => handleToggleLandingVisibility(c)}
                              className="inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition hover:opacity-85 disabled:opacity-50"
                              style={{
                                borderColor: c.publik
                                  ? 'var(--status-success-border)'
                                  : 'var(--border-subtle)',
                                backgroundColor: c.publik
                                  ? 'var(--status-success-bg)'
                                  : 'var(--bg-surface-muted)',
                                color: c.publik
                                  ? 'var(--status-success-text)'
                                  : 'var(--text-secondary)',
                              }}
                            >
                              {c.publik ? (
                                <>
                                  <Check className="h-3 w-3 shrink-0" />
                                  <span>Tampil di Landing Page</span>
                                </>
                              ) : (
                                <>
                                  <Eye className="h-3 w-3 shrink-0" />
                                  <span>Tampilkan di Landing Page</span>
                                </>
                              )}
                            </button>
                          </div>
                        )}
                      </div>

                      <div
                        className="pt-3 border-t flex flex-wrap items-center justify-between gap-2.5"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="font-mono-code text-xs font-bold hover:underline underline-offset-2"
                          style={{ color: 'var(--accent-primary)' }}
                        >
                          {formatWhatsAppDisplay(c.whatsapp)}
                        </a>
                        <a
                          href={waHref}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                        >
                          <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                          <span>Chat WhatsApp</span>
                        </a>
                      </div>
                    </div>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Modal Tambah / Edit Narahubung */}
      <AppModal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        maxWidthClass="max-w-md"
        title={editing && contacts.some((x) => x.id === editing.id) ? 'Edit Narahubung' : 'Tambah Narahubung'}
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
          <div className="space-y-3.5 text-xs">
            {/* Kategori */}
            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Kategori <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => setUseNewCategory((prev) => !prev)}
                  className="text-[11px] font-semibold underline underline-offset-2 cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {useNewCategory ? 'Pilih kategori yang ada' : '+ Buat kategori baru'}
                </button>
              </div>
              {useNewCategory ? (
                <input
                  type="text"
                  required
                  value={customCategoryInput}
                  onChange={(e) => setCustomCategoryInput(e.target.value)}
                  placeholder="Contoh: Layanan Kafalah, Divisi Muslimah..."
                  className="input-field w-full px-3 py-2"
                />
              ) : (
                <select
                  value={editing.kategori || existingCategoryNames[0] || ''}
                  onChange={(e) =>
                    setEditing({ ...editing, kategori: e.target.value, divisi: e.target.value })
                  }
                  className="input-field w-full px-3 py-2"
                >
                  {existingCategoryNames.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              )}
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Narahubung <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                required
                value={editing.nama}
                onChange={(e) => setEditing({ ...editing, nama: e.target.value })}
                placeholder="Contoh: Ust. Ahmad / Admin Layanan Dai"
                className="input-field w-full px-3 py-2"
              />
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nomor WhatsApp <span className="text-red-500">*</span>
              </label>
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
                  Format tersimpan: {normalizeWhatsApp(editing.whatsapp)}
                </p>
              )}
              <WaNumberValidatorInline phone={editing.whatsapp} compact />
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Jabatan / Keterangan (Opsional)
              </label>
              <input
                type="text"
                value={editing.jabatan}
                onChange={(e) => setEditing({ ...editing, jabatan: e.target.value })}
                placeholder="Contoh: Koordinator Pelaporan & Verifikasi"
                className="input-field w-full px-3 py-2"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Cakupan Layanan
                </label>
                <select
                  value={editing.cakupan}
                  onChange={(e) =>
                    setEditing({ ...editing, cakupan: e.target.value as ContactPerson['cakupan'] })
                  }
                  className="input-field w-full px-3 py-2"
                >
                  <option value="Publik & Umum">Publik &amp; Umum</option>
                  <option value="Khusus Dai (Ikhwan)">Khusus Dai (Ikhwan)</option>
                  <option value="Khusus Daiyah (Akhwat)">Khusus Daiyah (Akhwat)</option>
                  <option value="Administrasi & Kafalah">Administrasi &amp; Kafalah</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jam Layanan (Opsional)
                </label>
                <input
                  type="text"
                  value={editing.jamLayanan}
                  onChange={(e) => setEditing({ ...editing, jamLayanan: e.target.value })}
                  placeholder="Senin–Sabtu · 08.00–16.00 WITA"
                  className="input-field w-full px-3 py-2"
                />
              </div>
            </div>

            {isSuperAdmin && (
              <label
                className="flex items-center gap-2.5 pt-2 border-t cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
              >
                <input
                  type="checkbox"
                  checked={editing.publik}
                  onChange={(e) => setEditing({ ...editing, publik: e.target.checked })}
                />
                <span className="font-semibold">Tampilkan di Landing Page (halaman utama tanpa login)</span>
              </label>
            )}
          </div>
        )}
      </AppModal>

      {/* Modal Konfirmasi Hapus Narahubung */}
      <AppModal
        open={Boolean(deletingContact)}
        onClose={() => setDeletingContact(null)}
        maxWidthClass="max-w-sm"
        title="Hapus Narahubung"
        footer={
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setDeletingContact(null)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              onClick={handleConfirmDelete}
              disabled={busyId !== null}
              className="rounded-xl px-4 py-2 text-xs font-bold text-white bg-red-600 hover:bg-red-700 cursor-pointer disabled:opacity-50"
            >
              Ya, Hapus
            </button>
          </div>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Apakah Anda yakin ingin menghapus narahubung{' '}
          <strong style={{ color: 'var(--text-primary)' }}>{deletingContact?.nama}</strong>?
        </p>
      </AppModal>
    </div>
  );
};
