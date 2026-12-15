import React, { useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  AlertCircle,
  BookOpen,
  Building2,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  CreditCard,
  Download,
  Edit3,
  Eye,
  FileSpreadsheet,
  Filter,
  Heart,
  IdCard,
  Image as ImageIcon,
  Loader2,
  Lock,
  MapPin,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  Upload,
  User,
  Users,
  UsersRound,
  X,
  ZoomIn,
} from 'lucide-react';
import { AppModal } from '../components/AppModal';
import { SyariAvatar } from '../components/BrandMark';
import {
  SortableHeader,
  TablePagination,
  TableSkeletonRows,
  useDataTable,
} from '../components/DataTableControls';
import { ImageCropperModal } from '../components/ImageCropperModal';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { WilayahPicker } from '../components/WilayahPicker';
import {
  wilayahService,
  type WilayahMaster,
  type WilayahSelection,
} from '../services/wilayahService';
import type {
  AuthRole,
  KelompokDai,
  ProfileSaveExtras,
  SpouseProfileItem,
  UserAccount,
} from '../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../utils/formatters';
import { getGenderTerms } from '../utils/genderLabels';
import {
  buildDaiKelompokMap,
  KELOMPOK_FILTER_ALL,
  KELOMPOK_FILTER_MY_PJ,
  KELOMPOK_FILTER_UNASSIGNED,
} from '../utils/kelompokHelpers';
import {
  ALUMNI_OPTIONS,
  BANK_OPTIONS,
  BPJS_OPTIONS,
  buildProfileFlatRecord,
  computeProfileCompleteness,
  formatFullNameWithTitles,
  formatProfileTimestampWita,
  getDirectDriveLink,
  getEffectiveSpouseList,
  getTahunDiutusOptions,
  MARHALAH_OPTIONS,
  normalizeDigitsOnly,
  normalizeFlexibleDate,
  normalizeStatusPernikahan,
  PENDIDIKAN_OPTIONS,
  STATUS_PERNIKAHAN_OPTIONS,
  UPDATE_PROFIL_HEADERS,
} from '../utils/profileHelpers';

type ProfileTabKey = 'utama' | 'alamat' | 'keluarga' | 'lainnya';

interface ProfileFormDraft {
  email: string;
  gelarDepan: string;
  namaTanpaGelar: string;
  gelarBelakang: string;
  namaSesuaiKtp: string;
  nik: string;
  fotoKtpUrl: string;
  fotoWajahUrl: string;
  alumni: string;
  tahunDiutus: string;
  pendidikanTerakhir: string;
  tempatLahir: string;
  tanggalLahir: string;
  domisili: WilayahSelection;
  asal: WilayahSelection;
  jenisBpjs: string;
  namaAyahKandung: string;
  namaIbuKandung: string;
  statusPernikahan: 'BELUM MENIKAH' | 'MENIKAH' | 'CERAI HIDUP' | 'CERAI MATI';
  istriList: SpouseProfileItem[];
  marhalah: string;
  namaMurabbi: string;
  waMurabbi: string;
  namaPimpinan: string;
  jabatanPimpinan: string;
  waPimpinan: string;
  rekeningBerkahMobile: string;
  namaBank: string;
  namaBankLainnya: string;
  nomorRekening: string;
  namaPemilik: string;
}

function createDraftFromUser(user: UserAccount): ProfileFormDraft {
  const p = user.profil || ({} as UserAccount['profil']);
  const statusNikah = normalizeStatusPernikahan(p.statusPernikahan);
  const existingSpouses = getEffectiveSpouseList(user);
  const bankVal = p.namaBank || '';
  const isStandardBank = BANK_OPTIONS.includes(bankVal as (typeof BANK_OPTIONS)[number]);

  return {
    email: user.email || '',
    gelarDepan: p.gelarDepan || user.gelarDepan || '',
    namaTanpaGelar: (p.namaLengkapTanpaGelar || user.namaLengkap || '').toUpperCase(),
    gelarBelakang: p.gelarBelakang || user.gelarBelakang || '',
    namaSesuaiKtp: (p.namaSesuaiKtp || '').toUpperCase(),
    nik: normalizeDigitsOnly(p.nik),
    fotoKtpUrl: p.fotoKtpUrl || '',
    fotoWajahUrl: p.fotoWajahUrl || '',
    alumni: p.alumni || p.almamater || '',
    tahunDiutus: p.tahunDiutus || p.tahunTugasMulai || '',
    pendidikanTerakhir: p.pendidikanTerakhir || '',
    tempatLahir: (p.tempatLahir || '').toUpperCase(),
    tanggalLahir: normalizeFlexibleDate(p.tanggalLahir),
    domisili: {
      pulauId: '',
      pulau: '',
      provId: p.domisiliProvId || '',
      provinsi: p.domisiliProvinsi || '',
      kabId: p.domisiliKabId || '',
      kabupaten: p.domisiliKabupaten || '',
      kecId: p.domisiliKecId || '',
      kecamatan: p.domisiliKecamatan || '',
      kelId: p.domisiliKelId || '',
      kelurahan: p.domisiliKelurahan || '',
    },
    asal: {
      pulauId: '',
      pulau: '',
      provId: p.asalProvId || '',
      provinsi: p.asalProvinsi || '',
      kabId: p.asalKabId || '',
      kabupaten: p.asalKabupaten || '',
      kecId: p.asalKecId || '',
      kecamatan: p.asalKecamatan || '',
      kelId: p.asalKelId || '',
      kelurahan: p.asalKelurahan || '',
    },
    jenisBpjs: p.jenisBpjs || '',
    namaAyahKandung: (p.namaAyahKandung || '').toUpperCase(),
    namaIbuKandung: (p.namaIbuKandung || '').toUpperCase(),
    statusPernikahan: statusNikah,
    istriList:
      statusNikah === 'MENIKAH' && existingSpouses.length === 0
        ? [{ nama: '', wa: '', nik: '', tglLahir: '', anak: 0 }]
        : existingSpouses,
    marhalah: p.marhalah || '',
    namaMurabbi: (p.namaMurabbi || '').toUpperCase(),
    waMurabbi: p.waMurabbi ? normalizeWhatsApp(p.waMurabbi) : '',
    namaPimpinan: (p.namaPimpinan || '').toUpperCase(),
    jabatanPimpinan: (p.jabatanPimpinan || '').toUpperCase(),
    waPimpinan: p.waPimpinan ? normalizeWhatsApp(p.waPimpinan) : '',
    rekeningBerkahMobile: normalizeDigitsOnly(p.rekeningBerkahMobile),
    namaBank: bankVal ? (isStandardBank ? bankVal : 'LAINNYA (input manual)') : '',
    namaBankLainnya: bankVal && !isStandardBank ? bankVal.toUpperCase() : (p.namaBankLainnya || '').toUpperCase(),
    nomorRekening: normalizeDigitsOnly(p.nomorRekening),
    namaPemilik: (p.namaPemilik || '').toUpperCase(),
  };
}

function applyDraftToUser(user: UserAccount, draft: ProfileFormDraft): UserAccount {
  const namaTanpaGelar = draft.namaTanpaGelar.trim().toUpperCase();
  const namaBesertaGelar = formatFullNameWithTitles(
    draft.gelarDepan,
    namaTanpaGelar,
    draft.gelarBelakang
  );
  const spouses =
    draft.statusPernikahan === 'MENIKAH'
      ? draft.istriList
          .slice(0, user.gender === 'P' ? 1 : 4)
          .map((s) => ({
            nama: s.nama.trim().toUpperCase(),
            wa: s.wa ? normalizeWhatsApp(s.wa) : '',
            nik: normalizeDigitsOnly(s.nik),
            tglLahir: normalizeFlexibleDate(s.tglLahir),
            anak: Math.max(0, Number(s.anak || 0)),
          }))
          .filter((s) => s.nama || s.wa || s.nik || s.tglLahir || s.anak > 0)
      : [];

  const jumlahIstri = spouses.filter((s) => s.nama.length > 0).length;
  const jumlahAnak = spouses.reduce((sum, s) => sum + Math.max(0, s.anak || 0), 0);
  const composedDomisili = [
    draft.domisili.kelurahan,
    draft.domisili.kecamatan,
    draft.domisili.kabupaten,
    draft.domisili.provinsi,
  ]
    .filter(Boolean)
    .join(', ');

  return {
    ...user,
    email: draft.email.trim(),
    gelarDepan: draft.gelarDepan.trim(),
    gelarBelakang: draft.gelarBelakang.trim(),
    profil: {
      ...user.profil,
      namaLengkapBesertaGelar: namaBesertaGelar,
      namaLengkapTanpaGelar: namaTanpaGelar,
      namaSesuaiKtp: draft.namaSesuaiKtp.trim().toUpperCase(),
      gelarDepan: draft.gelarDepan.trim(),
      gelarBelakang: draft.gelarBelakang.trim(),
      nik: normalizeDigitsOnly(draft.nik),
      fotoKtpUrl: draft.fotoKtpUrl.trim(),
      fotoWajahUrl: draft.fotoWajahUrl.trim(),
      alumni: draft.alumni,
      almamater: draft.alumni,
      tahunDiutus: draft.tahunDiutus,
      tahunTugasMulai: draft.tahunDiutus,
      pendidikanTerakhir: draft.pendidikanTerakhir,
      tempatLahir: draft.tempatLahir.trim().toUpperCase(),
      tanggalLahir: normalizeFlexibleDate(draft.tanggalLahir),
      domisiliProvId: draft.domisili.provId,
      domisiliProvinsi: draft.domisili.provinsi,
      domisiliKabId: draft.domisili.kabId,
      domisiliKabupaten: draft.domisili.kabupaten,
      domisiliKecId: draft.domisili.kecId,
      domisiliKecamatan: draft.domisili.kecamatan,
      domisiliKelId: draft.domisili.kelId,
      domisiliKelurahan: draft.domisili.kelurahan,
      alamatDomisili: composedDomisili || user.profil.alamatDomisili,
      asalProvId: draft.asal.provId,
      asalProvinsi: draft.asal.provinsi,
      asalKabId: draft.asal.kabId,
      asalKabupaten: draft.asal.kabupaten,
      asalKecId: draft.asal.kecId,
      asalKecamatan: draft.asal.kecamatan,
      asalKelId: draft.asal.kelId,
      asalKelurahan: draft.asal.kelurahan,
      jenisBpjs: draft.jenisBpjs,
      namaAyahKandung: draft.namaAyahKandung.trim().toUpperCase(),
      namaIbuKandung: draft.namaIbuKandung.trim().toUpperCase(),
      statusPernikahan: draft.statusPernikahan,
      istriList: spouses,
      jumlahIstri,
      jumlahAnak,
      jumlahTanggungan: jumlahIstri + jumlahAnak,
      marhalah: draft.marhalah,
      namaMurabbi: draft.namaMurabbi.trim().toUpperCase(),
      waMurabbi: draft.waMurabbi ? normalizeWhatsApp(draft.waMurabbi) : '',
      namaPimpinan: draft.namaPimpinan.trim().toUpperCase(),
      jabatanPimpinan: draft.jabatanPimpinan.trim().toUpperCase(),
      waPimpinan: draft.waPimpinan ? normalizeWhatsApp(draft.waPimpinan) : '',
      rekeningBerkahMobile: normalizeDigitsOnly(
        user.profil?.rekeningBerkahMobile || draft.rekeningBerkahMobile
      ),
      namaBank: draft.namaBank,
      namaBankLainnya:
        draft.namaBank === 'LAINNYA (input manual)'
          ? draft.namaBankLainnya.trim().toUpperCase()
          : '',
      nomorRekening: normalizeDigitsOnly(draft.nomorRekening),
      namaPemilik: draft.namaPemilik.trim().toUpperCase(),
    },
  };
}

/* ============================================================================
   DRIVE IMAGE PREVIEW BOX (DENGAN FALLBACK & LIGHTBOX)
   ============================================================================ */

interface ProfilePhotoBoxProps {
  label: string;
  subtitle: string;
  aspect: 'ktp' | 'wajah';
  url: string;
  pendingBase64?: string;
  error?: string;
  editable?: boolean;
  onSelectFile?: (file: File) => void;
  onZoom?: (src: string, title: string) => void;
}

const ProfilePhotoBox: React.FC<ProfilePhotoBoxProps> = ({
  label,
  subtitle,
  aspect,
  url,
  pendingBase64,
  error,
  editable = false,
  onSelectFile,
  onZoom,
}) => {
  const [imgFailed, setImgFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const displaySrc = pendingBase64 || getDirectDriveLink(url);

  useEffect(() => {
    setImgFailed(false);
  }, [displaySrc]);

  return (
    <div
      className={`rounded-xl border p-3.5 space-y-2.5 transition-colors ${
        error ? 'border-red-500 ring-1 ring-red-400/40' : ''
      }`}
      style={{
        backgroundColor: 'var(--bg-surface-muted)',
        borderColor: error ? undefined : 'var(--border-subtle)',
      }}
    >
      <div className="flex items-start justify-between gap-2">
        <div>
          <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
            {label} <span className="text-red-500">*</span>
          </p>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            {subtitle}
          </p>
        </div>
        {pendingBase64 && (
          <span
            className="text-[10px] font-bold px-2 py-0.5 rounded-md"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            Siap Diunggah
          </span>
        )}
      </div>

      <div
        className={`relative mx-auto overflow-hidden rounded-xl border flex items-center justify-center bg-black/[0.03] dark:bg-white/[0.03] ${
          aspect === 'ktp' ? 'w-full max-w-[300px] aspect-[8/5]' : 'w-full max-w-[180px] aspect-[3/4]'
        }`}
        style={{ borderColor: 'var(--border-subtle)' }}
      >
        {displaySrc && !imgFailed ? (
          <>
            <img
              src={displaySrc}
              alt={label}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="w-full h-full object-cover cursor-zoom-in"
              onClick={() => onZoom?.(displaySrc, label)}
            />
            <button
              type="button"
              onClick={() => onZoom?.(displaySrc, label)}
              className="absolute bottom-2 right-2 rounded-lg bg-black/60 hover:bg-black/80 text-white p-1.5 cursor-pointer"
              title="Perbesar foto"
            >
              <ZoomIn className="h-3.5 w-3.5" />
            </button>
          </>
        ) : (
          <div className="flex flex-col items-center justify-center p-4 text-center gap-1.5">
            <ImageIcon className="h-7 w-7 opacity-40" style={{ color: 'var(--text-muted)' }} />
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {displaySrc && imgFailed
                ? 'Pratinjau Drive tidak termuat — unggah ulang atau cek izin file.'
                : 'Belum ada foto diunggah'}
            </span>
          </div>
        )}
      </div>

      {editable && (
        <div>
          <input
            ref={inputRef}
            type="file"
            accept="image/jpeg,image/png,image/jpg,image/webp"
            className="hidden"
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f && onSelectFile) onSelectFile(f);
              e.target.value = '';
            }}
          />
          <button
            type="button"
            onClick={() => inputRef.current?.click()}
            className="w-full inline-flex items-center justify-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer transition-colors hover:border-teal-600/60"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
          >
            <Camera className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
            <span>{displaySrc ? 'Ganti & Crop Foto' : 'Pilih & Crop Foto (Maks. 2MB)'}</span>
          </button>
        </div>
      )}

      {error && <p className="text-[11px] font-semibold text-red-600 dark:text-red-400">{error}</p>}
    </div>
  );
};

/* ============================================================================
   4-TAB PROFILE EDITOR FORM (DIPAKAI DAI/DAIYAH & SUPER ADMIN)
   ============================================================================ */

interface ProfileEditorFormProps {
  user: UserAccount;
  isSuperAdminEditor: boolean;
  editorEmail: string;
  wilayahMaster: WilayahMaster | null;
  onSaveProfile: (
    updatedUser: UserAccount,
    extras: ProfileSaveExtras
  ) => Promise<{ synced: boolean; error?: string }>;
  onCancel?: () => void;
  onToast: (msg: string) => void;
  onZoomImage: (src: string, title: string) => void;
}

const ProfileEditorForm: React.FC<ProfileEditorFormProps> = ({
  user,
  isSuperAdminEditor: _isSuperAdminEditor,
  editorEmail,
  wilayahMaster,
  onSaveProfile,
  onCancel,
  onToast,
  onZoomImage,
}) => {
  const [activeTab, setActiveTab] = useState<ProfileTabKey>('utama');
  const [draft, setDraft] = useState<ProfileFormDraft>(() => createDraftFromUser(user));
  const [sameAsDomisili, setSameAsDomisili] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [confirmOpen, setConfirmOpen] = useState(false);
  const murabbiLabel = user.gender === 'P' ? 'Murabbiyah' : 'Murabbi';

  // Pending cropped base64 images
  const [pendingKtpBase64, setPendingKtpBase64] = useState('');
  const [pendingWajahBase64, setPendingWajahBase64] = useState('');
  const [cropperState, setCropperState] = useState<{
    open: boolean;
    mode: 'ktp' | 'wajah';
    src: string;
  }>({ open: false, mode: 'ktp', src: '' });

  useEffect(() => {
    setDraft(createDraftFromUser(user));
    setPendingKtpBase64('');
    setPendingWajahBase64('');
    setErrors({});
    setSameAsDomisili(false);
  }, [user]);

  const tahunOptions = useMemo(() => getTahunDiutusOptions(), []);
  const isFemale = user.gender === 'P';
  const maxSpouses = isFemale ? 1 : 4;

  const fullNamePreview = useMemo(
    () => formatFullNameWithTitles(draft.gelarDepan, draft.namaTanpaGelar, draft.gelarBelakang),
    [draft.gelarDepan, draft.namaTanpaGelar, draft.gelarBelakang]
  );

  const spouseStats = useMemo(() => {
    if (draft.statusPernikahan !== 'MENIKAH') return { count: 0, anak: 0 };
    const filled = draft.istriList.filter((s) => s.nama.trim().length > 0).length;
    const anak = draft.istriList.reduce((acc, s) => acc + Math.max(0, Number(s.anak || 0)), 0);
    return { count: filled, anak };
  }, [draft.statusPernikahan, draft.istriList]);

  const clearError = (key: string) => {
    if (!errors[key]) return;
    setErrors((prev) => {
      const next = { ...prev };
      delete next[key];
      return next;
    });
  };

  const handleSelectPhotoFile = (mode: 'ktp' | 'wajah', file: File) => {
    if (file.size > 2 * 1024 * 1024) {
      onToast('Ukuran foto melebihi batas maksimal 2 MB. Pilih file yang lebih kecil.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setCropperState({ open: true, mode, src: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleToggleSameAsDomisili = (checked: boolean) => {
    setSameAsDomisili(checked);
    if (checked) {
      setDraft((prev) => ({
        ...prev,
        asal: { ...prev.domisili },
      }));
      clearError('asal_prov');
      clearError('asal_kab');
      clearError('asal_kec');
      clearError('asal_kel');
    }
  };

  const handleDomisiliChange = (nextWilayah: WilayahSelection) => {
    setDraft((prev) => ({
      ...prev,
      domisili: nextWilayah,
      asal: sameAsDomisili ? { ...nextWilayah } : prev.asal,
    }));
    clearError('domisili_prov');
    clearError('domisili_kab');
    clearError('domisili_kec');
    clearError('domisili_kel');
  };

  const handleStatusPernikahanChange = (
    nextStatus: 'BELUM MENIKAH' | 'MENIKAH' | 'CERAI HIDUP' | 'CERAI MATI'
  ) => {
    setDraft((prev) => ({
      ...prev,
      statusPernikahan: nextStatus,
      istriList:
        nextStatus === 'MENIKAH' && prev.istriList.length === 0
          ? [{ nama: '', wa: '', nik: '', tglLahir: '', anak: 0 }]
          : prev.istriList,
    }));
    clearError('statusPernikahan');
  };

  const updateSpouseField = (
    index: number,
    field: keyof SpouseProfileItem,
    value: string | number
  ) => {
    setDraft((prev) => {
      const copy = [...prev.istriList];
      const current = copy[index] || { nama: '', wa: '', nik: '', tglLahir: '', anak: 0 };
      copy[index] = { ...current, [field]: value };
      return { ...prev, istriList: copy };
    });
    clearError(`spouse_${index}_${field}`);
  };

  const addSpouseBlock = () => {
    if (draft.istriList.length >= maxSpouses) return;
    setDraft((prev) => ({
      ...prev,
      istriList: [...prev.istriList, { nama: '', wa: '', nik: '', tglLahir: '', anak: 0 }],
    }));
  };

  const removeSpouseBlock = (index: number) => {
    setDraft((prev) => ({
      ...prev,
      istriList: prev.istriList.filter((_, i) => i !== index),
    }));
  };

  const validateAll = (): { valid: boolean; firstTab: ProfileTabKey | null; firstMessage: string } => {
    const nextErrors: Record<string, string> = {};
    let firstTab: ProfileTabKey | null = null;
    const mark = (tab: ProfileTabKey, key: string, msg: string) => {
      if (!nextErrors[key]) nextErrors[key] = msg;
      if (!firstTab) firstTab = tab;
    };

    // Tab 1: Utama & Pendidikan
    if (!draft.email.trim() || !draft.email.includes('@')) {
      mark('utama', 'email', 'Alamat email aktif wajib diisi dengan benar.');
    }
    if (!draft.namaTanpaGelar.trim()) {
      mark('utama', 'namaTanpaGelar', 'Nama lengkap tanpa gelar wajib diisi.');
    }
    if (!draft.namaSesuaiKtp.trim()) {
      mark('utama', 'namaSesuaiKtp', 'Nama sesuai KTP wajib diisi.');
    }
    if (normalizeDigitsOnly(draft.nik).length !== 16) {
      mark('utama', 'nik', 'NIK wajib tepat 16 digit angka.');
    }
    if (!pendingKtpBase64 && !draft.fotoKtpUrl.trim()) {
      mark('utama', 'fotoKtp', 'Foto KTP wajib diunggah.');
    }
    if (!pendingWajahBase64 && !draft.fotoWajahUrl.trim()) {
      mark('utama', 'fotoWajah', 'Foto wajah formal wajib diunggah.');
    }
    if (!draft.alumni) {
      mark('utama', 'alumni', 'Pilih asal alumni/pendidikan dakwah.');
    }
    if (!draft.tahunDiutus) {
      mark('utama', 'tahunDiutus', 'Pilih tahun diutus.');
    }
    if (!draft.pendidikanTerakhir) {
      mark('utama', 'pendidikanTerakhir', 'Pilih pendidikan terakhir.');
    }

    // Tab 2: Tempat Lahir & Alamat
    if (!draft.tempatLahir.trim()) {
      mark('alamat', 'tempatLahir', 'Tempat lahir wajib diisi.');
    }
    if (!draft.tanggalLahir.trim()) {
      mark('alamat', 'tanggalLahir', 'Tanggal lahir wajib diisi.');
    }
    if (!draft.domisili.provinsi) {
      mark('alamat', 'domisili_prov', 'Provinsi domisili wajib dipilih.');
    }
    if (!draft.domisili.kabupaten) {
      mark('alamat', 'domisili_kab', 'Kabupaten/Kota domisili wajib dipilih.');
    }
    if (!draft.domisili.kecamatan) {
      mark('alamat', 'domisili_kec', 'Kecamatan domisili wajib dipilih.');
    }
    if (!draft.domisili.kelurahan) {
      mark('alamat', 'domisili_kel', 'Desa/Kelurahan domisili wajib dipilih.');
    }
    if (!draft.asal.provinsi) {
      mark('alamat', 'asal_prov', 'Provinsi alamat asal wajib dipilih.');
    }
    if (!draft.asal.kabupaten) {
      mark('alamat', 'asal_kab', 'Kabupaten/Kota alamat asal wajib dipilih.');
    }
    if (!draft.asal.kecamatan) {
      mark('alamat', 'asal_kec', 'Kecamatan alamat asal wajib dipilih.');
    }
    if (!draft.asal.kelurahan) {
      mark('alamat', 'asal_kel', 'Desa/Kelurahan alamat asal wajib dipilih.');
    }

    // Tab 3: Keluarga & Asuransi
    if (!draft.jenisBpjs) {
      mark('keluarga', 'jenisBpjs', 'Pilih jenis kepesertaan BPJS.');
    }
    if (!draft.namaAyahKandung.trim()) {
      mark('keluarga', 'namaAyahKandung', 'Nama ayah kandung wajib diisi.');
    }
    if (!draft.namaIbuKandung.trim()) {
      mark('keluarga', 'namaIbuKandung', 'Nama ibu kandung wajib diisi.');
    }
    if (draft.statusPernikahan === 'MENIKAH') {
      const activeSpouses = draft.istriList.slice(0, maxSpouses);
      if (activeSpouses.length === 0 || !activeSpouses[0].nama.trim()) {
        mark(
          'keluarga',
          'spouse_0_nama',
          isFemale ? 'Nama suami wajib diisi.' : 'Nama istri pertama wajib diisi.'
        );
      }
      activeSpouses.forEach((s, idx) => {
        const hasAny = s.nama.trim() || s.wa.trim() || s.nik.trim() || s.tglLahir.trim();
        const spouseLabel = isFemale ? 'suami' : `istri ke-${idx + 1}`;
        if (idx === 0 || hasAny) {
          if (!s.nama.trim()) {
            mark('keluarga', `spouse_${idx}_nama`, `Nama ${spouseLabel} wajib diisi.`);
          }
          const normSpouseWa = normalizeWhatsApp(s.wa);
          if (!normSpouseWa || !normSpouseWa.startsWith('628') || normSpouseWa.length < 10) {
            mark(
              'keluarga',
              `spouse_${idx}_wa`,
              `Nomor WA ${spouseLabel} wajib diisi (format 628...).`
            );
          }
          if (normalizeDigitsOnly(s.nik).length !== 16) {
            mark(
              'keluarga',
              `spouse_${idx}_nik`,
              `NIK ${spouseLabel} wajib diisi tepat 16 digit angka.`
            );
          }
          if (!s.tglLahir) {
            mark('keluarga', `spouse_${idx}_tglLahir`, `Tanggal lahir ${spouseLabel} wajib diisi.`);
          }
        }
      });
    }

    // Tab 4: Tarbiyah, Pimpinan & Rekening
    if (!draft.marhalah) {
      mark('lainnya', 'marhalah', 'Pilih marhalah tarbiyah.');
    }
    if (!draft.namaMurabbi.trim()) {
      mark('lainnya', 'namaMurabbi', `Nama ${murabbiLabel.toLowerCase()} wajib diisi.`);
    }
    const normWaMurabbi = normalizeWhatsApp(draft.waMurabbi);
    if (!normWaMurabbi || !normWaMurabbi.startsWith('628') || normWaMurabbi.length < 10) {
      mark('lainnya', 'waMurabbi', `Nomor WA ${murabbiLabel.toLowerCase()} wajib diisi (format 628...).`);
    }
    if (!draft.namaPimpinan.trim()) {
      mark('lainnya', 'namaPimpinan', 'Nama pimpinan langsung wajib diisi.');
    }
    if (!draft.jabatanPimpinan.trim()) {
      mark('lainnya', 'jabatanPimpinan', 'Jabatan pimpinan wajib diisi.');
    }
    const normWaPimpinan = normalizeWhatsApp(draft.waPimpinan);
    if (!normWaPimpinan || !normWaPimpinan.startsWith('628') || normWaPimpinan.length < 10) {
      mark('lainnya', 'waPimpinan', 'Nomor WA pimpinan wajib diisi (format 628...).');
    }
    if (!draft.namaBank) {
      mark('lainnya', 'namaBank', 'Pilih nama bank rekening.');
    }
    if (draft.namaBank === 'LAINNYA (input manual)' && !draft.namaBankLainnya.trim()) {
      mark('lainnya', 'namaBankLainnya', 'Tuliskan nama bank lainnya.');
    }
    if (normalizeDigitsOnly(draft.nomorRekening).length < 5) {
      mark('lainnya', 'nomorRekening', 'Nomor rekening minimal 5 digit angka.');
    }
    if (!draft.namaPemilik.trim()) {
      mark('lainnya', 'namaPemilik', 'Nama pemilik rekening wajib diisi.');
    }

    setErrors(nextErrors);
    const firstMsg = Object.values(nextErrors)[0] || '';
    return { valid: Object.keys(nextErrors).length === 0, firstTab, firstMessage: firstMsg };
  };

  const handleRequestSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const res = validateAll();
    if (!res.valid) {
      if (res.firstTab) setActiveTab(res.firstTab);
      onToast(`Periksa isian yang ditandai merah: ${res.firstMessage}`);
      return;
    }
    setConfirmOpen(true);
  };

  const handleConfirmedSave = async () => {
    setSaveState('saving');
    try {
      const updatedUser = applyDraftToUser(user, draft);
      const cleanPhotoName = (draft.namaTanpaGelar || user.namaLengkap || user.id)
        .trim()
        .toUpperCase()
        .replace(/[^A-Z0-9\s]/g, '')
        .replace(/\s+/g, ' ')
        .trim();
      const res = await onSaveProfile(updatedUser, {
        base64Ktp: pendingKtpBase64 || undefined,
        fileNameKtp: pendingKtpBase64
          ? `KTP - ${user.id}${cleanPhotoName ? ` - ${cleanPhotoName}` : ''}.jpg`
          : undefined,
        base64Wajah: pendingWajahBase64 || undefined,
        fileNameWajah: pendingWajahBase64
          ? `PASFOTO - ${user.id}${cleanPhotoName ? ` - ${cleanPhotoName}` : ''}.jpg`
          : undefined,
        editorEmail,
      });
      setConfirmOpen(false);
      setPendingKtpBase64('');
      setPendingWajahBase64('');
      setSaveState('saved');
      window.setTimeout(() => setSaveState('idle'), 2200);
      if (res.error) {
        onToast(`Pembaruan profil belum tersimpan: ${res.error}`);
      } else {
        onToast(`Profil ${updatedUser.id} berhasil disimpan.`);
      }
    } catch {
      setSaveState('idle');
      onToast('Terjadi kendala saat menyimpan profil.');
    }
  };

  const tabs: { key: ProfileTabKey; label: string; shortLabel: string; icon: React.ReactNode }[] = [
    { key: 'utama', label: '1. Utama & Pendidikan', shortLabel: 'Utama', icon: <User className="h-3.5 w-3.5" /> },
    { key: 'alamat', label: '2. Lahir & Alamat', shortLabel: 'Alamat', icon: <MapPin className="h-3.5 w-3.5" /> },
    { key: 'keluarga', label: '3. Keluarga & BPJS', shortLabel: 'Keluarga', icon: <Heart className="h-3.5 w-3.5" /> },
    { key: 'lainnya', label: '4. Tarbiyah & Rekening', shortLabel: 'Tarbiyah & Bank', icon: <CreditCard className="h-3.5 w-3.5" /> },
  ];

  const tabHasError = (tabKey: ProfileTabKey): boolean => {
    const keys = Object.keys(errors);
    if (tabKey === 'utama') {
      return keys.some((k) =>
        ['email', 'namaTanpaGelar', 'namaSesuaiKtp', 'nik', 'fotoKtp', 'fotoWajah', 'alumni', 'tahunDiutus', 'pendidikanTerakhir'].includes(k)
      );
    }
    if (tabKey === 'alamat') {
      return keys.some((k) => k.startsWith('domisili_') || k.startsWith('asal_') || k === 'tempatLahir' || k === 'tanggalLahir');
    }
    if (tabKey === 'keluarga') {
      return keys.some((k) => k.startsWith('spouse_') || ['jenisBpjs', 'namaAyahKandung', 'namaIbuKandung', 'statusPernikahan'].includes(k));
    }
    return keys.some((k) =>
      ['marhalah', 'namaMurabbi', 'waMurabbi', 'namaPimpinan', 'jabatanPimpinan', 'waPimpinan', 'namaBank', 'namaBankLainnya', 'nomorRekening', 'namaPemilik'].includes(k)
    );
  };

  const formattedLastUpdate = formatProfileTimestampWita(user.profil?.profileUpdatedAt);
  const inputBorderClass = (key: string) =>
    errors[key] ? 'border-red-500 ring-1 ring-red-400/40' : '';

  return (
    <form onSubmit={handleRequestSubmit} className="space-y-4">
      {/* Banner Identitas & Terakhir Diperbaharui */}
      <div
        className="rounded-2xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
        style={{
          backgroundColor: 'var(--accent-soft)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="flex items-center gap-3 min-w-0">
          {draft.fotoWajahUrl || pendingWajahBase64 ? (
            <img
              src={pendingWajahBase64 || getDirectDriveLink(draft.fotoWajahUrl)}
              alt={user.namaLengkap}
              referrerPolicy="no-referrer"
              className="h-12 w-12 rounded-xl object-cover border shrink-0 cursor-zoom-in"
              style={{ borderColor: 'var(--border-strong)' }}
              onClick={() =>
                onZoomImage(
                  pendingWajahBase64 || getDirectDriveLink(draft.fotoWajahUrl),
                  `Foto Formal — ${user.namaLengkap}`
                )
              }
            />
          ) : (
            <SyariAvatar name={user.namaLengkap} gender={user.gender} size="md" />
          )}
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h3 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                {fullNamePreview || user.namaLengkap}
              </h3>
              <span
                className="text-[11px] font-mono-code font-bold px-2 py-0.5 rounded-md"
                style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }}
              >
                {user.id}
              </span>
            </div>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              {user.unitPenempatan ? `${user.unitPenempatan} · ` : ''}
              {user.kabupatenPenempatan || user.provinsiPenempatan || 'Penempatan aktif'}
              {user.whatsapp ? ` · WA ${user.whatsapp}` : ''}
            </p>
          </div>
        </div>

        <div className="flex flex-col sm:items-end gap-1 shrink-0">
          {formattedLastUpdate ? (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--accent-primary)' }}
            >
              <Clock className="h-3.5 w-3.5" />
              <span>Terakhir diperbaharui: {formattedLastUpdate}</span>
            </span>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold px-2.5 py-1 rounded-lg"
              style={{ backgroundColor: 'var(--bg-surface)', color: 'var(--text-muted)' }}
            >
              <AlertCircle className="h-3.5 w-3.5" />
              <span>Profil belum pernah disimpan ke Update_Profil</span>
            </span>
          )}
        </div>
      </div>

      {/* 4-Tab Bar */}
      <div
        className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 p-1.5 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {tabs.map((t) => {
          const isActive = activeTab === t.key;
          const hasErr = tabHasError(t.key);
          return (
            <button
              key={t.key}
              type="button"
              onClick={() => setActiveTab(t.key)}
              className={`flex items-center justify-center gap-1.5 rounded-lg px-2.5 py-2 text-xs font-semibold transition-all cursor-pointer ${
                isActive ? 'shadow-xs' : 'opacity-80 hover:opacity-100'
              }`}
              style={{
                backgroundColor: isActive ? 'var(--bg-surface)' : 'transparent',
                color: hasErr
                  ? '#dc2626'
                  : isActive
                    ? 'var(--accent-primary)'
                    : 'var(--text-secondary)',
                border: hasErr ? '1px solid rgba(220,38,38,0.45)' : '1px solid transparent',
              }}
            >
              {t.icon}
              <span className="hidden md:inline truncate">{t.label}</span>
              <span className="md:hidden truncate">{t.shortLabel}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: UTAMA & PENDIDIKAN */}
      {activeTab === 'utama' && (
        <div className="surface-card p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Alamat Email Aktif <span className="text-red-500">*</span>
              </label>
              <input
                type="email"
                value={draft.email}
                onChange={(e) => {
                  setDraft({ ...draft, email: e.target.value });
                  clearError('email');
                }}
                placeholder="nama@gmail.com"
                className={`input-field w-full px-3.5 py-2.5 text-sm ${inputBorderClass('email')}`}
              />
              {errors.email && <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.email}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Gelar Depan (Opsional)
              </label>
              <input
                type="text"
                value={draft.gelarDepan}
                onChange={(e) => setDraft({ ...draft, gelarDepan: e.target.value })}
                placeholder="Contoh: Dr. / K.M. / H."
                className="input-field w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Gelar Belakang (Opsional)
              </label>
              <input
                type="text"
                value={draft.gelarBelakang}
                onChange={(e) => setDraft({ ...draft, gelarBelakang: e.target.value })}
                placeholder="Contoh: S.Ag., M.Pd."
                className="input-field w-full px-3.5 py-2.5 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Lengkap Tanpa Gelar <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={draft.namaTanpaGelar}
                onChange={(e) => {
                  setDraft({ ...draft, namaTanpaGelar: e.target.value.toUpperCase() });
                  clearError('namaTanpaGelar');
                }}
                placeholder="Nama lengkap tanpa gelar"
                className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaTanpaGelar')}`}
              />
              {errors.namaTanpaGelar && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaTanpaGelar}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Sesuai KTP <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={draft.namaSesuaiKtp}
                onChange={(e) => {
                  setDraft({ ...draft, namaSesuaiKtp: e.target.value.toUpperCase() });
                  clearError('namaSesuaiKtp');
                }}
                placeholder="NAMA PERSIS DI KTP"
                className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaSesuaiKtp')}`}
              />
              {errors.namaSesuaiKtp && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaSesuaiKtp}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                Pratinjau Nama Lengkap Beserta Gelar (Otomatis)
              </label>
              <input
                type="text"
                readOnly
                value={fullNamePreview || '-'}
                className="input-field w-full px-3.5 py-2.5 text-sm font-semibold opacity-80"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
                  NIK (16 Digit Angka) <span className="text-red-500">*</span>
                </label>
                <span
                  className="text-[11px] font-mono-code font-bold tabular-nums"
                  style={{
                    color:
                      draft.nik.length === 16 ? 'var(--status-success)' : 'var(--text-muted)',
                  }}
                >
                  {draft.nik.length}/16 digit
                </span>
              </div>
              <input
                type="text"
                inputMode="numeric"
                maxLength={16}
                value={draft.nik}
                onChange={(e) => {
                  setDraft({ ...draft, nik: normalizeDigitsOnly(e.target.value).slice(0, 16) });
                  clearError('nik');
                }}
                placeholder="16 digit NIK sesuai KTP"
                className={`input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums ${inputBorderClass('nik')}`}
              />
              {errors.nik && <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.nik}</p>}
            </div>
          </div>

          {/* Upload & Crop Foto KTP + Wajah */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-1">
            <ProfilePhotoBox
              label="Foto KTP (Rasio Landscape 8:5)"
              subtitle="Pastikan tulisan & foto di KTP terbaca jelas."
              aspect="ktp"
              url={draft.fotoKtpUrl}
              pendingBase64={pendingKtpBase64}
              error={errors.fotoKtp}
              editable
              onSelectFile={(f) => handleSelectPhotoFile('ktp', f)}
              onZoom={onZoomImage}
            />
            <ProfilePhotoBox
              label="Foto Wajah Formal (Rasio Portrait 3:4)"
              subtitle="Pas foto resmi terbaru, pencahayaan terang & rapi."
              aspect="wajah"
              url={draft.fotoWajahUrl}
              pendingBase64={pendingWajahBase64}
              error={errors.fotoWajah}
              editable
              onSelectFile={(f) => handleSelectPhotoFile('wajah', f)}
              onZoom={onZoomImage}
            />
          </div>

          {/* Pendidikan & Alumni */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 pt-1">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Alumni / Jalur Kaderisasi <span className="text-red-500">*</span>
              </label>
              <select
                value={draft.alumni}
                onChange={(e) => {
                  setDraft({ ...draft, alumni: e.target.value });
                  clearError('alumni');
                }}
                className={`input-field w-full px-3 py-2.5 text-sm ${inputBorderClass('alumni')}`}
              >
                <option value="">-- Pilih Alumni --</option>
                {ALUMNI_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {errors.alumni && <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.alumni}</p>}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Tahun Diutus <span className="text-red-500">*</span>
              </label>
              <select
                value={draft.tahunDiutus}
                onChange={(e) => {
                  setDraft({ ...draft, tahunDiutus: e.target.value });
                  clearError('tahunDiutus');
                }}
                className={`input-field w-full px-3 py-2.5 text-sm tabular-nums ${inputBorderClass('tahunDiutus')}`}
              >
                <option value="">-- Pilih Tahun --</option>
                {tahunOptions.map((y) => (
                  <option key={y} value={y}>
                    {y}
                  </option>
                ))}
              </select>
              {errors.tahunDiutus && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.tahunDiutus}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Pendidikan Terakhir <span className="text-red-500">*</span>
              </label>
              <select
                value={draft.pendidikanTerakhir}
                onChange={(e) => {
                  setDraft({ ...draft, pendidikanTerakhir: e.target.value });
                  clearError('pendidikanTerakhir');
                }}
                className={`input-field w-full px-3 py-2.5 text-sm ${inputBorderClass('pendidikanTerakhir')}`}
              >
                <option value="">-- Pilih Pendidikan --</option>
                {PENDIDIKAN_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {errors.pendidikanTerakhir && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.pendidikanTerakhir}</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* TAB 2: TEMPAT LAHIR & ALAMAT */}
      {activeTab === 'alamat' && (
        <div className="surface-card p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Tempat Lahir <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={draft.tempatLahir}
                onChange={(e) => {
                  setDraft({ ...draft, tempatLahir: e.target.value.toUpperCase() });
                  clearError('tempatLahir');
                }}
                placeholder="Contoh: Makassar"
                className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('tempatLahir')}`}
              />
              {errors.tempatLahir && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.tempatLahir}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Tanggal Lahir <span className="text-red-500">*</span>
              </label>
              <input
                type="date"
                value={draft.tanggalLahir}
                onChange={(e) => {
                  setDraft({ ...draft, tanggalLahir: e.target.value });
                  clearError('tanggalLahir');
                }}
                className={`input-field w-full px-3.5 py-2.5 text-sm tabular-nums ${inputBorderClass('tanggalLahir')}`}
              />
              {errors.tanggalLahir && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.tanggalLahir}</p>
              )}
            </div>
          </div>

          {/* Alamat Domisili Saat Ini */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor:
                errors.domisili_prov || errors.domisili_kab || errors.domisili_kec || errors.domisili_kel
                  ? '#ef4444'
                  : 'var(--border-subtle)',
            }}
          >
            <div className="flex items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                Alamat Domisili / Tempat Tugas Saat Ini *
              </h4>
            </div>
            <WilayahPicker
              master={wilayahMaster}
              mode="full"
              showDetailLevels
              value={draft.domisili}
              onChange={handleDomisiliChange}
            />
            {(errors.domisili_prov || errors.domisili_kab || errors.domisili_kec || errors.domisili_kel) && (
              <p className="text-[11px] font-semibold text-red-600">
                {errors.domisili_prov || errors.domisili_kab || errors.domisili_kec || errors.domisili_kel}
              </p>
            )}
          </div>

          {/* Alamat Asal Daerah */}
          <div
            className="rounded-xl border p-4 space-y-3"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor:
                errors.asal_prov || errors.asal_kab || errors.asal_kec || errors.asal_kel
                  ? '#ef4444'
                  : 'var(--border-subtle)',
            }}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                Alamat Asal Daerah (Sesuai KTP / Kampung Halaman) *
              </h4>
              <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer select-none">
                <input
                  type="checkbox"
                  checked={sameAsDomisili}
                  onChange={(e) => handleToggleSameAsDomisili(e.target.checked)}
                  className="rounded accent-teal-700"
                />
                <span style={{ color: 'var(--text-primary)' }}>Sama dengan Domisili</span>
              </label>
            </div>
            <WilayahPicker
              master={wilayahMaster}
              mode="full"
              showDetailLevels
              disabled={sameAsDomisili}
              value={draft.asal}
              onChange={(nextW) => {
                setDraft((prev) => ({ ...prev, asal: nextW }));
                clearError('asal_prov');
                clearError('asal_kab');
                clearError('asal_kec');
                clearError('asal_kel');
              }}
            />
            {(errors.asal_prov || errors.asal_kab || errors.asal_kec || errors.asal_kel) && (
              <p className="text-[11px] font-semibold text-red-600">
                {errors.asal_prov || errors.asal_kab || errors.asal_kec || errors.asal_kel}
              </p>
            )}
          </div>
        </div>
      )}

      {/* TAB 3: KELUARGA & ASURANSI */}
      {activeTab === 'keluarga' && (
        <div className="surface-card p-5 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="md:col-span-2">
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Kepesertaan BPJS Kesehatan <span className="text-red-500">*</span>
              </label>
              <select
                value={draft.jenisBpjs}
                onChange={(e) => {
                  setDraft({ ...draft, jenisBpjs: e.target.value });
                  clearError('jenisBpjs');
                }}
                className={`input-field w-full px-3 py-2.5 text-sm ${inputBorderClass('jenisBpjs')}`}
              >
                <option value="">-- Pilih Jenis BPJS --</option>
                {BPJS_OPTIONS.map((opt) => (
                  <option key={opt} value={opt}>
                    {opt}
                  </option>
                ))}
              </select>
              {errors.jenisBpjs && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.jenisBpjs}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Ayah Kandung <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={draft.namaAyahKandung}
                onChange={(e) => {
                  setDraft({ ...draft, namaAyahKandung: e.target.value.toUpperCase() });
                  clearError('namaAyahKandung');
                }}
                placeholder="Nama ayah kandung"
                className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaAyahKandung')}`}
              />
              {errors.namaAyahKandung && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaAyahKandung}</p>
              )}
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Nama Ibu Kandung <span className="text-red-500">*</span>
              </label>
              <input
                type="text"
                value={draft.namaIbuKandung}
                onChange={(e) => {
                  setDraft({ ...draft, namaIbuKandung: e.target.value.toUpperCase() });
                  clearError('namaIbuKandung');
                }}
                placeholder="Nama ibu kandung"
                className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaIbuKandung')}`}
              />
              {errors.namaIbuKandung && (
                <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaIbuKandung}</p>
              )}
            </div>
          </div>

          {/* Status Pernikahan (Direct Clickable Options) */}
          <div>
            <label className="block text-xs font-semibold mb-2" style={{ color: 'var(--text-primary)' }}>
              Status Pernikahan <span className="text-red-500">*</span>
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUS_PERNIKAHAN_OPTIONS.map((st) => {
                const active = draft.statusPernikahan === st;
                return (
                  <button
                    key={st}
                    type="button"
                    onClick={() => handleStatusPernikahanChange(st)}
                    className="rounded-xl border px-3 py-2.5 text-xs font-bold transition-all cursor-pointer text-center"
                    style={{
                      backgroundColor: active ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                      color: active ? 'var(--accent-on-primary)' : 'var(--text-secondary)',
                      borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    }}
                  >
                    {st}
                  </button>
                );
              })}
            </div>
          </div>

          {/* Data Pasangan & Anak (Muncul jika MENIKAH) */}
          {draft.statusPernikahan === 'MENIKAH' && (
            <div className="space-y-3 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--accent-primary)' }}>
                    {isFemale ? 'Data Suami & Jumlah Anak' : 'Data Istri (Maks. 4) & Jumlah Anak'}
                  </h4>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Jumlah pasangan & total anak dihitung otomatis dari data di bawah ini.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  <span
                    className="text-xs font-bold px-2.5 py-1 rounded-lg tabular-nums"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    {isFemale ? 'Suami' : 'Istri'}: {spouseStats.count}
                  </span>
                  <span
                    className="text-xs font-bold px-2.5 py-1 rounded-lg tabular-nums"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    Total Anak: {spouseStats.anak}
                  </span>
                </div>
              </div>

              {draft.istriList.slice(0, maxSpouses).map((spouse, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border p-4 space-y-3"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                  }}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                      {isFemale ? 'Data Suami' : `Data Istri ke-${idx + 1}`}
                    </span>
                    {idx > 0 && (
                      <button
                        type="button"
                        onClick={() => removeSpouseBlock(idx)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-red-600 hover:underline cursor-pointer"
                      >
                        <Trash2 className="h-3 w-3" />
                        <span>Hapus</span>
                      </button>
                    )}
                  </div>

                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                    <div className="md:col-span-2 lg:col-span-1">
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                        Nama Lengkap <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        value={spouse.nama}
                        onChange={(e) =>
                          updateSpouseField(idx, 'nama', e.target.value.toUpperCase())
                        }
                        placeholder={isFemale ? 'Nama lengkap suami' : `Nama lengkap istri ke-${idx + 1}`}
                        className={`input-field w-full px-3 py-2 text-xs uppercase ${inputBorderClass(`spouse_${idx}_nama`)}`}
                      />
                      {errors[`spouse_${idx}_nama`] && (
                        <p className="mt-1 text-[10px] font-semibold text-red-600">
                          {errors[`spouse_${idx}_nama`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                        Nomor WA (628...) <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={spouse.wa}
                        onChange={(e) =>
                          updateSpouseField(idx, 'wa', normalizeDigitsOnly(e.target.value))
                        }
                        onBlur={(e) => {
                          if (e.target.value.trim()) {
                            updateSpouseField(idx, 'wa', normalizeWhatsApp(e.target.value));
                          }
                        }}
                        placeholder="6281234567890"
                        className={`input-field w-full px-3 py-2 text-xs font-mono-code tabular-nums ${inputBorderClass(`spouse_${idx}_wa`)}`}
                      />
                      {errors[`spouse_${idx}_wa`] && (
                        <p className="mt-1 text-[10px] font-semibold text-red-600">
                          {errors[`spouse_${idx}_wa`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <div className="flex items-center justify-between mb-1">
                        <label className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                          NIK (16 Digit) <span className="text-red-500">*</span>
                        </label>
                        <span
                          className="text-[10px] font-mono-code font-bold tabular-nums"
                          style={{
                            color:
                              normalizeDigitsOnly(spouse.nik).length === 16
                                ? 'var(--status-success)'
                                : 'var(--text-muted)',
                          }}
                        >
                          {normalizeDigitsOnly(spouse.nik).length}/16
                        </span>
                      </div>
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={16}
                        value={spouse.nik}
                        onChange={(e) =>
                          updateSpouseField(
                            idx,
                            'nik',
                            normalizeDigitsOnly(e.target.value).slice(0, 16)
                          )
                        }
                        placeholder="16 digit NIK sesuai KTP"
                        className={`input-field w-full px-3 py-2 text-xs font-mono-code tabular-nums ${inputBorderClass(`spouse_${idx}_nik`)}`}
                      />
                      {errors[`spouse_${idx}_nik`] && (
                        <p className="mt-1 text-[10px] font-semibold text-red-600">
                          {errors[`spouse_${idx}_nik`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                        Tanggal Lahir <span className="text-red-500">*</span>
                      </label>
                      <input
                        type="date"
                        value={spouse.tglLahir}
                        onChange={(e) => updateSpouseField(idx, 'tglLahir', e.target.value)}
                        className={`input-field w-full px-3 py-2 text-xs tabular-nums ${inputBorderClass(`spouse_${idx}_tglLahir`)}`}
                      />
                      {errors[`spouse_${idx}_tglLahir`] && (
                        <p className="mt-1 text-[10px] font-semibold text-red-600">
                          {errors[`spouse_${idx}_tglLahir`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                        Jumlah Anak dari Pasangan Ini
                      </label>
                      <input
                        type="number"
                        min={0}
                        max={25}
                        value={spouse.anak}
                        onChange={(e) =>
                          updateSpouseField(idx, 'anak', Math.max(0, Number(e.target.value || 0)))
                        }
                        className="input-field w-full px-3 py-2 text-xs tabular-nums"
                      />
                    </div>
                  </div>
                </div>
              ))}

              {!isFemale && draft.istriList.length < 4 && (
                <button
                  type="button"
                  onClick={addSpouseBlock}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-dashed px-3.5 py-2 text-xs font-semibold cursor-pointer"
                  style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
                >
                  <Plus className="h-3.5 w-3.5" />
                  <span>Tambah Data Istri ke-{draft.istriList.length + 1}</span>
                </button>
              )}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: TARBIYAH, PIMPINAN & REKENING */}
      {activeTab === 'lainnya' && (
        <div className="surface-card p-5 space-y-5">
          {/* Tarbiyah */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
              <BookOpen className="h-3.5 w-3.5" />
              <span>Data Tarbiyah &amp; {murabbiLabel}</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Marhalah Tarbiyah <span className="text-red-500">*</span>
                </label>
                <select
                  value={draft.marhalah}
                  onChange={(e) => {
                    setDraft({ ...draft, marhalah: e.target.value });
                    clearError('marhalah');
                  }}
                  className={`input-field w-full px-3 py-2.5 text-sm ${inputBorderClass('marhalah')}`}
                >
                  <option value="">-- Pilih Marhalah --</option>
                  {MARHALAH_OPTIONS.map((m) => (
                    <option key={m} value={m}>
                      {m}
                    </option>
                  ))}
                </select>
                {errors.marhalah && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.marhalah}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama {murabbiLabel} <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.namaMurabbi}
                  onChange={(e) => {
                    setDraft({ ...draft, namaMurabbi: e.target.value.toUpperCase() });
                    clearError('namaMurabbi');
                  }}
                  placeholder={`Nama lengkap ${murabbiLabel.toLowerCase()}`}
                  className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaMurabbi')}`}
                />
                {errors.namaMurabbi && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaMurabbi}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor WA {murabbiLabel} (628...) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.waMurabbi}
                  onChange={(e) => {
                    setDraft({ ...draft, waMurabbi: normalizeDigitsOnly(e.target.value) });
                    clearError('waMurabbi');
                  }}
                  onBlur={(e) => {
                    if (e.target.value.trim()) {
                      setDraft((prev) => ({ ...prev, waMurabbi: normalizeWhatsApp(e.target.value) }));
                    }
                  }}
                  placeholder="6281234567890"
                  className={`input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums ${inputBorderClass('waMurabbi')}`}
                />
                {errors.waMurabbi && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.waMurabbi}</p>
                )}
              </div>
            </div>
          </div>

          {/* Pimpinan */}
          <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h4 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
              <Building2 className="h-3.5 w-3.5" />
              <span>Data Pimpinan Langsung di Tempat Tugas</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Pimpinan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.namaPimpinan}
                  onChange={(e) => {
                    setDraft({ ...draft, namaPimpinan: e.target.value.toUpperCase() });
                    clearError('namaPimpinan');
                  }}
                  placeholder="Nama lengkap pimpinan"
                  className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaPimpinan')}`}
                />
                {errors.namaPimpinan && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaPimpinan}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jabatan Pimpinan <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.jabatanPimpinan}
                  onChange={(e) => {
                    setDraft({ ...draft, jabatanPimpinan: e.target.value.toUpperCase() });
                    clearError('jabatanPimpinan');
                  }}
                  placeholder="Contoh: Ketua DPD"
                  className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('jabatanPimpinan')}`}
                />
                {errors.jabatanPimpinan && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.jabatanPimpinan}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor WA Pimpinan (628...) <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.waPimpinan}
                  onChange={(e) => {
                    setDraft({ ...draft, waPimpinan: normalizeDigitsOnly(e.target.value) });
                    clearError('waPimpinan');
                  }}
                  onBlur={(e) => {
                    if (e.target.value.trim()) {
                      setDraft((prev) => ({ ...prev, waPimpinan: normalizeWhatsApp(e.target.value) }));
                    }
                  }}
                  placeholder="6281234567890"
                  className={`input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums ${inputBorderClass('waPimpinan')}`}
                />
                {errors.waPimpinan && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.waPimpinan}</p>
                )}
              </div>
            </div>
          </div>

          {/* Rekening */}
          <div className="space-y-3 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
            <h4 className="text-xs font-bold uppercase tracking-wider flex items-center gap-1.5" style={{ color: 'var(--accent-primary)' }}>
              <CreditCard className="h-3.5 w-3.5" />
              <span>Data Rekening Penyaluran Kafalah</span>
            </h4>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <div>
                <label className="flex items-center gap-1.5 text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  <Lock className="h-3 w-3 opacity-70" />
                  <span>Rekening Berkah Mobile</span>
                  <span className="text-[11px] font-normal opacity-70">(Hanya baca · diisi oleh Admin)</span>
                </label>
                <input
                  type="text"
                  readOnly
                  value={draft.rekeningBerkahMobile || ''}
                  placeholder="Belum diatur oleh Admin"
                  className="input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums opacity-75 cursor-not-allowed select-all"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                />
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Bank Rekening Pribadi <span className="text-red-500">*</span>
                </label>
                <select
                  value={draft.namaBank}
                  onChange={(e) => {
                    setDraft({ ...draft, namaBank: e.target.value });
                    clearError('namaBank');
                  }}
                  className={`input-field w-full px-3 py-2.5 text-sm ${inputBorderClass('namaBank')}`}
                >
                  <option value="">-- Pilih Nama Bank --</option>
                  {BANK_OPTIONS.map((b) => (
                    <option key={b} value={b}>
                      {b}
                    </option>
                  ))}
                </select>
                {errors.namaBank && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaBank}</p>
                )}
              </div>

              {draft.namaBank === 'LAINNYA (input manual)' && (
                <div className="md:col-span-2">
                  <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Tuliskan Nama Bank Lainnya <span className="text-red-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={draft.namaBankLainnya}
                    onChange={(e) => {
                      setDraft({ ...draft, namaBankLainnya: e.target.value.toUpperCase() });
                      clearError('namaBankLainnya');
                    }}
                    placeholder="Contoh: Bank Sulselbar Syariah"
                    className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaBankLainnya')}`}
                  />
                  {errors.namaBankLainnya && (
                    <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaBankLainnya}</p>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor Rekening Bank <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={draft.nomorRekening}
                  onChange={(e) => {
                    setDraft({ ...draft, nomorRekening: normalizeDigitsOnly(e.target.value) });
                    clearError('nomorRekening');
                  }}
                  placeholder="Minimal 5 digit angka"
                  className={`input-field w-full px-3.5 py-2.5 text-sm font-mono-code tabular-nums ${inputBorderClass('nomorRekening')}`}
                />
                {errors.nomorRekening && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.nomorRekening}</p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Pemilik Rekening <span className="text-red-500">*</span>
                </label>
                <input
                  type="text"
                  value={draft.namaPemilik}
                  onChange={(e) => {
                    setDraft({ ...draft, namaPemilik: e.target.value.toUpperCase() });
                    clearError('namaPemilik');
                  }}
                  placeholder="Nama sesuai buku rekening"
                  className={`input-field w-full px-3.5 py-2.5 text-sm uppercase ${inputBorderClass('namaPemilik')}`}
                />
                {errors.namaPemilik && (
                  <p className="mt-1 text-[11px] font-semibold text-red-600">{errors.namaPemilik}</p>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Navigation & Save Footer Bar */}
      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
        <div className="flex items-center gap-2">
          {onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Tutup
            </button>
          )}
          {activeTab !== 'utama' && (
            <button
              type="button"
              onClick={() => {
                const order: ProfileTabKey[] = ['utama', 'alamat', 'keluarga', 'lainnya'];
                const idx = order.indexOf(activeTab);
                if (idx > 0) setActiveTab(order[idx - 1]);
              }}
              className="inline-flex items-center gap-1 rounded-xl border px-3.5 py-2.5 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span>Sebelumnya</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          {activeTab !== 'lainnya' && (
            <button
              type="button"
              onClick={() => {
                const order: ProfileTabKey[] = ['utama', 'alamat', 'keluarga', 'lainnya'];
                const idx = order.indexOf(activeTab);
                if (idx < order.length - 1) setActiveTab(order[idx + 1]);
              }}
              className="inline-flex items-center gap-1 rounded-xl border px-4 py-2.5 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--accent-primary)', color: 'var(--accent-primary)' }}
            >
              <span>Lanjut</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          )}
          <SaveButton
            type="submit"
            state={saveState}
            label="Simpan Profil"
            savingLabel="Menyimpan & Mengunggah..."
            savedLabel="Profil Tersimpan!"
          />
        </div>
      </div>

      {/* Image Cropper Modal */}
      <ImageCropperModal
        open={cropperState.open}
        imageSrc={cropperState.src}
        mode={cropperState.mode}
        onClose={() => setCropperState((prev) => ({ ...prev, open: false }))}
        onCropComplete={(cropped) => {
          if (cropperState.mode === 'ktp') {
            setPendingKtpBase64(cropped);
            clearError('fotoKtp');
          } else {
            setPendingWajahBase64(cropped);
            clearError('fotoWajah');
          }
          setCropperState((prev) => ({ ...prev, open: false }));
          onToast(
            cropperState.mode === 'ktp'
              ? 'Foto KTP (8:5) siap disimpan.'
              : 'Foto Wajah (3:4) siap disimpan.'
          );
        }}
      />

      {/* Confirmation Modal */}
      <AppModal
        open={confirmOpen}
        onClose={() => setConfirmOpen(false)}
        maxWidthClass="max-w-md"
        title="Konfirmasi Simpan Profil"
        subtitle="Pastikan seluruh data profil, NIK, alamat, keluarga, dan rekening sudah sesuai."
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmOpen(false)}
              className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Periksa Lagi
            </button>
            <SaveButton
              type="button"
              state={saveState}
              onClick={handleConfirmedSave}
              label="Ya, Simpan Sekarang"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </>
        }
      >
        <div className="space-y-2.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
          <div className="surface-muted p-3 space-y-1">
            <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
              {fullNamePreview || user.namaLengkap} ({user.id})
            </p>
            <p>NIK: <span className="font-mono-code font-semibold">{draft.nik}</span></p>
            <p>Domisili: {draft.domisili.kabupaten || '-'}, {draft.domisili.provinsi || '-'}</p>
            <p>
              Rekening: {draft.namaBank === 'LAINNYA (input manual)' ? draft.namaBankLainnya : draft.namaBank} ·{' '}
              <span className="font-mono-code">{draft.nomorRekening}</span> ({draft.namaPemilik})
            </p>
          </div>
          {(pendingKtpBase64 || pendingWajahBase64) && (
            <p className="text-[11px]" style={{ color: 'var(--accent-primary)' }}>
              Foto baru yang sudah disesuaikan akan otomatis disimpan saat Anda menekan Simpan Profil.
            </p>
          )}
        </div>
      </AppModal>
    </form>
  );
};

/* ============================================================================
   READ-ONLY DETAIL MODAL (ADMIN, ADMIN MUSLIMAH, & SUPER ADMIN)
   ============================================================================ */

interface ProfileDetailModalProps {
  user: UserAccount | null;
  canEdit: boolean;
  onClose: () => void;
  onEdit?: (user: UserAccount) => void;
  onZoomImage: (src: string, title: string) => void;
}

const ProfileDetailModal: React.FC<ProfileDetailModalProps> = ({
  user,
  canEdit,
  onClose,
  onEdit,
  onZoomImage,
}) => {
  if (!user) return null;
  const p = user.profil || ({} as UserAccount['profil']);
  const spouses = getEffectiveSpouseList(user);
  const statusNikah = normalizeStatusPernikahan(p.statusPernikahan);
  const fullName =
    p.namaLengkapBesertaGelar ||
    formatFullNameWithTitles(
      p.gelarDepan || user.gelarDepan,
      p.namaLengkapTanpaGelar || user.namaLengkap,
      p.gelarBelakang || user.gelarBelakang
    );
  const updatedWita = formatProfileTimestampWita(p.profileUpdatedAt);
  const isFemale = user.gender === 'P';

  const Row = ({ label, value, mono = false }: { label: string; value?: string | number; mono?: boolean }) => (
    <div className="py-1.5 border-b last:border-b-0 flex flex-col sm:flex-row sm:items-center justify-between gap-1" style={{ borderColor: 'var(--border-subtle)' }}>
      <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
        {label}
      </span>
      <span
        className={`text-xs font-semibold sm:text-right break-words ${mono ? 'font-mono-code tabular-nums' : ''}`}
        style={{ color: 'var(--text-primary)' }}
      >
        {value !== undefined && value !== null && String(value).trim() !== '' ? String(value) : '-'}
      </span>
    </div>
  );

  return (
    <AppModal
      open={Boolean(user)}
      onClose={onClose}
      maxWidthClass="max-w-4xl"
      title={fullName || user.namaLengkap}
      subtitle={`${user.id} · ${isFemale ? 'Daiyah' : 'Dai'} · ${user.unitPenempatan || 'Unit'} ${user.kabupatenPenempatan || ''}`}
      headerLeft={<SyariAvatar name={user.namaLengkap} gender={user.gender} size="md" />}
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl border px-4 py-2 text-xs font-semibold cursor-pointer"
            style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
          >
            Tutup
          </button>
          {canEdit && onEdit && (
            <button
              type="button"
              onClick={() => onEdit(user)}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer"
            >
              <Edit3 className="h-3.5 w-3.5" />
              <span>Edit Profil Ini</span>
            </button>
          )}
        </>
      }
    >
      <div className="space-y-4">
        {updatedWita && (
          <div
            className="rounded-xl px-3.5 py-2 text-xs font-semibold flex items-center gap-2"
            style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
          >
            <Clock className="h-3.5 w-3.5 shrink-0" />
            <span>Terakhir diperbaharui: {updatedWita}</span>
          </div>
        )}

        {/* Foto KTP & Foto Wajah */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <ProfilePhotoBox
            label="Foto KTP (8:5)"
            subtitle="Klik gambar untuk memperbesar"
            aspect="ktp"
            url={p.fotoKtpUrl || ''}
            onZoom={onZoomImage}
          />
          <ProfilePhotoBox
            label="Foto Wajah Formal (3:4)"
            subtitle="Klik gambar untuk memperbesar"
            aspect="wajah"
            url={p.fotoWajahUrl || ''}
            onZoom={onZoomImage}
          />
        </div>

        {/* Grid Detail 4 Bagian */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          <div className="surface-muted p-4 space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-primary)' }}>
              1. Identitas &amp; Pendidikan
            </h4>
            <Row label={isFemale ? 'ID Daiyah' : 'ID Dai'} value={user.id} mono />
            <Row label="Nama Lengkap & Gelar" value={fullName} />
            <Row label="Nama Tanpa Gelar" value={p.namaLengkapTanpaGelar || user.namaLengkap} />
            <Row label="Nama Sesuai KTP" value={p.namaSesuaiKtp} />
            <Row label="NIK" value={p.nik} mono />
            <Row label="Nomor WhatsApp" value={user.whatsapp} mono />
            <Row label="Email" value={user.email} />
            <Row label="Alumni" value={p.alumni || p.almamater} />
            <Row label="Tahun Diutus" value={p.tahunDiutus || p.tahunTugasMulai} mono />
            <Row label="Pendidikan Terakhir" value={p.pendidikanTerakhir} />
          </div>

          <div className="surface-muted p-4 space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-primary)' }}>
              2. Kelahiran &amp; Alamat
            </h4>
            <Row label="Tempat, Tanggal Lahir" value={[p.tempatLahir, p.tanggalLahir].filter(Boolean).join(', ')} />
            <Row label="Provinsi Domisili" value={p.domisiliProvinsi} />
            <Row label="Kab/Kota Domisili" value={p.domisiliKabupaten} />
            <Row label="Kecamatan Domisili" value={p.domisiliKecamatan} />
            <Row label="Desa/Kel Domisili" value={p.domisiliKelurahan} />
            <Row label="Provinsi Asal" value={p.asalProvinsi} />
            <Row label="Kab/Kota Asal" value={p.asalKabupaten} />
            <Row label="Kecamatan Asal" value={p.asalKecamatan} />
            <Row label="Desa/Kel Asal" value={p.asalKelurahan} />
          </div>

          <div className="surface-muted p-4 space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-primary)' }}>
              3. Keluarga &amp; BPJS
            </h4>
            <Row label="Jenis BPJS" value={p.jenisBpjs} />
            <Row label="Nama Ayah Kandung" value={p.namaAyahKandung} />
            <Row label="Nama Ibu Kandung" value={p.namaIbuKandung} />
            <Row label="Status Pernikahan" value={statusNikah} />
            <Row label={isFemale ? 'Jumlah Suami' : 'Jumlah Istri'} value={p.jumlahIstri ?? spouses.length} mono />
            <Row label="Total Jumlah Anak" value={p.jumlahAnak ?? 0} mono />
            {statusNikah === 'MENIKAH' && spouses.length > 0 && (
              <div className="pt-2 space-y-2">
                {spouses.map((s, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border p-2.5 text-[11px] space-y-0.5"
                    style={{ backgroundColor: 'var(--bg-surface)', borderColor: 'var(--border-subtle)' }}
                  >
                    <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {isFemale ? 'Suami' : `Istri ke-${idx + 1}`}: {s.nama || '-'}
                    </p>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      NIK: <span className="font-mono-code">{s.nik || '-'}</span> · WA:{' '}
                      <span className="font-mono-code">{s.wa || '-'}</span>
                    </p>
                    <p style={{ color: 'var(--text-secondary)' }}>
                      Tgl Lahir: {s.tglLahir || '-'} · Anak: <strong>{s.anak || 0}</strong>
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-muted p-4 space-y-1">
            <h4 className="text-xs font-bold uppercase tracking-wider mb-2" style={{ color: 'var(--accent-primary)' }}>
              4. Tarbiyah, Pimpinan &amp; Rekening
            </h4>
            <Row label="Marhalah Tarbiyah" value={p.marhalah} />
            <Row label={isFemale ? 'Nama Murabbiyah' : 'Nama Murabbi'} value={p.namaMurabbi} />
            <Row label={isFemale ? 'WA Murabbiyah' : 'WA Murabbi'} value={p.waMurabbi} mono />
            <Row label="Nama Pimpinan" value={p.namaPimpinan} />
            <Row label="Jabatan Pimpinan" value={p.jabatanPimpinan} />
            <Row label="WA Pimpinan" value={p.waPimpinan} mono />
            <Row label="Rek. Berkah Mobile" value={p.rekeningBerkahMobile} mono />
            <Row
              label="Nama Bank"
              value={
                p.namaBank === 'LAINNYA (input manual)'
                  ? `${p.namaBankLainnya || 'Lainnya'}`
                  : p.namaBank
              }
            />
            <Row label="Nomor Rekening" value={p.nomorRekening} mono />
            <Row label="Nama Pemilik Rekening" value={p.namaPemilik} />
          </div>
        </div>
      </div>
    </AppModal>
  );
};

/* ============================================================================
   MAIN PROFILE MODULE (RBAC-AWARE)
   ============================================================================ */

export interface ProfileModuleProps {
  role: AuthRole;
  currentUser: UserAccount;
  scopedUsers: UserAccount[];
  kelompokList?: KelompokDai[];
  activeKelompokFilter?: string;
  onChangeKelompokFilter?: (val: string) => void;
  myPjKelompoks?: KelompokDai[];
  isLoading?: boolean;
  onSaveDetailedProfile: (
    user: UserAccount,
    extras: ProfileSaveExtras
  ) => Promise<{ synced: boolean; error?: string }>;
  onBatchImportProfiles?: (
    flatRows: Record<string, unknown>[],
    onProgress?: (info: {
      processed: number;
      total: number;
      photosCopied: number;
      photosSkipped: number;
    }) => void
  ) => Promise<{
    added: number;
    updated: number;
    photosCopied: number;
    photosSkipped: number;
    photoErrors: number;
  }>;
  onToast: (msg: string) => void;
}

export const ProfileModule: React.FC<ProfileModuleProps> = ({
  role,
  currentUser,
  scopedUsers,
  kelompokList = [],
  activeKelompokFilter = KELOMPOK_FILTER_ALL,
  onChangeKelompokFilter,
  myPjKelompoks = [],
  isLoading = false,
  onSaveDetailedProfile,
  onBatchImportProfiles,
  onToast,
}) => {
  const isDaiSelf = role === 'dai' || role === 'daiyah';
  const isSuperAdmin = role === 'super_admin';
  const isAdminViewer = role === 'admin' || role === 'admin_muslimah';

  const [wilayahMaster, setWilayahMaster] = useState<WilayahMaster | null>(null);
  const [superAdminView, setSuperAdminView] = useState<'directory' | 'mine'>('directory');

  // Directory filters
  const [search, setSearch] = useState('');
  const [filterPanelOpen, setFilterPanelOpen] = useState(false);
  const [genderFilter, setGenderFilter] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [completenessFilter, setCompletenessFilter] = useState<'ALL' | 'Lengkap' | 'Sebagian' | 'Belum Diisi'>('ALL');
  const [statusNikahFilter, setStatusNikahFilter] = useState<string>('ALL');
  const [alumniFilter, setAlumniFilter] = useState<string>('ALL');
  const [tahunDiutusFilter, setTahunDiutusFilter] = useState<string>('ALL');
  const [provinsiFilter, setProvinsiFilter] = useState<string>('ALL');
  const [statusAktifFilter, setStatusAktifFilter] = useState<string>('ALL');
  const gTerms = useMemo(() => getGenderTerms(role, genderFilter), [role, genderFilter]);

  const daiKelompokMap = useMemo(() => buildDaiKelompokMap(kelompokList), [kelompokList]);

  // Dynamic options for Alumni / Jenis Dai, Tahun Diutus, and Provinsi
  const alumniFilterOptions = useMemo(() => {
    const set = new Set<string>(ALUMNI_OPTIONS as unknown as string[]);
    for (const u of scopedUsers) {
      const val = String(u.profil?.alumni || u.profil?.almamater || u.asalAlumni || '').trim();
      if (val) set.add(val);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [scopedUsers]);

  const tahunDiutusFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const u of scopedUsers) {
      const val = String(
        u.profil?.tahunDiutus || u.profil?.tahunTugasMulai || u.tahunAngkatan || ''
      ).trim();
      if (val) set.add(val);
    }
    if (set.size === 0) {
      getTahunDiutusOptions().forEach((y) => set.add(y));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a, 'id'));
  }, [scopedUsers]);

  const provinsiFilterOptions = useMemo(() => {
    const set = new Set<string>();
    for (const u of scopedUsers) {
      const val = String(u.provinsiPenempatan || u.profil?.domisiliProvinsi || '').trim();
      if (val) set.add(val);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'));
  }, [scopedUsers]);

  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (isSuperAdmin && genderFilter !== 'ALL') count++;
    if (completenessFilter !== 'ALL') count++;
    if (statusNikahFilter !== 'ALL') count++;
    if (alumniFilter !== 'ALL') count++;
    if (tahunDiutusFilter !== 'ALL') count++;
    if (provinsiFilter !== 'ALL') count++;
    if (statusAktifFilter !== 'ALL') count++;
    if (activeKelompokFilter && activeKelompokFilter !== KELOMPOK_FILTER_ALL) count++;
    return count;
  }, [
    isSuperAdmin,
    genderFilter,
    completenessFilter,
    statusNikahFilter,
    alumniFilter,
    tahunDiutusFilter,
    provinsiFilter,
    statusAktifFilter,
    activeKelompokFilter,
  ]);

  const handleResetFilters = () => {
    setGenderFilter('ALL');
    setCompletenessFilter('ALL');
    setStatusNikahFilter('ALL');
    setAlumniFilter('ALL');
    setTahunDiutusFilter('ALL');
    setProvinsiFilter('ALL');
    setStatusAktifFilter('ALL');
    if (onChangeKelompokFilter) {
      onChangeKelompokFilter(KELOMPOK_FILTER_ALL);
    }
  };

  // Modals
  const [detailUser, setDetailUser] = useState<UserAccount | null>(null);
  const [editingUser, setEditingUser] = useState<UserAccount | null>(null);
  const [lightbox, setLightbox] = useState<{ src: string; title: string } | null>(null);

  // Import CSV/Excel Modal (Super Admin)
  const [importOpen, setImportOpen] = useState(false);
  const [importRows, setImportRows] = useState<Record<string, unknown>[]>([]);
  const [importFileName, setImportFileName] = useState('');
  const [importing, setImporting] = useState(false);
  const [importProgress, setImportProgress] = useState<{
    processed: number;
    total: number;
    photosCopied: number;
    photosSkipped: number;
  } | null>(null);

  useEffect(() => {
    wilayahService.loadMaster().then(setWilayahMaster).catch(() => {});
  }, []);

  const filteredDirectory = useMemo(() => {
    const q = search.trim().toLowerCase();
    return scopedUsers.filter((u) => {
      if (isSuperAdmin && genderFilter !== 'ALL' && u.gender !== genderFilter) return false;
      if (completenessFilter !== 'ALL') {
        const comp = computeProfileCompleteness(u);
        if (comp.label !== completenessFilter) return false;
      }
      if (statusNikahFilter !== 'ALL') {
        const st = normalizeStatusPernikahan(u.profil?.statusPernikahan);
        if (st !== statusNikahFilter) return false;
      }
      if (alumniFilter !== 'ALL') {
        const al = String(u.profil?.alumni || u.profil?.almamater || u.asalAlumni || '').trim();
        if (alumniFilter === '__EMPTY__') {
          if (al) return false;
        } else if (al.toLowerCase() !== alumniFilter.toLowerCase()) {
          return false;
        }
      }
      if (tahunDiutusFilter !== 'ALL') {
        const th = String(
          u.profil?.tahunDiutus || u.profil?.tahunTugasMulai || u.tahunAngkatan || ''
        ).trim();
        if (tahunDiutusFilter === '__EMPTY__') {
          if (th) return false;
        } else if (th !== tahunDiutusFilter) {
          return false;
        }
      }
      if (provinsiFilter !== 'ALL') {
        const pv = String(u.provinsiPenempatan || u.profil?.domisiliProvinsi || '').trim();
        if (pv !== provinsiFilter) return false;
      }
      if (statusAktifFilter !== 'ALL' && u.statusKeaktifan !== statusAktifFilter) {
        return false;
      }
      if (!q) return true;
      const p = u.profil || ({} as UserAccount['profil']);
      const userGroups = daiKelompokMap.get(u.id.trim().toUpperCase()) || [];
      return (
        u.id.toLowerCase().includes(q) ||
        u.namaLengkap.toLowerCase().includes(q) ||
        (p.namaLengkapBesertaGelar || '').toLowerCase().includes(q) ||
        (p.nik || '').includes(q) ||
        (u.email || '').toLowerCase().includes(q) ||
        (u.whatsapp || '').includes(q) ||
        (p.domisiliKabupaten || '').toLowerCase().includes(q) ||
        (p.domisiliProvinsi || '').toLowerCase().includes(q) ||
        (p.alumni || p.almamater || '').toLowerCase().includes(q) ||
        (p.tahunDiutus || '').toLowerCase().includes(q) ||
        userGroups.some((g) => `${g.namaKelompok} ${g.pjNama}`.toLowerCase().includes(q))
      );
    });
  }, [
    scopedUsers,
    isSuperAdmin,
    genderFilter,
    completenessFilter,
    statusNikahFilter,
    alumniFilter,
    tahunDiutusFilter,
    provinsiFilter,
    statusAktifFilter,
    search,
    daiKelompokMap,
  ]);

  const getSortValue = useMemo(
    () => (u: UserAccount, key: 'nama' | 'id' | 'domisili' | 'alumni' | 'kelengkapan' | 'updated') => {
      switch (key) {
        case 'nama':
          return u.namaLengkap;
        case 'id':
          return u.id;
        case 'domisili':
          return u.profil?.domisiliKabupaten || u.kabupatenPenempatan || '';
        case 'alumni':
          return u.profil?.alumni || u.profil?.almamater || '';
        case 'kelengkapan':
          return computeProfileCompleteness(u).percent;
        case 'updated':
          return u.profil?.profileUpdatedAt || '';
      }
    },
    []
  );

  const table = useDataTable({
    items: filteredDirectory,
    initialSortKey: 'nama' as 'nama' | 'id' | 'domisili' | 'alumni' | 'kelengkapan' | 'updated',
    initialSortDir: 'asc',
    defaultPageSize: 20,
    getSortValue,
  });

  const stats = useMemo(() => {
    let lengkap = 0;
    let sebagian = 0;
    let belum = 0;
    let punyaFoto = 0;
    for (const u of scopedUsers) {
      const c = computeProfileCompleteness(u);
      if (c.label === 'Lengkap') lengkap++;
      else if (c.label === 'Sebagian') sebagian++;
      else belum++;
      if (u.profil?.fotoWajahUrl && u.profil?.fotoKtpUrl) punyaFoto++;
    }
    return { total: scopedUsers.length, lengkap, sebagian, belum, punyaFoto };
  }, [scopedUsers]);

  const handleExportExcel = () => {
    const rows = filteredDirectory.map((u) => {
      const flat = buildProfileFlatRecord(u);
      const ordered: Record<string, string | number> = {};
      UPDATE_PROFIL_HEADERS.forEach((h) => {
        ordered[h] = flat[h] ?? '';
      });
      return ordered;
    });
    const ws = XLSX.utils.json_to_sheet(rows, { header: UPDATE_PROFIL_HEADERS });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Update_Profil');
    const suffix = role === 'admin' ? 'Dai' : role === 'admin_muslimah' ? 'Daiyah' : 'Semua';
    XLSX.writeFile(wb, `SAPADAI_Update_Profil_${suffix}_${new Date().toISOString().slice(0, 10)}.xlsx`);
    onToast(`Berhasil mengekspor ${rows.length} data profil (69 kolom) ke Excel.`);
  };

  const handleDownloadImportTemplate = () => {
    const sampleRow: Record<string, string | number> = {};
    UPDATE_PROFIL_HEADERS.forEach((h) => {
      sampleRow[h] = '';
    });
    sampleRow.dai_id = 'SDI140420260101';
    sampleRow.nama_lengkap_tanpa_gelar = 'CONTOH NAMA DAI';
    sampleRow.nama_sesuai_ktp = 'CONTOH NAMA DAI';
    sampleRow.nik = '7371000000000001';
    sampleRow.email = 'contoh@gmail.com';
    sampleRow.alumni = 'IAI STIBA Makassar';
    sampleRow.tahun_diutus = '2026';
    sampleRow.pendidikan_terakhir = 'S1';
    sampleRow.tempat_lahir = 'MAKASSAR';
    sampleRow.tanggal_lahir = '1995-05-15';
    sampleRow.status_pernikahan = 'MENIKAH';

    const ws = XLSX.utils.json_to_sheet([sampleRow], { header: UPDATE_PROFIL_HEADERS });
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Update_Profil');
    XLSX.writeFile(wb, 'Template_Import_Update_Profil_SAPADAI.xlsx');
    onToast('Template Excel 69 kolom (Update_Profil) berhasil diunduh.');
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
        const sheetName = wb.SheetNames[0];
        const ws = wb.Sheets[sheetName];
        const parsed = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
        const valid = parsed.filter((row) =>
          String(row.dai_id || row.id || row.ID_Dai || '').trim()
        );
        setImportRows(valid);
        onToast(`Berhasil membaca ${valid.length} baris profil dari ${file.name}.`);
      } catch {
        setImportRows([]);
        onToast('Gagal membaca file. Pastikan format .csv atau .xlsx valid.');
      }
    };
    reader.readAsArrayBuffer(file);
    e.target.value = '';
  };

  const handleConfirmImport = async () => {
    if (!onBatchImportProfiles || importRows.length === 0) return;
    setImporting(true);
    setImportProgress({
      processed: 0,
      total: importRows.length,
      photosCopied: 0,
      photosSkipped: 0,
    });
    try {
      const res = await onBatchImportProfiles(importRows, (prog) => {
        setImportProgress(prog);
      });
      setImportOpen(false);
      setImportRows([]);
      setImportFileName('');
      const photoSummary =
        res.photosCopied > 0 || res.photosSkipped > 0 || res.photoErrors > 0
          ? ` · Foto Drive: ${res.photosCopied} diduplikasi ke folder resmi, ${res.photosSkipped} sudah ada${
              res.photoErrors > 0 ? `, ${res.photoErrors} terkendala akses` : ''
            }.`
          : '';
      onToast(
        `Import profil selesai: ${res.updated} diperbarui, ${res.added} profil baru ditambahkan.${photoSummary}`
      );
    } catch {
      onToast('Gagal mengimpor data profil.');
    } finally {
      setImporting(false);
      setImportProgress(null);
    }
  };

  // 1. DAI / DAIYAH SELF-SERVICE VIEW
  if (isDaiSelf) {
    return (
      <div className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              Profil {role === 'daiyah' ? 'Daiyah' : 'Dai'}
            </h1>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
              Perbarui biodata lengkap, foto KTP &amp; wajah formal, alamat domisili/asal, data keluarga, tarbiyah, dan rekening kafalah Anda.
            </p>
          </div>
        </div>

        <ProfileEditorForm
          user={currentUser}
          isSuperAdminEditor={false}
          editorEmail={currentUser.email || currentUser.id}
          wilayahMaster={wilayahMaster}
          onSaveProfile={onSaveDetailedProfile}
          onToast={onToast}
          onZoomImage={(src, title) => setLightbox({ src, title })}
        />

        {/* Lightbox */}
        <AppModal
          open={Boolean(lightbox)}
          onClose={() => setLightbox(null)}
          maxWidthClass="max-w-2xl"
          title={lightbox?.title || 'Pratinjau Foto'}
        >
          {lightbox && (
            <div className="flex justify-center">
              <img
                src={lightbox.src}
                alt={lightbox.title}
                referrerPolicy="no-referrer"
                className="max-h-[70vh] rounded-xl object-contain"
              />
            </div>
          )}
        </AppModal>
      </div>
    );
  }

  // 2. ADMIN (VIEW-ONLY DAI), ADMIN MUSLIMAH (VIEW-ONLY DAIYAH), SUPER ADMIN (VIEW + EDIT ALL)
  const directoryTitle =
    role === 'admin'
      ? 'Profil Seluruh Dai (Ikhwan)'
      : role === 'admin_muslimah'
        ? 'Profil Seluruh Daiyah (Akhwat)'
        : 'Profil Seluruh Dai & Daiyah';

  const directorySubtitle = isAdminViewer
    ? `Mode Lihat Saja — Anda dapat melihat keseluruhan maupun detail per ${role === 'admin_muslimah' ? 'Daiyah' : 'Dai'} (termasuk foto KTP, wajah, keluarga & rekening).`
    : 'Lihat, edit langsung seluruh data profil 69 kolom, atau import massal dari file CSV/Excel Update_Profil.';

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="text-xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
              {directoryTitle}
            </h1>
            {isAdminViewer && (
              <span
                className="inline-flex items-center gap-1 rounded-lg px-2.5 py-0.5 text-[11px] font-bold"
                style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
              >
                <Eye className="h-3 w-3" />
                <span>Lihat Saja</span>
              </span>
            )}
          </div>
          <p className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
            {directorySubtitle}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isSuperAdmin && (
            <div
              className="inline-flex items-center p-1 rounded-xl border"
              style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
            >
              <button
                type="button"
                onClick={() => setSuperAdminView('directory')}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: superAdminView === 'directory' ? 'var(--bg-surface)' : 'transparent',
                  color: superAdminView === 'directory' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                Direktori ({scopedUsers.length})
              </button>
              <button
                type="button"
                onClick={() => setSuperAdminView('mine')}
                className="rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer"
                style={{
                  backgroundColor: superAdminView === 'mine' ? 'var(--bg-surface)' : 'transparent',
                  color: superAdminView === 'mine' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                Profil Saya
              </button>
            </div>
          )}

          {(!isSuperAdmin || superAdminView === 'directory') && (
            <>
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

              {isSuperAdmin && onBatchImportProfiles && (
                <button
                  type="button"
                  onClick={() => setImportOpen(true)}
                  className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Upload className="h-3.5 w-3.5" />
                  <span>Import CSV/Excel</span>
                </button>
              )}
            </>
          )}
        </div>
      </div>

      {/* Super Admin Own Profile Tab */}
      {isSuperAdmin && superAdminView === 'mine' ? (
        <ProfileEditorForm
          user={currentUser}
          isSuperAdminEditor
          editorEmail={currentUser.email || currentUser.id}
          wilayahMaster={wilayahMaster}
          onSaveProfile={onSaveDetailedProfile}
          onToast={onToast}
          onZoomImage={(src, title) => setLightbox({ src, title })}
        />
      ) : (
        <>
          {/* KPI Summary Row */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <div className="surface-card p-4">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>Total {gTerms.daiLong}</span>
                <Users className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatNumberId(stats.total)}
              </p>
            </div>
            <div className="surface-card p-4">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>Profil Lengkap (≥85%)</span>
                <CheckCircle2 className="h-4 w-4 text-emerald-600" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-emerald-600">
                {formatNumberId(stats.lengkap)}
              </p>
            </div>
            <div className="surface-card p-4">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>Foto KTP &amp; Wajah Ada</span>
                <IdCard className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {formatNumberId(stats.punyaFoto)}
              </p>
            </div>
            <div className="surface-card p-4">
              <div className="flex items-center justify-between text-xs" style={{ color: 'var(--text-muted)' }}>
                <span>Belum Melengkapi</span>
                <AlertCircle className="h-4 w-4 text-amber-500" />
              </div>
              <p className="mt-1.5 text-2xl font-extrabold tabular-nums text-amber-600">
                {formatNumberId(stats.sebagian + stats.belum)}
              </p>
            </div>
          </div>

          {/* Search + Tombol Filter Multi-Kriteria */}
          <div className="surface-card p-4 space-y-3">
            <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2.5">
              <div className="relative flex-1 min-w-0">
                <Search className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2" style={{ color: 'var(--text-muted)' }} />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Cari nama, ID Dai, NIK, email, domisili, alumni, tahun diutus, atau kelompok PJ..."
                  className="input-field w-full pl-9 pr-8 py-2 text-xs"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch('')}
                    className="absolute right-2.5 top-1/2 -translate-y-1/2 p-0.5 cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    title="Hapus pencarian"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => setFilterPanelOpen((open) => !open)}
                  className="btn-secondary text-xs px-3.5 py-2"
                  style={
                    filterPanelOpen || activeFilterCount > 0
                      ? {
                          borderColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary)',
                          backgroundColor: 'var(--accent-soft)',
                        }
                      : undefined
                  }
                >
                  <Filter className="h-3.5 w-3.5" />
                  <span>Filter</span>
                  {activeFilterCount > 0 && (
                    <span
                      className="inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[10px] font-bold text-white tabular-nums"
                      style={{ backgroundColor: 'var(--accent-primary)' }}
                    >
                      {activeFilterCount}
                    </span>
                  )}
                </button>

                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={handleResetFilters}
                    className="btn-secondary text-xs px-3 py-2 text-rose-600 dark:text-rose-400"
                    title="Reset semua filter"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    <span className="hidden sm:inline">Reset</span>
                  </button>
                )}
              </div>
            </div>

            {/* Panel Filter Lengkap (Alumni/Jenis Dai, Tahun Diutus, PJ Dai/Kelompok, Provinsi, Status, Kelengkapan) */}
            {filterPanelOpen && (
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                }}
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                    Filter Data Profil {gTerms.dai}
                  </div>
                  <div className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Menampilkan <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(filteredDirectory.length)}</strong> dari{' '}
                    <strong>{formatNumberId(scopedUsers.length)}</strong> profil
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
                  {/* Filter PJ Dai / Kelompok Dai */}
                  {onChangeKelompokFilter && (
                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                        PJ Dai / Kelompok Dai
                      </label>
                      <select
                        value={activeKelompokFilter}
                        onChange={(e) => onChangeKelompokFilter(e.target.value)}
                        className="input-field w-full px-3 py-2 text-xs"
                      >
                        <option value={KELOMPOK_FILTER_ALL}>Semua Kelompok Dai</option>
                        {myPjKelompoks.length > 1 && (
                          <option value={KELOMPOK_FILTER_MY_PJ}>
                            Semua Kelompok PJ Saya ({myPjKelompoks.length})
                          </option>
                        )}
                        {kelompokList.map((klp) => (
                          <option key={klp.id} value={klp.id}>
                            {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                          </option>
                        ))}
                        <option value={KELOMPOK_FILTER_UNASSIGNED}>Belum Masuk Kelompok</option>
                      </select>
                    </div>
                  )}

                  {/* Filter Alumni / Jenis Dai */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Alumni / Jenis Dai
                    </label>
                    <select
                      value={alumniFilter}
                      onChange={(e) => setAlumniFilter(e.target.value)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Alumni / Jenis Dai</option>
                      {alumniFilterOptions.map((al) => (
                        <option key={al} value={al}>
                          {al}
                        </option>
                      ))}
                      <option value="__EMPTY__">Belum Diisi</option>
                    </select>
                  </div>

                  {/* Filter Tahun Diutus */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Tahun Diutus
                    </label>
                    <select
                      value={tahunDiutusFilter}
                      onChange={(e) => setTahunDiutusFilter(e.target.value)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Tahun Diutus</option>
                      {tahunDiutusFilterOptions.map((th) => (
                        <option key={th} value={th}>
                          Tahun {th}
                        </option>
                      ))}
                      <option value="__EMPTY__">Belum Diisi</option>
                    </select>
                  </div>

                  {/* Filter Provinsi */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Provinsi Penempatan / Domisili
                    </label>
                    <select
                      value={provinsiFilter}
                      onChange={(e) => setProvinsiFilter(e.target.value)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Provinsi</option>
                      {provinsiFilterOptions.map((pv) => (
                        <option key={pv} value={pv}>
                          {pv}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Kelengkapan Profil */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Kelengkapan Profil
                    </label>
                    <select
                      value={completenessFilter}
                      onChange={(e) =>
                        setCompletenessFilter(
                          e.target.value as 'ALL' | 'Lengkap' | 'Sebagian' | 'Belum Diisi'
                        )
                      }
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Kelengkapan</option>
                      <option value="Lengkap">Lengkap</option>
                      <option value="Sebagian">Sebagian</option>
                      <option value="Belum Diisi">Belum Diisi / Kosong</option>
                    </select>
                  </div>

                  {/* Filter Status Pernikahan */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Status Pernikahan
                    </label>
                    <select
                      value={statusNikahFilter}
                      onChange={(e) => setStatusNikahFilter(e.target.value)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Status Pernikahan</option>
                      {STATUS_PERNIKAHAN_OPTIONS.map((st) => (
                        <option key={st} value={st}>
                          {st}
                        </option>
                      ))}
                    </select>
                  </div>

                  {/* Filter Status Keaktifan */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                      Status Keaktifan
                    </label>
                    <select
                      value={statusAktifFilter}
                      onChange={(e) => setStatusAktifFilter(e.target.value)}
                      className="input-field w-full px-3 py-2 text-xs"
                    >
                      <option value="ALL">Semua Status Keaktifan</option>
                      <option value="Aktif">Aktif</option>
                      <option value="Cuti">Cuti</option>
                      <option value="Tugas Belajar">Tugas Belajar</option>
                      <option value="Nonaktif">Nonaktif</option>
                    </select>
                  </div>

                  {/* Filter Gender (Super Admin) */}
                  {isSuperAdmin && (
                    <div>
                      <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-muted)' }}>
                        Kategori (Dai / Daiyah)
                      </label>
                      <div
                        className="grid grid-cols-3 gap-1 p-1 rounded-xl border"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        {(['ALL', 'L', 'P'] as const).map((g) => (
                          <button
                            key={g}
                            type="button"
                            onClick={() => setGenderFilter(g)}
                            className="rounded-lg py-1.5 text-xs font-semibold cursor-pointer"
                            style={{
                              backgroundColor:
                                genderFilter === g ? 'var(--accent-primary)' : 'transparent',
                              color: genderFilter === g ? '#ffffff' : 'var(--text-secondary)',
                            }}
                          >
                            {g === 'ALL' ? 'Semua' : g === 'L' ? 'Dai' : 'Daiyah'}
                          </button>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Active Filter Summary Chips */}
            {activeFilterCount > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Filter aktif:
                </span>
                {alumniFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Alumni: {alumniFilter === '__EMPTY__' ? 'Belum Diisi' : alumniFilter}
                    <button type="button" onClick={() => setAlumniFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {tahunDiutusFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Tahun Diutus: {tahunDiutusFilter === '__EMPTY__' ? 'Belum Diisi' : tahunDiutusFilter}
                    <button type="button" onClick={() => setTahunDiutusFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {provinsiFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Provinsi: {provinsiFilter}
                    <button type="button" onClick={() => setProvinsiFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {completenessFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Kelengkapan: {completenessFilter}
                    <button type="button" onClick={() => setCompletenessFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {statusNikahFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Nikah: {statusNikahFilter}
                    <button type="button" onClick={() => setStatusNikahFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {statusAktifFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    Status: {statusAktifFilter}
                    <button type="button" onClick={() => setStatusAktifFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
                {isSuperAdmin && genderFilter !== 'ALL' && (
                  <span
                    className="inline-flex items-center gap-1 rounded-md border px-2 py-0.5 font-semibold"
                    style={{
                      borderColor: 'var(--accent-primary)',
                      backgroundColor: 'var(--accent-soft)',
                      color: 'var(--accent-primary)',
                    }}
                  >
                    {genderFilter === 'L' ? 'Dai' : 'Daiyah'}
                    <button type="button" onClick={() => setGenderFilter('ALL')} className="cursor-pointer">
                      <X className="h-3 w-3" />
                    </button>
                  </span>
                )}
              </div>
            )}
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
                    <th className="py-3 pl-4 pr-2 font-bold w-12">No</th>
                    <th className="py-3 px-3">
                      <div className="inline-flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => table.toggleSort('nama')}
                          className="inline-flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer hover:opacity-80"
                          style={{
                            color: table.sortKey === 'nama' ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                        >
                          <span>{gTerms.dai}</span>
                          <span className="text-[10px]">
                            {table.sortKey === 'nama' ? (table.sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </span>
                        </button>
                        <span className="opacity-35">·</span>
                        <button
                          type="button"
                          onClick={() => table.toggleSort('id')}
                          className="inline-flex items-center gap-1 font-bold uppercase tracking-wider cursor-pointer hover:opacity-80"
                          style={{
                            color: table.sortKey === 'id' ? 'var(--accent-primary)' : 'var(--text-muted)',
                          }}
                          title="Urutkan berdasarkan ID Dai"
                        >
                          <span>ID Dai</span>
                          <span className="text-[10px]">
                            {table.sortKey === 'id' ? (table.sortDir === 'asc' ? '↑' : '↓') : '↕'}
                          </span>
                        </button>
                      </div>
                    </th>
                    <SortableHeader
                      label="Domisili & Asal"
                      sortKey="domisili"
                      activeKey={table.sortKey}
                      direction={table.sortDir}
                      onToggle={table.toggleSort}
                      className="py-3 px-3"
                    />
                    <SortableHeader
                      label="Alumni & Keluarga"
                      sortKey="alumni"
                      activeKey={table.sortKey}
                      direction={table.sortDir}
                      onToggle={table.toggleSort}
                      className="py-3 px-3"
                    />
                    <SortableHeader
                      label="Kelengkapan"
                      sortKey="kelengkapan"
                      activeKey={table.sortKey}
                      direction={table.sortDir}
                      onToggle={table.toggleSort}
                      className="py-3 px-3"
                    />
                    <th className="py-3 px-4 text-right font-bold">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                  {isLoading && table.paginatedItems.length === 0 ? (
                    <TableSkeletonRows columns={6} rows={8} />
                  ) : table.paginatedItems.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="py-12 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                        Tidak ada data profil yang cocok dengan filter pencarian.
                      </td>
                    </tr>
                  ) : (
                    table.paginatedItems.map((u, idx) => {
                      const comp = computeProfileCompleteness(u);
                      const p = u.profil || ({} as UserAccount['profil']);
                      const faceUrl = getDirectDriveLink(p.fotoWajahUrl);
                      const displayName =
                        p.namaLengkapBesertaGelar || u.namaLengkap;
                      const stNikah = normalizeStatusPernikahan(p.statusPernikahan);

                      return (
                        <tr
                          key={u.id}
                          className="transition-colors hover:bg-black/[0.02] dark:hover:bg-white/[0.02]"
                        >
                          <td className="py-3 pl-4 pr-2 text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {table.startIndex + idx + 1}
                          </td>
                          <td className="py-3 px-3">
                            <div className="flex items-center gap-2.5 min-w-[200px]">
                              {faceUrl ? (
                                <img
                                  src={faceUrl}
                                  alt={u.namaLengkap}
                                  referrerPolicy="no-referrer"
                                  className="h-9 w-9 rounded-xl object-cover border shrink-0 cursor-zoom-in"
                                  style={{ borderColor: 'var(--border-subtle)' }}
                                  onClick={() => setLightbox({ src: faceUrl, title: `Foto Formal — ${displayName}` })}
                                />
                              ) : (
                                <SyariAvatar name={u.namaLengkap} gender={u.gender} size="sm" />
                              )}
                              <div className="min-w-0">
                                <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                                  {displayName}
                                </p>
                                <p className="text-[11px] font-mono-code truncate" style={{ color: 'var(--text-muted)' }}>
                                  {u.id} {p.nik ? `· NIK ${p.nik}` : ''}
                                </p>
                                {(daiKelompokMap.get(u.id.trim().toUpperCase()) || []).length > 0 && (
                                  <div className="mt-1 flex flex-wrap gap-1">
                                    {(daiKelompokMap.get(u.id.trim().toUpperCase()) || []).map((grp) => (
                                      <span
                                        key={grp.id}
                                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[10px] font-semibold"
                                        style={{
                                          backgroundColor: 'var(--accent-soft)',
                                          color: 'var(--accent-primary)',
                                        }}
                                        title={`PJ: ${grp.pjNama}`}
                                      >
                                        <UsersRound className="h-2.5 w-2.5 shrink-0" />
                                        <span className="truncate max-w-[120px]">{grp.namaKelompok}</span>
                                      </span>
                                    ))}
                                  </div>
                                )}
                              </div>
                            </div>
                          </td>
                          <td className="py-3 px-3 text-xs min-w-[160px]">
                            <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {p.domisiliKabupaten || u.kabupatenPenempatan || '-'}
                            </p>
                            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {p.domisiliProvinsi || u.provinsiPenempatan || '-'}
                            </p>
                          </td>
                          <td className="py-3 px-3 text-xs min-w-[160px]">
                            <p className="font-medium truncate" style={{ color: 'var(--text-primary)' }}>
                              {p.alumni || p.almamater || '-'}
                              {p.tahunDiutus ? ` (${p.tahunDiutus})` : ''}
                            </p>
                            <p className="text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                              {stNikah}
                              {stNikah === 'MENIKAH'
                                ? ` · ${p.jumlahAnak ?? 0} anak`
                                : ''}
                            </p>
                          </td>
                          <td className="py-3 px-3 min-w-[130px]">
                            <div className="flex items-center gap-2">
                              <div className="flex-1 h-1.5 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                                <div
                                  className="h-full rounded-full"
                                  style={{
                                    width: `${comp.percent}%`,
                                    backgroundColor:
                                      comp.percent >= 85
                                        ? '#059669'
                                        : comp.percent >= 30
                                          ? '#d97706'
                                          : '#94a3b8',
                                  }}
                                />
                              </div>
                              <span
                                className="text-[11px] font-bold tabular-nums w-9 text-right"
                                style={{ color: 'var(--text-primary)' }}
                              >
                                {comp.percent}%
                              </span>
                            </div>
                            <p className="text-[10px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
                              {p.fotoKtpUrl && p.fotoWajahUrl ? 'Foto KTP & Wajah ✓' : 'Foto belum lengkap'}
                            </p>
                          </td>
                          <td className="py-3 px-4 text-right whitespace-nowrap">
                            <div className="inline-flex items-center gap-1.5">
                              <button
                                type="button"
                                onClick={() => setDetailUser(u)}
                                className="inline-flex items-center gap-1 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                                style={{
                                  borderColor: 'var(--border-subtle)',
                                  color: 'var(--text-primary)',
                                  backgroundColor: 'var(--bg-surface)',
                                }}
                              >
                                <Eye className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                                <span>Detail</span>
                              </button>
                              {isSuperAdmin && (
                                <button
                                  type="button"
                                  onClick={() => setEditingUser(u)}
                                  className="btn-primary inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                                >
                                  <Edit3 className="h-3.5 w-3.5" />
                                  <span>Edit</span>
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
        </>
      )}

      {/* Detail Modal (Read-Only) */}
      <ProfileDetailModal
        user={detailUser}
        canEdit={isSuperAdmin}
        onClose={() => setDetailUser(null)}
        onEdit={(u) => {
          setDetailUser(null);
          setEditingUser(u);
        }}
        onZoomImage={(src, title) => setLightbox({ src, title })}
      />

      {/* Super Admin Edit Any Profile Modal */}
      <AppModal
        open={Boolean(editingUser)}
        onClose={() => setEditingUser(null)}
        maxWidthClass="max-w-4xl"
        title={`Edit Profil — ${editingUser?.namaLengkap || ''}`}
        subtitle={`Super Admin dapat mengedit seluruh biodata profil ${editingUser?.gender === 'P' ? 'Daiyah' : 'Dai'}. Rekening Berkah Mobile dikelola khusus di menu Rekening Berkah.`}
        headerLeft={
          editingUser ? (
            <SyariAvatar name={editingUser.namaLengkap} gender={editingUser.gender} size="sm" />
          ) : undefined
        }
      >
        {editingUser && (
          <ProfileEditorForm
            user={editingUser}
            isSuperAdminEditor
            editorEmail={currentUser.email || currentUser.id}
            wilayahMaster={wilayahMaster}
            onSaveProfile={async (updated, extras) => {
              const res = await onSaveDetailedProfile(updated, extras);
              setEditingUser(null);
              return res;
            }}
            onCancel={() => setEditingUser(null)}
            onToast={onToast}
            onZoomImage={(src, title) => setLightbox({ src, title })}
          />
        )}
      </AppModal>

      {/* Super Admin Batch Import CSV/Excel Modal */}
      <AppModal
        open={importOpen}
        onClose={() => setImportOpen(false)}
        maxWidthClass="max-w-2xl"
        title="Import Massal Profil Dai (CSV / Excel)"
        subtitle="Kompatibel langsung dengan file 03 - EDIT PROFIL - Update Profil.csv (69 kolom)."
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
              onClick={handleDownloadImportTemplate}
              className="inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-primary)' }}
            >
              <Download className="h-3.5 w-3.5" />
              <span>Unduh Template 69 Kolom</span>
            </button>
            <div className="flex-1" />
            <button
              type="button"
              onClick={() => setImportOpen(false)}
              className="rounded-xl border px-3.5 py-2 text-xs font-semibold cursor-pointer"
              style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-secondary)' }}
            >
              Batal
            </button>
            <button
              type="button"
              disabled={importRows.length === 0 || importing}
              onClick={handleConfirmImport}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              {importing ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <ShieldCheck className="h-3.5 w-3.5" />
              )}
              <span>Import {importRows.length} Profil</span>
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
              Pilih file CSV atau Excel (.csv / .xlsx) dengan kolom <code>dai_id</code>
            </p>
            <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Data dicocokkan otomatis berdasarkan <strong>ID Dai</strong>. Seluruh tautan foto KTP &amp; Pas Foto akan disalin dan dirapikan otomatis ke arsip foto resmi.
            </p>
            <label className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-semibold cursor-pointer mt-2">
              <FileSpreadsheet className="h-3.5 w-3.5" />
              <span>{importFileName ? `File: ${importFileName}` : 'Pilih File CSV / Excel'}</span>
              <input
                type="file"
                accept=".csv,.xlsx,.xls"
                onChange={handleImportFileChange}
                disabled={importing}
                className="hidden"
              />
            </label>
          </div>

          {importing && importProgress && (
            <div
              className="rounded-xl border p-3.5 space-y-2"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div className="flex items-center justify-between text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                <span className="inline-flex items-center gap-1.5">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>Memproses data &amp; merapikan arsip foto...</span>
                </span>
                <span className="tabular-nums">
                  {importProgress.processed}/{importProgress.total} baris
                </span>
              </div>
              <div className="h-2 rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full transition-all duration-300"
                  style={{
                    width: `${Math.min(100, Math.round((importProgress.processed / Math.max(1, importProgress.total)) * 100))}%`,
                    backgroundColor: 'var(--accent-primary)',
                  }}
                />
              </div>
              <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                Foto baru diduplikasi: <strong>{importProgress.photosCopied}</strong> · Sudah ada di folder: <strong>{importProgress.photosSkipped}</strong>
              </p>
            </div>
          )}

          {importRows.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Pratinjau ({Math.min(5, importRows.length)} dari {importRows.length} baris):
              </p>
              <div className="overflow-x-auto rounded-xl border" style={{ borderColor: 'var(--border-subtle)' }}>
                <table className="w-full text-[11px] text-left">
                  <thead style={{ backgroundColor: 'var(--bg-surface-muted)', color: 'var(--text-muted)' }}>
                    <tr>
                      <th className="px-3 py-2">dai_id</th>
                      <th className="px-3 py-2">Nama</th>
                      <th className="px-3 py-2">NIK</th>
                      <th className="px-3 py-2">Domisili</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                    {importRows.slice(0, 5).map((r, i) => (
                      <tr key={i}>
                        <td className="px-3 py-1.5 font-mono-code font-bold">{String(r.dai_id || r.id || '')}</td>
                        <td className="px-3 py-1.5">{String(r.nama_lengkap_tanpa_gelar || r.nama_lengkap_beserta_gelar || '-')}</td>
                        <td className="px-3 py-1.5 font-mono-code">{String(r.nik || '-')}</td>
                        <td className="px-3 py-1.5">{String(r.domisili_kabkota || '-')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </div>
      </AppModal>

      {/* Lightbox Modal */}
      <AppModal
        open={Boolean(lightbox)}
        onClose={() => setLightbox(null)}
        maxWidthClass="max-w-2xl"
        title={lightbox?.title || 'Pratinjau Foto'}
      >
        {lightbox && (
          <div className="flex justify-center">
            <img
              src={lightbox.src}
              alt={lightbox.title}
              referrerPolicy="no-referrer"
              className="max-h-[70vh] rounded-xl object-contain"
            />
          </div>
        )}
      </AppModal>
    </div>
  );
};
