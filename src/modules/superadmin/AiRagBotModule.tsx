import React, { useMemo, useRef, useState } from 'react';
import {
  BookOpen,
  Bot,
  FileText,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  getNowWitaString,
  runRagBotQuery,
} from '../../services/superAdminService';
import { SmartLoader } from '../../components/SmartLoader';
import { SmoothTabPanel } from '../../components/SmoothTransition';
import type {
  BotChatLog,
  RagDocument,
  RagSourceType,
  SuperAdminSuiteState,
} from '../../types/sapadai';

interface AiRagBotModuleProps {
  suite: SuperAdminSuiteState;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onToast: (msg: string) => void;
}

interface TestChatMessage {
  id: string;
  sender: 'user' | 'bot';
  text: string;
  timestamp: string;
  citations?: string[];
  matchedChunks?: number;
  responseMs?: number;
  usedCache?: boolean;
  usedSmallTalk?: boolean;
  status?: BotChatLog['status'];
}

const SOURCE_TYPES: RagSourceType[] = [
  'PDF',
  'DOCX',
  'XLSX',
  'TXT',
  'Google Sheets',
  'Google Docs',
  'Google Slides',
  'Web URL',
];

const QUICK_TEST_PROMPTS = [
  'Kapan batas waktu pengiriman laporan kinerja bulanan?',
  'Bagaimana jadwal dan mekanisme pencairan kafalah?',
  'Apa syarat pengajuan cuti tahunan atau izin mendadak?',
  'Assalamualaikum, apakah bot SAPADAI aktif?',
  'Bagaimana aturan foto dokumentasi dan keamanan data daiyah?',
];

function splitIntoChunks(rawText: string, maxLen = 1050): string[] {
  const normalized = rawText.replace(/\r\n/g, '\n').trim();
  if (!normalized) return [];
  const paragraphs = normalized
    .split(/\n{2,}/)
    .map((p) => p.replace(/\s+/g, ' ').trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let buffer = '';

  for (const para of paragraphs) {
    if (para.length > maxLen) {
      if (buffer) {
        chunks.push(buffer.trim());
        buffer = '';
      }
      for (let i = 0; i < para.length; i += maxLen) {
        chunks.push(para.slice(i, i + maxLen).trim());
      }
      continue;
    }
    if ((buffer + ' ' + para).trim().length > maxLen) {
      if (buffer) chunks.push(buffer.trim());
      buffer = para;
    } else {
      buffer = buffer ? `${buffer} ${para}` : para;
    }
  }
  if (buffer.trim()) chunks.push(buffer.trim());
  return chunks;
}

export const AiRagBotModule: React.FC<AiRagBotModuleProps> = ({
  suite,
  onUpdateSuite,
  onToast,
}) => {
  const [subTab, setSubTab] = useState<'docs' | 'test'>('docs');

  // Add Document State
  const [citationTitle, setCitationTitle] = useState('');
  const [sourceType, setSourceType] = useState<RagSourceType>('PDF');
  const [sourceUrl, setSourceUrl] = useState('');
  const [rawContent, setRawContent] = useState('');
  const [expandedDocId, setExpandedDocId] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Test Bot Chat State
  const [messages, setMessages] = useState<TestChatMessage[]>([
    {
      id: 'WELCOME-1',
      sender: 'bot',
      text: 'Assalamualaikum. Panel Uji Bot siap digunakan. Simulasi di sini menjalankan mesin Small-Talk 0-Token, Answer Cache, Follow-up Memory, dan pencarian dokumen RAG aktif tanpa mengirim pesan WhatsApp sungguhan.',
      timestamp: getNowWitaString(),
      usedSmallTalk: true,
    },
  ]);
  const [questionInput, setQuestionInput] = useState('');
  const [testing, setTesting] = useState(false);

  const stats = useMemo(() => {
    const activeDocs = suite.ragDocuments.filter((d) => d.status === 'ACTIVE');
    const totalChunks = activeDocs.reduce((acc, d) => acc + d.chunks.length, 0);
    return {
      totalDocs: suite.ragDocuments.length,
      activeDocs: activeDocs.length,
      totalChunks,
    };
  }, [suite.ragDocuments]);

  const handleImportTextFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const text = await file.text();
      if (!citationTitle) {
        setCitationTitle(file.name.replace(/\.[^.]+$/, ''));
      }
      setRawContent(text.slice(0, 24000));
      onToast(`Isi file "${file.name}" dimuat untuk diindeks ke RAG.`);
    } catch {
      onToast('Gagal membaca berkas teks. Salin isi dokumen langsung ke kotak teks.');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddDocument = (e: React.FormEvent) => {
    e.preventDefault();
    if (!citationTitle.trim()) {
      onToast('Judul sitasi dokumen wajib diisi.');
      return;
    }
    const chunks = splitIntoChunks(rawContent);
    if (chunks.length === 0) {
      onToast('Isi ringkasan / ekstrak teks dokumen minimal 1 paragraf agar bisa dicari AI.');
      return;
    }

    const nextDoc: RagDocument = {
      id: `RAG-${Date.now().toString().slice(-5)}`,
      citationTitle: citationTitle.trim(),
      sourceType,
      sourceUrl: sourceUrl.trim() || 'https://drive.google.com',
      status: 'ACTIVE',
      chunkCount: chunks.length,
      chunks,
      updatedAt: getNowWitaString(),
    };

    onUpdateSuite((prev) => ({
      ...prev,
      ragDocuments: [nextDoc, ...prev.ragDocuments],
    }));

    setCitationTitle('');
    setSourceUrl('');
    setRawContent('');
    onToast(`Dokumen "${nextDoc.citationTitle}" ditambahkan (${chunks.length} chunk terindeks).`);
  };

  const handleToggleDocStatus = (docId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      ragDocuments: prev.ragDocuments.map((d) =>
        d.id === docId
          ? {
              ...d,
              status: d.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE',
              updatedAt: getNowWitaString(),
            }
          : d
      ),
    }));
    onToast('Status keaktifan dokumen RAG diperbarui (cache otomatis disesuaikan).');
  };

  const handleReindexDoc = (docId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      ragDocuments: prev.ragDocuments.map((d) => {
        if (d.id !== docId) return d;
        const rebuilt = splitIntoChunks(d.chunks.join('\n\n'));
        return {
          ...d,
          chunks: rebuilt.length > 0 ? rebuilt : d.chunks,
          chunkCount: rebuilt.length > 0 ? rebuilt.length : d.chunks.length,
          updatedAt: getNowWitaString(),
        };
      }),
    }));
    onToast('Dokumen berhasil di-reindex ulang.');
  };

  const handleDeleteDoc = (docId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      ragDocuments: prev.ragDocuments.filter((d) => d.id !== docId),
    }));
    onToast('Dokumen dihapus dari basis pengetahuan RAG.');
  };

  const handleSendTest = async (promptOverride?: string) => {
    const q = (promptOverride ?? questionInput).trim();
    if (!q || testing) return;

    const nowWita = getNowWitaString();
    const lastUserMsg = [...messages].reverse().find((m) => m.sender === 'user');
    const followUpContext = lastUserMsg?.text;

    setMessages((prev) => [
      ...prev,
      { id: `U-${Date.now()}`, sender: 'user', text: q, timestamp: nowWita },
    ]);
    setQuestionInput('');
    setTesting(true);

    const res = await runRagBotQuery(q, suite, followUpContext);

    const botMsg: TestChatMessage = {
      id: `B-${Date.now()}`,
      sender: 'bot',
      text: res.answer,
      timestamp: getNowWitaString(),
      citations: res.citations,
      matchedChunks: res.matchedChunks,
      responseMs: res.responseMs,
      usedCache: res.usedCache,
      usedSmallTalk: res.usedSmallTalk,
      status: res.status,
    };

    setMessages((prev) => [...prev, botMsg]);
    setTesting(false);

    // Record test log & update quota metrics when Gemini tokens are consumed
    const consumedAiTokens = !res.usedSmallTalk && !res.usedCache && res.status !== 'QUOTA_EXHAUSTED';
    const estIn = consumedAiTokens ? Math.max(220, q.length * 4 + res.matchedChunks * 260) : 0;
    const estOut = consumedAiTokens ? Math.max(90, Math.round(res.answer.length * 0.45)) : 0;

    const newLog: BotChatLog = {
      logId: `LOG-${Date.now().toString().slice(-6)}`,
      timestampWita: getNowWitaString(),
      chatType: 'web_test',
      senderId: 'SDI140420260100',
      senderName: 'Super Admin (Uji Web)',
      groupId: '-',
      groupName: 'Simulasi Panel Uji Bot',
      question: q,
      answer: res.answer,
      citations: res.citations,
      status: res.status,
      responseMs: res.responseMs,
      matchedChunks: res.matchedChunks,
      usedCache: res.usedCache,
      usedSmallTalk: res.usedSmallTalk,
    };

    onUpdateSuite((prev) => {
      const nextQuota = consumedAiTokens
        ? {
            ...prev.quotaToday,
            requestsTotal: prev.quotaToday.requestsTotal + 1,
            requestsSuccess:
              res.status === 'TEST_OK'
                ? prev.quotaToday.requestsSuccess + 1
                : prev.quotaToday.requestsSuccess,
            inputTokens: prev.quotaToday.inputTokens + estIn,
            outputTokens: prev.quotaToday.outputTokens + estOut,
            totalTokens: prev.quotaToday.totalTokens + estIn + estOut,
            lastUpdatedWita: getNowWitaString(),
          }
        : prev.quotaToday;

      // Increment usageToday on highest-priority READY key
      let keyUpdated = false;
      const nextKeys = consumedAiTokens
        ? prev.apiKeys.map((k) => {
            if (!keyUpdated && k.status === 'ACTIVE' && k.healthState === 'READY') {
              keyUpdated = true;
              return {
                ...k,
                usageToday: k.usageToday + 1,
                totalRequests: k.totalRequests + 1,
                lastUsedWita: getNowWitaString(),
              };
            }
            return k;
          })
        : prev.apiKeys;

      return {
        ...prev,
        quotaToday: nextQuota,
        apiKeys: nextKeys,
        chatLogs: [newLog, ...prev.chatLogs].slice(0, 200),
      };
    });
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            AI RAG Dokumen &amp; Uji Bot Simulasi
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Kelola basis pengetahuan resmi SAPADAI untuk jawaban berbasis sitasi dokumen, serta uji respons bot secara aman tanpa mengirim pesan WhatsApp.
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <button
            type="button"
            onClick={() => setSubTab('docs')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: subTab === 'docs' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <BookOpen className="h-3.5 w-3.5" />
            <span>Dokumen RAG ({stats.activeDocs}/{stats.totalDocs})</span>
          </button>
          <button
            type="button"
            onClick={() => setSubTab('test')}
            className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer"
            style={{
              backgroundColor: subTab === 'test' ? 'var(--bg-surface)' : 'transparent',
              color: 'var(--text-primary)',
            }}
          >
            <Bot className="h-3.5 w-3.5" />
            <span>Uji Bot (Simulasi Web)</span>
          </button>
        </div>
      </div>

      {/* KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-4">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Dokumen RAG Aktif
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {stats.activeDocs} <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>/ {stats.totalDocs}</span>
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Multi-format PDF, Docs, Sheets, URL
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Total Chunk Terindeks
          </div>
          <div className="mt-1 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {stats.totalChunks}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            ~900–1200 karakter per potongan
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Optimasi Hemat Kuota
          </div>
          <div className="mt-1 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            {suite.gateway.smalltalkEnabled ? 'Small-Talk 0-Token Aktif' : 'Small-Talk Nonaktif'}
          </div>
          <div className="mt-1 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Cache Jawaban: {suite.gateway.answerCacheEnabled ? 'Aktif' : 'Nonaktif'} · Memori: {suite.gateway.followupMemoryEnabled ? 'Aktif' : 'Nonaktif'}
          </div>
        </div>

        <div className="surface-card p-4">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Model AI Aktif
          </div>
          <div className="mt-1 text-sm font-bold font-mono-code truncate" style={{ color: 'var(--text-primary)' }}>
            {suite.gateway.geminiPrimaryModel}
          </div>
          <div className="mt-1 text-[11px] font-mono-code truncate" style={{ color: 'var(--text-secondary)' }}>
            Fallback: {suite.gateway.geminiFallbackModel}
          </div>
        </div>
      </div>

      <SmoothTabPanel tabKey={subTab}>
      {subTab === 'docs' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Add RAG Document Form */}
          <form onSubmit={handleAddDocument} className="surface-card p-5 lg:col-span-5 space-y-4 text-xs">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Tambah Sumber Pengetahuan Baru
              </h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
              >
                <Upload className="h-3.5 w-3.5" />
                <span>Muat .TXT/.CSV</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".txt,.md,.csv"
                className="hidden"
                onChange={handleImportTextFile}
              />
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Judul Sitasi (Ditampilkan di Referensi Bot)
              </label>
              <input
                type="text"
                required
                value={citationTitle}
                onChange={(e) => setCitationTitle(e.target.value)}
                placeholder="Contoh: Juknis Penilaian Kinerja Dai 2026"
                className="w-full rounded-xl border px-3 py-2.5"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Jenis Sumber
                </label>
                <select
                  value={sourceType}
                  onChange={(e) => setSourceType(e.target.value as RagSourceType)}
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {SOURCE_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Tautan Drive / URL Sumber
                </label>
                <input
                  type="url"
                  value={sourceUrl}
                  onChange={(e) => setSourceUrl(e.target.value)}
                  placeholder="https://drive.google.com/..."
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    borderColor: 'var(--border-subtle)',
                    color: 'var(--text-primary)',
                  }}
                />
              </div>
            </div>

            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Konten / Ekstrak Teks Dokumen (Pisahkan Paragraf dengan Baris Kosong)
              </label>
              <textarea
                rows={7}
                required
                value={rawContent}
                onChange={(e) => setRawContent(e.target.value)}
                placeholder="Tempelkan isi pedoman, SOP, atau aturan resmi SAPADAI. Sistem akan otomatis memotong teks menjadi chunk ~1000 karakter untuk pencarian RAG."
                className="w-full rounded-xl border px-3 py-2.5 leading-relaxed"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>

            <button
              type="submit"
              className="btn-primary w-full inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
            >
              <Plus className="h-4 w-4" />
              <span>Indeks ke Basis Pengetahuan RAG</span>
            </button>
          </form>

          {/* Existing RAG Documents List */}
          <div className="surface-card p-5 lg:col-span-7 space-y-4">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Daftar Dokumen Terindeks ({suite.ragDocuments.length})
              </h2>
              <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                AI dilarang mengarang di luar dokumen aktif
              </span>
            </div>

            <div className="space-y-3">
              {suite.ragDocuments.map((doc) => {
                const isExpanded = expandedDocId === doc.id;
                const isActive = doc.status === 'ACTIVE';
                return (
                  <div
                    key={doc.id}
                    className="rounded-xl border p-4 space-y-2.5"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-surface-muted)',
                      opacity: isActive ? 1 : 0.72,
                    }}
                  >
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2">
                          <FileText className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                          <h3 className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                            {doc.citationTitle}
                          </h3>
                        </div>
                        <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {doc.id} · {doc.sourceType} ·{' '}
                          <span className="tabular-nums font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            {doc.chunks.length} chunk
                          </span>{' '}
                          ·{' '}
                          <span
                            className="font-bold"
                            style={{ color: isActive ? 'var(--status-success)' : 'var(--text-muted)' }}
                          >
                            {isActive ? 'Aktif' : 'Nonaktif'}
                          </span>{' '}
                          · Diperbarui {doc.updatedAt}
                        </p>
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setExpandedDocId(isExpanded ? null : doc.id)}
                          className="btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          {isExpanded ? 'Tutup Isi' : 'Lihat Chunk'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleToggleDocStatus(doc.id)}
                          className="btn-secondary rounded-lg px-2.5 py-1.5 text-[11px] font-semibold cursor-pointer"
                        >
                          {isActive ? 'Nonaktifkan' : 'Aktifkan'}
                        </button>
                        <button
                          type="button"
                          onClick={() => handleReindexDoc(doc.id)}
                          title="Re-index ulang dokumen"
                          className="btn-secondary inline-flex h-7 w-7 items-center justify-center rounded-lg cursor-pointer"
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDeleteDoc(doc.id)}
                          title="Hapus dokumen"
                          className="inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
                          style={{
                            borderColor: 'var(--border-subtle)',
                            color: 'var(--status-danger)',
                          }}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div
                        className="pt-2.5 border-t space-y-2 text-xs"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {doc.chunks.map((chunk, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg p-2.5 leading-relaxed"
                            style={{
                              backgroundColor: 'var(--bg-surface)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            <span
                              className="font-mono-code text-[10px] font-bold mr-2"
                              style={{ color: 'var(--accent-primary)' }}
                            >
                              [Chunk #{idx + 1}]
                            </span>
                            {chunk}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}

              {suite.ragDocuments.length === 0 && (
                <div className="py-10 text-center text-xs" style={{ color: 'var(--text-muted)' }}>
                  Belum ada dokumen RAG. Tambahkan pedoman di formulir sebelah kiri agar bot dapat menjawab secara akurat.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {subTab === 'test' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
          {/* Chat Window */}
          <div className="surface-card lg:col-span-8 flex flex-col h-[540px] overflow-hidden">
            <div
              className="px-5 py-3.5 border-b flex items-center justify-between gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                  Simulasi Percakapan Bot SAPADAI (Jalur Web Test)
                </span>
              </div>
              <button
                type="button"
                onClick={() =>
                  setMessages([
                    {
                      id: `CLR-${Date.now()}`,
                      sender: 'bot',
                      text: 'Riwayat simulasi dibersihkan. Silakan ajukan pertanyaan baru untuk menguji akurasi dokumen RAG.',
                      timestamp: getNowWitaString(),
                      usedSmallTalk: true,
                    },
                  ])
                }
                className="text-[11px] font-semibold cursor-pointer hover:underline"
                style={{ color: 'var(--text-muted)' }}
              >
                Bersihkan Chat
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 space-y-4">
              {messages.map((m) => (
                <div
                  key={m.id}
                  className={`flex ${m.sender === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className="max-w-[85%] rounded-2xl px-4 py-3 text-xs leading-relaxed whitespace-pre-wrap"
                    style={
                      m.sender === 'user'
                        ? {
                            backgroundColor: 'var(--accent-primary)',
                            color: 'var(--accent-on-primary)',
                          }
                        : {
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--text-primary)',
                            border: '1px solid var(--border-subtle)',
                          }
                    }
                  >
                    <div>{m.text}</div>
                    <div
                      className="mt-2 pt-1.5 border-t text-[10px] tabular-nums flex flex-wrap items-center gap-x-2 gap-y-0.5"
                      style={{
                        borderColor:
                          m.sender === 'user'
                            ? 'rgba(255,255,255,0.18)'
                            : 'var(--border-subtle)',
                        color:
                          m.sender === 'user'
                            ? 'rgba(255,255,255,0.82)'
                            : 'var(--text-muted)',
                      }}
                    >
                      <span>{m.timestamp}</span>
                      {m.sender === 'bot' && m.responseMs !== undefined && (
                        <>
                          <span>·</span>
                          <span>{m.responseMs} ms</span>
                        </>
                      )}
                      {m.sender === 'bot' && m.usedSmallTalk && (
                        <>
                          <span>·</span>
                          <span>Small-Talk (0 Token)</span>
                        </>
                      )}
                      {m.sender === 'bot' && m.usedCache && (
                        <>
                          <span>·</span>
                          <span>Cache Hit (0 Token)</span>
                        </>
                      )}
                      {m.sender === 'bot' && !m.usedSmallTalk && !m.usedCache && m.matchedChunks !== undefined && (
                        <>
                          <span>·</span>
                          <span>{m.matchedChunks} chunk cocok</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              ))}
              {testing && (
                <div className="py-1">
                  <SmartLoader
                    userId="SDI140420260100"
                    context="ai"
                    stepSeed={messages.length}
                    size="sm"
                    label="Mencocokkan dokumen RAG dan menyusun jawaban..."
                  />
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleSendTest();
              }}
              className="p-3.5 border-t flex items-center gap-2"
              style={{ borderColor: 'var(--border-subtle)' }}
            >
              <input
                type="text"
                value={questionInput}
                onChange={(e) => setQuestionInput(e.target.value)}
                placeholder="Ketik pertanyaan pengujian (mis. batas kirim laporan, jadwal kafalah, syarat cuti)..."
                className="flex-1 rounded-xl border px-3.5 py-2.5 text-xs"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
              <button
                type="submit"
                disabled={testing || !questionInput.trim()}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-50"
              >
                <Send className="h-3.5 w-3.5" />
                <span>Uji</span>
              </button>
            </form>
          </div>

          {/* Quick Prompt Triggers & Engine Notes */}
          <div className="surface-card p-5 lg:col-span-4 space-y-4">
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Skenario Uji Cepat
            </h2>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              Klik contoh pertanyaan di bawah untuk menguji alur Small-Talk 0-Token, pencarian RAG + sitasi sumber, dan cache jawaban. Setiap uji otomatis tercatat di tab Riwayat Log Bot.
            </p>
            <div className="space-y-2">
              {QUICK_TEST_PROMPTS.map((p) => (
                <button
                  key={p}
                  type="button"
                  disabled={testing}
                  onClick={() => handleSendTest(p)}
                  className="w-full text-left rounded-xl border px-3.5 py-2.5 text-xs font-medium transition-colors hover:opacity-90 cursor-pointer"
                  style={{
                    borderColor: 'var(--border-subtle)',
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {p}
                </button>
              ))}
            </div>

            <div
              className="rounded-xl p-3.5 text-[11px] leading-relaxed border"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--text-secondary)',
              }}
            >
              <strong style={{ color: 'var(--text-primary)' }}>Kepatuhan Anti-Halusinasi:</strong> Jika pertanyaan di luar cakupan dokumen aktif, bot tidak akan mengarang jawaban dan akan membalas pesan fallback resmi yang dikonfigurasi pada menu Gateway, Bot &amp; Code.gs.
            </div>
          </div>
        </div>
      )}
      </SmoothTabPanel>
    </div>
  );
};
