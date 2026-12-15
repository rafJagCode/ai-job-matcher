import { MAX_ANALYSIS_CONCURRENCY } from "./constants";

export const MAX_CACHE_STATUS_KEYS = 200;
const RATE_LIMIT_RETRY_DELAYS_MS = [2_000, 4_000, 8_000];
const MAX_RETRY_AFTER_MS = 60_000;

function retryDelay(retryAfter: string | null, fallback: number): number {
  if (!retryAfter) return fallback;

  const delay = /^\d+$/.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isNaN(delay)
    ? fallback
    : Math.min(MAX_RETRY_AFTER_MS, Math.max(0, delay));
}

function waitForRetry(delay: number, signal: AbortSignal): Promise<void> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      signal.removeEventListener("abort", onAbort);
      resolve();
    }, delay);

    function onAbort() {
      clearTimeout(timer);
      reject(signal.reason);
    }

    signal.addEventListener("abort", onAbort, { once: true });
  });
}

export async function fetchWithRateLimitRetry(
  url: string,
  request: RequestInit & { signal: AbortSignal },
) {
  const { signal } = request;
  signal.throwIfAborted();
  let response = await fetch(url, request);
  for (const fallback of RATE_LIMIT_RETRY_DELAYS_MS) {
    if (response.status !== 429) break;
    await waitForRetry(
      retryDelay(response.headers.get("Retry-After"), fallback),
      signal,
    );
    signal.throwIfAborted();
    response = await fetch(url, request);
  }
  return response;
}

export async function runWorkerPool<T>(
  items: T[],
  concurrency: number,
  signal: AbortSignal,
  processItem: (item: T) => Promise<void>,
) {
  const pending = items.values();
  const workerCount = Math.min(
    items.length,
    MAX_ANALYSIS_CONCURRENCY,
    Math.max(1, concurrency),
  );
  async function worker() {
    while (!signal.aborted) {
      const next = pending.next();
      if (next.done) return;
      await processItem(next.value);
    }
  }

  await Promise.all(Array.from({ length: workerCount }, worker));
}
