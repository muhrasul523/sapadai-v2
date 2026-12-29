export type BackgroundSyncTaskStatus = 'queued' | 'syncing' | 'done' | 'error';

export interface BackgroundSyncExecutionResult {
  ok: boolean;
  data?: Record<string, unknown>;
  error?: string;
  maintenanceBlocked?: boolean;
}

export interface BackgroundSyncSuccessContext {
  hasMorePending: boolean;
  hasMorePendingInScope: boolean;
  hasMorePendingSameAction: boolean;
}

export interface BackgroundSyncTask {
  id: string;
  label: string;
  action: string;
  scope?: string;
  dedupeKey?: string;
  status: BackgroundSyncTaskStatus;
  error?: string;
  attempts: number;
  createdAt: number;
  completedAt?: number;
}

export interface BackgroundSyncState {
  tasks: BackgroundSyncTask[];
  pendingCount: number;
  syncingTask: BackgroundSyncTask | null;
  failedTasks: BackgroundSyncTask[];
  lastAllDoneAt: number;
  lastDoneSummary: string;
}

export type BackgroundSyncEvent =
  | {
      type: 'batch_done';
      batchCount: number;
      lastLabel: string;
      completedAt: number;
    }
  | {
      type: 'task_error';
      task: BackgroundSyncTask;
      error: string;
    };

interface InternalTask extends BackgroundSyncTask {
  executor: () => Promise<BackgroundSyncExecutionResult>;
  onSuccess?: (res: BackgroundSyncExecutionResult, ctx: BackgroundSyncSuccessContext) => void;
  onError?: (err: string) => void;
}

const MAX_RECENT_HISTORY = 12;
const AUTO_RETRY_DELAY_MS = 1800;

class BackgroundSyncQueueManager {
  private tasks: InternalTask[] = [];
  private isProcessing = false;
  private stateListeners = new Set<(state: BackgroundSyncState) => void>();
  private eventListeners = new Set<(event: BackgroundSyncEvent) => void>();
  private waKickHandler: (() => void) | null = null;
  private waKickTimer: number | null = null;
  private batchSuccessCount = 0;
  private batchLastLabel = '';
  private lastAllDoneAt = 0;
  private lastDoneSummary = '';
  private beforeUnloadAttached = false;

  private handleBeforeUnload = (e: BeforeUnloadEvent) => {
    if (this.getPendingCount() > 0) {
      e.preventDefault();
      e.returnValue = 'Masih ada perubahan data yang sedang disimpan di latar belakang.';
    }
  };

  private syncBeforeUnloadGuard(): void {
    if (typeof window === 'undefined') return;
    const hasPending = this.getPendingCount() > 0;
    if (hasPending && !this.beforeUnloadAttached) {
      window.addEventListener('beforeunload', this.handleBeforeUnload);
      this.beforeUnloadAttached = true;
    } else if (!hasPending && this.beforeUnloadAttached) {
      window.removeEventListener('beforeunload', this.handleBeforeUnload);
      this.beforeUnloadAttached = false;
    }
  }

  public setWaQueueKickHandler(handler: () => void): void {
    this.waKickHandler = handler;
  }

  private scheduleWaQueueKick(): void {
    if (!this.waKickHandler || typeof window === 'undefined') return;
    if (this.waKickTimer !== null) {
      window.clearTimeout(this.waKickTimer);
    }
    this.waKickTimer = window.setTimeout(() => {
      this.waKickTimer = null;
      try {
        this.waKickHandler?.();
      } catch {
        // ignore silent background WA kick errors
      }
    }, 3000);
  }

  public getPendingCount(): number {
    return this.tasks.filter((t) => t.status === 'queued' || t.status === 'syncing').length;
  }

  public hasPendingForScope(scope: string): boolean {
    if (!scope) return this.getPendingCount() > 0;
    return this.tasks.some(
      (t) => (t.status === 'queued' || t.status === 'syncing') && t.scope === scope
    );
  }

  public hasPendingForAction(action: string): boolean {
    return this.tasks.some(
      (t) => (t.status === 'queued' || t.status === 'syncing') && t.action === action
    );
  }

  public hasPendingForDedupeKey(dedupeKey: string): boolean {
    if (!dedupeKey) return false;
    return this.tasks.some(
      (t) => (t.status === 'queued' || t.status === 'syncing') && t.dedupeKey === dedupeKey
    );
  }

  public getState(): BackgroundSyncState {
    const publicTasks: BackgroundSyncTask[] = this.tasks.map((t) => ({
      id: t.id,
      label: t.label,
      action: t.action,
      scope: t.scope,
      dedupeKey: t.dedupeKey,
      status: t.status,
      error: t.error,
      attempts: t.attempts,
      createdAt: t.createdAt,
      completedAt: t.completedAt,
    }));
    const pendingCount = publicTasks.filter(
      (t) => t.status === 'queued' || t.status === 'syncing'
    ).length;
    const syncingTask = publicTasks.find((t) => t.status === 'syncing') || null;
    const failedTasks = publicTasks.filter((t) => t.status === 'error');
    return {
      tasks: publicTasks,
      pendingCount,
      syncingTask,
      failedTasks,
      lastAllDoneAt: this.lastAllDoneAt,
      lastDoneSummary: this.lastDoneSummary,
    };
  }

  public subscribe(listener: (state: BackgroundSyncState) => void): () => void {
    this.stateListeners.add(listener);
    listener(this.getState());
    return () => {
      this.stateListeners.delete(listener);
    };
  }

  public onEvent(listener: (event: BackgroundSyncEvent) => void): () => void {
    this.eventListeners.add(listener);
    return () => {
      this.eventListeners.delete(listener);
    };
  }

  private emitState(): void {
    this.syncBeforeUnloadGuard();
    const state = this.getState();
    this.stateListeners.forEach((fn) => {
      try {
        fn(state);
      } catch {
        // ignore subscriber errors
      }
    });
  }

  private emitEvent(event: BackgroundSyncEvent): void {
    this.eventListeners.forEach((fn) => {
      try {
        fn(event);
      } catch {
        // ignore listener errors
      }
    });
  }

  private pruneHistory(): void {
    const active = this.tasks.filter((t) => t.status !== 'done');
    const done = this.tasks
      .filter((t) => t.status === 'done')
      .slice(-MAX_RECENT_HISTORY);
    this.tasks = [...active, ...done];
  }

  public enqueue(params: {
    label: string;
    action: string;
    scope?: string;
    dedupeKey?: string;
    executor: () => Promise<BackgroundSyncExecutionResult>;
    onSuccess?: (res: BackgroundSyncExecutionResult, ctx: BackgroundSyncSuccessContext) => void;
    onError?: (err: string) => void;
  }): string {
    const cleanLabel = String(params.label || 'Perubahan data').trim();
    const now = Date.now();

    // If an identical dedupeKey is still waiting in queue (not yet syncing), coalesce in-place
    if (params.dedupeKey) {
      const existingQueued = this.tasks.find(
        (t) => t.status === 'queued' && t.dedupeKey === params.dedupeKey
      );
      if (existingQueued) {
        existingQueued.label = cleanLabel;
        existingQueued.scope = params.scope ?? existingQueued.scope;
        existingQueued.executor = params.executor;
        existingQueued.onSuccess = params.onSuccess;
        existingQueued.onError = params.onError;
        existingQueued.createdAt = now;
        this.emitState();
        return existingQueued.id;
      }
      // Also clear any previous error entry with the same dedupeKey since user saved newer data
      this.tasks = this.tasks.filter(
        (t) => !(t.status === 'error' && t.dedupeKey === params.dedupeKey)
      );
    }

    const id = `BG-${now}-${Math.floor(1000 + Math.random() * 9000)}`;
    this.tasks.push({
      id,
      label: cleanLabel,
      action: params.action,
      scope: params.scope,
      dedupeKey: params.dedupeKey,
      status: 'queued',
      attempts: 0,
      createdAt: now,
      executor: params.executor,
      onSuccess: params.onSuccess,
      onError: params.onError,
    });

    this.pruneHistory();
    this.emitState();
    void this.processLoop();
    return id;
  }

  public retryTask(taskId: string): void {
    const task = this.tasks.find((t) => t.id === taskId && t.status === 'error');
    if (!task) return;
    task.status = 'queued';
    task.error = undefined;
    task.attempts = 0;
    this.emitState();
    void this.processLoop();
  }

  public retryAllFailed(): void {
    let changed = false;
    this.tasks.forEach((t) => {
      if (t.status === 'error') {
        t.status = 'queued';
        t.error = undefined;
        t.attempts = 0;
        changed = true;
      }
    });
    if (changed) {
      this.emitState();
      void this.processLoop();
    }
  }

  public dismissTask(taskId: string): void {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter((t) => t.id !== taskId);
    if (this.tasks.length !== before) {
      this.emitState();
    }
  }

  public clearFailed(): void {
    const before = this.tasks.length;
    this.tasks = this.tasks.filter((t) => t.status !== 'error');
    if (this.tasks.length !== before) {
      this.emitState();
    }
  }

  private async processLoop(): Promise<void> {
    if (this.isProcessing) return;
    this.isProcessing = true;

    try {
      while (true) {
        const nextTask = this.tasks.find((t) => t.status === 'queued');
        if (!nextTask) break;

        nextTask.status = 'syncing';
        nextTask.attempts += 1;
        this.emitState();

        let res: BackgroundSyncExecutionResult;
        try {
          res = await nextTask.executor();
        } catch (err) {
          res = {
            ok: false,
            error:
              err instanceof Error
                ? err.message
                : 'Koneksi sedang terganggu saat menyimpan data.',
          };
        }

        const isMaintenanceBlocked = Boolean(
          res.maintenanceBlocked ||
            (res.data && res.data.maintenanceBlocked) ||
            String(res.error || '').toLowerCase().includes('pemeliharaan')
        );

        // Retry once automatically on transient network error (not business/maintenance errors)
        const isTransientError =
          !res.ok &&
          !isMaintenanceBlocked &&
          nextTask.attempts < 2 &&
          (!res.data || Object.keys(res.data).length === 0);

        if (isTransientError) {
          await new Promise((resolve) => setTimeout(resolve, AUTO_RETRY_DELAY_MS));
          try {
            nextTask.attempts += 1;
            res = await nextTask.executor();
          } catch (err) {
            res = {
              ok: false,
              error:
                err instanceof Error
                  ? err.message
                  : 'Koneksi masih terganggu saat menyimpan data.',
            };
          }
        }

        if (res.ok) {
          nextTask.status = 'done';
          nextTask.error = undefined;
          nextTask.completedAt = Date.now();
          this.batchSuccessCount += 1;
          this.batchLastLabel = nextTask.label;

          // If backend queued WA notifications without blocking the save, kick WA processor quietly
          const waQueuedCount = Number(
            (res.data && (res.data.waEnqueued ?? res.data._waEnqueued)) || 0
          );
          if (waQueuedCount > 0) {
            this.scheduleWaQueueKick();
          }

          if (nextTask.onSuccess) {
            try {
              const hasMorePending = this.tasks.some((t) => t.status === 'queued');
              const hasMorePendingInScope = nextTask.scope
                ? this.tasks.some((t) => t.status === 'queued' && t.scope === nextTask.scope)
                : hasMorePending;
              const hasMorePendingSameAction = this.tasks.some(
                (t) => t.status === 'queued' && t.action === nextTask.action
              );
              nextTask.onSuccess(res, {
                hasMorePending,
                hasMorePendingInScope,
                hasMorePendingSameAction,
              });
            } catch {
              // ignore callback error
            }
          }
        } else {
          const errMsg =
            res.error ||
            'Perubahan belum berhasil tersimpan. Periksa jaringan lalu coba lagi.';
          nextTask.status = 'error';
          nextTask.error = errMsg;
          nextTask.completedAt = Date.now();
          if (nextTask.onError) {
            try {
              nextTask.onError(errMsg);
            } catch {
              // ignore callback error
            }
          }
          this.emitEvent({
            type: 'task_error',
            task: {
              id: nextTask.id,
              label: nextTask.label,
              action: nextTask.action,
              scope: nextTask.scope,
              dedupeKey: nextTask.dedupeKey,
              status: nextTask.status,
              error: nextTask.error,
              attempts: nextTask.attempts,
              createdAt: nextTask.createdAt,
              completedAt: nextTask.completedAt,
            },
            error: errMsg,
          });
        }

        this.pruneHistory();

        // Check if queue just drained completely
        const remainingQueued = this.tasks.some((t) => t.status === 'queued');
        if (!remainingQueued && this.batchSuccessCount > 0) {
          const doneCount = this.batchSuccessCount;
          const lastLabel = this.batchLastLabel;
          const doneAt = Date.now();
          this.batchSuccessCount = 0;
          this.batchLastLabel = '';
          this.lastAllDoneAt = doneAt;
          this.lastDoneSummary =
            doneCount === 1
              ? `${lastLabel} berhasil tersimpan`
              : `${doneCount} perubahan data berhasil tersimpan`;

          this.emitState();
          this.emitEvent({
            type: 'batch_done',
            batchCount: doneCount,
            lastLabel,
            completedAt: doneAt,
          });
        } else {
          this.emitState();
        }
      }
    } finally {
      this.isProcessing = false;
      // Re-check in case another task was enqueued right before releasing lock
      if (this.tasks.some((t) => t.status === 'queued')) {
        void this.processLoop();
      }
    }
  }
}

export const backgroundSyncQueue = new BackgroundSyncQueueManager();
