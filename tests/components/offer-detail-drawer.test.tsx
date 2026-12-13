import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OfferAnalysis } from "@/features/analysis/types";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import type { UnifiedOffer } from "@/features/offers/types";

const offer: UnifiedOffer = {
  externalId: "frontend-engineer",
  source: "justjoin",
  title: "Frontend Engineer",
  company: "Example Studio",
  companyLogoUrl: null,
  url: "https://example.com/offers/frontend-engineer",
  description:
    "<p>Build <strong>accessible</strong> web apps &amp; components.</p>",
  workMode: "remote",
  locations: ["Warsaw"],
  categories: [],
  experienceLevels: ["mid"],
  employmentTypes: ["B2B"],
  salaries: [],
  salaryMonthlyMin: 15000,
  salaryMonthlyMax: 20000,
  salaryCurrency: "PLN",
  skills: [{ name: "React", requirement: "required", level: null }],
  languages: [],
  benefits: [],
  isActive: true,
  publishedAt: null,
  expiresAt: null,
  updatedAt: null,
  scrapedAt: "2026-01-01T00:00:00Z",
};

const analysis: OfferAnalysis = {
  offerKey: "justjoin:frontend-engineer",
  mode: "demo",
  modelId: "demo-model",
  cached: false,
  analyzedAt: "2026-01-02T00:00:00Z",
  result: {
    matchScore: 82,
    reasoning: "Relevant React experience.",
    strengths: ["React"],
    gaps: [],
    uncertainties: [],
  },
};

function renderDrawer(result: OfferAnalysis | null) {
  render(
    <OfferDetailDrawer
      offer={offer}
      analysis={result}
      isQueued={false}
      open
      onOpenChange={vi.fn()}
      onToggleQueue={vi.fn()}
    />,
  );
}

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe("OfferDetailDrawer", () => {
  it("copies plain-text offer details and analysis", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const successToast = vi.spyOn(toast, "success");
    renderDrawer(analysis);

    await user.click(screen.getByRole("button", { name: "Copy details" }));

    expect(writeText).toHaveBeenCalledExactlyOnceWith(
      [
        "Title: Frontend Engineer",
        "Company: Example Studio",
        "Source: Just Join IT",
        "Work mode: Remote",
        "Locations: Warsaw",
        "Experience levels: mid",
        "Contract types: B2B",
        "Salary: 15,000–20,000 PLN per month",
        "Tech skills: React",
        `URL: ${offer.url}`,
        "",
        "Match Score: 82 / 100",
        "Reasoning: Relevant React experience.",
        "",
        "Job description: Build accessible web apps & components.",
      ].join("\n"),
    );
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Offer details copied.",
    );
  });

  it("reports a clipboard write failure", async () => {
    const user = userEvent.setup();
    vi.spyOn(navigator.clipboard, "writeText").mockRejectedValueOnce(
      new DOMException("Clipboard access denied", "NotAllowedError"),
    );
    const errorToast = vi.spyOn(toast, "error");
    renderDrawer(null);

    await user.click(screen.getByRole("button", { name: "Copy details" }));

    expect(errorToast).toHaveBeenCalledExactlyOnceWith(
      "Could not copy offer details.",
    );
  });
});
