import {
  AnalysisOutputSchema,
  OpenRouterModelIdSchema,
} from "@/features/analysis/schemas";
import type {
  AnalysisOutput,
  OpenRouterModelId,
} from "@/features/analysis/types";
import type { OfferKey } from "@/features/offers/types";
import {
  readLocalAnalysisCache,
  writeLocalAnalysisCache,
  type LocalAnalysisCacheFile,
} from "../db/client";

/** A validated Live result with its originating offer and creation timestamp. */
export type AnalysisCacheEntry = {
  cacheKey: string;
  offerKey: OfferKey;
  modelId: OpenRouterModelId;
  schemaVersion: string;
  userPrompt?: string;
  result: AnalysisOutput;
  createdAt: string;
};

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
}

function readEntry(
  data: LocalAnalysisCacheFile,
  cacheKey: string,
): AnalysisCacheEntry | null {
  if (!Object.hasOwn(data, cacheKey)) {
    return null;
  }

  const entry = data[cacheKey];
  if (
    !entry ||
    entry.cacheKey !== cacheKey ||
    typeof entry.offerKey !== "string" ||
    typeof entry.schemaVersion !== "string" ||
    typeof entry.createdAt !== "string" ||
    (entry.userPrompt !== undefined &&
      (typeof entry.userPrompt !== "string" ||
        entry.userPrompt.length === 0)) ||
    !OpenRouterModelIdSchema.safeParse(entry.modelId).success
  ) {
    return null;
  }

  const result = AnalysisOutputSchema.safeParse(entry.result);
  return result.success ? { ...entry, result: result.data } : null;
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
    const write = pendingWrite.then(async () => {
      const data = await readLocalAnalysisCache(this.filePath);
      await writeLocalAnalysisCache(
        { ...data, [entry.cacheKey]: entry },
        this.filePath,
      );
    });

    // Let subsequent writes proceed after a failure while still rejecting this write.
    pendingWrite = write.catch(() => undefined);
    return write;
  }
}

const analysisCacheRepository = new LocalJsonAnalysisCacheRepository();

/** Returns the configured Live cache repository backed by JSON in development. */
export function getAnalysisCacheRepository(): AnalysisCacheRepository {
  return analysisCacheRepository;
}
