import * as XLSX from 'xlsx';
import { INITIAL_SUPERADMIN_SUITE } from '../data/mockData';
import type {
  BotChatLog,
  NumberCheckEntry,
  RagDocument,
  SuperAdminSuiteState,
  UserAccount,
  WaGroupInfo,
  WaGroupParticipant,
} from '../types/sapadai';
import { normalizeWhatsApp } from '../utils/formatters';
import { apiService } from './apiService';

const SUITE_STORAGE_KEY = 'sapadai_superadmin_suite_v1';
const ANSWER_CACHE = new Map<string, { answer: string; citations: string[]; matchedChunks: number }>();

function cloneSuite(): SuperAdminSuiteState {
  return JSON.parse(JSON.stringify(INITIAL_SUPERADMIN_SUITE));
}

export function getNowWitaString(): string {
  const now = new Date();
  const formatted = new Intl.DateTimeFormat('sv-SE', {
    timeZone: 'Asia/Makassar',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
  return `${formatted} WITA`;
}

/**
 * Extracts Indonesian phone numbers (and optional names) from free text / paste lines.
 */
export function extractPhonesFromText(
  rawText: string,
  source: NumberCheckEntry['source'] = 'Manual'
): NumberCheckEntry[] {
  const lines = rawText.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  const seen = new Set<string>();
  const results: NumberCheckEntry[] = [];

  for (const line of lines) {
    const matches = line.match(/(?:\+?62|0)8[\d\s\-().]{7,14}/g);
    if (!matches) continue;
    for (const m of matches) {
      const phone = normalizeWhatsApp(m);
      if (phone.length < 10 || phone.length > 15 || seen.has(phone)) continue;
      seen.add(phone);
      const possibleName = line
        .replace(m, '')
        .replace(/[,;|\t\-:]+/g, ' ')
        .trim();
      results.push({
        id: `CHK-${phone}-${Date.now().toString().slice(-3)}`,
        name: possibleName || `Kontak ${phone.slice(-4)}`,
        phone,
        source,
        status: 'Menunggu',
      });
    }
  }
  return results;
}

/**
 * Parses an uploaded Excel (.xlsx) or CSV file dynamically by header name (case-insensitive).
 */
export async function parseContactsFromSpreadsheet(
  file: File
): Promise<NumberCheckEntry[]> {
  const buffer = await file.arrayBuffer();
  const wb = XLSX.read(buffer, { type: 'array' });
  const firstSheet = wb.Sheets[wb.SheetNames[0]];
  const rows = XLSX.utils.sheet_to_json<Record<string, unknown>>(firstSheet, { defval: '' });

  const seen = new Set<string>();
  const entries: NumberCheckEntry[] = [];

  for (const row of rows) {
    const keys = Object.keys(row);
    const phoneKey = keys.find((k) =>
      /(nomor|no\s*wa|wa|whatsapp|hp|phone|telepon|telp)/i.test(k)
    );
    const nameKey = keys.find((k) => /(nama|name|peserta|dai|kontak)/i.test(k));

    let rawPhone = phoneKey ? String(row[phoneKey] ?? '') : '';
    if (!rawPhone) {
      // Fallback: find any cell that looks like an Indonesian number
      for (const k of keys) {
        const val = String(row[k] ?? '');
        if (/(?:\+?62|0)?8\d{8,13}/.test(val.replace(/[\s\-]/g, ''))) {
          rawPhone = val;
          break;
        }
      }
    }

    const phone = normalizeWhatsApp(rawPhone);
    if (phone.length < 10 || phone.length > 15 || seen.has(phone)) continue;
    seen.add(phone);

    const name = nameKey ? String(row[nameKey] ?? '').trim() : '';
    entries.push({
      id: `XLS-${phone}`,
      name: name || `Kontak ${phone.slice(-4)}`,
      phone,
      source: 'Excel/CSV',
      status: 'Menunggu',
    });
  }

  return entries;
}

export function downloadContactsTemplateXlsx(filename = 'template-nomor-wa-sapadai.xlsx') {
  const ws = XLSX.utils.json_to_sheet([
    { Nama: 'Ust. Muhammad Arifuddin', 'Nomor WA': '6282188901101', Catatan: 'Kab. Sigi' },
    { Nama: 'Ustadzah Fathimah Az-Zahra', 'Nomor WA': '6282291005501', Catatan: 'Kota Kendari' },
    { Nama: 'Contoh Format 08 (Otomatis 628)', 'Nomor WA': '081234567890', Catatan: 'Opsional' },
  ]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'DaftarNomorWA');
  XLSX.writeFile(wb, filename);
}

export function exportRowsToXlsx(
  filename: string,
  sheetName: string,
  rows: Record<string, string | number>[]
) {
  const ws = XLSX.utils.json_to_sheet(rows);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName);
  XLSX.writeFile(wb, filename);
}

/**
 * Universal Whatsmeow (PascalCase) + lowercase Wapisender Group Detail parser (Modul 05)
 */
export function parseUniversalWapisenderGroup(
  rawPayload: Record<string, unknown>,
  directoryUsers: UserAccount[]
): WaGroupInfo {
  const unwrapped =
    (rawPayload?.data as Record<string, unknown>)?.group ||
    (rawPayload?.data as Record<string, unknown>)?.info ||
    (rawPayload?.data as Record<string, unknown>)?.data ||
    rawPayload?.group ||
    rawPayload?.info ||
    rawPayload?.data ||
    rawPayload ||
    {};

  const obj = unwrapped as Record<string, unknown>;
  const jid = String(obj.jid || obj.JID || obj.id || '');
  const name = String(obj.name || obj.Name || obj.subject || obj.Subject || 'Grup WhatsApp');
  const topic = String(obj.topic || obj.Topic || obj.description || '');
  const ownerJid = String(obj.owner_jid || obj.OwnerJID || obj.owner || '');
  const inviteLink = String(obj.invite_link || obj.InviteLink || '');

  const rawParticipants = (obj.participants || obj.Participants || []) as Record<string, unknown>[];
  const participants: WaGroupParticipant[] = rawParticipants.map((p) => {
    const rawJid = String(p.jid || p.JID || p.PhoneNumber || p.phone || p.LID || '');
    const phone = normalizeWhatsApp(rawJid.split('@')[0]);
    const dirMatch = directoryUsers.find((u) => u.whatsapp === phone);
    const isSuper = Boolean(p.super_admin || p.IsSuperAdmin || p.admin === 'superadmin');
    const isAdm = Boolean(p.admin || p.IsAdmin);
    return {
      phone,
      jid: rawJid || `${phone}@s.whatsapp.net`,
      displayName:
        dirMatch?.namaLengkap ||
        String(p.display_name || p.DisplayName || p.name || p.pushName || `Anggota ${phone.slice(-4)}`),
      role: isSuper ? 'Pemilik / Super Admin' : isAdm ? 'Admin' : 'Anggota',
    };
  });

  return {
    jid,
    name,
    topic,
    ownerJid,
    inviteLink,
    participants,
    joinRequests: [],
  };
}

/**
 * Local Smart Small-Talk (0-Token) + BM25/Keyword RAG Engine + Answer Cache (Modul 03 & 09)
 * Automatically calls live GAS `testQuery` if GAS mode is active and reachable.
 */
export async function runRagBotQuery(
  question: string,
  suite: SuperAdminSuiteState,
  followUpContext?: string
): Promise<{
  answer: string;
  citations: string[];
  matchedChunks: number;
  responseMs: number;
  usedCache: boolean;
  usedSmallTalk: boolean;
  status: BotChatLog['status'];
}> {
  const start = performance.now();
  const cleanQ = question.trim();
  const lower = cleanQ.toLowerCase();

  // 1. Live GAS Mode Attempt
  const backendCfg = apiService.getConfig();
  if (backendCfg.mode === 'gas' && backendCfg.gasEndpointUrl) {
    try {
      const res = await fetch(backendCfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'testQuery',
          adminToken: backendCfg.apiToken || undefined,
          payload: { question: cleanQ },
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.answer) {
          return {
            answer: String(json.answer),
            citations: Array.isArray(json.citations) ? json.citations : [],
            matchedChunks: Number(json.matchedChunks || 0),
            responseMs: Math.round(performance.now() - start),
            usedCache: Boolean(json.usedCache),
            usedSmallTalk: Boolean(json.usedSmallTalk),
            status: 'TEST_OK',
          };
        }
      }
    } catch {
      // Fallback cleanly to local simulation engine
    }
  }

  // 2. Small-Talk 0-Token Fast Path
  if (
    suite.gateway.smalltalkEnabled &&
    /^(assalamu|salam|halo|hai|selamat pagi|selamat siang|selamat sore|selamat malam|apa kabar|terima kasih|jazakallah|syukron|siapa kamu|apakah.*aktif)/i.test(
      lower
    )
  ) {
    let reply =
      'Wa\'alaikumussalam warahmatullahi wabarakatuh. Alhamdulillah, asisten informasi SAPADAI aktif dan siap membantu pertanyaan seputar laporan kinerja, kafalah, SK penempatan, serta perizinan Dai Utusan Wahdah Islamiyah.';
    if (/terima kasih|jazakallah|syukron/i.test(lower)) {
      reply =
        'Wa iyyakum / sama-sama. Semoga Allah memudahkan amanah dakwah di wilayah penugasan. Silakan bertanya kembali kapan saja.';
    } else if (/siapa kamu/i.test(lower)) {
      reply =
        'Saya asisten informasi berbasis dokumen resmi SAPADAI (Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan Wahdah Islamiyah).';
    }
    return {
      answer: reply,
      citations: [],
      matchedChunks: 0,
      responseMs: Math.max(8, Math.round(performance.now() - start)),
      usedCache: false,
      usedSmallTalk: true,
      status: 'TEST_OK',
    };
  }

  // 3. Check Multi-Key Pool Availability
  const readyKeys = suite.apiKeys.filter(
    (k) => k.status === 'ACTIVE' && k.healthState === 'READY'
  );
  if (readyKeys.length === 0) {
    const resetMsg = suite.gateway.quotaExhaustedMessage.replace('{reset_wita}', '16:00');
    return {
      answer: resetMsg,
      citations: [],
      matchedChunks: 0,
      responseMs: Math.max(15, Math.round(performance.now() - start)),
      usedCache: false,
      usedSmallTalk: false,
      status: 'QUOTA_EXHAUSTED',
    };
  }

  // 4. Answer Cache Check
  const activeDocs = suite.ragDocuments.filter((d) => d.status === 'ACTIVE');
  const docVersionKey = activeDocs.map((d) => `${d.id}:${d.updatedAt}`).join('|');
  const cacheKey = `${lower}::${docVersionKey}`;
  if (suite.gateway.answerCacheEnabled && ANSWER_CACHE.has(cacheKey)) {
    const hit = ANSWER_CACHE.get(cacheKey)!;
    return {
      answer: hit.answer,
      citations: hit.citations,
      matchedChunks: hit.matchedChunks,
      responseMs: Math.max(12, Math.round(performance.now() - start)),
      usedCache: true,
      usedSmallTalk: false,
      status: 'TEST_OK',
    };
  }

  // 5. Keyword / BM25-like Chunk Retrieval over Active RAG Documents
  const queryCombined =
    suite.gateway.followupMemoryEnabled && followUpContext
      ? `${cleanQ} ${followUpContext}`
      : cleanQ;
  const tokens = queryCombined
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length >= 3);

  const scored: { doc: RagDocument; chunk: string; score: number }[] = [];
  for (const doc of activeDocs) {
    const titleLower = doc.citationTitle.toLowerCase();
    for (const chunk of doc.chunks) {
      const chunkLower = chunk.toLowerCase();
      let score = 0;
      for (const tok of tokens) {
        if (chunkLower.includes(tok)) score += 3;
        if (titleLower.includes(tok)) score += 2;
      }
      if (score > 0) scored.push({ doc, chunk, score });
    }
  }

  scored.sort((a, b) => b.score - a.score);
  const top = scored.slice(0, Math.min(3, suite.gateway.adminMaxChunks));

  // Simulate brief AI generation latency
  await new Promise((r) => setTimeout(r, 240));

  if (top.length === 0) {
    return {
      answer: suite.gateway.notFoundMessage,
      citations: [],
      matchedChunks: 0,
      responseMs: Math.round(performance.now() - start),
      usedCache: false,
      usedSmallTalk: false,
      status: 'NOT_FOUND',
    };
  }

  const citations = Array.from(new Set(top.map((t) => t.doc.citationTitle)));
  const synthesized = [
    `Berdasarkan dokumen resmi SAPADAI:`,
    ...top.map((t) => `• ${t.chunk}`),
    '',
    `*Sumber Referensi:*`,
    ...citations.map((c, i) => `${i + 1}. ${c}`),
  ].join('\n');

  if (suite.gateway.answerCacheEnabled) {
    ANSWER_CACHE.set(cacheKey, {
      answer: synthesized,
      citations,
      matchedChunks: top.length,
    });
  }

  return {
    answer: synthesized,
    citations,
    matchedChunks: top.length,
    responseMs: Math.round(performance.now() - start),
    usedCache: false,
    usedSmallTalk: false,
    status: 'TEST_OK',
  };
}

/**
 * Validates a batch of phone numbers via GAS -> Wapisender POST /api/device/validate
 * ALWAYS sending `phones: [...]` array (even for 1 number) to avoid Wapisender HTTP 500!
 */
export async function validatePhoneBatch(
  phones: string[],
  knownActiveSet: Set<string>
): Promise<Record<string, 'Aktif' | 'Tidak Aktif'>> {
  const cfg = apiService.getConfig();
  if (cfg.mode === 'gas' && cfg.gasEndpointUrl) {
    try {
      const res = await fetch(cfg.gasEndpointUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=utf-8' },
        body: JSON.stringify({
          action: 'validatePhones',
          adminToken: cfg.apiToken || undefined,
          payload: { phones }, // ALWAYS array!
        }),
      });
      if (res.ok) {
        const json = await res.json();
        if (json?.ok && json.results) {
          return json.results as Record<string, 'Aktif' | 'Tidak Aktif'>;
        }
      }
    } catch {
      // fallback to local deterministic simulation
    }
  }

  // Deterministic realistic simulation in local mode
  await new Promise((r) => setTimeout(r, 320));
  const out: Record<string, 'Aktif' | 'Tidak Aktif'> = {};
  for (const p of phones) {
    if (knownActiveSet.has(p)) {
      out[p] = 'Aktif';
    } else {
      const lastDigit = Number(p.slice(-1)) || 0;
      out[p] = lastDigit % 5 === 0 ? 'Tidak Aktif' : 'Aktif';
    }
  }
  return out;
}

function sanitizeSuiteForStorage(suite: SuperAdminSuiteState): SuperAdminSuiteState {
  return {
    ...suite,
    gateway: {
      ...suite.gateway,
      wapisenderApiKey: '',
      webhookSecret: '',
    },
  };
}

export const superAdminService = {
  loadSuite(): SuperAdminSuiteState {
    try {
      const raw = localStorage.getItem(SUITE_STORAGE_KEY);
      if (!raw) {
        const init = sanitizeSuiteForStorage(cloneSuite());
        localStorage.setItem(SUITE_STORAGE_KEY, JSON.stringify(init));
        return init;
      }
      const merged = { ...cloneSuite(), ...JSON.parse(raw) } as SuperAdminSuiteState;
      return sanitizeSuiteForStorage(merged);
    } catch {
      return sanitizeSuiteForStorage(cloneSuite());
    }
  },

  saveSuite(next: SuperAdminSuiteState): SuperAdminSuiteState {
    const safe = sanitizeSuiteForStorage(next);
    try {
      localStorage.setItem(SUITE_STORAGE_KEY, JSON.stringify(safe));
    } catch {
      // ignore
    }
    return safe;
  },

  resetSuite(): SuperAdminSuiteState {
    const fresh = sanitizeSuiteForStorage(cloneSuite());
    this.saveSuite(fresh);
    ANSWER_CACHE.clear();
    return fresh;
  },
};
