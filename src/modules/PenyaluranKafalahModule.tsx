import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertTriangle,
  Banknote,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  CreditCard,
  Download,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  History,
  Info,
  Link2,
  ListChecks,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  Trash2,
  Upload,
  Wallet,
  X,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { PenyaluranAjuanTab } from './PenyaluranAjuanTab';
import { sortProvinsiByCode } from '../services/wilayahService';
import type {
  AuthRole,
  KafalahPenyaluranItem,
  KafalahPenyaluranStatus,
  KafalahRecord,
  KafalahTanggunganRule,
  KelompokDai,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  PlacementHistoryItem,
  UserAccount,
} from '../types/sapadai';
import {
  formatDateId,
  formatNumericInputDisplay,
  formatRupiah,
  formatSignedNumericInputDisplay,
  parseSignedNumericInputValue,
  sanitizeWholeNumberText,
} from '../utils/formatters';
import {
  buildLatestReportMaps,
  bulanLaporanToYearMonth,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from '../utils/kafalahCalculation';
import {
  formatYearMonthId,
  normalizeYearMonth,
} from '../utils/kafalahTanggunganHelpers';
import { getCanonicalDaiName } from '../utils/kinerjaHelpers';
import { normalizeDigitsOnly } from '../utils/profileHelpers';

interface PenyaluranKafalahModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  allUsers: UserAccount[];
  kelompokList: KelompokDai[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  leaves: LeaveRequest[];
  placementHistory: PlacementHistoryItem[];
  kafalahRecords: KafalahRecord[];
  disbursements: KafalahPenyaluranItem[];
  quotaCutiSemester: number;
  isLoading?: boolean;
  onSaveDisbursements: (
    items: KafalahPenyaluranItem | KafalahPenyaluranItem[],
    meta?: { fileName?: string }
  ) => Promise<{ ok: boolean; savedCount?: number; error?: string }>;
  onDeleteDisbursement: (id: string) => Promise<{ ok: boolean; error?: string }>;
  onRefresh: () => void | Promise<void>;
  onNavigateToAdmin?: () => void;
  onNavigateToHistory?: () => void;
  onToast: (type: 'success' | 'error' | 'info', text: string) => void;
}

type SortKey =
  | 'namaDai'
  | 'rekeningBerkah'
  | 'totalKafalah'
  | 'tanggunganDpp'
  | 'kafalahDisalurkan'
  | 'kafalahBelumTersalurkan'
  | 'statusPenyaluran';

type StatusFilterKey =
  | 'SEMUA'
  | 'BELUM_DISALURKAN'
  | 'SEBAGIAN'
  | 'LUNAS'
  | 'SUDAH_DISALURKAN'
  | 'BELUM_LUNAS'
  | 'DITANGGUNG_DAERAH'
  | 'BELUM_ADA_TAGIHAN'
  | 'KEJANGGALAN'
  | 'LEBIH_BAYAR'
  | 'KOREKSI_MINUS';

interface ImportPreviewRow {
  rowNum: number;
  rawRekening: string;
  rekeningClean: string;
  rawNama: string;
  rawTanggal: string;
  tanggalYmd: string;
  rawNominal: string;
  nominal: number;
  rawBulan: string;
  bulanYm: string;
  keterangan: string;
  matchedUser: UserAccount | null;
  matchedBy: 'rekening' | 'none';
  namaAutoMapped: boolean;
  tagihanLajnah: number;
  sudahDiDb: number;
  dbItemCount: number;
  fromLegacyKafalah: boolean;
  prevInFile: number;
  prevFileRowNums: number[];
  sudahDisalurkanSebelum: number;
  sisaSebelum: number;
  batchTotalNet: number;
  batchRowCount: number;
  batchRowNums: number[];
  sisaAkhirFile: number;
  status: 'valid' | 'warning' | 'error';
  warningKind?: 'negative' | 'overpayment' | 'zero_bill';
  message: string;
}

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  februari: 2,
  feb: 2,
  maret: 3,
  mar: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  juli: 7,
  jul: 7,
  agustus: 8,
  agt: 8,
  agu: 8,
  aug: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  november: 11,
  nov: 11,
  desember: 12,
  des: 12,
  dec: 12,
};

function getTodayYmd(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentYm(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

function stepYearMonth(ym: string, delta: number): string {
  const norm = normalizeYearMonth(ym) || getCurrentYm();
  const [yStr, mStr] = norm.split('-');
  const dt = new Date(Number(yStr), Number(mStr) - 1 + delta, 1);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}`;
}

function excelSerialToDate(serial: number): Date | null {
  if (!Number.isFinite(serial) || serial < 20000 || serial > 90000) return null;
  const utcDays = Math.floor(serial - 25569);
  const utcVal = utcDays * 86400 * 1000;
  const dt = new Date(utcVal);
  return Number.isNaN(dt.getTime()) ? null : dt;
}

function parseFlexibleDateYmd(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = String(raw.getMonth() + 1).padStart(2, '0');
    const d = String(raw.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  if (typeof raw === 'number') {
    const dt = excelSerialToDate(raw);
    if (dt) {
      const y = dt.getUTCFullYear();
      const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
      const d = String(dt.getUTCDate()).padStart(2, '0');
      return `${y}-${m}-${d}`;
    }
  }
  const s = String(raw).replace(/^'+/, '').trim();
  if (!s) return '';
  const mIso = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})/);
  if (mIso) {
    const y = Number(mIso[1]);
    const mo = Number(mIso[2]);
    const da = Number(mIso[3]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
  }
  const mDmy = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})/);
  if (mDmy) {
    const da = Number(mDmy[1]);
    const mo = Number(mDmy[2]);
    const y = Number(mDmy[3]);
    if (mo >= 1 && mo <= 12 && da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
  }
  const mIndo = s.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (mIndo && MONTH_NAME_MAP[mIndo[2]]) {
    const da = Number(mIndo[1]);
    const mo = MONTH_NAME_MAP[mIndo[2]];
    const y = Number(mIndo[3]);
    if (da >= 1 && da <= 31) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(da).padStart(2, '0')}`;
    }
  }
  return '';
}

function parseFlexibleMonthYm(raw: unknown, fallbackYm: string): string {
  if (raw === null || raw === undefined || raw === '') return fallbackYm;
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, '0')}`;
  }
  if (typeof raw === 'number') {
    const dt = excelSerialToDate(raw);
    if (dt) {
      return `${dt.getUTCFullYear()}-${String(dt.getUTCMonth() + 1).padStart(2, '0')}`;
    }
  }
  const s = String(raw).replace(/^'+/, '').trim();
  if (!s) return fallbackYm;
  const direct = normalizeYearMonth(s);
  if (direct) return direct;
  const fromBulan = bulanLaporanToYearMonth(s);
  if (fromBulan) return fromBulan;
  const mMy = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (mMy) {
    const mo = Number(mMy[1]);
    const y = Number(mMy[2]);
    if (mo >= 1 && mo <= 12) return `${y}-${String(mo).padStart(2, '0')}`;
  }
  const mName = s.toLowerCase().match(/([a-z]+)[\s-]+(\d{4})/);
  if (mName && MONTH_NAME_MAP[mName[1]]) {
    return `${mName[2]}-${String(MONTH_NAME_MAP[mName[1]]).padStart(2, '0')}`;
  }
  const mNameRev = s.toLowerCase().match(/(\d{4})[\s-]+([a-z]+)/);
  if (mNameRev && MONTH_NAME_MAP[mNameRev[2]]) {
    return `${mNameRev[1]}-${String(MONTH_NAME_MAP[mNameRev[2]]).padStart(2, '0')}`;
  }
  return '';
}

function parseFlexibleNominal(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) {
    return Math.round(raw);
  }
  const s = String(raw ?? '').trim();
  if (!s) return 0;
  // Deteksi tanda minus: "-200.000", "-Rp 200.000", "Rp -200.000", atau format akuntansi "(200.000)"
  const isAccountingNeg = /^\(.*\)$/.test(s);
  const stripped = s.replace(/rp\.?/gi, '').replace(/\s+/g, '');
  const hasLeadingMinus = stripped.startsWith('-') || isAccountingNeg;
  // If ends with ,00 or .00 decimal cents, trim cents
  const noCents = stripped.replace(/[,.]00\)?$/, '');
  const digits = noCents.replace(/\D/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  if (!Number.isFinite(num)) return 0;
  return hasLeadingMinus ? -Math.round(num) : Math.round(num);
}

function normalizeHeaderKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

function getRowFieldByAliases(row: Record<string, unknown>, aliases: string[]): unknown {
  const entries = Object.entries(row);
  for (const alias of aliases) {
    const found = entries.find(([k]) => normalizeHeaderKey(k) === alias);
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return found[1];
    }
  }
  for (const alias of aliases) {
    const found = entries.find(([k]) => normalizeHeaderKey(k).includes(alias));
    if (found && found[1] !== undefined && found[1] !== null && String(found[1]).trim() !== '') {
      return found[1];
    }
  }
  return '';
}

function getStatusBadgeStyle(status: KafalahPenyaluranStatus): {
  bg: string;
  color: string;
  border: string;
} {
  switch (status) {
    case 'Lunas':
      return {
        bg: 'rgba(22, 163, 74, 0.12)',
        color: '#15803d',
        border: 'rgba(22, 163, 74, 0.30)',
      };
    case 'Sebagian':
      return {
        bg: 'rgba(217, 119, 6, 0.12)',
        color: '#b45309',
        border: 'rgba(217, 119, 6, 0.30)',
      };
    case 'Belum Disalurkan':
      return {
        bg: 'rgba(220, 38, 38, 0.10)',
        color: '#b91c1c',
        border: 'rgba(220, 38, 38, 0.28)',
      };
    case 'Ditanggung Daerah':
      return {
        bg: 'rgba(37, 99, 235, 0.10)',
        color: '#1d4ed8',
        border: 'rgba(37, 99, 235, 0.25)',
      };
    default:
      return {
        bg: 'var(--bg-surface-muted)',
        color: 'var(--text-muted)',
        border: 'var(--border-subtle)',
      };
  }
}

export const PenyaluranKafalahModule: React.FC<PenyaluranKafalahModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  allUsers,
  kelompokList,
  reports,
  verifikasiList,
  scoringConfig,
  tanggunganRules,
  leaves,
  placementHistory,
  kafalahRecords,
  disbursements,
  quotaCutiSemester,
  isLoading = false,
  onSaveDisbursements,
  onDeleteDisbursement,
  onRefresh,
  onNavigateToAdmin,
  onNavigateToHistory,
  onToast,
}) => {
  const isAllowedRole =
    role === 'super_admin' ||
    role === 'admin' ||
    role === 'admin_muslimah' ||
    role === 'pj_transfer';
  const canFilterBothGenders = role === 'super_admin' || role === 'pj_transfer';
  const canSharePjTransferLink =
    role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';

  const daiUsers = useMemo(
    () =>
      scopedUsers.filter(
        (u) => u.role === 'dai' || u.role === 'daiyah' || u.roles?.includes('dai') || u.roles?.includes('daiyah')
      ),
    [scopedUsers]
  );

  // Build available months from reports + disbursements + current month
  const availableMonths = useMemo(() => {
    const set = new Set<string>([getCurrentYm()]);
    reports.forEach((r) => {
      const ym = bulanLaporanToYearMonth(r.bulan_laporan);
      if (ym) set.add(ym);
    });
    disbursements.forEach((d) => {
      const ym = normalizeYearMonth(d.bulan);
      if (ym) set.add(ym);
    });
    tanggunganRules.forEach((t) => {
      const bm = normalizeYearMonth(t.bulanMulai);
      if (bm) set.add(bm);
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [reports, disbursements, tanggunganRules]);

  const [activeTab, setActiveTab] = useState<'rekap' | 'ajuan'>('rekap');
  const [hasVisitedAjuan, setHasVisitedAjuan] = useState(false);
  useEffect(() => {
    if (activeTab === 'ajuan') setHasVisitedAjuan(true);
  }, [activeTab]);
  const [selectedMonth, setSelectedMonth] = useState<string>(() => availableMonths[0] || getCurrentYm());
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<StatusFilterKey>('SEMUA');
  const [provinsiFilter, setProvinsiFilter] = useState('ALL');
  const [kelompokFilter, setKelompokFilter] = useState('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [keaktifanFilter, setKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [rekeningFilter, setRekeningFilter] = useState<'ALL' | 'ADA' | 'KOSONG'>('ALL');
  const [sortKey, setSortKey] = useState<SortKey>('namaDai');
  const [sortDir, setSortDir] = useState<SortDirection>('asc');

  // Single Disbursement Modal state
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState<KafalahPenyaluranItem | null>(null);
  const [formDaiId, setFormDaiId] = useState('');
  const [daiSearchQuery, setDaiSearchQuery] = useState('');
  const [daiDropdownOpen, setDaiDropdownOpen] = useState(false);
  const [daiHighlightIdx, setDaiHighlightIdx] = useState(0);
  const daiComboboxRef = useRef<HTMLDivElement | null>(null);
  const [formBulan, setFormBulan] = useState(selectedMonth);
  const [formTanggal, setFormTanggal] = useState(getTodayYmd());
  const [formNominalDisplay, setFormNominalDisplay] = useState('');
  const [formKeterangan, setFormKeterangan] = useState('');
  const [formAnomalyConfirmed, setFormAnomalyConfirmed] = useState(false);
  const [formSaveState, setFormSaveState] = useState<SaveVisualState>('idle');

  // Rincian Penyaluran Modal state
  const [detailDaiId, setDetailDaiId] = useState<string | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  // Bulk Import Modal state
  const [importOpen, setImportOpen] = useState(false);
  const [importFileName, setImportFileName] = useState('');
  const [rawImportRows, setRawImportRows] = useState<Record<string, unknown>[]>([]);
  const [importFilterTab, setImportFilterTab] = useState<'all' | 'valid' | 'warning' | 'error'>('all');
  const [importConfirmOpen, setImportConfirmOpen] = useState(false);
  const [importSaving, setImportSaving] = useState(false);
  const [importRefreshing, setImportRefreshing] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Link Khusus PJ Transfer Modal state
  const [pjLinkModalOpen, setPjLinkModalOpen] = useState(false);
  const [pjLinkCopied, setPjLinkCopied] = useState(false);

  const pjTransferPortalUrl = useMemo(() => {
    if (typeof window === 'undefined') return '?portal=pj-transfer';
    const base = `${window.location.origin}${window.location.pathname}`;
    return `${base}?portal=pj-transfer`;
  }, []);

  // Close searchable Dai dropdown on outside click
  useEffect(() => {
    if (!daiDropdownOpen) return;
    const handleOutside = (ev: MouseEvent) => {
      if (daiComboboxRef.current && !daiComboboxRef.current.contains(ev.target as Node)) {
        setDaiDropdownOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [daiDropdownOpen]);

  const reportMaps = useMemo(() => buildLatestReportMaps(reports), [reports]);

  // Map Dai ID -> Kelompok name(s)
  const kelompokByDaiId = useMemo(() => {
    const map = new Map<string, string[]>();
    kelompokList.forEach((k) => {
      (k.memberIds || []).forEach((id) => {
        const key = String(id || '').trim().toUpperCase();
        if (!key) return;
        const arr = map.get(key) || [];
        arr.push(k.namaKelompok);
        map.set(key, arr);
      });
    });
    return map;
  }, [kelompokList]);

  // Compute monthly kafalah & disbursement row for every Dai/Daiyah in scope
  const calculatedRows = useMemo<DaiKafalahCalculationRow[]>(() => {
    return daiUsers.map((user) => {
      const key = `${String(user.id || '').trim().toUpperCase()}::${selectedMonth}`;
      const reportForMonth = reportMaps.byDaiAndYm.get(key) || null;
      return computeDaiMonthlyKafalah({
        user,
        monthYm: selectedMonth,
        scoringConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth,
        leaves,
        quotaCutiSemester,
        placementHistory,
        kafalahRecords,
        disbursements,
      });
    });
  }, [
    daiUsers,
    selectedMonth,
    reportMaps,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
    disbursements,
  ]);

  const rowByDaiId = useMemo(() => {
    const map = new Map<string, DaiKafalahCalculationRow>();
    calculatedRows.forEach((row) => map.set(row.daiId.toUpperCase(), row));
    return map;
  }, [calculatedRows]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    calculatedRows.forEach((r) => {
      if (r.provinsiPenempatan) set.add(r.provinsiPenempatan);
    });
    return sortProvinsiByCode(Array.from(set));
  }, [calculatedRows]);

  // Filter rows
  const filteredRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const qDigits = normalizeDigitsOnly(search);
    const activeKelompok =
      kelompokFilter !== 'ALL' ? kelompokList.find((k) => k.id === kelompokFilter) : null;
    const activeKelompokSet = activeKelompok
      ? new Set(activeKelompok.memberIds.map((id) => String(id).trim().toUpperCase()))
      : null;

    return calculatedRows.filter((row) => {
      const isAktif = row.user.statusKeaktifan === 'Aktif';
      if (keaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (keaktifanFilter === 'NONAKTIF' && isAktif) return false;

      if (canFilterBothGenders && genderFilter !== 'ALL' && row.gender !== genderFilter) {
        return false;
      }
      if (provinsiFilter !== 'ALL' && row.provinsiPenempatan !== provinsiFilter) {
        return false;
      }
      if (activeKelompokSet && !activeKelompokSet.has(row.daiId.toUpperCase())) {
        return false;
      }

      const rekClean = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
      if (rekeningFilter === 'ADA' && !rekClean) return false;
      if (rekeningFilter === 'KOSONG' && rekClean) return false;

      if (statusFilter === 'BELUM_DISALURKAN' && row.statusPenyaluran !== 'Belum Disalurkan') {
        return false;
      }
      if (statusFilter === 'SEBAGIAN' && row.statusPenyaluran !== 'Sebagian') {
        return false;
      }
      if (statusFilter === 'LUNAS' && row.statusPenyaluran !== 'Lunas') {
        return false;
      }
      if (
        statusFilter === 'SUDAH_DISALURKAN' &&
        row.statusPenyaluran !== 'Lunas' &&
        row.statusPenyaluran !== 'Sebagian'
      ) {
        return false;
      }
      if (
        statusFilter === 'BELUM_LUNAS' &&
        row.statusPenyaluran !== 'Belum Disalurkan' &&
        row.statusPenyaluran !== 'Sebagian'
      ) {
        return false;
      }
      if (statusFilter === 'DITANGGUNG_DAERAH' && row.statusPenyaluran !== 'Ditanggung Daerah') {
        return false;
      }
      if (statusFilter === 'BELUM_ADA_TAGIHAN' && row.statusPenyaluran !== 'Belum Ada Tagihan') {
        return false;
      }
      if (statusFilter === 'KEJANGGALAN' && !row.hasAnomaly) {
        return false;
      }
      if (statusFilter === 'LEBIH_BAYAR' && !row.hasOverDisbursement) {
        return false;
      }
      if (statusFilter === 'KOREKSI_MINUS' && !row.hasNegativeDisbursement) {
        return false;
      }

      if (q) {
        const hay = [
          row.namaDai,
          row.daiId,
          rekClean,
          row.provinsiPenempatan,
          row.kabupatenPenempatan,
          row.unitPenempatan,
          ...(kelompokByDaiId.get(row.daiId.toUpperCase()) || []),
          ...row.anomalyReasons,
          ...row.disbursementItems.map((d) => `${d.keterangan || ''} ${d.tanggalPenyaluran || ''}`),
        ]
          .join(' ')
          .toLowerCase();
        const matchText = hay.includes(q);
        const matchDigits = qDigits.length >= 4 && rekClean.includes(qDigits);
        if (!matchText && !matchDigits) return false;
      }

      return true;
    });
  }, [
    calculatedRows,
    keaktifanFilter,
    canFilterBothGenders,
    genderFilter,
    provinsiFilter,
    kelompokFilter,
    kelompokList,
    rekeningFilter,
    statusFilter,
    search,
    kelompokByDaiId,
  ]);

  // Sort rows
  const sortedRows = useMemo(() => {
    const copy = [...filteredRows];
    copy.sort((a, b) => {
      const getVal = (r: DaiKafalahCalculationRow) => {
        switch (sortKey) {
          case 'namaDai':
            return r.namaDai;
          case 'rekeningBerkah':
            return normalizeDigitsOnly(r.user.profil?.rekeningBerkahMobile || '');
          case 'totalKafalah':
            return r.totalKafalah;
          case 'tanggunganDpp':
            return r.tanggunganDpp;
          case 'kafalahDisalurkan':
            return r.kafalahDisalurkan;
          case 'kafalahBelumTersalurkan':
            return r.kafalahBelumTersalurkan;
          case 'statusPenyaluran':
            return r.statusPenyaluran;
          default:
            return r.namaDai;
        }
      };
      return compareSortValues(getVal(a), getVal(b), sortDir);
    });
    return copy;
  }, [filteredRows, sortKey, sortDir]);

  const pagination = useTablePagination(sortedRows, {
    defaultPageSize: 20,
    resetDeps: [
      selectedMonth,
      search,
      statusFilter,
      provinsiFilter,
      kelompokFilter,
      genderFilter,
      keaktifanFilter,
      rekeningFilter,
      sortKey,
      sortDir,
    ],
  });

  const handleToggleSort = (key: SortKey) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir(key === 'namaDai' || key === 'rekeningBerkah' ? 'asc' : 'desc');
    }
  };

  // KPI metrics (based on filteredRows + total anomalies across current month)
  const kpi = useMemo(() => {
    let totalKafalah = 0;
    let totalTagihanLajnah = 0;
    let totalDisalurkan = 0;
    let totalSisa = 0;
    let totalLebihBayar = 0;
    let countLunas = 0;
    let countSebagian = 0;
    let countBelum = 0;
    let countDaerah = 0;
    let countAnomaly = 0;
    let countLebihBayar = 0;
    let countKoreksiMinus = 0;

    filteredRows.forEach((r) => {
      totalKafalah += r.totalKafalah;
      totalTagihanLajnah += r.tanggunganDpp;
      totalDisalurkan += r.kafalahDisalurkan;
      totalSisa += r.kafalahBelumTersalurkan;
      totalLebihBayar += r.kafalahLebihDisalurkan;
      if (r.statusPenyaluran === 'Lunas') countLunas++;
      else if (r.statusPenyaluran === 'Sebagian') countSebagian++;
      else if (r.statusPenyaluran === 'Belum Disalurkan') countBelum++;
      else if (r.statusPenyaluran === 'Ditanggung Daerah') countDaerah++;
      if (r.hasAnomaly) countAnomaly++;
      if (r.hasOverDisbursement) countLebihBayar++;
      if (r.hasNegativeDisbursement) countKoreksiMinus++;
    });

    const totalMonthAnomalies = calculatedRows.filter((r) => r.hasAnomaly).length;

    const pctDisalurkan =
      totalTagihanLajnah > 0 ? Math.min(100, Math.round((totalDisalurkan / totalTagihanLajnah) * 100)) : 0;

    return {
      totalKafalah,
      totalTagihanLajnah,
      totalDisalurkan,
      totalSisa,
      totalLebihBayar,
      pctDisalurkan,
      countLunas,
      countSebagian,
      countBelum,
      countDaerah,
      countAnomaly,
      countLebihBayar,
      countKoreksiMinus,
      totalMonthAnomalies,
    };
  }, [filteredRows, calculatedRows]);

  const detailRow = useMemo(() => {
    if (!detailDaiId) return null;
    return rowByDaiId.get(detailDaiId.toUpperCase()) || null;
  }, [detailDaiId, rowByDaiId]);

  const selectDaiForForm = (user: UserAccount, presetNominal?: number, presetKet?: string) => {
    setFormDaiId(user.id);
    setDaiSearchQuery(getCanonicalDaiName(user));
    setDaiDropdownOpen(false);
    setFormAnomalyConfirmed(false);
    if (!editingItem) {
      if (typeof presetNominal === 'number' && presetNominal !== 0) {
        setFormNominalDisplay(formatSignedNumericInputDisplay(presetNominal));
      } else {
        const found = rowByDaiId.get(user.id.toUpperCase());
        if (found) {
          if (found.kafalahLebihDisalurkan > 0) {
            setFormNominalDisplay(formatSignedNumericInputDisplay(-found.kafalahLebihDisalurkan));
            setFormKeterangan(
              presetKet ??
                `Pengembalian / koreksi kelebihan transfer kafalah ${formatYearMonthId(formBulan || selectedMonth)}`
            );
            return;
          }
          const sug =
            found.kafalahBelumTersalurkan > 0
              ? found.kafalahBelumTersalurkan
              : found.tanggunganDpp;
          setFormNominalDisplay(sug > 0 ? formatNumericInputDisplay(sug) : '');
        }
      }
      if (presetKet !== undefined) {
        setFormKeterangan(presetKet);
      }
    }
  };

  const openNewDisbursementModal = (
    row?: DaiKafalahCalculationRow,
    opts?: { presetNominal?: number; presetKeterangan?: string }
  ) => {
    setEditingItem(null);
    setFormBulan(selectedMonth);
    setFormTanggal(getTodayYmd());
    setFormAnomalyConfirmed(false);
    setDaiDropdownOpen(false);
    setDaiHighlightIdx(0);
    if (row) {
      setFormDaiId(row.daiId);
      setDaiSearchQuery(row.namaDai);
      const suggestedNominal =
        typeof opts?.presetNominal === 'number'
          ? opts.presetNominal
          : row.kafalahBelumTersalurkan > 0
            ? row.kafalahBelumTersalurkan
            : row.tanggunganDpp;
      setFormNominalDisplay(
        suggestedNominal !== 0 ? formatSignedNumericInputDisplay(suggestedNominal) : ''
      );
      setFormKeterangan(
        opts?.presetKeterangan ?? `Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`
      );
    } else {
      setFormDaiId('');
      setDaiSearchQuery('');
      setFormNominalDisplay('');
      setFormKeterangan(`Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`);
    }
    setFormSaveState('idle');
    setFormOpen(true);
  };

  const openEditDisbursementModal = (item: KafalahPenyaluranItem) => {
    setEditingItem(item);
    setFormDaiId(item.daiId);
    const matched = daiUsers.find((u) => u.id.toUpperCase() === item.daiId.toUpperCase());
    setDaiSearchQuery(matched ? getCanonicalDaiName(matched) : item.namaDai || item.daiId);
    setDaiDropdownOpen(false);
    setFormBulan(normalizeYearMonth(item.bulan) || selectedMonth);
    setFormTanggal(item.tanggalPenyaluran || getTodayYmd());
    setFormNominalDisplay(item.nominal !== 0 ? formatSignedNumericInputDisplay(item.nominal) : '');
    setFormKeterangan(item.keterangan || '');
    setFormAnomalyConfirmed(false);
    setFormSaveState('idle');
    setFormOpen(true);
  };

  // Filtered Dai suggestions for the searchable combobox in Catat Penyaluran Kafalah modal
  const filteredDaiOptions = useMemo(() => {
    const q = daiSearchQuery.trim().toLowerCase();
    const qDigits = normalizeDigitsOnly(daiSearchQuery);
    const sorted = [...daiUsers].sort((a, b) =>
      getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id')
    );
    if (!q) return sorted.slice(0, 60);
    return sorted
      .filter((u) => {
        const nama = getCanonicalDaiName(u).toLowerCase();
        const idLower = u.id.toLowerCase();
        const rek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || '');
        const prov = String(u.provinsiPenempatan || '').toLowerCase();
        return (
          nama.includes(q) ||
          idLower.includes(q) ||
          prov.includes(q) ||
          (qDigits.length >= 2 && rek.includes(qDigits))
        );
      })
      .slice(0, 60);
  }, [daiUsers, daiSearchQuery]);

  const selectedFormRow = useMemo(() => {
    if (!formDaiId) return null;
    const foundUser = daiUsers.find((u) => u.id.toUpperCase() === formDaiId.toUpperCase());
    if (!foundUser) return null;
    const ym = normalizeYearMonth(formBulan) || selectedMonth;
    const key = `${foundUser.id.toUpperCase()}::${ym}`;
    return computeDaiMonthlyKafalah({
      user: foundUser,
      monthYm: ym,
      scoringConfig,
      tanggunganRules,
      verifikasiList,
      reportForMonth: reportMaps.byDaiAndYm.get(key) || null,
      leaves,
      quotaCutiSemester,
      placementHistory,
      kafalahRecords,
      disbursements,
    });
  }, [
    formDaiId,
    formBulan,
    selectedMonth,
    daiUsers,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    reportMaps,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
    disbursements,
  ]);

  const parsedFormNominal = useMemo(
    () => parseSignedNumericInputValue(formNominalDisplay),
    [formNominalDisplay]
  );

  const formWarningInfo = useMemo(() => {
    if (!parsedFormNominal) return null;
    if (parsedFormNominal < 0) {
      return {
        kind: 'negative' as const,
        title: 'Konfirmasi Transaksi Minus (Pengembalian / Koreksi)',
        text: `Nominal ${formatRupiah(parsedFormNominal)} akan mengurangi total penyaluran bulan ini (misalnya pengembalian kelebihan transfer dari Dai).`,
      };
    }
    if (selectedFormRow) {
      const prevNominalIfEditing = editingItem ? Number(editingItem.nominal) || 0 : 0;
      const effectiveAlready = selectedFormRow.kafalahDisalurkan - prevNominalIfEditing;
      const projectedTotal = effectiveAlready + parsedFormNominal;
      if (selectedFormRow.tanggunganDpp > 0 && projectedTotal > selectedFormRow.tanggunganDpp) {
        const excess = projectedTotal - selectedFormRow.tanggunganDpp;
        return {
          kind: 'overpayment' as const,
          title: 'Peringatan Kelebihan Transfer (Lebih Bayar)',
          text: `Total tersalurkan menjadi ${formatRupiah(projectedTotal)}, melebihi Tagihan Lajnah (${formatRupiah(selectedFormRow.tanggunganDpp)}) sebesar ${formatRupiah(excess)}. Data ini akan ditandai sebagai kejanggalan.`,
        };
      }
      if (selectedFormRow.tanggunganDpp <= 0) {
        return {
          kind: 'zero_bill' as const,
          title: 'Tagihan Lajnah Bulan Ini Rp 0',
          text: 'Dai/Daiyah belum memiliki tagihan Lajnah aktif pada bulan ini (atau ditanggung daerah). Pastikan pencatatan memang disengaja.',
        };
      }
    }
    return null;
  }, [parsedFormNominal, selectedFormRow, editingItem]);

  const handleSubmitSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    const targetUser = daiUsers.find((u) => u.id.toUpperCase() === formDaiId.toUpperCase());
    if (!targetUser) {
      onToast('error', 'Ketik dan pilih Dai/Daiyah tujuan penyaluran dari daftar terlebih dahulu.');
      return;
    }
    const nominalNum = parseSignedNumericInputValue(formNominalDisplay);
    if (!nominalNum || nominalNum === 0) {
      onToast('error', 'Nominal penyaluran tidak boleh Rp 0. Gunakan angka minus (contoh: -200.000) untuk koreksi/pengembalian.');
      return;
    }
    if (formWarningInfo && !formAnomalyConfirmed) {
      onToast('error', 'Centang kotak konfirmasi terlebih dahulu untuk melanjutkan transaksi minus / lebih bayar.');
      return;
    }
    const normBulan = normalizeYearMonth(formBulan);
    if (!normBulan) {
      onToast('error', 'Bulan tagihan kafalah tidak valid.');
      return;
    }
    const rekClean = normalizeDigitsOnly(targetUser.profil?.rekeningBerkahMobile || '');

    setFormSaveState('saving');
    const item: KafalahPenyaluranItem = {
      id: editingItem?.id || `PKF-${Date.now()}-${Math.floor(Math.random() * 10000)}`,
      daiId: targetUser.id,
      namaDai: getCanonicalDaiName(targetUser),
      gender: targetUser.gender,
      rekeningBerkah: rekClean || editingItem?.rekeningBerkah || '',
      bulan: normBulan,
      tanggalPenyaluran: formTanggal || getTodayYmd(),
      nominal: Math.round(nominalNum),
      keterangan: formKeterangan.trim(),
      sumber: editingItem?.sumber || 'manual',
      createdAt: editingItem?.createdAt || '',
      createdBy: editingItem?.createdBy || currentUser.namaLengkap,
      updatedBy: currentUser.namaLengkap,
    };

    const res = await onSaveDisbursements(item);
    if (res.ok) {
      setFormSaveState('saved');
      onToast(
        'success',
        editingItem
          ? `Penyaluran kafalah ${item.namaDai} berhasil diperbarui.`
          : item.nominal < 0
            ? `Koreksi/pengembalian ${formatRupiah(item.nominal)} untuk ${item.namaDai} berhasil dicatat.`
            : `Penyaluran ${formatRupiah(item.nominal)} untuk ${item.namaDai} berhasil dicatat.`
      );
      setTimeout(() => {
        setFormOpen(false);
        setFormSaveState('idle');
      }, 450);
    } else {
      setFormSaveState('idle');
      onToast('error', res.error || 'Gagal menyimpan penyaluran kafalah.');
    }
  };

  const handleDeleteRecord = async (item: KafalahPenyaluranItem) => {
    setDeletingId(item.id);
    const res = await onDeleteDisbursement(item.id);
    setDeletingId(null);
    if (res.ok) {
      onToast('success', `Transaksi penyaluran ${formatRupiah(item.nominal)} berhasil dihapus.`);
    } else {
      onToast('error', res.error || 'Gagal menghapus transaksi penyaluran.');
    }
  };

  // Download Excel Template for Bulk Import
  const handleDownloadTemplate = () => {
    const sampleUsers = daiUsers
      .filter((u) => Boolean(normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || '')))
      .slice(0, 2);

    const templateRows =
      sampleUsers.length > 0
        ? sampleUsers.map((u) => {
            const rowCalc = rowByDaiId.get(u.id.toUpperCase());
            const nominalSample =
              rowCalc && rowCalc.kafalahBelumTersalurkan > 0
                ? rowCalc.kafalahBelumTersalurkan
                : rowCalc && rowCalc.tanggunganDpp > 0
                  ? rowCalc.tanggunganDpp
                  : 1500000;
            return {
              Rekening_Berkah: normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || ''),
              Nama_Dai: getCanonicalDaiName(u),
              Tanggal_Penyaluran: getTodayYmd(),
              Nominal: nominalSample,
              Bulan: selectedMonth,
              Keterangan: `Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`,
            };
          })
        : [
            {
              Rekening_Berkah: '001234567890',
              Nama_Dai: 'Contoh Nama Dai (opsional, otomatis terdeteksi via Rekening)',
              Tanggal_Penyaluran: getTodayYmd(),
              Nominal: 1500000,
              Bulan: selectedMonth,
              Keterangan: `Penyaluran Kafalah ${formatYearMonthId(selectedMonth)}`,
            },
          ];

    const ws = XLSX.utils.json_to_sheet(templateRows);
    ws['!cols'] = [
      { wch: 22 },
      { wch: 34 },
      { wch: 20 },
      { wch: 16 },
      { wch: 14 },
      { wch: 36 },
    ];
    // Force Rekening_Berkah and Bulan cells to text format so Excel preserves leading zeros
    const range = XLSX.utils.decode_range(ws['!ref'] || 'A1:F2');
    for (let r = 1; r <= range.e.r; r++) {
      const rekAddr = XLSX.utils.encode_cell({ r, c: 0 });
      if (ws[rekAddr]) {
        ws[rekAddr].t = 's';
        ws[rekAddr].z = '@';
      }
      const tglAddr = XLSX.utils.encode_cell({ r, c: 2 });
      if (ws[tglAddr]) {
        ws[tglAddr].t = 's';
        ws[tglAddr].z = '@';
      }
      const blnAddr = XLSX.utils.encode_cell({ r, c: 4 });
      if (ws[blnAddr]) {
        ws[blnAddr].t = 's';
        ws[blnAddr].z = '@';
      }
    }

    const guideRows = [
      { Kolom: 'Rekening_Berkah', Wajib: 'WAJIB (Kunci Utama)', Keterangan: 'Nomor Rekening Berkah Mobile milik Dai/Daiyah (sesuai menu Rekening Berkah). Sistem otomatis mencocokkan ID Dai & tagihan kafalah dari nomor rekening ini.' },
      { Kolom: 'Nama_Dai', Wajib: 'Opsional', Keterangan: 'Boleh dikosongkan atau diisi sebagai referensi; sistem akan menggunakan Nama Dai resmi berdasarkan Rekening Berkah yang cocok.' },
      { Kolom: 'Tanggal_Penyaluran', Wajib: 'Wajib', Keterangan: 'Format YYYY-MM-DD (misal 2026-10-25) atau DD/MM/YYYY.' },
      { Kolom: 'Nominal', Wajib: 'Wajib', Keterangan: 'Nominal rupiah yang disalurkan (misal 1500000). Nilai minus (misal -200000) juga diterima untuk koreksi / pengembalian kelebihan transfer dan akan dikonfirmasi sebelum impor.' },
      { Kolom: 'Bulan', Wajib: 'Wajib', Keterangan: 'Bulan tagihan kafalah, format YYYY-MM (misal 2026-10) atau "Oktober 2026". Jika kosong, otomatis memakai bulan aktif yang sedang dipilih.' },
      { Kolom: 'Keterangan', Wajib: 'Opsional', Keterangan: 'Catatan transfer, termin 1/2, pengembalian kelebihan transfer, referensi mutasi, dll.' },
    ];
    const wsGuide = XLSX.utils.json_to_sheet(guideRows);
    wsGuide['!cols'] = [{ wch: 22 }, { wch: 20 }, { wch: 80 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Template_Penyaluran');
    XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan');
    XLSX.writeFile(wb, `Template_Import_Penyaluran_Kafalah_${selectedMonth}.xlsx`);
    onToast('success', 'Template import Penyaluran Kafalah berhasil diunduh.');
  };

  // Parse uploaded Excel/CSV file -> store raw rows so preview ALWAYS stays live-synced with Menu Kafalah & DB
  const handleFileUpload = async (file: File) => {
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf, { type: 'array', raw: true });
      const firstSheet = wb.Sheets[wb.SheetNames[0]];
      if (!firstSheet) {
        onToast('error', 'Sheet tidak ditemukan di dalam file.');
        return;
      }
      const rawJson = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });
      if (rawJson.length === 0) {
        onToast('error', 'File kosong atau tidak memiliki baris data.');
        return;
      }

      setImportFileName(file.name);
      setRawImportRows(rawJson);
      setImportFilterTab('all');
      setImportConfirmOpen(false);
    } catch (err) {
      onToast(
        'error',
        `Gagal membaca file Excel/CSV: ${err instanceof Error ? err.message : String(err)}`
      );
    }
  };

  // Live 2-pass validation against exact Menu Kafalah calculation + DB disbursements + full batch totals
  const importRows = useMemo<ImportPreviewRow[]>(() => {
    if (rawImportRows.length === 0) return [];

    // Build lookup maps keyed by normalized Rekening Berkah Mobile
    const scopedByRek = new Map<string, UserAccount[]>();
    daiUsers.forEach((u) => {
      const rek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || '');
      if (!rek) return;
      const arr = scopedByRek.get(rek) || [];
      arr.push(u);
      scopedByRek.set(rek, arr);
    });

    const allByRek = new Map<string, UserAccount>();
    allUsers.forEach((u) => {
      const rek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || '');
      if (rek && !allByRek.has(rek)) allByRek.set(rek, u);
    });

    // Pass 1: Extract raw fields & aggregate total net nominal per (daiId, bulanYm) across entire file
    type ExtractedRow = {
      rowNum: number;
      rawRekening: string;
      rekeningClean: string;
      rawNama: string;
      rawTanggal: string;
      tanggalYmd: string;
      rawNominal: string;
      nominal: number;
      rawBulan: string;
      bulanYm: string;
      keterangan: string;
      scopedMatches: UserAccount[];
      matchedUser: UserAccount | null;
      compKey: string;
    };

    const batchMetaByKey = new Map<
      string,
      { totalNet: number; rowNums: number[]; hasMinus: boolean }
    >();

    const extracted: ExtractedRow[] = rawImportRows.map((rowObj, idx) => {
      const rawRekVal = getRowFieldByAliases(rowObj, [
        'rekeningberkah',
        'rekeningberkahmobile',
        'norekeningberkah',
        'norekberkah',
        'norekening',
        'norek',
        'rekening',
        'berkahmobile',
      ]);
      const rawNamaVal = getRowFieldByAliases(rowObj, ['namadai', 'nama', 'namadaiyah', 'penerima']);
      const rawTglVal = getRowFieldByAliases(rowObj, [
        'tanggalpenyaluran',
        'tglpenyaluran',
        'tanggaltransfer',
        'tanggal',
        'tgl',
      ]);
      const rawNomVal = getRowFieldByAliases(rowObj, [
        'nominal',
        'jumlah',
        'total',
        'nilai',
        'kafalah',
        'disalurkan',
      ]);
      const rawBulanVal = getRowFieldByAliases(rowObj, ['bulan', 'periode', 'bulanlaporan', 'bulantagihan']);
      const rawKetVal = getRowFieldByAliases(rowObj, ['keterangan', 'catatan', 'deskripsi', 'note']);

      const rowNum = idx + 2;
      const rawRekening = String(rawRekVal ?? '').trim();
      const rekeningClean = normalizeDigitsOnly(rawRekening);
      const rawNama = String(rawNamaVal ?? '').trim();
      const tanggalYmd = parseFlexibleDateYmd(rawTglVal) || getTodayYmd();
      const nominal = parseFlexibleNominal(rawNomVal);
      const bulanYm = parseFlexibleMonthYm(rawBulanVal, selectedMonth);
      const keterangan = String(rawKetVal ?? '').trim();

      const scopedMatches = rekeningClean ? scopedByRek.get(rekeningClean) || [] : [];
      const matchedUser = scopedMatches.length === 1 ? scopedMatches[0] : null;
      const compKey = matchedUser && bulanYm ? `${matchedUser.id.toUpperCase()}::${bulanYm}` : '';

      if (compKey && nominal !== 0) {
        const cur = batchMetaByKey.get(compKey) || { totalNet: 0, rowNums: [], hasMinus: false };
        cur.totalNet += nominal;
        cur.rowNums.push(rowNum);
        if (nominal < 0) cur.hasMinus = true;
        batchMetaByKey.set(compKey, cur);
      }

      return {
        rowNum,
        rawRekening,
        rekeningClean,
        rawNama,
        rawTanggal: String(rawTglVal ?? ''),
        tanggalYmd,
        rawNominal: String(rawNomVal ?? ''),
        nominal,
        rawBulan: String(rawBulanVal ?? ''),
        bulanYm,
        keterangan,
        scopedMatches,
        matchedUser,
        compKey,
      };
    });

    // Cache monthly kafalah calculation per (daiId, bulanYm) — exact same formula as Menu Kafalah
    const calcCache = new Map<string, DaiKafalahCalculationRow>();
    const batchRunningNominal = new Map<string, number>();
    const batchRunningRows = new Map<string, number[]>();

    // Pass 2: Validate each row with complete DB + multi-row + minus-offset visibility
    return extracted.map((ex) => {
      let status: ImportPreviewRow['status'] = 'valid';
      let warningKind: ImportPreviewRow['warningKind'] = undefined;
      let message = 'Cocok dengan Rekening Berkah terdaftar.';
      let tagihanLajnah = 0;
      let sudahDiDb = 0;
      let dbItemCount = 0;
      let fromLegacyKafalah = false;
      let prevInFile = 0;
      let prevFileRowNums: number[] = [];
      let sudahDisalurkanSebelum = 0;
      let sisaSebelum = 0;
      let batchTotalNet = 0;
      let batchRowCount = 0;
      let batchRowNums: number[] = [];
      let sisaAkhirFile = 0;
      let namaAutoMapped = false;

      if (!ex.rekeningClean) {
        status = 'error';
        message = 'Nomor Rekening Berkah kosong — wajib diisi sebagai kunci validasi.';
      } else if (ex.scopedMatches.length > 1) {
        status = 'error';
        message = `Rekening ${ex.rekeningClean} terdaftar ganda pada ${ex.scopedMatches.length} Dai (${ex.scopedMatches.map((x) => x.id).join(', ')}). Rapikan di Menu Rekening Berkah.`;
      } else if (!ex.matchedUser) {
        const outOfScopeUser = allByRek.get(ex.rekeningClean);
        status = 'error';
        if (outOfScopeUser) {
          message = `Rekening terdaftar milik ${getCanonicalDaiName(outOfScopeUser)} (${outOfScopeUser.id}), di luar cakupan akses peran Anda.`;
        } else {
          message = `Rekening Berkah "${ex.rekeningClean}" belum terdaftar di Menu Rekening Berkah.`;
        }
      } else if (!ex.bulanYm) {
        status = 'error';
        message = `Format Bulan "${ex.rawBulan}" tidak dikenali (gunakan YYYY-MM atau "Oktober 2026").`;
      } else if (ex.nominal === 0) {
        status = 'error';
        message = 'Nominal tidak boleh Rp 0 (boleh positif untuk transfer atau minus untuk pengembalian/koreksi).';
      } else {
        let calc = calcCache.get(ex.compKey);
        if (!calc) {
          calc = computeDaiMonthlyKafalah({
            user: ex.matchedUser,
            monthYm: ex.bulanYm,
            scoringConfig,
            tanggunganRules,
            verifikasiList,
            reportForMonth: reportMaps.byDaiAndYm.get(ex.compKey) || null,
            leaves,
            quotaCutiSemester,
            placementHistory,
            kafalahRecords,
            disbursements,
          });
          calcCache.set(ex.compKey, calc);
        }

        tagihanLajnah = calc.tanggunganDpp;
        sudahDiDb = calc.kafalahDisalurkan;
        dbItemCount = calc.disbursementItems.length;
        fromLegacyKafalah = dbItemCount === 0 && sudahDiDb > 0;

        prevInFile = batchRunningNominal.get(ex.compKey) || 0;
        prevFileRowNums = [...(batchRunningRows.get(ex.compKey) || [])];
        sudahDisalurkanSebelum = sudahDiDb + prevInFile;
        sisaSebelum = tagihanLajnah - sudahDisalurkanSebelum;

        batchRunningNominal.set(ex.compKey, prevInFile + ex.nominal);
        batchRunningRows.set(ex.compKey, [...prevFileRowNums, ex.rowNum]);

        const meta = batchMetaByKey.get(ex.compKey);
        batchTotalNet = meta ? meta.totalNet : ex.nominal;
        batchRowNums = meta ? meta.rowNums : [ex.rowNum];
        batchRowCount = batchRowNums.length;
        sisaAkhirFile = tagihanLajnah - (sudahDiDb + batchTotalNet);

        const officialName = getCanonicalDaiName(ex.matchedUser);
        if (!ex.rawNama || ex.rawNama.toLowerCase() !== officialName.toLowerCase()) {
          namaAutoMapped = true;
        }

        // Bangun ringkasan penyebab pengurangan sisa agar 100% transparan bagi pengguna
        const sourceParts: string[] = [];
        if (sudahDiDb !== 0) {
          sourceParts.push(
            fromLegacyKafalah
              ? `arsip lama 06_Kafalah ${formatRupiah(sudahDiDb)}`
              : `sudah tercatat di sistem ${formatRupiah(sudahDiDb)} (${dbItemCount} transaksi)`
          );
        }
        if (prevInFile !== 0) {
          const prevLabel =
            prevFileRowNums.length <= 3
              ? prevFileRowNums.map((n) => `#${n}`).join(', ')
              : `${prevFileRowNums.length} baris sebelumnya`;
          sourceParts.push(`baris sebelumnya di file ini (${prevLabel}) ${formatRupiah(prevInFile)}`);
        }
        const sourceExplain =
          sourceParts.length > 0
            ? ` (Tagihan DPP ${formatRupiah(tagihanLajnah)}, dikurangi ${sourceParts.join(' + ')})`
            : '';

        if (ex.nominal < 0) {
          status = 'warning';
          warningKind = 'negative';
          const totalAkhirBersih = sudahDiDb + batchTotalNet;
          message = `Nominal minus (${formatRupiah(ex.nominal)}) diterima sebagai koreksi / pengembalian kelebihan transfer (total bersih akhir ${formatRupiah(totalAkhirBersih)} dari Tagihan DPP ${formatRupiah(tagihanLajnah)}, sisa akhir ${formatRupiah(Math.max(0, sisaAkhirFile))}). Perlu konfirmasi sebelum impor.`;
        } else if (tagihanLajnah <= 0) {
          status = 'warning';
          warningKind = 'zero_bill';
          message = 'Rekening cocok, namun Tagihan DPP bulan ini Rp 0 (belum ada/belum diverifikasi atau ditanggung daerah). Tetap dapat diimpor setelah konfirmasi.';
        } else if (ex.nominal > sisaSebelum) {
          if (meta && meta.hasMinus && sisaAkhirFile >= 0) {
            // Diimbangi baris minus/pengembalian di file yang sama -> bukan kelebihan bayar permanen
            message = `Nominal ini sementara melebihi sisa, namun sudah diimbangi baris koreksi minus di file yang sama (Total bersih ${formatRupiah(sudahDiDb + batchTotalNet)} dari Tagihan DPP ${formatRupiah(tagihanLajnah)}, sisa akhir ${formatRupiah(sisaAkhirFile)}).`;
          } else {
            status = 'warning';
            warningKind = 'overpayment';
            const excess = ex.nominal - Math.max(0, sisaSebelum);
            message = `Melebihi sisa tagihan (${formatRupiah(Math.max(0, sisaSebelum))}) sebesar ${formatRupiah(excess)}${sourceExplain} — berpotensi lebih bayar / perlu pengembalian.`;
          }
        } else if (namaAutoMapped && !ex.rawNama) {
          message = `ID Dai (${ex.matchedUser.id}) & Nama otomatis terdeteksi dari Rekening Berkah.`;
        } else if (namaAutoMapped) {
          message = `Rekening cocok -> menggunakan nama resmi ${officialName} (${ex.matchedUser.id}).`;
        }
      }

      return {
        rowNum: ex.rowNum,
        rawRekening: ex.rawRekening,
        rekeningClean: ex.rekeningClean,
        rawNama: ex.rawNama,
        rawTanggal: ex.rawTanggal,
        tanggalYmd: ex.tanggalYmd,
        rawNominal: ex.rawNominal,
        nominal: ex.nominal,
        rawBulan: ex.rawBulan,
        bulanYm: ex.bulanYm,
        keterangan: ex.keterangan,
        matchedUser: ex.matchedUser,
        matchedBy: ex.matchedUser ? 'rekening' : 'none',
        namaAutoMapped,
        tagihanLajnah,
        sudahDiDb,
        dbItemCount,
        fromLegacyKafalah,
        prevInFile,
        prevFileRowNums,
        sudahDisalurkanSebelum,
        sisaSebelum,
        batchTotalNet,
        batchRowCount,
        batchRowNums,
        sisaAkhirFile,
        status,
        warningKind,
        message,
      };
    });
  }, [
    rawImportRows,
    daiUsers,
    allUsers,
    selectedMonth,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    reportMaps,
    leaves,
    quotaCutiSemester,
    placementHistory,
    kafalahRecords,
    disbursements,
  ]);

  const importSummary = useMemo(() => {
    let valid = 0;
    let warning = 0;
    let negativeCount = 0;
    let overpaymentCount = 0;
    let zeroBillCount = 0;
    let error = 0;
    let autoMapped = 0;
    let totalNominalValid = 0;
    const dbOverlapMap = new Map<string, number>();
    const multiRowKeys = new Set<string>();
    let legacyDbCount = 0;

    importRows.forEach((r) => {
      if (r.status === 'valid') {
        valid++;
        totalNominalValid += r.nominal;
      } else if (r.status === 'warning') {
        warning++;
        totalNominalValid += r.nominal;
        if (r.warningKind === 'negative') negativeCount++;
        else if (r.warningKind === 'overpayment') overpaymentCount++;
        else if (r.warningKind === 'zero_bill') zeroBillCount++;
      } else {
        error++;
      }
      if (r.status !== 'error' && r.namaAutoMapped) autoMapped++;
      if (r.matchedUser && r.bulanYm) {
        const k = `${r.matchedUser.id.toUpperCase()}::${r.bulanYm}`;
        if (r.sudahDiDb !== 0 && !dbOverlapMap.has(k)) {
          dbOverlapMap.set(k, r.sudahDiDb);
          if (r.fromLegacyKafalah) legacyDbCount++;
        }
        if (r.batchRowCount > 1) {
          multiRowKeys.add(k);
        }
      }
    });

    let existingDbOverlapTotal = 0;
    dbOverlapMap.forEach((v) => {
      existingDbOverlapTotal += v;
    });

    return {
      total: importRows.length,
      importable: valid + warning,
      valid,
      warning,
      negativeCount,
      overpaymentCount,
      zeroBillCount,
      error,
      autoMapped,
      totalNominalValid,
      existingDbOverlapCount: dbOverlapMap.size,
      existingDbOverlapTotal,
      legacyDbCount,
      multiRowInFileCount: multiRowKeys.size,
    };
  }, [importRows]);

  const warningImportRows = useMemo(
    () => importRows.filter((r) => r.status === 'warning'),
    [importRows]
  );

  const displayedImportRows = useMemo(() => {
    if (importFilterTab === 'valid') return importRows.filter((r) => r.status === 'valid');
    if (importFilterTab === 'warning') return importRows.filter((r) => r.status === 'warning');
    if (importFilterTab === 'error') return importRows.filter((r) => r.status === 'error');
    return importRows;
  }, [importRows, importFilterTab]);

  const executeConfirmImport = async () => {
    const validRows = importRows.filter((r) => r.status !== 'error' && r.matchedUser);
    if (validRows.length === 0) {
      onToast('error', 'Tidak ada baris valid yang dapat diimpor.');
      return;
    }
    setImportSaving(true);
    const ts = Date.now();
    const batchItems: KafalahPenyaluranItem[] = validRows.map((r, i) => ({
      id: `PKF-${ts}-${i}-${Math.floor(Math.random() * 1000)}`,
      daiId: r.matchedUser!.id,
      namaDai: getCanonicalDaiName(r.matchedUser!),
      gender: r.matchedUser!.gender,
      rekeningBerkah: r.rekeningClean,
      bulan: r.bulanYm,
      tanggalPenyaluran: r.tanggalYmd,
      nominal: r.nominal,
      keterangan:
        r.keterangan ||
        (r.nominal < 0
          ? `Koreksi / Pengembalian Kelebihan Kafalah ${formatYearMonthId(r.bulanYm)}`
          : `Impor Penyaluran Kafalah ${formatYearMonthId(r.bulanYm)}`),
      sumber: 'import',
      createdBy: currentUser.namaLengkap,
      updatedBy: currentUser.namaLengkap,
    }));

    const res = await onSaveDisbursements(batchItems, { fileName: importFileName });
    setImportSaving(false);
    if (res.ok) {
      onToast(
        'success',
        `Berhasil mengimpor ${res.savedCount ?? batchItems.length} transaksi penyaluran kafalah.`
      );
      setImportConfirmOpen(false);
      setImportOpen(false);
      setRawImportRows([]);
      setImportFileName('');
    } else {
      onToast('error', res.error || 'Gagal mengimpor data penyaluran kafalah.');
    }
  };

  const handleTriggerImportClick = () => {
    const validRows = importRows.filter((r) => r.status !== 'error' && r.matchedUser);
    if (validRows.length === 0) {
      onToast('error', 'Tidak ada baris valid yang dapat diimpor.');
      return;
    }
    if (importSummary.warning > 0) {
      setImportConfirmOpen(true);
      return;
    }
    void executeConfirmImport();
  };

  const handleCopyPjTransferLink = async () => {
    try {
      await navigator.clipboard.writeText(pjTransferPortalUrl);
      setPjLinkCopied(true);
      window.setTimeout(() => setPjLinkCopied(false), 2000);
      onToast('success', 'Tautan khusus PJ Transfer Kafalah berhasil disalin.');
    } catch {
      onToast('error', 'Gagal menyalin tautan. Silakan salin secara manual dari kotak tautan.');
    }
  };

  // Export filtered rekap table
  const handleExportRekap = () => {
    if (sortedRows.length === 0) {
      onToast('info', 'Tidak ada data untuk diekspor sesuai filter saat ini.');
      return;
    }
    const rowsExport = sortedRows.map((r, idx) => ({
      No: idx + 1,
      ID_Dai: r.daiId,
      Nama_Dai: r.namaDai,
      Gender: r.gender === 'P' ? 'Daiyah' : 'Dai',
      Rekening_Berkah: normalizeDigitsOnly(r.user.profil?.rekeningBerkahMobile || '') || '-',
      Provinsi: r.provinsiPenempatan || '-',
      Bulan: r.monthLabel,
      Total_Kafalah: r.totalKafalah,
      Tanggungan_DPW_DPD: r.tanggunganPihakLain,
      Tanggungan_Persaudaraan: r.tanggunganPersaudaraan,
      Tagihan_Lajnah_Dai: r.tanggunganDpp,
      Sudah_Disalurkan: r.kafalahDisalurkan,
      Sisa_Belum_Disalurkan: r.kafalahBelumTersalurkan,
      Status_Penyaluran: r.statusPenyaluran,
      Jumlah_Transaksi: r.disbursementItems.length,
      Rincian_Tanggal: r.disbursementItems
        .map((d) => `${d.tanggalPenyaluran} (${formatRupiah(d.nominal)})`)
        .join('; '),
    }));

    const ws = XLSX.utils.json_to_sheet(rowsExport);
    ws['!cols'] = [
      { wch: 5 },
      { wch: 20 },
      { wch: 30 },
      { wch: 10 },
      { wch: 20 },
      { wch: 20 },
      { wch: 16 },
      { wch: 16 },
      { wch: 18 },
      { wch: 20 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 18 },
      { wch: 14 },
      { wch: 40 },
    ];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Rekap_Penyaluran');
    XLSX.writeFile(wb, `Rekap_Penyaluran_Kafalah_${selectedMonth}.xlsx`);
    onToast('success', `Rekap Penyaluran Kafalah ${formatYearMonthId(selectedMonth)} berhasil diekspor.`);
  };

  if (!isAllowedRole) {
    return (
      <div className="surface-card p-8 text-center space-y-2">
        <ShieldAlert className="h-10 w-10 mx-auto text-red-500" />
        <h2 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
          Akses Terbatas
        </h2>
        <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
          Menu Penyaluran Kafalah hanya tersedia untuk Super Admin, Admin, Admin Muslimah, dan PJ Transfer Kafalah.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Header & Month Controls */}
      <div className="surface-card p-4 sm:p-5 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2.5 flex-wrap">
            <div
              className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: 'var(--accent-primary-soft)',
                color: 'var(--accent-primary)',
              }}
            >
              <Banknote className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base sm:text-lg font-bold tracking-tight" style={{ color: 'var(--text-primary)' }}>
                Penyaluran Kafalah
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Pantau tagihan Lajnah Dai, catat penyaluran satuan, atau impor massal otomatis via Rekening Berkah.
              </p>
            </div>
          </div>
        </div>

        {/* Month Selector + Quick Actions */}
        <div className="flex flex-wrap items-center gap-2">
          <div
            className="inline-flex items-center rounded-xl border p-1 gap-1"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => stepYearMonth(m, -1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title="Bulan Sebelumnya"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <div className="inline-flex items-center gap-1.5 px-1.5">
              <Calendar className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <select
                value={selectedMonth}
                onChange={(e) => setSelectedMonth(e.target.value)}
                className="bg-transparent text-xs font-bold cursor-pointer focus:outline-none pr-1"
                style={{ color: 'var(--text-primary)' }}
                aria-label="Pilih Bulan Tagihan Kafalah"
              >
                {Array.from(new Set([selectedMonth, ...availableMonths]))
                  .sort((a, b) => b.localeCompare(a))
                  .map((ym) => (
                    <option key={ym} value={ym} style={{ color: '#0f172a' }}>
                      {formatYearMonthId(ym)}
                    </option>
                  ))}
              </select>
            </div>
            <button
              type="button"
              onClick={() => setSelectedMonth((m) => stepYearMonth(m, 1))}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              style={{ color: 'var(--text-secondary)' }}
              title="Bulan Berikutnya"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>

          <button
            type="button"
            onClick={onRefresh}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            title="Segarkan Data"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">Segarkan</span>
          </button>

          <button
            type="button"
            onClick={handleExportRekap}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Download className="h-3.5 w-3.5" />
            <span>Ekspor Rekap</span>
          </button>

          {canSharePjTransferLink && (
            <button
              type="button"
              onClick={() => setPjLinkModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--accent-primary)',
                color: 'var(--accent-primary)',
              }}
              title="Salin atau bagikan tautan khusus input penyaluran untuk PJ Transfer"
            >
              <Link2 className="h-3.5 w-3.5" />
              <span>Link PJ Transfer</span>
            </button>
          )}

          {role === 'super_admin' && onNavigateToHistory && (
            <button
              type="button"
              onClick={onNavigateToHistory}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:opacity-90"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              title="Lihat riwayat impor & kembalikan data jika ada kekeliruan"
            >
              <History className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              <span>Riwayat Impor</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              setRawImportRows([]);
              setImportFileName('');
              setImportConfirmOpen(false);
              setImportOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold cursor-pointer transition-colors hover:opacity-90"
            style={{
              backgroundColor: 'var(--accent-primary-soft)',
              borderColor: 'var(--accent-primary)',
              color: 'var(--accent-primary)',
            }}
          >
            <Upload className="h-3.5 w-3.5" />
            <span>Impor Massal</span>
          </button>

          <button
            type="button"
            onClick={() => openNewDisbursementModal()}
            className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>Catat Penyaluran</span>
          </button>
        </div>
      </div>

      {/* Tab Switcher: Rekap & Penyaluran vs Ajukan Penyaluran (Excel) */}
      <div
        className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border p-1.5"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setActiveTab('rekap')}
            className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer"
            style={
              activeTab === 'rekap'
                ? {
                    backgroundColor: 'var(--accent-primary)',
                    color: '#ffffff',
                  }
                : {
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <ListChecks className="h-3.5 w-3.5" />
            <span>Rekap &amp; Penyaluran</span>
          </button>

          <button
            type="button"
            onClick={() => setActiveTab('ajuan')}
            className="inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-xs font-bold transition-all cursor-pointer"
            style={
              activeTab === 'ajuan'
                ? {
                    backgroundColor: 'var(--accent-primary)',
                    color: '#ffffff',
                  }
                : {
                    backgroundColor: 'transparent',
                    color: 'var(--text-secondary)',
                  }
            }
          >
            <FileSpreadsheet className="h-3.5 w-3.5" />
            <span>Ajukan Penyaluran (Unduh Excel)</span>
          </button>
        </div>

        <div className="hidden md:flex items-center gap-1.5 pr-2 text-[11px]" style={{ color: 'var(--text-muted)' }}>
          <Info className="h-3.5 w-3.5 shrink-0" />
          <span>
            {activeTab === 'ajuan'
              ? 'Mode ajuan hanya mengunduh file Excel; fiksasi tetap melalui Impor Massal.'
              : 'Rekap bulanan & pencatatan transaksi penyaluran kafalah.'}
          </span>
        </div>
      </div>

      {hasVisitedAjuan && (
        <div className={activeTab === 'ajuan' ? 'block' : 'hidden'}>
          <PenyaluranAjuanTab
            selectedMonth={selectedMonth}
            availableMonths={availableMonths}
            onChangeMonth={setSelectedMonth}
            onStepMonth={(delta) => setSelectedMonth((m) => stepYearMonth(m, delta))}
            rows={calculatedRows}
            kelompokList={kelompokList}
            canFilterBothGenders={canFilterBothGenders}
            onToast={onToast}
          />
        </div>
      )}

      {activeTab === 'rekap' && (
        <>
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-3.5">
        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Tagihan Lajnah Dai ({formatYearMonthId(selectedMonth)})</span>
            <Wallet className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatRupiah(kpi.totalTagihanLajnah)}
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Total Kafalah: {formatRupiah(kpi.totalKafalah)} · {filteredRows.length} Dai
          </div>
        </div>

        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Sudah Disalurkan</span>
            <CheckCircle2 className="h-4 w-4 text-emerald-600" />
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums text-emerald-600">
            {formatRupiah(kpi.totalDisalurkan)}
          </div>
          <div className="flex items-center gap-2">
            <div className="flex-1 h-1.5 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
              <div
                className="h-full rounded-full bg-emerald-600 transition-all duration-300"
                style={{ width: `${kpi.pctDisalurkan}%` }}
              />
            </div>
            <span className="text-[11px] font-bold tabular-nums text-emerald-700">
              {kpi.pctDisalurkan}%
            </span>
          </div>
        </div>

        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Sisa Belum Disalurkan</span>
            <AlertTriangle className="h-4 w-4 text-amber-600" />
          </div>
          <div className="text-lg sm:text-xl font-extrabold tabular-nums text-amber-600">
            {formatRupiah(kpi.totalSisa)}
          </div>
          <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
            {kpi.countBelum} Belum · {kpi.countSebagian} Sebagian
          </div>
        </div>

        <div className="surface-card p-4 space-y-1.5">
          <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
            <span>Status Penyaluran</span>
            <ListChecks className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          </div>
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5 text-xs font-bold tabular-nums">
            <span className="px-2 py-0.5 rounded-md bg-emerald-500/12 text-emerald-700">
              Lunas: {kpi.countLunas}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-amber-500/12 text-amber-700">
              Sebagian: {kpi.countSebagian}
            </span>
            <span className="px-2 py-0.5 rounded-md bg-red-500/10 text-red-700">
              Belum: {kpi.countBelum}
            </span>
            {kpi.countDaerah > 0 && (
              <span className="px-2 py-0.5 rounded-md bg-blue-500/10 text-blue-700">
                Daerah: {kpi.countDaerah}
              </span>
            )}
            {kpi.totalMonthAnomalies > 0 && (
              <button
                type="button"
                onClick={() =>
                  setStatusFilter((prev) => (prev === 'KEJANGGALAN' ? 'SEMUA' : 'KEJANGGALAN'))
                }
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md border cursor-pointer transition-opacity hover:opacity-85 bg-rose-500/12 text-rose-700 border-rose-500/30"
                title="Klik untuk menyaring Dai/Daiyah dengan kejanggalan penyaluran (lebih bayar / koreksi minus)"
              >
                <AlertTriangle className="h-3 w-3 shrink-0" />
                <span>Kejanggalan: {kpi.totalMonthAnomalies}</span>
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Filter & Search Panel */}
      <div className="surface-card p-4 space-y-3">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-6 gap-2.5">
          {/* Search */}
          <div className="relative md:col-span-2">
            <Search
              className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama Dai, ID Dai, No. Rekening Berkah, wilayah..."
              className="w-full rounded-xl border pl-9 pr-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          {/* Status Penyaluran Filter */}
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as StatusFilterKey)}
            className="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label="Filter Status Penyaluran"
          >
            <option value="SEMUA">Status: Semua</option>
            <option value="KEJANGGALAN">Ada Kejanggalan (Lebih Bayar / Koreksi Minus)</option>
            <option value="LEBIH_BAYAR">Lebih Bayar (Perlu Pengembalian)</option>
            <option value="KOREKSI_MINUS">Ada Transaksi Minus / Koreksi</option>
            <option value="BELUM_LUNAS">Belum Lunas (Belum / Sebagian)</option>
            <option value="BELUM_DISALURKAN">Belum Disalurkan</option>
            <option value="SEBAGIAN">Disalurkan Sebagian</option>
            <option value="LUNAS">Lunas</option>
            <option value="SUDAH_DISALURKAN">Sudah Ada Penyaluran</option>
            <option value="DITANGGUNG_DAERAH">Ditanggung Daerah (Rp 0)</option>
            <option value="BELUM_ADA_TAGIHAN">Belum Ada Tagihan</option>
          </select>

          {/* Provinsi Filter */}
          <select
            value={provinsiFilter}
            onChange={(e) => setProvinsiFilter(e.target.value)}
            className="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label="Filter Provinsi"
          >
            <option value="ALL">Wilayah: Semua Provinsi</option>
            {provinsiOptions.map((prov) => (
              <option key={prov} value={prov}>
                {prov}
              </option>
            ))}
          </select>

          {/* Kelompok Filter (ONLY namaKelompok, NO PJ name) */}
          <select
            value={kelompokFilter}
            onChange={(e) => setKelompokFilter(e.target.value)}
            className="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label="Filter Kelompok"
          >
            <option value="ALL">Kelompok: Semua</option>
            {kelompokList.map((k) => (
              <option key={k.id} value={k.id}>
                {k.namaKelompok}
              </option>
            ))}
          </select>

          {/* Rekening Berkah Filter */}
          <select
            value={rekeningFilter}
            onChange={(e) => setRekeningFilter(e.target.value as 'ALL' | 'ADA' | 'KOSONG')}
            className="rounded-xl border px-3 py-2 text-xs font-medium cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label="Filter Rekening Berkah"
          >
            <option value="ALL">Rek. Berkah: Semua</option>
            <option value="ADA">Sudah Ada Rekening</option>
            <option value="KOSONG">Belum Ada Rekening</option>
          </select>
        </div>

        {/* Secondary filter row */}
        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <div className="flex flex-wrap items-center gap-2">
            {canFilterBothGenders && (
              <select
                value={genderFilter}
                onChange={(e) => setGenderFilter(e.target.value as 'ALL' | 'L' | 'P')}
                className="rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <option value="ALL">Dai &amp; Daiyah</option>
                <option value="L">Khusus Dai (Ikhwan)</option>
                <option value="P">Khusus Daiyah (Akhwat)</option>
              </select>
            )}

            <select
              value={keaktifanFilter}
              onChange={(e) => setKeaktifanFilter(e.target.value as 'AKTIF' | 'ALL' | 'NONAKTIF')}
              className="rounded-lg border px-2.5 py-1.5 text-xs font-medium cursor-pointer"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <option value="AKTIF">Keaktifan: Aktif</option>
              <option value="ALL">Keaktifan: Semua</option>
              <option value="NONAKTIF">Keaktifan: Nonaktif / Cuti / Mutasi</option>
            </select>

            {(search ||
              statusFilter !== 'SEMUA' ||
              provinsiFilter !== 'ALL' ||
              kelompokFilter !== 'ALL' ||
              genderFilter !== 'ALL' ||
              keaktifanFilter !== 'AKTIF' ||
              rekeningFilter !== 'ALL') && (
              <button
                type="button"
                onClick={() => {
                  setSearch('');
                  setStatusFilter('SEMUA');
                  setProvinsiFilter('ALL');
                  setKelompokFilter('ALL');
                  setGenderFilter('ALL');
                  setKeaktifanFilter('AKTIF');
                  setRekeningFilter('ALL');
                }}
                className="text-xs font-semibold px-2.5 py-1.5 rounded-lg border cursor-pointer hover:opacity-85"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--accent-primary)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                Reset Filter
              </button>
            )}
          </div>

          <button
            type="button"
            onClick={handleDownloadTemplate}
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-3 py-1.5 rounded-lg border cursor-pointer hover:opacity-90"
            style={{
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <FileSpreadsheet className="h-3.5 w-3.5 text-emerald-600" />
            <span>Unduh Template Impor (.xlsx)</span>
          </button>
        </div>

        {/* Anomaly Alert Strip */}
        {kpi.totalMonthAnomalies > 0 && (
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
            <div className="flex items-start sm:items-center gap-2 text-amber-800 dark:text-amber-200">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 sm:mt-0 text-amber-600" />
              <span>
                Terdeteksi <strong>{kpi.totalMonthAnomalies} Dai/Daiyah</strong> dengan kejanggalan penyaluran pada periode{' '}
                <strong>{formatYearMonthId(selectedMonth)}</strong> (lebih bayar / transaksi koreksi minus).
              </span>
            </div>
            <button
              type="button"
              onClick={() =>
                setStatusFilter((prev) => (prev === 'KEJANGGALAN' ? 'SEMUA' : 'KEJANGGALAN'))
              }
              className="inline-flex items-center gap-1 rounded-lg border border-amber-600/40 bg-white/70 dark:bg-black/20 px-2.5 py-1 text-[11px] font-bold text-amber-800 dark:text-amber-200 cursor-pointer shrink-0 hover:opacity-85"
            >
              {statusFilter === 'KEJANGGALAN' ? 'Tampilkan Semua' : 'Tampilkan Yang Janggal'}
            </button>
          </div>
        )}
      </div>

      {/* Main Billing & Disbursement Table */}
      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                <th className="py-3 px-3 text-center font-semibold w-10">#</th>
                <SortableHeader
                  label="Dai / Daiyah"
                  sortKey="namaDai"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                />
                <SortableHeader
                  label="Rekening Berkah"
                  sortKey="rekeningBerkah"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                />
                <SortableHeader
                  label="Total Kafalah"
                  sortKey="totalKafalah"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                  align="right"
                />
                <th className="py-3 px-4 text-right font-semibold whitespace-nowrap">
                  Tanggungan Lain
                </th>
                <SortableHeader
                  label="Tagihan Lajnah"
                  sortKey="tanggunganDpp"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                  align="right"
                />
                <SortableHeader
                  label="Sudah Disalurkan"
                  sortKey="kafalahDisalurkan"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                  align="right"
                />
                <SortableHeader
                  label="Sisa"
                  sortKey="kafalahBelumTersalurkan"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                  align="right"
                />
                <SortableHeader
                  label="Status"
                  sortKey="statusPenyaluran"
                  activeKey={sortKey}
                  direction={sortDir}
                  onToggle={handleToggleSort}
                  align="center"
                />
                <th className="py-3 px-3 text-center font-semibold whitespace-nowrap w-[220px]">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <TableSkeletonRows columns={10} rows={6} label="Memuat tagihan & penyaluran kafalah..." />
              ) : pagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={10} className="py-12 px-4 text-center">
                    <div className="space-y-1.5">
                      <Banknote className="h-8 w-8 mx-auto opacity-35" style={{ color: 'var(--text-muted)' }} />
                      <p className="text-sm font-semibold" style={{ color: 'var(--text-primary)' }}>
                        Tidak ada data yang cocok dengan filter
                      </p>
                      <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        Coba ubah bulan tagihan, kata kunci pencarian, atau reset filter yang aktif.
                      </p>
                    </div>
                  </td>
                </tr>
              ) : (
                pagination.paginatedItems.map((row, idx) => {
                  const rekClean = normalizeDigitsOnly(row.user.profil?.rekeningBerkahMobile || '');
                  const badge = getStatusBadgeStyle(row.statusPenyaluran);
                  const tanggunganLain = row.tanggunganPihakLain + row.tanggunganPersaudaraan;
                  const kelompokNames = kelompokByDaiId.get(row.daiId.toUpperCase()) || [];

                  return (
                    <tr
                      key={row.daiId}
                      className={`border-b transition-colors ${
                        row.hasOverDisbursement
                          ? 'bg-rose-500/[0.045] hover:bg-rose-500/[0.07]'
                          : row.hasAnomaly
                            ? 'bg-amber-500/[0.045] hover:bg-amber-500/[0.07]'
                            : 'hover:bg-black/[0.02] dark:hover:bg-white/[0.02]'
                      }`}
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <td className="py-3 px-3 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {pagination.startIndex + idx + 1}
                      </td>
                      <td className="py-3 px-4 min-w-[215px]">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                            {row.namaDai}
                          </span>
                          {row.hasOverDisbursement && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700 border border-rose-500/30"
                              title={row.anomalyReasons.join(' · ')}
                            >
                              <AlertTriangle className="h-2.5 w-2.5 shrink-0" />
                              Lebih Bayar
                            </span>
                          )}
                          {row.hasNegativeDisbursement && (
                            <span
                              className="inline-flex items-center gap-1 px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-800 border border-amber-500/30"
                              title="Terdapat catatan transaksi minus / pengembalian koreksi"
                            >
                              Koreksi Minus
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          <span className="font-mono-code">{row.daiId}</span>
                          {row.provinsiPenempatan && <span>· {row.provinsiPenempatan}</span>}
                          {kelompokNames.length > 0 && <span>· {kelompokNames[0]}</span>}
                        </div>
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        {rekClean ? (
                          <div className="inline-flex items-center gap-1.5 font-mono-code font-semibold text-xs" style={{ color: 'var(--text-primary)' }}>
                            <CreditCard className="h-3.5 w-3.5 shrink-0 text-emerald-600" />
                            <span>{rekClean}</span>
                          </div>
                        ) : (
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-semibold bg-red-500/10 text-red-700">
                            Belum Diisi
                          </span>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-semibold whitespace-nowrap" style={{ color: 'var(--text-primary)' }}>
                        {row.nilaiTersembunyiBelumVerifikasi ? (
                          <span className="text-[11px] italic" style={{ color: 'var(--text-muted)' }}>
                            Belum Verifikasi
                          </span>
                        ) : (
                          formatRupiah(row.totalKafalah)
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums whitespace-nowrap">
                        <div className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {formatRupiah(tanggunganLain)}
                        </div>
                        {(row.isFullTanggungan || row.isFullPersaudaraan) && (
                          <span className="inline-flex rounded px-1.5 py-0.5 text-[9px] font-extrabold bg-indigo-500/15 text-indigo-700 dark:text-indigo-300 mt-0.5">
                            Full 100%
                          </span>
                        )}
                        {tanggunganLain > 0 && (
                          <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                            {row.tanggunganPihakLain > 0 ? `DPW/DPD ${formatRupiah(row.tanggunganPihakLain)}` : ''}
                            {row.tanggunganPihakLain > 0 && row.tanggunganPersaudaraan > 0 ? ' · ' : ''}
                            {row.tanggunganPersaudaraan > 0 ? `Persaudaraan ${formatRupiah(row.tanggunganPersaudaraan)}` : ''}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold whitespace-nowrap" style={{ color: 'var(--accent-primary)' }}>
                        {formatRupiah(row.tanggunganDpp)}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold whitespace-nowrap">
                        <div className={row.kafalahDisalurkan < 0 ? 'text-rose-700' : 'text-emerald-700'}>
                          {formatRupiah(row.kafalahDisalurkan)}
                        </div>
                        {row.disbursementItems.length > 0 && (
                          <div className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                            {row.disbursementItems.length}x · {formatDateId(row.disbursementItems[0].tanggalPenyaluran)}
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums font-bold whitespace-nowrap">
                        <span
                          className={
                            row.kafalahBelumTersalurkan > 0
                              ? 'text-amber-600'
                              : row.kafalahLebihDisalurkan > 0
                                ? 'text-rose-600'
                                : 'text-emerald-600'
                          }
                        >
                          {formatRupiah(row.kafalahBelumTersalurkan)}
                        </span>
                        {row.kafalahLebihDisalurkan > 0 && (
                          <div className="text-[10px] text-rose-600 font-bold">
                            +{formatRupiah(row.kafalahLebihDisalurkan)} lebih
                          </div>
                        )}
                      </td>
                      <td className="py-3 px-4 text-center whitespace-nowrap">
                        <div className="inline-flex flex-col items-center gap-1">
                          <span
                            className="inline-flex items-center px-2.5 py-1 rounded-lg border text-[11px] font-bold"
                            style={{
                              backgroundColor: row.hasOverDisbursement ? 'rgba(225, 29, 72, 0.12)' : badge.bg,
                              color: row.hasOverDisbursement ? '#be123c' : badge.color,
                              borderColor: row.hasOverDisbursement ? 'rgba(225, 29, 72, 0.35)' : badge.border,
                            }}
                          >
                            {row.hasOverDisbursement ? 'Lebih Bayar' : row.statusPenyaluran}
                          </span>
                        </div>
                      </td>
                      <td className="py-2.5 px-3 text-center whitespace-nowrap">
                        <div className="inline-grid grid-cols-[96px_96px] items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openNewDisbursementModal(row)}
                            className="inline-flex w-full items-center justify-center gap-1 rounded-lg px-2 py-1.5 text-[11px] font-bold cursor-pointer transition-colors whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--accent-primary)',
                              color: '#ffffff',
                            }}
                            title="Catat Penyaluran Kafalah"
                          >
                            <Plus className="h-3 w-3 shrink-0" />
                            <span>Salurkan</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => setDetailDaiId(row.daiId)}
                            className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border px-2 py-1.5 text-[11px] font-semibold cursor-pointer transition-colors hover:opacity-85 whitespace-nowrap"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              borderColor: 'var(--border-subtle)',
                              color: 'var(--text-primary)',
                            }}
                            title="Lihat Rincian & Riwayat Penyaluran"
                          >
                            <span>Rincian</span>
                            {row.disbursementItems.length > 0 && (
                              <span
                                className="inline-flex items-center justify-center min-w-[18px] px-1 py-0.2 rounded text-[10px] font-bold tabular-nums"
                                style={{
                                  backgroundColor: 'var(--accent-primary-soft)',
                                  color: 'var(--accent-primary)',
                                }}
                              >
                                {row.disbursementItems.length}
                              </span>
                            )}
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
          page={pagination.page}
          totalPages={pagination.totalPages}
          pageSize={pagination.pageSize}
          totalItems={pagination.totalItems}
          startIndex={pagination.startIndex}
          endIndex={pagination.endIndex}
          onPageChange={pagination.setPage}
          onPageSizeChange={pagination.setPageSize}
          itemLabel="Dai/Daiyah"
        />
      </div>
        </>
      )}

      {/* Modal Input / Edit Penyaluran Satuan */}
      <AppModal
        open={formOpen}
        onClose={() => setFormOpen(false)}
        title={editingItem ? 'Edit Transaksi Penyaluran Kafalah' : 'Catat Penyaluran Kafalah'}
        subtitle="Penyaluran terhubung langsung ke Rekening Berkah & tagihan bulanan Dai/Daiyah."
        maxWidthClass="max-w-lg"
        onSubmit={handleSubmitSingle}
        footer={
          <>
            <button
              type="button"
              onClick={() => setFormOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              Batal
            </button>
            <SaveButton
              type="submit"
              state={formSaveState}
              label={editingItem ? 'Simpan Perubahan' : 'Simpan Penyaluran'}
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </>
        }
      >
        <div className="space-y-4">
          {/* Searchable Combobox Dai / Daiyah Penerima */}
          <div className="space-y-1.5" ref={daiComboboxRef}>
            <label className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>
              Dai / Daiyah Penerima
            </label>
            <div className="relative">
              <Search
                className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                style={{ color: 'var(--text-muted)' }}
              />
              <input
                type="text"
                disabled={Boolean(editingItem)}
                value={daiSearchQuery}
                onFocus={() => {
                  if (!editingItem) {
                    setDaiDropdownOpen(true);
                    setDaiHighlightIdx(0);
                  }
                }}
                onChange={(e) => {
                  setDaiSearchQuery(e.target.value);
                  setFormDaiId('');
                  setDaiDropdownOpen(true);
                  setDaiHighlightIdx(0);
                }}
                onKeyDown={(e) => {
                  if (editingItem) return;
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setDaiDropdownOpen(true);
                    setDaiHighlightIdx((prev) =>
                      Math.min(prev + 1, Math.max(0, filteredDaiOptions.length - 1))
                    );
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setDaiHighlightIdx((prev) => Math.max(0, prev - 1));
                  } else if (e.key === 'Enter' && daiDropdownOpen && filteredDaiOptions[daiHighlightIdx]) {
                    e.preventDefault();
                    selectDaiForForm(filteredDaiOptions[daiHighlightIdx]);
                  } else if (e.key === 'Escape') {
                    setDaiDropdownOpen(false);
                  }
                }}
                placeholder="Ketik nama Dai/Daiyah, ID Dai, atau nomor Rekening Berkah..."
                className="w-full rounded-xl border pl-9 pr-14 py-2.5 text-xs font-medium disabled:opacity-65"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: daiDropdownOpen ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                autoComplete="off"
              />
              <div className="absolute right-2 top-1/2 -translate-y-1/2 flex items-center gap-0.5">
                {!editingItem && (daiSearchQuery || formDaiId) && (
                  <button
                    type="button"
                    onClick={() => {
                      setDaiSearchQuery('');
                      setFormDaiId('');
                      setDaiDropdownOpen(true);
                      setDaiHighlightIdx(0);
                    }}
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="Hapus pilihan"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
                {!editingItem && (
                  <button
                    type="button"
                    onClick={() => setDaiDropdownOpen((o) => !o)}
                    className="p-1 rounded-md hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="Tampilkan daftar Dai"
                  >
                    <ChevronDown
                      className={`h-3.5 w-3.5 transition-transform ${daiDropdownOpen ? 'rotate-180' : ''}`}
                    />
                  </button>
                )}
              </div>

              {/* Dropdown Daftar Nama Dai Live */}
              {daiDropdownOpen && !editingItem && (
                <div
                  className="absolute left-0 right-0 mt-1.5 rounded-xl border shadow-xl overflow-hidden z-40"
                  style={{
                    backgroundColor: 'var(--bg-surface)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="max-h-60 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {filteredDaiOptions.length === 0 ? (
                      <div className="px-3.5 py-4 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ditemukan Dai/Daiyah dengan kata kunci &ldquo;{daiSearchQuery}&rdquo;.
                      </div>
                    ) : (
                      filteredDaiOptions.map((u, i) => {
                        const rek = normalizeDigitsOnly(u.profil?.rekeningBerkahMobile || '');
                        const calcRow = rowByDaiId.get(u.id.toUpperCase());
                        const isSelected = u.id.toUpperCase() === formDaiId.toUpperCase();
                        const isHighlighted = i === daiHighlightIdx;
                        return (
                          <button
                            key={u.id}
                            type="button"
                            onMouseDown={(ev) => {
                              ev.preventDefault();
                              selectDaiForForm(u);
                            }}
                            onMouseEnter={() => setDaiHighlightIdx(i)}
                            className="w-full text-left px-3.5 py-2.5 text-xs flex items-center justify-between gap-2 cursor-pointer transition-colors"
                            style={{
                              backgroundColor: isSelected
                                ? 'var(--accent-primary-soft)'
                                : isHighlighted
                                  ? 'var(--bg-surface-muted)'
                                  : 'transparent',
                            }}
                          >
                            <div className="min-w-0">
                              <div className="font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                {getCanonicalDaiName(u)}
                              </div>
                              <div className="text-[11px] flex flex-wrap items-center gap-1.5 mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                <span className="font-mono-code">{u.id}</span>
                                <span>· {rek ? `Rek: ${rek}` : 'Belum ada rek.'}</span>
                              </div>
                            </div>
                            <div className="text-right shrink-0 tabular-nums">
                              {calcRow && calcRow.kafalahLebihDisalurkan > 0 ? (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-500/15 text-rose-700">
                                  Lebih +{formatRupiah(calcRow.kafalahLebihDisalurkan)}
                                </span>
                              ) : calcRow && calcRow.kafalahBelumTersalurkan > 0 ? (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-amber-500/15 text-amber-700">
                                  Sisa {formatRupiah(calcRow.kafalahBelumTersalurkan)}
                                </span>
                              ) : calcRow && calcRow.statusPenyaluran === 'Lunas' ? (
                                <span className="inline-block px-1.5 py-0.5 rounded text-[10px] font-bold bg-emerald-500/15 text-emerald-700">
                                  Lunas
                                </span>
                              ) : null}
                            </div>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>

          {/* Info Box Rekening & Tagihan */}
          {selectedFormRow && (
            <div
              className="rounded-xl border p-3.5 space-y-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span style={{ color: 'var(--text-muted)' }}>Rekening Berkah Mobile</span>
                <span className="font-mono-code font-bold" style={{ color: 'var(--text-primary)' }}>
                  {normalizeDigitsOnly(selectedFormRow.user.profil?.rekeningBerkahMobile || '') ||
                    'Belum diisi di Menu Rekening Berkah'}
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2 pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Tagihan Lajnah
                  </div>
                  <div className="font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {formatRupiah(selectedFormRow.tanggunganDpp)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    Sudah Disalurkan
                  </div>
                  <div className="font-bold tabular-nums text-emerald-700">
                    {formatRupiah(selectedFormRow.kafalahDisalurkan)}
                  </div>
                </div>
                <div>
                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                    {selectedFormRow.kafalahLebihDisalurkan > 0 ? 'Lebih Bayar' : 'Sisa Tagihan'}
                  </div>
                  <div
                    className={`font-bold tabular-nums ${
                      selectedFormRow.kafalahLebihDisalurkan > 0 ? 'text-rose-600' : 'text-amber-600'
                    }`}
                  >
                    {selectedFormRow.kafalahLebihDisalurkan > 0
                      ? `+${formatRupiah(selectedFormRow.kafalahLebihDisalurkan)}`
                      : formatRupiah(selectedFormRow.kafalahBelumTersalurkan)}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Bulan & Tanggal */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>
                Bulan Tagihan Kafalah
              </label>
              <input
                type="month"
                value={formBulan}
                onChange={(e) => {
                  setFormBulan(e.target.value);
                  setFormAnomalyConfirmed(false);
                }}
                className="w-full rounded-xl border px-3 py-2 text-xs font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                required
              />
            </div>

            <div className="space-y-1.5">
              <label className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>
                Tanggal Penyaluran
              </label>
              <input
                type="date"
                value={formTanggal}
                onChange={(e) => setFormTanggal(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 text-xs font-medium tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                required
              />
            </div>
          </div>

          {/* Nominal (mendukung nilai minus untuk pengembalian/koreksi) */}
          <div className="space-y-1.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                Nominal Disalurkan / Koreksi (Rp)
              </label>
              {selectedFormRow && selectedFormRow.kafalahLebihDisalurkan > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormNominalDisplay(
                      formatSignedNumericInputDisplay(-selectedFormRow.kafalahLebihDisalurkan)
                    );
                    setFormKeterangan(
                      `Pengembalian / koreksi kelebihan transfer kafalah ${formatYearMonthId(formBulan || selectedMonth)}`
                    );
                    setFormAnomalyConfirmed(false);
                  }}
                  className="text-[11px] font-bold cursor-pointer hover:underline text-rose-600"
                >
                  Isi Pengembalian (-{formatRupiah(selectedFormRow.kafalahLebihDisalurkan)})
                </button>
              ) : selectedFormRow && selectedFormRow.kafalahBelumTersalurkan > 0 ? (
                <button
                  type="button"
                  onClick={() => {
                    setFormNominalDisplay(
                      formatNumericInputDisplay(selectedFormRow.kafalahBelumTersalurkan)
                    );
                    setFormAnomalyConfirmed(false);
                  }}
                  className="text-[11px] font-bold cursor-pointer hover:underline"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Isi Sisa Lunas ({formatRupiah(selectedFormRow.kafalahBelumTersalurkan)})
                </button>
              ) : null}
            </div>
            <div className="relative">
              <span
                className="absolute left-3 top-1/2 -translate-y-1/2 text-xs font-bold"
                style={{ color: 'var(--text-muted)' }}
              >
                Rp
              </span>
              <input
                type="text"
                inputMode="text"
                value={formNominalDisplay}
                onChange={(e) => {
                  const raw = e.target.value.trim();
                  setFormAnomalyConfirmed(false);
                  if (raw === '' || raw === '-') {
                    setFormNominalDisplay(raw);
                    return;
                  }
                  const isNeg = raw.startsWith('-');
                  const digits = sanitizeWholeNumberText(raw);
                  if (digits === '') {
                    setFormNominalDisplay(isNeg ? '-' : '');
                    return;
                  }
                  if (digits === '0') {
                    setFormNominalDisplay(isNeg ? '-0' : '0');
                    return;
                  }
                  const num = Number(digits) * (isNeg ? -1 : 1);
                  setFormNominalDisplay(formatSignedNumericInputDisplay(num));
                }}
                placeholder="1.500.000 atau -200.000 untuk pengembalian"
                className="w-full rounded-xl border pl-9 pr-3 py-2.5 text-sm font-bold tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: parsedFormNominal < 0 ? '#e11d48' : 'var(--border-subtle)',
                  color: parsedFormNominal < 0 ? '#be123c' : 'var(--text-primary)',
                }}
                required
              />
            </div>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Gunakan tanda minus (misal <span className="font-mono-code font-semibold">-200.000</span>) untuk mencatat pengembalian kelebihan transfer.
            </p>
          </div>

          {/* Inline Confirmation for Minus / Overpayment / Zero Bill */}
          {formWarningInfo && (
            <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3 space-y-2 text-xs">
              <div className="flex items-start gap-2 text-amber-800 dark:text-amber-200">
                <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
                <div>
                  <div className="font-bold">{formWarningInfo.title}</div>
                  <p className="mt-0.5 leading-relaxed opacity-90">{formWarningInfo.text}</p>
                </div>
              </div>
              <label className="flex items-center gap-2 pt-1 cursor-pointer select-none font-semibold text-amber-900 dark:text-amber-100">
                <input
                  type="checkbox"
                  checked={formAnomalyConfirmed}
                  onChange={(e) => setFormAnomalyConfirmed(e.target.checked)}
                  className="h-4 w-4 rounded accent-amber-600 cursor-pointer"
                />
                <span>Saya sudah mengecek nominal ini dan mengonfirmasi untuk disimpan.</span>
              </label>
            </div>
          )}

          {/* Keterangan */}
          <div className="space-y-1.5">
            <label className="text-xs font-semibold block" style={{ color: 'var(--text-primary)' }}>
              Keterangan / Referensi Transfer
            </label>
            <textarea
              rows={2}
              value={formKeterangan}
              onChange={(e) => setFormKeterangan(e.target.value)}
              placeholder="Contoh: Transfer Tahap 1 via Berkah Mobile / Pengembalian kelebihan kafalah"
              className="w-full rounded-xl border px-3 py-2 text-xs"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>
        </div>
      </AppModal>

      {/* Modal Rincian Penyaluran per Dai */}
      <AppModal
        open={Boolean(detailRow)}
        onClose={() => setDetailDaiId(null)}
        title={detailRow ? `Rincian Penyaluran — ${detailRow.namaDai}` : 'Rincian Penyaluran'}
        subtitle={
          detailRow
            ? `${detailRow.daiId} · ${detailRow.monthLabel} · Rek. Berkah: ${
                normalizeDigitsOnly(detailRow.user.profil?.rekeningBerkahMobile || '') || 'Belum diisi'
              }`
            : ''
        }
        maxWidthClass="max-w-2xl"
        footer={
          detailRow ? (
            <>
              <button
                type="button"
                onClick={() => setDetailDaiId(null)}
                className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                  backgroundColor: 'var(--bg-surface)',
                }}
              >
                Tutup
              </button>
              <button
                type="button"
                onClick={() => openNewDisbursementModal(detailRow)}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Penyaluran</span>
              </button>
            </>
          ) : undefined
        }
      >
        {detailRow && (
          <div className="space-y-4">
            {/* Billing Breakdown */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5">
              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Total Kafalah
                </div>
                <div className="text-sm font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(detailRow.totalKafalah)}
                </div>
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Tanggungan DPW/DPD
                </div>
                <div className="text-sm font-bold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(detailRow.tanggunganPihakLain)}
                </div>
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Tanggungan Persaudaraan
                </div>
                <div className="text-sm font-bold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {formatRupiah(detailRow.tanggunganPersaudaraan)}
                </div>
              </div>
              <div
                className="rounded-xl border p-3"
                style={{
                  backgroundColor: 'var(--accent-primary-soft)',
                  borderColor: 'var(--accent-primary)',
                }}
              >
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Tagihan Lajnah Dai
                </div>
                <div className="text-sm font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                  {formatRupiah(detailRow.tanggunganDpp)}
                </div>
              </div>
              <div className="rounded-xl border p-3 bg-emerald-500/10 border-emerald-500/25">
                <div className="text-[11px] font-semibold text-emerald-700">Sudah Disalurkan</div>
                <div className="text-sm font-extrabold tabular-nums mt-0.5 text-emerald-700">
                  {formatRupiah(detailRow.kafalahDisalurkan)}
                </div>
              </div>
              <div className="rounded-xl border p-3 bg-amber-500/10 border-amber-500/25">
                <div className="text-[11px] font-semibold text-amber-700">Sisa Tagihan</div>
                <div className="text-sm font-extrabold tabular-nums mt-0.5 text-amber-700">
                  {formatRupiah(detailRow.kafalahBelumTersalurkan)}
                </div>
              </div>
            </div>

            {/* Anomaly Callout inside Detail Modal */}
            {detailRow.hasAnomaly && (
              <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-start gap-2.5 text-rose-800 dark:text-rose-200">
                  <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-rose-600" />
                  <div className="space-y-0.5">
                    <div className="font-bold">Terdeteksi Kejanggalan Penyaluran</div>
                    <ul className="list-disc pl-4 space-y-0.5 text-[11px]">
                      {detailRow.anomalyReasons.map((reason, i) => (
                        <li key={i}>{reason}</li>
                      ))}
                    </ul>
                  </div>
                </div>
                {detailRow.kafalahLebihDisalurkan > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      openNewDisbursementModal(detailRow, {
                        presetNominal: -detailRow.kafalahLebihDisalurkan,
                        presetKeterangan: `Pengembalian / koreksi kelebihan transfer kafalah ${detailRow.monthLabel}`,
                      })
                    }
                    className="inline-flex items-center gap-1 rounded-lg px-3 py-1.5 text-[11px] font-bold bg-rose-600 text-white cursor-pointer shrink-0 hover:opacity-90"
                  >
                    Catat Pengembalian (-{formatRupiah(detailRow.kafalahLebihDisalurkan)})
                  </button>
                )}
              </div>
            )}

            {/* Transaction List */}
            <div className="space-y-2">
              <h4 className="text-xs font-bold uppercase tracking-wide" style={{ color: 'var(--text-secondary)' }}>
                Riwayat Transaksi Penyaluran ({detailRow.disbursementItems.length})
              </h4>
              {detailRow.disbursementItems.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed p-6 text-center text-xs"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-muted)',
                  }}
                >
                  Belum ada catatan penyaluran kafalah untuk bulan {detailRow.monthLabel}.
                </div>
              ) : (
                <div className="space-y-2">
                  {detailRow.disbursementItems.map((tx) => (
                    <div
                      key={tx.id}
                      className={`rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                        tx.nominal < 0 ? 'bg-rose-500/[0.04]' : ''
                      }`}
                      style={{
                        backgroundColor: tx.nominal < 0 ? undefined : 'var(--bg-surface)',
                        borderColor: tx.nominal < 0 ? 'rgba(225, 29, 72, 0.35)' : 'var(--border-subtle)',
                      }}
                    >
                      <div className="space-y-1 min-w-0">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`text-sm font-extrabold tabular-nums ${
                              tx.nominal < 0 ? 'text-rose-700' : 'text-emerald-700'
                            }`}
                          >
                            {formatRupiah(tx.nominal)}
                          </span>
                          {tx.nominal < 0 && (
                            <span className="text-[10px] px-2 py-0.5 rounded-md font-bold bg-rose-500/15 text-rose-700">
                              Koreksi / Pengembalian
                            </span>
                          )}
                          <span
                            className="text-[11px] px-2 py-0.5 rounded-md font-semibold"
                            style={{
                              backgroundColor: 'var(--bg-surface-muted)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {formatDateId(tx.tanggalPenyaluran)}
                          </span>
                          <span
                            className="text-[10px] px-1.5 py-0.5 rounded font-semibold uppercase"
                            style={{
                              backgroundColor:
                                tx.sumber === 'import'
                                  ? 'rgba(37, 99, 235, 0.10)'
                                  : 'var(--accent-primary-soft)',
                              color:
                                tx.sumber === 'import' ? '#1d4ed8' : 'var(--accent-primary)',
                            }}
                          >
                            {tx.sumber === 'import' ? 'Impor' : 'Manual'}
                          </span>
                        </div>
                        <div className="text-xs" style={{ color: 'var(--text-primary)' }}>
                          {tx.keterangan || 'Tanpa keterangan'}
                        </div>
                        <div className="text-[11px] flex flex-wrap gap-2" style={{ color: 'var(--text-muted)' }}>
                          {tx.rekeningBerkah && (
                            <span className="font-mono-code">Rek: {tx.rekeningBerkah}</span>
                          )}
                          {tx.updatedBy && <span>· Oleh: {tx.updatedBy}</span>}
                        </div>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => openEditDisbursementModal(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer hover:opacity-85"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--text-primary)',
                            backgroundColor: 'var(--bg-surface-muted)',
                          }}
                        >
                          <Edit3 className="h-3 w-3" />
                          <span>Edit</span>
                        </button>
                        <button
                          type="button"
                          disabled={deletingId === tx.id}
                          onClick={() => handleDeleteRecord(tx)}
                          className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer text-red-600 border-red-500/30 bg-red-500/10 hover:opacity-85 disabled:opacity-50"
                        >
                          <Trash2 className="h-3 w-3" />
                          <span>{deletingId === tx.id ? 'Menghapus...' : 'Hapus'}</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        )}
      </AppModal>

      {/* Modal Import Massal Penyaluran Kafalah (Validasi Utama via Rekening Berkah) */}
      <AppModal
        open={importOpen}
        onClose={() => !importSaving && setImportOpen(false)}
        title="Impor Massal Penyaluran Kafalah"
        subtitle="Validasi utama menggunakan Nomor Rekening Berkah — ID Dai dan tagihan kafalah otomatis dicocokkan."
        maxWidthClass="max-w-5xl"
        footer={
          <>
            <button
              type="button"
              disabled={importSaving}
              onClick={() => setImportOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              Tutup
            </button>
            <button
              type="button"
              disabled={importSaving || importSummary.importable === 0}
              onClick={handleTriggerImportClick}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {importSaving ? (
                <SmartLoader size="sm" inline label="Mengimpor..." context="import-penyaluran" />
              ) : (
                <>
                  <Upload className="h-3.5 w-3.5" />
                  <span>
                    {importSummary.warning > 0
                      ? `Lanjut Konfirmasi & Impor ${importSummary.importable} Baris (${formatRupiah(importSummary.totalNominalValid)})`
                      : `Impor ${importSummary.importable} Baris Valid (${formatRupiah(importSummary.totalNominalValid)})`}
                  </span>
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Info & Template Row */}
          <div
            className="rounded-xl border p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="flex items-start gap-2.5 text-xs">
              <Info className="h-4 w-4 shrink-0 mt-0.5" style={{ color: 'var(--accent-primary)' }} />
              <div className="space-y-0.5">
                <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                  Kolom minimal: Rekening Berkah, Nama Dai, Tanggal Penyaluran, Nominal, Bulan, Keterangan
                </p>
                <p style={{ color: 'var(--text-muted)' }}>
                  Meskipun kolom Nama Dai dikosongkan atau berbeda penulisan, sistem tetap mendeteksi{' '}
                  <strong>ID Dai &amp; Tagihan Kafalah</strong> secara akurat dari{' '}
                  <strong>Nomor Rekening Berkah</strong>. Nominal <strong>minus</strong> (contoh:{' '}
                  <span className="font-mono-code">-200000</span>) juga diterima sebagai koreksi / pengembalian kelebihan transfer dan akan dikonfirmasi sebelum disimpan.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <button
                type="button"
                disabled={importRefreshing}
                onClick={async () => {
                  setImportRefreshing(true);
                  try {
                    await onRefresh();
                  } finally {
                    setImportRefreshing(false);
                  }
                }}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer hover:opacity-90 disabled:opacity-50"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
                title="Sinkronkan ulang tagihan kafalah & data penyaluran terbaru dari server"
              >
                <RefreshCw className={`h-3.5 w-3.5 ${importRefreshing ? 'animate-spin' : ''}`} />
                <span>{importRefreshing ? 'Menyegarkan...' : 'Segarkan Data'}</span>
              </button>
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold shrink-0 cursor-pointer hover:opacity-90"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                }}
              >
                <FileSpreadsheet className="h-4 w-4" />
                <span>Unduh Template (.xlsx)</span>
              </button>
            </div>
          </div>

          {/* File Upload Dropzone */}
          <div
            className="rounded-xl border-2 border-dashed p-5 text-center space-y-2 cursor-pointer transition-colors hover:opacity-90"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
            }}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleFileUpload(f);
                e.target.value = '';
              }}
            />
            <Upload className="h-7 w-7 mx-auto" style={{ color: 'var(--accent-primary)' }} />
            <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              {importFileName ? `File dipilih: ${importFileName}` : 'Klik untuk memilih file Excel (.xlsx / .xls) atau CSV'}
            </div>
            <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Pratinjau &amp; validasi Rekening Berkah ditampilkan sebelum data disimpan.
            </div>
          </div>

          {/* Preview Results */}
          {importRows.length > 0 && (
            <div className="space-y-3">
              {/* Diagnostic Banner if DB already has disbursements or Excel has multiple rows per Dai */}
              {(importSummary.existingDbOverlapCount > 0 || importSummary.multiRowInFileCount > 0) && (
                <div className="rounded-xl border border-blue-500/30 bg-blue-500/[0.08] px-3.5 py-2.5 text-[11px] space-y-1.5">
                  {importSummary.existingDbOverlapCount > 0 && (
                    <div className="flex flex-wrap items-center justify-between gap-2 text-blue-900 dark:text-blue-100">
                      <div className="flex items-start gap-2">
                        <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                        <span>
                          <strong>Info Sinkronisasi:</strong> Sebanyak{' '}
                          <strong>{importSummary.existingDbOverlapCount} Dai</strong> di file ini sudah memiliki catatan penyaluran tersimpan di sistem untuk bulan yang sama (total{' '}
                          <strong>{formatRupiah(importSummary.existingDbOverlapTotal)}</strong>
                          {importSummary.legacyDbCount > 0
                            ? `, termasuk ${importSummary.legacyDbCount} dari arsip lama`
                            : ''}
                          ), sehingga <em>Sisa Tagihan</em> lebih kecil dari <em>Tagihan DPP</em>.
                        </span>
                      </div>
                      {role === 'super_admin' && onNavigateToHistory && (
                        <button
                          type="button"
                          onClick={() => {
                            setImportOpen(false);
                            onNavigateToHistory();
                          }}
                          className="inline-flex items-center gap-1 rounded-lg border border-blue-500/40 bg-white/80 dark:bg-slate-900/60 px-2.5 py-1 text-[11px] font-bold text-blue-700 dark:text-blue-300 cursor-pointer hover:opacity-85 shrink-0"
                        >
                          <History className="h-3 w-3" />
                          <span>Cek / Batalkan Impor Lama</span>
                        </button>
                      )}
                    </div>
                  )}
                  {importSummary.multiRowInFileCount > 0 && (
                    <div className="flex items-start gap-2 text-blue-900 dark:text-blue-100">
                      <Info className="h-4 w-4 shrink-0 mt-0.5 text-blue-600" />
                      <span>
                        <strong>Beberapa Baris per Dai:</strong> Ada{' '}
                        <strong>{importSummary.multiRowInFileCount} Dai</strong> yang muncul lebih dari 1 kali di file Excel ini (transfer bertahap / koreksi). Sisa Tagihan pada baris berikutnya otomatis dikurangi nominal dari baris-baris sebelumnya di file ini.
                      </span>
                    </div>
                  )}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold tabular-nums">
                  <button
                    type="button"
                    onClick={() => setImportFilterTab('all')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-500/12 text-emerald-700 cursor-pointer hover:opacity-85"
                    title="Total baris siap diimpor (Valid + Peringatan)"
                  >
                    Siap Impor: {importSummary.importable}
                  </button>
                  {importSummary.autoMapped > 0 && (
                    <span className="px-2.5 py-1 rounded-lg bg-blue-500/10 text-blue-700">
                      Auto-Deteksi ID via Rekening: {importSummary.autoMapped}
                    </span>
                  )}
                  {importSummary.warning > 0 && (
                    <button
                      type="button"
                      onClick={() => setImportFilterTab('warning')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-amber-500/15 text-amber-800 border border-amber-500/35 cursor-pointer hover:opacity-85"
                      title="Klik untuk melihat semua baris Peringatan (termasuk nominal minus & lebih bayar)"
                    >
                      <AlertTriangle className="h-3.5 w-3.5" />
                      <span>
                        Peringatan: {importSummary.warning}
                        {importSummary.negativeCount > 0 ? ` (${importSummary.negativeCount} minus)` : ''}
                      </span>
                    </button>
                  )}
                  {importSummary.error > 0 && (
                    <button
                      type="button"
                      onClick={() => setImportFilterTab('error')}
                      className="px-2.5 py-1 rounded-lg bg-red-500/10 text-red-700 cursor-pointer hover:opacity-85"
                      title="Klik untuk melihat baris yang ditolak"
                    >
                      Ditolak: {importSummary.error}
                    </button>
                  )}
                </div>

                <div className="inline-flex flex-wrap rounded-lg border p-0.5 text-[11px]" style={{ borderColor: 'var(--border-subtle)' }}>
                  {(
                    [
                      ['all', `Semua (${importSummary.total})`],
                      ['valid', `Valid (${importSummary.valid})`],
                      ['warning', `Peringatan (${importSummary.warning})`],
                      ['error', `Ditolak (${importSummary.error})`],
                    ] as const
                  ).map(([key, label]) => {
                    const isActive = importFilterTab === key;
                    const activeBg =
                      key === 'warning'
                        ? '#d97706'
                        : key === 'error'
                          ? '#dc2626'
                          : 'var(--accent-primary)';
                    return (
                      <button
                        key={key}
                        type="button"
                        onClick={() => setImportFilterTab(key)}
                        className="px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                        style={{
                          backgroundColor: isActive ? activeBg : 'transparent',
                          color: isActive ? '#ffffff' : 'var(--text-secondary)',
                        }}
                      >
                        {label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="overflow-x-auto max-h-[340px]">
                  <table className="w-full text-[11px] border-collapse">
                    <thead className="sticky top-0 z-10">
                      <tr
                        className="border-b"
                        style={{
                          backgroundColor: 'var(--bg-surface-muted)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <th className="py-2 px-2.5 text-left">Baris</th>
                        <th className="py-2 px-2.5 text-left">Rekening Berkah</th>
                        <th className="py-2 px-2.5 text-left">Dai Terdeteksi (ID)</th>
                        <th className="py-2 px-2.5 text-left">Bulan &amp; Tgl</th>
                        <th className="py-2 px-2.5 text-right">Tagihan DPP &amp; Sisa</th>
                        <th className="py-2 px-2.5 text-right">Nominal Impor</th>
                        <th className="py-2 px-2.5 text-left">Status &amp; Validasi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {displayedImportRows.length === 0 ? (
                        <tr>
                          <td colSpan={7} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                            Tidak ada baris pada kategori filter ini.
                          </td>
                        </tr>
                      ) : (
                        displayedImportRows.map((row) => (
                          <tr
                            key={row.rowNum}
                            className={`border-b ${
                              row.status === 'warning'
                                ? 'bg-amber-500/[0.06]'
                                : row.status === 'error'
                                  ? 'bg-red-500/[0.03]'
                                  : ''
                            }`}
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <td className="py-2 px-2.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                              #{row.rowNum}
                            </td>
                            <td className="py-2 px-2.5 font-mono-code font-semibold whitespace-nowrap">
                              {row.rekeningClean || <span className="text-red-600">(kosong)</span>}
                            </td>
                            <td className="py-2 px-2.5 min-w-[170px]">
                              {row.matchedUser ? (
                                <div>
                                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                    {getCanonicalDaiName(row.matchedUser)}
                                  </div>
                                  <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    {row.matchedUser.id}
                                    {row.rawNama &&
                                      row.rawNama.toLowerCase() !==
                                        getCanonicalDaiName(row.matchedUser).toLowerCase() && (
                                        <span> · File: {row.rawNama}</span>
                                      )}
                                  </div>
                                </div>
                              ) : (
                                <span className="text-red-600 font-medium">
                                  {row.rawNama || 'Tidak terdeteksi'}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5 whitespace-nowrap tabular-nums">
                              <div className="font-semibold">
                                {row.bulanYm ? formatYearMonthId(row.bulanYm) : '-'}
                              </div>
                              <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                {row.tanggalYmd}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 text-right tabular-nums whitespace-nowrap">
                              {row.matchedUser ? (
                                <div className="space-y-0.5">
                                  <div
                                    className={`font-bold ${
                                      row.sisaSebelum < 0 ? 'text-rose-600' : ''
                                    }`}
                                    style={row.sisaSebelum >= 0 ? { color: 'var(--text-primary)' } : undefined}
                                  >
                                    Sisa: {formatRupiah(row.sisaSebelum)}
                                  </div>
                                  <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                    DPP: {formatRupiah(row.tagihanLajnah)}
                                  </div>
                                  {row.sudahDiDb !== 0 && (
                                    <div className="text-[10px] text-blue-700 dark:text-blue-300 font-medium">
                                      {row.fromLegacyKafalah ? 'Arsip lama' : 'Di sistem'}:{' '}
                                      {formatRupiah(row.sudahDiDb)}
                                    </div>
                                  )}
                                  {row.prevInFile !== 0 && (
                                    <div className="text-[10px] text-amber-700 dark:text-amber-300 font-medium">
                                      Baris{' '}
                                      {row.prevFileRowNums.length <= 2
                                        ? row.prevFileRowNums.map((n) => `#${n}`).join(',')
                                        : `sblm (${row.prevFileRowNums.length})`}
                                      : {formatRupiah(row.prevInFile)}
                                    </div>
                                  )}
                                </div>
                              ) : (
                                '-'
                              )}
                            </td>
                            <td
                              className={`py-2 px-2.5 text-right tabular-nums font-bold whitespace-nowrap ${
                                row.nominal < 0 ? 'text-rose-700' : ''
                              }`}
                            >
                              <div>{formatRupiah(row.nominal)}</div>
                              {row.nominal < 0 && (
                                <span className="inline-block mt-0.5 px-1.5 py-0.2 rounded text-[9px] font-bold bg-rose-500/15 text-rose-700">
                                  Koreksi Minus
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-2.5 min-w-[230px]">
                              <div className="flex items-start gap-1.5">
                                {row.status === 'valid' ? (
                                  <CheckCircle2 className="h-3.5 w-3.5 text-emerald-600 shrink-0 mt-0.5" />
                                ) : row.status === 'warning' ? (
                                  <AlertTriangle className="h-3.5 w-3.5 text-amber-600 shrink-0 mt-0.5" />
                                ) : (
                                  <XCircle className="h-3.5 w-3.5 text-red-600 shrink-0 mt-0.5" />
                                )}
                                <span
                                  className={
                                    row.status === 'error'
                                      ? 'text-red-700 font-medium'
                                      : row.status === 'warning'
                                        ? 'text-amber-800 dark:text-amber-200 font-medium'
                                        : 'text-emerald-700'
                                  }
                                >
                                  {row.message}
                                </span>
                              </div>
                            </td>
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      </AppModal>

      {/* Modal Konfirmasi Peringatan & Nominal Minus Sebelum Benar-Benar Diimpor */}
      <AppModal
        open={importConfirmOpen}
        onClose={() => !importSaving && setImportConfirmOpen(false)}
        title="Konfirmasi Data Peringatan & Nominal Minus"
        subtitle="Harap periksa kembali baris peringatan berikut sebelum benar-benar disimpan ke data penyaluran kafalah."
        maxWidthClass="max-w-3xl"
        footer={
          <>
            <button
              type="button"
              disabled={importSaving}
              onClick={() => {
                setImportConfirmOpen(false);
                setImportFilterTab('warning');
              }}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-secondary)',
                backgroundColor: 'var(--bg-surface)',
              }}
            >
              Kembali &amp; Cek Ulang
            </button>
            <button
              type="button"
              disabled={importSaving}
              onClick={executeConfirmImport}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-50"
            >
              {importSaving ? (
                <SmartLoader size="sm" inline label="Mengimpor..." context="import-confirm" />
              ) : (
                <>
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    Ya, Konfirmasi &amp; Impor {importSummary.importable} Baris ({formatRupiah(importSummary.totalNominalValid)})
                  </span>
                </>
              )}
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div className="rounded-xl border border-amber-500/35 bg-amber-500/10 p-3.5 space-y-2">
            <div className="flex items-start gap-2 text-amber-900 dark:text-amber-100">
              <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5 text-amber-600" />
              <div className="space-y-1">
                <div className="font-bold">
                  Terdapat {importSummary.warning} baris peringatan dari total {importSummary.importable} baris yang akan diimpor:
                </div>
                <div className="flex flex-wrap gap-2 pt-0.5 font-semibold tabular-nums">
                  {importSummary.negativeCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-rose-500/15 text-rose-700">
                      Nominal Minus (Koreksi / Pengembalian): {importSummary.negativeCount} baris
                    </span>
                  )}
                  {importSummary.overpaymentCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-amber-500/20 text-amber-800">
                      Melebihi Sisa Tagihan (Lebih Bayar): {importSummary.overpaymentCount} baris
                    </span>
                  )}
                  {importSummary.zeroBillCount > 0 && (
                    <span className="px-2 py-0.5 rounded-md bg-blue-500/15 text-blue-700">
                      Tagihan Lajnah Rp 0: {importSummary.zeroBillCount} baris
                    </span>
                  )}
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border overflow-hidden" style={{ borderColor: 'var(--border-subtle)' }}>
            <div className="max-h-72 overflow-y-auto">
              <table className="w-full text-[11px] border-collapse">
                <thead className="sticky top-0" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                  <tr className="border-b" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}>
                    <th className="py-2 px-2.5 text-left">Baris</th>
                    <th className="py-2 px-2.5 text-left">Dai / Daiyah</th>
                    <th className="py-2 px-2.5 text-left">Bulan</th>
                    <th className="py-2 px-2.5 text-right">Nominal</th>
                    <th className="py-2 px-2.5 text-left">Catatan Peringatan</th>
                  </tr>
                </thead>
                <tbody>
                  {warningImportRows.map((w) => (
                    <tr key={w.rowNum} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <td className="py-2 px-2.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        #{w.rowNum}
                      </td>
                      <td className="py-2 px-2.5 font-bold" style={{ color: 'var(--text-primary)' }}>
                        {w.matchedUser ? getCanonicalDaiName(w.matchedUser) : w.rawNama}
                        <div className="font-mono-code font-normal text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {w.matchedUser?.id} · {w.rekeningClean}
                        </div>
                      </td>
                      <td className="py-2 px-2.5 whitespace-nowrap">
                        {formatYearMonthId(w.bulanYm)}
                      </td>
                      <td
                        className={`py-2 px-2.5 text-right font-bold tabular-nums whitespace-nowrap ${
                          w.nominal < 0 ? 'text-rose-700' : 'text-amber-700'
                        }`}
                      >
                        {formatRupiah(w.nominal)}
                      </td>
                      <td className="py-2 px-2.5 text-amber-800 dark:text-amber-200">
                        {w.message}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Dai/Daiyah yang memiliki lebih bayar atau koreksi minus juga akan otomatis ditandai di daftar menu Penyaluran Kafalah agar mudah dipantau dan ditindaklanjuti.
          </p>
        </div>
      </AppModal>

      {/* Modal Link Khusus PJ Transfer Kafalah */}
      <AppModal
        open={pjLinkModalOpen}
        onClose={() => setPjLinkModalOpen(false)}
        title="Link Khusus PJ Transfer Kafalah"
        subtitle="Akses khusus bagi PJ Transfer untuk mencatat penyaluran satuan maupun impor Excel secara tersinkron."
        maxWidthClass="max-w-lg"
        footer={
          <>
            {role === 'super_admin' && onNavigateToAdmin && (
              <button
                type="button"
                onClick={() => {
                  setPjLinkModalOpen(false);
                  onNavigateToAdmin();
                }}
                className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-primary-soft)',
                }}
              >
                Kelola Akun PJ Transfer di Menu Admin
              </button>
            )}
            <button
              type="button"
              onClick={() => setPjLinkModalOpen(false)}
              className="btn-primary rounded-xl px-4 py-2 text-xs font-bold cursor-pointer"
            >
              Selesai
            </button>
          </>
        }
      >
        <div className="space-y-4 text-xs">
          <div
            className="rounded-xl border p-3.5 space-y-2"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
            }}
          >
            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
              Tautan Portal Khusus PJ Transfer:
            </div>
            <div className="flex items-center gap-2">
              <input
                type="text"
                readOnly
                value={pjTransferPortalUrl}
                onFocus={(e) => e.currentTarget.select()}
                className="flex-1 rounded-lg border px-3 py-2 font-mono-code text-[11px]"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="button"
                onClick={handleCopyPjTransferLink}
                className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-bold shrink-0 cursor-pointer"
              >
                {pjLinkCopied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{pjLinkCopied ? 'Disalin' : 'Salin Link'}</span>
              </button>
            </div>
            <div className="pt-1">
              <a
                href={pjTransferPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 text-[11px] font-bold hover:underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                <ExternalLink className="h-3 w-3" />
                <span>Buka Tautan di Tab Baru</span>
              </a>
            </div>
          </div>

          <div className="space-y-1.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
              Cara Penggunaan untuk PJ Transfer:
            </div>
            <ol className="list-decimal pl-4 space-y-1">
              <li>
                Tambahkan akun petugas di menu <strong>Admin → Tambah Admin</strong> lalu pilih jenis peran{' '}
                <strong>PJ Transfer Kafalah</strong>.
              </li>
              <li>
                Bagikan tautan di atas beserta Nomor WA &amp; Kode Akses kepada PJ Transfer tersebut.
              </li>
              <li>
                Saat PJ Transfer masuk, ruang kerjanya langsung fokus pada <strong>Penyaluran Kafalah</strong> (bisa catat per Dai maupun impor Excel massal), dan seluruh data langsung tersinkron ke menu Kafalah &amp; Penyaluran Kafalah.
              </li>
            </ol>
          </div>
        </div>
      </AppModal>
    </div>
  );
};
