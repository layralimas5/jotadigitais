import { Check } from "lucide-react";
import { STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { orderedCategories } from "@/domain/storefront";
import { cn } from "@/ui/lib/cn";

interface HiddenCategoriesFieldProps {
  hidden: readonly StockCategory[];
  /** Mesma ordem da vitrine, para os botões baterem com a lista de cima. */
  order: readonly StockCategory[];
  saving: boolean;
  onToggle: (category: StockCategory, shown: boolean) => void;
}

/** Os tipos de estoque que aparecem no site: tocar tira o tipo da vitrine ou devolve. */
export function HiddenCategoriesField({ hidden, order, saving, onToggle }: HiddenCategoriesFieldProps) {
  return (
    <fieldset>
      <legend className="text-xs font-semibold text-mist">Tipos na vitrine (toque para tirar ou voltar)</legend>
      <div className="mt-2 flex flex-wrap gap-2">
        {orderedCategories(order).map((category) => {
          const shown = !hidden.includes(category);
          return (
            <button
              key={category}
              type="button"
              aria-pressed={shown}
              disabled={saving}
              onClick={() => onToggle(category, shown)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition-colors disabled:opacity-60",
                shown ? "border-electric/40 bg-electric/10 text-white" : "border-line-strong text-mist line-through",
              )}
            >
              {shown && <Check aria-hidden className="size-3.5 text-electric" />}
              {STOCK_CATEGORY_LABEL[category]}
            </button>
          );
        })}
      </div>
      <p className="mt-2 text-xs text-mist">Tipo desligado aparece no site como “Indisponível no momento”, e as contas dele ficam escondidas.</p>
    </fieldset>
  );
}
