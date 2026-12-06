import { useEffect, useState } from 'react';
import type { ColorMode, ThemeId } from '../types/sapadai';

const THEME_KEY = 'sapadai_theme';
const MODE_KEY = 'sapadai_mode';

export const THEME_OPTIONS: {
  id: ThemeId;
  name: string;
  subtitle: string;
  swatches: [string, string, string];
}[] = [
  {
    id: 'emerald',
    name: 'Wahdah Emerald & Gold',
    subtitle: 'Hijau zamrud, toska, dan aksen emas hangat',
    swatches: ['#016a5c', '#1ba7b8', '#ebba06'],
  },
  {
    id: 'glass',
    name: 'Glass Frosted Slate',
    subtitle: 'Efek kaca lembut dengan gradien slate modern',
    swatches: ['#0a7b8a', '#2596be', '#cbd5e1'],
  },
  {
    id: 'classic',
    name: 'Klasik Monokrom & Teal',
    subtitle: 'Tegas, bersih, dan kontras tinggi untuk rekap data',
    swatches: ['#111827', '#0f766e', '#e5e7eb'],
  },
];

export function useTheme() {
  const [theme, setTheme] = useState<ThemeId>(() => {
    try {
      const saved = localStorage.getItem(THEME_KEY) as ThemeId | null;
      if (saved === 'emerald' || saved === 'glass' || saved === 'classic') return saved;
    } catch {
      // ignore
    }
    return 'emerald';
  });

  const [mode, setMode] = useState<ColorMode>(() => {
    try {
      const saved = localStorage.getItem(MODE_KEY) as ColorMode | null;
      if (saved === 'light' || saved === 'dark') return saved;
    } catch {
      // ignore
    }
    return 'light';
  });

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute('data-theme', theme);
    if (mode === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
    try {
      localStorage.setItem(THEME_KEY, theme);
      localStorage.setItem(MODE_KEY, mode);
    } catch {
      // ignore
    }

    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      const colorMap: Record<ThemeId, { light: string; dark: string }> = {
        emerald: { light: '#016a5c', dark: '#061413' },
        glass: { light: '#0a7b8a', dark: '#0b1120' },
        classic: { light: '#111827', dark: '#09090b' },
      };
      metaTheme.setAttribute('content', colorMap[theme][mode]);
    }
  }, [theme, mode]);

  const toggleMode = () => setMode((prev) => (prev === 'light' ? 'dark' : 'light'));

  return { theme, setTheme, mode, setMode, toggleMode };
}
