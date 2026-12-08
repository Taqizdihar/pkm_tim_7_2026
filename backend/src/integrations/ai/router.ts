import { randomUUID } from 'node:crypto';
import type { Env } from '../../config/env.js';
import { AionesClient, attemptStatus, elapsed } from './aiones/client.js';
import { isConsultationTopic, knowledgeQuery, selectContext } from './aiones/context.js';
import { bounded, normalizeError, ProviderError, type FailureCode } from './errors.js';
import { GeminiProvider } from './gemini.js';
import { deterministicAnswer } from './knowledge/index.js';
import { unrelated } from './knowledge/language.js';
import { createKnowledgeService, referenceFrom } from './knowledge/service.js';
import type { SearchResult } from './knowledge/types.js';
import { cleanReply, emptyReply, formatReply } from './style.js';
import type {
  AIResponsePerformance, ConsultationProvider, ConsultationRequest, ConsultationResponse,
  Attempt, ConsultationTrace, DiagnosticDisplay, GenerationMode, KnowledgeExcerpt, LocalRetrievalMetadata, ProviderResponse, RetrievalMetadata,
} from './types.js';

export const diagnosticTargets = ['gemini', 'full', 'retrieval', 'hybrid'] as const;
export const playgroundStrategies = ['app', 'full', 'hybrid', 'local_rag', 'gemini', 'local'] as const;
type GenerateOptions = {
  playground?: typeof playgroundStrategies[number];
  signal?: AbortSignal;
  onTrace?: (trace: ConsultationTrace) => void;
};
type DiagnosticTarget = typeof diagnosticTargets[number];
type DiagnosticResult = {
  state: 'verified' | FailureCode; at: string; latencyMs: number; model?: string;
  performance?: Partial<AIResponsePerformance>; serverRetrievalMs?: number; chunksSelected?: number;
};
const testQuestion: ConsultationRequest = {
  question: 'Bagaimana komposisi media tanam kangkung darat dalam pot menurut panduan Dewi Sri?',
  species: 'Kangkung', intent: 'care', context: [],
};

export function createAI(config?: Env, geminiOverride?: GeminiProvider, ragOverride?: ConsultationProvider,
  knowledge = createKnowledgeService(config)) {
  const gemini = geminiOverride ?? (config ? new GeminiProvider(config) : undefined);
  const aiones = config ? (ragOverride instanceof AionesClient ? ragOverride : new AionesClient(config)) : undefined;
  const fullProvider = ragOverride ?? aiones;
  const maxConcurrent = config?.AI_MAX_CONCURRENT_REQUESTS ?? 2;
  const totalTimeout = config?.AI_TOTAL_TIMEOUT_MS ?? 30000;
  const localEnabled = config?.AI_LOCAL_FALLBACK_ENABLED !== false;
  const primary = config?.AI_PRIMARY_PROVIDER ?? 'gemini';
  const fallback = config?.AI_FALLBACK_PROVIDER ?? 'local';
  const ragActive = Boolean(config?.RAG_ENABLED && config.RAG_MODE !== 'gemini_only' && primary === 'rag');
  const ragStatus = ragActive ? 'active' : config?.RAG_ENABLED && config.RAG_MODE !== 'gemini_only' ? 'not_selected' : 'disabled';
  const primaryStandalone = primary === 'rag' ? 'gemini' : primary;
  const externalEnabled = () => Boolean(config?.AI_ENABLED && config.AI_EXTERNAL_MODE === 'demo');
  const lastTests: Partial<Record<DiagnosticTarget, DiagnosticResult>> = {};
  let lastHybridSuccess: string | undefined;
  let concurrent = 0;
  let playgroundActive = false;
  const memberDisplay: DiagnosticDisplay = { status: config?.RAG_MEMBER_SHOW_STATUS ?? false,
    latency: config?.RAG_MEMBER_SHOW_LATENCY ?? false, sources: config?.RAG_MEMBER_SHOW_SOURCES ?? false };
  const adminDisplay: DiagnosticDisplay = { status: config?.RAG_ADMIN_SHOW_STATUS ?? config?.RAG_SHOW_STATUS ?? true,
    latency: config?.RAG_ADMIN_SHOW_LATENCY ?? config?.RAG_SHOW_LATENCY ?? true,
    sources: config?.RAG_ADMIN_SHOW_SOURCES ?? config?.RAG_SHOW_SOURCES ?? true };

  async function generate(request: ConsultationRequest, local: ConsultationProvider, options: GenerateOptions = {}): Promise<ConsultationResponse> {
    const strategy = options.playground && options.playground !== 'app' ? options.playground : undefined;
    const isolatedRag = strategy === 'full' || strategy === 'hybrid';
    const useRag = !request.unreviewedSpecies && (isolatedRag ? Boolean(config?.RAG_ENABLED && config.RAG_MODE !== 'gemini_only') : !strategy && ragActive);
    const start = performance.now();
    const deadline = start + totalTimeout;
    const signal = options.signal ?? new AbortController().signal;
    const timings: Omit<AIResponsePerformance, 'totalMs' | 'hasImage'> = {};
    let reason: FailureCode | undefined;
    let firstFallback: FailureCode | undefined;
    let fullRag: Attempt = { status: useRag ? 'not_attempted' : 'disabled' };
    let geminiAttempt: Attempt = { status: 'not_attempted' };
    let localAttempt: Attempt = { status: 'not_attempted' };
    let localRetrieval: LocalRetrievalMetadata | undefined;
    let localReferences: ConsultationTrace['localReferences'];
    let localResult: SearchResult | undefined;
    let localSearched = false;
    let geminiTried = false;
    let references: ConsultationTrace['references'] = [];
    const retrieval: RetrievalMetadata = {
      provider: 'aiones', status: useRag ? 'not_attempted' : 'disabled', knowledgeBaseId: useRag ? config?.RAG_KNOWLEDGE_BASE_ID : undefined,
      chunksRetrieved: 0, chunksSelected: 0, chunksUsed: 0, cacheHit: false,
    };
    const budget = (reserve = 0) => Math.floor(deadline - performance.now() - reserve);
    const localReserve = localEnabled ? Math.min(250, totalTimeout / 8) : 0;
    const geminiReserve = Math.min(1500, totalTimeout / 3);

    function noteFailure(error: unknown) {
      const failure = normalizeError(error);
      if (signal.aborted) throw new ProviderError('timeout');
      if (failure.code === 'safety_refusal') throw failure;
      reason = failure.code;
      firstFallback ??= reason;
    }

    async function timed<T>(field: keyof typeof timings, maxMs: number, action: (signal: AbortSignal) => Promise<T>) {
      const started = performance.now();
      try {
        if (maxMs < 1) throw new ProviderError('timeout');
        return await bounded(action, signal, maxMs);
      } finally { timings[field] = elapsed(started); }
    }

    function finish(response: ProviderResponse, generationMode: GenerationMode): ConsultationResponse {
      const answer = response.refused ? cleanReply(response.text) || emptyReply : formatReply(response.text, request);
      const text = answer && request.unreviewedSpecies && !response.refused
        ? `${answer}\n\nIni panduan umum. Panduan budidaya khusus untuk spesies ini sedang disiapkan.` : answer;
      if (!text) throw new ProviderError('invalid_response');
      if (generationMode === 'hybrid_rag') {
        retrieval.status = 'success';
        retrieval.chunksUsed = retrieval.chunksSelected;
        lastHybridSuccess = new Date().toISOString();
      }
      return {
        ...response, text, generationMode,
        ...(request.unreviewedSpecies ? {sources:[],sourceAttribution:undefined} : {}),
        ragStatus: externalEnabled() ? useRag ? 'active' : strategy || request.unreviewedSpecies ? 'not_selected' : ragStatus : 'disabled',
        mode: response.imageAnalyzed ? 'image_understanding' : 'text',
        fallbackUsed: Boolean(firstFallback) || response.keySlot === 'fallback',
        fallbackReason: (generationMode === 'local' ? reason : firstFallback) ?? response.fallbackReason,
        correlationId: randomUUID(), fullRag, retrieval,
        localRetrieval,
        performance: { ...timings, totalMs: elapsed(start), hasImage: Boolean(request.image) },
      };
    }

    async function searchLocal(reserve = 0) {
      if (localSearched || !knowledge.enabled || request.unreviewedSpecies) return localResult;
      localSearched = true;
      try {
        localResult = await timed('localRetrievalMs', Math.min(knowledge.limits.timeoutMs,budget(reserve)),
          stage => knowledge.retrieve(request,stage));
        timings.localContextMs = Math.round(localResult.contextMs);
        localRetrieval = {
          provider:'local_kb',
          status:localResult.state==='relevant'?'not_used':localResult.state==='insufficient'?'no_relevant_results':
            localResult.state==='unavailable'?'failed':localResult.state,
          explanation:localResult.explanation,corpusVersion:localResult.corpusVersion,
          documentCount:localResult.documentCount,chunkCount:localResult.chunkCount,
          chunksRetrieved:localResult.candidates.length,chunksSelected:localResult.selected.length,chunksUsed:0,
        };
        if (options.onTrace) localReferences = localResult.selected.map((item,index) => ({
          ...referenceFrom(item,index),excerpt:localResult!.excerpts[index].content,
        }));
      } catch(error) {
        localRetrieval = {provider:'local_kb',...attemptStatus(error),documentCount:0,chunkCount:0,
          chunksRetrieved:0,chunksSelected:0,chunksUsed:0};
        if (signal.aborted) throw new ProviderError('timeout');
      }
      return localResult;
    }

    async function useLocal() {
      if (!localEnabled || !local.configured) {
        localAttempt = { status: 'disabled', reason: 'disabled' };
        return undefined;
      }
      const fallbackText = (text: string): ProviderResponse => ({
        text:request.image ? `Foto belum dapat dianalisis. ${text}` : text,
        provider:'local',imageAnalyzed:false,latencyMs:0,sources:[],
      });
      const askForDetails = () => fallbackText('Ceritakan jenis budidaya, perubahan yang terlihat, sejak kapan, dan perawatan terakhirnya.');
      try {
        if (signal.aborted) throw new ProviderError('timeout');
        const result = budget(40)>0 ? await searchLocal(40) : localResult;
        const started = performance.now();
        const response = await (async (): Promise<ProviderResponse> => {
          const prepared = result && deterministicAnswer(request,result);
          if (prepared && localRetrieval) {
            const used = prepared.used.map(referenceFrom);
            localRetrieval = {...localRetrieval,status:'success',chunksUsed:used.length,references:used};
            return {text:prepared.text,provider:'local',imageAnalyzed:false,latencyMs:0,
              sources:[...new Set(used.map(item=>item.documentName))],sourceAttribution:'supplied_context'};
          }
          if (unrelated(request.question)) return fallbackText('Saya bisa membantu pertanyaan tentang budidaya tanaman, ikan air tawar, dan ayam petelur.');
          if (budget() < 35) return askForDetails();
          try {
            const reply = await bounded(stage => local.generate(request,stage),signal,Math.min(5000,budget()));
            return request.image ? {...reply,imageAnalyzed:false,
              text:`Foto belum dapat dianalisis. Tolong ceritakan perubahan yang terlihat, sejak kapan, dan jenis tanaman atau hewannya.\n\n${reply.text}`} : reply;
          } catch (error) {
            noteFailure(error);
            return askForDetails();
          }
        })();
        timings.localFallbackMs = elapsed(started);
        if (!cleanReply(response.text)) {
          localAttempt = { status: 'success' };
          return finish(fallbackText(emptyReply), 'local');
        }
        localAttempt = { status: 'success' };
        return finish(response, 'local');
      } catch (error) { localAttempt = attemptStatus(error); noteFailure(error); }
      return undefined;
    }

    async function useGemini(excerpts: KnowledgeExcerpt[] = [], mode: GenerationMode = 'gemini_only', knowledgeUnavailable = false) {
      if (geminiTried) return undefined;
      geminiTried = true;
      try {
        if (!gemini?.configured) throw new ProviderError('not_configured');
        const response = await timed('geminiGenerationMs', budget(localReserve),
          stage => gemini.generate({ ...request, knowledge:excerpts, knowledgeUnavailable,
            ...(mode==='local_rag' && localResult?.query.speciesFrom==='question' && {
              species:localResult.query.species.map(slug=>slug==='mas'?'ikan mas':slug==='petelur'?'ayam petelur':slug).join(', '),
            }) }, stage));
        geminiAttempt = { status: response.refused ? 'safety_refusal' : 'success' };
        if (mode==='local_rag' && !response.refused && localRetrieval && localResult) {
          localRetrieval = {...localRetrieval,status:'success',chunksUsed:localResult.selected.length,
            references:localResult.selected.map(referenceFrom)};
        }
        return finish(response, response.refused ? 'gemini_only' : mode);
      } catch (error) { geminiAttempt = attemptStatus(error); noteFailure(error); }
      return undefined;
    }

    async function useGeminiWithLocal(onlyLocal = false, externalMiss = false) {
      if (geminiTried) return undefined;
      if ((knowledge.enabled && config?.RAG_MODE !== 'gemini_only') || strategy==='local_rag') {
        const result = await searchLocal(localReserve+Math.min(knowledge.limits.timeoutMs,geminiReserve));
        if (result?.state==='relevant') return useGemini(result.excerpts,'local_rag');
        if (onlyLocal) {
          reason ??= !knowledge.enabled ? 'disabled' : result?.state==='timeout' ? 'timeout' :
            result?.state==='unavailable' ? 'unavailable' : 'no_relevant_results';
          return undefined;
        }
      }
      if (onlyLocal) return undefined;
      const hasCode = /\b(?:KB[-_][A-Z]\d{2}|versi (?:dokumen|knowledge base))/i.test(request.question);
      return useGemini([],'gemini_only',externalMiss||hasCode);
    }

    async function orchestrateRag(settings: Env) {
      const query = knowledgeQuery(request, settings.RAG_SPECIES_AWARE_RETRIEVAL);
      const aionesApplicable = query && isConsultationTopic(query);
      const allowRetrieval = !geminiTried && (strategy ? strategy === 'hybrid' : settings.RAG_MODE === 'hybrid_first' || Boolean(request.image) || settings.RAG_FALLBACK_TO_HYBRID);
      if ((strategy === 'full' || !strategy && settings.RAG_MODE !== 'hybrid_first') && !request.image && aionesApplicable) {
        try {
          if (!fullProvider?.configured) throw new ProviderError('not_configured');
          const reserve = localReserve + ((allowRetrieval || settings.RAG_FALLBACK_TO_GEMINI) ? geminiReserve : 0) +
            (allowRetrieval ? Math.min(400, totalTimeout / 8) : 0);
          const fullBudget = fullProvider instanceof AionesClient ? budget(reserve) : Math.min(settings.RAG_QUERY_TIMEOUT_MS, budget(reserve));
          const response = await timed('fullRagAttemptMs', fullBudget,
            stage => fullProvider.generate(request, stage));
          if (!response.text.trim()) throw new ProviderError('invalid_response');
          fullRag = { status: response.refused ? 'safety_refusal' : 'success' };
          return finish({ ...response, sourceAttribution: response.sources.length ? 'provider_reported' : undefined }, 'aiones_full');
        } catch (error) {
          fullRag = attemptStatus(error);
          if (fullRag.status === 'circuit_open') delete timings.fullRagAttemptMs;
          noteFailure(error);
        }
      }
      if (strategy === 'full') {
        if (!reason) reason = request.image ? 'unsupported_modality' : 'no_relevant_results';
        return undefined;
      }

      let knowledge: KnowledgeExcerpt[] = [];
      if (allowRetrieval && aionesApplicable && aiones) {
        try {
          if (!aiones.configured) throw new ProviderError('not_configured');
          const result = await timed('retrievalMs', budget(localReserve + geminiReserve),
            stage => aiones.retrieve(query, request, stage));
          Object.assign(retrieval, {
            chunksRetrieved: result.resultsCount, cacheHit: result.cacheHit, latencyMs: result.latencyMs,
            serverRetrievalMs: result.serverRetrievalMs, bestScore: result.bestScore,
          });
          const selectionStart = performance.now();
          knowledge = selectContext(result.chunks, result.relevant, query, settings);
          timings.contextSelectionMs = elapsed(selectionStart);
          retrieval.chunksSelected = knowledge.length;
          if (!knowledge.length) throw new ProviderError('no_relevant_results');
          if (options.onTrace) references = knowledge.flatMap(excerpt => {
            const chunk = result.chunks.find(item => item.documentName === excerpt.documentName && item.content.startsWith(excerpt.content));
            return chunk ? [{ id:excerpt.id, documentName: chunk.documentName, page: chunk.page, score: chunk.score, section: chunk.section }] : [];
          });
          retrieval.status = 'not_used';
          result.remember?.();
        } catch (error) {
          Object.assign(retrieval, attemptStatus(error));
          if (retrieval.status === 'circuit_open') delete timings.retrievalMs;
          retrieval.latencyMs ??= timings.retrievalMs;
          noteFailure(error);
        }
      }
      if (knowledge.length) return useGemini(knowledge,'hybrid_rag');
      if (strategy === 'hybrid') { reason ??= 'no_relevant_results'; return undefined; }
      // With no applicable text for an image or no farming topic, Gemini is the sole eligible external route.
      if (settings.RAG_FALLBACK_TO_GEMINI || !aionesApplicable) return useGeminiWithLocal(false,Boolean(aionesApplicable));
      return undefined;
    }

    try {
      if (strategy === 'local') {
        const response = await useLocal();
        if (response) return response;
        throw new ProviderError(reason ?? 'disabled');
      }
      if (isolatedRag && !useRag) throw new ProviderError('disabled');
      let triedLocal = false;
      if (!strategy && !useRag && primaryStandalone === 'local' && localEnabled) {
        triedLocal = true;
        const response = await useLocal();
        if (response) return response;
      }
      const externalRoute = useRag || strategy === 'gemini' || strategy==='local_rag' || primaryStandalone === 'gemini' || fallback === 'gemini';
      if (externalRoute) {
        if (!externalEnabled()) noteFailure(new ProviderError('disabled'));
        else if (concurrent >= (options.playground ? Math.max(1, maxConcurrent - 1) : maxConcurrent) ||
            (options.playground && playgroundActive)) noteFailure(new ProviderError('busy'));
        else {
          concurrent++;
          if (options.playground) playgroundActive = true;
          try {
            let response: ConsultationResponse | undefined;
            if (strategy==='local_rag') response=await useGeminiWithLocal(true);
            else if (strategy==='gemini') response=await useGemini();
            else if (useRag && config) {
              if (config.RAG_MODE==='local_first' && !strategy) response=await useGeminiWithLocal(true);
              response ??= await orchestrateRag(config);
            } else response=await useGeminiWithLocal();
            if (response) return response;
          } finally { concurrent--; if (options.playground) playgroundActive = false; }
        }
      }
      if (!triedLocal && !strategy && !(options.playground && reason === 'busy')) {
        const response = await useLocal();
        if (response) return response;
      }
      throw new ProviderError(reason ?? 'unavailable');
    } finally {
      options.onTrace?.({ fullRag, retrieval, gemini: geminiAttempt, local: localAttempt, references,localRetrieval,localReferences,
        performance: { ...timings, totalMs: elapsed(start), hasImage: Boolean(request.image) } });
    }
  }

  function capabilities() {
    const geminiPossible = ragActive
      ? config?.RAG_FALLBACK_TO_GEMINI || config?.RAG_FALLBACK_TO_HYBRID || config?.RAG_MODE !== 'full_first' || aiones?.configured
      : primaryStandalone === 'gemini' || fallback === 'gemini';
    const geminiStatus = gemini?.status();
    const geminiUsable = geminiPossible && ['verified', 'not_tested'].includes(String(geminiStatus?.state));
    const fullUsable = ragActive && config?.RAG_MODE !== 'hybrid_first' && fullProvider?.configured;
    const available = externalEnabled() && Boolean(geminiUsable || fullUsable);
    return {
      text: available || localEnabled, imageAnalysis: externalEnabled() && Boolean(geminiUsable),
      externalEnabled: available, mode: available ? 'external_demo' : 'local', localFallback: localEnabled,
      connectionVerified: Boolean(geminiStatus?.lastSuccess || aiones?.status().full.lastSuccess),
      ragDisplay: memberDisplay,
    };
  }

  async function testConnection(target: DiagnosticTarget = 'gemini') {
    const start = performance.now();
    const performanceFields: DiagnosticResult['performance'] = {};
    const details: Partial<DiagnosticResult> = {};
    let state: DiagnosticResult['state'] = 'verified';
    let acquired = false;
    try {
      if (!externalEnabled()) throw new ProviderError('disabled');
      if (target !== 'gemini' && (!config?.RAG_ENABLED || config.RAG_MODE === 'gemini_only')) throw new ProviderError('disabled');
      if (concurrent >= maxConcurrent) throw new ProviderError('busy');
      concurrent++;
      acquired = true;
      await bounded(async signal => {
        if (target === 'full') {
          if (!fullProvider?.configured) throw new ProviderError('not_configured');
          const at = performance.now();
          try {
            const response = await fullProvider.generate(testQuestion, signal);
            if (response.refused) throw new ProviderError('safety_refusal');
          } finally { performanceFields.fullRagAttemptMs = elapsed(at); }
          return;
        }
        let knowledge: KnowledgeExcerpt[] = [];
        if (target !== 'gemini' && config && aiones) {
          const query = knowledgeQuery(testQuestion, config.RAG_SPECIES_AWARE_RETRIEVAL)!;
          const at = performance.now();
          const result = await aiones.retrieve(query, testQuestion, signal, false)
            .finally(() => { performanceFields.retrievalMs = elapsed(at); });
          details.serverRetrievalMs = result.serverRetrievalMs;
          const selectionStart = performance.now();
          knowledge = selectContext(result.chunks, result.relevant, query, config);
          performanceFields.contextSelectionMs = elapsed(selectionStart);
          details.chunksSelected = knowledge.length;
          if (!knowledge.length) throw new ProviderError('no_relevant_results');
          if (target === 'retrieval') return;
        }
        if (!gemini?.configured) throw new ProviderError('not_configured');
        const at = performance.now();
        const response = await gemini.generate({ ...testQuestion, knowledge }, signal)
          .finally(() => { performanceFields.geminiGenerationMs = elapsed(at); });
        if (response.refused) throw new ProviderError('safety_refusal');
        details.model = response.model;
      }, new AbortController().signal, totalTimeout);
    } catch (error) { state = normalizeError(error).code; }
    finally { if (acquired) concurrent--; }
    const latencyMs = elapsed(start);
    if (target === 'hybrid' && state === 'verified') lastHybridSuccess = new Date().toISOString();
    lastTests[target] = { ...details, state, at: new Date().toISOString(), latencyMs, performance: { ...performanceFields, totalMs: latencyMs } };
    return lastTests[target];
  }

  return {
    generate, capabilities, externalEnabled, testConnection, memberDisplay, adminDisplay, knowledge,
    maxContext: config?.AI_MAX_CONTEXT_MESSAGES ?? 12, rateLimit: config?.AI_MAX_REQUESTS_PER_MINUTE ?? 5, totalTimeout,
    diagnostics: () => ({
      enabled: config?.AI_ENABLED ?? false, primary, fallback, effectiveMode: !externalEnabled() ? 'local' :
        ragActive ? config?.RAG_MODE : primaryStandalone === 'local' && localEnabled ? 'local' :
          knowledge.enabled && config?.RAG_MODE !== 'gemini_only' ? 'local_first' : 'gemini_only',
      localFallback: localEnabled, externalMode: config?.AI_EXTERNAL_MODE ?? 'off', memberAccess: 'authenticated_members',
      gemini: gemini?.status() ?? { configured: false, state: 'not_configured', model: config?.GEMINI_MODEL ?? 'gemini-3.5-flash-lite', keys: [], lastSuccess: null },
      rag: { ...(aiones?.status() ?? { configured: false, enabled: false, mode: 'full_first', knowledgeBaseId: 'kb_dewi_sri' }),
        hybrid: { lastSuccess: lastHybridSuccess } },
      lastTest: lastTests.gemini ?? null, lastTests: { ...lastTests },
    }),
  };
}
export type AIService = ReturnType<typeof createAI>;
