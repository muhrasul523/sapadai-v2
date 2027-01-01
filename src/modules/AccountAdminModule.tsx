import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  History,
  KeyRound,
  MonitorSmartphone,
  RefreshCw,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Upload,
  Users,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
  type PageSizeOption,
} from '../components/DataTableControls';
import { SaveButton } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { SuperAdminSessionsPanel } from '../components/SuperAdminSessionsPanel';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { useKelompokFilter } from '../contexts/KelompokFilterContext';
import { AccountManagementView } from './AccountProfileModule';
import { apiService } from '../services/apiService';
import type {
  AccountCredentialRow,
  AccountEditHistoryItem,
  MenuKey,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp, roleLabel } from '../utils/formatters';
import { WaNumberValidatorInline } from '../components/WaNumberValidatedField';
import { validateWaNumberActive } from '../utils/waNumberValidation';

interface AccountAdminModuleProps {
  allUsers: UserAccount[];
  currentUser?: UserAccount;
  gateway?: WaGatewaySettings;
  isLoading?: boolean;
  onSnapshotUpdated: (snapshot: SapadaiStateSnapshot) => void;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onNavigate?: (menu: MenuKey) => void;
  superAdminSessionToken?: string;
  superAdminSessionId?: string;
  onForceSuperAdminLogout?: (reason?: string) => void;
  onToast: (msg: string) => void;
}

type AccountSortKey =
  | 'id'
  | 'nama'
  | 'gender'
  | 'wa'
  | 'email'
  | 'status'
  | 'sandiStatus'
  | 'updatedAt';

interface MergedAccountRow extends AccountCredentialRow {
  genderCode: 'L' | 'P';
  isActive: boolean;
  isDefaultPass: boolean;
  updatedAtDisplay: string;
}

interface ParsedAccountImportRow {
  id: string;
  nama: string;
  wa: string;
  email: string;
  password: string;
  updatedAt?: string;
}

const DEFAULT_PASS_TEXT = '*Silakan ganti kata sandi sekarang*';

function cleanAccText(val: unknown): string {
  if (val === undefined || val === null) return '';
  return String(val).replace(/^'+/, '').trim();
}

function isDefaultPasswordValue(pw: unknown): boolean {
  const s = cleanAccText(pw);
  if (s === '') return true;
  return s.toLowerCase().includes('silakan ganti kata sandi');
}

function forceSheetTextColumns(ws: XLSX.WorkSheet, headerNames: string[]): void {
  const ref = ws['!ref'];
  if (!ref) return;
  const range = XLSX.utils.decode_range(ref);
  const targetCols = new Set<number>();
  for (let c = range.s.c; c <= range.e.c; c++) {
    const headerCell = ws[XLSX.utils.encode_cell({ r: range.s.r, c })];
    const headerText = headerCell ? String(headerCell.v ?? '').trim() : '';
    if (headerNames.includes(headerText)) {
      targetCols.add(c);
    }
  }
  for (let r = range.s.r + 1; r <= range.e.r; r++) {
    targetCols.forEach((c) => {
      const addr = XLSX.utils.encode_cell({ r, c });
      const cell = ws[addr];
      if (cell) {
        const textVal = cell.v === undefined || cell.v === null ? '' : String(cell.v);
        cell.t = 's';
        cell.v = textVal;
        cell.w = textVal;
        cell.z = '@';
      }
    });
  }
}

function generateQuickPassword(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  let out = '';
  for (let i = 0; i < 8; i++) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

export const AccountAdminModule: React.FC<AccountAdminModuleProps> = ({
  allUsers,
  currentUser,
  gateway,
  isLoading = false,
  onSnapshotUpdated,
  onNotificationLogged,
  onNavigate,
  superAdminSessionToken,
  superAdminSessionId,
  onForceSuperAdminLogout,
  onToast,
}) => {
  const { isKelompokFiltered } = useKelompokFilter();
  const [viewMode, setViewMode] = useState<'directory' | 'history' | 'mine' | 'keamanan'>('directory');
  const [accountRows, setAccountRows] = useState<AccountCredentialRow[]>(() =>
    apiService.loadCachedAccounts()
  );
  const [fetching, setFetching] = useState(false);
  const [backgroundSyncing, setBackgroundSyncing] = useState(false);
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Account Edit History state (03_Akun_Riwayat)
  const [historyItems, setHistoryItems] = useState<AccountEditHistoryItem[]>(() =>
    apiService.loadCachedAccountEditHistory()
  );
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historySearch, setHistorySearch] = useState('');
  const [historyFieldFilter, setHistoryFieldFilter] = useState<string>('ALL');
  const [historyPage, setHistoryPage] = useState(1);
  const [historyPageSize, setHistoryPageSize] = useState<PageSizeOption>(20);
  const [historyModalRow, setHistoryModalRow] = useState<MergedAccountRow | null>(null);
  const [historyModalItems, setHistoryModalItems] = useState<AccountEditHistoryItem[]>([]);
  const [historyModalLoading, setHistoryModalLoading] = useState(false);

  // Filters
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('AKTIF');
  const [passFilter, setPassFilter] = useState<'ALL' | 'CUSTOM' | 'DEFAULT'>('ALL');
  const [onlyDuplicateWa, setOnlyDuplicateWa] = useState(false);
  const [showHistoryPasswords, setShowHistoryPasswords] = useState(true);

  // Edit Modal
  const [editingRow, setEditingRow] = useState<MergedAccountRow | null>(null);
  const [editWa, setEditWa] = useState('');
  const [editEmail, setEditEmail] = useState('');
  const [editPass, setEditPass] = useState('');
  const [showEditPass, setShowEditPass] = useState(true);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved'>('idle');

  // Bulk Import Modal
  const [importOpen, setImportOpen] = useState(false);
  const [parsedImportRows, setParsedImportRows] = useState<ParsedAccountImportRow[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importError, setImportError] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{ processed: number; total: number } | null>(
    null
  );

  const loadAccounts = useCallback(
    async (forceFull = false) => {
      const hasAnyData = apiService.loadCachedAccounts().length > 0 || allUsers.length > 0;
      const cfg = apiService.getConfig();

      if (!cfg.gasEndpointUrl.trim()) {
        const cached = apiService.loadCachedAccounts();
        if (cached.length > 0) setAccountRows(cached);
        return;
      }

      if (!hasAnyData && !forceFull) {
        setFetching(true);
        try {
          // Tahap 1: muat halaman pertama (25 baris) agar tabel langsung tampil
          const firstPage = await apiService.fetchAccountsList({ offset: 0, limit: 25 });
          if (firstPage.ok && firstPage.rows.length > 0) {
            setAccountRows(firstPage.rows);
          }
          setFetching(false);

          // Tahap 2: muat sisa data seluruh akun di balik layar
          if (!firstPage.ok || firstPage.total > firstPage.rows.length || firstPage.rows.length === 25) {
            setBackgroundSyncing(true);
            const fullRes = await apiService.fetchAccountsList();
            if (fullRes.ok) {
              setAccountRows(fullRes.rows);
            } else if (fullRes.error) {
              onToast(fullRes.error);
            }
            setBackgroundSyncing(false);
          }
        } finally {
          setFetching(false);
          setBackgroundSyncing(false);
        }
        return;
      }

      // Sudah ada cache/data: sinkronkan diam-diam di balik layar tanpa menghapus baris atau menampilkan skeleton
      setBackgroundSyncing(true);
      try {
        const res = await apiService.fetchAccountsList();
        if (res.ok) {
          setAccountRows(res.rows);
        } else if (res.error && forceFull) {
          onToast(res.error);
        }
      } finally {
        setBackgroundSyncing(false);
      }
    },
    [allUsers.length, onToast]
  );

  useEffect(() => {
    loadAccounts(false);
  }, [loadAccounts]);

  const loadAccountHistory = useCallback(
    async (silent = false) => {
      setHistoryLoading(true);
      try {
        const res = await apiService.listAccountEditHistory({
          limit: 800,
          actor: currentUser
            ? { id: currentUser.id, name: currentUser.namaLengkap, role: currentUser.role }
            : undefined,
        });
        if (res.ok) {
          setHistoryItems(res.items);
        } else if (!silent && res.error) {
          onToast(res.error);
        }
      } finally {
        setHistoryLoading(false);
      }
    },
    [currentUser, onToast]
  );

  useEffect(() => {
    loadAccountHistory(true);
  }, [loadAccountHistory]);

  const openDaiHistoryModal = useCallback(
    async (row: MergedAccountRow) => {
      setHistoryModalRow(row);
      const localMatches = historyItems.filter(
        (it) => String(it.daiId || '').toUpperCase() === row.id.toUpperCase()
      );
      setHistoryModalItems(localMatches);
      setHistoryModalLoading(true);
      try {
        const res = await apiService.listAccountEditHistory({
          daiId: row.id,
          limit: 200,
          actor: currentUser
            ? { id: currentUser.id, name: currentUser.namaLengkap, role: currentUser.role }
            : undefined,
        });
        if (res.ok) {
          setHistoryModalItems(res.items);
        }
      } finally {
        setHistoryModalLoading(false);
      }
    },
    [currentUser, historyItems]
  );

  const filteredHistoryItems = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    const visibleUserIds = new Set(allUsers.map((u) => u.id.trim().toUpperCase()));
    return historyItems.filter((item) => {
      if (isKelompokFiltered && !visibleUserIds.has(String(item.daiId || '').toUpperCase())) {
        return false;
      }
      if (historyFieldFilter !== 'ALL') {
        const label = String(item.perubahanData || '').toLowerCase();
        if (historyFieldFilter === 'WA' && !label.includes('wa')) return false;
        if (historyFieldFilter === 'SANDI' && !label.includes('sandi') && !label.includes('password')) return false;
        if (historyFieldFilter === 'EMAIL' && !label.includes('email')) return false;
        if (historyFieldFilter === 'NAMA' && !label.includes('nama')) return false;
        if (historyFieldFilter === 'STATUS' && !label.includes('status') && !label.includes('role') && !label.includes('peran')) return false;
        if (historyFieldFilter === 'BARU' && !label.includes('baru')) return false;
      }
      if (!q) return true;
      const hay = [
        item.timestamp,
        item.daiId,
        item.namaDai,
        item.actorId,
        item.actorName,
        item.actorRole,
        item.sumber,
        item.perubahanData,
        item.dataAwal,
        item.dataPerubahan,
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [allUsers, historyFieldFilter, historyItems, historySearch, isKelompokFiltered]);

  const numericHistoryPageSize =
    historyPageSize === 'ALL' ? Math.max(1, filteredHistoryItems.length) : historyPageSize;
  const historyTotalPages = Math.max(
    1,
    Math.ceil(filteredHistoryItems.length / numericHistoryPageSize)
  );
  const safeHistoryPage = Math.min(historyPage, historyTotalPages);
  const historyStartIdx = (safeHistoryPage - 1) * numericHistoryPageSize;
  const paginatedHistoryItems =
    historyPageSize === 'ALL'
      ? filteredHistoryItems
      : filteredHistoryItems.slice(historyStartIdx, historyStartIdx + numericHistoryPageSize);

  useEffect(() => {
    setHistoryPage(1);
  }, [historySearch, historyFieldFilter, historyPageSize]);

  // Merge Account rows from Sheet Akun with allUsers (for active status, gender, synced email)
  const mergedRows = useMemo<MergedAccountRow[]>(() => {
    const userById = new Map<string, UserAccount>();
    allUsers.forEach((u) => userById.set(u.id.trim().toUpperCase(), u));

    const seen = new Set<string>();
    const list: MergedAccountRow[] = [];

    for (const acc of accountRows) {
      const idKey = acc.id.trim().toUpperCase();
      if (!idKey) continue;
      const u = userById.get(idKey);
      if (isKelompokFiltered && !u) continue;
      seen.add(idKey);
      const genderCode: 'L' | 'P' =
        u?.gender ||
        (String(acc.jenisKelamin || '').toLowerCase().includes('perempuan') ||
        idKey.startsWith('SDA') ||
        idKey.startsWith('DYT')
          ? 'P'
          : 'L');
      const statusText = u?.statusKeaktifan || acc.status || 'Aktif';
      const isSuper = u?.role === 'super_admin' || u?.roles?.includes('super_admin');
      const isActive = isSuper || String(statusText).trim().toLowerCase() === 'aktif';
      const email = u?.email || acc.email || '';
      const wa = normalizeWhatsApp(acc.wa || u?.whatsapp || '');

      const updatedAtDisplay = (acc.updatedAt || u?.passwordUpdatedAt || '').trim();

      list.push({
        ...acc,
        id: u?.id || acc.id,
        nama: u?.namaLengkap || acc.nama || acc.id,
        wa,
        email,
        status: statusText,
        jenisKelamin: genderCode === 'P' ? 'Perempuan' : 'Laki-laki',
        updatedAt: updatedAtDisplay,
        updatedAtDisplay,
        genderCode,
        isActive,
        isDefaultPass: isDefaultPasswordValue(acc.password),
      });
    }

    // Include users present in SDM/Penempatan that do not yet exist in Sheet Akun
    for (const u of allUsers) {
      const idKey = u.id.trim().toUpperCase();
      if (seen.has(idKey)) continue;
      const isSuper = u.role === 'super_admin' || u.roles?.includes('super_admin');
      const updatedAtDisplay = (u.passwordUpdatedAt || '').trim();
      list.push({
        id: u.id,
        nama: u.namaLengkap,
        wa: normalizeWhatsApp(u.whatsapp || ''),
        email: u.email || '',
        password: '',
        jenisKelamin: u.gender === 'P' ? 'Perempuan' : 'Laki-laki',
        status: u.statusKeaktifan || 'Aktif',
        role: u.role,
        updatedAt: updatedAtDisplay,
        updatedAtDisplay,
        genderCode: u.gender,
        isActive: isSuper || u.statusKeaktifan === 'Aktif',
        isDefaultPass: true,
      });
    }

    return list;
  }, [accountRows, allUsers, isKelompokFiltered]);

  const duplicateWaMap = useMemo(() => {
    const byWa = new Map<string, MergedAccountRow[]>();
    for (const r of mergedRows) {
      const w = normalizeWhatsApp(r.wa);
      if (!w || w.length < 8) continue;
      const list = byWa.get(w) || [];
      list.push(r);
      byWa.set(w, list);
    }
    const dups = new Map<string, MergedAccountRow[]>();
    byWa.forEach((list, w) => {
      if (list.length > 1) dups.set(w, list);
    });
    return dups;
  }, [mergedRows]);

  const duplicateWaAccountCount = useMemo(() => {
    let total = 0;
    duplicateWaMap.forEach((list) => {
      total += list.length;
    });
    return total;
  }, [duplicateWaMap]);

  const stats = useMemo(() => {
    const total = mergedRows.length;
    const aktif = mergedRows.filter((r) => r.isActive).length;
    const nonAktif = total - aktif;
    const defaultPass = mergedRows.filter((r) => r.isDefaultPass).length;
    return { total, aktif, nonAktif, defaultPass };
  }, [mergedRows]);

  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    return mergedRows.filter((r) => {
      if (onlyDuplicateWa) {
        const w = normalizeWhatsApp(r.wa);
        if (!w || !duplicateWaMap.has(w)) return false;
      }
      if (genderFilter !== 'ALL' && r.genderCode !== genderFilter) return false;
      if (statusFilter === 'AKTIF' && !r.isActive) return false;
      if (statusFilter === 'NONAKTIF' && r.isActive) return false;
      if (passFilter === 'DEFAULT' && !r.isDefaultPass) return false;
      if (passFilter === 'CUSTOM' && r.isDefaultPass) return false;
      if (!q) return true;
      return (
        r.id.toLowerCase().includes(q) ||
        r.nama.toLowerCase().includes(q) ||
        r.wa.toLowerCase().includes(q) ||
        r.email.toLowerCase().includes(q) ||
        r.updatedAtDisplay.toLowerCase().includes(q)
      );
    });
  }, [mergedRows, search, genderFilter, statusFilter, passFilter, onlyDuplicateWa, duplicateWaMap]);

  const getSortValue = useCallback((row: MergedAccountRow, key: AccountSortKey) => {
    switch (key) {
      case 'id':
        return row.id;
      case 'nama':
        return row.nama;
      case 'gender':
        return row.genderCode;
      case 'wa':
        return row.wa;
      case 'email':
        return row.email;
      case 'status':
        return row.isActive ? 'Aktif' : row.status || 'Tidak Aktif';
      case 'sandiStatus':
        return row.isDefaultPass ? 'Default' : 'Kustom';
      case 'updatedAt':
        return row.updatedAtDisplay || '';
    }
  }, []);

  const table = useDataTable<MergedAccountRow, AccountSortKey>({
    items: filteredRows,
    initialSortKey: 'id',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue,
  });

  const waConflictRow = useMemo(() => {
    if (!editingRow) return null;
    const norm = normalizeWhatsApp(editWa);
    if (!norm || norm.length < 8) return null;
    const selfId = editingRow.id.trim().toUpperCase();
    return (
      mergedRows.find(
        (r) => r.id.trim().toUpperCase() !== selfId && normalizeWhatsApp(r.wa) === norm
      ) || null
    );
  }, [editingRow, editWa, mergedRows]);

  const openEditModal = (row: MergedAccountRow) => {
    setEditingRow(row);
    setEditWa(row.wa || '');
    setEditEmail(row.email || '');
    setEditPass(row.password || '');
    setShowEditPass(true);
    setSaveState('idle');
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingRow) return;
    const normWa = normalizeWhatsApp(editWa);
    if (!normWa || normWa.length < 10) {
      onToast('Nomor WhatsApp wajib diisi minimal 10 digit (format 628...).');
      return;
    }
    if (waConflictRow) {
      onToast(
        `Nomor WA ${normWa} sudah dipakai oleh ${waConflictRow.nama} (${waConflictRow.id}). Ganti dulu nomor WA akun tersebut agar tidak terjadi WA ganda.`
      );
      return;
    }
    if (!editPass.trim()) {
      onToast('Kata sandi tidak boleh kosong.');
      return;
    }
    setSaveState('saving');
    const waCheck = await validateWaNumberActive(normWa);
    if (!waCheck.okToProceed) {
      setSaveState('idle');
      onToast(`Nomor WhatsApp tidak valid / tidak aktif: ${waCheck.message}`);
      return;
    }
    const res = await apiService.adminUpdateAccount({
      id: editingRow.id,
      nama: editingRow.nama,
      wa: normWa,
      email: editEmail.trim().toLowerCase(),
      password: editPass.trim(),
    });
    if (res.ok) {
      setSaveState('saved');
      onSnapshotUpdated(res.snapshot);
      await loadAccounts(true);
      void loadAccountHistory(true);
      onToast(res.message);
      window.setTimeout(() => {
        setEditingRow(null);
        setSaveState('idle');
      }, 450);
    } else {
      setSaveState('idle');
      onToast(res.message);
    }
  };

  const handleDownloadTemplate = () => {
    const sample = [
      {
        'ID Dai': 'SDI000000000001',
        Nama: 'CONTOH DAI',
        'WA Saat Ini': '6281200000001',
        Email: 'contoh.dai@domain.org',
        Password: 'ganti_sandi_anda',
      },
      {
        'ID Dai': 'SDA000000000002',
        Nama: 'CONTOH DAIYAH',
        'WA Saat Ini': '6281200000002',
        Email: 'contoh.daiyah@domain.org',
        Password: 'ganti_sandi_anda',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    forceSheetTextColumns(ws, ['ID Dai', 'WA Saat Ini', 'Password']);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Dai');
    XLSX.writeFile(wb, 'Template_Import_Akun_Dai_SAPADAI.xlsx');
    onToast('Template Excel Daftar Akun Dai berhasil diunduh.');
  };

  const handleExportExcel = () => {
    const out = filteredRows.map((r) => ({
      'ID Dai': cleanAccText(r.id),
      Nama: cleanAccText(r.nama),
      'Jenis Kelamin': r.jenisKelamin || (r.genderCode === 'P' ? 'Perempuan' : 'Laki-laki'),
      'WA Saat Ini': cleanAccText(r.wa),
      Email: cleanAccText(r.email),
      Password: cleanAccText(r.password),
      'Status Keaktifan': r.status || (r.isActive ? 'Aktif' : 'Tidak Aktif'),
      'Update Terakhir': r.updatedAtDisplay || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(out);
    forceSheetTextColumns(ws, ['ID Dai', 'WA Saat Ini', 'Password']);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Akun');
    XLSX.writeFile(wb, `Daftar_Akun_Dai_SAPADAI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengekspor ${out.length} data akun ke Excel (format teks terjaga).`);
  };

  const handleParseImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setImportError('');
    setImportFileName(file.name);
    setParsedImportRows([]);

    try {
      const buffer = await file.arrayBuffer();
      const wb = XLSX.read(buffer, { type: 'array', raw: false });
      const sheetName =
        wb.SheetNames.find((n) => /daftar\s*dai|akun/i.test(n)) || wb.SheetNames[0];
      const sheet = wb.Sheets[sheetName];
      const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, {
        defval: '',
        raw: false,
      });

      if (rawRows.length === 0) {
        setImportError('File tidak berisi baris data.');
        return;
      }

      const pickVal = (row: Record<string, unknown>, patterns: RegExp[]): string => {
        const keys = Object.keys(row);
        for (const p of patterns) {
          const found = keys.find((k) => p.test(k.trim()));
          if (found !== undefined) return cleanAccText(row[found]);
        }
        return '';
      };

      const parsed: ParsedAccountImportRow[] = [];
      for (const row of rawRows) {
        const id = pickVal(row, [/^id\s*dai$/i, /^dai_id$/i, /^id$/i, /^kode$/i]).toUpperCase();
        const nama = pickVal(row, [/^nama(\s*lengkap)?$/i, /^name$/i]);
        const waRaw = pickVal(row, [/^wa\s*saat\s*ini$/i, /^wa$/i, /^whatsapp$/i, /^no\s*wa$/i]);
        const email = pickVal(row, [/^email$/i, /^alamat\s*email$/i]);
        const password = pickVal(row, [/^password$/i, /^kata\s*sandi$/i, /^sandi$/i]);
        const updatedAt = pickVal(row, [
          /^update\s*terakhir$/i,
          /^last[\s_]*update$/i,
          /^timestamp$/i,
          /^updated[\s_]*at$/i,
        ]);

        if (!id) continue;
        parsed.push({
          id,
          nama: nama || id,
          wa: normalizeWhatsApp(waRaw),
          email,
          password: password !== '' ? password : DEFAULT_PASS_TEXT,
          updatedAt: updatedAt || undefined,
        });
      }

      if (parsed.length === 0) {
        setImportError(
          'Tidak ditemukan kolom "ID Dai" / "ID" pada file. Gunakan template atau file CSV "Daftar Dai".'
        );
        return;
      }
      setParsedImportRows(parsed);
    } catch (err) {
      setImportError(
        `Gagal membaca file: ${err instanceof Error ? err.message : 'Format file tidak didukung.'}`
      );
    }
  };

  const handleConfirmImport = async () => {
    if (parsedImportRows.length === 0) return;
    setImporting(true);
    setImportProgress({ processed: 0, total: parsedImportRows.length });
    try {
      const res = await apiService.batchImportAccounts(parsedImportRows, (prog) => {
        setImportProgress(prog);
      });
      onSnapshotUpdated(res.snapshot);
      await loadAccounts(true);
      void loadAccountHistory(true);
      onToast(
        res.synced
          ? `Impor massal selesai: ${res.added} akun baru, ${res.updated} akun diperbarui.`
          : `Impor selesai (${res.added} baru, ${res.updated} diperbarui), namun sebagian data belum tersimpan penuh: ${res.error}`
      );
      setImportOpen(false);
      setParsedImportRows([]);
      setImportFileName('');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  const toggleShowAllPasswords = () => {
    setShowAllPasswords((prev) => !prev);
    setRevealedIds({});
  };

  const showSkeleton = mergedRows.length === 0 && (isLoading || fetching);
  const canShowSelfTab = Boolean(currentUser && gateway && onNotificationLogged && onNavigate);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Akun Dai &amp; Daiyah
          </h1>
          <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Kelola nomor WhatsApp, kata sandi, dan impor akun. Akun <strong>Tidak Aktif</strong> tetap dapat login dalam mode baca saja (hanya dapat mengedit Profil &amp; Akun).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          <div
            className="inline-flex items-center rounded-xl border p-0.5 text-xs font-semibold"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <button
              type="button"
              onClick={() => setViewMode('directory')}
              className="rounded-lg px-3 py-1.5 cursor-pointer transition-all"
              style={{
                backgroundColor: viewMode === 'directory' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'directory' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              Direktori ({stats.total})
            </button>
            <button
              type="button"
              onClick={() => {
                setViewMode('history');
                void loadAccountHistory(false);
              }}
              className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 cursor-pointer transition-all"
              style={{
                backgroundColor: viewMode === 'history' ? 'var(--bg-surface)' : 'transparent',
                color: viewMode === 'history' ? 'var(--accent-primary)' : 'var(--text-secondary)',
              }}
            >
              <History className="h-3.5 w-3.5" />
              <span>Riwayat Edit ({historyItems.length})</span>
            </button>
            {canShowSelfTab && (
              <button
                type="button"
                onClick={() => setViewMode('mine')}
                className="rounded-lg px-3 py-1.5 cursor-pointer transition-all"
                style={{
                  backgroundColor: viewMode === 'mine' ? 'var(--bg-surface)' : 'transparent',
                  color: viewMode === 'mine' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                Akun Saya
              </button>
            )}
            {currentUser?.role === 'super_admin' && (
              <button
                type="button"
                onClick={() => setViewMode('keamanan')}
                className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 cursor-pointer transition-all"
                style={{
                  backgroundColor: viewMode === 'keamanan' ? 'var(--bg-surface)' : 'transparent',
                  color: viewMode === 'keamanan' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <MonitorSmartphone className="h-3.5 w-3.5" />
                <span>Perangkat Super Admin</span>
              </button>
            )}
          </div>

          {viewMode === 'history' && (
            <button
              type="button"
              onClick={() => loadAccountHistory(false)}
              disabled={historyLoading}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              {historyLoading ? (
                <SmartLoader size="xs" inline tone="accent" context="reload-account-history" label="Memuat..." />
              ) : (
                <>
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Muat Ulang Riwayat</span>
                </>
              )}
            </button>
          )}

          {viewMode === 'directory' && (
            <>
              <button
                type="button"
                onClick={() => loadAccounts(true)}
                disabled={fetching || backgroundSyncing}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                {fetching || backgroundSyncing ? (
                  <SmartLoader size="xs" inline tone="accent" context="reload-accounts" label="Memuat..." />
                ) : (
                  <>
                    <RefreshCw className="h-3.5 w-3.5" />
                    <span>Muat Ulang</span>
                  </>
                )}
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <FileSpreadsheet className="h-3.5 w-3.5" />
                <span>Template</span>
              </button>
              <button
                type="button"
                onClick={handleExportExcel}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Export Excel</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setImportError('');
                  setParsedImportRows([]);
                  setImportFileName('');
                  setImportOpen(true);
                }}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Import CSV/Excel</span>
              </button>
            </>
          )}
        </div>
      </div>

      {viewMode === 'keamanan' && currentUser?.role === 'super_admin' ? (
        <SuperAdminSessionsPanel
          sessionToken={superAdminSessionToken}
          currentSessionId={superAdminSessionId}
          onForceLocalLogout={(reason) => onForceSuperAdminLogout?.(reason)}
          onToast={onToast}
        />
      ) : viewMode === 'mine' && currentUser && gateway && onNotificationLogged && onNavigate ? (
        <AccountManagementView
          currentUser={currentUser}
          gateway={gateway}
          onSnapshotUpdated={onSnapshotUpdated}
          onNotificationLogged={onNotificationLogged}
          onNavigate={onNavigate}
          onToast={onToast}
        />
      ) : viewMode === 'history' ? (
        <div className="space-y-4">
          <UnifiedFilterBar
            searchValue={historySearch}
            onSearchChange={setHistorySearch}
            searchPlaceholder="Cari ID Dai, Nama, Pelaku, WA, Email, atau Sumber perubahan..."
            enableKelompokFilter
            fields={[
              {
                type: 'select',
                id: 'acc-hist-field',
                label: 'Jenis Perubahan',
                value: historyFieldFilter,
                defaultValue: 'ALL',
                placement: 'inline',
                options: [
                  { value: 'ALL', label: 'Semua Perubahan' },
                  { value: 'WA', label: 'Nomor WA' },
                  { value: 'SANDI', label: 'Kata Sandi' },
                  { value: 'EMAIL', label: 'Email' },
                  { value: 'NAMA', label: 'Nama' },
                  { value: 'STATUS', label: 'Status / Role' },
                  { value: 'BARU', label: 'Akun Baru' },
                ],
                onChange: setHistoryFieldFilter,
              },
            ]}
            resultCount={filteredHistoryItems.length}
            totalCount={historyItems.length}
            resultLabel="riwayat"
            trailingSlot={
              currentUser?.role === 'super_admin' ? (
                <button
                  type="button"
                  onClick={() => setShowHistoryPasswords((v) => !v)}
                  className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
                  style={{
                    borderColor: showHistoryPasswords ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor: showHistoryPasswords ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    color: showHistoryPasswords ? 'var(--accent-primary)' : 'var(--text-primary)',
                  }}
                >
                  {showHistoryPasswords ? (
                    <EyeOff className="h-3.5 w-3.5 shrink-0" />
                  ) : (
                    <Eye className="h-3.5 w-3.5 shrink-0" />
                  )}
                  <span>{showHistoryPasswords ? 'Sembunyikan Sandi' : 'Tampilkan Sandi'}</span>
                </button>
              ) : undefined
            }
            onResetAll={() => {
              setHistorySearch('');
              setHistoryFieldFilter('ALL');
            }}
            resetKelompokOnReset
          />

          <div className="surface-card overflow-hidden">
            {historyLoading && historyItems.length === 0 ? (
              <div className="p-10 flex justify-center">
                <SmartLoader size="md" context="admin-account-history" label="Memuat riwayat edit akun..." />
              </div>
            ) : (
              <>
                <div className="overflow-x-auto">
                  <table className="w-full text-xs">
                    <thead>
                      <tr
                        className="border-b text-left"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <th className="py-3 px-3 w-11 text-center font-semibold">No.</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Waktu</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Akun Dai / Daiyah</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Perubahan &amp; Sumber</th>
                        <th className="py-3 px-4 font-semibold">Data Awal → Perubahan</th>
                        <th className="py-3 px-4 font-semibold whitespace-nowrap">Pelaku</th>
                      </tr>
                    </thead>
                    <tbody>
                      {paginatedHistoryItems.length === 0 ? (
                        <tr>
                          <td colSpan={6} className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            Belum ada riwayat perubahan akun yang sesuai dengan filter.
                          </td>
                        </tr>
                      ) : (
                        paginatedHistoryItems.map((item, idx) => (
                          <tr
                            key={item.id}
                            className="border-b last:border-b-0"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {historyStartIdx + idx + 1}
                            </td>
                            <td className="py-3 px-4 font-mono-code text-[11px] tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                              <span className="inline-flex items-center gap-1">
                                <Clock className="h-3 w-3 opacity-65 shrink-0" />
                                <span>{item.timestamp || '-'}</span>
                              </span>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {item.namaDai || item.daiId}
                              </div>
                              <div className="font-mono-code text-[11px] font-bold" style={{ color: 'var(--accent-primary)' }}>
                                {item.daiId}
                              </div>
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {item.perubahanData || '-'}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {item.sumber || '-'}
                              </div>
                            </td>
                            <td className="py-3 px-4">
                              {(() => {
                                const isPasswordChange = /sandi|password/i.test(item.perubahanData || '');
                                const hideVal =
                                  isPasswordChange &&
                                  (!showHistoryPasswords || currentUser?.role !== 'super_admin');
                                return (
                                  <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[11px]">
                                    <span
                                      className="rounded-md px-2 py-0.5 line-through opacity-80"
                                      style={{
                                        backgroundColor: 'var(--bg-surface-muted)',
                                        color: 'var(--text-secondary)',
                                      }}
                                    >
                                      {hideVal ? '••••••••' : item.dataAwal || '-'}
                                    </span>
                                    <ArrowRight className="h-3 w-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                                    <span
                                      className="rounded-md px-2 py-0.5 font-bold"
                                      style={{
                                        backgroundColor: 'var(--semantic-success-bg)',
                                        color: 'var(--semantic-success-text)',
                                      }}
                                    >
                                      {hideVal ? '••••••••' : item.dataPerubahan || '-'}
                                    </span>
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="py-3 px-4 whitespace-nowrap">
                              <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                                {item.actorName || 'Sistem'}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {item.actorId ? `${item.actorId} · ` : ''}
                                {item.actorRole ? roleLabel(item.actorRole as never) || item.actorRole : '-'}
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <TablePagination
                  page={safeHistoryPage}
                  totalPages={historyTotalPages}
                  pageSize={historyPageSize}
                  totalItems={filteredHistoryItems.length}
                  startIndex={historyStartIdx}
                  endIndex={Math.min(historyStartIdx + numericHistoryPageSize, filteredHistoryItems.length)}
                  onPageChange={setHistoryPage}
                  onPageSizeChange={setHistoryPageSize}
                  itemLabel="riwayat"
                />
              </>
            )}
          </div>
        </div>
      ) : (
        <>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          {
            label: 'Total Akun',
            value: stats.total,
            icon: Users,
            accent: 'var(--accent-primary)',
            sub: 'Terhubung dengan data SDM & Akun',
          },
          {
            label: 'Aktif (Bisa Login)',
            value: stats.aktif,
            icon: ShieldCheck,
            accent: 'var(--status-success)',
            sub: 'Status keaktifan Aktif',
          },
          {
            label: 'Tidak Aktif',
            value: stats.nonAktif,
            icon: ShieldAlert,
            accent: 'var(--status-danger)',
            sub: 'Mode baca saja (Profil & Akun aktif)',
          },
          {
            label: 'Sandi Default / Kosong',
            value: stats.defaultPass,
            icon: KeyRound,
            accent: 'var(--status-warning)',
            sub: 'Belum ganti kata sandi',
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
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {card.sub}
              </div>
            </div>
          );
        })}
      </div>

      {/* Peringatan Nomor WA Ganda */}
      {duplicateWaMap.size > 0 && (
        <div
          className="rounded-2xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            borderColor: 'var(--status-danger)',
            backgroundColor: 'var(--semantic-danger-bg)',
            color: 'var(--semantic-danger-text)',
          }}
        >
          <div className="flex items-start gap-2.5 text-xs">
            <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
            <div>
              <div className="font-bold">
                Terdeteksi {duplicateWaMap.size} Nomor WhatsApp Ganda ({duplicateWaAccountCount} akun terkait)
              </div>
              <p className="text-[11px] opacity-90 mt-0.5">
                Nomor WA yang sama pada 2 akun dapat menyebabkan salah akun saat login via WA. Klik tombol di kanan untuk meninjau dan merapikan nomor WA ganda.
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => {
              setOnlyDuplicateWa((prev) => {
                const next = !prev;
                if (next) setStatusFilter('ALL');
                return next;
              });
            }}
            className="shrink-0 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer border"
            style={{
              backgroundColor: onlyDuplicateWa ? 'var(--status-danger)' : 'var(--bg-surface)',
              color: onlyDuplicateWa ? '#ffffff' : 'var(--status-danger)',
              borderColor: 'var(--status-danger)',
            }}
          >
            {onlyDuplicateWa
              ? 'Tampilkan Semua Akun'
              : `Tampilkan WA Ganda (${duplicateWaAccountCount})`}
          </button>
        </div>
      )}

      {/* Baris Filter Terpadu */}
      <UnifiedFilterBar
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari ID Dai, Nama, WA, atau Email..."
        enableKelompokFilter
        fields={[
          {
            type: 'segmented',
            id: 'acc-status',
            label: 'Status Akun',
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
            id: 'acc-gender',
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
          {
            type: 'segmented',
            id: 'acc-pass',
            label: 'Status Sandi',
            value: passFilter,
            defaultValue: 'ALL',
            placement: 'popover',
            options: [
              { value: 'ALL', label: 'Semua' },
              { value: 'CUSTOM', label: 'Sudah Diatur' },
              { value: 'DEFAULT', label: 'Default / Kosong' },
            ],
            onChange: (v) => setPassFilter(v as 'ALL' | 'CUSTOM' | 'DEFAULT'),
          },
        ]}
        sort={{
          options: [
            { value: 'nama', label: 'Nama Lengkap' },
            { value: 'id', label: 'ID Dai' },
            { value: 'status', label: 'Status Akun' },
            { value: 'sandiStatus', label: 'Status Sandi' },
            { value: 'updatedAt', label: 'Terakhir Diperbarui' },
          ],
          sortKey: table.sortKey,
          sortDir: table.sortDir,
          onChangeKey: (k) => table.setSort(k as AccountSortKey, k === 'updatedAt' ? 'desc' : 'asc'),
          onToggleDir: () => table.toggleSort(table.sortKey),
        }}
        trailingSlot={
          <button
            type="button"
            onClick={toggleShowAllPasswords}
            className="h-9 inline-flex items-center justify-center gap-1.5 rounded-lg border px-2.5 text-xs font-bold cursor-pointer transition-colors whitespace-nowrap shrink-0"
            style={{
              borderColor: showAllPasswords ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: showAllPasswords ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
              color: showAllPasswords ? 'var(--accent-primary)' : 'var(--text-primary)',
            }}
          >
            {showAllPasswords ? <EyeOff className="h-3.5 w-3.5 shrink-0" /> : <Eye className="h-3.5 w-3.5 shrink-0" />}
            <span>{showAllPasswords ? 'Tutup Sandi' : 'Lihat Sandi'}</span>
          </button>
        }
        resultCount={filteredRows.length}
        totalCount={mergedRows.length}
        resultLabel="akun"
        onResetAll={() => {
          setSearch('');
          setGenderFilter('ALL');
          setStatusFilter('AKTIF');
          setPassFilter('ALL');
          setOnlyDuplicateWa(false);
        }}
        resetKelompokOnReset
      />

      {/* Data Table */}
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
                  label="ID Dai"
                  sortKey="id"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Nama Lengkap"
                  sortKey="nama"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="WhatsApp"
                  sortKey="wa"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Email (Profil Dai)"
                  sortKey="email"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Password"
                  sortKey="sandiStatus"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                  className="w-[225px] min-w-[225px] max-w-[225px]"
                />
                <SortableHeader
                  label="Update Terakhir"
                  sortKey="updatedAt"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <SortableHeader
                  label="Status Login"
                  sortKey="status"
                  activeKey={table.sortKey}
                  direction={table.sortDir}
                  onToggle={table.toggleSort}
                />
                <th className="py-3 px-4 text-right font-semibold">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {showSkeleton ? (
                <TableSkeletonRows rows={8} columns={9} />
              ) : table.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={9} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada data akun yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                table.paginatedItems.map((row, idx) => {
                  const revealed =
                    revealedIds[row.id] !== undefined ? revealedIds[row.id] : showAllPasswords;
                  const passStr = cleanAccText(row.password);
                  const hasPass = passStr !== '';
                  return (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                        {table.startIndex + idx + 1}
                      </td>
                      <td className="py-3 px-4 font-mono-code font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                        {row.id}
                      </td>
                      <td className="py-3 px-4">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {row.nama}
                        </div>
                        <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {row.genderCode === 'P' ? 'Daiyah (Perempuan)' : 'Dai (Laki-laki)'}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-code tabular-nums whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                        {row.wa ? (
                          <div className="flex items-center gap-1.5">
                            <span>{row.wa}</span>
                            {duplicateWaMap.has(normalizeWhatsApp(row.wa)) && (
                              <span
                                className="rounded-md px-1.5 py-0.5 text-[10px] font-sans font-bold"
                                style={{
                                  backgroundColor: 'var(--semantic-danger-bg)',
                                  color: 'var(--semantic-danger-text)',
                                }}
                                title={`Dipakai bersama: ${(duplicateWaMap.get(normalizeWhatsApp(row.wa)) || [])
                                  .filter((x) => x.id !== row.id)
                                  .map((x) => `${x.nama} (${x.id})`)
                                  .join(', ')}`}
                              >
                                WA Ganda
                              </span>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>Belum diisi</span>
                        )}
                      </td>
                      <td className="py-3 px-4 font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {row.email || <span style={{ color: 'var(--text-muted)' }}>-</span>}
                      </td>
                      <td className="py-3 px-4 w-[225px] min-w-[225px] max-w-[225px] align-middle">
                        <div className="flex items-center justify-between gap-2 w-[193px]">
                          {!hasPass ? (
                            <span className="text-[11px] font-semibold truncate" style={{ color: 'var(--status-warning)' }}>
                              Belum Diatur
                            </span>
                          ) : revealed ? (
                            <div
                              title={passStr}
                              className="min-w-0 flex-1 overflow-x-auto whitespace-nowrap font-mono-code font-semibold select-all"
                              style={{
                                color: row.isDefaultPass ? 'var(--status-warning)' : 'var(--text-primary)',
                                scrollbarWidth: 'none',
                              }}
                            >
                              {passStr}
                            </div>
                          ) : (
                            <div className="min-w-0 flex-1 flex items-center gap-1.5 font-mono-code whitespace-nowrap overflow-hidden" style={{ color: 'var(--text-primary)' }}>
                              <span>••••••••</span>
                              {row.isDefaultPass && (
                                <span className="text-[10px] font-sans font-semibold" style={{ color: 'var(--status-warning)' }}>
                                  (Default)
                                </span>
                              )}
                            </div>
                          )}
                          {hasPass && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [row.id]: !revealed,
                                }))
                              }
                              className="p-1 rounded-md opacity-75 hover:opacity-100 cursor-pointer shrink-0"
                              style={{ color: 'var(--text-muted)' }}
                              title={revealed ? 'Sembunyikan password' : 'Lihat password'}
                            >
                              {revealed ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                            </button>
                          )}
                        </div>
                      </td>
                      <td className="py-3 px-4 font-mono-code text-[11px] tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {row.updatedAtDisplay ? (
                          <span className="inline-flex items-center gap-1">
                            <Clock className="h-3 w-3 shrink-0 opacity-70" />
                            <span>{row.updatedAtDisplay}</span>
                          </span>
                        ) : (
                          <span style={{ color: 'var(--text-muted)' }}>-</span>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <span
                          className="inline-flex items-center gap-1 font-bold text-[11px]"
                          style={{
                            color: row.isActive ? 'var(--status-success)' : 'var(--status-danger)',
                          }}
                        >
                          {row.isActive ? (
                            <CheckCircle2 className="h-3.5 w-3.5" />
                          ) : (
                            <ShieldAlert className="h-3.5 w-3.5" />
                          )}
                          {row.status || (row.isActive ? 'Aktif' : 'Tidak Aktif')}
                        </span>
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center justify-end gap-1.5">
                          <button
                            type="button"
                            onClick={() => void openDaiHistoryModal(row)}
                            className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                            title="Lihat riwayat edit akun ini"
                          >
                            <History className="h-3 w-3" />
                            <span>Riwayat</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => openEditModal(row)}
                            className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                          >
                            <Edit3 className="h-3 w-3" />
                            <span>Edit Akun</span>
                          </button>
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
          itemLabel="akun"
        />
      </div>
        </>
      )}

      {/* Modal Edit Akun */}
      <AppModal
        open={Boolean(editingRow)}
        onClose={() => setEditingRow(null)}
        title={editingRow ? `Edit Akun — ${editingRow.nama}` : 'Edit Akun'}
        subtitle={editingRow ? `ID: ${editingRow.id} · Perubahan otomatis memperbarui data akun & SDM` : ''}
        maxWidthClass="max-w-lg"
      >
        {editingRow && (
          <form onSubmit={handleSaveEdit} className="space-y-4 text-xs">
            <div
              className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <div>
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Status Keaktifan (dari Menu Penempatan Dai)
                </div>
                <div
                  className="font-bold"
                  style={{
                    color: editingRow.isActive ? 'var(--status-success)' : 'var(--status-danger)',
                  }}
                >
                  {editingRow.status || 'Aktif'} ({editingRow.isActive ? 'Diizinkan Login' : 'Diblokir Login'})
                </div>
              </div>
              <div className="text-right">
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Email (diatur di Profil Dai)
                </div>
                <div className="font-mono-code font-semibold" style={{ color: 'var(--text-primary)' }}>
                  {editingRow.email || 'Belum diisi'}
                </div>
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nomor WhatsApp Aktif (Format 628...) <span className="text-red-500">*</span>
              </label>
              <input
                type="tel"
                value={editWa}
                onChange={(e) => setEditWa(e.target.value)}
                onBlur={() => setEditWa((v) => (v ? normalizeWhatsApp(v) : ''))}
                placeholder="Contoh: 6281234567890"
                className="input-field w-full px-3.5 py-2.5 font-mono-code tabular-nums"
                required
              />
              {waConflictRow && (
                <div
                  className="mt-1.5 rounded-xl border p-2.5 text-[11px] flex items-start gap-2 font-semibold"
                  style={{
                    borderColor: 'var(--status-danger)',
                    backgroundColor: 'var(--semantic-danger-bg)',
                    color: 'var(--semantic-danger-text)',
                  }}
                >
                  <AlertCircle className="h-3.5 w-3.5 shrink-0 mt-0.5" />
                  <span>
                    Nomor ini sudah dipakai oleh <strong>{waConflictRow.nama}</strong> ({waConflictRow.id}). Sistem menolak WA ganda agar tidak menimpa/salah akun saat login.
                  </span>
                </div>
              )}
              <WaNumberValidatorInline phone={editWa} compact />
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Alamat Email (Opsional)
              </label>
              <input
                type="email"
                value={editEmail}
                onChange={(e) => setEditEmail(e.target.value)}
                placeholder="Contoh: nama@domain.org"
                className="input-field w-full px-3.5 py-2.5 font-mono-code"
              />
              <p className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                Perubahan WA, email, dan kata sandi (lama → baru) otomatis tercatat di Riwayat Edit Akun &amp; Riwayat Aktivitas.
              </p>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Kata Sandi Login <span className="text-red-500">*</span>
                </label>
                <button
                  type="button"
                  onClick={() => {
                    setEditPass(generateQuickPassword());
                    setShowEditPass(true);
                  }}
                  className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline cursor-pointer"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  <Sparkles className="h-3 w-3" />
                  <span>Buat Sandi Acak</span>
                </button>
              </div>
              <div className="relative">
                <input
                  type={showEditPass ? 'text' : 'password'}
                  value={editPass}
                  onChange={(e) => setEditPass(e.target.value)}
                  placeholder="Masukkan kata sandi akun"
                  className="input-field w-full pl-3.5 pr-10 py-2.5 font-mono-code"
                  required
                />
                <button
                  type="button"
                  onClick={() => setShowEditPass((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 p-1 cursor-pointer"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {showEditPass ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={() => setEditingRow(null)}
                className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
              >
                Batal
              </button>
              <SaveButton
                type="submit"
                state={saveState}
                label="Simpan Perubahan Akun"
                savingLabel="Menyimpan..."
                savedLabel="Tersimpan!"
              />
            </div>
          </form>
        )}
      </AppModal>

      {/* Modal Import Massal Akun */}
      <AppModal
        open={importOpen}
        onClose={() => !importing && setImportOpen(false)}
        title="Import Massal Daftar Akun Dai (CSV / Excel)"
        subtitle="Kompatibel langsung dengan file 'Daftar Dai.csv' (kolom: ID Dai, Nama, WA Saat Ini, Email, Password)."
        maxWidthClass="max-w-3xl"
      >
        <div className="space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <label className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer">
              <Upload className="h-4 w-4" />
              <span>{importFileName ? 'Ganti File CSV / Excel' : 'Pilih File CSV / Excel'}</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleParseImportFile}
                disabled={importing}
                className="hidden"
              />
            </label>
            <button
              type="button"
              onClick={handleDownloadTemplate}
              className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
            >
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>Unduh Template Excel</span>
            </button>
          </div>

          {importError && (
            <div
              className="rounded-xl border p-3 flex items-start gap-2 font-medium"
              style={{
                borderColor: 'var(--status-danger)',
                color: 'var(--status-danger)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
              <span>{importError}</span>
            </div>
          )}

          {parsedImportRows.length > 0 && (
            <div className="space-y-3">
              <div
                className="rounded-xl border p-3 flex flex-wrap items-center justify-between gap-2"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                }}
              >
                <div className="font-bold" style={{ color: 'var(--accent-primary)' }}>
                  File: {importFileName} — {parsedImportRows.length.toLocaleString('id-ID')} baris akun siap diimpor
                </div>
                <span className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Nomor WA otomatis dinormalisasi ke 628...
                </span>
              </div>

              <div className="max-h-60 overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-[11px]">
                  <thead>
                    <tr style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}>
                      <th className="py-2 px-3 text-left">ID Dai</th>
                      <th className="py-2 px-3 text-left">Nama</th>
                      <th className="py-2 px-3 text-left">WA (628...)</th>
                      <th className="py-2 px-3 text-left">Email</th>
                      <th className="py-2 px-3 text-left">Password</th>
                    </tr>
                  </thead>
                  <tbody>
                    {parsedImportRows.slice(0, 20).map((r, i) => (
                      <tr key={`${r.id}-${i}`} className="border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="py-1.5 px-3 font-mono-code font-bold">{r.id}</td>
                        <td className="py-1.5 px-3">{r.nama}</td>
                        <td className="py-1.5 px-3 font-mono-code">{r.wa || '-'}</td>
                        <td className="py-1.5 px-3 font-mono-code">{r.email || '-'}</td>
                        <td className="py-1.5 px-3 font-mono-code">
                          {isDefaultPasswordValue(r.password) ? 'Default' : '••••••••'}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {parsedImportRows.length > 20 && (
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Menampilkan pratinjau 20 dari {parsedImportRows.length.toLocaleString('id-ID')} baris.
                </p>
              )}
            </div>
          )}

          {importProgress && (
            <div className="space-y-1.5">
              <div className="flex justify-between text-[11px] font-semibold tabular-nums">
                <span style={{ color: 'var(--text-primary)' }}>Menyimpan daftar akun...</span>
                <span style={{ color: 'var(--accent-primary)' }}>
                  {importProgress.processed} / {importProgress.total}
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                <div
                  className="h-full transition-all"
                  style={{
                    width: `${Math.round((importProgress.processed / Math.max(1, importProgress.total)) * 100)}%`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <button
              type="button"
              disabled={importing}
              onClick={() => setImportOpen(false)}
              className="btn-secondary rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={importing || parsedImportRows.length === 0}
              onClick={handleConfirmImport}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {importing ? (
                <SmartLoader size="xs" inline tone="inherit" context="import-accounts" label="Mengimpor..." />
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    Impor {parsedImportRows.length.toLocaleString('id-ID')} Akun Sekarang
                  </span>
                </>
              )}
            </button>
          </div>
        </div>
      </AppModal>

      {/* Modal Riwayat Edit Akun Per Dai / Daiyah */}
      <AppModal
        open={Boolean(historyModalRow)}
        onClose={() => setHistoryModalRow(null)}
        title={historyModalRow ? `Riwayat Edit Akun — ${historyModalRow.nama}` : 'Riwayat Edit Akun'}
        subtitle={
          historyModalRow
            ? `ID: ${historyModalRow.id} · Log perubahan WA, kata sandi (lama → baru), email, nama & status`
            : ''
        }
        maxWidthClass="max-w-3xl"
      >
        {historyModalLoading && historyModalItems.length === 0 ? (
          <div className="py-10 flex justify-center">
            <SmartLoader size="md" context="modal-account-history" label="Memuat riwayat akun..." />
          </div>
        ) : historyModalItems.length === 0 ? (
          <div className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
            Belum ada catatan perubahan akun untuk {historyModalRow?.nama || 'akun ini'}.
          </div>
        ) : (
          <div className="max-h-[60vh] overflow-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs">
              <thead>
                <tr
                  className="border-b text-left"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-secondary)',
                  }}
                >
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Waktu</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Perubahan</th>
                  <th className="py-2.5 px-3 font-semibold">Awal → Perubahan</th>
                  <th className="py-2.5 px-3 font-semibold whitespace-nowrap">Pelaku</th>
                </tr>
              </thead>
              <tbody>
                {historyModalItems.map((it) => {
                  const isPasswordChange = /sandi|password/i.test(it.perubahanData || '');
                  const hideVal =
                    isPasswordChange &&
                    (!showHistoryPasswords || currentUser?.role !== 'super_admin');
                  return (
                    <tr key={it.id} className="border-b last:border-b-0" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-2.5 px-3 font-mono-code text-[11px] tabular-nums whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                        {it.timestamp || '-'}
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {it.perubahanData || '-'}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {it.sumber || '-'}
                        </div>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="flex flex-wrap items-center gap-1.5 font-mono-code text-[11px]">
                          <span
                            className="rounded-md px-2 py-0.5 line-through opacity-80"
                            style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}
                          >
                            {hideVal ? '••••••••' : it.dataAwal || '-'}
                          </span>
                          <ArrowRight className="h-3 w-3 shrink-0" style={{ color: 'var(--text-muted)' }} />
                          <span
                            className="rounded-md px-2 py-0.5 font-bold"
                            style={{ backgroundColor: 'var(--semantic-success-bg)', color: 'var(--semantic-success-text)' }}
                          >
                            {hideVal ? '••••••••' : it.dataPerubahan || '-'}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 whitespace-nowrap">
                        <div className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                          {it.actorName || 'Sistem'}
                        </div>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {it.actorRole ? roleLabel(it.actorRole as never) || it.actorRole : '-'}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </AppModal>
    </div>
  );
};
