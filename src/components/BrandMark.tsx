import React, { useEffect, useState } from 'react';
import { getInitials } from '../utils/formatters';
import { getDirectDriveLink } from '../utils/profileHelpers';

interface BrandMarkProps {
  size?: number;
  className?: string;
  logoUrl?: string;
  alt?: string;
  shortLabel?: string;
}

/**
 * Geometric Syar'i SD SAPADAI emblem with optional custom uploaded logo support.
 */
export const BrandMark: React.FC<BrandMarkProps> = ({
  size = 36,
  className = '',
  logoUrl,
  alt = 'Logo Aplikasi',
  shortLabel = 'SD',
}) => {
  if (logoUrl && logoUrl.trim().length > 0) {
    return (
      <div
        style={{ width: size, height: size }}
        className={`shrink-0 overflow-hidden rounded-xl border border-white/25 bg-white/95 flex items-center justify-center shadow-xs ${className}`}
      >
        <img
          src={logoUrl}
          alt={alt}
          className="h-full w-full object-contain p-0.5"
        />
      </div>
    );
  }

  const monogram = (shortLabel || 'SD').slice(0, 2).toUpperCase();

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-hidden="true"
    >
      <defs>
        <linearGradient id="sdGrad" x1="0" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#016a5c" />
          <stop offset="65%" stopColor="#0a7b8a" />
          <stop offset="100%" stopColor="#044c44" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14" fill="url(#sdGrad)" />
      <rect
        x="14"
        y="14"
        width="36"
        height="36"
        rx="4"
        stroke="#ebba06"
        strokeWidth="2.2"
        strokeOpacity="0.9"
      />
      <rect
        x="14"
        y="14"
        width="36"
        height="36"
        rx="4"
        transform="rotate(45 32 32)"
        stroke="#ebba06"
        strokeWidth="2.2"
        strokeOpacity="0.9"
      />
      <circle cx="32" cy="32" r="16" fill="#033d36" fillOpacity="0.78" />
      <text
        x="32"
        y="37"
        textAnchor="middle"
        fill="#ffffff"
        fontFamily="Montserrat, sans-serif"
        fontSize="15"
        fontWeight="800"
        letterSpacing="-0.5"
      >
        {monogram}
      </text>
    </svg>
  );
};

interface SyariAvatarProps {
  name: string;
  gender?: 'L' | 'P';
  size?: 'xs' | 'sm' | 'md' | 'lg';
  photoUrl?: string | null;
  className?: string;
}

/**
 * Dai/Daiyah avatar: renders formal face photo (pas foto wajah) when available,
 * gracefully falling back to a Syar'i typographic monogram if unavailable or failed to load.
 */
export const SyariAvatar: React.FC<SyariAvatarProps> = ({
  name,
  gender = 'L',
  size = 'md',
  photoUrl,
  className = '',
}) => {
  const resolvedPhotoUrl = photoUrl && photoUrl.trim().length > 0 ? getDirectDriveLink(photoUrl) : '';
  const [imgFailed, setImgFailed] = useState(false);

  useEffect(() => {
    setImgFailed(false);
  }, [resolvedPhotoUrl]);

  const initials = getInitials(name);
  const sizeClass =
    size === 'xs'
      ? 'h-6 w-6 sm:h-7 sm:w-7 text-[10px] sm:text-[11px] rounded-lg'
      : size === 'sm'
        ? 'h-8 w-8 text-xs rounded-xl'
        : size === 'lg'
          ? 'h-14 w-14 text-lg rounded-xl'
          : 'h-10 w-10 text-sm rounded-xl';

  if (resolvedPhotoUrl && !imgFailed) {
    return (
      <div
        className={`${sizeClass} relative shrink-0 overflow-hidden select-none border border-black/10 dark:border-white/20 bg-slate-100 dark:bg-slate-800 shadow-xs ${className}`}
      >
        <img
          src={resolvedPhotoUrl}
          alt={name}
          referrerPolicy="no-referrer"
          onError={() => setImgFailed(true)}
          className="h-full w-full object-cover object-top"
        />
        <span className="pointer-events-none absolute inset-0 rounded-[inherit] ring-1 ring-inset ring-black/5 dark:ring-white/15" />
      </div>
    );
  }

  const bgStyle =
    gender === 'P'
      ? {
          background: 'linear-gradient(135deg, #0a7b8a 0%, #2596be 100%)',
          color: '#ffffff',
        }
      : {
          background: 'linear-gradient(135deg, #016a5c 0%, #0a7b8a 100%)',
          color: '#ffffff',
        };

  return (
    <div
      style={bgStyle}
      className={`${sizeClass} relative shrink-0 font-bold tracking-tight flex items-center justify-center select-none border border-white/20 ${className}`}
      aria-hidden="true"
    >
      <span>{initials}</span>
      <span
        className="pointer-events-none absolute inset-[2px] rounded-[inherit] border border-[#ebba06]/35"
      />
    </div>
  );
};
