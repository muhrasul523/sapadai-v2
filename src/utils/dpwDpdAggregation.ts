import type {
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

export interface DpwDpdDaiDetailRow {
  daiId: string;
  namaDai: string;
  gender: 'L' | 'P';
  statusKeaktifan: string;
  isAktif: boolean;
  provinsi: string;
  kabupaten: string;
  unitPenempatan: string;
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

export interface DpwDpdRegionSummary {
  regionType: 'dpw' | 'dpd';
  regionKey: string;
  provinsi: string;
  kabupaten: string;
  displayName: string;
  jumlahDpd: number;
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
    totalDpw: number;
    totalDpd: number;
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
  } = params;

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
      const kabupaten = normalizeRegionLabel(calc.kabupatenPenempatan || user.kabupatenPenempatan);
      const unitPenempatan = String(calc.unitPenempatan || user.unitPenempatan || '').trim();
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
        unitPenempatan,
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

  // Kumpulkan semua key DPW dan DPD dari bulan terpilih
  const dpwKeyToProv = new Map<string, string>();
  const dpdKeyToMeta = new Map<string, { provinsi: string; kabupaten: string }>();

  selectedRows.forEach((r) => {
    const provKey = r.provinsi.toUpperCase();
    if (!dpwKeyToProv.has(provKey)) dpwKeyToProv.set(provKey, r.provinsi);
    const dpdKey = `${provKey}::${r.kabupaten.toUpperCase()}`;
    if (!dpdKeyToMeta.has(dpdKey)) {
      dpdKeyToMeta.set(dpdKey, { provinsi: r.provinsi, kabupaten: r.kabupaten });
    }
  });

  // Index baris per bulan untuk DPW & DPD agar kalkulasi tren cepat O(M * N)
  const dpwMonthBuckets = new Map<string, Map<string, DpwDpdDaiDetailRow[]>>();
  const dpdMonthBuckets = new Map<string, Map<string, DpwDpdDaiDetailRow[]>>();

  for (const ym of monthsToCompute) {
    const list = rowsByMonth.get(ym) || [];
    const dpwMap = new Map<string, DpwDpdDaiDetailRow[]>();
    const dpdMap = new Map<string, DpwDpdDaiDetailRow[]>();
    for (const r of list) {
      const pKey = r.provinsi.toUpperCase();
      const dKey = `${pKey}::${r.kabupaten.toUpperCase()}`;
      if (!dpwMap.has(pKey)) dpwMap.set(pKey, []);
      dpwMap.get(pKey)!.push(r);
      if (!dpdMap.has(dKey)) dpdMap.set(dKey, []);
      dpdMap.get(dKey)!.push(r);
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
    monthBuckets: Map<string, Map<string, DpwDpdDaiDetailRow[]>>
  ): DpwDpdRegionSummary {
    const daiList = [...daiListRaw].sort((a, b) => a.namaDai.localeCompare(b.namaDai, 'id'));
    const distinctDpd = new Set(daiList.map((d) => d.kabupaten.toUpperCase()));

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
      regionKey,
      provinsi,
      kabupaten,
      displayName: regionType === 'dpw' ? provinsi : kabupaten,
      jumlahDpd: regionType === 'dpw' ? distinctDpd.size : 1,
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

  const dpdRows: DpwDpdRegionSummary[] = Array.from(dpdKeyToMeta.entries())
    .map(([dpdKey, meta]) =>
      buildRegionSummary(
        'dpd',
        dpdKey,
        meta.provinsi,
        meta.kabupaten,
        selectedDpdMap.get(dpdKey) || [],
        dpdMonthBuckets
      )
    )
    .sort(
      (a, b) =>
        a.provinsi.localeCompare(b.provinsi, 'id') ||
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
      totalDpw: dpwRows.length,
      totalDpd: dpdRows.length,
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
