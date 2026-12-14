import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseServerClient } from "../db/client";

type CacheTable = "analysis_cache" | "decision_cache";
const CACHE_BATCH_SIZE = 200;

export async function getSupabaseCacheEntries<
  Entry extends { cacheKey: string },
>(
  table: CacheTable,
  cacheKeys: string[],
  mapRow: (row: Record<string, unknown>) => Entry | null,
): Promise<Record<string, Entry>> {
  const keys = [...new Set(cacheKeys)];
  const hits: [string, Entry][] = [];

  for (let from = 0; from < keys.length; from += CACHE_BATCH_SIZE) {
    const { data, error } = await requireSupabaseServerClient()
      .from(table)
      .select("*")
      .in("cache_key", keys.slice(from, from + CACHE_BATCH_SIZE));
    if (error) {
      throw new Error(`Could not read ${table} entries.`, { cause: error });
    }

    for (const row of data) {
      const entry = mapRow(row);
      if (entry) {
        hits.push([entry.cacheKey, entry]);
      }
    }
  }

  return Object.fromEntries(hits);
}

export async function maybePruneSupabaseCache(
  supabase: SupabaseClient,
  isPinned?: boolean,
): Promise<void> {
  if (isPinned || Math.random() >= 0.05) {
    return;
  }

  try {
    const { error } = await supabase.rpc("prune_unpinned_cache", {
      max_unpinned: 10_000,
    });
    if (error) {
      throw error;
    }
  } catch {
    console.warn("Could not prune the Supabase caches.");
  }
}
