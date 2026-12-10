import { Heart, Quote } from "lucide-react";
import { useState } from "react";
import { praiseAuthorOf, type PublicPraise } from "@/domain/site-feedback";
import { Button, ButtonLink } from "@/ui/components/Button";
import { Reveal, RevealItem } from "@/ui/components/Reveal";
import { SectionHeading } from "@/ui/components/SectionHeading";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { usePublicPraise } from "@/ui/hooks/useStore";
import { cn } from "@/ui/lib/cn";
import { editable } from "@/ui/lib/site-preview";

/** Quantos elogios aparecem antes do "Ver mais": duas linhas no computador. */
const FIRST_BATCH = 6;

/** Colunas pela quantidade: com um ou dois elogios, os cards ocupam a largura toda em vez de deixar buraco ao lado. */
function gridColumnsFor(count: number): string {
  if (count === 1) return "";
  return count === 2 ? "sm:grid-cols-2" : "sm:grid-cols-2 lg:grid-cols-3";
}

function PraiseCard({ praise }: { praise: PublicPraise }) {
  const author = praiseAuthorOf(praise.firstName);
  return (
    <figure className="hover-pulse flex h-full flex-col rounded-2xl border border-line bg-surface/70 p-5 sm:rounded-3xl sm:p-6">
      <Quote aria-hidden className="size-5 shrink-0 text-electric" />
      <blockquote className="mt-3 grow text-[0.95rem] leading-relaxed break-words whitespace-pre-line text-fog">{praise.message}</blockquote>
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
 * painel, assinados com o primeiro nome. Sem elogio no site, ou se a leitura falhar, a seção não aparece.
 */
export function CustomerPraise() {
  const praise = usePublicPraise();
  const copy = useSiteContent().praise;
  const [showAll, setShowAll] = useState(false);
  if (praise.status !== "success" || praise.data.length === 0) return null;

  const visible = showAll ? praise.data : praise.data.slice(0, FIRST_BATCH);
  const hiddenCount = praise.data.length - visible.length;
  // Um elogio só: no computador ele fica ao lado do título, sem abrir outra linha.
  const single = visible.length === 1;

  return (
    <section id="elogios" aria-labelledby="elogios-title" className="relative py-6 sm:py-8 md:py-10">
      <div className={cn("mx-auto max-w-6xl px-4 sm:px-6", single && "lg:grid lg:grid-cols-2 lg:items-center lg:gap-14")}>
        <div className={cn("flex flex-col gap-6", !single && "lg:flex-row lg:items-end lg:justify-between")}>
          <SectionHeading id="elogios-title" editPrefix="praise" eyebrow={copy.eyebrow} title={copy.title} description={copy.description} />
          <ButtonLink to="/ouvidoria" variant="secondary" className={cn("self-start", !single && "lg:self-auto")}>
            <Heart aria-hidden className="size-4" />
            <span {...editable("praise.button")}>{copy.button}</span>
          </ButtonLink>
        </div>

        <Reveal as="ul" stagger className={cn("mt-8 grid gap-3 sm:gap-4", single ? "lg:mt-0" : "sm:mt-12", gridColumnsFor(visible.length))}>
          {visible.map((item) => (
            <RevealItem as="li" key={item.id}>
              <PraiseCard praise={item} />
            </RevealItem>
          ))}
        </Reveal>

        {hiddenCount > 0 && (
          <div className="mt-6 flex justify-center">
            <Button variant="secondary" onClick={() => setShowAll(true)}>
              Ver mais {hiddenCount} {hiddenCount === 1 ? "elogio" : "elogios"}
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}
