import { createHash, randomUUID, timingSafeEqual } from "node:crypto";
import * as fs from "node:fs/promises";
import path from "node:path";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { AnalysisCacheEntry } from "../repositories/analysis-cache-repository";

let supabaseServerClient: SupabaseClient | undefined;

export function isSupabaseConfigured(): boolean {
  return Boolean(
    process.env.SUPABASE_URL && process.env.SUPABASE_SERVICE_ROLE_KEY,
  );
}

export function getSupabaseServerClient(): SupabaseClient | null {
  const { SUPABASE_URL: url, SUPABASE_SERVICE_ROLE_KEY: serviceRoleKey } =
    process.env;

  if (!url || !serviceRoleKey) {
    return null;
  }

  supabaseServerClient ??= createClient(url, serviceRoleKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return supabaseServerClient;
}

export function isOwnerApiKey(apiKey?: string): boolean {
  const key = apiKey?.trim();
  const ownerKeyHash = process.env.OWNER_KEY_HASH;

  if (!key || !ownerKeyHash || !/^[0-9a-f]{64}$/i.test(ownerKeyHash)) {
    return false;
  }

  const keyHash = createHash("sha256").update(key).digest();
  return timingSafeEqual(keyHash, Buffer.from(ownerKeyHash, "hex"));
}

export function requireSupabaseServerClient(): SupabaseClient {
  const client = getSupabaseServerClient();
  if (!client) {
    throw new Error("Supabase is not configured.");
  }
  return client;
}

/** The development cache file stores Live results indexed by cache key. */
export type LocalAnalysisCacheFile = Record<string, AnalysisCacheEntry>;

function getDefaultCachePath(kind: "analysis" | "decision"): string {
  return path.join(process.cwd(), ".cache", `${kind}-cache.json`);
}

/**
 * Treats a missing or malformed JSON file as an empty cache and propagates
 * other read failures. Repositories validate individual entries.
 */
async function readJsonRecord<Entry>(
  filePath: string,
): Promise<Record<string, Entry>> {
  try {
    const data: unknown = JSON.parse(await fs.readFile(filePath, "utf8"));

    if (typeof data !== "object" || data === null || Array.isArray(data)) {
      return {};
    }

    return data as Record<string, Entry>;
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
 * Creates missing parent directories and replaces the file atomically so
 * readers always see a complete JSON record.
 */
async function writeJsonRecord(
  data: Record<string, unknown>,
  filePath: string,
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

export function readLocalAnalysisCache(
  filePath = getDefaultCachePath("analysis"),
): Promise<LocalAnalysisCacheFile> {
  return readJsonRecord<AnalysisCacheEntry>(filePath);
}

export function writeLocalAnalysisCache(
  data: LocalAnalysisCacheFile,
  filePath = getDefaultCachePath("analysis"),
): Promise<void> {
  return writeJsonRecord(data, filePath);
}

export function readLocalDecisionCache(
  filePath = getDefaultCachePath("decision"),
): Promise<Record<string, unknown>> {
  return readJsonRecord(filePath);
}

export function writeLocalDecisionCache(
  data: Record<string, unknown>,
  filePath = getDefaultCachePath("decision"),
): Promise<void> {
  return writeJsonRecord(data, filePath);
}
