import {
  Building2,
  ChevronRight,
  CircleHelp,
  MapPin,
  Radio,
} from "lucide-react";
import type { UnifiedOffer } from "../types";
import { CompanyAvatar } from "./company-avatar";
import {
  formatSalaryAmount,
  salaryPeriods,
  sourceNames,
  workModeLabels,
} from "./offer-display";

const workModeIcons = {
  remote: Radio,
  hybrid: Building2,
  onsite: MapPin,
  unknown: CircleHelp,
};

export function OfferHeading({
  offer,
  onOpen,
  showChevron = false,
}: {
  offer: UnifiedOffer;
  onOpen?: () => void;
  showChevron?: boolean;
}) {
  return (
    <button
      type="button"
      aria-haspopup="dialog"
      aria-label={`${offer.title} at ${offer.company}, ${sourceNames[offer.source]}`}
      onClick={onOpen}
      className="flex w-full min-w-0 cursor-pointer items-start gap-2.5 rounded-sm text-left outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring md:items-center"
    >
      <CompanyAvatar company={offer.company} url={offer.companyLogoUrl} />
      <span className="min-w-0 space-y-0.5">
        <span className="block text-sm leading-snug font-semibold wrap-break-word">
          {offer.title}
        </span>
        <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-xs text-muted-foreground">
          <span className="wrap-break-word">{offer.company}</span>
          <span className="rounded-sm border px-1.5 py-0.5 font-mono text-[0.625rem] leading-none whitespace-nowrap">
            {sourceNames[offer.source]}
          </span>
        </span>
      </span>
      {showChevron && (
        <ChevronRight
          aria-hidden="true"
          className="mt-2 ml-auto size-4 shrink-0 text-muted-foreground"
        />
      )}
    </button>
  );
}

export function OfferWorkMode({ offer }: { offer: UnifiedOffer }) {
  const Icon = workModeIcons[offer.workMode];

  return (
    <div className="space-y-0.5">
      <span className="flex items-center gap-1.5 text-xs font-medium">
        <Icon
          aria-hidden="true"
          className="size-3.5 shrink-0 text-muted-foreground"
        />
        {workModeLabels[offer.workMode]}
      </span>
      <p className="text-xs wrap-break-word text-muted-foreground">
        {offer.locations.join(", ") || "Location unspecified"}
      </p>
    </div>
  );
}

export function OfferSalary({ offer }: { offer: UnifiedOffer }) {
  const firstSalary = offer.salaries[0];
  const salary =
    firstSalary && (firstSalary.min !== null || firstSalary.max !== null)
      ? firstSalary
      : {
          min: offer.salaryMonthlyMin,
          max: offer.salaryMonthlyMax,
          currency: offer.salaryCurrency,
          period: "MONTH" as const,
        };
  const { min, max, currency, period } = salary;
  const amount = formatSalaryAmount(min, max);

  if (amount === null) {
    return <span className="text-xs text-muted-foreground">Not specified</span>;
  }

  return (
    <div className="space-y-0.5">
      <p className="text-xs font-medium tabular-nums">
        {amount}
        {currency && <> {currency}</>}
      </p>
      <p className="text-xs text-muted-foreground">{salaryPeriods[period]}</p>
    </div>
  );
}
