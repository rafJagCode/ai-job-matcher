import { z } from "zod";
import {
  AnalysisOutputSchema,
  OpenRouterModelIdSchema,
} from "@/features/analysis/schemas";
import { OfferKeySchema } from "@/features/offers/schemas";
import {
  isSupabaseConfigured,
  readLocalAnalysisCache,
  requireSupabaseServerClient,
  writeLocalAnalysisCache,
  type LocalAnalysisCacheFile,
} from "../db/client";
import {
  getSupabaseCacheEntries,
  maybePruneSupabaseCache,
} from "./supabase-cache";

const AnalysisCacheEntrySchema = z.object({
  cacheKey: z.string().min(1),
  offerKey: OfferKeySchema,
  modelId: OpenRouterModelIdSchema,
  schemaVersion: z.string(),
  userPrompt: z.string().min(1).optional(),
  result: AnalysisOutputSchema,
  createdAt: z.string(),
  isPinned: z.boolean().optional(),
});

/** A validated Live result with its originating offer and creation timestamp. */
export type AnalysisCacheEntry = z.infer<typeof AnalysisCacheEntrySchema>;

/** Storage for Live results. Demo results come from static fixtures. */
export interface AnalysisCacheRepository {
  /** Returns the entry for a cache key, or null on a miss. */
  get(cacheKey: string): Promise<AnalysisCacheEntry | null>;

  /**
   * Returns hits indexed by cache key. Omits misses, collapses duplicate keys,
   * and returns an empty record for empty input or a complete miss.
   */
  getMany(cacheKeys: string[]): Promise<Record<string, AnalysisCacheEntry>>;

  /** Inserts or replaces an entry by its cache key. */
  set(entry: AnalysisCacheEntry): Promise<void>;
  pin?(cacheKey: string): Promise<void>;
}

function readEntry(
  data: LocalAnalysisCacheFile,
  cacheKey: string,
): AnalysisCacheEntry | null {
  if (!Object.hasOwn(data, cacheKey)) {
    return null;
  }

  const parsed = AnalysisCacheEntrySchema.safeParse(data[cacheKey]);
  return parsed.success && parsed.data.cacheKey === cacheKey
    ? parsed.data
    : null;
}

let pendingWrite = Promise.resolve();

export class LocalJsonAnalysisCacheRepository implements AnalysisCacheRepository {
  constructor(private readonly filePath?: string) {}

  async get(cacheKey: string): Promise<AnalysisCacheEntry | null> {
    return readEntry(await readLocalAnalysisCache(this.filePath), cacheKey);
  }

  async getMany(
    cacheKeys: string[],
  ): Promise<Record<string, AnalysisCacheEntry>> {
    if (cacheKeys.length === 0) {
      return {};
    }

    const data = await readLocalAnalysisCache(this.filePath);
    const hits: [string, AnalysisCacheEntry][] = [];

    for (const cacheKey of new Set(cacheKeys)) {
      const entry = readEntry(data, cacheKey);
      if (entry) {
        hits.push([cacheKey, entry]);
      }
    }

    return Object.fromEntries(hits);
  }

  set(entry: AnalysisCacheEntry): Promise<void> {
    return this.update(entry.cacheKey, (existing) =>
      existing?.isPinned ? { ...entry, isPinned: true } : entry,
    );
  }

  pin(cacheKey: string): Promise<void> {
    return this.update(cacheKey, (entry) =>
      entry && !entry.isPinned ? { ...entry, isPinned: true } : null,
    );
  }

  private update(
    cacheKey: string,
    updateEntry: (
      entry: AnalysisCacheEntry | null,
    ) => AnalysisCacheEntry | null,
  ): Promise<void> {
    const write = pendingWrite.then(async () => {
      const data = await readLocalAnalysisCache(this.filePath);
      const entry = updateEntry(readEntry(data, cacheKey));
      if (entry) {
        await writeLocalAnalysisCache(
          { ...data, [cacheKey]: entry },
          this.filePath,
        );
      }
    });

    // Let subsequent writes proceed after a failure while still rejecting this write.
    pendingWrite = write.catch(() => undefined);
    return write;
  }
}

function mapSupabaseAnalysis(
  row: Record<string, unknown>,
): AnalysisCacheEntry | null {
  const parsed = AnalysisCacheEntrySchema.safeParse({
    cacheKey: row.cache_key,
    offerKey: row.offer_key,
    modelId: row.model_id,
    schemaVersion: row.schema_version,
    userPrompt: row.user_prompt ?? undefined,
    result: row.result,
    createdAt: row.created_at,
    isPinned: row.is_pinned,
  });
  return parsed.success ? parsed.data : null;
}

export class SupabaseAnalysisCacheRepository implements AnalysisCacheRepository {
  async get(cacheKey: string): Promise<AnalysisCacheEntry | null> {
    const { data, error } = await requireSupabaseServerClient()
      .from("analysis_cache")
      .select("*")
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (error) {
      throw new Error("Could not read the analysis cache.", { cause: error });
    }
    return data ? mapSupabaseAnalysis(data) : null;
  }

  getMany(cacheKeys: string[]): Promise<Record<string, AnalysisCacheEntry>> {
    return getSupabaseCacheEntries(
      "analysis_cache",
      cacheKeys,
      mapSupabaseAnalysis,
    );
  }

  async set(entry: AnalysisCacheEntry): Promise<void> {
    const supabase = requireSupabaseServerClient();
    const { error } = await supabase.from("analysis_cache").upsert(
      {
        cache_key: entry.cacheKey,
        offer_key: entry.offerKey,
        model_id: entry.modelId,
        schema_version: entry.schemaVersion,
        user_prompt: entry.userPrompt ?? null,
        result: entry.result,
        is_pinned: entry.isPinned ?? false,
        created_at: entry.createdAt,
      },
      { onConflict: "cache_key" },
    );
    if (error) {
      throw new Error("Could not write the analysis cache.", { cause: error });
    }
    await maybePruneSupabaseCache(supabase, entry.isPinned);
  }

  async pin(cacheKey: string): Promise<void> {
    const { error } = await requireSupabaseServerClient()
      .from("analysis_cache")
      .update({ is_pinned: true })
      .eq("cache_key", cacheKey);
    if (error) {
      throw new Error("Could not pin the analysis cache entry.", {
        cause: error,
      });
    }
  }
}

const localAnalysisCacheRepository = new LocalJsonAnalysisCacheRepository();
const supabaseAnalysisCacheRepository = new SupabaseAnalysisCacheRepository();

/** Returns the configured Live cache repository backed by JSON in development. */
export function getAnalysisCacheRepository(): AnalysisCacheRepository {
  return isSupabaseConfigured()
    ? supabaseAnalysisCacheRepository
    : localAnalysisCacheRepository;
}
