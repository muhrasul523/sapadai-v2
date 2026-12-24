import React, { useEffect } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import { X } from 'lucide-react';
import { SMOOTH_EASE } from './SmoothTransition';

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
 * Compact, accessible modal capped at 88vh (never hits top/bottom edges).
 * - ESC key closes immediately
 * - Clicking backdrop outside modal closes immediately
 * - Pressing Enter inside inputs submits the wrapped form (except inside textarea / search dropdowns)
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
  useEffect(() => {
    if (!open) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [open, onClose]);

  const innerContent = (
    <>
      {!hideHeader && (
        <div
          className="px-4 sm:px-5 py-3 border-b flex items-start justify-between gap-3 shrink-0"
          style={{ borderColor: 'var(--border-subtle)' }}
        >
          <div className="flex items-center gap-3 min-w-0">
            {headerLeft && <div className="shrink-0">{headerLeft}</div>}
            <div className="min-w-0">
              {title && (
                <h3 className="text-sm sm:text-base font-bold leading-snug" style={{ color: 'var(--text-primary)' }}>
                  {title}
                </h3>
              )}
              {subtitle && (
                <div className="mt-0.5 text-[11px]" style={{ color: 'var(--text-muted)' }}>
                  {subtitle}
                </div>
              )}
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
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

      <div className="px-4 sm:px-5 py-3.5 overflow-y-auto flex-1 min-h-0">{children}</div>

      {footer && (
        <div
          className="px-4 sm:px-5 py-2.5 border-t flex flex-wrap items-center justify-end gap-2 shrink-0"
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

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.18, ease: SMOOTH_EASE }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-2.5 sm:p-4 backdrop-blur-xs"
          role="dialog"
          aria-modal="true"
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) onClose();
          }}
        >
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.97 }}
            transition={{ duration: 0.22, ease: SMOOTH_EASE }}
            className={`surface-card w-full ${maxWidthClass} max-h-[90vh] flex flex-col overflow-hidden shadow-2xl`}
            style={{ backgroundColor: 'var(--bg-popover)' }}
          >
            {onSubmit ? (
              <form
                onSubmit={onSubmit}
                className="flex flex-col max-h-[90vh] min-h-0"
              >
                {innerContent}
              </form>
            ) : (
              innerContent
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
