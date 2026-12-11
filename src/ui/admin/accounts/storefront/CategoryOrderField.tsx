import { ArrowDown, ArrowUp } from "lucide-react";
import { STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { orderedCategories } from "@/domain/storefront";
import { cn } from "@/ui/lib/cn";

interface CategoryOrderFieldProps {
  order: readonly StockCategory[];
  hidden: readonly StockCategory[];
  saving: boolean;
  onMove: (category: StockCategory, step: -1 | 1) => void;
}

const arrowButton =
  "grid size-9 place-items-center rounded-full border border-line-strong text-fog transition-colors hover:border-white/30 hover:text-white disabled:pointer-events-none disabled:opacity-30";

/** Ordem dos cards de tipo na vitrine: setas para subir e descer, salvando a cada toque. */
export function CategoryOrderField({ order, hidden, saving, onMove }: CategoryOrderFieldProps) {
  const categories = orderedCategories(order);
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-mist">Ordem na vitrine</legend>
      <ol className="mt-2 divide-y divide-line rounded-2xl border border-line">
        {categories.map((category, index) => {
          const label = STOCK_CATEGORY_LABEL[category];
          return (
            <li key={category} className="flex items-center gap-3 py-1.5 pr-1.5 pl-4">
              <span className="w-5 shrink-0 text-xs text-mist tabular-nums">{index + 1}</span>
              <span className={cn("min-w-0 flex-1 truncate text-sm text-white", hidden.includes(category) && "text-mist")}>
                {label}
                {hidden.includes(category) && <span className="ml-2 text-xs">(indisponível)</span>}
              </span>
              <button
                type="button"
                className={arrowButton}
                disabled={saving || index === 0}
                onClick={() => onMove(category, -1)}
                aria-label={`Subir ${label}`}
              >
                <ArrowUp aria-hidden className="size-4" />
              </button>
              <button
                type="button"
                className={arrowButton}
                disabled={saving || index === categories.length - 1}
                onClick={() => onMove(category, 1)}
                aria-label={`Descer ${label}`}
              >
                <ArrowDown aria-hidden className="size-4" />
              </button>
            </li>
          );
        })}
      </ol>
      <p className="mt-2 text-xs text-mist">Os cards aparecem no site nessa ordem, depois de “Todas as contas”. O Facebook só aparece quando tem conta disponível.</p>
    </fieldset>
  );
}
