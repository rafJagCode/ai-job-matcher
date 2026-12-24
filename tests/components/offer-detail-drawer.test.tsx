import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { toast } from "sonner";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { OfferAnalysis } from "@/features/analysis/types";
import { OfferDetailDrawer } from "@/features/offers/components/offer-detail-drawer";
import type { StoredOffer, UnifiedOffer } from "@/features/offers/types";

const offer: UnifiedOffer = {
  externalId: "frontend-engineer",
  source: "justjoin",
  title: "Frontend Engineer",
  company: "Example Studio",
  companyLogoUrl: null,
  url: "https://example.com/offers/frontend-engineer",
  description: "",
  workMode: "remote",
  locations: ["Warsaw"],
  categories: [],
  experienceLevels: ["mid"],
  employmentTypes: ["B2B"],
  salaries: [],
  salaryMonthlyMin: 15000,
  salaryMonthlyMax: 20000,
  salaryCurrency: "PLN",
  skills: [
    { name: "React", requirement: "required", level: "Advanced" },
    { name: "TypeScript", requirement: "nice_to_have", level: null },
    { name: "CSS", requirement: "unknown", level: null },
  ],
  languages: [{ name: "English", level: "B2" }],
  benefits: ["Flexible hours", "Learning budget"],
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

function renderDrawer(
  result: OfferAnalysis | null,
  selectedOffer: StoredOffer = offer,
) {
  render(
    <OfferDetailDrawer
      offer={selectedOffer}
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
  it("disables both analysis buttons and shows progress while analyzing", async () => {
    const user = userEvent.setup();
    const onAnalyzeOffer = vi.fn();
    render(
      <OfferDetailDrawer
        offer={offer}
        analysis={null}
        isAnalyzing
        isQueued={false}
        open
        onOpenChange={vi.fn()}
        onToggleQueue={vi.fn()}
        onAnalyzeOffer={onAnalyzeOffer}
      />,
    );

    expect(screen.getByText("Analyzing", { exact: true })).toBeVisible();
    expect(screen.queryByText(/Not analyzed/)).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "Evaluating offer fit against your profile...",
    );
    const buttons = screen.getAllByRole("button", { name: "Analyzing..." });
    expect(buttons).toHaveLength(2);
    for (const button of buttons) {
      expect(button).toBeDisabled();
      expect(button.querySelector("svg")).toHaveClass("animate-spin");
      await user.click(button);
    }
    expect(onAnalyzeOffer).not.toHaveBeenCalled();
  });

  it("copies the full cleaned description and offer details", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const successToast = vi.spyOn(toast, "success");
    const responsibilities =
      "Review code, document decisions, and test UI changes. "
        .repeat(25)
        .trimEnd();
    const finalParagraph =
      "Include an accessibility example in your application.";
    renderDrawer(analysis, {
      ...offer,
      description: [
        "<p>Build <strong>accessible</strong> web apps &amp; components.</p>",
        `<p>${responsibilities}</p>`,
        `<p>${finalParagraph}</p>`,
      ].join("\n"),
    });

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
        "Required skills: React (Advanced)",
        "Nice-to-have / other skills: TypeScript, CSS",
        "Languages: English (B2)",
        "Benefits: Flexible hours, Learning budget",
        `URL: ${offer.url}`,
        "",
        "Job description:",
        "Build accessible web apps & components.",
        "",
        responsibilities,
        "",
        finalParagraph,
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

  it("copies the database ID and confirms the copy", async () => {
    const user = userEvent.setup();
    const writeText = vi.spyOn(navigator.clipboard, "writeText");
    const successToast = vi.spyOn(toast, "success");
    renderDrawer(null, { ...offer, dbId: 42 });

    await user.click(screen.getByRole("button", { name: "Copy ID" }));

    expect(writeText).toHaveBeenCalledExactlyOnceWith("42");
    expect(screen.getByRole("button", { name: "Copied ID" })).toBeVisible();
    expect(successToast).toHaveBeenCalledExactlyOnceWith(
      "Offer ID copied to clipboard",
    );
  });

  it.each([offer, { ...offer, dbId: null }])(
    "hides Copy ID when the offer has no database ID",
    (selectedOffer) => {
      renderDrawer(null, selectedOffer);

      expect(
        screen.queryByRole("button", { name: "Copy ID" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("button", { name: "Copy details" }),
      ).toBeVisible();
    },
  );
});
