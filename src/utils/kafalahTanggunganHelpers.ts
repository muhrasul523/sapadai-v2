import type {
  KafalahTanggunganCategory,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  TerminOptionItem,
} from '../types/sapadai';

export const DEFAULT_PIHAK_PENANGGUNG: string[] = [
  'DPW',
  'DPD',
  'Ponpes',
  'Sekolah',
  'Rumah Quran',
];

export const DEFAULT_TERMIN_OPTIONS: TerminOptionItem[] = [
  { id: 'TRM-1', nama: 'Termin 1', tanggalMulai: 1, tanggalSelesai: 5 },
  { id: 'TRM-2', nama: 'Termin 2', tanggalMulai: 6, tanggalSelesai: 10 },
  { id: 'TRM-3', nama: 'Termin 3', tanggalMulai: 11, tanggalSelesai: 15 },
  { id: 'TRM-4', nama: 'Termin 4', tanggalMulai: 16, tanggalSelesai: 25 },
];

export function clampDayOfMonth(day: unknown, fallback = 1): number {
  const n = Math.round(Number(day));
  if (!Number.isFinite(n)) return fallback;
  return Math.min(31, Math.max(1, n));
}

export function formatTerminDateRange(opt: Pick<TerminOptionItem, 'tanggalMulai' | 'tanggalSelesai'>): string {
  const start = clampDayOfMonth(opt.tanggalMulai, 1);
  const end = Math.max(start, clampDayOfMonth(opt.tanggalSelesai, start));
  return start === end ? `Tgl ${start}` : `Tgl ${start}–${end}`;
}

export function formatTerminOptionLabel(opt: Pick<TerminOptionItem, 'nama' | 'tanggalMulai' | 'tanggalSelesai'>): string {
  return `${opt.nama.trim()} (${formatTerminDateRange(opt)})`;
}

export function matchTerminOptionForRule(
  terminText: string | undefined,
  options: TerminOptionItem[]
): TerminOptionItem | null {
  const raw = String(terminText || '').trim();
  if (!raw) return null;
  const lower = raw.toLowerCase();
  for (const opt of options) {
    const full = formatTerminOptionLabel(opt).toLowerCase();
    const nameOnly = opt.nama.trim().toLowerCase();
    if (lower === full || lower === nameOnly || lower.startsWith(`${nameOnly} (`)) {
      return opt;
    }
  }
  return null;
}

export const DEFAULT_KAFALAH_TANGGUNGAN_CONFIG: KafalahTanggunganConfig = {
  allowAdminEdit: false,
  allowAdminMuslimahEdit: false,
  pihakPenanggungOptions: [...DEFAULT_PIHAK_PENANGGUNG],
  terminOptions: DEFAULT_TERMIN_OPTIONS.map((t) => ({ ...t })),
  terminPresets: DEFAULT_TERMIN_OPTIONS.map((t) => formatTerminOptionLabel(t)),
};

export interface CategoryMeta {
  key: KafalahTanggunganCategory;
  label: string;
  shortLabel: string;
  description: string;
  accentText: string;
  accentBg: string;
  accentBorder: string;
  requiresNominal: boolean;
}

export const KAFALAH_TANGGUNGAN_CATEGORIES: CategoryMeta[] = [
  {
    key: 'termin',
    label: 'Termin Pencairan',
    shortLabel: 'Termin',
    description: 'Tanggal pencairan kafalah Dai/Daiyah pada bulan berjalan.',
    accentText: 'text-sky-700 dark:text-sky-300',
    accentBg: 'bg-sky-50 dark:bg-sky-950/40',
    accentBorder: 'border-sky-200 dark:border-sky-800',
    requiresNominal: false,
  },
  {
    key: 'penambah',
    label: 'Penambah',
    shortLabel: 'Penambah',
    description: 'Faktor tambahan kafalah di luar perhitungan nilai kinerja.',
    accentText: 'text-emerald-700 dark:text-emerald-300',
    accentBg: 'bg-emerald-50 dark:bg-emerald-950/40',
    accentBorder: 'border-emerald-200 dark:border-emerald-800',
    requiresNominal: true,
  },
  {
    key: 'pengurang',
    label: 'Pengurang',
    shortLabel: 'Pengurang',
    description: 'Faktor pengurang kafalah dari total kafalah berdasarkan nilai kinerja.',
    accentText: 'text-rose-700 dark:text-rose-300',
    accentBg: 'bg-rose-50 dark:bg-rose-950/40',
    accentBorder: 'border-rose-200 dark:border-rose-800',
    requiresNominal: true,
  },
  {
    key: 'khusus',
    label: 'Kafalah Khusus',
    shortLabel: 'Khusus',
    description: 'Nominal kafalah khusus yang tidak berpatokan pada nilai kinerja.',
    accentText: 'text-amber-700 dark:text-amber-300',
    accentBg: 'bg-amber-50 dark:bg-amber-950/40',
    accentBorder: 'border-amber-200 dark:border-amber-800',
    requiresNominal: true,
  },
  {
    key: 'tanggungan',
    label: 'Tanggungan Pihak Lain',
    shortLabel: 'Tanggungan',
    description: 'Tanggungan kafalah dari pihak lain selain DPP (DPW, DPD, Ponpes, Sekolah, Rumah Quran, dll.).',
    accentText: 'text-indigo-700 dark:text-indigo-300',
    accentBg: 'bg-indigo-50 dark:bg-indigo-950/40',
    accentBorder: 'border-indigo-200 dark:border-indigo-800',
    requiresNominal: true,
  },
  {
    key: 'persaudaraan',
    label: 'Persaudaraan DPW/DPD',
    shortLabel: 'Persaudaraan',
    description: 'Tanggungan kafalah dari program persaudaraan DPW (Provinsi) atau DPD (Kabupaten/Kota).',
    accentText: 'text-teal-700 dark:text-teal-300',
    accentBg: 'bg-teal-50 dark:bg-teal-950/40',
    accentBorder: 'border-teal-200 dark:border-teal-800',
    requiresNominal: true,
  },
];

export const CATEGORY_META_MAP: Record<KafalahTanggunganCategory, CategoryMeta> =
  KAFALAH_TANGGUNGAN_CATEGORIES.reduce(
    (acc, item) => {
      acc[item.key] = item;
      return acc;
    },
    {} as Record<KafalahTanggunganCategory, CategoryMeta>
  );

const BULAN_FULL_ID = [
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

const BULAN_SHORT_ID = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

export function isValidYearMonth(ym: string | null | undefined): boolean {
  return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(ym || '').trim());
}

export function normalizeYearMonth(ym: string | null | undefined): string {
  const s = String(ym || '').trim();
  if (isValidYearMonth(s)) return s;
  const match = s.match(/^(\d{4})[-/](\d{1,2})/);
  if (match) {
    const y = Number(match[1]);
    const m = Number(match[2]);
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, '0')}`;
    }
  }
  return '';
}

export function getCurrentYearMonth(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}`;
}

export function parseYearMonth(ym: string): { year: number; month: number } | null {
  const norm = normalizeYearMonth(ym);
  if (!norm) return null;
  const [yStr, mStr] = norm.split('-');
  return { year: Number(yStr), month: Number(mStr) };
}

export function toYearMonth(year: number, month: number): string {
  const total = year * 12 + (month - 1);
  const y = Math.floor(total / 12);
  const m = ((total % 12) + 12) % 12;
  return `${y}-${String(m + 1).padStart(2, '0')}`;
}

export function shiftYearMonth(ym: string, deltaMonths: number): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return getCurrentYearMonth();
  return toYearMonth(parsed.year, parsed.month + deltaMonths);
}

export function compareYearMonth(a: string, b: string): number {
  const na = normalizeYearMonth(a);
  const nb = normalizeYearMonth(b);
  if (na === nb) return 0;
  return na < nb ? -1 : 1;
}

export function countInclusiveMonths(startYm: string, endYm: string): number {
  const a = parseYearMonth(startYm);
  const b = parseYearMonth(endYm);
  if (!a || !b) return 0;
  const diff = (b.year - a.year) * 12 + (b.month - a.month) + 1;
  return Math.max(0, diff);
}

export function formatYearMonthId(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym || '-';
  return `${BULAN_FULL_ID[parsed.month - 1]} ${parsed.year}`;
}

export function formatYearMonthShortId(ym: string): string {
  const parsed = parseYearMonth(ym);
  if (!parsed) return ym || '-';
  return `${BULAN_SHORT_ID[parsed.month - 1]} ${parsed.year}`;
}

export function getMonthOptions(): { value: number; label: string }[] {
  return BULAN_FULL_ID.map((label, idx) => ({ value: idx + 1, label }));
}

export function getYearOptions(centerYear?: number): number[] {
  const base = centerYear || new Date().getFullYear();
  const minY = Math.min(2025, base - 2);
  const maxY = Math.max(2030, base + 4);
  const list: number[] = [];
  for (let y = minY; y <= maxY; y++) list.push(y);
  return list;
}

/**
 * Menentukan apakah sebuah aturan aktif pada bulan targetYm (YYYY-MM).
 * - Jika bulanSelesai kosong (''), aturan berlaku mulai bulanMulai dan seterusnya.
 * - Jika bulanSelesai terisi, aturan berlaku inklusif dari bulanMulai s.d. bulanSelesai.
 */
export function isRuleActiveInMonth(
  rule: KafalahTanggunganRule,
  targetYm: string
): boolean {
  if (!rule || rule.status === 'Nonaktif') return false;
  const target = normalizeYearMonth(targetYm);
  const start = normalizeYearMonth(rule.bulanMulai);
  const end = normalizeYearMonth(rule.bulanSelesai);
  if (!target || !start) return false;
  if (target < start) return false;
  if (end && target > end) return false;
  return true;
}

export function formatRulePeriodLabel(rule: KafalahTanggunganRule): string {
  const start = normalizeYearMonth(rule.bulanMulai);
  const end = normalizeYearMonth(rule.bulanSelesai);
  if (!start) return '-';
  if (!end) {
    return `${formatYearMonthShortId(start)} – Seterusnya`;
  }
  if (start === end) {
    return `Hanya ${formatYearMonthShortId(start)}`;
  }
  const total = countInclusiveMonths(start, end);
  return `${formatYearMonthShortId(start)} – ${formatYearMonthShortId(end)} (${total} bln)`;
}

export function describeRuleValidityForMonth(
  rule: KafalahTanggunganRule,
  activeYm: string
): string {
  const start = normalizeYearMonth(rule.bulanMulai);
  const end = normalizeYearMonth(rule.bulanSelesai);
  const active = normalizeYearMonth(activeYm);
  if (!start || !active) return '';
  if (!end) {
    return start === active
      ? 'Mulai bulan ini · seterusnya'
      : `Mengikuti sejak ${formatYearMonthShortId(start)}`;
  }
  if (start === end) {
    return `Khusus ${formatYearMonthShortId(start)}`;
  }
  return `${formatYearMonthShortId(start)} – ${formatYearMonthShortId(end)}`;
}

export interface DaiMonthlyKafalahSummary {
  daiId: string;
  terminRule: KafalahTanggunganRule | null;
  penambahList: KafalahTanggunganRule[];
  totalPenambah: number;
  pengurangList: KafalahTanggunganRule[];
  totalPengurang: number;
  khususRule: KafalahTanggunganRule | null;
  khususList: KafalahTanggunganRule[];
  tanggunganList: KafalahTanggunganRule[];
  totalTanggungan: number;
  hasFullTanggungan: boolean;
  persaudaraanList: KafalahTanggunganRule[];
  totalPersaudaraan: number;
  hasFullPersaudaraan: boolean;
  allActiveRules: KafalahTanggunganRule[];
  hasAnyRule: boolean;
}

function pickMostRecentRule(list: KafalahTanggunganRule[]): KafalahTanggunganRule | null {
  if (list.length === 0) return null;
  const sorted = [...list].sort((a, b) => {
    const startCmp = compareYearMonth(b.bulanMulai, a.bulanMulai);
    if (startCmp !== 0) return startCmp;
    return String(b.updatedAt || b.createdAt || '').localeCompare(
      String(a.updatedAt || a.createdAt || '')
    );
  });
  return sorted[0] || null;
}

export function resolveDaiMonthKafalahRules(
  daiId: string,
  allRules: KafalahTanggunganRule[],
  targetYm: string
): DaiMonthlyKafalahSummary {
  const normId = String(daiId || '').trim().toUpperCase();
  const active = allRules.filter(
    (r) => String(r.daiId || '').trim().toUpperCase() === normId && isRuleActiveInMonth(r, targetYm)
  );

  const terminList = active.filter((r) => r.kategori === 'termin');
  const penambahList = active.filter((r) => r.kategori === 'penambah');
  const pengurangList = active.filter((r) => r.kategori === 'pengurang');
  const khususList = active.filter((r) => r.kategori === 'khusus');
  const tanggunganList = active.filter((r) => r.kategori === 'tanggungan');
  const persaudaraanList = active.filter((r) => r.kategori === 'persaudaraan');

  const terminRule = pickMostRecentRule(terminList);
  const khususRule = pickMostRecentRule(khususList);

  const totalPenambah = penambahList.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
  const totalPengurang = pengurangList.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
  const hasFullTanggungan = tanggunganList.some((r) => Boolean(r.isFullTanggungan));
  const hasFullPersaudaraan = persaudaraanList.some((r) => Boolean(r.isFullTanggungan));
  const totalTanggungan = tanggunganList.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);
  const totalPersaudaraan = persaudaraanList.reduce((sum, r) => sum + (Number(r.nominal) || 0), 0);

  return {
    daiId,
    terminRule,
    penambahList,
    totalPenambah,
    pengurangList,
    totalPengurang,
    khususRule,
    khususList,
    tanggunganList,
    totalTanggungan,
    hasFullTanggungan,
    persaudaraanList,
    totalPersaudaraan,
    hasFullPersaudaraan,
    allActiveRules: active,
    hasAnyRule: active.length > 0,
  };
}

/**
 * Menghentikan aturan yang berjalan dari bulan sebelumnya tepat pada bulan sebelum `stopAtYm`,
 * sehingga riwayat bulan-bulan sebelumnya tetap utuh.
 */
export function closeRuleBeforeMonth(
  rule: KafalahTanggunganRule,
  stopAtYm: string,
  actorLabel: string
): KafalahTanggunganRule {
  const prevYm = shiftYearMonth(stopAtYm, -1);
  return {
    ...rule,
    bulanSelesai: prevYm,
    updatedAt: new Date().toISOString().slice(0, 16).replace('T', ' '),
    updatedBy: actorLabel,
  };
}

export function normalizeKafalahTanggunganConfig(
  raw?: Partial<KafalahTanggunganConfig> | null
): KafalahTanggunganConfig {
  const cleanPihak = Array.isArray(raw?.pihakPenanggungOptions)
    ? Array.from(
        new Set(
          raw!.pihakPenanggungOptions
            .map((s) => String(s || '').trim())
            .filter(Boolean)
        )
      )
    : [];

  const cleanTerminOptions: TerminOptionItem[] = [];
  if (Array.isArray(raw?.terminOptions)) {
    raw!.terminOptions.forEach((item, idx) => {
      if (!item || typeof item !== 'object') return;
      const nama = String(item.nama || '').trim();
      if (!nama) return;
      const start = clampDayOfMonth(item.tanggalMulai, 1);
      const end = Math.max(start, clampDayOfMonth(item.tanggalSelesai, start));
      cleanTerminOptions.push({
        id: String(item.id || `TRM-${idx + 1}`).trim(),
        nama,
        tanggalMulai: start,
        tanggalSelesai: end,
      });
    });
  }

  const finalTerminOptions =
    cleanTerminOptions.length > 0
      ? cleanTerminOptions
      : DEFAULT_TERMIN_OPTIONS.map((t) => ({ ...t }));

  return {
    allowAdminEdit: Boolean(raw?.allowAdminEdit),
    allowAdminMuslimahEdit: Boolean(raw?.allowAdminMuslimahEdit),
    pihakPenanggungOptions:
      cleanPihak.length > 0 ? cleanPihak : [...DEFAULT_PIHAK_PENANGGUNG],
    terminOptions: finalTerminOptions,
    terminPresets: finalTerminOptions.map((t) => formatTerminOptionLabel(t)),
    updatedAt: raw?.updatedAt || '',
    updatedBy: raw?.updatedBy || '',
  };
}

export function parseRupiahInput(raw: string): number {
  const digits = String(raw || '').replace(/[^0-9]/g, '');
  if (!digits) return 0;
  const num = Number(digits);
  return Number.isFinite(num) ? Math.max(0, num) : 0;
}

export function formatRupiahInputValue(num: number): string {
  if (!num || num <= 0) return '';
  return Math.round(num).toLocaleString('id-ID');
}

export function sanitizeRule(raw: Partial<KafalahTanggunganRule>): KafalahTanggunganRule {
  const allowedCat: KafalahTanggunganCategory[] = [
    'termin',
    'penambah',
    'pengurang',
    'khusus',
    'tanggungan',
    'persaudaraan',
  ];
  const catRaw = String(raw.kategori || 'tanggungan').trim().toLowerCase() as KafalahTanggunganCategory;
  const kategori: KafalahTanggunganCategory = allowedCat.includes(catRaw) ? catRaw : 'tanggungan';

  const bulanMulai = normalizeYearMonth(raw.bulanMulai) || getCurrentYearMonth();
  let bulanSelesai = normalizeYearMonth(raw.bulanSelesai);
  if (bulanSelesai && bulanSelesai < bulanMulai) {
    bulanSelesai = bulanMulai;
  }

  const rawFull = (raw as Record<string, unknown>).isFullTanggungan;
  const parsedFull =
    rawFull === true ||
    rawFull === 1 ||
    ['ya', 'yes', 'true', '1', 'full', '100%', 'full 100%'].includes(
      String(rawFull || '').trim().toLowerCase()
    );
  const isFullTanggungan =
    parsedFull && (kategori === 'tanggungan' || kategori === 'persaudaraan');

  return {
    id: String(raw.id || `TKF-${Date.now()}-${Math.floor(Math.random() * 1000)}`),
    daiId: String(raw.daiId || '').trim(),
    namaDai: String(raw.namaDai || '').trim(),
    gender: String(raw.gender || '').toUpperCase() === 'P' ? 'P' : 'L',
    kategori,
    bulanMulai,
    bulanSelesai,
    nominal:
      kategori === 'termin' || isFullTanggungan
        ? 0
        : Math.max(0, Number(raw.nominal) || 0),
    isFullTanggungan,
    terminTanggal: String(raw.terminTanggal || '').trim(),
    pihakPenanggung: String(raw.pihakPenanggung || '').trim(),
    persaudaraanTingkat:
      String(raw.persaudaraanTingkat || '').toUpperCase() === 'DPW'
        ? 'DPW'
        : String(raw.persaudaraanTingkat || '').toUpperCase() === 'DPD'
          ? 'DPD'
          : '',
    persaudaraanKodeWilayah: String(raw.persaudaraanKodeWilayah || '').trim(),
    persaudaraanNamaWilayah: String(raw.persaudaraanNamaWilayah || '').trim(),
    persaudaraanProvinsi: String(raw.persaudaraanProvinsi || '').trim(),
    persaudaraanKabupaten: String(raw.persaudaraanKabupaten || '').trim(),
    keterangan: String(raw.keterangan || '').trim(),
    status: String(raw.status || 'Aktif') === 'Nonaktif' ? 'Nonaktif' : 'Aktif',
    createdAt: String(raw.createdAt || '').trim(),
    createdBy: String(raw.createdBy || '').trim(),
    updatedAt: String(raw.updatedAt || '').trim(),
    updatedBy: String(raw.updatedBy || '').trim(),
  };
}
