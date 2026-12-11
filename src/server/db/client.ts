import type { AnalysisCacheEntry } from "../repositories/analysis-cache-repository";

/** The development cache file stores Live results indexed by cache key. */
export type LocalAnalysisCacheFile = Record<string, AnalysisCacheEntry>;

/**
 * Reads the JSON record from filePath, defaulting to .cache/analysis-cache.json.
 * Treats a missing file as an empty cache and propagates invalid JSON and other
 * read failures.
 */
export async function readLocalAnalysisCache(
  filePath?: string,
): Promise<LocalAnalysisCacheFile> {
  void filePath;
  throw new Error("Not implemented");
}

/**
 * Writes the complete JSON record to filePath, defaulting to
 * .cache/analysis-cache.json. Creates missing parent directories and replaces
 * the file atomically so readers always see a complete record. Propagates write
 * failures to the caller.
 */
export async function writeLocalAnalysisCache(
  data: LocalAnalysisCacheFile,
  filePath?: string,
): Promise<void> {
  void data;
  void filePath;
  throw new Error("Not implemented");
}
