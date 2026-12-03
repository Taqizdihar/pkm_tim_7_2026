import type { ConsultationWeatherContext } from '../../modules/weather/types.js';
import type { FailureCode } from './errors.js';

export type ProviderId = 'gemini' | 'rag' | 'local';
export type Intent = 'identify' | 'condition' | 'cause' | 'grow' | 'care';
export type GenerationMode = 'aiones_full' | 'hybrid_rag' | 'gemini_only' | 'local';
export type AttemptStatus = 'not_attempted' | 'not_used' | 'disabled' | 'success' | 'no_relevant_results' | 'timeout' | 'failed' | 'circuit_open' | 'safety_refusal';
export interface KnowledgeReference { id: string; documentName: string; page?: number; score?: number; section?: string }
export interface KnowledgeExcerpt { id: string; documentName: string; content: string }
export type Attempt = { status: AttemptStatus; reason?: FailureCode };
export type DiagnosticDisplay = { status: boolean; latency: boolean; sources: boolean };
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
  style?: { isFirstAssistantTurn: boolean; timezone?: string };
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
  citedReferenceIds?: string[];
}
export interface ConsultationResponse extends ProviderResponse {
  mode: 'text' | 'image_understanding';
  fallbackUsed: boolean;
  fallbackReason?: string;
  correlationId: string;
  weatherContextUsed?: boolean;
  generationMode: GenerationMode;
  ragStatus: 'active' | 'disabled' | 'not_selected';
  fullRag: Attempt;
  retrieval: RetrievalMetadata;
  performance: AIResponsePerformance;
}
export interface ConsultationTrace {
  fullRag: Attempt;
  retrieval: RetrievalMetadata;
  gemini: Attempt;
  local: Attempt;
  performance: AIResponsePerformance;
  references: KnowledgeReference[];
}
export interface ConsultationProvider {
  id: ProviderId;
  configured: boolean;
  capabilities: { text: boolean; imageUnderstanding: boolean };
  generate(request: ConsultationRequest, signal: AbortSignal): Promise<ProviderResponse>;
}
