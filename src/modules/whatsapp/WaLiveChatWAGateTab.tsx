import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ModalOverlayPortal } from '../../components/AppModal';
import {
  Archive,
  ArrowLeft,
  BellOff,
  Check,
  CheckCheck,
  Clock,
  Download,
  Edit3,
  FileText,
  Forward,
  History,
  Info,
  Loader2,
  MessageCircle,
  Paperclip,
  Pin,
  RefreshCw,
  Reply,
  Search,
  Send,
  Trash2,
  Users,
  X,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  UserAccount,
  WaChatListItem,
  WaChatMessageItem,
  WaDeviceItem,
} from '../../types/sapadai';
import { normalizeWhatsApp } from '../../utils/formatters';

interface WaLiveChatWAGateTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  devices: WaDeviceItem[];
  activeSessionId: string;
  users: UserAccount[];
  onToast: (msg: string) => void;
}

const QUICK_EMOJIS = ['👍', '❤️', '😂', '🙏', '✅', '🔥'];

function formatChatTime(ms: number): string {
  if (!ms) return '';
  const d = new Date(ms);
  const now = new Date();
  const sameDay =
    d.getFullYear() === now.getFullYear() &&
    d.getMonth() === now.getMonth() &&
    d.getDate() === now.getDate();
  if (sameDay) {
    return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' });
  }
  return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short' });
}

function getInitials(name: string): string {
  const parts = String(name || 'WA').trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'WA';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[1][0]).toUpperCase();
}

export const WaLiveChatWAGateTab: React.FC<WaLiveChatWAGateTabProps> = ({
  actor,
  devices,
  activeSessionId,
  users,
  onToast,
}) => {
  const [selectedSessionId, setSelectedSessionId] = useState(activeSessionId || '');
  const [filter, setFilter] = useState<'all' | 'unread' | 'groups' | 'archived'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [chats, setChats] = useState<WaChatListItem[]>([]);
  const [loadingChats, setLoadingChats] = useState(false);
  const [syncingGroups, setSyncingGroups] = useState(false);

  const [activeChat, setActiveChat] = useState<WaChatListItem | null>(null);
  const [messages, setMessages] = useState<WaChatMessageItem[]>([]);
  const [loadingMessages, setLoadingMessages] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);

  const [avatarCache, setAvatarCache] = useState<Record<string, string>>({});
  const [mediaCache, setMediaCache] = useState<Record<string, { dataUrl: string; mimeType: string }>>({});
  const [loadingMediaId, setLoadingMediaId] = useState('');

  // Composer state
  const [draftText, setDraftText] = useState('');
  const [replyTarget, setReplyTarget] = useState<WaChatMessageItem | null>(null);
  const [editingMsg, setEditingMsg] = useState<WaChatMessageItem | null>(null);
  const [attachedFile, setAttachedFile] = useState<{
    fileName: string;
    mimeType: string;
    base64: string;
    sizeBytes: number;
  } | null>(null);
  const [sending, setSending] = useState(false);

  // Info Drawer & Forward Modal
  const [showInfoDrawer, setShowInfoDrawer] = useState(false);
  const [chatInfoData, setChatInfoData] = useState<Record<string, unknown> | null>(null);
  const [loadingInfo, setLoadingInfo] = useState(false);
  const [forwardMsg, setForwardMsg] = useState<WaChatMessageItem | null>(null);
  const [forwardTargets, setForwardTargets] = useState<string[]>([]);
  const [forwarding, setForwarding] = useState(false);

  const messagesEndRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!selectedSessionId && activeSessionId) {
      setSelectedSessionId(activeSessionId);
    }
  }, [activeSessionId, selectedSessionId]);

  const userByPhone = useMemo(() => {
    const map = new Map<string, UserAccount>();
    for (const u of users) {
      const p = normalizeWhatsApp(u.whatsapp || '');
      if (p) map.set(p, u);
    }
    return map;
  }, [users]);

  const loadChats = useCallback(
    async (silent = false) => {
      if (!selectedSessionId) return;
      if (!silent) setLoadingChats(true);
      try {
        const res = await apiService.waChatList({
          sessionId: selectedSessionId,
          filter,
          search: searchQuery.trim(),
          pageSize: 60,
          ...actor,
        });
        if (res.ok) {
          setChats(res.items);
        } else if (!silent && res.error) {
          onToast(res.error);
        }
      } finally {
        if (!silent) setLoadingChats(false);
      }
    },
    [selectedSessionId, filter, searchQuery, actor, onToast]
  );

  const loadMessages = useCallback(
    async (jid: string, silent = false) => {
      if (!selectedSessionId || !jid) return;
      if (!silent) setLoadingMessages(true);
      try {
        const res = await apiService.waChatMessages({
          sessionId: selectedSessionId,
          jid,
          limit: 60,
          ...actor,
        });
        if (res.ok) {
          const sorted = [...res.items].sort((a, b) => a.timestampMs - b.timestampMs);
          setMessages(sorted);
        } else if (!silent && res.error) {
          onToast(res.error);
        }
      } finally {
        if (!silent) setLoadingMessages(false);
      }
    },
    [selectedSessionId, actor, onToast]
  );

  useEffect(() => {
    void loadChats(false);
  }, [loadChats]);

  // Auto-poll inbox & active thread every 10s
  useEffect(() => {
    if (!selectedSessionId) return;
    const id = window.setInterval(() => {
      void loadChats(true);
      if (activeChat?.jid) {
        void loadMessages(activeChat.jid, true);
      }
    }, 10000);
    return () => window.clearInterval(id);
  }, [selectedSessionId, activeChat?.jid, loadChats, loadMessages]);

  const handleSelectChat = async (chat: WaChatListItem) => {
    setActiveChat(chat);
    setReplyTarget(null);
    setEditingMsg(null);
    setShowInfoDrawer(false);
    setChatInfoData(null);
    await loadMessages(chat.jid, false);
    window.setTimeout(() => {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }, 80);
    if (chat.unreadCount > 0) {
      void apiService.waChatRead({ sessionId: selectedSessionId, jid: chat.jid, ...actor });
      setChats((prev) => prev.map((c) => (c.jid === chat.jid ? { ...c, unreadCount: 0 } : c)));
    }
    if (!chat.avatarUrl && !avatarCache[chat.jid]) {
      const av = await apiService.waChatAvatar({ sessionId: selectedSessionId, jid: chat.jid, ...actor });
      if (av.ok && av.url) {
        setAvatarCache((prev) => ({ ...prev, [chat.jid]: av.url }));
      }
    }
  };

  const handleLoadOlderFromPhone = async () => {
    if (!activeChat) return;
    setLoadingOlder(true);
    try {
      const res = await apiService.waChatLoadOlder({
        sessionId: selectedSessionId,
        jid: activeChat.jid,
        ...actor,
      });
      if (res.ok) {
        onToast('Menarik pesan lama dari HP, memuat ulang dalam 3 detik...');
        window.setTimeout(() => {
          void loadMessages(activeChat.jid, false);
        }, 3000);
      } else {
        onToast(res.error || 'Gagal menarik riwayat pesan lama dari HP.');
      }
    } finally {
      setLoadingOlder(false);
    }
  };

  const handleSyncGroups = async () => {
    if (!selectedSessionId) return;
    setSyncingGroups(true);
    try {
      const res = await apiService.waChatSyncGroups({ sessionId: selectedSessionId, ...actor });
      if (res.ok) {
        onToast('Sinkronisasi grup & kontak berhasil.');
        await loadChats(false);
      } else {
        onToast(res.error || 'Gagal menyinkronkan grup.');
      }
    } finally {
      setSyncingGroups(false);
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 15 * 1024 * 1024) {
      onToast('Ukuran file maksimal 15 MB.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      setAttachedFile({
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        base64: String(reader.result || ''),
        sizeBytes: file.size,
      });
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const handleSend = async () => {
    if (!activeChat || sending) return;
    const text = draftText.trim();
    if (!text && !attachedFile) return;

    setSending(true);
    try {
      if (editingMsg) {
        const res = await apiService.waChatEditMessage({
          sessionId: selectedSessionId,
          jid: activeChat.jid,
          msgId: editingMsg.messageId,
          text,
          ...actor,
        });
        if (res.ok) {
          setEditingMsg(null);
          setDraftText('');
          await loadMessages(activeChat.jid, true);
        } else {
          onToast(res.error || 'Gagal mengedit pesan.');
        }
        return;
      }

      const res = await apiService.waChatSend({
        sessionId: selectedSessionId,
        jid: activeChat.jid,
        text,
        quotedMsgId: replyTarget?.messageId || '',
        fileBase64: attachedFile?.base64 || '',
        fileName: attachedFile?.fileName || '',
        fileMimeType: attachedFile?.mimeType || '',
        ...actor,
      });
      if (res.ok) {
        setDraftText('');
        setReplyTarget(null);
        setAttachedFile(null);
        await loadMessages(activeChat.jid, true);
        void loadChats(true);
        window.setTimeout(() => {
          messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
        }, 80);
      } else {
        onToast(res.error || 'Gagal mengirim pesan.');
      }
    } finally {
      setSending(false);
    }
  };

  const handleToggleChatFlag = async (field: 'isPinned' | 'isArchived' | 'isMuted') => {
    if (!activeChat) return;
    const nextVal = !activeChat[field];
    const res = await apiService.waChatUpdate({
      sessionId: selectedSessionId,
      jid: activeChat.jid,
      [field]: nextVal,
      ...actor,
    });
    if (res.ok) {
      setActiveChat((prev) => (prev ? { ...prev, [field]: nextVal } : prev));
      setChats((prev) =>
        prev.map((c) => (c.jid === activeChat.jid ? { ...c, [field]: nextVal } : c))
      );
      onToast('Status obrolan diperbarui.');
    } else if (res.error) {
      onToast(res.error);
    }
  };

  const handleReact = async (msg: WaChatMessageItem, emoji: string) => {
    if (!activeChat) return;
    const res = await apiService.waChatReact({
      sessionId: selectedSessionId,
      jid: activeChat.jid,
      msgId: msg.messageId,
      emoji,
      ...actor,
    });
    if (res.ok) {
      await loadMessages(activeChat.jid, true);
    }
  };

  const handleDeleteMsg = async (msg: WaChatMessageItem) => {
    if (!activeChat) return;
    const res = await apiService.waChatDeleteMessage({
      sessionId: selectedSessionId,
      jid: activeChat.jid,
      msgId: msg.messageId,
      scope: msg.fromMe ? 'everyone' : 'me',
      ...actor,
    });
    if (res.ok) {
      onToast('Pesan dihapus.');
      await loadMessages(activeChat.jid, true);
    } else {
      onToast(res.error || 'Gagal menghapus pesan.');
    }
  };

  const handleLoadMedia = async (msg: WaChatMessageItem) => {
    if (!activeChat) return;
    setLoadingMediaId(msg.messageId);
    try {
      const res = await apiService.waChatMedia({
        sessionId: selectedSessionId,
        jid: activeChat.jid,
        msgId: msg.messageId,
        ...actor,
      });
      if (res.ok && res.dataUrl) {
        setMediaCache((prev) => ({
          ...prev,
          [msg.messageId]: { dataUrl: res.dataUrl!, mimeType: res.mimeType || msg.mimeType || '' },
        }));
      } else {
        onToast(res.error || 'Media tidak tersedia atau sudah kedaluwarsa di server.');
      }
    } finally {
      setLoadingMediaId('');
    }
  };

  const handleOpenInfo = async () => {
    if (!activeChat) return;
    const next = !showInfoDrawer;
    setShowInfoDrawer(next);
    if (next && !chatInfoData) {
      setLoadingInfo(true);
      try {
        const res = await apiService.waChatInfo({
          sessionId: selectedSessionId,
          jid: activeChat.jid,
          ...actor,
        });
        if (res.ok && res.info) setChatInfoData(res.info);
      } finally {
        setLoadingInfo(false);
      }
    }
  };

  const handleConfirmForward = async () => {
    if (!activeChat || !forwardMsg || forwardTargets.length === 0) return;
    setForwarding(true);
    try {
      const res = await apiService.waChatForward({
        sessionId: selectedSessionId,
        sourceJid: activeChat.jid,
        msgId: forwardMsg.messageId,
        targetJids: forwardTargets,
        ...actor,
      });
      if (res.ok) {
        onToast(`Pesan diteruskan ke ${forwardTargets.length} obrolan.`);
        setForwardMsg(null);
        setForwardTargets([]);
      } else {
        onToast(res.error || 'Gagal meneruskan pesan.');
      }
    } finally {
      setForwarding(false);
    }
  };

  const matchedDai = useMemo(() => {
    if (!activeChat || activeChat.isGroup) return null;
    const clean = normalizeWhatsApp(activeChat.phone || activeChat.jid.split('@')[0]);
    return userByPhone.get(clean) || null;
  }, [activeChat, userByPhone]);

  return (
    <div className="surface-card overflow-hidden flex flex-col h-[calc(100dvh-13.5rem)] min-h-[560px]">
      {(loadingChats || loadingMessages) && <div className="wa-top-loading-bar shrink-0" />}

      <div className="flex flex-1 min-h-0 overflow-hidden">
        {/* LEFT PANEL: INBOX LIST */}
        <div
          className={`${
            activeChat ? 'hidden md:flex' : 'flex'
          } w-full md:w-[320px] lg:w-[350px] shrink-0 flex-col border-r bg-white dark:bg-[#111b21] border-[#e9edef] dark:border-[#222e35]`}
        >
          {/* Left Header */}
          <div className="p-3 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#222e35] space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <select
                value={selectedSessionId}
                onChange={(e) => {
                  setSelectedSessionId(e.target.value);
                  setActiveChat(null);
                  setMessages([]);
                }}
                className="flex-1 rounded-lg border px-2.5 py-1.5 text-xs font-semibold bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] border-[#d1d7db] dark:border-[#2a3942]"
              >
                {devices.length === 0 && <option value="">Belum ada perangkat WA</option>}
                {devices.map((d) => (
                  <option key={d.sessionId} value={d.sessionId}>
                    {d.connected ? '🟢' : '🔴'} {d.name || d.sessionId} {d.phone ? `(${d.phone})` : ''}
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={() => void handleSyncGroups()}
                disabled={syncingGroups || !selectedSessionId}
                title="Sinkronkan Nama Grup & Kontak"
                className="p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]"
              >
                <RefreshCw className={`w-4 h-4 ${syncingGroups ? 'animate-spin' : ''}`} />
              </button>
            </div>

            {/* Search */}
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-[#54656f] dark:text-[#aebac1]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kontak, nomor, atau grup..."
                className="w-full rounded-lg pl-8 pr-3 py-1.5 text-xs bg-white dark:bg-[#111b21] text-[#111b21] dark:text-[#e9edef] border border-transparent focus:border-[#00a884] focus:outline-none"
              />
            </div>

            {/* Filter Chips */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {[
                { id: 'all' as const, label: 'Semua' },
                { id: 'unread' as const, label: 'Belum Dibaca' },
                { id: 'groups' as const, label: 'Grup' },
                { id: 'archived' as const, label: 'Arsip' },
              ].map((f) => (
                <button
                  key={f.id}
                  type="button"
                  onClick={() => setFilter(f.id)}
                  className={`px-2.5 py-1 rounded-full text-[11px] font-semibold whitespace-nowrap transition-colors ${
                    filter === f.id
                      ? 'bg-[#d9fdd3] text-[#008069] dark:bg-[#0a332c] dark:text-[#25d366]'
                      : 'bg-white/70 dark:bg-[#2a3942] text-[#54656f] dark:text-[#aebac1] hover:bg-white dark:hover:bg-[#374853]'
                  }`}
                >
                  {f.label}
                </button>
              ))}
            </div>
          </div>

          {/* Chat List */}
          <div className="flex-1 overflow-y-auto divide-y divide-[#f0f2f5] dark:divide-[#222e35]">
            {chats.length === 0 ? (
              <div className="p-8 text-center text-xs text-[#667781] dark:text-[#8696a0]">
                {loadingChats
                  ? 'Memuat daftar obrolan...'
                  : !selectedSessionId
                    ? 'Pilih atau hubungkan perangkat WA terlebih dahulu.'
                    : 'Belum ada obrolan pada filter ini.'}
              </div>
            ) : (
              chats.map((chat) => {
                const isSelected = activeChat?.jid === chat.jid;
                const cleanPhone = normalizeWhatsApp(chat.phone || chat.jid.split('@')[0]);
                const dai = !chat.isGroup ? userByPhone.get(cleanPhone) : undefined;
                const avatar = chat.avatarUrl || avatarCache[chat.jid];
                return (
                  <button
                    key={chat.jid}
                    type="button"
                    onClick={() => void handleSelectChat(chat)}
                    className={`w-full text-left px-3 py-2.5 flex items-center gap-3 transition-colors ${
                      isSelected
                        ? 'bg-[#f0f2f5] dark:bg-[#2a3942]'
                        : 'hover:bg-[#f5f6f6] dark:hover:bg-[#202c33]'
                    }`}
                  >
                    {avatar ? (
                      <img
                        src={avatar}
                        alt={chat.name}
                        className="w-11 h-11 rounded-full object-cover shrink-0 bg-[#dfe5e7] dark:bg-[#374853]"
                      />
                    ) : (
                      <div className="w-11 h-11 rounded-full shrink-0 flex items-center justify-center font-bold text-xs bg-[#00a884]/15 text-[#008069] dark:bg-[#00a884]/25 dark:text-[#25d366]">
                        {chat.isGroup ? <Users className="w-5 h-5" /> : getInitials(dai?.namaLengkap || chat.name)}
                      </div>
                    )}
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-1">
                        <span className="font-semibold text-[13px] truncate text-[#111b21] dark:text-[#e9edef]">
                          {dai?.namaLengkap || chat.name}
                        </span>
                        <span
                          className={`text-[10px] shrink-0 ${
                            chat.unreadCount > 0
                              ? 'text-[#00a884] font-bold'
                              : 'text-[#667781] dark:text-[#8696a0]'
                          }`}
                        >
                          {formatChatTime(chat.lastTimestampMs)}
                        </span>
                      </div>
                      <div className="flex items-center justify-between gap-1 mt-0.5">
                        <p className="text-xs truncate text-[#667781] dark:text-[#8696a0]">
                          {chat.lastMessage || (chat.lastMessageType ? `[${chat.lastMessageType}]` : '—')}
                        </p>
                        <div className="flex items-center gap-1 shrink-0">
                          {chat.isPinned && <Pin className="w-3 h-3 text-[#8696a0]" />}
                          {chat.isMuted && <BellOff className="w-3 h-3 text-[#8696a0]" />}
                          {chat.unreadCount > 0 && (
                            <span className="min-w-[18px] h-[18px] px-1 rounded-full bg-[#25d366] text-[#111b21] text-[10px] font-bold flex items-center justify-center">
                              {chat.unreadCount}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </div>
        </div>

        {/* CENTER PANEL: ACTIVE CHAT THREAD */}
        <div
          className={`${
            activeChat ? 'flex' : 'hidden md:flex'
          } flex-1 min-w-0 flex-col bg-[#efeae2] dark:bg-[#0b141a]`}
        >
          {!activeChat ? (
            <div className="flex-1 flex flex-col items-center justify-center p-8 text-center bg-[#f0f2f5] dark:bg-[#222e35]">
              <div className="w-16 h-16 rounded-full bg-[#00a884]/15 flex items-center justify-center mb-3">
                <MessageCircle className="w-8 h-8 text-[#00a884]" />
              </div>
              <h4 className="font-bold text-base text-[#111b21] dark:text-[#e9edef]">
                Obrolan WhatsApp SAPADAI
              </h4>
              <p className="text-xs max-w-sm mt-1 text-[#667781] dark:text-[#8696a0]">
                Pilih percakapan di sebelah kiri untuk membaca riwayat pesan, melihat media, dan membalas pesan secara langsung.
              </p>
            </div>
          ) : (
            <>
              {/* Chat Header */}
              <div className="px-3 py-2.5 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#222e35] flex items-center justify-between gap-2 shrink-0">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setActiveChat(null)}
                    className="md:hidden p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
                  >
                    <ArrowLeft className="w-4 h-4 text-[#54656f] dark:text-[#aebac1]" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenInfo()}
                    className="flex items-center gap-2.5 min-w-0 text-left"
                  >
                    {activeChat.avatarUrl || avatarCache[activeChat.jid] ? (
                      <img
                        src={activeChat.avatarUrl || avatarCache[activeChat.jid]}
                        alt={activeChat.name}
                        className="w-9 h-9 rounded-full object-cover shrink-0"
                      />
                    ) : (
                      <div className="w-9 h-9 rounded-full shrink-0 flex items-center justify-center font-bold text-xs bg-[#00a884]/15 text-[#008069] dark:bg-[#00a884]/25 dark:text-[#25d366]">
                        {activeChat.isGroup ? <Users className="w-4 h-4" /> : getInitials(matchedDai?.namaLengkap || activeChat.name)}
                      </div>
                    )}
                    <div className="min-w-0">
                      <div className="font-semibold text-sm truncate text-[#111b21] dark:text-[#e9edef]">
                        {matchedDai?.namaLengkap || activeChat.name}
                      </div>
                      <div className="text-[11px] truncate text-[#667781] dark:text-[#8696a0]">
                        {matchedDai
                          ? `${matchedDai.id} · ${matchedDai.provinsiPenempatan || matchedDai.unitPenempatan || matchedDai.kabupatenPenempatan || ''}`
                          : activeChat.isGroup
                            ? 'Grup WhatsApp'
                            : activeChat.phone || activeChat.jid.split('@')[0]}
                      </div>
                    </div>
                  </button>
                </div>

                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleToggleChatFlag('isPinned')}
                    title={activeChat.isPinned ? 'Lepas Sematan' : 'Sematkan Chat'}
                    className={`p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                      activeChat.isPinned ? 'text-[#00a884]' : 'text-[#54656f] dark:text-[#aebac1]'
                    }`}
                  >
                    <Pin className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleChatFlag('isMuted')}
                    title={activeChat.isMuted ? 'Bunyikan' : 'Bisukan'}
                    className={`p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                      activeChat.isMuted ? 'text-amber-600' : 'text-[#54656f] dark:text-[#aebac1]'
                    }`}
                  >
                    <BellOff className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleToggleChatFlag('isArchived')}
                    title={activeChat.isArchived ? 'Keluarkan dari Arsip' : 'Arsipkan'}
                    className={`p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                      activeChat.isArchived ? 'text-[#00a884]' : 'text-[#54656f] dark:text-[#aebac1]'
                    }`}
                  >
                    <Archive className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleOpenInfo()}
                    title="Info Kontak / Grup"
                    className={`p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 ${
                      showInfoDrawer ? 'text-[#00a884]' : 'text-[#54656f] dark:text-[#aebac1]'
                    }`}
                  >
                    <Info className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Message Canvas */}
              <div className="flex-1 overflow-y-auto wa-chat-pattern px-3 sm:px-6 py-4 space-y-2">
                <div className="flex justify-center pb-2">
                  <button
                    type="button"
                    onClick={() => void handleLoadOlderFromPhone()}
                    disabled={loadingOlder}
                    className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold bg-white/90 dark:bg-[#202c33]/95 text-[#54656f] dark:text-[#aebac1] shadow-xs hover:text-[#00a884]"
                  >
                    {loadingOlder ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : (
                      <History className="w-3 h-3" />
                    )}
                    Muat Pesan Lebih Lama dari HP
                  </button>
                </div>

                {messages.length === 0 && !loadingMessages && (
                  <div className="text-center py-8">
                    <span className="inline-block rounded-lg px-3 py-1.5 text-xs bg-white/85 dark:bg-[#202c33]/90 text-[#54656f] dark:text-[#aebac1]">
                      Belum ada riwayat pesan tersimpan. Klik tombol di atas untuk menarik riwayat dari HP.
                    </span>
                  </div>
                )}

                {messages.map((msg) => {
                  const cachedMedia = mediaCache[msg.messageId];
                  const hasMediaType = ['image', 'video', 'audio', 'document', 'sticker'].some((t) =>
                    msg.type.includes(t)
                  );
                  return (
                    <div
                      key={msg.id || msg.messageId}
                      className={`group flex ${msg.fromMe ? 'justify-end' : 'justify-start'}`}
                    >
                      <div
                        className={`relative max-w-[85%] sm:max-w-[72%] rounded-xl px-3 py-2 shadow-xs text-[13px] leading-relaxed ${
                          msg.fromMe
                            ? 'bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] rounded-tr-xs'
                            : 'bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-tl-xs'
                        }`}
                      >
                        {/* Group Sender Name */}
                        {activeChat.isGroup && !msg.fromMe && (msg.senderName || msg.senderPhone) && (
                          <div className="text-[11px] font-bold text-[#00a884] mb-0.5">
                            {msg.senderName || msg.senderPhone}
                          </div>
                        )}

                        {/* Quoted Reply Preview */}
                        {msg.quotedMessage && (
                          <div className="mb-1.5 rounded-lg bg-black/5 dark:bg-black/25 border-l-3 border-[#00a884] px-2 py-1 text-[11px]">
                            {msg.quotedMessage.senderName && (
                              <div className="font-bold text-[#008069] dark:text-[#25d366]">
                                {msg.quotedMessage.senderName}
                              </div>
                            )}
                            <div className="truncate opacity-80">{msg.quotedMessage.text || 'Pesan'}</div>
                          </div>
                        )}

                        {/* Media Display / Loader */}
                        {hasMediaType && (
                          <div className="mb-1.5">
                            {cachedMedia ? (
                              cachedMedia.mimeType.startsWith('image/') ? (
                                <img
                                  src={cachedMedia.dataUrl}
                                  alt={msg.fileName || 'Gambar WA'}
                                  className="max-h-64 rounded-lg object-contain bg-black/5"
                                />
                              ) : cachedMedia.mimeType.startsWith('audio/') ? (
                                <audio controls src={cachedMedia.dataUrl} className="max-w-full" />
                              ) : (
                                <a
                                  href={cachedMedia.dataUrl}
                                  download={msg.fileName || `media-${msg.messageId}`}
                                  className="inline-flex items-center gap-2 rounded-lg bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:underline"
                                >
                                  <FileText className="w-4 h-4 text-[#00a884]" />
                                  {msg.fileName || 'Unduh Dokumen'}
                                  <Download className="w-3.5 h-3.5" />
                                </a>
                              )
                            ) : (
                              <button
                                type="button"
                                onClick={() => void handleLoadMedia(msg)}
                                disabled={loadingMediaId === msg.messageId}
                                className="inline-flex items-center gap-1.5 rounded-lg bg-black/5 dark:bg-white/10 px-2.5 py-1.5 text-xs font-semibold hover:opacity-90"
                              >
                                {loadingMediaId === msg.messageId ? (
                                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                                ) : (
                                  <Download className="w-3.5 h-3.5 text-[#00a884]" />
                                )}
                                Muat {msg.type.toUpperCase()} {msg.fileName ? `(${msg.fileName})` : ''}
                              </button>
                            )}
                          </div>
                        )}

                        {/* Text Body */}
                        {msg.isDeleted ? (
                          <span className="italic opacity-60 text-xs">Pesan ini telah dihapus</span>
                        ) : (
                          msg.text && <div className="whitespace-pre-wrap break-words">{msg.text}</div>
                        )}

                        {/* Reactions */}
                        {msg.reactions && msg.reactions.length > 0 && (
                          <div className="flex flex-wrap gap-1 mt-1">
                            {msg.reactions.map((r, idx) => (
                              <span
                                key={`${r.emoji}-${idx}`}
                                className="inline-flex items-center gap-0.5 rounded-full bg-white/90 dark:bg-[#111b21]/80 px-1.5 py-0.5 text-[11px] shadow-xs"
                              >
                                {r.emoji}
                                {r.count && r.count > 1 ? ` ${r.count}` : ''}
                              </span>
                            ))}
                          </div>
                        )}

                        {/* Timestamp + Read Ticks */}
                        <div className="flex items-center justify-end gap-1 mt-1 text-[10px] text-[#667781] dark:text-[#aebac1]">
                          {msg.isEdited && <span className="italic">diedit ·</span>}
                          <span>{formatChatTime(msg.timestampMs)}</span>
                          {msg.fromMe && (
                            <span className="inline-flex items-center">
                              {msg.status === 'read' ? (
                                <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                              ) : msg.status === 'delivered' ? (
                                <CheckCheck className="w-3.5 h-3.5" />
                              ) : msg.status === 'pending' ? (
                                <Clock className="w-3 h-3" />
                              ) : (
                                <Check className="w-3.5 h-3.5" />
                              )}
                            </span>
                          )}
                        </div>

                        {/* Hover Action Bar */}
                        {!msg.isDeleted && (
                          <div
                            className={`hidden group-hover:flex items-center gap-0.5 absolute -top-7 ${
                              msg.fromMe ? 'right-0' : 'left-0'
                            } rounded-lg bg-white dark:bg-[#233138] border border-[#e9edef] dark:border-[#2a3942] px-1 py-0.5 shadow-md z-10`}
                          >
                            {QUICK_EMOJIS.slice(0, 4).map((em) => (
                              <button
                                key={em}
                                type="button"
                                onClick={() => void handleReact(msg, em)}
                                className="px-1 text-xs hover:scale-125 transition-transform"
                                title={`Reaksi ${em}`}
                              >
                                {em}
                              </button>
                            ))}
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMsg(null);
                                setReplyTarget(msg);
                              }}
                              className="p-1 text-[#54656f] dark:text-[#aebac1] hover:text-[#00a884]"
                              title="Balas"
                            >
                              <Reply className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setForwardMsg(msg);
                                setForwardTargets([]);
                              }}
                              className="p-1 text-[#54656f] dark:text-[#aebac1] hover:text-[#00a884]"
                              title="Teruskan"
                            >
                              <Forward className="w-3.5 h-3.5" />
                            </button>
                            {msg.fromMe && msg.text && (
                              <button
                                type="button"
                                onClick={() => {
                                  setReplyTarget(null);
                                  setEditingMsg(msg);
                                  setDraftText(msg.text);
                                }}
                                className="p-1 text-[#54656f] dark:text-[#aebac1] hover:text-[#00a884]"
                                title="Edit Pesan"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => void handleDeleteMsg(msg)}
                              className="p-1 text-rose-500 hover:text-rose-600"
                              title="Hapus Pesan"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
                <div ref={messagesEndRef} />
              </div>

              {/* Reply / Edit / Attachment Preview Strip */}
              {(replyTarget || editingMsg || attachedFile) && (
                <div className="px-3 py-2 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#222e35] flex items-center justify-between gap-2 text-xs">
                  <div className="min-w-0 flex-1 border-l-3 border-[#00a884] pl-2">
                    {editingMsg && (
                      <>
                        <div className="font-bold text-[#00a884]">Mengedit pesan</div>
                        <div className="truncate text-[#667781] dark:text-[#aebac1]">{editingMsg.text}</div>
                      </>
                    )}
                    {replyTarget && (
                      <>
                        <div className="font-bold text-[#00a884]">
                          Membalas {replyTarget.fromMe ? 'Anda' : replyTarget.senderName || activeChat.name}
                        </div>
                        <div className="truncate text-[#667781] dark:text-[#aebac1]">
                          {replyTarget.text || `[${replyTarget.type}]`}
                        </div>
                      </>
                    )}
                    {attachedFile && (
                      <div className="font-semibold text-[#111b21] dark:text-[#e9edef] flex items-center gap-1.5">
                        <Paperclip className="w-3.5 h-3.5 text-[#00a884]" />
                        {attachedFile.fileName} ({Math.round(attachedFile.sizeBytes / 1024)} KB)
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setReplyTarget(null);
                      setEditingMsg(null);
                      setAttachedFile(null);
                    }}
                    className="p-1 rounded-lg hover:bg-black/10"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              )}

              {/* Composer */}
              <div className="px-3 py-2.5 bg-[#f0f2f5] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#222e35] flex items-end gap-2 shrink-0">
                <input
                  ref={fileInputRef}
                  type="file"
                  className="hidden"
                  onChange={handleFileChange}
                />
                {!editingMsg && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    title="Lampirkan Gambar / Dokumen (maks 15 MB)"
                    className="p-2.5 rounded-xl hover:bg-black/5 dark:hover:bg-white/10 text-[#54656f] dark:text-[#aebac1]"
                  >
                    <Paperclip className="w-4 h-4" />
                  </button>
                )}
                <textarea
                  rows={1}
                  value={draftText}
                  onChange={(e) => setDraftText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      void handleSend();
                    }
                  }}
                  placeholder={editingMsg ? 'Ubah isi pesan...' : 'Ketik pesan WhatsApp... (Enter untuk kirim)'}
                  className="flex-1 resize-none rounded-xl px-3.5 py-2 text-xs sm:text-sm bg-white dark:bg-[#2a3942] text-[#111b21] dark:text-[#e9edef] border border-transparent focus:border-[#00a884] focus:outline-none max-h-28"
                />
                <button
                  type="button"
                  disabled={sending || (!draftText.trim() && !attachedFile)}
                  onClick={() => void handleSend()}
                  className="p-2.5 rounded-xl bg-[#00a884] hover:bg-[#008f72] text-white disabled:opacity-50 transition-colors"
                >
                  {sending ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                </button>
              </div>
            </>
          )}
        </div>

        {/* RIGHT DRAWER: CONTACT / GROUP INFO */}
        {showInfoDrawer && activeChat && (
          <div className="w-72 shrink-0 border-l bg-white dark:bg-[#111b21] border-[#e9edef] dark:border-[#222e35] flex flex-col overflow-y-auto">
            <div className="px-4 py-3 bg-[#f0f2f5] dark:bg-[#202c33] border-b border-[#e9edef] dark:border-[#222e35] flex items-center justify-between">
              <span className="text-xs font-bold text-[#111b21] dark:text-[#e9edef]">
                Info {activeChat.isGroup ? 'Grup' : 'Kontak'}
              </span>
              <button type="button" onClick={() => setShowInfoDrawer(false)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="p-4 space-y-4">
              <div className="text-center">
                {activeChat.avatarUrl || avatarCache[activeChat.jid] ? (
                  <img
                    src={activeChat.avatarUrl || avatarCache[activeChat.jid]}
                    alt={activeChat.name}
                    className="w-20 h-20 rounded-full object-cover mx-auto mb-2"
                  />
                ) : (
                  <div className="w-20 h-20 rounded-full mx-auto mb-2 flex items-center justify-center font-bold text-xl bg-[#00a884]/15 text-[#008069] dark:text-[#25d366]">
                    {activeChat.isGroup ? <Users className="w-8 h-8" /> : getInitials(matchedDai?.namaLengkap || activeChat.name)}
                  </div>
                )}
                <div className="font-bold text-sm text-[#111b21] dark:text-[#e9edef]">
                  {matchedDai?.namaLengkap || activeChat.name}
                </div>
                <div className="text-xs font-mono text-[#667781] dark:text-[#8696a0] mt-0.5">
                  {activeChat.phone || activeChat.jid}
                </div>
              </div>

              {matchedDai && (
                <div className="surface-muted p-3 space-y-1.5 text-xs">
                  <div className="font-bold text-[#00a884]">Data Dai SAPADAI</div>
                  <div>ID: <span className="font-mono font-semibold">{matchedDai.id}</span></div>
                  <div>Status: <span className="font-semibold">{matchedDai.statusKeaktifan || 'Aktif'}</span></div>
                  <div>Wilayah: {matchedDai.provinsiPenempatan || '—'}</div>
                  <div>Penempatan: {matchedDai.unitPenempatan || matchedDai.kabupatenPenempatan || '—'}</div>
                </div>
              )}

              {loadingInfo ? (
                <div className="text-xs flex items-center gap-2 text-[#667781]">
                  <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  Memuat info WhatsApp...
                </div>
              ) : chatInfoData ? (
                <div className="space-y-2 text-xs text-[#54656f] dark:text-[#aebac1]">
                  {Boolean(chatInfoData.about || chatInfoData.description) && (
                    <div>
                      <div className="text-[11px] font-semibold uppercase opacity-70">Info / Deskripsi</div>
                      <p className="mt-0.5 whitespace-pre-wrap">
                        {String(chatInfoData.about || chatInfoData.description)}
                      </p>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>

      {/* Forward Modal */}
      <ModalOverlayPortal open={Boolean(forwardMsg)} onClose={() => setForwardMsg(null)} ariaLabel="Teruskan Pesan">
          <div className="surface-card w-full max-w-md p-4 space-y-3">
            <div className="flex items-center justify-between border-b pb-2.5" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-bold text-sm">Teruskan Pesan</h4>
              <button type="button" onClick={() => setForwardMsg(null)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="max-h-64 overflow-y-auto space-y-1.5">
              {chats.map((c) => {
                const checked = forwardTargets.includes(c.jid);
                return (
                  <label
                    key={c.jid}
                    className="flex items-center gap-2.5 p-2 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer text-xs"
                  >
                    <input
                      type="checkbox"
                      className="accent-[#00a884]"
                      checked={checked}
                      onChange={(e) => {
                        setForwardTargets((prev) =>
                          e.target.checked ? [...prev, c.jid] : prev.filter((x) => x !== c.jid)
                        );
                      }}
                    />
                    <span className="font-medium truncate">{c.name}</span>
                  </label>
                );
              })}
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setForwardMsg(null)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={forwarding || forwardTargets.length === 0}
                onClick={() => void handleConfirmForward()}
                className="btn-primary text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {forwarding && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Teruskan ({forwardTargets.length})
              </button>
            </div>
          </div>
      </ModalOverlayPortal>
    </div>
  );
};
