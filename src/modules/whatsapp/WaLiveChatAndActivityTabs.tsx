import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Activity,
  ArrowDownLeft,
  ArrowUpRight,
  BarChart3,
  Calendar,
  Download,
  Flame,
  Loader2,
  MessageSquare,
  Radio,
  RefreshCw,
  Search,
  Send,
  TrendingDown,
  User,
  Users,
  Webhook,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  KelompokDai,
  UserAccount,
  WaChatLogMessage,
  WaDeviceStatusResponse,
  WaGroupActivityGroupStat,
  WaLiveGroupItem,
  WaSpecialContact,
} from '../../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../../utils/formatters';
import { getCanonicalDaiName } from '../../utils/kinerjaHelpers';
import {
  buildPhoneLookupMaps,
  buildTemplateVarsFromUser,
  buildUserKelompokNamesMap,
  interpolateWaTemplate,
} from './waAuditHelpers';

/* ============================================================================
   TAB: LIVE CHAT (PESAN MASUK, KELUAR, RIWAYAT & BALAS CEPAT)
   ============================================================================ */

interface WaLiveChatTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  deviceStatus: WaDeviceStatusResponse | null;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  specialContacts: WaSpecialContact[];
  onGoToWebhookSetup: () => void;
  onToast: (msg: string) => void;
}

interface ConversationThread {
  chatJid: string;
  chatType: 'private' | 'group';
  displayName: string;
  subtitle: string;
  phone: string;
  matchedUser?: UserAccount;
  matchedSpecial?: WaSpecialContact;
  kelompokNames: string[];
  messages: WaChatLogMessage[];
  lastMessage: WaChatLogMessage;
  inCount: number;
  outCount: number;
  totalChars: number;
}

export const WaLiveChatTab: React.FC<WaLiveChatTabProps> = ({
  actor,
  deviceStatus,
  users,
  kelompokList,
  groups,
  specialContacts,
  onGoToWebhookSetup,
  onToast,
}) => {
  const [messages, setMessages] = useState<WaChatLogMessage[]>([]);
  const [totalLogged, setTotalLogged] = useState(0);
  const [loading, setLoading] = useState(false);
  const [autoRefresh, setAutoRefresh] = useState(false);
  const [lastWebhookAt, setLastWebhookAt] = useState(
    deviceStatus?.gatewayMeta?.lastWebhookAt || ''
  );

  const [chatFilter, setChatFilter] = useState<'all' | 'private' | 'group'>('all');
  const [search, setSearch] = useState('');
  const [selectedJid, setSelectedJid] = useState('');

  const [replyText, setReplyText] = useState('');
  const [sendingReply, setSendingReply] = useState(false);
  const endOfChatRef = useRef<HTMLDivElement | null>(null);

  const { userByPhone, specialByPhone } = useMemo(
    () => buildPhoneLookupMaps(users, specialContacts),
    [users, specialContacts]
  );
  const userKelompokMap = useMemo(() => buildUserKelompokNamesMap(kelompokList), [kelompokList]);
  const groupNameByJid = useMemo(() => {
    const m = new Map<string, string>();
    groups.forEach((g) => m.set(g.jid, g.name));
    return m;
  }, [groups]);

  const fetchChats = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const res = await apiService.waGetLiveChats({ limit: 1000, ...actor });
        if (res.ok) {
          setMessages(res.messages);
          setTotalLogged(res.totalLogged);
          if (res.gatewayMeta?.lastWebhookAt) {
            setLastWebhookAt(res.gatewayMeta.lastWebhookAt);
          }
        } else if (!silent && res.error) {
          onToast(res.error);
        }
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [actor, onToast]
  );

  useEffect(() => {
    void fetchChats(false);
  }, [fetchChats]);

  useEffect(() => {
    if (!autoRefresh) return;
    const t = window.setInterval(() => {
      void fetchChats(true);
    }, 8000);
    return () => window.clearInterval(t);
  }, [autoRefresh, fetchChats]);

  const threads = useMemo<ConversationThread[]>(() => {
    const map = new Map<string, WaChatLogMessage[]>();
    for (const m of messages) {
      if (!m.chatJid) continue;
      const arr = map.get(m.chatJid) || [];
      arr.push(m);
      map.set(m.chatJid, arr);
    }

    const list: ConversationThread[] = [];
    for (const [jid, listMsgs] of map.entries()) {
      listMsgs.sort((a, b) => (a.timestampMs || 0) - (b.timestampMs || 0));
      const last = listMsgs[listMsgs.length - 1];
      const isGroup = last.chatType === 'group' || jid.includes('@g.us');
      const phone = isGroup ? '' : normalizeWhatsApp(jid.split('@')[0] || last.senderPhone);
      const matchedUser = !isGroup && phone ? userByPhone.get(phone) : undefined;
      const matchedSpecial = !isGroup && phone ? specialByPhone.get(phone) : undefined;
      const kelompokNames = matchedUser
        ? userKelompokMap.get(matchedUser.id.toUpperCase()) || []
        : [];

      let displayName = '';
      let subtitle = '';
      if (isGroup) {
        displayName =
          groupNameByJid.get(jid) ||
          listMsgs.find((x) => x.chatName && x.chatName !== jid)?.chatName ||
          jid;
        subtitle = jid;
      } else if (matchedUser) {
        displayName = getCanonicalDaiName(matchedUser);
        subtitle = `${matchedUser.id} · ${phone}${kelompokNames.length ? ` · ${kelompokNames[0]}` : ''}`;
      } else if (matchedSpecial) {
        displayName = matchedSpecial.nama;
        subtitle = `${matchedSpecial.jabatan || 'Orang Khusus'} · ${phone}`;
      } else {
        const candidateName =
          listMsgs.find((x) => x.direction === 'IN' && x.senderName && x.senderName !== phone)
            ?.senderName ||
          listMsgs.find((x) => x.chatName && x.chatName !== jid)?.chatName ||
          phone ||
          jid;
        displayName = candidateName;
        subtitle = phone || jid;
      }

      let inCount = 0;
      let outCount = 0;
      let totalChars = 0;
      for (const x of listMsgs) {
        if (x.direction === 'OUT') outCount++;
        else inCount++;
        totalChars += Number(x.charCount || x.messageText.length || 0);
      }

      list.push({
        chatJid: jid,
        chatType: isGroup ? 'group' : 'private',
        displayName,
        subtitle,
        phone,
        matchedUser,
        matchedSpecial,
        kelompokNames,
        messages: listMsgs,
        lastMessage: last,
        inCount,
        outCount,
        totalChars,
      });
    }

    list.sort((a, b) => (b.lastMessage.timestampMs || 0) - (a.lastMessage.timestampMs || 0));
    return list;
  }, [messages, userByPhone, specialByPhone, userKelompokMap, groupNameByJid]);

  const filteredThreads = useMemo(() => {
    const q = search.trim().toLowerCase();
    return threads.filter((t) => {
      if (chatFilter !== 'all' && t.chatType !== chatFilter) return false;
      if (!q) return true;
      return (
        t.displayName.toLowerCase().includes(q) ||
        t.subtitle.toLowerCase().includes(q) ||
        t.phone.includes(q) ||
        t.kelompokNames.some((k) => k.toLowerCase().includes(q)) ||
        t.messages.some((m) => m.messageText.toLowerCase().includes(q))
      );
    });
  }, [threads, chatFilter, search]);

  const activeThread = useMemo(
    () => threads.find((t) => t.chatJid === selectedJid) || filteredThreads[0] || null,
    [threads, selectedJid, filteredThreads]
  );

  useEffect(() => {
    if (activeThread && !selectedJid) {
      setSelectedJid(activeThread.chatJid);
    }
  }, [activeThread, selectedJid]);

  useEffect(() => {
    if (endOfChatRef.current) {
      endOfChatRef.current.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }
  }, [activeThread?.chatJid, activeThread?.messages.length]);

  const handleSendQuickReply = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeThread || !replyText.trim()) return;

    let finalMsg = replyText.trim();
    if (activeThread.matchedUser) {
      finalMsg = interpolateWaTemplate(
        finalMsg,
        buildTemplateVarsFromUser(activeThread.matchedUser, activeThread.kelompokNames)
      );
    } else if (activeThread.matchedSpecial) {
      finalMsg = interpolateWaTemplate(finalMsg, {
        nama: activeThread.matchedSpecial.nama,
        wa: activeThread.phone,
        unit: activeThread.matchedSpecial.jabatan,
        kelompok: activeThread.matchedSpecial.jabatan,
        status: 'Orang Khusus',
      });
    } else if (activeThread.chatType === 'group') {
      finalMsg = interpolateWaTemplate(finalMsg, {
        nama: activeThread.displayName,
        namaGrup: activeThread.displayName,
      });
    }

    setSendingReply(true);
    try {
      const res = await apiService.waSendMessage({
        to: activeThread.chatType === 'private' ? activeThread.phone : undefined,
        group: activeThread.chatType === 'group' ? activeThread.chatJid : undefined,
        targetName: activeThread.displayName,
        message: finalMsg,
        simulateTyping: true,
        isPriority: true,
        ...actor,
      });
      if (res.ok) {
        setReplyText('');
        onToast(`Balasan terkirim ke ${activeThread.displayName}.`);
        await fetchChats(true);
      } else {
        onToast(res.error || 'Gagal mengirim balasan WhatsApp.');
      }
    } finally {
      setSendingReply(false);
    }
  };

  const resolveSenderLabel = (m: WaChatLogMessage): string => {
    if (m.direction === 'OUT') return m.senderName || 'Anda (SAPADAI)';
    const ph = normalizeWhatsApp(m.senderPhone);
    if (ph) {
      const u = userByPhone.get(ph);
      if (u) return `${getCanonicalDaiName(u)} (${u.id})`;
      const s = specialByPhone.get(ph);
      if (s) return `${s.nama} (${s.jabatan || 'Khusus'})`;
    }
    return m.senderName || ph || 'Pengirim';
  };

  const webhookActive = Boolean(lastWebhookAt || deviceStatus?.gatewayMeta?.lastWebhookAt);

  return (
    <div className="space-y-3">
      {/* Top Toolbar */}
      <div className="surface-card p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <MessageSquare className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
          <span className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Live Chat WhatsApp (Masuk & Keluar)
          </span>
          <span
            className="text-[11px] font-semibold px-2 py-0.5 rounded-md tabular-nums"
            style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
          >
            {formatNumberId(threads.length)} percakapan · {formatNumberId(totalLogged)} total pesan
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label
            className="inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-xl border cursor-pointer"
            style={{
              borderColor: autoRefresh ? 'var(--accent-primary)' : 'var(--border-subtle)',
              backgroundColor: autoRefresh ? 'var(--accent-soft)' : 'transparent',
              color: autoRefresh ? 'var(--accent-primary)' : 'var(--text-secondary)',
            }}
          >
            <input
              type="checkbox"
              checked={autoRefresh}
              onChange={(e) => setAutoRefresh(e.target.checked)}
              className="sr-only"
            />
            <Radio className={`h-3.5 w-3.5 ${autoRefresh ? 'animate-pulse' : ''}`} />
            Auto-Refresh (8 dtk)
          </label>

          <button
            type="button"
            onClick={() => void fetchChats(false)}
            disabled={loading}
            className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
            Muat Ulang
          </button>
        </div>
      </div>

      {/* Webhook Notice if no webhook event yet */}
      {!webhookActive && (
        <div
          className="surface-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs"
          style={{ borderColor: 'rgba(245, 158, 11, 0.35)' }}
        >
          <div className="flex items-start gap-2 min-w-0">
            <Webhook className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span style={{ color: 'var(--text-secondary)' }}>
              <strong>Webhook belum menerima pesan masuk dari Wapisender.</strong> Pesan keluar yang dikirim dari aplikasi sudah langsung tercatat di sini. Agar seluruh pesan masuk (pribadi & grup) tampil otomatis secara live, pasang URL Webhook di dashboard Wapisender.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToWebhookSetup}
            className="btn-secondary px-3 py-1.5 text-xs font-semibold shrink-0 self-start sm:self-auto"
          >
            Atur Webhook
          </button>
        </div>
      )}

      {/* 2-Pane Responsive Inbox */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left Pane: Conversation List */}
        <div className="lg:col-span-4 surface-card p-3 flex flex-col gap-2.5 h-[560px]">
          <div className="relative">
            <Search
              className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, nomor, grup, atau isi pesan..."
              className="input-field pl-8 w-full text-xs"
            />
          </div>

          <div className="grid grid-cols-3 gap-1">
            {(
              [
                { id: 'all', label: `Semua (${threads.length})` },
                {
                  id: 'private',
                  label: `Pribadi (${threads.filter((t) => t.chatType === 'private').length})`,
                },
                {
                  id: 'group',
                  label: `Grup (${threads.filter((t) => t.chatType === 'group').length})`,
                },
              ] as const
            ).map((f) => (
              <button
                key={f.id}
                type="button"
                onClick={() => setChatFilter(f.id)}
                className="px-2 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors tabular-nums"
                style={{
                  borderColor: chatFilter === f.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: chatFilter === f.id ? 'var(--accent-soft)' : 'transparent',
                  color: chatFilter === f.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {f.label}
              </button>
            ))}
          </div>

          <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
            {loading && threads.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="h-5 w-5 animate-spin" />
                <span>Memuat riwayat chat...</span>
              </div>
            ) : filteredThreads.length === 0 ? (
              <div className="h-full flex flex-col items-center justify-center text-center px-4 gap-1.5">
                <MessageSquare className="h-8 w-8 opacity-30" style={{ color: 'var(--text-muted)' }} />
                <p className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Belum ada percakapan tercatat
                </p>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Kirim pesan melalui tab Chat & Broadcast atau hubungkan Webhook Wapisender untuk menerima pesan masuk.
                </p>
              </div>
            ) : (
              filteredThreads.map((t) => {
                const active = activeThread?.chatJid === t.chatJid;
                return (
                  <button
                    key={t.chatJid}
                    type="button"
                    onClick={() => setSelectedJid(t.chatJid)}
                    className="w-full text-left px-2.5 py-2.5 transition-colors cursor-pointer flex items-start gap-2.5 rounded-lg"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <div
                      className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0 mt-0.5"
                      style={{
                        backgroundColor:
                          t.chatType === 'group'
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'rgba(16, 185, 129, 0.14)',
                        color: t.chatType === 'group' ? '#2563eb' : '#059669',
                      }}
                    >
                      {t.chatType === 'group' ? (
                        <Users className="h-4 w-4" />
                      ) : (
                        <User className="h-4 w-4" />
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1.5">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {t.displayName}
                        </p>
                        <span className="text-[10px] tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                          {t.lastMessage.timestamp.slice(11, 16) || t.lastMessage.timestamp}
                        </span>
                      </div>
                      <p className="text-[11px] truncate flex items-center gap-1 mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                        {t.lastMessage.direction === 'OUT' ? (
                          <ArrowUpRight className="h-3 w-3 text-emerald-600 shrink-0" />
                        ) : (
                          <ArrowDownLeft className="h-3 w-3 text-blue-600 shrink-0" />
                        )}
                        <span className="truncate">{t.lastMessage.messageText}</span>
                      </p>
                      <div className="flex items-center justify-between gap-2 mt-1">
                        <span className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {t.subtitle}
                        </span>
                        <span
                          className="text-[10px] font-bold px-1.5 rounded tabular-nums shrink-0"
                          style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                        >
                          {t.messages.length}
                        </span>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* Right Pane: Active Thread History & Quick Reply */}
        <div className="lg:col-span-8 surface-card flex flex-col h-[560px] overflow-hidden">
          {!activeThread ? (
            <div className="flex-1 flex flex-col items-center justify-center p-6 text-center gap-2">
              <MessageSquare className="h-10 w-10 opacity-25" style={{ color: 'var(--text-muted)' }} />
              <p className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Pilih percakapan di sebelah kiri
              </p>
              <p className="text-xs max-w-sm" style={{ color: 'var(--text-muted)' }}>
                Seluruh riwayat pesan masuk dan keluar beserta informasi karakter pesan akan ditampilkan di sini.
              </p>
            </div>
          ) : (
            <>
              {/* Thread Header */}
              <div
                className="px-4 py-3 border-b flex flex-wrap items-center justify-between gap-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h4 className="text-sm font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                      {activeThread.displayName}
                    </h4>
                    <span
                      className="text-[10px] font-bold px-1.5 py-0.5 rounded uppercase"
                      style={{
                        backgroundColor:
                          activeThread.chatType === 'group'
                            ? 'rgba(59, 130, 246, 0.14)'
                            : 'rgba(16, 185, 129, 0.14)',
                        color: activeThread.chatType === 'group' ? '#2563eb' : '#047857',
                      }}
                    >
                      {activeThread.chatType === 'group' ? 'Grup' : 'Pribadi'}
                    </span>
                  </div>
                  <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    {activeThread.subtitle}
                  </p>
                </div>
                <div className="flex items-center gap-3 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  <span>
                    Masuk: <strong className="text-blue-600">{formatNumberId(activeThread.inCount)}</strong>
                  </span>
                  <span>
                    Keluar: <strong className="text-emerald-600">{formatNumberId(activeThread.outCount)}</strong>
                  </span>
                  <span>
                    Karakter: <strong>{formatNumberId(activeThread.totalChars)}</strong>
                  </span>
                </div>
              </div>

              {/* Message History Stream */}
              <div className="flex-1 overflow-y-auto p-4 space-y-2.5">
                {activeThread.messages.map((m) => {
                  const isOut = m.direction === 'OUT';
                  return (
                    <div
                      key={m.id}
                      className={`flex flex-col ${isOut ? 'items-end' : 'items-start'}`}
                    >
                      <div
                        className="max-w-[85%] sm:max-w-[75%] rounded-2xl px-3.5 py-2.5 text-xs border shadow-xs"
                        style={{
                          backgroundColor: isOut ? 'var(--accent-primary)' : 'var(--bg-subtle)',
                          color: isOut ? '#ffffff' : 'var(--text-primary)',
                          borderColor: isOut ? 'transparent' : 'var(--border-subtle)',
                        }}
                      >
                        {(activeThread.chatType === 'group' || !isOut) && (
                          <p
                            className="text-[10px] font-bold mb-1"
                            style={{
                              color: isOut ? 'rgba(255,255,255,0.85)' : 'var(--accent-primary)',
                            }}
                          >
                            {resolveSenderLabel(m)}
                          </p>
                        )}
                        <p className="whitespace-pre-wrap break-words leading-relaxed">
                          {m.messageText}
                        </p>
                        <div
                          className="mt-1.5 flex items-center justify-end gap-2 text-[10px] tabular-nums"
                          style={{
                            color: isOut ? 'rgba(255,255,255,0.75)' : 'var(--text-muted)',
                          }}
                        >
                          <span>{formatNumberId(m.charCount || m.messageText.length)} kar</span>
                          <span>·</span>
                          <span>{m.timestamp}</span>
                        </div>
                      </div>
                    </div>
                  );
                })}
                <div ref={endOfChatRef} />
              </div>

              {/* Quick Reply Composer */}
              <form
                onSubmit={handleSendQuickReply}
                className="p-3 border-t space-y-2"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                {activeThread.matchedUser && (
                  <div className="flex flex-wrap items-center gap-1">
                    {['{sapaan}', '{nama}', '{sk_penempatan}', '{unit}', '{provinsi}'].map((tk) => (
                      <button
                        key={tk}
                        type="button"
                        onClick={() => setReplyText((p) => `${p}${tk}`)}
                        className="px-1.5 py-0.5 rounded text-[10px] font-mono border cursor-pointer"
                        style={{
                          borderColor: tk === '{sk_penempatan}' ? 'var(--accent-primary)' : 'var(--border-subtle)',
                          color: tk === '{sk_penempatan}' ? 'var(--accent-primary)' : 'var(--text-secondary)',
                          backgroundColor: 'var(--bg-card)',
                        }}
                      >
                        {tk}
                      </button>
                    ))}
                  </div>
                )}
                <div className="flex items-end gap-2">
                  <textarea
                    rows={2}
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) {
                        e.preventDefault();
                        void handleSendQuickReply(e);
                      }
                    }}
                    placeholder={`Balas cepat ke ${activeThread.displayName}... (Ctrl+Enter untuk kirim)`}
                    className="input-field flex-1 text-xs resize-none"
                  />
                  <button
                    type="submit"
                    disabled={sendingReply || !replyText.trim()}
                    className="btn-primary px-3.5 py-2.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {sendingReply ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5" />
                    )}
                    Kirim
                  </button>
                </div>
              </form>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

/* ============================================================================
   TAB: ANALITIK KEAKTIFAN GRUP (JUMLAH PESAN & KARAKTER, PALING AKTIF / PASIF)
   ============================================================================ */

interface WaGroupActivityTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  deviceStatus: WaDeviceStatusResponse | null;
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  groupDetailsMap: Record<string, WaLiveGroupItem>;
  specialContacts: WaSpecialContact[];
  onLoadGroupDetail: (groupJid: string) => Promise<WaLiveGroupItem | null>;
  onGoToWebhookSetup: () => void;
  onToast: (msg: string) => void;
}

type DateRangePreset = 'today' | '7d' | '30d' | 'month' | 'all' | 'custom';
type ActivitySortKey =
  | 'msg_desc'
  | 'msg_asc'
  | 'char_desc'
  | 'char_asc'
  | 'last_desc'
  | 'name_asc';
type MemberCategoryFilter = 'all' | 'active_only' | 'passive_only' | 'dai' | 'special' | 'other';

interface MergedMemberActivityRow {
  phone: string;
  displayName: string;
  identitySub: string;
  category: 'dai' | 'special' | 'other';
  kelompokNames: string[];
  roleLabel: string;
  messageCount: number;
  charCount: number;
  avgChars: number;
  lastMessageMs: number;
  lastMessageAt: string;
  inLiveGroup: boolean;
}

function toIsoDateLocal(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export const WaGroupActivityTab: React.FC<WaGroupActivityTabProps> = ({
  actor,
  deviceStatus,
  users,
  kelompokList,
  groups,
  groupDetailsMap,
  specialContacts,
  onLoadGroupDetail,
  onGoToWebhookSetup,
  onToast,
}) => {
  const [selectedGroupJid, setSelectedGroupJid] = useState('');
  const [preset, setPreset] = useState<DateRangePreset>('30d');
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() - 30);
    return toIsoDateLocal(d);
  });
  const [endDate, setEndDate] = useState(() => toIsoDateLocal(new Date()));

  const [categoryFilter, setCategoryFilter] = useState<MemberCategoryFilter>('all');
  const [sortKey, setSortKey] = useState<ActivitySortKey>('msg_desc');
  const [search, setSearch] = useState('');

  const [statsGroups, setStatsGroups] = useState<WaGroupActivityGroupStat[]>([]);
  const [loadingStats, setLoadingStats] = useState(false);
  const [loadingMembers, setLoadingMembers] = useState(false);

  const { userByPhone, specialByPhone } = useMemo(
    () => buildPhoneLookupMaps(users, specialContacts),
    [users, specialContacts]
  );
  const userKelompokMap = useMemo(() => buildUserKelompokNamesMap(kelompokList), [kelompokList]);

  const applyPreset = (p: DateRangePreset) => {
    setPreset(p);
    const now = new Date();
    if (p === 'today') {
      const s = toIsoDateLocal(now);
      setStartDate(s);
      setEndDate(s);
    } else if (p === '7d') {
      const s = new Date(now);
      s.setDate(now.getDate() - 7);
      setStartDate(toIsoDateLocal(s));
      setEndDate(toIsoDateLocal(now));
    } else if (p === '30d') {
      const s = new Date(now);
      s.setDate(now.getDate() - 30);
      setStartDate(toIsoDateLocal(s));
      setEndDate(toIsoDateLocal(now));
    } else if (p === 'month') {
      const s = new Date(now.getFullYear(), now.getMonth(), 1);
      setStartDate(toIsoDateLocal(s));
      setEndDate(toIsoDateLocal(now));
    } else if (p === 'all') {
      setStartDate('');
      setEndDate('');
    }
  };

  const fetchStats = useCallback(async () => {
    setLoadingStats(true);
    try {
      const startMs = startDate ? new Date(`${startDate}T00:00:00`).getTime() : 0;
      const endMs = endDate ? new Date(`${endDate}T23:59:59.999`).getTime() : 0;
      const res = await apiService.waGetGroupActivityStats({
        startMs: Number.isFinite(startMs) ? startMs : 0,
        endMs: Number.isFinite(endMs) ? endMs : 0,
        ...actor,
      });
      if (res.ok) {
        setStatsGroups(res.groups);
      } else if (res.error) {
        onToast(res.error);
      }
    } finally {
      setLoadingStats(false);
    }
  }, [actor, startDate, endDate, onToast]);

  useEffect(() => {
    void fetchStats();
  }, [fetchStats]);

  // Union of live Wapisender groups & groups logged in 20_WA_Chat_Log
  const groupChoices = useMemo(() => {
    const map = new Map<string, { jid: string; name: string; loggedMessages: number }>();
    for (const g of groups) {
      map.set(g.jid, { jid: g.jid, name: g.name, loggedMessages: 0 });
    }
    for (const sg of statsGroups) {
      const existing = map.get(sg.groupJid);
      if (existing) {
        existing.loggedMessages = sg.totalMessages;
      } else {
        map.set(sg.groupJid, {
          jid: sg.groupJid,
          name: sg.groupName || sg.groupJid,
          loggedMessages: sg.totalMessages,
        });
      }
    }
    return Array.from(map.values()).sort(
      (a, b) => b.loggedMessages - a.loggedMessages || a.name.localeCompare(b.name)
    );
  }, [groups, statsGroups]);

  useEffect(() => {
    if (!selectedGroupJid && groupChoices.length > 0) {
      setSelectedGroupJid(groupChoices[0].jid);
    }
  }, [selectedGroupJid, groupChoices]);

  const activeGroupStat = useMemo(
    () => statsGroups.find((g) => g.groupJid === selectedGroupJid) || null,
    [statsGroups, selectedGroupJid]
  );

  const activeLiveGroup = useMemo(
    () =>
      (selectedGroupJid &&
        (groupDetailsMap[selectedGroupJid] || groups.find((g) => g.jid === selectedGroupJid))) ||
      null,
    [selectedGroupJid, groupDetailsMap, groups]
  );

  const hasLiveParticipants = Boolean(
    activeLiveGroup && activeLiveGroup.participants && activeLiveGroup.participants.length > 0
  );

  const handleLoadLiveMembers = async () => {
    if (!selectedGroupJid) return;
    setLoadingMembers(true);
    try {
      const detail = await onLoadGroupDetail(selectedGroupJid);
      if (detail) {
        onToast(
          `Berhasil memuat ${detail.participants.length} anggota live grup "${detail.name}" untuk menghitung anggota pasif (0 pesan).`
        );
      }
    } finally {
      setLoadingMembers(false);
    }
  };

  // Merge active chat senders + live group members (so 0-message passive members are ranked!)
  const mergedRows = useMemo<MergedMemberActivityRow[]>(() => {
    const byPhone = new Map<string, MergedMemberActivityRow>();

    const buildIdentity = (phone: string, fallbackName: string, roleLabel: string, inLive: boolean) => {
      const norm = normalizeWhatsApp(phone);
      const u = norm ? userByPhone.get(norm) : undefined;
      const s = norm ? specialByPhone.get(norm) : undefined;
      if (u) {
        const klp = userKelompokMap.get(u.id.toUpperCase()) || [];
        return {
          displayName: getCanonicalDaiName(u),
          identitySub: `${u.id} · ${u.statusKeaktifan || 'Aktif'}${u.provinsiPenempatan ? ` · ${u.provinsiPenempatan}` : ''}`,
          category: 'dai' as const,
          kelompokNames: klp,
          roleLabel,
          inLiveGroup: inLive,
        };
      }
      if (s) {
        return {
          displayName: s.nama,
          identitySub: s.jabatan || 'Orang Khusus',
          category: 'special' as const,
          kelompokNames: [s.jabatan || 'Orang Khusus'],
          roleLabel,
          inLiveGroup: inLive,
        };
      }
      return {
        displayName: fallbackName || norm || phone,
        identitySub: 'Anggota Non-SDM',
        category: 'other' as const,
        kelompokNames: [],
        roleLabel,
        inLiveGroup: inLive,
      };
    };

    if (activeLiveGroup && activeLiveGroup.participants) {
      for (const p of activeLiveGroup.participants) {
        const ph = normalizeWhatsApp(p.phone);
        if (!ph) continue;
        const idInfo = buildIdentity(ph, p.displayName, p.role, true);
        byPhone.set(ph, {
          phone: ph,
          ...idInfo,
          messageCount: 0,
          charCount: 0,
          avgChars: 0,
          lastMessageMs: 0,
          lastMessageAt: '',
        });
      }
    }

    if (activeGroupStat) {
      for (const s of activeGroupStat.senders) {
        const ph = normalizeWhatsApp(s.phone) || s.phone;
        const existing = byPhone.get(ph);
        if (existing) {
          existing.messageCount = s.messageCount;
          existing.charCount = s.charCount;
          existing.avgChars = s.avgChars;
          existing.lastMessageMs = s.lastMessageMs;
          existing.lastMessageAt = s.lastMessageAt;
        } else {
          const idInfo = buildIdentity(ph, s.senderName, 'Anggota', false);
          byPhone.set(ph, {
            phone: ph,
            ...idInfo,
            messageCount: s.messageCount,
            charCount: s.charCount,
            avgChars: s.avgChars,
            lastMessageMs: s.lastMessageMs,
            lastMessageAt: s.lastMessageAt,
          });
        }
      }
    }

    return Array.from(byPhone.values());
  }, [activeLiveGroup, activeGroupStat, userByPhone, specialByPhone, userKelompokMap]);

  const filteredAndSortedRows = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = mergedRows.filter((r) => {
      if (categoryFilter === 'active_only' && r.messageCount === 0) return false;
      if (categoryFilter === 'passive_only' && r.messageCount > 0) return false;
      if (categoryFilter === 'dai' && r.category !== 'dai') return false;
      if (categoryFilter === 'special' && r.category !== 'special') return false;
      if (categoryFilter === 'other' && r.category !== 'other') return false;
      if (!q) return true;
      return (
        r.displayName.toLowerCase().includes(q) ||
        r.identitySub.toLowerCase().includes(q) ||
        r.phone.includes(q) ||
        r.kelompokNames.some((k) => k.toLowerCase().includes(q))
      );
    });

    list.sort((a, b) => {
      switch (sortKey) {
        case 'msg_desc':
          return b.messageCount - a.messageCount || b.charCount - a.charCount || a.displayName.localeCompare(b.displayName);
        case 'msg_asc':
          return a.messageCount - b.messageCount || a.charCount - b.charCount || a.displayName.localeCompare(b.displayName);
        case 'char_desc':
          return b.charCount - a.charCount || b.messageCount - a.messageCount || a.displayName.localeCompare(b.displayName);
        case 'char_asc':
          return a.charCount - b.charCount || a.messageCount - b.messageCount || a.displayName.localeCompare(b.displayName);
        case 'last_desc':
          return b.lastMessageMs - a.lastMessageMs || b.messageCount - a.messageCount;
        case 'name_asc':
          return a.displayName.localeCompare(b.displayName);
        default:
          return 0;
      }
    });
    return list;
  }, [mergedRows, categoryFilter, search, sortKey]);

  const summary = useMemo(() => {
    const totalMessages = mergedRows.reduce((s, r) => s + r.messageCount, 0);
    const totalChars = mergedRows.reduce((s, r) => s + r.charCount, 0);
    const activeMembers = mergedRows.filter((r) => r.messageCount > 0).length;
    const passiveMembers = mergedRows.filter((r) => r.messageCount === 0).length;
    const totalMembers = mergedRows.length;
    const participationPct = totalMembers > 0 ? Math.round((activeMembers / totalMembers) * 100) : 0;
    const maxMsg = Math.max(1, ...mergedRows.map((r) => r.messageCount));

    const topActive = [...mergedRows]
      .filter((r) => r.messageCount > 0)
      .sort((a, b) => b.messageCount - a.messageCount || b.charCount - a.charCount)
      .slice(0, 3);

    const leastActive = [...mergedRows]
      .sort((a, b) => a.messageCount - b.messageCount || a.charCount - b.charCount || a.displayName.localeCompare(b.displayName))
      .slice(0, 3);

    return {
      totalMessages,
      totalChars,
      avgCharsPerMsg: totalMessages > 0 ? Math.round(totalChars / totalMessages) : 0,
      activeMembers,
      passiveMembers,
      totalMembers,
      participationPct,
      maxMsg,
      topActive,
      leastActive,
    };
  }, [mergedRows]);

  const handleExportExcel = () => {
    if (filteredAndSortedRows.length === 0) {
      onToast('Tidak ada data keaktifan grup untuk diekspor.');
      return;
    }
    const groupLabel =
      groupChoices.find((g) => g.jid === selectedGroupJid)?.name || selectedGroupJid || 'Grup_WA';
    const exportRows = filteredAndSortedRows.map((r, idx) => ({
      Peringkat: idx + 1,
      Nama: r.displayName,
      Identitas: r.identitySub,
      Kelompok: r.kelompokNames.join(', ') || '-',
      Nomor_WA: r.phone,
      Peran_Grup: r.roleLabel,
      Jumlah_Pesan: r.messageCount,
      Jumlah_Karakter: r.charCount,
      Rata_Rata_Karakter: r.avgChars,
      Terakhir_Aktif: r.lastMessageAt || 'Belum pernah mengirim pesan',
    }));
    const ws = XLSX.utils.json_to_sheet(exportRows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Keaktifan_Grup');
    const safeName = groupLabel.replace(/[^a-zA-Z0-9_-]+/g, '_').slice(0, 32);
    XLSX.writeFile(wb, `Keaktifan_${safeName}_${startDate || 'Semua'}_${endDate || 'Semua'}.xlsx`);
    onToast('Rekap keaktifan grup berhasil diekspor ke Excel.');
  };

  const webhookActive = Boolean(deviceStatus?.gatewayMeta?.lastWebhookAt);

  return (
    <div className="space-y-4">
      {/* Unified Filter & Date Range Bar */}
      <div className="surface-card p-4 space-y-3">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-2.5">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-0">
            <BarChart3 className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
            <select
              value={selectedGroupJid}
              onChange={(e) => setSelectedGroupJid(e.target.value)}
              className="input-field text-xs font-semibold flex-1 min-w-[220px] max-w-md"
            >
              {groupChoices.length === 0 ? (
                <option value="">-- Belum ada grup WA terdeteksi --</option>
              ) : (
                groupChoices.map((g) => (
                  <option key={g.jid} value={g.jid}>
                    {g.name} ({formatNumberId(g.loggedMessages)} pesan tercatat)
                  </option>
                ))
              )}
            </select>

            <button
              type="button"
              disabled={!selectedGroupJid || loadingMembers}
              onClick={() => void handleLoadLiveMembers()}
              className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
              title="Muat seluruh peserta grup saat ini agar anggota pasif (0 pesan) ikut terhitung"
            >
              {loadingMembers ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Users className="h-3.5 w-3.5" />
              )}
              {hasLiveParticipants
                ? `Peserta Live (${activeLiveGroup?.participants.length})`
                : 'Muat Peserta Live (Hitung Pasif)'}
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void fetchStats()}
              disabled={loadingStats}
              className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loadingStats ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
            <button
              type="button"
              onClick={handleExportExcel}
              disabled={filteredAndSortedRows.length === 0}
              className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Download className="h-3.5 w-3.5" />
              Ekspor Excel
            </button>
          </div>
        </div>

        {/* Row 2: Date Range Presets + Custom Dates + Search + Category + Sort */}
        <div className="flex flex-wrap items-center gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="inline-flex items-center gap-1 flex-wrap">
            <Calendar className="h-3.5 w-3.5 mr-0.5" style={{ color: 'var(--text-muted)' }} />
            {(
              [
                { id: 'today', label: 'Hari Ini' },
                { id: '7d', label: '7 Hari' },
                { id: '30d', label: '30 Hari' },
                { id: 'month', label: 'Bulan Ini' },
                { id: 'all', label: 'Semua Waktu' },
              ] as const
            ).map((p) => (
              <button
                key={p.id}
                type="button"
                onClick={() => applyPreset(p.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-semibold border cursor-pointer transition-colors"
                style={{
                  borderColor: preset === p.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: preset === p.id ? 'var(--accent-soft)' : 'transparent',
                  color: preset === p.id ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                {p.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-1.5 text-xs">
            <input
              type="date"
              value={startDate}
              onChange={(e) => {
                setPreset('custom');
                setStartDate(e.target.value);
              }}
              className="input-field py-1 px-2 text-xs tabular-nums"
              title="Tanggal Mulai"
            />
            <span style={{ color: 'var(--text-muted)' }}>–</span>
            <input
              type="date"
              value={endDate}
              onChange={(e) => {
                setPreset('custom');
                setEndDate(e.target.value);
              }}
              className="input-field py-1 px-2 text-xs tabular-nums"
              title="Tanggal Akhir"
            />
          </div>

          <div className="relative flex-1 min-w-[180px]">
            <Search
              className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
              style={{ color: 'var(--text-muted)' }}
            />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Cari nama, ID Dai, WA, kelompok..."
              className="input-field pl-8 py-1.5 w-full text-xs"
            />
          </div>

          <select
            value={categoryFilter}
            onChange={(e) => setCategoryFilter(e.target.value as MemberCategoryFilter)}
            className="input-field py-1.5 text-xs"
          >
            <option value="all">Semua Anggota ({mergedRows.length})</option>
            <option value="active_only">Hanya Aktif (&gt;0 Pesan)</option>
            <option value="passive_only">Hanya Pasif (0 Pesan)</option>
            <option value="dai">Khusus Dai / Daiyah</option>
            <option value="special">Khusus Orang Khusus</option>
            <option value="other">Anggota Non-SDM</option>
          </select>

          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as ActivitySortKey)}
            className="input-field py-1.5 text-xs font-semibold"
          >
            <option value="msg_desc">Urut: Paling Aktif (Pesan)</option>
            <option value="msg_asc">Urut: Paling Tidak Aktif (Pesan)</option>
            <option value="char_desc">Urut: Karakter Terbanyak</option>
            <option value="char_asc">Urut: Karakter Tersedikit</option>
            <option value="last_desc">Urut: Terakhir Aktif</option>
            <option value="name_asc">Urut: Nama A–Z</option>
          </select>
        </div>
      </div>

      {!webhookActive && summary.totalMessages === 0 && (
        <div className="surface-card p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs">
          <div className="flex items-start gap-2">
            <Webhook className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
            <span style={{ color: 'var(--text-secondary)' }}>
              Data keaktifan grup dihitung otomatis dari setiap pesan grup yang diterima melalui <strong>Webhook Wapisender</strong> (tersimpan di Sheet <code>20_WA_Chat_Log</code>). Pasang Webhook terlebih dahulu agar statistik pesan & karakter mulai terakumulasi.
            </span>
          </div>
          <button
            type="button"
            onClick={onGoToWebhookSetup}
            className="btn-secondary px-3 py-1.5 text-xs font-semibold shrink-0"
          >
            Buka Pengaturan Webhook
          </button>
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="surface-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Total Pesan Grup
          </p>
          <p className="text-xl sm:text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {formatNumberId(summary.totalMessages)}
          </p>
          <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Rentang: {startDate || 'Awal'} s.d. {endDate || 'Sekarang'}
          </p>
        </div>

        <div className="surface-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Total Karakter Pesan
          </p>
          <p className="text-xl sm:text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {formatNumberId(summary.totalChars)}
          </p>
          <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Rata-rata {formatNumberId(summary.avgCharsPerMsg)} karakter / pesan
          </p>
        </div>

        <div className="surface-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Anggota Aktif vs Pasif
          </p>
          <p className="text-xl sm:text-2xl font-extrabold mt-1 tabular-nums">
            <span className="text-emerald-600">{formatNumberId(summary.activeMembers)}</span>
            <span className="text-sm font-semibold mx-1.5" style={{ color: 'var(--text-muted)' }}>/</span>
            <span className="text-rose-500">{formatNumberId(summary.passiveMembers)}</span>
          </p>
          <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
            Aktif (&gt;0 pesan) vs Pasif (0 pesan)
          </p>
        </div>

        <div className="surface-card p-3.5">
          <p className="text-[11px] font-semibold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Tingkat Partisipasi
          </p>
          <p className="text-xl sm:text-2xl font-extrabold mt-1 tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {summary.participationPct}%
          </p>
          <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Dari {formatNumberId(summary.totalMembers)} anggota terpantau
          </p>
        </div>
      </div>

      {/* Top 3 Most Active & Top 3 Least Active Side-by-Side */}
      {mergedRows.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          <div className="surface-card p-4 space-y-2.5">
            <div className="flex items-center gap-2">
              <Flame className="h-4 w-4 text-emerald-600" />
              <h4 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                Top 3 Paling Aktif di Grup
              </h4>
            </div>
            {summary.topActive.length === 0 ? (
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Belum ada pesan pada rentang waktu ini.
              </p>
            ) : (
              <div className="space-y-2">
                {summary.topActive.map((item, idx) => (
                  <div
                    key={item.phone}
                    className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <span className="h-6 w-6 rounded-lg bg-emerald-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {item.displayName}
                        </p>
                        <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                          {item.identitySub}
                        </p>
                      </div>
                    </div>
                    <div className="text-right shrink-0 tabular-nums">
                      <p className="text-xs font-extrabold text-emerald-600">
                        {formatNumberId(item.messageCount)} pesan
                      </p>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {formatNumberId(item.charCount)} karakter
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="surface-card p-4 space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <TrendingDown className="h-4 w-4 text-rose-500" />
                <h4 className="text-xs font-extrabold uppercase tracking-wider" style={{ color: 'var(--text-primary)' }}>
                  Paling Tidak Aktif / Pasif
                </h4>
              </div>
              {!hasLiveParticipants && (
                <span className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                  Klik &quot;Muat Peserta Live&quot; agar 0-pesan ikut tampil
                </span>
              )}
            </div>
            <div className="space-y-2">
              {summary.leastActive.map((item, idx) => (
                <div
                  key={item.phone}
                  className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span className="h-6 w-6 rounded-lg bg-rose-500/15 text-rose-600 text-xs font-extrabold flex items-center justify-center shrink-0 tabular-nums">
                      {idx + 1}
                    </span>
                    <div className="min-w-0">
                      <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {item.displayName}
                      </p>
                      <p className="text-[10px] truncate" style={{ color: 'var(--text-muted)' }}>
                        {item.identitySub}
                      </p>
                    </div>
                  </div>
                  <div className="text-right shrink-0 tabular-nums">
                    <p className="text-xs font-extrabold text-rose-600">
                      {formatNumberId(item.messageCount)} pesan
                    </p>
                    <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      {formatNumberId(item.charCount)} karakter
                    </p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* Detailed Ranking Table */}
      <div className="surface-card p-4 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Activity className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Rekap Lengkap Keaktifan Anggota Grup
            </h4>
          </div>
          <span className="text-xs tabular-nums" style={{ color: 'var(--text-muted)' }}>
            Menampilkan {formatNumberId(filteredAndSortedRows.length)} dari {formatNumberId(mergedRows.length)} anggota
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr
                className="border-b text-left"
                style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
              >
                <th className="py-2 pr-3 w-10">#</th>
                <th className="py-2 pr-3">Nama & Identitas</th>
                <th className="py-2 pr-3">Kelompok / Peran</th>
                <th className="py-2 pr-3">Nomor WA</th>
                <th className="py-2 pr-3 text-right">Jumlah Pesan</th>
                <th className="py-2 pr-3 text-right">Jumlah Karakter</th>
                <th className="py-2 pr-3 text-right">Rata² Kar/Pesan</th>
                <th className="py-2 text-right">Terakhir Aktif</th>
              </tr>
            </thead>
            <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
              {loadingStats && filteredAndSortedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    <Loader2 className="h-5 w-5 animate-spin mx-auto mb-1" />
                    Memuat statistik keaktifan grup...
                  </td>
                </tr>
              ) : filteredAndSortedRows.length === 0 ? (
                <tr>
                  <td colSpan={8} className="py-8 text-center" style={{ color: 'var(--text-muted)' }}>
                    Belum ada data keaktifan yang cocok pada grup & rentang tanggal ini.
                  </td>
                </tr>
              ) : (
                filteredAndSortedRows.map((row, idx) => {
                  const barPct = Math.round((row.messageCount / summary.maxMsg) * 100);
                  const charShare =
                    summary.totalChars > 0
                      ? ((row.charCount / summary.totalChars) * 100).toFixed(1)
                      : '0.0';
                  return (
                    <tr key={row.phone} className="hover:bg-black/[0.015]">
                      <td className="py-2 pr-3 font-bold tabular-nums" style={{ color: 'var(--text-muted)' }}>
                        {idx + 1}
                      </td>
                      <td className="py-2 pr-3">
                        <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {row.displayName}
                        </p>
                        <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                          {row.identitySub}
                        </p>
                      </td>
                      <td className="py-2 pr-3">
                        <p className="font-medium" style={{ color: 'var(--text-secondary)' }}>
                          {row.kelompokNames.length > 0 ? row.kelompokNames.join(', ') : '-'}
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {row.roleLabel}
                        </p>
                      </td>
                      <td className="py-2 pr-3 font-mono tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {row.phone}
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <div className="inline-flex flex-col items-end gap-1 min-w-[78px]">
                          <span
                            className={`font-extrabold ${
                              row.messageCount > 0 ? 'text-emerald-600' : 'text-rose-500'
                            }`}
                          >
                            {formatNumberId(row.messageCount)}
                          </span>
                          <div
                            className="w-16 h-1.5 rounded-full overflow-hidden"
                            style={{ backgroundColor: 'var(--bg-subtle)' }}
                          >
                            <div
                              className="h-full rounded-full"
                              style={{
                                width: `${barPct}%`,
                                backgroundColor:
                                  row.messageCount > 0 ? 'var(--accent-primary)' : 'transparent',
                              }}
                            />
                          </div>
                        </div>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums">
                        <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                          {formatNumberId(row.charCount)}
                        </p>
                        <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                          {charShare}%
                        </p>
                      </td>
                      <td className="py-2 pr-3 text-right tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                        {formatNumberId(row.avgChars)}
                      </td>
                      <td className="py-2 text-right tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                        {row.lastMessageAt || 'Pasif (0 pesan)'}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
};
