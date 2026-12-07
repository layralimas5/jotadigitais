import { Megaphone, Store } from "lucide-react";
import { siteConfig } from "@/app/config";
import type { SiteContent } from "@/domain/site-content";
import { STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { isStorefrontClosed } from "@/domain/storefront";
import { cn } from "@/ui/lib/cn";
import { ToggleField } from "../components/FormControls";
import { ClosedNoticeEditor } from "./storefront/ClosedNoticeEditor";
import { HiddenCategoriesField } from "./storefront/HiddenCategoriesField";
import { useStorefrontSettings } from "./storefront/useStorefrontSettings";

const CATALOG_URL = `${siteConfig.url}/contas`;

/** Mensagem pronta para a comunidade: o WhatsApp abre o seletor de conversa (grupo não aceita envio por sistema). */
function communityPostUrl(content: SiteContent): string {
  const text = content.catalogPage.reopenMessage.replaceAll("{link}", CATALOG_URL);
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
}

function toggledCategories(hidden: readonly StockCategory[], category: StockCategory): StockCategory[] {
  return hidden.includes(category) ? hidden.filter((item) => item !== category) : [...hidden, category];
}

/**
 * Chamados do Jota: desligar a vitrine entre uma remessa e outra (ou só alguns tipos de estoque), avisar a comunidade
 * quando voltar e ligar ou desligar a lista de espera ("Me avise").
 */
export function StorefrontSwitch() {
  const settings = useStorefrontSettings();

  if (settings.status !== "ready") return null;
  const { content, page, saving, update } = settings;
  const closed = isStorefrontClosed(page);

  return (
    <section
      aria-label="Vitrine do site"
      className={cn("space-y-3 rounded-2xl border p-4", closed ? "border-pink/40 bg-pink/[0.06]" : "border-line-strong bg-surface")}
    >
      <div className="flex items-start gap-3">
        <Store aria-hidden className={cn("mt-0.5 size-5 shrink-0", closed ? "text-pink" : "text-emerald-300")} />
        <p className="text-sm text-fog">
          {closed ? (
            <>
              <strong className="text-white">Vitrine desligada.</strong> Nenhuma conta aparece no site; o cliente vê “{page.closedTitle}”.
            </>
          ) : page.hiddenCategories.length > 0 ? (
            <>
              <strong className="text-white">Vitrine ligada em parte.</strong> Fora do site:{" "}
              {page.hiddenCategories.map((category) => STOCK_CATEGORY_LABEL[category]).join(", ")}.
            </>
          ) : (
            <>
              <strong className="text-white">Vitrine ligada.</strong> As contas disponíveis aparecem no site.
            </>
          )}
        </p>
      </div>
      <ToggleField
        label="Mostrar as contas no site"
        description="Desligue quando acabar o estoque ou antes de lançar uma remessa nova."
        checked={!page.closed}
        onChange={(open) =>
          void update({ closed: !open }, open ? "Vitrine ligada: as contas já aparecem no site." : "Vitrine desligada: o site mostra o aviso de estoque.")
        }
      />
      {!page.closed && (
        <HiddenCategoriesField
          hidden={page.hiddenCategories}
          saving={saving}
          onToggle={(category, shown) =>
            void update(
              { hiddenCategories: toggledCategories(page.hiddenCategories, category) },
              `${STOCK_CATEGORY_LABEL[category]}: ${shown ? "fora da vitrine" : "de volta na vitrine"}.`,
            )
          }
        />
      )}
      <ClosedNoticeEditor page={page} saving={saving} onSave={(patch) => void update(patch, "Aviso de fora de estoque salvo.")} />
      <ToggleField
        label="Lista de espera (“Me avise quando chegar”)"
        description="Desligada, os botões de “Me avise” somem do site. Os cadastros que já existem continuam em Lista de espera."
        checked={page.waitlist}
        onChange={(waitlist) => void update({ waitlist }, waitlist ? "Lista de espera ligada no site." : "Lista de espera fora do site.")}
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
    </section>
  );
}
