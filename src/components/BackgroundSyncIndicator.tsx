import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  RotateCcw,
  X,
} from 'lucide-react';
import {
  backgroundSyncQueue,
  type BackgroundSyncState,
} from '../services/backgroundSyncQueue';
import { SmartLoader } from './SmartLoader';

export const BackgroundSyncIndicator: React.FC = () => {
  const [syncState, setSyncState] = useState<BackgroundSyncState>(() =>
    backgroundSyncQueue.getState()
  );
  const [expanded, setExpanded] = useState(false);
  const [showAllDoneBanner, setShowAllDoneBanner] = useState(false);

  useEffect(() => {
    const unsub = backgroundSyncQueue.subscribe((next) => {
      setSyncState(next);
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (syncState.pendingCount > 0 || syncState.failedTasks.length > 0) {
      setShowAllDoneBanner(false);
      return;
    }
    if (!syncState.lastAllDoneAt) return;
    const elapsed = Date.now() - syncState.lastAllDoneAt;
    if (elapsed > 4000) return;

    setShowAllDoneBanner(true);
    const timer = window.setTimeout(() => {
      setShowAllDoneBanner(false);
      setExpanded(false);
    }, Math.max(1200, 3600 - elapsed));
    return () => window.clearTimeout(timer);
  }, [syncState.lastAllDoneAt, syncState.pendingCount, syncState.failedTasks.length]);

  const isActive = syncState.pendingCount > 0;
  const hasErrors = syncState.failedTasks.length > 0;
  const isVisible = isActive || hasErrors || showAllDoneBanner;

  const recentVisibleTasks = [...syncState.tasks]
    .filter((t) => t.status === 'syncing' || t.status === 'queued' || t.status === 'error' || (t.status === 'done' && Date.now() - (t.completedAt || 0) < 15000))
    .slice(-6)
    .reverse();

  return (
    <AnimatePresence>
      {isVisible && (
        <motion.div
          initial={{ opacity: 0, y: 18, scale: 0.96 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 14, scale: 0.96 }}
          transition={{ duration: 0.22, ease: [0.16, 1, 0.3, 1] }}
          className="fixed bottom-20 right-3 sm:right-5 lg:bottom-5 z-40 max-w-[calc(100vw-1.5rem)] sm:max-w-sm"
        >
          <div
            className="rounded-2xl shadow-xl border overflow-hidden backdrop-blur-md"
            style={{
              backgroundColor: 'var(--bg-popover)',
              borderColor: hasErrors
                ? 'var(--semantic-error-border)'
                : isActive
                  ? 'var(--border-subtle)'
                  : 'var(--semantic-success-border)',
            }}
          >
            {/* Header Bar */}
            <div className="flex items-center justify-between gap-2.5 px-3.5 py-2.5">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className="flex items-center gap-2.5 min-w-0 text-left cursor-pointer"
              >
                {isActive ? (
                  <span className="inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0 bg-[var(--accent-soft)] text-[var(--accent-primary)]">
                    <SmartLoader size="xs" />
                  </span>
                ) : hasErrors ? (
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0"
                    style={{
                      backgroundColor: 'var(--semantic-error-badge-bg)',
                      color: 'var(--semantic-error-solid)',
                    }}
                  >
                    <AlertCircle className="h-3.5 w-3.5" />
                  </span>
                ) : (
                  <span
                    className="inline-flex h-6 w-6 items-center justify-center rounded-full shrink-0"
                    style={{
                      backgroundColor: 'var(--semantic-success-badge-bg)',
                      color: 'var(--semantic-success-solid)',
                    }}
                  >
                    <CheckCircle2 className="h-3.5 w-3.5" />
                  </span>
                )}

                <div className="min-w-0">
                  <p
                    className="text-xs font-bold truncate leading-tight"
                    style={{
                      color: hasErrors
                        ? 'var(--semantic-error-text)'
                        : !isActive
                          ? 'var(--semantic-success-text)'
                          : 'var(--text-primary)',
                    }}
                  >
                    {isActive
                      ? syncState.pendingCount > 1
                        ? `Menyimpan ${syncState.pendingCount} perubahan...`
                        : 'Menyimpan di latar belakang...'
                      : hasErrors
                        ? `${syncState.failedTasks.length} simpanan perlu dicoba ulang`
                        : syncState.lastDoneSummary || 'Semua perubahan tersimpan'}
                  </p>
                  {isActive && syncState.syncingTask && (
                    <p
                      className="text-[11px] truncate leading-tight mt-0.5"
                      style={{ color: 'var(--text-muted)' }}
                    >
                      {syncState.syncingTask.label}
                    </p>
                  )}
                </div>
              </button>

              <div className="flex items-center gap-1 shrink-0">
                {hasErrors && !isActive && (
                  <button
                    type="button"
                    onClick={() => backgroundSyncQueue.retryAllFailed()}
                    className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-bold cursor-pointer transition-opacity hover:opacity-90"
                    style={{
                      backgroundColor: 'var(--semantic-error-solid)',
                      color: '#ffffff',
                    }}
                    title="Coba simpan ulang semua"
                  >
                    <RotateCcw className="h-3 w-3" />
                    <span>Coba Lagi</span>
                  </button>
                )}

                {recentVisibleTasks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setExpanded((v) => !v)}
                    className="p-1 rounded-lg hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label={expanded ? 'Tutup rincian simpan' : 'Lihat rincian simpan'}
                  >
                    {expanded ? (
                      <ChevronDown className="h-3.5 w-3.5" />
                    ) : (
                      <ChevronUp className="h-3.5 w-3.5" />
                    )}
                  </button>
                )}

                {!isActive && (
                  <button
                    type="button"
                    onClick={() => {
                      if (hasErrors) backgroundSyncQueue.clearFailed();
                      setShowAllDoneBanner(false);
                      setExpanded(false);
                    }}
                    className="p-1 rounded-lg hover:bg-[var(--bg-surface-muted)] transition-colors cursor-pointer"
                    style={{ color: 'var(--text-muted)' }}
                    aria-label="Tutup pemberitahuan simpan"
                  >
                    <X className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>

            {/* Expandable Task List */}
            <AnimatePresence initial={false}>
              {expanded && recentVisibleTasks.length > 0 && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  transition={{ duration: 0.18 }}
                  className="border-t overflow-hidden"
                  style={{ borderColor: 'var(--border-subtle)' }}
                >
                  <div className="max-h-56 overflow-y-auto divide-y divide-[var(--border-subtle)] px-3 py-1.5">
                    {recentVisibleTasks.map((task) => (
                      <div
                        key={task.id}
                        className="py-2 flex items-start justify-between gap-2 text-xs"
                      >
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            {task.status === 'syncing' ? (
                              <SmartLoader size="xs" />
                            ) : task.status === 'done' ? (
                              <CheckCircle2
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: 'var(--semantic-success-solid)' }}
                              />
                            ) : task.status === 'error' ? (
                              <AlertCircle
                                className="h-3.5 w-3.5 shrink-0"
                                style={{ color: 'var(--semantic-error-solid)' }}
                              />
                            ) : (
                              <span
                                className="h-2 w-2 rounded-full shrink-0"
                                style={{ backgroundColor: 'var(--text-muted)' }}
                              />
                            )}
                            <span
                              className="font-semibold truncate"
                              style={{ color: 'var(--text-primary)' }}
                            >
                              {task.label}
                            </span>
                          </div>
                          {task.status === 'error' && task.error ? (
                            <p
                              className="text-[11px] mt-0.5 leading-snug"
                              style={{ color: 'var(--semantic-error-text)' }}
                            >
                              {task.error}
                            </p>
                          ) : (
                            <p
                              className="text-[10px] mt-0.5"
                              style={{ color: 'var(--text-muted)' }}
                            >
                              {task.status === 'syncing'
                                ? 'Sedang menyimpan...'
                                : task.status === 'queued'
                                  ? 'Menunggu giliran simpan'
                                  : 'Sudah tersimpan'}
                            </p>
                          )}
                        </div>

                        {task.status === 'error' && (
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => backgroundSyncQueue.retryTask(task.id)}
                              className="inline-flex items-center gap-1 rounded-md px-2 py-1 text-[10px] font-bold cursor-pointer"
                              style={{
                                backgroundColor: 'var(--semantic-error-badge-bg)',
                                color: 'var(--semantic-error-text)',
                              }}
                            >
                              <RotateCcw className="h-2.5 w-2.5" />
                              <span>Ulang</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => backgroundSyncQueue.dismissTask(task.id)}
                              className="p-1 rounded-md hover:bg-[var(--bg-surface-muted)] cursor-pointer"
                              style={{ color: 'var(--text-muted)' }}
                              title="Abaikan"
                            >
                              <X className="h-3 w-3" />
                            </button>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
