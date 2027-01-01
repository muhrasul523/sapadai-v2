import type {
  WaKinerjaReminderConfig,
  WaLinkPreviewConfig,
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
    | 'Rekap Reminder'
    | 'Periode & Waktu'
    | 'Countdown'
    | 'Rekap Grup'
    | 'Personal (Email/App)';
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
      pelaku_nama: 'Ustaz Ahmad Verifikator',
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
  { token: '{nama_dai}', label: 'Nama Lengkap Dai', category: 'Identitas Dai', description: 'Nama lengkap Dai/Daiyah terkait aktivitas (otomatis diawali Ustaz/USTAZ)', sample: 'Ustaz Abdullah Al-Makassari' },
  { token: '{id_dai}', label: 'ID Dai', category: 'Identitas Dai', description: 'Nomor induk/ID Dai di SAPADAI', sample: 'DUWD-2023-014' },
  { token: '{wa_dai}', label: 'Nomor WA Dai', category: 'Identitas Dai', description: 'Nomor WhatsApp terdaftar Dai (format 628...)', sample: '6281234567890' },
  { token: '{email_dai}', label: 'Email Dai', category: 'Identitas Dai', description: 'Alamat email terdaftar Dai', sample: 'abdullah@contoh.id' },
  { token: '{gender}', label: 'Kategori Dai/Daiyah', category: 'Identitas Dai', description: 'Dai (Ikhwan) atau Daiyah (Akhwat)', sample: 'Dai' },
  { token: '{status_keaktifan}', label: 'Status Keaktifan', category: 'Identitas Dai', description: 'Aktif / Cuti / Tidak Aktif / Tugas Belajar', sample: 'Aktif' },
  { token: '{kelompok}', label: 'Nama Kelompok', category: 'Identitas Dai', description: 'Nama kelompok pembinaan Dai', sample: 'Kelompok Sul-Sel 1' },
  { token: '{alumni}', label: 'Almamater / Alumni', category: 'Identitas Dai', description: 'Almamater pendidikan Dai', sample: 'STIBA Makassar' },
  { token: '{tahun_diutus}', label: 'Tahun Diutus', category: 'Identitas Dai', description: 'Tahun mulai pengutusan Dai', sample: '2023' },
  { token: '{marhalah}', label: 'Marhalah Tarbiyah', category: 'Identitas Dai', description: 'Tingkat marhalah Dai', sample: 'Takwiniyah' },
  { token: '{nama_pimpinan}', label: 'Nama Pimpinan Unit', category: 'Identitas Dai', description: 'Nama pimpinan di lokasi penempatan', sample: 'Ustaz Muhammad Yusuf' },

  // Wilayah & Penempatan
  { token: '{unit}', label: 'Unit Penempatan', category: 'Wilayah & Penempatan', description: 'DPD / DPW / Pondok / Unit tugas Dai', sample: 'DPD WI Gowa' },
  { token: '{provinsi}', label: 'Provinsi Penempatan', category: 'Wilayah & Penempatan', description: 'Provinsi lokasi penugasan', sample: 'Sulawesi Selatan' },
  { token: '{kabupaten}', label: 'Kabupaten / Kota', category: 'Wilayah & Penempatan', description: 'Kabupaten/Kota penugasan', sample: 'Kab. Gowa' },
  { token: '{kecamatan}', label: 'Kecamatan', category: 'Wilayah & Penempatan', description: 'Kecamatan penugasan', sample: 'Somba Opu' },
  { token: '{sk_penempatan}', label: 'Nomor SK Penempatan', category: 'Wilayah & Penempatan', description: 'Nomor SK penugasan/mutasi terbaru', sample: 'SK-DUWD/2026/045' },

  // Aktivitas & Pelaku
  { token: '{pelaku_nama}', label: 'Nama Pelaku Aksi', category: 'Aktivitas & Pelaku', description: 'Nama pengguna/admin yang melakukan penginputan', sample: 'Ustaz Abdullah Al-Makassari' },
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
  { token: '{bulan}', label: 'Periode Laporan', category: 'Periode & Waktu', description: 'Bulan & tahun laporan kinerja (mis. November 2026)', sample: 'November 2026' },
  { token: '{bulan_kapital}', label: 'Periode Kapital', category: 'Periode & Waktu', description: 'Bulan & tahun huruf besar semua (mis. NOVEMBER 2026)', sample: 'NOVEMBER 2026' },
  { token: '{hari_tanggal_contoh}', label: 'Hari & Tanggal Contoh', category: 'Periode & Waktu', description: 'Contoh hari & tanggal pengisian (mis. Selasa, 1 Desember 2026)', sample: 'Selasa, 1 Desember 2026' },
  { token: '{tgl_buka}', label: 'Tanggal Buka Input', category: 'Periode & Waktu', description: 'Tanggal mulai pengisian laporan (default 1)', sample: '1' },
  { token: '{tgl_tutup}', label: 'Tanggal Tutup Input', category: 'Periode & Waktu', description: 'Tanggal akhir pengisian laporan (default 5)', sample: '5' },
  { token: '{sisa_hari}', label: 'Sisa Hari', category: 'Countdown', description: 'Angka sisa hari menuju batas tutup laporan', sample: '2' },
  { token: '{sisa_jam}', label: 'Sisa Jam', category: 'Countdown', description: 'Angka sisa jam menuju batas tutup laporan', sample: '14' },
  { token: '{sisa_menit}', label: 'Sisa Menit', category: 'Countdown', description: 'Angka sisa menit menuju batas tutup laporan', sample: '35' },
  { token: '{sisa_waktu}', label: 'Teks Sisa Waktu Lengkap', category: 'Countdown', description: 'Format lengkap: X hari, Y jam, Z menit', sample: '2 hari, 14 jam, 35 menit' },
  { token: '{nama_grup}', label: 'Nama Grup Tujuan', category: 'Rekap Grup', description: 'Nama grup WhatsApp kelompok tujuan', sample: 'DAI UTUSAN DPP WI — KELOMPOK A' },
  { token: '{kelompok}', label: 'Nama Kelompok', category: 'Rekap Grup', description: 'Filter kelompok grup tujuan', sample: 'Kelompok A' },
  { token: '{total_dai}', label: 'Total Dai Aktif', category: 'Rekap Grup', description: 'Jumlah seluruh Dai aktif pada kelompok grup tersebut', sample: '85' },
  { token: '{jml_sudah}', label: 'Total Sudah Masuk', category: 'Rekap Grup', description: 'Jumlah Dai yang sudah mengirim laporan (Diterima + Menunggu)', sample: '62' },
  { token: '{jml_diterima}', label: 'Jumlah Diterima', category: 'Rekap Grup', description: 'Jumlah laporan yang sudah diverifikasi Diterima', sample: '48' },
  { token: '{jml_menunggu}', label: 'Jumlah Menunggu Verifikasi', category: 'Rekap Grup', description: 'Jumlah laporan masuk yang menunggu verifikasi', sample: '14' },
  { token: '{jml_belum}', label: 'Jumlah Belum Masuk', category: 'Rekap Grup', description: 'Jumlah Dai aktif yang belum mengirim laporan', sample: '20' },
  { token: '{jml_ditolak}', label: 'Jumlah Ditolak / Revisi', category: 'Rekap Grup', description: 'Jumlah laporan berstatus ditolak/perlu revisi', sample: '3' },
  { token: '{persen_sudah}', label: 'Persentase Kepatuhan (%)', category: 'Rekap Grup', description: 'Angka persentase sudah masuk tanpa simbol %', sample: '73' },
  { token: '{rincian_semua}', label: 'Rincian Gabungan Semua Status (Per Provinsi)', category: 'Rekap Grup', description: '1 daftar per Provinsi (urut Kode Wilayah 11–96, Lainnya paling bawah) berisi ikon status (✅ 🟡 ⚠️ ⏳) & nama urut A-Z', sample: '📍 *Aceh (3)*\n⚠️ USTAZ ABDURROSYID\n⏳ USTAZ ARDIANSYAH\n✅ USTAZ ASNADI' },
  { token: '{rincian_belum}', label: 'Rincian Belum Masuk (Per Provinsi)', category: 'Rekap Grup', description: 'Daftar Dai belum masuk dikelompokkan per Provinsi (urut Kode Wilayah) & nama A-Z', sample: '📍 *Sulawesi Selatan (2)*\n1. Ustaz Ahmad\n2. Ustaz Abdullah' },
  { token: '{rincian_menunggu}', label: 'Rincian Menunggu Verifikasi (Per Provinsi)', category: 'Rekap Grup', description: 'Daftar Dai menunggu verifikasi per Provinsi (urut Kode Wilayah) & nama A-Z', sample: '📍 *Jawa Barat (1)*\n1. Ustaz Fulan' },
  { token: '{rincian_ditolak}', label: 'Rincian Ditolak / Revisi (Per Provinsi)', category: 'Rekap Grup', description: 'Daftar Dai ditolak/revisi per Provinsi (urut Kode Wilayah) & nama A-Z', sample: '📍 *Riau (1)*\n1. Ustaz Fulan' },
  { token: '{rincian_diterima}', label: 'Rincian Diterima (Per Provinsi)', category: 'Rekap Grup', description: 'Daftar Dai diterima per Provinsi (urut Kode Wilayah) & nama A-Z', sample: '📍 *Aceh (1)*\n1. Ustaz Fulan' },
  { token: '{nama_dai}', label: 'Nama Dai (Personal)', category: 'Personal (Email/App)', description: 'Nama lengkap Dai penerima pengingat personal (otomatis diawali Ustaz/USTAZ)', sample: 'Ustaz Ahmad bin Muhammad' },
  { token: '{id_dai}', label: 'ID Dai (Personal)', category: 'Personal (Email/App)', description: 'ID Dai SAPADAI penerima pengingat personal', sample: 'SDI140420260101' },
  { token: '{status_laporan}', label: 'Status Laporan Dai', category: 'Personal (Email/App)', description: 'Status laporan Dai (Belum Masuk / Ditolak)', sample: 'Belum Masuk' },
  { token: '{catatan_tolak}', label: 'Catatan Revisi / Penolakan', category: 'Personal (Email/App)', description: 'Alasan penolakan dari verifikator jika status Ditolak', sample: 'Mohon lengkapi dokumentasi halaqah.' },
  { token: '{tanggal}', label: 'Tanggal Kirim', category: 'Periode & Waktu', description: 'Tanggal pengiriman (dd-MM-yyyy)', sample: '03-12-2026' },
  { token: '{jam}', label: 'Jam Kirim (WITA)', category: 'Periode & Waktu', description: 'Jam pengiriman (HH:mm)', sample: '08:00' },
  { token: '{waktu_wita}', label: 'Timestamp WITA', category: 'Periode & Waktu', description: 'Tanggal & jam lengkap WITA', sample: '03-12-2026 08:00:05 WITA' },
  { token: '{tahun}', label: 'Tahun', category: 'Periode & Waktu', description: 'Tahun 4 digit', sample: '2026' },
  { token: '{nama_aplikasi}', label: 'Nama Aplikasi', category: 'Periode & Waktu', description: 'Nama aplikasi (SAPADAI)', sample: 'SAPADAI' },
  { token: '{link_aplikasi}', label: 'Link Portal SAPADAI', category: 'Periode & Waktu', description: 'URL portal SAPADAI (dapat diubah di pengaturan)', sample: 'https://s.wahdah.or.id/sapadai' },
];

export const DEFAULT_PREOPEN_FORMAT_LAPORAN =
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
  '*FORMAT LAPORAN DAI VIA WA* ⬆️⬆️';

export const DEFAULT_PREOPEN_FORMAT_PERSETUJUAN =
  '*FORMAT PERSETUJUAN OLEH PIMPINAN TEMPAT TUGAS* ⬇️⬇️\n\n' +
  '🌍 *PERSETUJUAN PIMPINAN TEMPAT TUGAS*\n\n' +
  'Hari ini, *{hari_tanggal_contoh}*\n\n' +
  'Saya, *Fulan bin Fulan* selaku *Ketua DPD Wahdah Islamiyah Makassar* telah membaca dengan seksama dan menyetujui laporan dai atas nama *Fulan bin Fulan*.\n\n' +
  'Dengan catatan sebagai berikut:\n' +
  '1. .....\n' +
  '2. .....\n' +
  '3. .....\n\n' +
  '_Jazakumullahu khairan_';

export const DEFAULT_PREOPEN_ARAHAN_UMUM =
  '> *PENGISIAN LAPORAN KINERJA DAI UTUSAN WAHDAH ISLAMIYAH*\n\n' +
  '*LAPORAN, KARYA UNGGULAN, PERIZINAN DAN HAL PENTING LAINNYA DAPAT DIAKSES PADA LINK BERIKUT*\n' +
  '{link_aplikasi}\n\n' +
  '• Pengisian laporan hanya dibuka pada tanggal {tgl_buka}–{tgl_tutup} setiap bulan\n' +
  '• Tidak ada tambahan waktu pengisian laporan\n' +
  '• Jika terdapat kendala, maka segera hubungi Lajnah Dai DPP WI\n\n' +
  '🙏🏻\n' +
  '*Lajnah Dai DPP WI*';

export const DEFAULT_COUNTDOWN_OPEN_TEMPLATE =
  '🟢 *[DIBUKA · PENGISIAN LAPORAN KINERJA {bulan_kapital}]*\n\n' +
  'Alhamdulillah, pengisian *Laporan Kinerja Dai* periode *{bulan}* telah resmi *DIBUKA* mulai hari ini tanggal {tgl_buka} pukul 00:00 WITA hingga tanggal {tgl_tutup} pukul 23:59:59 WITA.\n\n' +
  '⏳ Sisa waktu pengisian: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n\n' +
  'Silakan segera input laporan melalui portal SAPADAI:\n' +
  '{link_aplikasi}\n\n' +
  '_Jazakumullahu khairan · Lajnah Dai DPP WI_';

export const DEFAULT_COUNTDOWN_REMINDER_TEMPLATE =
  '⏰ *[PENGINGAT WAKTU · LAPORAN KINERJA {bulan_kapital}]*\n\n' +
  'Mengingatkan kembali kepada seluruh Dai/Daiyah di *{nama_grup}* bahwa batas akhir pengisian *Laporan Kinerja* periode *{bulan}* tersisa:\n\n' +
  '⏳ *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
  '_(Ditutup otomatis pada tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
  'Bagi yang belum mengisi atau laporannya masih perlu revisi, mohon segera melengkapi melalui:\n' +
  '{link_aplikasi}\n\n' +
  '_Lajnah Dai DPP WI · {nama_aplikasi}_';

export const DEFAULT_COUNTDOWN_CLOSE_TEMPLATE =
  '🔒 *[DITUTUP · PENGISIAN LAPORAN KINERJA {bulan_kapital}]*\n\n' +
  'Waktu pengisian *Laporan Kinerja Dai* periode *{bulan}* telah resmi *DITUTUP* pada tanggal {tgl_tutup} pukul 23:59:59 WITA.\n\n' +
  'Jazakumullahu khairan kepada seluruh Dai/Daiyah yang telah menunaikan pelaporan tepat waktu. Semoga Allah memberkahi setiap amal dakwah kita.\n\n' +
  '_Lajnah Dai DPP WI · {nama_aplikasi}_';

export const DEFAULT_PERSONAL_SUBJECT =
  'Pengingat Laporan Kinerja {bulan} — Sisa {sisa_hari} Hari {sisa_jam} Jam ({status_laporan})';

export const DEFAULT_PERSONAL_MESSAGE =
  'Yth. *{nama_dai}* ({id_dai}),\n\n' +
  'Kami mengingatkan bahwa *Laporan Kinerja* Anda untuk periode *{bulan}* tercatat masih berstatus *{status_laporan}*.\n\n' +
  '⏳ Sisa waktu pengisian laporan: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
  '_(Batas akhir tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
  'Mohon berkenan segera mengisi dan mengirimkan laporan melalui portal SAPADAI:\n' +
  '{link_aplikasi}\n\n' +
  'Jazakumullahu khairan atas amanah dan kerja samanya.\n' +
  '_Lajnah Dai DPP WI · {nama_aplikasi}_';

export const DEFAULT_PERSONAL_REJECTED_MESSAGE =
  'Yth. *{nama_dai}* ({id_dai}),\n\n' +
  'Laporan Kinerja Anda untuk periode *{bulan}* berstatus *DITOLAK / PERLU REVISI*.\n' +
  '📝 Catatan Verifikator: _{catatan_tolak}_\n\n' +
  '⏳ Sisa waktu perbaikan sebelum penutupan: *{sisa_hari} hari, {sisa_jam} jam, {sisa_menit} menit*\n' +
  '_(Batas akhir tanggal {tgl_tutup} pukul 23:59:59 WITA)_\n\n' +
  'Mohon segera memperbaiki dan mengirim ulang laporan melalui portal SAPADAI:\n' +
  '{link_aplikasi}\n\n' +
  'Jazakumullahu khairan.\n' +
  '_Lajnah Dai DPP WI · {nama_aplikasi}_';

export const DEFAULT_REMINDER_TEMPLATE =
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
  '_Lajnah Dai DPP WI · {nama_aplikasi}_';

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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
      'Yth. *{nama_dai}*,\n\n' +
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
  dailyRecapEnabled: true,
  dailyRecapGroupDelayMinutes: 2,
  includeSubmittedNames: true,
  includeApprovedNames: true,
  includePendingNames: true,
  includeNotSubmittedNames: true,
  includeRejectedNames: true,
  groupByProvinceCode: true,
  appShortLink: 'https://s.wahdah.or.id/sapadai',
  template: DEFAULT_REMINDER_TEMPLATE,
  preOpen: {
    enabled: true,
    hoursBeforeOpen: 6,
    manualSendHour: '18:00',
    groupDelayMinutes: 5,
    messageStepDelaySec: 8,
    sendFormatLaporan: true,
    templateFormatLaporan: DEFAULT_PREOPEN_FORMAT_LAPORAN,
    sendFormatPersetujuan: true,
    templateFormatPersetujuan: DEFAULT_PREOPEN_FORMAT_PERSETUJUAN,
    sendArahanUmum: true,
    templateArahanUmum: DEFAULT_PREOPEN_ARAHAN_UMUM,
  },
  countdown: {
    enabled: true,
    openDay: 1,
    openTime: '00:00',
    closeDay: 5,
    closeTime: '23:59',
    groupDelayMinutes: 2,
    enableOpenNotif: true,
    templateOpen: DEFAULT_COUNTDOWN_OPEN_TEMPLATE,
    enableDailyCountdown: true,
    dailySendHours: ['08:00'],
    enableLastDayInterval: true,
    lastDayIntervalHours: 6,
    lastDaySendHours: ['00:00', '06:00', '12:00', '18:00'],
    templateCountdown: DEFAULT_COUNTDOWN_REMINDER_TEMPLATE,
    enableCloseNotif: true,
    templateClose: DEFAULT_COUNTDOWN_CLOSE_TEMPLATE,
  },
  personal: {
    enabled: true,
    sendEmail: true,
    sendApp: true,
    sendWaJapri: false,
    onlyNotSubmittedOrRejected: true,
    followCountdownSchedule: true,
    includeOpenNotif: true,
    subjectTemplate: DEFAULT_PERSONAL_SUBJECT,
    messageTemplate: DEFAULT_PERSONAL_MESSAGE,
    rejectedMessageTemplate: DEFAULT_PERSONAL_REJECTED_MESSAGE,
  },
  lastSentLog: {},
};

export const DEFAULT_LINK_PREVIEW_CONFIG: WaLinkPreviewConfig = {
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
  description:
    'Akses cepat pelaporan kinerja bulanan, rincian kafalah, status verifikasi, dan layanan resmi Dai & Daiyah Utusan Wahdah Islamiyah.',
  ctaText: 'Buka Portal SAPADAI',
  footerText: 'sapadai.web.id · Wahdah Islamiyah',
  showLogo: true,
  showBadge: true,
  showSubtitle: true,
  showDescription: true,
  showCta: true,
  showFooter: true,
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
  linkPreview: DEFAULT_LINK_PREVIEW_CONFIG,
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
      templateAdminGroup: stripAssalamGreeting(incoming?.templateAdminGroup || defEv.templateAdminGroup),
      templateDai: stripAssalamGreeting(incoming?.templateDai || defEv.templateDai),
    };
  }

  const rawRem = raw?.kinerjaReminder;
  const defPre = DEFAULT_KINERJA_REMINDER_CONFIG.preOpen!;
  const defCd = DEFAULT_KINERJA_REMINDER_CONFIG.countdown!;
  const defPer = DEFAULT_KINERJA_REMINDER_CONFIG.personal!;
  const rawPre = rawRem?.preOpen;
  const rawCd = rawRem?.countdown;
  const rawPer = rawRem?.personal;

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
    dailyRecapEnabled: rawRem?.dailyRecapEnabled !== false,
    dailyRecapGroupDelayMinutes: Math.max(
      0,
      Math.min(60, Number(rawRem?.dailyRecapGroupDelayMinutes ?? 2))
    ),
    includeSubmittedNames: rawRem?.includeSubmittedNames !== false,
    includeApprovedNames:
      rawRem?.includeApprovedNames !== undefined
        ? Boolean(rawRem.includeApprovedNames)
        : rawRem?.includeSubmittedNames !== false,
    includePendingNames: rawRem?.includePendingNames !== false,
    includeNotSubmittedNames: rawRem?.includeNotSubmittedNames !== false,
    includeRejectedNames: rawRem?.includeRejectedNames !== false,
    groupByProvinceCode: rawRem?.groupByProvinceCode !== false,
    appShortLink: String(rawRem?.appShortLink || 'https://s.wahdah.or.id/sapadai').trim(),
    template: stripAssalamGreeting((() => {
      const incomingTpl = String(rawRem?.template || '');
      if (!incomingTpl.trim()) return DEFAULT_REMINDER_TEMPLATE;
      if (!incomingTpl.includes('{rincian_semua}')) {
        const isLegacyV1Split =
          incomingTpl.includes('{daftar_sudah}') && incomingTpl.includes('{daftar_belum}');
        const isLegacyV2Split =
          incomingTpl.includes('{rincian_belum}') && incomingTpl.includes('{rincian_diterima}');
        if (isLegacyV1Split || isLegacyV2Split) {
          return DEFAULT_REMINDER_TEMPLATE;
        }
      }
      return incomingTpl;
    })()),
    preOpen: {
      enabled: rawPre?.enabled !== undefined ? Boolean(rawPre.enabled) : defPre.enabled,
      hoursBeforeOpen: Math.max(1, Math.min(48, Number(rawPre?.hoursBeforeOpen ?? defPre.hoursBeforeOpen) || 6)),
      manualSendHour: String(rawPre?.manualSendHour ?? defPre.manualSendHour ?? '18:00').trim(),
      groupDelayMinutes: Math.max(0, Math.min(60, Number(rawPre?.groupDelayMinutes ?? defPre.groupDelayMinutes))),
      messageStepDelaySec: Math.max(2, Math.min(120, Number(rawPre?.messageStepDelaySec ?? defPre.messageStepDelaySec) || 8)),
      sendFormatLaporan: rawPre?.sendFormatLaporan !== false,
      templateFormatLaporan: stripAssalamGreeting(rawPre?.templateFormatLaporan || defPre.templateFormatLaporan),
      sendFormatPersetujuan: rawPre?.sendFormatPersetujuan !== false,
      templateFormatPersetujuan: stripAssalamGreeting(rawPre?.templateFormatPersetujuan || defPre.templateFormatPersetujuan),
      sendArahanUmum: rawPre?.sendArahanUmum !== false,
      templateArahanUmum: stripAssalamGreeting(rawPre?.templateArahanUmum || defPre.templateArahanUmum),
    },
    countdown: {
      enabled: rawCd?.enabled !== undefined ? Boolean(rawCd.enabled) : defCd.enabled,
      openDay: Math.max(1, Math.min(28, Number(rawCd?.openDay ?? rawRem?.startDay ?? defCd.openDay) || 1)),
      openTime: String(rawCd?.openTime || defCd.openTime).trim(),
      closeDay: Math.max(1, Math.min(31, Number(rawCd?.closeDay ?? rawRem?.endDay ?? defCd.closeDay) || 5)),
      closeTime: String(rawCd?.closeTime || defCd.closeTime).trim(),
      groupDelayMinutes: Math.max(0, Math.min(60, Number(rawCd?.groupDelayMinutes ?? defCd.groupDelayMinutes))),
      enableOpenNotif: rawCd?.enableOpenNotif !== false,
      templateOpen: stripAssalamGreeting(rawCd?.templateOpen || defCd.templateOpen),
      enableDailyCountdown: rawCd?.enableDailyCountdown !== false,
      dailySendHours:
        Array.isArray(rawCd?.dailySendHours) && rawCd.dailySendHours.length > 0
          ? rawCd.dailySendHours
          : defCd.dailySendHours,
      enableLastDayInterval: rawCd?.enableLastDayInterval !== false,
      lastDayIntervalHours: Math.max(1, Math.min(12, Number(rawCd?.lastDayIntervalHours ?? defCd.lastDayIntervalHours) || 6)),
      lastDaySendHours:
        Array.isArray(rawCd?.lastDaySendHours) && rawCd.lastDaySendHours.length > 0
          ? rawCd.lastDaySendHours
          : defCd.lastDaySendHours,
      templateCountdown: stripAssalamGreeting(rawCd?.templateCountdown || defCd.templateCountdown),
      enableCloseNotif: rawCd?.enableCloseNotif !== false,
      templateClose: stripAssalamGreeting(rawCd?.templateClose || defCd.templateClose),
    },
    personal: {
      enabled: rawPer?.enabled !== undefined ? Boolean(rawPer.enabled) : defPer.enabled,
      sendEmail: rawPer?.sendEmail !== false,
      sendApp: rawPer?.sendApp !== false,
      sendWaJapri: rawPer?.sendWaJapri === true,
      onlyNotSubmittedOrRejected: rawPer?.onlyNotSubmittedOrRejected !== false,
      followCountdownSchedule: rawPer?.followCountdownSchedule !== false,
      includeOpenNotif: rawPer?.includeOpenNotif !== false,
      subjectTemplate: rawPer?.subjectTemplate || defPer.subjectTemplate,
      messageTemplate: stripAssalamGreeting(rawPer?.messageTemplate || defPer.messageTemplate),
      rejectedMessageTemplate: stripAssalamGreeting(rawPer?.rejectedMessageTemplate || defPer.rejectedMessageTemplate),
    },
    lastSentLog: rawRem?.lastSentLog || {},
  };

  const rawLp = raw?.linkPreview;
  const frameSize =
    rawLp?.frameSize === 'compact' ||
    rawLp?.frameSize === 'standard' ||
    rawLp?.frameSize === 'wide_16_9' ||
    rawLp?.frameSize === 'square' ||
    rawLp?.frameSize === 'custom'
      ? rawLp.frameSize
      : DEFAULT_LINK_PREVIEW_CONFIG.frameSize;
  const waRenderMode =
    rawLp?.waRenderMode === 'native_og' ||
    rawLp?.waRenderMode === 'rich_banner_image' ||
    rawLp?.waRenderMode === 'auto'
      ? rawLp.waRenderMode
      : DEFAULT_LINK_PREVIEW_CONFIG.waRenderMode;
  const cornerStyle =
    rawLp?.cornerStyle === 'rounded' ||
    rawLp?.cornerStyle === 'pill_soft' ||
    rawLp?.cornerStyle === 'sharp'
      ? rawLp.cornerStyle
      : DEFAULT_LINK_PREVIEW_CONFIG.cornerStyle;

  const mergedLinkPreview: WaLinkPreviewConfig = {
    enabled: rawLp?.enabled !== undefined ? Boolean(rawLp.enabled) : true,
    enableWaJapri: rawLp?.enableWaJapri !== undefined ? Boolean(rawLp.enableWaJapri) : true,
    enableWaGroup: rawLp?.enableWaGroup !== undefined ? Boolean(rawLp.enableWaGroup) : true,
    enableEmail: rawLp?.enableEmail !== undefined ? Boolean(rawLp.enableEmail) : true,
    waRenderMode,
    largeThumbnail: rawLp?.largeThumbnail !== undefined ? Boolean(rawLp.largeThumbnail) : true,
    frameSize,
    frameWidth: Math.max(400, Math.min(2400, Number(rawLp?.frameWidth ?? DEFAULT_LINK_PREVIEW_CONFIG.frameWidth) || 1200)),
    frameHeight: Math.max(300, Math.min(2400, Number(rawLp?.frameHeight ?? DEFAULT_LINK_PREVIEW_CONFIG.frameHeight) || 630)),
    cornerStyle,
    themeId: String(rawLp?.themeId || DEFAULT_LINK_PREVIEW_CONFIG.themeId).trim(),
    customBgStart: String(rawLp?.customBgStart || DEFAULT_LINK_PREVIEW_CONFIG.customBgStart || '#014f45').trim(),
    customBgEnd: String(rawLp?.customBgEnd || DEFAULT_LINK_PREVIEW_CONFIG.customBgEnd || '#086575').trim(),
    customAccentColor: String(rawLp?.customAccentColor || DEFAULT_LINK_PREVIEW_CONFIG.customAccentColor || '#ebba06').trim(),
    defaultUrl: String(rawLp?.defaultUrl || DEFAULT_LINK_PREVIEW_CONFIG.defaultUrl).trim(),
    imageUrl: String(rawLp?.imageUrl ?? DEFAULT_LINK_PREVIEW_CONFIG.imageUrl).trim(),
    imageFileId: String(rawLp?.imageFileId || '').trim(),
    badgeText: String(rawLp?.badgeText ?? DEFAULT_LINK_PREVIEW_CONFIG.badgeText),
    title: String(rawLp?.title ?? DEFAULT_LINK_PREVIEW_CONFIG.title),
    subtitle: String(rawLp?.subtitle ?? DEFAULT_LINK_PREVIEW_CONFIG.subtitle),
    description: String(rawLp?.description ?? DEFAULT_LINK_PREVIEW_CONFIG.description),
    ctaText: String(rawLp?.ctaText ?? DEFAULT_LINK_PREVIEW_CONFIG.ctaText),
    footerText: String(rawLp?.footerText ?? DEFAULT_LINK_PREVIEW_CONFIG.footerText),
    showLogo: rawLp?.showLogo !== undefined ? Boolean(rawLp.showLogo) : true,
    showBadge: rawLp?.showBadge !== undefined ? Boolean(rawLp.showBadge) : true,
    showSubtitle: rawLp?.showSubtitle !== undefined ? Boolean(rawLp.showSubtitle) : true,
    showDescription: rawLp?.showDescription !== undefined ? Boolean(rawLp.showDescription) : true,
    showCta: rawLp?.showCta !== undefined ? Boolean(rawLp.showCta) : true,
    showFooter: rawLp?.showFooter !== undefined ? Boolean(rawLp.showFooter) : true,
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
    linkPreview: mergedLinkPreview,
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

export function formatNotifNameWithUstaz(
  rawName: string,
  gender?: string,
  forceUpper?: boolean
): string {
  const name = String(rawName || '').trim();
  if (!name || name === '-') return name || '-';
  if (
    /^(sistem|system|super\s*admin|admin(\s|$)|operator|otomatis|ketua\s+(dpw|dpd|lajnah)|sekretaris\s+(dpw|dpd|lajnah))/i.test(
      name
    )
  ) {
    return name;
  }
  const hasFemaleTitle = /^(ustadzah|ustazah|usth\.?)\s+/i.test(name);
  const stripped = name.replace(/^(ustadzah|ustazah|ustadz|ustaz|usth\.?|ust\.?)\s+/i, '').trim();
  if (!stripped) return name;
  const gStr = String(gender || '').trim().toUpperCase();
  const isFemale =
    hasFemaleTitle ||
    gStr === 'P' ||
    gStr === 'DAIYAH' ||
    gStr === 'PEREMPUAN' ||
    gStr === 'AKHWAT';
  const lettersOnly = stripped.replace(/[^A-Za-z]/g, '');
  const isAllCaps = Boolean(lettersOnly) && lettersOnly === lettersOnly.toUpperCase();
  const useUpper = Boolean(forceUpper) || isAllCaps;
  const title = isFemale ? (useUpper ? 'USTAZAH' : 'Ustazah') : useUpper ? 'USTAZ' : 'Ustaz';
  return `${title} ${stripped}`;
}

export function stripAssalamGreeting(text: string): string {
  const raw = String(text || '');
  if (!raw) return raw;
  const lines = raw.replace(/\r\n/g, '\n').split('\n');
  const out: string[] = [];
  const greetRe =
    /^\s*assalamu['’`]?alaikum(?:\s+warahmatullahi(?:\s+wabarakatuh)?)?[\s,.:!–-]*\s*/i;
  for (const ln of lines) {
    if (greetRe.test(ln)) {
      const rest = ln.replace(greetRe, '').trim();
      if (!rest) continue;
      out.push(/^yth\./i.test(rest) ? rest : `Yth. ${rest}`);
    } else {
      out.push(ln);
    }
  }
  return out.join('\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
}

export function interpolateClientNotifTemplate(
  template: string,
  vars: Record<string, string | number>
): string {
  return stripAssalamGreeting(String(template || '')).replace(
    /\{([a-z0-9_]+)\}/gi,
    (_, key: string) => {
      const k = key.toLowerCase();
      return vars[k] !== undefined && vars[k] !== '' ? String(vars[k]) : `{${key}}`;
    }
  );
}
