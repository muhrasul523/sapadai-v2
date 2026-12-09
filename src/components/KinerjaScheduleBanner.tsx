import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock,
  Lock,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';
import type { AuthRole, KinerjaInitData } from '../types/sapadai';
import {
  evaluateKinerjaSchedule,
  formatCountdownParts,
} from '../utils/kinerjaHelpers';

interface KinerjaScheduleBannerProps {
  initData: KinerjaInitData | null;
  role: AuthRole;
  userId: string;
  statusKeaktifan?: string;
  variant?: 'dashboard' | 'module';
  onActionClick?: () => void;
  actionLabel?: string;
}

export const KinerjaScheduleBanner: React.FC<KinerjaScheduleBannerProps> = ({
  initData,
  role,
  userId,
  statusKeaktifan,
  variant = 'module',
  onActionClick,
  actionLabel,
}) => {
  const [nowTick, setNowTick] = useState<number>(() => Date.now());

  const serverOffsetMs = useMemo(() => {
    if (!initData?.serverTimeWita) return 0;
    const srv = new Date(initData.serverTimeWita).getTime();
    return Number.isNaN(srv) ? 0 : srv - Date.now();
  }, [initData?.serverTimeWita]);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setNowTick(Date.now());
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const nowWitaMs = nowTick + serverOffsetMs;

  const evalRes = useMemo(
    () => evaluateKinerjaSchedule(initData?.config, userId, role, nowWitaMs, statusKeaktifan),
    [initData?.config, userId, role, nowWitaMs, statusKeaktifan]
  );

  const countdown = useMemo(() => {
    if (!evalRes.countdownTargetMs || evalRes.countdownDirection === 'none') return null;
    const diff = evalRes.countdownTargetMs - nowWitaMs;
    if (diff <= 0) return null;
    return formatCountdownParts(diff);
  }, [evalRes.countdownTargetMs, evalRes.countdownDirection, nowWitaMs]);

  const isOpen = evalRes.status === 'OPEN_RUTIN' || evalRes.status === 'OPEN_INSIDENTIL';
  const isInsidentil =
    evalRes.status === 'OPEN_INSIDENTIL' || evalRes.status === 'UPCOMING_INSIDENTIL';
  const isClosed = evalRes.status === 'CLOSED' || evalRes.status === 'INACTIVE_USER';

  const palette = isOpen
    ? isInsidentil
      ? {
          border: 'rgba(79, 70, 229, 0.35)',
          bg: 'linear-gradient(135deg, rgba(79,70,229,0.09) 0%, rgba(16,185,129,0.06) 100%)',
          badgeBg: 'rgba(79, 70, 229, 0.14)',
          badgeText: '#4338ca',
          barColor: '#4f46e5',
          Icon: Sparkles,
        }
      : {
          border: 'rgba(16, 185, 129, 0.38)',
          bg: 'linear-gradient(135deg, rgba(16,185,129,0.10) 0%, rgba(1,106,92,0.06) 100%)',
          badgeBg: 'rgba(16, 185, 129, 0.15)',
          badgeText: '#047857',
          barColor: '#10b981',
          Icon: CheckCircle2,
        }
    : isClosed
      ? {
          border: 'rgba(225, 29, 72, 0.28)',
          bg: 'linear-gradient(135deg, rgba(225,29,72,0.06) 0%, rgba(100,116,139,0.05) 100%)',
          badgeBg: 'rgba(225, 29, 72, 0.12)',
          badgeText: '#be123c',
          barColor: '#e11d48',
          Icon: Lock,
        }
      : {
          border: 'rgba(217, 119, 6, 0.35)',
          bg: 'linear-gradient(135deg, rgba(245,158,11,0.10) 0%, rgba(217,119,6,0.04) 100%)',
          badgeBg: 'rgba(245, 158, 11, 0.16)',
          badgeText: '#b45309',
          barColor: '#d97706',
          Icon: CalendarClock,
        };

  const StatusIcon = palette.Icon;
  const activeMonthLabel =
    initData?.bulan && initData.bulan.length > 0 ? initData.bulan[0] : '';

  const countdownCaption =
    evalRes.countdownDirection === 'closing'
      ? 'Sisa waktu sebelum ditutup'
      : evalRes.countdownDirection === 'opening'
        ? isClosed
          ? 'Dibuka kembali dalam'
          : 'Akan dibuka dalam'
        : '';

  return (
    <div
      className={`rounded-2xl border transition-all ${
        variant === 'dashboard' ? 'p-4 sm:p-5' : 'p-4 sm:p-5'
      }`}
      style={{
        background: palette.bg,
        borderColor: palette.border,
      }}
    >
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        {/* Left: Status & Narrative */}
        <div className="space-y-1.5 min-w-0 flex-1">
          <div className="flex items-center gap-2 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-[11px] font-bold"
              style={{ backgroundColor: palette.badgeBg, color: palette.badgeText }}
            >
              <StatusIcon className="w-3.5 h-3.5" />
              {evalRes.activeScheduleLabel}
            </span>
            {activeMonthLabel && (
              <span
                className="text-[11px] font-semibold px-2 py-0.5 rounded-full border"
                style={{
                  backgroundColor: 'var(--bg-surface)',
                  borderColor: 'var(--border-subtle)',
                  color: 'var(--text-secondary)',
                }}
              >
                Periode Aktif: {activeMonthLabel}
              </span>
            )}
            {evalRes.isSuperAdminBypass && (
              <span className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-800 text-white">
                <ShieldCheck className="w-3 h-3" />
                Akses Super Admin Aktif
              </span>
            )}
          </div>

          <h3
            className="text-sm sm:text-base font-extrabold tracking-tight"
            style={{ color: 'var(--text-primary)' }}
          >
            {evalRes.headline}
          </h3>

          <p className="text-xs leading-relaxed" style={{ color: 'var(--text-secondary)' }}>
            {evalRes.subtext}
          </p>

          <div
            className="flex flex-wrap items-center gap-x-3 gap-y-1 pt-0.5 text-[11px] font-medium"
            style={{ color: 'var(--text-muted)' }}
          >
            <span className="inline-flex items-center gap-1">
              <Clock className="w-3.5 h-3.5" />
              {evalRes.durationLabel}
            </span>
            {evalRes.rangeLabel !== '-' && (
              <span className="tabular-nums">• {evalRes.rangeLabel}</span>
            )}
          </div>
        </div>

        {/* Right: Live Countdown Digits + Optional Action CTA */}
        <div className="flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center gap-3 shrink-0">
          {countdown ? (
            <div className="space-y-1">
              <div
                className="text-[10px] font-bold uppercase tracking-wider sm:text-right xl:text-left"
                style={{ color: 'var(--text-secondary)' }}
              >
                {countdownCaption}
              </div>
              <div className="flex items-center gap-1.5">
                {[
                  { val: countdown.days, lbl: 'Hari' },
                  { val: countdown.hours, lbl: 'Jam' },
                  { val: countdown.minutes, lbl: 'Menit' },
                  { val: countdown.seconds, lbl: 'Detik' },
                ].map((unit) => (
                  <div
                    key={unit.lbl}
                    className="min-w-[48px] sm:min-w-[54px] px-2 py-1.5 rounded-xl border text-center"
                    style={{
                      backgroundColor: 'var(--bg-surface)',
                      borderColor: 'var(--border-subtle)',
                    }}
                  >
                    <div
                      className="text-base sm:text-lg font-extrabold tabular-nums leading-none"
                      style={{ color: 'var(--text-primary)' }}
                    >
                      {String(unit.val).padStart(2, '0')}
                    </div>
                    <div
                      className="text-[9px] font-semibold uppercase tracking-wide mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {unit.lbl}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div
              className="px-3 py-2 rounded-xl border text-xs font-bold"
              style={{
                backgroundColor: 'var(--bg-surface)',
                borderColor: 'var(--border-subtle)',
                color: palette.badgeText,
              }}
            >
              Portal Pelaporan Ditutup
            </div>
          )}

          {onActionClick && (
            <button
              type="button"
              onClick={onActionClick}
              className="btn-primary inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2.5 text-xs font-bold whitespace-nowrap cursor-pointer"
            >
              <span>
                {actionLabel ||
                  (role === 'dai' || role === 'daiyah'
                    ? isOpen
                      ? 'Isi Laporan Sekarang'
                      : 'Lihat Menu Laporan'
                    : 'Buka Laporan Kinerja')}
              </span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Slim Progress Bar when Window is Currently Open */}
      {isOpen && (
        <div className="mt-3 pt-2.5 border-t space-y-1" style={{ borderColor: 'var(--border-subtle)' }}>
          <div className="flex items-center justify-between text-[10px] font-semibold tabular-nums" style={{ color: 'var(--text-muted)' }}>
            <span>Waktu berjalan: {evalRes.progressPct}%</span>
            <span>Sisa: {Math.max(0, 100 - evalRes.progressPct)}%</span>
          </div>
          <div
            className="h-1.5 w-full rounded-full overflow-hidden"
            style={{ backgroundColor: 'var(--bg-surface-muted)' }}
          >
            <div
              className="h-full rounded-full transition-all duration-700"
              style={{
                width: `${Math.max(3, Math.min(100, evalRes.progressPct))}%`,
                backgroundColor: palette.barColor,
              }}
            />
          </div>
        </div>
      )}
    </div>
  );
};
