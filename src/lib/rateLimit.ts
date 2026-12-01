import { HttpError } from "@/lib/http";

const globalForRateLimit = globalThis as unknown as {
  __tourmateRateLimitBuckets?: Map<string, number[]>;
};

function buckets(): Map<string, number[]> {
  if (!globalForRateLimit.__tourmateRateLimitBuckets) {
    globalForRateLimit.__tourmateRateLimitBuckets = new Map();
  }
  return globalForRateLimit.__tourmateRateLimitBuckets;
}

export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0]?.trim() || "unknown";
  return request.headers.get("x-real-ip") || "local";
}

export function enforceRateLimit(
  key: string,
  limit: number,
  windowMs: number,
): void {
  const store = buckets();
  const now = Date.now();
  const cutoff = now - windowMs;
  const recent = (store.get(key) ?? []).filter((timestamp) => timestamp > cutoff);

  if (recent.length >= limit) {
    store.set(key, recent);
    throw new HttpError(429, "Too many requests. Please slow down.");
  }

  recent.push(now);
  store.set(key, recent);

  if (store.size > 1_000) {
    for (const [bucketKey, timestamps] of store.entries()) {
      if (timestamps.every((timestamp) => timestamp <= cutoff)) {
        store.delete(bucketKey);
      }
    }
  }
}
