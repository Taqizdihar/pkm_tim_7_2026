import { z } from 'zod';
import { ProviderError } from '../errors.js';
import { redact } from '../prompts.js';

const record = z.record(z.string(), z.unknown());
const safeName = z.string().trim().min(1).max(200).refine(value => !/[\p{C}<>]/u.test(value));
const finiteNumber = z.number().finite();
const chunkSchema = z.object({
  document_id: z.string().trim().min(1).max(200),
  chunk_id: z.string().trim().min(1).max(200),
  document_name: safeName,
  content: z.string().trim().min(1).max(24000),
  score: finiteNumber.optional().catch(undefined),
  page: z.number().int().nonnegative().optional().catch(undefined),
  section: z.string().trim().max(200).optional().catch(undefined),
  source_url: z.string().max(2048).optional().catch(undefined),
  dense_score: finiteNumber.optional().catch(undefined),
  sparse_score: finiteNumber.optional().catch(undefined),
  rerank_score: finiteNumber.optional().catch(undefined),
});
const retrievalSchema = z.object({
  results: z.array(z.unknown()).max(100),
  best_score: finiteNumber.optional().catch(undefined),
  relevant: z.boolean().optional(),
  relevance_gate: z.string().max(100).optional().catch(undefined),
  retrieval_ms: finiteNumber.nonnegative().optional().catch(undefined),
  reranker: z.string().max(100).optional().catch(undefined),
});

export interface RetrievedChunk {
  documentId: string;
  chunkId: string;
  documentName: string;
  content: string;
  score?: number;
  page?: number;
  section?: string;
  sourceUrl?: string;
  denseScore?: number;
  sparseScore?: number;
  rerankScore?: number;
}

function safeUrl(value: string | undefined) {
  if (!value) return undefined;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password && !url.search && !url.hash ? url.href : undefined;
  } catch { return undefined; }
}

export function failureSignals(body: unknown) {
  const envelope = record.safeParse(body).data;
  const data = record.safeParse(envelope?.data).data;
  const errors = [envelope, data].flatMap(value => {
    const nested = record.safeParse(value?.error).data;
    return [value, nested].filter(entry => entry !== undefined);
  });
  const codes = errors.flatMap(error => [error.code, error.status, error.reason, error.finish_reason, error.block_reason, error.error])
    .filter((value): value is string | number => typeof value === 'string' || typeof value === 'number')
    .map(value => String(value).trim().toUpperCase());
  const refused = errors.some(error => error.refused === true || error.safety_refusal === true ||
    [error.error, error.message].some(value => typeof value === 'string' &&
      /(?:blocked|refused|rejected) (?:for|by|due to) (?:the )?(?:content|safety)|content policy violation/i.test(value))) ||
    codes.some(code => /^(SAFETY|SAFETY_REFUSAL|CONTENT_POLICY_VIOLATION|PROHIBITED_CONTENT|BLOCKLIST|CONTENT_FILTERED|CONTENT_FILTER)$/.test(code));
  const insufficient = errors.some(error => error.insufficient_knowledge === true) ||
    codes.some(code => /^(INSUFFICIENT_KNOWLEDGE|NO_RELEVANT_RESULTS)$/.test(code));
  return { envelope, data, codes, refused, insufficient,
    failed: errors.some(error => error.success === false || error.ok === false || Boolean(error.error)) ||
      codes.some(code => /^(FAILED|FAILURE|ERROR|[45]\d\d|UNAUTHORIZED|FORBIDDEN|RATE_LIMITED|RESOURCE_EXHAUSTED|TIMEOUT|UPSTREAM_ERROR)$/.test(code)) };
}

export function extractData(body: unknown) {
  const outcome = failureSignals(body);
  if (outcome.refused) throw new ProviderError('safety_refusal');
  if (outcome.insufficient && (!outcome.data || outcome.failed)) throw new ProviderError('no_relevant_results');
  if (outcome.failed) {
    const { codes } = outcome;
    if (codes.some(code => ['401', 'UNAUTHORIZED', 'UNAUTHENTICATED'].includes(code))) throw new ProviderError('unauthorized');
    if (codes.some(code => ['403', 'FORBIDDEN', 'PERMISSION_DENIED'].includes(code))) throw new ProviderError('forbidden');
    if (codes.some(code => ['429', 'RATE_LIMITED', 'RESOURCE_EXHAUSTED'].includes(code))) throw new ProviderError('rate_limited', 60000);
    if (codes.some(code => ['408', 'TIMEOUT', 'DEADLINE_EXCEEDED'].includes(code))) throw new ProviderError('timeout');
    throw new ProviderError('upstream_error');
  }
  if (!outcome.data || [outcome.envelope?.success, outcome.envelope?.ok, outcome.data.success, outcome.data.ok]
    .some(value => value !== undefined && typeof value !== 'boolean')) throw new ProviderError('invalid_response');
  return outcome.data;
}

export function parseFullRag(body: unknown) {
  const data = extractData(body);
  const answer = z.string().trim().min(1).max(20000).safeParse(data.answer);
  if (!answer.success) {
    throw new ProviderError(failureSignals(body).insufficient ? 'no_relevant_results' : 'invalid_response');
  }
  const sources = Array.isArray(data.sources) ? data.sources.slice(0, 20).flatMap(source => {
    const name = safeName.safeParse(typeof source === 'string' ? source : record.safeParse(source).data?.document_name);
    return name.success && !/^(?:https?:\/\/|doc[-_]|chunk[-_]|[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-)/i.test(name.data)
      ? [redact(name.data)] : [];
  }) : [];
  return { answer: redact(answer.data), sources: [...new Set(sources)].slice(0, 10) };
}

export function parseRetrieval(body: unknown, limit: number) {
  const parsed = retrievalSchema.safeParse(extractData(body));
  if (!parsed.success) throw new ProviderError('invalid_response');
  const data = parsed.data;
  const chunks = data.results.slice(0, limit).flatMap((item): RetrievedChunk[] => {
    const parsedChunk = chunkSchema.safeParse(item);
    if (!parsedChunk.success) return [];
    const chunk = parsedChunk.data;
    return [{ documentId: chunk.document_id, chunkId: chunk.chunk_id, documentName: redact(chunk.document_name),
      content: redact(chunk.content), score: chunk.score, page: chunk.page, section: chunk.section,
      sourceUrl: safeUrl(chunk.source_url), denseScore: chunk.dense_score, sparseScore: chunk.sparse_score,
      rerankScore: chunk.rerank_score }];
  });
  if (data.results.length && !chunks.length) throw new ProviderError('invalid_response');
  return { chunks, resultsCount: data.results.length, bestScore: data.best_score, relevant: data.relevant,
    relevanceGate: data.relevance_gate, serverRetrievalMs: data.retrieval_ms, reranker: data.reranker };
}
