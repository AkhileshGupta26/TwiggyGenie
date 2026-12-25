/**
 * Lightweight HTTP retry helper with exponential backoff for transient LLM errors
 * (HTTP 429 rate limits and 502/503/504 upstream hiccups).
 */

const RETRYABLE_STATUSES = new Set([429, 502, 503, 504]);

export function parseRetryDelayMs(retryAfterHeader: string | null, errorBody: string, attempt: number): number {
  // 1. Honor standard Retry-After header (seconds)
  if (retryAfterHeader) {
    const secs = Number(retryAfterHeader.trim());
    if (Number.isFinite(secs) && secs >= 0) {
      return Math.min(30_000, Math.round(secs * 1000));
    }
  }
  // 2. Honor Gemini's "Please retry in 12.3s" message when present
  const match = errorBody.match(/retry in\s+(\d+(?:\.\d+)?)s/i);
  if (match) {
    const secs = Number(match[1]);
    if (Number.isFinite(secs) && secs > 0) {
      return Math.min(30_000, Math.round(secs * 1000) + 250);
    }
  }
  // 3. Exponential backoff fallback: 1s, 2s, 4s... capped at 15s
  return Math.min(15_000, 1000 * 2 ** attempt);
}

export interface RetryOptions {
  maxRetries?: number;
  sleep?: (ms: number) => Promise<void>;
  fetchFn?: typeof fetch;
}

export async function fetchWithRetry(
  url: string,
  init: RequestInit,
  options: RetryOptions = {}
): Promise<Response> {
  const maxRetries = options.maxRetries ?? 2;
  const sleep = options.sleep ?? ((ms: number) => new Promise((r) => setTimeout(r, ms)));
  const fetchFn = options.fetchFn ?? fetch;

  let lastResponse: Response | null = null;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const res = await fetchFn(url, init);
    lastResponse = res;

    if (!RETRYABLE_STATUSES.has(res.status) || attempt === maxRetries) {
      return res;
    }

    const bodyClone = await res.clone().text().catch(() => '');
    const delayMs = parseRetryDelayMs(res.headers.get('retry-after'), bodyClone, attempt);
    await sleep(delayMs);
  }

  return lastResponse!;
}
