import type { ConsultationRequest, KnowledgeExcerpt } from '../types.js';

export type SourceType = 'audited' | 'tutorial' | 'cms';
export interface SourceReference { id: string; text: string; url?: string }
export interface Section { key: string; title: string; path: string[]; text: string; species?: string[]; method?: string }
export interface Document {
  id: string;
  parentId?: string;
  title: string;
  version: string;
  type: SourceType;
  species: string[];
  scope: string;
  review: string;
  references: SourceReference[];
  sections: Section[];
}
export interface Chunk {
  id: string;
  document: Document;
  section: Section;
  content: string;
  references: SourceReference[];
}
export interface GuideRow { id: string; slug: string; title: string; body: string; updatedAt: string }
export interface Skipped { id: string; reason: 'invalid' | 'missing' | 'duplicate' | 'obsolete' | 'unlisted' | 'limit' }
export type CmsStatus = 'disabled' | 'loading' | 'ready' | 'unavailable';
export type Coverage = 'full' | 'partial' | 'missing';
export interface QueryAnalysis {
  species: string[];
  speciesFrom: 'question' | 'selection' | 'history' | 'none';
  method?: string;
  documentCode?: string;
  version?: string;
  intent: ConsultationRequest['intent'];
  terms: string[];
  comparison: boolean;
}
export interface RankedChunk { chunk: Chunk; score: number; matched: string[] }
export interface SearchResult {
  state: 'relevant' | 'insufficient' | 'disabled' | 'unavailable' | 'timeout';
  explanation: string;
  query: QueryAnalysis;
  candidates: RankedChunk[];
  selected: RankedChunk[];
  excerpts: KnowledgeExcerpt[];
  corpusVersion?: string;
  durationMs: number;
  contextMs: number;
  documentCount: number;
  chunkCount: number;
}
