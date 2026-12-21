import type { SpouseProfileItem, UserAccount } from '../types/sapadai';
import { normalizeWhatsApp } from './formatters';

export const ALUMNI_OPTIONS = [
  'IAI STIBA Makassar',
  'Sekolah Dai Pusat',
  'Sekolah Dai Wilayah',
  'Alumnus Luar Negeri',
  'Kampus',
  'Halakah Tarbiyah',
] as const;

export const PENDIDIKAN_OPTIONS = [
  'TK',
  'SD',
  'SMP',
  'SMA',
  'D1',
  'D2',
  'D3',
  'D4',
  'S1',
  'S2',
  'S3',
] as const;

export const BPJS_OPTIONS = [
  'PBI (Penerima Bantuan Iuran)',
  'PPU (Pekerja Penerima Upah)',
  'PBPU (Pekerja Bukan Penerima Upah)',
  'BP (Bukan Pekerja)',
  'Belum punya',
  'Punya tapi tidak aktif',
] as const;

export const STATUS_PERNIKAHAN_OPTIONS = [
  'BELUM MENIKAH',
  'MENIKAH',
  'CERAI HIDUP',
  'CERAI MATI',
] as const;

export const MARHALAH_OPTIONS = [
  'Tarif 1',
  'Tarif 2',
  'Takwin 1',
  'Takwin 2',
  'Tanfiz 1',
  'Tanfiz 2',
] as const;

export const BANK_OPTIONS = [
  'BSI',
  'BNI',
  'BRI',
  'BSN',
  'BTN',
  'BCA',
  'MANDIRI',
  'MUAMALAT',
  'LAINNYA (input manual)',
] as const;

export const UPDATE_PROFIL_HEADERS: string[] = [
  'timestamp',
  'dai_id',
  'nama_lengkap_beserta_gelar',
  'nama_lengkap_tanpa_gelar',
  'nama_sesuai_ktp',
  'gelar_depan',
  'gelar_belakang',
  'nik',
  'email',
  'foto_ktp_url',
  'foto_wajah_url',
  'alumni',
  'tahun_diutus',
  'tanggal_tiba_tugas',
  'pendidikan_terakhir',
  'tempat_lahir',
  'tanggal_lahir',
  'domisili_prov_id',
  'domisili_prov',
  'domisili_kabkota_id',
  'domisili_kabkota',
  'domisili_kec_id',
  'domisili_kec',
  'domisili_desakel_id',
  'domisili_desakel',
  'asal_prov_id',
  'asal_prov',
  'asal_kabkota_id',
  'asal_kabkota',
  'asal_kec_id',
  'asal_kec',
  'asal_desakel_id',
  'asal_desakel',
  'jenis_bpjs',
  'nama_ayah_kandung',
  'nama_ibu_kandung',
  'status_pernikahan',
  'istri_1_nama',
  'istri_1_wa',
  'istri_1_nik',
  'istri_1_tgl_lahir',
  'istri_1_anak',
  'istri_2_nama',
  'istri_2_wa',
  'istri_2_nik',
  'istri_2_tgl_lahir',
  'istri_2_anak',
  'istri_3_nama',
  'istri_3_wa',
  'istri_3_nik',
  'istri_3_tgl_lahir',
  'istri_3_anak',
  'istri_4_nama',
  'istri_4_wa',
  'istri_4_nik',
  'istri_4_tgl_lahir',
  'istri_4_anak',
  'jumlah_istri',
  'jumlah_anak',
  'marhalah',
  'nama_murabbi',
  'wa_murabbi',
  'nama_pimpinan',
  'jabatan_pimpinan',
  'wa_pimpinan',
  'rekening_berkah_mobile',
  'nama_bank',
  'nama_bank_lainnya',
  'nomor_rekening',
  'nama_pemilik',
];

export function getTahunDiutusOptions(): string[] {
  const currentYear = new Date().getFullYear();
  const maxYear = Math.max(currentYear, 2026);
  const years: string[] = [];
  for (let y = maxYear; y >= 1980; y--) {
    years.push(String(y));
  }
  return years;
}

/**
 * Mengubah URL Google Drive (uc?export=view&id=... atau /d/...) menjadi link langsung lh3.googleusercontent.com
 * yang stabil ditampilkan di <img> dengan referrerPolicy="no-referrer".
 */
export function getDirectDriveLink(url?: string | null): string {
  if (!url) return '';
  const trimmed = String(url).trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('data:image/')) return trimmed;
  const match = trimmed.match(/(?:\/d\/|id=)([a-zA-Z0-9_-]{15,})/);
  if (match && match[1]) {
    return `https://lh3.googleusercontent.com/d/${match[1]}`;
  }
  return trimmed;
}

export function formatFullNameWithTitles(
  gelarDepan?: string,
  namaTanpaGelar?: string,
  gelarBelakang?: string
): string {
  const depan = String(gelarDepan || '').trim();
  const nama = String(namaTanpaGelar || '').trim();
  const belakang = String(gelarBelakang || '').trim();
  let full = '';
  if (depan) full += `${depan} `;
  full += nama;
  if (belakang) {
    full += full ? `, ${belakang}` : belakang;
  }
  return full.trim();
}

export function normalizeKemendagriId(raw?: string | number | null): string {
  const str = String(raw ?? '').trim().replace(/^'/, '');
  if (!str) return '';
  // Normalisasi angka seperti "18.1" menjadi "18.01" (kasus Excel memotong nol belakang)
  const parts = str.split('.');
  if (parts.length === 2 && parts[0].length === 2 && parts[1].length === 1) {
    return `${parts[0]}.0${parts[1]}`;
  }
  return str;
}

/**
 * Normalisasi tanggal fleksibel dari Google Sheets / CSV:
 * - YYYY-MM-DD
 * - DD/MM/YYYY atau DD-MM-YYYY
 * - M/D/YYYY (format ekspor Google Sheets seperti 5/25/2002)
 * - Mengabaikan tanggal kosong Excel "30/12/1899" / "1899-12-30"
 */
export function normalizeFlexibleDate(raw?: string | number | null): string {
  if (raw === null || raw === undefined) return '';
  const s = String(raw).trim().replace(/^'/, '');
  if (!s || s === '-' || s === '0') return '';

  // ISO YYYY-MM-DD atau ISO datetime
  const isoMatch = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    if (y <= 1900) return '';
    return `${isoMatch[1]}-${isoMatch[2].padStart(2, '0')}-${isoMatch[3].padStart(2, '0')}`;
  }

  // Slash or dash date: DD/MM/YYYY or M/D/YYYY
  const slashMatch = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})/);
  if (slashMatch) {
    let p1 = Number(slashMatch[1]);
    let p2 = Number(slashMatch[2]);
    const y = Number(slashMatch[3]);
    if (y <= 1900) return '';
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      // M/D/YYYY
      month = p1;
      day = p2;
    } else if (p1 > 12 && p2 <= 12) {
      // DD/MM/YYYY
      day = p1;
      month = p2;
    }
    if (month < 1 || month > 12 || day < 1 || day > 31) return '';
    return `${String(y).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
  }

  return '';
}

export function normalizeStatusPernikahan(
  raw?: string | null
): 'BELUM MENIKAH' | 'MENIKAH' | 'CERAI HIDUP' | 'CERAI MATI' {
  const upper = String(raw || '').trim().toUpperCase();
  if (upper === 'MENIKAH') return 'MENIKAH';
  if (upper === 'CERAI HIDUP') return 'CERAI HIDUP';
  if (upper === 'CERAI MATI') return 'CERAI MATI';
  if (upper === 'BELUM MENIKAH' || upper === 'BELUM') return 'BELUM MENIKAH';
  return 'BELUM MENIKAH';
}

export function normalizeDigitsOnly(raw?: string | number | null): string {
  return String(raw ?? '')
    .trim()
    .replace(/^'/, '')
    .replace(/\D/g, '');
}

export function formatProfileTimestampWita(raw?: string | null): string {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';

  let d: Date | null = null;
  // Format "DD/MM/YYYY HH:mm:ss" atau "M/D/YYYY H:mm:ss"
  const m = s.match(/^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[ ,]+(\d{1,2}):(\d{1,2})(?::(\d{1,2}))?)?/);
  if (m) {
    let p1 = Number(m[1]);
    let p2 = Number(m[2]);
    const y = Number(m[3]);
    const hh = Number(m[4] || 0);
    const mm = Number(m[5] || 0);
    const ss = Number(m[6] || 0);
    let day = p1;
    let month = p2;
    if (p2 > 12 && p1 <= 12) {
      month = p1;
      day = p2;
    }
    d = new Date(y, month - 1, day, hh, mm, ss);
  } else {
    const parsed = new Date(s);
    if (!Number.isNaN(parsed.getTime())) d = parsed;
  }

  if (!d || Number.isNaN(d.getTime())) return s;

  const hari = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
  const bulan = [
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
  const hh = String(d.getHours()).padStart(2, '0');
  const mm = String(d.getMinutes()).padStart(2, '0');
  return `${hari[d.getDay()]}, ${d.getDate()} ${bulan[d.getMonth()]} ${d.getFullYear()} pukul ${hh}.${mm} WITA`;
}

export function getEffectiveSpouseList(user: UserAccount): SpouseProfileItem[] {
  const list = Array.isArray(user.profil?.istriList) ? user.profil.istriList : [];
  return list
    .map((item) => ({
      nama: String(item.nama || '').trim(),
      wa: String(item.wa || '').trim(),
      nik: String(item.nik || '').trim(),
      tglLahir: normalizeFlexibleDate(item.tglLahir),
      anak: Math.max(0, Number(item.anak || 0)),
    }))
    .filter((item) => item.nama || item.wa || item.nik || item.tglLahir || item.anak > 0);
}

export interface ProfileMissingItem {
  key: string;
  label: string;
  tab: 'utama' | 'alamat' | 'keluarga' | 'lainnya';
}

export function computeProfileCompleteness(user: UserAccount): {
  percent: number;
  filled: number;
  total: number;
  label: 'Lengkap' | 'Sebagian' | 'Belum Diisi';
  missingItems: ProfileMissingItem[];
} {
  const p = user.profil || ({} as UserAccount['profil']);
  const items: { key: string; label: string; tab: ProfileMissingItem['tab']; ok: boolean }[] = [
    { key: 'email', label: 'Alamat Email', tab: 'utama', ok: Boolean(user.email?.trim()) },
    {
      key: 'namaTanpaGelar',
      label: 'Nama Lengkap Tanpa Gelar',
      tab: 'utama',
      ok: Boolean((p.namaLengkapTanpaGelar || user.namaLengkap)?.trim()),
    },
    { key: 'namaSesuaiKtp', label: 'Nama Sesuai KTP', tab: 'utama', ok: Boolean(p.namaSesuaiKtp?.trim()) },
    { key: 'nik', label: 'NIK (16 Digit)', tab: 'utama', ok: normalizeDigitsOnly(p.nik).length === 16 },
    { key: 'fotoKtp', label: 'Foto KTP', tab: 'utama', ok: Boolean(p.fotoKtpUrl?.trim()) },
    { key: 'fotoWajah', label: 'Pas Foto Wajah', tab: 'utama', ok: Boolean(p.fotoWajahUrl?.trim()) },
    { key: 'alumni', label: 'Alumni / Almamater', tab: 'utama', ok: Boolean((p.alumni || p.almamater)?.trim()) },
    {
      key: 'tahunDiutus',
      label: 'Tahun Diutus',
      tab: 'utama',
      ok: Boolean((p.tahunDiutus || p.tahunTugasMulai)?.trim()),
    },
    {
      key: 'tanggalTibaTugas',
      label: 'Tanggal Tiba di Tempat Tugas',
      tab: 'utama',
      ok: Boolean(normalizeFlexibleDate(p.tanggalTibaTugas)),
    },
    {
      key: 'pendidikanTerakhir',
      label: 'Pendidikan Terakhir',
      tab: 'utama',
      ok: Boolean(p.pendidikanTerakhir?.trim()),
    },
    { key: 'tempatLahir', label: 'Tempat Lahir', tab: 'alamat', ok: Boolean(p.tempatLahir?.trim()) },
    {
      key: 'tanggalLahir',
      label: 'Tanggal Lahir',
      tab: 'alamat',
      ok: Boolean(normalizeFlexibleDate(p.tanggalLahir)),
    },
    {
      key: 'domisili',
      label: 'Alamat Domisili Saat Ini',
      tab: 'alamat',
      ok: Boolean(p.domisiliProvinsi?.trim() && p.domisiliKabupaten?.trim()),
    },
    {
      key: 'asal',
      label: 'Alamat Asal',
      tab: 'alamat',
      ok: Boolean(p.asalProvinsi?.trim() && p.asalKabupaten?.trim()),
    },
    { key: 'jenisBpjs', label: 'Jenis BPJS', tab: 'keluarga', ok: Boolean(p.jenisBpjs?.trim()) },
    {
      key: 'orangTua',
      label: 'Nama Ayah & Ibu Kandung',
      tab: 'keluarga',
      ok: Boolean(p.namaAyahKandung?.trim() && p.namaIbuKandung?.trim()),
    },
    {
      key: 'tarbiyah',
      label: 'Marhalah & Nama Murabbi',
      tab: 'lainnya',
      ok: Boolean(p.marhalah?.trim() && p.namaMurabbi?.trim()),
    },
    {
      key: 'pimpinan',
      label: 'Nama & Jabatan Pimpinan',
      tab: 'lainnya',
      ok: Boolean(p.namaPimpinan?.trim() && p.jabatanPimpinan?.trim()),
    },
    {
      key: 'rekening',
      label: 'Data Rekening Bank',
      tab: 'lainnya',
      ok: Boolean(p.namaBank?.trim() && p.nomorRekening?.trim() && p.namaPemilik?.trim()),
    },
  ];
  const filled = items.filter((item) => item.ok).length;
  const total = items.length;
  const percent = Math.round((filled / total) * 100);
  const label = percent >= 85 ? 'Lengkap' : percent >= 30 ? 'Sebagian' : 'Belum Diisi';
  const missingItems: ProfileMissingItem[] = items
    .filter((item) => !item.ok)
    .map(({ key, label: itemLabel, tab }) => ({ key, label: itemLabel, tab }));
  return { percent, filled, total, label, missingItems };
}

/**
 * Mengonversi UserAccount menjadi record datar 69 kolom yang identik 100% dengan Sheet Update_Profil.
 */
export function buildProfileFlatRecord(user: UserAccount): Record<string, string | number> {
  const p = user.profil || ({} as UserAccount['profil']);
  const namaTanpaGelar = (p.namaLengkapTanpaGelar || user.namaLengkap || '').trim().toUpperCase();
  const gelarDepan = (p.gelarDepan || '').trim();
  const gelarBelakang = (p.gelarBelakang || '').trim();
  const namaBesertaGelar =
    (p.namaLengkapBesertaGelar || '').trim() ||
    formatFullNameWithTitles(gelarDepan, namaTanpaGelar, gelarBelakang);
  const statusNikah = normalizeStatusPernikahan(p.statusPernikahan);
  const spouses = statusNikah === 'MENIKAH' ? getEffectiveSpouseList(user).slice(0, 4) : [];
  const filledSpouses = spouses.filter((s) => s.nama.trim().length > 0);
  const totalAnak = spouses.reduce((sum, s) => sum + Math.max(0, Number(s.anak || 0)), 0);

  const rec: Record<string, string | number> = {
    timestamp: p.profileUpdatedAt || '',
    dai_id: user.id,
    nama_lengkap_beserta_gelar: namaBesertaGelar,
    nama_lengkap_tanpa_gelar: namaTanpaGelar,
    nama_sesuai_ktp: (p.namaSesuaiKtp || '').trim().toUpperCase(),
    gelar_depan: gelarDepan,
    gelar_belakang: gelarBelakang,
    nik: normalizeDigitsOnly(p.nik),
    email: (user.email || '').trim(),
    foto_ktp_url: (p.fotoKtpUrl || '').trim(),
    foto_wajah_url: (p.fotoWajahUrl || '').trim(),
    alumni: (p.alumni || p.almamater || '').trim(),
    tahun_diutus: String(p.tahunDiutus || p.tahunTugasMulai || '').trim(),
    tanggal_tiba_tugas: normalizeFlexibleDate(p.tanggalTibaTugas),
    pendidikan_terakhir: (p.pendidikanTerakhir || '').trim(),
    tempat_lahir: (p.tempatLahir || '').trim().toUpperCase(),
    tanggal_lahir: normalizeFlexibleDate(p.tanggalLahir),
    domisili_prov_id: normalizeKemendagriId(p.domisiliProvId),
    domisili_prov: (p.domisiliProvinsi || '').trim(),
    domisili_kabkota_id: normalizeKemendagriId(p.domisiliKabId),
    domisili_kabkota: (p.domisiliKabupaten || '').trim(),
    domisili_kec_id: normalizeKemendagriId(p.domisiliKecId),
    domisili_kec: (p.domisiliKecamatan || '').trim(),
    domisili_desakel_id: normalizeKemendagriId(p.domisiliKelId),
    domisili_desakel: (p.domisiliKelurahan || '').trim(),
    asal_prov_id: normalizeKemendagriId(p.asalProvId),
    asal_prov: (p.asalProvinsi || '').trim(),
    asal_kabkota_id: normalizeKemendagriId(p.asalKabId),
    asal_kabkota: (p.asalKabupaten || '').trim(),
    asal_kec_id: normalizeKemendagriId(p.asalKecId),
    asal_kec: (p.asalKecamatan || '').trim(),
    asal_desakel_id: normalizeKemendagriId(p.asalKelId),
    asal_desakel: (p.asalKelurahan || '').trim(),
    jenis_bpjs: (p.jenisBpjs || '').trim(),
    nama_ayah_kandung: (p.namaAyahKandung || '').trim().toUpperCase(),
    nama_ibu_kandung: (p.namaIbuKandung || '').trim().toUpperCase(),
    status_pernikahan: statusNikah,
    istri_1_nama: '',
    istri_1_wa: '',
    istri_1_nik: '',
    istri_1_tgl_lahir: '',
    istri_1_anak: 0,
    istri_2_nama: '',
    istri_2_wa: '',
    istri_2_nik: '',
    istri_2_tgl_lahir: '',
    istri_2_anak: 0,
    istri_3_nama: '',
    istri_3_wa: '',
    istri_3_nik: '',
    istri_3_tgl_lahir: '',
    istri_3_anak: 0,
    istri_4_nama: '',
    istri_4_wa: '',
    istri_4_nik: '',
    istri_4_tgl_lahir: '',
    istri_4_anak: 0,
    jumlah_istri: statusNikah === 'MENIKAH' ? filledSpouses.length : 0,
    jumlah_anak: statusNikah === 'MENIKAH' ? totalAnak : 0,
    marhalah: (p.marhalah || '').trim(),
    nama_murabbi: (p.namaMurabbi || '').trim().toUpperCase(),
    wa_murabbi: p.waMurabbi ? normalizeWhatsApp(p.waMurabbi) : '',
    nama_pimpinan: (p.namaPimpinan || '').trim().toUpperCase(),
    jabatan_pimpinan: (p.jabatanPimpinan || '').trim().toUpperCase(),
    wa_pimpinan: p.waPimpinan ? normalizeWhatsApp(p.waPimpinan) : '',
    rekening_berkah_mobile: normalizeDigitsOnly(p.rekeningBerkahMobile),
    nama_bank: (p.namaBank || '').trim(),
    nama_bank_lainnya:
      p.namaBank === 'LAINNYA (input manual)' ? (p.namaBankLainnya || '').trim().toUpperCase() : '',
    nomor_rekening: normalizeDigitsOnly(p.nomorRekening),
    nama_pemilik: (p.namaPemilik || '').trim().toUpperCase(),
  };

  spouses.forEach((s, idx) => {
    const n = idx + 1;
    rec[`istri_${n}_nama`] = s.nama.trim().toUpperCase();
    rec[`istri_${n}_wa`] = s.wa ? normalizeWhatsApp(s.wa) : '';
    rec[`istri_${n}_nik`] = normalizeDigitsOnly(s.nik);
    rec[`istri_${n}_tgl_lahir`] = normalizeFlexibleDate(s.tglLahir);
    rec[`istri_${n}_anak`] = Math.max(0, Number(s.anak || 0));
  });

  return rec;
}

/**
 * Menggabungkan satu baris data 69 kolom (dari CSV/Excel/GAS Update_Profil) ke dalam UserAccount.
 */
export function mergeFlatProfileIntoUser(
  baseUser: UserAccount,
  flat: Record<string, unknown>
): UserAccount {
  const str = (key: string): string => {
    const val = flat[key];
    if (val === null || val === undefined) return '';
    return String(val).trim().replace(/^'/, '');
  };

  const istriList: SpouseProfileItem[] = [];
  for (let i = 1; i <= 4; i++) {
    const nama = str(`istri_${i}_nama`).toUpperCase();
    const waRaw = str(`istri_${i}_wa`);
    const nikRaw = normalizeDigitsOnly(str(`istri_${i}_nik`));
    const tglRaw = normalizeFlexibleDate(str(`istri_${i}_tgl_lahir`));
    const anakNum = Math.max(0, Number(flat[`istri_${i}_anak`] || 0) || 0);
    if (nama || waRaw || nikRaw || tglRaw || anakNum > 0) {
      istriList.push({
        nama,
        wa: waRaw ? normalizeWhatsApp(waRaw) : '',
        nik: nikRaw,
        tglLahir: tglRaw,
        anak: anakNum,
      });
    }
  }

  const statusPernikahan = normalizeStatusPernikahan(
    str('status_pernikahan') || baseUser.profil?.statusPernikahan
  );
  const gelarDepan = str('gelar_depan') || baseUser.profil?.gelarDepan || '';
  const gelarBelakang = str('gelar_belakang') || baseUser.profil?.gelarBelakang || '';
  const namaTanpaGelar =
    str('nama_lengkap_tanpa_gelar').toUpperCase() ||
    baseUser.profil?.namaLengkapTanpaGelar ||
    baseUser.namaLengkap;
  const namaBesertaGelar =
    str('nama_lengkap_beserta_gelar') ||
    formatFullNameWithTitles(gelarDepan, namaTanpaGelar, gelarBelakang);

  const domProv = str('domisili_prov') || baseUser.profil?.domisiliProvinsi || '';
  const domKab = str('domisili_kabkota') || baseUser.profil?.domisiliKabupaten || '';
  const domKec = str('domisili_kec') || baseUser.profil?.domisiliKecamatan || '';
  const domKel = str('domisili_desakel') || baseUser.profil?.domisiliKelurahan || '';

  const composedDomisili = [domKel, domKec, domKab, domProv].filter(Boolean).join(', ');
  const jumlahIstri =
    statusPernikahan === 'MENIKAH'
      ? Number(flat.jumlah_istri || 0) || istriList.filter((x) => x.nama).length
      : 0;
  const jumlahAnak =
    statusPernikahan === 'MENIKAH'
      ? Number(flat.jumlah_anak || 0) || istriList.reduce((acc, x) => acc + (x.anak || 0), 0)
      : 0;

  return {
    ...baseUser,
    email: str('email') || baseUser.email,
    namaLengkap: namaTanpaGelar || baseUser.namaLengkap,
    profil: {
      ...baseUser.profil,
      profileUpdatedAt: str('timestamp') || baseUser.profil?.profileUpdatedAt || '',
      namaLengkapBesertaGelar: namaBesertaGelar,
      namaLengkapTanpaGelar: namaTanpaGelar,
      namaSesuaiKtp: str('nama_sesuai_ktp').toUpperCase() || baseUser.profil?.namaSesuaiKtp || '',
      gelarDepan,
      gelarBelakang,
      nik: normalizeDigitsOnly(str('nik')) || baseUser.profil?.nik || '',
      fotoKtpUrl: str('foto_ktp_url') || baseUser.profil?.fotoKtpUrl || '',
      fotoWajahUrl: str('foto_wajah_url') || baseUser.profil?.fotoWajahUrl || '',
      alumni: str('alumni') || baseUser.profil?.alumni || baseUser.profil?.almamater || '',
      almamater: str('alumni') || baseUser.profil?.almamater || '',
      tahunDiutus: str('tahun_diutus') || baseUser.profil?.tahunDiutus || baseUser.profil?.tahunTugasMulai || '',
      tahunTugasMulai: str('tahun_diutus') || baseUser.profil?.tahunTugasMulai || '',
      tanggalTibaTugas: normalizeFlexibleDate(str('tanggal_tiba_tugas')) || baseUser.profil?.tanggalTibaTugas || '',
      pendidikanTerakhir: str('pendidikan_terakhir') || baseUser.profil?.pendidikanTerakhir || '',
      tempatLahir: str('tempat_lahir').toUpperCase() || baseUser.profil?.tempatLahir || '',
      tanggalLahir: normalizeFlexibleDate(str('tanggal_lahir')) || baseUser.profil?.tanggalLahir || '',
      domisiliProvId: normalizeKemendagriId(str('domisili_prov_id')) || baseUser.profil?.domisiliProvId || '',
      domisiliProvinsi: domProv,
      domisiliKabId: normalizeKemendagriId(str('domisili_kabkota_id')) || baseUser.profil?.domisiliKabId || '',
      domisiliKabupaten: domKab,
      domisiliKecId: normalizeKemendagriId(str('domisili_kec_id')) || baseUser.profil?.domisiliKecId || '',
      domisiliKecamatan: domKec,
      domisiliKelId: normalizeKemendagriId(str('domisili_desakel_id')) || baseUser.profil?.domisiliKelId || '',
      domisiliKelurahan: domKel,
      alamatDomisili: composedDomisili || baseUser.profil?.alamatDomisili || '',
      asalProvId: normalizeKemendagriId(str('asal_prov_id')) || baseUser.profil?.asalProvId || '',
      asalProvinsi: str('asal_prov') || baseUser.profil?.asalProvinsi || '',
      asalKabId: normalizeKemendagriId(str('asal_kabkota_id')) || baseUser.profil?.asalKabId || '',
      asalKabupaten: str('asal_kabkota') || baseUser.profil?.asalKabupaten || '',
      asalKecId: normalizeKemendagriId(str('asal_kec_id')) || baseUser.profil?.asalKecId || '',
      asalKecamatan: str('asal_kec') || baseUser.profil?.asalKecamatan || '',
      asalKelId: normalizeKemendagriId(str('asal_desakel_id')) || baseUser.profil?.asalKelId || '',
      asalKelurahan: str('asal_desakel') || baseUser.profil?.asalKelurahan || '',
      jenisBpjs: str('jenis_bpjs') || baseUser.profil?.jenisBpjs || '',
      namaAyahKandung: str('nama_ayah_kandung').toUpperCase() || baseUser.profil?.namaAyahKandung || '',
      namaIbuKandung: str('nama_ibu_kandung').toUpperCase() || baseUser.profil?.namaIbuKandung || '',
      statusPernikahan,
      istriList,
      jumlahIstri,
      jumlahAnak,
      jumlahTanggungan: jumlahIstri + jumlahAnak,
      marhalah: str('marhalah') || baseUser.profil?.marhalah || '',
      namaMurabbi: str('nama_murabbi').toUpperCase() || baseUser.profil?.namaMurabbi || '',
      waMurabbi: str('wa_murabbi') ? normalizeWhatsApp(str('wa_murabbi')) : baseUser.profil?.waMurabbi || '',
      namaPimpinan: str('nama_pimpinan').toUpperCase() || baseUser.profil?.namaPimpinan || '',
      jabatanPimpinan: str('jabatan_pimpinan').toUpperCase() || baseUser.profil?.jabatanPimpinan || '',
      waPimpinan: str('wa_pimpinan') ? normalizeWhatsApp(str('wa_pimpinan')) : baseUser.profil?.waPimpinan || '',
      rekeningBerkahMobile:
        normalizeDigitsOnly(str('rekening_berkah_mobile')) || baseUser.profil?.rekeningBerkahMobile || '',
      namaBank: str('nama_bank') || baseUser.profil?.namaBank || '',
      namaBankLainnya: str('nama_bank_lainnya').toUpperCase() || baseUser.profil?.namaBankLainnya || '',
      nomorRekening: normalizeDigitsOnly(str('nomor_rekening')) || baseUser.profil?.nomorRekening || '',
      namaPemilik: str('nama_pemilik').toUpperCase() || baseUser.profil?.namaPemilik || '',
    },
  };
}
