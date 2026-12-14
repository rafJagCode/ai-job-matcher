import { NextResponse } from "next/server";
import { z } from "zod";
import {
  extractFilterOptions,
  filterOffers,
  getOfferKey,
  paginateOffers,
  sortOffers,
} from "@/features/offers/filtering";
import { OfferQuerySchema } from "@/features/offers/schemas";
import { getOfferRepository } from "@/server/repositories/offer-repository";
import { getRateLimitResponse } from "@/server/security/rate-limit";

const OffersRequestSchema = OfferQuerySchema.extend({
  all: z.boolean().default(false),
});

export async function GET(request: Request) {
  const rateLimitResponse = getRateLimitResponse(request, "/api/offers", 120);
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  const { searchParams } = new URL(request.url);
  const getString = (name: string) => searchParams.get(name) ?? undefined;
  const getArray = (name: string) =>
    searchParams
      .getAll(name)
      .flatMap((value) => value.split(",").map((item) => item.trim()));
  const getNumber = (name: string) => {
    const value = getString(name);
    return value?.trim() ? Number(value) : value;
  };
  const getBoolean = (name: string) => {
    const value = getString(name);
    if (value === "true") return true;
    if (value === "false") return false;
    return value;
  };

  const parsed = OffersRequestSchema.safeParse({
    search: getString("search"),
    sources: getArray("sources"),
    workModes: getArray("workModes"),
    experienceLevels: getArray("experienceLevels"),
    employmentTypes: getArray("employmentTypes"),
    skills: getArray("skills"),
    locations: getArray("locations"),
    salaryMin: getNumber("salaryMin"),
    salaryMax: getNumber("salaryMax"),
    onlyWithSalary: getBoolean("onlyWithSalary"),
    onlyAnalyzed: getBoolean("onlyAnalyzed"),
    queueFilter: getString("queueFilter"),
    sortBy: getString("sortBy"),
    sortDir: getString("sortDir"),
    page: getNumber("page"),
    pageSize: getNumber("pageSize"),
    all: getBoolean("all"),
  });
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid offer query.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  const { all, ...query } = parsed.data;
  const mode = getString("mode") === "demo" ? "demo" : undefined;
  const allOffers = await getOfferRepository(mode).getAllActiveOffers();
  const availableOptions = extractFilterOptions(allOffers);
  // The client applies filters that depend on analysis, screening, and queue state.
  const filtered = filterOffers(allOffers, {
    ...query,
    onlyAnalyzed: false,
    queueFilter: "all",
    decisionFilter: "all",
  });
  // The client supplies mode-specific scores when sorting by match or screening.
  const sorted = sortOffers(filtered, query.sortBy, query.sortDir);
  const allFilteredKeys = filtered.map(getOfferKey);
  const { page, pageSize } = query;
  const result = all
    ? { items: sorted, totalCount: sorted.length, page, pageSize }
    : paginateOffers(sorted, page, pageSize);

  return NextResponse.json({ ...result, allFilteredKeys, availableOptions });
}
