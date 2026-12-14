import { container } from "@/app/container";
import { getTagMessages } from "@/application/use-cases";
import type { TagMessages } from "@/domain/tag-message";
import { createTagSettingStore } from "./tag-setting-store";

// A página da conta lê daqui, e o painel atualiza na hora quando o Jota salva.
const store = createTagSettingStore(() => getTagMessages(container.store), "Falha ao carregar as mensagens das tags");

/** Mensagem de cada tag na descrição. Até chegarem (ou se falharem), a descrição sai sem elas. */
export function useTagMessages(): TagMessages {
  return store.use();
}

export const publishTagMessage = store.publish;
export const replaceTagMessages = store.replace;
