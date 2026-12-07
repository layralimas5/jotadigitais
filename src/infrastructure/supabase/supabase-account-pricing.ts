import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AdminAccountPricingRepository } from "@/application/ports";
import type { AccountPricingRule, AccountPricingRuleData } from "@/domain/account-pricing";
import { PricingTierTakenError } from "@/domain/errors";
import { PLATFORMS } from "@/domain/platform";
import { platformOfStockCategory, STOCK_CATEGORIES } from "@/domain/stock";
import { fail } from "./supabase-repositories";

const UNIQUE_VIOLATION = "23505";

const COLUMNS = "id, platform, category, min_followers, price_cents, active";

const rowSchema = z.object({
  id: z.string(),
  platform: z.enum(PLATFORMS),
  category: z.enum(STOCK_CATEGORIES),
  min_followers: z.number().int(),
  price_cents: z.number().int(),
  active: z.boolean(),
});

function toRule(raw: unknown): AccountPricingRule {
  const row = rowSchema.parse(raw);
  return {
    id: row.id,
    platform: row.platform,
    category: row.category,
    minFollowers: row.min_followers,
    price: row.price_cents,
    active: row.active,
  };
}

const toRow = (data: AccountPricingRuleData) => ({
  platform: platformOfStockCategory(data.category),
  category: data.category,
  min_followers: data.minFollowers,
  price_cents: data.price,
  active: data.active,
});

/** Tabela `account_pricing_rules`: só quem tem acesso a Contas lê e grava (o site nunca lê). */
export class SupabaseAccountPricingRepository implements AdminAccountPricingRepository {
  constructor(private readonly client: SupabaseClient) {}

  async listAll(): Promise<AccountPricingRule[]> {
    const { data, error } = await this.client.from("account_pricing_rules").select(COLUMNS);
    if (error) fail(error);
    return (data ?? []).map(toRule);
  }

  async create(data: AccountPricingRuleData): Promise<AccountPricingRule> {
    const { data: row, error } = await this.client.from("account_pricing_rules").insert(toRow(data)).select(COLUMNS).single();
    if (error?.code === UNIQUE_VIOLATION) throw new PricingTierTakenError();
    if (error) fail(error);
    return toRule(row);
  }

  async update(id: string, data: AccountPricingRuleData): Promise<AccountPricingRule> {
    const { data: row, error } = await this.client
      .from("account_pricing_rules")
      .update(toRow(data))
      .eq("id", id)
      .select(COLUMNS)
      .single();
    if (error?.code === UNIQUE_VIOLATION) throw new PricingTierTakenError();
    if (error) fail(error);
    return toRule(row);
  }

  async remove(id: string): Promise<void> {
    const { error } = await this.client.from("account_pricing_rules").delete().eq("id", id);
    if (error) fail(error);
  }
}
