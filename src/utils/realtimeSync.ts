import type {
  AppBrandingSettings,
  AppPushPopupConfig,
  WaAdminPermissionConfig,
} from '../types/sapadai';

const CHANNEL_NAME = 'sapadai_realtime_sync_v1';
const STORAGE_PING_KEY = 'sapadai_realtime_ping_v1';
const TAB_ID = `tab-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;

export type RealtimeBroadcastPayload =
  | { kind: 'snapshot_saved'; updatedAt: number }
  | { kind: 'domain_event'; event: Record<string, unknown>; updatedAt: number }
  | { kind: 'branding_updated'; branding: AppBrandingSettings; updatedAt: number }
  | { kind: 'wa_permissions_updated'; config: WaAdminPermissionConfig; updatedAt: number }
  | { kind: 'app_push_config_updated'; config: AppPushPopupConfig; updatedAt: number }
  | { kind: 'push_notifications_updated'; updatedAt: number }
  | { kind: 'app_device_status_updated'; updatedAt: number }
  | { kind: 'server_mutation_done'; action: string; updatedAt: number };

interface WireEnvelope {
  sourceTabId: string;
  sentAt: number;
  payload: RealtimeBroadcastPayload;
}

type RealtimeListener = (payload: RealtimeBroadcastPayload) => void;

const listeners = new Set<RealtimeListener>();
let channel: BroadcastChannel | null = null;
let initialized = false;
let lastHandledSeq = '';

function dispatchToListeners(env: WireEnvelope): void {
  if (!env || env.sourceTabId === TAB_ID || !env.payload) return;
  const sig = `${env.sourceTabId}:${env.sentAt}:${env.payload.kind}`;
  if (sig === lastHandledSeq) return;
  lastHandledSeq = sig;

  listeners.forEach((fn) => {
    try {
      fn(env.payload);
    } catch {
      // ignore listener errors
    }
  });
}

function ensureInitialized(): void {
  if (initialized || typeof window === 'undefined') return;
  initialized = true;

  try {
    if (typeof BroadcastChannel !== 'undefined') {
      channel = new BroadcastChannel(CHANNEL_NAME);
      channel.onmessage = (ev: MessageEvent<WireEnvelope>) => {
        dispatchToListeners(ev.data);
      };
    }
  } catch {
    channel = null;
  }

  window.addEventListener('storage', (ev: StorageEvent) => {
    if (ev.key !== STORAGE_PING_KEY || !ev.newValue) return;
    try {
      const parsed = JSON.parse(ev.newValue) as WireEnvelope;
      dispatchToListeners(parsed);
    } catch {
      // ignore malformed storage ping
    }
  });
}

export function broadcastRealtimeUpdate(payload: RealtimeBroadcastPayload): void {
  if (typeof window === 'undefined') return;
  ensureInitialized();

  const envelope: WireEnvelope = {
    sourceTabId: TAB_ID,
    sentAt: Date.now(),
    payload,
  };

  if (channel) {
    try {
      channel.postMessage(envelope);
    } catch {
      // fallback to storage event below
    }
  }

  // Lightweight storage ping fallback (omit huge arrays if exceeding 120KB)
  try {
    const serialized = JSON.stringify(envelope);
    if (serialized.length <= 120_000) {
      localStorage.setItem(STORAGE_PING_KEY, serialized);
    } else {
      const compact: WireEnvelope = {
        sourceTabId: TAB_ID,
        sentAt: envelope.sentAt,
        payload:
          payload.kind === 'domain_event'
            ? {
                kind: 'server_mutation_done',
                action: String((payload.event as { type?: string }).type || 'domain'),
                updatedAt: payload.updatedAt,
              }
            : { kind: 'snapshot_saved', updatedAt: payload.updatedAt },
      };
      localStorage.setItem(STORAGE_PING_KEY, JSON.stringify(compact));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function subscribeRealtimeUpdates(listener: RealtimeListener): () => void {
  ensureInitialized();
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}
