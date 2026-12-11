import { NextResponse } from "next/server";
import { AnalyzeStatusRequestSchema } from "@/features/analysis/schemas";
import { getAnalysisCacheStatus } from "@/server/ai/analyze-offer";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body." }, { status: 400 });
  }

  const parsed = AnalyzeStatusRequestSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { error: "Invalid cache status request.", details: parsed.error.issues },
      { status: 400 },
    );
  }

  return NextResponse.json(await getAnalysisCacheStatus(parsed.data));
}
