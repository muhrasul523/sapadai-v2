import type {
  KinerjaConfig,
  KinerjaReportRecord,
  KinerjaSavePayload,
  KinerjaVerifikasiRecord,
  KinerjaVerifikasiStatus,
  UserAccount,
} from '../types/sapadai';
import {
  formatDateId as formatIndoDateShort,
  formatDateTimeId as formatIndoDateTimeShort,
  normalizeWhatsApp,
} from './formatters';

export { formatIndoDateShort, formatIndoDateTimeShort };

export interface KaryaRowItem {
  id: string;
  nama: string;
  wa: string;
}

export interface SilaRowItem {
  id: string;
  nama: string;
  hasil: string;
}

export interface SharingRowItem {
  id: string;
  daiVal: string; // "ID - Nama"
  daiDisplay: string; // "Nama"
  hasil: string;
}

export interface HalaqahTarbiyahRow {
  id: string;
  peserta: string;
  aktif: string;
}

export interface HalaqahQuranRow {
  id: string;
  jenis: '' | 'Dirosa' | 'Tahsin';
  peserta: string;
  aktif: string;
}

export function createRowUid(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

/**
 * Validasi ketat nama orang/tokoh (persis konsep V2):
 * minimal 3 huruf, tanpa angka, bukan kata negatif/kosong.
 */
export function isValidName(str: string): boolean {
  if (!str) return false;
  if (/\d/.test(str)) return false;
  const s = str.toLowerCase().trim();
  const badWords = ['belum ada', 'tidak ada', 'kosong', 'nihil', 'na', '-'];
  if (badWords.includes(s)) return false;
  const alphaCount = (str.match(/[a-zA-Z]/g) || []).length;
  return alphaCount >= 3;
}

/**
 * Validasi ketat WA (format 628..., minimal 9 digit).
 */
export function isValidWA(str: string): boolean {
  const clean = normalizeKinerjaWaInput(str);
  if (!clean || clean.length < 9) return false;
  return clean.startsWith('628');
}

export function normalizeKinerjaWaInput(raw: string): string {
  let v = String(raw || '').replace(/[^0-9]/g, '');
  if (v.startsWith('08')) v = '628' + v.substring(2);
  return v;
}

/**
 * Parse tanggal jadwal format DD/MM/YYYY HH:mm:ss ATAU YYYY-MM-DDTHH:mm ke timestamp WITA (+08:00).
 */
export function parseWaktuMakassar(dateStr?: string): number {
  if (!dateStr) return 0;
  const raw = String(dateStr).trim();
  if (!raw) return 0;
  try {
    // Support HTML datetime-local: YYYY-MM-DDTHH:mm or YYYY-MM-DD HH:mm(:ss)
    if (/^\d{4}-\d{2}-\d{2}[T\s]\d{2}:\d{2}/.test(raw)) {
      const normalized = raw.replace(' ', 'T');
      const withSeconds = normalized.length === 16 ? `${normalized}:00` : normalized;
      const hasTz = /[+-]\d{2}:\d{2}$|Z$/i.test(withSeconds);
      const ms = new Date(hasTz ? withSeconds : `${withSeconds}+08:00`).getTime();
      return Number.isNaN(ms) ? 0 : ms;
    }
    const parts = raw.split(/\s+/);
    const dateParts = parts[0].split('/');
    if (dateParts.length !== 3) return 0;
    const timeParts = parts[1] || '00:00:00';
    const fullTime = timeParts.length === 5 ? `${timeParts}:00` : timeParts;
    const isoStr = `${dateParts[2]}-${dateParts[1].padStart(2, '0')}-${dateParts[0].padStart(2, '0')}T${fullTime}+08:00`;
    const ms = new Date(isoStr).getTime();
    return Number.isNaN(ms) ? 0 : ms;
  } catch {
    return 0;
  }
}

const SHORT_ID_MONTHS = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export interface CountdownParts {
  days: number;
  hours: number;
  minutes: number;
  seconds: number;
  compactText: string;
}

export function formatCountdownParts(diffMs: number): CountdownParts {
  const safe = Math.max(0, Math.floor(diffMs / 1000));
  const days = Math.floor(safe / 86400);
  const hours = Math.floor((safe % 86400) / 3600);
  const minutes = Math.floor((safe % 3600) / 60);
  const seconds = safe % 60;
  const parts: string[] = [];
  if (days > 0) parts.push(`${days} hari`);
  if (hours > 0 || days > 0) parts.push(`${hours} jam`);
  parts.push(`${minutes} mnt`);
  if (days === 0) parts.push(`${seconds} dtk`);
  return {
    days,
    hours,
    minutes,
    seconds,
    compactText: parts.join(' '),
  };
}

export function formatDurationHuman(durationMs: number): string {
  const totalMinutes = Math.max(0, Math.round(durationMs / 60000));
  const days = Math.floor(totalMinutes / (60 * 24));
  const hours = Math.floor((totalMinutes % (60 * 24)) / 60);
  const mins = totalMinutes % 60;
  if (days > 0 && hours === 0) return `${days} hari`;
  if (days > 0) return `${days} hari ${hours} jam`;
  if (hours > 0 && mins === 0) return `${hours} jam`;
  if (hours > 0) return `${hours} jam ${mins} menit`;
  return `${mins} menit`;
}

export function formatWitaDateTimeShort(ms: number): string {
  if (!ms || Number.isNaN(ms)) return '-';
  // Convert to WITA (+08:00) by shifting +8h and reading UTC getters
  const d = new Date(ms + 8 * 3600 * 1000);
  const day = d.getUTCDate();
  const mon = SHORT_ID_MONTHS[d.getUTCMonth()] || '';
  const yr = d.getUTCFullYear();
  const hh = String(d.getUTCHours()).padStart(2, '0');
  const mm = String(d.getUTCMinutes()).padStart(2, '0');
  return `${day} ${mon} ${yr} · ${hh}:${mm} WITA`;
}

function getWitaYearMonth(nowMs: number): { year: number; month: number } {
  const d = new Date(nowMs + 8 * 3600 * 1000);
  return { year: d.getUTCFullYear(), month: d.getUTCMonth() + 1 };
}

function buildWitaEpochMs(year: number, month1Based: number, day: number, hhmm: string, isEnd = false): number {
  const daysInMonth = new Date(Date.UTC(year, month1Based, 0)).getUTCDate();
  const clampedDay = Math.max(1, Math.min(day, daysInMonth));
  const cleanTime = /^\d{2}:\d{2}/.test(hhmm || '') ? hhmm.trim().slice(0, 5) : isEnd ? '23:59' : '00:00';
  const sec = isEnd ? '59' : '00';
  const iso = `${year}-${String(month1Based).padStart(2, '0')}-${String(clampedDay).padStart(2, '0')}T${cleanTime}:${sec}+08:00`;
  return new Date(iso).getTime();
}

export type KinerjaScheduleStatus =
  | 'OPEN_RUTIN'
  | 'OPEN_INSIDENTIL'
  | 'UPCOMING_RUTIN'
  | 'UPCOMING_INSIDENTIL'
  | 'CLOSED'
  | 'INACTIVE_USER';

export interface KinerjaScheduleEvaluation {
  status: KinerjaScheduleStatus;
  canSubmit: boolean;
  isSuperAdminBypass: boolean;
  isInactiveAccount: boolean;
  activeScheduleLabel: string;
  headline: string;
  subtext: string;
  windowStartMs: number;
  windowEndMs: number;
  countdownTargetMs: number;
  countdownDirection: 'closing' | 'opening' | 'none';
  durationLabel: string;
  rangeLabel: string;
  progressPct: number;
  hasIncidentalAccess: boolean;
  incidentalOpenForSelected: boolean;
  incidentalSelectedCount: number;
}

export function isActiveDaiStatus(statusKeaktifan?: string): boolean {
  const s = String(statusKeaktifan || '').trim().toLowerCase();
  return s === '' || s === 'aktif';
}

/**
 * Evaluasi live 2 Jadwal Laporan Kinerja (WITA UTC+8):
 * - Hanya Dai/Daiyah berstatus "Aktif" yang dapat mengisi laporan.
 * - Jadwal 1 (Rutin): tgl 1-5 setiap bulan (atau sesuai pengaturan) -> berlaku untuk SEMUA Dai & Daiyah Aktif.
 * - Jadwal 2 (Insidentil): tanggal buka-tutup khusus -> berlaku HANYA untuk Dai/Daiyah Aktif terpilih.
 */
export function evaluateKinerjaSchedule(
  config: KinerjaConfig | null | undefined,
  userId: string,
  role: string,
  nowMs: number,
  statusKeaktifan?: string
): KinerjaScheduleEvaluation {
  const isSuper = role === 'super_admin';
  const isAdmin = role === 'admin' || role === 'admin_muslimah';
  const isDaiOrDaiyah = role === 'dai' || role === 'daiyah';
  const uid = String(userId || '').trim().toUpperCase();

  // Gerbang Wajib: hanya Dai/Daiyah berstatus Aktif yang bisa mengisi laporan kinerja
  if (isDaiOrDaiyah && statusKeaktifan && !isActiveDaiStatus(statusKeaktifan)) {
    return {
      status: 'INACTIVE_USER',
      canSubmit: false,
      isSuperAdminBypass: false,
      isInactiveAccount: true,
      activeScheduleLabel: `Status Keaktifan: ${statusKeaktifan}`,
      headline: 'Pengisian Laporan Khusus Dai/Daiyah Aktif',
      subtext: `Status akun Anda saat ini tercatat "${statusKeaktifan}". Pengisian Laporan Kinerja hanya dibuka bagi Dai/Daiyah yang berstatus Aktif. Hubungi Admin atau Lajnah Dai apabila terdapat pembaruan status.`,
      windowStartMs: 0,
      windowEndMs: 0,
      countdownTargetMs: 0,
      countdownDirection: 'none',
      durationLabel: 'Akses dibatasi berdasarkan status keaktifan',
      rangeLabel: '-',
      progressPct: 0,
      hasIncidentalAccess: false,
      incidentalOpenForSelected: false,
      incidentalSelectedCount: 0,
    };
  }

  // Defaults: Jadwal 1 Rutin Aktif tgl 1 (00:00) s.d. tgl 5 (23:59) WITA
  const rutinAktif = config?.rutinAktif !== undefined ? Boolean(config.rutinAktif) : true;
  const rutinStartDay = Math.max(1, Math.min(31, Number(config?.rutinTanggalMulai || 1)));
  const rutinEndDay = Math.max(rutinStartDay, Math.min(31, Number(config?.rutinTanggalSelesai || 5)));
  const rutinStartTime = config?.rutinJamMulai || '00:00';
  const rutinEndTime = config?.rutinJamSelesai || '23:59';

  const insidentilAktif = Boolean(config?.insidentilAktif);
  const insidentilJudul = (config?.insidentilJudul || '').trim() || 'Jadwal Insidentil / Susulan';
  const insBukaMs = insidentilAktif ? parseWaktuMakassar(config?.insidentilBuka) : 0;
  const insTutupMs = insidentilAktif ? parseWaktuMakassar(config?.insidentilTutup) : 0;
  const insValid = insidentilAktif && insBukaMs > 0 && insTutupMs > insBukaMs;

  const insIds = Array.isArray(config?.insidentilUserIds)
    ? config.insidentilUserIds.map((s) => String(s).trim().toUpperCase()).filter(Boolean)
    : [];
  const hasIncidentalAccess = isSuper || isAdmin || (uid !== '' && insIds.includes(uid));

  const { year, month } = getWitaYearMonth(nowMs);
  const curRutinStart = rutinAktif ? buildWitaEpochMs(year, month, rutinStartDay, rutinStartTime, false) : 0;
  const curRutinEnd = rutinAktif ? buildWitaEpochMs(year, month, rutinEndDay, rutinEndTime, true) : 0;

  const nextMonth = month === 12 ? 1 : month + 1;
  const nextYear = month === 12 ? year + 1 : year;
  const nextRutinStart = rutinAktif
    ? nowMs < curRutinStart
      ? curRutinStart
      : buildWitaEpochMs(nextYear, nextMonth, rutinStartDay, rutinStartTime, false)
    : 0;
  const nextRutinEnd = rutinAktif
    ? nowMs < curRutinStart
      ? curRutinEnd
      : buildWitaEpochMs(nextYear, nextMonth, rutinEndDay, rutinEndTime, true)
    : 0;

  const rutinIsOpen = rutinAktif && nowMs >= curRutinStart && nowMs <= curRutinEnd;
  const insIsOpen = insValid && nowMs >= insBukaMs && nowMs <= insTutupMs;

  // 1. Jika Jadwal 1 Rutin sedang BUKA -> terbuka untuk SEMUA Dai & Daiyah!
  if (rutinIsOpen) {
    const durMs = Math.max(1, curRutinEnd - curRutinStart);
    const elapsed = Math.max(0, Math.min(durMs, nowMs - curRutinStart));
    return {
      status: 'OPEN_RUTIN',
      canSubmit: true,
      isSuperAdminBypass: false,
      isInactiveAccount: false,
      activeScheduleLabel: `Jadwal Rutin (Tgl ${rutinStartDay}–${rutinEndDay} Setiap Bulan)`,
      headline: 'Pengisian Laporan Kinerja Sedang Dibuka',
      subtext:
        'Jadwal rutin bulanan berlaku untuk seluruh Dai & Daiyah. Segera lengkapi dan kirim laporan sebelum waktu ditutup.',
      windowStartMs: curRutinStart,
      windowEndMs: curRutinEnd,
      countdownTargetMs: curRutinEnd,
      countdownDirection: 'closing',
      durationLabel: `Durasi buka: ${formatDurationHuman(durMs)}`,
      rangeLabel: `${formatWitaDateTimeShort(curRutinStart)} s.d. ${formatWitaDateTimeShort(curRutinEnd)}`,
      progressPct: Math.round((elapsed / durMs) * 100),
      hasIncidentalAccess,
      incidentalOpenForSelected: insIsOpen,
      incidentalSelectedCount: insIds.length,
    };
  }

  // 2. Jika Jadwal 2 Insidentil sedang BUKA dan pengguna termasuk terpilih (atau Admin/Super Admin)
  if (insIsOpen && hasIncidentalAccess) {
    const durMs = Math.max(1, insTutupMs - insBukaMs);
    const elapsed = Math.max(0, Math.min(durMs, nowMs - insBukaMs));
    return {
      status: 'OPEN_INSIDENTIL',
      canSubmit: true,
      isSuperAdminBypass: false,
      isInactiveAccount: false,
      activeScheduleLabel: insidentilJudul,
      headline: isAdmin || isSuper
        ? `${insidentilJudul} Sedang Berlangsung`
        : `Akses Khusus Dibuka · ${insidentilJudul}`,
      subtext: isAdmin || isSuper
        ? `Terbuka khusus untuk ${insIds.length} Dai/Daiyah terpilih pada jadwal insidentil.`
        : 'Akun Anda mendapatkan akses khusus pengisian laporan pada jadwal insidentil. Harap kirim sebelum batas waktu berakhir.',
      windowStartMs: insBukaMs,
      windowEndMs: insTutupMs,
      countdownTargetMs: insTutupMs,
      countdownDirection: 'closing',
      durationLabel: `Durasi buka: ${formatDurationHuman(durMs)}`,
      rangeLabel: `${formatWitaDateTimeShort(insBukaMs)} s.d. ${formatWitaDateTimeShort(insTutupMs)}`,
      progressPct: Math.round((elapsed / durMs) * 100),
      hasIncidentalAccess: true,
      incidentalOpenForSelected: true,
      incidentalSelectedCount: insIds.length,
    };
  }

  // 3. Cek apakah ada jadwal AKAN DIBUKA terdekat (Insidentil jika punya akses, atau Rutin berikutnya)
  const insUpcoming = insValid && nowMs < insBukaMs && hasIncidentalAccess;
  const rutinUpcoming = rutinAktif && nextRutinStart > nowMs;

  if (insUpcoming && (!rutinUpcoming || insBukaMs <= nextRutinStart)) {
    const durMs = Math.max(1, insTutupMs - insBukaMs);
    return {
      status: 'UPCOMING_INSIDENTIL',
      canSubmit: isSuper,
      isSuperAdminBypass: isSuper,
      isInactiveAccount: false,
      activeScheduleLabel: insidentilJudul,
      headline: `${insidentilJudul} Akan Segera Dibuka`,
      subtext: isAdmin || isSuper
        ? `Dijadwalkan khusus untuk ${insIds.length} Dai/Daiyah terpilih.`
        : 'Anda terdaftar pada jadwal insidentil. Pengisian akan otomatis terbuka saat hitung mundur selesai.',
      windowStartMs: insBukaMs,
      windowEndMs: insTutupMs,
      countdownTargetMs: insBukaMs,
      countdownDirection: 'opening',
      durationLabel: `Durasi buka: ${formatDurationHuman(durMs)}`,
      rangeLabel: `${formatWitaDateTimeShort(insBukaMs)} s.d. ${formatWitaDateTimeShort(insTutupMs)}`,
      progressPct: 0,
      hasIncidentalAccess,
      incidentalOpenForSelected: false,
      incidentalSelectedCount: insIds.length,
    };
  }

  if (rutinUpcoming) {
    const durMs = Math.max(1, nextRutinEnd - nextRutinStart);
    const closedThisMonth = nowMs > curRutinEnd;
    return {
      status: closedThisMonth ? 'CLOSED' : 'UPCOMING_RUTIN',
      canSubmit: isSuper,
      isSuperAdminBypass: isSuper,
      isInactiveAccount: false,
      activeScheduleLabel: `Jadwal Rutin Berikutnya (Tgl ${rutinStartDay}–${rutinEndDay})`,
      headline: closedThisMonth
        ? 'Pengisian Laporan Kinerja Telah Ditutup'
        : 'Pengisian Laporan Kinerja Akan Dibuka',
      subtext: insIsOpen
        ? 'Jadwal rutin telah ditutup. Saat ini hanya dibuka jadwal insidentil khusus Dai/Daiyah terpilih oleh Admin.'
        : closedThisMonth
          ? `Periode rutin bulan ini telah berakhir. Jadwal rutin berikutnya dibuka otomatis tgl ${rutinStartDay}–${rutinEndDay}.`
          : `Jadwal rutin bulanan untuk seluruh Dai & Daiyah akan segera dibuka pada tgl ${rutinStartDay}–${rutinEndDay}.`,
      windowStartMs: nextRutinStart,
      windowEndMs: nextRutinEnd,
      countdownTargetMs: nextRutinStart,
      countdownDirection: 'opening',
      durationLabel: `Durasi buka: ${formatDurationHuman(durMs)}`,
      rangeLabel: `${formatWitaDateTimeShort(nextRutinStart)} s.d. ${formatWitaDateTimeShort(nextRutinEnd)}`,
      progressPct: 0,
      hasIncidentalAccess,
      incidentalOpenForSelected: insIsOpen,
      incidentalSelectedCount: insIds.length,
    };
  }

  // 4. Kedua jadwal tidak aktif / sudah lewat semua
  return {
    status: 'CLOSED',
    canSubmit: isSuper,
    isSuperAdminBypass: isSuper,
    isInactiveAccount: false,
    activeScheduleLabel: 'Jadwal Ditutup',
    headline: 'Pengisian Laporan Kinerja Telah Ditutup',
    subtext: insIsOpen
      ? 'Saat ini hanya dibuka jadwal insidentil khusus Dai/Daiyah terpilih oleh Admin.'
      : 'Menunggu pembukaan jadwal pelaporan berikutnya oleh Admin / Lajnah Dai.',
    windowStartMs: 0,
    windowEndMs: 0,
    countdownTargetMs: 0,
    countdownDirection: 'none',
    durationLabel: 'Tidak ada jadwal aktif',
    rangeLabel: '-',
    progressPct: 0,
    hasIncidentalAccess,
    incidentalOpenForSelected: insIsOpen,
    incidentalSelectedCount: insIds.length,
  };
}

export function parseKaryaRincian(text?: string): KaryaRowItem[] {
  if (!text || text.trim() === '' || text.trim() === '-') return [];
  const rows: KaryaRowItem[] = [];
  text.split(/\r?\n/).forEach((line) => {
    const raw = line.trim();
    if (!raw || raw === '-') return;
    // Strip optional leading numbering such as "1. " or "1) "
    const l = raw.replace(/^\d+\s*[.)]\s+/, '').trim();
    if (!l || l === '-') return;
    // Match separator " - ", " – ", or " — " (taking the last occurrence so hyphenated names work)
    const sepMatch = l.match(/^(.*)\s+[-–—]\s+(.+)$/);
    if (sepMatch) {
      const nama = sepMatch[1].trim();
      const waRaw = sepMatch[2].trim();
      if (nama || waRaw) {
        rows.push({
          id: createRowUid(),
          nama,
          wa: normalizeKinerjaWaInput(waRaw) || waRaw,
        });
      }
      return;
    }
    const p = l.split(/\s*[-–—]\s*/);
    const nama = (p[0] || '').trim();
    const waRaw = (p.slice(1).join(' ') || '').trim();
    if (nama || waRaw) {
      rows.push({
        id: createRowUid(),
        nama,
        wa: normalizeKinerjaWaInput(waRaw) || waRaw,
      });
    }
  });
  return rows;
}

export function parseSilaRincian(text?: string): SilaRowItem[] {
  if (!text || text.trim() === '' || text.trim() === '-') return [];
  const rows: SilaRowItem[] = [];
  text.split(/\r?\n/).forEach((line) => {
    const l = line.trim();
    if (!l || l === '-') return;
    const p = l.split(' - ');
    rows.push({
      id: createRowUid(),
      nama: (p[0] || '').trim(),
      hasil: p.slice(1).join(' - ').trim(),
    });
  });
  return rows;
}

export function parseSharingRincian(text?: string): SharingRowItem[] {
  if (!text || text.trim() === '' || text.trim() === '-') return [];
  const rows: SharingRowItem[] = [];
  text.split(/\r?\n/).forEach((line) => {
    const l = line.trim();
    if (!l || l === '-') return;
    const p = l.split(' - ');
    if (p.length >= 3) {
      const daiVal = `${p[0].trim()} - ${p[1].trim()}`;
      rows.push({
        id: createRowUid(),
        daiVal,
        daiDisplay: p[1].trim(),
        hasil: p.slice(2).join(' - ').trim(),
      });
    } else if (p.length === 2) {
      rows.push({
        id: createRowUid(),
        daiVal: p[0].trim(),
        daiDisplay: p[0].trim(),
        hasil: p[1].trim(),
      });
    }
  });
  return rows;
}

export function parseHalaqahTarbiyahRincian(
  text?: string,
  fallbackHalaqah?: number | string,
  fallbackPeserta?: number | string,
  fallbackAktif?: number | string
): HalaqahTarbiyahRow[] {
  const rows: HalaqahTarbiyahRow[] = [];
  if (text && text.trim() !== '' && text.trim() !== '-') {
    text.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (!l) return;
      const m = l.match(/Peserta:\s*(\d+)\s*-\s*Aktif:\s*(\d+)/i);
      if (m) {
        rows.push({ id: createRowUid(), peserta: m[1], aktif: m[2] });
      }
    });
  }
  if (rows.length === 0 && Number(fallbackHalaqah || 0) > 0) {
    rows.push({
      id: createRowUid(),
      peserta: String(fallbackPeserta || '0'),
      aktif: String(fallbackAktif || '0'),
    });
  }
  return rows;
}

export function parseHalaqahQuranRincian(
  text?: string,
  fallback?: {
    dirosaHalaqah?: number | string;
    dirosaPeserta?: number | string;
    dirosaAktif?: number | string;
    tahsinHalaqah?: number | string;
    tahsinPeserta?: number | string;
    tahsinAktif?: number | string;
  }
): HalaqahQuranRow[] {
  const rows: HalaqahQuranRow[] = [];
  if (text && text.trim() !== '' && text.trim() !== '-') {
    text.split(/\r?\n/).forEach((line) => {
      const l = line.trim();
      if (!l) return;
      const m = l.match(/^(Dirosa|Tahsin)\s*-\s*Peserta:\s*(\d+)\s*-\s*Aktif:\s*(\d+)$/i);
      if (m) {
        rows.push({
          id: createRowUid(),
          jenis: m[1].toLowerCase() === 'dirosa' ? 'Dirosa' : 'Tahsin',
          peserta: m[2],
          aktif: m[3],
        });
      }
    });
  }
  if (rows.length === 0 && fallback) {
    if (Number(fallback.dirosaHalaqah || 0) > 0) {
      rows.push({
        id: createRowUid(),
        jenis: 'Dirosa',
        peserta: String(fallback.dirosaPeserta || '0'),
        aktif: String(fallback.dirosaAktif || '0'),
      });
    }
    if (Number(fallback.tahsinHalaqah || 0) > 0) {
      rows.push({
        id: createRowUid(),
        jenis: 'Tahsin',
        peserta: String(fallback.tahsinPeserta || '0'),
        aktif: String(fallback.tahsinAktif || '0'),
      });
    }
  }
  return rows;
}

export function buildHalaqahTarbiyahRincian(rows: HalaqahTarbiyahRow[]): string {
  if (rows.length === 0) return '-';
  return rows
    .map((r, idx) => `Halaqah ${idx + 1} - Peserta: ${r.peserta.trim() || '0'} - Aktif: ${r.aktif.trim() || '0'}`)
    .join('\n');
}

export function buildHalaqahQuranRincian(rows: HalaqahQuranRow[]): string {
  if (rows.length === 0) return '-';
  return rows
    .map((r) => `${r.jenis} - Peserta: ${r.peserta.trim() || '0'} - Aktif: ${r.aktif.trim() || '0'}`)
    .join('\n');
}

function readBlobAsDataUrl(file: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Gagal membaca berkas gambar.'));
    reader.onload = () => {
      const result = String(reader.result || '');
      if (!result || !result.includes('base64,')) {
        reject(new Error('Format berkas gambar tidak valid.'));
        return;
      }
      resolve(result);
    };
    reader.readAsDataURL(file);
  });
}

function optimizeLargePhotoForMobile(
  file: File,
  maxSide = 1600,
  quality = 0.86
): Promise<{ name: string; base64: string; mimeType: string; size: number }> {
  return new Promise((resolve, reject) => {
    const objectUrl = URL.createObjectURL(file);
    const img = new Image();
    img.decoding = 'async';

    const cleanup = () => {
      try {
        URL.revokeObjectURL(objectUrl);
      } catch {
        // ignore
      }
    };

    img.onerror = () => {
      cleanup();
      reject(new Error('Browser gagal mendekode gambar ini.'));
    };

    img.onload = () => {
      let canvas: HTMLCanvasElement | null = null;
      try {
        const origW = img.naturalWidth || img.width || 0;
        const origH = img.naturalHeight || img.height || 0;
        if (!origW || !origH) {
          throw new Error('Dimensi gambar tidak terbaca.');
        }

        const scale = Math.min(1, maxSide / Math.max(origW, origH));
        const targetW = Math.max(1, Math.round(origW * scale));
        const targetH = Math.max(1, Math.round(origH * scale));

        canvas = document.createElement('canvas');
        canvas.width = targetW;
        canvas.height = targetH;
        const ctx = canvas.getContext('2d');
        if (!ctx) throw new Error('Kanvas gambar tidak tersedia.');

        // Latar putih agar screenshot PNG transparan tetap terbaca tajam di JPEG
        ctx.fillStyle = '#ffffff';
        ctx.fillRect(0, 0, targetW, targetH);
        ctx.drawImage(img, 0, 0, targetW, targetH);

        let dataUrl = canvas.toDataURL('image/jpeg', quality);
        // Jika hasil masih > 1.8 MB (sekitar 2.4M karakter base64), turunkan kualitas ringan agar anti-timeout di jaringan seluler
        if (dataUrl.length > 2_400_000) {
          dataUrl = canvas.toDataURL('image/jpeg', 0.75);
        }

        const base64Body = dataUrl.split('base64,')[1] || '';
        const approxBytes = Math.round((base64Body.length * 3) / 4);
        const baseName = (file.name || `lampiran_${Date.now()}`).replace(/\.[^.]+$/, '');

        resolve({
          name: `${baseName}.jpg`,
          base64: dataUrl,
          mimeType: 'image/jpeg',
          size: approxBytes,
        });
      } catch (err) {
        reject(err instanceof Error ? err : new Error('Gagal mengoptimalkan foto.'));
      } finally {
        // Bebaskan memori GPU kanvas segera agar Safari iOS tidak crash/reload
        if (canvas) {
          canvas.width = 0;
          canvas.height = 0;
        }
        cleanup();
      }
    };

    img.src = objectUrl;
  });
}

/**
 * Membaca file foto persetujuan secara aman untuk HP (iOS Safari & Android) maupun Desktop.
 * - Foto standar <= 1.2 MB (JPG/PNG/WEBP) dipertahankan 100% file aslinya tanpa kompresi.
 * - Foto beresolusi sangat besar (> 1.2 MB atau HEIC/iPhone) otomatis dioptimalkan hingga 1600px
 *   dengan teks tetap tajam terbaca agar tidak menyebabkan Safari kehabisan RAM/reload atau gagal unggah.
 */
export async function readOriginalApprovalPhoto(
  file: File
): Promise<{ name: string; base64: string; mimeType: string; size: number }> {
  const mime = String(file.type || '').toLowerCase();
  const isStandardWebImage =
    mime === 'image/jpeg' || mime === 'image/jpg' || mime === 'image/png' || mime === 'image/webp';
  const SMALL_THRESHOLD = 1.2 * 1024 * 1024;

  // File ringan & format standar: baca langsung tanpa re-encode
  if (isStandardWebImage && file.size > 0 && file.size <= SMALL_THRESHOLD) {
    const base64 = await readBlobAsDataUrl(file);
    return {
      name: file.name || `lampiran_${Date.now()}.jpg`,
      base64,
      mimeType: file.type || 'image/jpeg',
      size: file.size || 0,
    };
  }

  // Foto besar (> 1.2 MB) atau format kamera HP (HEIC/tanpa mime): optimalkan aman memori
  try {
    return await optimizeLargePhotoForMobile(file, 1600, 0.86);
  } catch {
    // Fallback baca langsung jika masih dalam batas aman upload GAS (<= 6 MB)
    if (file.size <= 6 * 1024 * 1024) {
      const base64 = await readBlobAsDataUrl(file);
      return {
        name: file.name || `lampiran_${Date.now()}.jpg`,
        base64,
        mimeType: file.type || 'image/jpeg',
        size: file.size || 0,
      };
    }
    throw new Error(
      `Foto "${file.name}" terlalu besar (${(file.size / (1024 * 1024)).toFixed(1)} MB) atau format tidak didukung browser. Silakan pilih tangkapan layar (JPG/PNG).`
    );
  }
}

/** Alias kompatibilitas agar pemanggil lama tetap memakai helper foto persetujuan */
export const compressApprovalPhoto = readOriginalApprovalPhoto;

/** Ekstrak ID berkas dari berbagai format tautan Google Drive */
export function extractDriveFileIdFromUrl(rawUrl?: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  const m1 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m1?.[1]) return m1[1];
  const m2 = s.match(/\/file\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m2?.[1]) return m2[1];
  const m3 = s.match(/\/d\/([a-zA-Z0-9_-]{10,})/);
  if (m3?.[1]) return m3[1];
  return '';
}

/** Konversi tautan foto lampiran menjadi URL gambar thumbnail yang andal untuk pratinjau <img> */
export function toDriveImagePreviewUrl(rawUrl?: string, size = 1000): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s;
  const fid = extractDriveFileIdFromUrl(s);
  if (fid) {
    return `https://drive.google.com/thumbnail?id=${fid}&sz=w${size}`;
  }
  return s;
}

/** Ekstrak ID Folder dari URL folder Google Drive atau ID langsung */
export function extractDriveFolderIdFromUrl(raw?: string): string {
  const s = String(raw || '').trim();
  if (!s) return '';
  const m1 = s.match(/\/folders\/([a-zA-Z0-9_-]{10,})/);
  if (m1?.[1]) return m1[1];
  const m2 = s.match(/[?&]id=([a-zA-Z0-9_-]{10,})/);
  if (m2?.[1]) return m2[1];
  if (/^[a-zA-Z0-9_-]{15,}$/.test(s)) return s;
  return '';
}

export function formatPenempatanLabel(user?: UserAccount | null): string {
  if (!user) return '-';
  const parts = [
    user.unitPenempatan,
    user.kabupatenPenempatan,
    user.provinsiPenempatan,
  ].filter((x) => x && x.trim() !== '');
  return parts.length > 0 ? parts.join(' · ') : '-';
}

export function splitPhotoUrls(raw?: string): string[] {
  if (!raw) return [];
  return String(raw)
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter((s) => s.startsWith('http'));
}

function indentBlock(text?: string): string {
  const clean = String(text || '').trim();
  if (!clean || clean === '-') return '  -';
  return clean
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter(Boolean)
    .map((line, i) => `  ${i + 1}. ${line}`)
    .join('\n');
}

/**
 * Membangun teks lengkap seluruh isian Laporan Kinerja untuk dikonfirmasi via WA ke Pimpinan Tempat Tugas.
 */
export function buildPimpinanWaMessage(
  data: Pick<
    KinerjaSavePayload,
    | 'id_pengguna'
    | 'nama_dai'
    | 'bulan_laporan'
    | 'amanah'
    | 'a1_jml'
    | 'a1_rincian'
    | 'a2_jml'
    | 'a2_rincian'
    | 'a3_jml'
    | 'a3_rincian'
    | 'a4_jml'
    | 'a4_rincian'
    | 'a5_jml'
    | 'a5_rincian'
    | 'waktu_berkantor_jam'
    | 'sharing_dai_jml'
    | 'sharing_dai_rincian'
    | 'c1_halaqah'
    | 'c1_peserta'
    | 'c1_aktif'
    | 'c1_rincian'
    | 'c2_dirosa_halaqah'
    | 'c2_dirosa_peserta'
    | 'c2_dirosa_aktif'
    | 'c2_tahsin_halaqah'
    | 'c2_tahsin_peserta'
    | 'c2_tahsin_aktif'
    | 'c2_total_halaqah'
    | 'c2_total_peserta'
    | 'c2_total_aktif'
    | 'c2_rincian'
    | 'khotbah_jumat'
    | 'taklim_tablig'
    | 'silaturahmi_internal_jml'
    | 'silaturahmi_internal_rincian'
    | 'silaturahmi_eksternal_jml'
    | 'silaturahmi_eksternal_rincian'
    | 'kegiatan_lainnya'
    | 'marhalah'
    | 'nama_murabbi'
    | 'wa_murabbi'
    | 'ketidakhadiran_tarbiyah'
    | 'nama_pimpinan'
    | 'jabatan_pimpinan'
    | 'evaluasi_pribadi'
    | 'tantangan_kategori'
    | 'tantangan_judul'
    | 'tantangan_uraian'
    | 'kisah_kategori'
    | 'kisah_judul'
    | 'kisah_uraian'
  >,
  penempatan: string,
  persetujuanUrls?: string,
  extraNote?: string
): string {
  const pimpinanSapaan = data.nama_pimpinan
    ? `${data.nama_pimpinan}${data.jabatan_pimpinan ? ` (${data.jabatan_pimpinan})` : ''}`
    : 'Pimpinan Tempat Tugas';

  const lines = [
    `Assalamu'alaikum warahmatullahi wabarakatuh.`,
    `Yth. ${pimpinanSapaan}`,
    ``,
    `Berikut kami sampaikan laporan kinerja bulanan Dai Utusan untuk periode *${data.bulan_laporan}* yang telah kami input melalui portal SAPADAI:`,
    ``,
    `*IDENTITAS*`,
    `• Nama Dai: ${data.nama_dai}`,
    `• ID Dai: ${data.id_pengguna}`,
    `• Penempatan: ${penempatan || '-'}`,
    `• Amanah Struktural: ${data.amanah || '-'}`,
    ``,
    `*A. KARYA UNGGULAN*`,
    `1. Pengajar Al-Quran (${data.a1_jml || 0}):`,
    indentBlock(data.a1_rincian),
    `2. Murabbi / Pra Murabbi (${data.a2_jml || 0}):`,
    indentBlock(data.a2_rincian),
    `3. Pengurus / Pra Pengurus (${data.a3_jml || 0}):`,
    indentBlock(data.a3_rincian),
    `4. Camaba STIBA (${data.a4_jml || 0}):`,
    indentBlock(data.a4_rincian),
    `5. Camaba Sekolah Dai (${data.a5_jml || 0}):`,
    indentBlock(data.a5_rincian),
    ``,
    `*B. AKTIVITAS BERKANTOR*`,
    `• Jumlah Jam Berkantor: ${data.waktu_berkantor_jam || 0} jam`,
    `• Sharing Inspirasi Bersama Dai DPW Lain (${data.sharing_dai_jml || 0}):`,
    indentBlock(data.sharing_dai_rincian),
    ``,
    `*C. HALAQAH TARBIYAH & QURAN*`,
    `• Halaqah Tarbiyah: ${data.c1_halaqah || 0} Halaqah | ${data.c1_peserta || 0} Peserta | ${data.c1_aktif || 0} Aktif`,
    indentBlock(data.c1_rincian),
    `• Halaqah Quran (Total): ${data.c2_total_halaqah || 0} HQ | ${data.c2_total_peserta || 0} Peserta | ${data.c2_total_aktif || 0} Aktif`,
    `  - Dirosa: ${data.c2_dirosa_halaqah || 0} HQ (${data.c2_dirosa_peserta || 0} peserta, ${data.c2_dirosa_aktif || 0} aktif)`,
    `  - Tahsin: ${data.c2_tahsin_halaqah || 0} HQ (${data.c2_tahsin_peserta || 0} peserta, ${data.c2_tahsin_aktif || 0} aktif)`,
    indentBlock(data.c2_rincian),
    ``,
    `*D. DAKWAH UMUM*`,
    `• Khotbah Jumat: ${data.khotbah_jumat || 0} kali`,
    `• Taklim / Tablig Akbar: ${data.taklim_tablig || 0} kali`,
    ``,
    `*E. SILATURAHMI*`,
    `• Internal (${data.silaturahmi_internal_jml || 0}):`,
    indentBlock(data.silaturahmi_internal_rincian),
    `• Eksternal (${data.silaturahmi_eksternal_jml || 0}):`,
    indentBlock(data.silaturahmi_eksternal_rincian),
    ``,
    `*F. LAINNYA & PEMBINAAN*`,
    `• Kegiatan Lainnya: ${data.kegiatan_lainnya?.trim() || '-'}`,
    `• Ketidakhadiran Tarbiyah: ${data.ketidakhadiran_tarbiyah || 0} kali`,
    `• Marhalah: ${data.marhalah || '-'}`,
    `• Murabbi: ${data.nama_murabbi || '-'}${data.wa_murabbi ? ` (${data.wa_murabbi})` : ''}`,
  ];

  const evalTxt = String(data.evaluasi_pribadi || '').trim();
  const tantKat = String(data.tantangan_kategori || '').trim();
  const tantJud = String(data.tantangan_judul || '').trim();
  const tantUr = String(data.tantangan_uraian || '').trim();
  const kisKat = String(data.kisah_kategori || '').trim();
  const kisJud = String(data.kisah_judul || '').trim();
  const kisUr = String(data.kisah_uraian || '').trim();

  if (evalTxt || tantJud || tantUr || kisJud || kisUr) {
    lines.push('', '*G. EVALUASI, TANTANGAN & KISAH INSPIRATIF*');
    if (evalTxt) {
      lines.push(`• Evaluasi & Perbaikan Pribadi:\n  ${evalTxt}`);
    }
    if (tantKat || tantJud || tantUr) {
      lines.push(
        `• Tantangan Dakwah${tantKat ? ` [${tantKat}]` : ''}${tantJud ? `: *${tantJud}*` : ''}`
      );
      if (tantUr) lines.push(`  ${tantUr}`);
    }
    if (kisKat || kisJud || kisUr) {
      lines.push(
        `• Cerita Unik / Kisah Inspiratif${kisKat ? ` [${kisKat}]` : ''}${kisJud ? `: *${kisJud}*` : ''}`
      );
      if (kisUr) lines.push(`  ${kisUr}`);
    }
  }

  const urls = splitPhotoUrls(persetujuanUrls);
  if (urls.length > 0) {
    lines.push('', '*BUKTI PERSETUJUAN PIMPINAN*');
    urls.forEach((u, i) => lines.push(`• Lampiran ${i + 1}: ${u}`));
  }

  const cleanExtra = String(extraNote || '').trim();
  if (cleanExtra) {
    lines.push('', cleanExtra);
  }

  lines.push(
    ``,
    `Demikian laporan kinerja ini kami sampaikan. Mohon arahan dan bimbingannya. Jazakumullahu khairan katsiran.`,
    `Wassalamu'alaikum warahmatullahi wabarakatuh.`
  );

  return lines.join('\n');
}

export function buildPimpinanWaUrl(waPimpinan: string, messageText: string): string {
  const cleanWa = normalizeWhatsApp(waPimpinan || '');
  if (!cleanWa) return '';
  return `https://wa.me/${cleanWa}?text=${encodeURIComponent(messageText)}`;
}

export const DEFAULT_LAJNAH_WA_TEMPLATE =
  "Assalamu'alaikum warahmatullahi wabarakatuh.\n\nSaya *{nama}* ({id}), penempatan *{penempatan}*, mengonfirmasi telah mengirimkan Laporan Kinerja bulan *{bulan}* melalui portal SAPADAI.\n\nJazakumullahu khairan katsiran.";

/**
 * Membangun teks pesan konfirmasi ke Lajnah Dai (tidak pernah kosong).
 */
export function buildLajnahWaMessage(
  config?: KinerjaConfig | null,
  info?: { namaDai: string; daiId: string; bulan: string; penempatan?: string }
): string {
  const rawTemplate = String(config?.pesan_tombol_lajnah || '').trim() || DEFAULT_LAJNAH_WA_TEMPLATE;
  if (!info) {
    return rawTemplate
      .replace(/\{nama\}/gi, 'Dai Utusan')
      .replace(/\{id\}/gi, '-')
      .replace(/\{bulan\}/gi, 'periode berjalan')
      .replace(/\{penempatan\}/gi, '-');
  }
  return rawTemplate
    .replace(/\{nama\}/gi, info.namaDai || 'Dai Utusan')
    .replace(/\{id\}/gi, info.daiId || '-')
    .replace(/\{bulan\}/gi, info.bulan || '-')
    .replace(/\{penempatan\}/gi, info.penempatan || '-');
}

/**
 * Link konfirmasi ke Lajnah Dai — SELALU menyertakan teks konfirmasi (tidak pernah kosong)
 * meskipun tautan yang diatur hanya berupa https://wa.me/628... atau nomor WhatsApp.
 */
export function buildLajnahConfirmUrl(
  config?: KinerjaConfig | null,
  fallbackInfo?: { namaDai: string; daiId: string; bulan: string; penempatan?: string }
): string {
  const text = buildLajnahWaMessage(config, fallbackInfo);
  const configured = String(config?.link_tombol_sukses || '').trim();

  if (configured && configured !== '#') {
    // Jika admin mengisi nomor WA langsung (mis. 0812... / 62812...)
    if (/^[+\d\s-]+$/.test(configured)) {
      const cleanWa = normalizeWhatsApp(configured);
      if (!cleanWa) return '';
      return `https://wa.me/${cleanWa}?text=${encodeURIComponent(text)}`;
    }
    // Jika tautan WhatsApp (wa.me atau api.whatsapp.com) belum punya parameter text=
    const isWaLink = /wa\.me\/|whatsapp\.com\//i.test(configured);
    if (isWaLink) {
      const hasTextParam = /[?&]text=[^&]+/i.test(configured);
      if (hasTextParam) return configured;
      const sep = configured.includes('?') ? '&' : '?';
      return `${configured}${sep}text=${encodeURIComponent(text)}`;
    }
    return configured;
  }

  return '';
}

export function exportKinerjaToCsv(records: KinerjaReportRecord[], filename: string): void {
  const headers: (keyof KinerjaReportRecord)[] = [
    'timestamp',
    'id_laporan',
    'bulan_laporan',
    'id_pengguna',
    'nama_dai',
    'amanah',
    'a1_jml',
    'a1_rincian',
    'a2_jml',
    'a2_rincian',
    'a3_jml',
    'a3_rincian',
    'a4_jml',
    'a4_rincian',
    'a5_jml',
    'a5_rincian',
    'waktu_berkantor_jam',
    'sharing_dai_jml',
    'sharing_dai_rincian',
    'c1_halaqah',
    'c1_peserta',
    'c1_aktif',
    'c1_rincian',
    'c2_dirosa_halaqah',
    'c2_dirosa_peserta',
    'c2_dirosa_aktif',
    'c2_tahsin_halaqah',
    'c2_tahsin_peserta',
    'c2_tahsin_aktif',
    'c2_total_halaqah',
    'c2_total_peserta',
    'c2_total_aktif',
    'c2_rincian',
    'khotbah_jumat',
    'taklim_tablig',
    'silaturahmi_internal_jml',
    'silaturahmi_internal_rincian',
    'silaturahmi_eksternal_jml',
    'silaturahmi_eksternal_rincian',
    'kegiatan_lainnya',
    'marhalah',
    'nama_murabbi',
    'wa_murabbi',
    'ketidakhadiran_tarbiyah',
    'nama_pimpinan',
    'jabatan_pimpinan',
    'wa_pimpinan',
    'evaluasi_pribadi',
    'tantangan_kategori',
    'tantangan_judul',
    'tantangan_uraian',
    'kisah_kategori',
    'kisah_judul',
    'kisah_uraian',
    'upload_persetujuan',
  ];

  const escapeCsv = (val: unknown) => {
    const str = String(val ?? '');
    if (str.includes('"') || str.includes(',') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };

  const lines = [
    headers.join(','),
    ...records.map((rec) => headers.map((h) => escapeCsv(rec[h])).join(',')),
  ];

  const blob = new Blob(['\uFEFF' + lines.join('\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/* ============================================================================
   EVALUASI PRIBADI, TANTANGAN DAKWAH & KISAH INSPIRATIF (HELPERS & TITLE CASE)
   ============================================================================ */

export const DEFAULT_TANTANGAN_CATEGORIES: string[] = [
  'Medan & Akses Wilayah',
  'Sarana & Fasilitas Dakwah',
  'Kultur & Pemahaman Masyarakat',
  'Pembinaan & SDM Lokal',
  'Ekonomi & Kesejahteraan',
  'Koordinasi Lembaga & Tokoh',
  'Kesehatan & Keluarga',
  'Lainnya',
];

export const DEFAULT_KISAH_CATEGORIES: string[] = [
  'Hidayah & Mualaf',
  "Semangat Belajar Al-Qur'an",
  'Perubahan Masyarakat & Pemuda',
  'Keteladanan & Pengorbanan',
  'Kepedulian Sosial & Umat',
  'Keajaiban Rezeki & Pertolongan Allah',
  'Sinergi Tokoh & Pemerintah',
  'Lainnya',
];

export const DEFAULT_MIN_URAIAN_CHARS = 50;

export function getEffectiveKisahSettings(config?: Partial<KinerjaConfig> | null): {
  kategoriTantangan: string[];
  kategoriKisah: string[];
  minUraianChars: number;
} {
  const katT =
    Array.isArray(config?.kategori_tantangan) && config.kategori_tantangan.length > 0
      ? config.kategori_tantangan.map((s) => String(s || '').trim()).filter(Boolean)
      : [...DEFAULT_TANTANGAN_CATEGORIES];
  const katK =
    Array.isArray(config?.kategori_kisah) && config.kategori_kisah.length > 0
      ? config.kategori_kisah.map((s) => String(s || '').trim()).filter(Boolean)
      : [...DEFAULT_KISAH_CATEGORIES];
  const rawMin = config?.min_uraian_chars;
  const parsedMin =
    rawMin !== undefined && rawMin !== null && String(rawMin).trim() !== ''
      ? parseInt(String(rawMin), 10)
      : DEFAULT_MIN_URAIAN_CHARS;
  const minUraianChars =
    Number.isFinite(parsedMin) && parsedMin >= 0 ? parsedMin : DEFAULT_MIN_URAIAN_CHARS;

  return {
    kategoriTantangan: katT,
    kategoriKisah: katK,
    minUraianChars,
  };
}

/**
 * Mengubah setiap huruf pertama awal kata menjadi kapital (Title Case).
 * Menjaga huruf kapital di dalam kata (mis. STIBA, TPQ, Al-Qur'an).
 */
export function toTitleCasePreservingInnerCaps(text: string): string {
  return String(text || '').replace(/(^|[\s(\["'“‘/-])([a-z\u00e0-\u00ff])/g, (_m, sep: string, ch: string) => {
    return `${sep}${ch.toUpperCase()}`;
  });
}

/**
 * Auto-capitalize huruf pertama setiap awal kata saat mengetik / menempel (paste),
 * NAMUN tetap menghormati editan manual pengguna (mis. saat user sengaja mengecilkan
 * huruf kata sambung seperti "di", "ke", "yang", atau menulis singkatan manual).
 */
export function applyEditableTitleCase(prevValue: string, nextValue: string): string {
  const prev = String(prevValue || '');
  const next = String(nextValue || '');
  if (!next) return '';
  // Jika pengguna menghapus teks (backspace / delete), jangan mengubah kapitalisasi
  if (next.length < prev.length) return next;

  // Temukan posisi awal & akhir bagian yang baru dimasukkan
  let start = 0;
  const minLen = Math.min(prev.length, next.length);
  while (start < minLen && prev[start] === next[start]) {
    start++;
  }
  let endPrev = prev.length;
  let endNext = next.length;
  while (endPrev > start && endNext > start && prev[endPrev - 1] === next[endNext - 1]) {
    endPrev--;
    endNext--;
  }

  const inserted = next.slice(start, endNext);
  const replaced = prev.slice(start, endPrev);

  // Jika pengguna mengganti huruf yang sama persis hanya beda kapital/kecil (manual edit), hormati!
  if (replaced && inserted && replaced.toLowerCase() === inserted.toLowerCase()) {
    return next;
  }

  // Jika mengetik 1 karakter di awal teks atau setelah spasi/tanda buka, kapitalkan huruf pertama itu
  if (inserted.length === 1) {
    const charBefore = start > 0 ? next[start - 1] : '';
    const isWordStart = start === 0 || /[\s(\["'“‘/-]/.test(charBefore);
    if (isWordStart && /[a-z\u00e0-\u00ff]/.test(inserted)) {
      return next.slice(0, start) + inserted.toUpperCase() + next.slice(endNext);
    }
    return next;
  }

  // Jika menempel (paste) teks multi-karakter, rapikan huruf awal tiap kata menjadi kapital
  if (inserted.length > 1) {
    const charBefore = start > 0 ? next[start - 1] : '';
    const prefixForRegex = start === 0 || /[\s(\["'“‘/-]/.test(charBefore) ? '' : 'x';
    const transformed = prefixForRegex
      ? toTitleCasePreservingInnerCaps(prefixForRegex + inserted).slice(1)
      : toTitleCasePreservingInnerCaps(inserted);
    return next.slice(0, start) + transformed + next.slice(endNext);
  }

  return next;
}

/* ============================================================================
   VERIFIKASI LAPORAN KINERJA & STANDARISASI NAMA KANONIK
   ============================================================================ */

/**
 * Standarisasi nama tampilan Dai/Daiyah di seluruh aplikasi:
 * Selalu gunakan `nama_lengkap_tanpa_gelar` dari Profil Dai jika terisi.
 */
export function getCanonicalDaiName(user?: UserAccount | null, fallbackName?: string): string {
  const fromProfile = String(user?.profil?.namaLengkapTanpaGelar || '').trim();
  if (fromProfile) return fromProfile;
  const fromUser = String(user?.namaLengkap || '').trim();
  if (fromUser) return fromUser;
  const fromFallback = String(fallbackName || '').trim();
  if (fromFallback) return fromFallback;
  return user?.id || '-';
}

/** 8 Template Cepat — TERIMA LAPORAN (sesuai standar Lajnah Dai) */
export const VERIFIKASI_TEMPLATES_DITERIMA: string[] = [
  'Semoga Allah kuatkan selalu',
  'Semoga Allah mudahkan',
  'Semoga kedepannya bisa lebih baik dan maksimal lagi, catatan yang diberikan oleh pimpinan tempat tugas agar menjadi perhatian dan ditindaklanjuti.',
  'Alhamdulillah syukran barakallahu fiikum',
  'Syukran',
  'Barakallahu fiikum',
  'Allahu yubaarik fiikum',
  'Harap tetap fokus untuk mencetak karya unggulannya',
];

/** 8 Template Cepat — TOLAK / REVISI (sesuai standar Lajnah Dai) */
export const VERIFIKASI_TEMPLATES_DITOLAK: string[] = [
  'Format yang digunakan belum sesuai dengan yang disediakan, gunakan format yang baru yang telah dikirim ke grup',
  'Belum ada screenshot laporan yang dikirim ke pimpinan tempat tugas',
  'Belum ada persetujuan dari pimpinan tempat tugas',
  'Screenshot laporan kurang jelas dan tidak bisa dibaca',
  'Cara screenshot salah, harus mencantumkan semuanya tanpa ada yang terpotong',
  'Mohon screeshootnya diperjelas lagi',
  'Semoga bisa diperbaiki hari ini',
  'Tolong segera diperbaiki yah',
];

/**
 * Parse timestamp Indonesia ("d/M/yyyy HH:mm:ss", "dd/MM/yyyy HH:mm:ss", atau ISO) ke epoch ms (WITA).
 * Dipakai untuk urutan default antrean verifikasi (yang paling lama/paling cepat mengisi di paling atas).
 */
export function parseIndoTimestampMs(raw?: string | null): number {
  const s = String(raw || '').trim();
  if (!s) return 0;
  // Format d/M/yyyy H:mm:ss atau d/M/yyyy, H.mm.ss
  const m = s.match(
    /^(\d{1,2})\/(\d{1,2})\/(\d{4})(?:[,\s]+(\d{1,2})[:.](\d{2})(?:[:.](\d{2}))?)?/
  );
  if (m) {
    const day = Number(m[1]);
    const month = Number(m[2]);
    const year = Number(m[3]);
    const hh = Number(m[4] || 0);
    const mm = Number(m[5] || 0);
    const ss = Number(m[6] || 0);
    // WITA = UTC+8
    return Date.UTC(year, month - 1, day, hh - 8, mm, ss);
  }
  const iso = Date.parse(s.replace(' WITA', '+08:00').replace(' ', 'T'));
  return Number.isNaN(iso) ? 0 : iso;
}

/** URL gambar HD untuk pratinjau screenshot persetujuan (2000px) */
export function toDriveImageHdUrl(rawUrl?: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s;
  const fid = extractDriveFileIdFromUrl(s);
  if (fid) {
    return `https://drive.google.com/thumbnail?id=${fid}&sz=w2000`;
  }
  return s;
}

/** URL cadangan HD apabila thumbnail primer gagal dimuat */
export function toDriveImageFallbackUrl(rawUrl?: string): string {
  const s = String(rawUrl || '').trim();
  if (!s) return '';
  if (s.startsWith('data:image/')) return s;
  const fid = extractDriveFileIdFromUrl(s);
  if (fid) {
    return `https://lh3.googleusercontent.com/d/${fid}=w2000`;
  }
  return s;
}

export interface ResolvedVerificationInfo {
  status: KinerjaVerifikasiStatus;
  latestVerif: KinerjaVerifikasiRecord | null;
  previousVerif: KinerjaVerifikasiRecord | null;
  historyForMonth: KinerjaVerifikasiRecord[];
}

/**
 * Menentukan status verifikasi terkini untuk satu Dai pada satu bulan laporan:
 * - Belum ada laporan => "Belum Masuk"
 * - Ada laporan, dan ada catatan verifikasi cocok dengan `id_laporan` terbaru => "Diterima" atau "Ditolak"
 * - Ada laporan, tetapi belum ada verifikasi untuk `id_laporan` terbaru (termasuk jika kirim ulang -02/-03) => "Menunggu Verifikasi"
 */
export function resolveDaiMonthVerificationStatus(
  daiId: string,
  bulan: string,
  report: KinerjaReportRecord | null | undefined,
  verifikasiList: KinerjaVerifikasiRecord[]
): ResolvedVerificationInfo {
  const targetDai = String(daiId || '').trim().toUpperCase();
  const targetBulanRaw = String(bulan || '').trim().replace(/^'+/, '').toLowerCase();
  const currentLapId = String(report?.id_laporan || '').trim().toUpperCase();

  const normalizeMonthKey = (rawStr: string, fallbackId?: string): string => {
    const clean = String(rawStr || '').trim().replace(/^'+/, '').trim();
    if (clean) {
      const iso = clean.match(/^(\d{4})[-/](\d{1,2})(?:[-/]\d{1,2})?/);
      if (iso) return `${iso[1]}-${String(Number(iso[2])).padStart(2, '0')}`;
      const slash = clean.match(/^(\d{1,2})[-/](\d{1,2})[-/](\d{4})/);
      if (slash) {
        const a = Number(slash[1]);
        const b = Number(slash[2]);
        const mo = a === 1 && b >= 1 && b <= 12 ? b : b === 1 && a >= 1 && a <= 12 ? a : a <= 12 ? a : b;
        return `${slash[3]}-${String(mo).padStart(2, '0')}`;
      }
      const mMap: Record<string, number> = {
        januari: 1, january: 1, jan: 1,
        februari: 2, february: 2, pebruari: 2, feb: 2,
        maret: 3, march: 3, mar: 3,
        april: 4, apr: 4,
        mei: 5, may: 5,
        juni: 6, june: 6, jun: 6,
        juli: 7, july: 7, jul: 7,
        agustus: 8, august: 8, agu: 8, agt: 8, aug: 8,
        september: 9, sept: 9, sep: 9,
        oktober: 10, october: 10, okt: 10, oct: 10,
        november: 11, nopember: 11, nov: 11,
        desember: 12, december: 12, des: 12, dec: 12,
      };
      const tokens = clean.toLowerCase().replace(/[-,/]+/g, ' ').split(/\s+/);
      let mo = 0;
      let yr = 0;
      for (const t of tokens) {
        if (!mo && mMap[t]) mo = mMap[t];
        if (!yr && /^20\d{2}$/.test(t)) yr = Number(t);
      }
      if (mo && yr) return `${yr}-${String(mo).padStart(2, '0')}`;
    }
    const idMatch = String(fallbackId || '').match(/(?:^|[^0-9])(20\d{2})(0[1-9]|1[0-2])(?:[^0-9]|$)/);
    if (idMatch) return `${idMatch[1]}-${idMatch[2]}`;
    return clean.toLowerCase();
  };

  const targetMonthKey = normalizeMonthKey(bulan, currentLapId);

  const historyForMonth = (verifikasiList || []).filter((v) => {
    const vDai = String(v.id_dai || '').trim().toUpperCase();
    const vLapId = String(v.id_laporan || '').trim().toUpperCase();
    if (currentLapId && vLapId && vLapId === currentLapId) {
      return !targetDai || !vDai || vDai === targetDai;
    }
    if (vDai !== targetDai) return false;
    const vBulanRaw = String(v.bulan_laporan || '').trim().replace(/^'+/, '').toLowerCase();
    if (vBulanRaw === targetBulanRaw) return true;
    const vMonthKey = normalizeMonthKey(v.bulan_laporan, vLapId);
    return Boolean(targetMonthKey && vMonthKey && vMonthKey === targetMonthKey);
  });

  // Urutkan kronologis naik (terlama -> terbaru), jaga urutan asli bila timestamp sama
  const sortedHistory = historyForMonth
    .map((item, idx) => ({ item, idx, ms: parseIndoTimestampMs(item.timestamp) }))
    .sort((a, b) => (a.ms !== b.ms ? a.ms - b.ms : a.idx - b.idx))
    .map((x) => x.item);

  const lastAny = sortedHistory.length > 0 ? sortedHistory[sortedHistory.length - 1] : null;

  if (!report) {
    return {
      status: 'Belum Masuk',
      latestVerif: null,
      previousVerif: lastAny,
      historyForMonth: sortedHistory,
    };
  }

  const matchingCurrent = currentLapId
    ? sortedHistory.filter(
        (v) => String(v.id_laporan || '').trim().toUpperCase() === currentLapId
      )
    : [];

  if (matchingCurrent.length > 0) {
    const latestMatch = matchingCurrent[matchingCurrent.length - 1];
    const isRejected = String(latestMatch.status || '')
      .trim()
      .toLowerCase()
      .includes('tolak');
    return {
      status: isRejected ? 'Ditolak' : 'Diterima',
      latestVerif: latestMatch,
      previousVerif: sortedHistory.length > 1 ? sortedHistory[sortedHistory.length - 2] : null,
      historyForMonth: sortedHistory,
    };
  }

  return {
    status: 'Menunggu Verifikasi',
    latestVerif: null,
    previousVerif: lastAny,
    historyForMonth: sortedHistory,
  };
}

export function getVerifikasiStatusLabel(status: KinerjaVerifikasiStatus): string {
  if (status === 'Belum Masuk') return 'Laporan Belum Masuk';
  if (status === 'Menunggu Verifikasi') return 'Menunggu Verifikasi';
  if (status === 'Ditolak') return 'Ditolak / Revisi';
  return 'Diterima';
}
