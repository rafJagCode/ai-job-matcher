import { z } from "zod";
import { OfferDecisionSchema } from "@/features/analysis/schemas";
import { OfferKeySchema } from "@/features/offers/schemas";
import { readLocalDecisionCache, writeLocalDecisionCache } from "../db/client";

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
});

export type DecisionCacheEntry = z.infer<typeof DecisionCacheEntrySchema>;

/** Storage for Live decisions. */
export interface DecisionCacheRepository {
  get(cacheKey: string): Promise<DecisionCacheEntry | null>;
  getMany(cacheKeys: string[]): Promise<Record<string, DecisionCacheEntry>>;
  set(entry: DecisionCacheEntry): Promise<void>;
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
    const write = pendingWrite.then(async () => {
      const data = await readLocalDecisionCache(this.filePath);
      await writeLocalDecisionCache(
        { ...data, [entry.cacheKey]: entry },
        this.filePath,
      );
    });

    // Let subsequent writes proceed after a failure while still rejecting this write.
    pendingWrite = write.catch(() => undefined);
    return write;
  }
}

const decisionCacheRepository = new LocalJsonDecisionCacheRepository();

export function getDecisionCacheRepository(): DecisionCacheRepository {
  return decisionCacheRepository;
}
