"use client";

import {
  ArrowUpRight,
  Check,
  Copy,
  ListPlus,
  Loader2,
  Sparkles,
} from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { type ReactNode, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetHeader,
  SheetTitle,
} from "@/components/ui/sheet";
import { AnalysisRunDetails } from "@/features/analysis/components/analysis-run-details";
import { MatchScoreBadge } from "@/features/analysis/components/match-score-badge";
import type { OfferAnalysis, OfferDecision } from "@/features/analysis/types";
import { cn } from "@/lib/utils";
import type {
  EmploymentType,
  OfferKey,
  StoredOffer,
  UnifiedOffer,
} from "../types";
import { CompanyAvatar } from "./company-avatar";
import { OfferDecisionBadge } from "./offer-decision-badge";
import {
  formatSalaryAmount,
  getOfferKey,
  salaryPeriods,
  sourceNames,
  workModeLabels,
} from "./offer-display";

type OfferDetailDrawerProps = {
  offer: StoredOffer | null;
  analysis: OfferAnalysis | null;
  isAnalyzing?: boolean;
  decision?: OfferDecision | null;
  isQueued: boolean;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onToggleQueue: (offerKey: OfferKey) => void;
  onAnalyzeOffer?: (offer: UnifiedOffer) => void;
};

const contractLabels: Record<EmploymentType, string> = {
  B2B: "B2B",
  EMPLOYMENT: "Employment contract",
  MANDATE: "Mandate contract",
  SPECIFIC_TASK: "Specific-task contract",
  INTERNSHIP: "Internship",
  OTHER: "Other",
};

const skillGroups = [
  { requirement: "required", label: "Required", variant: "secondary" },
  { requirement: "nice_to_have", label: "Nice to have", variant: "outline" },
  {
    requirement: "unknown",
    label: "Requirement unspecified",
    variant: "ghost",
  },
] as const;

const badgeClass =
  "h-auto max-w-full rounded-sm py-0.5 text-left text-xs font-normal wrap-anywhere whitespace-normal";
const publishedDate = new Intl.DateTimeFormat("en", {
  dateStyle: "medium",
  timeZone: "UTC",
});
const notSpecified = "Not specified";

function MetadataRow({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <div className="grid grid-cols-[minmax(5rem,1fr)_minmax(0,2fr)] gap-3 py-2">
      <dt className="text-muted-foreground">{label}</dt>
      <dd className="text-right font-medium wrap-anywhere">{children}</dd>
    </div>
  );
}

function formatOfferSalaries(offer: UnifiedOffer) {
  if (!offer.salaries.some(({ min, max }) => min !== null || max !== null)) {
    const amount = formatSalaryAmount(
      offer.salaryMonthlyMin,
      offer.salaryMonthlyMax,
    );
    const label =
      amount === null
        ? notSpecified
        : [amount, offer.salaryCurrency, salaryPeriods.MONTH]
            .filter(Boolean)
            .join(" ");

    return [{ label, details: "" }];
  }

  return offer.salaries.map((salary) => {
    const amount = formatSalaryAmount(salary.min, salary.max);
    const label =
      amount === null
        ? notSpecified
        : `${amount} ${salary.currency} ${salaryPeriods[salary.period]}`;
    const details = [
      salary.employmentType && contractLabels[salary.employmentType],
      salary.taxType !== "UNKNOWN" && salary.taxType.toLowerCase(),
    ]
      .filter(Boolean)
      .join(" · ");

    return { label, details };
  });
}

function OfferSalaries({ offer }: { offer: UnifiedOffer }) {
  const salaries = formatOfferSalaries(offer);

  return (
    <ul className="space-y-1.5">
      {salaries.map(({ label, details }, index) => (
        <li key={index}>
          <span className="tabular-nums">{label}</span>
          {details && (
            <span className="block text-xs font-normal text-muted-foreground">
              {details}
            </span>
          )}
        </li>
      ))}
    </ul>
  );
}

function OfferMetadata({ offer }: { offer: UnifiedOffer }) {
  return (
    <dl className="divide-y border-b">
      <MetadataRow label="Work mode">
        {workModeLabels[offer.workMode]}
      </MetadataRow>
      <MetadataRow label="Location">
        {offer.locations.join(", ") || notSpecified}
      </MetadataRow>
      <MetadataRow label="Salary">
        <OfferSalaries offer={offer} />
      </MetadataRow>
      <MetadataRow label="Contract">
        {offer.employmentTypes.map((type) => contractLabels[type]).join(", ") ||
          notSpecified}
      </MetadataRow>
      <MetadataRow label="Experience">
        {offer.experienceLevels.length ? (
          <span className="capitalize">
            {offer.experienceLevels.join(", ")}
          </span>
        ) : (
          notSpecified
        )}
      </MetadataRow>
      {offer.languages.length > 0 && (
        <MetadataRow label="Languages">
          {offer.languages
            .map(({ name, level }) => (level ? `${name} (${level})` : name))
            .join(", ")}
        </MetadataRow>
      )}
      {offer.publishedAt && (
        <MetadataRow label="Published">
          <time dateTime={offer.publishedAt}>
            {publishedDate.format(new Date(offer.publishedAt))}
          </time>
        </MetadataRow>
      )}
    </dl>
  );
}

function OfferSkills({ skills }: { skills: UnifiedOffer["skills"] }) {
  return (
    <section className="space-y-2.5">
      <h3 className="text-sm font-semibold">Tech skills</h3>
      {skillGroups.map(({ requirement, label, variant }) => {
        const group = skills.filter(
          (skill) => skill.requirement === requirement,
        );
        if (group.length === 0) return null;

        return (
          <div key={requirement} className="space-y-1">
            <p className="text-xs text-muted-foreground">{label}</p>
            <ul className="flex flex-wrap gap-1.5" aria-label={label}>
              {group.map(({ name, level }, index) => (
                <li key={`${name}-${index}`} className="max-w-full min-w-0">
                  <Badge
                    variant={variant}
                    className={cn(
                      badgeClass,
                      "font-mono",
                      requirement === "unknown" &&
                        "border-dashed border-border text-muted-foreground",
                    )}
                  >
                    {level ? `${name} · ${level}` : name}
                  </Badge>
                </li>
              ))}
            </ul>
          </div>
        );
      })}
    </section>
  );
}

function AssessmentList({
  title,
  entries,
  empty,
}: {
  title: string;
  entries: string[];
  empty: string;
}) {
  return (
    <div className="space-y-1">
      <h4 className="font-semibold">{title}</h4>
      {entries.length === 0 ? (
        <p className="text-muted-foreground">{empty}</p>
      ) : (
        <ul className="list-disc space-y-0.5 pl-5 text-muted-foreground">
          {entries.map((entry, index) => (
            <li key={index}>{entry}</li>
          ))}
        </ul>
      )}
    </div>
  );
}

function MatchAssessment({
  analysis,
  isAnalyzing,
  promptAction,
}: {
  analysis: OfferAnalysis | null;
  isAnalyzing: boolean;
  promptAction: ReactNode;
}) {
  return (
    <section className="space-y-3.5 rounded-lg border bg-card p-4 leading-relaxed wrap-anywhere text-card-foreground">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h3 className="text-base font-semibold tracking-tight">
          Match assessment
        </h3>
        <MatchScoreBadge
          score={analysis?.result.matchScore ?? null}
          status={isAnalyzing ? "running" : undefined}
          showEmptyScore={!isAnalyzing}
        />
      </div>
      {analysis ? (
        <>
          <details key={analysis.offerKey}>
            <summary className="w-fit cursor-pointer rounded-sm text-sm font-medium text-muted-foreground hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring">
              Run details
            </summary>
            <div className="pt-2">
              <AnalysisRunDetails analysis={analysis} />
            </div>
          </details>
          <div className="space-y-1">
            <h4 className="font-semibold">Reasoning</h4>
            <p className="whitespace-pre-line text-muted-foreground">
              {analysis.result.reasoning}
            </p>
          </div>
          <AssessmentList
            title="Strengths"
            entries={analysis.result.strengths}
            empty="No strengths identified."
          />
          <AssessmentList
            title="Skill gaps"
            entries={analysis.result.gaps}
            empty="No skill gaps identified."
          />
          <AssessmentList
            title="Uncertainties"
            entries={analysis.result.uncertainties}
            empty="No uncertainties noted."
          />
        </>
      ) : (
        <div className="space-y-3">
          <p role="status" className="text-muted-foreground">
            {isAnalyzing
              ? "Evaluating offer fit against your profile..."
              : "Analyze this offer to see how it matches your profile, including relevant strengths and skill gaps."}
          </p>
          {promptAction}
        </div>
      )}
    </section>
  );
}

function descriptionParagraphs(description: string) {
  return description
    .replace(/\r\n?/g, "\n")
    .replace(/<!--[\s\S]*?-->/g, "")
    .replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1\s*>/gi, "")
    .replace(/<br\b[^>]*>/gi, "\n")
    .replace(/<li\b[^>]*>/gi, "\n• ")
    .replace(/<\/(?:p|div|h[1-6]|ol|ul|blockquote|section)\s*>/gi, "\n\n")
    .replace(/<\/?[a-z][\w:-]*(?:\s+[^<>]*?)?\s*\/?>/gi, "")
    .replace(/&nbsp;/gi, " ")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&(?:apos|#39);/gi, "'")
    .replace(/&amp;/gi, "&")
    .replace(/^[\t ]*•[\t ]*\n+[\t ]*/gm, "• ")
    .split(/\n(?:[\t ]*\n)+/)
    .map((paragraph) => paragraph.trim())
    .filter(Boolean);
}

function formatOfferForClipboard(offer: UnifiedOffer) {
  const salaries = formatOfferSalaries(offer).map(({ label, details }) =>
    details ? `${label} (${details})` : label,
  );
  const contracts = offer.employmentTypes.map((type) => contractLabels[type]);
  const requiredSkills: string[] = [];
  const otherSkills: string[] = [];
  for (const { name, level, requirement } of offer.skills) {
    const skills = requirement === "required" ? requiredSkills : otherSkills;
    skills.push(level ? `${name} (${level})` : name);
  }
  const languages = offer.languages.map(({ name, level }) =>
    level ? `${name} (${level})` : name,
  );
  const description = descriptionParagraphs(offer.description).join("\n\n");

  return [
    `Title: ${offer.title}`,
    `Company: ${offer.company}`,
    `Source: ${sourceNames[offer.source]}`,
    `Work mode: ${workModeLabels[offer.workMode]}`,
    `Locations: ${offer.locations.join(", ") || notSpecified}`,
    `Experience levels: ${offer.experienceLevels.join(", ") || notSpecified}`,
    `Contract types: ${contracts.join(", ") || notSpecified}`,
    `Salary: ${salaries.join("; ")}`,
    `Required skills: ${requiredSkills.join(", ") || notSpecified}`,
    `Nice-to-have / other skills: ${otherSkills.join(", ") || notSpecified}`,
    `Languages: ${languages.join(", ") || notSpecified}`,
    `Benefits: ${offer.benefits.join(", ") || notSpecified}`,
    `URL: ${offer.url}`,
    "",
    "Job description:",
    description || notSpecified,
  ].join("\n");
}

function CopyOfferButton(props: { offer: UnifiedOffer } | { dbId: number }) {
  const [copiedAt, setCopiedAt] = useState<number | null>(null);
  const Icon = copiedAt === null ? Copy : Check;
  const isId = "dbId" in props;

  useEffect(() => {
    if (copiedAt === null) return;

    const timeout = window.setTimeout(() => setCopiedAt(null), 2000);
    return () => window.clearTimeout(timeout);
  }, [copiedAt]);

  async function copy() {
    try {
      await navigator.clipboard.writeText(
        isId ? String(props.dbId) : formatOfferForClipboard(props.offer),
      );
      setCopiedAt(Date.now());
      toast.success(
        isId ? "Offer ID copied to clipboard" : "Offer details copied.",
      );
    } catch {
      setCopiedAt(null);
      toast.error(
        isId ? "Could not copy offer ID." : "Could not copy offer details.",
      );
    }
  }

  return (
    <Button
      type="button"
      variant={isId ? "ghost" : "outline"}
      size={isId ? "sm" : "default"}
      onClick={copy}
    >
      <Icon aria-hidden="true" data-icon="inline-start" />
      {isId ? (copiedAt === null ? "Copy ID" : "Copied ID") : "Copy details"}
    </Button>
  );
}

function JobDescription({ description }: { description: string }) {
  const paragraphs = descriptionParagraphs(description);

  return (
    <section className="space-y-2">
      <h3 className="text-base font-semibold tracking-tight">
        Job description
      </h3>
      <div className="space-y-3 leading-relaxed wrap-anywhere whitespace-pre-line text-muted-foreground">
        {paragraphs.length === 0 ? (
          <p>No job description provided.</p>
        ) : (
          paragraphs.map((paragraph, index) => <p key={index}>{paragraph}</p>)
        )}
      </div>
    </section>
  );
}

export function OfferDetailDrawer({
  offer,
  analysis,
  isAnalyzing = false,
  decision,
  isQueued,
  open,
  onOpenChange,
  onToggleQueue,
  onAnalyzeOffer,
}: OfferDetailDrawerProps) {
  const pathname = usePathname();
  const trigger = useRef<HTMLElement | null>(null);
  const QueueIcon = isQueued ? Check : ListPlus;
  const queueButton = offer && (
    <Button
      type="button"
      variant={isQueued ? "secondary" : "outline"}
      aria-pressed={isQueued}
      onClick={() => onToggleQueue(getOfferKey(offer))}
    >
      <QueueIcon aria-hidden="true" data-icon="inline-start" />
      {isQueued ? "In analysis" : "Add to analysis"}
    </Button>
  );
  const analyze = offer && onAnalyzeOffer ? () => onAnalyzeOffer(offer) : null;
  const isAnalysisPending = isAnalyzing && analysis === null;
  const pendingAction = (
    <>
      <Loader2
        aria-hidden="true"
        data-icon="inline-start"
        className="animate-spin motion-reduce:animate-none"
      />
      Analyzing...
    </>
  );

  return (
    <Sheet open={open && offer !== null} onOpenChange={onOpenChange}>
      <SheetContent
        className="data-[side=right]:w-full motion-reduce:animate-none data-[side=right]:sm:max-w-[29rem] data-closed:animate-none"
        onOpenAutoFocus={() => {
          const active = document.activeElement;
          trigger.current = active instanceof HTMLElement ? active : null;
        }}
        onCloseAutoFocus={(event) => {
          event.preventDefault();
          trigger.current?.focus({ preventScroll: true });
        }}
      >
        {offer && (
          <div className="min-h-0 flex-1 space-y-5 overflow-y-auto overscroll-contain px-5 pt-6 pb-8 sm:px-6">
            <SheetHeader className="gap-2.5 p-0">
              <p className="pr-10 font-mono text-[0.6875rem] font-semibold tracking-widest text-muted-foreground uppercase">
                Offer details
              </p>
              <CompanyAvatar
                company={offer.company}
                url={offer.companyLogoUrl}
              />
              <div className="space-y-1">
                <SheetTitle className="text-2xl leading-tight font-semibold tracking-tight wrap-anywhere">
                  {offer.title}
                </SheetTitle>
                <SheetDescription className="wrap-anywhere">
                  {offer.company} · {sourceNames[offer.source]}
                </SheetDescription>
              </div>
              {decision && (
                <div>
                  <OfferDecisionBadge decision={decision} showLabel />
                </div>
              )}
            </SheetHeader>

            <div className="flex flex-wrap items-center gap-2">
              {queueButton}
              {isQueued && pathname !== "/analysis" && (
                <Link
                  href="/analysis"
                  className={buttonVariants({ variant: "link" })}
                >
                  Go to analysis →
                </Link>
              )}
              {!analysis && analyze && (
                <Button
                  type="button"
                  disabled={isAnalysisPending}
                  onClick={analyze}
                >
                  {isAnalysisPending ? (
                    pendingAction
                  ) : (
                    <>
                      <Sparkles aria-hidden="true" data-icon="inline-start" />
                      Analyze offer
                    </>
                  )}
                </Button>
              )}
              <CopyOfferButton key={getOfferKey(offer)} offer={offer} />
              {offer.dbId != null && (
                <CopyOfferButton key={offer.dbId} dbId={offer.dbId} />
              )}
              <a
                href={offer.url}
                target="_blank"
                rel="noopener noreferrer"
                className={buttonVariants({ variant: "ghost" })}
              >
                View original offer
                <ArrowUpRight aria-hidden="true" data-icon="inline-end" />
              </a>
            </div>

            <OfferMetadata offer={offer} />
            {offer.skills.length > 0 && <OfferSkills skills={offer.skills} />}
            <MatchAssessment
              analysis={analysis}
              isAnalyzing={isAnalysisPending}
              promptAction={
                analyze ? (
                  <Button
                    type="button"
                    variant="outline"
                    disabled={isAnalysisPending}
                    onClick={analyze}
                  >
                    {isAnalysisPending ? pendingAction : "Analyze offer"}
                  </Button>
                ) : (
                  queueButton
                )
              }
            />
            <JobDescription description={offer.description} />

            {offer.benefits.length > 0 && (
              <section className="space-y-2">
                <h3 className="text-base font-semibold tracking-tight">
                  Benefits
                </h3>
                <ul className="flex flex-wrap gap-1.5">
                  {offer.benefits.map((benefit, index) => (
                    <li
                      key={`${benefit}-${index}`}
                      className="max-w-full min-w-0"
                    >
                      <Badge variant="secondary" className={badgeClass}>
                        {benefit}
                      </Badge>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </SheetContent>
    </Sheet>
  );
}
