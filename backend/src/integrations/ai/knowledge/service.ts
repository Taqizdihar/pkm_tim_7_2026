import type { Env } from '../../../config/env.js';
import type { ConsultationRequest, KnowledgeReference } from '../types.js';
import { cmsDocuments, loadDocuments, tutorialDocuments } from './corpus.js';
import { analyze, speciesSlugs } from './language.js';
import { createKnowledgeIndex } from './index.js';
import type { CmsStatus, Coverage, GuideRow, RankedChunk, SearchResult } from './types.js';

export const defaultKnowledgeDirectory = 'knowledge/documents/v1';
export const defaultLimits = {topK:8,maxExcerpts:5,maxChars:12000,timeoutMs:150};
export type GuideLoader = () => Promise<GuideRow[]>;
export const referenceFrom = ({chunk,score}: RankedChunk, index: number): KnowledgeReference => ({
  id:`R${index+1}`, documentName:`${chunk.document.id} · ${chunk.document.title}`.slice(0,200),
  section:chunk.section.title, score, documentId:chunk.document.id, documentVersion:chunk.document.version,
  sourceType:chunk.document.type, chunkId:chunk.id,
});

export function createKnowledgeService(config?: Env, loadGuides?: GuideLoader) {
  const enabled = config?.LOCAL_KB_ENABLED === true;
  const dynamic = enabled && config.LOCAL_KB_INCLUDE_CMS_GUIDES && Boolean(loadGuides);
  const limits = {
    topK:config?.LOCAL_KB_TOP_K ?? defaultLimits.topK, maxExcerpts:config?.LOCAL_KB_MAX_EXCERPTS ?? defaultLimits.maxExcerpts,
    maxChars:config?.LOCAL_KB_MAX_CONTEXT_CHARS ?? defaultLimits.maxChars,
    timeoutMs:config?.LOCAL_KB_RETRIEVAL_TIMEOUT_MS ?? defaultLimits.timeoutMs,
  };
  let base: Awaited<ReturnType<typeof loadDocuments>> | undefined;
  const tutorials = enabled && config.LOCAL_KB_INCLUDE_TUTORIALS ? tutorialDocuments() : [];
  let cms = cmsDocuments([]);
  let cmsStatus: CmsStatus = dynamic ? 'loading' : 'disabled';
  let bundledIndex: ReturnType<typeof createKnowledgeIndex> | undefined;
  let activeIndex = bundledIndex;
  let initialized: Promise<void> | undefined;
  let refreshing: Promise<void> | undefined;
  let updatedAt: string | undefined;
  let nextRefresh = 0;
  let revision = 0;
  function refresh() {
    if (!dynamic || !base || Date.now() < nextRefresh || refreshing) return refreshing;
    const generation = revision;
    // Stop using expired CMS data while refreshing. Bundled knowledge remains available.
    activeIndex = bundledIndex;
    cms = cmsDocuments([]);
    cmsStatus = 'loading';
    nextRefresh = Date.now() + 60_000;
    refreshing = Promise.resolve().then(loadGuides!).then(guides => {
      if (generation !== revision) return;
      cms = cmsDocuments(guides);
      activeIndex = cms.documents.length ? createKnowledgeIndex([...base!.documents,...tutorials,...cms.documents]) : bundledIndex;
      cmsStatus = 'ready';
      updatedAt = new Date().toISOString();
    }).catch(() => {
      if (generation === revision) cmsStatus = 'unavailable';
    }).finally(() => {
      refreshing = undefined;
      if (generation !== revision) void refresh();
    });
    return refreshing;
  }
  async function warm() {
    if (!enabled) return;
    initialized ??= loadDocuments(config.LOCAL_KB_DIRECTORY).then(result => {
      base = result;
      bundledIndex = createKnowledgeIndex([...result.documents,...tutorials]);
      activeIndex = bundledIndex;
      updatedAt = new Date().toISOString();
      void refresh();
    });
    await initialized;
  }
  function invalidate() {
    if (!dynamic) return;
    revision++;
    cms = cmsDocuments([]);
    activeIndex = bundledIndex;
    nextRefresh = 0;
    void refresh();
  }
  const version = () => activeIndex && `${base?.version ?? 'local'}-${activeIndex.stats.fingerprint}`;
  function unavailable(request: ConsultationRequest, state: 'disabled'|'unavailable'|'timeout'): SearchResult {
    return {state,explanation:state,query:analyze(request),selected:[],candidates:[],excerpts:[],corpusVersion:version(),
      documentCount:activeIndex?.stats.documentCount ?? 0,chunkCount:activeIndex?.stats.chunkCount ?? 0,durationMs:0,contextMs:0};
  }
  async function retrieve(request: ConsultationRequest, signal?: AbortSignal): Promise<SearchResult> {
    if (!enabled) return unavailable(request,'disabled');
    const started = performance.now();
    await warm();
    if (signal?.aborted || performance.now()-started >= limits.timeoutMs) return unavailable(request,'timeout');
    void refresh();
    if (!activeIndex?.stats.chunkCount) return unavailable(request,'unavailable');
    const remaining = Math.max(1,limits.timeoutMs-(performance.now()-started));
    return activeIndex.search(request,{...limits,timeoutMs:remaining},version()!);
  }
  async function diagnostics() {
    await warm();
    void refresh();
    const stats = activeIndex?.stats;
    const documents = stats?.documents ?? [];
    return {
      state: !enabled ? 'disabled' : !stats?.chunkCount || (base && base.documents.length<base.expected) ||
        base?.skipped.some(item=>item.reason==='missing'||item.reason==='invalid') ||
        cmsStatus==='unavailable' ? 'degraded' : 'ready',
      corpusVersion:version(), bundledVersion:base?.version, expected:base?.expected ?? 0, updatedAt,
      bundledCount:base?.documents.length ?? 0, tutorialCount:tutorials.length, cmsCount:cms.documents.length,
      cmsStatus, documentCount:documents.length, chunkCount:stats?.chunkCount ?? 0,
      skipped:[...(base?.skipped ?? []),...cms.skipped], documents,
      loadMs:base?.loadMs ?? 0,indexMs:stats?.indexMs ?? 0,memoryBytes:stats?.memoryBytes ?? 0,
      coverage:speciesSlugs.map(slug => {
        const direct = documents.filter(doc=>doc.species.length===1&&doc.species[0]===slug&&doc.chunkCount);
        const reviewed = direct.filter(doc=>doc.type==='audited'&&/^KB-[TIA]\d{2}[AB]$/.test(doc.id));
        const full = reviewed.some(doc=>doc.id.endsWith('A'))&&reviewed.some(doc=>doc.id.endsWith('B'));
        const coverage:Coverage=full?'full':direct.length?'partial':'missing';
        return {slug,coverage,documents:direct.map(doc=>doc.id)};
      }),
    };
  }
  return {enabled,warm,invalidate,retrieve,diagnostics,limits};
}

export type KnowledgeService = ReturnType<typeof createKnowledgeService>;
