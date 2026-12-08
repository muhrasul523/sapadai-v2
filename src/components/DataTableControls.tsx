import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ChevronsLeft,
  ChevronsRight,
} from 'lucide-react';

export type PageSizeOption = 10 | 20 | 50 | 100 | 500 | 'ALL';
export type SortDirection = 'asc' | 'desc';

export const PAGE_SIZE_OPTIONS: { value: PageSizeOption; label: string }[] = [
  { value: 10, label: '10' },
  { value: 20, label: '20' },
  { value: 50, label: '50' },
  { value: 100, label: '100' },
  { value: 500, label: '500' },
  { value: 'ALL', label: 'Semua' },
];

export function compareSortValues(
  a: string | number | boolean | null | undefined,
  b: string | number | boolean | null | undefined,
  dir: SortDirection
): number {
  const mult = dir === 'asc' ? 1 : -1;
  const aEmpty = a === null || a === undefined || a === '';
  const bEmpty = b === null || b === undefined || b === '';
  if (aEmpty && bEmpty) return 0;
  if (aEmpty) return 1;
  if (bEmpty) return -1;

  if (typeof a === 'number' && typeof b === 'number') {
    return (a - b) * mult;
  }
  if (typeof a === 'boolean' && typeof b === 'boolean') {
    return (Number(a) - Number(b)) * mult;
  }
  return (
    String(a).localeCompare(String(b), 'id', {
      numeric: true,
      sensitivity: 'base',
    }) * mult
  );
}

interface UseDataTableParams<T, K extends string> {
  items: T[];
  initialSortKey: K;
  initialSortDir?: SortDirection;
  defaultPageSize?: PageSizeOption;
  getSortValue: (item: T, key: K) => string | number | boolean | null | undefined;
}

export function useDataTable<T, K extends string>({
  items,
  initialSortKey,
  initialSortDir = 'asc',
  defaultPageSize = 20,
  getSortValue,
}: UseDataTableParams<T, K>) {
  const [sortKey, setSortKey] = useState<K>(initialSortKey);
  const [sortDir, setSortDir] = useState<SortDirection>(initialSortDir);
  const [page, setPage] = useState<number>(1);
  const [pageSize, setPageSizeState] = useState<PageSizeOption>(defaultPageSize);
  const [isTransitioning, setIsTransitioning] = useState(false);

  const toggleSort = (key: K) => {
    if (sortKey === key) {
      setSortDir((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
    setPage(1);
  };

  const sortedItems = useMemo(() => {
    const copy = [...items];
    copy.sort((a, b) => compareSortValues(getSortValue(a, sortKey), getSortValue(b, sortKey), sortDir));
    return copy;
  }, [items, sortKey, sortDir, getSortValue]);

  const totalItems = sortedItems.length;
  const effectiveSize = pageSize === 'ALL' ? Math.max(1, totalItems) : pageSize;
  const totalPages = Math.max(1, Math.ceil(totalItems / effectiveSize));
  const safePage = Math.min(Math.max(1, page), totalPages);

  useEffect(() => {
    if (page !== safePage) {
      setPage(safePage);
    }
  }, [page, safePage]);

  const triggerMicroSkeleton = (nextTotal: number) => {
    if (nextTotal > 40) {
      setIsTransitioning(true);
      window.setTimeout(() => setIsTransitioning(false), 150);
    }
  };

  const handleSetPage = (nextPage: number) => {
    const clamped = Math.min(Math.max(1, nextPage), totalPages);
    if (clamped !== safePage) {
      triggerMicroSkeleton(totalItems);
      setPage(clamped);
    }
  };

  const handleSetPageSize = (nextSize: PageSizeOption) => {
    triggerMicroSkeleton(totalItems);
    setPageSizeState(nextSize);
    setPage(1);
  };

  const startIndex = totalItems === 0 ? 0 : (safePage - 1) * effectiveSize;
  const endIndex = pageSize === 'ALL' ? totalItems : Math.min(totalItems, startIndex + effectiveSize);

  const paginatedItems = useMemo(() => {
    if (pageSize === 'ALL') return sortedItems;
    return sortedItems.slice(startIndex, endIndex);
  }, [sortedItems, pageSize, startIndex, endIndex]);

  return {
    sortKey,
    sortDir,
    toggleSort,
    page: safePage,
    setPage: handleSetPage,
    pageSize,
    setPageSize: handleSetPageSize,
    totalItems,
    totalPages,
    startIndex,
    endIndex,
    sortedItems,
    paginatedItems,
    isTransitioning,
  };
}

interface SortableHeaderProps<K extends string> {
  label: string;
  sortKey: K;
  activeKey: K;
  direction: SortDirection;
  onToggle: (key: K) => void;
  align?: 'left' | 'right' | 'center';
  className?: string;
}

export function SortableHeader<K extends string>({
  label,
  sortKey,
  activeKey,
  direction,
  onToggle,
  align = 'left',
  className = '',
}: SortableHeaderProps<K>) {
  const isActive = activeKey === sortKey;
  const justifyClass =
    align === 'right' ? 'justify-end' : align === 'center' ? 'justify-center' : 'justify-start';

  return (
    <th
      className={`py-3 px-4 font-semibold select-none whitespace-nowrap ${
        align === 'right' ? 'text-right' : align === 'center' ? 'text-center' : 'text-left'
      } ${className}`}
    >
      <button
        type="button"
        onClick={() => onToggle(sortKey)}
        className={`inline-flex items-center gap-1.5 cursor-pointer transition-colors hover:opacity-85 ${justifyClass}`}
        style={{ color: isActive ? 'var(--accent-primary)' : 'inherit' }}
      >
        <span>{label}</span>
        {isActive ? (
          direction === 'asc' ? (
            <ArrowUp className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <ArrowDown className="h-3.5 w-3.5 shrink-0" />
          )
        ) : (
          <ArrowUpDown className="h-3 w-3 shrink-0 opacity-45" />
        )}
      </button>
    </th>
  );
}

interface TablePaginationProps {
  page: number;
  totalPages: number;
  pageSize: PageSizeOption;
  totalItems: number;
  startIndex: number;
  endIndex: number;
  onPageChange: (page: number) => void;
  onPageSizeChange: (size: PageSizeOption) => void;
  itemLabel?: string;
}

export const TablePagination: React.FC<TablePaginationProps> = ({
  page,
  totalPages,
  pageSize,
  totalItems,
  startIndex,
  endIndex,
  onPageChange,
  onPageSizeChange,
  itemLabel = 'data',
}) => {
  const pageNumbers = useMemo(() => {
    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
      for (let i = 1; i <= totalPages; i++) pages.push(i);
      return pages;
    }
    pages.push(1);
    if (page > 3) pages.push('ellipsis');
    const start = Math.max(2, page - 1);
    const end = Math.min(totalPages - 1, page + 1);
    for (let i = start; i <= end; i++) pages.push(i);
    if (page < totalPages - 2) pages.push('ellipsis');
    pages.push(totalPages);
    return pages;
  }, [page, totalPages]);

  return (
    <div
      className="px-4 py-3 border-t flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
      style={{
        borderColor: 'var(--border-subtle)',
        backgroundColor: 'var(--bg-surface-muted)',
      }}
    >
      {/* Left: Range summary + Rows per page */}
      <div className="flex flex-wrap items-center gap-3">
        <span className="tabular-nums" style={{ color: 'var(--text-secondary)' }}>
          {totalItems === 0 ? (
            `0 ${itemLabel}`
          ) : (
            <>
              Menampilkan{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {(startIndex + 1).toLocaleString('id-ID')}–{endIndex.toLocaleString('id-ID')}
              </strong>{' '}
              dari{' '}
              <strong style={{ color: 'var(--text-primary)' }}>
                {totalItems.toLocaleString('id-ID')}
              </strong>{' '}
              {itemLabel}
            </>
          )}
        </span>

        <label className="inline-flex items-center gap-1.5" style={{ color: 'var(--text-muted)' }}>
          <span>Tampilkan</span>
          <select
            value={String(pageSize)}
            onChange={(e) => {
              const raw = e.target.value;
              onPageSizeChange(raw === 'ALL' ? 'ALL' : (Number(raw) as PageSizeOption));
            }}
            className="rounded-lg border px-2 py-1 text-xs font-semibold tabular-nums cursor-pointer"
            style={{
              backgroundColor: 'var(--bg-surface)',
              borderColor: 'var(--border-subtle)',
              color: 'var(--text-primary)',
            }}
            aria-label="Jumlah data per halaman"
          >
            {PAGE_SIZE_OPTIONS.map((opt) => (
              <option key={String(opt.value)} value={String(opt.value)}>
                {opt.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Right: Page buttons */}
      {pageSize !== 'ALL' && totalPages > 1 && (
        <div className="flex items-center gap-1 self-end sm:self-auto">
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(1)}
            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Halaman Pertama"
            aria-label="Halaman Pertama"
          >
            <ChevronsLeft className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={page <= 1}
            onClick={() => onPageChange(page - 1)}
            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Sebelumnya"
            aria-label="Sebelumnya"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
          </button>

          {pageNumbers.map((p, idx) =>
            p === 'ellipsis' ? (
              <span
                key={`el-${idx}`}
                className="px-1.5 text-[11px] select-none"
                style={{ color: 'var(--text-muted)' }}
              >
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPageChange(p)}
                className="min-w-[28px] h-7 px-2 rounded-lg border text-xs font-semibold tabular-nums cursor-pointer transition-colors"
                style={{
                  borderColor: p === page ? 'var(--accent-primary)' : 'var(--border-subtle)',
                  backgroundColor: p === page ? 'var(--accent-primary)' : 'var(--bg-surface)',
                  color: p === page ? '#ffffff' : 'var(--text-primary)',
                }}
              >
                {p}
              </button>
            )
          )}

          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(page + 1)}
            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Berikutnya"
            aria-label="Berikutnya"
          >
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => onPageChange(totalPages)}
            className="p-1.5 rounded-lg border cursor-pointer disabled:opacity-35 disabled:cursor-not-allowed"
            style={{
              borderColor: 'var(--border-subtle)',
              backgroundColor: 'var(--bg-surface)',
              color: 'var(--text-primary)',
            }}
            title="Halaman Terakhir"
            aria-label="Halaman Terakhir"
          >
            <ChevronsRight className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
    </div>
  );
};

interface TableSkeletonRowsProps {
  rows?: number;
  columns: number;
}

/**
 * Shimmer skeleton rows rendered inside <tbody> while loading or switching large pages.
 */
export const TableSkeletonRows: React.FC<TableSkeletonRowsProps> = ({
  rows = 6,
  columns,
}) => (
  <>
    {Array.from({ length: rows }).map((_, rIdx) => (
      <tr key={`sk-row-${rIdx}`} className="animate-pulse">
        {Array.from({ length: columns }).map((__, cIdx) => {
          const widthClass =
            cIdx === 0
              ? 'w-10'
              : cIdx === 1
                ? 'w-32'
                : cIdx === columns - 1
                  ? 'w-16 ml-auto'
                  : cIdx % 2 === 0
                    ? 'w-24'
                    : 'w-28';
          return (
            <td key={`sk-cell-${rIdx}-${cIdx}`} className="py-3.5 px-4">
              <div
                className={`h-3.5 rounded-md ${widthClass}`}
                style={{ backgroundColor: 'var(--border-subtle)' }}
              />
            </td>
          );
        })}
      </tr>
    ))}
  </>
);

interface CardGridSkeletonProps {
  count?: number;
  gridClassName?: string;
}

export const CardGridSkeleton: React.FC<CardGridSkeletonProps> = ({
  count = 6,
  gridClassName = 'grid-cols-1 md:grid-cols-2 lg:grid-cols-3',
}) => (
  <div className={`grid ${gridClassName} gap-4`}>
    {Array.from({ length: count }).map((_, idx) => (
      <div key={`card-sk-${idx}`} className="surface-card p-5 space-y-3 animate-pulse">
        <div className="flex items-center justify-between gap-2">
          <div className="h-4 w-24 rounded-md" style={{ backgroundColor: 'var(--border-subtle)' }} />
          <div className="h-4 w-16 rounded-md" style={{ backgroundColor: 'var(--border-subtle)' }} />
        </div>
        <div className="h-4 w-3/4 rounded-md" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <div className="h-3 w-full rounded-md" style={{ backgroundColor: 'var(--border-subtle)' }} />
        <div className="h-3 w-2/3 rounded-md" style={{ backgroundColor: 'var(--border-subtle)' }} />
      </div>
    ))}
  </div>
);
