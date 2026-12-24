import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Award,
  BarChart3,
  BookOpen,
  Briefcase,
  Building2,
  CalendarOff,
  Check,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Columns2,
  ExternalLink,
  Eye,
  FileText,
  Filter,
  HeartHandshake,
  History,
  Image as ImageIcon,
  LayoutList,
  Maximize2,
  MessageCircle,
  Mic,
  RefreshCw,
  Save,
  Search,
  Send,
  ShieldCheck,
  SortAsc,
  Sparkles,
  UserCheck,
  UserCog,
  Users,
  X,
  XCircle,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import {
  SortableHeader,
  TablePagination,
  compareSortValues,
  useTablePagination,
  type SortDirection,
} from '../components/DataTableControls';
import { UnifiedFilterBar } from '../components/UnifiedFilterBar';
import { apiService } from '../services/apiService';
import { compareWilayahNameByCode } from '../services/wilayahService';
import type {
  AdminAccount,
  AuthRole,
  KinerjaReportRecord,
  KinerjaVerifikasiRecord,
  KinerjaVerifikasiStatus,
  LeaveRequest,
  UserAccount,
  VerifikatorAssignment,
} from '../types/sapadai';
import { formatDateId, formatNumberId } from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';
import {
  formatIndoDateShort,
  formatIndoDateTimeShort,
  formatPenempatanLabel,
  getCanonicalDaiName,
  getVerifikasiStatusLabel,
  isActiveDaiStatus,
  normalizeKinerjaWaInput,
  parseIndoTimestampMs,
  parseKaryaRincian,
  parseSharingRincian,
  parseSilaRincian,
  resolveDaiMonthVerificationStatus,
  splitPhotoUrls,
  toDriveImageFallbackUrl,
  toDriveImageHdUrl,
  VERIFIKASI_TEMPLATES_DITERIMA,
  VERIFIKASI_TEMPLATES_DITOLAK,
  type KaryaRowItem,
  type SharingRowItem,
  type SilaRowItem,
} from '../utils/kinerjaHelpers';
import { parseBulanLaporan } from '../utils/kinerjaScoring';
import {
  DEFAULT_SEMESTER_CUTI_QUOTA,
  getDaiMonthLeaveSummary,
  type DaiMonthLeaveSummary,
} from '../utils/leaveHelpers';

/* ============================================================================
   SHARED HELPERS & STATUS BADGES
   ============================================================================ */

type VerifViewMode = 'split' | 'modal';
type VerifSortOrder = 'oldest' | 'newest' | 'name_asc' | 'name_desc' | 'id_asc' | 'id_desc';

interface DaiVerifikasiRow {
  user: UserAccount;
  daiId: string;
  nama: string;
  penempatanLabel: string;
  wilayahKey: string;
  report: KinerjaReportRecord | null;
  status: KinerjaVerifikasiStatus;
  latestVerif: KinerjaVerifikasiRecord | null;
  previousVerif: KinerjaVerifikasiRecord | null;
  historyForMonth: KinerjaVerifikasiRecord[];
  submitMs: number;
  assignedVerifikatorId: string;
  assignedVerifikatorName: string;
  leaveSummary: DaiMonthLeaveSummary | null;
}

function toNum(v: number | string | undefined): number {
  const n = Number(v);
  return Number.isFinite(n) ? n : 0;
}

function buildWaLink(raw?: string): string {
  const clean = normalizeKinerjaWaInput(String(raw || ''));
  if (!clean || clean.length < 9) return '';
  return `https://wa.me/${clean}`;
}

function getUserWilayahKey(u: UserAccount): string {
  return (
    u.provinsiPenempatan ||
    u.kabupatenPenempatan ||
    u.unitPenempatan ||
    'Lainnya'
  );
}

export function renderVerifikasiStatusBadge(status: KinerjaVerifikasiStatus, compact = false) {
  const base = compact
    ? 'inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold whitespace-nowrap'
    : 'inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold whitespace-nowrap';

  if (status === 'Diterima') {
    return (
      <span
        className={base}
        style={{ backgroundColor: 'rgba(16,185,129,0.14)', color: '#059669' }}
      >
        <CheckCircle2 className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        Diterima
      </span>
    );
  }
  if (status === 'Ditolak') {
    return (
      <span
        className={base}
        style={{ backgroundColor: 'rgba(239,68,68,0.14)', color: '#dc2626' }}
      >
        <XCircle className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        Ditolak / Revisi
      </span>
    );
  }
  if (status === 'Menunggu Verifikasi') {
    return (
      <span
        className={base}
        style={{ backgroundColor: 'rgba(245,158,11,0.16)', color: '#b45309' }}
      >
        <Clock className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
        Menunggu Verifikasi
      </span>
    );
  }
  return (
    <span
      className={base}
      style={{
        backgroundColor: 'var(--bg-surface-muted)',
        color: 'var(--text-muted)',
      }}
    >
      <AlertCircle className={compact ? 'h-3 w-3' : 'h-3.5 w-3.5'} />
      Belum Masuk
    </span>
  );
}

/* ============================================================================
   HD SCREENSHOT VIEWER (SLIDE + THUMBNAILS + FULLSCREEN LIGHTBOX)
   ============================================================================ */

const PhotoProgressRing: React.FC<{ progress: number; label?: string }> = ({
  progress,
  label = 'Memuat foto persetujuan...',
}) => {
  const size = 64;
  const strokeWidth = 5;
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(6, Math.min(100, Math.round(progress)));
  const dashOffset = circumference - (clamped / 100) * circumference;

  return (
    <div className="flex flex-col items-center justify-center gap-2.5 py-8 px-4 select-none">
      <div className="relative h-16 w-16 flex items-center justify-center">
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="-rotate-90"
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--border-subtle)"
            strokeWidth={strokeWidth}
          />
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--accent-primary)"
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            style={{ transition: 'stroke-dashoffset 180ms ease-out' }}
          />
        </svg>
        <svg
          width={size}
          height={size}
          viewBox={`0 0 ${size} ${size}`}
          className="absolute inset-0 animate-spin"
          style={{ animationDuration: '1.35s' }}
          aria-hidden="true"
        >
          <circle
            cx={size / 2}
            cy={size / 2}
            r={radius}
            fill="none"
            stroke="var(--accent-primary)"
            strokeOpacity={0.28}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            strokeDasharray={`${circumference * 0.22} ${circumference * 0.78}`}
          />
        </svg>
        <span
          className="absolute text-xs font-extrabold tabular-nums"
          style={{ color: 'var(--accent-primary)' }}
        >
          {clamped}%
        </span>
      </div>
      <div className="text-center">
        <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </p>
        <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
          Mengambil gambar resolusi tinggi...
        </p>
      </div>
    </div>
  );
};

const ScreenshotGalleryViewer: React.FC<{
  urls: string[];
  daiName: string;
}> = ({ urls, daiName }) => {
  const [activeIdx, setActiveIdx] = useState(0);
  const [fallbackMap, setFallbackMap] = useState<Record<string, boolean>>({});
  const [failedMap, setFailedMap] = useState<Record<string, boolean>>({});
  const [loadedSrc, setLoadedSrc] = useState<string>('');
  const [ringProgress, setRingProgress] = useState<number>(14);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [lightboxLoadedSrc, setLightboxLoadedSrc] = useState<string>('');
  const [retrySeed, setRetrySeed] = useState(0);

  const urlsKey = urls.join('|');
  useEffect(() => {
    setActiveIdx(0);
    setFallbackMap({});
    setFailedMap({});
    setLoadedSrc('');
    setLightboxLoadedSrc('');
    setRingProgress(14);
  }, [urlsKey]);

  const safeIdx = urls.length > 0 ? Math.min(activeIdx, urls.length - 1) : 0;
  const activeRaw = urls[safeIdx] || '';
  const getImgSrc = (raw: string) =>
    fallbackMap[raw] ? toDriveImageFallbackUrl(raw) : toDriveImageHdUrl(raw);
  const activeSrc = activeRaw ? getImgSrc(activeRaw) : '';
  const isMainLoading = Boolean(activeSrc) && loadedSrc !== activeSrc && !failedMap[activeRaw];
  const isLightboxLoading =
    lightboxOpen && Boolean(activeSrc) && lightboxLoadedSrc !== activeSrc && !failedMap[activeRaw];

  // Smooth simulated progress ring animation while the new image downloads
  useEffect(() => {
    if (!isMainLoading && !isLightboxLoading) {
      setRingProgress(100);
      return;
    }
    setRingProgress(16);
    const interval = window.setInterval(() => {
      setRingProgress((prev) => {
        if (prev >= 92) return 92;
        const step = prev < 50 ? 11 : prev < 75 ? 6 : 2;
        return Math.min(92, prev + step);
      });
    }, 180);
    return () => window.clearInterval(interval);
  }, [activeSrc, retrySeed, isMainLoading, isLightboxLoading]);

  if (urls.length === 0) {
    return (
      <div
        className="rounded-xl border border-dashed p-5 text-center"
        style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
      >
        <ImageIcon className="h-7 w-7 mx-auto mb-1.5 opacity-40" style={{ color: 'var(--text-muted)' }} />
        <p className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
          Belum ada lampiran screenshot persetujuan pimpinan pada laporan ini.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-2.5">
      {/* Main HD Preview Box */}
      <div
        className="relative rounded-xl border overflow-hidden"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
        }}
      >
        <div className="relative flex items-center justify-center min-h-[280px] max-h-[540px] bg-black/5 dark:bg-black/30">
          {isMainLoading && (
            <div className="absolute inset-0 z-10 flex items-center justify-center">
              <PhotoProgressRing progress={ringProgress} label={`Memuat foto ${daiName}...`} />
            </div>
          )}

          {failedMap[activeRaw] ? (
            <div className="flex flex-col items-center justify-center gap-2 py-8 px-4 text-center">
              <ImageIcon className="h-7 w-7 opacity-50" style={{ color: 'var(--text-muted)' }} />
              <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                Pratinjau foto tidak dapat dimuat langsung.
              </p>
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => {
                    setFailedMap((prev) => ({ ...prev, [activeRaw]: false }));
                    setFallbackMap((prev) => ({ ...prev, [activeRaw]: false }));
                    setLoadedSrc('');
                    setRetrySeed((s) => s + 1);
                  }}
                  className="btn-secondary text-xs py-1.5 px-3"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  Muat Ulang
                </button>
                <a
                  href={activeRaw}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-primary text-xs py-1.5 px-3"
                >
                  <ExternalLink className="h-3.5 w-3.5" />
                  Buka Asli
                </a>
              </div>
            </div>
          ) : (
            <img
              key={`${activeRaw}-${fallbackMap[activeRaw] ? 'fb' : 'hd'}-${retrySeed}`}
              src={activeSrc}
              alt={`Screenshot Persetujuan ${safeIdx + 1} - ${daiName}`}
              className={`max-h-[520px] w-auto max-w-full object-contain cursor-zoom-in select-none transition-opacity duration-200 ${
                isMainLoading ? 'opacity-0' : 'opacity-100'
              }`}
              onClick={() => setLightboxOpen(true)}
              onLoad={() => {
                setLoadedSrc(activeSrc);
                setRingProgress(100);
              }}
              onError={() => {
                if (!fallbackMap[activeRaw]) {
                  setFallbackMap((prev) => ({ ...prev, [activeRaw]: true }));
                } else {
                  setFailedMap((prev) => ({ ...prev, [activeRaw]: true }));
                }
              }}
            />
          )}

          {/* Slide Arrows when > 1 photo */}
          {urls.length > 1 && (
            <>
              <button
                type="button"
                onClick={() => setActiveIdx((i) => (i > 0 ? i - 1 : urls.length - 1))}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer shadow-lg"
                title="Foto sebelumnya"
                aria-label="Foto sebelumnya"
              >
                <ChevronLeft className="h-5 w-5" />
              </button>
              <button
                type="button"
                onClick={() => setActiveIdx((i) => (i < urls.length - 1 ? i + 1 : 0))}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 z-20 h-9 w-9 rounded-full bg-black/65 text-white flex items-center justify-center hover:bg-black/80 transition-colors cursor-pointer shadow-lg"
                title="Foto berikutnya"
                aria-label="Foto berikutnya"
              >
                <ChevronRight className="h-5 w-5" />
              </button>
            </>
          )}

          {/* Top overlay controls */}
          <div className="absolute top-2.5 left-2.5 right-2.5 z-20 flex items-center justify-between gap-2 pointer-events-none">
            <span className="pointer-events-auto rounded-full bg-black/70 text-white px-2.5 py-1 text-[11px] font-bold tabular-nums">
              Foto {safeIdx + 1} / {urls.length}
            </span>
            <div className="pointer-events-auto flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex items-center gap-1 rounded-lg bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-semibold cursor-pointer transition-colors"
              >
                <Maximize2 className="h-3.5 w-3.5" />
                Perbesar HD
              </button>
              <a
                href={activeRaw}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1 rounded-lg bg-black/70 hover:bg-black/85 text-white px-2.5 py-1 text-[11px] font-semibold transition-colors"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                Buka Asli
              </a>
            </div>
          </div>
        </div>
      </div>

      {/* Horizontal Scrollable Thumbnail Strip when > 1 photo */}
      {urls.length > 1 && (
        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {urls.map((u, idx) => {
            const isSel = idx === safeIdx;
            return (
              <button
                key={`${u}-${idx}`}
                type="button"
                onClick={() => setActiveIdx(idx)}
                className={`relative shrink-0 h-16 w-20 rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                  isSel ? 'scale-[1.02] shadow-sm' : 'opacity-70 hover:opacity-100'
                }`}
                style={{
                  borderColor: isSel ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <img
                  key={`${u}-${fallbackMap[u] ? 'fb' : 'hd'}`}
                  src={getImgSrc(u)}
                  alt={`Thumbnail ${idx + 1}`}
                  className="h-full w-full object-cover"
                  onError={() => {
                    if (!fallbackMap[u]) {
                      setFallbackMap((prev) => ({ ...prev, [u]: true }));
                    }
                  }}
                />
                <span className="absolute bottom-0.5 right-0.5 rounded bg-black/75 text-white px-1 text-[9px] font-bold">
                  {idx + 1}
                </span>
              </button>
            );
          })}
        </div>
      )}

      {/* Fullscreen Lightbox */}
      <AppModal
        open={lightboxOpen}
        onClose={() => setLightboxOpen(false)}
        title={`Pratinjau HD — Foto ${safeIdx + 1} dari ${urls.length}`}
        subtitle={daiName}
        maxWidthClass="max-w-5xl"
        headerExtra={
          <a
            href={activeRaw}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-secondary text-xs py-1.5 px-2.5"
          >
            <ExternalLink className="h-3.5 w-3.5" />
            Buka Tab Baru
          </a>
        }
      >
        <div className="relative flex flex-col items-center gap-3">
          <div className="relative w-full flex items-center justify-center bg-black/5 dark:bg-black/40 rounded-xl p-2 min-h-[320px]">
            {isLightboxLoading && (
              <div className="absolute inset-0 z-10 flex items-center justify-center">
                <PhotoProgressRing progress={ringProgress} label="Memuat tampilan HD..." />
              </div>
            )}
            <img
              key={`lb-${activeRaw}-${fallbackMap[activeRaw] ? 'fb' : 'hd'}-${retrySeed}`}
              src={activeSrc}
              alt={`Foto penuh ${safeIdx + 1}`}
              onLoad={() => setLightboxLoadedSrc(activeSrc)}
              className={`max-h-[70vh] w-auto max-w-full object-contain rounded-lg transition-opacity duration-200 ${
                isLightboxLoading ? 'opacity-0' : 'opacity-100'
              }`}
            />
            {urls.length > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveIdx((i) => (i > 0 ? i - 1 : urls.length - 1))}
                  className="absolute left-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90 cursor-pointer"
                  aria-label="Foto sebelumnya"
                >
                  <ChevronLeft className="h-5 w-5" />
                </button>
                <button
                  type="button"
                  onClick={() => setActiveIdx((i) => (i < urls.length - 1 ? i + 1 : 0))}
                  className="absolute right-3 top-1/2 -translate-y-1/2 z-20 h-10 w-10 rounded-full bg-black/70 text-white flex items-center justify-center hover:bg-black/90 cursor-pointer"
                  aria-label="Foto berikutnya"
                >
                  <ChevronRight className="h-5 w-5" />
                </button>
              </>
            )}
          </div>
          {urls.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto max-w-full py-1">
              {urls.map((u, idx) => (
                <button
                  key={`lb-thumb-${u}-${idx}`}
                  type="button"
                  onClick={() => setActiveIdx(idx)}
                  className="h-14 w-18 shrink-0 rounded-lg overflow-hidden border-2 cursor-pointer"
                  style={{
                    borderColor: idx === safeIdx ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <img
                    src={getImgSrc(u)}
                    alt={`Lampiran ${idx + 1}`}
                    className="h-full w-full object-cover"
                  />
                </button>
              ))}
            </div>
          )}
        </div>
      </AppModal>
    </div>
  );
};

/* ============================================================================
   VERIFICATION DETAIL PANEL (USED BY BOTH SPLIT MODE AND MODAL MODE)
   ============================================================================ */

type SubDetailModalState =
  | { kind: 'karya'; title: string; items: KaryaRowItem[] }
  | { kind: 'sharing'; title: string; items: SharingRowItem[] }
  | { kind: 'sila'; title: string; items: SilaRowItem[] }
  | null;

interface VerifikasiDetailPanelProps {
  row: DaiVerifikasiRow;
  rowIndex: number;
  totalRows: number;
  selectedBulan: string;
  allUsers: UserAccount[];
  currentUser: UserAccount;
  role: AuthRole;
  verifikatorCode?: string;
  onPrev: () => void;
  onNext: () => void;
  hasPrev: boolean;
  hasNext: boolean;
  onSaved: (record: KinerjaVerifikasiRecord, goNext: boolean) => void;
  onToast: (msg: string) => void;
}

const VerifikasiDetailPanel: React.FC<VerifikasiDetailPanelProps> = ({
  row,
  rowIndex,
  totalRows,
  selectedBulan,
  allUsers,
  currentUser,
  role,
  verifikatorCode,
  onPrev,
  onNext,
  hasPrev,
  hasNext,
  onSaved,
  onToast,
}) => {
  // Keputusan default: TERIMA LAPORAN (kecuali jika status laporan saat ini sudah Ditolak)
  const [decision, setDecision] = useState<'Diterima' | 'Ditolak'>('Diterima');
  const [catatan, setCatatan] = useState<string>('');
  const [saving, setSaving] = useState<boolean>(false);
  const [subModal, setSubModal] = useState<SubDetailModalState>(null);

  useEffect(() => {
    if (row.latestVerif && (row.status === 'Diterima' || row.status === 'Ditolak')) {
      setDecision(row.status);
      setCatatan(row.latestVerif.catatan || '');
    } else {
      setDecision('Diterima');
      setCatatan('');
    }
  }, [row.daiId, row.report?.id_laporan, row.status, row.latestVerif]);

  const userLookup = useMemo(() => {
    const byId = new Map<string, UserAccount>();
    const byName = new Map<string, UserAccount>();
    allUsers.forEach((u) => {
      byId.set(u.id.toUpperCase(), u);
      const canon = getCanonicalDaiName(u).toLowerCase();
      if (canon) byName.set(canon, u);
      if (u.namaLengkap) byName.set(u.namaLengkap.toLowerCase(), u);
    });
    return { byId, byName };
  }, [allUsers]);

  const lookupSharingDaiPenempatan = (item: SharingRowItem): string => {
    const rawVal = String(item.daiVal || '').trim();
    const idPart = rawVal.split(' - ')[0]?.trim().toUpperCase();
    const matched =
      (idPart && userLookup.byId.get(idPart)) ||
      userLookup.byName.get(String(item.daiDisplay || '').trim().toLowerCase()) ||
      null;
    if (!matched) return '-';
    return formatPenempatanLabel(matched);
  };

  const handleAppendTemplate = (tpl: string) => {
    setCatatan((prev) => {
      const trimmed = prev.trim();
      if (!trimmed) return tpl;
      if (trimmed.toLowerCase().includes(tpl.toLowerCase())) return prev;
      const sep = trimmed.endsWith('.') || trimmed.endsWith(',') ? ' ' : '. ';
      return `${trimmed}${sep}${tpl}`;
    });
  };

  const handleSave = async (goNext: boolean) => {
    if (!row.report) {
      onToast('Laporan belum masuk sehingga belum dapat diverifikasi.');
      return;
    }
    if (decision === 'Ditolak' && !catatan.trim()) {
      onToast('Mohon tuliskan atau pilih catatan alasan penolakan/revisi terlebih dahulu.');
      return;
    }
    setSaving(true);
    try {
      const idVerifikator = verifikatorCode?.trim() || currentUser.id;
      const namaVerifikator = getCanonicalDaiName(currentUser);
      const res = await apiService.saveKinerjaVerifikasi({
        id_verifikator: idVerifikator,
        nama_verifikator: namaVerifikator,
        actor_role: role,
        bulan_laporan: row.report.bulan_laporan || selectedBulan,
        id_dai: row.daiId,
        nama_dai: row.nama,
        id_laporan: row.report.id_laporan || row.report.kode_laporan,
        status: decision,
        catatan: catatan.trim(),
      });
      if (!res.ok || !res.record) {
        onToast(`Gagal menyimpan verifikasi: ${res.error || 'Terjadi kendala saat menyimpan.'}`);
        return;
      }
      onToast(
        decision === 'Diterima'
          ? `Laporan ${row.nama} berhasil DITERIMA.`
          : `Laporan ${row.nama} ditandai DITOLAK / REVISI.`
      );
      onSaved(res.record, goNext);
    } catch (err) {
      onToast(
        err instanceof Error
          ? `Gagal menyimpan verifikasi: ${err.message}`
          : 'Gagal menyimpan verifikasi.'
      );
    } finally {
      setSaving(false);
    }
  };

  const report = row.report;
  const tahunDiutus =
    row.user.profil?.tahunDiutus ||
    row.user.profil?.tahunTugasMulai ||
    row.user.tahunAngkatan ||
    (row.user.skPenempatan?.match(/\b(19|20)\d{2}\b/)?.[0] ?? '-');
  const skPenempatan = row.user.skPenempatan || row.user.nomorSK || '-';
  const pimpinanWaLink = buildWaLink(report?.wa_pimpinan);
  const murabbiWaLink = buildWaLink(report?.wa_murabbi);
  const daiWaLink = buildWaLink(row.user.whatsapp);

  const photos = useMemo(
    () => (report ? splitPhotoUrls(report.upload_persetujuan) : []),
    [report]
  );

  const isFemaleReport = row.user.gender === 'P';
  const reportMurabbiLabel = isFemaleReport ? 'Murabbiyah' : 'Murabbi';

  // Parsed sub-modal lists
  const karyaCards = useMemo(() => {
    if (!report) return [];
    return [
      {
        label: "Pengajar Al-Qur'an",
        count: toNum(report.a1_jml),
        items: parseKaryaRincian(report.a1_rincian),
      },
      {
        label: `${reportMurabbiLabel} / Pra ${reportMurabbiLabel}`,
        count: toNum(report.a2_jml),
        items: parseKaryaRincian(report.a2_rincian),
      },
      {
        label: 'Pengurus / Pra Pengurus',
        count: toNum(report.a3_jml),
        items: parseKaryaRincian(report.a3_rincian),
      },
      {
        label: 'Camaba STIBA',
        count: toNum(report.a4_jml),
        items: parseKaryaRincian(report.a4_rincian),
      },
      {
        label: 'Camaba Sekolah Dai',
        count: toNum(report.a5_jml),
        items: parseKaryaRincian(report.a5_rincian),
      },
    ];
  }, [report]);

  const sharingItems = useMemo(
    () => (report ? parseSharingRincian(report.sharing_dai_rincian) : []),
    [report]
  );
  const silaInternalItems = useMemo(
    () => (report ? parseSilaRincian(report.silaturahmi_internal_rincian) : []),
    [report]
  );
  const silaEksternalItems = useMemo(
    () => (report ? parseSilaRincian(report.silaturahmi_eksternal_rincian) : []),
    [report]
  );

  const totalHqHalaqah = report
    ? toNum(report.c2_total_halaqah) ||
      toNum(report.c2_dirosa_halaqah) + toNum(report.c2_tahsin_halaqah)
    : 0;
  const totalHqPeserta = report
    ? toNum(report.c2_total_peserta) ||
      toNum(report.c2_dirosa_peserta) + toNum(report.c2_tahsin_peserta)
    : 0;
  const totalHqAktif = report
    ? toNum(report.c2_total_aktif) ||
      toNum(report.c2_dirosa_aktif) + toNum(report.c2_tahsin_aktif)
    : 0;

  const templates =
    decision === 'Diterima' ? VERIFIKASI_TEMPLATES_DITERIMA : VERIFIKASI_TEMPLATES_DITOLAK;

  return (
    <div className="space-y-4">
      {/* Top Action Bar with Prev / Next */}
      <div
        className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border px-3.5 py-2.5"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
        }}
      >
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h3 className="text-sm sm:text-base font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
              {row.nama}
            </h3>
            {renderVerifikasiStatusBadge(row.status)}
          </div>
          <div className="mt-0.5 flex flex-wrap items-center gap-x-2.5 gap-y-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
            <span className="font-mono-code font-semibold">{row.daiId}</span>
            <span>·</span>
            <span>{row.penempatanLabel}</span>
            {report && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  Masuk: <strong style={{ color: 'var(--text-secondary)' }}>{formatIndoDateTimeShort(report.timestamp)}</strong>
                </span>
              </>
            )}
            {row.latestVerif?.timestamp && (
              <>
                <span>·</span>
                <span className="tabular-nums">
                  Diverifikasi:{' '}
                  <strong style={{ color: 'var(--text-secondary)' }}>
                    {formatIndoDateTimeShort(row.latestVerif.timestamp)}
                  </strong>
                  {row.latestVerif.nama_verifikator ? ` (${row.latestVerif.nama_verifikator})` : ''}
                </span>
              </>
            )}
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            disabled={!hasPrev}
            onClick={onPrev}
            className="btn-secondary text-xs py-1.5 px-2.5 disabled:opacity-40"
            title="Laporan sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            Sebelumnya
          </button>
          <span
            className="px-2 text-[11px] font-bold tabular-nums"
            style={{ color: 'var(--text-muted)' }}
          >
            {rowIndex + 1} / {totalRows}
          </span>
          <button
            type="button"
            disabled={!hasNext}
            onClick={onNext}
            className="btn-secondary text-xs py-1.5 px-2.5 disabled:opacity-40"
            title="Laporan berikutnya"
          >
            Selanjutnya
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Ringkasan Perizinan & Cuti Dai pada Bulan Terpilih */}
      {row.leaveSummary && (
        <div
          className="rounded-xl border px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs"
          style={{
            borderColor:
              row.leaveSummary.totalHariDisetujui > 0
                ? 'rgba(245,158,11,0.45)'
                : row.leaveSummary.totalHariMenunggu > 0
                  ? 'rgba(14,165,233,0.4)'
                  : 'var(--border-subtle)',
            backgroundColor:
              row.leaveSummary.totalHariDisetujui > 0
                ? 'rgba(245,158,11,0.08)'
                : 'var(--bg-surface-muted)',
          }}
        >
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-1.5 font-extrabold" style={{ color: 'var(--text-primary)' }}>
              <CalendarOff className="h-3.5 w-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
              <span>
                Perizinan &amp; Cuti ({selectedBulan}):{' '}
                {row.leaveSummary.totalHariDisetujui > 0 ? (
                  <span className="text-amber-700 dark:text-amber-300 tabular-nums">
                    {row.leaveSummary.totalHariDisetujui} hari disetujui
                  </span>
                ) : (
                  <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                    Tidak ada izin disetujui
                  </span>
                )}
                {row.leaveSummary.totalHariMenunggu > 0 && (
                  <span className="ml-1.5 text-sky-700 dark:text-sky-300 tabular-nums">
                    (+{row.leaveSummary.totalHariMenunggu} hr menunggu)
                  </span>
                )}
              </span>
            </div>
            {row.leaveSummary.approvedLeaves.length > 0 && (
              <div className="space-y-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                {row.leaveSummary.approvedLeaves.map(({ leave, daysInMonth }) => (
                  <div key={leave.id}>
                    • <strong>{leave.jenisPengajuan}</strong> ({formatDateId(leave.tanggalMulai)} – {formatDateId(leave.tanggalSelesai)} · {daysInMonth} hr di bulan ini)
                    {leave.alasan ? ` — ${leave.alasan}` : ''}
                  </div>
                ))}
              </div>
            )}
            {row.leaveSummary.pendingLeaves.length > 0 && (
              <div className="space-y-0.5 text-[11px] text-sky-700 dark:text-sky-300">
                {row.leaveSummary.pendingLeaves.map(({ leave, daysInMonth }) => (
                  <div key={leave.id}>
                    • [Menunggu] <strong>{leave.jenisPengajuan}</strong> ({formatDateId(leave.tanggalMulai)} – {formatDateId(leave.tanggalSelesai)} · {daysInMonth} hr)
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="text-[11px] sm:text-right tabular-nums shrink-0">
            <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
              {row.leaveSummary.semesterBalance.semester.shortLabel}
            </div>
            <div style={{ color: 'var(--text-secondary)' }}>
              Cuti <strong>{row.leaveSummary.semesterBalance.cutiTerpakai}/{row.leaveSummary.semesterBalance.quotaCuti} hr</strong> · Sisa{' '}
              <strong>{row.leaveSummary.semesterBalance.sisaCuti} hr</strong>
              {row.leaveSummary.semesterBalance.hariIzin > 0 && (
                <>
                  {' '}· Izin <strong className="text-rose-600 dark:text-rose-400">{row.leaveSummary.semesterBalance.hariIzin} hr</strong>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Empty Report State (Belum Masuk) */}
      {!report ? (
        <div
          className="rounded-2xl border p-6 text-center space-y-3"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
        >
          <div
            className="mx-auto h-12 w-12 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}
          >
            <AlertCircle className="h-6 w-6" />
          </div>
          <div>
            <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Laporan Kinerja Bulan {selectedBulan} Belum Masuk
            </h4>
            <p className="text-xs mt-1 max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
              {row.nama} ({row.daiId}) di {row.penempatanLabel} belum mengirimkan laporan kinerja untuk periode ini.
            </p>
          </div>
          {daiWaLink && (
            <a
              href={daiWaLink}
              target="_blank"
              rel="noopener noreferrer"
              className="btn-primary inline-flex text-xs"
            >
              <MessageCircle className="h-3.5 w-3.5" />
              Hubungi via WhatsApp
            </a>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {/* Notice jika laporan ini adalah kirim ulang/revisi baru */}
          {row.status === 'Menunggu Verifikasi' && row.previousVerif && (
            <div
              className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
              style={{
                borderColor: 'rgba(245,158,11,0.45)',
                backgroundColor: 'rgba(245,158,11,0.1)',
                color: 'var(--text-primary)',
              }}
            >
              <RefreshCw className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <div>
                <span className="font-bold text-amber-700 dark:text-amber-400">
                  Laporan Kirim Ulang / Revisi ({report.id_laporan})
                </span>
                <p className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                  Verifikasi sebelumnya ({row.previousVerif.status} oleh {row.previousVerif.nama_verifikator} pada{' '}
                  {formatIndoDateTimeShort(row.previousVerif.timestamp)}):{' '}
                  <span className="font-semibold">
                    {row.previousVerif.catatan || 'Tanpa catatan'}
                  </span>
                </p>
              </div>
            </div>
          )}

          {/* 2-Column Adaptive Grid on Wide Desktop: Left = 9 Report Sections, Right = HD Screenshot + Verifikasi Panel */}
          <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-start">
            {/* LEFT: 9 SECTIONS OF REPORT DATA */}
            <div className="xl:col-span-7 space-y-3.5">
              {/* 1. INFORMASI DAI */}
              <section
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                  <UserCheck className="h-4 w-4" />
                  1. Informasi Dai
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <div className="rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Nama Lengkap
                    </div>
                    <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {row.nama}
                    </div>
                  </div>
                  <div className="rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Tahun Diutus
                    </div>
                    <div className="font-bold mt-0.5 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {tahunDiutus || '-'}
                    </div>
                  </div>
                  <div className="rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                      SK Penempatan &amp; Lokasi
                    </div>
                    <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {skPenempatan}
                    </div>
                    <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      {row.penempatanLabel}
                    </div>
                  </div>
                  <div className="rounded-lg px-3 py-2" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                      Amanah Struktural
                    </div>
                    <div className="font-bold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                      {report.amanah || '-'}
                    </div>
                  </div>
                </div>
              </section>

              {/* 2. KARYA UNGGULAN (5 POIN KLIK -> MODAL RINCIAN NAMA & WA) */}
              <section
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    <Award className="h-4 w-4" />
                    2. Karya Unggulan
                  </div>
                  <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                    Klik kartu untuk rincian nama &amp; kontak
                  </span>
                </div>
                <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
                  {karyaCards.map((k) => {
                    const clickable = k.items.length > 0 || k.count > 0;
                    return (
                      <button
                        key={k.label}
                        type="button"
                        onClick={() =>
                          setSubModal({
                            kind: 'karya',
                            title: `Rincian Karya Unggulan — ${k.label}`,
                            items: k.items,
                          })
                        }
                        className={`rounded-xl border p-2.5 text-left transition-all cursor-pointer ${
                          clickable ? 'hover:shadow-sm hover:-translate-y-0.5' : 'opacity-75'
                        }`}
                        style={{
                          borderColor:
                            k.count > 0 ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          backgroundColor:
                            k.count > 0 ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                        }}
                      >
                        <div className="flex items-center justify-between gap-1">
                          <span
                            className="text-xl font-extrabold tabular-nums"
                            style={{
                              color: k.count > 0 ? 'var(--accent-primary)' : 'var(--text-primary)',
                            }}
                          >
                            {k.count}
                          </span>
                          <Eye
                            className="h-3.5 w-3.5 shrink-0"
                            style={{ color: 'var(--text-muted)' }}
                          />
                        </div>
                        <div
                          className="text-[11px] font-semibold leading-tight mt-1"
                          style={{ color: 'var(--text-secondary)' }}
                        >
                          {k.label}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </section>

              {/* 3. AKTIVITAS BERKANTOR */}
              <section
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                  <Building2 className="h-4 w-4" />
                  3. Aktivitas Berkantor
                </div>
                <div className="grid grid-cols-2 gap-2.5">
                  <div className="rounded-xl border p-3" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Jumlah Jam Berkantor
                    </div>
                    <div className="text-xl font-extrabold mt-0.5 tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {toNum(report.waktu_berkantor_jam)}{' '}
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                        Jam
                      </span>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setSubModal({
                        kind: 'sharing',
                        title: 'Rincian Sharing Inspirasi',
                        items: sharingItems,
                      })
                    }
                    className="rounded-xl border p-3 text-left transition-all cursor-pointer hover:shadow-sm hover:-translate-y-0.5"
                    style={{
                      borderColor:
                        toNum(report.sharing_dai_jml) > 0
                          ? 'var(--accent-primary)'
                          : 'var(--border-subtle)',
                      backgroundColor:
                        toNum(report.sharing_dai_jml) > 0
                          ? 'var(--accent-soft)'
                          : 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                        Jumlah Sharing Inspirasi
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[10px] font-bold"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        <Eye className="h-3 w-3" />
                        Lihat Rincian
                      </span>
                    </div>
                    <div className="text-xl font-extrabold mt-0.5 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                      {toNum(report.sharing_dai_jml)}{' '}
                      <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                        Kali
                      </span>
                    </div>
                  </button>
                </div>
              </section>

              {/* 4. DAKWAH KHUSUS */}
              <section
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                  <BookOpen className="h-4 w-4" />
                  4. Dakwah Khusus
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  {/* Tarbiyah */}
                  <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Halaqah Tarbiyah
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Halaqah</div>
                        <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {toNum(report.c1_halaqah)}
                        </div>
                      </div>
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Peserta</div>
                        <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {toNum(report.c1_peserta)}
                        </div>
                      </div>
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Aktif</div>
                        <div className="text-base font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {toNum(report.c1_aktif)}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* Halaqah Qur'an */}
                  <div className="rounded-xl border p-3 space-y-2" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        Halaqah Qur&apos;an
                      </span>
                      <span className="text-[10px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        Dirosa {toNum(report.c2_dirosa_halaqah)} · Tahsin {toNum(report.c2_tahsin_halaqah)}
                      </span>
                    </div>
                    <div className="grid grid-cols-3 gap-2 text-center">
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Halaqah</div>
                        <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {totalHqHalaqah}
                        </div>
                      </div>
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Peserta</div>
                        <div className="text-base font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                          {totalHqPeserta}
                        </div>
                      </div>
                      <div className="rounded-lg p-2" style={{ backgroundColor: 'var(--bg-surface)' }}>
                        <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Aktif</div>
                        <div className="text-base font-extrabold tabular-nums text-emerald-600 dark:text-emerald-400">
                          {totalHqAktif}
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              </section>

              {/* 5. DAKWAH UMUM & 6. SILATURAHMI */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 5. DAKWAH UMUM */}
                <section
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    <Mic className="h-4 w-4" />
                    5. Dakwah Umum
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Khotbah Jumat</div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                        {toNum(report.khotbah_jumat)}{' '}
                        <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>kali</span>
                      </div>
                    </div>
                    <div className="rounded-xl p-2.5" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>Taklim / Tablig</div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                        {toNum(report.taklim_tablig)}{' '}
                        <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>kali</span>
                      </div>
                    </div>
                  </div>
                </section>

                {/* 6. SILATURAHMI */}
                <section
                  className="rounded-xl border p-3.5 space-y-2.5"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center justify-between gap-1">
                    <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                      <HeartHandshake className="h-4 w-4" />
                      6. Silaturahmi
                    </div>
                    <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Klik untuk rincian</span>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <button
                      type="button"
                      onClick={() =>
                        setSubModal({
                          kind: 'sila',
                          title: 'Rincian Silaturahmi Internal',
                          items: silaInternalItems,
                        })
                      }
                      className="rounded-xl border p-2.5 text-left transition-all cursor-pointer hover:shadow-sm"
                      style={{
                        borderColor:
                          toNum(report.silaturahmi_internal_jml) > 0
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                        backgroundColor:
                          toNum(report.silaturahmi_internal_jml) > 0
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface-muted)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>Internal</span>
                        <Eye className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                      </div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                        {toNum(report.silaturahmi_internal_jml)}
                      </div>
                    </button>
                    <button
                      type="button"
                      onClick={() =>
                        setSubModal({
                          kind: 'sila',
                          title: 'Rincian Silaturahmi Eksternal',
                          items: silaEksternalItems,
                        })
                      }
                      className="rounded-xl border p-2.5 text-left transition-all cursor-pointer hover:shadow-sm"
                      style={{
                        borderColor:
                          toNum(report.silaturahmi_eksternal_jml) > 0
                            ? 'var(--accent-primary)'
                            : 'var(--border-subtle)',
                        backgroundColor:
                          toNum(report.silaturahmi_eksternal_jml) > 0
                            ? 'var(--accent-soft)'
                            : 'var(--bg-surface-muted)',
                      }}
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>Eksternal</span>
                        <Eye className="h-3 w-3" style={{ color: 'var(--accent-primary)' }} />
                      </div>
                      <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                        {toNum(report.silaturahmi_eksternal_jml)}
                      </div>
                    </button>
                  </div>
                </section>
              </div>

              {/* 7. KEGIATAN LAINNYA */}
              <section
                className="rounded-xl border p-3.5 space-y-1.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                  <FileText className="h-4 w-4" />
                  7. Kegiatan Lainnya
                </div>
                <p
                  className="text-xs leading-relaxed whitespace-pre-wrap rounded-lg px-3 py-2"
                  style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-primary)' }}
                >
                  {report.kegiatan_lainnya && report.kegiatan_lainnya.trim() !== '-'
                    ? report.kegiatan_lainnya
                    : 'Tidak ada catatan kegiatan lainnya.'}
                </p>
              </section>

              {/* 8. PIMPINAN TEMPAT TUGAS & 9. KEHADIRAN TARBIYAH */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                {/* 8. PIMPINAN TEMPAT TUGAS */}
                <section
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    <Briefcase className="h-4 w-4" />
                    8. Pimpinan Tempat Tugas
                  </div>
                  <div className="space-y-1.5 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-semibold block" style={{ color: 'var(--text-muted)' }}>
                        Nama Pimpinan
                      </span>
                      <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {report.nama_pimpinan || '-'}
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold block" style={{ color: 'var(--text-muted)' }}>
                        Jabatan
                      </span>
                      <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                        {report.jabatan_pimpinan || '-'}
                      </span>
                    </div>
                    <div className="pt-1">
                      {pimpinanWaLink ? (
                        <a
                          href={pimpinanWaLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-opacity hover:opacity-90"
                          style={{ backgroundColor: 'rgba(16,185,129,0.14)', color: '#059669' }}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          {report.wa_pimpinan}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          No. WA: {report.wa_pimpinan || '-'}
                        </span>
                      )}
                    </div>
                  </div>
                </section>

                {/* 9. KEHADIRAN TARBIYAH */}
                <section
                  className="rounded-xl border p-3.5 space-y-2"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
                >
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    <Users className="h-4 w-4" />
                    9. Kehadiran Tarbiyah
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div>
                      <span className="text-[10px] uppercase font-semibold block" style={{ color: 'var(--text-muted)' }}>
                        Ketidakhadiran
                      </span>
                      <span
                        className={`font-extrabold tabular-nums ${
                          toNum(report.ketidakhadiran_tarbiyah) > 0
                            ? 'text-amber-600 dark:text-amber-400'
                            : 'text-emerald-600 dark:text-emerald-400'
                        }`}
                      >
                        {toNum(report.ketidakhadiran_tarbiyah)} kali
                      </span>
                    </div>
                    <div>
                      <span className="text-[10px] uppercase font-semibold block" style={{ color: 'var(--text-muted)' }}>
                        Marhalah
                      </span>
                      <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {report.marhalah || '-'}
                      </span>
                    </div>
                    <div className="col-span-2">
                      <span className="text-[10px] uppercase font-semibold block" style={{ color: 'var(--text-muted)' }}>
                        Nama {reportMurabbiLabel}
                      </span>
                      <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {report.nama_murabbi || '-'}
                      </span>
                    </div>
                    <div className="col-span-2 pt-0.5">
                      {murabbiWaLink ? (
                        <a
                          href={murabbiWaLink}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-bold transition-opacity hover:opacity-90"
                          style={{ backgroundColor: 'rgba(16,185,129,0.14)', color: '#059669' }}
                        >
                          <MessageCircle className="h-3.5 w-3.5" />
                          {report.wa_murabbi}
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      ) : (
                        <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                          No. WA {reportMurabbiLabel}: {report.wa_murabbi || '-'}
                        </span>
                      )}
                    </div>
                  </div>
                </section>
              </div>

              {/* 10. EVALUASI PRIBADI, TANTANGAN DAKWAH & KISAH INSPIRATIF */}
              <section
                className="rounded-xl border p-3.5 space-y-3"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                  <Sparkles className="h-4 w-4" />
                  10. Evaluasi Pribadi, Tantangan &amp; Kisah Inspiratif
                </div>

                {/* Evaluasi & Perbaikan Pribadi */}
                <div
                  className="rounded-lg p-3 space-y-1 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                    Hal yang Perlu Dievaluasi &amp; Diperbaiki secara Pribadi
                  </div>
                  <p className="leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
                    {report.evaluasi_pribadi && report.evaluasi_pribadi.trim()
                      ? report.evaluasi_pribadi
                      : 'Belum diisi pada laporan ini.'}
                  </p>
                </div>

                {/* Tantangan Dakwah */}
                <div
                  className="rounded-lg p-3 space-y-1.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      Tantangan Dakwah
                    </span>
                    {report.tantangan_kategori && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                        style={{
                          backgroundColor: 'rgba(217,119,6,0.14)',
                          color: '#b45309',
                        }}
                      >
                        {report.tantangan_kategori}
                      </span>
                    )}
                  </div>
                  {report.tantangan_judul && (
                    <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {report.tantangan_judul}
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
                    {report.tantangan_uraian && report.tantangan_uraian.trim()
                      ? report.tantangan_uraian
                      : 'Belum diisi pada laporan ini.'}
                  </p>
                </div>

                {/* Cerita Unik / Kisah Inspiratif */}
                <div
                  className="rounded-lg p-3 space-y-1.5 text-xs"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                      Cerita Unik / Kisah Inspiratif
                    </span>
                    {report.kisah_kategori && (
                      <span
                        className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {report.kisah_kategori}
                      </span>
                    )}
                  </div>
                  {report.kisah_judul && (
                    <div className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                      {report.kisah_judul}
                    </div>
                  )}
                  <p className="leading-relaxed whitespace-pre-wrap" style={{ color: 'var(--text-secondary)' }}>
                    {report.kisah_uraian && report.kisah_uraian.trim()
                      ? report.kisah_uraian
                      : 'Belum diisi pada laporan ini.'}
                  </p>
                </div>
              </section>
            </div>

            {/* RIGHT: HD SCREENSHOT VIEWER + VERIFICATION DECISION PANEL */}
            <div className="xl:col-span-5 space-y-4">
              {/* Screenshot Persetujuan Pimpinan */}
              <section
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--accent-primary)' }}>
                    <ImageIcon className="h-4 w-4" />
                    Screenshot Persetujuan Pimpinan
                  </div>
                  <span className="text-[11px] font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {photos.length} foto
                  </span>
                </div>
                <ScreenshotGalleryViewer
                  key={`${row.daiId}-${photos.join('|')}`}
                  urls={photos}
                  daiName={row.nama}
                />
              </section>

              {/* PANEL KEPUTUSAN VERIFIKASI (TERIMA LAPORAN / TOLAK REVISI + 8 TEMPLATE CHIPS + CATATAN) */}
              <section
                className="rounded-xl border p-4 space-y-3.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface)' }}
              >
                <div className="flex items-center gap-2 text-xs font-extrabold uppercase tracking-wide" style={{ color: 'var(--text-primary)' }}>
                  <ShieldCheck className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  Keputusan Verifikasi
                </div>

                {/* 2 Radio Cards matching reference design */}
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => setDecision('Diterima')}
                    className="flex items-center gap-2.5 rounded-xl border-2 px-3 py-3 text-left transition-all cursor-pointer"
                    style={{
                      borderColor: decision === 'Diterima' ? '#10b981' : 'var(--border-subtle)',
                      backgroundColor:
                        decision === 'Diterima' ? 'rgba(16,185,129,0.08)' : 'var(--bg-surface)',
                    }}
                  >
                    <span
                      className="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
                      style={{
                        borderColor: decision === 'Diterima' ? '#10b981' : 'var(--text-muted)',
                      }}
                    >
                      {decision === 'Diterima' && (
                        <span className="h-2 w-2 rounded-full bg-emerald-500" />
                      )}
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold tracking-tight text-emerald-700 dark:text-emerald-400">
                      TERIMA LAPORAN
                    </span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setDecision('Ditolak')}
                    className="flex items-center gap-2.5 rounded-xl border-2 px-3 py-3 text-left transition-all cursor-pointer"
                    style={{
                      borderColor: decision === 'Ditolak' ? '#ef4444' : 'var(--border-subtle)',
                      backgroundColor:
                        decision === 'Ditolak' ? 'rgba(239,68,68,0.08)' : 'var(--bg-surface)',
                    }}
                  >
                    <span
                      className="h-4 w-4 rounded-full border-2 flex items-center justify-center shrink-0"
                      style={{
                        borderColor: decision === 'Ditolak' ? '#ef4444' : 'var(--text-muted)',
                      }}
                    >
                      {decision === 'Ditolak' && (
                        <span className="h-2 w-2 rounded-full bg-red-500" />
                      )}
                    </span>
                    <span className="text-xs sm:text-sm font-extrabold tracking-tight text-red-600 dark:text-red-400">
                      TOLAK / REVISI
                    </span>
                  </button>
                </div>

                {/* 8 Template Chips */}
                <div className="flex flex-wrap gap-1.5">
                  {templates.map((tpl) => (
                    <button
                      key={tpl}
                      type="button"
                      onClick={() => handleAppendTemplate(tpl)}
                      className={`rounded-lg border px-2.5 py-1.5 text-[11px] font-medium text-left leading-snug transition-all cursor-pointer active:scale-[0.98] ${
                        decision === 'Diterima'
                          ? 'border-emerald-300/80 bg-emerald-500/10 text-emerald-800 dark:text-emerald-300 hover:bg-emerald-500/20'
                          : 'border-red-300/80 bg-red-500/10 text-red-700 dark:text-red-300 hover:bg-red-500/20'
                      }`}
                    >
                      {tpl}
                    </button>
                  ))}
                </div>

                {/* Catatan Textarea */}
                <div>
                  <div className="flex items-center justify-between mb-1">
                    <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      Catatan
                      {decision === 'Ditolak' && <span className="text-red-500 ml-1">*</span>}
                    </label>
                    {catatan.trim() && (
                      <button
                        type="button"
                        onClick={() => setCatatan('')}
                        className="text-[11px] font-semibold hover:underline cursor-pointer"
                        style={{ color: 'var(--text-muted)' }}
                      >
                        Bersihkan
                      </button>
                    )}
                  </div>
                  <textarea
                    rows={3}
                    value={catatan}
                    onChange={(e) => setCatatan(e.target.value)}
                    placeholder="Alasan penolakan / masukan positif..."
                    className="input-field w-full text-xs leading-relaxed resize-y"
                  />
                </div>

                {/* Action Buttons */}
                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave(false)}
                    className={`flex-1 min-w-[140px] inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold text-white transition-all cursor-pointer disabled:opacity-60 ${
                      decision === 'Diterima'
                        ? 'bg-emerald-600 hover:bg-emerald-700'
                        : 'bg-red-600 hover:bg-red-700'
                    }`}
                  >
                    {saving ? (
                      <RefreshCw className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Save className="h-3.5 w-3.5" />
                    )}
                    {saving ? 'Menyimpan...' : 'Simpan Verifikasi'}
                  </button>

                  {hasNext && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSave(true)}
                      className="btn-secondary flex-1 min-w-[160px] justify-center text-xs py-2.5 disabled:opacity-60"
                    >
                      <Send className="h-3.5 w-3.5" />
                      Simpan &amp; Lanjut
                    </button>
                  )}
                </div>

                {/* Riwayat Verifikasi Bulan Ini */}
                {row.historyForMonth.length > 0 && (
                  <div
                    className="pt-3 mt-1 border-t space-y-2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--text-muted)' }}>
                      <History className="h-3.5 w-3.5" />
                      Riwayat Verifikasi Bulan Ini ({row.historyForMonth.length})
                    </div>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                      {[...row.historyForMonth].reverse().map((h, i) => (
                        <div
                          key={`${h.timestamp}-${i}`}
                          className="rounded-lg border px-2.5 py-2 text-[11px]"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface-muted)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold" style={{ color: 'var(--text-primary)' }}>
                              {h.nama_verifikator || h.id_verifikator}
                            </span>
                            {renderVerifikasiStatusBadge(
                              h.status === 'Ditolak' ? 'Ditolak' : 'Diterima',
                              true
                            )}
                          </div>
                          <div className="text-[10px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            Diverifikasi: {formatIndoDateTimeShort(h.timestamp)} · {h.id_laporan}
                          </div>
                          {h.catatan && (
                            <p className="mt-1 leading-snug" style={{ color: 'var(--text-secondary)' }}>
                              &ldquo;{h.catatan}&rdquo;
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </section>
            </div>
          </div>
        </div>
      )}

      {/* SUB-MODAL RINCIAN (Karya Unggulan / Sharing Inspirasi / Silaturahmi) */}
      <AppModal
        open={Boolean(subModal)}
        onClose={() => setSubModal(null)}
        title={subModal?.title || 'Rincian'}
        subtitle={`${row.nama} · ${selectedBulan}`}
        maxWidthClass="max-w-xl"
      >
        {subModal?.kind === 'karya' && (
          <div className="space-y-2">
            {subModal.items.length === 0 ? (
              <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                Belum ada rincian nama dan kontak yang dicatat pada kategori ini.
              </p>
            ) : (
              subModal.items.map((item, idx) => {
                const waUrl = buildWaLink(item.wa);
                return (
                  <div
                    key={item.id || idx}
                    className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span
                        className="h-6 w-6 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {idx + 1}
                      </span>
                      <span className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {item.nama || '-'}
                      </span>
                    </div>
                    {waUrl ? (
                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-bold"
                        style={{ backgroundColor: 'rgba(16,185,129,0.14)', color: '#059669' }}
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        {item.wa}
                        <ExternalLink className="h-3 w-3" />
                      </a>
                    ) : (
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        {item.wa || '-'}
                      </span>
                    )}
                  </div>
                );
              })
            )}
          </div>
        )}

        {subModal?.kind === 'sharing' && (
          <div className="space-y-2.5">
            {subModal.items.length === 0 ? (
              <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                Belum ada rincian sharing inspirasi pada laporan ini.
              </p>
            ) : (
              subModal.items.map((item, idx) => {
                const penempatan = lookupSharingDaiPenempatan(item);
                return (
                  <div
                    key={item.id || idx}
                    className="rounded-xl border p-3 space-y-1.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                          {idx + 1}. {item.daiDisplay || item.daiVal || '-'}
                        </div>
                        <div className="text-[11px] font-medium mt-0.5" style={{ color: 'var(--accent-primary)' }}>
                          Penempatan: {penempatan}
                        </div>
                      </div>
                    </div>
                    <div
                      className="rounded-lg px-2.5 py-2 text-xs leading-relaxed"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                    >
                      <span className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: 'var(--text-muted)' }}>
                        Hasil Sharing
                      </span>
                      {item.hasil || '-'}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        )}

        {subModal?.kind === 'sila' && (
          <div className="space-y-2.5">
            {subModal.items.length === 0 ? (
              <p className="text-xs text-center py-6" style={{ color: 'var(--text-muted)' }}>
                Belum ada rincian silaturahmi pada kategori ini.
              </p>
            ) : (
              subModal.items.map((item, idx) => (
                <div
                  key={item.id || idx}
                  className="rounded-xl border p-3 space-y-1.5"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {idx + 1}. {item.nama || '-'}
                  </div>
                  <div
                    className="rounded-lg px-2.5 py-2 text-xs leading-relaxed"
                    style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                  >
                    <span className="text-[10px] font-bold uppercase block mb-0.5" style={{ color: 'var(--text-muted)' }}>
                      Hasil Silaturahmi
                    </span>
                    {item.hasil || '-'}
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </AppModal>
    </div>
  );
};

/* ============================================================================
   MAIN EXPORT 1: WORKSPACE VERIFIKASI LAPORAN (2 MODE: SPLIT & MODAL)
   ============================================================================ */

interface KinerjaVerifikasiWorkspaceProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  scopedUsers: UserAccount[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  assignments: VerifikatorAssignment[];
  leaves?: LeaveRequest[];
  quotaCutiSemester?: number;
  availableMonths: string[];
  activeMonthPrimary: string;
  loading?: boolean;
  onRefresh: () => void;
  onVerifikasiSaved: (record: KinerjaVerifikasiRecord) => void;
  onToast: (msg: string) => void;
}

export const KinerjaVerifikasiWorkspace: React.FC<KinerjaVerifikasiWorkspaceProps> = ({
  role,
  currentUser,
  allUsers,
  scopedUsers,
  reports,
  verifikasiList,
  assignments,
  leaves = [],
  quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
  availableMonths,
  activeMonthPrimary,
  loading = false,
  onRefresh,
  onVerifikasiSaved,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const gTerms = useMemo(() => getGenderTerms(role), [role]);
  const [selectedBulan, setSelectedBulan] = useState<string>(
    activeMonthPrimary || availableMonths[0] || ''
  );
  // Filter utama default: Menunggu Verifikasi (laporan masuk & belum diverifikasi)
  const [statusFilter, setStatusFilter] = useState<'all' | KinerjaVerifikasiStatus>(
    'Menunggu Verifikasi'
  );
  const [statusKeaktifanFilter, setStatusKeaktifanFilter] = useState<'AKTIF' | 'ALL' | 'NONAKTIF'>('AKTIF');
  const [wilayahFilters, setWilayahFilters] = useState<string[]>([]);
  const [verifikatorFilter, setVerifikatorFilter] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  // Urutan default: paling atas yang paling lama / paling cepat mengisi laporan (FIFO)
  const [sortOrder, setSortOrder] = useState<VerifSortOrder>('oldest');
  type VerifTableSortKey = 'nama' | 'wilayah' | 'waktu_masuk' | 'waktu_verif' | 'status' | 'leave' | 'catatan';
  const [tableHeaderSort, setTableHeaderSort] = useState<{ key: VerifTableSortKey; dir: SortDirection } | null>(null);
  const toggleVerifHeaderSort = (key: VerifTableSortKey) => {
    setTableHeaderSort((prev) =>
      prev && prev.key === key
        ? { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' }
        : { key, dir: key === 'waktu_masuk' || key === 'waktu_verif' || key === 'leave' ? 'desc' : 'asc' }
    );
  };

  const [viewMode, setViewMode] = useState<VerifViewMode>(() => {
    try {
      const saved = localStorage.getItem('sapadai_verif_view_mode');
      return saved === 'modal' ? 'modal' : 'split';
    } catch {
      return 'split';
    }
  });

  const [selectedDaiId, setSelectedDaiId] = useState<string>('');
  const [modalOpen, setModalOpen] = useState<boolean>(false);

  useEffect(() => {
    if (!selectedBulan && (activeMonthPrimary || availableMonths[0])) {
      setSelectedBulan(activeMonthPrimary || availableMonths[0]);
    }
  }, [activeMonthPrimary, availableMonths, selectedBulan]);

  const handleSetViewMode = (m: VerifViewMode) => {
    setViewMode(m);
    try {
      localStorage.setItem('sapadai_verif_view_mode', m);
    } catch {
      // ignore
    }
  };

  // Map assignment lookup: daiId -> VerifikatorAssignment
  const daiAssignmentMap = useMemo(() => {
    const map = new Map<string, VerifikatorAssignment>();
    assignments.forEach((a) => {
      (a.assignedDaiIds || []).forEach((id) => {
        const key = String(id || '').trim().toUpperCase();
        if (key) map.set(key, a);
      });
    });
    return map;
  }, [assignments]);

  // Assignment khusus untuk admin/admin_muslimah yang sedang login
  const myAssignment = useMemo(() => {
    if (isSuperAdmin) return null;
    const myIdUpper = currentUser.id.trim().toUpperCase();
    return (
      assignments.find((a) => String(a.adminUserId || '').trim().toUpperCase() === myIdUpper) ||
      null
    );
  }, [assignments, currentUser.id, isSuperAdmin]);

  // Pool Dai sesuai cakupan peran, status keaktifan (default Aktif), & pembagian verifikator
  const eligibleDaiUsers = useMemo(() => {
    const source = scopedUsers;
    const matchedDais = source.filter((u) => {
      if (!u.id) return false;
      const isDai =
        u.role === 'dai' ||
        u.role === 'daiyah' ||
        (Array.isArray(u.roles) && (u.roles.includes('dai') || u.roles.includes('daiyah')));
      if (!isDai) return false;
      const isAktif = isActiveDaiStatus(u.statusKeaktifan);
      if (statusKeaktifanFilter === 'AKTIF' && !isAktif) return false;
      if (statusKeaktifanFilter === 'NONAKTIF' && isAktif) return false;
      return true;
    });

    if (!isSuperAdmin && myAssignment && myAssignment.assignedDaiIds.length > 0) {
      const allowed = new Set(myAssignment.assignedDaiIds.map((x) => x.trim().toUpperCase()));
      return matchedDais.filter((u) => allowed.has(u.id.trim().toUpperCase()));
    }
    return matchedDais;
  }, [scopedUsers, statusKeaktifanFilter, isSuperAdmin, myAssignment]);

  // Latest report per Dai for selectedBulan
  const latestReportByDai = useMemo(() => {
    const map = new Map<string, KinerjaReportRecord>();
    const targetBulan = selectedBulan.trim().toLowerCase();
    if (!targetBulan) return map;

    reports.forEach((rec) => {
      if (String(rec.bulan_laporan || '').trim().toLowerCase() !== targetBulan) return;
      const uid = String(rec.id_pengguna || '').trim().toUpperCase();
      if (!uid) return;
      const existing = map.get(uid);
      if (!existing) {
        map.set(uid, rec);
        return;
      }
      const prevMs = parseIndoTimestampMs(existing.timestamp);
      const nextMs = parseIndoTimestampMs(rec.timestamp);
      if (nextMs >= prevMs) {
        map.set(uid, rec);
      }
    });
    return map;
  }, [reports, selectedBulan]);

  // Build full rows for selectedBulan (termasuk ringkasan Perizinan & Cuti bulan tersebut)
  const parsedSelectedBulan = useMemo(
    () => parseBulanLaporan(selectedBulan),
    [selectedBulan]
  );

  const allRows: DaiVerifikasiRow[] = useMemo(() => {
    return eligibleDaiUsers.map((u) => {
      const daiId = u.id.trim().toUpperCase();
      const report = latestReportByDai.get(daiId) || null;
      const resolved = resolveDaiMonthVerificationStatus(daiId, selectedBulan, report, verifikasiList);
      const assigned = daiAssignmentMap.get(daiId);
      const wilayahKey = getUserWilayahKey(u);
      const leaveSummary = parsedSelectedBulan
        ? getDaiMonthLeaveSummary(
            u.id,
            parsedSelectedBulan.year,
            parsedSelectedBulan.monthIndex,
            leaves,
            quotaCutiSemester
          )
        : null;

      return {
        user: u,
        daiId: u.id,
        nama: getCanonicalDaiName(u, report?.nama_dai),
        penempatanLabel: formatPenempatanLabel(u),
        wilayahKey,
        report,
        status: resolved.status,
        latestVerif: resolved.latestVerif,
        previousVerif: resolved.previousVerif,
        historyForMonth: resolved.historyForMonth,
        submitMs: report ? parseIndoTimestampMs(report.timestamp) : 0,
        assignedVerifikatorId: assigned?.adminUserId || '',
        assignedVerifikatorName: assigned?.namaVerifikator || '',
        leaveSummary,
      };
    });
  }, [
    eligibleDaiUsers,
    latestReportByDai,
    selectedBulan,
    verifikasiList,
    daiAssignmentMap,
    parsedSelectedBulan,
    leaves,
    quotaCutiSemester,
  ]);

  // KPI Counters (calculated on allRows filtered by verifikatorFilter if Super Admin selects one)
  const kpiBaseRows = useMemo(() => {
    if (!isSuperAdmin || verifikatorFilter === 'all') return allRows;
    if (verifikatorFilter === '__unassigned__') {
      return allRows.filter((r) => !r.assignedVerifikatorId);
    }
    const target = verifikatorFilter.toUpperCase();
    return allRows.filter((r) => r.assignedVerifikatorId.toUpperCase() === target);
  }, [allRows, isSuperAdmin, verifikatorFilter]);

  const kpiCounts = useMemo(() => {
    let belumMasuk = 0;
    let menunggu = 0;
    let ditolak = 0;
    let diterima = 0;
    kpiBaseRows.forEach((r) => {
      if (r.status === 'Belum Masuk') belumMasuk++;
      else if (r.status === 'Menunggu Verifikasi') menunggu++;
      else if (r.status === 'Ditolak') ditolak++;
      else if (r.status === 'Diterima') diterima++;
    });
    return {
      total: kpiBaseRows.length,
      belumMasuk,
      menunggu,
      ditolak,
      diterima,
    };
  }, [kpiBaseRows]);

  // Distinct wilayah options for filter dropdown (urut kode wilayah)
  const wilayahOptions = useMemo(() => {
    const set = new Set<string>();
    kpiBaseRows.forEach((r) => {
      if (r.wilayahKey) set.add(r.wilayahKey);
    });
    return Array.from(set).sort((a, b) => compareWilayahNameByCode(a, b));
  }, [kpiBaseRows]);

  // Filtered & sorted rows
  const filteredRows = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = kpiBaseRows.filter((r) => {
      if (statusFilter !== 'all' && r.status !== statusFilter) return false;
      if (wilayahFilters.length > 0 && !wilayahFilters.includes(r.wilayahKey)) return false;
      if (q) {
        const hay = `${r.nama} ${r.daiId} ${r.penempatanLabel} ${r.user.skPenempatan || r.user.nomorSK || ''}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return [...list].sort((a, b) => {
      if (tableHeaderSort) {
        const { key, dir } = tableHeaderSort;
        const valOf = (r: DaiVerifikasiRow): string | number | null => {
          switch (key) {
            case 'nama': return r.nama;
            case 'wilayah': return r.penempatanLabel;
            case 'waktu_masuk': return r.report ? r.submitMs : null;
            case 'waktu_verif': return r.latestVerif?.timestamp || null;
            case 'status': return r.status;
            case 'leave': return r.leaveSummary && r.leaveSummary.totalHariDisetujui > 0 ? r.leaveSummary.totalHariDisetujui : null;
            case 'catatan': return r.latestVerif?.catatan || null;
          }
        };
        const cmp = compareSortValues(valOf(a), valOf(b), dir);
        if (cmp !== 0) return cmp;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (sortOrder === 'name_asc') return a.nama.localeCompare(b.nama, 'id');
      if (sortOrder === 'name_desc') return b.nama.localeCompare(a.nama, 'id');
      if (sortOrder === 'id_asc') return a.daiId.localeCompare(b.daiId, 'id', { numeric: true });
      if (sortOrder === 'id_desc') return b.daiId.localeCompare(a.daiId, 'id', { numeric: true });
      if (Boolean(a.report) !== Boolean(b.report)) {
        return a.report ? -1 : 1;
      }
      if (sortOrder === 'oldest') {
        if (a.submitMs !== b.submitMs) return a.submitMs - b.submitMs;
        return a.nama.localeCompare(b.nama, 'id');
      }
      if (a.submitMs !== b.submitMs) return b.submitMs - a.submitMs;
      return a.nama.localeCompare(b.nama, 'id');
    });
  }, [kpiBaseRows, statusFilter, wilayahFilters, searchQuery, sortOrder, tableHeaderSort]);

  const modalTablePagination = useTablePagination(filteredRows, {
    defaultPageSize: 20,
    resetDeps: [selectedBulan, statusKeaktifanFilter, statusFilter, wilayahFilters.join('|'), verifikatorFilter, searchQuery, sortOrder, tableHeaderSort?.key || '', tableHeaderSort?.dir || ''],
  });

  const activeRowIndex = useMemo(() => {
    if (filteredRows.length === 0) return -1;
    const idx = filteredRows.findIndex((r) => r.daiId === selectedDaiId);
    return idx >= 0 ? idx : 0;
  }, [filteredRows, selectedDaiId]);

  const activeRow = activeRowIndex >= 0 ? filteredRows[activeRowIndex] : null;

  useEffect(() => {
    if (filteredRows.length > 0 && !filteredRows.some((r) => r.daiId === selectedDaiId)) {
      setSelectedDaiId(filteredRows[0].daiId);
    }
  }, [filteredRows, selectedDaiId]);

  const handleOpenRow = (row: DaiVerifikasiRow) => {
    setSelectedDaiId(row.daiId);
    if (viewMode === 'modal') {
      setModalOpen(true);
    }
  };

  const handlePrev = () => {
    if (activeRowIndex > 0) {
      setSelectedDaiId(filteredRows[activeRowIndex - 1].daiId);
    }
  };

  const handleNext = () => {
    if (activeRowIndex >= 0 && activeRowIndex < filteredRows.length - 1) {
      setSelectedDaiId(filteredRows[activeRowIndex + 1].daiId);
    }
  };

  const handleSavedAndAdvance = (record: KinerjaVerifikasiRecord, goNext: boolean) => {
    const nextRowId =
      goNext && activeRowIndex >= 0 && activeRowIndex < filteredRows.length - 1
        ? filteredRows[activeRowIndex + 1].daiId
        : '';
    onVerifikasiSaved(record);
    if (goNext && nextRowId) {
      setSelectedDaiId(nextRowId);
    }
  };

  return (
    <div className="space-y-4">
      {/* Scope Info Banner for Admin / Admin Muslimah */}
      {!isSuperAdmin && (
        <div
          className="rounded-xl border px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--accent-soft)',
            color: 'var(--text-primary)',
          }}
        >
          <div className="flex items-center gap-2">
            <UserCheck className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            {myAssignment && myAssignment.assignedDaiIds.length > 0 ? (
              <span>
                Cakupan Verifikasi Anda:{' '}
                <strong className="tabular-nums">{formatNumberId(eligibleDaiUsers.length)} {gTerms.dai}</strong> sesuai pembagian tugas
                {myAssignment.verifikatorCode ? ` (${myAssignment.verifikatorCode})` : ''}.
              </span>
            ) : (
              <span>
                Menampilkan seluruh {gTerms.dai} aktif sesuai wilayah peran Anda (
                <strong className="tabular-nums">{formatNumberId(eligibleDaiUsers.length)} orang</strong>).
              </span>
            )}
          </div>
          <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Periode: {selectedBulan || '-'}
          </span>
        </div>
      )}

      {/* TOP 5 KPI SUMMARY CARDS (CLICKABLE QUICK FILTERS) */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
        {[
          {
            key: 'all' as const,
            label: `Total ${gTerms.dai} Keseluruhan`,
            value: kpiCounts.total,
            accent: 'var(--accent-primary)',
            bg: 'var(--accent-soft)',
            icon: Users,
          },
          {
            key: 'Belum Masuk' as const,
            label: 'Laporan Belum Masuk',
            value: kpiCounts.belumMasuk,
            accent: '#64748b',
            bg: 'rgba(100,116,139,0.12)',
            icon: AlertCircle,
          },
          {
            key: 'Menunggu Verifikasi' as const,
            label: 'Menunggu Verifikasi',
            value: kpiCounts.menunggu,
            accent: '#d97706',
            bg: 'rgba(245,158,11,0.14)',
            icon: Clock,
          },
          {
            key: 'Ditolak' as const,
            label: 'Ditolak / Revisi',
            value: kpiCounts.ditolak,
            accent: '#dc2626',
            bg: 'rgba(239,68,68,0.12)',
            icon: XCircle,
          },
          {
            key: 'Diterima' as const,
            label: 'Diterima',
            value: kpiCounts.diterima,
            accent: '#059669',
            bg: 'rgba(16,185,129,0.12)',
            icon: CheckCircle2,
          },
        ].map((kpi) => {
          const Icon = kpi.icon;
          const isSelected = statusFilter === kpi.key;
          return (
            <button
              key={kpi.key}
              type="button"
              onClick={() => setStatusFilter(kpi.key)}
              className={`surface-card p-3.5 text-left transition-all cursor-pointer border-2 ${
                isSelected ? 'shadow-sm' : 'hover:opacity-95'
              }`}
              style={{
                borderColor: isSelected ? kpi.accent : 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold leading-tight" style={{ color: 'var(--text-muted)' }}>
                  {kpi.label}
                </span>
                <span
                  className="h-7 w-7 rounded-lg flex items-center justify-center shrink-0"
                  style={{ backgroundColor: kpi.bg, color: kpi.accent }}
                >
                  <Icon className="h-4 w-4" />
                </span>
              </div>
              <div
                className="text-2xl font-extrabold mt-1.5 tabular-nums"
                style={{ color: isSelected ? kpi.accent : 'var(--text-primary)' }}
              >
                {kpi.value}
              </div>
            </button>
          );
        })}
      </div>

      {/* BARIS FILTER TERPADU + MODE SWITCHER */}
      <UnifiedFilterBar
        searchValue={searchQuery}
        onSearchChange={setSearchQuery}
        searchPlaceholder="Cari nama, ID, atau penempatan..."
        enableKelompokFilter
        leadingSlot={
          <select
            value={selectedBulan}
            onChange={(e) => setSelectedBulan(e.target.value)}
            className="input-field !min-h-0 h-9 py-1 px-2.5 text-xs font-bold"
            aria-label="Pilih bulan laporan"
          >
            {availableMonths.length === 0 ? (
              <option value="">Belum ada periode</option>
            ) : (
              availableMonths.map((m) => (
                <option key={m} value={m}>
                  {m}
                </option>
              ))
            )}
          </select>
        }
        fields={[
          {
            type: 'segmented',
            id: 'verif-keaktifan',
            label: 'Keaktifan Dai',
            value: statusKeaktifanFilter,
            defaultValue: 'AKTIF',
            placement: 'inline',
            options: [
              { value: 'AKTIF', label: 'Aktif' },
              { value: 'ALL', label: 'Semua' },
              { value: 'NONAKTIF', label: 'Nonaktif' },
            ],
            onChange: (v) => setStatusKeaktifanFilter(v as 'AKTIF' | 'ALL' | 'NONAKTIF'),
          },
          {
            type: 'select',
            id: 'verif-status',
            label: 'Status Verifikasi',
            value: statusFilter,
            defaultValue: 'Menunggu Verifikasi',
            placement: 'inline',
            options: [
              { value: 'Menunggu Verifikasi', label: 'Menunggu Verifikasi' },
              { value: 'all', label: 'Semua Status' },
              { value: 'Diterima', label: 'Diterima' },
              { value: 'Ditolak', label: 'Ditolak / Revisi' },
              { value: 'Belum Masuk', label: 'Laporan Belum Masuk' },
            ],
            onChange: (v) => setStatusFilter(v as 'all' | KinerjaVerifikasiStatus),
            minWidthClass: 'min-w-[155px]',
          },
          {
            type: 'multiselect',
            id: 'verif-wilayah',
            label: 'Wilayah Penempatan',
            values: wilayahFilters,
            options: wilayahOptions.map((w) => ({ value: w, label: w })),
            onChange: setWilayahFilters,
            placeholder: 'Semua Wilayah',
            searchable: true,
          },
          {
            type: 'select',
            id: 'verif-assignee',
            label: 'Verifikator',
            value: verifikatorFilter,
            defaultValue: 'all',
            placement: 'popover',
            hidden: !isSuperAdmin || assignments.length === 0,
            options: [
              { value: 'all', label: 'Semua Verifikator' },
              ...assignments.map((a) => ({
                value: a.adminUserId,
                label: `${a.namaVerifikator}${a.verifikatorCode ? ` (${a.verifikatorCode})` : ''}`,
              })),
              { value: '__unassigned__', label: 'Belum Ditugaskan' },
            ],
            onChange: setVerifikatorFilter,
          },
        ]}
        sort={{
          options: [
            { value: 'submit', label: 'Waktu Lapor' },
            { value: 'name', label: `Nama ${gTerms.dai}` },
            { value: 'id', label: `ID ${gTerms.dai}` },
          ],
          sortKey:
            sortOrder === 'name_asc' || sortOrder === 'name_desc'
              ? 'name'
              : sortOrder === 'id_asc' || sortOrder === 'id_desc'
                ? 'id'
                : 'submit',
          sortDir:
            sortOrder === 'oldest' || sortOrder === 'name_asc' || sortOrder === 'id_asc'
              ? 'asc'
              : 'desc',
          onChangeKey: (k) => {
            setTableHeaderSort(null);
            if (k === 'name') setSortOrder('name_asc');
            else if (k === 'id') setSortOrder('id_asc');
            else setSortOrder('oldest');
          },
          onToggleDir: () => {
            setTableHeaderSort(null);
            setSortOrder((prev) => {
              if (prev === 'oldest') return 'newest';
              if (prev === 'newest') return 'oldest';
              if (prev === 'name_asc') return 'name_desc';
              if (prev === 'name_desc') return 'name_asc';
              if (prev === 'id_asc') return 'id_desc';
              return 'id_asc';
            });
          },
        }}
        trailingSlot={
          <div className="flex items-center gap-1.5 shrink-0">
            <div
              className="inline-flex h-9 rounded-lg p-0.5 border items-center"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <button
                type="button"
                onClick={() => handleSetViewMode('split')}
                className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'split' ? 'shadow-xs' : 'opacity-70 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: viewMode === 'split' ? 'var(--bg-surface)' : 'transparent',
                  color: viewMode === 'split' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
                title="Tampilan Langsung (Split)"
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Langsung</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetViewMode('modal')}
                className={`inline-flex h-full items-center gap-1 rounded-md px-2 text-[11px] font-bold transition-all cursor-pointer whitespace-nowrap ${
                  viewMode === 'modal' ? 'shadow-xs' : 'opacity-70 hover:opacity-100'
                }`}
                style={{
                  backgroundColor: viewMode === 'modal' ? 'var(--bg-surface)' : 'transparent',
                  color: viewMode === 'modal' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
                title="Daftar & Pop-up"
              >
                <LayoutList className="h-3.5 w-3.5" />
                <span className="hidden md:inline">Daftar</span>
              </button>
            </div>
            <button
              type="button"
              onClick={onRefresh}
              disabled={loading}
              className="btn-secondary !min-h-0 h-9 px-2.5 text-xs whitespace-nowrap"
              title="Segarkan Data Verifikasi"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        }
        resultCount={filteredRows.length}
        totalCount={kpiBaseRows.length}
        resultLabel={gTerms.dai}
        onResetAll={() => {
          setStatusFilter('Menunggu Verifikasi');
          setWilayahFilters([]);
          setVerifikatorFilter('all');
          setSearchQuery('');
        }}
        resetKelompokOnReset
      />

      {/* CONTENT AREA: EMPTY STATE OR MODE 1 (SPLIT) OR MODE 2 (LIST + MODAL) */}
      {filteredRows.length === 0 ? (
        <div className="surface-card p-10 text-center space-y-2">
          <CheckCircle2 className="h-10 w-10 mx-auto text-emerald-500 opacity-80" />
          <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Tidak ada data pada filter &ldquo;{statusFilter === 'all' ? 'Semua Status' : getVerifikasiStatusLabel(statusFilter)}&rdquo;
          </h4>
          <p className="text-xs max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
            Coba ubah filter status, wilayah penempatan, atau kata kunci pencarian untuk melihat daftar laporan lainnya.
          </p>
          {statusFilter !== 'all' && (
            <button
              type="button"
              onClick={() => {
                setStatusFilter('all');
                setWilayahFilters([]);
                setSearchQuery('');
              }}
              className="btn-secondary text-xs mt-2"
            >
              Tampilkan Semua Status
            </button>
          )}
        </div>
      ) : viewMode === 'split' ? (
        /* ================= MODE 1: TAMPILAN LANGSUNG (SPLIT WORKSPACE) ================= */
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
          {/* Left Queue Panel */}
          <div className="lg:col-span-4 xl:col-span-3 surface-card overflow-hidden">
            <div
              className="px-3.5 py-2.5 border-b flex items-center justify-between text-xs font-bold"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <span>Antrean Verifikasi</span>
              <span className="tabular-nums text-[11px]" style={{ color: 'var(--text-muted)' }}>
                {filteredRows.length} item
              </span>
            </div>
            <div className="divide-y max-h-[75vh] overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
              {filteredRows.map((row, idx) => {
                const isSelected = activeRow?.daiId === row.daiId;
                return (
                  <button
                    key={row.daiId}
                    type="button"
                    onClick={() => setSelectedDaiId(row.daiId)}
                    className="w-full text-left px-3.5 py-3 transition-colors cursor-pointer"
                    style={{
                      backgroundColor: isSelected ? 'var(--accent-soft)' : 'transparent',
                      borderLeft: isSelected
                        ? '3px solid var(--accent-primary)'
                        : '3px solid transparent',
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          <span className="mr-1.5 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {idx + 1}.
                          </span>
                          {row.nama}
                        </div>
                        <div className="text-[11px] truncate mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {row.penempatanLabel}
                        </div>
                      </div>
                    </div>
                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1">
                        {renderVerifikasiStatusBadge(row.status, true)}
                        {row.leaveSummary && row.leaveSummary.totalHariDisetujui > 0 && (
                          <span className="inline-flex items-center gap-0.5 rounded-full px-1.5 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300 tabular-nums">
                            <CalendarOff className="h-2.5 w-2.5" />
                            {row.leaveSummary.totalHariDisetujui} hr
                          </span>
                        )}
                      </div>
                      <span className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {row.report?.timestamp ? formatIndoDateShort(row.report.timestamp) : 'Belum kirim'}
                      </span>
                    </div>
                    {row.latestVerif?.timestamp && (
                      <div className="mt-1 text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        Diverifikasi: {formatIndoDateTimeShort(row.latestVerif.timestamp)}
                      </div>
                    )}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Right Live Verification Detail Panel */}
          <div className="lg:col-span-8 xl:col-span-9 surface-card p-4">
            {activeRow && (
              <VerifikasiDetailPanel
                row={activeRow}
                rowIndex={activeRowIndex}
                totalRows={filteredRows.length}
                selectedBulan={selectedBulan}
                allUsers={allUsers}
                currentUser={currentUser}
                role={role}
                verifikatorCode={myAssignment?.verifikatorCode}
                onPrev={handlePrev}
                onNext={handleNext}
                hasPrev={activeRowIndex > 0}
                hasNext={activeRowIndex < filteredRows.length - 1}
                onSaved={handleSavedAndAdvance}
                onToast={onToast}
              />
            )}
          </div>
        </div>
      ) : (
        /* ================= MODE 2: DAFTAR TABEL + TOMBOL VERIFIKASI POP-UP ================= */
        <div className="surface-card overflow-hidden">
          <div className="max-h-[65vh] overflow-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead className="sticky top-0 z-10">
                <tr
                  className="border-b text-[11px] font-bold uppercase tracking-wider"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-muted)',
                  }}
                >
                  <th className="py-3 px-3 w-11 text-center">No.</th>
                  <SortableHeader label={`Nama ${gTerms.dai}`} sortKey="nama" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.key === 'nama' ? tableHeaderSort.dir : 'asc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 min-w-[200px]" />
                  <SortableHeader label="Wilayah Penempatan" sortKey="wilayah" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'asc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 min-w-[165px]" />
                  <SortableHeader label="Waktu Masuk" sortKey="waktu_masuk" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'desc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 whitespace-nowrap" />
                  <SortableHeader label="Waktu Diverifikasi" sortKey="waktu_verif" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'desc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 whitespace-nowrap" />
                  <SortableHeader label="Status" sortKey="status" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'asc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 whitespace-nowrap" />
                  <SortableHeader label="Izin/Cuti" sortKey="leave" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'desc'} onToggle={toggleVerifHeaderSort} align="center" className="py-3 px-3 whitespace-nowrap" />
                  <SortableHeader label="Catatan Terakhir" sortKey="catatan" activeKey={tableHeaderSort?.key || ('' as VerifTableSortKey)} direction={tableHeaderSort?.dir || 'asc'} onToggle={toggleVerifHeaderSort} className="py-3 px-3 min-w-[165px]" />
                  <th className="py-3 px-3 text-right whitespace-nowrap">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {modalTablePagination.paginatedItems.map((row, idx) => (
                  <tr
                    key={row.daiId}
                    className="transition-colors"
                  >
                    <td className="py-3 px-3 text-center tabular-nums font-semibold" style={{ color: 'var(--text-muted)' }}>
                      {modalTablePagination.startIndex + idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {row.nama}
                      </div>
                      <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {row.daiId}
                      </div>
                    </td>
                    <td className="py-3 px-3" style={{ color: 'var(--text-secondary)' }}>
                      {row.penempatanLabel}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {row.report?.timestamp ? formatIndoDateTimeShort(row.report.timestamp) : '-'}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap tabular-nums">
                      {row.latestVerif?.timestamp ? (
                        <div>
                          <div style={{ color: 'var(--text-secondary)' }}>
                            {formatIndoDateTimeShort(row.latestVerif.timestamp)}
                          </div>
                          {row.latestVerif.nama_verifikator && (
                            <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                              {row.latestVerif.nama_verifikator}
                            </div>
                          )}
                        </div>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>-</span>
                      )}
                    </td>
                    <td className="py-3 px-3 whitespace-nowrap">
                      {renderVerifikasiStatusBadge(row.status, true)}
                    </td>
                    <td className="py-3 px-3 text-center whitespace-nowrap tabular-nums">
                      {row.leaveSummary && row.leaveSummary.totalHariDisetujui > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold bg-amber-500/15 text-amber-700 dark:text-amber-300">
                          <CalendarOff className="h-3 w-3" />
                          {row.leaveSummary.totalHariDisetujui} hr
                        </span>
                      ) : row.leaveSummary && row.leaveSummary.totalHariMenunggu > 0 ? (
                        <span className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-semibold bg-sky-500/15 text-sky-700 dark:text-sky-300">
                          {row.leaveSummary.totalHariMenunggu} hr?
                        </span>
                      ) : (
                        <span style={{ color: 'var(--text-muted)' }}>—</span>
                      )}
                    </td>
                    <td className="py-3 px-3 max-w-[230px]">
                      <div className="truncate text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {row.latestVerif?.catatan || row.previousVerif?.catatan || '-'}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => handleOpenRow(row)}
                        className="btn-primary text-xs py-1.5 px-3"
                      >
                        <ShieldCheck className="h-3.5 w-3.5" />
                        {row.report ? 'Verifikasi' : 'Lihat Detail'}
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="px-4 py-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <TablePagination
              page={modalTablePagination.page}
              pageSize={modalTablePagination.pageSize}
              totalItems={modalTablePagination.totalItems}
              totalPages={modalTablePagination.totalPages}
              startIndex={modalTablePagination.startIndex}
              endIndex={modalTablePagination.endIndex}
              onPageChange={modalTablePagination.setPage}
              onPageSizeChange={modalTablePagination.setPageSize}
              itemLabel="laporan"
            />
          </div>
        </div>
      )}

      {/* POP-UP MODAL FOR MODE 2 */}
      <AppModal
        open={modalOpen && viewMode === 'modal' && Boolean(activeRow)}
        onClose={() => setModalOpen(false)}
        title={`Verifikasi Laporan Kinerja — ${selectedBulan}`}
        subtitle={activeRow ? `${activeRow.nama} (${activeRow.daiId})` : ''}
        maxWidthClass="max-w-6xl"
      >
        {activeRow && (
          <VerifikasiDetailPanel
            row={activeRow}
            rowIndex={activeRowIndex}
            totalRows={filteredRows.length}
            selectedBulan={selectedBulan}
            allUsers={allUsers}
            currentUser={currentUser}
            role={role}
            verifikatorCode={myAssignment?.verifikatorCode}
            onPrev={handlePrev}
            onNext={handleNext}
            hasPrev={activeRowIndex > 0}
            hasNext={activeRowIndex < filteredRows.length - 1}
            onSaved={handleSavedAndAdvance}
            onToast={onToast}
          />
        )}
      </AppModal>
    </div>
  );
};

/* ============================================================================
   MAIN EXPORT 2: REKAP VERIFIKATOR (SUPER ADMIN & ADMIN)
   ============================================================================ */

interface RekapVerifikatorPanelProps {
  allUsers: UserAccount[];
  admins?: AdminAccount[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  assignments: VerifikatorAssignment[];
  availableMonths: string[];
  activeMonthPrimary: string;
}

export const RekapVerifikatorPanel: React.FC<RekapVerifikatorPanelProps> = ({
  allUsers,
  reports,
  verifikasiList,
  assignments,
  availableMonths,
  activeMonthPrimary,
}) => {
  const [selectedBulan, setSelectedBulan] = useState<string>(
    activeMonthPrimary || availableMonths[0] || ''
  );

  useEffect(() => {
    if (!selectedBulan && (activeMonthPrimary || availableMonths[0])) {
      setSelectedBulan(activeMonthPrimary || availableMonths[0]);
    }
  }, [activeMonthPrimary, availableMonths, selectedBulan]);

  const activeDais = useMemo(() => {
    return allUsers.filter((u) => {
      if (!u.id) return false;
      const isDai =
        u.role === 'dai' ||
        u.role === 'daiyah' ||
        (Array.isArray(u.roles) && (u.roles.includes('dai') || u.roles.includes('daiyah')));
      return isDai && isActiveDaiStatus(u.statusKeaktifan);
    });
  }, [allUsers]);

  const latestReportByDai = useMemo(() => {
    const map = new Map<string, KinerjaReportRecord>();
    const target = selectedBulan.trim().toLowerCase();
    if (!target) return map;
    reports.forEach((rec) => {
      if (String(rec.bulan_laporan || '').trim().toLowerCase() !== target) return;
      const uid = String(rec.id_pengguna || '').trim().toUpperCase();
      if (!uid) return;
      const prev = map.get(uid);
      if (!prev || parseIndoTimestampMs(rec.timestamp) >= parseIndoTimestampMs(prev.timestamp)) {
        map.set(uid, rec);
      }
    });
    return map;
  }, [reports, selectedBulan]);

  const rekapRows = useMemo(() => {
    const targetBulan = selectedBulan.trim().toLowerCase();
    const assignedDaiSet = new Set<string>();

    const rows = assignments.map((a) => {
      const assignedIds = Array.from(
        new Set((a.assignedDaiIds || []).map((id) => String(id || '').trim().toUpperCase()).filter(Boolean))
      );
      assignedIds.forEach((id) => assignedDaiSet.add(id));

      let laporanMasuk = 0;
      let diterima = 0;
      let ditolak = 0;
      let menunggu = 0;

      assignedIds.forEach((daiId) => {
        const rep = latestReportByDai.get(daiId) || null;
        if (!rep) return;
        laporanMasuk++;
        const resolved = resolveDaiMonthVerificationStatus(daiId, selectedBulan, rep, verifikasiList);
        if (resolved.status === 'Diterima') diterima++;
        else if (resolved.status === 'Ditolak') ditolak++;
        else if (resolved.status === 'Menunggu Verifikasi') menunggu++;
      });

      const totalDiverifikasi = diterima + ditolak;
      const pct = laporanMasuk > 0 ? Math.round((totalDiverifikasi / laporanMasuk) * 100) : 0;

      return {
        id: a.adminUserId,
        code: a.verifikatorCode || '',
        name: a.namaVerifikator,
        roleLabel:
          a.genderScope === 'P'
            ? 'Admin Muslimah'
            : a.genderScope === 'L'
              ? 'Admin (Ikhwan)'
              : 'Semua Cakupan',
        assignedCount: assignedIds.length,
        laporanMasuk,
        diterima,
        ditolak,
        menunggu,
        totalDiverifikasi,
        pct,
      };
    });

    // Historical verifikators from Riwayat_Verifikasi for selectedBulan not yet in assignments
    const knownCodesOrIds = new Set<string>();
    assignments.forEach((a) => {
      knownCodesOrIds.add(a.adminUserId.toUpperCase());
      if (a.verifikatorCode) knownCodesOrIds.add(a.verifikatorCode.toUpperCase());
    });

    const histMap = new Map<
      string,
      { id: string; name: string; diterima: number; ditolak: number; daiSet: Set<string> }
    >();

    latestReportByDai.forEach((rep, daiId) => {
      const resolved = resolveDaiMonthVerificationStatus(daiId, selectedBulan, rep, verifikasiList);
      if (!resolved.latestVerif) return;
      if (String(resolved.latestVerif.bulan_laporan || '').trim().toLowerCase() !== targetBulan) return;
      const vid = String(resolved.latestVerif.id_verifikator || '').trim().toUpperCase();
      if (!vid || knownCodesOrIds.has(vid)) return;
      const existing = histMap.get(vid) || {
        id: resolved.latestVerif.id_verifikator,
        name: resolved.latestVerif.nama_verifikator || resolved.latestVerif.id_verifikator,
        diterima: 0,
        ditolak: 0,
        daiSet: new Set<string>(),
      };
      existing.daiSet.add(daiId);
      if (resolved.status === 'Diterima') existing.diterima++;
      else if (resolved.status === 'Ditolak') existing.ditolak++;
      histMap.set(vid, existing);
    });

    histMap.forEach((h) => {
      const totalDiv = h.diterima + h.ditolak;
      rows.push({
        id: h.id,
        code: h.id,
        name: h.name,
        roleLabel: 'Riwayat Verifikator',
        assignedCount: h.daiSet.size,
        laporanMasuk: h.daiSet.size,
        diterima: h.diterima,
        ditolak: h.ditolak,
        menunggu: 0,
        totalDiverifikasi: totalDiv,
        pct: h.daiSet.size > 0 ? Math.round((totalDiv / h.daiSet.size) * 100) : 0,
      });
    });

    const unassignedDais = activeDais.filter(
      (u) => !assignedDaiSet.has(u.id.trim().toUpperCase())
    );
    let unassignedMasuk = 0;
    let unassignedDiterima = 0;
    let unassignedDitolak = 0;
    let unassignedMenunggu = 0;
    unassignedDais.forEach((u) => {
      const daiId = u.id.trim().toUpperCase();
      const rep = latestReportByDai.get(daiId) || null;
      if (!rep) return;
      unassignedMasuk++;
      const resolved = resolveDaiMonthVerificationStatus(daiId, selectedBulan, rep, verifikasiList);
      if (resolved.status === 'Diterima') unassignedDiterima++;
      else if (resolved.status === 'Ditolak') unassignedDitolak++;
      else if (resolved.status === 'Menunggu Verifikasi') unassignedMenunggu++;
    });

    return {
      rows,
      unassigned: {
        count: unassignedDais.length,
        laporanMasuk: unassignedMasuk,
        diterima: unassignedDiterima,
        ditolak: unassignedDitolak,
        menunggu: unassignedMenunggu,
        totalDiverifikasi: unassignedDiterima + unassignedDitolak,
      },
    };
  }, [assignments, latestReportByDai, selectedBulan, verifikasiList, activeDais]);

  type RekapVerifSortKey = 'name' | 'assignedCount' | 'laporanMasuk' | 'diterima' | 'ditolak' | 'totalDiverifikasi' | 'pct';
  const [rekapSearch, setRekapSearch] = useState('');
  const [rekapSortKey, setRekapSortKey] = useState<RekapVerifSortKey>('totalDiverifikasi');
  const [rekapSortDir, setRekapSortDir] = useState<SortDirection>('desc');
  const toggleRekapSort = (key: RekapVerifSortKey) => {
    if (rekapSortKey === key) setRekapSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    else {
      setRekapSortKey(key);
      setRekapSortDir(key === 'name' ? 'asc' : 'desc');
    }
  };

  const sortedRekapRows = useMemo(() => {
    const q = rekapSearch.trim().toLowerCase();
    const filtered = q
      ? rekapRows.rows.filter(
          (r) =>
            r.name.toLowerCase().includes(q) ||
            r.roleLabel.toLowerCase().includes(q) ||
            (r.code || '').toLowerCase().includes(q)
        )
      : rekapRows.rows;
    return [...filtered].sort((a, b) => {
      const valOf = (r: (typeof rekapRows.rows)[number]): string | number => {
        if (rekapSortKey === 'pct') return r.laporanMasuk > 0 ? Math.round((r.totalDiverifikasi / r.laporanMasuk) * 100) : 0;
        return r[rekapSortKey];
      };
      return compareSortValues(valOf(a), valOf(b), rekapSortDir);
    });
  }, [rekapRows.rows, rekapSearch, rekapSortKey, rekapSortDir]);

  const rekapPagination = useTablePagination(sortedRekapRows, {
    defaultPageSize: 20,
    resetDeps: [selectedBulan, rekapSearch, rekapSortKey, rekapSortDir],
  });

  const totals = useMemo(() => {
    const sum = rekapRows.rows.reduce(
      (acc, r) => ({
        assigned: acc.assigned + r.assignedCount,
        masuk: acc.masuk + r.laporanMasuk,
        diterima: acc.diterima + r.diterima,
        ditolak: acc.ditolak + r.ditolak,
        diverifikasi: acc.diverifikasi + r.totalDiverifikasi,
      }),
      { assigned: 0, masuk: 0, diterima: 0, ditolak: 0, diverifikasi: 0 }
    );
    return {
      ...sum,
      pct: sum.masuk > 0 ? Math.round((sum.diverifikasi / sum.masuk) * 100) : 0,
    };
  }, [rekapRows.rows]);

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <BarChart3 className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            Rekap Kinerja Verifikator
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Pantau jumlah verifikator, distribusi Dai/Daiyah, laporan masuk, dan persentase penyelesaian verifikasi.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <div className="relative min-w-[200px]">
            <Search className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 opacity-50 pointer-events-none" />
            <input
              type="text"
              value={rekapSearch}
              onChange={(e) => setRekapSearch(e.target.value)}
              placeholder="Cari nama / kode verifikator..."
              className="input-field !min-h-0 h-9 pl-8 pr-3 text-xs w-full"
            />
          </div>
          <select
            value={selectedBulan}
            onChange={(e) => setSelectedBulan(e.target.value)}
            className="input-field !w-full sm:!w-auto !min-h-0 h-9 text-xs py-1.5 min-w-[175px]"
          >
            {availableMonths.map((m) => (
              <option key={m} value={m}>
                Periode: {m}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Jumlah Verifikator
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {rekapRows.rows.length}
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Laporan Masuk (Terverifikator)
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {totals.masuk}
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            Sudah Diverifikasi
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums text-emerald-600 dark:text-emerald-400">
            {totals.diverifikasi}
          </div>
        </div>
        <div className="surface-card p-3.5">
          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
            % Terverifikasi dari Masuk
          </div>
          <div className="text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {totals.pct}%
          </div>
        </div>
      </div>

      <div className="surface-card overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr
                className="border-b text-[11px] font-bold uppercase tracking-wider"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-muted)',
                }}
              >
                <th className="py-3 px-3 w-10 text-center">No</th>
                <SortableHeader label="Nama Verifikator" sortKey="name" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} className="py-3 px-3 min-w-[200px]" />
                <SortableHeader label="Dai Ditugaskan" sortKey="assignedCount" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} align="right" className="py-3 px-3" />
                <SortableHeader label="Laporan Masuk" sortKey="laporanMasuk" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} align="right" className="py-3 px-3" />
                <SortableHeader label="Diterima" sortKey="diterima" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} align="right" className="py-3 px-3" />
                <SortableHeader label="Ditolak" sortKey="ditolak" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} align="right" className="py-3 px-3" />
                <SortableHeader label="Total Diverifikasi" sortKey="totalDiverifikasi" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} align="right" className="py-3 px-3" />
                <SortableHeader label="% Diverifikasi (dari Masuk)" sortKey="pct" activeKey={rekapSortKey} direction={rekapSortDir} onToggle={toggleRekapSort} className="py-3 px-3 min-w-[180px]" />
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {rekapPagination.paginatedItems.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                    Belum ada pembagian verifikator maupun riwayat verifikasi pada periode {selectedBulan || '-'}.
                  </td>
                </tr>
              ) : (
                rekapPagination.paginatedItems.map((r, idx) => (
                  <tr key={`${r.id}-${idx}`}>
                    <td className="py-3 px-3 text-center tabular-nums" style={{ color: 'var(--text-muted)' }}>
                      {rekapPagination.startIndex + idx + 1}
                    </td>
                    <td className="py-3 px-3">
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {r.name}
                      </div>
                      <div className="text-[10px] flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
                        <span>{r.roleLabel}</span>
                        {r.code && (
                          <span className="font-mono-code font-bold px-1.5 rounded bg-black/5 dark:bg-white/10">
                            {r.code}
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="py-3 px-3 text-right font-semibold tabular-nums">{r.assignedCount}</td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums">{r.laporanMasuk}</td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums text-emerald-600 dark:text-emerald-400">
                      {r.diterima}
                    </td>
                    <td className="py-3 px-3 text-right font-bold tabular-nums text-red-600 dark:text-red-400">
                      {r.ditolak}
                    </td>
                    <td className="py-3 px-3 text-right font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                      {r.totalDiverifikasi}
                    </td>
                    <td className="py-3 px-3">
                      <div className="flex items-center gap-2">
                        <div
                          className="flex-1 h-2 rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all"
                            style={{
                              width: `${Math.min(100, r.pct)}%`,
                              backgroundColor:
                                r.pct >= 90 ? '#10b981' : r.pct >= 50 ? '#f59e0b' : '#ef4444',
                            }}
                          />
                        </div>
                        <span className="w-10 text-right font-extrabold tabular-nums">
                          {r.pct}%
                        </span>
                      </div>
                    </td>
                  </tr>
                ))
              )}

              {rekapRows.unassigned.count > 0 && (
                <tr style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
                  <td className="py-2.5 px-3 text-center">-</td>
                  <td className="py-2.5 px-3">
                    <span className="font-bold" style={{ color: 'var(--text-muted)' }}>
                      Dai Belum Dibagi ke Verifikator
                    </span>
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums">
                    {rekapRows.unassigned.count}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                    {rekapRows.unassigned.laporanMasuk}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-emerald-600">
                    {rekapRows.unassigned.diterima}
                  </td>
                  <td className="py-2.5 px-3 text-right font-semibold tabular-nums text-red-600">
                    {rekapRows.unassigned.ditolak}
                  </td>
                  <td className="py-2.5 px-3 text-right font-bold tabular-nums">
                    {rekapRows.unassigned.totalDiverifikasi}
                  </td>
                  <td className="py-2.5 px-3 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    {rekapRows.unassigned.menunggu} menunggu
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <TablePagination
          page={rekapPagination.page}
          totalPages={rekapPagination.totalPages}
          pageSize={rekapPagination.pageSize}
          totalItems={rekapPagination.totalItems}
          startIndex={rekapPagination.startIndex}
          endIndex={rekapPagination.endIndex}
          onPageChange={rekapPagination.setPage}
          onPageSizeChange={rekapPagination.setPageSize}
          itemLabel="verifikator"
        />
      </div>
    </div>
  );
};

/* ============================================================================
   MAIN EXPORT 3: PEMBAGIAN VERIFIKATOR (SUPER ADMIN ONLY)
   ============================================================================ */

interface PembagianVerifikatorPanelProps {
  allUsers: UserAccount[];
  admins?: AdminAccount[];
  currentUser: UserAccount;
  assignments: VerifikatorAssignment[];
  onAssignmentsSaved: (next: VerifikatorAssignment[]) => void;
  onToast: (msg: string) => void;
}

export const PembagianVerifikatorPanel: React.FC<PembagianVerifikatorPanelProps> = ({
  allUsers,
  admins = [],
  currentUser,
  assignments,
  onAssignmentsSaved,
  onToast,
}) => {
  const verifierAccounts = useMemo(() => {
    const byId = new Map<
      string,
      { id: string; nama: string; genderScope: 'L' | 'P' | 'ALL'; defaultCode: string }
    >();

    // 1. Utamakan daftar Admin terpisah (menu Admin -> Sheet 13_Admin)
    admins.forEach((a) => {
      if (!a.id) return;
      const key = a.id.trim().toUpperCase();
      byId.set(key, {
        id: a.id,
        nama: a.nama,
        genderScope: a.gender === 'P' ? 'P' : 'L',
        defaultCode: a.kodeVerifikator || '',
      });
    });

    // 2. Sertakan Super Admin / admin lama jika belum ada di daftar di atas
    allUsers.forEach((u) => {
      const roles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
      const isElevated =
        roles.includes('admin') ||
        roles.includes('admin_muslimah') ||
        roles.includes('super_admin');
      if (!isElevated) return;
      const key = u.id.trim().toUpperCase();
      if (byId.has(key)) return;
      const defaultScope: 'L' | 'P' | 'ALL' = roles.includes('admin_muslimah')
        ? 'P'
        : roles.includes('admin') && !roles.includes('super_admin')
          ? 'L'
          : 'ALL';
      byId.set(key, {
        id: u.id,
        nama: getCanonicalDaiName(u),
        genderScope: defaultScope,
        defaultCode: '',
      });
    });

    return Array.from(byId.values()).sort((a, b) => a.nama.localeCompare(b.nama, 'id'));
  }, [admins, allUsers]);

  const activeDais = useMemo(() => {
    return allUsers
      .filter((u) => {
        const roles = Array.isArray(u.roles) && u.roles.length > 0 ? u.roles : [u.role];
        const isDai = roles.includes('dai') || roles.includes('daiyah');
        return isDai && isActiveDaiStatus(u.statusKeaktifan);
      })
      .sort((a, b) => getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id'));
  }, [allUsers]);

  const [draft, setDraft] = useState<VerifikatorAssignment[]>([]);
  const [selectedVerifId, setSelectedVerifId] = useState<string>('');
  const [daiSearch, setDaiSearch] = useState<string>('');
  const [daiGenderFilter, setDaiGenderFilter] = useState<'all' | 'L' | 'P'>('all');
  const [daiWilayahFilter, setDaiWilayahFilter] = useState<string>('all');
  const [daiStatusFilter, setDaiStatusFilter] = useState<'all' | 'assigned_here' | 'unassigned'>('all');
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    const existingMap = new Map<string, VerifikatorAssignment>();
    assignments.forEach((a) => existingMap.set(a.adminUserId.toUpperCase(), a));

    const merged: VerifikatorAssignment[] = verifierAccounts.map((v) => {
      const ex = existingMap.get(v.id.toUpperCase());
      return {
        adminUserId: v.id,
        namaVerifikator: v.nama,
        genderScope: ex?.genderScope || v.genderScope,
        verifikatorCode: ex?.verifikatorCode || v.defaultCode || '',
        assignedDaiIds: Array.isArray(ex?.assignedDaiIds) ? [...ex.assignedDaiIds] : [],
      };
    });

    setDraft(merged);
    if (merged.length > 0 && !merged.some((m) => m.adminUserId === selectedVerifId)) {
      setSelectedVerifId(merged[0].adminUserId);
    }
  }, [assignments, verifierAccounts]);

  const activeDraft = useMemo(
    () => draft.find((d) => d.adminUserId === selectedVerifId) || null,
    [draft, selectedVerifId]
  );

  const daiOwnerMap = useMemo(() => {
    const map = new Map<string, VerifikatorAssignment>();
    draft.forEach((d) => {
      d.assignedDaiIds.forEach((id) => map.set(id.toUpperCase(), d));
    });
    return map;
  }, [draft]);

  const wilayahList = useMemo(() => {
    const set = new Set<string>();
    activeDais.forEach((u) => {
      const w = getUserWilayahKey(u);
      if (w) set.add(w);
    });
    return Array.from(set).sort((a, b) => compareWilayahNameByCode(a, b));
  }, [activeDais]);

  const visibleDais = useMemo(() => {
    const q = daiSearch.trim().toLowerCase();
    const mySet = new Set((activeDraft?.assignedDaiIds || []).map((x) => x.toUpperCase()));
    return activeDais.filter((u) => {
      if (daiGenderFilter !== 'all' && u.gender !== daiGenderFilter) return false;
      const w = getUserWilayahKey(u);
      if (daiWilayahFilter !== 'all' && w !== daiWilayahFilter) return false;
      const uid = u.id.toUpperCase();
      if (daiStatusFilter === 'assigned_here' && !mySet.has(uid)) return false;
      if (daiStatusFilter === 'unassigned' && daiOwnerMap.has(uid)) return false;
      if (q) {
        const hay = `${getCanonicalDaiName(u)} ${u.id} ${formatPenempatanLabel(u)}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [activeDais, daiSearch, daiGenderFilter, daiWilayahFilter, daiStatusFilter, activeDraft, daiOwnerMap]);

  const toggleDaiForActive = (daiId: string) => {
    if (!selectedVerifId) return;
    const upper = daiId.toUpperCase();
    setDraft((prev) =>
      prev.map((d) => {
        const hasHere = d.assignedDaiIds.some((x) => x.toUpperCase() === upper);
        if (d.adminUserId === selectedVerifId) {
          return {
            ...d,
            assignedDaiIds: hasHere
              ? d.assignedDaiIds.filter((x) => x.toUpperCase() !== upper)
              : [...d.assignedDaiIds, daiId],
          };
        }
        return hasHere
          ? { ...d, assignedDaiIds: d.assignedDaiIds.filter((x) => x.toUpperCase() !== upper) }
          : d;
      })
    );
  };

  const handleSelectAllVisible = () => {
    if (!selectedVerifId) return;
    const visibleUpperSet = new Set(visibleDais.map((u) => u.id.toUpperCase()));
    setDraft((prev) =>
      prev.map((d) => {
        if (d.adminUserId === selectedVerifId) {
          const existing = new Set(d.assignedDaiIds.map((x) => x.toUpperCase()));
          const additions = visibleDais
            .filter((u) => !existing.has(u.id.toUpperCase()))
            .map((u) => u.id);
          return { ...d, assignedDaiIds: [...d.assignedDaiIds, ...additions] };
        }
        return {
          ...d,
          assignedDaiIds: d.assignedDaiIds.filter((x) => !visibleUpperSet.has(x.toUpperCase())),
        };
      })
    );
  };

  const handleClearActive = () => {
    if (!selectedVerifId) return;
    setDraft((prev) =>
      prev.map((d) => (d.adminUserId === selectedVerifId ? { ...d, assignedDaiIds: [] } : d))
    );
  };

  const handleUpdateCode = (verifId: string, code: string) => {
    setDraft((prev) =>
      prev.map((d) => (d.adminUserId === verifId ? { ...d, verifikatorCode: code } : d))
    );
  };

  const handleSaveAll = async () => {
    setSaving(true);
    try {
      const res = await apiService.saveVerifikatorAssignments(draft, {
        actorId: currentUser.id,
        actorName: getCanonicalDaiName(currentUser),
      });
      if (!res.ok) {
        onToast(`Gagal menyimpan pembagian verifikator: ${res.error || 'Terjadi kendala.'}`);
        return;
      }
      onAssignmentsSaved(res.assignments || draft);
      onToast('Pembagian tugas verifikator berhasil disimpan.');
    } catch (err) {
      onToast(
        err instanceof Error
          ? `Gagal menyimpan pembagian verifikator: ${err.message}`
          : 'Gagal menyimpan pembagian verifikator.'
      );
    } finally {
      setSaving(false);
    }
  };

  const totalAssigned = useMemo(() => daiOwnerMap.size, [daiOwnerMap]);

  return (
    <div className="space-y-4">
      <div className="surface-card p-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-sm font-extrabold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
            <UserCog className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            Pembagian Verifikator Laporan Kinerja
          </h3>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Atur Dai/Daiyah binaan yang diverifikasi oleh masing-masing Admin &amp; Admin Muslimah. Sudah terbagi:{' '}
            <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
              {totalAssigned} / {activeDais.length}
            </strong>{' '}
            Dai/Daiyah aktif.
          </p>
        </div>
        <button
          type="button"
          disabled={saving}
          onClick={() => void handleSaveAll()}
          className="btn-primary text-xs"
        >
          {saving ? <RefreshCw className="h-3.5 w-3.5 animate-spin" /> : <Save className="h-3.5 w-3.5" />}
          {saving ? 'Menyimpan...' : 'Simpan Pembagian Verifikator'}
        </button>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Left: List of Verifikators */}
        <div className="lg:col-span-4 surface-card overflow-hidden">
          <div
            className="px-3.5 py-2.5 border-b text-xs font-bold"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            Daftar Admin / Verifikator ({draft.length})
          </div>
          <div className="divide-y max-h-[68vh] overflow-y-auto" style={{ borderColor: 'var(--border-subtle)' }}>
            {draft.map((v) => {
              const isSel = v.adminUserId === selectedVerifId;
              return (
                <div
                  key={v.adminUserId}
                  onClick={() => setSelectedVerifId(v.adminUserId)}
                  className="p-3 transition-colors cursor-pointer space-y-2"
                  style={{
                    backgroundColor: isSel ? 'var(--accent-soft)' : 'transparent',
                    borderLeft: isSel
                      ? '3px solid var(--accent-primary)'
                      : '3px solid transparent',
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {v.namaVerifikator}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {v.genderScope === 'P'
                          ? 'Admin Muslimah'
                          : v.genderScope === 'L'
                            ? 'Admin (Ikhwan)'
                            : 'Super Admin'}{' '}
                        · {v.adminUserId}
                      </div>
                    </div>
                    <span
                      className="rounded-full px-2 py-0.5 text-[11px] font-extrabold tabular-nums shrink-0"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      {v.assignedDaiIds.length} Dai
                    </span>
                  </div>
                  {isSel && (
                    <div className="flex items-center gap-2 pt-1" onClick={(e) => e.stopPropagation()}>
                      <label className="text-[10px] font-semibold shrink-0" style={{ color: 'var(--text-muted)' }}>
                        Kode Verifikator:
                      </label>
                      <input
                        type="text"
                        value={v.verifikatorCode || ''}
                        onChange={(e) => handleUpdateCode(v.adminUserId, e.target.value)}
                        placeholder="Misal: V-01"
                        className="input-field py-1 px-2 text-[11px] flex-1"
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>

        {/* Right: Multi-Select Dai Picker */}
        <div className="lg:col-span-8 surface-card p-4 space-y-3">
          {!activeDraft ? (
            <p className="text-xs text-center py-8" style={{ color: 'var(--text-muted)' }}>
              Pilih salah satu Admin / Verifikator di sebelah kiri.
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Dai/Daiyah untuk: {activeDraft.namaVerifikator}
                  </h4>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Terpilih <strong className="tabular-nums">{activeDraft.assignedDaiIds.length}</strong> Dai/Daiyah
                  </p>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleSelectAllVisible}
                    className="btn-secondary text-[11px] py-1.5 px-2.5"
                  >
                    <Check className="h-3 w-3" />
                    Pilih Semua Tampil ({visibleDais.length})
                  </button>
                  <button
                    type="button"
                    onClick={handleClearActive}
                    className="btn-secondary text-[11px] py-1.5 px-2.5 text-red-600"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-4 gap-2">
                <div className="relative sm:col-span-2">
                  <Search
                    className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                    style={{ color: 'var(--text-muted)' }}
                  />
                  <input
                    type="text"
                    value={daiSearch}
                    onChange={(e) => setDaiSearch(e.target.value)}
                    placeholder="Cari nama, ID, atau penempatan..."
                    className="input-field w-full pl-8 py-1.5 text-xs"
                  />
                </div>
                <select
                  value={daiWilayahFilter}
                  onChange={(e) => setDaiWilayahFilter(e.target.value)}
                  className="input-field py-1.5 text-xs"
                >
                  <option value="all">Semua Wilayah</option>
                  {wilayahList.map((w) => (
                    <option key={w} value={w}>
                      {w}
                    </option>
                  ))}
                </select>
                <div className="grid grid-cols-2 gap-1.5">
                  <select
                    value={daiGenderFilter}
                    onChange={(e) => setDaiGenderFilter(e.target.value as 'all' | 'L' | 'P')}
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="all">L &amp; P</option>
                    <option value="L">Ikhwan</option>
                    <option value="P">Akhwat</option>
                  </select>
                  <select
                    value={daiStatusFilter}
                    onChange={(e) =>
                      setDaiStatusFilter(e.target.value as 'all' | 'assigned_here' | 'unassigned')
                    }
                    className="input-field py-1.5 text-xs"
                  >
                    <option value="all">Semua</option>
                    <option value="assigned_here">Terpilih</option>
                    <option value="unassigned">Belum Dibagi</option>
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-[55vh] overflow-y-auto pr-1">
                {visibleDais.map((u) => {
                  const uidUpper = u.id.toUpperCase();
                  const owner = daiOwnerMap.get(uidUpper);
                  const checked = owner?.adminUserId === activeDraft.adminUserId;
                  const ownedByOther = owner && !checked;

                  return (
                    <label
                      key={u.id}
                      className="flex items-start gap-2.5 rounded-xl border p-2.5 cursor-pointer transition-colors"
                      style={{
                        borderColor: checked ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      }}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleDaiForActive(u.id)}
                        className="mt-0.5 h-4 w-4 rounded accent-emerald-600 cursor-pointer shrink-0"
                      />
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {getCanonicalDaiName(u)}
                        </div>
                        <div className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {u.id} · {formatPenempatanLabel(u)}
                        </div>
                        {ownedByOther && (
                          <div className="text-[10px] font-semibold text-amber-600 dark:text-amber-400 mt-0.5">
                            Saat ini di: {owner.namaVerifikator}
                          </div>
                        )}
                      </div>
                    </label>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   REUSABLE DAI STATUS & REJECTION ALERT CARD (FOR BERANDA & LAPORAN KINERJA)
   ============================================================================ */

interface DaiVerificationStatusCardProps {
  bulan: string;
  report: KinerjaReportRecord | null;
  status: KinerjaVerifikasiStatus;
  latestVerif: KinerjaVerifikasiRecord | null;
  previousVerif: KinerjaVerifikasiRecord | null;
  onActionClick?: () => void;
  actionLabel?: string;
}

export const DaiVerificationStatusCard: React.FC<DaiVerificationStatusCardProps> = ({
  bulan,
  report,
  status,
  latestVerif,
  previousVerif,
  onActionClick,
  actionLabel,
}) => {
  if (!bulan) return null;

  if (status === 'Ditolak') {
    return (
      <div
        className="rounded-2xl border-2 p-4 sm:p-5 space-y-3 shadow-sm"
        style={{
          borderColor: '#ef4444',
          backgroundColor: 'rgba(239,68,68,0.08)',
        }}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="h-10 w-10 rounded-xl bg-red-600 text-white flex items-center justify-center shrink-0">
              <AlertTriangle className="h-5 w-5" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-[11px] font-extrabold uppercase tracking-wider text-red-600 dark:text-red-400">
                  Catatan Penting · Perlu Segera Diperbaiki
                </span>
                {renderVerifikasiStatusBadge('Ditolak', true)}
              </div>
              <h4 className="text-sm sm:text-base font-extrabold mt-0.5" style={{ color: 'var(--text-primary)' }}>
                Laporan Kinerja Bulan {bulan} Ditolak / Perlu Revisi
              </h4>
              <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
                {report?.timestamp && (
                  <>
                    Masuk: <strong>{formatIndoDateTimeShort(report.timestamp)}</strong> ·{' '}
                  </>
                )}
                {latestVerif && (
                  <>
                    Diverifikasi oleh <strong>{latestVerif.nama_verifikator || latestVerif.id_verifikator}</strong> pada{' '}
                    <strong>{formatIndoDateTimeShort(latestVerif.timestamp)}</strong>
                  </>
                )}
              </p>
            </div>
          </div>

          {onActionClick && (
            <button
              type="button"
              onClick={onActionClick}
              className="inline-flex items-center gap-1.5 rounded-xl bg-red-600 hover:bg-red-700 text-white px-4 py-2 text-xs font-bold transition-colors cursor-pointer shrink-0"
            >
              <Sparkles className="h-3.5 w-3.5" />
              {actionLabel || 'Perbaiki Laporan Sekarang'}
            </button>
          )}
        </div>

        <div
          className="rounded-xl border px-3.5 py-2.5 text-xs leading-relaxed"
          style={{
            borderColor: 'rgba(239,68,68,0.35)',
            backgroundColor: 'var(--bg-surface)',
            color: 'var(--text-primary)',
          }}
        >
          <span className="text-[10px] font-extrabold uppercase text-red-600 dark:text-red-400 block mb-1">
            Catatan Verifikator:
          </span>
          {latestVerif?.catatan || 'Mohon periksa kembali kelengkapan laporan dan screenshot persetujuan pimpinan Anda.'}
        </div>
      </div>
    );
  }

  if (status === 'Diterima') {
    return (
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-3"
        style={{
          borderColor: 'rgba(16,185,129,0.45)',
          backgroundColor: 'rgba(16,185,129,0.07)',
        }}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="h-9 w-9 rounded-xl bg-emerald-600 text-white flex items-center justify-center shrink-0">
            <CheckCircle2 className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Laporan Kinerja Bulan {bulan} Telah Diterima
              </h4>
              {renderVerifikasiStatusBadge('Diterima', true)}
            </div>
            <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              {report?.timestamp && (
                <>
                  Masuk: <strong>{formatIndoDateTimeShort(report.timestamp)}</strong> ·{' '}
                </>
              )}
              {latestVerif && (
                <>
                  Diverifikasi oleh <strong>{latestVerif.nama_verifikator || latestVerif.id_verifikator}</strong> pada{' '}
                  <strong>{formatIndoDateTimeShort(latestVerif.timestamp)}</strong>
                </>
              )}
            </p>
            {latestVerif?.catatan && (
              <p
                className="mt-2 rounded-lg px-3 py-2 text-xs leading-relaxed border"
                style={{
                  borderColor: 'rgba(16,185,129,0.3)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                <span className="font-bold text-emerald-700 dark:text-emerald-400">Catatan Verifikator: </span>
                {latestVerif.catatan}
              </p>
            )}
          </div>
        </div>
        {onActionClick && (
          <button type="button" onClick={onActionClick} className="btn-secondary text-xs shrink-0">
            {actionLabel || 'Lihat Laporan'}
          </button>
        )}
      </div>
    );
  }

  if (status === 'Menunggu Verifikasi') {
    return (
      <div
        className="rounded-2xl border p-4 flex flex-wrap items-start justify-between gap-3"
        style={{
          borderColor: 'rgba(245,158,11,0.45)',
          backgroundColor: 'rgba(245,158,11,0.08)',
        }}
      >
        <div className="flex items-start gap-3 min-w-0 flex-1">
          <div className="h-9 w-9 rounded-xl bg-amber-500 text-white flex items-center justify-center shrink-0">
            <Clock className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h4 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                Laporan Kinerja Bulan {bulan} Sedang Menunggu Verifikasi
              </h4>
              {renderVerifikasiStatusBadge('Menunggu Verifikasi', true)}
            </div>
            <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
              Laporan Anda masuk pada <strong>{formatIndoDateTimeShort(report?.timestamp)}</strong> dan sedang dalam antrean pemeriksaan verifikator.
            </p>
            {previousVerif?.catatan && (
              <p className="text-[11px] mt-1" style={{ color: 'var(--text-secondary)' }}>
                Catatan verifikasi sebelumnya ({formatIndoDateTimeShort(previousVerif.timestamp)}): &ldquo;{previousVerif.catatan}&rdquo;
              </p>
            )}
          </div>
        </div>
        {onActionClick && (
          <button type="button" onClick={onActionClick} className="btn-secondary text-xs shrink-0">
            {actionLabel || 'Lihat / Perbarui'}
          </button>
        )}
      </div>
    );
  }

  // Belum Masuk
  return (
    <div
      className="rounded-2xl border p-4 flex flex-wrap items-center justify-between gap-3"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface)',
      }}
    >
      <div className="flex items-center gap-3 min-w-0">
        <div
          className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <FileText className="h-5 w-5" />
        </div>
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2">
            <h4 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Laporan Kinerja Bulan {bulan} Belum Masuk
            </h4>
            {renderVerifikasiStatusBadge('Belum Masuk', true)}
          </div>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Silakan isi dan kirimkan laporan kinerja bulanan Anda sesuai jadwal yang berlaku.
          </p>
        </div>
      </div>
      {onActionClick && (
        <button type="button" onClick={onActionClick} className="btn-primary text-xs shrink-0">
          {actionLabel || 'Isi Laporan Kinerja'}
        </button>
      )}
    </div>
  );
};
