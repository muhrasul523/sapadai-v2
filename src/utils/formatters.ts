/**
 * Normalizes any Indonesian phone input into strict text format `628...`
 * Prevents Google Sheets from stripping leading zeros.
 */
export function normalizeWhatsApp(raw: string): string {
  const digits = String(raw || '').replace(/\D/g, '');
  if (!digits) return '';
  if (digits.startsWith('620')) return `62${digits.slice(3)}`;
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function formatWhatsAppDisplay(wa: string): string {
  const norm = normalizeWhatsApp(wa);
  if (!norm) return '-';
  if (norm.length >= 11) {
    return `+${norm.slice(0, 2)} ${norm.slice(2, 5)}-${norm.slice(5, 9)}-${norm.slice(9)}`;
  }
  return `+${norm}`;
}

export function getWhatsAppUrl(wa: string, message?: string): string {
  const norm = normalizeWhatsApp(wa);
  const base = `https://wa.me/${norm}`;
  if (!message) return base;
  return `${base}?text=${encodeURIComponent(message)}`;
}

/**
 * Membulatkan nominal kafalah ke kelipatan ribuan terdekat (contoh: 1.756.324 -> 1.756.000, 1.411.290 -> 1.411.000).
 */
export function roundToRibuan(amount: number): number {
  const n = Number(amount);
  if (!Number.isFinite(n) || n <= 0) return 0;
  return Math.round(n / 1000) * 1000;
}

/**
 * Format angka dengan pemisah ribuan titik (#.###) agar mudah dibaca di semua menu.
 */
export function formatNumberId(value: number | string | null | undefined, maxDecimals = 0): string {
  const n = typeof value === 'number' ? value : Number(String(value ?? '').replace(/,/g, '.'));
  if (!Number.isFinite(n)) return '0';
  return new Intl.NumberFormat('id-ID', {
    minimumFractionDigits: 0,
    maximumFractionDigits: maxDecimals,
  }).format(n);
}

/**
 * Membersihkan input bilangan bulat non-negatif:
 * - Hanya menerima angka 0-9
 * - Membolehkan string kosong "" agar bisa Select All + hapus dengan leluasa
 * - Membolehkan "0"
 * - Otomatis menghilangkan angka 0 di depan bila lebih dari 1 digit ("012" -> "12", "00" -> "0")
 */
export function sanitizeWholeNumberText(raw: string): string {
  const digits = String(raw ?? '').replace(/[^0-9]/g, '');
  if (!digits) return '';
  if (/^0+$/.test(digits)) return '0';
  return digits.replace(/^0+/, '');
}

/**
 * Membersihkan input angka desimal non-negatif (mengizinkan titik atau koma sebagai pemisah desimal):
 * - Membolehkan "" dan "0" dan "0.5"
 * - Otomatis menghilangkan angka 0 berlebih di depan bagian bulat ("012.5" -> "12.5", "00.5" -> "0.5")
 */
export function sanitizeDecimalNumberText(raw: string): string {
  const s = String(raw ?? '').replace(/,/g, '.').replace(/[^0-9.]/g, '');
  if (!s) return '';
  const dotIdx = s.indexOf('.');
  if (dotIdx === -1) {
    return sanitizeWholeNumberText(s);
  }
  const intRaw = s.slice(0, dotIdx);
  const fracRaw = s.slice(dotIdx + 1).replace(/\./g, '');
  const intClean = intRaw === '' ? '0' : sanitizeWholeNumberText(intRaw);
  return `${intClean}.${fracRaw}`;
}

/**
 * Format tampilan input nominal (#.###) saat diketik di form input teks numerik.
 */
export function formatNumericInputDisplay(amount: number): string {
  const n = Math.max(0, Math.round(Number(amount) || 0));
  return n.toLocaleString('id-ID');
}

/**
 * Parsing string input angka bertitik (#.###) menjadi number bersih.
 */
export function parseNumericInputValue(raw: string): number {
  const digits = sanitizeWholeNumberText(raw);
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
}

/**
 * Format tampilan input nominal bertanda (+/-) dengan pemisah ribuan (#.###), misal -200.000.
 */
export function formatSignedNumericInputDisplay(amount: number): string {
  const n = Math.round(Number(amount) || 0);
  if (n === 0) return '';
  const sign = n < 0 ? '-' : '';
  return `${sign}${Math.abs(n).toLocaleString('id-ID')}`;
}

/**
 * Parsing string input nominal bertanda (+/-) termasuk format minus "-200.000" atau "(200.000)".
 */
export function parseSignedNumericInputValue(raw: string): number {
  const s = String(raw || '').trim();
  if (!s) return 0;
  const isNeg = s.startsWith('-') || (s.startsWith('(') && s.endsWith(')'));
  const digits = sanitizeWholeNumberText(s);
  if (!digits) return 0;
  const n = Number(digits);
  if (!Number.isFinite(n)) return 0;
  return isNeg ? -Math.round(n) : Math.round(n);
}

export function formatRupiah(amount: number): string {
  return new Intl.NumberFormat('id-ID', {
    style: 'currency',
    currency: 'IDR',
    minimumFractionDigits: 0,
    maximumFractionDigits: 0,
  }).format(Math.round(amount || 0));
}

export function formatPeriodLabel(period: string): string {
  if (!period || !period.includes('-')) return period || '-';
  const [year, month] = period.split('-');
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
  const idx = parseInt(month, 10) - 1;
  return `${months[idx] ?? month} ${year}`;
}

const SHORT_ID_MONTHS_FMT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

function parseAnyIndoDate(raw?: string): {
  year: number;
  month: number; // 1-12
  day: number;
  hour?: number;
  minute?: number;
} | null {
  const s = String(raw || '').trim();
  if (!s || s === '-') return null;

  // Format: DD/MM/YYYY [HH:mm[:ss]] (from Google Sheets WITA timestamps)
  const dmy = s.match(/^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:[\s,]+(\d{1,2})[:.](\d{2})(?:[:.]\d{2})?)?/);
  if (dmy) {
    const day = parseInt(dmy[1], 10);
    const month = parseInt(dmy[2], 10);
    const year = parseInt(dmy[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        year,
        month,
        day,
        hour: dmy[4] !== undefined ? parseInt(dmy[4], 10) : undefined,
        minute: dmy[5] !== undefined ? parseInt(dmy[5], 10) : undefined,
      };
    }
  }

  // Format: YYYY-MM-DD [HH:mm[:ss]] or YYYY-MM-DDTHH:mm[:ss]
  const ymd = s.match(/^(\d{4})-(\d{1,2})-(\d{1,2})(?:[T\s]+(\d{1,2}):(\d{2})(?::\d{2})?)?/);
  if (ymd) {
    const year = parseInt(ymd[1], 10);
    const month = parseInt(ymd[2], 10);
    const day = parseInt(ymd[3], 10);
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      return {
        year,
        month,
        day,
        hour: ymd[4] !== undefined ? parseInt(ymd[4], 10) : undefined,
        minute: ymd[5] !== undefined ? parseInt(ymd[5], 10) : undefined,
      };
    }
  }

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const hasTime = /\d{1,2}:\d{2}/.test(s);
    return {
      year: parsed.getFullYear(),
      month: parsed.getMonth() + 1,
      day: parsed.getDate(),
      hour: hasTime ? parsed.getHours() : undefined,
      minute: hasTime ? parsed.getMinutes() : undefined,
    };
  }
  return null;
}

/**
 * Mengubah penyebutan hari "Minggu" menjadi "Ahad" pada semua teks tanggal
 * tanpa mengubah kata "Mingguan".
 */
export function replaceMingguWithAhad(text: string): string {
  return String(text || '')
    .replace(/\bMinggu\b/g, 'Ahad')
    .replace(/\bminggu\b/g, 'ahad')
    .replace(/\bMINGGU\b/g, 'AHAD');
}

const ID_DAYS_AHAD = ['Ahad', 'Senin', 'Selasa', 'Rabu', 'Kamis', 'Jumat', 'Sabtu'];
const FULL_ID_MONTHS_FMT = [
  'Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni',
  'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember',
];

/** Format tanggal dengan nama hari (Ahad–Sabtu): "Ahad, 5 November 2026" */
export function formatDateWithDayId(dateStr?: string): string {
  if (!dateStr) return '-';
  const p = parseAnyIndoDate(dateStr);
  if (!p) return replaceMingguWithAhad(String(dateStr).trim()) || '-';
  const dt = new Date(p.year, p.month - 1, p.day);
  const dayName = ID_DAYS_AHAD[dt.getDay()] || '';
  const monName = FULL_ID_MONTHS_FMT[p.month - 1] || String(p.month);
  return `${dayName}, ${p.day} ${monName} ${p.year}`;
}

export interface MasaPengabdianResult {
  valid: boolean;
  isFuture: boolean;
  totalDays: number;
  years: number;
  months: number;
  days: number;
  daysLabel: string;
  detailLabel: string;
  formattedArrivalDate: string;
}

/**
 * Menghitung masa pengabdian (jumlah hari bertugas) sejak tanggal tiba di tempat tugas.
 */
export function computeMasaPengabdian(tanggalTibaTugas?: string): MasaPengabdianResult {
  const empty: MasaPengabdianResult = {
    valid: false,
    isFuture: false,
    totalDays: 0,
    years: 0,
    months: 0,
    days: 0,
    daysLabel: 'Belum diisi',
    detailLabel: '',
    formattedArrivalDate: '-',
  };
  const raw = String(tanggalTibaTugas || '').trim();
  if (!raw) return empty;
  const parsed = parseAnyIndoDate(raw);
  if (!parsed) return empty;

  const start = new Date(parsed.year, parsed.month - 1, parsed.day);
  if (Number.isNaN(start.getTime())) return empty;

  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffMs = today.getTime() - start.getTime();
  const rawDays = Math.floor(diffMs / 86400000);
  const formattedArrivalDate = `${parsed.day} ${FULL_ID_MONTHS_FMT[parsed.month - 1] || parsed.month} ${parsed.year}`;

  if (rawDays < 0) {
    return {
      valid: true,
      isFuture: true,
      totalDays: 0,
      years: 0,
      months: 0,
      days: 0,
      daysLabel: '0 hari bertugas',
      detailLabel: `Mulai bertugas ${formattedArrivalDate}`,
      formattedArrivalDate,
    };
  }

  // Hitung kalender tahun, bulan, hari untuk ringkasan mudah dibaca
  let years = today.getFullYear() - start.getFullYear();
  let months = today.getMonth() - start.getMonth();
  let days = today.getDate() - start.getDate();
  if (days < 0) {
    months -= 1;
    const prevMonthLastDay = new Date(today.getFullYear(), today.getMonth(), 0).getDate();
    days += prevMonthLastDay;
  }
  if (months < 0) {
    years -= 1;
    months += 12;
  }

  const parts: string[] = [];
  if (years > 0) parts.push(`${years} tahun`);
  if (months > 0) parts.push(`${months} bulan`);
  if (years === 0 && months === 0) parts.push(`${days} hari`);
  else if (years === 0 && days > 0) parts.push(`${days} hari`);

  return {
    valid: true,
    isFuture: false,
    totalDays: rawDays,
    years,
    months,
    days,
    daysLabel: `${formatNumberId(rawDays)} hari bertugas`,
    detailLabel: parts.join(' '),
    formattedArrivalDate,
  };
}

/** Format tanggal standar aplikasi: "5 Nov 2026" (tanpa 0 di depan, bukan 5/11/2026) */
export function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const p = parseAnyIndoDate(dateStr);
  if (!p) return replaceMingguWithAhad(String(dateStr).trim()) || '-';
  const mon = SHORT_ID_MONTHS_FMT[p.month - 1] || String(p.month);
  return `${p.day} ${mon} ${p.year}`;
}

/** Format tanggal & jam standar aplikasi: "5 Nov 2026, 08:15" (atau "5 Nov 2026" jika tanpa jam) */
export function formatDateTimeId(dateStr?: string): string {
  if (!dateStr) return '-';
  const p = parseAnyIndoDate(dateStr);
  if (!p) return replaceMingguWithAhad(String(dateStr).trim()) || '-';
  const mon = SHORT_ID_MONTHS_FMT[p.month - 1] || String(p.month);
  const datePart = `${p.day} ${mon} ${p.year}`;
  if (p.hour !== undefined && p.minute !== undefined) {
    const hh = String(p.hour).padStart(2, '0');
    const mm = String(p.minute).padStart(2, '0');
    return `${datePart}, ${hh}:${mm}`;
  }
  return datePart;
}

/**
 * Generates clean Syar'i initials (2 uppercase characters) from a full name
 * ignoring common titles like Ust., Ustadzah, H., Hj., Dr.
 */
export function getInitials(name: string): string {
  const cleaned = (name || '')
    .replace(/\b(Ust\.?|Ustadz|Ustadzah|H\.|Hj\.|Dr\.|Ir\.)\s*/gi, '')
    .replace(/,.*$/, '')
    .trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'SD';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
}

export function getPredikatKinerja(score: number): 'Sangat Baik' | 'Baik' | 'Cukup' | 'Perlu Pembinaan' {
  if (score >= 90) return 'Sangat Baik';
  if (score >= 80) return 'Baik';
  if (score >= 70) return 'Cukup';
  return 'Perlu Pembinaan';
}

export function downloadTextFile(filename: string, content: string, mime = 'text/plain;charset=utf-8') {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]) {
  const escapeCell = (val: string | number) => {
    const str = String(val ?? '');
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csv = [headers.map(escapeCell).join(','), ...rows.map((r) => r.map(escapeCell).join(','))].join('\n');
  downloadTextFile(filename, `\uFEFF${csv}`, 'text/csv;charset=utf-8');
}

export function roleLabel(role: string): string {
  switch (role) {
    case 'super_admin':
      return 'Super Admin';
    case 'admin':
      return 'Admin (Ikhwan)';
    case 'admin_muslimah':
      return 'Admin Muslimah';
    case 'pj_transfer':
      return 'PJ Transfer Kafalah';
    case 'admin_viewer':
      return 'Admin Pemantau (Lihat Saja)';
    case 'dai':
      return 'Dai Utusan';
    case 'daiyah':
      return 'Daiyah Utusan';
    case 'public':
      return 'Publik';
    default:
      return role || 'Pengguna';
  }
}
