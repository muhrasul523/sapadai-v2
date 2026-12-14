import type { LeaveRequest } from '../types/sapadai';

/**
 * Standar Perizinan & Cuti Semesteran SAPADAI:
 * - Semester 1: September s.d. Februari (6 bulan penuh, mis. Sep 2026 – Feb 2027)
 * - Semester 2: Maret s.d. Agustus (6 bulan sisanya, mis. Mar 2027 – Agu 2027)
 * - Jatah Cuti Semesteran: 14 hari / semester.
 * - Jika total hari perizinan disetujui dalam 1 semester = 20 hari,
 *   maka Jatah Cuti terpakai = 14 hari (habis, sisa 0), dan Izin = 6 hari.
 */

export const DEFAULT_SEMESTER_CUTI_QUOTA = 14;

export const DEFAULT_LEAVE_TYPES: string[] = [
  'Izin berobat/sakit',
  'Cuti semesteran',
  'Izin keperluan pribadi',
  'Izin keperluan keluarga',
];

export const PERIZINAN_DRIVE_FOLDER_ID = '10rQzRXG7d0-F6BUs24OkcX22BYTTVhsN';
export const PERIZINAN_DRIVE_FOLDER_URL =
  'https://drive.google.com/drive/folders/10rQzRXG7d0-F6BUs24OkcX22BYTTVhsN?usp=drive_link';

export interface SemesterInfo {
  key: string; // e.g., '2026-S1' (Sep 2026 - Feb 2027) or '2026-S2' (Mar 2027 - Agu 2027)
  semesterNumber: 1 | 2;
  academicStartYear: number;
  label: string; // e.g., 'Semester 1 (Sep 2026 – Feb 2027)'
  shortLabel: string; // e.g., 'Sem 1 · Sep 26–Feb 27'
  startDateIso: string;
  endDateIso: string;
}

function parseIsoParts(iso: string): { y: number; m: number; d: number } | null {
  const m = String(iso || '').trim().match(/^(\d{4})-(\d{1,2})-(\d{1,2})/);
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  if (!Number.isFinite(y) || mo < 1 || mo > 12 || d < 1 || d > 31) return null;
  return { y, m: mo, d };
}

function toUtcDate(y: number, m1Based: number, d: number): Date {
  return new Date(Date.UTC(y, m1Based - 1, d));
}

function formatUtcIso(dt: Date): string {
  const y = dt.getUTCFullYear();
  const m = String(dt.getUTCMonth() + 1).padStart(2, '0');
  const d = String(dt.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

/**
 * Menghitung durasi izin inklusif dalam hari (Tanggal Mulai s.d. Tanggal Akhir).
 * Contoh: 1 Nov s.d. 1 Nov = 1 hari; 1 Nov s.d. 5 Nov = 5 hari.
 */
export function calculateLeaveDurationDays(startIso: string, endIso: string): number {
  const s = parseIsoParts(startIso);
  const e = parseIsoParts(endIso);
  if (!s || !e) return 0;
  const startMs = toUtcDate(s.y, s.m, s.d).getTime();
  const endMs = toUtcDate(e.y, e.m, e.d).getTime();
  if (endMs < startMs) return 0;
  return Math.floor((endMs - startMs) / 86400000) + 1;
}

/**
 * Menentukan Semester dari tanggal YYYY-MM-DD (atau Date):
 * - Sep (9) .. Des (12) tahun Y -> Semester 1 tahun ajaran Y (Sep Y – Feb Y+1)
 * - Jan (1) .. Feb (2) tahun Y -> Semester 1 tahun ajaran Y-1 (Sep Y-1 – Feb Y)
 * - Mar (3) .. Agu (8) tahun Y -> Semester 2 tahun ajaran Y-1 (Mar Y – Agu Y)
 */
export function getSemesterInfoForDate(dateInput?: string | Date): SemesterInfo {
  let y: number;
  let m: number;
  if (dateInput instanceof Date) {
    y = dateInput.getFullYear();
    m = dateInput.getMonth() + 1;
  } else if (typeof dateInput === 'string' && dateInput.trim()) {
    const p = parseIsoParts(dateInput);
    if (p) {
      y = p.y;
      m = p.m;
    } else {
      const now = new Date();
      y = now.getFullYear();
      m = now.getMonth() + 1;
    }
  } else {
    const now = new Date();
    y = now.getFullYear();
    m = now.getMonth() + 1;
  }

  if (m >= 9) {
    // Sep..Des Y -> Sem 1 (Sep Y - Feb Y+1)
    const endFebDay = new Date(Date.UTC(y + 1, 2, 0)).getUTCDate();
    return {
      key: `${y}-S1`,
      semesterNumber: 1,
      academicStartYear: y,
      label: `Semester 1 (Sep ${y} – Feb ${y + 1})`,
      shortLabel: `Sem 1 (Sep ${String(y).slice(-2)}–Feb ${String(y + 1).slice(-2)})`,
      startDateIso: `${y}-09-01`,
      endDateIso: `${y + 1}-02-${String(endFebDay).padStart(2, '0')}`,
    };
  }
  if (m <= 2) {
    // Jan..Feb Y -> Sem 1 (Sep Y-1 - Feb Y)
    const ay = y - 1;
    const endFebDay = new Date(Date.UTC(y, 2, 0)).getUTCDate();
    return {
      key: `${ay}-S1`,
      semesterNumber: 1,
      academicStartYear: ay,
      label: `Semester 1 (Sep ${ay} – Feb ${y})`,
      shortLabel: `Sem 1 (Sep ${String(ay).slice(-2)}–Feb ${String(y).slice(-2)})`,
      startDateIso: `${ay}-09-01`,
      endDateIso: `${y}-02-${String(endFebDay).padStart(2, '0')}`,
    };
  }
  // Mar..Agu Y -> Sem 2 (Mar Y - Agu Y)
  const ay = y - 1;
  return {
    key: `${ay}-S2`,
    semesterNumber: 2,
    academicStartYear: ay,
    label: `Semester 2 (Mar ${y} – Agu ${y})`,
    shortLabel: `Sem 2 (Mar ${String(y).slice(-2)}–Agu ${String(y).slice(-2)})`,
    startDateIso: `${y}-03-01`,
    endDateIso: `${y}-08-31`,
  };
}

export function getSemesterInfoForYearMonth(year: number, monthIndex0Based: number): SemesterInfo {
  const m = String(monthIndex0Based + 1).padStart(2, '0');
  return getSemesterInfoForDate(`${year}-${m}-15`);
}

/**
 * Menghitung berapa hari dari sebuah pengajuan izin yang jatuh pada semester tertentu.
 */
export function countLeaveDaysInSemester(leave: LeaveRequest, semesterKey: string): number {
  const s = parseIsoParts(leave.tanggalMulai);
  const e = parseIsoParts(leave.tanggalSelesai);
  if (!s || !e) return 0;
  const startDt = toUtcDate(s.y, s.m, s.d);
  const endDt = toUtcDate(e.y, e.m, e.d);
  if (endDt < startDt) return 0;

  let count = 0;
  const maxIter = 400; // safety guard
  let cur = startDt.getTime();
  let steps = 0;
  while (cur <= endDt.getTime() && steps < maxIter) {
    const sem = getSemesterInfoForDate(formatUtcIso(new Date(cur)));
    if (sem.key === semesterKey) count++;
    cur += 86400000;
    steps++;
  }
  return count;
}

/**
 * Menghitung berapa hari dari sebuah pengajuan izin yang jatuh pada bulan kalender tertentu (year, 0-based monthIndex).
 */
export function countLeaveDaysInMonth(
  leave: LeaveRequest,
  year: number,
  monthIndex0Based: number
): number {
  const s = parseIsoParts(leave.tanggalMulai);
  const e = parseIsoParts(leave.tanggalSelesai);
  if (!s || !e) return 0;
  const startMs = toUtcDate(s.y, s.m, s.d).getTime();
  const endMs = toUtcDate(e.y, e.m, e.d).getTime();
  if (endMs < startMs) return 0;

  const monthStartMs = Date.UTC(year, monthIndex0Based, 1);
  const monthEndMs = Date.UTC(year, monthIndex0Based + 1, 0);

  const overlapStart = Math.max(startMs, monthStartMs);
  const overlapEnd = Math.min(endMs, monthEndMs);
  if (overlapEnd < overlapStart) return 0;
  return Math.floor((overlapEnd - overlapStart) / 86400000) + 1;
}

export interface DaiSemesterLeaveBalance {
  semester: SemesterInfo;
  quotaCuti: number; // default 14 hari
  totalHariDisetujui: number;
  cutiTerpakai: number; // maks 14 hari
  sisaCuti: number; // 14 - cutiTerpakai
  hariIzin: number; // kelebihan di atas 14 hari
  pendingHari: number;
  approvedCount: number;
  pendingCount: number;
  rejectedCount: number;
  leavesInSemester: LeaveRequest[];
}

export function computeDaiSemesterLeaveBalance(
  userId: string,
  leaves: LeaveRequest[],
  semester: SemesterInfo,
  quotaCuti = DEFAULT_SEMESTER_CUTI_QUOTA
): DaiSemesterLeaveBalance {
  const uid = String(userId || '').trim().toUpperCase();
  const userLeaves = leaves.filter(
    (l) => String(l.userId || '').trim().toUpperCase() === uid
  );

  let totalHariDisetujui = 0;
  let pendingHari = 0;
  let approvedCount = 0;
  let pendingCount = 0;
  let rejectedCount = 0;
  const leavesInSemester: LeaveRequest[] = [];

  userLeaves.forEach((l) => {
    const daysInSem = countLeaveDaysInSemester(l, semester.key);
    if (daysInSem <= 0) return;
    leavesInSemester.push(l);
    if (l.status === 'Disetujui') {
      totalHariDisetujui += daysInSem;
      approvedCount++;
    } else if (l.status === 'Menunggu') {
      pendingHari += daysInSem;
      pendingCount++;
    } else if (l.status === 'Ditolak') {
      rejectedCount++;
    }
  });

  const safeQuota = Math.max(0, quotaCuti);
  const cutiTerpakai = Math.min(safeQuota, totalHariDisetujui);
  const sisaCuti = Math.max(0, safeQuota - cutiTerpakai);
  const hariIzin = Math.max(0, totalHariDisetujui - safeQuota);

  return {
    semester,
    quotaCuti: safeQuota,
    totalHariDisetujui,
    cutiTerpakai,
    sisaCuti,
    hariIzin,
    pendingHari,
    approvedCount,
    pendingCount,
    rejectedCount,
    leavesInSemester,
  };
}

export interface DaiMonthLeaveSummary {
  totalHariDisetujui: number;
  totalHariMenunggu: number;
  approvedLeaves: { leave: LeaveRequest; daysInMonth: number }[];
  pendingLeaves: { leave: LeaveRequest; daysInMonth: number }[];
  semesterBalance: DaiSemesterLeaveBalance;
}

export function getDaiMonthLeaveSummary(
  userId: string,
  year: number,
  monthIndex0Based: number,
  leaves: LeaveRequest[],
  quotaCuti = DEFAULT_SEMESTER_CUTI_QUOTA
): DaiMonthLeaveSummary {
  const uid = String(userId || '').trim().toUpperCase();
  const approvedLeaves: { leave: LeaveRequest; daysInMonth: number }[] = [];
  const pendingLeaves: { leave: LeaveRequest; daysInMonth: number }[] = [];
  let totalHariDisetujui = 0;
  let totalHariMenunggu = 0;

  leaves.forEach((l) => {
    if (String(l.userId || '').trim().toUpperCase() !== uid) return;
    const days = countLeaveDaysInMonth(l, year, monthIndex0Based);
    if (days <= 0) return;
    if (l.status === 'Disetujui') {
      totalHariDisetujui += days;
      approvedLeaves.push({ leave: l, daysInMonth: days });
    } else if (l.status === 'Menunggu') {
      totalHariMenunggu += days;
      pendingLeaves.push({ leave: l, daysInMonth: days });
    }
  });

  const semester = getSemesterInfoForYearMonth(year, monthIndex0Based);
  const semesterBalance = computeDaiSemesterLeaveBalance(uid, leaves, semester, quotaCuti);

  return {
    totalHariDisetujui,
    totalHariMenunggu,
    approvedLeaves,
    pendingLeaves,
    semesterBalance,
  };
}

export interface DaiMonthKafalahLeaveDeduction {
  semester: SemesterInfo;
  daysInMonth: number; // 28, 29, 30, atau 31 sesuai kalender bulan tersebut
  quotaCutiSemester: number; // default 14 hari
  cutiTerpakaiSebelumBulan: number; // hari disetujui di semester yang sama sebelum bulan ini
  sisaCutiAwalBulan: number; // hak cuti tersisa saat memasuki bulan ini
  izinHariBulanIni: number; // total hari izin disetujui di bulan ini
  izinTertutupCuti: number; // bagian hari izin bulan ini yang ditanggung hak cuti (diabaikan dari potongan)
  izinPotongHari: number; // kelebihan hari izin yang memotong kafalah
  hariKinerjaEfektif: number; // daysInMonth - izinPotongHari
  approvedLeavesInMonth: { leave: LeaveRequest; daysInMonth: number }[];
}

/**
 * Menghitung hari izin yang berpengaruh pada potongan kafalah untuk bulan tertentu (year, month 1..12):
 * - Hak cuti semesteran (default 14 hari/semester) dihabiskan terlebih dahulu secara kronologis.
 * - Sisa hari izin di atas hak cuti pada bulan tersebut memotong kafalah secara proporsional terhadap jumlah hari kalender bulan (28/29/30/31).
 */
export function getDaiMonthKafalahLeaveDeduction(
  userId: string,
  year: number,
  month1Based: number,
  leaves: LeaveRequest[],
  quotaCuti = DEFAULT_SEMESTER_CUTI_QUOTA
): DaiMonthKafalahLeaveDeduction {
  const uid = String(userId || '').trim().toUpperCase();
  const safeQuota = Math.max(0, Number(quotaCuti) || 0);
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const semester = getSemesterInfoForYearMonth(year, month1Based - 1);

  const semStart = parseIsoParts(semester.startDateIso);
  const semStartMs = semStart ? toUtcDate(semStart.y, semStart.m, semStart.d).getTime() : 0;
  const monthStartMs = Date.UTC(year, month1Based - 1, 1);
  const beforeMonthEndMs = monthStartMs - 86400000;

  let cutiTerpakaiSebelumBulan = 0;
  let izinHariBulanIni = 0;
  const approvedLeavesInMonth: { leave: LeaveRequest; daysInMonth: number }[] = [];

  (leaves || []).forEach((l) => {
    if (String(l.userId || '').trim().toUpperCase() !== uid) return;
    if (l.status !== 'Disetujui') return;

    const s = parseIsoParts(l.tanggalMulai);
    const e = parseIsoParts(l.tanggalSelesai);
    if (!s || !e) return;
    const startMs = toUtcDate(s.y, s.m, s.d).getTime();
    const endMs = toUtcDate(e.y, e.m, e.d).getTime();
    if (endMs < startMs) return;

    // 1. Hitung hari izin disetujui di semester yang sama SEBELUM bulan ini
    if (beforeMonthEndMs >= semStartMs) {
      const prevOverlapStart = Math.max(startMs, semStartMs);
      const prevOverlapEnd = Math.min(endMs, beforeMonthEndMs);
      if (prevOverlapEnd >= prevOverlapStart) {
        cutiTerpakaiSebelumBulan += Math.floor((prevOverlapEnd - prevOverlapStart) / 86400000) + 1;
      }
    }

    // 2. Hitung hari izin disetujui PADA bulan ini
    const daysInThisMonth = countLeaveDaysInMonth(l, year, month1Based - 1);
    if (daysInThisMonth > 0) {
      izinHariBulanIni += daysInThisMonth;
      approvedLeavesInMonth.push({ leave: l, daysInMonth: daysInThisMonth });
    }
  });

  const sisaCutiAwalBulan = Math.max(0, safeQuota - cutiTerpakaiSebelumBulan);
  const izinTertutupCuti = Math.min(izinHariBulanIni, sisaCutiAwalBulan);
  const izinPotongHari = Math.min(daysInMonth, Math.max(0, izinHariBulanIni - izinTertutupCuti));
  const hariKinerjaEfektif = Math.max(0, daysInMonth - izinPotongHari);

  return {
    semester,
    daysInMonth,
    quotaCutiSemester: safeQuota,
    cutiTerpakaiSebelumBulan,
    sisaCutiAwalBulan,
    izinHariBulanIni,
    izinTertutupCuti,
    izinPotongHari,
    hariKinerjaEfektif,
    approvedLeavesInMonth,
  };
}

/**
 * Memisahkan URL lampiran foto (bisa dipisah koma/baris/pipe) menjadi array maksimal 2 URL bersih.
 */
export function parseLeavePhotoUrls(raw?: string): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/[\n,|]+/)
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s) || s.startsWith('data:image/'));
}

/**
 * Membangun daftar pilihan semester (dari Sep 2026 s.d. semester berjalan + semester dari data yang ada).
 */
export function buildAvailableSemesters(leaves: LeaveRequest[]): SemesterInfo[] {
  const map = new Map<string, SemesterInfo>();
  const add = (info: SemesterInfo) => {
    if (!map.has(info.key)) map.set(info.key, info);
  };
  add(getSemesterInfoForDate('2026-09-15')); // Sem 1 (Sep 2026 - Feb 2027)
  add(getSemesterInfoForDate('2027-03-15')); // Sem 2 (Mar 2027 - Agu 2027)
  add(getSemesterInfoForDate(new Date()));
  leaves.forEach((l) => {
    if (l.tanggalMulai) add(getSemesterInfoForDate(l.tanggalMulai));
    if (l.tanggalSelesai) add(getSemesterInfoForDate(l.tanggalSelesai));
  });
  return Array.from(map.values()).sort((a, b) => a.startDateIso.localeCompare(b.startDateIso));
}
