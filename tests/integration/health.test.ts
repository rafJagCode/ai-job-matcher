import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const supabaseUrl = "https://supabase.example";

beforeEach(() => {
  vi.resetModules();
  vi.stubEnv("SUPABASE_URL", supabaseUrl);
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe("GET /api/health", () => {
  it("reports healthy in local mode without making a network request", async () => {
    vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", undefined);
    const fetch = vi.fn();
    vi.stubGlobal("fetch", fetch);
    const { GET } = await import("@/app/api/health/route");

    const response = await GET();
    const body = await response.json();

    expect(response.status).toBe(200);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(body).toEqual({
      ok: true,
      supabaseConfigured: false,
      timestamp: expect.any(String),
    });
    expect(new Date(body.timestamp).toISOString()).toBe(body.timestamp);
    expect(fetch).not.toHaveBeenCalled();
  });

  it.each([
    { status: 200, expectedStatus: 200 },
    { status: 401, expectedStatus: 503 },
  ])(
    "maps a Supabase $status response to $expectedStatus",
    async ({ status, expectedStatus }) => {
      const fetch = vi.fn().mockResolvedValue(new Response(null, { status }));
      vi.stubGlobal("fetch", fetch);
      const { GET } = await import("@/app/api/health/route");

      const response = await GET();

      expect(response.status).toBe(expectedStatus);
      expect(await response.json()).toEqual({
        ok: expectedStatus === 200,
        supabaseConfigured: true,
        timestamp: expect.any(String),
      });
      expect(fetch).toHaveBeenCalledExactlyOnceWith(
        `${supabaseUrl}/rest/v1/offers?select=id&limit=1`,
        expect.objectContaining({ method: "HEAD", signal: expect.anything() }),
      );
      const headers = new Headers(fetch.mock.lastCall?.[1]?.headers);
      expect(headers.get("prefer")).toBe("count=exact");
    },
  );

  it("returns 503 when invalid settings prevent client initialization", async () => {
    vi.stubEnv("SUPABASE_URL", "invalid-url");
    const { GET } = await import("@/app/api/health/route");

    const response = await GET();

    expect(response.status).toBe(503);
    expect(await response.json()).toEqual({
      ok: false,
      supabaseConfigured: true,
      timestamp: expect.any(String),
    });
  });
});
