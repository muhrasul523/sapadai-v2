import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ModalOverlayPortal } from '../../components/AppModal';
import {
  CheckCircle2,
  Copy,
  KeyRound,
  Loader2,
  LogOut,
  Plus,
  QrCode,
  RefreshCw,
  Settings,
  Sliders,
  Smartphone,
  Star,
  Trash2,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { apiService } from '../../services/apiService';
import type {
  WaDeviceItem,
  WaDeviceSettings,
  WaGatewayMeta,
} from '../../types/sapadai';

interface WaConnectWAGateTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  isSuperAdmin: boolean;
  devices: WaDeviceItem[];
  activeSessionId: string;
  quota?: { used: number; max: number };
  gatewayMeta?: WaGatewayMeta;
  configured: boolean;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onSelectActiveSession: (sessionId: string) => Promise<void>;
  onToast: (msg: string) => void;
}

export const WaConnectWAGateTab: React.FC<WaConnectWAGateTabProps> = ({
  actor,
  isSuperAdmin,
  devices,
  activeSessionId,
  quota,
  gatewayMeta,
  configured,
  loading,
  onRefresh,
  onSelectActiveSession,
  onToast,
}) => {
  // Connect / Add Device Modal
  const [connectModalOpen, setConnectModalOpen] = useState(false);
  const [connectMode, setConnectMode] = useState<'qr' | 'pairing'>('qr');
  const [formSessionId, setFormSessionId] = useState('');
  const [formDeviceName, setFormDeviceName] = useState('WA SAPADAI');
  const [formPhone, setFormPhone] = useState('');
  const [startingSession, setStartingSession] = useState(false);
  const [activeConnectSid, setActiveConnectSid] = useState('');
  const [qrImage, setQrImage] = useState('');
  const [pairingCode, setPairingCode] = useState('');
  const [connectStatusMsg, setConnectStatusMsg] = useState('');
  const [connectError, setConnectError] = useState('');
  const pollTimerRef = useRef<number | null>(null);

  // Quick WAGate API Config Modal (Super Admin Only)
  const [apiModalOpen, setApiModalOpen] = useState(false);
  const [apiBaseUrl, setApiBaseUrl] = useState('https://api.wa.wadahdigital.web.id');
  const [apiToken, setApiToken] = useState('');
  const [apiDefaultSid, setApiDefaultSid] = useState('');
  const [savingApi, setSavingApi] = useState(false);

  // Device Settings Modal (autoRead, typingIndicator, alwaysOnline)
  const [settingsModalSid, setSettingsModalSid] = useState<string | null>(null);
  const [deviceSettings, setDeviceSettings] = useState<WaDeviceSettings>({
    autoRead: false,
    typingIndicator: true,
    alwaysOnline: false,
  });
  const [loadingSettings, setLoadingSettings] = useState(false);
  const [savingSettings, setSavingSettings] = useState(false);

  // Confirm Logout / Delete Modal
  const [confirmAction, setConfirmAction] = useState<{
    sessionId: string;
    name: string;
    command: 'logout' | 'delete';
  } | null>(null);
  const [runningActionSid, setRunningActionSid] = useState('');

  const stopPolling = useCallback(() => {
    if (pollTimerRef.current !== null) {
      window.clearInterval(pollTimerRef.current);
      pollTimerRef.current = null;
    }
  }, []);

  useEffect(() => {
    return () => stopPolling();
  }, [stopPolling]);

  // Auto-poll device connection every 3 seconds while Connect Modal is active with a sessionId
  useEffect(() => {
    if (!connectModalOpen || !activeConnectSid) {
      stopPolling();
      return;
    }
    stopPolling();
    pollTimerRef.current = window.setInterval(async () => {
      const res = await apiService.waGetStatus({ ...actor, sessionId: activeConnectSid });
      if (res.connected) {
        stopPolling();
        setConnectStatusMsg(`Terhubung! Nomor ${res.phone || activeConnectSid} berhasil ditautkan.`);
        onToast(`Perangkat WhatsApp (${res.phone || activeConnectSid}) berhasil terhubung.`);
        await onRefresh();
        window.setTimeout(() => {
          setConnectModalOpen(false);
          setActiveConnectSid('');
          setQrImage('');
          setPairingCode('');
        }, 1200);
      } else {
        if (res.qrCode && connectMode === 'qr') setQrImage(res.qrCode);
        if (res.pairingCode && connectMode === 'pairing') setPairingCode(res.pairingCode);
      }
    }, 3000);
    return () => stopPolling();
  }, [connectModalOpen, activeConnectSid, connectMode, actor, onRefresh, onToast, stopPolling]);

  const openAddDeviceModal = (existing?: WaDeviceItem) => {
    stopPolling();
    setConnectError('');
    setConnectStatusMsg('');
    setQrImage('');
    setPairingCode('');
    if (existing) {
      setFormSessionId(existing.sessionId);
      setFormDeviceName(existing.name || 'WA SAPADAI');
      setFormPhone(existing.phone || '');
      setActiveConnectSid('');
    } else {
      setFormSessionId('');
      setFormDeviceName(`WA SAPADAI ${devices.length + 1}`);
      setFormPhone('');
      setActiveConnectSid('');
    }
    setConnectMode('qr');
    setConnectModalOpen(true);
  };

  const handleStartConnect = async () => {
    setConnectError('');
    setConnectStatusMsg('');
    if (connectMode === 'pairing' && !formPhone.trim()) {
      setConnectError('Masukkan nomor WhatsApp perangkat (contoh: 6281234567890) untuk membuat Kode 8 Digit.');
      return;
    }
    setStartingSession(true);
    try {
      const res = await apiService.waStartSession({
        sessionId: formSessionId.trim() || undefined,
        name: formDeviceName.trim() || 'WA SAPADAI',
        phoneNumber: connectMode === 'pairing' ? formPhone.trim() : undefined,
        setAsActive: true,
        ...actor,
      });
      if (!res.ok) {
        setConnectError(res.error || 'Gagal memulai sesi perangkat WhatsApp.');
        return;
      }
      if (res.sessionId) {
        setFormSessionId(res.sessionId);
        setActiveConnectSid(res.sessionId);
      }
      if (res.connected) {
        setConnectStatusMsg('Perangkat sudah terhubung!');
        onToast('Perangkat WhatsApp sudah terhubung.');
        await onRefresh();
        setConnectModalOpen(false);
        return;
      }
      if (res.qrImage || res.qrCode) setQrImage(res.qrImage || res.qrCode || '');
      if (res.pairingCode) setPairingCode(res.pairingCode);
      setConnectStatusMsg(
        res.message ||
          (connectMode === 'pairing'
            ? 'Masukkan kode 8 digit di WhatsApp HP -> Perangkat Tertaut.'
            : 'Pindai QR Code dari WhatsApp HP -> Perangkat Tertaut.')
      );
      await onRefresh();
    } finally {
      setStartingSession(false);
    }
  };

  const openApiConfigModal = () => {
    setApiBaseUrl(gatewayMeta?.baseUrl || 'https://api.wa.wadahdigital.web.id');
    setApiToken('');
    setApiDefaultSid(activeSessionId || '');
    setApiModalOpen(true);
  };

  const handleSaveApiConfig = async () => {
    if (!apiBaseUrl.trim().startsWith('https://')) {
      onToast('URL server WAGate harus menggunakan https://');
      return;
    }
    setSavingApi(true);
    try {
      const res = await apiService.saveGatewayConfigToGas({
        wapisenderBaseUrl: apiBaseUrl.trim(),
        wapisenderApiKey: apiToken.trim(),
        wapisenderDeviceKey: apiDefaultSid.trim(),
      });
      if (res.ok) {
        onToast(res.message || 'Konfigurasi WAGate berhasil disimpan di server.');
        setApiModalOpen(false);
        setApiToken('');
        await onRefresh();
      } else {
        onToast(res.message || 'Gagal menyimpan konfigurasi WAGate.');
      }
    } finally {
      setSavingApi(false);
    }
  };

  const openDeviceSettings = async (sessionId: string) => {
    setSettingsModalSid(sessionId);
    setLoadingSettings(true);
    try {
      const res = await apiService.waGetDeviceSettings(sessionId, actor);
      if (res.ok && res.settings) {
        setDeviceSettings(res.settings);
      }
    } finally {
      setLoadingSettings(false);
    }
  };

  const handleSaveDeviceSettings = async () => {
    if (!settingsModalSid) return;
    setSavingSettings(true);
    try {
      const res = await apiService.waSaveDeviceSettings({
        sessionId: settingsModalSid,
        ...deviceSettings,
        ...actor,
      });
      if (res.ok) {
        onToast('Pengaturan perangkat WhatsApp berhasil disimpan.');
        setSettingsModalSid(null);
      } else {
        onToast(res.error || 'Gagal menyimpan pengaturan perangkat.');
      }
    } finally {
      setSavingSettings(false);
    }
  };

  const executeDeviceAction = async () => {
    if (!confirmAction) return;
    setRunningActionSid(confirmAction.sessionId);
    try {
      const res = await apiService.waDeviceAction(confirmAction.command, {
        ...actor,
        sessionId: confirmAction.sessionId,
      });
      if (res.ok) {
        onToast(res.message || 'Perintah perangkat berhasil dijalankan.');
        setConfirmAction(null);
        await onRefresh();
      } else {
        onToast(res.error || 'Gagal menjalankan perintah perangkat.');
      }
    } finally {
      setRunningActionSid('');
    }
  };

  const connectedCount = devices.filter((d) => d.connected).length;

  return (
    <div className="space-y-4">
      {/* Header & Quick Actions */}
      <div className="surface-card p-4 sm:p-5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="min-w-0">
            <h3 className="text-base font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              <Smartphone className="w-5 h-5 text-[#00a884]" />
              Perangkat & Koneksi WhatsApp (WAGate)
            </h3>
            <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
              Tautkan nomor WhatsApp langsung di SAPADAI melalui Scan QR atau Kode 8 Digit tanpa pindah aplikasi.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {isSuperAdmin && (
              <button
                type="button"
                onClick={openApiConfigModal}
                className="btn-secondary text-xs"
              >
                <KeyRound className="w-3.5 h-3.5" />
                {configured ? 'Token WAGate' : 'Atur Token WAGate'}
              </button>
            )}
            <button
              type="button"
              onClick={() => void onRefresh()}
              disabled={loading}
              className="btn-secondary text-xs"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              Segarkan
            </button>
            <button
              type="button"
              onClick={() => openAddDeviceModal()}
              disabled={!configured}
              className="btn-primary text-xs"
              style={{ backgroundColor: '#00a884', color: '#ffffff' }}
            >
              <Plus className="w-4 h-4" />
              Tambah / Konek WA
            </button>
          </div>
        </div>

        {/* Summary Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-4">
          <div className="surface-muted p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Server Gateway
            </div>
            <div className="mt-1 flex items-center gap-2 text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
              <span
                className={`w-2 h-2 rounded-full shrink-0 ${configured ? 'bg-[#25d366]' : 'bg-amber-500'}`}
              />
              <span className="truncate">{gatewayMeta?.baseUrl || 'https://api.wa.wadahdigital.web.id'}</span>
            </div>
            <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Token: {configured ? (gatewayMeta?.apiKeyMasked || 'Tersimpan aman di server') : 'Belum diatur'}
            </div>
          </div>

          <div className="surface-muted p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Status Koneksi
            </div>
            <div className="mt-1 text-lg font-bold flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
              {connectedCount} / {devices.length}
              <span className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                perangkat online
              </span>
            </div>
          </div>

          <div className="surface-muted p-3">
            <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
              Kuota Perangkat
            </div>
            <div className="mt-1 flex items-center justify-between text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
              <span>{quota?.used ?? devices.length} terpakai</span>
              <span style={{ color: 'var(--text-muted)' }}>
                Maks: {quota?.max && quota.max > 0 ? quota.max : '—'}
              </span>
            </div>
            {quota && quota.max > 0 && (
              <div className="mt-1.5 h-1.5 w-full rounded-full overflow-hidden bg-black/10 dark:bg-white/10">
                <div
                  className="h-full rounded-full bg-[#00a884] transition-all"
                  style={{ width: `${Math.min(100, Math.round((quota.used / quota.max) * 100))}%` }}
                />
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Unconfigured Banner */}
      {!configured && (
        <div
          className="rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--semantic-warning-bg)',
            borderColor: 'var(--semantic-warning-border)',
            color: 'var(--semantic-warning-text)',
          }}
        >
          <div className="text-xs leading-relaxed">
            <div className="font-bold text-sm mb-0.5">Token WAGate Belum Diatur</div>
            Masukkan <strong>Token Aplikasi / Perangkat WAGate</strong> untuk mengaktifkan koneksi WhatsApp, Obrolan WA, Cek Nomor Aktif, Audit Grup, dan Broadcast.
          </div>
          {isSuperAdmin && (
            <button
              type="button"
              onClick={openApiConfigModal}
              className="btn-primary text-xs shrink-0"
            >
              <KeyRound className="w-3.5 h-3.5" />
              Masukkan Token WAGate
            </button>
          )}
        </div>
      )}

      {/* Devices Grid */}
      {configured && (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {devices.length === 0 ? (
            <div className="md:col-span-2 xl:col-span-3 surface-card p-8 text-center">
              <Smartphone className="w-10 h-10 mx-auto mb-2 opacity-40" style={{ color: 'var(--text-muted)' }} />
              <div className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                Belum ada perangkat WhatsApp terdaftar
              </div>
              <p className="text-xs mt-1 max-w-md mx-auto" style={{ color: 'var(--text-muted)' }}>
                Klik tombol <strong>Tambah / Konek WA</strong> untuk menautkan nomor WhatsApp menggunakan Scan QR atau Kode 8 Digit.
              </p>
            </div>
          ) : (
            devices.map((dev) => {
              const isAct = dev.sessionId === activeSessionId || dev.isActive;
              const busy = runningActionSid === dev.sessionId;
              return (
                <div
                  key={dev.sessionId}
                  className="surface-card p-4 flex flex-col justify-between gap-3"
                  style={{
                    borderColor: isAct ? '#00a884' : undefined,
                    borderWidth: isAct ? '1.5px' : undefined,
                  }}
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="font-bold text-sm truncate" style={{ color: 'var(--text-primary)' }}>
                            {dev.name || dev.sessionId}
                          </span>
                          {isAct && (
                            <span className="inline-flex items-center gap-0.5 rounded-md bg-[#00a884]/15 text-[#00a884] px-1.5 py-0.5 text-[10px] font-bold">
                              <Star className="w-2.5 h-2.5 fill-current" />
                              Utama
                            </span>
                          )}
                        </div>
                        <div className="text-xs font-mono mt-0.5" style={{ color: 'var(--text-muted)' }}>
                          {dev.phone ? `+${dev.phone}` : dev.sessionId}
                        </div>
                      </div>
                      <span
                        className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-bold shrink-0"
                        style={{
                          backgroundColor: dev.connected
                            ? 'var(--semantic-success-badge-bg)'
                            : 'var(--semantic-error-badge-bg)',
                          color: dev.connected
                            ? 'var(--semantic-success-text)'
                            : 'var(--semantic-error-text)',
                        }}
                      >
                        {dev.connected ? <Wifi className="w-3 h-3" /> : <WifiOff className="w-3 h-3" />}
                        {dev.connected ? 'Terhubung' : dev.status || 'Terputus'}
                      </span>
                    </div>

                    <div className="mt-2.5 text-[11px] flex flex-wrap gap-x-3 gap-y-1" style={{ color: 'var(--text-muted)' }}>
                      <span>ID: <span className="font-mono">{dev.sessionId}</span></span>
                      {(dev.sentToday !== undefined || dev.receivedToday !== undefined) && (
                        <span>Hari ini: {dev.sentToday || 0} kirim · {dev.receivedToday || 0} masuk</span>
                      )}
                    </div>
                  </div>

                  <div className="pt-2.5 border-t flex flex-wrap items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    {!isAct && (
                      <button
                        type="button"
                        onClick={() => void onSelectActiveSession(dev.sessionId)}
                        className="btn-secondary text-[11px] py-1 px-2"
                      >
                        <CheckCircle2 className="w-3 h-3 text-[#00a884]" />
                        Jadikan Utama
                      </button>
                    )}
                    {!dev.connected && (
                      <button
                        type="button"
                        onClick={() => openAddDeviceModal(dev)}
                        className="btn-primary text-[11px] py-1 px-2.5"
                        style={{ backgroundColor: '#00a884', color: '#ffffff' }}
                      >
                        <QrCode className="w-3 h-3" />
                        Hubungkan
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => void openDeviceSettings(dev.sessionId)}
                      className="btn-secondary text-[11px] py-1 px-2"
                      title="Pengaturan Perangkat WA"
                    >
                      <Sliders className="w-3 h-3" />
                      Atur
                    </button>
                    {dev.connected && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() =>
                          setConfirmAction({ sessionId: dev.sessionId, name: dev.name, command: 'logout' })
                        }
                        className="btn-secondary text-[11px] py-1 px-2 text-amber-700 dark:text-amber-300"
                        title="Putuskan sesi WhatsApp"
                      >
                        <LogOut className="w-3 h-3" />
                        Logout
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() =>
                        setConfirmAction({ sessionId: dev.sessionId, name: dev.name, command: 'delete' })
                      }
                      className="btn-secondary text-[11px] py-1 px-2 text-rose-600 dark:text-rose-400 ml-auto"
                      title="Hapus perangkat"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Modal: Tambah / Hubungkan Perangkat WA (QR & Kode 8 Digit) */}
      <ModalOverlayPortal
        open={connectModalOpen}
        onClose={() => {
          stopPolling();
          setConnectModalOpen(false);
        }}
        ariaLabel="Hubungkan Perangkat WhatsApp"
      >
          <div className="surface-card w-full max-w-lg p-4 max-h-[92dvh] overflow-y-auto">
            <div className="flex items-center justify-between gap-2 pb-3 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-bold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <QrCode className="w-4 h-4 text-[#00a884]" />
                Hubungkan Perangkat WhatsApp
              </h4>
              <button
                type="button"
                onClick={() => {
                  stopPolling();
                  setConnectModalOpen(false);
                }}
                className="p-1 rounded-lg hover:bg-black/5 dark:hover:bg-white/10"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Mode Switcher */}
            <div className="grid grid-cols-2 gap-2 mt-4">
              <button
                type="button"
                onClick={() => {
                  setConnectMode('qr');
                  setPairingCode('');
                  setConnectError('');
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  connectMode === 'qr'
                    ? 'bg-[#00a884] text-white border-[#00a884]'
                    : 'surface-muted'
                }`}
              >
                <QrCode className="w-3.5 h-3.5" />
                Scan QR Code
              </button>
              <button
                type="button"
                onClick={() => {
                  setConnectMode('pairing');
                  setQrImage('');
                  setConnectError('');
                }}
                className={`rounded-xl border px-3 py-2 text-xs font-bold flex items-center justify-center gap-1.5 transition-colors ${
                  connectMode === 'pairing'
                    ? 'bg-[#00a884] text-white border-[#00a884]'
                    : 'surface-muted'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                Kode 8 Digit
              </button>
            </div>

            <div className="space-y-3 mt-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Nama Perangkat
                  </label>
                  <input
                    type="text"
                    className="input-field text-xs"
                    value={formDeviceName}
                    onChange={(e) => setFormDeviceName(e.target.value)}
                    placeholder="Contoh: WA Lajnah Dai Pusat"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    ID Perangkat (Opsional)
                  </label>
                  <input
                    type="text"
                    className="input-field text-xs font-mono"
                    value={formSessionId}
                    onChange={(e) => setFormSessionId(e.target.value)}
                    placeholder="Otomatis jika dikosongkan"
                  />
                </div>
              </div>

              {connectMode === 'pairing' && (
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Nomor WhatsApp Perangkat (Wajib untuk Kode 8 Digit)
                  </label>
                  <input
                    type="tel"
                    className="input-field text-xs font-mono"
                    value={formPhone}
                    onChange={(e) => setFormPhone(e.target.value)}
                    placeholder="Contoh: 6281234567890"
                  />
                </div>
              )}

              {connectError && (
                <div
                  className="rounded-lg border p-2.5 text-xs"
                  style={{
                    backgroundColor: 'var(--semantic-error-bg)',
                    borderColor: 'var(--semantic-error-border)',
                    color: 'var(--semantic-error-text)',
                  }}
                >
                  {connectError}
                </div>
              )}

              <button
                type="button"
                onClick={() => void handleStartConnect()}
                disabled={startingSession}
                className="btn-primary w-full text-xs"
                style={{ backgroundColor: '#00a884', color: '#ffffff' }}
              >
                {startingSession ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : connectMode === 'qr' ? (
                  <QrCode className="w-4 h-4" />
                ) : (
                  <KeyRound className="w-4 h-4" />
                )}
                {startingSession
                  ? 'Menghubungkan ke WAGate...'
                  : connectMode === 'qr'
                    ? qrImage
                      ? 'Buat Ulang QR Code'
                      : 'Tampilkan QR Code'
                    : 'Buat Kode 8 Digit'}
              </button>

              {/* QR Display (ALWAYS bg-white for scanner contrast) */}
              {connectMode === 'qr' && qrImage && (
                <div className="flex flex-col items-center pt-2">
                  <div className="bg-white p-4 rounded-xl border border-gray-200 shadow-sm">
                    <img
                      src={qrImage}
                      alt="QR Code WhatsApp"
                      className="w-56 h-56 object-contain"
                    />
                  </div>
                  <div className="flex items-center gap-1.5 text-[11px] mt-2 font-medium text-[#00a884]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Menunggu pemindaian dari WhatsApp HP (otomatis cek tiap 3 detik)...
                  </div>
                </div>
              )}

              {/* Pairing Code Display */}
              {connectMode === 'pairing' && pairingCode && (
                <div className="surface-muted p-4 text-center space-y-2">
                  <div className="text-[11px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                    Kode Penautan 8 Digit
                  </div>
                  <div className="text-2xl font-mono font-bold tracking-[0.25em] text-[#00a884]">
                    {pairingCode}
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      void navigator.clipboard.writeText(pairingCode);
                      onToast('Kode 8 digit disalin ke clipboard.');
                    }}
                    className="btn-secondary text-xs mx-auto"
                  >
                    <Copy className="w-3.5 h-3.5" />
                    Salin Kode
                  </button>
                  <div className="flex items-center justify-center gap-1.5 text-[11px] text-[#00a884]">
                    <Loader2 className="w-3 h-3 animate-spin" />
                    Buka WhatsApp HP &rarr; Perangkat Tertaut &rarr; Tautkan dengan nomor telepon...
                  </div>
                </div>
              )}

              {connectStatusMsg && (
                <p className="text-xs text-center" style={{ color: 'var(--text-secondary)' }}>
                  {connectStatusMsg}
                </p>
              )}
            </div>
          </div>
      </ModalOverlayPortal>

      {/* Modal: Pengaturan Token & URL WAGate (Super Admin Only) */}
      <ModalOverlayPortal open={apiModalOpen && isSuperAdmin} onClose={() => setApiModalOpen(false)} ariaLabel="Konfigurasi Server WAGate">
          <div className="surface-card w-full max-w-md p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-bold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <Settings className="w-4 h-4 text-[#00a884]" />
                Konfigurasi Server WAGate
              </h4>
              <button type="button" onClick={() => setApiModalOpen(false)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Base URL Server WAGate (HTTPS)
                </label>
                <input
                  type="url"
                  className="input-field text-xs font-mono"
                  value={apiBaseUrl}
                  onChange={(e) => setApiBaseUrl(e.target.value)}
                  placeholder="https://api.wa.wadahdigital.web.id"
                />
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Token Aplikasi / API Key WAGate (Bearer)
                </label>
                <input
                  type="password"
                  className="input-field text-xs font-mono"
                  value={apiToken}
                  onChange={(e) => setApiToken(e.target.value)}
                  placeholder={configured ? 'Kosongkan jika tidak ingin mengubah token' : 'Tempel Token Aplikasi WAGate...'}
                />
                <p className="text-[11px] mt-1" style={{ color: 'var(--text-muted)' }}>
                  Token disimpan aman hanya di sisi server Apps Script (tidak pernah disimpan di browser atau Spreadsheet).
                </p>
              </div>
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  ID Perangkat Utama / Session ID (Opsional)
                </label>
                <input
                  type="text"
                  className="input-field text-xs font-mono"
                  value={apiDefaultSid}
                  onChange={(e) => setApiDefaultSid(e.target.value)}
                  placeholder="Otomatis mendeteksi perangkat yang terhubung"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setApiModalOpen(false)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={savingApi}
                onClick={() => void handleSaveApiConfig()}
                className="btn-primary text-xs"
              >
                {savingApi && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan Konfigurasi
              </button>
            </div>
          </div>
      </ModalOverlayPortal>

      {/* Modal: Pengaturan Perangkat WA (autoRead, typingIndicator, alwaysOnline) */}
      <ModalOverlayPortal open={Boolean(settingsModalSid)} onClose={() => setSettingsModalSid(null)} ariaLabel="Pengaturan Perangkat WA">
          <div className="surface-card w-full max-w-md p-4 space-y-3.5">
            <div className="flex items-center justify-between border-b pb-3" style={{ borderColor: 'var(--border-subtle)' }}>
              <h4 className="font-bold text-sm flex items-center gap-2" style={{ color: 'var(--text-primary)' }}>
                <Sliders className="w-4 h-4 text-[#00a884]" />
                Pengaturan Perangkat ({settingsModalSid})
              </h4>
              <button type="button" onClick={() => setSettingsModalSid(null)} className="p-1 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            {loadingSettings ? (
              <div className="py-6 flex items-center justify-center gap-2 text-xs" style={{ color: 'var(--text-muted)' }}>
                <Loader2 className="w-4 h-4 animate-spin" />
                Memuat pengaturan perangkat...
              </div>
            ) : (
              <div className="space-y-3">
                {[
                  {
                    key: 'autoRead' as const,
                    title: 'Auto Read (Centang Biru Otomatis)',
                    desc: 'Otomatis menandai pesan masuk telah dibaca.',
                  },
                  {
                    key: 'typingIndicator' as const,
                    title: 'Indikator Sedang Mengetik',
                    desc: 'Menampilkan status mengetik sebelum mengirim pesan balasan/broadcast.',
                  },
                  {
                    key: 'alwaysOnline' as const,
                    title: 'Selalu Online (Presence Available)',
                    desc: 'Menjaga status WhatsApp perangkat tetap tampil online.',
                  },
                ].map((opt) => (
                  <label
                    key={opt.key}
                    className="flex items-start justify-between gap-3 p-3 rounded-xl border cursor-pointer"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div>
                      <div className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {opt.title}
                      </div>
                      <div className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {opt.desc}
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      className="mt-1 h-4 w-4 accent-[#00a884]"
                      checked={deviceSettings[opt.key]}
                      onChange={(e) =>
                        setDeviceSettings((prev) => ({ ...prev, [opt.key]: e.target.checked }))
                      }
                    />
                  </label>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2 pt-2">
              <button type="button" onClick={() => setSettingsModalSid(null)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={savingSettings || loadingSettings}
                onClick={() => void handleSaveDeviceSettings()}
                className="btn-primary text-xs"
              >
                {savingSettings && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                Simpan Pengaturan
              </button>
            </div>
          </div>
      </ModalOverlayPortal>

      {/* Modal: Konfirmasi Logout / Hapus Perangkat */}
      <ModalOverlayPortal open={Boolean(confirmAction)} onClose={() => setConfirmAction(null)} ariaLabel="Konfirmasi Perangkat WhatsApp">
        {confirmAction && (
          <div className="surface-card w-full max-w-sm p-4 space-y-3.5">
            <h4 className="font-bold text-sm" style={{ color: 'var(--text-primary)' }}>
              {confirmAction.command === 'delete'
                ? 'Hapus Perangkat WhatsApp?'
                : 'Putuskan Sesi WhatsApp?'}
            </h4>
            <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
              {confirmAction.command === 'delete'
                ? `Perangkat "${confirmAction.name}" (${confirmAction.sessionId}) akan dihapus permanen dari WAGate.`
                : `Sesi WhatsApp "${confirmAction.name}" akan di-logout. Anda perlu memindai QR ulang untuk menghubungkannya kembali.`}
            </p>
            <div className="flex justify-end gap-2">
              <button type="button" onClick={() => setConfirmAction(null)} className="btn-secondary text-xs">
                Batal
              </button>
              <button
                type="button"
                disabled={Boolean(runningActionSid)}
                onClick={() => void executeDeviceAction()}
                className="btn-primary text-xs bg-rose-600 hover:bg-rose-700 text-white"
              >
                {runningActionSid && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {confirmAction.command === 'delete' ? 'Ya, Hapus Permanen' : 'Ya, Logout'}
              </button>
            </div>
          </div>
        )}
      </ModalOverlayPortal>
    </div>
  );
};
