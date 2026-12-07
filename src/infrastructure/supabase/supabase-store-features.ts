import type { SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { AdminStoreFeatureRepository } from "@/application/ports";
import { DEFAULT_STORE_FEATURES, type StoreFeatures } from "@/domain/store-features";
import { fail } from "./supabase-repositories";

const FEATURE_COLUMNS = "supplier_partners_enabled";

const rowSchema = z.object({ supplier_partners_enabled: z.boolean() });

const toStoreFeatures = (raw: unknown): StoreFeatures => ({ supplierPartners: rowSchema.parse(raw).supplier_partners_enabled });

/** Colunas `*_enabled` da linha única de `store_settings` (id = true). Grava quem tem a área Site (o admin sempre tem). */
export class SupabaseStoreFeatureRepository implements AdminStoreFeatureRepository {
  constructor(private readonly client: SupabaseClient) {}

  async get(): Promise<StoreFeatures> {
    const { data, error } = await this.client.from("store_settings").select(FEATURE_COLUMNS).eq("id", true).maybeSingle();
    if (error) fail(error);
    return data ? toStoreFeatures(data) : DEFAULT_STORE_FEATURES;
  }

  async save(features: StoreFeatures): Promise<StoreFeatures> {
    const { data, error } = await this.client
      .from("store_settings")
      .update({ supplier_partners_enabled: features.supplierPartners })
      .eq("id", true)
      .select(FEATURE_COLUMNS)
      .single();
    if (error) fail(error);
    return toStoreFeatures(data);
  }
}
