import type { AdminStoreFeatureRepository } from "@/application/ports";
import { DEFAULT_STORE_FEATURES, type StoreFeatures } from "@/domain/store-features";
import { simulateLatency, type DemoDatabase } from "./demo-database";

export class DemoStoreFeatureRepository implements AdminStoreFeatureRepository {
  constructor(private readonly db: DemoDatabase) {}

  async get(): Promise<StoreFeatures> {
    return { ...DEFAULT_STORE_FEATURES, ...this.db.read().storeFeatures };
  }

  async save(features: StoreFeatures): Promise<StoreFeatures> {
    await simulateLatency();
    return this.db.write((state) => {
      state.storeFeatures = features;
      return features;
    });
  }
}
