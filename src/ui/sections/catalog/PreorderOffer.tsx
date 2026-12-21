import { ArrowRight, CalendarClock } from "lucide-react";
import { Link } from "react-router-dom";
import { formatBRL } from "@/domain/money";
import { PREORDER_DEADLINE_DAYS, preorderRangeLabel, type PreorderTier } from "@/domain/preorder";
import type { CatalogCard } from "@/domain/site-content";
import { usePreorderOptions } from "@/ui/hooks/useStore";
import { audienceLabel } from "@/ui/lib/account-presenter";

export const preorderPath = (tier: Pick<PreorderTier, "category" | "minFollowers">) => `/encomenda/${tier.category}/${tier.minFollowers}`;

function TierLine({ tier }: { tier: PreorderTier }) {
  const range = preorderRangeLabel(tier, audienceLabel(tier).toLowerCase());
  if (tier.openSlots <= 0) {
    return (
      <li className="flex items-center justify-between gap-3 rounded-xl border border-line px-4 py-3 text-sm text-mist">
        <span className="min-w-0">{range}</span>
        <span className="shrink-0 text-xs">Vagas esgotadas</span>
      </li>
    );
  }
  return (
    <li>
      <Link
        to={preorderPath(tier)}
        className="flex items-center justify-between gap-3 rounded-xl border border-line-strong bg-surface/70 px-4 py-3 text-sm text-white transition-colors hover:border-electric focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
      >
        <span className="min-w-0">{range}</span>
        <span className="flex shrink-0 items-center gap-2 font-semibold tabular-nums">
          {formatBRL(tier.price)} <ArrowRight aria-hidden className="size-4 text-electric" />
        </span>
      </Link>
    </li>
  );
}

/**
 * "Garantir a próxima" no tipo escolhido: as faixas sem conta no estoque que aceitam encomenda. Some com a encomenda
 * desligada, no "Todas" e nos tipos sem faixa na tabela de preços.
 */
export function PreorderOffer({ card }: { card: CatalogCard | null }) {
  const options = usePreorderOptions();
  if (card === null || card === "all" || options.status !== "success") return null;
  const tiers = options.data.filter((tier) => tier.category === card);
  if (tiers.length === 0) return null;

  return (
    <section aria-labelledby="encomenda-title" className="mt-5 rounded-2xl border border-line bg-white/[0.02] p-4 sm:p-5">
      <h3 id="encomenda-title" className="flex items-center gap-2 font-display text-base font-semibold text-white">
        <CalendarClock aria-hidden className="size-5 text-electric" /> Garantir a próxima
      </h3>
      <p className="mt-1 text-sm text-mist">
        Pague agora e receba a primeira conta que chegar na faixa, em até {PREORDER_DEADLINE_DAYS} dias. Se não chegar, você escolhe:
        dinheiro de volta ou crédito na loja.
      </p>
      <ul className="mt-4 grid gap-2 sm:grid-cols-2">
        {tiers.map((tier) => (
          <TierLine key={tier.minFollowers} tier={tier} />
        ))}
      </ul>
    </section>
  );
}
