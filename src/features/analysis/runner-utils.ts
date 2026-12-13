import { MAX_ANALYSIS_CONCURRENCY } from "./constants";

export const MAX_CACHE_STATUS_KEYS = 200;
const RATE_LIMIT_RETRY_DELAY_MS = 1000;

function retryDelay(retryAfter: string | null): number {
  if (!retryAfter) return RATE_LIMIT_RETRY_DELAY_MS;

  const delay = /^\d+$/.test(retryAfter)
    ? Number(retryAfter) * 1000
    : Date.parse(retryAfter) - Date.now();
  return Number.isFinite(delay)
    ? Math.max(0, delay)
    : RATE_LIMIT_RETRY_DELAY_MS;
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
  const response = await fetch(url, request);
  if (response.status !== 429) return response;

  await waitForRetry(retryDelay(response.headers.get("Retry-After")), signal);
  signal.throwIfAborted();
  return fetch(url, request);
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
