import { afterEach, expect, it, vi } from "vitest";
import { GET } from "@/app/api/offers/route";
import { getOfferKey } from "@/features/offers/filtering";
import { DEMO_ANALYSES } from "@/mocks/demo-analyses";
import { DEMO_DECISIONS } from "@/mocks/demo-decisions";
import { MOCK_OFFERS } from "@/mocks/offers";

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

it("serves Demo fixtures without contacting configured Supabase", async () => {
  vi.stubEnv("SUPABASE_URL", "https://supabase.example");
  vi.stubEnv("SUPABASE_SERVICE_ROLE_KEY", "test-service-role-key");
  const fetch = vi.fn().mockResolvedValue(Response.json([]));
  vi.stubGlobal("fetch", fetch);

  const offersUrl = "https://example.com/api/offers?all=true";
  const demo = await GET(new Request(`${offersUrl}&mode=demo`));
  expect(demo.status).toBe(200);
  const fixtureKeys = MOCK_OFFERS.filter((offer) => offer.isActive).map(
    getOfferKey,
  );
  expect(await demo.json()).toMatchObject({
    allFilteredKeys: fixtureKeys,
    totalCount: fixtureKeys.length,
  });
  expect(Object.keys(DEMO_ANALYSES)).toEqual(fixtureKeys);
  expect(Object.keys(DEMO_DECISIONS)).toEqual(fixtureKeys);
  expect(fetch).not.toHaveBeenCalled();

  for (const url of [`${offersUrl}&mode=live`, offersUrl]) {
    const live = await GET(new Request(url));
    expect(live.status).toBe(200);
    expect(await live.json()).toMatchObject({ items: [], totalCount: 0 });
  }
  expect(fetch).toHaveBeenCalledOnce();
});
