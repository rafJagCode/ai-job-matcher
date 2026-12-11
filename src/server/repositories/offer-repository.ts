import {
  extractFilterOptions,
  getOfferKey,
  type AvailableFilterOptions,
} from "@/features/offers/filtering";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import { MOCK_OFFERS } from "@/mocks/offers";

/** Async offer access shared by the fixture and database adapters. */
export interface OfferRepository {
  /** Returns all active offers, or an empty array when none are active. */
  getAllActiveOffers(): Promise<UnifiedOffer[]>;

  /** Looks up a stored offer by its composite key and returns null if absent. */
  getOfferByKey(offerKey: OfferKey): Promise<UnifiedOffer | null>;

  /** Returns the distinct location and skill options from active offers. */
  getFilterOptions(): Promise<AvailableFilterOptions>;
}

export class MockOfferRepository implements OfferRepository {
  private readonly offersByKey = new Map(
    MOCK_OFFERS.map((offer) => [getOfferKey(offer), offer]),
  );

  async getAllActiveOffers(): Promise<UnifiedOffer[]> {
    return MOCK_OFFERS.filter((offer) => offer.isActive);
  }

  async getOfferByKey(offerKey: OfferKey): Promise<UnifiedOffer | null> {
    return this.offersByKey.get(offerKey) ?? null;
  }

  async getFilterOptions(): Promise<AvailableFilterOptions> {
    return extractFilterOptions(await this.getAllActiveOffers());
  }
}

const offerRepository = new MockOfferRepository();

/** Returns the configured offer repository. Development uses offer fixtures. */
export function getOfferRepository(): OfferRepository {
  return offerRepository;
}
