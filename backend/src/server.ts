import { createApp } from './app.js';
import { createDatabase, checkDatabase } from './config/database.js';
import { loadEnv } from './config/env.js';
import { createCatalogRepository } from './modules/catalog/repository.js';
import { createAI } from './integrations/ai/router.js';
import { createKnowledgeService } from './integrations/ai/knowledge/service.js';
import { weatherConfig } from './modules/weather/config.js';
import { createWeatherService } from './modules/weather/service.js';
import {loadPushConfig} from './modules/push/config.js';
import {createPhotoCdn} from './integrations/cdn/client.js';

const env = loadEnv();
const pool = createDatabase(env);
const catalog = createCatalogRepository(pool);
const knowledge = createKnowledgeService(env,catalog.knowledgeGuides);
void knowledge.warm();
const app = createApp({
  frontendOrigin: env.FRONTEND_ORIGIN,
  trustedProxies: env.TRUST_PROXY,
  pool, uploadRoot: env.UPLOAD_DIR, secureCookies: env.NODE_ENV === 'production', sessionHours: env.SESSION_HOURS, memberSessionHours: env.MEMBER_SESSION_HOURS,
  checkDatabase: () => checkDatabase(pool, env.DB_NAME),
  catalog,
  ai: createAI(env,undefined,undefined,knowledge),
  bulkCareMaxPets:env.BULK_CARE_MAX_PETS,
  weather: createWeatherService(weatherConfig(env)),
  push:loadPushConfig(),
  photoCdn:env.CDN_API_KEY ? createPhotoCdn({apiKey:env.CDN_API_KEY,baseUrl:env.CDN_BASE_URL,projectId:env.CDN_PROJECT_ID}) : undefined,
});

const server = app.listen(env.PORT, env.HOST, () => {
  console.log(`Dewi Sri API listening on http://${env.HOST}:${env.PORT}`);
});

async function shutdown() {
  server.close();
  await pool.end();
}
process.on('SIGINT', () => void shutdown());
process.on('SIGTERM', () => void shutdown());
