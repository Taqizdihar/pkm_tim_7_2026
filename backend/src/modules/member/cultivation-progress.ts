import type { Router } from 'express';
import type { Pool } from 'mysql2/promise';
import { z } from 'zod';
import { cultivationTutorials, type CultivationProgress, type CultivationProgressUpdate, type CultivationTutorial } from '../../content/cultivation.js';
import { HttpError } from '../../utils/http.js';
import { publishedSpeciesBySlug } from '../catalog/repository.js';
import type { MemberAuth } from '../member-auth/service.js';
import { careNotes, rows } from './shared.js';

const identifier = z.string().max(100).regex(/^[a-z0-9]+(?:[.-][a-z0-9]+)*$/);
const timestamp = z.iso.datetime();
const updateSchema = z.strictObject({
  tutorialId: identifier, contentVersion: identifier, stepId: identifier,
  operation: z.enum(['visit', 'complete', 'restart']),
  expectedUpdatedAt: timestamp.nullable(),
});
const entrySchema = z.object({
  contentVersion: identifier, currentStepId: identifier, visitedStepIds: z.array(identifier).max(100),
  completed: z.boolean(), updatedAt: timestamp,
});
const emptyQuery = z.strictObject({});

export function readCultivationProgress(value: unknown): CultivationProgress {
  const saved = careNotes(value);
  const entries: CultivationProgress['tutorials'] = {};
  if (saved.schemaVersion !== 1) return {schemaVersion: 1, tutorials: entries};
  const tutorials = careNotes(saved.tutorials);
  for (const tutorial of cultivationTutorials) {
    const parsed = entrySchema.safeParse(tutorials[tutorial.id]);
    if (!parsed.success) continue;
    const entry = parsed.data;
    const ids = tutorial.steps.map(step => step.id);
    const visitedStepIds = ids.filter(id => entry.visitedStepIds.includes(id));
    entries[tutorial.id] = {
      ...entry, contentVersion: tutorial.contentVersion, visitedStepIds,
      currentStepId: ids.includes(entry.currentStepId) ? entry.currentStepId : ids[0],
      completed: entry.completed && entry.contentVersion === tutorial.contentVersion && visitedStepIds.length === ids.length,
    };
  }
  return {schemaVersion: 1, tutorials: entries};
}

export function parseCultivationUpdate(body: unknown) {
  const change = updateSchema.parse(body);
  const tutorial = cultivationTutorials.find(item => item.id === change.tutorialId);
  if (!tutorial || !tutorial.steps.some(step => step.id === change.stepId) ||
      (change.operation === 'restart' && change.stepId !== tutorial.steps[0].id) ||
      (change.operation === 'complete' && change.stepId !== tutorial.steps.at(-1)?.id)) {
    throw new HttpError(422, 'Langkah tutorial tidak tersedia.', 'CULTIVATION_STEP_INVALID');
  }
  if (change.contentVersion !== tutorial.contentVersion) {
    throw new HttpError(409, 'Muat ulang halaman untuk memakai versi tutorial terbaru.', 'CULTIVATION_VERSION_CHANGED');
  }
  return {change, tutorial};
}

export function advanceCultivationProgress(
  value: CultivationProgress, tutorial: CultivationTutorial, change: CultivationProgressUpdate, now: Date,
) {
  const prior = value.tutorials[tutorial.id];
  if (change.expectedUpdatedAt !== (prior?.updatedAt ?? null)) {
    throw new HttpError(409, 'Kemajuan tutorial berubah di sesi lain.', 'CULTIVATION_PROGRESS_CHANGED');
  }
  const oldSteps = change.operation === 'restart' ? [] : prior?.visitedStepIds ?? [];
  const visitedStepIds = tutorial.steps.map(step => step.id).filter(id => id === change.stepId || oldSteps.includes(id));
  if (change.operation === 'complete' && visitedStepIds.length !== tutorial.steps.length) {
    throw new HttpError(422, 'Buka semua langkah sebelum menyelesaikan tutorial.', 'CULTIVATION_STEPS_PENDING');
  }
  const updatedAt = new Date(Math.max(now.getTime(), prior ? Date.parse(prior.updatedAt) + 1 : 0)).toISOString();
  return {
    contentVersion: tutorial.contentVersion, currentStepId: change.stepId, visitedStepIds, updatedAt,
    completed: change.operation === 'complete' || (change.operation !== 'restart' && !!prior?.completed),
  };
}

export function mountCultivationProgressRoutes(router: Router, pool: Pool, auth: MemberAuth, clock: () => Date) {
  const path = '/cultivation-tutorial/progress';
  const select = 'SELECT preferences_json FROM user_preferences WHERE user_id=?';
  router.get(path, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    emptyQuery.parse(req.query);
    const [row] = await rows(pool, select, [res.locals.member.id]);
    res.json({success: true, data: readCultivationProgress(careNotes(row?.preferences_json).cultivationTutorialProgress)});
  });
  router.patch(path, async (req, res) => {
    res.set('Cache-Control', 'private, no-store');
    emptyQuery.parse(req.query);
    const {change, tutorial} = parseCultivationUpdate(req.body);
    const userId: string = res.locals.member.id;
    const data = await auth.mutate(userId, res.locals.memberToken, async db => {
      const species = await publishedSpeciesBySlug(db, tutorial.slug);
      if (!species) throw new HttpError(404, 'Tutorial ini tidak tersedia di katalog.');
      const [row] = await rows(db, `${select} FOR UPDATE`, [userId]);
      const stored = careNotes(row?.preferences_json).cultivationTutorialProgress;
      const progress = readCultivationProgress(stored);
      const entry = advanceCultivationProgress(progress, tutorial, change, clock());
      const tutorials = {...careNotes(careNotes(stored).tutorials), [tutorial.id]: entry};
      if (!row) await db.execute('INSERT INTO user_preferences (user_id) VALUES (?)', [userId]);
      await db.execute(`UPDATE user_preferences
        SET preferences_json=JSON_SET(IF(JSON_TYPE(preferences_json)='OBJECT',preferences_json,JSON_OBJECT()),
          '$.cultivationTutorialProgress',CAST(? AS JSON))
        WHERE user_id=?`, [JSON.stringify({schemaVersion: 1, tutorials}), userId]);
      return {...progress, tutorials: {...progress.tutorials, [tutorial.id]: entry}};
    });
    res.json({success: true, data});
  });
}
