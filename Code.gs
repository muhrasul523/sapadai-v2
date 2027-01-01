/**
 * ============================================================================
 * SAPADAI — Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan
 * Wahdah Islamiyah | Google Apps Script Backend API (Sheet Terkelompok 01 s.d. 13)
 * ============================================================================
 * Urutan Sheet Bernomor (1 Domain = 1 Nomor, Ringkas & Tanpa Redundansi):
 * 01_SDM                  : Data Master SDM (terpisah dari Admin)
 * 02_Penempatan           : Master Penempatan Aktif (DPP–DPR / MWP–MWR, Wilayah, SK)
 * 02_Penempatan_Riwayat   : Arsip Riwayat SK & Mutasi Penempatan
 * 03_Akun                 : Kredensial Login WA & Email
 * 03_Akun_Riwayat         : Riwayat Edit & Perubahan Akun (WA, Sandi termasking, Email, Nama, Status)
 * 04_Profil               : Database Lengkap 69 Kolom Profil
 * 04_Profil_Riwayat       : Log Audit Perubahan Data Profil
 * 05_Laporan              : Rekap Bebas Duplikat Laporan Kinerja Bulanan
 * 05_Laporan_Riwayat      : Arsip Permanen Seluruh Pengiriman & Revisi Laporan Kinerja
 * 05_Verifikasi_Riwayat   : Riwayat Keputusan Verifikasi Laporan (Diterima/Ditolak & Catatan)
 * 06_Kafalah              : Rekap Kinerja & Kafalah
 * 06_Kafalah_Tanggungan   : Pengaturan Termin, Penambah, Pengurang, Khusus, Tanggungan & Persaudaraan
 * 06_Kafalah_Penyaluran   : Realisasi & Riwayat Penyaluran Kafalah Bulanan
 * 07_Perizinan            : Pengajuan Izin & Cuti
 * 08_Kelompok             : Daftar Kelompok & Penanggung Jawab (PJ)
 * 09_Informasi_Publik     : Terpadu untuk Dokumen, Narahubung, Master Unit, & Identitas/Logo Aplikasi
 * 10_WA_Grup              : Aturan Audit Grup WA & Orang Khusus
 * 10_WA_Chat              : Log Pesan & Analitik Keaktifan Grup WA (Webhook Wapisender)
 * 10_WA_Notif             : Antrean Notifikasi WA Otomatis Latar Belakang
 * 11_Admin                : Data Akun Admin (Ikhwan) & Admin Muslimah (Akhwat) — TERPISAH dari SDM
 * 12_Aktivitas            : Log Audit Lintas Modul
 * 12_Login_Riwayat        : Log Aktivitas Login Portal (tanpa menyimpan sandi polos)
 * 13_Pengaturan           : Pusat Penyimpanan Seluruh Pengaturan Semua Menu
 *
 * Cara Deploy / Pembaruan:
 * 1. Buka Google Spreadsheet SAPADAI -> Extensions -> Apps Script.
 * 2. Tempel seluruh isi Code.gs ini lalu klik Save.
 * 3. Pilih fungsi `setupSheets` lalu klik Run (otomatis menamai ulang & mengurutkan
 *    seluruh 23 sheet terkelompok 01_.. s.d. 13_.. tanpa kehilangan data lama, membuat
 *    03_Akun_Riwayat, serta menghapus sheet usang tidak terpakai).
 * 4. Deploy -> Manage deployments -> Edit -> New version -> Deploy (Execute as: Me,
 *    Who has access: Anyone).
 */

var SAPADAI_SHEET_ORDER = [
  'SDM',
  'Penempatan',
  'Riwayat',
  'Akun',
  'Riwayat_Akun',
  'Update_Profil',
  'Riwayat_Edit',
  'Laporan',
  'Riwayat_Laporan',
  'Riwayat_Verifikasi',
  'Kafalah',
  'TanggunganKafalah',
  'PenyaluranKafalah',
  'Perizinan',
  'KelompokDai',
  'InformasiPublik',
  'WAGrupAturan',
  'WAChatLog',
  'WANotifQueue',
  'Admin',
  'Aktivitas',
  'Riwayat_Impor',
  'Riwayat_Impor_Data',
  'Riwayat_Login',
  'PengaturanSistem'
];

var SAPADAI_SHEET_CONFIG = {
  SDM:                { name: '01_SDM',                  aliases: ['01_SDM', 'SDM'] },
  Penempatan:         { name: '02_Penempatan',           aliases: ['02_Penempatan', 'Penempatan'] },
  Riwayat:            { name: '02_Penempatan_Riwayat',   aliases: ['03_Riwayat_Penempatan', '02_Riwayat_Penempatan', 'Riwayat', 'Riwayat_Penempatan', 'Penempatan_Riwayat'] },
  Akun:               { name: '03_Akun',                 aliases: ['04_Akun_Dai', '04_Akun', 'Akun', 'Akun_Dai'] },
  Riwayat_Akun:       { name: '03_Akun_Riwayat',         aliases: ['04_Riwayat_Akun_Dai', '04_Riwayat_Akun_Daia', '04_Akun_Riwayat', '03_Riwayat_Akun', 'Riwayat_Akun', 'Akun_Riwayat'] },
  Update_Profil:      { name: '04_Profil',               aliases: ['05_Profil_Dai', '05_Profil', 'Update_Profil', 'Profil_Dai', 'Profil'] },
  Riwayat_Edit:       { name: '04_Profil_Riwayat',       aliases: ['06_Riwayat_Edit_Profil', '05_Profil_Riwayat', '04_Riwayat_Profil', '04_Riwayat_Edit_Profil', 'Riwayat_Edit', 'Riwayat_Edit_Profil'] },
  Laporan:            { name: '05_Laporan',              aliases: ['07_Laporan_Kinerja', '07_Laporan', 'Laporan', 'Laporan_Kinerja'] },
  Riwayat_Laporan:    { name: '05_Laporan_Riwayat',      aliases: ['08_Riwayat_Laporan', '05_Riwayat_Laporan', 'Riwayat_Laporan'] },
  Riwayat_Verifikasi: { name: '05_Verifikasi_Riwayat',   aliases: ['09_Riwayat_Verifikasi', '05_Riwayat_Verifikasi', 'Riwayat_Verifikasi'] },
  Kafalah:            { name: '06_Kafalah',              aliases: ['10_Kafalah', 'Kafalah'] },
  TanggunganKafalah:  { name: '06_Kafalah_Tanggungan',   aliases: ['16_Tanggungan_Kafalah', '06_Tanggungan_Kafalah', 'TanggunganKafalah', 'Tanggungan_Kafalah'] },
  PenyaluranKafalah:  { name: '06_Kafalah_Penyaluran',   aliases: ['22_Penyaluran_Kafalah', '06_Penyaluran_Kafalah', 'PenyaluranKafalah', 'Penyaluran_Kafalah'] },
  Perizinan:          { name: '07_Perizinan',            aliases: ['11_Perizinan', 'Perizinan'] },
  KelompokDai:        { name: '08_Kelompok',             aliases: ['18_Kelompok_Dai', '08_Kelompok_Dai', 'KelompokDai', 'Kelompok_Dai', 'Kelompok'] },
  InformasiPublik:    { name: '09_Informasi_Publik',     aliases: ['12_Informasi_Publik', 'InformasiPublik', 'Informasi_Publik'] },
  WAGrupAturan:       { name: '10_WA_Grup',              aliases: ['19_WA_Grup_Aturan', '10_WA_Grup_Aturan', 'WAGrupAturan', 'WA_Grup_Aturan', 'WA_Grup'] },
  WAChatLog:          { name: '10_WA_Chat',              aliases: ['20_WA_Chat_Log', '10_WA_Chat_Log', 'WAChatLog', 'WA_Chat_Log', 'WA_Chat'] },
  WANotifQueue:       { name: '10_WA_Notif',             aliases: ['21_WA_Notif_Queue', '10_WA_Notif_Queue', 'WANotifQueue', 'WA_Notif_Queue', 'WA_Notif'] },
  Admin:              { name: '11_Admin',                aliases: ['13_Admin', 'Admin', 'Admin_Muslimah'] },
  Aktivitas:          { name: '12_Aktivitas',            aliases: ['14_Riwayat_Aktivitas', '12_Riwayat_Aktivitas', 'Aktivitas', 'Riwayat_Aktivitas'] },
  Riwayat_Impor:      { name: '12_Riwayat_Impor',        aliases: ['12_Riwayat_Impor', 'Riwayat_Impor'] },
  Riwayat_Impor_Data: { name: '12_Riwayat_Impor_Data',   aliases: ['12_Riwayat_Impor_Data', 'Riwayat_Impor_Data'] },
  Riwayat_Login:      { name: '12_Login_Riwayat',        aliases: ['15_Riwayat_Login', '12_Riwayat_Login', 'Riwayat_Login', 'Login_Riwayat'] },
  PengaturanSistem:   { name: '13_Pengaturan',           aliases: ['17_Pengaturan_Sistem', '13_Pengaturan_Sistem', 'PengaturanSistem', 'Pengaturan_Sistem'] },
  AppDeviceStatus:    { name: '14_App_Perangkat',        aliases: ['AppDeviceStatus', 'App_Device_Status', '14_App_Perangkat', '22_App_Perangkat'] },
  PushNotifikasi:     { name: '15_Push_Notifikasi',      aliases: ['PushNotifikasi', 'Push_Notifikasi', '15_Push_Notifikasi', '23_Push_Notifikasi'] },
  ArsipHistoris:      { name: '16_Arsip_Historis',       aliases: ['16_Arsip_Historis', '24_Arsip_Historis', 'ArsipHistoris', 'Arsip_Historis'] }
};

var SAPADAI_SHEETS = {
  SDM: [
    'id', 'namaLengkap', 'role', 'roles', 'gender', 'whatsapp', 'email',
    'akunTerverifikasi', 'passwordUpdatedAt', 'kategoriWilayah', 'linkSKDrive',
    'profilJson', 'tanggunganJson'
  ],
  Akun: [
    'ID', 'WA', 'Email', 'Password', 'Jenis_Kelamin', 'Nama', 'Status', 'Role', 'Last_Update'
  ],
  Riwayat_Akun: [
    'timestamp', 'dai_id', 'nama_dai', 'actor_id', 'actor_name', 'actor_role',
    'sumber', 'perubahan_data', 'data_awal', 'data_perubahan'
  ],
  Penempatan: [
    'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah',
    'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi', 'LastUpdate'
  ],
  Riwayat: [
    'ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit',
    'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
    'SK_Penempatan', 'TanggalMutasi'
  ],
  Update_Profil: [
    'timestamp', 'dai_id', 'nama_lengkap_beserta_gelar', 'nama_lengkap_tanpa_gelar',
    'nama_sesuai_ktp', 'gelar_depan', 'gelar_belakang', 'nik', 'email',
    'foto_ktp_url', 'foto_wajah_url', 'alumni', 'tahun_diutus', 'tanggal_tiba_tugas', 'pendidikan_terakhir',
    'tempat_lahir', 'tanggal_lahir', 'domisili_prov_id', 'domisili_prov',
    'domisili_kabkota_id', 'domisili_kabkota', 'domisili_kec_id', 'domisili_kec',
    'domisili_desakel_id', 'domisili_desakel', 'asal_prov_id', 'asal_prov',
    'asal_kabkota_id', 'asal_kabkota', 'asal_kec_id', 'asal_kec',
    'asal_desakel_id', 'asal_desakel', 'jenis_bpjs', 'nama_ayah_kandung',
    'nama_ibu_kandung', 'status_pernikahan',
    'istri_1_nama', 'istri_1_wa', 'istri_1_nik', 'istri_1_tgl_lahir', 'istri_1_anak',
    'istri_2_nama', 'istri_2_wa', 'istri_2_nik', 'istri_2_tgl_lahir', 'istri_2_anak',
    'istri_3_nama', 'istri_3_wa', 'istri_3_nik', 'istri_3_tgl_lahir', 'istri_3_anak',
    'istri_4_nama', 'istri_4_wa', 'istri_4_nik', 'istri_4_tgl_lahir', 'istri_4_anak',
    'jumlah_istri', 'jumlah_anak', 'marhalah', 'nama_murabbi', 'wa_murabbi',
    'nama_pimpinan', 'jabatan_pimpinan', 'wa_pimpinan', 'rekening_berkah_mobile',
    'nama_bank', 'nama_bank_lainnya', 'nomor_rekening', 'nama_pemilik'
  ],
  Riwayat_Edit: [
    'timestamp', 'dai_id', 'user', 'perubahan_data', 'data_awal', 'data_perubahan'
  ],
  Riwayat_Login: [
    'timestamp', 'tipe_login', 'user_input', 'status_login', 'alasan'
  ],
  Aktivitas: [
    'id', 'timestamp', 'actorId', 'actorName', 'actorRole',
    'module', 'action', 'targetId', 'summary', 'beforeJson', 'afterJson',
    'status', 'waInfo', 'emailInfo'
  ],
  Riwayat_Impor: [
    'batchId', 'timestamp', 'actorId', 'actorName', 'actorRole',
    'module', 'operationType', 'actionLabel', 'fileName', 'summary',
    'totalCount', 'addedCount', 'updatedCount', 'deletedCount',
    'status', 'restoredAt', 'restoredBy', 'restoreSummary',
    'rollbackPayloadJson'
  ],
  Riwayat_Impor_Data: [
    'batchId', 'chunkIndex', 'chunkData'
  ],
  LaporanKinerja: [
    'id', 'userId', 'namaPengirim', 'gender', 'wilayahPenempatan', 'periodeBulan',
    'tanggalKirim', 'status', 'nilaiKinerja', 'catatanVerifikator', 'verifikatorNama',
    'jumlahHalaqah', 'jumlahBinaanAktif', 'jumlahKajianUmum', 'jumlahKhutbahAtauTaklim',
    'programSosial', 'ringkasanCapaian', 'kendalaLapangan', 'usulanProgram',
    'lampiranDriveUrl', 'customAnswersJson'
  ],
  Kafalah: [
    'id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan',
    'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah',
    'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran',
    'tanggalTransfer', 'catatan'
  ],
  Perizinan: [
    'id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan',
    'tanggalMulai', 'tanggalSelesai', 'durasiHari', 'alasan', 'lampiranUrl', 'tanggalPengajuan',
    'status', 'catatanKeputusan', 'diputuskanOleh', 'tanggalKeputusan'
  ],
  InformasiPublik: [
    'id', 'tipe', 'judulAtauNama', 'kategoriAtauJabatan', 'deskripsiAtauDivisi',
    'nomorAtauWa', 'visibilityAtauJam', 'fileUrlAtauCakupan', 'formatFile',
    'ukuranFile', 'updatedAt', 'publikAtauPengunggah'
  ],
  Laporan: [
    'timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah',
    'upload_persetujuan', 'a1_jml', 'a1_rincian', 'a2_jml', 'a2_rincian',
    'a3_jml', 'a3_rincian', 'a4_jml', 'a4_rincian', 'a5_jml', 'a5_rincian',
    'waktu_berkantor_jam', 'sharing_dai_jml', 'sharing_dai_rincian',
    'c1_halaqah', 'c1_peserta', 'c1_aktif',
    'c2_dirosa_halaqah', 'c2_dirosa_peserta', 'c2_dirosa_aktif',
    'c2_tahsin_halaqah', 'c2_tahsin_peserta', 'c2_tahsin_aktif',
    'c2_total_halaqah', 'c2_total_peserta', 'c2_total_aktif',
    'khotbah_jumat', 'taklim_tablig',
    'silaturahmi_internal_jml', 'silaturahmi_internal_rincian',
    'silaturahmi_eksternal_jml', 'silaturahmi_eksternal_rincian',
    'kegiatan_lainnya', 'marhalah', 'nama_murabbi', 'wa_murabbi',
    'ketidakhadiran_tarbiyah', 'nama_pimpinan', 'jabatan_pimpinan',
    'wa_pimpinan', 'c1_rincian', 'c2_rincian',
    'evaluasi_pribadi',
    'tantangan_kategori', 'tantangan_judul', 'tantangan_uraian',
    'kisah_kategori', 'kisah_judul', 'kisah_uraian'
  ],
  Riwayat_Laporan: [
    'timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah',
    'upload_persetujuan', 'a1_jml', 'a1_rincian', 'a2_jml', 'a2_rincian',
    'a3_jml', 'a3_rincian', 'a4_jml', 'a4_rincian', 'a5_jml', 'a5_rincian',
    'waktu_berkantor_jam', 'sharing_dai_jml', 'sharing_dai_rincian',
    'c1_halaqah', 'c1_peserta', 'c1_aktif',
    'c2_dirosa_halaqah', 'c2_dirosa_peserta', 'c2_dirosa_aktif',
    'c2_tahsin_halaqah', 'c2_tahsin_peserta', 'c2_tahsin_aktif',
    'c2_total_halaqah', 'c2_total_peserta', 'c2_total_aktif',
    'khotbah_jumat', 'taklim_tablig',
    'silaturahmi_internal_jml', 'silaturahmi_internal_rincian',
    'silaturahmi_eksternal_jml', 'silaturahmi_eksternal_rincian',
    'kegiatan_lainnya', 'marhalah', 'nama_murabbi', 'wa_murabbi',
    'ketidakhadiran_tarbiyah', 'nama_pimpinan', 'jabatan_pimpinan',
    'wa_pimpinan', 'c1_rincian', 'c2_rincian',
    'evaluasi_pribadi',
    'tantangan_kategori', 'tantangan_judul', 'tantangan_uraian',
    'kisah_kategori', 'kisah_judul', 'kisah_uraian'
  ],
  Riwayat_Verifikasi: [
    'timestamp', 'id_verifikator', 'nama_verifikator', 'bulan_laporan',
    'id_dai', 'id_laporan', 'status', 'catatan'
  ],
  Admin: [
    'id', 'nama', 'wa', 'kode_akses', 'gender', 'role', 'email',
    'status', 'kode_verifikator', 'allowed_menus', 'gender_scope', 'read_only',
    'created_at', 'updated_at'
  ],
  TanggunganKafalah: [
    'id', 'daiId', 'namaDai', 'gender', 'kategori',
    'bulanMulai', 'bulanSelesai', 'nominal', 'isFullTanggungan', 'terminTanggal',
    'pihakPenanggung', 'persaudaraanTingkat', 'persaudaraanKodeWilayah',
    'persaudaraanNamaWilayah', 'persaudaraanProvinsi', 'persaudaraanKabupaten',
    'keterangan', 'status', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'
  ],
  PengaturanSistem: [
    'kode', 'menu', 'nama_pengaturan', 'ringkasan_nilai', 'nilai_json', 'diperbarui_pada', 'diperbarui_oleh'
  ],
  KelompokDai: [
    'id', 'namaKelompok', 'pjAdminId', 'pjNama', 'pjWa', 'pjEmail',
    'memberIdsJson', 'jumlahAnggota', 'catatan', 'createdAt', 'updatedAt', 'updatedBy'
  ],
  WAGrupAturan: [
    'id', 'tipe', 'groupJid', 'nama', 'wa', 'kategori', 'configJson', 'catatan', 'updatedAt', 'updatedBy'
  ],
  WAChatLog: [
    'id', 'timestamp', 'timestampMs', 'direction', 'chatType', 'chatJid', 'chatName',
    'senderPhone', 'senderName', 'messageType', 'messageText', 'charCount', 'messageId', 'deviceKey', 'status'
  ],
  WANotifQueue: [
    'id', 'createdAt', 'scheduledAt', 'scheduledAtMs', 'sentAt', 'status', 'eventKey',
    'targetType', 'targetJidOrPhone', 'targetName', 'actorId', 'actorName',
    'daiId', 'daiName', 'message', 'attempts', 'lastError'
  ],
  PenyaluranKafalah: [
    'id', 'daiId', 'namaDai', 'gender', 'rekeningBerkah', 'bulan',
    'tanggalPenyaluran', 'nominal', 'keterangan', 'sumber',
    'createdAt', 'createdBy', 'updatedAt', 'updatedBy'
  ],
  AppDeviceStatus: [
    'userId', 'namaLengkap', 'role', 'gender', 'installedApp', 'installedAt',
    'loggedInViaMobileApp', 'lastMobileAppLoginAt', 'lastBrowserLoginAt',
    'lastAccessMode', 'lastPlatform', 'notificationPermission', 'notificationEnabledAt',
    'totalLogins', 'mobileAppLogins', 'userAgentShort', 'appBuildId', 'updatedAt'
  ],
  PushNotifikasi: [
    'id', 'title', 'body', 'priority', 'targetMenu', 'targetType', 'targetSummary',
    'targetUserIdsJson', 'recipientCount', 'readByJson', 'readCount',
    'senderId', 'senderName', 'senderRole', 'createdAt', 'createdAtMs', 'status',
    'channelsJson', 'deliverySummary'
  ]
};

// ID Folder Google Drive TIDAK pernah hardcoded di repositori publik.
// Atur lewat menu Super Admin -> Pengaturan -> Folder Penyimpanan Drive atau Script Properties GAS.
var DEFAULT_PERSETUJUAN_FOLDER_ID = '';
var DEFAULT_PERIZINAN_FOLDER_ID = '';

var OFFICIAL_UNITS_SEED = [
  ['193', 'DPP'],
  ['102', 'DPW'],
  ['103', 'DPD'],
  ['104', 'DPC'],
  ['105', 'DPR'],
  ['193', 'MWP'],
  ['102', 'MWW'],
  ['103', 'MWD'],
  ['104', 'MWC'],
  ['105', 'MWR'],
  ['106', 'Pendidikan/Ponpes WI'],
  ['106', 'Internal lainnya'],
  ['191', 'STIBA'],
  ['192', 'Sekolah Dai'],
  ['192', 'Sekolah Daiyah'],
  ['194', 'DPP lainnya'],
  ['195', 'Lajnah Dai'],
  ['196', 'WIZ'],
  ['197', 'Sekolah Pusat'],
  ['198', 'Lainnya'],
  ['199', 'Eksternal']
];

var _reqCachedSpreadsheet_ = null;
var _waEnqueuedInThisRequest_ = 0;

function getSpreadsheet_() {
  if (_reqCachedSpreadsheet_) return _reqCachedSpreadsheet_;
  var props = PropertiesService.getScriptProperties();
  var id = props.getProperty('SPREADSHEET_ID');
  _reqCachedSpreadsheet_ = id ? SpreadsheetApp.openById(id) : SpreadsheetApp.getActiveSpreadsheet();
  return _reqCachedSpreadsheet_;
}

function getProp_(key, fallback) {
  var v = PropertiesService.getScriptProperties().getProperty(key);
  return v !== null && v !== '' ? v : (fallback || '');
}

function nowWita_() {
  return Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss') + ' WITA';
}

function todayWita_() {
  return Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
}

function formatDateIso_(val) {
  if (!val) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd');
  }
  return String(val).trim();
}

var DEFAULT_DRAF_FOLDER_ID = '';
var DEFAULT_PHOTO_FOLDER_ID = '';
var DEFAULT_ARCHIVE_FOLDER_ID = '';

function extractDriveFolderIdFromAny_(raw) {
  var s = String(raw || '').trim();
  if (!s) return '';
  var m1 = s.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (m1 && m1[1]) return m1[1];
  var m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2 && m2[1]) return m2[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(s)) return s;
  return '';
}

function getDefaultDriveFolders_() {
  var drafId = getProp_('DRIVE_DRAF_FOLDER_ID', getProp_('DRIVE_ARCHIVE_ID', ''));
  var photoId = getProp_('DRIVE_PHOTO_FOLDER_ID', getProp_('DRIVE_FOLDER_ID', ''));
  var persetujuanId = getProp_('DRIVE_PERSETUJUAN_FOLDER_ID', getProp_('PERSETUJUAN_FOLDER_ID', ''));
  var perizinanId = getProp_('DRIVE_PERIZINAN_FOLDER_ID', getProp_('PERIZINAN_FOLDER_ID', ''));
  var dokumenId = getProp_('DRIVE_DOKUMEN_FOLDER_ID', drafId);
  var toUrl = function(fid) {
    return fid ? ('https://drive.google.com/drive/folders/' + fid + '?usp=drive_link') : '';
  };
  return [
    {
      key: 'draf',
      label: 'Draf (Semua File Asli)',
      folderId: drafId,
      folderUrl: toUrl(drafId),
      role: 'draf',
      namingFormat: 'YYYYMMDD_HHmmss_<nama_file_asli>',
      description: 'Menyimpan seluruh file asli (mentah tanpa kompresi) dari setiap unggahan di aplikasi.',
      isSystem: true,
      active: true
    },
    {
      key: 'ktp_wajah',
      label: 'Foto KTP dan Wajah',
      folderId: photoId,
      folderUrl: toUrl(photoId),
      role: 'formatted',
      namingFormat: 'KTP / PASFOTO - <ID_DAI> - <NAMA_DAI>.<ext>',
      description: 'Salinan foto KTP dan Pas Foto Wajah Dai/Daiyah dengan nama file terformat rapi.',
      isSystem: true,
      active: true
    },
    {
      key: 'persetujuan_pimpinan',
      label: 'Foto Screenshot Laporan (Persetujuan Pimpinan)',
      folderId: persetujuanId,
      folderUrl: toUrl(persetujuanId),
      role: 'formatted',
      namingFormat: 'PERSETUJUAN - <BULAN> - <ID_DAI> - <NAMA_DAI> - <NO>.<ext>',
      description: 'Salinan screenshot persetujuan pimpinan pada Laporan Kinerja dengan nama file terformat rapi.',
      isSystem: true,
      active: true
    },
    {
      key: 'perizinan_pimpinan',
      label: 'Bukti Persetujuan Perizinan & Cuti',
      folderId: perizinanId,
      folderUrl: toUrl(perizinanId),
      role: 'formatted',
      namingFormat: 'IZIN - <TGL_MULAI> - <ID_DAI> - <NAMA_DAI> - <NO>.<ext>',
      description: 'Salinan foto bukti persetujuan pimpinan pada pengajuan Perizinan & Cuti Dai/Daiyah.',
      isSystem: true,
      active: true
    },
    {
      key: 'dokumen_resmi',
      label: 'Dokumen & Panduan Resmi (PDF/JPG/PNG)',
      folderId: dokumenId,
      folderUrl: toUrl(dokumenId),
      role: 'formatted',
      namingFormat: 'DOKUMEN - <KATEGORI> - <JUDUL>.<ext>',
      description: 'Menyimpan berkas PDF, JPG, atau PNG yang diunggah melalui menu Dokumen oleh Super Admin, Admin, dan Admin Muslimah.',
      isSystem: true,
      active: true
    }
  ];
}

function getDriveFoldersConfig_() {
  var defaults = getDefaultDriveFolders_();
  var parsed = readSettingJsonFromSheet_('DRIVE_FOLDERS');
  if (!Array.isArray(parsed) || parsed.length === 0) {
    var props = PropertiesService.getScriptProperties();
    var raw = props.getProperty('DRIVE_FOLDERS_JSON');
    if (raw) {
      try {
        parsed = JSON.parse(raw);
      } catch (eRaw) {
        parsed = null;
      }
    }
  }
  if (!Array.isArray(parsed) || parsed.length === 0) return defaults;
  try {
    var byKey = {};
    parsed.forEach(function(item) {
      if (!item || !item.key) return;
      var fid = extractDriveFolderIdFromAny_(item.folderUrl || item.folderId || '');
      byKey[String(item.key).trim()] = {
        key: String(item.key).trim(),
        label: String(item.label || item.key).trim(),
        folderId: fid,
        folderUrl: fid ? ('https://drive.google.com/drive/folders/' + fid + '?usp=drive_link') : String(item.folderUrl || '').trim(),
        role: item.role === 'draf' ? 'draf' : 'formatted',
        namingFormat: String(item.namingFormat || '').trim(),
        description: String(item.description || '').trim(),
        isSystem: Boolean(item.isSystem),
        active: item.active !== false
      };
    });
    // Pastikan 3 folder sistem inti selalu ada
    var result = [];
    defaults.forEach(function(defItem) {
      if (byKey[defItem.key]) {
        var existing = byKey[defItem.key];
        result.push({
          key: defItem.key,
          label: existing.label || defItem.label,
          folderId: existing.folderId || defItem.folderId,
          folderUrl: existing.folderId
            ? ('https://drive.google.com/drive/folders/' + existing.folderId + '?usp=drive_link')
            : defItem.folderUrl,
          role: defItem.role,
          namingFormat: existing.namingFormat || defItem.namingFormat,
          description: existing.description || defItem.description,
          isSystem: true,
          active: existing.active !== false
        });
        delete byKey[defItem.key];
      } else {
        result.push(defItem);
      }
    });
    Object.keys(byKey).forEach(function(k) {
      result.push(byKey[k]);
    });
    return result;
  } catch (e) {
    return defaults;
  }
}

function saveDriveFoldersConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var list = Array.isArray(payload && payload.folders) ? payload.folders : [];
    if (list.length === 0) {
      return { ok: false, error: 'Daftar folder tidak boleh kosong.' };
    }
    var cleaned = [];
    var seen = {};
    list.forEach(function(item) {
      if (!item) return;
      var rawKey = String(item.key || item.label || '').trim().toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_|_$/g, '');
      if (!rawKey || seen[rawKey]) return;
      seen[rawKey] = true;
      var fid = extractDriveFolderIdFromAny_(item.folderUrl || item.folderId || '');
      cleaned.push({
        key: rawKey,
        label: String(item.label || rawKey).trim(),
        folderId: fid,
        folderUrl: fid ? ('https://drive.google.com/drive/folders/' + fid + '?usp=drive_link') : String(item.folderUrl || '').trim(),
        role: rawKey === 'draf' || item.role === 'draf' ? 'draf' : 'formatted',
        namingFormat: String(item.namingFormat || '').trim(),
        description: String(item.description || '').trim(),
        isSystem: rawKey === 'draf' || rawKey === 'ktp_wajah' || rawKey === 'persetujuan_pimpinan' || rawKey === 'perizinan_pimpinan',
        active: item.active !== false
      });
    });

    var props = PropertiesService.getScriptProperties();
    try { props.setProperty('DRIVE_FOLDERS_JSON', JSON.stringify(cleaned)); } catch (ePropDrv) {}

    // Sinkronkan juga ScriptProperties lama agar semua fungsi lama tetap konsisten
    cleaned.forEach(function(f) {
      if (f.key === 'draf' && f.folderId) props.setProperty('DRIVE_ARCHIVE_ID', f.folderId);
      if (f.key === 'ktp_wajah' && f.folderId) props.setProperty('DRIVE_FOLDER_ID', f.folderId);
      if (f.key === 'persetujuan_pimpinan' && f.folderId) props.setProperty('PERSETUJUAN_FOLDER_ID', f.folderId);
      if (f.key === 'perizinan_pimpinan' && f.folderId) props.setProperty('PERIZINAN_FOLDER_ID', f.folderId);
    });

    // Simpan ke Sheet 17_Pengaturan_Sistem agar terlihat & terverifikasi langsung di Spreadsheet
    upsertSettingRowsToSheet_([{
      kode: 'DRIVE_FOLDERS',
      menu: 'Pengaturan',
      nama_pengaturan: 'Folder Penyimpanan Google Drive',
      ringkasan_nilai: cleaned.map(function(f) { return f.label + ' (' + (f.folderId || '-') + ')'; }).join(' | '),
      nilai_json: JSON.stringify(cleaned),
      diperbarui_pada: nowWita_(),
      diperbarui_oleh: String((payload && payload.actorName) || 'Super Admin')
    }]);

    logActivity_({
      actorId: String((payload && payload.actorId) || 'SUPER_ADMIN'),
      actorName: String((payload && payload.actorName) || 'Super Admin'),
      actorRole: 'super_admin',
      module: 'Pengaturan Drive',
      action: 'EDIT',
      targetId: 'DRIVE_FOLDERS',
      summary: 'Memperbarui konfigurasi ' + cleaned.length + ' folder penyimpanan Google Drive',
      status: 'BERHASIL'
    });

    return { ok: true, folders: getDriveFoldersConfig_(), timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan konfigurasi folder Drive: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function getDriveFolderIdByKey_(key, fallbackId) {
  var list = getDriveFoldersConfig_();
  for (var i = 0; i < list.length; i++) {
    if (list[i].key === key && list[i].active !== false && list[i].folderId) {
      return list[i].folderId;
    }
  }
  return fallbackId || '';
}

function getDrafFolderId_() {
  return getDriveFolderIdByKey_('draf', getProp_('DRIVE_ARCHIVE_ID', DEFAULT_DRAF_FOLDER_ID) || DEFAULT_DRAF_FOLDER_ID);
}

function getPhotoTargetFolderId_() {
  return getDriveFolderIdByKey_('ktp_wajah', getProp_('DRIVE_FOLDER_ID', DEFAULT_PHOTO_FOLDER_ID) || DEFAULT_PHOTO_FOLDER_ID);
}

function inferImageExt_(contentType, originalName) {
  var nameLower = String(originalName || '').toLowerCase();
  if (nameLower.endsWith('.png')) return '.png';
  if (nameLower.endsWith('.webp')) return '.webp';
  if (nameLower.endsWith('.gif')) return '.gif';
  if (nameLower.endsWith('.jpeg')) return '.jpeg';
  if (nameLower.endsWith('.jpg')) return '.jpg';
  if (nameLower.endsWith('.pdf')) return '.pdf';
  var ct = String(contentType || '').toLowerCase();
  if (ct.indexOf('png') !== -1) return '.png';
  if (ct.indexOf('webp') !== -1) return '.webp';
  if (ct.indexOf('gif') !== -1) return '.gif';
  if (ct.indexOf('pdf') !== -1) return '.pdf';
  return '.jpg';
}

var SUPER_ADMIN_PRIMARY_ID = 'SDI140420260100';
var SUPER_ADMIN_ALL_ROLES = ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'];

function normalizeWhatsApp_(raw) {
  var digits = String(raw === undefined || raw === null ? '' : raw).replace(/\D/g, '');
  if (!digits) return '';
  if (digits.indexOf('620') === 0) return '62' + digits.slice(3);
  if (digits.indexOf('62') === 0) return digits;
  if (digits.indexOf('0') === 0) return '62' + digits.slice(1);
  if (digits.indexOf('8') === 0) return '62' + digits;
  return digits;
}

function asSheetTextPhone_(raw) {
  var norm = normalizeWhatsApp_(raw);
  return norm ? "'" + norm : '';
}

function asSheetTextDigits_(raw) {
  var clean = String(raw === undefined || raw === null ? '' : raw).trim().replace(/^'/, '');
  return clean ? "'" + clean : '';
}

function cleanSheetText_(raw) {
  if (raw === undefined || raw === null) return '';
  var s = String(raw).trim();
  if (s.charAt(0) === "'") s = s.slice(1);
  return s;
}

function ensureAkunTextColumns_(sheet, hm) {
  if (!sheet || !hm || !hm.map) return;
  var maxRows = Math.max(2, sheet.getMaxRows());
  var textCols = ['ID', 'WA', 'Password'];
  for (var i = 0; i < textCols.length; i++) {
    var colIdx = hm.map[textCols[i]];
    if (colIdx !== undefined) {
      sheet.getRange(2, colIdx + 1, maxRows - 1, 1).setNumberFormat('@');
    }
  }
}

function jsonOut_(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function inferGenderFromId_(idVal, rawGender) {
  var g = String(rawGender || '').trim().toUpperCase();
  if (g === 'P' || g.indexOf('PEREMPUAN') === 0 || g.indexOf('DAIYAH') !== -1) return 'P';
  if (g === 'L' || g.indexOf('LAKI') === 0) return 'L';
  var idUpper = String(idVal || '').trim().toUpperCase();
  if (
    idUpper.indexOf('SDA') === 0 ||
    idUpper.indexOf('SDY') === 0 ||
    idUpper.indexOf('DYH') === 0 ||
    idUpper.indexOf('DYT') === 0
  ) {
    return 'P';
  }
  return 'L';
}

function resolveSheetName_(logicalKey) {
  var cfg = SAPADAI_SHEET_CONFIG[logicalKey];
  return cfg ? cfg.name : String(logicalKey || '');
}

function resolveSheet_(ss, logicalKey) {
  var cfg = SAPADAI_SHEET_CONFIG[logicalKey];
  if (cfg) {
    var primary = ss.getSheetByName(cfg.name);
    if (primary) return primary;
    for (var i = 0; i < cfg.aliases.length; i++) {
      var legacy = ss.getSheetByName(cfg.aliases[i]);
      if (legacy) return legacy;
    }
    return null;
  }
  return ss.getSheetByName(logicalKey);
}

function ensureSheetWithHeaders_(ss, sheetName, expectedHeaders) {
  var targetName = resolveSheetName_(sheetName);
  var sheet = resolveSheet_(ss, sheetName);
  if (!sheet) {
    sheet = ss.insertSheet(targetName);
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var lastCol = sheet.getLastColumn();
  if (lastCol === 0) {
    sheet.getRange(1, 1, 1, expectedHeaders.length).setValues([expectedHeaders]);
    sheet.setFrozenRows(1);
    return sheet;
  }
  var currentHeaders = sheet.getRange(1, 1, 1, lastCol).getValues()[0].map(function(h) {
    return String(h || '').trim();
  });
  var missing = [];
  for (var i = 0; i < expectedHeaders.length; i++) {
    if (currentHeaders.indexOf(expectedHeaders[i]) === -1) {
      missing.push(expectedHeaders[i]);
    }
  }
  if (missing.length > 0) {
    sheet.getRange(1, lastCol + 1, 1, missing.length).setValues([missing]);
  }
  return sheet;
}

function ensureAdminTextColumns_(sheet, hm) {
  if (!sheet || !hm || !hm.map) return;
  var maxRows = Math.max(sheet.getMaxRows(), 200);
  ['id', 'wa', 'kode_akses', 'kode_verifikator'].forEach(function(colKey) {
    if (hm.map[colKey] !== undefined) {
      sheet.getRange(2, hm.map[colKey] + 1, maxRows - 1, 1).setNumberFormat('@');
    }
  });
}

var SAPADAI_SHEET_PRIMARY_KEY = {
  SDM: 'id',
  Penempatan: 'ID_Dai',
  Riwayat: 'ID_Riwayat',
  Akun: 'ID',
  Update_Profil: 'dai_id',
  Laporan: 'kode_laporan',
  Riwayat_Laporan: 'id_laporan',
  Kafalah: 'id',
  TanggunganKafalah: 'id',
  PenyaluranKafalah: 'id',
  Perizinan: 'id',
  KelompokDai: 'id',
  InformasiPublik: 'id',
  WAGrupAturan: 'id',
  WAChatLog: 'id',
  WANotifQueue: 'id',
  Admin: 'id',
  Aktivitas: 'id',
  PengaturanSistem: 'kode'
};

/**
 * Menggabungkan seluruh baris dari sheet duplikat/lama ke sheet kanonik tujuan
 * secara aman berdasarkan NAMA HEADER KOLOM (bukan indeks posisi),
 * menghindari duplikasi baris, lalu menghapus sheet lama tersebut.
 */
function mergeAliasSheetIntoTarget_(ss, targetSheet, aliasSheet, logicalKey) {
  if (!ss || !targetSheet || !aliasSheet) return { mergedRows: 0, deleted: false };
  if (targetSheet.getSheetId() === aliasSheet.getSheetId()) return { mergedRows: 0, deleted: false };

  var aliasLastRow = aliasSheet.getLastRow();
  var aliasLastCol = aliasSheet.getLastColumn();
  var mergedCount = 0;

  if (aliasLastRow >= 2 && aliasLastCol >= 1) {
    var hmAlias = getHeaderMap_(aliasSheet);
    var hmTarget = getHeaderMap_(targetSheet);

    // Pastikan kolom baru dari sheet alias (jika ada & valid) ditambahkan ke header target agar tidak ada data hilang
    var missingOnTarget = [];
    for (var h = 0; h < hmAlias.headers.length; h++) {
      var ah = String(hmAlias.headers[h] || '').trim();
      if (!ah) continue;
      if (colIdx_(hmTarget, ah) === -1) {
        missingOnTarget.push(ah);
      }
    }
    if (missingOnTarget.length > 0) {
      var curLastCol = Math.max(1, targetSheet.getLastColumn());
      targetSheet.getRange(1, curLastCol + 1, 1, missingOnTarget.length).setValues([missingOnTarget]);
      hmTarget = getHeaderMap_(targetSheet);
    }

    var primaryKeyCol = SAPADAI_SHEET_PRIMARY_KEY[logicalKey] || '';
    var targetPkIdx = primaryKeyCol ? colIdx_(hmTarget, primaryKeyCol) : -1;
    var aliasPkIdx = primaryKeyCol ? colIdx_(hmAlias, primaryKeyCol) : -1;

    var existingKeys = {};
    var existingRowSigs = {};
    var targetLastRow = targetSheet.getLastRow();
    if (targetLastRow >= 2) {
      var targetVals = targetSheet.getRange(2, 1, targetLastRow - 1, hmTarget.headers.length).getDisplayValues();
      for (var t = 0; t < targetVals.length; t++) {
        if (targetPkIdx >= 0) {
          var tpk = cleanSheetText_(targetVals[t][targetPkIdx]).toUpperCase();
          if (tpk) existingKeys[tpk] = true;
        }
        var tSig = targetVals[t].map(function(v) { return cleanSheetText_(v); }).join('||');
        if (tSig.replace(/\|/g, '').trim()) existingRowSigs[tSig] = true;
      }
    }

    var aliasLowerKey = String(logicalKey || '').toLowerCase();
    var useDisplay =
      aliasLowerKey === 'akun' ||
      aliasLowerKey === 'riwayat_akun' ||
      aliasLowerKey === 'admin' ||
      aliasLowerKey === 'kelompokdai' ||
      aliasLowerKey === 'penyalurankafalah' ||
      aliasLowerKey === 'tanggungankafalah';
    var aliasRange = aliasSheet.getRange(2, 1, aliasLastRow - 1, hmAlias.headers.length);
    var aliasRows = useDisplay ? aliasRange.getDisplayValues() : aliasRange.getValues();
    var aliasDisplayRows = useDisplay ? aliasRows : aliasRange.getDisplayValues();

    var textGuardCols = {
      id: true, wa: true, whatsapp: true, password: true, kode_akses: true,
      kode_verifikator: true, id_dai: true, dai_id: true, daiid: true,
      rekeningberkah: true, rekening_berkah_mobile: true, nomor_rekening: true,
      nik: true, wa_murabbi: true, wa_pimpinan: true, kode: true, groupjid: true,
      chatjid: true, senderphone: true, messageid: true
    };

    var rowsToAppend = [];
    for (var r = 0; r < aliasRows.length; r++) {
      var hasContent = false;
      for (var c = 0; c < aliasDisplayRows[r].length; c++) {
        if (cleanSheetText_(aliasDisplayRows[r][c]) !== '') {
          hasContent = true;
          break;
        }
      }
      if (!hasContent) continue;

      var pkVal = '';
      if (aliasPkIdx >= 0) {
        pkVal = cleanSheetText_(aliasDisplayRows[r][aliasPkIdx]).toUpperCase();
        if (pkVal && existingKeys[pkVal]) continue;
      }

      var mappedRow = [];
      var mappedDisplayParts = [];
      for (var tc = 0; tc < hmTarget.headers.length; tc++) {
        var tHeader = String(hmTarget.headers[tc] || '').trim();
        var srcIdx = tHeader ? colIdx_(hmAlias, tHeader) : -1;
        if (srcIdx >= 0) {
          var rawVal = aliasRows[r][srcIdx];
          var dispVal = cleanSheetText_(aliasDisplayRows[r][srcIdx]);
          mappedDisplayParts.push(dispVal);
          var tLower = tHeader.toLowerCase();
          if (textGuardCols[tLower] && dispVal !== '') {
            mappedRow.push("'" + dispVal);
          } else {
            mappedRow.push(rawVal === undefined || rawVal === null ? '' : rawVal);
          }
        } else {
          mappedDisplayParts.push('');
          mappedRow.push('');
        }
      }

      var sig = mappedDisplayParts.join('||');
      if (existingRowSigs[sig]) continue;

      rowsToAppend.push(mappedRow);
      if (pkVal) existingKeys[pkVal] = true;
      existingRowSigs[sig] = true;
    }

    if (rowsToAppend.length > 0) {
      var appendStart = Math.max(2, targetSheet.getLastRow() + 1);
      targetSheet.getRange(appendStart, 1, rowsToAppend.length, hmTarget.headers.length).setValues(rowsToAppend);
      mergedCount = rowsToAppend.length;
    }
  }

  var deleted = false;
  if (ss.getSheets().length > 1) {
    ss.deleteSheet(aliasSheet);
    deleted = true;
  }
  return { mergedRows: mergedCount, deleted: deleted };
}

/**
 * Jalankan SEKALI di editor Apps Script setiap kali memperbarui struktur sheet.
 * - Menggabungkan seluruh data dari sheet duplikat/lama berdasarkan NAMA HEADER KOLOM lalu menghapus sheet duplikatnya
 * - Menamai ulang sheet lama ke format bernomor ringkas (01_SDM s.d. 13_Pengaturan) secara aman tanpa kehilangan data
 * - Membuat sheet baru yang belum ada (termasuk 03_Akun_Riwayat & 06_Kafalah_Penyaluran)
 * - Membersihkan sheet usang & mengurutkan seluruh 23 tab sheet 1 s.d. 23 secara berurutan pasti
 * - Memicu izin Drive + Gmail + UrlFetch
 */
function setupSheets() {
  var ss = getSpreadsheet_();
  var renamed = [];
  var mergedAndDeleted = [];
  var orderedSheets = [];

  var canonicalNameSet = {};
  SAPADAI_SHEET_ORDER.forEach(function(k) {
    var c = SAPADAI_SHEET_CONFIG[k];
    if (c && c.name) canonicalNameSet[c.name] = true;
  });

  SAPADAI_SHEET_ORDER.forEach(function(key) {
    var cfg = SAPADAI_SHEET_CONFIG[key];
    var targetName = cfg ? cfg.name : key;
    var sh = ss.getSheetByName(targetName);

    // Kumpulkan semua sheet alias/lama yang eksis (dan bukan nama kanonik sheet lain)
    var aliasMatches = [];
    if (cfg && Array.isArray(cfg.aliases)) {
      var seenAliasNames = {};
      for (var i = 0; i < cfg.aliases.length; i++) {
        var aName = cfg.aliases[i];
        if (!aName || aName === targetName || canonicalNameSet[aName] || seenAliasNames[aName]) continue;
        seenAliasNames[aName] = true;
        var foundAlias = ss.getSheetByName(aName);
        if (foundAlias) aliasMatches.push({ name: aName, sheet: foundAlias });
      }
    }

    // Jika target belum ada namun ada alias: rename alias dengan baris terbanyak menjadi target
    if (!sh && aliasMatches.length > 0) {
      aliasMatches.sort(function(a, b) { return b.sheet.getLastRow() - a.sheet.getLastRow(); });
      var primaryAlias = aliasMatches.shift();
      primaryAlias.sheet.setName(targetName);
      sh = primaryAlias.sheet;
      renamed.push(primaryAlias.name + ' -> ' + targetName);
    }

    // Pastikan sheet target ada dan memiliki seluruh header standar
    sh = ensureSheetWithHeaders_(ss, key, SAPADAI_SHEETS[key] || ['id']);

    // Jika masih ada sheet alias/duplikat yang tersisa, gabungkan datanya berdasarkan nama header lalu hapus duplikatnya
    for (var m = 0; m < aliasMatches.length; m++) {
      var dupInfo = aliasMatches[m];
      try {
        var mergeRes = mergeAliasSheetIntoTarget_(ss, sh, dupInfo.sheet, key);
        mergedAndDeleted.push(dupInfo.name + ' -> ' + targetName + ' (+' + mergeRes.mergedRows + ' baris, dihapus)');
      } catch (eMerge) {
        Logger.log('mergeAliasSheetIntoTarget_ error (' + dupInfo.name + '): ' + eMerge);
      }
    }

    orderedSheets.push({ key: key, name: targetName, sheet: sh });
  });

  // Format kolom teks pada 03_Akun, 03_Akun_Riwayat, dan 11_Admin agar nol di depan tidak hilang
  var akunSheet = resolveSheet_(ss, 'Akun');
  if (akunSheet) {
    ensureAkunTextColumns_(akunSheet, getHeaderMap_(akunSheet));
  }
  var akunHistSheet = resolveSheet_(ss, 'Riwayat_Akun');
  if (akunHistSheet) {
    ensureAkunHistoryTextColumns_(akunHistSheet, getHeaderMap_(akunHistSheet));
  }
  var adminSheet = resolveSheet_(ss, 'Admin');
  if (adminSheet) {
    ensureAdminTextColumns_(adminSheet, getHeaderMap_(adminSheet));
  }

  // Migrasi aman dari sheet lama "Users" ke "01_SDM" jika 01_SDM masih kosong
  var sdmSheet = resolveSheet_(ss, 'SDM');
  var oldUsers = readSheetObjects_('Users', false);
  if (sdmSheet && sdmSheet.getLastRow() < 2 && oldUsers.length > 0) {
    var sdmHm = getHeaderMap_(sdmSheet);
    oldUsers.forEach(function(u) {
      var prep = Object.assign({}, u);
      if (prep.whatsapp) prep.whatsapp = asSheetTextPhone_(prep.whatsapp);
      if (Array.isArray(prep.roles)) prep.roles = JSON.stringify(prep.roles);
      if (prep.profil && !prep.profilJson) prep.profilJson = JSON.stringify(prep.profil);
      if (prep.tanggungan && !prep.tanggunganJson) prep.tanggunganJson = JSON.stringify(prep.tanggungan);
      writeRowByHeaderMap_(sdmSheet, sdmHm, -1, prep);
    });
  }

  // Hapus 3 kolom tidak dipakai (WA, TahunAngkatan, AsalAlumni) dari Sheet Penempatan
  var penSheet = resolveSheet_(ss, 'Penempatan');
  if (penSheet && penSheet.getLastColumn() > 0) {
    var headers = penSheet.getRange(1, 1, 1, penSheet.getLastColumn()).getValues()[0];
    var dropNames = ['WA', 'TahunAngkatan', 'AsalAlumni'];
    for (var col = headers.length; col >= 1; col--) {
      var hName = String(headers[col - 1] || '').trim();
      if (dropNames.indexOf(hName) !== -1) {
        penSheet.deleteColumn(col);
      }
    }
  }

  // Picu otorisasi Gmail, Drive & UrlFetch langsung
  var gmailAliases = [];
  try {
    gmailAliases = GmailApp.getAliases();
  } catch (e) {
    gmailAliases = ['(Perlu otorisasi ulang GmailApp)'];
  }

  var driveReady = false;
  var photoFolderName = '';
  try {
    var photoFolder = DriveApp.getFolderById(getPhotoTargetFolderId_());
    photoFolderName = photoFolder.getName();
    driveReady = true;
  } catch (e) {
    try {
      DriveApp.getRootFolder().getName();
      driveReady = true;
    } catch (e2) {
      driveReady = false;
    }
  }

  // Migrasi aman dari sheet lama Dokumen / Narahubung / Unit ke 09_Informasi_Publik sebelum pembersihan
  try {
    var curPub = readInformasiPublikForApp_(false);
    if (curPub.documents.length > 0 && readSheetObjects_('InformasiPublik').filter(function(r) { return String(r.tipe || '').toUpperCase() === 'DOKUMEN'; }).length === 0) {
      curPub.documents.forEach(function(d) { upsertInformasiPublik_('DOKUMEN', d); });
    }
    if (curPub.contacts.length > 0 && readSheetObjects_('InformasiPublik').filter(function(r) { return String(r.tipe || '').toUpperCase() === 'NARAHUBUNG'; }).length === 0) {
      curPub.contacts.forEach(function(c) { upsertInformasiPublik_('NARAHUBUNG', c); });
    }
    if (curPub.units.length > 0 && readSheetObjects_('InformasiPublik').filter(function(r) { return String(r.tipe || '').toUpperCase() === 'UNIT'; }).length === 0) {
      curPub.units.forEach(function(u) { upsertInformasiPublik_('UNIT', u); });
    }
  } catch (eMigPub) {}

  // Sinkronkan seluruh pengaturan semua menu ke Sheet 13_Pengaturan
  var syncedSettingsCount = 0;
  try {
    syncedSettingsCount = syncAllSettingsToSheet_('Sistem (setupSheets)');
  } catch (eSyncSet) {}

  // Hapus otomatis seluruh sheet lama / duplikat / tidak terpakai agar Spreadsheet bersih 01_SDM s.d. 13_Pengaturan
  var cleanupRes = cleanupUnusedSheets();
  SpreadsheetApp.flush();

  // Urutkan ulang seluruh tab sheet 1..23 SECARA PASTI setelah semua pembersihan & flush selesai
  var finalOrderNames = [];
  for (var pos = 0; pos < orderedSheets.length; pos++) {
    try {
      var targetTab = ss.getSheetByName(orderedSheets[pos].name);
      if (targetTab) {
        ss.setActiveSheet(targetTab);
        ss.moveActiveSheet(pos + 1);
        finalOrderNames.push(orderedSheets[pos].name);
      }
    } catch (eMove) {
      Logger.log('moveActiveSheet error (' + orderedSheets[pos].name + '): ' + eMove);
    }
  }
  SpreadsheetApp.flush();

  return {
    ok: true,
    sheets: SAPADAI_SHEET_ORDER.length,
    sheetOrder: finalOrderNames,
    renamed: renamed,
    mergedAndDeleted: mergedAndDeleted,
    removedUnusedSheets: cleanupRes.removed || [],
    remainingSheets: ss.getSheets().length,
    syncedSettingsRows: syncedSettingsCount,
    gmailAliases: gmailAliases,
    driveReady: driveReady,
    photoFolderId: getPhotoTargetFolderId_(),
    photoFolderName: photoFolderName,
    timestamp: nowWita_()
  };
}

/**
 * Menghapus semua sheet lama/duplikat/tidak terpakai agar Spreadsheet hanya menyisakan
 * 23 sheet bernomor aktif (01_SDM s.d. 13_Pengaturan) secara bersih dan berurutan.
 */
function cleanupUnusedSheets() {
  var ss = getSpreadsheet_();
  var activeNames = {};
  var aliasToLogicalKey = {};
  SAPADAI_SHEET_ORDER.forEach(function(key) {
    var cfg = SAPADAI_SHEET_CONFIG[key];
    if (cfg && cfg.name) {
      activeNames[cfg.name] = true;
      if (Array.isArray(cfg.aliases)) {
        cfg.aliases.forEach(function(aName) {
          if (aName && aName !== cfg.name && !aliasToLogicalKey[aName]) {
            aliasToLogicalKey[aName] = key;
          }
        });
      }
    }
  });

  var unused = [
    'Sheet1', 'LaporanKinerja',
    'Settings', 'Documents', 'Chunks', 'ChatLogs',
    'RateLimits', 'QuotaUsage', 'ApiKeys',
    'Users', 'Unit', 'Dokumen', 'Narahubung'
  ];
  var removed = [];
  unused.forEach(function(name) {
    if (activeNames[name]) return;
    var sh = ss.getSheetByName(name);
    if (sh && ss.getSheets().length > 1) {
      ss.deleteSheet(sh);
      removed.push(name);
    }
  });

  // Periksa seluruh sheet yang ada: gabungkan & hapus alias duplikat, atau hapus sheet tak terpakai yang kosong
  var allSheets = ss.getSheets();
  for (var i = allSheets.length - 1; i >= 0; i--) {
    var s = allSheets[i];
    var sName = s.getName();
    if (activeNames[sName]) continue;
    if (aliasToLogicalKey[sName]) {
      var targetKey = aliasToLogicalKey[sName];
      var targetSh = ensureSheetWithHeaders_(ss, targetKey, SAPADAI_SHEETS[targetKey] || ['id']);
      if (targetSh && targetSh.getSheetId() !== s.getSheetId()) {
        mergeAliasSheetIntoTarget_(ss, targetSh, s, targetKey);
        removed.push(sName);
      }
      continue;
    }
    if (s.getLastRow() <= 1 && ss.getSheets().length > 1) {
      ss.deleteSheet(s);
      removed.push(sName);
    }
  }

  return { ok: true, removed: removed, remainingSheets: ss.getSheets().length };
}

function getHeaderMap_(sheet) {
  var lastCol = Math.max(1, sheet.getLastColumn());
  var headers = sheet.getRange(1, 1, 1, lastCol).getValues()[0];
  var map = {};
  var lowerMap = {};
  for (var i = 0; i < headers.length; i++) {
    var key = String(headers[i] || '').trim();
    if (key) {
      if (map[key] === undefined) map[key] = i;
      var lk = key.toLowerCase();
      if (lowerMap[lk] === undefined) lowerMap[lk] = i;
    }
  }
  return { headers: headers, map: map, lowerMap: lowerMap };
}

/**
 * Mencari indeks kolom (0-based) murni berdasarkan NAMA HEADER KOLOM (exact lalu case-insensitive).
 * Mengembalikan -1 jika header tidak ditemukan — TIDAK PERNAH mengembalikan indeks posisi statis.
 */
function colIdx_(hm, colName, altNames) {
  if (!hm) return -1;
  var candidates = [colName];
  if (Array.isArray(altNames)) {
    for (var a = 0; a < altNames.length; a++) {
      candidates.push(altNames[a]);
    }
  }
  for (var i = 0; i < candidates.length; i++) {
    var c = String(candidates[i] || '').trim();
    if (!c) continue;
    if (hm.map && hm.map[c] !== undefined) return hm.map[c];
    var lc = c.toLowerCase();
    if (hm.lowerMap && hm.lowerMap[lc] !== undefined) return hm.lowerMap[lc];
  }
  return -1;
}

/**
 * Alias kompatibel untuk pencarian kolom header (menerima array nama kandidat).
 */
function findHeaderCol_(hm, names) {
  if (!hm) return -1;
  if (Array.isArray(names) && names.length > 0) {
    return colIdx_(hm, names[0], names.slice(1));
  }
  if (typeof names === 'string' && names) {
    return colIdx_(hm, names);
  }
  return -1;
}

function readSheetObjects_(sheetName, createIfMissing, skipHeavyJson) {
  var ss = getSpreadsheet_();
  var sheet = createIfMissing === false
    ? resolveSheet_(ss, sheetName)
    : ensureSheetWithHeaders_(ss, sheetName, SAPADAI_SHEETS[sheetName] || ['id']);
  if (!sheet) return [];
  var lastRow = sheet.getLastRow();
  if (lastRow < 2) return [];
  var hm = getHeaderMap_(sheet);
  var lowerName = String(sheetName || '').trim().toLowerCase();
  var isPlainTextSheet =
    lowerName === 'akun' || lowerName === '03_akun' || lowerName === '04_akun_dai' ||
    lowerName === 'riwayat_akun' || lowerName === '03_akun_riwayat' || lowerName === '04_riwayat_akun_dai' ||
    lowerName === 'admin' || lowerName === '11_admin' || lowerName === '13_admin' ||
    lowerName === 'kelompokdai' || lowerName === '08_kelompok' || lowerName === '18_kelompok_dai' ||
    lowerName === 'penyalurankafalah' || lowerName === '06_kafalah_penyaluran' || lowerName === '22_penyaluran_kafalah';
  var range = sheet.getRange(2, 1, lastRow - 1, hm.headers.length);
  var values = isPlainTextSheet ? range.getDisplayValues() : range.getValues();
  return values.map(function(row) {
    var obj = {};
    hm.headers.forEach(function(h, idx) {
      var key = String(h || '').trim();
      if (!key) return;
      if (skipHeavyJson && (key === 'profilJson' || key === 'tanggunganJson')) {
        return;
      }
      var val = row[idx];
      if (isPlainTextSheet && (key === 'Password' || key === 'password' || key === 'kode_akses' || key === 'ID' || key === 'id' || key === 'kode_verifikator' || key === 'rekeningBerkah' || key === 'daiId' || key === 'dai_id')) {
        val = cleanSheetText_(val);
      }
      if (key === 'whatsapp' || (isPlainTextSheet && (key === 'WA' || key === 'wa'))) {
        val = normalizeWhatsApp_(val);
      }
      if (key === 'roles' && typeof val === 'string' && val) {
        try { val = JSON.parse(val); } catch (e) { val = val.split(',').map(function(s) { return s.trim(); }); }
      }
      if (key === 'profilJson' && typeof val === 'string' && val) {
        try { obj.profil = JSON.parse(val); } catch (e) {}
      }
      if (key === 'tanggunganJson' && typeof val === 'string' && val) {
        try { obj.tanggungan = JSON.parse(val); } catch (e) {}
      }
      if (key === 'customAnswersJson' && typeof val === 'string' && val) {
        try { obj.customAnswers = JSON.parse(val); } catch (e) {}
      }
      obj[key] = val;
    });
    return obj;
  });
}

function writeRowByHeaderMap_(sheet, hm, rowNumber, dataObj) {
  var lowerData = {};
  if (dataObj && typeof dataObj === 'object') {
    Object.keys(dataObj).forEach(function(dk) {
      lowerData[String(dk).trim().toLowerCase()] = dataObj[dk];
    });
  }
  var rowValues = hm.headers.map(function(h) {
    var k = String(h || '').trim();
    if (!k) return '';
    var v = dataObj && dataObj[k] !== undefined ? dataObj[k] : lowerData[k.toLowerCase()];
    return v === undefined || v === null ? '' : v;
  });
  if (rowNumber > 0) {
    sheet.getRange(rowNumber, 1, 1, rowValues.length).setValues([rowValues]);
  } else {
    sheet.appendRow(rowValues);
  }
}

function upsertById_(sheetName, idKey, payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, sheetName, SAPADAI_SHEETS[sheetName] || [idKey]);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map[idKey];
    if (idCol === undefined) throw new Error('Kolom ID ' + idKey + ' tidak ditemukan di ' + sheetName);

    var prepared = Object.assign({}, payload);
    if (prepared.whatsapp) prepared.whatsapp = asSheetTextPhone_(prepared.whatsapp);
    if (Array.isArray(prepared.roles)) prepared.roles = JSON.stringify(prepared.roles);
    if (prepared.profil) prepared.profilJson = JSON.stringify(prepared.profil);
    if (Array.isArray(prepared.tanggungan)) prepared.tanggunganJson = JSON.stringify(prepared.tanggungan);
    if (prepared.customAnswers) prepared.customAnswersJson = JSON.stringify(prepared.customAnswers);

    var targetId = String(prepared[idKey] || '');
    var lastRow = sheet.getLastRow();
    var foundRow = -1;
    if (lastRow >= 2 && targetId) {
      var ids = sheet.getRange(2, idCol + 1, lastRow - 1, 1).getValues();
      for (var r = 0; r < ids.length; r++) {
        if (String(ids[r][0]) === targetId) {
          foundRow = r + 2;
          break;
        }
      }
    }

    writeRowByHeaderMap_(sheet, hm, foundRow, prepared);
    return { ok: true, id: targetId };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PUSAT PENGATURAN SISTEM (Sheet 17_Pengaturan_Sistem — Semua Pengaturan Menu)
   ============================================================================ */

function formatRupiahGas_(val) {
  var n = Math.max(0, Math.round(Number(val) || 0));
  var s = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return 'Rp ' + s;
}

function summarizeNominalMapGas_(mapObj, unitLabel) {
  if (!mapObj || typeof mapObj !== 'object') {
    return 'Belum ada nominal diatur (0 ' + unitLabel + ')';
  }
  var keys = Object.keys(mapObj).filter(function(k) {
    return (Number(mapObj[k]) || 0) > 0;
  }).sort();
  if (keys.length === 0) {
    return 'Belum ada nominal diatur (0 ' + unitLabel + ')';
  }
  var parts = keys.map(function(k) {
    return k + ': ' + formatRupiahGas_(mapObj[k]);
  });
  return keys.length + ' ' + unitLabel + ' — ' + parts.join(' | ');
}

function readAllSettingsSheetMap_() {
  var result = {};
  try {
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'PengaturanSistem');
    if (!sheet || sheet.getLastRow() < 2) return result;
    var hm = getHeaderMap_(sheet);
    var lastRow = sheet.getLastRow();
    var rows = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getDisplayValues();
    var idxKode = colIdx_(hm, 'kode');
    var idxMenu = colIdx_(hm, 'menu');
    var idxNama = colIdx_(hm, 'nama_pengaturan');
    var idxRingkasan = colIdx_(hm, 'ringkasan_nilai');
    var idxJson = colIdx_(hm, 'nilai_json');
    var idxUpdAt = colIdx_(hm, 'diperbarui_pada');
    var idxUpdBy = colIdx_(hm, 'diperbarui_oleh');
    if (idxKode < 0) return result;
    for (var i = 0; i < rows.length; i++) {
      var kode = cleanSheetText_(rows[i][idxKode]).toUpperCase();
      if (!kode) continue;
      result[kode] = {
        rowNum: i + 2,
        kode: kode,
        menu: idxMenu >= 0 ? cleanSheetText_(rows[i][idxMenu]) : '',
        nama_pengaturan: idxNama >= 0 ? cleanSheetText_(rows[i][idxNama]) : '',
        ringkasan_nilai: idxRingkasan >= 0 ? cleanSheetText_(rows[i][idxRingkasan]) : '',
        nilai_json: idxJson >= 0 ? cleanSheetText_(rows[i][idxJson]) : '',
        diperbarui_pada: idxUpdAt >= 0 ? cleanSheetText_(rows[i][idxUpdAt]) : '',
        diperbarui_oleh: idxUpdBy >= 0 ? cleanSheetText_(rows[i][idxUpdBy]) : ''
      };
    }
  } catch (e) {}
  return result;
}

function readSettingJsonFromSheet_(kode, preloadedMap) {
  var key = String(kode || '').trim().toUpperCase();
  if (!key) return null;
  var map = preloadedMap || readAllSettingsSheetMap_();
  var rec = map[key];
  if (!rec || !rec.nilai_json) return null;
  try {
    return JSON.parse(rec.nilai_json);
  } catch (e) {
    return null;
  }
}

function upsertSettingRowsToSheet_(entries) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  var ss = getSpreadsheet_();
  var sheet = ensureSheetWithHeaders_(ss, 'PengaturanSistem', SAPADAI_SHEETS.PengaturanSistem);
  var hm = getHeaderMap_(sheet);
  var idxKode = colIdx_(hm, 'kode');
  if (idxKode < 0) return 0;
  var existingRowByKode = {};
  var lastRow = sheet.getLastRow();
  if (lastRow >= 2) {
    var kodeColVals = sheet.getRange(2, idxKode + 1, lastRow - 1, 1).getDisplayValues();
    for (var r = 0; r < kodeColVals.length; r++) {
      var k = cleanSheetText_(kodeColVals[r][0]).toUpperCase();
      if (k && !existingRowByKode[k]) {
        existingRowByKode[k] = r + 2;
      }
    }
  }

  var written = 0;
  entries.forEach(function(item) {
    if (!item || !item.kode) return;
    var k = String(item.kode).trim().toUpperCase();
    var jsonStr = typeof item.nilai_json === 'string' ? item.nilai_json : JSON.stringify(item.nilai_json || {});
    var rowObj = {
      kode: "'" + k,
      menu: String(item.menu || ''),
      nama_pengaturan: String(item.nama_pengaturan || k),
      ringkasan_nilai: String(item.ringkasan_nilai || ''),
      nilai_json: "'" + jsonStr,
      diperbarui_pada: String(item.diperbarui_pada || nowWita_()),
      diperbarui_oleh: String(item.diperbarui_oleh || 'Super Admin')
    };
    var targetRow = existingRowByKode[k] || -1;
    writeRowByHeaderMap_(sheet, hm, targetRow, rowObj);
    if (targetRow === -1) {
      existingRowByKode[k] = sheet.getLastRow();
    }
    written++;
  });
  return written;
}

function buildScoringSettingsRows_(coreObj, tariffObj, nowStr, actorStr) {
  var activeInds = (coreObj.indicators || []).filter(function(i) { return i.aktif && (Number(i.prioritas) || 0) > 0; });
  var totalPrio = activeInds.reduce(function(s, i) { return s + (Number(i.prioritas) || 0); }, 0);
  var activeKu = (coreObj.karyaUnggulan || []).filter(function(k) { return k.aktif !== false; });
  var tariffMain = {
    kafalahPokokRp: tariffObj.kafalahPokokRp,
    tunjanganKinerjaPerPoinRp: tariffObj.tunjanganKinerjaPerPoinRp,
    tunjanganIstriRp: tariffObj.tunjanganIstriRp,
    tunjanganAnakRp: tariffObj.tunjanganAnakRp,
    batasMaksimalKafalahRp: tariffObj.batasMaksimalKafalahRp,
    showRincianKafalahToDai: Boolean(tariffObj.showRincianKafalahToDai),
    requireVerifiedForNilaiAndKafalah: Boolean(tariffObj.requireVerifiedForNilaiAndKafalah)
  };
  return [
    {
      kode: 'BOBOT_INDIKATOR',
      menu: 'Bobot & Level Kinerja',
      nama_pengaturan: 'Bobot & Target Indikator Kinerja (0-100)',
      ringkasan_nilai: activeInds.length + ' indikator aktif (Total Prioritas: ' + totalPrio + ', Batasi 100%: ' + (coreObj.capIndicatorAt100 !== false ? 'Ya' : 'Tidak') + ')',
      nilai_json: JSON.stringify({
        indicators: coreObj.indicators || [],
        capIndicatorAt100: coreObj.capIndicatorAt100 !== false
      }),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    },
    {
      kode: 'LEVEL_KINERJA',
      menu: 'Bobot & Level Kinerja',
      nama_pengaturan: 'Rentang 4 Level Kinerja',
      ringkasan_nilai: (coreObj.levels || []).map(function(l) {
        return l.nama + ' (' + l.minScore + '–' + l.maxScore + ')';
      }).join(' | '),
      nilai_json: JSON.stringify(coreObj.levels || []),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    },
    {
      kode: 'BONUS_KUD',
      menu: 'Bobot & Level Kinerja',
      nama_pengaturan: 'Nominal Bonus KUD (Karya Unggulan Dai)',
      ringkasan_nilai: activeKu.map(function(k) {
        return k.kode + ': ' + formatRupiahGas_(k.nominalRp);
      }).join(' | '),
      nilai_json: JSON.stringify(coreObj.karyaUnggulan || []),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    },
    {
      kode: 'TARIF_KAFALAH_UTAMA',
      menu: 'Kafalah & Bobot Kinerja',
      nama_pengaturan: 'Tarif Pokok, Pengali Kinerja, Keluarga, Batas Maks & Rincian Dai',
      ringkasan_nilai: 'Pokok: ' + formatRupiahGas_(tariffMain.kafalahPokokRp) +
        ' | Kinerja/Poin: ' + formatRupiahGas_(tariffMain.tunjanganKinerjaPerPoinRp) +
        ' | Istri: ' + formatRupiahGas_(tariffMain.tunjanganIstriRp) +
        ' | Anak: ' + formatRupiahGas_(tariffMain.tunjanganAnakRp) +
        ' | Batas Maks: ' + (tariffMain.batasMaksimalKafalahRp > 0 ? formatRupiahGas_(tariffMain.batasMaksimalKafalahRp) : 'Tanpa Batas') +
        ' | Rincian Dai: ' + (tariffMain.showRincianKafalahToDai ? 'Tampil' : 'Sembunyi') +
        ' | Wajib Verifikasi: ' + (tariffMain.requireVerifiedForNilaiAndKafalah ? 'Aktif' : 'Nonaktif'),
      nilai_json: JSON.stringify(tariffMain),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    },
    {
      kode: 'TUNJANGAN_AMANAH',
      menu: 'Bobot & Level Kinerja',
      nama_pengaturan: 'Nominal Tunjangan Amanah',
      ringkasan_nilai: summarizeNominalMapGas_(tariffObj.tunjanganAmanah, 'amanah'),
      nilai_json: JSON.stringify(tariffObj.tunjanganAmanah || {}),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    },
    {
      kode: 'TUNJANGAN_WILAYAH',
      menu: 'Bobot & Level Kinerja',
      nama_pengaturan: 'Nominal Tunjangan Wilayah per Provinsi',
      ringkasan_nilai: summarizeNominalMapGas_(tariffObj.tunjanganWilayah, 'provinsi'),
      nilai_json: JSON.stringify(tariffObj.tunjanganWilayah || {}),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }
  ];
}

function syncAllSettingsToSheet_(actorName) {
  var nowStr = nowWita_();
  var actor = String(actorName || 'Super Admin');
  var rows = [];

  // 1. Bobot, Level, Bonus KUD, Tarif Kafalah, Amanah & Wilayah
  var scoringRes = getKinerjaScoringConfig_();
  var sc = (scoringRes && scoringRes.config) ? scoringRes.config : getDefaultKinerjaScoringConfig_();
  rows = rows.concat(buildScoringSettingsRows_(sc, sc.kafalahTariff || getDefaultKafalahTariffConfig_(), sc.updatedAt || nowStr, sc.updatedBy || actor));

  // 2. Pengaturan Tanggungan Kafalah (Izin Edit Admin, Pihak Penanggung, Termin)
  var tangRes = getKafalahTanggunganConfig_();
  var tc = (tangRes && tangRes.config) ? tangRes.config : getDefaultKafalahTanggunganConfig_();
  rows.push({
    kode: 'TANGGUNGAN_KAFALAH_CONFIG',
    menu: 'Tanggungan Kafalah',
    nama_pengaturan: 'Izin Edit Admin, Pihak Penanggung & Daftar Termin',
    ringkasan_nilai: 'Edit Admin: ' + (tc.allowAdminEdit ? 'Diizinkan' : 'Terkunci') +
      ' | Edit Admin Muslimah: ' + (tc.allowAdminMuslimahEdit ? 'Diizinkan' : 'Terkunci') +
      ' | ' + (tc.pihakPenanggungOptions || []).length + ' Pihak Penanggung | ' +
      (tc.terminOptions || []).length + ' Termin',
    nilai_json: JSON.stringify(tc),
    diperbarui_pada: tc.updatedAt || nowStr,
    diperbarui_oleh: tc.updatedBy || actor
  });

  // 3. Pengaturan Perizinan & Jatah Cuti
  var leaveRes = getLeaveConfig_();
  var lc = (leaveRes && leaveRes.config) ? leaveRes.config : getDefaultLeaveConfig_();
  rows.push({
    kode: 'PERIZINAN_CONFIG',
    menu: 'Perizinan',
    nama_pengaturan: 'Jenis Perizinan & Jatah Cuti Semesteran',
    ringkasan_nilai: 'Jatah Cuti: ' + lc.jatahCutiSemester + ' hari/semester | Jenis: ' + (lc.jenisPerizinan || []).join(', '),
    nilai_json: JSON.stringify(lc),
    diperbarui_pada: lc.updatedAt || nowStr,
    diperbarui_oleh: lc.updatedBy || actor
  });

  // 3b. Pengaturan Tema, Sidebar, Loading, Tombol & Toggle (UI Experience)
  var uiRes = getUiExperienceConfig_();
  var uic = (uiRes && uiRes.config) ? uiRes.config : null;
  if (uic) {
    rows.push({
      kode: 'UI_EXPERIENCE_CONFIG',
      menu: 'Pengaturan',
      nama_pengaturan: 'Tema Multi-Gaya, Sidebar, Loading, Tombol & Toggle',
      ringkasan_nilai: buildUiExperienceSummary_(uic),
      nilai_json: JSON.stringify(uic),
      diperbarui_pada: uic.updatedAt || nowStr,
      diperbarui_oleh: uic.updatedBy || actor
    });
  }

  // 3b2. Pengaturan Mode Pemeliharaan (Maintenance Mode)
  var mRes = getMaintenanceConfig_();
  var mc = (mRes && mRes.config) ? mRes.config : null;
  if (mc) {
    rows.push({
      kode: 'MAINTENANCE_CONFIG',
      menu: 'Pengaturan',
      nama_pengaturan: 'Mode Pemeliharaan Aplikasi (Maintenance Mode)',
      ringkasan_nilai: buildMaintenanceSummary_(mc),
      nilai_json: JSON.stringify(mc),
      diperbarui_pada: mc.updatedAt || nowStr,
      diperbarui_oleh: mc.updatedBy || actor
    });
  }

  // 3c. Ringkasan Kelompok Dai (PJ Dai)
  var klpRes = listKelompokDai_();
  var klpList = (klpRes && Array.isArray(klpRes.items)) ? klpRes.items : [];
  rows.push({
    kode: 'KELOMPOK_DAI_RINGKASAN',
    menu: 'Admin / PJ Dai',
    nama_pengaturan: 'Ringkasan Kelompok Dai & Penanggung Jawab (PJ Dai)',
    ringkasan_nilai: klpList.length + ' Kelompok Dai aktif (detail lengkap tersimpan di sheet 18_Kelompok_Dai)',
    nilai_json: JSON.stringify(klpList.map(function(k) {
      return { id: k.id, namaKelompok: k.namaKelompok, pjAdminId: k.pjAdminId, pjNama: k.pjNama, jumlahAnggota: (k.memberIds || []).length };
    })),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });

  // 4. Pengaturan Laporan Kinerja (Bulan, Amanah, Jadwal & Insidentil)
  var kinInit = getKinerjaInitData_();
  var allBulan = Array.isArray(kinInit.allBulan) ? kinInit.allBulan : [];
  var amanahList = Array.isArray(kinInit.amanah) ? kinInit.amanah : [];
  var kinCfg = kinInit.config || {};
  var insIds = Array.isArray(kinCfg.insidentilUserIds) ? kinCfg.insidentilUserIds : [];
  var kinCfgNoIds = Object.assign({}, kinCfg);
  delete kinCfgNoIds.insidentilUserIds;

  rows.push({
    kode: 'KINERJA_BULAN',
    menu: 'Laporan Kinerja',
    nama_pengaturan: 'Daftar Bulan Laporan & Status Aktif',
    ringkasan_nilai: allBulan.length + ' bulan (' + allBulan.filter(function(b) { return String(b.status || '').toLowerCase() === 'aktif'; }).map(function(b) { return b.nama_bulan; }).join(', ') + ')',
    nilai_json: JSON.stringify(allBulan),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });
  rows.push({
    kode: 'KINERJA_AMANAH',
    menu: 'Laporan Kinerja',
    nama_pengaturan: 'Daftar Pilihan Amanah Laporan Kinerja',
    ringkasan_nilai: amanahList.length + ' amanah — ' + amanahList.slice(0, 8).join(', ') + (amanahList.length > 8 ? ', ...' : ''),
    nilai_json: JSON.stringify(amanahList),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });
  rows.push({
    kode: 'KINERJA_JADWAL_CONFIG',
    menu: 'Laporan Kinerja',
    nama_pengaturan: 'Jadwal Rutin, Jadwal Insidentil & Tombol Konfirmasi',
    ringkasan_nilai: 'Rutin: ' + (kinCfgNoIds.rutinAktif !== false ? ('Aktif tgl ' + (kinCfgNoIds.rutinTanggalMulai || 1) + '–' + (kinCfgNoIds.rutinTanggalSelesai || 5)) : 'Nonaktif') +
      ' | Insidentil: ' + (kinCfgNoIds.insidentilAktif ? 'Dibuka' : 'Ditutup'),
    nilai_json: JSON.stringify(kinCfgNoIds),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });
  rows.push({
    kode: 'KINERJA_INSIDENTIL_IDS',
    menu: 'Laporan Kinerja',
    nama_pengaturan: 'Daftar ID Dai/Daiyah Jadwal Insidentil',
    ringkasan_nilai: insIds.length + ' Dai/Daiyah terdaftar di jadwal insidentil',
    nilai_json: JSON.stringify(insIds),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });

  // 5. Pembagian Verifikator
  var verRes = getVerifikatorAssignments_();
  var verList = Array.isArray(verRes.assignments) ? verRes.assignments : [];
  rows.push({
    kode: 'VERIFIKATOR_ASSIGNMENTS',
    menu: 'Verifikasi Laporan',
    nama_pengaturan: 'Pembagian Cakupan Verifikator',
    ringkasan_nilai: verList.length + ' verifikator terkonfigurasi',
    nilai_json: JSON.stringify(verList),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });

  // 6. Folder Google Drive
  var drvList = getDriveFoldersConfig_();
  rows.push({
    kode: 'DRIVE_FOLDERS',
    menu: 'Pengaturan',
    nama_pengaturan: 'Folder Penyimpanan Google Drive',
    ringkasan_nilai: drvList.map(function(f) { return f.label + ' (' + (f.folderId || '-') + ')'; }).join(' | '),
    nilai_json: JSON.stringify(drvList),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });

  // 7. Gateway WA & Email (tanpa mengekspos secret key ke sheet)
  var props = PropertiesService.getScriptProperties();
  var gwSummaryObj = {
    wapisenderBaseUrl: props.getProperty('WAPISENDER_BASE_URL') || '',
    wapisenderApiKeyConfigured: Boolean(props.getProperty('WAPISENDER_API_KEY')),
    wapisenderDeviceKeyConfigured: Boolean(props.getProperty('WAPISENDER_DEVICE_KEY')),
    emailSenderAlias: props.getProperty('EMAIL_SENDER_ALIAS') || 'lajnahdai.dpp@gmail.com',
    emailSenderName: props.getProperty('EMAIL_SENDER_NAME') || 'SAPADAI — Sistem Administrasi Dai Utusan',
    driveFolderId: props.getProperty('DRIVE_FOLDER_ID') || DEFAULT_PHOTO_FOLDER_ID,
    driveArchiveId: props.getProperty('DRIVE_ARCHIVE_ID') || DEFAULT_DRAF_FOLDER_ID
  };
  rows.push({
    kode: 'GATEWAY_CONFIG',
    menu: 'Pengaturan',
    nama_pengaturan: 'Konfigurasi Gateway WhatsApp & Email',
    ringkasan_nilai: 'WA API: ' + (gwSummaryObj.wapisenderApiKeyConfigured ? 'Terkonfigurasi' : 'Belum diatur') +
      ' | Email: ' + (gwSummaryObj.emailSenderAlias || 'Default akun'),
    nilai_json: JSON.stringify(gwSummaryObj),
    diperbarui_pada: nowStr,
    diperbarui_oleh: actor
  });

  return upsertSettingRowsToSheet_(rows);
}

/* ============================================================================
   PENGATURAN SDM, PENEMPATAN, RIWAYAT SK, UNIT, BRANDING & INFORMASI PUBLIK
   ============================================================================ */

function readPlacementHistoryForApp_() {
  var rows = readSheetObjects_('Riwayat');
  return rows.map(function(r, idx) {
    var idDai = String(r.ID_Dai || r.idDai || '').trim();
    var inferredGender = inferGenderFromId_(idDai, r.Gender || r.gender);
    return {
      idRiwayat: String(r.ID_Riwayat || r.idRiwayat || ('RWY-' + (idx + 1))),
      idDai: idDai,
      nama: String(r.Nama || r.nama || '').trim(),
      gender: inferredGender,
      status: String(r.Status || r.status || 'Aktif').trim() || 'Aktif',
      idPenempatan: String(r.ID_Penempatan || r.idPenempatan || '').trim(),
      unit: String(r.Unit || r.unit || '').trim(),
      idWilayah: String(r.ID_Wilayah || r.idWilayah || '').trim(),
      pulau: String(r.Pulau || r.pulau || '').trim(),
      provinsi: String(r.Provinsi || r.provinsi || '').trim(),
      kabupaten: String(r.Kabupaten || r.kabupaten || '').trim(),
      kecamatan: String(r.Kecamatan || r.kecamatan || '').trim(),
      kelurahan: String(r.Kelurahan || r.kelurahan || '').trim(),
      skPenempatan: String(r.SK_Penempatan || r.skPenempatan || '').trim(),
      tanggalMutasi: formatDateIso_(r.TanggalMutasi || r.tanggalMutasi)
    };
  }).filter(function(item) { return Boolean(item.idDai); });
}

function mergeSdmAndPenempatan_(opts) {
  var isLite = !!(opts && opts.lite);
  var sdmList = readSheetObjects_('SDM', true, isLite);
  // Fallback baca sheet Users lama bila SDM masih kosong
  if (sdmList.length === 0) {
    sdmList = readSheetObjects_('Users', false, isLite);
  }
  var penempatan = readSheetObjects_('Penempatan');
  var byId = {};
  var merged = [];

  sdmList.forEach(function(u) {
    var uid = String(u.id || '').trim();
    if (!uid) return;
    // Hapus salinan string JSON duplikat agar respon API ringan
    delete u.profilJson;
    delete u.tanggunganJson;
    if (isLite) {
      u.profil = {};
      u.tanggungan = [];
    } else {
      if (!u.profil || typeof u.profil !== 'object') {
        u.profil = {
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        };
      }
      if (!Array.isArray(u.tanggungan)) u.tanggungan = [];
    }
    u.gender = inferGenderFromId_(uid, u.gender);
    byId[uid] = u;
    merged.push(u);
  });

  penempatan.forEach(function(p) {
    var pid = String(p.ID_Dai || p.id || '').trim();
    if (!pid) return;
    var nama = String(p.Nama || '').trim();
    var rawStatus = String(p.Status || 'Aktif').trim() || 'Aktif';
    var gender = inferGenderFromId_(pid, p.Gender);
    var sk = String(p.SK_Penempatan || '').trim();
    var tglMutasi = formatDateIso_(p.TanggalMutasi);
    var lastUpd = String(p.LastUpdate || '').trim();

    if (byId[pid]) {
      var u = byId[pid];
      if (nama) u.namaLengkap = nama;
      if (rawStatus) u.statusKeaktifan = rawStatus;
      u.idPenempatan = String(p.ID_Penempatan || u.idPenempatan || '').trim();
      u.unitPenempatan = String(p.Unit || u.unitPenempatan || '').trim();
      u.idWilayah = String(p.ID_Wilayah || u.idWilayah || '').trim();
      u.pulauPenempatan = String(p.Pulau || u.pulauPenempatan || '').trim();
      u.provinsiPenempatan = String(p.Provinsi || u.provinsiPenempatan || '').trim();
      u.kabupatenPenempatan = String(p.Kabupaten || u.kabupatenPenempatan || '').trim();
      u.kecamatanPenempatan = String(p.Kecamatan || u.kecamatanPenempatan || '').trim();
      u.kelurahanPenempatan = String(p.Kelurahan || u.kelurahanPenempatan || '').trim();
      u.skPenempatan = sk || u.skPenempatan || u.nomorSK || '';
      if (sk) u.nomorSK = sk;
      u.tanggalMutasi = tglMutasi || u.tanggalMutasi || '';
      if (tglMutasi) u.tanggalSK = tglMutasi;
      u.lastUpdatePenempatan = lastUpd || u.lastUpdatePenempatan || '';
    } else {
      var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
      var created = {
        id: pid,
        namaLengkap: nama || pid,
        role: defaultRole,
        roles: [defaultRole],
        gender: gender,
        whatsapp: '',
        email: '',
        statusKeaktifan: rawStatus,
        akunTerverifikasi: true,
        passwordUpdatedAt: tglMutasi || todayWita_(),
        nomorSK: sk,
        tanggalSK: tglMutasi,
        provinsiPenempatan: String(p.Provinsi || '').trim(),
        kabupatenPenempatan: String(p.Kabupaten || '').trim(),
        kategoriWilayah: 'Reguler',
        linkSKDrive: '',
        idPenempatan: String(p.ID_Penempatan || '').trim(),
        unitPenempatan: String(p.Unit || '').trim(),
        idWilayah: String(p.ID_Wilayah || '').trim(),
        pulauPenempatan: String(p.Pulau || '').trim(),
        kecamatanPenempatan: String(p.Kecamatan || '').trim(),
        kelurahanPenempatan: String(p.Kelurahan || '').trim(),
        skPenempatan: sk,
        tanggalMutasi: tglMutasi,
        lastUpdatePenempatan: lastUpd,
        profil: isLite ? {} : {
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        },
        tanggungan: []
      };
      byId[pid] = created;
      merged.push(created);
    }
  });

  // Pada mode penuh, gabungkan data lengkap 69 kolom dari Sheet Update_Profil.
  // Pada mode lite, tetap ambil nama_lengkap_tanpa_gelar secara ringan agar nama kanonik konsisten sejak awal.
  if (!isLite) {
    var profilRows = readSheetObjects_('Update_Profil', false);
    profilRows.forEach(function(pr) {
      var did = String(pr.dai_id || '').trim();
      if (!did) return;
      if (!byId[did]) {
        var g = inferGenderFromId_(did, '');
        var defRole = g === 'P' ? 'daiyah' : 'dai';
        var stub = {
          id: did,
          namaLengkap: String(pr.nama_lengkap_tanpa_gelar || pr.nama_sesuai_ktp || did).trim(),
          role: defRole,
          roles: [defRole],
          gender: g,
          whatsapp: '',
          email: String(pr.email || '').trim(),
          statusKeaktifan: 'Aktif',
          akunTerverifikasi: true,
          passwordUpdatedAt: todayWita_(),
          nomorSK: '',
          tanggalSK: '',
          provinsiPenempatan: String(pr.domisili_prov || '').trim(),
          kabupatenPenempatan: String(pr.domisili_kabkota || '').trim(),
          kategoriWilayah: 'Reguler',
          linkSKDrive: '',
          profil: {
            tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'BELUM MENIKAH',
            jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
            tahunTugasMulai: '', alamatDomisili: '',
            kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
          },
          tanggungan: []
        };
        byId[did] = stub;
        merged.push(stub);
      }

      var target = byId[did];
      applyUpdateProfilRowToUser_(target, pr);
    });
  } else {
    try {
      var ssLite = getSpreadsheet_();
      var profLiteSheet = resolveSheet_(ssLite, 'Update_Profil');
      if (profLiteSheet && profLiteSheet.getLastRow() >= 2) {
        var profHm = getHeaderMap_(profLiteSheet);
        var cId = profHm.map.dai_id;
        var cNama = profHm.map.nama_lengkap_tanpa_gelar;
        var cTahun = profHm.map.tahun_diutus;
        var cTiba = profHm.map.tanggal_tiba_tugas;
        if (cId !== undefined && cNama !== undefined) {
          var lastR = profLiteSheet.getLastRow() - 1;
          var idsCol = profLiteSheet.getRange(2, cId + 1, lastR, 1).getDisplayValues();
          var namesCol = profLiteSheet.getRange(2, cNama + 1, lastR, 1).getDisplayValues();
          var yearsCol = cTahun !== undefined ? profLiteSheet.getRange(2, cTahun + 1, lastR, 1).getDisplayValues() : null;
          var tibaCol = cTiba !== undefined ? profLiteSheet.getRange(2, cTiba + 1, lastR, 1).getDisplayValues() : null;
          for (var pi = 0; pi < idsCol.length; pi++) {
            var pDid = String(idsCol[pi][0] || '').trim();
            var pNama = cleanSheetText_(namesCol[pi][0]);
            if (pDid && byId[pDid]) {
              if (pNama) {
                byId[pDid].namaLengkap = pNama;
                if (!byId[pDid].profil || typeof byId[pDid].profil !== 'object') byId[pDid].profil = {};
                byId[pDid].profil.namaLengkapTanpaGelar = pNama;
              }
              if (yearsCol && yearsCol[pi]) {
                var pYr = cleanSheetText_(yearsCol[pi][0]);
                if (pYr) {
                  if (!byId[pDid].profil || typeof byId[pDid].profil !== 'object') byId[pDid].profil = {};
                  byId[pDid].profil.tahunDiutus = pYr;
                  byId[pDid].tahunAngkatan = pYr;
                }
              }
              if (tibaCol && tibaCol[pi]) {
                var pTiba = cleanSheetText_(tibaCol[pi][0]);
                if (pTiba) {
                  if (!byId[pDid].profil || typeof byId[pDid].profil !== 'object') byId[pDid].profil = {};
                  byId[pDid].profil.tanggalTibaTugas = pTiba;
                }
              }
            }
          }
        }
      }
    } catch (eLiteProf) {}
  }

  // Sinkronkan nomor WA / email dari Sheet Akun bila di SDM masih kosong
  var akunRows = readSheetObjects_('Akun', false);
  akunRows.forEach(function(ak) {
    var aid = String(ak.ID || ak.id || '').trim();
    if (!aid) return;
    if (!byId[aid] && aid.toUpperCase() === SUPER_ADMIN_PRIMARY_ID) {
      var saStub = {
        id: SUPER_ADMIN_PRIMARY_ID,
        namaLengkap: String(ak.Nama || 'Super Admin SAPADAI').trim(),
        role: 'super_admin',
        roles: SUPER_ADMIN_ALL_ROLES.slice(),
        gender: inferGenderFromId_(aid, ak.Jenis_Kelamin),
        whatsapp: normalizeWhatsApp_(ak.WA || ''),
        email: String(ak.Email || '').trim(),
        statusKeaktifan: 'Aktif',
        akunTerverifikasi: true,
        passwordUpdatedAt: todayWita_(),
        nomorSK: '',
        tanggalSK: '',
        provinsiPenempatan: '',
        kabupatenPenempatan: '',
        kategoriWilayah: 'Reguler',
        linkSKDrive: '',
        profil: {
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'Menikah',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        },
        tanggungan: []
      };
      byId[aid] = saStub;
      merged.push(saStub);
    }
    if (!byId[aid]) return;
    var u = byId[aid];
    if (!u.whatsapp && ak.WA) u.whatsapp = normalizeWhatsApp_(ak.WA);
    if (!u.email && ak.Email) u.email = String(ak.Email).trim();
  });

  // Jamin akun utama Super Admin (SDI140420260100) selalu punya akses penuh semua role
  merged.forEach(function(u) {
    if (String(u.id || '').trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID) {
      u.role = 'super_admin';
      u.roles = SUPER_ADMIN_ALL_ROLES.slice();
      u.statusKeaktifan = 'Aktif';
    }
  });

  return merged;
}

function readProfileDetailsForApp_() {
  var detailsById = {};
  var sdmList = readSheetObjects_('SDM');
  sdmList.forEach(function(u) {
    var uid = String(u.id || '').trim();
    if (!uid) return;
    detailsById[uid] = {
      id: uid,
      namaLengkap: String(u.namaLengkap || uid).trim(),
      email: String(u.email || '').trim(),
      profil: (u.profil && typeof u.profil === 'object') ? u.profil : {},
      tanggungan: Array.isArray(u.tanggungan) ? u.tanggungan : []
    };
  });

  var profilRows = readSheetObjects_('Update_Profil', false);
  profilRows.forEach(function(pr) {
    var did = String(pr.dai_id || '').trim();
    if (!did) return;
    if (!detailsById[did]) {
      detailsById[did] = {
        id: did,
        namaLengkap: String(pr.nama_lengkap_tanpa_gelar || pr.nama_sesuai_ktp || did).trim(),
        email: String(pr.email || '').trim(),
        profil: {
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'BELUM MENIKAH',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        },
        tanggungan: []
      };
    }
    applyUpdateProfilRowToUser_(detailsById[did], pr);
  });

  return detailsById;
}

function applyUpdateProfilRowToUser_(user, pr) {
  if (!user.profil) user.profil = {};
  var p = user.profil;
  var s = function(k) {
    var v = pr[k];
    if (v === undefined || v === null) return '';
    if (Object.prototype.toString.call(v) === '[object Date]' && !isNaN(v.getTime())) {
      return Utilities.formatDate(v, 'Asia/Makassar', 'yyyy-MM-dd');
    }
    return String(v).trim().replace(/^'/, '');
  };

  if (s('email')) user.email = s('email');
  p.profileUpdatedAt = s('timestamp') || p.profileUpdatedAt || '';
  p.namaLengkapBesertaGelar = s('nama_lengkap_beserta_gelar') || p.namaLengkapBesertaGelar || '';
  var canonicalTanpaGelar = s('nama_lengkap_tanpa_gelar');
  if (canonicalTanpaGelar) {
    p.namaLengkapTanpaGelar = canonicalTanpaGelar;
    user.namaLengkap = canonicalTanpaGelar;
  } else {
    p.namaLengkapTanpaGelar = p.namaLengkapTanpaGelar || user.namaLengkap;
  }
  p.namaSesuaiKtp = s('nama_sesuai_ktp') || p.namaSesuaiKtp || '';
  p.gelarDepan = s('gelar_depan') || p.gelarDepan || '';
  p.gelarBelakang = s('gelar_belakang') || p.gelarBelakang || '';
  p.nik = s('nik').replace(/\D/g, '') || p.nik || '';
  p.fotoKtpUrl = s('foto_ktp_url') || p.fotoKtpUrl || '';
  p.fotoWajahUrl = s('foto_wajah_url') || p.fotoWajahUrl || '';
  p.alumni = s('alumni') || p.alumni || p.almamater || '';
  p.almamater = p.alumni;
  p.tahunDiutus = s('tahun_diutus') || p.tahunDiutus || p.tahunTugasMulai || '';
  p.tahunTugasMulai = p.tahunDiutus;
  p.tanggalTibaTugas = s('tanggal_tiba_tugas') || p.tanggalTibaTugas || '';
  p.pendidikanTerakhir = s('pendidikan_terakhir') || p.pendidikanTerakhir || '';
  p.tempatLahir = s('tempat_lahir') || p.tempatLahir || '';
  p.tanggalLahir = s('tanggal_lahir') || p.tanggalLahir || '';
  p.domisiliProvId = s('domisili_prov_id') || p.domisiliProvId || '';
  p.domisiliProvinsi = s('domisili_prov') || p.domisiliProvinsi || '';
  p.domisiliKabId = s('domisili_kabkota_id') || p.domisiliKabId || '';
  p.domisiliKabupaten = s('domisili_kabkota') || p.domisiliKabupaten || '';
  p.domisiliKecId = s('domisili_kec_id') || p.domisiliKecId || '';
  p.domisiliKecamatan = s('domisili_kec') || p.domisiliKecamatan || '';
  p.domisiliKelId = s('domisili_desakel_id') || p.domisiliKelId || '';
  p.domisiliKelurahan = s('domisili_desakel') || p.domisiliKelurahan || '';
  var domParts = [p.domisiliKelurahan, p.domisiliKecamatan, p.domisiliKabupaten, p.domisiliProvinsi].filter(Boolean);
  if (domParts.length > 0) p.alamatDomisili = domParts.join(', ');
  p.asalProvId = s('asal_prov_id') || p.asalProvId || '';
  p.asalProvinsi = s('asal_prov') || p.asalProvinsi || '';
  p.asalKabId = s('asal_kabkota_id') || p.asalKabId || '';
  p.asalKabupaten = s('asal_kabkota') || p.asalKabupaten || '';
  p.asalKecId = s('asal_kec_id') || p.asalKecId || '';
  p.asalKecamatan = s('asal_kec') || p.asalKecamatan || '';
  p.asalKelId = s('asal_desakel_id') || p.asalKelId || '';
  p.asalKelurahan = s('asal_desakel') || p.asalKelurahan || '';
  p.jenisBpjs = s('jenis_bpjs') || p.jenisBpjs || '';
  p.namaAyahKandung = s('nama_ayah_kandung') || p.namaAyahKandung || '';
  p.namaIbuKandung = s('nama_ibu_kandung') || p.namaIbuKandung || '';
  p.statusPernikahan = s('status_pernikahan') || p.statusPernikahan || 'BELUM MENIKAH';

  var istriList = [];
  for (var idx = 1; idx <= 4; idx++) {
    var iNama = s('istri_' + idx + '_nama');
    var iWa = s('istri_' + idx + '_wa');
    var iNik = s('istri_' + idx + '_nik').replace(/\D/g, '');
    var iTgl = s('istri_' + idx + '_tgl_lahir');
    var iAnak = Number(pr['istri_' + idx + '_anak'] || 0) || 0;
    if (iNama || iWa || iNik || iTgl || iAnak > 0) {
      istriList.push({
        nama: iNama,
        wa: iWa ? normalizeWhatsApp_(iWa) : '',
        nik: iNik,
        tglLahir: iTgl,
        anak: iAnak
      });
    }
  }
  p.istriList = istriList;
  p.jumlahIstri = Number(pr.jumlah_istri || 0) || istriList.length;
  p.jumlahAnak = Number(pr.jumlah_anak || 0) || 0;
  p.jumlahTanggungan = p.jumlahIstri + p.jumlahAnak;
  p.marhalah = s('marhalah') || p.marhalah || '';
  p.namaMurabbi = s('nama_murabbi') || p.namaMurabbi || '';
  p.waMurabbi = s('wa_murabbi') ? normalizeWhatsApp_(s('wa_murabbi')) : (p.waMurabbi || '');
  p.namaPimpinan = s('nama_pimpinan') || p.namaPimpinan || '';
  p.jabatanPimpinan = s('jabatan_pimpinan') || p.jabatanPimpinan || '';
  p.waPimpinan = s('wa_pimpinan') ? normalizeWhatsApp_(s('wa_pimpinan')) : (p.waPimpinan || '');
  p.rekeningBerkahMobile = s('rekening_berkah_mobile').replace(/\D/g, '') || p.rekeningBerkahMobile || '';
  p.namaBank = s('nama_bank') || p.namaBank || '';
  p.namaBankLainnya = s('nama_bank_lainnya') || p.namaBankLainnya || '';
  p.nomorRekening = s('nomor_rekening').replace(/\D/g, '') || p.nomorRekening || '';
  p.namaPemilik = s('nama_pemilik') || p.namaPemilik || '';
}

var DEFAULT_DOCUMENT_CATEGORIES_ = [
  { id: 'CAT-1', nama: 'SK & Regulasi', deskripsi: 'Surat keputusan, pedoman, dan regulasi resmi.', urutan: 1 },
  { id: 'CAT-2', nama: 'Panduan Pelaporan', deskripsi: 'Tata cara pengisian dan verifikasi laporan kinerja.', urutan: 2 },
  { id: 'CAT-3', nama: 'SOP Kafalah', deskripsi: 'Ketentuan, jadwal, dan alur penyaluran kafalah.', urutan: 3 },
  { id: 'CAT-4', nama: 'Formulir', deskripsi: 'Template formulir dan format administrasi.', urutan: 4 },
  { id: 'CAT-5', nama: 'Kurikulum Dakwah', deskripsi: 'Materi tarbiah, dakwah, dan pembinaan.', urutan: 5 }
];

function readInformasiPublikForApp_(includeOgDataUrl) {
  var rows = readSheetObjects_('InformasiPublik');
  var docs = [];
  var docCategories = [];
  var contacts = [];
  var customUnits = [];
  var landingPhotos = [];
  var landingPhotosConfig = { mode: 'sequential', intervalSec: 5 };
  var branding = null;

  rows.forEach(function(r) {
    var tipe = String(r.tipe || '').toUpperCase();
    if (tipe === 'DOKUMEN') {
      docs.push({
        id: String(r.id || ''),
        judul: String(r.judulAtauNama || ''),
        kategori: String(r.kategoriAtauJabatan || 'Panduan Pelaporan'),
        deskripsi: String(r.deskripsiAtauDivisi || ''),
        nomorDokumen: String(r.nomorAtauWa || ''),
        visibility: String(r.visibilityAtauJam || 'Internal Dai & Daiyah'),
        fileUrl: String(r.fileUrlAtauCakupan || ''),
        formatFile: String(r.formatFile || 'PDF'),
        ukuranFile: String(r.ukuranFile || ''),
        updatedAt: formatDateIso_(r.updatedAt),
        diunggahOleh: String(r.publikAtauPengunggah || '')
      });
    } else if (tipe === 'KATEGORI_DOKUMEN') {
      var catNama = String(r.judulAtauNama || '').trim();
      if (catNama) {
        docCategories.push({
          id: String(r.id || ('CAT-' + (docCategories.length + 1))),
          nama: catNama,
          deskripsi: String(r.deskripsiAtauDivisi || '').trim(),
          urutan: Number(r.nomorAtauWa) || (docCategories.length + 1)
        });
      }
    } else if (tipe === 'NARAHUBUNG') {
      var divisiOrCat = String(r.deskripsiAtauDivisi || '').trim() || 'Umum';
      var parsedUrutan = Number(r.formatFile) || 0;
      var parsedUrutanKat = Number(r.ukuranFile) || 0;
      contacts.push({
        id: String(r.id || ''),
        nama: String(r.judulAtauNama || ''),
        kategori: divisiOrCat,
        jabatan: String(r.kategoriAtauJabatan || ''),
        divisi: divisiOrCat,
        whatsapp: normalizeWhatsApp_(r.nomorAtauWa || ''),
        jamLayanan: String(r.visibilityAtauJam || ''),
        cakupan: String(r.fileUrlAtauCakupan || 'Publik & Umum'),
        publik: String(r.publikAtauPengunggah).toLowerCase() !== 'false',
        urutan: parsedUrutan > 0 ? parsedUrutan : (contacts.length + 1),
        urutanKategori: parsedUrutanKat > 0 ? parsedUrutanKat : 99
      });
    } else if (tipe === 'LANDING_PHOTO') {
      var photoUrl = String(r.fileUrlAtauCakupan || '').trim();
      if (photoUrl) {
        landingPhotos.push({
          id: String(r.id || ('LPH-' + (landingPhotos.length + 1))),
          url: photoUrl,
          caption: String(r.judulAtauNama || '').trim(),
          active: String(r.visibilityAtauJam || 'true').toLowerCase() !== 'false',
          urutan: Number(r.formatFile) || (landingPhotos.length + 1),
          uploadedBy: String(r.publikAtauPengunggah || '').trim(),
          uploadedAt: formatDateIso_(r.updatedAt)
        });
      }
    } else if (tipe === 'LANDING_PHOTO_CONFIG') {
      try {
        var parsedCfg = JSON.parse(String(r.deskripsiAtauDivisi || '{}'));
        if (parsedCfg && typeof parsedCfg === 'object') {
          landingPhotosConfig = {
            mode: parsedCfg.mode === 'random' ? 'random' : 'sequential',
            intervalSec: Math.max(3, Math.min(30, Number(parsedCfg.intervalSec) || 5)),
            updatedAt: String(parsedCfg.updatedAt || formatDateIso_(r.updatedAt) || ''),
            updatedBy: String(parsedCfg.updatedBy || '')
          };
        }
      } catch (eLpc) {}
    } else if (tipe === 'UNIT') {
      var kode = String(r.kategoriAtauJabatan || '').trim();
      var unit = String(r.judulAtauNama || '').trim();
      if (kode && unit) customUnits.push({ kode: kode, unit: unit });
    } else if (tipe === 'BRANDING') {
      try {
        var parsedBranding = JSON.parse(String(r.deskripsiAtauDivisi || '{}'));
        if (!includeOgDataUrl && parsedBranding && parsedBranding.ogImageDataUrl) {
          parsedBranding = Object.assign({}, parsedBranding, { ogImageDataUrl: '' });
        }
        branding = parsedBranding;
      } catch (e) {}
    }
  });

  // Fallback baca sheet lama Dokumen / Narahubung / Unit jika belum migrasi
  if (docs.length === 0) {
    var oldDocs = readSheetObjects_('Dokumen', false);
    if (oldDocs.length > 0) docs = oldDocs;
  }
  if (contacts.length === 0) {
    var oldContacts = readSheetObjects_('Narahubung', false);
    if (oldContacts.length > 0) contacts = oldContacts;
  }
  if (customUnits.length === 0) {
    var oldUnits = readSheetObjects_('Unit', false);
    oldUnits.forEach(function(u) {
      var k = String(u.Kode || u.kode || '').trim();
      var n = String(u.Unit || u.unit || '').trim();
      if (k && n) customUnits.push({ kode: k, unit: n });
    });
  }
  if (customUnits.length === 0) {
    customUnits = OFFICIAL_UNITS_SEED.map(function(pair) {
      return { kode: pair[0], unit: pair[1] };
    });
  }
  if (docCategories.length === 0) {
    docCategories = DEFAULT_DOCUMENT_CATEGORIES_.map(function(c) {
      return Object.assign({}, c);
    });
  } else {
    docCategories.sort(function(a, b) {
      return (Number(a.urutan) || 0) - (Number(b.urutan) || 0);
    });
  }

  contacts.sort(function(a, b) {
    var ca = Number(a.urutanKategori) || 9999;
    var cb = Number(b.urutanKategori) || 9999;
    if (ca !== cb) return ca - cb;
    var ua = Number(a.urutan) || 9999;
    var ub = Number(b.urutan) || 9999;
    return ua - ub;
  });

  landingPhotos.sort(function(a, b) {
    return (Number(a.urutan) || 0) - (Number(b.urutan) || 0);
  });

  return {
    documents: docs,
    documentCategories: docCategories,
    contacts: contacts,
    landingPhotos: landingPhotos,
    landingPhotosConfig: landingPhotosConfig,
    units: customUnits,
    branding: branding
  };
}

function formatBytesReadable_(bytesLen) {
  var n = Number(bytesLen) || 0;
  if (n <= 0) return '';
  if (n < 1024) return n + ' B';
  if (n < 1024 * 1024) return (n / 1024).toFixed(1).replace('.', ',') + ' KB';
  return (n / (1024 * 1024)).toFixed(2).replace('.', ',') + ' MB';
}

function saveDocumentWithFile_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var p = payload || {};
    var doc = Object.assign({}, p.document || p);
    var fileData = p.fileData || null;
    var actorRole = String(p.actorRole || doc.diunggahOlehRole || '').toLowerCase();
    var actorName = String(p.actorName || doc.diunggahOleh || 'Admin').trim();
    var actorId = String(p.actorId || 'ADMIN').trim();

    if (!doc.id) doc.id = 'DOC-' + String(Date.now());
    doc.judul = String(doc.judul || '').trim();
    if (!doc.judul) return { ok: false, error: 'Judul dokumen wajib diisi.' };
    doc.kategori = String(doc.kategori || '').trim() || 'Panduan Pelaporan';

    // Penegakan aturan visibilitas berdasarkan peran pengunggah
    if (actorRole === 'admin') {
      doc.visibility = 'Khusus Dai';
    } else if (actorRole === 'admin_muslimah') {
      doc.visibility = 'Khusus Daiyah';
    } else {
      var allowedVis = ['Publik', 'Internal Dai & Daiyah', 'Khusus Dai', 'Khusus Daiyah', 'Khusus Admin'];
      if (allowedVis.indexOf(String(doc.visibility || '')) === -1) {
        doc.visibility = 'Internal Dai & Daiyah';
      }
    }

    // Jika ada berkas unggahan (hanya PDF, JPG, atau PNG)
    if (fileData && fileData.base64) {
      var rawB64 = String(fileData.base64 || '');
      var mimeType = String(fileData.mimeType || '').toLowerCase();
      var origName = String(fileData.name || 'dokumen').trim();
      var match = rawB64.match(/^data:([^;]+);base64,(.+)$/);
      if (match) {
        mimeType = String(match[1] || mimeType).toLowerCase();
        rawB64 = match[2];
      }

      var lowerName = origName.toLowerCase();
      var detectedFormat = '';
      var ext = '';
      if (mimeType === 'application/pdf' || /\.pdf$/.test(lowerName)) {
        detectedFormat = 'PDF';
        ext = '.pdf';
        mimeType = 'application/pdf';
      } else if (mimeType === 'image/png' || /\.png$/.test(lowerName)) {
        detectedFormat = 'PNG';
        ext = '.png';
        mimeType = 'image/png';
      } else if (mimeType === 'image/jpeg' || mimeType === 'image/jpg' || /\.(jpe?g)$/.test(lowerName)) {
        detectedFormat = 'JPG';
        ext = '.jpg';
        mimeType = 'image/jpeg';
      } else {
        return { ok: false, error: 'Format file tidak didukung. Hanya diperbolehkan PDF, JPG, PNG, atau Link.' };
      }

      var bytes = Utilities.base64Decode(rawB64);
      var targetFolderId = getDriveFolderIdByKey_('dokumen_resmi', getDriveFolderIdByKey_('draf', DEFAULT_DRAF_FOLDER_ID));
      var folder = DriveApp.getFolderById(targetFolderId);
      var safeCat = doc.kategori.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 40);
      var safeTitle = doc.judul.replace(/[\\/:*?"<>|]/g, '').trim().slice(0, 80);
      var stamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');
      var fileName = 'DOKUMEN - ' + safeCat + ' - ' + safeTitle + ' - ' + stamp + ext;
      var created = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName));
      try {
        created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (eShare) {}

      doc.fileUrl = 'https://drive.google.com/file/d/' + created.getId() + '/view?usp=drivesdk';
      doc.formatFile = detectedFormat;
      doc.ukuranFile = formatBytesReadable_(bytes.length);
    } else {
      var fmt = String(doc.formatFile || 'LINK').toUpperCase();
      if (fmt !== 'PDF' && fmt !== 'JPG' && fmt !== 'PNG' && fmt !== 'LINK') {
        fmt = 'LINK';
      }
      doc.formatFile = fmt;
      doc.fileUrl = String(doc.fileUrl || '').trim();
      if (!doc.fileUrl) return { ok: false, error: 'Tautan atau berkas dokumen wajib diisi.' };
      if (fmt === 'LINK' && !doc.ukuranFile) {
        doc.ukuranFile = 'Tautan Web';
      }
    }

    doc.updatedAt = todayWita_();
    doc.diunggahOleh = actorName;
    var saveRes = upsertInformasiPublik_('DOKUMEN', doc);

    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: actorRole || 'admin',
      module: 'Dokumen',
      action: 'SIMPAN',
      targetId: doc.id,
      summary: 'Simpan dokumen "' + doc.judul + '" [' + doc.kategori + ' · ' + doc.formatFile + ' · ' + doc.visibility + ']',
      status: saveRes.ok ? 'BERHASIL' : 'GAGAL'
    });

    return { ok: true, document: doc, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan dokumen: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteDocument_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var docId = String((payload && (payload.id || payload.docId)) || '').trim();
    if (!docId) return { ok: false, error: 'ID dokumen wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.id;
    var tipeCol = hm.map.tipe;
    var deletedTitle = docId;
    var found = false;
    if (sheet.getLastRow() >= 2 && idCol !== undefined && tipeCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (
          String(vals[i][tipeCol] || '').toUpperCase() === 'DOKUMEN' &&
          String(vals[i][idCol] || '').trim() === docId
        ) {
          if (hm.map.judulAtauNama !== undefined) {
            deletedTitle = String(vals[i][hm.map.judulAtauNama] || docId);
          }
          sheet.deleteRow(i + 2);
          found = true;
          break;
        }
      }
    }
    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'admin'),
      module: 'Dokumen',
      action: 'HAPUS',
      targetId: docId,
      summary: 'Menghapus dokumen "' + deletedTitle + '"',
      status: found ? 'BERHASIL' : 'GAGAL'
    });
    return { ok: true, deletedId: docId, found: found };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus dokumen: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveDocumentCategories_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var rawList = (payload && Array.isArray(payload.categories)) ? payload.categories : [];
    var renamedMap = (payload && payload.renamedMap && typeof payload.renamedMap === 'object') ? payload.renamedMap : {};
    var cleanList = [];
    var seenNames = {};
    rawList.forEach(function(item, idx) {
      var nama = String((item && item.nama) || '').trim();
      if (!nama) return;
      var lower = nama.toLowerCase();
      if (seenNames[lower]) return;
      seenNames[lower] = true;
      cleanList.push({
        id: String((item && item.id) || ('CAT-' + (idx + 1) + '-' + Date.now().toString().slice(-4))),
        nama: nama,
        deskripsi: String((item && item.deskripsi) || '').trim(),
        urutan: cleanList.length + 1
      });
    });

    if (cleanList.length === 0) {
      return { ok: false, error: 'Minimal harus ada 1 kategori dokumen.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var tipeCol = hm.map.tipe;
    var catCol = hm.map.kategoriAtauJabatan;

    // Hapus baris KATEGORI_DOKUMEN lama dan perbarui nama kategori pada DOKUMEN jika ada rename
    if (sheet.getLastRow() >= 2 && tipeCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        var rowTipe = String(vals[i][tipeCol] || '').toUpperCase();
        if (rowTipe === 'KATEGORI_DOKUMEN') {
          sheet.deleteRow(i + 2);
        } else if (rowTipe === 'DOKUMEN' && catCol !== undefined) {
          var curCat = String(vals[i][catCol] || '').trim();
          if (curCat && renamedMap[curCat]) {
            sheet.getRange(i + 2, catCol + 1).setValue(String(renamedMap[curCat]));
          }
        }
      }
    }

    var today = todayWita_();
    cleanList.forEach(function(cat) {
      writeRowByHeaderMap_(sheet, hm, -1, {
        id: cat.id,
        tipe: 'KATEGORI_DOKUMEN',
        judulAtauNama: cat.nama,
        kategoriAtauJabatan: 'Kategori Dokumen',
        deskripsiAtauDivisi: cat.deskripsi,
        nomorAtauWa: String(cat.urutan),
        visibilityAtauJam: '',
        fileUrlAtauCakupan: '',
        formatFile: '',
        ukuranFile: '',
        updatedAt: today,
        publikAtauPengunggah: 'true'
      });
    });

    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'admin'),
      module: 'Dokumen',
      action: 'EDIT',
      targetId: 'KATEGORI_DOKUMEN',
      summary: 'Memperbarui ' + cleanList.length + ' kategori dokumen beserta urutannya',
      status: 'BERHASIL'
    });

    return { ok: true, categories: cleanList, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan kategori dokumen: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function upsertInformasiPublik_(tipe, payload) {
  if (tipe === 'DOKUMEN') {
    return upsertById_('InformasiPublik', 'id', {
      id: payload.id,
      tipe: 'DOKUMEN',
      judulAtauNama: payload.judul || '',
      kategoriAtauJabatan: payload.kategori || 'Panduan Pelaporan',
      deskripsiAtauDivisi: payload.deskripsi || '',
      nomorAtauWa: payload.nomorDokumen || '',
      visibilityAtauJam: payload.visibility || 'Internal Dai & Daiyah',
      fileUrlAtauCakupan: payload.fileUrl || '',
      formatFile: payload.formatFile || 'PDF',
      ukuranFile: payload.ukuranFile || '',
      updatedAt: payload.updatedAt || todayWita_(),
      publikAtauPengunggah: payload.diunggahOleh || ''
    });
  }
  if (tipe === 'BRANDING') {
    var mergedBranding = Object.assign({}, payload || {});
    if (!mergedBranding.ogImageDataUrl && !mergedBranding.clearOgImage) {
      var currentPub = readInformasiPublikForApp_(true);
      if (currentPub && currentPub.branding && currentPub.branding.ogImageDataUrl) {
        mergedBranding.ogImageDataUrl = currentPub.branding.ogImageDataUrl;
      }
    }
    delete mergedBranding.clearOgImage;
    return upsertById_('InformasiPublik', 'id', {
      id: 'APP_BRANDING',
      tipe: 'BRANDING',
      judulAtauNama: String(mergedBranding.appName || 'SAPADAI'),
      kategoriAtauJabatan: String(mergedBranding.appShortName || 'SAPADAI'),
      deskripsiAtauDivisi: JSON.stringify(mergedBranding),
      nomorAtauWa: '',
      visibilityAtauJam: String(mergedBranding.themeColor || '#016a5c'),
      fileUrlAtauCakupan: String(mergedBranding.ogImagePublicUrl || ''),
      formatFile: 'JSON',
      ukuranFile: '',
      updatedAt: todayWita_(),
      publikAtauPengunggah: 'true'
    });
  }
  if (tipe === 'UNIT') {
    var unitName = String(payload.unit || '').trim();
    var kode = String(payload.kode || '').trim();
    if (!kode || !unitName) return { ok: false, error: 'Kode dan Nama Unit wajib diisi' };
    return upsertById_('InformasiPublik', 'id', {
      id: 'UNIT-' + unitName.toUpperCase().replace(/[^A-Z0-9]+/g, '_'),
      tipe: 'UNIT',
      judulAtauNama: unitName,
      kategoriAtauJabatan: kode,
      deskripsiAtauDivisi: 'Master Unit Penempatan',
      nomorAtauWa: '',
      visibilityAtauJam: '',
      fileUrlAtauCakupan: '',
      formatFile: '',
      ukuranFile: '',
      updatedAt: todayWita_(),
      publikAtauPengunggah: 'true'
    });
  }
  var contactCat = String(payload.kategori || payload.divisi || 'Umum').trim() || 'Umum';
  return upsertById_('InformasiPublik', 'id', {
    id: payload.id,
    tipe: 'NARAHUBUNG',
    judulAtauNama: payload.nama || '',
    kategoriAtauJabatan: payload.jabatan || '',
    deskripsiAtauDivisi: contactCat,
    nomorAtauWa: asSheetTextPhone_(payload.whatsapp || ''),
    visibilityAtauJam: payload.jamLayanan || '',
    fileUrlAtauCakupan: payload.cakupan || 'Publik & Umum',
    formatFile: payload.urutan ? String(payload.urutan) : '',
    ukuranFile: payload.urutanKategori ? String(payload.urutanKategori) : '',
    updatedAt: todayWita_(),
    publikAtauPengunggah: payload.publik === false ? 'false' : 'true'
  });
}

function deleteContact_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var contactId = String((payload && (payload.id || payload.contactId)) || '').trim();
    if (!contactId) return { ok: false, error: 'ID narahubung wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.id;
    var tipeCol = hm.map.tipe;
    var deletedName = contactId;
    var found = false;
    if (sheet.getLastRow() >= 2 && idCol !== undefined && tipeCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (
          String(vals[i][tipeCol] || '').toUpperCase() === 'NARAHUBUNG' &&
          String(vals[i][idCol] || '').trim() === contactId
        ) {
          if (hm.map.judulAtauNama !== undefined) {
            deletedName = String(vals[i][hm.map.judulAtauNama] || contactId);
          }
          sheet.deleteRow(i + 2);
          found = true;
          break;
        }
      }
    }
    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'admin'),
      module: 'Narahubung',
      action: 'HAPUS',
      targetId: contactId,
      summary: 'Menghapus narahubung "' + deletedName + '"',
      status: found ? 'BERHASIL' : 'GAGAL'
    });
    return { ok: true, deletedId: contactId, found: found };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus narahubung: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveContactsOrder_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var items = (payload && Array.isArray(payload.contacts)) ? payload.contacts : [];
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.id;
    var tipeCol = hm.map.tipe;
    if (sheet.getLastRow() < 2 || idCol === undefined || tipeCol === undefined) {
      return { ok: true, updated: 0 };
    }

    var mapById = {};
    items.forEach(function(item) {
      if (item && item.id) mapById[String(item.id).trim()] = item;
    });

    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
    var updatedCount = 0;
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][tipeCol] || '').toUpperCase() !== 'NARAHUBUNG') continue;
      var rid = String(vals[i][idCol] || '').trim();
      var patch = mapById[rid];
      if (!patch) continue;
      if (hm.map.formatFile !== undefined && patch.urutan !== undefined) {
        vals[i][hm.map.formatFile] = String(patch.urutan);
      }
      if (hm.map.ukuranFile !== undefined && patch.urutanKategori !== undefined) {
        vals[i][hm.map.ukuranFile] = String(patch.urutanKategori);
      }
      if (hm.map.deskripsiAtauDivisi !== undefined && (patch.kategori || patch.divisi)) {
        vals[i][hm.map.deskripsiAtauDivisi] = String(patch.kategori || patch.divisi);
      }
      updatedCount++;
    }
    if (updatedCount > 0) {
      sheet.getRange(2, 1, vals.length, hm.headers.length).setValues(vals);
    }
    return { ok: true, updated: updatedCount, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan urutan narahubung: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveLandingPhoto_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(30000);
  try {
    var p = payload || {};
    var rawB64 = String(p.base64 || '').trim();
    if (!rawB64) return { ok: false, error: 'Berkas foto wajib diunggah.' };

    var mimeType = 'image/jpeg';
    var match = rawB64.match(/^data:([^;]+);base64,(.+)$/);
    if (match) {
      mimeType = String(match[1] || 'image/jpeg').toLowerCase();
      rawB64 = match[2];
    }
    var ext = mimeType.indexOf('png') !== -1 ? '.png' : '.jpg';
    var bytes = Utilities.base64Decode(rawB64);

    var targetFolderId = getDriveFolderIdByKey_(
      'dokumen_resmi',
      getDriveFolderIdByKey_('draf', DEFAULT_DRAF_FOLDER_ID)
    );
    var folder = DriveApp.getFolderById(targetFolderId);
    var stamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');
    var fileName = 'LANDING_PHOTO_' + stamp + ext;
    var created = folder.createFile(Utilities.newBlob(bytes, mimeType, fileName));
    try {
      created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (eShare) {}

    var photoUrl = 'https://drive.google.com/uc?export=view&id=' + created.getId();
    var existingPub = readInformasiPublikForApp_(false);
    var nextOrder = (existingPub.landingPhotos ? existingPub.landingPhotos.length : 0) + 1;
    var photoId = String(p.id || '').trim() || ('LPH-' + String(Date.now()));
    var actorName = String(p.actorName || 'Pengelola').trim();
    var today = todayWita_();

    var photoObj = {
      id: photoId,
      url: photoUrl,
      caption: String(p.caption || '').trim(),
      active: p.active !== false,
      urutan: nextOrder,
      uploadedBy: actorName,
      uploadedAt: today
    };

    upsertById_('InformasiPublik', 'id', {
      id: photoObj.id,
      tipe: 'LANDING_PHOTO',
      judulAtauNama: photoObj.caption,
      kategoriAtauJabatan: 'Foto Landing Page',
      deskripsiAtauDivisi: '',
      nomorAtauWa: '',
      visibilityAtauJam: photoObj.active ? 'true' : 'false',
      fileUrlAtauCakupan: photoObj.url,
      formatFile: String(photoObj.urutan),
      ukuranFile: formatBytesReadable_(bytes.length),
      updatedAt: today,
      publikAtauPengunggah: actorName
    });

    logActivity_({
      actorId: String(p.actorId || 'ADMIN'),
      actorName: actorName,
      actorRole: String(p.actorRole || 'admin'),
      module: 'Foto Landing Page',
      action: 'SIMPAN',
      targetId: photoObj.id,
      summary: 'Mengunggah foto Landing Page' + (photoObj.caption ? ' ("' + photoObj.caption + '")' : ''),
      status: 'BERHASIL'
    });

    return { ok: true, photo: photoObj, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal mengunggah foto Landing Page: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function updateLandingPhotosBatch_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var items = (payload && Array.isArray(payload.photos)) ? payload.photos : [];
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.id;
    var tipeCol = hm.map.tipe;
    if (sheet.getLastRow() < 2 || idCol === undefined || tipeCol === undefined) {
      return { ok: true, updated: 0 };
    }

    var mapById = {};
    items.forEach(function(item, idx) {
      if (item && item.id) {
        mapById[String(item.id).trim()] = {
          caption: String(item.caption || '').trim(),
          active: item.active !== false,
          urutan: Number(item.urutan) || (idx + 1)
        };
      }
    });

    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
    var updatedCount = 0;
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][tipeCol] || '').toUpperCase() !== 'LANDING_PHOTO') continue;
      var rid = String(vals[i][idCol] || '').trim();
      var patch = mapById[rid];
      if (!patch) continue;
      if (hm.map.judulAtauNama !== undefined) {
        vals[i][hm.map.judulAtauNama] = patch.caption;
      }
      if (hm.map.visibilityAtauJam !== undefined) {
        vals[i][hm.map.visibilityAtauJam] = patch.active ? 'true' : 'false';
      }
      if (hm.map.formatFile !== undefined) {
        vals[i][hm.map.formatFile] = String(patch.urutan);
      }
      updatedCount++;
    }
    if (updatedCount > 0) {
      sheet.getRange(2, 1, vals.length, hm.headers.length).setValues(vals);
    }
    return { ok: true, updated: updatedCount, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal memperbarui daftar foto Landing Page: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteLandingPhoto_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var photoId = String((payload && (payload.id || payload.photoId)) || '').trim();
    if (!photoId) return { ok: false, error: 'ID foto wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.id;
    var tipeCol = hm.map.tipe;
    var found = false;
    if (sheet.getLastRow() >= 2 && idCol !== undefined && tipeCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (
          String(vals[i][tipeCol] || '').toUpperCase() === 'LANDING_PHOTO' &&
          String(vals[i][idCol] || '').trim() === photoId
        ) {
          sheet.deleteRow(i + 2);
          found = true;
          break;
        }
      }
    }
    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'admin'),
      module: 'Foto Landing Page',
      action: 'HAPUS',
      targetId: photoId,
      summary: 'Menghapus foto Landing Page (' + photoId + ')',
      status: found ? 'BERHASIL' : 'GAGAL'
    });
    return { ok: true, deletedId: photoId, found: found };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus foto Landing Page: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveLandingPhotosConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var p = payload || {};
    var cfg = {
      mode: p.mode === 'random' ? 'random' : 'sequential',
      intervalSec: Math.max(3, Math.min(30, Number(p.intervalSec) || 5)),
      updatedAt: todayWita_(),
      updatedBy: String(p.actorName || p.updatedBy || 'Pengelola').trim()
    };
    upsertById_('InformasiPublik', 'id', {
      id: 'LANDING_PHOTO_CONFIG',
      tipe: 'LANDING_PHOTO_CONFIG',
      judulAtauNama: 'Pengaturan Slideshow Landing Page',
      kategoriAtauJabatan: cfg.mode,
      deskripsiAtauDivisi: JSON.stringify(cfg),
      nomorAtauWa: String(cfg.intervalSec),
      visibilityAtauJam: 'true',
      fileUrlAtauCakupan: '',
      formatFile: 'JSON',
      ukuranFile: '',
      updatedAt: cfg.updatedAt,
      publikAtauPengunggah: cfg.updatedBy
    });
    return { ok: true, config: cfg, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan foto Landing Page: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function parseMonthSortValue_(bulanStr) {
  var s = String(bulanStr || '').trim().toLowerCase();
  if (!s) return 0;
  var months = {
    januari: 1, januari_: 1, jan: 1,
    februari: 2, pebruari: 2, feb: 2,
    maret: 3, mar: 3,
    april: 4, apr: 4,
    mei: 5,
    juni: 6, jun: 6,
    juli: 7, jul: 7,
    agustus: 8, agu: 8, agt: 8,
    september: 9, sep: 9, sept: 9,
    oktober: 10, okt: 10,
    november: 11, nopember: 11, nov: 11,
    desember: 12, des: 12
  };
  var yMatch = s.match(/(20\d{2})/);
  var year = yMatch ? Number(yMatch[1]) : 0;
  var month = 0;
  Object.keys(months).forEach(function(k) {
    if (!month && s.indexOf(k) !== -1) month = months[k];
  });
  if (!month) {
    var ym = s.match(/(20\d{2})[-/](\d{1,2})/);
    if (ym) {
      year = Number(ym[1]);
      month = Number(ym[2]);
    }
  }
  return year * 100 + month;
}

function parseKinerjaTimestampMs_(tsStr) {
  var s = String(tsStr || '').trim();
  if (!s) return 0;
  var m = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\s,]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/);
  if (m) {
    return new Date(
      Number(m[3]),
      Number(m[2]) - 1,
      Number(m[1]),
      Number(m[4] || 0),
      Number(m[5] || 0),
      Number(m[6] || 0)
    ).getTime();
  }
  var parsed = Date.parse(s);
  return isNaN(parsed) ? 0 : parsed;
}

function getCanonicalKaryaUnggulanDefs_() {
  return [
    { key: 'a1_jml', kode: 'A1', label: "Pengajar Al-Qur'an", satuan: 'Orang', nominalRp: 100000, aktif: true },
    { key: 'a2_jml', kode: 'A2', label: 'Murabbi / Pra Murabbi', satuan: 'Orang', nominalRp: 150000, aktif: true },
    { key: 'a3_jml', kode: 'A3', label: 'Pengurus / Pra Pengurus', satuan: 'Orang', nominalRp: 200000, aktif: true },
    { key: 'a4_jml', kode: 'A4', label: 'Camaba STIBA', satuan: 'Orang', nominalRp: 150000, aktif: true },
    { key: 'a5_jml', kode: 'A5', label: 'Camaba Sekolah Dai', satuan: 'Orang', nominalRp: 100000, aktif: true }
  ];
}

function canonicalizeKaryaUnggulanList_(list) {
  var canonical = getCanonicalKaryaUnggulanDefs_();
  var legacyLabelMap = {
    "mencetak pengajar al-qur'an": true,
    'mencetak pengajar al-quran': true,
    'mencetak murabbi': true,
    "mencetak dai / da'iyah": true,
    'mencetak dai / daiyah': true,
    'membuka halaqah tarbiyah baru': true,
    'merekrut camaba stiba / sekolah dai': true
  };
  var byKey = {};
  if (Array.isArray(list)) {
    list.forEach(function(item) {
      if (item && item.key) byKey[String(item.key)] = item;
    });
  }
  return canonical.map(function(def) {
    var existing = byKey[def.key];
    if (!existing) return Object.assign({}, def);
    var rawLabel = String(existing.label || '').trim();
    var isLegacy = !rawLabel || legacyLabelMap[rawLabel.toLowerCase()];
    var rawSatuan = String(existing.satuan || '').trim();
    var fixedSatuan = (isLegacy || (def.key === 'a4_jml' && rawSatuan.toLowerCase() === 'halaqah'))
      ? def.satuan
      : (rawSatuan || def.satuan);
    return {
      key: def.key,
      kode: String(existing.kode || def.kode),
      label: isLegacy ? def.label : rawLabel,
      satuan: fixedSatuan,
      nominalRp: existing.nominalRp !== undefined && !isNaN(Number(existing.nominalRp))
        ? Math.max(0, Math.round(Number(existing.nominalRp)))
        : def.nominalRp,
      aktif: existing.aktif !== undefined ? Boolean(existing.aktif) : def.aktif
    };
  });
}

function computePublicLandingStats_(usersOptional) {
  var users = Array.isArray(usersOptional) ? usersOptional : mergeSdmAndPenempatan_({ lite: true });
  var daiAktifTotal = 0;
  var daiAktifIkhwan = 0;
  var daiAktifAkhwat = 0;
  var provSet = {};
  var kabSet = {};
  var ignoredWilayah = { '': true, '-': true, 'pusat': true, 'lainnya': true, 'belum diatur': true, 'belum ditempatkan': true };

  users.forEach(function(u) {
    if (!u) return;
    var r = String(u.role || '').trim().toLowerCase();
    var rolesArr = Array.isArray(u.roles)
      ? u.roles.map(function(x) { return String(x || '').trim().toLowerCase(); })
      : [];
    var isDaiRole = (r === 'dai' || r === 'daiyah' || rolesArr.indexOf('dai') !== -1 || rolesArr.indexOf('daiyah') !== -1);
    if (!isDaiRole) return;
    var status = String(u.statusKeaktifan || '').trim().toLowerCase();
    if (status !== 'aktif') return;

    daiAktifTotal++;
    if (String(u.gender || '').toUpperCase() === 'P' || r === 'daiyah') {
      daiAktifAkhwat++;
    } else {
      daiAktifIkhwan++;
    }

    var provRaw = String(u.provinsiPenempatan || '').trim();
    var provNorm = typeof normalizeProvinceKeyMon_ === 'function'
      ? normalizeProvinceKeyMon_(provRaw)
      : provRaw.toLowerCase();
    if (provNorm && !ignoredWilayah[provNorm]) {
      provSet[provNorm] = true;
    }
    var kabRaw = String(u.kabupatenPenempatan || '').trim();
    var kabNorm = kabRaw.toLowerCase().replace(/\s+/g, ' ');
    if (kabNorm && !ignoredWilayah[kabNorm]) {
      var kabKey = (provNorm && !ignoredWilayah[provNorm] ? provNorm + '::' : '') + kabNorm;
      kabSet[kabKey] = true;
    }
  });

  // Baca sheet Laporan memakai getDisplayValues + getValues agar sel Date Google Sheets tidak rusak
  var monthRowsMap = {};
  var nowYm = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM');
  try {
    var ss = getSpreadsheet_();
    var lapSheet = resolveSheet_(ss, 'Laporan');
    if (lapSheet && lapSheet.getLastRow() >= 2) {
      var hm = getHeaderMap_(lapSheet);
      var range = lapSheet.getRange(2, 1, lapSheet.getLastRow() - 1, hm.headers.length);
      var dispVals = range.getDisplayValues();
      var rawVals = range.getValues();
      var bulanCol = hm.map.bulan_laporan;
      for (var i = 0; i < dispVals.length; i++) {
        var row = {};
        for (var c = 0; c < hm.headers.length; c++) {
          var h = hm.headers[c];
          if (h) row[h] = cleanSheetText_(dispVals[i][c]);
        }
        var uidCheck = String(row.id_pengguna || '').trim();
        if (!uidCheck) continue;
        var rawBulanCell = bulanCol !== undefined ? rawVals[i][bulanCol] : null;
        var ym = normalizeBulanCompare_(row.bulan_laporan, rawBulanCell, row.kode_laporan || row.id_laporan);
        if (!ym || !/^\d{4}-\d{2}$/.test(ym)) continue;
        // Abaikan periode masa depan (bukan bulan berjalan / lampau)
        if (ym > nowYm) continue;
        if (!monthRowsMap[ym]) {
          monthRowsMap[ym] = {
            ym: ym,
            label: formatYmToIndoBulan_(ym),
            rows: []
          };
        }
        monthRowsMap[ym].rows.push({ row: row, rowIndex: i });
      }
    }
  } catch (eLap) {
    monthRowsMap = {};
  }

  var monthBuckets = Object.keys(monthRowsMap).map(function(k) { return monthRowsMap[k]; });
  monthBuckets.sort(function(a, b) {
    if (b.ym !== a.ym) return b.ym.localeCompare(a.ym);
    return b.rows.length - a.rows.length;
  });

  var chosenBucket = monthBuckets.length > 0 ? monthBuckets[0] : null;
  var periodeLaporan = chosenBucket ? chosenBucket.label : '';

  // Deduplikasi: ambil laporan terbaru per id_pengguna pada bulan terpilih
  var latestByUser = {};
  if (chosenBucket) {
    chosenBucket.rows.forEach(function(entry) {
      var row = entry.row;
      var uid = String(row.id_pengguna || '').trim().toUpperCase();
      if (!uid) return;
      var ts = parseKinerjaTimestampMs_(row.timestamp);
      var prev = latestByUser[uid];
      if (!prev || ts > prev.ts || (ts === prev.ts && entry.rowIndex >= prev.rowIndex)) {
        latestByUser[uid] = { ts: ts, rowIndex: entry.rowIndex, row: row };
      }
    });
  }

  var tarbiyahHalaqah = 0;
  var tarbiyahPeserta = 0;
  var tarbiyahAktif = 0;
  var dirosaHalaqah = 0;
  var dirosaPeserta = 0;
  var dirosaAktif = 0;
  var tahsinHalaqah = 0;
  var tahsinPeserta = 0;
  var tahsinAktif = 0;
  var tahsinDirosaHalaqah = 0;
  var tahsinDirosaPeserta = 0;
  var tahsinDirosaAktif = 0;
  var karyaSums = { a1_jml: 0, a2_jml: 0, a3_jml: 0, a4_jml: 0, a5_jml: 0 };

  var userKeys = Object.keys(latestByUser);
  userKeys.forEach(function(uid) {
    var r = latestByUser[uid].row;
    var num = function(v) {
      var s = String(v === undefined || v === null ? '' : v).trim().replace(/,/g, '.').replace(/[^0-9.-]/g, '');
      var n = Number(s);
      return isNaN(n) || n < 0 ? 0 : n;
    };
    tarbiyahHalaqah += num(r.c1_halaqah);
    tarbiyahPeserta += num(r.c1_peserta);
    tarbiyahAktif += num(r.c1_aktif);

    var dHal = num(r.c2_dirosa_halaqah);
    var dPes = num(r.c2_dirosa_peserta);
    var dAkt = num(r.c2_dirosa_aktif);
    var tHal = num(r.c2_tahsin_halaqah);
    var tPes = num(r.c2_tahsin_peserta);
    var tAkt = num(r.c2_tahsin_aktif);
    var totHal = num(r.c2_total_halaqah);
    var totPes = num(r.c2_total_peserta);
    var totAkt = num(r.c2_total_aktif);

    dirosaHalaqah += dHal;
    dirosaPeserta += dPes;
    dirosaAktif += dAkt;
    tahsinHalaqah += tHal;
    tahsinPeserta += tPes;
    tahsinAktif += tAkt;
    tahsinDirosaHalaqah += totHal > 0 ? totHal : (dHal + tHal);
    tahsinDirosaPeserta += totPes > 0 ? totPes : (dPes + tPes);
    tahsinDirosaAktif += totAkt > 0 ? totAkt : (dAkt + tAkt);

    karyaSums.a1_jml += num(r.a1_jml);
    karyaSums.a2_jml += num(r.a2_jml);
    karyaSums.a3_jml += num(r.a3_jml);
    karyaSums.a4_jml += num(r.a4_jml);
    karyaSums.a5_jml += num(r.a5_jml);
  });

  // Gunakan nama & satuan resmi Karya Unggulan sesuai formulir Laporan Kinerja asli (A1-A5)
  var karyaDefs = getCanonicalKaryaUnggulanDefs_();
  var karyaUnggulan = karyaDefs.map(function(def) {
    return {
      key: def.key,
      kode: def.kode,
      label: def.label,
      satuan: def.satuan,
      total: karyaSums[def.key] || 0
    };
  });

  return {
    daiAktifTotal: daiAktifTotal,
    daiAktifIkhwan: daiAktifIkhwan,
    daiAktifAkhwat: daiAktifAkhwat,
    provinsiCount: Object.keys(provSet).length,
    kabupatenCount: Object.keys(kabSet).length,
    periodeLaporan: periodeLaporan,
    jumlahPelaporPeriode: userKeys.length,
    tarbiyahHalaqah: tarbiyahHalaqah,
    tarbiyahPeserta: tarbiyahPeserta,
    tarbiyahAktif: tarbiyahAktif,
    dirosaHalaqah: dirosaHalaqah,
    dirosaPeserta: dirosaPeserta,
    dirosaAktif: dirosaAktif,
    tahsinHalaqah: tahsinHalaqah,
    tahsinPeserta: tahsinPeserta,
    tahsinAktif: tahsinAktif,
    tahsinDirosaHalaqah: tahsinDirosaHalaqah,
    tahsinDirosaPeserta: tahsinDirosaPeserta,
    tahsinDirosaAktif: tahsinDirosaAktif,
    karyaUnggulan: karyaUnggulan,
    updatedAt: todayWita_()
  };
}

function deleteUnit_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var unit = String(payload.unit || '').trim();
    if (!unit) return { ok: false, error: 'Nama Unit wajib diisi' };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'InformasiPublik', SAPADAI_SHEETS.InformasiPublik);
    var hm = getHeaderMap_(sheet);
    var tipeCol = hm.map.tipe;
    var nameCol = hm.map.judulAtauNama;
    if (sheet.getLastRow() >= 2 && tipeCol !== undefined && nameCol !== undefined) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (
          String(vals[i][tipeCol] || '').toUpperCase() === 'UNIT' &&
          String(vals[i][nameCol] || '').trim().toLowerCase() === unit.toLowerCase()
        ) {
          sheet.deleteRow(i + 2);
          return { ok: true, deleted: unit };
        }
      }
    }
    return { ok: true, deleted: '' };
  } finally {
    lock.releaseLock();
  }
}

function upsertSdm_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var user = payload.user || payload || {};
    var newId = String(user.id || '').trim();
    var prevId = String(payload.previousId || newId).trim();
    if (!newId) return { ok: false, error: 'ID Dai/Daiyah wajib diisi' };

    var ss = getSpreadsheet_();
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idCol = sdmHm.map.id;
    var foundRow = -1;
    var rbSdmPrevRow = null;
    if (sdmSheet.getLastRow() >= 2 && idCol !== undefined) {
      var ids = sdmSheet.getRange(2, idCol + 1, sdmSheet.getLastRow() - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        var cur = String(ids[i][0] || '').trim();
        if (cur === prevId || cur === newId) {
          foundRow = i + 2;
          rbSdmPrevRow = {
            key: cur,
            headers: sdmHm.headers.slice(),
            row: serializeRowForRollback_(sdmSheet.getRange(foundRow, 1, 1, sdmHm.headers.length).getValues()[0])
          };
          break;
        }
      }
    }

    var isPrimarySuperAdmin = newId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
    var gender = inferGenderFromId_(newId, user.gender);
    var defaultRole = isPrimarySuperAdmin ? 'super_admin' : (gender === 'P' ? 'daiyah' : 'dai');
    var rolesArr = isPrimarySuperAdmin
      ? SUPER_ADMIN_ALL_ROLES.slice()
      : (Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role || defaultRole]);
    writeRowByHeaderMap_(sdmSheet, sdmHm, foundRow, {
      id: newId,
      namaLengkap: String(user.namaLengkap || '').trim(),
      role: isPrimarySuperAdmin ? 'super_admin' : (user.role || defaultRole),
      roles: JSON.stringify(rolesArr),
      gender: gender,
      whatsapp: user.whatsapp ? asSheetTextPhone_(user.whatsapp) : '',
      email: String(user.email || '').trim(),
      akunTerverifikasi: user.akunTerverifikasi !== false,
      passwordUpdatedAt: String(user.passwordUpdatedAt || todayWita_()),
      kategoriWilayah: String(user.kategoriWilayah || 'Reguler'),
      linkSKDrive: String(user.linkSKDrive || ''),
      profilJson: user.profil ? JSON.stringify(user.profil) : '',
      tanggunganJson: Array.isArray(user.tanggungan) ? JSON.stringify(user.tanggungan) : '[]'
    });

    // Jika SDM sudah ada di Sheet Penempatan, perbarui ID/Nama/Gender agar tetap sinkron
    var penSheet = resolveSheet_(ss, 'Penempatan');
    if (penSheet && penSheet.getLastRow() >= 2) {
      var penHm = getHeaderMap_(penSheet);
      if (penHm.map.ID_Dai !== undefined) {
        var pIds = penSheet.getRange(2, penHm.map.ID_Dai + 1, penSheet.getLastRow() - 1, 1).getValues();
        for (var p = 0; p < pIds.length; p++) {
          if (String(pIds[p][0] || '').trim() === prevId) {
            penSheet.getRange(p + 2, penHm.map.ID_Dai + 1).setValue(newId);
            if (penHm.map.Nama !== undefined) {
              penSheet.getRange(p + 2, penHm.map.Nama + 1).setValue(String(user.namaLengkap || '').trim());
            }
            if (penHm.map.Gender !== undefined) {
              penSheet.getRange(p + 2, penHm.map.Gender + 1).setValue(gender);
            }
            break;
          }
        }
      }
    }

    // Sinkronkan juga ke Sheet Akun (tanpa menghapus password yang sudah ada)
    syncAkunRow_(ss, newId, {
      prevId: prevId,
      nama: String(user.namaLengkap || '').trim(),
      wa: user.whatsapp ? normalizeWhatsApp_(user.whatsapp) : '',
      email: String(user.email || '').trim(),
      gender: gender,
      role: user.role || defaultRole
    });

    logActivity_({
      actor: payload.actor,
      module: 'SDM',
      action: foundRow === -1 ? 'TAMBAH' : 'EDIT',
      targetId: newId,
      summary: (foundRow === -1 ? 'Menambahkan SDM baru ' : 'Memperbarui SDM ') + String(user.namaLengkap || newId),
      afterJson: JSON.stringify({ id: newId, nama: user.namaLengkap || '', wa: normalizeWhatsApp_(user.whatsapp || ''), gender: gender }),
      status: 'BERHASIL',
      waInfo: normalizeWhatsApp_(user.whatsapp || '')
    });

    recordRollbackBatch_(ss, {
      actor: payload.actor,
      module: 'SDM',
      operationType: 'PENCATATAN',
      actionLabel: foundRow === -1 ? 'Tambah SDM' : 'Edit SDM',
      summary: (foundRow === -1 ? 'Tambah SDM ' : 'Perbarui SDM ') + String(user.namaLengkap || newId) + ' (' + newId + ')',
      totalCount: 1,
      addedCount: foundRow === -1 ? 1 : 0,
      updatedCount: foundRow === -1 ? 0 : 1,
      rollbackPayload: {
        version: 1,
        previewSamples: [newId + ' · ' + String(user.namaLengkap || '-')],
        ops: [{
          type: 'sheet_rows',
          sheetKey: 'SDM',
          keyCol: 'id',
          caseInsensitive: true,
          insertedKeys: foundRow === -1 ? [newId] : (prevId !== newId ? [newId] : []),
          previousRows: rbSdmPrevRow ? [rbSdmPrevRow] : []
        }]
      }
    });

    return { ok: true, id: newId, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function batchImportSdm_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return { ok: true, added: 0, updated: 0 };

    var ss = getSpreadsheet_();
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idCol = sdmHm.map.id;
    var existingMap = {};
    var existingRowsById = {};
    var existingRawArrById = {};
    var lastRow = sdmSheet.getLastRow();

    if (lastRow >= 2 && idCol !== undefined) {
      var allVals = sdmSheet.getRange(2, 1, lastRow - 1, sdmHm.headers.length).getValues();
      for (var i = 0; i < allVals.length; i++) {
        var key = String(allVals[i][idCol] || '').trim();
        if (key) {
          existingMap[key] = i + 2;
          existingRawArrById[key] = allVals[i];
          var obj = {};
          for (var c = 0; c < sdmHm.headers.length; c++) {
            obj[String(sdmHm.headers[c] || '').trim()] = allVals[i][c];
          }
          existingRowsById[key] = obj;
        }
      }
    }

    var added = 0;
    var updated = 0;
    var toAppend = [];
    var rbInsertedKeys = [];
    var rbPrevRows = [];
    var rbCapturedPrev = {};
    var rbSamples = [];

    rows.forEach(function(u) {
      var uid = String(u.id || '').trim();
      var nama = String(u.namaLengkap || '').trim();
      if (!uid || !nama) return;

      var gender = inferGenderFromId_(uid, u.gender);
      var defaultRole = gender === 'P' ? 'daiyah' : 'dai';
      var existing = existingRowsById[uid] || null;
      var rolesArr = Array.isArray(u.roles) && u.roles.length ? u.roles : [u.role || defaultRole];

      var rowObj = {
        id: uid,
        namaLengkap: nama,
        role: existing && existing.role ? String(existing.role) : (u.role || defaultRole),
        roles: existing && existing.roles ? String(existing.roles) : JSON.stringify(rolesArr),
        gender: gender,
        whatsapp: u.whatsapp ? asSheetTextPhone_(u.whatsapp) : (existing && existing.whatsapp ? asSheetTextPhone_(existing.whatsapp) : ''),
        email: existing && existing.email ? String(existing.email) : String(u.email || '').trim(),
        akunTerverifikasi: existing && existing.akunTerverifikasi !== '' && existing.akunTerverifikasi !== undefined ? existing.akunTerverifikasi : (u.akunTerverifikasi !== false),
        passwordUpdatedAt: existing && existing.passwordUpdatedAt ? String(existing.passwordUpdatedAt) : String(u.passwordUpdatedAt || todayWita_()),
        kategoriWilayah: existing && existing.kategoriWilayah ? String(existing.kategoriWilayah) : String(u.kategoriWilayah || 'Reguler'),
        linkSKDrive: existing && existing.linkSKDrive ? String(existing.linkSKDrive) : String(u.linkSKDrive || ''),
        profilJson: existing && existing.profilJson ? String(existing.profilJson) : (u.profil ? JSON.stringify(u.profil) : ''),
        tanggunganJson: existing && existing.tanggunganJson ? String(existing.tanggunganJson) : (Array.isArray(u.tanggungan) ? JSON.stringify(u.tanggungan) : '[]')
      };

      var rowArr = sdmHm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = rowObj[k];
        return v === undefined || v === null ? '' : v;
      });

      if (rbSamples.length < 10) rbSamples.push(uid + ' · ' + nama);
      if (existingMap[uid]) {
        if (existingRawArrById[uid] && !rbCapturedPrev[uid]) {
          rbCapturedPrev[uid] = true;
          rbPrevRows.push({ key: uid, headers: sdmHm.headers.slice(), row: serializeRowForRollback_(existingRawArrById[uid]) });
        }
        sdmSheet.getRange(existingMap[uid], 1, 1, rowArr.length).setValues([rowArr]);
        updated++;
      } else {
        toAppend.push(rowArr);
        existingMap[uid] = lastRow + toAppend.length;
        existingRowsById[uid] = rowObj;
        rbInsertedKeys.push(uid);
        added++;
      }
    });

    if (toAppend.length > 0) {
      sdmSheet.getRange(sdmSheet.getLastRow() + 1, 1, toAppend.length, sdmHm.headers.length).setValues(toAppend);
    }

    logActivity_({
      actor: payload.actor,
      module: 'SDM',
      action: 'IMPORT',
      targetId: 'BATCH-' + rows.length,
      summary: 'Import massal SDM: ' + added + ' baru, ' + updated + ' diperbarui',
      afterJson: JSON.stringify({ total: rows.length, added: added, updated: updated }),
      status: 'BERHASIL'
    });

    if (added > 0 || updated > 0) {
      recordRollbackBatch_(ss, {
        actor: payload.actor,
        module: 'SDM',
        operationType: 'IMPORT',
        actionLabel: 'Impor Massal SDM',
        fileName: String(payload.fileName || ''),
        summary: 'Impor massal SDM: ' + added + ' baru, ' + updated + ' diperbarui',
        totalCount: added + updated,
        addedCount: added,
        updatedCount: updated,
        rollbackPayload: {
          version: 1,
          previewSamples: rbSamples,
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'SDM',
            keyCol: 'id',
            caseInsensitive: true,
            insertedKeys: rbInsertedKeys,
            previousRows: rbPrevRows
          }]
        }
      });
    }

    return { ok: true, added: added, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function buildPenempatanRowObj_(user) {
  return {
    ID_Dai: String(user.id || '').trim(),
    Nama: String(user.namaLengkap || '').trim(),
    Gender: user.gender === 'P' ? 'P' : 'L',
    Status: String(user.statusKeaktifan || 'Aktif').trim(),
    ID_Penempatan: String(user.idPenempatan || '').trim(),
    Unit: String(user.unitPenempatan || '').trim(),
    ID_Wilayah: String(user.idWilayah || '').trim(),
    Pulau: String(user.pulauPenempatan || '').trim(),
    Provinsi: String(user.provinsiPenempatan || '').trim(),
    Kabupaten: String(user.kabupatenPenempatan || '').trim(),
    Kecamatan: String(user.kecamatanPenempatan || '').trim(),
    Kelurahan: String(user.kelurahanPenempatan || '').trim(),
    SK_Penempatan: String(user.skPenempatan || user.nomorSK || '').trim(),
    TanggalMutasi: String(user.tanggalMutasi || user.tanggalSK || '').trim(),
    LastUpdate: String(user.lastUpdatePenempatan || nowWita_()).trim()
  };
}

function saveMutasi_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var user = payload.user || {};
    var newId = String(user.id || '').trim();
    var prevId = String(payload.previousId || newId).trim();
    if (!newId) return { ok: false, error: 'ID_Dai wajib diisi' };

    var ss = getSpreadsheet_();
    var penSheet = ensureSheetWithHeaders_(ss, 'Penempatan', SAPADAI_SHEETS.Penempatan);
    var penHm = getHeaderMap_(penSheet);
    var idColPen = penHm.map.ID_Dai;
    var foundPenRow = -1;
    var prevPenSnapshot = null;
    var rbPrevPenRow = null;
    var penLast = penSheet.getLastRow();
    if (penLast >= 2 && idColPen !== undefined) {
      var penIds = penSheet.getRange(2, idColPen + 1, penLast - 1, 1).getValues();
      for (var r = 0; r < penIds.length; r++) {
        var cur = String(penIds[r][0] || '').trim();
        if (cur === prevId || cur === newId) {
          foundPenRow = r + 2;
          var oldRowVals = penSheet.getRange(foundPenRow, 1, 1, penSheet.getLastColumn()).getValues()[0];
          rbPrevPenRow = {
            key: cur,
            headers: penHm.headers.slice(),
            row: serializeRowForRollback_(oldRowVals)
          };
          prevPenSnapshot = {};
          penHm.headers.forEach(function(hdr, hIdx) {
            if (hdr) prevPenSnapshot[hdr] = oldRowVals[hIdx];
          });
          break;
        }
      }
    }
    writeRowByHeaderMap_(penSheet, penHm, foundPenRow, buildPenempatanRowObj_(user));

    // Sinkronkan juga ke Sheet SDM
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var idColSdm = sdmHm.map.id;
    var foundSdmRow = -1;
    var sdmLast = sdmSheet.getLastRow();
    if (sdmLast >= 2 && idColSdm !== undefined) {
      var sdmIds = sdmSheet.getRange(2, idColSdm + 1, sdmLast - 1, 1).getValues();
      for (var uIdx = 0; uIdx < sdmIds.length; uIdx++) {
        var uCur = String(sdmIds[uIdx][0] || '').trim();
        if (uCur === prevId || uCur === newId) {
          foundSdmRow = uIdx + 2;
          break;
        }
      }
    }
    var preparedSdm = {
      id: newId,
      namaLengkap: String(user.namaLengkap || '').trim(),
      role: user.role || (user.gender === 'P' ? 'daiyah' : 'dai'),
      roles: JSON.stringify(Array.isArray(user.roles) && user.roles.length ? user.roles : [user.role || 'dai']),
      gender: user.gender === 'P' ? 'P' : 'L',
      whatsapp: user.whatsapp ? asSheetTextPhone_(user.whatsapp) : '',
      email: String(user.email || '').trim(),
      akunTerverifikasi: user.akunTerverifikasi !== false,
      passwordUpdatedAt: String(user.passwordUpdatedAt || todayWita_()),
      kategoriWilayah: String(user.kategoriWilayah || 'Reguler'),
      linkSKDrive: String(user.linkSKDrive || ''),
      profilJson: user.profil ? JSON.stringify(user.profil) : '',
      tanggunganJson: Array.isArray(user.tanggungan) ? JSON.stringify(user.tanggungan) : '[]'
    };
    writeRowByHeaderMap_(sdmSheet, sdmHm, foundSdmRow, preparedSdm);

    // Perbarui ID_Dai di Sheet Riwayat jika ID diubah, dan catat mutasi baru bila dicentang
    var riwSheet = ensureSheetWithHeaders_(ss, 'Riwayat', SAPADAI_SHEETS.Riwayat);
    var riwHm = getHeaderMap_(riwSheet);
    if (prevId !== newId && riwSheet.getLastRow() >= 2 && riwHm.map.ID_Dai !== undefined) {
      var riwRange = riwSheet.getRange(2, riwHm.map.ID_Dai + 1, riwSheet.getLastRow() - 1, 1);
      var riwVals = riwRange.getValues();
      var changed = false;
      for (var k = 0; k < riwVals.length; k++) {
        if (String(riwVals[k][0] || '').trim() === prevId) {
          riwVals[k][0] = newId;
          changed = true;
        }
      }
      if (changed) riwRange.setValues(riwVals);
    }

    var prevProv = prevPenSnapshot ? String(prevPenSnapshot.Provinsi || '').trim() : '';
    var nextProv = String(user.provinsiPenempatan || '').trim();
    var prevKab = prevPenSnapshot ? String(prevPenSnapshot.Kabupaten || '').trim() : '';
    var nextKab = String(user.kabupatenPenempatan || '').trim();
    var prevUnit = prevPenSnapshot ? String(prevPenSnapshot.Unit || '').trim() : '';
    var nextUnit = String(user.unitPenempatan || '').trim();
    var locationChanged = Boolean(
      prevPenSnapshot &&
      prevProv &&
      (prevProv.toLowerCase() !== nextProv.toLowerCase() ||
        prevKab.toLowerCase() !== nextKab.toLowerCase() ||
        prevUnit.toLowerCase() !== nextUnit.toLowerCase())
    );

    // Jika wilayah berubah, pastikan penempatan lama juga tersimpan di Riwayat agar tunjangan wilayah bulan sebelumnya tidak berubah
    var rbInsertedRiwayatIds = [];
    if (locationChanged) {
      var existingRiwayat = readSheetObjects_('Riwayat').filter(function(item) {
        return String(item.ID_Dai || '').trim().toUpperCase() === newId.toUpperCase();
      });
      var hasOldProvEntry = existingRiwayat.some(function(item) {
        return String(item.Provinsi || '').trim().toLowerCase() === prevProv.toLowerCase();
      });
      if (!hasOldProvEntry) {
        var prevDate = formatDateIso_(prevPenSnapshot.TanggalMutasi || '') || '2026-01-01';
        var baseRwyId = 'RWY-BASE-' + Date.now();
        rbInsertedRiwayatIds.push(baseRwyId);
        writeRowByHeaderMap_(riwSheet, riwHm, -1, {
          ID_Riwayat: baseRwyId,
          ID_Dai: newId,
          Nama: String(prevPenSnapshot.Nama || user.namaLengkap || '').trim(),
          Gender: user.gender === 'P' ? 'P' : 'L',
          Status: String(prevPenSnapshot.Status || 'Aktif').trim(),
          ID_Penempatan: String(prevPenSnapshot.ID_Penempatan || '').trim(),
          Unit: prevUnit,
          ID_Wilayah: String(prevPenSnapshot.ID_Wilayah || '').trim(),
          Pulau: String(prevPenSnapshot.Pulau || '').trim(),
          Provinsi: prevProv,
          Kabupaten: prevKab,
          Kecamatan: String(prevPenSnapshot.Kecamatan || '').trim(),
          Kelurahan: String(prevPenSnapshot.Kelurahan || '').trim(),
          SK_Penempatan: String(prevPenSnapshot.SK_Penempatan || '').trim(),
          TanggalMutasi: prevDate
        });
      }
    }

    if (payload.recordHistory || locationChanged) {
      var h = payload.historyEntry || {};
      var newRwyId = String(h.idRiwayat || ('RWY-' + (Date.now() + 1)));
      rbInsertedRiwayatIds.push(newRwyId);
      writeRowByHeaderMap_(riwSheet, riwHm, -1, {
        ID_Riwayat: newRwyId,
        ID_Dai: newId,
        Nama: String(user.namaLengkap || '').trim(),
        Gender: user.gender === 'P' ? 'P' : 'L',
        Status: String(user.statusKeaktifan || 'Aktif').trim(),
        ID_Penempatan: String(user.idPenempatan || '').trim(),
        Unit: String(user.unitPenempatan || '').trim(),
        ID_Wilayah: String(user.idWilayah || '').trim(),
        Pulau: String(user.pulauPenempatan || '').trim(),
        Provinsi: nextProv,
        Kabupaten: nextKab,
        Kecamatan: String(user.kecamatanPenempatan || '').trim(),
        Kelurahan: String(user.kelurahanPenempatan || '').trim(),
        SK_Penempatan: String(user.skPenempatan || user.nomorSK || '').trim(),
        TanggalMutasi: String(user.tanggalMutasi || user.tanggalSK || todayWita_()).trim()
      });
    }

    // Sinkronkan Status keaktifan dari Penempatan ke Sheet Akun
    syncAkunRow_(ss, newId, {
      prevId: prevId,
      nama: String(user.namaLengkap || '').trim(),
      status: String(user.statusKeaktifan || 'Aktif').trim(),
      gender: user.gender === 'P' ? 'P' : 'L'
    });

    logActivity_({
      actor: payload.actor,
      module: 'Penempatan',
      action: foundPenRow === -1 ? 'TAMBAH' : 'EDIT',
      targetId: newId,
      summary: 'Penempatan ' + String(user.namaLengkap || newId) + ': ' + String(user.statusKeaktifan || 'Aktif') + ' · ' + String(user.unitPenempatan || '-') + ' (' + String(user.kabupatenPenempatan || user.provinsiPenempatan || '-') + ')',
      afterJson: JSON.stringify({
        status: user.statusKeaktifan || 'Aktif',
        unit: user.unitPenempatan || '',
        provinsi: user.provinsiPenempatan || '',
        kabupaten: user.kabupatenPenempatan || '',
        sk: user.skPenempatan || user.nomorSK || ''
      }),
      status: 'BERHASIL'
    });

    var rbPenOps = [{
      type: 'sheet_rows',
      sheetKey: 'Penempatan',
      keyCol: 'ID_Dai',
      caseInsensitive: true,
      insertedKeys: foundPenRow === -1 ? [newId] : (prevId !== newId ? [newId] : []),
      previousRows: rbPrevPenRow ? [rbPrevPenRow] : []
    }];
    if (rbInsertedRiwayatIds.length > 0) {
      rbPenOps.push({
        type: 'sheet_rows',
        sheetKey: 'Riwayat',
        keyCol: 'ID_Riwayat',
        caseInsensitive: false,
        insertedKeys: rbInsertedRiwayatIds,
        previousRows: []
      });
    }
    recordRollbackBatch_(ss, {
      actor: payload.actor,
      module: 'Penempatan',
      operationType: 'PENCATATAN',
      actionLabel: foundPenRow === -1 ? 'Tambah Penempatan' : 'Ubah/Mutasi Penempatan',
      summary: 'Penempatan ' + String(user.namaLengkap || newId) + ': ' + String(user.statusKeaktifan || 'Aktif') + ' · ' + String(user.unitPenempatan || '-') + ' (' + String(user.kabupatenPenempatan || user.provinsiPenempatan || '-') + ')',
      totalCount: 1,
      addedCount: foundPenRow === -1 ? 1 : 0,
      updatedCount: foundPenRow === -1 ? 0 : 1,
      rollbackPayload: {
        version: 1,
        previewSamples: [newId + ' · ' + String(user.namaLengkap || '-') + ' · ' + String(user.provinsiPenempatan || '-')],
        ops: rbPenOps
      }
    });

    return { ok: true, id: newId, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function batchImportPenempatan_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return { ok: true, added: 0, updated: 0 };

    var ss = getSpreadsheet_();
    var penSheet = ensureSheetWithHeaders_(ss, 'Penempatan', SAPADAI_SHEETS.Penempatan);
    var penHm = getHeaderMap_(penSheet);
    var idCol = penHm.map.ID_Dai;
    var existingMap = {};
    var existingRawByKey = {};
    var lastRow = penSheet.getLastRow();
    if (lastRow >= 2 && idCol !== undefined) {
      var allPenVals = penSheet.getRange(2, 1, lastRow - 1, penHm.headers.length).getValues();
      for (var i = 0; i < allPenVals.length; i++) {
        var key = String(allPenVals[i][idCol] || '').trim();
        if (key) {
          existingMap[key] = i + 2;
          existingRawByKey[key] = allPenVals[i];
        }
      }
    }

    var added = 0;
    var updated = 0;
    var toAppend = [];
    var rbPenInserted = [];
    var rbPenPrev = [];
    var rbPenCaptured = {};
    var rbPenSamples = [];

    rows.forEach(function(u) {
      var uid = String(u.id || '').trim();
      if (!uid) return;
      var rowObj = buildPenempatanRowObj_(u);
      var rowArr = penHm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = rowObj[k];
        return v === undefined || v === null ? '' : v;
      });
      if (rbPenSamples.length < 10) {
        rbPenSamples.push(uid + ' · ' + String(rowObj.Nama || '-') + ' · ' + String(rowObj.Provinsi || '-'));
      }
      if (existingMap[uid]) {
        if (existingRawByKey[uid] && !rbPenCaptured[uid]) {
          rbPenCaptured[uid] = true;
          rbPenPrev.push({ key: uid, headers: penHm.headers.slice(), row: serializeRowForRollback_(existingRawByKey[uid]) });
        }
        penSheet.getRange(existingMap[uid], 1, 1, rowArr.length).setValues([rowArr]);
        updated++;
      } else {
        toAppend.push(rowArr);
        existingMap[uid] = lastRow + toAppend.length;
        rbPenInserted.push(uid);
        added++;
      }
    });

    if (toAppend.length > 0) {
      penSheet.getRange(penSheet.getLastRow() + 1, 1, toAppend.length, penHm.headers.length).setValues(toAppend);
    }

    // Sinkronkan status keaktifan massal ke Sheet Akun
    syncBatchPenempatanStatusToAkun_(ss, rows);

    logActivity_({
      actor: payload.actor,
      module: 'Penempatan',
      action: 'IMPORT',
      targetId: 'BATCH-' + rows.length,
      summary: 'Import massal Penempatan: ' + added + ' baru, ' + updated + ' diperbarui',
      afterJson: JSON.stringify({ total: rows.length, added: added, updated: updated }),
      status: 'BERHASIL'
    });

    if (added > 0 || updated > 0) {
      recordRollbackBatch_(ss, {
        actor: payload.actor,
        module: 'Penempatan',
        operationType: 'IMPORT',
        actionLabel: 'Impor Massal Penempatan',
        fileName: String(payload.fileName || ''),
        summary: 'Impor massal Penempatan: ' + added + ' baru, ' + updated + ' diperbarui',
        totalCount: added + updated,
        addedCount: added,
        updatedCount: updated,
        rollbackPayload: {
          version: 1,
          previewSamples: rbPenSamples,
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'Penempatan',
            keyCol: 'ID_Dai',
            caseInsensitive: true,
            insertedKeys: rbPenInserted,
            previousRows: rbPenPrev
          }]
        }
      });
    }

    return { ok: true, added: added, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   SIMPAN KONFIGURASI GATEWAY KE SCRIPT PROPERTIES
   ============================================================================ */

function saveGatewayConfig_(payload) {
  var props = PropertiesService.getScriptProperties();
  var updates = {};
  var rawBase = String(payload.wagateBaseUrl || payload.wapisenderBaseUrl || '').trim().replace(/\/+$/, '');
  if (rawBase) {
    if (!/^https:\/\//i.test(rawBase)) {
      return { ok: false, error: 'Base URL WAGate harus menggunakan protokol HTTPS yang valid.' };
    }
    updates.WAGATE_BASE_URL = rawBase;
    updates.WAPISENDER_BASE_URL = rawBase;
  }
  var rawToken = String(payload.wagateApiToken || payload.wapisenderApiKey || '').trim();
  if (rawToken) {
    updates.WAGATE_API_TOKEN = rawToken;
    updates.WAPISENDER_API_KEY = rawToken;
  }
  var rawSession = String(payload.wagateSessionId || payload.wapisenderDeviceKey || '').trim();
  if (rawSession) {
    updates.WAGATE_SESSION_ID = rawSession;
    updates.WAPISENDER_DEVICE_KEY = rawSession;
  }
  if (payload.emailSenderAlias) updates.EMAIL_SENDER_ALIAS = String(payload.emailSenderAlias).trim();
  if (payload.emailSenderName) updates.EMAIL_SENDER_NAME = String(payload.emailSenderName).trim();
  if (payload.driveFolderId) updates.DRIVE_FOLDER_ID = String(payload.driveFolderId).trim();
  if (payload.driveArchiveId) updates.DRIVE_ARCHIVE_ID = String(payload.driveArchiveId).trim();
  if (Object.keys(updates).length > 0) {
    props.setProperties(updates, false);
  }
  try {
    var gwSummaryObj = {
      wapisenderBaseUrl: props.getProperty('WAGATE_BASE_URL') || props.getProperty('WAPISENDER_BASE_URL') || 'https://api.wa.wadahdigital.web.id',
      wapisenderApiKeyConfigured: Boolean(props.getProperty('WAGATE_API_TOKEN') || props.getProperty('WAPISENDER_API_KEY')),
      wapisenderDeviceKeyConfigured: Boolean(props.getProperty('WAGATE_SESSION_ID') || props.getProperty('WAPISENDER_DEVICE_KEY')),
      wagateSessionId: props.getProperty('WAGATE_SESSION_ID') || props.getProperty('WAPISENDER_DEVICE_KEY') || '',
      emailSenderAlias: props.getProperty('EMAIL_SENDER_ALIAS') || 'lajnahdai.dpp@gmail.com',
      emailSenderName: props.getProperty('EMAIL_SENDER_NAME') || 'SAPADAI — Sistem Administrasi Dai Utusan',
      driveFolderId: props.getProperty('DRIVE_FOLDER_ID') || DEFAULT_PHOTO_FOLDER_ID,
      driveArchiveId: props.getProperty('DRIVE_ARCHIVE_ID') || DEFAULT_DRAF_FOLDER_ID
    };
    upsertSettingRowsToSheet_([{
      kode: 'GATEWAY_CONFIG',
      menu: 'Pengaturan',
      nama_pengaturan: 'Konfigurasi Gateway WhatsApp (WAGate) & Email',
      ringkasan_nilai: 'WAGate Token: ' + (gwSummaryObj.wapisenderApiKeyConfigured ? 'Terkonfigurasi' : 'Belum diatur') +
        ' | Perangkat: ' + (gwSummaryObj.wagateSessionId || 'Otomatis') +
        ' | Email: ' + (gwSummaryObj.emailSenderAlias || 'Default akun'),
      nilai_json: JSON.stringify(gwSummaryObj),
      diperbarui_pada: nowWita_(),
      diperbarui_oleh: String((payload && payload.actorName) || 'Super Admin')
    }]);
  } catch (eGwSheet) {}
  return { ok: true, savedKeys: Object.keys(updates), savedToSheet: '17_Pengaturan_Sistem', timestamp: nowWita_() };
}

/* ============================================================================
   LOGIN SHEET AKUN (WA / EMAIL) & PROFIL 69 KOLOM + DRIVE UPLOAD + RIWAYAT_EDIT
   ============================================================================ */

function logLoginAttempt_(tipeLogin, userInput, statusLogin, alasan) {
  try {
    var ss = getSpreadsheet_();
    var sh = ensureSheetWithHeaders_(ss, 'Riwayat_Login', SAPADAI_SHEETS.Riwayat_Login);
    var hm = getHeaderMap_(sh);
    writeRowByHeaderMap_(sh, hm, -1, {
      timestamp: nowWita_(),
      tipe_login: String(tipeLogin || ''),
      user_input: "'" + String(userInput || ''),
      status_login: String(statusLogin || ''),
      alasan: String(alasan || '')
    });
  } catch (e) {}
}

function processLogin_(payload) {
  var loginType = String(payload.loginType || 'wa').toLowerCase();
  var userInput = String(payload.userInput || '').trim();
  var password = String(payload.password || '').trim();
  if (!userInput || !password) {
    return { ok: false, error: 'Nomor WA / Email dan Kata Sandi wajib diisi.' };
  }

  var ss = getSpreadsheet_();
  var normInput = loginType === 'wa' ? normalizeWhatsApp_(userInput) : userInput.toLowerCase();

  // 1. Cek terlebih dahulu di Sheet 13_Admin (terpisah dari SDM & Akun Dai)
  var adminRows = readSheetObjects_('Admin', false);
  for (var a = 0; a < adminRows.length; a++) {
    var ar = adminRows[a];
    var matchAdmin = false;
    if (loginType === 'wa') {
      var aWa = normalizeWhatsApp_(ar.wa || ar.WA || '');
      if (aWa && aWa === normInput) matchAdmin = true;
    } else {
      var aEmail = String(ar.email || ar.Email || '').trim().toLowerCase();
      if (aEmail && aEmail === normInput) matchAdmin = true;
    }
    if (matchAdmin) {
      var maintAdminCfg = getMaintenanceConfig_().config;
      if (maintAdminCfg && maintAdminCfg.enabled && maintAdminCfg.mode === 'block_login') {
        var maintAdminMsg = buildMaintenanceBlockError_(maintAdminCfg);
        logLoginAttempt_(loginType, userInput, 'GAGAL', 'Ditolak karena Mode Pemeliharaan (Tutup Akses Login)');
        return { ok: false, maintenanceBlocked: true, maintenanceConfig: maintAdminCfg, error: maintAdminMsg };
      }
      var aStatus = String(ar.status || 'Aktif').trim();
      if (aStatus.toLowerCase() !== 'aktif') {
        var adminInactiveMsg = 'Akun Admin Anda berstatus "' + aStatus + '". Silakan hubungi Super Admin.';
        logLoginAttempt_(loginType, userInput, 'GAGAL', adminInactiveMsg);
        return { ok: false, error: adminInactiveMsg };
      }
      var storedKode = cleanSheetText_(ar.kode_akses !== undefined ? ar.kode_akses : ar.password);
      if (!storedKode || storedKode !== password) {
        logLoginAttempt_(loginType, userInput, 'GAGAL', 'Kode akses Admin salah');
        return { ok: false, error: 'Kode akses yang Anda masukkan salah.' };
      }
      var aGender = String(ar.gender || 'L').trim().toUpperCase() === 'P' ? 'P' : 'L';
      var rawAdminRole = String(ar.role || ar.Role || '').trim().toLowerCase();
      var aRole = resolveAdminRole_(rawAdminRole, aGender);
      var aAllowedMenus = aRole === 'admin_viewer' ? parseViewerAllowedMenus_(ar.allowed_menus) : [];
      var aGenderScope = aRole === 'admin_viewer' ? normalizeViewerGenderScope_(ar.gender_scope) : (aGender === 'P' ? 'P' : 'L');
      var aId = cleanSheetText_(ar.id || ('ADM-' + (a + 1)));
      var aNama = String(ar.nama || aId).trim();
      var adminUser = {
        id: aId,
        namaLengkap: aNama,
        role: aRole,
        roles: [aRole],
        gender: aGender,
        whatsapp: normalizeWhatsApp_(ar.wa || ''),
        email: String(ar.email || '').trim(),
        statusKeaktifan: 'Aktif',
        akunTerverifikasi: true,
        readOnly: aRole === 'admin_viewer',
        allowedMenus: aRole === 'admin_viewer' ? aAllowedMenus : undefined,
        genderScope: aRole === 'admin_viewer' ? aGenderScope : undefined,
        passwordUpdatedAt: todayWita_(),
        nomorSK: cleanSheetText_(ar.kode_verifikator || ''),
        tanggalSK: '',
        provinsiPenempatan: '',
        kabupatenPenempatan: '',
        kategoriWilayah: 'Reguler',
        profil: {
          namaLengkapTanpaGelar: aNama,
          tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'BELUM MENIKAH',
          jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
          tahunTugasMulai: '', alamatDomisili: '',
          kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
        },
        tanggungan: []
      };
      var adminRoleLabel = aRole === 'pj_transfer'
        ? 'PJ Transfer Kafalah'
        : aRole === 'admin_viewer'
          ? 'Admin Pemantau (Lihat Saja)'
          : (aGender === 'P' ? 'Admin Muslimah' : 'Admin');
      logLoginAttempt_(loginType, userInput, 'BERHASIL', 'Login ' + adminRoleLabel + ' sukses ID ' + aId);
      logActivity_({
        actorId: aId,
        actorName: aNama,
        actorRole: aRole,
        module: 'Login',
        action: 'LOGIN',
        targetId: aId,
        summary: 'Login berhasil (' + adminRoleLabel + ')',
        status: 'BERHASIL',
        waInfo: loginType === 'wa' ? normInput : '',
        emailInfo: loginType === 'email' ? normInput : ''
      });
      return { ok: true, user: adminUser };
    }
  }

  // 2. Cek di Sheet 04_Akun_Dai (Dai/Daiyah & Super Admin)
  var akunSheet = ensureSheetWithHeaders_(ss, 'Akun', SAPADAI_SHEETS.Akun);
  var akunRows = readSheetObjects_('Akun');
  if (akunRows.length === 0) {
    logLoginAttempt_(loginType, userInput, 'GAGAL', 'Sheet Akun kosong');
    return { ok: false, error: 'Daftar akun masih kosong. Silakan isi data akun terlebih dahulu.' };
  }

  var matchedRows = [];
  for (var i = 0; i < akunRows.length; i++) {
    var r = akunRows[i];
    if (loginType === 'wa') {
      var rowWa = normalizeWhatsApp_(r.WA || r.wa || '');
      if (rowWa && rowWa === normInput) {
        matchedRows.push(r);
      }
    } else {
      var rowEmail = String(r.Email || r.email || '').trim().toLowerCase();
      if (rowEmail && rowEmail === normInput) {
        matchedRows.push(r);
      }
    }
  }

  if (matchedRows.length === 0) {
    var notFoundMsg = loginType === 'wa'
      ? 'Nomor WhatsApp belum terdaftar.'
      : 'Alamat Email belum terdaftar.';
    logLoginAttempt_(loginType, userInput, 'GAGAL', notFoundMsg);
    return { ok: false, error: notFoundMsg };
  }

  var matched = matchedRows[0];
  if (matchedRows.length > 1) {
    var passMatches = matchedRows.filter(function(cand) {
      var rawP = cand.Password !== undefined ? cand.Password : cand.password;
      var sp = cleanSheetText_(rawP);
      return sp !== '' && sp === password;
    });
    if (passMatches.length === 1) {
      matched = passMatches[0];
    } else {
      var dupIds = matchedRows.map(function(c) {
        return cleanSheetText_(c.ID !== undefined ? c.ID : c.id);
      }).filter(Boolean).join(', ');
      var dupMsg = (loginType === 'wa' ? 'Nomor WhatsApp' : 'Alamat Email') +
        ' ini tercatat ganda pada lebih dari 1 akun (' + dupIds + '). ' +
        'Silakan login menggunakan ' + (loginType === 'wa' ? 'Email' : 'Nomor WhatsApp') +
        ' atau hubungi Admin untuk memperbaiki data ganda.';
      logLoginAttempt_(loginType, userInput, 'GAGAL', dupMsg);
      return { ok: false, error: dupMsg };
    }
  }

  var matchedId = cleanSheetText_(matched.ID !== undefined ? matched.ID : matched.id);
  var isPrimarySuperAdmin = matchedId.toUpperCase() === SUPER_ADMIN_PRIMARY_ID;
  var mergedUsers = mergeSdmAndPenempatan_();
  var fullUser = null;
  for (var m = 0; m < mergedUsers.length; m++) {
    if (String(mergedUsers[m].id || '').toUpperCase() === matchedId.toUpperCase()) {
      fullUser = mergedUsers[m];
      break;
    }
  }

  var gender = inferGenderFromId_(matchedId, matched.Jenis_Kelamin || matched.gender || (fullUser ? fullUser.gender : ''));
  var rawRole = String(matched.Role || matched.role || '').trim().toLowerCase();
  var validRoles = ['super_admin', 'admin', 'admin_muslimah', 'pj_transfer', 'dai', 'daiyah'];
  var resolvedRole = isPrimarySuperAdmin
    ? 'super_admin'
    : (validRoles.indexOf(rawRole) !== -1
        ? rawRole
        : (fullUser && fullUser.role ? fullUser.role : (gender === 'P' ? 'daiyah' : 'dai')));

  // Cek Mode Pemeliharaan (Tutup Akses Login): Super Admin tetap bisa masuk
  if (!isPrimarySuperAdmin && resolvedRole !== 'super_admin') {
    var maintCfgLogin = getMaintenanceConfig_().config;
    if (maintCfgLogin && maintCfgLogin.enabled && maintCfgLogin.mode === 'block_login') {
      var maintBlockMsg = buildMaintenanceBlockError_(maintCfgLogin);
      logLoginAttempt_(loginType, userInput, 'GAGAL', 'Login ditolak saat Mode Pemeliharaan (Tutup Akses Login)');
      return { ok: false, maintenanceBlocked: true, maintenanceConfig: maintCfgLogin, error: maintBlockMsg };
    }
  }

  // Status keaktifan Dai/Daiyah: akun tidak aktif tetap diizinkan login (mode baca saja kecuali Profil & Akun)
  var activeCheck = isDaiActiveForAuth_(matchedId, matched.Status || matched.status || '', resolvedRole, fullUser);

  var rawStoredPass = matched.Password !== undefined ? matched.Password : matched.password;
  var storedPass = cleanSheetText_(rawStoredPass);
  if (storedPass === '' || storedPass !== password) {
    logLoginAttempt_(loginType, userInput, 'GAGAL', 'Kata sandi salah');
    logActivity_({
      actorId: matchedId,
      actorName: String(matched.Nama || (fullUser ? fullUser.namaLengkap : matchedId)),
      actorRole: resolvedRole,
      module: 'Login',
      action: 'LOGIN',
      targetId: matchedId,
      summary: 'Login gagal (' + loginType.toUpperCase() + '): kata sandi salah',
      status: 'GAGAL',
      waInfo: loginType === 'wa' ? normInput : '',
      emailInfo: loginType === 'email' ? normInput : ''
    });
    return { ok: false, error: 'Kata sandi yang Anda masukkan salah.' };
  }

  if (!fullUser) {
    fullUser = {
      id: matchedId,
      namaLengkap: String(matched.Nama || matched.nama || matchedId).trim(),
      role: resolvedRole,
      roles: isPrimarySuperAdmin ? SUPER_ADMIN_ALL_ROLES.slice() : [resolvedRole],
      gender: gender,
      whatsapp: normalizeWhatsApp_(matched.WA || ''),
      email: String(matched.Email || '').trim(),
      statusKeaktifan: activeCheck.status || 'Aktif',
      akunTerverifikasi: true,
      passwordUpdatedAt: todayWita_(),
      nomorSK: '',
      tanggalSK: '',
      provinsiPenempatan: '',
      kabupatenPenempatan: '',
      kategoriWilayah: 'Reguler',
      profil: {
        tempatLahir: '', tanggalLahir: '', nik: '', statusPernikahan: 'BELUM MENIKAH',
        jumlahTanggungan: 0, pendidikanTerakhir: '', almamater: '',
        tahunTugasMulai: '', alamatDomisili: '',
        kompetensiDakwah: '', kontakDaruratNama: '', kontakDaruratWa: ''
      },
      tanggungan: []
    };
  } else {
    fullUser.role = resolvedRole;
    if (activeCheck.status) {
      fullUser.statusKeaktifan = activeCheck.status;
    }
    if (isPrimarySuperAdmin) {
      fullUser.roles = SUPER_ADMIN_ALL_ROLES.slice();
    } else if (!Array.isArray(fullUser.roles) || fullUser.roles.indexOf(resolvedRole) === -1) {
      fullUser.roles = Array.isArray(fullUser.roles) ? fullUser.roles.concat([resolvedRole]) : [resolvedRole];
    }
    if (!fullUser.whatsapp && matched.WA) fullUser.whatsapp = normalizeWhatsApp_(matched.WA);
    if (!fullUser.email && matched.Email) fullUser.email = String(matched.Email).trim();
  }

  // KEAMANAN WAJIB SUPER ADMIN: selalu wajib verifikasi OTP WhatsApp ke nomor resmi 6285342540658
  if (isPrimarySuperAdmin || resolvedRole === 'super_admin') {
    return initiateSuperAdminLoginOtp_(fullUser, loginType, userInput, payload && payload.deviceInfo);
  }

  logLoginAttempt_(loginType, userInput, 'BERHASIL', 'Login sukses ID ' + matchedId + (activeCheck.active ? '' : ' (Status: ' + activeCheck.status + ')'));
  logActivity_({
    actorId: matchedId,
    actorName: fullUser.namaLengkap,
    actorRole: resolvedRole,
    module: 'Login',
    action: 'LOGIN',
    targetId: matchedId,
    summary: 'Login berhasil via ' + (loginType === 'wa' ? 'WhatsApp' : 'Email') + (activeCheck.active ? '' : ' [Status: ' + activeCheck.status + ']'),
    status: 'BERHASIL',
    waInfo: fullUser.whatsapp || '',
    emailInfo: fullUser.email || ''
  });
  return { ok: true, user: fullUser, isActive: activeCheck.active, statusKeaktifan: fullUser.statusKeaktifan, timestamp: nowWita_() };
}

/* ============================================================================
 * KEAMANAN SUPER ADMIN: WAJIB OTP WA (6285342540658) + RIWAYAT & KELUARKAN PERANGKAT
 * ============================================================================ */

var SUPER_ADMIN_OTP_WA_DEFAULT_ = '6285342540658';
var SUPER_ADMIN_SESSIONS_SETTING_KEY_ = 'SUPER_ADMIN_SESSIONS_V1';

function getSuperAdminOtpWa_() {
  try {
    var fromProp = PropertiesService.getScriptProperties().getProperty('SUPER_ADMIN_OTP_WA');
    var normProp = normalizeWhatsApp_(fromProp || '');
    if (normProp && normProp.length >= 10) return normProp;
  } catch (eProp) {}
  return SUPER_ADMIN_OTP_WA_DEFAULT_;
}

function maskSuperAdminPhone_(phone) {
  var p = normalizeWhatsApp_(phone || SUPER_ADMIN_OTP_WA_DEFAULT_);
  if (p.length <= 7) return p;
  return p.slice(0, 5) + '••••' + p.slice(-4);
}

function sha256Hex_(input) {
  var bytes = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    String(input || ''),
    Utilities.Charset.UTF_8
  );
  return bytes.map(function(b) {
    var v = (b < 0 ? b + 256 : b).toString(16);
    return v.length < 2 ? '0' + v : v;
  }).join('');
}

function generateSecureSuperAdminToken_() {
  var entropy =
    Utilities.getUuid() + '|' +
    Utilities.getUuid() + '|' +
    String(Date.now()) + '|' +
    String(Math.random());
  return sha256Hex_(entropy);
}

function normalizeDeviceInfo_(raw) {
  var d = (raw && typeof raw === 'object') ? raw : {};
  var deviceType = String(d.deviceType || '').toLowerCase();
  if (deviceType !== 'mobile' && deviceType !== 'tablet' && deviceType !== 'desktop') {
    deviceType = 'desktop';
  }
  var os = String(d.os || 'Perangkat Tidak Dikenal').trim().slice(0, 60);
  var browser = String(d.browser || 'Browser').trim().slice(0, 60);
  var platform = String(d.platform || '').trim().slice(0, 60);
  var screenSize = String(d.screenSize || '').trim().slice(0, 30);
  var isPwa = Boolean(d.isPwa);
  var deviceLabel = String(d.deviceName || '').trim().slice(0, 100);
  if (!deviceLabel) {
    var typeText = deviceType === 'mobile' ? 'HP' : (deviceType === 'tablet' ? 'Tablet' : 'Laptop/PC');
    deviceLabel = os + ' · ' + browser + ' (' + typeText + (isPwa ? ' / App PWA' : '') + ')';
  }
  return {
    deviceName: deviceLabel,
    deviceType: deviceType,
    os: os,
    browser: browser,
    platform: platform,
    screenSize: screenSize,
    isPwa: isPwa,
    userAgent: String(d.userAgent || '').trim().slice(0, 220)
  };
}

function readSuperAdminSessions_() {
  try {
    var parsed = readSettingJsonFromSheet_(SUPER_ADMIN_SESSIONS_SETTING_KEY_);
    if (Array.isArray(parsed)) return parsed;
  } catch (eRead) {}
  return [];
}

function writeSuperAdminSessions_(sessions) {
  var list = Array.isArray(sessions) ? sessions.slice(0, 60) : [];
  var activeCount = list.filter(function(s) { return s && s.status === 'active'; }).length;
  upsertSettingRowsToSheet_([
    {
      kode: SUPER_ADMIN_SESSIONS_SETTING_KEY_,
      menu: 'Keamanan Super Admin',
      nama_pengaturan: 'Riwayat & Sesi Perangkat Super Admin',
      ringkasan_nilai: activeCount + ' aktif / ' + list.length + ' riwayat sesi',
      nilai_json: list,
      diperbarui_pada: nowWita_(),
      diperbarui_oleh: 'Super Admin'
    }
  ]);
  return list;
}

function sanitizeSuperAdminSessionForClient_(sess, currentSessionId) {
  var fullName = String(sess.namaLengkap || sess.userName || 'Super Admin SAPADAI');
  return {
    sessionId: String(sess.sessionId || ''),
    userId: String(sess.userId || SUPER_ADMIN_PRIMARY_ID),
    namaLengkap: fullName,
    userName: fullName,
    deviceName: String(sess.deviceName || 'Perangkat Tidak Dikenal'),
    deviceType: String(sess.deviceType || 'desktop'),
    os: String(sess.os || '-'),
    browser: String(sess.browser || '-'),
    platform: String(sess.platform || '-'),
    screenSize: String(sess.screenSize || '-'),
    isPwa: Boolean(sess.isPwa),
    loginMethod: String(sess.loginMethod || 'wa'),
    loginIdentifier: String(sess.loginIdentifier || ''),
    loginAt: String(sess.loginAt || ''),
    loginAtMs: Number(sess.loginAtMs || sess.lastTouchMs || 0),
    lastActiveAt: String(sess.lastActiveAt || ''),
    lastActiveAtMs: Number(sess.lastTouchMs || sess.lastActiveAtMs || 0),
    status: String(sess.status || 'active'),
    revokedAt: String(sess.revokedAt || ''),
    revokedReason: String(sess.revokedReason || ''),
    isCurrent: Boolean(currentSessionId && sess.sessionId === currentSessionId)
  };
}

function findActiveSuperAdminSessionByToken_(rawToken) {
  var tok = String(rawToken || '').trim();
  if (!tok || tok.length < 24) return null;
  var hash = sha256Hex_(tok);
  var sessions = readSuperAdminSessions_();
  for (var i = 0; i < sessions.length; i++) {
    if (sessions[i] && sessions[i].tokenHash === hash && sessions[i].status === 'active') {
      return { session: sessions[i], index: i, sessions: sessions };
    }
  }
  return null;
}

function initiateSuperAdminLoginOtp_(fullUser, loginType, userInput, rawDeviceInfo) {
  var targetWa = getSuperAdminOtpWa_();
  var device = normalizeDeviceInfo_(rawDeviceInfo);
  var challengeId = 'SAL-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  var otp = String(Math.floor(100000 + Math.random() * 900000));
  var ttlSec = 300;
  var expiresAtMs = Date.now() + ttlSec * 1000;

  var cache = CacheService.getScriptCache();
  cache.put('SA_LOGIN_OTP_' + challengeId, JSON.stringify({
    otp: otp,
    expiresAtMs: expiresAtMs,
    lastSentAtMs: Date.now(),
    attempts: 0,
    loginType: loginType,
    userInput: userInput,
    device: device,
    user: fullUser
  }), ttlSec + 30);

  var namaSapaan = formatNotifNameWithUstaz_(fullUser.namaLengkap || 'Super Admin', 'L');
  var otpMsg =
    '🔐 *[SAPADAI — OTP MASUK SUPER ADMIN]*\n\n' +
    'Yth. ' + namaSapaan + ',\n' +
    'Ada permintaan masuk ke akun *Super Admin SAPADAI*:\n\n' +
    '• Perangkat: *' + device.deviceName + '*\n' +
    '• Metode: ' + (loginType === 'wa' ? 'Nomor WhatsApp' : 'Email') + '\n' +
    '• Waktu: ' + nowWita_() + '\n\n' +
    'Kode OTP Anda:\n' +
    '*' + otp + '*\n\n' +
    'Berlaku *5 menit* (sekali pakai). *JANGAN berikan kode ini kepada siapa pun.* Jika bukan Anda, segera abaikan dan ganti kata sandi.';

  var waRes = sendWapisenderMessage_(targetWa, otpMsg, {});
  logActivity_({
    actorId: fullUser.id,
    actorName: fullUser.namaLengkap,
    actorRole: 'super_admin',
    module: 'Keamanan Super Admin',
    action: 'OTP_LOGIN',
    targetId: fullUser.id,
    summary: 'Mengirim OTP masuk Super Admin ke WA ' + maskSuperAdminPhone_(targetWa) + ' untuk perangkat: ' + device.deviceName,
    status: (waRes && waRes.ok) ? 'BERHASIL' : 'GAGAL',
    waInfo: maskSuperAdminPhone_(targetWa)
  });

  if (!waRes || !waRes.ok) {
    return {
      ok: false,
      error: 'Gagal mengirim kode OTP WhatsApp ke nomor pengaman Super Admin (' + maskSuperAdminPhone_(targetWa) + '). ' + ((waRes && waRes.error) ? waRes.error : 'Periksa koneksi gateway WhatsApp.')
    };
  }

  return {
    ok: true,
    requiresOtp: true,
    challengeId: challengeId,
    maskedWa: maskSuperAdminPhone_(targetWa),
    ttlSeconds: ttlSec,
    expiresAtMs: expiresAtMs,
    deviceName: device.deviceName,
    waSent: true,
    timestamp: nowWita_()
  };
}

function resendSuperAdminLoginOtp_(payload) {
  var challengeId = String((payload && payload.challengeId) || '').trim();
  if (!challengeId) return { ok: false, error: 'Sesi OTP tidak ditemukan. Silakan ulangi login.' };
  var cache = CacheService.getScriptCache();
  var raw = cache.get('SA_LOGIN_OTP_' + challengeId);
  if (!raw) return { ok: false, error: 'Kode OTP sudah kedaluwarsa. Silakan masukkan sandi dan minta OTP kembali.' };
  var data = JSON.parse(raw);
  var nowMs = Date.now();
  var waitMs = 30000 - (nowMs - Number(data.lastSentAtMs || 0));
  if (waitMs > 0) {
    return { ok: false, error: 'Tunggu ' + Math.ceil(waitMs / 1000) + ' detik sebelum mengirim ulang OTP.' };
  }

  var targetWa = getSuperAdminOtpWa_();
  var newOtp = String(Math.floor(100000 + Math.random() * 900000));
  var ttlSec = 300;
  data.otp = newOtp;
  data.expiresAtMs = nowMs + ttlSec * 1000;
  data.lastSentAtMs = nowMs;
  data.attempts = 0;
  cache.put('SA_LOGIN_OTP_' + challengeId, JSON.stringify(data), ttlSec + 30);

  var namaSapaan = formatNotifNameWithUstaz_((data.user && data.user.namaLengkap) || 'Super Admin', 'L');
  var otpMsg =
    '🔐 *[SAPADAI — KIRIM ULANG OTP SUPER ADMIN]*\n\n' +
    'Yth. ' + namaSapaan + ',\n' +
    'Kode OTP baru untuk masuk akun *Super Admin* di perangkat *' + ((data.device && data.device.deviceName) || 'Perangkat') + '*:\n\n' +
    '*' + newOtp + '*\n\n' +
    'Berlaku *5 menit* (sekali pakai). Jangan berikan kode ini kepada siapa pun.';
  var waRes = sendWapisenderMessage_(targetWa, otpMsg, {});
  if (!waRes || !waRes.ok) {
    return { ok: false, error: 'Gagal mengirim ulang OTP WhatsApp. ' + ((waRes && waRes.error) || '') };
  }
  return {
    ok: true,
    challengeId: challengeId,
    maskedWa: maskSuperAdminPhone_(targetWa),
    ttlSeconds: ttlSec,
    expiresAtMs: data.expiresAtMs,
    timestamp: nowWita_()
  };
}

function verifySuperAdminLoginOtp_(payload) {
  var challengeId = String((payload && payload.challengeId) || '').trim();
  var otp = String((payload && payload.otp) || '').replace(/\D/g, '').trim();
  if (!challengeId || otp.length !== 6) {
    return { ok: false, error: 'Masukkan 6 digit kode OTP yang dikirim ke WhatsApp Super Admin.' };
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'SA_LOGIN_OTP_' + challengeId;
  var raw = cache.get(cacheKey);
  if (!raw) {
    return { ok: false, error: 'Sesi OTP telah kedaluwarsa. Silakan ulangi proses masuk.' };
  }
  var data = JSON.parse(raw);
  if (Date.now() > Number(data.expiresAtMs || 0)) {
    cache.remove(cacheKey);
    return { ok: false, error: 'Kode OTP sudah kedaluwarsa. Silakan minta kode OTP baru.' };
  }

  if (String(data.otp) !== otp) {
    data.attempts = Number(data.attempts || 0) + 1;
    if (data.attempts >= 5) {
      cache.remove(cacheKey);
      return { ok: false, error: 'Terlalu banyak percobaan OTP salah. Silakan ulangi login dari awal.' };
    }
    var remSec = Math.max(15, Math.ceil((Number(data.expiresAtMs) - Date.now()) / 1000));
    cache.put(cacheKey, JSON.stringify(data), remSec + 10);
    return { ok: false, error: 'Kode OTP tidak sesuai. Sisa percobaan: ' + (5 - data.attempts) + 'x.' };
  }

  // OTP valid! Hapus challenge sekali pakai dan buat sesi perangkat server-side
  cache.remove(cacheKey);
  var fullUser = data.user;
  var device = normalizeDeviceInfo_((payload && payload.deviceInfo) || data.device);
  var rawSessionToken = generateSecureSuperAdminToken_();
  var tokenHash = sha256Hex_(rawSessionToken);
  var sessionId = 'SAS-' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMddHHmmss') + '-' + Utilities.getUuid().slice(0, 6).toUpperCase();
  var nowStr = nowWita_();

  var nowMs = Date.now();
  var newSess = {
    sessionId: sessionId,
    tokenHash: tokenHash,
    userId: String(fullUser.id || SUPER_ADMIN_PRIMARY_ID),
    namaLengkap: String(fullUser.namaLengkap || 'Super Admin SAPADAI'),
    userName: String(fullUser.namaLengkap || 'Super Admin SAPADAI'),
    deviceName: device.deviceName,
    deviceType: device.deviceType,
    os: device.os,
    browser: device.browser,
    platform: device.platform,
    screenSize: device.screenSize,
    isPwa: device.isPwa,
    userAgent: device.userAgent,
    loginMethod: String(data.loginType || 'wa'),
    loginIdentifier: String(data.userInput || ''),
    loginAt: nowStr,
    loginAtMs: nowMs,
    lastActiveAt: nowStr,
    lastActiveAtMs: nowMs,
    lastTouchMs: nowMs,
    status: 'active',
    revokedAt: '',
    revokedReason: ''
  };

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sessions = readSuperAdminSessions_();
    sessions.unshift(newSess);
    writeSuperAdminSessions_(sessions);
  } finally {
    lock.releaseLock();
  }

  logLoginAttempt_(data.loginType || 'wa', data.userInput || '', 'BERHASIL', 'Login Super Admin sukses dengan OTP · ' + device.deviceName);
  logActivity_({
    actorId: fullUser.id,
    actorName: fullUser.namaLengkap,
    actorRole: 'super_admin',
    module: 'Keamanan Super Admin',
    action: 'LOGIN',
    targetId: sessionId,
    summary: 'Login Super Admin terverifikasi OTP pada perangkat: ' + device.deviceName,
    status: 'BERHASIL',
    waInfo: maskSuperAdminPhone_(getSuperAdminOtpWa_())
  });

  // Notifikasi keamanan singkat ke WA Super Admin setiap login berhasil
  try {
    var targetWa = getSuperAdminOtpWa_();
    var alertMsg =
      '✅ *[SAPADAI — LOGIN SUPER ADMIN BERHASIL]*\n\n' +
      'Akun *Super Admin* baru saja masuk pada:\n' +
      '• Perangkat: *' + device.deviceName + '*\n' +
      '• Waktu: ' + nowStr + '\n' +
      '• ID Sesi: `' + sessionId + '`\n\n' +
      'Jika bukan Anda, segera buka menu *Admin -> Keamanan & Perangkat* untuk mengeluarkan perangkat tersebut.';
    sendWapisenderMessage_(targetWa, alertMsg, {});
  } catch (eNotif) {}

  return {
    ok: true,
    user: fullUser,
    sessionToken: rawSessionToken,
    sessionId: sessionId,
    deviceName: device.deviceName,
    isActive: true,
    statusKeaktifan: fullUser.statusKeaktifan || 'Aktif',
    timestamp: nowStr
  };
}

function verifySuperAdminSession_(payload) {
  var rawToken = String((payload && payload.sessionToken) || '').trim();
  if (!rawToken) {
    return {
      ok: false,
      revoked: true,
      error: 'Sesi Super Admin belum terverifikasi OTP. Silakan masuk kembali menggunakan sandi & kode OTP WhatsApp.'
    };
  }
  var found = findActiveSuperAdminSessionByToken_(rawToken);
  if (!found) {
    return {
      ok: false,
      revoked: true,
      error: 'Sesi Super Admin di perangkat ini telah dikeluarkan atau kedaluwarsa. Silakan masuk kembali dengan OTP.'
    };
  }
  // Perbarui waktu aktif terakhir (maksimal 1x setiap 2 menit agar hemat tulis ke Sheet)
  var nowMs = Date.now();
  var lastMs = Number(found.session.lastTouchMs || 0);
  if (nowMs - lastMs >= 120000) {
    var lock = LockService.getScriptLock();
    if (lock.tryLock(5000)) {
      try {
        var fresh = readSuperAdminSessions_();
        for (var i = 0; i < fresh.length; i++) {
          if (fresh[i] && fresh[i].sessionId === found.session.sessionId && fresh[i].status === 'active') {
            fresh[i].lastActiveAt = nowWita_();
            fresh[i].lastTouchMs = nowMs;
            writeSuperAdminSessions_(fresh);
            break;
          }
        }
      } finally {
        lock.releaseLock();
      }
    }
  }
  return {
    ok: true,
    revoked: false,
    sessionId: found.session.sessionId,
    deviceName: found.session.deviceName,
    timestamp: nowWita_()
  };
}

function listSuperAdminSessions_(payload) {
  var rawToken = String((payload && payload.sessionToken) || '').trim();
  var found = findActiveSuperAdminSessionByToken_(rawToken);
  if (!found) {
    return {
      ok: false,
      revoked: true,
      error: 'Akses ditolak. Sesi Super Admin Anda tidak valid atau telah dikeluarkan.'
    };
  }
  var curId = found.session.sessionId;
  var sanitized = found.sessions.map(function(s) {
    return sanitizeSuperAdminSessionForClient_(s, curId);
  });
  var activeCount = sanitized.filter(function(s) { return s.status === 'active'; }).length;
  var maskedWa = maskSuperAdminPhone_(getSuperAdminOtpWa_());
  return {
    ok: true,
    currentSessionId: curId,
    otpWaMasked: maskedWa,
    maskedOtpWa: maskedWa,
    activeCount: activeCount,
    totalCount: sanitized.length,
    sessions: sanitized,
    timestamp: nowWita_()
  };
}

function requestSuperAdminRevokeOtp_(payload) {
  var rawToken = String((payload && payload.sessionToken) || '').trim();
  var found = findActiveSuperAdminSessionByToken_(rawToken);
  if (!found) {
    return { ok: false, revoked: true, error: 'Sesi Super Admin Anda tidak valid atau telah dikeluarkan.' };
  }
  var revokeAllOthers = Boolean(payload && payload.revokeAllOthers);
  var targetSessionId = String((payload && payload.targetSessionId) || '').trim();

  var targetLabel = '';
  if (revokeAllOthers) {
    var otherCount = found.sessions.filter(function(s) {
      return s && s.status === 'active' && s.sessionId !== found.session.sessionId;
    }).length;
    if (otherCount === 0) {
      return { ok: false, error: 'Tidak ada perangkat aktif lain selain perangkat ini.' };
    }
    targetLabel = 'Semua perangkat aktif lain (' + otherCount + ' perangkat)';
  } else {
    var targetSess = null;
    for (var i = 0; i < found.sessions.length; i++) {
      if (found.sessions[i] && found.sessions[i].sessionId === targetSessionId && found.sessions[i].status === 'active') {
        targetSess = found.sessions[i];
        break;
      }
    }
    if (!targetSess) {
      return { ok: false, error: 'Perangkat target sudah tidak aktif atau tidak ditemukan.' };
    }
    targetLabel = targetSess.deviceName + ' (' + targetSess.sessionId + ')';
  }

  var targetWa = getSuperAdminOtpWa_();
  var challengeId = 'SAR-' + Utilities.getUuid().replace(/-/g, '').slice(0, 20);
  var otp = String(Math.floor(100000 + Math.random() * 900000));
  var ttlSec = 300;
  var expiresAtMs = Date.now() + ttlSec * 1000;

  CacheService.getScriptCache().put('SA_REVOKE_OTP_' + challengeId, JSON.stringify({
    otp: otp,
    expiresAtMs: expiresAtMs,
    attempts: 0,
    requesterSessionId: found.session.sessionId,
    revokeAllOthers: revokeAllOthers,
    targetSessionId: targetSessionId,
    targetLabel: targetLabel
  }), ttlSec + 30);

  var namaSapaan = formatNotifNameWithUstaz_(found.session.userName || 'Super Admin', 'L');
  var otpMsg =
    '🛡️ *[SAPADAI — OTP KELUARKAN PERANGKAT SUPER ADMIN]*\n\n' +
    'Yth. ' + namaSapaan + ',\n' +
    'Konfirmasi pengeluaran paksa sesi Super Admin untuk:\n' +
    '• Target: *' + targetLabel + '*\n' +
    '• Diminta dari: ' + found.session.deviceName + '\n' +
    '• Waktu: ' + nowWita_() + '\n\n' +
    'Kode OTP Konfirmasi:\n' +
    '*' + otp + '*\n\n' +
    'Berlaku *5 menit* (sekali pakai). Jangan berikan kode ini kepada siapa pun.';

  var waRes = sendWapisenderMessage_(targetWa, otpMsg, {});
  if (!waRes || !waRes.ok) {
    return { ok: false, error: 'Gagal mengirim OTP ke WA ' + maskSuperAdminPhone_(targetWa) + '. ' + ((waRes && waRes.error) || '') };
  }

  return {
    ok: true,
    challengeId: challengeId,
    maskedWa: maskSuperAdminPhone_(targetWa),
    targetLabel: targetLabel,
    ttlSeconds: ttlSec,
    expiresAtMs: expiresAtMs,
    timestamp: nowWita_()
  };
}

function confirmSuperAdminRevokeSession_(payload) {
  var rawToken = String((payload && payload.sessionToken) || '').trim();
  var found = findActiveSuperAdminSessionByToken_(rawToken);
  if (!found) {
    return { ok: false, revoked: true, error: 'Sesi Super Admin Anda tidak valid atau telah dikeluarkan.' };
  }
  var challengeId = String((payload && payload.challengeId) || '').trim();
  var otp = String((payload && payload.otp) || '').replace(/\D/g, '').trim();
  if (!challengeId || otp.length !== 6) {
    return { ok: false, error: 'Masukkan 6 digit kode OTP konfirmasi yang dikirim ke WhatsApp Super Admin.' };
  }

  var cache = CacheService.getScriptCache();
  var cacheKey = 'SA_REVOKE_OTP_' + challengeId;
  var raw = cache.get(cacheKey);
  if (!raw) {
    return { ok: false, error: 'Kode OTP konfirmasi sudah kedaluwarsa. Silakan minta ulang OTP.' };
  }
  var data = JSON.parse(raw);
  if (data.requesterSessionId !== found.session.sessionId) {
    return { ok: false, error: 'Permintaan OTP tidak cocok dengan sesi perangkat ini.' };
  }
  if (Date.now() > Number(data.expiresAtMs || 0)) {
    cache.remove(cacheKey);
    return { ok: false, error: 'Kode OTP sudah kedaluwarsa. Silakan minta kode baru.' };
  }
  if (String(data.otp) !== otp) {
    data.attempts = Number(data.attempts || 0) + 1;
    if (data.attempts >= 5) {
      cache.remove(cacheKey);
      return { ok: false, error: 'Terlalu banyak percobaan OTP salah. Silakan minta kode OTP baru.' };
    }
    var remSec = Math.max(15, Math.ceil((Number(data.expiresAtMs) - Date.now()) / 1000));
    cache.put(cacheKey, JSON.stringify(data), remSec + 10);
    return { ok: false, error: 'Kode OTP salah. Sisa percobaan: ' + (5 - data.attempts) + 'x.' };
  }

  cache.remove(cacheKey);
  var revokedCount = 0;
  var selfRevoked = false;
  var nowStr = nowWita_();
  var updatedSessions = [];

  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var list = readSuperAdminSessions_();
    for (var i = 0; i < list.length; i++) {
      var s = list[i];
      if (!s || s.status !== 'active') continue;
      var shouldRevoke = data.revokeAllOthers
        ? (s.sessionId !== found.session.sessionId)
        : (s.sessionId === data.targetSessionId);
      if (shouldRevoke) {
        s.status = 'revoked';
        s.revokedAt = nowStr;
        s.revokedReason = 'Dikeluarkan oleh Super Admin (OTP WA)';
        revokedCount++;
        if (s.sessionId === found.session.sessionId) selfRevoked = true;
      }
    }
    updatedSessions = writeSuperAdminSessions_(list);
  } finally {
    lock.releaseLock();
  }

  logActivity_({
    actorId: found.session.userId,
    actorName: found.session.userName,
    actorRole: 'super_admin',
    module: 'Keamanan Super Admin',
    action: 'REVOKE_SESSION',
    targetId: data.revokeAllOthers ? 'ALL_OTHERS' : data.targetSessionId,
    summary: 'Mengeluarkan ' + revokedCount + ' perangkat Super Admin (' + data.targetLabel + ') dengan verifikasi OTP WA',
    status: 'BERHASIL',
    waInfo: maskSuperAdminPhone_(getSuperAdminOtpWa_())
  });

  return {
    ok: true,
    revokedCount: revokedCount,
    selfRevoked: selfRevoked,
    sessions: updatedSessions.map(function(s) {
      return sanitizeSuperAdminSessionForClient_(s, found.session.sessionId);
    }),
    timestamp: nowStr
  };
}

function logoutSuperAdminSession_(payload) {
  var rawToken = String((payload && payload.sessionToken) || '').trim();
  if (!rawToken) return { ok: true };
  var hash = sha256Hex_(rawToken);
  var lock = LockService.getScriptLock();
  if (lock.tryLock(10000)) {
    try {
      var list = readSuperAdminSessions_();
      for (var i = 0; i < list.length; i++) {
        if (list[i] && list[i].tokenHash === hash && list[i].status === 'active') {
          list[i].status = 'logged_out';
          list[i].revokedAt = nowWita_();
          list[i].revokedReason = 'Keluar (Log Out) mandiri';
          writeSuperAdminSessions_(list);
          break;
        }
      }
    } finally {
      lock.releaseLock();
    }
  }
  return { ok: true, timestamp: nowWita_() };
}

function extractDriveFileId_(url) {
  var s = String(url || '').trim();
  if (!s) return '';
  var m = s.match(/(?:\/d\/|id=|\/file\/d\/)([a-zA-Z0-9_-]{15,})/);
  if (m && m[1]) return m[1];
  if (/^[a-zA-Z0-9_-]{20,}$/.test(s)) return s;
  return '';
}

function buildCleanPhotoFileName_(kind, daiId, nama) {
  var prefix = String(kind || 'PASFOTO').toUpperCase() === 'KTP' ? 'KTP' : 'PASFOTO';
  var cleanId = String(daiId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  var cleanNama = String(nama || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (cleanNama && cleanNama !== cleanId) {
    return prefix + ' - ' + cleanId + ' - ' + cleanNama + '.jpg';
  }
  return prefix + ' - ' + cleanId + '.jpg';
}

function buildTargetFolderIndex_(folder) {
  var index = { byId: {}, byPrefix: {} };
  if (!folder) return index;
  var files = folder.getFiles();
  while (files.hasNext()) {
    var f = files.next();
    var fid = f.getId();
    var fname = String(f.getName() || '').trim().toUpperCase();
    var viewUrl = 'https://drive.google.com/uc?export=view&id=' + fid;
    index.byId[fid] = viewUrl;

    // Kenali prefix rapi: "KTP - SDI..." atau "PASFOTO - SDI..." (juga format lama "FOTO - SDI...")
    var mKtp = fname.match(/^KTP\s*[-_]\s*([A-Z0-9]+)/);
    if (mKtp && mKtp[1] && !index.byPrefix['KTP|' + mKtp[1]]) {
      index.byPrefix['KTP|' + mKtp[1]] = viewUrl;
    }
    var mPas = fname.match(/^(?:PASFOTO|FOTO|WAJAH)\s*[-_]\s*([A-Z0-9]+)/);
    if (mPas && mPas[1] && !index.byPrefix['PASFOTO|' + mPas[1]]) {
      index.byPrefix['PASFOTO|' + mPas[1]] = viewUrl;
    }
  }
  return index;
}

function duplicatePhotoToTargetFolderIfNeeded_(sourceUrl, kind, daiId, nama, targetFolder, folderIndex) {
  var rawUrl = String(sourceUrl || '').trim();
  if (!rawUrl) return { url: '', status: 'none' };

  var srcId = extractDriveFileId_(rawUrl);
  if (!srcId) return { url: rawUrl, status: 'none' };

  var cleanId = String(daiId || '').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
  var normKind = String(kind || 'PASFOTO').toUpperCase() === 'KTP' ? 'KTP' : 'PASFOTO';
  var prefixKey = normKind + '|' + cleanId;

  // 1. Jika file ID sudah berada di folder tujuan, lewati duplikasi
  if (folderIndex && folderIndex.byId[srcId]) {
    return { url: folderIndex.byId[srcId], status: 'skipped' };
  }

  // 2. Jika foto KTP/PASFOTO untuk ID Dai ini sudah ada di folder tujuan, lewati duplikasi
  if (folderIndex && cleanId && folderIndex.byPrefix[prefixKey]) {
    return { url: folderIndex.byPrefix[prefixKey], status: 'skipped' };
  }

  if (!targetFolder) return { url: rawUrl, status: 'error' };

  try {
    var srcFile = DriveApp.getFileById(srcId);
    // Pastikan nama rapi dengan ekstensi asli jika bukan jpg/jpeg
    var baseCleanName = buildCleanPhotoFileName_(normKind, cleanId, nama);
    var srcName = String(srcFile.getName() || '').toLowerCase();
    if (srcName.endsWith('.png')) {
      baseCleanName = baseCleanName.replace(/\.jpg$/i, '.png');
    } else if (srcName.endsWith('.webp')) {
      baseCleanName = baseCleanName.replace(/\.jpg$/i, '.webp');
    }

    var copied = srcFile.makeCopy(baseCleanName, targetFolder);
    try {
      copied.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (shareErr) {}

    var newUrl = 'https://drive.google.com/uc?export=view&id=' + copied.getId();
    if (folderIndex) {
      folderIndex.byId[copied.getId()] = newUrl;
      if (cleanId) folderIndex.byPrefix[prefixKey] = newUrl;
    }
    return { url: newUrl, status: 'copied' };
  } catch (err) {
    return { url: rawUrl, status: 'error', error: String(err) };
  }
}

function uploadProfileImageToDrive_(base64Data, fileName, oldUrl, originalFileName) {
  if (!base64Data || String(base64Data).indexOf('base64,') === -1) return oldUrl || '';
  var mainFolderId = getPhotoTargetFolderId_();
  var drafFolderId = getDrafFolderId_();

  var parts = String(base64Data).split(',');
  var mimeMatch = parts[0].match(/data:([^;]+);/);
  var contentType = mimeMatch ? mimeMatch[1] : 'image/jpeg';
  var decoded = Utilities.base64Decode(parts[1]);
  var ext = inferImageExt_(contentType, originalFileName || fileName);
  var formattedName = String(fileName || 'FOTO.jpg').replace(/\.[a-z0-9]+$/i, '') + ext;
  var rawOriginalName = String(originalFileName || formattedName).replace(/[\\/:*?"<>|]/g, '_');

  // 1. Simpan file ASLI ke folder Draf terlebih dahulu
  if (drafFolderId) {
    try {
      var drafFolder = DriveApp.getFolderById(drafFolderId);
      var tsStamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');
      var drafBlob = Utilities.newBlob(decoded, contentType, tsStamp + '_' + rawOriginalName);
      drafFolder.createFile(drafBlob);
    } catch (eDraf) {
      Logger.log('uploadProfileImageToDrive_ Draf error: ' + eDraf);
    }
  }

  // 2. Hapus file lama di folder KTP/Wajah agar tidak menumpuk (arsip asli tetap aman di Draf)
  if (oldUrl) {
    var oldId = extractDriveFileId_(oldUrl);
    if (oldId) {
      try {
        DriveApp.getFileById(oldId).setTrashed(true);
      } catch (e) {}
    }
  }

  // 3. Simpan salinan terformat ke folder Foto KTP dan Wajah
  var mainFolder = DriveApp.getFolderById(mainFolderId);
  var formattedBlob = Utilities.newBlob(decoded, contentType, formattedName);
  var newFile = mainFolder.createFile(formattedBlob);
  try {
    newFile.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
  } catch (eShare) {}

  return 'https://drive.google.com/uc?export=view&id=' + newFile.getId();
}

function saveProfile_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var daiId = String(payload.dai_id || '').trim().toUpperCase();
    if (!daiId) return { ok: false, error: 'dai_id wajib diisi.' };

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Update_Profil', SAPADAI_SHEETS.Update_Profil);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.dai_id;
    var foundRow = -1;
    var oldObj = {};
    var rbOldProfilRow = null;

    if (sheet.getLastRow() >= 2 && idCol !== undefined) {
      var allVals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = 0; i < allVals.length; i++) {
        if (String(allVals[i][idCol] || '').trim().toUpperCase() === daiId) {
          foundRow = i + 2;
          rbOldProfilRow = {
            key: daiId,
            headers: hm.headers.slice(),
            row: serializeRowForRollback_(allVals[i])
          };
          for (var c = 0; c < hm.headers.length; c++) {
            var hKey = String(hm.headers[c] || '').trim();
            oldObj[hKey] = allVals[i][c];
          }
          break;
        }
      }
    }

    var safeName = String(payload.nama_lengkap_tanpa_gelar || daiId).trim().toUpperCase();
    var ktpUrl = String(payload.foto_ktp_url || oldObj.foto_ktp_url || '').trim();
    var wajahUrl = String(payload.foto_wajah_url || oldObj.foto_wajah_url || '').trim();

    if (payload.base64_ktp) {
      ktpUrl = uploadProfileImageToDrive_(
        payload.base64_ktp,
        buildCleanPhotoFileName_('KTP', daiId, safeName),
        oldObj.foto_ktp_url || '',
        payload.file_name_ktp || ''
      );
    }
    if (payload.base64_wajah) {
      wajahUrl = uploadProfileImageToDrive_(
        payload.base64_wajah,
        buildCleanPhotoFileName_('PASFOTO', daiId, safeName),
        oldObj.foto_wajah_url || '',
        payload.file_name_wajah || ''
      );
    }

    var tsNow = Utilities.formatDate(new Date(), 'Asia/Makassar', 'dd/MM/yyyy HH:mm:ss');
    var phoneKeys = ['istri_1_wa', 'istri_2_wa', 'istri_3_wa', 'istri_4_wa', 'wa_murabbi', 'wa_pimpinan'];
    var textDigitKeys = [
      'nik', 'istri_1_nik', 'istri_2_nik', 'istri_3_nik', 'istri_4_nik',
      'rekening_berkah_mobile', 'nomor_rekening',
      'domisili_prov_id', 'domisili_kabkota_id', 'domisili_kec_id', 'domisili_desakel_id',
      'asal_prov_id', 'asal_kabkota_id', 'asal_kec_id', 'asal_desakel_id'
    ];

    // Kunci Rekening Berkah Mobile: pertahankan nilai yang sudah diisi Admin di sheet
    var existingBerkah = String(oldObj.rekening_berkah_mobile || '').trim().replace(/^'/, '');

    var rowObj = {};
    SAPADAI_SHEETS.Update_Profil.forEach(function(col) {
      if (col === 'timestamp') {
        rowObj[col] = tsNow;
      } else if (col === 'dai_id') {
        rowObj[col] = daiId;
      } else if (col === 'foto_ktp_url') {
        rowObj[col] = ktpUrl;
      } else if (col === 'foto_wajah_url') {
        rowObj[col] = wajahUrl;
      } else if (col === 'rekening_berkah_mobile') {
        var finalBerkah = existingBerkah || String(payload[col] || '').trim().replace(/^'/, '');
        rowObj[col] = finalBerkah ? asSheetTextDigits_(finalBerkah) : '';
      } else if (phoneKeys.indexOf(col) !== -1) {
        rowObj[col] = payload[col] ? asSheetTextPhone_(payload[col]) : '';
      } else if (textDigitKeys.indexOf(col) !== -1) {
        rowObj[col] = payload[col] ? asSheetTextDigits_(payload[col]) : '';
      } else {
        rowObj[col] = payload[col] !== undefined && payload[col] !== null ? payload[col] : '';
      }
    });

    writeRowByHeaderMap_(sheet, hm, foundRow, rowObj);

    // Catat log perubahan (diff) ke Sheet Riwayat_Edit
    var changedCols = [];
    var beforeDiff = {};
    var afterDiff = {};
    SAPADAI_SHEETS.Update_Profil.forEach(function(col) {
      if (col === 'timestamp' || col === 'dai_id') return;
      var oldVal = String(oldObj[col] !== undefined && oldObj[col] !== null ? oldObj[col] : '').trim().replace(/^'/, '');
      var newVal = String(rowObj[col] !== undefined && rowObj[col] !== null ? rowObj[col] : '').trim().replace(/^'/, '');
      if (oldVal !== newVal) {
        changedCols.push(col);
        beforeDiff[col] = oldVal;
        afterDiff[col] = newVal;
      }
    });

    if (changedCols.length > 0 || foundRow === -1) {
      var logSheet = ensureSheetWithHeaders_(ss, 'Riwayat_Edit', SAPADAI_SHEETS.Riwayat_Edit);
      var logHm = getHeaderMap_(logSheet);
      writeRowByHeaderMap_(logSheet, logHm, -1, {
        timestamp: tsNow,
        dai_id: daiId,
        user: String(payload.editor_email || payload.email || daiId),
        perubahan_data: foundRow === -1 ? 'INPUT_BARU (' + changedCols.length + ' kolom)' : changedCols.join(', '),
        data_awal: JSON.stringify(beforeDiff),
        data_perubahan: JSON.stringify(afterDiff)
      });
    }

    // Sinkronkan email & nama_lengkap_tanpa_gelar ke Sheet SDM, Penempatan, dan Akun secara otomatis
    var cleanEmailProf = payload.email ? String(payload.email).trim() : '';
    var cleanNamaTanpaGelar = payload.nama_lengkap_tanpa_gelar
      ? String(payload.nama_lengkap_tanpa_gelar).trim()
      : '';

    if (cleanEmailProf || cleanNamaTanpaGelar) {
      var sdmSheet = resolveSheet_(ss, 'SDM');
      if (sdmSheet && sdmSheet.getLastRow() >= 2) {
        var sdmHm = getHeaderMap_(sdmSheet);
        if (sdmHm.map.id !== undefined) {
          var sIds = sdmSheet.getRange(2, sdmHm.map.id + 1, sdmSheet.getLastRow() - 1, 1).getValues();
          for (var sIdx = 0; sIdx < sIds.length; sIdx++) {
            if (String(sIds[sIdx][0] || '').trim().toUpperCase() === daiId) {
              if (cleanEmailProf && sdmHm.map.email !== undefined) {
                sdmSheet.getRange(sIdx + 2, sdmHm.map.email + 1).setValue(cleanEmailProf);
              }
              if (cleanNamaTanpaGelar && sdmHm.map.namaLengkap !== undefined) {
                sdmSheet.getRange(sIdx + 2, sdmHm.map.namaLengkap + 1).setValue(cleanNamaTanpaGelar);
              }
              break;
            }
          }
        }
      }

      if (cleanNamaTanpaGelar) {
        var penSheetSync = resolveSheet_(ss, 'Penempatan');
        if (penSheetSync && penSheetSync.getLastRow() >= 2) {
          var penHmSync = getHeaderMap_(penSheetSync);
          if (penHmSync.map.ID_Dai !== undefined && penHmSync.map.Nama !== undefined) {
            var pIdsSync = penSheetSync.getRange(2, penHmSync.map.ID_Dai + 1, penSheetSync.getLastRow() - 1, 1).getValues();
            for (var pIdx = 0; pIdx < pIdsSync.length; pIdx++) {
              if (String(pIdsSync[pIdx][0] || '').trim().toUpperCase() === daiId) {
                penSheetSync.getRange(pIdx + 2, penHmSync.map.Nama + 1).setValue(cleanNamaTanpaGelar);
                break;
              }
            }
          }
        }
      }

      var akunSyncObj = {};
      if (cleanEmailProf) akunSyncObj.email = cleanEmailProf;
      if (cleanNamaTanpaGelar) akunSyncObj.nama = cleanNamaTanpaGelar;
      syncAkunRow_(ss, daiId, akunSyncObj);
    }

    if (changedCols.length > 0 || foundRow === -1) {
      logActivity_({
        actorId: daiId,
        actorName: String(payload.nama_lengkap_tanpa_gelar || payload.editor_email || daiId),
        actorRole: 'user',
        module: 'Profil Dai',
        action: foundRow === -1 ? 'TAMBAH' : 'EDIT',
        targetId: daiId,
        summary: foundRow === -1
          ? 'Input profil baru (' + changedCols.length + ' kolom)'
          : 'Mengedit ' + changedCols.length + ' kolom profil: ' + changedCols.slice(0, 5).join(', '),
        beforeJson: JSON.stringify(beforeDiff),
        afterJson: JSON.stringify(afterDiff),
        status: 'BERHASIL',
        emailInfo: String(payload.email || '')
      });

      recordRollbackBatch_(ss, {
        actorId: String(payload.actorId || daiId),
        actorName: String(payload.actorName || payload.nama_lengkap_tanpa_gelar || payload.editor_email || daiId),
        actorRole: String(payload.actorRole || 'user'),
        module: 'Profil Dai',
        operationType: 'PENCATATAN',
        actionLabel: foundRow === -1 ? 'Input Profil Baru' : 'Perbarui Profil',
        summary: (foundRow === -1 ? 'Input profil baru ' : 'Edit profil ') + String(payload.nama_lengkap_tanpa_gelar || daiId) + ' (' + changedCols.length + ' kolom)',
        totalCount: 1,
        addedCount: foundRow === -1 ? 1 : 0,
        updatedCount: foundRow === -1 ? 0 : 1,
        rollbackPayload: {
          version: 1,
          previewSamples: [daiId + ' · ' + String(payload.nama_lengkap_tanpa_gelar || '-') + ' (' + changedCols.slice(0, 4).join(', ') + ')'],
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'Update_Profil',
            keyCol: 'dai_id',
            caseInsensitive: true,
            insertedKeys: foundRow === -1 ? [daiId] : [],
            previousRows: rbOldProfilRow ? [rbOldProfilRow] : []
          }]
        }
      });
    }

    return {
      ok: true,
      dai_id: daiId,
      timestamp: tsNow,
      foto_ktp_url: ktpUrl,
      foto_wajah_url: wajahUrl
    };
  } finally {
    lock.releaseLock();
  }
}

function batchImportProfiles_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) {
      return {
        ok: true,
        added: 0,
        updated: 0,
        photosCopied: 0,
        photosSkipped: 0,
        photoErrors: 0,
        updatedPhotoMap: {}
      };
    }

    var shouldDuplicatePhotos = payload.duplicatePhotos !== false;
    var targetFolder = null;
    var folderIndex = null;
    if (shouldDuplicatePhotos) {
      try {
        targetFolder = DriveApp.getFolderById(getPhotoTargetFolderId_());
        folderIndex = buildTargetFolderIndex_(targetFolder);
      } catch (driveErr) {
        targetFolder = null;
        folderIndex = null;
      }
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Update_Profil', SAPADAI_SHEETS.Update_Profil);
    var hm = getHeaderMap_(sheet);
    var idCol = hm.map.dai_id;
    var berkahCol = hm.map.rekening_berkah_mobile;
    var existingMap = {};
    var existingBerkahMap = {};
    var existingProfRawByKey = {};
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2 && idCol !== undefined) {
      var allExisting = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
      for (var i = 0; i < allExisting.length; i++) {
        var key = String(allExisting[i][idCol] || '').trim().toUpperCase();
        if (key) {
          existingMap[key] = i + 2;
          existingProfRawByKey[key] = allExisting[i];
          if (berkahCol !== undefined) {
            existingBerkahMap[key] = String(allExisting[i][berkahCol] || '').trim().replace(/^'/, '');
          }
        }
      }
    }

    var phoneKeys = ['istri_1_wa', 'istri_2_wa', 'istri_3_wa', 'istri_4_wa', 'wa_murabbi', 'wa_pimpinan'];
    var textDigitKeys = [
      'nik', 'istri_1_nik', 'istri_2_nik', 'istri_3_nik', 'istri_4_nik',
      'rekening_berkah_mobile', 'nomor_rekening',
      'domisili_prov_id', 'domisili_kabkota_id', 'domisili_kec_id', 'domisili_desakel_id',
      'asal_prov_id', 'asal_kabkota_id', 'asal_kec_id', 'asal_desakel_id'
    ];
    var added = 0;
    var updated = 0;
    var photosCopied = 0;
    var photosSkipped = 0;
    var photoErrors = 0;
    var updatedPhotoMap = {};
    var toAppend = [];
    var rbProfInserted = [];
    var rbProfPrev = [];
    var rbProfCaptured = {};
    var rbProfSamples = [];

    rows.forEach(function(r) {
      var did = String(r.dai_id || r.id || '').trim().toUpperCase();
      if (!did) return;

      var rowNama = String(r.nama_lengkap_tanpa_gelar || r.nama_sesuai_ktp || did).trim().toUpperCase();
      var ktpUrl = String(r.foto_ktp_url || '').trim();
      var wajahUrl = String(r.foto_wajah_url || '').trim();

      if (shouldDuplicatePhotos && targetFolder) {
        if (ktpUrl) {
          var ktpRes = duplicatePhotoToTargetFolderIfNeeded_(ktpUrl, 'KTP', did, rowNama, targetFolder, folderIndex);
          ktpUrl = ktpRes.url;
          if (ktpRes.status === 'copied') photosCopied++;
          else if (ktpRes.status === 'skipped') photosSkipped++;
          else if (ktpRes.status === 'error') photoErrors++;
        }
        if (wajahUrl) {
          var wajahRes = duplicatePhotoToTargetFolderIfNeeded_(wajahUrl, 'PASFOTO', did, rowNama, targetFolder, folderIndex);
          wajahUrl = wajahRes.url;
          if (wajahRes.status === 'copied') photosCopied++;
          else if (wajahRes.status === 'skipped') photosSkipped++;
          else if (wajahRes.status === 'error') photoErrors++;
        }
        if (ktpUrl || wajahUrl) {
          updatedPhotoMap[did] = {
            foto_ktp_url: ktpUrl,
            foto_wajah_url: wajahUrl
          };
        }
      }

      var rowArr = hm.headers.map(function(h) {
        var k = String(h || '').trim();
        if (k === 'dai_id') return did;
        if (k === 'foto_ktp_url') return ktpUrl;
        if (k === 'foto_wajah_url') return wajahUrl;
        var v = r[k];
        if (k === 'rekening_berkah_mobile') {
          var cleanIncoming = String(v || '').trim().replace(/^'/, '').replace(/\D/g, '');
          var finalRek = cleanIncoming || existingBerkahMap[did] || '';
          return finalRek ? asSheetTextDigits_(finalRek) : '';
        }
        if (v === undefined || v === null || v === '') return '';
        if (phoneKeys.indexOf(k) !== -1) return asSheetTextPhone_(v);
        if (textDigitKeys.indexOf(k) !== -1) return asSheetTextDigits_(v);
        return v;
      });
      if (rbProfSamples.length < 10) rbProfSamples.push(did + ' · ' + rowNama);
      if (existingMap[did]) {
        if (existingProfRawByKey[did] && !rbProfCaptured[did]) {
          rbProfCaptured[did] = true;
          rbProfPrev.push({ key: did, headers: hm.headers.slice(), row: serializeRowForRollback_(existingProfRawByKey[did]) });
        }
        sheet.getRange(existingMap[did], 1, 1, rowArr.length).setValues([rowArr]);
        updated++;
      } else {
        toAppend.push(rowArr);
        existingMap[did] = lastRow + toAppend.length;
        rbProfInserted.push(did);
        added++;
      }
    });

    if (toAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, toAppend.length, hm.headers.length).setValues(toAppend);
    }

    if (added > 0 || updated > 0) {
      recordRollbackBatch_(ss, {
        actor: payload.actor,
        actorId: payload.actorId,
        actorName: payload.actorName,
        actorRole: payload.actorRole,
        module: 'Profil Dai',
        operationType: 'IMPORT',
        actionLabel: 'Impor Massal Profil Dai',
        fileName: String(payload.fileName || ''),
        summary: 'Impor massal Profil Dai: ' + added + ' baru, ' + updated + ' diperbarui',
        totalCount: added + updated,
        addedCount: added,
        updatedCount: updated,
        rollbackPayload: {
          version: 1,
          previewSamples: rbProfSamples,
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'Update_Profil',
            keyCol: 'dai_id',
            caseInsensitive: true,
            insertedKeys: rbProfInserted,
            previousRows: rbProfPrev
          }]
        }
      });
    }

    return {
      ok: true,
      added: added,
      updated: updated,
      photosCopied: photosCopied,
      photosSkipped: photosSkipped,
      photoErrors: photoErrors,
      updatedPhotoMap: updatedPhotoMap,
      timestamp: nowWita_()
    };
  } finally {
    lock.releaseLock();
  }
}

/**
 * Pembaruan khusus kolom rekening_berkah_mobile di Sheet Update_Profil & SDM (satuan maupun massal).
 */
function batchUpdateBerkahMobile_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    var clearAll = Boolean(payload && payload.clearAll);
    if (!clearAll && rows.length === 0) return { ok: true, updated: 0, added: 0, cleared: 0 };

    var ss = getSpreadsheet_();
    var profSheet = ensureSheetWithHeaders_(ss, 'Update_Profil', SAPADAI_SHEETS.Update_Profil);
    var profHm = getHeaderMap_(profSheet);
    var idCol = profHm.map.dai_id;
    var berkahCol = profHm.map.rekening_berkah_mobile;
    if (idCol === undefined || berkahCol === undefined) {
      return { ok: false, error: 'Kolom dai_id atau rekening_berkah_mobile tidak ditemukan di Sheet Update_Profil.' };
    }

    var lastProfRow = profSheet.getLastRow();
    var profRowsMap = {};
    var profBerkahColVals = [];
    var profDirty = false;
    var rbBerkahSnapshotByDai = {};
    var rbBerkahSamples = [];

    if (lastProfRow >= 2) {
      var profIds = profSheet.getRange(2, idCol + 1, lastProfRow - 1, 1).getValues();
      profBerkahColVals = profSheet.getRange(2, berkahCol + 1, lastProfRow - 1, 1).getValues();
      for (var i = 0; i < profIds.length; i++) {
        var key = String(profIds[i][0] || '').trim().toUpperCase();
        var prevDigitsInit = normalizeRekeningDigitsGas_(profBerkahColVals[i][0] || '');
        if (key) {
          if (!profRowsMap[key]) profRowsMap[key] = [];
          profRowsMap[key].push(i);
          if (clearAll && prevDigitsInit && !rbBerkahSnapshotByDai[key]) {
            rbBerkahSnapshotByDai[key] = { daiId: key, prevRekening: prevDigitsInit, hadProfilRow: true };
          }
        }
        if (clearAll && String(profBerkahColVals[i][0] || '').trim() !== '') {
          profBerkahColVals[i][0] = '';
          profDirty = true;
        }
      }
    }

    // Baca SDM untuk sinkronisasi nama & profilJson secara massal (cepat & aman)
    var sdmSheet = ensureSheetWithHeaders_(ss, 'SDM', SAPADAI_SHEETS.SDM);
    var sdmHm = getHeaderMap_(sdmSheet);
    var lastSdmRow = sdmSheet.getLastRow();
    var sdmInfoMap = {};
    var sdmProfilJsonColVals = [];
    var sdmDirty = false;
    var hasSdmProfilCol = sdmHm.map.profilJson !== undefined;

    if (lastSdmRow >= 2 && sdmHm.map.id !== undefined) {
      var sdmVals = sdmSheet.getRange(2, 1, lastSdmRow - 1, sdmHm.headers.length).getValues();
      for (var s = 0; s < sdmVals.length; s++) {
        var sid = String(sdmVals[s][sdmHm.map.id] || '').trim().toUpperCase();
        var rawJson = hasSdmProfilCol ? String(sdmVals[s][sdmHm.map.profilJson] || '') : '';
        var prevSdmRek = '';
        if (hasSdmProfilCol && rawJson) {
          try {
            var pPeek = JSON.parse(rawJson);
            if (pPeek && pPeek.rekeningBerkahMobile) {
              prevSdmRek = normalizeRekeningDigitsGas_(pPeek.rekeningBerkahMobile);
            }
          } catch (ePeek) {}
        }
        if (hasSdmProfilCol) {
          if (clearAll && rawJson) {
            try {
              var pClear = JSON.parse(rawJson);
              if (pClear && pClear.rekeningBerkahMobile) {
                if (sid && !rbBerkahSnapshotByDai[sid]) {
                  rbBerkahSnapshotByDai[sid] = {
                    daiId: sid,
                    prevRekening: normalizeRekeningDigitsGas_(pClear.rekeningBerkahMobile),
                    hadProfilRow: Boolean(profRowsMap[sid] && profRowsMap[sid].length > 0)
                  };
                }
                pClear.rekeningBerkahMobile = '';
                rawJson = JSON.stringify(pClear);
                sdmDirty = true;
              }
            } catch (eClear) {}
          }
          sdmProfilJsonColVals.push([rawJson]);
        }
        if (sid) {
          sdmInfoMap[sid] = {
            arrIdx: s,
            nama: sdmHm.map.namaLengkap !== undefined ? String(sdmVals[s][sdmHm.map.namaLengkap] || '') : '',
            profilJson: rawJson,
            prevRekening: prevSdmRek
          };
        }
      }
    }

    var tsNow = Utilities.formatDate(new Date(), 'Asia/Makassar', 'dd/MM/yyyy HH:mm:ss');
    var updated = 0;
    var added = 0;
    var cleared = 0;
    var toAppend = [];
    var appendedIndexMap = {};

    rows.forEach(function(item) {
      var did = String(item.dai_id || item.daiId || item.id || '').trim().toUpperCase();
      if (!did) return;
      var cleanRek = String(item.rekening_berkah_mobile || item.rekeningBerkahMobile || '').replace(/\D/g, '');
      var cellVal = cleanRek ? asSheetTextDigits_(cleanRek) : '';

      if (!rbBerkahSnapshotByDai[did]) {
        var hadProf = Boolean(profRowsMap[did] && profRowsMap[did].length > 0);
        var prevRekVal = '';
        if (hadProf) {
          prevRekVal = normalizeRekeningDigitsGas_(profBerkahColVals[profRowsMap[did][0]][0] || '');
        }
        if (!prevRekVal && sdmInfoMap[did] && sdmInfoMap[did].prevRekening) {
          prevRekVal = sdmInfoMap[did].prevRekening;
        }
        rbBerkahSnapshotByDai[did] = {
          daiId: did,
          prevRekening: prevRekVal,
          hadProfilRow: hadProf
        };
      }
      if (rbBerkahSamples.length < 10) {
        var nmSample = (sdmInfoMap[did] && sdmInfoMap[did].nama) ? sdmInfoMap[did].nama : did;
        rbBerkahSamples.push(nmSample + ' (' + did + ') · ' + (cleanRek || 'Dikosongkan'));
      }

      if (profRowsMap[did] && profRowsMap[did].length > 0) {
        profRowsMap[did].forEach(function(arrIdx) {
          profBerkahColVals[arrIdx][0] = cellVal;
          profDirty = true;
        });
        if (cleanRek) updated++;
        else cleared++;
      } else if (appendedIndexMap[did] !== undefined) {
        toAppend[appendedIndexMap[did]][berkahCol] = cellVal;
        if (cleanRek) updated++;
        else cleared++;
      } else if (cleanRek) {
        var sdmRef = sdmInfoMap[did];
        var newRowArr = profHm.headers.map(function(h) {
          var k = String(h || '').trim();
          if (k === 'timestamp') return tsNow;
          if (k === 'dai_id') return did;
          if (k === 'nama_lengkap_tanpa_gelar') return sdmRef ? sdmRef.nama.toUpperCase() : '';
          if (k === 'rekening_berkah_mobile') return cellVal;
          return '';
        });
        appendedIndexMap[did] = toAppend.length;
        toAppend.push(newRowArr);
        added++;
      } else {
        cleared++;
      }

      // Sinkronkan juga ke profilJson di Sheet SDM bila baris SDM ditemukan
      var sInfo = sdmInfoMap[did];
      if (sInfo && hasSdmProfilCol) {
        var pObj = {};
        try { pObj = sInfo.profilJson ? JSON.parse(sInfo.profilJson) : {}; } catch (e) { pObj = {}; }
        pObj.rekeningBerkahMobile = cleanRek;
        var nextJson = JSON.stringify(pObj);
        sInfo.profilJson = nextJson;
        sdmProfilJsonColVals[sInfo.arrIdx][0] = nextJson;
        sdmDirty = true;
      }
    });

    if (profDirty && profBerkahColVals.length > 0) {
      profSheet.getRange(2, berkahCol + 1, profBerkahColVals.length, 1).setValues(profBerkahColVals);
    }

    if (toAppend.length > 0) {
      profSheet.getRange(profSheet.getLastRow() + 1, 1, toAppend.length, profHm.headers.length).setValues(toAppend);
    }

    if (sdmDirty && hasSdmProfilCol && sdmProfilJsonColVals.length > 0) {
      sdmSheet.getRange(2, sdmHm.map.profilJson + 1, sdmProfilJsonColVals.length, 1).setValues(sdmProfilJsonColVals);
    }

    var rbEntries = Object.keys(rbBerkahSnapshotByDai).map(function(k) { return rbBerkahSnapshotByDai[k]; });
    if (rbEntries.length > 0) {
      var isImportOp = Boolean(payload && payload.fileName) || (rows.length > 1 && !clearAll && cleared === 0);
      var actionLbl = clearAll
        ? 'Hapus Seluruh Rekening Berkah'
        : (isImportOp
          ? 'Impor Rekening Berkah'
          : (cleared > 0 && added === 0 && updated === 0 ? 'Hapus Rekening Berkah' : 'Ubah Rekening Berkah'));
      var summaryTxt = clearAll
        ? ('Hapus seluruh ' + rbEntries.length + ' nomor Rekening Berkah')
        : (actionLbl + ': ' + added + ' baru, ' + updated + ' diperbarui' + (cleared > 0 ? ', ' + cleared + ' dikosongkan' : ''));
      if (clearAll && rbBerkahSamples.length === 0) {
        rbEntries.slice(0, 10).forEach(function(ent) {
          var nmS = (sdmInfoMap[ent.daiId] && sdmInfoMap[ent.daiId].nama) ? sdmInfoMap[ent.daiId].nama : ent.daiId;
          rbBerkahSamples.push(nmS + ' (' + ent.daiId + ') · Sebelumnya: ' + (ent.prevRekening || '-'));
        });
      }
      recordRollbackBatch_(ss, {
        actor: payload.actor,
        actorId: payload.actorId,
        actorName: payload.actorName,
        actorRole: payload.actorRole,
        module: 'Rekening Berkah',
        operationType: isImportOp ? 'IMPORT' : 'PENCATATAN',
        actionLabel: actionLbl,
        fileName: String((payload && payload.fileName) || ''),
        summary: summaryTxt,
        totalCount: rbEntries.length,
        addedCount: added,
        updatedCount: updated,
        deletedCount: clearAll ? rbEntries.length : cleared,
        rollbackPayload: {
          version: 1,
          previewSamples: rbBerkahSamples,
          ops: [{
            type: 'berkah_mobile',
            entries: rbEntries
          }]
        }
      });
    }

    return { ok: true, updated: updated, added: added, cleared: cleared, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   WAPISENDER GATEWAY CLIENT
   ============================================================================ */

function maskSecret_(raw) {
  var s = String(raw || '').trim();
  if (!s) return 'Belum diatur';
  if (s.length <= 6) return '••••' + s.slice(-2);
  return s.slice(0, 4) + '••••' + s.slice(-4);
}

function constantTimeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function verifyOptionalApiToken_(body) {
  var expected = getProp_('SAPADAI_API_TOKEN', '').trim();
  if (!expected) return { ok: true };
  var provided = String((body && (body.adminToken || body.token || (body.payload && body.payload.adminToken))) || '').trim();
  if (!provided || !constantTimeEqual_(provided, expected)) {
    return { ok: false, error: 'Akses ditolak: token keamanan API tidak valid.' };
  }
  return { ok: true };
}

/* ============================================================================
   HAK AKSES MENU WHATSAPP UNTUK ADMIN (DIATUR SUPER ADMIN)
   ============================================================================ */

var DEFAULT_WA_ADMIN_FEATURE_MAP = {
  connect: false,
  live_chat: true,
  cek_nomor: true,
  groups: true,
  kirim_pesan: true,
  riwayat_bc: true,
  auto_notif: false
};

function normalizeWaFeatureFlags_(raw) {
  var src = (raw && typeof raw === 'object') ? raw : {};
  return {
    connect: Boolean(src.connect === true),
    live_chat: src.live_chat !== undefined ? Boolean(src.live_chat) : DEFAULT_WA_ADMIN_FEATURE_MAP.live_chat,
    cek_nomor: src.cek_nomor !== undefined ? Boolean(src.cek_nomor) : DEFAULT_WA_ADMIN_FEATURE_MAP.cek_nomor,
    groups: src.groups !== undefined ? Boolean(src.groups) : DEFAULT_WA_ADMIN_FEATURE_MAP.groups,
    kirim_pesan: src.kirim_pesan !== undefined ? Boolean(src.kirim_pesan) : DEFAULT_WA_ADMIN_FEATURE_MAP.kirim_pesan,
    riwayat_bc: src.riwayat_bc !== undefined ? Boolean(src.riwayat_bc) : DEFAULT_WA_ADMIN_FEATURE_MAP.riwayat_bc,
    auto_notif: Boolean(src.auto_notif === true)
  };
}

function getWaAdminPermissions_() {
  var defCfg = {
    defaultAdminPermissions: Object.assign({}, DEFAULT_WA_ADMIN_FEATURE_MAP),
    byAdminId: {},
    updatedAt: '',
    updatedBy: ''
  };
  try {
    var raw = readSettingJsonFromSheet_('WA_ADMIN_PERMISSIONS');
    if (raw && typeof raw === 'object') {
      var byAdmin = {};
      if (raw.byAdminId && typeof raw.byAdminId === 'object') {
        Object.keys(raw.byAdminId).forEach(function(aid) {
          var k = String(aid || '').trim();
          if (k) byAdmin[k] = normalizeWaFeatureFlags_(raw.byAdminId[aid]);
        });
      }
      return {
        ok: true,
        config: {
          defaultAdminPermissions: normalizeWaFeatureFlags_(raw.defaultAdminPermissions),
          byAdminId: byAdmin,
          updatedAt: String(raw.updatedAt || ''),
          updatedBy: String(raw.updatedBy || '')
        },
        timestamp: nowWita_()
      };
    }
  } catch (e) {}
  return { ok: true, config: defCfg, timestamp: nowWita_() };
}

function saveWaAdminPermissions_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin') {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat mengatur hak akses menu WhatsApp Admin.' };
  }
  var cfgIn = (payload && payload.config) || payload || {};
  var byAdmin = {};
  if (cfgIn.byAdminId && typeof cfgIn.byAdminId === 'object') {
    Object.keys(cfgIn.byAdminId).forEach(function(aid) {
      var k = String(aid || '').trim();
      if (k) byAdmin[k] = normalizeWaFeatureFlags_(cfgIn.byAdminId[aid]);
    });
  }
  var cleanCfg = {
    defaultAdminPermissions: normalizeWaFeatureFlags_(cfgIn.defaultAdminPermissions),
    byAdminId: byAdmin,
    updatedAt: nowWita_(),
    updatedBy: String((payload && payload.actorName) || 'Super Admin')
  };
  upsertSettingRowsToSheet_([{
    kode: 'WA_ADMIN_PERMISSIONS',
    menu: 'WhatsApp',
    nama_pengaturan: 'Hak Akses Menu WhatsApp untuk Admin',
    ringkasan_nilai: 'Override per Admin: ' + Object.keys(byAdmin).length + ' akun',
    nilai_json: JSON.stringify(cleanCfg),
    diperbarui_pada: cleanCfg.updatedAt,
    diperbarui_oleh: cleanCfg.updatedBy
  }]);
  try {
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: cleanCfg.updatedBy,
      actorRole: 'super_admin',
      module: 'WhatsApp',
      action: 'EDIT',
      targetId: 'WA_ADMIN_PERMISSIONS',
      summary: 'Memperbarui hak akses menu WhatsApp untuk Admin (' + Object.keys(byAdmin).length + ' pengaturan khusus)',
      status: 'BERHASIL'
    });
  } catch (eLog) {}
  return { ok: true, config: cleanCfg, savedToSheet: '17_Pengaturan_Sistem', timestamp: cleanCfg.updatedAt };
}

/* ==========================================================================
   MOBILE APP (PWA) INSTALL TRACKING, POPUP BERANDA & PUSH NOTIFIKASI
   ========================================================================== */

var DEFAULT_APP_PUSH_POPUP_CONFIG = {
  enabled: true,
  frequency: 'every_visit',
  hideWhenBothActive: true,
  targetRoles: 'all',
  customTitle: 'Pasang Aplikasi & Aktifkan Notifikasi SAPADAI',
  customMessage: 'Pasang SAPADAI ke layar utama HP Anda agar akses lebih cepat seperti aplikasi mobile, serta aktifkan notifikasi untuk menerima pengumuman penting dari Lajnah Dai.',
  updatedAt: '',
  updatedBy: ''
};

function normalizeAppPushPopupConfig_(raw) {
  var src = (raw && typeof raw === 'object') ? raw : {};
  var freq = String(src.frequency || DEFAULT_APP_PUSH_POPUP_CONFIG.frequency).trim();
  if (['every_visit', 'once_per_session', 'once_per_day', 'disabled'].indexOf(freq) === -1) {
    freq = 'every_visit';
  }
  var targetRoles = String(src.targetRoles || 'all').trim();
  if (['all', 'dai_only'].indexOf(targetRoles) === -1) {
    targetRoles = 'all';
  }
  return {
    enabled: src.enabled !== undefined ? Boolean(src.enabled) : true,
    frequency: freq,
    hideWhenBothActive: src.hideWhenBothActive !== undefined ? Boolean(src.hideWhenBothActive) : true,
    targetRoles: targetRoles,
    customTitle: String(src.customTitle || DEFAULT_APP_PUSH_POPUP_CONFIG.customTitle).trim().slice(0, 140),
    customMessage: String(src.customMessage || DEFAULT_APP_PUSH_POPUP_CONFIG.customMessage).trim().slice(0, 600),
    updatedAt: String(src.updatedAt || ''),
    updatedBy: String(src.updatedBy || '')
  };
}

function getAppPushConfig_() {
  try {
    var raw = readSettingJsonFromSheet_('APP_PUSH_POPUP_CONFIG');
    if (raw && typeof raw === 'object') {
      return { ok: true, config: normalizeAppPushPopupConfig_(raw), timestamp: nowWita_() };
    }
  } catch (e) {}
  return { ok: true, config: normalizeAppPushPopupConfig_(DEFAULT_APP_PUSH_POPUP_CONFIG), timestamp: nowWita_() };
}

function saveAppPushConfig_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin') {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat mengatur pop-up aplikasi di Beranda.' };
  }
  var cfgIn = (payload && payload.config) || payload || {};
  var clean = normalizeAppPushPopupConfig_(cfgIn);
  clean.updatedAt = nowWita_();
  clean.updatedBy = String((payload && payload.actorName) || 'Super Admin');

  var freqLabelMap = {
    every_visit: 'Setiap login / buka Beranda',
    once_per_session: 'Sekali per sesi login',
    once_per_day: 'Sekali sehari',
    disabled: 'Nonaktif'
  };
  upsertSettingRowsToSheet_([{
    kode: 'APP_PUSH_POPUP_CONFIG',
    menu: 'Notifikasi & Aplikasi',
    nama_pengaturan: 'Pengaturan Pop-up Install App & Notifikasi Beranda',
    ringkasan_nilai: (clean.enabled ? 'Aktif' : 'Nonaktif') + ' · ' + (freqLabelMap[clean.frequency] || clean.frequency),
    nilai_json: JSON.stringify(clean),
    diperbarui_pada: clean.updatedAt,
    diperbarui_oleh: clean.updatedBy
  }]);
  try {
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: clean.updatedBy,
      actorRole: 'super_admin',
      module: 'Notifikasi & Aplikasi',
      action: 'EDIT',
      targetId: 'APP_PUSH_POPUP_CONFIG',
      summary: 'Memperbarui pengaturan pop-up Install App & Notifikasi Beranda (' + (clean.enabled ? 'Aktif' : 'Nonaktif') + ')',
      status: 'BERHASIL'
    });
  } catch (eLog) {}
  return { ok: true, config: clean, timestamp: clean.updatedAt };
}

function parseBoolLoose_(v) {
  if (v === true) return true;
  if (v === false || v === null || v === undefined) return false;
  var s = String(v).trim().toLowerCase();
  return s === 'true' || s === '1' || s === 'ya' || s === 'yes';
}

function reportUserAppDeviceStatus_(payload) {
  var uid = String((payload && payload.userId) || '').trim().toUpperCase();
  if (!uid) return { ok: false, error: 'ID Pengguna tidak valid.' };

  var nowStr = nowWita_();
  var isStandalone = Boolean(payload.isStandalone);
  var installedNow = Boolean(payload.installedApp) || isStandalone;
  var isMobileDevice = Boolean(payload.isMobileDevice);
  var loggedViaMobileAppNow = Boolean(payload.loggedInViaMobileApp) || isStandalone;
  var isLoginEvent = Boolean(payload.isLoginEvent);
  var notifPerm = String(payload.notificationPermission || 'default').trim().toLowerCase();
  if (['granted', 'denied', 'default', 'unsupported'].indexOf(notifPerm) === -1) {
    notifPerm = 'default';
  }
  var platform = String(payload.platform || (isMobileDevice ? 'Mobile' : 'Desktop')).trim().slice(0, 60);
  var accessMode = isStandalone ? 'Mobile App (PWA)' : 'Browser Web';
  var uaShort = String(payload.userAgentShort || '').trim().slice(0, 140);
  var buildId = String(payload.appBuildId || '').trim().slice(0, 40);

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'AppDeviceStatus', SAPADAI_SHEETS.AppDeviceStatus);
    var hm = getHeaderMap_(sheet);
    var lastRow = sheet.getLastRow();
    var foundRow = -1;
    var existing = null;

    if (lastRow >= 2) {
      var rows = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
      var uidCol = findHeaderCol_(hm, ['userId', 'userid']);
      for (var i = 0; i < rows.length; i++) {
        var rUid = String(uidCol >= 0 ? rows[i][uidCol] : rows[i][0] || '').trim().toUpperCase();
        if (rUid === uid) {
          foundRow = i + 2;
          existing = {};
          hm.headers.forEach(function(h, idx) {
            existing[String(h).trim()] = rows[i][idx];
          });
          break;
        }
      }
    }

    var prevInstalled = existing ? parseBoolLoose_(existing.installedApp) : false;
    var prevMobileLogin = existing ? parseBoolLoose_(existing.loggedInViaMobileApp) : false;
    var prevNotifPerm = existing ? String(existing.notificationPermission || '').trim().toLowerCase() : '';
    var prevTotalLogins = existing ? Number(existing.totalLogins || 0) : 0;
    var prevMobileLogins = existing ? Number(existing.mobileAppLogins || 0) : 0;

    var finalInstalled = prevInstalled || installedNow;
    var finalMobileLogin = prevMobileLogin || loggedViaMobileAppNow;
    var finalNotifPerm = (prevNotifPerm === 'granted' && (!isStandalone || notifPerm !== 'denied'))
      ? 'granted'
      : notifPerm;
    var nextTotalLogins = prevTotalLogins + (isLoginEvent || !existing ? 1 : 0);
    var nextMobileLogins = prevMobileLogins + ((isLoginEvent || !prevMobileLogin) && loggedViaMobileAppNow ? 1 : 0);

    var record = {
      userId: uid,
      namaLengkap: String(payload.namaLengkap || (existing && existing.namaLengkap) || '').trim(),
      role: String(payload.role || (existing && existing.role) || '').trim(),
      gender: String(payload.gender || (existing && existing.gender) || '').trim(),
      installedApp: finalInstalled ? 'TRUE' : 'FALSE',
      installedAt: (existing && existing.installedAt) ? String(existing.installedAt) : (finalInstalled ? nowStr : ''),
      loggedInViaMobileApp: finalMobileLogin ? 'TRUE' : 'FALSE',
      lastMobileAppLoginAt: loggedViaMobileAppNow ? nowStr : String((existing && existing.lastMobileAppLoginAt) || ''),
      lastBrowserLoginAt: !isStandalone ? nowStr : String((existing && existing.lastBrowserLoginAt) || ''),
      lastAccessMode: accessMode,
      lastPlatform: platform,
      notificationPermission: finalNotifPerm,
      notificationEnabledAt: finalNotifPerm === 'granted'
        ? String((existing && existing.notificationEnabledAt) || nowStr)
        : String((existing && existing.notificationEnabledAt) || ''),
      totalLogins: nextTotalLogins,
      mobileAppLogins: nextMobileLogins,
      userAgentShort: uaShort || String((existing && existing.userAgentShort) || ''),
      appBuildId: buildId || String((existing && existing.appBuildId) || ''),
      updatedAt: nowStr
    };

    writeRowByHeaderMap_(sheet, hm, foundRow, record);
    try { SpreadsheetApp.flush(); } catch (eFlush) {}
    return {
      ok: true,
      item: {
        userId: record.userId,
        namaLengkap: record.namaLengkap,
        role: record.role,
        gender: record.gender,
        installedApp: finalInstalled,
        installedAt: record.installedAt,
        loggedInViaMobileApp: finalMobileLogin,
        lastMobileAppLoginAt: record.lastMobileAppLoginAt,
        lastBrowserLoginAt: record.lastBrowserLoginAt,
        lastAccessMode: record.lastAccessMode,
        lastPlatform: record.lastPlatform,
        notificationPermission: record.notificationPermission,
        notificationEnabledAt: record.notificationEnabledAt,
        totalLogins: nextTotalLogins,
        mobileAppLogins: nextMobileLogins,
        userAgentShort: record.userAgentShort,
        appBuildId: record.appBuildId,
        updatedAt: record.updatedAt
      },
      timestamp: nowStr
    };
  } finally {
    lock.releaseLock();
  }
}

function listAppDeviceStatus_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin' && role !== 'admin' && role !== 'admin_muslimah') {
    return { ok: false, items: [], error: 'Akses ditolak: hanya Admin dan Super Admin yang dapat melihat data instalasi aplikasi.' };
  }
  var rawRows = readSheetObjects_('AppDeviceStatus', true, false);
  var items = rawRows.map(function(r) {
    return {
      userId: String(r.userId || '').trim().toUpperCase(),
      namaLengkap: String(r.namaLengkap || '').trim(),
      role: String(r.role || '').trim(),
      gender: String(r.gender || '').trim(),
      installedApp: parseBoolLoose_(r.installedApp),
      installedAt: String(r.installedAt || ''),
      loggedInViaMobileApp: parseBoolLoose_(r.loggedInViaMobileApp),
      lastMobileAppLoginAt: String(r.lastMobileAppLoginAt || ''),
      lastBrowserLoginAt: String(r.lastBrowserLoginAt || ''),
      lastAccessMode: String(r.lastAccessMode || ''),
      lastPlatform: String(r.lastPlatform || ''),
      notificationPermission: String(r.notificationPermission || 'default'),
      notificationEnabledAt: String(r.notificationEnabledAt || ''),
      totalLogins: Number(r.totalLogins || 0),
      mobileAppLogins: Number(r.mobileAppLogins || 0),
      userAgentShort: String(r.userAgentShort || ''),
      appBuildId: String(r.appBuildId || ''),
      updatedAt: String(r.updatedAt || '')
    };
  }).filter(function(x) { return Boolean(x.userId); });
  return { ok: true, items: items, timestamp: nowWita_() };
}

function createPushNotification_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin' && role !== 'admin' && role !== 'admin_muslimah') {
    return { ok: false, error: 'Akses ditolak: hanya Admin dan Super Admin yang dapat mengirim Push Notifikasi.' };
  }
  var title = String((payload && payload.title) || '').trim().slice(0, 140);
  var body = String((payload && payload.body) || '').trim().slice(0, 1000);
  if (!title || !body) {
    return { ok: false, error: 'Judul dan isi pesan push notifikasi wajib diisi.' };
  }
  var priority = String((payload && payload.priority) || 'normal').trim().toLowerCase();
  if (['normal', 'penting', 'mendesak'].indexOf(priority) === -1) priority = 'normal';
  var targetMenu = String((payload && payload.targetMenu) || 'dashboard').trim().slice(0, 60);
  var targetType = String((payload && payload.targetType) || 'all').trim().toLowerCase();
  if (['all', 'kelompok', 'provinsi', 'person'].indexOf(targetType) === -1) targetType = 'person';
  var targetSummary = String((payload && payload.targetSummary) || '').trim().slice(0, 220);

  var rawIds = Array.isArray(payload.targetUserIds) ? payload.targetUserIds : [];
  var cleanIdsMap = {};
  var cleanIds = [];
  rawIds.forEach(function(id) {
    var norm = String(id || '').trim().toUpperCase();
    if (norm && !cleanIdsMap[norm]) {
      cleanIdsMap[norm] = true;
      cleanIds.push(norm);
    }
  });
  if (targetType !== 'all' && cleanIds.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 penerima untuk mengirim Push Notifikasi.' };
  }

  // Multi-channel support: ['app', 'wa', 'email']
  var rawChannels = Array.isArray(payload.channels) ? payload.channels : ['app'];
  var validChannelSet = {};
  var channels = [];
  rawChannels.forEach(function(ch) {
    var c = String(ch || '').trim().toLowerCase();
    if ((c === 'app' || c === 'wa' || c === 'email') && !validChannelSet[c]) {
      validChannelSet[c] = true;
      channels.push(c);
    }
  });
  if (channels.length === 0) channels = ['app'];

  var useApp = Boolean(validChannelSet.app);
  var useWa = Boolean(validChannelSet.wa);
  var useEmail = Boolean(validChannelSet.email);

  var recipientCount = Number(payload.recipientCount || cleanIds.length || 0);
  var nowStr = nowWita_();
  var nowMs = new Date().getTime();
  var notifId = 'NOTIF-' + nowMs + '-' + Math.floor(100 + Math.random() * 900);
  var senderId = String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID).trim();
  var senderName = String((payload && payload.actorName) || 'Admin').trim();

  var delivery = {
    appCount: useApp ? recipientCount : 0,
    waQueued: 0,
    waSent: 0,
    waSkipped: 0,
    waError: '',
    emailSent: 0,
    emailFailed: 0,
    emailSkipped: 0,
    emailError: ''
  };

  // Resolve target contact info (WA & Email) from SDM + Akun when WA or Email channel is selected
  if (useWa || useEmail) {
    var contactsById = {};
    try {
      var akunAll = readSheetObjects_('Akun', false);
      akunAll.forEach(function(a) {
        var aid = cleanSheetText_(a.ID || a.id).toUpperCase();
        if (!aid) return;
        contactsById[aid] = {
          id: aid,
          nama: String(a.Nama || aid).trim(),
          wa: normalizeWhatsApp_(a.WA || ''),
          email: String(a.Email || '').trim()
        };
      });
      var sdmAll = readSheetObjects_('SDM', false);
      sdmAll.forEach(function(s) {
        var sid = cleanSheetText_(s.id || s.ID).toUpperCase();
        if (!sid) return;
        if (!contactsById[sid]) {
          contactsById[sid] = {
            id: sid,
            nama: String(s.namaLengkap || sid).trim(),
            wa: normalizeWhatsApp_(s.whatsapp || ''),
            email: String(s.email || '').trim()
          };
        } else {
          if (!contactsById[sid].wa && s.whatsapp) contactsById[sid].wa = normalizeWhatsApp_(s.whatsapp);
          if (!contactsById[sid].email && s.email) contactsById[sid].email = String(s.email).trim();
          if (s.namaLengkap) contactsById[sid].nama = String(s.namaLengkap).trim();
        }
      });
    } catch (eContacts) {}

    var targetContacts = [];
    if (cleanIds.length > 0) {
      cleanIds.forEach(function(uid) {
        if (contactsById[uid]) targetContacts.push(contactsById[uid]);
      });
    } else if (targetType === 'all') {
      Object.keys(contactsById).forEach(function(uid) {
        targetContacts.push(contactsById[uid]);
      });
    }

    // 1) WhatsApp Channel
    if (useWa) {
      var waRecipients = [];
      var seenWa = {};
      targetContacts.forEach(function(c) {
        if (c.wa && c.wa.length >= 10 && !seenWa[c.wa]) {
          seenWa[c.wa] = true;
          waRecipients.push({ phone: c.wa, name: c.nama });
        } else if (!c.wa) {
          delivery.waSkipped++;
        }
      });

      var lpPush = getEffectiveLinkPreviewConfig_();
      var pushPortalUrl = (lpPush && lpPush.defaultUrl) ? lpPush.defaultUrl : 'https://sapadai.web.id';
      var waText =
        '*[SAPADAI — ' + (priority === 'mendesak' ? 'MENDESAK' : (priority === 'penting' ? 'PENTING' : 'PENGUMUMAN')) + ']*\n' +
        '*' + title + '*\n\n' +
        body + '\n\n' +
        '_Dikirim oleh ' + senderName + '_\n' +
        pushPortalUrl;

      if (waRecipients.length > 0) {
        var sessionId = wagateResolveSessionId_(payload);
        if (!sessionId) {
          delivery.waError = 'Perangkat WA belum terhubung.';
        } else if (waRecipients.length <= 5) {
          for (var wi = 0; wi < waRecipients.length; wi++) {
            var wr = sendWapisenderMessage_(waRecipients[wi].phone, waText, {});
            if (wr && wr.ok) {
              delivery.waSent++;
            } else {
              delivery.waError = (wr && wr.error) || delivery.waError || 'Sebagian WA gagal dikirim.';
            }
            if (wi < waRecipients.length - 1) Utilities.sleep(1200);
          }
        } else {
          // Gunakan WAGate broadcast agar aman untuk jumlah besar (bertahap dengan jeda anti-blokir)
          var bcPayload = {
            sessionId: sessionId,
            name: ('Notif: ' + title).slice(0, 80),
            message: sanitizeWaMessageLinks_(waText),
            recipients: waRecipients.slice(0, 1000),
            delayMin: 3,
            delayMax: 7,
            linkPreview: Boolean(lpPush.enabled && lpPush.enableWaJapri)
          };
          var bcRes = wagateApiRequest_('POST', '/broadcast/create', bcPayload);
          if (bcRes && bcRes.ok) {
            delivery.waQueued = waRecipients.length;
          } else {
            // Fallback ke antrean WANotifQueue GAS
            var qItems = waRecipients.slice(0, 300).map(function(rcp) {
              return {
                eventKey: 'unified_notif',
                targetType: 'dai',
                target: rcp.phone,
                targetName: rcp.name,
                message: waText
              };
            });
            var enqRes = enqueueRawWaMessages_(qItems, 3000, 1500);
            delivery.waQueued = enqRes.enqueued || 0;
            if (delivery.waQueued === 0) {
              delivery.waError = (bcRes && bcRes.error) || 'Gagal memasukkan antrean WA.';
            }
          }
        }
      }
    }

    // 2) Email Channel (lajnahdai.dpp@gmail.com)
    if (useEmail) {
      var emailTargets = [];
      var seenEmail = {};
      targetContacts.forEach(function(c) {
        var em = String(c.email || '').trim().toLowerCase();
        if (em && em.indexOf('@') !== -1 && !seenEmail[em]) {
          seenEmail[em] = true;
          emailTargets.push({ email: em, name: c.nama });
        } else if (!em) {
          delivery.emailSkipped++;
        }
      });

      var lpMailPush = getEffectiveLinkPreviewConfig_();
      var mailPortalUrl = (lpMailPush && lpMailPush.defaultUrl) ? lpMailPush.defaultUrl : 'https://sapadai.web.id';
      var emailSubj = '[SAPADAI' + (priority === 'mendesak' ? ' · MENDESAK' : (priority === 'penting' ? ' · PENTING' : '')) + '] ' + title;
      var safeTitle = title.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
      var safeBodyHtml = linkifyEmailHtmlUrls_(body.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/\n/g, '<br>'));
      var previewCardsPush = buildEmailLinkPreviewCardsHtml_(body + '\n' + mailPortalUrl, lpMailPush);
      var emailHtml =
        '<div style="font-family:Montserrat,Arial,sans-serif;max-width:600px;padding:24px;border:1px solid #d5e2df;border-radius:16px;background:#ffffff;">' +
        '<div style="font-size:11px;font-weight:700;color:#016a5c;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:6px;">SAPADAI · Lajnah Dai DPP Wahdah Islamiyah</div>' +
        '<h2 style="color:#0f172a;margin:0 0 12px;font-size:18px;">' + safeTitle + '</h2>' +
        '<div style="color:#334155;font-size:14px;line-height:1.65;">' + safeBodyHtml + '</div>' +
        previewCardsPush +
        '<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;">' +
        '<div style="font-size:12px;color:#64748b;">Dikirim oleh <strong>' + senderName + '</strong> melalui <a href="' + escapeEmailAttr_(mailPortalUrl) + '" style="color:#016a5c;font-weight:700;">SAPADAI</a>.</div>' +
        '</div>';

      // Kirim dalam batch BCC (maks 40 email/batch) agar hemat kuota & cepat selesai dalam batas waktu GAS
      var maxEmails = Math.min(emailTargets.length, 400);
      var bccChunkSize = 40;
      var propsEmail = PropertiesService.getScriptProperties();
      var fromAlias = String(propsEmail.getProperty('EMAIL_SENDER_ALIAS') || 'lajnahdai.dpp@gmail.com').trim();
      var senderDisp = String(propsEmail.getProperty('EMAIL_SENDER_NAME') || 'SAPADAI — Lajnah Dai DPP WI').trim();

      if (maxEmails === 1) {
        var singleEm = sendSapadaiEmail_(emailTargets[0].email, emailSubj, body, emailHtml, fromAlias, senderDisp);
        if (singleEm && singleEm.ok) {
          delivery.emailSent = 1;
        } else {
          delivery.emailFailed = 1;
          delivery.emailError = (singleEm && singleEm.error) || 'Gagal mengirim email.';
        }
      } else if (maxEmails > 1) {
        var effectiveMail = '';
        try { effectiveMail = String(Session.getEffectiveUser().getEmail() || '').trim(); } catch (eEff) {}
        var aliasAllowed = false;
        try {
          var aliasList = GmailApp.getAliases();
          var aliasLower = fromAlias.toLowerCase();
          aliasAllowed = effectiveMail.toLowerCase() === aliasLower ||
            aliasList.some(function(a) { return String(a || '').toLowerCase() === aliasLower; });
        } catch (eAl) {}

        for (var ei = 0; ei < maxEmails; ei += bccChunkSize) {
          var chunkEmails = emailTargets.slice(ei, ei + bccChunkSize).map(function(x) { return x.email; });
          try {
            var mailOpts = {
              name: senderDisp,
              htmlBody: emailHtml,
              bcc: chunkEmails.join(','),
              replyTo: fromAlias
            };
            if (aliasAllowed && fromAlias) {
              mailOpts.from = fromAlias;
            }
            GmailApp.sendEmail(effectiveMail || fromAlias, emailSubj, body, mailOpts);
            delivery.emailSent += chunkEmails.length;
          } catch (eMailBatch) {
            delivery.emailFailed += chunkEmails.length;
            delivery.emailError = String(eMailBatch.message || eMailBatch);
          }
        }
      }
    }
  }

  var summaryParts = [];
  if (useApp) summaryParts.push('App (' + delivery.appCount + ')');
  if (useWa) {
    if (delivery.waSent > 0) summaryParts.push('WA terkirim (' + delivery.waSent + ')');
    else if (delivery.waQueued > 0) summaryParts.push('WA antrean (' + delivery.waQueued + ')');
    else summaryParts.push('WA (' + (delivery.waError || '0') + ')');
  }
  if (useEmail) {
    if (delivery.emailSent > 0) summaryParts.push('Email terkirim (' + delivery.emailSent + ')');
    else summaryParts.push('Email (' + (delivery.emailError || '0') + ')');
  }
  var deliverySummary = summaryParts.join(' · ');

  var record = {
    id: notifId,
    title: title,
    body: body,
    priority: priority,
    targetMenu: targetMenu,
    targetType: targetType,
    targetSummary: targetSummary || (targetType === 'all' ? 'Semua Pengguna' : (cleanIds.length + ' Penerima')),
    targetUserIdsJson: JSON.stringify(useApp ? cleanIds : []),
    recipientCount: recipientCount,
    readByJson: '[]',
    readCount: 0,
    senderId: senderId,
    senderName: senderName,
    senderRole: role,
    createdAt: nowStr,
    createdAtMs: nowMs,
    status: useApp ? 'SENT' : 'SENT_EXTERNAL',
    channelsJson: JSON.stringify(channels),
    deliverySummary: deliverySummary
  };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PushNotifikasi', SAPADAI_SHEETS.PushNotifikasi);
    var hm = getHeaderMap_(sheet);
    writeRowByHeaderMap_(sheet, hm, -1, record);
  } finally {
    lock.releaseLock();
  }

  try {
    logActivity_({
      actorId: senderId,
      actorName: senderName,
      actorRole: role,
      module: 'Notifikasi',
      action: 'CREATE',
      targetId: notifId,
      summary: 'Mengirim Notifikasi [' + channels.join(', ').toUpperCase() + '] "' + title + '" ke ' + record.targetSummary + ' (' + deliverySummary + ')',
      status: 'BERHASIL'
    });
  } catch (eLog) {}

  return {
    ok: true,
    delivery: delivery,
    notification: {
      id: record.id,
      title: record.title,
      body: record.body,
      priority: record.priority,
      targetMenu: record.targetMenu,
      targetType: record.targetType,
      targetSummary: record.targetSummary,
      targetUserIds: useApp ? cleanIds : [],
      recipientCount: recipientCount,
      readBy: [],
      readCount: 0,
      senderId: senderId,
      senderName: senderName,
      senderRole: role,
      createdAt: nowStr,
      createdAtMs: nowMs,
      status: record.status,
      channels: channels,
      deliverySummary: deliverySummary
    },
    timestamp: nowStr
  };
}

function parsePushRow_(r) {
  var targetIds = [];
  var readBy = [];
  var channels = ['app'];
  try { targetIds = JSON.parse(String(r.targetUserIdsJson || '[]')); } catch (e) { targetIds = []; }
  try { readBy = JSON.parse(String(r.readByJson || '[]')); } catch (e) { readBy = []; }
  try {
    var parsedCh = JSON.parse(String(r.channelsJson || '["app"]'));
    if (Array.isArray(parsedCh) && parsedCh.length > 0) channels = parsedCh;
  } catch (e) { channels = ['app']; }
  if (!Array.isArray(targetIds)) targetIds = [];
  if (!Array.isArray(readBy)) readBy = [];
  return {
    id: String(r.id || '').trim(),
    title: String(r.title || ''),
    body: String(r.body || ''),
    priority: String(r.priority || 'normal'),
    targetMenu: String(r.targetMenu || 'dashboard'),
    targetType: String(r.targetType || 'all'),
    targetSummary: String(r.targetSummary || ''),
    targetUserIds: targetIds,
    recipientCount: Number(r.recipientCount || targetIds.length || 0),
    readBy: readBy,
    readCount: Number(r.readCount || readBy.length || 0),
    senderId: String(r.senderId || ''),
    senderName: String(r.senderName || ''),
    senderRole: String(r.senderRole || ''),
    createdAt: String(r.createdAt || ''),
    createdAtMs: Number(r.createdAtMs || 0),
    status: String(r.status || 'SENT'),
    channels: channels,
    deliverySummary: String(r.deliverySummary || '')
  };
}

function listPushNotifications_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin' && role !== 'admin' && role !== 'admin_muslimah') {
    return { ok: false, items: [], error: 'Akses ditolak: hanya Admin dan Super Admin yang dapat melihat riwayat Push Notifikasi.' };
  }
  var rows = readSheetObjects_('PushNotifikasi', true, false);
  var items = rows
    .map(parsePushRow_)
    .filter(function(it) { return it.id && it.status !== 'DELETED'; })
    .sort(function(a, b) { return (b.createdAtMs || 0) - (a.createdAtMs || 0); })
    .slice(0, 150);
  return { ok: true, items: items, timestamp: nowWita_() };
}

function deletePushNotification_(payload) {
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (role !== 'super_admin' && role !== 'admin' && role !== 'admin_muslimah') {
    return { ok: false, error: 'Akses ditolak.' };
  }
  var id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, error: 'ID notifikasi wajib diisi.' };
  var actorId = String((payload && payload.actorId) || '').trim().toUpperCase();

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PushNotifikasi', SAPADAI_SHEETS.PushNotifikasi);
    var hm = getHeaderMap_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: false, error: 'Notifikasi tidak ditemukan.' };
    var idCol = findHeaderCol_(hm, ['id']);
    var senderCol = findHeaderCol_(hm, ['senderId', 'senderid']);
    var vals = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
    for (var i = 0; i < vals.length; i++) {
      if (String(vals[i][idCol >= 0 ? idCol : 0] || '').trim() === id) {
        var rowSender = String(senderCol >= 0 ? vals[i][senderCol] : '').trim().toUpperCase();
        if (role !== 'super_admin' && rowSender && rowSender !== actorId) {
          return { ok: false, error: 'Admin hanya dapat menghapus notifikasi yang dibuat sendiri.' };
        }
        sheet.deleteRow(i + 2);
        return { ok: true, id: id, timestamp: nowWita_() };
      }
    }
    return { ok: false, error: 'Notifikasi tidak ditemukan.' };
  } finally {
    lock.releaseLock();
  }
}

function getMyPushNotifications_(payload) {
  var uid = String((payload && (payload.userId || payload.actorId)) || '').trim().toUpperCase();
  if (!uid) return { ok: true, items: [], unreadCount: 0, timestamp: nowWita_() };
  var rows = readSheetObjects_('PushNotifikasi', true, false);
  var matched = [];
  rows.forEach(function(r) {
    var it = parsePushRow_(r);
    if (!it.id || it.status === 'DELETED') return;
    var isTarget = false;
    if (it.targetType === 'all' && it.targetUserIds.length === 0) {
      isTarget = true;
    } else {
      for (var j = 0; j < it.targetUserIds.length; j++) {
        if (String(it.targetUserIds[j] || '').trim().toUpperCase() === uid) {
          isTarget = true;
          break;
        }
      }
    }
    if (!isTarget) return;
    var isRead = false;
    for (var k = 0; k < it.readBy.length; k++) {
      if (String(it.readBy[k] || '').trim().toUpperCase() === uid) {
        isRead = true;
        break;
      }
    }
    matched.push({
      id: it.id,
      title: it.title,
      body: it.body,
      priority: it.priority,
      targetMenu: it.targetMenu,
      targetSummary: it.targetSummary,
      senderName: it.senderName,
      createdAt: it.createdAt,
      createdAtMs: it.createdAtMs,
      isRead: isRead
    });
  });
  matched.sort(function(a, b) { return (b.createdAtMs || 0) - (a.createdAtMs || 0); });
  var limited = matched.slice(0, 40);
  var unreadCount = limited.filter(function(x) { return !x.isRead; }).length;
  return { ok: true, items: limited, unreadCount: unreadCount, timestamp: nowWita_() };
}

function markPushNotificationRead_(payload) {
  var uid = String((payload && (payload.userId || payload.actorId)) || '').trim().toUpperCase();
  if (!uid) return { ok: false, error: 'ID Pengguna tidak valid.' };
  var notifId = String((payload && payload.notificationId) || '').trim();
  var markAll = Boolean(payload && payload.markAll);
  if (!notifId && !markAll) return { ok: false, error: 'ID notifikasi wajib diisi.' };

  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PushNotifikasi', SAPADAI_SHEETS.PushNotifikasi);
    var hm = getHeaderMap_(sheet);
    var lastRow = sheet.getLastRow();
    if (lastRow < 2) return { ok: true, updated: 0 };

    var idCol = findHeaderCol_(hm, ['id']);
    var targetTypeCol = findHeaderCol_(hm, ['targetType', 'targettype']);
    var targetIdsCol = findHeaderCol_(hm, ['targetUserIdsJson', 'targetuseridsjson']);
    var readByCol = findHeaderCol_(hm, ['readByJson', 'readbyjson']);
    var readCountCol = findHeaderCol_(hm, ['readCount', 'readcount']);
    var vals = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
    var updated = 0;

    for (var i = 0; i < vals.length; i++) {
      var rowId = String(vals[i][idCol >= 0 ? idCol : 0] || '').trim();
      if (!markAll && rowId !== notifId) continue;

      if (markAll) {
        var tType = String(targetTypeCol >= 0 ? vals[i][targetTypeCol] : '').trim().toLowerCase();
        var tIds = [];
        try { tIds = JSON.parse(String(targetIdsCol >= 0 ? vals[i][targetIdsCol] : '[]')); } catch (e) { tIds = []; }
        var isTarget = (tType === 'all' && (!Array.isArray(tIds) || tIds.length === 0)) ||
          (Array.isArray(tIds) && tIds.some(function(x) { return String(x || '').trim().toUpperCase() === uid; }));
        if (!isTarget) continue;
      }

      var readBy = [];
      try { readBy = JSON.parse(String(readByCol >= 0 ? vals[i][readByCol] : '[]')); } catch (e) { readBy = []; }
      if (!Array.isArray(readBy)) readBy = [];
      var exists = readBy.some(function(x) { return String(x || '').trim().toUpperCase() === uid; });
      if (!exists) {
        readBy.push(uid);
        if (readByCol >= 0) sheet.getRange(i + 2, readByCol + 1).setValue(JSON.stringify(readBy));
        if (readCountCol >= 0) sheet.getRange(i + 2, readCountCol + 1).setValue(readBy.length);
        updated++;
      }
      if (!markAll) break;
    }
    if (updated > 0) {
      try { SpreadsheetApp.flush(); } catch (eFlush) {}
    }
    return { ok: true, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function assertWaFeaturePermission_(payload, featureKey) {
  if (featureKey === 'cek_nomor') {
    return { ok: true };
  }
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (!role || role === 'super_admin') {
    return { ok: true };
  }
  if (featureKey === 'wa_settings') {
    return { ok: false, error: 'Akses ditolak: pengaturan koneksi dan hak akses WhatsApp khusus Super Admin.' };
  }
  if (role === 'admin' || role === 'admin_muslimah') {
    var actorId = String((payload && payload.actorId) || '').trim();
    var permRes = getWaAdminPermissions_();
    var cfg = (permRes && permRes.config) || { defaultAdminPermissions: DEFAULT_WA_ADMIN_FEATURE_MAP, byAdminId: {} };
    var eff = (actorId && cfg.byAdminId && cfg.byAdminId[actorId])
      ? cfg.byAdminId[actorId]
      : (cfg.defaultAdminPermissions || DEFAULT_WA_ADMIN_FEATURE_MAP);
    if (eff && eff[featureKey] === true) {
      return { ok: true };
    }
    return { ok: false, error: 'Akses ditolak: Super Admin belum mengaktifkan menu WhatsApp ini untuk akun Anda.' };
  }
  return { ok: false, error: 'Akses ditolak: menu WhatsApp hanya untuk Super Admin dan Admin yang diberi izin.' };
}

function assertWaRole_(payload, superOnly, featureKey) {
  if (featureKey) {
    return assertWaFeaturePermission_(payload, featureKey);
  }
  var role = String((payload && payload.actorRole) || '').trim().toLowerCase();
  if (superOnly === true) {
    if (role && role !== 'super_admin') {
      return { ok: false, error: 'Akses ditolak: fitur ini khusus Super Admin.' };
    }
    return { ok: true };
  }
  if (role && role !== 'super_admin' && role !== 'admin' && role !== 'admin_muslimah') {
    return { ok: false, error: 'Akses ditolak: menu WhatsApp khusus Super Admin & Admin yang diberi izin.' };
  }
  return { ok: true };
}

/* ============================================================================
   WAGATE API CLIENT ENGINE (https://api.wa.wadahdigital.web.id)
   ============================================================================ */

var DEFAULT_WAGATE_BASE_URL = 'https://api.wa.wadahdigital.web.id';

function wagateGetConfig_(overrideCreds) {
  var creds = overrideCreds || {};
  var rawBase = String(
    creds.wagateBaseUrl ||
    creds.wapisenderBaseUrl ||
    getProp_('WAGATE_BASE_URL', '') ||
    getProp_('WAPISENDER_BASE_URL', '') ||
    DEFAULT_WAGATE_BASE_URL
  ).trim().replace(/\/+$/, '');
  if (!rawBase || rawBase.indexOf('wapisender.id') !== -1 || !/^https:\/\//i.test(rawBase)) {
    rawBase = DEFAULT_WAGATE_BASE_URL;
  }
  var token = String(
    creds.wagateApiToken ||
    creds.wapisenderApiKey ||
    getProp_('WAGATE_API_TOKEN', '') ||
    getProp_('WAPISENDER_API_KEY', '')
  ).trim();
  var sessionId = String(
    creds.sessionId ||
    creds.wagateSessionId ||
    creds.wapisenderDeviceKey ||
    getProp_('WAGATE_SESSION_ID', '') ||
    getProp_('WAPISENDER_DEVICE_KEY', '')
  ).trim();
  return { baseUrl: rawBase, token: token, sessionId: sessionId };
}

function wagateApiRequest_(method, path, bodyObj, options) {
  var opts = options || {};
  var cfg = wagateGetConfig_(opts.overrideCreds);
  if (!cfg.token) {
    return { ok: false, status: 0, error: 'Token Aplikasi / Perangkat WAGate belum diatur di Pengaturan Super Admin.' };
  }
  var cleanPath = path ? (path.charAt(0) === '/' ? path : '/' + path) : '';
  var url = cfg.baseUrl + cleanPath;
  if (opts.query && typeof opts.query === 'object') {
    var qParts = [];
    Object.keys(opts.query).forEach(function(k) {
      var v = opts.query[k];
      if (v !== undefined && v !== null && v !== '') {
        qParts.push(encodeURIComponent(k) + '=' + encodeURIComponent(String(v)));
      }
    });
    if (qParts.length > 0) {
      url += (url.indexOf('?') === -1 ? '?' : '&') + qParts.join('&');
    }
  }

  var upperMethod = String(method || 'GET').toUpperCase();
  var maxAttempts = opts.noRetry ? 1 : 2;
  for (var attempt = 1; attempt <= maxAttempts; attempt++) {
    var fetchOpts = {
      method: upperMethod.toLowerCase(),
      headers: {
        Accept: opts.binary ? '*/*' : 'application/json',
        Authorization: 'Bearer ' + cfg.token
      },
      muteHttpExceptions: true
    };
    if (opts.multipartPayload && upperMethod !== 'GET') {
      fetchOpts.payload = opts.multipartPayload;
    } else if (upperMethod !== 'GET' && upperMethod !== 'DELETE' && bodyObj !== undefined && bodyObj !== null) {
      fetchOpts.contentType = 'application/json';
      fetchOpts.payload = JSON.stringify(bodyObj);
    } else if (upperMethod === 'POST' && (bodyObj === undefined || bodyObj === null)) {
      fetchOpts.contentType = 'application/json';
      fetchOpts.payload = '{}';
    }

    var res;
    try {
      res = UrlFetchApp.fetch(url, fetchOpts);
    } catch (fetchErr) {
      if (attempt < maxAttempts) {
        Utilities.sleep(1500);
        continue;
      }
      return { ok: false, status: 0, error: 'Gagal menghubungi server WAGate: ' + (fetchErr.message || String(fetchErr)) };
    }

    var code = res.getResponseCode();
    var headers = res.getHeaders() || {};
    var contentType = String(headers['Content-Type'] || headers['content-type'] || '').toLowerCase();

    if (opts.binary && code >= 200 && code < 300) {
      var blob = res.getBlob();
      var bytes = blob.getBytes();
      var mime = (contentType.split(';')[0] || blob.getContentType() || 'application/octet-stream').trim();
      return {
        ok: true,
        status: code,
        mimeType: mime,
        sizeBytes: bytes.length,
        dataUrl: 'data:' + mime + ';base64,' + Utilities.base64Encode(bytes)
      };
    }

    var text = res.getContentText() || '';
    var parsed = null;
    try { parsed = JSON.parse(text); } catch (eJson) {}

    if (code >= 200 && code < 300) {
      if (!parsed && (contentType.indexOf('text/html') !== -1 || /<!DOCTYPE\s+html|<html[\s>]/i.test(text))) {
        return { ok: false, status: code, error: 'Server WAGate mengembalikan halaman HTML, periksa Base URL.' };
      }
      if (parsed && (parsed.success === false || parsed.ok === false || parsed.status === 'error')) {
        return {
          ok: false,
          status: code,
          error: String(parsed.message || parsed.error || 'Permintaan ditolak oleh WAGate.'),
          data: parsed
        };
      }
      return { ok: true, status: code, data: parsed !== null ? parsed : text };
    }

    if ((code === 429 || code >= 500) && attempt < maxAttempts) {
      Utilities.sleep(2000);
      continue;
    }

    var errMsg = (parsed && (parsed.message || parsed.error)) ? String(parsed.message || parsed.error) : text.slice(0, 240);
    return { ok: false, status: code, error: 'HTTP ' + code + ': ' + errMsg, data: parsed };
  }
  return { ok: false, status: 500, error: 'Gagal menghubungi server WAGate.' };
}

function wagateResolveSessionId_(payload) {
  var explicit = String((payload && (payload.sessionId || payload.deviceKey || payload.wagateSessionId)) || '').trim();
  if (explicit) return explicit;
  var cfg = wagateGetConfig_(payload && payload.overrideCreds);
  if (cfg.sessionId) return cfg.sessionId;
  // Auto-resolve perangkat terhubung pertama dari /session/list (cache 60 detik)
  try {
    var cache = CacheService.getScriptCache();
    var cached = cache.get('WAGATE_AUTO_SESSION_ID');
    if (cached) return cached;
    var listRes = wagateApiRequest_('GET', '/session/list', null, { noRetry: true });
    if (listRes.ok && listRes.data) {
      var listData = (listRes.data.data && Array.isArray(listRes.data.data.devices)) ? listRes.data.data.devices
        : (Array.isArray(listRes.data.data) ? listRes.data.data
        : (Array.isArray(listRes.data.devices) ? listRes.data.devices : []));
      var firstConn = null;
      var firstAny = null;
      for (var i = 0; i < listData.length; i++) {
        var d = listData[i] || {};
        var sid = String(d.sessionId || d.session_id || d.id || '').trim();
        if (!sid) continue;
        if (!firstAny) firstAny = sid;
        var st = String(d.status || '').toLowerCase();
        if (st === 'connected' || st === 'open' || d.connected === true) {
          firstConn = sid;
          break;
        }
      }
      var picked = firstConn || firstAny || '';
      if (picked) {
        cache.put('WAGATE_AUTO_SESSION_ID', picked, 60);
        return picked;
      }
    }
  } catch (eAuto) {}
  return '';
}

function wapisenderApiRequest_(method, path, bodyObj, overrideCreds, queryObj) {
  return wagateApiRequest_(method, path, bodyObj, { overrideCreds: overrideCreds, query: queryObj });
}

var _cachedLinkPreviewCfg_ = null;

function getDefaultLinkPreviewConfig_() {
  return {
    enabled: true,
    enableWaJapri: true,
    enableWaGroup: true,
    enableEmail: true,
    waRenderMode: 'native_og',
    largeThumbnail: true,
    frameSize: 'standard',
    frameWidth: 1200,
    frameHeight: 630,
    cornerStyle: 'rounded',
    themeId: 'wahdah_emerald',
    customBgStart: '#014f45',
    customBgEnd: '#086575',
    customAccentColor: '#ebba06',
    defaultUrl: 'https://sapadai.web.id',
    imageUrl: 'https://sapadai.web.id/og-preview.png',
    imageFileId: '',
    badgeText: 'PORTAL RESMI LAJNAH DAI DPP WI',
    title: 'SAPADAI — Sistem Administrasi & Layanan Dai Utusan',
    subtitle: 'Laporan Kinerja · Kafalah · Perizinan · Data SDM',
    description: 'Akses cepat pelaporan kinerja bulanan, rincian kafalah, status verifikasi, dan layanan resmi Dai & Daiyah Utusan Wahdah Islamiyah.',
    ctaText: 'Buka Portal SAPADAI',
    footerText: 'sapadai.web.id · Wahdah Islamiyah',
    showLogo: true,
    showBadge: true,
    showSubtitle: true,
    showDescription: true,
    showCta: true,
    showFooter: true
  };
}

function mergeLinkPreviewConfig_(raw) {
  var def = getDefaultLinkPreviewConfig_();
  var r = (raw && typeof raw === 'object') ? raw : {};
  var fs = String(r.frameSize || def.frameSize);
  if (fs !== 'compact' && fs !== 'standard' && fs !== 'wide_16_9' && fs !== 'square' && fs !== 'custom') fs = def.frameSize;
  var wm = String(r.waRenderMode || def.waRenderMode);
  if (wm !== 'native_og' && wm !== 'rich_banner_image' && wm !== 'auto') wm = def.waRenderMode;
  var cs = String(r.cornerStyle || def.cornerStyle);
  if (cs !== 'rounded' && cs !== 'pill_soft' && cs !== 'sharp') cs = def.cornerStyle;
  return {
    enabled: r.enabled !== undefined ? Boolean(r.enabled) : def.enabled,
    enableWaJapri: r.enableWaJapri !== undefined ? Boolean(r.enableWaJapri) : def.enableWaJapri,
    enableWaGroup: r.enableWaGroup !== undefined ? Boolean(r.enableWaGroup) : def.enableWaGroup,
    enableEmail: r.enableEmail !== undefined ? Boolean(r.enableEmail) : def.enableEmail,
    waRenderMode: wm,
    largeThumbnail: r.largeThumbnail !== undefined ? Boolean(r.largeThumbnail) : def.largeThumbnail,
    frameSize: fs,
    frameWidth: Math.max(400, Math.min(2400, Number(r.frameWidth || def.frameWidth) || 1200)),
    frameHeight: Math.max(300, Math.min(2400, Number(r.frameHeight || def.frameHeight) || 630)),
    cornerStyle: cs,
    themeId: String(r.themeId || def.themeId).trim(),
    customBgStart: String(r.customBgStart || def.customBgStart).trim(),
    customBgEnd: String(r.customBgEnd || def.customBgEnd).trim(),
    customAccentColor: String(r.customAccentColor || def.customAccentColor).trim(),
    defaultUrl: String(r.defaultUrl || def.defaultUrl).trim(),
    imageUrl: String(r.imageUrl !== undefined ? r.imageUrl : def.imageUrl).trim(),
    imageFileId: String(r.imageFileId || '').trim(),
    badgeText: String(r.badgeText !== undefined ? r.badgeText : def.badgeText),
    title: String(r.title !== undefined ? r.title : def.title),
    subtitle: String(r.subtitle !== undefined ? r.subtitle : def.subtitle),
    description: String(r.description !== undefined ? r.description : def.description),
    ctaText: String(r.ctaText !== undefined ? r.ctaText : def.ctaText),
    footerText: String(r.footerText !== undefined ? r.footerText : def.footerText),
    showLogo: r.showLogo !== undefined ? Boolean(r.showLogo) : true,
    showBadge: r.showBadge !== undefined ? Boolean(r.showBadge) : true,
    showSubtitle: r.showSubtitle !== undefined ? Boolean(r.showSubtitle) : true,
    showDescription: r.showDescription !== undefined ? Boolean(r.showDescription) : true,
    showCta: r.showCta !== undefined ? Boolean(r.showCta) : true,
    showFooter: r.showFooter !== undefined ? Boolean(r.showFooter) : true
  };
}

function getEffectiveLinkPreviewConfig_(overrideObj) {
  if (overrideObj && typeof overrideObj === 'object') {
    return mergeLinkPreviewConfig_(overrideObj);
  }
  if (_cachedLinkPreviewCfg_) return _cachedLinkPreviewCfg_;
  try {
    var parsed = readSettingJsonFromSheet_('WA_NOTIF_CONFIG');
    if (parsed && typeof parsed === 'object' && parsed.linkPreview) {
      _cachedLinkPreviewCfg_ = mergeLinkPreviewConfig_(parsed.linkPreview);
      return _cachedLinkPreviewCfg_;
    }
  } catch (eLp) {}
  _cachedLinkPreviewCfg_ = getDefaultLinkPreviewConfig_();
  return _cachedLinkPreviewCfg_;
}

function sanitizeWaMessageLinks_(text) {
  var s = String(text || '');
  if (!/https?:\/\//i.test(s)) return s;
  // Lepaskan tanda format WA (_..._, *...*, ~...~, `...`) yang menempel langsung pada URL agar link preview WA selalu aktif
  s = s.replace(/([_*~`])(https?:\/\/[^\s<>"'`*_~]+)([_*~`])/gi, '$2');
  s = s.replace(/(https?:\/\/[^\s<>"'`*_~]+)([_*~`]+)(?=\s|$)/gi, '$1');
  s = s.replace(/(^|\s)([_*~`]+)(https?:\/\/[^\s<>"'`*_~]+)/gi, '$1$3');
  return s;
}

function extractUrlsFromText_(text) {
  var s = String(text || '');
  var matches = s.match(/https?:\/\/[^\s<>"'`*_~]+/gi) || [];
  var out = [];
  var seen = {};
  for (var i = 0; i < matches.length; i++) {
    var u = String(matches[i] || '').replace(/[.,;:!?)}\]]+$/, '');
    if (!u || seen[u]) continue;
    seen[u] = true;
    out.push(u);
  }
  return out;
}

function isPortalRelatedUrl_(url, lpCfg) {
  var lower = String(url || '').toLowerCase();
  var defHost = String((lpCfg && lpCfg.defaultUrl) || 'https://sapadai.web.id')
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .split('/')[0];
  if (defHost && lower.indexOf(defHost) !== -1) return true;
  if (lower.indexOf('sapadai.web.id') !== -1 || lower.indexOf('sapadai.duwd.web.id') !== -1 || lower.indexOf('s.wahdah.or.id/sapadai') !== -1) {
    return true;
  }
  return false;
}

function sendWaWithLinkPreview_(sessionId, rawTarget, isGroup, message, extraOpts) {
  var opts = extraOpts || {};
  var lp = getEffectiveLinkPreviewConfig_(opts.linkPreviewOverride);
  var cleanMsg = sanitizeWaMessageLinks_(message);
  var urls = extractUrlsFromText_(cleanMsg);
  var hasLink = urls.length > 0;
  var channelAllowed = lp.enabled && (isGroup ? lp.enableWaGroup : lp.enableWaJapri);
  var useLinkPreview = hasLink && channelAllowed;
  var targetVal = isGroup ? rawTarget : normalizeWhatsApp_(rawTarget);
  if (!isGroup && !targetVal) {
    return { ok: false, error: 'Nomor WhatsApp tujuan kosong/tidak valid.' };
  }

  // Mode Kartu Banner Gambar Kustom + Caption Link (100% pasti tampil visual frame kustom di WA Japri & Grup)
  if (
    useLinkPreview &&
    lp.waRenderMode === 'rich_banner_image' &&
    !opts.skipMediaMode &&
    lp.imageUrl &&
    /^https?:\/\//i.test(lp.imageUrl)
  ) {
    var mediaRes = wagateApiRequest_('POST', '/message/send-media', {
      sessionId: sessionId,
      to: targetVal,
      mediaType: 'image',
      mediaUrl: lp.imageUrl,
      caption: cleanMsg
    }, { overrideCreds: opts.overrideCreds });
    if (mediaRes && mediaRes.ok) {
      return mediaRes;
    }
    // Fallback otomatis ke kirim teks dengan linkPreview: true jika endpoint media ditolak
  }

  var path = isGroup ? '/group/send' : '/message/send-text';
  var baseBody = isGroup
    ? { sessionId: sessionId, groupId: rawTarget, message: cleanMsg }
    : { sessionId: sessionId, to: targetVal, message: cleanMsg };
  if (isGroup && opts.tagAll) baseBody.tagAll = true;

  if (useLinkPreview) {
    var richBody = Object.assign({}, baseBody, {
      linkPreview: true,
      renderLargerThumbnail: lp.largeThumbnail !== false
    });
    if (isPortalRelatedUrl_(urls[0], lp)) {
      if (lp.title) richBody.previewTitle = lp.title;
      if (lp.description) richBody.previewDescription = lp.description;
      if (lp.imageUrl && /^https?:\/\//i.test(lp.imageUrl)) richBody.previewImage = lp.imageUrl;
    }
    var richRes = wagateApiRequest_('POST', path, richBody, { overrideCreds: opts.overrideCreds });
    if (richRes && (richRes.ok || richRes.status !== 400)) {
      return richRes;
    }
    // Fallback kompatibel jika server WAGate menerapkan validasi field ketat pada body JSON
    var stdBody = Object.assign({}, baseBody, { linkPreview: true });
    var stdRes = wagateApiRequest_('POST', path, stdBody, { overrideCreds: opts.overrideCreds });
    if (stdRes && (stdRes.ok || stdRes.status !== 400)) {
      return stdRes;
    }
  } else if (hasLink && !channelAllowed) {
    var noLpBody = Object.assign({}, baseBody, { linkPreview: false });
    var noLpRes = wagateApiRequest_('POST', path, noLpBody, { overrideCreds: opts.overrideCreds });
    if (noLpRes && (noLpRes.ok || noLpRes.status !== 400)) {
      return noLpRes;
    }
  }

  return wagateApiRequest_('POST', path, baseBody, { overrideCreds: opts.overrideCreds });
}

function sendWapisenderMessage_(to, message, overrideCreds) {
  var rawTarget = String(to || '').trim();
  if (!rawTarget) return { ok: false, error: 'Tujuan WhatsApp kosong.' };
  var sessionId = wagateResolveSessionId_({ overrideCreds: overrideCreds });
  if (!sessionId) {
    return { ok: false, error: 'ID Perangkat WA (sessionId) belum diatur atau belum ada perangkat terhubung di WAGate.' };
  }
  var isGroup = rawTarget.indexOf('@g.us') !== -1;
  return sendWaWithLinkPreview_(sessionId, rawTarget, isGroup, String(message || ''), { overrideCreds: overrideCreds });
}

function waExtractObj_(raw) {
  if (!raw || typeof raw !== 'object') return {};
  if (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) {
    if (raw.data.device && typeof raw.data.device === 'object') return raw.data.device;
    if (raw.data.group && typeof raw.data.group === 'object') return raw.data.group;
    if (raw.data.info && typeof raw.data.info === 'object') return raw.data.info;
    if (raw.data.data && typeof raw.data.data === 'object' && !Array.isArray(raw.data.data)) return raw.data.data;
    return raw.data;
  }
  if (raw.device && typeof raw.device === 'object') return raw.device;
  if (raw.group && typeof raw.group === 'object') return raw.group;
  if (raw.info && typeof raw.info === 'object') return raw.info;
  return raw;
}

function waNormalizeParticipant_(p) {
  if (!p) return null;
  if (typeof p === 'string') {
    var phStr = normalizeWhatsApp_(p.split('@')[0].split(':')[0]);
    if (!phStr) return null;
    return {
      jid: p.indexOf('@') !== -1 ? p : (phStr + '@s.whatsapp.net'),
      phone: phStr,
      displayName: '',
      role: 'Anggota',
      isAdmin: false,
      isSuperAdmin: false
    };
  }
  var rawJid = String(p.jid || p.JID || p.id || p.ID || p.phone_jid || p.pn || p.PhoneNumber || p.phone || p.phone_number || p.LID || '').trim();
  // Prefer explicit phone number fields (which contain real MSISDN even when JID is @lid)
  var candidates = [
    p.phone,
    p.phone_number,
    p.phoneNumber,
    p.PhoneNumber,
    p.pn,
    p.phone_jid,
    p.phoneJid,
    p.wa,
    p.number,
    p.user,
    (rawJid && rawJid.indexOf('@lid') === -1) ? rawJid : '',
    rawJid
  ];
  var phone = '';
  for (var ci = 0; ci < candidates.length; ci++) {
    var cand = String(candidates[ci] || '').trim();
    if (!cand) continue;
    var stripped = cand.split('@')[0].split(':')[0];
    var norm = normalizeWhatsApp_(stripped);
    if (norm && norm.length >= 9 && norm.length <= 16) {
      phone = norm;
      break;
    }
  }
  var roleStr = String(p.admin || p.role || '').toLowerCase();
  var isSuper = Boolean(p.super_admin || p.IsSuperAdmin || p.is_super_admin || p.isSuperAdmin || roleStr === 'superadmin');
  var isAdm = isSuper || Boolean(p.admin || p.IsAdmin || p.is_admin || p.isAdmin || roleStr === 'admin');
  return {
    jid: rawJid || (phone ? (phone + '@s.whatsapp.net') : ''),
    phone: phone,
    displayName: String(p.display_name || p.DisplayName || p.displayName || p.name || p.Name || p.pushName || p.push_name || p.notify || '').trim(),
    role: isSuper ? 'Pemilik / Super Admin' : (isAdm ? 'Admin' : 'Anggota'),
    isAdmin: isAdm,
    isSuperAdmin: isSuper
  };
}

function waNormalizeGroup_(rawGroup) {
  var g = waExtractObj_(rawGroup);
  var jid = String(g.jid || g.JID || g.id || g.ID || g.group_jid || g.groupJid || g.groupId || '').trim();
  if (!jid && rawGroup && typeof rawGroup === 'object') {
    jid = String(rawGroup.jid || rawGroup.JID || rawGroup.id || rawGroup.groupId || rawGroup.groupJid || '').trim();
  }
  var rawParticipants = [];
  if (Array.isArray(rawGroup)) {
    rawParticipants = rawGroup;
  } else if (rawGroup && Array.isArray(rawGroup.data)) {
    rawParticipants = rawGroup.data;
  } else if (Array.isArray(g.participants)) {
    rawParticipants = g.participants;
  } else if (Array.isArray(g.Participants)) {
    rawParticipants = g.Participants;
  } else if (Array.isArray(g.members)) {
    rawParticipants = g.members;
  } else if (Array.isArray(g.items)) {
    rawParticipants = g.items;
  } else if (rawGroup && Array.isArray(rawGroup.participants)) {
    rawParticipants = rawGroup.participants;
  } else if (rawGroup && rawGroup.data && Array.isArray(rawGroup.data.participants)) {
    rawParticipants = rawGroup.data.participants;
  } else if (rawGroup && rawGroup.data && Array.isArray(rawGroup.data.members)) {
    rawParticipants = rawGroup.data.members;
  }
  var participants = [];
  var seenPhones = {};
  for (var i = 0; i < rawParticipants.length; i++) {
    var np = waNormalizeParticipant_(rawParticipants[i]);
    if (!np || (!np.phone && !np.jid)) continue;
    var key = np.phone || np.jid;
    if (seenPhones[key]) continue;
    seenPhones[key] = true;
    participants.push(np);
  }
  var pCount = Number(g.participant_count || g.participants_count || g.participantCount || g.ParticipantCount || g.count || g.size || g.Size || participants.length || 0);
  if (participants.length > pCount) pCount = participants.length;
  return {
    jid: jid,
    name: String(g.name || g.Name || g.subject || g.Subject || jid || 'Grup WhatsApp').trim(),
    topic: String(g.topic || g.Topic || g.description || g.Description || '').trim(),
    ownerJid: String(g.owner_jid || g.OwnerJID || g.owner || g.Owner || '').trim(),
    inviteLink: String(g.invite_link || g.InviteLink || g.invite_url || g.link || '').trim(),
    participantCount: pCount,
    participants: participants
  };
}

function waGetGatewayMeta_() {
  var cfg = wagateGetConfig_();
  var props = PropertiesService.getScriptProperties();
  var webhookSecret = props.getProperty('WAPISENDER_WEBHOOK_SECRET') || '';
  return {
    baseUrl: cfg.baseUrl,
    apiKeyConfigured: Boolean(cfg.token),
    apiKeyMasked: maskSecret_(cfg.token),
    deviceKeyConfigured: Boolean(cfg.sessionId),
    deviceKeyMasked: maskSecret_(cfg.sessionId),
    sessionId: cfg.sessionId,
    webhookSecretConfigured: Boolean(webhookSecret),
    webhookSecretMasked: maskSecret_(webhookSecret),
    lastWebhookAt: props.getProperty('LAST_WA_WEBHOOK_AT') || '',
    lastWebhookEvent: props.getProperty('LAST_WA_WEBHOOK_EVENT') || '',
    lastWebhookDevice: props.getProperty('LAST_WA_WEBHOOK_DEVICE') || '',
    lastDevicePhone: props.getProperty('LAST_WA_DEVICE_PHONE') || '',
    lastDeviceName: props.getProperty('LAST_WA_DEVICE_NAME') || ''
  };
}

function waExtractDevicesList_(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.devices)) return raw.devices;
  if (Array.isArray(raw.data)) return raw.data;
  if (raw.data && Array.isArray(raw.data.devices)) return raw.data.devices;
  if (raw.data && Array.isArray(raw.data.data)) return raw.data.data;
  return [];
}

function waDecodeQueryParam_(urlStr, paramName) {
  var re = new RegExp('[?&]' + paramName + '=([^&#]+)', 'i');
  var m = String(urlStr || '').match(re);
  if (!m || !m[1]) return '';
  try {
    return decodeURIComponent(m[1].replace(/\+/g, ' '));
  } catch (e) {
    return m[1];
  }
}

function waDetectImageMimeFromBytes_(bytes) {
  if (!bytes || bytes.length < 12) return '';
  var b0 = bytes[0] & 0xff;
  var b1 = bytes[1] & 0xff;
  var b2 = bytes[2] & 0xff;
  var b3 = bytes[3] & 0xff;
  if (b0 === 0x89 && b1 === 0x50 && b2 === 0x4e && b3 === 0x47) return 'image/png';
  if (b0 === 0xff && b1 === 0xd8 && b2 === 0xff) return 'image/jpeg';
  if (b0 === 0x47 && b1 === 0x49 && b2 === 0x46) return 'image/gif';
  if (b0 === 0x52 && b1 === 0x49 && b2 === 0x46 && b3 === 0x46) return 'image/webp';
  return '';
}

function waIsLikelyQrSvg_(svgText) {
  var s = String(svgText || '').trim();
  if (!s || /<!DOCTYPE\s+html|<html[\s>]/i.test(s)) return false;
  var m = s.match(/<svg[\s\S]*?<\/svg>/i);
  if (!m || !m[0]) return false;
  var svg = m[0];
  // Ikon UI seperti panah '<' sangat pendek (~150-300 char) dan hanya punya 1 path pendek.
  // SVG QR Code asli selalu memiliki puluhan rect/use atau path panjang (> 350 char).
  if (svg.length < 500) return false;
  var shapeMatches = svg.match(/<(rect|use|polygon|circle)\b/gi) || [];
  if (shapeMatches.length >= 15) return true;
  var pathMatches = svg.match(/\bd\s*=\s*["']([^"']+)["']/gi) || [];
  var totalPathLen = 0;
  for (var i = 0; i < pathMatches.length; i++) {
    totalPathLen += pathMatches[i].length;
  }
  return totalPathLen >= 350;
}

function waFetchRemoteQrAsDataUrl_(imgUrl, apiKey) {
  var baseUrl = getProp_('WAPISENDER_BASE_URL', 'https://wapisender.id/api').toLowerCase();
  var targetLower = String(imgUrl || '').toLowerCase();
  var sameHost = false;
  try {
    var mBase = baseUrl.match(/^https?:\/\/([^\/]+)/);
    var mTarget = targetLower.match(/^https?:\/\/([^\/]+)/);
    if (mBase && mTarget && mBase[1] === mTarget[1]) sameHost = true;
  } catch (e) {}

  var headerModes = sameHost && apiKey
    ? [{ Authorization: 'Bearer ' + apiKey }, {}]
    : [{}, apiKey ? { Authorization: 'Bearer ' + apiKey } : null];

  for (var hIdx = 0; hIdx < headerModes.length; hIdx++) {
    if (!headerModes[hIdx]) continue;
    try {
      var fetchRes = UrlFetchApp.fetch(imgUrl, {
        method: 'get',
        headers: headerModes[hIdx],
        muteHttpExceptions: true,
        followRedirects: true
      });
      var code = fetchRes.getResponseCode();
      if (code >= 200 && code < 300) {
        var h = fetchRes.getHeaders() || {};
        var ct = String(h['Content-Type'] || h['content-type'] || '').toLowerCase();
        var bytes = fetchRes.getBlob().getBytes();
        var magicMime = waDetectImageMimeFromBytes_(bytes);
        if (magicMime && bytes && bytes.length > 200) {
          return { qrImage: 'data:' + magicMime + ';base64,' + Utilities.base64Encode(bytes), qrString: '' };
        }
        var bodyTxt = String(fetchRes.getContentText() || '').trim();
        // Jika server langsung mengirim Content-Type: image/svg+xml
        if (ct.indexOf('image/svg') === 0 && bodyTxt.indexOf('<svg') !== -1) {
          var directSvg = bodyTxt.match(/<svg[\s\S]*?<\/svg>/i);
          if (directSvg && directSvg[0]) {
            var sc = directSvg[0];
            if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(sc)) {
              sc = sc.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
            }
            return {
              qrImage: 'data:image/svg+xml;base64,' + Utilities.base64Encode(Utilities.newBlob(sc, 'image/svg+xml').getBytes()),
              qrString: ''
            };
          }
        }
        // Jika respons halaman HTML, cari data:image/png asli, QR string 2@..., atau SVG QR (BUKAN ikon panah kecil!)
        var dataImgMatch = bodyTxt.match(/data:image\/(?:png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=\s]{200,}/i);
        if (dataImgMatch && dataImgMatch[0]) {
          return { qrImage: dataImgMatch[0].replace(/\s+/g, ''), qrString: '' };
        }
        var waQrInBody = bodyTxt.match(/[12]@[A-Za-z0-9+/=_-]{10,},[A-Za-z0-9+/=_-]{10,}(?:,[A-Za-z0-9+/=_-]+)*/);
        if (waQrInBody && waQrInBody[0]) {
          return { qrImage: '', qrString: waQrInBody[0] };
        }
        var allSvgs = bodyTxt.match(/<svg[\s\S]*?<\/svg>/gi) || [];
        for (var si = 0; si < allSvgs.length; si++) {
          if (waIsLikelyQrSvg_(allSvgs[si])) {
            var svgClean = allSvgs[si];
            if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svgClean)) {
              svgClean = svgClean.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
            }
            return {
              qrImage: 'data:image/svg+xml;base64,' + Utilities.base64Encode(Utilities.newBlob(svgClean, 'image/svg+xml').getBytes()),
              qrString: ''
            };
          }
        }
      }
    } catch (e) {}
  }
  return { qrImage: '', qrString: '' };
}

function waExtractQrFields_(raw) {
  var qrString = '';
  var qrImage = '';
  var apiKey = getProp_('WAPISENDER_API_KEY', '').trim();

  var priorityKeys = [
    'qr', 'qr_raw', 'qr_text', 'qr_string', 'qrString',
    'qr_code', 'qrCode', 'qrcode', 'code',
    'qr_image', 'qrImage', 'qr_base64', 'qrBase64',
    'qr_url', 'qrUrl', 'qr_svg', 'qrSvg', 'qr_png', 'qrPng', 'qr_data', 'qrData',
    'image', 'image_url', 'imageUrl', 'qrcode_url', 'base64', 'svg', 'src', 'url', 'link'
  ];
  var ignoredKeys = {
    message: true, msg: true, status: true, error: true, err: true,
    name: true, label: true, push_name: true, pushName: true, device_name: true,
    device_key: true, deviceKey: true, api_key: true, apiKey: true, token: true,
    phone: true, number: true, phone_number: true, jid: true, platform: true, os: true,
    webhook: true, webhook_url: true, created_at: true, updated_at: true, id: true, device_id: true
  };

  var candidates = [];
  var seenVals = {};
  function addCandidate(key, val, isPriority) {
    var s = String(val || '').trim();
    if (!s || seenVals[s]) return;
    seenVals[s] = true;
    candidates.push({ key: key, val: s, priority: isPriority });
  }

  function collectFromObj(o, depth) {
    if (!o || depth > 4) return;
    if (typeof o === 'string') {
      addCandidate('raw', o, true);
      return;
    }
    if (typeof o !== 'object') return;
    if (Array.isArray(o)) {
      for (var a = 0; a < Math.min(o.length, 5); a++) collectFromObj(o[a], depth + 1);
      return;
    }

    var visitedKey = {};
    for (var i = 0; i < priorityKeys.length; i++) {
      var pk = priorityKeys[i];
      if (o[pk] === undefined || o[pk] === null) continue;
      visitedKey[pk] = true;
      if (typeof o[pk] === 'string' && o[pk].trim()) {
        addCandidate(pk, o[pk], true);
      } else if (typeof o[pk] === 'object') {
        collectFromObj(o[pk], depth + 1);
      }
    }

    var allKeys = Object.keys(o);
    for (var j = 0; j < allKeys.length; j++) {
      var k = allKeys[j];
      if (visitedKey[k] || ignoredKeys[k]) continue;
      var v = o[k];
      if (typeof v === 'string' && v.trim()) {
        var kl = k.toLowerCase();
        var looksQrKey = kl.indexOf('qr') !== -1 || kl.indexOf('img') !== -1 || kl.indexOf('image') !== -1 || kl.indexOf('svg') !== -1 || kl.indexOf('base64') !== -1;
        addCandidate(k, v, looksQrKey);
      } else if (v && typeof v === 'object') {
        collectFromObj(v, depth + 1);
      }
    }
  }
  collectFromObj(raw, 0);

  // Urutkan agar field prioritas QR diproses lebih dulu
  candidates.sort(function(a, b) {
    return (b.priority ? 1 : 0) - (a.priority ? 1 : 0);
  });

  function waSanitizeSvgToDataUri_(svgRaw) {
    if (!waIsLikelyQrSvg_(svgRaw)) return '';
    var m = String(svgRaw || '').match(/<svg[\s\S]*?<\/svg>/i);
    if (!m || !m[0]) return '';
    var svg = m[0];
    // Chrome menolak render <svg> di dalam <img> jika atribut xmlns tidak ada
    if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
      svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
    }
    var utf8Bytes = Utilities.newBlob(svg, 'image/svg+xml').getBytes();
    return 'data:image/svg+xml;base64,' + Utilities.base64Encode(utf8Bytes);
  }

  function waNormalizeBase64Payload_(rawB64) {
    var s = String(rawB64 || '').trim().replace(/^base64,/i, '');
    if (/%[0-9A-Fa-f]{2}/.test(s)) {
      try { s = decodeURIComponent(s); } catch (e) {}
    }
    s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/');
    s = s.replace(/[^A-Za-z0-9+/=]/g, '');
    var rem = s.length % 4;
    if (rem === 2) s += '==';
    else if (rem === 3) s += '=';
    return s;
  }

  function waInspectAndFixDataUri_(rawUri, depth) {
    if (depth > 3) return { qrImage: '', qrString: '' };
    var s = String(rawUri || '').trim();
    if (!s) return { qrImage: '', qrString: '' };
    // Perbaiki double-prefix data:image/...;base64,data:image/...
    var secondIdx = s.toLowerCase().indexOf('data:image/', 12);
    if (secondIdx !== -1 && s.toLowerCase().indexOf('data:image/') === 0) {
      s = s.slice(secondIdx);
    }

    var commaIdx = s.indexOf(',');
    if (commaIdx === -1) return { qrImage: '', qrString: '' };
    var header = s.slice(0, commaIdx).toLowerCase();
    var bodyRaw = s.slice(commaIdx + 1);

    // A) Non-base64 Data URI (mis. data:image/svg+xml;utf8,<svg ...> atau %3Csvg...)
    //    JANGAN pernah menghapus spasi dari XML SVG!
    if (header.indexOf(';base64') === -1) {
      var decodedNonB64 = bodyRaw;
      if (/%[0-9A-Fa-f]{2}/.test(decodedNonB64)) {
        try { decodedNonB64 = decodeURIComponent(decodedNonB64); } catch (e) {}
      }
      var fixedSvg = waSanitizeSvgToDataUri_(decodedNonB64);
      if (fixedSvg) return { qrImage: fixedSvg, qrString: '' };
      return { qrImage: '', qrString: '' };
    }

    // B) Base64 Data URI — decode dan verifikasi magic bytes asli!
    var cleanB64 = waNormalizeBase64Payload_(bodyRaw);
    if (cleanB64.length < 24) return { qrImage: '', qrString: '' };
    try {
      var decodedBytes = Utilities.base64Decode(cleanB64);
      var trueMime = waDetectImageMimeFromBytes_(decodedBytes);
      if (trueMime) {
        return {
          qrImage: 'data:' + trueMime + ';base64,' + Utilities.base64Encode(decodedBytes),
          qrString: ''
        };
      }
      var decodedText = '';
      try {
        decodedText = Utilities.newBlob(decodedBytes).getDataAsString('UTF-8').trim();
      } catch (eStr) {}
      if (decodedText) {
        if (decodedText.indexOf('<svg') !== -1) {
          var fixedFromB64Svg = waSanitizeSvgToDataUri_(decodedText);
          if (fixedFromB64Svg) return { qrImage: fixedFromB64Svg, qrString: '' };
        }
        if (/^data:image\//i.test(decodedText)) {
          return waInspectAndFixDataUri_(decodedText, depth + 1);
        }
        if (/^https?:\/\//i.test(decodedText)) {
          var embUrl = waDecodeQueryParam_(decodedText, 'chl') || waDecodeQueryParam_(decodedText, 'data') || waDecodeQueryParam_(decodedText, 'text') || waDecodeQueryParam_(decodedText, 'qr') || waDecodeQueryParam_(decodedText, 'code');
          if (embUrl && embUrl.length >= 12) return { qrImage: '', qrString: embUrl };
          var fetched = waFetchRemoteQrAsDataUrl_(decodedText, apiKey);
          if (fetched && (fetched.qrImage || fetched.qrString)) return fetched;
        }
        if (/^[0-9]+@[^\s]{12,}/.test(decodedText) || (decodedText.length >= 16 && decodedText.indexOf('<html') === -1 && decodedText.indexOf('<!DOCTYPE') === -1 && !/[\x00-\x08\x0E-\x1F]/.test(decodedText))) {
          return { qrImage: '', qrString: decodedText };
        }
      }
    } catch (eDec) {}

    // Fallback: tetap kembalikan bila header MIME standar valid
    var mimeMatch = header.match(/^data:(image\/[a-z0-9.+-]+)/i);
    if (mimeMatch && mimeMatch[1]) {
      return { qrImage: 'data:' + mimeMatch[1] + ';base64,' + cleanB64, qrString: '' };
    }
    return { qrImage: '', qrString: '' };
  }

  for (var c = 0; c < candidates.length; c++) {
    var cand = candidates[c];
    var val = String(cand.val || '').trim().replace(/\\\//g, '/');
    if (!val) continue;

    // 0) Raw WhatsApp QR string HARUS dicek PERTAMA sebelum URL fetch & normalisasi Base64
    //    Mendukung format modern "https://wa.me/settings/linked_devices#2@..." maupun klasik "2@..."
    if (
      /^https?:\/\/(?:www\.)?wa\.me\/settings\/linked_devices#/i.test(val) ||
      /#[0-9]+@[^\s]{12,}/.test(val) ||
      /^[0-9]+@[^\s]{12,}/.test(val)
    ) {
      if (!qrString) qrString = val;
      continue;
    }

    // 1) Data URI gambar (PNG/JPEG/SVG/WebP — termasuk SVG non-base64 & reparasi MIME/base64!)
    if (/^data:image\//i.test(val)) {
      var verified = waInspectAndFixDataUri_(val, 0);
      if (verified.qrString && !qrString) qrString = verified.qrString;
      if (verified.qrImage && !qrImage) qrImage = verified.qrImage;
      continue;
    }

    // 2) HTML/snippet yang mengandung <img src="data:image/..."> atau <svg>...</svg>
    if (val.indexOf('<img') !== -1 || val.indexOf('<svg') !== -1) {
      var imgSrcMatch = val.match(/src\s*=\s*["'](data:image\/[^"']+)["']/i);
      if (imgSrcMatch && imgSrcMatch[1]) {
        var verImg = waInspectAndFixDataUri_(imgSrcMatch[1], 0);
        if (verImg.qrString && !qrString) qrString = verImg.qrString;
        if (verImg.qrImage && !qrImage) qrImage = verImg.qrImage;
        continue;
      }
      var allInlineSvgs = val.match(/<svg[\s\S]*?<\/svg>/gi) || [];
      var matchedInlineSvg = false;
      for (var isv = 0; isv < allInlineSvgs.length; isv++) {
        var fixedRawSvg = waSanitizeSvgToDataUri_(allInlineSvgs[isv]);
        if (fixedRawSvg) {
          if (!qrImage) qrImage = fixedRawSvg;
          matchedInlineSvg = true;
          break;
        }
      }
      if (matchedInlineSvg) continue;
    }

    // 3) URL gambar atau generator QR (mis. chart.googleapis.com / qrserver / quickchart / wapisender URL)
    if (/^https?:\/\//i.test(val)) {
      var embedded =
        waDecodeQueryParam_(val, 'chl') ||
        waDecodeQueryParam_(val, 'data') ||
        waDecodeQueryParam_(val, 'text') ||
        waDecodeQueryParam_(val, 'qr') ||
        waDecodeQueryParam_(val, 'code') ||
        waDecodeQueryParam_(val, 'content') ||
        waDecodeQueryParam_(val, 'value');
      if (embedded && embedded.length >= 12) {
        if (!qrString) qrString = embedded;
        continue;
      }
      // Cek juga apakah ada query param lain yang berisi payload WhatsApp 2@...
      var qIdx = val.indexOf('?');
      if (qIdx !== -1) {
        var qParts = val.slice(qIdx + 1).split('&');
        var foundInQuery = false;
        for (var qp = 0; qp < qParts.length; qp++) {
          var eq = qParts[qp].indexOf('=');
          if (eq === -1) continue;
          var pv = '';
          try { pv = decodeURIComponent(qParts[qp].slice(eq + 1).replace(/\+/g, ' ')); } catch (eQ) { pv = qParts[qp].slice(eq + 1); }
          if (/^[0-9]+@[^\s]{12,}/.test(pv)) {
            if (!qrString) qrString = pv;
            foundInQuery = true;
            break;
          }
        }
        if (foundInQuery) continue;
      }
      if (!qrImage && cand.priority) {
        var proxied = waFetchRemoteQrAsDataUrl_(val, apiKey);
        if (proxied && proxied.qrString && !qrString) qrString = proxied.qrString;
        if (proxied && proxied.qrImage && !qrImage) {
          var verProxied = waInspectAndFixDataUri_(proxied.qrImage, 0);
          if (verProxied.qrString && !qrString) qrString = verProxied.qrString;
          if (verProxied.qrImage && !qrImage) qrImage = verProxied.qrImage;
        }
      }
      continue;
    }

    // 4) Raw Base64 PNG/JPEG/GIF/WebP/SVG tanpa prefix data:image/
    //    HANYA cocok jika string ASLI (tanpa menghapus '@' atau ',') murni karakter Base64!
    var rawNoSpace = val.replace(/^base64,/i, '').replace(/\s+/g, '');
    if (rawNoSpace.length > 80 && /^[A-Za-z0-9+/=_-]+$/.test(rawNoSpace)) {
      var compact = waNormalizeBase64Payload_(rawNoSpace);
      var verRawB64 = waInspectAndFixDataUri_('data:image/png;base64,' + compact, 0);
      if (verRawB64.qrString && !qrString) {
        qrString = verRawB64.qrString;
        continue;
      }
      if (verRawB64.qrImage && !qrImage) {
        qrImage = verRawB64.qrImage;
        continue;
      }
    }

    // 5) Fallback raw QR text pada field prioritas QR (mis. qr_code berisi string token QR)
    if (cand.priority && val.length >= 16 && val.indexOf(' ') === -1 && val.indexOf('<!DOCTYPE') === -1 && val.indexOf('<html') === -1) {
      if (!qrString) qrString = val;
    }
  }

  return { qrString: qrString, qrImage: qrImage };
}

/* ============================================================================
   PERANGKAT & KONEK WA (WAGATE /session/* & /api/admin/devices/*)
   ============================================================================ */

function waNormalizeDeviceItem_(d, activeSessionId) {
  var item = d || {};
  var sid = String(item.sessionId || item.session_id || item.device_key || item.id || '').trim();
  var st = String(item.status || item.connection_status || item.state || 'disconnected').toLowerCase();
  var conn = Boolean(st === 'connected' || st === 'open' || st === 'authenticated' || item.connected === true);
  return {
    sessionId: sid,
    deviceKey: sid,
    name: String(item.name || item.device_name || item.pushName || sid || 'Perangkat WA').trim(),
    phone: normalizeWhatsApp_(String(item.phone || item.phoneNumber || item.number || '').split('@')[0].split(':')[0]),
    status: conn ? 'connected' : (st || 'disconnected'),
    connected: conn,
    webhookUrl: String(item.webhookUrl || item.webhook_url || '').trim(),
    qrCode: String(item.qrCode || item.qr_code || '').trim(),
    pairingCode: String(item.pairingCode || item.pairing_code || '').trim(),
    sentToday: Number(item.sentToday || item.sent_today || 0),
    receivedToday: Number(item.receivedToday || item.received_today || 0),
    isActive: Boolean(activeSessionId && sid === activeSessionId),
    createdAt: String(item.createdAt || item.created_at || ''),
    updatedAt: String(item.updatedAt || item.updated_at || '')
  };
}

function waListDevices_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var meta = waGetGatewayMeta_();
  if (!meta.apiKeyConfigured) {
    return {
      ok: true,
      configured: false,
      devices: [],
      quota: { used: 0, max: 0 },
      activeSessionId: '',
      gatewayMeta: meta,
      message: 'Token Aplikasi / Perangkat WAGate belum diatur.',
      timestamp: nowWita_()
    };
  }
  var res = wagateApiRequest_('GET', '/session/list');
  if (!res.ok) {
    return {
      ok: false,
      configured: true,
      devices: [],
      activeSessionId: meta.sessionId || '',
      gatewayMeta: meta,
      error: res.error || 'Gagal mengambil daftar perangkat WAGate.',
      timestamp: nowWita_()
    };
  }
  var raw = res.data || {};
  var inner = (raw.data && typeof raw.data === 'object' && !Array.isArray(raw.data)) ? raw.data : raw;
  var arr = Array.isArray(inner.devices) ? inner.devices
    : (Array.isArray(raw.data) ? raw.data
    : (Array.isArray(raw.devices) ? raw.devices : []));
  var activeSid = meta.sessionId || wagateResolveSessionId_(payload);
  var devices = arr.map(function(it) { return waNormalizeDeviceItem_(it, activeSid); }).filter(function(it) { return Boolean(it.sessionId); });
  if (!activeSid && devices.length > 0) {
    var firstConn = devices.filter(function(x) { return x.connected; })[0] || devices[0];
    activeSid = firstConn.sessionId;
    devices = devices.map(function(x) { x.isActive = x.sessionId === activeSid; return x; });
  }
  var quota = inner.quota || raw.quota || { used: devices.length, max: Number(inner.maxDevices || inner.max_devices || devices.length) };
  return {
    ok: true,
    configured: true,
    devices: devices,
    quota: quota,
    activeSessionId: activeSid,
    gatewayMeta: meta,
    timestamp: nowWita_()
  };
}

function waGetStatus_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var meta = waGetGatewayMeta_();
  if (!meta.apiKeyConfigured) {
    return {
      ok: true,
      connected: false,
      status: 'unconfigured',
      message: 'Token Aplikasi / Perangkat WAGate belum diatur di Pengaturan Super Admin atau menu WhatsApp.',
      gatewayMeta: meta,
      availableDevices: [],
      timestamp: nowWita_()
    };
  }
  var listRes = waListDevices_(payload);
  var devices = (listRes && Array.isArray(listRes.devices)) ? listRes.devices : [];
  var targetSid = String((payload && payload.sessionId) || listRes.activeSessionId || meta.sessionId || '').trim();
  if (!targetSid && devices.length > 0) {
    targetSid = devices[0].sessionId;
  }
  if (!targetSid) {
    return {
      ok: true,
      connected: false,
      status: 'no_device',
      message: 'Belum ada perangkat WhatsApp yang terdaftar di WAGate. Tambahkan perangkat baru melalui tombol "+ Tambah Perangkat WA".',
      gatewayMeta: meta,
      availableDevices: [],
      quota: listRes.quota || { used: 0, max: 0 },
      timestamp: nowWita_()
    };
  }
  var stRes = wagateApiRequest_('GET', '/session/status/' + encodeURIComponent(targetSid), null, { noRetry: true });
  var obj = (stRes.ok && stRes.data) ? (stRes.data.data || stRes.data) : {};
  var matched = devices.filter(function(d) { return d.sessionId === targetSid; })[0] || {};
  var stStr = String(obj.status || matched.status || 'disconnected').toLowerCase();
  var isConn = Boolean(stStr === 'connected' || stStr === 'open' || obj.connected === true || matched.connected === true);
  var phone = normalizeWhatsApp_(String(obj.phone || obj.phoneNumber || matched.phone || '').split('@')[0].split(':')[0]);
  var name = String(obj.name || matched.name || targetSid).trim();
  if (isConn && (phone || name)) {
    try {
      var props = PropertiesService.getScriptProperties();
      if (phone) props.setProperty('LAST_WA_DEVICE_PHONE', phone);
      if (name) props.setProperty('LAST_WA_DEVICE_NAME', name);
    } catch (eP) {}
  }
  return {
    ok: true,
    connected: isConn,
    status: isConn ? 'connected' : stStr,
    sessionId: targetSid,
    deviceName: name,
    pushName: name,
    phone: phone,
    qrCode: String(obj.qrCode || obj.qr_code || matched.qrCode || ''),
    pairingCode: String(obj.pairingCode || obj.pairing_code || matched.pairingCode || ''),
    message: isConn ? ('Perangkat "' + name + '" terhubung (' + (phone || targetSid) + ').') : ('Status perangkat: ' + stStr),
    availableDevices: devices,
    quota: listRes.quota || { used: devices.length, max: devices.length },
    gatewayMeta: meta,
    timestamp: nowWita_()
  };
}

function waStartSession_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var sid = String((payload && payload.sessionId) || '').trim();
  var name = String((payload && payload.name) || 'WA SAPADAI').trim().slice(0, 60);
  var phoneNumber = String((payload && (payload.phoneNumber || payload.phone)) || '').trim();
  if (!sid) {
    sid = 'dev_' + Utilities.getUuid().replace(/-/g, '').slice(0, 10);
  }
  var body = { sessionId: sid, name: name };
  if (phoneNumber) {
    var cleanPhone = normalizeWhatsApp_(phoneNumber);
    if (!cleanPhone || cleanPhone.length < 10) {
      return { ok: false, error: 'Format nomor WA tidak valid untuk Kode 8 Digit (contoh: 6281234567890).' };
    }
    body.phoneNumber = cleanPhone;
  }
  var res = wagateApiRequest_('POST', '/session/start', body);
  if (!res.ok) {
    return { ok: false, sessionId: sid, error: res.error || 'Gagal memulai sesi perangkat WAGate.', timestamp: nowWita_() };
  }
  var data = (res.data && res.data.data) ? res.data.data : (res.data || {});
  var retSid = String(data.sessionId || data.session_id || sid).trim();
  var qrCode = String(data.qrCode || data.qr_code || '').trim();
  var pairingCode = String(data.pairingCode || data.pairing_code || '').trim();
  var status = String(data.status || (qrCode || pairingCode ? 'qr' : 'connecting')).toLowerCase();
  if (payload && payload.setAsActive !== false && retSid) {
    try {
      var props = PropertiesService.getScriptProperties();
      props.setProperty('WAGATE_SESSION_ID', retSid);
      props.setProperty('WAPISENDER_DEVICE_KEY', retSid);
      CacheService.getScriptCache().put('WAGATE_AUTO_SESSION_ID', retSid, 60);
    } catch (eSet) {}
  }
  return {
    ok: true,
    sessionId: retSid,
    name: String(data.name || name),
    status: status,
    connected: status === 'connected',
    qrCode: qrCode,
    qrImage: qrCode,
    pairingCode: pairingCode,
    message: pairingCode
      ? 'Kode 8 digit berhasil dibuat. Masukkan di WhatsApp HP -> Perangkat Tertaut -> Tautkan dengan nomor telepon.'
      : (qrCode ? 'QR Code siap dipindai di WhatsApp HP -> Perangkat Tertaut.' : 'Sesi perangkat sedang disiapkan, cek status beberapa detik lagi.'),
    timestamp: nowWita_()
  };
}

function waGetQr_(payload) {
  return waStartSession_(payload);
}

function waRequestPairingCode_(payload) {
  var phone = String((payload && (payload.phoneNumber || payload.phone)) || '').trim();
  if (!phone) return { ok: false, error: 'Masukkan nomor WA perangkat untuk meminta Kode 8 Digit.' };
  return waStartSession_(Object.assign({}, payload || {}, { phoneNumber: phone }));
}

function waSetActiveSession_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var sid = String((payload && (payload.sessionId || payload.deviceKey)) || '').trim();
  if (!sid) return { ok: false, error: 'Session ID perangkat wajib dipilih.' };
  var props = PropertiesService.getScriptProperties();
  props.setProperties({ WAGATE_SESSION_ID: sid, WAPISENDER_DEVICE_KEY: sid }, false);
  try { CacheService.getScriptCache().put('WAGATE_AUTO_SESSION_ID', sid, 60); } catch (eC) {}
  return { ok: true, sessionId: sid, message: 'Perangkat aktif SAPADAI diubah ke ' + sid + '.', timestamp: nowWita_() };
}

function waDeviceUpdate_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'ID perangkat (sessionId) wajib dipilih.' };
  var body = {};
  if (payload && payload.name !== undefined) body.name = String(payload.name).trim();
  if (payload && payload.webhookUrl !== undefined) {
    var wh = String(payload.webhookUrl).trim();
    if (wh && !/^https:\/\//i.test(wh)) return { ok: false, error: 'Webhook URL harus menggunakan HTTPS.' };
    body.webhookUrl = wh;
  }
  var res = wagateApiRequest_('PATCH', '/api/admin/devices/' + encodeURIComponent(sid), body);
  if (!res.ok) return { ok: false, error: res.error || 'Gagal memperbarui info perangkat.' };
  return { ok: true, sessionId: sid, data: res.data && res.data.data ? res.data.data : res.data, timestamp: nowWita_() };
}

function waDeviceAction_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var cmd = String((payload && payload.command) || '').trim().toLowerCase();
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'ID perangkat (sessionId) tidak ditemukan.' };
  var res;
  if (cmd === 'logout' || cmd === 'disconnect') {
    res = wagateApiRequest_('POST', '/session/logout', { sessionId: sid });
  } else if (cmd === 'delete' || cmd === 'remove') {
    res = wagateApiRequest_('DELETE', '/session/' + encodeURIComponent(sid));
    if (res.ok) {
      var props = PropertiesService.getScriptProperties();
      if (props.getProperty('WAGATE_SESSION_ID') === sid) {
        props.deleteProperty('WAGATE_SESSION_ID');
        props.deleteProperty('WAPISENDER_DEVICE_KEY');
      }
      try { CacheService.getScriptCache().remove('WAGATE_AUTO_SESSION_ID'); } catch (eC) {}
    }
  } else {
    return waStartSession_(Object.assign({}, payload || {}, { sessionId: sid }));
  }
  if (!res.ok) {
    return { ok: false, error: res.error || ('Gagal menjalankan aksi perangkat: ' + cmd), timestamp: nowWita_() };
  }
  try {
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: String((payload && payload.actorName) || 'Super Admin'),
      actorRole: String((payload && payload.actorRole) || 'super_admin'),
      module: 'WhatsApp Gateway',
      action: cmd === 'delete' ? 'HAPUS' : 'EDIT',
      targetId: sid,
      summary: 'Aksi perangkat WAGate (' + sid + '): ' + cmd,
      status: 'BERHASIL'
    });
  } catch (eLog) {}
  return {
    ok: true,
    command: cmd,
    sessionId: sid,
    message: cmd === 'delete' ? 'Perangkat WhatsApp berhasil dihapus permanen.' : 'Perangkat WhatsApp berhasil diputuskan (logout).',
    timestamp: nowWita_()
  };
}

function waGetDeviceSettings_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'ID perangkat tidak ditemukan.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/settings');
  if (!res.ok) return { ok: false, error: res.error || 'Gagal memuat pengaturan perangkat WA.' };
  return { ok: true, sessionId: sid, settings: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waSaveDeviceSettings_(payload) {
  var guard = assertWaRole_(payload, false, 'connect');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'ID perangkat tidak ditemukan.' };
  var body = {};
  if (payload.autoRead !== undefined) body.autoRead = Boolean(payload.autoRead);
  if (payload.typingIndicator !== undefined) body.typingIndicator = Boolean(payload.typingIndicator);
  if (payload.alwaysOnline !== undefined) body.alwaysOnline = Boolean(payload.alwaysOnline);
  var res = wagateApiRequest_('PATCH', '/api/chat/' + encodeURIComponent(sid) + '/settings', body);
  if (!res.ok) return { ok: false, error: res.error || 'Gagal menyimpan pengaturan perangkat WA.' };
  return { ok: true, sessionId: sid, settings: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

/* ============================================================================
   CEK NOMOR WA AKTIF (SINGLE & BULK — TERINTEGRASI KE FORM SAPADAI)
   ============================================================================ */

function waCheckSingleNumberInternal_(sessionId, phone, forceRefresh) {
  var cleanPhone = normalizeWhatsApp_(phone);
  if (!cleanPhone || cleanPhone.length < 10 || cleanPhone.length > 15) {
    return {
      phone: cleanPhone || String(phone || ''),
      validFormat: false,
      checked: true,
      isRegistered: false,
      name: '',
      avatarUrl: '',
      about: '',
      message: 'Format nomor WhatsApp tidak valid (gunakan 10–15 digit, contoh: 0812... atau 62812...).'
    };
  }
  var cacheKey = 'WACHK_' + sessionId + '_' + cleanPhone;
  var cache = CacheService.getScriptCache();
  if (!forceRefresh) {
    try {
      var cachedRaw = cache.get(cacheKey);
      if (cachedRaw) {
        var parsedCache = JSON.parse(cachedRaw);
        if (parsedCache && typeof parsedCache === 'object') {
          parsedCache.cached = true;
          return parsedCache;
        }
      }
    } catch (eC) {}
  }

  var jid = cleanPhone + '@s.whatsapp.net';
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sessionId) + '/info/' + encodeURIComponent(jid), null, { noRetry: true });
  var resultObj;
  if (res.ok && res.data) {
    var d = (res.data.data && typeof res.data.data === 'object') ? res.data.data : res.data;
    var explicitFalse = (d.exists === false || d.isRegistered === false || d.registered === false || d.onWhatsApp === false || d.valid === false);
    var explicitTrue = (d.exists === true || d.isRegistered === true || d.registered === true || d.onWhatsApp === true || d.valid === true);
    var hasIdentity = Boolean(
      (d.jid && String(d.jid).indexOf('@') !== -1) ||
      d.avatarUrl ||
      d.about ||
      (d.name && String(d.name).trim() && String(d.name).trim() !== cleanPhone)
    );
    var isReg = explicitFalse ? false : (explicitTrue || hasIdentity);
    resultObj = {
      phone: cleanPhone,
      jid: String(d.jid || jid),
      validFormat: true,
      checked: true,
      isRegistered: isReg,
      name: String(d.name || d.pushName || d.verifiedName || '').trim(),
      avatarUrl: String(d.avatarUrl || d.avatar || '').trim(),
      about: String(d.about || d.status || '').trim(),
      message: isReg ? 'Nomor WhatsApp aktif & terdaftar.' : 'Nomor tidak terdaftar di WhatsApp.'
    };
  } else {
    var errLower = String(res.error || '').toLowerCase();
    var isNotFound = (
      res.status === 404 ||
      res.status === 400 ||
      errLower.indexOf('tidak terdaftar') !== -1 ||
      errLower.indexOf('not registered') !== -1 ||
      errLower.indexOf('not on whatsapp') !== -1 ||
      errLower.indexOf('not found') !== -1 ||
      errLower.indexOf('tidak ditemukan') !== -1
    );
    var isGatewayOffline = (
      res.status === 0 ||
      res.status === 503 ||
      errLower.indexOf('belum terhubung') !== -1 ||
      errLower.indexOf('not connected') !== -1 ||
      errLower.indexOf('disconnected') !== -1 ||
      (errLower.indexOf('session') !== -1 && errLower.indexOf('offline') !== -1)
    );
    if (isGatewayOffline) {
      return {
        phone: cleanPhone,
        validFormat: true,
        checked: false,
        gatewayOffline: true,
        isRegistered: null,
        name: '',
        avatarUrl: '',
        about: '',
        message: 'Perangkat WhatsApp gateway sedang tidak terhubung.'
      };
    }
    resultObj = {
      phone: cleanPhone,
      jid: jid,
      validFormat: true,
      checked: isNotFound,
      isRegistered: isNotFound ? false : null,
      name: '',
      avatarUrl: '',
      about: '',
      message: isNotFound ? 'Nomor tidak terdaftar / tidak aktif di WhatsApp.' : (res.error || 'Tidak dapat memverifikasi nomor WA saat ini.')
    };
  }
  if (resultObj.checked) {
    try { cache.put(cacheKey, JSON.stringify(resultObj), 600); } catch (ePut) {}
  }
  return resultObj;
}

function waCheckNumber_(payload) {
  var cfg = wagateGetConfig_();
  var rawList = [];
  if (payload && Array.isArray(payload.phones)) {
    rawList = payload.phones.slice(0, 50);
  } else if (payload && (payload.phone || payload.wa)) {
    rawList = [payload.phone || payload.wa];
  }
  if (rawList.length === 0) {
    return { ok: false, error: 'Masukkan minimal 1 nomor WhatsApp yang akan diperiksa.' };
  }
  if (!cfg.token) {
    return {
      ok: true,
      gatewayConnected: false,
      checked: false,
      message: 'Gateway WAGate belum dikonfigurasi.',
      results: rawList.map(function(ph) {
        var c = normalizeWhatsApp_(ph);
        return { phone: c || String(ph), validFormat: Boolean(c && c.length >= 10 && c.length <= 15), checked: false, isRegistered: null, name: '', avatarUrl: '', about: '', message: 'Gateway WA belum dikonfigurasi.' };
      }),
      timestamp: nowWita_()
    };
  }
  var sid = wagateResolveSessionId_(payload);
  if (!sid) {
    return {
      ok: true,
      gatewayConnected: false,
      checked: false,
      message: 'Belum ada perangkat WhatsApp yang terhubung.',
      results: rawList.map(function(ph) {
        var c = normalizeWhatsApp_(ph);
        return { phone: c || String(ph), validFormat: Boolean(c && c.length >= 10 && c.length <= 15), checked: false, isRegistered: null, name: '', avatarUrl: '', about: '', message: 'Perangkat WA belum terhubung.' };
      }),
      timestamp: nowWita_()
    };
  }
  var forceRefresh = Boolean(payload && payload.forceRefresh);
  var results = [];
  var anyOffline = false;
  for (var i = 0; i < rawList.length; i++) {
    var r = waCheckSingleNumberInternal_(sid, rawList[i], forceRefresh);
    if (r.gatewayOffline) anyOffline = true;
    results.push(r);
  }
  var single = results[0] || null;
  return {
    ok: true,
    gatewayConnected: !anyOffline,
    sessionId: sid,
    checked: Boolean(single && single.checked),
    isRegistered: single ? single.isRegistered : null,
    result: single,
    results: results,
    timestamp: nowWita_()
  };
}

/* ============================================================================
   OBROLAN WA (WHATSAPP WEB LIVE CHAT — WAGATE /api/chat/:sessionId/*)
   ============================================================================ */

function waChatList_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'Perangkat WA belum dipilih atau belum terhubung.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/chats', null, {
    query: {
      filter: String((payload && payload.filter) || 'all'),
      search: String((payload && payload.search) || ''),
      page: Number((payload && payload.page) || 1),
      pageSize: Math.min(100, Number((payload && payload.pageSize) || 50))
    }
  });
  if (!res.ok) return { ok: false, sessionId: sid, error: res.error || 'Gagal memuat daftar obrolan WA.' };
  var d = (res.data && res.data.data) || res.data || {};
  return {
    ok: true,
    sessionId: sid,
    items: Array.isArray(d.items) ? d.items : (Array.isArray(d) ? d : []),
    total: Number(d.total || 0),
    page: Number(d.page || 1),
    pageSize: Number(d.pageSize || 50),
    hasMore: Boolean(d.hasMore),
    timestamp: nowWita_()
  };
}

function waChatMessages_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'Session ID dan JID obrolan wajib diisi.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/messages/' + encodeURIComponent(jid), null, {
    query: {
      limit: Math.min(200, Number((payload && payload.limit) || 50)),
      beforeId: Number((payload && payload.beforeId) || 0),
      search: String((payload && payload.search) || '')
    }
  });
  if (!res.ok) return { ok: false, sessionId: sid, jid: jid, error: res.error || 'Gagal memuat riwayat pesan.' };
  var d = (res.data && res.data.data) || res.data || {};
  return {
    ok: true,
    sessionId: sid,
    jid: jid,
    items: Array.isArray(d.items) ? d.items : (Array.isArray(d) ? d : []),
    hasMore: Boolean(d.hasMore),
    oldestId: Number(d.oldestId || 0),
    timestamp: nowWita_()
  };
}

function waChatLoadOlder_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'Session ID dan JID obrolan wajib diisi.' };
  var res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/messages/' + encodeURIComponent(jid) + '/load-older', {});
  if (!res.ok) return { ok: false, error: res.error || 'Gagal menarik riwayat chat lama dari HP.' };
  return { ok: true, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waChatAvatar_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'JID wajib diisi.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/avatar/' + encodeURIComponent(jid), null, { noRetry: true });
  if (!res.ok) return { ok: true, url: '', jid: jid };
  var d = (res.data && res.data.data) || res.data || {};
  return { ok: true, jid: jid, url: String(d.url || d.avatarUrl || '') };
}

function waChatInfo_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'JID wajib diisi.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/info/' + encodeURIComponent(jid));
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengambil info kontak/grup.' };
  return { ok: true, info: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waChatMedia_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var msgId = String((payload && payload.msgId) || '').trim();
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !msgId) return { ok: false, error: 'msgId media wajib diisi.' };
  var res = wagateApiRequest_('GET', '/api/chat/' + encodeURIComponent(sid) + '/media/' + encodeURIComponent(msgId), null, {
    binary: true,
    query: jid ? { jid: jid } : undefined
  });
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengunduh media pesan.' };
  return { ok: true, dataUrl: res.dataUrl, mimeType: res.mimeType, sizeBytes: res.sizeBytes };
}

function waChatSend_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  var text = String((payload && payload.text) || '').trim();
  var quotedMsgId = String((payload && payload.quotedMsgId) || '').trim();
  var fileBase64 = String((payload && payload.fileBase64) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'Tujuan obrolan tidak valid.' };
  if (!text && !fileBase64) return { ok: false, error: 'Teks pesan atau lampiran file wajib diisi.' };

  var res;
  if (fileBase64) {
    var b64Part = fileBase64;
    var mimeType = String((payload && payload.fileMimeType) || 'application/octet-stream');
    if (fileBase64.indexOf('base64,') !== -1) {
      var head = fileBase64.substring(0, fileBase64.indexOf('base64,'));
      b64Part = fileBase64.substring(fileBase64.indexOf('base64,') + 7);
      var m = head.match(/^data:([^;]+);/i);
      if (m && m[1]) mimeType = m[1].trim();
    }
    var bytes = Utilities.base64Decode(b64Part);
    if (bytes.length > 15 * 1024 * 1024) {
      return { ok: false, error: 'Ukuran file lampiran maksimal 15 MB.' };
    }
    var fileName = String((payload && payload.fileName) || 'lampiran').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
    var form = {
      jid: jid,
      text: text,
      file: Utilities.newBlob(bytes, mimeType, fileName)
    };
    if (quotedMsgId) form.quotedMsgId = quotedMsgId;
    res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/send', null, { multipartPayload: form });
  } else {
    var cleanChatText = sanitizeWaMessageLinks_(text);
    var lpChat = getEffectiveLinkPreviewConfig_();
    var isChatGroup = jid.indexOf('@g.us') !== -1;
    var hasChatLink = extractUrlsFromText_(cleanChatText).length > 0;
    var body = { jid: jid, text: cleanChatText };
    if (quotedMsgId) body.quotedMsgId = quotedMsgId;
    if (hasChatLink && lpChat.enabled && (isChatGroup ? lpChat.enableWaGroup : lpChat.enableWaJapri)) {
      body.linkPreview = true;
    }
    res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/send', body);
  }
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengirim pesan di obrolan.' };
  return { ok: true, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waChatSyncGroups_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'Perangkat WA belum terhubung.' };
  var res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/sync-groups', {});
  if (!res.ok) return { ok: false, error: res.error || 'Gagal menyinkronkan grup & kontak.' };
  return { ok: true, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waChatRead_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'JID wajib diisi.' };
  var res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/read/' + encodeURIComponent(jid), {});
  return { ok: res.ok, error: res.error };
}

function waChatUpdate_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  if (!sid || !jid) return { ok: false, error: 'JID wajib diisi.' };
  var body = {};
  if (payload.isPinned !== undefined) body.isPinned = Boolean(payload.isPinned);
  if (payload.isArchived !== undefined) body.isArchived = Boolean(payload.isArchived);
  if (payload.isMuted !== undefined) body.isMuted = Boolean(payload.isMuted);
  var res = wagateApiRequest_('PATCH', '/api/chat/' + encodeURIComponent(sid) + '/chats/' + encodeURIComponent(jid), body);
  return { ok: res.ok, data: res.data, error: res.error };
}

function waChatReact_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  var msgId = String((payload && payload.msgId) || '').trim();
  if (!sid || !jid || !msgId) return { ok: false, error: 'Parameter reaksi tidak lengkap.' };
  var res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/messages/' + encodeURIComponent(jid) + '/' + encodeURIComponent(msgId) + '/react', {
    emoji: String((payload && payload.emoji) || '')
  });
  return { ok: res.ok, data: res.data, error: res.error };
}

function waChatEditMessage_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  var msgId = String((payload && payload.msgId) || '').trim();
  var text = String((payload && payload.text) || '').trim();
  if (!sid || !jid || !msgId || !text) return { ok: false, error: 'Teks pengganti wajib diisi.' };
  var res = wagateApiRequest_('PATCH', '/api/chat/' + encodeURIComponent(sid) + '/messages/' + encodeURIComponent(jid) + '/' + encodeURIComponent(msgId), { text: text });
  return { ok: res.ok, data: res.data, error: res.error };
}

function waChatDeleteMessage_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var jid = String((payload && payload.jid) || '').trim();
  var msgId = String((payload && payload.msgId) || '').trim();
  var scope = String((payload && payload.scope) || 'everyone');
  if (!sid || !jid || !msgId) return { ok: false, error: 'Parameter hapus pesan tidak lengkap.' };
  var res = wagateApiRequest_('DELETE', '/api/chat/' + encodeURIComponent(sid) + '/messages/' + encodeURIComponent(jid) + '/' + encodeURIComponent(msgId), null, {
    query: { scope: scope }
  });
  return { ok: res.ok, data: res.data, error: res.error };
}

function waChatForward_(payload) {
  var guard = assertWaRole_(payload, false, 'live_chat');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var sourceJid = String((payload && payload.sourceJid) || '').trim();
  var msgId = String((payload && payload.msgId) || '').trim();
  var targetJids = Array.isArray(payload && payload.targetJids) ? payload.targetJids.slice(0, 20) : [];
  if (!sid || !sourceJid || !msgId || targetJids.length === 0) {
    return { ok: false, error: 'Pilih minimal 1 tujuan penerusan pesan.' };
  }
  var res = wagateApiRequest_('POST', '/api/chat/' + encodeURIComponent(sid) + '/forward', {
    sourceJid: sourceJid,
    msgId: msgId,
    targetJids: targetJids
  });
  return { ok: res.ok, data: res.data, error: res.error };
}

/* ============================================================================
   BROADCAST MULTI-JADWAL & RIWAYAT BC (WAGATE /api/admin/broadcasts)
   ============================================================================ */

function waCreateBroadcast_(payload) {
  var guard = assertWaRole_(payload, false, 'kirim_pesan');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'Perangkat WA pengirim belum dipilih atau belum terhubung.' };
  var recipients = Array.isArray(payload && payload.recipients) ? payload.recipients : [];
  var messages = Array.isArray(payload && payload.messages)
    ? payload.messages.filter(function(m) { return String(m || '').trim().length > 0; })
    : (payload && payload.message ? [String(payload.message)] : []);
  if (recipients.length === 0) return { ok: false, error: 'Daftar penerima broadcast masih kosong.' };
  if (messages.length === 0 && !(payload && payload.fileBase64)) {
    return { ok: false, error: 'Isi pesan broadcast atau lampiran wajib diisi.' };
  }

  var lpBc = getEffectiveLinkPreviewConfig_();
  var cleanMessages = messages.map(function(m) { return sanitizeWaMessageLinks_(m); });
  var bcHasLink = cleanMessages.some(function(m) { return extractUrlsFromText_(m).length > 0; });
  var body = {
    sessionId: sid,
    title: String((payload && payload.title) || ('Broadcast SAPADAI ' + nowWita_())).trim().slice(0, 140),
    recipients: recipients,
    messages: cleanMessages,
    scheduleType: String((payload && payload.scheduleType) || 'now'),
    delayMinSec: Math.max(0, Number((payload && payload.delayMinSec) !== undefined ? payload.delayMinSec : 3)),
    delayMaxSec: Math.max(0, Number((payload && payload.delayMaxSec) !== undefined ? payload.delayMaxSec : 7))
  };
  if (bcHasLink && lpBc.enabled && lpBc.enableWaJapri) {
    body.linkPreview = true;
  }
  if (payload && payload.scheduledAt) body.scheduledAt = String(payload.scheduledAt);
  if (payload && Array.isArray(payload.scheduledTimes) && payload.scheduledTimes.length > 0) {
    body.scheduledTimes = payload.scheduledTimes.slice(0, 50);
  }
  if (payload && payload.recurrence && typeof payload.recurrence === 'object') {
    body.recurrence = payload.recurrence;
  }
  if (payload && Number(payload.batchSize) > 0) {
    body.batchSize = Number(payload.batchSize);
    body.batchDelaySec = Math.max(0, Number(payload.batchDelaySec || 30));
  }
  if (payload && payload.mediaUrl) {
    body.mediaUrl = String(payload.mediaUrl).trim();
    if (payload.mediaType) body.mediaType = String(payload.mediaType).trim();
  } else if (
    !(payload && payload.fileBase64) &&
    bcHasLink &&
    lpBc.enabled &&
    lpBc.enableWaJapri &&
    lpBc.waRenderMode === 'rich_banner_image' &&
    lpBc.imageUrl &&
    /^https?:\/\//i.test(lpBc.imageUrl)
  ) {
    body.mediaUrl = lpBc.imageUrl;
    body.mediaType = 'image';
  }

  var res;
  if (payload && payload.fileBase64) {
    var rawB64 = String(payload.fileBase64);
    var b64Part = rawB64;
    var mimeType = String(payload.fileMimeType || 'application/octet-stream');
    if (rawB64.indexOf('base64,') !== -1) {
      var hd = rawB64.substring(0, rawB64.indexOf('base64,'));
      b64Part = rawB64.substring(rawB64.indexOf('base64,') + 7);
      var mm = hd.match(/^data:([^;]+);/i);
      if (mm && mm[1]) mimeType = mm[1].trim();
    }
    var bytes = Utilities.base64Decode(b64Part);
    var fName = String(payload.fileName || 'lampiran_bc').replace(/[\\/:*?"<>|]+/g, '_').slice(0, 120);
    var mp = {
      sessionId: body.sessionId,
      title: body.title,
      recipients: JSON.stringify(body.recipients),
      messages: JSON.stringify(body.messages),
      scheduleType: body.scheduleType,
      delayMinSec: String(body.delayMinSec),
      delayMaxSec: String(body.delayMaxSec),
      file: Utilities.newBlob(bytes, mimeType, fName)
    };
    if (body.scheduledAt) mp.scheduledAt = body.scheduledAt;
    if (body.scheduledTimes) mp.scheduledTimes = JSON.stringify(body.scheduledTimes);
    if (body.recurrence) mp.recurrence = JSON.stringify(body.recurrence);
    if (body.batchSize) {
      mp.batchSize = String(body.batchSize);
      mp.batchDelaySec = String(body.batchDelaySec || 30);
    }
    res = wagateApiRequest_('POST', '/api/admin/broadcasts', null, { multipartPayload: mp });
  } else {
    res = wagateApiRequest_('POST', '/api/admin/broadcasts', body);
  }

  if (!res.ok) return { ok: false, error: res.error || 'Gagal membuat kampanye broadcast WAGate.' };
  try {
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'super_admin'),
      module: 'WhatsApp Broadcast',
      action: 'TAMBAH',
      targetId: sid,
      summary: 'Membuat broadcast "' + body.title + '" ke ' + recipients.length + ' penerima (' + body.scheduleType + ')',
      status: 'BERHASIL'
    });
  } catch (eLog) {}
  return { ok: true, broadcast: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waListBroadcasts_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var res = wagateApiRequest_('GET', '/api/admin/broadcasts', null, {
    query: {
      page: Number((payload && payload.page) || 1),
      pageSize: Math.min(100, Number((payload && payload.pageSize) || 25)),
      status: String((payload && payload.status) || ''),
      sessionId: String((payload && payload.sessionId) || ''),
      search: String((payload && payload.search) || '')
    }
  });
  if (!res.ok) return { ok: false, items: [], error: res.error || 'Gagal memuat riwayat broadcast.' };
  var d = (res.data && res.data.data) || res.data || {};
  var items = Array.isArray(d.items) ? d.items : (Array.isArray(d.broadcasts) ? d.broadcasts : (Array.isArray(d) ? d : []));
  return {
    ok: true,
    items: items,
    total: Number(d.total || items.length),
    page: Number(d.page || 1),
    pageSize: Number(d.pageSize || 25),
    timestamp: nowWita_()
  };
}

function waGetBroadcastRecipients_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, error: 'ID broadcast wajib diisi.' };
  var res = wagateApiRequest_('GET', '/api/admin/broadcasts/' + encodeURIComponent(id) + '/recipients', null, {
    query: {
      page: Number((payload && payload.page) || 1),
      pageSize: Math.min(100, Number((payload && payload.pageSize) || 50)),
      status: String((payload && payload.status) || '')
    }
  });
  if (!res.ok) return { ok: false, items: [], error: res.error || 'Gagal memuat rincian penerima broadcast.' };
  var d = (res.data && res.data.data) || res.data || {};
  return {
    ok: true,
    items: Array.isArray(d.items) ? d.items : (Array.isArray(d.recipients) ? d.recipients : (Array.isArray(d) ? d : [])),
    total: Number(d.total || 0),
    page: Number(d.page || 1),
    pageSize: Number(d.pageSize || 50),
    timestamp: nowWita_()
  };
}

function waBroadcastAction_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var id = String((payload && payload.id) || '').trim();
  var act = String((payload && payload.broadcastAction) || '').trim().toLowerCase();
  if (!id || ['pause', 'resume', 'send_now', 'cancel'].indexOf(act) === -1) {
    return { ok: false, error: 'ID broadcast atau aksi tidak valid.' };
  }
  var res = wagateApiRequest_('POST', '/api/admin/broadcasts/' + encodeURIComponent(id) + '/action', { action: act });
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengontrol broadcast.' };
  return { ok: true, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waDeleteBroadcast_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, error: 'ID broadcast wajib diisi.' };
  var res = wagateApiRequest_('DELETE', '/api/admin/broadcasts/' + encodeURIComponent(id));
  return { ok: res.ok, error: res.error, timestamp: nowWita_() };
}

function waBulkDeleteBroadcasts_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var ids = Array.isArray(payload && payload.ids) ? payload.ids : [];
  if (ids.length === 0) return { ok: false, error: 'Pilih minimal 1 riwayat broadcast untuk dihapus.' };
  var res = wagateApiRequest_('POST', '/api/admin/broadcasts/bulk-delete', { ids: ids });
  return { ok: res.ok, data: res.data, error: res.error, timestamp: nowWita_() };
}

function waSendGroupMessage_(payload) {
  var guard = assertWaRole_(payload, false, 'kirim_pesan');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var groupId = String((payload && (payload.groupId || payload.group || payload.to)) || '').trim();
  var message = String((payload && payload.message) || '').trim();
  if (!sid) return { ok: false, error: 'Perangkat WA belum dipilih atau belum terhubung.' };
  if (!groupId || groupId.indexOf('@g.us') === -1) return { ok: false, error: 'Group ID (@g.us) wajib dipilih.' };
  if (!message) return { ok: false, error: 'Isi pesan ke grup wajib diisi.' };
  var res = sendWaWithLinkPreview_(sid, groupId, true, message, {
    tagAll: Boolean(payload && payload.tagAll)
  });
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengirim pesan ke grup WA.' };
  return { ok: true, groupId: groupId, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waGetMessageLogs_(payload) {
  var guard = assertWaRole_(payload, false, 'riwayat_bc');
  if (!guard.ok) return guard;
  var res = wagateApiRequest_('GET', '/api/admin/logs', null, {
    query: {
      limit: Math.min(200, Number((payload && payload.limit) || 100)),
      direction: String((payload && payload.direction) || ''),
      sessionId: String((payload && payload.sessionId) || ''),
      search: String((payload && payload.search) || '')
    }
  });
  if (!res.ok) return { ok: false, items: [], error: res.error || 'Gagal memuat log pesan WAGate.' };
  var d = (res.data && res.data.data) || res.data || {};
  return {
    ok: true,
    items: Array.isArray(d.items) ? d.items : (Array.isArray(d.logs) ? d.logs : (Array.isArray(d) ? d : [])),
    timestamp: nowWita_()
  };
}

function waInferMediaType_(mimeType, fileName) {
  var m = String(mimeType || '').toLowerCase();
  var f = String(fileName || '').toLowerCase();
  if (m.indexOf('image/') === 0 || /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(f)) return 'image';
  if (m.indexOf('video/') === 0 || /\.(mp4|mov|mkv|webm|3gp)$/i.test(f)) return 'video';
  if (m.indexOf('audio/') === 0 || /\.(mp3|ogg|wav|m4a|aac|opus)$/i.test(f)) return 'audio';
  return 'document';
}

function waUploadAttachment_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  try {
    var rawB64 = String((payload && payload.base64) || '').trim();
    if (!rawB64) {
      return { ok: false, error: 'File lampiran kosong atau tidak terbaca.' };
    }
    var b64Part = rawB64;
    var detectedMime = String((payload && payload.mimeType) || '').trim();
    if (rawB64.indexOf('base64,') !== -1) {
      var headerPart = rawB64.substring(0, rawB64.indexOf('base64,'));
      b64Part = rawB64.substring(rawB64.indexOf('base64,') + 7);
      if (!detectedMime) {
        var mMatch = headerPart.match(/^data:([^;]+);/i);
        if (mMatch && mMatch[1]) detectedMime = mMatch[1].trim();
      }
    }
    if (!detectedMime) detectedMime = 'application/octet-stream';

    var bytes = Utilities.base64Decode(b64Part);
    if (!bytes || bytes.length === 0) {
      return { ok: false, error: 'Isi file lampiran tidak valid.' };
    }
    if (bytes.length > 12 * 1024 * 1024) {
      return { ok: false, error: 'Ukuran file lampiran melebihi batas maksimal 12 MB.' };
    }

    var safeName = String((payload && payload.fileName) || 'lampiran_wa')
      .trim()
      .replace(/[\\/:*?"<>|]+/g, '_')
      .slice(0, 140);
    var tsStamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');
    var driveFileName = 'WA_' + tsStamp + '_' + safeName;
    var blob = Utilities.newBlob(bytes, detectedMime, driveFileName);

    var folder = null;
    var waFolderId = '';
    try {
      waFolderId = getDriveFolderIdByKey_('wa_media', '');
    } catch (eKey) {}
    if (!waFolderId) {
      try {
        waFolderId = getDrafFolderId_();
      } catch (eDraf) {}
    }
    if (waFolderId) {
      try {
        folder = DriveApp.getFolderById(waFolderId);
      } catch (eOpen) {
        folder = null;
      }
    }
    var file = folder ? folder.createFile(blob) : DriveApp.createFile(blob);
    try {
      file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
    } catch (eShare) {}

    var fileId = file.getId();
    var mediaType = waInferMediaType_(detectedMime, safeName);
    var directUrl =
      mediaType === 'image'
        ? 'https://drive.google.com/uc?export=view&id=' + fileId
        : 'https://drive.google.com/uc?export=download&id=' + fileId;

    var lh3Url = mediaType === 'image'
      ? 'https://lh3.googleusercontent.com/d/' + fileId + '=w1600'
      : directUrl;

    return {
      ok: true,
      fileId: fileId,
      url: directUrl,
      lh3Url: lh3Url,
      fileName: safeName,
      mimeType: detectedMime,
      mediaType: mediaType,
      sizeBytes: bytes.length,
      timestamp: nowWita_()
    };
  } catch (err) {
    Logger.log('waUploadAttachment_ error: ' + err);
    return {
      ok: false,
      error: 'Gagal mengunggah lampiran WA ke Drive: ' + (err.message || String(err)),
      timestamp: nowWita_()
    };
  }
}

function waSendMessage_(payload) {
  var guard = assertWaRole_(payload, false, 'kirim_pesan');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'Perangkat WA belum dipilih atau belum terhubung.' };
  var rawTarget = String((payload && (payload.group || payload.groupId || payload.to)) || '').trim();
  var message = String((payload && payload.message) || '').trim();
  var mediaUrl = String((payload && (payload.mediaUrl || payload.media_url || payload.url)) || '').trim();
  var mediaFilename = String((payload && (payload.mediaFilename || payload.filename)) || '').trim();
  var mediaMimeType = String((payload && (payload.mediaMimeType || payload.mimeType)) || '').trim();
  var mediaType = String((payload && (payload.mediaType || payload.media_type)) || '').trim().toLowerCase();
  if (mediaUrl && !mediaType) {
    mediaType = waInferMediaType_(mediaMimeType, mediaFilename || mediaUrl);
  }

  if (!rawTarget) return { ok: false, error: 'Nomor WhatsApp atau ID Grup tujuan wajib diisi.' };
  if (!message && !mediaUrl) return { ok: false, error: 'Isi pesan atau lampiran media wajib diisi.' };

  var isGroup = rawTarget.indexOf('@g.us') !== -1;
  var cleanTo = isGroup ? rawTarget : normalizeWhatsApp_(rawTarget);
  if (!isGroup && (!cleanTo || cleanTo.length < 10)) {
    return { ok: false, error: 'Nomor WhatsApp tujuan tidak valid.' };
  }

  var res;
  if (mediaUrl) {
    res = wagateApiRequest_('POST', '/message/send-media', {
      sessionId: sid,
      to: cleanTo,
      mediaType: mediaType || 'document',
      mediaUrl: mediaUrl,
      caption: sanitizeWaMessageLinks_(message)
    });
  } else {
    res = sendWaWithLinkPreview_(sid, rawTarget, isGroup, message, {
      tagAll: Boolean(payload && payload.tagAll)
    });
  }

  if (res.ok) {
    var obj = (res.data && res.data.data) || res.data || {};
    var sentMsgId = String(obj.messageId || obj.msg_id || obj.id || '');
    return {
      ok: true,
      target: cleanTo,
      isGroup: isGroup,
      messageId: sentMsgId,
      mediaSent: Boolean(mediaUrl),
      timestamp: nowWita_()
    };
  }
  return { ok: false, target: rawTarget, error: res.error || 'Gagal mengirim pesan WhatsApp.', timestamp: nowWita_() };
}

function waListGroups_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, groups: [], error: 'Perangkat WA belum dipilih atau belum terhubung.' };
  var res = wagateApiRequest_('GET', '/group/list/' + encodeURIComponent(sid));
  if (!res.ok) {
    return { ok: false, groups: [], error: res.error || 'Gagal mengambil daftar grup WhatsApp dari WAGate.', timestamp: nowWita_() };
  }
  var raw = res.data || {};
  var arr = (raw.data && Array.isArray(raw.data.groups)) ? raw.data.groups
    : (Array.isArray(raw.data) ? raw.data
    : (Array.isArray(raw.groups) ? raw.groups : []));
  var groups = [];
  var seen = {};
  for (var k = 0; k < arr.length; k++) {
    var ng = waNormalizeGroup_(arr[k]);
    if (!ng.jid || seen[ng.jid]) continue;
    seen[ng.jid] = true;
    ng.createdAt = String(arr[k].createdAt || arr[k].creation || '');
    groups.push(ng);
  }
  groups.sort(function(a, b) {
    return a.name.toLowerCase().localeCompare(b.name.toLowerCase());
  });
  return { ok: true, sessionId: sid, groups: groups, count: groups.length, timestamp: nowWita_() };
}

function waGetGroupDetail_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid) return { ok: false, error: 'Perangkat WA belum terhubung.' };
  if (!rawJid || rawJid.indexOf('@g.us') === -1) {
    return { ok: false, error: 'Group JID tidak valid (harus berakhiran @g.us).' };
  }
  var res = wagateApiRequest_('GET', '/group/participants/' + encodeURIComponent(sid) + '/' + encodeURIComponent(rawJid));
  if (!res.ok) {
    return { ok: false, error: res.error || ('Gagal memuat detail peserta grup ' + rawJid), timestamp: nowWita_() };
  }
  var group = waNormalizeGroup_(res.data);
  if (!group.jid) group.jid = rawJid;
  return { ok: true, sessionId: sid, group: group, timestamp: nowWita_() };
}

function waGetGroupInviteLink_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid || !rawJid || rawJid.indexOf('@g.us') === -1) {
    return { ok: false, error: 'Session ID dan Group JID (@g.us) wajib valid.' };
  }
  var res = wagateApiRequest_('GET', '/group/invite/' + encodeURIComponent(sid) + '/' + encodeURIComponent(rawJid));
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengambil tautan undangan grup.' };
  var d = (res.data && res.data.data) || res.data || {};
  var link = String(d.inviteUrl || d.inviteLink || d.invite_link || d.link || d.url || '').trim();
  var code = String(d.inviteCode || d.invite_code || d.code || '').trim();
  if (!link && code) link = 'https://chat.whatsapp.com/' + code;
  return { ok: Boolean(link), inviteLink: link, groupJid: rawJid, error: link ? undefined : 'Tautan undangan tidak tersedia.', timestamp: nowWita_() };
}

function waRevokeGroupInvite_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid || !rawJid) return { ok: false, error: 'Session ID dan Group JID wajib diisi.' };
  var res = wagateApiRequest_('POST', '/group/invite/revoke', { sessionId: sid, groupId: rawJid });
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mereset tautan undangan grup.' };
  var d = (res.data && res.data.data) || res.data || {};
  return { ok: true, inviteLink: String(d.inviteUrl || d.inviteLink || d.link || ''), groupJid: rawJid, timestamp: nowWita_() };
}

function waGetGroupSettings_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid || !rawJid) return { ok: false, error: 'Session ID dan Group JID wajib diisi.' };
  var res = wagateApiRequest_('GET', '/group/settings/' + encodeURIComponent(sid) + '/' + encodeURIComponent(rawJid));
  if (!res.ok) return { ok: false, error: res.error || 'Gagal mengambil pengaturan grup.' };
  return { ok: true, settings: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waUpdateGroupSettings_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid || !rawJid) return { ok: false, error: 'Session ID dan Group JID wajib diisi.' };
  var body = { sessionId: sid, groupId: rawJid };
  if (payload.announce !== undefined) body.announce = Boolean(payload.announce);
  if (payload.announcementMessage !== undefined) body.announcementMessage = String(payload.announcementMessage);
  if (payload.subject !== undefined) body.subject = String(payload.subject).trim();
  if (payload.description !== undefined) body.description = String(payload.description).trim();
  if (payload.restrict !== undefined) body.restrict = Boolean(payload.restrict);
  if (payload.joinApprovalMode !== undefined) body.joinApprovalMode = Boolean(payload.joinApprovalMode);
  if (payload.memberAddMode !== undefined) body.memberAddMode = Boolean(payload.memberAddMode);
  var res = wagateApiRequest_('PATCH', '/group/settings', body);
  if (!res.ok) return { ok: false, error: res.error || 'Gagal memperbarui pengaturan grup.' };
  return { ok: true, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waCreateGroup_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  if (!sid) return { ok: false, error: 'Perangkat WA belum terhubung.' };
  var name = String((payload && (payload.name || payload.subject)) || '').trim();
  if (!name) return { ok: false, error: 'Nama grup wajib diisi.' };
  var rawList = Array.isArray(payload && payload.participants) ? payload.participants : [];
  var participants = [];
  var seen = {};
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i];
    var ph = normalizeWhatsApp_(typeof item === 'object' ? (item.phone || item.wa) : item);
    if (ph && ph.length >= 10 && !seen[ph]) {
      seen[ph] = true;
      participants.push(typeof item === 'object' && item.name ? { phone: ph, name: String(item.name) } : ph);
    }
  }
  var body = {
    sessionId: sid,
    subject: name,
    description: String((payload && (payload.description || payload.topic)) || '').trim(),
    participants: participants,
    batchSize: Math.max(1, Math.min(50, Number((payload && payload.batchSize) || 5))),
    batchDelaySec: Math.max(5, Number((payload && payload.batchDelaySec) || 20))
  };
  var res = wagateApiRequest_('POST', '/group/create', body);
  if (!res.ok) {
    return { ok: false, error: res.error || 'Gagal membuat grup WhatsApp baru.', timestamp: nowWita_() };
  }
  var group = waNormalizeGroup_(res.data);
  if (!group.name) group.name = name;
  try {
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: String((payload && payload.actorRole) || 'super_admin'),
      module: 'WhatsApp Grup',
      action: 'TAMBAH',
      targetId: group.jid || name,
      summary: 'Membuat grup WhatsApp baru "' + name + '" (' + participants.length + ' peserta)',
      status: 'BERHASIL'
    });
  } catch (eLog) {}
  return { ok: true, group: group, data: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waAddParticipantsBatch_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  if (!sid || !rawJid || rawJid.indexOf('@g.us') === -1) {
    return { ok: false, error: 'Session ID dan Group JID (@g.us) wajib valid.' };
  }
  var rawList = Array.isArray(payload && payload.participants) ? payload.participants : [];
  var participants = [];
  var seen = {};
  for (var i = 0; i < rawList.length; i++) {
    var item = rawList[i];
    var ph = normalizeWhatsApp_(typeof item === 'object' ? (item.phone || item.wa) : item);
    if (ph && ph.length >= 10 && !seen[ph]) {
      seen[ph] = true;
      participants.push(typeof item === 'object' && item.name ? { phone: ph, name: String(item.name) } : { phone: ph, name: ph });
    }
  }
  if (participants.length === 0) return { ok: false, error: 'Daftar nomor peserta yang ditambahkan masih kosong.' };
  var res = wagateApiRequest_('POST', '/group/add-participants', {
    sessionId: sid,
    groupId: rawJid,
    groupName: String((payload && payload.groupName) || '').trim(),
    participants: participants.slice(0, 500),
    batchSize: Math.max(1, Math.min(50, Number((payload && payload.batchSize) || 5))),
    batchDelaySec: Math.max(5, Number((payload && payload.batchDelaySec) || 25)),
    delayMinSec: Math.max(0, Number((payload && payload.delayMinSec) || 2)),
    delayMaxSec: Math.max(0, Number((payload && payload.delayMaxSec) || 5))
  });
  if (!res.ok) return { ok: false, error: res.error || 'Gagal menjadwalkan penambahan peserta grup.' };
  return { ok: true, job: (res.data && res.data.data) || res.data || {}, count: participants.length, timestamp: nowWita_() };
}

function waListParticipantJobs_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = String((payload && payload.sessionId) || '');
  var res = wagateApiRequest_('GET', '/group/participant-jobs', null, { query: sid ? { sessionId: sid } : undefined });
  if (!res.ok) return { ok: false, jobs: [], error: res.error || 'Gagal memuat antrean tambah peserta.' };
  var d = (res.data && res.data.data) || res.data || {};
  return { ok: true, jobs: Array.isArray(d.items) ? d.items : (Array.isArray(d.jobs) ? d.jobs : (Array.isArray(d) ? d : [])), timestamp: nowWita_() };
}

function waGetParticipantJobDetail_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var id = String((payload && payload.id) || '').trim();
  if (!id) return { ok: false, error: 'ID antrean wajib diisi.' };
  var res = wagateApiRequest_('GET', '/group/participant-jobs/' + encodeURIComponent(id));
  if (!res.ok) return { ok: false, error: res.error || 'Gagal memuat detail antrean peserta.' };
  return { ok: true, job: (res.data && res.data.data) || res.data || {}, timestamp: nowWita_() };
}

function waParticipantJobAction_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var id = String((payload && payload.id) || '').trim();
  var act = String((payload && payload.jobAction) || '').trim().toLowerCase();
  if (!id || ['pause', 'resume', 'cancel'].indexOf(act) === -1) {
    return { ok: false, error: 'Aksi antrean tidak valid.' };
  }
  var res = wagateApiRequest_('POST', '/group/participant-jobs/' + encodeURIComponent(id) + '/action', { action: act });
  return { ok: res.ok, data: res.data, error: res.error, timestamp: nowWita_() };
}

function waGroupParticipantsAction_(payload) {
  var guard = assertWaRole_(payload, false, 'groups');
  if (!guard.ok) return guard;
  var sid = wagateResolveSessionId_(payload);
  var rawJid = String((payload && (payload.groupJid || payload.groupId || payload.jid)) || '').trim();
  var actionType = String((payload && payload.participantAction) || 'add').trim().toLowerCase();
  if (!sid) return { ok: false, error: 'Perangkat WA belum terhubung.' };
  if (!rawJid || rawJid.indexOf('@g.us') === -1) {
    return { ok: false, error: 'Group JID tidak valid (harus berakhiran @g.us).' };
  }
  if (actionType === 'add') {
    return waAddParticipantsBatch_(payload);
  }
  if (['remove', 'promote', 'demote'].indexOf(actionType) === -1) {
    return { ok: false, error: 'Aksi peserta tidak dikenal: ' + actionType };
  }
  var rawList = Array.isArray(payload && payload.participants) ? payload.participants : [];
  var participants = [];
  var seen = {};
  for (var i = 0; i < rawList.length; i++) {
    var rawP = String(rawList[i] || '').trim();
    if (!rawP) continue;
    var val = rawP.indexOf('@') !== -1 ? rawP : normalizeWhatsApp_(rawP);
    if (val && !seen[val]) {
      seen[val] = true;
      participants.push(val);
    }
  }
  if (participants.length === 0) {
    return { ok: false, error: 'Daftar peserta yang dipilih kosong atau tidak valid.' };
  }
  var res = wagateApiRequest_('POST', '/group/participants/action', {
    sessionId: sid,
    groupId: rawJid,
    action: actionType,
    participants: participants.slice(0, 50)
  });
  if (!res.ok) {
    return { ok: false, action: actionType, groupJid: rawJid, error: res.error || ('Gagal menjalankan aksi ' + actionType + ' peserta grup.'), timestamp: nowWita_() };
  }
  var resultsMap = {};
  participants.forEach(function(ph) {
    var key = ph.indexOf('@') !== -1 ? normalizeWhatsApp_(ph.split('@')[0]) || ph : ph;
    resultsMap[key] = { ok: true, statusCode: 200, message: 'Berhasil' };
  });
  return {
    ok: true,
    action: actionType,
    groupJid: rawJid,
    participants: participants,
    results: resultsMap,
    raw: res.data,
    timestamp: nowWita_()
  };
}

/* ============================================================================
   ATURAN AUDIT GRUP WA & ORANG KHUSUS (SHEET 19_WA_Grup_Aturan)
   ============================================================================ */

function getWaAuditConfig_() {
  var ss = getSpreadsheet_();
  var sheet = ensureSheetWithHeaders_(ss, 'WAGrupAturan', SAPADAI_SHEETS.WAGrupAturan);
  var rows = readSheetObjects_('WAGrupAturan');
  var groupRules = [];
  var specialContacts = [];

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var id = cleanSheetText_(r.id);
    var tipe = String(r.tipe || '').trim().toUpperCase();
    if (!id) continue;
    var cfg = {};
    try { cfg = r.configJson ? JSON.parse(String(r.configJson)) : {}; } catch (e) { cfg = {}; }
    if (tipe === 'GROUP_RULE') {
      groupRules.push({
        id: id,
        groupJid: cleanSheetText_(r.groupJid),
        groupName: String(r.nama || '').trim(),
        kategori: String(r.kategori || 'Umum').trim(),
        statuses: Array.isArray(cfg.statuses) ? cfg.statuses : ['Aktif'],
        gender: String(cfg.gender || 'ALL'),
        kelompokIds: Array.isArray(cfg.kelompokIds) ? cfg.kelompokIds : [],
        provinsiList: Array.isArray(cfg.provinsiList) ? cfg.provinsiList : [],
        extraUserIds: Array.isArray(cfg.extraUserIds) ? cfg.extraUserIds : [],
        excludedUserIds: Array.isArray(cfg.excludedUserIds) ? cfg.excludedUserIds : [],
        specialContactIds: Array.isArray(cfg.specialContactIds) ? cfg.specialContactIds : [],
        catatan: String(r.catatan || '').trim(),
        updatedAt: String(r.updatedAt || '').trim(),
        updatedBy: String(r.updatedBy || '').trim()
      });
    } else if (tipe === 'SPECIAL_CONTACT') {
      specialContacts.push({
        id: id,
        nama: String(r.nama || '').trim(),
        wa: normalizeWhatsApp_(cleanSheetText_(r.wa)),
        jabatan: String(r.kategori || '').trim(),
        catatan: String(r.catatan || '').trim(),
        updatedAt: String(r.updatedAt || '').trim(),
        updatedBy: String(r.updatedBy || '').trim()
      });
    }
  }
  return {
    ok: true,
    groupRules: groupRules,
    specialContacts: specialContacts,
    timestamp: nowWita_()
  };
}

function saveWaGroupRule_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rule = (payload && payload.rule) || payload || {};
    var groupJid = String(rule.groupJid || '').trim();
    var groupName = String(rule.groupName || '').trim();
    if (!groupJid || groupJid.indexOf('@g.us') === -1) {
      return { ok: false, error: 'Group JID (@g.us) wajib dipilih/diisi.' };
    }
    if (!groupName) groupName = groupJid;

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'WAGrupAturan', SAPADAI_SHEETS.WAGrupAturan);
    var hm = getHeaderMap_(sheet);
    var targetId = cleanSheetText_(rule.id) || ('WGR-' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMddHHmmss') + '-' + Math.floor(Math.random() * 900 + 100));
    var existingIdx = -1;
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var idCol = colIdx_(hm, 'id');
      var jidCol = colIdx_(hm, 'groupJid');
      var tipeCol = colIdx_(hm, 'tipe');
      var vals = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getDisplayValues();
      for (var i = 0; i < vals.length; i++) {
        var rId = idCol >= 0 ? cleanSheetText_(vals[i][idCol]) : '';
        var rTipe = tipeCol >= 0 ? String(vals[i][tipeCol] || '').trim().toUpperCase() : '';
        var rJid = jidCol >= 0 ? cleanSheetText_(vals[i][jidCol]) : '';
        if ((rId && rId === targetId) || (rTipe === 'GROUP_RULE' && rJid === groupJid)) {
          existingIdx = i + 2;
          targetId = rId || targetId;
          break;
        }
      }
    }

    var cfgObj = {
      statuses: Array.isArray(rule.statuses) ? rule.statuses : ['Aktif'],
      gender: String(rule.gender || 'ALL'),
      kelompokIds: Array.isArray(rule.kelompokIds) ? rule.kelompokIds : [],
      provinsiList: Array.isArray(rule.provinsiList) ? rule.provinsiList : [],
      extraUserIds: Array.isArray(rule.extraUserIds) ? rule.extraUserIds : [],
      excludedUserIds: Array.isArray(rule.excludedUserIds) ? rule.excludedUserIds : [],
      specialContactIds: Array.isArray(rule.specialContactIds) ? rule.specialContactIds : []
    };
    var tsNow = nowWita_();
    var actorName = String((payload && payload.actorName) || 'Admin');

    writeRowByHeaderMap_(sheet, hm, existingIdx, {
      id: "'" + targetId,
      tipe: 'GROUP_RULE',
      groupJid: "'" + groupJid,
      nama: groupName,
      wa: '',
      kategori: String(rule.kategori || 'Umum').trim(),
      configJson: "'" + JSON.stringify(cfgObj),
      catatan: String(rule.catatan || '').trim(),
      updatedAt: tsNow,
      updatedBy: actorName
    });

    var fresh = getWaAuditConfig_();
    return {
      ok: true,
      id: targetId,
      groupRules: fresh.groupRules,
      specialContacts: fresh.specialContacts,
      timestamp: tsNow
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan aturan grup WA: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteWaGroupRule_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetId = cleanSheetText_(payload && payload.id);
    if (!targetId) return { ok: false, error: 'ID aturan grup wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'WAGrupAturan');
    if (sheet && sheet.getLastRow() >= 2) {
      var hm = getHeaderMap_(sheet);
      var idCol = colIdx_(hm, 'id');
      if (idCol >= 0) {
        var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
        for (var i = vals.length - 1; i >= 0; i--) {
          if (cleanSheetText_(vals[i][idCol]) === targetId) {
            sheet.deleteRow(i + 2);
          }
        }
      }
    }
    var fresh = getWaAuditConfig_();
    return { ok: true, groupRules: fresh.groupRules, specialContacts: fresh.specialContacts, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus aturan grup WA: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveWaSpecialContact_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var c = (payload && payload.contact) || payload || {};
    var nama = String(c.nama || '').trim();
    var wa = normalizeWhatsApp_(c.wa || '');
    if (!nama) return { ok: false, error: 'Nama orang khusus wajib diisi.' };
    if (!wa || wa.length < 10) return { ok: false, error: 'Nomor WhatsApp orang khusus tidak valid.' };

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'WAGrupAturan', SAPADAI_SHEETS.WAGrupAturan);
    var hm = getHeaderMap_(sheet);
    var targetId = cleanSheetText_(c.id) || ('WSC-' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMddHHmmss') + '-' + Math.floor(Math.random() * 900 + 100));
    var existingIdx = -1;
    var lastRow = sheet.getLastRow();
    if (lastRow >= 2) {
      var idCol = colIdx_(hm, 'id');
      if (idCol >= 0) {
        var vals = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getDisplayValues();
        for (var i = 0; i < vals.length; i++) {
          if (cleanSheetText_(vals[i][idCol]) === targetId) {
            existingIdx = i + 2;
            break;
          }
        }
      }
    }

    var tsNow = nowWita_();
    var actorName = String((payload && payload.actorName) || 'Admin');
    writeRowByHeaderMap_(sheet, hm, existingIdx, {
      id: "'" + targetId,
      tipe: 'SPECIAL_CONTACT',
      groupJid: '',
      nama: nama,
      wa: asSheetTextPhone_(wa),
      kategori: String(c.jabatan || 'Pengurus / Khusus').trim(),
      configJson: "'{}",
      catatan: String(c.catatan || '').trim(),
      updatedAt: tsNow,
      updatedBy: actorName
    });

    var fresh = getWaAuditConfig_();
    return {
      ok: true,
      id: targetId,
      groupRules: fresh.groupRules,
      specialContacts: fresh.specialContacts,
      timestamp: tsNow
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan kontak khusus WA: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteWaSpecialContact_(payload) {
  var guard = assertWaRole_(payload, false);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetId = cleanSheetText_(payload && payload.id);
    if (!targetId) return { ok: false, error: 'ID kontak khusus wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'WAGrupAturan');
    if (sheet && sheet.getLastRow() >= 2) {
      var hm = getHeaderMap_(sheet);
      var idCol = colIdx_(hm, 'id');
      if (idCol >= 0) {
        var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
        for (var i = vals.length - 1; i >= 0; i--) {
          if (cleanSheetText_(vals[i][idCol]) === targetId) {
            sheet.deleteRow(i + 2);
          }
        }
      }
    }
    var fresh = getWaAuditConfig_();
    return { ok: true, groupRules: fresh.groupRules, specialContacts: fresh.specialContacts, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus kontak khusus WA: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   WEBHOOK WAPISENDER, LIVE CHAT LOG & ANALITIK KEAKTIFAN GRUP (10_WA_Chat)
   ============================================================================ */

function appendWaChatLogEntry_(entry) {
  var lock = LockService.getScriptLock();
  var gotLock = lock.tryLock(15000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'WAChatLog', SAPADAI_SHEETS.WAChatLog);
    var hm = getHeaderMap_(sheet);
    var msgId = String(entry.messageId || '').trim();

    // Cegah duplikasi messageId dari webhook + outgoing send
    if (msgId && sheet.getLastRow() >= 2) {
      var checkRows = Math.min(80, sheet.getLastRow() - 1);
      var startRow = Math.max(2, sheet.getLastRow() - checkRows + 1);
      var msgIdIdx = colIdx_(hm, 'messageId');
      if (msgIdIdx >= 0) {
        var recentIds = sheet.getRange(startRow, msgIdIdx + 1, checkRows, 1).getDisplayValues();
        for (var i = 0; i < recentIds.length; i++) {
          if (cleanSheetText_(recentIds[i][0]) === msgId) return { ok: true, duplicate: true };
        }
      }
    }

    var nowMs = entry.timestampMs ? Number(entry.timestampMs) : Date.now();
    var tsLabel = entry.timestamp || nowWita_();
    var textVal = String(entry.messageText || '');
    var charCount = textVal.length;
    var rowId = 'WCL-' + nowMs.toString(36).toUpperCase() + '-' + Math.floor(Math.random() * 900 + 100);

    writeRowByHeaderMap_(sheet, hm, -1, {
      id: "'" + rowId,
      timestamp: tsLabel,
      timestampMs: nowMs,
      direction: String(entry.direction || 'IN').toUpperCase(),
      chatType: String(entry.chatType || 'private').toLowerCase(),
      chatJid: "'" + String(entry.chatJid || '').trim(),
      chatName: String(entry.chatName || '').trim(),
      senderPhone: asSheetTextPhone_(entry.senderPhone || ''),
      senderName: String(entry.senderName || '').trim(),
      messageType: String(entry.messageType || 'text').trim(),
      messageText: textVal.slice(0, 4000),
      charCount: charCount,
      messageId: msgId ? ("'" + msgId) : '',
      deviceKey: String(entry.deviceKey || '').trim(),
      status: String(entry.status || 'RECEIVED').trim()
    });

    // Jaga agar Sheet tetap ringan (maksimal 5000 pesan terbaru)
    var maxRows = 5000;
    if (sheet.getLastRow() > maxRows + 120) {
      sheet.deleteRows(2, sheet.getLastRow() - maxRows);
    }
    return { ok: true, id: rowId };
  } finally {
    if (gotLock) lock.releaseLock();
  }
}

function handleWapisenderWebhook_(e, body) {
  var props = PropertiesService.getScriptProperties();
  var expectedSecret = String(props.getProperty('WAPISENDER_WEBHOOK_SECRET') || '').trim();
  if (expectedSecret) {
    var provided = String(
      (e && e.parameter && (e.parameter.secret || e.parameter.webhook_secret || e.parameter.token)) ||
      body.webhook_secret ||
      body.secret ||
      ''
    ).trim();
    if (!provided || !constantTimeEqual_(provided, expectedSecret)) {
      return { ok: false, error: 'Unauthorized webhook secret.' };
    }
  }

  var eventName = String(body.event || body.type || 'message').trim();
  var eventLower = eventName.toLowerCase();
  var deviceKey = String(body.device_key || body.deviceKey || (body.data && body.data.device_key) || '').trim();
  var nowTs = nowWita_();

  var propUpdates = {
    LAST_WA_WEBHOOK_AT: nowTs,
    LAST_WA_WEBHOOK_EVENT: eventName
  };
  if (deviceKey) propUpdates.LAST_WA_WEBHOOK_DEVICE = deviceKey;

  var data = (body.data && typeof body.data === 'object') ? body.data : body;

  // Catat info status perangkat bila event koneksi masuk
  if (
    eventLower.indexOf('device') !== -1 ||
    eventLower.indexOf('connection') !== -1 ||
    eventLower.indexOf('session') !== -1
  ) {
    var dPhone = normalizeWhatsApp_(String(data.phone || data.number || data.phone_number || data.jid || '').split('@')[0].split(':')[0]);
    var dName = String(data.name || data.push_name || data.pushName || data.device_name || '').trim();
    if (dPhone) propUpdates.LAST_WA_DEVICE_PHONE = dPhone;
    if (dName) propUpdates.LAST_WA_DEVICE_NAME = dName;
    props.setProperties(propUpdates);
    return { ok: true, handled: 'device_event', event: eventName, timestamp: nowTs };
  }

  props.setProperties(propUpdates);

  // Abaikan event non-pesan (typing, presence, receipt, reaction, ack)
  var ignoredEvents = ['ack', 'receipt', 'presence', 'typing', 'messages.status', 'message.ack', 'reaction', 'group_participant_join', 'group_participant_leave'];
  for (var ig = 0; ig < ignoredEvents.length; ig++) {
    if (eventLower === ignoredEvents[ig]) {
      return { ok: true, ignored: true, event: eventName };
    }
  }

  var rawChatJid = String(
    data.chat_jid || data.chatJid || data.group_jid || data.groupJid || data.remote_jid || data.remoteJid || data.from || data.to || ''
  ).trim();
  var rawSenderJid = String(
    data.sender_jid || data.senderJid || data.participant || data.author || data.from || ''
  ).trim();

  var isGroup = Boolean(
    data.is_group === true ||
    data.isGroup === true ||
    rawChatJid.indexOf('@g.us') !== -1
  );
  var isFromMe = Boolean(
    data.is_from_me === true ||
    data.isFromMe === true ||
    data.fromMe === true ||
    data.from_me === true ||
    eventLower === 'message.sent'
  );

  var senderPhone = normalizeWhatsApp_(
    String(data.sender_phone || data.phone || rawSenderJid.split('@')[0] || rawChatJid.split('@')[0] || '').split(':')[0]
  );
  var senderName = String(
    data.sender_name || data.senderName || data.push_name || data.pushName || data.notify_name || senderPhone || ''
  ).trim();

  var chatJid = rawChatJid;
  if (!chatJid && senderPhone) {
    chatJid = senderPhone + '@s.whatsapp.net';
  } else if (chatJid && chatJid.indexOf('@') === -1) {
    var normChat = normalizeWhatsApp_(chatJid);
    if (normChat) chatJid = normChat + '@s.whatsapp.net';
  }

  var chatName = String(
    data.group_name || data.groupName || data.chat_name || data.chatName || (isGroup ? chatJid : senderName) || chatJid
  ).trim();

  var msgText = String(
    data.message || data.text || data.body || data.caption || data.content ||
    (data.extendedTextMessage && data.extendedTextMessage.text) || ''
  ).trim();
  var msgType = String(data.message_type || data.messageType || data.type || (msgText ? 'text' : 'media')).trim();
  if (!msgText && msgType && msgType !== 'text') {
    msgText = '[' + msgType.toUpperCase() + ']';
  }
  if (!chatJid || !msgText) {
    return { ok: true, ignored: true, reason: 'no_chat_or_message', event: eventName };
  }

  var msgId = String(data.message_id || data.messageId || data.id || '').trim();
  var rawTs = Number(data.timestamp || data.messageTimestamp || 0);
  var tsMs = rawTs > 0 ? (rawTs < 10000000000 ? rawTs * 1000 : rawTs) : Date.now();

  appendWaChatLogEntry_({
    timestamp: Utilities.formatDate(new Date(tsMs), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss'),
    timestampMs: tsMs,
    direction: isFromMe ? 'OUT' : 'IN',
    chatType: isGroup ? 'group' : 'private',
    chatJid: chatJid,
    chatName: chatName,
    senderPhone: senderPhone,
    senderName: senderName,
    messageType: msgType,
    messageText: msgText,
    messageId: msgId,
    deviceKey: deviceKey || getProp_('WAPISENDER_DEVICE_KEY', ''),
    status: isFromMe ? 'SENT' : 'RECEIVED'
  });

  return { ok: true, logged: true, event: eventName, chatJid: chatJid, timestamp: nowTs };
}

function waSaveWebhookSecret_(payload) {
  var guard = assertWaRole_(payload);
  if (!guard.ok) return guard;
  var props = PropertiesService.getScriptProperties();
  var secret = String((payload && payload.webhookSecret) || '').trim();
  if (secret) {
    props.setProperty('WAPISENDER_WEBHOOK_SECRET', secret);
  } else if (payload && payload.clearSecret === true) {
    props.deleteProperty('WAPISENDER_WEBHOOK_SECRET');
  }
  return { ok: true, gatewayMeta: waGetGatewayMeta_(), timestamp: nowWita_() };
}

function waGetLiveChats_(payload) {
  var guard = assertWaRole_(payload);
  if (!guard.ok) return guard;
  var limit = Math.min(1200, Math.max(50, Number((payload && payload.limit) || 600)));
  var filterJid = String((payload && payload.chatJid) || '').trim();
  var rows = readSheetObjects_('WAChatLog');
  var messages = [];

  for (var i = Math.max(0, rows.length - limit); i < rows.length; i++) {
    var r = rows[i];
    var cj = cleanSheetText_(r.chatJid);
    if (!cj) continue;
    if (filterJid && cj !== filterJid) continue;
    var msgText = String(r.messageText || '');
    messages.push({
      id: cleanSheetText_(r.id),
      timestamp: String(r.timestamp || '').trim(),
      timestampMs: Number(r.timestampMs || 0),
      direction: String(r.direction || 'IN').toUpperCase() === 'OUT' ? 'OUT' : 'IN',
      chatType: String(r.chatType || (cj.indexOf('@g.us') !== -1 ? 'group' : 'private')).toLowerCase(),
      chatJid: cj,
      chatName: String(r.chatName || cj).trim(),
      senderPhone: normalizeWhatsApp_(cleanSheetText_(r.senderPhone)),
      senderName: String(r.senderName || '').trim(),
      messageType: String(r.messageType || 'text').trim(),
      messageText: msgText,
      charCount: Number(r.charCount || msgText.length || 0),
      messageId: cleanSheetText_(r.messageId),
      deviceKey: String(r.deviceKey || '').trim(),
      status: String(r.status || '').trim()
    });
  }

  return {
    ok: true,
    messages: messages,
    totalLogged: rows.length,
    gatewayMeta: waGetGatewayMeta_(),
    timestamp: nowWita_()
  };
}

function waGetGroupActivityStats_(payload) {
  var guard = assertWaRole_(payload);
  if (!guard.ok) return guard;
  var targetJid = String((payload && payload.groupJid) || '').trim();
  var startMs = Number((payload && payload.startMs) || 0);
  var endMs = Number((payload && payload.endMs) || 0);

  var rows = readSheetObjects_('WAChatLog');
  var groupMap = {};

  for (var i = 0; i < rows.length; i++) {
    var r = rows[i];
    var cj = cleanSheetText_(r.chatJid);
    var cType = String(r.chatType || '').toLowerCase();
    if (!cj || (cType !== 'group' && cj.indexOf('@g.us') === -1)) continue;
    if (targetJid && cj !== targetJid) continue;

    var tsMs = Number(r.timestampMs || 0);
    if (startMs > 0 && tsMs > 0 && tsMs < startMs) continue;
    if (endMs > 0 && tsMs > 0 && tsMs > endMs) continue;

    if (!groupMap[cj]) {
      groupMap[cj] = {
        groupJid: cj,
        groupName: String(r.chatName || cj).trim(),
        totalMessages: 0,
        totalChars: 0,
        senders: {}
      };
    }
    var g = groupMap[cj];
    var nameCandidate = String(r.chatName || '').trim();
    if (nameCandidate && nameCandidate !== cj) g.groupName = nameCandidate;

    var phone = normalizeWhatsApp_(cleanSheetText_(r.senderPhone)) || 'UNKNOWN';
    var senderName = String(r.senderName || '').trim();
    var msgText = String(r.messageText || '');
    var chars = Number(r.charCount || msgText.length || 0);

    g.totalMessages++;
    g.totalChars += chars;

    if (!g.senders[phone]) {
      g.senders[phone] = {
        phone: phone,
        senderName: senderName || phone,
        messageCount: 0,
        charCount: 0,
        firstMessageMs: tsMs,
        lastMessageMs: tsMs,
        lastMessageAt: String(r.timestamp || '').trim()
      };
    }
    var s = g.senders[phone];
    if (senderName && (!s.senderName || s.senderName === phone)) s.senderName = senderName;
    s.messageCount++;
    s.charCount += chars;
    if (tsMs > 0 && (s.firstMessageMs === 0 || tsMs < s.firstMessageMs)) s.firstMessageMs = tsMs;
    if (tsMs >= s.lastMessageMs) {
      s.lastMessageMs = tsMs;
      s.lastMessageAt = String(r.timestamp || '').trim();
    }
  }

  var groupsOut = Object.keys(groupMap).map(function(jid) {
    var g = groupMap[jid];
    var senderArr = Object.keys(g.senders).map(function(ph) {
      var item = g.senders[ph];
      item.avgChars = item.messageCount > 0 ? Math.round(item.charCount / item.messageCount) : 0;
      return item;
    });
    return {
      groupJid: g.groupJid,
      groupName: g.groupName,
      totalMessages: g.totalMessages,
      totalChars: g.totalChars,
      senders: senderArr
    };
  });

  return {
    ok: true,
    groups: groupsOut,
    gatewayMeta: waGetGatewayMeta_(),
    timestamp: nowWita_()
  };
}

/* ============================================================================
   NOTIFIKASI EMAIL & TOKEN SANDI 5 MENIT
   ============================================================================ */

function escapeEmailHtml_(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escapeEmailAttr_(str) {
  return escapeEmailHtml_(str).replace(/'/g, '&#39;');
}

function linkifyEmailHtmlUrls_(escapedHtml) {
  return String(escapedHtml || '').replace(/(^|[\s(>])(https?:\/\/[^\s<>"'`*_~]+)/gi, function(match, prefix, url) {
    var cleanUrl = String(url || '').replace(/[.,;:!?)}\]]+$/, '');
    var trail = String(url || '').slice(cleanUrl.length);
    return prefix + '<a href="' + escapeEmailAttr_(cleanUrl) + '" target="_blank" rel="noopener noreferrer" style="color:#016a5c;font-weight:600;text-decoration:underline;word-break:break-all;">' + escapeEmailHtml_(cleanUrl) + '</a>' + trail;
  });
}

function getLinkPreviewThemePalette_(lp) {
  var tid = String((lp && lp.themeId) || 'wahdah_emerald');
  if (tid === 'custom_palette') {
    var bg1 = (lp && lp.customBgStart) || '#014f45';
    var bg2 = (lp && lp.customBgEnd) || '#086575';
    var acc = (lp && lp.customAccentColor) || '#ebba06';
    return { isLight: false, bgStart: bg1, bgEnd: bg2, accent: acc, cardBg: '#0b2220', textPrimary: '#ffffff', textSecondary: '#d1fae5', textMuted: '#99f6e4', borderColor: acc };
  }
  var map = {
    sync_active_theme: { isLight: false, bgStart: '#014d43', bgEnd: '#086575', accent: '#ebba06', cardBg: '#043c35', textPrimary: '#ffffff', textSecondary: '#e2f4f0', textMuted: '#a7f3d0', borderColor: '#0f766e' },
    wahdah_emerald: { isLight: false, bgStart: '#014f45', bgEnd: '#086575', accent: '#ebba06', cardBg: '#043b34', textPrimary: '#ffffff', textSecondary: '#e2f4f0', textMuted: '#a7f3d0', borderColor: '#0f766e' },
    royal_sapphire: { isLight: false, bgStart: '#09203f', bgEnd: '#0369a1', accent: '#38bdf8', cardBg: '#0c2d57', textPrimary: '#ffffff', textSecondary: '#e0f2fe', textMuted: '#bae6fd', borderColor: '#0284c7' },
    midnight_aurora: { isLight: false, bgStart: '#0f172a', bgEnd: '#134e4a', accent: '#34d399', cardBg: '#111827', textPrimary: '#f8fafc', textSecondary: '#e2e8f0', textMuted: '#94a3b8', borderColor: '#334155' },
    warm_editorial: { isLight: true, bgStart: '#fdfbf7', bgEnd: '#efe4cf', accent: '#b45309', cardBg: '#faf6ee', textPrimary: '#14332a', textSecondary: '#334155', textMuted: '#64748b', borderColor: '#d6c7ab' },
    minimal_ivory: { isLight: true, bgStart: '#ffffff', bgEnd: '#eef6ff', accent: '#0284c7', cardBg: '#f8fafc', textPrimary: '#0f172a', textSecondary: '#334155', textMuted: '#64748b', borderColor: '#cbd5e1' },
    crimson_gold: { isLight: false, bgStart: '#3b0716', bgEnd: '#9f1239', accent: '#fbbf24', cardBg: '#4c0519', textPrimary: '#ffffff', textSecondary: '#ffe4e6', textMuted: '#fecdd3', borderColor: '#9f1239' },
    deep_obsidian: { isLight: false, bgStart: '#09090b', bgEnd: '#27272a', accent: '#f59e0b', cardBg: '#18181b', textPrimary: '#fafafa', textSecondary: '#e4e4e7', textMuted: '#a1a1aa', borderColor: '#3f3f46' },
    teal_wave: { isLight: false, bgStart: '#115e59', bgEnd: '#0284c7', accent: '#fde047', cardBg: '#0f5257', textPrimary: '#ffffff', textSecondary: '#f0fdfa', textMuted: '#99f6e4', borderColor: '#0d9488' }
  };
  return map[tid] || map.wahdah_emerald;
}

function buildSingleEmailLinkPreviewCardHtml_(url, lp) {
  var pal = getLinkPreviewThemePalette_(lp);
  var isPortal = isPortalRelatedUrl_(url, lp);
  var domain = String(url || '').replace(/^https?:\/\//i, '').split('/')[0] || 'sapadai.web.id';
  var radiusPx = lp.cornerStyle === 'sharp' ? 6 : (lp.cornerStyle === 'pill_soft' ? 22 : 14);
  var ctaBg = pal.accent;
  var ctaTextCol = pal.isLight ? '#ffffff' : '#0f172a';
  var cardTitle = isPortal ? (lp.title || 'SAPADAI — Layanan Dai Utusan') : (domain + ' — Tautan Resmi');
  var cardSub = isPortal ? (lp.subtitle || '') : '';
  var cardDesc = isPortal ? (lp.description || '') : ('Klik untuk membuka tautan: ' + url);
  var cardBadge = lp.showBadge ? (isPortal ? (lp.badgeText || 'PORTAL RESMI SAPADAI') : 'TAUTAN TERLAMPIR') : '';
  var cardCta = lp.showCta ? (isPortal ? (lp.ctaText || 'Buka Portal SAPADAI') : 'Buka Tautan') : '';
  var cardFooter = lp.showFooter ? (isPortal ? (lp.footerText || domain) : domain) : '';
  var showImg = isPortal && lp.imageUrl && /^https?:\/\//i.test(lp.imageUrl);
  var safeUrl = escapeEmailAttr_(url);

  if (lp.frameSize === 'compact') {
    var thumbCell = showImg
      ? '<td width="150" valign="middle" style="padding:12px 0 12px 12px;">' +
        '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">' +
        '<img src="' + escapeEmailAttr_(lp.imageUrl) + '" alt="' + escapeEmailAttr_(cardTitle) + '" width="138" style="display:block;width:138px;max-width:138px;height:auto;border:0;border-radius:' + Math.max(4, radiusPx - 4) + 'px;" />' +
        '</a></td>'
      : '';
    return (
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="margin:16px 0;border-collapse:separate;border-spacing:0;border:1px solid ' + pal.borderColor + ';border-radius:' + radiusPx + 'px;overflow:hidden;background:' + pal.cardBg + ';background-image:linear-gradient(135deg,' + pal.bgStart + ',' + pal.bgEnd + ');">' +
      '<tr>' + thumbCell +
      '<td valign="middle" style="padding:14px 16px;font-family:Montserrat,Arial,sans-serif;">' +
      (cardBadge ? '<div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:' + pal.accent + ';margin-bottom:4px;">' + escapeEmailHtml_(cardBadge) + '</div>' : '') +
      '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:block;font-size:14px;font-weight:800;line-height:1.35;color:' + pal.textPrimary + ';text-decoration:none;margin-bottom:4px;">' + escapeEmailHtml_(cardTitle) + '</a>' +
      (lp.showDescription && cardDesc ? '<div style="font-size:12px;line-height:1.45;color:' + pal.textSecondary + ';margin-bottom:8px;">' + escapeEmailHtml_(cardDesc) + '</div>' : '') +
      '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>' +
      '<td style="font-size:11px;color:' + pal.textMuted + ';">' + (cardFooter ? escapeEmailHtml_(cardFooter) : '') + '</td>' +
      (cardCta ? '<td align="right"><a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:6px 12px;border-radius:' + (lp.cornerStyle === 'sharp' ? 4 : 999) + 'px;background:' + ctaBg + ';color:' + ctaTextCol + ';font-size:11px;font-weight:700;text-decoration:none;">' + escapeEmailHtml_(cardCta) + ' &rarr;</a></td>' : '') +
      '</tr></table></td></tr></table>'
    );
  }

  var maxCardWidth = lp.frameSize === 'square' ? '380px' : '100%';
  var imgBlock = showImg
    ? '<tr><td style="padding:0;background:' + pal.bgStart + ';">' +
      '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:block;text-decoration:none;">' +
      '<img src="' + escapeEmailAttr_(lp.imageUrl) + '" alt="' + escapeEmailAttr_(cardTitle) + '" style="display:block;width:100%;height:auto;border:0;max-height:' + (lp.frameSize === 'square' ? '380px' : '300px') + ';object-fit:cover;" />' +
      '</a></td></tr>'
    : '<tr><td style="padding:14px 18px 0;background:' + pal.bgStart + ';background-image:linear-gradient(135deg,' + pal.bgStart + ',' + pal.bgEnd + ');">' +
      '<div style="height:4px;width:54px;background:' + pal.accent + ';border-radius:4px;"></div></td></tr>';

  return (
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%" style="max-width:' + maxCardWidth + ';margin:16px 0;border-collapse:separate;border-spacing:0;border:1px solid ' + pal.borderColor + ';border-radius:' + radiusPx + 'px;overflow:hidden;background:' + pal.cardBg + ';background-image:linear-gradient(155deg,' + pal.bgStart + ',' + pal.bgEnd + ');">' +
    imgBlock +
    '<tr><td style="padding:16px 18px;font-family:Montserrat,Arial,sans-serif;">' +
    (cardBadge ? '<div style="font-size:10px;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:' + pal.accent + ';margin-bottom:5px;">' + escapeEmailHtml_(cardBadge) + '</div>' : '') +
    '<a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:block;font-size:15.5px;font-weight:800;line-height:1.35;color:' + pal.textPrimary + ';text-decoration:none;margin-bottom:5px;">' + escapeEmailHtml_(cardTitle) + '</a>' +
    (lp.showSubtitle && cardSub ? '<div style="font-size:12px;font-weight:700;color:' + pal.accent + ';margin-bottom:6px;">' + escapeEmailHtml_(cardSub) + '</div>' : '') +
    (lp.showDescription && cardDesc ? '<div style="font-size:12.5px;line-height:1.55;color:' + pal.textSecondary + ';margin-bottom:12px;">' + escapeEmailHtml_(cardDesc) + '</div>' : '') +
    '<table role="presentation" cellpadding="0" cellspacing="0" border="0" width="100%"><tr>' +
    '<td valign="middle" style="font-size:11px;font-weight:600;color:' + pal.textMuted + ';">' + (cardFooter ? escapeEmailHtml_(cardFooter) : '') + '</td>' +
    (cardCta ? '<td align="right" valign="middle"><a href="' + safeUrl + '" target="_blank" rel="noopener noreferrer" style="display:inline-block;padding:8px 16px;border-radius:' + (lp.cornerStyle === 'sharp' ? 6 : 999) + 'px;background:' + ctaBg + ';color:' + ctaTextCol + ';font-size:12px;font-weight:700;text-decoration:none;">' + escapeEmailHtml_(cardCta) + ' &rarr;</a></td>' : '') +
    '</tr></table></td></tr></table>'
  );
}

function buildEmailLinkPreviewCardsHtml_(sourceText, lpOverride) {
  var lp = getEffectiveLinkPreviewConfig_(lpOverride);
  if (!lp.enabled || !lp.enableEmail) return '';
  var urls = extractUrlsFromText_(sourceText);
  if (urls.length === 0) return '';
  var cards = urls.slice(0, 3).map(function(u) {
    return buildSingleEmailLinkPreviewCardHtml_(u, lp);
  }).join('');
  return '<!-- SAPADAI_LINK_PREVIEW_CARD -->' + cards;
}

function sendSapadaiEmail_(toEmail, subject, plainText, htmlBody, aliasOverride, senderNameOverride, linkPreviewOverride) {
  if (!toEmail || String(toEmail).indexOf('@') === -1) {
    return { ok: false, error: 'Alamat email penerima tidak valid.' };
  }
  var alias = String(aliasOverride || getProp_('EMAIL_SENDER_ALIAS', 'lajnahdai.dpp@gmail.com') || 'lajnahdai.dpp@gmail.com').trim();
  var senderName = String(senderNameOverride || getProp_('EMAIL_SENDER_NAME', 'SAPADAI — Sistem Administrasi Dai Utusan')).trim();
  var html = htmlBody || (
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:600px;padding:24px;border:1px solid #d5e2df;border-radius:16px;background:#ffffff;color:#334155;font-size:13.5px;line-height:1.65;">' +
    linkifyEmailHtmlUrls_(escapeEmailHtml_(plainText || '').replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>').replace(/\n/g, '<br>')) +
    '</div>'
  );
  // Pastikan setiap email yang mengandung link menampilkan kartu preview link keren sesuai pengaturan Superadmin
  if (String(html).indexOf('<!-- SAPADAI_LINK_PREVIEW_CARD -->') === -1) {
    var autoCards = buildEmailLinkPreviewCardsHtml_(String(plainText || '') + '\n' + String(html || ''), linkPreviewOverride);
    if (autoCards) {
      if (/<\/div>\s*$/i.test(html)) {
        html = html.replace(/<\/div>\s*$/i, autoCards + '</div>');
      } else {
        html = html + autoCards;
      }
    }
  }

  var options = {
    name: senderName,
    replyTo: alias,
    htmlBody: html
  };

  var effectiveEmail = '';
  try {
    effectiveEmail = String(Session.getEffectiveUser().getEmail() || Session.getActiveUser().getEmail() || '').trim();
  } catch (eEff) {}

  var aliasVerified = false;
  try {
    var aliasLower = alias.toLowerCase();
    if (effectiveEmail && effectiveEmail.toLowerCase() === aliasLower) {
      aliasVerified = true;
    } else {
      var aliases = GmailApp.getAliases() || [];
      for (var ai = 0; ai < aliases.length; ai++) {
        if (String(aliases[ai] || '').trim().toLowerCase() === aliasLower) {
          options.from = String(aliases[ai]).trim();
          aliasVerified = true;
          break;
        }
      }
    }
    GmailApp.sendEmail(toEmail, subject, plainText, options);
    return {
      ok: true,
      aliasVerified: aliasVerified,
      effectiveEmail: effectiveEmail,
      usedAlias: options.from || (aliasVerified ? alias : ((effectiveEmail || 'Akun GAS') + ' (Reply-To: ' + alias + ')'))
    };
  } catch (err) {
    try {
      MailApp.sendEmail({
        to: toEmail,
        subject: subject,
        body: plainText,
        htmlBody: html,
        name: senderName,
        replyTo: alias
      });
      return {
        ok: true,
        aliasVerified: aliasVerified,
        effectiveEmail: effectiveEmail,
        usedAlias: alias + ' (via MailApp Reply-To)',
        fallbackMailApp: true
      };
    } catch (err2) {
      return {
        ok: false,
        aliasVerified: false,
        effectiveEmail: effectiveEmail,
        error: 'Gagal mengirim email (' + String(err2) + '). Jalankan setupSheets() di editor Apps Script untuk otorisasi Gmail.'
      };
    }
  }
}

function requestPasswordToken_(payload) {
  var userId = String(payload.userId || '').trim();
  var wa = normalizeWhatsApp_(payload.whatsapp || '');
  var email = String(payload.email || '').trim();
  var nama = String(payload.namaLengkap || 'Dai Utusan');
  var ttlMinutes = Math.max(1, Math.min(30, Number(payload.ttlMinutes || 5)));
  var ttlSeconds = ttlMinutes * 60;
  if (!userId) return { ok: false, error: 'userId wajib diisi' };

  var rl = checkOtpRateLimit_('pwd_tok', userId + '_' + (wa || email));
  if (!rl.allowed) {
    return {
      ok: false,
      rateLimited: true,
      retryAfterSec: rl.retryAfterSec,
      cooldownSec: rl.cooldownSec,
      attemptsUsed: rl.attemptsUsed,
      maxAttempts: rl.maxAttempts,
      error: rl.error
    };
  }

  var code = String(Math.floor(100000 + Math.random() * 900000));
  var expiresAtMs = Date.now() + ttlSeconds * 1000;
  var cache = CacheService.getScriptCache();
  cache.put('OTP_' + userId, JSON.stringify({
    code: code,
    expiresAtMs: expiresAtMs,
    ttlMinutes: ttlMinutes,
    wa: wa,
    email: email
  }), ttlSeconds);

  var namaSapaan = formatNotifNameWithUstaz_(nama, payload.gender || '');
  var waMsg =
    '*[SAPADAI — KODE KEAMANAN]*\n' +
    'Yth. ' + namaSapaan + ',\n\n' +
    'Kode Token Ganti/Reset Kata Sandi Anda:\n' +
    '*' + code + '*\n\n' +
    'Berlaku selama *' + ttlMinutes + ' menit* saja (sekali pakai).\n' +
    'Jangan berikan kode ini kepada siapa pun.';

  var subject = '[SAPADAI] Kode Token Keamanan Kata Sandi (Berlaku ' + ttlMinutes + ' Menit)';
  var htmlBody =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:520px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;">SAPADAI — Verifikasi Kata Sandi</h2>' +
    '<p style="color:#334155;font-size:14px;">Yth. <strong>' + namaSapaan + '</strong>,</p>' +
    '<p style="color:#334155;font-size:14px;">Gunakan kode token berikut untuk menyelesaikan pergantian kata sandi akun Anda:</p>' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#016a5c;background:#f0f7f6;padding:14px;text-align:center;border-radius:10px;margin:16px 0;">' + code + '</div>' +
    '<p style="color:#64748b;font-size:12px;">Token ini <strong>hanya berlaku selama ' + ttlMinutes + ' menit</strong> dan otomatis hangus setelah digunakan.</p>' +
    '</div>';

  var waRes = wa ? sendWapisenderMessage_(wa, waMsg, {}) : { ok: false, error: 'Nomor WA kosong' };
  var emailRes = email ? sendSapadaiEmail_(email, subject, waMsg, htmlBody, payload.emailAlias, payload.senderName) : { ok: false, error: 'Alamat email kosong' };

  return {
    ok: waRes.ok || emailRes.ok,
    ttlSeconds: ttlSeconds,
    expiresAtMs: expiresAtMs,
    resendCooldownSec: rl.cooldownSec,
    attemptsUsed: rl.attemptsUsed,
    maxAttempts: rl.maxAttempts,
    waSent: waRes.ok,
    waError: waRes.error || '',
    emailSent: emailRes.ok,
    emailError: emailRes.error || '',
    usedAlias: emailRes.usedAlias || ''
  };
}

function verifyPasswordToken_(payload) {
  var userId = String(payload.userId || '').trim();
  var token = String(payload.token || '').trim();
  if (!userId || !token) return { ok: false, error: 'userId dan token wajib diisi' };

  var cache = CacheService.getScriptCache();
  var raw = cache.get('OTP_' + userId);
  if (!raw) {
    return { ok: false, expired: true, error: 'Token tidak ditemukan atau sudah kedaluwarsa (batas 5 menit).' };
  }
  var parsed = JSON.parse(raw);
  if (Date.now() > Number(parsed.expiresAtMs || 0)) {
    cache.remove('OTP_' + userId);
    return { ok: false, expired: true, error: 'Token sudah kedaluwarsa setelah 5 menit.' };
  }
  if (String(parsed.code) !== token) {
    return { ok: false, error: 'Kode token tidak cocok.' };
  }
  cache.remove('OTP_' + userId);
  return { ok: true, verifiedAt: nowWita_() };
}

function sendDualNotification_(payload) {
  var channelMode = String(payload.channelMode || 'both');
  var wa = channelMode === 'email' ? '' : normalizeWhatsApp_(payload.recipientWa || '');
  var email = channelMode === 'wa' ? '' : String(payload.recipientEmail || '').trim();
  var subject = String(payload.subject || '[SAPADAI] Notifikasi Resmi');
  var bodyText = String(payload.bodyText || '');

  var htmlBody =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:560px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;font-size:18px;">' + subject + '</h2>' +
    '<div style="color:#334155;font-size:14px;line-height:1.6;">' + bodyText.replace(/\n/g, '<br>') + '</div>' +
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0 10px;" />' +
    '<p style="color:#64748b;font-size:11px;margin:0;">Dikirim otomatis oleh SAPADAI — Lajnah Dai DPP Wahdah Islamiyah</p>' +
    '</div>';

  var waRes = channelMode === 'email'
    ? { ok: false, error: '' }
    : (wa ? sendWapisenderMessage_(wa, '*' + subject + '*\n\n' + bodyText, {}) : { ok: false, error: 'Nomor WA tujuan belum diisi.' });

  var emailRes = channelMode === 'wa'
    ? { ok: false, error: '' }
    : (email ? sendSapadaiEmail_(email, subject, bodyText, htmlBody, payload.emailAlias, payload.senderName) : { ok: false, error: 'Alamat email tujuan belum diisi.' });

  return {
    ok: channelMode === 'wa' ? waRes.ok : (channelMode === 'email' ? emailRes.ok : (waRes.ok || emailRes.ok)),
    waSent: waRes.ok,
    waError: waRes.error || '',
    emailSent: emailRes.ok,
    emailError: emailRes.error || '',
    usedAlias: emailRes.usedAlias || '',
    aliasVerified: Boolean(emailRes.aliasVerified)
  };
}

/* ============================================================================
   AUDIT LOG TERPADU, SINKRONISASI AKUN, & MANAJEMEN AKUN MANDIRI (OTP 5 MENIT)
   ============================================================================ */

function logActivity_(entry) {
  try {
    var ss = getSpreadsheet_();
    var sh = ensureSheetWithHeaders_(ss, 'Aktivitas', SAPADAI_SHEETS.Aktivitas);
    var hm = getHeaderMap_(sh);
    var actor = entry.actor || {};
    writeRowByHeaderMap_(sh, hm, -1, {
      id: 'ACT-' + Date.now() + '-' + Math.floor(Math.random() * 1000),
      timestamp: nowWita_(),
      actorId: String(entry.actorId || actor.actorId || 'SYSTEM'),
      actorName: String(entry.actorName || actor.actorName || 'Sistem'),
      actorRole: String(entry.actorRole || actor.actorRole || 'system'),
      module: String(entry.module || 'Sistem'),
      action: String(entry.action || 'EDIT').toUpperCase(),
      targetId: String(entry.targetId || ''),
      summary: String(entry.summary || ''),
      beforeJson: String(entry.beforeJson || ''),
      afterJson: String(entry.afterJson || ''),
      status: String(entry.status || 'BERHASIL'),
      waInfo: entry.waInfo ? "'" + String(entry.waInfo) : '',
      emailInfo: String(entry.emailInfo || '')
    });
  } catch (e) {}
}

function isDaiActiveForAuth_(daiId, akunStatus, role, preloadedUser) {
  if (
    String(role || '').toLowerCase() === 'super_admin' ||
    String(daiId || '').trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID
  ) {
    return { active: true, status: 'Aktif' };
  }
  var resolvedStatus = '';
  if (preloadedUser && preloadedUser.statusKeaktifan) {
    resolvedStatus = String(preloadedUser.statusKeaktifan).trim();
  } else if (daiId) {
    var penRows = readSheetObjects_('Penempatan', false);
    var key = String(daiId).trim().toUpperCase();
    for (var i = 0; i < penRows.length; i++) {
      if (String(penRows[i].ID_Dai || '').trim().toUpperCase() === key) {
        resolvedStatus = String(penRows[i].Status || '').trim();
        break;
      }
    }
  }
  if (!resolvedStatus) {
    resolvedStatus = String(akunStatus || 'Aktif').trim() || 'Aktif';
  }
  return {
    active: resolvedStatus.toLowerCase() === 'aktif',
    status: resolvedStatus
  };
}

function syncAkunRow_(ss, daiId, patch) {
  var cleanId = String(daiId || '').trim().toUpperCase();
  var prevId = String((patch && patch.prevId) || cleanId).trim().toUpperCase();
  if (!cleanId) return;
  try {
    var sh = ensureSheetWithHeaders_(ss, 'Akun', SAPADAI_SHEETS.Akun);
    var hm = getHeaderMap_(sh);
    if (hm.map.ID === undefined) return;
    var foundRow = -1;
    var lastRow = sh.getLastRow();
    if (lastRow >= 2) {
      var ids = sh.getRange(2, hm.map.ID + 1, lastRow - 1, 1).getValues();
      for (var i = 0; i < ids.length; i++) {
        var cur = String(ids[i][0] || '').trim().toUpperCase();
        if (cur === prevId || cur === cleanId) {
          foundRow = i + 2;
          break;
        }
      }
    }
    if (foundRow === -1) return;
    var existingRow = sh.getRange(foundRow, 1, 1, hm.headers.length).getDisplayValues()[0];
    var readOldVal = function(colName) {
      return hm.map[colName] !== undefined ? cleanSheetText_(existingRow[hm.map[colName]]) : '';
    };
    var oldId = readOldVal('ID').toUpperCase();
    var oldNama = readOldVal('Nama');
    var oldWa = normalizeWhatsApp_(readOldVal('WA'));
    var oldEmail = readOldVal('Email');
    var oldGender = readOldVal('Jenis_Kelamin');
    var oldStatus = readOldVal('Status');
    var oldRole = readOldVal('Role');
    var histEntries = [];
    var targetNama = String(patch.nama || oldNama || cleanId).trim();

    if (prevId !== cleanId) {
      sh.getRange(foundRow, hm.map.ID + 1).setValue(cleanId);
      if (oldId && oldId !== cleanId) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Data',
          perubahan_data: 'ID Akun', data_awal: oldId, data_perubahan: cleanId
        });
      }
    }
    if (patch.nama && hm.map.Nama !== undefined) {
      var newNama = String(patch.nama).trim();
      sh.getRange(foundRow, hm.map.Nama + 1).setValue(newNama);
      if (oldNama !== newNama) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Data',
          perubahan_data: 'Nama', data_awal: oldNama || '-', data_perubahan: newNama
        });
      }
    }
    if (patch.wa && hm.map.WA !== undefined) {
      var newWa = normalizeWhatsApp_(patch.wa);
      // Cegah menimpa nomor WA jika sudah dipakai akun lain yang berbeda ID
      var dupWaOwner = null;
      if (newWa) {
        dupWaOwner = findAkunRowByMatch_(ss, function(obj) {
          var rid = cleanSheetText_(obj.ID).toUpperCase();
          return rid && rid !== cleanId && rid !== prevId && normalizeWhatsApp_(obj.WA || '') === newWa;
        });
      }
      if (!dupWaOwner && newWa) {
        sh.getRange(foundRow, hm.map.WA + 1).setNumberFormat('@').setValue(newWa);
        if (oldWa !== newWa) {
          histEntries.push({
            dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Data',
            perubahan_data: 'Nomor WA', data_awal: oldWa || '-', data_perubahan: newWa
          });
        }
      }
    }
    if (patch.email !== undefined && patch.email !== '' && hm.map.Email !== undefined) {
      var newEmail = String(patch.email).trim();
      sh.getRange(foundRow, hm.map.Email + 1).setValue(newEmail);
      if (oldEmail !== newEmail) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Profil / SDM',
          perubahan_data: 'Email', data_awal: oldEmail || '-', data_perubahan: newEmail
        });
      }
    }
    if (patch.gender && hm.map.Jenis_Kelamin !== undefined) {
      var newGender = patch.gender === 'P' ? 'Perempuan' : 'Laki-laki';
      sh.getRange(foundRow, hm.map.Jenis_Kelamin + 1).setValue(newGender);
      if (oldGender !== newGender) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Data',
          perubahan_data: 'Jenis Kelamin', data_awal: oldGender || '-', data_perubahan: newGender
        });
      }
    }
    if (patch.status && hm.map.Status !== undefined) {
      var newStatus = String(patch.status).trim();
      sh.getRange(foundRow, hm.map.Status + 1).setValue(newStatus);
      if (oldStatus !== newStatus) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Penempatan',
          perubahan_data: 'Status Akun', data_awal: oldStatus || '-', data_perubahan: newStatus
        });
      }
    }
    if (patch.role && hm.map.Role !== undefined) {
      var newRole = String(patch.role).trim();
      sh.getRange(foundRow, hm.map.Role + 1).setValue(newRole);
      if (oldRole !== newRole) {
        histEntries.push({
          dai_id: cleanId, nama_dai: targetNama, sumber: 'Sinkronisasi Data',
          perubahan_data: 'Peran / Role', data_awal: oldRole || '-', data_perubahan: newRole
        });
      }
    }
    if (hm.map.Last_Update !== undefined) {
      sh.getRange(foundRow, hm.map.Last_Update + 1).setValue(nowWita_());
    }
    if (histEntries.length > 0) {
      logAccountEditHistory_(ss, histEntries, patch.actor || null);
    }
  } catch (e) {}
}

function ensureAkunHistoryTextColumns_(sheet, hm) {
  if (!sheet || !hm || !hm.map) return;
  var maxRows = Math.max(2, sheet.getMaxRows());
  ['dai_id', 'actor_id', 'data_awal', 'data_perubahan'].forEach(function(colKey) {
    if (hm.map[colKey] !== undefined) {
      sheet.getRange(2, hm.map[colKey] + 1, maxRows - 1, 1).setNumberFormat('@');
    }
  });
}

function logAccountEditHistory_(ss, entries, actorObj) {
  try {
    if (!entries || !entries.length) return;
    var sp = ss || getSpreadsheet_();
    var sh = ensureSheetWithHeaders_(sp, 'Riwayat_Akun', SAPADAI_SHEETS.Riwayat_Akun);
    var hm = getHeaderMap_(sh);
    ensureAkunHistoryTextColumns_(sh, hm);
    var ts = nowWita_();
    var actor = actorObj || {};
    var rowsToWrite = [];
    for (var i = 0; i < entries.length; i++) {
      var item = entries[i] || {};
      var fieldLabel = String(item.perubahan_data || 'Perubahan Akun').trim();
      var rawBefore = String(item.data_awal !== undefined && item.data_awal !== null && item.data_awal !== '' ? item.data_awal : '-');
      var rawAfter = String(item.data_perubahan !== undefined && item.data_perubahan !== null && item.data_perubahan !== '' ? item.data_perubahan : '-');
      var rowObj = {
        timestamp: item.timestamp || ts,
        dai_id: cleanSheetText_(item.dai_id || '').toUpperCase(),
        nama_dai: String(item.nama_dai || '').trim(),
        actor_id: cleanSheetText_(item.actor_id || actor.id || actor.actorId || 'SISTEM').toUpperCase(),
        actor_name: String(item.actor_name || actor.nama || actor.name || actor.actorName || 'Sistem').trim(),
        actor_role: String(item.actor_role || actor.role || actor.actorRole || 'sistem').trim(),
        sumber: String(item.sumber || 'Kelola Akun').trim(),
        perubahan_data: fieldLabel,
        data_awal: rawBefore,
        data_perubahan: rawAfter
      };
      rowsToWrite.push(hm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = rowObj[k];
        return v === undefined || v === null ? '' : String(v);
      }));
    }
    if (rowsToWrite.length > 0) {
      var startRow = sh.getLastRow() + 1;
      sh.getRange(startRow, 1, rowsToWrite.length, hm.headers.length).setValues(rowsToWrite);
      ensureAkunHistoryTextColumns_(sh, hm);
    }
  } catch (eHist) {}
}

function listAccountEditHistory_(payload) {
  var p = payload || {};
  var actor = p.actor || {};
  var actorRole = String(p.actorRole || actor.role || '').trim().toLowerCase();
  var actorId = cleanSheetText_(p.actorId || actor.id || '').toUpperCase();
  var filterDaiId = cleanSheetText_(p.daiId || p.dai_id || '').toUpperCase();
  var limit = Math.min(2000, Math.max(50, Number(p.limit || 600) || 600));

  var allowedRoles = ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'];
  if (!actorRole || allowedRoles.indexOf(actorRole) === -1) {
    return { ok: false, error: 'Akses ditolak: peran pengguna tidak valid.', items: [] };
  }
  if ((actorRole === 'dai' || actorRole === 'daiyah') && !actorId) {
    return { ok: false, error: 'Akses ditolak: identitas akun Dai/Daiyah tidak ditemukan.', items: [] };
  }

  var ss = getSpreadsheet_();
  var sh = ensureSheetWithHeaders_(ss, 'Riwayat_Akun', SAPADAI_SHEETS.Riwayat_Akun);
  var rawRows = readSheetObjects_('Riwayat_Akun', false);

  // Petakan gender per ID dari Sheet Akun & SDM untuk penegakan RBAC Admin (L) / Admin Muslimah (P)
  var genderById = {};
  if (actorRole === 'admin' || actorRole === 'admin_muslimah') {
    readSheetObjects_('Akun', false).forEach(function(a) {
      var k = cleanSheetText_(a.ID || a.id).toUpperCase();
      if (k) genderById[k] = inferGenderFromId_(k, a.Jenis_Kelamin || '');
    });
    readSheetObjects_('SDM', false).forEach(function(s) {
      var k = cleanSheetText_(s.id || s.ID).toUpperCase();
      if (k && !genderById[k]) genderById[k] = inferGenderFromId_(k, s.gender || '');
    });
  }

  var items = [];
  for (var i = rawRows.length - 1; i >= 0; i--) {
    var r = rawRows[i];
    var dId = cleanSheetText_(r.dai_id || r.ID).toUpperCase();
    if (!dId) continue;

    if (actorRole === 'dai' || actorRole === 'daiyah') {
      if (dId !== actorId) continue;
    } else if (actorRole === 'admin') {
      var gAdmin = genderById[dId] || inferGenderFromId_(dId, '');
      if (gAdmin === 'P') continue;
    } else if (actorRole === 'admin_muslimah') {
      var gMus = genderById[dId] || inferGenderFromId_(dId, '');
      if (gMus !== 'P') continue;
    }

    if (filterDaiId && dId !== filterDaiId) continue;

    var fieldLbl = String(r.perubahan_data || '').trim();
    var isPassRow = /sandi|password/i.test(fieldLbl);
    var valBefore = cleanSheetText_(r.data_awal || '-');
    var valAfter = cleanSheetText_(r.data_perubahan || '-');
    if (isPassRow && actorRole !== 'super_admin') {
      valBefore = '••••••••';
      valAfter = 'Kata sandi diperbarui';
    }

    items.push({
      id: 'ACC-H-' + (i + 1),
      timestamp: String(r.timestamp || '').trim(),
      daiId: dId,
      namaDai: String(r.nama_dai || dId).trim(),
      actorId: cleanSheetText_(r.actor_id || '').toUpperCase(),
      actorName: String(r.actor_name || 'Sistem').trim(),
      actorRole: String(r.actor_role || 'sistem').trim(),
      sumber: String(r.sumber || 'Kelola Akun').trim(),
      perubahanData: fieldLbl,
      dataAwal: valBefore,
      dataPerubahan: valAfter
    });
    if (items.length >= limit) break;
  }

  return { ok: true, items: items, total: items.length, sheetName: sh.getName(), timestamp: nowWita_() };
}

function syncBatchPenempatanStatusToAkun_(ss, penRows) {
  try {
    var sh = resolveSheet_(ss, 'Akun');
    if (!sh || sh.getLastRow() < 2) return;
    var hm = getHeaderMap_(sh);
    if (hm.map.ID === undefined || hm.map.Status === undefined) return;
    var statusById = {};
    penRows.forEach(function(u) {
      var id = String(u.id || u.ID_Dai || '').trim().toUpperCase();
      if (id && u.statusKeaktifan) statusById[id] = String(u.statusKeaktifan).trim();
    });
    var numRows = sh.getLastRow() - 1;
    var idVals = sh.getRange(2, hm.map.ID + 1, numRows, 1).getValues();
    var stRange = sh.getRange(2, hm.map.Status + 1, numRows, 1);
    var stVals = stRange.getValues();
    var dirty = false;
    for (var i = 0; i < idVals.length; i++) {
      var key = String(idVals[i][0] || '').trim().toUpperCase();
      if (key && statusById[key] && String(stVals[i][0] || '').trim() !== statusById[key]) {
        stVals[i][0] = statusById[key];
        dirty = true;
      }
    }
    if (dirty) stRange.setValues(stVals);
  } catch (e) {}
}

function findAkunRowByMatch_(ss, predicateFn) {
  var sh = ensureSheetWithHeaders_(ss, 'Akun', SAPADAI_SHEETS.Akun);
  var hm = getHeaderMap_(sh);
  if (sh.getLastRow() < 2) return null;
  var vals = sh.getRange(2, 1, sh.getLastRow() - 1, hm.headers.length).getDisplayValues();
  for (var i = 0; i < vals.length; i++) {
    var obj = {};
    for (var c = 0; c < hm.headers.length; c++) {
      var key = String(hm.headers[c] || '').trim();
      var cellVal = vals[i][c];
      if (key === 'Password' || key === 'password' || key === 'ID' || key === 'id') {
        cellVal = cleanSheetText_(cellVal);
      } else if (key === 'WA' || key === 'wa') {
        cellVal = normalizeWhatsApp_(cellVal);
      }
      obj[key] = cellVal;
    }
    if (predicateFn(obj, i + 2)) {
      return { rowIdx: i + 2, obj: obj, sheet: sh, hm: hm };
    }
  }
  return null;
}

function accountRequestOtpWa_(payload) {
  var daiId = String(payload.daiId || '').trim().toUpperCase();
  var nama = String(payload.nama || '').trim();
  var waLama = normalizeWhatsApp_(payload.waLama || '');
  var waBaru = normalizeWhatsApp_(payload.waBaru || '');
  var ttlMinutes = Math.max(1, Number(payload.ttlMinutes || 5));

  if (!nama || !waLama || !waBaru) {
    return { ok: false, error: 'Nama, Nomor WA Lama, dan Nomor WA Baru wajib diisi.' };
  }
  if (waLama === waBaru) {
    return { ok: false, error: 'Nomor WA Baru tidak boleh sama dengan Nomor WA Lama.' };
  }

  var ss = getSpreadsheet_();
  var found = findAkunRowByMatch_(ss, function(obj) {
    var rid = String(obj.ID || '').trim().toUpperCase();
    var rnama = String(obj.Nama || '').trim().toLowerCase();
    return (daiId && rid === daiId) || (nama && rnama === nama.toLowerCase());
  });
  if (!found) {
    return { ok: false, error: 'Nama Dai/Daiyah tidak ditemukan di Sheet Akun.' };
  }

  var targetId = String(found.obj.ID || '').trim().toUpperCase();
  var targetNama = String(found.obj.Nama || nama).trim();
  var targetEmail = String(found.obj.Email || '').trim();
  var targetWa = normalizeWhatsApp_(found.obj.WA || '');

  if (targetWa !== waLama) {
    return { ok: false, error: 'Nomor WA Lama tidak cocok dengan data yang terdaftar.' };
  }

  // Pastikan WA Baru belum dipakai akun lain
  var dup = findAkunRowByMatch_(ss, function(obj) {
    var rid = String(obj.ID || '').trim().toUpperCase();
    return rid !== targetId && normalizeWhatsApp_(obj.WA || '') === waBaru;
  });
  if (dup) {
    return { ok: false, error: 'Nomor WA Baru (' + waBaru + ') sudah terdaftar pada akun lain.' };
  }

  var rlWa = checkOtpRateLimit_('otp_wa', targetId + '_' + waBaru);
  if (!rlWa.allowed) {
    return {
      ok: false,
      rateLimited: true,
      retryAfterSec: rlWa.retryAfterSec,
      cooldownSec: rlWa.cooldownSec,
      attemptsUsed: rlWa.attemptsUsed,
      maxAttempts: rlWa.maxAttempts,
      error: rlWa.error
    };
  }

  var otp = String(Math.floor(100000 + Math.random() * 900000));
  var ttlSec = Math.max(60, Math.min(1800, ttlMinutes * 60));
  var expiresAtMs = Date.now() + ttlSec * 1000;
  CacheService.getScriptCache().put('ACC_OTP_WA_' + waBaru, JSON.stringify({
    otp: otp,
    expiresAtMs: expiresAtMs,
    ttlMinutes: ttlMinutes,
    daiId: targetId,
    nama: targetNama,
    waLama: waLama,
    waBaru: waBaru,
    email: targetEmail
  }), ttlSec);

  var targetNamaSapaan = formatNotifNameWithUstaz_(targetNama, found && found.obj ? (found.obj.Gender || found.obj.gender || '') : '');
  var waMsg =
    '*[SAPADAI — KODE OTP GANTI WA]*\n\n' +
    'Yth. ' + targetNamaSapaan + ',\n' +
    'Kode OTP verifikasi penggantian Nomor WhatsApp Anda:\n\n' +
    '*' + otp + '*\n\n' +
    'Berlaku selama *' + ttlMinutes + ' menit* (sekali pakai). Jangan berikan kode ini kepada siapa pun.';

  var emailSubj = '[SAPADAI] Kode OTP Ganti Nomor WhatsApp (Berlaku ' + ttlMinutes + ' Menit)';
  var emailHtml =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:520px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;">SAPADAI — Verifikasi Ganti Nomor WA</h2>' +
    '<p style="color:#334155;font-size:14px;">Yth. <strong>' + targetNamaSapaan + '</strong>,</p>' +
    '<p style="color:#334155;font-size:14px;">Gunakan kode OTP berikut untuk memverifikasi pergantian Nomor WhatsApp Anda ke <strong>' + waBaru + '</strong>:</p>' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#016a5c;background:#f0f7f6;padding:14px;text-align:center;border-radius:10px;margin:16px 0;">' + otp + '</div>' +
    '<p style="color:#64748b;font-size:12px;">Kode ini <strong>hanya berlaku selama ' + ttlMinutes + ' menit</strong> dan otomatis hangus setelah digunakan.</p>' +
    '</div>';
  var waRes = sendWapisenderMessage_(waBaru, waMsg, {});
  var emailRes = targetEmail
    ? sendSapadaiEmail_(targetEmail, emailSubj, waMsg, emailHtml, payload.emailAlias, payload.senderName)
    : { ok: false, error: 'Email kosong' };

  logActivity_({
    actorId: targetId,
    actorName: targetNama,
    actorRole: String(found.obj.Role || 'dai'),
    module: 'Akun Dai',
    action: 'OTP',
    targetId: targetId,
    summary: 'Permintaan OTP Ganti WA (' + waLama + ' -> ' + waBaru + ')',
    status: (waRes.ok || emailRes.ok) ? 'BERHASIL' : 'GAGAL',
    waInfo: waBaru,
    emailInfo: targetEmail
  });

  if (!waRes.ok && !emailRes.ok) {
    return {
      ok: false,
      error: 'Gagal mengirim OTP (WA: ' + (waRes.error || '-') + ' | Email: ' + (emailRes.error || '-') + ')'
    };
  }

  return {
    ok: true,
    email: targetEmail,
    waSent: waRes.ok,
    emailSent: emailRes.ok,
    ttlSeconds: ttlSec,
    expiresAtMs: expiresAtMs,
    resendCooldownSec: rlWa.cooldownSec,
    attemptsUsed: rlWa.attemptsUsed,
    maxAttempts: rlWa.maxAttempts,
    message: 'Token OTP (berlaku ' + ttlMinutes + ' menit) telah dikirim ke WA Baru (' + waBaru + ')' + (emailRes.ok ? ' dan Email (' + targetEmail + ')' : '') + '.'
  };
}

function accountVerifyOtp_(payload) {
  var jenis = String(payload.jenis || 'sandi').toLowerCase();
  var key = normalizeWhatsApp_(payload.key || '');
  var token = String(payload.token || '').trim();
  if (!key || token.length !== 6) {
    return { ok: false, error: 'Masukkan 6 digit kode token OTP.' };
  }
  var prefix = jenis === 'wa' ? 'ACC_OTP_WA_' : 'ACC_OTP_PASS_';
  var cache = CacheService.getScriptCache();
  var raw = cache.get(prefix + key);
  if (!raw) {
    return { ok: false, expired: true, error: 'Token OTP tidak ditemukan atau sudah kedaluwarsa (batas 5 menit).' };
  }
  var parsed = JSON.parse(raw);
  if (parsed.expiresAtMs && Date.now() > Number(parsed.expiresAtMs)) {
    cache.remove(prefix + key);
    return { ok: false, expired: true, error: 'Token OTP sudah melewati masa berlaku. Silakan minta kode baru.' };
  }
  if (String(parsed.otp) !== token) {
    return { ok: false, error: 'Kode token OTP tidak cocok.' };
  }
  return { ok: true, expiresAtMs: Number(parsed.expiresAtMs || 0), message: 'Token OTP valid. Silakan buat kata sandi baru.' };
}

function accountExecuteChangeWa_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var waBaru = normalizeWhatsApp_(payload.waBaru || '');
    var token = String(payload.token || '').trim();
    var sandiBaru = String(payload.sandiBaru || '').trim();
    if (!waBaru || !token || sandiBaru.length < 6) {
      return { ok: false, error: 'Data tidak lengkap atau kata sandi baru kurang dari 6 karakter.' };
    }

    var cache = CacheService.getScriptCache();
    var cacheKey = 'ACC_OTP_WA_' + waBaru;
    var raw = cache.get(cacheKey);
    if (!raw) return { ok: false, expired: true, error: 'Sesi OTP kedaluwarsa. Ulangi permintaan OTP.' };
    var cached = JSON.parse(raw);
    if (cached.expiresAtMs && Date.now() > Number(cached.expiresAtMs)) {
      cache.remove(cacheKey);
      return { ok: false, expired: true, error: 'Sesi OTP sudah melewati masa berlaku. Silakan minta OTP baru.' };
    }
    if (String(cached.otp) !== token) return { ok: false, error: 'Kode token OTP tidak valid.' };

    var ss = getSpreadsheet_();
    var targetIdStrict = String(cached.daiId || '').trim().toUpperCase();
    var found = findAkunRowByMatch_(ss, function(obj) {
      return cleanSheetText_(obj.ID).toUpperCase() === targetIdStrict;
    });
    if (!found) return { ok: false, error: 'Akun tidak ditemukan di Sheet Akun.' };

    // Validasi ulang keunikan nomor WA di dalam lock agar tidak pernah terjadi nomor ganda
    var dupInLock = findAkunRowByMatch_(ss, function(obj) {
      var rid = cleanSheetText_(obj.ID).toUpperCase();
      return rid && rid !== targetIdStrict && normalizeWhatsApp_(obj.WA || '') === waBaru;
    });
    if (dupInLock) {
      return {
        ok: false,
        error: 'Nomor WA baru (' + waBaru + ') sudah digunakan oleh akun ' + String(dupInLock.obj.Nama || dupInLock.obj.ID) + ' (' + dupInLock.obj.ID + ').'
      };
    }

    var sh = found.sheet;
    var hm = found.hm;
    var prevPassVal = cleanSheetText_(found.obj.Password);
    // Verifikasi ulang baris ID sebelum menulis
    if (hm.map.ID !== undefined) {
      var verifyIdCell = cleanSheetText_(sh.getRange(found.rowIdx, hm.map.ID + 1).getDisplayValue()).toUpperCase();
      if (verifyIdCell !== targetIdStrict) {
        return { ok: false, error: 'Validasi baris akun tidak cocok. Silakan coba ulang.' };
      }
    }
    ensureAkunTextColumns_(sh, hm);
    if (hm.map.WA !== undefined) sh.getRange(found.rowIdx, hm.map.WA + 1).setNumberFormat('@').setValue(normalizeWhatsApp_(waBaru));
    if (hm.map.Password !== undefined) sh.getRange(found.rowIdx, hm.map.Password + 1).setNumberFormat('@').setValue(cleanSheetText_(sandiBaru));
    if (hm.map.Last_Update !== undefined) sh.getRange(found.rowIdx, hm.map.Last_Update + 1).setValue(nowWita_());

    // Sinkronkan WA & passwordUpdatedAt ke Sheet SDM
    var sdmSheet = resolveSheet_(ss, 'SDM');
    if (sdmSheet && sdmSheet.getLastRow() >= 2) {
      var sdmHm = getHeaderMap_(sdmSheet);
      if (sdmHm.map.id !== undefined) {
        var sIds = sdmSheet.getRange(2, sdmHm.map.id + 1, sdmSheet.getLastRow() - 1, 1).getValues();
        for (var i = 0; i < sIds.length; i++) {
          if (String(sIds[i][0] || '').trim().toUpperCase() === targetIdStrict) {
            if (sdmHm.map.whatsapp !== undefined) sdmSheet.getRange(i + 2, sdmHm.map.whatsapp + 1).setValue(asSheetTextPhone_(waBaru));
            if (sdmHm.map.passwordUpdatedAt !== undefined) sdmSheet.getRange(i + 2, sdmHm.map.passwordUpdatedAt + 1).setValue(todayWita_());
            break;
          }
        }
      }
    }

    cache.remove(cacheKey);

    // Kirim peringatan keamanan ke WA Lama & Email terdaftar
    var cachedNamaSapaan = formatNotifNameWithUstaz_(cached.nama, found && found.obj ? (found.obj.Gender || found.obj.gender || '') : '');
    var alertMsg =
      '*[SAPADAI — PERINGATAN KEAMANAN]*\n\n' +
      'Yth. ' + cachedNamaSapaan + ',\n' +
      'Nomor WhatsApp akun SAPADAI Anda telah diubah:\n' +
      '- WA Lama: ' + cached.waLama + '\n' +
      '- WA Baru: ' + waBaru + '\n' +
      '- Kata Sandi: Telah diperbarui\n\n' +
      'Jika Anda tidak melakukan perubahan ini, segera hubungi Admin Lajnah Dai DPP WI.';
    if (cached.waLama) sendWapisenderMessage_(cached.waLama, alertMsg, {});
    if (cached.email) {
      sendSapadaiEmail_(cached.email, '[SAPADAI] Peringatan Keamanan: Perubahan Nomor WA & Sandi', alertMsg, '', payload.emailAlias, payload.senderName);
    }

    logAccountEditHistory_(ss, [
      {
        dai_id: targetIdStrict,
        nama_dai: cached.nama,
        actor_id: targetIdStrict,
        actor_name: cached.nama,
        actor_role: String(found.obj.Role || 'dai'),
        sumber: 'Layanan Mandiri (Ganti WA & Sandi OTP)',
        perubahan_data: 'Nomor WA',
        data_awal: cached.waLama || '-',
        data_perubahan: waBaru
      },
      {
        dai_id: targetIdStrict,
        nama_dai: cached.nama,
        actor_id: targetIdStrict,
        actor_name: cached.nama,
        actor_role: String(found.obj.Role || 'dai'),
        sumber: 'Layanan Mandiri (Ganti WA & Sandi OTP)',
        perubahan_data: 'Kata Sandi',
        data_awal: prevPassVal || '(Kosong)',
        data_perubahan: cleanSheetText_(sandiBaru)
      }
    ]);

    logActivity_({
      actorId: targetIdStrict,
      actorName: cached.nama,
      actorRole: String(found.obj.Role || 'dai'),
      module: 'Akun Dai',
      action: 'EDIT',
      targetId: targetIdStrict,
      summary: 'Mengganti Nomor WA (' + (cached.waLama || '-') + ' -> ' + waBaru + ') & Kata Sandi (' + (prevPassVal || '-') + ' -> ' + cleanSheetText_(sandiBaru) + ')',
      beforeJson: JSON.stringify({ wa: cached.waLama || '-', kata_sandi: prevPassVal || '(Kosong)', email: cached.email || '-' }),
      afterJson: JSON.stringify({ wa: waBaru, kata_sandi: cleanSheetText_(sandiBaru), email: cached.email || '-' }),
      status: 'BERHASIL',
      waInfo: (cached.waLama || '-') + ' -> ' + waBaru,
      emailInfo: cached.email || ''
    });

    return {
      ok: true,
      message: 'Nomor WA dan Kata Sandi berhasil diperbarui! Pemberitahuan keamanan telah dikirim ke WA Lama & Email.'
    };
  } finally {
    lock.releaseLock();
  }
}

function accountCheckWaForPassword_(payload) {
  var wa = normalizeWhatsApp_(payload.wa || '');
  if (!wa) return { ok: false, error: 'Nomor WhatsApp wajib diisi.' };

  var ss = getSpreadsheet_();
  var found = findAkunRowByMatch_(ss, function(obj) {
    return normalizeWhatsApp_(obj.WA || '') === wa;
  });
  if (!found) {
    return { ok: false, error: 'Nomor WhatsApp (' + wa + ') tidak ditemukan di Sheet Akun.' };
  }

  var id = String(found.obj.ID || '').trim().toUpperCase();

  return {
    ok: true,
    id: id,
    nama: String(found.obj.Nama || id).trim(),
    wa: normalizeWhatsApp_(found.obj.WA || ''),
    email: String(found.obj.Email || '').trim()
  };
}

function accountRequestOtpPassword_(payload) {
  var wa = normalizeWhatsApp_(payload.wa || '');
  var ttlMinutes = Math.max(1, Number(payload.ttlMinutes || 5));
  if (!wa) return { ok: false, error: 'Nomor WhatsApp wajib diisi.' };

  var ss = getSpreadsheet_();
  var found = findAkunRowByMatch_(ss, function(obj) {
    return normalizeWhatsApp_(obj.WA || '') === wa;
  });
  if (!found) return { ok: false, error: 'Nomor WhatsApp tidak terdaftar di Sheet Akun.' };

  var targetId = String(found.obj.ID || '').trim().toUpperCase();
  var targetNama = String(found.obj.Nama || targetId).trim();
  var targetEmail = String(found.obj.Email || '').trim();

  var rlPass = checkOtpRateLimit_('otp_pass', targetId + '_' + wa);
  if (!rlPass.allowed) {
    return {
      ok: false,
      rateLimited: true,
      retryAfterSec: rlPass.retryAfterSec,
      cooldownSec: rlPass.cooldownSec,
      attemptsUsed: rlPass.attemptsUsed,
      maxAttempts: rlPass.maxAttempts,
      error: rlPass.error
    };
  }

  var otp = String(Math.floor(100000 + Math.random() * 900000));
  var ttlSecPass = Math.max(60, Math.min(1800, ttlMinutes * 60));
  var expiresAtMsPass = Date.now() + ttlSecPass * 1000;
  CacheService.getScriptCache().put('ACC_OTP_PASS_' + wa, JSON.stringify({
    otp: otp,
    expiresAtMs: expiresAtMsPass,
    ttlMinutes: ttlMinutes,
    daiId: targetId,
    nama: targetNama,
    wa: wa,
    email: targetEmail
  }), ttlSecPass);

  var targetNamaPassSapaan = formatNotifNameWithUstaz_(targetNama, found && found.obj ? (found.obj.Gender || found.obj.gender || '') : '');
  var waMsg =
    '*[SAPADAI — KODE OTP GANTI SANDI]*\n\n' +
    'Yth. ' + targetNamaPassSapaan + ',\n' +
    'Kode OTP verifikasi ganti/reset kata sandi Anda:\n\n' +
    '*' + otp + '*\n\n' +
    'Berlaku selama *' + ttlMinutes + ' menit* (sekali pakai). Jangan berikan kode ini kepada siapa pun.';

  var emailSubj = '[SAPADAI] Kode OTP Ganti / Reset Kata Sandi (Berlaku ' + ttlMinutes + ' Menit)';
  var emailHtmlPass =
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:520px;padding:24px;border:1px solid #d5e2df;border-radius:14px;">' +
    '<h2 style="color:#016a5c;margin:0 0 12px;">SAPADAI — Verifikasi Kata Sandi</h2>' +
    '<p style="color:#334155;font-size:14px;">Yth. <strong>' + targetNamaPassSapaan + '</strong>,</p>' +
    '<p style="color:#334155;font-size:14px;">Gunakan kode OTP berikut untuk mengganti atau mereset kata sandi akun SAPADAI Anda:</p>' +
    '<div style="font-size:28px;font-weight:800;letter-spacing:6px;color:#016a5c;background:#f0f7f6;padding:14px;text-align:center;border-radius:10px;margin:16px 0;">' + otp + '</div>' +
    '<p style="color:#64748b;font-size:12px;">Kode ini <strong>hanya berlaku selama ' + ttlMinutes + ' menit</strong> dan otomatis hangus setelah digunakan.</p>' +
    '</div>';
  var waRes = sendWapisenderMessage_(wa, waMsg, {});
  var emailRes = targetEmail
    ? sendSapadaiEmail_(targetEmail, emailSubj, waMsg, emailHtmlPass, payload.emailAlias, payload.senderName)
    : { ok: false, error: 'Email kosong' };

  logActivity_({
    actorId: targetId,
    actorName: targetNama,
    actorRole: String(found.obj.Role || 'dai'),
    module: 'Akun Dai',
    action: 'OTP',
    targetId: targetId,
    summary: 'Permintaan OTP Ganti / Lupa Kata Sandi',
    status: (waRes.ok || emailRes.ok) ? 'BERHASIL' : 'GAGAL',
    waInfo: wa,
    emailInfo: targetEmail
  });

  if (!waRes.ok && !emailRes.ok) {
    return {
      ok: false,
      error: 'Gagal mengirim OTP (WA: ' + (waRes.error || '-') + ' | Email: ' + (emailRes.error || '-') + ')'
    };
  }

  return {
    ok: true,
    waSent: waRes.ok,
    emailSent: emailRes.ok,
    ttlSeconds: ttlSecPass,
    expiresAtMs: expiresAtMsPass,
    resendCooldownSec: rlPass.cooldownSec,
    attemptsUsed: rlPass.attemptsUsed,
    maxAttempts: rlPass.maxAttempts,
    message: 'Token OTP (berlaku ' + ttlMinutes + ' menit) telah dikirim ke WhatsApp (' + wa + ')' + (emailRes.ok ? ' dan Email (' + targetEmail + ')' : '') + '.'
  };
}

function accountExecuteChangePassword_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var wa = normalizeWhatsApp_(payload.wa || '');
    var token = String(payload.token || '').trim();
    var sandiBaru = String(payload.sandiBaru || '').trim();
    if (!wa || !token || sandiBaru.length < 6) {
      return { ok: false, error: 'Data tidak lengkap atau kata sandi baru minimal 6 karakter.' };
    }

    var cache = CacheService.getScriptCache();
    var cacheKey = 'ACC_OTP_PASS_' + wa;
    var raw = cache.get(cacheKey);
    if (!raw) return { ok: false, expired: true, error: 'Sesi OTP sudah kedaluwarsa. Silakan minta token baru.' };
    var cached = JSON.parse(raw);
    if (cached.expiresAtMs && Date.now() > Number(cached.expiresAtMs)) {
      cache.remove(cacheKey);
      return { ok: false, expired: true, error: 'Sesi OTP sudah melewati masa berlaku. Silakan minta token baru.' };
    }
    if (String(cached.otp) !== token) return { ok: false, error: 'Kode token OTP tidak valid.' };

    var ss = getSpreadsheet_();
    var targetIdPass = String(cached.daiId || '').trim().toUpperCase();
    var found = findAkunRowByMatch_(ss, function(obj) {
      return cleanSheetText_(obj.ID).toUpperCase() === targetIdPass;
    });
    if (!found) return { ok: false, error: 'Akun tidak ditemukan di Sheet Akun.' };

    var prevPassVal2 = cleanSheetText_(found.obj.Password);
    var cleanNewPass2 = cleanSheetText_(sandiBaru);
    if (found.hm.map.Password !== undefined) {
      found.sheet.getRange(found.rowIdx, found.hm.map.Password + 1).setNumberFormat('@').setValue(cleanNewPass2);
    }
    if (found.hm.map.Last_Update !== undefined) {
      found.sheet.getRange(found.rowIdx, found.hm.map.Last_Update + 1).setValue(nowWita_());
    }

    var sdmSheet = resolveSheet_(ss, 'SDM');
    if (sdmSheet && sdmSheet.getLastRow() >= 2) {
      var sdmHm = getHeaderMap_(sdmSheet);
      if (sdmHm.map.id !== undefined && sdmHm.map.passwordUpdatedAt !== undefined) {
        var sIds = sdmSheet.getRange(2, sdmHm.map.id + 1, sdmSheet.getLastRow() - 1, 1).getValues();
        for (var i = 0; i < sIds.length; i++) {
          if (String(sIds[i][0] || '').trim().toUpperCase() === targetIdPass) {
            sdmSheet.getRange(i + 2, sdmHm.map.passwordUpdatedAt + 1).setValue(todayWita_());
            break;
          }
        }
      }
    }

    cache.remove(cacheKey);

    logAccountEditHistory_(ss, [
      {
        dai_id: targetIdPass,
        nama_dai: cached.nama,
        actor_id: targetIdPass,
        actor_name: cached.nama,
        actor_role: String(found.obj.Role || 'dai'),
        sumber: 'Layanan Mandiri (Ganti / Lupa Sandi OTP)',
        perubahan_data: 'Kata Sandi',
        data_awal: prevPassVal2 || '(Kosong)',
        data_perubahan: cleanNewPass2
      }
    ]);

    logActivity_({
      actorId: targetIdPass,
      actorName: cached.nama,
      actorRole: String(found.obj.Role || 'dai'),
      module: 'Akun Dai',
      action: 'EDIT',
      targetId: targetIdPass,
      summary: 'Memperbarui Kata Sandi via OTP (' + (prevPassVal2 || '-') + ' -> ' + cleanNewPass2 + ')',
      beforeJson: JSON.stringify({ kata_sandi: prevPassVal2 || '(Kosong)', wa: wa }),
      afterJson: JSON.stringify({ kata_sandi: cleanNewPass2, wa: wa }),
      status: 'BERHASIL',
      waInfo: wa,
      emailInfo: cached.email || ''
    });

    return { ok: true, message: 'Kata sandi Anda berhasil diperbarui! Silakan login dengan kata sandi baru.' };
  } finally {
    lock.releaseLock();
  }
}

function accountSendInfo_(payload) {
  var wa = normalizeWhatsApp_(payload.wa || '');
  if (!wa) return { ok: false, error: 'Nomor WhatsApp wajib diisi.' };

  var ss = getSpreadsheet_();
  var found = findAkunRowByMatch_(ss, function(obj) {
    return normalizeWhatsApp_(obj.WA || '') === wa;
  });
  if (!found) return { ok: false, error: 'Nomor WhatsApp tidak ditemukan di Sheet Akun.' };

  var id = cleanSheetText_(found.obj.ID !== undefined ? found.obj.ID : found.obj.id).toUpperCase();
  var nama = String(found.obj.Nama || id).trim();
  var email = String(found.obj.Email || '').trim();
  var pass = cleanSheetText_(found.obj.Password !== undefined ? found.obj.Password : found.obj.password);

  var namaInfoSapaan = formatNotifNameWithUstaz_(nama, found && found.obj ? (found.obj.Gender || found.obj.gender || '') : '');
  var msg =
    '*[SAPADAI — INFORMASI AKUN ANDA]*\n\n' +
    'Yth. ' + namaInfoSapaan + ',\n' +
    'Berikut rincian akun SAPADAI Anda:\n\n' +
    '- ID Dai: ' + id + '\n' +
    '- Nama: ' + namaInfoSapaan + '\n' +
    '- WhatsApp: ' + wa + '\n' +
    '- Email: ' + (email || '-') + '\n' +
    '- Kata Sandi: ' + (pass || '-') + '\n\n' +
    'Jaga kerahasiaan data login Anda. Perubahan email dilakukan melalui menu Profil Dai.';

  var waRes = sendWapisenderMessage_(wa, msg, {});
  var emailRes = email
    ? sendSapadaiEmail_(email, '[SAPADAI] Rincian Informasi Akun Anda', msg, '', payload.emailAlias, payload.senderName)
    : { ok: false, error: 'Email kosong' };

  logActivity_({
    actorId: id,
    actorName: nama,
    actorRole: String(found.obj.Role || 'dai'),
    module: 'Akun Dai',
    action: 'INFO_AKUN',
    targetId: id,
    summary: 'Mengirim rincian akun ke WA (' + wa + ')' + (email ? ' & Email' : ''),
    status: (waRes.ok || emailRes.ok) ? 'BERHASIL' : 'GAGAL',
    waInfo: wa,
    emailInfo: email
  });

  if (!waRes.ok && !emailRes.ok) {
    return { ok: false, error: 'Gagal mengirim rincian akun (WA: ' + (waRes.error || '-') + ' | Email: ' + (emailRes.error || '-') + ')' };
  }

  return {
    ok: true,
    waSent: waRes.ok,
    emailSent: emailRes.ok,
    message: 'Rincian informasi akun berhasil dikirim ke WhatsApp (' + wa + ')' + (emailRes.ok ? ' dan Email (' + email + ')' : '') + '.'
  };
}

/* ============================================================================
   SUPER ADMIN: KELOLA AKUN & RIWAYAT AKTIVITAS
   ============================================================================ */

function getAccountsList_(payload) {
  var opts = payload || {};
  var akunRows = readSheetObjects_('Akun');
  var penRows = readSheetObjects_('Penempatan', false);
  var sdmRows = readSheetObjects_('SDM', false);
  var penStatusMap = {};
  penRows.forEach(function(p) {
    var k = String(p.ID_Dai || '').trim().toUpperCase();
    if (k) penStatusMap[k] = String(p.Status || '').trim();
  });
  var sdmUpdatedMap = {};
  sdmRows.forEach(function(s) {
    var k = String(s.id || '').trim().toUpperCase();
    if (k && s.passwordUpdatedAt) sdmUpdatedMap[k] = formatDateIso_(s.passwordUpdatedAt);
  });

  var rows = akunRows.map(function(r) {
    var id = cleanSheetText_(r.ID !== undefined ? r.ID : r.id).toUpperCase();
    var pw = cleanSheetText_(r.Password !== undefined ? r.Password : r.password);
    var rawUpd = r.Last_Update !== undefined ? r.Last_Update : (r.last_update || r.UpdatedAt || r.Timestamp || '');
    var updatedAt = rawUpd !== '' && rawUpd !== undefined && rawUpd !== null
      ? (Object.prototype.toString.call(rawUpd) === '[object Date]' && !isNaN(rawUpd.getTime())
          ? Utilities.formatDate(rawUpd, 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss') + ' WITA'
          : String(rawUpd).trim())
      : (sdmUpdatedMap[id] || '');
    var resolvedRole = id === SUPER_ADMIN_PRIMARY_ID
      ? 'super_admin'
      : String(r.Role !== undefined ? r.Role : (r.role || '')).trim();
    return {
      id: id,
      nama: String(r.Nama || r.nama || id).trim(),
      wa: normalizeWhatsApp_(r.WA || r.wa || ''),
      email: String(r.Email || r.email || '').trim(),
      password: pw,
      jenisKelamin: String(r.Jenis_Kelamin || '').trim(),
      status: id === SUPER_ADMIN_PRIMARY_ID ? 'Aktif' : (penStatusMap[id] || String(r.Status || 'Aktif').trim() || 'Aktif'),
      role: resolvedRole,
      updatedAt: updatedAt,
      hasDefaultPassword: pw === '' || pw.toLowerCase().indexOf('silakan ganti kata sandi') !== -1
    };
  });

  var total = rows.length;
  var offset = Math.max(0, Number(opts.offset || 0) || 0);
  var limit = Number(opts.limit || 0) || 0;
  var sliced = limit > 0 ? rows.slice(offset, offset + limit) : rows;
  return { ok: true, rows: sliced, total: total, offset: offset, timestamp: nowWita_() };
}

function adminUpdateAccount_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var id = cleanSheetText_(payload.id).toUpperCase();
    var wa = normalizeWhatsApp_(payload.wa || '');
    var email = payload.email !== undefined ? String(payload.email || '').trim() : undefined;
    var password = cleanSheetText_(payload.password);
    var nama = String(payload.nama || '').trim();
    if (!id) return { ok: false, error: 'ID Dai wajib diisi.' };

    var ss = getSpreadsheet_();
    var sh = ensureSheetWithHeaders_(ss, 'Akun', SAPADAI_SHEETS.Akun);
    var hm = getHeaderMap_(sh);
    ensureAkunTextColumns_(sh, hm);

    // WAJIB unik: tolak jika nomor WA sudah dipakai oleh akun lain (ID berbeda)
    if (wa) {
      var dupWaRow = findAkunRowByMatch_(ss, function(obj) {
        var rid = cleanSheetText_(obj.ID).toUpperCase();
        return rid && rid !== id && normalizeWhatsApp_(obj.WA || '') === wa;
      });
      if (dupWaRow) {
        var dupId = cleanSheetText_(dupWaRow.obj.ID).toUpperCase();
        var dupNama = String(dupWaRow.obj.Nama || dupId).trim();
        return {
          ok: false,
          duplicateWa: true,
          conflictId: dupId,
          conflictName: dupNama,
          error: 'Nomor WhatsApp ' + wa + ' sudah terdaftar pada akun ' + dupNama + ' (' + dupId + '). Ubah nomor akun tersebut terlebih dahulu agar tidak terjadi nomor ganda.'
        };
      }
    }

    var found = findAkunRowByMatch_(ss, function(obj) {
      return cleanSheetText_(obj.ID).toUpperCase() === id;
    });
    if (found && hm.map.ID !== undefined) {
      var verifiedRowId = cleanSheetText_(sh.getRange(found.rowIdx, hm.map.ID + 1).getDisplayValue()).toUpperCase();
      if (verifiedRowId !== id) {
        return { ok: false, error: 'Gagal memverifikasi baris ID Dai (' + id + '). Muat ulang daftar akun lalu coba kembali.' };
      }
    }

    var rbAkunPrevRow = null;
    if (found) {
      rbAkunPrevRow = {
        key: id,
        headers: hm.headers.slice(),
        row: serializeRowForRollback_(sh.getRange(found.rowIdx, 1, 1, hm.headers.length).getDisplayValues()[0])
      };
    }

    var prevWa = found ? normalizeWhatsApp_(found.obj.WA || '') : '';
    var prevEmail = found ? String(found.obj.Email || '').trim() : '';
    var prevNama = found ? String(found.obj.Nama || '').trim() : '';
    var prevPassVal = found ? cleanSheetText_(found.obj.Password) : '';
    var tsNow = nowWita_();
    var targetDisplayName = nama || prevNama || id;
    var adminHistEntries = [];

    if (found) {
      if (wa && hm.map.WA !== undefined) {
        sh.getRange(found.rowIdx, hm.map.WA + 1).setNumberFormat('@').setValue(wa);
        if (prevWa !== wa) {
          adminHistEntries.push({
            dai_id: id,
            nama_dai: targetDisplayName,
            sumber: 'Edit Admin',
            perubahan_data: 'Nomor WA',
            data_awal: prevWa || '-',
            data_perubahan: wa
          });
        }
      }
      if (email !== undefined && hm.map.Email !== undefined && email !== prevEmail) {
        sh.getRange(found.rowIdx, hm.map.Email + 1).setValue(email);
        adminHistEntries.push({
          dai_id: id,
          nama_dai: targetDisplayName,
          sumber: 'Edit Admin',
          perubahan_data: 'Email',
          data_awal: prevEmail || '-',
          data_perubahan: email || '-'
        });
      }
      if (password !== '' && hm.map.Password !== undefined) {
        sh.getRange(found.rowIdx, hm.map.Password + 1).setNumberFormat('@').setValue(password);
        if (prevPassVal !== password) {
          adminHistEntries.push({
            dai_id: id,
            nama_dai: targetDisplayName,
            sumber: 'Edit Admin',
            perubahan_data: 'Kata Sandi',
            data_awal: prevPassVal || '(Kosong)',
            data_perubahan: password
          });
        }
      }
      if (nama && hm.map.Nama !== undefined) {
        sh.getRange(found.rowIdx, hm.map.Nama + 1).setValue(nama);
        if (prevNama && prevNama !== nama) {
          adminHistEntries.push({
            dai_id: id,
            nama_dai: targetDisplayName,
            sumber: 'Edit Admin',
            perubahan_data: 'Nama',
            data_awal: prevNama,
            data_perubahan: nama
          });
        }
      }
      if (hm.map.Last_Update !== undefined) sh.getRange(found.rowIdx, hm.map.Last_Update + 1).setValue(tsNow);
    } else {
      var isPrimarySuper = id === SUPER_ADMIN_PRIMARY_ID;
      var gender = inferGenderFromId_(id, '');
      writeRowByHeaderMap_(sh, hm, -1, {
        ID: id,
        WA: wa,
        Email: email || '',
        Password: password,
        Jenis_Kelamin: gender === 'P' ? 'Perempuan' : 'Laki-laki',
        Nama: nama || id,
        Status: 'Aktif',
        Role: isPrimarySuper ? 'super_admin' : (gender === 'P' ? 'daiyah' : 'dai'),
        Last_Update: tsNow
      });
      ensureAkunTextColumns_(sh, hm);
      adminHistEntries.push({
        dai_id: id,
        nama_dai: targetDisplayName,
        sumber: 'Edit Admin',
        perubahan_data: 'Akun Baru',
        data_awal: '-',
        data_perubahan: 'WA: ' + (wa || '-') + (email ? ' | Email: ' + email : '') + (password !== '' ? ' | Sandi: ' + password : '')
      });
    }

    // Sinkronkan nomor WA & Email ke Sheet SDM (HANYA untuk baris dengan ID persis sama)
    var sdmSheet = resolveSheet_(ss, 'SDM');
    if (sdmSheet && sdmSheet.getLastRow() >= 2 && (wa || email !== undefined)) {
      var sdmHm = getHeaderMap_(sdmSheet);
      if (sdmHm.map.id !== undefined) {
        var sIds = sdmSheet.getRange(2, sdmHm.map.id + 1, sdmSheet.getLastRow() - 1, 1).getValues();
        for (var i = 0; i < sIds.length; i++) {
          if (String(sIds[i][0] || '').trim().toUpperCase() === id) {
            if (wa && sdmHm.map.whatsapp !== undefined) sdmSheet.getRange(i + 2, sdmHm.map.whatsapp + 1).setValue(asSheetTextPhone_(wa));
            if (email !== undefined && sdmHm.map.email !== undefined) sdmSheet.getRange(i + 2, sdmHm.map.email + 1).setValue(email);
            if (sdmHm.map.passwordUpdatedAt !== undefined) sdmSheet.getRange(i + 2, sdmHm.map.passwordUpdatedAt + 1).setValue(todayWita_());
            break;
          }
        }
      }
    }

    if (adminHistEntries.length > 0) {
      logAccountEditHistory_(ss, adminHistEntries, payload.actor || null);
    }

    var finalEmailLog = email !== undefined ? email : prevEmail;
    var changeParts = [];
    if (prevWa !== wa) changeParts.push('WA: ' + (prevWa || '-') + ' -> ' + (wa || '-'));
    if (email !== undefined && prevEmail !== email) changeParts.push('Email: ' + (prevEmail || '-') + ' -> ' + (email || '-'));
    if (password !== '' && prevPassVal !== password) changeParts.push('Sandi: ' + (prevPassVal || '(Kosong)') + ' -> ' + password);

    logActivity_({
      actor: payload.actor,
      module: 'Kelola Akun',
      action: found ? 'EDIT' : 'TAMBAH',
      targetId: id,
      summary: 'Super Admin memperbarui akun ' + targetDisplayName + ' (' + id + ')' + (changeParts.length ? ' [' + changeParts.join(' | ') + ']' : ''),
      beforeJson: JSON.stringify({ wa: prevWa || '-', email: prevEmail || '-', kata_sandi: prevPassVal || '(Kosong)' }),
      afterJson: JSON.stringify({ wa: wa || '-', email: finalEmailLog || '-', kata_sandi: password || prevPassVal || '(Kosong)' }),
      status: 'BERHASIL',
      waInfo: prevWa !== wa ? ((prevWa || '-') + ' -> ' + (wa || '-')) : wa,
      emailInfo: (email !== undefined && prevEmail !== email) ? ((prevEmail || '-') + ' -> ' + (email || '-')) : finalEmailLog
    });

    recordRollbackBatch_(ss, {
      actor: payload.actor,
      module: 'Kelola Akun',
      operationType: 'PENCATATAN',
      actionLabel: found ? 'Perbarui Akun' : 'Tambah Akun',
      summary: (found ? 'Perbarui akun ' : 'Tambah akun ') + targetDisplayName + ' (' + id + ')',
      totalCount: 1,
      addedCount: found ? 0 : 1,
      updatedCount: found ? 1 : 0,
      rollbackPayload: {
        version: 1,
        previewSamples: [id + ' · ' + targetDisplayName],
        ops: [{
          type: 'sheet_rows',
          sheetKey: 'Akun',
          keyCol: 'ID',
          caseInsensitive: true,
          insertedKeys: found ? [] : [id],
          previousRows: rbAkunPrevRow ? [rbAkunPrevRow] : []
        }]
      }
    });

    return { ok: true, id: id, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function batchImportAccounts_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var rows = Array.isArray(payload.rows) ? payload.rows : [];
    if (rows.length === 0) return { ok: true, added: 0, updated: 0 };

    var ss = getSpreadsheet_();
    var sh = ensureSheetWithHeaders_(ss, 'Akun', SAPADAI_SHEETS.Akun);
    var hm = getHeaderMap_(sh);
    ensureAkunTextColumns_(sh, hm);
    var idCol = hm.map.ID;
    var existingIdxById = {};
    var lastRow = sh.getLastRow();
    var existingGrid = [];
    if (lastRow >= 2 && idCol !== undefined) {
      existingGrid = sh.getRange(2, 1, lastRow - 1, hm.headers.length).getDisplayValues();
      for (var i = 0; i < existingGrid.length; i++) {
        var k = cleanSheetText_(existingGrid[i][idCol]).toUpperCase();
        if (k) existingIdxById[k] = i;
      }
    }

    var penRows = readSheetObjects_('Penempatan', false);
    var penStatusMap = {};
    penRows.forEach(function(p) {
      var pk = String(p.ID_Dai || '').trim().toUpperCase();
      if (pk) penStatusMap[pk] = String(p.Status || '').trim();
    });

    var added = 0;
    var updated = 0;
    var toAppend = [];
    var gridDirty = false;
    var batchHistEntries = [];
    var rbAkunInserted = [];
    var rbAkunPrev = [];
    var rbAkunCaptured = {};
    var rbAkunSamples = [];

    rows.forEach(function(r) {
      var uid = cleanSheetText_(r.id !== undefined ? r.id : r.ID).toUpperCase();
      if (!uid) return;
      var isPrimarySuper = uid === SUPER_ADMIN_PRIMARY_ID;
      var gender = inferGenderFromId_(uid, r.gender || '');
      var pwVal = cleanSheetText_(r.password !== undefined ? r.password : r.Password);
      var rowObj = {
        ID: uid,
        WA: r.wa ? normalizeWhatsApp_(r.wa) : '',
        Email: String(r.email || '').trim(),
        Password: pwVal,
        Jenis_Kelamin: gender === 'P' ? 'Perempuan' : 'Laki-laki',
        Nama: String(r.nama || uid).trim(),
        Status: isPrimarySuper ? 'Aktif' : (penStatusMap[uid] || String(r.status || 'Aktif').trim() || 'Aktif'),
        Role: isPrimarySuper ? 'super_admin' : String(r.role || (gender === 'P' ? 'daiyah' : 'dai')).trim(),
        Last_Update: String(r.updatedAt || '').trim() || nowWita_()
      };
      var rowArr = hm.headers.map(function(h) {
        var key = String(h || '').trim();
        var v = rowObj[key];
        return v === undefined || v === null ? '' : String(v);
      });
      if (rbAkunSamples.length < 10) rbAkunSamples.push(uid + ' · ' + rowObj.Nama);
      if (existingIdxById[uid] !== undefined && existingIdxById[uid] >= 0) {
        var oldArr = existingGrid[existingIdxById[uid]] || [];
        if (!rbAkunCaptured[uid]) {
          rbAkunCaptured[uid] = true;
          rbAkunPrev.push({ key: uid, headers: hm.headers.slice(), row: serializeRowForRollback_(oldArr) });
        }
        var getOld = function(colName) {
          return hm.map[colName] !== undefined ? cleanSheetText_(oldArr[hm.map[colName]]) : '';
        };
        var oWa = normalizeWhatsApp_(getOld('WA'));
        var oEmail = getOld('Email');
        var oNama = getOld('Nama');
        var oPass = getOld('Password');
        if (oWa !== rowObj.WA) {
          batchHistEntries.push({
            dai_id: uid, nama_dai: rowObj.Nama, sumber: 'Impor Massal Akun',
            perubahan_data: 'Nomor WA', data_awal: oWa || '-', data_perubahan: rowObj.WA || '-'
          });
        }
        if (oEmail !== rowObj.Email) {
          batchHistEntries.push({
            dai_id: uid, nama_dai: rowObj.Nama, sumber: 'Impor Massal Akun',
            perubahan_data: 'Email', data_awal: oEmail || '-', data_perubahan: rowObj.Email || '-'
          });
        }
        if (oNama !== rowObj.Nama) {
          batchHistEntries.push({
            dai_id: uid, nama_dai: rowObj.Nama, sumber: 'Impor Massal Akun',
            perubahan_data: 'Nama', data_awal: oNama || '-', data_perubahan: rowObj.Nama
          });
        }
        if (oPass !== rowObj.Password && rowObj.Password !== '') {
          batchHistEntries.push({
            dai_id: uid, nama_dai: rowObj.Nama, sumber: 'Impor Massal Akun',
            perubahan_data: 'Kata Sandi',
            data_awal: oPass || '(Kosong)',
            data_perubahan: rowObj.Password
          });
        }
        existingGrid[existingIdxById[uid]] = rowArr;
        gridDirty = true;
        updated++;
      } else if (existingIdxById[uid] === undefined) {
        toAppend.push(rowArr);
        existingIdxById[uid] = -1; // mark seen
        rbAkunInserted.push(uid);
        added++;
        batchHistEntries.push({
          dai_id: uid, nama_dai: rowObj.Nama, sumber: 'Impor Massal Akun',
          perubahan_data: 'Akun Baru', data_awal: '-',
          data_perubahan: 'WA: ' + (rowObj.WA || '-') + (rowObj.Email ? ' | Email: ' + rowObj.Email : '')
        });
      }
    });

    if (gridDirty && existingGrid.length > 0) {
      var updateRange = sh.getRange(2, 1, existingGrid.length, hm.headers.length);
      ensureAkunTextColumns_(sh, hm);
      updateRange.setValues(existingGrid);
    }
    if (toAppend.length > 0) {
      var appendStart = sh.getLastRow() + 1;
      var appendRange = sh.getRange(appendStart, 1, toAppend.length, hm.headers.length);
      ensureAkunTextColumns_(sh, hm);
      appendRange.setValues(toAppend);
    }

    if (batchHistEntries.length > 0) {
      logAccountEditHistory_(ss, batchHistEntries, payload.actor || null);
    }

    logActivity_({
      actor: payload.actor,
      module: 'Kelola Akun',
      action: 'IMPORT',
      targetId: 'BATCH-' + rows.length,
      summary: 'Import massal Daftar Akun: ' + added + ' baru, ' + updated + ' diperbarui',
      afterJson: JSON.stringify({ total: rows.length, added: added, updated: updated }),
      status: 'BERHASIL'
    });

    if (added > 0 || updated > 0) {
      recordRollbackBatch_(ss, {
        actor: payload.actor,
        module: 'Kelola Akun',
        operationType: 'IMPORT',
        actionLabel: 'Impor Massal Akun',
        fileName: String(payload.fileName || ''),
        summary: 'Impor massal Daftar Akun: ' + added + ' baru, ' + updated + ' diperbarui',
        totalCount: added + updated,
        addedCount: added,
        updatedCount: updated,
        rollbackPayload: {
          version: 1,
          previewSamples: rbAkunSamples,
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'Akun',
            keyCol: 'ID',
            caseInsensitive: true,
            insertedKeys: rbAkunInserted,
            previousRows: rbAkunPrev
          }]
        }
      });
    }

    return { ok: true, added: added, updated: updated, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function readMergedActivityLogs_(limit) {
  var maxRows = Number(limit || 500);
  var out = [];

  var actRows = readSheetObjects_('Aktivitas', false);
  actRows.forEach(function(r, idx) {
    out.push({
      id: String(r.id || ('ACT-' + idx)),
      timestamp: String(r.timestamp || ''),
      actorId: String(r.actorId || 'SYSTEM'),
      actorName: String(r.actorName || r.actorId || 'Sistem'),
      actorRole: String(r.actorRole || ''),
      module: String(r.module || 'Sistem'),
      action: String(r.action || 'EDIT'),
      targetId: String(r.targetId || ''),
      summary: String(r.summary || ''),
      beforeJson: String(r.beforeJson || ''),
      afterJson: String(r.afterJson || ''),
      status: String(r.status || 'BERHASIL'),
      waInfo: String(r.waInfo || '').replace(/^'/, ''),
      emailInfo: String(r.emailInfo || '')
    });
  });

  // Gabungkan log lama dari Riwayat_Edit bila belum tercatat di Aktivitas
  if (out.length < maxRows) {
    var editRows = readSheetObjects_('Riwayat_Edit', false);
    editRows.slice(-150).forEach(function(e, idx) {
      out.push({
        id: 'RE-' + idx + '-' + String(e.dai_id || ''),
        timestamp: String(e.timestamp || ''),
        actorId: String(e.dai_id || ''),
        actorName: String(e.user || e.dai_id || 'Pengguna'),
        actorRole: 'user',
        module: 'Profil Dai',
        action: 'EDIT',
        targetId: String(e.dai_id || ''),
        summary: 'Perubahan Profil: ' + String(e.perubahan_data || ''),
        beforeJson: String(e.data_awal || ''),
        afterJson: String(e.data_perubahan || ''),
        status: 'BERHASIL',
        waInfo: '',
        emailInfo: ''
      });
    });
  }

  out.sort(function(a, b) {
    return String(b.timestamp || '').localeCompare(String(a.timestamp || ''));
  });
  return out.slice(0, maxRows);
}

/* ============================================================================
   WEB APP ENDPOINTS (doGet & doPost)
   ============================================================================ */

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) ? String(e.parameter.action) : 'ping';
  if (action === 'ping') {
    return jsonOut_({
      ok: true,
      app: 'SAPADAI GAS API (Terpadu + Wapisender v5 + Audit Log + Lite Sync)',
      timestamp: nowWita_()
    });
  }
  if (action === 'publicBootstrap') {
    var pubFast = readInformasiPublikForApp_(false);
    return jsonOut_({
      ok: true,
      data: {
        branding: pubFast.branding,
        documents: pubFast.documents,
        contacts: pubFast.contacts,
        landingPhotos: pubFast.landingPhotos,
        landingPhotosConfig: pubFast.landingPhotosConfig,
        publicStats: computePublicLandingStats_(),
        units: pubFast.units,
        maintenanceConfig: getMaintenanceConfig_().config
      },
      timestamp: nowWita_()
    });
  }
  if (action === 'bootstrap') {
    var isLite = !!(e && e.parameter && String(e.parameter.mode || '').toLowerCase() === 'lite');
    var pub = readInformasiPublikForApp_(false);
    var mergedBootUsers = mergeSdmAndPenempatan_({ lite: isLite });
    return jsonOut_({
      ok: true,
      mode: isLite ? 'lite' : 'full',
      data: {
        users: mergedBootUsers,
        admins: listAdmins_().admins,
        kelompokDai: listKelompokDai_().items,
        units: pub.units,
        placementHistory: isLite ? [] : readPlacementHistoryForApp_(),
        reports: readSheetObjects_('LaporanKinerja', false),
        kafalah: readSheetObjects_('Kafalah'),
        leaves: readSheetObjects_('Perizinan'),
        documents: pub.documents,
        documentCategories: pub.documentCategories,
        contacts: pub.contacts,
        landingPhotos: pub.landingPhotos,
        landingPhotosConfig: pub.landingPhotosConfig,
        publicStats: computePublicLandingStats_(mergedBootUsers),
        branding: pub.branding,
        maintenanceConfig: getMaintenanceConfig_().config,
        dpwDpdMaster: getDpwDpdMasterSafeForBootstrap_()
      },
      timestamp: nowWita_()
    });
  }
  if (action === 'bootstrapDetails') {
    return jsonOut_({
      ok: true,
      data: {
        profileDetails: readProfileDetailsForApp_(),
        placementHistory: readPlacementHistoryForApp_()
      },
      timestamp: nowWita_()
    });
  }
  if (action === 'getBrandingFull') {
    var pubFull = readInformasiPublikForApp_(true);
    return jsonOut_({
      ok: true,
      branding: pubFull.branding,
      timestamp: nowWita_()
    });
  }
  if (action === 'listAdmins') {
    return jsonOut_(listAdmins_());
  }
  if (action === 'listKelompokDai') {
    return jsonOut_(listKelompokDai_());
  }
  if (action === 'getKinerjaInit') {
    return jsonOut_(getKinerjaInitData_());
  }
  if (action === 'listKinerjaReports') {
    var bulanFilter = (e && e.parameter && e.parameter.bulan) ? String(e.parameter.bulan) : '';
    return jsonOut_(listKinerjaReports_(bulanFilter));
  }
  if (action === 'listKinerjaVerifikasi') {
    var bulanVerif = (e && e.parameter && e.parameter.bulan) ? String(e.parameter.bulan) : '';
    return jsonOut_(listKinerjaVerifikasi_(bulanVerif));
  }
  if (action === 'getVerifikatorAssignments') {
    return jsonOut_(getVerifikatorAssignments_());
  }
  if (action === 'getKinerjaScoringConfig') {
    return jsonOut_(getKinerjaScoringConfig_());
  }
  if (action === 'getLeaveConfig') {
    return jsonOut_(getLeaveConfig_());
  }
  if (action === 'listKafalahTanggungan') {
    return jsonOut_(listKafalahTanggungan_());
  }
  if (action === 'listPenyaluranKafalah') {
    return jsonOut_(listPenyaluranKafalah_(e && e.parameter ? e.parameter : {}));
  }
  if (action === 'getKafalahTanggunganConfig') {
    return jsonOut_(getKafalahTanggunganConfig_());
  }
  if (action === 'getDriveFolders') {
    return jsonOut_({ ok: true, folders: getDriveFoldersConfig_(), timestamp: nowWita_() });
  }
  if (action === 'getUiExperienceConfig') {
    return jsonOut_(getUiExperienceConfig_());
  }
  if (action === 'getMaintenanceConfig') {
    return jsonOut_(getMaintenanceConfig_());
  }
  if (action === 'listAccountEditHistory') {
    return jsonOut_(listAccountEditHistory_(e && e.parameter ? e.parameter : {}));
  }
  if (action === 'getDpwDpdMaster') {
    var forceDpwSync = Boolean(e && e.parameter && (String(e.parameter.force || '') === '1' || String(e.parameter.force || '').toLowerCase() === 'true'));
    return jsonOut_(fetchDpwDpdMasterData_(forceDpwSync));
  }
  return jsonOut_({ ok: false, error: 'Layanan yang diminta tidak tersedia. Silakan muat ulang aplikasi.' });
}

/* ============================================================================
   SINKRONISASI REALTIME DATABASE MASTER DPW & DPD EKSTERNAL
   Membaca status terbentuknya DPW (tab DPW) & DPD (tab DPD) dari Spreadsheet
   eksternal secara langsung dengan cache 5 menit + cadangan di PengaturanSistem.
   ============================================================================ */

var DEFAULT_DPW_DPD_SPREADSHEET_ID = '1Stw9GsN1wmwq4KZuyZHH24NhiOcqrrZGpXx9n1lV6Hw';

function extractSpreadsheetIdFromAny_(raw) {
  var s = String(raw || '').trim();
  if (!s) return '';
  var m = s.match(/\/spreadsheets\/d\/([a-zA-Z0-9_-]{20,})/);
  if (m && m[1]) return m[1];
  var m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{20,})/);
  if (m2 && m2[1]) return m2[1];
  return s.replace(/[^a-zA-Z0-9_-]/g, '');
}

function getDpwDpdMasterConfig_() {
  var defaults = {
    enabled: true,
    spreadsheetId: getProp_('DPW_DPD_SPREADSHEET_ID', DEFAULT_DPW_DPD_SPREADSHEET_ID) || DEFAULT_DPW_DPD_SPREADSHEET_ID,
    dpwSheetName: 'DPW',
    dpdSheetName: 'DPD',
    cacheTtlSeconds: 300,
    updatedAt: '',
    updatedBy: ''
  };
  var saved = readSettingJsonFromSheet_('DPW_DPD_MASTER_CONFIG');
  if (!saved || typeof saved !== 'object') return defaults;
  return {
    enabled: saved.enabled !== false,
    spreadsheetId: extractSpreadsheetIdFromAny_(saved.spreadsheetId || '') || defaults.spreadsheetId,
    dpwSheetName: String(saved.dpwSheetName || '').trim() || defaults.dpwSheetName,
    dpdSheetName: String(saved.dpdSheetName || '').trim() || defaults.dpdSheetName,
    cacheTtlSeconds: Math.max(60, Math.min(3600, Number(saved.cacheTtlSeconds) || 300)),
    updatedAt: String(saved.updatedAt || ''),
    updatedBy: String(saved.updatedBy || '')
  };
}

function normalizeHeaderKeyDpwDpd_(raw) {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function findColIndexByAliases_(headers, aliases) {
  for (var a = 0; a < aliases.length; a++) {
    var target = normalizeHeaderKeyDpwDpd_(aliases[a]);
    for (var i = 0; i < headers.length; i++) {
      if (headers[i] === target) return i;
    }
  }
  for (var a2 = 0; a2 < aliases.length; a2++) {
    var target2 = normalizeHeaderKeyDpwDpd_(aliases[a2]);
    for (var j = 0; j < headers.length; j++) {
      if (headers[j] && headers[j].indexOf(target2) >= 0) return j;
    }
  }
  return -1;
}

function normalizeDpwDpdCodeStr_(raw, isDpd) {
  var s = String(raw || '').trim().replace(/^'+/, '');
  if (!s) return '';
  if (!isDpd) {
    var digits = s.replace(/\D/g, '');
    if (digits.length === 1) return '0' + digits;
    return digits.slice(0, 2);
  }
  // DPD Kemendagri format: XX.YY (misal 11.01, 14.10)
  var cleaned = s.replace(/\s+/g, '');
  var dotMatch = cleaned.match(/^(\d{1,2})\.(\d{1,2})$/);
  if (dotMatch) {
    var p = dotMatch[1].length === 1 ? '0' + dotMatch[1] : dotMatch[1];
    var k = dotMatch[2].length === 1 ? '0' + dotMatch[2] : dotMatch[2];
    return p + '.' + k;
  }
  var allDigits = cleaned.replace(/\D/g, '');
  if (allDigits.length === 4) {
    return allDigits.slice(0, 2) + '.' + allDigits.slice(2, 4);
  }
  return cleaned;
}

function isFormedStatusFlag_(raw, expectedKeyword) {
  var v = String(raw || '').trim().toLowerCase();
  if (!v) return false;
  if (v === expectedKeyword) return true;
  if (v === 'terbentuk' || v === 'sudah' || v === 'ya' || v === 'aktif' || v === '1' || v === 'true') {
    return true;
  }
  if (v.indexOf('non') >= 0 || v.indexOf('belum') >= 0 || v === 'tidak' || v === '0' || v === 'false') {
    return false;
  }
  return v.indexOf(expectedKeyword) >= 0;
}

function readDpwDpdMasterFromCache_() {
  try {
    var cache = CacheService.getScriptCache();
    var metaRaw = cache.get('SAPADAI_DPW_DPD_META_V1');
    var dpwRaw = cache.get('SAPADAI_DPW_DPD_DPW_V1');
    var dpdCountRaw = cache.get('SAPADAI_DPW_DPD_DPD_CHUNKS_V1');
    if (!metaRaw || !dpwRaw || !dpdCountRaw) return null;
    var meta = JSON.parse(metaRaw);
    var dpwList = JSON.parse(dpwRaw);
    var chunkCount = Number(dpdCountRaw) || 0;
    var dpdList = [];
    for (var c = 0; c < chunkCount; c++) {
      var chunkStr = cache.get('SAPADAI_DPW_DPD_DPD_V1_' + c);
      if (!chunkStr) return null;
      var parsedChunk = JSON.parse(chunkStr);
      if (Array.isArray(parsedChunk)) {
        for (var i = 0; i < parsedChunk.length; i++) dpdList.push(parsedChunk[i]);
      }
    }
    return {
      ok: true,
      source: 'cache',
      config: meta.config,
      syncedAt: meta.syncedAt,
      spreadsheetTitle: meta.spreadsheetTitle || '',
      totalProvinsi: dpwList.length,
      formedDpwCount: meta.formedDpwCount || 0,
      totalKabupaten: dpdList.length,
      formedDpdCount: meta.formedDpdCount || 0,
      dpwList: dpwList,
      dpdList: dpdList,
      syncError: ''
    };
  } catch (e) {
    return null;
  }
}

function writeDpwDpdMasterToCache_(data, ttlSeconds) {
  try {
    var cache = CacheService.getScriptCache();
    var ttl = Math.max(60, Math.min(3600, Number(ttlSeconds) || 300));
    var dpdList = Array.isArray(data.dpdList) ? data.dpdList : [];
    var chunkSize = 180;
    var chunkCount = Math.ceil(dpdList.length / chunkSize);
    var payload = {
      SAPADAI_DPW_DPD_META_V1: JSON.stringify({
        config: data.config,
        syncedAt: data.syncedAt,
        spreadsheetTitle: data.spreadsheetTitle || '',
        formedDpwCount: data.formedDpwCount || 0,
        formedDpdCount: data.formedDpdCount || 0
      }),
      SAPADAI_DPW_DPD_DPW_V1: JSON.stringify(data.dpwList || []),
      SAPADAI_DPW_DPD_DPD_CHUNKS_V1: String(chunkCount)
    };
    for (var c = 0; c < chunkCount; c++) {
      payload['SAPADAI_DPW_DPD_DPD_V1_' + c] = JSON.stringify(dpdList.slice(c * chunkSize, (c + 1) * chunkSize));
    }
    cache.putAll(payload, ttl);
  } catch (e) {}
}

function saveDpwDpdMasterBackupToSheet_(data) {
  try {
    var compactDpw = (data.dpwList || []).map(function(x) {
      return [x.id, x.provinsi, x.isFormed ? 1 : 0, x.namaKetua || '', x.namaSekretaris || ''];
    });
    var compactDpd = (data.dpdList || []).map(function(x) {
      return [x.id, x.kabupaten, x.provinsi, x.isFormed ? 1 : 0];
    });
    var nowStr = data.syncedAt || nowWita_();
    upsertSettingRowsToSheet_([
      {
        kode: 'DPW_DPD_MASTER_BACKUP_DPW',
        menu: 'Rekap DPW & DPD',
        nama_pengaturan: 'Cadangan Sinkronisasi Master DPW',
        ringkasan_nilai: (data.formedDpwCount || 0) + ' DPW terbentuk dari ' + compactDpw.length + ' provinsi (' + nowStr + ')',
        nilai_json: JSON.stringify({ syncedAt: nowStr, spreadsheetTitle: data.spreadsheetTitle || '', rows: compactDpw }),
        diperbarui_pada: nowStr,
        diperbarui_oleh: 'Sinkronisasi Otomatis'
      },
      {
        kode: 'DPW_DPD_MASTER_BACKUP_DPD',
        menu: 'Rekap DPW & DPD',
        nama_pengaturan: 'Cadangan Sinkronisasi Master DPD',
        ringkasan_nilai: (data.formedDpdCount || 0) + ' DPD terbentuk dari ' + compactDpd.length + ' kab/kota (' + nowStr + ')',
        nilai_json: JSON.stringify({ syncedAt: nowStr, rows: compactDpd }),
        diperbarui_pada: nowStr,
        diperbarui_oleh: 'Sinkronisasi Otomatis'
      }
    ]);
  } catch (e) {}
}

function readDpwDpdMasterBackupFromSheet_(cfg, syncErrorMsg) {
  try {
    var dpwBak = readSettingJsonFromSheet_('DPW_DPD_MASTER_BACKUP_DPW');
    var dpdBak = readSettingJsonFromSheet_('DPW_DPD_MASTER_BACKUP_DPD');
    if (!dpwBak || !Array.isArray(dpwBak.rows)) return null;
    var dpwList = dpwBak.rows.map(function(r) {
      return {
        id: String(r[0] || ''),
        provinsi: String(r[1] || ''),
        pulau: '',
        isFormed: Number(r[2]) === 1,
        statusRaw: Number(r[2]) === 1 ? 'dpw' : '',
        namaKetua: String(r[3] || ''),
        waKetua: '',
        namaSekretaris: String(r[4] || ''),
        waSekretaris: ''
      };
    });
    var dpdList = (dpdBak && Array.isArray(dpdBak.rows) ? dpdBak.rows : []).map(function(r) {
      return {
        id: String(r[0] || ''),
        kabupaten: String(r[1] || ''),
        provinsi: String(r[2] || ''),
        pulau: '',
        isFormed: Number(r[3]) === 1,
        statusRaw: Number(r[3]) === 1 ? 'dpd' : '',
        namaKetua: '',
        waKetua: '',
        namaSekretaris: '',
        waSekretaris: ''
      };
    });
    return {
      ok: true,
      source: 'backup_sheet',
      config: cfg,
      syncedAt: String(dpwBak.syncedAt || ''),
      spreadsheetTitle: String(dpwBak.spreadsheetTitle || ''),
      totalProvinsi: dpwList.length,
      formedDpwCount: dpwList.filter(function(x) { return x.isFormed; }).length,
      totalKabupaten: dpdList.length,
      formedDpdCount: dpdList.filter(function(x) { return x.isFormed; }).length,
      dpwList: dpwList,
      dpdList: dpdList,
      syncError: String(syncErrorMsg || '')
    };
  } catch (e) {
    return null;
  }
}

function fetchDpwDpdMasterData_(forceRefresh) {
  var cfg = getDpwDpdMasterConfig_();
  if (!cfg.enabled || !cfg.spreadsheetId) {
    return {
      ok: true,
      source: 'disabled',
      config: cfg,
      syncedAt: '',
      spreadsheetTitle: '',
      totalProvinsi: 0,
      formedDpwCount: 0,
      totalKabupaten: 0,
      formedDpdCount: 0,
      dpwList: [],
      dpdList: [],
      syncError: cfg.enabled ? 'ID Spreadsheet database DPW/DPD belum diisi.' : ''
    };
  }

  if (!forceRefresh) {
    var cached = readDpwDpdMasterFromCache_();
    if (cached && cached.config && cached.config.spreadsheetId === cfg.spreadsheetId) {
      return cached;
    }
  }

  try {
    var extSs = SpreadsheetApp.openById(cfg.spreadsheetId);
    var spreadsheetTitle = extSs.getName();
    var dpwSheet = extSs.getSheetByName(cfg.dpwSheetName) || extSs.getSheetByName('DPW');
    var dpdSheet = extSs.getSheetByName(cfg.dpdSheetName) || extSs.getSheetByName('DPD');
    if (!dpwSheet && !dpdSheet) {
      throw new Error('Tab "' + cfg.dpwSheetName + '" dan "' + cfg.dpdSheetName + '" tidak ditemukan di Spreadsheet eksternal.');
    }

    var dpwList = [];
    if (dpwSheet && dpwSheet.getLastRow() >= 2) {
      var dpwVals = dpwSheet.getDataRange().getDisplayValues();
      var dpwHeaders = dpwVals[0].map(normalizeHeaderKeyDpwDpd_);
      var iId = findColIndexByAliases_(dpwHeaders, ['id', 'kode', 'kode provinsi', 'id wilayah']);
      var iProv = findColIndexByAliases_(dpwHeaders, ['nama provinsi', 'provinsi']);
      var iPulau = findColIndexByAliases_(dpwHeaders, ['pulau']);
      var iStat = findColIndexByAliases_(dpwHeaders, ['status', 'stat', 'status dpw']);
      var iKetua = findColIndexByAliases_(dpwHeaders, ['nama ketua', 'ketua']);
      var iWaKetua = findColIndexByAliases_(dpwHeaders, ['wa ketua', 'hp ketua']);
      var iSek = findColIndexByAliases_(dpwHeaders, ['nama sekretaris', 'sekretaris']);
      var iWaSek = findColIndexByAliases_(dpwHeaders, ['wa sekretaris', 'hp sekretaris']);

      for (var r = 1; r < dpwVals.length; r++) {
        var row = dpwVals[r];
        var prov = iProv >= 0 ? String(row[iProv] || '').trim() : '';
        var idVal = iId >= 0 ? normalizeDpwDpdCodeStr_(row[iId], false) : '';
        if (!prov && !idVal) continue;
        var stRaw = iStat >= 0 ? String(row[iStat] || '').trim() : '';
        dpwList.push({
          id: idVal,
          provinsi: prov,
          pulau: iPulau >= 0 ? String(row[iPulau] || '').trim() : '',
          isFormed: isFormedStatusFlag_(stRaw, 'dpw'),
          statusRaw: stRaw,
          namaKetua: iKetua >= 0 ? String(row[iKetua] || '').trim() : '',
          waKetua: iWaKetua >= 0 ? String(row[iWaKetua] || '').trim() : '',
          namaSekretaris: iSek >= 0 ? String(row[iSek] || '').trim() : '',
          waSekretaris: iWaSek >= 0 ? String(row[iWaSek] || '').trim() : ''
        });
      }
    }

    var dpdList = [];
    if (dpdSheet && dpdSheet.getLastRow() >= 2) {
      var dpdVals = dpdSheet.getDataRange().getDisplayValues();
      var dpdHeaders = dpdVals[0].map(normalizeHeaderKeyDpwDpd_);
      var jId = findColIndexByAliases_(dpdHeaders, ['id', 'kode', 'kode kabupaten', 'id wilayah']);
      var jKab = findColIndexByAliases_(dpdHeaders, ['nama kabupaten kota', 'nama kabupaten/kota', 'kabupaten kota', 'kabupaten/kota', 'kabupaten']);
      var jProv = findColIndexByAliases_(dpdHeaders, ['nama provinsi', 'provinsi']);
      var jPulau = findColIndexByAliases_(dpdHeaders, ['pulau']);
      var jStat = findColIndexByAliases_(dpdHeaders, ['stat', 'status', 'status dpd']);
      var jKetua = findColIndexByAliases_(dpdHeaders, ['nama ketua', 'ketua']);
      var jWaKetua = findColIndexByAliases_(dpdHeaders, ['wa ketua', 'hp ketua']);
      var jSek = findColIndexByAliases_(dpdHeaders, ['nama sekretaris', 'sekretaris']);
      var jWaSek = findColIndexByAliases_(dpdHeaders, ['wa sekretaris', 'hp sekretaris']);

      for (var k = 1; k < dpdVals.length; k++) {
        var dRow = dpdVals[k];
        var kab = jKab >= 0 ? String(dRow[jKab] || '').trim() : '';
        var dId = jId >= 0 ? normalizeDpwDpdCodeStr_(dRow[jId], true) : '';
        if (!kab && !dId) continue;
        var dStatRaw = jStat >= 0 ? String(dRow[jStat] || '').trim() : '';
        dpdList.push({
          id: dId,
          kabupaten: kab,
          provinsi: jProv >= 0 ? String(dRow[jProv] || '').trim() : '',
          pulau: jPulau >= 0 ? String(dRow[jPulau] || '').trim() : '',
          isFormed: isFormedStatusFlag_(dStatRaw, 'dpd'),
          statusRaw: dStatRaw,
          namaKetua: jKetua >= 0 ? String(dRow[jKetua] || '').trim() : '',
          waKetua: jWaKetua >= 0 ? String(dRow[jWaKetua] || '').trim() : '',
          namaSekretaris: jSek >= 0 ? String(dRow[jSek] || '').trim() : '',
          waSekretaris: jWaSek >= 0 ? String(dRow[jWaSek] || '').trim() : ''
        });
      }
    }

    var syncedAt = nowWita_();
    var result = {
      ok: true,
      source: 'live_sheet',
      config: cfg,
      syncedAt: syncedAt,
      spreadsheetTitle: spreadsheetTitle,
      totalProvinsi: dpwList.length,
      formedDpwCount: dpwList.filter(function(x) { return x.isFormed; }).length,
      totalKabupaten: dpdList.length,
      formedDpdCount: dpdList.filter(function(x) { return x.isFormed; }).length,
      dpwList: dpwList,
      dpdList: dpdList,
      syncError: ''
    };

    writeDpwDpdMasterToCache_(result, cfg.cacheTtlSeconds);
    if (forceRefresh) {
      saveDpwDpdMasterBackupToSheet_(result);
    }
    return result;
  } catch (err) {
    var errMsg = 'Gagal membaca Spreadsheet DPW/DPD (' + cfg.spreadsheetId + '): ' + String(err && err.message ? err.message : err) + '. Pastikan akun Google pemilik GAS SAPADAI memiliki akses Viewer ke Spreadsheet tersebut.';
    var backup = readDpwDpdMasterBackupFromSheet_(cfg, errMsg);
    if (backup) return backup;
    return {
      ok: false,
      source: 'error',
      config: cfg,
      syncedAt: '',
      spreadsheetTitle: '',
      totalProvinsi: 0,
      formedDpwCount: 0,
      totalKabupaten: 0,
      formedDpdCount: 0,
      dpwList: [],
      dpdList: [],
      syncError: errMsg,
      error: errMsg
    };
  }
}

function getDpwDpdMasterSafeForBootstrap_() {
  try {
    return fetchDpwDpdMasterData_(false);
  } catch (e) {
    return null;
  }
}

function saveDpwDpdMasterConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var current = getDpwDpdMasterConfig_();
    var nextId = extractSpreadsheetIdFromAny_((payload && payload.spreadsheetId) || current.spreadsheetId);
    if (!nextId) {
      return { ok: false, error: 'ID Spreadsheet DPW/DPD tidak valid.' };
    }
    var actorName = String((payload && payload.actorName) || 'Super Admin').trim();
    var nowStr = nowWita_();
    var nextCfg = {
      enabled: payload && payload.enabled !== undefined ? Boolean(payload.enabled) : true,
      spreadsheetId: nextId,
      dpwSheetName: String((payload && payload.dpwSheetName) || current.dpwSheetName || 'DPW').trim() || 'DPW',
      dpdSheetName: String((payload && payload.dpdSheetName) || current.dpdSheetName || 'DPD').trim() || 'DPD',
      cacheTtlSeconds: Math.max(60, Math.min(3600, Number((payload && payload.cacheTtlSeconds) || current.cacheTtlSeconds || 300))),
      updatedAt: nowStr,
      updatedBy: actorName
    };

    upsertSettingRowsToSheet_([
      {
        kode: 'DPW_DPD_MASTER_CONFIG',
        menu: 'Rekap DPW & DPD',
        nama_pengaturan: 'Sumber Spreadsheet Master DPW & DPD',
        ringkasan_nilai: (nextCfg.enabled ? 'Aktif' : 'Nonaktif') + ' · ID: ' + nextCfg.spreadsheetId + ' (' + nextCfg.dpwSheetName + '/' + nextCfg.dpdSheetName + ')',
        nilai_json: JSON.stringify(nextCfg),
        diperbarui_pada: nowStr,
        diperbarui_oleh: actorName
      }
    ]);

    try {
      CacheService.getScriptCache().remove('SAPADAI_DPW_DPD_META_V1');
    } catch (eCache) {}

    var synced = fetchDpwDpdMasterData_(true);
    return {
      ok: true,
      config: nextCfg,
      master: synced,
      syncError: synced.syncError || ''
    };
  } catch (err) {
    return { ok: false, error: String(err && err.message ? err.message : err) };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   LAPORAN KINERJA DAI V2 (Bulan, Amanah, Pengaturan, Laporan, Riwayat_Laporan)
   ============================================================================ */

function getPersetujuanFolderId_() {
  return getDriveFolderIdByKey_(
    'persetujuan_pimpinan',
    getProp_('PERSETUJUAN_FOLDER_ID', DEFAULT_PERSETUJUAN_FOLDER_ID) || DEFAULT_PERSETUJUAN_FOLDER_ID
  );
}

function getBulanFormatYYYYMM_(bulanLaporan) {
  var mapBulan = {
    januari: '01', februari: '02', maret: '03', april: '04',
    mei: '05', juni: '06', juli: '07', agustus: '08',
    september: '09', oktober: '10', november: '11', desember: '12'
  };
  var str = String(bulanLaporan || '').trim().toLowerCase();
  var parts = str.split(/\s+/);
  if (parts.length >= 2) {
    var bln = mapBulan[parts[0]];
    if (bln) return parts[1] + bln;
  }
  return Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMM');
}

function getDefaultCurrentBulanLabel_() {
  var months = [
    'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
    'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
  ];
  var witaYear = parseInt(Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy'), 10);
  var witaMonthIdx = parseInt(Utilities.formatDate(new Date(), 'Asia/Makassar', 'MM'), 10) - 1;
  return (months[witaMonthIdx] || 'Januari') + ' ' + witaYear;
}

function readChunkedPropIds_(props, prefix) {
  var count = parseInt(props.getProperty(prefix + '_COUNT') || '0', 10);
  if (!count || count < 1) {
    var single = props.getProperty(prefix);
    if (!single) return [];
    try {
      var parsed = JSON.parse(single);
      return Array.isArray(parsed) ? parsed : [];
    } catch (e) {
      return [];
    }
  }
  var raw = '';
  for (var i = 0; i < count; i++) {
    raw += (props.getProperty(prefix + '_' + i) || '');
  }
  try {
    var arr = JSON.parse(raw);
    return Array.isArray(arr) ? arr : [];
  } catch (e) {
    return [];
  }
}

function writeChunkedPropIds_(props, prefix, idList) {
  var clean = [];
  var seen = {};
  (idList || []).forEach(function(item) {
    var v = String(item || '').trim().toUpperCase();
    if (v && !seen[v]) {
      seen[v] = true;
      clean.push(v);
    }
  });
  var oldCount = parseInt(props.getProperty(prefix + '_COUNT') || '0', 10);
  for (var d = 0; d < oldCount; d++) {
    props.deleteProperty(prefix + '_' + d);
  }
  props.deleteProperty(prefix);

  var json = JSON.stringify(clean);
  var chunkSize = 4000;
  var chunks = [];
  for (var i = 0; i < json.length; i += chunkSize) {
    chunks.push(json.substring(i, i + chunkSize));
  }
  if (chunks.length === 0) chunks.push('[]');
  props.setProperty(prefix + '_COUNT', String(chunks.length));
  for (var c = 0; c < chunks.length; c++) {
    props.setProperty(prefix + '_' + c, chunks[c]);
  }
  return clean;
}

function normalizeKinerjaWaDigits_(raw) {
  var digits = String(raw || '').replace(/\D+/g, '');
  if (!digits) return '';
  if (digits.indexOf('0062') === 0) {
    digits = '62' + digits.substring(4);
  } else if (digits.indexOf('0') === 0) {
    digits = '62' + digits.substring(1);
  } else if (digits.indexOf('8') === 0 && digits.length >= 9 && digits.length <= 13) {
    digits = '62' + digits;
  }
  return digits;
}

function parseKinerjaTimestampMs_(str) {
  var raw = String(str || '').trim();
  if (!raw) return 0;
  var m = raw.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:\s+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/);
  if (m) {
    var d = parseInt(m[1], 10);
    var mo = parseInt(m[2], 10) - 1;
    var y = parseInt(m[3], 10);
    var hh = parseInt(m[4] || '0', 10);
    var mm = parseInt(m[5] || '0', 10);
    var ss = parseInt(m[6] || '0', 10);
    return new Date(y, mo, d, hh, mm, ss).getTime() || 0;
  }
  var parsed = Date.parse(raw);
  return isNaN(parsed) ? 0 : parsed;
}

function hasAnyKaryaRincianValues_(obj) {
  if (!obj) return false;
  var keys = ['a1_rincian', 'a2_rincian', 'a3_rincian', 'a4_rincian', 'a5_rincian'];
  for (var i = 0; i < keys.length; i++) {
    var val = String(obj[keys[i]] || '').trim();
    if (!val || val === '-') continue;
    var lines = val.split(/\r?\n/);
    for (var j = 0; j < lines.length; j++) {
      var l = String(lines[j] || '').trim();
      if (l && l !== '-') return true;
    }
  }
  return false;
}

function buildRegisteredDaiWaDirectory_(ss) {
  var map = {};
  var list = [];
  function registerEntry(waRaw, idRaw, namaRaw) {
    var waNorm = normalizeKinerjaWaDigits_(waRaw);
    if (!waNorm || waNorm.length < 9) return;
    var idClean = String(idRaw || '').trim().toUpperCase();
    var namaClean = String(namaRaw || '').trim();
    if (!map[waNorm]) {
      var entry = { wa: waNorm, id: idClean, nama: namaClean || idClean || 'Dai Utusan' };
      map[waNorm] = entry;
      list.push(entry);
    } else {
      if (!map[waNorm].id && idClean) map[waNorm].id = idClean;
      if ((!map[waNorm].nama || map[waNorm].nama === 'Dai Utusan') && namaClean) {
        map[waNorm].nama = namaClean;
      }
    }
  }

  function scanSheet(sheetName, idKeys, namaKeys, waKeys) {
    try {
      var sh = resolveSheet_(ss, sheetName);
      if (!sh || sh.getLastRow() < 2) return;
      var hm = getHeaderMap_(sh);
      var lowerMap = {};
      hm.headers.forEach(function(h, idx) {
        var k = String(h || '').trim().toLowerCase();
        if (k && lowerMap[k] === undefined) lowerMap[k] = idx;
      });
      function findCol(candidates) {
        for (var c = 0; c < candidates.length; c++) {
          var key = String(candidates[c]).toLowerCase();
          if (lowerMap[key] !== undefined) return lowerMap[key];
        }
        return -1;
      }
      var idxId = findCol(idKeys);
      var idxNama = findCol(namaKeys);
      var waCols = [];
      waKeys.forEach(function(wk) {
        var col = findCol([wk]);
        if (col !== -1 && waCols.indexOf(col) === -1) waCols.push(col);
      });
      if (waCols.length === 0) return;
      var rows = sh.getRange(2, 1, sh.getLastRow() - 1, hm.headers.length).getDisplayValues();
      for (var r = 0; r < rows.length; r++) {
        var row = rows[r];
        var idVal = idxId !== -1 ? row[idxId] : '';
        var namaVal = idxNama !== -1 ? row[idxNama] : '';
        for (var w = 0; w < waCols.length; w++) {
          var waVal = row[waCols[w]];
          if (waVal) registerEntry(waVal, idVal, namaVal);
        }
      }
    } catch (eScan) {
      Logger.log('buildRegisteredDaiWaDirectory_ scan ' + sheetName + ' error: ' + eScan);
    }
  }

  scanSheet('Akun', ['ID', 'id', 'ID_Dai'], ['Nama', 'Nama Lengkap', 'nama'], ['WA', 'WhatsApp', 'Nomor WA', 'No WA', 'No. WA', 'HP', 'Telp']);
  scanSheet('SDM', ['id', 'ID'], ['namaLengkap', 'Nama'], ['whatsapp', 'WA', 'wa']);
  scanSheet('Profil', ['ID', 'ID_Dai', 'id'], ['Nama', 'Nama_Lengkap', 'Nama Lengkap'], ['WA', 'WA_Aktif', 'WhatsApp', 'No_WA', 'Nomor_WA']);

  return { map: map, list: list };
}

function getKinerjaInitData_() {
  var props = PropertiesService.getScriptProperties();
  var ss = getSpreadsheet_();
  var bulanAktif = [];
  var allBulan = [];
  var amanahList = [];
  var config = {
    nama_tombol_sukses: 'Konfirmasi ke Lajnah Dai',
    link_tombol_sukses: getProp_('ADMIN_CS_WA_LINK', ''),
    pesan_tombol_lajnah: "Assalamu'alaikum warahmatullahi wabarakatuh.\n\nSaya *{nama}* ({id}), penempatan *{penempatan}*, mengonfirmasi telah mengirimkan Laporan Kinerja bulan *{bulan}* melalui portal SAPADAI.\n\nJazakumullahu khairan katsiran.",
    durasi_redirect: 0,
    nama_tombol_pimpinan: 'Konfirmasi ke Pimpinan',
    pimpinan_tampilkan_tombol: true,
    pimpinan_catatan_tambahan: '',
    rutinAktif: true,
    rutinTanggalMulai: 1,
    rutinJamMulai: '00:00',
    rutinTanggalSelesai: 5,
    rutinJamSelesai: '23:59',
    insidentilAktif: false,
    insidentilJudul: 'Jadwal Insidentil / Susulan',
    insidentilBuka: '',
    insidentilTutup: '',
    insidentilUserIds: [],
    akses_1: '',
    akses_2: '',
    jadwal: [],
    kategori_tantangan: [
      'Medan & Akses Wilayah',
      'Sarana & Fasilitas Dakwah',
      'Kultur & Pemahaman Masyarakat',
      'Pembinaan & SDM Lokal',
      'Ekonomi & Kesejahteraan',
      'Koordinasi Lembaga & Tokoh',
      'Kesehatan & Keluarga',
      'Lainnya'
    ],
    kategori_kisah: [
      'Hidayah & Mualaf',
      'Semangat Belajar Al-Qur\'an',
      'Perubahan Masyarakat & Pemuda',
      'Keteladanan & Pengorbanan',
      'Kepedulian Sosial & Umat',
      'Keajaiban Rezeki & Pertolongan Allah',
      'Sinergi Tokoh & Pemerintah',
      'Lainnya'
    ],
    min_uraian_chars: 50
  };

  var serverTimeIsoWita = Utilities.formatDate(new Date(), 'Asia/Makassar', "yyyy-MM-dd'T'HH:mm:ss'+08:00'");

  try {
    var settingsSheetMap = readAllSettingsSheetMap_();

    // 1. Baca Daftar Bulan dari Sheet 17_Pengaturan_Sistem -> fallback ScriptProperties -> fallback Sheet Bulan
    var sheetBulanJson = readSettingJsonFromSheet_('KINERJA_BULAN', settingsSheetMap);
    if (Array.isArray(sheetBulanJson) && sheetBulanJson.length > 0) {
      allBulan = sheetBulanJson;
    } else {
      var rawBulanProp = props.getProperty('KINERJA_BULAN_JSON');
      if (rawBulanProp) {
        try {
          var parsedB = JSON.parse(rawBulanProp);
          if (Array.isArray(parsedB)) allBulan = parsedB;
        } catch (eB) {}
      } else {
        var sheetBulan = ss.getSheetByName('Bulan');
        if (sheetBulan && sheetBulan.getLastRow() >= 2) {
          var hmB = getHeaderMap_(sheetBulan);
          var rowsB = sheetBulan.getRange(2, 1, sheetBulan.getLastRow() - 1, hmB.headers.length).getDisplayValues();
          var idxNama = colIdx_(hmB, 'nama_bulan');
          var idxStatus = colIdx_(hmB, 'status');
          if (idxNama >= 0) {
            for (var i = 0; i < rowsB.length; i++) {
              var nb = String(rowsB[i][idxNama] || '').trim();
              var st = idxStatus >= 0 ? String(rowsB[i][idxStatus] || '').trim() : 'Tidak Aktif';
              if (nb) allBulan.push({ nama_bulan: nb, status: st || 'Tidak Aktif' });
            }
          }
        }
      }
    }
    if (allBulan.length === 0) {
      allBulan = [{ nama_bulan: getDefaultCurrentBulanLabel_(), status: 'Aktif' }];
    }
    allBulan.forEach(function(b) {
      if (String(b.status || '').trim().toLowerCase() === 'aktif' && b.nama_bulan) {
        bulanAktif.push(String(b.nama_bulan).trim());
      }
    });

    // 2. Baca Daftar Amanah dari Sheet 13_Pengaturan -> fallback ScriptProperties -> fallback Sheet Amanah
    var sheetAmanahJson = readSettingJsonFromSheet_('KINERJA_AMANAH', settingsSheetMap);
    if (Array.isArray(sheetAmanahJson) && sheetAmanahJson.length > 0) {
      amanahList = sheetAmanahJson;
    } else {
      var rawAmanahProp = props.getProperty('KINERJA_AMANAH_JSON');
      if (rawAmanahProp) {
        try {
          var parsedA = JSON.parse(rawAmanahProp);
          if (Array.isArray(parsedA)) amanahList = parsedA;
        } catch (eA) {}
      } else {
        var sheetAmanah = ss.getSheetByName('Amanah');
        if (sheetAmanah && sheetAmanah.getLastRow() >= 2) {
          var hmA = getHeaderMap_(sheetAmanah);
          var rowsA = sheetAmanah.getRange(2, 1, sheetAmanah.getLastRow() - 1, hmA.headers.length).getDisplayValues();
          var idxAm = colIdx_(hmA, 'nama_amanah');
          if (idxAm >= 0) {
            for (var a = 0; a < rowsA.length; a++) {
              var am = String(rowsA[a][idxAm] || '').trim();
              if (am) amanahList.push(am);
            }
          }
        }
      }
    }
    if (amanahList.length === 0) {
      amanahList = ['Pengurus DPW / DPD', 'Pengurus MWC / MWRa', 'Guru / Pengajar', 'Lainnya'];
    }

    // 3. Baca Pengaturan Jadwal 1 & 2 dari Sheet 13_Pengaturan -> fallback ScriptProperties
    var sheetCfgJson = readSettingJsonFromSheet_('KINERJA_JADWAL_CONFIG', settingsSheetMap);
    var sheetInsIdsJson = readSettingJsonFromSheet_('KINERJA_INSIDENTIL_IDS', settingsSheetMap);
    if (sheetCfgJson && typeof sheetCfgJson === 'object') {
      config = Object.assign(config, sheetCfgJson);
      config.insidentilUserIds = Array.isArray(sheetInsIdsJson)
        ? sheetInsIdsJson
        : readChunkedPropIds_(props, 'KINERJA_INSIDENTIL_IDS');
    } else {
      var rawCfgProp = props.getProperty('KINERJA_CONFIG_JSON');
      if (rawCfgProp) {
        try {
          var parsedC = JSON.parse(rawCfgProp);
          if (parsedC && typeof parsedC === 'object') {
            config = Object.assign(config, parsedC);
          }
        } catch (eC) {}
        config.insidentilUserIds = Array.isArray(sheetInsIdsJson)
          ? sheetInsIdsJson
          : readChunkedPropIds_(props, 'KINERJA_INSIDENTIL_IDS');
      } else {
      var sheetPengaturan = ss.getSheetByName('Pengaturan');
      if (sheetPengaturan && sheetPengaturan.getLastRow() >= 2) {
        var hmP = getHeaderMap_(sheetPengaturan);
        var rowsP = sheetPengaturan.getRange(2, 1, sheetPengaturan.getLastRow() - 1, hmP.headers.length).getDisplayValues();
        var idxKey = colIdx_(hmP, 'nama_pengaturan');
        var idxVal = colIdx_(hmP, 'nilai');
        var tempJadwal = {};
        if (idxKey >= 0 && idxVal >= 0) {
          for (var p = 0; p < rowsP.length; p++) {
            var key = String(rowsP[p][idxKey] || '').trim();
            var val = String(rowsP[p][idxVal] || '').trim();
            if (!key) continue;
            if (key === 'nama_tombol_sukses') config.nama_tombol_sukses = val;
            else if (key === 'link_tombol_sukses') config.link_tombol_sukses = val;
            else if (key === 'durasi_redirect') config.durasi_redirect = parseInt(val, 10) || 0;
            else if (key === 'akses_1') config.akses_1 = val;
            else if (key === 'akses_2') config.akses_2 = val;
            else if (key.indexOf('jadwal_buka_') === 0) {
              var idB = key.split('_')[2];
              if (!tempJadwal[idB]) tempJadwal[idB] = {};
              tempJadwal[idB].buka = val;
            } else if (key.indexOf('jadwal_tutup_') === 0) {
              var idT = key.split('_')[2];
              if (!tempJadwal[idT]) tempJadwal[idT] = {};
              tempJadwal[idT].tutup = val;
            }
          }
        }
        Object.keys(tempJadwal).forEach(function(jid) {
          config.jadwal.push({
            id: parseInt(jid, 10) || 1,
            buka: tempJadwal[jid].buka || '',
            tutup: tempJadwal[jid].tutup || ''
          });
        });
        config.jadwal.sort(function(x, y) { return x.id - y.id; });
        if (config.akses_2) {
          config.insidentilUserIds = config.akses_2
            .split(',')
            .map(function(s) { return s.trim().toUpperCase(); })
            .filter(Boolean);
        }
      }
      }
    }

    // 4. Baca Pengaturan Kategori Tantangan, Kategori Kisah & Batas Karakter Uraian dari Sheet 13_Pengaturan
    var sheetKisahJson = readSettingJsonFromSheet_('KINERJA_KISAH_CONFIG', settingsSheetMap);
    var kisahObj = sheetKisahJson && typeof sheetKisahJson === 'object' ? sheetKisahJson : null;
    if (!kisahObj) {
      var rawKisahProp = props.getProperty('KINERJA_KISAH_CONFIG_JSON');
      if (rawKisahProp) {
        try {
          var parsedK = JSON.parse(rawKisahProp);
          if (parsedK && typeof parsedK === 'object') kisahObj = parsedK;
        } catch (eK) {}
      }
    }
    if (kisahObj) {
      if (Array.isArray(kisahObj.kategori_tantangan) && kisahObj.kategori_tantangan.length > 0) {
        config.kategori_tantangan = kisahObj.kategori_tantangan
          .map(function(s) { return String(s || '').trim(); })
          .filter(Boolean);
      }
      if (Array.isArray(kisahObj.kategori_kisah) && kisahObj.kategori_kisah.length > 0) {
        config.kategori_kisah = kisahObj.kategori_kisah
          .map(function(s) { return String(s || '').trim(); })
          .filter(Boolean);
      }
      if (kisahObj.min_uraian_chars !== undefined && kisahObj.min_uraian_chars !== null && kisahObj.min_uraian_chars !== '') {
        var parsedMin = parseInt(kisahObj.min_uraian_chars, 10);
        if (!isNaN(parsedMin) && parsedMin >= 0) {
          config.min_uraian_chars = parsedMin;
        }
      }
    }
  } catch (err) {
    Logger.log('getKinerjaInitData_ error: ' + err);
  }

  var registeredDaiWa = [];
  try {
    registeredDaiWa = buildRegisteredDaiWaDirectory_(ss).list;
  } catch (eWaDir) {
    Logger.log('getKinerjaInitData_ registeredDaiWa error: ' + eWaDir);
  }

  return {
    ok: true,
    bulan: bulanAktif,
    allBulan: allBulan,
    amanah: amanahList,
    config: config,
    registeredDaiWa: registeredDaiWa,
    serverTimeWita: serverTimeIsoWita,
    timestamp: nowWita_()
  };
}

function checkKinerjaBulan_(daiId, bulan) {
  var ss = getSpreadsheet_();
  try {
    var sheet = resolveSheet_(ss, 'Laporan');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, found: false, data: null, latest_karya: null, latest_karya_bulan: '' };
    }
    var hm = getHeaderMap_(sheet);
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
    var idxDai = colIdx_(hm, 'id_pengguna');
    var idxBulan = colIdx_(hm, 'bulan_laporan');
    if (idxDai < 0 || idxBulan < 0) {
      return { ok: true, found: false, data: null, latest_karya: null, latest_karya_bulan: '' };
    }

    var cleanDaiId = String(daiId || '').trim().toUpperCase();
    var cleanBulan = String(bulan || '').trim().toLowerCase();
    var userRows = [];

    for (var i = 0; i < values.length; i++) {
      if (String(values[i][idxDai] || '').trim().toUpperCase() !== cleanDaiId) continue;
      var obj = {};
      hm.headers.forEach(function(h, colIdx) {
        if (h) obj[h] = values[i][colIdx];
      });
      userRows.push({
        rowIdx: i,
        tsMs: parseKinerjaTimestampMs_(obj.timestamp),
        bulanLower: String(values[i][idxBulan] || '').trim().toLowerCase(),
        obj: obj
      });
    }

    // Urutkan dari yang paling terbaru secara kronologis (fallback indeks baris terbaru)
    userRows.sort(function(a, b) {
      if (b.tsMs !== a.tsMs) return b.tsMs - a.tsMs;
      return b.rowIdx - a.rowIdx;
    });

    var targetData = null;
    var latestKarya = null;
    var latestKaryaBulan = '';

    for (var u = 0; u < userRows.length; u++) {
      var item = userRows[u];
      if (!targetData && item.bulanLower === cleanBulan) {
        targetData = item.obj;
      }
      if (!latestKarya && hasAnyKaryaRincianValues_(item.obj)) {
        latestKarya = {
          a1_rincian: item.obj.a1_rincian || '-',
          a2_rincian: item.obj.a2_rincian || '-',
          a3_rincian: item.obj.a3_rincian || '-',
          a4_rincian: item.obj.a4_rincian || '-',
          a5_rincian: item.obj.a5_rincian || '-'
        };
        latestKaryaBulan = String(item.obj.bulan_laporan || '').trim();
      }
      if (targetData && latestKarya) break;
    }

    return {
      ok: true,
      found: !!targetData,
      data: targetData,
      latest_karya: latestKarya,
      latest_karya_bulan: latestKaryaBulan
    };
  } catch (err) {
    return { ok: false, error: err.message };
  }
}

function listKinerjaReports_(bulanFilter) {
  var ss = getSpreadsheet_();
  try {
    var sheet = resolveSheet_(ss, 'Laporan');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, reports: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length);
    var values = range.getDisplayValues();
    var rawValues = range.getValues();
    var bulanCol = hm.map.bulan_laporan;
    var filterKey = bulanFilter ? normalizeBulanCompare_(bulanFilter) : '';
    var list = [];

    for (var i = values.length - 1; i >= 0; i--) {
      var obj = {};
      hm.headers.forEach(function(h, colIdx) {
        if (h) obj[h] = cleanSheetText_(values[i][colIdx]);
      });
      var uid = cleanSheetText_(obj.id_pengguna || '').trim();
      if (!uid) continue;
      var rawBulanCell = bulanCol !== undefined ? rawValues[i][bulanCol] : null;
      var rowYm = normalizeBulanCompare_(obj.bulan_laporan, rawBulanCell, obj.kode_laporan || obj.id_laporan);
      if (filterKey && rowYm !== filterKey) {
        continue;
      }
      if (rowYm && /^\d{4}-\d{2}$/.test(rowYm)) {
        obj.bulan_laporan = formatYmToIndoBulan_(rowYm);
      }
      obj.gender = inferGenderFromId_(uid, '');
      list.push(obj);
    }

    return { ok: true, reports: list, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: err.message, reports: [] };
  }
}

function uploadPersetujuanImages_(filesBase64, daiId, namaDai, bulan, startIndex) {
  if (!filesBase64 || !filesBase64.length) return { ok: true, urls: [] };
  var urls = [];
  var offset = Number(startIndex || 0);
  try {
    var targetFolderId = getPersetujuanFolderId_();
    var drafFolderId = getDrafFolderId_();
    var targetFolder = DriveApp.getFolderById(targetFolderId);
    var drafFolder = null;
    if (drafFolderId) {
      try {
        drafFolder = DriveApp.getFolderById(drafFolderId);
      } catch (eDrafOpen) {
        Logger.log('uploadPersetujuanImages_ gagal buka folder Draf: ' + eDrafOpen);
      }
    }

    var safeBulan = String(bulan || 'Laporan').trim().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ');
    var safeId = String(daiId || 'DAI').trim().toUpperCase().replace(/[^A-Z0-9_-]/g, '');
    var safeNama = String(namaDai || '').trim().toUpperCase().replace(/[\\/:*?"<>|]+/g, ' ').replace(/\s+/g, ' ');
    var tsStamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');

    for (var i = 0; i < filesBase64.length; i++) {
      var fileObj = filesBase64[i];
      if (!fileObj || !fileObj.base64 || String(fileObj.base64).indexOf('base64,') === -1) continue;
      var rawB64 = String(fileObj.base64);
      var semiIdx = rawB64.indexOf(';');
      var contentType = (fileObj.mimeType && String(fileObj.mimeType).trim())
        ? String(fileObj.mimeType).trim()
        : (semiIdx > 5 ? rawB64.substring(5, semiIdx) : 'image/jpeg');
      var bytes = Utilities.base64Decode(rawB64.split(',')[1]);
      var ext = inferImageExt_(contentType, fileObj.name || '');
      var origCleanName = String(fileObj.name || ('lampiran_' + (i + 1) + ext)).replace(/[\\/:*?"<>|]/g, '_');

      // 1. Simpan berkas ASLI tanpa kompresi ke Folder Draf
      if (drafFolder) {
        try {
          var drafBlob = Utilities.newBlob(bytes, contentType, tsStamp + '_' + safeId + '_' + origCleanName);
          drafFolder.createFile(drafBlob);
        } catch (eDrafSave) {
          Logger.log('uploadPersetujuanImages_ Draf save error: ' + eDrafSave);
        }
      }

      // 2. Simpan salinan terformat rapi ke Folder Persetujuan Pimpinan
      var seqNo = offset + i + 1;
      var formattedName = 'PERSETUJUAN - ' + safeBulan + ' - ' + safeId + (safeNama ? (' - ' + safeNama) : '') + ' - ' + seqNo + ext;
      var formattedBlob = Utilities.newBlob(bytes, contentType, formattedName);
      var file = targetFolder.createFile(formattedBlob);
      try {
        file.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
      } catch (eShare) {}
      urls.push('https://drive.google.com/uc?export=view&id=' + file.getId());
    }
    return { ok: true, urls: urls };
  } catch (err) {
    Logger.log('uploadPersetujuanImages_ error: ' + err.toString());
    return { ok: false, urls: urls, error: err.message || String(err) };
  }
}

function buildRowByHeadersPreserveFormulas_(headers, rowMap, existingValues, existingFormulas) {
  return headers.map(function(h, idx) {
    if (Object.prototype.hasOwnProperty.call(rowMap, h)) {
      return rowMap[h];
    }
    if (existingFormulas && existingFormulas[idx]) {
      return existingFormulas[idx];
    }
    return existingValues && existingValues[idx] !== undefined ? existingValues[idx] : '';
  });
}

function saveKinerjaLaporan_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var sheetLaporan = ensureSheetWithHeaders_(ss, 'Laporan', SAPADAI_SHEETS.Laporan);
    var sheetRiwayat = ensureSheetWithHeaders_(ss, 'Riwayat_Laporan', SAPADAI_SHEETS.Riwayat_Laporan);

    var hmRiwayat = getHeaderMap_(sheetRiwayat);
    var hmLaporan = getHeaderMap_(sheetLaporan);

    var timestamp = Utilities.formatDate(new Date(), 'Asia/Makassar', 'd/M/yyyy HH:mm:ss');
    var daiId = String(payload.id_pengguna || '').trim();
    var bulanLaporan = String(payload.bulan_laporan || '').trim();
    if (!daiId || !bulanLaporan) {
      return { ok: false, error: 'ID Pengguna dan Bulan Laporan wajib diisi.' };
    }

    // Validasi server-side: hanya Dai/Daiyah berstatus Aktif yang boleh mengirim/mengedit laporan (kecuali Super Admin/Admin)
    var daiIdUpper = daiId.toUpperCase();
    var actorRoleLap = String((payload && payload.actorRole) || '').trim().toLowerCase();
    var isManagerLap =
      daiIdUpper === SUPER_ADMIN_PRIMARY_ID ||
      actorRoleLap === 'super_admin' ||
      actorRoleLap === 'admin' ||
      actorRoleLap === 'admin_muslimah';
    if (!isManagerLap) {
      var akunStatusVal = '';
      var akunSheetCheck = resolveSheet_(ss, 'Akun');
      if (akunSheetCheck && akunSheetCheck.getLastRow() >= 2) {
        var hmAkCheck = getHeaderMap_(akunSheetCheck);
        var idxIdAk = colIdx_(hmAkCheck, 'ID');
        var idxStAk = colIdx_(hmAkCheck, 'Status');
        if (idxIdAk >= 0 && idxStAk >= 0) {
          var rowsAkCheck = akunSheetCheck.getRange(2, 1, akunSheetCheck.getLastRow() - 1, hmAkCheck.headers.length).getDisplayValues();
          for (var ak = 0; ak < rowsAkCheck.length; ak++) {
            if (cleanSheetText_(rowsAkCheck[ak][idxIdAk]).toUpperCase() === daiIdUpper) {
              akunStatusVal = String(rowsAkCheck[ak][idxStAk] || '').trim();
              break;
            }
          }
        }
      }
      var lapActiveCheck = isDaiActiveForAuth_(daiIdUpper, akunStatusVal, actorRoleLap);
      if (!lapActiveCheck.active) {
        return {
          ok: false,
          error: 'Status akun Anda saat ini tidak aktif (' + lapActiveCheck.status + '). Pengisian/edit Laporan Kinerja dinonaktifkan. Silakan hubungi Lajnah Dai.'
        };
      }
    }

    // Validasi server-side Karya Unggulan: tolak jika ada nomor WA yang terdaftar sebagai Dai/Daiyah Utusan
    var daiWaDir = buildRegisteredDaiWaDirectory_(ss);
    var karyaFieldsCheck = [
      { key: 'a1_rincian', label: 'Pengajar Al-Quran' },
      { key: 'a2_rincian', label: 'Murabbi / Pra Murabbi' },
      { key: 'a3_rincian', label: 'Pengurus / Pra Pengurus' },
      { key: 'a4_rincian', label: 'Camaba STIBA' },
      { key: 'a5_rincian', label: 'Camaba Sekolah Dai' }
    ];
    for (var kf = 0; kf < karyaFieldsCheck.length; kf++) {
      var rawKarya = String(payload[karyaFieldsCheck[kf].key] || '').trim();
      if (!rawKarya || rawKarya === '-') continue;
      var karyaLines = rawKarya.split(/\r?\n/);
      for (var kl = 0; kl < karyaLines.length; kl++) {
        var line = String(karyaLines[kl] || '').trim();
        if (!line || line === '-') continue;
        var sepMatch = line.match(/^(.*)\s+[-–—]\s+([^\s-–—]+)$/);
        var rawWaPart = sepMatch ? sepMatch[2] : (line.split(/\s+[-–—]\s+/).pop() || '');
        var waNorm = normalizeKinerjaWaDigits_(rawWaPart);
        if (waNorm && waNorm.length >= 9 && daiWaDir.map[waNorm]) {
          var hitDai = daiWaDir.map[waNorm];
          return {
            ok: false,
            error:
              'Pengisian ditolak: Nomor WA ' +
              waNorm +
              ' pada Karya Unggulan (' +
              karyaFieldsCheck[kf].label +
              ', baris #' +
              (kl + 1) +
              ') terdaftar sebagai Dai/Daiyah Utusan (' +
              hitDai.nama +
              (hitDai.id ? ' / ' + hitDai.id : '') +
              '). Karya Unggulan tidak boleh memasukkan sesama Dai Utusan.'
          };
        }
      }
    }

    var existingUrlList = String(payload.existing_file_urls || '')
      .split(/\r?\n/)
      .map(function(u) { return u.trim(); })
      .filter(function(u) { return u.indexOf('http') === 0; });

    var incomingFiles = Array.isArray(payload.files) ? payload.files : [];
    var uploadRes = uploadPersetujuanImages_(
      incomingFiles,
      daiId,
      String(payload.nama_dai || ''),
      bulanLaporan,
      existingUrlList.length
    );

    if (incomingFiles.length > 0 && !uploadRes.ok) {
      return {
        ok: false,
        error: 'Gagal menyimpan foto persetujuan. Pastikan izin penyimpanan sudah aktif (' + (uploadRes.error || 'upload error') + ').'
      };
    }

    var mergedUrls = existingUrlList.slice();
    (uploadRes.urls || []).forEach(function(u) {
      if (u && mergedUrls.indexOf(u) === -1) mergedUrls.push(u);
    });
    var fileUrls = mergedUrls.join('\n');

    var kodeLaporan = bulanLaporan + ' - ' + daiId;
    var kodeLaporanLower = kodeLaporan.trim().toLowerCase();

    var yyyymm = getBulanFormatYYYYMM_(bulanLaporan);
    var counterRiwayat = 0;
    if (sheetRiwayat.getLastRow() >= 2) {
      var idxKodeR = colIdx_(hmRiwayat, 'kode_laporan');
      if (idxKodeR >= 0) {
        var dataRiwayat = sheetRiwayat.getRange(2, 1, sheetRiwayat.getLastRow() - 1, hmRiwayat.headers.length).getDisplayValues();
        for (var r = 0; r < dataRiwayat.length; r++) {
          if (String(dataRiwayat[r][idxKodeR] || '').trim().toLowerCase() === kodeLaporanLower) {
            counterRiwayat++;
          }
        }
      }
    }

    var urutan = String(counterRiwayat + 1);
    while (urutan.length < 2) urutan = '0' + urutan;
    var idLaporanDynamic = 'LAP-' + yyyymm + '-' + daiId + '-' + urutan;

    var rowMap = {
      timestamp: timestamp,
      kode_laporan: kodeLaporan,
      id_laporan: idLaporanDynamic,
      bulan_laporan: "'" + bulanLaporan.replace(/^'+/, ''),
      id_pengguna: daiId,
      nama_dai: String(payload.nama_dai || ''),
      amanah: String(payload.amanah || ''),
      upload_persetujuan: fileUrls,
      a1_jml: payload.a1_jml !== undefined ? payload.a1_jml : 0,
      a1_rincian: String(payload.a1_rincian || '-'),
      a2_jml: payload.a2_jml !== undefined ? payload.a2_jml : 0,
      a2_rincian: String(payload.a2_rincian || '-'),
      a3_jml: payload.a3_jml !== undefined ? payload.a3_jml : 0,
      a3_rincian: String(payload.a3_rincian || '-'),
      a4_jml: payload.a4_jml !== undefined ? payload.a4_jml : 0,
      a4_rincian: String(payload.a4_rincian || '-'),
      a5_jml: payload.a5_jml !== undefined ? payload.a5_jml : 0,
      a5_rincian: String(payload.a5_rincian || '-'),
      waktu_berkantor_jam: payload.waktu_berkantor_jam !== undefined ? payload.waktu_berkantor_jam : 0,
      sharing_dai_jml: payload.sharing_dai_jml !== undefined ? payload.sharing_dai_jml : 0,
      sharing_dai_rincian: String(payload.sharing_dai_rincian || '-'),
      c1_halaqah: payload.c1_halaqah !== undefined ? payload.c1_halaqah : 0,
      c1_peserta: payload.c1_peserta !== undefined ? payload.c1_peserta : 0,
      c1_aktif: payload.c1_aktif !== undefined ? payload.c1_aktif : 0,
      c2_dirosa_halaqah: payload.c2_dirosa_halaqah !== undefined ? payload.c2_dirosa_halaqah : 0,
      c2_dirosa_peserta: payload.c2_dirosa_peserta !== undefined ? payload.c2_dirosa_peserta : 0,
      c2_dirosa_aktif: payload.c2_dirosa_aktif !== undefined ? payload.c2_dirosa_aktif : 0,
      c2_tahsin_halaqah: payload.c2_tahsin_halaqah !== undefined ? payload.c2_tahsin_halaqah : 0,
      c2_tahsin_peserta: payload.c2_tahsin_peserta !== undefined ? payload.c2_tahsin_peserta : 0,
      c2_tahsin_aktif: payload.c2_tahsin_aktif !== undefined ? payload.c2_tahsin_aktif : 0,
      c2_total_halaqah: payload.c2_total_halaqah !== undefined ? payload.c2_total_halaqah : 0,
      c2_total_peserta: payload.c2_total_peserta !== undefined ? payload.c2_total_peserta : 0,
      c2_total_aktif: payload.c2_total_aktif !== undefined ? payload.c2_total_aktif : 0,
      khotbah_jumat: payload.khotbah_jumat !== undefined ? payload.khotbah_jumat : 0,
      taklim_tablig: payload.taklim_tablig !== undefined ? payload.taklim_tablig : 0,
      silaturahmi_internal_jml: payload.silaturahmi_internal_jml !== undefined ? payload.silaturahmi_internal_jml : 0,
      silaturahmi_internal_rincian: String(payload.silaturahmi_internal_rincian || '-'),
      silaturahmi_eksternal_jml: payload.silaturahmi_eksternal_jml !== undefined ? payload.silaturahmi_eksternal_jml : 0,
      silaturahmi_eksternal_rincian: String(payload.silaturahmi_eksternal_rincian || '-'),
      kegiatan_lainnya: String(payload.kegiatan_lainnya || ''),
      marhalah: String(payload.marhalah || ''),
      nama_murabbi: String(payload.nama_murabbi || ''),
      wa_murabbi: asSheetTextPhone_(payload.wa_murabbi || ''),
      ketidakhadiran_tarbiyah: payload.ketidakhadiran_tarbiyah !== undefined ? payload.ketidakhadiran_tarbiyah : 0,
      nama_pimpinan: String(payload.nama_pimpinan || ''),
      jabatan_pimpinan: String(payload.jabatan_pimpinan || ''),
      wa_pimpinan: asSheetTextPhone_(payload.wa_pimpinan || ''),
      c1_rincian: String(payload.c1_rincian || '-'),
      c2_rincian: String(payload.c2_rincian || '-'),
      evaluasi_pribadi: String(payload.evaluasi_pribadi || '').trim(),
      tantangan_kategori: String(payload.tantangan_kategori || '').trim(),
      tantangan_judul: String(payload.tantangan_judul || '').trim(),
      tantangan_uraian: String(payload.tantangan_uraian || '').trim(),
      kisah_kategori: String(payload.kisah_kategori || '').trim(),
      kisah_judul: String(payload.kisah_judul || '').trim(),
      kisah_uraian: String(payload.kisah_uraian || '').trim()
    };

    // 1. Selalu catat ke Riwayat_Laporan (append-only)
    var rowDataRiwayat = buildRowByHeadersPreserveFormulas_(hmRiwayat.headers, rowMap, null, null);
    sheetRiwayat.appendRow(rowDataRiwayat);

    // 2. Upsert bebas duplikat ke Sheet Laporan (jaga formula kolom tambahan jika ada)
    var isUpdate = false;
    var rbOldLaporanRow = null;
    if (sheetLaporan.getLastRow() >= 2) {
      var idxKodeL = colIdx_(hmLaporan, 'kode_laporan');
      if (idxKodeL >= 0) {
        var rangeLaporan = sheetLaporan.getRange(2, 1, sheetLaporan.getLastRow() - 1, hmLaporan.headers.length);
        var dataLaporan = rangeLaporan.getValues();
        var formulasLaporan = rangeLaporan.getFormulas();

        for (var i = 0; i < dataLaporan.length; i++) {
          if (String(dataLaporan[i][idxKodeL] || '').trim().toLowerCase() === kodeLaporanLower) {
            rbOldLaporanRow = {
              key: kodeLaporan,
              headers: hmLaporan.headers.slice(),
              row: serializeRowForRollback_(dataLaporan[i])
            };
            var rowDataLaporan = buildRowByHeadersPreserveFormulas_(
              hmLaporan.headers, rowMap, dataLaporan[i], formulasLaporan[i]
            );
            sheetLaporan.getRange(i + 2, 1, 1, rowDataLaporan.length).setValues([rowDataLaporan]);
            isUpdate = true;
            break;
          }
        }
      }
    }

    if (!isUpdate) {
      var newRowLaporan = buildRowByHeadersPreserveFormulas_(hmLaporan.headers, rowMap, null, null);
      sheetLaporan.appendRow(newRowLaporan);
    }

    logActivity_({
      actorId: daiId,
      actorName: String(payload.nama_dai || daiId),
      actorRole: 'user',
      module: 'Laporan Kinerja',
      action: isUpdate ? 'EDIT' : 'TAMBAH',
      targetId: idLaporanDynamic,
      summary: (isUpdate ? 'Perbarui' : 'Kirim') + ' Laporan Kinerja ' + bulanLaporan + ' (' + daiId + ')',
      status: 'BERHASIL'
    });

    recordRollbackBatch_(ss, {
      actorId: String(payload.actorId || daiId),
      actorName: String(payload.actorName || payload.nama_dai || daiId),
      actorRole: String(payload.actorRole || 'user'),
      module: 'Laporan Kinerja',
      operationType: 'PENCATATAN',
      actionLabel: isUpdate ? 'Perbarui Laporan Kinerja' : 'Kirim Laporan Kinerja',
      summary: (isUpdate ? 'Perbarui ' : 'Kirim ') + 'Laporan Kinerja ' + bulanLaporan + ' · ' + String(payload.nama_dai || daiId),
      totalCount: 1,
      addedCount: isUpdate ? 0 : 1,
      updatedCount: isUpdate ? 1 : 0,
      rollbackPayload: {
        version: 1,
        previewSamples: [String(payload.nama_dai || daiId) + ' (' + daiId + ') · ' + bulanLaporan],
        ops: [
          {
            type: 'sheet_rows',
            sheetKey: 'Laporan',
            keyCol: 'kode_laporan',
            caseInsensitive: true,
            insertedKeys: isUpdate ? [] : [kodeLaporan],
            previousRows: rbOldLaporanRow ? [rbOldLaporanRow] : []
          },
          {
            type: 'sheet_rows',
            sheetKey: 'Riwayat_Laporan',
            keyCol: 'id_laporan',
            caseInsensitive: false,
            insertedKeys: [],
            previousRows: [],
            deleteExactMatches: [{ cols: { id_laporan: idLaporanDynamic, id_pengguna: daiId } }]
          }
        ]
      }
    });

    return {
      ok: true,
      id_laporan: idLaporanDynamic,
      upload_persetujuan: fileUrls,
      record: Object.assign({}, rowMap, {
        bulan_laporan: bulanLaporan,
        wa_murabbi: cleanSheetText_(rowMap.wa_murabbi),
        wa_pimpinan: cleanSheetText_(rowMap.wa_pimpinan),
        gender: inferGenderFromId_(daiId, '')
      }),
      message: 'Laporan bulan ' + bulanLaporan + ' berhasil disimpan.'
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan laporan: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveKinerjaConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var props = PropertiesService.getScriptProperties();
    var currentInit = getKinerjaInitData_();
    var scopeGender = String(payload.scopeGender || 'ALL').trim().toUpperCase();

    // Mode Admin / Admin Muslimah: dapat membuka/mengatur Jadwal 2 (Insidentil) & memilih Dai/Daiyah Aktif sesuai gendernya
    if (scopeGender === 'L' || scopeGender === 'P') {
      var existingIds = Array.isArray(currentInit.config && currentInit.config.insidentilUserIds)
        ? currentInit.config.insidentilUserIds
        : [];
      var keptOtherGender = existingIds.filter(function(uid) {
        return inferGenderFromId_(uid, 'L') !== scopeGender;
      });
      var incomingIds = Array.isArray(payload.insidentilUserIds) ? payload.insidentilUserIds : [];
      var mergedIds = keptOtherGender.concat(incomingIds.filter(function(uid) {
        return inferGenderFromId_(uid, scopeGender) === scopeGender;
      }));
      writeChunkedPropIds_(props, 'KINERJA_INSIDENTIL_IDS', mergedIds);

      var cfgToKeep = Object.assign({}, currentInit.config || {});
      if (payload.config && typeof payload.config === 'object') {
        if (payload.config.insidentilAktif !== undefined) {
          cfgToKeep.insidentilAktif = Boolean(payload.config.insidentilAktif);
        }
        if (payload.config.insidentilJudul !== undefined) {
          cfgToKeep.insidentilJudul = String(payload.config.insidentilJudul || 'Jadwal Insidentil / Susulan');
        }
        if (payload.config.insidentilBuka !== undefined) {
          cfgToKeep.insidentilBuka = String(payload.config.insidentilBuka || '');
        }
        if (payload.config.insidentilTutup !== undefined) {
          cfgToKeep.insidentilTutup = String(payload.config.insidentilTutup || '');
        }
      }
      delete cfgToKeep.insidentilUserIds;
      try { props.setProperty('KINERJA_CONFIG_JSON', JSON.stringify(cfgToKeep)); } catch (eKp) {}

      var nowAdm = nowWita_();
      var actorAdm = String(payload.actorName || 'Admin');
      upsertSettingRowsToSheet_([
        {
          kode: 'KINERJA_JADWAL_CONFIG',
          menu: 'Laporan Kinerja',
          nama_pengaturan: 'Jadwal Rutin, Jadwal Insidentil & Tombol Konfirmasi',
          ringkasan_nilai: 'Rutin: ' + (cfgToKeep.rutinAktif !== false ? ('Aktif tgl ' + (cfgToKeep.rutinTanggalMulai || 1) + '–' + (cfgToKeep.rutinTanggalSelesai || 5)) : 'Nonaktif') +
            ' | Insidentil: ' + (cfgToKeep.insidentilAktif ? 'Dibuka' : 'Ditutup'),
          nilai_json: JSON.stringify(cfgToKeep),
          diperbarui_pada: nowAdm,
          diperbarui_oleh: actorAdm
        },
        {
          kode: 'KINERJA_INSIDENTIL_IDS',
          menu: 'Laporan Kinerja',
          nama_pengaturan: 'Daftar ID Dai/Daiyah Jadwal Insidentil',
          ringkasan_nilai: mergedIds.length + ' Dai/Daiyah terdaftar di jadwal insidentil',
          nilai_json: JSON.stringify(mergedIds),
          diperbarui_pada: nowAdm,
          diperbarui_oleh: actorAdm
        }
      ]);

      logActivity_({
        actorId: String(payload.actorId || 'ADMIN'),
        actorName: actorAdm,
        actorRole: scopeGender === 'P' ? 'admin_muslimah' : 'admin',
        module: 'Laporan Kinerja',
        action: 'EDIT',
        targetId: 'JADWAL_INSIDENTIL_' + scopeGender,
        summary: 'Perbarui Jadwal Insidentil (' + (cfgToKeep.insidentilAktif ? 'Dibuka' : 'Nonaktif') + ', ' + (scopeGender === 'P' ? 'Daiyah' : 'Dai') + ': ' + incomingIds.length + ' orang)',
        status: 'BERHASIL'
      });

      return getKinerjaInitData_();
    }

    // Mode Super Admin: simpan Bulan, Amanah, dan seluruh Config Jadwal 1 & 2 ke Sheet 17_Pengaturan_Sistem + ScriptProperties
    var nowSa = nowWita_();
    var actorSa = String(payload.actorName || 'Super Admin');
    var sheetEntries = [];

    if (Array.isArray(payload.allBulan)) {
      var cleanBulan = [];
      payload.allBulan.forEach(function(item) {
        var nb = String(item && item.nama_bulan || '').trim();
        if (nb) {
          cleanBulan.push({
            nama_bulan: nb,
            status: String(item.status || 'Tidak Aktif').trim()
          });
        }
      });
      try { props.setProperty('KINERJA_BULAN_JSON', JSON.stringify(cleanBulan)); } catch (eB1) {}
      sheetEntries.push({
        kode: 'KINERJA_BULAN',
        menu: 'Laporan Kinerja',
        nama_pengaturan: 'Daftar Bulan Laporan & Status Aktif',
        ringkasan_nilai: cleanBulan.length + ' bulan (' + cleanBulan.filter(function(b) { return String(b.status || '').toLowerCase() === 'aktif'; }).map(function(b) { return b.nama_bulan; }).join(', ') + ')',
        nilai_json: JSON.stringify(cleanBulan),
        diperbarui_pada: nowSa,
        diperbarui_oleh: actorSa
      });
    }

    if (Array.isArray(payload.amanah)) {
      var cleanAmanah = [];
      payload.amanah.forEach(function(am) {
        var s = String(am || '').trim();
        if (s && cleanAmanah.indexOf(s) === -1) cleanAmanah.push(s);
      });
      try { props.setProperty('KINERJA_AMANAH_JSON', JSON.stringify(cleanAmanah)); } catch (eA1) {}
      sheetEntries.push({
        kode: 'KINERJA_AMANAH',
        menu: 'Laporan Kinerja',
        nama_pengaturan: 'Daftar Pilihan Amanah Laporan Kinerja',
        ringkasan_nilai: cleanAmanah.length + ' amanah — ' + cleanAmanah.slice(0, 8).join(', ') + (cleanAmanah.length > 8 ? ', ...' : ''),
        nilai_json: JSON.stringify(cleanAmanah),
        diperbarui_pada: nowSa,
        diperbarui_oleh: actorSa
      });
    }

    if (payload.config && typeof payload.config === 'object') {
      var cfg = Object.assign({}, currentInit.config || {}, payload.config);
      var idsToSave = Array.isArray(cfg.insidentilUserIds)
        ? cfg.insidentilUserIds
        : (currentInit.config && currentInit.config.insidentilUserIds) || [];
      try { writeChunkedPropIds_(props, 'KINERJA_INSIDENTIL_IDS', idsToSave); } catch (eId1) {}

      var cfgWithoutIds = Object.assign({}, cfg);
      delete cfgWithoutIds.insidentilUserIds;
      try { props.setProperty('KINERJA_CONFIG_JSON', JSON.stringify(cfgWithoutIds)); } catch (eC1) {}

      sheetEntries.push({
        kode: 'KINERJA_JADWAL_CONFIG',
        menu: 'Laporan Kinerja',
        nama_pengaturan: 'Jadwal Rutin, Jadwal Insidentil & Tombol Konfirmasi',
        ringkasan_nilai: 'Rutin: ' + (cfgWithoutIds.rutinAktif !== false ? ('Aktif tgl ' + (cfgWithoutIds.rutinTanggalMulai || 1) + '–' + (cfgWithoutIds.rutinTanggalSelesai || 5)) : 'Nonaktif') +
          ' | Insidentil: ' + (cfgWithoutIds.insidentilAktif ? 'Dibuka' : 'Ditutup'),
        nilai_json: JSON.stringify(cfgWithoutIds),
        diperbarui_pada: nowSa,
        diperbarui_oleh: actorSa
      });
      sheetEntries.push({
        kode: 'KINERJA_INSIDENTIL_IDS',
        menu: 'Laporan Kinerja',
        nama_pengaturan: 'Daftar ID Dai/Daiyah Jadwal Insidentil',
        ringkasan_nilai: idsToSave.length + ' Dai/Daiyah terdaftar di jadwal insidentil',
        nilai_json: JSON.stringify(idsToSave),
        diperbarui_pada: nowSa,
        diperbarui_oleh: actorSa
      });

      if (
        Array.isArray(payload.config.kategori_tantangan) ||
        Array.isArray(payload.config.kategori_kisah) ||
        payload.config.min_uraian_chars !== undefined
      ) {
        var cleanTantangan = Array.isArray(cfg.kategori_tantangan)
          ? cfg.kategori_tantangan.map(function(x) { return String(x || '').trim(); }).filter(Boolean)
          : [];
        var cleanKisah = Array.isArray(cfg.kategori_kisah)
          ? cfg.kategori_kisah.map(function(x) { return String(x || '').trim(); }).filter(Boolean)
          : [];
        var minCharsNum = parseInt(cfg.min_uraian_chars, 10);
        if (isNaN(minCharsNum) || minCharsNum < 0) minCharsNum = 50;
        var kisahPayloadObj = {
          kategori_tantangan: cleanTantangan,
          kategori_kisah: cleanKisah,
          min_uraian_chars: minCharsNum
        };
        try { props.setProperty('KINERJA_KISAH_CONFIG_JSON', JSON.stringify(kisahPayloadObj)); } catch (eK1) {}
        sheetEntries.push({
          kode: 'KINERJA_KISAH_CONFIG',
          menu: 'Kisah / Cerita & Laporan Kinerja',
          nama_pengaturan: 'Kategori Tantangan Dakwah, Kategori Kisah Inspiratif & Minimal Karakter Uraian',
          ringkasan_nilai: cleanTantangan.length + ' kat. tantangan | ' + cleanKisah.length + ' kat. kisah | Min. ' + minCharsNum + ' karakter',
          nilai_json: JSON.stringify(kisahPayloadObj),
          diperbarui_pada: nowSa,
          diperbarui_oleh: actorSa
        });
      }
    }

    if (sheetEntries.length > 0) {
      upsertSettingRowsToSheet_(sheetEntries);
    }

    logActivity_({
      actorId: String(payload.actorId || 'SUPER_ADMIN'),
      actorName: actorSa,
      actorRole: 'super_admin',
      module: 'Laporan Kinerja',
      action: 'EDIT',
      targetId: 'KINERJA_CONFIG',
      summary: 'Perbarui pengaturan Jadwal Rutin, Jadwal Insidentil, Amanah & Bulan Laporan Kinerja',
      status: 'BERHASIL'
    });

    return getKinerjaInitData_();
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan laporan: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PENGATURAN BOBOT INDIKATOR KINERJA (0-100), 4 LEVEL & NOMINAL KARYA UNGGULAN
   ============================================================================ */

function getDefaultKafalahTariffConfig_() {
  return {
    kafalahPokokRp: 1000000,
    tunjanganKinerjaPerPoinRp: 10000,
    tunjanganIstriRp: 100000,
    tunjanganAnakRp: 75000,
    batasMaksimalKafalahRp: 3500000,
    showRincianKafalahToDai: false,
    requireVerifiedForNilaiAndKafalah: false,
    tunjanganAmanah: {},
    tunjanganWilayah: {}
  };
}

function sanitizeNominalMap_(raw) {
  var result = {};
  if (!raw || typeof raw !== 'object') return result;
  Object.keys(raw).forEach(function(k) {
    var cleanKey = String(k || '').trim();
    if (!cleanKey) return;
    var val = Math.max(0, Math.round(Number(raw[k]) || 0));
    if (val > 0) {
      result[cleanKey] = val;
    }
  });
  return result;
}

function parseBooleanFlag_(val, fallback) {
  if (typeof val === 'boolean') return val;
  if (val === 1 || val === '1') return true;
  if (val === 0 || val === '0') return false;
  if (typeof val === 'string') {
    var lower = val.trim().toLowerCase();
    if (lower === 'true' || lower === 'ya' || lower === 'aktif') return true;
    if (lower === 'false' || lower === 'tidak' || lower === 'nonaktif') return false;
  }
  return Boolean(fallback);
}

function normalizeKafalahTariffConfig_(raw, fallbackBase) {
  var def = fallbackBase ? Object.assign({}, getDefaultKafalahTariffConfig_(), fallbackBase) : getDefaultKafalahTariffConfig_();
  if (!raw || typeof raw !== 'object') {
    return {
      kafalahPokokRp: def.kafalahPokokRp,
      tunjanganKinerjaPerPoinRp: def.tunjanganKinerjaPerPoinRp,
      tunjanganIstriRp: def.tunjanganIstriRp,
      tunjanganAnakRp: def.tunjanganAnakRp,
      batasMaksimalKafalahRp: def.batasMaksimalKafalahRp,
      showRincianKafalahToDai: Boolean(def.showRincianKafalahToDai),
      requireVerifiedForNilaiAndKafalah: Boolean(def.requireVerifiedForNilaiAndKafalah),
      tunjanganAmanah: sanitizeNominalMap_(def.tunjanganAmanah),
      tunjanganWilayah: sanitizeNominalMap_(def.tunjanganWilayah)
    };
  }
  return {
    kafalahPokokRp: (raw.kafalahPokokRp !== undefined && isFinite(Number(raw.kafalahPokokRp)))
      ? Math.max(0, Math.round(Number(raw.kafalahPokokRp)))
      : def.kafalahPokokRp,
    tunjanganKinerjaPerPoinRp: (raw.tunjanganKinerjaPerPoinRp !== undefined && isFinite(Number(raw.tunjanganKinerjaPerPoinRp)))
      ? Math.max(0, Math.round(Number(raw.tunjanganKinerjaPerPoinRp)))
      : def.tunjanganKinerjaPerPoinRp,
    tunjanganIstriRp: (raw.tunjanganIstriRp !== undefined && isFinite(Number(raw.tunjanganIstriRp)))
      ? Math.max(0, Math.round(Number(raw.tunjanganIstriRp)))
      : def.tunjanganIstriRp,
    tunjanganAnakRp: (raw.tunjanganAnakRp !== undefined && isFinite(Number(raw.tunjanganAnakRp)))
      ? Math.max(0, Math.round(Number(raw.tunjanganAnakRp)))
      : def.tunjanganAnakRp,
    batasMaksimalKafalahRp: (raw.batasMaksimalKafalahRp !== undefined && isFinite(Number(raw.batasMaksimalKafalahRp)))
      ? Math.max(0, Math.round(Number(raw.batasMaksimalKafalahRp)))
      : def.batasMaksimalKafalahRp,
    showRincianKafalahToDai: (raw.showRincianKafalahToDai !== undefined)
      ? parseBooleanFlag_(raw.showRincianKafalahToDai, def.showRincianKafalahToDai)
      : Boolean(def.showRincianKafalahToDai),
    requireVerifiedForNilaiAndKafalah: (raw.requireVerifiedForNilaiAndKafalah !== undefined)
      ? parseBooleanFlag_(raw.requireVerifiedForNilaiAndKafalah, def.requireVerifiedForNilaiAndKafalah)
      : Boolean(def.requireVerifiedForNilaiAndKafalah),
    tunjanganAmanah: (raw.tunjanganAmanah && typeof raw.tunjanganAmanah === 'object')
      ? sanitizeNominalMap_(raw.tunjanganAmanah)
      : sanitizeNominalMap_(def.tunjanganAmanah),
    tunjanganWilayah: (raw.tunjanganWilayah && typeof raw.tunjanganWilayah === 'object')
      ? sanitizeNominalMap_(raw.tunjanganWilayah)
      : sanitizeNominalMap_(def.tunjanganWilayah)
  };
}

function getDefaultKinerjaScoringConfig_() {
  return {
    indicators: [
      { key: 'waktu_berkantor_jam', label: 'Berkantor', satuan: 'Jam', target: 108, prioritas: 5, aktif: true, berlakuUntuk: 'semua' },
      { key: 'c1_halaqah', label: 'Halakah Tarbiah', satuan: 'Halaqah', target: 4, prioritas: 8, aktif: true, berlakuUntuk: 'semua' },
      { key: 'c1_aktif', label: 'Peserta Halakah Tarbiah Aktif', satuan: 'Orang', target: 40, prioritas: 8, aktif: true, berlakuUntuk: 'semua' },
      { key: 'c2_total_halaqah', label: "Halakah Qur'an", satuan: 'Halaqah', target: 3, prioritas: 3, aktif: true, berlakuUntuk: 'semua' },
      { key: 'c2_total_aktif', label: "Peserta Halakah Qur'an Aktif", satuan: 'Orang', target: 30, prioritas: 3, aktif: true, berlakuUntuk: 'semua' },
      { key: 'khotbah_jumat', label: 'Khotbah Jumat', satuan: 'Kali', target: 3, prioritas: 2, aktif: true, berlakuUntuk: 'semua' },
      { key: 'taklim_tablig', label: 'Dakwah Umum', satuan: 'Kali', target: 4, prioritas: 4, aktif: true, berlakuUntuk: 'semua' },
      { key: 'silaturahmi_eksternal_jml', label: 'Silaturahmi Eksternal', satuan: 'Kali', target: 4, prioritas: 2, aktif: true, berlakuUntuk: 'semua' },
      { key: 'sharing_dai_jml', label: 'Sharing Sesama Dai', satuan: 'Kali', target: 2, prioritas: 0, aktif: false, berlakuUntuk: 'semua' },
      { key: 'c1_peserta', label: 'Total Peserta Halakah Tarbiah', satuan: 'Orang', target: 45, prioritas: 0, aktif: false, berlakuUntuk: 'semua' },
      { key: 'c2_total_peserta', label: "Total Peserta Halakah Qur'an", satuan: 'Orang', target: 35, prioritas: 0, aktif: false, berlakuUntuk: 'semua' },
      { key: 'silaturahmi_internal_jml', label: 'Silaturahmi Internal', satuan: 'Kali', target: 4, prioritas: 0, aktif: false, berlakuUntuk: 'semua' }
    ],
    levels: [
      { id: 'level_1', urutan: 1, nama: 'Level 1 — Sangat Baik (Mumtaz)', minScore: 85, maxScore: 100, color: 'emerald', keterangan: 'Capaian kinerja sangat optimal melampaui standar utama.' },
      { id: 'level_2', urutan: 2, nama: 'Level 2 — Baik (Jayyid Jiddan)', minScore: 70, maxScore: 84.99, color: 'sky', keterangan: 'Capaian kinerja baik dan stabil memenuhi sebagian besar target.' },
      { id: 'level_3', urutan: 3, nama: 'Level 3 — Cukup (Jayyid)', minScore: 50, maxScore: 69.99, color: 'amber', keterangan: 'Capaian kinerja cukup, perlu penguatan pada beberapa indikator.' },
      { id: 'level_4', urutan: 4, nama: 'Level 4 — Perlu Pembinaan', minScore: 0, maxScore: 49.99, color: 'rose', keterangan: 'Capaian kinerja masih rendah dan memerlukan pendampingan khusus.' }
    ],
    karyaUnggulan: getCanonicalKaryaUnggulanDefs_(),
    capIndicatorAt100: true,
    kafalahTariff: getDefaultKafalahTariffConfig_(),
    updatedAt: '',
    updatedBy: ''
  };
}

function getKinerjaScoringConfig_() {
  var defaults = getDefaultKinerjaScoringConfig_();
  try {
    var sheetMap = readAllSettingsSheetMap_();
    var props = PropertiesService.getScriptProperties();

    // 1. Baca fallback dari ScriptProperties terlebih dahulu
    var propCore = {};
    var raw = props.getProperty('KINERJA_SCORING_CONFIG_JSON');
    if (raw) {
      try {
        var tmp = JSON.parse(raw);
        if (tmp && typeof tmp === 'object') propCore = tmp;
      } catch (e1) {}
    }

    var propTariff = null;
    var rawTariff = props.getProperty('KAFALAH_TARIFF_CONFIG_JSON');
    if (rawTariff) {
      try {
        var tmpT = JSON.parse(rawTariff);
        if (tmpT && typeof tmpT === 'object') propTariff = tmpT;
      } catch (e2) {}
    } else if (propCore.kafalahTariff && typeof propCore.kafalahTariff === 'object') {
      propTariff = propCore.kafalahTariff;
    }

    // 2. Prioritaskan data dari Sheet 17_Pengaturan_Sistem bila sudah tersimpan di Sheet
    var merged = Object.assign({}, defaults, propCore);
    var shBobot = readSettingJsonFromSheet_('BOBOT_INDIKATOR', sheetMap);
    if (shBobot && typeof shBobot === 'object') {
      if (Array.isArray(shBobot.indicators) && shBobot.indicators.length > 0) {
        merged.indicators = shBobot.indicators;
      }
      if (shBobot.capIndicatorAt100 !== undefined) {
        merged.capIndicatorAt100 = Boolean(shBobot.capIndicatorAt100);
      }
    }
    var shLevels = readSettingJsonFromSheet_('LEVEL_KINERJA', sheetMap);
    if (Array.isArray(shLevels) && shLevels.length === 4) {
      merged.levels = shLevels;
    }
    var shKud = readSettingJsonFromSheet_('BONUS_KUD', sheetMap);
    if (Array.isArray(shKud) && shKud.length > 0) {
      merged.karyaUnggulan = canonicalizeKaryaUnggulanList_(shKud);
    } else {
      merged.karyaUnggulan = canonicalizeKaryaUnggulanList_(merged.karyaUnggulan);
    }

    var shTariffMain = readSettingJsonFromSheet_('TARIF_KAFALAH_UTAMA', sheetMap);
    var shAmanahMap = readSettingJsonFromSheet_('TUNJANGAN_AMANAH', sheetMap);
    var shWilayahMap = readSettingJsonFromSheet_('TUNJANGAN_WILAYAH', sheetMap);

    var combinedTariff = normalizeKafalahTariffConfig_(propTariff);
    if (shTariffMain && typeof shTariffMain === 'object') {
      combinedTariff = normalizeKafalahTariffConfig_(shTariffMain, combinedTariff);
    }
    if (shAmanahMap && typeof shAmanahMap === 'object') {
      combinedTariff.tunjanganAmanah = sanitizeNominalMap_(shAmanahMap);
    }
    if (shWilayahMap && typeof shWilayahMap === 'object') {
      combinedTariff.tunjanganWilayah = sanitizeNominalMap_(shWilayahMap);
    }

    // Ambil metadata pembaruan terbaru dari Sheet bila tersedia
    var metaRow = sheetMap['TARIF_KAFALAH_UTAMA'] || sheetMap['TUNJANGAN_AMANAH'] || sheetMap['TUNJANGAN_WILAYAH'] || sheetMap['BOBOT_INDIKATOR'];
    if (metaRow) {
      if (metaRow.diperbarui_pada) merged.updatedAt = metaRow.diperbarui_pada;
      if (metaRow.diperbarui_oleh) merged.updatedBy = metaRow.diperbarui_oleh;
    }

    if (!Array.isArray(merged.indicators) || merged.indicators.length === 0) merged.indicators = defaults.indicators;
    if (!Array.isArray(merged.levels) || merged.levels.length !== 4) merged.levels = defaults.levels;
    if (!Array.isArray(merged.karyaUnggulan) || merged.karyaUnggulan.length === 0) merged.karyaUnggulan = defaults.karyaUnggulan;
    merged.kafalahTariff = combinedTariff;

    return {
      ok: true,
      config: merged,
      tariffSchemaVersion: 2,
      savedToSheet: '17_Pengaturan_Sistem',
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: true, config: defaults, tariffSchemaVersion: 2, savedToSheet: '17_Pengaturan_Sistem', timestamp: nowWita_() };
  }
}

function saveKinerjaScoringConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    if (!incoming || typeof incoming !== 'object') {
      return { ok: false, error: 'Data konfigurasi bobot & level kinerja tidak valid.' };
    }
    var defaults = getDefaultKinerjaScoringConfig_();
    var props = PropertiesService.getScriptProperties();

    // Ambil konfigurasi tarif yang sudah ada (dari Sheet 17_Pengaturan_Sistem atau ScriptProperties)
    var existingRes = getKinerjaScoringConfig_();
    var existingTariff = (existingRes && existingRes.config && existingRes.config.kafalahTariff)
      ? existingRes.config.kafalahTariff
      : null;

    var cleanIndicators = Array.isArray(incoming.indicators) && incoming.indicators.length > 0
      ? incoming.indicators.map(function(item) {
          var prio = Math.max(0, Number(item.prioritas) || 0);
          return {
            key: String(item.key || '').trim(),
            label: String(item.label || item.key || '').trim(),
            satuan: String(item.satuan || '').trim(),
            target: Math.max(0, Number(item.target) || 0),
            prioritas: prio,
            aktif: item.aktif !== false && prio > 0,
            berlakuUntuk: (item.berlakuUntuk === 'dai' || item.berlakuUntuk === 'daiyah') ? item.berlakuUntuk : 'semua'
          };
        }).filter(function(item) { return Boolean(item.key); })
      : defaults.indicators;

    var cleanLevels = Array.isArray(incoming.levels) && incoming.levels.length === 4
      ? incoming.levels.map(function(lvl, idx) {
          var fb = defaults.levels[idx] || defaults.levels[0];
          return {
            id: String(lvl.id || fb.id),
            urutan: Number(lvl.urutan || (idx + 1)),
            nama: String(lvl.nama || fb.nama).trim(),
            minScore: Math.max(0, Math.min(100, Number(lvl.minScore !== undefined ? lvl.minScore : fb.minScore))),
            maxScore: Math.max(0, Math.min(100, Number(lvl.maxScore !== undefined ? lvl.maxScore : fb.maxScore))),
            color: String(lvl.color || fb.color),
            keterangan: String(lvl.keterangan !== undefined ? lvl.keterangan : (fb.keterangan || '')).trim()
          };
        })
      : defaults.levels;

    var cleanKarya = Array.isArray(incoming.karyaUnggulan) && incoming.karyaUnggulan.length > 0
      ? incoming.karyaUnggulan.map(function(ku, idx) {
          var fb = defaults.karyaUnggulan[idx] || defaults.karyaUnggulan[0];
          return {
            key: String(ku.key || fb.key),
            kode: String(ku.kode || fb.kode),
            label: String(ku.label || fb.label).trim(),
            satuan: String(ku.satuan || fb.satuan).trim(),
            nominalRp: Math.max(0, Number(ku.nominalRp) || 0),
            aktif: ku.aktif !== false
          };
        })
      : defaults.karyaUnggulan;

    var cleanTariff = normalizeKafalahTariffConfig_(incoming.kafalahTariff, existingTariff);

    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');

    var toSaveCore = {
      indicators: cleanIndicators,
      levels: cleanLevels,
      karyaUnggulan: cleanKarya,
      capIndicatorAt100: incoming.capIndicatorAt100 !== false,
      updatedAt: nowStr,
      updatedBy: actorStr
    };

    // 1. WAJIB simpan ke Sheet 17_Pengaturan_Sistem (sumber utama yang transparan & bisa dicek langsung di Spreadsheet)
    var sheetRows = buildScoringSettingsRows_(toSaveCore, cleanTariff, nowStr, actorStr);
    upsertSettingRowsToSheet_(sheetRows);

    // 2. Cerminkan juga ke ScriptProperties sebagai cache cadangan (aman terhadap batas 9KB)
    try { props.setProperty('KINERJA_SCORING_CONFIG_JSON', JSON.stringify(toSaveCore)); } catch (eP1) {}
    try { props.setProperty('KAFALAH_TARIFF_CONFIG_JSON', JSON.stringify(cleanTariff)); } catch (eP2) {}

    var fullSaved = Object.assign({}, toSaveCore, { kafalahTariff: cleanTariff });

    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: String((payload && payload.actorRole) || 'super_admin'),
      module: 'Bobot & Level Kinerja',
      action: 'EDIT',
      targetId: 'KINERJA_SCORING_CONFIG',
      summary: 'Simpan Bobot, Level, Bonus KUD & Tarif Kafalah (' +
        Object.keys(cleanTariff.tunjanganAmanah).length + ' amanah, ' +
        Object.keys(cleanTariff.tunjanganWilayah).length + ' provinsi, Rincian Dai=' +
        (cleanTariff.showRincianKafalahToDai ? 'Tampil' : 'Sembunyi') + ')',
      status: 'BERHASIL'
    });

    return {
      ok: true,
      config: fullSaved,
      tariffSchemaVersion: 2,
      savedToSheet: '17_Pengaturan_Sistem',
      timestamp: nowStr
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan konfigurasi bobot & tarif kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PERIZINAN & CUTI SEMESTERAN (Upload Bukti Drive + Pengaturan Jenis Perizinan)
   ============================================================================ */

function getPerizinanFolderId_() {
  return getDriveFolderIdByKey_(
    'perizinan_pimpinan',
    getProp_('PERIZINAN_FOLDER_ID', DEFAULT_PERIZINAN_FOLDER_ID) || DEFAULT_PERIZINAN_FOLDER_ID
  );
}

function getDefaultLeaveConfig_() {
  return {
    jenisPerizinan: [
      'Izin berobat/sakit',
      'Cuti semesteran',
      'Izin keperluan pribadi',
      'Izin keperluan keluarga'
    ],
    jatahCutiSemester: 14,
    updatedAt: '',
    updatedBy: ''
  };
}

function getLeaveConfig_() {
  var defaults = getDefaultLeaveConfig_();
  try {
    var parsed = readSettingJsonFromSheet_('PERIZINAN_CONFIG');
    if (!parsed || typeof parsed !== 'object') {
      var raw = PropertiesService.getScriptProperties().getProperty('PERIZINAN_CONFIG_JSON');
      if (raw) parsed = JSON.parse(raw);
    }
    if (!parsed || typeof parsed !== 'object') return { ok: true, config: defaults, timestamp: nowWita_() };
    var list = Array.isArray(parsed.jenisPerizinan)
      ? parsed.jenisPerizinan.map(function(s) { return String(s || '').trim(); }).filter(Boolean)
      : defaults.jenisPerizinan;
    return {
      ok: true,
      config: {
        jenisPerizinan: list.length > 0 ? list : defaults.jenisPerizinan,
        jatahCutiSemester: Math.max(1, Number(parsed.jatahCutiSemester || 14) || 14),
        updatedAt: String(parsed.updatedAt || ''),
        updatedBy: String(parsed.updatedBy || '')
      },
      timestamp: nowWita_()
    };
  } catch (e) {
    return { ok: true, config: defaults, timestamp: nowWita_() };
  }
}

function saveLeaveConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    var rawList = Array.isArray(incoming && incoming.jenisPerizinan) ? incoming.jenisPerizinan : [];
    var cleanList = [];
    rawList.forEach(function(item) {
      var s = String(item || '').trim();
      if (s && cleanList.indexOf(s) === -1) cleanList.push(s);
    });
    if (cleanList.length === 0) {
      return { ok: false, error: 'Minimal harus ada 1 jenis perizinan.' };
    }
    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    var toSave = {
      jenisPerizinan: cleanList,
      jatahCutiSemester: Math.max(1, Number(incoming && incoming.jatahCutiSemester) || 14),
      updatedAt: nowStr,
      updatedBy: actorStr
    };
    upsertSettingRowsToSheet_([{
      kode: 'PERIZINAN_CONFIG',
      menu: 'Perizinan',
      nama_pengaturan: 'Jenis Perizinan & Jatah Cuti Semesteran',
      ringkasan_nilai: 'Jatah Cuti: ' + toSave.jatahCutiSemester + ' hari/semester | Jenis: ' + cleanList.join(', '),
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);
    try { PropertiesService.getScriptProperties().setProperty('PERIZINAN_CONFIG_JSON', JSON.stringify(toSave)); } catch (eLp) {}
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'Perizinan',
      action: 'EDIT',
      targetId: 'PERIZINAN_CONFIG',
      summary: 'Memperbarui ' + cleanList.length + ' jenis perizinan & jatah cuti ' + toSave.jatahCutiSemester + ' hari/semester',
      status: 'BERHASIL'
    });
    return { ok: true, config: toSave, savedToSheet: '17_Pengaturan_Sistem', timestamp: nowStr };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan perizinan: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function buildUiExperienceSummary_(cfg) {
  if (!cfg || typeof cfg !== 'object') return 'Pengaturan Tampilan standar';
  var tCount = Array.isArray(cfg.enabledThemes) ? cfg.enabledThemes.length : 0;
  var fCount = Array.isArray(cfg.enabledFonts) ? cfg.enabledFonts.length : 8;
  var sCount = Array.isArray(cfg.enabledSidebars) ? cfg.enabledSidebars.length : 0;
  var lCount = Array.isArray(cfg.enabledLoaders) ? cfg.enabledLoaders.length : 0;
  var bCount = Array.isArray(cfg.enabledButtonStyles) ? cfg.enabledButtonStyles.length : 0;
  var tgCount = Array.isArray(cfg.enabledToggleStyles) ? cfg.enabledToggleStyles.length : 0;
  return (
    tCount + ' Tema (' + String(cfg.themeRotationMode || 'manual') + ': ' + String(cfg.defaultTheme || 'glass') + ') | ' +
    fCount + ' Font (' + String(cfg.fontRotationMode || 'manual') + ': ' + String(cfg.defaultFont || 'inter') + ') | ' +
    sCount + ' Sidebar (' + String(cfg.activeSidebar || 'classic') + ') | ' +
    lCount + ' Loading | ' + bCount + ' Tombol | ' + tgCount + ' Toggle'
  );
}

function getUiExperienceConfig_() {
  try {
    var parsed = readSettingJsonFromSheet_('UI_EXPERIENCE_CONFIG');
    if (!parsed || typeof parsed !== 'object') {
      var raw = PropertiesService.getScriptProperties().getProperty('UI_EXPERIENCE_CONFIG_JSON');
      if (raw) parsed = JSON.parse(raw);
    }
    return {
      ok: true,
      config: (parsed && typeof parsed === 'object') ? parsed : null,
      savedToSheet: '17_Pengaturan_Sistem',
      timestamp: nowWita_()
    };
  } catch (e) {
    return { ok: true, config: null, timestamp: nowWita_() };
  }
}

function saveUiExperienceConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    if (!incoming || typeof incoming !== 'object') {
      return { ok: false, error: 'Konfigurasi tampilan tidak valid.' };
    }
    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    var toSave = Object.assign({}, incoming, {
      updatedAt: nowStr,
      updatedBy: actorStr
    });
    upsertSettingRowsToSheet_([{
      kode: 'UI_EXPERIENCE_CONFIG',
      menu: 'Pengaturan',
      nama_pengaturan: 'Tema Multi-Gaya, Font, Sidebar, Loading, Tombol & Toggle',
      ringkasan_nilai: buildUiExperienceSummary_(toSave),
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);
    try { PropertiesService.getScriptProperties().setProperty('UI_EXPERIENCE_CONFIG_JSON', JSON.stringify(toSave)); } catch (eUi) {}
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'Pengaturan',
      action: 'EDIT',
      targetId: 'UI_EXPERIENCE_CONFIG',
      summary: 'Memperbarui Pengaturan UI: ' + buildUiExperienceSummary_(toSave),
      status: 'BERHASIL'
    });
    return { ok: true, config: toSave, savedToSheet: '17_Pengaturan_Sistem', timestamp: nowStr };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan UI: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PENGATURAN MODE PEMELIHARAAN (MAINTENANCE MODE — KHUSUS SUPER ADMIN)
   ============================================================================ */

function getDefaultMaintenanceConfig_() {
  return {
    enabled: false,
    mode: 'read_only',
    title: 'Aplikasi Sedang dalam Pemeliharaan',
    message: 'Mohon maaf atas ketidaknyamanannya. Saat ini sedang dilakukan peningkatan layanan agar aplikasi semakin nyaman digunakan.',
    estimatedEndAt: '',
    afterEstimateAction: 'keep_locked',
    updatedAt: '',
    updatedBy: ''
  };
}

function parseWitaDateTimeMs_(val) {
  var clean = String(val || '').trim();
  if (!clean) return null;
  var m = clean.match(/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?$/);
  if (!m) return null;
  var iso = m[1] + '-' + m[2] + '-' + m[3] + 'T' + m[4] + ':' + m[5] + ':' + (m[6] || '00') + '+08:00';
  var ms = Date.parse(iso);
  return isNaN(ms) ? null : ms;
}

function normalizeMaintenanceConfig_(raw) {
  var def = getDefaultMaintenanceConfig_();
  var src = (raw && typeof raw === 'object') ? raw : {};
  var mode = String(src.mode || def.mode).trim().toLowerCase() === 'block_login' ? 'block_login' : 'read_only';
  var title = String(src.title !== undefined && src.title !== null ? src.title : def.title).trim();
  var message = String(src.message !== undefined && src.message !== null ? src.message : def.message).trim();
  var estimatedEndAt = String(src.estimatedEndAt || '').trim();
  if (estimatedEndAt && !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/.test(estimatedEndAt)) {
    estimatedEndAt = '';
  }
  var afterEstimateAction = String(src.afterEstimateAction || def.afterEstimateAction).trim().toLowerCase() === 'auto_open'
    ? 'auto_open'
    : 'keep_locked';
  return {
    enabled: Boolean(src.enabled),
    mode: mode,
    title: title || def.title,
    message: message || def.message,
    estimatedEndAt: estimatedEndAt,
    afterEstimateAction: afterEstimateAction,
    updatedAt: String(src.updatedAt || ''),
    updatedBy: String(src.updatedBy || '')
  };
}

function buildMaintenanceSummary_(cfg) {
  var c = normalizeMaintenanceConfig_(cfg);
  if (!c.enabled) return 'Nonaktif (Aplikasi beroperasi normal)';
  var modeLabel = c.mode === 'block_login'
    ? 'Tutup Akses Login (Pengguna tidak dapat masuk)'
    : 'Mode Baca Saja (Boleh masuk, tidak dapat mengisi/mengubah data)';
  var actionLabel = c.afterEstimateAction === 'auto_open' ? 'Otomatis terbuka saat waktu habis' : 'Tetap terkunci hingga dimatikan manual';
  var estLabel = c.estimatedEndAt
    ? (' | Estimasi selesai: ' + c.estimatedEndAt.replace('T', ' ') + ' WITA (' + actionLabel + ')')
    : ' | Tanpa estimasi waktu';
  return 'AKTIF — ' + modeLabel + estLabel;
}

function buildMaintenanceBlockError_(cfg) {
  var c = normalizeMaintenanceConfig_(cfg);
  var base = (c.title ? c.title + '. ' : '') + (c.message || 'Aplikasi sedang dalam pemeliharaan sementara.');
  if (c.estimatedEndAt) {
    var targetMs = parseWitaDateTimeMs_(c.estimatedEndAt);
    if (!targetMs || Date.now() < targetMs) {
      base += ' Perkiraan selesai: ' + c.estimatedEndAt.replace('T', ' ') + ' WITA.';
    }
  }
  return base;
}

function getMaintenanceConfig_() {
  try {
    var parsed = null;
    try {
      var propRaw = PropertiesService.getScriptProperties().getProperty('SAPADAI_MAINTENANCE_CONFIG_JSON');
      if (propRaw) parsed = JSON.parse(propRaw);
    } catch (eProp) {}
    if (!parsed || typeof parsed !== 'object') {
      parsed = readSettingJsonFromSheet_('MAINTENANCE_CONFIG');
      if (parsed && typeof parsed === 'object') {
        try {
          PropertiesService.getScriptProperties().setProperty('SAPADAI_MAINTENANCE_CONFIG_JSON', JSON.stringify(parsed));
        } catch (eSyncProp) {}
      }
    }
    var cfg = normalizeMaintenanceConfig_(parsed);

    // Jika opsi "auto_open" aktif dan waktu estimasi WITA sudah terlewati, matikan pemeliharaan otomatis
    if (cfg.enabled && cfg.estimatedEndAt && cfg.afterEstimateAction === 'auto_open') {
      var targetMs = parseWitaDateTimeMs_(cfg.estimatedEndAt);
      if (targetMs !== null && Date.now() >= targetMs) {
        var nowStr = nowWita_();
        cfg = normalizeMaintenanceConfig_(Object.assign({}, cfg, {
          enabled: false,
          updatedAt: nowStr,
          updatedBy: 'Otomatis (Estimasi Selesai)'
        }));
        try {
          PropertiesService.getScriptProperties().setProperty('SAPADAI_MAINTENANCE_CONFIG_JSON', JSON.stringify(cfg));
        } catch (eAutoProp) {}
        try {
          upsertSettingRowsToSheet_([{
            kode: 'MAINTENANCE_CONFIG',
            menu: 'Pengaturan',
            nama_pengaturan: 'Mode Pemeliharaan Aplikasi (Maintenance Mode)',
            ringkasan_nilai: buildMaintenanceSummary_(cfg),
            nilai_json: JSON.stringify(cfg),
            diperbarui_pada: nowStr,
            diperbarui_oleh: 'Otomatis (Estimasi Selesai)'
          }]);
          logActivity_({
            actorId: 'SYSTEM',
            actorName: 'Sistem Otomatis',
            actorRole: 'super_admin',
            module: 'Pengaturan',
            action: 'EDIT',
            targetId: 'MAINTENANCE_CONFIG',
            summary: 'Mode Pemeliharaan berakhir otomatis sesuai waktu estimasi selesai.',
            status: 'BERHASIL'
          });
        } catch (eAutoSheet) {}
      }
    }

    return {
      ok: true,
      config: cfg,
      savedToSheet: '13_Pengaturan',
      timestamp: nowWita_()
    };
  } catch (e) {
    return { ok: true, config: getDefaultMaintenanceConfig_(), timestamp: nowWita_() };
  }
}

function isSuperAdminRequest_(body, pObj) {
  var b = (body && typeof body === 'object') ? body : {};
  var p = (pObj && typeof pObj === 'object') ? pObj : {};
  var roles = [
    b._actorRole, b.actorRole, b.role,
    p._actorRole, p.actorRole, p.role, p.verifikatorRole, p.operatorRole
  ];
  for (var i = 0; i < roles.length; i++) {
    if (String(roles[i] || '').trim().toLowerCase() === 'super_admin') return true;
  }
  var ids = [
    b._actorId, b.actorId, b.userId,
    p._actorId, p.actorId, p.userId, p.adminId, p.operatorId, p.daiId, p.dai_id
  ];
  for (var j = 0; j < ids.length; j++) {
    if (String(ids[j] || '').trim().toUpperCase() === SUPER_ADMIN_PRIMARY_ID) return true;
  }
  return false;
}

function saveMaintenanceConfig_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Pengaturan Mode Pemeliharaan hanya dapat diubah oleh Super Admin.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    var toSave = normalizeMaintenanceConfig_(Object.assign({}, incoming, {
      updatedAt: nowStr,
      updatedBy: actorStr
    }));
    upsertSettingRowsToSheet_([{
      kode: 'MAINTENANCE_CONFIG',
      menu: 'Pengaturan',
      nama_pengaturan: 'Mode Pemeliharaan Aplikasi (Maintenance Mode)',
      ringkasan_nilai: buildMaintenanceSummary_(toSave),
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);
    try {
      PropertiesService.getScriptProperties().setProperty('SAPADAI_MAINTENANCE_CONFIG_JSON', JSON.stringify(toSave));
    } catch (ePropSave) {}
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'Pengaturan',
      action: 'EDIT',
      targetId: 'MAINTENANCE_CONFIG',
      summary: 'Memperbarui Mode Pemeliharaan: ' + buildMaintenanceSummary_(toSave),
      status: 'BERHASIL'
    });
    return { ok: true, config: toSave, savedToSheet: '13_Pengaturan', timestamp: nowStr };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan pemeliharaan. Silakan coba lagi.' };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   TANGGUNGAN & PENYESUAIAN KAFALAH BULANAN (16_Tanggungan_Kafalah + Config)
   ============================================================================ */

function getDefaultKafalahTanggunganConfig_() {
  return {
    allowAdminEdit: false,
    allowAdminMuslimahEdit: false,
    pihakPenanggungOptions: ['DPW', 'DPD', 'Ponpes', 'Sekolah', 'Rumah Quran'],
    terminOptions: [
      { id: 'TRM-1', nama: 'Termin 1', tanggalMulai: 1, tanggalSelesai: 5 },
      { id: 'TRM-2', nama: 'Termin 2', tanggalMulai: 6, tanggalSelesai: 10 },
      { id: 'TRM-3', nama: 'Termin 3', tanggalMulai: 11, tanggalSelesai: 15 },
      { id: 'TRM-4', nama: 'Termin 4', tanggalMulai: 16, tanggalSelesai: 25 }
    ],
    terminPresets: [
      'Termin 1 (Tgl 1–5)',
      'Termin 2 (Tgl 6–10)',
      'Termin 3 (Tgl 11–15)',
      'Termin 4 (Tgl 16–25)'
    ],
    updatedAt: '',
    updatedBy: ''
  };
}

function sanitizeTerminOptionsGas_(rawList, fallbackList) {
  var out = [];
  if (Array.isArray(rawList)) {
    rawList.forEach(function(item, idx) {
      if (!item || typeof item !== 'object') return;
      var nama = String(item.nama || '').trim();
      if (!nama) return;
      var start = Math.min(31, Math.max(1, Math.round(Number(item.tanggalMulai) || 1)));
      var end = Math.min(31, Math.max(start, Math.round(Number(item.tanggalSelesai) || start)));
      out.push({
        id: String(item.id || ('TRM-' + (idx + 1))).trim(),
        nama: nama,
        tanggalMulai: start,
        tanggalSelesai: end
      });
    });
  }
  return out.length > 0 ? out : fallbackList;
}

function getKafalahTanggunganConfig_() {
  var defaults = getDefaultKafalahTanggunganConfig_();
  try {
    var parsed = readSettingJsonFromSheet_('TANGGUNGAN_KAFALAH_CONFIG');
    if (!parsed || typeof parsed !== 'object') {
      var raw = PropertiesService.getScriptProperties().getProperty('KAFALAH_TANGGUNGAN_CONFIG_JSON');
      if (raw) parsed = JSON.parse(raw);
    }
    if (!parsed || typeof parsed !== 'object') return { ok: true, config: defaults, timestamp: nowWita_() };
    var pihak = Array.isArray(parsed.pihakPenanggungOptions)
      ? parsed.pihakPenanggungOptions.map(function(s) { return String(s || '').trim(); }).filter(Boolean)
      : defaults.pihakPenanggungOptions;
    var terminOptions = sanitizeTerminOptionsGas_(parsed.terminOptions, defaults.terminOptions);
    var terminPresets = terminOptions.map(function(t) {
      return t.nama + ' (Tgl ' + (t.tanggalMulai === t.tanggalSelesai ? t.tanggalMulai : (t.tanggalMulai + '–' + t.tanggalSelesai)) + ')';
    });
    return {
      ok: true,
      config: {
        allowAdminEdit: Boolean(parsed.allowAdminEdit),
        allowAdminMuslimahEdit: Boolean(parsed.allowAdminMuslimahEdit),
        pihakPenanggungOptions: pihak.length > 0 ? pihak : defaults.pihakPenanggungOptions,
        terminOptions: terminOptions,
        terminPresets: terminPresets,
        updatedAt: String(parsed.updatedAt || ''),
        updatedBy: String(parsed.updatedBy || '')
      },
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: true, config: defaults, timestamp: nowWita_() };
  }
}

function saveKafalahTanggunganConfig_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    var defaults = getDefaultKafalahTanggunganConfig_();

    var cleanPihak = [];
    (Array.isArray(incoming && incoming.pihakPenanggungOptions) ? incoming.pihakPenanggungOptions : defaults.pihakPenanggungOptions)
      .forEach(function(item) {
        var s = String(item || '').trim();
        if (s && cleanPihak.indexOf(s) === -1) cleanPihak.push(s);
      });
    if (cleanPihak.length === 0) cleanPihak = defaults.pihakPenanggungOptions;

    var cleanTerminOptions = sanitizeTerminOptionsGas_(incoming && incoming.terminOptions, defaults.terminOptions);
    var cleanTerminPresets = cleanTerminOptions.map(function(t) {
      return t.nama + ' (Tgl ' + (t.tanggalMulai === t.tanggalSelesai ? t.tanggalMulai : (t.tanggalMulai + '–' + t.tanggalSelesai)) + ')';
    });

    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    var toSave = {
      allowAdminEdit: Boolean(incoming && incoming.allowAdminEdit),
      allowAdminMuslimahEdit: Boolean(incoming && incoming.allowAdminMuslimahEdit),
      pihakPenanggungOptions: cleanPihak,
      terminOptions: cleanTerminOptions,
      terminPresets: cleanTerminPresets,
      updatedAt: nowStr,
      updatedBy: actorStr
    };

    upsertSettingRowsToSheet_([{
      kode: 'TANGGUNGAN_KAFALAH_CONFIG',
      menu: 'Tanggungan Kafalah',
      nama_pengaturan: 'Izin Edit Admin, Pihak Penanggung & Daftar Termin',
      ringkasan_nilai: 'Edit Admin: ' + (toSave.allowAdminEdit ? 'Diizinkan' : 'Terkunci') +
        ' | Edit Admin Muslimah: ' + (toSave.allowAdminMuslimahEdit ? 'Diizinkan' : 'Terkunci') +
        ' | ' + cleanPihak.length + ' Pihak Penanggung | ' + cleanTerminOptions.length + ' Termin',
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);
    try { PropertiesService.getScriptProperties().setProperty('KAFALAH_TANGGUNGAN_CONFIG_JSON', JSON.stringify(toSave)); } catch (eTp) {}
    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'Tanggungan Kafalah',
      action: 'EDIT',
      targetId: 'KAFALAH_TANGGUNGAN_CONFIG',
      summary: 'Pengaturan Tanggungan Kafalah: Edit Admin=' + (toSave.allowAdminEdit ? 'ON' : 'OFF') +
        ', Edit Admin Muslimah=' + (toSave.allowAdminMuslimahEdit ? 'ON' : 'OFF') +
        ', ' + cleanPihak.length + ' pihak penanggung, ' + cleanTerminOptions.length + ' termin',
      status: 'BERHASIL'
    });
    return { ok: true, config: toSave, savedToSheet: '17_Pengaturan_Sistem', timestamp: nowStr };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan tanggungan kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function formatSheetYmValue_(val) {
  if (val === null || val === undefined || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM');
  }
  var s = String(val || '').replace(/^'+/, '').trim();
  if (!s) return '';
  if (/^\d{4}-(0[1-9]|1[0-2])$/.test(s)) return s;
  var mIso = s.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
  if (mIso) {
    var yIso = Number(mIso[1]);
    var moIso = Number(mIso[2]);
    if (yIso >= 2000 && yIso <= 2100 && moIso >= 1 && moIso <= 12) {
      return yIso + '-' + ('0' + moIso).slice(-2);
    }
  }
  var mDmy = s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (mDmy) {
    var moDmy = Number(mDmy[1]);
    var yDmy = Number(mDmy[2]);
    if (yDmy >= 2000 && yDmy <= 2100 && moDmy >= 1 && moDmy <= 12) {
      return yDmy + '-' + ('0' + moDmy).slice(-2);
    }
  }
  var monthNames = {
    januari: 1, jan: 1, january: 1,
    februari: 2, feb: 2, pebruari: 2, february: 2,
    maret: 3, mar: 3, march: 3,
    april: 4, apr: 4,
    mei: 5, may: 5,
    juni: 6, jun: 6, june: 6,
    juli: 7, jul: 7, july: 7,
    agustus: 8, agu: 8, agt: 8, agust: 8, aug: 8, august: 8,
    september: 9, sep: 9, sept: 9,
    oktober: 10, okt: 10, oct: 10, october: 10,
    november: 11, nov: 11, nopember: 11, nop: 11,
    desember: 12, des: 12, dec: 12, december: 12
  };
  var cleaned = s.toLowerCase().replace(/[.,]/g, ' ').replace(/\s+/g, ' ').trim();
  var mText = cleaned.match(/^([a-z]+)\s+(\d{4})$/);
  if (mText && monthNames[mText[1]]) {
    return mText[2] + '-' + ('0' + monthNames[mText[1]]).slice(-2);
  }
  var mTextRev = cleaned.match(/^(\d{4})\s+([a-z]+)$/);
  if (mTextRev && monthNames[mTextRev[2]]) {
    return mTextRev[1] + '-' + ('0' + monthNames[mTextRev[2]]).slice(-2);
  }
  return '';
}

function parseRupiahGas_(val) {
  if (typeof val === 'number') {
    return isFinite(val) ? Math.max(0, Math.round(val)) : 0;
  }
  var s = String(val || '').replace(/^'+/, '').trim();
  if (!s) return 0;
  var cleaned = s.replace(/rp\.?/gi, '').replace(/\s+/g, '').replace(/,\d{1,2}$/, '');
  var digits = cleaned.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  var num = Number(digits);
  return isFinite(num) ? Math.max(0, Math.round(num)) : 0;
}

function parseSignedRupiahGas_(val) {
  if (typeof val === 'number') {
    return isFinite(val) ? Math.round(val) : 0;
  }
  var s = String(val || '').replace(/^'+/, '').trim();
  if (!s) return 0;
  var isNeg = false;
  if (/^\(.*\)$/.test(s)) {
    isNeg = true;
    s = s.slice(1, -1).trim();
  }
  s = s.replace(/[\u2212\u2013\u2014]/g, '-');
  if (s.indexOf('-') !== -1) {
    isNeg = true;
  }
  var cleaned = s.replace(/rp\.?/gi, '').replace(/\s+/g, '').replace(/,\d{1,2}$/, '');
  var digits = cleaned.replace(/[^0-9]/g, '');
  if (!digits) return 0;
  var num = Number(digits);
  if (!isFinite(num)) return 0;
  var rounded = Math.round(num);
  return isNeg ? -rounded : rounded;
}

function formatTerminOptionLabelGas_(opt) {
  var start = Math.min(31, Math.max(1, Math.round(Number(opt.tanggalMulai) || 1)));
  var end = Math.min(31, Math.max(start, Math.round(Number(opt.tanggalSelesai) || start)));
  return String(opt.nama || '').trim() + ' (Tgl ' + (start === end ? start : (start + '–' + end)) + ')';
}

function resolveTerminLabelGas_(rawVal, terminOptions) {
  var s = String(rawVal === null || rawVal === undefined ? '' : rawVal).replace(/^'+/, '').trim();
  if (!s) return '';
  var list = Array.isArray(terminOptions) ? terminOptions : [];
  var lower = s.toLowerCase();
  for (var i = 0; i < list.length; i++) {
    var opt = list[i];
    var full = formatTerminOptionLabelGas_(opt);
    var nameOnly = String(opt.nama || '').trim();
    if (lower === full.toLowerCase() || lower === nameOnly.toLowerCase() || lower.indexOf(nameOnly.toLowerCase() + ' (') === 0) {
      return full;
    }
  }
  var numMatch = s.match(/^(?:termin\s*|t[-\s]*)?(\d+)$/i);
  if (numMatch) {
    var n = Number(numMatch[1]);
    if (n >= 1) {
      for (var j = 0; j < list.length; j++) {
        var optN = list[j];
        var mOpt = String(optN.nama || '').match(/(\d+)/);
        if (mOpt && Number(mOpt[1]) === n) {
          return formatTerminOptionLabelGas_(optN);
        }
      }
      if (n <= list.length) {
        return formatTerminOptionLabelGas_(list[n - 1]);
      }
      return 'Termin ' + n;
    }
  }
  return s;
}

function makeTanggunganDedupeKey_(obj) {
  var dai = String(obj.daiId || '').trim().toUpperCase();
  var cat = String(obj.kategori || 'tanggungan').trim().toLowerCase();
  var start = formatSheetYmValue_(obj.bulanMulai);
  var end = formatSheetYmValue_(obj.bulanSelesai);
  var pihak = String(obj.pihakPenanggung || '').trim().toUpperCase();
  var wil = String(obj.persaudaraanKodeWilayah || obj.persaudaraanNamaWilayah || '').trim().toUpperCase();
  if (cat === 'termin' || cat === 'khusus') {
    return [dai, cat, start, end].join('|');
  }
  return [dai, cat, start, end, pihak, wil].join('|');
}

function listKafalahTanggungan_() {
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'TanggunganKafalah', SAPADAI_SHEETS.TanggunganKafalah);
    var cfg = getKafalahTanggunganConfig_().config;
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return { ok: true, items: [], config: cfg, timestamp: nowWita_() };
    }
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function(h) { return String(h || '').trim(); });
    var idx = {};
    headers.forEach(function(h, i) { if (h) idx[h] = i; });

    var items = [];
    var missingIdUpdates = [];
    var tsSeed = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyMMddHHmm');
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var idVal = idx.id !== undefined ? String(row[idx.id] || '').replace(/^'+/, '').trim() : '';
      var daiIdVal = idx.daiId !== undefined ? String(row[idx.daiId] || '').replace(/^'+/, '').trim() : '';
      if (!idVal && !daiIdVal) continue;
      var kategoriVal = idx.kategori !== undefined && String(row[idx.kategori] || '').trim()
        ? String(row[idx.kategori]).trim().toLowerCase()
        : 'tanggungan';
      if (!idVal) {
        var cleanSuffix = daiIdVal.replace(/[^A-Za-z0-9]/g, '').slice(-4) || 'DAI';
        idVal = 'TKF-' + tsSeed + '-' + (r + 1) + '-' + cleanSuffix;
        if (idx.id !== undefined) {
          missingIdUpdates.push({ rowNum: r + 1, idVal: idVal });
        }
      }
      var rawGender = idx.gender !== undefined ? String(row[idx.gender] || '').trim().toUpperCase() : '';
      var genderVal = rawGender === 'P' ? 'P' : (rawGender === 'L' ? 'L' : (/^SDA/i.test(daiIdVal) ? 'P' : 'L'));
      var rawTermin = idx.terminTanggal !== undefined ? row[idx.terminTanggal] : '';
      var terminVal = kategoriVal === 'termin'
        ? resolveTerminLabelGas_(rawTermin, cfg.terminOptions)
        : String(rawTermin || '').replace(/^'+/, '').trim();
      var rawFullVal = idx.isFullTanggungan !== undefined ? row[idx.isFullTanggungan] : '';
      var fullStr = String(rawFullVal === true ? 'YA' : (rawFullVal || '')).trim().toLowerCase();
      var isFullVal = (kategoriVal === 'tanggungan' || kategoriVal === 'persaudaraan') &&
        (rawFullVal === true || fullStr === 'ya' || fullStr === 'yes' || fullStr === 'true' || fullStr === '1' || fullStr === 'full' || fullStr === '100%' || fullStr === 'full 100%');
      items.push({
        id: idVal,
        daiId: daiIdVal,
        namaDai: idx.namaDai !== undefined ? String(row[idx.namaDai] || '').trim() : '',
        gender: genderVal,
        kategori: kategoriVal,
        bulanMulai: idx.bulanMulai !== undefined ? formatSheetYmValue_(row[idx.bulanMulai]) : '',
        bulanSelesai: idx.bulanSelesai !== undefined ? formatSheetYmValue_(row[idx.bulanSelesai]) : '',
        nominal: (kategoriVal === 'termin' || isFullVal) ? 0 : (idx.nominal !== undefined ? parseRupiahGas_(row[idx.nominal]) : 0),
        isFullTanggungan: isFullVal,
        terminTanggal: terminVal,
        pihakPenanggung: idx.pihakPenanggung !== undefined ? String(row[idx.pihakPenanggung] || '').trim() : '',
        persaudaraanTingkat: idx.persaudaraanTingkat !== undefined ? String(row[idx.persaudaraanTingkat] || '').trim().toUpperCase() : '',
        persaudaraanKodeWilayah: idx.persaudaraanKodeWilayah !== undefined ? String(row[idx.persaudaraanKodeWilayah] || '').replace(/^'+/, '').trim() : '',
        persaudaraanNamaWilayah: idx.persaudaraanNamaWilayah !== undefined ? String(row[idx.persaudaraanNamaWilayah] || '').trim() : '',
        persaudaraanProvinsi: idx.persaudaraanProvinsi !== undefined ? String(row[idx.persaudaraanProvinsi] || '').trim() : '',
        persaudaraanKabupaten: idx.persaudaraanKabupaten !== undefined ? String(row[idx.persaudaraanKabupaten] || '').trim() : '',
        keterangan: idx.keterangan !== undefined ? String(row[idx.keterangan] || '').trim() : '',
        status: idx.status !== undefined && String(row[idx.status] || '').trim() === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        createdAt: idx.createdAt !== undefined ? String(row[idx.createdAt] || '').trim() : '',
        createdBy: idx.createdBy !== undefined ? String(row[idx.createdBy] || '').trim() : '',
        updatedAt: idx.updatedAt !== undefined ? String(row[idx.updatedAt] || '').trim() : '',
        updatedBy: idx.updatedBy !== undefined ? String(row[idx.updatedBy] || '').trim() : ''
      });
    }

    // Jika pengguna menempel (copas) langsung ke spreadsheet tanpa mengisi kolom id,
    // otomatis isikan ID unik secara batch agar baris tersebut bisa diedit/dihapus kapan saja.
    if (missingIdUpdates.length > 0 && idx.id !== undefined) {
      var lock = LockService.getScriptLock();
      if (lock.tryLock(2500)) {
        try {
          var idColNum = idx.id + 1;
          var colRange = sheet.getRange(2, idColNum, lastRow - 1, 1);
          colRange.setNumberFormat('@');
          var colVals = colRange.getValues();
          missingIdUpdates.forEach(function(u) {
            var arrIdx = u.rowNum - 2;
            if (arrIdx >= 0 && arrIdx < colVals.length && !String(colVals[arrIdx][0] || '').trim()) {
              colVals[arrIdx][0] = "'" + u.idVal;
            }
          });
          colRange.setValues(colVals);
        } catch (eAutoId) {
        } finally {
          lock.releaseLock();
        }
      }
    }

    return { ok: true, items: items, config: cfg, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal membaca data tanggungan kafalah: ' + err.message, items: [] };
  }
}

function ensureTanggunganTextColumns_(sheet, hm, extraRows) {
  var textCols = ['id', 'daiId', 'bulanMulai', 'bulanSelesai', 'terminTanggal', 'persaudaraanKodeWilayah'];
  var maxRows = Math.max(sheet.getLastRow() + (extraRows || 5), 20);
  textCols.forEach(function(colName) {
    var colZero = hm && hm.map ? hm.map[colName] : undefined;
    if (colZero !== undefined) {
      try {
        sheet.getRange(2, colZero + 1, maxRows, 1).setNumberFormat('@');
      } catch (eFmt) {}
    }
  });
}

function upsertKafalahTanggungan_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'TanggunganKafalah', SAPADAI_SHEETS.TanggunganKafalah);
    var hm = getHeaderMap_(sheet);
    var cfg = getKafalahTanggunganConfig_().config;

    var rawItems = Array.isArray(payload && payload.items)
      ? payload.items
      : (payload && payload.item ? [payload.item] : (payload && payload.id ? [payload] : []));

    if (rawItems.length === 0) {
      return { ok: false, error: 'Tidak ada data tanggungan kafalah yang dikirim.' };
    }

    ensureTanggunganTextColumns_(sheet, hm, rawItems.length + 10);

    var idColZero = colIdx_(hm, 'id');
    var dedupeByKey = Boolean(payload && payload.dedupeByKey);
    var lastRow = sheet.getLastRow();
    var existingMap = {};
    var existingCompositeMap = {};
    var existingRawById = {};

    if (lastRow >= 2 && idColZero >= 0) {
      var allExisting = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
      for (var i = 0; i < allExisting.length; i++) {
        var rArr = allExisting[i];
        var keyId = String(rArr[idColZero] || '').replace(/^'+/, '').trim();
        if (keyId) {
          existingMap[keyId] = i + 2;
          existingRawById[keyId] = rArr;
        }
        if (dedupeByKey) {
          var cDaiId = colIdx_(hm, 'daiId');
          var cKat = colIdx_(hm, 'kategori');
          var cBm = colIdx_(hm, 'bulanMulai');
          var cBs = colIdx_(hm, 'bulanSelesai');
          var cPihak = colIdx_(hm, 'pihakPenanggung');
          var cPkode = colIdx_(hm, 'persaudaraanKodeWilayah');
          var cPnama = colIdx_(hm, 'persaudaraanNamaWilayah');
          var compKey = makeTanggunganDedupeKey_({
            daiId: cDaiId >= 0 ? String(rArr[cDaiId] || '').replace(/^'+/, '').trim() : '',
            kategori: cKat >= 0 ? String(rArr[cKat] || '').trim() : '',
            bulanMulai: cBm >= 0 ? rArr[cBm] : '',
            bulanSelesai: cBs >= 0 ? rArr[cBs] : '',
            pihakPenanggung: cPihak >= 0 ? String(rArr[cPihak] || '').trim() : '',
            persaudaraanKodeWilayah: cPkode >= 0 ? String(rArr[cPkode] || '').replace(/^'+/, '').trim() : '',
            persaudaraanNamaWilayah: cPnama >= 0 ? String(rArr[cPnama] || '').trim() : ''
          });
          if (compKey && compKey.indexOf('|') > 0 && !existingCompositeMap[compKey]) {
            existingCompositeMap[compKey] = { rowNum: i + 2, id: keyId };
          }
        }
      }
    }

    var now = nowWita_();
    var actorId = String((payload && payload.actorId) || 'ADMIN');
    var actorName = String((payload && payload.actorName) || 'Super Admin');
    var actorRole = String((payload && payload.actorRole) || 'super_admin');
    var savedIds = [];
    var rowsToAppend = [];
    var appendIndexByKey = {};
    var rbTgInserted = [];
    var rbTgPrev = [];
    var rbTgCaptured = {};
    var rbTgSamples = [];
    var rbTgAdded = 0;
    var rbTgUpdated = 0;

    rawItems.forEach(function(src, idxItem) {
      if (!src || typeof src !== 'object') return;
      var daiIdClean = String(src.daiId || '').replace(/^'+/, '').trim();
      var kategoriClean = String(src.kategori || 'tanggungan').trim().toLowerCase();
      var bmClean = formatSheetYmValue_(src.bulanMulai);
      var bsClean = formatSheetYmValue_(src.bulanSelesai);
      if (bsClean && bmClean && bsClean < bmClean) bsClean = bmClean;

      var itemId = String(src.id || '').replace(/^'+/, '').trim();
      var targetRow = itemId ? (existingMap[itemId] || -1) : -1;

      var compKeyNew = dedupeByKey
        ? makeTanggunganDedupeKey_({
            daiId: daiIdClean,
            kategori: kategoriClean,
            bulanMulai: bmClean,
            bulanSelesai: bsClean,
            pihakPenanggung: src.pihakPenanggung,
            persaudaraanKodeWilayah: src.persaudaraanKodeWilayah,
            persaudaraanNamaWilayah: src.persaudaraanNamaWilayah
          })
        : '';

      if (targetRow < 2 && dedupeByKey && compKeyNew && existingCompositeMap[compKeyNew]) {
        targetRow = existingCompositeMap[compKeyNew].rowNum;
        if (existingCompositeMap[compKeyNew].id) {
          itemId = existingCompositeMap[compKeyNew].id;
        }
      }

      if (!itemId) {
        itemId = 'TKF-' + Date.now() + '-' + idxItem + '-' + Math.floor(Math.random() * 1000);
      }

      var rawGender = String(src.gender || '').trim().toUpperCase();
      var genderClean = rawGender === 'P' ? 'P' : (rawGender === 'L' ? 'L' : (/^SDA/i.test(daiIdClean) ? 'P' : 'L'));
      var terminClean = kategoriClean === 'termin'
        ? resolveTerminLabelGas_(src.terminTanggal, cfg.terminOptions)
        : String(src.terminTanggal || '').replace(/^'+/, '').trim();

      var srcFullRaw = src.isFullTanggungan;
      var srcFullStr = String(srcFullRaw === true ? 'ya' : (srcFullRaw || '')).trim().toLowerCase();
      var isFullClean = (kategoriClean === 'tanggungan' || kategoriClean === 'persaudaraan') &&
        (srcFullRaw === true || srcFullRaw === 1 || srcFullStr === 'ya' || srcFullStr === 'yes' || srcFullStr === 'true' || srcFullStr === '1' || srcFullStr === 'full' || srcFullStr === '100%' || srcFullStr === 'full 100%');

      var record = {
        id: "'" + itemId,
        daiId: "'" + daiIdClean,
        namaDai: String(src.namaDai || '').trim(),
        gender: genderClean,
        kategori: kategoriClean,
        bulanMulai: bmClean ? ("'" + bmClean) : '',
        bulanSelesai: bsClean ? ("'" + bsClean) : '',
        nominal: (kategoriClean === 'termin' || isFullClean) ? 0 : parseRupiahGas_(src.nominal),
        isFullTanggungan: isFullClean ? 'YA' : '',
        terminTanggal: terminClean ? ("'" + terminClean) : '',
        pihakPenanggung: String(src.pihakPenanggung || '').trim(),
        persaudaraanTingkat: String(src.persaudaraanTingkat || '').trim().toUpperCase(),
        persaudaraanKodeWilayah: src.persaudaraanKodeWilayah ? ("'" + String(src.persaudaraanKodeWilayah).replace(/^'+/, '').trim()) : '',
        persaudaraanNamaWilayah: String(src.persaudaraanNamaWilayah || '').trim(),
        persaudaraanProvinsi: String(src.persaudaraanProvinsi || '').trim(),
        persaudaraanKabupaten: String(src.persaudaraanKabupaten || '').trim(),
        keterangan: String(src.keterangan || '').trim(),
        status: String(src.status || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
        createdAt: String(src.createdAt || '') || now,
        createdBy: String(src.createdBy || '') || actorName,
        updatedAt: now,
        updatedBy: actorName
      };

      var rowValues = hm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = record[k];
        return v === undefined || v === null ? '' : v;
      });

      if (rbTgSamples.length < 10) {
        var nomText = isFullClean ? 'Full 100%' : (kategoriClean === 'termin' ? terminClean : ('Rp ' + Number(record.nominal || 0).toLocaleString('id-ID')));
        rbTgSamples.push(String(record.namaDai || daiIdClean) + ' · ' + kategoriClean + ' · ' + nomText);
      }
      if (targetRow >= 2) {
        if (existingRawById[itemId] && !rbTgCaptured[itemId]) {
          rbTgCaptured[itemId] = true;
          rbTgPrev.push({ key: itemId, headers: hm.headers.slice(), row: serializeRowForRollback_(existingRawById[itemId]) });
        }
        sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
        existingMap[itemId] = targetRow;
        rbTgUpdated++;
      } else if (dedupeByKey && compKeyNew && appendIndexByKey[compKeyNew] !== undefined) {
        rowsToAppend[appendIndexByKey[compKeyNew]] = rowValues;
      } else {
        if (dedupeByKey && compKeyNew) {
          appendIndexByKey[compKeyNew] = rowsToAppend.length;
        }
        rowsToAppend.push(rowValues);
        rbTgInserted.push(itemId);
        rbTgAdded++;
      }
      savedIds.push(itemId);
    });

    if (rowsToAppend.length > 0) {
      var startRow = Math.max(2, sheet.getLastRow() + 1);
      sheet.getRange(startRow, 1, rowsToAppend.length, hm.headers.length).setValues(rowsToAppend);
    }

    var first = rawItems[0] || {};
    var isTgBatchImport = rawItems.length > 1 || Boolean(payload && payload.dedupeByKey);
    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: actorRole,
      module: 'Tanggungan Kafalah',
      action: rawItems.length > 5 ? 'IMPOR' : 'EDIT',
      targetId: String(first.daiId || savedIds[0] || ''),
      summary: rawItems.length > 5
        ? ('Simpan batch ' + savedIds.length + ' data Tanggungan Kafalah')
        : ('Simpan ' + savedIds.length + ' data Tanggungan Kafalah (' + String(first.kategori || '-') + ') untuk ' + String(first.namaDai || first.daiId || '-')),
      status: 'BERHASIL'
    });

    if (savedIds.length > 0) {
      recordRollbackBatch_(ss, {
        actorId: actorId,
        actorName: actorName,
        actorRole: actorRole,
        module: 'Tanggungan Kafalah',
        operationType: isTgBatchImport ? 'IMPORT' : 'PENCATATAN',
        actionLabel: isTgBatchImport ? 'Impor Massal Tanggungan' : (rbTgUpdated > 0 ? 'Edit Tanggungan' : 'Tambah Tanggungan'),
        fileName: String((payload && payload.fileName) || ''),
        summary: isTgBatchImport
          ? ('Impor/simpan ' + savedIds.length + ' data Tanggungan Kafalah (' + rbTgAdded + ' baru, ' + rbTgUpdated + ' diperbarui)')
          : ('Catat Tanggungan Kafalah (' + String(first.kategori || '-') + ') · ' + String(first.namaDai || first.daiId || '-')),
        totalCount: savedIds.length,
        addedCount: rbTgAdded,
        updatedCount: rbTgUpdated,
        rollbackPayload: {
          version: 1,
          previewSamples: rbTgSamples,
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'TanggunganKafalah',
            keyCol: 'id',
            caseInsensitive: false,
            insertedKeys: rbTgInserted,
            previousRows: rbTgPrev
          }]
        }
      });
    }

    if (payload && payload.skipReturnItems) {
      return {
        ok: true,
        savedCount: savedIds.length,
        savedIds: savedIds,
        timestamp: nowWita_()
      };
    }

    var fresh = listKafalahTanggungan_();
    return {
      ok: true,
      savedCount: savedIds.length,
      savedIds: savedIds,
      items: fresh.items || [],
      config: fresh.config,
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan data tanggungan kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteKafalahTanggungan_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var targetId = String((payload && payload.id) || '').replace(/^'+/, '').trim();
    if (!targetId) return { ok: false, error: 'ID data tanggungan kafalah kosong.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'TanggunganKafalah');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, items: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var idColIdx = colIdx_(hm, 'id');
    var deleted = false;
    var rbDeletedTgRow = null;
    var rbDeletedTgSample = targetId;
    if (idColIdx >= 0) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (String(vals[i][idColIdx] || '').replace(/^'+/, '').trim() === targetId) {
          rbDeletedTgRow = {
            key: targetId,
            headers: hm.headers.slice(),
            row: serializeRowForRollback_(vals[i])
          };
          var nmColTg = colIdx_(hm, 'namaDai');
          var katColTg = colIdx_(hm, 'kategori');
          rbDeletedTgSample = (nmColTg >= 0 ? String(vals[i][nmColTg] || targetId) : targetId) +
            (katColTg >= 0 ? (' · ' + String(vals[i][katColTg] || '-')) : '');
          sheet.deleteRow(i + 2);
          deleted = true;
          break;
        }
      }
    }

    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Super Admin'),
      actorRole: String((payload && payload.actorRole) || 'super_admin'),
      module: 'Tanggungan Kafalah',
      action: 'HAPUS',
      targetId: targetId,
      summary: 'Hapus data Tanggungan Kafalah ID ' + targetId + (deleted ? '' : ' (tidak ditemukan)'),
      status: 'BERHASIL'
    });

    if (deleted && rbDeletedTgRow) {
      recordRollbackBatch_(ss, {
        actorId: String((payload && payload.actorId) || 'ADMIN'),
        actorName: String((payload && payload.actorName) || 'Super Admin'),
        actorRole: String((payload && payload.actorRole) || 'super_admin'),
        module: 'Tanggungan Kafalah',
        operationType: 'PENCATATAN',
        actionLabel: 'Hapus Tanggungan Kafalah',
        summary: 'Hapus data Tanggungan Kafalah: ' + rbDeletedTgSample,
        totalCount: 1,
        deletedCount: 1,
        rollbackPayload: {
          version: 1,
          previewSamples: [rbDeletedTgSample],
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'TanggunganKafalah',
            keyCol: 'id',
            caseInsensitive: false,
            insertedKeys: [],
            previousRows: [rbDeletedTgRow]
          }]
        }
      });
    }

    var fresh = listKafalahTanggungan_();
    return {
      ok: true,
      deleted: deleted,
      items: fresh.items || [],
      config: fresh.config,
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus data tanggungan kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PENYALURAN KAFALAH BULANAN (22_Penyaluran_Kafalah)
   Validasi utama via Rekening Berkah Mobile -> otomatis memetakan ID Dai
   ============================================================================ */

function isPenyaluranManagerRole_(role) {
  var r = String(role || '').trim().toLowerCase();
  return r === 'super_admin' || r === 'admin' || r === 'admin_muslimah' || r === 'pj_transfer';
}

function normalizeRekeningDigitsGas_(val) {
  return String(val === undefined || val === null ? '' : val)
    .replace(/^'+/, '')
    .replace(/\D/g, '');
}

function formatSheetDateYmdGas_(val) {
  if (val === undefined || val === null || val === '') return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd');
  }
  var s = String(val).replace(/^'+/, '').trim();
  if (!s) return '';
  var mIso = s.match(/^(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (mIso) {
    return mIso[1] + '-' + ('0' + Number(mIso[2])).slice(-2) + '-' + ('0' + Number(mIso[3])).slice(-2);
  }
  var mDmy = s.match(/^(\d{1,2})[-\/](\d{1,2})[-\/](\d{4})/);
  if (mDmy) {
    return mDmy[3] + '-' + ('0' + Number(mDmy[2])).slice(-2) + '-' + ('0' + Number(mDmy[1])).slice(-2);
  }
  var parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    return Utilities.formatDate(parsed, 'Asia/Makassar', 'yyyy-MM-dd');
  }
  return s;
}

function buildRekeningBerkahLookupMap_(ss) {
  var byRek = {};
  var byDaiId = {};
  try {
    var sdmSheet = resolveSheet_(ss, 'SDM');
    if (sdmSheet && sdmSheet.getLastRow() >= 2) {
      var sdmHm = getHeaderMap_(sdmSheet);
      var sdmRows = sdmSheet.getRange(2, 1, sdmSheet.getLastRow() - 1, sdmHm.headers.length).getValues();
      sdmRows.forEach(function(row) {
        var idVal = sdmHm.map.id !== undefined ? String(row[sdmHm.map.id] || '').replace(/^'+/, '').trim() : '';
        if (!idVal) return;
        var namaVal = sdmHm.map.namaLengkap !== undefined ? String(row[sdmHm.map.namaLengkap] || '').trim() : '';
        var rawGender = sdmHm.map.gender !== undefined ? String(row[sdmHm.map.gender] || '').trim().toUpperCase() : '';
        var genderVal = rawGender === 'P' ? 'P' : (rawGender === 'L' ? 'L' : (/^SDA/i.test(idVal) ? 'P' : 'L'));
        var rekVal = '';
        if (sdmHm.map.profilJson !== undefined && row[sdmHm.map.profilJson]) {
          try {
            var pObj = JSON.parse(String(row[sdmHm.map.profilJson]));
            if (pObj && pObj.rekeningBerkahMobile) {
              rekVal = normalizeRekeningDigitsGas_(pObj.rekeningBerkahMobile);
            }
          } catch (eP) {}
        }
        var keyUpper = idVal.toUpperCase();
        byDaiId[keyUpper] = {
          daiId: idVal,
          namaDai: namaVal,
          gender: genderVal,
          rekeningBerkah: rekVal
        };
        if (rekVal) {
          byRek[rekVal] = byDaiId[keyUpper];
        }
      });
    }

    var profSheet = resolveSheet_(ss, 'Update_Profil');
    if (profSheet && profSheet.getLastRow() >= 2) {
      var profHm = getHeaderMap_(profSheet);
      var profRows = profSheet.getRange(2, 1, profSheet.getLastRow() - 1, profHm.headers.length).getValues();
      profRows.forEach(function(row) {
        var idVal = profHm.map.dai_id !== undefined ? String(row[profHm.map.dai_id] || '').replace(/^'+/, '').trim() : '';
        if (!idVal) return;
        var rekVal = profHm.map.rekening_berkah_mobile !== undefined
          ? normalizeRekeningDigitsGas_(row[profHm.map.rekening_berkah_mobile])
          : '';
        var namaProf = '';
        if (profHm.map.nama_lengkap_beserta_gelar !== undefined && row[profHm.map.nama_lengkap_beserta_gelar]) {
          namaProf = String(row[profHm.map.nama_lengkap_beserta_gelar]).trim();
        } else if (profHm.map.nama_lengkap_tanpa_gelar !== undefined && row[profHm.map.nama_lengkap_tanpa_gelar]) {
          namaProf = String(row[profHm.map.nama_lengkap_tanpa_gelar]).trim();
        }
        var keyUpper = idVal.toUpperCase();
        var existing = byDaiId[keyUpper] || {
          daiId: idVal,
          namaDai: namaProf,
          gender: /^SDA/i.test(idVal) ? 'P' : 'L',
          rekeningBerkah: ''
        };
        if (namaProf && !existing.namaDai) existing.namaDai = namaProf;
        if (rekVal) existing.rekeningBerkah = rekVal;
        byDaiId[keyUpper] = existing;
        if (rekVal) {
          byRek[rekVal] = existing;
        }
      });
    }
  } catch (eLookup) {
    Logger.log('buildRekeningBerkahLookupMap_ warn: ' + eLookup);
  }
  return { byRek: byRek, byDaiId: byDaiId };
}

function ensurePenyaluranTextColumns_(sheet, hm, extraRows) {
  var textCols = ['id', 'daiId', 'rekeningBerkah', 'bulan', 'tanggalPenyaluran'];
  var maxRows = Math.max(sheet.getLastRow() + (extraRows || 5), 20);
  textCols.forEach(function(colName) {
    var colZero = hm && hm.map ? hm.map[colName] : undefined;
    if (colZero !== undefined) {
      try {
        sheet.getRange(2, colZero + 1, maxRows, 1).setNumberFormat('@');
      } catch (eFmt) {}
    }
  });
}

function listPenyaluranKafalah_(payload) {
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PenyaluranKafalah', SAPADAI_SHEETS.PenyaluranKafalah);
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastRow < 2 || lastCol < 1) {
      return { ok: true, items: [], timestamp: nowWita_() };
    }
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function(h) { return String(h || '').trim(); });
    var idx = {};
    headers.forEach(function(h, i) { if (h) idx[h] = i; });

    var actorRole = String((payload && payload.actorRole) || '').trim().toLowerCase();
    var actorIdUpper = String((payload && payload.actorId) || '').trim().toUpperCase();
    var filterBulan = payload && payload.bulan ? formatSheetYmValue_(payload.bulan) : '';

    var items = [];
    var missingIdUpdates = [];
    var tsSeed = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyMMddHHmm');
    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var idVal = idx.id !== undefined ? String(row[idx.id] || '').replace(/^'+/, '').trim() : '';
      var daiIdVal = idx.daiId !== undefined ? String(row[idx.daiId] || '').replace(/^'+/, '').trim() : '';
      var rekVal = idx.rekeningBerkah !== undefined ? normalizeRekeningDigitsGas_(row[idx.rekeningBerkah]) : '';
      if (!idVal && !daiIdVal && !rekVal) continue;
      if (!idVal) {
        var cleanSuffix = (daiIdVal || rekVal || 'DAI').replace(/[^A-Za-z0-9]/g, '').slice(-4);
        idVal = 'PKF-' + tsSeed + '-' + (r + 1) + '-' + cleanSuffix;
        if (idx.id !== undefined) {
          missingIdUpdates.push({ rowNum: r + 1, idVal: idVal });
        }
      }
      var rawGender = idx.gender !== undefined ? String(row[idx.gender] || '').trim().toUpperCase() : '';
      var genderVal = rawGender === 'P' ? 'P' : (rawGender === 'L' ? 'L' : (/^SDA/i.test(daiIdVal) ? 'P' : 'L'));
      var bulanVal = idx.bulan !== undefined ? formatSheetYmValue_(row[idx.bulan]) : '';
      if (filterBulan && bulanVal !== filterBulan) continue;

      if ((actorRole === 'dai' || actorRole === 'daiyah') && actorIdUpper) {
        if (daiIdVal.toUpperCase() !== actorIdUpper) continue;
      } else if (actorRole === 'admin' && genderVal !== 'L') {
        continue;
      } else if (actorRole === 'admin_muslimah' && genderVal !== 'P') {
        continue;
      }

      var sumberRaw = idx.sumber !== undefined ? String(row[idx.sumber] || '').trim().toLowerCase() : '';
      items.push({
        id: idVal,
        daiId: daiIdVal,
        namaDai: idx.namaDai !== undefined ? String(row[idx.namaDai] || '').trim() : '',
        gender: genderVal,
        rekeningBerkah: rekVal,
        bulan: bulanVal,
        tanggalPenyaluran: idx.tanggalPenyaluran !== undefined ? formatSheetDateYmdGas_(row[idx.tanggalPenyaluran]) : '',
        nominal: idx.nominal !== undefined ? parseSignedRupiahGas_(row[idx.nominal]) : 0,
        keterangan: idx.keterangan !== undefined ? String(row[idx.keterangan] || '').trim() : '',
        sumber: sumberRaw === 'import' ? 'import' : 'manual',
        createdAt: idx.createdAt !== undefined ? String(row[idx.createdAt] || '').trim() : '',
        createdBy: idx.createdBy !== undefined ? String(row[idx.createdBy] || '').trim() : '',
        updatedAt: idx.updatedAt !== undefined ? String(row[idx.updatedAt] || '').trim() : '',
        updatedBy: idx.updatedBy !== undefined ? String(row[idx.updatedBy] || '').trim() : ''
      });
    }

    if (missingIdUpdates.length > 0 && idx.id !== undefined) {
      var lock = LockService.getScriptLock();
      if (lock.tryLock(2500)) {
        try {
          var idColNum = idx.id + 1;
          var colRange = sheet.getRange(2, idColNum, lastRow - 1, 1);
          colRange.setNumberFormat('@');
          var colVals = colRange.getValues();
          missingIdUpdates.forEach(function(u) {
            var arrIdx = u.rowNum - 2;
            if (arrIdx >= 0 && arrIdx < colVals.length && !String(colVals[arrIdx][0] || '').trim()) {
              colVals[arrIdx][0] = "'" + u.idVal;
            }
          });
          colRange.setValues(colVals);
        } catch (eAutoId) {
        } finally {
          lock.releaseLock();
        }
      }
    }

    return { ok: true, items: items, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal membaca data penyaluran kafalah: ' + err.message, items: [] };
  }
}

function upsertPenyaluranKafalah_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var actorRole = String((payload && payload.actorRole) || '').trim().toLowerCase();
    if (!isPenyaluranManagerRole_(actorRole)) {
      return { ok: false, error: 'Akses ditolak: hanya Super Admin, Admin, Admin Muslimah, dan PJ Transfer Kafalah yang dapat mencatat penyaluran kafalah.' };
    }

    var rawItems = Array.isArray(payload && payload.items)
      ? payload.items
      : (payload && payload.item ? [payload.item] : (payload && (payload.id || payload.daiId || payload.rekeningBerkah) ? [payload] : []));

    if (rawItems.length === 0) {
      return { ok: false, error: 'Tidak ada data penyaluran kafalah yang dikirim.' };
    }

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PenyaluranKafalah', SAPADAI_SHEETS.PenyaluranKafalah);
    var hm = getHeaderMap_(sheet);
    ensurePenyaluranTextColumns_(sheet, hm, rawItems.length + 10);

    var lookup = buildRekeningBerkahLookupMap_(ss);

    var idColZero = colIdx_(hm, 'id');
    var lastRow = sheet.getLastRow();
    var existingMap = {};
    var existingPkfRawById = {};
    if (lastRow >= 2 && idColZero >= 0) {
      var allExisting = sheet.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
      for (var i = 0; i < allExisting.length; i++) {
        var keyId = String(allExisting[i][idColZero] || '').replace(/^'+/, '').trim();
        if (keyId) {
          existingMap[keyId] = i + 2;
          existingPkfRawById[keyId] = allExisting[i];
        }
      }
    }

    var now = nowWita_();
    var actorId = String((payload && payload.actorId) || 'ADMIN');
    var actorName = String((payload && payload.actorName) || 'Admin');
    var savedIds = [];
    var skippedErrors = [];
    var rowsToAppend = [];
    var rbPkfInserted = [];
    var rbPkfPrev = [];
    var rbPkfCaptured = {};
    var rbPkfSamples = [];
    var rbPkfAdded = 0;
    var rbPkfUpdated = 0;
    var rbPkfTotalNominal = 0;

    rawItems.forEach(function(src, idxItem) {
      if (!src || typeof src !== 'object') return;
      var rekClean = normalizeRekeningDigitsGas_(src.rekeningBerkah);
      var daiIdClean = String(src.daiId || '').replace(/^'+/, '').trim();
      var namaClean = String(src.namaDai || '').trim();
      var genderRaw = String(src.gender || '').trim().toUpperCase();

      // Validasi utama: Rekening Berkah -> otomatis melacak ID Dai, Nama Dai, dan Gender
      var matchedProfile = rekClean && lookup.byRek[rekClean] ? lookup.byRek[rekClean] : null;
      if (!matchedProfile && daiIdClean && lookup.byDaiId[daiIdClean.toUpperCase()]) {
        matchedProfile = lookup.byDaiId[daiIdClean.toUpperCase()];
      }
      if (matchedProfile) {
        daiIdClean = matchedProfile.daiId || daiIdClean;
        namaClean = matchedProfile.namaDai || namaClean;
        genderRaw = matchedProfile.gender || genderRaw;
        if (!rekClean && matchedProfile.rekeningBerkah) {
          rekClean = matchedProfile.rekeningBerkah;
        }
      }

      if (!daiIdClean) {
        skippedErrors.push('Baris #' + (idxItem + 1) + ': Rekening Berkah / ID Dai tidak terdaftar.');
        return;
      }

      var genderClean = genderRaw === 'P' ? 'P' : (genderRaw === 'L' ? 'L' : (/^SDA/i.test(daiIdClean) ? 'P' : 'L'));
      if (actorRole === 'admin' && genderClean !== 'L') {
        skippedErrors.push('Baris #' + (idxItem + 1) + ' (' + daiIdClean + '): Di luar cakupan Admin (khusus Dai Ikhwan).');
        return;
      }
      if (actorRole === 'admin_muslimah' && genderClean !== 'P') {
        skippedErrors.push('Baris #' + (idxItem + 1) + ' (' + daiIdClean + '): Di luar cakupan Admin Muslimah (khusus Daiyah).');
        return;
      }

      var bulanClean = formatSheetYmValue_(src.bulan);
      if (!bulanClean) {
        skippedErrors.push('Baris #' + (idxItem + 1) + ' (' + daiIdClean + '): Bulan penyaluran tidak valid.');
        return;
      }

      var nominalNum = parseSignedRupiahGas_(src.nominal);
      if (!nominalNum || nominalNum === 0) {
        skippedErrors.push('Baris #' + (idxItem + 1) + ' (' + daiIdClean + '): Nominal penyaluran tidak boleh Rp 0.');
        return;
      }

      var tanggalClean = formatSheetDateYmdGas_(src.tanggalPenyaluran) || Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyy-MM-dd');
      var itemId = String(src.id || '').replace(/^'+/, '').trim();
      var targetRow = itemId ? (existingMap[itemId] || -1) : -1;
      if (!itemId) {
        itemId = 'PKF-' + Date.now() + '-' + idxItem + '-' + Math.floor(Math.random() * 1000);
      }

      var sumberClean = String(src.sumber || '').trim().toLowerCase() === 'import' ? 'import' : 'manual';
      var record = {
        id: "'" + itemId,
        daiId: "'" + daiIdClean,
        namaDai: namaClean,
        gender: genderClean,
        rekeningBerkah: rekClean ? ("'" + rekClean) : '',
        bulan: "'" + bulanClean,
        tanggalPenyaluran: "'" + tanggalClean,
        nominal: nominalNum,
        keterangan: String(src.keterangan || '').trim(),
        sumber: sumberClean,
        createdAt: String(src.createdAt || '') || now,
        createdBy: String(src.createdBy || '') || actorName,
        updatedAt: now,
        updatedBy: actorName
      };

      var rowValues = hm.headers.map(function(h) {
        var k = String(h || '').trim();
        var v = record[k];
        return v === undefined || v === null ? '' : v;
      });

      rbPkfTotalNominal += nominalNum;
      if (rbPkfSamples.length < 10) {
        rbPkfSamples.push((namaClean || daiIdClean) + ' · ' + bulanClean + ' · Rp ' + Number(nominalNum).toLocaleString('id-ID'));
      }
      if (targetRow >= 2) {
        if (existingPkfRawById[itemId] && !rbPkfCaptured[itemId]) {
          rbPkfCaptured[itemId] = true;
          rbPkfPrev.push({ key: itemId, headers: hm.headers.slice(), row: serializeRowForRollback_(existingPkfRawById[itemId]) });
        }
        sheet.getRange(targetRow, 1, 1, rowValues.length).setValues([rowValues]);
        existingMap[itemId] = targetRow;
        rbPkfUpdated++;
      } else {
        rowsToAppend.push(rowValues);
        rbPkfInserted.push(itemId);
        rbPkfAdded++;
      }
      savedIds.push(itemId);
    });

    if (rowsToAppend.length > 0) {
      var startRow = Math.max(2, sheet.getLastRow() + 1);
      sheet.getRange(startRow, 1, rowsToAppend.length, hm.headers.length).setValues(rowsToAppend);
    }

    if (savedIds.length === 0) {
      return {
        ok: false,
        error: skippedErrors.length > 0 ? skippedErrors.slice(0, 5).join(' | ') : 'Tidak ada baris penyaluran yang valid untuk disimpan.'
      };
    }

    var first = rawItems[0] || {};
    var isPkfImport = rawItems.length > 1 || String(first.sumber || '').toLowerCase() === 'import' || Boolean(payload && payload.fileName);
    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: actorRole,
      module: 'Penyaluran Kafalah',
      action: rawItems.length > 1 ? 'IMPORT' : 'TAMBAH',
      targetId: String(first.daiId || savedIds[0] || ''),
      summary: rawItems.length > 1
        ? ('Impor/simpan ' + savedIds.length + ' transaksi Penyaluran Kafalah')
        : ('Catat Penyaluran Kafalah Rp ' + Number(first.nominal || 0).toLocaleString('id-ID') + ' untuk ' + String(first.namaDai || first.daiId || '-') + ' (' + String(first.bulan || '-') + ')'),
      status: 'BERHASIL'
    });

    recordRollbackBatch_(ss, {
      actorId: actorId,
      actorName: actorName,
      actorRole: actorRole,
      module: 'Penyaluran Kafalah',
      operationType: isPkfImport ? 'IMPORT' : 'PENCATATAN',
      actionLabel: isPkfImport ? 'Impor Penyaluran Kafalah' : (rbPkfUpdated > 0 ? 'Edit Penyaluran Kafalah' : 'Catat Penyaluran Kafalah'),
      fileName: String((payload && payload.fileName) || ''),
      summary: isPkfImport
        ? ('Impor ' + savedIds.length + ' transaksi Penyaluran Kafalah (Total Rp ' + Number(rbPkfTotalNominal).toLocaleString('id-ID') + ')')
        : ('Catat Penyaluran Kafalah Rp ' + Number(first.nominal || 0).toLocaleString('id-ID') + ' · ' + String(first.namaDai || first.daiId || '-') + ' (' + String(first.bulan || '-') + ')'),
      totalCount: savedIds.length,
      addedCount: rbPkfAdded,
      updatedCount: rbPkfUpdated,
      rollbackPayload: {
        version: 1,
        previewSamples: rbPkfSamples,
        ops: [{
          type: 'sheet_rows',
          sheetKey: 'PenyaluranKafalah',
          keyCol: 'id',
          caseInsensitive: false,
          insertedKeys: rbPkfInserted,
          previousRows: rbPkfPrev
        }]
      }
    });

    var fresh = listPenyaluranKafalah_({ actorRole: actorRole, actorId: actorId });
    return {
      ok: true,
      savedCount: savedIds.length,
      savedIds: savedIds,
      skippedErrors: skippedErrors,
      items: fresh.items || [],
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan data penyaluran kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deletePenyaluranKafalah_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var actorRole = String((payload && payload.actorRole) || '').trim().toLowerCase();
    if (!isPenyaluranManagerRole_(actorRole)) {
      return { ok: false, error: 'Akses ditolak: hanya Super Admin, Admin, Admin Muslimah, dan PJ Transfer Kafalah yang dapat menghapus data penyaluran kafalah.' };
    }
    var targetId = String((payload && payload.id) || '').replace(/^'+/, '').trim();
    if (!targetId) return { ok: false, error: 'ID data penyaluran kafalah kosong.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'PenyaluranKafalah');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, items: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var idCol = colIdx_(hm, 'id');
    var genderCol = colIdx_(hm, 'gender');
    var daiIdCol = colIdx_(hm, 'daiId');
    var deleted = false;
    var rbDeletedPkfRow = null;
    var rbDeletedPkfSample = targetId;
    if (idCol >= 0) {
      var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
      for (var i = vals.length - 1; i >= 0; i--) {
        if (String(vals[i][idCol] || '').replace(/^'+/, '').trim() === targetId) {
          var rowGenderRaw = genderCol >= 0 ? String(vals[i][genderCol] || '').trim().toUpperCase() : '';
          var rowDaiId = daiIdCol >= 0 ? String(vals[i][daiIdCol] || '').replace(/^'+/, '').trim() : '';
          var rowGender = rowGenderRaw === 'P' ? 'P' : (rowGenderRaw === 'L' ? 'L' : (/^SDA/i.test(rowDaiId) ? 'P' : 'L'));
          if (actorRole === 'admin' && rowGender !== 'L') {
            return { ok: false, error: 'Akses ditolak: Admin hanya dapat menghapus penyaluran kafalah Dai Ikhwan.' };
          }
          if (actorRole === 'admin_muslimah' && rowGender !== 'P') {
            return { ok: false, error: 'Akses ditolak: Admin Muslimah hanya dapat menghapus penyaluran kafalah Daiyah.' };
          }
          rbDeletedPkfRow = {
            key: targetId,
            headers: hm.headers.slice(),
            row: serializeRowForRollback_(vals[i])
          };
          var nmColP = colIdx_(hm, 'namaDai');
          var blnColP = colIdx_(hm, 'bulan');
          var nomColP = colIdx_(hm, 'nominal');
          rbDeletedPkfSample = (nmColP >= 0 ? String(vals[i][nmColP] || rowDaiId) : rowDaiId) +
            ' · ' + (blnColP >= 0 ? formatSheetYmValue_(vals[i][blnColP]) : '-') +
            ' · Rp ' + (nomColP >= 0 ? Number(parseSignedRupiahGas_(vals[i][nomColP]) || 0).toLocaleString('id-ID') : '0');
          sheet.deleteRow(i + 2);
          deleted = true;
          break;
        }
      }
    }

    logActivity_({
      actorId: String((payload && payload.actorId) || 'ADMIN'),
      actorName: String((payload && payload.actorName) || 'Admin'),
      actorRole: actorRole,
      module: 'Penyaluran Kafalah',
      action: 'HAPUS',
      targetId: targetId,
      summary: 'Hapus transaksi Penyaluran Kafalah ID ' + targetId + (deleted ? '' : ' (tidak ditemukan)'),
      status: 'BERHASIL'
    });

    if (deleted && rbDeletedPkfRow) {
      recordRollbackBatch_(ss, {
        actorId: String((payload && payload.actorId) || 'ADMIN'),
        actorName: String((payload && payload.actorName) || 'Admin'),
        actorRole: actorRole,
        module: 'Penyaluran Kafalah',
        operationType: 'PENCATATAN',
        actionLabel: 'Hapus Penyaluran Kafalah',
        summary: 'Hapus transaksi Penyaluran Kafalah: ' + rbDeletedPkfSample,
        totalCount: 1,
        deletedCount: 1,
        rollbackPayload: {
          version: 1,
          previewSamples: [rbDeletedPkfSample],
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'PenyaluranKafalah',
            keyCol: 'id',
            caseInsensitive: false,
            insertedKeys: [],
            previousRows: [rbDeletedPkfRow]
          }]
        }
      });
    }

    var fresh = listPenyaluranKafalah_({ actorRole: actorRole, actorId: String((payload && payload.actorId) || '') });
    return {
      ok: true,
      deleted: deleted,
      items: fresh.items || [],
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus data penyaluran kafalah: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function saveLeaveWithFiles_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var leave = (payload && payload.leave) ? Object.assign({}, payload.leave) : Object.assign({}, payload || {});
    var files = Array.isArray(payload && payload.files) ? payload.files : [];
    delete leave.files;

    // Validasi server-side: Dai/Daiyah tidak aktif tidak dapat mengajukan/mengedit perizinan (kecuali Admin/Super Admin)
    var actorRoleLeave = String((payload && payload.actorRole) || '').trim().toLowerCase();
    var isManagerLeave =
      actorRoleLeave === 'super_admin' ||
      actorRoleLeave === 'admin' ||
      actorRoleLeave === 'admin_muslimah';
    var leaveUserId = String(leave.userId || (payload && payload.actorId) || '').trim().toUpperCase();
    if (!isManagerLeave && leaveUserId && leaveUserId !== SUPER_ADMIN_PRIMARY_ID) {
      var leaveActiveCheck = isDaiActiveForAuth_(leaveUserId, '', actorRoleLeave);
      if (!leaveActiveCheck.active) {
        return {
          ok: false,
          error: 'Status akun Anda saat ini tidak aktif (' + leaveActiveCheck.status + '). Pengajuan atau perubahan perizinan dinonaktifkan. Silakan hubungi Lajnah Dai.'
        };
      }
    }

    if (!leave.id) {
      leave.id = 'IZN-' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd-HHmmss');
    }
    if (!leave.tanggalPengajuan) {
      leave.tanggalPengajuan = todayWita_();
    }

    // Hitung durasi inklusif otomatis jika tanggal mulai & selesai valid
    if (leave.tanggalMulai && leave.tanggalSelesai) {
      var d1 = new Date(String(leave.tanggalMulai) + 'T00:00:00Z');
      var d2 = new Date(String(leave.tanggalSelesai) + 'T00:00:00Z');
      if (!isNaN(d1.getTime()) && !isNaN(d2.getTime()) && d2.getTime() >= d1.getTime()) {
        leave.durasiHari = Math.floor((d2.getTime() - d1.getTime()) / 86400000) + 1;
      }
    }

    // Jika status berubah menjadi Disetujui / Ditolak dan belum ada tanggalKeputusan
    if ((leave.status === 'Disetujui' || leave.status === 'Ditolak') && !leave.tanggalKeputusan) {
      leave.tanggalKeputusan = Utilities.formatDate(new Date(), 'Asia/Makassar', 'dd/MM/yyyy HH:mm:ss');
    }

    // Upload maksimal 2 foto bukti persetujuan pimpinan ke Google Drive (Draf + Folder Perizinan)
    var existingUrls = String(leave.lampiranUrl || '')
      .split(/[\n,|]+/)
      .map(function(s) { return s.trim(); })
      .filter(function(s) { return /^https?:\/\//i.test(s); });

    if (files.length > 0) {
      var targetFolder = DriveApp.getFolderById(getPerizinanFolderId_());
      var drafFolder = null;
      try {
        drafFolder = DriveApp.getFolderById(getDrafFolderId_());
      } catch (eDraf) {
        drafFolder = null;
      }

      var maxUpload = Math.min(files.length, 2);
      var safeName = String(leave.namaPemohon || leave.userId || 'DAI').replace(/[\\/:*?"<>|]/g, '').trim();
      var safeId = String(leave.userId || 'DAI').replace(/[^a-zA-Z0-9_-]/g, '');
      var safeTgl = String(leave.tanggalMulai || todayWita_()).replace(/[^0-9-]/g, '');
      var stampPrefix = Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd_HHmmss');

      for (var i = 0; i < maxUpload; i++) {
        var f = files[i];
        if (!f || !f.base64) continue;
        var b64 = String(f.base64);
        var mimeType = String(f.mimeType || 'image/jpeg');
        var dataUriMatch = b64.match(/^data:([^;]+);base64,(.+)$/);
        if (dataUriMatch) {
          mimeType = dataUriMatch[1] || mimeType;
          b64 = dataUriMatch[2];
        }
        var bytes = Utilities.base64Decode(b64);
        var ext = inferImageExt_(mimeType, f.name || 'bukti.jpg');
        var rawFileName = stampPrefix + '_' + safeId + '_' + (String(f.name || ('bukti_' + (i + 1) + ext)));
        var formattedName = 'IZIN - ' + safeTgl + ' - ' + safeId + ' - ' + safeName + ' - ' + (existingUrls.length + 1) + ext;

        var blob = Utilities.newBlob(bytes, mimeType, formattedName);
        if (drafFolder) {
          try {
            drafFolder.createFile(Utilities.newBlob(bytes, mimeType, rawFileName));
          } catch (eCopy) {}
        }
        var created = targetFolder.createFile(blob);
        try {
          created.setSharing(DriveApp.Access.ANYONE_WITH_LINK, DriveApp.Permission.VIEW);
        } catch (eShare) {}
        existingUrls.push('https://drive.google.com/file/d/' + created.getId() + '/view?usp=drivesdk');
      }
    }

    leave.lampiranUrl = existingUrls.slice(0, 2).join(', ');
    var ssLeave = getSpreadsheet_();
    var rbLeavePrevRow = null;
    try {
      var leaveSh = resolveSheet_(ssLeave, 'Perizinan');
      if (leaveSh && leaveSh.getLastRow() >= 2) {
        var leaveHm = getHeaderMap_(leaveSh);
        var lIdCol = colIdx_(leaveHm, 'id');
        if (lIdCol >= 0) {
          var lVals = leaveSh.getRange(2, 1, leaveSh.getLastRow() - 1, leaveHm.headers.length).getValues();
          for (var li = 0; li < lVals.length; li++) {
            if (String(lVals[li][lIdCol] || '').replace(/^'+/, '').trim() === String(leave.id || '').trim()) {
              rbLeavePrevRow = { key: String(leave.id), headers: leaveHm.headers.slice(), row: serializeRowForRollback_(lVals[li]) };
              break;
            }
          }
        }
      }
    } catch (eLeaveRb) {}
    var res = upsertById_('Perizinan', 'id', leave);

    logActivity_({
      actorId: String((payload && payload.actorId) || leave.userId || 'USER'),
      actorName: String((payload && payload.actorName) || leave.namaPemohon || 'Pemohon'),
      actorRole: String((payload && payload.actorRole) || 'user'),
      module: 'Perizinan',
      action: leave.status === 'Menunggu' ? 'TAMBAH' : 'EDIT',
      targetId: String(leave.id || ''),
      summary: 'Perizinan ' + String(leave.jenisPengajuan || '') + ' (' + String(leave.durasiHari || 1) + ' hr · ' + String(leave.status || '-') + ')',
      status: res.ok ? 'BERHASIL' : 'GAGAL'
    });

    if (res && res.ok) {
      recordRollbackBatch_(ssLeave, {
        actorId: String((payload && payload.actorId) || leave.userId || 'USER'),
        actorName: String((payload && payload.actorName) || leave.namaPemohon || 'Pemohon'),
        actorRole: String((payload && payload.actorRole) || 'user'),
        module: 'Perizinan',
        operationType: 'PENCATATAN',
        actionLabel: rbLeavePrevRow ? 'Perbarui Perizinan' : 'Pengajuan Perizinan',
        summary: 'Perizinan ' + String(leave.namaPemohon || leave.userId || '-') + ' · ' + String(leave.jenisPengajuan || '-') + ' (' + String(leave.status || '-') + ')',
        totalCount: 1,
        addedCount: rbLeavePrevRow ? 0 : 1,
        updatedCount: rbLeavePrevRow ? 1 : 0,
        rollbackPayload: {
          version: 1,
          previewSamples: [String(leave.namaPemohon || leave.userId || '-') + ' · ' + String(leave.jenisPengajuan || '-') + ' (' + String(leave.status || '-') + ')'],
          ops: [{
            type: 'sheet_rows',
            sheetKey: 'Perizinan',
            keyCol: 'id',
            caseInsensitive: false,
            insertedKeys: rbLeavePrevRow ? [] : [String(leave.id)],
            previousRows: rbLeavePrevRow ? [rbLeavePrevRow] : []
          }]
        }
      });
    }

    return { ok: true, id: leave.id, leave: leave, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengajuan perizinan: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   VERIFIKASI LAPORAN KINERJA (Sheet Riwayat_Verifikasi) & PEMBAGIAN VERIFIKATOR
   ============================================================================ */

function readChunkedJsonProp_(props, prefix, fallbackVal) {
  var count = parseInt(props.getProperty(prefix + '_COUNT') || '0', 10);
  var raw = '';
  if (count && count >= 1) {
    for (var i = 0; i < count; i++) {
      raw += (props.getProperty(prefix + '_' + i) || '');
    }
  } else {
    raw = props.getProperty(prefix) || '';
  }
  if (!raw) return fallbackVal;
  try {
    return JSON.parse(raw);
  } catch (e) {
    return fallbackVal;
  }
}

function writeChunkedJsonProp_(props, prefix, dataObj) {
  var serialized = JSON.stringify(dataObj);
  var prevCount = parseInt(props.getProperty(prefix + '_COUNT') || '0', 10);
  var chunkSize = 7000;
  var chunks = [];
  for (var i = 0; i < serialized.length; i += chunkSize) {
    chunks.push(serialized.substring(i, i + chunkSize));
  }
  if (chunks.length === 0) chunks.push('[]');
  var updates = {};
  updates[prefix + '_COUNT'] = String(chunks.length);
  for (var c = 0; c < chunks.length; c++) {
    updates[prefix + '_' + c] = chunks[c];
  }
  props.setProperties(updates, false);
  props.deleteProperty(prefix);
  for (var d = chunks.length; d < prevCount; d++) {
    props.deleteProperty(prefix + '_' + d);
  }
}

function listKinerjaVerifikasi_(bulanFilter) {
  try {
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'Riwayat_Verifikasi');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, records: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var range = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length);
    var values = range.getDisplayValues();
    var rawValues = range.getValues();
    var bulanCol = hm.map.bulan_laporan;
    var targetBulanKey = bulanFilter ? normalizeBulanCompare_(bulanFilter) : '';
    var records = [];

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var obj = {};
      for (var c = 0; c < hm.headers.length; c++) {
        var key = String(hm.headers[c] || '').trim();
        if (key) obj[key] = cleanSheetText_(row[c]);
      }
      var idDai = String(obj.id_dai || '').trim();
      var idLap = String(obj.id_laporan || '').trim();
      if (!idDai && !idLap) continue;
      var rawBulanCell = bulanCol !== undefined ? rawValues[i][bulanCol] : null;
      var rowYm = normalizeBulanCompare_(obj.bulan_laporan, rawBulanCell, idLap);
      if (targetBulanKey && rowYm !== targetBulanKey) {
        continue;
      }
      var normalizedBulan = (rowYm && /^\d{4}-\d{2}$/.test(rowYm))
        ? formatYmToIndoBulan_(rowYm)
        : String(obj.bulan_laporan || '').trim();
      records.push({
        timestamp: String(obj.timestamp || '').trim(),
        id_verifikator: String(obj.id_verifikator || '').trim(),
        nama_verifikator: String(obj.nama_verifikator || '').trim(),
        bulan_laporan: normalizedBulan,
        id_dai: idDai,
        id_laporan: idLap,
        status: String(obj.status || '').trim(),
        catatan: String(obj.catatan || '').trim()
      });
    }

    return { ok: true, records: records, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, records: [], error: 'Gagal membaca Riwayat_Verifikasi: ' + err.message };
  }
}

function saveKinerjaVerifikasi_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var idDai = String(payload.id_dai || '').trim();
    var idLaporan = String(payload.id_laporan || '').trim();
    var bulanLaporan = String(payload.bulan_laporan || '').trim();
    var rawStatus = String(payload.status || '').trim();
    if (!idDai || !idLaporan || !bulanLaporan) {
      return { ok: false, error: 'ID Dai, ID Laporan, dan Bulan Laporan wajib diisi.' };
    }
    var status = rawStatus.toLowerCase().indexOf('tolak') !== -1 ? 'Ditolak' : 'Diterima';
    var idVerifikator = String(payload.id_verifikator || '').trim() || 'ADMIN';
    var namaVerifikator = String(payload.nama_verifikator || '').trim() || 'Verifikator';
    var catatan = String(payload.catatan || '').trim();
    var ts = Utilities.formatDate(new Date(), 'Asia/Makassar', 'd/M/yyyy HH:mm:ss');

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Riwayat_Verifikasi', SAPADAI_SHEETS.Riwayat_Verifikasi);
    var hm = getHeaderMap_(sheet);

    var rowObj = {
      timestamp: ts,
      id_verifikator: idVerifikator,
      nama_verifikator: namaVerifikator,
      bulan_laporan: bulanLaporan,
      id_dai: idDai,
      id_laporan: idLaporan,
      status: status,
      catatan: catatan
    };
    var sheetRowObj = Object.assign({}, rowObj, {
      bulan_laporan: "'" + bulanLaporan.replace(/^'+/, '')
    });
    writeRowByHeaderMap_(sheet, hm, -1, sheetRowObj);

    logActivity_({
      actorId: idVerifikator,
      actorName: namaVerifikator,
      actorRole: String(payload.actor_role || 'admin'),
      module: 'Verifikasi Kinerja',
      action: 'EDIT',
      targetId: idLaporan,
      summary: status + ' laporan ' + bulanLaporan + ' milik ' + String(payload.nama_dai || idDai) + (catatan ? ' — ' + catatan.slice(0, 80) : ''),
      status: 'BERHASIL'
    });

    recordRollbackBatch_(ss, {
      actorId: idVerifikator,
      actorName: namaVerifikator,
      actorRole: String(payload.actor_role || 'admin'),
      module: 'Verifikasi Kinerja',
      operationType: 'PENCATATAN',
      actionLabel: 'Verifikasi Laporan (' + status + ')',
      summary: status + ' laporan ' + bulanLaporan + ' · ' + String(payload.nama_dai || idDai),
      totalCount: 1,
      addedCount: 1,
      rollbackPayload: {
        version: 1,
        previewSamples: [String(payload.nama_dai || idDai) + ' (' + idDai + ') · ' + bulanLaporan + ' · ' + status],
        ops: [{
          type: 'sheet_rows',
          sheetKey: 'Riwayat_Verifikasi',
          keyCol: 'id_laporan',
          caseInsensitive: false,
          insertedKeys: [],
          previousRows: [],
          deleteExactMatches: [{ cols: { timestamp: ts, id_laporan: idLaporan, id_dai: idDai, status: status } }]
        }]
      }
    });

    return { ok: true, record: rowObj, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan verifikasi laporan: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function getVerifikatorAssignments_() {
  try {
    var fromSheet = readSettingJsonFromSheet_('VERIFIKATOR_ASSIGNMENTS');
    if (Array.isArray(fromSheet)) {
      return {
        ok: true,
        assignments: fromSheet,
        timestamp: nowWita_()
      };
    }
    var props = PropertiesService.getScriptProperties();
    var data = readChunkedJsonProp_(props, 'VERIFIKATOR_ASSIGNMENTS_JSON', []);
    return {
      ok: true,
      assignments: Array.isArray(data) ? data : [],
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, assignments: [], error: 'Gagal membaca pembagian verifikator: ' + err.message };
  }
}

function saveVerifikatorAssignments_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var incoming = Array.isArray(payload && payload.assignments) ? payload.assignments : [];
    var cleaned = [];
    var seen = {};
    incoming.forEach(function(item) {
      if (!item) return;
      var adminId = String(item.adminUserId || item.verifikatorCode || '').trim().toUpperCase();
      if (!adminId || seen[adminId]) return;
      seen[adminId] = true;
      var ids = [];
      var seenDai = {};
      (Array.isArray(item.assignedDaiIds) ? item.assignedDaiIds : []).forEach(function(did) {
        var k = String(did || '').trim().toUpperCase();
        if (k && !seenDai[k]) {
          seenDai[k] = true;
          ids.push(k);
        }
      });
      cleaned.push({
        adminUserId: adminId,
        verifikatorCode: String(item.verifikatorCode || '').trim().toUpperCase(),
        namaVerifikator: String(item.namaVerifikator || adminId).trim(),
        genderScope: item.genderScope === 'P' ? 'P' : (item.genderScope === 'ALL' ? 'ALL' : 'L'),
        assignedDaiIds: ids
      });
    });

    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    upsertSettingRowsToSheet_([{
      kode: 'VERIFIKATOR_ASSIGNMENTS',
      menu: 'Verifikasi Laporan',
      nama_pengaturan: 'Pembagian Cakupan Verifikator',
      ringkasan_nilai: cleaned.length + ' verifikator terkonfigurasi',
      nilai_json: JSON.stringify(cleaned),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);

    var props = PropertiesService.getScriptProperties();
    try { writeChunkedJsonProp_(props, 'VERIFIKATOR_ASSIGNMENTS_JSON', cleaned); } catch (eVp) {}

    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'Pembagian Verifikator',
      action: 'EDIT',
      targetId: 'VERIFIKATOR_ASSIGNMENTS',
      summary: 'Memperbarui pembagian verifikator (' + cleaned.length + ' verifikator)',
      status: 'BERHASIL'
    });

    return { ok: true, assignments: cleaned, savedToSheet: '17_Pengaturan_Sistem', timestamp: nowStr };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pembagian verifikator: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   MANAJEMEN ADMIN & ADMIN MUSLIMAH TERPISAH (Sheet 13_Admin — Di Luar SDM)
   ============================================================================ */

var VIEWER_ALLOWED_MENU_ALLOWLIST_ = {
  dashboard: true,
  sdm: true,
  penempatan: true,
  laporan: true,
  kisah_cerita: true,
  tren_kinerja: true,
  tanggungan_kafalah: true,
  kinerja_kafalah: true,
  penyaluran_kafalah: true,
  perizinan: true,
  dokumen: true,
  narahubung: true,
  rekap_dpw_dpd: true
};

function resolveAdminRole_(rawRole, gender) {
  var r = String(rawRole || '').trim().toLowerCase();
  if (r === 'pj_transfer') return 'pj_transfer';
  if (r === 'admin_viewer' || r === 'viewer') return 'admin_viewer';
  return String(gender || 'L').trim().toUpperCase() === 'P' ? 'admin_muslimah' : 'admin';
}

function normalizeViewerGenderScope_(raw) {
  var g = String(raw || 'ALL').trim().toUpperCase();
  if (g === 'L' || g === 'P') return g;
  return 'ALL';
}

function parseViewerAllowedMenus_(raw) {
  var arr = [];
  if (Array.isArray(raw)) {
    arr = raw;
  } else {
    var str = String(raw || '').trim();
    if (str) {
      if (str.charAt(0) === '[') {
        try {
          var parsed = JSON.parse(str);
          if (Array.isArray(parsed)) arr = parsed;
        } catch (err) {
          arr = str.split(',');
        }
      } else {
        arr = str.split(',');
      }
    }
  }
  var seen = {};
  var clean = [];
  for (var i = 0; i < arr.length; i++) {
    var key = String(arr[i] || '').trim().toLowerCase();
    if (key && VIEWER_ALLOWED_MENU_ALLOWLIST_[key] && !seen[key]) {
      seen[key] = true;
      clean.push(key);
    }
  }
  if (clean.length === 0) {
    return ['laporan', 'kisah_cerita'];
  }
  return clean;
}

function isReadOnlyViewerRequest_(body, pObj) {
  var actorRole = String(
    (body && (body.actorRole || body._actorRole)) ||
    (pObj && (pObj.actorRole || pObj._actorRole)) ||
    ''
  ).trim().toLowerCase();
  if (actorRole === 'admin_viewer' || actorRole === 'viewer') {
    return true;
  }
  var actorId = String(
    (body && (body.actorId || body._actorId)) ||
    (pObj && (pObj.actorId || pObj._actorId)) ||
    ''
  ).trim().toUpperCase();
  if (!actorId || actorId === SUPER_ADMIN_PRIMARY_ID) {
    return false;
  }
  if (actorId.indexOf('ADM-') === 0) {
    try {
      var rows = readSheetObjects_('Admin', false);
      for (var i = 0; i < rows.length; i++) {
        var rowId = cleanSheetText_(rows[i].id || rows[i].ID || '').toUpperCase();
        if (rowId === actorId) {
          var r = resolveAdminRole_(rows[i].role || rows[i].Role || '', rows[i].gender || 'L');
          return r === 'admin_viewer';
        }
      }
    } catch (err) {
      // ignore lookup failure
    }
  }
  return false;
}

function listAdmins_() {
  try {
    var rows = readSheetObjects_('Admin', false);
    var admins = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var id = cleanSheetText_(r.id || r.ID || '');
      var nama = String(r.nama || r.Nama || '').trim();
      if (!id && !nama) continue;
      var gender = String(r.gender || 'L').trim().toUpperCase() === 'P' ? 'P' : 'L';
      var role = resolveAdminRole_(r.role || r.Role || '', gender);
      var statusRaw = String(r.status || 'Aktif').trim();
      var isViewer = role === 'admin_viewer';
      admins.push({
        id: id || ('ADM-' + String(i + 1).padStart(3, '0')),
        nama: nama || id,
        whatsapp: normalizeWhatsApp_(r.wa || r.whatsapp || ''),
        kodeAkses: cleanSheetText_(r.kode_akses || r.password || ''),
        gender: gender,
        role: role,
        email: String(r.email || '').trim(),
        status: statusRaw.toLowerCase() === 'nonaktif' ? 'Nonaktif' : 'Aktif',
        kodeVerifikator: cleanSheetText_(r.kode_verifikator || ''),
        readOnly: isViewer,
        allowedMenus: isViewer ? parseViewerAllowedMenus_(r.allowed_menus) : undefined,
        genderScope: isViewer ? normalizeViewerGenderScope_(r.gender_scope) : undefined,
        createdAt: String(r.created_at || '').trim(),
        updatedAt: String(r.updated_at || '').trim()
      });
    }
    return { ok: true, admins: admins, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, admins: [], error: 'Gagal membaca data Admin: ' + err.message };
  }
}

function saveAdmin_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var nama = String(payload.nama || '').trim();
    var wa = normalizeWhatsApp_(payload.whatsapp || payload.wa || '');
    var kodeAkses = cleanSheetText_(payload.kodeAkses !== undefined ? payload.kodeAkses : payload.kode_akses);
    var gender = String(payload.gender || 'L').trim().toUpperCase() === 'P' ? 'P' : 'L';
    var role = resolveAdminRole_(payload.role || '', gender);
    var isViewer = role === 'admin_viewer';
    var allowedMenus = isViewer ? parseViewerAllowedMenus_(payload.allowedMenus !== undefined ? payload.allowedMenus : payload.allowed_menus) : [];
    var genderScope = isViewer ? normalizeViewerGenderScope_(payload.genderScope !== undefined ? payload.genderScope : payload.gender_scope) : (gender === 'P' ? 'P' : 'L');
    var email = String(payload.email || '').trim();
    var status = String(payload.status || 'Aktif').trim().toLowerCase() === 'nonaktif' ? 'Nonaktif' : 'Aktif';
    var kodeVerif = cleanSheetText_(payload.kodeVerifikator || payload.kode_verifikator || '');

    if (!nama) return { ok: false, error: 'Nama Admin wajib diisi.' };
    if (!wa || wa.length < 9) return { ok: false, error: 'Nomor WhatsApp Admin tidak valid.' };
    if (!kodeAkses || kodeAkses.length < 3) return { ok: false, error: 'Kode Akses wajib diisi (minimal 3 karakter).' };

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'Admin', SAPADAI_SHEETS.Admin);
    var hm = getHeaderMap_(sheet);
    ensureAdminTextColumns_(sheet, hm);

    var existingList = listAdmins_().admins || [];
    var targetId = cleanSheetText_(payload.id || '');
    var isEdit = false;
    var rowIdx = -1;
    var existingCreatedAt = '';

    // Cek duplikasi WA terhadap admin lain
    for (var d = 0; d < existingList.length; d++) {
      var item = existingList[d];
      if (targetId && item.id.toUpperCase() === targetId.toUpperCase()) {
        isEdit = true;
        rowIdx = d + 2;
        existingCreatedAt = item.createdAt || '';
      } else if (item.whatsapp && item.whatsapp === wa) {
        return { ok: false, error: 'Nomor WhatsApp ' + wa + ' sudah digunakan oleh Admin ' + item.nama + ' (' + item.id + ').' };
      }
    }

    if (!targetId) {
      var maxNum = 0;
      existingList.forEach(function(it) {
        var m = String(it.id || '').match(/(\d+)$/);
        if (m) {
          var n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      });
      var nextNum = maxNum + 1;
      targetId = 'ADM-' + (nextNum < 10 ? '00' : nextNum < 100 ? '0' : '') + nextNum;
    }

    if (!kodeVerif) {
      var prefixCode = role === 'pj_transfer' ? 'TF-' : (isViewer ? 'VW-' : 'V-');
      var maxV = 0;
      existingList.forEach(function(it) {
        var mv = String(it.kodeVerifikator || '').match(/(\d+)$/);
        if (mv) {
          var nv = parseInt(mv[1], 10);
          if (!isNaN(nv) && nv > maxV) maxV = nv;
        }
      });
      var nextV = maxV + 1;
      kodeVerif = prefixCode + (nextV < 10 ? '0' : '') + nextV;
    }

    var tsNow = todayWita_();
    var rowObj = {
      id: "'" + targetId,
      nama: nama,
      wa: asSheetTextPhone_(wa),
      kode_akses: "'" + kodeAkses,
      gender: gender,
      role: role,
      email: email,
      status: status,
      kode_verifikator: "'" + kodeVerif,
      allowed_menus: isViewer ? JSON.stringify(allowedMenus) : '',
      gender_scope: isViewer ? genderScope : '',
      read_only: isViewer ? 'TRUE' : 'FALSE',
      created_at: existingCreatedAt || tsNow,
      updated_at: tsNow
    };
    writeRowByHeaderMap_(sheet, hm, rowIdx, rowObj);

    var savedAdmin = {
      id: targetId,
      nama: nama,
      whatsapp: wa,
      kodeAkses: kodeAkses,
      gender: gender,
      role: role,
      email: email,
      status: status,
      kodeVerifikator: kodeVerif,
      readOnly: isViewer,
      allowedMenus: isViewer ? allowedMenus : undefined,
      genderScope: isViewer ? genderScope : undefined,
      createdAt: existingCreatedAt || tsNow,
      updatedAt: tsNow
    };

    var savedRoleLabel = role === 'pj_transfer'
      ? 'PJ Transfer Kafalah'
      : isViewer
        ? 'Admin Pemantau (Lihat Saja)'
        : (gender === 'P' ? 'Admin Muslimah' : 'Admin');
    logActivity_({
      actorId: String(payload.actorId || SUPER_ADMIN_PRIMARY_ID),
      actorName: String(payload.actorName || 'Super Admin'),
      actorRole: 'super_admin',
      module: 'Admin',
      action: isEdit ? 'EDIT' : 'TAMBAH',
      targetId: targetId,
      summary: (isEdit ? 'Memperbarui' : 'Menambahkan') + ' akun ' + savedRoleLabel + ': ' + nama + ' (' + targetId + ')' + (isViewer ? ' [Menu: ' + allowedMenus.join(', ') + ']' : ''),
      status: 'BERHASIL',
      waInfo: wa
    });

    return { ok: true, admin: savedAdmin, admins: listAdmins_().admins, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan data Admin: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteAdmin_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetId = cleanSheetText_(payload.id || '').toUpperCase();
    if (!targetId) return { ok: false, error: 'ID Admin wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'Admin');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: false, error: 'Data Admin tidak ditemukan.' };
    }
    var hm = getHeaderMap_(sheet);
    var idCol = colIdx_(hm, 'id');
    var namaCol = colIdx_(hm, 'nama');
    if (idCol < 0) return { ok: false, error: 'Kolom header "id" tidak ditemukan di Sheet Admin.' };
    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
    var deletedName = targetId;
    var foundRow = -1;
    for (var i = 0; i < vals.length; i++) {
      if (cleanSheetText_(vals[i][idCol]).toUpperCase() === targetId) {
        foundRow = i + 2;
        deletedName = namaCol >= 0 ? String(vals[i][namaCol] || targetId).trim() : targetId;
        break;
      }
    }
    if (foundRow === -1) return { ok: false, error: 'ID Admin ' + targetId + ' tidak ditemukan.' };
    sheet.deleteRow(foundRow);

    logActivity_({
      actorId: String(payload.actorId || SUPER_ADMIN_PRIMARY_ID),
      actorName: String(payload.actorName || 'Super Admin'),
      actorRole: 'super_admin',
      module: 'Admin',
      action: 'HAPUS',
      targetId: targetId,
      summary: 'Menghapus akun Admin ' + deletedName + ' (' + targetId + ')',
      status: 'BERHASIL'
    });

    return { ok: true, admins: listAdmins_().admins, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus Admin: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   KELOMPOK DAI / PENANGGUNG JAWAB (PJ DAI) — Sheet 18_Kelompok_Dai
   ============================================================================ */

function ensureKelompokTextColumns_(sheet, hm) {
  var textCols = ['id', 'pjAdminId', 'pjWa', 'memberIdsJson'];
  var maxRows = Math.max(sheet.getMaxRows(), 200);
  textCols.forEach(function(colKey) {
    var idx = hm.map[colKey];
    if (idx !== undefined) {
      try {
        sheet.getRange(2, idx + 1, maxRows - 1, 1).setNumberFormat('@');
      } catch (e) {}
    }
  });
}

function listKelompokDai_() {
  try {
    var rows = readSheetObjects_('KelompokDai', false);
    var items = [];
    for (var i = 0; i < rows.length; i++) {
      var r = rows[i];
      var id = cleanSheetText_(r.id || r.ID || '').toUpperCase();
      var namaKelompok = cleanSheetText_(r.namaKelompok || r.nama_kelompok || '');
      if (!id && !namaKelompok) continue;

      var pjAdminId = cleanSheetText_(r.pjAdminId || r.pj_admin_id || '').toUpperCase();
      var pjNama = cleanSheetText_(r.pjNama || r.pj_nama || '');
      var pjWa = normalizeWhatsApp_(cleanSheetText_(r.pjWa || r.pj_wa || ''));
      var pjEmail = cleanSheetText_(r.pjEmail || r.pj_email || '').toLowerCase();
      var rawMembers = cleanSheetText_(r.memberIdsJson || r.member_ids_json || r.memberIds || '');
      var memberIds = [];
      if (rawMembers) {
        try {
          var parsed = JSON.parse(rawMembers);
          if (Array.isArray(parsed)) {
            var seen = {};
            parsed.forEach(function(m) {
              var cleanId = String(m || '').trim().toUpperCase();
              if (cleanId && !seen[cleanId]) {
                seen[cleanId] = true;
                memberIds.push(cleanId);
              }
            });
          }
        } catch (errParse) {
          rawMembers.split(/[,;\n]+/).forEach(function(m) {
            var cleanId = String(m || '').trim().toUpperCase();
            if (cleanId && memberIds.indexOf(cleanId) === -1) memberIds.push(cleanId);
          });
        }
      }

      items.push({
        id: id || ('KLP-' + (i + 1)),
        namaKelompok: namaKelompok,
        pjAdminId: pjAdminId,
        pjNama: pjNama,
        pjWa: pjWa,
        pjEmail: pjEmail,
        memberIds: memberIds,
        catatan: cleanSheetText_(r.catatan || ''),
        createdAt: cleanSheetText_(r.createdAt || r.created_at || ''),
        updatedAt: cleanSheetText_(r.updatedAt || r.updated_at || ''),
        updatedBy: cleanSheetText_(r.updatedBy || r.updated_by || '')
      });
    }
    return { ok: true, items: items, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, items: [], error: 'Gagal memuat Kelompok Dai: ' + err.message };
  }
}

function saveKelompokDai_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var data = payload.kelompok || payload || {};
    var namaKelompok = cleanSheetText_(data.namaKelompok || data.nama_kelompok || '');
    var pjAdminId = cleanSheetText_(data.pjAdminId || data.pj_admin_id || '').toUpperCase();
    var pjNama = cleanSheetText_(data.pjNama || data.pj_nama || '');
    var pjWa = normalizeWhatsApp_(data.pjWa || data.pj_wa || '');
    var pjEmail = cleanSheetText_(data.pjEmail || data.pj_email || '').toLowerCase();
    var catatan = cleanSheetText_(data.catatan || '');

    // Lengkapi identitas PJ otomatis dari Sheet 13_Admin bila pjAdminId dipilih
    if (pjAdminId) {
      var adminsRes = listAdmins_();
      var adminRows = (adminsRes && Array.isArray(adminsRes.admins)) ? adminsRes.admins : [];
      for (var aIdx = 0; aIdx < adminRows.length; aIdx++) {
        if (String(adminRows[aIdx].id || '').trim().toUpperCase() === pjAdminId) {
          pjNama = adminRows[aIdx].nama || pjNama;
          pjWa = normalizeWhatsApp_(adminRows[aIdx].whatsapp || pjWa);
          pjEmail = String(adminRows[aIdx].email || pjEmail || '').trim().toLowerCase();
          break;
        }
      }
    }

    if (!namaKelompok) return { ok: false, error: 'Nama Kelompok Dai wajib diisi.' };
    if (!pjAdminId && !pjNama) return { ok: false, error: 'Akun Admin PJ Dai wajib dipilih.' };

    var rawMembers = Array.isArray(data.memberIds) ? data.memberIds : [];
    var memberIds = [];
    var seen = {};
    rawMembers.forEach(function(m) {
      var cleanId = String(m || '').trim().toUpperCase();
      if (cleanId && !seen[cleanId]) {
        seen[cleanId] = true;
        memberIds.push(cleanId);
      }
    });

    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'KelompokDai', SAPADAI_SHEETS.KelompokDai);
    var hm = getHeaderMap_(sheet);
    ensureKelompokTextColumns_(sheet, hm);

    var existingList = listKelompokDai_().items || [];
    var targetId = cleanSheetText_(data.id || '').toUpperCase();
    var isEdit = false;
    var rowIdx = -1;
    var existingCreatedAt = '';

    for (var i = 0; i < existingList.length; i++) {
      var item = existingList[i];
      if (targetId && item.id.toUpperCase() === targetId) {
        isEdit = true;
        rowIdx = i + 2;
        existingCreatedAt = item.createdAt || '';
      } else if (item.namaKelompok.toLowerCase() === namaKelompok.toLowerCase()) {
        return { ok: false, error: 'Nama kelompok "' + namaKelompok + '" sudah digunakan.' };
      }
    }

    if (!targetId) {
      var maxNum = 0;
      existingList.forEach(function(it) {
        var m = String(it.id || '').match(/(\d+)$/);
        if (m) {
          var n = parseInt(m[1], 10);
          if (!isNaN(n) && n > maxNum) maxNum = n;
        }
      });
      var nextNum = maxNum + 1;
      targetId = 'KLP-' + (nextNum < 10 ? '00' : nextNum < 100 ? '0' : '') + nextNum;
    }

    var tsNow = nowWita_();
    var actorName = String(payload.actorName || 'Super Admin');
    var rowObj = {
      id: "'" + targetId,
      namaKelompok: namaKelompok,
      pjAdminId: pjAdminId ? ("'" + pjAdminId) : '',
      pjNama: pjNama,
      pjWa: pjWa ? asSheetTextPhone_(pjWa) : '',
      pjEmail: pjEmail,
      memberIdsJson: "'" + JSON.stringify(memberIds),
      jumlahAnggota: memberIds.length,
      catatan: catatan,
      createdAt: existingCreatedAt || tsNow,
      updatedAt: tsNow,
      updatedBy: actorName
    };
    writeRowByHeaderMap_(sheet, hm, rowIdx, rowObj);

    var savedItem = {
      id: targetId,
      namaKelompok: namaKelompok,
      pjAdminId: pjAdminId,
      pjNama: pjNama,
      pjWa: pjWa,
      pjEmail: pjEmail,
      memberIds: memberIds,
      catatan: catatan,
      createdAt: existingCreatedAt || tsNow,
      updatedAt: tsNow,
      updatedBy: actorName
    };

    logActivity_({
      actorId: String(payload.actorId || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorName,
      actorRole: 'super_admin',
      module: 'Admin / PJ Dai',
      action: isEdit ? 'EDIT' : 'TAMBAH',
      targetId: targetId,
      summary: (isEdit ? 'Memperbarui' : 'Menambahkan') + ' Kelompok Dai "' + namaKelompok + '" (PJ: ' + pjNama + ', ' + memberIds.length + ' Dai)',
      status: 'BERHASIL',
      waInfo: pjWa
    });

    try { syncAllSettingsToSheet_(actorName); } catch (eSync) {}

    return { ok: true, item: savedItem, items: listKelompokDai_().items, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan Kelompok Dai: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function deleteKelompokDai_(payload) {
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetId = cleanSheetText_(payload.id || '').toUpperCase();
    if (!targetId) return { ok: false, error: 'ID Kelompok Dai wajib diisi.' };
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'KelompokDai');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, items: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var idCol = colIdx_(hm, 'id');
    var namaCol = colIdx_(hm, 'namaKelompok');
    if (idCol < 0) return { ok: true, items: listKelompokDai_().items, timestamp: nowWita_() };
    var vals = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
    var deletedName = targetId;
    var foundRow = -1;
    for (var i = 0; i < vals.length; i++) {
      if (cleanSheetText_(vals[i][idCol]).toUpperCase() === targetId) {
        foundRow = i + 2;
        deletedName = namaCol >= 0 ? String(vals[i][namaCol] || targetId).trim() : targetId;
        break;
      }
    }
    if (foundRow === -1) {
      return { ok: true, items: listKelompokDai_().items, timestamp: nowWita_() };
    }
    sheet.deleteRow(foundRow);

    var actorName = String(payload.actorName || 'Super Admin');
    logActivity_({
      actorId: String(payload.actorId || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorName,
      actorRole: 'super_admin',
      module: 'Admin / PJ Dai',
      action: 'HAPUS',
      targetId: targetId,
      summary: 'Menghapus Kelompok Dai "' + deletedName + '" (' + targetId + ')',
      status: 'BERHASIL'
    });

    try { syncAllSettingsToSheet_(actorName); } catch (eSync) {}

    return { ok: true, items: listKelompokDai_().items, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal menghapus Kelompok Dai: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   SISTEM NOTIFIKASI WA OTOMATIS (2 TUJUAN: GRUP ADMIN & DAI TERKAIT),
   ANTREAN LATAR BELAKANG ANTI-BAN, RATE LIMIT OTP, & REMINDER LAPORAN KINERJA
   ============================================================================ */

var WA_MONTH_NAMES_ID_ = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function getDefaultWaNotifConfig_() {
  return {
    enabledAdminGroup: true,
    enabledDai: true,
    enabledDaiEmail: true,
    enabledDaiApp: true,
    adminGroupJid: '',
    adminGroupName: '',
    samePersonDelaySec: 60,
    crossUserDelaySec: 120,
    otpCooldownSec: 60,
    otpMaxPerWindow: 3,
    otpWindowMinutes: 15,
    events: {
      profil_edit: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · EDIT PROFIL]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Penempatan: {unit} · {provinsi}\n' +
          'Pelaku: {pelaku_nama} ({pelaku_role})\n' +
          'Ringkasan: {ringkasan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Data profil Anda pada *{nama_aplikasi}* telah berhasil diperbarui pada {waktu_wita}.\n' +
          'Ringkasan: {ringkasan}\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      laporan_input: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · LAPORAN KINERJA]*\n' +
          'Nama: *{nama_dai}* ({id_dai})\n' +
          'Kelompok: {kelompok} · {unit} ({provinsi})\n' +
          'Periode: *{bulan}*\n' +
          'Status: {status}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Alhamdulillah, Laporan Kinerja bulan *{bulan}* Anda telah kami terima ({status}) pada {waktu_wita}.\n' +
          'Jazakumullahu khairan atas amanah dan kedisiplinannya.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      laporan_verifikasi: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · VERIFIKASI LAPORAN]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Periode: *{bulan}*\n' +
          'Hasil Verifikasi: *{status}*\n' +
          'Verifikator: {pelaku_nama}\n' +
          'Catatan: {catatan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Laporan Kinerja Anda periode *{bulan}* telah diverifikasi oleh *{pelaku_nama}*.\n' +
          'Status: *{status}*\n' +
          'Catatan: {catatan}\n\n' +
          'Silakan cek rinciannya di {link_aplikasi}\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      perizinan_ajukan: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · PENGAJUAN PERIZINAN]*\n' +
          'Pemohon: *{nama_dai}* ({id_dai})\n' +
          'Penempatan: {unit} · {provinsi}\n' +
          'Ringkasan: {ringkasan}\n' +
          'Status: *{status}*\n' +
          'Waktu: {waktu_wita}\n' +
          'Mohon segera ditinjau di menu Perizinan.',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Pengajuan perizinan Anda ({ringkasan}) telah kami terima dan berstatus *{status}*.\n' +
          'Kami akan menginformasikan kembali setelah diputuskan oleh Admin Lajnah Dai.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      perizinan_keputusan: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · KEPUTUSAN PERIZINAN]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Detail: {ringkasan}\n' +
          'Keputusan: *{status}*\n' +
          'Oleh: {pelaku_nama}\n' +
          'Catatan: {catatan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Pengajuan perizinan Anda ({ringkasan}) telah diputuskan oleh Admin Lajnah Dai.\n' +
          'Keputusan: *{status}*\n' +
          'Catatan: {catatan}\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      sdm_upsert: {
        enabledAdminGroup: true,
        enabledDai: false,
        templateAdminGroup:
          '*[NOTIF ADMIN · DATA SDM]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Status: {status_keaktifan} · WA: {wa_dai}\n' +
          'Pelaku: {pelaku_nama}\n' +
          'Ringkasan: {ringkasan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Data SDM Anda pada *{nama_aplikasi}* telah diperbarui oleh {pelaku_nama}.\n' +
          'Ringkasan: {ringkasan}\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      penempatan_mutasi: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · MUTASI / PENEMPATAN]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Penempatan: {unit} · {kabupaten}, {provinsi}\n' +
          'SK: {sk_penempatan}\n' +
          'Pelaku: {pelaku_nama}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Data Penempatan / Mutasi Anda telah diperbarui:\n' +
          '- Unit: {unit}\n' +
          '- Wilayah: {kabupaten}, {provinsi}\n' +
          '- SK Penempatan: {sk_penempatan}\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      kafalah_update: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · KAFALAH]*\n' +
          'Penerima: *{nama_dai}* ({id_dai})\n' +
          'Periode: {bulan}\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} · {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Informasi Kafalah periode *{bulan}* Anda telah diperbarui ({ringkasan}).\n' +
          'Silakan periksa detailnya pada menu Kafalah di {link_aplikasi}\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      tanggungan_update: {
        enabledAdminGroup: true,
        enabledDai: false,
        templateAdminGroup:
          '*[NOTIF ADMIN · TANGGUNGAN KAFALAH]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} · {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Data tanggungan kafalah Anda telah diperbarui ({ringkasan}).\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      akun_ubah_wa: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · PERUBAHAN NOMOR WA]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Detail: {ringkasan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Nomor WhatsApp akun *{nama_aplikasi}* Anda telah berhasil diperbarui ({ringkasan}) pada {waktu_wita}.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      akun_ubah_sandi: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · PERUBAHAN KATA SANDI]*\n' +
          'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
          'Detail: {ringkasan}\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Kata sandi akun *{nama_aplikasi}* Anda telah berhasil diperbarui pada {waktu_wita}. Jika bukan Anda, segera hubungi Admin Lajnah Dai.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      akun_admin_edit: {
        enabledAdminGroup: true,
        enabledDai: true,
        templateAdminGroup:
          '*[NOTIF ADMIN · KELOLA AKUN]*\n' +
          'Akun: *{nama_dai}* ({id_dai})\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} · {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Data akun *{nama_aplikasi}* Anda telah diperbarui oleh Admin ({ringkasan}).\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      dokumen_update: {
        enabledAdminGroup: true,
        enabledDai: false,
        templateAdminGroup:
          '*[NOTIF ADMIN · DOKUMEN]*\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} ({pelaku_role})\n' +
          'Waktu: {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Terdapat pembaruan dokumen: {ringkasan}.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      admin_kelompok_update: {
        enabledAdminGroup: true,
        enabledDai: false,
        templateAdminGroup:
          '*[NOTIF ADMIN · ADMIN / KELOMPOK DAI]*\n' +
          'Menu: {menu}\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} · {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Informasi kelompok/pembinaan: {ringkasan}.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      },
      pengaturan_sistem: {
        enabledAdminGroup: true,
        enabledDai: false,
        templateAdminGroup:
          '*[NOTIF ADMIN · PENGATURAN SISTEM]*\n' +
          'Menu: {menu}\n' +
          'Ringkasan: {ringkasan}\n' +
          'Oleh: {pelaku_nama} · {waktu_wita}',
        templateDai:
          'Yth. *{nama_dai}*,\n\n' +
          'Pembaruan sistem {nama_aplikasi}: {ringkasan}.\n\n' +
          '_Admin Lajnah Dai · {nama_aplikasi}_'
      }
    },
    kinerjaReminder: {
      enabled: false,
      startDay: 1,
      endDay: 5,
      sendHours: ['08:00', '16:00'],
      targetPeriodMode: 'prev_month',
      targetGroups: [],
      dailyRecapEnabled: true,
      dailyRecapGroupDelayMinutes: 2,
      includeSubmittedNames: true,
      includeApprovedNames: true,
      includePendingNames: true,
      includeNotSubmittedNames: true,
      includeRejectedNames: true,
      groupByProvinceCode: true,
      appShortLink: 'https://s.wahdah.or.id/sapadai',
      template:
        '📊 *[UPDATE REKAP LAPORAN KINERJA · {bulan_kapital}]*\n' +
        'Grup: *{nama_grup}* ({kelompok})\n' +
        'Update per: *{tanggal} · {jam} WITA*\n' +
        '⏳ Sisa waktu: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n\n' +
        '📈 *RINGKASAN CAPAIAN ({total_dai} Dai Aktif):*\n' +
        '• ✅ Diterima: *{jml_diterima}*\n' +
        '• 🟡 Menunggu Verifikasi: *{jml_menunggu}*\n' +
        '• ⚠️ Ditolak / Revisi: *{jml_ditolak}*\n' +
        '• ⏳ Belum Masuk: *{jml_belum}*\n' +
        '• Progres Masuk: *{persen_sudah}%*\n\n' +
        '📋 *RINCIAN PER PROVINSI:*\n' +
        '_(✅ Diterima · 🟡 Menunggu · ⚠️ Ditolak/Revisi · ⏳ Belum Masuk)_\n\n' +
        '{rincian_semua}\n\n' +
        'Silakan segera melengkapi laporan di {link_aplikasi}\n' +
        '_Lajnah Dai DPP WI · {nama_aplikasi}_',
      preOpen: {
        enabled: true,
        hoursBeforeOpen: 6,
        manualSendHour: '18:00',
        groupDelayMinutes: 5,
        messageStepDelaySec: 8,
        sendFormatLaporan: true,
        templateFormatLaporan:
          '🌍 *LAPORAN KINERJA DAI BULAN {bulan_kapital}*\n' +
          '⬇️⬇️⬇️⬇️⬇️⬇️⬇️\n\n' +
          'Diisi pada hari {hari_tanggal_contoh}\n\n' +
          '*NAMA:* AHMAD BIN MUHAMMAD\n' +
          '*TEMPAT TUGAS:* DPD WI Makassar\n' +
          '*AMANAH:* Ketua/Sekretaris/Dai/Musyrif DPD/DPW/Ponpes dll\n\n' +
          '🔰🔰🔰🔰🔰🔰🔰🔰🔰🔰\n\n' +
          '*KARYA UNGGULAN*\n' +
          '_(Akumulasi dari September 2026 - sekarang)_\n' +
          '• JUMLAH BINAAN YANG MENJADI PENGAJAR AL-QUR\'AN : \n' +
          '• JUMLAH BINAAN YANG DILIBATKAN DALAM KEPANITIAAN/KEPENGURUSAN DAKWAH : \n' +
          '• JUMLAH BINAAN YANG DIPROSES MENJADI PRA MURABBI/MURABBI : \n' +
          '• JUMLAH BINAAN YANG MENDAFTAR SEBAGAI CAMABA IAI STIBA MAKASSAR : \n' +
          '• JUMLAH BINAAN YANG MENDAFTAR SEBAGAI CAMABA SEKOLAH DAI (TADRIB DU\'AT) : \n\n' +
          '🔰🔰🔰🔰🔰🔰🔰🔰🔰🔰\n' +
          '*KINERJA DAI*\n\n' +
          '*STAF KANTOR*\n' +
          '• TOTAL WAKTU BERKANTOR SELAMA SEBULAN : .... Jam\n' +
          '• SHARING BERSAMA DAI : .... orang\n\n' +
          '*HALAKAH TARBIAH*\n' +
          '• JUMLAH HALAKAH TARBIAH : \n' +
          '• TOTAL MUTARABBI : \n' +
          '• MUTARABBI YG AKTIF : \n\n' +
          '*HALAKAH QURAN*\n' +
          '_(Dirosa & Tahsin, Tidak termasuk TK/TPA)_\n' +
          '• JUMLAH HALAKAH QURAN : \n' +
          '• JUMLAH PESERTA : \n' +
          '• JUMLAH PESERTA YG AKTIF : \n\n' +
          '*DAKWAH UMUM*\n' +
          '• KHOTBAH JUMAT : .... kali\n' +
          '• TAKLIM : .... kali _(Tidak termasuk mengajar di sekolah)_\n' +
          '• SILATURAHMI YANG DILAKUKAN : ....\n' +
          '• JUMLAH SILATURAHMI KE PIHAK INTERNAL : ....\n' +
          '• JUMLAH SILATURAHMI KE PIHAK EKSTERNAL : ....\n\n' +
          '*LAIN-LAIN*\n' +
          '• AKTIVITAS LAINNYA : ....\n' +
          '• KESAN, TANTANGAN, KENDALA, PELUANG : ....\n\n' +
          '🔰🔰🔰🔰🔰🔰🔰🔰🔰🔰\n' +
          '*KEBERADAAN DAI DI TEMPAT TUGAS*\n' +
          '• Pernah/tidak pernah meninggalkan tempat tugas : \n' +
          '• Keperluan (jika pernah) : \n' +
          '• Jumlah hari (jika pernah) : .... hari\n\n' +
          '🔰🔰🔰🔰🔰🔰🔰🔰🔰🔰\n' +
          '*KEAKTIFAN TARBIAH DAI* _(selaku mutarabbi)_\n' +
          '• MARHALAH : \n' +
          '• NAMA MURABBI : \n' +
          '• JUMLAH KETIDAKHADIRAN TARBIAH : .... kali\n' +
          '• ALASAN TIDAK MENGIKUTI TARBIAH : _(Jika tidak ikut tarbiyah)_\n\n' +
          '🔰🔰🔰🔰🔰🔰🔰🔰🔰🔰\n' +
          '*DOKUMENTASI*\n' +
          '• DOKUMENTASI AKTIVITAS DAI _(Tarbiyah, Dirosa, Tahsin, Taklim, Silaturahmi, dll)_\n\n' +
          '*FORMAT LAPORAN DAI VIA WA* ⬆️⬆️',
        sendFormatPersetujuan: true,
        templateFormatPersetujuan:
          '*FORMAT PERSETUJUAN OLEH PIMPINAN TEMPAT TUGAS* ⬇️⬇️\n\n' +
          '🌍 *PERSETUJUAN PIMPINAN TEMPAT TUGAS*\n\n' +
          'Hari ini, *{hari_tanggal_contoh}*\n\n' +
          'Saya, *Fulan bin Fulan* selaku *Ketua DPD Wahdah Islamiyah Makassar* telah membaca dengan seksama dan menyetujui laporan dai atas nama *Fulan bin Fulan*.\n\n' +
          'Dengan catatan sebagai berikut:\n' +
          '1. .....\n' +
          '2. .....\n' +
          '3. .....\n\n' +
          '_Jazakumullahu khairan_',
        sendArahanUmum: true,
        templateArahanUmum:
          '> *PENGISIAN LAPORAN KINERJA DAI UTUSAN WAHDAH ISLAMIYAH*\n\n' +
          '*LAPORAN, KARYA UNGGULAN, PERIZINAN DAN HAL PENTING LAINNYA DAPAT DIAKSES PADA LINK BERIKUT*\n' +
          '{link_aplikasi}\n\n' +
          '• Pengisian laporan hanya dibuka pada tanggal {tgl_buka}–{tgl_tutup} setiap bulan\n' +
          '• Tidak ada tambahan waktu pengisian laporan\n' +
          '• Jika terdapat kendala, maka segera hubungi Lajnah Dai DPP WI\n\n' +
          '🙏🏻\n' +
          '*Lajnah Dai DPP WI*'
      },
      countdown: {
        enabled: true,
        openDay: 1,
        openTime: '00:00',
        closeDay: 5,
        closeTime: '23:59',
        groupDelayMinutes: 2,
        enableOpenNotif: true,
        templateOpen:
          '🟢 *[DIBUKA · PENGISIAN LAPORAN KINERJA {bulan_kapital}]*\n\n' +
          'Alhamdulillah, pengisian *Laporan Kinerja Dai* periode *{bulan}* telah resmi *DIBUKA* mulai hari ini tanggal {tgl_buka} pukul 00:00 WITA hingga tanggal {tgl_tutup} pukul 23:59:59 WITA.\n\n' +
          '⏳ Sisa waktu pengisian: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n\n' +
          'Silakan segera input laporan melalui portal SAPADAI:\n' +
          '{link_aplikasi}\n\n' +
          '_Jazakumullahu khairan · Lajnah Dai DPP WI_',
        enableDailyCountdown: true,
        dailySendHours: ['08:00'],
        enableLastDayInterval: true,
        lastDayIntervalHours: 6,
        lastDaySendHours: ['00:00', '06:00', '12:00', '18:00'],
        templateCountdown:
          '⏰ *[PENGINGAT WAKTU · LAPORAN KINERJA {bulan_kapital}]*\n\n' +
          'Mengingatkan kembali kepada seluruh Dai/Daiyah di *{nama_grup}* bahwa batas akhir pengisian *Laporan Kinerja* periode *{bulan}* tersisa:\n\n' +
          '⏳ *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
          '_(Ditutup otomatis pada tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
          'Bagi yang belum mengisi atau laporannya masih perlu revisi, mohon segera melengkapi melalui:\n' +
          '{link_aplikasi}\n\n' +
          '_Lajnah Dai DPP WI · {nama_aplikasi}_',
        enableCloseNotif: true,
        templateClose:
          '🔒 *[DITUTUP · PENGISIAN LAPORAN KINERJA {bulan_kapital}]*\n\n' +
          'Waktu pengisian *Laporan Kinerja Dai* periode *{bulan}* telah resmi *DITUTUP* pada tanggal {tgl_tutup} pukul 23:59:59 WITA.\n\n' +
          'Jazakumullahu khairan kepada seluruh Dai/Daiyah yang telah menunaikan pelaporan tepat waktu. Semoga Allah memberkahi setiap amal dakwah kita.\n\n' +
          '_Lajnah Dai DPP WI · {nama_aplikasi}_'
      },
      personal: {
        enabled: true,
        sendEmail: true,
        sendApp: true,
        sendWaJapri: false,
        onlyNotSubmittedOrRejected: true,
        followCountdownSchedule: true,
        includeOpenNotif: true,
        subjectTemplate: 'Pengingat Laporan Kinerja {bulan} — Sisa {sisa_hari} Hari {sisa_jam} Jam ({status_laporan})',
        messageTemplate:
          'Yth. *{nama_dai}* ({id_dai}),\n\n' +
          'Kami mengingatkan bahwa *Laporan Kinerja* Anda untuk periode *{bulan}* tercatat masih berstatus *{status_laporan}*.\n\n' +
          '⏳ Sisa waktu pengisian laporan: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
          '_(Batas akhir tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
          'Mohon berkenan segera mengisi dan mengirimkan laporan melalui portal SAPADAI:\n' +
          '{link_aplikasi}\n\n' +
          'Jazakumullahu khairan atas amanah dan kerja samanya.\n' +
          '_Lajnah Dai DPP WI · {nama_aplikasi}_',
        rejectedMessageTemplate:
          'Yth. *{nama_dai}* ({id_dai}),\n\n' +
          'Laporan Kinerja Anda untuk periode *{bulan}* berstatus *DITOLAK / PERLU REVISI*.\n' +
          '📝 Catatan Verifikator: _{catatan_tolak}_\n\n' +
          '⏳ Sisa waktu perbaikan sebelum penutupan: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
          '_(Batas akhir tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
          'Mohon segera memperbaiki dan mengirim ulang laporan melalui portal SAPADAI:\n' +
          '{link_aplikasi}\n\n' +
          'Jazakumullahu khairan.\n' +
          '_Lajnah Dai DPP WI · {nama_aplikasi}_'
      },
      lastSentLog: {}
    },
    linkPreview: getDefaultLinkPreviewConfig_(),
    updatedAt: '',
    updatedBy: ''
  };
}

function sanitizeHourList_(arr, fallback) {
  var list = Array.isArray(arr)
    ? arr.map(function(h) { return String(h || '').trim(); }).filter(function(h) { return /^\d{2}:\d{2}$/.test(h); })
    : [];
  if (list.length === 0) return fallback.slice();
  var uniq = [];
  list.forEach(function(h) { if (uniq.indexOf(h) === -1) uniq.push(h); });
  return uniq.sort();
}

function mergeWaNotifConfig_(raw) {
  var def = getDefaultWaNotifConfig_();
  if (!raw || typeof raw !== 'object') {
    Object.keys(def.events).forEach(function(k) {
      if (def.events[k].enabledDaiEmail === undefined) def.events[k].enabledDaiEmail = true;
      if (def.events[k].enabledDaiApp === undefined) def.events[k].enabledDaiApp = true;
    });
    return def;
  }
  var merged = Object.assign({}, def, raw);
  merged.enabledAdminGroup = Boolean(merged.enabledAdminGroup);
  merged.enabledDai = Boolean(merged.enabledDai);
  merged.enabledDaiEmail = raw.enabledDaiEmail !== undefined ? Boolean(raw.enabledDaiEmail) : true;
  merged.enabledDaiApp = raw.enabledDaiApp !== undefined ? Boolean(raw.enabledDaiApp) : true;
  merged.adminGroupJid = String(merged.adminGroupJid || '').trim();
  merged.adminGroupName = String(merged.adminGroupName || '').trim();
  merged.samePersonDelaySec = Math.max(5, Math.min(3600, Number(merged.samePersonDelaySec) || 60));
  merged.crossUserDelaySec = Math.max(5, Math.min(3600, Number(merged.crossUserDelaySec) || 120));
  merged.otpCooldownSec = Math.max(15, Math.min(900, Number(merged.otpCooldownSec) || 60));
  merged.otpMaxPerWindow = Math.max(1, Math.min(20, Number(merged.otpMaxPerWindow) || 3));
  merged.otpWindowMinutes = Math.max(1, Math.min(120, Number(merged.otpWindowMinutes) || 15));

  var evMerged = {};
  var rawEvents = (raw.events && typeof raw.events === 'object') ? raw.events : {};
  Object.keys(def.events).forEach(function(k) {
    var dEv = def.events[k];
    var rEv = (rawEvents[k] && typeof rawEvents[k] === 'object') ? rawEvents[k] : {};
    evMerged[k] = {
      enabledAdminGroup: rEv.enabledAdminGroup !== undefined ? Boolean(rEv.enabledAdminGroup) : dEv.enabledAdminGroup,
      enabledDai: rEv.enabledDai !== undefined ? Boolean(rEv.enabledDai) : dEv.enabledDai,
      enabledDaiEmail: rEv.enabledDaiEmail !== undefined ? Boolean(rEv.enabledDaiEmail) : (dEv.enabledDaiEmail !== undefined ? Boolean(dEv.enabledDaiEmail) : true),
      enabledDaiApp: rEv.enabledDaiApp !== undefined ? Boolean(rEv.enabledDaiApp) : (dEv.enabledDaiApp !== undefined ? Boolean(dEv.enabledDaiApp) : true),
      templateAdminGroup: stripAssalamGreeting_(String(rEv.templateAdminGroup || dEv.templateAdminGroup)),
      templateDai: stripAssalamGreeting_(String(rEv.templateDai || dEv.templateDai))
    };
  });
  merged.events = evMerged;

  var defRem = def.kinerjaReminder;
  var rawRem = (raw.kinerjaReminder && typeof raw.kinerjaReminder === 'object') ? raw.kinerjaReminder : {};
  var cleanHours = sanitizeHourList_(rawRem.sendHours, defRem.sendHours);

  var cleanGroups = Array.isArray(rawRem.targetGroups)
    ? rawRem.targetGroups
        .filter(function(g) { return g && String(g.jid || '').trim(); })
        .map(function(g) {
          var gf = String(g.genderFilter || 'ALL').toUpperCase();
          if (gf !== 'L' && gf !== 'P') gf = 'ALL';
          return {
            jid: String(g.jid || '').trim(),
            name: String(g.name || g.jid || '').trim(),
            genderFilter: gf,
            kelompokFilter: String(g.kelompokFilter || '').trim()
          };
        })
    : [];

  var rPre = (rawRem.preOpen && typeof rawRem.preOpen === 'object') ? rawRem.preOpen : {};
  var dPre = defRem.preOpen;
  var rCd = (rawRem.countdown && typeof rawRem.countdown === 'object') ? rawRem.countdown : {};
  var dCd = defRem.countdown;
  var rPer = (rawRem.personal && typeof rawRem.personal === 'object') ? rawRem.personal : {};
  var dPer = defRem.personal;

  var startD = Math.max(1, Math.min(28, Number(rawRem.startDay) || 1));
  var endD = Math.max(1, Math.min(31, Number(rawRem.endDay) || 5));
  if (endD < startD) endD = startD;

  var openD = Math.max(1, Math.min(28, Number(rCd.openDay !== undefined ? rCd.openDay : startD) || 1));
  var closeD = Math.max(1, Math.min(31, Number(rCd.closeDay !== undefined ? rCd.closeDay : endD) || 5));
  if (closeD < openD) closeD = openD;

  merged.kinerjaReminder = {
    enabled: Boolean(rawRem.enabled),
    startDay: startD,
    endDay: endD,
    sendHours: cleanHours,
    targetPeriodMode: rawRem.targetPeriodMode === 'current_month' ? 'current_month' : 'prev_month',
    targetGroups: cleanGroups,
    dailyRecapEnabled: rawRem.dailyRecapEnabled !== undefined ? Boolean(rawRem.dailyRecapEnabled) : true,
    dailyRecapGroupDelayMinutes: Math.max(0, Math.min(60, Number(rawRem.dailyRecapGroupDelayMinutes !== undefined ? rawRem.dailyRecapGroupDelayMinutes : 2))),
    includeSubmittedNames: rawRem.includeSubmittedNames !== undefined ? Boolean(rawRem.includeSubmittedNames) : true,
    includeApprovedNames: rawRem.includeApprovedNames !== undefined ? Boolean(rawRem.includeApprovedNames) : (rawRem.includeSubmittedNames !== undefined ? Boolean(rawRem.includeSubmittedNames) : true),
    includePendingNames: rawRem.includePendingNames !== undefined ? Boolean(rawRem.includePendingNames) : true,
    includeNotSubmittedNames: rawRem.includeNotSubmittedNames !== undefined ? Boolean(rawRem.includeNotSubmittedNames) : true,
    includeRejectedNames: rawRem.includeRejectedNames !== undefined ? Boolean(rawRem.includeRejectedNames) : true,
    groupByProvinceCode: rawRem.groupByProvinceCode !== undefined ? Boolean(rawRem.groupByProvinceCode) : true,
    appShortLink: String(rawRem.appShortLink || defRem.appShortLink).trim(),
    template: stripAssalamGreeting_(upgradeLegacySplitRecapTemplate_(rawRem.template, defRem.template)),
    preOpen: {
      enabled: rPre.enabled !== undefined ? Boolean(rPre.enabled) : dPre.enabled,
      hoursBeforeOpen: Math.max(1, Math.min(48, Number(rPre.hoursBeforeOpen !== undefined ? rPre.hoursBeforeOpen : dPre.hoursBeforeOpen) || 6)),
      manualSendHour: String(rPre.manualSendHour !== undefined ? rPre.manualSendHour : dPre.manualSendHour).trim(),
      groupDelayMinutes: Math.max(0, Math.min(60, Number(rPre.groupDelayMinutes !== undefined ? rPre.groupDelayMinutes : dPre.groupDelayMinutes))),
      messageStepDelaySec: Math.max(2, Math.min(120, Number(rPre.messageStepDelaySec !== undefined ? rPre.messageStepDelaySec : dPre.messageStepDelaySec) || 8)),
      sendFormatLaporan: rPre.sendFormatLaporan !== undefined ? Boolean(rPre.sendFormatLaporan) : true,
      templateFormatLaporan: stripAssalamGreeting_(String(rPre.templateFormatLaporan || dPre.templateFormatLaporan)),
      sendFormatPersetujuan: rPre.sendFormatPersetujuan !== undefined ? Boolean(rPre.sendFormatPersetujuan) : true,
      templateFormatPersetujuan: stripAssalamGreeting_(String(rPre.templateFormatPersetujuan || dPre.templateFormatPersetujuan)),
      sendArahanUmum: rPre.sendArahanUmum !== undefined ? Boolean(rPre.sendArahanUmum) : true,
      templateArahanUmum: stripAssalamGreeting_(String(rPre.templateArahanUmum || dPre.templateArahanUmum))
    },
    countdown: {
      enabled: rCd.enabled !== undefined ? Boolean(rCd.enabled) : dCd.enabled,
      openDay: openD,
      openTime: /^\d{2}:\d{2}$/.test(String(rCd.openTime || '').trim()) ? String(rCd.openTime).trim() : dCd.openTime,
      closeDay: closeD,
      closeTime: /^\d{2}:\d{2}$/.test(String(rCd.closeTime || '').trim()) ? String(rCd.closeTime).trim() : dCd.closeTime,
      groupDelayMinutes: Math.max(0, Math.min(60, Number(rCd.groupDelayMinutes !== undefined ? rCd.groupDelayMinutes : dCd.groupDelayMinutes))),
      enableOpenNotif: rCd.enableOpenNotif !== undefined ? Boolean(rCd.enableOpenNotif) : true,
      templateOpen: stripAssalamGreeting_(String(rCd.templateOpen || dCd.templateOpen)),
      enableDailyCountdown: rCd.enableDailyCountdown !== undefined ? Boolean(rCd.enableDailyCountdown) : true,
      dailySendHours: sanitizeHourList_(rCd.dailySendHours, dCd.dailySendHours),
      enableLastDayInterval: rCd.enableLastDayInterval !== undefined ? Boolean(rCd.enableLastDayInterval) : true,
      lastDayIntervalHours: Math.max(1, Math.min(12, Number(rCd.lastDayIntervalHours !== undefined ? rCd.lastDayIntervalHours : dCd.lastDayIntervalHours) || 6)),
      lastDaySendHours: sanitizeHourList_(rCd.lastDaySendHours, dCd.lastDaySendHours),
      templateCountdown: stripAssalamGreeting_(String(rCd.templateCountdown || dCd.templateCountdown)),
      enableCloseNotif: rCd.enableCloseNotif !== undefined ? Boolean(rCd.enableCloseNotif) : true,
      templateClose: stripAssalamGreeting_(String(rCd.templateClose || dCd.templateClose))
    },
    personal: {
      enabled: rPer.enabled !== undefined ? Boolean(rPer.enabled) : dPer.enabled,
      sendEmail: rPer.sendEmail !== undefined ? Boolean(rPer.sendEmail) : true,
      sendApp: rPer.sendApp !== undefined ? Boolean(rPer.sendApp) : true,
      sendWaJapri: rPer.sendWaJapri === true,
      onlyNotSubmittedOrRejected: rPer.onlyNotSubmittedOrRejected !== undefined ? Boolean(rPer.onlyNotSubmittedOrRejected) : true,
      followCountdownSchedule: rPer.followCountdownSchedule !== undefined ? Boolean(rPer.followCountdownSchedule) : true,
      includeOpenNotif: rPer.includeOpenNotif !== undefined ? Boolean(rPer.includeOpenNotif) : true,
      subjectTemplate: String(rPer.subjectTemplate || dPer.subjectTemplate),
      messageTemplate: stripAssalamGreeting_(String(rPer.messageTemplate || dPer.messageTemplate)),
      rejectedMessageTemplate: stripAssalamGreeting_(String(rPer.rejectedMessageTemplate || dPer.rejectedMessageTemplate))
    },
    lastSentLog: (rawRem.lastSentLog && typeof rawRem.lastSentLog === 'object') ? rawRem.lastSentLog : {}
  };
  merged.linkPreview = mergeLinkPreviewConfig_(raw.linkPreview);
  return merged;
}

function getWaNotifConfig_() {
  try {
    var parsed = readSettingJsonFromSheet_('WA_NOTIF_CONFIG');
    if (!parsed || typeof parsed !== 'object') {
      var rawProp = PropertiesService.getScriptProperties().getProperty('WA_NOTIF_CONFIG_JSON');
      if (rawProp) parsed = JSON.parse(rawProp);
    }
    var cfg = mergeWaNotifConfig_(parsed);
    return {
      ok: true,
      config: cfg,
      triggers: getWaAutomationTriggersStatus_(),
      savedToSheet: '17_Pengaturan_Sistem',
      timestamp: nowWita_()
    };
  } catch (err) {
    return {
      ok: true,
      config: getDefaultWaNotifConfig_(),
      triggers: getWaAutomationTriggersStatus_(),
      error: err.message,
      timestamp: nowWita_()
    };
  }
}

function saveWaNotifConfig_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var incoming = (payload && payload.config) ? payload.config : payload;
    var existingRes = getWaNotifConfig_();
    var existingLog = (existingRes && existingRes.config && existingRes.config.kinerjaReminder && existingRes.config.kinerjaReminder.lastSentLog) || {};
    var toSave = mergeWaNotifConfig_(incoming);
    if (!incoming || !incoming.kinerjaReminder || !incoming.kinerjaReminder.lastSentLog) {
      toSave.kinerjaReminder.lastSentLog = existingLog;
    }
    var nowStr = nowWita_();
    var actorStr = String((payload && payload.actorName) || 'Super Admin');
    toSave.updatedAt = nowStr;
    toSave.updatedBy = actorStr;
    _cachedLinkPreviewCfg_ = toSave.linkPreview || null;

    var summary =
      'AdminGrup: ' + (toSave.enabledAdminGroup ? 'AKTIF' : 'OFF') +
      ' (' + (toSave.adminGroupName || toSave.adminGroupJid || '-') + ')' +
      ' | WA Dai: ' + (toSave.enabledDai ? 'AKTIF' : 'OFF') +
      ' | Email Dai: ' + (toSave.enabledDaiEmail !== false ? 'AKTIF' : 'OFF') +
      ' | App Dai: ' + (toSave.enabledDaiApp !== false ? 'AKTIF' : 'OFF') +
      ' | LinkPreview: ' + (toSave.linkPreview && toSave.linkPreview.enabled ? 'AKTIF' : 'OFF') +
      ' | Delay: ' + toSave.samePersonDelaySec + 's/' + toSave.crossUserDelaySec + 's' +
      ' | Reminder: ' + (toSave.kinerjaReminder.enabled ? ('Tgl ' + toSave.kinerjaReminder.startDay + '-' + toSave.kinerjaReminder.endDay) : 'OFF');

    upsertSettingRowsToSheet_([{
      kode: 'WA_NOTIF_CONFIG',
      menu: 'WhatsApp',
      nama_pengaturan: 'Notifikasi WA Otomatis, Delay Antrean, Rate Limit OTP & Reminder Kinerja',
      ringkasan_nilai: summary,
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorStr
    }]);
    try { PropertiesService.getScriptProperties().setProperty('WA_NOTIF_CONFIG_JSON', JSON.stringify(toSave)); } catch (eProp) {}

    // Otomatis sinkronkan trigger terjadwal GAS saat salah satu jalur notifikasi diaktifkan
    if (toSave.enabledAdminGroup || toSave.enabledDai || (toSave.kinerjaReminder && toSave.kinerjaReminder.enabled)) {
      try {
        syncWaAutomationTriggers_({
          actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
          actorName: actorStr,
          actorRole: 'super_admin'
        });
      } catch (eTrig) {}
    }

    logActivity_({
      actorId: String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID),
      actorName: actorStr,
      actorRole: 'super_admin',
      module: 'WhatsApp',
      action: 'EDIT',
      targetId: 'WA_NOTIF_CONFIG',
      summary: 'Simpan pengaturan Notifikasi WA Otomatis & Reminder: ' + summary,
      status: 'BERHASIL'
    });

    return {
      ok: true,
      config: toSave,
      triggers: getWaAutomationTriggersStatus_(),
      savedToSheet: '17_Pengaturan_Sistem',
      timestamp: nowStr
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan konfigurasi notifikasi WA: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function checkOtpRateLimit_(scope, identifier) {
  var cfg = getWaNotifConfig_().config || getDefaultWaNotifConfig_();
  var cooldownSec = Math.max(15, Number(cfg.otpCooldownSec || 60));
  var maxPerWindow = Math.max(1, Number(cfg.otpMaxPerWindow || 3));
  var windowMin = Math.max(1, Number(cfg.otpWindowMinutes || 15));
  var windowMs = windowMin * 60 * 1000;
  var nowMs = Date.now();
  var cleanId = String(identifier || 'anon').replace(/[^A-Za-z0-9_]/g, '').slice(0, 60);
  var cacheKey = 'OTP_RL_' + scope + '_' + cleanId;
  var cache = CacheService.getScriptCache();

  var hist = [];
  try {
    var raw = cache.get(cacheKey);
    if (raw) {
      var parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) hist = parsed;
    }
  } catch (eRl) { hist = []; }

  hist = hist.filter(function(ts) { return (nowMs - Number(ts)) < windowMs; });

  if (hist.length > 0) {
    var lastTs = Number(hist[hist.length - 1]) || 0;
    var elapsedSec = Math.floor((nowMs - lastTs) / 1000);
    if (elapsedSec < cooldownSec) {
      var waitSec = Math.max(1, cooldownSec - elapsedSec);
      return {
        allowed: false,
        retryAfterSec: waitSec,
        cooldownSec: cooldownSec,
        attemptsUsed: hist.length,
        maxAttempts: maxPerWindow,
        error: 'Permintaan token terlalu cepat. Mohon tunggu ' + waitSec + ' detik sebelum meminta kode OTP kembali.'
      };
    }
  }

  if (hist.length >= maxPerWindow) {
    var oldestTs = Number(hist[0]) || nowMs;
    var unlockSec = Math.max(1, Math.ceil((oldestTs + windowMs - nowMs) / 1000));
    var unlockMin = Math.ceil(unlockSec / 60);
    return {
      allowed: false,
      retryAfterSec: unlockSec,
      cooldownSec: cooldownSec,
      attemptsUsed: hist.length,
      maxAttempts: maxPerWindow,
      error: 'Permintaan token sudah melebihi batas (' + maxPerWindow + 'x dalam ' + windowMin + ' menit). Silakan tunggu ' + unlockMin + ' menit lagi.'
    };
  }

  hist.push(nowMs);
  try {
    cache.put(cacheKey, JSON.stringify(hist), Math.min(21600, windowMin * 60 + 60));
  } catch (ePut) {}

  return {
    allowed: true,
    retryAfterSec: 0,
    cooldownSec: cooldownSec,
    attemptsUsed: hist.length,
    maxAttempts: maxPerWindow
  };
}

function formatNotifNameWithUstaz_(rawName, gender, forceUpper) {
  var name = String(rawName || '').trim();
  if (!name || name === '-') return name || '-';
  // Jangan tambahkan gelar pada label sistem atau jabatan non-personal
  if (/^(sistem|system|super\s*admin|admin(\s|$)|operator|otomatis|ketua\s+(dpw|dpd|lajnah)|sekretaris\s+(dpw|dpd|lajnah))/i.test(name)) {
    return name;
  }
  var hasFemaleTitle = /^(ustadzah|ustazah|usth\.?)\s+/i.test(name);
  var stripped = name.replace(/^(ustadzah|ustazah|ustadz|ustaz|usth\.?|ust\.?)\s+/i, '').trim();
  if (!stripped) return name;
  var gStr = String(gender || '').trim().toUpperCase();
  var isFemale = hasFemaleTitle || gStr === 'P' || gStr === 'DAIYAH' || gStr === 'PEREMPUAN' || gStr === 'AKHWAT';
  var lettersOnly = stripped.replace(/[^A-Za-z]/g, '');
  var isAllCaps = Boolean(lettersOnly) && lettersOnly === lettersOnly.toUpperCase();
  var useUpper = Boolean(forceUpper) || isAllCaps;
  var title = isFemale ? (useUpper ? 'USTAZAH' : 'Ustazah') : (useUpper ? 'USTAZ' : 'Ustaz');
  return title + ' ' + stripped;
}

function stripAssalamGreeting_(text) {
  var raw = String(text || '');
  if (!raw) return raw;
  var lines = raw.replace(/\r\n/g, '\n').split('\n');
  var out = [];
  var greetRe = /^\s*assalamu['’`]?alaikum(?:\s+warahmatullahi(?:\s+wabarakatuh)?)?[\s,.:!–-]*\s*/i;
  for (var i = 0; i < lines.length; i++) {
    var ln = lines[i];
    if (greetRe.test(ln)) {
      var rest = ln.replace(greetRe, '').trim();
      if (!rest) {
        // Baris salam berdiri sendiri -> hapus baris ini
        continue;
      }
      // Jika masih ada nama/sapaan setelah kata salam pada baris yang sama
      if (!/^yth\./i.test(rest)) {
        out.push('Yth. ' + rest);
      } else {
        out.push(rest);
      }
    } else {
      out.push(ln);
    }
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
}

function interpolateWaNotifTemplate_(template, vars) {
  var out = stripAssalamGreeting_(String(template || ''));
  var map = vars || {};
  Object.keys(map).forEach(function(key) {
    var token = '{' + key + '}';
    var val = map[key] !== undefined && map[key] !== null ? String(map[key]) : '-';
    if (!val.trim()) val = '-';
    out = out.split(token).join(val);
  });
  return out;
}

function lookupDaiNotifContext_(daiId, fallbackName, fallbackWa) {
  var idNorm = String(daiId || '').trim().toUpperCase();
  var info = {
    id_dai: idNorm || '-',
    nama_dai: String(fallbackName || '').trim() || '-',
    wa_dai: normalizeWhatsApp_(fallbackWa || ''),
    email_dai: '-',
    gender: '-',
    status_keaktifan: '-',
    kelompok: '-',
    unit: '-',
    provinsi: '-',
    kabupaten: '-',
    kecamatan: '-',
    sk_penempatan: '-',
    alumni: '-',
    tahun_diutus: '-',
    marhalah: '-',
    nama_pimpinan: '-'
  };

  try {
    var ss = getSpreadsheet_();
    // 1. SDM
    var sdmSh = resolveSheet_(ss, 'SDM');
    if (sdmSh && sdmSh.getLastRow() >= 2 && (idNorm || info.wa_dai)) {
      var sdmData = sdmSh.getDataRange().getValues();
      var sdmHm = getHeaderMap_(sdmSh);
      for (var i = 1; i < sdmData.length; i++) {
        var r = sdmData[i];
        var rId = sdmHm.map.id !== undefined ? String(r[sdmHm.map.id] || '').trim().toUpperCase() : '';
        var rWa = sdmHm.map.whatsapp !== undefined ? normalizeWhatsApp_(r[sdmHm.map.whatsapp] || '') : '';
        if ((idNorm && rId === idNorm) || (!idNorm && info.wa_dai && rWa === info.wa_dai)) {
          info.id_dai = rId || info.id_dai;
          if (sdmHm.map.namaLengkap !== undefined && r[sdmHm.map.namaLengkap]) info.nama_dai = String(r[sdmHm.map.namaLengkap]).trim();
          if (rWa) info.wa_dai = rWa;
          if (sdmHm.map.email !== undefined && r[sdmHm.map.email]) info.email_dai = String(r[sdmHm.map.email]).trim();
          if (sdmHm.map.gender !== undefined && r[sdmHm.map.gender]) {
            var gCode = String(r[sdmHm.map.gender]).trim().toUpperCase();
            info.gender = gCode === 'P' ? 'Daiyah' : gCode === 'L' ? 'Dai' : gCode;
          }
          if (sdmHm.map.profilJson !== undefined && r[sdmHm.map.profilJson]) {
            try {
              var pj = JSON.parse(String(r[sdmHm.map.profilJson]));
              if (pj.alumni) info.alumni = String(pj.alumni);
              if (pj.tahunDiutus || pj.tahun_diutus) info.tahun_diutus = String(pj.tahunDiutus || pj.tahun_diutus);
              if (pj.marhalah) info.marhalah = String(pj.marhalah);
              if (pj.namaPimpinan || pj.nama_pimpinan) info.nama_pimpinan = String(pj.namaPimpinan || pj.nama_pimpinan);
            } catch (ePj) {}
          }
          idNorm = info.id_dai;
          break;
        }
      }
    }

    // 2. Penempatan
    var penSh = resolveSheet_(ss, 'Penempatan');
    if (penSh && penSh.getLastRow() >= 2 && idNorm && idNorm !== '-') {
      var penData = penSh.getDataRange().getValues();
      var penHm = getHeaderMap_(penSh);
      for (var j = 1; j < penData.length; j++) {
        var pr = penData[j];
        var pId = penHm.map.ID_Dai !== undefined ? String(pr[penHm.map.ID_Dai] || '').trim().toUpperCase() : '';
        if (pId === idNorm) {
          if (penHm.map.Status !== undefined && pr[penHm.map.Status]) info.status_keaktifan = String(pr[penHm.map.Status]).trim();
          if (penHm.map.Unit !== undefined && pr[penHm.map.Unit]) info.unit = String(pr[penHm.map.Unit]).trim();
          if (penHm.map.Provinsi !== undefined && pr[penHm.map.Provinsi]) info.provinsi = String(pr[penHm.map.Provinsi]).trim();
          if (penHm.map.Kabupaten !== undefined && pr[penHm.map.Kabupaten]) info.kabupaten = String(pr[penHm.map.Kabupaten]).trim();
          if (penHm.map.Kecamatan !== undefined && pr[penHm.map.Kecamatan]) info.kecamatan = String(pr[penHm.map.Kecamatan]).trim();
          if (penHm.map.SK_Penempatan !== undefined && pr[penHm.map.SK_Penempatan]) info.sk_penempatan = String(pr[penHm.map.SK_Penempatan]).trim();
          break;
        }
      }
    }

    // 3. Kelompok Dai
    var kelSh = resolveSheet_(ss, 'KelompokDai');
    if (kelSh && kelSh.getLastRow() >= 2 && idNorm && idNorm !== '-') {
      var kelData = kelSh.getDataRange().getValues();
      var kelHm = getHeaderMap_(kelSh);
      for (var k = 1; k < kelData.length; k++) {
        var kr = kelData[k];
        var memRaw = kelHm.map.memberIdsJson !== undefined ? String(kr[kelHm.map.memberIdsJson] || '[]') : '[]';
        if (memRaw.toUpperCase().indexOf(idNorm) !== -1) {
          try {
            var memArr = JSON.parse(memRaw);
            if (Array.isArray(memArr) && memArr.some(function(m) { return String(m || '').trim().toUpperCase() === idNorm; })) {
              info.kelompok = kelHm.map.namaKelompok !== undefined ? String(kr[kelHm.map.namaKelompok] || '-').trim() : '-';
              break;
            }
          } catch (eK) {}
        }
      }
    }
  } catch (eLookup) {
    Logger.log('lookupDaiNotifContext_ warn: ' + eLookup);
  }
  return info;
}

function getWaNotifQueueSheet_() {
  var ss = getSpreadsheet_();
  var sh = resolveSheet_(ss, 'WANotifQueue');
  if (!sh) {
    sh = ss.insertSheet(SAPADAI_SHEET_CONFIG.WANotifQueue.name);
    sh.getRange(1, 1, 1, SAPADAI_SHEETS.WANotifQueue.length).setValues([SAPADAI_SHEETS.WANotifQueue]);
    sh.setFrozenRows(1);
  }
  return sh;
}

function formatWitaDateTimeFromMs_(ms) {
  return Utilities.formatDate(new Date(ms), 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss') + ' WITA';
}

var AUTO_DAI_EVENT_META_ = {
  profil_edit: { title: 'Pembaruan Profil Dai', menu: 'profil', priority: 'normal' },
  laporan_input: { title: 'Laporan Kinerja Diterima', menu: 'laporan', priority: 'normal' },
  laporan_verifikasi: { title: 'Hasil Verifikasi Laporan Kinerja', menu: 'laporan', priority: 'penting' },
  perizinan_ajukan: { title: 'Pengajuan Perizinan Diterima', menu: 'perizinan', priority: 'normal' },
  perizinan_keputusan: { title: 'Keputusan Pengajuan Perizinan', menu: 'perizinan', priority: 'penting' },
  sdm_upsert: { title: 'Pembaruan Data SDM', menu: 'profil', priority: 'normal' },
  penempatan_mutasi: { title: 'Pembaruan Penempatan / Mutasi', menu: 'penempatan', priority: 'penting' },
  kafalah_update: { title: 'Pembaruan Informasi Kafalah', menu: 'kafalah', priority: 'penting' },
  tanggungan_update: { title: 'Pembaruan Tanggungan Kafalah', menu: 'kafalah', priority: 'normal' },
  akun_ubah_wa: { title: 'Perubahan Nomor WhatsApp Akun', menu: 'profil', priority: 'mendesak' },
  akun_ubah_sandi: { title: 'Perubahan Kata Sandi Akun', menu: 'profil', priority: 'mendesak' },
  akun_admin_edit: { title: 'Pembaruan Akun oleh Admin', menu: 'profil', priority: 'penting' },
  dokumen_update: { title: 'Pembaruan Dokumen Resmi', menu: 'dokumen', priority: 'normal' },
  admin_kelompok_update: { title: 'Informasi Kelompok Pembinaan', menu: 'dashboard', priority: 'normal' },
  pengaturan_sistem: { title: 'Pembaruan Sistem SAPADAI', menu: 'dashboard', priority: 'normal' }
};

function formatAutoDaiEmailHtml_(title, plainText, linkPreviewOverride) {
  var lp = getEffectiveLinkPreviewConfig_(linkPreviewOverride);
  var portalUrl = (lp && lp.defaultUrl) ? lp.defaultUrl : 'https://sapadai.web.id';
  var safeTitle = escapeEmailHtml_(title || 'Pemberitahuan SAPADAI');
  var safeBody = linkifyEmailHtmlUrls_(
    escapeEmailHtml_(plainText || '')
      .replace(/\*([^*\n]+)\*/g, '<strong>$1</strong>')
      .replace(/\n/g, '<br>')
  );
  var textForPreview = String(plainText || '');
  if (extractUrlsFromText_(textForPreview).length === 0) {
    textForPreview = textForPreview + '\n' + portalUrl;
  }
  var previewHtml = buildEmailLinkPreviewCardsHtml_(textForPreview, lp);
  return (
    '<div style="font-family:Montserrat,Arial,sans-serif;max-width:600px;padding:24px;border:1px solid #d5e2df;border-radius:16px;background:#ffffff;">' +
    '<div style="font-size:11px;font-weight:700;color:#016a5c;letter-spacing:0.06em;text-transform:uppercase;margin-bottom:6px;">SAPADAI · Lajnah Dai DPP Wahdah Islamiyah</div>' +
    '<h2 style="color:#0f172a;margin:0 0 12px;font-size:17px;">' + safeTitle + '</h2>' +
    '<div style="color:#334155;font-size:13.5px;line-height:1.65;">' + safeBody + '</div>' +
    previewHtml +
    '<hr style="border:none;border-top:1px solid #e2e8f0;margin:18px 0;">' +
    '<div style="font-size:11.5px;color:#64748b;">Notifikasi otomatis dari <a href="' + escapeEmailAttr_(portalUrl) + '" style="color:#016a5c;font-weight:700;">SAPADAI</a>.</div>' +
    '</div>'
  );
}

function createAutoDaiAppNotification_(eventKey, daiInfo, title, bodyText, targetMenu, priority, actorId, actorName) {
  if (!daiInfo || !daiInfo.id_dai || daiInfo.id_dai === '-') return false;
  var cleanBody = String(bodyText || '').replace(/\*([^*\n]+)\*/g, '$1').replace(/_([^_\n]+)_/g, '$1').trim();
  if (!cleanBody) return false;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(10000)) return false;
  try {
    var nowMs = Date.now();
    var nowStr = nowWita_();
    var notifId = 'AUTO_' + eventKey.toUpperCase() + '_' + nowMs + '_' + Math.floor(Math.random() * 1000);
    var record = {
      id: notifId,
      title: String(title || 'Pemberitahuan SAPADAI'),
      body: cleanBody,
      priority: String(priority || 'normal'),
      targetMenu: String(targetMenu || 'dashboard'),
      targetType: 'selected',
      targetSummary: String(daiInfo.nama_dai || daiInfo.id_dai),
      targetUserIdsJson: JSON.stringify([String(daiInfo.id_dai)]),
      recipientCount: 1,
      readByJson: '[]',
      readCount: 0,
      senderId: String(actorId || 'SYSTEM'),
      senderName: String(actorName || 'Sistem SAPADAI'),
      senderRole: 'system',
      createdAt: nowStr,
      createdAtMs: nowMs,
      status: 'SENT',
      channelsJson: JSON.stringify(['app']),
      deliverySummary: 'Notif Otomatis App (1)'
    };
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PushNotifikasi', SAPADAI_SHEETS.PushNotifikasi);
    var hm = getHeaderMap_(sheet);
    writeRowByHeaderMap_(sheet, hm, -1, record);
    return true;
  } catch (eAppNotif) {
    Logger.log('createAutoDaiAppNotification_ warn: ' + eAppNotif);
    return false;
  } finally {
    lock.releaseLock();
  }
}

function enqueueWaNotification_(eventKey, ctx) {
  try {
    var cfg = getWaNotifConfig_().config || getDefaultWaNotifConfig_();
    var evCfg = (cfg.events && cfg.events[eventKey]) ? cfg.events[eventKey] : null;
    if (!evCfg) return { ok: false, skipped: true, reason: 'Event tidak dikenal', queuedCount: 0 };

    var sendToAdmin = Boolean(cfg.enabledAdminGroup && evCfg.enabledAdminGroup && cfg.adminGroupJid);
    var wantDaiWa = Boolean(cfg.enabledDai && evCfg.enabledDai);
    var wantDaiEmail = Boolean(cfg.enabledDaiEmail !== false && evCfg.enabledDaiEmail !== false);
    var wantDaiApp = Boolean(cfg.enabledDaiApp !== false && evCfg.enabledDaiApp !== false);

    // Percepat proses simpan: jika seluruh jalur notifikasi nonaktif, langsung kembali tanpa membaca sheet profil/SDM
    if (!sendToAdmin && !wantDaiWa && !wantDaiEmail && !wantDaiApp) {
      return { ok: true, skipped: true, reason: 'Toggle notifikasi nonaktif', queuedCount: 0 };
    }

    var daiInfo = lookupDaiNotifContext_(ctx.daiId, ctx.daiName, ctx.daiWa);
    // Pastikan nilai terbaru dari payload yang baru disimpan langsung dipakai meski sheet baru saja diperbarui
    if (ctx.unit && String(ctx.unit).trim()) daiInfo.unit = String(ctx.unit).trim();
    if (ctx.kabupaten && String(ctx.kabupaten).trim()) daiInfo.kabupaten = String(ctx.kabupaten).trim();
    if (ctx.provinsi && String(ctx.provinsi).trim()) daiInfo.provinsi = String(ctx.provinsi).trim();
    if (ctx.kecamatan && String(ctx.kecamatan).trim()) daiInfo.kecamatan = String(ctx.kecamatan).trim();
    if (ctx.sk_penempatan && String(ctx.sk_penempatan).trim()) daiInfo.sk_penempatan = String(ctx.sk_penempatan).trim();
    if (ctx.status_keaktifan && String(ctx.status_keaktifan).trim()) daiInfo.status_keaktifan = String(ctx.status_keaktifan).trim();
    if (ctx.email_dai && String(ctx.email_dai).trim()) daiInfo.email_dai = String(ctx.email_dai).trim();

    var hasRealDai = Boolean(daiInfo.id_dai && daiInfo.id_dai !== '-');
    var sendToDaiWa = Boolean(wantDaiWa && daiInfo.wa_dai && daiInfo.wa_dai.length >= 10);
    var sendToDaiEmail = Boolean(wantDaiEmail && daiInfo.email_dai && daiInfo.email_dai.indexOf('@') !== -1);
    var sendToDaiApp = Boolean(wantDaiApp && hasRealDai);

    if (!sendToAdmin && !sendToDaiWa && !sendToDaiEmail && !sendToDaiApp) {
      return { ok: true, skipped: true, reason: 'Target notifikasi belum tersedia', queuedCount: 0 };
    }

    var nowDate = new Date();
    var daiGenderCode = daiInfo.gender === 'Daiyah' ? 'P' : 'L';
    var formattedDaiName = formatNotifNameWithUstaz_(daiInfo.nama_dai, daiGenderCode);
    var formattedPimpinanName = (daiInfo.nama_pimpinan && daiInfo.nama_pimpinan !== '-')
      ? formatNotifNameWithUstaz_(daiInfo.nama_pimpinan, 'L')
      : '-';
    var rawActorName = String(ctx.actorName || daiInfo.nama_dai || 'Sistem').trim();
    var actorIsSameDai = Boolean(ctx.actorId && String(ctx.actorId).trim().toUpperCase() === daiInfo.id_dai);
    var formattedActorName = formatNotifNameWithUstaz_(rawActorName, actorIsSameDai ? daiGenderCode : 'L');
    var vars = Object.assign({}, daiInfo, {
      nama_dai: formattedDaiName,
      nama: formattedDaiName,
      nama_pimpinan: formattedPimpinanName,
      wa: daiInfo.wa_dai,
      email: daiInfo.email_dai,
      pelaku_nama: formattedActorName,
      pelaku_id: String(ctx.actorId || daiInfo.id_dai || '-').trim(),
      pelaku_role: String(ctx.actorRole || '-').trim(),
      menu: String(ctx.menu || eventKey).trim(),
      aksi: String(ctx.aksi || 'Simpan Data').trim(),
      status: String(ctx.status || 'Berhasil').trim(),
      ringkasan: String(ctx.ringkasan || '-').trim(),
      detail: String(ctx.detail || ctx.ringkasan || '-').trim(),
      bulan: String(ctx.bulan || (WA_MONTH_NAMES_ID_[Number(Utilities.formatDate(nowDate, 'Asia/Makassar', 'M')) - 1] + ' ' + Utilities.formatDate(nowDate, 'Asia/Makassar', 'yyyy'))).trim(),
      tahun: Utilities.formatDate(nowDate, 'Asia/Makassar', 'yyyy'),
      catatan: String(ctx.catatan || '-').trim(),
      tanggal: Utilities.formatDate(nowDate, 'Asia/Makassar', 'dd-MM-yyyy'),
      jam: Utilities.formatDate(nowDate, 'Asia/Makassar', 'HH:mm'),
      waktu_wita: nowWita_(),
      nama_aplikasi: 'SAPADAI',
      link_aplikasi: 'https://sapadai.web.id'
    });

    var daiMessage = (sendToDaiWa || sendToDaiEmail || sendToDaiApp)
      ? interpolateWaNotifTemplate_(evCfg.templateDai, vars)
      : '';
    var evMeta = AUTO_DAI_EVENT_META_[eventKey] || { title: 'Pemberitahuan SAPADAI', menu: 'dashboard', priority: 'normal' };

    var jobsToAdd = [];
    if (sendToAdmin) {
      jobsToAdd.push({
        targetType: 'admin_group',
        targetJidOrPhone: cfg.adminGroupJid,
        targetName: cfg.adminGroupName || 'Grup Admin Lajnah Dai',
        message: interpolateWaNotifTemplate_(evCfg.templateAdminGroup, vars)
      });
    }
    if (sendToDaiWa) {
      jobsToAdd.push({
        targetType: 'dai',
        targetJidOrPhone: daiInfo.wa_dai,
        targetName: daiInfo.nama_dai,
        message: daiMessage
      });
    }

    var enqueuedIds = [];
    if (jobsToAdd.length > 0) {
      enqueuedIds = enqueueRawWaMessages_(jobsToAdd, {
        eventKey: eventKey,
        actorId: vars.pelaku_id,
        actorName: vars.pelaku_nama,
        daiId: daiInfo.id_dai,
        daiName: daiInfo.nama_dai,
        samePersonDelaySec: cfg.samePersonDelaySec,
        crossUserDelaySec: cfg.crossUserDelaySec
      });
      // Jangan panggil processWaNotifQueue_ secara sinkron di sini agar proses simpan data selesai cepat;
      // pengiriman WA diproses oleh pemicu terjadwal dan antrean latar belakang aplikasi.
      _waEnqueuedInThisRequest_ += enqueuedIds.length;
    }

    // Kanal Email ke Dai (lajnahdai.dpp@gmail.com)
    var emailSent = false;
    if (sendToDaiEmail && daiMessage) {
      try {
        var propsEm = PropertiesService.getScriptProperties();
        var fromAlias = String(propsEm.getProperty('EMAIL_SENDER_ALIAS') || 'lajnahdai.dpp@gmail.com').trim();
        var senderDisp = String(propsEm.getProperty('EMAIL_SENDER_NAME') || 'SAPADAI — Lajnah Dai DPP WI').trim();
        var emRes = sendSapadaiEmail_(
          daiInfo.email_dai,
          '[SAPADAI] ' + evMeta.title,
          daiMessage,
          formatAutoDaiEmailHtml_(evMeta.title, daiMessage),
          fromAlias,
          senderDisp
        );
        emailSent = Boolean(emRes && emRes.ok);
      } catch (eEmAuto) {
        Logger.log('enqueueWaNotification_ email warn: ' + eEmAuto);
      }
    }

    // Kanal Notifikasi Aplikasi (Lonceng & PWA Dai)
    var appNotified = false;
    if (sendToDaiApp && daiMessage) {
      appNotified = createAutoDaiAppNotification_(
        eventKey,
        daiInfo,
        evMeta.title,
        daiMessage,
        evMeta.menu,
        evMeta.priority,
        vars.pelaku_id,
        vars.pelaku_nama
      );
    }

    return {
      ok: true,
      queuedIds: enqueuedIds,
      queuedCount: enqueuedIds.length,
      emailSent: emailSent,
      appNotified: appNotified
    };
  } catch (err) {
    Logger.log('enqueueWaNotification_ warn: ' + err);
    return { ok: false, error: err.message, queuedCount: 0 };
  }
}

function enqueueRawWaMessages_(items, meta) {
  if (!Array.isArray(items) || items.length === 0) return [];
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var sh = getWaNotifQueueSheet_();
    var hm = getHeaderMap_(sh);
    var headers = hm.headers;
    var lastRow = sh.getLastRow();

    var sameDelayMs = Math.max(5, Number(meta.samePersonDelaySec || 60)) * 1000;
    var crossDelayMs = Math.max(5, Number(meta.crossUserDelaySec || 120)) * 1000;

    // Scan recent 150 rows to compute smart anti-ban scheduling slot + coalesce pending duplicates
    var lastGlobalMs = 0;
    var lastGlobalDai = '';
    var lastPerTargetMs = {};
    var lastPerDaiMs = {};
    var pendingRowByDedupeKey = {};
    var scanStartRow = Math.max(2, lastRow - 150);
    var scannedRows = [];

    if (lastRow >= 2) {
      scannedRows = sh.getRange(scanStartRow, 1, lastRow - scanStartRow + 1, headers.length).getValues();
      for (var i = 0; i < scannedRows.length; i++) {
        var r = scannedRows[i];
        var st = hm.map.status !== undefined ? String(r[hm.map.status] || '').toUpperCase() : '';
        if (st === 'CANCELED' || st === 'FAILED') continue;
        var sMs = hm.map.scheduledAtMs !== undefined ? Number(r[hm.map.scheduledAtMs] || 0) : 0;
        var tgt = hm.map.targetJidOrPhone !== undefined ? String(r[hm.map.targetJidOrPhone] || '').trim() : '';
        var dId = hm.map.daiId !== undefined ? String(r[hm.map.daiId] || '').trim().toUpperCase() : '';
        var evK = hm.map.eventKey !== undefined ? String(r[hm.map.eventKey] || '').trim() : '';

        if (st === 'QUEUED' && evK && tgt && dId && dId !== '-') {
          pendingRowByDedupeKey[evK + '|' + tgt + '|' + dId] = scanStartRow + i;
        }
        if (!sMs) continue;
        if (sMs > lastGlobalMs) {
          lastGlobalMs = sMs;
          lastGlobalDai = dId;
        }
        if (tgt && (!lastPerTargetMs[tgt] || sMs > lastPerTargetMs[tgt])) {
          lastPerTargetMs[tgt] = sMs;
        }
        if (dId && dId !== '-' && (!lastPerDaiMs[dId] || sMs > lastPerDaiMs[dId])) {
          lastPerDaiMs[dId] = sMs;
        }
      }
    }

    var nowMs = Date.now();
    var createdStr = nowWita_();
    var curEventKey = String(meta.eventKey || 'manual').trim();
    var curDaiId = String(meta.daiId || '').trim().toUpperCase();
    var rowsToAppend = [];
    var ids = [];

    items.forEach(function(it, idx) {
      var tgt = String(it.targetJidOrPhone || '').trim();
      if (!tgt) return;

      var itemEventKey = String(it.eventKey || curEventKey || 'manual').trim();
      var itemDaiId = String(it.daiId !== undefined ? it.daiId : curDaiId).trim().toUpperCase();
      var itemDaiName = String(it.daiName !== undefined ? it.daiName : (meta.daiName || ''));

      // Jika sudah ada antrean QUEUED yang belum terkirim untuk event + tujuan + dai yang sama,
      // perbarui pesan pada antrean tersebut agar tidak menumpuk spam berulang tiap menit
      var dedupeKey = (!meta.skipDedupe && itemEventKey && tgt && itemDaiId && itemDaiId !== '-')
        ? (itemEventKey + '|' + tgt + '|' + itemDaiId)
        : '';
      if (dedupeKey && pendingRowByDedupeKey[dedupeKey]) {
        var existRowNum = pendingRowByDedupeKey[dedupeKey];
        if (hm.map.message !== undefined) {
          sh.getRange(existRowNum, hm.map.message + 1).setValue(String(it.message || ''));
        }
        if (hm.map.createdAt !== undefined) {
          sh.getRange(existRowNum, hm.map.createdAt + 1).setValue(createdStr);
        }
        if (hm.map.actorName !== undefined) {
          sh.getRange(existRowNum, hm.map.actorName + 1).setValue(String(meta.actorName || ''));
        }
        if (hm.map.daiName !== undefined) {
          sh.getRange(existRowNum, hm.map.daiName + 1).setValue(itemDaiName);
        }
        return;
      }

      var slotMs = nowMs;
      if (Number(it.fixedScheduledAtMs) > 0) {
        // Jadwal eksplisit (mis. delay 5 menit antar grup untuk Reminder Laporan Kinerja)
        slotMs = Number(it.fixedScheduledAtMs);
      } else {
        // 1. Jika 1 orang yang sama menginput berulang -> terapkan jeda per orang (mis. 1 menit)
        var prevSame = Math.max(lastPerTargetMs[tgt] || 0, (itemDaiId && itemDaiId !== '-') ? (lastPerDaiMs[itemDaiId] || 0) : 0);
        if (prevSame > 0 && (nowMs - prevSame) < sameDelayMs) {
          slotMs = Math.max(slotMs, prevSame + sameDelayMs);
        }
        // 2. Jika ada antrean dari dai berbeda (akses bersamaan) -> terapkan jeda antar dai (mis. 2 menit)
        if (lastGlobalMs > 0) {
          var isDiffUser = itemDaiId && lastGlobalDai && itemDaiId !== lastGlobalDai && itemDaiId !== '-';
          var gapMs = isDiffUser ? crossDelayMs : (idx > 0 ? 2000 : sameDelayMs);
          if (slotMs < lastGlobalMs + gapMs && (lastGlobalMs + gapMs) > nowMs) {
            // Untuk pasangan 1 event (Grup Admin + Dai) beri jeda singkat 2 detik saja agar keduanya langsung terkirim
            if (idx > 0 && meta.sameEventPair !== false) {
              slotMs = Math.max(slotMs, lastGlobalMs + 2000);
            } else {
              slotMs = Math.max(slotMs, lastGlobalMs + gapMs);
            }
          }
        }
      }

      var id = 'WNQ-' + nowMs + '-' + idx + '-' + Math.floor(100 + Math.random() * 900);
      ids.push(id);
      if (!Number(it.fixedScheduledAtMs)) {
        lastGlobalMs = slotMs;
        lastGlobalDai = itemDaiId;
      }
      lastPerTargetMs[tgt] = Math.max(lastPerTargetMs[tgt] || 0, slotMs);
      if (itemDaiId && itemDaiId !== '-') lastPerDaiMs[itemDaiId] = Math.max(lastPerDaiMs[itemDaiId] || 0, slotMs);

      var rowObj = {
        id: id,
        createdAt: createdStr,
        scheduledAt: formatWitaDateTimeFromMs_(slotMs),
        scheduledAtMs: slotMs,
        sentAt: '',
        status: 'QUEUED',
        eventKey: itemEventKey,
        targetType: String(it.targetType || 'dai'),
        targetJidOrPhone: tgt,
        targetName: String(it.targetName || tgt),
        actorId: String(meta.actorId || ''),
        actorName: String(meta.actorName || ''),
        daiId: itemDaiId,
        daiName: itemDaiName,
        message: String(it.message || ''),
        attempts: 0,
        lastError: ''
      };
      rowsToAppend.push(headers.map(function(h) { return rowObj[h] !== undefined ? rowObj[h] : ''; }));
    });

    if (rowsToAppend.length > 0) {
      sh.getRange(sh.getLastRow() + 1, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
      // Cap sheet to 1500 rows max
      var totalRows = sh.getLastRow();
      if (totalRows > 1550) {
        sh.deleteRows(2, totalRows - 1500);
      }
    }
    return ids;
  } finally {
    lock.releaseLock();
  }
}

function processWaNotifQueue_(options) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(8000)) {
    return { ok: true, busy: true, processed: 0, sent: 0, failed: 0 };
  }
  try {
    var sh = getWaNotifQueueSheet_();
    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, processed: 0, sent: 0, failed: 0, remaining: 0 };

    var hm = getHeaderMap_(sh);
    var headers = hm.headers;
    var values = sh.getRange(2, 1, lastRow - 1, headers.length).getValues();
    var cfg = getWaNotifConfig_().config || getDefaultWaNotifConfig_();
    var maxPerRun = Math.max(1, Math.min(20, Number((options && options.maxPerRun) || 8)));
    var forceAll = Boolean(options && options.forceNow);
    var nearDueWindowMs = Math.max(0, Math.min(20000, Number((options && options.nearDueWindowMs) || 0)));
    var nowMs = Date.now();
    var processed = 0;
    var sent = 0;
    var failed = 0;
    var remaining = 0;

    for (var i = 0; i < values.length; i++) {
      var row = values[i];
      var status = hm.map.status !== undefined ? String(row[hm.map.status] || '').toUpperCase() : '';
      if (status !== 'QUEUED') continue;

      var tgt = hm.map.targetJidOrPhone !== undefined ? String(row[hm.map.targetJidOrPhone] || '').trim() : '';
      var msg = hm.map.message !== undefined ? String(row[hm.map.message] || '') : '';
      var tType = hm.map.targetType !== undefined ? String(row[hm.map.targetType] || '').toLowerCase() : '';
      var sheetRowIdx = i + 2;

      // Batalkan otomatis antrean lama yang format pesannya rusak ([object Object] atau Dai/Daiyah kosong)
      var isCorruptLegacyMsg =
        msg.indexOf('[object Object]') !== -1 ||
        msg.indexOf('Dai/Daiyah: *- (-)*') !== -1 ||
        msg.indexOf('Dai/Daiyah: - (-)') !== -1;
      if (isCorruptLegacyMsg) {
        if (hm.map.status !== undefined) sh.getRange(sheetRowIdx, hm.map.status + 1).setValue('CANCELED');
        if (hm.map.lastError !== undefined) sh.getRange(sheetRowIdx, hm.map.lastError + 1).setValue('Dibatalkan otomatis (format data lama tidak lengkap)');
        continue;
      }

      // Hormati tombol master notifikasi: jika jalur tujuan sedang dinonaktifkan, hentikan pengiriman antrean lama
      if ((tType === 'admin_group' && !cfg.enabledAdminGroup) || (tType === 'dai' && !cfg.enabledDai)) {
        if (hm.map.status !== undefined) sh.getRange(sheetRowIdx, hm.map.status + 1).setValue('CANCELED');
        if (hm.map.lastError !== undefined) sh.getRange(sheetRowIdx, hm.map.lastError + 1).setValue('Dibatalkan otomatis (notifikasi nonaktif)');
        continue;
      }

      var schedMs = hm.map.scheduledAtMs !== undefined ? Number(row[hm.map.scheduledAtMs] || 0) : 0;
      if (!forceAll && schedMs > nowMs + nearDueWindowMs) {
        remaining++;
        continue;
      }
      if (processed >= maxPerRun) {
        remaining++;
        continue;
      }

      var attempts = (hm.map.attempts !== undefined ? Number(row[hm.map.attempts] || 0) : 0) + 1;

      var sendRes = { ok: false, error: 'Target atau pesan kosong' };
      if (tgt && msg) {
        sendRes = sendWapisenderMessage_(tgt, msg, {});
      }

      processed++;
      if (sendRes && sendRes.ok) {
        sent++;
        if (hm.map.status !== undefined) sh.getRange(sheetRowIdx, hm.map.status + 1).setValue('SENT');
        if (hm.map.sentAt !== undefined) sh.getRange(sheetRowIdx, hm.map.sentAt + 1).setValue(nowWita_());
        if (hm.map.attempts !== undefined) sh.getRange(sheetRowIdx, hm.map.attempts + 1).setValue(attempts);
        if (hm.map.lastError !== undefined) sh.getRange(sheetRowIdx, hm.map.lastError + 1).setValue('');
      } else {
        var errText = String((sendRes && sendRes.error) || 'Gagal kirim WAGate').slice(0, 240);
        if (attempts >= 3) {
          failed++;
          if (hm.map.status !== undefined) sh.getRange(sheetRowIdx, hm.map.status + 1).setValue('FAILED');
        } else {
          // Retry otomatis 2 menit kemudian
          var nextTryMs = Date.now() + 120000;
          remaining++;
          if (hm.map.scheduledAtMs !== undefined) sh.getRange(sheetRowIdx, hm.map.scheduledAtMs + 1).setValue(nextTryMs);
          if (hm.map.scheduledAt !== undefined) sh.getRange(sheetRowIdx, hm.map.scheduledAt + 1).setValue(formatWitaDateTimeFromMs_(nextTryMs));
        }
        if (hm.map.attempts !== undefined) sh.getRange(sheetRowIdx, hm.map.attempts + 1).setValue(attempts);
        if (hm.map.lastError !== undefined) sh.getRange(sheetRowIdx, hm.map.lastError + 1).setValue(errText);
      }

      if (processed < maxPerRun) {
        Utilities.sleep(1500);
      }
    }

    return {
      ok: true,
      processed: processed,
      sent: sent,
      failed: failed,
      remaining: remaining,
      timestamp: nowWita_()
    };
  } finally {
    lock.releaseLock();
  }
}

function getWaNotifQueue_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  try {
    var sh = getWaNotifQueueSheet_();
    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, items: [], timestamp: nowWita_() };
    var hm = getHeaderMap_(sh);
    var headers = hm.headers;
    var limit = Math.max(10, Math.min(300, Number((payload && payload.limit) || 120)));
    var startRow = Math.max(2, lastRow - limit + 1);
    var rows = sh.getRange(startRow, 1, lastRow - startRow + 1, headers.length).getValues();
    var items = [];
    for (var i = rows.length - 1; i >= 0; i--) {
      var r = rows[i];
      var obj = {};
      for (var c = 0; c < headers.length; c++) {
        obj[headers[c]] = r[c];
      }
      items.push({
        id: String(obj.id || ''),
        createdAt: String(obj.createdAt || ''),
        scheduledAt: String(obj.scheduledAt || ''),
        scheduledAtMs: Number(obj.scheduledAtMs || 0),
        sentAt: String(obj.sentAt || ''),
        status: String(obj.status || 'QUEUED'),
        eventKey: String(obj.eventKey || ''),
        targetType: String(obj.targetType || 'dai'),
        targetJidOrPhone: String(obj.targetJidOrPhone || ''),
        targetName: String(obj.targetName || ''),
        actorId: String(obj.actorId || ''),
        actorName: String(obj.actorName || ''),
        daiId: String(obj.daiId || ''),
        daiName: String(obj.daiName || ''),
        message: String(obj.message || ''),
        attempts: Number(obj.attempts || 0),
        lastError: String(obj.lastError || '')
      });
    }
    return { ok: true, items: items, serverNowMs: Date.now(), timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal membaca antrean notifikasi WA: ' + err.message };
  }
}

function cancelWaNotifQueueItem_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  var lock = LockService.getScriptLock();
  lock.waitLock(15000);
  try {
    var targetId = String((payload && payload.id) || '').trim();
    var cancelAll = Boolean(payload && payload.cancelAllQueued);
    var sh = getWaNotifQueueSheet_();
    var lastRow = sh.getLastRow();
    if (lastRow < 2) return { ok: true, canceled: 0 };
    var hm = getHeaderMap_(sh);
    var values = sh.getRange(2, 1, lastRow - 1, hm.headers.length).getValues();
    var count = 0;
    for (var i = 0; i < values.length; i++) {
      var rowId = hm.map.id !== undefined ? String(values[i][hm.map.id] || '').trim() : '';
      var st = hm.map.status !== undefined ? String(values[i][hm.map.status] || '').toUpperCase() : '';
      if (st !== 'QUEUED') continue;
      if (cancelAll || (targetId && rowId === targetId)) {
        sh.getRange(i + 2, hm.map.status + 1).setValue('CANCELED');
        if (hm.map.lastError !== undefined) {
          sh.getRange(i + 2, hm.map.lastError + 1).setValue('Dibatalkan oleh Super Admin');
        }
        count++;
        if (!cancelAll) break;
      }
    }
    return { ok: true, canceled: count, timestamp: nowWita_() };
  } finally {
    lock.releaseLock();
  }
}

function sendTestWaNotif_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  var target = String((payload && payload.target) || '').trim();
  var message = String((payload && payload.message) || '').trim();
  if (!target || !message) return { ok: false, error: 'Tujuan dan isi pesan uji wajib diisi.' };
  var res = sendWapisenderMessage_(target, message, {});
  return {
    ok: Boolean(res && res.ok),
    error: (res && res.error) || '',
    timestamp: nowWita_()
  };
}

function sendTestLinkPreview_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  var channel = String((payload && payload.channel) || 'wa_japri').trim();
  var target = String((payload && payload.target) || '').trim();
  var lpOverride = (payload && payload.linkPreview && typeof payload.linkPreview === 'object')
    ? mergeLinkPreviewConfig_(payload.linkPreview)
    : getEffectiveLinkPreviewConfig_();
  var testUrl = String((payload && payload.url) || lpOverride.defaultUrl || 'https://sapadai.web.id').trim();
  var message = String((payload && payload.message) || '').trim();
  if (!message) {
    message =
      'Ini adalah pesan uji *Preview Link SAPADAI* (' + lpOverride.title + ').\n' +
      'Silakan klik tautan berikut:\n' +
      testUrl;
  } else if (extractUrlsFromText_(message).length === 0) {
    message = message + '\n' + testUrl;
  }
  if (!target) {
    return { ok: false, error: 'Tujuan uji (Nomor WA, Grup WA, atau Email) wajib diisi.' };
  }

  if (channel === 'email') {
    var subj = '[Uji Preview Link] ' + (lpOverride.title || 'SAPADAI');
    var html = formatAutoDaiEmailHtml_(lpOverride.title || 'Uji Preview Link SAPADAI', message, lpOverride);
    var emRes = sendSapadaiEmail_(target, subj, message, html, null, null, lpOverride);
    return {
      ok: Boolean(emRes && emRes.ok),
      channel: 'email',
      target: target,
      error: (emRes && emRes.error) || '',
      timestamp: nowWita_()
    };
  }

  var sid = wagateResolveSessionId_(payload);
  if (!sid) {
    return { ok: false, error: 'Perangkat WA belum terhubung di WAGate.' };
  }
  var isGroup = channel === 'wa_group' || target.indexOf('@g.us') !== -1;
  var waRes = sendWaWithLinkPreview_(sid, target, isGroup, message, { linkPreviewOverride: lpOverride });
  return {
    ok: Boolean(waRes && waRes.ok),
    channel: isGroup ? 'wa_group' : 'wa_japri',
    target: target,
    error: (waRes && waRes.error) || '',
    timestamp: nowWita_()
  };
}

function dispatchPostActionWaNotification_(action, payload, result) {
  try {
    if (!result || !result.ok) return;
    var p = payload || {};
    var actorObj = (p.actor && typeof p.actor === 'object') ? p.actor : {};
    var userObj = (p.user && typeof p.user === 'object') ? p.user : {};
    var histObj = (p.historyEntry && typeof p.historyEntry === 'object') ? p.historyEntry : {};
    var userText = (typeof p.user === 'string') ? p.user : '';

    var actorId = String(
      p.actorId || actorObj.actorId || actorObj.id || p.userId || p.id_verifikator || p.dai_id || p.daiId || ''
    ).trim();
    var actorName = String(
      p.actorName || actorObj.actorName || actorObj.nama || p.nama_verifikator || userText || p.namaLengkap || p.nama || ''
    ).trim();
    var actorRole = String(
      p.actorRole || actorObj.actorRole || actorObj.role || p.role || ''
    ).trim();

    if (action === 'saveProfile') {
      enqueueWaNotification_('profil_edit', {
        daiId: p.dai_id || p.daiId || p.id,
        daiName: p.nama_lengkap_beserta_gelar || p.nama_lengkap_tanpa_gelar || p.nama,
        actorId: actorId || p.dai_id,
        actorName: actorName || userText || p.nama_lengkap_tanpa_gelar || 'Dai/Admin',
        actorRole: actorRole || 'user',
        menu: 'Profil Dai',
        aksi: 'Perbarui Profil',
        status: 'Berhasil Disimpan',
        ringkasan: String(result.changedSummary || 'Pembaruan biodata & profil Dai/Daiyah')
      });
      return;
    }

    if (action === 'saveKinerjaLaporan' || action === 'upsertReport') {
      var bln = String(p.bulan_laporan || p.periodeBulan || '-');
      enqueueWaNotification_('laporan_input', {
        daiId: p.dai_id || p.id_pengguna || p.userId,
        daiName: p.nama_dai || p.namaPengirim,
        actorId: actorId || p.dai_id || p.id_pengguna || p.userId,
        actorName: actorName || p.nama_dai || p.namaPengirim || 'Dai',
        actorRole: actorRole || 'dai',
        menu: 'Laporan Kinerja',
        aksi: result.isUpdate ? 'Perbarui Laporan' : 'Kirim Laporan Baru',
        status: result.isUpdate ? 'Diperbarui' : 'Terkirim',
        bulan: bln,
        ringkasan: 'Laporan Kinerja periode ' + bln
      });
      return;
    }

    if (action === 'saveKinerjaVerifikasi') {
      var vRec = result.record || p;
      var vStatus = String(vRec.status || p.status || 'Diverifikasi');
      var vBulan = String(vRec.bulan_laporan || p.bulan_laporan || '-');
      var vCat = String(vRec.catatan || p.catatan || '-');
      enqueueWaNotification_('laporan_verifikasi', {
        daiId: vRec.id_dai || p.id_dai,
        daiName: p.nama_dai || '',
        actorId: vRec.id_verifikator || actorId,
        actorName: vRec.nama_verifikator || actorName || 'Verifikator',
        actorRole: actorRole || 'admin',
        menu: 'Verifikasi Laporan',
        aksi: 'Verifikasi Laporan',
        status: vStatus,
        bulan: vBulan,
        catatan: vCat,
        ringkasan: 'Verifikasi Laporan ' + vBulan + ' -> ' + vStatus
      });
      return;
    }

    if (action === 'upsertLeave' || action === 'saveLeaveWithFiles') {
      var lv = result.leave || p.leave || p;
      var lvSt = String(lv.status || 'Menunggu');
      var isDecision = (lvSt === 'Disetujui' || lvSt === 'Ditolak');
      var jenisIzin = String(lv.jenisPengajuan || lv.jenisIzin || lv.jenis || 'Perizinan');
      var tglRange = String(lv.tanggalMulai || '') + (lv.tanggalSelesai ? ' s/d ' + lv.tanggalSelesai : '');
      enqueueWaNotification_(isDecision ? 'perizinan_keputusan' : 'perizinan_ajukan', {
        daiId: lv.userId || lv.daiId,
        daiName: lv.namaPemohon || lv.namaPengaju || lv.namaDai,
        actorId: actorId || lv.approvedById || lv.userId,
        actorName: actorName || lv.approvedBy || lv.namaPemohon || lv.namaPengaju || 'Pengguna',
        actorRole: actorRole || (isDecision ? 'admin' : 'dai'),
        menu: 'Perizinan',
        aksi: isDecision ? 'Keputusan Perizinan' : 'Pengajuan Perizinan',
        status: lvSt,
        catatan: String(lv.catatanAdmin || lv.alasan || '-'),
        ringkasan: jenisIzin + (tglRange ? ' (' + tglRange + ')' : '')
      });
      return;
    }

    if (action === 'upsertSdm' || action === 'upsertUser') {
      var sdmId = String(userObj.id || result.id || p.id || p.previousId || '').trim();
      var sdmNama = String(userObj.namaLengkap || p.namaLengkap || p.nama || '').trim();
      var sdmWa = String(userObj.whatsapp || p.whatsapp || p.wa || '').trim();
      var sdmStatus = String(userObj.statusKeaktifan || p.statusKeaktifan || 'Tersimpan').trim();
      enqueueWaNotification_('sdm_upsert', {
        daiId: sdmId,
        daiName: sdmNama,
        daiWa: sdmWa,
        status_keaktifan: sdmStatus,
        email_dai: String(userObj.email || p.email || '').trim(),
        actorId: actorId || 'ADMIN',
        actorName: actorName || 'Admin SDM',
        actorRole: actorRole || 'admin',
        menu: 'SDM',
        aksi: 'Simpan Data SDM',
        status: sdmStatus,
        ringkasan: 'Simpan/Perbarui data SDM ' + (sdmNama || sdmId || '-')
      });
      return;
    }

    if (action === 'saveMutasi') {
      var mDaiId = String(userObj.id || histObj.idDai || p.daiId || p.ID_Dai || p.previousId || '').trim();
      var mNama = String(userObj.namaLengkap || histObj.nama || p.nama || p.Nama || '').trim();
      var mWa = String(userObj.whatsapp || p.whatsapp || p.wa || '').trim();
      var mUnit = String(userObj.unitPenempatan || histObj.unit || p.unit || '').trim();
      var mKab = String(userObj.kabupatenPenempatan || histObj.kabupaten || p.kabupaten || '').trim();
      var mProv = String(userObj.provinsiPenempatan || histObj.provinsi || p.provinsi || '').trim();
      var mKec = String(userObj.kecamatanPenempatan || histObj.kecamatan || p.kecamatan || '').trim();
      var mSk = String(userObj.skPenempatan || userObj.nomorSK || histObj.skPenempatan || p.skPenempatan || '').trim();
      var mStatus = String(userObj.statusKeaktifan || histObj.status || p.status || 'Aktif').trim();
      enqueueWaNotification_('penempatan_mutasi', {
        daiId: mDaiId,
        daiName: mNama,
        daiWa: mWa,
        unit: mUnit,
        kabupaten: mKab,
        provinsi: mProv,
        kecamatan: mKec,
        sk_penempatan: mSk,
        status_keaktifan: mStatus,
        actorId: actorId || 'ADMIN',
        actorName: actorName || 'Admin Penempatan',
        actorRole: actorRole || 'admin',
        menu: 'Penempatan',
        aksi: 'Mutasi / Penempatan',
        status: mStatus,
        ringkasan: 'Penempatan ' + (mUnit || '-') + ' · ' + (mKab || '-') + ', ' + (mProv || '-')
      });
      return;
    }

    if (action === 'upsertKafalah') {
      enqueueWaNotification_('kafalah_update', {
        daiId: p.userId || p.daiId,
        daiName: p.namaPenerima || p.nama,
        actorId: actorId || 'ADMIN',
        actorName: actorName || 'Pengelola Kafalah',
        actorRole: actorRole || 'super_admin',
        menu: 'Kafalah',
        aksi: 'Update Kafalah',
        status: String(p.statusTransfer || p.status || 'Diperbarui'),
        bulan: String(p.periodeBulan || '-'),
        ringkasan: 'Kafalah ' + String(p.periodeBulan || '-') + ' (' + String(p.statusTransfer || p.status || 'Tersimpan') + ')'
      });
      return;
    }

    if (action === 'upsertPenyaluranKafalah') {
      var pItems = Array.isArray(p.items) ? p.items : (p.item ? [p.item] : [p]);
      if (pItems.length <= 5) {
        pItems.forEach(function(item) {
          if (!item) return;
          var nomText = 'Rp ' + Number(item.nominal || 0).toLocaleString('id-ID');
          enqueueWaNotification_('kafalah_update', {
            daiId: item.daiId || '',
            daiName: item.namaDai || '',
            actorId: actorId || 'ADMIN',
            actorName: actorName || 'Pengelola Kafalah',
            actorRole: actorRole || 'super_admin',
            menu: 'Penyaluran Kafalah',
            aksi: 'Penyaluran Kafalah',
            status: 'Disalurkan',
            bulan: String(item.bulan || '-'),
            ringkasan: 'Penyaluran kafalah bulan ' + String(item.bulan || '-') + ' sebesar ' + nomText + ' pada ' + String(item.tanggalPenyaluran || '-') + (item.rekeningBerkah ? ' ke Rek. Berkah ' + String(item.rekeningBerkah) : '') + (item.keterangan ? ' (' + String(item.keterangan) + ')' : '')
          });
        });
      } else {
        enqueueWaNotification_('kafalah_update', {
          daiId: '',
          daiName: pItems.length + ' Dai/Daiyah',
          actorId: actorId || 'ADMIN',
          actorName: actorName || 'Pengelola Kafalah',
          actorRole: actorRole || 'super_admin',
          menu: 'Penyaluran Kafalah',
          aksi: 'Impor Massal Penyaluran Kafalah',
          status: 'Berhasil',
          bulan: String((pItems[0] && pItems[0].bulan) || '-'),
          ringkasan: 'Impor massal ' + String((result && result.savedCount) || pItems.length) + ' transaksi penyaluran kafalah'
        });
      }
      return;
    }

    if (action === 'upsertKafalahTanggungan' || action === 'deleteKafalahTanggungan') {
      var tItem = Array.isArray(p.items) ? p.items[0] : (p.item || p);
      enqueueWaNotification_('tanggungan_update', {
        daiId: (tItem && tItem.daiId) || '',
        daiName: (tItem && tItem.namaDai) || '',
        actorId: actorId || 'ADMIN',
        actorName: actorName || 'Pengelola Tanggungan',
        actorRole: actorRole || 'admin',
        menu: 'Tanggungan Kafalah',
        aksi: action === 'deleteKafalahTanggungan' ? 'Hapus Aturan' : 'Simpan Aturan',
        status: 'Berhasil',
        ringkasan: action === 'deleteKafalahTanggungan'
          ? 'Penghapusan aturan tanggungan (' + String(p.id || '-') + ')'
          : 'Simpan aturan tanggungan kafalah ' + String((tItem && tItem.namaDai) || '')
      });
      return;
    }

    if (action === 'accountExecuteChangeWa') {
      enqueueWaNotification_('akun_ubah_wa', {
        daiId: p.daiId,
        daiName: p.nama,
        daiWa: p.waBaru,
        actorId: p.daiId || 'USER',
        actorName: p.nama || 'Dai',
        actorRole: 'dai',
        menu: 'Akun',
        aksi: 'Ganti Nomor WA',
        status: 'Berhasil',
        ringkasan: 'Perubahan WA ' + String(p.waLama || '-') + ' -> ' + String(p.waBaru || '-')
      });
      return;
    }

    if (action === 'accountExecuteChangePassword') {
      enqueueWaNotification_('akun_ubah_sandi', {
        daiWa: p.wa,
        actorName: 'Pengguna Mandiri',
        actorRole: 'dai',
        menu: 'Akun',
        aksi: 'Ganti Kata Sandi',
        status: 'Berhasil',
        ringkasan: 'Pembaruan kata sandi akun via OTP'
      });
      return;
    }

    if (action === 'adminUpdateAccount') {
      enqueueWaNotification_('akun_admin_edit', {
        daiId: p.id || p.daiId,
        daiName: p.nama,
        daiWa: p.wa,
        actorId: actorId || 'SUPER_ADMIN',
        actorName: actorName || 'Super Admin',
        actorRole: actorRole || 'super_admin',
        menu: 'Akun',
        aksi: 'Edit Akun oleh Admin',
        status: String(p.status || 'Diperbarui'),
        ringkasan: 'Pembaruan akun ' + String(p.nama || p.id || '-')
      });
      return;
    }

    if (action === 'saveDocumentWithFile' || action === 'upsertDocument' || action === 'deleteDocument') {
      var docObj = result.document || p.document || p;
      enqueueWaNotification_('dokumen_update', {
        actorId: actorId || 'ADMIN',
        actorName: actorName || 'Admin',
        actorRole: actorRole || 'admin',
        menu: 'Dokumen',
        aksi: action === 'deleteDocument' ? 'Hapus Dokumen' : 'Unggah / Edit Dokumen',
        status: 'Berhasil',
        ringkasan: String((docObj && docObj.judul) || p.id || 'Pembaruan arsip dokumen')
      });
      return;
    }

    if (
      action === 'saveAdmin' ||
      action === 'deleteAdmin' ||
      action === 'saveKelompokDai' ||
      action === 'deleteKelompokDai' ||
      action === 'saveVerifikatorAssignments'
    ) {
      enqueueWaNotification_('admin_kelompok_update', {
        actorId: actorId || 'SUPER_ADMIN',
        actorName: actorName || 'Super Admin',
        actorRole: actorRole || 'super_admin',
        menu: action.indexOf('Kelompok') !== -1 ? 'Kelompok Dai' : 'Manajemen Admin',
        aksi: action,
        status: 'Berhasil',
        ringkasan: 'Pembaruan data ' + (action.indexOf('Kelompok') !== -1 ? 'Kelompok Dai' : action === 'saveVerifikatorAssignments' ? 'Pembagian Verifikator' : 'Admin') + (p.nama || p.namaKelompok ? ': ' + String(p.nama || p.namaKelompok) : '')
      });
      return;
    }

    if (
      action === 'saveKinerjaScoringConfig' ||
      action === 'saveKinerjaConfig' ||
      action === 'saveLeaveConfig' ||
      action === 'saveKafalahTanggunganConfig' ||
      action === 'saveUiExperienceConfig' ||
      action === 'saveDriveFolders' ||
      action === 'upsertUnit' ||
      action === 'deleteUnit' ||
      action === 'saveBranding' ||
      action === 'upsertContact'
    ) {
      enqueueWaNotification_('pengaturan_sistem', {
        actorId: actorId || 'SUPER_ADMIN',
        actorName: actorName || 'Super Admin',
        actorRole: actorRole || 'super_admin',
        menu: 'Pengaturan Sistem',
        aksi: action,
        status: 'Tersimpan',
        ringkasan: 'Pembaruan pengaturan (' + action + ')'
      });
    }
  } catch (err) {
    Logger.log('dispatchPostActionWaNotification_ warn: ' + err);
  }
}

/* ============================================================================
   REMINDER OTOMATIS LAPORAN KINERJA KE GRUP DAI (TGL 1-5 & MULTI-JAM)
   ============================================================================ */

function resolveReminderTargetBulan_(mode, overrideBulan) {
  if (overrideBulan && String(overrideBulan).trim()) {
    return String(overrideBulan).trim();
  }
  var now = new Date();
  var yr = Number(Utilities.formatDate(now, 'Asia/Makassar', 'yyyy'));
  var mo = Number(Utilities.formatDate(now, 'Asia/Makassar', 'M')); // 1..12
  if (mode !== 'current_month') {
    mo = mo - 1;
    if (mo <= 0) {
      mo = 12;
      yr = yr - 1;
    }
  }
  return WA_MONTH_NAMES_ID_[mo - 1] + ' ' + yr;
}

function normalizeBulanCompare_(val, rawVal, fallbackCodeOrId, tz) {
  var zone = tz || 'Asia/Makassar';
  // 1. Jika val adalah Date object (mis. hasil getValues() Google Sheets), konversi langsung ke YYYY-MM
  if (val instanceof Date && !isNaN(val.getTime())) {
    try {
      return Utilities.formatDate(val, zone, 'yyyy-MM');
    } catch (eD1) {}
  }
  // 2. Parse teks tampilan (mis. "Desember 2026", "2026-12", "December 2026", "'Desember 2026", "01/12/2026")
  var clean = cleanSheetText_(val);
  if (clean) {
    var ym = parseIndoBulanToYm_(clean);
    if (ym) return ym;
  }
  // 3. Jika rawVal adalah Date object (mis. display format Google Sheets disingkat "Des-26" atau "12/1/2026")
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) {
    try {
      return Utilities.formatDate(rawVal, zone, 'yyyy-MM');
    } catch (eD2) {}
  }
  if (rawVal !== undefined && rawVal !== null) {
    var cleanRaw = cleanSheetText_(rawVal);
    if (cleanRaw) {
      var ymRaw = parseIndoBulanToYm_(cleanRaw);
      if (ymRaw) return ymRaw;
    }
  }
  // 4. Fallback dari kode_laporan ("Desember 2026 - SDI...") atau id_laporan ("LAP-202612-SDI...-01")
  if (fallbackCodeOrId) {
    var fb = cleanSheetText_(fallbackCodeOrId);
    if (fb) {
      var mLap = fb.match(/LAP-(\d{4})(\d{2})-/i);
      if (mLap) {
        var yrL = Number(mLap[1]);
        var moL = Number(mLap[2]);
        if (yrL >= 2000 && yrL <= 2100 && moL >= 1 && moL <= 12) {
          return String(yrL) + '-' + (moL < 10 ? '0' + moL : String(moL));
        }
      }
      var ymFb = parseIndoBulanToYm_(fb);
      if (ymFb) return ymFb;
    }
  }
  return clean.toLowerCase().replace(/\s+/g, ' ');
}

function parseIndoTimestampMsGas_(val, rawVal) {
  if (rawVal instanceof Date && !isNaN(rawVal.getTime())) return rawVal.getTime();
  if (val instanceof Date && !isNaN(val.getTime())) return val.getTime();
  var s = cleanSheetText_(val || rawVal);
  if (!s) return 0;
  // Format d/M/yyyy HH:mm:ss atau dd-MM-yyyy HH.mm.ss (WITA UTC+8)
  var mDmy = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:[\sT,]+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/);
  if (mDmy) {
    var d1 = Number(mDmy[1]);
    var mo1 = Number(mDmy[2]);
    var y1 = Number(mDmy[3]);
    var h1 = Number(mDmy[4] || 0);
    var mi1 = Number(mDmy[5] || 0);
    var s1 = Number(mDmy[6] || 0);
    if (mo1 >= 1 && mo1 <= 12 && d1 >= 1 && d1 <= 31) {
      return Date.UTC(y1, mo1 - 1, d1, h1, mi1, s1) - (8 * 3600000);
    }
  }
  // Format yyyy-MM-dd HH:mm:ss (WITA UTC+8)
  var mYmd = s.match(/^(\d{4})[\/\-](\d{1,2})[\/\-](\d{1,2})(?:[\sT]+(\d{1,2})[:.](\d{1,2})(?:[:.](\d{1,2}))?)?/);
  if (mYmd) {
    var y2 = Number(mYmd[1]);
    var mo2 = Number(mYmd[2]);
    var d2 = Number(mYmd[3]);
    var h2 = Number(mYmd[4] || 0);
    var mi2 = Number(mYmd[5] || 0);
    var s2 = Number(mYmd[6] || 0);
    if (mo2 >= 1 && mo2 <= 12 && d2 >= 1 && d2 <= 31) {
      return Date.UTC(y2, mo2 - 1, d2, h2, mi2, s2) - (8 * 3600000);
    }
  }
  var parsed = Date.parse(s);
  return isNaN(parsed) ? 0 : parsed;
}

var PROVINCE_CODE_TABLE_ = [
  { code: 11, name: 'Aceh', aliases: ['aceh', 'nad', 'nanggroe aceh darussalam'] },
  { code: 12, name: 'Sumatera Utara', aliases: ['sumatera utara', 'sumut'] },
  { code: 13, name: 'Sumatera Barat', aliases: ['sumatera barat', 'sumbar'] },
  { code: 14, name: 'Riau', aliases: ['riau'] },
  { code: 15, name: 'Jambi', aliases: ['jambi'] },
  { code: 16, name: 'Sumatera Selatan', aliases: ['sumatera selatan', 'sumsel'] },
  { code: 17, name: 'Bengkulu', aliases: ['bengkulu'] },
  { code: 18, name: 'Lampung', aliases: ['lampung'] },
  { code: 19, name: 'Kepulauan Bangka Belitung', aliases: ['kepulauan bangka belitung', 'bangka belitung', 'babel', 'kep. bangka belitung'] },
  { code: 21, name: 'Kepulauan Riau', aliases: ['kepulauan riau', 'kepri', 'kep. riau'] },
  { code: 31, name: 'DKI Jakarta', aliases: ['dki jakarta', 'jakarta', 'daerah khusus ibukota jakarta'] },
  { code: 32, name: 'Jawa Barat', aliases: ['jawa barat', 'jabar'] },
  { code: 33, name: 'Jawa Tengah', aliases: ['jawa tengah', 'jateng'] },
  { code: 34, name: 'DI Yogyakarta', aliases: ['di yogyakarta', 'diy', 'yogyakarta', 'daerah istimewa yogyakarta', 'jogja'] },
  { code: 35, name: 'Jawa Timur', aliases: ['jawa timur', 'jatim'] },
  { code: 36, name: 'Banten', aliases: ['banten'] },
  { code: 51, name: 'Bali', aliases: ['bali'] },
  { code: 52, name: 'Nusa Tenggara Barat', aliases: ['nusa tenggara barat', 'ntb'] },
  { code: 53, name: 'Nusa Tenggara Timur', aliases: ['nusa tenggara timur', 'ntt'] },
  { code: 61, name: 'Kalimantan Barat', aliases: ['kalimantan barat', 'kalbar'] },
  { code: 62, name: 'Kalimantan Tengah', aliases: ['kalimantan tengah', 'kalteng'] },
  { code: 63, name: 'Kalimantan Selatan', aliases: ['kalimantan selatan', 'kalsel'] },
  { code: 64, name: 'Kalimantan Timur', aliases: ['kalimantan timur', 'kaltim'] },
  { code: 65, name: 'Kalimantan Utara', aliases: ['kalimantan utara', 'kaltara'] },
  { code: 71, name: 'Sulawesi Utara', aliases: ['sulawesi utara', 'sulut'] },
  { code: 72, name: 'Sulawesi Tengah', aliases: ['sulawesi tengah', 'sulteng'] },
  { code: 73, name: 'Sulawesi Selatan', aliases: ['sulawesi selatan', 'sulsel'] },
  { code: 74, name: 'Sulawesi Tenggara', aliases: ['sulawesi tenggara', 'sultra'] },
  { code: 75, name: 'Gorontalo', aliases: ['gorontalo'] },
  { code: 76, name: 'Sulawesi Barat', aliases: ['sulawesi barat', 'sulbar'] },
  { code: 81, name: 'Maluku', aliases: ['maluku'] },
  { code: 82, name: 'Maluku Utara', aliases: ['maluku utara', 'malut'] },
  { code: 91, name: 'Papua', aliases: ['papua'] },
  { code: 92, name: 'Papua Barat', aliases: ['papua barat'] },
  { code: 93, name: 'Papua Selatan', aliases: ['papua selatan'] },
  { code: 94, name: 'Papua Tengah', aliases: ['papua tengah'] },
  { code: 95, name: 'Papua Pegunungan', aliases: ['papua pegunungan'] },
  { code: 96, name: 'Papua Barat Daya', aliases: ['papua barat daya'] }
];

var WA_DAY_NAMES_ID_ = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];

function resolveProvinceCodeAndName_(provinsiRaw, kodeWilayahRaw) {
  var rawProv = String(provinsiRaw || '').trim();
  var norm = rawProv
    .toLowerCase()
    .replace(/^prov(insi)?\.?\s*/i, '')
    .replace(/\s+/g, ' ')
    .trim();

  // Pusat / DPP / Lainnya / kosong selalu digabung menjadi "Lainnya" dan diletakkan paling bawah (kode 999)
  if (
    norm.indexOf('pusat') !== -1 ||
    norm === 'dpp' ||
    /^dpp[\s\/\-]/.test(norm) ||
    norm === 'lainnya' ||
    norm === 'eksternal' ||
    norm === 'non provinsi' ||
    norm === 'belum diisi' ||
    norm === 'belum diisi provinsi' ||
    norm === '-'
  ) {
    return { code: 999, name: 'Lainnya' };
  }

  var digits = String(kodeWilayahRaw || '').replace(/\D/g, '');
  if (digits.length >= 2) {
    var code2 = Number(digits.slice(0, 2));
    for (var i = 0; i < PROVINCE_CODE_TABLE_.length; i++) {
      if (PROVINCE_CODE_TABLE_[i].code === code2) {
        return { code: code2, name: PROVINCE_CODE_TABLE_[i].name };
      }
    }
  }

  if (norm) {
    // Exact alias match first (mencegah "Papua Barat Daya" tertukar dengan "Papua")
    for (var j = 0; j < PROVINCE_CODE_TABLE_.length; j++) {
      var p = PROVINCE_CODE_TABLE_[j];
      for (var a = 0; a < p.aliases.length; a++) {
        if (norm === p.aliases[a]) {
          return { code: p.code, name: p.name };
        }
      }
    }
    // Longest substring match fallback
    var best = null;
    for (var k = 0; k < PROVINCE_CODE_TABLE_.length; k++) {
      var p2 = PROVINCE_CODE_TABLE_[k];
      for (var a2 = 0; a2 < p2.aliases.length; a2++) {
        var al = p2.aliases[a2];
        if (al.length >= 4 && norm.indexOf(al) !== -1) {
          if (!best || al.length > best.len) best = { code: p2.code, name: p2.name, len: al.length };
        }
      }
    }
    if (best) return { code: best.code, name: best.name };
    return { code: 998, name: rawProv };
  }
  return { code: 999, name: 'Lainnya' };
}

function getDaiStatusIcon_(bucket) {
  if (bucket === 'diterima') return '✅';
  if (bucket === 'menunggu') return '🟡';
  if (bucket === 'ditolak') return '⚠️';
  return '⏳';
}

function formatProperPersonName_(rawName) {
  var name = String(rawName || '').trim();
  if (!name || name === '-') return name || '-';
  // Hapus sapaan Ustaz/Ustazah bila terlanjur melekat karena daftar grup berupa list nama murni
  var stripped = name
    .replace(/^(ustadzah|ustazah|ustadz|ustaz|usth\.?|ust\.?)\s+/i, '')
    .replace(/\s+/g, ' ')
    .trim();
  if (!stripped) return name;

  var lower = stripped.toLowerCase();
  var out = '';
  var atWordStart = true;
  for (var i = 0; i < lower.length; i++) {
    var ch = lower.charAt(i);
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '-' || ch === '/' || ch === '(' || ch === '[' || ch === '.') {
      out += ch;
      atWordStart = true;
    } else if (ch === "'" || ch === '`' || ch === '’' || ch === '‘') {
      // Tanda petik di awal kata mempertahankan atWordStart=true (huruf berikutnya kapital, mis. 'Abdullah, Muhammad 'Ali);
      // tanda petik di tengah kata mempertahankan atWordStart=false (huruf berikutnya huruf kecil, mis. Sya'ban, Ma`ruf).
      out += ch;
    } else if (/[a-z\u00C0-\u024F]/.test(ch)) {
      if (atWordStart) {
        out += ch.toUpperCase();
        atWordStart = false;
      } else {
        out += ch;
      }
    } else {
      out += ch;
      atWordStart = false;
    }
  }
  return out;
}

function formatDaiListByProvince_(daiItems, groupByProvince, enabledFlag, emptyText) {
  if (!enabledFlag) return '_(disembunyikan)_';
  if (!Array.isArray(daiItems) || daiItems.length === 0) return emptyText;
  var sorted = daiItems.slice().sort(function(a, b) {
    return String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' });
  });
  if (!groupByProvince) {
    return sorted.map(function(d, idx) { return (idx + 1) + '. ' + formatProperPersonName_(d.nama); }).join('\n');
  }
  var byProv = {};
  sorted.forEach(function(d) {
    var code = Number(d.provCode || 999);
    var pName = String(d.provName || 'Lainnya');
    var key = String(code) + '|' + pName;
    if (!byProv[key]) byProv[key] = { code: code, name: pName, items: [] };
    byProv[key].items.push(d);
  });
  var groups = Object.keys(byProv).map(function(k) { return byProv[k]; });
  groups.sort(function(a, b) {
    if (a.code !== b.code) return a.code - b.code;
    return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
  });
  return groups.map(function(g) {
    var lines = g.items.map(function(d, idx) { return (idx + 1) + '. ' + formatProperPersonName_(d.nama); }).join('\n');
    return '📍 *' + String(g.name || 'LAINNYA').toUpperCase() + ' (' + g.items.length + ')*\n' + lines;
  }).join('\n\n');
}

function upgradeLegacySplitRecapTemplate_(rawTpl, defaultTpl) {
  var tpl = String(rawTpl || '').trim();
  if (!tpl) return String(defaultTpl || '');
  if (tpl.indexOf('{rincian_semua}') !== -1) return String(rawTpl);
  var isLegacyV1Split = tpl.indexOf('{daftar_sudah}') !== -1 && tpl.indexOf('{daftar_belum}') !== -1;
  var isLegacyV2Split = tpl.indexOf('{rincian_belum}') !== -1 && tpl.indexOf('{rincian_diterima}') !== -1;
  if (isLegacyV1Split || isLegacyV2Split) {
    return String(defaultTpl || '');
  }
  return String(rawTpl);
}

function formatDaiUnifiedByProvince_(daiItems, groupByProvince, emptyText) {
  if (!Array.isArray(daiItems) || daiItems.length === 0) return emptyText;
  var sorted = daiItems.slice().sort(function(a, b) {
    return String(a.nama || '').localeCompare(String(b.nama || ''), 'id', { sensitivity: 'base' });
  });
  if (!groupByProvince) {
    return sorted.map(function(d) {
      return getDaiStatusIcon_(d.bucket) + ' ' + formatProperPersonName_(d.nama);
    }).join('\n');
  }
  var byProv = {};
  sorted.forEach(function(d) {
    var code = Number(d.provCode || 999);
    var pName = String(d.provName || 'Lainnya');
    var key = String(code) + '|' + pName;
    if (!byProv[key]) byProv[key] = { code: code, name: pName, items: [] };
    byProv[key].items.push(d);
  });
  var groups = Object.keys(byProv).map(function(k) { return byProv[k]; });
  groups.sort(function(a, b) {
    if (a.code !== b.code) return a.code - b.code;
    return a.name.localeCompare(b.name, 'id', { sensitivity: 'base' });
  });
  return groups.map(function(g) {
    var lines = g.items.map(function(d) {
      return getDaiStatusIcon_(d.bucket) + ' ' + formatProperPersonName_(d.nama);
    }).join('\n');
    return '📍 *' + String(g.name || 'LAINNYA').toUpperCase() + ' (' + g.items.length + ')*\n' + lines;
  }).join('\n\n');
}

function resolvePreOpenHour_(rem) {
  var pre = rem.preOpen || {};
  var cd = rem.countdown || {};
  var manual = String(pre.manualSendHour || '').trim();
  if (/^\d{2}:\d{2}$/.test(manual)) return manual;
  var openParts = String(cd.openTime || '00:00').split(':');
  var openMin = (Number(openParts[0]) || 0) * 60 + (Number(openParts[1]) || 0);
  var shiftMin = Math.max(1, Math.min(48, Number(pre.hoursBeforeOpen) || 6)) * 60;
  var resMin = ((openMin - shiftMin) % 1440 + 1440) % 1440;
  var hh = String(Math.floor(resMin / 60));
  var mm = String(resMin % 60);
  return (hh.length < 2 ? '0' + hh : hh) + ':' + (mm.length < 2 ? '0' + mm : mm);
}

function computeReminderCountdown_(rem, nowDate, bulanLabel) {
  var cd = rem.countdown || {};
  var openDay = Math.max(1, Math.min(28, Number(cd.openDay || rem.startDay || 1)));
  var closeDay = Math.max(openDay, Math.min(31, Number(cd.closeDay || rem.endDay || 5)));
  var openTime = /^\d{2}:\d{2}$/.test(String(cd.openTime || '')) ? String(cd.openTime) : '00:00';
  var closeTime = /^\d{2}:\d{2}$/.test(String(cd.closeTime || '')) ? String(cd.closeTime) : '23:59';

  var wYear = Number(Utilities.formatDate(nowDate, 'Asia/Makassar', 'yyyy'));
  var wMonth = Number(Utilities.formatDate(nowDate, 'Asia/Makassar', 'MM')); // 1..12
  var wDay = Number(Utilities.formatDate(nowDate, 'Asia/Makassar', 'd'));

  var cParts = closeTime.split(':');
  var cH = Number(cParts[0]) || 23;
  var cM = Number(cParts[1]) || 59;

  // Hitung target penutupan dalam WITA (UTC+8):
  // Jika hari ini <= closeDay -> tutup bulan berjalan; jika > closeDay -> tutup bulan berikutnya
  var targetYear = wYear;
  var targetMonth = wMonth;
  if (wDay > closeDay) {
    targetMonth += 1;
    if (targetMonth > 12) { targetMonth = 1; targetYear += 1; }
  }
  var maxDayInTarget = new Date(targetYear, targetMonth, 0).getDate();
  var effCloseDay = Math.min(closeDay, maxDayInTarget);
  var deadlineUtcMs = Date.UTC(targetYear, targetMonth - 1, effCloseDay, cH, cM, 59) - (8 * 3600000);
  var diffMs = Math.max(0, deadlineUtcMs - nowDate.getTime());
  var totalMin = Math.floor(diffMs / 60000);
  var sisaHari = Math.floor(totalMin / 1440);
  var sisaJam = Math.floor((totalMin % 1440) / 60);
  var sisaMenit = totalMin % 60;
  var sisaWaktuTeks = sisaHari + ' hari, ' + sisaJam + ' jam, ' + sisaMenit + ' menit';

  // Hari & tanggal contoh pengisian: tgl buka di bulan pelaporan aktif (targetMonth)
  var openDateObj = new Date(Date.UTC(targetYear, targetMonth - 1, Math.min(openDay, maxDayInTarget), 4, 0, 0)); // 12:00 WITA
  var dayIdx = Number(Utilities.formatDate(openDateObj, 'Asia/Makassar', 'u')) % 7; // 1=Mon..7=Sun -> %7: 0=Sun..6=Sat
  var hariTanggalContoh = WA_DAY_NAMES_ID_[dayIdx] + ', ' + Math.min(openDay, maxDayInTarget) + ' ' + WA_MONTH_NAMES_ID_[targetMonth - 1] + ' ' + targetYear;

  var preOpenHour = resolvePreOpenHour_(rem);
  var preOpenDayLabel = openDay === 1 ? 'H-1 (akhir bulan)' : ('Tgl ' + (openDay - 1));

  return {
    sisaHari: sisaHari,
    sisaJam: sisaJam,
    sisaMenit: sisaMenit,
    sisaWaktuTeks: sisaWaktuTeks,
    isWithinWindow: wDay >= openDay && wDay <= closeDay,
    isClosed: diffMs === 0,
    openDay: openDay,
    openTime: openTime,
    closeDay: closeDay,
    closeTime: closeTime,
    hariTanggalContoh: hariTanggalContoh,
    jadwalPraBukaLabel: preOpenDayLabel + ' · ' + preOpenHour + ' WITA',
    jadwalBukaLabel: 'Tgl ' + openDay + ' · ' + openTime + ' WITA',
    jadwalTutupLabel: 'Tgl ' + closeDay + ' · ' + closeTime + ':59 WITA',
    preOpenHour: preOpenHour
  };
}

function collectKinerjaReminderContext_(payload) {
  var cfg = (payload && payload.config) ? mergeWaNotifConfig_(payload.config) : (getWaNotifConfig_().config || getDefaultWaNotifConfig_());
  var rem = cfg.kinerjaReminder;
  var bulanLabel = resolveReminderTargetBulan_(rem.targetPeriodMode, payload && payload.bulan);
  var bulanKapital = bulanLabel.toUpperCase();
  var bulanKey = normalizeBulanCompare_(bulanLabel);
  var appLink = String(rem.appShortLink || 'https://s.wahdah.or.id/sapadai').trim();

  var ss = getSpreadsheet_();
  var ssTz = (ss && typeof ss.getSpreadsheetTimeZone === 'function' && ss.getSpreadsheetTimeZone()) || 'Asia/Makassar';
  var sdmSh = resolveSheet_(ss, 'SDM');
  var penSh = resolveSheet_(ss, 'Penempatan');
  var kelSh = resolveSheet_(ss, 'KelompokDai');
  var lapSh = resolveSheet_(ss, 'Laporan');
  var verSh = resolveSheet_(ss, 'Riwayat_Verifikasi');

  var statusMap = {};
  var unitMap = {};
  var provMap = {};
  var kodeWilMap = {};
  if (penSh && penSh.getLastRow() >= 2) {
    var pHm = getHeaderMap_(penSh);
    var pRows = penSh.getRange(2, 1, penSh.getLastRow() - 1, pHm.headers.length).getDisplayValues();
    var colPid = colIdx_(pHm, 'ID_Dai', ['id_dai', 'dai_id', 'ID', 'id']);
    var colPStatus = colIdx_(pHm, 'Status', ['status', 'statusKeaktifan', 'status_keaktifan']);
    var colPUnit = colIdx_(pHm, 'Unit', ['unit', 'unit_penempatan']);
    var colProv = colIdx_(pHm, 'Provinsi', ['provinsi']);
    var colKode = colIdx_(pHm, 'Kode_Wilayah', ['kode_wilayah', 'id_wilayah', 'kodeWilayah']);
    for (var pi = 0; pi < pRows.length; pi++) {
      var pid = colPid >= 0 ? cleanSheetText_(pRows[pi][colPid]).toUpperCase() : '';
      if (!pid) continue;
      if (colPStatus >= 0) statusMap[pid] = cleanSheetText_(pRows[pi][colPStatus]);
      if (colPUnit >= 0) unitMap[pid] = cleanSheetText_(pRows[pi][colPUnit]);
      if (colProv >= 0) provMap[pid] = cleanSheetText_(pRows[pi][colProv]);
      if (colKode >= 0) kodeWilMap[pid] = cleanSheetText_(pRows[pi][colKode]);
    }
  }

  var kelompoksByDai = {};
  if (kelSh && kelSh.getLastRow() >= 2) {
    var kHm = getHeaderMap_(kelSh);
    var kRows = kelSh.getRange(2, 1, kelSh.getLastRow() - 1, kHm.headers.length).getDisplayValues();
    var colKName = colIdx_(kHm, 'namaKelompok', ['nama_kelompok', 'Nama_Kelompok']);
    var colKMembers = colIdx_(kHm, 'memberIdsJson', ['member_ids_json', 'memberIds', 'members']);
    for (var ki = 0; ki < kRows.length; ki++) {
      var kName = colKName >= 0 ? cleanSheetText_(kRows[ki][colKName]) : '';
      var mJson = colKMembers >= 0 ? cleanSheetText_(kRows[ki][colKMembers]) : '[]';
      if (!kName || !mJson) continue;
      var mArr = [];
      try {
        var parsedM = JSON.parse(mJson);
        if (Array.isArray(parsedM)) mArr = parsedM;
      } catch (eKm) {
        mArr = mJson.split(/[\s,;]+/).filter(Boolean);
      }
      for (var mi = 0; mi < mArr.length; mi++) {
        var uId = cleanSheetText_(mArr[mi]).toUpperCase();
        if (!uId) continue;
        if (!kelompoksByDai[uId]) kelompoksByDai[uId] = [];
        if (kelompoksByDai[uId].indexOf(kName) === -1) {
          kelompoksByDai[uId].push(kName);
        }
      }
    }
  }

  var activeDaiList = [];
  if (sdmSh && sdmSh.getLastRow() >= 2) {
    var sHm = getHeaderMap_(sdmSh);
    var sRows = sdmSh.getRange(2, 1, sdmSh.getLastRow() - 1, sHm.headers.length).getDisplayValues();
    var colSid = colIdx_(sHm, 'id', ['ID', 'id_dai', 'ID_Dai']);
    var colRole = colIdx_(sHm, 'role', ['Role']);
    var colNama = colIdx_(sHm, 'namaLengkap', ['nama_lengkap', 'nama', 'Nama']);
    var colGender = colIdx_(sHm, 'gender', ['Gender', 'jk', 'jenis_kelamin']);
    var colWa = colIdx_(sHm, 'whatsapp', ['noWa', 'no_wa', 'wa', 'WA']);
    var colEmail = colIdx_(sHm, 'email', ['Email']);
    var adminRolesSkip = {
      super_admin: true,
      admin: true,
      admin_muslimah: true,
      pj_transfer: true,
      admin_viewer: true
    };
    for (var si = 0; si < sRows.length; si++) {
      var sr = sRows[si];
      var sid = colSid >= 0 ? cleanSheetText_(sr[colSid]).toUpperCase() : '';
      if (!sid) continue;
      if (typeof SUPER_ADMIN_PRIMARY_ID !== 'undefined' && sid === String(SUPER_ADMIN_PRIMARY_ID).toUpperCase()) continue;
      var roleStr = colRole >= 0 ? cleanSheetText_(sr[colRole]).toLowerCase() : '';
      if (adminRolesSkip[roleStr]) continue;
      var stAktif = (statusMap[sid] || 'Aktif').toLowerCase();
      if (stAktif !== 'aktif') continue;
      var nama = colNama >= 0 ? (cleanSheetText_(sr[colNama]) || sid) : sid;
      var gender = colGender >= 0 ? cleanSheetText_(sr[colGender]).toUpperCase() : 'L';
      var provInfo = resolveProvinceCodeAndName_(provMap[sid] || '', kodeWilMap[sid] || '');
      var kelList = kelompoksByDai[sid] || [];
      activeDaiList.push({
        id: sid,
        nama: nama,
        gender: gender === 'P' ? 'P' : 'L',
        kelompok: kelList[0] || '',
        kelompoks: kelList,
        unit: unitMap[sid] || '',
        provCode: provInfo.code,
        provName: provInfo.name,
        wa: colWa >= 0 ? normalizeKinerjaWaDigits_(cleanSheetText_(sr[colWa])) : '',
        email: colEmail >= 0 ? cleanSheetText_(sr[colEmail]) : ''
      });
    }
  }
  activeDaiList.sort(function(a, b) {
    return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
  });

  // 2. Cek laporan terakhir yang dikirim per Dai di bulan target (tahan Date object, apostrof, & variasi format bulan)
  var latestReportByDai = {};
  if (lapSh && lapSh.getLastRow() >= 2) {
    var lHm = getHeaderMap_(lapSh);
    var lRange = lapSh.getRange(2, 1, lapSh.getLastRow() - 1, lHm.headers.length);
    var lDisp = lRange.getDisplayValues();
    var lRaw = lRange.getValues();
    var colId = colIdx_(lHm, 'id_pengguna', ['dai_id', 'id_dai', 'ID_Dai']);
    var colBln = colIdx_(lHm, 'bulan_laporan', ['bulan', 'Bulan_Laporan']);
    var colLapId = colIdx_(lHm, 'id_laporan', ['id', 'ID_Laporan']);
    var colKodeLap = colIdx_(lHm, 'kode_laporan', ['Kode_Laporan']);
    var colLapTs = colIdx_(lHm, 'timestamp', ['Timestamp', 'updated_at', 'created_at']);
    if (colId >= 0 && (colBln >= 0 || colKodeLap >= 0 || colLapId >= 0)) {
      for (var li = 0; li < lDisp.length; li++) {
        var dBln = colBln >= 0 ? lDisp[li][colBln] : '';
        var rBln = colBln >= 0 ? lRaw[li][colBln] : '';
        var fbLap = (colKodeLap >= 0 ? lDisp[li][colKodeLap] : '') || (colLapId >= 0 ? lDisp[li][colLapId] : '');
        if (normalizeBulanCompare_(dBln, rBln, fbLap, ssTz) !== bulanKey) continue;
        var lid = cleanSheetText_(lDisp[li][colId]).toUpperCase();
        if (!lid) continue;
        var idLapVal = colLapId >= 0 ? cleanSheetText_(lDisp[li][colLapId]) : '';
        var tsMs = colLapTs >= 0 ? parseIndoTimestampMsGas_(lDisp[li][colLapTs], lRaw[li][colLapTs]) : 0;
        var prevRep = latestReportByDai[lid];
        if (!prevRep || tsMs > prevRep.tsMs || (tsMs === prevRep.tsMs && li >= prevRep.rowIdx)) {
          latestReportByDai[lid] = {
            idLaporan: idLapVal,
            tsMs: tsMs,
            rowIdx: li
          };
        }
      }
    }
  }

  // 3. Cek seluruh riwayat verifikasi per Dai di bulan target (dipasangkan dengan id_laporan terakhir agar revisi -02/-03 otomatis berstatus Menunggu Verifikasi)
  var verifListByDai = {};
  if (verSh && verSh.getLastRow() >= 2) {
    var vHm = getHeaderMap_(verSh);
    var vRange = verSh.getRange(2, 1, verSh.getLastRow() - 1, vHm.headers.length);
    var vDisp = vRange.getDisplayValues();
    var vRaw = vRange.getValues();
    var colVId = colIdx_(vHm, 'id_dai', ['dai_id', 'id_pengguna', 'ID_Dai']);
    var colVBln = colIdx_(vHm, 'bulan_laporan', ['bulan', 'Bulan_Laporan']);
    var colVLapId = colIdx_(vHm, 'id_laporan', ['ID_Laporan']);
    var colVStatus = colIdx_(vHm, 'status', ['Status']);
    var colVNote = colIdx_(vHm, 'catatan', ['keterangan', 'Catatan', 'Keterangan']);
    var colVTs = colIdx_(vHm, 'timestamp', ['Timestamp', 'created_at']);
    if (colVId >= 0 && colVStatus >= 0 && (colVBln >= 0 || colVLapId >= 0)) {
      for (var vi = 0; vi < vDisp.length; vi++) {
        var vdBln = colVBln >= 0 ? vDisp[vi][colVBln] : '';
        var vrBln = colVBln >= 0 ? vRaw[vi][colVBln] : '';
        var vLapId = colVLapId >= 0 ? cleanSheetText_(vDisp[vi][colVLapId]) : '';
        if (normalizeBulanCompare_(vdBln, vrBln, vLapId, ssTz) !== bulanKey) continue;
        var vid = cleanSheetText_(vDisp[vi][colVId]).toUpperCase();
        var vst = cleanSheetText_(vDisp[vi][colVStatus]);
        if (!vid || !vst) continue;
        var vNote = colVNote >= 0 ? cleanSheetText_(vDisp[vi][colVNote]) : '';
        var vTsMs = colVTs >= 0 ? parseIndoTimestampMsGas_(vDisp[vi][colVTs], vRaw[vi][colVTs]) : 0;
        if (!verifListByDai[vid]) verifListByDai[vid] = [];
        verifListByDai[vid].push({
          idLaporan: vLapId,
          status: vst,
          catatan: vNote,
          tsMs: vTsMs,
          rowIdx: vi
        });
      }
    }
  }

  var nowDate = new Date();
  var tanggalStr = Utilities.formatDate(nowDate, 'Asia/Makassar', 'dd-MM-yyyy');
  var jamStr = Utilities.formatDate(nowDate, 'Asia/Makassar', 'HH:mm');
  var tahunStr = Utilities.formatDate(nowDate, 'Asia/Makassar', 'yyyy');
  var cdInfo = computeReminderCountdown_(rem, nowDate, bulanLabel);

  var baseVars = {
    bulan: bulanLabel,
    bulan_kapital: bulanKapital,
    hari_tanggal_contoh: cdInfo.hariTanggalContoh,
    tgl_buka: cdInfo.openDay,
    tgl_tutup: cdInfo.closeDay,
    sisa_hari: cdInfo.sisaHari,
    sisa_jam: cdInfo.sisaJam,
    sisa_menit: cdInfo.sisaMenit,
    sisa_waktu: cdInfo.sisaWaktuTeks,
    tahun: tahunStr,
    tanggal: tanggalStr,
    jam: jamStr,
    waktu_wita: nowWita_(),
    nama_aplikasi: 'SAPADAI',
    link_aplikasi: appLink
  };

  // Klasifikasi global 4 status per Dai — sinkron 100% dengan logika Verifikasi Laporan (resolveDaiMonthVerificationStatus)
  var classifiedDai = activeDaiList.map(function(d) {
    var rep = latestReportByDai[d.id] || null;
    if (!rep) {
      return Object.assign({}, d, {
        bucket: 'belum',
        verStatus: '',
        verNote: ''
      });
    }
    var vList = (verifListByDai[d.id] || []).slice().sort(function(a, b) {
      if (a.tsMs !== b.tsMs) return a.tsMs - b.tsMs;
      return a.rowIdx - b.rowIdx;
    });
    var targetLapId = String(rep.idLaporan || '').trim().toUpperCase();
    var matchedVerifs = targetLapId
      ? vList.filter(function(v) {
          return String(v.idLaporan || '').trim().toUpperCase() === targetLapId;
        })
      : vList;
    var lastVer = matchedVerifs.length > 0 ? matchedVerifs[matchedVerifs.length - 1] : null;
    var verStatus = lastVer ? lastVer.status : '';
    var verNote = lastVer ? lastVer.catatan : '';
    var vSt = String(verStatus || '').toLowerCase();
    var isRejected = vSt.indexOf('tolak') !== -1 || vSt.indexOf('revisi') !== -1;
    var isApproved = vSt.indexOf('terima') !== -1 || vSt.indexOf('setuju') !== -1 || vSt.indexOf('valid') !== -1 || vSt === 'ok';
    var bucket = 'menunggu';
    if (isRejected) bucket = 'ditolak';
    else if (isApproved) bucket = 'diterima';
    return Object.assign({}, d, {
      bucket: bucket,
      verStatus: verStatus,
      verNote: verNote
    });
  });

  // Modul 1: Pra-Buka Previews
  var pre = rem.preOpen || {};
  var preOpenPreviews = [
    {
      key: 'format_laporan',
      title: '1. Format Laporan Kinerja Dai (WA)',
      enabled: pre.sendFormatLaporan !== false,
      renderedMessage: interpolateWaNotifTemplate_(pre.templateFormatLaporan, baseVars)
    },
    {
      key: 'format_persetujuan',
      title: '2. Format Persetujuan Pimpinan Tempat Tugas',
      enabled: pre.sendFormatPersetujuan !== false,
      renderedMessage: interpolateWaNotifTemplate_(pre.templateFormatPersetujuan, baseVars)
    },
    {
      key: 'arahan_umum',
      title: '3. Format Arahan Umum & Link SAPADAI',
      enabled: pre.sendArahanUmum !== false,
      renderedMessage: interpolateWaNotifTemplate_(pre.templateArahanUmum, baseVars)
    }
  ];

  var targets = rem.targetGroups.length > 0
    ? rem.targetGroups
    : [{ jid: 'PREVIEW_ONLY', name: 'Contoh Grup Dai (Belum Dipilih)', genderFilter: 'ALL', kelompokFilter: '' }];

  // Modul 2: Countdown Previews (pakai nama grup pertama sebagai contoh)
  var sampleGrp = targets[0];
  var cdVars = Object.assign({}, baseVars, {
    nama_grup: sampleGrp.name,
    kelompok: sampleGrp.kelompokFilter || 'Semua Kelompok'
  });
  var cd = rem.countdown || {};
  var countdownPreviews = {
    open: interpolateWaNotifTemplate_(cd.templateOpen, cdVars),
    countdown: interpolateWaNotifTemplate_(cd.templateCountdown, cdVars),
    close: interpolateWaNotifTemplate_(cd.templateClose, cdVars)
  };

  // Modul 3: Pengingat Personal (Email, App & Opsi WA) — HANYA Belum Masuk & Ditolak (default)
  var per = rem.personal || {};
  var eligiblePersonal = classifiedDai.filter(function(d) {
    if (per.onlyNotSubmittedOrRejected !== false) {
      return d.bucket === 'belum' || d.bucket === 'ditolak';
    }
    return true;
  });

  var totalPersBelum = 0;
  var totalPersDitolak = 0;
  var totalPersEmail = 0;
  var totalPersWa = 0;
  var personalEntries = eligiblePersonal.map(function(d) {
    if (d.bucket === 'belum') totalPersBelum++;
    if (d.bucket === 'ditolak') totalPersDitolak++;
    if (d.email && d.email.indexOf('@') !== -1) totalPersEmail++;
    if (d.wa && d.wa.length >= 10) totalPersWa++;
    var isRej = d.bucket === 'ditolak';
    var stLabel = isRej ? 'Ditolak / Perlu Revisi' : (d.bucket === 'belum' ? 'Belum Masuk' : (d.bucket === 'menunggu' ? 'Menunggu Verifikasi' : 'Diterima'));
    var formattedPersonalName = formatNotifNameWithUstaz_(d.nama, d.gender);
    var pVars = Object.assign({}, baseVars, {
      nama_dai: formattedPersonalName,
      id_dai: d.id,
      kelompok: d.kelompok || '-',
      provinsi: d.provName,
      status_laporan: stLabel,
      catatan_tolak: d.verNote || 'Mohon periksa rincian revisi di portal SAPADAI.'
    });
    var tplBody = isRej ? (per.rejectedMessageTemplate || per.messageTemplate) : per.messageTemplate;
    return {
      dai: d,
      idDai: d.id,
      namaDai: formattedPersonalName,
      email: d.email,
      wa: d.wa,
      provinsi: d.provName,
      kelompok: d.kelompok || '-',
      statusLaporan: stLabel,
      catatanTolak: d.verNote || '',
      renderedSubject: interpolateWaNotifTemplate_(per.subjectTemplate, pVars),
      renderedMessage: interpolateWaNotifTemplate_(tplBody, pVars)
    };
  });

  // Modul 4: Rekap Harian per Grup (dikelompokkan per Provinsi urut Kode Wilayah 11-96 & nama A-Z)
  var groupByProv = rem.groupByProvinceCode !== false;
  var previews = targets.map(function(grp) {
    var scoped = classifiedDai.filter(function(d) {
      if (grp.genderFilter === 'L' && d.gender !== 'L') return false;
      if (grp.genderFilter === 'P' && d.gender !== 'P') return false;
      if (grp.kelompokFilter) {
        var targetKel = String(grp.kelompokFilter || '').trim().toLowerCase();
        var kList = Array.isArray(d.kelompoks) && d.kelompoks.length > 0
          ? d.kelompoks
          : (d.kelompok ? [d.kelompok] : []);
        var inKel = kList.some(function(kName) {
          return String(kName || '').trim().toLowerCase() === targetKel;
        });
        if (!inKel) return false;
      }
      return true;
    });

    var diterima = [];
    var menunggu = [];
    var belum = [];
    var ditolak = [];
    var provSet = {};

    scoped.forEach(function(d) {
      provSet[d.provName] = true;
      if (d.bucket === 'ditolak') ditolak.push(d);
      else if (d.bucket === 'diterima') diterima.push(d);
      else if (d.bucket === 'menunggu') menunggu.push(d);
      else belum.push(d);
    });

    var sudahAll = diterima.concat(menunggu);
    var total = scoped.length;
    var persen = total > 0 ? Math.round((sudahAll.length / total) * 100) : 0;

    var includedUnified = scoped.filter(function(d) {
      if (d.bucket === 'belum') return rem.includeNotSubmittedNames !== false;
      if (d.bucket === 'ditolak') return rem.includeRejectedNames !== false;
      if (d.bucket === 'menunggu') return rem.includePendingNames !== false;
      if (d.bucket === 'diterima') return rem.includeApprovedNames !== false;
      return true;
    });

    var rincianSemua = formatDaiUnifiedByProvince_(includedUnified, groupByProv, '_Tidak ada data Dai yang ditampilkan_');
    var rincianBelum = formatDaiListByProvince_(belum, groupByProv, rem.includeNotSubmittedNames !== false, '_Alhamdulillah semua sudah mengisi_');
    var rincianMenunggu = formatDaiListByProvince_(menunggu, groupByProv, rem.includePendingNames !== false, '_Tidak ada laporan menunggu verifikasi_');
    var rincianDitolak = formatDaiListByProvince_(ditolak, groupByProv, rem.includeRejectedNames !== false, '_Tidak ada laporan ditolak/revisi_');
    var rincianDiterima = formatDaiListByProvince_(diterima, groupByProv, rem.includeApprovedNames !== false, '_Belum ada laporan diterima_');
    var daftarSudahLegacy = formatDaiListByProvince_(sudahAll, groupByProv, rem.includeSubmittedNames !== false, '_Belum ada yang mengisi_');

    var grpVars = Object.assign({}, baseVars, {
      nama_grup: grp.name,
      kelompok: grp.kelompokFilter || 'Semua Kelompok',
      total_dai: total,
      jml_sudah: sudahAll.length,
      jml_diterima: diterima.length,
      jml_menunggu: menunggu.length,
      jml_belum: belum.length,
      jml_ditolak: ditolak.length,
      persen_sudah: persen,
      rincian_semua: rincianSemua,
      rincian_belum: rincianBelum,
      rincian_menunggu: rincianMenunggu,
      rincian_ditolak: rincianDitolak,
      rincian_diterima: rincianDiterima,
      // Placeholder lama tetap dipertahankan agar template lama kompatibel
      daftar_sudah: daftarSudahLegacy,
      daftar_belum: rincianBelum,
      daftar_ditolak: rincianDitolak
    });

    // Jika template tersimpan masih memakai template versi terpisah (v1 {daftar_sudah}/{daftar_belum} atau v2 {rincian_belum}/{rincian_diterima}), otomatis gunakan format gabungan per provinsi
    var activeRecapTpl = upgradeLegacySplitRecapTemplate_(
      rem.template,
      getDefaultWaNotifConfig_().kinerjaReminder.template
    );

    return {
      groupJid: grp.jid,
      groupName: grp.name,
      genderFilter: grp.genderFilter,
      kelompokFilter: grp.kelompokFilter || '',
      bulanLabel: bulanLabel,
      totalDai: total,
      jmlSudah: sudahAll.length,
      jmlDiterima: diterima.length,
      jmlMenunggu: menunggu.length,
      jmlBelum: belum.length,
      jmlDitolak: ditolak.length,
      persenSudah: persen,
      provinceCount: Object.keys(provSet).length,
      renderedMessage: interpolateWaNotifTemplate_(activeRecapTpl, grpVars)
    };
  });

  return {
    cfg: cfg,
    rem: rem,
    bulanLabel: bulanLabel,
    bulanKapital: bulanKapital,
    baseVars: baseVars,
    countdownInfo: cdInfo,
    preOpenPreviews: preOpenPreviews,
    countdownPreviews: countdownPreviews,
    personalEntries: personalEntries,
    personalPreview: {
      totalEligible: personalEntries.length,
      totalBelum: totalPersBelum,
      totalDitolak: totalPersDitolak,
      totalWithEmail: totalPersEmail,
      totalWithWa: totalPersWa,
      samples: personalEntries.slice(0, 40).map(function(e) {
        return {
          idDai: e.idDai,
          namaDai: e.namaDai,
          email: e.email,
          wa: e.wa,
          provinsi: e.provinsi,
          kelompok: e.kelompok,
          statusLaporan: e.statusLaporan,
          catatanTolak: e.catatanTolak,
          renderedSubject: e.renderedSubject,
          renderedMessage: e.renderedMessage
        };
      })
    },
    previews: previews
  };
}

function buildKinerjaReminderPreview_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  try {
    var ctx = collectKinerjaReminderContext_(payload);
    return {
      ok: true,
      bulanLabel: ctx.bulanLabel,
      bulanKapital: ctx.bulanKapital,
      countdownInfo: ctx.countdownInfo,
      preOpenPreviews: ctx.preOpenPreviews,
      countdownPreviews: ctx.countdownPreviews,
      personalPreview: ctx.personalPreview,
      previews: ctx.previews,
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyusun preview reminder kinerja: ' + err.message };
  }
}

function createBatchPersonalAppNotifications_(entries, actorId, actorName) {
  if (!Array.isArray(entries) || entries.length === 0) return 0;
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(15000)) return 0;
  try {
    var ss = getSpreadsheet_();
    var sheet = ensureSheetWithHeaders_(ss, 'PushNotifikasi', SAPADAI_SHEETS.PushNotifikasi);
    var hm = getHeaderMap_(sheet);
    var headers = hm.headers;
    var nowMs = Date.now();
    var nowStr = nowWita_();
    var rowsToAppend = [];

    entries.forEach(function(e, idx) {
      if (!e.idDai) return;
      var cleanBody = String(e.renderedMessage || '')
        .replace(/\*([^*\n]+)\*/g, '$1')
        .replace(/_([^_\n]+)_/g, '$1')
        .trim();
      if (!cleanBody) return;
      var rec = {
        id: 'AUTO_REMINDER_' + nowMs + '_' + idx + '_' + Math.floor(Math.random() * 1000),
        title: String(e.renderedSubject || 'Pengingat Laporan Kinerja'),
        body: cleanBody,
        priority: e.statusLaporan.indexOf('Ditolak') !== -1 ? 'urgent' : 'high',
        targetMenu: 'laporan',
        targetType: 'selected',
        targetSummary: String(e.namaDai || e.idDai),
        targetUserIdsJson: JSON.stringify([String(e.idDai)]),
        recipientCount: 1,
        readByJson: '[]',
        readCount: 0,
        senderId: String(actorId || 'SYSTEM'),
        senderName: String(actorName || 'Pengingat Otomatis SAPADAI'),
        senderRole: 'system',
        createdAt: nowStr,
        createdAtMs: nowMs + idx,
        status: 'SENT',
        channelsJson: JSON.stringify(['app']),
        deliverySummary: 'Pengingat Kinerja Personal (1)'
      };
      rowsToAppend.push(headers.map(function(h) { return rec[h] !== undefined ? rec[h] : ''; }));
    });

    if (rowsToAppend.length > 0) {
      sheet.getRange(sheet.getLastRow() + 1, 1, rowsToAppend.length, headers.length).setValues(rowsToAppend);
    }
    return rowsToAppend.length;
  } catch (err) {
    Logger.log('createBatchPersonalAppNotifications_ error: ' + err);
    return 0;
  } finally {
    lock.releaseLock();
  }
}

function sendKinerjaReminderNow_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  try {
    var mode = String((payload && payload.mode) || 'daily_recap').trim().toLowerCase();
    var validModes = { pre_open: true, open: true, countdown: true, close: true, personal: true, daily_recap: true };
    if (!validModes[mode]) mode = 'daily_recap';

    var ctx = collectKinerjaReminderContext_(payload);
    var cfg = ctx.cfg;
    var rem = ctx.rem;
    var actorId = String((payload && payload.actorId) || SUPER_ADMIN_PRIMARY_ID);
    var actorName = String((payload && payload.actorName) || 'Super Admin');
    var nowMs = Date.now();

    // MODE 3: PENGINGAT PERSONAL (Email + Aplikasi + Opsi WA Japri)
    if (mode === 'personal') {
      var per = rem.personal || {};
      var entries = ctx.personalEntries || [];
      if (entries.length === 0) {
        return {
          ok: true,
          mode: mode,
          bulanLabel: ctx.bulanLabel,
          emailSent: 0,
          appSent: 0,
          waQueued: 0,
          message: 'Alhamdulillah, tidak ada Dai dengan status Belum Masuk atau Ditolak pada periode ' + ctx.bulanLabel + '.',
          timestamp: nowWita_()
        };
      }

      var appSent = 0;
      if (per.sendApp !== false) {
        appSent = createBatchPersonalAppNotifications_(entries, actorId, actorName);
      }

      var emailSent = 0;
      var emailFailed = 0;
      var emailQuotaStopped = false;
      if (per.sendEmail !== false) {
        var remainingQuota = 0;
        try { remainingQuota = MailApp.getRemainingDailyQuota(); } catch (eQ) { remainingQuota = 50; }
        for (var ei = 0; ei < entries.length; ei++) {
          var ent = entries[ei];
          if (!ent.email || ent.email.indexOf('@') === -1) continue;
          if (remainingQuota <= 2) {
            emailQuotaStopped = true;
            break;
          }
          var htmlBody = formatAutoDaiEmailHtml_(ent.renderedSubject, ent.renderedMessage);
          var mailRes = sendSapadaiEmail_(ent.email, ent.renderedSubject, ent.renderedMessage, htmlBody);
          if (mailRes && mailRes.ok) {
            emailSent++;
            remainingQuota--;
          } else {
            emailFailed++;
          }
        }
      }

      var waQueued = 0;
      if (per.sendWaJapri === true) {
        var crossSec = Math.max(30, Number(cfg.crossUserDelaySec || 120));
        var waItems = [];
        entries.forEach(function(ent, idx) {
          if (!ent.wa || ent.wa.length < 10) return;
          waItems.push({
            targetType: 'reminder_dai',
            targetJidOrPhone: ent.wa,
            targetName: ent.namaDai,
            daiId: ent.idDai,
            daiName: ent.namaDai,
            eventKey: 'kinerja_reminder_personal',
            fixedScheduledAtMs: nowMs + (idx * crossSec * 1000),
            message: ent.renderedMessage
          });
        });
        if (waItems.length > 0) {
          var qIds = enqueueRawWaMessages_(waItems, {
            eventKey: 'kinerja_reminder_personal',
            actorId: actorId,
            actorName: actorName,
            skipDedupe: true
          });
          waQueued = qIds.length;
        }
      }

      logActivity_({
        actorId: actorId,
        actorName: actorName,
        actorRole: 'super_admin',
        module: 'Notifikasi',
        action: 'KIRIM',
        targetId: 'KINERJA_REMINDER_PERSONAL',
        summary: 'Pengingat Personal Kinerja (' + ctx.bulanLabel + '): Email ' + emailSent + ', App ' + appSent + ', WA Japri antre ' + waQueued + ' dari ' + entries.length + ' Dai belum/ditolak',
        status: 'BERHASIL'
      });

      var msgSummary = 'Pengingat personal ' + ctx.bulanLabel + ' selesai: ' +
        'Aplikasi ' + appSent + ' Dai, Email ' + emailSent + ' terkirim' +
        (emailFailed > 0 ? ' (' + emailFailed + ' gagal)' : '') +
        (emailQuotaStopped ? ' [kuota harian Gmail tercapai]' : '') +
        (waQueued > 0 ? ', WA Japri ' + waQueued + ' masuk antrean terjadwal.' : ' (WA Japri nonaktif).');

      return {
        ok: true,
        mode: mode,
        bulanLabel: ctx.bulanLabel,
        totalEligible: entries.length,
        emailSent: emailSent,
        emailFailed: emailFailed,
        appSent: appSent,
        waQueued: waQueued,
        sent: emailSent + appSent,
        queuedCount: waQueued,
        message: msgSummary,
        timestamp: nowWita_()
      };
    }

    // MODE GRUP WA (pre_open, open, countdown, close, daily_recap) — pakai Antrean Terjadwal agar delay 5 menit aman dari timeout GAS
    var validGroups = (rem.targetGroups || []).filter(function(g) {
      return g && g.jid && g.jid !== 'PREVIEW_ONLY';
    });
    if (validGroups.length === 0) {
      return { ok: false, error: 'Belum ada Grup Kelompok Dai tujuan yang dipilih pada pengaturan Reminder Laporan.' };
    }

    var queueItems = [];
    var groupDelayMin = 0;

    if (mode === 'pre_open') {
      var pre = rem.preOpen || {};
      groupDelayMin = Math.max(0, Math.min(60, Number(pre.groupDelayMinutes !== undefined ? pre.groupDelayMinutes : 5)));
      var stepSec = Math.max(2, Math.min(120, Number(pre.messageStepDelaySec || 8)));
      var activeFormats = ctx.preOpenPreviews.filter(function(f) { return f.enabled && String(f.renderedMessage || '').trim(); });
      if (activeFormats.length === 0) {
        return { ok: false, error: 'Semua format Pra-Buka sedang nonaktif. Aktifkan minimal 1 format terlebih dahulu.' };
      }
      validGroups.forEach(function(grp, gIdx) {
        var grpStartMs = nowMs + (gIdx * groupDelayMin * 60000);
        activeFormats.forEach(function(fmt, fIdx) {
          var msg = interpolateWaNotifTemplate_(fmt.renderedMessage, {
            nama_grup: grp.name,
            kelompok: grp.kelompokFilter || 'Semua Kelompok'
          });
          queueItems.push({
            targetType: 'reminder_group',
            targetJidOrPhone: grp.jid,
            targetName: grp.name + ' · ' + fmt.key,
            daiId: 'GRUP',
            daiName: grp.name,
            eventKey: 'kinerja_preopen_' + fmt.key,
            fixedScheduledAtMs: grpStartMs + (fIdx * stepSec * 1000),
            message: msg
          });
        });
      });
    } else if (mode === 'open' || mode === 'countdown' || mode === 'close') {
      var cd = rem.countdown || {};
      groupDelayMin = Math.max(0, Math.min(60, Number(cd.groupDelayMinutes !== undefined ? cd.groupDelayMinutes : 2)));
      var tpl = mode === 'open' ? cd.templateOpen : (mode === 'close' ? cd.templateClose : cd.templateCountdown);
      validGroups.forEach(function(grp, gIdx) {
        var msg = interpolateWaNotifTemplate_(tpl, Object.assign({}, ctx.baseVars, {
          nama_grup: grp.name,
          kelompok: grp.kelompokFilter || 'Semua Kelompok'
        }));
        queueItems.push({
          targetType: 'reminder_group',
          targetJidOrPhone: grp.jid,
          targetName: grp.name,
          daiId: 'GRUP',
          daiName: grp.name,
          eventKey: 'kinerja_' + mode,
          fixedScheduledAtMs: nowMs + (gIdx * groupDelayMin * 60000),
          message: msg
        });
      });
    } else {
      // daily_recap
      groupDelayMin = Math.max(0, Math.min(60, Number(rem.dailyRecapGroupDelayMinutes !== undefined ? rem.dailyRecapGroupDelayMinutes : 2)));
      var validPreviews = (ctx.previews || []).filter(function(p) { return p.groupJid && p.groupJid !== 'PREVIEW_ONLY'; });
      validPreviews.forEach(function(p, gIdx) {
        queueItems.push({
          targetType: 'reminder_group',
          targetJidOrPhone: p.groupJid,
          targetName: p.groupName,
          daiId: 'GRUP',
          daiName: p.groupName,
          eventKey: 'kinerja_daily_recap',
          fixedScheduledAtMs: nowMs + (gIdx * groupDelayMin * 60000),
          message: p.renderedMessage
        });
      });
    }

    var queuedIds = enqueueRawWaMessages_(queueItems, {
      eventKey: 'kinerja_reminder_' + mode,
      actorId: actorId,
      actorName: actorName,
      skipDedupe: true
    });

    // Jalankan langsung item yang jatuh tempo sekarang (Grup pertama) agar terasa instan, sisanya jalan otomatis via Trigger 1 menit!
    var procRes = processWaNotifQueue_({ maxPerRun: 4, nearDueWindowMs: 25000 });
    var sentNow = Number((procRes && procRes.sent) || 0);
    var failedNow = Number((procRes && procRes.failed) || 0);
    var remainingQueued = Math.max(0, queuedIds.length - sentNow - failedNow);

    var modeLabelMap = {
      pre_open: 'Format Pra-Buka (3 Pesan)',
      open: 'Notif Pembukaan Laporan',
      countdown: 'Pengingat Hitung Mundur',
      close: 'Notif Penutupan Laporan',
      daily_recap: 'Rekap Harian per Provinsi'
    };
    var modeLabel = modeLabelMap[mode] || mode;

    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: 'super_admin',
      module: 'WhatsApp',
      action: 'KIRIM',
      targetId: 'KINERJA_REMINDER_' + mode.toUpperCase(),
      summary: 'Kirim ' + modeLabel + ' (' + ctx.bulanLabel + '): ' + sentNow + ' terkirim langsung, ' + remainingQueued + ' antre terjadwal (jeda ' + groupDelayMin + ' mnt/grup)',
      status: (sentNow > 0 || remainingQueued > 0) ? 'BERHASIL' : 'GAGAL'
    });

    return {
      ok: sentNow > 0 || remainingQueued > 0,
      mode: mode,
      bulanLabel: ctx.bulanLabel,
      sent: sentNow,
      failed: failedNow,
      queuedCount: queuedIds.length,
      remainingQueued: remainingQueued,
      groupDelayMinutes: groupDelayMin,
      message: modeLabel + ' (' + ctx.bulanLabel + ') dijadwalkan untuk ' + validGroups.length + ' grup (' + queuedIds.length + ' pesan). ' +
        sentNow + ' pesan langsung terkirim, ' + remainingQueued + ' pesan menyusul otomatis tiap jeda ' + groupDelayMin + ' menit via Antrean WAGate.',
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal mengirim reminder kinerja: ' + err.message };
  }
}

function matchScheduledHour_(hoursArr, curTotalMin) {
  if (!Array.isArray(hoursArr)) return '';
  for (var i = 0; i < hoursArr.length; i++) {
    var parts = String(hoursArr[i] || '').split(':');
    if (parts.length !== 2) continue;
    var targetMin = Number(parts[0]) * 60 + Number(parts[1]);
    var diff = curTotalMin - targetMin;
    if (diff >= 0 && diff <= 20) return hoursArr[i];
  }
  return '';
}

function runKinerjaReminderScheduled_() {
  var cfgRes = getWaNotifConfig_();
  var cfg = cfgRes.config;
  if (!cfg || !cfg.kinerjaReminder || !cfg.kinerjaReminder.enabled) return { ok: true, skipped: true };
  var rem = cfg.kinerjaReminder;
  var hasGroups = Array.isArray(rem.targetGroups) && rem.targetGroups.length > 0;

  var now = new Date();
  var day = Number(Utilities.formatDate(now, 'Asia/Makassar', 'd'));
  var curH = Number(Utilities.formatDate(now, 'Asia/Makassar', 'H'));
  var curM = Number(Utilities.formatDate(now, 'Asia/Makassar', 'm'));
  var curTotalMin = curH * 60 + curM;
  var todayKey = Utilities.formatDate(now, 'Asia/Makassar', 'yyyy-MM-dd');

  var tomorrow = new Date(now.getTime() + 86400000);
  var tomorrowDay = Number(Utilities.formatDate(tomorrow, 'Asia/Makassar', 'd'));

  var sentLog = Object.assign({}, rem.lastSentLog || {});
  var triggered = [];
  var changed = false;

  var cd = rem.countdown || {};
  var openDay = Math.max(1, Math.min(28, Number(cd.openDay || rem.startDay || 1)));
  var closeDay = Math.max(openDay, Math.min(31, Number(cd.closeDay || rem.endDay || 5)));

  // 1. MODUL PRA-BUKA (H-1 sebelum tanggal buka, default jam 18:00 WITA, jeda 5 menit antar grup)
  var pre = rem.preOpen || {};
  if (pre.enabled && hasGroups) {
    var isPreOpenDay = (openDay === 1) ? (tomorrowDay === 1) : (day === openDay - 1);
    if (isPreOpenDay) {
      var preHour = resolvePreOpenHour_(rem);
      var matchedPre = matchScheduledHour_([preHour], curTotalMin);
      var preKey = 'preopen_' + todayKey + '_' + preHour;
      if (matchedPre && !sentLog[preKey]) {
        var rPre = sendKinerjaReminderNow_({ mode: 'pre_open', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
        if (rPre && rPre.ok) {
          sentLog[preKey] = nowWita_();
          changed = true;
          triggered.push('pre_open');
        }
      }
    }
  }

  // 2. MODUL PEMBUKAAN (Tanggal buka pukul 00:00 WITA)
  if (day === openDay) {
    var openHour = String(cd.openTime || '00:00');
    var matchedOpen = matchScheduledHour_([openHour], curTotalMin);
    if (matchedOpen) {
      if (cd.enabled && cd.enableOpenNotif !== false && hasGroups) {
        var openGrpKey = 'open_grp_' + todayKey + '_' + openHour;
        if (!sentLog[openGrpKey]) {
          var rOpen = sendKinerjaReminderNow_({ mode: 'open', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
          if (rOpen && rOpen.ok) {
            sentLog[openGrpKey] = nowWita_();
            changed = true;
            triggered.push('open');
          }
        }
      }
      if (rem.personal && rem.personal.enabled && rem.personal.includeOpenNotif !== false) {
        var openPersKey = 'open_pers_' + todayKey + '_' + openHour;
        if (!sentLog[openPersKey]) {
          var rOpenPers = sendKinerjaReminderNow_({ mode: 'personal', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
          if (rOpenPers && rOpenPers.ok) {
            sentLog[openPersKey] = nowWita_();
            changed = true;
            triggered.push('personal_open');
          }
        }
      }
    }
  }

  // 3. MODUL COUNTDOWN GRUP & PENGINGAT PERSONAL (Tgl 1-5 harian, khusus hari terakhir tgl 5 tiap 6 jam)
  if (day >= openDay && day <= closeDay) {
    var cdHours = (day === closeDay && cd.enableLastDayInterval !== false)
      ? (cd.lastDaySendHours || ['00:00', '06:00', '12:00', '18:00'])
      : (cd.dailySendHours || ['08:00']);
    var matchedCd = matchScheduledHour_(cdHours, curTotalMin);
    if (matchedCd) {
      if (cd.enabled && cd.enableDailyCountdown !== false && hasGroups) {
        var cdKey = 'cd_' + todayKey + '_' + matchedCd;
        if (!sentLog[cdKey]) {
          var rCd = sendKinerjaReminderNow_({ mode: 'countdown', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
          if (rCd && rCd.ok) {
            sentLog[cdKey] = nowWita_();
            changed = true;
            triggered.push('countdown:' + matchedCd);
          }
        }
      }
      if (rem.personal && rem.personal.enabled && rem.personal.followCountdownSchedule !== false) {
        var persKey = 'pers_' + todayKey + '_' + matchedCd;
        if (!sentLog[persKey]) {
          var rPers = sendKinerjaReminderNow_({ mode: 'personal', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
          if (rPers && rPers.ok) {
            sentLog[persKey] = nowWita_();
            changed = true;
            triggered.push('personal:' + matchedCd);
          }
        }
      }
    }
  }

  // 4. MODUL PENUTUPAN (Tanggal tutup pukul 23:59:59 WITA — jendela 14 menit sebelum 23:59 agar trigger 15 menit tidak terlewat)
  if (day === closeDay && cd.enabled && cd.enableCloseNotif !== false && hasGroups) {
    var closeParts = String(cd.closeTime || '23:59').split(':');
    var closeTargetMin = (Number(closeParts[0]) || 23) * 60 + (Number(closeParts[1]) || 59);
    var closeWindowStart = Math.max(0, closeTargetMin - 14);
    var closeKey = 'close_' + todayKey;
    if (curTotalMin >= closeWindowStart && curTotalMin <= closeTargetMin + 1 && !sentLog[closeKey]) {
      var rClose = sendKinerjaReminderNow_({ mode: 'close', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
      if (rClose && rClose.ok) {
        sentLog[closeKey] = nowWita_();
        changed = true;
        triggered.push('close');
      }
    }
  }

  // 5. MODUL UPDATE REKAP HARIAN PER PROVINSI DI GRUP KELOMPOK
  if (rem.dailyRecapEnabled !== false && hasGroups && day >= rem.startDay && day <= rem.endDay) {
    var matchedRecap = matchScheduledHour_(rem.sendHours, curTotalMin);
    var recapKey = 'recap_' + todayKey + '_' + matchedRecap;
    if (matchedRecap && !sentLog[recapKey]) {
      var rRecap = sendKinerjaReminderNow_({ mode: 'daily_recap', actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS' });
      if (rRecap && rRecap.ok) {
        sentLog[recapKey] = nowWita_();
        changed = true;
        triggered.push('daily_recap:' + matchedRecap);
      }
    }
  }

  if (changed) {
    var keys = Object.keys(sentLog).sort();
    while (keys.length > 100) {
      delete sentLog[keys.shift()];
    }
    cfg.kinerjaReminder.lastSentLog = sentLog;
    saveWaNotifConfig_({ actorRole: 'super_admin', actorName: 'Trigger Otomatis GAS', config: cfg });
  }

  return { ok: true, triggered: triggered, skipped: triggered.length === 0 };
}

function getWaAutomationTriggersStatus_() {
  var queueActive = false;
  var reminderActive = false;
  try {
    var all = ScriptApp.getProjectTriggers();
    for (var i = 0; i < all.length; i++) {
      var fn = all[i].getHandlerFunction();
      if (fn === 'processWaNotifQueueTrigger') queueActive = true;
      if (fn === 'runKinerjaReminderTrigger') reminderActive = true;
    }
  } catch (eTr) {}
  return {
    queueTriggerActive: queueActive,
    reminderTriggerActive: reminderActive
  };
}

function syncWaAutomationTriggers_(payload) {
  var guard = assertWaRole_(payload, true);
  if (!guard.ok) return guard;
  try {
    var all = ScriptApp.getProjectTriggers();
    for (var i = 0; i < all.length; i++) {
      var fn = all[i].getHandlerFunction();
      if (fn === 'processWaNotifQueueTrigger' || fn === 'runKinerjaReminderTrigger') {
        ScriptApp.deleteTrigger(all[i]);
      }
    }
    ScriptApp.newTrigger('processWaNotifQueueTrigger').timeBased().everyMinutes(1).create();
    ScriptApp.newTrigger('runKinerjaReminderTrigger').timeBased().everyMinutes(15).create();
    return {
      ok: true,
      triggers: getWaAutomationTriggersStatus_(),
      message: 'Trigger otomatis GAS berhasil dipasang: Antrean Notifikasi (tiap 1 menit) & Reminder Laporan Kinerja (tiap 15 menit).',
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal memasang trigger GAS: ' + err.message };
  }
}

// Fungsi Top-Level untuk Google Apps Script Time-Driven Triggers
function processWaNotifQueueTrigger() {
  return processWaNotifQueue_({ maxPerRun: 12 });
}

function runKinerjaReminderTrigger() {
  return runKinerjaReminderScheduled_();
}

function syncWaAutomationTriggers() {
  return syncWaAutomationTriggers_({ actorRole: 'super_admin' });
}

/* ============================================================================
   RIWAYAT IMPOR, PENCATATAN & PEMULIHAN DATA (ROLLBACK SUPER ADMIN)
   Sheet: 12_Riwayat_Impor & 12_Riwayat_Impor_Data (chunk otomatis > 38k char)
   ============================================================================ */

var ROLLBACK_CELL_LIMIT_ = 38000;
var ROLLBACK_MAX_HISTORY_ = 150;

var ROLLBACK_TEXT_COLUMNS_ = {
  id: true,
  daiId: true,
  dai_id: true,
  ID: true,
  ID_Dai: true,
  ID_Riwayat: true,
  ID_Penempatan: true,
  ID_Wilayah: true,
  rekeningBerkah: true,
  rekening_berkah_mobile: true,
  nomor_rekening: true,
  bulan: true,
  bulanMulai: true,
  bulanSelesai: true,
  tanggalPenyaluran: true,
  terminTanggal: true,
  persaudaraanKodeWilayah: true,
  WA: true,
  Password: true,
  whatsapp: true,
  nik: true,
  istri_1_nik: true,
  istri_2_nik: true,
  istri_3_nik: true,
  istri_4_nik: true,
  istri_1_wa: true,
  istri_2_wa: true,
  istri_3_wa: true,
  istri_4_wa: true,
  wa_murabbi: true,
  wa_pimpinan: true,
  domisili_prov_id: true,
  domisili_kabkota_id: true,
  domisili_kec_id: true,
  domisili_desakel_id: true,
  asal_prov_id: true,
  asal_kabkota_id: true,
  asal_kec_id: true,
  asal_desakel_id: true,
  kode_laporan: true,
  id_laporan: true,
  id_pengguna: true,
  id_dai: true,
  id_verifikator: true
};

function serializeCellForRollback_(val) {
  if (val === undefined || val === null) return '';
  if (Object.prototype.toString.call(val) === '[object Date]' && !isNaN(val.getTime())) {
    var h = val.getHours();
    var m = val.getMinutes();
    var s = val.getSeconds();
    if (h === 0 && m === 0 && s === 0) {
      return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd');
    }
    return Utilities.formatDate(val, 'Asia/Makassar', 'yyyy-MM-dd HH:mm:ss');
  }
  return val;
}

function serializeRowForRollback_(rowArr) {
  if (!Array.isArray(rowArr)) return [];
  return rowArr.map(serializeCellForRollback_);
}

function formatCellForRestore_(headerName, val) {
  if (val === undefined || val === null) return '';
  var k = String(headerName || '').trim();
  if (ROLLBACK_TEXT_COLUMNS_[k]) {
    var str = String(val).replace(/^'+/, '');
    return str === '' ? '' : ("'" + str);
  }
  return val;
}

function normalizeRollbackMatchKey_(val, caseInsensitive) {
  var s = String(val === undefined || val === null ? '' : val).replace(/^'+/, '').trim();
  return caseInsensitive ? s.toUpperCase() : s;
}

function deleteRollbackChunksForBatches_(ss, batchIdMap) {
  try {
    var chunkSheet = resolveSheet_(ss, 'Riwayat_Impor_Data');
    if (!chunkSheet || chunkSheet.getLastRow() < 2) return;
    var vals = chunkSheet.getRange(2, 1, chunkSheet.getLastRow() - 1, 1).getValues();
    for (var i = vals.length - 1; i >= 0; i--) {
      var bid = String(vals[i][0] || '').replace(/^'+/, '').trim();
      if (bid && batchIdMap[bid]) {
        chunkSheet.deleteRow(i + 2);
      }
    }
  } catch (eChunkDel) {}
}

function recordRollbackBatch_(ss, opts) {
  try {
    if (!ss || !opts) return '';
    var payloadObj = opts.rollbackPayload || { version: 1, previewSamples: [], ops: [] };
    if (!Array.isArray(payloadObj.ops) || payloadObj.ops.length === 0) return '';

    var sheet = ensureSheetWithHeaders_(ss, 'Riwayat_Impor', SAPADAI_SHEETS.Riwayat_Impor);
    var hm = getHeaderMap_(sheet);
    var batchId = String(opts.batchId || ('RWB-' + Utilities.formatDate(new Date(), 'Asia/Makassar', 'yyyyMMdd-HHmmss') + '-' + Math.floor(100 + Math.random() * 900)));

    var actorObj = (opts.actor && typeof opts.actor === 'object') ? opts.actor : {};
    var actorId = String(opts.actorId || actorObj.id || actorObj.actorId || 'SYSTEM').trim();
    var actorName = String(opts.actorName || actorObj.nama || actorObj.namaLengkap || actorObj.actorName || actorId).trim();
    var actorRole = String(opts.actorRole || actorObj.role || actorObj.actorRole || 'admin').trim();

    var serialized = JSON.stringify(payloadObj);
    var storedPayloadCell = serialized;

    if (serialized.length > ROLLBACK_CELL_LIMIT_) {
      var chunkSheet = ensureSheetWithHeaders_(ss, 'Riwayat_Impor_Data', SAPADAI_SHEETS.Riwayat_Impor_Data);
      var chunks = [];
      for (var offset = 0; offset < serialized.length; offset += ROLLBACK_CELL_LIMIT_) {
        chunks.push([batchId, chunks.length, serialized.substring(offset, offset + ROLLBACK_CELL_LIMIT_)]);
      }
      if (chunks.length > 0) {
        chunkSheet.getRange(chunkSheet.getLastRow() + 1, 1, chunks.length, 3).setValues(chunks);
      }
      storedPayloadCell = '__CHUNKED__:' + chunks.length;
    }

    var rowObj = {
      batchId: "'" + batchId,
      timestamp: nowWita_(),
      actorId: "'" + actorId,
      actorName: actorName,
      actorRole: actorRole,
      module: String(opts.module || 'Umum').trim(),
      operationType: String(opts.operationType || 'PENCATATAN').trim().toUpperCase(),
      actionLabel: String(opts.actionLabel || 'Simpan Data').trim(),
      fileName: String(opts.fileName || '').trim(),
      summary: String(opts.summary || '').trim(),
      totalCount: Number(opts.totalCount || 0),
      addedCount: Number(opts.addedCount || 0),
      updatedCount: Number(opts.updatedCount || 0),
      deletedCount: Number(opts.deletedCount || 0),
      status: 'AKTIF',
      restoredAt: '',
      restoredBy: '',
      restoreSummary: '',
      rollbackPayloadJson: storedPayloadCell
    };

    writeRowByHeaderMap_(sheet, hm, -1, rowObj);

    // Pangkas riwayat tertua jika melebihi batas agar Spreadsheet tetap ringan
    var curLastRow = sheet.getLastRow();
    var excess = (curLastRow - 1) - ROLLBACK_MAX_HISTORY_;
    if (excess > 0) {
      var oldIds = sheet.getRange(2, colIdx_(hm, 'batchId') + 1, excess, 1).getValues();
      var removeMap = {};
      oldIds.forEach(function(r) {
        var bid = String(r[0] || '').replace(/^'+/, '').trim();
        if (bid) removeMap[bid] = true;
      });
      sheet.deleteRows(2, excess);
      deleteRollbackChunksForBatches_(ss, removeMap);
    }

    return batchId;
  } catch (errRec) {
    Logger.log('recordRollbackBatch_ warn: ' + errRec);
    return '';
  }
}

function readRollbackPayload_(ss, batchId, rawCell) {
  var raw = String(rawCell || '').trim();
  if (!raw) return null;
  if (raw.indexOf('__CHUNKED__:') === 0) {
    var chunkSheet = resolveSheet_(ss, 'Riwayat_Impor_Data');
    if (!chunkSheet || chunkSheet.getLastRow() < 2) return null;
    var rows = chunkSheet.getRange(2, 1, chunkSheet.getLastRow() - 1, 3).getValues();
    var parts = [];
    for (var i = 0; i < rows.length; i++) {
      var bid = String(rows[i][0] || '').replace(/^'+/, '').trim();
      if (bid === batchId) {
        parts.push({ idx: Number(rows[i][1] || 0), data: String(rows[i][2] || '') });
      }
    }
    parts.sort(function(a, b) { return a.idx - b.idx; });
    raw = parts.map(function(p) { return p.data; }).join('');
  }
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch (eParse) {
    return null;
  }
}

function listRollbackBatches_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat melihat Riwayat Impor & Pemulihan Data.' };
  }
  try {
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'Riwayat_Impor');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: true, items: [], timestamp: nowWita_() };
    }
    var hm = getHeaderMap_(sheet);
    var limit = Math.min(Math.max(Number((payload && payload.limit) || 150), 10), 200);
    var lastRow = sheet.getLastRow();
    // Jangan baca kolom rollbackPayloadJson saat listing agar sangat cepat
    var payloadColIdx = colIdx_(hm, 'rollbackPayloadJson');
    var readCols = payloadColIdx >= 0 ? payloadColIdx : hm.headers.length;
    if (readCols < 1) readCols = hm.headers.length;
    var values = sheet.getRange(2, 1, lastRow - 1, readCols).getValues();
    var payloadColVals = payloadColIdx >= 0
      ? sheet.getRange(2, payloadColIdx + 1, lastRow - 1, 1).getValues()
      : null;

    var items = [];
    for (var i = values.length - 1; i >= 0 && items.length < limit; i--) {
      var row = values[i];
      var getCol = function(name) {
        var idx = colIdx_(hm, name);
        return idx >= 0 && idx < row.length ? row[idx] : '';
      };
      var batchId = String(getCol('batchId') || '').replace(/^'+/, '').trim();
      if (!batchId) continue;
      var status = String(getCol('status') || 'AKTIF').trim().toUpperCase();
      var hasPayload = payloadColVals ? String(payloadColVals[i][0] || '').trim() !== '' : true;
      items.push({
        batchId: batchId,
        timestamp: String(getCol('timestamp') || '').trim(),
        actorId: String(getCol('actorId') || '').replace(/^'+/, '').trim(),
        actorName: String(getCol('actorName') || '').trim(),
        actorRole: String(getCol('actorRole') || '').trim(),
        module: String(getCol('module') || '').trim(),
        operationType: String(getCol('operationType') || 'PENCATATAN').trim().toUpperCase(),
        actionLabel: String(getCol('actionLabel') || '').trim(),
        fileName: String(getCol('fileName') || '').trim(),
        summary: String(getCol('summary') || '').trim(),
        totalCount: Number(getCol('totalCount') || 0),
        addedCount: Number(getCol('addedCount') || 0),
        updatedCount: Number(getCol('updatedCount') || 0),
        deletedCount: Number(getCol('deletedCount') || 0),
        status: status === 'DIKEMBALIKAN' ? 'DIKEMBALIKAN' : 'AKTIF',
        restoredAt: String(getCol('restoredAt') || '').trim(),
        restoredBy: String(getCol('restoredBy') || '').trim(),
        restoreSummary: String(getCol('restoreSummary') || '').trim(),
        canRollback: status !== 'DIKEMBALIKAN' && hasPayload
      });
    }
    return { ok: true, items: items, timestamp: nowWita_() };
  } catch (err) {
    return { ok: false, error: 'Gagal memuat riwayat impor & pencatatan: ' + err.message, items: [] };
  }
}

function getRollbackBatchDetail_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat melihat rincian pemulihan.' };
  }
  try {
    var targetBatchId = String((payload && payload.batchId) || '').replace(/^'+/, '').trim();
    if (!targetBatchId) return { ok: false, error: 'Kode riwayat tidak valid.' };

    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'Riwayat_Impor');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: false, error: 'Data riwayat tidak ditemukan.' };
    }
    var hm = getHeaderMap_(sheet);
    var idCol = colIdx_(hm, 'batchId');
    var payloadCol = colIdx_(hm, 'rollbackPayloadJson');
    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
    var foundRow = null;
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(values[i][idCol] || '').replace(/^'+/, '').trim() === targetBatchId) {
        foundRow = values[i];
        break;
      }
    }
    if (!foundRow) return { ok: false, error: 'Riwayat dengan kode tersebut tidak ditemukan.' };

    var rb = payloadCol >= 0 ? readRollbackPayload_(ss, targetBatchId, foundRow[payloadCol]) : null;
    if (!rb) {
      return { ok: false, error: 'Data cadangan untuk riwayat ini tidak tersedia.' };
    }

    var sheetLabelMap = {
      PenyaluranKafalah: 'Penyaluran Kafalah',
      TanggunganKafalah: 'Tanggungan Kafalah',
      Update_Profil: 'Profil & Rekening Berkah',
      SDM: 'Data SDM Dai/Daiyah',
      Penempatan: 'Data Penempatan',
      Riwayat: 'Riwayat Mutasi Penempatan',
      Akun: 'Daftar Akun Login',
      Laporan: 'Laporan Kinerja',
      Riwayat_Laporan: 'Riwayat Laporan Kinerja',
      Riwayat_Verifikasi: 'Verifikasi Laporan Kinerja',
      Perizinan: 'Data Perizinan'
    };

    var opsSummary = (rb.ops || []).map(function(op) {
      if (op.type === 'berkah_mobile') {
        var entries = Array.isArray(op.entries) ? op.entries : [];
        return {
          targetLabel: 'Nomor Rekening Berkah (Profil & SDM)',
          willDeleteCount: entries.filter(function(e) { return !e.hadProfilRow; }).length,
          willRestoreCount: entries.filter(function(e) { return e.hadProfilRow; }).length
        };
      }
      var delCount = (Array.isArray(op.insertedKeys) ? op.insertedKeys.length : 0) +
        (Array.isArray(op.deleteExactMatches) ? op.deleteExactMatches.length : 0);
      var restCount = Array.isArray(op.previousRows) ? op.previousRows.length : 0;
      return {
        targetLabel: sheetLabelMap[op.sheetKey] || op.sheetKey || 'Data Utama',
        willDeleteCount: delCount,
        willRestoreCount: restCount
      };
    });

    return {
      ok: true,
      detail: {
        batchId: targetBatchId,
        previewSamples: Array.isArray(rb.previewSamples) ? rb.previewSamples : [],
        affectedTargets: opsSummary
      },
      timestamp: nowWita_()
    };
  } catch (err) {
    return { ok: false, error: 'Gagal membaca rincian riwayat: ' + err.message };
  }
}

function executeSheetRowsRollback_(ss, op) {
  var sheetKey = String(op.sheetKey || '').trim();
  if (!sheetKey || !SAPADAI_SHEETS[sheetKey]) {
    return { deleted: 0, restored: 0, reinserted: 0 };
  }
  var sheet = ensureSheetWithHeaders_(ss, sheetKey, SAPADAI_SHEETS[sheetKey]);
  var hm = getHeaderMap_(sheet);
  var keyColName = String(op.keyCol || '').trim();
  var keyColIdx = keyColName ? colIdx_(hm, keyColName) : -1;
  var ci = Boolean(op.caseInsensitive);

  var deleted = 0;
  var restored = 0;
  var reinserted = 0;

  // 1. Hapus baris yang baru ditambahkan oleh batch ini (dari bawah ke atas)
  var insertedKeys = Array.isArray(op.insertedKeys) ? op.insertedKeys : [];
  if (insertedKeys.length > 0 && keyColIdx >= 0 && sheet.getLastRow() >= 2) {
    var delSet = {};
    insertedKeys.forEach(function(k) {
      var nk = normalizeRollbackMatchKey_(k, ci);
      if (nk) delSet[nk] = true;
    });
    var keyVals = sheet.getRange(2, keyColIdx + 1, sheet.getLastRow() - 1, 1).getValues();
    for (var i = keyVals.length - 1; i >= 0; i--) {
      var curK = normalizeRollbackMatchKey_(keyVals[i][0], ci);
      if (curK && delSet[curK]) {
        sheet.deleteRow(i + 2);
        deleted++;
      }
    }
  }

  // 2. Hapus baris append-only berdasarkan kecocokan kolom eksak (mis. Riwayat_Verifikasi, Riwayat_Laporan)
  var exactList = Array.isArray(op.deleteExactMatches) ? op.deleteExactMatches : [];
  if (exactList.length > 0 && sheet.getLastRow() >= 2) {
    var allDisp = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getDisplayValues();
    var remaining = exactList.slice();
    for (var rIdx = allDisp.length - 1; rIdx >= 0 && remaining.length > 0; rIdx--) {
      var rowDisp = allDisp[rIdx];
      var matchPos = -1;
      for (var m = 0; m < remaining.length; m++) {
        var colsMap = remaining[m].cols || {};
        var colKeys = Object.keys(colsMap);
        if (colKeys.length === 0) continue;
        var allOk = true;
        for (var c = 0; c < colKeys.length; c++) {
          var cname = colKeys[c];
          var cIdx = colIdx_(hm, cname);
          if (cIdx < 0) { allOk = false; break; }
          var actual = String(rowDisp[cIdx] || '').replace(/^'+/, '').trim();
          var expect = String(colsMap[cname] || '').replace(/^'+/, '').trim();
          if (actual !== expect) { allOk = false; break; }
        }
        if (allOk) {
          matchPos = m;
          break;
        }
      }
      if (matchPos >= 0) {
        sheet.deleteRow(rIdx + 2);
        remaining.splice(matchPos, 1);
        deleted++;
      }
    }
  }

  // 3. Kembalikan baris yang diubah atau dihapus (previousRows)
  var prevRows = Array.isArray(op.previousRows) ? op.previousRows : [];
  if (prevRows.length > 0) {
    var existingKeyToRow = {};
    if (keyColIdx >= 0 && sheet.getLastRow() >= 2) {
      var curKeys = sheet.getRange(2, keyColIdx + 1, sheet.getLastRow() - 1, 1).getValues();
      for (var kIdx = 0; kIdx < curKeys.length; kIdx++) {
        var nkExist = normalizeRollbackMatchKey_(curKeys[kIdx][0], ci);
        if (nkExist && !existingKeyToRow[nkExist]) {
          existingKeyToRow[nkExist] = kIdx + 2;
        }
      }
    }

    var toReappend = [];
    prevRows.forEach(function(prev) {
      if (!prev || !Array.isArray(prev.headers) || !Array.isArray(prev.row)) return;
      var prevValByHeader = {};
      for (var h = 0; h < prev.headers.length; h++) {
        var hName = String(prev.headers[h] || '').trim();
        if (hName) prevValByHeader[hName] = prev.row[h];
      }
      var mappedRow = hm.headers.map(function(curH) {
        var k = String(curH || '').trim();
        if (prevValByHeader.hasOwnProperty(k)) {
          return formatCellForRestore_(k, prevValByHeader[k]);
        }
        return '';
      });

      var pKey = normalizeRollbackMatchKey_(prev.key, ci);
      if (pKey && existingKeyToRow[pKey]) {
        sheet.getRange(existingKeyToRow[pKey], 1, 1, mappedRow.length).setValues([mappedRow]);
        restored++;
      } else {
        toReappend.push(mappedRow);
        reinserted++;
      }
    });

    if (toReappend.length > 0) {
      sheet.getRange(Math.max(2, sheet.getLastRow() + 1), 1, toReappend.length, hm.headers.length).setValues(toReappend);
    }
  }

  return { deleted: deleted, restored: restored, reinserted: reinserted };
}

function executeBerkahMobileRollback_(ss, op) {
  var entries = Array.isArray(op.entries) ? op.entries : [];
  if (entries.length === 0) return { deleted: 0, restored: 0, reinserted: 0 };

  var entryMap = {};
  entries.forEach(function(e) {
    var did = String((e && e.daiId) || '').trim().toUpperCase();
    if (did) entryMap[did] = e;
  });

  var profSheet = ensureSheetWithHeaders_(ss, 'Update_Profil', SAPADAI_SHEETS.Update_Profil);
  var profHm = getHeaderMap_(profSheet);
  var idCol = profHm.map.dai_id;
  var berkahCol = profHm.map.rekening_berkah_mobile;
  var deleted = 0;
  var restored = 0;

  if (idCol !== undefined && berkahCol !== undefined && profSheet.getLastRow() >= 2) {
    var lastProfRow = profSheet.getLastRow();
    var allIds = profSheet.getRange(2, idCol + 1, lastProfRow - 1, 1).getValues();
    var allRek = profSheet.getRange(2, berkahCol + 1, lastProfRow - 1, 1).getValues();
    var rowsToDelete = [];
    var rekDirty = false;

    for (var i = 0; i < allIds.length; i++) {
      var did = String(allIds[i][0] || '').trim().toUpperCase();
      var ent = entryMap[did];
      if (!ent) continue;
      if (!ent.hadProfilRow) {
        rowsToDelete.push(i + 2);
      } else {
        var prevDigits = normalizeRekeningDigitsGas_(ent.prevRekening || '');
        allRek[i][0] = prevDigits ? asSheetTextDigits_(prevDigits) : '';
        rekDirty = true;
        restored++;
      }
    }

    if (rekDirty && allRek.length > 0) {
      profSheet.getRange(2, berkahCol + 1, allRek.length, 1).setValues(allRek);
    }
    for (var d = rowsToDelete.length - 1; d >= 0; d--) {
      profSheet.deleteRow(rowsToDelete[d]);
      deleted++;
    }
  }

  // Sinkronkan kembali ke SDM.profilJson
  var sdmSheet = resolveSheet_(ss, 'SDM');
  if (sdmSheet && sdmSheet.getLastRow() >= 2) {
    var sdmHm = getHeaderMap_(sdmSheet);
    if (sdmHm.map.id !== undefined && sdmHm.map.profilJson !== undefined) {
      var lastSdm = sdmSheet.getLastRow();
      var sdmIds = sdmSheet.getRange(2, sdmHm.map.id + 1, lastSdm - 1, 1).getValues();
      var sdmJsons = sdmSheet.getRange(2, sdmHm.map.profilJson + 1, lastSdm - 1, 1).getValues();
      var sdmDirty = false;
      for (var s = 0; s < sdmIds.length; s++) {
        var sid = String(sdmIds[s][0] || '').trim().toUpperCase();
        var entS = entryMap[sid];
        if (!entS) continue;
        var prevDigitsS = normalizeRekeningDigitsGas_(entS.prevRekening || '');
        var rawJ = String(sdmJsons[s][0] || '');
        if (!rawJ && !prevDigitsS) continue;
        var pObj = {};
        try { pObj = rawJ ? JSON.parse(rawJ) : {}; } catch (eJ) { pObj = {}; }
        pObj.rekeningBerkahMobile = prevDigitsS;
        sdmJsons[s][0] = JSON.stringify(pObj);
        sdmDirty = true;
      }
      if (sdmDirty) {
        sdmSheet.getRange(2, sdmHm.map.profilJson + 1, sdmJsons.length, 1).setValues(sdmJsons);
      }
    }
  }

  return { deleted: deleted, restored: restored, reinserted: 0 };
}

function rollbackImportBatch_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat mengembalikan data.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(25000);
  try {
    var targetBatchId = String((payload && payload.batchId) || '').replace(/^'+/, '').trim();
    if (!targetBatchId) return { ok: false, error: 'Kode riwayat tidak valid.' };

    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'Riwayat_Impor');
    if (!sheet || sheet.getLastRow() < 2) {
      return { ok: false, error: 'Riwayat impor & pencatatan tidak ditemukan.' };
    }
    var hm = getHeaderMap_(sheet);
    var idCol = colIdx_(hm, 'batchId');
    var statusCol = colIdx_(hm, 'status');
    var payloadCol = colIdx_(hm, 'rollbackPayloadJson');
    var modCol = colIdx_(hm, 'module');
    var sumCol = colIdx_(hm, 'summary');

    var values = sheet.getRange(2, 1, sheet.getLastRow() - 1, hm.headers.length).getValues();
    var targetRowNum = -1;
    var targetRowVals = null;
    for (var i = values.length - 1; i >= 0; i--) {
      if (String(values[i][idCol] || '').replace(/^'+/, '').trim() === targetBatchId) {
        targetRowNum = i + 2;
        targetRowVals = values[i];
        break;
      }
    }
    if (targetRowNum < 2 || !targetRowVals) {
      return { ok: false, error: 'Data riwayat tidak ditemukan.' };
    }

    var curStatus = statusCol >= 0 ? String(targetRowVals[statusCol] || '').trim().toUpperCase() : '';
    if (curStatus === 'DIKEMBALIKAN') {
      return { ok: false, error: 'Riwayat ini sudah pernah dikembalikan sebelumnya.' };
    }

    var rb = payloadCol >= 0 ? readRollbackPayload_(ss, targetBatchId, targetRowVals[payloadCol]) : null;
    if (!rb || !Array.isArray(rb.ops) || rb.ops.length === 0) {
      return { ok: false, error: 'Data cadangan untuk riwayat ini tidak ditemukan sehingga tidak bisa dikembalikan.' };
    }

    var totalDeleted = 0;
    var totalRestored = 0;
    var totalReinserted = 0;

    rb.ops.forEach(function(op) {
      if (!op || typeof op !== 'object') return;
      var stats = op.type === 'berkah_mobile'
        ? executeBerkahMobileRollback_(ss, op)
        : executeSheetRowsRollback_(ss, op);
      totalDeleted += stats.deleted || 0;
      totalRestored += stats.restored || 0;
      totalReinserted += stats.reinserted || 0;
    });

    var nowStr = nowWita_();
    var actorName = String((payload && payload.actorName) || (body && body._actorName) || 'Super Admin').trim();
    var actorId = String((payload && payload.actorId) || (body && body._actorId) || 'SUPER_ADMIN').trim();
    var restoreParts = [];
    if (totalDeleted > 0) restoreParts.push(totalDeleted + ' data baru dibatalkan');
    if (totalRestored > 0) restoreParts.push(totalRestored + ' data dikembalikan ke nilai semula');
    if (totalReinserted > 0) restoreParts.push(totalReinserted + ' data terhapus dipulihkan kembali');
    var restoreSummary = restoreParts.length > 0 ? restoreParts.join(', ') : 'Data dipulihkan ke kondisi semula';

    if (statusCol >= 0) sheet.getRange(targetRowNum, statusCol + 1).setValue('DIKEMBALIKAN');
    var restoredAtCol = colIdx_(hm, 'restoredAt');
    var restoredByCol = colIdx_(hm, 'restoredBy');
    var restoreSummaryCol = colIdx_(hm, 'restoreSummary');
    if (restoredAtCol >= 0) sheet.getRange(targetRowNum, restoredAtCol + 1).setValue(nowStr);
    if (restoredByCol >= 0) sheet.getRange(targetRowNum, restoredByCol + 1).setValue(actorName);
    if (restoreSummaryCol >= 0) sheet.getRange(targetRowNum, restoreSummaryCol + 1).setValue(restoreSummary);

    var modName = modCol >= 0 ? String(targetRowVals[modCol] || 'Sistem') : 'Sistem';
    var origSummary = sumCol >= 0 ? String(targetRowVals[sumCol] || targetBatchId) : targetBatchId;

    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: 'super_admin',
      module: modName,
      action: 'ROLLBACK',
      targetId: targetBatchId,
      summary: 'Mengembalikan data semula (' + origSummary + '): ' + restoreSummary,
      status: 'BERHASIL'
    });

    return {
      ok: true,
      batchId: targetBatchId,
      deletedCount: totalDeleted,
      restoredCount: totalRestored,
      reinsertedCount: totalReinserted,
      restoreSummary: restoreSummary,
      restoredAt: nowStr,
      restoredBy: actorName,
      timestamp: nowStr
    };
  } catch (err) {
    return { ok: false, error: 'Gagal mengembalikan data: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

/* ============================================================================
   PORTAL MONITORING KINERJA & KAFALAH DAI (/monitoring)
   Akses Ketua DPW (otomatis dari Master DPW) & Pengawas Khusus (diatur Super Admin)
   Keamanan: Password di-hash SHA-256 + salt server, sesi HMAC-SHA256 bertanda tangan,
   throttling login gagal, & penyaringan data Dai 100% di sisi server.
   ============================================================================ */

function getMonitoringSecret_(propKey) {
  var props = PropertiesService.getScriptProperties();
  var val = String(props.getProperty(propKey) || '').trim();
  if (!val || val.length < 24) {
    val = Utilities.getUuid() + '-' + Utilities.getUuid() + '-' + String(Date.now());
    try { props.setProperty(propKey, val); } catch (eProp) {}
  }
  return val;
}

function bytesToHexLower_(bytes) {
  var out = [];
  for (var i = 0; i < bytes.length; i++) {
    var v = (bytes[i] + 256) % 256;
    out.push((v < 16 ? '0' : '') + v.toString(16));
  }
  return out.join('');
}

function constantTimeEqual_(a, b) {
  var sa = String(a || '');
  var sb = String(b || '');
  if (!sa || !sb || sa.length !== sb.length) return false;
  var diff = 0;
  for (var i = 0; i < sa.length; i++) {
    diff |= sa.charCodeAt(i) ^ sb.charCodeAt(i);
  }
  return diff === 0;
}

function hashMonitoringPassword_(plain) {
  var raw = String(plain || '').trim();
  if (!raw) return '';
  var salt = getMonitoringSecret_('MONITORING_PW_SALT');
  var digest = Utilities.computeDigest(
    Utilities.DigestAlgorithm.SHA_256,
    salt + '::sapadai_mon::' + raw,
    Utilities.Charset.UTF_8
  );
  return 'sha256$' + bytesToHexLower_(digest);
}

function verifyMonitoringPassword_(plain, storedHash) {
  var h = String(storedHash || '').trim();
  if (!h || !plain) return false;
  var computed = hashMonitoringPassword_(plain);
  return constantTimeEqual_(computed, h);
}

function signMonitoringToken_(payloadObj) {
  var secret = getMonitoringSecret_('MONITORING_TOKEN_SECRET');
  var bodyB64 = Utilities.base64EncodeWebSafe(JSON.stringify(payloadObj || {})).replace(/=+$/, '');
  var sigBytes = Utilities.computeHmacSha256Signature(bodyB64, secret, Utilities.Charset.UTF_8);
  var sigB64 = Utilities.base64EncodeWebSafe(sigBytes).replace(/=+$/, '');
  return bodyB64 + '.' + sigB64;
}

function verifyMonitoringToken_(token) {
  var raw = String(token || '').trim();
  var parts = raw.split('.');
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return { ok: false, error: 'Sesi monitoring tidak valid. Silakan login kembali.' };
  }
  var secret = getMonitoringSecret_('MONITORING_TOKEN_SECRET');
  var expectedBytes = Utilities.computeHmacSha256Signature(parts[0], secret, Utilities.Charset.UTF_8);
  var expectedSig = Utilities.base64EncodeWebSafe(expectedBytes).replace(/=+$/, '');
  if (!constantTimeEqual_(parts[1], expectedSig)) {
    return { ok: false, error: 'Sesi monitoring tidak valid. Silakan login kembali.' };
  }
  try {
    var decodedBytes = Utilities.base64DecodeWebSafe(parts[0]);
    var jsonStr = Utilities.newBlob(decodedBytes).getDataAsString('UTF-8');
    var parsed = JSON.parse(jsonStr);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'Sesi monitoring rusak. Silakan login kembali.' };
    }
    if (!parsed.exp || Number(parsed.exp) < Date.now()) {
      return { ok: false, error: 'Sesi monitoring telah berakhir. Silakan login kembali.' };
    }
    return { ok: true, payload: parsed };
  } catch (err) {
    return { ok: false, error: 'Sesi monitoring tidak dapat dibaca. Silakan login kembali.' };
  }
}

function normalizeProvinceKeyMon_(raw) {
  var s = String(raw || '')
    .toLowerCase()
    .replace(/^(provinsi|prov\.?|dpw\s*wi|dpw)\s+/i, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .replace(/\bsumatra\b/g, 'sumatera')
    .replace(/\s+/g, ' ')
    .trim();
  var aliases = {
    'nad': 'aceh',
    'nanggroe aceh darussalam': 'aceh',
    'daerah istimewa aceh': 'aceh',
    'diy': 'di yogyakarta',
    'daerah istimewa yogyakarta': 'di yogyakarta',
    'yogyakarta': 'di yogyakarta',
    'dki': 'dki jakarta',
    'jakarta': 'dki jakarta',
    'kepri': 'kepulauan riau',
    'kep riau': 'kepulauan riau',
    'babel': 'kepulauan bangka belitung',
    'bangka belitung': 'kepulauan bangka belitung',
    'ntb': 'nusa tenggara barat',
    'ntt': 'nusa tenggara timur',
    'sulsel': 'sulawesi selatan',
    'sulbar': 'sulawesi barat',
    'sulteng': 'sulawesi tengah',
    'sultra': 'sulawesi tenggara',
    'sulut': 'sulawesi utara',
    'kalsel': 'kalimantan selatan',
    'kaltim': 'kalimantan timur',
    'kalteng': 'kalimantan tengah',
    'kalbar': 'kalimantan barat',
    'kaltara': 'kalimantan utara',
    'sumut': 'sumatera utara',
    'sumbar': 'sumatera barat',
    'sumsel': 'sumatera selatan',
    'jabar': 'jawa barat',
    'jateng': 'jawa tengah',
    'jatim': 'jawa timur',
    'malut': 'maluku utara'
  };
  return aliases[s] || s;
}

function getDefaultMonitoringConfig_() {
  return {
    enabled: true,
    defaultDpwEnabled: true,
    defaultDpwPasswordHash: '',
    dpwOverrides: [],
    customAccounts: [],
    updatedAt: '',
    updatedBy: ''
  };
}

function readRawMonitoringConfig_() {
  var def = getDefaultMonitoringConfig_();
  try {
    var parsed = readSettingJsonFromSheet_('MONITORING_PORTAL_CONFIG');
    if (!parsed || typeof parsed !== 'object') {
      var rawProp = PropertiesService.getScriptProperties().getProperty('MONITORING_PORTAL_CONFIG_JSON');
      if (rawProp) parsed = JSON.parse(rawProp);
    }
    if (!parsed || typeof parsed !== 'object') return def;
    return {
      enabled: parsed.enabled !== false,
      defaultDpwEnabled: parsed.defaultDpwEnabled !== false,
      defaultDpwPasswordHash: String(parsed.defaultDpwPasswordHash || ''),
      dpwOverrides: Array.isArray(parsed.dpwOverrides) ? parsed.dpwOverrides : [],
      customAccounts: Array.isArray(parsed.customAccounts) ? parsed.customAccounts : [],
      updatedAt: String(parsed.updatedAt || ''),
      updatedBy: String(parsed.updatedBy || '')
    };
  } catch (err) {
    return def;
  }
}

function sanitizeMonitoringConfigForAdmin_(cfg, dpwMasterList) {
  var overrides = (cfg.dpwOverrides || []).map(function(ov) {
    return {
      provId: String(ov.provId || ''),
      namaProvinsi: String(ov.namaProvinsi || ''),
      namaKetua: String(ov.namaKetua || ''),
      waKetua: String(ov.waKetua || ''),
      enabled: ov.enabled !== false,
      hasCustomPassword: Boolean(ov.customPasswordHash),
      extraDaiIds: Array.isArray(ov.extraDaiIds) ? ov.extraDaiIds : [],
      excludedDaiIds: Array.isArray(ov.excludedDaiIds) ? ov.excludedDaiIds : []
    };
  });
  var customAccounts = (cfg.customAccounts || []).map(function(acc) {
    return {
      id: String(acc.id || ''),
      nama: String(acc.nama || ''),
      jabatan: String(acc.jabatan || 'Pengawas Khusus'),
      wa: String(acc.wa || ''),
      active: acc.active !== false,
      hasPassword: Boolean(acc.passwordHash),
      scopeMode: (acc.scopeMode === 'all' || acc.scopeMode === 'provinsi') ? acc.scopeMode : 'selected_dai',
      daiIds: Array.isArray(acc.daiIds) ? acc.daiIds : [],
      provinsiList: Array.isArray(acc.provinsiList) ? acc.provinsiList : [],
      catatan: String(acc.catatan || ''),
      updatedAt: String(acc.updatedAt || '')
    };
  });
  return {
    enabled: cfg.enabled !== false,
    defaultDpwEnabled: cfg.defaultDpwEnabled !== false,
    defaultDpwPasswordSet: Boolean(cfg.defaultDpwPasswordHash),
    dpwOverrides: overrides,
    customAccounts: customAccounts,
    dpwMasterList: Array.isArray(dpwMasterList) ? dpwMasterList : [],
    updatedAt: cfg.updatedAt || '',
    updatedBy: cfg.updatedBy || ''
  };
}

function getMonitoringConfig_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat mengelola pengaturan Portal Monitoring.' };
  }
  var cfg = readRawMonitoringConfig_();
  var master = fetchDpwDpdMasterData_(false);
  var dpwList = (master && Array.isArray(master.dpwList)) ? master.dpwList : [];
  return {
    ok: true,
    config: sanitizeMonitoringConfigForAdmin_(cfg, dpwList),
    timestamp: nowWita_()
  };
}

function saveMonitoringConfig_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Akses ditolak: hanya Super Admin yang dapat menyimpan pengaturan Portal Monitoring.' };
  }
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try {
    var existing = readRawMonitoringConfig_();
    var incoming = (payload && payload.config) ? payload.config : (payload || {});
    var nowStr = nowWita_();
    var actorName = String((payload && payload.actorName) || (body && body._actorName) || 'Super Admin').trim();
    var actorId = String((payload && payload.actorId) || (body && body._actorId) || SUPER_ADMIN_PRIMARY_ID).trim();

    var nextDefaultHash = existing.defaultDpwPasswordHash || '';
    if (incoming.newDefaultDpwPassword && String(incoming.newDefaultDpwPassword).trim()) {
      var rawDefPw = String(incoming.newDefaultDpwPassword).trim();
      if (rawDefPw.length < 4) {
        return { ok: false, error: 'Kata sandi default Ketua DPW minimal 4 karakter.' };
      }
      nextDefaultHash = hashMonitoringPassword_(rawDefPw);
    }

    var existingOvByKey = {};
    (existing.dpwOverrides || []).forEach(function(ov) {
      var k = normalizeProvinceKeyMon_(ov.namaProvinsi);
      if (k) existingOvByKey[k] = ov;
    });

    var nextOverrides = [];
    if (Array.isArray(incoming.dpwOverrides)) {
      incoming.dpwOverrides.forEach(function(ov) {
        if (!ov || !String(ov.namaProvinsi || '').trim()) return;
        var provName = String(ov.namaProvinsi).trim();
        var k = normalizeProvinceKeyMon_(provName);
        var prevOv = existingOvByKey[k] || {};
        var pwHash = prevOv.customPasswordHash || '';
        if (ov.clearCustomPassword) {
          pwHash = '';
        } else if (ov.newPassword && String(ov.newPassword).trim()) {
          if (String(ov.newPassword).trim().length < 4) {
            throw new Error('Kata sandi khusus DPW ' + provName + ' minimal 4 karakter.');
          }
          pwHash = hashMonitoringPassword_(String(ov.newPassword).trim());
        }
        var extraIds = Array.isArray(ov.extraDaiIds)
          ? ov.extraDaiIds.map(function(x) { return String(x || '').trim().toUpperCase(); }).filter(Boolean)
          : [];
        var exclIds = Array.isArray(ov.excludedDaiIds)
          ? ov.excludedDaiIds.map(function(x) { return String(x || '').trim().toUpperCase(); }).filter(Boolean)
          : [];
        nextOverrides.push({
          provId: String(ov.provId || '').trim(),
          namaProvinsi: provName,
          namaKetua: String(ov.namaKetua || '').trim(),
          waKetua: normalizeWhatsApp_(ov.waKetua || ''),
          enabled: ov.enabled !== false,
          customPasswordHash: pwHash,
          extraDaiIds: extraIds,
          excludedDaiIds: exclIds
        });
      });
    } else {
      nextOverrides = existing.dpwOverrides || [];
    }

    var existingAccById = {};
    (existing.customAccounts || []).forEach(function(a) {
      if (a && a.id) existingAccById[String(a.id)] = a;
    });

    var nextCustom = [];
    if (Array.isArray(incoming.customAccounts)) {
      incoming.customAccounts.forEach(function(acc, idx) {
        if (!acc) return;
        var accId = String(acc.id || ('MON_' + Date.now() + '_' + idx)).trim();
        var nama = String(acc.nama || '').trim();
        var waNorm = normalizeWhatsApp_(acc.wa || '');
        if (!nama || !waNorm || waNorm.length < 10) return;
        var prevAcc = existingAccById[accId] || {};
        var pwHash = prevAcc.passwordHash || '';
        if (acc.newPassword && String(acc.newPassword).trim()) {
          if (String(acc.newPassword).trim().length < 4) {
            throw new Error('Kata sandi akun "' + nama + '" minimal 4 karakter.');
          }
          pwHash = hashMonitoringPassword_(String(acc.newPassword).trim());
        }
        var scopeMode = (acc.scopeMode === 'all' || acc.scopeMode === 'provinsi') ? acc.scopeMode : 'selected_dai';
        var daiIds = Array.isArray(acc.daiIds)
          ? acc.daiIds.map(function(x) { return String(x || '').trim().toUpperCase(); }).filter(Boolean)
          : [];
        var provList = Array.isArray(acc.provinsiList)
          ? acc.provinsiList.map(function(x) { return String(x || '').trim(); }).filter(Boolean)
          : [];
        nextCustom.push({
          id: accId,
          nama: nama,
          jabatan: String(acc.jabatan || 'Pengawas Khusus').trim(),
          wa: waNorm,
          passwordHash: pwHash,
          active: acc.active !== false,
          scopeMode: scopeMode,
          daiIds: daiIds,
          provinsiList: provList,
          catatan: String(acc.catatan || '').trim(),
          updatedAt: nowStr
        });
      });
    } else {
      nextCustom = existing.customAccounts || [];
    }

    var toSave = {
      enabled: incoming.enabled !== undefined ? Boolean(incoming.enabled) : existing.enabled,
      defaultDpwEnabled: incoming.defaultDpwEnabled !== undefined ? Boolean(incoming.defaultDpwEnabled) : existing.defaultDpwEnabled,
      defaultDpwPasswordHash: nextDefaultHash,
      dpwOverrides: nextOverrides,
      customAccounts: nextCustom,
      updatedAt: nowStr,
      updatedBy: actorName
    };

    var summary =
      'Portal: ' + (toSave.enabled ? 'AKTIF' : 'OFF') +
      ' | Ketua DPW: ' + (toSave.defaultDpwEnabled ? 'AKTIF' : 'OFF') +
      ' | Override DPW: ' + nextOverrides.length +
      ' | Pengawas Khusus: ' + nextCustom.length;

    upsertSettingRowsToSheet_([{
      kode: 'MONITORING_PORTAL_CONFIG',
      menu: 'Portal Monitoring',
      nama_pengaturan: 'Hak Akses Portal Monitoring Ketua DPW & Pengawas Khusus (/monitoring)',
      ringkasan_nilai: summary,
      nilai_json: JSON.stringify(toSave),
      diperbarui_pada: nowStr,
      diperbarui_oleh: actorName
    }]);
    try {
      PropertiesService.getScriptProperties().setProperty('MONITORING_PORTAL_CONFIG_JSON', JSON.stringify(toSave));
    } catch (eProp) {}

    logActivity_({
      actorId: actorId,
      actorName: actorName,
      actorRole: 'super_admin',
      module: 'Portal Monitoring',
      action: 'EDIT',
      targetId: 'MONITORING_PORTAL_CONFIG',
      summary: 'Memperbarui konfigurasi Portal Monitoring: ' + summary,
      status: 'BERHASIL'
    });

    var master = fetchDpwDpdMasterData_(false);
    var dpwList = (master && Array.isArray(master.dpwList)) ? master.dpwList : [];

    return {
      ok: true,
      config: sanitizeMonitoringConfigForAdmin_(toSave, dpwList),
      timestamp: nowStr
    };
  } catch (err) {
    return { ok: false, error: 'Gagal menyimpan pengaturan Portal Monitoring: ' + err.message };
  } finally {
    lock.releaseLock();
  }
}

function resolveMonitoringAccountByWa_(cleanWa, cfg, dpwList) {
  // 1. Cek Pengawas Khusus (customAccounts) lebih dulu agar bisa override / multi-provinsi
  var customList = Array.isArray(cfg.customAccounts) ? cfg.customAccounts : [];
  for (var i = 0; i < customList.length; i++) {
    var acc = customList[i];
    if (!acc || acc.active === false) continue;
    if (normalizeWhatsApp_(acc.wa || '') === cleanWa) {
      return {
        accountId: String(acc.id),
        accountType: 'custom',
        nama: String(acc.nama || 'Pengawas Khusus'),
        jabatan: String(acc.jabatan || 'Pengawas Khusus'),
        wa: cleanWa,
        passwordHash: String(acc.passwordHash || ''),
        scopeMode: (acc.scopeMode === 'all' || acc.scopeMode === 'provinsi') ? acc.scopeMode : 'selected_dai',
        provinsiList: Array.isArray(acc.provinsiList) ? acc.provinsiList : [],
        daiIds: Array.isArray(acc.daiIds) ? acc.daiIds : [],
        excludedDaiIds: []
      };
    }
  }

  // 2. Cek Ketua DPW (hasil penggabungan Master DPW + dpwOverrides)
  var ovByKey = {};
  (cfg.dpwOverrides || []).forEach(function(ov) {
    var k = normalizeProvinceKeyMon_(ov.namaProvinsi);
    if (k) ovByKey[k] = ov;
  });

  var seenKeys = {};
  var mergedDpw = [];
  (dpwList || []).forEach(function(item) {
    if (!item || !item.provinsi) return;
    var k = normalizeProvinceKeyMon_(item.provinsi);
    if (!k) return;
    seenKeys[k] = true;
    var ov = ovByKey[k] || null;
    mergedDpw.push({
      provId: String(item.id || (ov && ov.provId) || k),
      provinsi: String(item.provinsi).trim(),
      isFormed: Boolean(item.isFormed),
      namaKetua: (ov && ov.namaKetua) ? ov.namaKetua : String(item.namaKetua || '').trim(),
      waKetua: normalizeWhatsApp_((ov && ov.waKetua) ? ov.waKetua : (item.waKetua || '')),
      enabled: ov ? (ov.enabled !== false) : Boolean(cfg.defaultDpwEnabled && item.isFormed),
      passwordHash: (ov && ov.customPasswordHash) ? ov.customPasswordHash : (cfg.defaultDpwPasswordHash || ''),
      extraDaiIds: (ov && Array.isArray(ov.extraDaiIds)) ? ov.extraDaiIds : [],
      excludedDaiIds: (ov && Array.isArray(ov.excludedDaiIds)) ? ov.excludedDaiIds : []
    });
  });

  // Sertakan override DPW tambahan jika ada yang belum ada di sheet master
  (cfg.dpwOverrides || []).forEach(function(ov) {
    var k = normalizeProvinceKeyMon_(ov.namaProvinsi);
    if (!k || seenKeys[k]) return;
    mergedDpw.push({
      provId: String(ov.provId || k),
      provinsi: String(ov.namaProvinsi || '').trim(),
      isFormed: true,
      namaKetua: String(ov.namaKetua || '').trim(),
      waKetua: normalizeWhatsApp_(ov.waKetua || ''),
      enabled: ov.enabled !== false,
      passwordHash: ov.customPasswordHash || cfg.defaultDpwPasswordHash || '',
      extraDaiIds: Array.isArray(ov.extraDaiIds) ? ov.extraDaiIds : [],
      excludedDaiIds: Array.isArray(ov.excludedDaiIds) ? ov.excludedDaiIds : []
    });
  });

  // Bisa jadi 1 nomor WA menjabat Ketua di >= 1 DPW (gabungkan provinsinya)
  var matchedDpws = mergedDpw.filter(function(d) {
    return d.enabled && d.waKetua && d.waKetua === cleanWa;
  });
  if (matchedDpws.length > 0) {
    var first = matchedDpws[0];
    var provs = [];
    var extraIds = [];
    var exclIds = [];
    matchedDpws.forEach(function(d) {
      if (provs.indexOf(d.provinsi) === -1) provs.push(d.provinsi);
      (d.extraDaiIds || []).forEach(function(id) { if (extraIds.indexOf(id) === -1) extraIds.push(id); });
      (d.excludedDaiIds || []).forEach(function(id) { if (exclIds.indexOf(id) === -1) exclIds.push(id); });
    });
    return {
      accountId: 'DPW_' + first.provId,
      accountType: 'ketua_dpw',
      nama: first.namaKetua || ('Ketua DPW ' + first.provinsi),
      jabatan: 'Ketua DPW ' + provs.join(', '),
      wa: cleanWa,
      passwordHash: first.passwordHash,
      scopeMode: 'provinsi',
      provinsiList: provs,
      daiIds: extraIds,
      excludedDaiIds: exclIds
    };
  }

  return null;
}

function buildMonitoringPayload_(account, requestedBulan) {
  var allUsers = mergeSdmAndPenempatan_({ lite: false });
  var kelompokByDai = {};
  try {
    var kelRes = listKelompokDai_();
    var kelItems = (kelRes && Array.isArray(kelRes.items)) ? kelRes.items : [];
    kelItems.forEach(function(k) {
      var kName = String((k && k.namaKelompok) || '').trim();
      var members = (k && Array.isArray(k.memberIds)) ? k.memberIds : [];
      if (!kName) return;
      members.forEach(function(mid) {
        var uidKey = String(mid || '').trim().toUpperCase();
        if (uidKey) {
          if (!kelompokByDai[uidKey]) {
            kelompokByDai[uidKey] = kName;
          } else if (kelompokByDai[uidKey].indexOf(kName) === -1) {
            kelompokByDai[uidKey] = kelompokByDai[uidKey] + ', ' + kName;
          }
        }
      });
    });
  } catch (eKelMon) {}

  var provKeySet = {};
  (account.provinsiList || []).forEach(function(p) {
    var k = normalizeProvinceKeyMon_(p);
    if (k) provKeySet[k] = true;
  });
  var extraIdSet = {};
  (account.daiIds || []).forEach(function(id) {
    var u = String(id || '').trim().toUpperCase();
    if (u) extraIdSet[u] = true;
  });
  var excludedIdSet = {};
  (account.excludedDaiIds || []).forEach(function(id) {
    var u = String(id || '').trim().toUpperCase();
    if (u) excludedIdSet[u] = true;
  });

  var adminRolesSet = { super_admin: true, admin: true, admin_muslimah: true, admin_viewer: true };
  var allowedUsers = [];
  var allowedIdSet = {};
  for (var i = 0; i < allUsers.length; i++) {
    var u = allUsers[i];
    var uid = String(u.id || '').trim().toUpperCase();
    if (!uid || excludedIdSet[uid]) continue;
    var uRole = String(u.role || '').trim().toLowerCase();
    var uRolesArr = Array.isArray(u.roles) ? u.roles.map(function(r) { return String(r || '').trim().toLowerCase(); }) : [];
    var isOnlyAdmin = adminRolesSet[uRole] && uRolesArr.indexOf('dai') === -1 && uRolesArr.indexOf('daiyah') === -1;
    if (isOnlyAdmin && !extraIdSet[uid]) continue;

    var match = false;
    if (account.scopeMode === 'all') {
      match = true;
    } else {
      if (extraIdSet[uid]) match = true;
      if (!match && (account.scopeMode === 'provinsi' || Object.keys(provKeySet).length > 0)) {
        var uProvKey = normalizeProvinceKeyMon_(u.provinsiPenempatan || (u.profil && u.profil.provinsiPenempatan) || '');
        if (uProvKey && provKeySet[uProvKey]) match = true;
      }
    }
    if (!match) continue;
    allowedIdSet[uid] = true;
    var p = (u.profil && typeof u.profil === 'object') ? u.profil : {};
    var tangArr = Array.isArray(u.tanggungan) ? u.tanggungan : [];
    var istriListArr = Array.isArray(p.istriList) ? p.istriList : [];
    var jmlIstri = Number(p.jumlahIstri || 0) ||
      istriListArr.filter(function(it) { return it && String(it.nama || '').trim(); }).length ||
      tangArr.filter(function(t) { return t && t.hubungan === 'Istri'; }).length;
    var jmlAnak = Number(p.jumlahAnak || 0) ||
      istriListArr.reduce(function(s, it) { return s + Math.max(0, Number((it && it.anak) || 0)); }, 0) ||
      tangArr.filter(function(t) { return t && t.hubungan === 'Anak'; }).length;
    allowedUsers.push({
      id: String(u.id || ''),
      namaLengkap: String(u.namaLengkap || ''),
      gender: String(u.gender || 'L'),
      statusKeaktifan: String(u.statusKeaktifan || 'Aktif'),
      kelompok: String(kelompokByDai[uid] || ''),
      provinsiPenempatan: String(u.provinsiPenempatan || ''),
      kabupatenPenempatan: String(u.kabupatenPenempatan || ''),
      kecamatanPenempatan: String(u.kecamatanPenempatan || ''),
      unitPenempatan: String(u.unitPenempatan || ''),
      kategoriWilayah: String(u.kategoriWilayah || ''),
      skPenempatan: String(u.skPenempatan || ''),
      nomorSK: String(u.nomorSK || u.skPenempatan || ''),
      tanggalSK: String(u.tanggalSK || u.tanggalMutasi || ''),
      tanggalMutasi: String(u.tanggalMutasi || ''),
      profil: {
        namaLengkapTanpaGelar: String(p.namaLengkapTanpaGelar || ''),
        gelarDepan: String(p.gelarDepan || ''),
        gelarBelakang: String(p.gelarBelakang || ''),
        fotoWajahUrl: String(p.fotoWajahUrl || ''),
        alumni: String(p.alumni || ''),
        tahunDiutus: String(p.tahunDiutus || ''),
        namaPimpinan: String(p.namaPimpinan || ''),
        statusKeaktifan: String(p.statusKeaktifan || u.statusKeaktifan || 'Aktif'),
        jumlahIstri: String(u.gender || 'L').toUpperCase() === 'L' ? Math.max(0, Math.floor(jmlIstri)) : 0,
        jumlahAnak: Math.max(0, Math.floor(jmlAnak))
      }
    });
  }

  var rawReportsRes = listKinerjaReports_('');
  var rawReportsArr = (rawReportsRes && (rawReportsRes.reports || rawReportsRes.items)) || [];
  var allReports = rawReportsArr.filter(function(r) {
    return allowedIdSet[String(r.id_pengguna || r.dai_id || r.daiId || '').trim().toUpperCase()];
  });
  var rawVerifsRes = listKinerjaVerifikasi_('');
  var rawVerifsArr = (rawVerifsRes && (rawVerifsRes.records || rawVerifsRes.items)) || [];
  var allVerifs = rawVerifsArr.filter(function(v) {
    return allowedIdSet[String(v.id_dai || v.id_pengguna || v.daiId || v.dai_id || '').trim().toUpperCase()];
  });
  var allTanggungan = (listKafalahTanggungan_().items || []).filter(function(t) {
    return allowedIdSet[String(t.daiId || t.dai_id || '').trim().toUpperCase()];
  });
  var allPenyaluran = (listPenyaluranKafalah_({}).items || []).filter(function(s) {
    return allowedIdSet[String(s.daiId || s.dai_id || '').trim().toUpperCase()];
  });
  var allPlacementHistory = (readPlacementHistoryForApp_() || []).filter(function(h) {
    return allowedIdSet[String(h.idDai || h.daiId || '').trim().toUpperCase()];
  });
  var allLeaves = (readSheetObjects_('Perizinan') || []).filter(function(lv) {
    return allowedIdSet[String(lv.userId || lv.daiId || '').trim().toUpperCase()];
  });
  var allHistoricalArchive = readHistoricalArchiveRecords_('').filter(function(hr) {
    return allowedIdSet[String(hr.daiId || '').trim().toUpperCase()];
  });

  var scoringRes = getKinerjaScoringConfig_();
  var initRes = getKinerjaInitData_();
  var pub = readInformasiPublikForApp_(false);

  var nowDate = new Date();
  var nowYm = Utilities.formatDate(nowDate, 'Asia/Makassar', 'yyyy-MM');
  var nowDay = Number(Utilities.formatDate(nowDate, 'Asia/Makassar', 'd')) || 1;
  var nowParts = nowYm.split('-');
  var prevYr = Number(nowParts[0]);
  var prevMo = Number(nowParts[1]) - 1;
  if (prevMo <= 0) {
    prevMo = 12;
    prevYr -= 1;
  }
  var prevYm = String(prevYr) + '-' + (prevMo < 10 ? '0' + prevMo : String(prevMo));

  var monthSet = {};
  var populatedMonthSet = {};
  var activeConfigMonthSet = {};

  if (initRes && Array.isArray(initRes.bulan)) {
    initRes.bulan.forEach(function(m) {
      var val = typeof m === 'string' ? m : (m && (m.value || m.bulan || m.nama_bulan));
      var ym = normalizeBulanCompare_(val) || parseIndoBulanToYm_(val);
      if (ym && /^\d{4}-\d{2}$/.test(ym) && ym <= nowYm) {
        monthSet[ym] = true;
        activeConfigMonthSet[ym] = true;
      }
    });
  }
  if (initRes && Array.isArray(initRes.allBulan)) {
    initRes.allBulan.forEach(function(m) {
      var val = typeof m === 'string' ? m : (m && (m.value || m.bulan || m.nama_bulan));
      var ym = normalizeBulanCompare_(val) || parseIndoBulanToYm_(val);
      // Hanya tampilkan bulan berjalan & lampau agar bulan masa depan kosong (mis. Nov 2027) tidak terpilih default
      if (ym && /^\d{4}-\d{2}$/.test(ym) && ym <= nowYm) {
        monthSet[ym] = true;
      }
    });
  }
  allReports.forEach(function(r) {
    var ym = normalizeBulanCompare_(r.bulan_laporan || r.bulan || '', null, r.kode_laporan || r.id_laporan) || parseIndoBulanToYm_(r.bulan_laporan || r.bulan || '');
    if (ym && /^\d{4}-\d{2}$/.test(ym)) {
      monthSet[ym] = true;
      if (ym <= nowYm) populatedMonthSet[ym] = true;
    }
  });
  allPenyaluran.forEach(function(s) {
    var ym = normalizeBulanCompare_(s.bulan || '') || parseIndoBulanToYm_(s.bulan || '');
    if (ym && /^\d{4}-\d{2}$/.test(ym)) {
      monthSet[ym] = true;
      if (ym <= nowYm) populatedMonthSet[ym] = true;
    }
  });
  allHistoricalArchive.forEach(function(hr) {
    if (hr.bulanYm && /^\d{4}-\d{2}$/.test(hr.bulanYm)) {
      monthSet[hr.bulanYm] = true;
      if (hr.bulanYm <= nowYm) populatedMonthSet[hr.bulanYm] = true;
    }
  });
  monthSet[prevYm] = true;
  monthSet[nowYm] = true;

  var months = Object.keys(monthSet).sort(function(a, b) { return b.localeCompare(a); });
  var populatedMonths = Object.keys(populatedMonthSet).sort(function(a, b) { return b.localeCompare(a); });
  var activeConfigMonths = Object.keys(activeConfigMonthSet).sort(function(a, b) { return b.localeCompare(a); });
  var normalizedReqBulan = requestedBulan
    ? (normalizeBulanCompare_(requestedBulan) || parseIndoBulanToYm_(requestedBulan) || String(requestedBulan).trim())
    : '';
  var defaultMonth = populatedMonths[0]
    || activeConfigMonths[0]
    || (nowDay <= 10 ? prevYm : nowYm);
  var selectedMonth = (normalizedReqBulan && monthSet[normalizedReqBulan])
    ? normalizedReqBulan
    : defaultMonth;

  return {
    session: {
      accountId: account.accountId,
      accountType: account.accountType,
      nama: account.nama,
      jabatan: account.jabatan,
      wa: account.wa,
      scopeMode: account.scopeMode,
      provinsiList: account.provinsiList,
      daiCount: allowedUsers.length
    },
    branding: {
      appName: (pub && pub.branding && pub.branding.appName) || 'SAPADAI',
      organizationName: (pub && pub.branding && pub.branding.organizationName) || 'Lajnah Dai DPP Wahdah Islamiyah',
      logoUrl: (pub && pub.branding && pub.branding.logoUrl) || ''
    },
    months: months,
    selectedMonth: selectedMonth,
    scoringConfig: (scoringRes && scoringRes.config) || null,
    daiUsers: allowedUsers,
    reports: allReports,
    verifikasiList: allVerifs,
    tanggunganRules: allTanggungan,
    penyaluranList: allPenyaluran,
    placementHistory: allPlacementHistory,
    leaves: allLeaves,
    historicalArchive: allHistoricalArchive,
    timestamp: nowWita_()
  };
}

function monitoringLogin_(payload) {
  var waRaw = String((payload && payload.wa) || '').trim();
  var password = String((payload && payload.password) || '').trim();
  var cleanWa = normalizeWhatsApp_(waRaw);

  if (!cleanWa || cleanWa.length < 10) {
    return { ok: false, error: 'Masukkan nomor WhatsApp yang valid.' };
  }
  if (!password) {
    return { ok: false, error: 'Masukkan kata sandi terlebih dahulu.' };
  }

  // Rate limit percobaan login gagal (maks 6x per 15 menit per nomor WA)
  var cache = CacheService.getScriptCache();
  var rlKey = 'MON_LOGIN_FAIL_' + cleanWa;
  var failCount = Number(cache.get(rlKey) || '0');
  if (failCount >= 6) {
    return { ok: false, error: 'Terlalu banyak percobaan login gagal. Silakan tunggu 15 menit sebelum mencoba lagi.' };
  }

  var cfg = readRawMonitoringConfig_();
  if (!cfg.enabled) {
    return { ok: false, error: 'Portal Monitoring sedang dinonaktifkan sementara oleh Super Admin.' };
  }

  var master = fetchDpwDpdMasterData_(false);
  var dpwList = (master && Array.isArray(master.dpwList)) ? master.dpwList : [];
  var account = resolveMonitoringAccountByWa_(cleanWa, cfg, dpwList);

  if (!account) {
    try { cache.put(rlKey, String(failCount + 1), 900); } catch (eRl) {}
    return { ok: false, error: 'Nomor WhatsApp tidak terdaftar atau akses monitoring belum diaktifkan oleh Super Admin.' };
  }
  if (!account.passwordHash) {
    return { ok: false, error: 'Kata sandi untuk akun ini belum diatur oleh Super Admin. Mohon hubungi Admin Lajnah Dai.' };
  }
  if (!verifyMonitoringPassword_(password, account.passwordHash)) {
    try { cache.put(rlKey, String(failCount + 1), 900); } catch (eRl2) {}
    return { ok: false, error: 'Nomor WhatsApp atau kata sandi tidak sesuai.' };
  }

  // Reset penghitung gagal saat berhasil login
  try { cache.remove(rlKey); } catch (eRm) {}

  var expMs = Date.now() + (24 * 60 * 60 * 1000);
  var token = signMonitoringToken_({
    accountId: account.accountId,
    accountType: account.accountType,
    wa: account.wa,
    exp: expMs
  });

  var data = buildMonitoringPayload_(account, String((payload && payload.bulan) || '').trim());

  try {
    logActivity_({
      actorId: account.accountId,
      actorName: account.nama,
      actorRole: 'monitoring',
      module: 'Portal Monitoring',
      action: 'LOGIN',
      targetId: account.accountId,
      summary: account.nama + ' (' + account.jabatan + ') masuk ke Portal Monitoring (/monitoring)',
      status: 'BERHASIL'
    });
  } catch (eLog) {}

  return {
    ok: true,
    token: token,
    expiresAtMs: expMs,
    data: data
  };
}

function getMonitoringData_(payload) {
  var token = String((payload && payload.token) || '').trim();
  var verified = verifyMonitoringToken_(token);
  if (!verified.ok) {
    return { ok: false, unauthorized: true, error: verified.error };
  }

  var cfg = readRawMonitoringConfig_();
  if (!cfg.enabled) {
    return { ok: false, unauthorized: true, error: 'Portal Monitoring sedang dinonaktifkan oleh Super Admin.' };
  }

  var cleanWa = normalizeWhatsApp_(verified.payload.wa || '');
  var master = fetchDpwDpdMasterData_(false);
  var dpwList = (master && Array.isArray(master.dpwList)) ? master.dpwList : [];
  var account = resolveMonitoringAccountByWa_(cleanWa, cfg, dpwList);
  if (!account) {
    return { ok: false, unauthorized: true, error: 'Akses monitoring akun Anda telah dicabut atau dinonaktifkan.' };
  }

  var data = buildMonitoringPayload_(account, String((payload && payload.bulan) || '').trim());
  return {
    ok: true,
    data: data
  };
}

/* ============================================================================
   ARSIP HISTORIS KINERJA & KAFALAH (2023 - 2025+)
   Sheet terpisah (16_Arsip_Historis) agar tidak mengganggu data & rumus aktif.
   ============================================================================ */

var HISTORICAL_ARCHIVE_HEADERS_ = [
  'id',
  'dai_id',
  'nama_dai',
  'bulan_ym',
  'bulan_laporan',
  'status_laporan',
  'total_kafalah',
  'waktu_berkantor_jam',
  'sharing_dai_jml',
  'c1_halaqah',
  'c1_peserta',
  'c1_aktif',
  'c2_total_halaqah',
  'c2_total_peserta',
  'c2_total_aktif',
  'khotbah_jumat',
  'taklim_tablig',
  'silaturahmi_internal_jml',
  'silaturahmi_eksternal_jml',
  'a1_jml',
  'a2_jml',
  'a3_jml',
  'a4_jml',
  'a5_jml',
  'catatan',
  'updated_at',
  'updated_by'
];

var INDO_BULAN_LIST_ARCHIVE_ = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'
];

function parseIndoBulanToYm_(raw) {
  var s = cleanSheetText_(raw);
  if (!s) return '';
  var mYm = s.match(/^(\d{4})[-\/](\d{1,2})(?:[-\/]\d{1,2})?(?:\s|$)/);
  if (mYm) {
    var yr = Number(mYm[1]);
    var mo = Number(mYm[2]);
    if (yr >= 2000 && yr <= 2100 && mo >= 1 && mo <= 12) {
      return String(yr) + '-' + (mo < 10 ? '0' + mo : String(mo));
    }
  }
  var mMy = s.match(/^(\d{1,2})[-\/](\d{4})$/);
  if (mMy) {
    var moM = Number(mMy[1]);
    var yrM = Number(mMy[2]);
    if (yrM >= 2000 && yrM <= 2100 && moM >= 1 && moM <= 12) {
      return String(yrM) + '-' + (moM < 10 ? '0' + moM : String(moM));
    }
  }
  var lower = s.toLowerCase();
  var monthNames = [
    ['januari', 'january', 'jan'],
    ['februari', 'february', 'pebruari', 'feb'],
    ['maret', 'march', 'mar'],
    ['april', 'apr'],
    ['mei', 'may'],
    ['juni', 'june', 'jun'],
    ['juli', 'july', 'jul'],
    ['agustus', 'august', 'agu', 'agt', 'aug'],
    ['september', 'sept', 'sep'],
    ['oktober', 'october', 'okt', 'oct'],
    ['november', 'nopember', 'nov', 'nop'],
    ['desember', 'december', 'des', 'dec']
  ];
  var yearMatch = lower.match(/\b(20\d{2})\b/);
  if (!yearMatch) return '';
  var foundMo = 0;
  for (var i = 0; i < monthNames.length; i++) {
    for (var j = 0; j < monthNames[i].length; j++) {
      if (lower.indexOf(monthNames[i][j]) !== -1) {
        foundMo = i + 1;
        break;
      }
    }
    if (foundMo > 0) break;
  }
  if (foundMo <= 0) return '';
  return yearMatch[1] + '-' + (foundMo < 10 ? '0' + foundMo : String(foundMo));
}

function formatYmToIndoBulan_(ym) {
  var m = String(ym || '').trim().match(/^(\d{4})-(\d{2})$/);
  if (!m) return String(ym || '');
  var moIdx = Number(m[2]) - 1;
  if (moIdx < 0 || moIdx > 11) return String(ym || '');
  return INDO_BULAN_LIST_ARCHIVE_[moIdx] + ' ' + m[1];
}

function sanitizeArchiveText_(val, maxLen) {
  var s = String(val === null || val === undefined ? '' : val).trim();
  if (maxLen && s.length > maxLen) s = s.slice(0, maxLen);
  if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;
  return s;
}

function toArchiveNonNegNum_(val) {
  if (val === null || val === undefined || val === '') return 0;
  if (typeof val === 'number') return isFinite(val) && val >= 0 ? val : 0;
  var cleaned = String(val).replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;
  // Handle Indonesian thousands/decimal format safely
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (cleaned.indexOf(',') !== -1 && cleaned.indexOf('.') === -1) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  var n = Number(cleaned);
  return isFinite(n) && n >= 0 ? n : 0;
}

function normalizeArchiveStatus_(val) {
  var raw = String(val || '').trim().toLowerCase();
  if (!raw) return 'Diterima';
  if (raw.indexOf('tolak') !== -1) return 'Ditolak';
  if (raw.indexOf('belum') !== -1 || raw === 'tidak lapor' || raw === 'alpha' || raw === '-') return 'Belum Lapor';
  if (raw.indexOf('tunggu') !== -1 || raw.indexOf('menunggu') !== -1 || raw.indexOf('proses') !== -1 || raw.indexOf('revisi') !== -1) {
    return 'Menunggu Verifikasi';
  }
  return 'Diterima';
}

function ensureHistoricalArchiveSheet_(ss) {
  var sheet = resolveSheet_(ss, 'ArsipHistoris');
  if (!sheet) {
    var cfg = SAPADAI_SHEET_CONFIG.ArsipHistoris || { name: '16_Arsip_Historis' };
    sheet = ss.insertSheet(cfg.name);
  }
  if (sheet.getLastRow() < 1) {
    sheet.getRange(1, 1, 1, HISTORICAL_ARCHIVE_HEADERS_.length).setValues([HISTORICAL_ARCHIVE_HEADERS_]);
    sheet.setFrozenRows(1);
  }
  return sheet;
}

function readHistoricalArchiveRecords_(filterDaiId) {
  try {
    var ss = getSpreadsheet_();
    var sheet = resolveSheet_(ss, 'ArsipHistoris');
    if (!sheet || sheet.getLastRow() < 2) return [];
    var lastRow = sheet.getLastRow();
    var lastCol = sheet.getLastColumn();
    if (lastCol < 1) return [];
    var values = sheet.getRange(1, 1, lastRow, lastCol).getValues();
    var headers = values[0].map(function(h) { return String(h || '').trim(); });
    var idx = {};
    headers.forEach(function(h, i) { if (h) idx[h] = i; });
    var filterUpper = String(filterDaiId || '').trim().toUpperCase();
    var out = [];

    for (var r = 1; r < values.length; r++) {
      var row = values[r];
      var daiId = String(row[idx.dai_id] || '').trim().toUpperCase();
      var bulanYm = parseIndoBulanToYm_(row[idx.bulan_ym] || row[idx.bulan_laporan] || '');
      if (!daiId || !bulanYm) continue;
      if (filterUpper && daiId !== filterUpper) continue;

      var id = String(row[idx.id] || '').trim() || (daiId + '::' + bulanYm);
      var namaDai = String(row[idx.nama_dai] || '').trim().replace(/^'/, '');
      var bulanLaporan = String(row[idx.bulan_laporan] || '').trim() || formatYmToIndoBulan_(bulanYm);
      out.push({
        id: id,
        daiId: daiId,
        namaDai: namaDai,
        bulanYm: bulanYm,
        bulanLaporan: bulanLaporan,
        statusLaporan: normalizeArchiveStatus_(row[idx.status_laporan]),
        totalKafalah: Math.round(toArchiveNonNegNum_(row[idx.total_kafalah])),
        waktuBerkantorJam: toArchiveNonNegNum_(row[idx.waktu_berkantor_jam]),
        sharingDaiJml: toArchiveNonNegNum_(row[idx.sharing_dai_jml]),
        c1Halaqah: toArchiveNonNegNum_(row[idx.c1_halaqah]),
        c1Peserta: toArchiveNonNegNum_(row[idx.c1_peserta]),
        c1Aktif: toArchiveNonNegNum_(row[idx.c1_aktif]),
        c2TotalHalaqah: toArchiveNonNegNum_(row[idx.c2_total_halaqah]),
        c2TotalPeserta: toArchiveNonNegNum_(row[idx.c2_total_peserta]),
        c2TotalAktif: toArchiveNonNegNum_(row[idx.c2_total_aktif]),
        khotbahJumat: toArchiveNonNegNum_(row[idx.khotbah_jumat]),
        taklimTablig: toArchiveNonNegNum_(row[idx.taklim_tablig]),
        silaturahmiInternalJml: toArchiveNonNegNum_(row[idx.silaturahmi_internal_jml]),
        silaturahmiEksternalJml: toArchiveNonNegNum_(row[idx.silaturahmi_eksternal_jml]),
        a1Jml: toArchiveNonNegNum_(row[idx.a1_jml]),
        a2Jml: toArchiveNonNegNum_(row[idx.a2_jml]),
        a3Jml: toArchiveNonNegNum_(row[idx.a3_jml]),
        a4Jml: toArchiveNonNegNum_(row[idx.a4_jml]),
        a5Jml: toArchiveNonNegNum_(row[idx.a5_jml]),
        catatan: String(row[idx.catatan] || '').trim().replace(/^'/, ''),
        updatedAt: String(row[idx.updated_at] || '').trim(),
        updatedBy: String(row[idx.updated_by] || '').trim()
      });
    }
    return out;
  } catch (err) {
    return [];
  }
}

function listHistoricalArchive_(payload) {
  var filterDaiId = String((payload && (payload.daiId || payload.dai_id)) || '').trim().toUpperCase();
  var records = readHistoricalArchiveRecords_(filterDaiId);
  return {
    ok: true,
    records: records,
    total: records.length,
    timestamp: nowWita_()
  };
}

function saveHistoricalArchiveBatch_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Hanya Super Admin yang dapat mengimpor atau mengubah Arsip Historis.' };
  }
  var incoming = (payload && Array.isArray(payload.rows)) ? payload.rows : [];
  if (incoming.length === 0) {
    return { ok: false, error: 'Tidak ada baris data arsip untuk disimpan.' };
  }
  if (incoming.length > 1500) {
    return { ok: false, error: 'Maksimal 1.500 baris per batch unggah. Gunakan unggah bertahap.' };
  }

  var actorName = sanitizeArchiveText_((payload && payload.actorName) || 'Super Admin', 80);
  var nowTs = nowWita_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (eLock) {
    return { ok: false, error: 'Server sedang sibuk menyimpan arsip lain. Silakan coba lagi.' };
  }

  try {
    var ss = getSpreadsheet_();
    var sheet = ensureHistoricalArchiveSheet_(ss);
    var existingMap = {};
    var existingRecords = readHistoricalArchiveRecords_('');
    existingRecords.forEach(function(rec) {
      existingMap[rec.id] = rec;
    });

    var inserted = 0;
    var updated = 0;
    var skipped = 0;

    incoming.forEach(function(item) {
      if (!item || typeof item !== 'object') {
        skipped++;
        return;
      }
      var daiId = String(item.daiId || item.dai_id || '').trim().toUpperCase();
      var bulanYm = parseIndoBulanToYm_(item.bulanYm || item.bulan_ym || item.bulanLaporan || item.bulan_laporan || '');
      if (!daiId || !bulanYm) {
        skipped++;
        return;
      }
      var id = daiId + '::' + bulanYm;
      var existed = Boolean(existingMap[id]);
      existingMap[id] = {
        id: id,
        daiId: daiId,
        namaDai: sanitizeArchiveText_(item.namaDai || item.nama_dai || '', 120),
        bulanYm: bulanYm,
        bulanLaporan: formatYmToIndoBulan_(bulanYm),
        statusLaporan: normalizeArchiveStatus_(item.statusLaporan || item.status_laporan),
        totalKafalah: Math.round(toArchiveNonNegNum_(item.totalKafalah !== undefined ? item.totalKafalah : item.total_kafalah)),
        waktuBerkantorJam: toArchiveNonNegNum_(item.waktuBerkantorJam !== undefined ? item.waktuBerkantorJam : item.waktu_berkantor_jam),
        sharingDaiJml: toArchiveNonNegNum_(item.sharingDaiJml !== undefined ? item.sharingDaiJml : item.sharing_dai_jml),
        c1Halaqah: toArchiveNonNegNum_(item.c1Halaqah !== undefined ? item.c1Halaqah : item.c1_halaqah),
        c1Peserta: toArchiveNonNegNum_(item.c1Peserta !== undefined ? item.c1Peserta : item.c1_peserta),
        c1Aktif: toArchiveNonNegNum_(item.c1Aktif !== undefined ? item.c1Aktif : item.c1_aktif),
        c2TotalHalaqah: toArchiveNonNegNum_(item.c2TotalHalaqah !== undefined ? item.c2TotalHalaqah : item.c2_total_halaqah),
        c2TotalPeserta: toArchiveNonNegNum_(item.c2TotalPeserta !== undefined ? item.c2TotalPeserta : item.c2_total_peserta),
        c2TotalAktif: toArchiveNonNegNum_(item.c2TotalAktif !== undefined ? item.c2TotalAktif : item.c2_total_aktif),
        khotbahJumat: toArchiveNonNegNum_(item.khotbahJumat !== undefined ? item.khotbahJumat : item.khotbah_jumat),
        taklimTablig: toArchiveNonNegNum_(item.taklimTablig !== undefined ? item.taklimTablig : item.taklim_tablig),
        silaturahmiInternalJml: toArchiveNonNegNum_(item.silaturahmiInternalJml !== undefined ? item.silaturahmiInternalJml : item.silaturahmi_internal_jml),
        silaturahmiEksternalJml: toArchiveNonNegNum_(item.silaturahmiEksternalJml !== undefined ? item.silaturahmiEksternalJml : item.silaturahmi_eksternal_jml),
        a1Jml: toArchiveNonNegNum_(item.a1Jml !== undefined ? item.a1Jml : item.a1_jml),
        a2Jml: toArchiveNonNegNum_(item.a2Jml !== undefined ? item.a2Jml : item.a2_jml),
        a3Jml: toArchiveNonNegNum_(item.a3Jml !== undefined ? item.a3Jml : item.a3_jml),
        a4Jml: toArchiveNonNegNum_(item.a4Jml !== undefined ? item.a4Jml : item.a4_jml),
        a5Jml: toArchiveNonNegNum_(item.a5Jml !== undefined ? item.a5Jml : item.a5_jml),
        catatan: sanitizeArchiveText_(item.catatan || '', 300),
        updatedAt: nowTs,
        updatedBy: actorName
      };
      if (existed) updated++;
      else inserted++;
    });

    var allKeys = Object.keys(existingMap).sort();
    var matrix = [HISTORICAL_ARCHIVE_HEADERS_];
    allKeys.forEach(function(k) {
      var rec = existingMap[k];
      matrix.push([
        rec.id,
        rec.daiId,
        rec.namaDai,
        rec.bulanYm,
        rec.bulanLaporan,
        rec.statusLaporan,
        rec.totalKafalah,
        rec.waktuBerkantorJam,
        rec.sharingDaiJml,
        rec.c1Halaqah,
        rec.c1Peserta,
        rec.c1Aktif,
        rec.c2TotalHalaqah,
        rec.c2TotalPeserta,
        rec.c2TotalAktif,
        rec.khotbahJumat,
        rec.taklimTablig,
        rec.silaturahmiInternalJml,
        rec.silaturahmiEksternalJml,
        rec.a1Jml,
        rec.a2Jml,
        rec.a3Jml,
        rec.a4Jml,
        rec.a5Jml,
        rec.catatan,
        rec.updatedAt,
        rec.updatedBy
      ]);
    });

    sheet.clearContents();
    sheet.getRange(1, 1, matrix.length, HISTORICAL_ARCHIVE_HEADERS_.length).setValues(matrix);
    sheet.setFrozenRows(1);

    try {
      logActivity_({
        actorId: String((payload && payload.actorId) || 'SUPER_ADMIN'),
        actorName: actorName,
        actorRole: 'super_admin',
        module: 'Arsip Historis',
        action: 'IMPOR',
        targetId: '16_Arsip_Historis',
        summary: 'Impor batch arsip historis: +' + inserted + ' baru, ' + updated + ' diperbarui (' + allKeys.length + ' total arsip)',
        status: 'BERHASIL'
      });
    } catch (eLog) {}

    return {
      ok: true,
      inserted: inserted,
      updated: updated,
      skipped: skipped,
      totalRecords: allKeys.length,
      timestamp: nowTs
    };
  } finally {
    lock.releaseLock();
  }
}

function deleteHistoricalArchive_(payload, body) {
  if (!isSuperAdminRequest_(body, payload)) {
    return { ok: false, error: 'Hanya Super Admin yang dapat menghapus Arsip Historis.' };
  }
  var yearFilter = String((payload && payload.year) || '').trim();
  var bulanYmFilter = String((payload && payload.bulanYm) || '').trim();
  var idsArr = (payload && Array.isArray(payload.ids)) ? payload.ids : [];
  var deleteAll = Boolean(payload && payload.all);

  if (!deleteAll && !yearFilter && !bulanYmFilter && idsArr.length === 0) {
    return { ok: false, error: 'Tentukan tahun, bulan, atau ID data yang akan dihapus.' };
  }

  var idSet = {};
  idsArr.forEach(function(id) { idSet[String(id || '').trim()] = true; });
  var actorName = sanitizeArchiveText_((payload && payload.actorName) || 'Super Admin', 80);
  var nowTs = nowWita_();

  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(25000);
  } catch (eLock) {
    return { ok: false, error: 'Server sedang sibuk. Silakan coba lagi.' };
  }

  try {
    var ss = getSpreadsheet_();
    var sheet = ensureHistoricalArchiveSheet_(ss);
    var existing = readHistoricalArchiveRecords_('');
    var kept = [];
    var removed = 0;

    existing.forEach(function(rec) {
      var shouldRemove = false;
      if (deleteAll) shouldRemove = true;
      else if (yearFilter && rec.bulanYm.indexOf(yearFilter + '-') === 0) shouldRemove = true;
      else if (bulanYmFilter && rec.bulanYm === bulanYmFilter) shouldRemove = true;
      else if (idSet[rec.id]) shouldRemove = true;

      if (shouldRemove) removed++;
      else kept.push(rec);
    });

    var matrix = [HISTORICAL_ARCHIVE_HEADERS_];
    kept.forEach(function(rec) {
      matrix.push([
        rec.id,
        rec.daiId,
        rec.namaDai,
        rec.bulanYm,
        rec.bulanLaporan,
        rec.statusLaporan,
        rec.totalKafalah,
        rec.waktuBerkantorJam,
        rec.sharingDaiJml,
        rec.c1Halaqah,
        rec.c1Peserta,
        rec.c1Aktif,
        rec.c2TotalHalaqah,
        rec.c2TotalPeserta,
        rec.c2TotalAktif,
        rec.khotbahJumat,
        rec.taklimTablig,
        rec.silaturahmiInternalJml,
        rec.silaturahmiEksternalJml,
        rec.a1Jml,
        rec.a2Jml,
        rec.a3Jml,
        rec.a4Jml,
        rec.a5Jml,
        rec.catatan,
        rec.updatedAt,
        rec.updatedBy
      ]);
    });

    sheet.clearContents();
    sheet.getRange(1, 1, matrix.length, HISTORICAL_ARCHIVE_HEADERS_.length).setValues(matrix);
    sheet.setFrozenRows(1);

    try {
      logActivity_({
        actorId: String((payload && payload.actorId) || 'SUPER_ADMIN'),
        actorName: actorName,
        actorRole: 'super_admin',
        module: 'Arsip Historis',
        action: 'HAPUS',
        targetId: yearFilter || bulanYmFilter || '16_Arsip_Historis',
        summary: 'Hapus ' + removed + ' baris Arsip Historis (' + (deleteAll ? 'Semua' : (yearFilter ? 'Tahun ' + yearFilter : bulanYmFilter || (idsArr.length + ' item'))) + ')',
        status: 'BERHASIL'
      });
    } catch (eLog) {}

    return {
      ok: true,
      removed: removed,
      remaining: kept.length,
      timestamp: nowTs
    };
  } finally {
    lock.releaseLock();
  }
}

function doPost(e) {
  var rawBody = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
  var body = {};
  try { body = JSON.parse(rawBody); } catch (err) {
    return jsonOut_({ ok: false, error: 'Permintaan tidak dapat diproses. Silakan muat ulang aplikasi.' });
  }

  // Deteksi otomatis Webhook masuk dari Wapisender (tidak memiliki field internal `action`)
  if (
    !body.action &&
    (body.event || body.device_key || (body.data && (body.data.chat_jid || body.data.message_id || body.data.from)))
  ) {
    return jsonOut_(handleWapisenderWebhook_(e, body));
  }

  var action = String(body.action || '');
  var pObj = body.payload || {};
  var finishWrite_ = function(res) {
    if (res && res.ok) {
      _waEnqueuedInThisRequest_ = 0;
      dispatchPostActionWaNotification_(action, pObj, res);
      if (_waEnqueuedInThisRequest_ > 0) {
        res.waEnqueued = _waEnqueuedInThisRequest_;
      }
    }
    return jsonOut_(res);
  };

  if (action === 'getMaintenanceConfig') return jsonOut_(getMaintenanceConfig_());
  if (action === 'saveMaintenanceConfig') return jsonOut_(saveMaintenanceConfig_(pObj, body));

  // Penjaga global Mode Pemeliharaan: non-Super Admin tidak dapat mengisi atau mengubah data apa pun saat pemeliharaan aktif
  var MAINTENANCE_READ_EXEMPT = {
    processLogin: true,
    verifySuperAdminLoginOtp: true,
    resendSuperAdminLoginOtp: true,
    verifySuperAdminSession: true,
    listSuperAdminSessions: true,
    requestSuperAdminRevokeOtp: true,
    confirmSuperAdminRevokeSession: true,
    logoutSuperAdminSession: true,
    getMaintenanceConfig: true,
    saveMaintenanceConfig: true,
    getUiExperienceConfig: true,
    getLeaveConfig: true,
    getKinerjaInit: true,
    checkKinerjaBulan: true,
    listKinerjaReports: true,
    listKinerjaVerifikasi: true,
    getVerifikatorAssignments: true,
    getKinerjaScoringConfig: true,
    listKafalahTanggungan: true,
    listPenyaluranKafalah: true,
    getKafalahTanggunganConfig: true,
    getDriveFolders: true,
    listAdmins: true,
    listKelompokDai: true,
    getAccountsList: true,
    listAccountEditHistory: true,
    getActivityLogs: true,
    listRollbackBatches: true,
    getRollbackBatchDetail: true,
    waGetStatus: true,
    waListDevices: true,
    waCheckNumber: true,
    waChatList: true,
    waChatMessages: true,
    waChatAvatar: true,
    waChatInfo: true,
    waChatMedia: true,
    waListGroups: true,
    waGetGroupDetail: true,
    waGetGroupSettings: true,
    waListParticipantJobs: true,
    waGetParticipantJobDetail: true,
    waListBroadcasts: true,
    waGetBroadcastRecipients: true,
    waGetMessageLogs: true,
    getWaAuditConfig: true,
    getWaAdminPermissions: true,
    waGetLiveChats: true,
    waGetGroupActivityStats: true,
    getWaNotifConfig: true,
    getWaNotifQueue: true,
    previewKinerjaReminder: true,
    accountCheckWaForPassword: true,
    accountSendInfo: true,
    getDpwDpdMaster: true,
    getAppPushConfig: true,
    listAppDeviceStatus: true,
    listPushNotifications: true,
    getMyPushNotifications: true,
    reportUserAppDeviceStatus: true,
    markPushNotificationRead: true,
    getMonitoringConfig: true,
    monitoringLogin: true,
    getMonitoringData: true,
    listHistoricalArchive: true
  };
  // Penjaga global Admin Pemantau (Read-Only): blokir seluruh aksi tulis/ubah data di sisi server
  if (!MAINTENANCE_READ_EXEMPT[action] && isReadOnlyViewerRequest_(body, pObj)) {
    return jsonOut_({
      ok: false,
      readOnlyBlocked: true,
      error: 'Akun Admin Pemantau bersifat Hanya Lihat (Read-Only). Perubahan data tidak diizinkan.'
    });
  }

  if (!MAINTENANCE_READ_EXEMPT[action] && !isSuperAdminRequest_(body, pObj)) {
    var activeMaint = getMaintenanceConfig_().config;
    if (activeMaint && activeMaint.enabled) {
      return jsonOut_({
        ok: false,
        maintenanceBlocked: true,
        maintenanceConfig: activeMaint,
        error: 'Mohon maaf, aplikasi sedang dalam pemeliharaan. Pengisian dan perubahan data sementara tidak dapat dilakukan.'
      });
    }
  }

  if (action === 'setupSheets') return jsonOut_(setupSheets());
  if (action === 'cleanupUnusedSheets') return jsonOut_(cleanupUnusedSheets());
  if (action === 'saveGatewayConfig') return jsonOut_(saveGatewayConfig_(pObj));
  if (action === 'upsertSdm') return finishWrite_(upsertSdm_(pObj));
  if (action === 'batchImportSdm') return jsonOut_(batchImportSdm_(pObj));
  if (action === 'upsertUser') return finishWrite_(upsertById_('SDM', 'id', pObj));
  if (action === 'saveMutasi') return finishWrite_(saveMutasi_(pObj));
  if (action === 'batchImportPenempatan') return jsonOut_(batchImportPenempatan_(pObj));
  if (action === 'upsertUnit') return finishWrite_(upsertInformasiPublik_('UNIT', pObj));
  if (action === 'deleteUnit') return finishWrite_(deleteUnit_(pObj));
  if (action === 'saveBranding') return finishWrite_(upsertInformasiPublik_('BRANDING', pObj));
  if (action === 'upsertReport') {
    var rRes = upsertById_('LaporanKinerja', 'id', pObj);
    logActivity_({
      actorId: String((pObj && pObj.userId) || 'USER'),
      actorName: String((pObj && pObj.namaPengirim) || 'Pengguna'),
      actorRole: 'user',
      module: 'Laporan Kinerja',
      action: 'EDIT',
      targetId: String((pObj && pObj.id) || ''),
      summary: 'Simpan Laporan Kinerja periode ' + String((pObj && pObj.periodeBulan) || '-') + ' (' + String((pObj && pObj.status) || '-') + ')',
      status: rRes.ok ? 'BERHASIL' : 'GAGAL'
    });
    return finishWrite_(rRes);
  }
  if (action === 'upsertKafalah') {
    var kRes = upsertById_('Kafalah', 'id', pObj);
    logActivity_({
      actorId: 'ADMIN',
      actorName: 'Pengelola Kafalah',
      actorRole: 'super_admin',
      module: 'Kafalah',
      action: 'EDIT',
      targetId: String((pObj && pObj.userId) || ''),
      summary: 'Simpan Kafalah ' + String((pObj && pObj.namaPenerima) || '') + ' periode ' + String((pObj && pObj.periodeBulan) || '-'),
      status: kRes.ok ? 'BERHASIL' : 'GAGAL'
    });
    return finishWrite_(kRes);
  }
  if (action === 'upsertLeave' || action === 'saveLeaveWithFiles') {
    return finishWrite_(saveLeaveWithFiles_(pObj));
  }
  if (action === 'getLeaveConfig') {
    return jsonOut_(getLeaveConfig_());
  }
  if (action === 'saveLeaveConfig') {
    return finishWrite_(saveLeaveConfig_(pObj));
  }
  if (action === 'getUiExperienceConfig') {
    return jsonOut_(getUiExperienceConfig_());
  }
  if (action === 'saveUiExperienceConfig') {
    return finishWrite_(saveUiExperienceConfig_(pObj));
  }
  if (action === 'getDpwDpdMaster' || action === 'syncDpwDpdMaster') {
    var forceSync = action === 'syncDpwDpdMaster' || Boolean(pObj && pObj.force);
    return jsonOut_(fetchDpwDpdMasterData_(forceSync));
  }
  if (action === 'saveDpwDpdMasterConfig') {
    if (!isSuperAdminRequest_(body, pObj)) {
      return jsonOut_({ ok: false, error: 'Hanya Super Admin yang dapat mengubah sumber Spreadsheet DPW/DPD.' });
    }
    return finishWrite_(saveDpwDpdMasterConfig_(pObj));
  }
  // Tanggungan & Penyesuaian Kafalah Bulanan (16_Tanggungan_Kafalah + Izin Edit Admin Terpisah)
  if (action === 'listKafalahTanggungan') {
    return jsonOut_(listKafalahTanggungan_());
  }
  if (action === 'upsertKafalahTanggungan') {
    return finishWrite_(upsertKafalahTanggungan_(pObj));
  }
  if (action === 'deleteKafalahTanggungan') {
    return finishWrite_(deleteKafalahTanggungan_(pObj));
  }
  // Penyaluran Kafalah Bulanan (22_Penyaluran_Kafalah)
  if (action === 'listPenyaluranKafalah') {
    return jsonOut_(listPenyaluranKafalah_(pObj));
  }
  if (action === 'upsertPenyaluranKafalah') {
    return finishWrite_(upsertPenyaluranKafalah_(pObj));
  }
  if (action === 'deletePenyaluranKafalah') {
    return finishWrite_(deletePenyaluranKafalah_(pObj));
  }
  if (action === 'getKafalahTanggunganConfig') {
    return jsonOut_(getKafalahTanggunganConfig_());
  }
  if (action === 'saveKafalahTanggunganConfig') {
    return finishWrite_(saveKafalahTanggunganConfig_(pObj));
  }
  if (action === 'upsertDocument' || action === 'saveDocumentWithFile') return finishWrite_(saveDocumentWithFile_(pObj));
  if (action === 'deleteDocument') return finishWrite_(deleteDocument_(pObj));
  if (action === 'saveDocumentCategories') return jsonOut_(saveDocumentCategories_(pObj));
  if (action === 'upsertContact') return finishWrite_(upsertInformasiPublik_('NARAHUBUNG', pObj));
  if (action === 'deleteContact') return finishWrite_(deleteContact_(pObj));
  if (action === 'saveContactsOrder') return finishWrite_(saveContactsOrder_(pObj));
  if (action === 'saveLandingPhoto') return finishWrite_(saveLandingPhoto_(pObj));
  if (action === 'updateLandingPhotosBatch') return finishWrite_(updateLandingPhotosBatch_(pObj));
  if (action === 'deleteLandingPhoto') return finishWrite_(deleteLandingPhoto_(pObj));
  if (action === 'saveLandingPhotosConfig') return finishWrite_(saveLandingPhotosConfig_(pObj));
  if (action === 'requestPasswordToken') return jsonOut_(requestPasswordToken_(pObj));
  if (action === 'verifyPasswordToken') return jsonOut_(verifyPasswordToken_(pObj));
  if (action === 'sendDualNotification') return jsonOut_(sendDualNotification_(pObj));
  if (action === 'processLogin') return jsonOut_(processLogin_(pObj));
  if (action === 'verifySuperAdminLoginOtp') return jsonOut_(verifySuperAdminLoginOtp_(pObj));
  if (action === 'resendSuperAdminLoginOtp') return jsonOut_(resendSuperAdminLoginOtp_(pObj));
  if (action === 'verifySuperAdminSession') return jsonOut_(verifySuperAdminSession_(pObj));
  if (action === 'listSuperAdminSessions') return jsonOut_(listSuperAdminSessions_(pObj));
  if (action === 'requestSuperAdminRevokeOtp') return jsonOut_(requestSuperAdminRevokeOtp_(pObj));
  if (action === 'confirmSuperAdminRevokeSession') return jsonOut_(confirmSuperAdminRevokeSession_(pObj));
  if (action === 'logoutSuperAdminSession') return jsonOut_(logoutSuperAdminSession_(pObj));
  if (action === 'saveProfile') return finishWrite_(saveProfile_(pObj));
  if (action === 'batchImportProfiles') return jsonOut_(batchImportProfiles_(pObj));
  if (action === 'batchUpdateBerkahMobile') return jsonOut_(batchUpdateBerkahMobile_(pObj));

  // Manajemen Akun Mandiri (3 Tab: Ganti WA, Ganti/Lupa Sandi, Cek Akun)
  if (action === 'accountRequestOtpWa') return jsonOut_(accountRequestOtpWa_(pObj));
  if (action === 'accountVerifyOtp') return jsonOut_(accountVerifyOtp_(pObj));
  if (action === 'accountExecuteChangeWa') return finishWrite_(accountExecuteChangeWa_(pObj));
  if (action === 'accountCheckWaForPassword') return jsonOut_(accountCheckWaForPassword_(pObj));
  if (action === 'accountRequestOtpPassword') return jsonOut_(accountRequestOtpPassword_(pObj));
  if (action === 'accountExecuteChangePassword') return finishWrite_(accountExecuteChangePassword_(pObj));
  if (action === 'accountSendInfo') return jsonOut_(accountSendInfo_(pObj));

  // Super Admin: Kelola Akun, Riwayat Edit Akun & Riwayat Aktivitas
  if (action === 'getAccountsList') return jsonOut_(getAccountsList_(pObj));
  if (action === 'listAccountEditHistory') return jsonOut_(listAccountEditHistory_(pObj));
  if (action === 'adminUpdateAccount') return finishWrite_(adminUpdateAccount_(pObj));
  if (action === 'batchImportAccounts') return jsonOut_(batchImportAccounts_(pObj));
  if (action === 'getActivityLogs') {
    var logs = readMergedActivityLogs_((pObj && pObj.limit) || 600);
    return jsonOut_({ ok: true, logs: logs, timestamp: nowWita_() });
  }
  if (action === 'listRollbackBatches') return jsonOut_(listRollbackBatches_(pObj, body));
  if (action === 'getRollbackBatchDetail') return jsonOut_(getRollbackBatchDetail_(pObj, body));
  if (action === 'rollbackImportBatch') return jsonOut_(rollbackImportBatch_(pObj, body));

  // Laporan Kinerja Dai V2 (Form, Riwayat, Monitoring Admin & Pengaturan Jadwal/Bulan)
  if (action === 'getKinerjaInit') return jsonOut_(getKinerjaInitData_());
  if (action === 'checkKinerjaBulan') {
    var pCheck = body.payload || body;
    return jsonOut_(checkKinerjaBulan_(pCheck.dai_id || pCheck.daiId, pCheck.bulan));
  }
  if (action === 'saveKinerjaLaporan') {
    var lapPayload = body.payload || body.data || {};
    return finishWrite_(saveKinerjaLaporan_(lapPayload));
  }
  if (action === 'listKinerjaReports') {
    var pList = body.payload || body;
    return jsonOut_(listKinerjaReports_(pList.bulan || ''));
  }
  if (action === 'saveKinerjaConfig') return finishWrite_(saveKinerjaConfig_(pObj));

  // Verifikasi Laporan Kinerja & Pembagian Verifikator
  if (action === 'listKinerjaVerifikasi') {
    var pVerList = body.payload || body;
    return jsonOut_(listKinerjaVerifikasi_(pVerList.bulan || ''));
  }
  if (action === 'saveKinerjaVerifikasi') return finishWrite_(saveKinerjaVerifikasi_(pObj));
  if (action === 'getVerifikatorAssignments') {
    return jsonOut_(getVerifikatorAssignments_());
  }
  if (action === 'saveVerifikatorAssignments') {
    return finishWrite_(saveVerifikatorAssignments_(pObj));
  }

  // Manajemen Admin & Admin Muslimah Terpisah (Sheet 13_Admin)
  if (action === 'listAdmins') return jsonOut_(listAdmins_());
  if (action === 'saveAdmin') return finishWrite_(saveAdmin_(pObj));
  if (action === 'deleteAdmin') return finishWrite_(deleteAdmin_(pObj));

  // Manajemen Kelompok Dai / PJ Dai (Sheet 18_Kelompok_Dai)
  if (action === 'listKelompokDai') return jsonOut_(listKelompokDai_());
  if (action === 'saveKelompokDai') return finishWrite_(saveKelompokDai_(pObj));
  if (action === 'deleteKelompokDai') return finishWrite_(deleteKelompokDai_(pObj));

  // Pengaturan Bobot Indikator Kinerja, 4 Level & Nominal Karya Unggulan (Super Admin)
  if (action === 'getKinerjaScoringConfig') {
    return jsonOut_(getKinerjaScoringConfig_());
  }
  if (action === 'saveKinerjaScoringConfig') {
    return finishWrite_(saveKinerjaScoringConfig_(pObj));
  }

  // Super Admin: Kelola Daftar Folder Penyimpanan Google Drive (Draf, KTP/Wajah, Persetujuan, dll.)
  if (action === 'getDriveFolders') {
    return jsonOut_({ ok: true, folders: getDriveFoldersConfig_(), timestamp: nowWita_() });
  }
  if (action === 'saveDriveFolders') {
    return finishWrite_(saveDriveFoldersConfig_(pObj));
  }

  // Validasi nomor WA aktif (terbuka untuk seluruh form SAPADAI + layanan mandiri Ganti WA)
  if (action === 'waCheckNumber') {
    return jsonOut_(waCheckNumber_(pObj));
  }

  // Hak akses menu WhatsApp untuk Admin
  if (action === 'getWaAdminPermissions') return jsonOut_(getWaAdminPermissions_());
  if (action === 'saveWaAdminPermissions') return jsonOut_(saveWaAdminPermissions_(pObj));

  // Mobile App (PWA) Tracking, Pop-up Beranda & Push Notifikasi
  if (action === 'getAppPushConfig') return jsonOut_(getAppPushConfig_());
  if (action === 'saveAppPushConfig') return jsonOut_(saveAppPushConfig_(pObj));
  if (action === 'reportUserAppDeviceStatus') return jsonOut_(reportUserAppDeviceStatus_(pObj));
  if (action === 'listAppDeviceStatus') return jsonOut_(listAppDeviceStatus_(pObj));
  if (action === 'createPushNotification') return jsonOut_(createPushNotification_(pObj));
  if (action === 'listPushNotifications') return jsonOut_(listPushNotifications_(pObj));
  if (action === 'deletePushNotification') return jsonOut_(deletePushNotification_(pObj));
  if (action === 'getMyPushNotifications') return jsonOut_(getMyPushNotifications_(pObj));
  if (action === 'markPushNotificationRead') return jsonOut_(markPushNotificationRead_(pObj));

  // Portal Monitoring Ketua DPW & Pengawas Khusus (/monitoring)
  if (action === 'getMonitoringConfig') return jsonOut_(getMonitoringConfig_(pObj, body));
  if (action === 'saveMonitoringConfig') return jsonOut_(saveMonitoringConfig_(pObj, body));
  if (action === 'monitoringLogin') return jsonOut_(monitoringLogin_(pObj));
  if (action === 'getMonitoringData') return jsonOut_(getMonitoringData_(pObj));

  // Arsip Historis Kinerja & Kafalah (2023-2025+)
  if (action === 'listHistoricalArchive') return jsonOut_(listHistoricalArchive_(pObj));
  if (action === 'saveHistoricalArchiveBatch') return finishWrite_(saveHistoricalArchiveBatch_(pObj, body));
  if (action === 'deleteHistoricalArchive') return finishWrite_(deleteHistoricalArchive_(pObj, body));

  // WhatsApp Gateway WAGate: Perangkat, Obrolan WA, Grup Terkontrol, Broadcast, Riwayat BC & Notifikasi
  if (
    action === 'waListDevices' ||
    action === 'waGetStatus' ||
    action === 'waStartSession' ||
    action === 'waSetActiveSession' ||
    action === 'waDeviceUpdate' ||
    action === 'waGetQr' ||
    action === 'waRequestPairingCode' ||
    action === 'waDeviceAction' ||
    action === 'waGetDeviceSettings' ||
    action === 'waSaveDeviceSettings' ||
    action === 'waChatList' ||
    action === 'waChatMessages' ||
    action === 'waChatLoadOlder' ||
    action === 'waChatAvatar' ||
    action === 'waChatInfo' ||
    action === 'waChatMedia' ||
    action === 'waChatSend' ||
    action === 'waChatSyncGroups' ||
    action === 'waChatRead' ||
    action === 'waChatUpdate' ||
    action === 'waChatReact' ||
    action === 'waChatEditMessage' ||
    action === 'waChatDeleteMessage' ||
    action === 'waChatForward' ||
    action === 'waUploadAttachment' ||
    action === 'waSendMessage' ||
    action === 'waSendGroupMessage' ||
    action === 'waCreateBroadcast' ||
    action === 'waListBroadcasts' ||
    action === 'waGetBroadcastRecipients' ||
    action === 'waBroadcastAction' ||
    action === 'waDeleteBroadcast' ||
    action === 'waBulkDeleteBroadcasts' ||
    action === 'waGetMessageLogs' ||
    action === 'waListGroups' ||
    action === 'waGetGroupDetail' ||
    action === 'waGetGroupInviteLink' ||
    action === 'waRevokeGroupInvite' ||
    action === 'waGetGroupSettings' ||
    action === 'waUpdateGroupSettings' ||
    action === 'waCreateGroup' ||
    action === 'waAddParticipantsBatch' ||
    action === 'waListParticipantJobs' ||
    action === 'waGetParticipantJobDetail' ||
    action === 'waParticipantJobAction' ||
    action === 'waGroupParticipantsAction' ||
    action === 'getWaAuditConfig' ||
    action === 'saveWaGroupRule' ||
    action === 'deleteWaGroupRule' ||
    action === 'saveWaSpecialContact' ||
    action === 'deleteWaSpecialContact' ||
    action === 'waSaveWebhookSecret' ||
    action === 'waGetLiveChats' ||
    action === 'waGetGroupActivityStats' ||
    action === 'getWaNotifConfig' ||
    action === 'saveWaNotifConfig' ||
    action === 'getWaNotifQueue' ||
    action === 'processWaNotifQueueNow' ||
    action === 'cancelWaNotifQueueItem' ||
    action === 'sendTestWaNotif' ||
    action === 'sendTestLinkPreview' ||
    action === 'previewKinerjaReminder' ||
    action === 'sendKinerjaReminderNow' ||
    action === 'syncWaAutomationTriggers'
  ) {
    var tokCheck = verifyOptionalApiToken_(body);
    if (!tokCheck.ok) return jsonOut_(tokCheck);
    if (action === 'waListDevices') return jsonOut_(waListDevices_(pObj));
    if (action === 'waGetStatus') return jsonOut_(waGetStatus_(pObj));
    if (action === 'waStartSession') return jsonOut_(waStartSession_(pObj));
    if (action === 'waSetActiveSession') return jsonOut_(waSetActiveSession_(pObj));
    if (action === 'waDeviceUpdate') return jsonOut_(waDeviceUpdate_(pObj));
    if (action === 'waGetQr') return jsonOut_(waGetQr_(pObj));
    if (action === 'waRequestPairingCode') return jsonOut_(waRequestPairingCode_(pObj));
    if (action === 'waDeviceAction') return jsonOut_(waDeviceAction_(pObj));
    if (action === 'waGetDeviceSettings') return jsonOut_(waGetDeviceSettings_(pObj));
    if (action === 'waSaveDeviceSettings') return jsonOut_(waSaveDeviceSettings_(pObj));
    if (action === 'waChatList') return jsonOut_(waChatList_(pObj));
    if (action === 'waChatMessages') return jsonOut_(waChatMessages_(pObj));
    if (action === 'waChatLoadOlder') return jsonOut_(waChatLoadOlder_(pObj));
    if (action === 'waChatAvatar') return jsonOut_(waChatAvatar_(pObj));
    if (action === 'waChatInfo') return jsonOut_(waChatInfo_(pObj));
    if (action === 'waChatMedia') return jsonOut_(waChatMedia_(pObj));
    if (action === 'waChatSend') return jsonOut_(waChatSend_(pObj));
    if (action === 'waChatSyncGroups') return jsonOut_(waChatSyncGroups_(pObj));
    if (action === 'waChatRead') return jsonOut_(waChatRead_(pObj));
    if (action === 'waChatUpdate') return jsonOut_(waChatUpdate_(pObj));
    if (action === 'waChatReact') return jsonOut_(waChatReact_(pObj));
    if (action === 'waChatEditMessage') return jsonOut_(waChatEditMessage_(pObj));
    if (action === 'waChatDeleteMessage') return jsonOut_(waChatDeleteMessage_(pObj));
    if (action === 'waChatForward') return jsonOut_(waChatForward_(pObj));
    if (action === 'waUploadAttachment') return jsonOut_(waUploadAttachment_(pObj));
    if (action === 'waSendMessage') return jsonOut_(waSendMessage_(pObj));
    if (action === 'waSendGroupMessage') return jsonOut_(waSendGroupMessage_(pObj));
    if (action === 'waCreateBroadcast') return jsonOut_(waCreateBroadcast_(pObj));
    if (action === 'waListBroadcasts') return jsonOut_(waListBroadcasts_(pObj));
    if (action === 'waGetBroadcastRecipients') return jsonOut_(waGetBroadcastRecipients_(pObj));
    if (action === 'waBroadcastAction') return jsonOut_(waBroadcastAction_(pObj));
    if (action === 'waDeleteBroadcast') return jsonOut_(waDeleteBroadcast_(pObj));
    if (action === 'waBulkDeleteBroadcasts') return jsonOut_(waBulkDeleteBroadcasts_(pObj));
    if (action === 'waGetMessageLogs') return jsonOut_(waGetMessageLogs_(pObj));
    if (action === 'waListGroups') return jsonOut_(waListGroups_(pObj));
    if (action === 'waGetGroupDetail') return jsonOut_(waGetGroupDetail_(pObj));
    if (action === 'waGetGroupInviteLink') return jsonOut_(waGetGroupInviteLink_(pObj));
    if (action === 'waRevokeGroupInvite') return jsonOut_(waRevokeGroupInvite_(pObj));
    if (action === 'waGetGroupSettings') return jsonOut_(waGetGroupSettings_(pObj));
    if (action === 'waUpdateGroupSettings') return jsonOut_(waUpdateGroupSettings_(pObj));
    if (action === 'waCreateGroup') return jsonOut_(waCreateGroup_(pObj));
    if (action === 'waAddParticipantsBatch') return jsonOut_(waAddParticipantsBatch_(pObj));
    if (action === 'waListParticipantJobs') return jsonOut_(waListParticipantJobs_(pObj));
    if (action === 'waGetParticipantJobDetail') return jsonOut_(waGetParticipantJobDetail_(pObj));
    if (action === 'waParticipantJobAction') return jsonOut_(waParticipantJobAction_(pObj));
    if (action === 'waGroupParticipantsAction') return jsonOut_(waGroupParticipantsAction_(pObj));
    if (action === 'getWaAuditConfig') return jsonOut_(getWaAuditConfig_());
    if (action === 'saveWaGroupRule') return jsonOut_(saveWaGroupRule_(pObj));
    if (action === 'deleteWaGroupRule') return jsonOut_(deleteWaGroupRule_(pObj));
    if (action === 'saveWaSpecialContact') return jsonOut_(saveWaSpecialContact_(pObj));
    if (action === 'deleteWaSpecialContact') return jsonOut_(deleteWaSpecialContact_(pObj));
    if (action === 'waSaveWebhookSecret') return jsonOut_(waSaveWebhookSecret_(pObj));
    if (action === 'waGetLiveChats') return jsonOut_(waGetLiveChats_(pObj));
    if (action === 'waGetGroupActivityStats') return jsonOut_(waGetGroupActivityStats_(pObj));
    if (action === 'getWaNotifConfig') return jsonOut_(getWaNotifConfig_());
    if (action === 'saveWaNotifConfig') return jsonOut_(saveWaNotifConfig_(pObj));
    if (action === 'getWaNotifQueue') return jsonOut_(getWaNotifQueue_(pObj));
    if (action === 'processWaNotifQueueNow') {
      var wantForceNow = Boolean(pObj && pObj.forceNow);
      if (wantForceNow) {
        var gProc = assertWaRole_(pObj, false, 'auto_notif');
        if (!gProc.ok) return jsonOut_(gProc);
      }
      var reqMaxRun = Number((pObj && pObj.maxPerRun) || (wantForceNow ? 12 : 6));
      var reqNearDue = Number((pObj && pObj.nearDueWindowMs) || 0);
      return jsonOut_(processWaNotifQueue_({
        maxPerRun: Math.max(1, Math.min(wantForceNow ? 15 : 8, reqMaxRun)),
        forceNow: wantForceNow,
        nearDueWindowMs: Math.max(0, Math.min(20000, reqNearDue))
      }));
    }
    if (action === 'cancelWaNotifQueueItem') return jsonOut_(cancelWaNotifQueueItem_(pObj));
    if (action === 'sendTestWaNotif') return jsonOut_(sendTestWaNotif_(pObj));
    if (action === 'sendTestLinkPreview') return jsonOut_(sendTestLinkPreview_(pObj));
    if (action === 'previewKinerjaReminder') return jsonOut_(buildKinerjaReminderPreview_(pObj));
    if (action === 'sendKinerjaReminderNow') return jsonOut_(sendKinerjaReminderNow_(pObj));
    if (action === 'syncWaAutomationTriggers') return jsonOut_(syncWaAutomationTriggers_(pObj));
  }

  return jsonOut_({ ok: false, error: 'Layanan yang diminta tidak tersedia. Silakan muat ulang aplikasi.' });
}
