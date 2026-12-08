import React, { useEffect, useRef, useState } from 'react';
import { Check, Moon, Palette, Sun } from 'lucide-react';
import { THEME_OPTIONS } from '../hooks/useTheme';
import type { ColorMode, ThemeId } from '../types/sapadai';

interface ThemeControlsProps {
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  mode: ColorMode;
  toggleMode: () => void;
}

export const ThemeControls: React.FC<ThemeControlsProps> = ({
  theme,
  setTheme,
  mode,
  toggleMode,
}) => {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleOutside = (e: MouseEvent) => {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  return (
    <div className="flex items-center gap-1.5" ref={ref}>
      <button
        type="button"
        onClick={toggleMode}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
          color: 'var(--text-primary)',
        }}
        title={mode === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
        aria-label={mode === 'light' ? 'Beralih ke Mode Gelap' : 'Beralih ke Mode Terang'}
      >
        {mode === 'light' ? <Moon className="h-4 w-4" /> : <Sun className="h-4 w-4 text-[#ebba06]" />}
      </button>

      <div className="relative">
        <button
          type="button"
          onClick={() => setOpen((o) => !o)}
          className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
            color: 'var(--text-primary)',
          }}
          title="Pilih Tema Tampilan"
          aria-expanded={open}
        >
          <Palette className="h-4 w-4" style={{ color: 'var(--accent-primary)' }} />
          <span className="hidden md:inline">Tema</span>
        </button>

        {open && (
          <div
            className="surface-card absolute right-0 mt-2 w-72 p-2.5 z-50 shadow-2xl"
            style={{
              backgroundColor: 'var(--bg-popover)',
              borderColor: 'var(--border-strong)',
            }}
          >
            <div className="px-2 py-1.5 text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
              Pilih Tema Antarmuka
            </div>
            <div className="mt-1 space-y-1">
              {THEME_OPTIONS.map((opt) => {
                const active = theme === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setTheme(opt.id);
                      setOpen(false);
                    }}
                    className="w-full flex items-start gap-3 rounded-lg p-2.5 text-left transition-colors cursor-pointer"
                    style={{
                      backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                    }}
                  >
                    <div className="flex items-center gap-1 mt-0.5 shrink-0">
                      {opt.swatches.map((hex) => (
                        <span
                          key={hex}
                          className="h-3.5 w-3.5 rounded-full border border-black/15"
                          style={{ backgroundColor: hex }}
                        />
                      ))}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                          {opt.name}
                        </span>
                        {active && (
                          <Check className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                        )}
                      </div>
                      <p className="text-[11px] leading-snug mt-0.5" style={{ color: 'var(--text-muted)' }}>
                        {opt.subtitle}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </div>
    </div>
  );
};
