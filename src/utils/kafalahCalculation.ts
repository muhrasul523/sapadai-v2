import type {
  KafalahTanggunganRule,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  KinerjaVerifikasiStatus,
  LeaveRequest,
  UserAccount,
} from '../types/sapadai';
import { roundToRibuan } from './formatters';
import {
  formatYearMonthId,
  normalizeYearMonth,
  parseYearMonth,
  resolveDaiMonthKafalahRules,
  toYearMonth,
} from './kafalahTanggunganHelpers';
import {
  getCanonicalDaiName,
  parseIndoTimestampMs,
  resolveDaiMonthVerificationStatus,
} from './kinerjaHelpers';
import {
  evaluateKinerjaReport,
  normalizeKinerjaScoringConfig,
  parseBulanLaporan,
  type KinerjaEvaluationResult,
} from './kinerjaScoring';
import {
  DEFAULT_SEMESTER_CUTI_QUOTA,
  getDaiMonthKafalahLeaveDeduction,
  type DaiMonthKafalahLeaveDeduction,
} from './leaveHelpers';

export function normalizeLookupKey(raw?: string | null): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^provinsi\s+/i, '')
    .replace(/^prov\.?\s+/i, '')
    .replace(/\s+/g, ' ');
}

export function lookupTariffMap(
  map: Record<string, number> | undefined | null,
  rawKey?: string | null
): { matchedKey: string; nominal: number } {
  if (!map || !rawKey) return { matchedKey: '', nominal: 0 };
  const trimmed = String(rawKey).trim();
  if (!trimmed) return { matchedKey: '', nominal: 0 };

  if (Object.prototype.hasOwnProperty.call(map, trimmed)) {
    return { matchedKey: trimmed, nominal: Math.max(0, Number(map[trimmed]) || 0) };
  }

  const targetNorm = normalizeLookupKey(trimmed);
  if (!targetNorm) return { matchedKey: '', nominal: 0 };

  for (const key of Object.keys(map)) {
    if (normalizeLookupKey(key) === targetNorm) {
      return { matchedKey: key, nominal: Math.max(0, Number(map[key]) || 0) };
    }
  }
  return { matchedKey: '', nominal: 0 };
}

export function bulanLaporanToYearMonth(bulanLaporan?: string | null): string {
  const parsed = parseBulanLaporan(String(bulanLaporan || ''));
  if (!parsed) return '';
  return toYearMonth(parsed.year, parsed.monthIndex + 1);
}

export function yearMonthToBulanLaporan(ym?: string | null): string {
  const norm = normalizeYearMonth(ym);
  if (!norm) return '';
  return formatYearMonthId(norm);
}

export interface DaiFamilyCounts {
  jumlahIstri: number;
  jumlahAnak: number;
}

export function extractDaiFamilyCounts(user: UserAccount): DaiFamilyCounts {
  const profil = user.profil;
  const tanggungan = Array.isArray(user.tanggungan) ? user.tanggungan : [];

  const istriFromProfil = Number(profil?.jumlahIstri || 0);
  const istriFromList = Array.isArray(profil?.istriList)
    ? profil!.istriList.filter((item) => String(item?.nama || '').trim().length > 0).length
    : 0;
  const istriFromTanggungan = tanggungan.filter((t) => t.hubungan === 'Istri').length;

  const jumlahIstri =
    user.gender === 'L'
      ? Math.max(0, Math.floor(istriFromProfil || istriFromList || istriFromTanggungan))
      : 0;

  const anakFromProfil = Number(profil?.jumlahAnak || 0);
  const anakFromIstriList = Array.isArray(profil?.istriList)
    ? profil!.istriList.reduce((sum, item) => sum + Math.max(0, Number(item?.anak || 0)), 0)
    : 0;
  const anakFromTanggungan = tanggungan.filter((t) => t.hubungan === 'Anak').length;

  const jumlahAnak = Math.max(
    0,
    Math.floor(anakFromProfil || anakFromIstriList || anakFromTanggungan)
  );

  return { jumlahIstri, jumlahAnak };
}

export interface DaiKafalahCalculationRow {
  daiId: string;
  namaDai: string;
  gender: 'L' | 'P';
  user: UserAccount;
  monthYm: string;
  monthLabel: string;
  provinsiPenempatan: string;
  kabupatenPenempatan: string;
  unitPenempatan: string;

  // Laporan & Verifikasi
  hasReport: boolean;
  report: KinerjaReportRecord | null;
  verifikasiStatus: KinerjaVerifikasiStatus;
  amanahLabel: string;
  amanahSource: 'laporan_bulan_ini' | 'laporan_terakhir' | 'kosong';
  nilaiKinerja: number;
  evaluation: KinerjaEvaluationResult | null;

  // Kafalah Khusus (jika aktif, mengabaikan pokok/tunjangan/penambah/pengurang — hanya +Bonus KUD & -Izin)
  isKafalahKhusus: boolean;
  kafalahKhususNominal: number;
  khususRule: KafalahTanggunganRule | null;

  // Keluarga
  jumlahIstri: number;
  jumlahAnak: number;
  tunjanganIstriRp: number;
  tunjanganAnakRp: number;

  // 7 Faktor Penambah (nominal bulat ribuan)
  kafalahPokok: number;
  tunjanganKinerja: number;
  bonusKud: number; // Bonus Karya Unggulan Dai
  tunjanganAmanah: number;
  tunjanganWilayah: number;
  tunjanganKeluarga: number;
  penambah: number;
  totalPenambah: number;

  // Faktor Pengurang
  pengurang: number;
  totalPengurang: number;

  // Batasan Maksimal Kafalah & Subtotal Sebelum Potongan Izin
  kafalahSebelumBatas: number;
  batasMaksimalKafalahRp: number;
  isTerkenaBatasMaksimal: boolean;
  selisihBatasMaksimal: number;
  kafalahSebelumIzin: number;

  // Izin & Cuti Semesteran
  leaveDeduction: DaiMonthKafalahLeaveDeduction;
  potonganIzin: number;

  // Total Kafalah Bersih Hak Dai/Daiyah (bulat ribuan)
  totalKafalah: number;

  // Pembagian Beban Tanggungan (DPW/DPD, Persaudaraan, & Lajnah Dai DPP)
  tanggunganPihakLain: number;
  tanggunganPersaudaraan: number;
  tanggunganDpp: number;
  tanggunganRulesList: KafalahTanggunganRule[];
  persaudaraanRulesList: KafalahTanggunganRule[];

  // Rincian Penambah/Pengurang & Termin dari Menu Tanggungan Kafalah
  penambahRules: KafalahTanggunganRule[];
  pengurangRules: KafalahTanggunganRule[];
  terminLabel: string;
}

export function buildLatestReportMaps(reports: KinerjaReportRecord[]): {
  byDaiAndYm: Map<string, KinerjaReportRecord>;
  latestAnyByDai: Map<string, KinerjaReportRecord>;
} {
  const byDaiAndYm = new Map<string, KinerjaReportRecord>();
  const latestAnyByDai = new Map<string, KinerjaReportRecord>();

  for (const r of reports) {
    const daiKey = String(r.id_pengguna || '').trim().toUpperCase();
    if (!daiKey) continue;
    const ym = bulanLaporanToYearMonth(r.bulan_laporan);
    const ts = parseIndoTimestampMs(r.timestamp);

    if (ym) {
      const compositeKey = `${daiKey}::${ym}`;
      const existing = byDaiAndYm.get(compositeKey);
      if (!existing || ts >= parseIndoTimestampMs(existing.timestamp)) {
        byDaiAndYm.set(compositeKey, r);
      }
    }

    const prevLatest = latestAnyByDai.get(daiKey);
    if (!prevLatest) {
      latestAnyByDai.set(daiKey, r);
    } else {
      const prevYm = bulanLaporanToYearMonth(prevLatest.bulan_laporan);
      if (ym > prevYm || (ym === prevYm && ts >= parseIndoTimestampMs(prevLatest.timestamp))) {
        latestAnyByDai.set(daiKey, r);
      }
    }
  }

  return { byDaiAndYm, latestAnyByDai };
}

export function computeDaiMonthlyKafalah(params: {
  user: UserAccount;
  monthYm: string;
  scoringConfig: KinerjaScoringConfig;
  tanggunganRules: KafalahTanggunganRule[];
  verifikasiList: KinerjaVerifikasiRecord[];
  reportForMonth: KinerjaReportRecord | null;
  latestAnyReport?: KinerjaReportRecord | null;
  leaves?: LeaveRequest[];
  quotaCutiSemester?: number;
}): DaiKafalahCalculationRow {
  const {
    user,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    reportForMonth,
    latestAnyReport,
    leaves = [],
    quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
  } = params;

  const normYm = normalizeYearMonth(params.monthYm) || '2026-10';
  const parsedYm = parseYearMonth(normYm) || { year: 2026, month: 10 };
  const monthLabel = yearMonthToBulanLaporan(normYm);
  const cfg = normalizeKinerjaScoringConfig(scoringConfig);
  const tariff = cfg.kafalahTariff;

  const hasReport = Boolean(reportForMonth);
  // Untuk perhitungan kafalah, capaian tiap indikator SELALU dibatasi maksimal 100% dari target
  const evaluation = reportForMonth
    ? evaluateKinerjaReport(reportForMonth, cfg, user.gender, { forceCapAt100: true })
    : null;

  const verSummary = resolveDaiMonthVerificationStatus(
    user.id,
    monthLabel,
    reportForMonth,
    verifikasiList
  );

  // Amanah: utamakan dari laporan bulan terpilih; jika belum lapor, fallback ke laporan terakhir
  let amanahLabel = '';
  let amanahSource: DaiKafalahCalculationRow['amanahSource'] = 'kosong';
  if (reportForMonth && String(reportForMonth.amanah || '').trim()) {
    amanahLabel = String(reportForMonth.amanah).trim();
    amanahSource = 'laporan_bulan_ini';
  } else if (latestAnyReport && String(latestAnyReport.amanah || '').trim()) {
    amanahLabel = String(latestAnyReport.amanah).trim();
    amanahSource = 'laporan_terakhir';
  }

  // Ambil aturan bulan aktif dari Menu Tanggungan Kafalah
  const tanggunganSummary = resolveDaiMonthKafalahRules(user.id, tanggunganRules, normYm);
  const terminLabel = tanggunganSummary.terminRule?.terminTanggal || '';

  // Cek apakah Dai/Daiyah memiliki Kafalah Khusus aktif pada bulan ini
  const khususRule =
    tanggunganSummary.khususRule && Number(tanggunganSummary.khususRule.nominal) > 0
      ? tanggunganSummary.khususRule
      : null;
  const isKafalahKhusus = Boolean(khususRule);
  const kafalahKhususNominal = khususRule ? roundToRibuan(Number(khususRule.nominal) || 0) : 0;

  // Nilai Kinerja & Bonus KUD (Karya Unggulan Dai)
  const nilaiKinerja = evaluation ? evaluation.totalNilai : 0;
  const bonusKud = evaluation ? roundToRibuan(evaluation.totalKaryaUnggulanRp) : 0;

  // Data Keluarga
  const { jumlahIstri, jumlahAnak } = extractDaiFamilyCounts(user);
  const provinsiPenempatan = String(user.provinsiPenempatan || '').trim();

  // Jika Kafalah Khusus aktif: abaikan Pokok, Tunjangan Kinerja, Tunjangan Amanah, Wilayah, Keluarga, Penambah, Pengurang
  const kafalahPokok = isKafalahKhusus ? 0 : roundToRibuan(tariff.kafalahPokokRp);
  const tunjanganKinerja =
    isKafalahKhusus || !evaluation
      ? 0
      : roundToRibuan(nilaiKinerja * tariff.tunjanganKinerjaPerPoinRp);

  const amanahLookup = lookupTariffMap(tariff.tunjanganAmanah, amanahLabel);
  const tunjanganAmanah = isKafalahKhusus ? 0 : roundToRibuan(amanahLookup.nominal);

  const wilayahLookup = lookupTariffMap(tariff.tunjanganWilayah, provinsiPenempatan);
  const tunjanganWilayah = isKafalahKhusus ? 0 : roundToRibuan(wilayahLookup.nominal);

  const tunjanganIstriRp = isKafalahKhusus
    ? 0
    : roundToRibuan(jumlahIstri * tariff.tunjanganIstriRp);
  const tunjanganAnakRp = isKafalahKhusus
    ? 0
    : roundToRibuan(jumlahAnak * tariff.tunjanganAnakRp);
  const tunjanganKeluarga = isKafalahKhusus ? 0 : roundToRibuan(tunjanganIstriRp + tunjanganAnakRp);

  const penambah = isKafalahKhusus ? 0 : roundToRibuan(tanggunganSummary.totalPenambah);
  const pengurang = isKafalahKhusus ? 0 : roundToRibuan(tanggunganSummary.totalPengurang);

  const totalPenambah = isKafalahKhusus
    ? roundToRibuan(kafalahKhususNominal + bonusKud)
    : roundToRibuan(
        kafalahPokok +
          tunjanganKinerja +
          bonusKud +
          tunjanganAmanah +
          tunjanganWilayah +
          tunjanganKeluarga +
          penambah
      );

  const totalPengurang = pengurang;
  const kafalahSebelumBatas = roundToRibuan(Math.max(0, totalPenambah - totalPengurang));

  // Batasan Maksimal Kafalah (default Rp 3.500.000; 0 = tanpa batas)
  const batasMaksimalKafalahRp = roundToRibuan(
    Math.max(0, Number(tariff.batasMaksimalKafalahRp ?? 3500000))
  );
  const isTerkenaBatasMaksimal =
    batasMaksimalKafalahRp > 0 && kafalahSebelumBatas > batasMaksimalKafalahRp;
  const kafalahSebelumIzin = isTerkenaBatasMaksimal
    ? batasMaksimalKafalahRp
    : kafalahSebelumBatas;
  const selisihBatasMaksimal = roundToRibuan(
    Math.max(0, kafalahSebelumBatas - kafalahSebelumIzin)
  );

  // Potongan Izin berdasarkan sisa jatah cuti semesteran & jumlah hari kalender bulan (28/29/30/31)
  const leaveDeduction = getDaiMonthKafalahLeaveDeduction(
    user.id,
    parsedYm.year,
    parsedYm.month,
    leaves,
    quotaCutiSemester
  );

  let totalKafalah = kafalahSebelumIzin;
  let potonganIzin = 0;
  if (leaveDeduction.izinPotongHari > 0 && leaveDeduction.daysInMonth > 0 && kafalahSebelumIzin > 0) {
    const prorated =
      (kafalahSebelumIzin / leaveDeduction.daysInMonth) * leaveDeduction.hariKinerjaEfektif;
    totalKafalah = roundToRibuan(prorated);
    potonganIzin = roundToRibuan(Math.max(0, kafalahSebelumIzin - totalKafalah));
  }
  if (batasMaksimalKafalahRp > 0 && totalKafalah > batasMaksimalKafalahRp) {
    totalKafalah = batasMaksimalKafalahRp;
  }

  // Pembagian Beban Tanggungan: Tanggungan DPW/DPD + DPW/DPD Persaudaraan -> Sisanya Ditanggung Lajnah Dai DPP
  const tanggunganPihakLain = roundToRibuan(tanggunganSummary.totalTanggungan);
  const tanggunganPersaudaraan = roundToRibuan(tanggunganSummary.totalPersaudaraan);
  const tanggunganDpp = roundToRibuan(
    Math.max(0, totalKafalah - tanggunganPihakLain - tanggunganPersaudaraan)
  );

  return {
    daiId: user.id,
    namaDai: getCanonicalDaiName(user),
    gender: user.gender,
    user,
    monthYm: normYm,
    monthLabel,
    provinsiPenempatan,
    kabupatenPenempatan: String(user.kabupatenPenempatan || '').trim(),
    unitPenempatan: String(user.unitPenempatan || '').trim(),
    hasReport,
    report: reportForMonth,
    verifikasiStatus: verSummary.status,
    amanahLabel,
    amanahSource,
    nilaiKinerja,
    evaluation,
    isKafalahKhusus,
    kafalahKhususNominal,
    khususRule,
    jumlahIstri,
    jumlahAnak,
    tunjanganIstriRp,
    tunjanganAnakRp,
    kafalahPokok,
    tunjanganKinerja,
    bonusKud,
    tunjanganAmanah,
    tunjanganWilayah,
    tunjanganKeluarga,
    penambah,
    totalPenambah,
    pengurang,
    totalPengurang,
    kafalahSebelumBatas,
    batasMaksimalKafalahRp,
    isTerkenaBatasMaksimal,
    selisihBatasMaksimal,
    kafalahSebelumIzin,
    leaveDeduction,
    potonganIzin,
    totalKafalah,
    tanggunganPihakLain,
    tanggunganPersaudaraan,
    tanggunganDpp,
    tanggunganRulesList: tanggunganSummary.tanggunganList,
    persaudaraanRulesList: tanggunganSummary.persaudaraanList,
    penambahRules: tanggunganSummary.penambahList,
    pengurangRules: tanggunganSummary.pengurangList,
    terminLabel,
  };
}
