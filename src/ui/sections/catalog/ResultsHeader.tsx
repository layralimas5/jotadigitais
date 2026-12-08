import { X } from "lucide-react";
import type { Ref } from "react";
import { Link } from "react-router-dom";

interface ResultsHeaderProps {
  ref?: Ref<HTMLDivElement>;
  /** O que a lista mostra: "Todas as contas", o tipo escolhido ou a rede. */
  title: string;
  /** Contas disponíveis na lista; nulo enquanto carrega. */
  availableCount: number | null;
  /** Busca da vitrine sem o tipo escolhido; nulo quando a lista já mostra todas. */
  clearSearch: string | null;
}

const countLabel = (count: number) => `${count} ${count === 1 ? "conta disponível" : "contas disponíveis"}`;

/**
 * Título da lista de contas. Tocar num card leva até aqui, então ele confirma o que foi escolhido e quantas tem.
 * A margem de rolagem desconta o cabeçalho do site e a barra de filtros, que ficam presos no topo.
 */
export function ResultsHeader({ ref, title, availableCount, clearSearch }: ResultsHeaderProps) {
  return (
    <div ref={ref} className="mt-6 flex scroll-mt-32 flex-wrap items-end justify-between gap-x-4 gap-y-2 sm:mt-8 lg:scroll-mt-20">
      <div className="min-w-0">
        <h2 id="contas-title" className="font-display text-lg font-semibold tracking-tight text-white sm:text-xl">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-mist" aria-live="polite">
          {availableCount === null ? "Carregando contas…" : countLabel(availableCount)}
        </p>
      </div>
      {clearSearch !== null && (
        <Link
          to={{ search: clearSearch }}
          replace
          className="inline-flex min-h-10 items-center gap-1.5 rounded-full border border-line-strong px-3.5 text-sm font-medium text-fog transition-colors hover:border-white/30 hover:text-white"
        >
          <X aria-hidden className="size-3.5" /> Ver todas
        </Link>
      )}
    </div>
  );
}
