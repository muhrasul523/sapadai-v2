import type {
  HalaqahQuranRow,
  HalaqahTarbiyahRow,
  KaryaRowItem,
  SharingRowItem,
  SilaRowItem,
} from './kinerjaHelpers';

export interface KinerjaDraftPhotoItem {
  name: string;
  base64: string;
  mimeType: string;
  size: number;
}

export interface KinerjaFormDraftData {
  version: 1;
  userId: string;
  bulan: string;
  savedAt: number;
  existingPhotoUrls: string[];
  amanah: string;
  karyaQuran: KaryaRowItem[];
  karyaMurabbi: KaryaRowItem[];
  karyaPengurus: KaryaRowItem[];
  karyaStiba: KaryaRowItem[];
  karyaDai: KaryaRowItem[];
  waktuBerkantorJam: string;
  sharingRows: SharingRowItem[];
  halaqahTarbiyah: HalaqahTarbiyahRow[];
  halaqahQuran: HalaqahQuranRow[];
  khotbahJumat: string;
  taklimTablig: string;
  silaInternal: SilaRowItem[];
  silaEksternal: SilaRowItem[];
  kegiatanLainnya: string;
  ketidakhadiranTarbiyah: string;
  evaluasiPribadi: string;
  tantanganKategori: string;
  tantanganJudul: string;
  tantanganUraian: string;
  kisahKategori: string;
  kisahJudul: string;
  kisahUraian: string;
}

const DRAFT_PREFIX = 'sapadai_kinerja_draft_v1_';
const ACTIVE_MONTH_PREFIX = 'sapadai_kinerja_active_draft_month_v1_';
const IDB_NAME = 'sapadai_kinerja_draft_photos_v1';
const IDB_STORE = 'photos';
const DRAFT_MAX_AGE_MS = 30 * 24 * 60 * 60 * 1000; // 30 hari

function buildDraftKey(userId: string, bulan: string): string {
  const uid = String(userId || '').trim().toUpperCase();
  const bln = String(bulan || '').trim().toLowerCase();
  return `${DRAFT_PREFIX}${uid}__${bln}`;
}

function buildActiveMonthKey(userId: string): string {
  return `${ACTIVE_MONTH_PREFIX}${String(userId || '').trim().toUpperCase()}`;
}

function openDraftIdb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || !('indexedDB' in window)) {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const req = window.indexedDB.open(IDB_NAME, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(IDB_STORE)) {
          db.createObjectStore(IDB_STORE);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export function saveKinerjaFormDraft(draft: KinerjaFormDraftData): void {
  if (typeof window === 'undefined' || !draft.userId || !draft.bulan) return;
  try {
    const key = buildDraftKey(draft.userId, draft.bulan);
    window.localStorage.setItem(key, JSON.stringify(draft));
    window.localStorage.setItem(buildActiveMonthKey(draft.userId), draft.bulan);
  } catch {
    // Abaikan jika penyimpanan lokal dibatasi mode privat
  }
}

export function loadKinerjaFormDraft(userId: string, bulan: string): KinerjaFormDraftData | null {
  if (typeof window === 'undefined' || !userId || !bulan) return null;
  try {
    const raw = window.localStorage.getItem(buildDraftKey(userId, bulan));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<KinerjaFormDraftData>;
    if (!parsed || parsed.version !== 1 || !parsed.bulan) return null;
    if (parsed.savedAt && Date.now() - parsed.savedAt > DRAFT_MAX_AGE_MS) {
      window.localStorage.removeItem(buildDraftKey(userId, bulan));
      return null;
    }
    return parsed as KinerjaFormDraftData;
  } catch {
    return null;
  }
}

export function getLastActiveDraftMonth(userId: string): string {
  if (typeof window === 'undefined' || !userId) return '';
  try {
    const bulan = window.localStorage.getItem(buildActiveMonthKey(userId)) || '';
    if (!bulan) return '';
    return loadKinerjaFormDraft(userId, bulan) ? bulan : '';
  } catch {
    return '';
  }
}

export async function saveKinerjaDraftPhotos(
  userId: string,
  bulan: string,
  photos: KinerjaDraftPhotoItem[]
): Promise<void> {
  if (!userId || !bulan) return;
  const db = await openDraftIdb();
  if (!db) return;
  const key = buildDraftKey(userId, bulan);
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readwrite');
      const store = tx.objectStore(IDB_STORE);
      if (photos.length === 0) {
        store.delete(key);
      } else {
        store.put({ savedAt: Date.now(), photos }, key);
      }
      tx.oncomplete = () => {
        db.close();
        resolve();
      };
      tx.onerror = () => {
        db.close();
        resolve();
      };
    } catch {
      db.close();
      resolve();
    }
  });
}

export async function loadKinerjaDraftPhotos(
  userId: string,
  bulan: string
): Promise<KinerjaDraftPhotoItem[]> {
  if (!userId || !bulan) return [];
  const db = await openDraftIdb();
  if (!db) return [];
  const key = buildDraftKey(userId, bulan);
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(IDB_STORE, 'readonly');
      const req = tx.objectStore(IDB_STORE).get(key);
      req.onsuccess = () => {
        db.close();
        const val = req.result as { savedAt?: number; photos?: KinerjaDraftPhotoItem[] } | undefined;
        if (!val || !Array.isArray(val.photos)) {
          resolve([]);
          return;
        }
        resolve(val.photos);
      };
      req.onerror = () => {
        db.close();
        resolve([]);
      };
    } catch {
      db.close();
      resolve([]);
    }
  });
}

export function clearKinerjaFormDraft(userId: string, bulan: string): void {
  if (typeof window === 'undefined' || !userId || !bulan) return;
  try {
    window.localStorage.removeItem(buildDraftKey(userId, bulan));
    const active = window.localStorage.getItem(buildActiveMonthKey(userId));
    if (active && active.toLowerCase() === bulan.trim().toLowerCase()) {
      window.localStorage.removeItem(buildActiveMonthKey(userId));
    }
  } catch {
    // ignore
  }
  void saveKinerjaDraftPhotos(userId, bulan, []);
}
