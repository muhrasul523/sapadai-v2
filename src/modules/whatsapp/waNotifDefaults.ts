import type {
  WaKinerjaReminderConfig,
  WaNotifAutomationConfig,
  WaNotifEventConfig,
  WaNotifEventKey,
} from '../../types/sapadai';

export interface WaNotifPlaceholderMeta {
  token: string;
  label: string;
  category:
    | 'Identitas Dai'
    | 'Wilayah & Penempatan'
    | 'Aktivitas & Pelaku'
    | 'Laporan, Izin & Kafalah'
    | 'Waktu & Aplikasi'
    | 'Rekap Reminder';
  description: string;
  sample: string;
}

export interface WaNotifEventMeta {
  key: WaNotifEventKey;
  label: string;
  category: 'Profil & Akun' | 'Kinerja & Verifikasi' | 'Perizinan' | 'SDM & Penempatan' | 'Kafalah & Tanggungan' | 'Dokumen & Sistem';
  description: string;
  sampleOverrides?: Record<string, string>;
}

export const WA_NOTIF_EVENT_META: WaNotifEventMeta[] = [
  {
    key: 'profil_edit',
    label: 'Edit Profil Dai',
    category: 'Profil & Akun',
    description: 'Saat Dai/Daiyah atau Admin menyimpan pembaruan profil lengkap.',
    sampleOverrides: {
      menu: 'Profil Dai',
      aksi: 'SIMPAN PROFIL',
      ringkasan: 'Pembaruan alamat domisili, pendidikan terakhir, dan kontak darurat',
      status: 'Tersimpan',
    },
  },
  {
    key: 'laporan_input',
    label: 'Input Laporan Kinerja',
    category: 'Kinerja & Verifikasi',
    description: 'Saat Dai/Daiyah mengirim atau memperbarui Laporan Kinerja bulanan.',
    sampleOverrides: {
      menu: 'Laporan Kinerja',
      aksi: 'INPUT LAPORAN',
      bulan: 'November 2026',
      status: 'Menunggu Verifikasi',
      ringkasan: 'Laporan Kinerja bulan November 2026 berhasil dikirim (52 karya unggulan)',
    },
  },
  {
    key: 'laporan_verifikasi',
    label: 'Verifikasi Laporan Kinerja',
    category: 'Kinerja & Verifikasi',
    description: 'Saat Verifikator/Admin menyetujui, mengembalikan, atau menolak laporan kinerja.',
    sampleOverrides: {
      menu: 'Verifikasi Laporan',
      aksi: 'VERIFIKASI',
      bulan: 'November 2026',
      status: 'Disetujui (Level A)',
      pelaku_nama: 'Ust. Ahmad Verifikator',
      pelaku_role: 'Admin',
      catatan: 'Alhamdulillah capaian halaqah & karya unggulan lengkap.',
    },
  },
  {
    key: 'perizinan_ajukan',
    label: 'Pengajuan Perizinan / Cuti',
    category: 'Perizinan',
    description: 'Saat Dai/Daiyah mengajukan izin sakit, cuti semesteran, atau izin keluarga.',
    sampleOverrides: {
      menu: 'Perizinan',
      aksi: 'AJUKAN IZIN',
      status: 'Menunggu Persetujuan',
      ringkasan: 'Cuti semesteran (10–17 Des 2026 · 7 hari) — Silaturahmi keluarga',
    },
  },
  {
    key: 'perizinan_keputusan',
    label: 'Persetujuan / Penolakan Perizinan',
    category: 'Perizinan',
    description: 'Saat Admin menyetujui atau menolak pengajuan perizinan Dai/Daiyah.',
    sampleOverrides: {
      menu: 'Perizinan',
      aksi: 'KEPUTUSAN IZIN',
      status: 'Disetujui',
      pelaku_nama: 'Super Admin Lajnah Dai',
      pelaku_role: 'Super Admin',
      ringkasan: 'Cuti semesteran (10–17 Des 2026 · 7 hari)',
      catatan: 'Disetujui, harap serahkan koordinasi halaqah sementara ke rekan lokal.',
    },
  },
  {
    key: 'sdm_upsert',
    label: 'Input / Edit Data SDM Dai',
    category: 'SDM & Penempatan',
    description: 'Saat Admin menambah atau memperbarui data pokok SDM Dai/Daiyah.',
    sampleOverrides: {
      menu: 'Data SDM',
      aksi: 'SIMPAN SDM',
      pelaku_nama: 'Admin SDM Lajnah Dai',
      pelaku_role: 'Admin',
      ringkasan: 'Pembaruan nomor WA, almamater, dan status keaktifan',
    },
  },
  {
    key: 'penempatan_mutasi',
    label: 'Penempatan & Mutasi Wilayah',
    category: 'SDM & Penempatan',
    description: 'Saat Admin menetapkan penempatan baru atau mutasi wilayah tugas Dai.',
    sampleOverrides: {
      menu: 'Penempatan & Mutasi',
      aksi: 'MUTASI',
      pelaku_nama: 'Super Admin Lajnah Dai',
      pelaku_role: 'Super Admin',
      ringkasan: 'Mutasi ke DPD WI Gowa · SK-DUWD/2026/118',
    },
  },
  {
    key: 'kafalah_update',
    label: 'Pembaruan Data Kafalah',
    category: 'Kafalah & Tanggungan',
    description: 'Saat Admin menyimpan atau memperbarui pencairan/rekap kafalah bulanan.',
    sampleOverrides: {
      menu: 'Kafalah',
      aksi: 'UPDATE KAFALAH',
      bulan: 'November 2026',
      ringkasan: 'Status transfer: Cair · Nominal Rp 2.750.000',
      pelaku_nama: 'Bendahara Lajnah Dai',
      pelaku_role: 'Super Admin',
    },
  },
  {
    key: 'tanggungan_update',
    label: 'Pembaruan Tanggungan Kafalah',
    category: 'Kafalah & Tanggungan',
    description: 'Saat Admin menambah/mengubah data potongan atau penyesuaian tanggungan kafalah.',
    sampleOverrides: {
      menu: 'Tanggungan Kafalah',
      aksi: 'UPDATE TANGGUNGAN',
      ringkasan: 'Penambahan tanggungan: Pinjaman Darurat · Rp 250.000/bulan (Termin 4x)',
      pelaku_nama: 'Admin Keuangan',
      pelaku_role: 'Admin',
    },
  },
  {
    key: 'akun_ubah_wa',
    label: 'Perubahan Nomor WhatsApp Akun',
    category: 'Profil & Akun',
    description: 'Saat Dai berhasil mengganti nomor WhatsApp login secara mandiri.',
    sampleOverrides: {
      menu: 'Akun Mandiri',
      aksi: 'GANTI WA',
      ringkasan: 'Perubahan WA dari 6281200001111 menjadi 6281399998888',
    },
  },
  {
    key: 'akun_ubah_sandi',
    label: 'Perubahan / Reset Kata Sandi',
    category: 'Profil & Akun',
    description: 'Saat Dai berhasil mengganti atau mereset kata sandi akunnya.',
    sampleOverrides: {
      menu: 'Akun Mandiri',
      aksi: 'GANTI SANDI',
      ringkasan: 'Kata sandi akun berhasil diubah melalui verifikasi OTP 6 digit',
    },
  },
  {
    key: 'akun_admin_edit',
    label: 'Kelola Akun oleh Admin',
    category: 'Profil & Akun',
    description: 'Saat Superadmin/Admin mereset sandi atau memperbarui kredensial akun Dai.',
    sampleOverrides: {
      menu: 'Kelola Akun',
      aksi: 'EDIT AKUN',
      pelaku_nama: 'Super Admin Lajnah Dai',
      pelaku_role: 'Super Admin',
      ringkasan: 'Reset kata sandi dan sinkronisasi nomor WhatsApp akun',
    },
  },
  {
    key: 'dokumen_update',
    label: 'Unggah / Pembaruan Dokumen',
    category: 'Dokumen & Sistem',
    description: 'Saat Admin mengunggah, mengedit, atau menghapus arsip dokumen resmi.',
    sampleOverrides: {
      menu: 'Dokumen',
      aksi: 'UNGGAH DOKUMEN',
      pelaku_nama: 'Admin Arsip',
      pelaku_role: 'Admin',
      ringkasan: 'Pedoman Pelaporan Kinerja Dai 2026 (PDF)',
    },
  },
  {
    key: 'admin_kelompok_update',
    label: 'Perubahan Admin, Kelompok & Verifikator',
    category: 'Dokumen & Sistem',
    description: 'Saat Superadmin mengubah daftar Admin, Kelompok Dai, atau pembagian Verifikator.',
    sampleOverrides: {
      menu: 'Admin & Kelompok',
      aksi: 'UPDATE KELOMPOK',
      pelaku_nama: 'Super Admin Lajnah Dai',
      pelaku_role: 'Super Admin',
      ringkasan: 'Pembaruan anggota Kelompok Sul-Sel 1 (24 Dai)',
    },
  },
  {
    key: 'pengaturan_sistem',
    label: 'Perubahan Pengaturan Sistem',
    category: 'Dokumen & Sistem',
    description: 'Saat Superadmin menyimpan perubahan bobot kinerja, konfigurasi perizinan, branding, atau sistem.',
    sampleOverrides: {
      menu: 'Pengaturan Sistem',
      aksi: 'SIMPAN PENGATURAN',
      pelaku_nama: 'Super Admin Lajnah Dai',
      pelaku_role: 'Super Admin',
      ringkasan: 'Pembaruan kategori Tantangan Dakwah & konfigurasi sistem',
    },
  },
];

export const WA_NOTIF_PLACEHOLDERS: WaNotifPlaceholderMeta[] = [
  // Identitas Dai
  { token: '{nama_dai}', label: 'Nama Lengkap Dai', category: 'Identitas Dai', description: 'Nama lengkap Dai/Daiyah terkait aktivitas', sample: 'Ust. Abdullah Al-Makassari' },
  { token: '{id_dai}', label: 'ID Dai', category: 'Identitas Dai', description: 'Nomor induk/ID Dai di SAPADAI', sample: 'DUWD-2023-014' },
  { token: '{wa_dai}', label: 'Nomor WA Dai', category: 'Identitas Dai', description: 'Nomor WhatsApp terdaftar Dai (format 628...)', sample: '6281234567890' },
  { token: '{email_dai}', label: 'Email Dai', category: 'Identitas Dai', description: 'Alamat email terdaftar Dai', sample: 'abdullah@contoh.id' },
  { token: '{gender}', label: 'Kategori Dai/Daiyah', category: 'Identitas Dai', description: 'Dai (Ikhwan) atau Daiyah (Akhwat)', sample: 'Dai' },
  { token: '{status_keaktifan}', label: 'Status Keaktifan', category: 'Identitas Dai', description: 'Aktif / Cuti / Tidak Aktif / Tugas Belajar', sample: 'Aktif' },
  { token: '{kelompok}', label: 'Nama Kelompok', category: 'Identitas Dai', description: 'Nama kelompok pembinaan Dai', sample: 'Kelompok Sul-Sel 1' },
  { token: '{alumni}', label: 'Almamater / Alumni', category: 'Identitas Dai', description: 'Almamater pendidikan Dai', sample: 'STIBA Makassar' },
  { token: '{tahun_diutus}', label: 'Tahun Diutus', category: 'Identitas Dai', description: 'Tahun mulai pengutusan Dai', sample: '2023' },
  { token: '{marhalah}', label: 'Marhalah Tarbiyah', category: 'Identitas Dai', description: 'Tingkat marhalah Dai', sample: 'Takwiniyah' },
  { token: '{nama_pimpinan}', label: 'Nama Pimpinan Unit', category: 'Identitas Dai', description: 'Nama pimpinan di lokasi penempatan', sample: 'Ust. Muhammad Yusuf' },

  // Wilayah & Penempatan
  { token: '{unit}', label: 'Unit Penempatan', category: 'Wilayah & Penempatan', description: 'DPD / DPW / Pondok / Unit tugas Dai', sample: 'DPD WI Gowa' },
  { token: '{provinsi}', label: 'Provinsi Penempatan', category: 'Wilayah & Penempatan', description: 'Provinsi lokasi penugasan', sample: 'Sulawesi Selatan' },
  { token: '{kabupaten}', label: 'Kabupaten / Kota', category: 'Wilayah & Penempatan', description: 'Kabupaten/Kota penugasan', sample: 'Kab. Gowa' },
  { token: '{kecamatan}', label: 'Kecamatan', category: 'Wilayah & Penempatan', description: 'Kecamatan penugasan', sample: 'Somba Opu' },
  { token: '{sk_penempatan}', label: 'Nomor SK Penempatan', category: 'Wilayah & Penempatan', description: 'Nomor SK penugasan/mutasi terbaru', sample: 'SK-DUWD/2026/045' },

  // Aktivitas & Pelaku
  { token: '{pelaku_nama}', label: 'Nama Pelaku Aksi', category: 'Aktivitas & Pelaku', description: 'Nama pengguna/admin yang melakukan penginputan', sample: 'Ust. Abdullah Al-Makassari' },
  { token: '{pelaku_id}', label: 'ID Pelaku Aksi', category: 'Aktivitas & Pelaku', description: 'ID akun pelaku aksi', sample: 'DUWD-2023-014' },
  { token: '{pelaku_role}', label: 'Peran Pelaku', category: 'Aktivitas & Pelaku', description: 'Super Admin / Admin / Admin Muslimah / Dai / Daiyah', sample: 'Dai' },
  { token: '{menu}', label: 'Nama Menu / Modul', category: 'Aktivitas & Pelaku', description: 'Nama menu tempat penginputan terjadi', sample: 'Laporan Kinerja' },
  { token: '{aksi}', label: 'Jenis Aksi', category: 'Aktivitas & Pelaku', description: 'Label tindakan (Input, Edit, Verifikasi, Mutasi, dll)', sample: 'INPUT' },
  { token: '{ringkasan}', label: 'Ringkasan Perubahan', category: 'Aktivitas & Pelaku', description: 'Ringkasan otomatis detail data yang diinput/diubah', sample: 'Pengiriman data berhasil disimpan' },

  // Laporan, Izin & Kafalah
  { token: '{bulan}', label: 'Periode / Bulan', category: 'Laporan, Izin & Kafalah', description: 'Periode bulan laporan/kafalah (mis. November 2026)', sample: 'November 2026' },
  { token: '{status}', label: 'Status Data / Keputusan', category: 'Laporan, Izin & Kafalah', description: 'Status laporan, perizinan, atau keputusan verifikasi', sample: 'Menunggu Verifikasi' },
  { token: '{catatan}', label: 'Catatan Admin / Verifikator', category: 'Laporan, Izin & Kafalah', description: 'Catatan revisi, alasan persetujuan, atau keterangan tambahan', sample: 'Data lengkap dan rapi.' },
  { token: '{nominal}', label: 'Nominal Rupiah', category: 'Laporan, Izin & Kafalah', description: 'Nominal kafalah atau tanggungan jika relevan', sample: 'Rp 2.750.000' },

  // Waktu & Aplikasi
  { token: '{waktu_wita}', label: 'Waktu Lengkap (WITA)', category: 'Waktu & Aplikasi', description: 'Tanggal & jam lengkap zona WITA', sample: '16-12-2026 10:30:00 WITA' },
  { token: '{tanggal}', label: 'Tanggal Hari Ini', category: 'Waktu & Aplikasi', description: 'Format dd-MM-yyyy', sample: '16-12-2026' },
  { token: '{jam}', label: 'Jam Sekarang (WITA)', category: 'Waktu & Aplikasi', description: 'Format HH:mm WITA', sample: '10:30' },
  { token: '{tahun}', label: 'Tahun Berjalan', category: 'Waktu & Aplikasi', description: 'Tahun 4 digit', sample: '2026' },
  { token: '{nama_aplikasi}', label: 'Nama Aplikasi', category: 'Waktu & Aplikasi', description: 'Nama aplikasi (SAPADAI)', sample: 'SAPADAI' },
  { token: '{link_aplikasi}', label: 'Tautan Aplikasi', category: 'Waktu & Aplikasi', description: 'URL portal SAPADAI', sample: 'https://sapadai.web.id' },
];

export const WA_REMINDER_PLACEHOLDERS: WaNotifPlaceholderMeta[] = [
  { token: '{bulan}', label: 'Periode Laporan', category: 'Rekap Reminder', description: 'Bulan & tahun laporan kinerja yang diingatkan', sample: 'November 2026' },
  { token: '{nama_grup}', label: 'Nama Grup Tujuan', category: 'Rekap Reminder', description: 'Nama grup WhatsApp Dai tujuan pengiriman', sample: 'Grup Dai Utusan Wahdah Islamiyah' },
  { token: '{total_dai}', label: 'Total Dai Aktif', category: 'Rekap Reminder', description: 'Jumlah seluruh Dai aktif pada cakupan grup tersebut', sample: '85' },
  { token: '{jml_sudah}', label: 'Jumlah Sudah Mengisi', category: 'Rekap Reminder', description: 'Jumlah Dai yang sudah mengirim laporan kinerja', sample: '62' },
  { token: '{jml_belum}', label: 'Jumlah Belum Mengisi', category: 'Rekap Reminder', description: 'Jumlah Dai yang belum mengirim laporan kinerja', sample: '20' },
  { token: '{jml_ditolak}', label: 'Jumlah Ditolak / Revisi', category: 'Rekap Reminder', description: 'Jumlah Dai dengan laporan berstatus ditolak/perlu revisi', sample: '3' },
  { token: '{persen_sudah}', label: 'Persentase Kepatuhan (%)', category: 'Rekap Reminder', description: 'Angka persentase sudah mengisi tanpa simbol %', sample: '73' },
  { token: '{daftar_sudah}', label: 'Daftar Nama Sudah Mengisi', category: 'Rekap Reminder', description: 'Daftar bernomor Dai yang sudah mengisi laporan', sample: '1. Ust. Abdullah\n2. Ust. Abdurrahman' },
  { token: '{daftar_belum}', label: 'Daftar Nama Belum Mengisi', category: 'Rekap Reminder', description: 'Daftar bernomor Dai yang belum mengisi laporan', sample: '1. Ust. Fulan A\n2. Ust. Fulan B' },
  { token: '{daftar_ditolak}', label: 'Daftar Nama Ditolak / Revisi', category: 'Rekap Reminder', description: 'Daftar bernomor Dai yang laporannya perlu revisi', sample: '1. Ust. Fulan C' },
  { token: '{tanggal}', label: 'Tanggal Kirim', category: 'Waktu & Aplikasi', description: 'Tanggal pengiriman (dd-MM-yyyy)', sample: '03-12-2026' },
  { token: '{jam}', label: 'Jam Kirim (WITA)', category: 'Waktu & Aplikasi', description: 'Jam pengiriman (HH:mm)', sample: '08:00' },
  { token: '{waktu_wita}', label: 'Timestamp WITA', category: 'Waktu & Aplikasi', description: 'Tanggal & jam lengkap WITA', sample: '03-12-2026 08:00:05 WITA' },
  { token: '{tahun}', label: 'Tahun', category: 'Waktu & Aplikasi', description: 'Tahun 4 digit', sample: '2026' },
  { token: '{nama_aplikasi}', label: 'Nama Aplikasi', category: 'Waktu & Aplikasi', description: 'Nama aplikasi (SAPADAI)', sample: 'SAPADAI' },
  { token: '{link_aplikasi}', label: 'Link Portal Aplikasi', category: 'Waktu & Aplikasi', description: 'URL login portal SAPADAI', sample: 'https://sapadai.web.id' },
];

export const DEFAULT_REMINDER_TEMPLATE =
  '*[REMINDER LAPORAN KINERJA · {bulan}]*\n' +
  'Assalamualaikum warahmatullahi wabarakatuh,\n' +
  'Kepada seluruh Dai/Daiyah di *{nama_grup}*,\n\n' +
  'Berikut rekap pelaporan kinerja periode *{bulan}* per *{tanggal} ({jam} WITA)*:\n' +
  '• Total Dai Aktif: *{total_dai}*\n' +
  '• Sudah Mengisi: *{jml_sudah}* ({persen_sudah}%)\n' +
  '• Belum Mengisi: *{jml_belum}*\n' +
  '• Ditolak / Perlu Revisi: *{jml_ditolak}*\n\n' +
  '✅ *SUDAH MENGISI ({jml_sudah}):*\n{daftar_sudah}\n\n' +
  '⏳ *BELUM MENGISI ({jml_belum}):*\n{daftar_belum}\n\n' +
  '⚠️ *DITOLAK / PERLU REVISI ({jml_ditolak}):*\n{daftar_ditolak}\n\n' +
  'Mohon segera melengkapi laporan di {link_aplikasi}\n' +
  '_Admin Lajnah Dai · {nama_aplikasi}_';

/** Event prioritas tinggi yang direkomendasikan tetap aktif via WA pada Mode Aman WA (Anti-Ban) */
export const WA_SAFE_MODE_DAI_EVENTS: WaNotifEventKey[] = [
  'akun_ubah_wa',
  'akun_ubah_sandi',
  'akun_admin_edit',
  'laporan_verifikasi',
  'perizinan_keputusan',
  'kafalah_update',
];

export const DEFAULT_WA_NOTIF_EVENTS: Record<WaNotifEventKey, WaNotifEventConfig> = {
  profil_edit: {
    enabledAdminGroup: true,
    enabledDai: true,
    enabledDaiEmail: true,
    enabledDaiApp: true,
    templateAdminGroup:
      '*[NOTIF ADMIN · EDIT PROFIL]*\n' +
      'Dai/Daiyah: *{nama_dai}* ({id_dai})\n' +
      'Penempatan: {unit} · {provinsi}\n' +
      'Pelaku: {pelaku_nama} ({pelaku_role})\n' +
      'Ringkasan: {ringkasan}\n' +
      'Waktu: {waktu_wita}',
    templateDai:
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Data profil Anda pada *{nama_aplikasi}* telah berhasil diperbarui pada {waktu_wita}.\n' +
      'Ringkasan: {ringkasan}\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Alhamdulillah, Laporan Kinerja bulan *{bulan}* Anda telah kami terima ({status}) pada {waktu_wita}.\n' +
      'Jazakumullahu khairan atas amanah dan kedisiplinannya.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Laporan Kinerja Anda periode *{bulan}* telah diverifikasi oleh *{pelaku_nama}*.\n' +
      'Status: *{status}*\n' +
      'Catatan: {catatan}\n\n' +
      'Silakan cek rinciannya di {link_aplikasi}\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Pengajuan perizinan Anda ({ringkasan}) telah kami terima dan berstatus *{status}*.\n' +
      'Kami akan menginformasikan kembali setelah diputuskan oleh Admin Lajnah Dai.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Pengajuan perizinan Anda ({ringkasan}) telah diputuskan oleh Admin Lajnah Dai.\n' +
      'Keputusan: *{status}*\n' +
      'Catatan: {catatan}\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Data SDM Anda pada *{nama_aplikasi}* telah diperbarui oleh {pelaku_nama}.\n' +
      'Ringkasan: {ringkasan}\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Data Penempatan / Mutasi Anda telah diperbarui:\n' +
      '- Unit: {unit}\n' +
      '- Wilayah: {kabupaten}, {provinsi}\n' +
      '- SK Penempatan: {sk_penempatan}\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Informasi Kafalah periode *{bulan}* Anda telah diperbarui ({ringkasan}).\n' +
      'Silakan periksa detailnya pada menu Kafalah di {link_aplikasi}\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Data tanggungan kafalah Anda telah diperbarui ({ringkasan}).\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Nomor WhatsApp akun *{nama_aplikasi}* Anda telah berhasil diperbarui ({ringkasan}) pada {waktu_wita}.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Kata sandi akun *{nama_aplikasi}* Anda telah berhasil diperbarui pada {waktu_wita}. Jika bukan Anda, segera hubungi Admin Lajnah Dai.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Data akun *{nama_aplikasi}* Anda telah diperbarui oleh Admin ({ringkasan}).\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Terdapat pembaruan dokumen: {ringkasan}.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Informasi kelompok/pembinaan: {ringkasan}.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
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
      'Assalamualaikum *{nama_dai}*,\n\n' +
      'Pembaruan sistem {nama_aplikasi}: {ringkasan}.\n\n' +
      '_Admin Lajnah Dai · {nama_aplikasi}_',
  },
};

export const DEFAULT_KINERJA_REMINDER_CONFIG: WaKinerjaReminderConfig = {
  enabled: false,
  startDay: 1,
  endDay: 5,
  sendHours: ['08:00', '16:00'],
  targetPeriodMode: 'prev_month',
  targetGroups: [],
  includeSubmittedNames: true,
  includeNotSubmittedNames: true,
  includeRejectedNames: true,
  template: DEFAULT_REMINDER_TEMPLATE,
  lastSentLog: {},
};

export const DEFAULT_WA_NOTIF_CONFIG: WaNotifAutomationConfig = {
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
  events: DEFAULT_WA_NOTIF_EVENTS,
  kinerjaReminder: DEFAULT_KINERJA_REMINDER_CONFIG,
  updatedAt: '',
  updatedBy: '',
};

export function mergeClientWaNotifConfig(
  raw?: Partial<WaNotifAutomationConfig> | null
): WaNotifAutomationConfig {
  const mergedEvents = {} as Record<WaNotifEventKey, WaNotifEventConfig>;
  for (const meta of WA_NOTIF_EVENT_META) {
    const defEv = DEFAULT_WA_NOTIF_EVENTS[meta.key];
    const incoming = raw?.events?.[meta.key];
    mergedEvents[meta.key] = {
      enabledAdminGroup:
        incoming?.enabledAdminGroup !== undefined
          ? Boolean(incoming.enabledAdminGroup)
          : defEv.enabledAdminGroup,
      enabledDai:
        incoming?.enabledDai !== undefined ? Boolean(incoming.enabledDai) : defEv.enabledDai,
      enabledDaiEmail:
        incoming?.enabledDaiEmail !== undefined
          ? Boolean(incoming.enabledDaiEmail)
          : defEv.enabledDaiEmail !== false,
      enabledDaiApp:
        incoming?.enabledDaiApp !== undefined
          ? Boolean(incoming.enabledDaiApp)
          : defEv.enabledDaiApp !== false,
      templateAdminGroup: incoming?.templateAdminGroup || defEv.templateAdminGroup,
      templateDai: incoming?.templateDai || defEv.templateDai,
    };
  }

  const rawRem = raw?.kinerjaReminder;
  const mergedReminder: WaKinerjaReminderConfig = {
    enabled: Boolean(rawRem?.enabled),
    startDay: Math.max(1, Math.min(28, Number(rawRem?.startDay ?? 1) || 1)),
    endDay: Math.max(1, Math.min(31, Number(rawRem?.endDay ?? 5) || 5)),
    sendHours:
      Array.isArray(rawRem?.sendHours) && rawRem.sendHours.length > 0
        ? rawRem.sendHours
        : ['08:00', '16:00'],
    targetPeriodMode: rawRem?.targetPeriodMode === 'current_month' ? 'current_month' : 'prev_month',
    targetGroups: Array.isArray(rawRem?.targetGroups) ? rawRem.targetGroups : [],
    includeSubmittedNames: rawRem?.includeSubmittedNames !== false,
    includeNotSubmittedNames: rawRem?.includeNotSubmittedNames !== false,
    includeRejectedNames: rawRem?.includeRejectedNames !== false,
    template: rawRem?.template || DEFAULT_REMINDER_TEMPLATE,
    lastSentLog: rawRem?.lastSentLog || {},
  };

  return {
    enabledAdminGroup:
      raw?.enabledAdminGroup !== undefined ? Boolean(raw.enabledAdminGroup) : true,
    enabledDai: raw?.enabledDai !== undefined ? Boolean(raw.enabledDai) : true,
    enabledDaiEmail: raw?.enabledDaiEmail !== undefined ? Boolean(raw.enabledDaiEmail) : true,
    enabledDaiApp: raw?.enabledDaiApp !== undefined ? Boolean(raw.enabledDaiApp) : true,
    adminGroupJid: String(raw?.adminGroupJid || '').trim(),
    adminGroupName: String(raw?.adminGroupName || '').trim(),
    samePersonDelaySec: Math.max(5, Number(raw?.samePersonDelaySec ?? 60) || 60),
    crossUserDelaySec: Math.max(5, Number(raw?.crossUserDelaySec ?? 120) || 120),
    otpCooldownSec: Math.max(15, Number(raw?.otpCooldownSec ?? 60) || 60),
    otpMaxPerWindow: Math.max(1, Number(raw?.otpMaxPerWindow ?? 3) || 3),
    otpWindowMinutes: Math.max(5, Number(raw?.otpWindowMinutes ?? 15) || 15),
    events: mergedEvents,
    kinerjaReminder: mergedReminder,
    updatedAt: raw?.updatedAt || '',
    updatedBy: raw?.updatedBy || '',
  };
}

export function buildSampleNotifVars(eventKey: WaNotifEventKey): Record<string, string> {
  const vars: Record<string, string> = {};
  for (const ph of WA_NOTIF_PLACEHOLDERS) {
    const cleanKey = ph.token.replace(/^\{|\}$/g, '');
    vars[cleanKey] = ph.sample;
  }
  const meta = WA_NOTIF_EVENT_META.find((m) => m.key === eventKey);
  if (meta?.sampleOverrides) {
    Object.assign(vars, meta.sampleOverrides);
  }
  return vars;
}

export function interpolateClientNotifTemplate(
  template: string,
  vars: Record<string, string | number>
): string {
  return String(template || '').replace(/\{([a-z0-9_]+)\}/gi, (_, key: string) => {
    const k = key.toLowerCase();
    return vars[k] !== undefined && vars[k] !== '' ? String(vars[k]) : `{${key}}`;
  });
}
