import GAS_CODE_RAW from '../../Code.gs?raw';

// Selalu sinkron otomatis 1:1 dengan file /Code.gs utama di root proyek
export const GAS_CODE_GS_TEMPLATE: string = GAS_CODE_RAW;

export interface GoogleSheetSchemaRef {
  sheetName: string;
  purpose: string;
  headers: string[];
}

export const GOOGLE_SHEETS_SCHEMA_REFERENCE: GoogleSheetSchemaRef[] = [
  {
    sheetName: '01_SDM',
    purpose: 'Master SDM Dai & Daiyah (ID SDI/SDA, Nama, WA, Gender, Role, Profil & Tanggungan) — terpisah dari data Admin.',
    headers: ['id', 'namaLengkap', 'role', 'roles', 'gender', 'whatsapp', 'email', 'akunTerverifikasi', 'passwordUpdatedAt', 'kategoriWilayah', 'linkSKDrive', 'profilJson', 'tanggunganJson'],
  },
  {
    sheetName: '02_Penempatan',
    purpose: 'Master Penempatan Aktif Dai & Daiyah (Unit DPP–DPR / MWP–MWR, Wilayah Kemendagri, SK & Mutasi).',
    headers: ['ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan', 'SK_Penempatan', 'TanggalMutasi', 'LastUpdate'],
  },
  {
    sheetName: '03_Riwayat_Penempatan',
    purpose: 'Arsip permanen seluruh riwayat SK penempatan dan mutasi wilayah Dai/Daiyah.',
    headers: ['ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan', 'SK_Penempatan', 'TanggalMutasi'],
  },
  {
    sheetName: '04_Akun_Dai',
    purpose: 'Kredensial Login WA & Email Dai/Daiyah (format teks terlindungi agar angka 0 di awal sandi/WA tidak hilang).',
    headers: ['ID', 'WA', 'Email', 'Password', 'Jenis_Kelamin', 'Nama', 'Status', 'Role', 'Last_Update'],
  },
  {
    sheetName: '05_Profil_Dai',
    purpose: 'Database lengkap 69 kolom profil Dai/Daiyah (KTP, pas foto Drive, domisili, asal, keluarga, rekening, murabbi & pimpinan).',
    headers: ['timestamp', 'dai_id', 'nama_lengkap_beserta_gelar', 'nama_lengkap_tanpa_gelar', 'nama_sesuai_ktp', 'nik', 'email', 'foto_ktp_url', 'foto_wajah_url', 'marhalah', 'nama_murabbi', 'wa_murabbi', 'nama_pimpinan', 'jabatan_pimpinan', 'wa_pimpinan'],
  },
  {
    sheetName: '06_Riwayat_Edit_Profil',
    purpose: 'Log audit perubahan data profil (mencatat data awal vs data perubahan per kolom).',
    headers: ['timestamp', 'dai_id', 'user', 'perubahan_data', 'data_awal', 'data_perubahan'],
  },
  {
    sheetName: '07_Laporan_Kinerja',
    purpose: 'Rekap bebas duplikat Laporan Kinerja Bulanan Dai/Daiyah (49 kolom lengkap: Persetujuan, Karya Unggulan, Berkantor, Sharing, Halaqah, Dakwah, Silaturahmi).',
    headers: ['timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah', 'upload_persetujuan', 'a1_jml..a5_rincian', 'waktu_berkantor_jam', 'sharing_dai_jml', 'c1_halaqah..c2_total_aktif', 'khotbah_jumat', 'taklim_tablig', 'silaturahmi_internal/eksternal', 'ketidakhadiran_tarbiyah', 'c1_rincian', 'c2_rincian'],
  },
  {
    sheetName: '08_Riwayat_Laporan',
    purpose: 'Arsip permanen seluruh pengiriman & revisi Laporan Kinerja Bulanan tanpa penghapusan.',
    headers: ['timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah', 'upload_persetujuan', 'c1_rincian', 'c2_rincian'],
  },
  {
    sheetName: '09_Riwayat_Verifikasi',
    purpose: 'Riwayat keputusan verifikasi Laporan Kinerja Bulanan oleh Admin / Admin Muslimah / Super Admin (Diterima / Ditolak beserta waktu & catatan).',
    headers: ['timestamp', 'id_verifikator', 'nama_verifikator', 'bulan_laporan', 'id_dai', 'id_laporan', 'status', 'catatan'],
  },
  {
    sheetName: '10_Kafalah',
    purpose: 'Rekap penyaluran kafalah pokok, tunjangan wilayah/kinerja, potongan, dan status transfer.',
    headers: ['id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan', 'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah', 'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran'],
  },
  {
    sheetName: '11_Perizinan',
    purpose: 'Pengajuan izin, cuti semesteran (jatah 14 hari/semester), bukti foto persetujuan, dan keputusan persetujuan Dai/Daiyah.',
    headers: ['id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan', 'tanggalMulai', 'tanggalSelesai', 'durasiHari', 'alasan', 'lampiranUrl', 'tanggalPengajuan', 'status', 'catatanKeputusan', 'diputuskanOleh', 'tanggalKeputusan'],
  },
  {
    sheetName: '12_Informasi_Publik',
    purpose: 'Terpadu untuk Dokumen Publik/Internal, Narahubung, Master Unit, dan Identitas/Logo/PWA Aplikasi.',
    headers: ['id', 'tipe', 'judulAtauNama', 'kategoriAtauJabatan', 'deskripsiAtauDivisi', 'nomorAtauWa', 'visibilityAtauJam', 'fileUrlAtauCakupan', 'formatFile', 'ukuranFile', 'updatedAt', 'publikAtauPengunggah'],
  },
  {
    sheetName: '13_Admin',
    purpose: 'Data khusus Admin & Admin Muslimah (terpisah dari SDM) untuk login & pengaturan cakupan verifikasi Dai (L) / Daiyah (P).',
    headers: ['ID', 'Nama', 'WA', 'Kode_Akses', 'Jenis_Kelamin', 'Role', 'Kode_Verifikator', 'Email', 'Status', 'Created_At', 'Updated_At'],
  },
  {
    sheetName: '14_Riwayat_Aktivitas',
    purpose: 'Log audit lintas modul Super Admin (SDM, Penempatan, Akun, Admin, Laporan, Verifikasi, Kafalah, Perizinan).',
    headers: ['id', 'timestamp', 'actorId', 'actorName', 'actorRole', 'module', 'action', 'targetId', 'summary', 'beforeJson', 'afterJson', 'status', 'waInfo', 'emailInfo'],
  },
  {
    sheetName: '15_Riwayat_Login',
    purpose: 'Log aktivitas login portal via WA/Email (tanpa menyimpan kata sandi polos).',
    headers: ['timestamp', 'tipe_login', 'user_input', 'status_login', 'alasan'],
  },
  {
    sheetName: '16_Tanggungan_Kafalah',
    purpose: 'Pengaturan bulanan dinamis Termin, Penambah, Pengurang, Kafalah Khusus, Tanggungan Pihak Lain, dan Persaudaraan DPW/DPD per Dai/Daiyah.',
    headers: ['id', 'daiId', 'namaDai', 'gender', 'kategori', 'bulanMulai', 'bulanSelesai', 'nominal', 'terminTanggal', 'pihakPenanggung', 'persaudaraanTingkat', 'persaudaraanKodeWilayah', 'persaudaraanNamaWilayah', 'persaudaraanProvinsi', 'persaudaraanKabupaten', 'keterangan', 'status', 'createdAt', 'createdBy', 'updatedAt', 'updatedBy'],
  },
  {
    sheetName: '17_Pengaturan_Sistem',
    purpose: 'Penyimpanan terpusat & transparan untuk seluruh pengaturan semua menu (Bobot Indikator, 4 Level, Bonus KUD, Tarif Kafalah, Tunjangan Amanah, Tunjangan Wilayah, Tanggungan & Termin, Perizinan, Laporan Kinerja, Pembagian Verifikator, Folder Drive, & Konfigurasi Gateway).',
    headers: ['kode', 'menu', 'nama_pengaturan', 'ringkasan_nilai', 'nilai_json', 'diperbarui_pada', 'diperbarui_oleh'],
  },
  {
    sheetName: '18_Kelompok_Dai',
    purpose: 'Pengelompokan Dai/Daiyah di bawah Penanggung Jawab (PJ Dai) dari daftar Admin, mendukung multi-kelompok per Dai dan filter global di seluruh menu.',
    headers: ['id', 'namaKelompok', 'pjAdminId', 'pjNama', 'pjWa', 'pjEmail', 'memberIdsJson', 'jumlahAnggota', 'catatan', 'createdAt', 'updatedAt', 'updatedBy'],
  },
];
