import { useId } from "react";
import { Link } from "react-router-dom";
import type { CatalogCard } from "@/domain/site-content";
import { platformOfStockCategory } from "@/domain/stock";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { TikTokGlyph } from "@/ui/components/TikTokGlyph";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";
import { CATALOG_CARD_ICON } from "./category-view";

/** Disponíveis agora; "loading" enquanto o estoque carrega e "unknown" se ele não carregou. */
export type Availability = number | "loading" | "unknown";

const isTikTokType = (card: CatalogCard) => card !== "all" && platformOfStockCategory(card) === "tiktok";

function CardGlyph({ card }: { card: CatalogCard }) {
  const Icon = CATALOG_CARD_ICON[card];
  if (Icon) return <Icon aria-hidden className="size-5" />;
  return card === "all" ? null : <PlatformGlyph platform={platformOfStockCategory(card)} className="size-5" />;
}

/** Nos tipos de TikTok o ícone diz o tipo e o selinho diz a rede. No card escolhido, o ícone fica aceso. */
function CardIcon({ card, selected, muted }: { card: CatalogCard; selected: boolean; muted: boolean }) {
  return (
    <span
      className={cn(
        "pulse-icon relative grid size-10 shrink-0 place-items-center rounded-xl border transition-colors",
        selected ? "border-electric bg-electric text-ink" : "border-white/10 bg-ink",
        !selected && (muted ? "text-mist" : "text-electric"),
      )}
    >
      <CardGlyph card={card} />
      {isTikTokType(card) && (
        <span aria-hidden className="absolute -right-1.5 -bottom-1.5 grid size-5 place-items-center rounded-full bg-white text-ink ring-2 ring-night">
          <TikTokGlyph className="size-3" />
        </span>
      )}
    </span>
  );
}

/** Quantas tem agora. Mesma altura nos três estados: a contagem chega depois sem empurrar nada. */
function AvailabilityStat({ id, available }: { id: string; available: Availability }) {
  const soldOut = useSiteContent().catalogPage.soldOutBadge;
  if (available === "loading") {
    return (
      <span id={id} className="flex flex-col items-end gap-1.5 pt-0.5">
        <span aria-hidden className="h-4 w-6 rounded bg-white/[0.08] motion-safe:animate-pulse" />
        <span aria-hidden className="h-2 w-12 rounded bg-white/[0.06] motion-safe:animate-pulse" />
        <span className="sr-only">carregando quantas tem</span>
      </span>
    );
  }
  if (available === "unknown") return <span id={id} />;
  if (available === 0) {
    return (
      <span id={id} {...editable("catalogPage.soldOutBadge")} className="rounded-full border border-line-strong px-2 py-0.5 text-[0.68rem] font-medium text-mist">
        {soldOut}
      </span>
    );
  }
  return (
    <span id={id} className="flex flex-col items-end leading-none">
      <span className="font-display text-lg font-semibold text-white tabular-nums">{available}</span>{" "}
      <span className="mt-1 text-[0.68rem] text-mist">{available === 1 ? "disponível" : "disponíveis"}</span>
    </span>
  );
}

/** Nome e frase do tipo, iguais no card que abre a lista e no indisponível. */
function CardCopy({ card, id, muted }: { card: CatalogCard; id: string; muted: boolean }) {
  const { cardTexts, cardNames } = useSiteContent().catalogPage;
  const text = cardTexts[card];
  return (
    <>
      <span id={`${id}-nome`} {...editable(`catalogPage.cardNames.${card}`)} className={cn("mt-3 font-display text-[0.92rem] leading-tight font-semibold lg:text-base", muted ? "text-fog" : "text-white")}>
        {cardNames[card]}
      </span>
      <span
        id={`${id}-texto`}
        {...editable(`catalogPage.cardTexts.${card}`)}
        className="mt-1 text-[0.8rem] leading-snug text-pretty text-mist sm:text-[0.8125rem]"
      >
        {text}
      </span>
    </>
  );
}

/** Tipo que o Jota tirou da vitrine: o cliente sabe que a loja vende, mas não há lista para abrir. */
export function UnavailableCatalogCard({ card }: { card: CatalogCard }) {
  const id = useId();
  const badge = useSiteContent().catalogPage.unavailableBadge;
  return (
    <div className="flex h-full flex-col rounded-2xl border border-dashed border-line bg-white/[0.02] p-3.5 sm:p-4">
      <span className="flex items-start justify-between gap-2">
        <CardIcon card={card} selected={false} muted />
        <span
          {...editable("catalogPage.unavailableBadge")}
          className="max-w-[6.5rem] rounded-xl border border-line-strong px-1 py-1 sm:px-2 text-center text-[0.68rem] leading-tight font-medium text-mist"
        >
          {badge}
        </span>
      </span>
      <CardCopy card={card} id={id} muted />
    </div>
  );
}

interface CatalogCardLinkProps {
  card: CatalogCard;
  available: Availability;
  selected: boolean;
  /** Busca da vitrine com este card escolhido (ver catalogSearchFor). */
  search: string;
  /** Depois de escolher: leva até a lista, que no celular fica abaixo da dobra. */
  onPick: () => void;
}

/** Card de um tipo de conta (ou de todas): o que é, quantas tem e, ao tocar, a lista mostra só ele. */
export function CatalogCardLink({ card, available, selected, search, onPick }: CatalogCardLinkProps) {
  const id = useId();
  const soldOut = available === 0;

  return (
    <Link
      to={{ search }}
      replace
      onClick={onPick}
      aria-current={selected ? "true" : undefined}
      aria-labelledby={`${id}-nome ${id}-total`}
      aria-describedby={`${id}-texto`}
      className={cn(
        "hover-pulse flex h-full flex-col rounded-2xl border p-3.5 sm:p-4",
        selected
          ? "border-electric bg-electric/[0.1] shadow-[0_14px_44px_-22px_rgb(39_153_255/0.9)]"
          : soldOut
            ? "border-line bg-white/[0.02]"
            : "border-line-strong bg-surface/70",
      )}
    >
      <span className="flex items-start justify-between gap-2">
        <CardIcon card={card} selected={selected} muted={soldOut} />
        <AvailabilityStat id={`${id}-total`} available={available} />
      </span>
      <CardCopy card={card} id={id} muted={soldOut} />
    </Link>
  );
}
