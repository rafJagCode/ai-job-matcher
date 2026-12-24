import {
  StoredOfferSchema,
  UnifiedOfferSchema,
} from "@/features/offers/schemas";
import type { StoredOffer } from "@/features/offers/types";

export function toIsoStringOrNull(value: unknown): string | null {
  if (typeof value !== "string") {
    return null;
  }

  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? null : date.toISOString();
}

export function mapSupabaseOffer(
  row: Record<string, unknown>,
): StoredOffer | null {
  const parsed = UnifiedOfferSchema.safeParse({
    externalId: row.external_id,
    source: row.source,
    url: row.url,
    title: row.title,
    company: row.company,
    companyLogoUrl: row.company_logo_url,
    description: row.description,
    locations: row.locations,
    workMode: row.work_mode,
    categories: row.categories,
    experienceLevels: row.experience_levels,
    employmentTypes: row.employment_types,
    salaries: row.salaries,
    salaryMonthlyMin: row.salary_monthly_min,
    salaryMonthlyMax: row.salary_monthly_max,
    salaryCurrency: row.salary_currency,
    skills: row.skills,
    languages: row.languages,
    benefits: row.benefits,
    isActive: row.is_active,
    publishedAt: toIsoStringOrNull(row.published_at) ?? row.published_at,
    expiresAt: toIsoStringOrNull(row.expires_at) ?? row.expires_at,
    updatedAt: toIsoStringOrNull(row.updated_at) ?? row.updated_at,
    scrapedAt: toIsoStringOrNull(row.scraped_at),
  });

  if (!parsed.success) {
    console.warn("Skipping malformed Supabase offer.", {
      id: row.id,
      fields: parsed.error.issues.map(({ path }) => path.join(".")),
    });
    return null;
  }

  const id =
    typeof row.id === "string" && /^\d+$/.test(row.id)
      ? Number(row.id)
      : row.id;
  const dbId = StoredOfferSchema.shape.dbId.safeParse(id);
  return dbId.success && dbId.data != null
    ? { ...parsed.data, dbId: dbId.data }
    : parsed.data;
}
