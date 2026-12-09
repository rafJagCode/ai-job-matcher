import type { z } from "zod";
import type {
  EmploymentTypeSchema,
  ExperienceLevelSchema,
  JobSourceSchema,
  SalaryPeriodSchema,
  SalaryTaxTypeSchema,
  SkillRequirementSchema,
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

export type OfferKey = `${JobSource}:${string}`;
