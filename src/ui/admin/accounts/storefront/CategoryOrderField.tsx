import { Reorder, useDragControls, useReducedMotion } from "framer-motion";
import { GripVertical } from "lucide-react";
import { useEffect, useState, type KeyboardEvent, type PointerEvent } from "react";
import { STOCK_CATEGORY_LABEL, type StockCategory } from "@/domain/stock";
import { moveCategory, orderedCategories } from "@/domain/storefront";
import { cn } from "@/ui/lib/cn";

interface CategoryOrderFieldProps {
  order: readonly StockCategory[];
  hidden: readonly StockCategory[];
  saving: boolean;
  /** Ordem nova, salva quando o Jota solta o tipo (ou a cada seta do teclado). */
  onSave: (order: StockCategory[]) => void;
}

interface CategoryRowProps {
  category: StockCategory;
  position: number;
  total: number;
  unavailable: boolean;
  disabled: boolean;
  onDrop: () => void;
  onKeyboardMove: (step: -1 | 1) => void;
}

function CategoryRow({ category, position, total, unavailable, disabled, onDrop, onKeyboardMove }: CategoryRowProps) {
  const controls = useDragControls();
  const reduceMotion = useReducedMotion();
  const label = STOCK_CATEGORY_LABEL[category];

  // No computador a linha inteira arrasta; no celular só a alça, para a lista não prender a rolagem da página.
  const startFromRow = (event: PointerEvent<HTMLLIElement>) => {
    if (!disabled && event.pointerType === "mouse" && event.button === 0) controls.start(event);
  };
  const startFromHandle = (event: PointerEvent<HTMLButtonElement>) => {
    event.stopPropagation();
    if (!disabled) controls.start(event);
  };
  const onHandleKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (event.key === "ArrowUp") onKeyboardMove(-1);
    else if (event.key === "ArrowDown") onKeyboardMove(1);
    else return;
    event.preventDefault();
  };

  return (
    <Reorder.Item
      value={category}
      dragListener={false}
      dragControls={controls}
      onDragEnd={onDrop}
      onPointerDown={startFromRow}
      transition={reduceMotion ? { duration: 0 } : { type: "spring", stiffness: 500, damping: 42 }}
      whileDrag={{ scale: 1.02, zIndex: 10, boxShadow: "0 18px 40px -16px rgb(0 0 0 / 0.9)" }}
      className={cn(
        "relative flex items-center gap-3 border-b border-line bg-surface py-2 pr-4 pl-1.5 select-none last:border-b-0",
        !disabled && "md:cursor-grab md:active:cursor-grabbing",
      )}
    >
      <button
        type="button"
        disabled={disabled}
        onPointerDown={startFromHandle}
        onKeyDown={onHandleKeyDown}
        aria-label={`Mudar a posição de ${label}, hoje ${position} de ${total}. Use as setas para cima e para baixo.`}
        title="Segure e arraste para mudar de lugar"
        className="grid size-9 shrink-0 touch-none place-items-center rounded-full text-mist transition-colors hover:text-white disabled:opacity-40"
      >
        <GripVertical aria-hidden className="size-4" />
      </button>
      <span className="w-4 shrink-0 text-xs text-mist tabular-nums">{position}</span>
      <span className={cn("min-w-0 flex-1 truncate text-sm", unavailable ? "text-mist" : "text-white")}>
        {label}
        {unavailable && <span className="ml-2 text-xs">(indisponível)</span>}
      </span>
    </Reorder.Item>
  );
}

/** Ordem dos cards de tipo na vitrine: o Jota arrasta cada tipo para onde quiser e a ordem salva ao soltar. */
export function CategoryOrderField({ order, hidden, saving, onSave }: CategoryOrderFieldProps) {
  const savedKey = orderedCategories(order).join(",");
  const [draft, setDraft] = useState(() => orderedCategories(order));
  // A ordem salva mudou (gravou ou recarregou): a lista volta a refletir o que está no site.
  useEffect(() => setDraft(orderedCategories(order)), [order]);

  const saveIfChanged = (next: StockCategory[]) => {
    if (next.join(",") !== savedKey) onSave(next);
  };

  return (
    <fieldset>
      <legend className="text-xs font-semibold text-mist">Ordem na vitrine (segure e arraste)</legend>
      <Reorder.Group axis="y" values={draft} onReorder={setDraft} className="mt-2 overflow-hidden rounded-2xl border border-line">
        {draft.map((category, index) => (
          <CategoryRow
            key={category}
            category={category}
            position={index + 1}
            total={draft.length}
            unavailable={hidden.includes(category)}
            disabled={saving}
            onDrop={() => saveIfChanged(draft)}
            onKeyboardMove={(step) => {
              const next = moveCategory(draft, category, step);
              setDraft(next);
              saveIfChanged(next);
            }}
          />
        ))}
      </Reorder.Group>
      <p className="mt-2 text-xs text-mist">Os cards aparecem no site nessa ordem, depois de “Todas as contas”. O Facebook só aparece quando tem conta disponível.</p>
    </fieldset>
  );
}
