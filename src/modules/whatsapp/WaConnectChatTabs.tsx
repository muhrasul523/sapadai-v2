import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Copy,
  Download,
  Eye,
  FileSpreadsheet,
  FileText,
  Image as ImageIcon,
  KeyRound,
  Link2,
  ListChecks,
  ListPlus,
  Loader2,
  LogOut,
  MessageSquare,
  Paperclip,
  QrCode,
  RefreshCw,
  Search,
  Send,
  Settings2,
  ShieldAlert,
  Smartphone,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Webhook,
  Wifi,
  WifiOff,
  X,
} from 'lucide-react';
import { AppModal } from '../../components/AppModal';
import { apiService } from '../../services/apiService';
import type {
  AuthRole,
  KelompokDai,
  UserAccount,
  WaBroadcastCampaignJob,
  WaBroadcastHistoryItem,
  WaDeviceStatusResponse,
  WaGroupAuditRule,
  WaLiveGroupItem,
  WaMediaAttachment,
  WaSpecialContact,
} from '../../types/sapadai';
import { formatNumberId, normalizeWhatsApp } from '../../utils/formatters';
import { getCanonicalDaiName } from '../../utils/kinerjaHelpers';
import {
  WA_TEMPLATE_PLACEHOLDERS,
  buildTemplateVarsFromUser,
  buildUserKelompokNamesMap,
  computeGroupAudit,
  downloadWaRecipientsExcelTemplate,
  estimateBatchSchedule,
  formatFileSizeBytes,
  interpolateWaTemplate,
  parseManualRecipientsText,
  parseWaRecipientsExcelFile,
  readFileAsWaAttachment,
  type ImportedWaRecipient,
} from './waAuditHelpers';
import {
  WaBroadcastQueuePanel,
  type WaRecipientRowAction,
} from './WaBroadcastQueuePanel';

export interface BroadcastRecipientItem {
  key: string;
  nama: string;
  wa: string;
  id: string;
  kind: 'dai' | 'special' | 'manual' | 'excel';
  provinsi: string;
  kabupaten: string;
  unit: string;
  kelompok: string;
  status: string;
  user?: UserAccount;
}

export interface CreateBroadcastJobParams {
  title?: string;
  recipients: BroadcastRecipientItem[];
  messageTemplate: string;
  attachment?: WaMediaAttachment | null;
  batchSize: number;
  minDelaySec: number;
  maxDelaySec: number;
  batchPauseSec: number;
  simulateTyping: boolean;
  targetSummary: string;
  linkGrup?: string;
  namaGrup?: string;
  startImmediately?: boolean;
}

export interface BroadcastJobState {
  running: boolean;
  paused: boolean;
  total: number;
  processed: number;
  sent: number;
  failed: number;
  currentName: string;
  statusText: string;
  logs: { time: string; target: string; ok: boolean; note: string }[];
}

interface WaConnectTabProps {
  role: AuthRole;
  actor: { actorId: string; actorName: string; actorRole: string };
  deviceStatus: WaDeviceStatusResponse | null;
  checkingStatus: boolean;
  onRefreshStatus: () => Promise<void>;
  onToast: (msg: string) => void;
}

function extractQrPayloadFromUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    for (const key of ['chl', 'data', 'text', 'qr', 'code']) {
      const val = u.searchParams.get(key);
      if (val && val.trim().length >= 16) {
        return val.trim();
      }
    }
  } catch {
    // Not a parseable URL
  }
  return '';
}

function isLikelyQrSvg(rawSvg: string): boolean {
  const s = String(rawSvg || '').trim();
  if (!s || /<!DOCTYPE\s+html|<html[\s>]/i.test(s)) return false;
  const m = s.match(/<svg[\s\S]*?<\/svg>/i);
  if (!m || !m[0]) return false;
  const svg = m[0];
  if (svg.length < 500) return false;
  const shapes = svg.match(/<(rect|use|polygon|circle)\b/gi) || [];
  if (shapes.length >= 15) return true;
  const paths = svg.match(/\bd\s*=\s*["']([^"']+)["']/gi) || [];
  const totalPathLen = paths.reduce((sum, p) => sum + p.length, 0);
  return totalPathLen >= 350;
}

function sanitizeSvgToDataUri(rawSvg: string): string {
  if (!isLikelyQrSvg(rawSvg)) return '';
  const m = String(rawSvg || '').match(/<svg[\s\S]*?<\/svg>/i);
  if (!m || !m[0]) return '';
  let svg = m[0];
  if (!/xmlns\s*=\s*["']http:\/\/www\.w3\.org\/2000\/svg["']/i.test(svg)) {
    svg = svg.replace(/<svg\b/i, '<svg xmlns="http://www.w3.org/2000/svg"');
  }
  try {
    const bytes = new TextEncoder().encode(svg);
    let bin = '';
    for (let i = 0; i < bytes.length; i++) bin += String.fromCharCode(bytes[i]);
    return `data:image/svg+xml;base64,${window.btoa(bin)}`;
  } catch {
    return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
  }
}

function cleanBase64String(raw: string): string {
  let s = String(raw || '').trim().replace(/^base64,/i, '');
  if (/%[0-9A-Fa-f]{2}/.test(s)) {
    try {
      s = decodeURIComponent(s);
    } catch {
      // ignore malformed percent sequence
    }
  }
  s = s.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/').replace(/[^A-Za-z0-9+/=]/g, '');
  const rem = s.length % 4;
  if (rem === 2) s += '==';
  else if (rem === 3) s += '=';
  return s;
}

function detectImageMimeFromBytes(bytes: Uint8Array): string {
  if (bytes.length < 12) return '';
  if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
  if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
  if (bytes[0] === 0x47 && bytes[1] === 0x49 && bytes[2] === 0x46) return 'image/gif';
  if (bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46) return 'image/webp';
  return '';
}

function isWhatsAppQrPayload(rawValue: string): boolean {
  const s = String(rawValue || '').trim();
  return (
    /^https?:\/\/(?:www\.)?wa\.me\/settings\/linked_devices#/i.test(s) ||
    /#[0-9]+@[^\s]{12,}/.test(s) ||
    /^[0-9]+@[^\s]{12,}/.test(s)
  );
}

function inspectAndRepairDataUri(
  rawValue: string,
  depth = 0
): { imageUrl: string; extractedQrText: string } {
  if (depth > 3) return { imageUrl: '', extractedQrText: '' };
  const trimmed = String(rawValue || '').trim().replace(/\\\//g, '/');
  if (!trimmed) return { imageUrl: '', extractedQrText: '' };

  // WhatsApp official QR payload (including https://wa.me/settings/linked_devices#2@...)
  if (isWhatsAppQrPayload(trimmed)) {
    return { imageUrl: '', extractedQrText: trimmed };
  }

  // Fix accidental double data URI prefix
  const doublePrefixMatch = trimmed.match(
    /^data:image\/[^;]+;base64,\s*(data:image\/[\s\S]+)$/i
  );
  const cleaned = doublePrefixMatch ? doublePrefixMatch[1].trim() : trimmed;

  // Raw <svg> or HTML <img src="data:image/...">
  if (!/^data:image\//i.test(cleaned)) {
    if (cleaned.includes('<img') || cleaned.includes('<svg')) {
      const srcMatch = cleaned.match(/src\s*=\s*["'](data:image\/[^"']+)["']/i);
      if (srcMatch && srcMatch[1]) {
        return inspectAndRepairDataUri(srcMatch[1], depth + 1);
      }
      const fixedSvg = sanitizeSvgToDataUri(cleaned);
      if (fixedSvg) return { imageUrl: fixedSvg, extractedQrText: '' };
    }
    if (/^https?:\/\//i.test(cleaned)) {
      const embedded = extractQrPayloadFromUrl(cleaned);
      if (embedded) return { imageUrl: '', extractedQrText: embedded };
      return { imageUrl: cleaned, extractedQrText: '' };
    }
    // Raw unprefixed base64
    const maybeB64 = cleanBase64String(cleaned);
    if (maybeB64.length >= 60 && /^[A-Za-z0-9+/=]+$/.test(maybeB64)) {
      return inspectAndRepairDataUri(`data:image/png;base64,${maybeB64}`, depth + 1);
    }
    return { imageUrl: '', extractedQrText: '' };
  }

  const commaIdx = cleaned.indexOf(',');
  if (commaIdx <= 0) return { imageUrl: '', extractedQrText: '' };
  const header = cleaned.slice(0, commaIdx).toLowerCase();
  const bodyRaw = cleaned.slice(commaIdx + 1);

  // A) Non-base64 Data URI (e.g. data:image/svg+xml;utf8,<svg ...> or %3Csvg...)
  //    CRITICAL: Never strip whitespace from raw XML SVG!
  if (!header.includes(';base64')) {
    let decoded = bodyRaw;
    if (/%[0-9A-Fa-f]{2}/.test(decoded)) {
      try {
        decoded = decodeURIComponent(decoded);
      } catch {
        // keep as-is
      }
    }
    const fixedSvg = sanitizeSvgToDataUri(decoded);
    return { imageUrl: fixedSvg, extractedQrText: '' };
  }

  // B) Base64 Data URI — decode & verify actual magic bytes in browser!
  const b64 = cleanBase64String(bodyRaw);
  if (b64.length < 24) return { imageUrl: '', extractedQrText: '' };
  try {
    const bin = window.atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);

    const trueMime = detectImageMimeFromBytes(bytes);
    if (trueMime) {
      return { imageUrl: `data:${trueMime};base64,${b64}`, extractedQrText: '' };
    }

    const decodedText = new TextDecoder('utf-8', { fatal: false }).decode(bytes).trim();
    if (decodedText) {
      if (isWhatsAppQrPayload(decodedText)) {
        return { imageUrl: '', extractedQrText: decodedText };
      }
      if (decodedText.includes('<svg')) {
        const fixedSvg = sanitizeSvgToDataUri(decodedText);
        if (fixedSvg) return { imageUrl: fixedSvg, extractedQrText: '' };
      }
      if (/^data:image\//i.test(decodedText)) {
        return inspectAndRepairDataUri(decodedText, depth + 1);
      }
      if (/^https?:\/\//i.test(decodedText)) {
        const embedded = extractQrPayloadFromUrl(decodedText);
        if (embedded) return { imageUrl: '', extractedQrText: embedded };
        return { imageUrl: decodedText, extractedQrText: '' };
      }
      if (
        decodedText.length >= 16 &&
        !decodedText.includes('<html') &&
        !decodedText.includes('<!DOCTYPE') &&
        !/[\x00-\x08\x0E-\x1F]/.test(decodedText)
      ) {
        return { imageUrl: '', extractedQrText: decodedText };
      }
    }
  } catch {
    // Ignore atob error and fall back below
  }

  const mimeMatch = header.match(/^data:(image\/[a-z0-9.+-]+)/i);
  return {
    imageUrl: mimeMatch ? `data:${mimeMatch[1]};base64,${b64}` : '',
    extractedQrText: '',
  };
}

async function resolveRenderableQr(
  qrString?: string,
  qrImage?: string
): Promise<{
  dataUrl: string;
  source: 'local-canvas' | 'server-image' | 'none';
  rawQrString: string;
}> {
  const rawStr = String(qrString || '').trim();
  const rawImg = String(qrImage || '').trim();

  // Inspect qrImage/qrString in case a base64 wrapper actually holds raw QR text or corrupted SVG
  const inspectedImg = rawImg ? inspectAndRepairDataUri(rawImg) : { imageUrl: '', extractedQrText: '' };
  const inspectedStr = rawStr ? inspectAndRepairDataUri(rawStr) : { imageUrl: '', extractedQrText: '' };

  let candidateQrString = '';
  if (isWhatsAppQrPayload(rawStr)) {
    candidateQrString = rawStr;
  } else if (isWhatsAppQrPayload(rawImg)) {
    candidateQrString = rawImg;
  } else if (
    rawStr &&
    !/^data:image\//i.test(rawStr) &&
    !/^https?:\/\//i.test(rawStr) &&
    !rawStr.includes('<svg') &&
    !rawStr.startsWith('iVBORw0KGgo')
  ) {
    candidateQrString = rawStr;
  }
  if (!candidateQrString && inspectedStr.extractedQrText) {
    candidateQrString = inspectedStr.extractedQrText;
  }
  if (!candidateQrString && inspectedImg.extractedQrText) {
    candidateQrString = inspectedImg.extractedQrText;
  }
  if (
    !candidateQrString &&
    rawImg &&
    !inspectedImg.imageUrl &&
    !/^data:image\//i.test(rawImg) &&
    !/^https?:\/\//i.test(rawImg) &&
    !rawImg.includes('<svg') &&
    rawImg.length >= 16
  ) {
    candidateQrString = rawImg;
  }

  // Always prefer local canvas rendering when raw QR string is available (100% reliable, never broken <img>)
  if (candidateQrString) {
    try {
      const localDataUrl = await QRCode.toDataURL(candidateQrString, {
        width: 280,
        margin: 2,
        errorCorrectionLevel: 'M',
        color: { dark: '#0f172a', light: '#ffffff' },
      });
      if (localDataUrl) {
        return {
          dataUrl: localDataUrl,
          source: 'local-canvas',
          rawQrString: candidateQrString,
        };
      }
    } catch {
      // Fall through to verified image if QRCode library throws on unexpected payload
    }
  }

  // Otherwise use verified & repaired image Data URI
  const finalImg = inspectedImg.imageUrl || inspectedStr.imageUrl;
  if (finalImg) {
    return {
      dataUrl: finalImg,
      source: 'server-image',
      rawQrString: candidateQrString,
    };
  }

  return { dataUrl: '', source: 'none', rawQrString: '' };
}

export const WaConnectTab: React.FC<WaConnectTabProps> = ({
  role,
  actor,
  deviceStatus,
  checkingStatus,
  onRefreshStatus,
  onToast,
}) => {
  const isSuperAdmin = role === 'super_admin';
  const [connectMode, setConnectMode] = useState<'qr' | 'pairing'>('qr');
  const [qrLoading, setQrLoading] = useState(false);
  const [qrImageUrl, setQrImageUrl] = useState('');
  const [qrFallbackString, setQrFallbackString] = useState('');
  const [qrRenderSource, setQrRenderSource] = useState<'local-canvas' | 'server-image' | 'none'>('none');
  const [qrMessage, setQrMessage] = useState('');
  const [qrTotalSec, setQrTotalSec] = useState(45);
  const [qrCountdownSec, setQrCountdownSec] = useState(0);
  const [autoPoll, setAutoPoll] = useState(false);

  const [pairingPhone, setPairingPhone] = useState('');
  const [pairingLoading, setPairingLoading] = useState(false);
  const [pairingCode, setPairingCode] = useState('');
  const [pairingNote, setPairingNote] = useState('');
  const [copiedCode, setCopiedCode] = useState(false);

  const [deviceActionBusy, setDeviceActionBusy] = useState<'reconnect' | 'logout' | null>(null);
  const [confirmLogoutOpen, setConfirmLogoutOpen] = useState(false);

  // Safe Wapisender Credential Modal (writes to GAS Script Properties, never stored in browser)
  const [credModalOpen, setCredModalOpen] = useState(false);
  const [credBaseUrl, setCredBaseUrl] = useState('https://wapisender.id/api');
  const [credDeviceKey, setCredDeviceKey] = useState('');
  const [credApiKey, setCredApiKey] = useState('');
  const [savingCred, setSavingCred] = useState(false);
  const [switchingDeviceKey, setSwitchingDeviceKey] = useState('');

  // Webhook configuration state
  const [webhookSecretInput, setWebhookSecretInput] = useState('');
  const [savingWebhookSecret, setSavingWebhookSecret] = useState(false);
  const [copiedWebhookUrl, setCopiedWebhookUrl] = useState(false);

  const connected = Boolean(deviceStatus?.connected);
  const statusKey = (deviceStatus?.status || '').toLowerCase();
  const isNeedScan = !connected && (statusKey === 'need_scan' || statusKey === 'disconnected' || statusKey === 'connecting');
  const isStatusError = !connected && statusKey === 'error';
  const meta = deviceStatus?.gatewayMeta;
  const availableDevices = deviceStatus?.availableDevices || [];

  const runtimeGasUrl = useMemo(() => {
    const raw = apiService.getConfig().gasEndpointUrl || '';
    return raw.trim();
  }, []);

  const computedWebhookUrl = useMemo(() => {
    if (!runtimeGasUrl) return '';
    const secretVal = webhookSecretInput.trim();
    if (!secretVal) return runtimeGasUrl;
    const sep = runtimeGasUrl.includes('?') ? '&' : '?';
    return `${runtimeGasUrl}${sep}secret=${encodeURIComponent(secretVal)}`;
  }, [runtimeGasUrl, webhookSecretInput]);

  useEffect(() => {
    if (meta?.baseUrl) setCredBaseUrl(meta.baseUrl);
  }, [meta?.baseUrl]);

  // Auto-render QR immediately if waGetStatus returned a fresh QR payload (status: 'need_scan')
  useEffect(() => {
    if (!isSuperAdmin || connected || qrImageUrl || qrLoading) return;
    const initialQr = String(deviceStatus?.qrCode || '').trim();
    if (!initialQr) return;
    let cancelled = false;
    void resolveRenderableQr(undefined, initialQr).then((resolved) => {
      if (cancelled || !resolved.dataUrl) return;
      setQrImageUrl(resolved.dataUrl);
      setQrFallbackString(resolved.rawQrString);
      setQrRenderSource(resolved.source);
      setQrMessage('Scan QR Code melalui WhatsApp → Perangkat Tertaut → Tautkan Perangkat.');
      setQrCountdownSec(45);
      setAutoPoll(true);
    });
    return () => {
      cancelled = true;
    };
  }, [isSuperAdmin, connected, deviceStatus?.qrCode, qrImageUrl, qrLoading]);

  // Auto-poll connection status every 5 seconds while QR/Passkey is active and not yet connected
  useEffect(() => {
    if (!autoPoll || connected) return;
    const timer = window.setInterval(() => {
      void onRefreshStatus();
    }, 5000);
    return () => window.clearInterval(timer);
  }, [autoPoll, connected, onRefreshStatus]);

  // Stop polling & clear QR immediately when connection succeeds
  useEffect(() => {
    if (connected) {
      if (autoPoll) {
        onToast('WhatsApp berhasil terhubung ke Wapisender!');
      }
      setAutoPoll(false);
      setQrImageUrl('');
      setQrFallbackString('');
      setQrRenderSource('none');
      setQrCountdownSec(0);
      setPairingCode('');
    }
  }, [connected, autoPoll, onToast]);

  const handleLoadQr = async (silent = false) => {
    setQrLoading(true);
    if (!silent) setQrMessage('');
    try {
      const res = await apiService.waGetQr(actor);
      if (res.ok) {
        if (res.connected) {
          setQrImageUrl('');
          setQrFallbackString('');
          setQrRenderSource('none');
          setQrCountdownSec(0);
          setQrMessage('Perangkat WhatsApp sudah terhubung.');
          await onRefreshStatus();
          return;
        }
        const resolved = await resolveRenderableQr(res.qrString, res.qrImage);
        if (resolved.dataUrl) {
          const validSec =
            res.expiresInSec && res.expiresInSec >= 15 && res.expiresInSec <= 180
              ? Math.round(res.expiresInSec)
              : 45;
          setQrImageUrl(resolved.dataUrl);
          setQrFallbackString(resolved.rawQrString);
          setQrRenderSource(resolved.source);
          setQrMessage(
            res.message || 'Arahkan kamera WhatsApp HP ke QR Code di samping sebelum masa berlaku habis.'
          );
          setQrTotalSec(validSec);
          setQrCountdownSec(validSec);
          setAutoPoll(true);
        } else {
          setQrImageUrl('');
          setQrRenderSource('none');
          setQrCountdownSec(0);
          const emptyMsg =
            res.error ||
            'QR Code belum siap atau format respons tidak dikenali. Klik Segarkan QR atau Sambung Ulang.';
          setQrMessage(emptyMsg);
          if (!silent) onToast(emptyMsg);
        }
      } else {
        const errMsg = res.error || 'Gagal memuat QR Code dari Wapisender.';
        setQrMessage(errMsg);
        if (!silent) onToast(errMsg);
      }
    } finally {
      setQrLoading(false);
    }
  };

  // Keep WhatsApp QR fresh: countdown 45s and auto-refresh before token expires
  useEffect(() => {
    if (!qrImageUrl || connected || qrLoading) return;
    if (qrCountdownSec <= 0) return;
    const tick = window.setTimeout(() => {
      if (qrCountdownSec <= 1) {
        void handleLoadQr(true);
      } else {
        setQrCountdownSec((prev) => Math.max(0, prev - 1));
      }
    }, 1000);
    return () => window.clearTimeout(tick);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [qrImageUrl, connected, qrLoading, qrCountdownSec]);

  const handleQrImageError = async () => {
    // 1) If raw QR string is available, render locally on canvas immediately
    if (qrFallbackString) {
      try {
        const localUrl = await QRCode.toDataURL(qrFallbackString, {
          width: 280,
          margin: 2,
          errorCorrectionLevel: 'M',
          color: { dark: '#0f172a', light: '#ffffff' },
        });
        if (localUrl && localUrl !== qrImageUrl) {
          setQrImageUrl(localUrl);
          setQrRenderSource('local-canvas');
          setQrFallbackString('');
          return;
        }
      } catch {
        // Continue to next fallback
      }
    }

    // 2) If base64 SVG failed, retry once as UTF-8 encoded SVG data URI
    if (qrImageUrl.startsWith('data:image/svg+xml;base64,')) {
      try {
        const rawSvg = window.atob(qrImageUrl.slice('data:image/svg+xml;base64,'.length));
        if (rawSvg.includes('<svg')) {
          const utf8Url = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(rawSvg)}`;
          if (utf8Url !== qrImageUrl) {
            setQrImageUrl(utf8Url);
            return;
          }
        }
      } catch {
        // Continue to error display
      }
    }

    const headerSig = qrImageUrl.startsWith('data:')
      ? qrImageUrl.slice(0, Math.min(36, qrImageUrl.indexOf(',') > 0 ? qrImageUrl.indexOf(',') : 36))
      : qrImageUrl.startsWith('http')
        ? 'remote-url'
        : 'unknown';
    const lenInfo = qrImageUrl.length;

    setQrImageUrl('');
    setQrRenderSource('none');
    setQrCountdownSec(0);
    setQrMessage(
      `Gambar QR tidak dapat didekode browser (${headerSig}, ${lenInfo} karakter). Pastikan Code.gs terbaru sudah di-deploy (New version), lalu klik "Tampilkan QR Code".`
    );
  };

  const handleRequestPairing = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanPhone = normalizeWhatsApp(pairingPhone);
    if (!cleanPhone || cleanPhone.length < 10) {
      onToast('Masukkan nomor WhatsApp perangkat yang valid (contoh: 62812...).');
      return;
    }
    setPairingLoading(true);
    setPairingNote('');
    setPairingCode('');
    try {
      const res = await apiService.waRequestPairingCode(cleanPhone, actor);
      if (res.ok && res.pairingCode) {
        setPairingCode(res.pairingCode);
        setPairingNote(
          res.message ||
            'Buka WhatsApp di HP -> Perangkat Tertaut -> Tautkan Perangkat -> Tautkan dengan Nomor Telepon, lalu masukkan kode di atas.'
        );
        setAutoPoll(true);
        onToast('Kode Passkey / Pairing berhasil dibuat.');
      } else {
        setPairingNote(res.error || 'Gagal meminta kode Passkey / Pairing.');
        onToast(res.error || 'Gagal membuat kode Passkey.');
      }
    } finally {
      setPairingLoading(false);
    }
  };

  const handleDeviceAction = async (cmd: 'reconnect' | 'logout') => {
    setDeviceActionBusy(cmd);
    try {
      const res = await apiService.waDeviceAction(cmd, actor);
      if (res.ok) {
        onToast(res.message || 'Perintah perangkat berhasil dikirim.');
        setConfirmLogoutOpen(false);
        setQrImageUrl('');
        setQrFallbackString('');
        setQrRenderSource('none');
        setQrCountdownSec(0);
        setPairingCode('');
        await onRefreshStatus();
      } else {
        onToast(res.error || 'Gagal menjalankan perintah perangkat.');
      }
    } finally {
      setDeviceActionBusy(null);
    }
  };

  const handleSaveWapisenderCreds = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!credBaseUrl.trim()) {
      onToast('Base URL Wapisender wajib diisi.');
      return;
    }
    setSavingCred(true);
    try {
      const res = await apiService.saveGatewayConfigToGas({
        wapisenderBaseUrl: credBaseUrl.trim(),
        wapisenderDeviceKey: credDeviceKey.trim() || undefined,
        wapisenderApiKey: credApiKey.trim() || undefined,
      });
      if (res.ok) {
        // Immediately wipe secret from memory/state
        setCredApiKey('');
        setCredDeviceKey('');
        setCredModalOpen(false);
        setQrImageUrl('');
        setQrFallbackString('');
        setQrRenderSource('none');
        setQrCountdownSec(0);
        onToast('Kredensial Wapisender berhasil disimpan aman di Script Properties server.');
        await onRefreshStatus();
      } else {
        onToast(res.message || 'Gagal menyimpan kredensial Wapisender ke server.');
      }
    } finally {
      setSavingCred(false);
    }
  };

  const handleCopyCode = () => {
    if (!pairingCode) return;
    navigator.clipboard.writeText(pairingCode).catch(() => {});
    setCopiedCode(true);
    onToast('Kode Passkey berhasil disalin.');
    setTimeout(() => setCopiedCode(false), 1800);
  };

  const handleQuickSwitchDevice = async (nextDeviceKey: string) => {
    if (!nextDeviceKey.trim()) return;
    setSwitchingDeviceKey(nextDeviceKey);
    try {
      const res = await apiService.saveGatewayConfigToGas({
        wapisenderBaseUrl: meta?.baseUrl || 'https://wapisender.id/api',
        wapisenderDeviceKey: nextDeviceKey.trim(),
      });
      if (res.ok) {
        setQrImageUrl('');
        setQrFallbackString('');
        setQrRenderSource('none');
        setQrCountdownSec(0);
        onToast(`Perangkat aktif berhasil dialihkan ke ${nextDeviceKey}. Memeriksa status...`);
        await onRefreshStatus();
      } else {
        onToast(res.message || 'Gagal mengganti Device Key di server.');
      }
    } finally {
      setSwitchingDeviceKey('');
    }
  };

  const handleCopyWebhookUrl = () => {
    if (!computedWebhookUrl) {
      onToast('Endpoint server GAS belum dikonfigurasi di menu Pengaturan.');
      return;
    }
    navigator.clipboard.writeText(computedWebhookUrl).catch(() => {});
    setCopiedWebhookUrl(true);
    onToast('Webhook URL berhasil disalin. Tempel di dashboard Wapisender -> Device -> Webhook.');
    setTimeout(() => setCopiedWebhookUrl(false), 2000);
  };

  const handleSaveWebhookSecret = async (clear = false) => {
    if (!clear && !webhookSecretInput.trim()) {
      onToast('Masukkan Webhook Secret terlebih dahulu atau klik Hapus Secret.');
      return;
    }
    setSavingWebhookSecret(true);
    try {
      const res = await apiService.waSaveWebhookSecret({
        webhookSecret: clear ? '' : webhookSecretInput.trim(),
        clearSecret: clear,
        ...actor,
      });
      if (res.ok) {
        onToast(
          clear
            ? 'Webhook Secret dihapus. Endpoint menerima webhook tanpa parameter ?secret.'
            : 'Webhook Secret tersimpan aman di Script Properties. Salin ulang Webhook URL lalu tempel di Wapisender.'
        );
        if (clear) setWebhookSecretInput('');
        await onRefreshStatus();
      } else {
        onToast(res.error || 'Gagal menyimpan Webhook Secret.');
      }
    } finally {
      setSavingWebhookSecret(false);
    }
  };

  const statusBadgeLabel = connected
    ? 'TERHUBUNG'
    : statusKey === 'need_scan'
      ? 'SIAP SCAN QR'
      : statusKey === 'unconfigured'
        ? 'BELUM DIKONFIGURASI'
        : statusKey === 'disconnected'
          ? 'BELUM TERHUBUNG'
          : deviceStatus?.status
            ? deviceStatus.status.toUpperCase()
            : 'MENGECEK';

  return (
    <div className="space-y-4">
      {/* Status Banner */}
      <div className="surface-card p-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-start gap-3 min-w-0">
            <div
              className="h-11 w-11 rounded-xl flex items-center justify-center shrink-0"
              style={{
                backgroundColor: connected
                  ? 'rgba(16, 185, 129, 0.14)'
                  : isNeedScan
                    ? 'rgba(245, 158, 11, 0.14)'
                    : 'rgba(244, 63, 94, 0.12)',
                color: connected ? '#059669' : isNeedScan ? '#d97706' : '#e11d48',
              }}
            >
              {connected ? (
                <Wifi className="h-5 w-5" />
              ) : isNeedScan ? (
                <QrCode className="h-5 w-5" />
              ) : (
                <WifiOff className="h-5 w-5" />
              )}
            </div>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3
                  className="text-sm sm:text-base font-bold"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {connected
                    ? 'Perangkat WhatsApp Terhubung'
                    : statusKey === 'unconfigured'
                      ? 'Gateway Wapisender Belum Dikonfigurasi'
                      : statusKey === 'need_scan'
                        ? 'Menunggu Scan QR WhatsApp'
                        : 'Perangkat WhatsApp Belum Terhubung'}
                </h3>
                <span
                  className="text-[11px] font-semibold px-2 py-0.5 rounded-md"
                  style={{
                    backgroundColor: connected
                      ? 'rgba(16, 185, 129, 0.14)'
                      : isStatusError
                        ? 'rgba(244, 63, 94, 0.14)'
                        : 'rgba(245, 158, 11, 0.14)',
                    color: connected ? '#047857' : isStatusError ? '#be123c' : '#b45309',
                  }}
                >
                  {statusBadgeLabel}
                </span>
              </div>
              <p className="text-xs mt-0.5 break-words" style={{ color: 'var(--text-muted)' }}>
                {deviceStatus?.message ||
                  deviceStatus?.error ||
                  'Terhubung langsung melalui proxy server-side aman (API Key tidak pernah terekspos ke browser).'}
              </p>
              <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs tabular-nums">
                {deviceStatus?.phone && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Nomor: <strong style={{ color: 'var(--text-primary)' }}>{deviceStatus.phone}</strong>
                  </span>
                )}
                {deviceStatus?.pushName && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Nama Akun: <strong style={{ color: 'var(--text-primary)' }}>{deviceStatus.pushName}</strong>
                  </span>
                )}
                {deviceStatus?.platform && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Platform: <strong>{deviceStatus.platform}</strong>
                  </span>
                )}
                {typeof deviceStatus?.groupCount === 'number' && connected && (
                  <span style={{ color: 'var(--text-secondary)' }}>
                    Grup Terdeteksi: <strong style={{ color: 'var(--text-primary)' }}>{formatNumberId(deviceStatus.groupCount)}</strong>
                  </span>
                )}
                {meta && (
                  <>
                    <span style={{ color: 'var(--text-muted)' }}>
                      API Key: <strong>{meta.apiKeyConfigured ? meta.apiKeyMasked : 'Belum diisi'}</strong>
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      Device Key: <strong>{meta.deviceKeyConfigured ? meta.deviceKeyMasked : 'Belum diisi'}</strong>
                    </span>
                  </>
                )}
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => void onRefreshStatus()}
              disabled={checkingStatus}
              className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${checkingStatus ? 'animate-spin' : ''}`} />
              Cek Status
            </button>
            {isSuperAdmin && (
              <>
                <button
                  type="button"
                  onClick={() => setCredModalOpen(true)}
                  className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  Kredensial Wapisender
                </button>
                <button
                  type="button"
                  onClick={() => void handleDeviceAction('reconnect')}
                  disabled={deviceActionBusy !== null}
                  className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
                >
                  {deviceActionBusy === 'reconnect' ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5" />
                  )}
                  Sambung Ulang
                </button>
                {connected && (
                  <button
                    type="button"
                    onClick={() => setConfirmLogoutOpen(true)}
                    disabled={deviceActionBusy !== null}
                    className="px-3 py-2 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 bg-rose-600 text-white hover:bg-rose-700 transition-colors cursor-pointer"
                  >
                    <LogOut className="h-3.5 w-3.5" />
                    Putuskan WA
                  </button>
                )}
              </>
            )}
          </div>
        </div>
      </div>

      {/* Multi-Device Quick Switcher (shown if Wapisender returns devices list) */}
      {isSuperAdmin && availableDevices.length > 0 && (
        <div className="surface-card p-3.5 space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Perangkat Terdeteksi pada Akun Wapisender ({availableDevices.length})
            </span>
            <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
              Klik perangkat untuk mengaktifkan Device Key pada server tanpa menyentuh kode.
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {availableDevices.map((dev) => {
              const busy = switchingDeviceKey === dev.deviceKey;
              return (
                <button
                  key={dev.deviceKey}
                  type="button"
                  disabled={Boolean(switchingDeviceKey)}
                  onClick={() => void handleQuickSwitchDevice(dev.deviceKey)}
                  className="px-3 py-1.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-2 transition-colors cursor-pointer"
                  style={{
                    borderColor: dev.connected ? 'rgba(16,185,129,0.45)' : 'var(--border-subtle)',
                    backgroundColor: dev.connected ? 'rgba(16,185,129,0.08)' : 'var(--bg-subtle)',
                    color: 'var(--text-primary)',
                  }}
                >
                  {busy ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <span
                      className={`h-2 w-2 rounded-full ${dev.connected ? 'bg-emerald-500' : 'bg-amber-400'}`}
                    />
                  )}
                  <span className="font-mono">{dev.deviceKey}</span>
                  {dev.name && (
                    <span className="text-[11px] font-normal" style={{ color: 'var(--text-muted)' }}>
                      · {dev.name}
                    </span>
                  )}
                  {dev.phone && (
                    <span className="text-[11px] tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      ({dev.phone})
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {!isSuperAdmin && (
        <div
          className="surface-card p-3.5 flex items-center gap-2.5 text-xs"
          style={{ color: 'var(--text-secondary)' }}
        >
          <ShieldAlert className="h-4 w-4 shrink-0 text-amber-500" />
          <span>
            Scan QR, Passkey/Pairing, dan pengaturan kredensial Wapisender dikelola khusus oleh Super Admin. Anda tetap dapat menggunakan tab Chat, Broadcast, Manajemen Grup, dan Audit Grup.
          </span>
        </div>
      )}

      {/* Unified Connection Card (Scan QR Code / Pairing Code) */}
      {isSuperAdmin && (
        <div className="surface-card p-5 space-y-5">
          {/* Card Header + Mode Switcher */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <QrCode className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <h4 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                  Tautkan Perangkat WhatsApp
                </h4>
              </div>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>
                Gunakan kamera WhatsApp untuk memindai QR Code, atau gunakan 8 digit Pairing Code jika kamera sedang tidak tersedia.
              </p>
            </div>

            <div
              className="inline-flex items-center p-1 rounded-xl border self-start sm:self-auto shrink-0"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-subtle)',
              }}
            >
              <button
                type="button"
                onClick={() => setConnectMode('qr')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  connectMode === 'qr' ? 'btn-primary shadow-sm' : ''
                }`}
                style={connectMode === 'qr' ? undefined : { color: 'var(--text-secondary)' }}
              >
                <QrCode className="h-3.5 w-3.5" />
                Scan QR Code
              </button>
              <button
                type="button"
                onClick={() => setConnectMode('pairing')}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold inline-flex items-center gap-1.5 transition-all cursor-pointer ${
                  connectMode === 'pairing' ? 'btn-primary shadow-sm' : ''
                }`}
                style={connectMode === 'pairing' ? undefined : { color: 'var(--text-secondary)' }}
              >
                <KeyRound className="h-3.5 w-3.5" />
                Pairing Code
              </button>
            </div>
          </div>

          {/* Card Body: 2-Column Split */}
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
            {/* Left Preview Box (Connected / QR / Pairing Code) */}
            <div className="lg:col-span-5">
              <div
                className="rounded-2xl border border-dashed p-5 flex flex-col items-center justify-center min-h-[296px] relative overflow-hidden"
                style={{
                  borderColor: connected ? 'rgba(16, 185, 129, 0.45)' : 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-subtle)',
                }}
              >
                {connected ? (
                  <div className="text-center space-y-2">
                    <div
                      className="h-14 w-14 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: 'rgba(16, 185, 129, 0.14)' }}
                    >
                      <CheckCircle2 className="h-7 w-7 text-emerald-500" />
                    </div>
                    <p className="text-sm font-bold text-emerald-600">
                      WhatsApp Sudah Terhubung
                    </p>
                    <p className="text-xs font-medium tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {deviceStatus?.phone
                        ? `+${deviceStatus.phone.replace(/^\+/, '')}`
                        : deviceStatus?.pushName || 'Perangkat aktif & siap dipakai'}
                    </p>
                    {deviceStatus?.phone && deviceStatus?.pushName && (
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        {deviceStatus.pushName}
                      </p>
                    )}
                  </div>
                ) : connectMode === 'qr' ? (
                  qrLoading && !qrImageUrl ? (
                    <div className="text-center space-y-2.5">
                      <Loader2
                        className="h-10 w-10 mx-auto animate-spin"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <p className="text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                        Menyiapkan QR Code dari Wapisender...
                      </p>
                      <p className="text-[11px] max-w-xs" style={{ color: 'var(--text-muted)' }}>
                        Server sedang mengaktifkan sesi perangkat dan mengambil QR terbaru (3–5 detik).
                      </p>
                    </div>
                  ) : qrImageUrl ? (
                    <div className="w-full flex flex-col items-center space-y-3">
                      <div className="relative bg-white p-3.5 rounded-2xl shadow-sm border border-slate-200/80">
                        <img
                          src={qrImageUrl}
                          alt="QR Code WhatsApp Wapisender"
                          className={`w-52 h-52 object-contain block transition-opacity ${
                            qrLoading ? 'opacity-40' : 'opacity-100'
                          }`}
                          onError={() => void handleQrImageError()}
                        />
                        {qrLoading && (
                          <div className="absolute inset-0 flex flex-col items-center justify-center bg-white/75 rounded-2xl gap-1.5">
                            <Loader2 className="h-6 w-6 animate-spin text-slate-700" />
                            <span className="text-[11px] font-semibold text-slate-700">
                              Memperbarui QR...
                            </span>
                          </div>
                        )}
                      </div>

                      {/* Real-time QR Validity Countdown & Progress Bar */}
                      <div className="w-full max-w-[240px] space-y-1.5">
                        <div className="flex items-center justify-between text-[11px] font-semibold tabular-nums">
                          <span style={{ color: 'var(--text-secondary)' }}>Masa berlaku QR</span>
                          <span
                            className={
                              qrCountdownSec <= 12 ? 'text-amber-600' : 'text-emerald-600'
                            }
                          >
                            {qrLoading ? 'Menyegarkan...' : `${qrCountdownSec} detik`}
                          </span>
                        </div>
                        <div
                          className="h-1.5 w-full rounded-full overflow-hidden"
                          style={{ backgroundColor: 'var(--border-subtle)' }}
                        >
                          <div
                            className="h-full rounded-full transition-all duration-1000 ease-linear"
                            style={{
                              width: `${Math.max(
                                4,
                                Math.min(100, Math.round((qrCountdownSec / Math.max(1, qrTotalSec)) * 100))
                              )}%`,
                              backgroundColor: qrCountdownSec <= 12 ? '#f59e0b' : '#10b981',
                            }}
                          />
                        </div>
                        <p className="text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
                          {qrRenderSource === 'local-canvas'
                            ? 'QR dirender lokal & otomatis diperbarui sebelum kedaluwarsa.'
                            : 'QR otomatis diperbarui sebelum masa berlaku habis.'}
                        </p>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center space-y-2.5 max-w-xs">
                      <div
                        className="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center"
                        style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}
                      >
                        <QrCode className="h-6 w-6 opacity-60" style={{ color: 'var(--text-muted)' }} />
                      </div>
                      <p className="text-xs font-medium leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {qrMessage ||
                          'Klik tombol "Tampilkan QR Code" di samping untuk memuat QR terbaru dari Wapisender.'}
                      </p>
                    </div>
                  )
                ) : pairingCode ? (
                  <div className="text-center space-y-3">
                    <span
                      className="text-[11px] font-semibold uppercase tracking-wider"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      Kode Pairing 8 Karakter
                    </span>
                    <div className="flex items-center justify-center gap-2">
                      <code
                        className="text-2xl sm:text-3xl font-extrabold tracking-[0.22em] px-4 py-2 rounded-xl border tabular-nums"
                        style={{
                          color: 'var(--accent-primary)',
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-card)',
                        }}
                      >
                        {pairingCode}
                      </code>
                      <button
                        type="button"
                        onClick={handleCopyCode}
                        className="btn-secondary p-2.5"
                        title="Salin kode"
                      >
                        {copiedCode ? (
                          <Check className="h-4 w-4 text-emerald-600" />
                        ) : (
                          <Copy className="h-4 w-4" />
                        )}
                      </button>
                    </div>
                    <p className="text-[11px] max-w-xs mx-auto" style={{ color: 'var(--text-muted)' }}>
                      {pairingNote ||
                        'Segera masukkan kode di WhatsApp HP Anda (berlaku ±2 menit).'}
                    </p>
                  </div>
                ) : (
                  <div className="text-center space-y-2.5 max-w-xs">
                    <div
                      className="h-12 w-12 rounded-2xl mx-auto flex items-center justify-center"
                      style={{ backgroundColor: 'var(--bg-card)', border: '1px solid var(--border-subtle)' }}
                    >
                      <KeyRound className="h-6 w-6 opacity-60" style={{ color: 'var(--text-muted)' }} />
                    </div>
                    <p className="text-xs leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                      {pairingNote ||
                        'Masukkan nomor WhatsApp perangkat di samping lalu klik "Minta Pairing Code" untuk mendapatkan kode 8 karakter.'}
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* Right Column: Action Controls + Numbered 3-Step Guide */}
            <div className="lg:col-span-7 space-y-4">
              {connectMode === 'qr' ? (
                <>
                  <div className="flex flex-wrap items-center gap-2.5">
                    <button
                      type="button"
                      onClick={() => void handleLoadQr(false)}
                      disabled={qrLoading || connected}
                      className="btn-primary px-4 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
                    >
                      {qrLoading ? (
                        <Loader2 className="h-4 w-4 animate-spin" />
                      ) : (
                        <QrCode className="h-4 w-4" />
                      )}
                      {qrImageUrl ? 'Segarkan QR Baru' : 'Tampilkan QR Code'}
                    </button>

                    {autoPoll && !connected && (
                      <span className="text-xs font-medium text-emerald-600 inline-flex items-center gap-1.5">
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Memantau koneksi otomatis...
                      </span>
                    )}
                  </div>

                  <ol className="space-y-2.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        1
                      </span>
                      <span>
                        Buka aplikasi <strong style={{ color: 'var(--text-primary)' }}>WhatsApp</strong> di HP Admin.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        2
                      </span>
                      <span>
                        Ketuk menu <strong style={{ color: 'var(--text-primary)' }}>Perangkat Tertaut → Tautkan Perangkat</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        3
                      </span>
                      <span>
                        Arahkan kamera ke QR Code di samping sebelum masa berlaku habis. Status akan otomatis berubah menjadi{' '}
                        <strong className="text-emerald-600">Terhubung / Online</strong> beberapa detik setelah berhasil dipindai.
                      </span>
                    </li>
                  </ol>
                </>
              ) : (
                <>
                  <form onSubmit={handleRequestPairing} className="space-y-2.5">
                    <label
                      className="block text-xs font-semibold"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Nomor WhatsApp Perangkat (format 628... atau 08...)
                    </label>
                    <div className="flex flex-col sm:flex-row gap-2">
                      <div className="relative flex-1">
                        <Smartphone
                          className="h-4 w-4 absolute left-3 top-1/2 -translate-y-1/2"
                          style={{ color: 'var(--text-muted)' }}
                        />
                        <input
                          type="text"
                          value={pairingPhone}
                          onChange={(e) => setPairingPhone(e.target.value)}
                          placeholder="Contoh: 081234567890 atau 62812..."
                          disabled={connected || pairingLoading}
                          className="input-field pl-9 w-full text-sm tabular-nums"
                        />
                      </div>
                      <button
                        type="submit"
                        disabled={connected || pairingLoading}
                        className="btn-primary px-4 py-2.5 text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-2 shrink-0"
                      >
                        {pairingLoading ? (
                          <Loader2 className="h-4 w-4 animate-spin" />
                        ) : (
                          <KeyRound className="h-4 w-4" />
                        )}
                        Minta Pairing Code
                      </button>
                    </div>
                  </form>

                  <ol className="space-y-2.5 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        1
                      </span>
                      <span>
                        Masukkan nomor WhatsApp yang akan ditautkan lalu klik{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>Minta Pairing Code</strong>.
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        2
                      </span>
                      <span>
                        Di WhatsApp HP ketuk{' '}
                        <strong style={{ color: 'var(--text-primary)' }}>
                          Perangkat Tertaut → Tautkan Perangkat → Tautkan dengan Nomor Telepon
                        </strong>
                        .
                      </span>
                    </li>
                    <li className="flex items-start gap-2.5">
                      <span
                        className="h-5 w-5 rounded-full text-[11px] font-bold flex items-center justify-center shrink-0 mt-0.5 tabular-nums"
                        style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--accent-primary)' }}
                      >
                        3
                      </span>
                      <span>
                        Ketik kode 8 karakter yang tampil di kotak sebelah kiri. Status akan otomatis berubah menjadi{' '}
                        <strong className="text-emerald-600">Terhubung / Online</strong> setelah terverifikasi.
                      </span>
                    </li>
                  </ol>
                </>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Webhook Wapisender Configuration Card (Required for Live Chat & Group Activity Analytics) */}
      {isSuperAdmin && (
        <div className="surface-card p-4 space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Webhook className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <div>
                <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  Pengaturan Webhook Wapisender (Untuk Live Chat & Analitik Keaktifan Grup)
                </h4>
                <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  Tempel URL Webhook di bawah ini pada pengaturan Device di dashboard <strong>app.wapisender.id</strong> agar seluruh pesan masuk/keluar tercatat otomatis di Sheet <code>20_WA_Chat_Log</code>.
                </p>
              </div>
            </div>
            <span
              className="self-start sm:self-auto text-[11px] font-semibold px-2.5 py-1 rounded-lg whitespace-nowrap"
              style={{
                backgroundColor: meta?.lastWebhookAt
                  ? 'rgba(16, 185, 129, 0.14)'
                  : 'rgba(245, 158, 11, 0.14)',
                color: meta?.lastWebhookAt ? '#047857' : '#b45309',
              }}
            >
              {meta?.lastWebhookAt
                ? `Webhook Aktif · Terakhir ${meta.lastWebhookAt}`
                : 'Menunggu Event Webhook'}
            </span>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* Webhook URL & Optional Secret */}
            <div className="lg:col-span-7 space-y-2.5">
              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Webhook URL Siap Pakai (Salin ke Wapisender)
                </label>
                <div className="flex gap-2">
                  <div className="relative flex-1 min-w-0">
                    <Link2
                      className="h-3.5 w-3.5 absolute left-3 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      readOnly
                      value={
                        computedWebhookUrl ||
                        'Belum ada endpoint server — atur di menu Pengaturan terlebih dahulu'
                      }
                      className="input-field pl-8 w-full text-xs font-mono"
                    />
                  </div>
                  <button
                    type="button"
                    onClick={handleCopyWebhookUrl}
                    disabled={!computedWebhookUrl}
                    className="btn-primary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                  >
                    {copiedWebhookUrl ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}
                    Salin URL
                  </button>
                </div>
                {meta?.webhookSecretConfigured && !webhookSecretInput && (
                  <p className="text-[11px] mt-1 text-amber-600">
                    Webhook Secret aktif di server ({meta.webhookSecretMasked}). Pastikan parameter <code>?secret=...</code> terpasang pada URL di dashboard Wapisender, atau hapus secret jika tidak dipakai.
                  </p>
                )}
              </div>

              <div>
                <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Webhook Secret Keamanan (Opsional — {meta?.webhookSecretConfigured ? `Terpasang: ${meta.webhookSecretMasked}` : 'Belum dipasang'})
                </label>
                <div className="flex flex-wrap gap-2">
                  <input
                    type="text"
                    value={webhookSecretInput}
                    onChange={(e) => setWebhookSecretInput(e.target.value)}
                    placeholder="Opsional: ketik kode rahasia webhook (mis. sapadai-wh-2026)"
                    className="input-field flex-1 min-w-[200px] text-xs font-mono"
                  />
                  <button
                    type="button"
                    disabled={savingWebhookSecret || !webhookSecretInput.trim()}
                    onClick={() => void handleSaveWebhookSecret(false)}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    {savingWebhookSecret && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                    Simpan Secret
                  </button>
                  {meta?.webhookSecretConfigured && (
                    <button
                      type="button"
                      disabled={savingWebhookSecret}
                      onClick={() => void handleSaveWebhookSecret(true)}
                      className="px-2.5 py-1.5 rounded-xl border text-xs font-semibold text-rose-600 hover:bg-rose-50 inline-flex items-center gap-1 cursor-pointer"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Hapus Secret
                    </button>
                  )}
                </div>
              </div>

              {meta?.lastWebhookAt && (
                <div
                  className="rounded-xl px-3 py-2 text-[11px] flex flex-wrap gap-x-4 gap-y-1 border"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
                >
                  <span>Event Terakhir: <strong>{meta.lastWebhookEvent || '-'}</strong></span>
                  <span>Waktu: <strong className="tabular-nums">{meta.lastWebhookAt}</strong></span>
                  {meta.lastWebhookDevice && (
                    <span>Device: <strong className="font-mono">{meta.lastWebhookDevice}</strong></span>
                  )}
                </div>
              )}
            </div>

            {/* 4-Step Guide */}
            <div
              className="lg:col-span-5 rounded-xl border p-3 space-y-1.5 text-[11px]"
              style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)', color: 'var(--text-secondary)' }}
            >
              <p className="font-bold text-xs" style={{ color: 'var(--text-primary)' }}>
                Langkah Pengaturan di Dashboard Wapisender:
              </p>
              <ol className="list-decimal list-inside space-y-1 leading-relaxed">
                <li>Buka <strong>app.wapisender.id</strong> → menu <strong>Devices</strong> → pilih perangkat aktif Anda.</li>
                <li>Buka tab/menu <strong>Webhook</strong> pada perangkat tersebut.</li>
                <li>Tempel <strong>Webhook URL</strong> di sebelah kiri dan pilih metode <strong>POST (JSON)</strong>.</li>
                <li>Aktifkan event <strong>Message Received / Incoming</strong>, <strong>Message Sent</strong>, dan <strong>Device Connection</strong>, lalu klik <strong>Save</strong>.</li>
              </ol>
            </div>
          </div>
        </div>
      )}

      {/* Confirm Logout Modal */}
      <AppModal
        open={confirmLogoutOpen}
        onClose={() => setConfirmLogoutOpen(false)}
        title="Putuskan Koneksi Perangkat WhatsApp?"
        subtitle="Sesi WhatsApp pada Wapisender akan dihentikan hingga Anda menautkan ulang."
        maxWidthClass="max-w-md"
        footer={
          <>
            <button
              type="button"
              onClick={() => setConfirmLogoutOpen(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="button"
              onClick={() => void handleDeviceAction('logout')}
              disabled={deviceActionBusy === 'logout'}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-rose-600 text-white hover:bg-rose-700 inline-flex items-center gap-1.5 cursor-pointer"
            >
              {deviceActionBusy === 'logout' && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Ya, Putuskan
            </button>
          </>
        }
      >
        <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
          Setelah diputuskan, fitur broadcast, pengiriman pesan, dan manajemen grup baru bisa dipakai kembali setelah Scan QR atau Passkey ulang.
        </p>
      </AppModal>

      {/* Safe Wapisender Credentials Modal */}
      <AppModal
        open={credModalOpen}
        onClose={() => {
          setCredApiKey('');
          setCredDeviceKey('');
          setCredModalOpen(false);
        }}
        title="Pengaturan Kredensial Wapisender (Server-Side)"
        subtitle="Disimpan langsung ke Script Properties Google Apps Script — tidak pernah disimpan di browser atau GitHub."
        maxWidthClass="max-w-lg"
        onSubmit={handleSaveWapisenderCreds}
        footer={
          <>
            <button
              type="button"
              onClick={() => {
                setCredApiKey('');
                setCredDeviceKey('');
                setCredModalOpen(false);
              }}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled={savingCred}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              {savingCred && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              Simpan ke Server
            </button>
          </>
        }
      >
        <div className="space-y-3">
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Wapisender Base URL
            </label>
            <input
              type="url"
              value={credBaseUrl}
              onChange={(e) => setCredBaseUrl(e.target.value)}
              placeholder="https://wapisender.id/api"
              required
              className="input-field w-full text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              Device Key Wapisender {meta?.deviceKeyConfigured ? `(Saat ini: ${meta.deviceKeyMasked})` : ''}
            </label>
            <input
              type="text"
              value={credDeviceKey}
              onChange={(e) => setCredDeviceKey(e.target.value)}
              placeholder="Kosongkan jika tidak ingin mengubah Device Key"
              className="input-field w-full text-sm font-mono"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
              API Key Wapisender {meta?.apiKeyConfigured ? `(Saat ini: ${meta.apiKeyMasked})` : ''}
            </label>
            <input
              type="password"
              value={credApiKey}
              onChange={(e) => setCredApiKey(e.target.value)}
              placeholder="Kosongkan jika tidak ingin mengubah API Key"
              autoComplete="new-password"
              className="input-field w-full text-sm font-mono"
            />
          </div>
          <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
            Nilai rahasia hanya dikirim melalui HTTPS ke Google Apps Script Anda dan langsung dibersihkan dari memori browser setelah tersimpan.
          </p>
        </div>
      </AppModal>
    </div>
  );
};

/* ============================================================================
   TAB 2: CHAT LANGSUNG & BROADCAST MASSAL ANTI-BAN
   ============================================================================ */

interface WaChatBroadcastTabProps {
  actor: { actorId: string; actorName: string; actorRole: string };
  users: UserAccount[];
  kelompokList: KelompokDai[];
  groups: WaLiveGroupItem[];
  groupDetailsMap: Record<string, WaLiveGroupItem>;
  auditRules: WaGroupAuditRule[];
  specialContacts: WaSpecialContact[];
  broadcastJobs: WaBroadcastCampaignJob[];
  broadcastHistory: WaBroadcastHistoryItem[];
  onCreateBroadcastJob: (params: CreateBroadcastJobParams) => void;
  onBulkStartNow: (jobIds: string[]) => void;
  onBulkPause: (jobIds: string[]) => void;
  onBulkCancel: (jobIds: string[]) => void;
  onRecipientAction: (jobId: string, itemKey: string, action: WaRecipientRowAction) => void;
  onRemoveBroadcastJob: (jobId: string) => void;
  onAppendSingleHistory: (item: WaBroadcastHistoryItem) => void;
  onToast: (msg: string) => void;
}

const QUICK_PRIMARY_VARS = [
  '{sk_penempatan}',
  '{nama}',
  '{sapaan}',
  '{id_dai}',
  '{unit}',
  '{provinsi}',
  '{kabupaten}',
  '{kelompok}',
  '{status}',
  '{link_grup}',
];

const PLACEHOLDER_GROUP_LABELS: Record<string, string> = {
  sk_penempatan: 'SK & Penempatan',
  identitas: 'Identitas & Akun',
  profil: 'Profil & Pembinaan',
  grup_waktu: 'Grup & Waktu',
};

const WaPlaceholderTray: React.FC<{
  onInsert: (token: string) => void;
}> = ({ onInsert }) => {
  const [expanded, setExpanded] = useState(false);
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-1">
        {QUICK_PRIMARY_VARS.map((v) => {
          const isSk = v === '{sk_penempatan}';
          return (
            <button
              key={v}
              type="button"
              onClick={() => onInsert(v)}
              className="px-2 py-0.5 rounded-md text-[11px] font-mono border hover:opacity-85 cursor-pointer transition-colors"
              style={{
                borderColor: isSk ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: isSk ? 'var(--accent-soft)' : 'transparent',
                color: isSk ? 'var(--accent-primary)' : 'var(--text-secondary)',
                fontWeight: isSk ? 700 : 500,
              }}
              title={isSk ? 'SK Penempatan Dai/Daiyah' : `Sisipkan ${v}`}
            >
              {v}
            </button>
          );
        })}
        <button
          type="button"
          onClick={() => setExpanded((p) => !p)}
          className="px-2 py-0.5 rounded-md text-[11px] font-semibold border inline-flex items-center gap-1 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-subtle)',
            color: 'var(--accent-primary)',
          }}
        >
          <Sparkles className="h-3 w-3" />
          {expanded ? 'Tutup Variabel' : `Semua (${WA_TEMPLATE_PLACEHOLDERS.length})`}
          {expanded ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
        </button>
      </div>

      {expanded && (
        <div
          className="rounded-xl border p-2.5 space-y-2"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          {(['sk_penempatan', 'identitas', 'profil', 'grup_waktu'] as const).map((grp) => (
            <div key={grp} className="space-y-1">
              <p className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                {PLACEHOLDER_GROUP_LABELS[grp]}
              </p>
              <div className="flex flex-wrap gap-1">
                {WA_TEMPLATE_PLACEHOLDERS.filter((p) => p.group === grp).map((p) => (
                  <button
                    key={p.token}
                    type="button"
                    onClick={() => onInsert(p.token)}
                    className="px-2 py-0.5 rounded-md text-[11px] border hover:opacity-85 cursor-pointer inline-flex items-center gap-1"
                    style={{
                      borderColor: p.highlight ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      backgroundColor: p.highlight ? 'var(--accent-soft)' : 'var(--bg-card)',
                      color: p.highlight ? 'var(--accent-primary)' : 'var(--text-secondary)',
                    }}
                  >
                    <code className="font-mono font-semibold">{p.token}</code>
                    <span className="text-[10px] opacity-75">{p.label}</span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};

const MAX_WA_ATTACHMENT_BYTES = 10 * 1024 * 1024; // 10 MB aman untuk GAS + Wapisender

export const WaChatBroadcastTab: React.FC<WaChatBroadcastTabProps> = ({
  actor,
  users,
  kelompokList,
  groups,
  groupDetailsMap,
  auditRules,
  specialContacts,
  broadcastJobs,
  broadcastHistory,
  onCreateBroadcastJob,
  onBulkStartNow,
  onBulkPause,
  onBulkCancel,
  onRecipientAction,
  onRemoveBroadcastJob,
  onAppendSingleHistory,
  onToast,
}) => {
  const [subMode, setSubMode] = useState<'single' | 'broadcast'>('broadcast');

  // --- SINGLE CHAT STATE ---
  const [singleTargetType, setSingleTargetType] = useState<'dai' | 'special' | 'group' | 'manual'>('dai');
  const [singleSearch, setSingleSearch] = useState('');
  const [selectedSingleTarget, setSelectedSingleTarget] = useState('');
  const [manualPhone, setManualPhone] = useState('');
  const [singleMessage, setSingleMessage] = useState('');
  const [singleAttachment, setSingleAttachment] = useState<WaMediaAttachment | null>(null);
  const [singleSimulateTyping, setSingleSimulateTyping] = useState(true);
  const [sendingSingle, setSendingSingle] = useState(false);
  const singleFileInputRef = useRef<HTMLInputElement | null>(null);

  // --- BROADCAST AUDIENCE SOURCE & FILTER STATE ---
  const [bcSourceTab, setBcSourceTab] = useState<'sdm' | 'manual' | 'excel'>('sdm');
  const [bcStatuses, setBcStatuses] = useState<string[]>(['Aktif']);
  const [bcGender, setBcGender] = useState<'ALL' | 'L' | 'P'>('ALL');
  const [bcKelompokIds, setBcKelompokIds] = useState<string[]>([]);
  const [bcProvinsi, setBcProvinsi] = useState('ALL');
  const [bcIncludeSpecial, setBcIncludeSpecial] = useState(false);
  const [bcMissingRuleId, setBcMissingRuleId] = useState('');
  const [bcSearch, setBcSearch] = useState('');
  const [bcCheckedKeys, setBcCheckedKeys] = useState<Set<string>>(new Set());

  // Manual Paste & Excel Import state
  const [bcManualText, setBcManualText] = useState('');
  const [bcExcelFileName, setBcExcelFileName] = useState('');
  const [bcExcelItems, setBcExcelItems] = useState<ImportedWaRecipient[]>([]);
  const [bcExcelSkipped, setBcExcelSkipped] = useState(0);
  const [bcExcelLoading, setBcExcelLoading] = useState(false);
  const bcExcelInputRef = useRef<HTMLInputElement | null>(null);

  // Final Staging Recipient List (Daftar Penerima Final yang bisa ditinjau & dihapus)
  const [stagedRecipients, setStagedRecipients] = useState<BroadcastRecipientItem[]>([]);
  const [stagedSearch, setStagedSearch] = useState('');

  // --- BROADCAST MESSAGE, ATTACHMENT & DELAY STATE ---
  const [bcTitle, setBcTitle] = useState('');
  const [bcMessage, setBcMessage] = useState(
    'Assalamualaikum warahmatullahi wabarakatuh {sapaan} {nama},\n\n'
  );
  const [bcAttachment, setBcAttachment] = useState<WaMediaAttachment | null>(null);
  const bcFileInputRef = useRef<HTMLInputElement | null>(null);
  const [bcBatchSize, setBcBatchSize] = useState(8);
  const [bcMinDelay, setBcMinDelay] = useState(4);
  const [bcMaxDelay, setBcMaxDelay] = useState(9);
  const [bcBatchPause, setBcBatchPause] = useState(25);
  const [bcSimulateTyping, setBcSimulateTyping] = useState(true);

  // Pre-Send Preview Modal state
  const [previewModalOpen, setPreviewModalOpen] = useState(false);
  const [previewSampleIdx, setPreviewSampleIdx] = useState(0);
  const [previewSnapshotMs, setPreviewSnapshotMs] = useState<number>(() => Date.now());

  const userKelompokMap = useMemo(() => buildUserKelompokNamesMap(kelompokList), [kelompokList]);

  const provinsiOptions = useMemo(() => {
    const set = new Set<string>();
    users.forEach((u) => {
      if (u.provinsiPenempatan) set.add(u.provinsiPenempatan);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [users]);

  const singleOptions = useMemo(() => {
    const q = singleSearch.trim().toLowerCase();
    if (singleTargetType === 'dai') {
      return users
        .filter((u) => normalizeWhatsApp(u.whatsapp).length >= 10)
        .map((u) => ({
          value: u.id,
          label: `${getCanonicalDaiName(u)} · ${u.id}`,
          sub: `${normalizeWhatsApp(u.whatsapp)} · ${u.provinsiPenempatan || '-'}`,
          wa: normalizeWhatsApp(u.whatsapp),
          user: u,
        }))
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.sub.toLowerCase().includes(q)
        )
        .slice(0, 60);
    }
    if (singleTargetType === 'special') {
      return specialContacts
        .filter((s) => normalizeWhatsApp(s.wa).length >= 10)
        .map((s) => ({
          value: s.id,
          label: `${s.nama} (${s.jabatan || 'Orang Khusus'})`,
          sub: normalizeWhatsApp(s.wa),
          wa: normalizeWhatsApp(s.wa),
          special: s,
        }))
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.sub.toLowerCase().includes(q)
        );
    }
    if (singleTargetType === 'group') {
      return groups
        .map((g) => ({
          value: g.jid,
          label: g.name,
          sub: `${g.jid} · ${g.participantCount} peserta`,
          wa: g.jid,
          group: g,
        }))
        .filter(
          (item) =>
            !q ||
            item.label.toLowerCase().includes(q) ||
            item.sub.toLowerCase().includes(q)
        );
    }
    return [];
  }, [singleTargetType, singleSearch, users, specialContacts, groups]);

  const matchedBroadcastRecipients = useMemo<BroadcastRecipientItem[]>(() => {
    const list: BroadcastRecipientItem[] = [];
    const seenPhones = new Set<string>();

    // Mode khusus: Hanya yang BELUM bergabung pada grup terpantau tertentu
    if (bcMissingRuleId) {
      const rule = auditRules.find((r) => r.id === bcMissingRuleId);
      if (rule) {
        const live = groupDetailsMap[rule.groupJid] || groups.find((g) => g.jid === rule.groupJid);
        const audit = computeGroupAudit(rule, live, users, kelompokList, specialContacts);
        for (const m of audit.missingTargets) {
          if (!m.hasValidWa || seenPhones.has(m.wa)) continue;
          seenPhones.add(m.wa);
          const u = m.kind === 'dai' ? users.find((x) => x.id === m.id) : undefined;
          list.push({
            key: m.key,
            nama: m.nama,
            wa: m.wa,
            id: m.id,
            kind: m.kind,
            provinsi: u?.provinsiPenempatan || '',
            kabupaten: u?.kabupatenPenempatan || '',
            unit: u?.unitPenempatan || '',
            kelompok: m.kelompokNames.join(', '),
            status: m.statusKeaktifan || m.jabatan || 'Khusus',
            user: u,
          });
        }
        return list;
      }
    }

    const statusSet = new Set(bcStatuses.map((s) => s.toLowerCase()));
    const klpMemberSet = new Set<string>();
    if (bcKelompokIds.length > 0) {
      for (const k of kelompokList) {
        if (bcKelompokIds.includes(k.id)) {
          (k.memberIds || []).forEach((id) => klpMemberSet.add(String(id).toUpperCase()));
        }
      }
    }

    for (const u of users) {
      const wa = normalizeWhatsApp(u.whatsapp);
      if (!wa || wa.length < 10 || seenPhones.has(wa)) continue;
      const st = String(u.statusKeaktifan || 'Aktif').toLowerCase();
      const stOk =
        statusSet.size === 0 ||
        statusSet.has(st) ||
        (statusSet.has('tidak aktif') && st === 'nonaktif');
      if (!stOk) continue;
      if (bcGender !== 'ALL' && u.gender !== bcGender) continue;
      if (bcProvinsi !== 'ALL' && u.provinsiPenempatan !== bcProvinsi) continue;
      if (bcKelompokIds.length > 0 && !klpMemberSet.has(u.id.toUpperCase())) continue;

      seenPhones.add(wa);
      list.push({
        key: `DAI:${u.id}`,
        nama: getCanonicalDaiName(u),
        wa,
        id: u.id,
        kind: 'dai',
        provinsi: u.provinsiPenempatan || '',
        kabupaten: u.kabupatenPenempatan || '',
        unit: u.unitPenempatan || '',
        kelompok: (userKelompokMap.get(u.id.toUpperCase()) || []).join(', '),
        status: u.statusKeaktifan || 'Aktif',
        user: u,
      });
    }

    if (bcIncludeSpecial) {
      for (const s of specialContacts) {
        const wa = normalizeWhatsApp(s.wa);
        if (!wa || wa.length < 10 || seenPhones.has(wa)) continue;
        seenPhones.add(wa);
        list.push({
          key: `SPC:${s.id}`,
          nama: s.nama,
          wa,
          id: s.id,
          kind: 'special',
          provinsi: '',
          kabupaten: '',
          unit: s.jabatan || 'Orang Khusus',
          kelompok: s.jabatan || 'Orang Khusus',
          status: 'Orang Khusus',
        });
      }
    }

    return list;
  }, [
    bcMissingRuleId,
    auditRules,
    groupDetailsMap,
    groups,
    users,
    kelompokList,
    specialContacts,
    bcStatuses,
    bcGender,
    bcProvinsi,
    bcKelompokIds,
    bcIncludeSpecial,
    userKelompokMap,
  ]);

  const visibleRecipientsPreview = useMemo(() => {
    const q = bcSearch.trim().toLowerCase();
    if (!q) return matchedBroadcastRecipients;
    return matchedBroadcastRecipients.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.wa.includes(q) ||
        r.id.toLowerCase().includes(q) ||
        r.kelompok.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q)
    );
  }, [matchedBroadcastRecipients, bcSearch]);

  const checkedInVisible = useMemo(
    () => visibleRecipientsPreview.filter((r) => bcCheckedKeys.has(r.key)),
    [visibleRecipientsPreview, bcCheckedKeys]
  );

  const parsedManualItems = useMemo(
    () => parseManualRecipientsText(bcManualText),
    [bcManualText]
  );

  const filteredStagedRecipients = useMemo(() => {
    const q = stagedSearch.trim().toLowerCase();
    if (!q) return stagedRecipients;
    return stagedRecipients.filter(
      (r) =>
        r.nama.toLowerCase().includes(q) ||
        r.wa.includes(q) ||
        r.kelompok.toLowerCase().includes(q) ||
        r.unit.toLowerCase().includes(q)
    );
  }, [stagedRecipients, stagedSearch]);

  const stagedPhoneSet = useMemo(
    () => new Set(stagedRecipients.map((r) => r.wa)),
    [stagedRecipients]
  );

  // Add recipients into Staging List (deduplicated by WA)
  const addToStagingList = (incoming: BroadcastRecipientItem[], sourceLabel: string) => {
    if (incoming.length === 0) {
      onToast(`Belum ada penerima yang dipilih dari ${sourceLabel}.`);
      return;
    }
    const existingSet = new Set(stagedRecipients.map((r) => r.wa));
    const toAdd: BroadcastRecipientItem[] = [];
    let dup = 0;
    for (const item of incoming) {
      if (!item.wa || item.wa.length < 10) continue;
      if (existingSet.has(item.wa)) {
        dup++;
        continue;
      }
      existingSet.add(item.wa);
      toAdd.push(item);
    }
    if (toAdd.length === 0) {
      onToast(`Semua nomor (${dup}) sudah ada di Daftar Penerima.`);
      return;
    }
    setStagedRecipients((prev) => [...prev, ...toAdd]);
    onToast(
      `${formatNumberId(toAdd.length)} penerima dari ${sourceLabel} ditambahkan ke Daftar Penerima${
        dup > 0 ? ` (${dup} duplikat dilewati)` : ''
      }.`
    );
  };

  const handleSelectAllFiltered = () => {
    setBcCheckedKeys((prev) => {
      const next = new Set(prev);
      visibleRecipientsPreview.forEach((r) => next.add(r.key));
      return next;
    });
  };

  const handleDeselectAllFiltered = () => {
    setBcCheckedKeys((prev) => {
      const next = new Set(prev);
      visibleRecipientsPreview.forEach((r) => next.delete(r.key));
      return next;
    });
  };

  const handleAddCheckedSdmToStaging = () => {
    addToStagingList(checkedInVisible, 'Filter SDM');
  };

  const handleAddManualToStaging = () => {
    const mapped: BroadcastRecipientItem[] = parsedManualItems.map((m) => ({
      key: `MAN:${m.wa}`,
      nama: m.nama,
      wa: m.wa,
      id: m.wa,
      kind: 'manual',
      provinsi: m.provinsi,
      kabupaten: '',
      unit: m.unit,
      kelompok: m.kelompok,
      status: m.keterangan || 'Impor Manual',
    }));
    addToStagingList(mapped, 'Impor Manual');
    if (mapped.length > 0) setBcManualText('');
  };

  const handleExcelFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setBcExcelLoading(true);
    try {
      const parsed = await parseWaRecipientsExcelFile(file);
      if (parsed.error) {
        onToast(parsed.error);
        setBcExcelItems([]);
        setBcExcelFileName('');
        setBcExcelSkipped(0);
      } else {
        setBcExcelFileName(file.name);
        setBcExcelItems(parsed.items);
        setBcExcelSkipped(parsed.skipped);
        onToast(
          `File "${file.name}" terbaca: ${parsed.items.length} nomor valid${
            parsed.skipped > 0 ? `, ${parsed.skipped} baris dilewati` : ''
          }.`
        );
      }
    } finally {
      setBcExcelLoading(false);
      e.target.value = '';
    }
  };

  const handleAddExcelToStaging = () => {
    const mapped: BroadcastRecipientItem[] = bcExcelItems.map((m) => ({
      key: `XLS:${m.wa}`,
      nama: m.nama,
      wa: m.wa,
      id: m.wa,
      kind: 'excel',
      provinsi: m.provinsi,
      kabupaten: '',
      unit: m.unit,
      kelompok: m.kelompok,
      status: m.keterangan || 'Impor Excel',
    }));
    addToStagingList(mapped, `Excel (${bcExcelFileName || 'file'})`);
    if (mapped.length > 0) {
      setBcExcelItems([]);
      setBcExcelFileName('');
      setBcExcelSkipped(0);
    }
  };

  const handlePickAttachment = async (
    e: React.ChangeEvent<HTMLInputElement>,
    target: 'single' | 'broadcast'
  ) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    if (file.size > MAX_WA_ATTACHMENT_BYTES) {
      onToast(
        `Ukuran file "${file.name}" (${formatFileSizeBytes(file.size)}) melebihi batas maksimal 10 MB.`
      );
      return;
    }
    try {
      const att = await readFileAsWaAttachment(file);
      if (target === 'single') setSingleAttachment(att);
      else setBcAttachment(att);
      onToast(`Lampiran "${att.fileName}" siap dikirim (${formatFileSizeBytes(att.sizeBytes)}).`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Gagal membaca file lampiran.');
    }
  };

  // Helper to render message template for any BroadcastRecipientItem
  const renderBroadcastMessageFor = (recipient?: BroadcastRecipientItem): string => {
    if (!recipient) return bcMessage;
    const missingRule = bcMissingRuleId
      ? auditRules.find((r) => r.id === bcMissingRuleId)
      : undefined;
    const missingLive = missingRule
      ? groupDetailsMap[missingRule.groupJid] || groups.find((g) => g.jid === missingRule.groupJid)
      : undefined;
    const vars = recipient.user
      ? buildTemplateVarsFromUser(recipient.user, recipient.kelompok, {
          namaGrup: missingRule?.groupName || '',
          linkGrup: missingLive?.inviteLink || '',
        })
      : {
          nama: recipient.nama,
          id: recipient.id,
          wa: recipient.wa,
          provinsi: recipient.provinsi,
          kabupaten: recipient.kabupaten,
          unit: recipient.unit,
          kelompok: recipient.kelompok,
          status: recipient.status,
          namaGrup: missingRule?.groupName || '',
          linkGrup: missingLive?.inviteLink || '',
        };
    return interpolateWaTemplate(bcMessage, vars);
  };

  const singlePreviewText = useMemo(() => {
    if (!singleMessage.trim()) return '';
    if (singleTargetType === 'dai' && selectedSingleTarget) {
      const u = users.find((x) => x.id === selectedSingleTarget);
      if (u) {
        return interpolateWaTemplate(
          singleMessage,
          buildTemplateVarsFromUser(u, userKelompokMap.get(u.id.toUpperCase()) || [])
        );
      }
    } else if (singleTargetType === 'special' && selectedSingleTarget) {
      const s = specialContacts.find((x) => x.id === selectedSingleTarget);
      if (s) {
        return interpolateWaTemplate(singleMessage, {
          nama: s.nama,
          wa: normalizeWhatsApp(s.wa),
          unit: s.jabatan,
          kelompok: s.jabatan,
          status: 'Orang Khusus',
        });
      }
    } else if (singleTargetType === 'group' && selectedSingleTarget) {
      const g = groups.find((x) => x.jid === selectedSingleTarget);
      if (g) {
        return interpolateWaTemplate(singleMessage, {
          nama: g.name,
          namaGrup: g.name,
          linkGrup: g.inviteLink || '',
        });
      }
    }
    return '';
  }, [singleMessage, singleTargetType, selectedSingleTarget, users, specialContacts, groups, userKelompokMap]);

  const scheduleEstimate = useMemo(
    () =>
      estimateBatchSchedule({
        totalTargets: stagedRecipients.length,
        batchSize: Math.max(1, Math.min(30, bcBatchSize)),
        minDelaySec: Math.max(2, bcMinDelay),
        maxDelaySec: Math.max(bcMinDelay, bcMaxDelay),
        batchPauseSec: Math.max(3, bcBatchPause),
        startTimeMs: previewModalOpen ? previewSnapshotMs : Date.now(),
        delayPerItem: true,
      }),
    [
      stagedRecipients.length,
      bcBatchSize,
      bcMinDelay,
      bcMaxDelay,
      bcBatchPause,
      previewModalOpen,
      previewSnapshotMs,
    ]
  );

  const handleSendSingle = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!singleMessage.trim() && !singleAttachment) {
      onToast('Isi pesan atau lampirkan file terlebih dahulu.');
      return;
    }
    let to = '';
    let group = '';
    let targetLabel = '';
    let targetCleanName = '';
    let finalMsg = singleMessage.trim();

    if (singleTargetType === 'manual') {
      const cleaned = manualPhone.trim();
      if (cleaned.includes('@g.us')) {
        group = cleaned;
        targetLabel = cleaned;
        targetCleanName = cleaned;
      } else {
        to = normalizeWhatsApp(cleaned);
        if (!to || to.length < 10) {
          onToast('Nomor WA tujuan tidak valid.');
          return;
        }
        targetLabel = to;
        targetCleanName = to;
      }
    } else if (singleTargetType === 'group') {
      if (!selectedSingleTarget) {
        onToast('Pilih grup tujuan terlebih dahulu.');
        return;
      }
      group = selectedSingleTarget;
      const g = groups.find((x) => x.jid === selectedSingleTarget);
      targetLabel = g ? g.name : selectedSingleTarget;
      targetCleanName = targetLabel;
      finalMsg = interpolateWaTemplate(finalMsg, {
        nama: targetLabel,
        namaGrup: targetLabel,
        linkGrup: g?.inviteLink || '',
      });
    } else if (singleTargetType === 'dai') {
      const u = users.find((x) => x.id === selectedSingleTarget);
      if (!u) {
        onToast('Pilih Dai/Daiyah tujuan terlebih dahulu.');
        return;
      }
      to = normalizeWhatsApp(u.whatsapp);
      targetCleanName = getCanonicalDaiName(u);
      targetLabel = `${targetCleanName} (${to})`;
      finalMsg = interpolateWaTemplate(
        finalMsg,
        buildTemplateVarsFromUser(u, userKelompokMap.get(u.id.toUpperCase()) || [])
      );
    } else if (singleTargetType === 'special') {
      const s = specialContacts.find((x) => x.id === selectedSingleTarget);
      if (!s) {
        onToast('Pilih Orang Khusus tujuan terlebih dahulu.');
        return;
      }
      to = normalizeWhatsApp(s.wa);
      targetCleanName = s.nama;
      targetLabel = `${s.nama} (${to})`;
      finalMsg = interpolateWaTemplate(finalMsg, {
        nama: s.nama,
        wa: to,
        unit: s.jabatan,
        kelompok: s.jabatan,
        status: 'Orang Khusus',
      });
    }

    setSendingSingle(true);
    try {
      let mediaUrl: string | undefined;
      let mediaType: 'image' | 'document' | 'video' | 'audio' | undefined;
      let mediaFilename: string | undefined;
      let mediaMimeType: string | undefined;

      if (singleAttachment) {
        if (singleAttachment.uploadedUrl) {
          mediaUrl = singleAttachment.uploadedUrl;
          mediaType = singleAttachment.mediaType;
          mediaFilename = singleAttachment.fileName;
          mediaMimeType = singleAttachment.mimeType;
        } else if (singleAttachment.base64) {
          const upRes = await apiService.waUploadAttachment({
            fileName: singleAttachment.fileName,
            mimeType: singleAttachment.mimeType,
            base64: singleAttachment.base64,
            ...actor,
          });
          if (!upRes.ok || !upRes.url) {
            onToast(upRes.error || 'Gagal mengunggah file lampiran ke Google Drive.');
            return;
          }
          mediaUrl = upRes.url;
          mediaType = upRes.mediaType || singleAttachment.mediaType;
          mediaFilename = singleAttachment.fileName;
          mediaMimeType = singleAttachment.mimeType;
        }
      }

      const res = await apiService.waSendMessage({
        to: to || undefined,
        group: group || undefined,
        targetName: targetCleanName,
        message: finalMsg,
        mediaUrl,
        mediaType,
        mediaFilename,
        mediaMimeType,
        simulateTyping: singleSimulateTyping,
        isPriority: true,
        ...actor,
      });
      if (res.ok) {
        onToast(`Pesan berhasil dikirim ke ${targetLabel}.`);
        onAppendSingleHistory({
          id: `MSG-${Date.now().toString(36).toUpperCase()}`,
          timestamp: new Date().toLocaleTimeString('id-ID', {
            hour: '2-digit',
            minute: '2-digit',
            second: '2-digit',
          }),
          mode: 'single',
          targetSummary: targetLabel,
          messagePreview:
            finalMsg.slice(0, 90) || (mediaFilename ? `[Lampiran: ${mediaFilename}]` : ''),
          attachmentName: mediaFilename,
          total: 1,
          sent: 1,
          failed: 0,
          status: 'Selesai',
        });
        setSingleMessage('');
        setSingleAttachment(null);
      } else {
        onToast(res.error || 'Gagal mengirim pesan WhatsApp.');
      }
    } finally {
      setSendingSingle(false);
    }
  };

  const validateBeforeBroadcast = (): boolean => {
    if (stagedRecipients.length === 0) {
      onToast(
        'Daftar Penerima masih kosong. Pilih target atau impor nomor lalu klik "Tambahkan ke Daftar Penerima".'
      );
      return false;
    }
    if (!bcMessage.trim() && !bcAttachment) {
      onToast('Isi pesan broadcast atau lampirkan file terlebih dahulu.');
      return false;
    }
    return true;
  };

  const handleOpenPreviewModal = () => {
    if (!validateBeforeBroadcast()) return;
    setPreviewSampleIdx(0);
    setPreviewSnapshotMs(Date.now());
    setPreviewModalOpen(true);
  };

  const handleDispatchBroadcast = (startImmediately: boolean) => {
    if (!validateBeforeBroadcast()) return;
    const missingRule = bcMissingRuleId
      ? auditRules.find((r) => r.id === bcMissingRuleId)
      : undefined;
    const missingLive = missingRule
      ? groupDetailsMap[missingRule.groupJid] || groups.find((g) => g.jid === missingRule.groupJid)
      : undefined;

    const autoTitle =
      bcTitle.trim() ||
      (missingRule
        ? `Undangan Grup: ${missingRule.groupName} (${stagedRecipients.length} org)`
        : `Broadcast ${new Date().toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit' })} (${stagedRecipients.length} target)`);

    onCreateBroadcastJob({
      title: autoTitle,
      recipients: [...stagedRecipients],
      messageTemplate: bcMessage,
      attachment: bcAttachment ? { ...bcAttachment } : null,
      batchSize: Math.max(1, Math.min(30, bcBatchSize)),
      minDelaySec: Math.max(2, bcMinDelay),
      maxDelaySec: Math.max(bcMinDelay, bcMaxDelay),
      batchPauseSec: Math.max(3, bcBatchPause),
      simulateTyping: bcSimulateTyping,
      targetSummary: autoTitle,
      linkGrup: missingLive?.inviteLink || '',
      namaGrup: missingRule?.groupName || '',
      startImmediately,
    });

    setPreviewModalOpen(false);
    setBcTitle('');
  };

  const toggleStatusChip = (st: string) => {
    setBcStatuses((prev) =>
      prev.includes(st) ? prev.filter((x) => x !== st) : [...prev, st]
    );
  };

  const toggleKelompokChip = (id: string) => {
    setBcKelompokIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const activeRunningCount = broadcastJobs.filter((j) => j.status === 'running').length;
  const activeQueuedCount = broadcastJobs.filter((j) => j.status === 'queued' || j.status === 'paused').length;

  const previewSampleRecipient =
    stagedRecipients[Math.min(previewSampleIdx, Math.max(0, stagedRecipients.length - 1))];

  return (
    <div className="space-y-4">
      {/* Sub-mode switch */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          className="inline-flex rounded-xl p-1 border"
          style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
        >
          <button
            type="button"
            onClick={() => setSubMode('broadcast')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: subMode === 'broadcast' ? 'var(--accent-primary)' : 'transparent',
              color: subMode === 'broadcast' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <Users className="h-3.5 w-3.5" />
            Broadcast Massal & Antrean
          </button>
          <button
            type="button"
            onClick={() => setSubMode('single')}
            className="px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all cursor-pointer inline-flex items-center gap-1.5"
            style={{
              backgroundColor: subMode === 'single' ? 'var(--accent-primary)' : 'transparent',
              color: subMode === 'single' ? '#ffffff' : 'var(--text-secondary)',
            }}
          >
            <MessageSquare className="h-3.5 w-3.5" />
            Chat Langsung
          </button>
        </div>

        {(activeRunningCount > 0 || activeQueuedCount > 0) && (
          <div className="flex items-center gap-2 text-xs font-semibold tabular-nums">
            {activeRunningCount > 0 && (
              <span className="text-emerald-600 inline-flex items-center gap-1.5">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                {activeRunningCount} broadcast berjalan
              </span>
            )}
            {activeQueuedCount > 0 && (
              <span className="text-amber-600">· {activeQueuedCount} antri/dijeda</span>
            )}
          </div>
        )}
      </div>

      {/* Multi-Broadcast Queue, Progress, Bulk & Per-Person Controls */}
      <WaBroadcastQueuePanel
        jobs={broadcastJobs}
        onBulkStartNow={onBulkStartNow}
        onBulkPause={onBulkPause}
        onBulkCancel={onBulkCancel}
        onRecipientAction={onRecipientAction}
        onRemoveJob={onRemoveBroadcastJob}
      />

      {subMode === 'single' ? (
        <form onSubmit={handleSendSingle} className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-5 surface-card p-4 space-y-3">
            <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
              1. Pilih Tujuan Pesan
            </h4>
            <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-2 gap-1.5">
              {(
                [
                  { id: 'dai', label: 'Dai / Daiyah' },
                  { id: 'special', label: 'Orang Khusus' },
                  { id: 'group', label: 'Grup WA' },
                  { id: 'manual', label: 'Nomor / JID Manual' },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => {
                    setSingleTargetType(t.id);
                    setSelectedSingleTarget('');
                    setSingleSearch('');
                  }}
                  className="px-2.5 py-2 rounded-lg text-xs font-semibold border transition-colors cursor-pointer"
                  style={{
                    borderColor:
                      singleTargetType === t.id ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    backgroundColor:
                      singleTargetType === t.id ? 'var(--accent-soft)' : 'transparent',
                    color:
                      singleTargetType === t.id
                        ? 'var(--accent-primary)'
                        : 'var(--text-secondary)',
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>

            {singleTargetType === 'manual' ? (
              <div>
                <label className="block text-xs font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Nomor WhatsApp (628...) atau Group JID (@g.us)
                </label>
                <input
                  type="text"
                  value={manualPhone}
                  onChange={(e) => setManualPhone(e.target.value)}
                  placeholder="6281234567890 atau 120363...@g.us"
                  className="input-field w-full text-sm font-mono"
                />
              </div>
            ) : (
              <div className="space-y-2">
                <input
                  type="text"
                  value={singleSearch}
                  onChange={(e) => setSingleSearch(e.target.value)}
                  placeholder={
                    singleTargetType === 'group'
                      ? 'Cari nama grup atau JID...'
                      : 'Ketik nama, ID, atau nomor WA...'
                  }
                  className="input-field w-full text-xs"
                />
                <div
                  className="max-h-60 overflow-y-auto rounded-xl border divide-y"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  {singleOptions.length === 0 ? (
                    <p className="p-4 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                      {singleTargetType === 'group'
                        ? 'Belum ada daftar grup. Klik segarkan di tab Daftar Grup terlebih dahulu.'
                        : 'Tidak ada kontak yang cocok.'}
                    </p>
                  ) : (
                    singleOptions.map((opt) => {
                      const active = selectedSingleTarget === opt.value;
                      return (
                        <button
                          key={opt.value}
                          type="button"
                          onClick={() => setSelectedSingleTarget(opt.value)}
                          className="w-full text-left px-3 py-2 text-xs transition-colors cursor-pointer flex items-center justify-between gap-2"
                          style={{
                            backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                          }}
                        >
                          <div className="min-w-0">
                            <p
                              className="font-semibold truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {opt.label}
                            </p>
                            <p
                              className="text-[11px] truncate tabular-nums"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {opt.sub}
                            </p>
                          </div>
                          {active && <Check className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />}
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}
          </div>

          <div className="lg:col-span-7 surface-card p-4 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="space-y-2">
                <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  2. Tulis Pesan & Lampiran File
                </h4>
                <WaPlaceholderTray
                  onInsert={(token) => setSingleMessage((prev) => `${prev}${token}`)}
                />
              </div>
              <textarea
                rows={6}
                value={singleMessage}
                onChange={(e) => setSingleMessage(e.target.value)}
                placeholder="Tulis pesan di sini... Variabel seperti {sapaan}, {nama}, {sk_penempatan}, {unit}, {provinsi}, {kelompok} otomatis terisi saat dikirim."
                className="input-field w-full text-sm resize-y"
              />

              {/* Single Chat Attachment Picker */}
              <div className="space-y-1.5">
                <input
                  ref={singleFileInputRef}
                  type="file"
                  className="hidden"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.mp4,.mp3"
                  onChange={(e) => void handlePickAttachment(e, 'single')}
                />
                {!singleAttachment ? (
                  <button
                    type="button"
                    onClick={() => singleFileInputRef.current?.click()}
                    className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                  >
                    <Paperclip className="h-3.5 w-3.5" />
                    Lampirkan Gambar / PDF / Dokumen (Maks. 10 MB)
                  </button>
                ) : (
                  <div
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2.5"
                    style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {singleAttachment.localPreviewUrl ? (
                        <img
                          src={singleAttachment.localPreviewUrl}
                          alt={singleAttachment.fileName}
                          className="h-11 w-11 rounded-lg object-cover border shrink-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        />
                      ) : (
                        <div
                          className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
                        >
                          <FileText className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {singleAttachment.fileName}
                        </p>
                        <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {singleAttachment.mediaType.toUpperCase()} · {formatFileSizeBytes(singleAttachment.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSingleAttachment(null)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      title="Hapus lampiran"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {singlePreviewText && singlePreviewText !== singleMessage && (
                <div
                  className="rounded-xl border p-2.5 text-xs space-y-1"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  <div className="flex items-center gap-1.5 text-[11px] font-bold" style={{ color: 'var(--accent-primary)' }}>
                    <Eye className="h-3.5 w-3.5" />
                    Pratinjau Pesan Terisi
                  </div>
                  <p className="whitespace-pre-wrap leading-relaxed" style={{ color: 'var(--text-primary)' }}>
                    {singlePreviewText}
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                <input
                  type="checkbox"
                  checked={singleSimulateTyping}
                  onChange={(e) => setSingleSimulateTyping(e.target.checked)}
                />
                Simulasi mengetik (natural)
              </label>
              <button
                type="submit"
                disabled={sendingSingle}
                className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
              >
                {sendingSingle ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Send className="h-3.5 w-3.5" />
                )}
                {sendingSingle ? 'Mengirim...' : 'Kirim Pesan'}
              </button>
            </div>
          </div>
        </form>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Left Column: 1. Pilih / Impor Sumber + Daftar Penerima Final (Staging List) */}
          <div className="lg:col-span-6 space-y-4">
            <div className="surface-card p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  1. Pilih atau Impor Target Broadcast
                </h4>
                <div
                  className="inline-flex rounded-lg p-0.5 border text-[11px]"
                  style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                >
                  {(
                    [
                      { id: 'sdm', label: 'Data SDM' },
                      { id: 'manual', label: 'Impor Manual' },
                      { id: 'excel', label: 'Impor Excel' },
                    ] as const
                  ).map((t) => (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => setBcSourceTab(t.id)}
                      className="px-2.5 py-1 rounded-md font-semibold cursor-pointer transition-colors"
                      style={{
                        backgroundColor: bcSourceTab === t.id ? 'var(--accent-primary)' : 'transparent',
                        color: bcSourceTab === t.id ? '#ffffff' : 'var(--text-secondary)',
                      }}
                    >
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>

              {bcSourceTab === 'sdm' && (
                <div className="space-y-2.5">
                  {/* Mode khusus: Belum gabung grup terpantau */}
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Mode Cepat — Target Belum Gabung Grup Terpantau (Opsional)
                    </label>
                    <select
                      value={bcMissingRuleId}
                      onChange={(e) => {
                        setBcMissingRuleId(e.target.value);
                        setBcCheckedKeys(new Set());
                      }}
                      className="input-field w-full text-xs"
                    >
                      <option value="">-- Gunakan Filter SDM Normal (Status / Kelompok / Wilayah) --</option>
                      {auditRules.map((r) => (
                        <option key={r.id} value={r.id}>
                          Belum Gabung di: {r.groupName}
                        </option>
                      ))}
                    </select>
                  </div>

                  {!bcMissingRuleId && (
                    <div className="space-y-2.5">
                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                        <div>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Status Keaktifan Dai
                          </label>
                          <div className="flex flex-wrap gap-1.5">
                            {['Aktif', 'Cuti', 'Tidak Aktif', 'Mutasi'].map((st) => {
                              const on = bcStatuses.includes(st);
                              return (
                                <button
                                  key={st}
                                  type="button"
                                  onClick={() => toggleStatusChip(st)}
                                  className="px-2 py-1 rounded-md text-[11px] font-semibold border cursor-pointer"
                                  style={{
                                    borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                                    backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                                    color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                  }}
                                >
                                  {st}
                                </button>
                              );
                            })}
                          </div>
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Kategori & Provinsi
                          </label>
                          <div className="flex gap-1.5">
                            <select
                              value={bcGender}
                              onChange={(e) => setBcGender(e.target.value as 'ALL' | 'L' | 'P')}
                              className="input-field text-xs flex-1"
                            >
                              <option value="ALL">Dai & Daiyah</option>
                              <option value="L">Khusus Dai</option>
                              <option value="P">Khusus Daiyah</option>
                            </select>
                            <select
                              value={bcProvinsi}
                              onChange={(e) => setBcProvinsi(e.target.value)}
                              className="input-field text-xs flex-1"
                            >
                              <option value="ALL">Semua Provinsi</option>
                              {provinsiOptions.map((p) => (
                                <option key={p} value={p}>
                                  {p}
                                </option>
                              ))}
                            </select>
                          </div>
                        </div>
                      </div>

                      {kelompokList.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                            Kelompok Dai (kosong = semua kelompok)
                          </label>
                          <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                            {kelompokList.map((k) => {
                              const on = bcKelompokIds.includes(k.id);
                              return (
                                <button
                                  key={k.id}
                                  type="button"
                                  onClick={() => toggleKelompokChip(k.id)}
                                  className="px-2 py-1 rounded-md text-[11px] font-medium border cursor-pointer"
                                  style={{
                                    borderColor: on ? 'var(--accent-primary)' : 'var(--border-subtle)',
                                    backgroundColor: on ? 'var(--accent-soft)' : 'transparent',
                                    color: on ? 'var(--accent-primary)' : 'var(--text-secondary)',
                                  }}
                                >
                                  {k.namaKelompok} ({k.memberIds.length})
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      )}

                      <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                        <input
                          type="checkbox"
                          checked={bcIncludeSpecial}
                          onChange={(e) => setBcIncludeSpecial(e.target.checked)}
                        />
                        Sertakan Orang Khusus / Non-Dai ({specialContacts.length} kontak)
                      </label>
                    </div>
                  )}

                  {/* Search + Filter-scoped Pilih Semua / Batal Pilih Semua */}
                  <div className="space-y-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                    <div className="relative">
                      <Search
                        className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                        style={{ color: 'var(--text-muted)' }}
                      />
                      <input
                        type="text"
                        value={bcSearch}
                        onChange={(e) => setBcSearch(e.target.value)}
                        placeholder="Cari nama, WA, ID Dai, unit, atau kelompok..."
                        className="input-field pl-8 w-full text-xs"
                      />
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <button
                          type="button"
                          onClick={handleSelectAllFiltered}
                          disabled={visibleRecipientsPreview.length === 0}
                          className="btn-secondary px-2.5 py-1 text-[11px] font-semibold inline-flex items-center gap-1"
                        >
                          <ListChecks className="h-3.5 w-3.5" />
                          Pilih Semua ({formatNumberId(visibleRecipientsPreview.length)})
                        </button>
                        <button
                          type="button"
                          onClick={handleDeselectAllFiltered}
                          disabled={checkedInVisible.length === 0}
                          className="btn-secondary px-2.5 py-1 text-[11px] font-semibold"
                        >
                          Batal Pilih Semua
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={handleAddCheckedSdmToStaging}
                        disabled={checkedInVisible.length === 0}
                        className="btn-primary px-3 py-1.5 text-[11px] font-semibold inline-flex items-center gap-1 disabled:opacity-45"
                      >
                        <ListPlus className="h-3.5 w-3.5" />
                        Tambahkan ke Daftar Penerima ({formatNumberId(checkedInVisible.length)})
                      </button>
                    </div>

                    <div
                      className="max-h-44 overflow-y-auto rounded-xl border divide-y"
                      style={{ borderColor: 'var(--border-subtle)' }}
                    >
                      {visibleRecipientsPreview.length === 0 ? (
                        <p className="p-4 text-xs text-center" style={{ color: 'var(--text-muted)' }}>
                          Tidak ada penerima dengan nomor WA valid sesuai filter aktif.
                        </p>
                      ) : (
                        visibleRecipientsPreview.slice(0, 150).map((r) => {
                          const checked = bcCheckedKeys.has(r.key);
                          const alreadyStaged = stagedPhoneSet.has(r.wa);
                          return (
                            <label
                              key={r.key}
                              className="flex items-center justify-between gap-2 px-3 py-1.5 text-xs cursor-pointer hover:bg-black/[0.02]"
                            >
                              <div className="flex items-center gap-2 min-w-0">
                                <input
                                  type="checkbox"
                                  checked={checked}
                                  onChange={() => {
                                    setBcCheckedKeys((prev) => {
                                      const next = new Set(prev);
                                      if (next.has(r.key)) next.delete(r.key);
                                      else next.add(r.key);
                                      return next;
                                    });
                                  }}
                                />
                                <div className="min-w-0">
                                  <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                                    {r.nama}
                                  </p>
                                  <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--text-muted)' }}>
                                    {r.wa} · {r.status} {r.kelompok ? `· ${r.kelompok}` : ''}
                                  </p>
                                </div>
                              </div>
                              {alreadyStaged && (
                                <span className="text-[10px] font-semibold text-emerald-600 shrink-0">
                                  Di Daftar
                                </span>
                              )}
                            </label>
                          );
                        })
                      )}
                    </div>
                  </div>
                </div>
              )}

              {bcSourceTab === 'manual' && (
                <div className="space-y-2.5">
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Tempel nomor WA per baris atau dipisah koma. Mendukung format{' '}
                    <code>Nama - 0812...</code>, <code>0812..., Nama</code>, atau salin-tempel langsung dari kolom Excel.
                  </p>
                  <textarea
                    rows={6}
                    value={bcManualText}
                    onChange={(e) => setBcManualText(e.target.value)}
                    placeholder={`Contoh:\nUstadz Ahmad Fauzi - 081234567890\nUstadzah Fatimah, 6285298765432, DPD Makassar\n085311223344`}
                    className="input-field w-full text-xs font-mono"
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      Terdeteksi: {formatNumberId(parsedManualItems.length)} nomor valid unik
                    </span>
                    <button
                      type="button"
                      onClick={handleAddManualToStaging}
                      disabled={parsedManualItems.length === 0}
                      className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                    >
                      <ListPlus className="h-3.5 w-3.5" />
                      Tambahkan ke Daftar Penerima ({formatNumberId(parsedManualItems.length)})
                    </button>
                  </div>
                </div>
              )}

              {bcSourceTab === 'excel' && (
                <div className="space-y-3">
                  <div
                    className="rounded-xl border p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                  >
                    <div className="text-xs">
                      <p className="font-bold" style={{ color: 'var(--text-primary)' }}>
                        Template Excel Penerima Broadcast
                      </p>
                      <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        Kolom: Nama, Nomor_WA (wajib), Unit, Provinsi, Kelompok, Keterangan.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => downloadWaRecipientsExcelTemplate('broadcast')}
                      className="btn-secondary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      <Download className="h-3.5 w-3.5" />
                      Unduh Template (.xlsx)
                    </button>
                  </div>

                  <div>
                    <input
                      ref={bcExcelInputRef}
                      type="file"
                      accept=".xlsx,.xls,.csv"
                      className="hidden"
                      onChange={(e) => void handleExcelFileChange(e)}
                    />
                    <button
                      type="button"
                      onClick={() => bcExcelInputRef.current?.click()}
                      disabled={bcExcelLoading}
                      className="w-full py-5 px-4 rounded-xl border-2 border-dashed text-center cursor-pointer transition-colors hover:opacity-85"
                      style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
                    >
                      <FileSpreadsheet className="h-6 w-6 mx-auto mb-1.5" style={{ color: 'var(--accent-primary)' }} />
                      <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                        {bcExcelLoading
                          ? 'Membaca file Excel...'
                          : bcExcelFileName
                            ? `File terunggah: ${bcExcelFileName}`
                            : 'Klik untuk pilih file Excel (.xlsx / .xls / .csv)'}
                      </p>
                      <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        Nomor 08... atau +628... otomatis dinormalisasi ke 628...
                      </p>
                    </button>
                  </div>

                  {bcExcelItems.length > 0 && (
                    <div className="space-y-2">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="text-xs font-semibold tabular-nums text-emerald-600">
                          {formatNumberId(bcExcelItems.length)} baris valid
                          {bcExcelSkipped > 0 ? ` (${bcExcelSkipped} baris tanpa WA valid dilewati)` : ''}
                        </span>
                        <button
                          type="button"
                          onClick={handleAddExcelToStaging}
                          className="btn-primary px-3 py-1.5 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <ListPlus className="h-3.5 w-3.5" />
                          Tambahkan ke Daftar Penerima ({formatNumberId(bcExcelItems.length)})
                        </button>
                      </div>
                      <div
                        className="max-h-32 overflow-y-auto rounded-lg border divide-y text-[11px]"
                        style={{ borderColor: 'var(--border-subtle)' }}
                      >
                        {bcExcelItems.slice(0, 20).map((it) => (
                          <div key={it.wa} className="px-2.5 py-1 flex items-center justify-between gap-2">
                            <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {it.nama}
                            </span>
                            <span className="tabular-nums shrink-0" style={{ color: 'var(--text-muted)' }}>
                              {it.wa}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Daftar Penerima Final (Staging List — Tinjau & Hapus sebelum kirim) */}
            <div className="surface-card p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                    Daftar Penerima Broadcast
                  </h4>
                  <span
                    className="text-xs font-extrabold tabular-nums px-2 py-0.5 rounded-md"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    {formatNumberId(stagedRecipients.length)} orang
                  </span>
                </div>
                {stagedRecipients.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setStagedRecipients([])}
                    className="text-[11px] font-semibold text-rose-600 hover:underline cursor-pointer inline-flex items-center gap-1"
                  >
                    <Trash2 className="h-3 w-3" />
                    Kosongkan Daftar
                  </button>
                )}
              </div>

              {stagedRecipients.length === 0 ? (
                <div
                  className="rounded-xl border border-dashed p-5 text-center text-xs"
                  style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}
                >
                  Belum ada penerima di daftar. Pilih dari <strong>Data SDM</strong>,{' '}
                  <strong>Impor Manual</strong>, atau <strong>Impor Excel</strong> di atas, lalu klik{' '}
                  <strong>Tambahkan ke Daftar Penerima</strong> untuk meninjau daftar keseluruhan.
                </div>
              ) : (
                <>
                  <div className="relative">
                    <Search
                      className="h-3.5 w-3.5 absolute left-2.5 top-1/2 -translate-y-1/2"
                      style={{ color: 'var(--text-muted)' }}
                    />
                    <input
                      type="text"
                      value={stagedSearch}
                      onChange={(e) => setStagedSearch(e.target.value)}
                      placeholder="Cari dalam Daftar Penerima Final..."
                      className="input-field pl-8 w-full text-xs"
                    />
                  </div>
                  <div
                    className="max-h-56 overflow-y-auto rounded-xl border divide-y"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    {filteredStagedRecipients.slice(0, 200).map((r, idx) => (
                      <div
                        key={r.wa}
                        className="px-3 py-1.5 flex items-center justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-[10px] tabular-nums opacity-60">{idx + 1}.</span>
                            <p className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                              {r.nama}
                            </p>
                            <span
                              className="text-[9px] font-bold uppercase px-1.5 py-0.2 rounded"
                              style={{ backgroundColor: 'var(--bg-subtle)', color: 'var(--text-muted)' }}
                            >
                              {r.kind}
                            </span>
                          </div>
                          <p className="text-[11px] truncate tabular-nums" style={{ color: 'var(--text-muted)' }}>
                            {r.wa}
                            {r.kelompok ? ` · ${r.kelompok}` : r.unit ? ` · ${r.unit}` : ''}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            setStagedRecipients((prev) => prev.filter((item) => item.wa !== r.wa))
                          }
                          className="p-1 rounded-md text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                          title="Hapus dari daftar penerima"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                  {filteredStagedRecipients.length > 200 && (
                    <p className="text-[10px] text-center" style={{ color: 'var(--text-muted)' }}>
                      Menampilkan 200 dari {formatNumberId(filteredStagedRecipients.length)} penerima.
                    </p>
                  )}
                </>
              )}
            </div>
          </div>

          {/* Right Column: 2. Pesan, Lampiran File, Delay Per Pesan & Batch, Preview & Kirim */}
          <div className="lg:col-span-6 surface-card p-4 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="space-y-2">
                <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                  2. Pesan, Lampiran File & Pengaturan Delay Anti-Ban
                </h4>
                <div>
                  <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Nama / Label Broadcast (Opsional — memudahkan saat antre beberapa broadcast)
                  </label>
                  <input
                    type="text"
                    value={bcTitle}
                    onChange={(e) => setBcTitle(e.target.value)}
                    placeholder="Contoh: Edaran Laporan Bulanan Desember 2026"
                    className="input-field w-full text-xs"
                  />
                </div>
                <WaPlaceholderTray
                  onInsert={(token) => setBcMessage((prev) => `${prev}${token}`)}
                />
              </div>

              <textarea
                rows={6}
                value={bcMessage}
                onChange={(e) => setBcMessage(e.target.value)}
                placeholder="Gunakan variabel {sapaan}, {nama}, {sk_penempatan}, {unit}, {provinsi}, {kelompok}, {link_grup} agar pesan personal dan aman dari spam."
                className="input-field w-full text-sm resize-y"
              />

              {/* Broadcast File Attachment Uploader */}
              <div className="space-y-1.5">
                <label className="block text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                  Lampiran File Broadcast (Gambar, PDF, Word, Excel, dll — Maks. 10 MB)
                </label>
                <input
                  ref={bcFileInputRef}
                  type="file"
                  className="hidden"
                  accept="image/*,.pdf,.doc,.docx,.xls,.xlsx,.ppt,.pptx,.txt,.zip,.mp4,.mp3"
                  onChange={(e) => void handlePickAttachment(e, 'broadcast')}
                />
                {!bcAttachment ? (
                  <button
                    type="button"
                    onClick={() => bcFileInputRef.current?.click()}
                    className="w-full py-2.5 px-3 rounded-xl border border-dashed text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer hover:opacity-85"
                    style={{
                      borderColor: 'var(--border-subtle)',
                      backgroundColor: 'var(--bg-subtle)',
                      color: 'var(--text-secondary)',
                    }}
                  >
                    <Upload className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                    Pilih File Lampiran (Diunggah 1x ke Drive lalu dikirim ke semua penerima)
                  </button>
                ) : (
                  <div
                    className="rounded-xl border p-2.5 flex items-center justify-between gap-2.5"
                    style={{ borderColor: 'var(--accent-primary)', backgroundColor: 'var(--accent-soft)' }}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      {bcAttachment.localPreviewUrl ? (
                        <img
                          src={bcAttachment.localPreviewUrl}
                          alt={bcAttachment.fileName}
                          className="h-12 w-12 rounded-lg object-cover border shrink-0"
                          style={{ borderColor: 'var(--border-subtle)' }}
                        />
                      ) : (
                        <div
                          className="h-10 w-10 rounded-lg flex items-center justify-center shrink-0"
                          style={{ backgroundColor: 'var(--bg-card)', color: 'var(--accent-primary)' }}
                        >
                          <FileText className="h-5 w-5" />
                        </div>
                      )}
                      <div className="min-w-0">
                        <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                          {bcAttachment.fileName}
                        </p>
                        <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                          {bcAttachment.mediaType.toUpperCase()} · {formatFileSizeBytes(bcAttachment.sizeBytes)}
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setBcAttachment(null)}
                      className="p-1.5 rounded-lg text-rose-600 hover:bg-rose-500/10 cursor-pointer shrink-0"
                      title="Hapus lampiran"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  </div>
                )}
              </div>

              {/* Delay Per Pesan & Per Batch Controls */}
              <div
                className="rounded-xl border p-3 space-y-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}
              >
                <p className="text-[11px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-secondary)' }}>
                  Pengaturan Delay Per Pesan & Per Batch
                </p>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Jeda Pesan Min (dtk)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={60}
                      value={bcMinDelay}
                      onChange={(e) => setBcMinDelay(Number(e.target.value) || 4)}
                      className="input-field w-full text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Jeda Pesan Max (dtk)
                    </label>
                    <input
                      type="number"
                      min={2}
                      max={120}
                      value={bcMaxDelay}
                      onChange={(e) => setBcMaxDelay(Number(e.target.value) || 9)}
                      className="input-field w-full text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Pesan / Batch
                    </label>
                    <input
                      type="number"
                      min={1}
                      max={30}
                      value={bcBatchSize}
                      onChange={(e) => setBcBatchSize(Number(e.target.value) || 8)}
                      className="input-field w-full text-xs tabular-nums"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold mb-1" style={{ color: 'var(--text-secondary)' }}>
                      Jeda Antar Batch (dtk)
                    </label>
                    <input
                      type="number"
                      min={3}
                      max={300}
                      value={bcBatchPause}
                      onChange={(e) => setBcBatchPause(Number(e.target.value) || 25)}
                      className="input-field w-full text-xs tabular-nums"
                    />
                  </div>
                </div>

                <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-secondary)' }}>
                  <input
                    type="checkbox"
                    checked={bcSimulateTyping}
                    onChange={(e) => setBcSimulateTyping(e.target.checked)}
                  />
                  Aktifkan simulasi mengetik sebelum pesan terkirim
                </label>

                {stagedRecipients.length > 0 && (
                  <div
                    className="rounded-lg p-2.5 border grid grid-cols-3 gap-2 text-center"
                    style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
                  >
                    <div>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Total Batch</p>
                      <p className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                        {formatNumberId(scheduleEstimate.totalBatches)} batch
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Estimasi Durasi</p>
                      <p className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                        ~{scheduleEstimate.durationLabel}
                      </p>
                    </div>
                    <div>
                      <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Perkiraan Selesai</p>
                      <p className="text-xs font-extrabold tabular-nums text-emerald-600">
                        ~{scheduleEstimate.estimatedEndLabel}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Footer Action Buttons: Preview, Simpan ke Antrean, Kirim Sekarang */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
              <button
                type="button"
                onClick={handleOpenPreviewModal}
                disabled={stagedRecipients.length === 0}
                className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
              >
                <Eye className="h-3.5 w-3.5" />
                Preview & Estimasi
              </button>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => handleDispatchBroadcast(false)}
                  disabled={stagedRecipients.length === 0}
                  className="btn-secondary px-3 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <Clock className="h-3.5 w-3.5" />
                  Simpan ke Antrean
                </button>
                <button
                  type="button"
                  onClick={() => handleDispatchBroadcast(true)}
                  disabled={stagedRecipients.length === 0}
                  className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45"
                >
                  <Send className="h-3.5 w-3.5" />
                  Kirim Sekarang ({formatNumberId(stagedRecipients.length)})
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Pre-Send Broadcast Preview & Schedule Estimate Modal */}
      <AppModal
        open={previewModalOpen}
        onClose={() => setPreviewModalOpen(false)}
        title="Pratinjau Pesan & Estimasi Jadwal Broadcast"
        subtitle={`Total ${formatNumberId(stagedRecipients.length)} penerima · ${scheduleEstimate.totalBatches} batch`}
        maxWidthClass="max-w-2xl"
        footer={
          <>
            <button
              type="button"
              onClick={() => setPreviewModalOpen(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold"
            >
              Tutup
            </button>
            <button
              type="button"
              onClick={() => handleDispatchBroadcast(false)}
              className="btn-secondary px-3.5 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Clock className="h-3.5 w-3.5" />
              Simpan ke Antrean
            </button>
            <button
              type="button"
              onClick={() => handleDispatchBroadcast(true)}
              className="btn-primary px-4 py-2 text-xs font-semibold inline-flex items-center gap-1.5"
            >
              <Send className="h-3.5 w-3.5" />
              Kirim Sekarang ({formatNumberId(stagedRecipients.length)})
            </button>
          </>
        }
      >
        <div className="space-y-4">
          {/* Sample Recipient Switcher */}
          {stagedRecipients.length > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Contoh Tampilan Penerima:
              </span>
              <select
                value={Math.min(previewSampleIdx, stagedRecipients.length - 1)}
                onChange={(e) => setPreviewSampleIdx(Number(e.target.value) || 0)}
                className="input-field text-xs max-w-xs"
              >
                {stagedRecipients.slice(0, 50).map((r, idx) => (
                  <option key={r.wa} value={idx}>
                    #{idx + 1} {r.nama} ({r.wa})
                  </option>
                ))}
              </select>
            </div>
          )}

          {/* Realistic WA Bubble Preview */}
          <div
            className="rounded-2xl border p-3.5 space-y-2.5"
            style={{
              borderColor: 'rgba(16,185,129,0.3)',
              backgroundColor: 'rgba(16,185,129,0.06)',
            }}
          >
            {bcAttachment && (
              <div
                className="rounded-xl border p-2.5 flex items-center gap-2.5"
                style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-card)' }}
              >
                {bcAttachment.localPreviewUrl ? (
                  <img
                    src={bcAttachment.localPreviewUrl}
                    alt={bcAttachment.fileName}
                    className="h-16 w-16 rounded-lg object-cover border shrink-0"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  />
                ) : (
                  <div
                    className="h-12 w-12 rounded-lg flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    {bcAttachment.mediaType === 'image' ? (
                      <ImageIcon className="h-6 w-6" />
                    ) : (
                      <FileText className="h-6 w-6" />
                    )}
                  </div>
                )}
                <div className="min-w-0">
                  <p className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                    {bcAttachment.fileName}
                  </p>
                  <p className="text-[11px] tabular-nums" style={{ color: 'var(--text-muted)' }}>
                    Lampiran {bcAttachment.mediaType.toUpperCase()} · {formatFileSizeBytes(bcAttachment.sizeBytes)}
                  </p>
                </div>
              </div>
            )}
            <p
              className="text-xs whitespace-pre-wrap leading-relaxed max-h-48 overflow-y-auto"
              style={{ color: 'var(--text-primary)' }}
            >
              {renderBroadcastMessageFor(previewSampleRecipient) || '(Hanya lampiran file tanpa caption teks)'}
            </p>
          </div>

          {/* Time & Batch Schedule Estimate */}
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-center">
            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Mulai Kirim</p>
              <p className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--text-primary)' }}>
                {scheduleEstimate.startTimeLabel}
              </p>
            </div>
            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Estimasi Selesai</p>
              <p className="text-xs font-extrabold tabular-nums text-emerald-600">
                ~{scheduleEstimate.estimatedEndLabel}
              </p>
            </div>
            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Batas Maksimal</p>
              <p className="text-xs font-extrabold tabular-nums text-amber-600">
                {scheduleEstimate.estimatedEndMaxLabel}
              </p>
            </div>
            <div className="rounded-xl border p-2.5" style={{ borderColor: 'var(--border-subtle)', backgroundColor: 'var(--bg-subtle)' }}>
              <p className="text-[10px]" style={{ color: 'var(--text-muted)' }}>Durasi Rata-rata</p>
              <p className="text-xs font-extrabold tabular-nums" style={{ color: 'var(--accent-primary)' }}>
                {scheduleEstimate.durationLabel}
              </p>
            </div>
          </div>

          {scheduleEstimate.batchMilestones.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                Rincian Jadwal Per Batch ({bcBatchSize} pesan/batch · jeda pesan {bcMinDelay}–{bcMaxDelay} dtk · jeda batch {bcBatchPause} dtk)
              </p>
              <div
                className="max-h-40 overflow-y-auto rounded-xl border divide-y text-xs"
                style={{ borderColor: 'var(--border-subtle)' }}
              >
                {scheduleEstimate.batchMilestones.map((m) => (
                  <div key={m.batchNo} className="px-3 py-1.5 flex items-center justify-between gap-2 tabular-nums">
                    <span className="font-semibold" style={{ color: 'var(--text-primary)' }}>
                      Batch {m.batchNo} (Penerima #{m.fromIndex}–#{m.toIndex} · {m.count} org)
                    </span>
                    <span style={{ color: 'var(--text-muted)' }}>
                      {m.startLabel} → {m.endLabel}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </AppModal>

      {/* Recent Send & Broadcast History */}
      {broadcastHistory.length > 0 && (
        <div className="surface-card p-4 space-y-2">
          <h4 className="text-xs font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
            Riwayat Pengiriman Sesi Ini
          </h4>
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead>
                <tr className="border-b text-left" style={{ borderColor: 'var(--border-subtle)', color: 'var(--text-muted)' }}>
                  <th className="py-1.5 pr-3">Waktu</th>
                  <th className="py-1.5 pr-3">Target</th>
                  <th className="py-1.5 pr-3">Ringkasan Pesan & Lampiran</th>
                  <th className="py-1.5 pr-3 text-right">Hasil</th>
                  <th className="py-1.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y" style={{ borderColor: 'var(--border-subtle)' }}>
                {broadcastHistory.slice(0, 15).map((h) => (
                  <tr key={h.id}>
                    <td className="py-1.5 pr-3 tabular-nums whitespace-nowrap" style={{ color: 'var(--text-muted)' }}>
                      {h.timestamp}
                    </td>
                    <td className="py-1.5 pr-3 font-semibold" style={{ color: 'var(--text-primary)' }}>
                      {h.targetSummary}
                    </td>
                    <td className="py-1.5 pr-3 max-w-xs truncate" style={{ color: 'var(--text-secondary)' }}>
                      {h.attachmentName && (
                        <span className="inline-flex items-center gap-1 mr-1.5 font-semibold" style={{ color: 'var(--accent-primary)' }}>
                          <Paperclip className="h-3 w-3" />
                          {h.attachmentName}
                        </span>
                      )}
                      {h.messagePreview}
                    </td>
                    <td className="py-1.5 pr-3 text-right tabular-nums whitespace-nowrap">
                      <span className="text-emerald-600 font-semibold">{h.sent}</span>
                      {h.failed > 0 && <span className="text-rose-600 ml-1">/ {h.failed} gagal</span>}
                      {h.canceled && h.canceled > 0 ? (
                        <span className="text-slate-500 ml-1">/ {h.canceled} cancel</span>
                      ) : null}
                    </td>
                    <td className="py-1.5 text-right font-semibold whitespace-nowrap" style={{ color: 'var(--text-secondary)' }}>
                      {h.status}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
};
