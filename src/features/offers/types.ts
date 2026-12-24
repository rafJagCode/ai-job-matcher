import type { z } from "zod";
import type {
  EmploymentTypeSchema,
  ExperienceLevelSchema,
  JobSourceSchema,
  OfferFiltersSchema,
  OfferQuerySchema,
  OfferSortFieldSchema,
  QueueFilterSchema,
  SalaryPeriodSchema,
  SalaryTaxTypeSchema,
  SkillRequirementSchema,
  SortDirectionSchema,
  StoredOfferSchema,
  UnifiedLanguageSchema,
  UnifiedOfferSchema,
  UnifiedSalarySchema,
  UnifiedSkillSchema,
  WorkModeSchema,
} from "./schemas";

export type JobSource = z.infer<typeof JobSourceSchema>;
export type WorkMode = z.infer<typeof WorkModeSchema>;
export type ExperienceLevel = z.infer<typeof ExperienceLevelSchema>;
export type EmploymentType = z.infer<typeof EmploymentTypeSchema>;
export type SalaryPeriod = z.infer<typeof SalaryPeriodSchema>;
export type SalaryTaxType = z.infer<typeof SalaryTaxTypeSchema>;
export type SkillRequirement = z.infer<typeof SkillRequirementSchema>;

export type UnifiedSalary = z.infer<typeof UnifiedSalarySchema>;
export type UnifiedSkill = z.infer<typeof UnifiedSkillSchema>;
export type UnifiedLanguage = z.infer<typeof UnifiedLanguageSchema>;
export type UnifiedOffer = z.infer<typeof UnifiedOfferSchema>;
export type StoredOffer = z.infer<typeof StoredOfferSchema>;

export type OfferSortField = z.infer<typeof OfferSortFieldSchema>;
export type SortDirection = z.infer<typeof SortDirectionSchema>;
export type QueueFilter = z.infer<typeof QueueFilterSchema>;
export type { DecisionFilter } from "@/features/analysis/types";
export type OfferFilters = z.infer<typeof OfferFiltersSchema>;
export type OfferQuery = z.infer<typeof OfferQuerySchema>;

export type OfferKey = `${JobSource}:${string}`;

export type PaginatedOffersResponse = {
  items: StoredOffer[];
  totalCount: number;
  page: number;
  pageSize: number;
};
