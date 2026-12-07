import { ChevronLeft, ChevronRight } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/ui/lib/cn";
import { PAGE_SIZES, isPageSize, pageSlots } from "../lib/pagination";
import type { Noun } from "../lib/use-bulk-delete";
import type { PaginationState } from "../lib/use-pagination";
import { FilterSelect, type FilterOption } from "./FilterSelect";

const PAGE_SIZE_OPTIONS: readonly FilterOption<string>[] = PAGE_SIZES.map((size) => ({
  value: String(size),
  label: `${size} por página`,
}));

const pageButton =
  "grid h-9 min-w-9 place-items-center rounded-full px-2 text-sm font-semibold tabular-nums transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric";

function StepButton({ label, disabled, onClick, children }: { label: string; disabled: boolean; onClick: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      disabled={disabled}
      onClick={onClick}
      className={cn(pageButton, "border border-line-strong text-fog hover:border-white/25 hover:text-white disabled:pointer-events-none disabled:opacity-35")}
    >
      {children}
    </button>
  );
}

function PageNumbers({ page, pageCount, goTo }: Pick<PaginationState, "page" | "pageCount" | "goTo">) {
  return (
    <ol className="hidden items-center gap-1 sm:flex">
      {pageSlots(page, pageCount).map((slot) =>
        typeof slot === "number" ? (
          <li key={slot}>
            <button
              type="button"
              aria-label={`Página ${slot}`}
              aria-current={slot === page ? "page" : undefined}
              onClick={() => goTo(slot)}
              className={cn(pageButton, slot === page ? "bg-electric text-ink" : "text-fog hover:bg-white/[0.06] hover:text-white")}
            >
              {slot}
            </button>
          </li>
        ) : (
          <li key={slot} aria-hidden className="grid h-9 w-6 place-items-center text-mist">
            …
          </li>
        ),
      )}
    </ol>
  );
}

interface PaginationProps {
  pagination: PaginationState;
  noun: Noun;
}

/**
 * Rodapé das listas do painel: em que parte da lista você está, quantos mostrar por página e a navegação.
 * Some quando tudo cabe na menor página.
 */
export function Pagination({ pagination, noun }: PaginationProps) {
  const { page, pageCount, pageSize, total, from, to, goTo, setPageSize } = pagination;
  if (total <= PAGE_SIZES[0]) return null;

  const onSizeChange = (value: string) => {
    const size = Number(value);
    if (isPageSize(size)) setPageSize(size);
  };

  return (
    <nav
      aria-label={`Páginas da lista de ${noun.many}`}
      // No celular, o espaço de baixo tira as setas de debaixo do botão flutuante (Fab).
      className="flex flex-col gap-3 border-t border-line pt-4 max-md:pb-14 sm:flex-row sm:items-center sm:justify-between"
    >
      <div className="flex items-center justify-between gap-3 sm:justify-start">
        <p aria-live="polite" className="text-sm text-mist tabular-nums">
          <span className="text-fog">
            {from}–{to}
          </span>{" "}
          de {total} {total === 1 ? noun.one : noun.many}
        </p>
        <FilterSelect
          label="Itens por página"
          value={String(pageSize)}
          options={PAGE_SIZE_OPTIONS}
          onChange={onSizeChange}
          placement="top"
          className="w-40 shrink-0"
        />
      </div>
      {pageCount > 1 && (
        <div className="flex items-center justify-between gap-2 sm:justify-end">
          <StepButton label="Página anterior" disabled={page === 1} onClick={() => goTo(page - 1)}>
            <ChevronLeft aria-hidden className="size-4" />
          </StepButton>
          <p className="text-sm text-fog tabular-nums sm:hidden">
            Página <span className="font-semibold text-white">{page}</span> de {pageCount}
          </p>
          <PageNumbers page={page} pageCount={pageCount} goTo={goTo} />
          <StepButton label="Próxima página" disabled={page === pageCount} onClick={() => goTo(page + 1)}>
            <ChevronRight aria-hidden className="size-4" />
          </StepButton>
        </div>
      )}
    </nav>
  );
}
