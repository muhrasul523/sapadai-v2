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
  size?: 'sm' | 'md' | 'lg';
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

  const dim = size === 'sm' ? 24 : size === 'lg' ? 44 : 34;

  const renderGraphic = () => {
    switch (resolved) {
      case 'block_hp': {
        const blocks = 8;
        const filled = Math.max(1, Math.round((displayPct / 100) * blocks));
        return (
          <div className="flex items-center gap-1" aria-hidden="true">
            {Array.from({ length: blocks }).map((_, idx) => (
              <span
                key={idx}
                className="rounded-xs transition-all duration-200"
                style={{
                  width: size === 'sm' ? 6 : 8,
                  height: size === 'sm' ? 14 : 18,
                  backgroundColor:
                    idx < filled ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                  border: '1px solid var(--border-subtle)',
                  opacity: idx < filled ? 1 : 0.45,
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
            className="loader-sand-flip"
            aria-hidden="true"
          >
            <path
              d="M9 5h18M9 31h18M11 5c0 7 7 9.5 7 13s-7 6-7 13M25 5c0 7-7 9.5-7 13s7 6 7 13"
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
              strokeLinejoin="round"
            />
            <polygon points="14,9 22,9 18,15" fill="var(--accent-gold, #d9a404)" opacity="0.85" />
            <polygon points="13,29 23,29 18,22" fill="var(--accent-secondary)" opacity="0.85" />
          </svg>
        );

      case 'paper_line':
        return (
          <svg width={dim * 2.1} height={dim} viewBox="0 0 84 36" aria-hidden="true">
            <path
              d="M4 22 C 14 6, 24 6, 32 18 S 50 30, 58 14 S 72 8, 80 20"
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.6"
              strokeLinecap="round"
              className="loader-paper-path"
            />
          </svg>
        );

      case 'sliding_puzzle':
        return (
          <div
            className="relative"
            style={{ width: dim, height: dim }}
            aria-hidden="true"
          >
            {[
              { x: [0, 52, 52, 0, 0], y: [0, 0, 52, 52, 0], color: 'var(--accent-primary)' },
              { x: [52, 52, 0, 0, 52], y: [0, 52, 52, 0, 0], color: 'var(--accent-secondary)' },
              { x: [0, 0, 52, 52, 0], y: [52, 0, 0, 52, 52], color: 'var(--accent-gold, #d9a404)' },
            ].map((tile, idx) => (
              <motion.span
                key={idx}
                className="absolute rounded-[4px]"
                style={{
                  width: '44%',
                  height: '44%',
                  backgroundColor: tile.color,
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
          <svg width={dim * 2.2} height={dim} viewBox="0 0 92 36" aria-hidden="true">
            <polyline
              points="2,20 20,20 28,20 35,6 44,31 52,13 59,20 90,20"
              fill="none"
              stroke="var(--accent-primary)"
              strokeWidth="2.6"
              strokeLinecap="round"
              strokeLinejoin="round"
              className="loader-heartbeat-path"
            />
          </svg>
        );

      case 'striped_progress':
        return (
          <div className="flex items-center gap-2.5" aria-hidden="true">
            <div
              className="relative overflow-hidden rounded-full border"
              style={{
                width: size === 'sm' ? 92 : size === 'lg' ? 168 : 132,
                height: size === 'sm' ? 8 : 11,
                backgroundColor: 'var(--bg-surface-muted)',
                borderColor: 'var(--border-subtle)',
              }}
            >
              <div
                className="h-full rounded-full loader-striped-bar transition-all duration-300"
                style={{ width: `${displayPct}%` }}
              />
            </div>
            <span
              className="text-[11px] font-bold tabular-nums"
              style={{ color: 'var(--accent-primary)' }}
            >
              {displayPct}%
            </span>
          </div>
        );

      case 'newton_cradle':
        return (
          <div className="flex items-start justify-center gap-0.5 pt-1" aria-hidden="true">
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
                    height: size === 'sm' ? 10 : 14,
                    backgroundColor: 'var(--border-strong)',
                  }}
                />
                <span
                  className="block rounded-full"
                  style={{
                    width: size === 'sm' ? 7 : 9,
                    height: size === 'sm' ? 7 : 9,
                    backgroundColor: i === 0 || i === 3 ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                  }}
                />
              </div>
            ))}
          </div>
        );

      case 'ellipsis_text':
        return (
          <div className="inline-flex items-baseline gap-1 font-bold text-xs" style={{ color: 'var(--accent-primary)' }}>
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
            className="inline-flex items-center justify-center rounded-xl border"
            style={{
              width: dim,
              height: dim,
              backgroundColor: 'var(--accent-soft)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--accent-primary)',
            }}
          >
            <ActiveIcon className={size === 'sm' ? 'h-3.5 w-3.5' : 'h-5 w-5'} />
          </motion.div>
        );
      }

      case 'dots_wave':
        return (
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3].map((i) => (
              <motion.span
                key={i}
                className="rounded-full"
                style={{
                  width: size === 'sm' ? 6 : 8,
                  height: size === 'sm' ? 6 : 8,
                  backgroundColor: i % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                }}
                animate={{ y: [0, -7, 0], opacity: [0.5, 1, 0.5] }}
                transition={{ duration: 0.85, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
              />
            ))}
          </div>
        );

      case 'dots_orbit':
        return (
          <motion.div
            className="relative"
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
                  width: size === 'sm' ? 5 : 7,
                  height: size === 'sm' ? 5 : 7,
                  backgroundColor: idx % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                  transform: `translate(-50%, -50%) rotate(${deg}deg) translateY(-${dim * 0.34}px)`,
                  opacity: 1 - idx * 0.18,
                }}
              />
            ))}
          </motion.div>
        );

      case 'dots_pulse':
        return (
          <div className="flex items-center gap-2" aria-hidden="true">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="rounded-full"
                style={{
                  width: size === 'sm' ? 7 : 9,
                  height: size === 'sm' ? 7 : 9,
                  backgroundColor: 'var(--accent-primary)',
                }}
                animate={{ scale: [0.55, 1.2, 0.55], opacity: [0.35, 1, 0.35] }}
                transition={{ duration: 1.0, repeat: Infinity, delay: i * 0.18 }}
              />
            ))}
          </div>
        );

      case 'dots_elastic':
        return (
          <div className="flex items-center gap-1.5" aria-hidden="true">
            {[0, 1, 2, 3, 4].map((i) => (
              <span
                key={i}
                className="rounded-full loader-dots-elastic"
                style={{
                  width: size === 'sm' ? 4 : 5,
                  height: size === 'sm' ? 12 : 16,
                  backgroundColor: i % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)',
                  animationDelay: `${i * 0.11}s`,
                }}
              />
            ))}
          </div>
        );

      case 'skeleton':
        return (
          <div
            className="flex flex-col gap-1.5"
            style={{ width: size === 'sm' ? 96 : 156 }}
            aria-hidden="true"
          >
            <div className="h-2.5 w-3/4 rounded-full animate-pulse" style={{ backgroundColor: 'var(--border-strong)' }} />
            <div className="h-2 w-full rounded-full animate-pulse" style={{ backgroundColor: 'var(--border-subtle)' }} />
            <div className="h-2 w-2/3 rounded-full animate-pulse" style={{ backgroundColor: 'var(--border-subtle)' }} />
          </div>
        );

      case 'text_shimmer':
        return (
          <div className="inline-flex items-center gap-1.5">
            <Sparkles className="h-4 w-4 animate-pulse" style={{ color: 'var(--accent-primary)' }} />
            <span className="text-xs sm:text-sm font-extrabold tracking-wide loader-text-shimmer">
              {label || 'Menyiapkan data SAPADAI...'}
            </span>
          </div>
        );

      case 'bar':
        return (
          <div
            className="relative overflow-hidden rounded-full"
            style={{
              width: size === 'sm' ? 88 : size === 'lg' ? 168 : 132,
              height: size === 'sm' ? 5 : 7,
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <motion.div
              className="absolute inset-y-0 rounded-full"
              style={{
                width: '45%',
                background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary))',
              }}
              animate={{ x: ['-100%', '240%'] }}
              transition={{ duration: 1.15, repeat: Infinity, ease: 'easeInOut' }}
            />
          </div>
        );

      case 'time':
        return (
          <svg width={dim} height={dim} viewBox="0 0 36 36" aria-hidden="true">
            <circle cx="18" cy="18" r="14" fill="none" stroke="var(--border-strong)" strokeWidth="2.4" />
            <motion.line
              x1="18"
              y1="18"
              x2="18"
              y2="9"
              stroke="var(--accent-primary)"
              strokeWidth="2.4"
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
              stroke="var(--accent-secondary)"
              strokeWidth="2"
              strokeLinecap="round"
              style={{ transformOrigin: '18px 18px' }}
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            />
          </svg>
        );

      case 'wifi':
        return (
          <svg width={dim} height={dim} viewBox="0 0 36 36" aria-hidden="true">
            {[
              { d: 'M15 24.5a4.5 4.5 0 0 1 6 0', delay: 0 },
              { d: 'M11 20.5a10 10 0 0 1 14 0', delay: 0.2 },
              { d: 'M7 16.5a16 16 0 0 1 22 0', delay: 0.4 },
            ].map((arc, i) => (
              <motion.path
                key={i}
                d={arc.d}
                fill="none"
                stroke="var(--accent-primary)"
                strokeWidth="2.4"
                strokeLinecap="round"
                animate={{ opacity: [0.22, 1, 0.22] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: arc.delay }}
              />
            ))}
            <circle cx="18" cy="28" r="2.2" fill="var(--accent-secondary)" />
          </svg>
        );

      case 'pulse_grid':
        return (
          <div className="grid grid-cols-3 gap-1" style={{ width: dim * 0.88, height: dim * 0.88 }} aria-hidden="true">
            {Array.from({ length: 9 }).map((_, idx) => (
              <motion.span
                key={idx}
                className="rounded-xs"
                style={{ backgroundColor: idx % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-secondary)' }}
                animate={{ opacity: [0.25, 1, 0.25], scale: [0.78, 1, 0.78] }}
                transition={{ duration: 1.1, repeat: Infinity, delay: (idx % 3) * 0.14 + Math.floor(idx / 3) * 0.1 }}
              />
            ))}
          </div>
        );

      case 'circle':
      default:
        return (
          <div className="relative" style={{ width: dim, height: dim }} aria-hidden="true">
            <motion.span
              className="absolute inset-0 rounded-full border-[3px]"
              style={{
                borderColor: 'var(--border-subtle)',
                borderTopColor: 'var(--accent-primary)',
                borderRightColor: 'var(--accent-secondary)',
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
      className={`inline-flex items-center justify-center gap-2 ${
        inline ? 'flex-row text-left' : 'flex-col text-center'
      } ${className}`}
      role="status"
      aria-live="polite"
    >
      {renderGraphic()}
      {label && resolved !== 'text_shimmer' && (
        <div className="text-xs font-semibold" style={{ color: 'var(--text-primary)' }}>
          {label}
        </div>
      )}
      {sublabel && (
        <div className="text-[11px] max-w-xs" style={{ color: 'var(--text-muted)' }}>
          {sublabel}
        </div>
      )}
    </div>
  );
};
