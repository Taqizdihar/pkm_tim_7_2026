import 'dotenv/config';
import { isIP } from 'node:net';
import { z } from 'zod';
import { weatherEnvFields } from '../modules/weather/config.js';
import { bridgeUrl } from '../integrations/cdn/client.js';

const boolean = z.enum(['true', 'false']).transform(value => value === 'true');
const proxyPeer = z.string().refine(value => {
  const [address, prefix, extra] = value.split('/');
  const family = address.includes('%') ? 0 : isIP(address);
  return family !== 0 && extra === undefined && (prefix === undefined ||
    (/^[1-9]\d{0,2}$/.test(prefix) && Number(prefix) <= (family === 4 ? 32 : 128)));
});
const trustedProxies = z.string().trim().transform(value => value === '' || value === 'false'
  ? false as const
  : value.split(',').map(peer => peer.trim())).pipe(z.union([z.literal(false), z.array(proxyPeer).max(32)]));
const localRagPath = (path: string) => path.replace(/^\/api\/v1\//, '/');
const ragPath = z.string().regex(/^\/[a-zA-Z0-9_-]+(?:\/[a-zA-Z0-9_-]+)*$/)
  .refine(path => !/\/api\/v1(?:\/|$)/.test(localRagPath(path)));
const ragUrl = z.string().url().refine(value => {
  try {
    const url = new URL(value);
    return url.origin === 'https://rag.aiones.app' && !url.username && !url.password &&
      !url.search && !url.hash && ['/', '/api/v1', '/api/v1/'].includes(url.pathname) &&
      /^https:\/\/rag\.aiones\.app(?:\/api\/v1)?\/?$/i.test(value);
  } catch { return false; }
});
const schema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  HOST: z.string().min(1).default('127.0.0.1'),
  PORT: z.coerce.number().int().min(1).max(65535).default(3001),
  TRUST_PROXY: trustedProxies.prefault('false'),
  DB_HOST: z.string().min(1),
  DB_PORT: z.coerce.number().int().min(1).max(65535),
  DB_USER: z.string().min(1),
  DB_PASSWORD: z.string(),
  DB_NAME: z.string().min(1),
  DB_TLS: boolean.default(false),
  DB_TLS_CA_FILE: z.string().trim().default(''),
  FRONTEND_ORIGIN: z.string().url(),
  SESSION_HOURS: z.coerce.number().int().min(1).max(24).default(8),
  MEMBER_SESSION_HOURS: z.coerce.number().int().min(1).max(168).default(24),
  UPLOAD_DIR: z.string().min(1).default('storage/uploads'),
  CDN_API_KEY: z.string().trim().regex(/^[!-~]*$/).default(''),
  CDN_BASE_URL: z.string().trim().default('').refine(value => {
    try { return !value || !!bridgeUrl(value); } catch { return false; }
  }),
  CDN_PROJECT_ID: z.string().trim().regex(/^[A-Za-z0-9_-]{0,128}$/).default(''),
  BULK_CARE_MAX_PETS: z.coerce.number().int().min(1).max(100).default(50),
  AI_ENABLED: boolean.default(true),
  AI_PRIMARY_PROVIDER: z.enum(['gemini', 'rag', 'local']).default('gemini'),
  AI_FALLBACK_PROVIDER: z.enum(['gemini', 'local']).default('local'),
  AI_LOCAL_FALLBACK_ENABLED: boolean.default(true),
  AI_EXTERNAL_MODE: z.enum(['off', 'demo']).default('demo'),
  GEMINI_API_KEY: z.string().trim().default(''),
  GEMINI_API_KEY_FALLBACK: z.string().trim().default(''),
  GEMINI_MODEL: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/).default('gemini-3.5-flash-lite'),
  AI_REQUEST_TIMEOUT_MS: z.coerce.number().int().min(1000).max(60000).default(20000),
  AI_TOTAL_TIMEOUT_MS: z.coerce.number().int().min(1000).max(90000).default(30000),
  AI_MAX_OUTPUT_TOKENS: z.coerce.number().int().min(128).max(4096).default(1024),
  AI_MAX_CONTEXT_MESSAGES: z.coerce.number().int().min(0).max(24).default(12),
  AI_MAX_REQUESTS_PER_MINUTE: z.coerce.number().int().min(1).max(30).default(5),
  AI_MAX_CONCURRENT_REQUESTS: z.coerce.number().int().min(1).max(10).default(2),
  RAG_ENABLED: boolean.default(false),
  RAG_MODE: z.enum(['full_first', 'hybrid_first', 'gemini_only', 'local_first']).default('full_first'),
  RAG_API_URL: z.union([z.literal(''), ragUrl]).default('https://rag.aiones.app/api/v1'),
  RAG_API_KEY: z.string().trim().regex(/^[!-~]*$/).default(''),
  RAG_KNOWLEDGE_BASE_ID: z.literal('kb_dewi_sri').default('kb_dewi_sri'),
  RAG_QUERY_ENDPOINT: ragPath.default('/query'),
  RAG_RETRIEVAL_ENDPOINT: ragPath.default('/search'),
  RAG_QUERY_TIMEOUT_MS: z.coerce.number().int().min(100).max(15000).default(2000),
  RAG_RETRIEVAL_TIMEOUT_MS: z.coerce.number().int().min(100).max(15000).default(2200),
  RAG_TOP_K: z.coerce.number().int().min(1).max(30).default(10),
  RAG_MAX_CONTEXT_CHUNKS: z.coerce.number().int().min(1).max(10).default(4),
  RAG_MAX_CONTEXT_CHARS: z.coerce.number().int().min(256).max(24000).default(6000),
  RAG_EXCLUDE_PROJECT_METADATA: boolean.default(true),
  RAG_SPECIES_AWARE_RETRIEVAL: boolean.default(true),
  RAG_CACHE_ENABLED: boolean.default(true),
  RAG_CACHE_TTL_SECONDS: z.coerce.number().int().min(1).max(3600).default(300),
  RAG_CACHE_MAX_ENTRIES: z.coerce.number().int().min(1).max(2000).default(200),
  RAG_FALLBACK_TO_HYBRID: boolean.default(true),
  RAG_FALLBACK_TO_GEMINI: boolean.default(true),
  RAG_CIRCUIT_BREAKER_ENABLED: boolean.default(true),
  RAG_CIRCUIT_BREAKER_FAILURE_THRESHOLD: z.coerce.number().int().min(1).max(20).default(2),
  RAG_CIRCUIT_BREAKER_COOLDOWN_MS: z.coerce.number().int().min(1000).max(3600000).default(60000),
  RAG_SHOW_STATUS: boolean.default(true),
  RAG_SHOW_LATENCY: boolean.default(true),
  RAG_SHOW_SOURCES: boolean.default(true),
  RAG_MEMBER_SHOW_STATUS: boolean.default(false),
  RAG_MEMBER_SHOW_LATENCY: boolean.default(false),
  RAG_MEMBER_SHOW_SOURCES: boolean.default(false),
  RAG_ADMIN_SHOW_STATUS: boolean.optional(),
  RAG_ADMIN_SHOW_LATENCY: boolean.optional(),
  RAG_ADMIN_SHOW_SOURCES: boolean.optional(),
  LOCAL_KB_ENABLED: boolean.default(true),
  LOCAL_KB_DIRECTORY: z.string().trim().min(1).max(500).default('knowledge/documents/v1'),
  LOCAL_KB_TOP_K: z.coerce.number().int().min(2).max(20).default(8),
  LOCAL_KB_MAX_EXCERPTS: z.coerce.number().int().min(1).max(8).default(5),
  LOCAL_KB_MAX_CONTEXT_CHARS: z.coerce.number().int().min(512).max(24000).default(12000),
  LOCAL_KB_RETRIEVAL_TIMEOUT_MS: z.coerce.number().int().min(20).max(1000).default(150),
  LOCAL_KB_INCLUDE_TUTORIALS: boolean.default(true),
  LOCAL_KB_INCLUDE_CMS_GUIDES: boolean.default(true),
  ...weatherEnvFields,
}).refine(value => value.WEATHER_STALE_MAX_AGE_SECONDS >= value.WEATHER_CACHE_TTL_SECONDS, {
  path: ['WEATHER_STALE_MAX_AGE_SECONDS'],
}).refine(value => localRagPath(value.RAG_QUERY_ENDPOINT) !== localRagPath(value.RAG_RETRIEVAL_ENDPOINT), {
  path: ['RAG_RETRIEVAL_ENDPOINT'],
}).refine(value => !value.DB_TLS || !isIP(value.DB_HOST), {
  path: ['DB_HOST'],
}).refine(value => value.DB_TLS || !value.DB_TLS_CA_FILE, {
  path: ['DB_TLS_CA_FILE'],
}).superRefine((value, context) => {
  const cdnFields = ['CDN_API_KEY', 'CDN_BASE_URL', 'CDN_PROJECT_ID'] as const;
  if (!cdnFields.some(field => value[field])) return;
  for (const field of cdnFields) {
    if (!value[field]) context.addIssue({code:'custom',path:[field],message:'Required for CDN storage'});
  }
});

export type Env = z.infer<typeof schema>;

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  const result = schema.safeParse(source);
  if (!result.success) {
    const names = result.error.issues.map((issue) => issue.path.join('.')).join(', ');
    throw new Error(`Invalid backend environment variables: ${names}`);
  }
  return result.data;
}
