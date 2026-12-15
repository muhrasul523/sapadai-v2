import type { AuthRole, KelompokDai, UserAccount } from '../types/sapadai';
import { normalizeWhatsApp } from './formatters';

export const KELOMPOK_FILTER_ALL = 'ALL';
export const KELOMPOK_FILTER_MY_PJ = '__MY_PJ__';
export const KELOMPOK_FILTER_UNASSIGNED = '__UNASSIGNED__';

export function normalizeKelompokDai(raw: Partial<KelompokDai> & Record<string, unknown>): KelompokDai {
  let rawMembers: unknown = raw.memberIds;
  if (!Array.isArray(rawMembers) && typeof raw.memberIdsJson === 'string') {
    try {
      const parsed = JSON.parse(raw.memberIdsJson);
      if (Array.isArray(parsed)) rawMembers = parsed;
    } catch {
      rawMembers = [];
    }
  }
  const memberSet = new Set<string>();
  if (Array.isArray(rawMembers)) {
    for (const item of rawMembers) {
      const clean = String(item || '').trim().toUpperCase();
      if (clean) memberSet.add(clean);
    }
  }

  return {
    id: String(raw.id || '').trim().toUpperCase(),
    namaKelompok: String(raw.namaKelompok || raw.nama_kelompok || '').trim(),
    pjAdminId: String(raw.pjAdminId || raw.pj_admin_id || '').trim().toUpperCase(),
    pjNama: String(raw.pjNama || raw.pj_nama || '').trim(),
    pjWa: normalizeWhatsApp(String(raw.pjWa || raw.pj_wa || '')),
    pjEmail: String(raw.pjEmail || raw.pj_email || '').trim().toLowerCase(),
    memberIds: Array.from(memberSet),
    catatan: String(raw.catatan || '').trim(),
    createdAt: String(raw.createdAt || raw.created_at || '').trim(),
    updatedAt: String(raw.updatedAt || raw.updated_at || '').trim(),
    updatedBy: String(raw.updatedBy || raw.updated_by || '').trim(),
  };
}

/**
 * Mencari semua Kelompok Dai yang PJ-nya adalah pengguna yang sedang login.
 * Cocokkan berdasarkan ID Admin, nomor WhatsApp (dinormalisasi 628...), atau Email.
 */
export function getKelompokForUser(
  kelompokList: KelompokDai[],
  currentUser: Pick<UserAccount, 'id' | 'whatsapp' | 'email' | 'namaLengkap'>,
  role: AuthRole
): KelompokDai[] {
  if (!Array.isArray(kelompokList) || kelompokList.length === 0) return [];
  if (role === 'dai' || role === 'daiyah') return [];

  const userIdUpper = String(currentUser.id || '').trim().toUpperCase();
  const userWaNorm = normalizeWhatsApp(currentUser.whatsapp || '');
  const userEmailLower = String(currentUser.email || '').trim().toLowerCase();

  return kelompokList.filter((k) => {
    const kAdminId = String(k.pjAdminId || '').trim().toUpperCase();
    const kWa = normalizeWhatsApp(k.pjWa || '');
    const kEmail = String(k.pjEmail || '').trim().toLowerCase();

    if (userIdUpper && kAdminId && kAdminId === userIdUpper) return true;
    if (userWaNorm && userWaNorm.length >= 9 && kWa && kWa === userWaNorm) return true;
    if (userEmailLower && kEmail && kEmail === userEmailLower) return true;
    return false;
  });
}

/**
 * Membangun peta Dai ID (UPPERCASE) -> daftar KelompokDai yang memuat Dai tersebut.
 * Mendukung 1 Dai berada di banyak Kelompok / PJ sekaligus.
 */
export function buildDaiKelompokMap(kelompokList: KelompokDai[]): Map<string, KelompokDai[]> {
  const map = new Map<string, KelompokDai[]>();
  if (!Array.isArray(kelompokList)) return map;

  for (const kelompok of kelompokList) {
    for (const rawId of kelompok.memberIds || []) {
      const id = String(rawId || '').trim().toUpperCase();
      if (!id) continue;
      const existing = map.get(id);
      if (existing) {
        if (!existing.some((x) => x.id === kelompok.id)) {
          existing.push(kelompok);
        }
      } else {
        map.set(id, [kelompok]);
      }
    }
  }
  return map;
}

/**
 * Menghitung Set ID Dai (UPPERCASE) yang diizinkan sesuai filter Kelompok Dai aktif.
 * Return `null` berarti TIDAK ada pembatasan kelompok (tampilkan semua Dai sesuai scope role).
 */
export function getKelompokAllowedDaiIdSet(
  filterValue: string,
  kelompokList: KelompokDai[],
  myPjKelompoks: KelompokDai[],
  allRoleScopedUsers: UserAccount[]
): Set<string> | null {
  const val = String(filterValue || KELOMPOK_FILTER_ALL).trim();
  if (!val || val === KELOMPOK_FILTER_ALL) {
    return null;
  }

  if (val === KELOMPOK_FILTER_MY_PJ) {
    const allowed = new Set<string>();
    for (const k of myPjKelompoks) {
      for (const id of k.memberIds || []) {
        const clean = String(id || '').trim().toUpperCase();
        if (clean) allowed.add(clean);
      }
    }
    return allowed;
  }

  if (val === KELOMPOK_FILTER_UNASSIGNED) {
    const assigned = new Set<string>();
    for (const k of kelompokList) {
      for (const id of k.memberIds || []) {
        const clean = String(id || '').trim().toUpperCase();
        if (clean) assigned.add(clean);
      }
    }
    const unassigned = new Set<string>();
    for (const u of allRoleScopedUsers) {
      const uid = String(u.id || '').trim().toUpperCase();
      if (uid && !assigned.has(uid)) {
        unassigned.add(uid);
      }
    }
    return unassigned;
  }

  const found = kelompokList.find((k) => k.id === val);
  if (!found) {
    // Jika kelompok sudah dihapus/tidak ditemukan, jangan mengunci layar kosong — kembalikan null
    return null;
  }
  const allowed = new Set<string>();
  for (const id of found.memberIds || []) {
    const clean = String(id || '').trim().toUpperCase();
    if (clean) allowed.add(clean);
  }
  return allowed;
}

export function filterUsersByKelompok(
  users: UserAccount[],
  allowedDaiIds: Set<string> | null
): UserAccount[] {
  if (!allowedDaiIds) return users;
  return users.filter((u) => allowedDaiIds.has(String(u.id || '').trim().toUpperCase()));
}

export function filterRecordsByDaiIds<T>(
  records: T[],
  allowedDaiIds: Set<string> | null,
  getDaiId: (item: T) => string | undefined | null
): T[] {
  if (!allowedDaiIds) return records;
  return records.filter((item) => {
    const id = String(getDaiId(item) || '').trim().toUpperCase();
    return Boolean(id) && allowedDaiIds.has(id);
  });
}

export function getKelompokFilterLabel(
  filterValue: string,
  kelompokList: KelompokDai[],
  myPjKelompoks: KelompokDai[]
): string {
  if (!filterValue || filterValue === KELOMPOK_FILTER_ALL) return 'Semua Kelompok Dai';
  if (filterValue === KELOMPOK_FILTER_MY_PJ) {
    return myPjKelompoks.length > 1
      ? `Semua Kelompok PJ Saya (${myPjKelompoks.length})`
      : myPjKelompoks[0]?.namaKelompok || 'Kelompok PJ Saya';
  }
  if (filterValue === KELOMPOK_FILTER_UNASSIGNED) return 'Belum Masuk Kelompok';
  const found = kelompokList.find((k) => k.id === filterValue);
  return found ? `${found.namaKelompok} · PJ ${found.pjNama}` : 'Semua Kelompok Dai';
}
