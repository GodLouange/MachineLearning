const WINDOW_MS = 60 * 60 * 1000;
const MAX_HITS = 12;

type Bucket = { hits: number; resetAt: number };

const buckets = new Map<string, Bucket>();

export function consumeRateLimit(key: string): { ok: true } | { ok: false; retryMinutes: number } {
  const now = Date.now();
  if (buckets.size > 500) buckets.clear();
  const current = buckets.get(key);
  if (!current || current.resetAt <= now) {
    buckets.set(key, { hits: 1, resetAt: now + WINDOW_MS });
    return { ok: true };
  }
  if (current.hits >= MAX_HITS) {
    return { ok: false, retryMinutes: Math.max(1, Math.ceil((current.resetAt - now) / 60000)) };
  }
  current.hits += 1;
  return { ok: true };
}
