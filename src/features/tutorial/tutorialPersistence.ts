import { useEffect, useMemo, useSyncExternalStore } from 'react';
import { memberApi, MemberApiError, memberSessionGeneration } from '../../api/memberApi.ts';
import {
  TUTORIAL_CONTENT_VERSION, type TutorialChapterId,
} from '../../../backend/src/modules/member/tutorial-catalog.ts';
import {
  chapterProgress, emptyTutorialProgress, TUTORIAL_PROGRESS_PATH, withChapterProgress,
  type TutorialChapterProgress, type TutorialProgress, type TutorialProgressUpdate, type TutorialSaveOperation,
} from '../../../backend/src/modules/member/tutorial-progress-types.ts';

export { chapterProgress };
export type { TutorialChapterProgress, TutorialProgress, TutorialSaveOperation };

interface Snapshot {
  progress: TutorialProgress;
  loading: boolean;
  error: string;
}

interface PendingSave {
  body: TutorialProgressUpdate;
  ready: boolean;
}

const offlineMessage = 'Kemajuan belum tersimpan. Anda tetap bisa melanjutkan panduan di sesi ini.';
const conflictMessage = 'Kemajuan panduan berubah di perangkat lain. Buka kembali panduan untuk melihatnya.';
const checkpointDelay = 650;

function newRunId() {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  const hex = Array.from(bytes, value => value.toString(16).padStart(2, '0')).join('');
  return [hex.slice(0, 8), hex.slice(8, 12), hex.slice(12, 16), hex.slice(16, 20), hex.slice(20)].join('-');
}

function createProgressStore() {
  let snapshot: Snapshot = { progress: emptyTutorialProgress(), loading: true, error: '' };
  let pending: PendingSave[] = [];
  let inFlight: PendingSave | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let connection: { generation: number } | undefined;
  let previousGeneration: number | undefined;
  let revision = 0;
  let readAttempt = 0;
  const listeners = new Set<() => void>();

  function publish(change: Partial<Snapshot>) {
    snapshot = { ...snapshot, ...change };
    for (const listener of listeners) listener();
  }

  function isCurrent(bound: typeof connection) {
    return !!bound && bound === connection && bound.generation === memberSessionGeneration();
  }

  async function writePending() {
    const bound = connection;
    if (inFlight || !isCurrent(bound)) return;
    let conflict = false;
    while (pending[0]?.ready && isCurrent(bound)) {
      const item = pending[0];
      inFlight = item;
      try {
        const progress = await memberApi<TutorialProgress>(TUTORIAL_PROGRESS_PATH, 'PATCH', item.body);
        if (!isCurrent(bound)) return;
        pending.shift();
        if (item.body.operation !== 'dismiss-invitation' && chapterProgress(progress, item.body.chapterId)?.runId !== item.body.runId) {
          conflict = true;
        }
        if (!pending.length) publish({ progress, loading: false, error: conflict ? conflictMessage : '' });
      } catch (error) {
        if (!isCurrent(bound)) return;
        if (error instanceof MemberApiError && error.code === 'TUTORIAL_PROGRESS_CHANGED') {
          const body = item.body;
          pending = pending.filter(candidate => candidate !== item &&
            !('runId' in body && 'runId' in candidate.body && candidate.body.runId === body.runId));
          conflict = true;
          publish({ loading: false, error: conflictMessage });
        } else if (error instanceof MemberApiError && error.status >= 400 && error.status < 500 && error.status !== 429) {
          pending.shift();
          publish({ loading: false, error: offlineMessage });
          return;
        } else {
          publish({ loading: false, error: offlineMessage });
          return;
        }
      } finally {
        if (connection === bound) inFlight = undefined;
      }
    }
  }

  function flush() {
    clearTimeout(timer);
    timer = undefined;
    for (const item of pending) item.ready = true;
    void writePending();
  }

  async function reload() {
    const bound = connection;
    if (!isCurrent(bound)) return;
    if (pending.length) {
      flush();
      return;
    }
    const atRevision = revision;
    const attempt = ++readAttempt;
    try {
      const progress = await memberApi<TutorialProgress>(TUTORIAL_PROGRESS_PATH);
      if (isCurrent(bound) && atRevision === revision && attempt === readAttempt) publish({ progress, loading: false, error: '' });
    } catch {
      if (isCurrent(bound) && atRevision === revision && attempt === readAttempt) {
        publish({ loading: false, error: 'Kemajuan panduan belum dapat dimuat. Panduan tetap bisa dibuka.' });
      }
    }
  }

  function enqueue(body: TutorialProgressUpdate) {
    const last = pending.at(-1);
    const isCheckpoint = body.operation === 'checkpoint';
    if (isCheckpoint && last && last !== inFlight &&
      last.body.operation === 'checkpoint' && last.body.runId === body.runId) {
      pending.pop();
    }
    pending.push({ body, ready: !isCheckpoint });
    if (!isCheckpoint) {
      flush();
      return;
    }
    clearTimeout(timer);
    timer = setTimeout(flush, checkpointDelay);
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => { listeners.delete(listener); };
    },
    connect() {
      const bound = { generation: memberSessionGeneration() };
      if (previousGeneration !== undefined && previousGeneration !== bound.generation) {
        pending = [];
        publish({ progress: emptyTutorialProgress(), loading: true, error: '' });
      }
      previousGeneration = bound.generation;
      connection = bound;
      const retry = () => { void reload(); };
      window.addEventListener('online', retry);
      void reload();
      return () => {
        window.removeEventListener('online', retry);
        clearTimeout(timer);
        if (connection === bound) {
          connection = undefined;
          inFlight = undefined;
        }
      };
    },
    reload,
    flush,
    dismissInvitation() {
      if (!isCurrent(connection) || snapshot.progress.invitationDismissed) return;
      revision++;
      publish({ progress: { ...snapshot.progress, invitationDismissed: true } });
      enqueue({ operation: 'dismiss-invitation', contentVersion: TUTORIAL_CONTENT_VERSION });
    },
    save(chapterId: TutorialChapterId, stepId: string, operation: TutorialSaveOperation) {
      if (!isCurrent(connection)) return;
      const previous = chapterProgress(snapshot.progress, chapterId);
      const beginsRun = operation === 'start' || operation === 'resume';
      if (!beginsRun && previous?.status !== 'in-progress') return;
      const runId = beginsRun ? newRunId() : previous!.runId;
      const sequence = beginsRun ? 0 : previous!.sequence + 1;
      const now = new Date().toISOString();
      const entry: TutorialChapterProgress = {
        ...previous, runId, sequence, contentVersion: TUTORIAL_CONTENT_VERSION, lastStepId: stepId, updatedAt: now,
        status: operation === 'complete' ? 'completed' : 'in-progress',
        ...(operation === 'complete' ? { completedAt: now, completedContentVersion: TUTORIAL_CONTENT_VERSION } : {}),
      };
      revision++;
      publish({ progress: withChapterProgress(snapshot.progress, chapterId, entry) });
      const base = { contentVersion: TUTORIAL_CONTENT_VERSION, chapterId, stepId, runId } as const;
      enqueue(beginsRun
        ? { ...base, operation, expected: previous ? { runId: previous.runId, sequence: previous.sequence } : null }
        : { ...base, operation, sequence });
    },
  };
}

export function useTutorialProgress(memberId: string, enabled = true) {
  const store = useMemo(createProgressStore, [memberId]);
  useEffect(() => enabled ? store.connect() : undefined, [enabled, store]);
  const snapshot = useSyncExternalStore(store.subscribe, store.getSnapshot);
  return { ...snapshot, reload: store.reload, dismissInvitation: store.dismissInvitation, save: store.save, flush: store.flush };
}
