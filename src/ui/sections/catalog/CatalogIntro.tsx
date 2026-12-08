import { motion, useReducedMotion } from "framer-motion";
import { useId, useState } from "react";
import type { Platform } from "@/domain/platform";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { useFillTokens, useSiteContent } from "@/ui/hooks/useSiteContent";
import { EASE_OUT_EXPO } from "@/ui/lib/motion";
import { editable } from "@/ui/lib/site-preview";
import { PurchaseStepsButton, PurchaseStepsPanel } from "./PurchaseSteps";
import { SecurityCard } from "./SecurityCard";

/** Redes da vitrine no selo, cada símbolo sobre o seguinte (mesmo desenho do selo do topo da home). */
const BADGE_NETWORKS: readonly Platform[] = ["tiktok", "instagram", "youtube", "facebook"];

function CatalogBadge() {
  const { eyebrow } = useSiteContent().catalogPage;
  return (
    <p className="inline-flex max-w-full items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pr-3.5 pl-1.5 text-xs font-medium text-fog">
      <span aria-hidden className="flex shrink-0 -space-x-1">
        {BADGE_NETWORKS.map((platform, index) => (
          <span
            key={platform}
            style={{ zIndex: BADGE_NETWORKS.length - index }}
            className="relative grid size-6 place-items-center rounded-full bg-white text-ink ring-2 ring-ink"
          >
            <PlatformGlyph platform={platform} className="size-3.5" />
          </span>
        ))}
      </span>
      <span {...editable("catalogPage.eyebrow")} className="min-w-0">
        {eyebrow}
      </span>
    </p>
  );
}

/** Entrada leve do que vem depois do título. O título não anima: é o maior texto da tela (LCP). */
function useEnterMotion(delay: number) {
  const reduceMotion = useReducedMotion();
  return reduceMotion
    ? {}
    : { initial: { opacity: 0, y: 12 }, animate: { opacity: 1, y: 0 }, transition: { duration: 0.6, delay, ease: EASE_OUT_EXPO } };
}

/**
 * Topo da vitrine (chamado "Muito seco a parte da vitrine"): o que tem aqui, por que é seguro comprar e, ali mesmo,
 * como funciona a compra. No computador o card de segurança fica ao lado do título.
 */
export function CatalogIntro() {
  const copy = useSiteContent().catalogPage;
  const fill = useFillTokens();
  const [stepsOpen, setStepsOpen] = useState(false);
  const stepsId = useId();
  const cardMotion = useEnterMotion(0.1);
  const buttonMotion = useEnterMotion(0.2);

  return (
    <header className="lg:grid lg:grid-cols-[minmax(0,1fr)_22rem] lg:gap-x-14 xl:grid-cols-[minmax(0,1fr)_24rem] xl:gap-x-20">
      <div className="lg:col-start-1 lg:row-start-1">
        <CatalogBadge />
        <h1 id="vitrine-title" className="mt-4 font-display text-hero font-semibold tracking-tight text-balance text-white sm:mt-5 md:text-6xl">
          <span {...editable("catalogPage.title")}>{copy.title}</span>
          {copy.titleHighlight && (
            <>
              {" "}
              <span {...editable("catalogPage.titleHighlight")} className="text-gradient-brand">
                {copy.titleHighlight}
              </span>
            </>
          )}
        </h1>
        <p {...editable("catalogPage.description")} className="mt-3 max-w-2xl text-[0.95rem] leading-relaxed text-pretty text-mist sm:mt-4 md:text-lg">
          {fill(copy.description)}
        </p>
      </div>

      <motion.div {...cardMotion} className="mt-5 sm:mt-6 lg:col-start-2 lg:row-span-2 lg:row-start-1 lg:mt-0 lg:self-center">
        <SecurityCard />
      </motion.div>

      <motion.div {...buttonMotion} className="mt-2 lg:col-start-1 lg:row-start-2 lg:mt-4">
        <PurchaseStepsButton open={stepsOpen} onToggle={() => setStepsOpen((open) => !open)} panelId={stepsId} />
      </motion.div>

      <PurchaseStepsPanel id={stepsId} open={stepsOpen} className="lg:col-span-2 lg:row-start-3" />
    </header>
  );
}
