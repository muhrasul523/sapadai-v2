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
 * Daftar Unit Resmi Penempatan Dai/Daiyah Wahdah Islamiyah
 * sesuai urutan Sheet "Unit" pada database Penempatan SAPADAI.
 */
export const OFFICIAL_UNITS: UnitPenempatanRef[] = [
  { kode: '102', unit: 'DPW' },
  { kode: '103', unit: 'DPD' },
  { kode: '104', unit: 'DPC' },
  { kode: '105', unit: 'DPR' },
  { kode: '106', unit: 'Pendidikan/Ponpes WI' },
  { kode: '106', unit: 'Internal lainnya' },
  { kode: '191', unit: 'STIBA' },
  { kode: '192', unit: 'Sekolah Dai' },
  { kode: '192', unit: 'Sekolah Daiyah' },
  { kode: '193', unit: 'DPP' },
  { kode: '193', unit: 'MWP' },
  { kode: '198', unit: 'Lainnya' },
  { kode: '199', unit: 'Eksternal' },
  { kode: '196', unit: 'WIZ' },
  { kode: '197', unit: 'Sekolah Pusat' },
  { kode: '194', unit: 'DPP lainnya' },
  { kode: '195', unit: 'Lajnah Dai' },
];

export type UnitLocationMode = 'provinsi' | 'kabupaten' | 'kecamatan' | 'kelurahan' | 'pusat_optional';

export function getUnitLocationMode(unitName: string): UnitLocationMode {
  const u = (unitName || '').trim();
  if (u === 'DPW') return 'provinsi';
  if (u === 'DPC') return 'kecamatan';
  if (u === 'DPR') return 'kelurahan';
  if (['DPD', 'Pendidikan/Ponpes WI', 'Internal lainnya'].includes(u)) return 'kabupaten';
  return 'pusat_optional';
}

export function computePlacementIds(
  unitKode: string,
  unitName: string,
  sel: Partial<WilayahSelection>
): { idWilayah: string; idPenempatan: string } {
  const kode = String(unitKode || '').trim();
  const unit = String(unitName || '').trim();
  if (!unit || !kode) return { idWilayah: '', idPenempatan: '' };

  if (unit === 'DPW') {
    if (!sel.provId) return { idWilayah: '', idPenempatan: '' };
    const idWilayah = `${sel.provId}.00.00.0000`;
    return { idWilayah, idPenempatan: `${kode}.${idWilayah}` };
  }

  const regionalUnits = ['DPD', 'DPC', 'DPR', 'Pendidikan/Ponpes WI', 'Internal lainnya'];
  if (regionalUnits.includes(unit)) {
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

  // Unit Pusat / Eksternal (STIBA, DPP, WIZ, Lajnah Dai, Eksternal, dll)
  // Jika memilih wilayah spesifik, pakai kode wilayahnya; jika kosong, pakai 99.99.99.9999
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

let cachedMaster: WilayahMaster | null = null;
let masterPromise: Promise<WilayahMaster> | null = null;
const provinceCache = new Map<string, Record<string, WilayahKecamatan[]>>();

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
    return master.provinsi.find((p) => p.nama.toLowerCase() === q) ||
      master.provinsi.find((p) => p.nama.toLowerCase().includes(q));
  },

  findByWilayahCode(master: WilayahMaster, idWilayah?: string): {
    pulauId?: string;
    pulau?: string;
    provId?: string;
    provinsi?: string;
    kabId?: string;
    kabupaten?: string;
  } {
    const code = String(idWilayah || '').trim();
    if (!code || code.startsWith('99')) return {};
    const parts = code.split('.');
    const provId = parts[0] || '';
    const kabPart = parts[1] || '00';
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
