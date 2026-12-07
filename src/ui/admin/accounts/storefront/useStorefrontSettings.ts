import { getSiteContent, saveSiteContent } from "@/application/admin-use-cases";
import type { SiteContent } from "@/domain/site-content";
import { useAdminQuery, useMutation } from "../../hooks";
import { useToast } from "../../toast";

export type CatalogPage = SiteContent["catalogPage"];

export type StorefrontSettings =
  | { status: "loading" }
  | { status: "error"; retry: () => void }
  | {
      status: "ready";
      content: SiteContent;
      page: CatalogPage;
      saving: boolean;
      /** Salva a mudança na página de contas do site e confirma com `successMessage`. */
      update: (patch: Partial<CatalogPage>, successMessage: string) => Promise<void>;
    };

/** Configuração da vitrine (página de contas do site): lê, salva e avisa o Jota do resultado. */
export function useStorefrontSettings(): StorefrontSettings {
  const content = useAdminQuery(getSiteContent, "site-content:storefront");
  const save = useMutation(saveSiteContent);
  const toast = useToast();

  if (content.status === "loading") return { status: "loading" };
  if (content.status === "error") return { status: "error", retry: content.reload };

  const page = content.data.catalogPage;
  const update = async (patch: Partial<CatalogPage>, successMessage: string) => {
    const saved = await save.run({ ...content.data, catalogPage: { ...page, ...patch } });
    if (!saved) {
      toast.show("Não deu para salvar. Tente de novo.", "error");
      return;
    }
    content.reload();
    toast.show(successMessage);
  };

  return { status: "ready", content: content.data, page, saving: save.pending, update };
}
