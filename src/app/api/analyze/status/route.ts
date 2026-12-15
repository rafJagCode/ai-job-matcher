import { NextResponse } from "next/server";
import {
  AnalyzeStatusRequestSchema,
  formatRequestValidationError,
} from "@/features/analysis/schemas";
import { getAnalysisCacheStatus } from "@/server/ai/analyze-offer";
import { getRateLimitResponse } from "@/server/security/rate-limit";

export async function POST(request: Request) {
  const rateLimitResponse = getRateLimitResponse(
    request,
    "/api/analyze/status",
    240,
  );
  if (rateLimitResponse) {
    return rateLimitResponse;
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AnalyzeStatusRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      {
        error: formatRequestValidationError(parsed.error),
        code: "INVALID_REQUEST",
        details: parsed.error.issues,
      },
      { status: 400 },
    );
  }

  return NextResponse.json(await getAnalysisCacheStatus(parsed.data));
}
