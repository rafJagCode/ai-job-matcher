import { UnifiedOfferSchema } from "@/features/offers/schemas";
import type { UnifiedOffer } from "@/features/offers/types";
import rawOffers from "./offers.json";

export const MOCK_OFFERS: UnifiedOffer[] =
  UnifiedOfferSchema.array().parse(rawOffers);
