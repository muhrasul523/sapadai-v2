import * as XLSX from 'xlsx';
import type {
  KelompokDai,
  UserAccount,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaLiveGroupParticipant,
  WaMediaAttachment,
  WaSpecialContact,
} from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';
import { getCanonicalDaiName } from '../../utils/kinerjaHelpers';

export interface WaExpectedTarget {
  key: string; // e.g. 'DAI:SDI...' or 'SPC:WSC-...'
  kind: 'dai' | 'special';
  id: string;
  nama: string;
  wa: string;
  gender?: 'L' | 'P';
  statusKeaktifan?: string;
  jabatan?: string;
  wilayah?: string;
  kelompokNames: string[];
  hasValidWa: boolean;
}

export interface WaUnexpectedMember {
  participant: WaLiveGroupParticipant;
  matchedUser?: UserAccount;
  matchedSpecial?: WaSpecialContact;
  reason: 'non_aktif' | 'diluar_kelompok' | 'tidak_terdaftar';
  reasonLabel: string;
}

export interface WaGroupAuditSummary {
  rule: WaGroupAuditRule;
  group?: WaLiveGroupItem;
  hasLiveParticipants: boolean;
  expectedTargets: WaExpectedTarget[];
  joinedTargets: (WaExpectedTarget & { participant: WaLiveGroupParticipant })[];
  missingTargets: WaExpectedTarget[];
  unexpectedMembers: WaUnexpectedMember[];
  compliancePct: number;
}

export function buildUserKelompokNamesMap(kelompokList: KelompokDai[]): Map<string, string[]> {
  const map = new Map<string, string[]>();
  for (const k of kelompokList) {
    for (const rawId of k.memberIds || []) {
      const uid = String(rawId || '').trim().toUpperCase();
      if (!uid) continue;
      const list = map.get(uid) || [];
      if (!list.includes(k.namaKelompok)) list.push(k.namaKelompok);
      map.set(uid, list);
    }
  }
  return map;
}

export function buildPhoneLookupMaps(
  users: UserAccount[],
  specialContacts: WaSpecialContact[]
): {
  userByPhone: Map<string, UserAccount>;
  specialByPhone: Map<string, WaSpecialContact>;
} {
  const userByPhone = new Map<string, UserAccount>();
  for (const u of users) {
    const wa = normalizeWhatsApp(u.whatsapp);
    if (wa && wa.length >= 10 && !userByPhone.has(wa)) {
      userByPhone.set(wa, u);
    }
  }
  const specialByPhone = new Map<string, WaSpecialContact>();
  for (const s of specialContacts) {
    const wa = normalizeWhatsApp(s.wa);
    if (wa && wa.length >= 10 && !specialByPhone.has(wa)) {
      specialByPhone.set(wa, s);
    }
  }
  return { userByPhone, specialByPhone };
}

export function computeGroupAudit(
  rule: WaGroupAuditRule,
  liveGroup: WaLiveGroupItem | undefined,
  users: UserAccount[],
  kelompokList: KelompokDai[],
  specialContacts: WaSpecialContact[]
): WaGroupAuditSummary {
  const userKelompokMap = buildUserKelompokNamesMap(kelompokList);
  const { userByPhone, specialByPhone } = buildPhoneLookupMaps(users, specialContacts);

  const allowedStatuses = new Set(
    (rule.statuses && rule.statuses.length > 0 ? rule.statuses : ['Aktif']).map((s) =>
      s.trim().toLowerCase()
    )
  );
  const selectedKelompokMemberIds = new Set<string>();
  const hasKelompokFilter = Array.isArray(rule.kelompokIds) && rule.kelompokIds.length > 0;
  if (hasKelompokFilter) {
    const selectedSet = new Set(rule.kelompokIds);
    for (const k of kelompokList) {
      if (selectedSet.has(k.id)) {
        for (const mid of k.memberIds || []) {
          selectedKelompokMemberIds.add(String(mid || '').trim().toUpperCase());
        }
      }
    }
  }

  const extraSet = new Set((rule.extraUserIds || []).map((id) => String(id).trim().toUpperCase()));
  const excludedSet = new Set(
    (rule.excludedUserIds || []).map((id) => String(id).trim().toUpperCase())
  );
  const specialIdSet = new Set(rule.specialContactIds || []);

  const expectedTargets: WaExpectedTarget[] = [];
  const expectedPhones = new Set<string>();

  for (const u of users) {
    const uid = u.id.trim().toUpperCase();
    if (excludedSet.has(uid)) continue;

    const isExtra = extraSet.has(uid);
    const statusNorm = String(u.statusKeaktifan || 'Aktif').trim().toLowerCase();
    const statusMatch =
      allowedStatuses.has('all') ||
      allowedStatuses.has(statusNorm) ||
      (allowedStatuses.has('tidak aktif') && statusNorm === 'nonaktif') ||
      (allowedStatuses.has('nonaktif') && statusNorm === 'tidak aktif');
    const genderMatch = rule.gender === 'ALL' || u.gender === rule.gender;
    const kelompokMatch = !hasKelompokFilter || selectedKelompokMemberIds.has(uid);

    if (isExtra || (statusMatch && genderMatch && kelompokMatch)) {
      const wa = normalizeWhatsApp(u.whatsapp);
      const hasValidWa = wa.length >= 10;
      if (hasValidWa) expectedPhones.add(wa);
      expectedTargets.push({
        key: `DAI:${uid}`,
        kind: 'dai',
        id: u.id,
        nama: getCanonicalDaiName(u),
        wa,
        gender: u.gender,
        statusKeaktifan: u.statusKeaktifan || 'Aktif',
        wilayah: [u.provinsiPenempatan, u.kabupatenPenempatan].filter(Boolean).join(' · '),
        kelompokNames: userKelompokMap.get(uid) || [],
        hasValidWa,
      });
    }
  }

  for (const sc of specialContacts) {
    if (!specialIdSet.has(sc.id)) continue;
    const wa = normalizeWhatsApp(sc.wa);
    const hasValidWa = wa.length >= 10;
    if (hasValidWa) expectedPhones.add(wa);
    expectedTargets.push({
      key: `SPC:${sc.id}`,
      kind: 'special',
      id: sc.id,
      nama: sc.nama,
      wa,
      jabatan: sc.jabatan || 'Orang Khusus',
      kelompokNames: [sc.jabatan || 'Orang Khusus'],
      hasValidWa,
    });
  }

  const participants = liveGroup?.participants || [];
  const hasLiveParticipants = Boolean(liveGroup && participants.length > 0);
  const participantByPhone = new Map<string, WaLiveGroupParticipant>();
  for (const p of participants) {
    const ph = normalizeWhatsApp(p.phone);
    if (ph && ph.length >= 10 && !participantByPhone.has(ph)) {
      participantByPhone.set(ph, p);
    }
  }

  const joinedTargets: (WaExpectedTarget & { participant: WaLiveGroupParticipant })[] = [];
  const missingTargets: WaExpectedTarget[] = [];

  for (const t of expectedTargets) {
    const match = t.hasValidWa ? participantByPhone.get(t.wa) : undefined;
    if (match) {
      joinedTargets.push({ ...t, participant: match });
    } else {
      missingTargets.push(t);
    }
  }

  const unexpectedMembers: WaUnexpectedMember[] = [];
  for (const p of participants) {
    const ph = normalizeWhatsApp(p.phone);
    if (!ph || expectedPhones.has(ph)) continue;
    const matchedUser = userByPhone.get(ph);
    const matchedSpecial = specialByPhone.get(ph);
    let reason: WaUnexpectedMember['reason'] = 'tidak_terdaftar';
    let reasonLabel = 'Tidak terdaftar di SDM / Kontak Khusus';
    if (matchedUser) {
      const st = String(matchedUser.statusKeaktifan || '').toLowerCase();
      if (st !== 'aktif') {
        reason = 'non_aktif';
        reasonLabel = `Dai/Daiyah (${matchedUser.statusKeaktifan})`;
      } else {
        reason = 'diluar_kelompok';
        reasonLabel = 'Di luar target aturan grup';
      }
    } else if (matchedSpecial) {
      reason = 'diluar_kelompok';
      reasonLabel = `Orang Khusus (${matchedSpecial.jabatan || 'Non-Target'})`;
    }
    unexpectedMembers.push({
      participant: p,
      matchedUser,
      matchedSpecial,
      reason,
      reasonLabel,
    });
  }

  const compliancePct =
    expectedTargets.length > 0
      ? Math.round((joinedTargets.length / expectedTargets.length) * 100)
      : 100;

  return {
    rule,
    group: liveGroup,
    hasLiveParticipants,
    expectedTargets,
    joinedTargets,
    missingTargets,
    unexpectedMembers,
    compliancePct,
  };
}

export interface WaTemplatePlaceholderDef {
  token: string;
  label: string;
  group: 'sk_penempatan' | 'identitas' | 'profil' | 'grup_waktu';
  highlight?: boolean;
}

export const WA_TEMPLATE_PLACEHOLDERS: WaTemplatePlaceholderDef[] = [
  // SK & Penempatan (Utama)
  { token: '{sk_penempatan}', label: 'SK Penempatan', group: 'sk_penempatan', highlight: true },
  { token: '{nomor_sk}', label: 'Nomor SK', group: 'sk_penempatan' },
  { token: '{tanggal_sk}', label: 'Tanggal SK', group: 'sk_penempatan' },
  { token: '{tanggal_mutasi}', label: 'Tgl Mutasi', group: 'sk_penempatan' },
  { token: '{unit}', label: 'Unit Penempatan', group: 'sk_penempatan' },
  { token: '{pulau}', label: 'Pulau', group: 'sk_penempatan' },
  { token: '{provinsi}', label: 'Provinsi', group: 'sk_penempatan' },
  { token: '{kabupaten}', label: 'Kab/Kota', group: 'sk_penempatan' },
  { token: '{kecamatan}', label: 'Kecamatan', group: 'sk_penempatan' },
  { token: '{wilayah}', label: 'Wilayah Lengkap', group: 'sk_penempatan' },
  { token: '{kategori_wilayah}', label: 'Kategori Wilayah', group: 'sk_penempatan' },
  // Identitas & Akun
  { token: '{nama}', label: 'Nama Lengkap', group: 'identitas' },
  { token: '{nama_gelar}', label: 'Nama + Gelar', group: 'identitas' },
  { token: '{sapaan}', label: 'Ustaz/Ustazah', group: 'identitas' },
  { token: '{id_dai}', label: 'ID Dai', group: 'identitas' },
  { token: '{gender}', label: 'Dai/Daiyah', group: 'identitas' },
  { token: '{wa}', label: 'Nomor WA', group: 'identitas' },
  { token: '{email}', label: 'Email', group: 'identitas' },
  { token: '{status}', label: 'Status Keaktifan', group: 'identitas' },
  { token: '{kelompok}', label: 'Kelompok / PJ Dai', group: 'identitas' },
  // Profil & Pembinaan
  { token: '{alumni}', label: 'Asal Alumni', group: 'profil' },
  { token: '{tahun_diutus}', label: 'Tahun Diutus', group: 'profil' },
  { token: '{marhalah}', label: 'Marhalah', group: 'profil' },
  { token: '{nama_pimpinan}', label: 'Nama Pimpinan', group: 'profil' },
  // Grup & Waktu
  { token: '{nama_grup}', label: 'Nama Grup WA', group: 'grup_waktu' },
  { token: '{link_grup}', label: 'Link Grup WA', group: 'grup_waktu' },
  { token: '{tanggal_hari_ini}', label: 'Tanggal Hari Ini', group: 'grup_waktu' },
  { token: '{bulan_ini}', label: 'Bulan & Tahun Ini', group: 'grup_waktu' },
];

export interface WaTemplateVarData {
  nama?: string;
  namaGelar?: string;
  sapaan?: string;
  id?: string;
  gender?: string;
  wa?: string;
  email?: string;
  status?: string;
  kelompok?: string;
  skPenempatan?: string;
  nomorSk?: string;
  tanggalSk?: string;
  tanggalMutasi?: string;
  unit?: string;
  pulau?: string;
  provinsi?: string;
  kabupaten?: string;
  kecamatan?: string;
  wilayah?: string;
  kategoriWilayah?: string;
  alumni?: string;
  tahunDiutus?: string;
  marhalah?: string;
  namaPimpinan?: string;
  linkGrup?: string;
  namaGrup?: string;
}

export function buildTemplateVarsFromUser(
  user?: UserAccount,
  kelompokNames?: string[] | string,
  extras?: Partial<WaTemplateVarData>
): WaTemplateVarData {
  const kelompokStr = Array.isArray(kelompokNames)
    ? kelompokNames.filter(Boolean).join(', ')
    : String(kelompokNames || '');
  if (!user) {
    return {
      kelompok: kelompokStr || '-',
      ...extras,
    };
  }
  const canonicalNama = getCanonicalDaiName(user);
  const namaGelar =
    String(user.profil?.namaLengkapBesertaGelar || '').trim() ||
    [user.gelarDepan, canonicalNama, user.gelarBelakang].filter(Boolean).join(' ') ||
    canonicalNama;
  const skVal = String(user.skPenempatan || user.nomorSK || '').trim();
  const wilayahParts = [
    user.kecamatanPenempatan,
    user.kabupatenPenempatan,
    user.provinsiPenempatan,
  ].filter(Boolean);

  const lettersOnly = canonicalNama.replace(/[^A-Za-z]/g, '');
  const isAllCaps = Boolean(lettersOnly) && lettersOnly === lettersOnly.toUpperCase();
  const sapaanLabel =
    user.gender === 'P' ? (isAllCaps ? 'USTAZAH' : 'Ustazah') : isAllCaps ? 'USTAZ' : 'Ustaz';

  return {
    nama: canonicalNama,
    namaGelar,
    sapaan: sapaanLabel,
    id: user.id,
    gender: user.gender === 'P' ? 'Daiyah' : 'Dai',
    wa: normalizeWhatsApp(user.whatsapp),
    email: user.email || '',
    status: user.statusKeaktifan || 'Aktif',
    kelompok: kelompokStr || '-',
    skPenempatan: skVal || '-',
    nomorSk: String(user.nomorSK || user.skPenempatan || '-').trim(),
    tanggalSk: String(user.tanggalSK || '-').trim(),
    tanggalMutasi: String(user.tanggalMutasi || user.tanggalSK || '-').trim(),
    unit: String(user.unitPenempatan || '-').trim(),
    pulau: String(user.pulauPenempatan || '-').trim(),
    provinsi: String(user.provinsiPenempatan || '-').trim(),
    kabupaten: String(user.kabupatenPenempatan || '-').trim(),
    kecamatan: String(user.kecamatanPenempatan || '-').trim(),
    wilayah: wilayahParts.length > 0 ? wilayahParts.join(', ') : '-',
    kategoriWilayah: String(user.kategoriWilayah || '-').trim(),
    alumni: String(user.asalAlumni || user.profil?.alumni || user.profil?.almamater || '-').trim(),
    tahunDiutus: String(user.tahunAngkatan || user.profil?.tahunDiutus || user.profil?.tahunTugasMulai || '-').trim(),
    marhalah: String(user.profil?.marhalah || '-').trim(),
    namaPimpinan: String(user.profil?.namaPimpinan || '-').trim(),
    ...extras,
  };
}

export function interpolateWaTemplate(
  template: string,
  data: WaTemplateVarData
): string {
  const now = new Date();
  const tanggalHariIni = now
    .toLocaleDateString('id-ID', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
    })
    .replace(/\bMinggu\b/g, 'Ahad');
  const bulanIni = now
    .toLocaleDateString('id-ID', {
      month: 'long',
      year: 'numeric',
    })
    .replace(/\bMinggu\b/g, 'Ahad');
  const wilayahFallback =
    data.wilayah ||
    [data.kecamatan, data.kabupaten, data.provinsi].filter((x) => x && x !== '-').join(', ') ||
    '-';

  return String(template || '')
    .replace(/\{sk_penempatan\}/gi, data.skPenempatan || data.nomorSk || '-')
    .replace(/\{nomor_sk\}/gi, data.nomorSk || data.skPenempatan || '-')
    .replace(/\{tanggal_sk\}/gi, data.tanggalSk || '-')
    .replace(/\{tanggal_mutasi\}/gi, data.tanggalMutasi || '-')
    .replace(/\{nama_gelar\}/gi, data.namaGelar || data.nama || '')
    .replace(/\{sapaan\}/gi, data.sapaan || 'Ustaz/Ustazah')
    .replace(/\{nama\}/gi, data.nama || '')
    .replace(/\{id_dai\}/gi, data.id || '')
    .replace(/\{gender\}/gi, data.gender || '')
    .replace(/\{wa\}/gi, data.wa || '')
    .replace(/\{email\}/gi, data.email || '')
    .replace(/\{pulau\}/gi, data.pulau || '')
    .replace(/\{provinsi\}/gi, data.provinsi || '')
    .replace(/\{kabupaten\}/gi, data.kabupaten || '')
    .replace(/\{kecamatan\}/gi, data.kecamatan || '')
    .replace(/\{wilayah\}/gi, wilayahFallback)
    .replace(/\{kategori_wilayah\}/gi, data.kategoriWilayah || '')
    .replace(/\{unit\}/gi, data.unit || '')
    .replace(/\{kelompok\}/gi, data.kelompok || '-')
    .replace(/\{status\}/gi, data.status || '')
    .replace(/\{alumni\}/gi, data.alumni || '-')
    .replace(/\{tahun_diutus\}/gi, data.tahunDiutus || '-')
    .replace(/\{marhalah\}/gi, data.marhalah || '-')
    .replace(/\{nama_pimpinan\}/gi, data.namaPimpinan || '-')
    .replace(/\{link_grup\}/gi, data.linkGrup || '')
    .replace(/\{nama_grup\}/gi, data.namaGrup || '')
    .replace(/\{tanggal_hari_ini\}/gi, tanggalHariIni)
    .replace(/\{bulan_ini\}/gi, bulanIni);
}

export function parsePhoneListText(raw: string): string[] {
  const parts = String(raw || '')
    .split(/[\n,;|\t]+/g)
    .map((x) => normalizeWhatsApp(x.trim()))
    .filter((x) => x.length >= 10 && x.length <= 15);
  return Array.from(new Set(parts));
}

export function sleepMs(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function randomDelayMs(minSec: number, maxSec: number): number {
  const lo = Math.max(1, Math.min(minSec, maxSec));
  const hi = Math.max(lo, Math.max(minSec, maxSec));
  return Math.round((lo + Math.random() * (hi - lo)) * 1000);
}

export interface ImportedWaRecipient {
  wa: string;
  nama: string;
  unit: string;
  provinsi: string;
  kelompok: string;
  keterangan: string;
}

/**
 * Parse teks manual / copas (mendukung daftar nomor biasa, "Nama - 0812...", "0812..., Nama", atau salinan kolom Excel).
 */
export function parseManualRecipientsText(raw: string): ImportedWaRecipient[] {
  const lines = String(raw || '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean);

  const map = new Map<string, ImportedWaRecipient>();

  const register = (waRaw: string, namaRaw?: string, unit?: string, provinsi?: string, kelompok?: string) => {
    const wa = normalizeWhatsApp(waRaw);
    if (!wa || wa.length < 10 || wa.length > 15) return;
    if (map.has(wa)) return;
    const cleanNama = String(namaRaw || '').trim();
    map.set(wa, {
      wa,
      nama: cleanNama && cleanNama !== wa ? cleanNama : wa,
      unit: String(unit || '').trim(),
      provinsi: String(provinsi || '').trim(),
      kelompok: String(kelompok || '').trim(),
      keterangan: 'Impor Manual',
    });
  };

  for (const line of lines) {
    // Cek jika 1 baris berisi beberapa nomor dipisah koma tanpa nama (contoh: "0812..., 0813..., 0852...")
    const commaTokens = line.split(/[,;]+/).map((t) => t.trim()).filter(Boolean);
    const allLookLikePhones =
      commaTokens.length > 1 &&
      commaTokens.every((t) => {
        const digits = t.replace(/\D+/g, '');
        return digits.length >= 10 && digits.length <= 15 && !/[a-zA-Z]{2,}/.test(t);
      });
    if (allLookLikePhones) {
      commaTokens.forEach((tok) => register(tok));
      continue;
    }

    // Cek pemisah tab / pipa / titik-koma / koma / strip
    const parts = line.includes('\t')
      ? line.split('\t').map((p) => p.trim())
      : line.includes('|')
        ? line.split('|').map((p) => p.trim())
        : line.includes(';')
          ? line.split(';').map((p) => p.trim())
          : line.includes(',')
            ? line.split(',').map((p) => p.trim())
            : line.split(/\s+[-–—]\s+/).map((p) => p.trim());

    if (parts.length >= 2) {
      // Cari kolom mana yang merupakan nomor WA
      let phoneIdx = -1;
      for (let i = 0; i < parts.length; i++) {
        const norm = normalizeWhatsApp(parts[i]);
        if (norm.length >= 10 && norm.length <= 15 && !/[a-zA-Z]{3,}/.test(parts[i])) {
          phoneIdx = i;
          break;
        }
      }
      if (phoneIdx !== -1) {
        const otherParts = parts.filter((_, idx) => idx !== phoneIdx);
        register(parts[phoneIdx], otherParts[0] || '', otherParts[1] || '', otherParts[2] || '', otherParts[3] || '');
        continue;
      }
    }

    // Fallback: cari pola nomor HP di dalam baris
    const match = line.match(/(?:\+?62|0)?8\d[\d\s\-().]{7,16}/);
    if (match) {
      const waRaw = match[0];
      const namaPart = line.replace(waRaw, '').replace(/^[\s\-–—,:;|]+|[\s\-–—,:;|]+$/g, '').trim();
      register(waRaw, namaPart);
    }
  }

  return Array.from(map.values());
}

/**
 * Unduh template Excel (.xlsx) untuk impor penerima Broadcast atau peserta Grup WA.
 */
export function downloadWaRecipientsExcelTemplate(kind: 'broadcast' | 'group'): void {
  const rows =
    kind === 'broadcast'
      ? [
          {
            Nama: 'Ustadz Ahmad Fauzi',
            Nomor_WA: '6281234567890',
            Unit: 'DPD Makassar',
            Provinsi: 'Sulawesi Selatan',
            Kelompok: 'Kelompok 1',
            Keterangan: 'Contoh baris 1 (hapus/ganti dengan data asli)',
          },
          {
            Nama: 'Ustadzah Fatimah Azzahra',
            Nomor_WA: '085298765432',
            Unit: 'MWC Gowa',
            Provinsi: 'Sulawesi Selatan',
            Kelompok: 'Kelompok 2',
            Keterangan: 'Format 08... otomatis diubah ke 628...',
          },
        ]
      : [
          {
            Nama: 'Ustadz Ahmad Fauzi',
            Nomor_WA: '6281234567890',
            Keterangan: 'Koordinator Wilayah',
          },
          {
            Nama: 'Ustadzah Fatimah Azzahra',
            Nomor_WA: '085298765432',
            Keterangan: 'Peserta Grup',
          },
        ];

  const ws = XLSX.utils.json_to_sheet(rows);
  ws['!cols'] =
    kind === 'broadcast'
      ? [{ wch: 28 }, { wch: 18 }, { wch: 22 }, { wch: 20 }, { wch: 18 }, { wch: 36 }]
      : [{ wch: 28 }, { wch: 18 }, { wch: 28 }];

  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, kind === 'broadcast' ? 'Penerima_Broadcast' : 'Peserta_Grup');
  XLSX.writeFile(
    wb,
    kind === 'broadcast'
      ? 'Template_Penerima_Broadcast_WA_SAPADAI.xlsx'
      : 'Template_Peserta_Grup_WA_SAPADAI.xlsx'
  );
}

/**
 * Parse file Excel (.xlsx / .xls / .csv) menjadi daftar penerima valid ternormalisasi.
 */
export async function parseWaRecipientsExcelFile(file: File): Promise<{
  items: ImportedWaRecipient[];
  skipped: number;
  error?: string;
}> {
  try {
    const buf = await file.arrayBuffer();
    const wb = XLSX.read(buf, { type: 'array' });
    const firstSheetName = wb.SheetNames[0];
    if (!firstSheetName) {
      return { items: [], skipped: 0, error: 'Sheet Excel tidak ditemukan.' };
    }
    const ws = wb.Sheets[firstSheetName];
    const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(ws, { defval: '' });
    if (!rows || rows.length === 0) {
      return { items: [], skipped: 0, error: 'File Excel kosong atau tidak memiliki baris data.' };
    }

    const pickField = (row: Record<string, unknown>, candidates: string[]): string => {
      const entries = Object.entries(row);
      for (const cand of candidates) {
        const lowerCand = cand.toLowerCase();
        for (const [k, v] of entries) {
          const cleanK = k.trim().toLowerCase().replace(/[\s_.-]+/g, '');
          if (cleanK === lowerCand.replace(/[\s_.-]+/g, '')) {
            return String(v ?? '').trim();
          }
        }
      }
      // Partial match fallback
      for (const cand of candidates) {
        const lowerCand = cand.toLowerCase();
        for (const [k, v] of entries) {
          if (k.trim().toLowerCase().includes(lowerCand)) {
            return String(v ?? '').trim();
          }
        }
      }
      return '';
    };

    const map = new Map<string, ImportedWaRecipient>();
    let skipped = 0;

    for (const row of rows) {
      const rawWa = pickField(row, [
        'nomor_wa',
        'no_wa',
        'whatsapp',
        'wa',
        'nomor',
        'phone',
        'hp',
        'no_hp',
        'telepon',
        'telp',
      ]);
      const wa = normalizeWhatsApp(rawWa);
      if (!wa || wa.length < 10 || wa.length > 15) {
        skipped++;
        continue;
      }
      if (map.has(wa)) continue;
      const nama =
        pickField(row, ['nama_lengkap', 'nama', 'name', 'peserta', 'penerima', 'kontak']) || wa;
      const unit = pickField(row, ['unit', 'unit_penempatan', 'instansi', 'lembaga']);
      const provinsi = pickField(row, ['provinsi', 'wilayah', 'daerah']);
      const kelompok = pickField(row, ['kelompok', 'grup', 'group']);
      const keterangan = pickField(row, ['keterangan', 'catatan', 'jabatan', 'status']) || 'Impor Excel';
      map.set(wa, { wa, nama, unit, provinsi, kelompok, keterangan });
    }

    return { items: Array.from(map.values()), skipped };
  } catch (err) {
    return {
      items: [],
      skipped: 0,
      error: err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.',
    };
  }
}

export function inferWaMediaType(
  mimeType: string,
  fileName: string
): 'image' | 'document' | 'video' | 'audio' {
  const m = String(mimeType || '').toLowerCase();
  const f = String(fileName || '').toLowerCase();
  if (m.startsWith('image/') || /\.(jpg|jpeg|png|gif|webp|bmp)$/i.test(f)) return 'image';
  if (m.startsWith('video/') || /\.(mp4|mov|mkv|webm|3gp)$/i.test(f)) return 'video';
  if (m.startsWith('audio/') || /\.(mp3|ogg|wav|m4a|aac|opus)$/i.test(f)) return 'audio';
  return 'document';
}

export function formatFileSizeBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export function readFileAsWaAttachment(file: File): Promise<WaMediaAttachment> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const base64 = String(reader.result || '');
      const mimeType = file.type || 'application/octet-stream';
      const mediaType = inferWaMediaType(mimeType, file.name);
      resolve({
        fileName: file.name,
        mimeType,
        sizeBytes: file.size,
        mediaType,
        base64,
        localPreviewUrl: mediaType === 'image' ? base64 : undefined,
      });
    };
    reader.onerror = () => reject(new Error('Gagal membaca berkas dari perangkat.'));
    reader.readAsDataURL(file);
  });
}

export function formatDurationId(totalSec: number): string {
  const sec = Math.max(0, Math.round(totalSec));
  if (sec < 60) return `${sec} detik`;
  const mins = Math.floor(sec / 60);
  const remSec = sec % 60;
  if (mins < 60) {
    return remSec > 0 ? `${mins} menit ${remSec} detik` : `${mins} menit`;
  }
  const hrs = Math.floor(mins / 60);
  const remMin = mins % 60;
  return remMin > 0 ? `${hrs} jam ${remMin} menit` : `${hrs} jam`;
}

export interface BatchScheduleEstimate {
  totalTargets: number;
  totalBatches: number;
  avgDurationSec: number;
  minDurationSec: number;
  maxDurationSec: number;
  durationLabel: string;
  startTimeLabel: string;
  estimatedEndLabel: string;
  estimatedEndMaxLabel: string;
  batchMilestones: {
    batchNo: number;
    fromIndex: number;
    toIndex: number;
    count: number;
    startLabel: string;
    endLabel: string;
  }[];
}

export function estimateBatchSchedule(params: {
  totalTargets: number;
  batchSize: number;
  minDelaySec: number;
  maxDelaySec: number;
  batchPauseSec: number;
  startTimeMs?: number;
  /** true = setiap pesan dalam batch ada delay (broadcast), false = kirim 1 batch sekaligus lalu jeda antar batch (tambah grup) */
  delayPerItem?: boolean;
}): BatchScheduleEstimate {
  const totalTargets = Math.max(0, Math.floor(params.totalTargets));
  const batchSize = Math.max(1, Math.floor(params.batchSize || 1));
  const minD = Math.max(1, Number(params.minDelaySec) || 1);
  const maxD = Math.max(minD, Number(params.maxDelaySec) || minD);
  const avgD = (minD + maxD) / 2;
  const batchPause = Math.max(0, Number(params.batchPauseSec) || 0);
  const startMs = params.startTimeMs || Date.now();
  const delayPerItem = params.delayPerItem !== false;

  const fmtClock = (ms: number) =>
    new Date(ms).toLocaleTimeString('id-ID', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });

  if (totalTargets === 0) {
    const nowLbl = fmtClock(startMs);
    return {
      totalTargets: 0,
      totalBatches: 0,
      avgDurationSec: 0,
      minDurationSec: 0,
      maxDurationSec: 0,
      durationLabel: '0 detik',
      startTimeLabel: nowLbl,
      estimatedEndLabel: nowLbl,
      estimatedEndMaxLabel: nowLbl,
      batchMilestones: [],
    };
  }

  const totalBatches = Math.ceil(totalTargets / batchSize);
  const batchPausesCount = Math.max(0, totalBatches - 1);

  let minSec = 0;
  let avgSec = 0;
  let maxSec = 0;

  if (delayPerItem) {
    // Setiap pesan ~1.5 detik eksekusi API + jeda antar pesan di dalam batch + jeda antar batch
    const inBatchGaps = Math.max(0, totalTargets - 1 - batchPausesCount);
    const apiOverhead = totalTargets * 1.5;
    minSec = apiOverhead + inBatchGaps * minD + batchPausesCount * batchPause;
    avgSec = apiOverhead + inBatchGaps * avgD + batchPausesCount * batchPause;
    maxSec = apiOverhead + inBatchGaps * maxD + batchPausesCount * batchPause;
  } else {
    // Group add: 1 batch request (~2 detik) + jeda antar batch
    const apiOverhead = totalBatches * 2;
    minSec = apiOverhead + batchPausesCount * (batchPause > 0 ? batchPause : minD);
    avgSec = apiOverhead + batchPausesCount * (batchPause > 0 ? batchPause : avgD);
    maxSec = apiOverhead + batchPausesCount * (batchPause > 0 ? batchPause : maxD);
  }

  // Hitung timeline per batch (maksimal 12 baris milestone agar ringkas)
  const batchMilestones: BatchScheduleEstimate['batchMilestones'] = [];
  let cursorMs = startMs;
  for (let b = 0; b < totalBatches; b++) {
    const fromIdx = b * batchSize + 1;
    const toIdx = Math.min(totalTargets, (b + 1) * batchSize);
    const count = toIdx - fromIdx + 1;
    const bStart = cursorMs;
    const bExecSec = delayPerItem
      ? count * 1.5 + Math.max(0, count - 1) * avgD
      : 2;
    const bEnd = bStart + Math.round(bExecSec * 1000);
    if (b < 8 || b === totalBatches - 1) {
      batchMilestones.push({
        batchNo: b + 1,
        fromIndex: fromIdx,
        toIndex: toIdx,
        count,
        startLabel: fmtClock(bStart),
        endLabel: fmtClock(bEnd),
      });
    }
    cursorMs = bEnd + Math.round((delayPerItem ? batchPause : (batchPause > 0 ? batchPause : avgD)) * 1000);
  }

  return {
    totalTargets,
    totalBatches,
    avgDurationSec: Math.round(avgSec),
    minDurationSec: Math.round(minSec),
    maxDurationSec: Math.round(maxSec),
    durationLabel: formatDurationId(avgSec),
    startTimeLabel: fmtClock(startMs),
    estimatedEndLabel: fmtClock(startMs + Math.round(avgSec * 1000)),
    estimatedEndMaxLabel: fmtClock(startMs + Math.round(maxSec * 1000)),
    batchMilestones,
  };
}
