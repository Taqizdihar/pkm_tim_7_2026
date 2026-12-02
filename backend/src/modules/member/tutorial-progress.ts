import type { Response, Router } from 'express';
import type { Pool, PoolConnection } from 'mysql2/promise';
import { z } from 'zod';
import { HttpError } from '../../utils/http.js';
import type { MemberAuth } from '../member-auth/service.js';
import { careNotes, rows, type DB } from './shared.js';
import { TUTORIAL_CHAPTER_STEPS, TUTORIAL_WRITABLE_VERSIONS, type TutorialChapterId } from './tutorial-catalog.js';
import {
  chapterProgress, emptyTutorialProgress, withChapterProgress,
  type TutorialChapterProgress, type TutorialProgress, type TutorialProgressUpdate,
} from './tutorial-progress-types.js';

const chapterIds = Object.keys(TUTORIAL_CHAPTER_STEPS) as TutorialChapterId[];
const id = z.string().max(100).regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/);
const sequence = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const checkpoint = z.object({ runId: z.uuid(), sequence }).strict();
const version = z.enum(TUTORIAL_WRITABLE_VERSIONS);
const step = { contentVersion: version, chapterId: z.enum(chapterIds), stepId: id, runId: z.uuid() };
const query = z.object({}).strict();

const updateInput = z.discriminatedUnion('operation', [
  z.object({ operation: z.literal('dismiss-invitation'), contentVersion: version }).strict(),
  z.object({ operation: z.enum(['start', 'resume']), ...step, expected: checkpoint.nullable() }).strict(),
  z.object({ operation: z.enum(['checkpoint', 'complete']), ...step, sequence: sequence.min(1) }).strict(),
]).refine(input => {
  if (input.operation === 'dismiss-invitation') return true;
  if(input.contentVersion==='9f-v1'&&(input.chapterId==='app-installation'||input.chapterId==='device-notifications'))return false;
  const allowedSteps: readonly string[] = TUTORIAL_CHAPTER_STEPS[input.chapterId];
  return allowedSteps.includes(input.stepId);
}, 'Langkah panduan tidak tersedia.');

const entrySchema = checkpoint.extend({
  status: z.enum(['in-progress', 'completed']),
  contentVersion: id,
  lastStepId: id,
  updatedAt: z.iso.datetime(),
  completedAt: z.iso.datetime().optional(),
  completedContentVersion: id.optional(),
});
const savedSchema = z.object({
  schemaVersion: z.literal(1),
  contentVersion: id,
  invitationDismissed: z.boolean(),
  intro: z.unknown().optional(),
  chapters: z.record(z.string(), z.unknown()),
});

export function readTutorialProgress(value: unknown): TutorialProgress {
  const saved = savedSchema.safeParse(value);
  if (!saved.success) return emptyTutorialProgress();
  const parsedIntro = entrySchema.safeParse(saved.data.intro);
  const chapters: TutorialProgress['chapters'] = {};
  for (const chapterId of chapterIds) {
    if (chapterId === 'intro') continue;
    const entry = entrySchema.safeParse(saved.data.chapters[chapterId]);
    if (entry.success) chapters[chapterId] = entry.data;
  }
  return {
    schemaVersion: 1,
    contentVersion: saved.data.contentVersion,
    invitationDismissed: saved.data.invitationDismissed,
    ...(parsedIntro.success ? { intro: parsedIntro.data } : {}),
    chapters,
  };
}

export function parseTutorialUpdate(body: unknown): TutorialProgressUpdate {
  if (Buffer.byteLength(JSON.stringify(body ?? null)) > 1024) {
    throw new HttpError(413, 'Data kemajuan panduan terlalu besar.', 'TUTORIAL_PAYLOAD_TOO_LARGE');
  }
  return updateInput.parse(body);
}

export function advanceTutorialProgress(
  current: TutorialProgress,
  change: TutorialProgressUpdate,
  timestamp: string,
): TutorialProgress {
  if (change.operation === 'dismiss-invitation') {
    return current.invitationDismissed ? current : { ...current, invitationDismissed: true };
  }

  const previous = chapterProgress(current, change.chapterId);
  let nextSequence: number;
  if ('expected' in change) {
    if (previous?.runId === change.runId) return current;
    const matches = previous
      ? change.expected?.runId === previous.runId && change.expected.sequence === previous.sequence
      : change.expected === null;
    if (!matches || (change.operation === 'resume' && previous?.status !== 'in-progress')) {
      throw new HttpError(409, 'Kemajuan panduan sudah berubah di sesi lain.', 'TUTORIAL_PROGRESS_CHANGED');
    }
    nextSequence = 0;
  } else {
    if (previous?.runId !== change.runId || previous.status !== 'in-progress' || change.sequence <= previous.sequence) return current;
    nextSequence = change.sequence;
  }

  const entry: TutorialChapterProgress = {
    ...previous,
    runId: change.runId,
    sequence: nextSequence,
    contentVersion: change.contentVersion,
    status: change.operation === 'complete' ? 'completed' : 'in-progress',
    lastStepId: change.stepId,
    updatedAt: timestamp,
  };
  if (change.operation === 'complete') {
    entry.completedAt = timestamp;
    entry.completedContentVersion = change.contentVersion;
  }
  return withChapterProgress(current, change.chapterId, entry);
}

function readPreferences(db: DB, user: string, lock = false) {
  return rows(db, `SELECT preferences_json FROM user_preferences WHERE user_id=?${lock ? ' FOR UPDATE' : ''}`, [user]);
}

async function saveProgress(db: PoolConnection, user: string, change: TutorialProgressUpdate, clock: () => Date) {
  const [row] = await readPreferences(db, user, true);
  const stored = careNotes(row?.preferences_json).guidedTutorial;
  const current = readTutorialProgress(stored);
  const next = advanceTutorialProgress(current, change, clock().toISOString());
  if (next === current) return current;

  if (!row) await db.execute('INSERT INTO user_preferences (user_id) VALUES (?)', [user]);
  const storedChapters = careNotes(careNotes(stored).chapters);
  const data = { ...next, chapters: { ...storedChapters, ...next.chapters } };
  await db.execute(`UPDATE user_preferences
    SET preferences_json=JSON_SET(IF(JSON_TYPE(preferences_json)='OBJECT',preferences_json,JSON_OBJECT()),
      '$.guidedTutorial',CAST(? AS JSON))
    WHERE user_id=?`, [JSON.stringify(data), user]);
  return next;
}

export function mountTutorialProgressRoutes(router: Router, pool: Pool, auth: MemberAuth, clock: () => Date) {
  const user = (res: Response): string => res.locals.member.id;
  router.get('/tutorial/progress', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    query.parse(req.query);
    const [row] = await readPreferences(pool, user(res));
    res.json({ success: true, data: readTutorialProgress(careNotes(row?.preferences_json).guidedTutorial) });
  });
  router.patch('/tutorial/progress', async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    query.parse(req.query);
    const change = parseTutorialUpdate(req.body);
    const data = await auth.mutate(user(res), res.locals.memberToken, db => saveProgress(db, user(res), change, clock));
    res.json({ success: true, data });
  });
}
