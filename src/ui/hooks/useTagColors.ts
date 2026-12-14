import { container } from "@/app/container";
import { getTagColors } from "@/application/use-cases";
import type { TagColors } from "@/domain/tag-color";
import { createTagSettingStore } from "./tag-setting-store";

// Os cards da vitrine leem daqui, e o painel atualiza na hora quando o Jota salva.
const store = createTagSettingStore(() => getTagColors(container.store), "Falha ao carregar as cores das tags");

/** Cores das tags. Até chegarem (ou se falharem), as tags ficam com o visual padrão. */
export function useTagColors(): TagColors {
  return store.use();
}

export const publishTagColor = store.publish;
export const replaceTagColors = store.replace;
