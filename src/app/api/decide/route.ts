import { NextResponse } from "next/server";
import {
  DecideOfferRequestSchema,
  formatRequestValidationError,
} from "@/features/analysis/schemas";
import {
  AnalyzeOfferDomainError,
  type AnalyzeOfferDomainErrorCode,
} from "@/server/ai/analyze-offer";
import { decideSingleOffer } from "@/server/ai/decide-offer";
import {
  OpenRouterError,
  type OpenRouterErrorCode,
} from "@/server/ai/openrouter";
import { getRateLimitResponse } from "@/server/security/rate-limit";

const domainErrorStatus: Record<AnalyzeOfferDomainErrorCode, number> = {
  OFFER_NOT_FOUND: 404,
  MISSING_API_KEY: 401,
};

const openRouterErrorStatus: Record<OpenRouterErrorCode, number> = {
  INVALID_API_KEY: 401,
  INSUFFICIENT_CREDITS: 402,
  RATE_LIMITED: 429,
  ABORTED: 499,
  INVALID_RESPONSE: 502,
  UPSTREAM_ERROR: 502,
  NETWORK_ERROR: 502,
};

export async function POST(request: Request) {
  const rateLimitResponse = getRateLimitResponse(request, "/api/decide", 400);
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "Invalid JSON body.", code: "INVALID_JSON" },
      { status: 400 },
    );
  }

  const parsed = DecideOfferRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: formatRequestValidationError(parsed.error),
        code: "INVALID_REQUEST",
      },
      { status: 400 },
    );
  }

  try {
    const decision = await decideSingleOffer({
      ...parsed.data,
      apiKey: request.headers.get("x-openrouter-api-key") ?? undefined,
      signal: request.signal,
    });
    return NextResponse.json(decision);
  } catch (error) {
    if (error instanceof AnalyzeOfferDomainError) {
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: domainErrorStatus[error.code] },
      );
    }

    if (error instanceof OpenRouterError) {
      const headers = new Headers();
      if (error.code === "RATE_LIMITED" && error.retryAfterMs !== undefined) {
        headers.set(
          "Retry-After",
          String(Math.ceil(error.retryAfterMs / 1000)),
        );
      }
      return NextResponse.json(
        { error: error.message, code: error.code },
        { status: openRouterErrorStatus[error.code], headers },
      );
    }

    return NextResponse.json(
      { error: "Could not complete the decision.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
