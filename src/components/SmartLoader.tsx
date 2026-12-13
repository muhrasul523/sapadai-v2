import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Clock } from 'lucide-react';
import { BrandMark } from './BrandMark';

export type LoaderVariant =
  | 'circle'
  | 'bar'
  | 'dots'
  | 'time'
  | 'wifi'
  | 'icon'
  | 'skeleton'
  | 'orbit'
  | 'percent'
  | 'bouncing'
  | 'pulse_grid';

export const ALL_LOADER_VARIANTS: { id: LoaderVariant; label: string; idealFor: string }[] = [
  { id: 'circle', label: 'Circle Ring', idealFor: 'Aksi tombol & simpan cepat' },
  { id: 'bar', label: 'Sliding Bar', idealFor: 'Pindah halaman & pembaruan data' },
  { id: 'dots', label: 'Wave Dots', idealFor: 'Memproses pesan & balasan' },
  { id: 'time', label: 'Time / Clock', idealFor: 'Kode verifikasi & penjadwalan' },
  { id: 'wifi', label: 'Wi-Fi Signal', idealFor: 'Pemeriksaan koneksi jaringan' },
  { id: 'icon', label: 'Emblem SAPADAI', idealFor: 'Perpindahan peran & portal' },
  { id: 'skeleton', label: 'Card Skeleton', idealFor: 'Memuat tabel & dasbor data' },
  { id: 'orbit', label: 'Orbital Ring', idealFor: 'Pemrosesan layanan otomatis' },
  { id: 'percent', label: 'Percent Bar', idealFor: 'Pengiriman massal & unduh rekap' },
  { id: 'bouncing', label: 'Bouncing Pillars', idealFor: 'Pemrosesan dokumen & verifikasi' },
  { id: 'pulse_grid', label: 'Mosaic Grid', idealFor: 'Pembaruan data menyeluruh' },
];

export type LoaderContext =
  | 'navigation'
  | 'network'
  | 'ai'
  | 'otp'
  | 'batch'
  | 'save'
  | 'data'
  | 'general';

const CONTEXT_POOLS: Record<LoaderContext, LoaderVariant[]> = {
  navigation: ['bar', 'icon', 'orbit', 'bouncing', 'dots', 'pulse_grid'],
  network: ['wifi', 'orbit', 'circle', 'bar', 'pulse_grid'],
  ai: ['dots', 'orbit', 'bouncing', 'pulse_grid', 'icon'],
  otp: ['time', 'percent', 'wifi', 'orbit', 'circle'],
  batch: ['percent', 'bar', 'bouncing', 'pulse_grid'],
  save: ['circle', 'dots', 'bouncing', 'icon', 'bar'],
  data: ['skeleton', 'pulse_grid', 'bar', 'orbit'],
  general: ['circle', 'bar', 'dots', 'time', 'wifi', 'icon', 'orbit', 'percent', 'bouncing', 'pulse_grid'],
};

/**
 * Memilih variasi animasi loading secara dinamis & bergantian untuk setiap Dai
 * berdasarkan ID pengguna, slot waktu (menit/jam), konteks lokasi, dan seed perpindahan.
 */
export function pickLoaderVariant(
  userId = 'GUEST',
  context: LoaderContext = 'general',
  stepSeed = 0
): LoaderVariant {
  const pool = CONTEXT_POOLS[context] || CONTEXT_POOLS.general;
  const now = new Date();
  const timeSlot = now.getHours() * 60 + now.getMinutes();
  let hash = 0;
  for (let i = 0; i < userId.length; i++) {
    hash = (hash * 31 + userId.charCodeAt(i)) >>> 0;
  }
  const index = (hash + timeSlot + stepSeed) % pool.length;
  return pool[index];
}

interface SmartLoaderProps {
  variant?: LoaderVariant;
  userId?: string;
  context?: LoaderContext;
  stepSeed?: number;
  label?: string;
  percent?: number; // optional controlled 0..100 for 'percent' variant
  size?: 'sm' | 'md' | 'lg';
  className?: string;
}

export const SmartLoader: React.FC<SmartLoaderProps> = ({
  variant,
  userId,
  context = 'general',
  stepSeed = 0,
  label,
  percent,
  size = 'md',
  className = '',
}) => {
  const resolvedVariant = variant || pickLoaderVariant(userId, context, stepSeed);
  const [autoPct, setAutoPct] = useState(14);

  useEffect(() => {
    if (resolvedVariant !== 'percent' || percent !== undefined) return;
    setAutoPct(14);
    const id = window.setInterval(() => {
      setAutoPct((prev) => (prev >= 94 ? 94 : prev + Math.max(2, Math.round((96 - prev) * 0.18))));
    }, 140);
    return () => window.clearInterval(id);
  }, [resolvedVariant, percent]);

  const displayPct = Math.min(100, Math.max(0, Math.round(percent ?? autoPct)));
  const iconDim = size === 'sm' ? 18 : size === 'lg' ? 36 : 26;

  const renderGraphic = () => {
    switch (resolvedVariant) {
      case 'circle':
        return (
          <motion.div
            className="rounded-full border-2 border-t-transparent"
            style={{
              width: iconDim,
              height: iconDim,
              borderColor: 'var(--border-subtle)',
              borderTopColor: 'var(--accent-primary)',
              borderRightColor: 'var(--accent-secondary)',
            }}
            animate={{ rotate: 360 }}
            transition={{ duration: 0.85, repeat: Infinity, ease: 'linear' }}
          />
        );

      case 'bar':
        return (
          <div
            className="relative overflow-hidden rounded-full"
            style={{
              width: size === 'sm' ? 88 : size === 'lg' ? 192 : 140,
              height: size === 'sm' ? 4 : 6,
              backgroundColor: 'var(--bg-surface-muted)',
            }}
          >
            <motion.div
              className="absolute inset-y-0 rounded-full"
              style={{
                width: '42%',
                background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-gold))',
              }}
              animate={{ x: ['-100%', '260%'] }}
              transition={{ duration: 1.15, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
            />
          </div>
        );

      case 'dots':
        return (
          <div className="inline-flex items-center gap-1.5">
            {[0, 1, 2].map((i) => (
              <motion.span
                key={i}
                className="rounded-full block"
                style={{
                  width: size === 'sm' ? 6 : size === 'lg' ? 10 : 8,
                  height: size === 'sm' ? 6 : size === 'lg' ? 10 : 8,
                  backgroundColor: i === 1 ? 'var(--accent-gold)' : 'var(--accent-primary)',
                }}
                animate={{ y: [0, -6, 0], opacity: [0.45, 1, 0.45], scale: [0.85, 1.15, 0.85] }}
                transition={{ duration: 0.78, repeat: Infinity, delay: i * 0.14, ease: 'easeInOut' }}
              />
            ))}
          </div>
        );

      case 'time':
        return (
          <div className="relative inline-flex items-center justify-center" style={{ width: iconDim + 6, height: iconDim + 6 }}>
            <motion.div
              className="absolute inset-0 rounded-full border-2 border-dashed"
              style={{ borderColor: 'var(--accent-primary)', opacity: 0.45 }}
              animate={{ rotate: 360 }}
              transition={{ duration: 6, repeat: Infinity, ease: 'linear' }}
            />
            <motion.div
              animate={{ rotate: [0, 180, 360] }}
              transition={{ duration: 2.2, repeat: Infinity, ease: [0.22, 1, 0.36, 1] }}
              style={{ color: 'var(--accent-primary)' }}
            >
              <Clock style={{ width: iconDim * 0.78, height: iconDim * 0.78 }} />
            </motion.div>
          </div>
        );

      case 'wifi':
        return (
          <svg
            width={iconDim + 4}
            height={iconDim + 4}
            viewBox="0 0 28 28"
            fill="none"
            aria-hidden="true"
          >
            <motion.path
              d="M4 11.5C9.5 6.5 18.5 6.5 24 11.5"
              stroke="var(--accent-primary)"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: 0.32 }}
            />
            <motion.path
              d="M7.5 15.5C11.2 12 16.8 12 20.5 15.5"
              stroke="var(--accent-secondary)"
              strokeWidth="2.4"
              strokeLinecap="round"
              animate={{ opacity: [0.2, 1, 0.2] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: 0.16 }}
            />
            <motion.circle
              cx="14"
              cy="20.5"
              r="2.2"
              fill="var(--accent-gold)"
              animate={{ scale: [0.8, 1.25, 0.8], opacity: [0.5, 1, 0.5] }}
              transition={{ duration: 1.2, repeat: Infinity }}
            />
          </svg>
        );

      case 'icon':
        return (
          <motion.div
            animate={{ scale: [0.94, 1.07, 0.94], rotate: [0, 8, -8, 0] }}
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            className="inline-flex items-center justify-center"
          >
            <BrandMark size={size === 'sm' ? 22 : size === 'lg' ? 40 : 30} />
          </motion.div>
        );

      case 'orbit':
        return (
          <div className="relative inline-flex items-center justify-center" style={{ width: iconDim + 6, height: iconDim + 6 }}>
            <div
              className="rounded-full"
              style={{
                width: Math.max(6, iconDim * 0.28),
                height: Math.max(6, iconDim * 0.28),
                backgroundColor: 'var(--accent-primary)',
              }}
            />
            <motion.div
              className="absolute inset-0 rounded-full border"
              style={{ borderColor: 'var(--border-subtle)' }}
              animate={{ rotate: 360 }}
              transition={{ duration: 1.35, repeat: Infinity, ease: 'linear' }}
            >
              <span
                className="block rounded-full absolute -top-1 left-1/2 -translate-x-1/2"
                style={{ width: 6, height: 6, backgroundColor: 'var(--accent-primary)' }}
              />
              <span
                className="block rounded-full absolute -bottom-1 left-1/2 -translate-x-1/2"
                style={{ width: 5, height: 5, backgroundColor: 'var(--accent-gold)' }}
              />
            </motion.div>
          </div>
        );

      case 'percent':
        return (
          <div className="w-full max-w-[220px] space-y-1">
            <div className="flex items-center justify-between text-[11px] font-bold tabular-nums">
              <span style={{ color: 'var(--text-secondary)' }}>{label || 'Memproses...'}</span>
              <span style={{ color: 'var(--accent-primary)' }}>{displayPct}%</span>
            </div>
            <div
              className="w-full h-2 rounded-full overflow-hidden"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
            >
              <motion.div
                className="h-full rounded-full"
                style={{
                  background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-gold))',
                }}
                animate={{ width: `${displayPct}%` }}
                transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
              />
            </div>
          </div>
        );

      case 'bouncing':
        return (
          <div className="inline-flex items-end gap-1" style={{ height: iconDim * 0.85 }}>
            {[0, 1, 2, 3].map((i) => (
              <motion.span
                key={i}
                className="rounded-sm block"
                style={{
                  width: size === 'sm' ? 3 : 5,
                  backgroundColor: i % 2 === 0 ? 'var(--accent-primary)' : 'var(--accent-gold)',
                }}
                animate={{ height: ['28%', '100%', '28%'] }}
                transition={{ duration: 0.82, repeat: Infinity, delay: i * 0.12, ease: 'easeInOut' }}
              />
            ))}
          </div>
        );

      case 'pulse_grid':
        return (
          <div className="grid grid-cols-3 gap-1" style={{ width: iconDim, height: iconDim }}>
            {[0, 1, 2, 3, 4, 5, 6, 7, 8].map((i) => (
              <motion.span
                key={i}
                className="rounded-[2px] block"
                style={{
                  backgroundColor: i === 4 ? 'var(--accent-gold)' : 'var(--accent-primary)',
                }}
                animate={{ opacity: [0.22, 1, 0.22], scale: [0.8, 1, 0.8] }}
                transition={{
                  duration: 1.05,
                  repeat: Infinity,
                  delay: ((i % 3) + Math.floor(i / 3)) * 0.12,
                  ease: 'easeInOut',
                }}
              />
            ))}
          </div>
        );

      case 'skeleton':
        return (
          <div className="w-full space-y-2.5">
            <motion.div
              className="h-3.5 w-1/3 rounded-md"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
              animate={{ opacity: [0.45, 0.9, 0.45] }}
              transition={{ duration: 1.2, repeat: Infinity, ease: 'easeInOut' }}
            />
            <motion.div
              className="h-10 w-full rounded-xl"
              style={{ backgroundColor: 'var(--bg-surface-muted)' }}
              animate={{ opacity: [0.45, 0.9, 0.45] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: 0.15, ease: 'easeInOut' }}
            />
            <div className="grid grid-cols-3 gap-2">
              {[0, 1, 2].map((i) => (
                <motion.div
                  key={i}
                  className="h-8 rounded-lg"
                  style={{ backgroundColor: 'var(--bg-surface-muted)' }}
                  animate={{ opacity: [0.45, 0.9, 0.45] }}
                  transition={{ duration: 1.2, repeat: Infinity, delay: 0.25 + i * 0.1, ease: 'easeInOut' }}
                />
              ))}
            </div>
          </div>
        );
    }
  };

  if (resolvedVariant === 'skeleton' || resolvedVariant === 'percent') {
    return (
      <div className={`flex flex-col items-start gap-2 ${className}`} role="status" aria-live="polite">
        {renderGraphic()}
        {resolvedVariant === 'skeleton' && label && (
          <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
            {label}
          </span>
        )}
      </div>
    );
  }

  return (
    <div className={`inline-flex items-center gap-2.5 ${className}`} role="status" aria-live="polite">
      {renderGraphic()}
      {label && (
        <span className="text-xs font-semibold" style={{ color: 'var(--text-secondary)' }}>
          {label}
        </span>
      )}
    </div>
  );
};
