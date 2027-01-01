import React, { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { SMOOTH_EASE } from './SmoothTransition';

/**
 * Global LIFO Modal Stack Manager.
 * Menjamin setiap pop-up modal baru SELALU muncul di atas pop-up modal sebelumnya
 * secara bertingkat & berurutan sesuai waktu dibuka, terlepas dari urutan JSX
 * maupun stacking context parent (transform/overflow).
 */
const MODAL_BASE_Z = 200;
const MODAL_Z_STEP = 10;

interface StackEntry {
  id: number;
  zIndex: number;
}

let modalStackSeq = 0;
const openModalStack: StackEntry[] = [];
let savedBodyOverflow: string | null = null;

/** Mengembalikan z-index tertinggi dari modal yang sedang terbuka (atau 190 jika tidak ada modal). */
export function getTopModalZIndex(): number {
  if (openModalStack.length === 0) return MODAL_BASE_Z - MODAL_Z_STEP;
  return openModalStack[openModalStack.length - 1].zIndex;
}

function syncModalBodyScrollLock(): void {
  if (typeof document === 'undefined') return;
  if (openModalStack.length > 0) {
    if (savedBodyOverflow === null) {
      savedBodyOverflow = document.body.style.overflow;
    }
    document.body.style.overflow = 'hidden';
  } else if (savedBodyOverflow !== null) {
    document.body.style.overflow = savedBodyOverflow;
    savedBodyOverflow = null;
  }
}

export function useModalStack(
  open: boolean,
  onClose?: () => void
): { zIndex: number; stackDepth: number } {
  const entryRef = useRef<StackEntry | null>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const [layer, setLayer] = useState<{ zIndex: number; stackDepth: number }>(() => ({
    zIndex: MODAL_BASE_Z,
    stackDepth: 0,
  }));

  // Hanya bergantung pada [open] agar re-render parent / arrow function onClose baru
  // TIDAK pernah mengubah posisi tumpukan modal yang sudah terbuka.
  useLayoutEffect(() => {
    if (!open) return;

    const stackDepth = openModalStack.length;
    const prevTopZ = stackDepth > 0 ? openModalStack[stackDepth - 1].zIndex : MODAL_BASE_Z - MODAL_Z_STEP;
    const nextZ = prevTopZ + MODAL_Z_STEP;
    const entry: StackEntry = { id: ++modalStackSeq, zIndex: nextZ };

    openModalStack.push(entry);
    entryRef.current = entry;
    setLayer({ zIndex: nextZ, stackDepth });
    syncModalBodyScrollLock();

    return () => {
      const idx = openModalStack.findIndex((item) => item.id === entry.id);
      if (idx >= 0) {
        openModalStack.splice(idx, 1);
      }
      if (entryRef.current?.id === entry.id) {
        entryRef.current = null;
      }
      syncModalBodyScrollLock();
    };
  }, [open]);

  // Hanya modal paling atas (topmost) yang merespons tombol Escape
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      const top = openModalStack[openModalStack.length - 1];
      if (!top || !entryRef.current || top.id !== entryRef.current.id) return;
      e.preventDefault();
      e.stopPropagation();
      onCloseRef.current?.();
    };
    window.addEventListener('keydown', handleKeyDown, true);
    return () => {
      window.removeEventListener('keydown', handleKeyDown, true);
    };
  }, [open]);

  return layer;
}

interface ModalOverlayPortalProps {
  open: boolean;
  onClose?: () => void;
  className?: string;
  style?: React.CSSProperties;
  ariaLabel?: string;
  closeOnBackdropClick?: boolean;
  children: React.ReactNode;
}

/**
 * Wrapper portal bertingkat untuk pop-up modal kustom / lightbox agar ikut antrean z-index global.
 */
export const ModalOverlayPortal: React.FC<ModalOverlayPortalProps> = ({
  open,
  onClose,
  className = 'fixed inset-0 flex items-center justify-center bg-black/55 p-2.5 sm:p-4 backdrop-blur-xs',
  style,
  ariaLabel,
  closeOnBackdropClick = true,
  children,
}) => {
  const { zIndex } = useModalStack(open, onClose);
  if (!open || typeof document === 'undefined') return null;

  return createPortal(
    <div
      className={className}
      style={{ ...style, zIndex }}
      role="dialog"
      aria-modal="true"
      aria-label={ariaLabel}
      onMouseDown={(e) => {
        if (closeOnBackdropClick && e.target === e.currentTarget) {
          onClose?.();
        }
      }}
    >
      {children}
    </div>,
    document.body
  );
};

interface AppModalProps {
  open: boolean;
  onClose: () => void;
  title?: React.ReactNode;
  subtitle?: React.ReactNode;
  maxWidthClass?: string;
  footer?: React.ReactNode;
  children: React.ReactNode;
  /** Optional form submit handler; wraps body + footer inside a form so Enter submits cleanly */
  onSubmit?: (e: React.FormEvent) => void;
  /** Optional header left slot (e.g., BrandMark or Avatar) */
  headerLeft?: React.ReactNode;
  /** Optional header right slot before the close button */
  headerExtra?: React.ReactNode;
  /** Hide default header when custom header is rendered in children */
  hideHeader?: boolean;
}

/**
 * Compact, accessible, stacked-portal modal capped at 92vh.
 * - Dirender lewat Portal ke document.body dengan z-index bertingkat otomatis
 * - Modal baru yang dibuka dari dalam modal lain SELALU tampil di atasnya
 * - ESC hanya menutup modal paling atas
 * - Clicking backdrop outside modal closes immediately
 */
export const AppModal: React.FC<AppModalProps> = ({
  open,
  onClose,
  title,
  subtitle,
  maxWidthClass = 'max-w-xl',
  footer,
  children,
  onSubmit,
  headerLeft,
  headerExtra,
  hideHeader = false,
}) => {
  const { zIndex, stackDepth } = useModalStack(open, onClose);

  const innerContent = (
    <>
      {!hideHeader && (
        <div
          className="px-3.5 sm:px-4 py-2.5 border-b flex items-start justify-between gap-2.5 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-2.5 min-w-0">
            {headerLeft && <div className="shrink-0">{headerLeft}</div>}
            <div className="min-w-0">
              {title && (
                <h3
                  className="text-sm sm:text-[15px] font-bold leading-snug"
                  style={{ color: 'var(--text-primary)' }}
                >
                  {title}
                </h3>
              )}
              {subtitle && (
                <div className="mt-0.5 text-[11px] leading-snug" style={{ color: 'var(--text-muted)' }}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {headerExtra}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
              style={{ color: 'var(--text-muted)' }}
              aria-label="Tutup jendela (Esc)"
              title="Tutup (Esc)"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      <div className="px-3.5 sm:px-4 py-3 overflow-y-auto flex-1 min-h-0">{children}</div>

      {footer && (
        <div
          className="px-3.5 sm:px-4 py-2.5 border-t flex flex-wrap items-center justify-end gap-2 shrink-0"
          style={{
            borderColor: 'var(--border-subtle)',
            backgroundColor: 'var(--bg-popover)',
          }}
        >
          {footer}
        </div>
      )}
    </>
  );

  if (typeof document === 'undefined') return null;

  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.22, ease: SMOOTH_EASE }}
          className={`fixed inset-0 flex items-center justify-center p-2 sm:p-3.5 backdrop-blur-xs ${
            stackDepth > 0 ? 'bg-black/45' : 'bg-black/55'
          }`}
          style={{ zIndex }}
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 8, scale: 0.985 }}
            transition={{ duration: 0.28, ease: SMOOTH_EASE }}
            className={`surface-card w-full ${maxWidthClass} max-h-[92vh] flex flex-col overflow-hidden ${
              stackDepth > 0
                ? 'shadow-[0_24px_64px_rgba(0,0,0,0.42)] ring-1 ring-white/15'
                : 'shadow-2xl'
            }`}
            style={{ backgroundColor: 'var(--bg-popover)', willChange: 'transform, opacity' }}
          >
            {onSubmit ? (
              <form
                onSubmit={onSubmit}
                className="flex flex-col max-h-[92vh] min-h-0"
              >
                {innerContent}
              </form>
            ) : (
              innerContent
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body
  );
};
