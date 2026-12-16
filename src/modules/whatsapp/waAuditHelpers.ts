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

export function interpolateWaTemplate(
  template: string,
  data: {
    nama?: string;
    id?: string;
    provinsi?: string;
    kabupaten?: string;
    unit?: string;
    kelompok?: string;
    status?: string;
    linkGrup?: string;
    namaGrup?: string;
  }
): string {
  return String(template || '')
    .replace(/\{nama\}/gi, data.nama || '')
    .replace(/\{id_dai\}/gi, data.id || '')
    .replace(/\{provinsi\}/gi, data.provinsi || '')
    .replace(/\{kabupaten\}/gi, data.kabupaten || '')
    .replace(/\{unit\}/gi, data.unit || '')
    .replace(/\{kelompok\}/gi, data.kelompok || '-')
    .replace(/\{status\}/gi, data.status || '')
    .replace(/\{link_grup\}/gi, data.linkGrup || '')
    .replace(/\{nama_grup\}/gi, data.namaGrup || '');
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
