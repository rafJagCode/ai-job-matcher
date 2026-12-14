import { afterEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  getClientIp,
  getRateLimitResponse,
} from "@/server/security/rate-limit";

afterEach(() => {
  vi.useRealTimers();
});

describe("checkRateLimit", () => {
  it("allows requests up to the limit and tracks each key independently", () => {
    const options = { limit: 2, windowMs: 60_000 };

    expect(checkRateLimit("first", options)).toEqual({
      allowed: true,
      retryAfterSec: 0,
    });
    expect(checkRateLimit("first", options).allowed).toBe(true);
    expect(checkRateLimit("second", options).allowed).toBe(true);
  });

  it("rounds up the retry time and frees each slot as it expires", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2026-01-01T00:00:00Z"));
    const options = { limit: 2, windowMs: 60_000 };

    expect(checkRateLimit("sliding", options).allowed).toBe(true);
    vi.advanceTimersByTime(10_500);
    expect(checkRateLimit("sliding", options).allowed).toBe(true);
    expect(checkRateLimit("sliding", options)).toEqual({
      allowed: false,
      retryAfterSec: 50,
    });

    vi.advanceTimersByTime(49_500);
    expect(checkRateLimit("sliding", options).allowed).toBe(true);
    expect(checkRateLimit("sliding", options)).toEqual({
      allowed: false,
      retryAfterSec: 11,
    });
    vi.advanceTimersByTime(10_500);
    expect(checkRateLimit("sliding", options).allowed).toBe(true);
  });

  it("bounds the number of keys and reclaims expired buckets", () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2027-01-01T00:00:00Z"));
    const options = { limit: 1, windowMs: 60_000 };

    for (let index = 0; index < 10_000; index++) {
      checkRateLimit(`capacity:${index}`, options);
    }

    expect(checkRateLimit("overflow", options)).toEqual({
      allowed: false,
      retryAfterSec: 60,
    });
    expect(checkRateLimit("capacity:0", options).allowed).toBe(false);
    vi.advanceTimersByTime(60_000);
    expect(checkRateLimit("overflow", options).allowed).toBe(true);
  });
});

describe("request rate limiting", () => {
  it.each([
    { forwarded: "192.0.2.1, 192.0.2.2", real: "192.0.2.3", ip: "192.0.2.1" },
    { forwarded: "", real: "192.0.2.3", ip: "192.0.2.3" },
    { forwarded: "", real: "", ip: "unknown" },
  ])("picks $ip from the client headers", ({ forwarded, real, ip }) => {
    const request = new Request("https://example.com/api/offers", {
      headers: { "x-forwarded-for": forwarded, "x-real-ip": real },
    });
    expect(getClientIp(request)).toBe(ip);
  });

  it("returns a 429 with Retry-After and gives each route its own limit", async () => {
    vi.useFakeTimers();
    vi.setSystemTime(new Date("2028-01-01T00:00:00Z"));
    const request = new Request("https://example.com/api/offers");
    expect(getRateLimitResponse(request, "/api/offers", 1)).toBeNull();
    expect(getRateLimitResponse(request, "/api/analyze", 1)).toBeNull();

    const response = getRateLimitResponse(request, "/api/offers", 1);
    expect(response?.status).toBe(429);
    expect(response?.headers.get("Retry-After")).toBe("60");
    await expect(response?.json()).resolves.toEqual({
      error: "Too many requests. Please wait and try again.",
      code: "RATE_LIMITED",
    });
  });
});
