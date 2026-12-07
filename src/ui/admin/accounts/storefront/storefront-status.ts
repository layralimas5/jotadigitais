import type { SiteContent } from "@/domain/site-content";
import { STOCK_CATEGORY_LABEL } from "@/domain/stock";
import { isStorefrontClosed } from "@/domain/storefront";

type StorefrontPage = Pick<SiteContent["catalogPage"], "closed" | "hiddenCategories" | "closedTitle">;

/** `off` e `partial` pedem atenção: o cliente não vê todo o estoque. */
export type StorefrontTone = "on" | "partial" | "off";

export interface StorefrontStatus {
  tone: StorefrontTone;
  headline: string;
  detail: string;
}

/** O resumo de uma linha do painel da vitrine. */
export function storefrontStatusOf(page: StorefrontPage): StorefrontStatus {
  if (isStorefrontClosed(page)) {
    return { tone: "off", headline: "Vitrine desligada", detail: `nenhuma conta aparece no site; o cliente vê “${page.closedTitle}”` };
  }
  if (page.hiddenCategories.length > 0) {
    const hidden = page.hiddenCategories.map((category) => STOCK_CATEGORY_LABEL[category]).join(", ");
    return { tone: "partial", headline: "Vitrine ligada em parte", detail: `fora: ${hidden}` };
  }
  return { tone: "on", headline: "Vitrine ligada", detail: "as contas disponíveis aparecem no site" };
}
