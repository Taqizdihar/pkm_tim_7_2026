import { createDatabase } from './config/database.js';
import { loadEnv } from './config/env.js';
import { createPhotoCdn } from './integrations/cdn/client.js';
import { copyLegacyPrivatePhotos } from './modules/member/cdn-backfill.js';
import { HttpError } from './utils/http.js';

try {
  const env = loadEnv();
  if (!env.CDN_API_KEY) throw new HttpError(503, 'Set CDN_API_KEY, CDN_BASE_URL, and CDN_PROJECT_ID first.');
  const pool = createDatabase(env);
  try {
    const cdn = createPhotoCdn({apiKey:env.CDN_API_KEY,baseUrl:env.CDN_BASE_URL,projectId:env.CDN_PROJECT_ID});
    const {copied, missing} = await copyLegacyPrivatePhotos(pool, env.UPLOAD_DIR, cdn);
    console.log(`Private photos copied to CDN: ${copied}. Local files missing or unreadable: ${missing}.`);
    if (missing) process.exitCode = 1;
  } finally {
    await pool.end();
  }
} catch (error) {
  console.error(error instanceof HttpError ? error.message : 'Private photo backfill stopped. Check the backend configuration and database connection.');
  process.exitCode = 1;
}
