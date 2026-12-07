export interface SheetSchemaRef {
  sheetName: string;
  category: 'Master Dai & Penempatan' | 'Administrasi & Layanan';
  purpose: string;
  headers: string[];
}

export const GOOGLE_SHEETS_SCHEMA_REFERENCE: SheetSchemaRef[] = [
  {
    sheetName: 'Penempatan',
    category: 'Master Dai & Penempatan',
    purpose: 'Database utama daftar Dai/Daiyah & penempatan aktif (ramping tanpa kolom WA/TahunAngkatan/AsalAlumni).',
    headers: [
      'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit', 'ID_Wilayah',
      'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
      'SK_Penempatan', 'TanggalMutasi', 'LastUpdate',
    ],
  },
  {
    sheetName: 'Riwayat',
    category: 'Master Dai & Penempatan',
    purpose: 'Log historis setiap SK & mutasi penempatan Dai/Daiyah.',
    headers: [
      'ID_Riwayat', 'ID_Dai', 'Nama', 'Gender', 'Status', 'ID_Penempatan', 'Unit',
      'ID_Wilayah', 'Pulau', 'Provinsi', 'Kabupaten', 'Kecamatan', 'Kelurahan',
      'SK_Penempatan', 'TanggalMutasi',
    ],
  },
  {
    sheetName: 'Unit',
    category: 'Master Dai & Penempatan',
    purpose: 'Master 17 kode & nama unit penempatan resmi (DPW, DPD, DPC, DPR, STIBA, Lajnah Dai, dll.).',
    headers: ['Kode', 'Unit'],
  },
  {
    sheetName: 'Users',
    category: 'Master Dai & Penempatan',
    purpose: 'Akun login, multi-role, WA notifikasi, email, & profil biodata (terhubung lewat ID_Dai).',
    headers: [
      'id', 'namaLengkap', 'role', 'roles', 'gender', 'whatsapp', 'email',
      'akunTerverifikasi', 'passwordUpdatedAt', 'kategoriWilayah', 'linkSKDrive', 'profilJson',
    ],
  },
  {
    sheetName: 'LaporanKinerja',
    category: 'Administrasi & Layanan',
    purpose: 'Laporan kinerja bulanan Dai/Daiyah, status verifikasi, nilai, & lampiran Drive.',
    headers: [
      'id', 'userId', 'namaPengirim', 'gender', 'wilayahPenempatan', 'periodeBulan',
      'tanggalKirim', 'status', 'nilaiKinerja', 'catatanVerifikator', 'verifikatorNama',
      'jumlahHalaqah', 'jumlahBinaanAktif', 'jumlahKajianUmum', 'jumlahKhutbahAtauTaklim',
      'programSosial', 'ringkasanCapaian', 'kendalaLapangan', 'usulanProgram',
      'lampiranDriveUrl', 'customAnswersJson',
    ],
  },
  {
    sheetName: 'Kafalah',
    category: 'Administrasi & Layanan',
    purpose: 'Rekap bulanan nilai kinerja, komponen kafalah, potongan, & status penyaluran.',
    headers: [
      'id', 'userId', 'namaPenerima', 'gender', 'wilayahPenempatan', 'periodeBulan',
      'nilaiKinerja', 'predikatKinerja', 'kafalahPokok', 'tunjanganWilayah',
      'tunjanganKinerja', 'potongan', 'totalDiterima', 'statusPenyaluran',
      'tanggalTransfer', 'catatan',
    ],
  },
  {
    sheetName: 'Perizinan',
    category: 'Administrasi & Layanan',
    purpose: 'Pengajuan izin & cuti beserta persetujuan Admin/Admin Muslimah.',
    headers: [
      'id', 'userId', 'namaPemohon', 'gender', 'wilayahPenempatan', 'jenisPengajuan',
      'tanggalMulai', 'tanggalSelesai', 'alasan', 'lampiranUrl', 'tanggalPengajuan',
      'status', 'catatanKeputusan', 'diputuskanOleh',
    ],
  },
  {
    sheetName: 'InformasiPublik',
    category: 'Administrasi & Layanan',
    purpose: 'Sheet gabungan Dokumen Resmi (tipe=DOKUMEN) & Narahubung Layanan (tipe=NARAHUBUNG).',
    headers: [
      'id', 'tipe', 'judulAtauNama', 'kategoriAtauJabatan', 'deskripsiAtauDivisi',
      'nomorAtauWa', 'visibilityAtauJam', 'fileUrlAtauCakupan', 'formatFile',
      'ukuranFile', 'updatedAt', 'publikAtauPengunggah',
    ],
  },
];

export const GAS_CODE_GS_TEMPLATE = ``;
