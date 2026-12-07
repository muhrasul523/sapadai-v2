import React from 'react';
import { motion } from 'motion/react';
import { Check, Loader2, Save } from 'lucide-react';

export type SaveVisualState = 'idle' | 'saving' | 'saved';

interface SaveButtonProps {
  type?: 'submit' | 'button';
  onClick?: () => void;
  state?: SaveVisualState;
  label?: string;
  savingLabel?: string;
  savedLabel?: string;
  disabled?: boolean;
  className?: string;
  icon?: React.ReactNode;
}

/**
 * Tactile Save Button with click feedback, saving spinner, and green checkmark confirmation pulse.
 */
export const SaveButton: React.FC<SaveButtonProps> = ({
  type = 'submit',
  onClick,
  state = 'idle',
  label = 'Simpan Perubahan',
  savingLabel = 'Menyimpan...',
  savedLabel = 'Tersimpan!',
  disabled = false,
  className = '',
  icon,
}) => {
  const isSaving = state === 'saving';
  const isSaved = state === 'saved';

  return (
    <motion.button
      type={type}
      onClick={onClick}
      disabled={disabled || isSaving}
      whileTap={{ scale: 0.96 }}
      animate={isSaved ? { scale: [1, 1.03, 1] } : { scale: 1 }}
      transition={{ duration: 0.24 }}
      className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-xs font-bold transition-all cursor-pointer disabled:opacity-65 disabled:cursor-not-allowed ${
        isSaved ? 'shadow-md' : 'btn-primary'
      } ${className}`}
      style={
        isSaved
          ? {
              backgroundColor: 'var(--status-success, #16a34a)',
              color: '#ffffff',
            }
          : undefined
      }
    >
      {isSaving ? (
        <>
          <Loader2 className="h-4 w-4 animate-spin" />
          <span>{savingLabel}</span>
        </>
      ) : isSaved ? (
        <>
          <Check className="h-4 w-4 stroke-[2.6]" />
          <span>{savedLabel}</span>
        </>
      ) : (
        <>
          {icon || <Save className="h-4 w-4" />}
          <span>{label}</span>
        </>
      )}
    </motion.button>
  );
};
