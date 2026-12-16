import type {
  KelompokDai,
  UserAccount,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaLiveGroupParticipant,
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
  { token: '{sapaan}', label: 'Ustadz/Ustadzah', group: 'identitas' },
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

  return {
    nama: canonicalNama,
    namaGelar,
    sapaan: user.gender === 'P' ? 'Ustadzah' : 'Ustadz',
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
  const tanggalHariIni = now.toLocaleDateString('id-ID', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  });
  const bulanIni = now.toLocaleDateString('id-ID', {
    month: 'long',
    year: 'numeric',
  });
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
    .replace(/\{sapaan\}/gi, data.sapaan || 'Ustadz/Ustadzah')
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
