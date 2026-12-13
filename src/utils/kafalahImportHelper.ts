import * as XLSX from 'xlsx';
import type {
  KafalahTanggunganCategory,
  KafalahTanggunganConfig,
  KafalahTanggunganRule,
  PersaudaraanTingkat,
  TerminOptionItem,
  UserAccount,
} from '../types/sapadai';
import type { WilayahMaster } from '../services/wilayahService';
import {
  formatTerminOptionLabel,
  getCurrentYearMonth,
  normalizeYearMonth,
  shiftYearMonth,
} from './kafalahTanggunganHelpers';
import { getCanonicalDaiName } from './kinerjaHelpers';

const MONTH_NAME_MAP: Record<string, number> = {
  januari: 1,
  jan: 1,
  january: 1,
  februari: 2,
  feb: 2,
  pebruari: 2,
  february: 2,
  maret: 3,
  mar: 3,
  march: 3,
  april: 4,
  apr: 4,
  mei: 5,
  may: 5,
  juni: 6,
  jun: 6,
  june: 6,
  juli: 7,
  jul: 7,
  july: 7,
  agustus: 8,
  agu: 8,
  agt: 8,
  agust: 8,
  aug: 8,
  august: 8,
  september: 9,
  sep: 9,
  sept: 9,
  oktober: 10,
  okt: 10,
  oct: 10,
  october: 10,
  november: 11,
  nov: 11,
  nopember: 11,
  nop: 11,
  desember: 12,
  des: 12,
  dec: 12,
  december: 12,
};

export function parseMonthHeaderToYearMonth(raw: unknown): string {
  if (raw === null || raw === undefined || raw === '') return '';

  if (raw instanceof Date && !Number.isNaN(raw.getTime())) {
    const y = raw.getFullYear();
    const m = raw.getMonth() + 1;
    if (y >= 2000 && y <= 2100 && m >= 1 && m <= 12) {
      return `${y}-${String(m).padStart(2, '0')}`;
    }
  }

  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 36500 && raw < 73050) {
    const parsed = XLSX.SSF.parse_date_code(raw);
    if (parsed && parsed.y >= 2000 && parsed.y <= 2100 && parsed.m >= 1 && parsed.m <= 12) {
      return `${parsed.y}-${String(parsed.m).padStart(2, '0')}`;
    }
  }

  const s = String(raw || '').replace(/^'+/, '').trim();
  if (!s) return '';

  const direct = normalizeYearMonth(s);
  if (direct) return direct;

  const dmy = s.match(/^(\d{1,2})[-/](\d{4})$/);
  if (dmy) {
    const mo = Number(dmy[1]);
    const yr = Number(dmy[2]);
    if (yr >= 2000 && yr <= 2100 && mo >= 1 && mo <= 12) {
      return `${yr}-${String(mo).padStart(2, '0')}`;
    }
  }

  const cleaned = s
    .toLowerCase()
    .replace(/[-_.,/]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  const mFirst = cleaned.match(/^([a-z]+)\s+(\d{4})$/);
  if (mFirst && MONTH_NAME_MAP[mFirst[1]]) {
    return `${mFirst[2]}-${String(MONTH_NAME_MAP[mFirst[1]]).padStart(2, '0')}`;
  }

  const yFirst = cleaned.match(/^(\d{4})\s+([a-z]+)$/);
  if (yFirst && MONTH_NAME_MAP[yFirst[2]]) {
    return `${yFirst[1]}-${String(MONTH_NAME_MAP[yFirst[2]]).padStart(2, '0')}`;
  }

  const mTwoDigitYear = cleaned.match(/^([a-z]+)\s+(\d{2})$/);
  if (mTwoDigitYear && MONTH_NAME_MAP[mTwoDigitYear[1]]) {
    const yr = 2000 + Number(mTwoDigitYear[2]);
    return `${yr}-${String(MONTH_NAME_MAP[mTwoDigitYear[1]]).padStart(2, '0')}`;
  }

  return '';
}

export function resolveTerminValueFromImport(
  raw: unknown,
  terminOptions: TerminOptionItem[]
): string {
  const s = String(raw === null || raw === undefined ? '' : raw)
    .replace(/^'+/, '')
    .trim();
  if (!s || s === '-' || s === '0') return '';

  const lower = s.toLowerCase();
  for (const opt of terminOptions) {
    const full = formatTerminOptionLabel(opt);
    const nameOnly = opt.nama.trim();
    if (
      lower === full.toLowerCase() ||
      lower === nameOnly.toLowerCase() ||
      lower.startsWith(`${nameOnly.toLowerCase()} (`)
    ) {
      return full;
    }
  }

  const numMatch = s.match(/^(?:termin\s*|t[-\s]*)?(\d+)$/i);
  if (numMatch) {
    const n = Number(numMatch[1]);
    if (n >= 1) {
      for (const opt of terminOptions) {
        const mOpt = opt.nama.match(/(\d+)/);
        if (mOpt && Number(mOpt[1]) === n) {
          return formatTerminOptionLabel(opt);
        }
      }
      if (n <= terminOptions.length) {
        return formatTerminOptionLabel(terminOptions[n - 1]);
      }
      return `Termin ${n}`;
    }
  }

  return s;
}

function parseNominalCell(raw: unknown): { nominal: number; extraText: string } {
  if (raw === null || raw === undefined || raw === '') {
    return { nominal: 0, extraText: '' };
  }
  if (typeof raw === 'number') {
    return {
      nominal: Number.isFinite(raw) && raw > 0 ? Math.round(raw) : 0,
      extraText: '',
    };
  }
  const s = String(raw).replace(/^'+/, '').trim();
  if (!s || s === '-' || s === '0' || s.toLowerCase() === 'rp 0' || s.toLowerCase() === 'rp0') {
    return { nominal: 0, extraText: '' };
  }

  // Ambil angka nominal (mendukung format Rp 500.000, 500,000, atau teks + angka seperti "DPW 500.000")
  const numCandidate = s.match(/(?:rp\.?\s*)?(\d{1,3}(?:[.,]\d{3})+|\d+)(?:,\d{1,2})?/i);
  if (!numCandidate) {
    return { nominal: 0, extraText: s };
  }
  const digits = numCandidate[1].replace(/[^0-9]/g, '');
  const nominal = digits ? Math.max(0, Math.round(Number(digits))) : 0;
  const leftover = s
    .replace(numCandidate[0], ' ')
    .replace(/rp\.?/gi, ' ')
    .replace(/[-–—:|()]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return { nominal, extraText: leftover };
}

function detectCategoryFromSheetName(sheetName: string): KafalahTanggunganCategory | null {
  const n = sheetName.trim().toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
  if (!n) return null;
  if (n === 'termin' || n.includes('termin')) return 'termin';
  if (n === 'penambah' || n.includes('penambah') || n.includes('tambahan')) return 'penambah';
  if (n === 'pengurang' || n.includes('pengurang') || n.includes('potongan')) return 'pengurang';
  if (n === 'khusus' || n.includes('khusus')) return 'khusus';
  if (n === 'persaudaraan' || n.includes('persaudaraan')) return 'persaudaraan';
  if (n === 'tanggungan' || n.includes('tanggungan')) return 'tanggungan';
  return null;
}

function normalizeCategoryString(raw: unknown): KafalahTanggunganCategory | null {
  const s = String(raw || '').trim().toLowerCase();
  if (!s) return null;
  if (s === 'termin' || s.includes('termin')) return 'termin';
  if (s === 'penambah' || s.includes('penambah') || s.includes('tambah')) return 'penambah';
  if (s === 'pengurang' || s.includes('pengurang') || s.includes('potong')) return 'pengurang';
  if (s === 'khusus' || s.includes('khusus')) return 'khusus';
  if (s === 'persaudaraan' || s.includes('persaudaraan')) return 'persaudaraan';
  if (s === 'tanggungan' || s.includes('tanggungan')) return 'tanggungan';
  return null;
}

function normalizeHeaderKey(raw: unknown): string {
  return String(raw || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
}

function normalizeNameKey(raw: string): string {
  return String(raw || '')
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function matchPersaudaraanWilayah(
  rawText: string,
  rawTingkat: string,
  wilayahMaster: WilayahMaster | null
): {
  tingkat: PersaudaraanTingkat | '';
  kode: string;
  nama: string;
  provinsi: string;
  kabupaten: string;
} {
  const cleanText = String(rawText || '').trim();
  const upperTingkat = String(rawTingkat || '').trim().toUpperCase();
  let inferredTingkat: PersaudaraanTingkat | '' =
    upperTingkat === 'DPW' ? 'DPW' : upperTingkat === 'DPD' ? 'DPD' : '';

  if (!inferredTingkat) {
    if (/\bdpw\b/i.test(cleanText) || /\bprovinsi\b/i.test(cleanText)) {
      inferredTingkat = 'DPW';
    } else if (/\bdpd\b/i.test(cleanText) || /\bkab\.?\b|\bkota\b/i.test(cleanText)) {
      inferredTingkat = 'DPD';
    }
  }

  if (!cleanText) {
    return { tingkat: inferredTingkat, kode: '', nama: '', provinsi: '', kabupaten: '' };
  }

  const stripped = cleanText
    .replace(/^(dpw|dpd|provinsi|prov\.?)\s+/i, '')
    .trim();
  const targetNorm = normalizeNameKey(stripped);

  if (wilayahMaster) {
    // 1. Cek kecocokan kode langsung
    if (inferredTingkat !== 'DPD') {
      const provByCode = wilayahMaster.provinsi.find((p) => p.id === stripped);
      if (provByCode) {
        return {
          tingkat: 'DPW',
          kode: provByCode.id,
          nama: `DPW ${provByCode.nama}`,
          provinsi: provByCode.nama,
          kabupaten: '',
        };
      }
    }
    if (inferredTingkat !== 'DPW') {
      const regByCode = wilayahMaster.kabupaten.find((r) => r.id === stripped);
      if (regByCode) {
        return {
          tingkat: 'DPD',
          kode: regByCode.id,
          nama: `DPD ${regByCode.nama}`,
          provinsi: regByCode.prov || '',
          kabupaten: regByCode.nama,
        };
      }
    }

    // 2. Cek kecocokan nama provinsi (DPW)
    if (inferredTingkat !== 'DPD') {
      const provMatch = wilayahMaster.provinsi.find(
        (p) => normalizeNameKey(p.nama) === targetNorm
      );
      if (provMatch) {
        return {
          tingkat: 'DPW',
          kode: provMatch.id,
          nama: `DPW ${provMatch.nama}`,
          provinsi: provMatch.nama,
          kabupaten: '',
        };
      }
    }

    // 3. Cek kecocokan nama kabupaten/kota (DPD)
    const regMatch = wilayahMaster.kabupaten.find((r) => {
      const fullNorm = normalizeNameKey(r.nama);
      const shortNorm = normalizeNameKey(r.nama.replace(/^(KAB\.?|KABUPATEN|KOTA)\s+/i, ''));
      return fullNorm === targetNorm || shortNorm === targetNorm;
    });
    if (regMatch) {
      return {
        tingkat: 'DPD',
        kode: regMatch.id,
        nama: `DPD ${regMatch.nama}`,
        provinsi: regMatch.prov || '',
        kabupaten: regMatch.nama,
      };
    }
  }

  return {
    tingkat: inferredTingkat || 'DPW',
    kode: '',
    nama: cleanText,
    provinsi: inferredTingkat === 'DPW' ? stripped : '',
    kabupaten: inferredTingkat === 'DPD' ? stripped : '',
  };
}

export interface KafalahImportSheetSummary {
  sheetName: string;
  kategori: KafalahTanggunganCategory | 'campuran';
  format: 'matriks' | 'daftar';
  monthColumnsCount: number;
  firstMonth?: string;
  lastMonth?: string;
  rulesGenerated: number;
  skippedEmptyRows: number;
}

export interface KafalahImportParseResult {
  rules: KafalahTanggunganRule[];
  formatDetected: 'matriks_multi_tab' | 'daftar_flat' | 'campuran' | 'tidak_dikenali';
  sheetsSummary: KafalahImportSheetSummary[];
  warnings: string[];
  unmatchedDaiCount: number;
  totalRowsRead: number;
}

export interface KafalahImportOptions {
  users: UserAccount[];
  config: KafalahTanggunganConfig;
  wilayahMaster: WilayahMaster | null;
  treatLastMonthAsOngoing: boolean;
  defaultTanggunganPihak: string;
  actorLabel: string;
}

export function parseKafalahExcelWorkbook(
  data: ArrayBuffer,
  options: KafalahImportOptions
): KafalahImportParseResult {
  const wb = XLSX.read(data, { type: 'array', cellDates: true });
  const nowStamp = new Date().toISOString().slice(0, 16).replace('T', ' ');
  const batchSeed = Date.now().toString(36).toUpperCase();

  const userById = new Map<string, UserAccount>();
  const userByName = new Map<string, UserAccount>();
  for (const u of options.users) {
    const idKey = String(u.id || '').trim().toUpperCase();
    if (idKey) userById.set(idKey, u);
    const n1 = normalizeNameKey(getCanonicalDaiName(u));
    if (n1 && !userByName.has(n1)) userByName.set(n1, u);
    const n2 = normalizeNameKey(u.namaLengkap);
    if (n2 && !userByName.has(n2)) userByName.set(n2, u);
  }

  const rules: KafalahTanggunganRule[] = [];
  const sheetsSummary: KafalahImportSheetSummary[] = [];
  const warnings: string[] = [];
  let unmatchedDaiCount = 0;
  let totalRowsRead = 0;
  let ruleSeq = 0;

  let sawMatrix = false;
  let sawFlat = false;

  const resolveDaiInfo = (rawId: string, rawName: string) => {
    const cleanId = String(rawId || '').replace(/^'+/, '').trim().toUpperCase();
    const cleanName = String(rawName || '').trim();
    let matchedUser: UserAccount | undefined;
    if (cleanId) matchedUser = userById.get(cleanId);
    if (!matchedUser && cleanName) {
      matchedUser = userByName.get(normalizeNameKey(cleanName));
    }
    const finalId = matchedUser?.id || cleanId;
    const finalName = matchedUser ? getCanonicalDaiName(matchedUser) : cleanName || finalId;
    const finalGender: 'L' | 'P' = matchedUser
      ? matchedUser.gender
      : /^SDA/i.test(finalId)
        ? 'P'
        : 'L';
    return {
      daiId: finalId,
      namaDai: finalName,
      gender: finalGender,
      matched: Boolean(matchedUser),
    };
  };

  for (const sheetName of wb.SheetNames) {
    const lowerSheet = sheetName.trim().toLowerCase();
    if (lowerSheet === 'petunjuk' || lowerSheet === 'panduan' || lowerSheet === 'readme') {
      continue;
    }

    const ws = wb.Sheets[sheetName];
    if (!ws) continue;
    const rows = XLSX.utils.sheet_to_json<unknown[]>(ws, {
      header: 1,
      raw: true,
      defval: '',
    });
    if (!rows || rows.length < 2) continue;

    // Cari baris header (cek 5 baris pertama)
    let headerRowIdx = -1;
    let bestScore = -1;
    for (let r = 0; r < Math.min(5, rows.length); r++) {
      const row = rows[r] || [];
      let score = 0;
      let monthHits = 0;
      for (const cell of row) {
        const hk = normalizeHeaderKey(cell);
        if (['id', 'dai_id', 'daiid', 'id_dai', 'nama', 'nama_dai', 'namadai', 'kategori', 'bulan_mulai', 'bulanmulai'].includes(hk)) {
          score += 3;
        }
        if (parseMonthHeaderToYearMonth(cell)) {
          monthHits += 1;
        }
      }
      if (monthHits >= 2) score += monthHits * 2;
      if (score > bestScore && score >= 3) {
        bestScore = score;
        headerRowIdx = r;
      }
    }

    if (headerRowIdx < 0) continue;

    const headerRow = rows[headerRowIdx] || [];
    const headerKeys = headerRow.map((h) => normalizeHeaderKey(h));

    const findCol = (candidates: string[]): number => {
      for (const cand of candidates) {
        const idx = headerKeys.indexOf(cand);
        if (idx >= 0) return idx;
      }
      return -1;
    };

    const idCol = findCol(['dai_id', 'daiid', 'id_dai', 'kode_dai', 'id']);
    const namaCol = findCol(['nama_dai', 'namadai', 'nama_lengkap', 'nama']);
    const kategoriCol = findCol(['kategori', 'jenis', 'tipe']);
    const bulanMulaiCol = findCol(['bulan_mulai', 'bulanmulai', 'mulai_bulan', 'mulai', 'periode_mulai']);
    const bulanSelesaiCol = findCol(['bulan_selesai', 'bulanselesai', 'sampai_bulan', 'selesai', 'periode_selesai']);
    const nominalCol = findCol(['nominal', 'jumlah', 'nilai', 'besaran', 'rp']);
    const terminCol = findCol(['termin_tanggal', 'termintanggal', 'termin', 'jadwal_termin', 'tgl_termin']);
    const pihakCol = findCol(['pihak_penanggung', 'pihakpenanggung', 'pihak', 'penanggung', 'sumber', 'instansi', 'lembaga']);
    const tingkatCol = findCol(['persaudaraan_tingkat', 'persaudaraantingkat', 'tingkat', 'level_persaudaraan']);
    const wilayahCol = findCol([
      'persaudaraan_nama_wilayah',
      'persaudaraannamawilayah',
      'persaudaraan_wilayah',
      'wilayah_persaudaraan',
      'dpw_dpd',
      'wilayah',
      'daerah',
      'kabupaten',
      'provinsi',
    ]);
    const kodeWilayahCol = findCol(['persaudaraan_kode_wilayah', 'persaudaraankodewilayah', 'kode_wilayah']);
    const ketCol = findCol(['keterangan', 'catatan', 'ket', 'note']);

    // Deteksi kolom bulan (untuk format matriks 6-tab seperti 12 - TANGGUNGAN KAFALAH)
    const monthCols: { colIdx: number; ym: string }[] = [];
    for (let c = 0; c < headerRow.length; c++) {
      if (c === idCol || c === namaCol || c === bulanMulaiCol || c === bulanSelesaiCol) continue;
      const ym = parseMonthHeaderToYearMonth(headerRow[c]);
      if (ym) {
        monthCols.push({ colIdx: c, ym });
      }
    }
    monthCols.sort((a, b) => a.ym.localeCompare(b.ym));

    const sheetCategory = detectCategoryFromSheetName(sheetName);
    const isMatrixSheet = monthCols.length >= 1 && sheetCategory !== null && bulanMulaiCol < 0;
    const isFlatSheet = bulanMulaiCol >= 0 || (kategoriCol >= 0 && (nominalCol >= 0 || terminCol >= 0));

    if (isMatrixSheet && sheetCategory) {
      sawMatrix = true;
      const lastMonthInSheet = monthCols[monthCols.length - 1].ym;
      let sheetRulesCount = 0;
      let skippedEmptyRows = 0;

      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawId = idCol >= 0 ? String(row[idCol] || '').trim() : '';
        const rawName = namaCol >= 0 ? String(row[namaCol] || '').trim() : '';

        // Lewati baris kosong atau baris total
        if (!rawId && !rawName) continue;
        const upperName = rawName.toUpperCase();
        if (upperName === 'TOTAL' || upperName === 'JUMLAH' || upperName.startsWith('TOTAL ')) {
          continue;
        }

        totalRowsRead += 1;
        const daiInfo = resolveDaiInfo(rawId, rawName);
        if (!daiInfo.daiId) {
          skippedEmptyRows += 1;
          continue;
        }

        const rowPihak = pihakCol >= 0 ? String(row[pihakCol] || '').trim() : '';
        const rowTingkat = tingkatCol >= 0 ? String(row[tingkatCol] || '').trim() : '';
        const rowWilayah = wilayahCol >= 0 ? String(row[wilayahCol] || '').trim() : '';
        const rowKodeWilayah = kodeWilayahCol >= 0 ? String(row[kodeWilayahCol] || '').trim() : '';
        const rowKet = ketCol >= 0 ? String(row[ketCol] || '').trim() : '';

        interface MonthEntry {
          ym: string;
          signature: string;
          nominal: number;
          terminTanggal: string;
          pihakPenanggung: string;
          persaudaraanTingkat: PersaudaraanTingkat | '';
          persaudaraanKodeWilayah: string;
          persaudaraanNamaWilayah: string;
          persaudaraanProvinsi: string;
          persaudaraanKabupaten: string;
          keterangan: string;
        }

        const entries: MonthEntry[] = [];

        for (const mc of monthCols) {
          const cellVal = row[mc.colIdx];
          if (cellVal === null || cellVal === undefined || String(cellVal).trim() === '') continue;

          if (sheetCategory === 'termin') {
            const terminLabel = resolveTerminValueFromImport(cellVal, options.config.terminOptions);
            if (!terminLabel) continue;
            entries.push({
              ym: mc.ym,
              signature: `T|${terminLabel}`,
              nominal: 0,
              terminTanggal: terminLabel,
              pihakPenanggung: '',
              persaudaraanTingkat: '',
              persaudaraanKodeWilayah: '',
              persaudaraanNamaWilayah: '',
              persaudaraanProvinsi: '',
              persaudaraanKabupaten: '',
              keterangan: rowKet,
            });
          } else {
            const { nominal, extraText } = parseNominalCell(cellVal);
            if (nominal <= 0) continue;

            let pihak = '';
            let pTingkat: PersaudaraanTingkat | '' = '';
            let pKode = '';
            let pNama = '';
            let pProv = '';
            let pKab = '';
            let ket = rowKet;

            if (sheetCategory === 'tanggungan') {
              pihak = rowPihak || extraText || options.defaultTanggunganPihak || 'DPW';
            } else if (sheetCategory === 'persaudaraan') {
              const wilSource = rowKodeWilayah || rowWilayah || extraText;
              const matchedWil = matchPersaudaraanWilayah(wilSource, rowTingkat, options.wilayahMaster);
              pTingkat = matchedWil.tingkat;
              pKode = matchedWil.kode || rowKodeWilayah;
              pNama = matchedWil.nama || rowWilayah || extraText;
              pProv = matchedWil.provinsi;
              pKab = matchedWil.kabupaten;
            } else if (extraText && !ket) {
              ket = extraText;
            }

            entries.push({
              ym: mc.ym,
              signature: `N|${nominal}|${pihak.toUpperCase()}|${pTingkat}|${pKode || pNama.toUpperCase()}`,
              nominal,
              terminTanggal: '',
              pihakPenanggung: pihak,
              persaudaraanTingkat: pTingkat,
              persaudaraanKodeWilayah: pKode,
              persaudaraanNamaWilayah: pNama,
              persaudaraanProvinsi: pProv,
              persaudaraanKabupaten: pKab,
              keterangan: ket,
            });
          }
        }

        if (entries.length === 0) {
          skippedEmptyRows += 1;
          continue;
        }

        if (!daiInfo.matched) unmatchedDaiCount += 1;

        // Gabungkan bulan-bulan berurutan yang nilainya sama menjadi 1 aturan periode
        let runStart = entries[0];
        let runEndYm = entries[0].ym;
        let runLength = 1;

        const flushRun = () => {
          ruleSeq += 1;
          const endsOnLastCol = runEndYm === lastMonthInSheet;
          const makeOngoing =
            options.treatLastMonthAsOngoing &&
            endsOnLastCol &&
            (monthCols.length === 1 || runLength >= 2);

          rules.push({
            id: `TKF-IMP-${batchSeed}-${ruleSeq}`,
            daiId: daiInfo.daiId,
            namaDai: daiInfo.namaDai,
            gender: daiInfo.gender,
            kategori: sheetCategory,
            bulanMulai: runStart.ym,
            bulanSelesai: makeOngoing ? '' : runEndYm,
            nominal: runStart.nominal,
            terminTanggal: runStart.terminTanggal,
            pihakPenanggung: runStart.pihakPenanggung,
            persaudaraanTingkat: runStart.persaudaraanTingkat,
            persaudaraanKodeWilayah: runStart.persaudaraanKodeWilayah,
            persaudaraanNamaWilayah: runStart.persaudaraanNamaWilayah,
            persaudaraanProvinsi: runStart.persaudaraanProvinsi,
            persaudaraanKabupaten: runStart.persaudaraanKabupaten,
            keterangan: runStart.keterangan,
            status: 'Aktif',
            createdAt: nowStamp,
            createdBy: options.actorLabel,
            updatedAt: nowStamp,
            updatedBy: options.actorLabel,
          });
          sheetRulesCount += 1;
        };

        for (let i = 1; i < entries.length; i++) {
          const cur = entries[i];
          const isConsecutive = shiftYearMonth(runEndYm, 1) === cur.ym;
          if (isConsecutive && cur.signature === runStart.signature) {
            runEndYm = cur.ym;
            runLength += 1;
          } else {
            flushRun();
            runStart = cur;
            runEndYm = cur.ym;
            runLength = 1;
          }
        }
        flushRun();
      }

      sheetsSummary.push({
        sheetName,
        kategori: sheetCategory,
        format: 'matriks',
        monthColumnsCount: monthCols.length,
        firstMonth: monthCols[0]?.ym,
        lastMonth: lastMonthInSheet,
        rulesGenerated: sheetRulesCount,
        skippedEmptyRows,
      });
    } else if (isFlatSheet) {
      sawFlat = true;
      let sheetRulesCount = 0;
      let skippedEmptyRows = 0;

      for (let r = headerRowIdx + 1; r < rows.length; r++) {
        const row = rows[r] || [];
        const rawId = idCol >= 0 ? String(row[idCol] || '').trim() : '';
        const rawName = namaCol >= 0 ? String(row[namaCol] || '').trim() : '';
        if (!rawId && !rawName) continue;

        totalRowsRead += 1;
        const daiInfo = resolveDaiInfo(rawId, rawName);
        if (!daiInfo.daiId) {
          skippedEmptyRows += 1;
          continue;
        }

        const catFromCol = kategoriCol >= 0 ? normalizeCategoryString(row[kategoriCol]) : null;
        const kategori: KafalahTanggunganCategory = catFromCol || sheetCategory || 'tanggungan';

        const bm =
          bulanMulaiCol >= 0
            ? parseMonthHeaderToYearMonth(row[bulanMulaiCol]) || getCurrentYearMonth()
            : getCurrentYearMonth();
        let bs = bulanSelesaiCol >= 0 ? parseMonthHeaderToYearMonth(row[bulanSelesaiCol]) : '';
        if (bs && bs < bm) bs = bm;

        const terminVal =
          kategori === 'termin'
            ? resolveTerminValueFromImport(
                terminCol >= 0 ? row[terminCol] : nominalCol >= 0 ? row[nominalCol] : '',
                options.config.terminOptions
              )
            : '';

        const parsedNom = nominalCol >= 0 ? parseNominalCell(row[nominalCol]) : { nominal: 0, extraText: '' };
        const nominal = kategori === 'termin' ? 0 : parsedNom.nominal;

        if (kategori === 'termin' && !terminVal) {
          skippedEmptyRows += 1;
          continue;
        }
        if (kategori !== 'termin' && nominal <= 0) {
          skippedEmptyRows += 1;
          continue;
        }

        if (!daiInfo.matched) unmatchedDaiCount += 1;

        const rowPihak = pihakCol >= 0 ? String(row[pihakCol] || '').trim() : '';
        const rowTingkat = tingkatCol >= 0 ? String(row[tingkatCol] || '').trim() : '';
        const rowWilayah = wilayahCol >= 0 ? String(row[wilayahCol] || '').trim() : '';
        const rowKodeWilayah = kodeWilayahCol >= 0 ? String(row[kodeWilayahCol] || '').trim() : '';
        const rowKet = ketCol >= 0 ? String(row[ketCol] || '').trim() : '';

        const matchedWil =
          kategori === 'persaudaraan'
            ? matchPersaudaraanWilayah(rowKodeWilayah || rowWilayah, rowTingkat, options.wilayahMaster)
            : { tingkat: '' as const, kode: '', nama: '', provinsi: '', kabupaten: '' };

        ruleSeq += 1;
        rules.push({
          id: `TKF-IMP-${batchSeed}-${ruleSeq}`,
          daiId: daiInfo.daiId,
          namaDai: daiInfo.namaDai,
          gender: daiInfo.gender,
          kategori,
          bulanMulai: bm,
          bulanSelesai: bs,
          nominal,
          terminTanggal: terminVal,
          pihakPenanggung:
            kategori === 'tanggungan'
              ? rowPihak || parsedNom.extraText || options.defaultTanggunganPihak || 'DPW'
              : '',
          persaudaraanTingkat: matchedWil.tingkat,
          persaudaraanKodeWilayah: matchedWil.kode || rowKodeWilayah,
          persaudaraanNamaWilayah: matchedWil.nama || rowWilayah,
          persaudaraanProvinsi: matchedWil.provinsi,
          persaudaraanKabupaten: matchedWil.kabupaten,
          keterangan: rowKet,
          status: 'Aktif',
          createdAt: nowStamp,
          createdBy: options.actorLabel,
          updatedAt: nowStamp,
          updatedBy: options.actorLabel,
        });
        sheetRulesCount += 1;
      }

      sheetsSummary.push({
        sheetName,
        kategori: sheetCategory || 'campuran',
        format: 'daftar',
        monthColumnsCount: 0,
        rulesGenerated: sheetRulesCount,
        skippedEmptyRows,
      });
    } else {
      warnings.push(
        `Lembar "${sheetName}" dilewati karena tidak memiliki kolom bulan maupun kolom kategori yang dikenali.`
      );
    }
  }

  if (unmatchedDaiCount > 0) {
    warnings.push(
      `${unmatchedDaiCount} baris memiliki ID/Nama yang belum ditemukan pada daftar Dai aktif saat ini, namun tetap dapat disimpan sesuai ID aslinya.`
    );
  }

  const formatDetected =
    sawMatrix && sawFlat
      ? 'campuran'
      : sawMatrix
        ? 'matriks_multi_tab'
        : sawFlat
          ? 'daftar_flat'
          : 'tidak_dikenali';

  return {
    rules,
    formatDetected,
    sheetsSummary,
    warnings,
    unmatchedDaiCount,
    totalRowsRead,
  };
}

export function downloadKafalahFlatTemplate(config: KafalahTanggunganConfig): void {
  const sampleTermin = config.terminOptions[0]
    ? formatTerminOptionLabel(config.terminOptions[0])
    : 'Termin 1 (Tgl 1–5)';

  const dataRows = [
    {
      daiId: 'SDI140420260101',
      namaDai: 'A. HASBAR LUKMAN',
      kategori: 'termin',
      bulanMulai: '2026-10',
      bulanSelesai: '',
      nominal: 0,
      terminTanggal: sampleTermin,
      pihakPenanggung: '',
      persaudaraanTingkat: '',
      persaudaraanNamaWilayah: '',
      keterangan: 'Pencairan rutin termin 1',
    },
    {
      daiId: 'SDI140420260101',
      namaDai: 'A. HASBAR LUKMAN',
      kategori: 'penambah',
      bulanMulai: '2026-10',
      bulanSelesai: '2026-12',
      nominal: 250000,
      terminTanggal: '',
      pihakPenanggung: '',
      persaudaraanTingkat: '',
      persaudaraanNamaWilayah: '',
      keterangan: 'Tunjangan tambahan daerah terpencil',
    },
    {
      daiId: 'SDI140420260102',
      namaDai: 'A. MUH. AZ SYAHIR',
      kategori: 'pengurang',
      bulanMulai: '2026-10',
      bulanSelesai: '2026-10',
      nominal: 100000,
      terminTanggal: '',
      pihakPenanggung: '',
      persaudaraanTingkat: '',
      persaudaraanNamaWilayah: '',
      keterangan: 'Potongan khusus bulan Oktober',
    },
    {
      daiId: 'SDI140420260103',
      namaDai: 'A. MUH. BINTANG RESQI',
      kategori: 'khusus',
      bulanMulai: '2026-10',
      bulanSelesai: '',
      nominal: 1500000,
      terminTanggal: '',
      pihakPenanggung: '',
      persaudaraanTingkat: '',
      persaudaraanNamaWilayah: '',
      keterangan: 'Kafalah khusus non-kinerja',
    },
    {
      daiId: 'SDI140420260104',
      namaDai: 'ABD. KHOLIQ FATURRAHMAN',
      kategori: 'tanggungan',
      bulanMulai: '2026-10',
      bulanSelesai: '',
      nominal: 500000,
      terminTanggal: '',
      pihakPenanggung: 'DPW',
      persaudaraanTingkat: '',
      persaudaraanNamaWilayah: '',
      keterangan: 'Tanggungan pihak DPW',
    },
    {
      daiId: 'SDI140420260105',
      namaDai: 'ABD. RAHMAN S. YUNUS',
      kategori: 'persaudaraan',
      bulanMulai: '2026-10',
      bulanSelesai: '',
      nominal: 400000,
      terminTanggal: '',
      pihakPenanggung: '',
      persaudaraanTingkat: 'DPW',
      persaudaraanNamaWilayah: 'Sulawesi Selatan',
      keterangan: 'Program persaudaraan DPW',
    },
  ];

  const guideRows = [
    { Kolom: 'daiId', Penjelasan: 'ID Dai / Daiyah (contoh: SDI140420260101). Wajib diisi.' },
    { Kolom: 'namaDai', Penjelasan: 'Nama lengkap Dai / Daiyah (opsional jika daiId sudah benar).' },
    { Kolom: 'kategori', Penjelasan: 'Isi salah satu: termin, penambah, pengurang, khusus, tanggungan, persaudaraan.' },
    { Kolom: 'bulanMulai', Penjelasan: 'Bulan mulai berlaku. Boleh format 2026-10 atau Oktober 2026.' },
    { Kolom: 'bulanSelesai', Penjelasan: 'Kosongkan jika berlaku Seterusnya. Isi 2026-10 jika hanya 1 bulan.' },
    { Kolom: 'nominal', Penjelasan: 'Nominal Rupiah angka saja (contoh: 500000). Isi 0 untuk kategori termin.' },
    { Kolom: 'terminTanggal', Penjelasan: 'Khusus kategori termin. Cukup isi angka 1, 2, 3, 4 atau nama termin.' },
    { Kolom: 'pihakPenanggung', Penjelasan: 'Khusus kategori tanggungan (contoh: DPW, DPD, Ponpes, Sekolah).' },
    { Kolom: 'persaudaraanTingkat', Penjelasan: 'Khusus kategori persaudaraan: isi DPW atau DPD.' },
    { Kolom: 'persaudaraanNamaWilayah', Penjelasan: 'Nama Provinsi (untuk DPW) atau Kabupaten/Kota (untuk DPD).' },
    { Kolom: 'keterangan', Penjelasan: 'Catatan tambahan (opsional).' },
    { Kolom: 'Catatan Penting', Penjelasan: 'Tidak perlu membuat kolom id. ID unik akan dibuat otomatis saat diimpor.' },
  ];

  const wb = XLSX.utils.book_new();
  const wsData = XLSX.utils.json_to_sheet(dataRows);
  const wsGuide = XLSX.utils.json_to_sheet(guideRows);
  XLSX.utils.book_append_sheet(wb, wsData, 'Data_Tanggungan');
  XLSX.utils.book_append_sheet(wb, wsGuide, 'Petunjuk');
  XLSX.writeFile(wb, 'Template_Tanggungan_Kafalah_SAPADAI.xlsx');
}
