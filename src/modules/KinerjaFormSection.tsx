import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  BookOpen,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Handshake,
  Image as ImageIcon,
  ListChecks,
  Lock,
  Megaphone,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SmartLoader } from '../components/SmartLoader';
import { apiService } from '../services/apiService';
import type {
  AuthRole,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaSavePayload,
  KinerjaVerifikasiRecord,
  UserAccount,
} from '../types/sapadai';
import { sanitizeWholeNumberText } from '../utils/formatters';
import {
  applyEditableTitleCase,
  buildHalaqahQuranRincian,
  buildHalaqahTarbiyahRincian,
  buildLajnahConfirmUrl,
  buildPimpinanWaMessage,
  buildPimpinanWaUrl,
  createRowUid,
  evaluateKinerjaSchedule,
  formatCountdownParts,
  formatIndoDateTimeShort,
  formatPenempatanLabel,
  getCanonicalDaiName,
  getEffectiveKisahSettings,
  isValidName,
  isValidWA,
  normalizeKinerjaWaInput,
  parseHalaqahQuranRincian,
  parseHalaqahTarbiyahRincian,
  parseIndoTimestampMs,
  parseKaryaRincian,
  parseSharingRincian,
  parseSilaRincian,
  readOriginalApprovalPhoto,
  resolveDaiMonthVerificationStatus,
  splitPhotoUrls,
  toDriveImagePreviewUrl,
  toTitleCasePreservingInnerCaps,
  type HalaqahQuranRow,
  type HalaqahTarbiyahRow,
  type KaryaRowItem,
  type SharingRowItem,
  type SilaRowItem,
} from '../utils/kinerjaHelpers';
import {
  clearKinerjaFormDraft,
  getLastActiveDraftMonth,
  loadKinerjaDraftPhotos,
  loadKinerjaFormDraft,
  saveKinerjaDraftPhotos,
  saveKinerjaFormDraft,
  type KinerjaFormDraftData,
} from '../utils/kinerjaDraftStorage';
import { renderVerifikasiStatusBadge } from './KinerjaVerifikasiModule';

interface KinerjaFormSectionProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  existingReports?: KinerjaReportRecord[];
  verifikasiList?: KinerjaVerifikasiRecord[];
  initData: KinerjaInitData | null;
  initLoading: boolean;
  onReloadInit: () => void;
  onReportSaved?: (record: KinerjaReportRecord) => void;
  onToast: (msg: string) => void;
}

type FormStep = 'month' | 'form' | 'success';

interface UploadedPhotoItem {
  name: string;
  base64: string;
  mimeType: string;
  size: number;
}

interface FieldErrorItem {
  fieldId: string;
  section: string;
  message: string;
  solution: string;
}

const FALLBACK_AMANAH = [
  'Pengurus DPW / DPD',
  'Pengurus MWC / MWRa',
  'Guru / Pengajar',
  'Lainnya',
];

function getDefaultCurrentMonthLabel(): string {
  const months = [
    'Januari',
    'Februari',
    'Maret',
    'April',
    'Mei',
    'Juni',
    'Juli',
    'Agustus',
    'September',
    'Oktober',
    'November',
    'Desember',
  ];
  const now = new Date();
  return `${months[now.getMonth()]} ${now.getFullYear()}`;
}

function formatBytesReadable(bytes?: number): string {
  if (!bytes || bytes <= 0) return 'Ukuran asli';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

const SectionHeading: React.FC<{
  stepNo: string;
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  rightSlot?: React.ReactNode;
}> = ({ stepNo, icon, title, subtitle, rightSlot }) => (
  <div
    className="flex flex-wrap items-start justify-between gap-3 pb-3.5 border-b"
    style={{ borderColor: 'var(--border-subtle)' }}
  >
    <div className="flex items-start gap-3 min-w-0">
      <div
        className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
        style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
      >
        {icon}
      </div>
      <div className="min-w-0">
        <div className="flex items-center gap-2">
          <span
            className="text-[10px] font-extrabold uppercase tracking-wider tabular-nums"
            style={{ color: 'var(--accent-primary)' }}
          >
            Bagian {stepNo}
          </span>
        </div>
        <h3 className="text-sm sm:text-base font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          {title}
        </h3>
        {subtitle && (
          <p className="text-xs mt-0.5 leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {subtitle}
          </p>
        )}
      </div>
    </div>
    {rightSlot && <div className="shrink-0">{rightSlot}</div>}
  </div>
);

const FieldErrorInline: React.FC<{ err?: FieldErrorItem }> = ({ err }) => {
  if (!err) return null;
  return (
    <div className="mt-1.5 rounded-lg border border-red-300 dark:border-red-800/80 bg-red-50/90 dark:bg-red-950/40 px-2.5 py-2 text-[11px] leading-relaxed text-red-700 dark:text-red-300">
      <div className="font-bold flex items-center gap-1.5">
        <AlertCircle className="h-3.5 w-3.5 shrink-0" />
        <span>{err.message}</span>
      </div>
      <div className="mt-0.5 opacity-95">
        <span className="font-semibold">Solusi:</span> {err.solution}
      </div>
    </div>
  );
};

export const KinerjaFormSection: React.FC<KinerjaFormSectionProps> = ({
  role,
  currentUser,
  allUsers,
  existingReports = [],
  verifikasiList = [],
  initData,
  initLoading,
  onReloadInit,
  onReportSaved,
  onToast,
}) => {
  const canonicalNamaDai = getCanonicalDaiName(currentUser);
  const isFemaleUser = currentUser.gender === 'P' || role === 'daiyah';
  const daiLabel = isFemaleUser ? 'Daiyah' : 'Dai';
  const murabbiLabel = isFemaleUser ? 'Murabbiyah' : 'Murabbi';
  const [step, setStep] = useState<FormStep>('month');
  const [selectedBulan, setSelectedBulan] = useState('');
  const [checkingHistory, setCheckingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [acceptedResubmitModalOpen, setAcceptedResubmitModalOpen] = useState(false);
  const [submitErrorMsg, setSubmitErrorMsg] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<Record<string, FieldErrorItem>>({});
  const [errorOrder, setErrorOrder] = useState<FieldErrorItem[]>([]);
  const [historyLoadedNotice, setHistoryLoadedNotice] = useState(false);
  const [karyaAutoFilledMeta, setKaryaAutoFilledMeta] = useState<{
    bulan: string;
    total: number;
  } | null>(null);

  // Uploaded / existing approval photos (memory-safe on iOS/Android, crisp screenshot quality)
  const [existingPhotoUrls, setExistingPhotoUrls] = useState<string[]>([]);
  const [brokenPreviewUrls, setBrokenPreviewUrls] = useState<Record<string, boolean>>({});
  const [uploadedFiles, setUploadedFiles] = useState<UploadedPhotoItem[]>([]);
  const [readingPhotos, setReadingPhotos] = useState(false);
  const [readingPhotoProgress, setReadingPhotoProgress] = useState('');
  const [draftRestoredAt, setDraftRestoredAt] = useState<number | null>(null);
  const [lastDraftSavedAt, setLastDraftSavedAt] = useState<number | null>(null);
  const draftHydratedRef = useRef<string>('');
  const suppressDraftSaveRef = useRef<boolean>(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Core form fields
  const [amanah, setAmanah] = useState('');
  const [karyaQuran, setKaryaQuran] = useState<KaryaRowItem[]>([]);
  const [karyaMurabbi, setKaryaMurabbi] = useState<KaryaRowItem[]>([]);
  const [karyaPengurus, setKaryaPengurus] = useState<KaryaRowItem[]>([]);
  const [karyaStiba, setKaryaStiba] = useState<KaryaRowItem[]>([]);
  const [karyaDai, setKaryaDai] = useState<KaryaRowItem[]>([]);

  // Direktori Nomor WA seluruh Dai/Daiyah Utusan terdaftar (untuk validasi real-time Karya Unggulan)
  const registeredDaiWaMap = useMemo(() => {
    const map = new Map<string, { id: string; nama: string }>();
    const addEntry = (waRaw?: string | null, idRaw?: string | null, namaRaw?: string | null) => {
      const norm = normalizeKinerjaWaInput(String(waRaw || ''));
      if (!norm || norm.length < 9) return;
      if (!map.has(norm)) {
        map.set(norm, {
          id: String(idRaw || '').trim().toUpperCase(),
          nama: String(namaRaw || '').trim() || String(idRaw || '').trim() || 'Dai Utusan',
        });
      }
    };

    // 1. Dari backend getKinerjaInit (mencakup seluruh Dai/Daiyah di 01_Akun_Dai, SDM, Profil)
    (initData?.registeredDaiWa || []).forEach((item) => {
      addEntry(item.wa, item.id, item.nama);
    });

    // 2. Dari daftar allUsers yang sudah dimuat di aplikasi
    (allUsers || []).forEach((u) => {
      const displayNama = getCanonicalDaiName(u);
      addEntry(u.whatsapp, u.id, displayNama);
    });

    // 3. Pastikan nomor WA pengguna yang sedang login juga selalu terdaftar
    addEntry(currentUser.whatsapp, currentUser.id, canonicalNamaDai);

    return map;
  }, [initData?.registeredDaiWa, allUsers, currentUser, canonicalNamaDai]);

  const findRegisteredDaiByWa = (rawWa: string): { id: string; nama: string } | null => {
    const norm = normalizeKinerjaWaInput(rawWa);
    if (!norm || norm.length < 9) return null;
    return registeredDaiWaMap.get(norm) || null;
  };

  const [waktuBerkantorJam, setWaktuBerkantorJam] = useState('');
  const [sharingRows, setSharingRows] = useState<SharingRowItem[]>([]);
  const [openSharingDropdownId, setOpenSharingDropdownId] = useState<string | null>(null);

  const [halaqahTarbiyah, setHalaqahTarbiyah] = useState<HalaqahTarbiyahRow[]>([]);
  const [halaqahQuran, setHalaqahQuran] = useState<HalaqahQuranRow[]>([]);

  const [khotbahJumat, setKhotbahJumat] = useState('');
  const [taklimTablig, setTaklimTablig] = useState('');

  const [silaInternal, setSilaInternal] = useState<SilaRowItem[]>([]);
  const [silaEksternal, setSilaEksternal] = useState<SilaRowItem[]>([]);

  const [kegiatanLainnya, setKegiatanLainnya] = useState('');
  const [ketidakhadiranTarbiyah, setKetidakhadiranTarbiyah] = useState('');

  // Evaluasi Pribadi, Tantangan Dakwah & Cerita Unik / Kisah Inspiratif
  const [evaluasiPribadi, setEvaluasiPribadi] = useState('');
  const [tantanganKategori, setTantanganKategori] = useState('');
  const [tantanganJudul, setTantanganJudul] = useState('');
  const [tantanganUraian, setTantanganUraian] = useState('');
  const [kisahKategori, setKisahKategori] = useState('');
  const [kisahJudul, setKisahJudul] = useState('');
  const [kisahUraian, setKisahUraian] = useState('');

  const kisahSettings = useMemo(
    () => getEffectiveKisahSettings(initData?.config),
    [initData?.config]
  );

  const tantanganCategoryOptions = useMemo(() => {
    const base = kisahSettings.kategoriTantangan;
    if (tantanganKategori && !base.includes(tantanganKategori)) {
      return [...base, tantanganKategori];
    }
    return base;
  }, [kisahSettings.kategoriTantangan, tantanganKategori]);

  const kisahCategoryOptions = useMemo(() => {
    const base = kisahSettings.kategoriKisah;
    if (kisahKategori && !base.includes(kisahKategori)) {
      return [...base, kisahKategori];
    }
    return base;
  }, [kisahSettings.kategoriKisah, kisahKategori]);

  // Submitted success summary
  const [lastSubmittedPayload, setLastSubmittedPayload] = useState<KinerjaSavePayload | null>(null);
  const [lastSubmittedUrls, setLastSubmittedUrls] = useState('');
  const [lastSubmittedId, setLastSubmittedId] = useState('');
  const [showMessagePreview, setShowMessagePreview] = useState(false);
  const [copiedPimpinanText, setCopiedPimpinanText] = useState(false);
  const [overrideWaPimpinan, setOverrideWaPimpinan] = useState('');

  // Countdown tick state (WITA)
  const [nowTickMs, setNowTickMs] = useState(() => Date.now());
  const serverOffsetMs = useMemo(() => {
    if (!initData?.serverTimeWita) return 0;
    const srv = new Date(initData.serverTimeWita).getTime();
    return Number.isNaN(srv) ? 0 : srv - Date.now();
  }, [initData?.serverTimeWita]);

  const scheduleEval = useMemo(
    () =>
      evaluateKinerjaSchedule(
        initData?.config,
        currentUser.id,
        role,
        nowTickMs + serverOffsetMs,
        currentUser.statusKeaktifan
      ),
    [initData?.config, currentUser.id, currentUser.statusKeaktifan, role, nowTickMs, serverOffsetMs]
  );

  const scheduleGate = useMemo(() => {
    if (scheduleEval.canSubmit) {
      return { state: 'BUKA' as const, targetMs: scheduleEval.countdownTargetMs };
    }
    if (scheduleEval.countdownDirection === 'opening' && scheduleEval.countdownTargetMs > 0) {
      return { state: 'TUNGGU' as const, targetMs: scheduleEval.countdownTargetMs };
    }
    return { state: 'TUTUP' as const, targetMs: 0 };
  }, [scheduleEval]);

  useEffect(() => {
    if (scheduleGate.state !== 'TUNGGU') return;
    const id = window.setInterval(() => setNowTickMs(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, [scheduleGate.state]);

  const activeMonths = useMemo(() => {
    if (initData?.bulan && initData.bulan.length > 0) return initData.bulan;
    return [getDefaultCurrentMonthLabel()];
  }, [initData?.bulan]);

  const amanahOptions = useMemo(() => {
    const base =
      initData?.amanah && initData.amanah.length > 0 ? initData.amanah : FALLBACK_AMANAH;
    if (amanah && !base.includes(amanah)) return [...base, amanah];
    return base;
  }, [initData?.amanah, amanah]);

  // Selectable Dai list for Sharing Inspirasi
  const daiDirectory = useMemo(() => {
    return allUsers
      .filter((u) => u.id && u.namaLengkap)
      .map((u) => ({
        id: u.id.trim(),
        nama: u.namaLengkap.trim(),
      }));
  }, [allUsers]);

  // Readonly identity & profile fields pulled directly from Profile
  const penempatanText = useMemo(() => formatPenempatanLabel(currentUser), [currentUser]);
  const marhalahVal = currentUser.profil?.marhalah || '';
  const namaMurabbiVal = currentUser.profil?.namaMurabbi || '';
  const waMurabbiVal = currentUser.profil?.waMurabbi || '';
  const namaPimpinanVal = currentUser.profil?.namaPimpinan || '';
  const jabatanPimpinanVal = currentUser.profil?.jabatanPimpinan || '';
  const waPimpinanVal = currentUser.profil?.waPimpinan || '';

  // Live Halaqah Calculations
  const c1Totals = useMemo(() => {
    let peserta = 0;
    let aktif = 0;
    halaqahTarbiyah.forEach((r) => {
      peserta += parseInt(r.peserta || '0', 10) || 0;
      aktif += parseInt(r.aktif || '0', 10) || 0;
    });
    return { halaqah: halaqahTarbiyah.length, peserta, aktif };
  }, [halaqahTarbiyah]);

  const c2Totals = useMemo(() => {
    let hD = 0,
      pD = 0,
      aD = 0,
      hT = 0,
      pT = 0,
      aT = 0;
    halaqahQuran.forEach((r) => {
      const p = parseInt(r.peserta || '0', 10) || 0;
      const a = parseInt(r.aktif || '0', 10) || 0;
      if (r.jenis === 'Dirosa') {
        hD++;
        pD += p;
        aD += a;
      } else if (r.jenis === 'Tahsin') {
        hT++;
        pT += p;
        aT += a;
      }
    });
    return {
      dirosaH: hD,
      dirosaP: pD,
      dirosaA: aD,
      tahsinH: hT,
      tahsinP: pT,
      tahsinA: aT,
      totalH: hD + hT,
      totalP: pD + pT,
      totalA: aD + aT,
    };
  }, [halaqahQuran]);

  const totalPhotoCount = existingPhotoUrls.length + uploadedFiles.length;

  const clearFieldError = (...fieldIds: string[]) => {
    setFieldErrors((prev) => {
      let changed = false;
      const next = { ...prev };
      fieldIds.forEach((id) => {
        if (next[id]) {
          delete next[id];
          changed = true;
        }
      });
      if (!changed) return prev;
      return next;
    });
    setErrorOrder((prev) => prev.filter((item) => !fieldIds.includes(item.fieldId)));
  };

  const smoothScrollToField = (fieldId: string) => {
    window.requestAnimationFrame(() => {
      const container = document.querySelector<HTMLElement>(`[data-field-id="${fieldId}"]`);
      if (!container) return;
      container.scrollIntoView({ behavior: 'smooth', block: 'center' });
      window.setTimeout(() => {
        const focusable = container.matches('input, select, textarea, button')
          ? container
          : container.querySelector<HTMLElement>('input:not([type="hidden"]), select, textarea, button');
        if (focusable && typeof focusable.focus === 'function') {
          try {
            focusable.focus({ preventScroll: true });
          } catch {
            focusable.focus();
          }
        }
      }, 340);
    });
  };

  const resetFormFields = () => {
    setExistingPhotoUrls([]);
    setBrokenPreviewUrls({});
    setUploadedFiles([]);
    setAmanah('');
    setKaryaQuran([]);
    setKaryaMurabbi([]);
    setKaryaPengurus([]);
    setKaryaStiba([]);
    setKaryaDai([]);
    setWaktuBerkantorJam('');
    setSharingRows([]);
    setHalaqahTarbiyah([]);
    setHalaqahQuran([]);
    setKhotbahJumat('');
    setTaklimTablig('');
    setSilaInternal([]);
    setSilaEksternal([]);
    setKegiatanLainnya('');
    setKetidakhadiranTarbiyah('');
    setEvaluasiPribadi('');
    setTantanganKategori('');
    setTantanganJudul('');
    setTantanganUraian('');
    setKisahKategori('');
    setKisahJudul('');
    setKisahUraian('');
    setSubmitErrorMsg(null);
    setFieldErrors({});
    setErrorOrder([]);
    setHistoryLoadedNotice(false);
    setKaryaAutoFilledMeta(null);
  };

  // Status verifikasi untuk bulan yang dipilih saat ini
  const selectedMonthExistingReport = useMemo(() => {
    if (!selectedBulan) return null;
    const matches = existingReports
      .filter(
        (r) =>
          String(r.id_pengguna || '').trim().toUpperCase() === currentUser.id.toUpperCase() &&
          String(r.bulan_laporan || '').trim().toLowerCase() === selectedBulan.trim().toLowerCase()
      )
      .sort((a, b) => parseIndoTimestampMs(b.timestamp) - parseIndoTimestampMs(a.timestamp));
    return matches[0] || null;
  }, [existingReports, currentUser.id, selectedBulan]);

  const selectedMonthVerif = useMemo(
    () =>
      resolveDaiMonthVerificationStatus(
        currentUser.id,
        selectedBulan,
        selectedMonthExistingReport,
        verifikasiList
      ),
    [currentUser.id, selectedBulan, selectedMonthExistingReport, verifikasiList]
  );

  const applyDraftToForm = (draft: KinerjaFormDraftData) => {
    setExistingPhotoUrls(Array.isArray(draft.existingPhotoUrls) ? draft.existingPhotoUrls : []);
    setBrokenPreviewUrls({});
    setAmanah(draft.amanah || '');
    setKaryaQuran(Array.isArray(draft.karyaQuran) ? draft.karyaQuran : []);
    setKaryaMurabbi(Array.isArray(draft.karyaMurabbi) ? draft.karyaMurabbi : []);
    setKaryaPengurus(Array.isArray(draft.karyaPengurus) ? draft.karyaPengurus : []);
    setKaryaStiba(Array.isArray(draft.karyaStiba) ? draft.karyaStiba : []);
    setKaryaDai(Array.isArray(draft.karyaDai) ? draft.karyaDai : []);
    setWaktuBerkantorJam(draft.waktuBerkantorJam || '');
    setSharingRows(Array.isArray(draft.sharingRows) ? draft.sharingRows : []);
    setHalaqahTarbiyah(Array.isArray(draft.halaqahTarbiyah) ? draft.halaqahTarbiyah : []);
    setHalaqahQuran(Array.isArray(draft.halaqahQuran) ? draft.halaqahQuran : []);
    setKhotbahJumat(draft.khotbahJumat || '');
    setTaklimTablig(draft.taklimTablig || '');
    setSilaInternal(Array.isArray(draft.silaInternal) ? draft.silaInternal : []);
    setSilaEksternal(Array.isArray(draft.silaEksternal) ? draft.silaEksternal : []);
    setKegiatanLainnya(draft.kegiatanLainnya || '');
    setKetidakhadiranTarbiyah(draft.ketidakhadiranTarbiyah || '');
    setEvaluasiPribadi(draft.evaluasiPribadi || '');
    setTantanganKategori(draft.tantanganKategori || '');
    setTantanganJudul(draft.tantanganJudul || '');
    setTantanganUraian(draft.tantanganUraian || '');
    setKisahKategori(draft.kisahKategori || '');
    setKisahJudul(draft.kisahJudul || '');
    setKisahUraian(draft.kisahUraian || '');
    setSubmitErrorMsg(null);
    setFieldErrors({});
    setErrorOrder([]);
    setHistoryLoadedNotice(false);
    setKaryaAutoFilledMeta(null);
    setDraftRestoredAt(draft.savedAt || Date.now());
  };

  // Pulihkan draf lokal secara otomatis saat halaman dibuka kembali (misalnya jika Safari iOS sempat memuat ulang tab)
  useEffect(() => {
    const uid = String(currentUser.id || '').trim().toUpperCase();
    if (!uid || draftHydratedRef.current === uid) return;
    draftHydratedRef.current = uid;
    const activeDraftMonth = getLastActiveDraftMonth(uid);
    if (!activeDraftMonth) return;
    const draft = loadKinerjaFormDraft(uid, activeDraftMonth);
    if (!draft) return;

    suppressDraftSaveRef.current = true;
    setSelectedBulan(draft.bulan);
    applyDraftToForm(draft);
    setStep('form');
    void loadKinerjaDraftPhotos(uid, draft.bulan).then((photos) => {
      if (photos.length > 0) {
        setUploadedFiles(photos);
      }
      suppressDraftSaveRef.current = false;
    });
  }, [currentUser.id]);

  // Pilih otomatis bulan jika hanya ada 1 bulan laporan aktif agar tombol Lanjut langsung siap diklik
  useEffect(() => {
    if (step === 'month' && !selectedBulan && activeMonths.length === 1 && activeMonths[0]) {
      setSelectedBulan(activeMonths[0]);
    }
  }, [step, selectedBulan, activeMonths]);

  // Auto-save seluruh isian teks & tabel ke draf lokal setiap kali pengguna mengetik (debounce 400ms)
  useEffect(() => {
    if (step !== 'form' || !selectedBulan || !currentUser.id || suppressDraftSaveRef.current) return;
    const timer = window.setTimeout(() => {
      const now = Date.now();
      saveKinerjaFormDraft({
        version: 1,
        userId: currentUser.id,
        bulan: selectedBulan,
        savedAt: now,
        existingPhotoUrls,
        amanah,
        karyaQuran,
        karyaMurabbi,
        karyaPengurus,
        karyaStiba,
        karyaDai,
        waktuBerkantorJam,
        sharingRows,
        halaqahTarbiyah,
        halaqahQuran,
        khotbahJumat,
        taklimTablig,
        silaInternal,
        silaEksternal,
        kegiatanLainnya,
        ketidakhadiranTarbiyah,
        evaluasiPribadi,
        tantanganKategori,
        tantanganJudul,
        tantanganUraian,
        kisahKategori,
        kisahJudul,
        kisahUraian,
      });
      setLastDraftSavedAt(now);
    }, 400);
    return () => window.clearTimeout(timer);
  }, [
    step,
    selectedBulan,
    currentUser.id,
    existingPhotoUrls,
    amanah,
    karyaQuran,
    karyaMurabbi,
    karyaPengurus,
    karyaStiba,
    karyaDai,
    waktuBerkantorJam,
    sharingRows,
    halaqahTarbiyah,
    halaqahQuran,
    khotbahJumat,
    taklimTablig,
    silaInternal,
    silaEksternal,
    kegiatanLainnya,
    ketidakhadiranTarbiyah,
    evaluasiPribadi,
    tantanganKategori,
    tantanganJudul,
    tantanganUraian,
    kisahKategori,
    kisahJudul,
    kisahUraian,
  ]);

  // Simpan lampiran foto sementara ke IndexedDB agar foto juga tidak hilang jika browser HP di-suspend
  useEffect(() => {
    if (step !== 'form' || !selectedBulan || !currentUser.id || suppressDraftSaveRef.current) return;
    void saveKinerjaDraftPhotos(currentUser.id, selectedBulan, uploadedFiles);
  }, [step, selectedBulan, currentUser.id, uploadedFiles]);

  const executeProceedMonth = async (ignoreLocalDraft = false) => {
    if (!selectedBulan) {
      onToast('Pilih bulan laporan terlebih dahulu.');
      return;
    }

    // Jika ada draf lokal yang belum terkirim untuk bulan ini, pulihkan langsung tanpa menghapus ketikan pengguna
    if (!ignoreLocalDraft) {
      const existingDraft = loadKinerjaFormDraft(currentUser.id, selectedBulan);
      if (existingDraft) {
        suppressDraftSaveRef.current = true;
        applyDraftToForm(existingDraft);
        const savedPhotos = await loadKinerjaDraftPhotos(currentUser.id, selectedBulan);
        setUploadedFiles(savedPhotos);
        suppressDraftSaveRef.current = false;
        setStep('form');
        onToast(`Draf isian bulan ${selectedBulan} berhasil dipulihkan otomatis.`);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
    }

    setCheckingHistory(true);
    setDraftRestoredAt(null);
    resetFormFields();
    try {
      const res = await apiService.checkKinerjaBulan(currentUser.id, selectedBulan);
      const userReportsSorted = existingReports
        .filter((r) => String(r.id_pengguna || '').trim().toUpperCase() === currentUser.id.toUpperCase())
        .sort((a, b) => parseIndoTimestampMs(b.timestamp) - parseIndoTimestampMs(a.timestamp));

      const localMatch =
        userReportsSorted.find(
          (r) => String(r.bulan_laporan || '').trim().toLowerCase() === selectedBulan.trim().toLowerCase()
        ) || null;

      const countKaryaInRecord = (rec?: Partial<KinerjaReportRecord> | null): number => {
        if (!rec) return 0;
        return (
          parseKaryaRincian(rec.a1_rincian).length +
          parseKaryaRincian(rec.a2_rincian).length +
          parseKaryaRincian(rec.a3_rincian).length +
          parseKaryaRincian(rec.a4_rincian).length +
          parseKaryaRincian(rec.a5_rincian).length
        );
      };

      const localLatestWithKarya =
        userReportsSorted.find((r) => countKaryaInRecord(r) > 0) || userReportsSorted[0] || null;

      const hist = (res.ok && res.found && res.data ? res.data : null) || localMatch;

      if (hist) {
        setHistoryLoadedNotice(true);
        setExistingPhotoUrls(splitPhotoUrls(hist.upload_persetujuan));
        setAmanah(String(hist.amanah || '').trim());
        setWaktuBerkantorJam(String(hist.waktu_berkantor_jam ?? ''));
        setKhotbahJumat(String(hist.khotbah_jumat ?? ''));
        setTaklimTablig(String(hist.taklim_tablig ?? ''));
        setKegiatanLainnya(String(hist.kegiatan_lainnya ?? ''));
        setKetidakhadiranTarbiyah(String(hist.ketidakhadiran_tarbiyah ?? ''));
        setEvaluasiPribadi(String(hist.evaluasi_pribadi ?? ''));
        setTantanganKategori(String(hist.tantangan_kategori ?? ''));
        setTantanganJudul(String(hist.tantangan_judul ?? ''));
        setTantanganUraian(String(hist.tantangan_uraian ?? ''));
        setKisahKategori(String(hist.kisah_kategori ?? ''));
        setKisahJudul(String(hist.kisah_judul ?? ''));
        setKisahUraian(String(hist.kisah_uraian ?? ''));

        setHalaqahTarbiyah(
          parseHalaqahTarbiyahRincian(
            hist.c1_rincian,
            hist.c1_halaqah,
            hist.c1_peserta,
            hist.c1_aktif
          )
        );
        setHalaqahQuran(
          parseHalaqahQuranRincian(hist.c2_rincian, {
            dirosaHalaqah: hist.c2_dirosa_halaqah,
            dirosaPeserta: hist.c2_dirosa_peserta,
            dirosaAktif: hist.c2_dirosa_aktif,
            tahsinHalaqah: hist.c2_tahsin_halaqah,
            tahsinPeserta: hist.c2_tahsin_peserta,
            tahsinAktif: hist.c2_tahsin_aktif,
          })
        );
        setSilaInternal(parseSilaRincian(hist.silaturahmi_internal_rincian));
        setSilaEksternal(parseSilaRincian(hist.silaturahmi_eksternal_rincian));
        setSharingRows(parseSharingRincian(hist.sharing_dai_rincian));
        onToast(`Data terakhir bulan ${selectedBulan} berhasil dimuat termasuk lampiran foto.`);
      }

      // Karya Unggulan (5 kategori): muat dari bulan ini jika ada isinya,
      // jika tidak (bulan baru), otomatis isi dari laporan terakhir yang memuat data Karya Unggulan
      const serverLatestKarya = res.ok && res.latest_karya ? res.latest_karya : null;
      const histKaryaCount = countKaryaInRecord(hist);
      const serverLatestCount = countKaryaInRecord(serverLatestKarya);
      const localLatestCount = countKaryaInRecord(localLatestWithKarya);

      let sourceKarya: Partial<KinerjaReportRecord> | null = null;
      let autoFilledSourceBulan = '';

      if (hist && histKaryaCount > 0) {
        sourceKarya = hist;
      } else if (serverLatestKarya && serverLatestCount > 0) {
        sourceKarya = serverLatestKarya;
        autoFilledSourceBulan =
          res.latest_karya_bulan || localLatestWithKarya?.bulan_laporan || 'laporan terakhir';
      } else if (localLatestWithKarya && localLatestCount > 0) {
        sourceKarya = localLatestWithKarya;
        autoFilledSourceBulan = localLatestWithKarya.bulan_laporan || 'laporan terakhir';
      } else if (hist) {
        sourceKarya = hist;
      }

      if (sourceKarya) {
        const p1 = parseKaryaRincian(sourceKarya.a1_rincian);
        const p2 = parseKaryaRincian(sourceKarya.a2_rincian);
        const p3 = parseKaryaRincian(sourceKarya.a3_rincian);
        const p4 = parseKaryaRincian(sourceKarya.a4_rincian);
        const p5 = parseKaryaRincian(sourceKarya.a5_rincian);
        setKaryaQuran(p1);
        setKaryaMurabbi(p2);
        setKaryaPengurus(p3);
        setKaryaStiba(p4);
        setKaryaDai(p5);
        const totalLoaded = p1.length + p2.length + p3.length + p4.length + p5.length;
        if (!hist && totalLoaded > 0) {
          setKaryaAutoFilledMeta({
            bulan: autoFilledSourceBulan || 'laporan terakhir',
            total: totalLoaded,
          });
          onToast(
            `${totalLoaded} data Karya Unggulan dari ${autoFilledSourceBulan || 'laporan terakhir'} terisi otomatis (tetap dapat diedit & ditambah).`
          );
        }
      }

      setStep('form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setCheckingHistory(false);
    }
  };

  const handleProceedMonth = async () => {
    if (!selectedBulan) {
      onToast('Pilih bulan laporan terlebih dahulu.');
      return;
    }
    if (selectedMonthVerif.status === 'Diterima') {
      setAcceptedResubmitModalOpen(true);
      return;
    }
    await executeProceedMonth();
  };

  // Memory-safe sequential photo upload for iOS Safari, Android & Desktop (max 5 total)
  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    const remainingSlots = Math.max(0, 5 - totalPhotoCount);
    if (files.length > remainingSlots) {
      onToast(
        `Maksimal 5 foto persetujuan (saat ini sudah ada ${totalPhotoCount} foto). Hapus sebagian jika ingin mengganti.`
      );
      e.target.value = '';
      return;
    }
    const oversized = files.find((f) => f.size > 20 * 1024 * 1024);
    if (oversized) {
      onToast(`Ukuran foto "${oversized.name}" melebihi 20 MB. Pilih berkas maksimal 20 MB.`);
      e.target.value = '';
      return;
    }
    setReadingPhotos(true);
    const loaded: UploadedPhotoItem[] = [];
    const failedNames: string[] = [];
    try {
      // Baca foto satu per satu (sekuensial) agar RAM Safari iOS / Android tidak melonjak & me-reload halaman
      for (let i = 0; i < files.length; i++) {
        setReadingPhotoProgress(
          files.length > 1 ? `Memproses foto ${i + 1}/${files.length}...` : 'Memproses foto...'
        );
        try {
          const item = await readOriginalApprovalPhoto(files[i]);
          loaded.push(item);
        } catch (err) {
          failedNames.push(
            err instanceof Error ? err.message : `Gagal memproses "${files[i].name}"`
          );
        }
      }
      if (loaded.length > 0) {
        setUploadedFiles((prev) =>
          [...prev, ...loaded].slice(0, Math.max(0, 5 - existingPhotoUrls.length))
        );
        clearFieldError('upload_persetujuan');
        onToast(`${loaded.length} foto persetujuan berhasil dilampirkan.`);
      }
      if (failedNames.length > 0) {
        onToast(failedNames[0]);
      }
    } finally {
      setReadingPhotos(false);
      setReadingPhotoProgress('');
      e.target.value = '';
    }
  };

  // Dynamic row adders with previous-row completeness & registered Dai WA check
  const addKaryaRow = (
    list: KaryaRowItem[],
    setter: React.Dispatch<React.SetStateAction<KaryaRowItem[]>>
  ) => {
    if (list.length > 0) {
      const last = list[list.length - 1];
      if (!last.nama.trim() || !last.wa.trim()) {
        onToast('Lengkapi Nama Lengkap dan Nomor WhatsApp pada baris sebelumnya terlebih dahulu.');
        return;
      }
      const daiConflict = findRegisteredDaiByWa(last.wa);
      if (daiConflict) {
        onToast(
          `Ditolak: Nomor WA pada baris sebelumnya terdaftar sebagai Dai/Daiyah Utusan (${daiConflict.nama}${daiConflict.id ? ` · ${daiConflict.id}` : ''}). Karya Unggulan tidak boleh memasukkan sesama Dai Utusan.`
        );
        return;
      }
    }
    setter((prev) => [...prev, { id: createRowUid(), nama: '', wa: '' }]);
  };

  const addSilaRow = (
    list: SilaRowItem[],
    setter: React.Dispatch<React.SetStateAction<SilaRowItem[]>>
  ) => {
    if (list.length > 0) {
      const last = list[list.length - 1];
      if (!last.nama.trim() || !last.hasil.trim()) {
        onToast('Lengkapi Nama Tokoh/Instansi dan Hasil pada baris sebelumnya terlebih dahulu.');
        return;
      }
    }
    setter((prev) => [...prev, { id: createRowUid(), nama: '', hasil: '' }]);
  };

  const addSharingRow = () => {
    if (sharingRows.length > 0) {
      const last = sharingRows[sharingRows.length - 1];
      if (!last.daiVal.includes(' - ') || !last.hasil.trim()) {
        onToast('Pilih nama Dai dari daftar dan isi Hasil Sharing pada baris sebelumnya terlebih dahulu.');
        return;
      }
    }
    setSharingRows((prev) => [
      ...prev,
      { id: createRowUid(), daiVal: '', daiDisplay: '', hasil: '' },
    ]);
  };

  const addHalaqahTarbRow = () => {
    if (halaqahTarbiyah.length > 0) {
      const last = halaqahTarbiyah[halaqahTarbiyah.length - 1];
      if (!last.peserta.trim() || !last.aktif.trim()) {
        onToast('Lengkapi jumlah peserta dan peserta aktif pada Halaqah sebelumnya terlebih dahulu.');
        return;
      }
    }
    setHalaqahTarbiyah((prev) => [...prev, { id: createRowUid(), peserta: '', aktif: '' }]);
  };

  const addHalaqahQuranRow = () => {
    if (halaqahQuran.length > 0) {
      const last = halaqahQuran[halaqahQuran.length - 1];
      if (!last.jenis || !last.peserta.trim() || !last.aktif.trim()) {
        onToast('Lengkapi jenis, peserta, dan peserta aktif pada Halaqah Quran sebelumnya terlebih dahulu.');
        return;
      }
    }
    setHalaqahQuran((prev) => [
      ...prev,
      { id: createRowUid(), jenis: '', peserta: '', aktif: '' },
    ]);
  };

  // Comprehensive field-level validation collecting ALL errors + actionable solutions
  const validateAndBuildPayload = (): {
    payload?: KinerjaSavePayload;
    errors: FieldErrorItem[];
  } => {
    const errors: FieldErrorItem[] = [];
    const addErr = (fieldId: string, section: string, message: string, solution: string) => {
      errors.push({ fieldId, section, message, solution });
    };

    // 1. Foto Persetujuan
    if (uploadedFiles.length === 0 && existingPhotoUrls.length === 0) {
      addErr(
        'upload_persetujuan',
        'Persetujuan Pimpinan',
        'Bukti screenshot persetujuan pimpinan belum dilampirkan.',
        'Klik tombol "Pilih Foto Persetujuan" lalu unggah minimal 1 foto tangkapan layar persetujuan pimpinan.'
      );
    }

    // 2. Amanah Struktural
    if (!amanah.trim()) {
      addErr(
        'amanah',
        'Identitas & Amanah',
        'Amanah Struktural belum dipilih.',
        'Buka pilihan "Amanah Struktural" dan pilih amanah yang paling sesuai dengan tugas Anda saat ini.'
      );
    }

    // 3. Karya Unggulan (5 kategori)
    const validateKaryaGroup = (rows: KaryaRowItem[], prefix: string, label: string) => {
      if (rows.length === 0) return { jml: 0, rincian: '-' };
      const lines: string[] = [];
      rows.forEach((r, idx) => {
        const n = r.nama.trim().toUpperCase();
        const w = normalizeKinerjaWaInput(r.wa);
        let rowOk = true;
        if (!isValidName(n)) {
          rowOk = false;
          addErr(
            `karya_${prefix}_${r.id}_nama`,
            `Karya Unggulan (${label})`,
            `Nama pada baris #${idx + 1} belum valid.`,
            'Tulis nama lengkap minimal 3 huruf tanpa angka dan bukan kata seperti "tidak ada" atau "kosong".'
          );
        }
        if (!isValidWA(w)) {
          rowOk = false;
          addErr(
            `karya_${prefix}_${r.id}_wa`,
            `Karya Unggulan (${label})`,
            `Nomor WhatsApp pada baris #${idx + 1} belum sesuai format.`,
            'Masukkan nomor WhatsApp aktif diawali 08... atau 628... (10–14 digit angka tanpa huruf).'
          );
        } else {
          const daiConflict = findRegisteredDaiByWa(w);
          if (daiConflict) {
            rowOk = false;
            addErr(
              `karya_${prefix}_${r.id}_wa`,
              `Karya Unggulan (${label})`,
              `Nomor WhatsApp pada baris #${idx + 1} terdaftar sebagai Dai/Daiyah Utusan (${daiConflict.nama}${daiConflict.id ? ` · ${daiConflict.id}` : ''}).`,
              'Karya Unggulan tidak boleh merupakan sesama Dai/Daiyah Utusan. Silakan ganti dengan nomor kader/binaan lokal atau hapus baris ini.'
            );
          }
        }
        if (rowOk) lines.push(`${n} - ${w}`);
      });
      return { jml: rows.length, rincian: lines.length > 0 ? lines.join('\n') : '-' };
    };

    const dQuran = validateKaryaGroup(karyaQuran, 'a1', 'Pengajar Al-Quran');
    const dMurabbi = validateKaryaGroup(
      karyaMurabbi,
      'a2',
      `${murabbiLabel} / Pra ${murabbiLabel}`
    );
    const dPengurus = validateKaryaGroup(karyaPengurus, 'a3', 'Pengurus / Pra Pengurus');
    const dStiba = validateKaryaGroup(karyaStiba, 'a4', 'Camaba STIBA');
    const dDai = validateKaryaGroup(karyaDai, 'a5', 'Camaba Sekolah Dai');

    // 4. Aktivitas Berkantor & Sharing
    if (!waktuBerkantorJam.trim()) {
      addErr(
        'waktu_berkantor_jam',
        'Aktivitas Berkantor',
        'Jumlah Jam Berkantor masih kosong.',
        'Isi total jam berkantor bulan ini dengan angka (tulis 0 jika belum ada aktivitas berkantor).'
      );
    }

    let sharingJml = 0;
    let sharingRincian = '-';
    if (sharingRows.length > 0) {
      const arr: string[] = [];
      sharingRows.forEach((r, idx) => {
        let rowOk = true;
        if (!r.daiVal.includes(' - ')) {
          rowOk = false;
          addErr(
            `sharing_${r.id}_dai`,
            'Sharing Inspirasi Dai',
            `Nama Dai pada baris #${idx + 1} belum dipilih dari daftar.`,
            'Ketik beberapa huruf nama Dai lalu KLIK salah satu nama dari daftar pilihan yang muncul.'
          );
        }
        if (r.hasil.trim().length < 10) {
          rowOk = false;
          addErr(
            `sharing_${r.id}_hasil`,
            'Sharing Inspirasi Dai',
            `Ringkasan hasil sharing baris #${idx + 1} terlalu singkat.`,
            'Tuliskan inti pembelajaran atau hasil sharing minimal 10 karakter (contoh: "Berbagi metode pembinaan halaqah remaja").'
          );
        }
        if (rowOk) arr.push(`${r.daiVal} - ${r.hasil.trim()}`);
      });
      sharingJml = arr.length;
      sharingRincian = arr.length > 0 ? arr.join('\n') : '-';
    }

    // 5. Halaqah Tarbiyah
    halaqahTarbiyah.forEach((r, idx) => {
      if (!r.peserta.trim()) {
        addErr(
          `tarb_${r.id}_peserta`,
          'Halaqah Tarbiyah',
          `Jumlah peserta Halaqah #${idx + 1} masih kosong.`,
          'Isi total jumlah peserta terdaftar pada Halaqah ini dengan angka.'
        );
      }
      if (!r.aktif.trim()) {
        addErr(
          `tarb_${r.id}_aktif`,
          'Halaqah Tarbiyah',
          `Jumlah peserta aktif Halaqah #${idx + 1} masih kosong.`,
          'Isi jumlah peserta yang aktif hadir bulan ini dengan angka (boleh 0).'
        );
      } else if (r.peserta.trim() && parseInt(r.aktif, 10) > parseInt(r.peserta, 10)) {
        addErr(
          `tarb_${r.id}_aktif`,
          'Halaqah Tarbiyah',
          `Peserta aktif Halaqah #${idx + 1} melebihi total peserta.`,
          `Pastikan angka Peserta Aktif tidak lebih besar dari Jumlah Peserta (${r.peserta}).`
        );
      }
    });

    // 5b. Halaqah Quran
    halaqahQuran.forEach((r, idx) => {
      if (!r.jenis) {
        addErr(
          `quran_${r.id}_jenis`,
          'Halaqah Quran',
          `Jenis Halaqah Quran #${idx + 1} belum dipilih.`,
          'Pilih kategori halaqah: Dirosa atau Tahsin.'
        );
      }
      if (!r.peserta.trim()) {
        addErr(
          `quran_${r.id}_peserta`,
          'Halaqah Quran',
          `Jumlah peserta Halaqah Quran #${idx + 1} masih kosong.`,
          'Isi total jumlah peserta Halaqah Quran ini dalam angka.'
        );
      }
      if (!r.aktif.trim()) {
        addErr(
          `quran_${r.id}_aktif`,
          'Halaqah Quran',
          `Jumlah peserta aktif Halaqah Quran #${idx + 1} masih kosong.`,
          'Isi jumlah peserta aktif bulan ini dalam angka (boleh 0).'
        );
      } else if (r.peserta.trim() && parseInt(r.aktif, 10) > parseInt(r.peserta, 10)) {
        addErr(
          `quran_${r.id}_aktif`,
          'Halaqah Quran',
          `Peserta aktif Halaqah Quran #${idx + 1} melebihi total peserta.`,
          `Kurangi angka Peserta Aktif agar maksimal sama dengan Jumlah Peserta (${r.peserta}).`
        );
      }
    });

    // 6. Dakwah Umum
    if (!khotbahJumat.trim()) {
      addErr(
        'khotbah_jumat',
        'Dakwah Umum',
        'Jumlah Khotbah Jumat masih kosong.',
        'Isi frekuensi Khotbah Jumat bulan ini (tulis 0 jika tidak ada, maksimal 5).'
      );
    }
    if (!taklimTablig.trim()) {
      addErr(
        'taklim_tablig',
        'Dakwah Umum',
        'Jumlah Taklim / Tablig Akbar masih kosong.',
        'Isi jumlah kegiatan Taklim atau Tablig Akbar bulan ini (tulis 0 jika tidak ada).'
      );
    }

    // 7. Silaturahmi
    const validateSilaGroup = (rows: SilaRowItem[], prefix: string, label: string) => {
      if (rows.length === 0) return { jml: 0, rincian: '-' };
      const lines: string[] = [];
      rows.forEach((r, idx) => {
        const n = r.nama.trim().toUpperCase();
        const h = r.hasil.trim();
        let rowOk = true;
        if (!isValidName(n)) {
          rowOk = false;
          addErr(
            `sila_${prefix}_${r.id}_nama`,
            `Silaturahmi ${label}`,
            `Nama tokoh/instansi baris #${idx + 1} belum valid.`,
            'Tuliskan nama tokoh atau instansi minimal 3 huruf tanpa angka.'
          );
        }
        if (h.length < 10) {
          rowOk = false;
          addErr(
            `sila_${prefix}_${r.id}_hasil`,
            `Silaturahmi ${label}`,
            `Hasil silaturahmi baris #${idx + 1} terlalu singkat.`,
            'Jelaskan hasil pertemuan minimal 10 karakter agar laporan mudah dievaluasi.'
          );
        }
        if (rowOk) lines.push(`${n} - ${h}`);
      });
      return { jml: rows.length, rincian: lines.length > 0 ? lines.join('\n') : '-' };
    };

    const dSilaIn = validateSilaGroup(silaInternal, 'in', 'Internal');
    const dSilaEx = validateSilaGroup(silaEksternal, 'ex', 'Eksternal');

    // 8. Ketidakhadiran Tarbiyah
    if (!ketidakhadiranTarbiyah.trim()) {
      addErr(
        'ketidakhadiran_tarbiyah',
        'Pembinaan & Tarbiyah',
        'Ketidakhadiran Tarbiyah masih kosong.',
        'Isi jumlah ketidakhadiran tarbiyah bulan ini (tulis 0 jika hadir penuh, maksimal 5).'
      );
    }

    // 9. Evaluasi Pribadi, Tantangan Dakwah & Cerita Unik / Kisah Inspiratif
    const minChars = kisahSettings.minUraianChars;
    const cleanEval = evaluasiPribadi.trim();
    if (!cleanEval || (minChars > 0 && cleanEval.length < minChars)) {
      addErr(
        'evaluasi_pribadi',
        'Evaluasi & Perbaikan Pribadi',
        cleanEval
          ? `Uraian evaluasi pribadi masih kurang dari ${minChars} karakter (saat ini ${cleanEval.length} karakter).`
          : 'Hal yang perlu dievaluasi dan diperbaiki secara pribadi belum diisi.',
        `Tuliskan refleksi evaluasi pribadi dalam bentuk paragraf minimal ${minChars > 0 ? minChars : 1} karakter.`
      );
    }

    if (!tantanganKategori.trim()) {
      addErr(
        'tantangan_kategori',
        'Tantangan Dakwah',
        'Kategori Tantangan Dakwah belum dipilih.',
        'Pilih salah satu kategori tantangan dakwah yang paling sesuai dari daftar.'
      );
    }
    const cleanTantJudul = tantanganJudul.trim();
    if (cleanTantJudul.length < 3) {
      addErr(
        'tantangan_judul',
        'Tantangan Dakwah',
        'Judul Tantangan Dakwah belum diisi dengan lengkap.',
        'Tuliskan judul singkat dan jelas untuk tantangan dakwah yang dihadapi.'
      );
    }
    const cleanTantUraian = tantanganUraian.trim();
    if (!cleanTantUraian || (minChars > 0 && cleanTantUraian.length < minChars)) {
      addErr(
        'tantangan_uraian',
        'Tantangan Dakwah',
        cleanTantUraian
          ? `Uraian tantangan dakwah kurang dari ${minChars} karakter (saat ini ${cleanTantUraian.length} karakter).`
          : 'Uraian Tantangan Dakwah belum diisi.',
        `Ceritakan uraian tantangan dakwah dalam bentuk paragraf minimal ${minChars > 0 ? minChars : 1} karakter.`
      );
    }

    if (!kisahKategori.trim()) {
      addErr(
        'kisah_kategori',
        'Cerita Unik / Kisah Inspiratif',
        'Kategori Cerita Unik atau Kisah Inspiratif belum dipilih.',
        'Pilih kategori cerita atau kisah inspiratif yang paling sesuai dari daftar.'
      );
    }
    const cleanKisahJudul = kisahJudul.trim();
    if (cleanKisahJudul.length < 3) {
      addErr(
        'kisah_judul',
        'Cerita Unik / Kisah Inspiratif',
        'Judul Cerita Unik atau Kisah Inspiratif belum diisi dengan lengkap.',
        'Tuliskan judul menarik dan jelas untuk cerita unik atau kisah inspiratif Anda.'
      );
    }
    const cleanKisahUraian = kisahUraian.trim();
    if (!cleanKisahUraian || (minChars > 0 && cleanKisahUraian.length < minChars)) {
      addErr(
        'kisah_uraian',
        'Cerita Unik / Kisah Inspiratif',
        cleanKisahUraian
          ? `Uraian kisah inspiratif kurang dari ${minChars} karakter (saat ini ${cleanKisahUraian.length} karakter).`
          : 'Uraian Cerita Unik atau Kisah Inspiratif belum diisi.',
        `Tuliskan uraian cerita unik atau kisah inspiratif dalam bentuk paragraf minimal ${minChars > 0 ? minChars : 1} karakter.`
      );
    }

    if (errors.length > 0) {
      return { errors };
    }

    const payload: KinerjaSavePayload = {
      id_pengguna: currentUser.id,
      nama_dai: canonicalNamaDai,
      bulan_laporan: selectedBulan,
      amanah: amanah.trim(),
      files: uploadedFiles,
      existing_file_urls: existingPhotoUrls.join('\n'),

      a1_jml: dQuran.jml,
      a1_rincian: dQuran.rincian,
      a2_jml: dMurabbi.jml,
      a2_rincian: dMurabbi.rincian,
      a3_jml: dPengurus.jml,
      a3_rincian: dPengurus.rincian,
      a4_jml: dStiba.jml,
      a4_rincian: dStiba.rincian,
      a5_jml: dDai.jml,
      a5_rincian: dDai.rincian,

      waktu_berkantor_jam: waktuBerkantorJam.trim(),
      sharing_dai_jml: sharingJml,
      sharing_dai_rincian: sharingRincian,

      c1_halaqah: c1Totals.halaqah,
      c1_peserta: c1Totals.peserta,
      c1_aktif: c1Totals.aktif,
      c1_rincian: buildHalaqahTarbiyahRincian(halaqahTarbiyah),

      c2_dirosa_halaqah: c2Totals.dirosaH,
      c2_dirosa_peserta: c2Totals.dirosaP,
      c2_dirosa_aktif: c2Totals.dirosaA,
      c2_tahsin_halaqah: c2Totals.tahsinH,
      c2_tahsin_peserta: c2Totals.tahsinP,
      c2_tahsin_aktif: c2Totals.tahsinA,
      c2_total_halaqah: c2Totals.totalH,
      c2_total_peserta: c2Totals.totalP,
      c2_total_aktif: c2Totals.totalA,
      c2_rincian: buildHalaqahQuranRincian(halaqahQuran),

      khotbah_jumat: khotbahJumat.trim(),
      taklim_tablig: taklimTablig.trim(),

      silaturahmi_internal_jml: dSilaIn.jml,
      silaturahmi_internal_rincian: dSilaIn.rincian,
      silaturahmi_eksternal_jml: dSilaEx.jml,
      silaturahmi_eksternal_rincian: dSilaEx.rincian,

      kegiatan_lainnya: kegiatanLainnya.trim(),
      marhalah: marhalahVal,
      nama_murabbi: namaMurabbiVal,
      wa_murabbi: waMurabbiVal,
      ketidakhadiran_tarbiyah: ketidakhadiranTarbiyah.trim(),
      nama_pimpinan: namaPimpinanVal,
      jabatan_pimpinan: jabatanPimpinanVal,
      wa_pimpinan: waPimpinanVal,

      evaluasi_pribadi: cleanEval,
      tantangan_kategori: tantanganKategori.trim(),
      tantangan_judul: cleanTantJudul,
      tantangan_uraian: cleanTantUraian,
      kisah_kategori: kisahKategori.trim(),
      kisah_judul: cleanKisahJudul,
      kisah_uraian: cleanKisahUraian,
    };

    return { payload, errors: [] };
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitErrorMsg(null);
    const check = validateAndBuildPayload();
    if (check.errors.length > 0) {
      const map: Record<string, FieldErrorItem> = {};
      check.errors.forEach((err) => {
        if (!map[err.fieldId]) map[err.fieldId] = err;
      });
      setFieldErrors(map);
      setErrorOrder(check.errors);
      const first = check.errors[0];
      onToast(`Periksa ${first.section}: ${first.message} ${first.solution}`);
      smoothScrollToField(first.fieldId);
      return;
    }
    setFieldErrors({});
    setErrorOrder([]);
    setConfirmModalOpen(true);
  };

  const handleConfirmSave = async () => {
    const check = validateAndBuildPayload();
    if (!check.payload) {
      setConfirmModalOpen(false);
      const map: Record<string, FieldErrorItem> = {};
      check.errors.forEach((err) => {
        if (!map[err.fieldId]) map[err.fieldId] = err;
      });
      setFieldErrors(map);
      setErrorOrder(check.errors);
      if (check.errors[0]) smoothScrollToField(check.errors[0].fieldId);
      return;
    }
    setSaving(true);
    try {
      const res = await apiService.saveKinerjaLaporan(check.payload);
      if (!res.ok) {
        setConfirmModalOpen(false);
        const errText =
          res.error || 'Laporan belum berhasil disimpan. Silakan periksa koneksi internet lalu coba kembali.';
        setSubmitErrorMsg(errText);
        onToast(errText);
        window.scrollTo({ top: 0, behavior: 'smooth' });
        return;
      }
      setConfirmModalOpen(false);
      setLastSubmittedPayload(check.payload);
      setLastSubmittedUrls(res.upload_persetujuan || check.payload.existing_file_urls || '');
      setLastSubmittedId(res.id_laporan || '');
      setOverrideWaPimpinan(check.payload.wa_pimpinan || '');
      if (res.record && onReportSaved) {
        onReportSaved(res.record);
      }
      clearKinerjaFormDraft(currentUser.id, selectedBulan);
      setDraftRestoredAt(null);
      setLastDraftSavedAt(null);
      setStep('success');
      onToast(res.message || `Laporan bulan ${selectedBulan} berhasil dikirim.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

  const invalidClass = (fieldId: string) =>
    fieldErrors[fieldId]
      ? ' !border-red-500 !bg-red-50/70 dark:!bg-red-950/30 ring-2 ring-red-500/20'
      : '';

  // --- GATE 1: CLOSED (No Upcoming Window) ---
  if (scheduleGate.state === 'TUTUP') {
    return (
      <div className="surface-card p-8 sm:p-10 max-w-lg mx-auto text-center space-y-4">
        <div
          className="mx-auto h-14 w-14 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}
        >
          <Lock className="h-7 w-7" />
        </div>
        <h2 className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
          {scheduleEval.headline}
        </h2>
        <p className="text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          {scheduleEval.subtext} (ID Anda: <strong className="font-mono">{currentUser.id}</strong>)
        </p>
        <button
          type="button"
          onClick={onReloadInit}
          className="inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>Cek Ulang Jadwal</span>
        </button>
      </div>
    );
  }

  // --- GATE 2: CLOSED / WAITING WITH COUNTDOWN WITA ---
  if (scheduleGate.state === 'TUNGGU') {
    const sisaMs = Math.max(0, scheduleGate.targetMs - (nowTickMs + serverOffsetMs));
    const cd = formatCountdownParts(sisaMs);

    return (
      <div className="surface-card p-8 sm:p-10 max-w-lg mx-auto text-center space-y-5">
        <div
          className="mx-auto h-14 w-14 rounded-2xl flex items-center justify-center"
          style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
        >
          <Clock className="h-7 w-7" />
        </div>
        <div>
          <span
            className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-lg mb-2"
            style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}
          >
            {scheduleEval.activeScheduleLabel}
          </span>
          <h2 className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
            {scheduleEval.headline}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {scheduleEval.subtext}
          </p>
          <p className="mt-1 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            {scheduleEval.durationLabel} · {scheduleEval.rangeLabel}
          </p>
        </div>

        {sisaMs > 0 ? (
          <div className="flex justify-center gap-2.5 sm:gap-3">
            {[
              { val: cd.days, lbl: 'Hari' },
              { val: cd.hours, lbl: 'Jam' },
              { val: cd.minutes, lbl: 'Menit' },
              { val: cd.seconds, lbl: 'Detik' },
            ].map((u) => (
              <div
                key={u.lbl}
                className="surface-muted rounded-xl px-3.5 py-3 min-w-[64px] border"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                <div
                  className="text-2xl font-extrabold tabular-nums"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {String(u.val).padStart(2, '0')}
                </div>
                <div
                  className="text-[10px] font-semibold uppercase tracking-wider mt-1"
                  style={{ color: 'var(--text-muted)' }}
                >
                  {u.lbl}
                </div>
              </div>
            ))}
          </div>
        ) : (
          <div className="space-y-3">
            <p className="text-sm font-bold" style={{ color: 'var(--accent-primary)' }}>
              Waktu pengisian telah tiba!
            </p>
            <button
              type="button"
              onClick={onReloadInit}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-semibold cursor-pointer"
            >
              <RefreshCw className="h-4 w-4" />
              <span>Buka Formulir Sekarang</span>
            </button>
          </div>
        )}
      </div>
    );
  }

  // --- STEP 3: SUCCESS PAGE WITH 2 CLEAN CONFIRMATION BUTTONS (NO SUBTEXT) ---
  if (step === 'success' && lastSubmittedPayload) {
    const lajnahBtnLabel =
      initData?.config?.nama_tombol_sukses?.trim() || 'Konfirmasi ke Lajnah Dai';
    const lajnahHref = buildLajnahConfirmUrl(initData?.config, {
      namaDai: lastSubmittedPayload.nama_dai,
      daiId: lastSubmittedPayload.id_pengguna,
      bulan: lastSubmittedPayload.bulan_laporan,
      penempatan: penempatanText,
    });

    const pimpinanBtnLabel =
      initData?.config?.nama_tombol_pimpinan?.trim() || 'Konfirmasi ke Pimpinan';
    const showPimpinanBtn = initData?.config?.pimpinan_tampilkan_tombol !== false;
    const pimpinanMessage = buildPimpinanWaMessage(
      lastSubmittedPayload,
      penempatanText,
      lastSubmittedUrls,
      initData?.config?.pimpinan_catatan_tambahan
    );
    const effectivePimpinanWa = overrideWaPimpinan.trim() || lastSubmittedPayload.wa_pimpinan || '';
    const pimpinanHref = buildPimpinanWaUrl(effectivePimpinanWa, pimpinanMessage);

    const handleCopyPimpinanMessage = async () => {
      try {
        await navigator.clipboard.writeText(pimpinanMessage);
        setCopiedPimpinanText(true);
        onToast('Teks lengkap laporan kinerja berhasil disalin.');
        window.setTimeout(() => setCopiedPimpinanText(false), 2200);
      } catch {
        onToast('Gagal menyalin teks otomatis.');
      }
    };

    return (
      <div className="surface-card p-6 sm:p-8 max-w-2xl mx-auto space-y-6">
        <div className="text-center space-y-2">
          <div
            className="mx-auto h-16 w-16 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h2 className="text-2xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
            Alhamdulillah!
          </h2>
          <p className="text-sm" style={{ color: 'var(--text-secondary)' }}>
            Laporan kinerja bulan <strong>{lastSubmittedPayload.bulan_laporan}</strong> berhasil
            dikirim dan tersimpan dengan aman.
          </p>
          {lastSubmittedId && (
            <p className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
              Nomor Laporan: {lastSubmittedId}
            </p>
          )}
        </div>

        {/* 2 Clean Confirmation Buttons — NO subtext underneath */}
        <div
          className={`grid grid-cols-1 ${showPimpinanBtn ? 'sm:grid-cols-2' : ''} gap-3 pt-1`}
        >
          <a
            href={lajnahHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary flex items-center justify-center gap-2 rounded-xl px-5 py-4 text-sm font-bold text-center shadow-sm hover:opacity-95 transition-opacity"
          >
            <MessageCircle className="h-4 w-4 shrink-0" />
            <span>{lajnahBtnLabel}</span>
          </a>

          {showPimpinanBtn &&
            (pimpinanHref ? (
              <a
                href={pimpinanHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-center gap-2 rounded-xl px-5 py-4 text-sm font-bold text-center border-2 transition-opacity hover:opacity-95"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <Send className="h-4 w-4 shrink-0" />
                <span>{pimpinanBtnLabel}</span>
              </a>
            ) : (
              <div
                className="rounded-xl border p-3.5 space-y-2 text-left"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <p className="text-xs font-bold text-amber-700 dark:text-amber-400">
                  Nomor WA Pimpinan belum terisi di Profil Dai
                </p>
                <input
                  type="text"
                  inputMode="numeric"
                  value={overrideWaPimpinan}
                  onChange={(e) => setOverrideWaPimpinan(normalizeKinerjaWaInput(e.target.value))}
                  placeholder="Masukkan WA Pimpinan (628...)"
                  className="input-field w-full px-3 py-2 text-xs"
                />
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Isi nomor WA di atas untuk langsung membuka tombol Konfirmasi ke Pimpinan, atau
                  lengkapi di menu <strong>Profil Dai</strong>.
                </p>
              </div>
            ))}
        </div>

        {/* Preview & Copy Full Pimpinan Message */}
        <div
          className="rounded-xl border p-4 space-y-3"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
          }}
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Ringkasan Teks Laporan untuk Pimpinan
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Daftar lengkap seluruh isian laporan kinerja bulan {lastSubmittedPayload.bulan_laporan}.
              </div>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyPimpinanMessage}
                className="inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface)',
                  color: 'var(--text-primary)',
                }}
              >
                {copiedPimpinanText ? (
                  <Check className="h-3.5 w-3.5 text-emerald-600" />
                ) : (
                  <Copy className="h-3.5 w-3.5" />
                )}
                <span>{copiedPimpinanText ? 'Tersalin' : 'Salin Teks'}</span>
              </button>
              <button
                type="button"
                onClick={() => setShowMessagePreview((v) => !v)}
                className="text-xs font-semibold underline cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                {showMessagePreview ? 'Sembunyikan' : 'Lihat Pratinjau'}
              </button>
            </div>
          </div>

          {showMessagePreview && (
            <pre
              className="whitespace-pre-wrap text-[11px] font-mono-code p-3.5 rounded-lg border max-h-72 overflow-y-auto leading-relaxed"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-primary)',
              }}
            >
              {pimpinanMessage}
            </pre>
          )}
        </div>

        <div className="flex justify-center pt-1">
          <button
            type="button"
            onClick={() => {
              setStep('month');
              setShowMessagePreview(false);
            }}
            className="inline-flex items-center gap-2 rounded-xl border px-4 py-2.5 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Isi / Perbarui Laporan Bulan Lain</span>
          </button>
        </div>
      </div>
    );
  }

  // --- STEP 1: PILIH BULAN LAPORAN ---
  if (step === 'month') {
    return (
      <>
        <div className="surface-card p-6 sm:p-8 max-w-lg mx-auto text-center space-y-5">
          <div
            className="mx-auto h-14 w-14 rounded-2xl flex items-center justify-center"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <Calendar className="h-7 w-7" />
          </div>
          <div>
            <h2 className="text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Pilih Bulan Laporan
            </h2>
            <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
              Tentukan bulan laporan kinerja yang ingin diisi atau diperbarui untuk{' '}
              <strong>{canonicalNamaDai}</strong>.
            </p>
          </div>

          <div className="text-left space-y-1.5">
            <label className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              Bulan Laporan Aktif
            </label>
            <select
              value={selectedBulan}
              onChange={(e) => setSelectedBulan(e.target.value)}
              disabled={checkingHistory || (initLoading && activeMonths.length === 0)}
              className="input-field w-full px-4 py-3 text-sm font-semibold text-center"
            >
              <option value="">
                {initLoading && activeMonths.length === 0
                  ? '-- Memuat Daftar Bulan --'
                  : '-- Pilih Bulan Laporan --'}
              </option>
              {activeMonths.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          {selectedBulan && (
            <div
              className="rounded-xl border px-3.5 py-2.5 text-left text-xs space-y-1"
              style={{
                borderColor:
                  selectedMonthVerif.status === 'Ditolak'
                    ? 'rgba(239,68,68,0.45)'
                    : selectedMonthVerif.status === 'Diterima'
                      ? 'rgba(16,185,129,0.45)'
                      : 'var(--border-subtle)',
                backgroundColor:
                  selectedMonthVerif.status === 'Ditolak'
                    ? 'rgba(239,68,68,0.08)'
                    : selectedMonthVerif.status === 'Diterima'
                      ? 'rgba(16,185,129,0.08)'
                      : 'var(--bg-surface-muted)',
              }}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Status Bulan {selectedBulan}:
                </span>
                {renderVerifikasiStatusBadge(selectedMonthVerif.status, true)}
              </div>
              {(selectedMonthExistingReport?.timestamp || selectedMonthVerif.latestVerif?.timestamp) && (
                <div className="flex flex-wrap items-center gap-x-3 gap-y-0.5 text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  {selectedMonthExistingReport?.timestamp && (
                    <span>Masuk: {formatIndoDateTimeShort(selectedMonthExistingReport.timestamp)}</span>
                  )}
                  {selectedMonthVerif.latestVerif?.timestamp && (
                    <span>
                      Diverifikasi: {formatIndoDateTimeShort(selectedMonthVerif.latestVerif.timestamp)}
                      {selectedMonthVerif.latestVerif.nama_verifikator
                        ? ` (${selectedMonthVerif.latestVerif.nama_verifikator})`
                        : ''}
                    </span>
                  )}
                </div>
              )}
              {selectedMonthVerif.latestVerif?.catatan && (
                <p className="text-[11px] leading-snug pt-0.5" style={{ color: 'var(--text-primary)' }}>
                  <strong>Catatan Verifikator:</strong> {selectedMonthVerif.latestVerif.catatan}
                </p>
              )}
            </div>
          )}

          {(initLoading || checkingHistory) && (
            <div
              className="rounded-xl border px-4 py-3 flex items-center justify-center"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <SmartLoader
                size="sm"
                inline
                context={checkingHistory ? 'kinerja-history' : 'kinerja-init'}
                label={
                  checkingHistory
                    ? `Memuat data bulan ${selectedBulan} & Karya Unggulan terakhir...`
                    : 'Memuat daftar bulan & jadwal laporan...'
                }
              />
            </div>
          )}

          <button
            type="button"
            onClick={handleProceedMonth}
            disabled={!selectedBulan || checkingHistory || (initLoading && activeMonths.length === 0)}
            className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
          >
            {checkingHistory ? (
              <SmartLoader size="xs" inline tone="inherit" context="kinerja-check-history" label="Memuat Data Bulan Ini..." />
            ) : (
              <>
                <span>
                  {selectedMonthVerif.status === 'Ditolak'
                    ? 'Perbaiki Laporan Bulan Ini'
                    : selectedMonthVerif.status === 'Diterima'
                      ? 'Isi Ulang / Perbarui Laporan'
                      : 'Lanjut ke Formulir'}
                </span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>
        </div>

        {/* Konfirmasi Khusus Jika Laporan Bulan Ini Sudah Berstatus DITERIMA */}
        <AppModal
          open={acceptedResubmitModalOpen}
          onClose={() => setAcceptedResubmitModalOpen(false)}
          title="Konfirmasi Pengisian Ulang Laporan"
          subtitle={`Bulan ${selectedBulan} · Status Saat Ini: Diterima`}
          maxWidthClass="max-w-md"
          footer={
            <>
              <button
                type="button"
                onClick={() => setAcceptedResubmitModalOpen(false)}
                className="btn-secondary text-xs"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={() => {
                  setAcceptedResubmitModalOpen(false);
                  void executeProceedMonth();
                }}
                className="btn-primary text-xs"
              >
                Ya, Tetap Isi Ulang
              </button>
            </>
          }
        >
          <div className="space-y-3 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            <div
              className="rounded-xl border p-3 flex items-start gap-2.5"
              style={{
                borderColor: 'rgba(245,158,11,0.45)',
                backgroundColor: 'rgba(245,158,11,0.1)',
                color: 'var(--text-primary)',
              }}
            >
              <AlertCircle className="h-4 w-4 text-amber-600 shrink-0 mt-0.5" />
              <p>
                Laporan kinerja Anda untuk bulan <strong>{selectedBulan}</strong> sudah{' '}
                <strong className="text-emerald-700 dark:text-emerald-400">Diterima</strong> oleh verifikator.
              </p>
            </div>
            <p>
              Apabila Anda tetap melanjutkan dan mengirim ulang laporan untuk bulan ini, maka status laporan Anda akan{' '}
              <strong>berubah kembali menjadi Menunggu Verifikasi</strong> untuk diperiksa ulang.
            </p>
            <p className="font-semibold" style={{ color: 'var(--text-primary)' }}>
              Apakah Anda yakin tetap ingin mengisi ulang laporan bulan {selectedBulan}?
            </p>
          </div>
        </AppModal>
      </>
    );
  }

  // --- STEP 2: THEME-NATIVE ELEVATED PERFORMANCE REPORT FORM (FULL WIDTH 98%) ---
  return (
    <div className="space-y-5 w-full">
      {/* Contextual Header Card */}
      <div className="surface-card p-5 sm:p-6 space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="space-y-1">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className="text-[11px] font-extrabold uppercase tracking-wider px-2.5 py-0.5 rounded-lg"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                {selectedBulan}
              </span>
              {historyLoadedNotice && (
                <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2.5 py-0.5 rounded-lg bg-emerald-500/15 text-emerald-700 dark:text-emerald-300">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Mode Pembaruan Data Terakhir
                </span>
              )}
              {selectedMonthVerif.status !== 'Belum Masuk' &&
                renderVerifikasiStatusBadge(selectedMonthVerif.status, true)}
            </div>
            <h2 className="text-lg sm:text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Ahlan wa sahlan, {canonicalNamaDai}
            </h2>
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
              <span>
                ID: <strong className="font-mono-code">{currentUser.id}</strong>
              </span>
              <span>
                Penempatan: <strong>{penempatanText}</strong>
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setStep('month')}
            className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer self-start sm:self-center shrink-0 hover:opacity-85"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
              color: 'var(--text-primary)',
            }}
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span>Ganti Bulan</span>
          </button>
        </div>

        {(draftRestoredAt || lastDraftSavedAt) && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2"
            style={{
              borderColor: 'rgba(16, 185, 129, 0.32)',
              backgroundColor: 'rgba(16, 185, 129, 0.08)',
              color: 'var(--text-primary)',
            }}
          >
            <div className="flex items-center gap-2 min-w-0">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
              <span className="leading-snug">
                {draftRestoredAt
                  ? `Draf isian bulan ${selectedBulan} dipulihkan otomatis — ketikan Anda tersimpan aman di perangkat.`
                  : 'Draf otomatis tersimpan di perangkat ini agar isian tidak hilang.'}
              </span>
            </div>
            <button
              type="button"
              onClick={() => {
                clearKinerjaFormDraft(currentUser.id, selectedBulan);
                setDraftRestoredAt(null);
                setLastDraftSavedAt(null);
                void executeProceedMonth(true);
              }}
              className="text-[11px] font-bold px-2.5 py-1 rounded-lg border hover:opacity-85 cursor-pointer shrink-0"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface)',
                color: 'var(--text-secondary)',
              }}
            >
              Reset & Muat Data Server
            </button>
          </div>
        )}

        {historyLoadedNotice && (
          <div
            className="rounded-xl border px-3.5 py-2.5 text-xs flex items-start gap-2"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
              color: 'var(--text-secondary)',
            }}
          >
            <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
            <span>
              Seluruh isian terakhir bulan <strong>{selectedBulan}</strong> beserta lampiran foto persetujuan telah ditampilkan kembali. Silakan ubah bagian yang diperlukan lalu klik <strong>Simpan Laporan Kinerja</strong>.
            </span>
          </div>
        )}
      </div>

      {/* Submit Error Banner */}
      {submitErrorMsg && (
        <div className="rounded-xl border border-red-300 dark:border-red-800 bg-red-50 dark:bg-red-950/35 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium leading-relaxed">{submitErrorMsg}</div>
          <button
            type="button"
            onClick={() => setSubmitErrorMsg(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
            aria-label="Tutup peringatan"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* Validation Summary Banner with Concrete Solutions & Smooth Jump Buttons */}
      {errorOrder.length > 0 && (
        <div className="rounded-xl border-2 border-red-400 dark:border-red-700 bg-red-50/95 dark:bg-red-950/40 p-4 sm:p-5 space-y-3 text-red-800 dark:text-red-200">
          <div className="flex items-start justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="h-5 w-5 shrink-0 mt-0.5 text-red-600 dark:text-red-400" />
              <div>
                <h4 className="text-sm font-extrabold">
                  Ada {errorOrder.length} kolom yang perlu diperbaiki sebelum laporan dikirim
                </h4>
                <p className="text-xs mt-0.5 opacity-95">
                  Kolom bermasalah ditandai warna merah. Klik tombol di bawah untuk langsung menuju kolom terkait:
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setFieldErrors({});
                setErrorOrder([]);
              }}
              className="p-1 rounded-lg hover:bg-red-500/10 cursor-pointer"
              aria-label="Tutup ringkasan peringatan"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
            {errorOrder.map((err) => (
              <button
                key={err.fieldId}
                type="button"
                onClick={() => smoothScrollToField(err.fieldId)}
                className="w-full text-left rounded-lg border border-red-300/80 dark:border-red-800/80 bg-white/80 dark:bg-red-950/50 px-3 py-2 text-xs hover:bg-white dark:hover:bg-red-950/80 transition-colors cursor-pointer"
              >
                <div className="font-bold text-red-700 dark:text-red-300">
                  {err.section} — {err.message}
                </div>
                <div className="text-[11px] opacity-90 mt-0.5">
                  Solusi: {err.solution}
                </div>
              </button>
            ))}
          </div>
        </div>
      )}

      <form onSubmit={handleRequestSubmit} className="space-y-5" noValidate>
        {/* 01. UPLOAD PERSETUJUAN PIMPINAN */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <SectionHeading
            stepNo="01"
            icon={<Camera className="h-4 w-4" />}
            title="Foto Persetujuan Pimpinan *"
            subtitle="Unggah maksimal 5 tangkapan layar / foto persetujuan pimpinan (otomatis dioptimalkan aman untuk HP agar tidak gagal kirim)."
            rightSlot={
              <span
                className="text-xs font-bold tabular-nums px-2.5 py-1 rounded-lg"
                style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-secondary)' }}
              >
                {totalPhotoCount} / 5 Foto
              </span>
            }
          />

          <div
            data-field-id="upload_persetujuan"
            className={`rounded-xl border-2 border-dashed p-5 sm:p-6 transition-colors space-y-4 ${
              fieldErrors.upload_persetujuan
                ? 'border-red-500 bg-red-50/70 dark:bg-red-950/25 ring-2 ring-red-500/20'
                : ''
            }`}
            style={
              fieldErrors.upload_persetujuan
                ? undefined
                : {
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }
            }
          >
            <div className="text-center space-y-3">
              <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                Format JPG, PNG, WEBP, atau foto kamera HP (maksimal 5 foto — foto berukuran sangat besar otomatis dioptimalkan agar lancar diunggah).
              </p>
              <label
                className={`btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold transition-opacity ${
                  readingPhotos || totalPhotoCount >= 5
                    ? 'opacity-50 pointer-events-none'
                    : 'cursor-pointer hover:opacity-95'
                }`}
              >
                <input
                  ref={fileInputRef}
                  type="file"
                  multiple
                  accept="image/*"
                  disabled={readingPhotos || totalPhotoCount >= 5}
                  onChange={handleFilesChange}
                  className="sr-only"
                />
                {readingPhotos ? (
                  <SmartLoader
                    size="xs"
                    inline
                    tone="inherit"
                    context="kinerja-read-photos"
                    label={readingPhotoProgress || 'Memproses Foto...'}
                  />
                ) : (
                  <>
                    <Camera className="h-3.5 w-3.5" />
                    <span>Pilih Foto Persetujuan ({totalPhotoCount}/5)</span>
                  </>
                )}
              </label>
            </div>

            {/* Existing saved screenshots (visual thumbnail previews + remove/open actions) */}
            {existingPhotoUrls.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                    <CheckCircle2 className="h-3.5 w-3.5" />
                    <span>
                      {existingPhotoUrls.length} foto persetujuan sebelumnya tersimpan
                    </span>
                  </p>
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Klik foto untuk melihat ukuran penuh, atau tekan × untuk menghapus.
                  </span>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                  {existingPhotoUrls.map((url, idx) => {
                    const previewSrc = toDriveImagePreviewUrl(url, 800);
                    const isBroken = Boolean(brokenPreviewUrls[url]);
                    return (
                      <div
                        key={url}
                        className="group relative rounded-xl overflow-hidden border flex flex-col"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      >
                        <a
                          href={url}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="block relative aspect-square w-full overflow-hidden bg-slate-100 dark:bg-slate-900/60"
                          title={`Buka Lampiran #${idx + 1} ukuran penuh`}
                        >
                          {!isBroken ? (
                            <img
                              src={previewSrc}
                              alt={`Lampiran Persetujuan #${idx + 1}`}
                              referrerPolicy="no-referrer"
                              onError={() =>
                                setBrokenPreviewUrls((prev) => ({ ...prev, [url]: true }))
                              }
                              className="w-full h-full object-cover transition-transform duration-200 group-hover:scale-105"
                            />
                          ) : (
                            <div
                              className="w-full h-full flex flex-col items-center justify-center gap-1.5 p-2 text-center"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              <ImageIcon className="h-6 w-6 opacity-70" />
                              <span className="text-[10px] font-semibold">Buka Foto #{idx + 1}</span>
                            </div>
                          )}
                        </a>
                        <div className="px-2 py-1.5 flex items-center justify-between gap-1 text-[10px]">
                          <a
                            href={url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="font-semibold truncate inline-flex items-center gap-1 hover:underline"
                            style={{ color: 'var(--accent-primary)' }}
                          >
                            <span>Lampiran #{idx + 1}</span>
                            <ExternalLink className="h-2.5 w-2.5 shrink-0" />
                          </a>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setExistingPhotoUrls((prev) => prev.filter((item) => item !== url))
                          }
                          className="absolute top-1.5 right-1.5 bg-red-600/95 hover:bg-red-700 text-white w-6 h-6 rounded-lg flex items-center justify-center shadow cursor-pointer"
                          title="Hapus foto ini dari laporan"
                          aria-label={`Hapus foto tersimpan #${idx + 1}`}
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Newly selected photos (original files) */}
            {uploadedFiles.length > 0 && (
              <div className="space-y-2.5 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Foto Baru Siap Diunggah ({uploadedFiles.length})
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-3">
                  {uploadedFiles.map((f, idx) => (
                    <div
                      key={`${f.name}-${idx}`}
                      className="relative rounded-xl overflow-hidden border flex flex-col"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="aspect-square w-full overflow-hidden bg-slate-100 dark:bg-slate-900/60">
                        <img
                          src={f.base64}
                          alt={f.name}
                          className="w-full h-full object-cover"
                        />
                      </div>
                      <div className="px-2 py-1.5 text-[10px] leading-tight">
                        <div className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {f.name}
                        </div>
                        <div className="tabular-nums mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {formatBytesReadable(f.size)} · Asli
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() =>
                          setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1.5 right-1.5 bg-red-600/95 hover:bg-red-700 text-white w-6 h-6 rounded-lg flex items-center justify-center shadow cursor-pointer"
                        aria-label="Hapus foto baru"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
          <FieldErrorInline err={fieldErrors.upload_persetujuan} />
        </section>

        {/* 02. IDENTITAS & AMANAH */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <SectionHeading
            stepNo="02"
            icon={<BadgeCheck className="h-4 w-4" />}
            title="Identitas & Amanah Struktural"
            subtitle="Data identitas diambil otomatis dari profil Anda. Pilih amanah struktural yang diemban."
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Nama Dai
              </label>
              <input
                type="text"
                value={currentUser.namaLengkap}
                readOnly
                className="input-field w-full px-3.5 py-2.5 text-xs font-bold opacity-85"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-muted)' }}>
                Penempatan
              </label>
              <input
                type="text"
                value={penempatanText}
                readOnly
                className="input-field w-full px-3.5 py-2.5 text-xs font-bold opacity-85"
              />
            </div>
            <div data-field-id="amanah">
              <label className="block text-[11px] font-semibold uppercase tracking-wide mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Amanah Struktural <span className="text-red-500">*</span>
              </label>
              <select
                value={amanah}
                onChange={(e) => {
                  setAmanah(e.target.value);
                  clearFieldError('amanah');
                }}
                required
                className={`input-field w-full px-3.5 py-2.5 text-xs font-semibold${invalidClass('amanah')}`}
              >
                <option value="">-- Pilih Amanah --</option>
                {amanahOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              <FieldErrorInline err={fieldErrors.amanah} />
            </div>
          </div>
        </section>

        {/* 03. KARYA UNGGULAN (5 KATEGORI) */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <SectionHeading
            stepNo="03"
            icon={<Star className="h-4 w-4" />}
            title="Karya Unggulan Dai (KUD)"
            subtitle="Catat kader, pengajar, pengurus, atau calon mahasiswa binaan lokal Anda pada 5 kategori berikut (bukan sesama Dai/Daiyah Utusan)."
          />

          {karyaAutoFilledMeta && (
            <div
              className="rounded-xl border px-3.5 py-2.5 flex items-start gap-2.5 text-xs"
              style={{
                borderColor: 'rgba(16, 185, 129, 0.35)',
                backgroundColor: 'rgba(16, 185, 129, 0.08)',
                color: 'var(--text-primary)',
              }}
            >
              <CheckCircle2 className="h-4 w-4 shrink-0 mt-0.5 text-emerald-600 dark:text-emerald-400" />
              <div className="leading-relaxed">
                <strong>Terisi otomatis {karyaAutoFilledMeta.total} data Karya Unggulan</strong> dari{' '}
                <strong>{karyaAutoFilledMeta.bulan}</strong> (seluruh 5 kategori). Anda tetap dapat
                mengedit nama/nomor WA, menghapus baris, atau menambah data baru.
              </div>
            </div>
          )}

          {(() => {
            const totalKaryaNow =
              karyaQuran.length +
              karyaMurabbi.length +
              karyaPengurus.length +
              karyaStiba.length +
              karyaDai.length;
            const totalConflictNow = [
              ...karyaQuran,
              ...karyaMurabbi,
              ...karyaPengurus,
              ...karyaStiba,
              ...karyaDai,
            ].filter((r) => Boolean(findRegisteredDaiByWa(r.wa))).length;
            return (
              <>
                {totalKaryaNow > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] px-1">
                    <span style={{ color: 'var(--text-secondary)' }}>
                      Total seluruh Karya Unggulan saat ini:{' '}
                      <strong className="tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {totalKaryaNow} orang
                      </strong>
                    </span>
                    {totalConflictNow > 0 && (
                      <span className="font-bold text-red-600 dark:text-red-400 inline-flex items-center gap-1">
                        <AlertCircle className="h-3.5 w-3.5" />
                        {totalConflictNow} nomor WA terdeteksi sebagai Dai/Daiyah Utusan (wajib diperbaiki)
                      </span>
                    )}
                  </div>
                )}
              </>
            );
          })()}

          <div className="space-y-3">
            {(
              [
                { prefix: 'a1', title: '1. Pengajar Al-Quran', list: karyaQuran, setter: setKaryaQuran },
                { prefix: 'a2', title: `2. ${murabbiLabel} / Pra ${murabbiLabel}`, list: karyaMurabbi, setter: setKaryaMurabbi },
                { prefix: 'a3', title: '3. Pengurus / Pra Pengurus', list: karyaPengurus, setter: setKaryaPengurus },
                { prefix: 'a4', title: '4. Camaba STIBA', list: karyaStiba, setter: setKaryaStiba },
                { prefix: 'a5', title: '5. Camaba Sekolah Dai', list: karyaDai, setter: setKaryaDai },
              ] as const
            ).map((group) => (
              <div
                key={group.prefix}
                className="rounded-xl border p-4 space-y-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {group.title}
                    </h4>
                    <span
                      className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                      style={{
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {group.list.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addKaryaRow(group.list, group.setter)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer transition-opacity hover:opacity-85"
                    style={{
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah</span>
                  </button>
                </div>

                {group.list.length > 0 && (
                  <div className="space-y-2.5">
                    {group.list.map((row, idx) => {
                      const namaFieldId = `karya_${group.prefix}_${row.id}_nama`;
                      const waFieldId = `karya_${group.prefix}_${row.id}_wa`;
                      const daiConflict = findRegisteredDaiByWa(row.wa);
                      const hasRowError = Boolean(
                        fieldErrors[namaFieldId] || fieldErrors[waFieldId] || daiConflict
                      );
                      return (
                        <div
                          key={row.id}
                          className="rounded-xl border p-3 space-y-2"
                          style={{
                            borderColor: hasRowError ? '#ef4444' : 'var(--border-subtle)',
                            backgroundColor: daiConflict
                              ? 'rgba(239, 68, 68, 0.05)'
                              : 'var(--bg-surface)',
                          }}
                        >
                          <div className="flex flex-col sm:flex-row gap-2.5 items-stretch sm:items-start">
                            <div className="flex-1" data-field-id={namaFieldId}>
                              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                                Nama Lengkap #{idx + 1}
                              </label>
                              <input
                                type="text"
                                placeholder="Tulis Nama Lengkap (tanpa angka)"
                                value={row.nama}
                                onChange={(e) => {
                                  const cleaned = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                                  group.setter((prev) =>
                                    prev.map((x) => (x.id === row.id ? { ...x, nama: cleaned } : x))
                                  );
                                  clearFieldError(namaFieldId);
                                }}
                                className={`input-field w-full px-3 py-2 text-xs uppercase${invalidClass(namaFieldId)}`}
                              />
                              <FieldErrorInline err={fieldErrors[namaFieldId]} />
                            </div>
                            <div className="sm:w-56" data-field-id={waFieldId}>
                              <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                                Nomor WhatsApp
                              </label>
                              <input
                                type="text"
                                inputMode="numeric"
                                placeholder="08... atau 628..."
                                value={row.wa}
                                onChange={(e) => {
                                  const cleaned = normalizeKinerjaWaInput(e.target.value);
                                  group.setter((prev) =>
                                    prev.map((x) => (x.id === row.id ? { ...x, wa: cleaned } : x))
                                  );
                                  clearFieldError(waFieldId);
                                }}
                                className={`input-field w-full px-3 py-2 text-xs font-mono-code${
                                  daiConflict || fieldErrors[waFieldId]
                                    ? ' border-red-500 ring-2 ring-red-500/20'
                                    : ''
                                }`}
                              />
                              {daiConflict ? (
                                <div className="mt-1.5 rounded-lg border border-red-500/40 bg-red-500/10 px-2.5 py-2 text-[11px] text-red-700 dark:text-red-300 leading-snug space-y-0.5">
                                  <div className="font-bold flex items-center gap-1">
                                    <AlertCircle className="h-3.5 w-3.5 shrink-0" />
                                    <span>Ditolak: Nomor WA Dai Utusan!</span>
                                  </div>
                                  <p>
                                    Terdaftar atas nama <strong>{daiConflict.nama}</strong>
                                    {daiConflict.id ? ` (${daiConflict.id})` : ''}. Karya Unggulan
                                    tidak boleh merupakan sesama Dai/Daiyah Utusan.
                                  </p>
                                </div>
                              ) : (
                                <FieldErrorInline err={fieldErrors[waFieldId]} />
                              )}
                            </div>
                            <div className="sm:pt-5 flex justify-end">
                              <button
                                type="button"
                                onClick={() => {
                                  group.setter((prev) => prev.filter((x) => x.id !== row.id));
                                  clearFieldError(namaFieldId, waFieldId);
                                }}
                                className="inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                                style={{ borderColor: 'var(--border-subtle)' }}
                                aria-label="Hapus baris"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                                <span className="sm:hidden">Hapus</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 04. AKTIVITAS BERKANTOR & SHARING DAI */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <SectionHeading
            stepNo="04"
            icon={<Building2 className="h-4 w-4" />}
            title="Aktivitas Berkantor & Sharing Inspirasi"
            subtitle="Laporkan total jam berkantor serta kegiatan berbagi inspirasi bersama Dai di wilayah lain."
          />

          <div className="max-w-xs" data-field-id="waktu_berkantor_jam">
            <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Jumlah Jam Berkantor <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={waktuBerkantorJam}
              onChange={(e) => {
                setWaktuBerkantorJam(sanitizeWholeNumberText(e.target.value));
                clearFieldError('waktu_berkantor_jam');
              }}
              placeholder="Contoh: 40 (isi 0 jika belum ada)"
              required
              className={`input-field w-full px-3.5 py-2.5 text-sm tabular-nums${invalidClass('waktu_berkantor_jam')}`}
            />
            <FieldErrorInline err={fieldErrors.waktu_berkantor_jam} />
          </div>

          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-center gap-2">
                <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Sharing Inspirasi Bersama Dai di DPW Lainnya
                </h4>
                <span
                  className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                  style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                >
                  {sharingRows.length}
                </span>
              </div>
              <button
                type="button"
                onClick={addSharingRow}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:opacity-85"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Sharing</span>
              </button>
            </div>

            {sharingRows.length > 0 && (
              <div className="space-y-3">
                {sharingRows.map((row, idx) => {
                  const q = row.daiDisplay.toLowerCase().trim();
                  const matches = daiDirectory
                    .filter((d) => d.nama.toLowerCase().includes(q) || d.id.toLowerCase().includes(q))
                    .slice(0, 30);
                  const isOpen = openSharingDropdownId === row.id;
                  const daiFieldId = `sharing_${row.id}_dai`;
                  const hasilFieldId = `sharing_${row.id}_hasil`;

                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{
                        borderColor:
                          fieldErrors[daiFieldId] || fieldErrors[hasilFieldId]
                            ? '#ef4444'
                            : 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                          Sharing #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setSharingRows((prev) => prev.filter((x) => x.id !== row.id));
                            clearFieldError(daiFieldId, hasilFieldId);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-start">
                        <div className="relative md:col-span-5" data-field-id={daiFieldId}>
                          <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                            Pilih Nama Dai *
                          </label>
                          <input
                            type="text"
                            placeholder="Ketik lalu klik nama Dai..."
                            value={row.daiDisplay}
                            onFocus={() => setOpenSharingDropdownId(row.id)}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSharingRows((prev) =>
                                prev.map((x) =>
                                  x.id === row.id ? { ...x, daiDisplay: val, daiVal: '' } : x
                                )
                              );
                              setOpenSharingDropdownId(row.id);
                              clearFieldError(daiFieldId);
                            }}
                            onBlur={() => {
                              window.setTimeout(() => {
                                setOpenSharingDropdownId((cur) => (cur === row.id ? null : cur));
                              }, 200);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs${invalidClass(daiFieldId)}`}
                            autoComplete="off"
                          />
                          {isOpen && (
                            <div
                              className="absolute z-40 left-0 right-0 mt-1 rounded-xl border shadow-xl max-h-48 overflow-y-auto"
                              style={{
                                borderColor: 'var(--border-subtle)',
                                backgroundColor: 'var(--bg-surface)',
                              }}
                            >
                              {matches.length === 0 ? (
                                <div className="p-2.5 text-xs text-center italic" style={{ color: 'var(--text-muted)' }}>
                                  Nama Dai tidak ditemukan
                                </div>
                              ) : (
                                matches.map((d) => (
                                  <button
                                    key={d.id}
                                    type="button"
                                    onMouseDown={(ev) => {
                                      ev.preventDefault();
                                      setSharingRows((prev) =>
                                        prev.map((x) =>
                                          x.id === row.id
                                            ? { ...x, daiDisplay: d.nama, daiVal: `${d.id} - ${d.nama}` }
                                            : x
                                        )
                                      );
                                      setOpenSharingDropdownId(null);
                                      clearFieldError(daiFieldId);
                                    }}
                                    className="w-full text-left px-3 py-2 text-xs hover:opacity-80 border-b last:border-b-0 cursor-pointer"
                                    style={{
                                      borderColor: 'var(--border-subtle)',
                                      color: 'var(--text-primary)',
                                    }}
                                  >
                                    <div className="font-semibold">{d.nama}</div>
                                    <div className="font-mono-code text-[10px]" style={{ color: 'var(--text-muted)' }}>
                                      {d.id}
                                    </div>
                                  </button>
                                ))
                              )}
                            </div>
                          )}
                          <FieldErrorInline err={fieldErrors[daiFieldId]} />
                        </div>

                        <div className="md:col-span-7" data-field-id={hasilFieldId}>
                          <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                            Ringkasan Hasil Sharing (min. 10 karakter) *
                          </label>
                          <input
                            type="text"
                            placeholder="Tuliskan inti materi/inspirasi yang diperoleh..."
                            value={row.hasil}
                            onChange={(e) => {
                              const val = e.target.value;
                              setSharingRows((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, hasil: val } : x))
                              );
                              clearFieldError(hasilFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs${invalidClass(hasilFieldId)}`}
                          />
                          <FieldErrorInline err={fieldErrors[hasilFieldId]} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 05. HALAQAH TARBIYAH & QURAN (Clean balanced layout fixing row alignment) */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <SectionHeading
            stepNo="05"
            icon={<Users className="h-4 w-4" />}
            title="Halaqah Tarbiyah & Al-Quran"
            subtitle="Tambahkan setiap halaqah binaan beserta jumlah peserta terdaftar dan peserta aktif bulan ini."
          />

          {/* Halaqah Tarbiyah */}
          <div
            className="rounded-xl border p-4 space-y-3.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Halaqah Tarbiyah
              </h4>
              <button
                type="button"
                onClick={addHalaqahTarbRow}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:opacity-85"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Halaqah</span>
              </button>
            </div>

            {halaqahTarbiyah.length > 0 && (
              <div className="space-y-2.5">
                {halaqahTarbiyah.map((row, idx) => {
                  const pFieldId = `tarb_${row.id}_peserta`;
                  const aFieldId = `tarb_${row.id}_aktif`;
                  const hasRowErr = Boolean(fieldErrors[pFieldId] || fieldErrors[aFieldId]);

                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{
                        borderColor: hasRowErr ? '#ef4444' : 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-bold px-2 py-0.5 rounded-md tabular-nums"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          Halaqah #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHalaqahTarbiyah((prev) => prev.filter((x) => x.id !== row.id));
                            clearFieldError(pFieldId, aFieldId);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                          aria-label={`Hapus Halaqah Tarbiyah #${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-start">
                        <div data-field-id={pFieldId}>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Jumlah Peserta <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="Contoh: 12"
                            value={row.peserta}
                            onChange={(e) => {
                              const v = sanitizeWholeNumberText(e.target.value);
                              setHalaqahTarbiyah((prev) =>
                                prev.map((x) => {
                                  if (x.id !== row.id) return x;
                                  const maxP = parseInt(v || '0', 10);
                                  const curA = parseInt(x.aktif || '0', 10);
                                  return {
                                    ...x,
                                    peserta: v,
                                    aktif: x.aktif && curA > maxP ? String(maxP) : x.aktif,
                                  };
                                })
                              );
                              clearFieldError(pFieldId, aFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs tabular-nums${invalidClass(pFieldId)}`}
                          />
                          <FieldErrorInline err={fieldErrors[pFieldId]} />
                        </div>

                        <div data-field-id={aFieldId}>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Peserta Aktif <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="Contoh: 10"
                            value={row.aktif}
                            onChange={(e) => {
                              const v = sanitizeWholeNumberText(e.target.value);
                              const maxP = parseInt(row.peserta || '0', 10);
                              const nextA = v !== '' && parseInt(v, 10) > maxP ? String(maxP) : v;
                              if (v !== '' && parseInt(v, 10) > maxP) {
                                onToast('Peserta aktif tidak boleh melebihi jumlah peserta.');
                              }
                              setHalaqahTarbiyah((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, aktif: nextA } : x))
                              );
                              clearFieldError(aFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs tabular-nums${invalidClass(aFieldId)}`}
                          />
                          <FieldErrorInline err={fieldErrors[aFieldId]} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div
              className="grid grid-cols-3 gap-3 rounded-xl px-4 py-3 border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Halaqah
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.halaqah}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Peserta
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.peserta}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Aktif
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.aktif}
                </div>
              </div>
            </div>
          </div>

          {/* Halaqah Quran */}
          <div
            className="rounded-xl border p-4 space-y-3.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Halaqah Quran (Dirosa &amp; Tahsin)
              </h4>
              <button
                type="button"
                onClick={addHalaqahQuranRow}
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:opacity-85"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Halaqah</span>
              </button>
            </div>

            {halaqahQuran.length > 0 && (
              <div className="space-y-2.5">
                {halaqahQuran.map((row, idx) => {
                  const jFieldId = `quran_${row.id}_jenis`;
                  const pFieldId = `quran_${row.id}_peserta`;
                  const aFieldId = `quran_${row.id}_aktif`;
                  const hasRowErr = Boolean(
                    fieldErrors[jFieldId] || fieldErrors[pFieldId] || fieldErrors[aFieldId]
                  );

                  return (
                    <div
                      key={row.id}
                      className="rounded-xl border p-3.5 space-y-2.5"
                      style={{
                        borderColor: hasRowErr ? '#ef4444' : 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className="text-xs font-bold px-2 py-0.5 rounded-md tabular-nums"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--text-primary)',
                          }}
                        >
                          Halaqah Quran #{idx + 1}
                        </span>
                        <button
                          type="button"
                          onClick={() => {
                            setHalaqahQuran((prev) => prev.filter((x) => x.id !== row.id));
                            clearFieldError(jFieldId, pFieldId, aFieldId);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                          aria-label={`Hapus Halaqah Quran #${idx + 1}`}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          <span>Hapus</span>
                        </button>
                      </div>

                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 items-start">
                        <div data-field-id={jFieldId}>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Jenis Halaqah <span className="text-red-500">*</span>
                          </label>
                          <select
                            value={row.jenis}
                            onChange={(e) => {
                              const v = e.target.value as '' | 'Dirosa' | 'Tahsin';
                              setHalaqahQuran((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, jenis: v } : x))
                              );
                              clearFieldError(jFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs${invalidClass(jFieldId)}`}
                          >
                            <option value="">-- Pilih Jenis --</option>
                            <option value="Dirosa">Dirosa</option>
                            <option value="Tahsin">Tahsin</option>
                          </select>
                          <FieldErrorInline err={fieldErrors[jFieldId]} />
                        </div>

                        <div data-field-id={pFieldId}>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Jumlah Peserta <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="Contoh: 15"
                            value={row.peserta}
                            onChange={(e) => {
                              const v = sanitizeWholeNumberText(e.target.value);
                              setHalaqahQuran((prev) =>
                                prev.map((x) => {
                                  if (x.id !== row.id) return x;
                                  const maxP = parseInt(v || '0', 10);
                                  const curA = parseInt(x.aktif || '0', 10);
                                  return {
                                    ...x,
                                    peserta: v,
                                    aktif: x.aktif && curA > maxP ? String(maxP) : x.aktif,
                                  };
                                })
                              );
                              clearFieldError(pFieldId, aFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs tabular-nums${invalidClass(pFieldId)}`}
                          />
                          <FieldErrorInline err={fieldErrors[pFieldId]} />
                        </div>

                        <div data-field-id={aFieldId}>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Peserta Aktif <span className="text-red-500">*</span>
                          </label>
                          <input
                            type="text"
                            inputMode="numeric"
                            placeholder="Contoh: 12"
                            value={row.aktif}
                            onChange={(e) => {
                              const v = sanitizeWholeNumberText(e.target.value);
                              const maxP = parseInt(row.peserta || '0', 10);
                              const nextA = v !== '' && parseInt(v, 10) > maxP ? String(maxP) : v;
                              if (v !== '' && parseInt(v, 10) > maxP) {
                                onToast('Peserta aktif tidak boleh melebihi jumlah peserta.');
                              }
                              setHalaqahQuran((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, aktif: nextA } : x))
                              );
                              clearFieldError(aFieldId);
                            }}
                            className={`input-field w-full px-3 py-2 text-xs tabular-nums${invalidClass(aFieldId)}`}
                          />
                          <FieldErrorInline err={fieldErrors[aFieldId]} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}

            <div
              className="grid grid-cols-3 gap-3 rounded-xl px-4 py-3 border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total HQ
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalH}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaH} · Tahsin {c2Totals.tahsinH}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Peserta
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalP}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaP} · Tahsin {c2Totals.tahsinP}
                </div>
              </div>
              <div>
                <div className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Aktif
                </div>
                <div className="text-lg font-extrabold tabular-nums mt-0.5" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalA}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaA} · Tahsin {c2Totals.tahsinA}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 06. DAKWAH UMUM */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <SectionHeading
            stepNo="06"
            icon={<Megaphone className="h-4 w-4" />}
            title="Dakwah Umum"
            subtitle="Isi jumlah pelaksanaan Khotbah Jumat dan Taklim / Tablig Akbar selama bulan ini."
          />

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div data-field-id="khotbah_jumat">
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Khotbah Jumat (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={khotbahJumat}
                onChange={(e) => {
                  const v = sanitizeWholeNumberText(e.target.value);
                  setKhotbahJumat(v !== '' && parseInt(v, 10) > 5 ? '5' : v);
                  clearFieldError('khotbah_jumat');
                }}
                placeholder="Isi 0–5 (tulis 0 jika tidak ada)"
                required
                className={`input-field w-full px-3.5 py-2.5 text-sm tabular-nums${invalidClass('khotbah_jumat')}`}
              />
              <FieldErrorInline err={fieldErrors.khotbah_jumat} />
            </div>

            <div data-field-id="taklim_tablig">
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Taklim / Tablig Akbar (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={taklimTablig}
                onChange={(e) => {
                  setTaklimTablig(sanitizeWholeNumberText(e.target.value));
                  clearFieldError('taklim_tablig');
                }}
                placeholder="Contoh: 4 (tulis 0 jika tidak ada)"
                required
                className={`input-field w-full px-3.5 py-2.5 text-sm tabular-nums${invalidClass('taklim_tablig')}`}
              />
              <FieldErrorInline err={fieldErrors.taklim_tablig} />
            </div>
          </div>
        </section>

        {/* 07. SILATURAHMI */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <SectionHeading
            stepNo="07"
            icon={<Handshake className="h-4 w-4" />}
            title="Silaturahmi Tokoh & Instansi"
            subtitle="Catat kunjungan silaturahmi internal maupun eksternal beserta ringkasan hasilnya."
          />

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(
              [
                { prefix: 'in', title: 'Internal', list: silaInternal, setter: setSilaInternal },
                { prefix: 'ex', title: 'Eksternal', list: silaEksternal, setter: setSilaEksternal },
              ] as const
            ).map((grp) => (
              <div
                key={grp.prefix}
                className="rounded-xl border p-4 space-y-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between gap-2 pb-2.5 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {grp.title}
                    </h4>
                    <span
                      className="text-[11px] font-bold tabular-nums px-2 py-0.5 rounded-md"
                      style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-secondary)' }}
                    >
                      {grp.list.length}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => addSilaRow(grp.list, grp.setter)}
                    className="inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-bold cursor-pointer hover:opacity-85"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah {grp.title}</span>
                  </button>
                </div>

                {grp.list.length > 0 && (
                  <div className="space-y-3">
                    {grp.list.map((row, idx) => {
                      const namaFieldId = `sila_${grp.prefix}_${row.id}_nama`;
                      const hasilFieldId = `sila_${grp.prefix}_${row.id}_hasil`;
                      return (
                        <div
                          key={row.id}
                          className="rounded-xl border p-3 space-y-2.5"
                          style={{
                            borderColor:
                              fieldErrors[namaFieldId] || fieldErrors[hasilFieldId]
                                ? '#ef4444'
                                : 'var(--border-subtle)',
                            backgroundColor: 'var(--bg-surface)',
                          }}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-[11px] font-bold" style={{ color: 'var(--text-secondary)' }}>
                              {grp.title} #{idx + 1}
                            </span>
                            <button
                              type="button"
                              onClick={() => {
                                grp.setter((prev) => prev.filter((x) => x.id !== row.id));
                                clearFieldError(namaFieldId, hasilFieldId);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                              <span>Hapus</span>
                            </button>
                          </div>

                          <div data-field-id={namaFieldId}>
                            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                              Nama Tokoh / Instansi *
                            </label>
                            <input
                              type="text"
                              placeholder="Contoh: Kepala KUA / Ketua DKM"
                              value={row.nama}
                              onChange={(e) => {
                                const cleaned = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                                grp.setter((prev) =>
                                  prev.map((x) => (x.id === row.id ? { ...x, nama: cleaned } : x))
                                );
                                clearFieldError(namaFieldId);
                              }}
                              className={`input-field w-full px-3 py-2 text-xs uppercase${invalidClass(namaFieldId)}`}
                            />
                            <FieldErrorInline err={fieldErrors[namaFieldId]} />
                          </div>

                          <div data-field-id={hasilFieldId}>
                            <label className="block text-[11px] font-medium mb-1" style={{ color: 'var(--text-muted)' }}>
                              Ringkasan Hasil (min. 10 karakter) *
                            </label>
                            <input
                              type="text"
                              placeholder="Tuliskan hasil atau tindak lanjut pertemuan..."
                              value={row.hasil}
                              onChange={(e) => {
                                const val = e.target.value;
                                grp.setter((prev) =>
                                  prev.map((x) => (x.id === row.id ? { ...x, hasil: val } : x))
                                );
                                clearFieldError(hasilFieldId);
                              }}
                              className={`input-field w-full px-3 py-2 text-xs${invalidClass(hasilFieldId)}`}
                            />
                            <FieldErrorInline err={fieldErrors[hasilFieldId]} />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 08. LAINNYA, PEMBINAAN & PIMPINAN */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <SectionHeading
            stepNo="08"
            icon={<ListChecks className="h-4 w-4" />}
            title="Kegiatan Lainnya, Pembinaan & Pimpinan"
            subtitle={`Isi ketidakhadiran tarbiyah serta periksa data ${murabbiLabel} dan Pimpinan yang terhubung dari profil.`}
          />

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-start">
            <div className="md:col-span-2">
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Kegiatan Lainnya (Opsional)
              </label>
              <input
                type="text"
                value={kegiatanLainnya}
                onChange={(e) => setKegiatanLainnya(e.target.value)}
                placeholder="Tuliskan kegiatan dakwah/sosial lainnya jika ada..."
                className="input-field w-full px-3.5 py-2.5 text-xs sm:text-sm"
              />
            </div>

            <div data-field-id="ketidakhadiran_tarbiyah">
              <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Ketidakhadiran Tarbiyah (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={ketidakhadiranTarbiyah}
                onChange={(e) => {
                  const v = sanitizeWholeNumberText(e.target.value);
                  setKetidakhadiranTarbiyah(v !== '' && parseInt(v, 10) > 5 ? '5' : v);
                  clearFieldError('ketidakhadiran_tarbiyah');
                }}
                placeholder="Isi 0–5 (tulis 0 jika hadir penuh)"
                required
                className={`input-field w-full px-3.5 py-2.5 text-sm tabular-nums${invalidClass('ketidakhadiran_tarbiyah')}`}
              />
              <FieldErrorInline err={fieldErrors.ketidakhadiran_tarbiyah} />
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {/* Ringkasan Pembinaan (Profil) */}
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Data Pembinaan (dari Profil {daiLabel})
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Marhalah
                  </div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {marhalahVal || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Nama {murabbiLabel}
                  </div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {namaMurabbiVal || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    WA {murabbiLabel}
                  </div>
                  <div className="text-xs font-mono-code font-semibold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {waMurabbiVal || '-'}
                  </div>
                </div>
              </div>
            </div>

            {/* Ringkasan Pimpinan (Profil) */}
            <div
              className="rounded-xl border p-4 space-y-3"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
            >
              <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Data Pimpinan Tempat Tugas (Tujuan Konfirmasi)
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Nama Pimpinan
                  </div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {namaPimpinanVal || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    Jabatan
                  </div>
                  <div className="text-xs font-bold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {jabatanPimpinanVal || '-'}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--text-muted)' }}>
                    WA Pimpinan
                  </div>
                  <div className="text-xs font-mono-code font-semibold mt-0.5 truncate" style={{ color: 'var(--text-primary)' }}>
                    {waPimpinanVal || '-'}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 09. EVALUASI PRIBADI, TANTANGAN DAKWAH & CERITA UNIK / KISAH INSPIRATIF */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <SectionHeading
            stepNo="09"
            icon={<BookOpen className="h-4 w-4" />}
            title="Evaluasi Pribadi, Tantangan Dakwah & Kisah Inspiratif"
            subtitle={`Tuliskan refleksi perbaikan pribadi, tantangan lapangan, serta cerita unik/kisah inspiratif bulan ini.${
              kisahSettings.minUraianChars > 0
                ? ` Minimal ${kisahSettings.minUraianChars} karakter untuk setiap uraian paragraf.`
                : ''
            }`}
          />

          {/* 9A. Hal yang Perlu Dievaluasi dan Diperbaiki secara Pribadi */}
          <div
            data-field-id="evaluasi_pribadi"
            className="rounded-xl border p-4 space-y-2.5"
            style={{
              borderColor: fieldErrors.evaluasi_pribadi ? '#ef4444' : 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label className="text-xs sm:text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                A. Hal yang Perlu Dievaluasi dan Diperbaiki secara Pribadi <span className="text-red-500">*</span>
              </label>
              <span
                className={`text-[11px] font-bold tabular-nums ${
                  kisahSettings.minUraianChars > 0 &&
                  evaluasiPribadi.trim().length < kisahSettings.minUraianChars
                    ? 'text-amber-600 dark:text-amber-400'
                    : 'text-emerald-600 dark:text-emerald-400'
                }`}
              >
                {evaluasiPribadi.trim().length}
                {kisahSettings.minUraianChars > 0 ? ` / ${kisahSettings.minUraianChars} karakter` : ' karakter'}
              </span>
            </div>
            <p className="text-[11px] leading-relaxed" style={{ color: 'var(--text-muted)' }}>
              Catatan refleksi khusus untuk evaluasi internal &amp; verifikasi (tidak ditampilkan di katalog menu Kisah/Cerita).
            </p>
            <textarea
              rows={4}
              value={evaluasiPribadi}
              onChange={(e) => {
                setEvaluasiPribadi(e.target.value);
                clearFieldError('evaluasi_pribadi');
              }}
              placeholder="Tuliskan hal-hal yang perlu dievaluasi dan rencana perbaikan pribadi Anda untuk bulan berikutnya dalam bentuk paragraf..."
              className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed${invalidClass('evaluasi_pribadi')}`}
            />
            <FieldErrorInline err={fieldErrors.evaluasi_pribadi} />
          </div>

          {/* 9B. Tantangan Dakwah */}
          <div
            className="rounded-xl border p-4 space-y-3.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div>
                <h4 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                  B. Tantangan Dakwah <span className="text-red-500">*</span>
                </h4>
                <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                  Pilih kategori, tulis judul (huruf pertama tiap kata otomatis kapital, tetap bisa diedit), dan jelaskan uraiannya.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-5" data-field-id="tantangan_kategori">
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Pilih Kategori Tantangan <span className="text-red-500">*</span>
                </label>
                <select
                  value={tantanganKategori}
                  onChange={(e) => {
                    setTantanganKategori(e.target.value);
                    clearFieldError('tantangan_kategori');
                  }}
                  className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm${invalidClass('tantangan_kategori')}`}
                >
                  <option value="">-- Pilih Kategori Tantangan Dakwah --</option>
                  {tantanganCategoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <FieldErrorInline err={fieldErrors.tantangan_kategori} />
              </div>

              <div className="md:col-span-7" data-field-id="tantangan_judul">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Judul Tantangan Dakwah <span className="text-red-500">*</span>
                  </label>
                  {tantanganJudul.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTantanganJudul((prev) => toTitleCasePreservingInnerCaps(prev))}
                      className="text-[11px] font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Rapikan Kapital
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={tantanganJudul}
                  onChange={(e) => {
                    const nextVal = applyEditableTitleCase(tantanganJudul, e.target.value);
                    setTantanganJudul(nextVal);
                    clearFieldError('tantangan_judul');
                  }}
                  placeholder="Contoh: Akses Jalan Menuju Lokasi Halaqah Saat Musim Hujan"
                  className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm${invalidClass('tantangan_judul')}`}
                />
                <FieldErrorInline err={fieldErrors.tantangan_judul} />
              </div>
            </div>

            <div data-field-id="tantangan_uraian">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Uraian Tantangan Dakwah <span className="text-red-500">*</span>
                </label>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    kisahSettings.minUraianChars > 0 &&
                    tantanganUraian.trim().length < kisahSettings.minUraianChars
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {tantanganUraian.trim().length}
                  {kisahSettings.minUraianChars > 0 ? ` / ${kisahSettings.minUraianChars} karakter` : ' karakter'}
                </span>
              </div>
              <textarea
                rows={4}
                value={tantanganUraian}
                onChange={(e) => {
                  setTantanganUraian(e.target.value);
                  clearFieldError('tantangan_uraian');
                }}
                placeholder="Uraikan secara runtut tantangan dakwah yang dihadapi di lapangan beserta upaya yang telah dilakukan..."
                className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed${invalidClass('tantangan_uraian')}`}
              />
              <FieldErrorInline err={fieldErrors.tantangan_uraian} />
            </div>
          </div>

          {/* 9C. Cerita Unik atau Kisah Inspiratif */}
          <div
            className="rounded-xl border p-4 space-y-3.5"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 pb-2 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <div className="flex items-start gap-2">
                <Sparkles className="h-4 w-4 mt-0.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h4 className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    C. Cerita Unik atau Kisah Inspiratif <span className="text-red-500">*</span>
                  </h4>
                  <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                    Bagikan pengalaman berkesan, perubahan positif masyarakat, atau kisah hidayah di lokasi tugas.
                  </p>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5">
              <div className="md:col-span-5" data-field-id="kisah_kategori">
                <label className="block text-xs font-bold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                  Pilih Kategori Kisah <span className="text-red-500">*</span>
                </label>
                <select
                  value={kisahKategori}
                  onChange={(e) => {
                    setKisahKategori(e.target.value);
                    clearFieldError('kisah_kategori');
                  }}
                  className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm${invalidClass('kisah_kategori')}`}
                >
                  <option value="">-- Pilih Kategori Cerita / Kisah --</option>
                  {kisahCategoryOptions.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
                <FieldErrorInline err={fieldErrors.kisah_kategori} />
              </div>

              <div className="md:col-span-7" data-field-id="kisah_judul">
                <div className="flex items-center justify-between gap-2 mb-1.5">
                  <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Judul Cerita / Kisah Inspiratif <span className="text-red-500">*</span>
                  </label>
                  {kisahJudul.trim().length > 0 && (
                    <button
                      type="button"
                      onClick={() => setKisahJudul((prev) => toTitleCasePreservingInnerCaps(prev))}
                      className="text-[11px] font-semibold hover:underline cursor-pointer"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      Rapikan Kapital
                    </button>
                  )}
                </div>
                <input
                  type="text"
                  value={kisahJudul}
                  onChange={(e) => {
                    const nextVal = applyEditableTitleCase(kisahJudul, e.target.value);
                    setKisahJudul(nextVal);
                    clearFieldError('kisah_judul');
                  }}
                  placeholder="Contoh: Semangat Nenek 70 Tahun Belajar Membaca Al-Qur'an Setiap Subuh"
                  className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm${invalidClass('kisah_judul')}`}
                />
                <FieldErrorInline err={fieldErrors.kisah_judul} />
              </div>
            </div>

            <div data-field-id="kisah_uraian">
              <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
                <label className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Uraian Cerita / Kisah Inspiratif <span className="text-red-500">*</span>
                </label>
                <span
                  className={`text-[11px] font-bold tabular-nums ${
                    kisahSettings.minUraianChars > 0 &&
                    kisahUraian.trim().length < kisahSettings.minUraianChars
                      ? 'text-amber-600 dark:text-amber-400'
                      : 'text-emerald-600 dark:text-emerald-400'
                  }`}
                >
                  {kisahUraian.trim().length}
                  {kisahSettings.minUraianChars > 0 ? ` / ${kisahSettings.minUraianChars} karakter` : ' karakter'}
                </span>
              </div>
              <textarea
                rows={4}
                value={kisahUraian}
                onChange={(e) => {
                  setKisahUraian(e.target.value);
                  clearFieldError('kisah_uraian');
                }}
                placeholder="Ceritakan kisah inspiratif atau momen unik dakwah Anda secara utuh dalam bentuk paragraf..."
                className={`input-field w-full px-3.5 py-2.5 text-xs sm:text-sm leading-relaxed${invalidClass('kisah_uraian')}`}
              />
              <FieldErrorInline err={fieldErrors.kisah_uraian} />
            </div>
          </div>
        </section>

        {/* SUBMIT CTA */}
        <div className="pt-1">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-4 text-sm sm:text-base font-extrabold uppercase tracking-wide shadow-md cursor-pointer disabled:opacity-60"
          >
            <Send className="h-4 w-4" />
            <span>Simpan Laporan Kinerja</span>
          </button>
        </div>
      </form>

      {/* Permanent Submit Confirmation Modal */}
      <AppModal
        open={confirmModalOpen}
        onClose={() => !saving && setConfirmModalOpen(false)}
        maxWidthClass="max-w-md"
        title="Simpan Laporan Kinerja?"
        subtitle={`Periode ${selectedBulan} · ${currentUser.namaLengkap}`}
      >
        <div className="space-y-4">
          <p className="text-xs sm:text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Pastikan seluruh isian laporan dan foto persetujuan pimpinan sudah sesuai. Setelah
            tersimpan, Anda dapat langsung menekan tombol{' '}
            <strong>Konfirmasi ke Lajnah Dai</strong> dan <strong>Konfirmasi ke Pimpinan</strong>.
          </p>
          {saving && (
            <div
              className="rounded-xl border px-4 py-3 flex items-center justify-center"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <SmartLoader size="sm" inline context="kinerja-save" label="Mengirim & menyimpan Laporan Kinerja..." />
            </div>
          )}
          <div className="flex items-center justify-end gap-2.5 pt-2">
            <button
              type="button"
              disabled={saving}
              onClick={() => setConfirmModalOpen(false)}
              className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              Periksa Kembali
            </button>
            <button
              type="button"
              disabled={saving}
              onClick={handleConfirmSave}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2 text-xs font-bold cursor-pointer disabled:opacity-60"
            >
              {saving ? (
                <SmartLoader size="xs" inline tone="inherit" context="kinerja-submit" label="Menyimpan Laporan..." />
              ) : (
                <>
                  <Send className="h-3.5 w-3.5" />
                  <span>Kirim Sekarang</span>
                </>
              )}
            </button>
          </div>
        </div>
      </AppModal>
    </div>
  );
};
