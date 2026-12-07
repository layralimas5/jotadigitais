import { useMemo } from "react";
import type { Account } from "@/domain/account";
import { countAvailableByCategory, type StockCategory } from "@/domain/stock";
import { STOCK_ALERT_CATEGORY_LABEL, isStockAlertCategory, type StockAlertCategory } from "@/domain/stock-alert";
import { AccountKindsGuide } from "@/ui/components/account/AccountKindsGuide";
import { ReadyCheckoutLink } from "@/ui/components/ReadyCheckoutLink";
import { Reveal, RevealItem } from "@/ui/components/Reveal";
import { StockAlertButton } from "@/ui/components/stock-alert/StockAlertButton";
import type { AsyncState } from "@/ui/hooks/useAsync";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";
import { CategoryCard, type Availability } from "./CategoryCard";
import { shownCategories } from "./category-view";

type AvailableCounts = Readonly<Record<StockCategory, number>>;

/** No computador os cards viram grade: 4 colunas só quando fecham linhas cheias (4) ou quase (7); senão 3. */
const gridColumnsFor = (count: number) => (count === 4 || count >= 7 ? "lg:grid-cols-4" : "lg:grid-cols-3");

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
  selected: StockCategory | undefined;
  onSelect: (category: StockCategory) => void;
  alertPreset: readonly StockAlertCategory[];
  className?: string;
}

/**
 * "Escolha o tipo de conta" (chamado "Muito seco a parte da vitrine"): no lugar das etiquetas de estoque, um card por
 * tipo com o que ele é e quantas tem. No celular os cards correm de lado, para a lista de contas continuar perto.
 */
export function CategoryPicker({ stock, selected, onSelect, alertPreset, className }: CategoryPickerProps) {
  const copy = useSiteContent().catalogPage;
  const available = useMemo(() => (stock.status === "success" ? countAvailableByCategory(stock.data) : null), [stock]);
  const categories = shownCategories(copy.hiddenCategories, available);
  const availabilityOf = (category: StockCategory): Availability =>
    stock.status === "loading" ? "loading" : available ? available[category] : "unknown";

  return (
    <section aria-labelledby="tipos-title" className={className}>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
        <div>
          <h2 id="tipos-title" {...editable("catalogPage.categoriesTitle")} className="font-display text-lg font-semibold text-white sm:text-xl">
            {copy.categoriesTitle}
          </h2>
          <p {...editable("catalogPage.categoriesHint")} className="mt-1 text-sm text-mist">
            {copy.categoriesHint}
          </p>
        </div>
        <AccountKindsGuide />
      </div>

      <Reveal
        as="ul"
        stagger
        trigger="mount"
        className={cn(
          "-mx-4 mt-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 py-1 [scrollbar-width:thin] sm:-mx-6 sm:scroll-px-6 sm:px-6",
          "lg:mx-0 lg:grid lg:overflow-visible lg:p-0",
          gridColumnsFor(categories.length),
        )}
      >
        {categories.map((category) => (
          <RevealItem as="li" key={category} className="w-[15.5rem] shrink-0 snap-start lg:w-auto">
            <CategoryCard category={category} available={availabilityOf(category)} selected={selected === category} onSelect={() => onSelect(category)} />
          </RevealItem>
        ))}
      </Reveal>

      <StockActions available={available} categories={categories} alertPreset={alertPreset} />
    </section>
  );
}
