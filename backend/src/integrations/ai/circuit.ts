import { normalizeError, ProviderError } from './errors.js';

export class CircuitBreaker {
  private failures = 0;
  private reopenAt = 0;
  private probing = false;
  private epoch = 0;

  constructor(private enabled: boolean, private threshold: number, private cooldownMs: number, private now = Date.now) {}

  status() {
    const state = !this.reopenAt ? 'closed' : this.now() < this.reopenAt ? 'open' : 'half_open';
    return { state, failures: this.failures, retryAt: state === 'open' ? new Date(this.reopenAt).toISOString() : undefined };
  }

  async run<T>(action: () => Promise<T>): Promise<T> {
    if (!this.enabled) return action();
    if (this.probing || this.now() < this.reopenAt) throw new ProviderError('circuit_open');
    const probe = this.reopenAt !== 0;
    if (probe) this.probing = true;
    const epoch = this.epoch;
    const reset = () => { this.reopenAt = 0; this.failures = 0; };
    try {
      const result = await action();
      if (epoch === this.epoch) reset();
      return result;
    } catch (error) {
      const failure = normalizeError(error);
      if (epoch === this.epoch) {
        if (failure.code === 'safety_refusal' || failure.code === 'no_relevant_results') reset();
        else if (probe || ++this.failures >= this.threshold || failure.retryAfterMs > 0) {
          this.reopenAt = this.now() + Math.max(this.cooldownMs, failure.retryAfterMs);
          this.epoch++;
        }
      }
      throw failure;
    } finally { if (probe) this.probing = false; }
  }
}
