import React, { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { SMOOTH_EASE } from './SmoothTransition';
import {
  Activity,
  ArrowLeftRight,
  Bot,
  CalendarClock,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  Database,
  FileSpreadsheet,
  FolderOpen,
  Gauge,
  LayoutDashboard,
  LogOut,
  Menu,
  PhoneCall,
  PhoneForwarded,
  ShieldCheck,
  UserCog,
  UserPen,
  UsersRound,
  Wallet,
  X,
} from 'lucide-react';
import type {
  ActiveGroupJobBanner,
  AuthRole,
  ColorMode,
  MenuKey,
  ThemeId,
  UserAccount,
  UserRole,
} from '../types/sapadai';
import { BrandMark, SyariAvatar } from './BrandMark';
import { PWAInstallControl } from './PWAInstallControl';
import { ThemeControls } from './ThemeControls';

interface NavItem {
  key: MenuKey;
  label: string;
  icon: React.FC<{ className?: string }>;
  roles: AuthRole[];
  group: 'Utama' | 'Layanan & Administrasi' | 'Tata Kelola' | 'Pusat Kendali Super Admin';
}

export const SIDEBAR_NAV_ITEMS: NavItem[] = [
  {
    key: 'dashboard',
    label: 'Beranda',
    icon: LayoutDashboard,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Utama',
  },
  {
    key: 'akun',
    label: 'Manajemen Akun',
    icon: UserCog,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Utama',
  },
  {
    key: 'profil',
    label: 'Edit Profil',
    icon: UserPen,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Utama',
  },
  {
    key: 'laporan',
    label: 'Laporan Kinerja',
    icon: FileSpreadsheet,
    roles: ['dai', 'daiyah', 'super_admin'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'status_laporan',
    label: 'Status Laporan',
    icon: ClipboardCheck,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'kinerja_kafalah',
    label: 'Kinerja & Kafalah',
    icon: Wallet,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'perizinan',
    label: 'Perizinan & Cuti',
    icon: CalendarClock,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'dokumen',
    label: 'Dokumen',
    icon: FolderOpen,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'narahubung',
    label: 'Narahubung',
    icon: PhoneCall,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Layanan & Administrasi',
  },
  {
    key: 'manajemen_role_sk',
    label: 'Pengaturan Dai & Penempatan',
    icon: ShieldCheck,
    roles: ['super_admin', 'admin', 'admin_muslimah', 'dai', 'daiyah'],
    group: 'Tata Kelola',
  },
  // ==== SUPER ADMIN EXCLUSIVE CONTROL CENTER ====
  {
    key: 'grup_wa',
    label: 'Grup WA & Buat Grup',
    icon: UsersRound,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
  },
  {
    key: 'cek_nomor',
    label: 'Cek Nomor WA',
    icon: PhoneForwarded,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
  },
  {
    key: 'ai_rag',
    label: 'AI RAG & Uji Bot',
    icon: Bot,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
  },
  {
    key: 'kuota_apikey',
    label: 'Kuota & API Key',
    icon: Gauge,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
  },
  {
    key: 'riwayat_log',
    label: 'Riwayat Log Bot',
    icon: Activity,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
  },
  {
    key: 'konfigurasi_gas',
    label: 'Gateway, Bot & Code.gs',
    icon: Database,
    roles: ['super_admin'],
    group: 'Pusat Kendali Super Admin',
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
  activeMenu: MenuKey;
  onSelectMenu: (key: MenuKey) => void;
  onSwitchOwnRole: (nextRole: AuthRole) => void;
  onOpenRoleSwitcher: () => void;
  onLogoutToPublic: () => void;
  activeGroupJob?: ActiveGroupJobBanner | null;
  theme: ThemeId;
  setTheme: (t: ThemeId) => void;
  mode: ColorMode;
  toggleMode: () => void;
  children: React.ReactNode;
}

export const AppShell: React.FC<AppShellProps> = ({
  role,
  currentUser,
  activeMenu,
  onSelectMenu,
  onSwitchOwnRole,
  onOpenRoleSwitcher,
  onLogoutToPublic,
  activeGroupJob,
  theme,
  setTheme,
  mode,
  toggleMode,
  children,
}) => {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [roleMenuOpen, setRoleMenuOpen] = useState(false);
  const roleMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const close = (e: MouseEvent) => {
      if (roleMenuRef.current && !roleMenuRef.current.contains(e.target as Node)) {
        setRoleMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', close);
    return () => document.removeEventListener('mousedown', close);
  }, []);

  const visibleItems = SIDEBAR_NAV_ITEMS.filter((item) => item.roles.includes(role));
  const groups: NavItem['group'][] = [
    'Utama',
    'Layanan & Administrasi',
    'Tata Kelola',
    'Pusat Kendali Super Admin',
  ];

  const getRoleNavLabel = (item: NavItem): string => {
    if (item.key === 'profil' && (role === 'super_admin' || role === 'admin' || role === 'admin_muslimah')) {
      return role === 'admin_muslimah' ? 'Profil Daiyah' : 'Profil Dai & Pribadi';
    }
    if (item.key === 'manajemen_role_sk') {
      if (role === 'super_admin') return 'Pengaturan Dai & Penempatan';
      if (role === 'admin') return 'Daftar Dai & Penempatan';
      if (role === 'admin_muslimah') return 'Daftar Daiyah & Penempatan';
      return 'Penempatan & SK Saya';
    }
    return item.label;
  };

  const activeNav = visibleItems.find((i) => i.key === activeMenu) || visibleItems[0];
  const ownRoles =
    Array.isArray(currentUser.roles) && currentUser.roles.length > 0
      ? currentUser.roles
      : [currentUser.role];

  // Mobile quick bottom nav (4 daily items + Menu drawer trigger)
  const mobileQuickKeys: MenuKey[] =
    role === 'super_admin'
      ? ['dashboard', 'grup_wa', 'cek_nomor', 'ai_rag']
      : role === 'dai' || role === 'daiyah'
        ? ['dashboard', 'laporan', 'status_laporan', 'kinerja_kafalah']
        : ['dashboard', 'status_laporan', 'kinerja_kafalah', 'perizinan'];

  const renderSidebarBody = (isMobile = false) => {
    const isMini = collapsed && !isMobile;
    return (
      <div className="flex h-full flex-col">
        {/* Brand Header */}
        <div
          className={`flex items-center justify-between gap-2 px-4 h-16 border-b shrink-0 ${
            isMini ? 'px-3 justify-center' : ''
          }`}
          style={{ borderColor: 'var(--border-sidebar)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark size={34} />
            {!isMini && (
              <div className="min-w-0">
                <div className="text-sm font-extrabold tracking-tight truncate" style={{ color: 'var(--text-sidebar)' }}>
                  SAPADAI
                </div>
                <div className="text-[10px] font-medium truncate" style={{ color: 'var(--text-sidebar-muted)' }}>
                  Wahdah Islamiyah
                </div>
              </div>
            )}
          </div>
          {isMobile ? (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
              aria-label="Tutup menu navigasi"
            >
              <X className="h-5 w-5" />
            </button>
          ) : (
            !isMini && (
              <button
                type="button"
                onClick={() => setCollapsed(true)}
                className="p-1.5 rounded-lg hover:bg-white/10 cursor-pointer"
                title="Ciutkan Sidebar"
                aria-label="Ciutkan Sidebar"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>
            )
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
              <div className="text-[10px] font-semibold mb-1.5 px-1" style={{ color: 'var(--text-sidebar-muted)' }}>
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

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto px-3 py-4 space-y-5">
          {groups.map((grp) => {
            const grpItems = visibleItems.filter((item) => item.group === grp);
            if (grpItems.length === 0) return null;
            return (
              <div key={grp}>
                {!isMini && (
                  <div
                    className="px-3 mb-2 text-[11px] font-semibold tracking-wide"
                    style={{ color: 'var(--text-sidebar-muted)' }}
                  >
                    {grp}
                  </div>
                )}
                <div className="space-y-1">
                  {grpItems.map((item) => {
                    const Icon = item.icon;
                    const active = activeMenu === item.key;
                    const labelOverride = getRoleNavLabel(item);

                    return (
                      <button
                        key={item.key}
                        type="button"
                        title={isMini ? labelOverride : undefined}
                        onClick={() => {
                          onSelectMenu(item.key);
                          setMobileOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 rounded-xl px-3 py-2.5 text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                          isMini ? 'justify-center px-2' : ''
                        }`}
                        style={{
                          backgroundColor: active ? 'var(--bg-sidebar-active)' : 'transparent',
                          color: active ? 'var(--text-sidebar-active)' : 'var(--text-sidebar)',
                        }}
                      >
                        <Icon className="h-4 w-4 shrink-0" />
                        {!isMini && <span className="truncate">{labelOverride}</span>}
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {/* Footer Actions inside Sidebar */}
        <div
          className="p-3 border-t space-y-2 shrink-0"
          style={{ borderColor: 'var(--border-sidebar)' }}
        >
          {isMini && !isMobile && (
            <button
              type="button"
              onClick={() => setCollapsed(false)}
              className="w-full flex items-center justify-center rounded-xl py-2 hover:bg-white/10 cursor-pointer"
              title="Perluas Sidebar"
              aria-label="Perluas Sidebar"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          )}
          <PWAInstallControl variant="sidebar" collapsed={isMini} />
          <button
            type="button"
            onClick={onLogoutToPublic}
            title="Keluar ke Beranda Publik"
            className={`w-full flex items-center gap-2.5 rounded-xl px-3 py-2 text-xs font-semibold hover:bg-white/10 transition-colors cursor-pointer whitespace-nowrap ${
              isMini ? 'justify-center px-2' : ''
            }`}
            style={{ color: 'var(--text-sidebar-muted)' }}
          >
            <LogOut className="h-4 w-4 shrink-0" />
            {!isMini && <span>Halaman Publik</span>}
          </button>
        </div>
      </div>
    );
  };

  return (
    <div className="min-h-screen flex">
      {/* Desktop Collapsible Left Sidebar */}
      <aside
        className={`hidden lg:flex flex-col surface-sidebar sticky top-0 h-screen shrink-0 transition-[width] duration-200 ${
          collapsed ? 'w-[76px]' : 'w-[256px]'
        }`}
      >
        {renderSidebarBody(false)}
      </aside>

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
              className="relative z-10 w-[280px] max-w-[85vw] h-full surface-sidebar shadow-2xl"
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
          className="sticky top-0 z-30 h-14 sm:h-16 border-b px-4 sm:px-6 flex items-center justify-between gap-3 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
          }}
        >
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => setMobileOpen(true)}
              className="lg:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg border cursor-pointer"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
              aria-label="Buka menu navigasi"
            >
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <div className="flex items-center gap-1.5 text-xs truncate" style={{ color: 'var(--text-muted)' }}>
                <span>SAPADAI</span>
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

          <div className="flex items-center gap-2 shrink-0">
            <PWAInstallControl variant="topbar" />
            <ThemeControls theme={theme} setTheme={setTheme} mode={mode} toggleMode={toggleMode} />

            {/* Account & Instant Multi-Role Dropdown */}
            <div className="relative" ref={roleMenuRef}>
              <button
                type="button"
                onClick={() => {
                  if (ownRoles.length > 1) {
                    setRoleMenuOpen((o) => !o);
                  } else {
                    onOpenRoleSwitcher();
                  }
                }}
                className="inline-flex h-9 items-center gap-2 rounded-lg border px-2.5 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                style={{
                  borderColor: 'var(--border-subtle)',
                  backgroundColor: 'var(--bg-surface-muted)',
                  color: 'var(--text-primary)',
                }}
                title="Pindah Akses Role atau Ganti Akun"
              >
                <SyariAvatar name={currentUser.namaLengkap} gender={currentUser.gender} size="sm" />
                <span className="hidden xl:inline max-w-[140px] truncate">
                  {ROLE_LABELS[role]}
                </span>
                {ownRoles.length > 1 ? (
                  <ChevronDown className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                ) : (
                  <ArrowLeftRight className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
                )}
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
                        {currentUser.namaLengkap}
                      </div>
                      <div className="font-mono-code text-[11px]" style={{ color: 'var(--text-muted)' }}>
                        ID: {currentUser.id}
                      </div>
                    </div>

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

                    <div className="pt-1 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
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
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>
        </header>

        {/* Live Background Group Creation Progress Banner (smooth glide) */}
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
                  {activeGroupJob.total} diproses ({activeGroupJob.added} masuk, {activeGroupJob.invited} link undangan)
                </span>
              </div>
              <button
                type="button"
                onClick={() => onSelectMenu('grup_wa')}
                className="btn-primary rounded-lg px-3 py-1.5 text-xs font-semibold cursor-pointer whitespace-nowrap"
              >
                Lihat Progres
              </button>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Active Module Viewport (wide full desktop canvas ~97%) */}
        <main className="flex-1 p-4 sm:p-6 pb-20 lg:pb-8 w-full max-w-[1440px] mx-auto">
          {children}
        </main>

        {/* Mobile Bottom Navigation Bar (5 quick buttons, <=15% mobile sticky cap, pb-safe) */}
        <nav
          className="lg:hidden fixed bottom-0 left-0 right-0 z-30 border-t grid grid-cols-5 h-14 backdrop-blur-md"
          style={{
            backgroundColor: 'var(--bg-surface)',
            borderColor: 'var(--border-subtle)',
            paddingBottom: 'env(safe-area-inset-bottom)',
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
                className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer px-1"
                style={{
                  color: active ? 'var(--accent-primary)' : 'var(--text-muted)',
                }}
              >
                <Icon className="h-4 w-4 shrink-0" />
                <span className="truncate max-w-full">{item.label.split(' ')[0]}</span>
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => setMobileOpen(true)}
            className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold cursor-pointer px-1"
            style={{ color: 'var(--text-muted)' }}
          >
            <Menu className="h-4 w-4 shrink-0" />
            <span>Menu</span>
          </button>
        </nav>
      </div>
    </div>
  );
};
