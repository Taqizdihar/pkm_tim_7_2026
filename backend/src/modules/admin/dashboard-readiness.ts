import type { Pool } from 'mysql2/promise';
import type { AIService } from '../../integrations/ai/router.js';
import { planningReady } from '../care-planning/schema.js';
import { conditionSchemaStatus } from '../care-condition/schema.js';
import { notificationSchemaStatus } from '../notifications/schema.js';
import { createCatalogRepository } from '../catalog/repository.js';
import { ordinaryMember } from '../member-auth/service.js';
import { multiPetReady, rows } from '../member/shared.js';
import { loadPushConfig, type PushConfig } from '../push/config.js';
import { pushReadiness } from '../push/routes.js';

export async function dashboardReadiness(pool: Pool, ai: AIService, push: PushConfig = loadPushConfig({})) {
  const catalog = createCatalogRepository(pool);
  const [members, species, knowledge, schema, devicePush] = await Promise.allSettled([
    rows(pool, `SELECT COUNT(*) AS total FROM users u WHERE u.status='active' AND ${ordinaryMember}`),
    catalog.publishedSpeciesWithNormalMedia(),
    ai.knowledge.diagnostics(),
    Promise.all([multiPetReady(pool), planningReady(pool), conditionSchemaStatus(pool), notificationSchemaStatus(pool)]),
    push.status === 'configured' ? pushReadiness(pool, push, () => new Date(), false) : Promise.resolve(null),
  ]);
  const config = ai.diagnostics();
  const pushResult = devicePush.status === 'fulfilled' ? devicePush.value : null;
  const pushStatus = pushResult?.ready
    ? pushResult.worker.workerStatus === 'running' && !pushResult.worker.degraded ? 'configured' : 'worker-check'
    : pushResult ? 'schema-not-ready' : devicePush.status === 'rejected' ? 'unavailable' : push.status;
  return {
    activeMembers: members.status === 'fulfilled' ? Number(members.value[0].total) : null,
    publishedSpecies: species.status === 'fulfilled' ? species.value : null,
    knowledge: knowledge.status === 'fulfilled'
      ? {state: knowledge.value.state, documents: knowledge.value.documentCount} : null,
    database: schema.status !== 'fulfilled' ? 'unavailable'
      : schema.value.every(value => value === true || value === 'ready') ? 'ready' : 'schema-not-ready',
    ai: {enabled: config.enabled, mode: config.effectiveMode, localFallback: config.localFallback,
      external: ai.externalEnabled() && (config.primary !== 'local' || config.fallback === 'gemini'),
      ragConfigured: config.rag.configured, geminiConfigured: config.gemini.configured},
    push: pushStatus,
  };
}
