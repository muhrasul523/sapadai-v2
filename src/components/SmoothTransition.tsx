import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

export const SMOOTH_EASE: [number, number, number, number] = [0.22, 1, 0.36, 1];

interface SmoothPageSlideProps {
  pageKey: string;
  direction?: number; // 1 = slide from right, -1 = slide from left
  children: React.ReactNode;
}

/**
 * Transisi halaman/tab lembut bergeser halus (tanpa cut/patah-patah).
 */
export const SmoothPageSlide: React.FC<SmoothPageSlideProps> = ({
  pageKey,
  direction = 1,
  children,
}) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        initial={{ opacity: 0, x: direction >= 0 ? 18 : -18, y: 4 }}
        animate={{ opacity: 1, x: 0, y: 0 }}
        exit={{ opacity: 0, x: direction >= 0 ? -14 : 14, y: -2 }}
        transition={{ duration: 0.26, ease: SMOOTH_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface SmoothTabPanelProps {
  tabKey: string;
  children: React.ReactNode;
  className?: string;
}

export const SmoothTabPanel: React.FC<SmoothTabPanelProps> = ({
  tabKey,
  children,
  className = '',
}) => {
  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={tabKey}
        className={className}
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        exit={{ opacity: 0, y: -8 }}
        transition={{ duration: 0.22, ease: SMOOTH_EASE }}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface TopTransitionBarProps {
  active: boolean;
}

/**
 * Garis progres tipis di atas viewport saat perpindahan peran atau sinkronisasi GAS.
 */
export const TopTransitionBar: React.FC<TopTransitionBarProps> = ({ active }) => {
  return (
    <AnimatePresence>
      {active && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          className="fixed top-0 left-0 right-0 z-[60] h-[3px] overflow-hidden pointer-events-none"
          style={{ backgroundColor: 'rgba(1, 106, 92, 0.14)' }}
        >
          <motion.div
            className="h-full w-1/3 rounded-full"
            style={{
              background: 'linear-gradient(90deg, var(--accent-primary), var(--accent-gold))',
            }}
            animate={{ x: ['-100%', '340%'] }}
            transition={{ duration: 0.9, repeat: Infinity, ease: [0.4, 0, 0.2, 1] }}
          />
        </motion.div>
      )}
    </AnimatePresence>
  );
};
