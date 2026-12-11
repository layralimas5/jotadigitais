import { Megaphone } from "lucide-react";
import { siteConfig } from "@/app/config";
import type { SiteContent } from "@/domain/site-content";
import { STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { isStorefrontClosed, moveCategory } from "@/domain/storefront";
import { ToggleField } from "../../components/FormControls";
import { CategoryOrderField } from "./CategoryOrderField";
import { ClosedNoticeEditor } from "./ClosedNoticeEditor";
import { HiddenCategoriesField } from "./HiddenCategoriesField";
import type { CatalogPage } from "./useStorefrontSettings";

const CATALOG_URL = `${siteConfig.url}/contas`;

/** Mensagem pronta para a comunidade: o WhatsApp abre o seletor de conversa (grupo não aceita envio por sistema). */
function communityPostUrl(content: SiteContent): string {
  const text = content.catalogPage.reopenMessage.replaceAll("{link}", CATALOG_URL);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function toggledCategories(hidden: readonly StockCategory[], category: StockCategory): StockCategory[] {
  return hidden.includes(category) ? hidden.filter((item) => item !== category) : [...hidden, category];
}

interface StorefrontAdjustmentsProps {
  content: SiteContent;
  page: CatalogPage;
  saving: boolean;
  onUpdate: (patch: Partial<CatalogPage>, successMessage: string) => void;
}

/** O que fica atrás de "Ajustar vitrine": ordem e tipos no site, aviso de fora de estoque, lista de espera e aviso à comunidade. */
export function StorefrontAdjustments({ content, page, saving, onUpdate }: StorefrontAdjustmentsProps) {
  const closed = isStorefrontClosed(page);
  return (
    <div className="space-y-3 border-t border-line pt-3">
      <p className="text-xs text-mist">Desligue “Mostrar as contas no site” quando acabar o estoque ou antes de lançar uma remessa nova.</p>
      {!page.closed && (
        <CategoryOrderField
          order={page.categoryOrder}
          hidden={page.hiddenCategories}
          saving={saving}
          onMove={(category, step) =>
            onUpdate(
              { categoryOrder: moveCategory(page.categoryOrder, category, step) },
              `${STOCK_CATEGORY_LABEL[category]} ${step < 0 ? "subiu" : "desceu"} na vitrine.`,
            )
          }
        />
      )}
      {!page.closed && (
        <HiddenCategoriesField
          hidden={page.hiddenCategories}
          order={page.categoryOrder}
          saving={saving}
          onToggle={(category, shown) =>
            onUpdate(
              { hiddenCategories: toggledCategories(page.hiddenCategories, category) },
              `${STOCK_CATEGORY_LABEL[category]}: ${shown ? "fora da vitrine" : "de volta na vitrine"}.`,
            )
          }
        />
      )}
      <ClosedNoticeEditor page={page} saving={saving} onSave={(patch) => onUpdate(patch, "Aviso de fora de estoque salvo.")} />
      <ToggleField
        label="Lista de espera (“Me avise quando chegar”)"
        description="Desligada, os botões de “Me avise” somem do site. Os cadastros que já existem continuam em Lista de espera."
        checked={page.waitlist}
        onChange={(waitlist) => onUpdate({ waitlist }, waitlist ? "Lista de espera ligada no site." : "Lista de espera fora do site.")}
      />
      {!closed && (
        <a
          href={communityPostUrl(content)}
          target="_blank"
          rel="noreferrer"
          className="inline-flex items-center gap-2 text-sm font-medium text-electric underline-offset-4 hover:underline"
        >
          <Megaphone aria-hidden className="size-4" /> Avisar a comunidade que chegou remessa nova
        </a>
      )}
    </div>
  );
}
