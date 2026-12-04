import { useEffect, useRef, useState } from 'react';
import { cultivationProgressPath, type CultivationProgress, type CultivationProgressUpdate } from '../../../backend/src/content/cultivation.ts';
import { memberApi, MemberApiError } from '../../api/memberApi.ts';

type Update = Omit<CultivationProgressUpdate, 'expectedUpdatedAt'>;

export function useCultivationProgress() {
  const [progress, setProgress] = useState<CultivationProgress>();
  const [message, setMessage] = useState('');
  const current = useRef<CultivationProgress>(undefined);
  const queue = useRef<Update[]>([]);
  const saving = useRef(false);
  const active = useRef(false);
  const read = async () => {
    current.current = await memberApi<CultivationProgress>(cultivationProgressPath);
    if (active.current) setProgress(current.current);
  };
  const flush = async () => {
    if (saving.current) return;
    saving.current = true;
    if (active.current) setMessage('');
    try {
      if (!current.current) await read();
      while (queue.current.length) {
        const update = queue.current[0];
        const prior = current.current?.tutorials[update.tutorialId];
        if (update.operation === 'visit' && prior?.currentStepId === update.stepId && prior.visitedStepIds.includes(update.stepId)) {
          queue.current.shift();
          continue;
        }
        try {
          current.current = await memberApi<CultivationProgress>(cultivationProgressPath, 'PATCH', {
            ...update, expectedUpdatedAt: prior?.updatedAt ?? null,
          });
        } catch (failure) {
          if (failure instanceof MemberApiError && failure.code === 'CULTIVATION_PROGRESS_CHANGED') {
            await read();
            const refreshed = current.current?.tutorials[update.tutorialId];
            const alreadySaved = update.operation === 'restart'
              ? refreshed?.currentStepId === update.stepId && refreshed.visitedStepIds.length === 1 && !refreshed.completed
              : refreshed?.currentStepId === update.stepId && refreshed.visitedStepIds.includes(update.stepId) &&
                (update.operation !== 'complete' || refreshed.completed);
            queue.current = [];
            if (alreadySaved) return;
          }
          throw failure;
        }
        queue.current.shift();
        if (active.current) setProgress(current.current);
      }
    } catch (failure) {
      if (active.current) setMessage((failure as Error).message);
    } finally {
      saving.current = false;
    }
  };
  useEffect(() => {
    active.current = true;
    void flush();
    return () => {active.current = false;};
  }, []);
  const record = (update: Update) => {
    queue.current.push(update);
    void flush();
  };
  return {progress, message, record, retry: flush};
}
