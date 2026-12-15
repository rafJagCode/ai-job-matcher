import { NextResponse } from "next/server";
import {
  DecideStatusRequestSchema,
  formatRequestValidationError,
} from "@/features/analysis/schemas";
import { getDecisionCacheStatus } from "@/server/ai/decide-offer";
import { getRateLimitResponse } from "@/server/security/rate-limit";

export async function POST(request: Request) {
  const rateLimitResponse = getRateLimitResponse(
    request,
    "/api/decide/status",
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

  const parsed = DecideStatusRequestSchema.safeParse(body);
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

  try {
    return NextResponse.json(await getDecisionCacheStatus(parsed.data));
  } catch {
    return NextResponse.json(
      { error: "Could not check the decision cache.", code: "INTERNAL_ERROR" },
      { status: 500 },
    );
  }
}
