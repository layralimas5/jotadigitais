import type { StoreFeatures } from "@/domain/store-features";
import type { AdminDeps } from "./admin-use-cases";
import { parseOrThrow, storeFeaturesSchema } from "./schemas";

type FeatureDeps = Pick<AdminDeps, "features">;

export function getStoreFeatures(deps: FeatureDeps): Promise<StoreFeatures> {
  return deps.features.get();
}

/** Liga ou desliga um recurso. Só muda o que o painel mostra: contas, parceiros e comissões ficam como estão. */
export function saveStoreFeatures(deps: FeatureDeps, raw: unknown): Promise<StoreFeatures> {
  return deps.features.save(parseOrThrow(storeFeaturesSchema, raw));
}
