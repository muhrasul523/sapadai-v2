import React, { useEffect, useMemo, useState } from 'react';
import { createPortal } from 'react-dom';
import { Check, Moon, Palette, RotateCcw, Shuffle, Sparkles, Sun, X } from 'lucide-react';
import type { ColorMode, ThemeId, ToggleStyleId, UiExperienceConfig } from '../types/sapadai';
import {
  DEFAULT_UI_EXPERIENCE_CONFIG,
  getOrderedEnabledThemes,
  getThemeDefinition,
  getThemePalette,
  pickRandomPaletteForTheme,
  pickRandomThemeAndPalette,
} from '../utils/uiExperience';
import { SmartToggle } from './SmartToggle';

interface ThemeControlsProps {
  theme: ThemeId;
  paletteId?: string;
  isUserOverride?: boolean;
  systemTheme?: ThemeId;
  setTheme: (t: ThemeId, paletteId?: string) => void;
  setPalette?: (paletteId: string) => void;
  clearUserThemeOverride?: () => void;
  mode: ColorMode;
  toggleMode: () => void;
  uiConfig?: UiExperienceConfig;
  activeToggleStyle?: ToggleStyleId;
}

export const ThemeControls: React.FC<ThemeControlsProps> = ({
  theme,
  paletteId,
  isUserOverride = false,
  systemTheme,
  setTheme,
  setPalette,
  clearUserThemeOverride,
  mode,
  toggleMode,
  uiConfig = DEFAULT_UI_EXPERIENCE_CONFIG,
  activeToggleStyle,
}) => {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open]);

  const enabledThemeDefs = useMemo(() => {
    const orderedIds = getOrderedEnabledThemes(uiConfig);
    return orderedIds.map((id) => getThemeDefinition(id));
  }, [uiConfig]);

  const activeThemeDef = useMemo(() => getThemeDefinition(theme), [theme]);
  const activePaletteDef = useMemo(
    () => getThemePalette(theme, paletteId),
    [theme, paletteId]
  );
  const systemThemeDef = useMemo(
    () => getThemeDefinition(systemTheme || uiConfig.defaultTheme),
    [systemTheme, uiConfig.defaultTheme]
  );

  const rotationLabel =
    uiConfig.themeRotationMode === 'scheduled_ordered'
      ? 'Bergantian Terjadwal (Berurutan)'
      : uiConfig.themeRotationMode === 'scheduled_random'
      ? 'Bergantian Terjadwal (Acak)'
      : 'Tetap (Manual Global)';

  const modalContent = open ? (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center p-3 sm:p-5 bg-slate-950/55 backdrop-blur-xs"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
      role="dialog"
      aria-modal="true"
      aria-label="Pilih Tema & Warna Antarmuka"
    >
      <div
        className="surface-card w-full max-w-2xl max-h-[86vh] flex flex-col overflow-hidden shadow-2xl"
        style={{
          backgroundColor: 'var(--bg-popover)',
          borderColor: 'var(--border-strong)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 sm:px-5 py-3.5 border-b flex items-center justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <Palette className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
              <h3 className="text-sm sm:text-base font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                Tema &amp; Palet Antarmuka
              </h3>
            </div>
            <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--text-muted)' }}>
              {enabledThemeDefs.length} gaya aktif · Mode sistem: {rotationLabel}
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="h-8 w-8 rounded-lg inline-flex items-center justify-center border shrink-0 cursor-pointer"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface-muted)',
              color: 'var(--text-primary)',
            }}
            aria-label="Tutup jendela tema"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Mode Terang/Gelap + Acak Warna/Tema + Status Override */}
        <div
          className="px-4 sm:px-5 py-2.5 border-b flex flex-wrap items-center justify-between gap-2.5 shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
          }}
        >
          <div className="flex flex-wrap items-center gap-2">
            <SmartToggle
              checked={mode === 'dark'}
              onChange={() => toggleMode()}
              variant={
                uiConfig.enabledToggleStyles.includes('day_night')
                  ? 'day_night'
                  : activeToggleStyle
              }
              size="sm"
              label={mode === 'dark' ? 'Mode Gelap' : 'Mode Terang'}
            />
            <button
              type="button"
              onClick={() => {
                const nextPal = pickRandomPaletteForTheme(theme, paletteId);
                if (setPalette) {
                  setPalette(nextPal);
                } else {
                  setTheme(theme, nextPal);
                }
              }}
              className="btn-secondary !min-h-0 h-8 text-[11px] py-1 px-2.5"
              title="Acak palet warna untuk tema yang sedang aktif"
            >
              <Shuffle className="h-3.5 w-3.5" />
              Acak Warna
            </button>
            <button
              type="button"
              onClick={() => {
                const picked = pickRandomThemeAndPalette(uiConfig, theme, paletteId);
                setTheme(picked.theme, picked.paletteId);
              }}
              className="btn-secondary !min-h-0 h-8 text-[11px] py-1 px-2.5"
              title="Acak gaya tema sekaligus palet warnanya"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Acak Tema &amp; Warna
            </button>
          </div>

          {isUserOverride && clearUserThemeOverride ? (
            <button
              type="button"
              onClick={() => {
                clearUserThemeOverride();
              }}
              className="btn-secondary !min-h-0 h-8 text-[11px] py-1 px-2.5"
              title={`Kembali mengikuti tema global sistem (${systemThemeDef.name})`}
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Ikuti Sistem
            </button>
          ) : (
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-semibold"
              style={{ color: 'var(--accent-primary)' }}
            >
              <Sparkles className="h-3.5 w-3.5" />
              Ikuti Sistem
            </span>
          )}
        </div>

        {/* Daftar Tema yang Diaktifkan Super Admin */}
        <div className="p-4 sm:p-5 overflow-y-auto flex-1 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {enabledThemeDefs.map((opt) => {
              const active = theme === opt.id;
              const currentPaletteId = active
                ? paletteId || uiConfig.defaultPaletteByTheme[opt.id] || opt.palettes[0].id
                : uiConfig.defaultPaletteByTheme[opt.id] || opt.palettes[0].id;

              return (
                <div
                  key={opt.id}
                  role="button"
                  tabIndex={0}
                  onClick={() => setTheme(opt.id, currentPaletteId)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      setTheme(opt.id, currentPaletteId);
                    }
                  }}
                  className="rounded-xl border p-3.5 text-left transition-all cursor-pointer flex flex-col gap-2.5 min-w-0"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: active ? 'var(--accent-primary)' : 'var(--border-subtle)',
                    boxShadow: active ? '0 0 0 1px var(--accent-primary)' : 'none',
                  }}
                >
                  <div className="flex items-start justify-between gap-2 min-w-0">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5 min-w-0">
                        <span
                          className="text-xs sm:text-sm font-extrabold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {opt.name}
                        </span>
                      </div>
                      <span
                        className="inline-block text-[10px] font-bold uppercase tracking-wider mt-0.5"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        {opt.category}
                      </span>
                    </div>
                    {active && (
                      <span
                        className="h-5 w-5 rounded-full inline-flex items-center justify-center shrink-0"
                        style={{
                          backgroundColor: 'var(--accent-primary)',
                          color: 'var(--accent-on-primary)',
                        }}
                      >
                        <Check className="h-3 w-3 stroke-[3]" />
                      </span>
                    )}
                  </div>

                  <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {opt.tagline}
                  </p>

                  {/* Pilihan Palet Warna untuk Tema Ini */}
                  <div className="pt-2 border-t flex flex-wrap items-center gap-1.5" style={{ borderColor: 'var(--border-subtle)' }}>
                    <span className="text-[10px] font-semibold mr-1" style={{ color: 'var(--text-muted)' }}>
                      Warna:
                    </span>
                    {opt.palettes.map((pal) => {
                      const palActive = active && currentPaletteId === pal.id;
                      return (
                        <button
                          key={pal.id}
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            if (active && setPalette) {
                              setPalette(pal.id);
                            } else {
                              setTheme(opt.id, pal.id);
                            }
                          }}
                          title={`Palet ${pal.name}`}
                          className="inline-flex items-center gap-0.5 px-1.5 py-1 rounded-full border transition-transform hover:scale-105 cursor-pointer"
                          style={{
                            borderColor: palActive ? 'var(--accent-primary)' : 'var(--border-subtle)',
                            backgroundColor: palActive ? 'var(--bg-surface)' : 'var(--bg-surface-muted)',
                            boxShadow: palActive ? '0 0 0 1.5px var(--accent-primary)' : 'none',
                          }}
                        >
                          {pal.swatches.map((hex) => (
                            <span
                              key={hex}
                              className="h-2.5 w-2.5 rounded-full border border-black/15"
                              style={{ backgroundColor: hex }}
                            />
                          ))}
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Footer Info */}
        <div
          className="px-4 sm:px-5 py-2.5 border-t flex items-center justify-between gap-2 text-[11px] shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
            color: 'var(--text-muted)',
          }}
        >
          <span className="truncate">
            Aktif: <strong style={{ color: 'var(--text-primary)' }}>{activeThemeDef.name}</strong> ·{' '}
            <span>{activePaletteDef.name}</span>
          </span>
          <button
            type="button"
            onClick={() => setOpen(false)}
            className="btn-primary text-xs py-1 px-3"
          >
            Selesai
          </button>
        </div>
      </div>
    </div>
  ) : null;

  return (
    <div className="flex items-center gap-1.5 shrink-0">
      <button
        type="button"
        onClick={toggleMode}
        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border transition-colors cursor-pointer shrink-0"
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

      <button
        type="button"
        onClick={() => setOpen(true)}
        className="inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface-muted)',
          color: 'var(--text-primary)',
        }}
        title={`Pilih Tema & Warna (${activeThemeDef.name})`}
        aria-haspopup="dialog"
        aria-expanded={open}
      >
        <Palette className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
        <span className="hidden md:inline">Tema</span>
      </button>

      {typeof document !== 'undefined' && modalContent
        ? createPortal(modalContent, document.body)
        : null}
    </div>
  );
};
