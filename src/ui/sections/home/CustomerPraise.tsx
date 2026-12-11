import { Heart, Quote } from "lucide-react";
import { praiseAuthorOf, type PublicPraise } from "@/domain/site-feedback";
import { ButtonLink } from "@/ui/components/Button";
import { DraggableMarquee } from "@/ui/components/DraggableMarquee";
import { Reveal } from "@/ui/components/Reveal";
import { SectionHeading } from "@/ui/components/SectionHeading";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { usePublicPraise } from "@/ui/hooks/useStore";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";

/** Tempo de cada card para atravessar a faixa: devagar o bastante para ler a mensagem inteira. */
const SECONDS_PER_CARD = 18;
/** Com menos elogios que isso, a faixa fica ao lado do título com um card por vez (e a ponta do próximo). */
const MIN_PRAISE_FOR_WIDE_LOOP = 3;
/** Cards em cada metade da faixa larga: precisa cobrir telas grandes sem deixar espaço vazio no loop. */
const MIN_CARDS_PER_LOOP = 8;

function PraiseCard({ praise }: { praise: PublicPraise }) {
  const author = praiseAuthorOf(praise.firstName);
  return (
    <figure className="hover-pulse flex flex-col rounded-2xl border border-line bg-surface/70 p-5 sm:rounded-3xl sm:p-6">
      <Quote aria-hidden className="size-5 shrink-0 text-electric" />
      <blockquote className="mt-3 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-fog">{praise.message}</blockquote>
      <figcaption className="mt-5 flex items-center gap-3 border-t border-line pt-4">
        <span aria-hidden className="grid size-9 shrink-0 place-items-center rounded-full border border-white/10 bg-ink font-display text-sm font-semibold text-electric">
          {author.charAt(0).toUpperCase()}
        </span>
        <span className="min-w-0">
          <span className="block truncate font-display text-sm font-semibold text-white">{author}</span>
          <span className="block text-xs text-mist">Pela ouvidoria do site</span>
        </span>
      </figcaption>
    </figure>
  );
}

/**
 * Elogios da ouvidoria (chamado "Lugar de aparecer os elogios da ouvidoria no site"): só os que o Jota escolheu no
 * painel, assinados com o primeiro nome, passando devagar para a esquerda. O cliente também arrasta para ler
 * no seu ritmo, e cada card tem a altura do próprio texto (chamado "tá desproporcional demais com espaço em branco"). Sem elogio no site, ou se a leitura
 * falhar, a seção não aparece.
 */
export function CustomerPraise() {
  const praise = usePublicPraise();
  const copy = useSiteContent().praise;
  if (praise.status !== "success" || praise.data.length === 0) return null;

  const count = praise.data.length;
  const beside = count < MIN_PRAISE_FOR_WIDE_LOOP;

  return (
    <section id="elogios" aria-labelledby="elogios-title" className="relative py-6 sm:py-8 md:py-10">
      <div className={cn(beside && "mx-auto max-w-6xl px-4 sm:px-6 lg:grid lg:grid-cols-2 lg:items-center lg:gap-14")}>
        <div className={cn("flex flex-col gap-6", !beside && "mx-auto max-w-6xl px-4 sm:px-6 lg:flex-row lg:items-end lg:justify-between")}>
          <SectionHeading id="elogios-title" editPrefix="praise" eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
          <ButtonLink to="/ouvidoria" variant="secondary" className={cn("self-start", !beside && "lg:self-auto")}>
            <Heart aria-hidden className="size-4" />
            <span {...editable("praise.button")}>{copy.button}</span>
          </ButtonLink>
        </div>

        <Reveal className={cn("mt-8 min-w-0", beside ? "lg:mt-0" : "sm:mt-12")}>
          <DraggableMarquee
            label="Elogios de clientes"
            durationSeconds={count * SECONDS_PER_CARD}
            repeat={beside ? 2 : Math.ceil(MIN_CARDS_PER_LOOP / count)}
            gapClassName={cn("gap-4 pr-4", beside ? "items-center" : "items-start")}
            className="@container"
          >
            {() =>
              praise.data.map((item) => (
                <div key={item.id} className={cn("shrink-0", beside ? "w-[88cqw]" : "w-[82cqw] sm:w-96")}>
                  <PraiseCard praise={item} />
                </div>
              ))
            }
          </DraggableMarquee>
        </Reveal>
      </div>
    </section>
  );
}
