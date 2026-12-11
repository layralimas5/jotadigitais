import { Heart, Quote } from "lucide-react";
import { praiseAuthorOf, type PublicPraise } from "@/domain/site-feedback";
import { ButtonLink } from "@/ui/components/Button";
import { DraggableMarquee } from "@/ui/components/DraggableMarquee";
import { Reveal } from "@/ui/components/Reveal";
import { SectionHeading } from "@/ui/components/SectionHeading";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { usePublicPraise } from "@/ui/hooks/useStore";
import { editable } from "@/ui/lib/site-preview";

/** Tempo de cada card para atravessar a faixa: devagar o bastante para ler a mensagem inteira. */
const SECONDS_PER_CARD = 18;
/** Cards em cada metade da faixa: precisa cobrir telas grandes sem deixar espaço vazio no loop. */
const MIN_CARDS_PER_LOOP = 8;

function PraiseCard({ praise }: { praise: PublicPraise }) {
  const author = praiseAuthorOf(praise.firstName);
  return (
    <figure className="hover-pulse flex h-full flex-col rounded-2xl border border-line bg-surface/70 p-5 sm:rounded-3xl sm:p-6">
      <Quote aria-hidden className="size-5 shrink-0 text-electric" />
      <blockquote className="mt-3 flex-1 text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-fog">{praise.message}</blockquote>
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
 * no seu ritmo. Todos os cards têm o mesmo tamanho, o do maior texto, igual aos passos do "Como funciona", com o
 * texto inteiro e o nome sempre no pé (chamado "tá desproporcional demais com espaço em branco").
 * Título, faixa e botão, um embaixo do outro. Sem elogio no site, ou se a leitura falhar, a seção não aparece.
 */
export function CustomerPraise() {
  const praise = usePublicPraise();
  const copy = useSiteContent().praise;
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
          gapClassName="items-stretch gap-4 pr-4"
        >
          {() =>
            praise.data.map((item) => (
              <div key={item.id} className="flex w-[82vw] shrink-0 sm:w-96">
                <PraiseCard praise={item} />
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
