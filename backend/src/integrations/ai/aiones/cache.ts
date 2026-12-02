export class RetrievalCache<T> {
  private entries = new Map<string, { value: T; expiresAt: number }>();
  private hits = 0;
  private misses = 0;
  private evictions = 0;

  constructor(private enabled: boolean, private ttlMs: number, private maxEntries: number, private now = Date.now) {}

  get(key: string | undefined) {
    if (!this.enabled || !key) return undefined;
    const entry = this.entries.get(key);
    if (entry && entry.expiresAt > this.now()) {
      this.entries.delete(key);
      this.entries.set(key, entry);
      this.hits++;
      return entry.value;
    }
    this.entries.delete(key);
    this.misses++;
    return undefined;
  }

  set(key: string | undefined, value: T) {
    if (!this.enabled || !key) return;
    this.expire();
    this.entries.delete(key);
    if (this.entries.size >= this.maxEntries) {
      const oldest = this.entries.keys().next().value;
      if (oldest !== undefined) this.entries.delete(oldest);
      this.evictions++;
    }
    this.entries.set(key, { value, expiresAt: this.now() + this.ttlMs });
  }

  private expire() {
    const now = this.now();
    for (const [key, entry] of this.entries) if (entry.expiresAt <= now) this.entries.delete(key);
  }

  status() {
    this.expire();
    return { enabled: this.enabled, entries: this.entries.size, hits: this.hits, misses: this.misses,
      evictions: this.evictions, ttlSeconds: this.ttlMs / 1000, maxEntries: this.maxEntries };
  }
}
