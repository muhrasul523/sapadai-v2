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
  const u = (unitName || '').trim().toUpperCase();
  if (u === 'DPW' || u === 'MWW') return 'provinsi';
  if (u === 'DPC' || u === 'MWC') return 'kecamatan';
  if (u === 'DPR' || u === 'MWR') return 'kelurahan';
  if (['DPD', 'MWD', 'PENDIDIKAN/PONPES WI', 'INTERNAL LAINNYA'].includes(u)) return 'kabupaten';
  return 'pusat_optional';
}

/**
 * Menghasilkan teks SK Penempatan otomatis berdasarkan Unit & Wilayah terpilih.
 * Tetap dapat diedit bebas oleh Super Admin di kolom input.
 */
export function generateAutoSkPenempatan(
  unitName: string,
  sel: Partial<WilayahSelection>
): string {
  const unit = String(unitName || '').trim();
  if (!unit) return '';
  const mode = getUnitLocationMode(unit);

  if (mode === 'provinsi') {
    return sel.provinsi ? `${unit} ${sel.provinsi}` : unit;
  }
  if (mode === 'kabupaten') {
    if (sel.kabupaten) {
      return `${unit} ${sel.kabupaten}`;
    }
    return unit;
  }
  if (mode === 'kecamatan') {
    if (sel.kecamatan && sel.kabupaten) {
      return `${unit} ${sel.kecamatan} (${sel.kabupaten})`;
    }
    if (sel.kecamatan) return `${unit} ${sel.kecamatan}`;
    return unit;
  }
  if (mode === 'kelurahan') {
    if (sel.kelurahan && sel.kecamatan) {
      return `${unit} ${sel.kelurahan}, Kec. ${sel.kecamatan}`;
    }
    if (sel.kelurahan) return `${unit} ${sel.kelurahan}`;
    return unit;
  }

  // Unit Pusat / Eksternal (DPP, MWP, STIBA, Lajnah Dai, WIZ, dll)
  if (sel.kabupaten) return `${unit} — ${sel.kabupaten}`;
  if (sel.provinsi) return `${unit} — ${sel.provinsi}`;
  if (unit === 'DPP') return 'DPP Wahdah Islamiyah';
  if (unit === 'MWP') return 'MWP Muslimah Wahdah';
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

