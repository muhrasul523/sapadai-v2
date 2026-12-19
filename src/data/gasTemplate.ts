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
    purpose: 'Master Penempatan Aktif (Unit DPP–DPR / MWP–MWR, Wilayah Kemendagri, SK & Mutasi).',
    headers: ['ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan', 'SK_Penempatan', 'TanggalMutasi', 'LastUpdate'],
  },
  {
    sheetName: '02_Penempatan_Riwayat',
    purpose: 'Arsip permanen seluruh riwayat SK penempatan dan mutasi wilayah.',
    headers: ['ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan', 'SK_Penempatan', 'TanggalMutasi'],
  },
  {
    sheetName: '03_Akun',
    purpose: 'Kredensial Login WA & Email (format teks terlindungi agar angka 0 di awal sandi/WA tidak hilang).',
    headers: ['ID', 'WA', 'Email', 'Password', 'Jenis_Kelamin', 'Nama', 'Status', 'Role', 'Last_Update'],
  },
  {
    sheetName: '03_Akun_Riwayat',
    purpose: 'Riwayat audit setiap perubahan akun (ganti WA, ganti kata sandi termasking, perubahan email/nama/status, serta impor massal).',
    headers: ['timestamp', 'dai_id', 'nama_dai', 'actor_id', 'actor_name', 'actor_role', 'sumber', 'perubahan_data', 'data_awal', 'data_perubahan'],
  },
  {
    sheetName: '04_Profil',
    purpose: 'Database lengkap 69 kolom profil (KTP, pas foto Drive, domisili, asal, keluarga, rekening, murabbi & pimpinan).',
    headers: ['timestamp', 'dai_id', 'nama_lengkap_beserta_gelar', 'nama_lengkap_tanpa_gelar', 'nama_sesuai_ktp', 'nik', 'email', 'foto_ktp_url', 'foto_wajah_url', 'marhalah', 'nama_murabbi', 'wa_murabbi', 'nama_pimpinan', 'jabatan_pimpinan', 'wa_pimpinan'],
  },
  {
    sheetName: '04_Profil_Riwayat',
    purpose: 'Log audit perubahan data profil (mencatat data awal vs data perubahan per kolom).',
    headers: ['timestamp', 'dai_id', 'user', 'perubahan_data', 'data_awal', 'data_perubahan'],
  },
  {
    sheetName: '05_Laporan',
    purpose: 'Rekap bebas duplikat Laporan Kinerja Bulanan (Persetujuan, Karya Unggulan, Berkantor, Sharing, Halaqah, Dakwah, Silaturahmi, Evaluasi, Tantangan & Kisah).',
    headers: ['timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah', 'upload_persetujuan', 'a1_jml..a5_rincian', 'waktu_berkantor_jam', 'sharing_dai_jml', 'c1_halaqah..c2_total_aktif', 'khotbah_jumat', 'taklim_tablig', 'silaturahmi_internal/eksternal', 'evaluasi_pribadi', 'tantangan_kategori..kisah_uraian'],
  },
  {
    sheetName: '05_Laporan_Riwayat',
    purpose: 'Arsip permanen seluruh pengiriman & revisi Laporan Kinerja Bulanan tanpa penghapusan.',
    headers: ['timestamp', 'kode_laporan', 'id_laporan', 'bulan_laporan', 'id_pengguna', 'nama_dai', 'amanah', 'upload_persetujuan', 'c1_rincian', 'c2_rincian'],
  },
  {
    sheetName: '05_Verifikasi_Riwayat',
    purpose: 'Riwayat keputusan verifikasi Laporan Kinerja Bulanan oleh Admin / Admin Muslimah / Super Admin (Diterima / Ditolak beserta waktu & catatan).',
    headers: ['timestamp', 'id_verifikator', 'nama_verifikator', 'bulan_laporan', 'id_dai', 'id_laporan', 'status', 'catatan'],
  },
  {
    sheetName: '06_Kafalah',
    purpose: 'Rekap kafalah pokok, tunjangan wilayah/kinerja, potongan, dan status transfer.',
    headers: ['id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan', 'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah', 'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran'],
  },
  {
    sheetName: '06_Kafalah_Tanggungan',
    purpose: 'Pengaturan bulanan dinamis Termin, Penambah, Pengurang, Kafalah Khusus, Tanggungan Pihak Lain, dan Persaudaraan DPW/DPD.',
    headers: ['id', 'daiId', 'namaDai', 'gender', 'kategori', 'bulanMulai', 'bulanSelesai', 'nominal', 'terminTanggal', 'pihakPenanggung', 'persaudaraanTingkat', 'persaudaraanNamaWilayah', 'keterangan', 'status', 'updatedAt'],
  },
  {
    sheetName: '06_Kafalah_Penyaluran',
    purpose: 'Realisasi dan riwayat penyaluran kafalah bulanan per Rekening Berkah (input satuan & impor Excel).',
    headers: ['id', 'daiId', 'namaDai', 'gender', 'rekeningBerkah', 'bulan', 'tanggalPenyaluran', 'nominal', 'keterangan', 'sumber', 'createdAt', 'createdBy'],
  },
  {
    sheetName: '07_Perizinan',
    purpose: 'Pengajuan izin, cuti semesteran (jatah 14 hari/semester), bukti foto persetujuan, dan keputusan persetujuan.',
    headers: ['id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan', 'tanggalMulai', 'tanggalSelesai', 'durasiHari', 'alasan', 'lampiranUrl', 'tanggalPengajuan', 'status', 'catatanKeputusan', 'diputuskanOleh', 'tanggalKeputusan'],
  },
  {
    sheetName: '08_Kelompok',
    purpose: 'Pengelompokan Dai/Daiyah di bawah Penanggung Jawab (PJ) dari daftar Admin, mendukung multi-kelompok dan filter global.',
    headers: ['id', 'namaKelompok', 'pjAdminId', 'pjNama', 'pjWa', 'pjEmail', 'memberIdsJson', 'jumlahAnggota', 'catatan', 'createdAt', 'updatedAt', 'updatedBy'],
  },
  {
    sheetName: '09_Informasi_Publik',
    purpose: 'Terpadu untuk Dokumen Publik/Internal, Narahubung, Master Unit, dan Identitas/Logo/PWA Aplikasi.',
    headers: ['id', 'tipe', 'judulAtauNama', 'kategoriAtauJabatan', 'deskripsiAtauDivisi', 'nomorAtauWa', 'visibilityAtauJam', 'fileUrlAtauCakupan', 'formatFile', 'ukuranFile', 'updatedAt', 'publikAtauPengunggah'],
  },
  {
    sheetName: '10_WA_Grup',
    purpose: 'Aturan Audit Grup WhatsApp terpantau & daftar Orang Khusus.',
    headers: ['id', 'tipe', 'groupJid', 'nama', 'wa', 'kategori', 'configJson', 'catatan', 'updatedAt', 'updatedBy'],
  },
  {
    sheetName: '10_WA_Chat',
    purpose: 'Log pesan masuk/keluar Webhook Wapisender & analitik keaktifan grup.',
    headers: ['id', 'timestamp', 'timestampMs', 'direction', 'chatType', 'chatJid', 'chatName', 'senderPhone', 'senderName', 'messageType', 'messageText', 'charCount', 'messageId', 'status'],
  },
  {
    sheetName: '10_WA_Notif',
    purpose: 'Antrean latar belakang pengiriman notifikasi WA otomatis dengan jeda anti-spam.',
    headers: ['id', 'createdAt', 'scheduledAt', 'scheduledAtMs', 'sentAt', 'status', 'eventKey', 'targetType', 'targetJidOrPhone', 'targetName', 'actorId', 'daiId', 'message', 'attempts', 'lastError'],
  },
  {
    sheetName: '11_Admin',
    purpose: 'Data khusus Admin & Admin Muslimah (terpisah dari SDM) untuk login & pengaturan cakupan verifikasi Dai (L) / Daiyah (P).',
    headers: ['id', 'nama', 'wa', 'kode_akses', 'gender', 'role', 'email', 'status', 'kode_verifikator', 'created_at', 'updated_at'],
  },
  {
    sheetName: '12_Aktivitas',
    purpose: 'Log audit lintas modul Super Admin (SDM, Penempatan, Akun, Admin, Laporan, Verifikasi, Kafalah, Perizinan).',
    headers: ['id', 'timestamp', 'actorId', 'actorName', 'actorRole', 'module', 'action', 'targetId', 'summary', 'beforeJson', 'afterJson', 'status', 'waInfo', 'emailInfo'],
  },
  {
    sheetName: '12_Login_Riwayat',
    purpose: 'Log aktivitas login portal via WA/Email (tanpa menyimpan kata sandi polos).',
    headers: ['timestamp', 'tipe_login', 'user_input', 'status_login', 'alasan'],
  },
  {
    sheetName: '13_Pengaturan',
    purpose: 'Penyimpanan terpusat & transparan untuk seluruh pengaturan semua menu (Bobot, 4 Level, Bonus KUD, Tarif Kafalah, Amanah, Wilayah, Tanggungan, Perizinan, Laporan, Verifikator, Tema/Loader, Drive & Gateway).',
    headers: ['kode', 'menu', 'nama_pengaturan', 'ringkasan_nilai', 'nilai_json', 'diperbarui_pada', 'diperbarui_oleh'],
  },
];
