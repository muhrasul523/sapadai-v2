import React, { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  ArrowRight,
  Award,
  BookOpen,
  BookOpenCheck,
  Calendar,
  ChevronLeft,
  ChevronRight,
  MapPin,
  MessageCircle,
  PhoneCall,
  Users,
} from 'lucide-react';
import { DEFAULT_BRANDING } from '../services/brandingService';
import type {
  AppBrandingSettings,
  ColorMode,
  ContactPerson,
  LandingPhotoItem,
  LandingPhotosConfig,
  MaintenanceConfig,
  PublicLandingKaryaItem,
  PublicLandingStats,
  ThemeId,
  ToggleStyleId,
  UiExperienceConfig,
} from '../types/sapadai';
import {
  formatDateWithDayId,
  formatNumberId,
  formatWhatsAppDisplay,
  getWhatsAppUrl,
} from '../utils/formatters';
import { getDirectDriveLink } from '../utils/profileHelpers';
import { BrandMark } from './BrandMark';
import {
  MaintenanceBanner,
  isMaintenanceEffectiveActive,
} from './MaintenanceNotice';
import { PWAInstallControl } from './PWAInstallControl';
import { SmartLoader } from './SmartLoader';
import { ThemeControls } from './ThemeControls';

const HERO_IMAGE_URL = './src/assets/images/sapadai_hero_architecture_1796594552778.jpg';

const DEFAULT_KARYA_UNGGULAN_TEMPLATE: PublicLandingKaryaItem[] = [
  { key: 'a1_jml', kode: 'A1', label: "Pengajar Al-Qur'an", satuan: 'Orang', total: 0 },
  { key: 'a2_jml', kode: 'A2', label: 'Murabbi / Pra Murabbi', satuan: 'Orang', total: 0 },
  { key: 'a3_jml', kode: 'A3', label: 'Pengurus / Pra Pengurus', satuan: 'Orang', total: 0 },
  { key: 'a4_jml', kode: 'A4', label: 'Camaba STIBA', satuan: 'Orang', total: 0 },
  { key: 'a5_jml', kode: 'A5', label: 'Camaba Sekolah Dai', satuan: 'Orang', total: 0 },
];

const LEGACY_KARYA_LABEL_SET = new Set([
  "mencetak pengajar al-qur'an",
  'mencetak pengajar al-quran',
  'mencetak murabbi',
  "mencetak dai / da'iyah",
  'mencetak dai / daiyah',
  'membuka halaqah tarbiyah baru',
  'merekrut camaba stiba / sekolah dai',
]);

function getContactCategory(c: ContactPerson): string {
  return String(c.kategori || c.divisi || 'Umum').trim() || 'Umum';
}

interface PublicLandingPageProps {
  contacts: ContactPerson[];
  landingPhotos?: LandingPhotoItem[];
  landingPhotosConfig?: LandingPhotosConfig;
  publicStats?: PublicLandingStats | null;
  isLoadingPublic?: boolean;
  branding?: AppBrandingSettings;
  maintenanceConfig?: MaintenanceConfig;
  onRefreshMaintenance?: () => void;
  checkingMaintenance?: boolean;
  onOpenLogin: () => void;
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

export const PublicLandingPage: React.FC<PublicLandingPageProps> = ({
  contacts,
  landingPhotos = [],
  landingPhotosConfig,
  publicStats = null,
  isLoadingPublic = false,
  branding = DEFAULT_BRANDING,
  maintenanceConfig,
  onRefreshMaintenance,
  checkingMaintenance = false,
  onOpenLogin,
  theme,
  paletteId,
  isUserOverride,
  systemTheme,
  setTheme,
  setPalette,
  clearUserThemeOverride,
  mode,
  toggleMode,
  uiConfig,
  activeToggleStyle,
}) => {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [slideIdx, setSlideIdx] = useState(0);
  const [slidePaused, setSlidePaused] = useState(false);

  const displayMode = landingPhotosConfig?.mode === 'random' ? 'random' : 'sequential';
  const intervalMs = Math.max(3, Math.min(30, Number(landingPhotosConfig?.intervalSec) || 5)) * 1000;

  // Foto aktif untuk slideshow (berurutan atau acak saat daftar berubah)
  const activeSlides = useMemo(() => {
    const active = landingPhotos
      .filter((p) => p && p.active !== false && String(p.url || '').trim().length > 0)
      .sort((a, b) => (a.urutan || 9999) - (b.urutan || 9999));
    if (active.length <= 1 || displayMode !== 'random') return active;
    const shuffled = [...active];
    for (let i = shuffled.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
    }
    return shuffled;
  }, [landingPhotos, displayMode]);

  useEffect(() => {
    setSlideIdx(0);
  }, [activeSlides.length, displayMode]);

  useEffect(() => {
    if (activeSlides.length <= 1 || slidePaused) return;
    const timer = window.setInterval(() => {
      setSlideIdx((prev) => {
        if (displayMode === 'random' && activeSlides.length > 2) {
          let next = prev;
          while (next === prev) {
            next = Math.floor(Math.random() * activeSlides.length);
          }
          return next;
        }
        return (prev + 1) % activeSlides.length;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [activeSlides.length, slidePaused, intervalMs, displayMode]);

  const currentSlide = activeSlides.length > 0 ? activeSlides[slideIdx % activeSlides.length] : null;

  // Narahubung yang dipilih Super Admin untuk tampil di Landing Page, dikelompokkan berdasarkan kategori & urutannya
  const groupedPublicContacts = useMemo(() => {
    const pubContacts = contacts.filter((c) => c.publik);
    const groupsMap = new Map<string, { category: string; catOrder: number; items: ContactPerson[] }>();

    pubContacts.forEach((c) => {
      const cat = getContactCategory(c);
      const key = cat.toLowerCase();
      const catOrder = typeof c.urutanKategori === 'number' && c.urutanKategori > 0 ? c.urutanKategori : 9999;
      const existing = groupsMap.get(key);
      if (!existing) {
        groupsMap.set(key, { category: cat, catOrder, items: [c] });
      } else {
        if (catOrder < existing.catOrder) existing.catOrder = catOrder;
        existing.items.push(c);
      }
    });

    const groups = Array.from(groupsMap.values()).sort((a, b) => a.catOrder - b.catOrder);
    groups.forEach((g) => {
      g.items.sort((a, b) => {
        const ua = typeof a.urutan === 'number' && a.urutan > 0 ? a.urutan : 9999;
        const ub = typeof b.urutan === 'number' && b.urutan > 0 ? b.urutan : 9999;
        if (ua !== ub) return ua - ub;
        return a.nama.localeCompare(b.nama, 'id', { sensitivity: 'base' });
      });
    });
    return groups;
  }, [contacts]);

  const karyaItems = useMemo(() => {
    const incoming = Array.isArray(publicStats?.karyaUnggulan) ? publicStats.karyaUnggulan : [];
    const byKey = new Map<string, PublicLandingKaryaItem>();
    incoming.forEach((item) => {
      if (item && item.key) byKey.set(String(item.key), item);
    });
    return DEFAULT_KARYA_UNGGULAN_TEMPLATE.map((def) => {
      const found = byKey.get(def.key);
      if (!found) return def;
      const rawLbl = String(found.label || '').trim();
      const isLegacy = !rawLbl || LEGACY_KARYA_LABEL_SET.has(rawLbl.toLowerCase());
      const rawSatuan = String(found.satuan || '').trim();
      const fixedSatuan =
        isLegacy || (def.key === 'a4_jml' && rawSatuan.toLowerCase() === 'halaqah')
          ? def.satuan
          : rawSatuan || def.satuan;
      return {
        key: def.key,
        kode: found.kode || def.kode,
        label: isLegacy ? def.label : rawLbl,
        satuan: fixedSatuan,
        total: Number(found.total) || 0,
      };
    });
  }, [publicStats?.karyaUnggulan]);

  const hasStats = Boolean(publicStats);
  const periodeLabel = publicStats?.periodeLaporan || 'Belum ada laporan periode berjalan';
  const updatedLabel = publicStats?.updatedAt ? formatDateWithDayId(publicStats.updatedAt) : '';

  return (
    <div className="min-h-screen flex flex-col">
      {/* Header Bersih Tanpa Tab Navigasi */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <BrandMark
              size={34}
              logoUrl={branding.logoDataUrl}
              shortLabel={branding.appShortName}
              alt={branding.appName}
            />
            <div className="min-w-0">
              <p
                className="text-base sm:text-lg font-extrabold tracking-tight truncate leading-tight"
                style={{ color: 'var(--text-primary)' }}
              >
                {branding.appName || 'SAPADAI'}
              </p>
              <p className="text-[11px] truncate hidden sm:block" style={{ color: 'var(--text-muted)' }}>
                {branding.appSubtitle || 'Lajnah Dai DPP Wahdah Islamiyah'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 sm:gap-2.5 shrink-0">
            <div className="hidden sm:flex items-center">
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
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="btn-primary rounded-xl px-4 py-2 text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
            >
              Masuk Portal
            </button>
          </div>
        </div>
      </header>

      <main className="flex-1">
        {isMaintenanceEffectiveActive(maintenanceConfig) && maintenanceConfig && (
          <div className="mx-auto max-w-6xl px-4 sm:px-8 pt-6">
            <MaintenanceBanner
              config={maintenanceConfig}
              variant="landing"
              onRefreshStatus={onRefreshMaintenance}
              checkingStatus={checkingMaintenance}
            />
          </div>
        )}

        {/* Bagian Utama: Login Portal + Slideshow Foto Landing Page */}
        <section className="mx-auto max-w-6xl px-4 sm:px-8 pt-8 pb-10 lg:pt-12 lg:pb-12">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-7 lg:gap-10 items-center">
            <div className="lg:col-span-6 flex flex-col justify-between">
              <div>
                <p
                  className="text-xs font-semibold tracking-wide"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Lajnah Dai DPP Wahdah Islamiyah · Portal Resmi
                </p>
                <h1
                  className="mt-2.5 text-2xl sm:text-4xl lg:text-[2.5rem] font-extrabold leading-[1.15] tracking-tight"
                  style={{ color: 'var(--text-primary)', textWrap: 'balance' }}
                >
                  Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan
                </h1>
                <p
                  className="mt-4 text-sm sm:text-base leading-relaxed max-w-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  Portal terpadu pelayanan administrasi, penempatan wilayah, pelaporan kinerja
                  bulanan, kafalah, dan koordinasi Dai serta Daiyah Utusan Wahdah Islamiyah di
                  seluruh Indonesia.
                </p>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-6 py-3 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Masuk Portal</span>
                  <ArrowRight className="h-4 w-4 shrink-0" />
                </button>
                <PWAInstallControl variant="hero" />
              </div>
            </div>

            {/* Slideshow Foto Landing Page (16:10) */}
            <div className="lg:col-span-6">
              <div
                onMouseEnter={() => setSlidePaused(true)}
                onMouseLeave={() => setSlidePaused(false)}
                className="relative aspect-[16/10] w-full overflow-hidden border shadow-sm"
                style={{
                  borderRadius: 'var(--card-radius)',
                  borderColor: 'var(--border-subtle)',
                  background: 'linear-gradient(135deg, #016a5c 0%, #0a7b8a 55%, #044c44 100%)',
                }}
              >
                {currentSlide ? (
                  <AnimatePresence mode="wait">
                    <motion.img
                      key={currentSlide.id}
                      src={getDirectDriveLink(currentSlide.url) || currentSlide.url}
                      alt={currentSlide.caption || 'Dokumentasi Kegiatan Dakwah Dai Utusan'}
                      referrerPolicy="no-referrer"
                      initial={{ opacity: 0 }}
                      animate={{ opacity: 1 }}
                      exit={{ opacity: 0 }}
                      transition={{ duration: 0.45 }}
                      className="h-full w-full object-cover"
                    />
                  </AnimatePresence>
                ) : !heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Pusat Dakwah Wahdah Islamiyah"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <div className="h-full w-full flex flex-col items-center justify-center p-8 text-center text-white">
                    <BrandMark
                      size={64}
                      logoUrl={branding.logoDataUrl}
                      shortLabel={branding.appShortName}
                      alt={branding.appName}
                    />
                    <p className="mt-4 text-sm font-semibold">
                      Pusat Informasi Dai Utusan Wahdah Islamiyah
                    </p>
                  </div>
                )}

                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/15 to-transparent" />

                {/* Caption & Kontrol Slide */}
                <div className="absolute bottom-0 left-0 right-0 p-4 sm:p-5 text-white flex items-end justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-semibold text-[#f5cd38]">
                      Tata Kelola Dakwah Nusantara
                    </p>
                    <p className="mt-0.5 text-xs sm:text-sm font-bold leading-snug line-clamp-2">
                      {currentSlide?.caption ||
                        'Pencatatan data, profil, penempatan, dan laporan kinerja terpadu Dai & Daiyah Utusan.'}
                    </p>
                  </div>

                  {activeSlides.length > 1 && (
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setSlideIdx((prev) => (prev - 1 + activeSlides.length) % activeSlides.length)
                        }
                        className="h-8 w-8 rounded-lg bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition"
                        aria-label="Foto sebelumnya"
                      >
                        <ChevronLeft className="h-4 w-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setSlideIdx((prev) => (prev + 1) % activeSlides.length)}
                        className="h-8 w-8 rounded-lg bg-black/50 hover:bg-black/75 text-white flex items-center justify-center cursor-pointer transition"
                        aria-label="Foto berikutnya"
                      >
                        <ChevronRight className="h-4 w-4" />
                      </button>
                    </div>
                  )}
                </div>

                {/* Indikator Slide */}
                {activeSlides.length > 1 && (
                  <div className="absolute top-3 right-3 rounded-lg bg-black/55 px-2.5 py-1 text-[11px] font-bold text-white tabular-nums">
                    {(slideIdx % activeSlides.length) + 1} / {activeSlides.length}
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Bagian Statistik Langsung: Dai Aktif, Sebaran Wilayah, Halaqah & 5 Karya Unggulan */}
        <section
          className="border-t py-10 sm:py-12"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto max-w-6xl px-4 sm:px-8 space-y-6">
            {/* Header Periode Data */}
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-3">
              <div>
                <h2
                  className="text-xl sm:text-2xl font-extrabold tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  Rekapitulasi Sebaran &amp; Capaian Dakwah
                </h2>
                <p className="mt-1 text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                  Data terkini jumlah Dai &amp; Daiyah aktif beserta rekap pembinaan dan karya unggulan.
                </p>
              </div>
              <div
                className="inline-flex flex-wrap items-center gap-2 rounded-xl border px-3.5 py-2 text-xs self-start md:self-auto"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-primary)',
                }}
              >
                <Calendar className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                <span>
                  Periode Laporan: <strong style={{ color: 'var(--accent-primary)' }}>{periodeLabel}</strong>
                </span>
                {updatedLabel && (
                  <span className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                    · Diperbarui {updatedLabel}
                  </span>
                )}
              </div>
            </div>

            {isLoadingPublic && !hasStats && (
              <div className="surface-card p-6 flex items-center justify-center">
                <SmartLoader size="sm" inline label="Memuat data rekapitulasi terbaru..." context="public-stats" />
              </div>
            )}

            {/* Baris 1: Jumlah Dai & Daiyah Aktif + Sebaran Provinsi & Kabupaten/Kota */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              <div className="surface-card p-5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Dai &amp; Daiyah Aktif Saat Ini</span>
                  <Users className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                </div>
                <p
                  className="mt-2.5 text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {hasStats ? formatNumberId(publicStats!.daiAktifTotal) : '…'}
                </p>
                <p className="mt-1.5 text-xs tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                  {hasStats
                    ? `${formatNumberId(publicStats!.daiAktifIkhwan)} Dai (Ikhwan) · ${formatNumberId(publicStats!.daiAktifAkhwat)} Daiyah (Akhwat)`
                    : 'Memuat rincian aktif...'}
                </p>
              </div>

              <div className="surface-card p-5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Tersebar di Provinsi</span>
                  <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-secondary, var(--accent-primary))' }} />
                </div>
                <p
                  className="mt-2.5 text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {hasStats ? formatNumberId(publicStats!.provinsiCount) : '…'}
                  <span className="ml-1.5 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
                    Provinsi
                  </span>
                </p>
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Wilayah penugasan aktif di seluruh Indonesia
                </p>
              </div>

              <div className="surface-card p-5">
                <div className="flex items-center justify-between gap-2 text-xs font-semibold" style={{ color: 'var(--text-muted)' }}>
                  <span>Tersebar di Kabupaten / Kota</span>
                  <MapPin className="h-4 w-4 shrink-0" style={{ color: 'var(--accent-gold, var(--accent-primary))' }} />
                </div>
                <p
                  className="mt-2.5 text-3xl sm:text-4xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {hasStats ? formatNumberId(publicStats!.kabupatenCount) : '…'}
                  <span className="ml-1.5 text-sm font-bold" style={{ color: 'var(--text-muted)' }}>
                    Kab / Kota
                  </span>
                </p>
                <p className="mt-1.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                  Titik penempatan aktif dai dan daiyah utusan
                </p>
              </div>
            </div>

            {/* Baris 2: Rekap Halaqah Tarbiyah & Rekap Halaqah Tahsin & Dirosa */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {/* Halaqah Tarbiyah */}
              <div className="surface-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Rekap Halaqah Tarbiyah
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Periode {periodeLabel}
                      {publicStats && publicStats.jumlahPelaporPeriode > 0
                        ? ` · dari ${formatNumberId(publicStats.jumlahPelaporPeriode)} pelapor`
                        : ''}
                    </p>
                  </div>
                  <div
                    className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    <BookOpen className="h-4 w-4" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div
                    className="rounded-xl border p-3.5"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Jumlah Halaqah
                    </p>
                    <p
                      className="mt-1 text-2xl sm:text-3xl font-extrabold tabular-nums"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {hasStats ? formatNumberId(publicStats!.tarbiyahHalaqah) : '…'}
                    </p>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-secondary)' }}>
                      Halaqah binaan
                    </p>
                  </div>
                  <div
                    className="rounded-xl border p-3.5"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Peserta Tarbiyah
                    </p>
                    <p
                      className="mt-1 text-2xl sm:text-3xl font-extrabold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {hasStats ? formatNumberId(publicStats!.tarbiyahPeserta) : '…'}
                    </p>
                    <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {hasStats && typeof publicStats!.tarbiyahAktif === 'number'
                        ? `Peserta aktif: ${formatNumberId(publicStats!.tarbiyahAktif)} orang`
                        : 'Peserta terdaftar'}
                    </p>
                  </div>
                </div>
              </div>

              {/* Halaqah Al-Qur'an (Tahsin & Dirosa) */}
              <div className="surface-card p-5 space-y-4">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Rekap Halaqah Al-Qur&apos;an (Tahsin &amp; Dirosa)
                    </h3>
                    <p className="text-[11px] mt-0.5" style={{ color: 'var(--text-muted)' }}>
                      Periode {periodeLabel}
                      {publicStats && publicStats.jumlahPelaporPeriode > 0
                        ? ` · dari ${formatNumberId(publicStats.jumlahPelaporPeriode)} pelapor`
                        : ''}
                    </p>
                  </div>
                  <div
                    className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                    style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                  >
                    <BookOpenCheck className="h-4 w-4" />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div
                    className="rounded-xl border p-3.5"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Total Halaqah
                    </p>
                    <p
                      className="mt-1 text-2xl sm:text-3xl font-extrabold tabular-nums"
                      style={{ color: 'var(--accent-primary)' }}
                    >
                      {hasStats ? formatNumberId(publicStats!.tahsinDirosaHalaqah) : '…'}
                    </p>
                    <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {hasStats
                        ? `Tahsin ${formatNumberId(publicStats!.tahsinHalaqah)} · Dirosa ${formatNumberId(publicStats!.dirosaHalaqah)}`
                        : 'Tahsin & Dirosa'}
                    </p>
                  </div>
                  <div
                    className="rounded-xl border p-3.5"
                    style={{ backgroundColor: 'var(--bg-surface-muted)', borderColor: 'var(--border-subtle)' }}
                  >
                    <p className="text-[11px] font-semibold" style={{ color: 'var(--text-muted)' }}>
                      Total Peserta
                    </p>
                    <p
                      className="mt-1 text-2xl sm:text-3xl font-extrabold tabular-nums"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {hasStats ? formatNumberId(publicStats!.tahsinDirosaPeserta) : '…'}
                    </p>
                    <p className="text-[11px] mt-0.5 tabular-nums" style={{ color: 'var(--text-secondary)' }}>
                      {hasStats
                        ? typeof publicStats!.tahsinDirosaAktif === 'number'
                          ? `Aktif ${formatNumberId(publicStats!.tahsinDirosaAktif)} · Tahsin ${formatNumberId(publicStats!.tahsinPeserta)} · Dirosa ${formatNumberId(publicStats!.dirosaPeserta)}`
                          : `Tahsin ${formatNumberId(publicStats!.tahsinPeserta)} · Dirosa ${formatNumberId(publicStats!.dirosaPeserta)}`
                        : "Peserta Al-Qur'an"}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {/* Baris 3: Rekap 5 Karya Unggulan */}
            <div className="surface-card p-5 space-y-4">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <Award className="h-5 w-5 shrink-0" style={{ color: 'var(--accent-primary)' }} />
                  <div>
                    <h3 className="text-sm sm:text-base font-extrabold" style={{ color: 'var(--text-primary)' }}>
                      Rekap 5 Karya Unggulan Dai &amp; Daiyah
                    </h3>
                    <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                      Akumulasi capaian lima karya unggulan pada periode {periodeLabel}
                    </p>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                {karyaItems.map((item, idx) => (
                  <div
                    key={item.key || idx}
                    className="rounded-xl border p-4 flex flex-col justify-between gap-2.5"
                    style={{
                      backgroundColor: 'var(--bg-surface-muted)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span
                        className="inline-flex rounded-md px-2 py-0.5 text-[10px] font-bold"
                        style={{
                          backgroundColor: 'var(--accent-soft)',
                          color: 'var(--accent-primary)',
                        }}
                      >
                        {item.kode || `A${idx + 1}`}
                      </span>
                      <span className="text-[11px] font-medium" style={{ color: 'var(--text-muted)' }}>
                        {item.satuan}
                      </span>
                    </div>
                    <p
                      className="text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {hasStats ? formatNumberId(item.total) : '…'}
                    </p>
                    <p
                      className="text-xs font-semibold leading-snug"
                      style={{ color: 'var(--text-secondary)' }}
                    >
                      {item.label}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>

        {/* Bagian Bawah: Narahubung Resmi (Ditampilkan Sesuai Pengaturan Pengelola) */}
        {groupedPublicContacts.length > 0 && (
          <section
            className="border-t py-10 sm:py-12"
            style={{ borderColor: 'var(--border-subtle)' }}
          >
            <div className="mx-auto max-w-6xl px-4 sm:px-8 space-y-6">
              <div className="flex items-center gap-2.5">
                <div
                  className="h-9 w-9 rounded-xl flex items-center justify-center shrink-0"
                  style={{ backgroundColor: 'var(--accent-soft)', color: 'var(--accent-primary)' }}
                >
                  <PhoneCall className="h-4 w-4" />
                </div>
                <div>
                  <h2 className="text-lg sm:text-xl font-extrabold" style={{ color: 'var(--text-primary)' }}>
                    Narahubung Resmi
                  </h2>
                  <p className="text-xs sm:text-sm" style={{ color: 'var(--text-secondary)' }}>
                    Klik nomor atau tombol WhatsApp untuk terhubung langsung dengan layanan terkait.
                  </p>
                </div>
              </div>

              <div className="space-y-6">
                {groupedPublicContacts.map((group) => (
                  <div key={group.category} className="space-y-3">
                    <h3
                      className="text-xs sm:text-sm font-extrabold uppercase tracking-wider pb-1.5 border-b"
                      style={{
                        color: 'var(--accent-primary)',
                        borderColor: 'var(--border-subtle)',
                      }}
                    >
                      {group.category}
                    </h3>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                      {group.items.map((c) => {
                        const waUrl = getWhatsAppUrl(
                          c.whatsapp,
                          `Assalamu'alaikum warahmatullahi wabarakatuh, saya ingin menanyakan informasi terkait layanan SAPADAI.`
                        );
                        return (
                          <div
                            key={c.id}
                            className="surface-card p-4 sm:p-5 flex flex-col justify-between gap-3.5"
                          >
                            <div>
                              <h4 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                                {c.nama}
                              </h4>
                              {c.jabatan && (
                                <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                                  {c.jabatan}
                                </p>
                              )}
                              {c.jamLayanan && (
                                <p className="mt-1.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                                  {c.jamLayanan}
                                </p>
                              )}
                            </div>

                            <div
                              className="pt-3 border-t flex items-center justify-between gap-2.5"
                              style={{ borderColor: 'var(--border-subtle)' }}
                            >
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="font-mono-code text-xs font-bold hover:underline underline-offset-2"
                                style={{ color: 'var(--accent-primary)' }}
                              >
                                {formatWhatsAppDisplay(c.whatsapp)}
                              </a>
                              <a
                                href={waUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold whitespace-nowrap shrink-0"
                              >
                                <MessageCircle className="h-3.5 w-3.5 shrink-0" />
                                <span>Chat WA</span>
                              </a>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Footer Bersih */}
      <footer
        className="border-t py-7"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="mx-auto max-w-6xl px-4 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <div className="flex items-center gap-3 text-center sm:text-left">
            <BrandMark
              size={28}
              logoUrl={branding.logoDataUrl}
              shortLabel={branding.appShortName}
              alt={branding.appName}
            />
            <div>
              <p className="text-xs font-bold" style={{ color: 'var(--text-primary)' }}>
                {branding.appName || 'SAPADAI'} — {branding.appSubtitle || 'Lajnah Dai DPP Wahdah Islamiyah'}
              </p>
              <p className="text-[11px]" style={{ color: 'var(--text-muted)' }}>
                Portal Administrasi, Pelayanan, dan Informasi Dai Utusan
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <div className="sm:hidden">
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
            </div>
            <button
              type="button"
              onClick={onOpenLogin}
              className="rounded-lg border px-3.5 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Masuk Portal
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
