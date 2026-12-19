import React from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { Check, Save } from 'lucide-react';
import { SmartLoader } from './SmartLoader';

export type SaveButtonState = 'idle' | 'saving' | 'saved';
export type SaveVisualState = SaveButtonState;

interface SaveButtonProps {
  state: SaveButtonState;
  label?: string;
  savingLabel?: string;
  savedLabel?: string;
  onClick?: () => void;
  type?: 'button' | 'submit';
  disabled?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

export const SaveButton: React.FC<SaveButtonProps> = ({
  state,
  label = 'Simpan Perubahan',
  savingLabel = 'Menyimpan...',
  savedLabel = 'Tersimpan!',
  onClick,
  type = 'button',
  disabled = false,
  className = '',
  icon,
}) => {
  const isBusy = state === 'saving';
  const isSaved = state === 'saved';

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled || isBusy}
      whileTap={!disabled && !isBusy ? { scale: 0.97 } : undefined}
      animate={isSaved ? { scale: [1, 1.03, 1] } : undefined}
      transition={{ duration: 0.35 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-4 py-2.5 text-xs font-bold cursor-pointer disabled:opacity-60 disabled:cursor-not-allowed transition-colors ${
        isSaved ? 'shadow-md' : 'btn-primary'
      } ${className}`}
      style={
        isSaved
          ? {
              backgroundColor: 'var(--semantic-success-solid, #059669)',
              color: '#ffffff',
            }
          : undefined
      }
    >
      <AnimatePresence mode="wait" initial={false}>
        {isBusy ? (
          <motion.span
            key="saving"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-2"
          >
            <SmartLoader size="xs" inline tone="inherit" context="save-button" label={savingLabel} />
          </motion.span>
        ) : isSaved ? (
          <motion.span
            key="saved"
            initial={{ opacity: 0, scale: 0.7 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.8 }}
            transition={{ type: 'spring', stiffness: 450, damping: 22 }}
            className="inline-flex items-center gap-2"
          >
            <Check className="h-4 w-4 stroke-[2.6]" />
            <span>{savedLabel}</span>
          </motion.span>
        ) : (
          <motion.span
            key="idle"
            initial={{ opacity: 0, y: 4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.16 }}
            className="inline-flex items-center gap-2"
          >
            {icon ?? <Save className="h-4 w-4" />}
            <span>{label}</span>
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
};
