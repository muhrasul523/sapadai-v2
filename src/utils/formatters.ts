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
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  return Number.isFinite(n) ? Math.max(0, n) : 0;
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

/** Format tanggal standar aplikasi: "5 Nov 2026" (tanpa 0 di depan, bukan 5/11/2026) */
export function formatDateId(dateStr?: string): string {
  if (!dateStr) return '-';
  const p = parseAnyIndoDate(dateStr);
  if (!p) return String(dateStr).trim() || '-';
  const mon = SHORT_ID_MONTHS_FMT[p.month - 1] || String(p.month);
  return `${p.day} ${mon} ${p.year}`;
}

/** Format tanggal & jam standar aplikasi: "5 Nov 2026, 08:15" (atau "5 Nov 2026" jika tanpa jam) */
export function formatDateTimeId(dateStr?: string): string {
  if (!dateStr) return '-';
  const p = parseAnyIndoDate(dateStr);
  if (!p) return String(dateStr).trim() || '-';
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
