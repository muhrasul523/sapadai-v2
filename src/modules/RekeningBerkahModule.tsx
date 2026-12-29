import React, { useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  CreditCard,
  Download,
  Edit3,
  FileSpreadsheet,
  History,
  Lock,
  RefreshCw,
  ShieldCheck,
  Trash2,
  Upload,
  Users,
  X,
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
import { SmartLoader } from '../components/SmartLoader';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import type { UserAccount } from '../types/sapadai';
import { normalizeDigitsOnly } from '../utils/profileHelpers';

interface RekeningBerkahModuleProps {
  allUsers: UserAccount[];
  isLoading?: boolean;
  onBatchUpdateBerkah: (
    entries: { daiId: string; rekeningBerkahMobile: string }[],
    options?: { label?: string; clearAll?: boolean; fileName?: string }
  ) => Promise<{ updated: number; notFound: number; synced: boolean; error?: string }>;
  onNavigateToHistory?: () => void;
  onToast: (msg: string) => void;
}

interface ParsedBerkahRow {
  rowNumber: number;
  daiId: string;
  rekeningBerkahMobile: string;
  matchedUser?: UserAccount;
}

type DuplicatePolicy = 'use_new' | 'keep_old';
type ImportPreviewFilter = 'all' | 'new' | 'duplicate' | 'invalid';

type AnalyzedRowKind =
  | 'new'
  | 'dup_replace'
  | 'dup_same'
  | 'dup_skip'
  | 'dup_file_discarded'
  | 'invalid_not_found'
  | 'invalid_empty';

interface AnalyzedImportRow extends ParsedBerkahRow {
  existingRekening: string;
  conflictOtherUsers: UserAccount[];
  isDuplicate: boolean;
  kind: AnalyzedRowKind;
  willSave: boolean;
  note: string;
}

type DeleteModalState =
  | null
  | { mode: 'single'; user: UserAccount }
  | { mode: 'selected' }
  | { mode: 'all' };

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
  onNavigateToHistory,
  onToast,
}) => {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [fillFilter, setFillFilter] = useState<'ALL' | 'FILLED' | 'EMPTY' | 'DUPLICATE'>('ALL');

  // Edit single modal
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [editValue, setEditValue] = useState('');
  const [editSaveState, setEditSaveState] = useState<SaveVisualState>('idle');

  // Bulk import modal & duplicate handling
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [parsedRows, setParsedRows] = useState<ParsedBerkahRow[]>([]);
  const [duplicatePolicy, setDuplicatePolicy] = useState<DuplicatePolicy>('use_new');
  const [importPreviewFilter, setImportPreviewFilter] = useState<ImportPreviewFilter>('all');
  const [importing, setImporting] = useState(false);

  // Row selection & bulk delete modal
  const [selectedIds, setSelectedIds] = useState<Set<string>>(() => new Set());
  const [deleteModal, setDeleteModal] = useState<DeleteModalState>(null);
  const [deleteAllScope, setDeleteAllScope] = useState<'all' | 'filtered'>('all');
  const [confirmDeleteAllChecked, setConfirmDeleteAllChecked] = useState(false);
  const [deleting, setDeleting] = useState(false);

  const userByIdMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of allUsers) {
      map.set(u.id.trim().toUpperCase(), u);
    }
    return map;
  }, [allUsers]);

  // Deteksi nomor rekening yang dipakai lebih dari 1 Dai di data saat ini
  const rekeningOwnersMap = useMemo(() => {
    const map = new Map<string, UserAccount[]>();
    for (const u of allUsers) {
      const norek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
      if (!norek) continue;
      const list = map.get(norek) || [];
      list.push(u);
      map.set(norek, list);
    }
    return map;
  }, [allUsers]);

  const duplicateRekeningCount = useMemo(() => {
    let count = 0;
    for (const list of rekeningOwnersMap.values()) {
      if (list.length > 1) count += list.length;
    }
    return count;
  }, [rekeningOwnersMap]);

  const allFilledUsers = useMemo(
    () => allUsers.filter((u) => Boolean(normalizeDigitsOnly(u.profil?.rekeningBerkahMobile))),
    [allUsers]
  );

  // Bersihkan pilihan yang ID-nya sudah tidak ada di daftar
  useEffect(() => {
    setSelectedIds((prev) => {
      if (prev.size === 0) return prev;
      let changed = false;
      const next = new Set<string>();
      prev.forEach((id) => {
        if (userByIdMap.has(id.toUpperCase())) next.add(id);
        else changed = true;
      });
      return changed ? next : prev;
    });
  }, [userByIdMap]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return allUsers.filter((u) => {
      const isAktif = (u.statusKeaktifan || 'Aktif').trim().toLowerCase() === 'aktif';
      if (statusFilter === 'AKTIF' && !isAktif) return false;
      if (statusFilter === 'NONAKTIF' && isAktif) return false;
      if (genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      const norek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
      if (fillFilter === 'FILLED' && !norek) return false;
      if (fillFilter === 'EMPTY' && norek) return false;
      if (fillFilter === 'DUPLICATE') {
        const owners = norek ? rekeningOwnersMap.get(norek) : undefined;
        if (!owners || owners.length <= 1) return false;
      }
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
  }, [allUsers, search, statusFilter, genderFilter, fillFilter, rekeningOwnersMap]);

  const filteredFilledUsers = useMemo(
    () => filteredUsers.filter((u) => Boolean(normalizeDigitsOnly(u.profil?.rekeningBerkahMobile))),
    [filteredUsers]
  );

  const stats = useMemo(() => {
    let filled = 0;
    let empty = 0;
    for (const u of filteredUsers) {
      if (normalizeDigitsOnly(u.profil?.rekeningBerkahMobile)) filled++;
      else empty++;
    }
    return { total: filteredUsers.length, filled, empty };
  }, [filteredUsers]);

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

  // Selection helpers
  const pageIds = useMemo(() => table.paginatedItems.map((u) => u.id), [table.paginatedItems]);
  const allPageSelected = pageIds.length > 0 && pageIds.every((id) => selectedIds.has(id));
  const somePageSelected = pageIds.some((id) => selectedIds.has(id)) && !allPageSelected;

  const selectedUsers = useMemo(
    () => allUsers.filter((u) => selectedIds.has(u.id)),
    [allUsers, selectedIds]
  );
  const selectedFilledUsers = useMemo(
    () => selectedUsers.filter((u) => Boolean(normalizeDigitsOnly(u.profil?.rekeningBerkahMobile))),
    [selectedUsers]
  );

  const toggleSelectRow = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleSelectCurrentPage = () => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (allPageSelected) {
        pageIds.forEach((id) => next.delete(id));
      } else {
        pageIds.forEach((id) => next.add(id));
      }
      return next;
    });
  };

  const selectAllFilteredFilled = () => {
    setSelectedIds(new Set(filteredFilledUsers.map((u) => u.id)));
  };

  const clearSelection = () => setSelectedIds(new Set());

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
      const res = await onBatchUpdateBerkah(
        [{ daiId: editingUser.id, rekeningBerkahMobile: cleanNumber }],
        {
          label: cleanNumber
            ? `Rekening Berkah ${editingUser.namaLengkap}`
            : `Hapus Rekening Berkah ${editingUser.namaLengkap}`,
        }
      );
      setEditSaveState('saved');
      window.setTimeout(() => {
        setEditingUser(null);
        setEditSaveState('idle');
      }, 380);
      if (res.error) {
        onToast(`Penyimpanan belum berhasil: ${res.error}`);
      } else {
        onToast(
          cleanNumber
            ? `Rekening Berkah Mobile ${editingUser.namaLengkap} diperbarui (${cleanNumber}).`
            : `Rekening Berkah Mobile ${editingUser.namaLengkap} berhasil dikosongkan.`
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
    setImportPreviewFilter('all');
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = new Uint8Array(ev.target?.result as ArrayBuffer);
        const wb = XLSX.read(data, { type: 'array', raw: false });
        const ws = wb.Sheets[wb.SheetNames[0]];
        const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });

        const parsed: ParsedBerkahRow[] = [];
        rawRows.forEach((r, idx) => {
          const daiId = pickBerkahField(r, [
            'ID_Dai',
            'dai_id',
            'id_dai',
            'id',
            'ID',
            'kode_dai',
          ]).toUpperCase();
          if (!daiId) return;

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
            rowNumber: idx + 2,
            daiId,
            rekeningBerkahMobile,
            matchedUser: userByIdMap.get(daiId),
          });
        });

        setParsedRows(parsed);
        const matchedCount = parsed.filter((x) => x.matchedUser && x.rekeningBerkahMobile).length;
        onToast(
          `Berhasil membaca ${parsed.length} baris dari ${file.name} (${matchedCount} cocok dengan data SDM).`
        );
      } catch {
        setParsedRows([]);
        onToast('Gagal membaca file. Pastikan format Excel (.xlsx) atau CSV valid.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  // Analisis lengkap duplikat (duplikat di dalam file, duplikat Dai yang sudah punya rekening,
  // dan duplikat nomor rekening yang masih dipakai Dai lain)
  const importAnalysis = useMemo(() => {
    const validRowIndexes: number[] = [];
    parsedRows.forEach((r, idx) => {
      if (r.matchedUser && r.rekeningBerkahMobile) validRowIndexes.push(idx);
    });

    // Tentukan pemenang jika ID Dai atau nomor rekening muncul lebih dari 1 kali di dalam file
    const winnerByDai = new Map<string, number>();
    const winnerByRek = new Map<string, number>();

    if (duplicatePolicy === 'use_new') {
      // Baris paling bawah/terbaru yang dipakai, baris duplikat sebelumnya dibuang
      for (const idx of validRowIndexes) {
        const r = parsedRows[idx];
        winnerByDai.set(r.daiId, idx);
        winnerByRek.set(r.rekeningBerkahMobile, idx);
      }
    } else {
      // Baris paling pertama yang dipertahankan, baris duplikat berikutnya dilewati
      for (const idx of validRowIndexes) {
        const r = parsedRows[idx];
        if (!winnerByDai.has(r.daiId)) winnerByDai.set(r.daiId, idx);
        if (!winnerByRek.has(r.rekeningBerkahMobile)) winnerByRek.set(r.rekeningBerkahMobile, idx);
      }
    }

    const winningDaiSet = new Set<string>();
    const rows: AnalyzedImportRow[] = [];

    parsedRows.forEach((r, idx) => {
      if (!r.matchedUser) {
        rows.push({
          ...r,
          existingRekening: '',
          conflictOtherUsers: [],
          isDuplicate: false,
          kind: 'invalid_not_found',
          willSave: false,
          note: 'ID Dai belum terdaftar di data SDM',
        });
        return;
      }

      const existingRekening = normalizeDigitsOnly(r.matchedUser.profil?.rekeningBerkahMobile);
      if (!r.rekeningBerkahMobile) {
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers: [],
          isDuplicate: false,
          kind: 'invalid_empty',
          willSave: false,
          note: 'Nomor rekening pada file masih kosong',
        });
        return;
      }

      // Cek apakah baris ini kalah oleh baris duplikat lain di dalam file
      const daiWinnerIdx = winnerByDai.get(r.daiId);
      const rekWinnerIdx = winnerByRek.get(r.rekeningBerkahMobile);
      if (daiWinnerIdx !== idx) {
        const winnerRowNum = daiWinnerIdx !== undefined ? parsedRows[daiWinnerIdx].rowNumber : 0;
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers: [],
          isDuplicate: true,
          kind: 'dup_file_discarded',
          willSave: false,
          note:
            duplicatePolicy === 'use_new'
              ? `Duplikat ID di file — diganti oleh baris #${winnerRowNum} yang lebih baru`
              : `Duplikat ID di file — dilewati (mengikuti baris #${winnerRowNum})`,
        });
        return;
      }
      if (rekWinnerIdx !== idx) {
        const winnerRow = rekWinnerIdx !== undefined ? parsedRows[rekWinnerIdx] : undefined;
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers: [],
          isDuplicate: true,
          kind: 'dup_file_discarded',
          willSave: false,
          note:
            duplicatePolicy === 'use_new'
              ? `Nomor rekening ganda di file — dipakai baris #${winnerRow?.rowNumber || ''} (${winnerRow?.matchedUser?.namaLengkap || winnerRow?.daiId || ''})`
              : `Nomor rekening ganda di file — dilewati (sudah dipakai baris #${winnerRow?.rowNumber || ''})`,
        });
        return;
      }

      // Cek konflik dengan data existing di sistem
      const owners = rekeningOwnersMap.get(r.rekeningBerkahMobile) || [];
      const conflictOtherUsers = owners.filter(
        (owner) => owner.id.trim().toUpperCase() !== r.daiId
      );

      const hasExistingOnSameDai = Boolean(existingRekening);
      const hasConflictOnOtherDai = conflictOtherUsers.length > 0;
      const isDuplicate = hasExistingOnSameDai || hasConflictOnOtherDai;

      if (!isDuplicate) {
        winningDaiSet.add(r.daiId);
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers,
          isDuplicate: false,
          kind: 'new',
          willSave: true,
          note: 'Data baru, siap disimpan',
        });
        return;
      }

      if (duplicatePolicy === 'keep_old') {
        const reasons: string[] = [];
        if (hasExistingOnSameDai) {
          reasons.push(`Dai sudah punya rek. ${existingRekening}`);
        }
        if (hasConflictOnOtherDai) {
          reasons.push(
            `No. rek sudah dipakai ${conflictOtherUsers.map((u) => u.namaLengkap).join(', ')}`
          );
        }
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers,
          isDuplicate: true,
          kind: 'dup_skip',
          willSave: false,
          note: `Dilewati (ikuti data lama) — ${reasons.join('; ')}`,
        });
        return;
      }

      // duplicatePolicy === 'use_new'
      winningDaiSet.add(r.daiId);
      const sameExactNumber = hasExistingOnSameDai && existingRekening === r.rekeningBerkahMobile;
      if (sameExactNumber && !hasConflictOnOtherDai) {
        rows.push({
          ...r,
          existingRekening,
          conflictOtherUsers,
          isDuplicate: true,
          kind: 'dup_same',
          willSave: true,
          note: 'Nomor sudah sama — mengikuti data baru',
        });
        return;
      }

      const notes: string[] = [];
      if (hasExistingOnSameDai && !sameExactNumber) {
        notes.push(`Ganti rek. lama (${existingRekening}) → baru`);
      }
      if (hasConflictOnOtherDai) {
        notes.push(
          `Hapus data ganda lama di ${conflictOtherUsers.map((u) => u.namaLengkap).join(', ')}`
        );
      }
      rows.push({
        ...r,
        existingRekening,
        conflictOtherUsers,
        isDuplicate: true,
        kind: 'dup_replace',
        willSave: true,
        note: notes.join(' & ') || 'Ganti data lama dengan data baru',
      });
    });

    // Bangun daftar entri yang akan dikirim ke penyimpanan
    // 1) Dai lain yang nomor rekening lamanya bentrok & tidak mendapat nomor baru di file -> hapus/kosongkan ('')
    const otherUsersToClearMap = new Map<string, UserAccount>();
    if (duplicatePolicy === 'use_new') {
      for (const r of rows) {
        if (!r.willSave) continue;
        for (const other of r.conflictOtherUsers) {
          const otherIdUpper = other.id.trim().toUpperCase();
          if (!winningDaiSet.has(otherIdUpper)) {
            otherUsersToClearMap.set(otherIdUpper, other);
          }
        }
      }
    }

    const entriesToSave: { daiId: string; rekeningBerkahMobile: string }[] = [];
    // Kosongkan dulu pemilik ganda lama agar tidak ada data double tersisa
    otherUsersToClearMap.forEach((other) => {
      entriesToSave.push({ daiId: other.id, rekeningBerkahMobile: '' });
    });
    // Simpan seluruh baris pemenang (baru maupun pengganti duplikat)
    for (const r of rows) {
      if (r.willSave && r.matchedUser) {
        entriesToSave.push({
          daiId: r.matchedUser.id,
          rekeningBerkahMobile: r.rekeningBerkahMobile,
        });
      }
    }

    const newCount = rows.filter((r) => r.kind === 'new').length;
    const duplicateCount = rows.filter((r) => r.isDuplicate).length;
    const replaceCount = rows.filter((r) => r.kind === 'dup_replace' || r.kind === 'dup_same').length;
    const skippedDuplicateCount = rows.filter(
      (r) => r.kind === 'dup_skip' || r.kind === 'dup_file_discarded'
    ).length;
    const invalidCount = rows.filter(
      (r) => r.kind === 'invalid_not_found' || r.kind === 'invalid_empty'
    ).length;
    const clearedConflictUsers = Array.from(otherUsersToClearMap.values());
    const willApplyRowsCount = rows.filter((r) => r.willSave).length;

    return {
      rows,
      entriesToSave,
      newCount,
      duplicateCount,
      replaceCount,
      skippedDuplicateCount,
      invalidCount,
      clearedConflictUsers,
      willApplyRowsCount,
    };
  }, [parsedRows, duplicatePolicy, rekeningOwnersMap]);

  const filteredPreviewRows = useMemo(() => {
    switch (importPreviewFilter) {
      case 'new':
        return importAnalysis.rows.filter((r) => r.kind === 'new');
      case 'duplicate':
        return importAnalysis.rows.filter((r) => r.isDuplicate);
      case 'invalid':
        return importAnalysis.rows.filter(
          (r) => r.kind === 'invalid_not_found' || r.kind === 'invalid_empty'
        );
      default:
        return importAnalysis.rows;
    }
  }, [importAnalysis.rows, importPreviewFilter]);

  const handleConfirmImport = async () => {
    if (importAnalysis.entriesToSave.length === 0) return;
    setImporting(true);
    try {
      const res = await onBatchUpdateBerkah(importAnalysis.entriesToSave, {
        label: `Import Rekening Berkah (${importAnalysis.willApplyRowsCount} data)`,
        fileName: importFileName || '',
      });
      setImportOpen(false);
      setParsedRows([]);
      setImportFileName('');
      if (res.error) {
        onToast(
          `${res.updated} rekening diperbarui, namun sebagian belum tersimpan penuh: ${res.error}`
        );
      } else {
        const clearedCount = importAnalysis.clearedConflictUsers.length;
        const summaryParts: string[] = [];
        if (importAnalysis.newCount > 0) summaryParts.push(`${importAnalysis.newCount} baru`);
        if (importAnalysis.replaceCount > 0) {
          summaryParts.push(`${importAnalysis.replaceCount} duplikat diganti data baru`);
        }
        if (clearedCount > 0) {
          summaryParts.push(`${clearedCount} nomor ganda lama dihapus`);
        }
        if (importAnalysis.skippedDuplicateCount > 0) {
          summaryParts.push(`${importAnalysis.skippedDuplicateCount} dilewati`);
        }
        onToast(
          `Import selesai (${summaryParts.join(', ') || `${res.updated} data`}). Perubahan disimpan di latar belakang.`
        );
      }
    } catch {
      onToast('Gagal menyimpan import massal Rekening Berkah Mobile.');
    } finally {
      setImporting(false);
    }
  };

  // Eksekusi hapus (satuan, terpilih, atau keseluruhan)
  const handleConfirmDelete = async () => {
    if (!deleteModal) return;
    setDeleting(true);
    try {
      if (deleteModal.mode === 'single') {
        const target = deleteModal.user;
        const res = await onBatchUpdateBerkah(
          [{ daiId: target.id, rekeningBerkahMobile: '' }],
          { label: `Hapus Rekening Berkah ${target.namaLengkap}` }
        );
        setDeleteModal(null);
        if (res.error) {
          onToast(`Gagal menghapus rekening: ${res.error}`);
        } else {
          onToast(`Nomor Rekening Berkah ${target.namaLengkap} berhasil dihapus.`);
        }
        return;
      }

      if (deleteModal.mode === 'selected') {
        const targets = selectedFilledUsers;
        if (targets.length === 0) {
          setDeleteModal(null);
          return;
        }
        const payload = targets.map((u) => ({ daiId: u.id, rekeningBerkahMobile: '' }));
        const res = await onBatchUpdateBerkah(payload, {
          label: `Hapus ${targets.length} Rekening Berkah Terpilih`,
        });
        setDeleteModal(null);
        setSelectedIds(new Set());
        if (res.error) {
          onToast(`Penghapusan massal belum selesai: ${res.error}`);
        } else {
          onToast(`${targets.length} nomor Rekening Berkah terpilih berhasil dihapus.`);
        }
        return;
      }

      // deleteModal.mode === 'all'
      const isFilteredDelete =
        deleteAllScope === 'filtered' && filteredFilledUsers.length < allFilledUsers.length;
      if (isFilteredDelete) {
        const targets = filteredFilledUsers;
        const payload = targets.map((u) => ({ daiId: u.id, rekeningBerkahMobile: '' }));
        const res = await onBatchUpdateBerkah(payload, {
          label: `Hapus ${targets.length} Rekening Berkah (Hasil Filter)`,
        });
        setDeleteModal(null);
        setSelectedIds(new Set());
        if (res.error) {
          onToast(`Penghapusan massal belum selesai: ${res.error}`);
        } else {
          onToast(`${targets.length} nomor Rekening Berkah sesuai filter berhasil dihapus.`);
        }
      } else {
        const totalCleared = allFilledUsers.length;
        const res = await onBatchUpdateBerkah([], {
          label: `Hapus Semua Rekening Berkah (${totalCleared} data)`,
          clearAll: true,
        });
        setDeleteModal(null);
        setSelectedIds(new Set());
        if (res.error) {
          onToast(`Penghapusan seluruh rekening belum selesai: ${res.error}`);
        } else {
          onToast(`Seluruh ${totalCleared} nomor Rekening Berkah berhasil dihapus.`);
        }
      }
    } catch {
      onToast('Gagal menghapus nomor Rekening Berkah Mobile.');
    } finally {
      setDeleting(false);
    }
  };

  const hasActiveFilterDiff = filteredFilledUsers.length !== allFilledUsers.length;
  const deleteAllTargetCount =
    deleteAllScope === 'filtered' && hasActiveFilterDiff
      ? filteredFilledUsers.length
      : allFilledUsers.length;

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
            Kelola nomor Rekening Berkah Mobile Dai &amp; Daiyah secara satuan maupun impor massal. Data otomatis tampil pada halaman Profil Dai tanpa dapat diubah sendiri oleh Dai.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {onNavigateToHistory && (
            <button
              type="button"
              onClick={onNavigateToHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              title="Lihat riwayat impor & kembalikan data semula jika keliru"
            >
              <History className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Riwayat Impor</span>
            </button>
          )}
          <button
            type="button"
            disabled={allFilledUsers.length === 0}
            onClick={() => {
              setDeleteAllScope('all');
              setConfirmDeleteAllChecked(false);
              setDeleteModal({ mode: 'all' });
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer transition-colors disabled:opacity-45 disabled:cursor-not-allowed text-rose-600 dark:text-rose-400 hover:bg-rose-500/10"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'rgba(225, 29, 72, 0.3)',
            }}
            title="Hapus seluruh nomor Rekening Berkah Mobile secara massal"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>Hapus Semua</span>
          </button>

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
              setDuplicatePolicy('use_new');
              setImportPreviewFilter('all');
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
            <div className="flex items-center gap-2">
              <p className="text-xl font-extrabold tabular-nums" style={{ color: '#059669' }}>
                {stats.filled.toLocaleString('id-ID')}
              </p>
              {duplicateRekeningCount > 0 && (
                <button
                  type="button"
                  onClick={() => setFillFilter('DUPLICATE')}
                  className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 cursor-pointer hover:opacity-85"
                  title="Klik untuk melihat nomor rekening ganda"
                >
                  <AlertTriangle className="h-3 w-3" />
                  <span>{duplicateRekeningCount} Ganda</span>
                </button>
              )}
            </div>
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

      {/* Baris Filter Terpadu */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari ID Dai, nama, penempatan, atau nomor Rekening Berkah..."
        enableKelompokFilter
        fields={[
          {
            type: 'segmented',
            id: 'rek-status',
            label: 'Status Keaktifan',
            value: statusFilter,
            defaultValue: 'AKTIF',
            placement: 'inline',
            options: [
              { value: 'AKTIF', label: 'Aktif' },
              { value: 'ALL', label: 'Semua' },
              { value: 'NONAKTIF', label: 'Nonaktif' },
            ],
            onChange: (v) => setStatusFilter(v as 'ALL' | 'AKTIF' | 'NONAKTIF'),
          },
          {
            type: 'segmented',
            id: 'rek-fill',
            label: 'Kelengkapan Rekening',
            value: fillFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'FILLED', label: 'Sudah Diisi' },
              { value: 'EMPTY', label: 'Belum Diisi' },
              ...(duplicateRekeningCount > 0
                ? [{ value: 'DUPLICATE', label: `Ganda (${duplicateRekeningCount})` }]
                : []),
            ],
            onChange: (v) => setFillFilter(v as 'ALL' | 'FILLED' | 'EMPTY' | 'DUPLICATE'),
          },
          {
            type: 'segmented',
            id: 'rek-gender',
            label: 'Kategori (Dai / Daiyah)',
            value: genderFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'L', label: 'Dai (L)' },
              { value: 'P', label: 'Daiyah (P)' },
            ],
            onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
          },
        ]}
        sort={{
          options: [
            { value: 'nama', label: 'Nama Lengkap' },
            { value: 'id', label: 'ID Dai' },
            { value: 'unit', label: 'Penempatan' },
            { value: 'rekening', label: 'No. Rekening' },
          ],
          sortKey: table.sortKey,
          sortDir: table.sortDir,
          onChangeKey: (k) => table.setSort(k as SortKey, 'asc'),
          onToggleDir: () => table.toggleSort(table.sortKey),
        }}
        resultCount={filteredUsers.length}
        totalCount={allUsers.length}
        resultLabel="SDM"
        onResetAll={() => {
          setSearch('');
          setStatusFilter('AKTIF');
          setGenderFilter('ALL');
          setFillFilter('ALL');
        }}
        resetKelompokOnReset
      />

      {/* Bulk Selection Action Bar */}
      {selectedIds.size > 0 && (
        <div
          className="surface-card px-4 py-2.5 flex flex-wrap items-center justify-between gap-3 border"
          style={{
            borderColor: 'var(--accent-primary)',
            backgroundColor: 'var(--accent-soft)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <CheckSquare className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
              {selectedIds.size.toLocaleString('id-ID')} SDM dipilih
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              ({selectedFilledUsers.length.toLocaleString('id-ID')} memiliki nomor Rekening Berkah)
            </span>
            {filteredFilledUsers.length > selectedFilledUsers.length && (
              <button
                type="button"
                onClick={selectAllFilteredFilled}
                className="text-[11px] font-bold underline cursor-pointer hover:opacity-80"
                style={{ color: 'var(--accent-primary)' }}
              >
                Pilih semua {filteredFilledUsers.length.toLocaleString('id-ID')} yang terisi di filter ini
              </button>
            )}
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={clearSelection}
              className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
              }}
            >
              <X className="h-3.5 w-3.5" />
              <span>Batal Pilih</span>
            </button>
            <button
              type="button"
              disabled={selectedFilledUsers.length === 0}
              onClick={() => setDeleteModal({ mode: 'selected' })}
              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white px-3 py-1.5 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Hapus Rekening Terpilih ({selectedFilledUsers.length})</span>
            </button>
          </div>
        </div>
      )}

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
                <th className="py-3 px-3 w-10 text-center">
                  <input
                    type="checkbox"
                    checked={allPageSelected}
                    ref={(el) => {
                      if (el) el.indeterminate = somePageSelected;
                    }}
                    onChange={toggleSelectCurrentPage}
                    aria-label="Pilih semua di halaman ini"
                    title="Pilih semua baris di halaman ini"
                    className="h-4 w-4 rounded cursor-pointer accent-emerald-600"
                  />
                </th>
                <th className="py-3 px-2.5 w-11 text-center font-bold">No.</th>
                <SortableHeader
                  label="ID Dai"
                  sortKey="id"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="py-3 px-4 font-bold"
                />
                <SortableHeader
                  label="Nama Lengkap"
                  sortKey="nama"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="py-3 px-3 font-bold"
                />
                <SortableHeader
                  label="Jenis Kelamin"
                  sortKey="gender"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="py-3 px-3 font-bold"
                />
                <SortableHeader
                  label="Penempatan"
                  sortKey="unit"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="py-3 px-3 font-bold"
                />
                <SortableHeader
                  label="Rekening Berkah Mobile"
                  sortKey="rekening"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="py-3 px-3 font-bold"
                />
                <th className="py-3 px-4 text-right font-bold">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {isLoading && table.paginatedItems.length === 0 ? (
                <TableSkeletonRows rows={6} columns={8} />
              ) : table.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada data SDM yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                table.paginatedItems.map((u, idx) => {
                  const norek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile);
                  const isChecked = selectedIds.has(u.id);
                  const owners = norek ? rekeningOwnersMap.get(norek) || [] : [];
                  const isDuplicateNorek = owners.length > 1;
                  return (
                    <tr
                      key={u.id}
                      className="transition-colors"
                      style={isChecked ? { backgroundColor: 'var(--accent-soft)' } : undefined}
                    >
                      <td className="py-3 px-3 text-center">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelectRow(u.id)}
                          aria-label={`Pilih ${u.namaLengkap}`}
                          className="h-4 w-4 rounded cursor-pointer accent-emerald-600"
                        />
                      </td>
                      <td className="py-3 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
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
                          <SyariAvatar
                            name={u.namaLengkap}
                            gender={u.gender}
                            photoUrl={u.profil?.fotoWajahUrl}
                            size="sm"
                          />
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
                          <div className="inline-flex items-center gap-1.5">
                            <span
                              className="inline-flex items-center gap-1.5 font-mono-code text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg"
                              style={{
                                backgroundColor: isDuplicateNorek
                                  ? 'rgba(217, 119, 6, 0.14)'
                                  : 'rgba(5, 150, 105, 0.1)',
                                color: isDuplicateNorek ? '#b45309' : '#059669',
                              }}
                            >
                              <CreditCard className="h-3.5 w-3.5" />
                              <span>{norek}</span>
                            </span>
                            {isDuplicateNorek && (
                              <span
                                className="inline-flex items-center gap-0.5 rounded-md px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300"
                                title={`Nomor rekening ini juga tercatat pada: ${owners
                                  .filter((o) => o.id !== u.id)
                                  .map((o) => `${o.namaLengkap} (${o.id})`)
                                  .join(', ')}`}
                              >
                                <AlertTriangle className="h-3 w-3" />
                                <span>Ganda</span>
                              </span>
                            )}
                          </div>
                        ) : (
                          <span className="text-xs italic" style={{ color: 'var(--text-muted)' }}>
                            Belum diisi
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEditModal(u)}
                            className="btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit3 className="h-3.5 w-3.5" />
                            <span>{norek ? 'Edit' : 'Isi No. Rek'}</span>
                          </button>
                          {norek && (
                            <button
                              type="button"
                              onClick={() => setDeleteModal({ mode: 'single', user: u })}
                              className="inline-flex items-center justify-center rounded-lg border p-1.5 text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 cursor-pointer transition-colors"
                              style={{ borderColor: 'var(--border-subtle)' }}
                              title="Hapus nomor rekening ini"
                              aria-label={`Hapus nomor rekening ${u.namaLengkap}`}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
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
            <SyariAvatar
              name={editingUser.namaLengkap}
              gender={editingUser.gender}
              photoUrl={editingUser.profil?.fotoWajahUrl}
              size="sm"
            />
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
                Nomor rekening akan otomatis tampil pada halaman Profil Dai bersangkutan. Kosongkan jika ingin menghapus nomor rekeningnya.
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

      {/* Bulk Import Modal (dengan Pilihan Penanganan Data Duplikat) */}
      <AppModal
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        maxWidthClass="max-w-3xl"
        title="Import Massal Rekening Berkah Mobile"
        subtitle="Cukup 2 kolom: ID_Dai dan Rekening_Berkah_Mobile (Excel atau CSV)."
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
              disabled={importAnalysis.entriesToSave.length === 0 || importing}
              onClick={handleConfirmImport}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <SmartLoader size="xs" inline tone="inherit" context="rekening-import" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>
                Terapkan &amp; Simpan ({importAnalysis.willApplyRowsCount} Rekening)
              </span>
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Upload Dropzone */}
          <div
            className="rounded-xl border border-dashed p-4 text-center space-y-2"
            style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--accent-primary)' }}
          >
            <Upload className="h-6 w-6 mx-auto" style={{ color: 'var(--accent-primary)' }} />
            <p className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Pilih file Excel (.xlsx) atau CSV berisi kolom <strong>ID_Dai</strong> dan <strong>Rekening_Berkah_Mobile</strong>
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              ID Dai dicocokkan otomatis dan hanya memperbarui nomor Rekening Berkah Mobile tanpa mengubah biodata profil lainnya.
            </p>
            <label className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer mt-1">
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
            <>
              {/* Pertanyaan Penanganan Data Duplikat */}
              <div
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  borderColor:
                    importAnalysis.duplicateCount > 0
                      ? 'rgba(217, 119, 6, 0.45)'
                      : 'var(--border-subtle)',
                  backgroundColor:
                    importAnalysis.duplicateCount > 0
                      ? 'rgba(217, 119, 6, 0.07)'
                      : 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle
                      className="h-4 w-4 shrink-0"
                      style={{
                        color:
                          importAnalysis.duplicateCount > 0 ? '#d97706' : 'var(--accent-primary)',
                      }}
                    />
                    <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Jika ada data yang duplikat, ikuti yang mana?
                    </p>
                  </div>
                  {importAnalysis.duplicateCount > 0 ? (
                    <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                      Terdeteksi {importAnalysis.duplicateCount} baris duplikat
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-md px-2 py-0.5 text-[11px] font-semibold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                      Tidak ada duplikat
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDuplicatePolicy('use_new')}
                    className="rounded-xl border p-3 text-left transition-all cursor-pointer"
                    style={{
                      borderColor:
                        duplicatePolicy === 'use_new'
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        duplicatePolicy === 'use_new'
                          ? 'var(--bg-surface)'
                          : 'transparent',
                      boxShadow:
                        duplicatePolicy === 'use_new'
                          ? '0 0 0 1px var(--accent-primary)'
                          : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <RefreshCw
                          className="h-3.5 w-3.5 shrink-0"
                          style={{ color: 'var(--accent-primary)' }}
                        />
                        <span>Ikuti Data Baru (Hapus Duplikat Lama)</span>
                      </span>
                      <span
                        className="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
                        style={{
                          borderColor:
                            duplicatePolicy === 'use_new'
                              ? 'var(--accent-primary)'
                              : 'var(--border-strong)',
                        }}
                      >
                        {duplicatePolicy === 'use_new' && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Data lama yang duplikat otomatis diganti dengan data baru dari file ini. Jika nomor rekening pernah tercatat di Dai lain, data ganda lama tersebut otomatis dihapus.
                    </p>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDuplicatePolicy('keep_old')}
                    className="rounded-xl border p-3 text-left transition-all cursor-pointer"
                    style={{
                      borderColor:
                        duplicatePolicy === 'keep_old'
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        duplicatePolicy === 'keep_old'
                          ? 'var(--bg-surface)'
                          : 'transparent',
                      boxShadow:
                        duplicatePolicy === 'keep_old'
                          ? '0 0 0 1px var(--accent-primary)'
                          : undefined,
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold flex items-center gap-1.5" style={{ color: 'var(--text-primary)' }}>
                        <Lock className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-muted)' }} />
                        <span>Pertahankan Data Lama (Lewati Duplikat)</span>
                      </span>
                      <span
                        className="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
                        style={{
                          borderColor:
                            duplicatePolicy === 'keep_old'
                              ? 'var(--accent-primary)'
                              : 'var(--border-strong)',
                        }}
                      >
                        {duplicatePolicy === 'keep_old' && (
                          <span
                            className="h-2 w-2 rounded-full"
                            style={{ backgroundColor: 'var(--accent-primary)' }}
                          />
                        )}
                      </span>
                    </div>
                    <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                      Rekening yang sudah ada tidak diubah. Hanya Dai yang belum memiliki rekening (dan nomornya belum dipakai siapapun) yang disimpan.
                    </p>
                  </button>
                </div>
              </div>

              {/* Ringkasan Dampak & Tab Filter Pratinjau */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px] font-bold tabular-nums">
                    <span className="rounded-md px-2 py-1 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300">
                      Baru: {importAnalysis.newCount}
                    </span>
                    {duplicatePolicy === 'use_new' ? (
                      <span className="rounded-md px-2 py-1 bg-sky-500/12 text-sky-700 dark:text-sky-300">
                        Ganti Data Lama: {importAnalysis.replaceCount}
                      </span>
                    ) : (
                      <span className="rounded-md px-2 py-1 bg-amber-500/12 text-amber-700 dark:text-amber-300">
                        Duplikat Dilewati: {importAnalysis.skippedDuplicateCount}
                      </span>
                    )}
                    {importAnalysis.clearedConflictUsers.length > 0 && (
                      <span className="rounded-md px-2 py-1 bg-rose-500/12 text-rose-700 dark:text-rose-300">
                        Hapus Ganda di Dai Lain: {importAnalysis.clearedConflictUsers.length}
                      </span>
                    )}
                    {importAnalysis.invalidCount > 0 && (
                      <span className="rounded-md px-2 py-1 bg-rose-500/12 text-rose-700 dark:text-rose-300">
                        Tidak Valid: {importAnalysis.invalidCount}
                      </span>
                    )}
                  </div>

                  {/* Filter Pratinjau */}
                  <div
                    className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-semibold"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    {(
                      [
                        { id: 'all', label: `Semua (${importAnalysis.rows.length})` },
                        { id: 'new', label: `Baru (${importAnalysis.newCount})` },
                        { id: 'duplicate', label: `Duplikat (${importAnalysis.duplicateCount})` },
                        { id: 'invalid', label: `Bermasalah (${importAnalysis.invalidCount})` },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setImportPreviewFilter(tab.id)}
                        className="rounded-md px-2.5 py-1 transition-colors cursor-pointer"
                        style={{
                          backgroundColor:
                            importPreviewFilter === tab.id ? 'var(--accent-primary)' : 'transparent',
                          color:
                            importPreviewFilter === tab.id
                              ? 'var(--accent-on-primary)'
                              : 'var(--text-secondary)',
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div
                  className="overflow-x-auto max-h-[270px] overflow-y-auto rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <table className="w-full text-[11px] text-left">
                    <thead style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}>
                      <tr>
                        <th className="px-2.5 py-2 w-12">Baris</th>
                        <th className="px-2.5 py-2">ID &amp; Nama SDM</th>
                        <th className="px-2.5 py-2">Nomor Rekening</th>
                        <th className="px-2.5 py-2">Status &amp; Tindakan</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                      {filteredPreviewRows.length === 0 ? (
                        <tr>
                          <td colSpan={4} className="py-6 text-center" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada baris pada kategori pratinjau ini.
                          </td>
                        </tr>
                      ) : (
                        filteredPreviewRows.map((r, idx) => (
                          <tr key={`${r.daiId}-${r.rowNumber}-${idx}`}>
                            <td className="px-2.5 py-2 tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                              #{r.rowNumber}
                            </td>
                            <td className="px-2.5 py-2">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {r.matchedUser?.namaLengkap || '-'}
                              </div>
                              <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {r.daiId}
                              </div>
                            </td>
                            <td className="px-2.5 py-2 font-mono-code tabular-nums whitespace-nowrap">
                              {r.existingRekening &&
                              r.rekeningBerkahMobile &&
                              r.existingRekening !== r.rekeningBerkahMobile ? (
                                <div className="inline-flex items-center gap-1.5">
                                  <span
                                    className={
                                      duplicatePolicy === 'use_new'
                                        ? 'line-through opacity-55'
                                        : 'font-bold text-emerald-700 dark:text-emerald-400'
                                    }
                                  >
                                    {r.existingRekening}
                                  </span>
                                  <ArrowRight className="h-3 w-3 opacity-60" />
                                  <span
                                    className={
                                      duplicatePolicy === 'use_new'
                                        ? 'font-bold text-sky-700 dark:text-sky-300'
                                        : 'opacity-55'
                                    }
                                  >
                                    {r.rekeningBerkahMobile}
                                  </span>
                                </div>
                              ) : (
                                <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                  {r.rekeningBerkahMobile || (
                                    <span className="italic opacity-60">(kosong)</span>
                                  )}
                                </span>
                              )}
                            </td>
                            <td className="px-2.5 py-2">
                              {r.kind === 'new' && (
                                <span className="inline-flex items-center gap-1 text-emerald-700 dark:text-emerald-400 font-semibold">
                                  <CheckCircle2 className="h-3 w-3 shrink-0" />
                                  <span>{r.note}</span>
                                </span>
                              )}
                              {(r.kind === 'dup_replace' || r.kind === 'dup_same') && (
                                <span className="inline-flex items-center gap-1 text-sky-700 dark:text-sky-300 font-semibold">
                                  <RefreshCw className="h-3 w-3 shrink-0" />
                                  <span>{r.note}</span>
                                </span>
                              )}
                              {(r.kind === 'dup_skip' || r.kind === 'dup_file_discarded') && (
                                <span className="inline-flex items-center gap-1 text-amber-700 dark:text-amber-300 font-semibold">
                                  <AlertTriangle className="h-3 w-3 shrink-0" />
                                  <span>{r.note}</span>
                                </span>
                              )}
                              {(r.kind === 'invalid_not_found' || r.kind === 'invalid_empty') && (
                                <span className="inline-flex items-center gap-1 text-rose-600 dark:text-rose-400 font-semibold">
                                  <XCircle className="h-3 w-3 shrink-0" />
                                  <span>{r.note}</span>
                                </span>
                              )}
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </>
          )}
        </div>
      </AppModal>

      {/* Modal Konfirmasi Hapus (Satuan / Terpilih / Keseluruhan) */}
      <AppModal
        open={Boolean(deleteModal)}
        onClose={() => !deleting && setDeleteModal(null)}
        maxWidthClass="max-w-md"
        title={
          deleteModal?.mode === 'single'
            ? 'Hapus Nomor Rekening Berkah?'
            : deleteModal?.mode === 'selected'
              ? `Hapus ${selectedFilledUsers.length} Rekening Terpilih?`
              : 'Hapus Semua Rekening Berkah?'
        }
        subtitle="Tindakan ini hanya mengosongkan nomor Rekening Berkah Mobile."
        headerLeft={
          <div className="h-9 w-9 rounded-xl flex items-center justify-center bg-rose-500/15 text-rose-600 dark:text-rose-400">
            <Trash2 className="h-4 w-4" />
          </div>
        }
        footer={
          <div className="flex items-center justify-end gap-2 w-full">
            <button
              type="button"
              disabled={deleting}
              onClick={() => setDeleteModal(null)}
              className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={
                deleting ||
                (deleteModal?.mode === 'all' &&
                  (!confirmDeleteAllChecked || deleteAllTargetCount === 0)) ||
                (deleteModal?.mode === 'selected' && selectedFilledUsers.length === 0)
              }
              onClick={handleConfirmDelete}
              className="inline-flex items-center gap-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed transition-colors"
            >
              {deleting ? (
                <SmartLoader size="xs" inline tone="inherit" context="rekening-delete" />
              ) : (
                <Trash2 className="h-3.5 w-3.5" />
              )}
              <span>
                {deleteModal?.mode === 'single'
                  ? 'Ya, Hapus Rekening'
                  : deleteModal?.mode === 'selected'
                    ? `Ya, Hapus ${selectedFilledUsers.length} Rekening`
                    : `Ya, Hapus ${deleteAllTargetCount.toLocaleString('id-ID')} Rekening`}
              </span>
            </button>
          </div>
        }
      >
        {deleteModal?.mode === 'single' && (
          <div className="space-y-3 text-xs">
            <div
              className="rounded-xl border p-3 space-y-1"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                {deleteModal.user.namaLengkap}
              </p>
              <p className="text-[11px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                {deleteModal.user.id} · Rek:{' '}
                {normalizeDigitsOnly(deleteModal.user.profil?.rekeningBerkahMobile)}
              </p>
            </div>
            <p style={{ color: 'var(--text-secondary)' }}>
              Akun, biodata profil, dan riwayat kafalah Dai/Daiyah tetap aman. Hanya nomor Rekening Berkah Mobile-nya yang dikosongkan.
            </p>
          </div>
        )}

        {deleteModal?.mode === 'selected' && (
          <div className="space-y-3 text-xs">
            <p style={{ color: 'var(--text-primary)' }}>
              Anda akan menghapus <strong>{selectedFilledUsers.length.toLocaleString('id-ID')}</strong> nomor Rekening Berkah Mobile yang dipilih:
            </p>
            <div
              className="rounded-xl border divide-y max-h-44 overflow-y-auto"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              {selectedFilledUsers.slice(0, 6).map((u) => (
                <div key={u.id} className="px-3 py-2 flex items-center justify-between gap-2">
                  <div className="min-w-0">
                    <p className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {u.namaLengkap}
                    </p>
                    <p className="text-[10px] font-mono-code" style={{ color: 'var(--text-muted)' }}>
                      {u.id}
                    </p>
                  </div>
                  <span className="font-mono-code text-[11px] font-semibold shrink-0 text-rose-600 dark:text-rose-400">
                    {normalizeDigitsOnly(u.profil?.rekeningBerkahMobile)}
                  </span>
                </div>
              ))}
              {selectedFilledUsers.length > 6 && (
                <div className="px-3 py-2 text-[11px] font-semibold text-center" style={{ color: 'var(--text-muted)' }}>
                  ... dan {(selectedFilledUsers.length - 6).toLocaleString('id-ID')} Dai/Daiyah lainnya
                </div>
              )}
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
              Akun, biodata profil, dan riwayat kafalah tetap aman — hanya nomor Rekening Berkah yang dikosongkan.
            </p>
          </div>
        )}

        {deleteModal?.mode === 'all' && (
          <div className="space-y-3.5 text-xs">
            {hasActiveFilterDiff ? (
              <div className="space-y-2">
                <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Pilih cakupan data yang ingin dihapus:
                </p>
                <div className="space-y-2">
                  <label
                    className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                    style={{
                      borderColor:
                        deleteAllScope === 'all' ? 'rgba(225, 29, 72, 0.55)' : 'var(--border-subtle)',
                      backgroundColor:
                        deleteAllScope === 'all' ? 'rgba(225, 29, 72, 0.06)' : 'var(--bg-surface)',
                    }}
                  >
                    <input
                      type="radio"
                      name="delete-all-scope"
                      checked={deleteAllScope === 'all'}
                      onChange={() => setDeleteAllScope('all')}
                      className="mt-0.5 accent-rose-600 cursor-pointer"
                    />
                    <div>
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Seluruh Data Rekening Berkah ({allFilledUsers.length.toLocaleString('id-ID')} rekening)
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Mengosongkan semua nomor Rekening Berkah dari seluruh Dai &amp; Daiyah.
                      </p>
                    </div>
                  </label>

                  <label
                    className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
                    style={{
                      borderColor:
                        deleteAllScope === 'filtered'
                          ? 'rgba(225, 29, 72, 0.55)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        deleteAllScope === 'filtered'
                          ? 'rgba(225, 29, 72, 0.06)'
                          : 'var(--bg-surface)',
                    }}
                  >
                    <input
                      type="radio"
                      name="delete-all-scope"
                      checked={deleteAllScope === 'filtered'}
                      onChange={() => setDeleteAllScope('filtered')}
                      className="mt-0.5 accent-rose-600 cursor-pointer"
                    />
                    <div>
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Hanya Sesuai Filter Aktif ({filteredFilledUsers.length.toLocaleString('id-ID')} rekening)
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Hanya menghapus rekening milik SDM yang tampil pada filter saat ini.
                      </p>
                    </div>
                  </label>
                </div>
              </div>
            ) : (
              <div
                className="rounded-xl border p-3.5"
                style={{
                  borderColor: 'rgba(225, 29, 72, 0.35)',
                  backgroundColor: 'rgba(225, 29, 72, 0.06)',
                }}
              >
                <p className="font-bold text-rose-700 dark:text-rose-300">
                  Seluruh {allFilledUsers.length.toLocaleString('id-ID')} nomor Rekening Berkah Mobile akan dihapus.
                </p>
                <p className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                  Cocok digunakan sebelum Anda mengimpor ulang daftar nomor rekening terbaru secara bersih.
                </p>
              </div>
            )}

            <label
              className="flex items-start gap-2.5 rounded-xl border p-3 cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <input
                type="checkbox"
                checked={confirmDeleteAllChecked}
                onChange={(e) => setConfirmDeleteAllChecked(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded cursor-pointer accent-rose-600"
              />
              <span className="text-[11px] font-semibold leading-snug" style={{ color: 'var(--text-primary)' }}>
                Saya yakin ingin menghapus {deleteAllTargetCount.toLocaleString('id-ID')} nomor Rekening Berkah Mobile tersebut (akun &amp; biodata Dai tetap aman).
              </span>
            </label>
          </div>
        )}
      </AppModal>
    </div>
  );
};
