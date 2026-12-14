const MAX_KEYS = 10_000;
const CLEANUP_INTERVAL_MS = 60_000;

type RateLimitBucket = {
  timestamps: number[];
  expiresAt: number;
};

const buckets = new Map<string, RateLimitBucket>();
let nextCleanupAt = 0;

export function checkRateLimit(
  key: string,
  { limit, windowMs }: { limit: number; windowMs: number },
): { allowed: boolean; retryAfterSec: number } {
  const now = Date.now();
  if (now >= nextCleanupAt) {
    for (const [bucketKey, bucket] of buckets) {
      if (bucket.expiresAt <= now) {
        buckets.delete(bucketKey);
      }
    }
    nextCleanupAt = now + CLEANUP_INTERVAL_MS;
  }

  const bucket = buckets.get(key);
  if (!bucket && buckets.size >= MAX_KEYS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((nextCleanupAt - now) / 1000),
    };
  }

  const timestamps = (bucket?.timestamps ?? []).filter(
    (timestamp) => timestamp > now - windowMs,
  );
  const [oldest] = timestamps;
  if (oldest !== undefined && timestamps.length >= limit) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((oldest + windowMs - now) / 1000),
    };
  }

  timestamps.push(now);
  buckets.set(key, { timestamps, expiresAt: now + windowMs });
  return { allowed: true, retryAfterSec: 0 };
}

export function getClientIp(request: Request): string {
  const forwardedIp = request.headers.get("x-forwarded-for")?.split(",", 1)[0];
  return (
    forwardedIp?.trim() || request.headers.get("x-real-ip")?.trim() || "unknown"
  );
}

export function getRateLimitResponse(
  request: Request,
  route: string,
  limit: number,
): Response | null {
  const { allowed, retryAfterSec } = checkRateLimit(
    `${route}:${getClientIp(request)}`,
    { limit, windowMs: 60_000 },
  );
  return allowed
    ? null
    : Response.json(
        {
          error: "Too many requests. Please wait and try again.",
          code: "RATE_LIMITED",
        },
        { status: 429, headers: { "Retry-After": String(retryAfterSec) } },
      );
}
