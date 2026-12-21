import type {
  ButtonStyleId,
  ColorMode,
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

export interface ThemePaletteTokens {
  accentPrimary: string;
  accentPrimaryHover: string;
  accentSecondary: string;
  accentGold: string;
  accentSoft: string;
  accentOnPrimary: string;
  sidebarBg: string;
  sidebarActiveBg: string;
  sidebarText: string;
  sidebarMuted: string;
  sidebarBorder: string;
  themeColorMeta: string;
}

export interface ThemePaletteOption {
  id: string;
  name: string;
  swatches: [string, string, string];
  light: ThemePaletteTokens;
  dark: ThemePaletteTokens;
}

export interface ThemeDefinition {
  id: ThemeId;
  name: string;
  tagline: string;
  category: 'Modern' | 'Taktil' | 'Editorial' | 'Klasik' | 'Studio';
  palettes: ThemePaletteOption[];
}

export interface SidebarStyleDefinition {
  id: SidebarStyleId;
  name: string;
  subtitle: string;
}

export interface LoaderStyleDefinition {
  id: LoaderStyleId;
  name: string;
  category: 'AI & Modern' | 'Animasi Objek' | 'Progress' | 'Dots & Minimal';
}

export interface ButtonStyleDefinition {
  id: ButtonStyleId;
  name: string;
  subtitle: string;
}

export interface ToggleStyleDefinition {
  id: ToggleStyleId;
  name: string;
  subtitle: string;
}

const PALETTE_EMERALD: ThemePaletteOption = {
  id: 'wahdah_emerald',
  name: 'Zamrud & Emas',
  swatches: ['#016a5c', '#1ba7b8', '#d9a404'],
  light: {
    accentPrimary: '#016a5c',
    accentPrimaryHover: '#015549',
    accentSecondary: '#1ba7b8',
    accentGold: '#d9a404',
    accentSoft: 'rgba(1, 106, 92, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#014d43',
    sidebarActiveBg: 'rgba(27, 167, 184, 0.24)',
    sidebarText: '#f0fdf9',
    sidebarMuted: '#a7d7cf',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#016a5c',
  },
  dark: {
    accentPrimary: '#10b981',
    accentPrimaryHover: '#34d399',
    accentSecondary: '#38bdf8',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(16, 185, 129, 0.18)',
    accentOnPrimary: '#042f2e',
    sidebarBg: '#041c1a',
    sidebarActiveBg: 'rgba(16, 185, 129, 0.22)',
    sidebarText: '#ecfdf5',
    sidebarMuted: '#99c4bc',
    sidebarBorder: 'rgba(16, 185, 129, 0.18)',
    themeColorMeta: '#061413',
  },
};

const PALETTE_OCEAN: ThemePaletteOption = {
  id: 'ocean_teal',
  name: 'Samudra Toska',
  swatches: ['#0284c7', '#0891b2', '#38bdf8'],
  light: {
    accentPrimary: '#0369a1',
    accentPrimaryHover: '#075985',
    accentSecondary: '#0891b2',
    accentGold: '#d97706',
    accentSoft: 'rgba(3, 105, 161, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#0c354c',
    sidebarActiveBg: 'rgba(56, 189, 248, 0.24)',
    sidebarText: '#f0f9ff',
    sidebarMuted: '#a9d0e6',
    sidebarBorder: 'rgba(255, 255, 255, 0.14)',
    themeColorMeta: '#0369a1',
  },
  dark: {
    accentPrimary: '#38bdf8',
    accentPrimaryHover: '#7dd3fc',
    accentSecondary: '#22d3ee',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(56, 189, 248, 0.18)',
    accentOnPrimary: '#082f49',
    sidebarBg: '#081826',
    sidebarActiveBg: 'rgba(56, 189, 248, 0.2)',
    sidebarText: '#e0f2fe',
    sidebarMuted: '#8eb2ca',
    sidebarBorder: 'rgba(56, 189, 248, 0.2)',
    themeColorMeta: '#0b1120',
  },
};

const PALETTE_ROYAL_INDIGO: ThemePaletteOption = {
  id: 'royal_indigo',
  name: 'Indigo Royal',
  swatches: ['#4338ca', '#6366f1', '#a5b4fc'],
  light: {
    accentPrimary: '#4338ca',
    accentPrimaryHover: '#3730a3',
    accentSecondary: '#6366f1',
    accentGold: '#d97706',
    accentSoft: 'rgba(67, 56, 202, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#1e1b4b',
    sidebarActiveBg: 'rgba(129, 140, 248, 0.26)',
    sidebarText: '#eef2ff',
    sidebarMuted: '#b7bef0',
    sidebarBorder: 'rgba(255, 255, 255, 0.14)',
    themeColorMeta: '#4338ca',
  },
  dark: {
    accentPrimary: '#818cf8',
    accentPrimaryHover: '#a5b4fc',
    accentSecondary: '#38bdf8',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(129, 140, 248, 0.2)',
    accentOnPrimary: '#1e1b4b',
    sidebarBg: '#11102a',
    sidebarActiveBg: 'rgba(129, 140, 248, 0.24)',
    sidebarText: '#eef2ff',
    sidebarMuted: '#9ea6d9',
    sidebarBorder: 'rgba(129, 140, 248, 0.22)',
    themeColorMeta: '#11102a',
  },
};

const PALETTE_TERRACOTTA: ThemePaletteOption = {
  id: 'terracotta_warm',
  name: 'Terakota Hangat',
  swatches: ['#c25735', '#d97757', '#d9a404'],
  light: {
    accentPrimary: '#b84b2a',
    accentPrimaryHover: '#9a3d21',
    accentSecondary: '#d97757',
    accentGold: '#c28b06',
    accentSoft: 'rgba(184, 75, 42, 0.12)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#2e241f',
    sidebarActiveBg: 'rgba(217, 119, 87, 0.28)',
    sidebarText: '#faf6f0',
    sidebarMuted: '#cbbab0',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#b84b2a',
  },
  dark: {
    accentPrimary: '#e08262',
    accentPrimaryHover: '#ee9b7e',
    accentSecondary: '#f59e0b',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(224, 130, 98, 0.2)',
    accentOnPrimary: '#24140e',
    sidebarBg: '#1b1613',
    sidebarActiveBg: 'rgba(224, 130, 98, 0.22)',
    sidebarText: '#faf5ef',
    sidebarMuted: '#b9a99e',
    sidebarBorder: 'rgba(224, 130, 98, 0.2)',
    themeColorMeta: '#181512',
  },
};

const PALETTE_CRIMSON: ThemePaletteOption = {
  id: 'crimson_swiss',
  name: 'Merah Maranello',
  swatches: ['#c8102e', '#181818', '#eab308'],
  light: {
    accentPrimary: '#c8102e',
    accentPrimaryHover: '#a20d25',
    accentSecondary: '#181818',
    accentGold: '#ca8a04',
    accentSoft: 'rgba(200, 16, 46, 0.1)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#141414',
    sidebarActiveBg: 'rgba(200, 16, 46, 0.85)',
    sidebarText: '#fafafa',
    sidebarMuted: '#a3a3a3',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#c8102e',
  },
  dark: {
    accentPrimary: '#ef4444',
    accentPrimaryHover: '#f87171',
    accentSecondary: '#f59e0b',
    accentGold: '#facc15',
    accentSoft: 'rgba(239, 68, 68, 0.2)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#0c0c0c',
    sidebarActiveBg: 'rgba(239, 68, 68, 0.26)',
    sidebarText: '#fafafa',
    sidebarMuted: '#a3a3a3',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#0c0c0c',
  },
};

const PALETTE_GRAPHITE: ThemePaletteOption = {
  id: 'graphite_mono',
  name: 'Grafit Monokrom',
  swatches: ['#111827', '#334155', '#0f766e'],
  light: {
    accentPrimary: '#111827',
    accentPrimaryHover: '#1f2937',
    accentSecondary: '#0f766e',
    accentGold: '#ca8a04',
    accentSoft: 'rgba(17, 24, 39, 0.09)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#111827',
    sidebarActiveBg: 'rgba(255, 255, 255, 0.16)',
    sidebarText: '#f9fafb',
    sidebarMuted: '#9ca3af',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#111827',
  },
  dark: {
    accentPrimary: '#f1f5f9',
    accentPrimaryHover: '#ffffff',
    accentSecondary: '#2dd4bf',
    accentGold: '#facc15',
    accentSoft: 'rgba(241, 245, 249, 0.15)',
    accentOnPrimary: '#0f172a',
    sidebarBg: '#09090b',
    sidebarActiveBg: 'rgba(255, 255, 255, 0.14)',
    sidebarText: '#f4f4f5',
    sidebarMuted: '#a1a1aa',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#09090b',
  },
};

const PALETTE_WIN_BLUE: ThemePaletteOption = {
  id: 'retro_navy',
  name: 'Classic Navy 95',
  swatches: ['#000080', '#008080', '#c0c0c0'],
  light: {
    accentPrimary: '#000080',
    accentPrimaryHover: '#1084d0',
    accentSecondary: '#008080',
    accentGold: '#9a7b00',
    accentSoft: 'rgba(0, 0, 128, 0.12)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#003b66',
    sidebarActiveBg: '#000080',
    sidebarText: '#ffffff',
    sidebarMuted: '#cbd5e1',
    sidebarBorder: '#808080',
    themeColorMeta: '#000080',
  },
  dark: {
    accentPrimary: '#3b82f6',
    accentPrimaryHover: '#60a5fa',
    accentSecondary: '#2dd4bf',
    accentGold: '#facc15',
    accentSoft: 'rgba(59, 130, 246, 0.22)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#161b26',
    sidebarActiveBg: '#1d4ed8',
    sidebarText: '#e2e8f0',
    sidebarMuted: '#94a3b8',
    sidebarBorder: '#475569',
    themeColorMeta: '#161b26',
  },
};

const PALETTE_AMBER_GOLD: ThemePaletteOption = {
  id: 'amber_craft',
  name: 'Kuningan & Cokelat',
  swatches: ['#92400e', '#d97706', '#fbbf24'],
  light: {
    accentPrimary: '#92400e',
    accentPrimaryHover: '#78350f',
    accentSecondary: '#b45309',
    accentGold: '#d97706',
    accentSoft: 'rgba(146, 64, 14, 0.12)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#3b2314',
    sidebarActiveBg: 'rgba(245, 158, 11, 0.26)',
    sidebarText: '#fef3c7',
    sidebarMuted: '#d6b798',
    sidebarBorder: 'rgba(255, 255, 255, 0.14)',
    themeColorMeta: '#92400e',
  },
  dark: {
    accentPrimary: '#f59e0b',
    accentPrimaryHover: '#fbbf24',
    accentSecondary: '#fb923c',
    accentGold: '#fde047',
    accentSoft: 'rgba(245, 158, 11, 0.2)',
    accentOnPrimary: '#1c1005',
    sidebarBg: '#1a120b',
    sidebarActiveBg: 'rgba(245, 158, 11, 0.22)',
    sidebarText: '#fef3c7',
    sidebarMuted: '#bca68e',
    sidebarBorder: 'rgba(245, 158, 11, 0.22)',
    themeColorMeta: '#1a120b',
  },
};

const PALETTE_GEMINI_BLUE: ThemePaletteOption = {
  id: 'aura_sky',
  name: 'Aura Biru Langit',
  swatches: ['#1a73e8', '#29b5e8', '#6366f1'],
  light: {
    accentPrimary: '#1a73e8',
    accentPrimaryHover: '#1557b0',
    accentSecondary: '#29b5e8',
    accentGold: '#d97706',
    accentSoft: 'rgba(26, 115, 232, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#0f294a',
    sidebarActiveBg: 'rgba(41, 181, 232, 0.28)',
    sidebarText: '#eff6ff',
    sidebarMuted: '#9fc5eb',
    sidebarBorder: 'rgba(255, 255, 255, 0.14)',
    themeColorMeta: '#1a73e8',
  },
  dark: {
    accentPrimary: '#60a5fa',
    accentPrimaryHover: '#93c5fd',
    accentSecondary: '#38bdf8',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(96, 165, 250, 0.2)',
    accentOnPrimary: '#081b36',
    sidebarBg: '#091526',
    sidebarActiveBg: 'rgba(96, 165, 250, 0.22)',
    sidebarText: '#eff6ff',
    sidebarMuted: '#8eb1d9',
    sidebarBorder: 'rgba(96, 165, 250, 0.2)',
    themeColorMeta: '#091526',
  },
};

const PALETTE_STAGE_GREEN: ThemePaletteOption = {
  id: 'stage_neon_green',
  name: 'Panggung Zamrud',
  swatches: ['#15803d', '#1ed760', '#0f172a'],
  light: {
    accentPrimary: '#15803d',
    accentPrimaryHover: '#166534',
    accentSecondary: '#0d9488',
    accentGold: '#ca8a04',
    accentSoft: 'rgba(21, 128, 61, 0.12)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#121212',
    sidebarActiveBg: 'rgba(30, 215, 96, 0.24)',
    sidebarText: '#f8fafc',
    sidebarMuted: '#a3a3a3',
    sidebarBorder: 'rgba(255, 255, 255, 0.1)',
    themeColorMeta: '#15803d',
  },
  dark: {
    accentPrimary: '#1ed760',
    accentPrimaryHover: '#4ade80',
    accentSecondary: '#38bdf8',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(30, 215, 96, 0.18)',
    accentOnPrimary: '#052e16',
    sidebarBg: '#0a0a0a',
    sidebarActiveBg: 'rgba(30, 215, 96, 0.2)',
    sidebarText: '#f8fafc',
    sidebarMuted: '#9ca3af',
    sidebarBorder: 'rgba(255, 255, 255, 0.1)',
    themeColorMeta: '#0a0a0a',
  },
};

const PALETTE_VIOLET_ORCHID: ThemePaletteOption = {
  id: 'violet_orchid',
  name: 'Ungu Anggrek',
  swatches: ['#7c3aed', '#a855f7', '#ec4899'],
  light: {
    accentPrimary: '#6d28d9',
    accentPrimaryHover: '#5b21b6',
    accentSecondary: '#9333ea',
    accentGold: '#d97706',
    accentSoft: 'rgba(109, 40, 217, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#2e1065',
    sidebarActiveBg: 'rgba(192, 132, 252, 0.25)',
    sidebarText: '#f5f3ff',
    sidebarMuted: '#c4b5fd',
    sidebarBorder: 'rgba(255, 255, 255, 0.14)',
    themeColorMeta: '#6d28d9',
  },
  dark: {
    accentPrimary: '#a78bfa',
    accentPrimaryHover: '#c4b5fd',
    accentSecondary: '#f472b6',
    accentGold: '#fbbf24',
    accentSoft: 'rgba(167, 139, 250, 0.2)',
    accentOnPrimary: '#1e0b42',
    sidebarBg: '#16092e',
    sidebarActiveBg: 'rgba(167, 139, 250, 0.22)',
    sidebarText: '#f5f3ff',
    sidebarMuted: '#a694cc',
    sidebarBorder: 'rgba(167, 139, 250, 0.2)',
    themeColorMeta: '#16092e',
  },
};

const PALETTE_TERMINAL_MINT: ThemePaletteOption = {
  id: 'terminal_mint',
  name: 'Terminal Mint & Amber',
  swatches: ['#0f766e', '#f59e0b', '#1e293b'],
  light: {
    accentPrimary: '#0f766e',
    accentPrimaryHover: '#115e59',
    accentSecondary: '#d97706',
    accentGold: '#b45309',
    accentSoft: 'rgba(15, 118, 110, 0.11)',
    accentOnPrimary: '#ffffff',
    sidebarBg: '#17191c',
    sidebarActiveBg: 'rgba(20, 184, 166, 0.24)',
    sidebarText: '#f1f5f9',
    sidebarMuted: '#94a3b8',
    sidebarBorder: 'rgba(255, 255, 255, 0.12)',
    themeColorMeta: '#0f766e',
  },
  dark: {
    accentPrimary: '#2dd4bf',
    accentPrimaryHover: '#5eead4',
    accentSecondary: '#fbbf24',
    accentGold: '#facc15',
    accentSoft: 'rgba(45, 212, 191, 0.18)',
    accentOnPrimary: '#042f2e',
    sidebarBg: '#0d0f12',
    sidebarActiveBg: 'rgba(45, 212, 191, 0.2)',
    sidebarText: '#f1f5f9',
    sidebarMuted: '#94a3b8',
    sidebarBorder: 'rgba(255, 255, 255, 0.1)',
    themeColorMeta: '#0d0f12',
  },
};

export const THEME_CATALOG: ThemeDefinition[] = [
  {
    id: 'emerald',
    name: 'Wahdah Zamrud',
    tagline: 'Identitas resmi SAPADAI yang tenang, elegan, dan berwibawa',
    category: 'Modern',
    palettes: [PALETTE_EMERALD, PALETTE_OCEAN, PALETTE_ROYAL_INDIGO, PALETTE_AMBER_GOLD],
  },
  {
    id: 'glass',
    name: 'Glassmorphism Prism',
    tagline: 'Lapisan kaca transparan frosted dengan efek cahaya lembut modern',
    category: 'Modern',
    palettes: [PALETTE_OCEAN, PALETTE_EMERALD, PALETTE_VIOLET_ORCHID, PALETTE_GEMINI_BLUE],
  },
  {
    id: 'bento',
    name: 'Bento Modular',
    tagline: 'Ubin modular rapi ala bento grid dengan kontras bersih dan struktur presisi',
    category: 'Modern',
    palettes: [PALETTE_ROYAL_INDIGO, PALETTE_EMERALD, PALETTE_OCEAN, PALETTE_TERRACOTTA],
  },
  {
    id: 'tactile3d',
    name: '3D Tactile Depth',
    tagline: 'Kartu dan tombol timbul berdimensi 3D dengan kedalaman fisik saat ditekan',
    category: 'Taktil',
    palettes: [PALETTE_EMERALD, PALETTE_ROYAL_INDIGO, PALETTE_AMBER_GOLD, PALETTE_CRIMSON],
  },
  {
    id: 'neumorphism',
    name: 'Neumorphism Soft',
    tagline: 'Permukaan lembut terukir dengan bayangan ganda timbul dan cekung',
    category: 'Taktil',
    palettes: [PALETTE_OCEAN, PALETTE_EMERALD, PALETTE_VIOLET_ORCHID, PALETTE_TERRACOTTA],
  },
  {
    id: 'skeuomorphism',
    name: 'Skeuomorphism Craft',
    tagline: 'Material fisik berlapis kilap halus, bezel pahatan, dan nuansa klasik premium',
    category: 'Taktil',
    palettes: [PALETTE_AMBER_GOLD, PALETTE_EMERALD, PALETTE_OCEAN, PALETTE_CRIMSON],
  },
  {
    id: 'retro_windows',
    name: 'Retro Classic OS',
    tagline: 'Gaya jendela klasik 95/98 dengan sudut tegas 0px dan bingkai bevel ikonik',
    category: 'Klasik',
    palettes: [PALETTE_WIN_BLUE, PALETTE_EMERALD, PALETTE_GRAPHITE, PALETTE_CRIMSON],
  },
  {
    id: 'swiss_editorial',
    name: 'Swiss Editorial',
    tagline: 'Tipografi presisi tinggi, garis grid tegas 0px, dan disiplin editorial Swiss',
    category: 'Editorial',
    palettes: [PALETTE_CRIMSON, PALETTE_GRAPHITE, PALETTE_EMERALD, PALETTE_ROYAL_INDIGO],
  },
  {
    id: 'minimalist',
    name: 'Minimalist Gallery',
    tagline: 'Estetika galeri tenang terinspirasi Apple, Tesla & OpenAI tanpa distraksi',
    category: 'Editorial',
    palettes: [PALETTE_GRAPHITE, PALETTE_GEMINI_BLUE, PALETTE_EMERALD, PALETTE_OCEAN],
  },
  {
    id: 'warm_editorial',
    name: 'Warm Parchment',
    tagline: 'Nuansa kertas krem hangat & aksen serif editorial terinspirasi Claude & PostHog',
    category: 'Editorial',
    palettes: [PALETTE_TERRACOTTA, PALETTE_AMBER_GOLD, PALETTE_EMERALD, PALETTE_GRAPHITE],
  },
  {
    id: 'terminal_mono',
    name: 'Terminal Workbench',
    tagline: 'Ruang kerja monospace presisi tinggi dengan aksen grid ala OpenCode & HF',
    category: 'Studio',
    palettes: [PALETTE_TERMINAL_MINT, PALETTE_AMBER_GOLD, PALETTE_ROYAL_INDIGO, PALETTE_GRAPHITE],
  },
  {
    id: 'aura_glow',
    name: 'Aura Halo',
    tagline: 'Halo gradien lembut dan sudut kapsul lega terinspirasi Gemini & Snowflake',
    category: 'Modern',
    palettes: [PALETTE_GEMINI_BLUE, PALETTE_VIOLET_ORCHID, PALETTE_OCEAN, PALETTE_EMERALD],
  },
  {
    id: 'studio_stage',
    name: 'Studio Stage',
    tagline: 'Panggung kontras tajam dengan kapsul tegas terinspirasi Spotify & PlayStation',
    category: 'Studio',
    palettes: [PALETTE_STAGE_GREEN, PALETTE_GEMINI_BLUE, PALETTE_VIOLET_ORCHID, PALETTE_CRIMSON],
  },
  {
    id: 'classic',
    name: 'Klasik Monokrom',
    tagline: 'Tegas, bersih, dan kontras tinggi khusus untuk pembacaan tabel & rekap padat',
    category: 'Klasik',
    palettes: [PALETTE_GRAPHITE, PALETTE_EMERALD, PALETTE_OCEAN, PALETTE_CRIMSON],
  },
];

export const ALL_THEME_IDS: ThemeId[] = THEME_CATALOG.map((t) => t.id);

export const SIDEBAR_CATALOG: SidebarStyleDefinition[] = [
  {
    id: 'classic',
    name: 'Klasik (Standar)',
    subtitle: 'Menu dikelompokkan rapi per kategori dan dapat dilipat jadi ikon',
  },
  {
    id: 'drilldown',
    name: 'Drill-Down',
    subtitle: 'Navigasi bertingkat: pilih grup menu lalu masuk ke daftar sub-menu',
  },
  {
    id: 'stack3d',
    name: '3D Stack',
    subtitle: 'Menu tampil seperti tumpukan kartu 3D dengan efek kedalaman interaktif',
  },
  {
    id: 'workspaces',
    name: 'Workspaces',
    subtitle: 'Rel ikon workspace di sisi kiri untuk pindah cepat antar ruang kerja',
  },
  {
    id: 'search',
    name: 'Search-First',
    subtitle: 'Pencarian menu instan di bagian atas sidebar dengan pintasan cepat',
  },
];

export const ALL_SIDEBAR_IDS: SidebarStyleId[] = SIDEBAR_CATALOG.map((s) => s.id);

export const LOADER_CATALOG: LoaderStyleDefinition[] = [
  { id: 'block_hp', name: 'Block HP Meter', category: 'Progress' },
  { id: 'sand_timer', name: 'Sand Timer (Jam Pasir)', category: 'Animasi Objek' },
  { id: 'paper_line', name: 'Paper Line Sketch', category: 'Animasi Objek' },
  { id: 'sliding_puzzle', name: 'Sliding Puzzle', category: 'Animasi Objek' },
  { id: 'heartbeat', name: 'Heartbeat Pulse', category: 'AI & Modern' },
  { id: 'striped_progress', name: 'Striped Bar + %', category: 'Progress' },
  { id: 'newton_cradle', name: 'Newton Cradle', category: 'Animasi Objek' },
  { id: 'ellipsis_text', name: 'Ellipsis Text', category: 'Dots & Minimal' },
  { id: 'icons', name: 'Morphing Icons', category: 'AI & Modern' },
  { id: 'dots_wave', name: 'Dots Wave', category: 'Dots & Minimal' },
  { id: 'dots_orbit', name: 'Dots Orbit', category: 'Dots & Minimal' },
  { id: 'dots_pulse', name: 'Dots Pulse', category: 'Dots & Minimal' },
  { id: 'dots_elastic', name: 'Dots Elastic', category: 'Dots & Minimal' },
  { id: 'skeleton', name: 'Shimmer Skeleton', category: 'AI & Modern' },
  { id: 'text_shimmer', name: 'AI Text Shimmer', category: 'AI & Modern' },
  { id: 'circle', name: 'Orbital Ring', category: 'AI & Modern' },
  { id: 'bar', name: 'Progress Bar', category: 'Progress' },
  { id: 'time', name: 'Clock Sweep', category: 'Animasi Objek' },
  { id: 'wifi', name: 'Signal Sync', category: 'AI & Modern' },
  { id: 'pulse_grid', name: 'Pulse Matrix', category: 'Dots & Minimal' },
];

export const ALL_LOADER_IDS: LoaderStyleId[] = LOADER_CATALOG.map((l) => l.id);

export const BUTTON_STYLE_CATALOG: ButtonStyleDefinition[] = [
  { id: 'motion', name: 'Motion Spring', subtitle: 'Efek pegas elastis halus saat disentuh & diklik' },
  { id: 'reveal', name: 'Shine Reveal', subtitle: 'Sapuan cahaya diagonal mengilap melintasi tombol' },
  { id: 'hover', name: 'Glow Lift', subtitle: 'Terangkat dengan halo tepi bercahaya saat hover' },
  { id: 'feedback', name: 'Tactile Feedback', subtitle: 'Sensasi tekan fisik ke dalam dengan bayangan tajam' },
  { id: 'liquid_morph', name: 'Liquid Morph', subtitle: 'Bentuk sudut tombol mengalir lembut secara organik' },
  { id: 'classic', name: 'Klasik Presisi', subtitle: 'Transisi warna bersih dan stabil tanpa efek berlebih' },
];

export const ALL_BUTTON_STYLE_IDS: ButtonStyleId[] = BUTTON_STYLE_CATALOG.map((b) => b.id);

export const TOGGLE_STYLE_CATALOG: ToggleStyleDefinition[] = [
  { id: 'preferences_switch', name: 'Preferences Switch', subtitle: 'Saklar geser modern dengan indikator halus' },
  { id: 'lock_unlock', name: 'Lock & Unlock', subtitle: 'Ikon gembok terbuka/terkunci di dalam tombol geser' },
  { id: 'neon', name: 'Neon Toggle', subtitle: 'Pijar tepi bercahaya terang saat status aktif' },
  { id: 'day_night', name: 'Day & Night', subtitle: 'Animasi matahari & bulan yang kontras di semua mode' },
  { id: 'neumorphic', name: 'Neumorphic Soft', subtitle: 'Saklar lembut dengan efek timbul dan cekung' },
  { id: 'on_off', name: 'ON / OFF Label', subtitle: 'Label teks ON dan OFF eksplisit di lintasan saklar' },
  { id: 'check_cross', name: 'Check & Cross', subtitle: 'Ikon centang (✓) dan silang (✕) yang jelas' },
];

export const ALL_TOGGLE_STYLE_IDS: ToggleStyleId[] = TOGGLE_STYLE_CATALOG.map((t) => t.id);

export interface FontStyleDefinition {
  id: FontStyleId;
  name: string;
  tagline: string;
  digitNote: string;
  badge: string;
  cssFamily: string;
  headingFamily: string;
  featureSettings?: string;
}

export const FONT_CATALOG: FontStyleDefinition[] = [
  {
    id: 'inter',
    name: 'Inter (Presisi Tinggi)',
    tagline: 'Standar modern super jernih untuk angka laporan, nominal kafalah, dan nomor rekening.',
    digitNote: 'Angka 0 oval bersih, 6 & 8 terbuka tajam — sangat mudah dibedakan di ukuran kecil.',
    badge: 'Rekomendasi Utama',
    cssFamily: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
    headingFamily: '"Inter", ui-sans-serif, system-ui, -apple-system, sans-serif',
    featureSettings: '"cv05" 1, "cv11" 1, "ss01" 1, "tnum" 1',
  },
  {
    id: 'atkinson',
    name: 'Atkinson Hyperlegible Next',
    tagline: 'Dirancang khusus untuk keterbacaan maksimal agar angka 0, 6, 8, dan huruf tidak tertukar.',
    digitNote: 'Kontras bentuk angka 0, 6, 8, 9 paling tegas — ideal untuk validasi rekening & tabel.',
    badge: 'Anti-Tukar Angka',
    cssFamily: '"Atkinson Hyperlegible Next", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"Atkinson Hyperlegible Next", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'ibm_plex_sans',
    name: 'IBM Plex Sans',
    tagline: 'Tipografi korporat elegan, tegas, dan berwibawa untuk dashboard administrasi.',
    digitNote: 'Proporsi angka 0 ramping, 6 melengkung terbuka, 8 berpinggang jelas.',
    badge: 'Korporat Rapi',
    cssFamily: '"IBM Plex Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"IBM Plex Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'source_sans_3',
    name: 'Source Sans 3',
    tagline: 'Humanis yang hangat dan nyaman dibaca dalam daftar data panjang serta laporan bulanan.',
    digitNote: 'Ujung angka 6 & 9 terbuka lebar sehingga tidak menyerupai angka 8 maupun 0.',
    badge: 'Nyaman Dibaca',
    cssFamily: '"Source Sans 3", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"Source Sans 3", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'public_sans',
    name: 'Public Sans',
    tagline: 'Gaya layanan publik resmi yang netral, stabil, dan sangat rapi pada tabel angka.',
    digitNote: 'Angka seragam sejajar kolom (tabular) dengan perbedaan jelas antara 0, 6, dan 8.',
    badge: 'Resmi & Netral',
    cssFamily: '"Public Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"Public Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'dm_sans',
    name: 'DM Sans',
    tagline: 'Geometris halus bergaya modern yang tetap ringan di layar ponsel maupun desktop.',
    digitNote: 'Tampilan bersih dan seimbang dengan jarak antar angka yang lega.',
    badge: 'Modern Ringan',
    cssFamily: '"DM Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"DM Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'nunito_sans',
    name: 'Nunito Sans',
    tagline: 'Lembut, ramah, dan bersih untuk tampilan antarmuka harian yang menenangkan.',
    digitNote: 'Bentuk angka membulat halus namun celah 6 dan 8 tetap jelas terlihat.',
    badge: 'Ramah & Lembut',
    cssFamily: '"Nunito Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"Nunito Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
  {
    id: 'plus_jakarta',
    name: 'Plus Jakarta Sans',
    tagline: 'Tipografi modern khas Indonesia dengan karakter tegas untuk judul & kartu ringkasan.',
    digitNote: 'Cocok untuk judul besar; angka tetap sejajar rapi pada tabel keuangan.',
    badge: 'Modern Nusantara',
    cssFamily: '"Plus Jakarta Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    headingFamily: '"Plus Jakarta Sans", "Inter", ui-sans-serif, system-ui, sans-serif',
    featureSettings: '"tnum" 1, "lnum" 1',
  },
];

export const ALL_FONT_IDS: FontStyleId[] = FONT_CATALOG.map((f) => f.id);

export const DEFAULT_UI_EXPERIENCE_CONFIG: UiExperienceConfig = {
  enabledThemes: [...ALL_THEME_IDS],
  themeOrder: [...ALL_THEME_IDS],
  themeRotationMode: 'manual',
  themeRotationInterval: 'daily',
  paletteRotationMode: 'random_with_theme',
  defaultTheme: 'glass',
  defaultPaletteByTheme: {},
  enabledFonts: [...ALL_FONT_IDS],
  fontOrder: [...ALL_FONT_IDS],
  fontRotationMode: 'manual',
  fontRotationInterval: 'daily',
  defaultFont: 'inter',
  enabledSidebars: [...ALL_SIDEBAR_IDS],
  sidebarRotationMode: 'manual',
  sidebarRotationInterval: 'daily',
  activeSidebar: 'classic',
  enabledLoaders: [...ALL_LOADER_IDS],
  loaderMode: 'random_per_menu',
  loaderInterval: 'hourly',
  defaultLoader: 'text_shimmer',
  enabledButtonStyles: [...ALL_BUTTON_STYLE_IDS],
  buttonMode: 'fixed',
  buttonInterval: 'daily',
  defaultButtonStyle: 'motion',
  enabledToggleStyles: [...ALL_TOGGLE_STYLE_IDS],
  toggleMode: 'fixed',
  toggleInterval: 'daily',
  defaultToggleStyle: 'preferences_switch',
};

const UI_CONFIG_STORAGE_KEY = 'sapadai_ui_experience_config_v1';
const USER_THEME_OVERRIDE_KEY = 'sapadai_user_theme_override_v1';
const USER_PALETTE_OVERRIDE_KEY = 'sapadai_user_palette_override_v1';
const SESSION_SEED_KEY = 'sapadai_ui_session_seed_v1';

let liveGlobalUiConfig: UiExperienceConfig = loadCachedUiExperienceConfig();
let liveActiveMenuKey = 'dashboard';
const uiExperienceListeners = new Set<() => void>();

function notifyUiExperienceListeners(): void {
  uiExperienceListeners.forEach((fn) => {
    try {
      fn();
    } catch {
      // ignore listener error
    }
  });
}

export function subscribeUiExperience(listener: () => void): () => void {
  uiExperienceListeners.add(listener);
  return () => {
    uiExperienceListeners.delete(listener);
  };
}

export function setLiveActiveMenuKey(menuKey: string): void {
  const next = menuKey || 'dashboard';
  if (liveActiveMenuKey === next) return;
  liveActiveMenuKey = next;
  notifyUiExperienceListeners();
}

export function getLiveActiveMenuKey(): string {
  return liveActiveMenuKey;
}

export function getLiveUiExperienceConfig(): UiExperienceConfig {
  return liveGlobalUiConfig;
}

export function setLiveUiExperienceConfig(next: UiExperienceConfig): UiExperienceConfig {
  const normalized = normalizeUiExperienceConfig(next);
  liveGlobalUiConfig = normalized;
  try {
    localStorage.setItem(UI_CONFIG_STORAGE_KEY, JSON.stringify(normalized));
  } catch {
    // ignore storage quota
  }
  notifyUiExperienceListeners();
  return normalized;
}

export function loadCachedUiExperienceConfig(): UiExperienceConfig {
  try {
    const raw = localStorage.getItem(UI_CONFIG_STORAGE_KEY);
    if (raw) {
      return normalizeUiExperienceConfig(JSON.parse(raw) as Partial<UiExperienceConfig>);
    }
  } catch {
    // ignore
  }
  return { ...DEFAULT_UI_EXPERIENCE_CONFIG };
}

export function getSessionUiSeed(): number {
  try {
    const existing = sessionStorage.getItem(SESSION_SEED_KEY);
    if (existing) {
      const parsed = Number(existing);
      if (Number.isFinite(parsed)) return parsed;
    }
    const fresh = Math.floor(Math.random() * 100000);
    sessionStorage.setItem(SESSION_SEED_KEY, String(fresh));
    return fresh;
  } catch {
    return 42;
  }
}

export function getThemeDefinition(themeId: string): ThemeDefinition {
  return THEME_CATALOG.find((t) => t.id === themeId) || THEME_CATALOG[0];
}

export function getThemePalette(themeId: ThemeId, paletteId?: string | null): ThemePaletteOption {
  const def = getThemeDefinition(themeId);
  if (paletteId) {
    const found = def.palettes.find((p) => p.id === paletteId);
    if (found) return found;
  }
  return def.palettes[0];
}

export function getFontDefinition(fontId?: string | null): FontStyleDefinition {
  return FONT_CATALOG.find((f) => f.id === fontId) || FONT_CATALOG[0];
}

function isValidThemeId(val: unknown): val is ThemeId {
  return typeof val === 'string' && ALL_THEME_IDS.includes(val as ThemeId);
}

function isValidFontId(val: unknown): val is FontStyleId {
  return typeof val === 'string' && ALL_FONT_IDS.includes(val as FontStyleId);
}

function isValidSidebarId(val: unknown): val is SidebarStyleId {
  return typeof val === 'string' && ALL_SIDEBAR_IDS.includes(val as SidebarStyleId);
}

function isValidLoaderId(val: unknown): val is LoaderStyleId {
  return typeof val === 'string' && ALL_LOADER_IDS.includes(val as LoaderStyleId);
}

function isValidButtonStyleId(val: unknown): val is ButtonStyleId {
  return typeof val === 'string' && ALL_BUTTON_STYLE_IDS.includes(val as ButtonStyleId);
}

function isValidToggleStyleId(val: unknown): val is ToggleStyleId {
  return typeof val === 'string' && ALL_TOGGLE_STYLE_IDS.includes(val as ToggleStyleId);
}

function isValidRotationMode(val: unknown): val is UiRotationMode {
  return val === 'manual' || val === 'scheduled_ordered' || val === 'scheduled_random';
}

function isValidEffectMode(val: unknown): val is UiEffectMode {
  return val === 'fixed' || val === 'random_per_menu' || val === 'scheduled_random';
}

function isValidInterval(val: unknown): val is UiRotationInterval {
  return val === 'hourly' || val === 'daily' || val === 'weekly' || val === 'per_session';
}

function isValidPaletteRotationMode(
  val: unknown
): val is NonNullable<UiExperienceConfig['paletteRotationMode']> {
  return val === 'fixed' || val === 'random_with_theme' || val === 'scheduled_random';
}

export function normalizeUiExperienceConfig(
  raw?: Partial<UiExperienceConfig> | null
): UiExperienceConfig {
  const src = raw || {};

  const enabledThemesRaw = Array.isArray(src.enabledThemes)
    ? src.enabledThemes.filter(isValidThemeId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledThemes;
  const enabledThemes = Array.from(
    new Set<ThemeId>(enabledThemesRaw.length > 0 ? enabledThemesRaw : ['emerald'])
  );

  const orderRaw = Array.isArray(src.themeOrder)
    ? src.themeOrder.filter(isValidThemeId)
    : [];
  const themeOrder = Array.from(new Set<ThemeId>([...orderRaw, ...ALL_THEME_IDS]));

  const defaultTheme: ThemeId =
    isValidThemeId(src.defaultTheme) && enabledThemes.includes(src.defaultTheme)
      ? src.defaultTheme
      : enabledThemes[0];

  const enabledSidebarsRaw = Array.isArray(src.enabledSidebars)
    ? src.enabledSidebars.filter(isValidSidebarId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledSidebars;
  const enabledSidebars = Array.from(
    new Set<SidebarStyleId>(enabledSidebarsRaw.length > 0 ? enabledSidebarsRaw : ['classic'])
  );

  const activeSidebar: SidebarStyleId =
    isValidSidebarId(src.activeSidebar) && enabledSidebars.includes(src.activeSidebar)
      ? src.activeSidebar
      : enabledSidebars[0];

  const enabledLoadersRaw = Array.isArray(src.enabledLoaders)
    ? src.enabledLoaders.filter(isValidLoaderId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledLoaders;
  const enabledLoaders = Array.from(
    new Set<LoaderStyleId>(enabledLoadersRaw.length > 0 ? enabledLoadersRaw : ['circle'])
  );

  const defaultLoader: LoaderStyleId =
    isValidLoaderId(src.defaultLoader) && enabledLoaders.includes(src.defaultLoader)
      ? src.defaultLoader
      : enabledLoaders[0];

  const enabledButtonStylesRaw = Array.isArray(src.enabledButtonStyles)
    ? src.enabledButtonStyles.filter(isValidButtonStyleId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledButtonStyles;
  const enabledButtonStyles = Array.from(
    new Set<ButtonStyleId>(enabledButtonStylesRaw.length > 0 ? enabledButtonStylesRaw : ['classic'])
  );

  const defaultButtonStyle: ButtonStyleId =
    isValidButtonStyleId(src.defaultButtonStyle) && enabledButtonStyles.includes(src.defaultButtonStyle)
      ? src.defaultButtonStyle
      : enabledButtonStyles[0];

  const enabledToggleStylesRaw = Array.isArray(src.enabledToggleStyles)
    ? src.enabledToggleStyles.filter(isValidToggleStyleId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledToggleStyles;
  const enabledToggleStyles = Array.from(
    new Set<ToggleStyleId>(
      enabledToggleStylesRaw.length > 0 ? enabledToggleStylesRaw : ['preferences_switch']
    )
  );

  const defaultToggleStyle: ToggleStyleId =
    isValidToggleStyleId(src.defaultToggleStyle) && enabledToggleStyles.includes(src.defaultToggleStyle)
      ? src.defaultToggleStyle
      : enabledToggleStyles[0];

  const defaultPaletteByTheme: Record<string, string> = {};
  if (src.defaultPaletteByTheme && typeof src.defaultPaletteByTheme === 'object') {
    for (const [k, v] of Object.entries(src.defaultPaletteByTheme)) {
      if (isValidThemeId(k) && typeof v === 'string' && v.trim()) {
        defaultPaletteByTheme[k] = v.trim();
      }
    }
  }

  const enabledFontsRaw = Array.isArray(src.enabledFonts)
    ? src.enabledFonts.filter(isValidFontId)
    : DEFAULT_UI_EXPERIENCE_CONFIG.enabledFonts || ALL_FONT_IDS;
  const enabledFonts = Array.from(
    new Set<FontStyleId>(enabledFontsRaw.length > 0 ? enabledFontsRaw : ['inter'])
  );

  const fontOrderRaw = Array.isArray(src.fontOrder)
    ? src.fontOrder.filter(isValidFontId)
    : [];
  const fontOrder = Array.from(new Set<FontStyleId>([...fontOrderRaw, ...ALL_FONT_IDS]));

  const defaultFont: FontStyleId =
    isValidFontId(src.defaultFont) && enabledFonts.includes(src.defaultFont)
      ? src.defaultFont
      : enabledFonts[0];

  return {
    enabledThemes,
    themeOrder,
    themeRotationMode: isValidRotationMode(src.themeRotationMode)
      ? src.themeRotationMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.themeRotationMode,
    themeRotationInterval: isValidInterval(src.themeRotationInterval)
      ? src.themeRotationInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.themeRotationInterval,
    paletteRotationMode: isValidPaletteRotationMode(src.paletteRotationMode)
      ? src.paletteRotationMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.paletteRotationMode,
    defaultTheme,
    defaultPaletteByTheme,
    enabledFonts,
    fontOrder,
    fontRotationMode: isValidRotationMode(src.fontRotationMode)
      ? src.fontRotationMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.fontRotationMode || 'manual',
    fontRotationInterval: isValidInterval(src.fontRotationInterval)
      ? src.fontRotationInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.fontRotationInterval || 'daily',
    defaultFont,
    enabledSidebars,
    sidebarRotationMode: isValidRotationMode(src.sidebarRotationMode)
      ? src.sidebarRotationMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.sidebarRotationMode,
    sidebarRotationInterval: isValidInterval(src.sidebarRotationInterval)
      ? src.sidebarRotationInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.sidebarRotationInterval,
    activeSidebar,
    enabledLoaders,
    loaderMode: isValidEffectMode(src.loaderMode)
      ? src.loaderMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.loaderMode,
    loaderInterval: isValidInterval(src.loaderInterval)
      ? src.loaderInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.loaderInterval,
    defaultLoader,
    enabledButtonStyles,
    buttonMode: isValidEffectMode(src.buttonMode)
      ? src.buttonMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.buttonMode,
    buttonInterval: isValidInterval(src.buttonInterval)
      ? src.buttonInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.buttonInterval,
    defaultButtonStyle,
    enabledToggleStyles,
    toggleMode: isValidEffectMode(src.toggleMode)
      ? src.toggleMode
      : DEFAULT_UI_EXPERIENCE_CONFIG.toggleMode,
    toggleInterval: isValidInterval(src.toggleInterval)
      ? src.toggleInterval
      : DEFAULT_UI_EXPERIENCE_CONFIG.toggleInterval,
    defaultToggleStyle,
    updatedAt: typeof src.updatedAt === 'string' ? src.updatedAt : undefined,
    updatedBy: typeof src.updatedBy === 'string' ? src.updatedBy : undefined,
  };
}

export function getTimeBucket(interval: UiRotationInterval, nowMs = Date.now()): number {
  if (interval === 'per_session') return getSessionUiSeed();
  if (interval === 'hourly') return Math.floor(nowMs / (1000 * 60 * 60));
  if (interval === 'weekly') return Math.floor(nowMs / (1000 * 60 * 60 * 24 * 7));
  // daily (using local timezone offset so daily switch feels natural at midnight)
  const d = new Date(nowMs);
  return d.getFullYear() * 1000 + Math.floor((d.getTime() - new Date(d.getFullYear(), 0, 0).getTime()) / 86400000);
}

function stableHash(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

export function getOrderedEnabledThemes(cfg: UiExperienceConfig): ThemeId[] {
  const enabledSet = new Set(cfg.enabledThemes);
  const ordered = cfg.themeOrder.filter((id) => enabledSet.has(id));
  for (const id of cfg.enabledThemes) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered.length > 0 ? ordered : ['emerald'];
}

export function loadUserThemeOverride(): { theme: ThemeId | null; palette: string | null } {
  try {
    const rawTheme = localStorage.getItem(USER_THEME_OVERRIDE_KEY);
    const rawPalette = localStorage.getItem(USER_PALETTE_OVERRIDE_KEY);
    return {
      theme: isValidThemeId(rawTheme) ? rawTheme : null,
      palette: rawPalette && rawPalette.trim() ? rawPalette.trim() : null,
    };
  } catch {
    return { theme: null, palette: null };
  }
}

export function saveUserThemeOverride(theme: ThemeId | null, palette?: string | null): void {
  try {
    if (theme) {
      localStorage.setItem(USER_THEME_OVERRIDE_KEY, theme);
      localStorage.setItem('sapadai_theme', theme);
    } else {
      localStorage.removeItem(USER_THEME_OVERRIDE_KEY);
    }
    if (palette) {
      localStorage.setItem(USER_PALETTE_OVERRIDE_KEY, palette);
    } else if (palette === null) {
      localStorage.removeItem(USER_PALETTE_OVERRIDE_KEY);
    }
  } catch {
    // ignore
  }
}

export function resolveSystemTheme(cfg: UiExperienceConfig, nowMs = Date.now()): ThemeId {
  const pool = getOrderedEnabledThemes(cfg);
  if (cfg.themeRotationMode === 'manual' || pool.length === 1) {
    return pool.includes(cfg.defaultTheme) ? cfg.defaultTheme : pool[0];
  }
  const bucket = getTimeBucket(cfg.themeRotationInterval, nowMs);
  if (cfg.themeRotationMode === 'scheduled_ordered') {
    return pool[Math.abs(bucket) % pool.length];
  }
  const idx = stableHash(`theme:${bucket}`) % pool.length;
  return pool[idx];
}

export function pickRandomPaletteForTheme(
  themeId: ThemeId,
  excludePaletteId?: string | null
): string {
  const def = getThemeDefinition(themeId);
  if (def.palettes.length <= 1) return def.palettes[0].id;
  const candidates = excludePaletteId
    ? def.palettes.filter((p) => p.id !== excludePaletteId)
    : def.palettes;
  const pool = candidates.length > 0 ? candidates : def.palettes;
  return pool[Math.floor(Math.random() * pool.length)].id;
}

export function pickRandomThemeAndPalette(
  cfg: UiExperienceConfig,
  excludeThemeId?: ThemeId | null,
  excludePaletteId?: string | null
): { theme: ThemeId; paletteId: string } {
  const pool = getOrderedEnabledThemes(cfg);
  const themeCandidates =
    pool.length > 1 && excludeThemeId ? pool.filter((id) => id !== excludeThemeId) : pool;
  const chosenTheme = themeCandidates[Math.floor(Math.random() * themeCandidates.length)] || pool[0];
  const chosenPalette = pickRandomPaletteForTheme(
    chosenTheme,
    chosenTheme === excludeThemeId ? excludePaletteId : null
  );
  return { theme: chosenTheme, paletteId: chosenPalette };
}

export function resolveEffectiveThemeAndPalette(
  cfg: UiExperienceConfig,
  userOverrideTheme: ThemeId | null,
  userOverridePalette: string | null,
  nowMs = Date.now()
): {
  theme: ThemeId;
  paletteId: string;
  isUserOverride: boolean;
  systemTheme: ThemeId;
} {
  const systemTheme = resolveSystemTheme(cfg, nowMs);
  const canUseOverride =
    Boolean(userOverrideTheme) && cfg.enabledThemes.includes(userOverrideTheme as ThemeId);
  const theme = canUseOverride ? (userOverrideTheme as ThemeId) : systemTheme;
  const def = getThemeDefinition(theme);
  const validPaletteIds = new Set(def.palettes.map((p) => p.id));
  const paletteMode = cfg.paletteRotationMode || 'random_with_theme';

  let paletteId = def.palettes[0].id;
  if (canUseOverride && userOverridePalette && validPaletteIds.has(userOverridePalette)) {
    paletteId = userOverridePalette;
  } else if (
    !canUseOverride &&
    def.palettes.length > 1 &&
    (paletteMode === 'scheduled_random' ||
      (paletteMode === 'random_with_theme' && cfg.themeRotationMode !== 'manual'))
  ) {
    const bucket = getTimeBucket(cfg.themeRotationInterval, nowMs);
    const pIdx = stableHash(`palette:${theme}:${bucket}`) % def.palettes.length;
    paletteId = def.palettes[pIdx].id;
  } else if (cfg.defaultPaletteByTheme[theme] && validPaletteIds.has(cfg.defaultPaletteByTheme[theme])) {
    paletteId = cfg.defaultPaletteByTheme[theme];
  }

  return {
    theme,
    paletteId,
    isUserOverride: canUseOverride,
    systemTheme,
  };
}

export function resolveEffectiveSidebar(cfg: UiExperienceConfig, nowMs = Date.now()): SidebarStyleId {
  const pool = cfg.enabledSidebars.length > 0 ? cfg.enabledSidebars : (['classic'] as SidebarStyleId[]);
  if (cfg.sidebarRotationMode === 'manual' || pool.length === 1) {
    return pool.includes(cfg.activeSidebar) ? cfg.activeSidebar : pool[0];
  }
  const bucket = getTimeBucket(cfg.sidebarRotationInterval, nowMs);
  if (cfg.sidebarRotationMode === 'scheduled_ordered') {
    return pool[Math.abs(bucket) % pool.length];
  }
  return pool[stableHash(`sidebar:${bucket}`) % pool.length];
}

export function resolveEffectiveLoader(
  cfg: UiExperienceConfig,
  seed: string | number = 0,
  nowMs = Date.now()
): LoaderStyleId {
  const pool = cfg.enabledLoaders.length > 0 ? cfg.enabledLoaders : (['circle'] as LoaderStyleId[]);
  if (cfg.loaderMode === 'fixed' || pool.length === 1) {
    return pool.includes(cfg.defaultLoader) ? cfg.defaultLoader : pool[0];
  }
  const bucket = getTimeBucket(cfg.loaderInterval, nowMs);
  if (cfg.loaderMode === 'scheduled_random') {
    return pool[stableHash(`loader-sched:${bucket}`) % pool.length];
  }
  return pool[stableHash(`loader-menu:${liveActiveMenuKey}:${seed}:${bucket}`) % pool.length];
}

export function resolveEffectiveButtonStyle(
  cfg: UiExperienceConfig,
  menuKey: string = liveActiveMenuKey,
  nowMs = Date.now()
): ButtonStyleId {
  const pool = cfg.enabledButtonStyles.length > 0 ? cfg.enabledButtonStyles : (['classic'] as ButtonStyleId[]);
  if (cfg.buttonMode === 'fixed' || pool.length === 1) {
    return pool.includes(cfg.defaultButtonStyle) ? cfg.defaultButtonStyle : pool[0];
  }
  const bucket = getTimeBucket(cfg.buttonInterval, nowMs);
  if (cfg.buttonMode === 'scheduled_random') {
    return pool[stableHash(`btn-sched:${bucket}`) % pool.length];
  }
  return pool[stableHash(`btn-menu:${menuKey}:${bucket}`) % pool.length];
}

export function resolveEffectiveToggleStyle(
  cfg: UiExperienceConfig,
  menuKey: string = liveActiveMenuKey,
  seed = '',
  nowMs = Date.now()
): ToggleStyleId {
  const pool =
    cfg.enabledToggleStyles.length > 0
      ? cfg.enabledToggleStyles
      : (['preferences_switch'] as ToggleStyleId[]);
  if (cfg.toggleMode === 'fixed' || pool.length === 1) {
    return pool.includes(cfg.defaultToggleStyle) ? cfg.defaultToggleStyle : pool[0];
  }
  const bucket = getTimeBucket(cfg.toggleInterval, nowMs);
  if (cfg.toggleMode === 'scheduled_random') {
    return pool[stableHash(`tgl-sched:${bucket}`) % pool.length];
  }
  return pool[stableHash(`tgl-menu:${menuKey}:${seed}:${bucket}`) % pool.length];
}

export function getOrderedEnabledFonts(cfg: UiExperienceConfig): FontStyleId[] {
  const enabledList =
    Array.isArray(cfg.enabledFonts) && cfg.enabledFonts.length > 0
      ? cfg.enabledFonts
      : (['inter'] as FontStyleId[]);
  const enabledSet = new Set(enabledList);
  const orderBase = Array.isArray(cfg.fontOrder) ? cfg.fontOrder : ALL_FONT_IDS;
  const ordered = orderBase.filter((id) => enabledSet.has(id));
  for (const id of enabledList) {
    if (!ordered.includes(id)) ordered.push(id);
  }
  return ordered.length > 0 ? ordered : ['inter'];
}

export function resolveEffectiveFont(cfg: UiExperienceConfig, nowMs = Date.now()): FontStyleId {
  const pool = getOrderedEnabledFonts(cfg);
  const mode = cfg.fontRotationMode || 'manual';
  const defFont = cfg.defaultFont || 'inter';
  if (mode === 'manual' || pool.length === 1) {
    return pool.includes(defFont) ? defFont : pool[0];
  }
  const bucket = getTimeBucket(cfg.fontRotationInterval || 'daily', nowMs);
  if (mode === 'scheduled_ordered') {
    return pool[Math.abs(bucket) % pool.length];
  }
  return pool[stableHash(`font:${bucket}`) % pool.length];
}

export function applyFontVariablesToRoot(fontId: FontStyleId): void {
  const root = document.documentElement;
  const def = getFontDefinition(fontId);
  root.setAttribute('data-font', def.id);
  root.style.setProperty('--theme-font-sans', def.cssFamily);
  root.style.setProperty('--theme-font-heading', def.headingFamily);
  root.style.setProperty('--font-sans', def.cssFamily);
  root.style.setProperty('--font-display', def.headingFamily);
  try {
    localStorage.setItem('sapadai_font', def.id);
  } catch {
    // ignore storage quota
  }
}

export function applyPaletteVariablesToRoot(
  theme: ThemeId,
  paletteId: string,
  mode: ColorMode
): void {
  const root = document.documentElement;
  const palette = getThemePalette(theme, paletteId);
  const tokens = mode === 'dark' ? palette.dark : palette.light;

  root.style.setProperty('--accent-primary', tokens.accentPrimary);
  root.style.setProperty('--accent-primary-hover', tokens.accentPrimaryHover);
  root.style.setProperty('--accent-secondary', tokens.accentSecondary);
  root.style.setProperty('--accent-gold', tokens.accentGold);
  root.style.setProperty('--accent-soft', tokens.accentSoft);
  root.style.setProperty('--accent-on-primary', tokens.accentOnPrimary);
  root.style.setProperty('--bg-sidebar', tokens.sidebarBg);
  root.style.setProperty('--bg-sidebar-active', tokens.sidebarActiveBg);
  root.style.setProperty('--text-sidebar', tokens.sidebarText);
  root.style.setProperty('--text-sidebar-muted', tokens.sidebarMuted);
  root.style.setProperty('--border-sidebar', tokens.sidebarBorder);

  const metaTheme = document.querySelector('meta[name="theme-color"]');
  if (metaTheme) {
    metaTheme.setAttribute('content', tokens.themeColorMeta);
  }
}
