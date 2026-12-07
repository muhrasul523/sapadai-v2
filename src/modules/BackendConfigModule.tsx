import React, { useState } from 'react';
import {
  Bot,
  Check,
  Code2,
  Copy,
  Database,
  Download,
  Mail,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  Shield,
  Sparkles,
  Wifi,
} from 'lucide-react';
import {
  ALL_LOADER_VARIANTS,
  SmartLoader,
} from '../components/SmartLoader';
import { SmoothTabPanel } from '../components/SmoothTransition';
import {
  GAS_CODE_GS_TEMPLATE,
  GOOGLE_SHEETS_SCHEMA_REFERENCE,
} from '../data/gasTemplate';
import { apiService } from '../services/apiService';
import {
  DEFAULT_EMAIL_ALIAS,
  DEFAULT_SENDER_NAME,
  sendDualNotification,
} from '../services/notificationService';
import type {
  BackendConfig,
  NotificationLogEntry,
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
  const [gateway, setGateway] = useState<WaGatewaySettings>(() => ({
    ...suite.gateway,
    emailNotificationEnabled: suite.gateway.emailNotificationEnabled ?? true,
    emailSenderAlias: suite.gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS,
    emailSenderName: suite.gateway.emailSenderName || DEFAULT_SENDER_NAME,
    passwordTokenTtlMinutes: suite.gateway.passwordTokenTtlMinutes || 5,
    notifyEmailOnReport: suite.gateway.notifyEmailOnReport ?? true,
    notifyEmailOnLeave: suite.gateway.notifyEmailOnLeave ?? true,
    notifyEmailOnKafalah: suite.gateway.notifyEmailOnKafalah ?? true,
  }));
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [testingEmail, setTestingEmail] = useState(false);
  const [testEmailTarget, setTestEmailTarget] = useState('lajnahdai.dpp@gmail.com');
  const [testWaTarget, setTestWaTarget] = useState('628114410001');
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
        ? 'Pengaturan GAS, Wapisender, Email Alias & Grup Admin tersimpan (Mode Live GAS).'
        : 'Pengaturan GAS, Wapisender, Email Alias & Grup Admin tersimpan (Mode Simulasi Lokal).'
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

  const handleTestDualEmailWa = async () => {
    setTestingEmail(true);
    const res = await sendDualNotification({
      recipientName: 'Super Admin SAPADAI',
      recipientEmail: testEmailTarget.trim() || DEFAULT_EMAIL_ALIAS,
      recipientWa: testWaTarget.trim() || '628114410001',
      subject: '[SAPADAI] Uji Notifikasi Email Resmi & WhatsApp',
      bodyText: `Assalamualaikum. Ini adalah uji koneksi notifikasi resmi SAPADAI menggunakan alias pengirim ${gateway.emailSenderAlias || DEFAULT_EMAIL_ALIAS} dan gateway Wapisender.`,
      category: 'Uji Notifikasi',
      gateway,
    });
    setTestingEmail(false);
    onUpdateSuite((prev) => ({
      ...prev,
      notificationLogs: [res.logEntry, ...(prev.notificationLogs || [])].slice(0, 60),
    }));
    onToast(
      `Uji notifikasi tercatat (${res.logEntry.status}) dari alias ${res.logEntry.senderAlias} ke ${res.logEntry.recipientEmail} & WA ${res.logEntry.recipientWa}.`
    );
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

  const recentNotifications: NotificationLogEntry[] = (suite.notificationLogs || []).slice(0, 5);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-extrabold tracking-tight" style={{ color: 'var(--text-primary)' }}>
          Gateway Wapisender, Notifikasi Email, Bot &amp; Code.gs
        </h1>
        <p className="mt-1 text-sm" style={{ color: 'var(--text-secondary)' }}>
          Pusat kendali Super Admin untuk koneksi GAS, Wapisender, alias email{' '}
          <span className="font-mono-code font-semibold">{gateway.emailSenderAlias}</span>, token sandi 5 menit, Grup Admin Bot, dan deploy GitHub Pages{' '}
          <span className="font-mono-code">sapadai.duwd.web.id</span>.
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
          { id: 'gateway', label: 'GAS, Wapisender & Email Alias', icon: Database },
          { id: 'bot_rbac', label: 'Balas Otomatis & RBAC WA', icon: Bot },
          { id: 'codegs', label: 'Kode Code.gs Lengkap', icon: Code2 },
          { id: 'sheets', label: 'Deploy Domain, 13 Sheet & Loader', icon: Wifi },
        ].map((t) => {
          const Icon = t.icon;
          return (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id as typeof activeTab)}
              className="inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap transition-colors"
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

      <SmoothTabPanel tabKey={activeTab}>
        {/* TAB 1: GAS + WAPISENDER + EMAIL ALIAS + CENTRALIZED ADMIN GROUP */}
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
                      className="rounded-xl border p-3 text-left cursor-pointer transition-colors"
                      style={{
                        borderColor: config.mode === m ? 'var(--accent-primary)' : 'var(--border-subtle)',
                        backgroundColor: config.mode === m ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                      }}
                    >
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {m === 'mock' ? 'Simulasi Lokal' : 'Live Google Apps Script'}
                      </div>
                      <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-secondary)' }}>
                        {m === 'mock' ? 'Uji langsung tanpa server GAS' : 'Sinkron ke Sheets, Email & Wapisender'}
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

                {testing && (
                  <SmartLoader variant="wifi" size="sm" label="Menghubungi endpoint Google Apps Script..." />
                )}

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
                      Status API Key (Script Properties)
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

            {/* 3. EMAIL NOTIFICATIONS (ALIAS lajnahdai.dpp@gmail.com) & 5-MINUTE OTP */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Mail className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      3. Notifikasi Email Resmi &amp; Token Keamanan Sandi (5 Menit)
                    </h2>
                    <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                      Notifikasi ganti sandi, verifikasi laporan, kafalah, &amp; perizinan dikirim serentak ke WhatsApp + Email menggunakan alias resmi.
                    </p>
                  </div>
                </div>
                <label className="inline-flex items-center gap-2 font-semibold cursor-pointer" style={{ color: 'var(--text-primary)' }}>
                  <input
                    type="checkbox"
                    checked={gateway.emailNotificationEnabled}
                    onChange={(e) => setGateway((g) => ({ ...g, emailNotificationEnabled: e.target.checked }))}
                  />
                  <span>Aktifkan Notifikasi Email</span>
                </label>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Alias Pengirim Email (Gmail Send-As)
                  </label>
                  <input
                    type="email"
                    value={gateway.emailSenderAlias}
                    onChange={(e) => setGateway((g) => ({ ...g, emailSenderAlias: e.target.value }))}
                    placeholder="lajnahdai.dpp@gmail.com"
                    className="w-full rounded-xl border px-3 py-2.5 font-mono-code"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Nama Tampilan Pengirim Email
                  </label>
                  <input
                    type="text"
                    value={gateway.emailSenderName}
                    onChange={(e) => setGateway((g) => ({ ...g, emailSenderName: e.target.value }))}
                    className="w-full rounded-xl border px-3 py-2.5"
                    style={inputStyle}
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1" style={{ color: 'var(--text-primary)' }}>
                    Masa Berlaku Token Sandi (Menit)
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    value={gateway.passwordTokenTtlMinutes}
                    onChange={(e) => setGateway((g) => ({ ...g, passwordTokenTtlMinutes: Number(e.target.value) || 5 }))}
                    className="w-full rounded-xl border px-3 py-2.5 tabular-nums font-bold"
                    style={inputStyle}
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-x-6 gap-y-2 pt-1">
                {[
                  { key: 'notifyEmailOnReport' as const, label: 'Kirim Email + WA saat Laporan Diverifikasi / Revisi' },
                  { key: 'notifyEmailOnKafalah' as const, label: 'Kirim Email + WA saat Kafalah Tersalurkan' },
                  { key: 'notifyEmailOnLeave' as const, label: 'Kirim Email + WA saat Pengajuan Izin/Cuti Diputuskan' },
                ].map((opt) => (
                  <label key={opt.key} className="inline-flex items-center gap-2 cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                    <input
                      type="checkbox"
                      checked={gateway[opt.key]}
                      onChange={(e) => setGateway((g) => ({ ...g, [opt.key]: e.target.checked }))}
                    />
                    <span>{opt.label}</span>
                  </label>
                ))}
              </div>

              {/* Test Dual Notification Row */}
              <div
                className="rounded-xl border p-3.5 space-y-3"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
              >
                <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                  Uji Kirim Notifikasi Email ({gateway.emailSenderAlias}) &amp; WhatsApp
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                  <input
                    type="email"
                    value={testEmailTarget}
                    onChange={(e) => setTestEmailTarget(e.target.value)}
                    placeholder="Email tujuan uji"
                    className="rounded-xl border px-3 py-2 font-mono-code"
                    style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }}
                  />
                  <input
                    type="text"
                    value={testWaTarget}
                    onChange={(e) => setTestWaTarget(e.target.value)}
                    placeholder="WA tujuan uji (628...)"
                    className="rounded-xl border px-3 py-2 font-mono-code"
                    style={{ ...inputStyle, backgroundColor: 'var(--bg-surface)' }}
                  />
                  <button
                    type="button"
                    disabled={testingEmail}
                    onClick={handleTestDualEmailWa}
                    className="btn-secondary inline-flex items-center justify-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold cursor-pointer"
                  >
                    {testingEmail ? (
                      <SmartLoader variant="percent" size="sm" label="Mengirim..." />
                    ) : (
                      <>
                        <Send className="h-3.5 w-3.5" />
                        <span>Kirim Uji Email + WA</span>
                      </>
                    )}
                  </button>
                </div>

                {recentNotifications.length > 0 && (
                  <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Riwayat Notifikasi Email + WA Terbaru
                    </div>
                    {recentNotifications.map((n) => (
                      <div key={n.id} className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                        <span style={{ color: 'var(--text-primary)' }}>
                          <strong>{n.category}</strong> · {n.recipientName} ({n.recipientEmail})
                        </span>
                        <span className="font-mono-code" style={{ color: 'var(--text-muted)' }}>
                          {n.timestampWita} · {n.status}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>

            {/* 4. Centralized Admin Bot Group (ONLY configured here per Modul 08) */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    4. Grup Admin Bot &amp; Perintah Cek Kuota (Pengaturan Terpusat — 1 Lokasi)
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
                <span>Simpan Pengaturan GAS, Wapisender, Email &amp; Grup Admin</span>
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
                  Template Produksi <span className="font-mono-code">Code.gs</span> (SAPADAI + Wapisender + Email Alias + Token 5 Menit)
                </h2>
                <p className="text-xs" style={{ color: 'var(--text-muted)' }}>
                  Mencakup 13 sheet dinamis, LockService, pengiriman Email via alias <span className="font-mono-code">lajnahdai.dpp@gmail.com</span>, dan OTP 5 menit (CacheService 300 detik).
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

        {/* TAB 4: CUSTOM DOMAIN ANTI-404 CHECKLIST + 11 SMARTLOADERS + 13 SHEETS SCHEMA */}
        {activeTab === 'sheets' && (
          <div className="space-y-5">
            {/* Custom Domain Anti-404 */}
            <div className="surface-card p-5 space-y-3 text-xs">
              <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Solusi Anti-404 GitHub Pages untuk Domain Kustom <span className="font-mono-code">sapadai.duwd.web.id</span>
              </h2>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3" style={{ color: 'var(--text-secondary)' }}>
                <div className="rounded-xl border p-3.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>1. File CNAME &amp; .nojekyll Otomatis</div>
                  <p>
                    File <span className="font-mono-code">public/CNAME</span> (<span className="font-mono-code">sapadai.duwd.web.id</span>) dan{' '}
                    <span className="font-mono-code">public/.nojekyll</span> kini ikut terbawa otomatis ke folder <span className="font-mono-code">dist/</span> pada setiap build GitHub Actions (branch <span className="font-mono-code">main</span> &amp; <span className="font-mono-code">master</span>).
                  </p>
                </div>
                <div className="rounded-xl border p-3.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>2. Pengaturan GitHub Repository</div>
                  <p>
                    Buka <strong>Settings → Pages</strong>: pastikan <strong>Source = GitHub Actions</strong>, lalu masukkan{' '}
                    <span className="font-mono-code">sapadai.duwd.web.id</span> di kolom <strong>Custom domain</strong> dan klik Save. Jalankan workflow di tab <strong>Actions</strong> hingga centang hijau.
                  </p>
                </div>
                <div className="rounded-xl border p-3.5 space-y-1.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}>
                  <div className="font-bold" style={{ color: 'var(--text-primary)' }}>3. Record DNS Domain</div>
                  <p>
                    Pada panel DNS <span className="font-mono-code">duwd.web.id</span>, pastikan terdapat record <strong>CNAME</strong> host{' '}
                    <span className="font-mono-code">sapadai</span> mengarah ke <span className="font-mono-code">&lt;username&gt;.github.io</span> lalu aktifkan <strong>Enforce HTTPS</strong>.
                  </p>
                </div>
              </div>
            </div>

            {/* 11 Rotating SmartLoader Variants Showcase */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex items-center gap-2">
                <Sparkles className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h2 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Sistem 11 Variasi Loading Dinamis (Bergantian per Dai &amp; Waktu)
                  </h2>
                  <p className="text-xs" style={{ color: 'var(--text-secondary)' }}>
                    SAPADAI memutar jenis animasi loading sesuai konteks (jaringan, token 5 menit, AI RAG, batch WA, &amp; perpindahan halaman) dan ID Dai agar pengalaman terasa hidup dan halus.
                  </p>
                </div>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {ALL_LOADER_VARIANTS.map((v) => (
                  <div
                    key={v.id}
                    className="rounded-xl border p-3.5 flex flex-col justify-between gap-3"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-surface-muted)' }}
                  >
                    <div className="min-h-[44px] flex items-center">
                      <SmartLoader
                        variant={v.id}
                        size="sm"
                        percent={v.id === 'percent' ? 76 : undefined}
                        label={v.id === 'percent' ? 'Sinkronisasi' : undefined}
                      />
                    </div>
                    <div className="text-xs">
                      <div className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        {v.label}
                      </div>
                      <div className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {v.idealFor}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* 13 Google Sheets Schema */}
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
      </SmoothTabPanel>
    </div>
  );
};
