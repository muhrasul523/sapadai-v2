import React from 'react';
import { AnimatePresence, motion } from 'motion/react';

/**
 * Kurva decelerate lembut ala macOS/iOS (cubic-bezier 0.16, 1, 0.3, 1)
 * untuk perpindahan layar, tab, modal, dan panel yang halus tanpa patah.
 */
export const SMOOTH_EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
export const SMOOTH_EXIT_EASE: [number, number, number, number] = [0.4, 0, 1, 1];

interface SmoothPageSlideProps {
  /** Unique key representing the current view / session */
  pageKey: string;
  /** Direction of horizontal slide: 1 = forward (slides from right), -1 = backward (slides from left) */
  direction?: number;
  className?: string;
  children: React.ReactNode;
}

/**
 * Smooth directional screen transition for switching views/sessions.
 * Menggunakan pergeseran tipis + fade lembut berbasis GPU (transform & opacity)
 * agar perpindahan layar terasa halus, ringan, dan bebas flicker.
 */
export const SmoothPageSlide: React.FC<SmoothPageSlideProps> = ({
  pageKey,
  direction = 1,
  className = '',
  children,
}) => {
  const enterX = direction >= 0 ? 16 : -16;
  const exitX = direction >= 0 ? -10 : 10;

  return (
    <AnimatePresence mode="wait" initial={false}>
      <motion.div
        key={pageKey}
        initial={{ opacity: 0, x: enterX, y: 3 }}
        animate={{
          opacity: 1,
          x: 0,
          y: 0,
          transition: {
            duration: 0.32,
            ease: SMOOTH_EASE,
          },
        }}
        exit={{
          opacity: 0,
          x: exitX,
          y: -2,
          transition: {
            duration: 0.18,
            ease: SMOOTH_EXIT_EASE,
          },
        }}
        style={{ willChange: 'transform, opacity' }}
        className={className}
      >
        {children}
      </motion.div>
    </AnimatePresence>
  );
};

interface SmoothTabPanelProps {
  tabKey: string;
  className?: string;
  children: React.ReactNode;
}

/**
 * Subtle velvety lift + fade transition for tab switching inside modules.
 */
export const SmoothTabPanel: React.FC<SmoothTabPanelProps> = ({
  tabKey,
  className = '',
  children,
}) => (
  <AnimatePresence mode="wait" initial={false}>
    <motion.div
      key={tabKey}
      initial={{ opacity: 0, y: 7 }}
      animate={{
        opacity: 1,
        y: 0,
        transition: { duration: 0.28, ease: SMOOTH_EASE },
      }}
      exit={{
        opacity: 0,
        y: -4,
        transition: { duration: 0.16, ease: SMOOTH_EXIT_EASE },
      }}
      style={{ willChange: 'transform, opacity' }}
      className={className}
    >
      {children}
    </motion.div>
  </AnimatePresence>
);

interface SmoothRevealProps {
  className?: string;
  delay?: number;
  children: React.ReactNode;
}

/**
 * Gentle entrance for cards, sections, and collapsible containers.
 */
export const SmoothReveal: React.FC<SmoothRevealProps> = ({
  className = '',
  delay = 0,
  children,
}) => (
  <motion.div
    initial={{ opacity: 0, y: 8 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.3, delay, ease: SMOOTH_EASE }}
    style={{ willChange: 'transform, opacity' }}
    className={className}
  >
    {children}
  </motion.div>
);

/**
 * Slim top transition progress bar that glides softly during route/session changes.
 */
export const TopTransitionBar: React.FC<{ active: boolean }> = ({ active }) => (
  <AnimatePresence>
    {active && (
      <motion.div
        initial={{ scaleX: 0, opacity: 0.9 }}
        animate={{ scaleX: 0.85, opacity: 1 }}
        exit={{ scaleX: 1, opacity: 0 }}
        transition={{ duration: 0.36, ease: SMOOTH_EASE }}
        className="fixed top-0 left-0 right-0 h-[2.5px] z-[9999] origin-left pointer-events-none"
        style={{
          background:
            'linear-gradient(90deg, var(--accent-primary), var(--accent-secondary, var(--accent-primary)))',
        }}
      />
    )}
  </AnimatePresence>
);

