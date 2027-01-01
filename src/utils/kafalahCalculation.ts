import type {
  KafalahPenyaluranItem,
  KafalahPenyaluranStatus,
  KafalahRecord,
  KafalahTanggunganRule,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  KinerjaVerifikasiStatus,
  LeaveRequest,
  PlacementHistoryItem,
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

const PROVINCE_ALIASES: Record<string, string> = {
  'nad': 'aceh',
  'nanggroe aceh darussalam': 'aceh',
  'dki jakarta': 'dki jakarta',
  'jakarta': 'dki jakarta',
  'daerah khusus ibukota jakarta': 'dki jakarta',
  'di yogyakarta': 'di yogyakarta',
  'diy': 'di yogyakarta',
  'yogyakarta': 'di yogyakarta',
  'daerah istimewa yogyakarta': 'di yogyakarta',
  'bangka belitung': 'kepulauan bangka belitung',
  'babel': 'kepulauan bangka belitung',
  'kep. bangka belitung': 'kepulauan bangka belitung',
  'kep bangka belitung': 'kepulauan bangka belitung',
  'kepulauan bangka belitung': 'kepulauan bangka belitung',
  'kepri': 'kepulauan riau',
  'kep. riau': 'kepulauan riau',
  'kep riau': 'kepulauan riau',
  'kepulauan riau': 'kepulauan riau',
  'ntb': 'nusa tenggara barat',
  'nusa tenggara barat': 'nusa tenggara barat',
  'ntt': 'nusa tenggara timur',
  'nusa tenggara timur': 'nusa tenggara timur',
  'sumatra utara': 'sumatera utara',
  'sumut': 'sumatera utara',
  'sumatra barat': 'sumatera barat',
  'sumbar': 'sumatera barat',
  'sumatra selatan': 'sumatera selatan',
  'sumsel': 'sumatera selatan',
  'jabar': 'jawa barat',
  'jateng': 'jawa tengah',
  'jatim': 'jawa timur',
  'kalbar': 'kalimantan barat',
  'kalteng': 'kalimantan tengah',
  'kalsel': 'kalimantan selatan',
  'kaltim': 'kalimantan timur',
  'kaltara': 'kalimantan utara',
  'sulut': 'sulawesi utara',
  'sulteng': 'sulawesi tengah',
  'sulsel': 'sulawesi selatan',
  'sultra': 'sulawesi tenggara',
  'sulbar': 'sulawesi barat',
  'malut': 'maluku utara',
  'papua bar': 'papua barat',
};

export function normalizeLookupKey(raw?: string | null): string {
  const cleaned = String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/^provinsi\s+/i, '')
    .replace(/^prov\.?\s+/i, '')
    .replace(/\bsumatra\b/g, 'sumatera')
    .replace(/\s+/g, ' ');
  return PROVINCE_ALIASES[cleaned] || cleaned;
}

function stripPunctuationNorm(raw: string): string {
  return normalizeLookupKey(raw)
    .replace(/[()[\]{}.,;:/\\_-]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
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

  const keys = Object.keys(map);
  // 1. Exact normalized match (termasuk alias provinsi)
  for (const key of keys) {
    if (normalizeLookupKey(key) === targetNorm) {
      return { matchedKey: key, nominal: Math.max(0, Number(map[key]) || 0) };
    }
  }

  // 2. Punctuation-tolerant match (misal beda tanda baca/spasi)
  const targetClean = stripPunctuationNorm(trimmed);
  if (targetClean) {
    for (const key of keys) {
      if (stripPunctuationNorm(key) === targetClean) {
        return { matchedKey: key, nominal: Math.max(0, Number(map[key]) || 0) };
      }
    }
  }

  // 3. Multi-amanah separated by comma/semicolon/plus (ambil nominal tertinggi yang cocok)
  if (/[,;+\n]/.test(trimmed)) {
    const parts = trimmed
      .split(/[,;+\n]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    let best: { matchedKey: string; nominal: number } = { matchedKey: '', nominal: 0 };
    for (const part of parts) {
      const partNorm = normalizeLookupKey(part);
      const partClean = stripPunctuationNorm(part);
      for (const key of keys) {
        const keyNorm = normalizeLookupKey(key);
        const keyClean = stripPunctuationNorm(key);
        if ((partNorm && keyNorm === partNorm) || (partClean && keyClean === partClean)) {
          const val = Math.max(0, Number(map[key]) || 0);
          if (val > best.nominal) {
            best = { matchedKey: key, nominal: val };
          }
        }
      }
    }
    if (best.nominal > 0) return best;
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

const INDO_MONTH_MAP: Record<string, number> = {
  jan: 1,
  januari: 1,
  feb: 2,
  februari: 2,
  mar: 3,
  maret: 3,
  apr: 4,
  april: 4,
  mei: 5,
  may: 5,
  jun: 6,
  juni: 6,
  jul: 7,
  juli: 7,
  agu: 8,
  agt: 8,
  agustus: 8,
  aug: 8,
  sep: 9,
  sept: 9,
  september: 9,
  okt: 10,
  oktober: 10,
  oct: 10,
  nov: 11,
  november: 11,
  des: 12,
  desember: 12,
  dec: 12,
};

export function parseFlexibleDateToIso(raw?: string | null): string {
  const s = String(raw || '').trim();
  if (!s) return '';

  // YYYY-MM-DD atau YYYY/MM/DD
  const isoMatch = s.match(/^(\d{4})[-/](\d{1,2})[-/](\d{1,2})/);
  if (isoMatch) {
    const y = Number(isoMatch[1]);
    const m = Number(isoMatch[2]);
    const d = Number(isoMatch[3]);
    if (y >= 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // DD/MM/YYYY atau DD-MM-YYYY
  const dmyMatch = s.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
  if (dmyMatch) {
    const d = Number(dmyMatch[1]);
    const m = Number(dmyMatch[2]);
    const y = Number(dmyMatch[3]);
    if (y >= 1990 && m >= 1 && m <= 12 && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // "12 Oktober 2026" / "12 Okt 2026"
  const indoMatch = s.toLowerCase().match(/^(\d{1,2})\s+([a-z]+)\s+(\d{4})/);
  if (indoMatch) {
    const d = Number(indoMatch[1]);
    const m = INDO_MONTH_MAP[indoMatch[2]];
    const y = Number(indoMatch[3]);
    if (y >= 1990 && m && d >= 1 && d <= 31) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  // YYYY-MM saja
  const ymOnly = normalizeYearMonth(s);
  if (ymOnly) return `${ymOnly}-01`;

  const parsed = new Date(s);
  if (!Number.isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = parsed.getMonth() + 1;
    const d = parsed.getDate();
    if (y >= 1990) {
      return `${y}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }
  return '';
}

export interface ResolvedMonthlyPlacement {
  provinsiPenempatan: string;
  kabupatenPenempatan: string;
  unitPenempatan: string;
  penempatanEffectiveDate: string;
  penempatanSource: 'riwayat_mutasi' | 'penempatan_aktif';
}

/**
 * Menentukan lokasi penempatan Dai/Daiyah pada bulan tertentu (YYYY-MM)
 * berdasarkan riwayat mutasi penempatan agar perpindahan wilayah di bulan
 * berikutnya tidak menimpa tunjangan wilayah pada bulan-bulan sebelumnya.
 */
export function resolveDaiPlacementForMonth(
  user: UserAccount,
  monthYm: string,
  placementHistory: PlacementHistoryItem[] = []
): ResolvedMonthlyPlacement {
  const normYm = normalizeYearMonth(monthYm) || '2026-10';
  const daiKey = String(user.id || '').trim().toUpperCase();

  const currentProv = String(user.provinsiPenempatan || '').trim();
  const currentKab = String(user.kabupatenPenempatan || '').trim();
  const currentUnit = String(user.unitPenempatan || '').trim();
  const currentEffDate = parseFlexibleDateToIso(user.tanggalMutasi || user.tanggalSK);

  type TimelineEntry = {
    provinsi: string;
    kabupaten: string;
    unit: string;
    effectiveDate: string;
    effectiveYm: string;
    source: 'riwayat_mutasi' | 'penempatan_aktif';
    order: number;
  };

  const entries: TimelineEntry[] = [];

  (placementHistory || []).forEach((h, idx) => {
    const hid = String(h.idDai || '').trim().toUpperCase();
    if (!hid || hid !== daiKey) return;
    const prov = String(h.provinsi || '').trim();
    const kab = String(h.kabupaten || '').trim();
    const unit = String(h.unit || '').trim();
    if (!prov && !kab && !unit) return;
    const effDate = parseFlexibleDateToIso(h.tanggalMutasi);
    const effYm = effDate ? effDate.slice(0, 7) : '';
    entries.push({
      provinsi: prov,
      kabupaten: kab,
      unit,
      effectiveDate: effDate,
      effectiveYm: effYm,
      source: 'riwayat_mutasi',
      order: idx,
    });
  });

  if (currentProv || currentKab || currentUnit) {
    const currentYm = currentEffDate ? currentEffDate.slice(0, 7) : '';
    const hasSameEntry = entries.some(
      (e) =>
        normalizeLookupKey(e.provinsi) === normalizeLookupKey(currentProv) &&
        normalizeLookupKey(e.kabupaten) === normalizeLookupKey(currentKab) &&
        e.effectiveYm === currentYm
    );
    if (!hasSameEntry) {
      entries.push({
        provinsi: currentProv,
        kabupaten: currentKab,
        unit: currentUnit,
        effectiveDate: currentEffDate,
        effectiveYm: currentYm,
        source: 'penempatan_aktif',
        order: 999999,
      });
    }
  }

  if (entries.length === 0) {
    return {
      provinsiPenempatan: currentProv,
      kabupatenPenempatan: currentKab,
      unitPenempatan: currentUnit,
      penempatanEffectiveDate: currentEffDate,
      penempatanSource: 'penempatan_aktif',
    };
  }

  // Urutkan kronologis dari tanggal paling awal ke paling baru
  entries.sort((a, b) => {
    const da = a.effectiveDate || '0000-00-00';
    const db = b.effectiveDate || '0000-00-00';
    if (da !== db) return da.localeCompare(db);
    return a.order - b.order;
  });

  // Pilih entri terbaru yang sudah berlaku pada atau sebelum bulan target (effectiveYm <= normYm)
  let chosen: TimelineEntry | null = null;
  for (const entry of entries) {
    if (!entry.effectiveYm || entry.effectiveYm <= normYm) {
      chosen = entry;
    }
  }

  // Jika semua tanggal mutasi berada di masa depan (> normYm), fallback ke entri paling awal yang tersedia
  if (!chosen) {
    chosen = entries[0];
  }

  return {
    provinsiPenempatan: chosen.provinsi || currentProv,
    kabupatenPenempatan: chosen.kabupaten || currentKab,
    unitPenempatan: chosen.unit || currentUnit,
    penempatanEffectiveDate: chosen.effectiveDate,
    penempatanSource: chosen.source,
  };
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
  penempatanEffectiveDate: string;
  penempatanSource: 'riwayat_mutasi' | 'penempatan_aktif';

  // Laporan & Verifikasi
  hasReport: boolean;
  report: KinerjaReportRecord | null;
  verifikasiStatus: KinerjaVerifikasiStatus;
  verifikasiCatatan?: string;
  verifikatorNama?: string;
  verifikasiTimestamp?: string;
  nilaiTersembunyiBelumVerifikasi: boolean;
  amanahLabel: string;
  amanahSource: 'laporan_bulan_ini' | 'kosong';
  nilaiKinerja: number;
  evaluation: KinerjaEvaluationResult | null;

  // Kafalah Khusus (jika aktif, mengabaikan pokok/tunjangan kinerja/amanah/wilayah/keluarga — tetap +Bonus KUD, +Penambah, -Pengurang, Batas Maksimal, & -Izin)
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
  isFullTanggungan: boolean;
  isFullPersaudaraan: boolean;
  tanggunganRulesList: KafalahTanggunganRule[];
  persaudaraanRulesList: KafalahTanggunganRule[];

  // Status Penyaluran Kafalah
  kafalahDisalurkan: number;
  kafalahBelumTersalurkan: number;
  kafalahLebihDisalurkan: number;
  statusPenyaluran: KafalahPenyaluranStatus;
  disbursementItems: KafalahPenyaluranItem[];
  hasNegativeDisbursement: boolean;
  hasOverDisbursement: boolean;
  hasAnomaly: boolean;
  anomalyReasons: string[];

  // Rincian Penambah/Pengurang & Termin dari Menu Tanggungan Kafalah
  penambahRules: KafalahTanggunganRule[];
  pengurangRules: KafalahTanggunganRule[];
  terminLabel: string;

  // Penanda khusus baris yang berasal dari Arsip Historis (2023-2025+)
  isHistoricalArchive?: boolean;
  historicalNote?: string;
}

function resolveReportYearMonth(r: KinerjaReportRecord): string {
  const fromBulan = bulanLaporanToYearMonth(r.bulan_laporan);
  if (fromBulan) return fromBulan;
  const code = String(r.kode_laporan || r.id_laporan || '');
  const m = code.match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:[^0-9]|$)/);
  if (m) return `${m[1]}-${m[2]}`;
  return '';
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
    const ym = resolveReportYearMonth(r);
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
      const prevYm = resolveReportYearMonth(prevLatest);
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
  placementHistory?: PlacementHistoryItem[];
  kafalahRecords?: KafalahRecord[];
  disbursements?: KafalahPenyaluranItem[];
}): DaiKafalahCalculationRow {
  const {
    user,
    scoringConfig,
    tanggunganRules,
    verifikasiList,
    reportForMonth,
    leaves = [],
    quotaCutiSemester = DEFAULT_SEMESTER_CUTI_QUOTA,
    placementHistory = [],
    kafalahRecords = [],
    disbursements = [],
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

  // Aturan Super Admin: jika laporan belum diverifikasi (Diterima), nilai kinerja & nilai kafalah tidak dimunculkan
  const requireVerified = Boolean(tariff.requireVerifiedForNilaiAndKafalah);
  const nilaiTersembunyiBelumVerifikasi =
    requireVerified && verSummary.status !== 'Diterima';

  // Amanah diambil ketat dari Laporan Kinerja pada bulan tersebut
  let amanahLabel = '';
  let amanahSource: DaiKafalahCalculationRow['amanahSource'] = 'kosong';
  if (reportForMonth && String(reportForMonth.amanah || '').trim()) {
    amanahLabel = String(reportForMonth.amanah).trim();
    amanahSource = 'laporan_bulan_ini';
  }

  // Penempatan wilayah historis sesuai bulan (mengikuti tanggal mutasi pada Riwayat Penempatan)
  const resolvedPlacement = resolveDaiPlacementForMonth(user, normYm, placementHistory);
  const provinsiPenempatan = resolvedPlacement.provinsiPenempatan;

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
  const nilaiKinerja = !nilaiTersembunyiBelumVerifikasi && evaluation ? evaluation.totalNilai : 0;
  const bonusKud =
    !nilaiTersembunyiBelumVerifikasi && evaluation
      ? roundToRibuan(evaluation.totalKaryaUnggulanRp)
      : 0;

  // Data Keluarga
  const { jumlahIstri, jumlahAnak } = extractDaiFamilyCounts(user);

  // Jika nilai & kafalah masih menunggu verifikasi laporan, seluruh nominal kafalah tidak dimunculkan (0)
  const kafalahPokok =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus ? 0 : roundToRibuan(tariff.kafalahPokokRp);
  const tunjanganKinerja =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus || !evaluation
      ? 0
      : roundToRibuan(nilaiKinerja * tariff.tunjanganKinerjaPerPoinRp);

  const amanahLookup = lookupTariffMap(tariff.tunjanganAmanah, amanahLabel);
  const tunjanganAmanah =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus ? 0 : roundToRibuan(amanahLookup.nominal);

  const wilayahLookup = lookupTariffMap(tariff.tunjanganWilayah, provinsiPenempatan);
  const tunjanganWilayah =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus ? 0 : roundToRibuan(wilayahLookup.nominal);

  const tunjanganIstriRp =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus
      ? 0
      : roundToRibuan(jumlahIstri * tariff.tunjanganIstriRp);
  const tunjanganAnakRp =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus
      ? 0
      : roundToRibuan(jumlahAnak * tariff.tunjanganAnakRp);
  const tunjanganKeluarga =
    nilaiTersembunyiBelumVerifikasi || isKafalahKhusus
      ? 0
      : roundToRibuan(tunjanganIstriRp + tunjanganAnakRp);

  const penambah = nilaiTersembunyiBelumVerifikasi
    ? 0
    : roundToRibuan(tanggunganSummary.totalPenambah);
  const pengurang = nilaiTersembunyiBelumVerifikasi
    ? 0
    : roundToRibuan(tanggunganSummary.totalPengurang);

  const totalPenambah = nilaiTersembunyiBelumVerifikasi
    ? 0
    : isKafalahKhusus
      ? roundToRibuan(kafalahKhususNominal + bonusKud + penambah)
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
  const kafalahSebelumBatas = nilaiTersembunyiBelumVerifikasi
    ? 0
    : roundToRibuan(Math.max(0, totalPenambah - totalPengurang));

  // Batasan Maksimal Kafalah (default Rp 3.500.000; 0 = tanpa batas)
  const batasMaksimalKafalahRp = roundToRibuan(
    Math.max(0, Number(tariff.batasMaksimalKafalahRp ?? 3500000))
  );
  const isTerkenaBatasMaksimal =
    !nilaiTersembunyiBelumVerifikasi &&
    batasMaksimalKafalahRp > 0 &&
    kafalahSebelumBatas > batasMaksimalKafalahRp;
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
  if (
    !nilaiTersembunyiBelumVerifikasi &&
    leaveDeduction.izinPotongHari > 0 &&
    leaveDeduction.daysInMonth > 0 &&
    kafalahSebelumIzin > 0
  ) {
    const prorated =
      (kafalahSebelumIzin / leaveDeduction.daysInMonth) * leaveDeduction.hariKinerjaEfektif;
    totalKafalah = roundToRibuan(prorated);
    potonganIzin = roundToRibuan(Math.max(0, kafalahSebelumIzin - totalKafalah));
  }
  if (!nilaiTersembunyiBelumVerifikasi && batasMaksimalKafalahRp > 0 && totalKafalah > batasMaksimalKafalahRp) {
    totalKafalah = batasMaksimalKafalahRp;
  }

  // Pembagian Beban Tanggungan: Tanggungan DPW/DPD + DPW/DPD Persaudaraan -> Sisanya Ditanggung Lajnah Dai DPP
  // Jika ada aturan Full 100% Kafalah, pihak penanggung menanggung 100% total kafalah sehingga Tanggungan Lajnah otomatis Rp 0.
  const isFullTanggungan = tanggunganSummary.hasFullTanggungan;
  const isFullPersaudaraan = tanggunganSummary.hasFullPersaudaraan;
  let tanggunganPihakLain = 0;
  let tanggunganPersaudaraan = 0;
  let tanggunganDpp = 0;

  if (!nilaiTersembunyiBelumVerifikasi) {
    if (isFullTanggungan) {
      tanggunganPersaudaraan = roundToRibuan(
        Math.min(totalKafalah, tanggunganSummary.totalPersaudaraan)
      );
      tanggunganPihakLain = roundToRibuan(Math.max(0, totalKafalah - tanggunganPersaudaraan));
      tanggunganDpp = 0;
    } else if (isFullPersaudaraan) {
      tanggunganPihakLain = roundToRibuan(
        Math.min(totalKafalah, tanggunganSummary.totalTanggungan)
      );
      tanggunganPersaudaraan = roundToRibuan(Math.max(0, totalKafalah - tanggunganPihakLain));
      tanggunganDpp = 0;
    } else {
      tanggunganPihakLain = roundToRibuan(tanggunganSummary.totalTanggungan);
      tanggunganPersaudaraan = roundToRibuan(tanggunganSummary.totalPersaudaraan);
      tanggunganDpp = roundToRibuan(
        Math.max(0, totalKafalah - tanggunganPihakLain - tanggunganPersaudaraan)
      );
    }
  }

  // Penyaluran Kafalah: utamakan rincian dari Sheet 22_Penyaluran_Kafalah, fallback ke catatan lama 10_Kafalah
  const daiIdUpper = String(user.id || '').trim().toUpperCase();
  const disbursementItems = (disbursements || [])
    .filter((item) => {
      if (String(item.daiId || '').trim().toUpperCase() !== daiIdUpper) return false;
      return normalizeYearMonth(item.bulan) === normYm;
    })
    .sort((a, b) => {
      const dateCmp = String(b.tanggalPenyaluran || '').localeCompare(String(a.tanggalPenyaluran || ''));
      if (dateCmp !== 0) return dateCmp;
      return String(b.updatedAt || b.createdAt || '').localeCompare(String(a.updatedAt || a.createdAt || ''));
    });

  const disbursementSum = disbursementItems.reduce(
    (sum, item) => sum + Math.round(Number(item.nominal) || 0),
    0
  );
  const hasNegativeDisbursement = disbursementItems.some(
    (item) => Math.round(Number(item.nominal) || 0) < 0
  );

  const legacyRawDisalurkan =
    disbursementItems.length > 0
      ? 0
      : (kafalahRecords || []).reduce((sum, rec) => {
          if (String(rec.userId || '').trim().toUpperCase() !== daiIdUpper) return sum;
          if (normalizeYearMonth(rec.periodeBulan) !== normYm) return sum;
          if (rec.statusPenyaluran !== 'Tersalurkan') return sum;
          return sum + Math.max(0, Number(rec.totalDiterima) || 0);
        }, 0);

  const kafalahDisalurkan =
    disbursementItems.length > 0
      ? disbursementSum
      : nilaiTersembunyiBelumVerifikasi
        ? 0
        : roundToRibuan(legacyRawDisalurkan);

  const kafalahBelumTersalurkan = nilaiTersembunyiBelumVerifikasi
    ? 0
    : Math.max(0, tanggunganDpp - kafalahDisalurkan);
  const kafalahLebihDisalurkan = nilaiTersembunyiBelumVerifikasi
    ? 0
    : Math.max(0, kafalahDisalurkan - tanggunganDpp);

  const hasOverDisbursement = !nilaiTersembunyiBelumVerifikasi && kafalahLebihDisalurkan > 0;
  const hasZeroBillTransfer =
    disbursementItems.length > 0 && tanggunganDpp <= 0 && kafalahDisalurkan > 0;
  const hasNetNegativeDisbursement = kafalahDisalurkan < 0;

  const anomalyReasons: string[] = [];
  if (hasOverDisbursement) {
    if (tanggunganDpp <= 0) {
      anomalyReasons.push('Ada penyaluran saat tagihan Lajnah Rp 0');
    } else {
      anomalyReasons.push(
        `Lebih bayar Rp ${kafalahLebihDisalurkan.toLocaleString('id-ID')} (perlu pengembalian)`
      );
    }
  } else if (hasZeroBillTransfer) {
    anomalyReasons.push('Ada penyaluran saat tagihan Lajnah Rp 0');
  }
  if (hasNegativeDisbursement) {
    anomalyReasons.push('Ada transaksi koreksi / pengembalian minus');
  }
  if (hasNetNegativeDisbursement) {
    anomalyReasons.push('Total bersih penyaluran bernilai minus');
  }
  const hasAnomaly = anomalyReasons.length > 0;

  let statusPenyaluran: KafalahPenyaluranStatus;
  if (kafalahDisalurkan > 0) {
    if (tanggunganDpp > 0 && kafalahDisalurkan < tanggunganDpp) {
      statusPenyaluran = 'Sebagian';
    } else {
      statusPenyaluran = 'Lunas';
    }
  } else if (nilaiTersembunyiBelumVerifikasi || totalKafalah <= 0) {
    statusPenyaluran = 'Belum Ada Tagihan';
  } else if (tanggunganDpp <= 0) {
    statusPenyaluran = 'Ditanggung Daerah';
  } else {
    statusPenyaluran = 'Belum Disalurkan';
  }

  return {
    daiId: user.id,
    namaDai: getCanonicalDaiName(user),
    gender: user.gender,
    user,
    monthYm: normYm,
    monthLabel,
    provinsiPenempatan,
    kabupatenPenempatan: resolvedPlacement.kabupatenPenempatan,
    unitPenempatan: resolvedPlacement.unitPenempatan,
    penempatanEffectiveDate: resolvedPlacement.penempatanEffectiveDate,
    penempatanSource: resolvedPlacement.penempatanSource,
    hasReport,
    report: reportForMonth,
    verifikasiStatus: verSummary.status,
    verifikasiCatatan: String(verSummary.latestVerif?.catatan || '').trim(),
    verifikatorNama: String(verSummary.latestVerif?.nama_verifikator || '').trim(),
    verifikasiTimestamp: String(verSummary.latestVerif?.timestamp || '').trim(),
    nilaiTersembunyiBelumVerifikasi,
    amanahLabel,
    amanahSource,
    nilaiKinerja,
    evaluation: nilaiTersembunyiBelumVerifikasi ? null : evaluation,
    isKafalahKhusus,
    kafalahKhususNominal: nilaiTersembunyiBelumVerifikasi ? 0 : kafalahKhususNominal,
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
    isFullTanggungan,
    isFullPersaudaraan,
    tanggunganRulesList: tanggunganSummary.tanggunganList,
    persaudaraanRulesList: tanggunganSummary.persaudaraanList,
    kafalahDisalurkan,
    kafalahBelumTersalurkan,
    kafalahLebihDisalurkan,
    statusPenyaluran,
    disbursementItems,
    hasNegativeDisbursement,
    hasOverDisbursement,
    hasAnomaly,
    anomalyReasons,
    penambahRules: tanggunganSummary.penambahList,
    pengurangRules: tanggunganSummary.pengurangList,
    terminLabel,
  };
}
