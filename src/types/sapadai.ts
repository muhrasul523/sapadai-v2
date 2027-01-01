export type UserRole =
  | 'public'
  | 'super_admin'
  | 'admin'
  | 'admin_muslimah'
  | 'pj_transfer'
  | 'admin_viewer'
  | 'dai'
  | 'daiyah';

export type AuthRole = Exclude<UserRole, 'public'>;

export type ThemeId =
  | 'emerald'
  | 'glass'
  | 'bento'
  | 'tactile3d'
  | 'neumorphism'
  | 'retro_windows'
  | 'swiss_editorial'
  | 'skeuomorphism'
  | 'minimalist'
  | 'warm_editorial'
  | 'terminal_mono'
  | 'aura_glow'
  | 'studio_stage'
  | 'classic';

export type ColorMode = 'light' | 'dark';

export type SidebarStyleId =
  | 'classic'
  | 'drilldown'
  | 'stack3d'
  | 'workspaces'
  | 'search';

export type LoaderStyleId =
  | 'block_hp'
  | 'sand_timer'
  | 'paper_line'
  | 'sliding_puzzle'
  | 'heartbeat'
  | 'striped_progress'
  | 'newton_cradle'
  | 'ellipsis_text'
  | 'icons'
  | 'dots_wave'
  | 'dots_orbit'
  | 'dots_pulse'
  | 'dots_elastic'
  | 'skeleton'
  | 'text_shimmer'
  | 'circle'
  | 'bar'
  | 'time'
  | 'wifi'
  | 'pulse_grid';

export type ButtonStyleId =
  | 'classic'
  | 'motion'
  | 'reveal'
  | 'hover'
  | 'feedback'
  | 'liquid_morph';

export type ToggleStyleId =
  | 'preferences_switch'
  | 'lock_unlock'
  | 'neon'
  | 'day_night'
  | 'neumorphic'
  | 'on_off'
  | 'check_cross';

export type FontStyleId =
  | 'inter'
  | 'ibm_plex_sans'
  | 'atkinson'
  | 'source_sans_3'
  | 'public_sans'
  | 'dm_sans'
  | 'nunito_sans'
  | 'plus_jakarta';

export type UiRotationMode = 'manual' | 'scheduled_ordered' | 'scheduled_random';
export type UiEffectMode = 'fixed' | 'random_per_menu' | 'scheduled_random';
export type UiRotationInterval = 'hourly' | 'daily' | 'weekly' | 'per_session';

export interface UiExperienceConfig {
  enabledThemes: ThemeId[];
  themeOrder: ThemeId[];
  themeRotationMode: UiRotationMode;
  themeRotationInterval: UiRotationInterval;
  defaultTheme: ThemeId;
  defaultPaletteByTheme: Record<string, string>;
  paletteRotationMode?: 'fixed' | 'random_with_theme' | 'scheduled_random';
  enabledFonts?: FontStyleId[];
  fontOrder?: FontStyleId[];
  fontRotationMode?: UiRotationMode;
  fontRotationInterval?: UiRotationInterval;
  defaultFont?: FontStyleId;
  enabledSidebars: SidebarStyleId[];
  sidebarRotationMode: UiRotationMode;
  sidebarRotationInterval: UiRotationInterval;
  activeSidebar: SidebarStyleId;
  enabledLoaders: LoaderStyleId[];
  loaderMode: UiEffectMode;
  loaderInterval: UiRotationInterval;
  defaultLoader: LoaderStyleId;
  enabledButtonStyles: ButtonStyleId[];
  buttonMode: UiEffectMode;
  buttonInterval: UiRotationInterval;
  defaultButtonStyle: ButtonStyleId;
  enabledToggleStyles: ToggleStyleId[];
  toggleMode: UiEffectMode;
  toggleInterval: UiRotationInterval;
  defaultToggleStyle: ToggleStyleId;
  updatedAt?: string;
  updatedBy?: string;
}

export type GenderCode = 'L' | 'P';

export type KeaktifanStatus = 'Aktif' | 'Tidak Aktif' | 'Cuti' | 'Mutasi' | 'Nonaktif';

export type ReportStatus =
  | 'Menunggu Verifikasi'
  | 'Diverifikasi'
  | 'Revisi'
  | 'Ditolak';

export type LeaveStatus = 'Menunggu' | 'Disetujui' | 'Ditolak';

export type DocumentVisibility =
  | 'Publik'
  | 'Internal Dai & Daiyah'
  | 'Khusus Dai'
  | 'Khusus Daiyah'
  | 'Khusus Admin';

export type MenuKey =
  | 'dashboard'
  | 'sdm'
  | 'penempatan'
  | 'akun'
  | 'profil'
  | 'laporan'
  | 'verifikasi_laporan'
  | 'kisah_cerita'
  | 'tren_kinerja'
  | 'bobot_kinerja'
  | 'status_laporan'
  | 'kinerja_kafalah'
  | 'penyaluran_kafalah'
  | 'tanggungan_kafalah'
  | 'rekap_dpw_dpd'
  | 'perizinan'
  | 'dokumen'
  | 'narahubung'
  | 'galeri_landing'
  | 'kelola_akun'
  | 'rekening_berkah'
  | 'riwayat_aktivitas'
  | 'manajemen_admin'
  | 'manajemen_role_sk'
  | 'whatsapp_hub'
  | 'push_notifikasi'
  | 'monitoring_admin'
  // Super Admin Exclusive Control Center Modules (legacy bot keys kept for future re-enablement)
  | 'grup_wa'
  | 'cek_nomor'
  | 'ai_rag'
  | 'kuota_apikey'
  | 'riwayat_log'
  | 'konfigurasi_gas';

export interface TanggunganItem {
  id: string;
  nama: string;
  hubungan: 'Istri' | 'Suami' | 'Anak' | 'Orang Tua' | 'Lainnya';
  gender: GenderCode;
  tanggalLahir: string;
  statusTanggungan: 'Aktif Ditanggung' | 'Tidak Ditanggung';
  keterangan?: string;
}

export interface AppBrandingSettings {
  appName: string;
  appShortName: string;
  appSubtitle: string;
  appTitle: string;
  previewDescription: string;
  logoDataUrl: string;
  faviconDataUrl: string;
  syncFaviconWithLogo: boolean;
  ogImageDataUrl: string;
  ogImagePublicUrl: string;
  ogImageWidth?: number;
  ogImageHeight?: number;
  ogThemeId?: string;
  themeColor: string;
  updatedAt: string;
}

export interface LoginHistoryEntry {
  userId: string;
  namaLengkap: string;
  role: AuthRole;
  gender: GenderCode;
  lastLoginAt: string;
}

export interface PlacementUnitItem {
  kode: string;
  unit: string;
}

export interface PlacementHistoryItem {
  idRiwayat: string;
  idDai: string;
  nama: string;
  gender: GenderCode;
  status: KeaktifanStatus;
  idPenempatan: string;
  unit: string;
  idWilayah: string;
  pulau: string;
  provinsi: string;
  kabupaten: string;
  kecamatan?: string;
  kelurahan?: string;
  skPenempatan: string;
  tanggalMutasi: string;
}

export interface SpouseProfileItem {
  nama: string;
  wa: string;
  nik: string;
  tglLahir: string;
  anak: number;
}

export interface ProfileSaveExtras {
  base64Ktp?: string;
  fileNameKtp?: string;
  base64Wajah?: string;
  fileNameWajah?: string;
  editorEmail?: string;
}

export type MaintenanceModeType = 'block_login' | 'read_only';
export type MaintenanceAfterEstimateAction = 'keep_locked' | 'auto_open';

export interface MaintenanceConfig {
  enabled: boolean;
  mode: MaintenanceModeType;
  title: string;
  message: string;
  estimatedEndAt: string; // Format YYYY-MM-DDTHH:mm (WITA) atau kosong ''
  afterEstimateAction?: MaintenanceAfterEstimateAction; // 'keep_locked' (default) | 'auto_open'
  updatedAt?: string;
  updatedBy?: string;
}

export interface ClientDeviceInfo {
  deviceName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  platform: string;
  screenSize: string;
  isPwa: boolean;
  userAgent: string;
}

export interface SuperAdminSessionItem {
  sessionId: string;
  userId: string;
  namaLengkap: string;
  deviceName: string;
  deviceType: 'mobile' | 'tablet' | 'desktop';
  os: string;
  browser: string;
  platform: string;
  screenSize: string;
  isPwa: boolean;
  loginMethod: string;
  loginIdentifier: string;
  loginAt: string;
  loginAtMs: number;
  lastActiveAt: string;
  lastActiveAtMs: number;
  status: 'active' | 'revoked' | 'logged_out';
  revokedAt?: string;
  revokedReason?: string;
  isCurrent?: boolean;
}

export interface LoginAuthResponse {
  ok: boolean;
  user?: UserAccount;
  requiresOtp?: boolean;
  challengeId?: string;
  maskedWa?: string;
  ttlSeconds?: number;
  expiresAtMs?: number;
  deviceName?: string;
  waSent?: boolean;
  sessionToken?: string;
  sessionId?: string;
  error?: string;
  maintenanceBlocked?: boolean;
  maintenanceConfig?: MaintenanceConfig;
  source: 'gas';
}

export interface AccountCredentialRow {
  id: string;
  nama: string;
  wa: string;
  email: string;
  password: string;
  jenisKelamin?: string;
  status?: string;
  role?: string;
  updatedAt?: string;
  hasDefaultPassword?: boolean;
}

export interface AccountEditHistoryItem {
  id: string;
  timestamp: string;
  daiId: string;
  namaDai: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  sumber: string;
  perubahanData: string;
  dataAwal: string;
  dataPerubahan: string;
}

export type ActivityLogAction =
  | 'LOGIN'
  | 'OTP'
  | 'TAMBAH'
  | 'EDIT'
  | 'HAPUS'
  | 'IMPORT'
  | 'INFO_AKUN';

export interface ActivityLogItem {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  module: string;
  action: ActivityLogAction | string;
  targetId: string;
  summary: string;
  beforeJson?: string;
  afterJson?: string;
  status: string;
  waInfo?: string;
  emailInfo?: string;
}

export interface UserAccount {
  id: string; // e.g., SDI140420260101, DAI-2024-001, DYT-2024-001, ADM-001, SUP-001
  namaLengkap: string;
  gelarDepan?: string;
  gelarBelakang?: string;
  role: AuthRole; // Primary role
  roles: AuthRole[]; // Multi-role list for instant switching under the same ID
  gender: GenderCode;
  whatsapp: string; // normalized 628...
  email: string;
  statusKeaktifan: KeaktifanStatus;
  akunTerverifikasi: boolean;
  passwordUpdatedAt: string;
  /** Khusus Admin Pemantau (admin_viewer): hanya baca & daftar menu yang diizinkan */
  readOnly?: boolean;
  allowedMenus?: MenuKey[];
  genderScope?: 'ALL' | 'L' | 'P';
  // Penempatan & SK (Terhubung ke Kode Wilayah Resmi & Sheet Penempatan)
  nomorSK: string;
  tanggalSK: string;
  idPenempatan?: string;
  unitPenempatan?: string;
  idWilayah?: string;
  pulauPenempatan?: string;
  provinsiPenempatan: string;
  kabupatenPenempatan: string;
  kecamatanPenempatan?: string;
  kelurahanPenempatan?: string;
  skPenempatan?: string;
  tanggalMutasi?: string;
  lastUpdatePenempatan?: string;
  tahunAngkatan?: string;
  asalAlumni?: string;
  kategoriWilayah: 'Reguler' | 'Khusus' | '3T / Pedalaman';
  linkSKDrive?: string;
  // Profil detail lengkap (69 kolom Update_Profil + kompatibel dengan field lama)
  profil: {
    profileUpdatedAt?: string;
    namaLengkapBesertaGelar?: string;
    namaLengkapTanpaGelar?: string;
    namaSesuaiKtp?: string;
    gelarDepan?: string;
    gelarBelakang?: string;
    fotoKtpUrl?: string;
    fotoWajahUrl?: string;
    alumni?: string;
    tahunDiutus?: string;
    tanggalTibaTugas?: string;
    tempatLahir: string;
    tanggalLahir: string;
    nik: string;
    statusPernikahan:
      | 'Menikah'
      | 'Belum Menikah'
      | 'BELUM MENIKAH'
      | 'MENIKAH'
      | 'CERAI HIDUP'
      | 'CERAI MATI';
    jumlahTanggungan: number;
    pendidikanTerakhir: string;
    almamater: string;
    tahunTugasMulai: string;
    alamatDomisili: string;
    domisiliProvId?: string;
    domisiliProvinsi?: string;
    domisiliKabId?: string;
    domisiliKabupaten?: string;
    domisiliKecId?: string;
    domisiliKecamatan?: string;
    domisiliKelId?: string;
    domisiliKelurahan?: string;
    asalProvId?: string;
    asalProvinsi?: string;
    asalKabId?: string;
    asalKabupaten?: string;
    asalKecId?: string;
    asalKecamatan?: string;
    asalKelId?: string;
    asalKelurahan?: string;
    jenisBpjs?: string;
    namaAyahKandung?: string;
    namaIbuKandung?: string;
    istriList?: SpouseProfileItem[];
    jumlahIstri?: number;
    jumlahAnak?: number;
    marhalah?: string;
    namaMurabbi?: string;
    waMurabbi?: string;
    namaPimpinan?: string;
    jabatanPimpinan?: string;
    waPimpinan?: string;
    rekeningBerkahMobile?: string;
    namaBank?: string;
    namaBankLainnya?: string;
    nomorRekening?: string;
    namaPemilik?: string;
    kompetensiDakwah: string;
    kontakDaruratNama: string;
    kontakDaruratWa: string;
    customFields?: Record<string, string>;
  };
  /** Daftar tanggungan keluarga penerima kafalah */
  tanggungan?: TanggunganItem[];
}

export interface MonthlyReport {
  id: string;
  userId: string;
  namaPengirim: string;
  gender: GenderCode;
  wilayahPenempatan: string;
  periodeBulan: string; // YYYY-MM e.g. '2026-11'
  tanggalKirim: string;
  status: ReportStatus;
  nilaiKinerja: number | null;
  catatanVerifikator: string;
  verifikatorNama?: string;
  // Modular metrics & answers (easily extensible)
  jumlahHalaqah: number;
  jumlahBinaanAktif: number;
  jumlahKajianUmum: number;
  jumlahKhutbahAtauTaklim: number;
  programSosial: string;
  ringkasanCapaian: string;
  kendalaLapangan: string;
  usulanProgram: string;
  lampiranDriveUrl: string;
  customAnswers?: Record<string, string | number>;
}

export interface KinerjaScheduleSlot {
  id: number;
  buka: string;
  tutup: string;
}

export interface KinerjaMonthItem {
  nama_bulan: string;
  status: string;
}

export interface KinerjaConfig {
  nama_tombol_sukses: string;
  link_tombol_sukses: string;
  pesan_tombol_lajnah?: string;
  durasi_redirect: number;
  /** Pengaturan Tombol Konfirmasi ke Pimpinan Tempat Tugas */
  nama_tombol_pimpinan?: string;
  pimpinan_tampilkan_tombol?: boolean;
  pimpinan_catatan_tambahan?: string;
  /** Jadwal 1: Rutin setiap bulan (default tgl 1-5 WITA) — berlaku untuk SEMUA Dai & Daiyah Aktif */
  rutinAktif?: boolean;
  rutinTanggalMulai?: number;
  rutinJamMulai?: string;
  rutinTanggalSelesai?: number;
  rutinJamSelesai?: string;
  /** Jadwal 2: Insidentil — dapat dibuka Super Admin, Admin, atau Admin Muslimah khusus Dai/Daiyah Aktif terpilih */
  insidentilAktif?: boolean;
  insidentilJudul?: string;
  insidentilBuka?: string;
  insidentilTutup?: string;
  insidentilUserIds?: string[];
  /** Legacy fields kept for backwards compatibility */
  akses_1?: string;
  akses_2?: string;
  jadwal: KinerjaScheduleSlot[];
  /** Pengaturan Kategori Tantangan Dakwah, Kisah Inspiratif & Minimal Karakter Uraian (Super Admin) */
  kategori_tantangan?: string[];
  kategori_kisah?: string[];
  min_uraian_chars?: number;
}

export interface KinerjaInitData {
  bulan: string[];
  allBulan: KinerjaMonthItem[];
  amanah: string[];
  config: KinerjaConfig;
  registeredDaiWa?: { wa: string; id: string; nama: string }[];
  serverTimeWita: string;
}

export interface KinerjaReportRecord {
  timestamp: string;
  kode_laporan: string;
  id_laporan: string;
  bulan_laporan: string;
  id_pengguna: string;
  nama_dai: string;
  amanah: string;
  upload_persetujuan: string;
  a1_jml: number | string;
  a1_rincian: string;
  a2_jml: number | string;
  a2_rincian: string;
  a3_jml: number | string;
  a3_rincian: string;
  a4_jml: number | string;
  a4_rincian: string;
  a5_jml: number | string;
  a5_rincian: string;
  waktu_berkantor_jam: number | string;
  sharing_dai_jml: number | string;
  sharing_dai_rincian: string;
  c1_halaqah: number | string;
  c1_peserta: number | string;
  c1_aktif: number | string;
  c2_dirosa_halaqah: number | string;
  c2_dirosa_peserta: number | string;
  c2_dirosa_aktif: number | string;
  c2_tahsin_halaqah: number | string;
  c2_tahsin_peserta: number | string;
  c2_tahsin_aktif: number | string;
  c2_total_halaqah: number | string;
  c2_total_peserta: number | string;
  c2_total_aktif: number | string;
  khotbah_jumat: number | string;
  taklim_tablig: number | string;
  silaturahmi_internal_jml: number | string;
  silaturahmi_internal_rincian: string;
  silaturahmi_eksternal_jml: number | string;
  silaturahmi_eksternal_rincian: string;
  kegiatan_lainnya: string;
  marhalah: string;
  nama_murabbi: string;
  wa_murabbi: string;
  ketidakhadiran_tarbiyah: number | string;
  nama_pimpinan: string;
  jabatan_pimpinan: string;
  wa_pimpinan: string;
  c1_rincian: string;
  c2_rincian: string;
  evaluasi_pribadi?: string;
  tantangan_kategori?: string;
  tantangan_judul?: string;
  tantangan_uraian?: string;
  kisah_kategori?: string;
  kisah_judul?: string;
  kisah_uraian?: string;
  gender?: GenderCode;
}

export interface KinerjaSavePayload {
  id_pengguna: string;
  nama_dai: string;
  bulan_laporan: string;
  amanah: string;
  files: { name: string; base64: string; mimeType?: string; size?: number }[];
  existing_file_urls: string;
  a1_jml: number;
  a1_rincian: string;
  a2_jml: number;
  a2_rincian: string;
  a3_jml: number;
  a3_rincian: string;
  a4_jml: number;
  a4_rincian: string;
  a5_jml: number;
  a5_rincian: string;
  waktu_berkantor_jam: string;
  sharing_dai_jml: number;
  sharing_dai_rincian: string;
  c1_halaqah: number;
  c1_peserta: number;
  c1_aktif: number;
  c1_rincian: string;
  c2_dirosa_halaqah: number;
  c2_dirosa_peserta: number;
  c2_dirosa_aktif: number;
  c2_tahsin_halaqah: number;
  c2_tahsin_peserta: number;
  c2_tahsin_aktif: number;
  c2_total_halaqah: number;
  c2_total_peserta: number;
  c2_total_aktif: number;
  c2_rincian: string;
  khotbah_jumat: string;
  taklim_tablig: string;
  silaturahmi_internal_jml: number;
  silaturahmi_internal_rincian: string;
  silaturahmi_eksternal_jml: number;
  silaturahmi_eksternal_rincian: string;
  kegiatan_lainnya: string;
  marhalah: string;
  nama_murabbi: string;
  wa_murabbi: string;
  ketidakhadiran_tarbiyah: string;
  nama_pimpinan: string;
  jabatan_pimpinan: string;
  wa_pimpinan: string;
  evaluasi_pribadi?: string;
  tantangan_kategori?: string;
  tantangan_judul?: string;
  tantangan_uraian?: string;
  kisah_kategori?: string;
  kisah_judul?: string;
  kisah_uraian?: string;
}

export type KinerjaVerifikasiStatus =
  | 'Belum Masuk'
  | 'Menunggu Verifikasi'
  | 'Diterima'
  | 'Ditolak';

export interface KinerjaVerifikasiRecord {
  timestamp: string;
  id_verifikator: string;
  nama_verifikator: string;
  bulan_laporan: string;
  id_dai: string;
  id_laporan: string;
  status: 'Diterima' | 'Ditolak' | string;
  catatan: string;
}

export interface VerifikatorAssignment {
  adminUserId: string;
  verifikatorCode: string;
  namaVerifikator: string;
  genderScope: 'L' | 'P' | 'ALL';
  assignedDaiIds: string[];
}

export const DEFAULT_VIEWER_ALLOWED_MENUS: MenuKey[] = ['laporan', 'kisah_cerita'];

export const VIEWER_CONFIGURABLE_MENUS: {
  key: MenuKey;
  label: string;
  desc: string;
  isDefault?: boolean;
}[] = [
  {
    key: 'laporan',
    label: 'Laporan Kinerja',
    desc: 'Pantau tabel & rincian laporan kinerja + unduh CSV/Excel/PDF',
    isDefault: true,
  },
  {
    key: 'kisah_cerita',
    label: 'Kisah & Cerita Dakwah (Kisah Unik)',
    desc: 'Baca tantangan dakwah & kisah inspiratif + unduh CSV/Excel/PDF',
    isDefault: true,
  },
  {
    key: 'dashboard',
    label: 'Beranda (Ringkasan)',
    desc: 'Lihat statistik ringkas & grafik capaian',
  },
  {
    key: 'tren_kinerja',
    label: 'Tren & Nilai Kinerja',
    desc: 'Lihat tren nilai & peringkat kinerja bulanan',
  },
  {
    key: 'rekap_dpw_dpd',
    label: 'Rekap DPW & DPD',
    desc: 'Lihat rekapitulasi sebaran & kinerja per DPW/DPD',
  },
  {
    key: 'sdm',
    label: 'SDM (Data Dai/Daiyah)',
    desc: 'Lihat direktori data SDM secara baca saja',
  },
  {
    key: 'penempatan',
    label: 'Penempatan',
    desc: 'Lihat wilayah penempatan & riwayat mutasi SK',
  },
  {
    key: 'kinerja_kafalah',
    label: 'Kafalah',
    desc: 'Lihat rekap perhitungan kafalah bulanan',
  },
  {
    key: 'tanggungan_kafalah',
    label: 'Tanggungan Kafalah',
    desc: 'Lihat daftar tanggungan & penyesuaian kafalah',
  },
  {
    key: 'penyaluran_kafalah',
    label: 'Penyaluran Kafalah',
    desc: 'Lihat status penyaluran & transfer kafalah',
  },
  {
    key: 'perizinan',
    label: 'Perizinan',
    desc: 'Lihat riwayat pengajuan cuti & perizinan',
  },
  {
    key: 'dokumen',
    label: 'Dokumen',
    desc: 'Lihat & unduh berkas dokumen resmi',
  },
  {
    key: 'narahubung',
    label: 'Narahubung',
    desc: 'Lihat daftar kontak narahubung',
  },
];

export interface AdminAccount {
  id: string; // e.g., ADM-001
  nama: string;
  whatsapp: string; // normalized 628...
  kodeAkses: string; // kata sandi login khusus admin
  gender: GenderCode; // 'L' -> Admin (Dai), 'P' -> Admin Muslimah (Daiyah)
  role: 'admin' | 'admin_muslimah' | 'pj_transfer' | 'admin_viewer';
  email?: string;
  status: 'Aktif' | 'Nonaktif';
  kodeVerifikator?: string; // e.g., V-01, V-02
  /** Khusus Admin Pemantau (admin_viewer): mode lihat saja */
  readOnly?: boolean;
  /** Daftar menu yang boleh diakses oleh Admin Pemantau (default: ['laporan', 'kisah_cerita']) */
  allowedMenus?: MenuKey[];
  /** Cakupan data Dai/Daiyah untuk Admin Pemantau (default: 'ALL') */
  genderScope?: 'ALL' | 'L' | 'P';
  createdAt?: string;
  updatedAt?: string;
}

export type KinerjaLevelColor = 'emerald' | 'sky' | 'amber' | 'rose' | 'violet';

export interface KinerjaIndicatorWeightItem {
  key: keyof KinerjaReportRecord;
  label: string;
  satuan: string;
  target: number;
  prioritas: number;
  aktif: boolean;
  berlakuUntuk: 'semua' | 'dai' | 'daiyah';
}

export interface KinerjaLevelTier {
  id: string;
  urutan: number; // 1 = tertinggi, 4 = terendah
  nama: string;
  minScore: number;
  maxScore: number;
  color: KinerjaLevelColor;
  keterangan?: string;
}

export interface KaryaUnggulanTariffItem {
  key: 'a1_jml' | 'a2_jml' | 'a3_jml' | 'a4_jml' | 'a5_jml';
  kode: string;
  label: string;
  satuan: string;
  nominalRp: number;
  aktif: boolean;
}

export interface KafalahTariffConfig {
  kafalahPokokRp: number;
  tunjanganKinerjaPerPoinRp: number;
  tunjanganIstriRp: number;
  tunjanganAnakRp: number;
  batasMaksimalKafalahRp: number;
  showRincianKafalahToDai: boolean;
  requireVerifiedForNilaiAndKafalah?: boolean;
  tunjanganAmanah: Record<string, number>;
  tunjanganWilayah: Record<string, number>;
}

export interface KinerjaScoringConfig {
  indicators: KinerjaIndicatorWeightItem[];
  levels: KinerjaLevelTier[];
  karyaUnggulan: KaryaUnggulanTariffItem[];
  capIndicatorAt100: boolean;
  kafalahTariff: KafalahTariffConfig;
  updatedAt?: string;
  updatedBy?: string;
}

export interface KafalahRecord {
  id: string;
  userId: string;
  namaPenerima: string;
  gender: GenderCode;
  wilayahPenempatan: string;
  periodeBulan: string; // YYYY-MM
  nilaiKinerja: number;
  predikatKinerja: 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan';
  kafalahPokok: number;
  tunjanganWilayah: number;
  tunjanganKinerja: number;
  potongan: number;
  totalDiterima: number;
  statusPenyaluran: 'Tersalurkan' | 'Diproses' | 'Ditunda';
  tanggalTransfer?: string;
  catatan?: string;
}

export interface LeaveUploadFile {
  name: string;
  base64: string;
  mimeType?: string;
  size?: number;
}

export interface LeaveConfig {
  jenisPerizinan: string[];
  jatahCutiSemester: number;
  updatedAt?: string;
  updatedBy?: string;
}

export type KafalahTanggunganCategory =
  | 'termin'
  | 'penambah'
  | 'pengurang'
  | 'khusus'
  | 'tanggungan'
  | 'persaudaraan';

export type PersaudaraanTingkat = 'DPW' | 'DPD' | '';

export interface KafalahTanggunganRule {
  id: string;
  daiId: string;
  namaDai: string;
  gender: GenderCode;
  kategori: KafalahTanggunganCategory;
  /** Format YYYY-MM, contoh: '2027-01' */
  bulanMulai: string;
  /** Format YYYY-MM atau '' (kosong berarti berlaku seterusnya mulai bulanMulai) */
  bulanSelesai: string;
  /** Nominal dalam Rupiah (untuk termin atau tanggungan full 100% bernilai 0) */
  nominal: number;
  /** Jika true (khusus kategori tanggungan/persaudaraan), pihak penanggung menanggung 100% total kafalah sehingga tanggungan Lajnah Dai otomatis Rp 0 */
  isFullTanggungan?: boolean;
  /** Khusus kategori termin: tanggal/jadwal pencairan, contoh 'Tanggal 5' */
  terminTanggal?: string;
  /** Khusus kategori tanggungan: pihak penanggung, contoh 'DPW', 'DPD', 'Ponpes', 'Sekolah', 'Rumah Quran' */
  pihakPenanggung?: string;
  /** Khusus kategori persaudaraan: tingkat DPW (Provinsi) atau DPD (Kabupaten/Kota) */
  persaudaraanTingkat?: PersaudaraanTingkat;
  /** Khusus kategori persaudaraan: kode wilayah resmi Kemendagri (provId atau kabId) */
  persaudaraanKodeWilayah?: string;
  /** Khusus kategori persaudaraan: label gabungan mis. 'DPW Sulawesi Selatan' atau 'DPD Kota Makassar' */
  persaudaraanNamaWilayah?: string;
  persaudaraanProvinsi?: string;
  persaudaraanKabupaten?: string;
  keterangan?: string;
  status: 'Aktif' | 'Nonaktif';
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface TerminOptionItem {
  id: string;
  nama: string;
  /** Tanggal mulai pencairan dalam bulan (1–31) */
  tanggalMulai: number;
  /** Tanggal selesai pencairan dalam bulan (1–31) */
  tanggalSelesai: number;
}

export interface KafalahTanggunganConfig {
  /** Izin edit terpisah untuk Admin (Ikhwan) */
  allowAdminEdit: boolean;
  /** Izin edit terpisah untuk Admin Muslimah (Akhwat) */
  allowAdminMuslimahEdit: boolean;
  /** Daftar pihak penanggung dinamis untuk kategori Tanggungan */
  pihakPenanggungOptions: string[];
  /** Daftar termin pencairan terstruktur (nama + rentang tanggal 1–31) */
  terminOptions: TerminOptionItem[];
  /** Kompatibilitas mundur label termin lama */
  terminPresets?: string[];
  updatedAt?: string;
  updatedBy?: string;
}

export type KafalahPenyaluranStatus =
  | 'Belum Ada Tagihan'
  | 'Ditanggung Daerah'
  | 'Belum Disalurkan'
  | 'Sebagian'
  | 'Lunas';

export interface KafalahPenyaluranItem {
  id: string;
  daiId: string;
  namaDai: string;
  gender: GenderCode;
  /** Nomor Rekening Berkah Mobile (digit saja) sebagai kunci utama pencocokan */
  rekeningBerkah: string;
  /** Bulan tagihan kafalah format YYYY-MM */
  bulan: string;
  /** Tanggal transfer / penyaluran format YYYY-MM-DD */
  tanggalPenyaluran: string;
  /** Nominal yang disalurkan (Rupiah) */
  nominal: number;
  keterangan?: string;
  sumber?: 'manual' | 'import';
  createdAt?: string;
  createdBy?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface LeaveRequest {
  id: string;
  userId: string;
  namaPemohon: string;
  gender: GenderCode;
  wilayahPenempatan: string;
  jenisPengajuan: string;
  tanggalMulai: string;
  tanggalSelesai: string;
  durasiHari?: number;
  alasan: string;
  lampiranUrl?: string;
  tanggalPengajuan: string;
  status: LeaveStatus;
  catatanKeputusan?: string;
  diputuskanOleh?: string;
  tanggalKeputusan?: string;
}

export interface DocumentCategoryItem {
  id: string;
  nama: string;
  deskripsi?: string;
  urutan: number;
}

export interface DocumentItem {
  id: string;
  judul: string;
  kategori: string;
  deskripsi: string;
  nomorDokumen?: string;
  visibility: DocumentVisibility;
  fileUrl: string;
  formatFile: 'PDF' | 'JPG' | 'PNG' | 'LINK' | 'DOCX' | 'XLSX' | 'Drive Folder';
  ukuranFile: string;
  updatedAt: string;
  diunggahOleh: string;
  diunggahOlehRole?: string;
}

export interface ContactPerson {
  id: string;
  nama: string;
  kategori?: string;
  jabatan: string;
  divisi: string;
  whatsapp: string; // normalized 628...
  jamLayanan: string;
  cakupan: 'Publik & Umum' | 'Khusus Dai (Ikhwan)' | 'Khusus Daiyah (Akhwat)' | 'Administrasi & Kafalah';
  publik: boolean;
  urutan?: number;
  urutanKategori?: number;
}

export interface LandingPhotoItem {
  id: string;
  url: string;
  caption: string;
  active: boolean;
  urutan: number;
  uploadedBy?: string;
  uploadedAt?: string;
}

export interface LandingPhotosConfig {
  mode: 'sequential' | 'random';
  intervalSec: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface PublicLandingKaryaItem {
  key: 'a1_jml' | 'a2_jml' | 'a3_jml' | 'a4_jml' | 'a5_jml';
  kode: string;
  label: string;
  satuan: string;
  total: number;
}

export interface PublicLandingStats {
  daiAktifTotal: number;
  daiAktifIkhwan: number;
  daiAktifAkhwat: number;
  provinsiCount: number;
  kabupatenCount: number;
  periodeLaporan: string;
  jumlahPelaporPeriode: number;
  tarbiyahHalaqah: number;
  tarbiyahPeserta: number;
  tarbiyahAktif?: number;
  dirosaHalaqah: number;
  dirosaPeserta: number;
  dirosaAktif?: number;
  tahsinHalaqah: number;
  tahsinPeserta: number;
  tahsinAktif?: number;
  tahsinDirosaHalaqah: number;
  tahsinDirosaPeserta: number;
  tahsinDirosaAktif?: number;
  karyaUnggulan: PublicLandingKaryaItem[];
  updatedAt?: string;
}

export interface BackendConfig {
  mode: 'gas';
  gasEndpointUrl: string;
  apiToken: string;
  driveFolderId: string;
  lastSyncedAt: string | null;
}

export interface KelompokDai {
  id: string;
  namaKelompok: string;
  pjAdminId: string;
  pjNama: string;
  pjWa: string; // normalized 628...
  pjEmail?: string;
  memberIds: string[]; // Uppercase Dai IDs; a Dai can belong to multiple Kelompok Dai
  catatan?: string;
  createdAt?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export type KelompokFilterValue = 'ALL' | '__MY_PJ__' | '__UNASSIGNED__' | string;

export interface DpwMasterEntry {
  id: string;
  provinsi: string;
  pulau?: string;
  isFormed: boolean;
  statusRaw?: string;
  namaKetua?: string;
  waKetua?: string;
  namaSekretaris?: string;
  waSekretaris?: string;
}

export interface DpdMasterEntry {
  id: string;
  kabupaten: string;
  provinsi: string;
  pulau?: string;
  isFormed: boolean;
  statusRaw?: string;
  namaKetua?: string;
  waKetua?: string;
  namaSekretaris?: string;
  waSekretaris?: string;
}

export interface DpwDpdMasterConfig {
  enabled: boolean;
  spreadsheetId: string;
  dpwSheetName: string;
  dpdSheetName: string;
  cacheTtlSeconds?: number;
  updatedAt?: string;
  updatedBy?: string;
}

export interface DpwDpdMasterSyncData {
  ok: boolean;
  source: 'live_sheet' | 'cache' | 'backup_sheet' | 'disabled' | 'error';
  config: DpwDpdMasterConfig;
  syncedAt: string;
  spreadsheetTitle?: string;
  totalProvinsi: number;
  formedDpwCount: number;
  totalKabupaten: number;
  formedDpdCount: number;
  dpwList: DpwMasterEntry[];
  dpdList: DpdMasterEntry[];
  syncError?: string;
}

export interface SapadaiStateSnapshot {
  users: UserAccount[];
  admins?: AdminAccount[];
  kelompokDai?: KelompokDai[];
  units?: PlacementUnitItem[];
  placementHistory?: PlacementHistoryItem[];
  reports: MonthlyReport[];
  kafalah: KafalahRecord[];
  leaves: LeaveRequest[];
  documents: DocumentItem[];
  documentCategories?: DocumentCategoryItem[];
  contacts: ContactPerson[];
  landingPhotos?: LandingPhotoItem[];
  landingPhotosConfig?: LandingPhotosConfig;
  publicStats?: PublicLandingStats;
  branding?: AppBrandingSettings;
  maintenanceConfig?: MaintenanceConfig;
  dpwDpdMaster?: DpwDpdMasterSyncData | null;
  activityLogs?: ActivityLogItem[];
}

/* ============================================================================
   SUPER ADMIN EXCLUSIVE SUITE TYPES (Wapisender WA Gateway, Grup Anti-Ban,
   Cek Nomor Massal, AI RAG, Multi-Key Quota Pool, Bot Logs & Diagnostics)
   ============================================================================ */

export interface WaGatewaySettings {
  // Wapisender Gateway ONLY (ReChat omitted per user requirement)
  wapisenderBaseUrl: string;
  wapisenderDeviceKey: string;
  wapisenderApiKey?: string;
  wapisenderApiKeyMasked: string;
  webhookSecret: string;
  smartReactionEnabled: boolean; // ⏳ -> ✅ -> 2-min auto clear
  simulateTyping: boolean;
  priorityForAdmins: boolean;

  // Centralized Admin Bot Group (ONLY configured in 1 place)
  adminGroupId: string;
  adminGroupName: string;
  quotaCheckKeywords: string;
  quotaNotifyEnabled: boolean;
  quotaNotifyMode: 'always' | 'low_only';
  quotaLowThresholdPct: number;

  // Auto-reply, Triggers, AI RAG & Cache
  botActive: boolean;
  triggerKeyword: string;
  smalltalkEnabled: boolean;
  answerCacheEnabled: boolean;
  followupMemoryEnabled: boolean;
  geminiPrimaryModel: string;
  geminiFallbackModel: string;
  notFoundMessage: string;
  rateLimitMessage: string;
  quotaExhaustedMessage: string;

  // Email Notification & 5-Minute Security Token (WA + Email)
  emailNotificationEnabled: boolean;
  emailSenderAlias: string;
  emailSenderName: string;
  passwordTokenTtlMinutes: number;
  notifyEmailOnReport: boolean;
  notifyEmailOnLeave: boolean;
  notifyEmailOnKafalah: boolean;

  // WhatsApp RBAC & Rate Limits
  accessRestrictionEnabled: boolean;
  superAdminNumbers: string;
  adminNumbers: string;
  adminMaxWords: number;
  adminMaxRequests: number;
  adminWindowMinutes: number;
  adminCooldownSeconds: number;
  adminMaxChunks: number;
  publicMaxWords: number;
  publicMaxRequests: number;
  publicWindowMinutes: number;
  publicCooldownSeconds: number;
  publicMaxChunks: number;
}

export type RagSourceType =
  | 'PDF'
  | 'DOCX'
  | 'XLSX'
  | 'TXT'
  | 'Google Sheets'
  | 'Google Docs'
  | 'Google Slides'
  | 'Web URL';

export interface RagDocument {
  id: string;
  citationTitle: string;
  sourceType: RagSourceType;
  sourceUrl: string;
  status: 'ACTIVE' | 'INACTIVE';
  chunkCount: number;
  chunks: string[];
  updatedAt: string;
}

export interface GeminiApiKeySlot {
  keyId: string;
  label: string;
  maskedKey: string;
  priority: number;
  status: 'ACTIVE' | 'INACTIVE';
  healthState: 'READY' | 'COOLDOWN' | 'INVALID' | 'DISABLED';
  cooldownUntilWita: string;
  usageToday: number;
  dailyLimit: number;
  totalRequests: number;
  total429: number;
  lastUsedWita: string;
  lastError: string;
  notes: string;
}

export interface QuotaDailyUsage {
  dateWita: string;
  modelName: string;
  requestsTotal: number;
  requestsSuccess: number;
  requests429: number;
  requestsError: number;
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  waMessagesSent: number;
  lastUpdatedWita: string;
}

export type BotLogStatus =
  | 'SENT'
  | 'RATE_LIMITED'
  | 'NOT_FOUND'
  | 'ERROR'
  | 'TEST_OK'
  | 'QUOTA_EXHAUSTED';

export interface BotChatLog {
  logId: string;
  timestampWita: string;
  chatType: 'group' | 'private' | 'web_test';
  senderId: string;
  senderName: string;
  groupId: string;
  groupName: string;
  question: string;
  answer: string;
  citations: string[];
  status: BotLogStatus;
  responseMs: number;
  matchedChunks: number;
  usedCache?: boolean;
  usedSmallTalk?: boolean;
  errorDetail?: string;
}

export interface WebhookTraceEntry {
  timestampWita: string;
  status: string;
  reason: string;
  chatType: string;
  senderId: string;
  groupId: string;
  textPreview: string;
  payloadKeys: string;
  sendOk?: boolean;
  sendError?: string;
}

export interface WebhookDiagnostics {
  lastWebhook: WebhookTraceEntry;
  lastWebhookTrace: WebhookTraceEntry;
  lastStatusWebhook: WebhookTraceEntry;
}

export interface WaGroupParticipant {
  phone: string; // normalized 628...
  jid: string;
  displayName: string;
  role: 'Pemilik / Super Admin' | 'Admin' | 'Anggota';
  messageCount?: number;
}

export interface WaGroupJoinRequest {
  id: string;
  phone: string;
  displayName: string;
  requestedAt: string;
}

export interface WaGroupInfo {
  jid: string; // raw 120363...@g.us
  name: string;
  topic: string;
  ownerJid: string;
  inviteLink: string;
  participants: WaGroupParticipant[];
  joinRequests: WaGroupJoinRequest[];
}

export interface GroupCreationHistoryItem {
  id: string;
  groupName: string;
  groupJid: string;
  inviteLink: string;
  createdAtWita: string;
  status: 'Berjalan' | 'Selesai' | 'Dihentikan' | 'Gagal';
  totalTarget: number;
  addedCount: number;
  inviteSentCount: number;
  failedCount: number;
}

export interface NumberCheckEntry {
  id: string;
  name: string;
  phone: string; // normalized 628...
  source: 'Manual' | 'Excel/CSV' | 'Scrap Grup' | 'Direktori SAPADAI';
  status: 'Menunggu' | 'Aktif' | 'Tidak Aktif' | 'Error';
  checkedAt?: string;
}

export interface ActiveGroupJobBanner {
  running: boolean;
  groupName: string;
  processed: number;
  total: number;
  added: number;
  invited: number;
  statusText: string;
}

export interface NotificationLogEntry {
  id: string;
  timestampWita: string;
  channel: 'WA + Email' | 'Email' | 'WhatsApp';
  recipientName: string;
  recipientEmail: string;
  recipientWa: string;
  senderAlias: string;
  subject: string;
  category: 'Token Sandi (5 Menit)' | 'Laporan Kinerja' | 'Kafalah' | 'Perizinan' | 'Uji Notifikasi';
  status: 'Terkirim' | 'Gagal';
}

export interface DriveFolderEntry {
  key: string;
  label: string;
  folderId: string;
  folderUrl: string;
  role: 'draf' | 'formatted';
  namingFormat: string;
  description: string;
  isSystem?: boolean;
  active: boolean;
}

export interface SuperAdminSuiteState {
  gateway: WaGatewaySettings;
  ragDocuments: RagDocument[];
  apiKeys: GeminiApiKeySlot[];
  quotaToday: QuotaDailyUsage;
  chatLogs: BotChatLog[];
  diagnostics: WebhookDiagnostics;
  groups: WaGroupInfo[];
  groupHistory: GroupCreationHistoryItem[];
  notificationLogs?: NotificationLogEntry[];
}

/* ============================================================================
   WHATSAPP HUB (WAPISENDER LIVE GATEWAY, BROADCAST & AUDIT GRUP)
   ============================================================================ */

export interface WaGatewayMeta {
  baseUrl: string;
  apiKeyConfigured: boolean;
  apiKeyMasked: string;
  deviceKeyConfigured: boolean;
  deviceKeyMasked: string;
  webhookSecretConfigured?: boolean;
  webhookSecretMasked?: string;
  lastWebhookAt?: string;
  lastWebhookEvent?: string;
  lastWebhookDevice?: string;
  lastDevicePhone?: string;
  lastDeviceName?: string;
}

export interface WaDeviceListItem {
  deviceKey: string;
  name: string;
  phone: string;
  status: string;
  connected: boolean;
}

export interface WaDeviceStatusResponse {
  ok: boolean;
  connected: boolean;
  status: string;
  phone?: string;
  pushName?: string;
  platform?: string;
  battery?: number | null;
  groupCount?: number;
  availableDevices?: WaDeviceListItem[];
  qrCode?: string;
  pairingCode?: string;
  message?: string;
  error?: string;
  gatewayMeta?: WaGatewayMeta;
  timestamp?: string;
}

export interface WaChatLogMessage {
  id: string;
  timestamp: string;
  timestampMs: number;
  direction: 'IN' | 'OUT';
  chatType: 'private' | 'group';
  chatJid: string;
  chatName: string;
  senderPhone: string;
  senderName: string;
  messageType: string;
  messageText: string;
  charCount: number;
  messageId: string;
  deviceKey: string;
  status: string;
}

export interface WaGroupActivitySenderStat {
  phone: string;
  senderName: string;
  messageCount: number;
  charCount: number;
  avgChars: number;
  firstMessageMs: number;
  lastMessageMs: number;
  lastMessageAt: string;
}

export interface WaGroupActivityGroupStat {
  groupJid: string;
  groupName: string;
  totalMessages: number;
  totalChars: number;
  senders: WaGroupActivitySenderStat[];
}

export interface WaQrResponse {
  ok: boolean;
  connected?: boolean;
  status?: string;
  qrImage?: string;
  qrString?: string;
  expiresInSec?: number;
  message?: string;
  error?: string;
  gatewayMeta?: WaGatewayMeta;
  timestamp?: string;
}

export interface WaPairingCodeResponse {
  ok: boolean;
  phone?: string;
  pairingCode?: string;
  message?: string;
  error?: string;
  timestamp?: string;
}

export interface WaLiveGroupParticipant {
  jid: string;
  phone: string; // normalized 628...
  displayName: string;
  role: 'Pemilik / Super Admin' | 'Admin' | 'Anggota';
  isAdmin: boolean;
  isSuperAdmin: boolean;
}

export interface WaLiveGroupItem {
  jid: string; // raw 120363...@g.us
  name: string;
  topic: string;
  ownerJid: string;
  inviteLink: string;
  participantCount: number;
  participants: WaLiveGroupParticipant[];
}

export interface WaParticipantActionResult {
  ok: boolean;
  statusCode?: number;
  message?: string;
}

export interface WaGroupAuditRule {
  id: string;
  groupJid: string;
  groupName: string;
  kategori: string;
  statuses: string[]; // e.g. ['Aktif'], ['Aktif', 'Cuti'], ['Tidak Aktif']
  gender: 'ALL' | 'L' | 'P';
  kelompokIds: string[]; // empty = semua kelompok sesuai status/gender; filled = khusus kelompok terpilih
  provinsiList?: string[]; // empty = semua provinsi; filled = khusus provinsi terpilih
  extraUserIds: string[]; // Dai/Daiyah tambahan manual yang wajib ikut
  excludedUserIds: string[]; // Dai/Daiyah dikecualikan manual
  specialContactIds: string[]; // Orang Khusus (Non-Dai) yang wajib ikut
  catatan?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WaSpecialContact {
  id: string;
  nama: string;
  wa: string; // normalized 628...
  jabatan: string;
  catatan?: string;
  updatedAt?: string;
  updatedBy?: string;
}

export interface WaAuditConfigResponse {
  ok: boolean;
  groupRules: WaGroupAuditRule[];
  specialContacts: WaSpecialContact[];
  error?: string;
  timestamp?: string;
}

export interface WaMediaAttachment {
  fileName: string;
  mimeType: string;
  sizeBytes: number;
  mediaType: 'image' | 'document' | 'video' | 'audio';
  localPreviewUrl?: string;
  base64?: string;
  uploadedUrl?: string;
  fileId?: string;
}

export type WaBroadcastRecipientStatus =
  | 'queued'
  | 'paused'
  | 'sending'
  | 'sent'
  | 'failed'
  | 'canceled';

export interface WaBroadcastJobItem {
  key: string;
  nama: string;
  wa: string;
  id: string;
  kind: 'dai' | 'special' | 'manual' | 'excel';
  provinsi: string;
  kabupaten: string;
  unit: string;
  kelompok: string;
  statusKeaktifan: string;
  user?: UserAccount;
  deliveryStatus: WaBroadcastRecipientStatus;
  note?: string;
  sentAt?: string;
}

export type WaBroadcastJobStatus =
  | 'queued'
  | 'running'
  | 'paused'
  | 'completed'
  | 'canceled';

export interface WaBroadcastCampaignJob {
  id: string;
  title: string;
  createdAt: string;
  createdAtMs: number;
  startedAtMs?: number;
  finishedAtMs?: number;
  status: WaBroadcastJobStatus;
  messageTemplate: string;
  attachment?: WaMediaAttachment | null;
  batchSize: number;
  minDelaySec: number;
  maxDelaySec: number;
  batchPauseSec: number;
  simulateTyping: boolean;
  targetSummary: string;
  linkGrup?: string;
  namaGrup?: string;
  statusText: string;
  items: WaBroadcastJobItem[];
}

export interface WaBroadcastHistoryItem {
  id: string;
  timestamp: string;
  mode: 'single' | 'broadcast';
  targetSummary: string;
  messagePreview: string;
  attachmentName?: string;
  total: number;
  sent: number;
  failed: number;
  canceled?: number;
  status: 'Selesai' | 'Dihentikan' | 'Berjalan';
}

/* ============================================================================
   WHATSAPP AUTO-NOTIFICATIONS, ANTI-SPAM QUEUE & KINERJA REMINDER
   ============================================================================ */

export type WaNotifEventKey =
  | 'profil_edit'
  | 'laporan_input'
  | 'laporan_verifikasi'
  | 'perizinan_ajukan'
  | 'perizinan_keputusan'
  | 'sdm_upsert'
  | 'penempatan_mutasi'
  | 'kafalah_update'
  | 'tanggungan_update'
  | 'akun_ubah_wa'
  | 'akun_ubah_sandi'
  | 'akun_admin_edit'
  | 'dokumen_update'
  | 'admin_kelompok_update'
  | 'pengaturan_sistem';

export interface WaNotifEventConfig {
  enabledAdminGroup: boolean;
  enabledDai: boolean;
  enabledDaiEmail?: boolean;
  enabledDaiApp?: boolean;
  templateAdminGroup: string;
  templateDai: string;
}

export interface WaKinerjaReminderGroupTarget {
  jid: string;
  name: string;
  genderFilter: 'ALL' | 'L' | 'P';
  kelompokFilter?: string;
}

export type KinerjaReminderSendMode =
  | 'pre_open'
  | 'open'
  | 'countdown'
  | 'close'
  | 'personal'
  | 'daily_recap';

export interface WaKinerjaPreOpenConfig {
  enabled: boolean;
  /** Jam sebelum jadwal input dibuka (default 6 jam -> 18:00 WITA H-1) */
  hoursBeforeOpen: number;
  /** Override jam kirim manual HH:mm WITA (opsional, mis. 18:00) */
  manualSendHour?: string;
  /** Jeda antar grup dalam menit (default 5 menit) */
  groupDelayMinutes: number;
  /** Jeda antar format pesan di dalam grup yang sama dalam detik (default 8 detik) */
  messageStepDelaySec: number;
  sendFormatLaporan: boolean;
  templateFormatLaporan: string;
  sendFormatPersetujuan: boolean;
  templateFormatPersetujuan: string;
  sendArahanUmum: boolean;
  templateArahanUmum: string;
}

export interface WaKinerjaCountdownConfig {
  enabled: boolean;
  openDay: number;
  openTime: string; // default '00:00'
  closeDay: number;
  closeTime: string; // default '23:59' (diperlakukan hingga 23:59:59)
  groupDelayMinutes: number;
  enableOpenNotif: boolean;
  templateOpen: string;
  enableDailyCountdown: boolean;
  dailySendHours: string[]; // tgl 1 s/d (closeDay - 1)
  enableLastDayInterval: boolean;
  lastDayIntervalHours: number; // default 6 jam di tgl 5
  lastDaySendHours: string[]; // default ['00:00', '06:00', '12:00', '18:00']
  templateCountdown: string;
  enableCloseNotif: boolean;
  templateClose: string;
}

export interface WaKinerjaPersonalReminderConfig {
  enabled: boolean;
  sendEmail: boolean;
  sendApp: boolean;
  sendWaJapri: boolean;
  onlyNotSubmittedOrRejected: boolean;
  followCountdownSchedule: boolean;
  includeOpenNotif: boolean;
  subjectTemplate: string;
  messageTemplate: string;
  rejectedMessageTemplate: string;
}

export interface WaKinerjaReminderConfig {
  enabled: boolean;
  startDay: number;
  endDay: number;
  sendHours: string[];
  targetPeriodMode: 'prev_month' | 'current_month';
  targetGroups: WaKinerjaReminderGroupTarget[];
  dailyRecapEnabled?: boolean;
  dailyRecapGroupDelayMinutes?: number;
  includeSubmittedNames: boolean;
  includeApprovedNames?: boolean;
  includePendingNames?: boolean;
  includeNotSubmittedNames: boolean;
  includeRejectedNames: boolean;
  groupByProvinceCode?: boolean;
  appShortLink?: string;
  template: string;
  preOpen?: WaKinerjaPreOpenConfig;
  countdown?: WaKinerjaCountdownConfig;
  personal?: WaKinerjaPersonalReminderConfig;
  lastSentLog?: Record<string, string>;
}

export type WaLinkPreviewFrameSize =
  | 'compact'
  | 'standard'
  | 'wide_16_9'
  | 'square'
  | 'custom';

export type WaLinkPreviewRenderMode =
  | 'native_og'
  | 'rich_banner_image'
  | 'auto';

export type WaLinkPreviewCornerStyle = 'rounded' | 'pill_soft' | 'sharp';

export interface WaLinkPreviewConfig {
  enabled: boolean;
  enableWaJapri: boolean;
  enableWaGroup: boolean;
  enableEmail: boolean;
  waRenderMode: WaLinkPreviewRenderMode;
  largeThumbnail: boolean;
  frameSize: WaLinkPreviewFrameSize;
  frameWidth: number;
  frameHeight: number;
  cornerStyle: WaLinkPreviewCornerStyle;
  themeId: string;
  customBgStart?: string;
  customBgEnd?: string;
  customAccentColor?: string;
  defaultUrl: string;
  imageUrl: string;
  imageFileId?: string;
  badgeText: string;
  title: string;
  subtitle: string;
  description: string;
  ctaText: string;
  footerText: string;
  showLogo: boolean;
  showBadge: boolean;
  showSubtitle: boolean;
  showDescription: boolean;
  showCta: boolean;
  showFooter: boolean;
}

export interface WaNotifAutomationConfig {
  enabledAdminGroup: boolean;
  enabledDai: boolean;
  enabledDaiEmail?: boolean;
  enabledDaiApp?: boolean;
  adminGroupJid: string;
  adminGroupName: string;
  samePersonDelaySec: number;
  crossUserDelaySec: number;
  otpCooldownSec: number;
  otpMaxPerWindow: number;
  otpWindowMinutes: number;
  events: Record<WaNotifEventKey, WaNotifEventConfig>;
  kinerjaReminder: WaKinerjaReminderConfig;
  linkPreview?: WaLinkPreviewConfig;
  updatedAt?: string;
  updatedBy?: string;
}

export type WaNotifQueueStatus = 'QUEUED' | 'SENT' | 'FAILED' | 'CANCELED';

export interface WaNotifQueueItem {
  id: string;
  createdAt: string;
  scheduledAt: string;
  scheduledAtMs?: number;
  sentAt: string;
  status: WaNotifQueueStatus;
  eventKey: string;
  targetType: 'admin_group' | 'dai' | 'reminder_group';
  targetJidOrPhone: string;
  targetName: string;
  actorId: string;
  actorName: string;
  daiId: string;
  daiName: string;
  message: string;
  attempts: number;
  lastError: string;
}

export interface WaKinerjaReminderPreviewItem {
  groupJid: string;
  groupName: string;
  genderFilter: 'ALL' | 'L' | 'P';
  kelompokFilter?: string;
  bulanLabel: string;
  totalDai: number;
  jmlSudah: number;
  jmlDiterima?: number;
  jmlMenunggu?: number;
  jmlBelum: number;
  jmlDitolak: number;
  persenSudah: number;
  provinceCount?: number;
  renderedMessage: string;
}

export interface WaKinerjaPersonalPreviewSample {
  idDai: string;
  namaDai: string;
  email: string;
  wa: string;
  provinsi: string;
  kelompok: string;
  statusLaporan: string;
  catatanTolak?: string;
  renderedSubject: string;
  renderedMessage: string;
}

export interface WaKinerjaReminderPreviewBundle {
  bulanLabel: string;
  bulanKapital?: string;
  countdownInfo?: {
    sisaHari: number;
    sisaJam: number;
    sisaMenit: number;
    sisaWaktuTeks: string;
    isWithinWindow?: boolean;
    isClosed?: boolean;
    openDay?: number;
    openTime?: string;
    closeDay?: number;
    closeTime?: string;
    hariTanggalContoh?: string;
    jadwalPraBukaLabel: string;
    jadwalBukaLabel: string;
    jadwalTutupLabel: string;
    preOpenHour?: string;
  };
  preOpenPreviews?: Array<{
    key: string;
    title: string;
    enabled: boolean;
    renderedMessage: string;
  }>;
  countdownPreviews?: {
    open: string;
    countdown: string;
    close: string;
  };
  personalPreview?: {
    totalEligible: number;
    totalBelum: number;
    totalDitolak: number;
    totalWithEmail: number;
    totalWithWa: number;
    samples: WaKinerjaPersonalPreviewSample[];
  };
  previews: WaKinerjaReminderPreviewItem[];
  timestamp?: string;
}

/* ============================================================================
   WAGATE FULL INTEGRATION & ADMIN WHATSAPP ACCESS PERMISSIONS
   ============================================================================ */

export type WaAdminFeatureKey =
  | 'connect'
  | 'live_chat'
  | 'cek_nomor'
  | 'groups'
  | 'kirim_pesan'
  | 'riwayat_bc'
  | 'auto_notif';

export type WaAdminFeatureFlags = Record<WaAdminFeatureKey, boolean>;

export interface WaAdminPermissionConfig {
  defaultAdminPermissions: WaAdminFeatureFlags;
  byAdminId: Record<string, WaAdminFeatureFlags>;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_WA_ADMIN_FEATURE_FLAGS: WaAdminFeatureFlags = {
  connect: false,
  live_chat: true,
  cek_nomor: true,
  groups: true,
  kirim_pesan: true,
  riwayat_bc: true,
  auto_notif: false,
};

export interface WaDeviceItem {
  sessionId: string;
  deviceKey: string;
  name: string;
  phone: string;
  status: string;
  connected: boolean;
  isActive?: boolean;
  webhookUrl?: string;
  qrCode?: string;
  pairingCode?: string;
  sentToday?: number;
  receivedToday?: number;
  createdAt?: string;
  updatedAt?: string;
}

export interface WaDeviceSettings {
  autoRead: boolean;
  typingIndicator: boolean;
  alwaysOnline: boolean;
}

export interface WaCheckNumberResult {
  phone: string;
  jid?: string;
  validFormat: boolean;
  checked: boolean;
  isRegistered: boolean | null;
  gatewayOffline?: boolean;
  cached?: boolean;
  name?: string;
  avatarUrl?: string;
  about?: string;
  message: string;
}

export interface WaChatListItem {
  jid: string;
  name: string;
  phone?: string;
  isGroup: boolean;
  unreadCount: number;
  lastMessage: string;
  lastMessageType?: string;
  lastMessageAt: string;
  lastTimestampMs: number;
  isPinned?: boolean;
  isArchived?: boolean;
  isMuted?: boolean;
  avatarUrl?: string;
}

export interface WaChatMessageItem {
  id: string;
  messageId: string;
  chatJid: string;
  fromMe: boolean;
  senderJid?: string;
  senderName?: string;
  senderPhone?: string;
  type: string;
  text: string;
  caption?: string;
  mediaUrl?: string;
  fileName?: string;
  mimeType?: string;
  quotedMessage?: {
    id?: string;
    senderName?: string;
    text?: string;
  } | null;
  reactions?: Array<{ emoji: string; count?: number; sender?: string }>;
  status?: 'pending' | 'sent' | 'delivered' | 'read' | 'failed' | string;
  timestamp: string;
  timestampMs: number;
  isEdited?: boolean;
  isDeleted?: boolean;
}

export interface WaBroadcastCampaign {
  id: string;
  name: string;
  sessionId: string;
  status: 'DRAFT' | 'SCHEDULED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELED' | 'FAILED' | string;
  message?: string;
  messages?: string[];
  totalRecipients: number;
  sentCount: number;
  failedCount: number;
  pendingCount: number;
  minDelaySec?: number;
  maxDelaySec?: number;
  batchSize?: number;
  batchDelaySec?: number;
  scheduledAt?: string;
  scheduledTimes?: string[];
  recurrence?: string;
  createdAt: string;
  updatedAt?: string;
  completedAt?: string;
  mediaName?: string;
}

export interface WaBroadcastRecipient {
  id: string;
  phone: string;
  name?: string;
  status: 'PENDING' | 'SENT' | 'FAILED' | 'SKIPPED' | string;
  error?: string;
  sentAt?: string;
}

export interface WaMessageLogItem {
  id: string;
  sessionId: string;
  to: string;
  targetName?: string;
  type: string;
  message: string;
  status: string;
  error?: string;
  createdAt: string;
}

export interface WaParticipantJob {
  id: string;
  sessionId: string;
  groupJid: string;
  groupName?: string;
  action: string;
  status: 'PENDING' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'CANCELED' | 'FAILED' | string;
  total: number;
  processed: number;
  successCount: number;
  failedCount: number;
  createdAt: string;
  updatedAt?: string;
  items?: Array<{
    phone: string;
    name?: string;
    status: string;
    message?: string;
  }>;
}

// Modular Form Schema definitions so individual fields can be appended easily
export interface ModularFieldConfig {
  key: string;
  label: string;
  type: 'text' | 'number' | 'textarea' | 'select' | 'date' | 'url';
  placeholder?: string;
  required?: boolean;
  options?: string[];
  helperText?: string;
  section: string;
}

export const PROFILE_FORM_SCHEMA: ModularFieldConfig[] = [
  { key: 'tempatLahir', label: 'Tempat Lahir', type: 'text', placeholder: 'Contoh: Makassar', required: true, section: 'Identitas Pribadi' },
  { key: 'tanggalLahir', label: 'Tanggal Lahir', type: 'date', required: true, section: 'Identitas Pribadi' },
  { key: 'nik', label: 'NIK (16 Digit)', type: 'text', placeholder: '7371xxxxxxxxxxxx', required: true, section: 'Identitas Pribadi' },
  { key: 'statusPernikahan', label: 'Status Pernikahan', type: 'select', options: ['Menikah', 'Belum Menikah'], required: true, section: 'Identitas Pribadi' },
  { key: 'jumlahTanggungan', label: 'Jumlah Tanggungan Keluarga', type: 'number', placeholder: '0', required: true, section: 'Identitas Pribadi' },
  { key: 'pendidikanTerakhir', label: 'Pendidikan Terakhir', type: 'text', placeholder: 'Contoh: S1 Pendidikan Agama Islam / STIBA', required: true, section: 'Pendidikan & Kompetensi' },
  { key: 'almamater', label: 'Almamater / Ma\'had', type: 'text', placeholder: 'Contoh: STIBA Makassar', required: true, section: 'Pendidikan & Kompetensi' },
  { key: 'kompetensiDakwah', label: 'Bidang Kompetensi Utama', type: 'text', placeholder: 'Contoh: Tahsin & Tahfidz, Fiqih, Pembinaan Remaja', required: true, section: 'Pendidikan & Kompetensi' },
  { key: 'tahunTugasMulai', label: 'Tahun Mulai Penugasan', type: 'text', placeholder: '2022', required: true, section: 'Domisili & Kontak Darurat' },
  { key: 'alamatDomisili', label: 'Alamat Domisili Penugasan Lengkap', type: 'textarea', placeholder: 'Jalan, Kelurahan/Desa, Kecamatan, Kabupaten/Kota', required: true, section: 'Domisili & Kontak Darurat' },
  { key: 'kontakDaruratNama', label: 'Nama Kontak Darurat (Keluarga/Koordinator)', type: 'text', placeholder: 'Nama lengkap', required: true, section: 'Domisili & Kontak Darurat' },
  { key: 'kontakDaruratWa', label: 'Nomor WhatsApp Kontak Darurat (628...)', type: 'text', placeholder: '62812xxxxxxxx', required: true, helperText: 'Otomatis dinormalisasi ke format 628...', section: 'Domisili & Kontak Darurat' },
];

export const REPORT_FORM_SCHEMA: ModularFieldConfig[] = [
  { key: 'jumlahHalaqah', label: 'Jumlah Halaqah Tarbiyah Binaan', type: 'number', placeholder: '0', required: true, section: 'Capaian Kuantitatif Bulanan' },
  { key: 'jumlahBinaanAktif', label: 'Total Binaan / Murabbi Aktif', type: 'number', placeholder: '0', required: true, section: 'Capaian Kuantitatif Bulanan' },
  { key: 'jumlahKajianUmum', label: 'Jumlah Kajian Umum / Tabligh', type: 'number', placeholder: '0', required: true, section: 'Capaian Kuantitatif Bulanan' },
  { key: 'jumlahKhutbahAtauTaklim', label: 'Jumlah Khutbah / Majelis Taklim', type: 'number', placeholder: '0', required: true, section: 'Capaian Kuantitatif Bulanan' },
  { key: 'programSosial', label: 'Program Sosial & Keummatan', type: 'textarea', placeholder: 'Ringkasan bakti sosial, pembinaan muallaf, santunan, atau program kemasyarakatan...', required: true, section: 'Narasi & Evaluasi Lapangan' },
  { key: 'ringkasanCapaian', label: 'Ringkasan Capaian Utama Bulan Ini', type: 'textarea', placeholder: 'Tuliskan perkembangan dakwah dan capaian target bulanan...', required: true, section: 'Narasi & Evaluasi Lapangan' },
  { key: 'kendalaLapangan', label: 'Kendala & Tantangan di Wilayah Tugas', type: 'textarea', placeholder: 'Sampaikan kendala operasional, sarana, atau koordinasi jika ada...', required: false, section: 'Narasi & Evaluasi Lapangan' },
  { key: 'usulanProgram', label: 'Usulan & Kebutuhan Dukungan Pusat', type: 'textarea', placeholder: 'Saran program atau dukungan materi/administrasi yang dibutuhkan...', required: false, section: 'Narasi & Evaluasi Lapangan' },
  { key: 'lampiranDriveUrl', label: 'Tautan Lampiran Bukti (Google Drive)', type: 'url', placeholder: 'https://drive.google.com/drive/folders/...', required: false, helperText: 'Lampiran dokumentasi kegiatan (non-wajah muslimah) atau rekap absensi PDF di Google Drive.', section: 'Lampiran Dokumen' },
];

export interface RollbackBatchItem {
  batchId: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: string;
  module: string;
  operationType: 'IMPORT' | 'PENCATATAN' | string;
  actionLabel: string;
  fileName: string;
  summary: string;
  totalCount: number;
  addedCount: number;
  updatedCount: number;
  deletedCount: number;
  status: 'AKTIF' | 'DIKEMBALIKAN';
  restoredAt?: string;
  restoredBy?: string;
  restoreSummary?: string;
  canRollback: boolean;
}

export interface RollbackBatchDetail {
  batchId: string;
  previewSamples: string[];
  affectedTargets: {
    targetLabel: string;
    willDeleteCount: number;
    willRestoreCount: number;
  }[];
}

export interface RollbackResult {
  ok: boolean;
  batchId?: string;
  deletedCount?: number;
  restoredCount?: number;
  reinsertedCount?: number;
  restoreSummary?: string;
  restoredAt?: string;
  restoredBy?: string;
  error?: string;
}

/* ==========================================================================
   MOBILE APP (PWA) INSTALL TRACKING, POPUP BERANDA & PUSH NOTIFIKASI
   ========================================================================== */

export type AppPushPopupFrequency =
  | 'every_visit'
  | 'once_per_session'
  | 'once_per_day'
  | 'disabled';

export interface AppPushPopupConfig {
  enabled: boolean;
  frequency: AppPushPopupFrequency;
  hideWhenBothActive: boolean;
  targetRoles: 'all' | 'dai_only';
  customTitle: string;
  customMessage: string;
  updatedAt?: string;
  updatedBy?: string;
}

export const DEFAULT_APP_PUSH_POPUP_CONFIG: AppPushPopupConfig = {
  enabled: true,
  frequency: 'every_visit',
  hideWhenBothActive: true,
  targetRoles: 'all',
  customTitle: 'Pasang Aplikasi & Aktifkan Notifikasi SAPADAI',
  customMessage:
    'Pasang SAPADAI ke layar utama HP Anda agar akses lebih cepat seperti aplikasi mobile, serta aktifkan notifikasi untuk menerima pengumuman penting dari Lajnah Dai.',
  updatedAt: '',
  updatedBy: '',
};

export interface AppDeviceStatusItem {
  userId: string;
  namaLengkap: string;
  role: string;
  gender: string;
  installedApp: boolean;
  installedAt: string;
  loggedInViaMobileApp: boolean;
  lastMobileAppLoginAt: string;
  lastBrowserLoginAt: string;
  lastAccessMode: string;
  lastPlatform: string;
  notificationPermission: 'granted' | 'denied' | 'default' | 'unsupported' | string;
  notificationEnabledAt: string;
  totalLogins: number;
  mobileAppLogins: number;
  userAgentShort: string;
  appBuildId: string;
  updatedAt: string;
}

export type PushNotificationPriority = 'normal' | 'penting' | 'mendesak';
export type PushNotificationTargetType = 'all' | 'kelompok' | 'provinsi' | 'person';
export type NotificationChannelType = 'app' | 'wa' | 'email';

export interface PushNotificationDeliveryResult {
  app?: { enabled: boolean; ok: boolean; count: number; error?: string };
  wa?: { enabled: boolean; ok: boolean; sent: number; failed: number; mode?: string; error?: string };
  email?: { enabled: boolean; ok: boolean; sent: number; failed: number; error?: string };
}

export interface PushNotificationCampaign {
  id: string;
  title: string;
  body: string;
  priority: PushNotificationPriority | string;
  targetMenu: string;
  targetType: PushNotificationTargetType | string;
  targetSummary: string;
  targetUserIds: string[];
  recipientCount: number;
  readBy: string[];
  readCount: number;
  senderId: string;
  senderName: string;
  senderRole: string;
  createdAt: string;
  createdAtMs: number;
  status: string;
  channels?: NotificationChannelType[];
  deliverySummary?: string;
}

export interface UserPushNotificationItem {
  id: string;
  title: string;
  body: string;
  priority: PushNotificationPriority | string;
  targetMenu: string;
  targetSummary: string;
  senderName: string;
  createdAt: string;
  createdAtMs: number;
  isRead: boolean;
}

/* ============================================================================
   PORTAL MONITORING KETUA DPW & PENGAWAS KHUSUS (/monitoring)
   ============================================================================ */

export type MonitoringScopeMode = 'selected_dai' | 'provinsi' | 'all';

export interface MonitoringDpwOverride {
  provId?: string;
  namaProvinsi: string;
  namaKetua?: string;
  waKetua?: string;
  enabled: boolean;
  hasCustomPassword?: boolean;
  newPassword?: string;
  clearCustomPassword?: boolean;
  extraDaiIds?: string[];
  excludedDaiIds?: string[];
}

export interface MonitoringCustomAccount {
  id: string;
  nama: string;
  jabatan: string;
  wa: string;
  active: boolean;
  hasPassword?: boolean;
  newPassword?: string;
  scopeMode: MonitoringScopeMode;
  daiIds: string[];
  provinsiList: string[];
  catatan?: string;
  updatedAt?: string;
}

export interface MonitoringPortalConfig {
  enabled: boolean;
  defaultDpwEnabled: boolean;
  defaultDpwPasswordSet: boolean;
  newDefaultDpwPassword?: string;
  dpwOverrides: MonitoringDpwOverride[];
  customAccounts: MonitoringCustomAccount[];
  dpwMasterList?: DpwMasterEntry[];
  updatedAt?: string;
  updatedBy?: string;
}

export interface MonitoringSession {
  accountId: string;
  accountType: 'ketua_dpw' | 'custom';
  nama: string;
  jabatan: string;
  wa: string;
  scopeMode: MonitoringScopeMode;
  provinsiList: string[];
  daiCount: number;
}

export interface MonitoringDaiUser {
  id: string;
  namaLengkap: string;
  gender: 'L' | 'P' | string;
  statusKeaktifan: string;
  kelompok?: string;
  provinsiPenempatan: string;
  kabupatenPenempatan: string;
  kecamatanPenempatan?: string;
  unitPenempatan: string;
  kategoriWilayah?: string;
  skPenempatan?: string;
  nomorSK?: string;
  tanggalSK?: string;
  tanggalMutasi?: string;
  profil?: {
    namaLengkapTanpaGelar?: string;
    gelarDepan?: string;
    gelarBelakang?: string;
    fotoWajahUrl?: string;
    alumni?: string;
    tahunDiutus?: string;
    namaPimpinan?: string;
    statusKeaktifan?: string;
    jumlahIstri?: number;
    jumlahAnak?: number;
  };
}

export interface MonitoringDataPayload {
  session: MonitoringSession;
  branding: {
    appName: string;
    organizationName: string;
    logoUrl: string;
  };
  months: string[];
  selectedMonth: string;
  scoringConfig: KinerjaScoringConfig | null;
  daiUsers: MonitoringDaiUser[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  tanggunganRules: KafalahTanggunganRule[];
  penyaluranList: KafalahPenyaluranItem[];
  placementHistory?: PlacementHistoryItem[];
  leaves?: LeaveRequest[];
  historicalArchive?: HistoricalArchiveRecord[];
  timestamp?: string;
}

export type HistoricalArchiveStatus =
  | 'Diterima'
  | 'Menunggu Verifikasi'
  | 'Ditolak'
  | 'Belum Lapor';

export interface HistoricalArchiveRecord {
  id: string; // `${daiId}::${bulanYm}`
  daiId: string;
  namaDai: string;
  bulanYm: string; // YYYY-MM
  bulanLaporan: string; // e.g. "Januari 2023"
  statusLaporan: HistoricalArchiveStatus;
  totalKafalah: number; // Nominal final Rp dari Excel (abaikan rumus kafalah aktif)
  waktuBerkantorJam: number;
  sharingDaiJml: number;
  c1Halaqah: number;
  c1Peserta: number;
  c1Aktif: number;
  c2TotalHalaqah: number;
  c2TotalPeserta: number;
  c2TotalAktif: number;
  khotbahJumat: number;
  taklimTablig: number;
  silaturahmiInternalJml: number;
  silaturahmiEksternalJml: number;
  a1Jml: number;
  a2Jml: number;
  a3Jml: number;
  a4Jml: number;
  a5Jml: number;
  catatan?: string;
  updatedAt?: string;
  updatedBy?: string;
}



