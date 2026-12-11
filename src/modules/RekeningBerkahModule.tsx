import React, { useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  CheckCircle2,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  Loader2,
  Lock,
  Search,
  ShieldCheck,
  Upload,
  Users,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import type { UserAccount } from '../types/sapadai';
import { normalizeDigitsOnly } from '../utils/profileHelpers';

interface RekeningBerkahModuleProps {
  allUsers: UserAccount[];
  isLoading?: boolean;
  onBatchUpdateBerkah: (
    entries: { daiId: string; rekeningBerkahMobile: string }[]
  ) => Promise<{ updated: number; notFound: number; synced: boolean; error?: string }>;
  onToast: (msg: string) => void;
}

interface ParsedBerkahRow {
  daiId: string;
  rekeningBerkahMobile: string;
  matchedUser?: UserAccount;
}

type SortKey = 'nama' | 'id' | 'gender' | 'unit' | 'rekening';

function pickBerkahField(row: Record<string, unknown>, candidates: string[]): string {
  const entries = Object.entries(row);
  for (const key of candidates) {
    const found = entries.find(([k]) => k.trim().toLowerCase() === key.toLowerCase());
    if (found && String(found[1] ?? '').trim() !== '') {
      return String(found[1]).trim().replace(/^'/, '');
    }
  }
  return '';
}

export const RekeningBerkahModule: React.FC<RekeningBerkahModuleProps> = ({
  allUsers,
  isLoading = false,
  onBatchUpdateBerkah,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [fillFilter, setFillFilter] = useState<'ALL' | 'FILLED' | 'EMPTY'>('ALL');

  // Edit single modal
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editSaveState, setEditSaveState] = useState<SaveVisualState>('idle');

  // Bulk import modal
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedBerkahRow[]>([]);
  const [importing, setImporting] = useState(false);

  const userByIdMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of allUsers) {
      map.set(u.id.trim().toUpperCase(), u);
    }
    return map;
  }, [allUsers]);

  const stats = useMemo(() => {
    let filled = 0;
    let empty = 0;
    for (const u of allUsers) {
      if (normalizeDigitsOnly(u.profil?.rekeningBerkahMobile)) filled++;
      else empty++;
    }
    return { total: allUsers.length, filled, empty };
  }, [allUsers]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      if (genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      const norek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
      if (fillFilter === 'FILLED' && !norek) return false;
      if (fillFilter === 'EMPTY' && norek) return false;
      if (!q) return true;
      return (
        u.id.toLowerCase().includes(q) ||
        u.namaLengkap.toLowerCase().includes(q) ||
        norek.includes(q) ||
        (u.unitPenempatan || '').toLowerCase().includes(q) ||
        (u.kabupatenPenempatan || '').toLowerCase().includes(q) ||
        (u.provinsiPenempatan || '').toLowerCase().includes(q)
      );
    });
  }, [allUsers, search, genderFilter, fillFilter]);

  const getSortValue = useMemo(
    () => (u: UserAccount, key: SortKey) => {
      switch (key) {
        case 'nama':
          return u.namaLengkap;
        case 'id':
          return u.id;
        case 'gender':
          return u.gender;
        case 'unit':
          return `${u.unitPenempatan || ''} ${u.kabupatenPenempatan || ''}`.trim();
        case 'rekening':
          return normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
      }
    },
    []
  );

  const table = useDataTable({
    items: filteredUsers,
    initialSortKey: 'nama' as SortKey,
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue,
  });

  const openEditModal = (u: UserAccount) => {
    setEditingUser(u);
    setEditValue(normalizeDigitsOnly(u.profil?.rekeningBerkahMobile));
    setEditSaveState('idle');
  };

  const handleSaveSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUser) return;
    setEditSaveState('saving');
    try {
      const cleanNumber = normalizeDigitsOnly(editValue);
      const res = await onBatchUpdateBerkah([
        { daiId: editingUser.id, rekeningBerkahMobile: cleanNumber },
      ]);
      setEditSaveState('saved');
      window.setTimeout(() => {
        setEditingUser(null);
        setEditSaveState('idle');
      }, 450);
      if (res.error) {
        onToast(`Sinkronisasi ke Google Sheets gagal: ${res.error}`);
      } else {
        onToast(
          cleanNumber
            ? `Rekening Berkah Mobile ${editingUser.namaLengkap} diperbarui (${cleanNumber}).`
            : `Rekening Berkah Mobile ${editingUser.namaLengkap} dikosongkan.`
        );
      }
    } catch {
      setEditSaveState('idle');
      onToast('Gagal menyimpan nomor Rekening Berkah Mobile.');
    }
  };

  const handleDownloadTemplate = () => {
    const sampleRows = [
      { ID_Dai: 'SDI140420260101', Rekening_Berkah_Mobile: '1012345678' },
      { ID_Dai: 'SDA140420260102', Rekening_Berkah_Mobile: '1087654321' },
    ];
    const ws = XLSX.utils.json_to_sheet(sampleRows, {
      header: ['ID_Dai', 'Rekening_Berkah_Mobile'],
    });
    ws['!cols'] = [{ wch: 20 }, { wch: 28 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekening_Berkah');
    XLSX.writeFile(wb, 'Template_Import_Rekening_Berkah_SAPADAI.xlsx');
    onToast('Template Excel 2 kolom (ID_Dai & Rekening_Berkah_Mobile) berhasil diunduh.');
  };

  const handleExportExcel = () => {
    const rows = filteredUsers.map((u) => ({
      ID_Dai: u.id,
      Nama_Lengkap: u.namaLengkap,
      Jenis_Kelamin: u.gender === 'P' ? 'Perempuan (Daiyah)' : 'Laki-laki (Dai)',
      Penempatan: [u.unitPenempatan, u.kabupatenPenempatan || u.provinsiPenempatan]
        .filter(Boolean)
        .join(' - '),
      Rekening_Berkah_Mobile: normalizeDigitsOnly(u.profil?.rekeningBerkahMobile),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    ws['!cols'] = [{ wch: 18 }, { wch: 30 }, { wch: 18 }, { wch: 28 }, { wch: 24 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekening_Berkah');
    XLSX.writeFile(
      wb,
      `SAPADAI_Rekening_Berkah_${new Date().toISOString().slice(0, 10)}.xlsx`
    );
    onToast(`Berhasil mengekspor ${rows.length} data Rekening Berkah Mobile ke Excel.`);
  };

  const handleImportFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImportFileName(file.name);
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array', raw: false });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

        const parsed: ParsedBerkahRow[] = [];
        for (const r of rawRows) {
          const daiId = pickBerkahField(r, [
            'ID_Dai',
            'dai_id',
            'id_dai',
            'id',
            'ID',
            'kode_dai',
          ]).toUpperCase();
          if (!daiId) continue;

          const rekRaw = pickBerkahField(r, [
            'Rekening_Berkah_Mobile',
            'rekening_berkah_mobile',
            'rekening_berkah',
            'norek_berkah',
            'nomor_rekening_berkah',
            'berkah_mobile',
            'rekening',
            'norek',
          ]);
          const rekeningBerkahMobile = normalizeDigitsOnly(rekRaw);
          parsed.push({
            daiId,
            rekeningBerkahMobile,
            matchedUser: userByIdMap.get(daiId),
          });
        }

        setParsedRows(parsed);
        const matchedCount = parsed.filter((x) => x.matchedUser).length;
        onToast(
          `Berhasil membaca ${parsed.length} baris dari ${file.name} (${matchedCount} cocok dengan ID SDM).`
        );
      } catch {
        setParsedRows([]);
        onToast('Gagal membaca file. Pastikan format .xlsx atau .csv valid.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const matchedImportRows = useMemo(
    () => parsedRows.filter((r) => Boolean(r.matchedUser)),
    [parsedRows]
  );

  const handleConfirmImport = async () => {
    if (matchedImportRows.length === 0) return;
    setImporting(true);
    try {
      const payload = matchedImportRows.map((r) => ({
        daiId: r.daiId,
        rekeningBerkahMobile: r.rekeningBerkahMobile,
      }));
      const res = await onBatchUpdateBerkah(payload);
      setImportOpen(false);
      setParsedRows([]);
      setImportFileName('');
      if (res.error) {
        onToast(
          `${res.updated} rekening diperbarui lokal, namun sinkronisasi GAS terkendala: ${res.error}`
        );
      } else {
        onToast(
          `Import selesai: ${res.updated} nomor Rekening Berkah Mobile berhasil diperbarui & otomatis tampil di Profil Dai.`
        );
      }
    } catch {
      onToast('Gagal menyimpan import massal Rekening Berkah Mobile.');
    } finally {
      setImporting(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Rekening Berkah Mobile
            </h1>
            <span
              className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold"
              style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
            >
              <Lock className="h-3 w-3" />
              <span>Khusus Admin</span>
            </span>
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            Kelola nomor Rekening Berkah Mobile Dai &amp; Daiyah secara satuan maupun import massal (ID Dai &amp; Nomor Rekening). Data otomatis tampil terkunci (read-only) pada halaman Profil Dai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleExportExcel}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>Export Excel</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setParsedRows([]);
              setImportFileName('');
              setImportOpen(true);
            }}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Import Massal Excel/CSV</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="surface-card p-4 flex items-center gap-3">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <Users className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Total SDM Terdaftar
            </p>
            <p className="text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {stats.total.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="surface-card p-4 flex items-center gap-3">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(5, 150, 105, 0.12)', color: '#059669' }}
          >
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Sudah Memiliki Rek. Berkah
            </p>
            <p className="text-xl font-extrabold tabular-nums" style={{ color: '#059669' }}>
              {stats.filled.toLocaleString('id-ID')}
            </p>
          </div>
        </div>

        <div className="surface-card p-4 flex items-center gap-3">
          <div
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'rgba(217, 119, 6, 0.12)', color: '#d97706' }}
          >
            <CreditCard className="h-5 w-5" />
          </div>
          <div>
            <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
              Belum Diisi
            </p>
            <p className="text-xl font-extrabold tabular-nums" style={{ color: '#d97706' }}>
              {stats.empty.toLocaleString('id-ID')}
            </p>
          </div>
        </div>
      </div>

      {/* Filter & Search Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center gap-3">
          <div className="relative flex-1">
            <Search
              className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari ID Dai, nama lengkap, penempatan, atau nomor Rekening Berkah..."
              className="input-field w-full pl-10 pr-4 py-2 text-xs"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {/* Gender Filter */}
            <div
              className="inline-flex rounded-xl border p-0.5"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              {(
                [
                  { id: 'ALL', label: 'Semua' },
                  { id: 'L', label: 'Dai (L)' },
                  { id: 'P', label: 'Daiyah (P)' },
                ] as const
              ).map((g) => (
                <button
                  key={g.id}
                  type="button"
                  onClick={() => setGenderFilter(g.id)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-all cursor-pointer"
                  style={{
                    backgroundColor: genderFilter === g.id ? 'var(--bg-surface)' : 'transparent',
                    color: genderFilter === g.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {g.label}
                </button>
              ))}
            </div>

            {/* Fill Status Filter */}
            <div
              className="inline-flex rounded-xl border p-0.5"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              {(
                [
                  { id: 'ALL', label: 'Semua Status' },
                  { id: 'FILLED', label: 'Sudah Diisi' },
                  { id: 'EMPTY', label: 'Belum Diisi' },
                ] as const
              ).map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFillFilter(f.id)}
                  className="rounded-lg px-2.5 py-1.5 text-[11px] font-bold transition-all cursor-pointer"
                  style={{
                    backgroundColor: fillFilter === f.id ? 'var(--bg-surface)' : 'transparent',
                    color: fillFilter === f.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                  }}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Data Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr
                className="border-b text-[11px] uppercase tracking-wider"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 w-11 text-center font-bold">No.</th>
                <th className="py-3 px-4 font-bold">
                  <SortableHeader
                    label="ID Dai"
                    sortKey="id"
                    activeKey={table.sortKey}
                    direction={table.sortDir}
                    onToggle={table.toggleSort}
                  />
                </th>
                <th className="py-3 px-3 font-bold">
                  <SortableHeader
                    label="Nama Lengkap"
                    sortKey="nama"
                    activeKey={table.sortKey}
                    direction={table.sortDir}
                    onToggle={table.toggleSort}
                  />
                </th>
                <th className="py-3 px-3 font-bold">
                  <SortableHeader
                    label="Jenis Kelamin"
                    sortKey="gender"
                    activeKey={table.sortKey}
                    direction={table.sortDir}
                    onToggle={table.toggleSort}
                  />
                </th>
                <th className="py-3 px-3 font-bold">
                  <SortableHeader
                    label="Penempatan"
                    sortKey="unit"
                    activeKey={table.sortKey}
                    direction={table.sortDir}
                    onToggle={table.toggleSort}
                  />
                </th>
                <th className="py-3 px-3 font-bold">
                  <SortableHeader
                    label="Rekening Berkah Mobile"
                    sortKey="rekening"
                    activeKey={table.sortKey}
                    direction={table.sortDir}
                    onToggle={table.toggleSort}
                  />
                </th>
                <th className="py-3 px-4 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && table.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={7} />
              ) : table.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada data SDM yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                table.paginatedItems.map((u, idx) => {
                  const norek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
                  return (
                    <tr
                      key={u.id}
                      className="transition-colors"
                    >
                      <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {table.startIndex + idx + 1}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className="font-mono-code text-xs font-bold px-2 py-0.5 rounded-md"
                          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                        >
                          {u.id}
                        </span>
                      </td>
                      <td className="py-3 px-3">
                        <div className="flex items-center gap-2.5 min-w-[180px]">
                          <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                          <div className="min-w-0">
                            <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                              {u.profil?.namaLengkapBesertaGelar || u.namaLengkap}
                            </p>
                            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {u.whatsapp ? `WA ${u.whatsapp}` : u.email || '-'}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap text-xs">
                        <span
                          className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold"
                          style={{
                            backgroundColor:
                              u.gender === 'P' ? 'rgba(190, 24, 93, 0.1)' : 'rgba(15, 118, 110, 0.1)',
                            color: u.gender === 'P' ? '#be185d' : 'var(--accent-primary)',
                          }}
                        >
                          {u.gender === 'P' ? 'Perempuan' : 'Laki-laki'}
                        </span>
                      </td>
                      <td className="py-3 px-3 text-xs min-w-[160px]">
                        <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {u.unitPenempatan || '-'}
                        </p>
                        <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {u.kabupatenPenempatan || u.provinsiPenempatan || 'Belum ditempatkan'}
                        </p>
                      </td>
                      <td className="py-3 px-3 whitespace-nowrap">
                        {norek ? (
                          <span
                            className="inline-flex items-center gap-1.5 font-mono-code text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg"
                            style={{
                              backgroundColor: 'rgba(5, 150, 105, 0.1)',
                              color: '#059669',
                            }}
                          >
                            <CreditCard className="h-3.5 w-3.5" />
                            <span>{norek}</span>
                          </span>
                        ) : (
                          <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                            Belum diisi
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="h-3.5 w-3.5" />
                          <span>{norek ? 'Edit' : 'Isi No. Rek'}</span>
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
        />
      </div>

      {/* Edit Single Rekening Berkah Modal */}
      <AppModal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        maxWidthClass="max-w-md"
        title="Atur Rekening Berkah Mobile"
        subtitle={
          editingUser
            ? `${editingUser.namaLengkap} (${editingUser.id})`
            : undefined
        }
        headerLeft={
          editingUser ? (
            <SyariAvatar name={editingUser.namaLengkap} gender={editingUser.gender} size="sm" />
          ) : undefined
        }
      >
        {editingUser && (
          <form onSubmit={handleSaveSingle} className="space-y-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Nomor Rekening Berkah Mobile (Angka Saja)
              </label>
              <input
                type="text"
                inputMode="numeric"
                autoFocus
                value={editValue}
                onChange={(e) => setEditValue(normalizeDigitsOnly(e.target.value))}
                placeholder="Contoh: 1012345678"
                className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums"
              />
              <p className="text-[11px] mt-1.5" style={{ color: 'var(--text-muted)' }}>
                Tersimpan ke Sheet <code>Update_Profil</code> kolom <code>rekening_berkah_mobile</code> dan langsung tampil (read-only) di Profil Dai bersangkutan.
              </p>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditingUser(null)}
                className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
              >
                Batal
              </button>
              <SaveButton
                type="submit"
                state={editSaveState}
                label="Simpan Rekening"
                savingLabel="Menyimpan..."
                savedLabel="Tersimpan"
              />
            </div>
          </form>
        )}
      </AppModal>

      {/* Bulk Import Modal */}
      <AppModal
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        maxWidthClass="max-w-2xl"
        title="Import Massal Rekening Berkah Mobile"
        subtitle="Cukup 2 kolom: ID_Dai dan Rekening_Berkah_Mobile (.xlsx atau .csv)."
        headerLeft={
          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <FileSpreadsheet className="h-4 w-4" />
          </div>
        }
        footer={
          <>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Template 2 Kolom</span>
            </button>
            <div className="flex-1" />
            <button
              type="button"
              disabled={importing}
              onClick={() => setImportOpen(false)}
              className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={matchedImportRows.length === 0 || importing}
              onClick={handleConfirmImport}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Simpan {matchedImportRows.length} Rekening</span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          <div
            className="rounded-xl border border-dashed p-5 text-center space-y-2"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--accent-primary)' }}
          >
            <Upload className="h-7 w-7 mx-auto" style={{ color: 'var(--accent-primary)' }} />
            <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Pilih file Excel (.xlsx) atau CSV berisi <code>ID_Dai</code> dan <code>Rekening_Berkah_Mobile</code>
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Sistem otomatis mencocokkan ID Dai dan memperbarui kolom <code>rekening_berkah_mobile</code> tanpa mengubah biodata profil lainnya.
            </p>
            <label className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer mt-2">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{importFileName ? `File: ${importFileName}` : 'Pilih File Excel / CSV'}</span>
              <input
                type="file"
                accept=".xlsx,.xls,.csv"
                disabled={importing}
                onChange={handleImportFileChange}
                className="hidden"
              />
            </label>
          </div>

          {parsedRows.length > 0 && (
            <div className="space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Pratinjau ({Math.min(8, parsedRows.length)} dari {parsedRows.length} baris):
                </p>
                <div className="flex items-center gap-3 text-[11px] font-semibold tabular-nums">
                  <span className="text-emerald-600">
                    Cocok: {matchedImportRows.length}
                  </span>
                  {parsedRows.length - matchedImportRows.length > 0 && (
                    <span className="text-amber-600">
                      ID tidak ditemukan: {parsedRows.length - matchedImportRows.length}
                    </span>
                  )}
                </div>
              </div>
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-[11px] text-left">
                  <thead style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}>
                    <tr>
                      <th className="px-3 py-2">ID Dai</th>
                      <th className="px-3 py-2">Nama SDM</th>
                      <th className="px-3 py-2">Rekening Berkah Mobile</th>
                      <th className="px-3 py-2">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {parsedRows.slice(0, 8).map((r, idx) => (
                      <tr key={`${r.daiId}-${idx}`}>
                        <td className="px-3 py-1.5 font-mono-code font-bold">{r.daiId}</td>
                        <td className="px-3 py-1.5">{r.matchedUser?.namaLengkap || '-'}</td>
                        <td className="px-3 py-1.5 font-mono-code tabular-nums">
                          {r.rekeningBerkahMobile || <span className="italic opacity-60">(kosong)</span>}
                        </td>
                        <td className="px-3 py-1.5">
                          {r.matchedUser ? (
                            <span className="inline-flex items-center gap-1 text-emerald-600 font-semibold">
                              <CheckCircle2 className="h-3 w-3" /> Siap
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1 text-amber-600 font-semibold">
                              <XCircle className="h-3 w-3" /> ID belum ada
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </AppModal>
    </div>
  );
};
