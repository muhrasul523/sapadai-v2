import React, { useMemo } from 'react';
import { BarChart3, Calendar, LayoutGrid, Table2 } from 'lucide-react';
import { formatYearMonthId } from '../utils/kafalahTanggunganHelpers';
import {
  extractAvailableYearsDesc,
  type PeriodRangePreset,
} from '../utils/historicalArchiveHelpers';

export type DisplayViewMode = 'both' | 'chart' | 'table';

interface PeriodRangeControlBarProps {
  availableMonthsAsc: string[];
  preset: PeriodRangePreset;
  onChangePreset: (next: PeriodRangePreset) => void;
  customStartYm: string;
  customEndYm: string;
  onChangeCustomStart: (ym: string) => void;
  onChangeCustomEnd: (ym: string) => void;
  viewMode?: DisplayViewMode;
  onChangeViewMode?: (mode: DisplayViewMode) => void;
  compact?: boolean;
}

const SHORT_MO = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];

function shortLabelYm(ym: string): string {
  const parts = String(ym || '').split('-');
  if (parts.length !== 2) return ym;
  const idx = Number(parts[1]) - 1;
  if (idx < 0 || idx > 11) return ym;
  return `${SHORT_MO[idx]} ${parts[0]}`;
}

export const PeriodRangeControlBar: React.FC<PeriodRangeControlBarProps> = ({
  availableMonthsAsc,
  preset,
  onChangePreset,
  customStartYm,
  customEndYm,
  onChangeCustomStart,
  onChangeCustomEnd,
  viewMode,
  onChangeViewMode,
  compact = false,
}) => {
  const yearsDesc = useMemo(
    () => extractAvailableYearsDesc(availableMonthsAsc),
    [availableMonthsAsc]
  );

  const presetButtons: Array<{ id: PeriodRangePreset; label: string }> = useMemo(() => {
    const list: Array<{ id: PeriodRangePreset; label: string }> = [
      { id: '6m', label: '6 Bln Terakhir' },
      { id: '3m', label: '3 Bln' },
      { id: '12m', label: '12 Bln' },
      ...yearsDesc.map((yr) => ({ id: `year:${yr}` as PeriodRangePreset, label: yr })),
      { id: 'all', label: `Semua (${availableMonthsAsc.length})` },
      { id: 'custom', label: 'Rentang' },
    ];
    return list;
  }, [yearsDesc, availableMonthsAsc.length]);

  const effectiveStart = customStartYm || availableMonthsAsc[0] || '';
  const effectiveEnd =
    customEndYm || availableMonthsAsc[availableMonthsAsc.length - 1] || '';

  return (
    <div
      className={`flex flex-wrap items-center justify-between gap-2 ${
        compact ? '' : 'surface-card px-3.5 py-2.5'
      }`}
    >
      <div className="flex flex-wrap items-center gap-1.5 min-w-0">
        <span
          className="inline-flex items-center gap-1 text-[11px] font-bold mr-0.5 shrink-0"
          style={{ color: 'var(--text-muted)' }}
        >
          <Calendar className="h-3.5 w-3.5" style={{ color: 'var(--accent-primary)' }} />
          <span>Periode:</span>
        </span>
        <div className="flex flex-wrap items-center gap-1">
          {presetButtons.map((btn) => {
            const active = preset === btn.id;
            return (
              <button
                key={btn.id}
                type="button"
                onClick={() => onChangePreset(btn.id)}
                className="px-2.5 py-1 rounded-lg text-[11px] font-bold border transition cursor-pointer whitespace-nowrap"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--accent-primary)',
                        borderColor: 'var(--accent-primary)',
                        color: 'var(--accent-on-primary, #ffffff)',
                      }
                    : {
                        backgroundColor: 'var(--bg-surface-muted)',
                        borderColor: 'var(--border-subtle)',
                        color: 'var(--text-secondary)',
                      }
                }
              >
                {btn.label}
              </button>
            );
          })}
        </div>

        {preset === 'custom' && availableMonthsAsc.length > 0 && (
          <div
            className="inline-flex items-center gap-1 rounded-lg border px-2 h-7 text-[11px]"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--accent-primary)',
            }}
          >
            <select
              aria-label="Dari Bulan"
              value={effectiveStart}
              onChange={(e) => onChangeCustomStart(e.target.value)}
              className="bg-transparent font-bold outline-none cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {availableMonthsAsc.map((ym) => (
                <option key={ym} value={ym} title={formatYearMonthId(ym)}>
                  {shortLabelYm(ym)}
                </option>
              ))}
            </select>
            <span style={{ color: 'var(--text-muted)' }}>–</span>
            <select
              aria-label="Sampai Bulan"
              value={effectiveEnd}
              onChange={(e) => onChangeCustomEnd(e.target.value)}
              className="bg-transparent font-bold outline-none cursor-pointer"
              style={{ color: 'var(--text-primary)' }}
            >
              {availableMonthsAsc.map((ym) => (
                <option key={ym} value={ym} title={formatYearMonthId(ym)}>
                  {shortLabelYm(ym)}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {viewMode && onChangeViewMode && (
        <div
          className="inline-flex items-center rounded-lg border p-0.5 text-[11px] font-bold shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-surface-muted)',
          }}
        >
          {(
            [
              { id: 'both', label: 'Grafik & Tabel', icon: LayoutGrid },
              { id: 'chart', label: 'Grafik', icon: BarChart3 },
              { id: 'table', label: 'Tabel', icon: Table2 },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            const active = viewMode === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onChangeViewMode(item.id)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md transition cursor-pointer whitespace-nowrap"
                style={
                  active
                    ? {
                        backgroundColor: 'var(--bg-surface)',
                        color: 'var(--accent-primary)',
                        boxShadow: '0 1px 2px rgba(0,0,0,0.06)',
                      }
                    : { color: 'var(--text-secondary)' }
                }
              >
                <Icon className="h-3 w-3" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
};
