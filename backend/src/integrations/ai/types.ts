import type { ConsultationWeatherContext } from '../../modules/weather/types.js';
import type { FailureCode } from './errors.js';

export type ProviderId = 'gemini' | 'rag' | 'local';
export type Intent = 'identify' | 'condition' | 'cause' | 'grow' | 'care';
export type GenerationMode = 'aiones_full' | 'hybrid_rag' | 'gemini_only' | 'local';
export type AttemptStatus = 'not_attempted' | 'not_used' | 'disabled' | 'success' | 'no_relevant_results' | 'timeout' | 'failed' | 'circuit_open' | 'safety_refusal';
export interface KnowledgeExcerpt { id: string; documentName: string; content: string }
export interface RetrievalMetadata {
  provider: 'aiones';
  status: AttemptStatus;
  knowledgeBaseId?: string;
  chunksRetrieved: number;
  chunksSelected: number;
  chunksUsed: number;
  cacheHit: boolean;
  latencyMs?: number;
  serverRetrievalMs?: number;
  bestScore?: number;
  reason?: FailureCode;
}
export interface AIResponsePerformance {
  fullRagAttemptMs?: number;
  retrievalMs?: number;
  contextSelectionMs?: number;
  geminiGenerationMs?: number;
  localFallbackMs?: number;
  totalMs: number;
  hasImage: boolean;
}
export interface ConsultationRequest {
  question: string;
  context: { role: 'user' | 'assistant'; text: string }[];
  species?: string;
  intent: Intent;
  image?: { data: Buffer; mimeType: 'image/webp' };
  weatherContext?: ConsultationWeatherContext;
  knowledge?: KnowledgeExcerpt[];
  knowledgeUnavailable?: boolean;
  retrievalScope?: string;
  imageOnly?: boolean;
}
export interface ProviderResponse {
  text: string;
  provider: ProviderId;
  model?: string;
  imageAnalyzed: boolean;
  latencyMs: number;
  sources: string[];
  usage?: { inputTokens?: number; outputTokens?: number };
  keySlot?: 'primary' | 'fallback';
  refused?: boolean;
  fallbackReason?: string;
  sourceAttribution?: 'provider_reported' | 'supplied_context' | 'model_referenced_context';
}
export interface ConsultationResponse extends ProviderResponse {
  mode: 'text' | 'image_understanding';
  fallbackUsed: boolean;
  fallbackReason?: string;
  correlationId: string;
  weatherContextUsed?: boolean;
  generationMode: GenerationMode;
  ragStatus: 'active' | 'disabled' | 'not_selected';
  fullRag: { status: AttemptStatus; reason?: FailureCode };
  retrieval: RetrievalMetadata;
  performance: AIResponsePerformance;
}
export interface ConsultationProvider {
  id: ProviderId;
  configured: boolean;
  capabilities: { text: boolean; imageUnderstanding: boolean };
  generate(request: ConsultationRequest, signal: AbortSignal): Promise<ProviderResponse>;
}
