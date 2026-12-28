import React, { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Loader2, ShieldCheck, XCircle } from 'lucide-react';
import {
  validateWaNumberActive,
  type WaValidationOutcome,
} from '../utils/waNumberValidation';
import { normalizeWhatsApp } from '../utils/formatters';

interface WaNumberValidatorInlineProps {
  phone: string;
  /** Optional callback whenever check finishes */
  onValidated?: (outcome: WaValidationOutcome) => void;
  /** Compact inline style for tight forms */
  compact?: boolean;
  /** Auto-check on blur or external trigger counter */
  triggerKey?: number;
}

export const WaNumberValidatorInline: React.FC<WaNumberValidatorInlineProps> = ({
  phone,
  onValidated,
  compact = false,
  triggerKey,
}) => {
  const [checking, setChecking] = useState(false);
  const [outcome, setOutcome] = useState<WaValidationOutcome | null>(null);
  const cleanPhone = normalizeWhatsApp(phone);

  // Reset stale outcome when phone changes significantly
  useEffect(() => {
    if (outcome && outcome.normalizedPhone !== cleanPhone) {
      setOutcome(null);
    }
  }, [cleanPhone, outcome]);

  const runCheck = async (forceRefresh = false) => {
    if (!String(phone || '').trim()) return;
    setChecking(true);
    try {
      const res = await validateWaNumberActive(phone, { forceRefresh });
      setOutcome(res);
      onValidated?.(res);
    } finally {
      setChecking(false);
    }
  };

  useEffect(() => {
    if (triggerKey && triggerKey > 0 && String(phone || '').trim()) {
      void runCheck(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [triggerKey]);

  if (!String(phone || '').trim()) {
    return null;
  }

  return (
    <div
      className={`flex flex-wrap items-center gap-2 ${compact ? 'mt-1' : 'mt-1.5'}`}
    >
      <button
        type="button"
        disabled={checking}
        onClick={() => void runCheck(Boolean(outcome))}
        className="inline-flex items-center gap-1 rounded-lg border px-2 py-0.5 text-[11px] font-semibold transition-colors hover:opacity-90 disabled:opacity-60"
        style={{
          borderColor: 'var(--border-strong)',
          backgroundColor: 'var(--bg-surface-muted)',
          color: 'var(--text-primary)',
        }}
        title="Validasi apakah nomor ini aktif & terdaftar di WhatsApp"
      >
        {checking ? (
          <Loader2 className="h-3 w-3 animate-spin" />
        ) : (
          <ShieldCheck className="h-3 w-3 text-[#00a884]" />
        )}
        {checking ? 'Memeriksa WA...' : outcome ? 'Cek Ulang WA' : 'Cek WA Aktif'}
      </button>

      {outcome && outcome.status === 'active' && (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: 'var(--semantic-success-badge-bg)',
            color: 'var(--semantic-success-text)',
          }}
        >
          <CheckCircle2 className="h-3 w-3 shrink-0" />
          WA Aktif{outcome.displayName ? ` · ${outcome.displayName}` : ''}
        </span>
      )}

      {outcome && (outcome.status === 'inactive' || outcome.status === 'invalid_format') && (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-semibold"
          style={{
            backgroundColor: 'var(--semantic-error-badge-bg)',
            color: 'var(--semantic-error-text)',
          }}
        >
          <XCircle className="h-3 w-3 shrink-0" />
          {outcome.message}
        </span>
      )}

      {outcome && (outcome.status === 'gateway_offline' || outcome.status === 'error') && (
        <span
          className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium"
          style={{
            backgroundColor: 'var(--semantic-warning-badge-bg)',
            color: 'var(--semantic-warning-text)',
          }}
        >
          <AlertTriangle className="h-3 w-3 shrink-0" />
          {outcome.message}
        </span>
      )}
    </div>
  );
};
