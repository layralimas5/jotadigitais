import { ArrowRight, Check } from "lucide-react";
import { useId } from "react";
import { platformOfStockCategory, type StockCategory } from "@/domain/stock";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { TikTokGlyph } from "@/ui/components/TikTokGlyph";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";
import { CATEGORY_VIEW } from "./category-view";

/** Disponíveis agora; "loading" enquanto o estoque carrega e "unknown" se ele não carregou. */
export type Availability = number | "loading" | "unknown";

function CategoryIcon({ category, muted }: { category: StockCategory; muted: boolean }) {
  const { icon: Icon } = CATEGORY_VIEW[category];
  return (
    <span
      className={cn(
        "pulse-icon relative grid size-10 shrink-0 place-items-center rounded-xl border border-white/10 bg-ink",
        muted ? "text-mist" : "text-electric",
      )}
    >
      {Icon ? <Icon aria-hidden className="size-5" /> : <PlatformGlyph platform={platformOfStockCategory(category)} className="size-5" />}
      {/* Nos tipos de TikTok o ícone diz o tipo; o selinho diz a rede. */}
      {Icon && (
        <span aria-hidden className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-white text-ink ring-2 ring-night">
          <TikTokGlyph className="size-3" />
        </span>
      )}
    </span>
  );
}

/** Altura fixa nos três estados: a contagem chega depois e não empurra nada. */
function AvailabilityLine({ available }: { available: Availability }) {
  if (available === "loading") {
    return (
      <span className="flex h-4 items-center">
        <span aria-hidden className="h-2.5 w-20 rounded-full bg-white/[0.08] motion-safe:animate-pulse" />
        <span className="sr-only">Carregando quantas tem</span>
      </span>
    );
  }
  if (available === "unknown") return <span className="flex h-4 items-center text-xs text-mist">Ver contas</span>;
  return (
    <span className={cn("flex h-4 items-center gap-1.5 text-xs tabular-nums", available > 0 ? "text-electric-soft" : "text-mist")}>
      <span aria-hidden className={cn("size-1.5 rounded-full", available > 0 ? "bg-electric" : "bg-white/25")} />
      {available > 0 ? `${available} ${available === 1 ? "disponível" : "disponíveis"}` : "Esgotado"}
    </span>
  );
}

/** Seta de "toque para ver"; no card escolhido vira check. */
function SelectMark({ selected }: { selected: boolean }) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid size-6 shrink-0 place-items-center rounded-full border transition-colors",
        selected ? "border-electric bg-electric text-ink" : "border-line-strong text-mist group-hover:border-white/30 group-hover:text-white",
      )}
    >
      {selected ? <Check className="size-3.5" /> : <ArrowRight className="size-3.5" />}
    </span>
  );
}

interface CategoryCardProps {
  category: StockCategory;
  available: Availability;
  selected: boolean;
  onSelect: () => void;
}

/** Card de um tipo de conta: o que é, quantas tem e, ao tocar, a vitrine mostra só ele (tocar de novo tira o filtro). */
export function CategoryCard({ category, available, selected, onSelect }: CategoryCardProps) {
  const copy = useSiteContent().catalogPage;
  const { label, textField } = CATEGORY_VIEW[category];
  const textId = useId();
  const soldOut = available === 0;

  return (
    <button
      type="button"
      aria-pressed={selected}
      aria-describedby={textId}
      onClick={onSelect}
      className={cn(
        "hover-pulse group flex h-full w-full flex-col rounded-2xl border p-4 text-left",
        selected
          ? "border-electric bg-electric/[0.1] shadow-[0_14px_44px_-22px_rgb(39_153_255/0.9)]"
          : soldOut
            ? "border-line bg-white/[0.02]"
            : "border-line-strong bg-surface/70",
      )}
    >
      <span className="flex w-full items-center gap-3">
        <CategoryIcon category={category} muted={soldOut && !selected} />
        <span className="min-w-0 flex-1">
          <span className={cn("block font-display text-[0.9rem] leading-tight font-semibold sm:text-[0.95rem]", soldOut ? "text-fog" : "text-white")}>
            {label}
          </span>
          {/* Seta na linha da contagem, que é curta: o nome do tipo fica com a largura toda e cabe numa linha. */}
          <span className="mt-1 flex items-center justify-between gap-2">
            <AvailabilityLine available={available} />
            <SelectMark selected={selected} />
          </span>
        </span>
      </span>
      <span id={textId} {...editable(`catalogPage.${textField}`)} className="mt-3 line-clamp-3 text-[0.8125rem] leading-snug text-mist lg:line-clamp-none">
        {copy[textField]}
      </span>
    </button>
  );
}
