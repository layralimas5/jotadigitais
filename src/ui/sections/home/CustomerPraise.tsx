import { Heart, Quote } from "lucide-react";
import { useCallback, useId, useState } from "react";
import { praiseAuthorOf, type PublicPraise } from "@/domain/site-feedback";
import { ButtonLink } from "@/ui/components/Button";
import { DraggableMarquee } from "@/ui/components/DraggableMarquee";
import { Reveal } from "@/ui/components/Reveal";
import { SectionHeading } from "@/ui/components/SectionHeading";
import { useIsClamped } from "@/ui/hooks/useIsClamped";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { usePublicPraise } from "@/ui/hooks/useStore";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";

/** Tempo de cada card para atravessar a faixa: devagar o bastante para ler a mensagem inteira. */
const SECONDS_PER_CARD = 18;
/** Cards em cada metade da faixa: precisa cobrir telas grandes sem deixar espaço vazio no loop. */
const MIN_CARDS_PER_LOOP = 8;

interface PraiseCardProps {
  praise: PublicPraise;
  /** Cópia repetida da faixa: o botão "ver mais" sai do Tab (só a primeira cópia vale para teclado). */
  repeated: boolean;
  /** Avisa quando o texto abre ou fecha: com algum card aberto a faixa fica parada para a leitura. */
  onExpandedChange: (cardId: string, expanded: boolean) => void;
}

/** Card curto: nome em cima, mensagem embaixo em até 4 linhas; o resto abre no "ver mais". */
function PraiseCard({ praise, repeated, onExpandedChange }: PraiseCardProps) {
  const author = praiseAuthorOf(praise.firstName);
  const messageId = useId();
  const [expanded, setExpanded] = useState(false);
  const { ref, clamped } = useIsClamped<HTMLQuoteElement>(expanded);
  const toggle = () => {
    const next = !expanded;
    setExpanded(next);
    onExpandedChange(messageId, next);
  };

  return (
    <figure className="hover-pulse flex flex-col gap-3 rounded-2xl border border-line bg-surface/70 p-4 sm:p-5">
      <figcaption className="flex items-center gap-3">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-white/10 bg-ink font-display text-sm font-semibold text-electric">
          {author.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0 flex-1">
          <span className="block truncate font-display text-sm font-semibold text-white">{author}</span>
          <span className="block text-xs text-mist">Pela ouvidoria do site</span>
        </span>
        <Quote aria-hidden className="size-4 shrink-0 text-electric/70" />
      </figcaption>
      <blockquote
        ref={ref}
        id={messageId}
        className={cn("text-sm leading-relaxed break-words whitespace-pre-line text-fog", !expanded && "line-clamp-4")}
      >
        {praise.message}
      </blockquote>
      {(clamped || expanded) && (
        <button
          type="button"
          aria-expanded={expanded}
          aria-controls={messageId}
          tabIndex={repeated ? -1 : undefined}
          onClick={toggle}
          className="self-start rounded text-xs font-semibold text-electric transition-colors hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric"
        >
          {expanded ? "Ver menos" : "Ver mais"}
        </button>
      )}
    </figure>
  );
}

/**
 * Elogios da ouvidoria (chamado "Lugar de aparecer os elogios da ouvidoria no site"): só os que o Jota escolheu no
 * painel, assinados com o primeiro nome, passando devagar para a esquerda. O cliente também arrasta para ler
 * no seu ritmo. Cards pequenos, com a altura do próprio texto: nome em cima e a mensagem embaixo, cortada em
 * poucas linhas com "ver mais" (chamado "nome da pessoa em cima e embaixo a mensagem, pequeno, curto mas explicativo").
 * Título, faixa e botão, um embaixo do outro. Sem elogio no site, ou se a leitura falhar, a seção não aparece.
 */
export function CustomerPraise() {
  const praise = usePublicPraise();
  const copy = useSiteContent().praise;
  const [openCards, setOpenCards] = useState<ReadonlySet<string>>(() => new Set());
  const trackExpanded = useCallback((cardId: string, expanded: boolean) => {
    setOpenCards((current) => {
      const next = new Set(current);
      if (expanded) next.add(cardId);
      else next.delete(cardId);
      return next;
    });
  }, []);
  if (praise.status !== "success" || praise.data.length === 0) return null;

  const count = praise.data.length;

  return (
    <section id="elogios" aria-labelledby="elogios-title" className="relative py-6 sm:py-8 md:py-10">
      <div className="mx-auto max-w-6xl px-4 sm:px-6">
        <SectionHeading id="elogios-title" editPrefix="praise" eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
      </div>

      <Reveal className="mt-8 sm:mt-10">
        <DraggableMarquee
          label="Elogios de clientes"
          durationSeconds={count * SECONDS_PER_CARD}
          repeat={Math.ceil(MIN_CARDS_PER_LOOP / count)}
          gapClassName="items-start gap-3 pr-3 sm:gap-4 sm:pr-4"
          paused={openCards.size > 0}
        >
          {(repeated) =>
            praise.data.map((item) => (
              <div key={item.id} className="w-[78vw] max-w-72 shrink-0 sm:w-72 lg:w-80 lg:max-w-80">
                <PraiseCard praise={item} repeated={repeated} onExpandedChange={trackExpanded} />
              </div>
            ))
          }
        </DraggableMarquee>
      </Reveal>

      <div className="mx-auto mt-8 flex max-w-6xl justify-center px-4 sm:px-6">
        <ButtonLink to="/ouvidoria" variant="secondary">
          <Heart aria-hidden className="size-4" />
          <span {...editable("praise.button")}>{copy.button}</span>
        </ButtonLink>
      </div>
    </section>
  );
}
