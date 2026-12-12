import { NextResponse } from "next/server";
import { DecideStatusRequestSchema } from "@/features/analysis/schemas";
import { getDecisionCacheStatus } from "@/server/ai/decide-offer";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = DecideStatusRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid cache status request.", details: parsed.error.issues },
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
