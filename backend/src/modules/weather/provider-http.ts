import { WeatherProviderError } from './provider.js';

const maxResponseBytes = 256 * 1024;

function retryDelay(header: string | null) {
  if (!header) return undefined;
  const seconds = /^\d+$/.test(header) ? Number(header) : Math.ceil((Date.parse(header) - Date.now()) / 1000);
  return Number.isFinite(seconds) ? Math.min(86400, Math.max(1, seconds)) : undefined;
}

export function weatherJson(timeoutMs: number, fetcher: typeof fetch = fetch) {
  return async (endpoint: string, params: Record<string, string>): Promise<unknown> => {
    const url = new URL(endpoint);
    url.search = new URLSearchParams(params).toString();
    const signal = AbortSignal.timeout(timeoutMs);
    try {
      const response = await fetcher(url, { signal, redirect: 'error', headers: { Accept: 'application/json' } });
      if (!response.ok) {
        await response.body?.cancel();
        throw new WeatherProviderError(response.status, retryDelay(response.headers.get('retry-after')));
      }
      if (!response.body || Number(response.headers.get('content-length')) > maxResponseBytes) {
        await response.body?.cancel();
        throw new WeatherProviderError();
      }
      const reader = response.body.getReader();
      const decoder = new TextDecoder('utf-8', { fatal: true });
      let bytes = 0;
      let json = '';
      try {
        while (true) {
          signal.throwIfAborted();
          const { done, value } = await reader.read();
          if (done) return JSON.parse(json + decoder.decode()) as unknown;
          bytes += value.byteLength;
          if (bytes > maxResponseBytes) throw new WeatherProviderError();
          json += decoder.decode(value, { stream: true });
        }
      } finally {
        await reader.cancel().catch(() => {});
        reader.releaseLock();
      }
    } catch (error) {
      throw error instanceof WeatherProviderError ? error : new WeatherProviderError();
    }
  };
}
