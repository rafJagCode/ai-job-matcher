import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import type { ComponentProps } from "react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import { OffersTable } from "@/features/offers/components/offers-table";
import { getOfferKey } from "@/features/offers/filtering";
import type { UnifiedOffer } from "@/features/offers/types";

type Props = ComponentProps<typeof OffersTable>;

const frontendOffer: UnifiedOffer = {
  externalId: "frontend-engineer",
  source: "justjoin",
  url: "https://example.com/offers/frontend-engineer",
  title: "Frontend Engineer",
  company: "Example Studio",
  companyLogoUrl: null,
  description: "Build accessible web applications.",
  locations: ["Warsaw"],
  workMode: "remote",
  categories: ["Frontend"],
  experienceLevels: ["mid"],
  employmentTypes: ["B2B"],
  salaries: [],
  salaryMonthlyMin: null,
  salaryMonthlyMax: null,
  salaryCurrency: null,
  skills: [{ name: "React", requirement: "required", level: null }],
  languages: [],
  benefits: [],
  isActive: true,
  publishedAt: null,
  expiresAt: null,
  updatedAt: null,
  scrapedAt: "2026-01-01T00:00:00Z",
};

const backendOffer: UnifiedOffer = {
  ...frontendOffer,
  externalId: "backend-engineer",
  url: "https://example.com/offers/backend-engineer",
  title: "Backend Engineer",
  company: "Northwind Labs",
};

const frontendAnalysis: OfferAnalysis = {
  offerKey: "justjoin:frontend-engineer",
  result: {
    matchScore: 82,
    reasoning: "The candidate has relevant React experience.",
    strengths: ["React"],
    gaps: [],
    uncertainties: [],
  },
  mode: "demo",
  modelId: "demo-model",
  cached: false,
  analyzedAt: "2026-01-02T00:00:00Z",
};

const frontendDecision: OfferDecision = {
  offerKey: "justjoin:frontend-engineer",
  decision: "pass",
  probability: 0.86,
  mode: "demo",
  modelId: "demo-model",
  decisionPrompt: "Assess the candidate's fit.",
  cached: false,
  decidedAt: "2026-01-02T00:00:00Z",
};

const backendDecision: OfferDecision = {
  ...frontendDecision,
  offerKey: "justjoin:backend-engineer",
  decision: "reject",
  probability: 0.24,
};

function renderTable(overrides: Partial<Props> = {}) {
  const onParentKeyDown = vi.fn();
  render(
    <div onKeyDown={onParentKeyDown}>
      <OffersTable
        offers={[frontendOffer, backendOffer]}
        analysesByKey={{ [frontendAnalysis.offerKey]: frontendAnalysis }}
        queuedKeys={new Set()}
        queueItems={{}}
        page={1}
        pageSize={20}
        totalCount={2}
        sortBy="publishedAt"
        sortDir="desc"
        onToggleQueue={vi.fn()}
        onSelectOffer={vi.fn()}
        onPageChange={vi.fn()}
        onSortChange={vi.fn()}
        {...overrides}
      />
    </div>,
  );
  return { onParentKeyDown };
}

function desktopTable() {
  return within(screen.getByRole("table", { name: "Job offers" }));
}

afterEach(cleanup);

describe("OffersTable", () => {
  it.each(["idle", "queued"] as const)(
    "keeps the match score and Added button without a Queued label for %s offers",
    (status) => {
      const offerKey = getOfferKey(frontendOffer);
      renderTable({
        queuedKeys: new Set([offerKey]),
        queueItems: { [offerKey]: { offerKey, status, error: null } },
      });

      const row = within(
        desktopTable().getByRole("row", { name: /Frontend Engineer/ }),
      );
      expect(row.getByRole("cell", { name: "82 / 100" })).toBeVisible();
      expect(row.getByRole("button", { name: /^Added / })).toBeVisible();
      expect(
        screen.queryByText("Queued", { exact: true }),
      ).not.toBeInTheDocument();
    },
  );

  it.each([
    { status: "running", label: "Analyzing" },
    { status: "error", label: "Analysis failed" },
  ] as const)("shows $label for $status offers", ({ status, label }) => {
    const offerKey = getOfferKey(frontendOffer);
    renderTable({
      queuedKeys: new Set([offerKey]),
      queueItems: { [offerKey]: { offerKey, status, error: null } },
    });

    expect(desktopTable().getByText(label, { exact: true })).toBeVisible();
  });

  it("renders titles, companies, and match scores in the corresponding rows", () => {
    renderTable();

    const table = desktopTable();
    const frontendRow = within(
      table.getByRole("row", { name: /Frontend Engineer/ }),
    );
    const backendRow = within(
      table.getByRole("row", { name: /Backend Engineer/ }),
    );

    expect(
      frontendRow.getByRole("button", {
        name: /^Frontend Engineer/,
      }),
    ).toBeInTheDocument();
    expect(frontendRow.getByText("Example Studio")).toBeInTheDocument();
    expect(
      frontendRow.getByRole("cell", { name: "82 / 100" }),
    ).toBeInTheDocument();
    expect(
      backendRow.getByRole("button", {
        name: /^Backend Engineer/,
      }),
    ).toBeInTheDocument();
    expect(backendRow.getByText("Northwind Labs")).toBeInTheDocument();
    expect(
      backendRow.getByRole("cell", { name: "Not analyzed" }),
    ).toBeInTheDocument();
    expect(
      backendRow.getByRole("cell", { name: "Not screened" }),
    ).toHaveTextContent("—");
  });

  it("puts screening decisions in a dedicated column before match score and shows them in mobile cards", () => {
    renderTable({
      decisionsByKey: {
        [frontendDecision.offerKey]: frontendDecision,
        [backendDecision.offerKey]: backendDecision,
      },
    });

    const table = desktopTable();
    const headers = table.getAllByRole("columnheader");
    const screeningIndex = headers.indexOf(
      table.getByRole("columnheader", { name: "Screening" }),
    );
    expect(headers[screeningIndex + 1]).toHaveAccessibleName(/match score/i);
    const frontendRow = within(
      table.getByRole("row", { name: /Frontend Engineer/ }),
    );
    const backendRow = within(
      table.getByRole("row", { name: /Backend Engineer/ }),
    );
    const frontendCells = frontendRow.getAllByRole("cell");
    const backendCells = backendRow.getAllByRole("cell");
    expect(frontendCells[screeningIndex]).toHaveAccessibleName("Pass · 86%");
    expect(frontendCells[screeningIndex + 1]).toHaveAccessibleName("82 / 100");
    expect(backendCells[screeningIndex]).toHaveAccessibleName("Reject · 24%");
    expect(backendCells[screeningIndex + 1]).toHaveAccessibleName(
      "Not analyzed",
    );
    expect(
      backendRow.getByRole("button", {
        name: "Add Backend Engineer at Northwind Labs to analysis queue",
      }),
    ).toBeEnabled();

    const mobileOffers = within(
      screen.getByRole("list", { name: "Job offers" }),
    );
    expect(mobileOffers.getByText("Pass · 86%")).toBeInTheDocument();
    expect(mobileOffers.getByText("Reject · 24%")).toBeInTheDocument();
  });

  it("shows loading skeletons while offers load", () => {
    renderTable({ isLoading: true });

    const status = screen.getByRole("status");
    expect(status).toHaveTextContent("Loading job offers");
    expect(status.querySelector('[data-slot="skeleton"]')).toBeInTheDocument();
    expect(
      screen.queryByRole("table", { name: "Job offers" }),
    ).not.toBeInTheDocument();
  });

  it("shows the empty state and clears filters on request", async () => {
    const user = userEvent.setup();
    const onResetFilters = vi.fn();
    renderTable({ offers: [], totalCount: 0, onResetFilters });

    expect(
      screen.getByRole("heading", { name: "No job offers" }),
    ).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));

    expect(onResetFilters).toHaveBeenCalledTimes(1);
  });

  it("shows the load error and retries on request", async () => {
    const user = userEvent.setup();
    const onRetry = vi.fn();
    renderTable({ error: "The offers service is unavailable.", onRetry });

    const alert = screen.getByRole("alert");
    expect(
      within(alert).getByRole("heading", { name: "Could not load offers" }),
    ).toBeInTheDocument();
    expect(alert).toHaveTextContent("The offers service is unavailable.");
    await user.click(screen.getByRole("button", { name: "Try again" }));

    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  describe.each(["table", "list"])("queue actions in the offers %s", (role) => {
    it.each([
      { label: "Add", queued: false },
      { label: "Added", queued: true },
    ])(
      "toggles $label by click, Enter, and Space without opening the offer",
      async ({ label, queued }) => {
        const user = userEvent.setup();
        const onToggleQueue = vi.fn();
        const onSelectOffer = vi.fn();
        const offerKey = "justjoin:frontend-engineer";
        const { onParentKeyDown } = renderTable({
          queuedKeys: new Set(queued ? [offerKey] : []),
          onToggleQueue,
          onSelectOffer,
        });

        const offers = within(screen.getByRole(role, { name: "Job offers" }));
        expect(offers.queryByRole("checkbox")).not.toBeInTheDocument();
        const button = offers.getByRole("button", {
          name: `${label} Frontend Engineer at Example Studio to analysis queue`,
          pressed: queued,
        });
        expect(button).toHaveTextContent(label);

        await user.click(button);
        expect(onToggleQueue).toHaveBeenCalledExactlyOnceWith(offerKey);

        button.focus();
        for (const key of ["{Enter}", "[Space]"]) {
          onToggleQueue.mockClear();
          await user.keyboard(key);
          expect(onToggleQueue).toHaveBeenCalledExactlyOnceWith(offerKey);
        }
        expect(onParentKeyDown).not.toHaveBeenCalled();
        expect(onSelectOffer).not.toHaveBeenCalled();
      },
    );
  });

  it("selects the offer and focuses its title button when a desktop row is clicked", async () => {
    const user = userEvent.setup();
    const onSelectOffer = vi.fn();
    renderTable({ onSelectOffer });
    const row = desktopTable().getByRole("row", { name: /Backend Engineer/ });

    await user.click(row);

    expect(onSelectOffer).toHaveBeenCalledExactlyOnceWith(backendOffer);
    expect(
      within(row).getByRole("button", {
        name: /^Backend Engineer/,
      }),
    ).toHaveFocus();
  });
});
