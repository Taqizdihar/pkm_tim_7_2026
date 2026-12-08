import { GoogleGenAI, type GenerateContentParameters, type GenerateContentResponse } from '@google/genai';
import type { Env } from '../../config/env.js';
import type { ConsultationProvider, ConsultationRequest, ProviderResponse } from './types.js';
import { bounded, normalizeError, ProviderError, type FailureCode } from './errors.js';
import { KNOWLEDGE_INSTRUCTION, KNOWLEDGE_UNAVAILABLE_INSTRUCTION, redact, SYSTEM_INSTRUCTION } from './prompts.js';
import { CircuitBreaker } from './circuit.js';
import { cleanReply, replyStyle } from './style.js';

export type GeminiClient = { models: { generateContent(input: GenerateContentParameters): Promise<GenerateContentResponse> } };
export class GeminiProvider implements ConsultationProvider {
  readonly id = 'gemini';
  readonly capabilities = { text: true, imageUnderstanding: true };
  private slots: { client: GeminiClient; slot: 'primary' | 'fallback'; blockedUntil: number; error?: string }[];
  private blockedUntil = 0;
  private failure?: FailureCode;
  private lastConnectionFailure?: FailureCode;
  private circuit = new CircuitBreaker(true, 1, 15000);
  private verified?: { at: string; latencyMs: number; model: string; imageAnalyzed: boolean };
  constructor(private config: Pick<Env, 'GEMINI_API_KEY' | 'GEMINI_API_KEY_FALLBACK' | 'GEMINI_MODEL' | 'AI_REQUEST_TIMEOUT_MS' | 'AI_MAX_OUTPUT_TOKENS'>,
    factory: (key: string) => GeminiClient = key => new GoogleGenAI({ apiKey: key, httpOptions: { retryOptions: { attempts: 1 } } })) {
    const keys = [config.GEMINI_API_KEY, config.GEMINI_API_KEY_FALLBACK];
    this.slots = keys.flatMap((key, index) => key && keys.indexOf(key) === index ? [{ client: factory(key), slot: index === 0 ? 'primary' as const : 'fallback' as const, blockedUntil: 0 }] : []);
  }
  get configured() { return this.slots.length > 0; }
  status() {
    const now = Date.now();
    const blocked = this.blockedUntil > now;
    const circuit = this.circuit.status();
    return { configured: this.configured, model: this.config.GEMINI_MODEL, keys: this.slots.map(s => ({ slot: s.slot, state: s.blockedUntil > now ? s.error : 'ready' })),
      state: !this.configured ? 'not_configured' : blocked ? this.failure : this.slots.every(s => s.blockedUntil > now) ? (this.slots.every(s=>s.blockedUntil===Infinity)?'configuration_error':'unavailable') : this.verified ? 'verified' : 'not_tested',
      lastSuccess: this.verified ?? null, circuit: blocked ? {
        ...circuit, state: 'open', retryAt: Number.isFinite(this.blockedUntil) ? new Date(this.blockedUntil).toISOString() : undefined,
      } : circuit };
  }
  async generate(request: ConsultationRequest, signal: AbortSignal): Promise<ProviderResponse> {
    if (!this.configured) throw new ProviderError('not_configured');
    if (this.blockedUntil > Date.now()) throw new ProviderError(this.failure === 'quota_exhausted' ? 'quota_exhausted' : this.failure === 'invalid_model' ? 'invalid_model' : 'rate_limited');
    return this.circuit.run(async () => {
      try { return await this.generateWithKeys(request, signal); }
      catch (error) {
        const failure = normalizeError(error);
        if (failure.code !== 'safety_refusal') this.lastConnectionFailure = failure.code;
        throw failure;
      }
    }).catch(error => {
      if (error instanceof ProviderError && error.code === 'circuit_open' && this.lastConnectionFailure) {
        throw new ProviderError(this.lastConnectionFailure);
      }
      throw error;
    });
  }

  private async generateWithKeys(request: ConsultationRequest, signal: AbortSignal): Promise<ProviderResponse> {
    const start = Date.now();
    let last = new ProviderError(this.failure || 'invalid_credentials');
    for (const slot of this.slots) {
      if (slot.blockedUntil > Date.now()) continue;
      try {
        const weather = request.weatherContext;
        const references = request.knowledge ?? [];
        const parts = [
          ...(references.length ? [{ text: 'Cuplikan dokumen untuk rujukan (JSON): ' + JSON.stringify(references) }] : []),
          ...(weather ? [{ text: 'Konteks prakiraan cuaca yang disetujui anggota. Ini prakiraan model, bukan pengamatan langsung. Nilai null tidak tersedia. ' + JSON.stringify({
            source: weather.source, dataKind: weather.dataKind, validAt: weather.validAt, condition: weather.condition,
            temperatureC: weather.temperatureC, humidityPercent: weather.humidityPercent,
            rainProbabilityNextHours: weather.rainProbabilityNextHours,
          }) }] : []),
          { text: `Tujuan: ${request.intent}. Jenis budidaya: ${request.species || 'belum diketahui'}.${request.speciesCategory ? ` Kategori: ${request.speciesCategory}.` : ''}\n${request.question}` },
          ...(request.image ? [{ inlineData: { mimeType: request.image.mimeType, data: request.image.data.toString('base64') } }] : [])];
        const response = await bounded(abortSignal => slot.client.models.generateContent({
          model: this.config.GEMINI_MODEL,
          contents: [...request.context.map(m => ({ role: m.role === 'assistant' ? 'model' : 'user', parts: [{ text: m.text }] })), { role: 'user', parts }],
          config: { systemInstruction: [SYSTEM_INSTRUCTION, replyStyle, references.length ? KNOWLEDGE_INSTRUCTION :
            request.knowledgeUnavailable ? KNOWLEDGE_UNAVAILABLE_INSTRUCTION : '',
            request.unreviewedSpecies ? 'Berikan arahan umum yang sesuai dengan jenis dan kategori ini. Jangan mengklaim ada panduan khusus terverifikasi atau membuat rujukan.' : ''].filter(Boolean).join('\n'),
            maxOutputTokens: this.config.AI_MAX_OUTPUT_TOKENS, abortSignal,
            httpOptions: { timeout: this.config.AI_REQUEST_TIMEOUT_MS, retryOptions: { attempts: 1 } } },
        }), signal, this.config.AI_REQUEST_TIMEOUT_MS);
        const candidate = response.candidates?.[0];
        const refused = Boolean(response.promptFeedback?.blockReason && response.promptFeedback.blockReason !== 'BLOCKED_REASON_UNSPECIFIED') ||
          Boolean(candidate?.finishReason && !['STOP', 'MAX_TOKENS'].includes(candidate.finishReason));
        const raw = refused ? 'Permintaan ini belum dapat dijawab oleh layanan AI. Ajukan pertanyaan budidaya yang aman dengan keterangan yang sesuai.' : response.text?.trim();
        if (!raw || raw.length > 20000) throw new ProviderError('invalid_response');
        const cited = new Set<string>();
        const withoutMarkers = cleanReply(raw, id => {
          if (references.some(reference => reference.id === id)) cited.add(id);
        });
        const citedText = references.length || request.knowledgeUnavailable
          ? withoutMarkers.replace(/\bKB[-_][A-Z]\d{2,}[A-Z]?(?:-R\d{2,}|_[\w.-]+)?\b/gi, code =>
            references.some(reference => [reference.documentName, reference.content].some(value =>
              value.toUpperCase().includes(code.toUpperCase()))) ? code : 'rujukan yang belum terverifikasi')
          : withoutMarkers;
        const text = [this.config.GEMINI_API_KEY, this.config.GEMINI_API_KEY_FALLBACK].filter(Boolean)
          .reduce((answer, key) => answer.split(key).join('[rahasia dihapus]'), redact(citedText)).trim();
        if (!text) throw new ProviderError('invalid_response');
        const sources = refused ? [] : [...new Set(references.filter(reference => !cited.size || cited.has(reference.id))
          .map(reference => reference.documentName))];
        const returnedModel = response.modelVersion;
        const model = returnedModel && /^[a-zA-Z0-9._-]{1,100}$/.test(returnedModel) &&
          ![this.config.GEMINI_API_KEY, this.config.GEMINI_API_KEY_FALLBACK].some(key =>
            returnedModel === key || (key.length >= 16 && returnedModel.includes(key)))
          ? returnedModel : this.config.GEMINI_MODEL;
        const result: ProviderResponse = { provider: 'gemini', model, text, imageAnalyzed: Boolean(request.image) && !refused,
          latencyMs: Date.now() - start, sources, keySlot: slot.slot, refused,
          sourceAttribution: sources.length ? (cited.size ? 'model_referenced_context' : 'supplied_context') : undefined,
          citedReferenceIds: cited.size ? [...cited] : undefined,
          fallbackReason: slot.slot==='fallback'?(this.slots.find(s=>s.slot==='primary')?.error||'primary_unavailable'):undefined,
          usage: { inputTokens: response.usageMetadata?.promptTokenCount, outputTokens: response.usageMetadata?.candidatesTokenCount } };
        this.failure = undefined;
        if (!refused) this.verified = { at: new Date().toISOString(), latencyMs: result.latencyMs, model: result.model!, imageAnalyzed: result.imageAnalyzed };
        return result;
      } catch (error) {
        last = normalizeError(error); slot.error = last.code;
        if(last.code==='safety_refusal')throw last;
        if (last.code === 'invalid_credentials') slot.blockedUntil = Infinity;
        else if (last.code === 'invalid_model') { this.failure = last.code; this.blockedUntil = Infinity; throw last; }
        else if (last.code === 'rate_limited' || last.code === 'quota_exhausted') {
          // Project quotas may be shared by both keys. Do not rotate keys to retry exhaustion.
          this.failure = last.code;
          this.blockedUntil = Date.now() + Math.max(last.retryAfterMs, last.code === 'quota_exhausted' ? 86400000 : 60000);
          throw last;
        } else slot.blockedUntil = Date.now() + 15000;
        if (signal.aborted) throw new ProviderError('timeout');
      }
    }
    this.failure = last.code;
    throw last;
  }
}
