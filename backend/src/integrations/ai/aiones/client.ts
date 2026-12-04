import type { Env } from '../../../config/env.js';
import { bounded, normalizeError, ProviderError } from '../errors.js';
import { FULL_RAG_INSTRUCTION } from '../prompts.js';
import { replyStyle } from '../style.js';
import type { ConsultationProvider, ConsultationRequest, ProviderResponse } from '../types.js';
import { RetrievalCache } from './cache.js';
import { CircuitBreaker } from '../circuit.js';
import { knowledgeQuery, retrievalCacheKey, type KnowledgeQuery } from './context.js';
import { failureSignals, parseFullRag, parseRetrieval } from './schemas.js';

const responseLimit = 1024 * 1024;
export const elapsed = (start: number) => Math.round(performance.now() - start);

function endpoint(base: string, path: string) {
  if (!base) return undefined;
  return new URL('/api/v1' + path.replace(/^\/api\/v1\//, '/'), base).href;
}

async function readResponse(response: Response): Promise<unknown> {
  if (!response.body || Number(response.headers.get('content-length')) > responseLimit ||
      !/^application\/(?:[\w.+-]+\+)?json\b/i.test(response.headers.get('content-type') ?? '')) {
    void response.body?.cancel().catch(() => undefined);
    throw new ProviderError('invalid_response');
  }
  const reader = response.body.getReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let size = 0;
  let raw = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > responseLimit) throw new ProviderError('invalid_response');
      raw += decoder.decode(value, { stream: true });
    }
    return JSON.parse(raw + decoder.decode());
  } catch {
    void reader.cancel().catch(() => undefined);
    throw new ProviderError('invalid_response');
  } finally { reader.releaseLock(); }
}

function httpError(response: Response, body: unknown) {
  const { status, headers } = response;
  const { refused, codes } = failureSignals(body);
  if (refused) return new ProviderError('safety_refusal');
  if (status === 401) return new ProviderError('unauthorized');
  if (status === 403) return new ProviderError('forbidden');
  if (status === 408 || status === 504 || status === 524) return new ProviderError('timeout');
  const rateLimited = status === 429 || codes.some(code => ['429', 'RATE_LIMITED', 'RESOURCE_EXHAUSTED'].includes(code));
  const header = headers.get('retry-after');
  const delay = header ? (/^\d+$/.test(header) ? Number(header) * 1000 : Date.parse(header) - Date.now()) : 0;
  const retry = Number.isFinite(delay) ? Math.min(86400000, Math.max(0, delay)) : 0;
  if (rateLimited) return new ProviderError('rate_limited', Math.max(60000, retry));
  return new ProviderError('upstream_error', retry);
}

export class AionesClient implements ConsultationProvider {
  readonly id = 'rag';
  readonly capabilities = { text: true, imageUnderstanding: false };
  readonly fullCircuit: CircuitBreaker;
  readonly retrievalCircuit: CircuitBreaker;
  readonly cache: RetrievalCache<ReturnType<typeof parseRetrieval>>;
  private queryUrl?: string;
  private searchUrl?: string;
  private fullSuccess?: string;
  private retrievalSuccess?: string;

  constructor(private config: Env, private transport: typeof fetch = fetch) {
    this.queryUrl = endpoint(config.RAG_API_URL, config.RAG_QUERY_ENDPOINT);
    this.searchUrl = endpoint(config.RAG_API_URL, config.RAG_RETRIEVAL_ENDPOINT);
    const circuit = () => new CircuitBreaker(config.RAG_CIRCUIT_BREAKER_ENABLED, config.RAG_CIRCUIT_BREAKER_FAILURE_THRESHOLD,
      config.RAG_CIRCUIT_BREAKER_COOLDOWN_MS);
    this.fullCircuit = circuit();
    this.retrievalCircuit = circuit();
    this.cache = new RetrievalCache(config.RAG_CACHE_ENABLED, config.RAG_CACHE_TTL_SECONDS * 1000, config.RAG_CACHE_MAX_ENTRIES);
  }

  get configured() { return Boolean(this.queryUrl && this.searchUrl && this.config.RAG_API_KEY); }

  private async post(url: string | undefined, payload: object, signal: AbortSignal, timeout: number) {
    if (!this.config.RAG_ENABLED) throw new ProviderError('disabled');
    if (!this.configured || !url) throw new ProviderError('not_configured');
    return bounded(async attempt => {
      const response = await this.transport(url, {
        method: 'POST', redirect: 'error', signal: attempt,
        headers: { Authorization: `Bearer ${this.config.RAG_API_KEY}`, 'Content-Type': 'application/json', Accept: 'application/json' },
        body: JSON.stringify({ ...payload, knowledge_base_id: this.config.RAG_KNOWLEDGE_BASE_ID }),
      });
      const body = await readResponse(response).catch(error => {
        if (attempt.aborted) throw new ProviderError('timeout');
        if (response.ok) throw error;
        return undefined;
      });
      if (!response.ok) throw httpError(response, body);
      if (attempt.aborted) throw new ProviderError('timeout');
      return body;
    }, signal, timeout);
  }

  async generate(request: ConsultationRequest, signal: AbortSignal): Promise<ProviderResponse> {
    if (request.image) throw new ProviderError('unsupported_modality');
    const query = knowledgeQuery(request, this.config.RAG_SPECIES_AWARE_RETRIEVAL);
    if (!query) throw new ProviderError('no_relevant_results');
    return this.fullCircuit.run(async () => {
      const start = performance.now();
      const body = await this.post(this.queryUrl, { query: `${query.text}\n\n${FULL_RAG_INSTRUCTION}\n${replyStyle}` }, signal, this.config.RAG_QUERY_TIMEOUT_MS);
      const { answer, sources } = parseFullRag(body);
      this.fullSuccess = new Date().toISOString();
      return { provider: this.id, text: this.sanitize(answer), sources: sources.map(name => this.sanitize(name)),
        imageAnalyzed: false, latencyMs: elapsed(start) };
    });
  }

  async retrieve(query: KnowledgeQuery, request: ConsultationRequest, signal: AbortSignal, allowCache = true) {
    if (!this.config.RAG_ENABLED) throw new ProviderError('disabled');
    if (!this.configured || !this.searchUrl) throw new ProviderError('not_configured');
    const start = performance.now();
    const key = allowCache ? retrievalCacheKey(query, request, this.config, this.searchUrl) : undefined;
    const cached = this.cache.get(key);
    if (cached) return { ...cached, cacheHit: true, latencyMs: elapsed(start), remember: undefined };
    return this.retrievalCircuit.run(async () => {
      const body = await this.post(this.searchUrl, { query: query.text, top_k: this.config.RAG_TOP_K },
        signal, this.config.RAG_RETRIEVAL_TIMEOUT_MS);
      const parsed = parseRetrieval(body, this.config.RAG_TOP_K);
      this.retrievalSuccess = new Date().toISOString();
      const chunks = parsed.chunks.map(chunk => ({
        ...chunk,
        documentId: this.sanitize(chunk.documentId), chunkId: this.sanitize(chunk.chunkId),
        documentName: this.sanitize(chunk.documentName), content: this.sanitize(chunk.content),
        section: chunk.section && this.sanitize(chunk.section),
        sourceUrl: chunk.sourceUrl?.includes(this.config.RAG_API_KEY) ? undefined : chunk.sourceUrl,
      }));
      const result = { ...parsed, chunks,
        relevanceGate: parsed.relevanceGate && this.sanitize(parsed.relevanceGate),
        reranker: parsed.reranker && this.sanitize(parsed.reranker) };
      return { ...result, cacheHit: false, latencyMs: elapsed(start),
        remember: key ? () => this.cache.set(key, result) : undefined };
    });
  }

  private sanitize(value: string) {
    return value.split(this.config.RAG_API_KEY).join('[rahasia dihapus]');
  }

  status() {
    return {
      configured: this.configured,
      enabled: this.config.RAG_ENABLED,
      mode: this.config.RAG_MODE,
      knowledgeBaseId: this.config.RAG_KNOWLEDGE_BASE_ID,
      full: { lastSuccess: this.fullSuccess, circuit: this.fullCircuit.status() },
      retrieval: { lastSuccess: this.retrievalSuccess, circuit: this.retrievalCircuit.status() },
      cache: this.cache.status(),
    };
  }
}

export function attemptStatus(error: unknown) {
  const reason = normalizeError(error).code;
  const status = reason === 'timeout' || reason === 'circuit_open' || reason === 'no_relevant_results' ||
    reason === 'safety_refusal' || reason === 'disabled' ? reason : 'failed';
  return { status, reason } as const;
}
