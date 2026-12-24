import { describe, expect, it } from "vitest";
import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import {
  extractFilterOptions,
  filterOffers,
  getOfferKey,
  paginateOffers,
  sortOffers,
  type OfferFilterContext,
} from "@/features/offers/filtering";
import type {
  OfferFilters,
  SortDirection,
  StoredOffer,
  UnifiedOffer,
  UnifiedSkill,
} from "@/features/offers/types";

function makeOffer(
  externalId: string,
  overrides: Partial<StoredOffer> = {},
): StoredOffer {
  return {
    externalId,
    source: "justjoin",
    url: `https://example.com/offers/${externalId}`,
    title: "Software Developer",
    company: "Example Studio",
    companyLogoUrl: null,
    description: "",
    locations: [],
    workMode: "remote",
    categories: [],
    experienceLevels: [],
    employmentTypes: [],
    salaries: [],
    salaryMonthlyMin: null,
    salaryMonthlyMax: null,
    salaryCurrency: null,
    skills: [],
    languages: [],
    benefits: [],
    isActive: true,
    publishedAt: null,
    expiresAt: null,
    updatedAt: null,
    scrapedAt: "2026-01-01T00:00:00Z",
    ...overrides,
  };
}

function makeFilters(overrides: Partial<OfferFilters>): OfferFilters {
  return {
    search: "",
    sources: [],
    workModes: [],
    experienceLevels: [],
    employmentTypes: [],
    locations: [],
    skills: [],
    salaryMin: null,
    salaryMax: null,
    onlyWithSalary: false,
    onlyAnalyzed: false,
    queueFilter: "all",
    decisionFilter: "all",
    ...overrides,
  };
}

function makeSkill(name: string): UnifiedSkill {
  return { name, requirement: "required", level: null };
}

function makeAnalysis(offerKey: string, matchScore: number): OfferAnalysis {
  return {
    offerKey,
    result: {
      matchScore,
      reasoning: "The candidate meets some of the role requirements.",
      strengths: [],
      gaps: [],
      uncertainties: [],
    },
    mode: "demo",
    modelId: "demo-model",
    cached: false,
    analyzedAt: "2026-01-01T00:00:00Z",
  };
}

function makeDecision(
  offer: UnifiedOffer,
  decision: OfferDecision["decision"],
): OfferDecision {
  return {
    offerKey: getOfferKey(offer),
    decision,
    probability: decision === "pass" ? 0.8 : 0.2,
    mode: "demo",
    modelId: "demo-model",
    decisionPrompt: "Assess the candidate's fit.",
    cached: false,
    decidedAt: "2026-01-01T00:00:00Z",
  };
}

describe("getOfferKey", () => {
  it("joins the source and external ID with a colon", () => {
    const offer = makeOffer("job-42", { source: "solidjobs" });

    expect(getOfferKey(offer)).toBe("solidjobs:job-42");
  });
});

describe("extractFilterOptions", () => {
  it("deduplicates and sorts locations and skill names", () => {
    const offers = [
      makeOffer("frontend", {
        locations: ["Warsaw", "Krakow"],
        skills: [makeSkill("TypeScript"), makeSkill("React")],
      }),
      makeOffer("backend", {
        locations: ["Gdansk", "Warsaw"],
        skills: [makeSkill("Node.js"), makeSkill("TypeScript")],
      }),
    ];

    expect(extractFilterOptions(offers)).toEqual({
      locations: ["Gdansk", "Krakow", "Warsaw"],
      skills: ["Node.js", "React", "TypeScript"],
    });
  });
});

describe("filterOffers", () => {
  it.each([
    ["title", " dAtA ", makeOffer("data", { title: "Senior Data Engineer" })],
    ["company", "tHwi", makeOffer("northwind", { company: "Northwind Labs" })],
    [
      "skills",
      "sCrIpT",
      makeOffer("ts", { skills: [makeSkill("TypeScript")] }),
    ],
  ] as const)(
    "matches a case-insensitive substring in %s",
    (_, search, match) => {
      const offers = [makeOffer("unrelated"), match];

      expect(filterOffers(offers, makeFilters({ search }))).toEqual([match]);
    },
  );

  it("matches an exact numeric database ID alongside text matches", () => {
    const idMatch = makeOffer("id-match", { dbId: 42 });
    const titleMatch = makeOffer("title-match", {
      title: "Project 42 Engineer",
    });
    const companyMatch = makeOffer("company-match", { company: "Studio 42" });
    const skillMatch = makeOffer("skill-match", {
      skills: [makeSkill("Tool42")],
    });
    const partialId = makeOffer("partial-id", { dbId: 142 });
    const offers = [idMatch, partialId, titleMatch, companyMatch, skillMatch];

    expect(filterOffers(offers, makeFilters({ search: " 42 " }))).toEqual([
      idMatch,
      titleMatch,
      companyMatch,
      skillMatch,
    ]);
    expect(filterOffers(offers, makeFilters({ search: "042" }))).toEqual([]);
  });

  it("matches any selection within each multi-select filter and requires all active filters", () => {
    const remote = makeOffer("remote", {
      source: "justjoin",
      workMode: "remote",
      experienceLevels: ["mid"],
      employmentTypes: ["B2B"],
      locations: ["Warsaw"],
      skills: [makeSkill("TypeScript")],
    });
    const hybrid = makeOffer("hybrid", {
      source: "solidjobs",
      workMode: "hybrid",
      experienceLevels: ["senior"],
      employmentTypes: ["EMPLOYMENT"],
      locations: ["Krakow"],
      skills: [makeSkill("React")],
    });
    const offers: UnifiedOffer[] = [
      { ...remote, externalId: "other-source", source: "theprotocol" },
      remote,
      { ...remote, externalId: "onsite", workMode: "onsite" },
      { ...remote, externalId: "junior", experienceLevels: ["junior"] },
      hybrid,
      { ...remote, externalId: "mandate", employmentTypes: ["MANDATE"] },
      { ...remote, externalId: "gdansk", locations: ["Gdansk"] },
      { ...remote, externalId: "python", skills: [makeSkill("Python")] },
    ];

    const filters = makeFilters({
      sources: ["justjoin", "solidjobs"],
      workModes: ["remote", "hybrid"],
      experienceLevels: ["mid", "senior"],
      employmentTypes: ["B2B", "EMPLOYMENT"],
      locations: ["Warsaw", "Krakow"],
      skills: ["TypeScript", "React"],
    });

    expect(filterOffers(offers, filters)).toEqual([remote, hybrid]);
  });

  it.each([
    { onlyWithSalary: false, expectedIds: ["unknown", "at-minimum"] },
    { onlyWithSalary: true, expectedIds: ["at-minimum"] },
  ])(
    "applies the requested salary minimum with onlyWithSalary=$onlyWithSalary",
    ({ onlyWithSalary, expectedIds }) => {
      const offers = [
        makeOffer("unknown"),
        makeOffer("below-minimum", {
          salaryMonthlyMin: 8_000,
          salaryMonthlyMax: 9_000,
          salaryCurrency: "PLN",
        }),
        makeOffer("at-minimum", {
          salaryMonthlyMin: 9_000,
          salaryMonthlyMax: 10_000,
          salaryCurrency: "PLN",
        }),
      ];
      const filters = makeFilters({ salaryMin: 10_000, onlyWithSalary });

      expect(
        filterOffers(offers, filters).map((offer) => offer.externalId),
      ).toEqual(expectedIds);
    },
  );

  it("uses the composite key to filter analyzed offers", () => {
    const match = makeOffer("shared-id", { source: "solidjobs" });
    const offers = [makeOffer("shared-id"), match, makeOffer("queued")];
    const context: OfferFilterContext = {
      analysesByKey: {
        "solidjobs:shared-id": makeAnalysis("solidjobs:shared-id", 0),
      },
      queuedKeys: new Set(["justjoin:queued"]),
    };

    expect(
      filterOffers(offers, makeFilters({ onlyAnalyzed: true }), context),
    ).toEqual([match]);
  });

  describe("decision screening", () => {
    const passed = makeOffer("shared-id");
    const rejected = makeOffer("shared-id", { source: "solidjobs" });
    const unscreened = makeOffer("shared-id", { source: "theprotocol" });
    const offers = [passed, rejected, unscreened];
    const context: OfferFilterContext = {
      decisionsByKey: {
        [getOfferKey(passed)]: makeDecision(passed, "pass"),
        [getOfferKey(rejected)]: makeDecision(rejected, "reject"),
      },
    };

    it.each([
      ["all", offers],
      ["passed", [passed]],
      ["rejected", [rejected]],
      ["unscreened", [unscreened]],
    ] as const)(
      "uses composite keys for decisionFilter=%s",
      (decisionFilter, expected) => {
        expect(
          filterOffers(offers, makeFilters({ decisionFilter }), context),
        ).toEqual(expected);
      },
    );

    it("treats offers as unscreened when decisions are unavailable", () => {
      expect(
        filterOffers(offers, makeFilters({ decisionFilter: "unscreened" })),
      ).toEqual(offers);
    });
  });

  describe("queue membership", () => {
    const queued = makeOffer("shared-id", { source: "theprotocol" });
    const other = makeOffer("shared-id");
    const offers = [other, queued];
    const context: OfferFilterContext = {
      queuedKeys: new Set(["theprotocol:shared-id"]),
    };

    it.each([
      ["all", offers],
      ["added", [queued]],
      ["not_added", [other]],
    ] as const)(
      "uses composite keys for queueFilter=%s",
      (queueFilter, expected) => {
        expect(
          filterOffers(offers, makeFilters({ queueFilter }), context),
        ).toEqual(expected);
      },
    );

    it("treats a missing queue as empty", () => {
      expect(
        filterOffers(offers, makeFilters({ queueFilter: "added" })),
      ).toEqual([]);
      expect(
        filterOffers(offers, makeFilters({ queueFilter: "not_added" })),
      ).toEqual(offers);
    });
  });
});

describe("sortOffers", () => {
  const sortCases: { direction: SortDirection; expected: string[] }[] = [
    { direction: "asc", expected: ["lower", "higher", "unknown"] },
    { direction: "desc", expected: ["higher", "lower", "unknown"] },
  ];

  it.each(sortCases)(
    "sorts salary $direction with missing salary last",
    ({ direction, expected }) => {
      const offers = [
        makeOffer("unknown"),
        makeOffer("higher", {
          salaryMonthlyMin: 8_000,
          salaryMonthlyMax: 16_000,
          salaryCurrency: "PLN",
        }),
        makeOffer("lower", {
          salaryMonthlyMin: 12_000,
          salaryCurrency: "PLN",
        }),
      ];

      expect(
        sortOffers(offers, "salary", direction).map(
          (offer) => offer.externalId,
        ),
      ).toEqual(expected);
    },
  );

  it.each(sortCases)(
    "sorts publication date $direction with null dates last",
    ({ direction, expected }) => {
      const offers = [
        makeOffer("higher", { publishedAt: "2026-02-01T00:00:00Z" }),
        makeOffer("unknown", { publishedAt: null }),
        makeOffer("lower", { publishedAt: "2026-01-10T00:00:00Z" }),
      ];

      expect(
        sortOffers(offers, "publishedAt", direction).map(
          (offer) => offer.externalId,
        ),
      ).toEqual(expected);
    },
  );

  it.each(sortCases)(
    "sorts match score $direction with unanalyzed offers last",
    ({ direction, expected }) => {
      const offers = [
        makeOffer("unknown"),
        makeOffer("higher"),
        makeOffer("lower"),
      ];
      const analysesByKey = {
        "solidjobs:unknown": makeAnalysis("solidjobs:unknown", 100),
        "justjoin:higher": makeAnalysis("justjoin:higher", 82),
        "justjoin:lower": makeAnalysis("justjoin:lower", 0),
      };

      expect(
        sortOffers(offers, "matchScore", direction, analysesByKey).map(
          (offer) => offer.externalId,
        ),
      ).toEqual(expected);
    },
  );

  it.each(sortCases)(
    "sorts screening score $direction with unscreened offers last",
    ({ direction, expected }) => {
      const unknown = makeOffer("unknown");
      const higher = makeOffer("higher");
      const lower = makeOffer("lower");
      const decisionsByKey = {
        "solidjobs:unknown": makeDecision(
          makeOffer("unknown", { source: "solidjobs" }),
          "pass",
        ),
        [getOfferKey(higher)]: makeDecision(higher, "pass"),
        [getOfferKey(lower)]: {
          ...makeDecision(lower, "reject"),
          probability: 0,
        },
      };

      expect(
        sortOffers(
          [unknown, higher, lower],
          "screeningScore",
          direction,
          undefined,
          decisionsByKey,
        ).map((offer) => offer.externalId),
      ).toEqual(expected);
    },
  );
});

describe("paginateOffers", () => {
  it("returns the exact one-based page slice and the full count", () => {
    const first = makeOffer("first");
    const second = makeOffer("second");
    const third = makeOffer("third");
    const fourth = makeOffer("fourth");
    const fifth = makeOffer("fifth");

    expect(paginateOffers([first, second, third, fourth, fifth], 2, 2)).toEqual(
      {
        items: [third, fourth],
        totalCount: 5,
        page: 2,
        pageSize: 2,
      },
    );
  });
});
