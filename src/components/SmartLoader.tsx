import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Compass, Database, Layers, Sparkles, ShieldCheck, Zap } from 'lucide-react';
import type { LoaderStyleId } from '../types/sapadai';
import {
  getLiveUiExperienceConfig,
  resolveEffectiveLoader,
  subscribeUiExperience,
} from '../utils/uiExperience';

export type LoaderVariant =
  | LoaderStyleId
  | 'auto'
  | 'percent'
  | 'dots'
  | 'spinner'
  | 'square'
  | 'wave'
  | 'ring'
  | 'sparkle';

interface SmartLoaderProps {
  variant?: LoaderVariant;
  seed?: string | number;
  userId?: string;
  context?: string;
  stepSeed?: string | number;
  percent?: number;
  inline?: boolean;
  label?: string;
  sublabel?: string;
  size?: 'xs' | 'sm' | 'md' | 'lg';
  tone?: 'accent' | 'inherit';
  className?: string;
}

export function pickLoaderVariant(seed: string | number = 0): LoaderStyleId {
  const cfg = getLiveUiExperienceConfig();
  return resolveEffectiveLoader(cfg, seed);
}

const LEGACY_VARIANT_MAP: Record<string, LoaderStyleId> = {
  percent: 'striped_progress',
  dots: 'dots_wave',
  spinner: 'circle',
  square: 'sliding_puzzle',
  wave: 'dots_elastic',
  ring: 'dots_orbit',
  sparkle: 'text_shimmer',
};

const MORPH_ICONS = [Sparkles, Database, ShieldCheck, Compass, Layers, Zap];

export const SmartLoader: React.FC<SmartLoaderProps> = ({
  variant = 'auto',
  seed,
  userId,
  context,
  stepSeed,
  percent,
  inline = false,
  label,
  sublabel,
  size = 'md',
  tone = 'accent',
  className = '',
}) => {
  const [uiRev, setUiRev] = useState(0);

  useEffect(() => {
    if (variant && variant !== 'auto') return;
    return subscribeUiExperience(() => setUiRev((r) => r + 1));
  }, [variant]);

  const effectiveSeed = useMemo(() => {
    if (seed !== undefined) return seed;
    if (userId || context || stepSeed !== undefined) {
      return `${userId || ''}:${context || ''}:${stepSeed ?? 0}`;
    }
    return 0;
  }, [seed, userId, context, stepSeed]);

  const resolved: LoaderStyleId = useMemo(() => {
    if (!variant || variant === 'auto') {
      void uiRev;
      return pickLoaderVariant(effectiveSeed);
    }
    if (LEGACY_VARIANT_MAP[variant]) {
      return LEGACY_VARIANT_MAP[variant];
    }
    return variant as LoaderStyleId;
  }, [variant, effectiveSeed, uiRev]);

  const [progressPct, setProgressPct] = useState(24);
  const [iconIdx, setIconIdx] = useState(0);
  const displayPct =
    typeof percent === 'number' && Number.isFinite(percent)
      ? Math.max(0, Math.min(100, Math.round(percent)))
      : progressPct;

  useEffect(() => {
    if (resolved !== 'striped_progress' && resolved !== 'block_hp') return;
    const id = window.setInterval(() => {
      setProgressPct((prev) => (prev >= 96 ? 18 : prev + 7));
    }, 320);
    return () => window.clearInterval(id);
  }, [resolved]);

  useEffect(() => {
    if (resolved !== 'icons') return;
    const id = window.setInterval(() => {
      setIconIdx((prev) => (prev + 1) % MORPH_ICONS.length);
    }, 520);
    return () => window.clearInterval(id);
  }, [resolved]);

  const isXs = size === 'xs';
  const dim = isXs ? 16 : size === 'sm' ? 24 : size === 'lg' ? 44 : 34;

  // Color tokens: when tone="inherit" (e.g. inside colored primary buttons), use currentColor so it stays crisp & visible
  const primaryColor = tone === 'inherit' ? 'currentColor' : 'var(--accent-primary)';
  const secondaryColor = tone === 'inherit' ? 'currentColor' : 'var(--accent-secondary)';
  const goldColor = tone === 'inherit' ? 'currentColor' : 'var(--accent-gold, #d9a404)';
  const mutedBg = tone === 'inherit' ? 'rgba(255,255,255,0.22)' : 'var(--bg-surface-muted)';
  const borderSubtle = tone === 'inherit' ? 'rgba(255,255,255,0.32)' : 'var(--border-subtle)';
  const borderStrong = tone === 'inherit' ? 'rgba(255,255,255,0.52)' : 'var(--border-strong)';
  const softBg = tone === 'inherit' ? 'rgba(255,255,255,0.16)' : 'var(--accent-soft)';

  const renderGraphic = () => {
    switch (resolved) {
      case 'block_hp': {
        const blocks = isXs ? 5 : 8;
        const filled = Math.max(1, Math.round((displayPct / 100) * blocks));
        return (
          <div className="flex items-center gap-0.5" aria-hidden="true">
            {Array.from({ length: blocks }).map((_, idx) => (
              <span
                key={idx}
                className="rounded-xs transition-all duration-200"
                style={{
                  width: isXs ? 4 : size === 'sm' ? 6 : 8,
                  height: isXs ? 10 : size === 'sm' ? 14 : 18,
                  backgroundColor: idx < filled ? primaryColor : mutedBg,
                  border: `1px solid ${borderSubtle}`,
                  opacity: idx < filled ? 1 : 0.4,
                }}
              />
            ))}
          </div>
        );
      }

      case 'sand_timer':
        return (
          <svg
            width={dim}
            height={dim}
            viewBox="0 0 36 36"
            className="loader-sand-flip shrink-0"
            aria-hidden="true"
          >
            <path
              d="M9 5h18M9 31h18M11 5c0 7 7 9.5 7 13s-7 6-7 13M25 5c0 7-7 9.5-7 13s7 6 7 13"
              fill="none"
              stroke={primaryColor}
              strokeWidth={isXs ? '3' : '2.4'}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon points="14,9 22,9 18,15" fill={goldColor} opacity="0.85" />
            <polygon points="13,29 23,29 18,22" fill={secondaryColor} opacity="0.7" />
          </svg>
        );

      case 'paper_line':
        return (
          <svg
            width={isXs ? 28 : dim * 2.1}
            height={dim}
            viewBox="0 0 84 36"
            className="shrink-0"
            aria-hidden="true"
          >
            <path
              d="M4 22 C 14 6, 24 6, 32 18 S 50 30, 58 14 S 72 8, 80 20"
              fill="none"
              stroke={primaryColor}
              strokeWidth={isXs ? '4.5' : '2.6'}
              strokeLinecap="round"
              className="loader-paper-path"
            />
          </svg>
        );

      case 'sliding_puzzle':
        return (
          <div
            className="relative shrink-0"
            style={{ width: dim, height: dim }}
            aria-hidden="true"
          >
            {[
              { x: [0, 52, 52, 0, 0], y: [0, 0, 52, 52, 0], color: primaryColor, op: 1 },
              { x: [52, 52, 0, 0, 52], y: [0, 52, 52, 0, 0], color: secondaryColor, op: 0.78 },
              { x: [0, 0, 52, 52, 0], y: [52, 0, 0, 52, 52], color: goldColor, op: 0.56 },
            ].map((tile, idx) => (
              <motion.span
                key={idx}
                className="absolute rounded-[3px]"
                style={{
                  width: '44%',
                  height: '44%',
                  backgroundColor: tile.color,
                  opacity: tone === 'inherit' ? tile.op : 1,
                  left: 0,
                  top: 0,
                }}
                animate={{
                  left: tile.x.map((v) => `${v}%`),
                  top: tile.y.map((v) => `${v}%`),
                }}
                transition={{ duration: 2.0, repeat: Infinity, ease: 'easeInOut' }}
              />
            ))}
          </div>
        );

      case 'heartbeat':
        return (
          <svg
            width={isXs ? 30 : dim * 2.2}
            height={dim}
            viewBox="0 0 92 36"
            className="shrink-0"
            aria-hidden="true"
          >
            <polyline
              points="2,20 20,20 28,20 35,6 44,31 52,13 59,20 90,20"
              fill="none"
              stroke={primaryColor}
              strokeWidth={isXs ? '4.5' : '2.6'}
              strokeLinecap="round"
              strokeLinejoin="round"
              className="loader-heartbeat-path"
            />
          </svg>
        );

      case 'striped_progress':
        return (
          <div className="flex items-center gap-1.5 shrink-0" aria-hidden="true">
            <div
              className="relative overflow-hidden rounded-full border"
              style={{
                width: isXs ? 34 : size === 'sm' ? 92 : size === 'lg' ? 168 : 132,
                height: isXs ? 6 : size === 'sm' ? 8 : 11,
                backgroundColor: mutedBg,
                borderColor: borderSubtle,
              }}
            >
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  tone === 'inherit' ? '' : 'loader-striped-bar'
                }`}
                style={{
                  width: `${displayPct}%`,
                  backgroundColor: tone === 'inherit' ? 'currentColor' : undefined,
                }}
              />
            </div>
            {!isXs && (
              <span
                className="text-[11px] font-bold tabular-nums"
                style={{ color: primaryColor }}
              >
                {displayPct}%
              </span>
            )}
          </div>
        );

      case 'newton_cradle':
        return (
          <div className="flex items-start justify-center gap-0.5 pt-0.5 shrink-0" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`flex flex-col items-center ${
                  i === 0 ? 'loader-newton-left' : i === 3 ? 'loader-newton-right' : ''
                }`}
              >
                <span
                  className="block w-[1.5px]"
                  style={{
                    height: isXs ? 6 : size === 'sm' ? 10 : 14,
                    backgroundColor: borderStrong,
                  }}
                />
                <span
                  className="block rounded-full"
                  style={{
                    width: isXs ? 4.5 : size === 'sm' ? 7 : 9,
                    height: isXs ? 4.5 : size === 'sm' ? 7 : 9,
                    backgroundColor: i === 0 || i === 3 ? primaryColor : secondaryColor,
                    opacity: tone === 'inherit' && !(i === 0 || i === 3) ? 0.72 : 1,
                  }}
                />
              </div>
            ))}
          </div>
        );

      case 'ellipsis_text':
        if (isXs) {
          return (
            <div className="inline-flex items-center gap-1 shrink-0" aria-hidden="true">
              {[0, 1, 2].map((i) => (
                <motion.span
                  key={i}
                  className="inline-block rounded-full"
                  style={{ width: 4.5, height: 4.5, backgroundColor: primaryColor }}
                  animate={{ y: [0, -3.5, 0], opacity: [0.35, 1, 0.35] }}
                  transition={{ duration: 0.85, repeat: Infinity, delay: i * 0.16 }}
                />
              ))}
            </div>
          );
        }
        return (
          <div className="inline-flex items-baseline gap-1 font-bold text-xs" style={{ color: primaryColor }}>
            <span>Memproses</span>
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="inline-block"
                animate={{ y: [0, -4, 0], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 0.9, repeat: Infinity, delay: i * 0.16 }}
              >
                .
              </motion.span>
            ))}
          </div>
        );

      case 'icons': {
        const ActiveIcon = MORPH_ICONS[iconIdx];
        return (
          <motion.div
            key={iconIdx}
            initial={{ scale: 0.72, opacity: 0.3, rotate: -18 }}
            animate={{ scale: 1, opacity: 1, rotate: 0 }}
            transition={{ duration: 0.28 }}
            className={`inline-flex items-center justify-center shrink-0 ${
              isXs ? 'rounded-md' : 'rounded-xl border'
            }`}
            style={{
              width: dim,
              height: dim,
              backgroundColor: isXs ? 'transparent' : softBg,
              borderColor: borderSubtle,
              color: primaryColor,
            }}
          >
            <ActiveIcon className={isXs ? 'h-3.5 w-3.5' : size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
          </motion.div>
        );
      }

      case 'dots_wave':
        return (
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            {[0, 1, 2, ...(isXs ? [] : [3])].map((i) => (
              <motion.span
                key={i}
                className="rounded-full"
                style={{
                  width: isXs ? 4.5 : size === 'sm' ? 6 : 8,
                  height: isXs ? 4.5 : size === 'sm' ? 6 : 8,
                  backgroundColor: i % 2 === 0 ? primaryColor : secondaryColor,
                  opacity: tone === 'inherit' && i % 2 !== 0 ? 0.78 : 1,
                }}
                animate={{ y: [0, isXs ? -4 : -7, 0], opacity: [0.45, 1, 0.45] }}
                transition={{ duration: 0.85, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
              />
            ))}
          </div>
        );

      case 'dots_orbit':
        return (
          <motion.div
            className="relative shrink-0"
            style={{ width: dim, height: dim }}
            animate={{ rotate: 360 }}
            transition={{ duration: 1.3, repeat: Infinity, ease: 'linear' }}
            aria-hidden="true"
          >
            {[0, 90, 180, 270].map((deg, idx) => (
              <span
                key={deg}
                className="absolute left-1/2 top-1/2 rounded-full"
                style={{
                  width: isXs ? 3.5 : size === 'sm' ? 5 : 7,
                  height: isXs ? 3.5 : size === 'sm' ? 5 : 7,
                  backgroundColor: idx % 2 === 0 ? primaryColor : secondaryColor,
                  transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-${dim * 0.34}px)`,
                  opacity: 1 - idx * 0.18,
                }}
              />
            ))}
          </motion.div>
        );

      case 'dots_pulse':
        return (
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="rounded-full"
                style={{
                  width: isXs ? 4.5 : size === 'sm' ? 7 : 9,
                  height: isXs ? 4.5 : size === 'sm' ? 7 : 9,
                  backgroundColor: primaryColor,
                }}
                animate={{ scale: [0.55, 1.2, 0.55], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 1.0, repeat: Infinity, delay: i * 0.18 }}
              />
            ))}
          </div>
        );

      case 'dots_elastic':
        return (
          <div className="flex items-center gap-1 shrink-0" aria-hidden="true">
            {[0, 1, 2, 3, ...(isXs ? [] : [4])].map((i) => (
              <span
                key={i}
                className="rounded-full loader-dots-elastic"
                style={{
                  width: isXs ? 2.5 : size === 'sm' ? 4 : 5,
                  height: isXs ? 9 : size === 'sm' ? 12 : 16,
                  backgroundColor: i % 2 === 0 ? primaryColor : secondaryColor,
                  opacity: tone === 'inherit' && i % 2 !== 0 ? 0.78 : 1,
                  animationDelay: `${i * 0.11}s`,
                }}
              />
            ))}
          </div>
        );

      case 'skeleton':
        return (
          <div
            className="flex flex-col gap-1 shrink-0"
            style={{ width: isXs ? 22 : size === 'sm' ? 96 : 156 }}
            aria-hidden="true"
          >
            <div
              className={`${isXs ? 'h-1' : 'h-2.5'} w-3/4 rounded-full animate-pulse`}
              style={{ backgroundColor: borderStrong }}
            />
            <div
              className={`${isXs ? 'h-1' : 'h-2'} w-full rounded-full animate-pulse`}
              style={{ backgroundColor: borderSubtle }}
            />
            {!isXs && (
              <div
                className="h-2 w-2/3 rounded-full animate-pulse"
                style={{ backgroundColor: borderSubtle }}
              />
            )}
          </div>
        );

      case 'text_shimmer':
        if (isXs) {
          return (
            <motion.span
              className="inline-flex items-center justify-center shrink-0"
              animate={{ rotate: [0, 15, -15, 0], scale: [0.9, 1.15, 0.9] }}
              transition={{ duration: 1.1, repeat: Infinity, ease: 'easeInOut' }}
              aria-hidden="true"
            >
              <Sparkles className="h-3.5 w-3.5" style={{ color: primaryColor }} />
            </motion.span>
          );
        }
        return (
          <div className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 animate-pulse" style={{ color: primaryColor }} />
            <span
              className={`text-xs sm:text-sm font-extrabold tracking-wide ${
                tone === 'inherit' ? 'animate-pulse' : 'loader-text-shimmer'
              }`}
              style={tone === 'inherit' ? { color: 'currentColor' } : undefined}
            >
              {label || 'Menyiapkan data SAPADAI...'}
            </span>
          </div>
        );

      case 'bar':
        return (
          <div
            className="relative overflow-hidden rounded-full shrink-0"
            style={{
              width: isXs ? 34 : size === 'sm' ? 88 : size === 'lg' ? 168 : 132,
              height: isXs ? 4 : size === 'sm' ? 5 : 7,
              backgroundColor: mutedBg,
            }}
            aria-hidden="true"
          >
            <motion.div
              className="absolute inset-y-0 rounded-full"
              style={{
                width: '45%',
                background:
                  tone === 'inherit'
                    ? 'currentColor'
                    : 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
              }}
              animate={{ x: ['-100%', '240%'] }}
              transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
        );

      case 'time':
        return (
          <svg width={dim} height={dim} viewBox="0 0 36 36" className="shrink-0" aria-hidden="true">
            <circle cx="18" cy="18" r="14" fill="none" stroke={borderStrong} strokeWidth={isXs ? '3' : '2.4'} />
            <motion.line
              x1="18"
              y1="18"
              x2="18"
              y2="9"
              stroke={primaryColor}
              strokeWidth={isXs ? '3' : '2.4'}
              strokeLinecap="round"
              style={{ transformOrigin: '18px 18px' }}
              animate={{ rotate: 360 }}
              transition={{ duration: 1.5, repeat: Infinity, ease: 'linear' }}
            />
            <motion.line
              x1="18"
              y1="18"
              x2="24"
              y2="18"
              stroke={secondaryColor}
              strokeWidth={isXs ? '2.5' : '2'}
              strokeLinecap="round"
              style={{ transformOrigin: '18px 18px' }}
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            />
          </svg>
        );

      case 'wifi':
        return (
          <svg width={dim} height={dim} viewBox="0 0 36 36" className="shrink-0" aria-hidden="true">
            {[
              { d: 'M15 24.5a4.5 4.5 0 0 1 6 0', delay: 0 },
              { d: 'M11 20.5a10 10 0 0 1 14 0', delay: 0.2 },
              { d: 'M7 16.5a16 16 0 0 1 22 0', delay: 0.4 },
            ].map((arc, i) => (
              <motion.path
                key={i}
                d={arc.d}
                fill="none"
                stroke={primaryColor}
                strokeWidth={isXs ? '3' : '2.4'}
                strokeLinecap="round"
                animate={{ opacity: [0.22, 1, 0.22] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: arc.delay }}
              />
            ))}
            <circle cx="18" cy="28" r="2.4" fill={secondaryColor} />
          </svg>
        );

      case 'pulse_grid':
        return (
          <div
            className="grid grid-cols-3 gap-0.5 shrink-0"
            style={{ width: dim * 0.9, height: dim * 0.9 }}
            aria-hidden="true"
          >
            {Array.from({ length: 9 }).map((_, idx) => (
              <motion.span
                key={idx}
                className="rounded-[2px]"
                style={{
                  backgroundColor: idx % 2 === 0 ? primaryColor : secondaryColor,
                }}
                animate={{ opacity: [0.25, 1, 0.25], scale: [0.78, 1, 0.78] }}
                transition={{
                  duration: 1.1,
                  repeat: Infinity,
                  delay: (idx % 3) * 0.14 + Math.floor(idx / 3) * 0.1,
                }}
              />
            ))}
          </div>
        );

      case 'circle':
      default:
        return (
          <div className="relative shrink-0" style={{ width: dim, height: dim }} aria-hidden="true">
            <motion.span
              className={`absolute inset-0 rounded-full ${isXs ? 'border-2' : 'border-[3px]'}`}
              style={{
                borderColor: borderSubtle,
                borderTopColor: primaryColor,
                borderRightColor: tone === 'inherit' ? 'currentColor' : secondaryColor,
              }}
              animate={{ rotate: 360 }}
              transition={{ duration: 0.9, repeat: Infinity, ease: 'linear' }}
            />
          </div>
        );
    }
  };

  return (
    <div
      className={`inline-flex items-center justify-center ${
        isXs ? 'gap-1.5' : 'gap-2'
      } ${inline ? 'flex-row text-left' : 'flex-col text-center'} ${className}`}
      role="status"
      aria-live="polite"
    >
      {renderGraphic()}
      {label && (isXs || resolved !== 'text_shimmer') && (
        <span
          className={isXs ? 'font-semibold leading-none' : 'text-xs font-semibold'}
          style={{ color: tone === 'inherit' ? 'currentColor' : 'var(--text-primary)' }}
        >
          {label}
        </span>
      )}
      {sublabel && (
        <div
          className="text-[11px] max-w-xs"
          style={{ color: tone === 'inherit' ? 'currentColor' : 'var(--text-muted)' }}
        >
          {sublabel}
        </div>
      )}
    </div>
  );
};
