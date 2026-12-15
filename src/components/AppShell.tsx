import React, { useEffect, useMemo, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SMOOTH_EASE } from './SmoothTransition';
import {
  ArrowLeft,
  ArrowLeftRight,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  FileSpreadsheet,
  FolderOpen,
  HeartHandshake,
  History,
  Layers,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  RotateCcw,
  Search,
  Settings,
  ShieldCheck,
  SlidersHorizontal,
  TrendingUp,
  UserCog,
  UserPen,
  Users,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import { DEFAULT_BRANDING } from '../services/brandingService';
import type {
  ActiveGroupJobBanner,
  AppBrandingSettings,
  AuthRole,
  ColorMode,
  KelompokDai,
  MenuKey,
  SidebarStyleId,
  ThemeId,
  ToggleStyleId,
  UiExperienceConfig,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { BrandMark, SyariAvatar } from './BrandMark';
import { MobileInstallBanner, PWAInstallControl } from './PWAInstallControl';
import { ThemeControls } from './ThemeControls';
import { formatNumberId, getWhatsAppUrl } from '../utils/formatters';
import { getCanonicalDaiName } from '../utils/kinerjaHelpers';
import {
  KELOMPOK_FILTER_ALL,
  KELOMPOK_FILTER_MY_PJ,
  KELOMPOK_FILTER_UNASSIGNED,
} from '../utils/kelompokHelpers';

interface NavItem {
  key: MenuKey;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: AuthRole[];
  dividerBefore?: boolean;
  sectionTitle?: string;
}

/**
 * Exact Top-to-Bottom Menu Order Requested by User:
 * 1. Beranda
 * 2. SDM
 * 3. Penempatan Dai
 * 4. Akun Dai
 * 5. Profil Dai
 * 6. Laporan Kinerja Dai
 * 7. Kinerja dan Kafalah Dai
 * 8. Tanggungan Kafalah Dai
 * 9. Perizinan Dai
 * 10. Dokumen
 * 11. Admin & Muslimah (Super Admin)
 * 12. Pengaturan (Super Admin — paling bawah sekali)
 */
export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Beranda',
    icon: LayoutDashboard,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'sdm',
    label: 'SDM',
    icon: Users,
    roles: ['super_admin', 'admin', 'admin_muslimah'],
  },
  {
    key: 'penempatan',
    label: 'Penempatan',
    icon: MapPin,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'akun',
    label: 'Akun',
    icon: UserCog,
    roles: ['super_admin', 'dai', 'daiyah'],
  },
  {
    key: 'profil',
    label: 'Profil',
    icon: UserPen,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'laporan',
    label: 'Laporan Kinerja',
    icon: FileSpreadsheet,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    dividerBefore: true,
    sectionTitle: 'Kinerja, Kafalah & Layanan',
  },
  {
    key: 'verifikasi_laporan',
    label: 'Verifikasi Laporan',
    icon: ShieldCheck,
    roles: ['super_admin', 'admin', 'admin_muslimah'],
  },
  {
    key: 'tren_kinerja',
    label: 'Tren & Nilai Kinerja',
    icon: TrendingUp,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'tanggungan_kafalah',
    label: 'Tanggungan Kafalah',
    icon: HeartHandshake,
    roles: ['super_admin', 'admin', 'admin_muslimah'],
  },
  {
    key: 'kinerja_kafalah',
    label: 'Kafalah',
    icon: Wallet,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'perizinan',
    label: 'Perizinan',
    icon: CalendarClock,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'rekening_berkah',
    label: 'Rekening Berkah',
    icon: CreditCard,
    roles: ['super_admin'],
  },
  {
    key: 'dokumen',
    label: 'Dokumen',
    icon: FolderOpen,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
  },
  {
    key: 'bobot_kinerja',
    label: 'Bobot & Level Kinerja',
    icon: SlidersHorizontal,
    roles: ['super_admin'],
    dividerBefore: true,
    sectionTitle: 'Administrasi Sistem',
  },
  {
    key: 'riwayat_aktivitas',
    label: 'Riwayat Aktivitas',
    icon: History,
    roles: ['super_admin'],
  },
  {
    key: 'manajemen_admin',
    label: 'Admin',
    icon: ShieldCheck,
    roles: ['super_admin'],
  },
  {
    key: 'konfigurasi_gas',
    label: 'Pengaturan',
    icon: Settings,
    roles: ['super_admin'],
  },
];

export const ROLE_LABELS: Record<UserRole, string> = {
  public: 'Publik',
  super_admin: 'Super Admin',
  admin: 'Admin (Ikhwan)',
  admin_muslimah: 'Admin Muslimah',
  dai: 'Dai Utusan',
  daiyah: 'Daiyah Utusan',
};

interface AppShellProps {
  role: AuthRole;
  currentUser: UserAccount;
  branding?: AppBrandingSettings;
  activeMenu: MenuKey;
  onSelectMenu: (key: MenuKey) => void;
  onSwitchOwnRole: (nextRole: AuthRole) => void;
  onOpenRoleSwitcher: () => void;
  onLogoutToPublic: () => void;
  activeGroupJob?: ActiveGroupJobBanner | null;
  theme: ThemeId;
  paletteId?: string;
  isUserOverride?: boolean;
  systemTheme?: ThemeId;
  setTheme: (t: ThemeId, paletteId?: string) => void;
  setPalette?: (paletteId: string) => void;
  clearUserThemeOverride?: () => void;
  mode: ColorMode;
  toggleMode: () => void;
  sidebarStyle?: SidebarStyleId;
  uiConfig?: UiExperienceConfig;
  activeToggleStyle?: ToggleStyleId;
  kelompokList?: KelompokDai[];
  myPjKelompoks?: KelompokDai[];
  activeKelompokFilter?: string;
  onChangeKelompokFilter?: (val: string) => void;
  totalRoleScopedCount?: number;
  filteredScopedCount?: number;
  children: React.ReactNode;
}

const KELOMPOK_FILTER_MENUS: Set<MenuKey> = new Set<MenuKey>([
  'dashboard',
  'sdm',
  'penempatan',
  'akun',
  'profil',
  'laporan',
  'status_laporan',
  'verifikasi_laporan',
  'tren_kinerja',
  'tanggungan_kafalah',
  'kinerja_kafalah',
  'perizinan',
  'rekening_berkah',
  'kelola_akun',
  'riwayat_aktivitas',
]);

export const AppShell: React.FC<AppShellProps> = ({
  role,
  currentUser,
  branding = DEFAULT_BRANDING,
  activeMenu,
  onSelectMenu,
  onSwitchOwnRole,
  onOpenRoleSwitcher,
  onLogoutToPublic,
  activeGroupJob,
  theme,
  paletteId,
  isUserOverride,
  systemTheme,
  setTheme,
  setPalette,
  clearUserThemeOverride,
  mode,
  toggleMode,
  sidebarStyle = 'classic',
  uiConfig,
  activeToggleStyle,
  kelompokList = [],
  myPjKelompoks = [],
  activeKelompokFilter = KELOMPOK_FILTER_ALL,
  onChangeKelompokFilter,
  totalRoleScopedCount = 0,
  filteredScopedCount = 0,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [sidebarHidden, setSidebarHidden] = useState<boolean>(() => {
    try {
      return localStorage.getItem('sapadai_sidebar_hidden') === '1';
    } catch {
      return false;
    }
  });
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const [sidebarSearch, setSidebarSearch] = useState('');
  const [drillGroupId, setDrillGroupId] = useState<string | null>(null);
  const [activeWorkspaceId, setActiveWorkspaceId] = useState<string>('utama');
  const roleMenuRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  const toggleSidebarHidden = () => {
    setSidebarHidden((prev) => {
      const next = !prev;
      try {
        localStorage.setItem('sapadai_sidebar_hidden', next ? '1' : '0');
      } catch {
        // ignore
      }
      return next;
    });
  };

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const visibleItems = useMemo(
    () => SIDEBAR_NAV_ITEMS.filter((item) => item.roles.includes(role)),
    [role]
  );

  // Semantic menu groups derived cleanly from visibleItems for Drill-Down & Workspaces sidebars
  const navGroups = useMemo(() => {
    const groups: {
      id: string;
      title: string;
      shortTitle: string;
      icon: React.FC<{ className?: string }>;
      items: NavItem[];
    }[] = [];

    const classify = (item: NavItem): { id: string; title: string; shortTitle: string; icon: React.FC<{ className?: string }> } => {
      if (
        item.key === 'dashboard' ||
        item.key === 'sdm' ||
        item.key === 'penempatan' ||
        item.key === 'akun' ||
        item.key === 'profil'
      ) {
        return { id: 'utama', title: 'Utama & Profil SDM', shortTitle: 'Utama', icon: LayoutDashboard };
      }
      if (
        item.key === 'laporan' ||
        item.key === 'verifikasi_laporan' ||
        item.key === 'tren_kinerja' ||
        item.key === 'kinerja_kafalah' ||
        item.key === 'tanggungan_kafalah' ||
        item.key === 'bobot_kinerja'
      ) {
        return { id: 'kinerja', title: 'Kinerja & Kafalah', shortTitle: 'Kinerja', icon: Wallet };
      }
      if (
        item.key === 'perizinan' ||
        item.key === 'rekening_berkah' ||
        item.key === 'dokumen' ||
        item.key === 'narahubung'
      ) {
        return { id: 'layanan', title: 'Layanan & Arsip', shortTitle: 'Layanan', icon: FolderOpen };
      }
      return { id: 'sistem', title: 'Administrasi & Sistem', shortTitle: 'Sistem', icon: Settings };
    };

    for (const item of visibleItems) {
      const meta = classify(item);
      let existing = groups.find((g) => g.id === meta.id);
      if (!existing) {
        existing = { ...meta, items: [] };
        groups.push(existing);
      }
      existing.items.push(item);
    }
    return groups;
  }, [visibleItems]);

  // Keep active workspace synced when activeMenu changes externally
  useEffect(() => {
    const owner = navGroups.find((g) => g.items.some((i) => i.key === activeMenu));
    if (owner) {
      setActiveWorkspaceId(owner.id);
    }
  }, [activeMenu, navGroups]);

  // Keyboard shortcut "/" focuses search when sidebarStyle === 'search'
  useEffect(() => {
    if (sidebarStyle !== 'search') return;
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      if (e.key === '/') {
        e.preventDefault();
        searchInputRef.current?.focus();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [sidebarStyle]);

  const getRoleNavLabel = (item: NavItem): string => item.label;

  const activeNav = visibleItems.find((i) => i.key === activeMenu) || visibleItems[0];
  const isPrimarySuperAdmin =
    (currentUser.id || '').trim().toUpperCase() === 'SDI140420260100';
  const ownRoles: AuthRole[] = isPrimarySuperAdmin
    ? ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah']
    : Array.isArray(currentUser.roles) && currentUser.roles.length > 0
      ? currentUser.roles
      : [currentUser.role];

  // Mobile quick bottom nav (4 daily items + Menu drawer trigger)
  const mobileQuickKeys: MenuKey[] =
    role === 'super_admin'
      ? ['dashboard', 'sdm', 'verifikasi_laporan', 'konfigurasi_gas']
      : role === 'dai' || role === 'daiyah'
        ? ['dashboard', 'laporan', 'kinerja_kafalah', 'perizinan']
        : ['dashboard', 'sdm', 'laporan', 'verifikasi_laporan'];

  const renderSidebarBody = (isMobile = false) => {
    const isMini = collapsed && !isMobile;
    return (
      <div className="flex h-full min-h-0 flex-col overflow-hidden">
        {/* Brand Header — Tombol ciutkan/perluas selalu di atas, tidak pernah pindah ke bawah */}
        <div
          className={`flex items-center justify-between gap-2 h-16 border-b shrink-0 ${
            isMini ? 'px-2 flex-col justify-center gap-1 py-1.5 h-auto' : 'px-4'
          }`}
          style={{ borderColor: 'var(--border-sidebar)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark
              size={isMini ? 30 : 34}
              logoUrl={branding.logoDataUrl}
              shortLabel={branding.appShortName}
              alt={branding.appName}
            />
            {!isMini && (
              <div className="min-w-0">
                <div
                  className="text-sm font-extrabold tracking-tight truncate"
                  style={{ color: 'var(--text-sidebar)' }}
                >
                  {branding.appName || 'SAPADAI'}
                </div>
                <div
                  className="text-[10px] font-medium truncate"
                  style={{ color: 'var(--text-sidebar-muted)' }}
                >
                  {branding.appSubtitle || 'Wahdah Islamiyah'}
                </div>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer transition-colors"
              aria-label="Tutup menu navigasi"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setCollapsed((c) => !c)}
              className={`inline-flex items-center justify-center rounded-lg border transition-all cursor-pointer hover:scale-105 ${
                isMini ? 'w-9 h-7 mt-0.5' : 'h-8 w-8'
              }`}
              style={{
                borderColor: 'var(--border-sidebar)',
                backgroundColor: 'rgba(255,255,255,0.08)',
                color: 'var(--text-sidebar)',
              }}
              title={isMini ? 'Perluas Menu Kiri' : 'Ciutkan Menu Kiri'}
              aria-label={isMini ? 'Perluas Menu Kiri' : 'Ciutkan Menu Kiri'}
            >
              {isMini ? (
                <ChevronRight className="h-4 w-4" />
              ) : (
                <ChevronLeft className="h-4 w-4" />
              )}
            </button>
          )}
        </div>

        {/* Multi-Role Quick Switch Inside Sidebar (when ID holds multiple roles) */}
        {!isMini && ownRoles.length > 1 && (
          <div className="px-3 pt-3">
            <div
              className="rounded-xl p-2 border"
              style={{
                borderColor: 'var(--border-sidebar)',
                backgroundColor: 'rgba(255,255,255,0.05)',
              }}
            >
              <div
                className="text-[10px] font-semibold mb-1.5 px-1"
                style={{ color: 'var(--text-sidebar-muted)' }}
              >
                Pindah Peran ({currentUser.id})
              </div>
              <div className="flex flex-wrap gap-1">
                {ownRoles.map((r) => {
                  const isActive = role === r;
                  return (
                    <button
                      key={r}
                      type="button"
                      onClick={() => {
                        onSwitchOwnRole(r);
                        if (isMobile) setMobileOpen(false);
                      }}
                      className="rounded-lg px-2 py-1 text-[11px] font-semibold transition-colors cursor-pointer whitespace-nowrap"
                      style={{
                        backgroundColor: isActive ? 'var(--bg-sidebar-active)' : 'transparent',
                        color: isActive ? 'var(--text-sidebar-active)' : 'var(--text-sidebar-muted)',
                      }}
                    >
                      {ROLE_LABELS[r].replace(' (Ikhwan)', '').replace(' Utusan', '')}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        )}

        {/* Navigation Links — Supports 5 Super Admin-Controlled Sidebar Styles */}
        {(() => {
          const handleNavPick = (key: MenuKey) => {
            onSelectMenu(key);
            setMobileOpen(false);
          };

          // 1. SEARCH-FIRST SIDEBAR
          if (sidebarStyle === 'search' && !isMini) {
            const q = sidebarSearch.trim().toLowerCase();
            const filtered = q
              ? visibleItems.filter((item) =>
                  getRoleNavLabel(item).toLowerCase().includes(q)
                )
              : visibleItems;

            return (
              <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
                <div className="px-3 pt-3 pb-2 shrink-0">
                  <div
                    className="flex items-center gap-2 rounded-xl px-2.5 h-9 border"
                    style={{
                      backgroundColor: 'rgba(255,255,255,0.08)',
                      borderColor: 'var(--border-sidebar)',
                    }}
                  >
                    <Search className="h-3.5 w-3.5 shrink-0" style={{ color: 'var(--text-sidebar-muted)' }} />
                    <input
                      ref={searchInputRef}
                      type="text"
                      value={sidebarSearch}
                      onChange={(e) => setSidebarSearch(e.target.value)}
                      placeholder="Cari menu... (tekan /)"
                      className="w-full bg-transparent text-xs focus:outline-none placeholder:opacity-70"
                      style={{ color: 'var(--text-sidebar)' }}
                    />
                    {sidebarSearch && (
                      <button
                        type="button"
                        onClick={() => setSidebarSearch('')}
                        className="p-0.5 rounded hover:bg-white/10 cursor-pointer"
                        aria-label="Hapus pencarian"
                      >
                        <X className="h-3 w-3" style={{ color: 'var(--text-sidebar-muted)' }} />
                      </button>
                    )}
                  </div>
                </div>
                <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 pb-3 space-y-1">
                  {filtered.length === 0 ? (
                    <div
                      className="px-3 py-6 text-center text-xs"
                      style={{ color: 'var(--text-sidebar-muted)' }}
                    >
                      Menu &ldquo;{sidebarSearch}&rdquo; tidak ditemukan.
                    </div>
                  ) : (
                    filtered.map((item) => {
                      const Icon = item.icon;
                      const active = activeMenu === item.key;
                      const labelOverride = getRoleNavLabel(item);
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleNavPick(item.key)}
                          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                            color: active ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                          }}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{labelOverride}</span>
                        </button>
                      );
                    })
                  )}
                </nav>
              </div>
            );
          }

          // 2. DRILL-DOWN SIDEBAR
          if (sidebarStyle === 'drilldown' && !isMini) {
            const activeDrillGroup = drillGroupId
              ? navGroups.find((g) => g.id === drillGroupId) || null
              : null;

            return (
              <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1.5">
                {!activeDrillGroup ? (
                  <>
                    <div
                      className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider flex items-center gap-1.5"
                      style={{ color: 'var(--text-sidebar-muted)' }}
                    >
                      <Layers className="h-3 w-3" />
                      Kategori Navigasi
                    </div>
                    {navGroups.map((grp) => {
                      const GrpIcon = grp.icon;
                      const hasActiveChild = grp.items.some((i) => i.key === activeMenu);
                      return (
                        <button
                          key={grp.id}
                          type="button"
                          onClick={() => setDrillGroupId(grp.id)}
                          className="w-full flex items-center justify-between gap-2.5 rounded-xl px-3 py-3 text-left transition-all cursor-pointer border"
                          style={{
                            backgroundColor: hasActiveChild
                              ? 'var(--bg-sidebar-active)'
                              : 'rgba(255,255,255,0.04)',
                            borderColor: hasActiveChild
                              ? 'rgba(255,255,255,0.22)'
                              : 'var(--border-sidebar)',
                            color: 'var(--text-sidebar)',
                          }}
                        >
                          <div className="flex items-center gap-2.5 min-w-0">
                            <GrpIcon className="h-4 w-4 shrink-0" />
                            <div className="min-w-0">
                              <div className="text-xs font-bold truncate">{grp.title}</div>
                              <div
                                className="text-[10px] truncate"
                                style={{ color: 'var(--text-sidebar-muted)' }}
                              >
                                {grp.items.length} menu
                              </div>
                            </div>
                          </div>
                          <ChevronRight className="h-4 w-4 shrink-0 opacity-75" />
                        </button>
                      );
                    })}
                  </>
                ) : (
                  <div className="space-y-1.5">
                    <button
                      type="button"
                      onClick={() => setDrillGroupId(null)}
                      className="w-full flex items-center gap-2 rounded-xl px-3 py-2 text-xs font-bold transition-colors cursor-pointer border mb-2"
                      style={{
                        borderColor: 'var(--border-sidebar)',
                        backgroundColor: 'rgba(255,255,255,0.07)',
                        color: 'var(--text-sidebar)',
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">Semua Kategori</span>
                    </button>
                    <div
                      className="px-2 pb-1 text-[10px] font-bold uppercase tracking-wider"
                      style={{ color: 'var(--text-sidebar-muted)' }}
                    >
                      {activeDrillGroup.title}
                    </div>
                    {activeDrillGroup.items.map((item) => {
                      const Icon = item.icon;
                      const active = activeMenu === item.key;
                      return (
                        <button
                          key={item.key}
                          type="button"
                          onClick={() => handleNavPick(item.key)}
                          className="w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                          style={{
                            backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                            color: active ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                          }}
                        >
                          <Icon className="h-4 w-4 shrink-0" />
                          <span className="truncate">{getRoleNavLabel(item)}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </nav>
            );
          }

          // 3. WORKSPACES SIDEBAR (Dual-pane Icon Rail + Contextual Submenu)
          if (sidebarStyle === 'workspaces' && !isMini) {
            const currentWs =
              navGroups.find((g) => g.id === activeWorkspaceId) || navGroups[0];

            return (
              <div className="flex-1 min-h-0 flex overflow-hidden">
                {/* Left Workspace Rail */}
                <div
                  className="w-13 shrink-0 border-r py-2.5 flex flex-col items-center gap-2 overflow-y-auto"
                  style={{
                    borderColor: 'var(--border-sidebar)',
                    backgroundColor: 'rgba(0,0,0,0.16)',
                  }}
                >
                  {navGroups.map((grp) => {
                    const GrpIcon = grp.icon;
                    const wsActive = currentWs?.id === grp.id;
                    return (
                      <button
                        key={grp.id}
                        type="button"
                        onClick={() => setActiveWorkspaceId(grp.id)}
                        title={grp.title}
                        className="h-10 w-10 rounded-xl flex flex-col items-center justify-center gap-0.5 transition-all cursor-pointer border"
                        style={{
                          backgroundColor: wsActive ? 'var(--bg-sidebar-active)' : 'transparent',
                          borderColor: wsActive ? 'rgba(255,255,255,0.28)' : 'transparent',
                          color: wsActive ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                        }}
                      >
                        <GrpIcon className="h-4 w-4 shrink-0" />
                      </button>
                    );
                  })}
                </div>
                {/* Right Workspace Items */}
                <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-2.5 py-3 space-y-1">
                  {currentWs && (
                    <div
                      className="px-2 pb-1.5 text-[10px] font-bold uppercase tracking-wider truncate"
                      style={{ color: 'var(--text-sidebar-muted)' }}
                    >
                      {currentWs.title}
                    </div>
                  )}
                  {(currentWs?.items || []).map((item) => {
                    const Icon = item.icon;
                    const active = activeMenu === item.key;
                    return (
                      <button
                        key={item.key}
                        type="button"
                        onClick={() => handleNavPick(item.key)}
                        className="w-full flex items-center gap-2.5 rounded-xl px-2.5 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap"
                        style={{
                          backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                          color: active ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                        }}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        <span className="truncate">{getRoleNavLabel(item)}</span>
                      </button>
                    );
                  })}
                </nav>
              </div>
            );
          }

          // 4. 3D STACK SIDEBAR
          if (sidebarStyle === 'stack3d') {
            return (
              <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1.5">
                {visibleItems.map((item) => {
                  const Icon = item.icon;
                  const active = activeMenu === item.key;
                  const labelOverride = getRoleNavLabel(item);

                  return (
                    <React.Fragment key={item.key}>
                      {item.dividerBefore && (
                        <div
                          className="my-2 pt-2 border-t"
                          style={{ borderColor: 'var(--border-sidebar)' }}
                        >
                          {!isMini && item.sectionTitle && (
                            <div
                              className="px-2 mb-1 text-[10px] font-bold uppercase tracking-wider"
                              style={{ color: 'var(--text-sidebar-muted)' }}
                            >
                              {item.sectionTitle}
                            </div>
                          )}
                        </div>
                      )}
                      <button
                        type="button"
                        data-active={active ? 'true' : 'false'}
                        title={isMini ? labelOverride : undefined}
                        onClick={() => handleNavPick(item.key)}
                        className={`sidebar-stack3d-item w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold cursor-pointer whitespace-nowrap border ${
                          isMini ? 'justify-center px-2' : ''
                        }`}
                        style={{
                          backgroundColor: active
                            ? 'var(--bg-sidebar-active)'
                            : 'rgba(255,255,255,0.04)',
                          borderColor: active
                            ? 'rgba(255,255,255,0.26)'
                            : 'rgba(255,255,255,0.08)',
                          color: active ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                        }}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!isMini && <span className="truncate">{labelOverride}</span>}
                      </button>
                    </React.Fragment>
                  );
                })}
              </nav>
            );
          }

          // 5. CLASSIC SIDEBAR (DEFAULT)
          return (
            <nav className="flex-1 min-h-0 overflow-y-auto overscroll-contain px-3 py-3 space-y-1">
              {visibleItems.map((item) => {
                const Icon = item.icon;
                const active = activeMenu === item.key;
                const labelOverride = getRoleNavLabel(item);

                return (
                  <React.Fragment key={item.key}>
                    {item.dividerBefore && (
                      <div
                        className="my-2.5 pt-2.5 border-t"
                        style={{ borderColor: 'var(--border-sidebar)' }}
                      >
                        {!isMini && item.sectionTitle && (
                          <div
                            className="px-3 mb-1.5 text-[10px] font-semibold uppercase tracking-wider"
                            style={{ color: 'var(--text-sidebar-muted)' }}
                          >
                            {item.sectionTitle}
                          </div>
                        )}
                      </div>
                    )}
                    <button
                      type="button"
                      title={isMini ? labelOverride : undefined}
                      onClick={() => handleNavPick(item.key)}
                      className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                        isMini ? 'justify-center px-2' : ''
                      }`}
                      style={{
                        backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                        color: active ? 'var(--text-sidebar)' : 'var(--text-sidebar-muted)',
                      }}
                    >
                      <Icon className="h-4 w-4 shrink-0" />
                      {!isMini && <span className="truncate">{labelOverride}</span>}
                    </button>
                  </React.Fragment>
                );
              })}
            </nav>
          );
        })()}

        {/* Footer Actions inside Sidebar */}
        <div
          className="p-3 border-t space-y-2 shrink-0"
          style={{ borderColor: 'var(--border-sidebar)' }}
        >
          <PWAInstallControl variant="sidebar" collapsed={isMini} />
          <button
            type="button"
            onClick={() => {
              setMobileOpen(false);
              onLogoutToPublic();
            }}
            title="Keluar (Log Out)"
            className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-red-500/15 transition-colors cursor-pointer whitespace-nowrap text-red-500 dark:text-red-400 ${
              isMini ? 'justify-center px-2' : ''
            }`}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isMini && <span>Keluar</span>}
          </button>
        </div>
      </div>
    );
  };

  const expandedDesktopWidth = sidebarStyle === 'workspaces' ? 'w-[288px]' : 'w-[258px]';

  return (
    <div className="min-h-screen flex">
      {/* Desktop Collapsible & Hideable Left Sidebar */}
      {!sidebarHidden && (
        <aside
          className={`hidden lg:flex flex-col surface-sidebar sticky top-0 h-screen max-h-screen overflow-hidden shrink-0 transition-[width] duration-200 ${
            collapsed ? 'w-[76px]' : expandedDesktopWidth
          }`}
        >
          {renderSidebarBody(false)}
        </aside>
      )}

      {/* Mobile Slide-Out Drawer (Smooth Glide) */}
      <AnimatePresence>
        {mobileOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.22, ease: SMOOTH_EASE }}
              className="fixed inset-0 bg-black/55 backdrop-blur-xs"
              onClick={() => setMobileOpen(false)}
              aria-hidden="true"
            />
            <motion.aside
              initial={{ x: -290 }}
              animate={{ x: 0 }}
              exit={{ x: -290 }}
              transition={{ duration: 0.28, ease: SMOOTH_EASE }}
              className="relative z-10 w-[280px] max-w-[85vw] h-full max-h-screen flex flex-col overflow-hidden surface-sidebar shadow-2xl"
            >
              {renderSidebarBody(true)}
            </motion.aside>
          </div>
        )}
      </AnimatePresence>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0">
        {/* Top Bar */}
        <header
          className="sticky top-0 z-30 h-14 sm:h-16 border-b px-3 sm:px-5 flex items-center justify-between gap-3"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-2.5 sm:gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-xl border cursor-pointer shrink-0 transition-all active:scale-95"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--accent-soft)',
                color: 'var(--accent-primary)',
              }}
              aria-label="Buka menu navigasi"
              title="Tampilkan Menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={toggleSidebarHidden}
              className="hidden lg:inline-flex h-9 items-center gap-2 rounded-xl border px-3 text-xs font-semibold cursor-pointer shrink-0 transition-all hover:shadow-xs active:scale-[0.98]"
              style={{
                borderColor: sidebarHidden ? 'var(--accent-primary)' : 'var(--border-subtle)',
                backgroundColor: sidebarHidden ? 'var(--accent-soft)' : 'var(--bg-surface-muted)',
                color: sidebarHidden ? 'var(--accent-primary)' : 'var(--text-primary)',
              }}
              aria-label={sidebarHidden ? 'Tampilkan menu kiri' : 'Sembunyikan menu kiri'}
              title={sidebarHidden ? 'Tampilkan Menu Kiri' : 'Sembunyikan Menu Kiri'}
            >
              {sidebarHidden ? (
                <>
                  <PanelLeftOpen className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">Tampilkan Menu</span>
                </>
              ) : (
                <>
                  <PanelLeftClose className="h-4 w-4 shrink-0" />
                  <span className="hidden xl:inline">Sembunyikan Menu</span>
                </>
              )}
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                <span>{branding.appShortName || branding.appName || 'SAPADAI'}</span>
                <span>/</span>
                <span className="font-semibold truncate" style={{ color: 'var(--text-primary)' }}>
                  {activeNav ? getRoleNavLabel(activeNav) : 'Beranda'}
                </span>
              </div>
              <p className="hidden sm:block text-[11px] truncate" style={{ color: 'var(--text-muted)' }}>
                {ROLE_LABELS[role]} · {currentUser.id}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
            <PWAInstallControl variant="topbar" />
            <ThemeControls
              theme={theme}
              paletteId={paletteId}
              isUserOverride={isUserOverride}
              systemTheme={systemTheme}
              setTheme={setTheme}
              setPalette={setPalette}
              clearUserThemeOverride={clearUserThemeOverride}
              mode={mode}
              toggleMode={toggleMode}
              uiConfig={uiConfig}
              activeToggleStyle={activeToggleStyle}
            />

            {/* Account & Instant Multi-Role Dropdown */}
            <div className="relative" ref={roleMenuRef}>
              <button
                type="button"
                onClick={() => setRoleMenuOpen((o) => !o)}
                className="inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
                title="Menu Akun, Pindah Role & Keluar"
              >
                <SyariAvatar
                  name={getCanonicalDaiName(currentUser)}
                  gender={currentUser.gender}
                  size="sm"
                />
                <span className="hidden xl:inline max-w-[140px] truncate">
                  {ROLE_LABELS[role]}
                </span>
                <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
              </button>

              <AnimatePresence>
                {roleMenuOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: -8, scale: 0.97 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: -6, scale: 0.97 }}
                    transition={{ duration: 0.18, ease: SMOOTH_EASE }}
                    className="surface-card absolute right-0 mt-2 w-64 p-2.5 z-50 shadow-xl space-y-2"
                  >
                    <div className="px-2 py-1 border-b" style={{ borderColor: 'var(--border-subtle)' }}>
                      <div className="text-xs font-bold truncate" style={{ color: 'var(--text-primary)' }}>
                        {getCanonicalDaiName(currentUser)}
                      </div>
                      <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        ID: {currentUser.id}
                      </div>
                    </div>

                    {ownRoles.length > 1 && (
                      <div>
                        <div className="px-2 pb-1 text-[10px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                          Pindah Akses Role ID Ini
                        </div>
                        <div className="space-y-1">
                          {ownRoles.map((r) => (
                            <button
                              key={r}
                              type="button"
                              onClick={() => {
                                onSwitchOwnRole(r);
                                setRoleMenuOpen(false);
                              }}
                              className="w-full flex items-center justify-between rounded-lg px-2.5 py-2 text-xs font-semibold cursor-pointer text-left transition-colors"
                              style={{
                                backgroundColor: role === r ? 'var(--accent-soft)' : 'transparent',
                                color: role === r ? 'var(--accent-primary)' : 'var(--text-primary)',
                              }}
                            >
                              <span>{ROLE_LABELS[r]}</span>
                              {role === r && <span className="text-[10px]">Aktif</span>}
                            </button>
                          ))}
                        </div>
                      </div>
                    )}

                    <div className="pt-1 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setRoleMenuOpen(false);
                          onOpenRoleSwitcher();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold cursor-pointer hover:opacity-80"
                        style={{ color: 'var(--text-secondary)' }}
                      >
                        <ArrowLeftRight className="h-3.5 w-3.5" />
                        <span>Ganti Akun / Portal Login</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setRoleMenuOpen(false);
                          onLogoutToPublic();
                        }}
                        className="w-full flex items-center gap-2 rounded-lg px-2.5 py-2 text-xs font-semibold cursor-pointer text-red-600 dark:text-red-400 hover:bg-red-500/10"
                      >
                        <LogOut className="h-3.5 w-3.5" />
                        <span>Keluar (Log Out)</span>
                      </button>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>

            {/* Direct 1-Click Logout Button */}
            <button
              type="button"
              onClick={onLogoutToPublic}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer text-red-600 dark:text-red-400 hover:bg-red-500/10"
              style={{
                borderColor: 'var(--border-subtle)',
                backgroundColor: 'var(--bg-surface-muted)',
              }}
              title="Keluar dari akun"
            >
              <LogOut className="h-3.5 w-3.5" />
              <span className="hidden md:inline">Keluar</span>
            </button>
          </div>
        </header>

        {/* Live Background Group Creation Progress Banner */}
        <AnimatePresence>
          {role === 'super_admin' && activeGroupJob?.running && activeMenu !== 'grup_wa' && (
            <motion.div
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -10 }}
              transition={{ duration: 0.24, ease: SMOOTH_EASE }}
              className="border-b px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-3 text-xs"
              style={{
                backgroundColor: 'var(--accent-soft)',
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                <UsersRound className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span className="font-semibold truncate">
                  Pembuatan Grup &quot;{activeGroupJob.groupName}&quot; berjalan: {activeGroupJob.processed}/
                  {activeGroupJob.total}
                </span>
              </div>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Compact 1-Tap Mobile PWA Install Banner (Android Chrome & iOS Safari) */}
        <MobileInstallBanner />

        {/* Active Module Viewport — Dimaksimalkan ~98% lebar layar dengan margin tipis proporsional */}
        <main className="flex-1 px-2 sm:px-3 lg:px-4 py-3 pb-24 lg:pb-6 w-full max-w-[99%] mx-auto">
          {/* Global Filter Kelompok Dai (PJ Dai) Bar — tampil di seluruh menu data Dai untuk Super Admin, Admin & Admin Muslimah */}
          {(role === 'super_admin' || role === 'admin' || role === 'admin_muslimah') &&
            KELOMPOK_FILTER_MENUS.has(activeMenu) &&
            onChangeKelompokFilter && (() => {
              const myPjIdSet = new Set(myPjKelompoks.map((k) => k.id));
              const otherKelompoks = kelompokList.filter((k) => !myPjIdSet.has(k.id));
              const selectedKelompok = kelompokList.find((k) => k.id === activeKelompokFilter) || null;
              const isFiltered = activeKelompokFilter !== KELOMPOK_FILTER_ALL;
              const myDefaultFilter =
                myPjKelompoks.length === 1
                  ? myPjKelompoks[0].id
                  : myPjKelompoks.length > 1
                    ? KELOMPOK_FILTER_MY_PJ
                    : KELOMPOK_FILTER_ALL;
              const isViewingMyPj =
                myPjKelompoks.length > 0 && activeKelompokFilter === myDefaultFilter;

              return (
                <div
                  className="mb-3 rounded-xl border px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                  style={{
                    backgroundColor: isFiltered ? 'var(--accent-soft)' : 'var(--bg-surface)',
                    borderColor: isFiltered ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  }}
                >
                  <div className="flex flex-wrap items-center gap-2 min-w-0 flex-1">
                    <div className="inline-flex items-center gap-1.5 shrink-0">
                      <UsersRound
                        className="h-3.5 w-3.5 shrink-0"
                        style={{ color: 'var(--accent-primary)' }}
                      />
                      <span
                        className="font-bold whitespace-nowrap"
                        style={{ color: 'var(--text-primary)' }}
                      >
                        Kelompok Dai:
                      </span>
                    </div>

                    <select
                      aria-label="Filter Kelompok Dai (PJ Dai)"
                      value={activeKelompokFilter}
                      onChange={(e) => onChangeKelompokFilter(e.target.value)}
                      className="input-field py-1 px-2.5 text-xs font-semibold max-w-full sm:max-w-[300px]"
                      style={{ minHeight: '32px' }}
                    >
                      <option value={KELOMPOK_FILTER_ALL}>
                        Semua Kelompok Dai ({formatNumberId(totalRoleScopedCount)} Dai)
                      </option>
                      {myPjKelompoks.length > 1 && (
                        <option value={KELOMPOK_FILTER_MY_PJ}>
                          ★ Semua Kelompok PJ Saya ({myPjKelompoks.length} Kelompok)
                        </option>
                      )}
                      {myPjKelompoks.length > 0 ? (
                        <>
                          <optgroup label="Kelompok PJ Saya">
                            {myPjKelompoks.map((klp) => (
                              <option key={klp.id} value={klp.id}>
                                ★ {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                              </option>
                            ))}
                          </optgroup>
                          {otherKelompoks.length > 0 && (
                            <optgroup label="Kelompok Dai Lainnya">
                              {otherKelompoks.map((klp) => (
                                <option key={klp.id} value={klp.id}>
                                  {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                                </option>
                              ))}
                            </optgroup>
                          )}
                        </>
                      ) : (
                        kelompokList.map((klp) => (
                          <option key={klp.id} value={klp.id}>
                            {klp.namaKelompok} · PJ {klp.pjNama} ({klp.memberIds.length})
                          </option>
                        ))
                      )}
                      <option value={KELOMPOK_FILTER_UNASSIGNED}>Belum Masuk Kelompok</option>
                    </select>

                    {selectedKelompok && (
                      <div
                        className="hidden md:inline-flex items-center gap-1.5 rounded-lg border px-2 py-0.5 text-[11px] font-medium"
                        style={{
                          backgroundColor: 'var(--bg-surface)',
                          borderColor: 'var(--border-subtle)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        <span>
                          PJ: <strong style={{ color: 'var(--text-primary)' }}>{selectedKelompok.pjNama}</strong>
                        </span>
                        {selectedKelompok.pjWa && (
                          <a
                            href={getWhatsAppUrl(selectedKelompok.pjWa)}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-0.5 font-mono-code font-semibold hover:underline"
                            style={{ color: 'var(--accent-primary)' }}
                            title="Hubungi PJ via WhatsApp"
                          >
                            <MessageCircle className="h-3 w-3" />
                            <span>WA</span>
                          </a>
                        )}
                      </div>
                    )}

                    <span
                      className="text-[11px] font-semibold tabular-nums whitespace-nowrap"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      Menampilkan{' '}
                      <strong style={{ color: 'var(--text-primary)' }}>
                        {formatNumberId(filteredScopedCount)}
                      </strong>
                      {isFiltered ? ` dari ${formatNumberId(totalRoleScopedCount)}` : ''} Dai
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    {myPjKelompoks.length > 0 && !isViewingMyPj && (
                      <button
                        type="button"
                        onClick={() => onChangeKelompokFilter(myDefaultFilter)}
                        className="btn-secondary text-[11px] px-2.5 py-1"
                        style={{
                          borderColor: 'var(--accent-primary)',
                          color: 'var(--accent-primary)',
                          backgroundColor: 'var(--bg-surface)',
                        }}
                      >
                        Kelompok PJ Saya
                      </button>
                    )}
                    {isFiltered && (
                      <button
                        type="button"
                        onClick={() => onChangeKelompokFilter(KELOMPOK_FILTER_ALL)}
                        className="btn-secondary text-[11px] px-2.5 py-1"
                        title="Tampilkan semua Dai tanpa filter kelompok"
                      >
                        <RotateCcw className="h-3 w-3" />
                        <span>Semua</span>
                      </button>
                    )}
                    {role === 'super_admin' && kelompokList.length === 0 && (
                      <button
                        type="button"
                        onClick={() => onSelectMenu('manajemen_admin')}
                        className="btn-secondary text-[11px] px-2.5 py-1"
                        style={{ color: 'var(--accent-primary)' }}
                      >
                        Atur PJ Dai
                      </button>
                    )}
                  </div>
                </div>
              );
            })()}
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar (Safe-Area Aware & Touch Friendly) */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t grid grid-cols-5 backdrop-blur-md shadow-[0_-4px_16px_rgba(0,0,0,0.06)]"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            paddingTop: '0.35rem',
            paddingBottom: 'max(0.45rem, env(safe-area-inset-bottom))',
          }}
          aria-label="Navigasi cepat mobile"
        >
          {mobileQuickKeys.map((k) => {
            const item = visibleItems.find((x) => x.key === k);
            if (!item) return null;
            const Icon = item.icon;
            const active = activeMenu === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => onSelectMenu(item.key)}
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer px-1 py-0.5 transition-transform active:scale-95 min-h-[46px]"
                style={{
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <span
                  className="inline-flex items-center justify-center rounded-full px-3 py-1 transition-colors"
                  style={{
                    backgroundColor: active ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                </span>
                <span className="truncate max-w-full leading-tight">
                  {item.label.split(' ')[0]}
                </span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer px-1 py-0.5 transition-transform active:scale-95 min-h-[46px]"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center justify-center rounded-full px-3 py-1">
              <Menu className="h-4 w-4 shrink-0" />
            </span>
            <span className="leading-tight">Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
