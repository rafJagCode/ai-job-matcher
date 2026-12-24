import { z } from "zod";
import { DecisionFilterSchema } from "@/features/analysis/schemas";

export const JobSourceSchema = z.enum(["justjoin", "solidjobs", "theprotocol"]);
export const OfferKeySchema = z.templateLiteral([
  JobSourceSchema,
  ":",
  z.string().min(1),
]);
export const WorkModeSchema = z.enum(["remote", "hybrid", "onsite", "unknown"]);
export const ExperienceLevelSchema = z.enum([
  "intern",
  "junior",
  "mid",
  "senior",
  "lead",
  "expert",
]);
export const EmploymentTypeSchema = z.enum([
  "B2B",
  "EMPLOYMENT",
  "MANDATE",
  "SPECIFIC_TASK",
  "INTERNSHIP",
  "OTHER",
]);
export const SalaryPeriodSchema = z.enum(["HOUR", "DAY", "MONTH", "YEAR"]);
export const SalaryTaxTypeSchema = z.enum(["NET", "GROSS", "UNKNOWN"]);
export const SkillRequirementSchema = z.enum([
  "required",
  "nice_to_have",
  "unknown",
]);

export const UnifiedSalarySchema = z.object({
  min: z.number().nonnegative().nullable(),
  max: z.number().nonnegative().nullable(),
  currency: z.string().min(1),
  period: SalaryPeriodSchema,
  employmentType: EmploymentTypeSchema.nullable(),
  taxType: SalaryTaxTypeSchema.default("UNKNOWN"),
});

export const UnifiedSkillSchema = z.object({
  name: z.string().min(1),
  requirement: SkillRequirementSchema.default("unknown"),
  level: z.string().nullable().default(null),
});

export const UnifiedLanguageSchema = z.object({
  name: z.string().min(1),
  level: z.string().nullable().default(null),
});

export const UnifiedOfferSchema = z.object({
  externalId: z.string().min(1),
  source: JobSourceSchema,
  url: z.url(),

  title: z.string().min(1),
  company: z.string().min(1),
  companyLogoUrl: z.url().nullable(),
  description: z.string(),

  locations: z.array(z.string().min(1)),
  workMode: WorkModeSchema,

  categories: z.array(z.string().min(1)),
  experienceLevels: z.array(ExperienceLevelSchema),
  employmentTypes: z.array(EmploymentTypeSchema),

  salaries: z.array(UnifiedSalarySchema),
  salaryMonthlyMin: z.number().nonnegative().nullable(),
  salaryMonthlyMax: z.number().nonnegative().nullable(),
  salaryCurrency: z.string().min(1).nullable(),

  skills: z.array(UnifiedSkillSchema),
  languages: z.array(UnifiedLanguageSchema),
  benefits: z.array(z.string().min(1)),

  isActive: z.boolean().default(true),
  publishedAt: z.iso.datetime().nullable(),
  expiresAt: z.iso.datetime().nullable(),
  updatedAt: z.iso.datetime().nullable(),
  scrapedAt: z.iso.datetime(),
});

export const StoredOfferSchema = UnifiedOfferSchema.extend({
  dbId: z.number().int().positive().nullable().optional(),
});

export const OfferSortFieldSchema = z.enum([
  "publishedAt",
  "salary",
  "title",
  "company",
  "matchScore",
  "screeningScore",
]);
export const SortDirectionSchema = z.enum(["asc", "desc"]);
export const QueueFilterSchema = z.enum(["all", "added", "not_added"]);

export const OfferFiltersSchema = z.object({
  search: z.string().default(""),
  sources: z.array(JobSourceSchema).default([]),
  workModes: z.array(WorkModeSchema).default([]),
  experienceLevels: z.array(ExperienceLevelSchema).default([]),
  employmentTypes: z.array(EmploymentTypeSchema).default([]),
  skills: z.array(z.string().min(1)).default([]),
  locations: z.array(z.string().min(1)).default([]),
  salaryMin: z.number().nonnegative().nullable().default(null),
  salaryMax: z.number().nonnegative().nullable().default(null),
  onlyWithSalary: z.boolean().default(false),
  onlyAnalyzed: z.boolean().default(false),
  queueFilter: QueueFilterSchema.default("all"),
  decisionFilter: DecisionFilterSchema.default("all"),
});

export const OfferQuerySchema = OfferFiltersSchema.extend({
  sortBy: OfferSortFieldSchema.default("publishedAt"),
  sortDir: SortDirectionSchema.default("desc"),
  page: z.number().int().min(1).default(1),
  pageSize: z.number().int().min(1).max(100).default(20),
});
