import { randomUUID } from "node:crypto";
import * as fs from "node:fs/promises";
import path from "node:path";
import type { AnalysisCacheEntry } from "../repositories/analysis-cache-repository";

/** The development cache file stores Live results indexed by cache key. */
export type LocalAnalysisCacheFile = Record<string, AnalysisCacheEntry>;

function getDefaultCachePath(): string {
  return path.join(process.cwd(), ".cache", "analysis-cache.json");
}

/**
 * Reads the JSON record from filePath, defaulting to .cache/analysis-cache.json.
 * Treats a missing or malformed file as an empty cache and propagates other
 * read failures.
 */
export async function readLocalAnalysisCache(
  filePath = getDefaultCachePath(),
): Promise<LocalAnalysisCacheFile> {
  try {
    const data: unknown = JSON.parse(await fs.readFile(filePath, "utf8"));

    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return {};
    }

    return data as LocalAnalysisCacheFile;
  } catch (error) {
    if (
      error instanceof SyntaxError ||
      (error instanceof Error && "code" in error && error.code === "ENOENT")
    ) {
      return {};
    }

    throw error;
  }
}

/**
 * Writes the complete JSON record to filePath, defaulting to
 * .cache/analysis-cache.json. Creates missing parent directories and replaces
 * the file atomically so readers always see a complete record. Propagates write
 * failures to the caller.
 */
export async function writeLocalAnalysisCache(
  data: LocalAnalysisCacheFile,
  filePath = getDefaultCachePath(),
): Promise<void> {
  await fs.mkdir(path.dirname(filePath), { recursive: true });
  const tempPath = `${filePath}.${randomUUID()}.tmp`;

  try {
    await fs.writeFile(tempPath, JSON.stringify(data), "utf8");
    await fs.rename(tempPath, filePath);
  } catch (error) {
    await fs.unlink(tempPath).catch(() => undefined);
    throw error;
  }
}
