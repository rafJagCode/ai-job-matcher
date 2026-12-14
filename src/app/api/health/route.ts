import {
  isSupabaseConfigured,
  requireSupabaseServerClient,
} from "@/server/db/client";

export async function GET() {
  const supabaseConfigured = isSupabaseConfigured();
  let ok = true;

  if (supabaseConfigured) {
    try {
      const { error } = await requireSupabaseServerClient()
        .from("offers")
        .select("id", { count: "exact", head: true })
        .limit(1)
        .abortSignal(AbortSignal.timeout(8000));
      ok = !error;
    } catch {
      ok = false;
    }
  }

  return Response.json(
    { ok, supabaseConfigured, timestamp: new Date().toISOString() },
    { status: ok ? 200 : 503, headers: { "Cache-Control": "no-store" } },
  );
}
