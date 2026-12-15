import type {
  GenderCode,
  KafalahTariffConfig,
  KaryaUnggulanTariffItem,
  KinerjaIndicatorWeightItem,
  KinerjaLevelColor,
  KinerjaLevelTier,
  KinerjaReportRecord,
  KinerjaScoringConfig,
} from '../types/sapadai';

/**
 * Default Bobot Indikator Kinerja (persis seperti referensi pengguna:
 * Total Prioritas = 35, Total Bobot = 1,00, Total Nilai = 100,00).
 * Catatan: Karya Unggulan (5 poin) TERPISAH sepenuhnya di bagian nominal kafalah
 * dan TIDAK pernah dimasukkan ke perhitungan Nilai Kinerja (0-100).
 */
export const DEFAULT_KINERJA_INDICATORS: KinerjaIndicatorWeightItem[] = [
  {
    key: 'waktu_berkantor_jam',
    label: 'Berkantor',
    satuan: 'Jam',
    target: 108,
    prioritas: 5,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c1_halaqah',
    label: 'Halakah Tarbiah',
    satuan: 'Halaqah',
    target: 4,
    prioritas: 8,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c1_aktif',
    label: 'Peserta Halakah Tarbiah Aktif',
    satuan: 'Orang',
    target: 40,
    prioritas: 8,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c2_total_halaqah',
    label: "Halakah Qur'an",
    satuan: 'Halaqah',
    target: 3,
    prioritas: 3,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c2_total_aktif',
    label: "Peserta Halakah Qur'an Aktif",
    satuan: 'Orang',
    target: 30,
    prioritas: 3,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'khotbah_jumat',
    label: 'Khotbah Jumat',
    satuan: 'Kali',
    target: 3,
    prioritas: 2,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'taklim_tablig',
    label: 'Dakwah Umum',
    satuan: 'Kali',
    target: 4,
    prioritas: 4,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  {
    key: 'silaturahmi_eksternal_jml',
    label: 'Silaturahmi Eksternal',
    satuan: 'Kali',
    target: 4,
    prioritas: 2,
    aktif: true,
    berlakuUntuk: 'semua',
  },
  // Indikator angka tambahan dari formulir laporan (default nonaktif / prioritas 0 agar total awal persis 35)
  {
    key: 'sharing_dai_jml',
    label: 'Sharing Sesama Dai',
    satuan: 'Kali',
    target: 2,
    prioritas: 0,
    aktif: false,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c1_peserta',
    label: 'Total Peserta Halakah Tarbiah',
    satuan: 'Orang',
    target: 45,
    prioritas: 0,
    aktif: false,
    berlakuUntuk: 'semua',
  },
  {
    key: 'c2_total_peserta',
    label: "Total Peserta Halakah Qur'an",
    satuan: 'Orang',
    target: 35,
    prioritas: 0,
    aktif: false,
    berlakuUntuk: 'semua',
  },
  {
    key: 'silaturahmi_internal_jml',
    label: 'Silaturahmi Internal',
    satuan: 'Kali',
    target: 4,
    prioritas: 0,
    aktif: false,
    berlakuUntuk: 'semua',
  },
];

export const DEFAULT_KINERJA_LEVELS: KinerjaLevelTier[] = [
  {
    id: 'level_1',
    urutan: 1,
    nama: 'Level 1 — Sangat Baik (Mumtaz)',
    minScore: 85,
    maxScore: 100,
    color: 'emerald',
    keterangan: 'Capaian kinerja sangat optimal melampaui standar utama.',
  },
  {
    id: 'level_2',
    urutan: 2,
    nama: 'Level 2 — Baik (Jayyid Jiddan)',
    minScore: 70,
    maxScore: 84.99,
    color: 'sky',
    keterangan: 'Capaian kinerja baik dan stabil memenuhi sebagian besar target.',
  },
  {
    id: 'level_3',
    urutan: 3,
    nama: 'Level 3 — Cukup (Jayyid)',
    minScore: 50,
    maxScore: 69.99,
    color: 'amber',
    keterangan: 'Capaian kinerja cukup, perlu penguatan pada beberapa indikator.',
  },
  {
    id: 'level_4',
    urutan: 4,
    nama: 'Level 4 — Perlu Pembinaan',
    minScore: 0,
    maxScore: 49.99,
    color: 'rose',
    keterangan: 'Capaian kinerja masih rendah dan memerlukan pendampingan khusus.',
  },
];

export const DEFAULT_KARYA_UNGGULAN_TARIFFS: KaryaUnggulanTariffItem[] = [
  {
    key: 'a1_jml',
    kode: 'A1',
    label: "Mencetak Pengajar Al-Qur'an",
    satuan: 'Orang',
    nominalRp: 100000,
    aktif: true,
  },
  {
    key: 'a2_jml',
    kode: 'A2',
    label: 'Mencetak Murabbi',
    satuan: 'Orang',
    nominalRp: 150000,
    aktif: true,
  },
  {
    key: 'a3_jml',
    kode: 'A3',
    label: "Mencetak Dai / Da'iyah",
    satuan: 'Orang',
    nominalRp: 200000,
    aktif: true,
  },
  {
    key: 'a4_jml',
    kode: 'A4',
    label: 'Membuka Halaqah Tarbiyah Baru',
    satuan: 'Halaqah',
    nominalRp: 150000,
    aktif: true,
  },
  {
    key: 'a5_jml',
    kode: 'A5',
    label: 'Merekrut Camaba STIBA / Sekolah Dai',
    satuan: 'Orang',
    nominalRp: 100000,
    aktif: true,
  },
];

export const DEFAULT_KAFALAH_TARIFF_CONFIG: KafalahTariffConfig = {
  kafalahPokokRp: 1000000,
  tunjanganKinerjaPerPoinRp: 10000,
  tunjanganIstriRp: 100000,
  tunjanganAnakRp: 75000,
  batasMaksimalKafalahRp: 3500000,
  showRincianKafalahToDai: false,
  requireVerifiedForNilaiAndKafalah: false,
  tunjanganAmanah: {},
  tunjanganWilayah: {},
};

function sanitizeNominalMap(raw?: Record<string, unknown> | null): Record<string, number> {
  const result: Record<string, number> = {};
  if (!raw || typeof raw !== 'object') return result;
  Object.keys(raw).forEach((k) => {
    const cleanKey = String(k || '').trim();
    if (!cleanKey) return;
    const val = Math.max(0, Math.round(Number(raw[k]) || 0));
    if (val > 0) {
      result[cleanKey] = val;
    }
  });
  return result;
}

export function normalizeKafalahTariffConfig(
  raw?: Partial<KafalahTariffConfig> | null
): KafalahTariffConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      ...DEFAULT_KAFALAH_TARIFF_CONFIG,
      tunjanganAmanah: {},
      tunjanganWilayah: {},
    };
  }
  return {
    kafalahPokokRp:
      raw.kafalahPokokRp !== undefined && Number.isFinite(Number(raw.kafalahPokokRp))
        ? Math.max(0, Math.round(Number(raw.kafalahPokokRp)))
        : DEFAULT_KAFALAH_TARIFF_CONFIG.kafalahPokokRp,
    tunjanganKinerjaPerPoinRp:
      raw.tunjanganKinerjaPerPoinRp !== undefined &&
      Number.isFinite(Number(raw.tunjanganKinerjaPerPoinRp))
        ? Math.max(0, Math.round(Number(raw.tunjanganKinerjaPerPoinRp)))
        : DEFAULT_KAFALAH_TARIFF_CONFIG.tunjanganKinerjaPerPoinRp,
    tunjanganIstriRp:
      raw.tunjanganIstriRp !== undefined && Number.isFinite(Number(raw.tunjanganIstriRp))
        ? Math.max(0, Math.round(Number(raw.tunjanganIstriRp)))
        : DEFAULT_KAFALAH_TARIFF_CONFIG.tunjanganIstriRp,
    tunjanganAnakRp:
      raw.tunjanganAnakRp !== undefined && Number.isFinite(Number(raw.tunjanganAnakRp))
        ? Math.max(0, Math.round(Number(raw.tunjanganAnakRp)))
        : DEFAULT_KAFALAH_TARIFF_CONFIG.tunjanganAnakRp,
    batasMaksimalKafalahRp:
      raw.batasMaksimalKafalahRp !== undefined &&
      Number.isFinite(Number(raw.batasMaksimalKafalahRp))
        ? Math.max(0, Math.round(Number(raw.batasMaksimalKafalahRp)))
        : DEFAULT_KAFALAH_TARIFF_CONFIG.batasMaksimalKafalahRp,
    showRincianKafalahToDai:
      typeof raw.showRincianKafalahToDai === 'boolean'
        ? raw.showRincianKafalahToDai
        : DEFAULT_KAFALAH_TARIFF_CONFIG.showRincianKafalahToDai,
    requireVerifiedForNilaiAndKafalah:
      typeof raw.requireVerifiedForNilaiAndKafalah === 'boolean'
        ? raw.requireVerifiedForNilaiAndKafalah
        : Boolean(DEFAULT_KAFALAH_TARIFF_CONFIG.requireVerifiedForNilaiAndKafalah),
    tunjanganAmanah: sanitizeNominalMap(raw.tunjanganAmanah),
    tunjanganWilayah: sanitizeNominalMap(raw.tunjanganWilayah),
  };
}

export const DEFAULT_KINERJA_SCORING_CONFIG: KinerjaScoringConfig = {
  indicators: DEFAULT_KINERJA_INDICATORS,
  levels: DEFAULT_KINERJA_LEVELS,
  karyaUnggulan: DEFAULT_KARYA_UNGGULAN_TARIFFS,
  capIndicatorAt100: true,
  kafalahTariff: DEFAULT_KAFALAH_TARIFF_CONFIG,
};

export function normalizeKinerjaScoringConfig(raw?: Partial<KinerjaScoringConfig> | null): KinerjaScoringConfig {
  if (!raw || typeof raw !== 'object') {
    return {
      indicators: DEFAULT_KINERJA_INDICATORS.map((i) => ({ ...i })),
      levels: DEFAULT_KINERJA_LEVELS.map((l) => ({ ...l })),
      karyaUnggulan: DEFAULT_KARYA_UNGGULAN_TARIFFS.map((k) => ({ ...k })),
      capIndicatorAt100: true,
      kafalahTariff: normalizeKafalahTariffConfig(null),
    };
  }

  // Merge indicators keeping any user edits and appending any missing defaults
  const incomingInd = Array.isArray(raw.indicators) ? raw.indicators : [];
  const indByKey = new Map<string, KinerjaIndicatorWeightItem>();
  incomingInd.forEach((item) => {
    if (item && item.key) {
      indByKey.set(String(item.key), {
        key: item.key,
        label: String(item.label || item.key),
        satuan: String(item.satuan || ''),
        target: Math.max(0, Number(item.target) || 0),
        prioritas: Math.max(0, Number(item.prioritas) || 0),
        aktif: item.aktif !== false && (Number(item.prioritas) || 0) > 0,
        berlakuUntuk:
          item.berlakuUntuk === 'dai' || item.berlakuUntuk === 'daiyah' ? item.berlakuUntuk : 'semua',
      });
    }
  });
  const mergedIndicators: KinerjaIndicatorWeightItem[] = DEFAULT_KINERJA_INDICATORS.map((def) => {
    const found = indByKey.get(String(def.key));
    if (found) {
      indByKey.delete(String(def.key));
      return {
        ...def,
        ...found,
        label: found.label || def.label,
        satuan: found.satuan || def.satuan,
      };
    }
    return { ...def };
  });
  indByKey.forEach((extra) => mergedIndicators.push(extra));

  // Merge 4 levels strictly
  const incomingLevels = Array.isArray(raw.levels) && raw.levels.length === 4 ? raw.levels : DEFAULT_KINERJA_LEVELS;
  const mergedLevels: KinerjaLevelTier[] = incomingLevels.map((lvl, idx) => {
    const fallback = DEFAULT_KINERJA_LEVELS[idx] || DEFAULT_KINERJA_LEVELS[0];
    return {
      id: String(lvl.id || fallback.id),
      urutan: Number(lvl.urutan || idx + 1),
      nama: String(lvl.nama || fallback.nama),
      minScore: Math.max(0, Math.min(100, Number(lvl.minScore ?? fallback.minScore))),
      maxScore: Math.max(0, Math.min(100, Number(lvl.maxScore ?? fallback.maxScore))),
      color: (lvl.color as KinerjaLevelColor) || fallback.color,
      keterangan: String(lvl.keterangan ?? fallback.keterangan ?? ''),
    };
  });

  // Merge 5 Karya Unggulan tariffs
  const incomingKu = Array.isArray(raw.karyaUnggulan) ? raw.karyaUnggulan : [];
  const kuByKey = new Map<string, KaryaUnggulanTariffItem>();
  incomingKu.forEach((k) => {
    if (k && k.key) {
      kuByKey.set(String(k.key), {
        key: k.key,
        kode: String(k.kode || ''),
        label: String(k.label || k.key),
        satuan: String(k.satuan || 'Orang'),
        nominalRp: Math.max(0, Number(k.nominalRp) || 0),
        aktif: k.aktif !== false,
      });
    }
  });
  const mergedKu: KaryaUnggulanTariffItem[] = DEFAULT_KARYA_UNGGULAN_TARIFFS.map((def) => {
    const found = kuByKey.get(def.key);
    return found
      ? {
          ...def,
          ...found,
          kode: found.kode || def.kode,
          label: found.label || def.label,
          satuan: found.satuan || def.satuan,
        }
      : { ...def };
  });

  return {
    indicators: mergedIndicators,
    levels: mergedLevels,
    karyaUnggulan: mergedKu,
    capIndicatorAt100: raw.capIndicatorAt100 !== false,
    kafalahTariff: normalizeKafalahTariffConfig(raw.kafalahTariff),
    updatedAt: raw.updatedAt,
    updatedBy: raw.updatedBy,
  };
}

export interface IndicatorWeightComputed extends KinerjaIndicatorWeightItem {
  bobot: number; // 0..1 (e.g., 0.142857)
  nilaiMaks: number; // 0..100 (e.g., 14.2857)
}

export function computeIndicatorWeights(
  indicators: KinerjaIndicatorWeightItem[],
  gender?: GenderCode
): {
  items: IndicatorWeightComputed[];
  totalPrioritas: number;
  totalBobot: number;
  totalNilaiMaks: number;
} {
  const isApplicable = (item: KinerjaIndicatorWeightItem) => {
    if (!item.aktif || item.prioritas <= 0) return false;
    if (!gender) return true;
    if (item.berlakuUntuk === 'dai') return gender === 'L';
    if (item.berlakuUntuk === 'daiyah') return gender === 'P';
    return true;
  };

  const totalPrioritas = indicators.reduce((sum, item) => sum + (isApplicable(item) ? item.prioritas : 0), 0);

  const items: IndicatorWeightComputed[] = indicators.map((item) => {
    const active = isApplicable(item);
    const bobot = active && totalPrioritas > 0 ? item.prioritas / totalPrioritas : 0;
    const nilaiMaks = bobot * 100;
    return {
      ...item,
      bobot,
      nilaiMaks,
    };
  });

  const totalBobot = items.reduce((s, i) => s + i.bobot, 0);
  const totalNilaiMaks = items.reduce((s, i) => s + i.nilaiMaks, 0);

  return { items, totalPrioritas, totalBobot, totalNilaiMaks };
}

export interface IndicatorScoreBreakdown {
  key: keyof KinerjaReportRecord;
  label: string;
  satuan: string;
  aktual: number;
  aktualDihitung: number;
  isCapped: boolean;
  target: number;
  prioritas: number;
  bobot: number;
  nilaiMaks: number;
  capaianPct: number; // 0..100 (or >100 if uncapped)
  skor: number; // 0..nilaiMaks
  aktif: boolean;
}

export interface KaryaUnggulanScoreBreakdown {
  key: 'a1_jml' | 'a2_jml' | 'a3_jml' | 'a4_jml' | 'a5_jml';
  kode: string;
  label: string;
  satuan: string;
  jumlah: number;
  nominalRp: number;
  subtotalRp: number;
  aktif: boolean;
}

export interface KinerjaEvaluationResult {
  totalNilai: number; // strictly 0..100 (2 decimals)
  level: KinerjaLevelTier;
  indicatorBreakdown: IndicatorScoreBreakdown[];
  // Terpisah sepenuhnya dari Nilai Kinerja (hanya untuk perhitungan kafalah):
  karyaUnggulanBreakdown: KaryaUnggulanScoreBreakdown[];
  totalKaryaUnggulanItem: number;
  totalKaryaUnggulanRp: number;
}

export function toSafeNumber(val: unknown): number {
  if (typeof val === 'number') return Number.isFinite(val) ? val : 0;
  const cleaned = String(val ?? '')
    .trim()
    .replace(',', '.')
    .replace(/[^0-9.-]/g, '');
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : 0;
}

export function resolveLevelForScore(score: number, levels: KinerjaLevelTier[]): KinerjaLevelTier {
  const safeLevels = levels.length > 0 ? levels : DEFAULT_KINERJA_LEVELS;
  const rounded = Math.round(Math.max(0, Math.min(100, score)) * 100) / 100;
  // Sort by minScore descending so upper boundaries match cleanly
  const sorted = [...safeLevels].sort((a, b) => b.minScore - a.minScore);
  for (const tier of sorted) {
    if (rounded >= tier.minScore && rounded <= tier.maxScore + 0.009) {
      return tier;
    }
  }
  for (const tier of sorted) {
    if (rounded >= tier.minScore) return tier;
  }
  return sorted[sorted.length - 1];
}

export function evaluateKinerjaReport(
  report: KinerjaReportRecord | null | undefined,
  config: KinerjaScoringConfig,
  gender?: GenderCode,
  options?: { forceCapAt100?: boolean }
): KinerjaEvaluationResult {
  const { items } = computeIndicatorWeights(config.indicators, gender);
  const shouldCap = options?.forceCapAt100 === true ? true : config.capIndicatorAt100;

  const indicatorBreakdown: IndicatorScoreBreakdown[] = items.map((ind) => {
    const aktual = report ? Math.max(0, toSafeNumber(report[ind.key])) : 0;
    const isCapped = shouldCap && ind.target > 0 && aktual > ind.target;
    const aktualDihitung = isCapped ? ind.target : aktual;
    const rawRatio = ind.target > 0 ? aktual / ind.target : 0;
    const effectiveRatio =
      ind.target > 0
        ? shouldCap
          ? Math.min(1, Math.max(0, aktualDihitung / ind.target))
          : Math.max(0, rawRatio)
        : 0;
    const skor = ind.bobot > 0 ? effectiveRatio * ind.nilaiMaks : 0;
    return {
      key: ind.key,
      label: ind.label,
      satuan: ind.satuan,
      aktual,
      aktualDihitung,
      isCapped,
      target: ind.target,
      prioritas: ind.prioritas,
      bobot: ind.bobot,
      nilaiMaks: ind.nilaiMaks,
      capaianPct: Math.round(rawRatio * 1000) / 10,
      skor: Math.round(skor * 100) / 100,
      aktif: ind.bobot > 0,
    };
  });

  const rawTotal = indicatorBreakdown.reduce((s, b) => s + b.skor, 0);
  const totalNilai = Math.round(Math.max(0, Math.min(100, rawTotal)) * 100) / 100;
  const level = resolveLevelForScore(totalNilai, config.levels);

  // Bagian 2: Karya Unggulan — TERPISAH, langsung dikali nominal Rp untuk kafalah
  const karyaUnggulanBreakdown: KaryaUnggulanScoreBreakdown[] = config.karyaUnggulan.map((ku) => {
    const jumlah = report ? Math.max(0, Math.floor(toSafeNumber(report[ku.key]))) : 0;
    const subtotalRp = ku.aktif ? jumlah * Math.max(0, ku.nominalRp) : 0;
    return {
      key: ku.key,
      kode: ku.kode,
      label: ku.label,
      satuan: ku.satuan,
      jumlah,
      nominalRp: ku.nominalRp,
      subtotalRp,
      aktif: ku.aktif,
    };
  });

  const totalKaryaUnggulanItem = karyaUnggulanBreakdown.reduce((s, k) => s + k.jumlah, 0);
  const totalKaryaUnggulanRp = karyaUnggulanBreakdown.reduce((s, k) => s + k.subtotalRp, 0);

  return {
    totalNilai,
    level,
    indicatorBreakdown,
    karyaUnggulanBreakdown,
    totalKaryaUnggulanItem,
    totalKaryaUnggulanRp,
  };
}

/* ============================================================================
   PARSING & SORTING BULAN LAPORAN (MULAI OKTOBER 2026 KE DEPAN)
   ============================================================================ */

const ID_MONTH_FULL_NAMES = [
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

const ID_MONTH_SHORT_NAMES = [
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

const MONTH_NAME_TO_INDEX: Record<string, number> = {
  januari: 0,
  jan: 0,
  februari: 1,
  feb: 1,
  pebruari: 1,
  maret: 2,
  mar: 2,
  april: 3,
  apr: 3,
  mei: 4,
  may: 4,
  juni: 5,
  jun: 5,
  juli: 6,
  jul: 6,
  agustus: 7,
  agu: 7,
  agt: 7,
  aug: 7,
  september: 8,
  sep: 8,
  sept: 8,
  oktober: 9,
  okt: 9,
  oct: 9,
  november: 10,
  nov: 10,
  nopember: 10,
  desember: 11,
  des: 11,
  dec: 11,
};

/** Oktober 2026 = 2026 * 12 + 9 = 24321 */
export const TREND_START_YEAR = 2026;
export const TREND_START_MONTH_INDEX = 9; // Oktober (0-based)
export const TREND_START_ORDINAL = TREND_START_YEAR * 12 + TREND_START_MONTH_INDEX;

export interface ParsedBulanInfo {
  label: string; // e.g., "Oktober 2026"
  shortLabel: string; // e.g., "Okt 2026"
  year: number;
  monthIndex: number; // 0..11
  ordinal: number; // year * 12 + monthIndex
}

export function parseBulanLaporan(raw: string): ParsedBulanInfo | null {
  const s = String(raw || '').trim();
  if (!s) return null;

  // Format YYYY-MM
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})$/);
  if (isoMatch) {
    const yr = Number(isoMatch[1]);
    const mo = Number(isoMatch[2]) - 1;
    if (yr >= 2000 && mo >= 0 && mo <= 11) {
      return {
        label: `${ID_MONTH_FULL_NAMES[mo]} ${yr}`,
        shortLabel: `${ID_MONTH_SHORT_NAMES[mo]} ${yr}`,
        year: yr,
        monthIndex: mo,
        ordinal: yr * 12 + mo,
      };
    }
  }

  // Format "Oktober 2026" / "Okt 2026"
  const parts = s.replace(/[-,/]+/g, ' ').trim().split(/\s+/);
  if (parts.length >= 2) {
    const mIdx = MONTH_NAME_TO_INDEX[parts[0].toLowerCase()];
    const yr = Number(parts[1]);
    if (mIdx !== undefined && Number.isFinite(yr) && yr >= 2000 && yr <= 2100) {
      return {
        label: `${ID_MONTH_FULL_NAMES[mIdx]} ${yr}`,
        shortLabel: `${ID_MONTH_SHORT_NAMES[mIdx]} ${yr}`,
        year: yr,
        monthIndex: mIdx,
        ordinal: yr * 12 + mIdx,
      };
    }
  }
  return null;
}

/**
 * Membangun urutan bulan kronologis MULAI OKTOBER 2026 hingga bulan terbaru
 * yang ada di daftar laporan maupun daftar bulan yang dikonfigurasi.
 */
export function buildTrendMonthsFromOct2026(
  configuredMonths: string[],
  reports: KinerjaReportRecord[]
): ParsedBulanInfo[] {
  let maxOrdinal = TREND_START_ORDINAL;
  const seenOrdinals = new Set<number>();

  const collect = (raw: string) => {
    const parsed = parseBulanLaporan(raw);
    if (!parsed) return;
    if (parsed.ordinal >= TREND_START_ORDINAL) {
      seenOrdinals.add(parsed.ordinal);
      if (parsed.ordinal > maxOrdinal) maxOrdinal = parsed.ordinal;
    }
  };

  configuredMonths.forEach(collect);
  reports.forEach((r) => collect(r.bulan_laporan));

  // Juga sertakan minimal sampai bulan berjalan apabila >= Oktober 2026
  const now = new Date();
  const nowOrd = now.getFullYear() * 12 + now.getMonth();
  if (nowOrd >= TREND_START_ORDINAL && nowOrd <= maxOrdinal + 1) {
    if (nowOrd > maxOrdinal) maxOrdinal = nowOrd;
  }

  const result: ParsedBulanInfo[] = [];
  for (let ord = TREND_START_ORDINAL; ord <= maxOrdinal; ord++) {
    const year = Math.floor(ord / 12);
    const monthIndex = ord % 12;
    result.push({
      label: `${ID_MONTH_FULL_NAMES[monthIndex]} ${year}`,
      shortLabel: `${ID_MONTH_SHORT_NAMES[monthIndex]} ${year}`,
      year,
      monthIndex,
      ordinal: ord,
    });
  }
  return result;
}

export function getLevelColorClasses(color: KinerjaLevelColor): {
  bg: string;
  text: string;
  border: string;
  hex: string;
} {
  switch (color) {
    case 'emerald':
      return {
        bg: 'rgba(16,185,129,0.14)',
        text: '#047857',
        border: 'rgba(16,185,129,0.35)',
        hex: '#10b981',
      };
    case 'sky':
      return {
        bg: 'rgba(14,165,233,0.14)',
        text: '#0369a1',
        border: 'rgba(14,165,233,0.35)',
        hex: '#0ea5e9',
      };
    case 'amber':
      return {
        bg: 'rgba(245,158,11,0.16)',
        text: '#b45309',
        border: 'rgba(245,158,11,0.38)',
        hex: '#f59e0b',
      };
    case 'violet':
      return {
        bg: 'rgba(139,92,246,0.14)',
        text: '#6d28d9',
        border: 'rgba(139,92,246,0.35)',
        hex: '#8b5cf6',
      };
    case 'rose':
    default:
      return {
        bg: 'rgba(244,63,94,0.14)',
        text: '#be123c',
        border: 'rgba(244,63,94,0.35)',
        hex: '#f43f5e',
      };
  }
}

export function formatScoreId(val: number): string {
  return (Number.isFinite(val) ? val : 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatWeightId(val: number): string {
  return (Number.isFinite(val) ? val : 0).toLocaleString('id-ID', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}
