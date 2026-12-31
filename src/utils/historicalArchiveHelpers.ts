import * as XLSX from 'xlsx';
import type {
  HistoricalArchiveRecord,
  HistoricalArchiveStatus,
  KinerjaReportRecord,
  KinerjaScoringConfig,
  KinerjaVerifikasiRecord,
  KinerjaVerifikasiStatus,
  UserAccount,
} from '../types/sapadai';
import type { DaiKafalahCalculationRow } from './kafalahCalculation';
import { bulanLaporanToYearMonth } from './kafalahCalculation';
import { formatYearMonthId } from './kafalahTanggunganHelpers';
import { getCanonicalDaiName } from './kinerjaHelpers';
import {
  evaluateKinerjaReport,
  normalizeKinerjaScoringConfig,
  type KinerjaEvaluationResult,
} from './kinerjaScoring';
import { getDaiMonthKafalahLeaveDeduction } from './leaveHelpers';

/* ============================================================================
   1. KONVERSI & PENGGABUNGAN ARSIP HISTORIS (NON-DESTRUKTIF TERHADAP DATA AKTIF)
   ============================================================================ */

export const HISTORICAL_REPORT_PREFIX = 'HIST::';

export function isHistoricalSyntheticReport(report?: KinerjaReportRecord | null): boolean {
  if (!report) return false;
  return String(report.id_laporan || '').startsWith(HISTORICAL_REPORT_PREFIX);
}

export function historicalRecordToSyntheticReport(
  rec: HistoricalArchiveRecord,
  user?: UserAccount | null
): KinerjaReportRecord {
  const gender = user?.gender || (rec.daiId.startsWith('SDA') ? 'P' : 'L');
  const bulanLaporan = rec.bulanLaporan || formatYearMonthId(rec.bulanYm);
  return {
    timestamp: rec.updatedAt || `${rec.bulanYm}-28 23:59:00`,
    kode_laporan: `ARSIP-${rec.bulanYm}`,
    id_laporan: `${HISTORICAL_REPORT_PREFIX}${rec.id}`,
    bulan_laporan: bulanLaporan,
    id_pengguna: rec.daiId,
    nama_dai: rec.namaDai || (user ? getCanonicalDaiName(user) : rec.daiId),
    amanah: 'Arsip Historis',
    upload_persetujuan: '',
    a1_jml: rec.a1Jml || 0,
    a1_rincian: '',
    a2_jml: rec.a2Jml || 0,
    a2_rincian: '',
    a3_jml: rec.a3Jml || 0,
    a3_rincian: '',
    a4_jml: rec.a4Jml || 0,
    a4_rincian: '',
    a5_jml: rec.a5Jml || 0,
    a5_rincian: '',
    waktu_berkantor_jam: rec.waktuBerkantorJam || 0,
    sharing_dai_jml: rec.sharingDaiJml || 0,
    sharing_dai_rincian: '',
    c1_halaqah: rec.c1Halaqah || 0,
    c1_peserta: rec.c1Peserta || 0,
    c1_aktif: rec.c1Aktif || 0,
    c2_dirosa_halaqah: 0,
    c2_dirosa_peserta: 0,
    c2_dirosa_aktif: 0,
    c2_tahsin_halaqah: 0,
    c2_tahsin_peserta: 0,
    c2_tahsin_aktif: 0,
    c2_total_halaqah: rec.c2TotalHalaqah || 0,
    c2_total_peserta: rec.c2TotalPeserta || 0,
    c2_total_aktif: rec.c2TotalAktif || 0,
    khotbah_jumat: rec.khotbahJumat || 0,
    taklim_tablig: rec.taklimTablig || 0,
    silaturahmi_internal_jml: rec.silaturahmiInternalJml || 0,
    silaturahmi_internal_rincian: '',
    silaturahmi_eksternal_jml: rec.silaturahmiEksternalJml || 0,
    silaturahmi_eksternal_rincian: '',
    kegiatan_lainnya: rec.catatan || '',
    marhalah: '',
    nama_murabbi: '',
    wa_murabbi: '',
    ketidakhadiran_tarbiyah: 0,
    nama_pimpinan: '',
    jabatan_pimpinan: '',
    wa_pimpinan: '',
    c1_rincian: '',
    c2_rincian: '',
    gender,
  };
}

export function historicalRecordToSyntheticVerif(
  rec: HistoricalArchiveRecord
): KinerjaVerifikasiRecord {
  const mappedStatus: KinerjaVerifikasiStatus =
    rec.statusLaporan === 'Ditolak'
      ? 'Ditolak'
      : rec.statusLaporan === 'Menunggu Verifikasi'
        ? 'Menunggu Verifikasi'
        : rec.statusLaporan === 'Belum Lapor'
          ? 'Belum Masuk'
          : 'Diterima';
  return {
    timestamp: rec.updatedAt || `${rec.bulanYm}-28 23:59:00`,
    id_verifikator: 'ARSIP_HISTORIS',
    nama_verifikator: 'Arsip Historis',
    bulan_laporan: rec.bulanLaporan || formatYearMonthId(rec.bulanYm),
    id_dai: rec.daiId,
    id_laporan: `${HISTORICAL_REPORT_PREFIX}${rec.id}`,
    status: mappedStatus,
    catatan: rec.catatan || 'Data Arsip Historis',
  };
}

/**
 * Menggabungkan laporan & verifikasi aktif dengan Arsip Historis.
 * ATURAN MUTLAK: Jika (daiId, bulanYm) sudah ada di data aktif, data aktif SELALU menang
 * sehingga data & rumus aktif tidak pernah tertimpa atau terganggu.
 */
export function mergeReportsWithHistoricalArchive(params: {
  liveReports: KinerjaReportRecord[];
  liveVerifikasi: KinerjaVerifikasiRecord[];
  historicalRecords: HistoricalArchiveRecord[];
  users?: UserAccount[];
}): {
  mergedReports: KinerjaReportRecord[];
  mergedVerifikasi: KinerjaVerifikasiRecord[];
  historicalByDaiYm: Map<string, HistoricalArchiveRecord>;
  liveKeys: Set<string>;
} {
  const { liveReports, liveVerifikasi, historicalRecords, users = [] } = params;
  const userMap = new Map<string, UserAccount>();
  users.forEach((u) => {
    const k = String(u.id || '').trim().toUpperCase();
    if (k) userMap.set(k, u);
  });

  const liveKeys = new Set<string>();
  liveReports.forEach((r) => {
    const daiKey = String(r.id_pengguna || '').trim().toUpperCase();
    const ym = bulanLaporanToYearMonth(r.bulan_laporan);
    if (daiKey && ym) liveKeys.add(`${daiKey}::${ym}`);
  });

  const liveVerifKeys = new Set<string>();
  liveVerifikasi.forEach((v) => {
    const daiKey = String(v.id_dai || '').trim().toUpperCase();
    const ym = bulanLaporanToYearMonth(v.bulan_laporan);
    if (daiKey && ym) liveVerifKeys.add(`${daiKey}::${ym}`);
  });

  const historicalByDaiYm = new Map<string, HistoricalArchiveRecord>();
  const synthReports: KinerjaReportRecord[] = [];
  const synthVerifs: KinerjaVerifikasiRecord[] = [];

  (historicalRecords || []).forEach((rec) => {
    const daiKey = String(rec.daiId || '').trim().toUpperCase();
    const ym = String(rec.bulanYm || '').trim();
    if (!daiKey || !ym) return;
    const compositeKey = `${daiKey}::${ym}`;
    if (liveKeys.has(compositeKey)) return; // Data aktif selalu diprioritaskan

    historicalByDaiYm.set(compositeKey, rec);

    // Jika statusnya "Belum Lapor", tetap simpan di map historis (untuk kafalah/status)
    // namun hanya buat synthetic report jika status bukan Belum Lapor atau ada angka capaian
    const hasAnyMetric =
      rec.waktuBerkantorJam > 0 ||
      rec.c1Halaqah > 0 ||
      rec.c1Aktif > 0 ||
      rec.c2TotalHalaqah > 0 ||
      rec.c2TotalAktif > 0 ||
      rec.khotbahJumat > 0 ||
      rec.taklimTablig > 0 ||
      rec.silaturahmiEksternalJml > 0 ||
      rec.silaturahmiInternalJml > 0 ||
      rec.sharingDaiJml > 0;

    if (rec.statusLaporan !== 'Belum Lapor' || hasAnyMetric) {
      synthReports.push(historicalRecordToSyntheticReport(rec, userMap.get(daiKey)));
      if (!liveVerifKeys.has(compositeKey)) {
        synthVerifs.push(historicalRecordToSyntheticVerif(rec));
      }
    }
  });

  return {
    mergedReports: [...liveReports, ...synthReports],
    mergedVerifikasi: [...liveVerifikasi, ...synthVerifs],
    historicalByDaiYm,
    liveKeys,
  };
}

/**
 * Membangun baris DaiKafalahCalculationRow khusus untuk data Arsip Historis:
 * - Nilai Kinerja & Level: dihitung OTOMATIS memakai rumus bobot & level yang sama (evaluateKinerjaReport)
 * - Status Laporan: sesuai status arsip
 * - Total Kafalah: langsung diambil APA ADANYA dari Excel (mengabaikan rumus pokok/tunjangan/penambah/pengurang)
 */
export function buildHistoricalKafalahRow(params: {
  user: UserAccount;
  record: HistoricalArchiveRecord;
  scoringConfig: KinerjaScoringConfig;
}): DaiKafalahCalculationRow {
  const { user, record, scoringConfig } = params;
  const cfg = normalizeKinerjaScoringConfig(scoringConfig);
  const synthReport =
    record.statusLaporan === 'Belum Lapor' &&
    record.waktuBerkantorJam === 0 &&
    record.c1Halaqah === 0 &&
    record.c1Aktif === 0 &&
    record.c2TotalHalaqah === 0 &&
    record.c2TotalAktif === 0 &&
    record.khotbahJumat === 0 &&
    record.taklimTablig === 0 &&
    record.silaturahmiEksternalJml === 0
      ? null
      : historicalRecordToSyntheticReport(record, user);

  const hasReport = Boolean(synthReport);
  const verifikasiStatus: KinerjaVerifikasiStatus =
    record.statusLaporan === 'Ditolak'
      ? 'Ditolak'
      : record.statusLaporan === 'Menunggu Verifikasi'
        ? 'Menunggu Verifikasi'
        : record.statusLaporan === 'Belum Lapor'
          ? 'Belum Masuk'
          : 'Diterima';
  const [ymYearStr, ymMonthStr] = String(record.bulanYm || '2024-01').split('-');
  const ymYear = Number(ymYearStr) || 2024;
  const ymMonth = Number(ymMonthStr) || 1;

  const evaluation: KinerjaEvaluationResult | null = synthReport
    ? evaluateKinerjaReport(synthReport, cfg, user.gender)
    : null;
  const nilaiKinerja = evaluation ? evaluation.totalNilai : 0;
  const totalKafalah = Math.max(0, Math.round(Number(record.totalKafalah) || 0));

  return {
    daiId: user.id,
    namaDai: getCanonicalDaiName(user) || record.namaDai || user.id,
    gender: user.gender === 'P' ? 'P' : 'L',
    user,
    monthYm: record.bulanYm,
    monthLabel: record.bulanLaporan || formatYearMonthId(record.bulanYm),
    provinsiPenempatan: user.provinsiPenempatan || '',
    kabupatenPenempatan: user.kabupatenPenempatan || '',
    unitPenempatan: user.unitPenempatan || '',
    penempatanEffectiveDate: '',
    penempatanSource: 'penempatan_aktif',

    hasReport,
    report: synthReport,
    verifikasiStatus,
    nilaiTersembunyiBelumVerifikasi: false,
    amanahLabel: 'Arsip Historis',
    amanahSource: 'kosong',
    nilaiKinerja,
    evaluation,

    isKafalahKhusus: false,
    kafalahKhususNominal: 0,
    khususRule: null,

    jumlahIstri: 0,
    jumlahAnak: 0,
    tunjanganIstriRp: 0,
    tunjanganAnakRp: 0,

    kafalahPokok: 0,
    tunjanganKinerja: 0,
    bonusKud: 0,
    tunjanganAmanah: 0,
    tunjanganWilayah: 0,
    tunjanganKeluarga: 0,
    penambah: 0,
    totalPenambah: 0,

    pengurang: 0,
    totalPengurang: 0,

    kafalahSebelumBatas: totalKafalah,
    batasMaksimalKafalahRp: 0,
    isTerkenaBatasMaksimal: false,
    selisihBatasMaksimal: 0,
    kafalahSebelumIzin: totalKafalah,

    leaveDeduction: getDaiMonthKafalahLeaveDeduction(user.id, ymYear, ymMonth, []),
    potonganIzin: 0,

    totalKafalah,

    tanggunganPihakLain: 0,
    tanggunganPersaudaraan: 0,
    tanggunganDpp: totalKafalah,
    isFullTanggungan: false,
    isFullPersaudaraan: false,
    tanggunganRulesList: [],
    persaudaraanRulesList: [],

    kafalahDisalurkan: totalKafalah,
    kafalahBelumTersalurkan: 0,
    kafalahLebihDisalurkan: 0,
    statusPenyaluran: totalKafalah > 0 ? 'Lunas' : 'Belum Ada Tagihan',
    disbursementItems: [],
    hasNegativeDisbursement: false,
    hasOverDisbursement: false,
    hasAnomaly: false,
    anomalyReasons: [],

    penambahRules: [],
    pengurangRules: [],
    terminLabel: 'Arsip Historis',
    isHistoricalArchive: true,
    historicalNote: record.catatan || 'Data arsip historis (nominal total kafalah final dari Excel).',
  };
}

/* ============================================================================
   2. HELPER RENTANG PERIODE (DEFAULT 6 BULAN TERAKHIR, TAHUN, SEMUA, KUSTOM)
   ============================================================================ */

export type PeriodRangePreset = '6m' | '3m' | '12m' | 'all' | 'custom' | `year:${string}`;

export function extractAvailableYearsDesc(monthsAsc: string[]): string[] {
  const years = new Set<string>();
  monthsAsc.forEach((ym) => {
    const y = String(ym || '').slice(0, 4);
    if (/^\d{4}$/.test(y)) years.add(y);
  });
  return Array.from(years).sort((a, b) => b.localeCompare(a));
}

export function resolveMonthsByRangePreset(
  monthsAsc: string[],
  preset: PeriodRangePreset,
  customStartYm?: string,
  customEndYm?: string
): string[] {
  if (!monthsAsc || monthsAsc.length === 0) return [];
  if (preset === 'all') return monthsAsc;
  if (preset === '3m') return monthsAsc.slice(-3);
  if (preset === '6m') return monthsAsc.slice(-6);
  if (preset === '12m') return monthsAsc.slice(-12);
  if (preset.startsWith('year:')) {
    const yr = preset.slice(5);
    const filtered = monthsAsc.filter((ym) => ym.startsWith(`${yr}-`));
    return filtered.length > 0 ? filtered : monthsAsc.slice(-6);
  }
  // custom
  const s = customStartYm || monthsAsc[0];
  const e = customEndYm || monthsAsc[monthsAsc.length - 1];
  const lo = s <= e ? s : e;
  const hi = s <= e ? e : s;
  const filtered = monthsAsc.filter((ym) => ym >= lo && ym <= hi);
  return filtered.length > 0 ? filtered : monthsAsc.slice(-6);
}

/* ============================================================================
   3. TEMPLATE EXCEL, PARSING & VALIDASI UPLOAD ARSIP HISTORIS (2023 - 2025+)
   ============================================================================ */

const INDO_MONTH_MAP: Array<{ num: number; keys: string[] }> = [
  { num: 1, keys: ['januari', 'jan', 'january'] },
  { num: 2, keys: ['februari', 'feb', 'pebruari', 'february'] },
  { num: 3, keys: ['maret', 'mar', 'march'] },
  { num: 4, keys: ['april', 'apr'] },
  { num: 5, keys: ['mei', 'may'] },
  { num: 6, keys: ['juni', 'jun', 'june'] },
  { num: 7, keys: ['juli', 'jul', 'july'] },
  { num: 8, keys: ['agustus', 'agu', 'agt', 'aug', 'august'] },
  { num: 9, keys: ['september', 'sep', 'sept'] },
  { num: 10, keys: ['oktober', 'okt', 'oct', 'october'] },
  { num: 11, keys: ['november', 'nov', 'nop'] },
  { num: 12, keys: ['desember', 'des', 'dec', 'december'] },
];

export function parseFlexiblePeriodToYm(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';
  // Excel date serial number (e.g. 44927 -> 2023-01-01)
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 35000 && raw < 70000) {
    const dt = XLSX.SSF.parse_date_code(raw);
    if (dt && dt.y >= 2000 && dt.y <= 2100 && dt.m >= 1 && dt.m <= 12) {
      return `${dt.y}-${String(dt.m).padStart(2, '0')}`;
    }
  }
  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    return `${raw.getFullYear()}-${String(raw.getMonth() + 1).padStart(2, '0')}`;
  }

  const s = String(raw).trim();
  if (!s) return '';

  // YYYY-MM or YYYY/M
  const mIso = s.match(/^(\d{4})[-/.\s](\d{1,2})(?:[-/.\s]\d{1,2})?$/);
  if (mIso) {
    const y = Number(mIso[1]);
    const mo = Number(mIso[2]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12) {
      return `${y}-${String(mo).padStart(2, '0')}`;
    }
  }

  // MM/YYYY or MM-YYYY
  const mRev = s.match(/^(\d{1,2})[-/.](\d{4})$/);
  if (mRev) {
    const mo = Number(mRev[1]);
    const y = Number(mRev[2]);
    if (y >= 2000 && y <= 2100 && mo >= 1 && mo <= 12) {
      return `${y}-${String(mo).padStart(2, '0')}`;
    }
  }

  // Nama bulan Indonesia/Inggris + Tahun (e.g. "Januari 2023", "Okt-2024")
  const lower = s.toLowerCase();
  const yMatch = lower.match(/\b(20\d{2})\b/);
  if (yMatch) {
    for (const item of INDO_MONTH_MAP) {
      if (item.keys.some((k) => new RegExp(`\\b${k}\\b`, 'i').test(lower) || lower.includes(k))) {
        return `${yMatch[1]}-${String(item.num).padStart(2, '0')}`;
      }
    }
  }

  return '';
}

function parseExcelNumber(raw: unknown): number {
  if (raw === null || raw === undefined || raw === '') return 0;
  if (typeof raw === 'number') return Number.isFinite(raw) && raw >= 0 ? raw : 0;
  let cleaned = String(raw).replace(/rp\.?/gi, '').replace(/[^\d.,-]/g, '').trim();
  if (!cleaned) return 0;
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/\./g, '').replace(',', '.');
  } else if (/^\d{1,3}(,\d{3})+(\.\d+)?$/.test(cleaned)) {
    cleaned = cleaned.replace(/,/g, '');
  } else if (cleaned.includes(',') && !cleaned.includes('.')) {
    cleaned = cleaned.replace(',', '.');
  } else {
    cleaned = cleaned.replace(/,/g, '');
  }
  const n = Number(cleaned);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function normalizeStatusInput(raw: unknown): HistoricalArchiveStatus {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return 'Diterima';
  if (s.includes('tolak')) return 'Ditolak';
  if (s.includes('belum') || s === 'tidak lapor' || s === 'alpha' || s === '-') return 'Belum Lapor';
  if (s.includes('tunggu') || s.includes('menunggu') || s.includes('proses') || s.includes('revisi')) {
    return 'Menunggu Verifikasi';
  }
  return 'Diterima';
}

function normalizePersonName(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export interface ParsedHistoricalRowPreview {
  rowNum: number;
  valid: boolean;
  error?: string;
  isOverwrite: boolean;
  matchedBy: 'id' | 'nama' | 'none';
  record: HistoricalArchiveRecord;
  previewScore: number;
  previewLevelName: string;
}

export interface ParsedHistoricalExcelResult {
  rows: ParsedHistoricalRowPreview[];
  validCount: number;
  overwriteCount: number;
  errorCount: number;
  detectedYears: string[];
}

function normalizeHeaderKey(h: string): string {
  return String(h || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function pickColValue(normRow: Record<string, unknown>, aliases: string[]): unknown {
  for (const alias of aliases) {
    if (normRow[alias] !== undefined && normRow[alias] !== '') {
      return normRow[alias];
    }
  }
  // Partial substring fallback for slightly renamed Indonesian headers
  const keys = Object.keys(normRow);
  for (const alias of aliases) {
    const found = keys.find((k) => k === alias || k.includes(alias));
    if (found && normRow[found] !== undefined && normRow[found] !== '') {
      return normRow[found];
    }
  }
  return '';
}

export async function parseHistoricalArchiveExcelFile(params: {
  file: File;
  users: UserAccount[];
  existingRecords: HistoricalArchiveRecord[];
  scoringConfig: KinerjaScoringConfig;
}): Promise<ParsedHistoricalExcelResult> {
  const { file, users, existingRecords, scoringConfig } = params;
  const buf = await file.arrayBuffer();
  const wb = XLSX.read(buf, { type: 'array', cellDates: false });

  // Prioritaskan sheet "Input_Arsip_Historis", jika tidak ada ambil sheet pertama
  const targetSheetName =
    wb.SheetNames.find((n) => /input|arsip|data|rekap/i.test(n)) || wb.SheetNames[0];
  const sheet = wb.Sheets[targetSheetName];
  if (!sheet) {
    return { rows: [], validCount: 0, overwriteCount: 0, errorCount: 0, detectedYears: [] };
  }

  const rawRows = XLSX.utils.sheet_to_json<Record<string, unknown>>(sheet, { defval: '' });
  const cfg = normalizeKinerjaScoringConfig(scoringConfig);

  // Build lookup maps for Dai ID & Name
  const userById = new Map<string, UserAccount>();
  const usersByNormName = new Map<string, UserAccount[]>();
  users.forEach((u) => {
    const idUp = String(u.id || '').trim().toUpperCase();
    if (idUp) userById.set(idUp, u);
    const namesToIndex = new Set<string>([
      normalizePersonName(getCanonicalDaiName(u)),
      normalizePersonName(u.namaLengkap),
      normalizePersonName(u.profil?.namaLengkapTanpaGelar || ''),
      normalizePersonName(u.profil?.namaSesuaiKtp || ''),
    ]);
    namesToIndex.forEach((nm) => {
      if (!nm) return;
      const list = usersByNormName.get(nm) || [];
      if (!list.some((x) => x.id === u.id)) list.push(u);
      usersByNormName.set(nm, list);
    });
  });

  const existingIdSet = new Set(existingRecords.map((r) => r.id));
  const seenInFile = new Set<string>();
  const yearSet = new Set<string>();
  const previews: ParsedHistoricalRowPreview[] = [];

  rawRows.forEach((rawObj, idx) => {
    const normRow: Record<string, unknown> = {};
    Object.entries(rawObj).forEach(([k, v]) => {
      const nk = normalizeHeaderKey(k);
      if (nk) normRow[nk] = v;
    });

    const rawId = String(
      pickColValue(normRow, ['id_dai', 'dai_id', 'id_pengguna', 'id', 'kode_dai']) || ''
    )
      .trim()
      .toUpperCase();
    const rawName = String(
      pickColValue(normRow, ['nama_dai', 'nama_dai_daiyah', 'nama_lengkap', 'nama']) || ''
    ).trim();
    const rawPeriode = pickColValue(normRow, [
      'periode_yyyy_mm',
      'periode',
      'bulan_ym',
      'bulan_laporan',
      'bulan',
    ]);
    const rawTahun = String(pickColValue(normRow, ['tahun', 'year']) || '').trim();

    // Lewati baris kosong total atau baris contoh keterangan
    if (!rawId && !rawName && !rawPeriode) return;

    let bulanYm = parseFlexiblePeriodToYm(rawPeriode);
    if (!bulanYm && rawPeriode && rawTahun) {
      bulanYm = parseFlexiblePeriodToYm(`${String(rawPeriode).trim()} ${rawTahun}`);
    }

    // Match user by ID first, then exact normalized name
    let matchedUser: UserAccount | null = null;
    let matchedBy: 'id' | 'nama' | 'none' = 'none';
    let matchError = '';

    if (rawId && userById.has(rawId)) {
      matchedUser = userById.get(rawId) || null;
      matchedBy = 'id';
    } else if (rawName) {
      const candidates = usersByNormName.get(normalizePersonName(rawName)) || [];
      if (candidates.length === 1) {
        matchedUser = candidates[0];
        matchedBy = 'nama';
      } else if (candidates.length > 1) {
        matchError = `Nama "${rawName}" cocok dengan ${candidates.length} Dai. Mohon isi ID Dai.`;
      }
    }

    const finalDaiId = matchedUser ? matchedUser.id.toUpperCase() : rawId;
    const finalNama = matchedUser ? getCanonicalDaiName(matchedUser) : rawName;

    const statusLaporan = normalizeStatusInput(
      pickColValue(normRow, ['status_laporan', 'status_verifikasi', 'status'])
    );
    const totalKafalah = Math.round(
      parseExcelNumber(
        pickColValue(normRow, ['total_kafalah_rp', 'total_kafalah', 'jumlah_kafalah', 'kafalah'])
      )
    );

    const waktuBerkantorJam = parseExcelNumber(
      pickColValue(normRow, ['waktu_berkantor_jam', 'waktu_berkantor', 'berkantor_jam', 'berkantor'])
    );
    const sharingDaiJml = parseExcelNumber(
      pickColValue(normRow, ['sharing_sesama_dai', 'sharing_dai_jml', 'sharing_dai', 'sharing'])
    );
    const c1Halaqah = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_tarbiyah_jumlah_halaqah',
        'halaqah_tarbiah_jumlah_halaqah',
        'c1_halaqah',
        'tarbiyah_halaqah',
        'jml_halaqah_tarbiyah',
      ])
    );
    const c1Peserta = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_tarbiyah_total_peserta',
        'halaqah_tarbiah_total_peserta',
        'c1_peserta',
        'tarbiyah_peserta',
        'peserta_tarbiyah',
      ])
    );
    const c1Aktif = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_tarbiyah_peserta_aktif',
        'halaqah_tarbiah_peserta_aktif',
        'c1_aktif',
        'tarbiyah_aktif',
        'peserta_aktif_tarbiyah',
      ])
    );
    const c2TotalHalaqah = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_quran_jumlah_halaqah',
        'halaqah_qur_an_jumlah_halaqah',
        'c2_total_halaqah',
        'quran_halaqah',
        'jml_halaqah_quran',
      ])
    );
    const c2TotalPeserta = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_quran_total_peserta',
        'halaqah_qur_an_total_peserta',
        'c2_total_peserta',
        'quran_peserta',
        'peserta_quran',
      ])
    );
    const c2TotalAktif = parseExcelNumber(
      pickColValue(normRow, [
        'halaqah_quran_peserta_aktif',
        'halaqah_qur_an_peserta_aktif',
        'c2_total_aktif',
        'quran_aktif',
        'peserta_aktif_quran',
      ])
    );
    const khotbahJumat = parseExcelNumber(
      pickColValue(normRow, ['khotbah_jumat', 'khutbah_jumat', 'khotbah', 'khutbah'])
    );
    const taklimTablig = parseExcelNumber(
      pickColValue(normRow, ['dakwah_umum', 'taklim_tablig', 'taklim', 'tabligh', 'tablig'])
    );
    const silaturahmiInternalJml = parseExcelNumber(
      pickColValue(normRow, [
        'silaturahmi_internal',
        'silaturahmi_internal_jml',
        'silaturrahmi_internal',
      ])
    );
    const silaturahmiEksternalJml = parseExcelNumber(
      pickColValue(normRow, [
        'silaturahmi_eksternal',
        'silaturahmi_eksternal_jml',
        'silaturrahmi_eksternal',
      ])
    );
    const a1Jml = parseExcelNumber(pickColValue(normRow, ['a1_jml', 'karya_a1', 'a1']));
    const a2Jml = parseExcelNumber(pickColValue(normRow, ['a2_jml', 'karya_a2', 'a2']));
    const a3Jml = parseExcelNumber(pickColValue(normRow, ['a3_jml', 'karya_a3', 'a3']));
    const a4Jml = parseExcelNumber(pickColValue(normRow, ['a4_jml', 'karya_a4', 'a4']));
    const a5Jml = parseExcelNumber(pickColValue(normRow, ['a5_jml', 'karya_a5', 'a5']));
    const catatan = String(pickColValue(normRow, ['catatan', 'keterangan', 'notes']) || '').trim();

    let error = matchError;
    if (!error && !matchedUser) {
      error = finalDaiId
        ? `ID Dai "${finalDaiId}" tidak ditemukan di database SDM.`
        : `Nama "${rawName || '-'}" tidak cocok dengan database SDM. Isi kolom ID Dai.`;
    }
    if (!error && !bulanYm) {
      error = `Format periode "${String(rawPeriode || '-')}" tidak dikenali. Gunakan YYYY-MM (mis. 2023-01) atau "Januari 2023".`;
    }

    const recId = `${finalDaiId}::${bulanYm}`;
    if (!error && seenInFile.has(recId)) {
      error = `Duplikat periode ${bulanYm} untuk ${finalDaiId} di dalam file Excel ini.`;
    }

    const record: HistoricalArchiveRecord = {
      id: recId,
      daiId: finalDaiId,
      namaDai: finalNama,
      bulanYm,
      bulanLaporan: bulanYm ? formatYearMonthId(bulanYm) : '',
      statusLaporan,
      totalKafalah,
      waktuBerkantorJam,
      sharingDaiJml,
      c1Halaqah,
      c1Peserta,
      c1Aktif,
      c2TotalHalaqah,
      c2TotalPeserta,
      c2TotalAktif,
      khotbahJumat,
      taklimTablig,
      silaturahmiInternalJml,
      silaturahmiEksternalJml,
      a1Jml,
      a2Jml,
      a3Jml,
      a4Jml,
      a5Jml,
      catatan,
    };

    let previewScore = 0;
    let previewLevelName = '-';
    if (!error && matchedUser) {
      seenInFile.add(recId);
      yearSet.add(bulanYm.slice(0, 4));
      if (statusLaporan !== 'Belum Lapor') {
        const synth = historicalRecordToSyntheticReport(record, matchedUser);
        const ev = evaluateKinerjaReport(synth, cfg, matchedUser.gender);
        previewScore = ev.totalNilai;
        previewLevelName = ev.level.nama;
      }
    }

    previews.push({
      rowNum: idx + 2,
      valid: !error,
      error: error || undefined,
      isOverwrite: !error && existingIdSet.has(recId),
      matchedBy,
      record,
      previewScore,
      previewLevelName,
    });
  });

  const validCount = previews.filter((p) => p.valid).length;
  const overwriteCount = previews.filter((p) => p.valid && p.isOverwrite).length;
  const errorCount = previews.filter((p) => !p.valid).length;

  return {
    rows: previews,
    validCount,
    overwriteCount,
    errorCount,
    detectedYears: Array.from(yearSet).sort(),
  };
}

export function downloadHistoricalArchiveTemplate(users: UserAccount[]): void {
  const daiUsers = users
    .filter(
      (u) =>
        u.role === 'dai' ||
        u.role === 'daiyah' ||
        u.roles?.includes('dai') ||
        u.roles?.includes('daiyah')
    )
    .sort((a, b) => getCanonicalDaiName(a).localeCompare(getCanonicalDaiName(b), 'id'));

  const sample1 = daiUsers[0];
  const sample2 = daiUsers[1] || daiUsers[0];

  const inputRows = [
    {
      'ID Dai': sample1?.id || 'SDI140420260001',
      'Nama Dai / Daiyah': sample1 ? getCanonicalDaiName(sample1) : 'CONTOH NAMA DAI',
      'Periode (YYYY-MM)': '2023-01',
      'Status Laporan': 'Diterima',
      'Total Kafalah (Rp)': 1500000,
      'Waktu Berkantor (Jam)': 108,
      'Halaqah Tarbiyah - Jumlah Halaqah': 4,
      'Halaqah Tarbiyah - Total Peserta': 42,
      'Halaqah Tarbiyah - Peserta Aktif': 38,
      "Halaqah Qur'an - Jumlah Halaqah": 3,
      "Halaqah Qur'an - Total Peserta": 32,
      "Halaqah Qur'an - Peserta Aktif": 28,
      'Khotbah Jumat': 3,
      'Dakwah Umum (Taklim & Tablig)': 4,
      'Silaturahmi Eksternal': 4,
      'Silaturahmi Internal': 3,
      'Sharing Sesama Dai': 2,
      'Karya A1 (Opsional)': 0,
      'Karya A2 (Opsional)': 0,
      'Karya A3 (Opsional)': 0,
      'Karya A4 (Opsional)': 0,
      'Karya A5 (Opsional)': 0,
      Catatan: 'Contoh baris — silakan hapus/ganti dengan data sebenarnya',
    },
    {
      'ID Dai': sample2?.id || 'SDI140420260002',
      'Nama Dai / Daiyah': sample2 ? getCanonicalDaiName(sample2) : 'CONTOH NAMA DAI 2',
      'Periode (YYYY-MM)': '2024-06',
      'Status Laporan': 'Diterima',
      'Total Kafalah (Rp)': 1750000,
      'Waktu Berkantor (Jam)': 96,
      'Halaqah Tarbiyah - Jumlah Halaqah': 3,
      'Halaqah Tarbiyah - Total Peserta': 35,
      'Halaqah Tarbiyah - Peserta Aktif': 30,
      "Halaqah Qur'an - Jumlah Halaqah": 2,
      "Halaqah Qur'an - Total Peserta": 24,
      "Halaqah Qur'an - Peserta Aktif": 20,
      'Khotbah Jumat': 2,
      'Dakwah Umum (Taklim & Tablig)': 5,
      'Silaturahmi Eksternal': 3,
      'Silaturahmi Internal': 2,
      'Sharing Sesama Dai': 1,
      'Karya A1 (Opsional)': 0,
      'Karya A2 (Opsional)': 0,
      'Karya A3 (Opsional)': 0,
      'Karya A4 (Opsional)': 0,
      'Karya A5 (Opsional)': 0,
      Catatan: '',
    },
  ];

  const refRows = daiUsers.map((u, i) => ({
    No: i + 1,
    'ID Dai': u.id,
    'Nama Dai / Daiyah': getCanonicalDaiName(u),
    Kategori: u.gender === 'P' ? 'Daiyah' : 'Dai',
    Provinsi: u.provinsiPenempatan || '-',
    'Kabupaten / Kota': u.kabupatenPenempatan || '-',
    Status: u.statusKeaktifan || 'Aktif',
  }));

  const guideRows = [
    {
      Bagian: '1. Pengisian Dasar',
      Panduan:
        'Isi data di sheet Input_Arsip_Historis. Cukup masukkan baris untuk bulan yang memang ada datanya (Dai yang baru mulai 2024 tidak perlu dibuatkan baris 2023).',
    },
    {
      Bagian: '2. ID Dai & Nama',
      Panduan:
        'Sangat disarankan mengisi kolom ID Dai (salin dari sheet Referensi_Dai). Jika ID Dai dikosongkan, sistem akan mencocokkan otomatis berdasarkan Nama Dai yang sama persis.',
    },
    {
      Bagian: '3. Format Periode',
      Panduan:
        'Gunakan format YYYY-MM (contoh: 2023-01, 2024-12, 2025-07) atau format nama bulan Indonesia (contoh: Januari 2023).',
    },
    {
      Bagian: '4. Status Laporan',
      Panduan:
        'Isi dengan: Diterima, Belum Lapor, Menunggu Verifikasi, atau Ditolak. Jika dikosongkan, otomatis dianggap Diterima.',
    },
    {
      Bagian: '5. Total Kafalah (Rp)',
      Panduan:
        'Masukkan nominal total kafalah final dalam angka rupiah (contoh: 1500000). Sistem langsung menampilkan nominal ini apa adanya tanpa memakai rumus kafalah aktif.',
    },
    {
      Bagian: '6. Capaian Indikator Kinerja',
      Panduan:
        'Nilai Kinerja (0-100) dan Level (Level I - IV) dihitung otomatis dari 8 indikator utama menggunakan rumus bobot aktif. Halaqah Qur\'an diisi gabungan Tahsin & Dirosa.',
    },
    {
      Bagian: '7. Keamanan Data Aktif',
      Panduan:
        'Data arsip disimpan terpisah (sheet 16_Arsip_Historis). Jika bulan tersebut sudah ada di data laporan/kafalah aktif aplikasi, data aktif tetap menjadi prioritas.',
    },
  ];

  const wb = XLSX.utils.book_new();
  const wsInput = XLSX.utils.json_to_sheet(inputRows);
  wsInput['!cols'] = [
    { wch: 18 },
    { wch: 28 },
    { wch: 18 },
    { wch: 16 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 18 },
    { wch: 14 },
    { wch: 18 },
    { wch: 16 },
    { wch: 16 },
    { wch: 16 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 14 },
    { wch: 32 },
  ];

  const wsRef = XLSX.utils.json_to_sheet(refRows);
  wsRef['!cols'] = [
    { wch: 6 },
    { wch: 18 },
    { wch: 30 },
    { wch: 10 },
    { wch: 22 },
    { wch: 24 },
    { wch: 12 },
  ];

  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  wsGuide['!cols'] = [{ wch: 26 }, { wch: 95 }];

  XLSX.utils.book_append_sheet(wb, wsInput, 'Input_Arsip_Historis');
  XLSX.utils.book_append_sheet(wb, wsRef, 'Referensi_Dai');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Panduan_Pengisian');

  XLSX.writeFile(wb, 'Template_Arsip_Historis_SAPADAI_2023_2025.xlsx');
}

export function exportHistoricalArchiveToExcel(
  records: HistoricalArchiveRecord[],
  users: UserAccount[],
  scoringConfig: KinerjaScoringConfig
): void {
  const cfg = normalizeKinerjaScoringConfig(scoringConfig);
  const userMap = new Map<string, UserAccount>();
  users.forEach((u) => userMap.set(u.id.toUpperCase(), u));

  const sorted = [...records].sort((a, b) =>
    a.bulanYm !== b.bulanYm
      ? a.bulanYm.localeCompare(b.bulanYm)
      : (a.namaDai || a.daiId).localeCompare(b.namaDai || b.daiId, 'id')
  );

  const rows = sorted.map((rec) => {
    const user = userMap.get(rec.daiId.toUpperCase());
    const ev =
      rec.statusLaporan !== 'Belum Lapor'
        ? evaluateKinerjaReport(
            historicalRecordToSyntheticReport(rec, user),
            cfg,
            user?.gender || 'L'
          )
        : null;
    return {
      'ID Dai': rec.daiId,
      'Nama Dai / Daiyah': user ? getCanonicalDaiName(user) : rec.namaDai,
      'Periode (YYYY-MM)': rec.bulanYm,
      'Status Laporan': rec.statusLaporan,
      'Nilai Kinerja': ev ? ev.totalNilai : 0,
      'Level Kinerja': ev ? ev.level.nama : '-',
      'Total Kafalah (Rp)': rec.totalKafalah,
      'Waktu Berkantor (Jam)': rec.waktuBerkantorJam,
      'Halaqah Tarbiyah - Jumlah Halaqah': rec.c1Halaqah,
      'Halaqah Tarbiyah - Total Peserta': rec.c1Peserta,
      'Halaqah Tarbiyah - Peserta Aktif': rec.c1Aktif,
      "Halaqah Qur'an - Jumlah Halaqah": rec.c2TotalHalaqah,
      "Halaqah Qur'an - Total Peserta": rec.c2TotalPeserta,
      "Halaqah Qur'an - Peserta Aktif": rec.c2TotalAktif,
      'Khotbah Jumat': rec.khotbahJumat,
      'Dakwah Umum (Taklim & Tablig)': rec.taklimTablig,
      'Silaturahmi Eksternal': rec.silaturahmiEksternalJml,
      'Silaturahmi Internal': rec.silaturahmiInternalJml,
      'Sharing Sesama Dai': rec.sharingDaiJml,
      'Karya A1 (Opsional)': rec.a1Jml,
      'Karya A2 (Opsional)': rec.a2Jml,
      'Karya A3 (Opsional)': rec.a3Jml,
      'Karya A4 (Opsional)': rec.a4Jml,
      'Karya A5 (Opsional)': rec.a5Jml,
      Catatan: rec.catatan || '',
    };
  });

  const wb = XLSX.utils.book_new();
  const ws = XLSX.utils.json_to_sheet(rows);
  XLSX.utils.book_append_sheet(wb, ws, 'Arsip_Historis');
  XLSX.writeFile(wb, `Arsip_Historis_SAPADAI_${new Date().toISOString().slice(0, 10)}.xlsx`);
}
