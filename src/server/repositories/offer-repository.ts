import type { AvailableFilterOptions } from "@/features/offers/filtering";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";

/** Async offer access shared by the fixture and database adapters. */
export interface OfferRepository {
  /** Returns all active offers, or an empty array when none are active. */
  getAllActiveOffers(): Promise<UnifiedOffer[]>;

  /** Looks up a stored offer by its composite key and returns null if absent. */
  getOfferByKey(offerKey: OfferKey): Promise<UnifiedOffer | null>;

  /** Returns the distinct location and skill options from active offers. */
  getFilterOptions(): Promise<AvailableFilterOptions>;
}

/** Returns the configured offer repository. Development uses offer fixtures. */
export function getOfferRepository(): OfferRepository {
  throw new Error("Not implemented");
}
