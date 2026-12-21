import { useCallback, useEffect, useMemo, useState } from 'react';
import type {
  ButtonStyleId,
  ColorMode,
  FontStyleId,
  SidebarStyleId,
  ThemeId,
  ToggleStyleId,
  UiExperienceConfig,
} from '../types/sapadai';
import {
  applyFontVariablesToRoot,
  applyPaletteVariablesToRoot,
  DEFAULT_UI_EXPERIENCE_CONFIG,
  loadUserThemeOverride,
  resolveEffectiveButtonStyle,
  resolveEffectiveFont,
  resolveEffectiveSidebar,
  resolveEffectiveThemeAndPalette,
  resolveEffectiveToggleStyle,
  saveUserThemeOverride,
  setLiveActiveMenuKey,
  setLiveUiExperienceConfig,
  THEME_CATALOG,
} from '../utils/uiExperience';

const MODE_KEY = 'sapadai_mode';

export const THEME_OPTIONS = THEME_CATALOG.map((t) => ({
  id: t.id,
  name: t.name,
  subtitle: t.tagline,
  swatches: t.palettes[0].swatches,
}));

export function useTheme(
  uiConfig: UiExperienceConfig = DEFAULT_UI_EXPERIENCE_CONFIG,
  activeMenuKey = 'dashboard'
) {
  const [userOverride, setUserOverride] = useState<{
    theme: ThemeId | null;
    palette: string | null;
  }>(() => loadUserThemeOverride());

  const [fontPreviewOverride, setFontPreviewOverride] = useState<FontStyleId | null>(null);

  const [mode, setMode] = useState<ColorMode>(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY) as ColorMode | null;
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  // Periodic tick (every 60s) so scheduled hourly/daily/weekly theme/font/sidebar/effect rotations take effect live
  const [scheduleTick, setScheduleTick] = useState(() => Math.floor(Date.now() / 60000));
  useEffect(() => {
    const id = window.setInterval(() => {
      setScheduleTick(Math.floor(Date.now() / 60000));
    }, 60000);
    return () => window.clearInterval(id);
  }, []);

  // Keep module-level globals synced so SmartLoader & SmartToggle obey Super Admin config automatically
  useEffect(() => {
    setLiveUiExperienceConfig(uiConfig);
  }, [uiConfig]);

  useEffect(() => {
    setLiveActiveMenuKey(activeMenuKey);
  }, [activeMenuKey]);

  // Clear temporary font preview when Super Admin saves a new UI config
  useEffect(() => {
    setFontPreviewOverride(null);
  }, [uiConfig.defaultFont, uiConfig.fontRotationMode, uiConfig.fontRotationInterval, uiConfig.updatedAt]);

  const nowMs = useMemo(() => scheduleTick * 60000, [scheduleTick]);

  const resolvedThemeInfo = useMemo(
    () =>
      resolveEffectiveThemeAndPalette(
        uiConfig,
        userOverride.theme,
        userOverride.palette,
        nowMs
      ),
    [uiConfig, userOverride.theme, userOverride.palette, nowMs]
  );

  const systemFont: FontStyleId = useMemo(
    () => resolveEffectiveFont(uiConfig, nowMs),
    [uiConfig, nowMs]
  );

  const activeFont: FontStyleId = fontPreviewOverride || systemFont;

  const activeSidebar: SidebarStyleId = useMemo(
    () => resolveEffectiveSidebar(uiConfig, nowMs),
    [uiConfig, nowMs]
  );

  const activeButtonStyle: ButtonStyleId = useMemo(
    () => resolveEffectiveButtonStyle(uiConfig, activeMenuKey, nowMs),
    [uiConfig, activeMenuKey, nowMs]
  );

  const activeToggleStyle: ToggleStyleId = useMemo(
    () => resolveEffectiveToggleStyle(uiConfig, activeMenuKey, '', nowMs),
    [uiConfig, activeMenuKey, nowMs]
  );

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', resolvedThemeInfo.theme);
    root.setAttribute('data-palette', resolvedThemeInfo.paletteId);
    root.setAttribute('data-btn-style', activeButtonStyle);
    root.setAttribute('data-toggle-style', activeToggleStyle);

    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }

    applyPaletteVariablesToRoot(resolvedThemeInfo.theme, resolvedThemeInfo.paletteId, mode);
    applyFontVariablesToRoot(activeFont);

    try {
      localStorage.setItem('sapadai_theme', resolvedThemeInfo.theme);
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore
    }
  }, [
    resolvedThemeInfo.theme,
    resolvedThemeInfo.paletteId,
    activeFont,
    activeButtonStyle,
    activeToggleStyle,
    mode,
  ]);

  const setTheme = useCallback(
    (nextTheme: ThemeId, nextPaletteId?: string) => {
      if (!uiConfig.enabledThemes.includes(nextTheme)) return;
      const paletteToUse = nextPaletteId || uiConfig.defaultPaletteByTheme[nextTheme] || null;
      saveUserThemeOverride(nextTheme, paletteToUse);
      setUserOverride({ theme: nextTheme, palette: paletteToUse });
    },
    [uiConfig.enabledThemes, uiConfig.defaultPaletteByTheme]
  );

  const setPalette = useCallback(
    (nextPaletteId: string) => {
      const targetTheme = resolvedThemeInfo.theme;
      saveUserThemeOverride(targetTheme, nextPaletteId);
      setUserOverride({ theme: targetTheme, palette: nextPaletteId });
    },
    [resolvedThemeInfo.theme]
  );

  const clearUserThemeOverride = useCallback(() => {
    saveUserThemeOverride(null, null);
    setUserOverride({ theme: null, palette: null });
  }, []);

  const previewFont = useCallback((nextFont: FontStyleId | null) => {
    setFontPreviewOverride(nextFont);
  }, []);

  const toggleMode = useCallback(
    () => setMode((prev) => (prev === 'light' ? 'dark' : 'light')),
    []
  );

  return {
    theme: resolvedThemeInfo.theme,
    paletteId: resolvedThemeInfo.paletteId,
    isUserOverride: resolvedThemeInfo.isUserOverride,
    systemTheme: resolvedThemeInfo.systemTheme,
    setTheme,
    setPalette,
    clearUserThemeOverride,
    mode,
    setMode,
    toggleMode,
    activeFont,
    systemFont,
    previewFont,
    activeSidebar,
    activeButtonStyle,
    activeToggleStyle,
  };
}
