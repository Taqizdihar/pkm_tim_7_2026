import { TUTORIAL_CONTENT_VERSION, type TUTORIAL_WRITABLE_VERSIONS, type TutorialChapterId } from './tutorial-catalog.js';

export const TUTORIAL_PROGRESS_PATH = '/member/tutorial/progress';

export interface TutorialCheckpoint {
  runId: string;
  sequence: number;
}

export interface TutorialChapterProgress extends TutorialCheckpoint {
  status: 'in-progress' | 'completed';
  contentVersion: string;
  lastStepId: string;
  updatedAt: string;
  completedAt?: string;
  completedContentVersion?: string;
}

export interface TutorialProgress {
  schemaVersion: 1;
  contentVersion: string;
  invitationDismissed: boolean;
  intro?: TutorialChapterProgress;
  chapters: Partial<Record<Exclude<TutorialChapterId, 'intro'>, TutorialChapterProgress>>;
}

export type TutorialSaveOperation = 'start' | 'resume' | 'checkpoint' | 'complete';

type WritableTutorialVersion = (typeof TUTORIAL_WRITABLE_VERSIONS)[number];

interface TutorialUpdateBase {
  contentVersion: WritableTutorialVersion;
  chapterId: TutorialChapterId;
  stepId: string;
  runId: string;
}

export type TutorialProgressUpdate =
  | { operation: 'dismiss-invitation'; contentVersion: WritableTutorialVersion }
  | (TutorialUpdateBase & { operation: 'start' | 'resume'; expected: TutorialCheckpoint | null })
  | (TutorialUpdateBase & { operation: 'checkpoint' | 'complete'; sequence: number });

export function emptyTutorialProgress(): TutorialProgress {
  return { schemaVersion: 1, contentVersion: TUTORIAL_CONTENT_VERSION, invitationDismissed: false, chapters: {} };
}

export function chapterProgress(progress: TutorialProgress, chapterId: TutorialChapterId) {
  return chapterId === 'intro' ? progress.intro : progress.chapters[chapterId];
}

export function withChapterProgress(
  progress: TutorialProgress,
  chapterId: TutorialChapterId,
  entry: TutorialChapterProgress,
): TutorialProgress {
  const next = { ...progress, contentVersion: TUTORIAL_CONTENT_VERSION, invitationDismissed: true };
  return chapterId === 'intro'
    ? { ...next, intro: entry }
    : { ...next, chapters: { ...next.chapters, [chapterId]: entry } };
}
