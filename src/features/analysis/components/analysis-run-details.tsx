import { DEFAULT_USER_PROMPT } from "../constants";
import type { OfferAnalysis } from "../types";

export function AnalysisRunDetails({ analysis }: { analysis: OfferAnalysis }) {
  const mode =
    analysis.mode === "demo"
      ? "Demo"
      : analysis.cached
        ? "Live · Cached"
        : "Live · Fresh";

  return (
    <dl className="space-y-2 text-xs">
      <div>
        <dt className="text-muted-foreground">Model</dt>
        <dd className="font-mono wrap-anywhere">{analysis.modelId}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Mode / Cache</dt>
        <dd>{mode}</dd>
      </div>
      <div>
        <dt className="text-muted-foreground">Analyzed at</dt>
        <dd>
          <time dateTime={analysis.analyzedAt}>{analysis.analyzedAt}</time>
        </dd>
      </div>
      <div className="space-y-1">
        <dt className="text-muted-foreground">Prompt used</dt>
        <dd
          tabIndex={0}
          className="max-h-36 overflow-y-auto overscroll-contain rounded-md border bg-muted/40 p-2 wrap-anywhere whitespace-pre-wrap focus-visible:outline-2 focus-visible:outline-ring"
        >
          {analysis.userPrompt ?? DEFAULT_USER_PROMPT}
        </dd>
      </div>
    </dl>
  );
}
