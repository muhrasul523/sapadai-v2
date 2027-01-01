import type { GenderCode, UserAccount } from '../types/sapadai';

export interface WilayahPulau {
  id: string;
  nama: string;
}

export interface WilayahProvinsi {
  id: string;
  nama: string;
  pulauId: string;
  pulau: string;
}

export interface WilayahKabupaten {
  id: string;
  nama: string;
  provId: string;
  prov: string;
  pulauId: string;
  pulau: string;
  originalIndex: number;
}

export interface WilayahKelurahan {
  id: string;
  nama: string;
}

export interface WilayahKecamatan {
  id: string;
  nama: string;
  kelurahan: WilayahKelurahan[];
}

export interface WilayahKecIndexItem {
  id: string;
  nama: string;
  kabId: string;
}

export interface WilayahKelIndexItem {
  id: string;
  nama: string;
  kecId: string;
}

export interface WilayahMaster {
  version: string;
  counts: {
    pulau: number;
    provinsi: number;
    kabupaten: number;
  };
  pulau: WilayahPulau[];
  provinsi: WilayahProvinsi[];
  kabupaten: WilayahKabupaten[];
}

export interface WilayahSelection {
  pulauId?: string;
  pulau: string;
  provId?: string;
  provinsi: string;
  kabId?: string;
  kabupaten: string;
  kecId?: string;
  kecamatan?: string;
  kelId?: string;
  kelurahan?: string;
}

export interface UnitPenempatanRef {
  kode: string;
  unit: string;
}

/**
 * Daftar Unit Resmi Penempatan Dai (DPP/DPW/DPD/DPC/DPR) & Daiyah (MWP/MWW/MWD/MWC/MWR)
 * Wahdah Islamiyah.
 */
export const OFFICIAL_UNITS: UnitPenempatanRef[] = [
  // Unit Struktural Dai (Laki-laki)
  { kode: '193', unit: 'DPP' },
  { kode: '102', unit: 'DPW' },
  { kode: '103', unit: 'DPD' },
  { kode: '104', unit: 'DPC' },
  { kode: '105', unit: 'DPR' },
  // Unit Struktural Daiyah (Perempuan / Muslimah Wahdah)
  { kode: '193', unit: 'MWP' },
  { kode: '102', unit: 'MWW' },
  { kode: '103', unit: 'MWD' },
  { kode: '104', unit: 'MWC' },
  { kode: '105', unit: 'MWR' },
  // Unit Pendidikan, Lembaga, Pusat, & Eksternal
  { kode: '106', unit: 'Pendidikan/Ponpes WI' },
  { kode: '106', unit: 'Internal lainnya' },
  { kode: '191', unit: 'STIBA' },
  { kode: '192', unit: 'Sekolah Dai' },
  { kode: '192', unit: 'Sekolah Daiyah' },
  { kode: '195', unit: 'Lajnah Dai' },
  { kode: '196', unit: 'WIZ' },
  { kode: '197', unit: 'Sekolah Pusat' },
  { kode: '194', unit: 'DPP lainnya' },
  { kode: '198', unit: 'Lainnya' },
  { kode: '199', unit: 'Eksternal' },
];

const IKHWAN_ONLY_UNITS = new Set(['DPP', 'DPW', 'DPD', 'DPC', 'DPR', 'Sekolah Dai', 'DPP lainnya']);
const AKHWAT_ONLY_UNITS = new Set(['MWP', 'MWW', 'MWD', 'MWC', 'MWR', 'Sekolah Daiyah']);

/**
 * Mengembalikan daftar unit yang sesuai dengan jenis kelamin SDM:
 * - Laki-laki (Dai): DPP, DPW, DPD, DPC, DPR + unit umum
 * - Perempuan (Daiyah): MWP, MWW, MWD, MWC, MWR + unit umum
 */
export function getUnitsForGender(
  gender: GenderCode,
  sourceUnits: UnitPenempatanRef[] = OFFICIAL_UNITS
): UnitPenempatanRef[] {
  const mergedMap = new Map<string, UnitPenempatanRef>();
  for (const u of OFFICIAL_UNITS) mergedMap.set(u.unit, u);
  for (const u of sourceUnits) {
    if (u?.unit) mergedMap.set(u.unit, u);
  }
  const all = Array.from(mergedMap.values());
  if (gender === 'P') {
    return all.filter((u) => !IKHWAN_ONLY_UNITS.has(u.unit));
  }
  return all.filter((u) => !AKHWAT_ONLY_UNITS.has(u.unit));
}

export type UnitLocationMode = 'provinsi' | 'kabupaten' | 'kecamatan' | 'kelurahan' | 'pusat_optional';

export function getUnitLocationMode(unitName: string): UnitLocationMode {
  const u = (unitName || '').trim().toUpperCase().replace(/\s+/g, ' ');
  if (
    ['DPW', 'MWW', 'NON DPW', 'NON-DPW', 'NONDPW', 'NON MWW', 'NON-MWW', 'NONMWW'].includes(u)
  ) {
    return 'provinsi';
  }
  if (u === 'DPC' || u === 'MWC') return 'kecamatan';
  if (u === 'DPR' || u === 'MWR') return 'kelurahan';
  if (
    [
      'DPD',
      'MWD',
      'NON DPD',
      'NON-DPD',
      'NONDPD',
      'NON MWD',
      'NON-MWD',
      'NONMWD',
      'RINTISAN',
      'PENDIDIKAN/PONPES WI',
      'INTERNAL LAINNYA',
    ].includes(u)
  ) {
    return 'kabupaten';
  }
  return 'pusat_optional';
}

/**
 * Menghasilkan teks SK Penempatan otomatis berdasarkan Unit, status terbentuk (DPD/Non DPD & DPW/Non DPW),
 * serta Wilayah terpilih (mencantumkan Kabupaten & Provinsi untuk DPD / Non DPD).
 * Tetap dapat diedit bebas oleh Super Admin di kolom input.
 */
export function generateAutoSkPenempatan(
  unitName: string,
  sel: Partial<WilayahSelection>,
  options?: { isFormed?: boolean }
): string {
  const unit = String(unitName || '').trim();
  if (!unit) return '';
  const u = unit.toUpperCase().replace(/\s+/g, ' ');
  const prov = String(sel.provinsi || '').trim();
  const kab = String(sel.kabupaten || '').trim();
  const kec = String(sel.kecamatan || '').trim();
  const kel = String(sel.kelurahan || '').trim();

  const joinKabProv = [kab, prov].filter(Boolean).join(', ');
  const kecLabel = kec ? (/^kec\.?\s/i.test(kec) ? kec : `Kec. ${kec}`) : '';

  // DPD / Non DPD (Ikhwan) — wajib cantumkan Kabupaten & Provinsi
  const isExplicitNonDpd =
    u === 'NON DPD' || u === 'NON-DPD' || u === 'NONDPD' || u === 'RINTISAN';
  if (u === 'DPD' || isExplicitNonDpd) {
    if (isExplicitNonDpd || options?.isFormed === false) {
      return joinKabProv
        ? `Non DPD Wahdah Islamiyah ${joinKabProv}`
        : 'Non DPD Wahdah Islamiyah';
    }
    return joinKabProv
      ? `Dewan Pimpinan Daerah Wahdah Islamiyah ${joinKabProv}`
      : 'Dewan Pimpinan Daerah Wahdah Islamiyah';
  }

  // MWD / Non MWD (Muslimah Wahdah Daerah) — wajib cantumkan Kabupaten & Provinsi
  const isExplicitNonMwd = u === 'NON MWD' || u === 'NON-MWD' || u === 'NONMWD';
  if (u === 'MWD' || isExplicitNonMwd) {
    if (isExplicitNonMwd || options?.isFormed === false) {
      return joinKabProv
        ? `Non MWD Muslimah Wahdah ${joinKabProv}`
        : 'Non MWD Muslimah Wahdah';
    }
    return joinKabProv
      ? `Muslimah Wahdah Daerah ${joinKabProv}`
      : 'Muslimah Wahdah Daerah';
  }

  // DPW / Non DPW (Ikhwan)
  const isExplicitNonDpw = u === 'NON DPW' || u === 'NON-DPW' || u === 'NONDPW';
  if (u === 'DPW' || isExplicitNonDpw) {
    if (isExplicitNonDpw || options?.isFormed === false) {
      return prov ? `Non DPW Wahdah Islamiyah ${prov}` : 'Non DPW Wahdah Islamiyah';
    }
    return prov
      ? `Dewan Pimpinan Wilayah Wahdah Islamiyah ${prov}`
      : 'Dewan Pimpinan Wilayah Wahdah Islamiyah';
  }

  // MWW / Non MWW (Muslimah Wahdah Wilayah)
  const isExplicitNonMww = u === 'NON MWW' || u === 'NON-MWW' || u === 'NONMWW';
  if (u === 'MWW' || isExplicitNonMww) {
    if (isExplicitNonMww || options?.isFormed === false) {
      return prov ? `Non MWW Muslimah Wahdah ${prov}` : 'Non MWW Muslimah Wahdah';
    }
    return prov ? `Muslimah Wahdah Wilayah ${prov}` : 'Muslimah Wahdah Wilayah';
  }

  // DPC / MWC (Kecamatan)
  if (u === 'DPC' || u === 'MWC') {
    const loc = [kecLabel, kab, prov].filter(Boolean).join(', ');
    const prefix =
      u === 'MWC' ? 'Muslimah Wahdah Cabang' : 'Dewan Pimpinan Cabang Wahdah Islamiyah';
    return loc ? `${prefix} ${loc}` : prefix;
  }

  // DPR / MWR (Kelurahan / Desa)
  if (u === 'DPR' || u === 'MWR') {
    const loc = [kel, kecLabel, kab, prov].filter(Boolean).join(', ');
    const prefix =
      u === 'MWR' ? 'Muslimah Wahdah Ranting' : 'Dewan Pimpinan Ranting Wahdah Islamiyah';
    return loc ? `${prefix} ${loc}` : prefix;
  }

  // DPP / MWP
  if (u === 'DPP') return 'Dewan Pimpinan Pusat Wahdah Islamiyah';
  if (u === 'MWP') return 'Muslimah Wahdah Pusat';

  // Unit Pendidikan, Lembaga, Pusat lainnya, & Eksternal
  if (joinKabProv) return `${unit} — ${joinKabProv}`;
  return unit;
}

/**
 * Aturan ID Dai / Daiyah Resmi SAPADAI:
 * - SDI140420260101 (Laki-laki / Dai)
 * - SDA140420260101 (Perempuan / Daiyah)
 *   - SDI = Dai, SDA = Daiyah
 *   - 1404 = kode tetap
 *   - YYYY = 4 digit tahun dibuatnya akun (mis. 2026)
 *   - NNNN = 4 digit urutan global mulai 0101, 0102, 0103, dst (berlanjut lintas Dai & Daiyah)
 */
export function generateSdmId(allUsers: Pick<UserAccount, 'id'>[], gender: GenderCode): string {
  const prefix = gender === 'P' ? 'SDA' : 'SDI';
  const yyyy = String(new Date().getFullYear());
  let maxSeq = 100; // sehingga urutan pertama selalu 0101
  for (const u of allUsers) {
    const id = String(u.id || '').trim().toUpperCase();
    // Hanya hitung urutan dari akun berformat SDI / SDA / SDY yang memiliki akhiran 4 digit
    if (/^(SDI|SDA|SDY)/.test(id)) {
      const m = id.match(/(\d{4})$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!Number.isNaN(n) && n > maxSeq) {
          maxSeq = n;
        }
      }
    }
  }
  const nextSeq = String(maxSeq + 1).padStart(4, '0');
  return `${prefix}1404${yyyy}${nextSeq}`;
}

export function computePlacementIds(
  unitKode: string,
  unitName: string,
  sel: Partial<WilayahSelection>
): { idWilayah: string; idPenempatan: string } {
  const kode = String(unitKode || '').trim();
  const unit = String(unitName || '').trim();
  if (!unit || !kode) return { idWilayah: '', idPenempatan: '' };

  const mode = getUnitLocationMode(unit);

  if (mode === 'provinsi') {
    if (!sel.provId) return { idWilayah: '', idPenempatan: '' };
    const idWilayah = `${sel.provId}.00.00.0000`;
    return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
  }

  if (mode === 'kabupaten' || mode === 'kecamatan' || mode === 'kelurahan') {
    if (sel.kelId) {
      return { idWilayah: sel.kelId, idPenempatan: `${kode}.${sel.kelId}` };
    }
    if (sel.kecId) {
      const idWilayah = `${sel.kecId}.0000`;
      return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
    }
    if (sel.kabId) {
      const shortId = String(sel.kabId).split('.').slice(0, 2).join('.');
      const idWilayah = `${shortId}.00.0000`;
      return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
    }
    return { idWilayah: '', idPenempatan: '' };
  }

  // Unit Pusat / Eksternal (DPP, MWP, STIBA, WIZ, Lajnah Dai, Eksternal, dll)
  if (sel.kelId) {
    return { idWilayah: sel.kelId, idPenempatan: `${kode}.${sel.kelId}` };
  }
  if (sel.kecId) {
    const idWilayah = `${sel.kecId}.0000`;
    return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
  }
  if (sel.kabId) {
    const shortId = String(sel.kabId).split('.').slice(0, 2).join('.');
    const idWilayah = `${shortId}.00.0000`;
    return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
  }
  if (sel.provId) {
    const idWilayah = `${sel.provId}.00.00.0000`;
    return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
  }

  const fallbackWilayah = '99.99.99.9999';
  return {
    idWilayah: fallbackWilayah,
    idPenempatan: `${kode}.${fallbackWilayah}`,
  };
}

// Compact tuple shape stored in public/data/wilayah/prov/{provId}.json
type RawProvinceFile = Record<string, Array<[string, string, Array<[string, string]>]>>;
type RawKecTuple = [string, string, string]; // [kecId, kecNama, kabId]
type RawKelTuple = [string, string, string]; // [kelId, kelNama, kecId]

let cachedMaster: WilayahMaster | null = null;
let masterPromise: Promise<WilayahMaster> | null = null;
const provinceCache = new Map<string, Record<string, WilayahKecamatan[]>>();

let cachedKecIndex: WilayahKecIndexItem[] | null = null;
let kecIndexPromise: Promise<WilayahKecIndexItem[]> | null = null;

let cachedKelIndex: WilayahKelIndexItem[] | null = null;
let kelIndexPromise: Promise<WilayahKelIndexItem[]> | null = null;

function resolveDataUrl(relativePath: string): string {
  const base = import.meta.env.BASE_URL || './';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${normalizedBase}${relativePath.replace(/^\/+/, '')}`;
}

export const wilayahService = {
  async loadMaster(): Promise<WilayahMaster> {
    if (cachedMaster) return cachedMaster;
    if (!masterPromise) {
      masterPromise = fetch(resolveDataUrl('data/wilayah/wilayah-master.json'))
        .then((res) => {
          if (!res.ok) throw new Error(`Gagal memuat master kode wilayah (HTTP ${res.status})`);
          return res.json() as Promise<WilayahMaster>;
        })
        .then((data) => {
          cachedMaster = data;
          return data;
        })
        .catch((err) => {
          masterPromise = null;
          throw err;
        });
    }
    return masterPromise;
  },

  async loadKecamatanIndex(): Promise<WilayahKecIndexItem[]> {
    if (cachedKecIndex) return cachedKecIndex;
    if (!kecIndexPromise) {
      kecIndexPromise = fetch(resolveDataUrl('data/wilayah/kecamatan-index.json'))
        .then((res) => {
          if (!res.ok) throw new Error(`Gagal memuat indeks kecamatan (HTTP ${res.status})`);
          return res.json() as Promise<RawKecTuple[]>;
        })
        .then((tuples) => {
          cachedKecIndex = tuples.map(([id, nama, kabId]) => ({ id, nama, kabId }));
          return cachedKecIndex;
        })
        .catch((err) => {
          kecIndexPromise = null;
          throw err;
        });
    }
    return kecIndexPromise;
  },

  async loadKelurahanIndex(): Promise<WilayahKelIndexItem[]> {
    if (cachedKelIndex) return cachedKelIndex;
    if (!kelIndexPromise) {
      kelIndexPromise = fetch(resolveDataUrl('data/wilayah/kelurahan-index.json'))
        .then((res) => {
          if (!res.ok) throw new Error(`Gagal memuat indeks kelurahan (HTTP ${res.status})`);
          return res.json() as Promise<RawKelTuple[]>;
        })
        .then((tuples) => {
          cachedKelIndex = tuples.map(([id, nama, kecId]) => ({ id, nama, kecId }));
          return cachedKelIndex;
        })
        .catch((err) => {
          kelIndexPromise = null;
          throw err;
        });
    }
    return kelIndexPromise;
  },

  async loadKecamatanByKab(provId: string, kabId: string): Promise<WilayahKecamatan[]> {
    const cleanProv = String(provId || '').trim();
    const cleanKab = String(kabId || '').trim();
    if (!cleanProv || !cleanKab) return [];

    if (!provinceCache.has(cleanProv)) {
      const res = await fetch(resolveDataUrl(`data/wilayah/prov/${cleanProv}.json`));
      if (!res.ok) {
        throw new Error(`Gagal memuat kecamatan/kelurahan provinsi ${cleanProv}`);
      }
      const raw = (await res.json()) as RawProvinceFile;
      const parsed: Record<string, WilayahKecamatan[]> = {};
      Object.entries(raw).forEach(([kId, kecTuples]) => {
        parsed[kId] = kecTuples.map(([kecId, kecNama, kelTuples]) => ({
          id: kecId,
          nama: kecNama,
          kelurahan: kelTuples.map(([kelId, kelNama]) => ({ id: kelId, nama: kelNama })),
        }));
      });
      provinceCache.set(cleanProv, parsed);
    }

    const byProv = provinceCache.get(cleanProv);
    return byProv?.[cleanKab] || [];
  },

  findKabupatenByName(master: WilayahMaster, kabName?: string, provName?: string): WilayahKabupaten | undefined {
    const q = (kabName || '').trim().toLowerCase();
    if (!q) return undefined;
    const pQ = (provName || '').trim().toLowerCase();

    const exact = master.kabupaten.find(
      (k) => k.nama.toLowerCase() === q && (!pQ || k.prov.toLowerCase() === pQ)
    );
    if (exact) return exact;

    const cleanQ = q.replace(/^(kab\.|kabupaten|kota)\s+/i, '').trim();
    return master.kabupaten.find((k) => {
      const cleanK = k.nama.toLowerCase().replace(/^(kab\.|kabupaten|kota)\s+/i, '').trim();
      const matchProv = !pQ || k.prov.toLowerCase() === pQ;
      return matchProv && (cleanK === cleanQ || k.nama.toLowerCase().includes(cleanQ));
    });
  },

  findProvinsiByName(master: WilayahMaster, provName?: string): WilayahProvinsi | undefined {
    const q = (provName || '').trim().toLowerCase();
    if (!q) return undefined;
    return (
      master.provinsi.find((p) => p.nama.toLowerCase() === q) ||
      master.provinsi.find((p) => p.nama.toLowerCase().includes(q))
    );
  },

  findByWilayahCode(master: WilayahMaster, idWilayah?: string): {
    pulauId?: string;
    pulau?: string;
    provId?: string;
    provinsi?: string;
    kabId?: string;
    kabupaten?: string;
    kecId?: string;
    kelId?: string;
  } {
    const code = String(idWilayah || '').trim();
    if (!code || code.startsWith('99')) return {};
    const parts = code.split('.');
    const provId = parts[0] || '';
    const kabPart = parts[1] || '00';
    const kecPart = parts[2] || '00';
    const kelPart = parts[3] || '0000';
    const kecId = provId && kabPart !== '00' && kecPart !== '00' ? `${provId}.${kabPart}.${kecPart}` : undefined;
    const kelId = kecId && kelPart !== '0000' ? `${kecId}.${kelPart}` : undefined;

    if (provId && kabPart && kabPart !== '00') {
      const kabId = `${provId}.${kabPart}`;
      const kab = master.kabupaten.find((k) => k.id === kabId);
      if (kab) {
        return {
          pulauId: kab.pulauId,
          pulau: kab.pulau,
          provId: kab.provId,
          provinsi: kab.prov,
          kabId: kab.id,
          kabupaten: kab.nama,
          kecId,
          kelId,
        };
      }
    }
    if (provId) {
      const prov = master.provinsi.find((p) => p.id === provId);
      if (prov) {
        return {
          pulauId: prov.pulauId,
          pulau: prov.pulau,
          provId: prov.id,
          provinsi: prov.nama,
        };
      }
    }
    return {};
  },
};

export interface ParsedWilayahCodeResult {
  normalizedIdWilayah: string;
  extractedUnitCode?: string;
  level: 'pusat' | 'provinsi' | 'kabupaten' | 'kecamatan' | 'kelurahan' | 'unknown';
  provId?: string;
  kabId?: string;
  kecId?: string;
  kelId?: string;
}

/**
 * Menormalkan berbagai format input kode wilayah (atau ID Penempatan) dari Excel:
 * - "103.73.71.00.0000" (ID Penempatan 5 segmen -> unit 103 + wilayah 73.71.00.0000)
 * - "73.71.01.1001", "73.71.01.0000", "73.71.00.0000", "73.00.00.0000", "99.99.99.9999"
 * - "73", "73.71", "73.71.01"
 * - "7371", "737101", "7371011001", "7371000000", "9999999999"
 */
export function parseWilayahCodeInput(raw: string): ParsedWilayahCodeResult {
  const cleaned = String(raw || '')
    .trim()
    .replace(/^'+/, '')
    .replace(/\s+/g, '');

  if (!cleaned) {
    return { normalizedIdWilayah: '', level: 'unknown' };
  }

  let extractedUnitCode: string | undefined;
  let wilayahPart = cleaned;

  // Handle dotted formats first
  if (cleaned.includes('.')) {
    const segs = cleaned.split('.').map((s) => s.trim()).filter(Boolean);
    // 5 segments -> ID Penempatan (e.g. 103.73.71.00.0000)
    if (segs.length === 5 && /^\d{3}$/.test(segs[0])) {
      extractedUnitCode = segs[0];
      wilayahPart = segs.slice(1).join('.');
    } else if (segs.length === 3 && /^\d{3}$/.test(segs[0]) && segs[1].length === 2 && segs[2].length === 2) {
      // e.g. 103.73.71
      extractedUnitCode = segs[0];
      wilayahPart = `${segs[1]}.${segs[2]}`;
    }

    const parts = wilayahPart.split('.').map((s) => s.trim());
    const p1 = (parts[0] || '').padStart(2, '0');
    const p2 = parts[1] !== undefined ? parts[1].padStart(2, '0') : '00';
    const p3 = parts[2] !== undefined ? parts[2].padStart(2, '0') : '00';
    const p4 = parts[3] !== undefined ? parts[3].padStart(4, '0') : '0000';

    if (!/^\d{2}$/.test(p1) || !/^\d{2}$/.test(p2) || !/^\d{2}$/.test(p3) || !/^\d{4}$/.test(p4)) {
      return { normalizedIdWilayah: '', extractedUnitCode, level: 'unknown' };
    }

    const normalizedIdWilayah = `${p1}.${p2}.${p3}.${p4}`;
    if (p1 === '99') {
      return { normalizedIdWilayah: '99.99.99.9999', extractedUnitCode, level: 'pusat' };
    }
    if (p4 !== '0000' && p3 !== '00' && p2 !== '00') {
      return {
        normalizedIdWilayah,
        extractedUnitCode,
        level: 'kelurahan',
        provId: p1,
        kabId: `${p1}.${p2}`,
        kecId: `${p1}.${p2}.${p3}`,
        kelId: `${p1}.${p2}.${p3}.${p4}`,
      };
    }
    if (p3 !== '00' && p2 !== '00') {
      return {
        normalizedIdWilayah,
        extractedUnitCode,
        level: 'kecamatan',
        provId: p1,
        kabId: `${p1}.${p2}`,
        kecId: `${p1}.${p2}.${p3}`,
      };
    }
    if (p2 !== '00') {
      return {
        normalizedIdWilayah,
        extractedUnitCode,
        level: 'kabupaten',
        provId: p1,
        kabId: `${p1}.${p2}`,
      };
    }
    return {
      normalizedIdWilayah,
      extractedUnitCode,
      level: 'provinsi',
      provId: p1,
    };
  }

  // Handle pure digits without dots
  const digits = cleaned.replace(/\D/g, '');
  if (digits.length === 2) {
    return parseWilayahCodeInput(`${digits}.00.00.0000`);
  }
  if (digits.length === 4) {
    return parseWilayahCodeInput(`${digits.slice(0, 2)}.${digits.slice(2, 4)}.00.0000`);
  }
  if (digits.length === 6) {
    return parseWilayahCodeInput(
      `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}.0000`
    );
  }
  if (digits.length === 10) {
    return parseWilayahCodeInput(
      `${digits.slice(0, 2)}.${digits.slice(2, 4)}.${digits.slice(4, 6)}.${digits.slice(6, 10)}`
    );
  }
  if (digits.length === 13) {
    // 3-digit unit + 10-digit wilayah
    return parseWilayahCodeInput(
      `${digits.slice(0, 3)}.${digits.slice(3, 5)}.${digits.slice(5, 7)}.${digits.slice(7, 9)}.${digits.slice(9, 13)}`
    );
  }

  return { normalizedIdWilayah: '', level: 'unknown' };
}

/**
 * Menentukan Unit Penempatan otomatis jika kolom Unit kosong di Excel,
 * berdasarkan kode unit (jika ada di ID_Penempatan), level kode wilayah, dan jenis kelamin SDM.
 */
export function inferUnitFromCodeLevel(
  level: ParsedWilayahCodeResult['level'],
  gender: GenderCode,
  extractedUnitCode?: string,
  unitList: UnitPenempatanRef[] = OFFICIAL_UNITS
): string {
  const allowed = getUnitsForGender(gender, unitList);
  if (extractedUnitCode) {
    const byCode = allowed.find((u) => u.kode === extractedUnitCode);
    if (byCode) return byCode.unit;
  }
  if (level === 'pusat') return gender === 'P' ? 'MWP' : 'DPP';
  if (level === 'provinsi') return gender === 'P' ? 'MWW' : 'DPW';
  if (level === 'kecamatan') return gender === 'P' ? 'MWC' : 'DPC';
  if (level === 'kelurahan') return gender === 'P' ? 'MWR' : 'DPR';
  return gender === 'P' ? 'MWD' : 'DPD';
}

/* ============================================================================
   PENGURUTAN WILAYAH BERDASARKAN KODE WILAYAH RESMI (BUKAN ABJAD)
   Sesuai standar kode wilayah Indonesia / wilayah-master.json (10..70, 11..96)
   ============================================================================ */

const OFFICIAL_PULAU_CODE_MAP: Record<string, string> = {
  sumatera: '10',
  sumatra: '10',
  jawa: '20',
  'bali nusa': '30',
  'bali-nusa': '30',
  'bali nusa tenggara': '30',
  'nusa tenggara': '30',
  kalimantan: '40',
  sulawesi: '50',
  maluku: '60',
  papua: '70',
  pusat: '99',
};

const OFFICIAL_PROVINSI_CODE_MAP: Record<string, string> = {
  aceh: '11',
  'nanggroe aceh darussalam': '11',
  nad: '11',
  'sumatera utara': '12',
  'sumatra utara': '12',
  sumut: '12',
  'sumatera barat': '13',
  'sumatra barat': '13',
  sumbar: '13',
  riau: '14',
  jambi: '15',
  'sumatera selatan': '16',
  'sumatra selatan': '16',
  sumsel: '16',
  bengkulu: '17',
  lampung: '18',
  'kepulauan bangka belitung': '19',
  'kep bangka belitung': '19',
  'bangka belitung': '19',
  babel: '19',
  'kepulauan riau': '21',
  'kep riau': '21',
  kepri: '21',
  'dki jakarta': '31',
  jakarta: '31',
  'jawa barat': '32',
  jabar: '32',
  'jawa tengah': '33',
  jateng: '33',
  'di yogyakarta': '34',
  'd i yogyakarta': '34',
  'daerah istimewa yogyakarta': '34',
  yogyakarta: '34',
  diy: '34',
  'jawa timur': '35',
  jatim: '35',
  banten: '36',
  bali: '51',
  'nusa tenggara barat': '52',
  ntb: '52',
  'nusa tenggara timur': '53',
  ntt: '53',
  'kalimantan barat': '61',
  kalbar: '61',
  'kalimantan tengah': '62',
  kalteng: '62',
  'kalimantan selatan': '63',
  kalsel: '63',
  'kalimantan timur': '64',
  kaltim: '64',
  'kalimantan utara': '65',
  kaltara: '65',
  'sulawesi utara': '71',
  sulut: '71',
  'sulawesi tengah': '72',
  sulteng: '72',
  'sulawesi selatan': '73',
  sulsel: '73',
  'sulawesi tenggara': '74',
  sultra: '74',
  gorontalo: '75',
  'sulawesi barat': '76',
  sulbar: '76',
  maluku: '81',
  'maluku utara': '82',
  malut: '82',
  papua: '91',
  'papua barat': '92',
  'papua selatan': '93',
  'papua tengah': '94',
  'papua pegunungan': '95',
  'papua barat daya': '96',
  pusat: '99',
  dpp: '99',
  mwp: '99',
  'kantor pusat': '99',
};

function normalizeRegionLookupKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^(prov\.?|provinsi|dpw|mww)\s+/i, '')
    .replace(/[.,()\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function normalizeKabLookupKey(raw: string): string {
  return String(raw || '')
    .toLowerCase()
    .replace(/^(kab\.?|kabupaten|kota\s+adm\.?|kota|dpd|mwd)\s+/i, '')
    .replace(/[.,()\-_/]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

/** Bandingkan 2 kode wilayah numerik bertitik (misal: "11.01" vs "73.71" vs "99.99") */
export function compareWilayahCode(codeA: string, codeB: string): number {
  const a = String(codeA || '').trim();
  const b = String(codeB || '').trim();
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const partsA = a.split('.').map((p) => Number.parseInt(p, 10));
  const partsB = b.split('.').map((p) => Number.parseInt(p, 10));
  const maxLen = Math.max(partsA.length, partsB.length);
  for (let i = 0; i < maxLen; i++) {
    const va = Number.isFinite(partsA[i]) ? partsA[i] : 0;
    const vb = Number.isFinite(partsB[i]) ? partsB[i] : 0;
    if (va !== vb) return va - vb;
  }
  return a.localeCompare(b, 'id', { numeric: true });
}

/** Ambil kode Pulau resmi ("10".."70", atau "999" jika tidak dikenali) */
export function getPulauCode(name: string): string {
  const norm = normalizeRegionLookupKey(name);
  if (!norm || norm === 'lainnya' || norm === 'belum diatur' || norm === 'belum diisi') return '999';
  if (OFFICIAL_PULAU_CODE_MAP[norm]) return OFFICIAL_PULAU_CODE_MAP[norm];
  if (cachedMaster) {
    const found = cachedMaster.pulau.find((p) => normalizeRegionLookupKey(p.nama) === norm);
    if (found?.id) return found.id;
  }
  return '998';
}

export function comparePulauByCode(a: string, b: string): number {
  const ca = getPulauCode(a);
  const cb = getPulauCode(b);
  const cmp = compareWilayahCode(ca, cb);
  return cmp !== 0 ? cmp : String(a || '').localeCompare(String(b || ''), 'id');
}

export function sortPulauByCode(list: string[]): string[] {
  return [...list].sort(comparePulauByCode);
}

/** Ambil kode Provinsi resmi ("11".."96", "99" Pusat, atau "999" jika tidak dikenali) */
export function getProvinsiCode(name: string): string {
  const raw = String(name || '').trim();
  if (!raw) return '999';
  const norm = normalizeRegionLookupKey(raw);
  if (
    !norm ||
    norm === 'lainnya' ||
    norm === 'belum diatur' ||
    norm === 'belum diisi' ||
    norm === 'tanpa provinsi'
  ) {
    return '999';
  }
  if (OFFICIAL_PROVINSI_CODE_MAP[norm]) return OFFICIAL_PROVINSI_CODE_MAP[norm];
  if (cachedMaster) {
    const found = cachedMaster.provinsi.find((p) => normalizeRegionLookupKey(p.nama) === norm);
    if (found?.id) return found.id;
  }
  // Jika pengguna menuliskan kode di depan nama (misal "73 Sulawesi Selatan")
  const leadingCode = raw.match(/^(\d{2})(?:\b|\.)/);
  if (leadingCode) return leadingCode[1];
  return '998';
}

export function compareProvinsiByCode(a: string, b: string): number {
  const ca = getProvinsiCode(a);
  const cb = getProvinsiCode(b);
  const cmp = compareWilayahCode(ca, cb);
  return cmp !== 0 ? cmp : String(a || '').localeCompare(String(b || ''), 'id');
}

export function sortProvinsiByCode(list: string[]): string[] {
  return [...list].sort(compareProvinsiByCode);
}

/**
 * Bangun peta kode Kabupaten/Kota dari daftar akun pengguna (memanfaatkan field `idWilayah`)
 * agar pengurutan Kabupaten tetap akurat sesuai kode wilayah meskipun master JSON belum dimuat.
 */
export function buildKabupatenCodeMap(
  users: Array<Pick<UserAccount, 'idWilayah' | 'kabupatenPenempatan' | 'provinsiPenempatan'>>
): Map<string, string> {
  const map = new Map<string, string>();
  for (const u of users) {
    const kab = String(u.kabupatenPenempatan || '').trim();
    if (!kab) continue;
    const parsed = parseWilayahCodeInput(u.idWilayah || '');
    const code = parsed.kabId || (parsed.provId ? `${parsed.provId}.99` : '');
    if (!code) continue;
    const normKab = normalizeKabLookupKey(kab);
    const exactKab = kab.toLowerCase();
    const provNorm = normalizeRegionLookupKey(u.provinsiPenempatan || '');
    if (provNorm) {
      map.set(`${provNorm}::${exactKab}`, code);
      if (normKab) map.set(`${provNorm}::${normKab}`, code);
    }
    if (!map.has(exactKab)) map.set(exactKab, code);
    if (normKab && !map.has(normKab)) map.set(normKab, code);
  }
  return map;
}

/** Ambil kode Kabupaten/Kota resmi ("11.01".."96.71", atau fallback kode provinsi + ".99") */
export function getKabupatenCode(
  kabName: string,
  provName?: string,
  userCodeMap?: Map<string, string>
): string {
  const rawKab = String(kabName || '').trim();
  if (!rawKab) return '999.99';
  const exactKab = rawKab.toLowerCase();
  const normKab = normalizeKabLookupKey(rawKab);
  if (
    !normKab ||
    normKab === 'lainnya' ||
    normKab === 'belum diatur' ||
    normKab === 'belum diisi'
  ) {
    const pCode = provName ? getProvinsiCode(provName) : '999';
    return `${pCode}.99`;
  }

  const provNorm = provName ? normalizeRegionLookupKey(provName) : '';
  const provCode = provName ? getProvinsiCode(provName) : '';

  // 1. Cek cached wilayah-master.json (sumber kode Kemendagri terlengkap)
  if (cachedMaster) {
    const candidates = provCode && provCode !== '998' && provCode !== '999'
      ? cachedMaster.kabupaten.filter((k) => k.provId === provCode)
      : cachedMaster.kabupaten;
    const exactHit = candidates.find((k) => k.nama.toLowerCase() === exactKab);
    if (exactHit?.id) return exactHit.id;
    const normHit = candidates.find((k) => normalizeKabLookupKey(k.nama) === normKab);
    if (normHit?.id) return normHit.id;
  }

  // 2. Cek peta kode dari data pengguna (idWilayah)
  if (userCodeMap) {
    if (provNorm) {
      const hitExact = userCodeMap.get(`${provNorm}::${exactKab}`);
      if (hitExact) return hitExact;
      const hitNorm = userCodeMap.get(`${provNorm}::${normKab}`);
      if (hitNorm) return hitNorm;
    }
    const directExact = userCodeMap.get(exactKab);
    if (directExact) return directExact;
    const directNorm = userCodeMap.get(normKab);
    if (directNorm) return directNorm;
  }

  // 3. Fallback ke kode provinsi jika tersedia
  if (provCode && provCode !== '998' && provCode !== '999') {
    return `${provCode}.98`;
  }
  return '998.98';
}

export function compareKabupatenByCode(
  aName: string,
  bName: string,
  opts?: { provA?: string; provB?: string; codeMap?: Map<string, string> }
): number {
  const ca = getKabupatenCode(aName, opts?.provA, opts?.codeMap);
  const cb = getKabupatenCode(bName, opts?.provB, opts?.codeMap);
  const cmp = compareWilayahCode(ca, cb);
  return cmp !== 0 ? cmp : String(aName || '').localeCompare(String(bName || ''), 'id');
}

export function sortKabupatenByCode(
  list: string[],
  codeMap?: Map<string, string>
): string[] {
  return [...list].sort((a, b) => compareKabupatenByCode(a, b, { codeMap }));
}

/** Pembanding fleksibel untuk nama wilayah (bisa berupa Provinsi, Kabupaten, atau Pulau) */
export function compareWilayahNameByCode(
  a: string,
  b: string,
  codeMap?: Map<string, string>
): number {
  const pa = getProvinsiCode(a);
  const pb = getProvinsiCode(b);
  const aIsProv = pa !== '998' && pa !== '999';
  const bIsProv = pb !== '998' && pb !== '999';
  if (aIsProv || bIsProv) {
    const cmp = compareWilayahCode(pa, pb);
    if (cmp !== 0) return cmp;
  }
  const ka = getKabupatenCode(a, undefined, codeMap);
  const kb = getKabupatenCode(b, undefined, codeMap);
  const cmpKab = compareWilayahCode(ka, kb);
  return cmpKab !== 0 ? cmpKab : String(a || '').localeCompare(String(b || ''), 'id');
}


