import type {
  DpdMasterEntry,
  DpwDpdMasterSyncData,
  DpwMasterEntry,
  KafalahPenyaluranItem,
  KafalahRecord,
  KafalahTanggunganRule,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  LeaveRequest,
  PlacementHistoryItem,
  UserAccount,
} from '../types/sapadai';
import { roundToRibuan } from './formatters';
import {
  buildLatestReportMaps,
  computeDaiMonthlyKafalah,
  type DaiKafalahCalculationRow,
} from './kafalahCalculation';
import { formatYearMonthId } from './kafalahTanggunganHelpers';
import { isActiveDaiStatus } from './kinerjaHelpers';
import {
  evaluateKinerjaReport,
  normalizeKinerjaScoringConfig,
  type KinerjaEvaluationResult,
} from './kinerjaScoring';

const SHORT_MONTHS_ID = [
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

export function formatShortYmLabel(ym: string): string {
  const parts = String(ym || '').split('-');
  if (parts.length !== 2) return ym;
  const year = Number(parts[0]);
  const mIdx = Number(parts[1]) - 1;
  if (!year || mIdx < 0 || mIdx > 11) return ym;
  return `${SHORT_MONTHS_ID[mIdx]} ${year}`;
}

export function normalizeRegionLabel(raw?: string | null, fallback = 'Belum Diisi'): string {
  const cleaned = String(raw || '')
    .trim()
    .replace(/\s+/g, ' ');
  return cleaned || fallback;
}

export type PlacementCategory = 'dpd' | 'non_dpd' | 'dpw' | 'non_dpw' | 'lainnya';
export type SubRegionType = 'dpd' | 'non_dpd' | 'dpw_direct' | 'non_dpw_direct' | 'unit_lain';

export function isEmptyKabupatenValue(raw?: string | null): boolean {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/\s+/g, ' ');
  if (!cleaned) return true;
  return (
    cleaned === '-' ||
    cleaned === '—' ||
    cleaned === 'belum diisi' ||
    cleaned === 'belum diatur' ||
    cleaned === 'tidak ada' ||
    cleaned === 'n/a' ||
    cleaned === 'kosong'
  );
}

function normalizeNameKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[.,]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKabExactKey(raw?: string | null): string {
  const n = normalizeNameKey(raw);
  return n
    .replace(/^kabupaten\s+/, 'kab ')
    .replace(/^kab\s+/, 'kab ')
    .replace(/^kota\s+adm\s+/, 'kota ')
    .replace(/^kota\s+administrasi\s+/, 'kota ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKabLooseKey(raw?: string | null): string {
  return normalizeKabExactKey(raw)
    .replace(/^(kab|kota)\s+/, '')
    .trim();
}

function extractProvCodeFromWilayah(idWilayah?: string | null): string {
  const s = String(idWilayah || '').trim().replace(/^'+/, '');
  if (!s) return '';
  const mDot = s.match(/^(\d{1,2})(?:\.|$)/);
  if (mDot) return mDot[1].length === 1 ? `0${mDot[1]}` : mDot[1];
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 2) return digits.slice(0, 2);
  return '';
}

function extractKabCodeFromWilayah(idWilayah?: string | null): string {
  const s = String(idWilayah || '').trim().replace(/^'+/, '');
  if (!s) return '';
  const mDot = s.match(/^(\d{1,2})\.(\d{1,2})/);
  if (mDot) {
    const p = mDot[1].length === 1 ? `0${mDot[1]}` : mDot[1];
    const k = mDot[2].length === 1 ? `0${mDot[2]}` : mDot[2];
    return `${p}.${k}`;
  }
  const digits = s.replace(/\D/g, '');
  if (digits.length >= 4) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 4)}`;
  }
  return '';
}

export interface DpwDpdMasterLookup {
  hasMaster: boolean;
  lookupDpw: (provinsi?: string | null, idWilayah?: string | null) => DpwMasterEntry | null;
  lookupDpd: (
    provinsi?: string | null,
    kabupaten?: string | null,
    idWilayah?: string | null
  ) => DpdMasterEntry | null;
}

export function createDpwDpdMasterLookup(
  master?: DpwDpdMasterSyncData | null
): DpwDpdMasterLookup {
  const dpwList = Array.isArray(master?.dpwList) ? master.dpwList : [];
  const dpdList = Array.isArray(master?.dpdList) ? master.dpdList : [];
  const hasMaster = Boolean(master?.config?.enabled !== false && (dpwList.length > 0 || dpdList.length > 0));

  const dpwByCode = new Map<string, DpwMasterEntry>();
  const dpwByName = new Map<string, DpwMasterEntry>();
  dpwList.forEach((item) => {
    const code = extractProvCodeFromWilayah(item.id);
    if (code) dpwByCode.set(code, item);
    const pKey = normalizeNameKey(item.provinsi);
    if (pKey) dpwByName.set(pKey, item);
  });

  const dpdByCode = new Map<string, DpdMasterEntry>();
  const dpdByProvKabExact = new Map<string, DpdMasterEntry>();
  const dpdByProvKabLoose = new Map<string, DpdMasterEntry>();
  const dpdByKabExact = new Map<string, DpdMasterEntry>();

  dpdList.forEach((item) => {
    const code = extractKabCodeFromWilayah(item.id);
    if (code) dpdByCode.set(code, item);
    const pKey = normalizeNameKey(item.provinsi);
    const kExact = normalizeKabExactKey(item.kabupaten);
    const kLoose = normalizeKabLooseKey(item.kabupaten);
    if (pKey && kExact) dpdByProvKabExact.set(`${pKey}::${kExact}`, item);
    if (pKey && kLoose && !dpdByProvKabLoose.has(`${pKey}::${kLoose}`)) {
      dpdByProvKabLoose.set(`${pKey}::${kLoose}`, item);
    }
    if (kExact && !dpdByKabExact.has(kExact)) {
      dpdByKabExact.set(kExact, item);
    }
  });

  return {
    hasMaster,
    lookupDpw(provinsi, idWilayah) {
      if (!hasMaster) return null;
      const code = extractProvCodeFromWilayah(idWilayah);
      if (code && dpwByCode.has(code)) return dpwByCode.get(code)!;
      const pKey = normalizeNameKey(provinsi);
      if (pKey && dpwByName.has(pKey)) return dpwByName.get(pKey)!;
      return null;
    },
    lookupDpd(provinsi, kabupaten, idWilayah) {
      if (!hasMaster) return null;
      const code = extractKabCodeFromWilayah(idWilayah);
      if (code && dpdByCode.has(code)) return dpdByCode.get(code)!;
      if (isEmptyKabupatenValue(kabupaten)) return null;
      const pKey = normalizeNameKey(provinsi);
      const kExact = normalizeKabExactKey(kabupaten);
      if (pKey && kExact && dpdByProvKabExact.has(`${pKey}::${kExact}`)) {
        return dpdByProvKabExact.get(`${pKey}::${kExact}`)!;
      }
      const kLoose = normalizeKabLooseKey(kabupaten);
      if (pKey && kLoose && dpdByProvKabLoose.has(`${pKey}::${kLoose}`)) {
        return dpdByProvKabLoose.get(`${pKey}::${kLoose}`)!;
      }
      if (kExact && dpdByKabExact.has(kExact)) {
        return dpdByKabExact.get(kExact)!;
      }
      return null;
    },
  };
}

/**
 * Mengklasifikasikan unit penempatan Dai/Daiyah secara tegas & otomatis:
 * - Unit DPW / MWW -> cek database master DPW realtime ('dpw' jika terbentuk, 'non_dpw' jika belum).
 * - Unit DPD / MWD (dan sub-unit DPC/MWC/DPR/MWR) dengan Kab/Kota valid -> cek database master DPD realtime
 *   ('dpd' jika terbentuk, 'non_dpd' jika belum terbentuk).
 * - Unit lainnya (DPP, MWP, Pendidikan/Ponpes WI, STIBA, WIZ, Lajnah Dai, Eksternal, dll)
 *   TIDAK diubah sama sekali dan tetap dikategorikan sebagai 'lainnya'.
 */
export function classifyPlacementUnit(
  unitPenempatan?: string | null,
  kabupatenRaw?: string | null,
  opts?: {
    provinsi?: string | null;
    idWilayah?: string | null;
    masterLookup?: DpwDpdMasterLookup | null;
  }
): PlacementCategory {
  const u = String(unitPenempatan || '')
    .trim()
    .toUpperCase()
    .replace(/\s+/g, ' ');
  const hasValidKab = !isEmptyKabupatenValue(kabupatenRaw);
  const lookup = opts?.masterLookup || null;

  if (u === 'DPW' || u === 'MWW' || u === 'NON DPW' || u === 'NON-DPW') {
    if (lookup && lookup.hasMaster) {
      const dpwMatch = lookup.lookupDpw(opts?.provinsi, opts?.idWilayah);
      if (dpwMatch) {
        return dpwMatch.isFormed ? 'dpw' : 'non_dpw';
      }
    }
    return u.startsWith('NON') ? 'non_dpw' : 'dpw';
  }

  const isLegacyNonDpd =
    u === 'NON DPD' ||
    u === 'NON-DPD' ||
    u === 'NONDPD' ||
    u === 'NON MWD' ||
    u === 'NON-MWD' ||
    u === 'NONMWD' ||
    u.startsWith('NON DPD') ||
    u.startsWith('NON-DPD') ||
    u.includes('NON DPD') ||
    u.includes('NON-DPD') ||
    u.includes('RINTISAN');

  const isStructuralDpdUnit =
    u === 'DPD' || u === 'MWD' || u === 'DPC' || u === 'MWC' || u === 'DPR' || u === 'MWR';

  if ((isStructuralDpdUnit || isLegacyNonDpd) && hasValidKab) {
    if (lookup && lookup.hasMaster) {
      const dpdMatch = lookup.lookupDpd(opts?.provinsi, kabupatenRaw, opts?.idWilayah);
      if (dpdMatch) {
        return dpdMatch.isFormed ? 'dpd' : 'non_dpd';
      }
    }
    return isLegacyNonDpd ? 'non_dpd' : 'dpd';
  }

  if (isLegacyNonDpd) {
    return 'non_dpd';
  }

  return 'lainnya';
}

export function getPlacementCategoryLabel(category: PlacementCategory): string {
  switch (category) {
    case 'dpd':
      return 'DPD';
    case 'non_dpd':
      return 'Non DPD';
    case 'dpw':
      return 'DPW';
    case 'non_dpw':
      return 'Non DPW';
    default:
      return 'Unit Lain';
  }
}

export function getSubRegionTypeLabel(type?: SubRegionType): string {
  switch (type) {
    case 'dpd':
      return 'DPD';
    case 'non_dpd':
      return 'Non DPD';
    case 'dpw_direct':
      return 'DPW';
    case 'non_dpw_direct':
      return 'Non DPW';
    case 'unit_lain':
      return 'Unit Lain';
    default:
      return 'DPD';
  }
}

export interface DpwDpdDaiDetailRow {
  daiId: string;
  namaDai: string;
  gender: 'L' | 'P';
  statusKeaktifan: string;
  isAktif: boolean;
  provinsi: string;
  kabupaten: string;
  hasValidKabupaten: boolean;
  unitPenempatan: string;
  placementCategory: PlacementCategory;
  penempatanLabel: string;
  /** Nominal Tanggungan DPW/DPD langsung dari aturan aktif di Menu Tanggungan Kafalah (atau 100% kafalah jika Full 100%) */
  tanggunganDpwDpdRp: number;
  /** Nominal Tanggungan Persaudaraan langsung dari aturan aktif di Menu Tanggungan Kafalah (atau 100% kafalah jika Full 100%) */
  tanggunganPersaudaraanRp: number;
  isFullTanggungan: boolean;
  isFullPersaudaraan: boolean;
  tanggunganPihakLainNames: string[];
  persaudaraanNames: string[];
  /** Evaluasi kinerja efektif sesuai filter (Terverifikasi saja / Semua laporan masuk) */
  effectiveEvaluation: KinerjaEvaluationResult | null;
  effectiveNilaiKinerja: number;
  levelNama: string;
  levelColor: string;
  calc: DaiKafalahCalculationRow;
}

export interface DpwDpdIndicatorSummary {
  key: string;
  label: string;
  satuan: string;
  target: number;
  bobot: number;
  nilaiMaks: number;
  totalAktual: number;
  avgAktual: number;
  avgCapaianPct: number;
  avgSkor: number;
  jumlahPelapor: number;
}

export interface DpwDpdKaryaSummary {
  key: string;
  kode: string;
  label: string;
  satuan: string;
  totalJumlah: number;
  totalBonusRp: number;
  jumlahDaiBerkarya: number;
}

export interface DpwDpdPihakSummary {
  nama: string;
  totalNominal: number;
  jumlahDai: number;
}

export interface DpwDpdTrendPoint {
  ym: string;
  label: string;
  shortLabel: string;
  totalDai: number;
  daiAktif: number;
  daiMelapor: number;
  daiTerverifikasi: number;
  rataRataKinerja: number;
  rataRataKafalah: number;
  totalKafalah: number;
  totalTanggunganDpwDpd: number;
  totalTanggunganPersaudaraan: number;
  totalTanggunganLajnah: number;
  totalDisalurkan: number;
}

export interface DpwDpdPengurusInfo {
  namaKetua?: string;
  waKetua?: string;
  namaSekretaris?: string;
  waSekretaris?: string;
}

export interface DpwDpdRegionSummary {
  regionType: 'dpw' | 'dpd';
  /** Jenis sub-wilayah untuk baris Tab 2 (DPD resmi vs Non DPD vs Penempatan Langsung DPW / Non DPW vs Unit Lain) */
  subRegionType?: SubRegionType;
  regionKey: string;
  provinsi: string;
  kabupaten: string;
  displayName: string;
  /** Status resmi dari database master DPW/DPD (true = sudah terbentuk DPW/DPD, false = Non DPW / Non DPD) */
  isDpwFormed: boolean;
  /** Data Ketua & Sekretaris dari Spreadsheet Master DPW/DPD (jika tersedia) */
  pengurusInfo?: DpwDpdPengurusInfo | null;
  /** Jumlah DPD resmi yang sudah terbentuk (hanya unit DPD/MWD/DPC/DPR dengan Kab/Kota valid — TIDAK menghitung DPW/Non DPD/Belum Diisi) */
  jumlahDpd: number;
  /** Jumlah wilayah Kab/Kota berstatus Non DPD */
  jumlahNonDpd: number;
  /** Rincian jumlah Dai berdasarkan kategori penempatan di wilayah ini */
  jumlahDaiDpd: number;
  jumlahDaiNonDpd: number;
  jumlahDaiDpw: number;
  jumlahDaiNonDpw: number;
  jumlahDaiUnitLain: number;
  totalDai: number;
  daiAktif: number;
  daiNonAktif: number;
  persenAktif: number;
  daiMelapor: number;
  daiTerverifikasi: number;
  jumlahDaiDinilai: number;
  jumlahDaiBerkafalah: number;

  // Tanggungan dari Menu Tanggungan Kafalah
  totalTanggunganDpwDpd: number;
  jumlahDaiTertanggungDpwDpd: number;
  totalTanggunganPersaudaraan: number;
  jumlahDaiTertanggungPersaudaraan: number;
  totalTanggunganLajnah: number;
  pihakPenanggungSummary: DpwDpdPihakSummary[];

  // Kinerja & Capaian Indikator
  rataRataKinerja: number;
  prevRataRataKinerja: number | null;
  deltaKinerja: number | null;
  indicators: DpwDpdIndicatorSummary[];
  karyaUnggulan: DpwDpdKaryaSummary[];

  // Kafalah & Penyaluran
  totalKafalah: number;
  rataRataKafalah: number;
  prevRataRataKafalah: number | null;
  deltaKafalah: number | null;
  totalDisalurkan: number;
  totalBelumDisalurkan: number;

  // Rincian Dai lengkap & Tren Bulanan
  daiList: DpwDpdDaiDetailRow[];
  trendPoints: DpwDpdTrendPoint[];
}

export interface DpwDpdAggregationResult {
  selectedYm: string;
  previousYm: string | null;
  trendMonths: string[];
  dpwRows: DpwDpdRegionSummary[];
  dpdRows: DpwDpdRegionSummary[];
  globalTrend: DpwDpdTrendPoint[];
  globalIndicators: DpwDpdIndicatorSummary[];
  globalKaryaUnggulan: DpwDpdKaryaSummary[];
  totals: {
    /** Jumlah Provinsi yang sudah terbentuk DPW resmi */
    totalDpw: number;
    /** Jumlah Provinsi dengan penempatan Dai yang belum terbentuk DPW (Non DPW) */
    totalNonDpw: number;
    /** Hanya menghitung DPD resmi (subRegionType === 'dpd') */
    totalDpd: number;
    /** Jumlah wilayah Kab/Kota Non DPD */
    totalNonDpd: number;
    /** Jumlah Dai ditempatkan langsung di tingkat DPW (termasuk Non DPW) */
    totalDaiDpw: number;
    /** Jumlah Dai ditempatkan di wilayah Non DPD */
    totalDaiNonDpd: number;
    /** Jumlah Dai di unit lain (DPP/Ponpes/STIBA/WIZ/dll) */
    totalDaiUnitLain: number;
    totalDai: number;
    daiAktif: number;
    daiNonAktif: number;
    persenAktif: number;
    daiMelapor: number;
    daiTerverifikasi: number;
    totalTanggunganDpwDpd: number;
    jumlahDaiTertanggungDpwDpd: number;
    totalTanggunganPersaudaraan: number;
    totalTanggunganLajnah: number;
    totalKafalah: number;
    rataRataKafalah: number;
    prevRataRataKafalah: number | null;
    deltaKafalah: number | null;
    totalDisalurkan: number;
    totalBelumDisalurkan: number;
    rataRataKinerja: number;
    prevRataRataKinerja: number | null;
    deltaKinerja: number | null;
  };
}

function buildIndicatorAndKaryaBreakdown(
  daiList: DpwDpdDaiDetailRow[],
  scoringConfig: KinerjaScoringConfig
): {
  indicators: DpwDpdIndicatorSummary[];
  karyaUnggulan: DpwDpdKaryaSummary[];
} {
  const cfg = normalizeKinerjaScoringConfig(scoringConfig);
  const activeIndicatorDefs = cfg.indicators.filter((ind) => ind.aktif && ind.prioritas > 0);

  const indMap = new Map<
    string,
    {
      key: string;
      label: string;
      satuan: string;
      target: number;
      bobotSum: number;
      nilaiMaksSum: number;
      totalAktual: number;
      capaianPctSum: number;
      skorSum: number;
      count: number;
    }
  >();

  activeIndicatorDefs.forEach((ind) => {
    indMap.set(ind.key, {
      key: ind.key,
      label: ind.label,
      satuan: ind.satuan,
      target: ind.target,
      bobotSum: 0,
      nilaiMaksSum: 0,
      totalAktual: 0,
      capaianPctSum: 0,
      skorSum: 0,
      count: 0,
    });
  });

  const karyaMap = new Map<
    string,
    {
      key: string;
      kode: string;
      label: string;
      satuan: string;
      totalJumlah: number;
      totalBonusRp: number;
      jumlahDaiBerkarya: number;
    }
  >();

  cfg.karyaUnggulan.forEach((ku) => {
    karyaMap.set(ku.key, {
      key: ku.key,
      kode: ku.kode,
      label: ku.label,
      satuan: ku.satuan,
      totalJumlah: 0,
      totalBonusRp: 0,
      jumlahDaiBerkarya: 0,
    });
  });

  daiList.forEach((row) => {
    const evalRes = row.effectiveEvaluation;
    if (!evalRes) return;
    evalRes.indicatorBreakdown.forEach((b) => {
      if (!b.aktif) return;
      const acc = indMap.get(b.key);
      if (!acc) return;
      acc.totalAktual += b.aktual;
      acc.capaianPctSum += b.capaianPct;
      acc.skorSum += b.skor;
      acc.bobotSum += b.bobot;
      acc.nilaiMaksSum += b.nilaiMaks;
      acc.count += 1;
    });
    evalRes.karyaUnggulanBreakdown.forEach((k) => {
      const acc = karyaMap.get(k.key);
      if (!acc) return;
      acc.totalJumlah += k.jumlah;
      acc.totalBonusRp += k.subtotalRp;
      if (k.jumlah > 0) acc.jumlahDaiBerkarya += 1;
    });
  });

  const indicators: DpwDpdIndicatorSummary[] = activeIndicatorDefs.map((ind) => {
    const acc = indMap.get(ind.key)!;
    const count = acc.count;
    return {
      key: acc.key,
      label: acc.label,
      satuan: acc.satuan,
      target: acc.target,
      bobot: count > 0 ? acc.bobotSum / count : 0,
      nilaiMaks: count > 0 ? Math.round((acc.nilaiMaksSum / count) * 100) / 100 : 0,
      totalAktual: Math.round(acc.totalAktual * 100) / 100,
      avgAktual: count > 0 ? Math.round((acc.totalAktual / count) * 10) / 10 : 0,
      avgCapaianPct: count > 0 ? Math.round((acc.capaianPctSum / count) * 10) / 10 : 0,
      avgSkor: count > 0 ? Math.round((acc.skorSum / count) * 100) / 100 : 0,
      jumlahPelapor: count,
    };
  });

  const karyaUnggulan: DpwDpdKaryaSummary[] = cfg.karyaUnggulan.map((ku) => {
    const acc = karyaMap.get(ku.key)!;
    return {
      key: acc.key,
      kode: acc.kode,
      label: acc.label,
      satuan: acc.satuan,
      totalJumlah: acc.totalJumlah,
      totalBonusRp: acc.totalBonusRp,
      jumlahDaiBerkarya: acc.jumlahDaiBerkarya,
    };
  });

  return { indicators, karyaUnggulan };
}

function summarizeMonthSlice(ym: string, items: DpwDpdDaiDetailRow[]): DpwDpdTrendPoint {
  let daiAktif = 0;
  let daiMelapor = 0;
  let daiTerverifikasi = 0;
  let kinerjaSum = 0;
  let kinerjaCount = 0;
  let totalKafalah = 0;
  let kafalahCount = 0;
  let totalTanggunganDpwDpd = 0;
  let totalTanggunganPersaudaraan = 0;
  let totalTanggunganLajnah = 0;
  let totalDisalurkan = 0;

  items.forEach((item) => {
    if (item.isAktif) daiAktif += 1;
    if (item.calc.hasReport) daiMelapor += 1;
    if (item.calc.verifikasiStatus === 'Diterima') daiTerverifikasi += 1;
    if (item.effectiveEvaluation) {
      kinerjaSum += item.effectiveNilaiKinerja;
      kinerjaCount += 1;
    }
    if (item.calc.totalKafalah > 0) {
      totalKafalah += item.calc.totalKafalah;
      kafalahCount += 1;
    }
    totalTanggunganDpwDpd += item.tanggunganDpwDpdRp;
    totalTanggunganPersaudaraan += item.tanggunganPersaudaraanRp;
    totalTanggunganLajnah += item.calc.tanggunganDpp;
    totalDisalurkan += Math.max(0, item.calc.kafalahDisalurkan);
  });

  return {
    ym,
    label: formatYearMonthId(ym),
    shortLabel: formatShortYmLabel(ym),
    totalDai: items.length,
    daiAktif,
    daiMelapor,
    daiTerverifikasi,
    rataRataKinerja: kinerjaCount > 0 ? Math.round((kinerjaSum / kinerjaCount) * 100) / 100 : 0,
    rataRataKafalah: kafalahCount > 0 ? Math.round(totalKafalah / kafalahCount) : 0,
    totalKafalah,
    totalTanggunganDpwDpd,
    totalTanggunganPersaudaraan,
    totalTanggunganLajnah,
    totalDisalurkan,
  };
}

export function computeDpwDpdAggregation(params: {
  users: UserAccount[];
  selectedYm: string;
  trendMonthsAsc: string[];
  reports: KinerjaReportRecord[];
  verifikasiList: KinerjaVerifikasiRecord[];
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  leaves: LeaveRequest[];
  placementHistory: PlacementHistoryItem[];
  kafalahRecords: KafalahRecord[];
  disbursements: KafalahPenyaluranItem[];
  quotaCutiSemester: number;
  verifiedOnly?: boolean;
  dpwDpdMaster?: DpwDpdMasterSyncData | null;
}): DpwDpdAggregationResult {
  const {
    users,
    selectedYm,
    trendMonthsAsc,
    reports,
    verifikasiList,
    scoringConfig,
    tanggunganRules,
    leaves,
    placementHistory,
    kafalahRecords,
    disbursements,
    quotaCutiSemester,
    verifiedOnly = true,
    dpwDpdMaster = null,
  } = params;

  const masterLookup = createDpwDpdMasterLookup(dpwDpdMaster);
  const normalizedScoringCfg = normalizeKinerjaScoringConfig(scoringConfig);
  const reportMaps = buildLatestReportMaps(reports);

  // Pastikan selectedYm masuk ke daftar bulan yang dihitung
  const monthsToCompute = Array.from(new Set([...trendMonthsAsc, selectedYm])).sort((a, b) =>
    a.localeCompare(b)
  );
  const selectedIdx = monthsToCompute.indexOf(selectedYm);
  const previousYm = selectedIdx > 0 ? monthsToCompute[selectedIdx - 1] : null;

  // Hitung baris per Dai untuk setiap bulan dalam rentang tren
  const rowsByMonth = new Map<string, DpwDpdDaiDetailRow[]>();

  for (const ym of monthsToCompute) {
    const list: DpwDpdDaiDetailRow[] = users.map((user) => {
      const daiKey = String(user.id || '').trim().toUpperCase();
      const reportForMonth = reportMaps.byDaiAndYm.get(`${daiKey}::${ym}`) || null;
      const calc = computeDaiMonthlyKafalah({
        user,
        monthYm: ym,
        scoringConfig,
        tanggunganRules,
        verifikasiList,
        reportForMonth,
        leaves,
        quotaCutiSemester,
        placementHistory,
        kafalahRecords,
        disbursements,
      });

      const provinsi = normalizeRegionLabel(calc.provinsiPenempatan || user.provinsiPenempatan);
      const rawKab = String(calc.kabupatenPenempatan || user.kabupatenPenempatan || '')
        .trim()
        .replace(/\s+/g, ' ');
      const hasValidKabupaten = !isEmptyKabupatenValue(rawKab);
      const unitPenempatan = String(calc.unitPenempatan || user.unitPenempatan || '').trim();
      const placementCategory = classifyPlacementUnit(unitPenempatan, rawKab, {
        provinsi,
        idWilayah: user.idWilayah,
        masterLookup,
      });
      const kabupaten = hasValidKabupaten
        ? rawKab
        : placementCategory === 'dpw'
          ? 'Tingkat Provinsi (DPW)'
          : placementCategory === 'non_dpw'
            ? 'Tingkat Provinsi (Non DPW)'
            : 'Belum Diisi';
      const penempatanLabel =
        placementCategory === 'dpw' || placementCategory === 'non_dpw'
          ? hasValidKabupaten
            ? `${rawKab} — Tingkat Provinsi`
            : 'Tingkat Provinsi'
          : placementCategory === 'dpd'
            ? rawKab
            : placementCategory === 'non_dpd'
              ? hasValidKabupaten
                ? rawKab
                : 'Wilayah Non DPD'
              : hasValidKabupaten
                ? rawKab
                : unitPenempatan || 'Belum Diisi';
      const statusKeaktifan = String(user.statusKeaktifan || 'Aktif').trim();
      const isAktif = isActiveDaiStatus(statusKeaktifan);

      // Nominal Tanggungan DPW/DPD & Persaudaraan dibaca dari aturan aktif Menu Tanggungan Kafalah;
      // jika opsi Full 100% aktif, gunakan hasil kalkulasi 100% total kafalah bulan tersebut.
      const isFullTanggungan = Boolean(calc.isFullTanggungan);
      const isFullPersaudaraan = Boolean(calc.isFullPersaudaraan);
      const tanggunganDpwDpdRp = isFullTanggungan
        ? calc.tanggunganPihakLain
        : roundToRibuan(
            calc.tanggunganRulesList.reduce(
              (sum, rule) => sum + Math.max(0, Number(rule.nominal) || 0),
              0
            )
          );
      const tanggunganPersaudaraanRp = isFullPersaudaraan
        ? calc.tanggunganPersaudaraan
        : roundToRibuan(
            calc.persaudaraanRulesList.reduce(
              (sum, rule) => sum + Math.max(0, Number(rule.nominal) || 0),
              0
            )
          );

      const tanggunganPihakLainNames = Array.from(
        new Set(
          calc.tanggunganRulesList
            .map((r) => String(r.pihakPenanggung || '').trim())
            .filter(Boolean)
        )
      );
      const persaudaraanNames = Array.from(
        new Set(
          calc.persaudaraanRulesList
            .map((r) => String(r.pihakPenanggung || '').trim())
            .filter(Boolean)
        )
      );

      // Evaluasi Kinerja: jika verifiedOnly = true, fokus ke laporan berstatus Diterima;
      // jika verifiedOnly = false, semua laporan masuk ikut dihitung capaian indikator & nilainya
      let effectiveEvaluation: KinerjaEvaluationResult | null = null;
      if (verifiedOnly) {
        if (calc.verifikasiStatus === 'Diterima' && reportForMonth) {
          effectiveEvaluation =
            calc.evaluation ||
            evaluateKinerjaReport(reportForMonth, normalizedScoringCfg, user.gender, {
              forceCapAt100: true,
            });
        }
      } else if (reportForMonth) {
        effectiveEvaluation =
          calc.evaluation ||
          evaluateKinerjaReport(reportForMonth, normalizedScoringCfg, user.gender, {
            forceCapAt100: true,
          });
      }
      const effectiveNilaiKinerja = effectiveEvaluation ? effectiveEvaluation.totalNilai : 0;

      return {
        daiId: calc.daiId,
        namaDai: calc.namaDai,
        gender: calc.gender,
        statusKeaktifan,
        isAktif,
        provinsi,
        kabupaten,
        hasValidKabupaten,
        unitPenempatan,
        placementCategory,
        penempatanLabel,
        tanggunganDpwDpdRp,
        tanggunganPersaudaraanRp,
        isFullTanggungan,
        isFullPersaudaraan,
        tanggunganPihakLainNames,
        persaudaraanNames,
        effectiveEvaluation,
        effectiveNilaiKinerja,
        levelNama: effectiveEvaluation?.level?.nama || '-',
        levelColor: effectiveEvaluation?.level?.color || 'slate',
        calc,
      };
    });
    rowsByMonth.set(ym, list);
  }

  const selectedRows = rowsByMonth.get(selectedYm) || [];

  // Helper penentuan bucket sub-wilayah (Tab 2) agar DPD, Non DPD, DPW, & Unit Lain tidak tercampur
  function getSubRegionBucket(r: DpwDpdDaiDetailRow): {
    key: string;
    subRegionType: SubRegionType;
    kabupaten: string;
    displayName: string;
  } {
    const provKey = r.provinsi.toUpperCase();
    if (r.placementCategory === 'dpd') {
      return {
        key: `${provKey}::DPD::${r.kabupaten.toUpperCase()}`,
        subRegionType: 'dpd',
        kabupaten: r.kabupaten,
        displayName: r.kabupaten,
      };
    }
    if (r.placementCategory === 'non_dpd') {
      const kabLabel = r.hasValidKabupaten ? r.kabupaten : 'Wilayah Non DPD';
      return {
        key: `${provKey}::NON_DPD::${kabLabel.toUpperCase()}`,
        subRegionType: 'non_dpd',
        kabupaten: kabLabel,
        displayName: kabLabel,
      };
    }
    if (r.placementCategory === 'dpw') {
      return {
        key: `${provKey}::DPW_DIRECT`,
        subRegionType: 'dpw_direct',
        kabupaten: 'Tingkat Provinsi (DPW)',
        displayName: `Penempatan Langsung DPW ${r.provinsi}`,
      };
    }
    if (r.placementCategory === 'non_dpw') {
      return {
        key: `${provKey}::NON_DPW_DIRECT`,
        subRegionType: 'non_dpw_direct',
        kabupaten: 'Tingkat Provinsi (Non DPW)',
        displayName: `Penempatan Langsung Prov. ${r.provinsi}`,
      };
    }
    const unitLabel = r.unitPenempatan || 'Unit Lainnya';
    const kabLabel = r.hasValidKabupaten ? r.kabupaten : unitLabel;
    const disp = r.hasValidKabupaten ? `${r.kabupaten} (${unitLabel})` : unitLabel;
    return {
      key: `${provKey}::UNIT_LAIN::${kabLabel.toUpperCase()}::${unitLabel.toUpperCase()}`,
      subRegionType: 'unit_lain',
      kabupaten: kabLabel,
      displayName: disp,
    };
  }

  // Kumpulkan semua key DPW dan sub-wilayah dari bulan terpilih
  const dpwKeyToProv = new Map<string, string>();
  const dpdKeyToMeta = new Map<
    string,
    { provinsi: string; kabupaten: string; displayName: string; subRegionType: SubRegionType }
  >();

  selectedRows.forEach((r) => {
    const provKey = r.provinsi.toUpperCase();
    if (!dpwKeyToProv.has(provKey)) dpwKeyToProv.set(provKey, r.provinsi);
    const bucket = getSubRegionBucket(r);
    if (!dpdKeyToMeta.has(bucket.key)) {
      dpdKeyToMeta.set(bucket.key, {
        provinsi: r.provinsi,
        kabupaten: bucket.kabupaten,
        displayName: bucket.displayName,
        subRegionType: bucket.subRegionType,
      });
    }
  });

  // Index baris per bulan untuk DPW & sub-wilayah agar kalkulasi tren cepat O(M * N)
  const dpwMonthBuckets = new Map<string, Map<string, DpwDpdDaiDetailRow[]>>();
  const dpdMonthBuckets = new Map<string, Map<string, DpwDpdDaiDetailRow[]>>();

  for (const ym of monthsToCompute) {
    const list = rowsByMonth.get(ym) || [];
    const dpwMap = new Map<string, DpwDpdDaiDetailRow[]>();
    const dpdMap = new Map<string, DpwDpdDaiDetailRow[]>();
    for (const r of list) {
      const pKey = r.provinsi.toUpperCase();
      const bucket = getSubRegionBucket(r);
      if (!dpwMap.has(pKey)) dpwMap.set(pKey, []);
      dpwMap.get(pKey)!.push(r);
      if (!dpdMap.has(bucket.key)) dpdMap.set(bucket.key, []);
      dpdMap.get(bucket.key)!.push(r);
    }
    dpwMonthBuckets.set(ym, dpwMap);
    dpdMonthBuckets.set(ym, dpdMap);
  }

  function buildRegionSummary(
    regionType: 'dpw' | 'dpd',
    regionKey: string,
    provinsi: string,
    kabupaten: string,
    daiListRaw: DpwDpdDaiDetailRow[],
    monthBuckets: Map<string, Map<string, DpwDpdDaiDetailRow[]>>,
    subRegionType?: SubRegionType,
    displayNameOverride?: string
  ): DpwDpdRegionSummary {
    const daiList = [...daiListRaw].sort((a, b) => a.namaDai.localeCompare(b.namaDai, 'id'));
    // Hanya menghitung Kabupaten/Kota valid yang berstatus struktural DPD resmi (BUKAN DPW, Non DPD, atau Belum Diisi)
    const distinctDpd = new Set<string>();
    const distinctNonDpd = new Set<string>();
    let jumlahDaiDpd = 0;
    let jumlahDaiNonDpd = 0;
    let jumlahDaiDpw = 0;
    let jumlahDaiNonDpw = 0;
    let jumlahDaiUnitLain = 0;

    daiList.forEach((d) => {
      if (d.placementCategory === 'dpd') {
        jumlahDaiDpd += 1;
        if (d.hasValidKabupaten) distinctDpd.add(d.kabupaten.toUpperCase());
      } else if (d.placementCategory === 'non_dpd') {
        jumlahDaiNonDpd += 1;
        if (d.hasValidKabupaten) distinctNonDpd.add(d.kabupaten.toUpperCase());
      } else if (d.placementCategory === 'dpw') {
        jumlahDaiDpw += 1;
      } else if (d.placementCategory === 'non_dpw') {
        jumlahDaiNonDpw += 1;
      } else {
        jumlahDaiUnitLain += 1;
      }
    });
    // Hindari penghitungan ganda apabila di kab/kota yang sama sudah ada DPD resmi
    distinctDpd.forEach((k) => distinctNonDpd.delete(k));

    // Cocokkan status resmi terbentuk & pengurus dari database Spreadsheet Master DPW/DPD
    const dpwMasterMatch = masterLookup.lookupDpw(provinsi);
    const dpdMasterMatch =
      regionType === 'dpd' && (subRegionType === 'dpd' || subRegionType === 'non_dpd')
        ? masterLookup.lookupDpd(provinsi, kabupaten)
        : null;
    const isDpwFormed = dpwMasterMatch ? dpwMasterMatch.isFormed : true;
    const matchedPengurus = regionType === 'dpw' ? dpwMasterMatch : dpdMasterMatch || (subRegionType === 'dpw_direct' ? dpwMasterMatch : null);
    const pengurusInfo: DpwDpdPengurusInfo | null =
      matchedPengurus && (matchedPengurus.namaKetua || matchedPengurus.namaSekretaris)
        ? {
            namaKetua: matchedPengurus.namaKetua || '',
            waKetua: matchedPengurus.waKetua || '',
            namaSekretaris: matchedPengurus.namaSekretaris || '',
            waSekretaris: matchedPengurus.waSekretaris || '',
          }
        : null;

    let daiAktif = 0;
    let daiMelapor = 0;
    let daiTerverifikasi = 0;
    let kinerjaSum = 0;
    let jumlahDaiDinilai = 0;
    let totalKafalah = 0;
    let jumlahDaiBerkafalah = 0;
    let totalTanggunganDpwDpd = 0;
    let jumlahDaiTertanggungDpwDpd = 0;
    let totalTanggunganPersaudaraan = 0;
    let jumlahDaiTertanggungPersaudaraan = 0;
    let totalTanggunganLajnah = 0;
    let totalDisalurkan = 0;
    let totalBelumDisalurkan = 0;

    const pihakMap = new Map<string, { totalNominal: number; daiSet: Set<string> }>();

    daiList.forEach((row) => {
      if (row.isAktif) daiAktif += 1;
      if (row.calc.hasReport) daiMelapor += 1;
      if (row.calc.verifikasiStatus === 'Diterima') daiTerverifikasi += 1;
      if (row.effectiveEvaluation) {
        kinerjaSum += row.effectiveNilaiKinerja;
        jumlahDaiDinilai += 1;
      }
      if (row.calc.totalKafalah > 0) {
        totalKafalah += row.calc.totalKafalah;
        jumlahDaiBerkafalah += 1;
      }
      if (row.tanggunganDpwDpdRp > 0 || row.isFullTanggungan) {
        totalTanggunganDpwDpd += row.tanggunganDpwDpdRp;
        jumlahDaiTertanggungDpwDpd += 1;
      }
      if (row.tanggunganPersaudaraanRp > 0 || row.isFullPersaudaraan) {
        totalTanggunganPersaudaraan += row.tanggunganPersaudaraanRp;
        jumlahDaiTertanggungPersaudaraan += 1;
      }
      totalTanggunganLajnah += row.calc.tanggunganDpp;
      totalDisalurkan += Math.max(0, row.calc.kafalahDisalurkan);
      totalBelumDisalurkan += Math.max(0, row.calc.kafalahBelumTersalurkan);

      // Rincian pihak penanggung dari aturan tanggungan aktif bulan tersebut
      const fullRules = row.calc.tanggunganRulesList.filter((r) => Boolean(r.isFullTanggungan));
      if (fullRules.length > 0) {
        const firstFull = fullRules[0];
        const label = String(firstFull.pihakPenanggung || '').trim() || 'DPW / DPD';
        const entry = pihakMap.get(label) || { totalNominal: 0, daiSet: new Set<string>() };
        entry.totalNominal += row.tanggunganDpwDpdRp;
        entry.daiSet.add(row.daiId);
        pihakMap.set(label, entry);
      } else {
        row.calc.tanggunganRulesList.forEach((rule) => {
          const label = String(rule.pihakPenanggung || '').trim() || 'DPW / DPD';
          const nominal = Math.max(0, Number(rule.nominal) || 0);
          if (nominal <= 0) return;
          const entry = pihakMap.get(label) || { totalNominal: 0, daiSet: new Set<string>() };
          entry.totalNominal += nominal;
          entry.daiSet.add(row.daiId);
          pihakMap.set(label, entry);
        });
      }
    });

    const pihakPenanggungSummary: DpwDpdPihakSummary[] = Array.from(pihakMap.entries())
      .map(([nama, val]) => ({
        nama,
        totalNominal: val.totalNominal,
        jumlahDai: val.daiSet.size,
      }))
      .sort((a, b) => b.totalNominal - a.totalNominal);

    const trendPoints: DpwDpdTrendPoint[] = trendMonthsAsc.map((ym) => {
      const slice = monthBuckets.get(ym)?.get(regionKey) || [];
      return summarizeMonthSlice(ym, slice);
    });

    const prevSlice = previousYm ? monthBuckets.get(previousYm)?.get(regionKey) || [] : null;
    const prevSummary = prevSlice && previousYm ? summarizeMonthSlice(previousYm, prevSlice) : null;

    const rataRataKinerja =
      jumlahDaiDinilai > 0 ? Math.round((kinerjaSum / jumlahDaiDinilai) * 100) / 100 : 0;
    const rataRataKafalah =
      jumlahDaiBerkafalah > 0 ? Math.round(totalKafalah / jumlahDaiBerkafalah) : 0;

    const prevRataRataKinerja =
      prevSummary && prevSummary.daiMelapor > 0 ? prevSummary.rataRataKinerja : null;
    const deltaKinerja =
      prevRataRataKinerja !== null
        ? Math.round((rataRataKinerja - prevRataRataKinerja) * 100) / 100
        : null;

    const prevRataRataKafalah =
      prevSummary && prevSummary.totalKafalah > 0 ? prevSummary.rataRataKafalah : null;
    const deltaKafalah =
      prevRataRataKafalah !== null ? rataRataKafalah - prevRataRataKafalah : null;

    const { indicators, karyaUnggulan } = buildIndicatorAndKaryaBreakdown(daiList, scoringConfig);

    const totalDai = daiList.length;
    const daiNonAktif = Math.max(0, totalDai - daiAktif);
    const persenAktif = totalDai > 0 ? Math.round((daiAktif / totalDai) * 1000) / 10 : 0;

    return {
      regionType,
      subRegionType: regionType === 'dpd' ? subRegionType || 'dpd' : undefined,
      regionKey,
      provinsi,
      kabupaten,
      displayName: displayNameOverride || (regionType === 'dpw' ? provinsi : kabupaten),
      isDpwFormed,
      pengurusInfo,
      jumlahDpd: regionType === 'dpw' ? distinctDpd.size : subRegionType === 'dpd' ? 1 : 0,
      jumlahNonDpd: regionType === 'dpw' ? distinctNonDpd.size : subRegionType === 'non_dpd' ? 1 : 0,
      jumlahDaiDpd,
      jumlahDaiNonDpd,
      jumlahDaiDpw,
      jumlahDaiNonDpw,
      jumlahDaiUnitLain,
      totalDai,
      daiAktif,
      daiNonAktif,
      persenAktif,
      daiMelapor,
      daiTerverifikasi,
      jumlahDaiDinilai,
      jumlahDaiBerkafalah,
      totalTanggunganDpwDpd,
      jumlahDaiTertanggungDpwDpd,
      totalTanggunganPersaudaraan,
      jumlahDaiTertanggungPersaudaraan,
      totalTanggunganLajnah,
      pihakPenanggungSummary,
      rataRataKinerja,
      prevRataRataKinerja,
      deltaKinerja,
      indicators,
      karyaUnggulan,
      totalKafalah,
      rataRataKafalah,
      prevRataRataKafalah,
      deltaKafalah,
      totalDisalurkan,
      totalBelumDisalurkan,
      daiList,
      trendPoints,
    };
  }

  const selectedDpwMap = dpwMonthBuckets.get(selectedYm) || new Map<string, DpwDpdDaiDetailRow[]>();
  const selectedDpdMap = dpdMonthBuckets.get(selectedYm) || new Map<string, DpwDpdDaiDetailRow[]>();

  const dpwRows: DpwDpdRegionSummary[] = Array.from(dpwKeyToProv.entries())
    .map(([provKey, provinsi]) =>
      buildRegionSummary(
        'dpw',
        provKey,
        provinsi,
        '',
        selectedDpwMap.get(provKey) || [],
        dpwMonthBuckets
      )
    )
    .sort((a, b) => b.daiAktif - a.daiAktif || a.provinsi.localeCompare(b.provinsi, 'id'));

  const subRegionOrder: Record<SubRegionType, number> = {
    dpd: 0,
    non_dpd: 1,
    dpw_direct: 2,
    non_dpw_direct: 3,
    unit_lain: 4,
  };

  const dpdRows: DpwDpdRegionSummary[] = Array.from(dpdKeyToMeta.entries())
    .map(([dpdKey, meta]) =>
      buildRegionSummary(
        'dpd',
        dpdKey,
        meta.provinsi,
        meta.kabupaten,
        selectedDpdMap.get(dpdKey) || [],
        dpdMonthBuckets,
        meta.subRegionType,
        meta.displayName
      )
    )
    .sort(
      (a, b) =>
        a.provinsi.localeCompare(b.provinsi, 'id') ||
        (subRegionOrder[a.subRegionType || 'dpd'] - subRegionOrder[b.subRegionType || 'dpd']) ||
        b.daiAktif - a.daiAktif ||
        a.kabupaten.localeCompare(b.kabupaten, 'id')
    );

  const globalTrend: DpwDpdTrendPoint[] = trendMonthsAsc.map((ym) =>
    summarizeMonthSlice(ym, rowsByMonth.get(ym) || [])
  );

  const currentGlobal = summarizeMonthSlice(selectedYm, selectedRows);
  const prevGlobal = previousYm
    ? summarizeMonthSlice(previousYm, rowsByMonth.get(previousYm) || [])
    : null;

  const { indicators: globalIndicators, karyaUnggulan: globalKaryaUnggulan } =
    buildIndicatorAndKaryaBreakdown(selectedRows, scoringConfig);

  const totalTanggunganDpwDpd = selectedRows.reduce((s, r) => s + r.tanggunganDpwDpdRp, 0);
  const jumlahDaiTertanggungDpwDpd = selectedRows.filter(
    (r) => r.tanggunganDpwDpdRp > 0 || r.isFullTanggungan
  ).length;
  const totalTanggunganPersaudaraan = selectedRows.reduce(
    (s, r) => s + r.tanggunganPersaudaraanRp,
    0
  );
  const totalTanggunganLajnah = selectedRows.reduce((s, r) => s + r.calc.tanggunganDpp, 0);
  const totalDisalurkan = selectedRows.reduce(
    (s, r) => s + Math.max(0, r.calc.kafalahDisalurkan),
    0
  );
  const totalBelumDisalurkan = selectedRows.reduce(
    (s, r) => s + Math.max(0, r.calc.kafalahBelumTersalurkan),
    0
  );

  const prevRataRataKinerja =
    prevGlobal && prevGlobal.daiMelapor > 0 ? prevGlobal.rataRataKinerja : null;
  const deltaKinerja =
    prevRataRataKinerja !== null
      ? Math.round((currentGlobal.rataRataKinerja - prevRataRataKinerja) * 100) / 100
      : null;

  const prevRataRataKafalah =
    prevGlobal && prevGlobal.totalKafalah > 0 ? prevGlobal.rataRataKafalah : null;
  const deltaKafalah =
    prevRataRataKafalah !== null ? currentGlobal.rataRataKafalah - prevRataRataKafalah : null;

  const totalDai = selectedRows.length;
  const daiAktif = currentGlobal.daiAktif;
  const daiNonAktif = Math.max(0, totalDai - daiAktif);
  const persenAktif = totalDai > 0 ? Math.round((daiAktif / totalDai) * 1000) / 10 : 0;

  const totalDpw = dpwRows.filter((r) => r.isDpwFormed).length;
  const totalNonDpw = dpwRows.filter((r) => !r.isDpwFormed).length;
  const totalDpd = dpwRows.reduce((s, r) => s + r.jumlahDpd, 0);
  const totalNonDpd = dpwRows.reduce((s, r) => s + r.jumlahNonDpd, 0);
  const totalDaiDpw = selectedRows.filter(
    (r) => r.placementCategory === 'dpw' || r.placementCategory === 'non_dpw'
  ).length;
  const totalDaiNonDpd = selectedRows.filter((r) => r.placementCategory === 'non_dpd').length;
  const totalDaiUnitLain = selectedRows.filter((r) => r.placementCategory === 'lainnya').length;

  return {
    selectedYm,
    previousYm,
    trendMonths: trendMonthsAsc,
    dpwRows,
    dpdRows,
    globalTrend,
    globalIndicators,
    globalKaryaUnggulan,
    totals: {
      totalDpw,
      totalNonDpw,
      totalDpd,
      totalNonDpd,
      totalDaiDpw,
      totalDaiNonDpd,
      totalDaiUnitLain,
      totalDai,
      daiAktif,
      daiNonAktif,
      persenAktif,
      daiMelapor: currentGlobal.daiMelapor,
      daiTerverifikasi: currentGlobal.daiTerverifikasi,
      totalTanggunganDpwDpd,
      jumlahDaiTertanggungDpwDpd,
      totalTanggunganPersaudaraan,
      totalTanggunganLajnah,
      totalKafalah: currentGlobal.totalKafalah,
      rataRataKafalah: currentGlobal.rataRataKafalah,
      prevRataRataKafalah,
      deltaKafalah,
      totalDisalurkan,
      totalBelumDisalurkan,
      rataRataKinerja: currentGlobal.rataRataKinerja,
      prevRataRataKinerja,
      deltaKinerja,
    },
  };
}
