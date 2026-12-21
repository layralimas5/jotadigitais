import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { NewPreorder, PreorderService } from "@/application/ports";
import { PreorderRejectedError, type PreorderRejection } from "@/domain/errors";
import type { Order } from "@/domain/order";
import type { PreorderTier } from "@/domain/preorder";
import { PLATFORMS } from "@/domain/platform";
import { STOCK_CATEGORIES } from "@/domain/stock";
import { toOrder } from "./rows";
import { failFromOrderRpc } from "./supabase-repositories";

const optionSchema = z.object({
  category: z.enum(STOCK_CATEGORIES),
  platform: z.enum(PLATFORMS),
  min_followers: z.number().int(),
  max_followers: z.number().int().nullable(),
  price_cents: z.number().int(),
  open_slots: z.number().int(),
});

const REJECTIONS: Record<string, PreorderRejection> = {
  preorders_disabled: "disabled",
  preorder_in_stock: "in_stock",
  preorder_full: "full",
  preorder_tier_not_found: "tier_not_found",
};

function failFromPreorderRpc(error: PostgrestError): never {
  const reason = Object.entries(REJECTIONS).find(([code]) => error.message.includes(code))?.[1];
  if (reason) throw new PreorderRejectedError(reason);
  return failFromOrderRpc(error);
}

/** Encomenda pelo site: `preorder_options` e `place_preorder` (migration 20270226120000_preorders). */
export class SupabasePreorderService implements PreorderService {
  constructor(private readonly client: SupabaseClient) {}

  async listOptions(): Promise<PreorderTier[]> {
    const { data, error } = await this.client.rpc("preorder_options");
    if (error) failFromPreorderRpc(error);
    return z
      .array(optionSchema)
      .parse(data)
      .map((row) => ({
        category: row.category,
        platform: row.platform,
        minFollowers: row.min_followers,
        maxFollowers: row.max_followers,
        price: row.price_cents,
        openSlots: row.open_slots,
      }));
  }

  async place(input: NewPreorder): Promise<Order> {
    const terms = input.consents.find((consent) => consent.slug === "terms");
    const privacy = input.consents.find((consent) => consent.slug === "privacy");
    const { data, error } = await this.client.rpc("place_preorder", {
      p_category: input.tier.category,
      p_min_followers: input.tier.minFollowers,
      p_name: input.customer.name,
      p_whatsapp: input.customer.whatsapp ?? "",
      p_document: input.customer.document,
      p_payment_method: input.paymentMethod,
      p_terms_version: terms?.version,
      p_terms_sha256: terms?.sha256,
      p_privacy_version: privacy?.version,
      p_privacy_sha256: privacy?.sha256,
      p_source: input.customer.source,
      p_referred_by: input.customer.referredBy,
      p_first_part_cents: input.firstPartCents,
      p_installments: null,
    });
    if (error) failFromPreorderRpc(error);
    return toOrder(data);
  }
}
