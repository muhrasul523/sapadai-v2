import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Eye,
  LayoutPanelLeft,
  MousePointerClick,
  Palette,
  RotateCcw,
  Shuffle,
  Sparkles,
  ToggleRight,
  Type,
} from 'lucide-react';
import { SaveButton, type SaveVisualState } from '../components/SaveButton';
import { SmartLoader } from '../components/SmartLoader';
import { SmartToggle } from '../components/SmartToggle';
import type {
  ButtonStyleId,
  FontStyleId,
  LoaderStyleId,
  SidebarStyleId,
  ThemeId,
  ToggleStyleId,
  UiEffectMode,
  UiExperienceConfig,
  UiRotationInterval,
  UiRotationMode,
} from '../types/sapadai';
import {
  ALL_FONT_IDS,
  BUTTON_STYLE_CATALOG,
  DEFAULT_UI_EXPERIENCE_CONFIG,
  FONT_CATALOG,
  getFontDefinition,
  getThemeDefinition,
  LOADER_CATALOG,
  normalizeUiExperienceConfig,
  pickRandomPaletteForTheme,
  SIDEBAR_CATALOG,
  THEME_CATALOG,
  TOGGLE_STYLE_CATALOG,
} from '../utils/uiExperience';

interface UiExperienceStudioTabProps {
  uiConfig: UiExperienceConfig;
  onSaveUiConfig: (next: UiExperienceConfig) => Promise<boolean>;
  onPreviewTheme?: (themeId: ThemeId, paletteId?: string) => void;
  onPreviewFont?: (fontId: FontStyleId | null) => void;
  onToast: (msg: string) => void;
}

const ROTATION_MODE_OPTIONS: { value: UiRotationMode; label: string }[] = [
  { value: 'manual', label: 'Manual Tetap (1 Pilihan Global)' },
  { value: 'scheduled_ordered', label: 'Terjadwal Berurutan (Sesuai Urutan)' },
  { value: 'scheduled_random', label: 'Terjadwal Acak Otomatis' },
];

const EFFECT_MODE_OPTIONS: { value: UiEffectMode; label: string }[] = [
  { value: 'fixed', label: 'Tetap (1 Gaya Global)' },
  { value: 'random_per_menu', label: 'Padukan & Acak di Setiap Menu' },
  { value: 'scheduled_random', label: 'Acak Berkala (Terjadwal)' },
];

const INTERVAL_OPTIONS: { value: UiRotationInterval; label: string }[] = [
  { value: 'per_session', label: 'Setiap Sesi / Login' },
  { value: 'hourly', label: 'Setiap Jam' },
  { value: 'daily', label: 'Setiap Hari (Harian)' },
  { value: 'weekly', label: 'Setiap Pekan (Mingguan)' },
];

export const UiExperienceStudioTab: React.FC<UiExperienceStudioTabProps> = ({
  uiConfig,
  onSaveUiConfig,
  onPreviewTheme,
  onPreviewFont,
  onToast,
}) => {
  const [draft, setDraft] = useState<UiExperienceConfig>(() =>
    normalizeUiExperienceConfig(uiConfig)
  );
  const [saveState, setSaveState] = useState<SaveVisualState>('idle');
  const [subSection, setSubSection] = useState<
    'themes' | 'fonts' | 'sidebar' | 'loaders' | 'controls'
  >('themes');
  const [previewingFontId, setPreviewingFontId] = useState<FontStyleId | null>(null);
  const [previewToggleStates, setPreviewToggleStates] = useState<Record<string, boolean>>({
    preferences_switch: true,
    lock_unlock: true,
    neon: true,
    day_night: true,
    neumorphic: true,
    on_off: true,
    check_cross: true,
  });

  useEffect(() => {
    setDraft(normalizeUiExperienceConfig(uiConfig));
  }, [uiConfig]);

  const orderedThemes = draft.themeOrder
    .map((id) => getThemeDefinition(id))
    .filter((t, i, arr) => arr.findIndex((x) => x.id === t.id) === i);

  const draftEnabledFonts: FontStyleId[] =
    draft.enabledFonts && draft.enabledFonts.length > 0 ? draft.enabledFonts : ['inter'];
  const draftFontOrder: FontStyleId[] =
    draft.fontOrder && draft.fontOrder.length > 0 ? draft.fontOrder : ALL_FONT_IDS;
  const draftDefaultFont: FontStyleId = draft.defaultFont || draftEnabledFonts[0] || 'inter';
  const draftFontMode: UiRotationMode = draft.fontRotationMode || 'manual';
  const draftFontInterval: UiRotationInterval = draft.fontRotationInterval || 'daily';

  const orderedFonts = draftFontOrder
    .map((id) => getFontDefinition(id))
    .filter((f, i, arr) => arr.findIndex((x) => x.id === f.id) === i);

  const toggleFontEnabled = (id: FontStyleId) => {
    setDraft((prev) => {
      const currentEnabled =
        prev.enabledFonts && prev.enabledFonts.length > 0 ? prev.enabledFonts : [...ALL_FONT_IDS];
      const exists = currentEnabled.includes(id);
      if (exists && currentEnabled.length <= 1) {
        onToast('Minimal harus ada 1 jenis font yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? currentEnabled.filter((x) => x !== id)
        : [...currentEnabled, id];
      const nextDefault =
        prev.defaultFont && nextEnabled.includes(prev.defaultFont)
          ? prev.defaultFont
          : nextEnabled[0];
      return {
        ...prev,
        enabledFonts: nextEnabled,
        defaultFont: nextDefault,
      };
    });
  };

  const moveFontOrder = (id: FontStyleId, delta: -1 | 1) => {
    setDraft((prev) => {
      const list = [...(prev.fontOrder && prev.fontOrder.length > 0 ? prev.fontOrder : ALL_FONT_IDS)];
      const idx = list.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, fontOrder: list };
    });
  };

  const toggleThemeEnabled = (id: ThemeId) => {
    setDraft((prev) => {
      const exists = prev.enabledThemes.includes(id);
      if (exists && prev.enabledThemes.length <= 1) {
        onToast('Minimal harus ada 1 tema yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledThemes.filter((x) => x !== id)
        : [...prev.enabledThemes, id];
      const nextDefault = nextEnabled.includes(prev.defaultTheme)
        ? prev.defaultTheme
        : nextEnabled[0];
      return {
        ...prev,
        enabledThemes: nextEnabled,
        defaultTheme: nextDefault,
      };
    });
  };

  const moveThemeOrder = (id: ThemeId, delta: -1 | 1) => {
    setDraft((prev) => {
      const list = [...prev.themeOrder];
      const idx = list.indexOf(id);
      if (idx === -1) return prev;
      const target = idx + delta;
      if (target < 0 || target >= list.length) return prev;
      [list[idx], list[target]] = [list[target], list[idx]];
      return { ...prev, themeOrder: list };
    });
  };

  const toggleSidebarEnabled = (id: SidebarStyleId) => {
    setDraft((prev) => {
      const exists = prev.enabledSidebars.includes(id);
      if (exists && prev.enabledSidebars.length <= 1) {
        onToast('Minimal harus ada 1 gaya sidebar yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledSidebars.filter((x) => x !== id)
        : [...prev.enabledSidebars, id];
      return {
        ...prev,
        enabledSidebars: nextEnabled,
        activeSidebar: nextEnabled.includes(prev.activeSidebar)
          ? prev.activeSidebar
          : nextEnabled[0],
      };
    });
  };

  const toggleLoaderEnabled = (id: LoaderStyleId) => {
    setDraft((prev) => {
      const exists = prev.enabledLoaders.includes(id);
      if (exists && prev.enabledLoaders.length <= 1) {
        onToast('Minimal harus ada 1 gaya loading yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledLoaders.filter((x) => x !== id)
        : [...prev.enabledLoaders, id];
      return {
        ...prev,
        enabledLoaders: nextEnabled,
        defaultLoader: nextEnabled.includes(prev.defaultLoader)
          ? prev.defaultLoader
          : nextEnabled[0],
      };
    });
  };

  const toggleButtonStyleEnabled = (id: ButtonStyleId) => {
    setDraft((prev) => {
      const exists = prev.enabledButtonStyles.includes(id);
      if (exists && prev.enabledButtonStyles.length <= 1) {
        onToast('Minimal harus ada 1 gaya tombol yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledButtonStyles.filter((x) => x !== id)
        : [...prev.enabledButtonStyles, id];
      return {
        ...prev,
        enabledButtonStyles: nextEnabled,
        defaultButtonStyle: nextEnabled.includes(prev.defaultButtonStyle)
          ? prev.defaultButtonStyle
          : nextEnabled[0],
      };
    });
  };

  const toggleToggleStyleEnabled = (id: ToggleStyleId) => {
    setDraft((prev) => {
      const exists = prev.enabledToggleStyles.includes(id);
      if (exists && prev.enabledToggleStyles.length <= 1) {
        onToast('Minimal harus ada 1 gaya toggle yang aktif.');
        return prev;
      }
      const nextEnabled = exists
        ? prev.enabledToggleStyles.filter((x) => x !== id)
        : [...prev.enabledToggleStyles, id];
      return {
        ...prev,
        enabledToggleStyles: nextEnabled,
        defaultToggleStyle: nextEnabled.includes(prev.defaultToggleStyle)
          ? prev.defaultToggleStyle
          : nextEnabled[0],
      };
    });
  };

  const handleSave = async () => {
    setSaveState('saving');
    const normalized = normalizeUiExperienceConfig(draft);
    const ok = await onSaveUiConfig(normalized);
    if (ok) {
      setSaveState('saved');
      setPreviewingFontId(null);
      if (onPreviewFont) onPreviewFont(null);
      onToast('Pengaturan Tema, Font, Sidebar, Loading & Tombol tersimpan permanen.');
      window.setTimeout(() => setSaveState('idle'), 1800);
    } else {
      setSaveState('idle');
    }
  };

  const handleResetDefaults = () => {
    setDraft({ ...DEFAULT_UI_EXPERIENCE_CONFIG });
    setPreviewingFontId(null);
    if (onPreviewFont) onPreviewFont(null);
    onToast('Draft dikembalikan ke standar awal. Klik Simpan untuk menerapkan.');
  };

  return (
    <div className="space-y-4">
      {/* Top Action & Sub-Navigation Card */}
      <div className="surface-card p-4 sm:p-5 space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-3">
          <div className="min-w-0">
            <h2 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
              Pusat Kontrol Tema, Font, Sidebar, Loading &amp; Efek Interaktif
            </h2>
            <p className="text-xs mt-0.5" style={{ color: 'var(--text-muted)' }}>
              Pengaturan tampilan berlaku otomatis untuk seluruh pengguna setelah disimpan.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={handleResetDefaults}
              className="btn-secondary text-xs py-2 px-3"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset Default
            </button>
            <SaveButton
              type="button"
              state={saveState}
              onClick={handleSave}
              label="Simpan Pengaturan Tampilan"
              savingLabel="Menyimpan..."
              savedLabel="Tersimpan!"
            />
          </div>
        </div>

        {/* Sub-tab switcher */}
        <div
          className="flex flex-wrap items-center gap-1 p-1 rounded-xl border"
          style={{
            backgroundColor: 'var(--bg-surface-muted)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          {[
            { id: 'themes' as const, label: `Tema (${draft.enabledThemes.length}/${THEME_CATALOG.length})`, icon: Palette },
            { id: 'fonts' as const, label: `Font & Angka (${draftEnabledFonts.length}/${FONT_CATALOG.length})`, icon: Type },
            { id: 'sidebar' as const, label: `Sidebar (${draft.enabledSidebars.length}/${SIDEBAR_CATALOG.length})`, icon: LayoutPanelLeft },
            { id: 'loaders' as const, label: `Animasi Loading (${draft.enabledLoaders.length}/${LOADER_CATALOG.length})`, icon: Sparkles },
            { id: 'controls' as const, label: `Tombol & Toggle (${draft.enabledButtonStyles.length}/${draft.enabledToggleStyles.length})`, icon: ToggleRight },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = subSection === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setSubSection(tab.id)}
                className="inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap transition-all"
                style={{
                  backgroundColor: active ? 'var(--bg-surface)' : 'transparent',
                  color: active ? 'var(--accent-primary)' : 'var(--text-secondary)',
                }}
              >
                <Icon className="h-3.5 w-3.5 shrink-0" />
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* =====================================================================
          SUB-SECTION 1B: FONT & KEJELASAN ANGKA (0, 6, 8) + PENJADWALAN OTOMATIS
         ===================================================================== */}
      {subSection === 'fonts' && (
        <div className="space-y-4">
          <div className="surface-card p-4 sm:p-5 space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Mode Pengaturan Font Global
                </label>
                <select
                  value={draftFontMode}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      fontRotationMode: e.target.value as UiRotationMode,
                    }))
                  }
                  className="input-field text-xs"
                >
                  <option value="manual">Tetapkan 1 Jenis Font Saja</option>
                  <option value="scheduled_ordered">Terjadwal Berurutan (Sesuai Urutan)</option>
                  <option value="scheduled_random">Terjadwal Acak Otomatis</option>
                </select>
              </div>

              {draftFontMode === 'manual' ? (
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Font Utama Global (Semua Pengguna)
                  </label>
                  <select
                    value={draftDefaultFont}
                    onChange={(e) => {
                      const nextId = e.target.value as FontStyleId;
                      setDraft((p) => ({ ...p, defaultFont: nextId }));
                      if (onPreviewFont) {
                        onPreviewFont(nextId);
                        setPreviewingFontId(nextId);
                      }
                    }}
                    className="input-field text-xs"
                  >
                    {draftEnabledFonts.map((id) => {
                      const def = getFontDefinition(id);
                      return (
                        <option key={id} value={id}>
                          {def.name}
                        </option>
                      );
                    })}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                    Interval Pergantian Font Otomatis
                  </label>
                  <select
                    value={draftFontInterval}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        fontRotationInterval: e.target.value as UiRotationInterval,
                      }))
                    }
                    className="input-field text-xs"
                  >
                    {INTERVAL_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>
              )}

              <div
                className="rounded-xl p-3 border flex flex-col justify-center"
                style={{
                  backgroundColor: 'var(--bg-surface-muted)',
                  borderColor: 'var(--border-subtle)',
                }}
              >
                <div className="text-[11px] font-bold" style={{ color: 'var(--text-primary)' }}>
                  Standar Kejelasan Angka 0, 6 &amp; 8
                </div>
                <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                  Nomor rekening &amp; kode kini memakai huruf presisi{' '}
                  <span className="font-mono-code font-bold" style={{ color: 'var(--text-primary)' }}>
                    0104000852 • 0680
                  </span>{' '}
                  agar angka 0, 6, dan 8 tegas dibedakan.
                </p>
              </div>
            </div>

            {previewingFontId && (
              <div
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl px-3.5 py-2.5 border text-xs"
                style={{
                  backgroundColor: 'var(--accent-soft)',
                  borderColor: 'var(--accent-primary)',
                  color: 'var(--text-primary)',
                }}
              >
                <span>
                  Sedang pratinjau langsung:{' '}
                  <strong>{getFontDefinition(previewingFontId).name}</strong>. Klik{' '}
                  <strong>Simpan Pengaturan Tampilan</strong> untuk menetapkan permanen.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewingFontId(null);
                    if (onPreviewFont) onPreviewFont(null);
                  }}
                  className="btn-secondary !min-h-0 py-1 px-2.5 text-[11px]"
                >
                  Hentikan Pratinjau
                </button>
              </div>
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            {orderedFonts.map((f, index) => {
              const enabled = draftEnabledFonts.includes(f.id);
              const isDefault = draftDefaultFont === f.id;
              const isPreviewing = previewingFontId === f.id;

              return (
                <div
                  key={f.id}
                  className="surface-card p-4 flex flex-col justify-between gap-3 transition-all"
                  style={{
                    opacity: enabled ? 1 : 0.62,
                    borderColor: isPreviewing || isDefault ? 'var(--accent-primary)' : undefined,
                  }}
                >
                  <div className="space-y-3">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span
                            className="inline-flex h-5 w-5 items-center justify-center rounded-md text-[10px] font-extrabold shrink-0"
                            style={{
                              backgroundColor: 'var(--bg-surface-muted)',
                              color: 'var(--text-secondary)',
                            }}
                          >
                            {index + 1}
                          </span>
                          <h3 className="text-sm font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                            {f.name}
                          </h3>
                          <span
                            className="rounded-md px-1.5 py-0.5 text-[10px] font-bold"
                            style={{
                              backgroundColor: isDefault ? 'var(--accent-primary)' : 'var(--bg-surface-muted)',
                              color: isDefault ? 'var(--accent-on-primary)' : 'var(--text-secondary)',
                            }}
                          >
                            {isDefault ? 'Utama' : f.badge}
                          </span>
                        </div>
                        <p className="text-[11px] mt-1 leading-relaxed" style={{ color: 'var(--text-muted)' }}>
                          {f.tagline}
                        </p>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => moveFontOrder(f.id, -1)}
                          disabled={index === 0}
                          className="btn-secondary !min-h-0 h-7 w-7 !p-0 disabled:opacity-30"
                          title="Naikkan urutan"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveFontOrder(f.id, 1)}
                          disabled={index === orderedFonts.length - 1}
                          className="btn-secondary !min-h-0 h-7 w-7 !p-0 disabled:opacity-30"
                          title="Turunkan urutan"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>

                    {/* Live Font & Digit Clarity Preview Card */}
                    <div
                      className="rounded-xl p-3.5 border space-y-2.5"
                      style={{
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        fontFamily: f.cssFamily,
                        fontFeatureSettings: f.featureSettings,
                        fontVariantNumeric: 'tabular-nums lining-nums',
                      }}
                    >
                      <div>
                        <div className="text-sm font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                          Rekap Kafalah &amp; Kinerja DPW / DPD
                        </div>
                        <div className="text-xs mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                          Ustadz Abdullah • Sulawesi Selatan — Laporan bulan Oktober 2026 diverifikasi.
                        </div>
                      </div>

                      <div
                        className="rounded-lg px-3 py-2 border flex flex-wrap items-center justify-between gap-2"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                        }}
                      >
                        <div>
                          <div className="text-[10px] font-semibold uppercase tracking-wide" style={{ color: 'var(--text-muted)' }}>
                            Uji Angka 0 • 6 • 8
                          </div>
                          <div className="text-base font-extrabold tracking-wider" style={{ color: 'var(--text-primary)' }}>
                            0123456789
                          </div>
                        </div>
                        <div className="text-right">
                          <div className="text-xs font-bold" style={{ color: 'var(--accent-primary)' }}>
                            Rp 1.608.860
                          </div>
                          <div className="text-[11px] font-semibold" style={{ color: 'var(--text-secondary)' }}>
                            0680 • 8608 • 6086
                          </div>
                        </div>
                      </div>

                      <p className="text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {f.digitNote}
                      </p>
                    </div>
                  </div>

                  <div
                    className="flex flex-wrap items-center justify-between gap-2 pt-2.5 border-t"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <label className="inline-flex items-center gap-2 text-xs font-semibold cursor-pointer">
                      <input
                        type="checkbox"
                        checked={enabled}
                        onChange={() => toggleFontEnabled(f.id)}
                        className="h-4 w-4 rounded accent-emerald-600 cursor-pointer"
                      />
                      <span style={{ color: enabled ? 'var(--text-primary)' : 'var(--text-muted)' }}>
                        {enabled ? 'Aktif di Daftar' : 'Nonaktif'}
                      </span>
                    </label>

                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => {
                          setPreviewingFontId(f.id);
                          if (onPreviewFont) onPreviewFont(f.id);
                          onToast(`Pratinjau font "${f.name}" diterapkan sementara di layar Anda.`);
                        }}
                        className="btn-secondary !min-h-0 py-1.5 px-2.5 text-[11px]"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        <span>Pratinjau</span>
                      </button>
                      <button
                        type="button"
                        disabled={!enabled || isDefault}
                        onClick={() => {
                          setDraft((p) => ({
                            ...p,
                            defaultFont: f.id,
                            fontRotationMode: 'manual',
                          }));
                          setPreviewingFontId(f.id);
                          if (onPreviewFont) onPreviewFont(f.id);
                          onToast(`"${f.name}" dipilih sebagai font utama. Klik Simpan Pengaturan Tampilan.`);
                        }}
                        className="btn-primary !min-h-0 py-1.5 px-2.5 text-[11px] disabled:opacity-45"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isDefault ? 'Utama' : 'Jadikan Utama'}</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-SECTION 1: TEMA MULTI-GAYA, PALET WARNA & ROTASI GLOBAL
         ===================================================================== */}
      {subSection === 'themes' && (
        <div className="space-y-4">
          <div className="surface-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Mode Pergantian Tema Global
              </label>
              <select
                value={draft.themeRotationMode}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, themeRotationMode: e.target.value as UiRotationMode }))
                }
                className="input-field text-xs"
              >
                {ROTATION_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {draft.themeRotationMode === 'manual' ? (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Tema Global Utama (Semua Role)
                </label>
                <select
                  value={draft.defaultTheme}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, defaultTheme: e.target.value as ThemeId }))
                  }
                  className="input-field text-xs"
                >
                  {draft.enabledThemes.map((id) => {
                    const def = getThemeDefinition(id);
                    return (
                      <option key={id} value={id}>
                        {def.name} ({def.category})
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Interval Pergantian Otomatis
                </label>
                <select
                  value={draft.themeRotationInterval}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      themeRotationInterval: e.target.value as UiRotationInterval,
                    }))
                  }
                  className="input-field text-xs"
                >
                  {INTERVAL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Acak Warna Palet Tiap Tema
              </label>
              <div className="flex items-center gap-1.5">
                <select
                  value={draft.paletteRotationMode || 'random_with_theme'}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      paletteRotationMode: e.target.value as NonNullable<
                        UiExperienceConfig['paletteRotationMode']
                      >,
                    }))
                  }
                  className="input-field text-xs flex-1 min-w-0"
                >
                  <option value="random_with_theme">Acak Warna Saat Tema Berganti</option>
                  <option value="scheduled_random">Acak Warna Berkala Otomatis</option>
                  <option value="fixed">Tetap (Sesuai Default Tiap Tema)</option>
                </select>
                <button
                  type="button"
                  onClick={() => {
                    const nextPalettes: Record<string, string> = {};
                    THEME_CATALOG.forEach((t) => {
                      nextPalettes[t.id] = pickRandomPaletteForTheme(
                        t.id,
                        draft.defaultPaletteByTheme[t.id]
                      );
                    });
                    setDraft((p) => ({ ...p, defaultPaletteByTheme: nextPalettes }));
                    if (onPreviewTheme) {
                      onPreviewTheme(draft.defaultTheme, nextPalettes[draft.defaultTheme]);
                    }
                    onToast('Warna palet seluruh tema diacak! Klik Simpan untuk menerapkan ke semua pengguna.');
                  }}
                  className="btn-secondary !min-h-0 h-9 px-2.5 text-xs shrink-0 whitespace-nowrap"
                  title="Acak warna default untuk setiap tema sekarang"
                >
                  <Shuffle className="h-3.5 w-3.5" />
                  <span>Acak</span>
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-3">
            {orderedThemes.map((t, index) => {
              const enabled = draft.enabledThemes.includes(t.id);
              const isDefault = draft.defaultTheme === t.id;
              const selectedPalId = draft.defaultPaletteByTheme[t.id] || t.palettes[0].id;

              return (
                <div
                  key={t.id}
                  className="surface-card p-4 flex flex-col gap-3 min-w-0"
                  style={{
                    opacity: enabled ? 1 : 0.62,
                    borderColor: isDefault && enabled ? 'var(--accent-primary)' : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <span
                          className="text-xs font-extrabold truncate"
                          style={{ color: 'var(--text-primary)' }}
                        >
                          {index + 1}. {t.name}
                        </span>
                        <span
                          className="text-[10px] font-bold px-1.5 py-0.5 rounded-md"
                          style={{
                            backgroundColor: 'var(--bg-surface-muted)',
                            color: 'var(--accent-primary)',
                          }}
                        >
                          {t.category}
                        </span>
                      </div>
                      <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {t.tagline}
                      </p>
                    </div>
                    <SmartToggle
                      checked={enabled}
                      onChange={() => toggleThemeEnabled(t.id)}
                      size="sm"
                      ariaLabel={`Aktifkan tema ${t.name}`}
                    />
                  </div>

                  {/* Pilihan Palet Default per Tema */}
                  <div className="space-y-1.5">
                    <div className="text-[10px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-muted)' }}>
                      Palet Warna Bawaan
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {t.palettes.map((pal) => {
                        const activePal = selectedPalId === pal.id;
                        return (
                          <button
                            key={pal.id}
                            type="button"
                            onClick={() =>
                              setDraft((p) => ({
                                ...p,
                                defaultPaletteByTheme: {
                                  ...p.defaultPaletteByTheme,
                                  [t.id]: pal.id,
                                },
                              }))
                            }
                            className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[10px] font-semibold cursor-pointer transition-all"
                            style={{
                              borderColor: activePal ? 'var(--accent-primary)' : 'var(--border-subtle)',
                              backgroundColor: activePal ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                              color: 'var(--text-primary)',
                            }}
                          >
                            {pal.swatches.map((hex) => (
                              <span
                                key={hex}
                                className="h-2.5 w-2.5 rounded-full border border-black/15"
                                style={{ backgroundColor: hex }}
                              />
                            ))}
                            <span className="ml-0.5">{pal.name}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>

                  {/* Urutan & Pratinjau */}
                  <div
                    className="pt-2.5 border-t flex items-center justify-between gap-2"
                    style={{ borderColor: 'var(--border-subtle)' }}
                  >
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={index === 0}
                        onClick={() => moveThemeOrder(t.id, -1)}
                        className="h-7 w-7 rounded-lg border inline-flex items-center justify-center cursor-pointer disabled:opacity-35"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-primary)',
                        }}
                        title="Geser urutan ke atas"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={index === orderedThemes.length - 1}
                        onClick={() => moveThemeOrder(t.id, 1)}
                        className="h-7 w-7 rounded-lg border inline-flex items-center justify-center cursor-pointer disabled:opacity-35"
                        style={{
                          borderColor: 'var(--border-subtle)',
                          backgroundColor: 'var(--bg-surface-muted)',
                          color: 'var(--text-primary)',
                        }}
                        title="Geser urutan ke bawah"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {enabled && onPreviewTheme && (
                        <button
                          type="button"
                          onClick={() => onPreviewTheme(t.id, selectedPalId)}
                          className="btn-secondary text-[11px] py-1 px-2.5"
                        >
                          <Eye className="h-3 w-3" />
                          Pratinjau
                        </button>
                      )}
                      {enabled && (
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, defaultTheme: t.id }))}
                          className={`text-[11px] py-1 px-2.5 rounded-lg font-semibold cursor-pointer ${
                            isDefault ? 'btn-primary' : 'btn-secondary'
                          }`}
                        >
                          {isDefault ? (
                            <>
                              <Check className="h-3 w-3" />
                              Utama
                            </>
                          ) : (
                            'Jadikan Utama'
                          )}
                        </button>
                      )}
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-SECTION 2: NAVIGASI SIDEBAR (KHUSUS SUPER ADMIN)
         ===================================================================== */}
      {subSection === 'sidebar' && (
        <div className="space-y-4">
          <div className="surface-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Mode Gaya Sidebar (Khusus Super Admin)
              </label>
              <select
                value={draft.sidebarRotationMode}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, sidebarRotationMode: e.target.value as UiRotationMode }))
                }
                className="input-field text-xs"
              >
                {ROTATION_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {draft.sidebarRotationMode === 'manual' ? (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Gaya Sidebar Aktif
                </label>
                <select
                  value={draft.activeSidebar}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, activeSidebar: e.target.value as SidebarStyleId }))
                  }
                  className="input-field text-xs"
                >
                  {draft.enabledSidebars.map((id) => {
                    const def = SIDEBAR_CATALOG.find((s) => s.id === id);
                    return (
                      <option key={id} value={id}>
                        {def?.name || id}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Interval Pergantian Sidebar
                </label>
                <select
                  value={draft.sidebarRotationInterval}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      sidebarRotationInterval: e.target.value as UiRotationInterval,
                    }))
                  }
                  className="input-field text-xs"
                >
                  {INTERVAL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div
              className="rounded-xl border px-3 py-2.5 flex items-center text-[11px] leading-snug"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
                color: 'var(--text-secondary)',
              }}
            >
              Gaya navigasi kiri hanya dapat diatur oleh Super Admin dan berlaku seragam untuk seluruh role.
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {SIDEBAR_CATALOG.map((sb) => {
              const enabled = draft.enabledSidebars.includes(sb.id);
              const isSelected = draft.activeSidebar === sb.id;
              return (
                <div
                  key={sb.id}
                  className="surface-card p-4 flex flex-col justify-between gap-3"
                  style={{
                    opacity: enabled ? 1 : 0.62,
                    borderColor: isSelected && enabled ? 'var(--accent-primary)' : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs sm:text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                        {sb.name}
                      </div>
                      <p className="text-[11px] mt-1 leading-snug" style={{ color: 'var(--text-muted)' }}>
                        {sb.subtitle}
                      </p>
                    </div>
                    <SmartToggle
                      checked={enabled}
                      onChange={() => toggleSidebarEnabled(sb.id)}
                      size="sm"
                      ariaLabel={`Aktifkan sidebar ${sb.name}`}
                    />
                  </div>
                  {enabled && (
                    <button
                      type="button"
                      onClick={() => setDraft((p) => ({ ...p, activeSidebar: sb.id }))}
                      className={`text-xs py-1.5 px-3 ${isSelected ? 'btn-primary' : 'btn-secondary'}`}
                    >
                      {isSelected ? (
                        <>
                          <Check className="h-3.5 w-3.5" />
                          Dipakai Sekarang
                        </>
                      ) : (
                        'Pilih Gaya Ini'
                      )}
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-SECTION 3: LOADING & EFEK AI (20 VARIASI + LIVE PREVIEW)
         ===================================================================== */}
      {subSection === 'loaders' && (
        <div className="space-y-4">
          <div className="surface-card p-4 sm:p-5 grid grid-cols-1 md:grid-cols-3 gap-3">
            <div>
              <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                Mode Variasi Loading
              </label>
              <select
                value={draft.loaderMode}
                onChange={(e) =>
                  setDraft((p) => ({ ...p, loaderMode: e.target.value as UiEffectMode }))
                }
                className="input-field text-xs"
              >
                {EFFECT_MODE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>

            {draft.loaderMode === 'fixed' ? (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Jenis Loading Utama
                </label>
                <select
                  value={draft.defaultLoader}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, defaultLoader: e.target.value as LoaderStyleId }))
                  }
                  className="input-field text-xs"
                >
                  {draft.enabledLoaders.map((id) => {
                    const def = LOADER_CATALOG.find((l) => l.id === id);
                    return (
                      <option key={id} value={id}>
                        {def?.name || id}
                      </option>
                    );
                  })}
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-[11px] font-bold mb-1" style={{ color: 'var(--text-secondary)' }}>
                  Interval Pengacakan
                </label>
                <select
                  value={draft.loaderInterval}
                  onChange={(e) =>
                    setDraft((p) => ({
                      ...p,
                      loaderInterval: e.target.value as UiRotationInterval,
                    }))
                  }
                  className="input-field text-xs"
                >
                  {INTERVAL_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
            )}

            <div className="flex items-end gap-2">
              <button
                type="button"
                onClick={() =>
                  setDraft((p) => ({ ...p, enabledLoaders: LOADER_CATALOG.map((l) => l.id) }))
                }
                className="btn-secondary text-xs py-2 px-3 flex-1"
              >
                Aktifkan Semua
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {LOADER_CATALOG.map((ld) => {
              const enabled = draft.enabledLoaders.includes(ld.id);
              const isDefault = draft.defaultLoader === ld.id;
              return (
                <div
                  key={ld.id}
                  className="surface-card p-3.5 flex flex-col gap-3 min-w-0"
                  style={{
                    opacity: enabled ? 1 : 0.55,
                    borderColor: isDefault && enabled ? 'var(--accent-primary)' : undefined,
                  }}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-xs font-extrabold truncate" style={{ color: 'var(--text-primary)' }}>
                        {ld.name}
                      </div>
                      <div className="text-[10px]" style={{ color: 'var(--text-muted)' }}>
                        {ld.category}
                      </div>
                    </div>
                    <SmartToggle
                      checked={enabled}
                      onChange={() => toggleLoaderEnabled(ld.id)}
                      size="sm"
                      ariaLabel={`Aktifkan loading ${ld.name}`}
                    />
                  </div>
                  <div
                    className="h-16 rounded-xl border flex items-center justify-center px-2 overflow-hidden"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <SmartLoader variant={ld.id} size="sm" />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* =====================================================================
          SUB-SECTION 4: EFEK TOMBOL & GAYA TOGGLE (KOMBINASI & ACAK)
         ===================================================================== */}
      {subSection === 'controls' && (
        <div className="space-y-4">
          {/* EFEK TOMBOL */}
          <div className="surface-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <MousePointerClick className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Efek Interaksi Tombol
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Dapat dipakai tetap, dipadukan acak antar menu, atau berganti secara berkala.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draft.buttonMode}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, buttonMode: e.target.value as UiEffectMode }))
                  }
                  className="input-field text-xs w-auto"
                >
                  {EFFECT_MODE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {draft.buttonMode !== 'fixed' && (
                  <select
                    value={draft.buttonInterval}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        buttonInterval: e.target.value as UiRotationInterval,
                      }))
                    }
                    className="input-field text-xs w-auto"
                  >
                    {INTERVAL_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {BUTTON_STYLE_CATALOG.map((bs) => {
                const enabled = draft.enabledButtonStyles.includes(bs.id);
                const isDef = draft.defaultButtonStyle === bs.id;
                return (
                  <div
                    key={bs.id}
                    className="rounded-xl border p-3.5 flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: isDef && enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      opacity: enabled ? 1 : 0.58,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {bs.name}
                        </div>
                        <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {bs.subtitle}
                        </p>
                      </div>
                      <SmartToggle
                        checked={enabled}
                        onChange={() => toggleButtonStyleEnabled(bs.id)}
                        size="sm"
                        ariaLabel={`Aktifkan efek tombol ${bs.name}`}
                      />
                    </div>
                    {enabled && (
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, defaultButtonStyle: bs.id }))}
                        className={`text-xs py-1.5 px-3 ${isDef ? 'btn-primary' : 'btn-secondary'}`}
                      >
                        {isDef ? 'Gaya Utama Aktif' : 'Jadikan Gaya Utama'}
                      </button>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          {/* GAYA TOGGLE */}
          <div className="surface-card p-4 sm:p-5 space-y-4">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div className="flex items-center gap-2">
                <ToggleRight className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <div>
                  <h3 className="text-sm font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Tampilan &amp; Gaya Toggle
                  </h3>
                  <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    Klik setiap toggle di bawah untuk mencoba animasinya secara langsung.
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <select
                  value={draft.toggleMode}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, toggleMode: e.target.value as UiEffectMode }))
                  }
                  className="input-field text-xs w-auto"
                >
                  {EFFECT_MODE_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
                {draft.toggleMode !== 'fixed' && (
                  <select
                    value={draft.toggleInterval}
                    onChange={(e) =>
                      setDraft((p) => ({
                        ...p,
                        toggleInterval: e.target.value as UiRotationInterval,
                      }))
                    }
                    className="input-field text-xs w-auto"
                  >
                    {INTERVAL_OPTIONS.map((o) => (
                      <option key={o.value} value={o.value}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
              {TOGGLE_STYLE_CATALOG.map((tg) => {
                const enabled = draft.enabledToggleStyles.includes(tg.id);
                const isDef = draft.defaultToggleStyle === tg.id;
                const demoChecked = previewToggleStates[tg.id] ?? true;
                return (
                  <div
                    key={tg.id}
                    className="rounded-xl border p-3.5 flex flex-col justify-between gap-3"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: isDef && enabled ? 'var(--accent-primary)' : 'var(--border-subtle)',
                      opacity: enabled ? 1 : 0.58,
                    }}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-extrabold" style={{ color: 'var(--text-primary)' }}>
                          {tg.name}
                        </div>
                        <p className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                          {tg.subtitle}
                        </p>
                      </div>
                      <SmartToggle
                        checked={enabled}
                        onChange={() => toggleToggleStyleEnabled(tg.id)}
                        size="sm"
                        ariaLabel={`Aktifkan gaya toggle ${tg.name}`}
                      />
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <SmartToggle
                        variant={tg.id}
                        checked={demoChecked}
                        onChange={(next) =>
                          setPreviewToggleStates((prev) => ({ ...prev, [tg.id]: next }))
                        }
                        label={demoChecked ? 'Aktif' : 'Mati'}
                      />
                      {enabled && (
                        <button
                          type="button"
                          onClick={() => setDraft((p) => ({ ...p, defaultToggleStyle: tg.id }))}
                          className={`text-[11px] py-1 px-2.5 ${isDef ? 'btn-primary' : 'btn-secondary'}`}
                        >
                          {isDef ? 'Utama' : 'Pilih'}
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
