import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  Check,
  Copy,
  KeyRound,
  Plus,
  RefreshCw,
  Send,
  ShieldAlert,
  Trash2,
} from 'lucide-react';
import { SortableHeader, type SortDirection } from '../../components/DataTableControls';
import { NumericInput } from '../../components/NumericInput';
import { getNowWitaString } from '../../services/superAdminService';
import type {
  BotChatLog,
  GeminiApiKeySlot,
  SuperAdminSuiteState,
} from '../../types/sapadai';

interface QuotaApiKeyModuleProps {
  suite: SuperAdminSuiteState;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onOpenGatewaySettings: () => void;
  onToast: (msg: string) => void;
}

function maskGeminiKey(raw: string): string {
  const clean = raw.trim();
  if (clean.length <= 10) return 'AIza••••••MASK';
  return `${clean.slice(0, 6)}••••••••••${clean.slice(-4)}`;
}

export const QuotaApiKeyModule: React.FC<QuotaApiKeyModuleProps> = ({
  suite,
  onUpdateSuite,
  onOpenGatewaySettings,
  onToast,
}) => {
  const [label, setLabel] = useState('');
  const [rawKey, setRawKey] = useState('');
  const [priority, setPriority] = useState(suite.apiKeys.length + 1);
  const [dailyLimit, setDailyLimit] = useState(1000);
  const [notes, setNotes] = useState('');
  const [copiedReport, setCopiedReport] = useState(false);

  const [primaryModel, setPrimaryModel] = useState(suite.gateway.geminiPrimaryModel);
  const [fallbackModel, setFallbackModel] = useState(suite.gateway.geminiFallbackModel);
  const [exhaustedMsg, setExhaustedMsg] = useState(suite.gateway.quotaExhaustedMessage);

  type KeySortKey = 'priority' | 'label' | 'health' | 'usageToday' | 'total429' | 'notes';
  const [keySort, setKeySort] = useState<{ key: KeySortKey; dir: SortDirection }>({ key: 'priority', dir: 'asc' });

  const toggleKeySort = (key: KeySortKey) => {
    setKeySort((prev) => {
      if (prev.key === key) {
        return { key, dir: prev.dir === 'asc' ? 'desc' : 'asc' };
      }
      const isDescDefault = key === 'usageToday' || key === 'total429';
      return { key, dir: isDescDefault ? 'desc' : 'asc' };
    });
  };

  const sortedKeys = useMemo(() => {
    const factor = keySort.dir === 'asc' ? 1 : -1;
    return [...suite.apiKeys].sort((a, b) => {
      let cmp = 0;
      switch (keySort.key) {
        case 'priority':
          cmp = a.priority - b.priority;
          break;
        case 'label':
          cmp = a.label.localeCompare(b.label, 'id', { sensitivity: 'base' });
          break;
        case 'health':
          cmp = `${a.healthState} ${a.status}`.localeCompare(`${b.healthState} ${b.status}`, 'id', { sensitivity: 'base' });
          break;
        case 'usageToday':
          cmp = a.usageToday - b.usageToday;
          break;
        case 'total429':
          cmp = a.total429 - b.total429;
          break;
        case 'notes':
          cmp = (a.lastError !== '-' ? a.lastError : a.notes).localeCompare(
            b.lastError !== '-' ? b.lastError : b.notes,
            'id',
            { sensitivity: 'base' }
          );
          break;
      }
      return cmp !== 0 ? cmp * factor : a.priority - b.priority;
    });
  }, [suite.apiKeys, keySort]);

  const poolSummary = useMemo(() => {
    const activeKeys = suite.apiKeys.filter((k) => k.status === 'ACTIVE');
    const readyKeys = activeKeys.filter((k) => k.healthState === 'READY');
    const cooldownKeys = activeKeys.filter((k) => k.healthState === 'COOLDOWN');
    const totalLimit = activeKeys.reduce((acc, k) => acc + (k.dailyLimit || 1000), 0);
    const used = suite.quotaToday.requestsTotal;
    const remaining = Math.max(0, totalLimit - used);
    const pctRemaining = totalLimit > 0 ? Math.round((remaining / totalLimit) * 100) : 0;
    return {
      activeCount: activeKeys.length,
      readyCount: readyKeys.length,
      cooldownCount: cooldownKeys.length,
      totalLimit,
      used,
      remaining,
      pctRemaining,
    };
  }, [suite.apiKeys, suite.quotaToday.requestsTotal]);

  const compactQuotaReportText = useMemo(() => {
    const statusLabel =
      poolSummary.readyCount === 0
        ? 'KRITIS (Semua key cooldown/nonaktif)'
        : poolSummary.pctRemaining <= suite.gateway.quotaLowThresholdPct
          ? 'MENIPIS (Perlu tambah key cadangan)'
          : 'AMAN';
    return [
      `*LAPORAN KUOTA BOT SAPADAI*`,
      `Tanggal: ${suite.quotaToday.dateWita}`,
      `Status Pool: *${statusLabel}*`,
      `Request Hari Ini: ${poolSummary.used} / ${poolSummary.totalLimit} (Sisa ${poolSummary.remaining} · ${poolSummary.pctRemaining}%)`,
      `API Key Siap: ${poolSummary.readyCount}/${poolSummary.activeCount} aktif (${poolSummary.cooldownCount} cooldown)`,
      `Token Terpakai: ${suite.quotaToday.totalTokens.toLocaleString('id-ID')} (In: ${suite.quotaToday.inputTokens.toLocaleString('id-ID')}, Out: ${suite.quotaToday.outputTokens.toLocaleString('id-ID')})`,
      `Pesan WA Terkirim: ${suite.quotaToday.waMessagesSent}`,
      `Estimasi Reset Kuota: 16:00 WITA`,
    ].join('\n');
  }, [poolSummary, suite.gateway.quotaLowThresholdPct, suite.quotaToday]);

  const handleAddKey = (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !rawKey.trim()) {
      onToast('Label dan API Key Gemini wajib diisi.');
      return;
    }
    const slot: GeminiApiKeySlot = {
      keyId: `KEY-${Date.now().toString().slice(-4)}`,
      label: label.trim(),
      maskedKey: maskGeminiKey(rawKey),
      priority: Math.max(1, Number(priority) || 1),
      status: 'ACTIVE',
      healthState: 'READY',
      cooldownUntilWita: '-',
      usageToday: 0,
      dailyLimit: Math.max(100, Number(dailyLimit) || 1000),
      totalRequests: 0,
      total429: 0,
      lastUsedWita: '-',
      lastError: '-',
      notes: notes.trim() || 'Key cadangan pool rotasi otomatis',
    };

    onUpdateSuite((prev) => ({
      ...prev,
      apiKeys: [...prev.apiKeys, slot],
    }));

    setLabel('');
    setRawKey('');
    setNotes('');
    setPriority((p) => p + 1);
    onToast(`API Key "${slot.label}" ditambahkan ke Pool (disimpan dalam format tersamar).`);
  };

  const handleToggleActive = (keyId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) => {
        if (k.keyId !== keyId) return k;
        const nextStatus = k.status === 'ACTIVE' ? 'INACTIVE' : 'ACTIVE';
        return {
          ...k,
          status: nextStatus,
          healthState: nextStatus === 'ACTIVE' ? 'READY' : 'DISABLED',
        };
      }),
    }));
    onToast('Status API Key diperbarui.');
  };

  const handleResetKey = (keyId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.map((k) =>
        k.keyId === keyId
          ? {
              ...k,
              status: 'ACTIVE',
              healthState: 'READY',
              cooldownUntilWita: '-',
              lastError: '-',
            }
          : k
      ),
    }));
    onToast('API Key direset ke kondisi READY.');
  };

  const handleSimulate429Rotation = (keyId: string) => {
    const target = suite.apiKeys.find((k) => k.keyId === keyId);
    if (!target) return;

    const nextReady = sortedKeys.find(
      (k) => k.keyId !== keyId && k.status === 'ACTIVE' && k.healthState === 'READY'
    );

    onUpdateSuite((prev) => ({
      ...prev,
      quotaToday: {
        ...prev.quotaToday,
        requests429: prev.quotaToday.requests429 + 1,
        lastUpdatedWita: getNowWitaString(),
      },
      apiKeys: prev.apiKeys.map((k) =>
        k.keyId === keyId
          ? {
              ...k,
              healthState: 'COOLDOWN',
              cooldownUntilWita: '16:00 WITA',
              total429: k.total429 + 1,
              lastError: 'HTTP 429 RESOURCE_EXHAUSTED (Simulasi Rotasi)',
            }
          : k
      ),
    }));

    if (nextReady) {
      onToast(
        `Key "${target.label}" masuk COOLDOWN. Trafik otomatis beralih ke "${nextReady.label}" (Prioritas #${nextReady.priority}).`
      );
    } else {
      onToast(
        `Key "${target.label}" masuk COOLDOWN dan tidak ada key READY tersisa. Bot akan mengirim pesan jeda kuota.`
      );
    }
  };

  const handleDeleteKey = (keyId: string) => {
    onUpdateSuite((prev) => ({
      ...prev,
      apiKeys: prev.apiKeys.filter((k) => k.keyId !== keyId),
    }));
    onToast('API Key dihapus dari pool.');
  };

  const handleSaveModelConfig = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSuite((prev) => ({
      ...prev,
      gateway: {
        ...prev.gateway,
        geminiPrimaryModel: primaryModel.trim() || 'gemini-2.5-flash',
        geminiFallbackModel: fallbackModel.trim() || 'gemini-2.5-flash-lite',
        quotaExhaustedMessage: exhaustedMsg.trim(),
      },
    }));
    onToast('Pengaturan model Gemini & pesan batas kuota tersimpan.');
  };

  const handleSendQuotaToAdminGroup = () => {
    const logEntry: BotChatLog = {
      logId: `QTA-${Date.now().toString().slice(-5)}`,
      timestampWita: getNowWitaString(),
      chatType: 'group',
      senderId: 'SDI140420260100',
      senderName: 'Super Admin (Kirim Laporan Manual)',
      groupId: suite.gateway.adminGroupId || '-',
      groupName: suite.gateway.adminGroupName || 'Grup Admin Bot',
      question: 'cek kuota',
      answer: compactQuotaReportText,
      citations: [],
      status: 'SENT',
      responseMs: 145,
      matchedChunks: 0,
      usedSmallTalk: true,
    };

    onUpdateSuite((prev) => ({
      ...prev,
      quotaToday: {
        ...prev.quotaToday,
        waMessagesSent: prev.quotaToday.waMessagesSent + 1,
        lastUpdatedWita: getNowWitaString(),
      },
      chatLogs: [logEntry, ...prev.chatLogs].slice(0, 200),
    }));
    onToast(
      `Laporan kuota dikirim ke ${suite.gateway.adminGroupName || 'Grup Admin Bot'} (${suite.gateway.adminGroupId || 'belum diatur'}).`
    );
  };

  const handleCopyQuotaReport = async () => {
    try {
      await navigator.clipboard.writeText(compactQuotaReportText);
      setCopiedReport(true);
      onToast('Teks laporan kuota disalin ke clipboard.');
      setTimeout(() => setCopiedReport(false), 1800);
    } catch {
      onToast('Gagal menyalin otomatis.');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
            Kuota Harian &amp; Pool Multi API Key Gemini
          </h1>
          <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
            Pantau konsumsi token harian, atur rotasi otomatis saat terkena HTTP 429, dan kirim laporan kuota ke Grup Admin Bot.
          </p>
        </div>

        <button
          type="button"
          onClick={handleSendQuotaToAdminGroup}
          className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Kirim Laporan Kuota ke Grup Admin</span>
        </button>
      </div>

      {/* KPI Metrics */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="surface-card p-5">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Request Hari Ini vs Pool Limit
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {poolSummary.used}{' '}
            <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
              / {poolSummary.totalLimit}
            </span>
          </div>
          <div className="mt-2.5 h-2 rounded-full overflow-hidden" style={{ backgroundColor: 'var(--bg-surface-muted)' }}>
            <div
              className="h-full rounded-full transition-all"
              style={{
                width: `${Math.min(100, poolSummary.totalLimit > 0 ? (poolSummary.used / poolSummary.totalLimit) * 100 : 0)}%`,
                backgroundColor:
                  poolSummary.pctRemaining <= suite.gateway.quotaLowThresholdPct
                    ? 'var(--status-danger)'
                    : 'var(--accent-primary)',
              }}
            />
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Sisa estimasi: {poolSummary.remaining} req ({poolSummary.pctRemaining}%)
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Pemakaian Token Hari Ini
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
            {suite.quotaToday.totalTokens.toLocaleString('id-ID')}
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Input: {suite.quotaToday.inputTokens.toLocaleString('id-ID')} · Output: {suite.quotaToday.outputTokens.toLocaleString('id-ID')}
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Status Pool API Key
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {poolSummary.readyCount}{' '}
            <span className="text-sm font-semibold" style={{ color: 'var(--text-muted)' }}>
              READY / {poolSummary.activeCount} Aktif
            </span>
          </div>
          <div className="mt-1.5 text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
            Cooldown: {poolSummary.cooldownCount} · Total HTTP 429: {suite.quotaToday.requests429}
          </div>
        </div>

        <div className="surface-card p-5">
          <div className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
            Pesan WA &amp; Reset Kuota
          </div>
          <div className="mt-1.5 text-2xl font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
            {suite.quotaToday.waMessagesSent} <span className="text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>pesan</span>
          </div>
          <div className="mt-1.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
            Estimasi Reset Kuota: 16:00 WITA
          </div>
        </div>
      </div>

      {/* Centralized Admin Group Info Reference (Read-only per Modul 08) */}
      <div className="surface-card p-5 grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className="lg:col-span-7 space-y-2">
          <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
            Integrasi Grup Admin Bot (Pengaturan Terpusat)
          </h2>
          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            Perintah cepat <span className="font-mono-code font-semibold">{suite.gateway.quotaCheckKeywords}</span> yang dikirim ke Grup Admin Bot akan langsung membalas ringkasan kuota tanpa memakai token Gemini. Sesuai standar modul, ID Grup Admin Bot hanya diatur di satu tempat pada tab <strong>Gateway, Bot &amp; Code.gs</strong>.
          </p>
          <div className="pt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs" style={{ color: 'var(--text-primary)' }}>
            <span>
              Target Grup: <strong>{suite.gateway.adminGroupName || 'Belum diatur'}</strong>
            </span>
            <span className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
              {suite.gateway.adminGroupId || '-'}
            </span>
            <button
              type="button"
              onClick={onOpenGatewaySettings}
              className="text-xs font-bold underline cursor-pointer"
              style={{ color: 'var(--accent-primary)' }}
            >
              Ubah di Gateway &amp; Pengaturan
            </button>
          </div>
        </div>

        <div className="lg:col-span-5">
          <div
            className="rounded-xl border p-3.5 text-[11px] font-mono-code whitespace-pre-wrap leading-relaxed"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-secondary)',
            }}
          >
            <div className="flex items-center justify-between mb-2 font-sans">
              <span className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                Pratinjau Format Pesan WA Kuota
              </span>
              <button
                type="button"
                onClick={handleCopyQuotaReport}
                className="inline-flex items-center gap-1 text-[11px] font-semibold cursor-pointer"
                style={{ color: 'var(--accent-primary)' }}
              >
                {copiedReport ? <Check className="h-3 w-3" /> : <Copy className="h-3 w-3" />}
                <span>{copiedReport ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
            {compactQuotaReportText}
          </div>
        </div>
      </div>

      {/* Pool Multi API Key Table */}
      <div className="surface-card overflow-hidden">
        <div
          className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-2"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div>
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Daftar Pool Multi API Key Gemini (Rotasi Prioritas)
            </h2>
            <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
              Key dicoba berurutan dari prioritas terkecil. Saat terjadi HTTP 429, key ditandai COOLDOWN dan sistem langsung berpindah ke key READY berikutnya.
            </p>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs border-collapse">
            <thead>
              <tr
                className="border-b"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-muted)',
                }}
              >
                <SortableHeader label="Prioritas" sortKey="priority" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Label & Key Tersamar" sortKey="label" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Status & Kesehatan" sortKey="health" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} className="py-3 px-4 font-semibold" />
                <SortableHeader label="Pakai Hari Ini" sortKey="usageToday" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} align="right" className="py-3 px-4 font-semibold" />
                <SortableHeader label="Total 429" sortKey="total429" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} align="right" className="py-3 px-4 font-semibold" />
                <SortableHeader label="Catatan / Error Terakhir" sortKey="notes" activeKey={keySort.key} direction={keySort.dir} onToggle={toggleKeySort} className="py-3 px-4 font-semibold" />
                <th className="py-3 px-4 font-semibold text-right">Aksi</th>
              </tr>
            </thead>
            <tbody>
              {sortedKeys.map((k) => (
                <tr
                  key={k.keyId}
                  className="border-b last:border-b-0"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <td className="py-3.5 px-4 font-bold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                    #{k.priority}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {k.label}
                    </div>
                    <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      {k.maskedKey}
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="font-semibold" style={{
                      color:
                        k.healthState === 'READY'
                          ? 'var(--status-success)'
                          : k.healthState === 'COOLDOWN'
                            ? 'var(--status-warning)'
                            : 'var(--text-muted)',
                    }}>
                      {k.healthState} · {k.status}
                    </div>
                    {k.cooldownUntilWita !== '-' && (
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Hingga {k.cooldownUntilWita}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums font-semibold" style={{ color: 'var(--text-primary)' }}>
                    {k.usageToday} / {k.dailyLimit}
                  </td>
                  <td className="py-3.5 px-4 text-right tabular-nums" style={{ color: k.total429 > 0 ? 'var(--status-danger)' : 'var(--text-secondary)' }}>
                    {k.total429}
                  </td>
                  <td className="py-3.5 px-4 max-w-[220px]">
                    <div className="truncate" style={{ color: 'var(--text-secondary)' }}>
                      {k.lastError !== '-' ? k.lastError : k.notes}
                    </div>
                    <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                      Terakhir dipakai: {k.lastUsedWita}
                    </div>
                  </td>
                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {k.status === 'ACTIVE' && k.healthState === 'READY' && (
                        <button
                          type="button"
                          onClick={() => handleSimulate429Rotation(k.keyId)}
                          title="Simulasi HTTP 429 untuk menguji rotasi otomatis"
                          className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <AlertTriangle className="h-3 w-3" />
                          <span>Uji 429</span>
                        </button>
                      )}
                      {k.healthState !== 'READY' && (
                        <button
                          type="button"
                          onClick={() => handleResetKey(k.keyId)}
                          title="Reset ke READY"
                          className="btn-secondary inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                        >
                          <RefreshCw className="h-3 w-3" />
                          <span>Reset</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleToggleActive(k.keyId)}
                        className="btn-secondary rounded-lg px-2 py-1 text-[11px] font-semibold cursor-pointer"
                      >
                        {k.status === 'ACTIVE' ? 'Nonaktif' : 'Aktifkan'}
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteKey(k.keyId)}
                        title="Hapus key"
                        className="inline-flex h-7 w-7 items-center justify-center rounded-lg border cursor-pointer"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--status-danger)',
                        }}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add Key + Model Settings */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
        <form onSubmit={handleAddKey} className="surface-card p-5 lg:col-span-6 space-y-3.5 text-xs">
          <div className="flex items-center gap-2">
            <KeyRound className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Tambah API Key Cadangan ke Pool
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Label Key
              </label>
              <input
                type="text"
                required
                value={label}
                onChange={(e) => setLabel(e.target.value)}
                placeholder="Contoh: Cadangan #3 (Akun Bidang Dakwah)"
                className="w-full rounded-xl border px-3 py-2"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Prioritas
              </label>
              <NumericInput
                min={1}
                max={50}
                emptyFallback={1}
                value={priority}
                onValueChange={setPriority}
                className="w-full rounded-xl border px-3 py-2 tabular-nums"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="sm:col-span-2">
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Gemini API Key (Otomatis Disamarkan di UI)
              </label>
              <input
                type="password"
                required
                value={rawKey}
                onChange={(e) => setRawKey(e.target.value)}
                placeholder="AIzaSy..."
                className="w-full rounded-xl border px-3 py-2 font-mono-code"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Limit Harian
              </label>
              <NumericInput
                min={100}
                emptyFallback={1000}
                value={dailyLimit}
                onValueChange={setDailyLimit}
                className="w-full rounded-xl border px-3 py-2 tabular-nums"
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
              Catatan (Opsional)
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Contoh: Project GCP terpisah untuk failover kuota"
              className="w-full rounded-xl border px-3 py-2"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <button
            type="submit"
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
          >
            <Plus className="h-4 w-4" />
            <span>Simpan Key ke Pool Rotasi</span>
          </button>
        </form>

        <form onSubmit={handleSaveModelConfig} className="surface-card p-5 lg:col-span-6 space-y-3.5 text-xs">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Model Gemini &amp; Pesan Saat Kuota Habis
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Model Utama
              </label>
              <input
                type="text"
                value={primaryModel}
                onChange={(e) => setPrimaryModel(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 font-mono-code"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              />
            </div>
            <div>
              <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                Model Cadangan (Fallback)
              </label>
              <input
                type="text"
                value={fallbackModel}
                onChange={(e) => setFallbackModel(e.target.value)}
                className="w-full rounded-xl border px-3 py-2 font-mono-code"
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
              Pesan Otomatis Jika Semua API Key Habis (Gunakan {'{reset_wita}'})
            </label>
            <textarea
              rows={4}
              value={exhaustedMsg}
              onChange={(e) => setExhaustedMsg(e.target.value)}
              className="w-full rounded-xl border px-3 py-2 leading-relaxed"
              style={{
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            />
          </div>

          <button
            type="submit"
            className="btn-secondary inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer"
          >
            <span>Simpan Konfigurasi Model &amp; Pesan</span>
          </button>
        </form>
      </div>
    </div>
  );
};
