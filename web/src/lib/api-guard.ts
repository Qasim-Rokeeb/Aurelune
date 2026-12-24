// Small server-side guards for the public read API. In-memory, so on serverless hosting each
// instance keeps its own state: the limiter is best effort and the cache only saves RPC calls.

const MAX_KEYS = 500;

interface Entry<T> {
  at: number;
  value?: T;
  pending?: Promise<T>;
}

const cache = new Map<string, Entry<unknown>>();

/** Returns a cached value younger than `ttlMs`, sharing one in-flight call between callers. */
export async function memo<T>(key: string, ttlMs: number, load: () => Promise<T>): Promise<T> {
  const now = Date.now();
  const hit = cache.get(key) as Entry<T> | undefined;
  if (hit?.pending) return hit.pending;
  if (hit && hit.value !== undefined && now - hit.at < ttlMs) return hit.value;

  if (cache.size >= MAX_KEYS) {
    // Drop the oldest entry; keys include user-supplied addresses, so the map must stay bounded.
    const oldest = cache.keys().next().value;
    if (oldest !== undefined) cache.delete(oldest);
  }
  const pending = load().then(
    (value) => {
      cache.set(key, { at: Date.now(), value });
      return value;
    },
    (err) => {
      cache.delete(key); // never cache a failure
      throw err;
    },
  );
  cache.set(key, { at: now, pending });
  return pending;
}

const hits = new Map<string, { windowStart: number; count: number }>();

/** Fixed-window limiter. Returns seconds to wait when over the limit, otherwise 0. */
export function rateLimit(id: string, limit = 60, windowMs = 60_000): number {
  const now = Date.now();
  if (hits.size > 5_000) {
    for (const [k, v] of hits) if (now - v.windowStart >= windowMs) hits.delete(k);
    if (hits.size > 5_000) hits.clear();
  }
  const h = hits.get(id);
  if (!h || now - h.windowStart >= windowMs) {
    hits.set(id, { windowStart: now, count: 1 });
    return 0;
  }
  h.count += 1;
  return h.count > limit ? Math.ceil((h.windowStart + windowMs - now) / 1000) : 0;
}

/**
 * Client id for rate limiting. Never trust the left side of `x-forwarded-for`: a client can put anything
 * there, and each proxy only appends the address it saw. With N trusted proxies in front of us (default 1,
 * which is what Vercel and most hosts are), the real client is the Nth entry from the RIGHT. Set
 * TRUSTED_PROXY_HOPS to the number of proxies you run; 0 ignores the header (one shared bucket when
 * running without a proxy). If the header is shorter than expected, the whole request shares "unknown".
 */
export function clientId(request: Request): string {
  const hops = Math.max(0, Math.floor(Number(process.env.TRUSTED_PROXY_HOPS ?? "1")) || 0);
  if (hops === 0) return "unknown";
  const parts = (request.headers.get("x-forwarded-for") ?? "")
    .split(",")
    .map((p) => p.trim())
    .filter(Boolean);
  return parts[parts.length - hops] || request.headers.get("x-real-ip") || "unknown";
}
