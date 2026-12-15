import React, { useMemo } from 'react';
import { Check, Lock, Moon, Sun, Unlock, X } from 'lucide-react';
import type { ToggleStyleId } from '../types/sapadai';
import {
  getLiveActiveMenuKey,
  getLiveUiExperienceConfig,
  resolveEffectiveToggleStyle,
} from '../utils/uiExperience';

export interface SmartToggleProps {
  checked: boolean;
  onChange: (next: boolean) => void;
  disabled?: boolean;
  variant?: ToggleStyleId;
  seed?: string;
  size?: 'sm' | 'md';
  label?: string;
  ariaLabel?: string;
  className?: string;
}

export const SmartToggle: React.FC<SmartToggleProps> = ({
  checked,
  onChange,
  disabled = false,
  variant,
  seed = '',
  size = 'md',
  label,
  ariaLabel,
  className = '',
}) => {
  const effectiveVariant: ToggleStyleId = useMemo(() => {
    if (variant) return variant;
    const cfg = getLiveUiExperienceConfig();
    return resolveEffectiveToggleStyle(cfg, getLiveActiveMenuKey(), seed);
  }, [variant, seed]);

  const isSm = size === 'sm';
  const trackSize = isSm ? 'h-6 w-11' : 'h-7 w-13';
  const thumbSize = isSm ? 'h-4 w-4' : 'h-5 w-5';
  const thumbShift = isSm ? 'translate-x-5' : 'translate-x-6';

  const handleClick = () => {
    if (disabled) return;
    onChange(!checked);
  };

  const renderTrack = () => {
    if (effectiveVariant === 'day_night') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-300 border ${trackSize}`}
          style={{
            backgroundColor: checked ? '#0f172a' : '#bae6fd',
            borderColor: checked ? '#38bdf8' : '#38bdf8',
          }}
        >
          <span
            className={`inline-flex items-center justify-center rounded-full shadow-sm transition-transform duration-300 ${thumbSize} ${
              checked ? thumbShift : 'translate-x-0'
            }`}
            style={{
              backgroundColor: checked ? '#1e293b' : '#facc15',
              color: checked ? '#f8fafc' : '#78350f',
            }}
          >
            {checked ? <Moon className="h-3 w-3" /> : <Sun className="h-3 w-3" />}
          </span>
        </span>
      );
    }

    if (effectiveVariant === 'lock_unlock') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-200 border ${trackSize}`}
          style={{
            backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
            borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
          }}
        >
          <span
            className={`inline-flex items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${thumbSize} ${
              checked ? thumbShift : 'translate-x-0'
            }`}
            style={{ color: checked ? 'var(--accent-primary)' : '#64748b' }}
          >
            {checked ? <Unlock className="h-2.5 w-2.5" /> : <Lock className="h-2.5 w-2.5" />}
          </span>
        </span>
      );
    }

    if (effectiveVariant === 'neon') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-200 border ${trackSize}`}
          style={{
            backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
            borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
            boxShadow: checked
              ? '0 0 12px color-mix(in srgb, var(--accent-primary) 72%, transparent), inset 0 0 6px rgba(255,255,255,0.35)'
              : 'none',
          }}
        >
          <span
            className={`inline-block rounded-full bg-white transition-transform duration-200 ${thumbSize} ${
              checked ? thumbShift : 'translate-x-0'
            }`}
            style={{
              boxShadow: checked ? '0 0 8px #ffffff' : '0 1px 2px rgba(0,0,0,0.2)',
            }}
          />
        </span>
      );
    }

    if (effectiveVariant === 'neumorphic') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-200 ${trackSize}`}
          style={{
            backgroundColor: checked ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
            boxShadow:
              'inset 2px 2px 5px rgba(15,23,42,0.22), inset -2px -2px 4px rgba(255,255,255,0.45)',
          }}
        >
          <span
            className={`inline-block rounded-full transition-transform duration-200 ${thumbSize} ${
              checked ? thumbShift : 'translate-x-0'
            }`}
            style={{
              backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface)',
              boxShadow: '2px 2px 5px rgba(15,23,42,0.28), -1px -1px 3px rgba(255,255,255,0.4)',
            }}
          />
        </span>
      );
    }

    if (effectiveVariant === 'on_off') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full px-1 transition-all duration-200 border ${
            isSm ? 'h-6 w-14' : 'h-7 w-16'
          }`}
          style={{
            backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
            borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
          }}
        >
          <span
            className={`text-[9px] font-extrabold uppercase tracking-wider select-none transition-opacity ${
              checked ? 'opacity-100 ml-1' : 'opacity-0'
            }`}
            style={{ color: 'var(--accent-on-primary)' }}
          >
            ON
          </span>
          <span
            className={`ml-auto text-[9px] font-extrabold uppercase tracking-wider select-none transition-opacity ${
              checked ? 'opacity-0' : 'opacity-90 mr-1'
            }`}
            style={{ color: 'var(--text-muted)' }}
          >
            OFF
          </span>
          <span
            className={`absolute left-1 rounded-full bg-white shadow transition-transform duration-200 ${thumbSize} ${
              checked ? (isSm ? 'translate-x-8' : 'translate-x-9') : 'translate-x-0'
            }`}
          />
        </span>
      );
    }

    if (effectiveVariant === 'check_cross') {
      return (
        <span
          className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-200 border ${trackSize}`}
          style={{
            backgroundColor: checked ? '#15803d' : '#be123c',
            borderColor: checked ? '#15803d' : '#be123c',
          }}
        >
          <span
            className={`inline-flex items-center justify-center rounded-full bg-white shadow-sm transition-transform duration-200 ${thumbSize} ${
              checked ? thumbShift : 'translate-x-0'
            }`}
            style={{ color: checked ? '#15803d' : '#be123c' }}
          >
            {checked ? <Check className="h-3 w-3 stroke-[3]" /> : <X className="h-3 w-3 stroke-[3]" />}
          </span>
        </span>
      );
    }

    // Default: preferences_switch
    return (
      <span
        className={`relative inline-flex shrink-0 items-center rounded-full p-1 transition-all duration-200 border ${trackSize}`}
        style={{
          backgroundColor: checked ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
          borderColor: checked ? 'var(--accent-primary)' : 'var(--border-strong)',
        }}
      >
        <span
          className={`inline-block rounded-full bg-white shadow-sm transition-transform duration-200 ${thumbSize} ${
            checked ? thumbShift : 'translate-x-0'
          }`}
        />
      </span>
    );
  };

  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={ariaLabel || label || 'Toggle'}
      disabled={disabled}
      onClick={handleClick}
      className={`inline-flex items-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed focus:outline-none ${className}`}
    >
      {renderTrack()}
      {label && (
        <span className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </span>
      )}
    </button>
  );
};
