import React, { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  CheckCircle2,
  Clock,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileSpreadsheet,
  KeyRound,
  RefreshCw,
  Search,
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
} from '../components/DataTableControls';
import { SaveButton } from '../components/SaveButton';
import { AccountManagementView } from './AccountProfileModule';
import { apiService } from '../services/apiService';
import type {
  AccountCredentialRow,
  MenuKey,
  NotificationLogEntry,
  SapadaiStateSnapshot,
  UserAccount,
  WaGatewaySettings,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';

interface AccountAdminModuleProps {
  allUsers: UserAccount[];
  currentUser?: UserAccount;
  gateway?: WaGatewaySettings;
  isLoading?: boolean;
  onSnapshotUpdated: (snapshot: SapadaiStateSnapshot) => void;
  onNotificationLogged?: (entry: NotificationLogEntry) => void;
  onNavigate?: (menu: MenuKey) => void;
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

function isDefaultPasswordValue(pw: string): boolean {
  const s = (pw || '').trim();
  if (!s) return true;
  return s.toLowerCase().includes('silakan ganti kata sandi');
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
  onToast,
}) => {
  const [viewMode, setViewMode] = useState<'directory' | 'mine'>('directory');
  const [accountRows, setAccountRows] = useState<AccountCredentialRow[]>([]);
  const [fetching, setFetching] = useState(false);
  const [showAllPasswords, setShowAllPasswords] = useState(false);
  const [revealedIds, setRevealedIds] = useState<Record<string, boolean>>({});

  // Filters
  const [search, setSearch] = useState('');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'AKTIF' | 'NONAKTIF'>('ALL');
  const [passFilter, setPassFilter] = useState<'ALL' | 'CUSTOM' | 'DEFAULT'>('ALL');

  // Edit Modal
  const [editingRow, setEditingRow] = useState<MergedAccountRow | null>(null);
  const [editWa, setEditWa] = useState('');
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

  const loadAccounts = useCallback(async () => {
    setFetching(true);
    try {
      const res = await apiService.fetchAccountsList();
      if (res.ok) {
        setAccountRows(res.rows);
      } else if (res.error) {
        onToast(res.error);
      }
    } finally {
      setFetching(false);
    }
  }, [onToast]);

  useEffect(() => {
    loadAccounts();
  }, [loadAccounts, allUsers.length]);

  // Merge Account rows from Sheet Akun with allUsers (for active status, gender, synced email)
  const mergedRows = useMemo<MergedAccountRow[]>(() => {
    const userById = new Map<string, UserAccount>();
    allUsers.forEach((u) => userById.set(u.id.trim().toUpperCase(), u));

    const seen = new Set<string>();
    const list: MergedAccountRow[] = [];

    for (const acc of accountRows) {
      const idKey = acc.id.trim().toUpperCase();
      if (!idKey) continue;
      seen.add(idKey);
      const u = userById.get(idKey);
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
  }, [accountRows, allUsers]);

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
  }, [mergedRows, search, genderFilter, statusFilter, passFilter]);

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

  const openEditModal = (row: MergedAccountRow) => {
    setEditingRow(row);
    setEditWa(row.wa || '');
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
    if (!editPass.trim()) {
      onToast('Kata sandi tidak boleh kosong.');
      return;
    }
    setSaveState('saving');
    const res = await apiService.adminUpdateAccount({
      id: editingRow.id,
      nama: editingRow.nama,
      wa: normWa,
      password: editPass.trim(),
    });
    if (res.ok) {
      setSaveState('saved');
      onSnapshotUpdated(res.snapshot);
      await loadAccounts();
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
        'ID Dai': 'SDI140420260101',
        Nama: 'A. HASBAR LUKMAN',
        'WA Saat Ini': '6285299722274',
        Email: 'contoh@gmail.com',
        Password: 'sapadai2026',
      },
      {
        'ID Dai': 'SDA140420260102',
        Nama: 'CONTOH DAIYAH',
        'WA Saat Ini': '6281234567890',
        Email: 'daiyah@gmail.com',
        Password: DEFAULT_PASS_TEXT,
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Dai');
    XLSX.writeFile(wb, 'Template_Import_Akun_Dai_SAPADAI.xlsx');
    onToast('Template Excel Daftar Akun Dai berhasil diunduh.');
  };

  const handleExportExcel = () => {
    const out = filteredRows.map((r) => ({
      'ID Dai': r.id,
      Nama: r.nama,
      'Jenis Kelamin': r.jenisKelamin || (r.genderCode === 'P' ? 'Perempuan' : 'Laki-laki'),
      'WA Saat Ini': r.wa,
      Email: r.email,
      Password: r.password,
      'Status Keaktifan': r.status || (r.isActive ? 'Aktif' : 'Tidak Aktif'),
      'Update Terakhir': r.updatedAtDisplay || '-',
    }));
    const ws = XLSX.utils.json_to_sheet(out);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Daftar Akun');
    XLSX.writeFile(wb, `Daftar_Akun_Dai_SAPADAI_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengekspor ${out.length} data akun ke Excel.`);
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
          if (found !== undefined) return String(row[found] ?? '').trim();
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
          password: password || DEFAULT_PASS_TEXT,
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
      await loadAccounts();
      onToast(
        res.synced
          ? `Import massal selesai: ${res.added} akun baru, ${res.updated} akun diperbarui.`
          : `Import lokal selesai (${res.added} baru, ${res.updated} diperbarui), namun sinkronisasi GAS gagal: ${res.error}`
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

  const showSkeleton = isLoading || fetching || table.isTransitioning;
  const canShowSelfTab = Boolean(currentUser && gateway && onNotificationLogged && onNavigate);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div>
          <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Akun Seluruh Dai &amp; Daiyah
          </h1>
          <p className="mt-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            Khusus Super Admin — Kelola nomor WhatsApp, kata sandi (default tersembunyi), waktu update terakhir, dan import massal Sheet{' '}
            <span className="font-mono-code font-semibold">Akun</span>. Hanya akun berstatus{' '}
            <strong>Aktif</strong> yang dapat masuk ke aplikasi.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canShowSelfTab && (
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
                onClick={() => setViewMode('mine')}
                className="rounded-lg px-3 py-1.5 cursor-pointer transition-all"
                style={{
                  backgroundColor: viewMode === 'mine' ? 'var(--bg-surface)' : 'transparent',
                  color: viewMode === 'mine' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                Akun Saya
              </button>
            </div>
          )}

          {viewMode === 'directory' && (
            <>
              <button
                type="button"
                onClick={loadAccounts}
                disabled={fetching}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold cursor-pointer disabled:opacity-60"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${fetching ? 'animate-spin' : ''}`} />
                <span>Muat Ulang</span>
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

      {viewMode === 'mine' && currentUser && gateway && onNotificationLogged && onNavigate ? (
        <AccountManagementView
          currentUser={currentUser}
          gateway={gateway}
          onSnapshotUpdated={onSnapshotUpdated}
          onNotificationLogged={onNotificationLogged}
          onNavigate={onNavigate}
          onToast={onToast}
        />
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
            sub: 'Sinkron SDM & Sheet Akun',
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
            sub: 'Login otomatis ditolak',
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

      {/* Filter Bar */}
      <div className="surface-card p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1">
          <Search
            className="h-4 w-4 absolute left-3.5 top-1/2 -translate-y-1/2"
            style={{ color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari ID Dai, Nama, Nomor WA (628...), atau Email..."
            className="input-field w-full pl-10 pr-3.5 py-2 text-xs"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2 text-xs">
          <select
            value={genderFilter}
            onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
            className="input-field px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Gender</option>
            <option value="L">Dai (Laki-laki)</option>
            <option value="P">Daiyah (Perempuan)</option>
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'ALL' | 'AKTIF' | 'NONAKTIF')}
            className="input-field px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Status</option>
            <option value="AKTIF">Aktif (Bisa Login)</option>
            <option value="NONAKTIF">Tidak Aktif (Diblokir)</option>
          </select>

          <select
            value={passFilter}
            onChange={(e) => setPassFilter(e.target.value as 'ALL' | 'CUSTOM' | 'DEFAULT')}
            className="input-field px-3 py-2 text-xs font-medium"
          >
            <option value="ALL">Semua Status Sandi</option>
            <option value="CUSTOM">Sandi Sudah Diatur</option>
            <option value="DEFAULT">Sandi Default / Kosong</option>
          </select>

          <button
            type="button"
            onClick={toggleShowAllPasswords}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold cursor-pointer transition-colors"
            style={{
              borderColor: showAllPasswords ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: showAllPasswords ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
              color: showAllPasswords ? 'var(--accent-primary)' : 'var(--text-primary)',
            }}
          >
            {showAllPasswords ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
            <span>{showAllPasswords ? 'Sembunyikan Semua Password' : 'Tampilkan Semua Password'}</span>
          </button>
        </div>
      </div>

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
                <TableSkeletonRows rows={8} columns={8} />
              ) : table.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-10 text-center" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada data akun yang cocok dengan filter pencarian.
                  </td>
                </tr>
              ) : (
                table.paginatedItems.map((row) => {
                  const revealed =
                    revealedIds[row.id] !== undefined ? revealedIds[row.id] : showAllPasswords;
                  return (
                    <tr
                      key={row.id}
                      className="border-b last:border-b-0 transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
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
                        {row.wa || <span style={{ color: 'var(--text-muted)' }}>Belum diisi</span>}
                      </td>
                      <td className="py-3 px-4 font-mono-code text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {row.email || <span style={{ color: 'var(--text-muted)' }}>-</span>}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <div className="inline-flex items-center gap-1.5">
                          {!row.password ? (
                            <span className="text-[11px] font-semibold" style={{ color: 'var(--status-warning)' }}>
                              Belum Diatur
                            </span>
                          ) : revealed ? (
                            <span
                              className="font-mono-code font-semibold"
                              style={{
                                color: row.isDefaultPass ? 'var(--status-warning)' : 'var(--text-primary)',
                              }}
                            >
                              {row.password}
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-1.5 font-mono-code" style={{ color: 'var(--text-primary)' }}>
                              <span>••••••••</span>
                              {row.isDefaultPass && (
                                <span className="text-[10px] font-sans font-semibold" style={{ color: 'var(--status-warning)' }}>
                                  (Default)
                                </span>
                              )}
                            </span>
                          )}
                          {row.password && (
                            <button
                              type="button"
                              onClick={() =>
                                setRevealedIds((prev) => ({
                                  ...prev,
                                  [row.id]: !revealed,
                                }))
                              }
                              className="p-1 rounded-md opacity-70 hover:opacity-100 cursor-pointer"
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
                        <button
                          type="button"
                          onClick={() => openEditModal(row)}
                          className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Edit Akun</span>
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
        subtitle={editingRow ? `ID: ${editingRow.id} · Perubahan otomatis sinkron ke Sheet Akun & SDM` : ''}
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
                <span style={{ color: 'var(--text-primary)' }}>Menyinkronkan ke Google Sheets (Batch 60)...</span>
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
              <Upload className="h-3.5 w-3.5" />
              <span>
                {importing
                  ? 'Mengimpor...'
                  : `Impor ${parsedImportRows.length.toLocaleString('id-ID')} Akun Sekarang`}
              </span>
            </button>
          </div>
        </div>
      </AppModal>
    </div>
  );
};
