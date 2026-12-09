import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  BadgeCheck,
  Handshake,
  ListChecks,
  Loader2,
  Lock,
  Megaphone,
  MessageCircle,
  Plus,
  RefreshCw,
  Send,
  Star,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { apiService } from '../services/apiService';
import type {
  AuthRole,
  KinerjaInitData,
  KinerjaReportRecord,
  KinerjaSavePayload,
  UserAccount,
} from '../types/sapadai';
import {
  buildHalaqahQuranRincian,
  buildHalaqahTarbiyahRincian,
  buildLajnahConfirmUrl,
  buildPimpinanWaMessage,
  buildPimpinanWaUrl,
  compressApprovalPhoto,
  createRowUid,
  evaluateKinerjaSchedule,
  formatCountdownParts,
  formatPenempatanLabel,
  isValidName,
  isValidWA,
  normalizeKinerjaWaInput,
  parseHalaqahQuranRincian,
  parseHalaqahTarbiyahRincian,
  parseKaryaRincian,
  parseSharingRincian,
  parseSilaRincian,
  splitPhotoUrls,
  type HalaqahQuranRow,
  type HalaqahTarbiyahRow,
  type KaryaRowItem,
  type SharingRowItem,
  type SilaRowItem,
} from '../utils/kinerjaHelpers';

interface KinerjaFormSectionProps {
  role: AuthRole;
  currentUser: UserAccount;
  allUsers: UserAccount[];
  initData: KinerjaInitData | null;
  initLoading: boolean;
  onReloadInit: () => void;
  onReportSaved?: (record: KinerjaReportRecord) => void;
  onToast: (msg: string) => void;
}

type FormStep = 'month' | 'form' | 'success';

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

export const KinerjaFormSection: React.FC<KinerjaFormSectionProps> = ({
  role,
  currentUser,
  allUsers,
  initData,
  initLoading,
  onReloadInit,
  onReportSaved,
  onToast,
}) => {
  const [step, setStep] = useState<FormStep>('month');
  const [selectedBulan, setSelectedBulan] = useState('');
  const [checkingHistory, setCheckingHistory] = useState(false);
  const [saving, setSaving] = useState(false);
  const [confirmModalOpen, setConfirmModalOpen] = useState(false);
  const [validationError, setValidationError] = useState<string | null>(null);
  const [historyLoadedNotice, setHistoryLoadedNotice] = useState(false);

  // Uploaded / existing approval photos
  const [existingFileUrls, setExistingFileUrls] = useState('');
  const [uploadedFiles, setUploadedFiles] = useState<{ name: string; base64: string }[]>([]);
  const [compressingPhotos, setCompressingPhotos] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Core form fields
  const [amanah, setAmanah] = useState('');
  const [karyaQuran, setKaryaQuran] = useState<KaryaRowItem[]>([]);
  const [karyaMurabbi, setKaryaMurabbi] = useState<KaryaRowItem[]>([]);
  const [karyaPengurus, setKaryaPengurus] = useState<KaryaRowItem[]>([]);
  const [karyaStiba, setKaryaStiba] = useState<KaryaRowItem[]>([]);
  const [karyaDai, setKaryaDai] = useState<KaryaRowItem[]>([]);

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

  // Unified 2-Schedule Gate (Hanya Dai/Daiyah Aktif · Jadwal 1 Rutin tgl 1-5 + Jadwal 2 Insidentil khusus Dai terpilih)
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

  // Readonly identity & profile fields pulled directly from Profile (Update_Profil / SDM)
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

  const resetFormFields = () => {
    setExistingFileUrls('');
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
    setValidationError(null);
    setHistoryLoadedNotice(false);
  };

  const handleProceedMonth = async () => {
    if (!selectedBulan) {
      onToast('Pilih bulan laporan terlebih dahulu.');
      return;
    }
    setCheckingHistory(true);
    resetFormFields();
    try {
      const res = await apiService.checkKinerjaBulan(currentUser.id, selectedBulan);
      const hist = res.found ? res.data : null;
      const latestKarya = res.latest_karya;

      if (hist) {
        setHistoryLoadedNotice(true);
        setExistingFileUrls(String(hist.upload_persetujuan || '').trim());
        setAmanah(String(hist.amanah || '').trim());
        setWaktuBerkantorJam(String(hist.waktu_berkantor_jam ?? ''));
        setKhotbahJumat(String(hist.khotbah_jumat ?? ''));
        setTaklimTablig(String(hist.taklim_tablig ?? ''));
        setKegiatanLainnya(String(hist.kegiatan_lainnya ?? ''));
        setKetidakhadiranTarbiyah(String(hist.ketidakhadiran_tarbiyah ?? ''));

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
        onToast(`Riwayat laporan ${selectedBulan} dimuat otomatis (mode pembaruan).`);
      }

      const sourceKarya = hist || latestKarya || null;
      if (sourceKarya) {
        setKaryaQuran(parseKaryaRincian(sourceKarya.a1_rincian));
        setKaryaMurabbi(parseKaryaRincian(sourceKarya.a2_rincian));
        setKaryaPengurus(parseKaryaRincian(sourceKarya.a3_rincian));
        setKaryaStiba(parseKaryaRincian(sourceKarya.a4_rincian));
        setKaryaDai(parseKaryaRincian(sourceKarya.a5_rincian));
      }

      setStep('form');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setCheckingHistory(false);
    }
  };

  // Photo upload & Canvas compression (max 5 photos)
  const handleFilesChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files || []);
    if (files.length === 0) return;
    if (files.length + uploadedFiles.length > 5) {
      onToast('Maksimal 5 foto persetujuan pimpinan.');
      e.target.value = '';
      return;
    }
    setCompressingPhotos(true);
    try {
      const compressed = await Promise.all(files.map((f) => compressApprovalPhoto(f)));
      setUploadedFiles((prev) => [...prev, ...compressed].slice(0, 5));
    } catch {
      onToast('Sebagian foto gagal diproses. Pastikan format JPG atau PNG.');
    } finally {
      setCompressingPhotos(false);
      e.target.value = '';
    }
  };

  // Dynamic row adders with previous-row completeness check
  const addKaryaRow = (
    list: KaryaRowItem[],
    setter: React.Dispatch<React.SetStateAction<KaryaRowItem[]>>
  ) => {
    if (list.length > 0) {
      const last = list[list.length - 1];
      if (!last.nama.trim() || !last.wa.trim()) {
        onToast('Isi Nama dan No WA pada baris sebelumnya terlebih dahulu.');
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
        onToast('Isi Nama Tokoh/Instansi dan Hasil pada baris sebelumnya terlebih dahulu.');
        return;
      }
    }
    setter((prev) => [...prev, { id: createRowUid(), nama: '', hasil: '' }]);
  };

  const addSharingRow = () => {
    if (sharingRows.length > 0) {
      const last = sharingRows[sharingRows.length - 1];
      if (!last.daiVal.includes(' - ') || !last.hasil.trim()) {
        onToast('Pilih Dai dari daftar dan isi Hasil Sharing pada baris sebelumnya terlebih dahulu.');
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
        onToast('Isi data Halaqah Tarbiyah sebelumnya terlebih dahulu.');
        return;
      }
    }
    setHalaqahTarbiyah((prev) => [...prev, { id: createRowUid(), peserta: '', aktif: '' }]);
  };

  const addHalaqahQuranRow = () => {
    if (halaqahQuran.length > 0) {
      const last = halaqahQuran[halaqahQuran.length - 1];
      if (!last.jenis || !last.peserta.trim() || !last.aktif.trim()) {
        onToast('Isi data Halaqah Quran sebelumnya terlebih dahulu.');
        return;
      }
    }
    setHalaqahQuran((prev) => [
      ...prev,
      { id: createRowUid(), jenis: '', peserta: '', aktif: '' },
    ]);
  };

  // Strict validation & payload builder
  const buildValidatedPayload = (): { payload?: KinerjaSavePayload; error?: string } => {
    if (uploadedFiles.length === 0 && !existingFileUrls.trim()) {
      return { error: 'Upload minimal 1 foto persetujuan pimpinan terlebih dahulu.' };
    }
    if (!amanah.trim()) {
      return { error: 'Amanah Struktural wajib dipilih.' };
    }
    if (!waktuBerkantorJam.trim()) {
      return { error: 'Jumlah Jam Berkantor wajib diisi (isi 0 jika belum ada).' };
    }
    if (!khotbahJumat.trim()) {
      return { error: 'Khotbah Jumat (Kali) wajib diisi (isi 0 jika tidak ada, maks 5).' };
    }
    if (!taklimTablig.trim()) {
      return { error: 'Taklim / Tablig Akbar (Kali) wajib diisi (isi 0 jika tidak ada).' };
    }
    if (!ketidakhadiranTarbiyah.trim()) {
      return { error: 'Ketidakhadiran Tarbiyah (Kali) wajib diisi (isi 0 jika hadir penuh, maks 5).' };
    }

    const validateKaryaList = (rows: KaryaRowItem[], label: string) => {
      if (rows.length === 0) return { jml: 0, rincian: '-' };
      const lines: string[] = [];
      for (const r of rows) {
        const n = r.nama.trim().toUpperCase();
        const w = normalizeKinerjaWaInput(r.wa);
        if (!isValidName(n)) {
          throw new Error(
            `${label}: Nama "${r.nama || '(kosong)'}" tidak valid (minimal 3 huruf tanpa angka, dan bukan kata negatif).`
          );
        }
        if (!isValidWA(w)) {
          throw new Error(
            `${label}: Nomor WA "${r.wa || '(kosong)'}" tidak valid (gunakan format nomor HP 08.../628... yang benar).`
          );
        }
        lines.push(`${n} - ${w}`);
      }
      return { jml: rows.length, rincian: lines.join('\n') };
    };

    const validateSilaList = (rows: SilaRowItem[], label: string) => {
      if (rows.length === 0) return { jml: 0, rincian: '-' };
      const lines: string[] = [];
      for (const r of rows) {
        const n = r.nama.trim().toUpperCase();
        const h = r.hasil.trim();
        if (!isValidName(n)) {
          throw new Error(
            `${label}: Nama "${r.nama || '(kosong)'}" tidak valid (minimal 3 huruf tanpa angka, bukan kata negatif).`
          );
        }
        if (h.length < 10) {
          throw new Error(
            `${label}: Jelaskan hasil silaturahmi dengan ${n} minimal 10 karakter.`
          );
        }
        lines.push(`${n} - ${h}`);
      }
      return { jml: rows.length, rincian: lines.join('\n') };
    };

    try {
      const dQuran = validateKaryaList(karyaQuran, 'Pengajar Al-Quran');
      const dMurabbi = validateKaryaList(karyaMurabbi, 'Murabbi / Pra Murabbi');
      const dPengurus = validateKaryaList(karyaPengurus, 'Pengurus / Pra Pengurus');
      const dStiba = validateKaryaList(karyaStiba, 'Camaba STIBA');
      const dDai = validateKaryaList(karyaDai, 'Camaba Sekolah Dai');
      const dSilaIn = validateSilaList(silaInternal, 'Silaturahmi Internal');
      const dSilaEx = validateSilaList(silaEksternal, 'Silaturahmi Eksternal');

      // Validate Sharing Dai
      let sharingJml = 0;
      let sharingRincian = '-';
      if (sharingRows.length > 0) {
        const arr: string[] = [];
        for (const r of sharingRows) {
          if (!r.daiVal.includes(' - ')) {
            throw new Error(
              'Terdapat pilihan Sharing Dai yang belum sempurna. Ketik nama Dai lalu WAJIB klik namanya dari daftar dropdown.'
            );
          }
          if (r.hasil.trim().length < 10) {
            throw new Error(
              `Hasil sharing bersama ${r.daiDisplay} harus dijelaskan minimal 10 karakter.`
            );
          }
          arr.push(`${r.daiVal} - ${r.hasil.trim()}`);
        }
        sharingJml = arr.length;
        sharingRincian = arr.join('\n');
      }

      // Validate Halaqah Tarbiyah
      for (let i = 0; i < halaqahTarbiyah.length; i++) {
        const r = halaqahTarbiyah[i];
        if (!r.peserta.trim() || !r.aktif.trim()) {
          throw new Error(`Halaqah Tarbiyah baris #${i + 1}: Jumlah peserta dan aktif wajib diisi.`);
        }
        if (parseInt(r.aktif, 10) > parseInt(r.peserta, 10)) {
          throw new Error(
            `Halaqah Tarbiyah baris #${i + 1}: Peserta aktif tidak boleh melebihi jumlah peserta.`
          );
        }
      }

      // Validate Halaqah Quran
      for (let i = 0; i < halaqahQuran.length; i++) {
        const r = halaqahQuran[i];
        if (!r.jenis || !r.peserta.trim() || !r.aktif.trim()) {
          throw new Error(
            `Halaqah Quran baris #${i + 1}: Jenis (Dirosa/Tahsin), peserta, dan aktif wajib diisi.`
          );
        }
        if (parseInt(r.aktif, 10) > parseInt(r.peserta, 10)) {
          throw new Error(
            `Halaqah Quran baris #${i + 1}: Peserta aktif tidak boleh melebihi jumlah peserta.`
          );
        }
      }

      const payload: KinerjaSavePayload = {
        id_pengguna: currentUser.id,
        nama_dai: currentUser.namaLengkap,
        bulan_laporan: selectedBulan,
        amanah: amanah.trim(),
        files: uploadedFiles,
        existing_file_urls: existingFileUrls,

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
      };

      return { payload };
    } catch (err) {
      return { error: err instanceof Error ? err.message : String(err) };
    }
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setValidationError(null);
    const check = buildValidatedPayload();
    if (check.error) {
      setValidationError(check.error);
      onToast(check.error);
      return;
    }
    setConfirmModalOpen(true);
  };

  const handleConfirmSave = async () => {
    const check = buildValidatedPayload();
    if (!check.payload) {
      setConfirmModalOpen(false);
      setValidationError(check.error || 'Data formulir belum lengkap.');
      return;
    }
    setSaving(true);
    try {
      const res = await apiService.saveKinerjaLaporan(check.payload);
      if (!res.ok) {
        setConfirmModalOpen(false);
        const errText = res.error || 'Gagal menyimpan laporan kinerja ke server.';
        setValidationError(errText);
        onToast(errText);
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
      setStep('success');
      onToast(res.message || `Laporan bulan ${selectedBulan} berhasil dikirim.`);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } finally {
      setSaving(false);
    }
  };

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
            className="inline-block text-[11px] font-bold px-2.5 py-0.5 rounded-full mb-2"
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

  // --- STEP 3: SUCCESS PAGE WITH 2 DISTINCT CONFIRMATION BUTTONS ---
  if (step === 'success' && lastSubmittedPayload) {
    const lajnahBtnLabel =
      initData?.config?.nama_tombol_sukses?.trim() || 'Konfirmasi ke Lajnah Dai';
    const lajnahHref = buildLajnahConfirmUrl(initData?.config, {
      namaDai: lastSubmittedPayload.nama_dai,
      daiId: lastSubmittedPayload.id_pengguna,
      bulan: lastSubmittedPayload.bulan_laporan,
    });

    const pimpinanBtnLabel =
      initData?.config?.nama_tombol_pimpinan || 'Konfirmasi ke Pimpinan Tempat Tugas';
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
            dikirim dan disimpan dengan aman.
          </p>
          {lastSubmittedId && (
            <p className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
              ID Laporan: {lastSubmittedId}
            </p>
          )}
        </div>

        {/* 2 Distinct Confirmation Buttons */}
        <div
          className={`grid grid-cols-1 ${showPimpinanBtn ? 'sm:grid-cols-2' : ''} gap-3 pt-2`}
        >
          {/* Button 1: Konfirmasi ke Lajnah Dai */}
          <a
            href={lajnahHref}
            target="_blank"
            rel="noopener noreferrer"
            className="btn-primary flex flex-col items-center justify-center gap-1.5 rounded-xl px-4 py-4 text-center shadow-sm hover:opacity-95 transition-opacity"
          >
            <div className="inline-flex items-center gap-2 text-sm font-bold">
              <MessageCircle className="h-4 w-4 shrink-0" />
              <span>{lajnahBtnLabel}</span>
            </div>
            <span className="text-[11px] opacity-90">
              Konfirmasi standar ke Lajnah Dai Pusat
            </span>
          </a>

          {/* Button 2: Konfirmasi ke Pimpinan Tempat Tugas */}
          {showPimpinanBtn &&
            (pimpinanHref ? (
              <a
                href={pimpinanHref}
                target="_blank"
                rel="noopener noreferrer"
                className="flex flex-col items-center justify-center gap-1.5 rounded-xl px-4 py-4 text-center border-2 transition-colors hover:opacity-95"
                style={{
                  borderColor: 'var(--accent-primary)',
                  backgroundColor: 'var(--accent-soft)',
                  color: 'var(--accent-primary)',
                }}
              >
                <div className="inline-flex items-center gap-2 text-sm font-bold">
                  <Send className="h-4 w-4 shrink-0" />
                  <span>{pimpinanBtnLabel}</span>
                </div>
                <span className="text-[11px] font-medium opacity-90">
                  {lastSubmittedPayload.nama_pimpinan
                    ? `${lastSubmittedPayload.nama_pimpinan} (${normalizeKinerjaWaInput(effectivePimpinanWa)})`
                    : `WA ${normalizeKinerjaWaInput(effectivePimpinanWa)} · Berisi seluruh daftar isian`}
                </span>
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
                  Isi nomor WA di atas untuk langsung mengirim teks lengkap laporan ke Pimpinan, atau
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
                Ringkasan Teks untuk Pimpinan Tempat Tugas
              </div>
              <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Berisi daftar lengkap seluruh isian laporan kinerja bulan {lastSubmittedPayload.bulan_laporan}.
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
            <span>Isi / Edit Laporan Bulan Lain</span>
          </button>
        </div>
      </div>
    );
  }

  // --- STEP 1: PILIH BULAN LAPORAN ---
  if (step === 'month') {
    return (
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
            <strong>{currentUser.namaLengkap}</strong>.
          </p>
        </div>

        <div className="text-left space-y-1.5">
          <label className="block text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
            Bulan Laporan Aktif
          </label>
          <select
            value={selectedBulan}
            onChange={(e) => setSelectedBulan(e.target.value)}
            disabled={initLoading || checkingHistory}
            className="input-field w-full px-4 py-3 text-sm font-semibold text-center"
          >
            <option value="">
              {initLoading ? '-- Memuat Daftar Bulan --' : '-- Pilih Bulan Laporan --'}
            </option>
            {activeMonths.map((b) => (
              <option key={b} value={b}>
                {b}
              </option>
            ))}
          </select>
        </div>

        <button
          type="button"
          onClick={handleProceedMonth}
          disabled={!selectedBulan || checkingHistory || initLoading}
          className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-5 py-3 text-sm font-bold cursor-pointer disabled:opacity-50"
        >
          {checkingHistory ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" />
              <span>Mengecek Riwayat Laporan...</span>
            </>
          ) : (
            <>
              <span>Lanjut ke Formulir</span>
              <ArrowRight className="h-4 w-4" />
            </>
          )}
        </button>
      </div>
    );
  }

  // --- STEP 2: FULL PERFORMANCE REPORT FORM ---
  const existingUrlList = splitPhotoUrls(existingFileUrls);

  return (
    <div className="space-y-5">
      {/* Contextual Greeting Banner */}
      <div
        className="surface-card p-4 sm:p-5 border-l-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{ borderLeftColor: 'var(--accent-primary)' }}
      >
        <div className="space-y-1">
          <p className="text-sm" style={{ color: 'var(--text-primary)' }}>
            Ahlan wa sahlan, <strong>{currentUser.namaLengkap}</strong>{' '}
            <span className="font-mono-code text-xs" style={{ color: 'var(--text-muted)' }}>
              ({currentUser.id})
            </span>
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--text-secondary)' }}>
            <span>
              Penempatan: <strong>{penempatanText}</strong>
            </span>
            <span>
              Bulan Laporan: <strong className="uppercase">{selectedBulan}</strong>
            </span>
          </div>
          {historyLoadedNotice && (
            <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400">
              Riwayat laporan bulan {selectedBulan} ditemukan dan dimuat otomatis — Anda dapat
              memperbarui isian lalu menyimpan kembali.
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={() => setStep('month')}
          className="inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer self-start sm:self-center shrink-0"
          style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          <span>Ganti Bulan</span>
        </button>
      </div>

      {validationError && (
        <div className="rounded-xl border border-red-300 bg-red-50 dark:bg-red-950/30 dark:border-red-800 p-4 flex items-start gap-2.5 text-xs text-red-700 dark:text-red-300">
          <AlertCircle className="h-4 w-4 shrink-0 mt-0.5" />
          <div className="flex-1 font-medium">{validationError}</div>
          <button
            type="button"
            onClick={() => setValidationError(null)}
            className="p-0.5 hover:opacity-70 cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      <form onSubmit={handleRequestSubmit} className="space-y-6" noValidate>
        {/* 1. UPLOAD PERSETUJUAN PIMPINAN */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Camera className="h-4 w-4" />
            <span>Upload Persetujuan Pimpinan *</span>
          </h3>
          <div
            className="rounded-xl border-2 border-dashed p-5 text-center space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
              Maksimal 5 Foto (JPG/PNG). Ukuran foto akan dikompres otomatis sebelum dikirim ke
              Google Drive.
            </p>
            <input
              ref={fileInputRef}
              type="file"
              multiple
              accept="image/jpeg,image/png"
              onChange={handleFilesChange}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={compressingPhotos || uploadedFiles.length >= 5}
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {compressingPhotos ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Mengkompres Foto...</span>
                </>
              ) : (
                <>
                  <Camera className="h-3.5 w-3.5" />
                  <span>Pilih Foto Persetujuan ({uploadedFiles.length}/5)</span>
                </>
              )}
            </button>

            {uploadedFiles.length > 0 && (
              <div className="flex flex-wrap justify-center gap-3 pt-2">
                {uploadedFiles.map((f, idx) => (
                  <div
                    key={`${f.name}-${idx}`}
                    className="relative w-24 h-24 rounded-lg overflow-hidden border shadow-xs"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <img src={f.base64} alt={f.name} className="w-full h-full object-cover" />
                    <button
                      type="button"
                      onClick={() =>
                        setUploadedFiles((prev) => prev.filter((_, i) => i !== idx))
                      }
                      className="absolute top-0 right-0 bg-red-600 text-white w-6 h-6 rounded-bl-lg flex items-center justify-center cursor-pointer"
                      aria-label="Hapus foto"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {existingUrlList.length > 0 && (
              <div className="pt-2 space-y-1.5">
                <p className="text-xs font-semibold text-emerald-700 dark:text-emerald-400 inline-flex items-center gap-1.5">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  <span>
                    {existingUrlList.length} file persetujuan bulan ini sudah tersimpan di Drive
                    (biarkan kosong jika tidak ingin mengganti).
                  </span>
                </p>
                <div className="flex flex-wrap justify-center gap-2">
                  {existingUrlList.map((url, idx) => (
                    <a
                      key={url}
                      href={url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1 text-[11px] font-semibold hover:underline"
                      style={{
                        borderColor: 'var(--border-subtle)',
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <span>Lampiran #{idx + 1}</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        {/* 2. IDENTITAS */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <BadgeCheck className="h-4 w-4" />
            <span>Identitas</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                Nama Dai
              </label>
              <input
                type="text"
                value={currentUser.namaLengkap}
                readOnly
                className="input-field w-full px-3 py-2 text-xs font-bold opacity-80"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                Penempatan
              </label>
              <input
                type="text"
                value={penempatanText}
                readOnly
                className="input-field w-full px-3 py-2 text-xs font-bold opacity-80"
              />
            </div>
            <div>
              <label className="block text-[11px] font-semibold uppercase mb-1" style={{ color: 'var(--text-primary)' }}>
                Amanah Struktural <span className="text-red-500">*</span>
              </label>
              <select
                value={amanah}
                onChange={(e) => setAmanah(e.target.value)}
                required
                className="input-field w-full px-3 py-2 text-xs font-semibold"
              >
                <option value="">-- Pilih Amanah --</option>
                {amanahOptions.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </section>

        {/* 3. KARYA UNGGULAN (5 KATEGORI) */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Star className="h-4 w-4" />
            <span>Karya Unggulan</span>
          </h3>
          <div className="space-y-3.5">
            {(
              [
                { title: '1. Pengajar Al-Quran', list: karyaQuran, setter: setKaryaQuran },
                { title: '2. Murabbi / Pra Murabbi', list: karyaMurabbi, setter: setKaryaMurabbi },
                { title: '3. Pengurus / Pra Pengurus', list: karyaPengurus, setter: setKaryaPengurus },
                { title: '4. Camaba STIBA', list: karyaStiba, setter: setKaryaStiba },
                { title: '5. Camaba Sekolah Dai', list: karyaDai, setter: setKaryaDai },
              ] as const
            ).map((group) => (
              <div
                key={group.title}
                className="rounded-xl border p-3.5 space-y-2.5"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {group.title}{' '}
                    <span className="font-mono-code font-normal" style={{ color: 'var(--text-muted)' }}>
                      ({group.list.length})
                    </span>
                  </h4>
                  <button
                    type="button"
                    onClick={() => addKaryaRow(group.list, group.setter)}
                    className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah Data</span>
                  </button>
                </div>
                {group.list.length > 0 && (
                  <div className="space-y-2">
                    {group.list.map((row) => (
                      <div key={row.id} className="flex flex-col sm:flex-row gap-2 items-stretch sm:items-center">
                        <input
                          type="text"
                          placeholder="Nama Lengkap"
                          value={row.nama}
                          onChange={(e) => {
                            const cleaned = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                            group.setter((prev) =>
                              prev.map((x) => (x.id === row.id ? { ...x, nama: cleaned } : x))
                            );
                          }}
                          className="input-field flex-1 px-3 py-2 text-xs uppercase"
                        />
                        <input
                          type="text"
                          inputMode="numeric"
                          placeholder="No WA (08... / 628...)"
                          value={row.wa}
                          onChange={(e) => {
                            const cleaned = normalizeKinerjaWaInput(e.target.value);
                            group.setter((prev) =>
                              prev.map((x) => (x.id === row.id ? { ...x, wa: cleaned } : x))
                            );
                          }}
                          className="input-field sm:w-52 px-3 py-2 text-xs font-mono-code"
                        />
                        <button
                          type="button"
                          onClick={() =>
                            group.setter((prev) => prev.filter((x) => x.id !== row.id))
                          }
                          className="inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-red-600 hover:bg-red-500/10 cursor-pointer"
                          style={{ borderColor: 'var(--border-subtle)' }}
                          aria-label="Hapus baris"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 4. AKTIVITAS BERKANTOR & SHARING DAI */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Building2 className="h-4 w-4" />
            <span>Aktivitas Berkantor</span>
          </h3>

          <div className="max-w-xs">
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Jumlah Jam Berkantor <span className="text-red-500">*</span>
            </label>
            <input
              type="text"
              inputMode="numeric"
              value={waktuBerkantorJam}
              onChange={(e) => setWaktuBerkantorJam(e.target.value.replace(/[^0-9]/g, ''))}
              placeholder="Contoh: 40"
              required
              className="input-field w-full px-3.5 py-2.5 text-sm tabular-nums"
            />
          </div>

          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Sharing Inspirasi Bersama Dai di DPW Lainnya ({sharingRows.length})
              </h4>
              <button
                type="button"
                onClick={addSharingRow}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Sharing</span>
              </button>
            </div>

            {sharingRows.length > 0 && (
              <div className="space-y-2.5">
                {sharingRows.map((row) => {
                  const q = row.daiDisplay.toLowerCase().trim();
                  const matches = daiDirectory
                    .filter((d) => d.nama.toLowerCase().includes(q) || d.id.toLowerCase().includes(q))
                    .slice(0, 30);
                  const isOpen = openSharingDropdownId === row.id;

                  return (
                    <div
                      key={row.id}
                      className="flex flex-col md:flex-row gap-2 items-stretch md:items-center pb-2 border-b last:border-b-0 last:pb-0"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <div className="relative w-full md:w-72">
                        <input
                          type="text"
                          placeholder="-- Ketik & Pilih Nama Dai --"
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
                          }}
                          onBlur={() => {
                            window.setTimeout(() => {
                              setOpenSharingDropdownId((cur) => (cur === row.id ? null : cur));
                              setSharingRows((prev) =>
                                prev.map((x) => {
                                  if (x.id !== row.id) return x;
                                  if (!x.daiVal.includes(' - ') && x.daiDisplay.length >= 5) {
                                    return { ...x, daiDisplay: '', daiVal: '' };
                                  }
                                  return x;
                                })
                              );
                            }, 200);
                          }}
                          className="input-field w-full px-3 py-2 text-xs"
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
                                Dai tidak ditemukan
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
                      </div>

                      <input
                        type="text"
                        placeholder="Hasil Sharing Singkat (min. 10 karakter)"
                        value={row.hasil}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSharingRows((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, hasil: val } : x))
                          );
                        }}
                        className="input-field flex-1 px-3 py-2 text-xs"
                      />

                      <button
                        type="button"
                        onClick={() =>
                          setSharingRows((prev) => prev.filter((x) => x.id !== row.id))
                        }
                        className="inline-flex items-center justify-center gap-1 rounded-lg border px-2.5 py-2 text-xs font-semibold text-red-600 hover:bg-red-500/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span className="md:hidden">Hapus</span>
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* 5. HALAQAH TARBIYAH & QURAN */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Users className="h-4 w-4" />
            <span>Halaqah Tarbiyah &amp; Quran</span>
          </h3>

          {/* Halaqah Tarbiyah */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Halaqah Tarbiyah
              </h4>
              <button
                type="button"
                onClick={addHalaqahTarbRow}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Halaqah</span>
              </button>
            </div>

            {halaqahTarbiyah.length > 0 && (
              <div className="space-y-2.5">
                {halaqahTarbiyah.map((row, idx) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-lg border p-3"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <div className="sm:col-span-2 text-xs font-bold" style={{ color: 'var(--text-secondary)' }}>
                      Halaqah #{idx + 1}
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Jml Peserta *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.peserta}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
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
                        }}
                        className="input-field w-full px-3 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Peserta Aktif *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.aktif}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
                          const maxP = parseInt(row.peserta || '0', 10);
                          const nextA = v !== '' && parseInt(v, 10) > maxP ? String(maxP) : v;
                          if (v !== '' && parseInt(v, 10) > maxP) {
                            onToast('Peserta aktif tidak boleh melebihi jumlah peserta.');
                          }
                          setHalaqahTarbiyah((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, aktif: nextA } : x))
                          );
                        }}
                        className="input-field w-full px-3 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setHalaqahTarbiyah((prev) => prev.filter((x) => x.id !== row.id))
                        }
                        className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 text-red-600 hover:bg-red-500/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div
              className="grid grid-cols-3 gap-3 rounded-xl p-3 border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Halaqah
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.halaqah}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Peserta
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.peserta}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Aktif
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c1Totals.aktif}
                </div>
              </div>
            </div>
          </div>

          {/* Halaqah Quran */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Halaqah Quran (Dirosa &amp; Tahsin)
              </h4>
              <button
                type="button"
                onClick={addHalaqahQuranRow}
                className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                style={{ color: 'var(--accent-primary)' }}
              >
                <Plus className="h-3.5 w-3.5" />
                <span>Tambah Halaqah</span>
              </button>
            </div>

            {halaqahQuran.length > 0 && (
              <div className="space-y-2.5">
                {halaqahQuran.map((row) => (
                  <div
                    key={row.id}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 items-end rounded-lg border p-3"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface)',
                    }}
                  >
                    <div className="sm:col-span-4">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Jenis *
                      </label>
                      <select
                        value={row.jenis}
                        onChange={(e) => {
                          const v = e.target.value as '' | 'Dirosa' | 'Tahsin';
                          setHalaqahQuran((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, jenis: v } : x))
                          );
                        }}
                        className="input-field w-full px-3 py-1.5 text-xs"
                      >
                        <option value="">- Pilih -</option>
                        <option value="Dirosa">Dirosa</option>
                        <option value="Tahsin">Tahsin</option>
                      </select>
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Peserta *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.peserta}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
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
                        }}
                        className="input-field w-full px-3 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-3">
                      <label className="block text-[11px] mb-1" style={{ color: 'var(--text-muted)' }}>
                        Aktif *
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={row.aktif}
                        onChange={(e) => {
                          const v = e.target.value.replace(/[^0-9]/g, '');
                          const maxP = parseInt(row.peserta || '0', 10);
                          const nextA = v !== '' && parseInt(v, 10) > maxP ? String(maxP) : v;
                          if (v !== '' && parseInt(v, 10) > maxP) {
                            onToast('Peserta aktif tidak boleh melebihi jumlah peserta.');
                          }
                          setHalaqahQuran((prev) =>
                            prev.map((x) => (x.id === row.id ? { ...x, aktif: nextA } : x))
                          );
                        }}
                        className="input-field w-full px-3 py-1.5 text-xs tabular-nums"
                      />
                    </div>
                    <div className="sm:col-span-2 flex justify-end">
                      <button
                        type="button"
                        onClick={() =>
                          setHalaqahQuran((prev) => prev.filter((x) => x.id !== row.id))
                        }
                        className="inline-flex items-center justify-center rounded-lg border px-2.5 py-1.5 text-red-600 hover:bg-red-500/10 cursor-pointer"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <div
              className="grid grid-cols-3 gap-3 rounded-xl p-3 border"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total HQ
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalH}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaH} · Tahsin {c2Totals.tahsinH}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Peserta
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalP}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaP} · Tahsin {c2Totals.tahsinP}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  Total Aktif
                </div>
                <div className="text-lg font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                  {c2Totals.totalA}
                </div>
                <div className="text-[10px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                  Dirosa {c2Totals.dirosaA} · Tahsin {c2Totals.tahsinA}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 6. DAKWAH UMUM */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Megaphone className="h-4 w-4" />
            <span>Dakwah Umum</span>
          </h3>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Khotbah Jumat (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={khotbahJumat}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9]/g, '');
                  setKhotbahJumat(v !== '' && parseInt(v, 10) > 5 ? '5' : v);
                }}
                placeholder="Maksimal 5"
                required
                className="input-field w-full px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Taklim / Tablig Akbar (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={taklimTablig}
                onChange={(e) => setTaklimTablig(e.target.value.replace(/[^0-9]/g, ''))}
                placeholder="Contoh: 4"
                required
                className="input-field w-full px-3.5 py-2.5 text-sm tabular-nums"
              />
            </div>
          </div>
        </section>

        {/* 7. SILATURAHMI */}
        <section className="surface-card p-5 sm:p-6 space-y-4">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <Handshake className="h-4 w-4" />
            <span>Silaturahmi</span>
          </h3>
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
            {(
              [
                { title: 'Internal', list: silaInternal, setter: setSilaInternal },
                { title: 'Eksternal', list: silaEksternal, setter: setSilaEksternal },
              ] as const
            ).map((grp) => (
              <div
                key={grp.title}
                className="rounded-xl border p-4 space-y-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between gap-2 border-b pb-2" style={{ borderColor: 'var(--border-subtle)' }}>
                  <h4 className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    {grp.title} ({grp.list.length})
                  </h4>
                  <button
                    type="button"
                    onClick={() => addSilaRow(grp.list, grp.setter)}
                    className="inline-flex items-center gap-1 text-xs font-bold cursor-pointer hover:underline"
                    style={{ color: 'var(--accent-primary)' }}
                  >
                    <Plus className="h-3.5 w-3.5" />
                    <span>Tambah {grp.title}</span>
                  </button>
                </div>

                {grp.list.length > 0 && (
                  <div className="space-y-2.5">
                    {grp.list.map((row) => (
                      <div key={row.id} className="space-y-2 pb-2.5 border-b last:border-b-0 last:pb-0" style={{ borderColor: 'var(--border-subtle)' }}>
                        <div className="flex gap-2">
                          <input
                            type="text"
                            placeholder="Nama Tokoh / Instansi"
                            value={row.nama}
                            onChange={(e) => {
                              const cleaned = e.target.value.replace(/[0-9]/g, '').toUpperCase();
                              grp.setter((prev) =>
                                prev.map((x) => (x.id === row.id ? { ...x, nama: cleaned } : x))
                              );
                            }}
                            className="input-field flex-1 px-3 py-2 text-xs uppercase"
                          />
                          <button
                            type="button"
                            onClick={() =>
                              grp.setter((prev) => prev.filter((x) => x.id !== row.id))
                            }
                            className="inline-flex items-center justify-center rounded-lg border px-2.5 py-2 text-red-600 hover:bg-red-500/10 cursor-pointer"
                            style={{ borderColor: 'var(--border-subtle)' }}
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                        <input
                          type="text"
                          placeholder="Hasil Singkat (min. 10 karakter)"
                          value={row.hasil}
                          onChange={(e) => {
                            const val = e.target.value;
                            grp.setter((prev) =>
                              prev.map((x) => (x.id === row.id ? { ...x, hasil: val } : x))
                            );
                          }}
                          className="input-field w-full px-3 py-2 text-xs"
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>
            ))}
          </div>
        </section>

        {/* 8. LAINNYA, TARBIYAH & PIMPINAN */}
        <section className="surface-card p-5 sm:p-6 space-y-5">
          <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--accent-primary)' }}>
            <ListChecks className="h-4 w-4" />
            <span>Lainnya, Pembinaan &amp; Pimpinan</span>
          </h3>

          <div>
            <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
              Kegiatan Lainnya
            </label>
            <input
              type="text"
              value={kegiatanLainnya}
              onChange={(e) => setKegiatanLainnya(e.target.value)}
              placeholder="Tuliskan kegiatan lainnya jika ada..."
              className="input-field w-full px-3.5 py-2.5 text-xs sm:text-sm"
            />
          </div>

          <div
            className="rounded-xl border p-4 space-y-4"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div className="max-w-xs">
              <label className="block text-xs font-semibold mb-1.5" style={{ color: 'var(--text-primary)' }}>
                Ketidakhadiran Tarbiyah (Kali) <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={ketidakhadiranTarbiyah}
                onChange={(e) => {
                  const v = e.target.value.replace(/[^0-9]/g, '');
                  setKetidakhadiranTarbiyah(v !== '' && parseInt(v, 10) > 5 ? '5' : v);
                }}
                placeholder="Maksimal 5"
                required
                className="input-field w-full px-3.5 py-2 text-sm tabular-nums"
              />
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-3 opacity-80">
              <div>
                <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Marhalah (Profil)
                </label>
                <input type="text" value={marhalahVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  Nama Murabbi (Profil)
                </label>
                <input type="text" value={namaMurabbiVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs" />
              </div>
              <div>
                <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                  WA Murabbi (Profil)
                </label>
                <input type="text" value={waMurabbiVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs font-mono-code" />
              </div>
            </div>
          </div>

          <div
            className="rounded-xl border p-4 grid grid-cols-1 md:grid-cols-3 gap-3 opacity-85"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <div>
              <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                Nama Pimpinan Tempat Tugas
              </label>
              <input type="text" value={namaPimpinanVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                Jabatan Pimpinan
              </label>
              <input type="text" value={jabatanPimpinanVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs" />
            </div>
            <div>
              <label className="block text-[10px] font-semibold uppercase mb-1" style={{ color: 'var(--text-muted)' }}>
                WA Pimpinan (Tujuan Konfirmasi)
              </label>
              <input type="text" value={waPimpinanVal || '-'} readOnly className="input-field w-full px-3 py-2 text-xs font-mono-code" />
            </div>
          </div>
        </section>

        {/* SUBMIT CTA */}
        <div className="pt-2">
          <button
            type="submit"
            disabled={saving}
            className="btn-primary w-full inline-flex items-center justify-center gap-2.5 rounded-xl px-6 py-4 text-sm sm:text-base font-extrabold uppercase tracking-wide shadow-lg cursor-pointer disabled:opacity-60"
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
            Laporan kinerja akan dikirim ke pangkalan data Google Sheets &amp; foto persetujuan
            diarsipkan ke Google Drive. Setelah tersimpan, Anda dapat langsung mengonfirmasi ke{' '}
            <strong>Lajnah Dai</strong> dan <strong>Pimpinan Tempat Tugas</strong>.
          </p>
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
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Mengirim Laporan...</span>
                </>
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
