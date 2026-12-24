import { createClient } from "@supabase/supabase-js";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  StoredOfferSchema,
  UnifiedOfferSchema,
} from "@/features/offers/schemas";
import { requireSupabaseServerClient } from "@/server/db/client";
import { SupabaseOfferRepository } from "@/server/repositories/offer-repository";
import {
  mapSupabaseOffer,
  toIsoStringOrNull,
} from "@/server/repositories/supabase-offer-mapper";

vi.mock(import("@/server/db/client"), () => ({
  requireSupabaseServerClient: vi.fn(),
}));

const row = {
  id: 1,
  external_id: "frontend",
  source: "justjoin",
  url: "https://example.com/offers/frontend",
  title: "Frontend Engineer",
  company: "Example Studio",
  company_logo_url: null,
  description: "Build accessible React applications.",
  locations: ["Warsaw"],
  work_mode: "remote",
  categories: ["Frontend"],
  experience_levels: ["mid"],
  employment_types: ["B2B"],
  salaries: [],
  salary_monthly_min: null,
  salary_monthly_max: null,
  salary_currency: null,
  skills: [{ name: "React", requirement: "required", level: null }],
  languages: [],
  benefits: [],
  is_active: true,
  published_at: "2026-01-01T12:00:00+00:00",
  expires_at: "2026-01-31T12:00:00+00:00",
  updated_at: "2026-01-02T12:00:00.123456+00:00",
  scraped_at: "2026-01-03T13:00:00+01:00",
};

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

describe("SupabaseOfferRepository", () => {
  it("shares one paginated fetch and refreshes the cache after five minutes", async () => {
    vi.useFakeTimers();
    const firstPage = Array.from({ length: 1000 }, (_, index) => ({
      ...row,
      id: index + 1,
      external_id: `offer-${index + 1}`,
    }));
    const lastRow = { ...row, id: 1001, external_id: "offer-1001" };
    const fetch = vi.fn<typeof globalThis.fetch>(async (input) => {
      const url = new URL(String(input));
      expect(url.searchParams.get("is_active")).toBe("eq.true");
      expect(url.searchParams.get("order")).toBe("id.asc");
      expect(url.searchParams.get("limit")).toBe("1000");
      return Response.json(
        url.searchParams.get("offset") === "1000" ? [lastRow] : firstPage,
      );
    });
    vi.mocked(requireSupabaseServerClient).mockReturnValue(
      createClient("https://example.com", "test-service-key", {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { fetch },
      }),
    );
    const repository = new SupabaseOfferRepository();

    const [offers, lastOffer] = await Promise.all([
      repository.getAllActiveOffers(),
      repository.getOfferByKey("justjoin:offer-1001"),
    ]);

    expect(offers).toHaveLength(1001);
    expect(offers[0]?.dbId).toBe(1);
    expect(lastOffer).toMatchObject({ externalId: "offer-1001", dbId: 1001 });
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(299_999);
    expect(await repository.getAllActiveOffers()).toBe(offers);
    expect(fetch).toHaveBeenCalledTimes(2);
    vi.advanceTimersByTime(1);
    expect(await repository.getAllActiveOffers()).toHaveLength(1001);
    expect(fetch).toHaveBeenCalledTimes(4);
  });
});

describe("toIsoStringOrNull", () => {
  it.each([
    ["2026-01-01T12:00:00+00:00", "2026-01-01T12:00:00.000Z"],
    [null, null],
    ["invalid timestamp", null],
  ])("normalizes %s to %s", (value, expected) => {
    expect(toIsoStringOrNull(value)).toBe(expected);
  });
});

describe("mapSupabaseOffer", () => {
  it("maps and validates a Postgres row with timezone-qualified timestamps", () => {
    const offer = StoredOfferSchema.parse(mapSupabaseOffer(row));

    expect(offer).toMatchObject({
      dbId: row.id,
      externalId: row.external_id,
      workMode: row.work_mode,
      description: row.description,
      publishedAt: "2026-01-01T12:00:00.000Z",
      expiresAt: "2026-01-31T12:00:00.000Z",
      updatedAt: "2026-01-02T12:00:00.123Z",
      scrapedAt: "2026-01-03T12:00:00.000Z",
    });
    expect(UnifiedOfferSchema.parse(offer)).not.toHaveProperty("dbId");
  });

  it("converts a numeric Postgres ID string into a number", () => {
    expect(mapSupabaseOffer({ ...row, id: "42" })?.dbId).toBe(42);
  });

  it.each([undefined, null, "invalid", 0, -42, 4.2, "9007199254740993"])(
    "keeps a valid offer without a database ID when row.id is %s",
    (id) => {
      expect(mapSupabaseOffer({ ...row, id })).toEqual(
        UnifiedOfferSchema.parse(mapSupabaseOffer(row)),
      );
    },
  );

  it("preserves null timestamp fields", () => {
    expect(
      mapSupabaseOffer({
        ...row,
        published_at: null,
        expires_at: null,
        updated_at: null,
      }),
    ).toMatchObject({ publishedAt: null, expiresAt: null, updatedAt: null });
  });

  it.each([{ published_at: "invalid" }, { scraped_at: null }, { title: "" }])(
    "warns and skips a malformed row with %o",
    (invalidFields) => {
      const warn = vi.spyOn(console, "warn").mockImplementation(() => {});

      expect(mapSupabaseOffer({ ...row, ...invalidFields })).toBeNull();
      expect(warn).toHaveBeenCalledOnce();
    },
  );
});
