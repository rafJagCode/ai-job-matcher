import { z } from "zod";
import { OfferDecisionSchema } from "@/features/analysis/schemas";
import { OfferKeySchema } from "@/features/offers/schemas";
import {
  isSupabaseConfigured,
  readLocalDecisionCache,
  requireSupabaseServerClient,
  writeLocalDecisionCache,
} from "../db/client";
import {
  getSupabaseCacheEntries,
  maybePruneSupabaseCache,
} from "./supabase-cache";

const DecisionCacheEntrySchema = OfferDecisionSchema.pick({
  modelId: true,
  decisionPrompt: true,
  decision: true,
  probability: true,
}).extend({
  cacheKey: z.string().min(1),
  offerKey: OfferKeySchema,
  schemaVersion: z.string().min(1),
  createdAt: z.string().min(1),
  isPinned: z.boolean().optional(),
});

export type DecisionCacheEntry = z.infer<typeof DecisionCacheEntrySchema>;

/** Storage for Live decisions. */
export interface DecisionCacheRepository {
  get(cacheKey: string): Promise<DecisionCacheEntry | null>;
  getMany(cacheKeys: string[]): Promise<Record<string, DecisionCacheEntry>>;
  set(entry: DecisionCacheEntry): Promise<void>;
  pin?(cacheKey: string): Promise<void>;
}

function readEntry(
  data: Record<string, unknown>,
  cacheKey: string,
): DecisionCacheEntry | null {
  if (!Object.hasOwn(data, cacheKey)) {
    return null;
  }

  const parsed = DecisionCacheEntrySchema.safeParse(data[cacheKey]);
  return parsed.success && parsed.data.cacheKey === cacheKey
    ? parsed.data
    : null;
}

let pendingWrite = Promise.resolve();

export class LocalJsonDecisionCacheRepository implements DecisionCacheRepository {
  constructor(private readonly filePath?: string) {}

  async get(cacheKey: string): Promise<DecisionCacheEntry | null> {
    return readEntry(await readLocalDecisionCache(this.filePath), cacheKey);
  }

  async getMany(
    cacheKeys: string[],
  ): Promise<Record<string, DecisionCacheEntry>> {
    if (cacheKeys.length === 0) {
      return {};
    }

    const data = await readLocalDecisionCache(this.filePath);
    const hits: [string, DecisionCacheEntry][] = [];
    for (const cacheKey of new Set(cacheKeys)) {
      const entry = readEntry(data, cacheKey);
      if (entry) {
        hits.push([cacheKey, entry]);
      }
    }

    return Object.fromEntries(hits);
  }

  set(entry: DecisionCacheEntry): Promise<void> {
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
      entry: DecisionCacheEntry | null,
    ) => DecisionCacheEntry | null,
  ): Promise<void> {
    const write = pendingWrite.then(async () => {
      const data = await readLocalDecisionCache(this.filePath);
      const entry = updateEntry(readEntry(data, cacheKey));
      if (entry) {
        await writeLocalDecisionCache(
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

function mapSupabaseDecision(
  row: Record<string, unknown>,
): DecisionCacheEntry | null {
  const parsed = DecisionCacheEntrySchema.safeParse({
    cacheKey: row.cache_key,
    offerKey: row.offer_key,
    modelId: row.model_id,
    schemaVersion: row.schema_version,
    decisionPrompt: row.decision_prompt,
    decision: row.decision,
    probability: row.probability,
    createdAt: row.created_at,
    isPinned: row.is_pinned,
  });
  return parsed.success ? parsed.data : null;
}

export class SupabaseDecisionCacheRepository implements DecisionCacheRepository {
  async get(cacheKey: string): Promise<DecisionCacheEntry | null> {
    const { data, error } = await requireSupabaseServerClient()
      .from("decision_cache")
      .select("*")
      .eq("cache_key", cacheKey)
      .maybeSingle();
    if (error) {
      throw new Error("Could not read the decision cache.", { cause: error });
    }
    return data ? mapSupabaseDecision(data) : null;
  }

  getMany(cacheKeys: string[]): Promise<Record<string, DecisionCacheEntry>> {
    return getSupabaseCacheEntries(
      "decision_cache",
      cacheKeys,
      mapSupabaseDecision,
    );
  }

  async set(entry: DecisionCacheEntry): Promise<void> {
    const supabase = requireSupabaseServerClient();
    const { error } = await supabase.from("decision_cache").upsert(
      {
        cache_key: entry.cacheKey,
        offer_key: entry.offerKey,
        model_id: entry.modelId,
        schema_version: entry.schemaVersion,
        decision_prompt: entry.decisionPrompt,
        decision: entry.decision,
        probability: entry.probability,
        is_pinned: entry.isPinned ?? false,
        created_at: entry.createdAt,
      },
      { onConflict: "cache_key" },
    );
    if (error) {
      throw new Error("Could not write the decision cache.", { cause: error });
    }
    await maybePruneSupabaseCache(supabase, entry.isPinned);
  }

  async pin(cacheKey: string): Promise<void> {
    const { error } = await requireSupabaseServerClient()
      .from("decision_cache")
      .update({ is_pinned: true })
      .eq("cache_key", cacheKey);
    if (error) {
      throw new Error("Could not pin the decision cache entry.", {
        cause: error,
      });
    }
  }
}

const localDecisionCacheRepository = new LocalJsonDecisionCacheRepository();
const supabaseDecisionCacheRepository = new SupabaseDecisionCacheRepository();

export function getDecisionCacheRepository(): DecisionCacheRepository {
  return isSupabaseConfigured()
    ? supabaseDecisionCacheRepository
    : localDecisionCacheRepository;
}
