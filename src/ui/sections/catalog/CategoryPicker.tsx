import { useMemo } from "react";
import type { Account } from "@/domain/account";
import type { CatalogCard } from "@/domain/site-content";
import { countAvailableByCategory, platformOfStockCategory, type StockCategory } from "@/domain/stock";
import { STOCK_ALERT_CATEGORY_LABEL, isStockAlertCategory, type StockAlertCategory } from "@/domain/stock-alert";
import { orderedCategories, storefrontCategories, unavailableCategories } from "@/domain/storefront";
import { AccountKindsGuide } from "@/ui/components/account/AccountKindsGuide";
import { ReadyCheckoutLink } from "@/ui/components/ReadyCheckoutLink";
import { Reveal, RevealItem } from "@/ui/components/Reveal";
import { StockAlertButton } from "@/ui/components/stock-alert/StockAlertButton";
import type { AsyncState } from "@/ui/hooks/useAsync";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";
import { CatalogCardLink, UnavailableCatalogCard, type Availability } from "./CatalogCardLink";

type AvailableCounts = Readonly<Record<StockCategory, number>>;

interface GridLayout {
  /** Colunas do tablet em diante; no celular são sempre duas. */
  columns: string;
  /** Onde "Todas as contas" ocupa duas colunas para fechar as linhas sem buraco. */
  wideAll: string;
}

/** Grade de cards por quantidade, sempre com linhas cheias. Com todos os tipos (8 cards) ficam duas linhas de 4. */
const GRID_LAYOUTS: Readonly<Record<number, GridLayout>> = {
  1: { columns: "grid-cols-1 sm:max-w-sm", wideAll: "" },
  2: { columns: "", wideAll: "" },
  3: { columns: "md:grid-cols-3", wideAll: "max-md:col-span-2" },
  4: { columns: "md:grid-cols-4", wideAll: "" },
  5: { columns: "md:grid-cols-3 lg:grid-cols-5", wideAll: "max-lg:col-span-2" },
  6: { columns: "md:grid-cols-3", wideAll: "" },
  7: { columns: "md:grid-cols-4", wideAll: "col-span-2" },
};

const gridLayoutFor = (count: number): GridLayout => GRID_LAYOUTS[count] ?? { columns: "md:grid-cols-4", wideAll: "" };

/** Todas as contas disponíveis; sem a contagem, o estado dela. */
function totalOf(stock: AsyncState<Account[]>): Availability {
  if (stock.status === "loading") return "loading";
  if (stock.status === "error") return "unknown";
  return stock.data.filter((account) => account.status === "available").length;
}

interface StockActionsProps {
  available: AvailableCounts | null;
  categories: readonly StockCategory[];
  alertPreset: readonly StockAlertCategory[];
}

/**
 * "Me avise" e "Deixar meus dados prontos" abaixo dos cards. Com tipo esgotado, o "Me avise" já abre com ele marcado,
 * para o cliente saber que a loja vende e só falta repor.
 */
function StockActions({ available, categories, alertPreset }: StockActionsProps) {
  const { soldOutButton, soldOutOneButton } = useSiteContent().catalogPage;
  const soldOut = available ? categories.filter(isStockAlertCategory).filter((category) => available[category] === 0) : [];
  const [onlySoldOut] = soldOut.length === 1 ? soldOut : [];

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      {soldOut.length > 0 ? (
        <StockAlertButton
          initial={soldOut}
          label={onlySoldOut ? soldOutOneButton.replaceAll("{tipo}", STOCK_ALERT_CATEGORY_LABEL[onlySoldOut]) : soldOutButton}
          editPath={onlySoldOut ? "catalogPage.soldOutOneButton" : "catalogPage.soldOutButton"}
        />
      ) : (
        <StockAlertButton initial={alertPreset} />
      )}
      <ReadyCheckoutLink />
    </div>
  );
}

interface CategoryPickerProps {
  /** Estoque inteiro, sem os filtros: a contagem de cada tipo não muda ao filtrar a lista. */
  stock: AsyncState<Account[]>;
  /** Card marcado; nulo quando a lista mostra uma fatia que nenhum card representa. */
  selected: CatalogCard | null;
  searchFor: (card: CatalogCard) => string;
  onPick: () => void;
  alertPreset: readonly StockAlertCategory[];
  className?: string;
}

/**
 * "Escolha o tipo de conta" (chamado "Muito seco a parte da vitrine"): um card com todas as contas e um por tipo de
 * estoque, com o que ele é e quantas tem. Tocar num card mostra só aquele tipo na lista.
 */
export function CategoryPicker({ stock, selected, searchFor, onPick, alertPreset, className }: CategoryPickerProps) {
  const copy = useSiteContent().catalogPage;
  const available = useMemo(() => (stock.status === "success" ? countAvailableByCategory(stock.data) : null), [stock]);
  const categories = storefrontCategories(copy.hiddenCategories, available, copy.categoryOrder);
  const unavailable = unavailableCategories(copy.hiddenCategories, copy.categoryOrder);
  // Desligado ou não, cada tipo fica no lugar que o Jota escolheu.
  const typeCards = orderedCategories(copy.categoryOrder).filter((category) => categories.includes(category) || unavailable.includes(category));
  const layout = gridLayoutFor(1 + typeCards.length);
  const showsTikTokTypes = categories.some((category) => platformOfStockCategory(category) === "tiktok");
  const availabilityOf = (card: CatalogCard): Availability => {
    if (card === "all") return totalOf(stock);
    if (stock.status === "loading") return "loading";
    return available ? available[card] : "unknown";
  };

  return (
    <section aria-labelledby="tipos-title" className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div className="max-w-xl">
          <h2 id="tipos-title" {...editable("catalogPage.categoriesTitle")} className="font-display text-xl font-semibold tracking-tight text-white sm:text-2xl">
            {copy.categoriesTitle}
          </h2>
          <p {...editable("catalogPage.categoriesHint")} className="mt-1.5 text-sm leading-relaxed text-pretty text-mist">
            {copy.categoriesHint}
          </p>
        </div>
        {showsTikTokTypes && <AccountKindsGuide />}
      </div>

      <Reveal as="ul" stagger trigger="mount" className={cn("mt-5 grid grid-cols-2 gap-2.5 sm:gap-3", layout.columns)}>
        {(["all", ...typeCards] as const).map((card) => (
          <RevealItem as="li" key={card} className={card === "all" ? layout.wideAll : undefined}>
            {card !== "all" && unavailable.includes(card) ? (
              <UnavailableCatalogCard card={card} />
            ) : (
              <CatalogCardLink card={card} available={availabilityOf(card)} selected={selected === card} search={searchFor(card)} onPick={onPick} />
            )}
          </RevealItem>
        ))}
      </Reveal>

      <StockActions available={available} categories={categories} alertPreset={alertPreset} />
    </section>
  );
}
