import type { AiMode } from "@/features/analysis/types";
import {
  extractFilterOptions,
  getOfferKey,
  type AvailableFilterOptions,
} from "@/features/offers/filtering";
import { OfferKeySchema } from "@/features/offers/schemas";
import type { OfferKey, UnifiedOffer } from "@/features/offers/types";
import { MOCK_OFFERS } from "@/mocks/offers";
import {
  isSupabaseConfigured,
  requireSupabaseServerClient,
} from "../db/client";
import { mapSupabaseOffer } from "./supabase-offer-mapper";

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

const OFFER_PAGE_SIZE = 1000;
const OFFER_CACHE_TTL_MS = 5 * 60 * 1000;

type ActiveOffers = {
  offers: UnifiedOffer[];
  byKey: Map<OfferKey, UnifiedOffer>;
  expiresAt: number;
};

export class SupabaseOfferRepository implements OfferRepository {
  private cachedOffers?: ActiveOffers;
  private pendingFetch?: Promise<ActiveOffers>;

  private async fetchActiveOffers(): Promise<ActiveOffers> {
    const supabase = requireSupabaseServerClient();
    const offers: UnifiedOffer[] = [];
    const byKey = new Map<OfferKey, UnifiedOffer>();

    for (let from = 0; ; from += OFFER_PAGE_SIZE) {
      const { data, error } = await supabase
        .from("offers")
        .select("*")
        .eq("is_active", true)
        .order("id")
        .range(from, from + OFFER_PAGE_SIZE - 1);
      if (error) {
        throw new Error("Could not load active offers.", { cause: error });
      }

      for (const row of data) {
        const offer = mapSupabaseOffer(row);
        if (offer) {
          offers.push(offer);
          byKey.set(getOfferKey(offer), offer);
        }
      }

      if (data.length < OFFER_PAGE_SIZE) {
        return { offers, byKey, expiresAt: Date.now() + OFFER_CACHE_TTL_MS };
      }
    }
  }

  private async getActiveOffers(): Promise<ActiveOffers> {
    if (this.cachedOffers && Date.now() < this.cachedOffers.expiresAt) {
      return this.cachedOffers;
    }

    this.pendingFetch ??= this.fetchActiveOffers()
      .then((offers) => {
        this.cachedOffers = offers;
        return offers;
      })
      .finally(() => {
        this.pendingFetch = undefined;
      });
    return this.pendingFetch;
  }

  async getAllActiveOffers(): Promise<UnifiedOffer[]> {
    return (await this.getActiveOffers()).offers;
  }

  async getOfferByKey(offerKey: OfferKey): Promise<UnifiedOffer | null> {
    if (!OfferKeySchema.safeParse(offerKey).success) {
      return null;
    }

    const cached = (await this.getActiveOffers()).byKey.get(offerKey);
    if (cached) {
      return cached;
    }

    // Queued offers can still be looked up after they become inactive.
    const separator = offerKey.indexOf(":");
    const { data, error } = await requireSupabaseServerClient()
      .from("offers")
      .select("*")
      .eq("source", offerKey.slice(0, separator))
      .eq("external_id", offerKey.slice(separator + 1))
      .maybeSingle();
    if (error) {
      throw new Error("Could not load the requested offer.", { cause: error });
    }
    return data ? mapSupabaseOffer(data) : null;
  }

  async getFilterOptions(): Promise<AvailableFilterOptions> {
    return extractFilterOptions(await this.getAllActiveOffers());
  }
}

const mockOfferRepository = new MockOfferRepository();
const supabaseOfferRepository = new SupabaseOfferRepository();

/** Demo always uses fixtures. Live uses Supabase when configured. */
export function getOfferRepository(mode?: AiMode): OfferRepository {
  return mode !== "demo" && isSupabaseConfigured()
    ? supabaseOfferRepository
    : mockOfferRepository;
}
