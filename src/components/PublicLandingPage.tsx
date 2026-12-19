import React, { useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  ExternalLink,
  FileText,
  MessageCircle,
  ShieldCheck,
} from 'lucide-react';
import { PUBLIC_IMPACT_STATS } from '../data/mockData';
import { DEFAULT_BRANDING } from '../services/brandingService';
import type {
  AppBrandingSettings,
  ColorMode,
  ContactPerson,
  DocumentItem,
  MaintenanceConfig,
  ThemeId,
  ToggleStyleId,
  UiExperienceConfig,
} from '../types/sapadai';
import { formatDateId, formatWhatsAppDisplay, getWhatsAppUrl } from '../utils/formatters';
import { BrandMark } from './BrandMark';
import { MaintenanceBanner } from './MaintenanceNotice';
import { PWAInstallControl } from './PWAInstallControl';
import { ThemeControls } from './ThemeControls';

const HERO_IMAGE_URL = './src/assets/images/sapadai_hero_architecture_1796594552778.jpg';

interface PublicLandingPageProps {
  documents: DocumentItem[];
  contacts: ContactPerson[];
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
  documents,
  contacts,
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

  // Strictly filter to PUBLIC-only items to prevent leaking internal records
  const publicDocs = documents.filter((d) => d.visibility === 'Publik');
  const publicContacts = contacts.filter((c) => c.publik);

  return (
    <div className="min-h-screen flex flex-col">
      {/* Strict 3-zone Top Bar Contract */}
      <header
        className="sticky top-0 z-30 border-b backdrop-blur-md"
        style={{
          backgroundColor: 'var(--bg-surface)',
          borderColor: 'var(--border-subtle)',
        }}
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
          <a
            href="#beranda"
            className="flex items-center gap-2.5 text-lg font-extrabold tracking-tight whitespace-nowrap shrink-0"
            style={{ color: 'var(--text-primary)' }}
          >
            <BrandMark
              size={32}
              logoUrl={branding.logoDataUrl}
              shortLabel={branding.appShortName}
              alt={branding.appName}
            />
            <span>{branding.appName || 'SAPADAI'}</span>
          </a>

          <nav
            className="hidden md:flex items-center gap-7 text-sm font-medium"
            style={{ color: 'var(--text-secondary)' }}
          >
            <a href="#tentang" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Layanan
            </a>
            <a href="#sebaran" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Capaian
            </a>
            <a href="#dokumen" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Dokumen Publik
            </a>
            <a href="#narahubung" className="hover:underline underline-offset-4 whitespace-nowrap shrink-0">
              Narahubung
            </a>
          </nav>

          <div className="flex items-center shrink-0">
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

      <main id="beranda" className="flex-1">
        {maintenanceConfig?.enabled && (
          <div className="mx-auto max-w-6xl px-5 sm:px-8 pt-6">
            <MaintenanceBanner
              config={maintenanceConfig}
              variant="landing"
              onRefreshStatus={onRefreshMaintenance}
              checkingStatus={checkingMaintenance}
            />
          </div>
        )}

        {/* Hero Split Section */}
        <section className="mx-auto max-w-6xl px-5 sm:px-8 pt-10 pb-12 lg:pt-14 lg:pb-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-10 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-between py-2">
              <div>
                <p
                  className="text-xs font-semibold tracking-wide"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  Lajnah Dai DPP Wahdah Islamiyah · Portal Resmi
                </p>
                <h1
                  className="mt-3 text-3xl sm:text-4xl lg:text-[2.65rem] font-extrabold leading-[1.14] tracking-tight"
                  style={{ color: 'var(--text-primary)', textWrap: 'balance' }}
                >
                  Sistem Administrasi, Pelayanan, dan Informasi Dai Utusan
                </h1>
                <p
                  className="mt-5 text-sm sm:text-base leading-relaxed max-w-xl"
                  style={{ color: 'var(--text-secondary)' }}
                >
                  SAPADAI mengintegrasikan tata kelola penempatan SK, pelaporan kinerja bulanan,
                  rekapitulasi kafalah, perizinan cuti, dan distribusi dokumen resmi Dai serta
                  Daiyah Utusan Wahdah Islamiyah secara tertib dan transparan.
                </p>
              </div>

              <div className="mt-8 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={onOpenLogin}
                  className="btn-primary inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-semibold whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Masuk Portal</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
                <PWAInstallControl variant="hero" />
              </div>
            </div>

            <div className="lg:col-span-6">
              <div
                className="relative h-64 sm:h-80 lg:h-full min-h-[290px] w-full overflow-hidden border"
                style={{
                  borderRadius: 'var(--card-radius)',
                  borderColor: 'var(--border-subtle)',
                  background:
                    'linear-gradient(135deg, #016a5c 0%, #0a7b8a 55%, #044c44 100%)',
                }}
              >
                {!heroImgFailed ? (
                  <img
                    src={HERO_IMAGE_URL}
                    alt="Arsitektur pelataran pusat dakwah Islami bernuansa zamrud dan emas"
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
                <div className="absolute inset-0 bg-gradient-to-t from-black/75 via-black/20 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-5 sm:p-6 text-white">
                  <p className="text-xs font-semibold text-[#f5cd38]">
                    Tata Kelola Dakwah Nusantara
                  </p>
                  <p className="mt-1 text-sm sm:text-base font-bold leading-snug">
                    Pencatatan data, profil, penempatan, dan laporan kinerja terpadu untuk pelayanan Dai Utusan.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Full-Width Public Aggregate KPI Strip */}
          <div
            id="sebaran"
            className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4"
          >
            {PUBLIC_IMPACT_STATS.map((item) => (
              <div key={item.label} className="surface-card p-5">
                <p className="text-xs font-medium" style={{ color: 'var(--text-muted)' }}>
                  {item.label}
                </p>
                <p
                  className="mt-2 text-2xl sm:text-3xl font-extrabold tabular-nums tracking-tight"
                  style={{ color: 'var(--accent-primary)' }}
                >
                  {item.value}
                </p>
                <p className="mt-1.5 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                  {item.detail}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Core Pillars */}
        <section
          id="tentang"
          className="border-t py-14"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8">
            <div className="max-w-2xl">
              <h2
                className="text-2xl sm:text-3xl font-bold tracking-tight"
                style={{ color: 'var(--text-primary)', textWrap: 'balance' }}
              >
                Empat Pilar Pelayanan Administrasi SAPADAI
              </h2>
              <p className="mt-2.5 text-sm leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                Dirancang dengan pemisahan hak akses yang jelas antara Lajnah Dai Pusat (Ikhwan),
                Divisi Muslimah (Daiyah), dan Dai/Daiyah di seluruh wilayah penugasan.
              </p>
            </div>

            <div className="mt-8 grid grid-cols-1 md:grid-cols-2 gap-5">
              {[
                {
                  num: '01',
                  title: 'Pelaporan Kinerja Bulanan Terstruktur',
                  desc: 'Dai dan Daiyah mengirimkan rekap halaqah, kajian, program sosial, serta lampiran bukti kegiatan setiap bulan secara praktis dan terpantau.',
                },
                {
                  num: '02',
                  title: 'Pemisahan Scope Ikhwan & Muslimah',
                  desc: 'Admin Muslimah mengelola penuh data, verifikasi laporan, perizinan, dan kafalah Daiyah secara terisolasi sesuai adab dan struktur organisasi.',
                },
                {
                  num: '03',
                  title: 'Transparansi Nilai Kinerja & Kafalah',
                  desc: 'Rincian penilaian kinerja bulanan, kafalah pokok, tunjangan wilayah 3T, dan status penyaluran terdokumentasi rapi untuk setiap dai utusan.',
                },
                {
                  num: '04',
                  title: 'SK Penempatan, Cuti & Arsip Dokumen',
                  desc: 'Manajemen SK penempatan, status keaktifan, pengajuan izin/cuti daring, serta pusat unduhan SOP dan panduan dakwah yang tetap nyaman diakses meski sinyal kurang stabil.',
                },
              ].map((pillar) => (
                <div key={pillar.num} className="surface-card p-6">
                  <div className="flex items-baseline gap-3">
                    <span
                      className="font-mono-code text-sm font-bold"
                      style={{ color: 'var(--accent-gold)' }}
                    >
                      {pillar.num}.
                    </span>
                    <h3 className="text-base font-bold" style={{ color: 'var(--text-primary)' }}>
                      {pillar.title}
                    </h3>
                  </div>
                  <p
                    className="mt-2.5 text-sm leading-relaxed"
                    style={{ color: 'var(--text-secondary)' }}
                  >
                    {pillar.desc}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Public Documents + Public Contacts */}
        <section
          id="dokumen"
          className="border-t py-14"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="mx-auto max-w-6xl px-5 sm:px-8 grid grid-cols-1 lg:grid-cols-12 gap-8">
            <div className="lg:col-span-7">
              <div className="flex items-center gap-2">
                <BookOpen className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  Dokumen Informasi Publik
                </h2>
              </div>
              <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Dokumen resmi yang dibuka untuk umum oleh Lajnah Dai DPP Wahdah Islamiyah.
              </p>

              <div className="mt-5 space-y-3">
                {publicDocs.map((doc) => (
                  <div
                    key={doc.id}
                    className="surface-card p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0">
                      <div className="text-xs" style={{ color: 'var(--text-muted)' }}>
                        <span>{doc.kategori}</span>
                        <span className="mx-1.5">·</span>
                        <span>{doc.formatFile} ({doc.ukuranFile})</span>
                        <span className="mx-1.5">·</span>
                        <span>Diperbarui {formatDateId(doc.updatedAt)}</span>
                      </div>
                      <h3 className="mt-1 text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                        {doc.judul}
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
                        {doc.deskripsi}
                      </p>
                    </div>
                    <a
                      href={doc.fileUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg border px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors"
                      style={{
                        borderColor: 'var(--border-strong)',
                        color: 'var(--accent-primary)',
                      }}
                    >
                      <FileText className="h-3.5 w-3.5" />
                      <span>Buka Dokumen</span>
                      <ExternalLink className="h-3 w-3" />
                    </a>
                  </div>
                ))}
              </div>
            </div>

            <div id="narahubung" className="lg:col-span-5">
              <div className="flex items-center gap-2">
                <ShieldCheck className="h-5 w-5" style={{ color: 'var(--accent-primary)' }} />
                <h2 className="text-xl font-bold" style={{ color: 'var(--text-primary)' }}>
                  Narahubung Resmi Publik
                </h2>
              </div>
              <p className="mt-1.5 text-sm" style={{ color: 'var(--text-secondary)' }}>
                Hubungi layanan informasi resmi melalui WhatsApp pada jam operasional.
              </p>

              <div className="mt-5 space-y-3">
                {publicContacts.map((c) => (
                  <div key={c.id} className="surface-card p-5">
                    <h3 className="text-sm font-bold" style={{ color: 'var(--text-primary)' }}>
                      {c.nama}
                    </h3>
                    <p className="mt-0.5 text-xs" style={{ color: 'var(--text-secondary)' }}>
                      {c.jabatan} · {c.divisi}
                    </p>
                    <p className="mt-1.5 text-xs" style={{ color: 'var(--text-muted)' }}>
                      {c.jamLayanan}
                    </p>
                    <div className="mt-3.5 flex items-center justify-between gap-3 pt-3 border-t" style={{ borderColor: 'var(--border-subtle)' }}>
                      <span className="font-mono-code text-xs font-medium" style={{ color: 'var(--text-primary)' }}>
                        {formatWhatsAppDisplay(c.whatsapp)}
                      </span>
                      <a
                        href={getWhatsAppUrl(
                          c.whatsapp,
                          'Assalamu\'alaikum warahmatullahi wabarakatuh, saya ingin menanyakan informasi terkait SAPADAI Wahdah Islamiyah.'
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="btn-primary inline-flex items-center gap-1.5 rounded-lg px-3.5 py-2 text-xs font-semibold whitespace-nowrap shrink-0"
                      >
                        <MessageCircle className="h-3.5 w-3.5" />
                        <span>Chat WhatsApp</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </section>
      </main>

      {/* Quiet Footer with Theme & Mode controls */}
      <footer
        className="border-t py-8"
        style={{
          borderColor: 'var(--border-subtle)',
          backgroundColor: 'var(--bg-surface)',
        }}
      >
        <div className="mx-auto max-w-6xl px-5 sm:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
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
            <button
              type="button"
              onClick={onOpenLogin}
              className="rounded-lg border px-3 py-2 text-xs font-semibold cursor-pointer whitespace-nowrap"
              style={{
                borderColor: 'var(--border-subtle)',
                color: 'var(--text-primary)',
              }}
            >
              Portal Login
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
