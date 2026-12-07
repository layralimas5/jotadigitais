import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { ProofPoint } from "@/domain/site-content";
import { useFillTokens, useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { proofIconComponent } from "@/ui/lib/proof-icons";
import { editable } from "@/ui/lib/site-preview";

const HOW_IT_WORKS_PATH = "/#como-funciona";

/**
 * Garantias do topo. No celular, uma faixa de uma linha só (ícone em cima, texto embaixo) para não empurrar as contas;
 * no computador, um card ao lado do título.
 */
function TrustPoints({ points, className }: { points: readonly ProofPoint[]; className?: string }) {
  const fill = useFillTokens();
  return (
    <ul
      className={cn(
        "grid auto-cols-fr grid-flow-col divide-x divide-line rounded-2xl border border-line bg-white/[0.03]",
        "lg:grid-flow-row lg:grid-cols-1 lg:divide-x-0 lg:divide-y lg:rounded-3xl lg:border-line-strong lg:bg-surface/70 lg:px-2 lg:shadow-[0_30px_80px_-40px_rgb(39_153_255/0.5)]",
        className,
      )}
    >
      {points.map((point, index) => {
        const Icon = proofIconComponent(point);
        return (
          <li
            key={index}
            className="flex flex-col items-center gap-1.5 px-2 py-2.5 text-center text-xs leading-snug text-fog sm:text-[0.8125rem] lg:flex-row lg:gap-3.5 lg:px-3 lg:py-4 lg:text-left lg:text-sm"
          >
            <span className="shrink-0 lg:grid lg:size-10 lg:place-items-center lg:rounded-xl lg:border lg:border-white/10 lg:bg-ink">
              <Icon aria-hidden className="size-4 text-electric lg:size-5" />
            </span>
            <span {...editable(`catalogPage.trustPoints.${index}.text`)}>{fill(point.text)}</span>
          </li>
        );
      })}
    </ul>
  );
}

/** Topo da vitrine: o que tem aqui, por que é seguro comprar e onde ver o passo a passo da compra. */
export function CatalogIntro() {
  const copy = useSiteContent().catalogPage;
  const fill = useFillTokens();
  return (
    <header className="grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:items-center lg:gap-x-16">
      <div className="max-w-2xl">
        <p {...editable("catalogPage.eyebrow")} className="font-display text-xs font-semibold tracking-[0.2em] text-electric uppercase">
          {copy.eyebrow}
        </p>
        <h1
          id="vitrine-title"
          {...editable("catalogPage.title")}
          className="mt-3 font-display text-hero font-semibold tracking-tight text-balance text-white sm:mt-4 md:text-6xl"
        >
          {copy.title}
        </h1>
        <p {...editable("catalogPage.description")} className="mt-3 text-[0.95rem] leading-relaxed text-pretty text-mist sm:mt-4 md:text-lg">
          {fill(copy.description)}
        </p>
      </div>
      {copy.trustPoints.length > 0 && (
        <TrustPoints points={copy.trustPoints} className="mt-4 sm:mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0" />
      )}
      <Link
        to={HOW_IT_WORKS_PATH}
        className="group mt-3.5 inline-flex items-center gap-1.5 justify-self-start text-sm font-medium text-electric underline-offset-4 hover:underline lg:mt-6"
      >
        <span {...editable("catalogPage.howItWorksLink")}>{copy.howItWorksLink}</span>
        <ArrowRight aria-hidden className="size-4 transition-transform group-hover:translate-x-0.5" />
      </Link>
    </header>
  );
}
