import React, { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calendar,
  CalendarCheck2,
  CalendarClock,
  CalendarOff,
  CheckCircle2,
  Clock,
  Edit3,
  ExternalLink,
  Eye,
  FileCheck2,
  Image as ImageIcon,
  Lock,
  Maximize2,
  MessageCircle,
  Plus,
  RefreshCw,
  Save,
  Search,
  Send,
  Settings2,
  Trash2,
  Upload,
  User,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AppModal, ModalOverlayPortal } from '../components/AppModal';
import { SortableHeader, TablePagination, useTablePagination, type SortDirection } from '../components/DataTableControls';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { NumericInput } from '../components/NumericInput';
import { SmartLoader } from '../components/SmartLoader';
import { sortProvinsiByCode } from '../services/wilayahService';
import type {
  AuthRole,
  LeaveConfig,
  LeaveRequest,
  LeaveUploadFile,
  UserAccount,
} from '../types/sapadai';
import { formatDateId, formatDateTimeId, getWhatsAppUrl, normalizeWhatsApp } from '../utils/formatters';
import {
  getCanonicalDaiName,
  isActiveDaiStatus,
  toDriveImageFallbackUrl,
  toDriveImageHdUrl,
} from '../utils/kinerjaHelpers';
import {
  buildAvailableSemesters,
  calculateLeaveDurationDays,
  computeDaiSemesterLeaveBalance,
  DEFAULT_LEAVE_TYPES,
  DEFAULT_SEMESTER_CUTI_QUOTA,
  getSemesterInfoForDate,
  parseLeavePhotoUrls,
} from '../utils/leaveHelpers';

interface PerizinanModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  isInactiveAccount?: boolean;
  scopedUsers: UserAccount[];
  leaves: LeaveRequest[];
  leaveConfig: LeaveConfig;
  isLoading?: boolean;
  onSaveLeave: (
    leave: LeaveRequest,
    files?: LeaveUploadFile[]
  ) => Promise<{ ok: boolean; error?: string }>;
  onSaveLeaveConfig?: (
    cfg: LeaveConfig
  ) => Promise<{ ok: boolean; error?: string }>;
  onRefresh?: () => Promise<void>;
  onToast: (msg: string) => void;
}

type ReviewerTab = 'pengajuan' | 'rekap_semester' | 'pengaturan';
type DaiTab = 'riwayat' | 'ajukan';

const MAX_LEAVE_PHOTOS = 2;

/* ----------------------------------------------------------------------------
   Photo Viewer with SVG Progress Ring + Fallback + Lightbox
   ---------------------------------------------------------------------------- */
const LeaveEvidencePhoto: React.FC<{
  url: string;
  index: number;
  onZoom: (src: string) => void;
}> = ({ url, index, onZoom }) => {
  const hdUrl = useMemo(() => toDriveImageHdUrl(url), [url]);
  const fallbackUrl = useMemo(() => toDriveImageFallbackUrl(url), [url]);
  const [src, setSrc] = useState(hdUrl);
  const [loading, setLoading] = useState(true);
  const [errored, setErrored] = useState(false);

  React.useEffect(() => {
    setSrc(hdUrl);
    setLoading(true);
    setErrored(false);
  }, [hdUrl]);

  return (
    <div
      className="relative rounded-xl border overflow-hidden group"
      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-muted)' }}
    >
      {loading && !errored && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-1.5 z-10 bg-black/5">
          <SmartLoader size="sm" label={`Memuat bukti #${index + 1}...`} context="perizinan-foto" />
        </div>
      )}
      {errored ? (
        <div className="h-44 flex flex-col items-center justify-center gap-2 p-3 text-center">
          <ImageIcon className="h-6 w-6 opacity-40" />
          <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Pratinjau foto tidak dapat ditampilkan langsung.
          </span>
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-[11px] font-bold underline"
            style={{ color: 'var(--accent-primary)' }}
          >
            Buka Foto Asli <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      ) : (
        <img
          src={src}
          alt={`Bukti Persetujuan Pimpinan #${index + 1}`}
          className="w-full h-44 object-cover cursor-zoom-in transition duration-200 group-hover:scale-[1.02]"
          onLoad={() => setLoading(false)}
          onError={() => {
            if (src !== fallbackUrl && fallbackUrl) {
              setSrc(fallbackUrl);
            } else {
              setLoading(false);
              setErrored(true);
            }
          }}
          onClick={() => onZoom(src)}
        />
      )}
      <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px] border-t" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}>
        <span className="font-bold" style={{ color: 'var(--text-secondary)' }}>
          Bukti Foto #{index + 1}
        </span>
        <div className="flex items-center gap-2">
          {!errored && (
            <button
              type="button"
              onClick={() => onZoom(src)}
              className="inline-flex items-center gap-1 font-bold hover:opacity-80"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Maximize2 className="h-3 w-3" /> Perbesar
            </button>
          )}
          <a
            href={url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 font-semibold hover:opacity-80"
            style={{ color: 'var(--text-muted)' }}
          >
            <ExternalLink className="h-3 w-3" />
          </a>
        </div>
      </div>
    </div>
  );
};

function renderLeaveStatusBadge(status: LeaveRequest['status']) {
  if (status === 'Disetujui') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
        style={{ backgroundColor: 'rgba(16,185,129,0.14)', color: '#059669' }}
      >
        <CheckCircle2 className="h-3 w-3" />
        Disetujui
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span
        className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
        style={{ backgroundColor: 'rgba(239,68,68,0.14)', color: '#dc2626' }}
      >
        <XCircle className="h-3 w-3" />
        Ditolak
      </span>
    );
  }
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold whitespace-nowrap"
      style={{ backgroundColor: 'rgba(245,158,11,0.16)', color: '#b45309' }}
    >
      <Clock className="h-3 w-3" />
      Menunggu
    </span>
  );
}

export const PerizinanModule: React.FC<PerizinanModuleProps> = ({
  role,
  currentUser,
  isInactiveAccount = false,
  scopedUsers,
  leaves,
  leaveConfig,
  isLoading = false,
  onSaveLeave,
  onSaveLeaveConfig,
  onRefresh,
  onToast,
}) => {
  const isDaiRole = role === 'dai' || role === 'daiyah';
  const isInactiveDaiLocked =
    isDaiRole && (Boolean(isInactiveAccount) || !isActiveDaiStatus(currentUser.statusKeaktifan));
  const isSuperAdmin = role === 'super_admin';
  const isReviewer = role === 'super_admin' || role === 'admin' || role === 'admin_muslimah';
  const isFemaleScope = role === 'admin_muslimah' || role === 'daiyah';

  const quotaCuti = leaveConfig?.jatahCutiSemester || DEFAULT_SEMESTER_CUTI_QUOTA;
  const leaveTypes = useMemo(
    () =>
      Array.isArray(leaveConfig?.jenisPerizinan) && leaveConfig.jenisPerizinan.length > 0
        ? leaveConfig.jenisPerizinan
        : DEFAULT_LEAVE_TYPES,
    [leaveConfig?.jenisPerizinan]
  );

  // Semester selector options
  const availableSemesters = useMemo(() => buildAvailableSemesters(leaves), [leaves]);
  const currentSemesterInfo = useMemo(() => getSemesterInfoForDate(new Date()), []);
  const [selectedSemesterKey, setSelectedSemesterKey] = useState<string>(
    () => currentSemesterInfo.key
  );
  const selectedSemester = useMemo(
    () =>
      availableSemesters.find((s) => s.key === selectedSemesterKey) ||
      currentSemesterInfo,
    [availableSemesters, selectedSemesterKey, currentSemesterInfo]
  );

  // Tabs
  const [daiTab, setDaiTab] = useState<DaiTab>('riwayat');
  const [reviewerTab, setReviewerTab] = useState<ReviewerTab>('pengajuan');

  // Filter states (Reviewer)
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'Menunggu' | 'Disetujui' | 'Ditolak'>('ALL');
  const [jenisFilter, setJenisFilter] = useState<string>('ALL');
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [wilayahFilter, setWilayahFilter] = useState<string>('ALL');
  const [semesterFilterEnabled, setSemesterFilterEnabled] = useState<boolean>(false);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [rekapFilterMode, setRekapFilterMode] = useState<'ALL' | 'has_leave' | 'over_quota'>('ALL');
  type LeaveSortKey = 'nama' | 'tanggal' | 'jenis' | 'alasan' | 'bukti' | 'status' | 'catatan';
  type RekapSortKey = 'nama' | 'wilayah' | 'total' | 'cuti' | 'sisa' | 'izin' | 'menunggu';
  const [leaveSort, setLeaveSort] = useState<{ key: LeaveSortKey; dir: SortDirection } | null>(null);
  const [rekapSort, setRekapSort] = useState<{ key: RekapSortKey; dir: SortDirection }>({ key: 'total', dir: 'desc' });

  const toggleLeaveSort = (key: LeaveSortKey) => {
    setLeaveSort((prev) => {
      if (prev && prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const numericOrDate = key === 'tanggal' || key === 'bukti';
      return { key, dir: numericOrDate ? 'desc' : 'asc' };
    });
  };

  const toggleRekapSort = (key: RekapSortKey) => {
    setRekapSort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isText = key === 'nama' || key === 'wilayah';
      return { key, dir: isText ? 'asc' : 'desc' };
    });
  };

  // Form Pengajuan (Dai/Daiyah)
  const todayIso = new Date().toISOString().slice(0, 10);
  const [tanggalMulai, setTanggalMulai] = useState<string>(todayIso);
  const [tanggalSelesai, setTanggalSelesai] = useState<string>(todayIso);
  const [jenisPengajuan, setJenisPengajuan] = useState<string>(() => leaveTypes[0] || DEFAULT_LEAVE_TYPES[0]);
  const [alasan, setAlasan] = useState<string>('');
  const [pendingPhotos, setPendingPhotos] = useState<{ fileName: string; mimeType: string; dataUrl: string }[]>([]);
  const [submitting, setSubmitting] = useState<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  // Review / Detail Modal
  const [selectedLeave, setSelectedLeave] = useState<LeaveRequest | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'Disetujui' | 'Ditolak'>('Disetujui');
  const [reviewNote, setReviewNote] = useState<string>('');
  const [savingReview, setSavingReview] = useState<boolean>(false);
  const [lightboxUrl, setLightboxUrl] = useState<string | null>(null);

  // Pengaturan Jenis Perizinan (Super Admin)
  const [editLeaveTypes, setEditLeaveTypes] = useState<string[]>(() => [...leaveTypes]);
  const [newLeaveType, setNewLeaveType] = useState<string>('');
  const [editingTypeIdx, setEditingTypeIdx] = useState<number | null>(null);
  const [editingTypeText, setEditingTypeText] = useState<string>('');
  const [editQuotaCuti, setEditQuotaCuti] = useState<number>(quotaCuti);
  const [savingConfig, setSavingConfig] = useState<boolean>(false);
  const [refreshing, setRefreshing] = useState<boolean>(false);

  React.useEffect(() => {
    setEditLeaveTypes([...leaveTypes]);
    setEditQuotaCuti(quotaCuti);
    if (!leaveTypes.includes(jenisPengajuan) && leaveTypes[0]) {
      setJenisPengajuan(leaveTypes[0]);
    }
  }, [leaveTypes, quotaCuti]);

  // Map user by ID untuk melengkapi wilayah / info Dai
  const userMap = useMemo(() => {
    const map = new Map<string, UserAccount>();
    scopedUsers.forEach((u) => map.set(String(u.id || '').trim().toUpperCase(), u));
    return map;
  }, [scopedUsers]);

  // Daftar Dai dalam cakupan untuk Rekap Semesteran (default Aktif saja)
  const scopedDaiUsers = useMemo(() => {
    if (isDaiRole) return [currentUser];
    return scopedUsers.filter((u) => {
      if (u.role === 'super_admin' || u.role === 'admin' || u.role === 'admin_muslimah') return false;
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      if (isSuperAdmin && genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      if (wilayahFilter !== 'ALL' && (u.provinsiPenempatan || 'Belum Diatur') !== wilayahFilter) {
        return false;
      }
      return true;
    });
  }, [isDaiRole, currentUser, scopedUsers, statusKeaktifanFilter, isSuperAdmin, genderFilter, wilayahFilter]);

  const wilayahOptions = useMemo(() => {
    const s = new Set<string>();
    scopedUsers.forEach((u) => {
      if (u.provinsiPenempatan) s.add(u.provinsiPenempatan);
    });
    return sortProvinsiByCode(Array.from(s));
  }, [scopedUsers]);

  // Saldo semester Dai yang sedang login
  const mySemesterBalance = useMemo(
    () => computeDaiSemesterLeaveBalance(currentUser.id, leaves, selectedSemester, quotaCuti),
    [currentUser.id, leaves, selectedSemester, quotaCuti]
  );

  // Durasi otomatis (read-only) untuk form pengajuan
  const formDurationDays = useMemo(
    () => calculateLeaveDurationDays(tanggalMulai, tanggalSelesai),
    [tanggalMulai, tanggalSelesai]
  );

  const formSemesterInfo = useMemo(
    () => getSemesterInfoForDate(tanggalMulai || todayIso),
    [tanggalMulai, todayIso]
  );

  const formSemesterCurrentBalance = useMemo(
    () => computeDaiSemesterLeaveBalance(currentUser.id, leaves, formSemesterInfo, quotaCuti),
    [currentUser.id, leaves, formSemesterInfo, quotaCuti]
  );

  // Proyeksi dampak jatah cuti vs izin jika pengajuan form ini disetujui
  const projectedTotalDays = formSemesterCurrentBalance.totalHariDisetujui + formDurationDays;
  const projectedCutiUsed = Math.min(quotaCuti, projectedTotalDays);
  const projectedSisaCuti = Math.max(0, quotaCuti - projectedCutiUsed);
  const projectedIzinDays = Math.max(0, projectedTotalDays - quotaCuti);

  // Info WA Pimpinan dari Profil Dai
  const pimpinanNama = currentUser.profil?.namaPimpinan || 'Pimpinan Tempat Tugas';
  const pimpinanWa = normalizeWhatsApp(currentUser.profil?.waPimpinan || '');
  const pimpinanWaUrl = useMemo(() => {
    if (!pimpinanWa) return '';
    const msg =
      `Assalamu'alaikum warahmatullahi wabarakatuh ${pimpinanNama},\n\n` +
      `Saya ${getCanonicalDaiName(currentUser)} (${currentUser.id}) bermaksud memohon izin:\n` +
      `• Jenis: ${jenisPengajuan}\n` +
      `• Tanggal: ${formatDateId(tanggalMulai)} s.d. ${formatDateId(tanggalSelesai)} (${formDurationDays || 0} hari)\n` +
      `• Alasan: ${alasan.trim() || '(akan dijelaskan)'}\n\n` +
      `Mohon persetujuan dari Bapak/Ibu Pimpinan. Jazakumullahu khairan.`;
    return getWhatsAppUrl(pimpinanWa, msg);
  }, [pimpinanWa, pimpinanNama, currentUser, jenisPengajuan, tanggalMulai, tanggalSelesai, formDurationDays, alasan]);

  // Filter daftar pengajuan
  const filteredLeaves = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return [...leaves]
      .filter((l) => {
        if (isDaiRole && String(l.userId || '').trim().toUpperCase() !== String(currentUser.id || '').trim().toUpperCase()) {
          return false;
        }
        if (!isDaiRole) {
          const u = userMap.get(String(l.userId || '').trim().toUpperCase());
          const isAktif = u ? isActiveDaiStatus(u.statusKeaktifan) : true;
          if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
          if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
        }
        if (statusFilter !== 'ALL' && l.status !== statusFilter) return false;
        if (jenisFilter !== 'ALL' && l.jenisPengajuan !== jenisFilter) return false;
        if (isSuperAdmin && genderFilter !== 'ALL' && l.gender !== genderFilter) return false;
        if (wilayahFilter !== 'ALL') {
          const u = userMap.get(String(l.userId || '').trim().toUpperCase());
          if ((u?.provinsiPenempatan || 'Belum Diatur') !== wilayahFilter) return false;
        }
        if (semesterFilterEnabled) {
          const semStart = getSemesterInfoForDate(l.tanggalMulai).key;
          const semEnd = getSemesterInfoForDate(l.tanggalSelesai).key;
          if (semStart !== selectedSemester.key && semEnd !== selectedSemester.key) return false;
        }
        if (q) {
          const u = userMap.get(String(l.userId || '').trim().toUpperCase());
          const hay = `${l.namaPemohon || u?.namaLengkap || ''} ${l.userId} ${l.jenisPengajuan} ${l.alasan} ${u?.provinsiPenempatan || l.wilayahPenempatan || ''}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        if (leaveSort) {
          const factor = leaveSort.dir === 'asc' ? 1 : -1;
          const ua = userMap.get(String(a.userId || '').trim().toUpperCase());
          const ub = userMap.get(String(b.userId || '').trim().toUpperCase());
          let cmp = 0;
          switch (leaveSort.key) {
            case 'nama':
              cmp = (a.namaPemohon || (ua ? getCanonicalDaiName(ua) : a.userId)).localeCompare(
                b.namaPemohon || (ub ? getCanonicalDaiName(ub) : b.userId),
                'id',
                { sensitivity: 'base' }
              );
              break;
            case 'tanggal':
              cmp = String(a.tanggalMulai || '').localeCompare(String(b.tanggalMulai || ''));
              if (cmp === 0) {
                const da = a.durasiHari || calculateLeaveDurationDays(a.tanggalMulai, a.tanggalSelesai);
                const db = b.durasiHari || calculateLeaveDurationDays(b.tanggalMulai, b.tanggalSelesai);
                cmp = da - db;
              }
              break;
            case 'jenis':
              cmp = String(a.jenisPengajuan || '').localeCompare(String(b.jenisPengajuan || ''), 'id', { sensitivity: 'base' });
              break;
            case 'alasan':
              cmp = String(a.alasan || '').localeCompare(String(b.alasan || ''), 'id', { sensitivity: 'base' });
              break;
            case 'bukti':
              cmp = parseLeavePhotoUrls(a.lampiranUrl).length - parseLeavePhotoUrls(b.lampiranUrl).length;
              break;
            case 'status': {
              const rank = (s: string) => (s === 'Menunggu' ? 0 : s === 'Disetujui' ? 1 : 2);
              cmp = rank(a.status) - rank(b.status);
              break;
            }
            case 'catatan':
              cmp = String(a.catatanKeputusan || '').localeCompare(String(b.catatanKeputusan || ''), 'id', { sensitivity: 'base' });
              break;
          }
          if (cmp !== 0) return cmp * factor;
        }
        // Prioritaskan Menunggu di atas untuk reviewer, lalu tanggal terbaru
        if (isReviewer && statusFilter === 'ALL') {
          const pa = a.status === 'Menunggu' ? 0 : 1;
          const pb = b.status === 'Menunggu' ? 0 : 1;
          if (pa !== pb) return pa - pb;
        }
        return String(b.tanggalPengajuan || b.tanggalMulai || '').localeCompare(
          String(a.tanggalPengajuan || a.tanggalMulai || '')
        );
      });
  }, [
    leaves,
    isDaiRole,
    currentUser.id,
    statusKeaktifanFilter,
    statusFilter,
    jenisFilter,
    isSuperAdmin,
    genderFilter,
    wilayahFilter,
    userMap,
    semesterFilterEnabled,
    selectedSemester.key,
    searchQuery,
    isReviewer,
    leaveSort,
  ]);

  // Pagination daftar pengajuan (default 20)
  const leavesPagination = useTablePagination(filteredLeaves, {
    defaultPageSize: 20,
    resetDeps: [statusKeaktifanFilter, statusFilter, jenisFilter, genderFilter, wilayahFilter, semesterFilterEnabled, selectedSemesterKey, searchQuery, leaveSort?.key, leaveSort?.dir],
  });

  // Data Rekap Cuti & Izin Semesteran (per Dai)
  const semesterRekapRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return scopedDaiUsers
      .map((u) => {
        const balance = computeDaiSemesterLeaveBalance(u.id, leaves, selectedSemester, quotaCuti);
        return {
          user: u,
          nama: getCanonicalDaiName(u),
          wilayah: [u.kabupatenPenempatan, u.provinsiPenempatan].filter(Boolean).join(', ') || '-',
          balance,
        };
      })
      .filter((row) => {
        if (rekapFilterMode === 'has_leave' && row.balance.totalHariDisetujui === 0 && row.balance.pendingHari === 0) {
          return false;
        }
        if (rekapFilterMode === 'over_quota' && row.balance.hariIzin === 0) {
          return false;
        }
        if (q) {
          const hay = `${row.nama} ${row.user.id} ${row.wilayah}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      })
      .sort((a, b) => {
        const factor = rekapSort.dir === 'asc' ? 1 : -1;
        let cmp = 0;
        switch (rekapSort.key) {
          case 'nama':
            cmp = a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
            break;
          case 'wilayah':
            cmp = a.wilayah.localeCompare(b.wilayah, 'id', { sensitivity: 'base' });
            break;
          case 'total':
            cmp = a.balance.totalHariDisetujui - b.balance.totalHariDisetujui;
            break;
          case 'cuti':
            cmp = a.balance.cutiTerpakai - b.balance.cutiTerpakai;
            break;
          case 'sisa':
            cmp = a.balance.sisaCuti - b.balance.sisaCuti;
            break;
          case 'izin':
            cmp = a.balance.hariIzin - b.balance.hariIzin;
            break;
          case 'menunggu':
            cmp = a.balance.pendingHari - b.balance.pendingHari;
            break;
        }
        if (cmp !== 0) return cmp * factor;
        return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
      });
  }, [scopedDaiUsers, leaves, selectedSemester, quotaCuti, rekapFilterMode, searchQuery, rekapSort]);

  const rekapPagination = useTablePagination(semesterRekapRows, {
    defaultPageSize: 20,
    resetDeps: [selectedSemesterKey, genderFilter, wilayahFilter, rekapFilterMode, searchQuery, rekapSort.key, rekapSort.dir],
  });

  // KPI Ringkasan untuk Reviewer
  const reviewerKpi = useMemo(() => {
    const menunggu = filteredLeaves.filter((l) => l.status === 'Menunggu').length;
    const disetujuiList = filteredLeaves.filter((l) => l.status === 'Disetujui');
    const ditolak = filteredLeaves.filter((l) => l.status === 'Ditolak').length;
    const totalHariDisetujui = disetujuiList.reduce(
      (s, l) => s + (l.durasiHari || calculateLeaveDurationDays(l.tanggalMulai, l.tanggalSelesai)),
      0
    );
    return {
      total: filteredLeaves.length,
      menunggu,
      disetujui: disetujuiList.length,
      ditolak,
      totalHariDisetujui,
    };
  }, [filteredLeaves]);

  // Handle upload foto (max 2, ukuran asli)
  const handleSelectPhotos = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;

    const remaining = MAX_LEAVE_PHOTOS - pendingPhotos.length;
    if (remaining <= 0) {
      onToast(`Maksimal ${MAX_LEAVE_PHOTOS} foto bukti persetujuan pimpinan.`);
      if (fileInputRef.current) fileInputRef.current.value = '';
      return;
    }

    const toProcess = files.slice(0, remaining);
    if (files.length > remaining) {
      onToast(`Hanya ${remaining} foto tambahan yang diambil (maksimal ${MAX_LEAVE_PHOTOS} foto).`);
    }

    const loaded: { fileName: string; mimeType: string; dataUrl: string }[] = [];
    for (const file of toProcess) {
      if (!file.type.startsWith('image/')) {
        onToast(`File "${file.name}" bukan gambar. Pilih file foto (JPG/PNG/WEBP).`);
        continue;
      }
      if (file.size > 15 * 1024 * 1024) {
        onToast(`Ukuran "${file.name}" melebihi 15 MB.`);
        continue;
      }
      const dataUrl = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Gagal membaca file'));
        reader.readAsDataURL(file);
      });
      loaded.push({
        fileName: file.name,
        mimeType: file.type || 'image/jpeg',
        dataUrl,
      });
    }

    if (loaded.length > 0) {
      setPendingPhotos((prev) => [...prev, ...loaded].slice(0, MAX_LEAVE_PHOTOS));
    }
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleSubmitLeave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isInactiveDaiLocked) {
      onToast(
        `Status akun Anda saat ini tidak aktif (${currentUser.statusKeaktifan || 'Tidak Aktif'}). Pengajuan perizinan dinonaktifkan. Silakan hubungi Lajnah Dai.`
      );
      return;
    }
    if (!tanggalMulai || !tanggalSelesai) {
      onToast('Tanggal mulai dan tanggal akhir izin wajib diisi.');
      return;
    }
    if (formDurationDays <= 0) {
      onToast('Tanggal akhir izin tidak boleh lebih awal dari tanggal mulai.');
      return;
    }
    if (!jenisPengajuan.trim()) {
      onToast('Pilih jenis perizinan terlebih dahulu.');
      return;
    }
    if (!alasan.trim() || alasan.trim().length < 5) {
      onToast('Tuliskan rincian / alasan izin minimal 5 karakter.');
      return;
    }
    if (pendingPhotos.length === 0) {
      onToast('Unggah minimal 1 foto bukti persetujuan pimpinan (maksimal 2 foto).');
      return;
    }

    setSubmitting(true);
    try {
      const uploadFiles: LeaveUploadFile[] = pendingPhotos.map((p) => {
        const base64 = p.dataUrl.includes(',') ? p.dataUrl.split(',')[1] : p.dataUrl;
        return {
          name: p.fileName,
          mimeType: p.mimeType,
          base64,
        };
      });

      const newRecord: LeaveRequest = {
        id: `IZN-${Date.now()}`,
        userId: currentUser.id,
        namaPemohon: getCanonicalDaiName(currentUser),
        gender: currentUser.gender,
        wilayahPenempatan: currentUser.provinsiPenempatan || currentUser.kabupatenPenempatan || '-',
        jenisPengajuan,
        tanggalMulai,
        tanggalSelesai,
        durasiHari: formDurationDays,
        alasan: alasan.trim(),
        lampiranUrl: '',
        status: 'Menunggu',
        tanggalPengajuan: new Date().toISOString().slice(0, 10),
        catatanKeputusan: '',
        diputuskanOleh: '',
        tanggalKeputusan: '',
      };

      const res = await onSaveLeave(newRecord, uploadFiles);
      if (res.ok) {
        onToast('Pengajuan perizinan & bukti persetujuan pimpinan berhasil dikirim.');
        setAlasan('');
        setPendingPhotos([]);
        setTanggalMulai(todayIso);
        setTanggalSelesai(todayIso);
        setDaiTab('riwayat');
      } else {
        onToast(
          res.error || 'Pengajuan belum berhasil terkirim. Silakan periksa koneksi internet lalu coba kembali.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  };

  const openReviewModal = (leave: LeaveRequest) => {
    setSelectedLeave(leave);
    setReviewDecision(leave.status === 'Ditolak' ? 'Ditolak' : 'Disetujui');
    setReviewNote(leave.catatanKeputusan || '');
  };

  const handleSaveDecision = async () => {
    if (!selectedLeave) return;
    if (reviewDecision === 'Ditolak' && !reviewNote.trim()) {
      onToast('Tuliskan alasan penolakan agar Dai/Daiyah dapat memahaminya.');
      return;
    }
    setSavingReview(true);
    try {
      const nowIso = new Date().toISOString().slice(0, 16).replace('T', ' ');
      const updated: LeaveRequest = {
        ...selectedLeave,
        durasiHari:
          selectedLeave.durasiHari ||
          calculateLeaveDurationDays(selectedLeave.tanggalMulai, selectedLeave.tanggalSelesai),
        status: reviewDecision,
        catatanKeputusan: reviewNote.trim(),
        diputuskanOleh: `${currentUser.namaLengkap} (${currentUser.id})`,
        tanggalKeputusan: nowIso,
      };
      const res = await onSaveLeave(updated);
      if (res.ok) {
        onToast(`Pengajuan ${selectedLeave.namaPemohon} ditandai ${reviewDecision}.`);
        setSelectedLeave(null);
      } else {
        onToast(res.error || 'Gagal menyimpan keputusan perizinan.');
      }
    } finally {
      setSavingReview(false);
    }
  };

  // Handler Pengaturan Jenis Perizinan (Super Admin)
  const handleAddLeaveType = () => {
    const val = newLeaveType.trim();
    if (!val) return;
    if (editLeaveTypes.some((t) => t.toLowerCase() === val.toLowerCase())) {
      onToast('Jenis perizinan tersebut sudah ada.');
      return;
    }
    setEditLeaveTypes((prev) => [...prev, val]);
    setNewLeaveType('');
  };

  const handleMoveLeaveType = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= editLeaveTypes.length) return;
    setEditLeaveTypes((prev) => {
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const handleSaveSettings = async () => {
    if (!onSaveLeaveConfig) return;
    const cleaned = editLeaveTypes.map((s) => s.trim()).filter(Boolean);
    if (cleaned.length === 0) {
      onToast('Minimal harus ada 1 jenis perizinan.');
      return;
    }
    const safeQuota = Math.max(1, Math.min(90, Math.round(Number(editQuotaCuti) || DEFAULT_SEMESTER_CUTI_QUOTA)));
    setSavingConfig(true);
    try {
      const res = await onSaveLeaveConfig({
        jenisPerizinan: cleaned,
        jatahCutiSemester: safeQuota,
      });
      if (res.ok) {
        onToast('Pengaturan jenis perizinan & jatah cuti semesteran berhasil disimpan.');
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan perizinan.');
      }
    } finally {
      setSavingConfig(false);
    }
  };

  const handleRefresh = async () => {
    if (!onRefresh) return;
    setRefreshing(true);
    try {
      await onRefresh();
    } finally {
      setRefreshing(false);
    }
  };

  // Saldo semester untuk Dai yang sedang dibuka di modal review
  const selectedLeaveBalance = useMemo(() => {
    if (!selectedLeave) return null;
    const sem = getSemesterInfoForDate(selectedLeave.tanggalMulai);
    return computeDaiSemesterLeaveBalance(selectedLeave.userId, leaves, sem, quotaCuti);
  }, [selectedLeave, leaves, quotaCuti]);

  const selectedLeavePhotos = useMemo(
    () => (selectedLeave ? parseLeavePhotoUrls(selectedLeave.lampiranUrl) : []),
    [selectedLeave]
  );

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="surface-card p-4 sm:p-5 flex flex-col xl:flex-row xl:items-center xl:justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <span
            className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <CalendarOff className="h-5 w-5" />
          </span>
          <div className="min-w-0">
            <h1 className="text-lg sm:text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {isDaiRole
                ? 'Perizinan & Cuti Saya'
                : isFemaleScope
                  ? 'Perizinan & Cuti Daiyah'
                  : isSuperAdmin
                    ? 'Perizinan & Cuti'
                    : 'Perizinan & Cuti Dai'}
            </h1>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Jatah cuti {quotaCuti} hari/semester (Sem 1: Sep–Feb · Sem 2: Mar–Agu). Kelebihannya tercatat sebagai Izin.
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 min-w-0">
          {isDaiRole ? (
            <div
              className="inline-flex flex-wrap rounded-xl p-1 border max-w-full"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setDaiTab('riwayat')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  daiTab === 'riwayat'
                    ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <CalendarCheck2 className="h-3.5 w-3.5 shrink-0" />
                Riwayat &amp; Saldo
              </button>
              <button
                type="button"
                disabled={isInactiveDaiLocked}
                title={
                  isInactiveDaiLocked
                    ? `Pengajuan perizinan dinonaktifkan karena status akun tidak aktif (${currentUser.statusKeaktifan || 'Tidak Aktif'}).`
                    : undefined
                }
                onClick={() => {
                  if (isInactiveDaiLocked) {
                    onToast('Status akun Anda tidak aktif. Pengajuan perizinan dinonaktifkan. Silakan hubungi Lajnah Dai.');
                    return;
                  }
                  setDaiTab('ajukan');
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap ${
                  isInactiveDaiLocked ? 'opacity-50 cursor-not-allowed' : 'cursor-pointer'
                }`}
                style={
                  !isInactiveDaiLocked && daiTab === 'ajukan'
                    ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                {isInactiveDaiLocked ? <Lock className="h-3.5 w-3.5 shrink-0" /> : <Plus className="h-3.5 w-3.5 shrink-0" />}
                Ajukan Izin
              </button>
            </div>
          ) : (
            <div
              className="inline-flex flex-wrap rounded-xl p-1 border max-w-full"
              style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setReviewerTab('pengajuan')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  reviewerTab === 'pengajuan'
                    ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <FileCheck2 className="h-3.5 w-3.5 shrink-0" />
                Pengajuan
                {reviewerKpi.menunggu > 0 && (
                  <span className="ml-0.5 rounded-full px-1.5 py-0.2 text-[10px] font-black bg-amber-500 text-white">
                    {reviewerKpi.menunggu}
                  </span>
                )}
              </button>
              <button
                type="button"
                onClick={() => setReviewerTab('rekap_semester')}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                style={
                  reviewerTab === 'rekap_semester'
                    ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <CalendarClock className="h-3.5 w-3.5 shrink-0" />
                Rekap Cuti
              </button>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => setReviewerTab('pengaturan')}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition whitespace-nowrap cursor-pointer"
                  style={
                    reviewerTab === 'pengaturan'
                      ? { backgroundColor: 'var(--accent-primary)', color: 'var(--accent-on-primary)' }
                      : { color: 'var(--text-secondary)' }
                  }
                >
                  <Settings2 className="h-3.5 w-3.5 shrink-0" />
                  Jenis Izin
                </button>
              )}
            </div>
          )}

          {onRefresh && (
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing || isLoading}
              className="btn-secondary text-xs whitespace-nowrap"
            >
              {refreshing || isLoading ? (
                <SmartLoader size="xs" inline tone="accent" context="perizinan-refresh" />
              ) : (
                <RefreshCw className="h-3.5 w-3.5" />
              )}
              Segarkan
            </button>
          )}
        </div>
      </div>

      {/* ====================================================================
          TAMPILAN DAI / DAIYAH
         ==================================================================== */}
      {isDaiRole && (
        <>
          {/* Kartu Saldo Cuti & Izin Semesteran Dai */}
          <div className="surface-card p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                <CalendarClock className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                Saldo Jatah Cuti &amp; Izin Semesteran
              </div>
              <select
                aria-label="Pilih Semester"
                value={selectedSemester.key}
                onChange={(e) => setSelectedSemesterKey(e.target.value)}
                className="input-field !w-full sm:!w-auto !min-h-0 h-8 py-1 px-2.5 text-xs font-bold"
              >
                {availableSemesters.map((sem) => (
                  <option key={sem.key} value={sem.key}>
                    {sem.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Jatah Cuti Semester
                </div>
                <div className="mt-1 text-xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {mySemesterBalance.quotaCuti} <span className="text-xs font-semibold">hari</span>
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {selectedSemester.shortLabel}
                </div>
              </div>

              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Cuti Terpakai
                </div>
                <div className="mt-1 text-xl font-black tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {mySemesterBalance.cutiTerpakai} <span className="text-xs font-semibold">/ {mySemesterBalance.quotaCuti} hr</span>
                </div>
                <div className="mt-1.5 h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((mySemesterBalance.cutiTerpakai / Math.max(1, mySemesterBalance.quotaCuti)) * 100))}%`,
                      backgroundColor: mySemesterBalance.sisaCuti === 0 ? '#f59e0b' : 'var(--accent-primary)',
                    }}
                  />
                </div>
              </div>

              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Sisa Jatah Cuti
                </div>
                <div
                  className="mt-1 text-xl font-black tabular-nums"
                  style={{ color: mySemesterBalance.sisaCuti > 0 ? '#059669' : '#d97706' }}
                >
                  {mySemesterBalance.sisaCuti} <span className="text-xs font-semibold">hari</span>
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  {mySemesterBalance.pendingHari > 0
                    ? `${mySemesterBalance.pendingHari} hari menunggu persetujuan`
                    : 'Dihitung dari izin disetujui'}
                </div>
              </div>

              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Izin (Melebihi Jatah Cuti)
                </div>
                <div
                  className="mt-1 text-xl font-black tabular-nums"
                  style={{ color: mySemesterBalance.hariIzin > 0 ? '#dc2626' : 'var(--text-primary)' }}
                >
                  {mySemesterBalance.hariIzin} <span className="text-xs font-semibold">hari</span>
                </div>
                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Total disetujui: {mySemesterBalance.totalHariDisetujui} hari
                </div>
              </div>
            </div>
          </div>

          {!isInactiveDaiLocked && daiTab === 'ajukan' ? (
            <form onSubmit={handleSubmitLeave} className="surface-card p-4 sm:p-5 space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                <div>
                  <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Formulir Pengajuan Perizinan / Cuti
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                    Silakan minta persetujuan Pimpinan Tempat Tugas terlebih dahulu via WhatsApp, lalu unggah bukti persetujuannya di bawah ini.
                  </p>
                </div>
                {pimpinanWaUrl ? (
                  <a
                    href={pimpinanWaUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold text-white shadow-sm hover:opacity-90 shrink-0"
                    style={{ backgroundColor: '#16a34a' }}
                  >
                    <MessageCircle className="h-4 w-4" />
                    Minta Izin ke Pimpinan (WA)
                  </a>
                ) : (
                  <span className="text-[11px] rounded-lg px-2.5 py-1.5 border" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                    Nomor WA Pimpinan belum diisi di Profil
                  </span>
                )}
              </div>

              {/* Grid Input Tanggal & Durasi Otomatis */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Tanggal Mulai Izin <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    value={tanggalMulai}
                    onChange={(e) => {
                      const v = e.target.value;
                      setTanggalMulai(v);
                      if (tanggalSelesai && v > tanggalSelesai) setTanggalSelesai(v);
                    }}
                    className="input-field w-full py-2 px-3 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Tanggal Akhir Izin <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="date"
                    required
                    min={tanggalMulai}
                    value={tanggalSelesai}
                    onChange={(e) => setTanggalSelesai(e.target.value)}
                    className="input-field w-full py-2 px-3 text-xs font-semibold"
                  />
                </div>

                <div>
                  <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                    Durasi Izin (Otomatis)
                  </label>
                  <div
                    className="w-full py-2 px-3 rounded-xl border text-xs font-extrabold tabular-nums flex items-center justify-between select-none"
                    style={{
                      backgroundColor: 'var(--bg-muted)',
                      borderColor: formDurationDays > 0 ? 'var(--border-subtle)' : '#ef4444',
                      color: formDurationDays > 0 ? 'var(--accent-primary)' : '#dc2626',
                    }}
                  >
                    <span>{formDurationDays > 0 ? `${formDurationDays} Hari` : 'Tanggal tidak valid'}</span>
                    <span className="text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Terhitung otomatis
                    </span>
                  </div>
                </div>
              </div>

              {/* Simulasi Dampak Jatah Cuti Semester */}
              {formDurationDays > 0 && (
                <div
                  className="rounded-xl p-3 border text-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2"
                  style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="space-y-0.5">
                    <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      Estimasi Saldo {formSemesterInfo.label} jika disetujui:
                    </div>
                    <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      Total terpakai menjadi <strong>{projectedTotalDays} hari</strong> → Jatah Cuti{' '}
                      <strong>{projectedCutiUsed}/{quotaCuti} hr</strong> (Sisa <strong>{projectedSisaCuti} hr</strong>)
                      {projectedIzinDays > 0 && (
                        <>
                          {' '}· Kelebihan tercatat sebagai Izin: <strong className="text-amber-700 dark:text-amber-300">{projectedIzinDays} hari</strong>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              {/* Jenis Perizinan */}
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Jenis Perizinan <span className="text-rose-500">*</span>
                </label>
                <select
                  required
                  value={jenisPengajuan}
                  onChange={(e) => setJenisPengajuan(e.target.value)}
                  className="input-field w-full py-2.5 px-3 text-xs font-semibold"
                >
                  {leaveTypes.map((jt) => (
                    <option key={jt} value={jt}>
                      {jt}
                    </option>
                  ))}
                </select>
              </div>

              {/* Rincian / Alasan Izin */}
              <div>
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Rincian / Alasan Izin <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={3}
                  value={alasan}
                  onChange={(e) => setAlasan(e.target.value)}
                  placeholder="Tuliskan penjelasan atau alasan perizinan secara jelas..."
                  className="input-field w-full p-3 text-xs"
                />
              </div>

              {/* Upload Bukti Persetujuan Pimpinan (Maks 2 Foto) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <label className="block text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Bukti Persetujuan Pimpinan <span className="text-rose-500">*</span>
                    <span className="ml-1.5 font-normal text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      (Screenshot chat WA / surat izin — maksimal {MAX_LEAVE_PHOTOS} foto)
                    </span>
                  </label>
                  <span className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                    {pendingPhotos.length} / {MAX_LEAVE_PHOTOS} foto
                  </span>
                </div>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  multiple
                  onChange={handleSelectPhotos}
                  className="hidden"
                />

                {pendingPhotos.length < MAX_LEAVE_PHOTOS && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full rounded-xl border-2 border-dashed p-5 flex flex-col items-center justify-center gap-2 hover:opacity-85 transition cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-muted)' }}
                  >
                    <Upload className="h-6 w-6" style={{ color: 'var(--accent-primary)' }} />
                    <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Pilih Foto Bukti Persetujuan Pimpinan
                    </span>
                    <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Format JPG, PNG, atau WEBP (maksimal {MAX_LEAVE_PHOTOS} foto, resolusi asli)
                    </span>
                  </button>
                )}

                {pendingPhotos.length > 0 && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {pendingPhotos.map((photo, idx) => (
                      <div
                        key={`${photo.fileName}-${idx}`}
                        className="relative rounded-xl border overflow-hidden"
                        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-muted)' }}
                      >
                        <img
                          src={photo.dataUrl}
                          alt={photo.fileName}
                          className="w-full h-40 object-cover"
                        />
                        <div className="px-2.5 py-1.5 flex items-center justify-between text-[11px]" style={{ backgroundColor: 'var(--bg-surface)' }}>
                          <span className="truncate font-semibold max-w-[190px]" style={{ color: 'var(--text-secondary)' }}>
                            {photo.fileName}
                          </span>
                          <button
                            type="button"
                            onClick={() => setPendingPhotos((prev) => prev.filter((_, i) => i !== idx))}
                            className="inline-flex items-center gap-1 text-rose-600 font-bold hover:opacity-80"
                          >
                            <Trash2 className="h-3.5 w-3.5" /> Hapus
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <button
                  type="button"
                  onClick={() => setDaiTab('riwayat')}
                  className="btn-secondary text-xs"
                  disabled={submitting}
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting || formDurationDays <= 0}
                  className="btn-primary text-xs"
                >
                  {submitting ? (
                    <SmartLoader size="xs" inline tone="inherit" context="perizinan-submit" label="Mengirim Pengajuan..." />
                  ) : (
                    <>
                      <Send className="h-3.5 w-3.5" />
                      Kirim Pengajuan Perizinan
                    </>
                  )}
                </button>
              </div>
            </form>
          ) : (
            /* Riwayat Pengajuan Dai */
            <div className="surface-card p-4 sm:p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Riwayat Pengajuan Perizinan Saya
                </h2>
                <button
                  type="button"
                  onClick={() => setDaiTab('ajukan')}
                  className="btn-primary text-xs"
                >
                  <Plus className="h-3.5 w-3.5" />
                  Ajukan Izin Baru
                </button>
              </div>

              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-xs text-left border-collapse">
                  <thead>
                    <tr
                      className="border-b text-[11px] uppercase tracking-wider"
                      style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                    >
                      <th className="py-2.5 px-2.5 w-11 text-center font-bold">No.</th>
                      <SortableHeader label="Tanggal & Durasi" sortKey="tanggal" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'desc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[155px]" />
                      <SortableHeader label="Jenis Perizinan" sortKey="jenis" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[150px]" />
                      <SortableHeader label="Alasan" sortKey="alasan" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[180px]" />
                      <SortableHeader label="Bukti" sortKey="bukti" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'desc'} onToggle={toggleLeaveSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                      <SortableHeader label="Status" sortKey="status" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold w-32" />
                      <SortableHeader label="Catatan & Keputusan" sortKey="catatan" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[155px]" />
                      <th className="py-2.5 px-2.5 font-bold text-center w-16">Detail</th>
                    </tr>
                  </thead>
                  <tbody>
                    {leavesPagination.paginatedItems.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                          Belum ada riwayat pengajuan perizinan.
                        </td>
                      </tr>
                    ) : (
                      leavesPagination.paginatedItems.map((item, idx) => {
                        const dur = item.durasiHari || calculateLeaveDurationDays(item.tanggalMulai, item.tanggalSelesai);
                        const photos = parseLeavePhotoUrls(item.lampiranUrl);
                        return (
                          <tr key={item.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                            <td className="py-2.5 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                              {leavesPagination.startIndex + idx + 1}
                            </td>
                            <td className="py-2.5 px-3 whitespace-nowrap">
                              <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                                {formatDateId(item.tanggalMulai)} – {formatDateId(item.tanggalSelesai)}
                              </div>
                              <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                                {dur} hari · {getSemesterInfoForDate(item.tanggalMulai).shortLabel}
                              </div>
                            </td>
                            <td className="py-2.5 px-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                              {item.jenisPengajuan}
                            </td>
                            <td className="py-2.5 px-3 max-w-[230px] truncate" title={item.alasan} style={{ color: 'var(--text-secondary)' }}>
                              {item.alasan}
                            </td>
                            <td className="py-2.5 px-2.5 text-center">
                              {photos.length > 0 ? (
                                <button
                                  type="button"
                                  onClick={() => openReviewModal(item)}
                                  className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border hover:opacity-80"
                                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                                >
                                  <ImageIcon className="h-3 w-3" /> {photos.length} foto
                                </button>
                              ) : (
                                <span style={{ color: 'var(--text-muted)' }}>—</span>
                              )}
                            </td>
                            <td className="py-2.5 px-3">{renderLeaveStatusBadge(item.status)}</td>
                            <td className="py-2.5 px-3">
                              <div className="text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                                {item.catatanKeputusan || (item.status === 'Menunggu' ? 'Menunggu tinjauan' : '—')}
                              </div>
                              {item.tanggalKeputusan && (
                                <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                  {formatDateTimeId(item.tanggalKeputusan)}
                                </div>
                              )}
                            </td>
                            <td className="py-2.5 px-2.5 text-center">
                              <button
                                type="button"
                                onClick={() => openReviewModal(item)}
                                className="inline-flex items-center justify-center h-7 w-7 rounded-lg border hover:opacity-80"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                                title="Lihat detail perizinan"
                              >
                                <Eye className="h-3.5 w-3.5" />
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
                page={leavesPagination.page}
                pageSize={leavesPagination.pageSize}
                totalItems={leavesPagination.totalItems}
                totalPages={leavesPagination.totalPages}
                startIndex={leavesPagination.startIndex}
                endIndex={leavesPagination.endIndex}
                onPageChange={leavesPagination.setPage}
                onPageSizeChange={leavesPagination.setPageSize}
                itemLabel="pengajuan"
              />
            </div>
          )}
        </>
      )}

      {/* ====================================================================
          TAMPILAN ADMIN, ADMIN MUSLIMAH & SUPER ADMIN
         ==================================================================== */}
      {isReviewer && reviewerTab === 'pengajuan' && (
        <>
          {/* 4 KPI Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card p-3.5 space-y-1">
              <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                Total Pengajuan
              </div>
              <div className="text-2xl font-black tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {reviewerKpi.total}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Sesuai filter aktif
              </div>
            </div>
            <div className="surface-card p-3.5 space-y-1">
              <div className="text-xs font-semibold text-amber-700 dark:text-amber-400">
                Menunggu Tinjauan
              </div>
              <div className="text-2xl font-black tabular-nums text-amber-600 dark:text-amber-400">
                {reviewerKpi.menunggu}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Perlu persetujuan/keputusan
              </div>
            </div>
            <div className="surface-card p-3.5 space-y-1">
              <div className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
                Disetujui
              </div>
              <div className="text-2xl font-black tabular-nums text-emerald-600 dark:text-emerald-400">
                {reviewerKpi.disetujui}
              </div>
              <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                Total {reviewerKpi.totalHariDisetujui} hari izin/cuti
              </div>
            </div>
            <div className="surface-card p-3.5 space-y-1">
              <div className="text-xs font-semibold text-rose-700 dark:text-rose-400">
                Ditolak
              </div>
              <div className="text-2xl font-black tabular-nums text-rose-600 dark:text-rose-400">
                {reviewerKpi.ditolak}
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Dengan catatan penolakan
              </div>
            </div>
          </div>

          {/* Baris Filter Terpadu (1 Baris) */}
          <UnifiedFilterBar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Cari nama, ID, jenis izin, atau alasan..."
            enableKelompokFilter={!isDaiRole}
            fields={[
              {
                type: 'segmented',
                id: 'iz-keaktifan',
                label: 'Keaktifan Dai',
                value: statusKeaktifanFilter,
                defaultValue: 'AKTIF',
                placement: 'inline',
                hidden: isDaiRole,
                options: [
                  { value: 'AKTIF', label: 'Aktif' },
                  { value: 'ALL', label: 'Semua' },
                  { value: 'NONAKTIF', label: 'Nonaktif' },
                ],
                onChange: (v) => setStatusKeaktifanFilter(v as 'AKTIF' | 'ALL' | 'NONAKTIF'),
              },
              {
                type: 'segmented',
                id: 'iz-status',
                label: 'Status',
                value: statusFilter,
                defaultValue: 'ALL',
                placement: 'inline',
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'Menunggu', label: 'Menunggu' },
                  { value: 'Disetujui', label: 'Disetujui' },
                  { value: 'Ditolak', label: 'Ditolak' },
                ],
                onChange: (v) =>
                  setStatusFilter(v as 'ALL' | 'Menunggu' | 'Disetujui' | 'Ditolak'),
              },
              {
                type: 'segmented',
                id: 'iz-gender',
                label: 'Kategori (Dai / Daiyah)',
                value: genderFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                hidden: !isSuperAdmin,
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'L', label: 'Dai' },
                  { value: 'P', label: 'Daiyah' },
                ],
                onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
              },
              {
                type: 'select',
                id: 'iz-jenis',
                label: 'Jenis Perizinan',
                value: jenisFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                options: [
                  { value: 'ALL', label: 'Semua Jenis Izin' },
                  ...leaveTypes.map((jt) => ({ value: jt, label: jt })),
                ],
                onChange: setJenisFilter,
              },
              {
                type: 'select',
                id: 'iz-wilayah',
                label: 'Wilayah / Provinsi',
                value: wilayahFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                hidden: isDaiRole,
                options: [
                  { value: 'ALL', label: 'Semua Wilayah' },
                  ...wilayahOptions.map((w) => ({ value: w, label: w })),
                ],
                onChange: setWilayahFilter,
              },
              {
                type: 'switch',
                id: 'iz-sem-toggle',
                label: 'Filter Per Semester',
                description: selectedSemester.shortLabel,
                checked: semesterFilterEnabled,
                onChange: setSemesterFilterEnabled,
                placement: 'popover',
              },
              {
                type: 'select',
                id: 'iz-sem-select',
                label: 'Pilih Semester',
                value: selectedSemester.key,
                defaultValue: availableSemesters[0]?.key || selectedSemester.key,
                placement: 'popover',
                options: availableSemesters.map((s) => ({ value: s.key, label: s.label })),
                onChange: (v) => {
                  setSelectedSemesterKey(v);
                  setSemesterFilterEnabled(true);
                },
              },
            ]}
            resultCount={filteredLeaves.length}
            totalCount={leaves.length}
            resultLabel="pengajuan"
            resetKelompokOnReset={!isDaiRole}
          />

          {/* Tabel Daftar Pengajuan Perizinan */}
          <div className="surface-card p-4 space-y-3">
            <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
              <table className="w-full text-xs text-left border-collapse">
                <thead>
                  <tr
                    className="border-b text-[11px] uppercase tracking-wider"
                    style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                  >
                    <th className="py-2.5 px-2.5 w-11 text-center font-bold">No.</th>
                    <SortableHeader label={`Nama ${isFemaleScope ? 'Daiyah' : 'Dai'}`} sortKey="nama" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[185px]" />
                    <SortableHeader label="Tanggal & Durasi" sortKey="tanggal" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'desc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[165px]" />
                    <SortableHeader label="Jenis & Alasan" sortKey="jenis" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold min-w-[180px]" />
                    <SortableHeader label="Bukti" sortKey="bukti" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'desc'} onToggle={toggleLeaveSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                    <SortableHeader label="Status" sortKey="status" activeKey={leaveSort?.key || ('' as LeaveSortKey)} direction={leaveSort?.dir || 'asc'} onToggle={toggleLeaveSort} className="py-2.5 px-3 font-bold w-36" />
                    <th className="py-2.5 px-3 font-bold text-center w-24">Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {leavesPagination.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada pengajuan perizinan yang sesuai filter.
                      </td>
                    </tr>
                  ) : (
                    leavesPagination.paginatedItems.map((item, idx) => {
                      const u = userMap.get(String(item.userId || '').trim().toUpperCase());
                      const dur = item.durasiHari || calculateLeaveDurationDays(item.tanggalMulai, item.tanggalSelesai);
                      const photos = parseLeavePhotoUrls(item.lampiranUrl);
                      return (
                        <tr key={item.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                          <td className="py-2.5 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                            {leavesPagination.startIndex + idx + 1}
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {item.namaPemohon || (u ? getCanonicalDaiName(u) : item.userId)}
                            </div>
                            <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                              {item.userId} · {u?.provinsiPenempatan || '-'}
                            </div>
                          </td>
                          <td className="py-2.5 px-3 whitespace-nowrap">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {formatDateId(item.tanggalMulai)} – {formatDateId(item.tanggalSelesai)}
                            </div>
                            <div className="text-[11px] font-bold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                              {dur} hari · {getSemesterInfoForDate(item.tanggalMulai).shortLabel}
                            </div>
                          </td>
                          <td className="py-2.5 px-3">
                            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {item.jenisPengajuan}
                            </div>
                            <div className="text-[11px] truncate max-w-[240px]" title={item.alasan} style={{ color: 'var(--text-secondary)' }}>
                              {item.alasan}
                            </div>
                          </td>
                          <td className="py-2.5 px-2.5 text-center">
                            {photos.length > 0 ? (
                              <button
                                type="button"
                                onClick={() => openReviewModal(item)}
                                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold border hover:opacity-80"
                                style={{ borderColor: 'var(--border-subtle)', color: 'var(--accent-primary)' }}
                              >
                                <ImageIcon className="h-3 w-3" /> {photos.length} foto
                              </button>
                            ) : (
                              <span style={{ color: 'var(--text-muted)' }}>—</span>
                            )}
                          </td>
                          <td className="py-2.5 px-3">
                            {renderLeaveStatusBadge(item.status)}
                            {item.tanggalKeputusan && (
                              <div className="text-[10px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                                {formatDateTimeId(item.tanggalKeputusan)}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center">
                            <button
                              type="button"
                              onClick={() => openReviewModal(item)}
                              className={item.status === 'Menunggu' ? 'btn-primary py-1.5 px-2.5 text-[11px]' : 'btn-secondary py-1.5 px-2.5 text-[11px]'}
                            >
                              {item.status === 'Menunggu' ? 'Tinjau' : 'Detail'}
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
              page={leavesPagination.page}
              pageSize={leavesPagination.pageSize}
              totalItems={leavesPagination.totalItems}
              totalPages={leavesPagination.totalPages}
              startIndex={leavesPagination.startIndex}
              endIndex={leavesPagination.endIndex}
              onPageChange={leavesPagination.setPage}
              onPageSizeChange={leavesPagination.setPageSize}
              itemLabel="pengajuan"
            />
          </div>
        </>
      )}

      {/* TAB 2 REVIEWER: REKAP CUTI & IZIN SEMESTERAN */}
      {isReviewer && reviewerTab === 'rekap_semester' && (
        <div className="surface-card p-4 sm:p-5 space-y-4">
          <div>
            <h2 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Rekap Jatah Cuti &amp; Izin — {selectedSemester.label}
            </h2>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Jatah cuti semesteran adalah <strong>{quotaCuti} hari</strong>. Jika total izin disetujui 20 hari, maka tercatat <strong>{quotaCuti} hari Cuti</strong> (sisa 0) dan <strong>{Math.max(0, 20 - quotaCuti)} hari Izin</strong>.
            </p>
          </div>

          <UnifiedFilterBar
            searchValue={searchQuery}
            onSearchChange={setSearchQuery}
            searchPlaceholder="Cari nama atau ID Dai/Daiyah..."
            enableKelompokFilter={!isDaiRole}
            leadingSlot={
              <select
                aria-label="Pilih Semester Rekap"
                value={selectedSemester.key}
                onChange={(e) => setSelectedSemesterKey(e.target.value)}
                className="input-field !min-h-0 h-9 py-1 px-2.5 text-xs font-bold"
              >
                {availableSemesters.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            }
            fields={[
              {
                type: 'segmented',
                id: 'iz-rekap-keaktifan',
                label: 'Keaktifan Dai',
                value: statusKeaktifanFilter,
                defaultValue: 'AKTIF',
                placement: 'inline',
                hidden: isDaiRole,
                options: [
                  { value: 'AKTIF', label: 'Aktif' },
                  { value: 'ALL', label: 'Semua' },
                  { value: 'NONAKTIF', label: 'Nonaktif' },
                ],
                onChange: (v) => setStatusKeaktifanFilter(v as 'AKTIF' | 'ALL' | 'NONAKTIF'),
              },
              {
                type: 'segmented',
                id: 'iz-rekap-mode',
                label: 'Status Cuti',
                value: rekapFilterMode,
                defaultValue: 'ALL',
                placement: 'inline',
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'has_leave', label: 'Ada Izin' },
                  { value: 'over_quota', label: 'Melebihi Cuti' },
                ],
                onChange: (v) => setRekapFilterMode(v as 'ALL' | 'has_leave' | 'over_quota'),
              },
              {
                type: 'segmented',
                id: 'iz-rekap-gender',
                label: 'Kategori (Dai / Daiyah)',
                value: genderFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                hidden: !isSuperAdmin,
                options: [
                  { value: 'ALL', label: 'Semua' },
                  { value: 'L', label: 'Dai' },
                  { value: 'P', label: 'Daiyah' },
                ],
                onChange: (v) => setGenderFilter(v as 'ALL' | 'L' | 'P'),
              },
              {
                type: 'select',
                id: 'iz-rekap-wilayah',
                label: 'Wilayah / Provinsi',
                value: wilayahFilter,
                defaultValue: 'ALL',
                placement: 'popover',
                hidden: isDaiRole,
                options: [
                  { value: 'ALL', label: 'Semua Wilayah' },
                  ...wilayahOptions.map((w) => ({ value: w, label: w })),
                ],
                onChange: setWilayahFilter,
              },
            ]}
            resultCount={semesterRekapRows.length}
            resultLabel="Dai"
            resetKelompokOnReset={!isDaiRole}
          />

          <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
            <table className="w-full text-xs text-left border-collapse">
              <thead>
                <tr
                  className="border-b text-[11px] uppercase tracking-wider"
                  style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                >
                  <th className="py-2.5 px-2.5 w-11 text-center font-bold">No.</th>
                  <SortableHeader label={`Nama ${isFemaleScope ? 'Daiyah' : 'Dai'}`} sortKey="nama" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} className="py-2.5 px-3 font-bold min-w-[190px]" />
                  <SortableHeader label="Wilayah" sortKey="wilayah" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} className="py-2.5 px-3 font-bold min-w-[140px]" />
                  <SortableHeader label="Total Disetujui" sortKey="total" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                  <SortableHeader label={`Cuti Terpakai (${quotaCuti} hr)`} sortKey="cuti" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="center" className="py-2.5 px-3 font-bold w-36" />
                  <SortableHeader label="Sisa Cuti" sortKey="sisa" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                  <SortableHeader label={`Hari Izin (> ${quotaCuti} hr)`} sortKey="izin" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                  <SortableHeader label="Menunggu" sortKey="menunggu" activeKey={rekapSort.key} direction={rekapSort.dir} onToggle={toggleRekapSort} align="center" className="py-2.5 px-2.5 font-bold w-24" />
                </tr>
              </thead>
              <tbody>
                {rekapPagination.paginatedItems.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                      Tidak ada data yang sesuai filter.
                    </td>
                  </tr>
                ) : (
                  rekapPagination.paginatedItems.map((row, idx) => {
                    const b = row.balance;
                    const pct = Math.min(100, Math.round((b.cutiTerpakai / Math.max(1, b.quotaCuti)) * 100));
                    return (
                      <tr key={row.user.id} className="border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                        <td className="py-2.5 px-2.5 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                          {rekapPagination.startIndex + idx + 1}
                        </td>
                        <td className="py-2.5 px-3">
                          <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                            {row.nama}
                          </div>
                          <div className="text-[10px] font-mono" style={{ color: 'var(--text-muted)' }}>
                            {row.user.id}
                          </div>
                        </td>
                        <td className="py-2.5 px-3 max-w-[175px] truncate" title={row.wilayah} style={{ color: 'var(--text-secondary)' }}>
                          {row.wilayah}
                        </td>
                        <td className="py-2.5 px-2.5 text-center tabular-nums font-black" style={{ color: b.totalHariDisetujui > 0 ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                          {b.totalHariDisetujui > 0 ? `${b.totalHariDisetujui} hr` : '0 hr'}
                        </td>
                        <td className="py-2.5 px-3 tabular-nums">
                          <div className="flex items-center justify-between text-[11px] font-bold">
                            <span>{b.cutiTerpakai} hr</span>
                            <span style={{ color: 'var(--text-muted)' }}>{pct}%</span>
                          </div>
                          <div className="mt-1 h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: b.sisaCuti === 0 ? '#f59e0b' : 'var(--accent-primary)',
                              }}
                            />
                          </div>
                        </td>
                        <td className="py-2.5 px-2.5 text-center tabular-nums font-bold" style={{ color: b.sisaCuti > 0 ? '#059669' : '#d97706' }}>
                          {b.sisaCuti} hr
                        </td>
                        <td className="py-2.5 px-2.5 text-center tabular-nums">
                          {b.hariIzin > 0 ? (
                            <span className="inline-flex rounded-md px-2 py-0.5 text-[11px] font-extrabold bg-rose-500/15 text-rose-600 dark:text-rose-400">
                              {b.hariIzin} hr
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>0 hr</span>
                          )}
                        </td>
                        <td className="py-2.5 px-2.5 text-center tabular-nums">
                          {b.pendingHari > 0 ? (
                            <span className="inline-flex rounded-md px-2 py-0.5 text-[11px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                              {b.pendingHari} hr
                            </span>
                          ) : (
                            <span style={{ color: 'var(--text-muted)' }}>—</span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          <TablePagination
            page={rekapPagination.page}
            pageSize={rekapPagination.pageSize}
            totalItems={rekapPagination.totalItems}
            totalPages={rekapPagination.totalPages}
            startIndex={rekapPagination.startIndex}
            endIndex={rekapPagination.endIndex}
            onPageChange={rekapPagination.setPage}
            onPageSizeChange={rekapPagination.setPageSize}
            itemLabel={isFemaleScope ? 'daiyah' : 'dai'}
          />
        </div>
      )}

      {/* TAB 3 SUPER ADMIN: PENGATURAN JENIS PERIZINAN & JATAH CUTI */}
      {isSuperAdmin && reviewerTab === 'pengaturan' && (
        <div className="surface-card p-4 sm:p-5 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
            <div>
              <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Pengaturan Jenis Perizinan &amp; Jatah Cuti Semesteran
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Atur pilihan jenis perizinan yang tampil pada formulir pengajuan Dai/Daiyah serta jatah cuti per semester.
              </p>
            </div>
            <button
              type="button"
              onClick={handleSaveSettings}
              disabled={savingConfig}
              className="btn-primary text-xs"
            >
              {savingConfig ? <SmartLoader size="xs" inline tone="inherit" context="perizinan-config" /> : <Save className="h-3.5 w-3.5" />}
              Simpan Pengaturan
            </button>
          </div>

          {/* Jatah Cuti Semesteran */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl p-4 border space-y-2" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
              <label className="block text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Jatah Cuti Semesteran (Hari)
              </label>
              <div className="flex items-center gap-2">
                <NumericInput
                  min={1}
                  max={90}
                  emptyFallback={1}
                  value={editQuotaCuti}
                  onValueChange={setEditQuotaCuti}
                  className="input-field w-28 py-2 px-3 text-sm font-black tabular-nums"
                />
                <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  hari / semester
                </span>
              </div>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Semester 1 berlaku <strong>September – Februari</strong>; Semester 2 berlaku <strong>Maret – Agustus</strong>.
              </p>
            </div>

            <div className="rounded-xl p-4 border space-y-2" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
              <label className="block text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Tambah Jenis Perizinan Baru
              </label>
              <div className="flex items-center gap-2">
                <input
                  type="text"
                  value={newLeaveType}
                  onChange={(e) => setNewLeaveType(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleAddLeaveType();
                    }
                  }}
                  placeholder="Contoh: Izin tugas luar daerah"
                  className="input-field flex-1 py-2 px-3 text-xs"
                />
                <button type="button" onClick={handleAddLeaveType} className="btn-secondary text-xs">
                  <Plus className="h-3.5 w-3.5" /> Tambah
                </button>
              </div>
            </div>
          </div>

          {/* Daftar Jenis Perizinan (Edit / Reorder / Hapus) */}
          <div className="space-y-2">
            <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Daftar Jenis Perizinan ({editLeaveTypes.length} pilihan)
            </div>
            <div className="space-y-1.5">
              {editLeaveTypes.map((item, idx) => (
                <div
                  key={`${item}-${idx}`}
                  className="flex items-center justify-between gap-2 rounded-xl px-3 py-2 border"
                  style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                >
                  <div className="flex items-center gap-2.5 flex-1 min-w-0">
                    <span className="text-xs font-bold tabular-nums w-6 text-center" style={{ color: 'var(--text-muted)' }}>
                      {idx + 1}.
                    </span>
                    {editingTypeIdx === idx ? (
                      <input
                        type="text"
                        value={editingTypeText}
                        onChange={(e) => setEditingTypeText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            if (editingTypeText.trim()) {
                              setEditLeaveTypes((prev) =>
                                prev.map((v, i) => (i === idx ? editingTypeText.trim() : v))
                              );
                            }
                            setEditingTypeIdx(null);
                          }
                        }}
                        className="input-field flex-1 py-1 px-2.5 text-xs font-semibold"
                        autoFocus
                      />
                    ) : (
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {item}
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    {editingTypeIdx === idx ? (
                      <button
                        type="button"
                        onClick={() => {
                          if (editingTypeText.trim()) {
                            setEditLeaveTypes((prev) =>
                              prev.map((v, i) => (i === idx ? editingTypeText.trim() : v))
                            );
                          }
                          setEditingTypeIdx(null);
                        }}
                        className="btn-primary py-1 px-2 text-[11px]"
                      >
                        OK
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => {
                          setEditingTypeIdx(idx);
                          setEditingTypeText(item);
                        }}
                        className="p-1.5 rounded-lg border hover:opacity-80"
                        style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                        title="Ubah nama jenis izin"
                      >
                        <Edit3 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={idx === 0}
                      onClick={() => handleMoveLeaveType(idx, -1)}
                      className="p-1.5 rounded-lg border disabled:opacity-30 hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      title="Naikkan urutan"
                    >
                      <ArrowUp className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={idx === editLeaveTypes.length - 1}
                      onClick={() => handleMoveLeaveType(idx, 1)}
                      className="p-1.5 rounded-lg border disabled:opacity-30 hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
                      title="Turunkan urutan"
                    >
                      <ArrowDown className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={editLeaveTypes.length <= 1}
                      onClick={() => setEditLeaveTypes((prev) => prev.filter((_, i) => i !== idx))}
                      className="p-1.5 rounded-lg border disabled:opacity-30 text-rose-600 hover:opacity-80"
                      style={{ borderColor: 'var(--border-subtle)' }}
                      title="Hapus jenis izin"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* ====================================================================
          MODAL DETAIL & TINJAUAN PERIZINAN
         ==================================================================== */}
      <AppModal
        open={Boolean(selectedLeave)}
        onClose={() => setSelectedLeave(null)}
        title={
          selectedLeave
            ? `${isReviewer ? 'Tinjauan' : 'Detail'} Perizinan — ${selectedLeave.namaPemohon}`
            : 'Detail Perizinan'
        }
        subtitle={selectedLeave ? `${selectedLeave.userId} · Diajukan ${formatDateId(selectedLeave.tanggalPengajuan)}` : undefined}
        maxWidthClass="max-w-2xl"
      >
        {selectedLeave && (
          <div className="space-y-4">
            {/* Info Ringkas Pengajuan */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Jenis Perizinan
                </div>
                <div className="mt-0.5 text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  {selectedLeave.jenisPengajuan}
                </div>
              </div>
              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Rentang &amp; Durasi
                </div>
                <div className="mt-0.5 text-xs font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                  {formatDateId(selectedLeave.tanggalMulai)} – {formatDateId(selectedLeave.tanggalSelesai)} (
                  {selectedLeave.durasiHari || calculateLeaveDurationDays(selectedLeave.tanggalMulai, selectedLeave.tanggalSelesai)} hr)
                </div>
              </div>
              <div className="rounded-xl p-3 border" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-[10px] font-bold uppercase" style={{ color: 'var(--text-muted)' }}>
                  Status Saat Ini
                </div>
                <div className="mt-1">{renderLeaveStatusBadge(selectedLeave.status)}</div>
              </div>
            </div>

            {/* Saldo Semester Dai */}
            {selectedLeaveBalance && (
              <div
                className="rounded-xl p-3 border flex flex-wrap items-center justify-between gap-2 text-xs"
                style={{ backgroundColor: 'var(--accent-soft)', borderColor: 'var(--border-subtle)' }}
              >
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Saldo {selectedLeaveBalance.semester.label}:
                </div>
                <div className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Cuti Terpakai: <strong>{selectedLeaveBalance.cutiTerpakai}/{selectedLeaveBalance.quotaCuti} hr</strong> · Sisa Cuti:{' '}
                  <strong>{selectedLeaveBalance.sisaCuti} hr</strong> · Izin:{' '}
                  <strong className={selectedLeaveBalance.hariIzin > 0 ? 'text-rose-600 dark:text-rose-400' : ''}>
                    {selectedLeaveBalance.hariIzin} hr
                  </strong>
                </div>
              </div>
            )}

            {/* Alasan */}
            <div className="rounded-xl p-3.5 border space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                Rincian / Alasan Izin
              </div>
              <p className="text-xs whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                {selectedLeave.alasan || '-'}
              </p>
            </div>

            {/* Bukti Persetujuan Pimpinan */}
            <div className="space-y-2">
              <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Bukti Persetujuan Pimpinan ({selectedLeavePhotos.length} foto)
              </div>
              {selectedLeavePhotos.length > 0 ? (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {selectedLeavePhotos.map((u, i) => (
                    <LeaveEvidencePhoto
                      key={`${u}-${i}`}
                      url={u}
                      index={i}
                      onZoom={(src) => setLightboxUrl(src)}
                    />
                  ))}
                </div>
              ) : (
                <div className="rounded-xl p-4 border text-center text-xs" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <AlertCircle className="h-4 w-4 mx-auto mb-1 opacity-50" />
                  Belum ada foto bukti persetujuan yang dilampirkan.
                </div>
              )}
            </div>

            {/* Form Keputusan (Admin, Admin Muslimah, Super Admin) */}
            {isReviewer ? (
              <div className="rounded-xl p-4 border space-y-3" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  Keputusan Tinjauan
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setReviewDecision('Disetujui')}
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold border-2 transition"
                    style={
                      reviewDecision === 'Disetujui'
                        ? { backgroundColor: 'rgba(16,185,129,0.14)', borderColor: '#10b981', color: '#047857' }
                        : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                    }
                  >
                    <CheckCircle2 className="h-4 w-4" />
                    Setujui Izin
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewDecision('Ditolak')}
                    className="flex items-center justify-center gap-1.5 rounded-xl py-2.5 text-xs font-extrabold border-2 transition"
                    style={
                      reviewDecision === 'Ditolak'
                        ? { backgroundColor: 'rgba(239,68,68,0.14)', borderColor: '#ef4444', color: '#b91c1c' }
                        : { backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }
                    }
                  >
                    <XCircle className="h-4 w-4" />
                    Tolak Izin
                  </button>
                </div>

                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Catatan Keputusan {reviewDecision === 'Ditolak' && <span className="text-rose-500">*</span>}
                  </label>
                  <textarea
                    rows={2}
                    value={reviewNote}
                    onChange={(e) => setReviewNote(e.target.value)}
                    placeholder={
                      reviewDecision === 'Disetujui'
                        ? 'Catatan singkat (opsional), misal: Semoga Allah mudahkan urusannya...'
                        : 'Tuliskan alasan penolakan / kelengkapan yang diperlukan...'
                    }
                    className="input-field w-full p-2.5 text-xs"
                  />
                </div>

                <div className="flex items-center justify-between gap-2 pt-1">
                  {selectedLeave.diputuskanOleh ? (
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Terakhir diputuskan oleh {selectedLeave.diputuskanOleh}
                      {selectedLeave.tanggalKeputusan ? ` · ${formatDateTimeId(selectedLeave.tanggalKeputusan)}` : ''}
                    </span>
                  ) : (
                    <span />
                  )}
                  <button
                    type="button"
                    disabled={savingReview}
                    onClick={handleSaveDecision}
                    className="btn-primary text-xs"
                  >
                    {savingReview ? <SmartLoader size="xs" inline tone="inherit" context="perizinan-review" /> : <Save className="h-3.5 w-3.5" />}
                    Simpan Keputusan
                  </button>
                </div>
              </div>
            ) : (
              selectedLeave.catatanKeputusan && (
                <div className="rounded-xl p-3 border text-xs" style={{ backgroundColor: 'var(--bg-muted)', borderColor: 'var(--border-subtle)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Catatan Keputusan
                  </div>
                  <div className="mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                    {selectedLeave.catatanKeputusan}
                  </div>
                  {selectedLeave.tanggalKeputusan && (
                    <div className="mt-1 text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Diputuskan pada {formatDateTimeId(selectedLeave.tanggalKeputusan)}
                    </div>
                  )}
                </div>
              )
            )}
          </div>
        )}
      </AppModal>

      {/* Lightbox Fullscreen Foto */}
      <ModalOverlayPortal
        open={Boolean(lightboxUrl)}
        onClose={() => setLightboxUrl(null)}
        className="fixed inset-0 bg-black/85 flex items-center justify-center p-4"
        ariaLabel="Pratinjau Bukti Persetujuan"
      >
        <button
          type="button"
          onClick={() => setLightboxUrl(null)}
          className="absolute top-4 right-4 h-10 w-10 rounded-full bg-white/15 text-white flex items-center justify-center hover:bg-white/25 cursor-pointer"
          aria-label="Tutup foto"
        >
          <X className="h-5 w-5" />
        </button>
        {lightboxUrl && (
          <img
            src={lightboxUrl}
            alt="Bukti Persetujuan Pimpinan"
            className="max-h-[90vh] max-w-[92vw] object-contain rounded-xl shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          />
        )}
      </ModalOverlayPortal>
    </div>
  );
};
