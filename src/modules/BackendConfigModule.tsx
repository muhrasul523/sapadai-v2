import React, { useState } from 'react';
import {
  Bot,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  RefreshCw,
  RotateCcw,
  Save,
  Shield,
  Wifi,
} from 'lucide-react';
import {
  GAS_CODE_GS_TEMPLATE,
  GOOGLE_SHEETS_SCHEMA_REFERENCE,
} from '../data/gasTemplate';
import { apiService } from '../services/apiService';
import type {
  BackendConfig,
  SuperAdminSuiteState,
  WaGatewaySettings,
} from '../types/sapadai';
import { downloadTextFile } from '../utils/formatters';

interface BackendConfigModuleProps {
  suite: SuperAdminSuiteState;
  onUpdateSuite: (updater: (prev: SuperAdminSuiteState) => SuperAdminSuiteState) => void;
  onReloadData: () => Promise<void>;
  onResetSampleData: () => void;
  onResetSuperAdminSuite: () => void;
  onToast: (msg: string) => void;
}

export const BackendConfigModule: React.FC<BackendConfigModuleProps> = ({
  suite,
  onUpdateSuite,
  onReloadData,
  onResetSampleData,
  onResetSuperAdminSuite,
  onToast,
}) => {
  const [config, setConfig] = useState<BackendConfig>(() => apiService.getConfig());
  const [gateway, setGateway] = useState<WaGatewaySettings>(() => ({ ...suite.gateway }));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [copied, setCopied] = useState(false);
  const [activeTab, setActiveTab] = useState<'gateway' | 'bot_rbac' | 'codegs' | 'sheets'>('gateway');

  const handleSaveGatewayAndGas = (e: React.FormEvent) => {
    e.preventDefault();
    const savedGas = apiService.saveConfig(config);
    setConfig(savedGas);
    onUpdateSuite((prev) => ({
      ...prev,
      gateway: { ...prev.gateway, ...gateway },
    }));
    onToast(
      savedGas.mode === 'gas'
        ? 'Pengaturan GAS, Wapisender Gateway & Grup Admin Bot tersimpan (Mode Live GAS).'
        : 'Pengaturan GAS, Wapisender Gateway & Grup Admin Bot tersimpan (Mode Simulasi Lokal).'
    );
  };

  const handleSaveBotRbac = (e: React.FormEvent) => {
    e.preventDefault();
    onUpdateSuite((prev) => ({
      ...prev,
      gateway: { ...prev.gateway, ...gateway },
    }));
    onToast('Pengaturan Balas Otomatis, Kata Pemicu, dan Akses Peran WA berhasil disimpan.');
  };

  const handleTestGas = async () => {
    setTesting(true);
    setTestResult(null);
    const res = await apiService.testGasConnection(config.gasEndpointUrl);
    setTestResult(res);
    setTesting(false);
  };

  const handleCopyCode = async () => {
    try {
      await navigator.clipboard.writeText(GAS_CODE_GS_TEMPLATE);
      setCopied(true);
      onToast('Seluruh kode Code.gs berhasil disalin ke clipboard.');
      setTimeout(() => setCopied(false), 2000);
    } catch {
      onToast('Gagal menyalin otomatis. Gunakan tombol Unduh Code.gs.');
    }
  };

  const inputStyle = {
    backgroundColor: 'var(--bg-surface-muted)',
    borderColor: 'var(--border-subtle)',
    color: 'var(--text-primary)',
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Gateway Wapisender, Pengaturan Bot &amp; Code.gs
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Pusat kendali Super Admin untuk koneksi Google Apps Script, gateway WA Wapisender, Grup Admin Bot terpusat, pemicu auto-reply, RBAC WhatsApp, dan template{' '}
          <span className="font-mono-code">Code.gs</span>.
        </p>
      </div>

      {/* Navigation Tabs */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1 rounded-xl border"
        style={{
          backgroundColor: 'var(--bg-surface-muted)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        {[
          { id: 'gateway', label: 'GAS, Wapisender & Grup Admin', icon: Database },
          { id: 'bot_rbac', label: 'Balas Otomatis & RBAC WA', icon: Bot },
          { id: 'codegs', label: 'Kode Code.gs Lengkap', icon: Code2 },
          { id: 'sheets', label: 'Skema 13 Sheet & Deploy GitHub', icon: Wifi },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                backgroundColor: activeTab === t.id ? 'var(--bg-surface)' : 'transparent',
                color: 'var(--text-primary)',
              }}
            >
              <Icon className="h-3.5 w-3.5" />
              <span>{t.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: GAS + WAPISENDER + CENTRALIZED ADMIN GROUP */}
      {activeTab === 'gateway' && (
        <form onSubmit={handleSaveGatewayAndGas} className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* GAS Connection */}
            <div className="surface-card p-5 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  1. Koneksi Google Apps Script (GAS)
                </h2>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--accent-primary)' }}>
                  {config.mode === 'gas' ? 'Mode Live GAS' : 'Mode Simulasi Lokal'}
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {(['mock', 'gas'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setConfig((prev) => ({ ...prev, mode: m }))}
                    className="rounded-xl border p-3 text-left cursor-pointer"
                    style={{
                      borderColor: config.mode === m ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: config.mode === m ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                    }}
                  >
                    <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                      {m === 'mock' ? 'Simulasi Lokal' : 'Live Google Apps Script'}
                    </div>
                    <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                      {m === 'mock' ? 'Uji langsung tanpa server GAS' : 'Sinkron ke Google Sheets & Wapisender'}
                    </div>
                  </button>
                ))}
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  URL Web App Google Apps Script (/exec)
                </label>
                <input
                  type="url"
                  value={config.gasEndpointUrl}
                  onChange={(e) => setConfig((prev) => ({ ...prev, gasEndpointUrl: e.target.value }))}
                  placeholder="https://script.google.com/macros/s/.../exec"
                  className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                  style={inputStyle}
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Admin Token (Script Properties)
                  </label>
                  <input
                    type="password"
                    value={config.apiToken}
                    onChange={(e) => setConfig((prev) => ({ ...prev, apiToken: e.target.value }))}
                    placeholder="ADMIN_TOKEN"
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    ID Folder Google Drive Lampiran
                  </label>
                  <input
                    type="text"
                    value={config.driveFolderId}
                    onChange={(e) => setConfig((prev) => ({ ...prev, driveFolderId: e.target.value }))}
                    placeholder="1AbCdEfGhIjKlMn..."
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
              </div>

              {testResult && (
                <div
                  className="rounded-xl p-3 text-xs font-medium border"
                  style={{
                    borderColor: testResult.ok ? 'var(--status-success)' : 'var(--status-danger)',
                    color: testResult.ok ? 'var(--status-success)' : 'var(--status-danger)',
                    backgroundColor: 'var(--bg-surface-muted)',
                  }}
                >
                  {testResult.message}
                </div>
              )}

              <div className="flex flex-wrap items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={handleTestGas}
                  disabled={testing}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <Wifi className="h-3.5 w-3.5" />
                  <span>{testing ? 'Menguji...' : 'Tes Ping GAS'}</span>
                </button>
                <button
                  type="button"
                  onClick={onReloadData}
                  className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>Sinkronkan Ulang</span>
                </button>
              </div>
            </div>

            {/* Wapisender Gateway ONLY */}
            <div className="surface-card p-5 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  2. Gateway WhatsApp — Wapisender
                </h2>
                <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                  Provider Tunggal Aktif
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Base URL Wapisender
                  </label>
                  <input
                    type="url"
                    value={gateway.wapisenderBaseUrl}
                    onChange={(e) => setGateway((g) => ({ ...g, wapisenderBaseUrl: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Device Key Wapisender
                  </label>
                  <input
                    type="text"
                    value={gateway.wapisenderDeviceKey}
                    onChange={(e) => setGateway((g) => ({ ...g, wapisenderDeviceKey: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Status API Key (Disimpan di Script Properties)
                  </label>
                  <input
                    type="text"
                    value={gateway.wapisenderApiKeyMasked}
                    onChange={(e) => setGateway((g) => ({ ...g, wapisenderApiKeyMasked: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Webhook Secret (Opsional)
                  </label>
                  <input
                    type="text"
                    value={gateway.webhookSecret}
                    onChange={(e) => setGateway((g) => ({ ...g, webhookSecret: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="space-y-2 pt-1">
                {[
                  {
                    key: 'smartReactionEnabled' as const,
                    label: 'Reaksi Pintar (⏳ saat AI berpikir → ✅ saat terkirim → otomatis hilang 2 menit setelah penanya membalas)',
                  },
                  {
                    key: 'simulateTyping' as const,
                    label: 'Simulasi mengetik + jeda aman pengiriman untuk mencegah spam',
                  },
                  {
                    key: 'priorityForAdmins' as const,
                    label: 'Prioritaskan antrean balasan dari nomor Admin & Super Admin',
                  },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gateway[opt.key]}
                      onChange={(e) => setGateway((g) => ({ ...g, [opt.key]: e.target.checked }))}
                      className="mt-0.5 rounded"
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>{opt.label}</span>
                  </label>
                ))}
              </div>
            </div>
          </div>

          {/* Centralized Admin Bot Group (ONLY configured here per Modul 08) */}
          <div className="surface-card p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  3. Grup Admin Bot &amp; Perintah Cek Kuota (Pengaturan Terpusat — 1 Lokasi)
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Grup khusus menerima laporan kuota otomatis &amp; merespons perintah cepat tanpa memakai token Gemini.
                </p>
              </div>
              <label className="inline-flex items-center gap-2 font-semibold cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                <input
                  type="checkbox"
                  checked={gateway.quotaNotifyEnabled}
                  onChange={(e) => setGateway((g) => ({ ...g, quotaNotifyEnabled: e.target.checked }))}
                />
                <span>Aktifkan Notifikasi Kuota ke Grup</span>
              </label>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Group JID Admin Bot (Raw ...@g.us)
                </label>
                <input
                  type="text"
                  value={gateway.adminGroupId}
                  onChange={(e) => setGateway((g) => ({ ...g, adminGroupId: e.target.value }))}
                  placeholder="120363044112233445@g.us"
                  className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nama Grup Admin Bot
                </label>
                <input
                  type="text"
                  value={gateway.adminGroupName}
                  onChange={(e) => setGateway((g) => ({ ...g, adminGroupName: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={inputStyle}
                />
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Kata Kunci Perintah Cek Kuota (pisahkan koma)
                </label>
                <input
                  type="text"
                  value={gateway.quotaCheckKeywords}
                  onChange={(e) => setGateway((g) => ({ ...g, quotaCheckKeywords: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                  style={inputStyle}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Mode Notifikasi Harian
                </label>
                <select
                  value={gateway.quotaNotifyMode}
                  onChange={(e) =>
                    setGateway((g) => ({ ...g, quotaNotifyMode: e.target.value as 'always' | 'low_only' }))
                  }
                  className="w-full rounded-xl border px-3 py-2.5"
                  style={inputStyle}
                >
                  <option value="low_only">Hanya saat sisa kuota menipis / habis</option>
                  <option value="always">Selalu kirim ringkasan harian terjadwal</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Ambang Batas Peringatan Kuota Menipis (%)
                </label>
                <input
                  type="number"
                  min={5}
                  max={80}
                  value={gateway.quotaLowThresholdPct}
                  onChange={(e) => setGateway((g) => ({ ...g, quotaLowThresholdPct: Number(e.target.value) }))}
                  className="w-full rounded-xl border px-3 py-2.5 tabular-nums"
                  style={inputStyle}
                />
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="submit"
              className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer"
            >
              <Save className="h-4 w-4" />
              <span>Simpan Pengaturan GAS, Wapisender &amp; Grup Admin</span>
            </button>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={onResetSampleData}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Data SAPADAI</span>
              </button>
              <button
                type="button"
                onClick={onResetSuperAdminSuite}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Reset Data Bot &amp; Grup</span>
              </button>
            </div>
          </div>
        </form>
      )}

      {/* TAB 2: AUTO-REPLY, TRIGGERS & WHATSAPP RBAC */}
      {activeTab === 'bot_rbac' && (
        <form onSubmit={handleSaveBotRbac} className="space-y-5 text-xs">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            {/* Auto-Reply & Trigger */}
            <div className="surface-card p-5 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Saklar Global Bot &amp; Kata Pemicu
                </h2>
                <label className="inline-flex items-center gap-2 font-bold cursor-pointer" style={{ color: gateway.botActive ? 'var(--status-success)' : 'var(--status-danger)' }}>
                  <input
                    type="checkbox"
                    checked={gateway.botActive}
                    onChange={(e) => setGateway((g) => ({ ...g, botActive: e.target.checked }))}
                  />
                  <span>{gateway.botActive ? 'BOT AKTIF' : 'BOT NONAKTIF'}</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Kata Pemicu Grup WA (Trigger Keyword)
                </label>
                <input
                  type="text"
                  value={gateway.triggerKeyword}
                  onChange={(e) => setGateway((g) => ({ ...g, triggerKeyword: e.target.value }))}
                  placeholder="Contoh: bot, sapadai, @bot"
                  className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                  style={inputStyle}
                />
                <p className="mt-1 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Di grup WA, bot hanya merespons jika pesan diawali kata pemicu (atau me-reply pesan bot sebelumnya). Di chat pribadi, bot merespons langsung.
                </p>
              </div>

              <div className="space-y-2">
                {[
                  { key: 'smalltalkEnabled' as const, label: 'Balas otomatis sapaan/salam ringan (0-Token tanpa panggil Gemini)' },
                  { key: 'answerCacheEnabled' as const, label: 'Aktifkan Answer Cache (pertanyaan identik dibalas instan dari cache)' },
                  { key: 'followupMemoryEnabled' as const, label: 'Aktifkan Memori Percakapan Singkat (memahami pertanyaan lanjutan)' },
                ].map((opt) => (
                  <label key={opt.key} className="flex items-start gap-2.5 cursor-pointer">
                    <input
                      type="checkbox"
                      checked={gateway[opt.key]}
                      onChange={(e) => setGateway((g) => ({ ...g, [opt.key]: e.target.checked }))}
                      className="mt-0.5 rounded"
                    />
                    <span style={{ color: 'var(--text-secondary)' }}>{opt.label}</span>
                  </label>
                ))}
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Pesan Fallback Saat Tidak Ditemukan di Dokumen
                </label>
                <textarea
                  rows={3}
                  value={gateway.notFoundMessage}
                  onChange={(e) => setGateway((g) => ({ ...g, notFoundMessage: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2"
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Pesan Saat Terkena Rate Limit / Cooldown
                </label>
                <textarea
                  rows={2}
                  value={gateway.rateLimitMessage}
                  onChange={(e) => setGateway((g) => ({ ...g, rateLimitMessage: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2"
                  style={inputStyle}
                />
              </div>
            </div>

            {/* 3-Tier WhatsApp RBAC */}
            <div className="surface-card p-5 lg:col-span-6 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Shield className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Akses Peran WhatsApp (3-Tier RBAC &amp; Anti-Spam)
                  </h2>
                </div>
                <label className="inline-flex items-center gap-1.5 font-semibold cursor-pointer">
                  <input
                    type="checkbox"
                    checked={gateway.accessRestrictionEnabled}
                    onChange={(e) =>
                      setGateway((g) => ({ ...g, accessRestrictionEnabled: e.target.checked }))
                    }
                  />
                  <span>Batasi Publik</span>
                </label>
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor Super Admin WA (Tanpa Batas · pisahkan koma, format 628...)
                </label>
                <input
                  type="text"
                  value={gateway.superAdminNumbers}
                  onChange={(e) => setGateway((g) => ({ ...g, superAdminNumbers: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2 font-mono-code"
                  style={inputStyle}
                />
              </div>

              <div>
                <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                  Nomor Admin / Pengurus WA (Kuota Longgar · pisahkan koma)
                </label>
                <input
                  type="text"
                  value={gateway.adminNumbers}
                  onChange={(e) => setGateway((g) => ({ ...g, adminNumbers: e.target.value }))}
                  className="w-full rounded-xl border px-3 py-2 font-mono-code"
                  style={inputStyle}
                />
              </div>

              <div className="grid grid-cols-2 gap-3 pt-1">
                <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Batas Tier Admin
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Kata</label>
                      <input type="number" value={gateway.adminMaxWords} onChange={(e) => setGateway((g) => ({ ...g, adminMaxWords: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Req</label>
                      <input type="number" value={gateway.adminMaxRequests} onChange={(e) => setGateway((g) => ({ ...g, adminMaxRequests: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Jeda (dtk)</label>
                      <input type="number" value={gateway.adminCooldownSeconds} onChange={(e) => setGateway((g) => ({ ...g, adminCooldownSeconds: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Chunk</label>
                      <input type="number" value={gateway.adminMaxChunks} onChange={(e) => setGateway((g) => ({ ...g, adminMaxChunks: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                  </div>
                </div>

                <div className="rounded-xl border p-3.5 space-y-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                    Batas Tier Umum / Dai
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Kata</label>
                      <input type="number" value={gateway.publicMaxWords} onChange={(e) => setGateway((g) => ({ ...g, publicMaxWords: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Req</label>
                      <input type="number" value={gateway.publicMaxRequests} onChange={(e) => setGateway((g) => ({ ...g, publicMaxRequests: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Jeda (dtk)</label>
                      <input type="number" value={gateway.publicCooldownSeconds} onChange={(e) => setGateway((g) => ({ ...g, publicCooldownSeconds: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                    <div>
                      <label className="block text-[10px] mb-0.5" style={{ color: 'var(--text-muted)' }}>Maks Chunk</label>
                      <input type="number" value={gateway.publicMaxChunks} onChange={(e) => setGateway((g) => ({ ...g, publicMaxChunks: Number(e.target.value) }))} className="w-full rounded-lg border px-2 py-1.5 tabular-nums" style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }} />
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>

          <button
            type="submit"
            className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold cursor-pointer"
          >
            <Save className="h-4 w-4" />
            <span>Simpan Aturan Bot &amp; RBAC WA</span>
          </button>
        </form>
      )}

      {/* TAB 3: CODE.GS COMPLETE TEMPLATE */}
      {activeTab === 'codegs' && (
        <div className="surface-card overflow-hidden">
          <div
            className="px-5 py-4 border-b flex flex-wrap items-center justify-between gap-3"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div>
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Template Produksi <span className="font-mono-code">Code.gs</span> (SAPADAI + Wapisender + AI RAG)
              </h2>
              <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                Mencakup 13 sheet dinamis, LockService anti-bentrok, validasi array phones, raw groupJid, reaksi pintar, &amp; rotasi Multi-Key Gemini.
              </p>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handleCopyCode}
                className="btn-secondary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-semibold cursor-pointer"
              >
                {copied ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                <span>{copied ? 'Tersalin' : 'Salin Code.gs'}</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextFile('Code.gs', GAS_CODE_GS_TEMPLATE)}
                className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
              >
                <Download className="h-3.5 w-3.5" />
                <span>Unduh Code.gs</span>
              </button>
            </div>
          </div>
          <pre
            className="p-5 overflow-x-auto text-[11px] leading-relaxed font-mono-code max-h-[560px]"
            style={{
              backgroundColor: 'var(--bg-surface-muted)',
              color: 'var(--text-primary)',
            }}
          >
            {GAS_CODE_GS_TEMPLATE}
          </pre>
        </div>
      )}

      {/* TAB 4: 13 SHEETS SCHEMA + ANTI-404 GITHUB PAGES CHECKLIST */}
      {activeTab === 'sheets' && (
        <div className="space-y-5">
          <div className="surface-card p-5 space-y-3 text-xs">
            <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              Checklist Deploy GitHub Pages Anti-404 &amp; Anti-Blank-Screen (Sudah Terpasang Otomatis)
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3" style={{ color: 'var(--text-secondary)' }}>
              <div className="rounded-xl border p-3.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>1. Konfigurasi Build &amp; Workflow</div>
                <p>
                  <span className="font-mono-code">vite.config.ts</span> sudah memakai <span className="font-mono-code">base: &apos;./&apos;</span>,{' '}
                  <span className="font-mono-code">.github/workflows/deploy.yml</span> memakai Node 22 +{' '}
                  <span className="font-mono-code">npm install --legacy-peer-deps</span> + <span className="font-mono-code">deploy-pages@v4</span>.
                </p>
              </div>
              <div className="rounded-xl border p-3.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>2. Pengaturan di Repository GitHub</div>
                <p>
                  Buka <strong>Settings → Pages → Source</strong>, pilih <strong>GitHub Actions</strong> (bukan Deploy from a branch). File{' '}
                  <span className="font-mono-code">public/404.html</span> dan <span className="font-mono-code">ErrorBoundary</span> sudah aktif mencegah layar kosong &amp; 404.
                </p>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {GOOGLE_SHEETS_SCHEMA_REFERENCE.map((s) => (
              <div key={s.sheetName} className="surface-card p-4 space-y-2 text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono-code font-bold text-sm" style={{ color: 'var(--accent-primary)' }}>
                    {s.sheetName}
                  </span>
                  <span className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                    {s.category} · {s.headers.length} kolom
                  </span>
                </div>
                <p style={{ color: 'var(--text-secondary)' }}>{s.purpose}</p>
                <div
                  className="rounded-lg p-2.5 font-mono-code text-[10px] leading-relaxed break-words"
                  style={{
                    backgroundColor: 'var(--bg-surface-muted)',
                    color: 'var(--text-muted)',
                  }}
                >
                  {s.headers.join(' | ')}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
};
