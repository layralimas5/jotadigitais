import { motion, useReducedMotion } from "framer-motion";
import { ArrowRight } from "lucide-react";
import { Link } from "react-router-dom";
import type { Platform } from "@/domain/platform";
import { ButtonLink } from "@/ui/components/Button";
import { Backdrop } from "@/ui/components/layout/Backdrop";
import { PlatformGlyph } from "@/ui/components/PlatformGlyph";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { OTHER_NETWORKS_CATALOG_PATH } from "@/ui/lib/catalog-links";
import { fadeUp, staggerContainer } from "@/ui/lib/motion";
import { proofIconComponent } from "@/ui/lib/proof-icons";
import { editable } from "@/ui/lib/site-preview";
import { HeroPhone } from "./HeroPhone";
import { SoldCounter } from "./SoldCounter";

/** Ícones do selo do topo, na mesma ordem da vitrine que ele abre. Todos em preto e branco; cada um sobre o seguinte, com borda para separar. */
const BADGE_NETWORKS: readonly Platform[] = ["instagram", "youtube", "tiktok", "facebook"];

export function Hero() {
  const reduceMotion = useReducedMotion();
  const { hero } = useSiteContent();
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden pt-24 pb-14 sm:pt-28 sm:pb-16 md:pt-36 md:pb-20">
      <Backdrop />
      <div className="relative mx-auto grid max-w-6xl items-center gap-12 px-4 sm:gap-16 sm:px-6 lg:grid-cols-[1.15fr_1fr]">
        <motion.div
          variants={reduceMotion ? undefined : staggerContainer}
          initial="hidden"
          animate="show"
          className="text-center lg:text-left"
        >
          <motion.div variants={fadeUp}>
            <Link
              to={OTHER_NETWORKS_CATALOG_PATH}
              className="group/badge inline-flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.04] py-1.5 pr-3 pl-1.5 text-[0.72rem] font-medium text-fog backdrop-blur transition-colors hover:border-white/25 hover:text-white sm:pr-3.5 sm:text-xs"
            >
              <span className="flex shrink-0 -space-x-1">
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
              <span {...editable("hero.badge")}>{hero.badge}</span>
              <ArrowRight aria-hidden className="size-3.5 transition-transform group-hover/badge:translate-x-0.5" />
            </Link>
          </motion.div>

          <motion.h1
            id="hero-title"
            variants={fadeUp}
            className="mt-5 font-display text-hero font-semibold tracking-tight text-balance text-white sm:mt-7 sm:text-6xl sm:leading-[1.05] lg:text-[4.1rem]"
          >
            <span {...editable("hero.title")}>{hero.title}</span>
            {hero.titleHighlight && (
              <>
                {" "}
                <span {...editable("hero.titleHighlight")} className="text-gradient-brand">
                  {hero.titleHighlight}
                </span>
              </>
            )}
          </motion.h1>

          <motion.p
            variants={fadeUp}
            {...editable("hero.subtitle")}
            className="mx-auto mt-4 max-w-xl text-[0.95rem] leading-relaxed text-pretty text-mist sm:mt-6 sm:text-lg lg:mx-0"
          >
            {hero.subtitle}
          </motion.p>

          <motion.div variants={fadeUp}>
            <SoldCounter />
          </motion.div>

          <motion.div
            variants={fadeUp}
            className="mt-7 flex flex-col items-center gap-1 sm:mt-9 sm:flex-row sm:justify-center sm:gap-3 lg:justify-start"
          >
            <ButtonLink to="/contas" size="lg" className="w-full sm:w-auto" {...editable("hero.primaryCta")}>
              {hero.primaryCta}
              <ArrowRight className="size-4 transition-transform group-hover/btn:translate-x-0.5" />
            </ButtonLink>
            <ButtonLink
              to="/#como-funciona"
              {...editable("hero.secondaryCta")}
              variant="secondary"
              size="lg"
              className="max-sm:h-11 max-sm:border-transparent max-sm:bg-transparent max-sm:text-fog sm:w-auto"
            >
              {hero.secondaryCta}
            </ButtonLink>
          </motion.div>

          <motion.ul
            variants={fadeUp}
            className="mt-5 flex flex-wrap items-center justify-center gap-x-3.5 gap-y-2 text-[0.78rem] text-fog sm:mt-10 sm:gap-x-6 sm:gap-y-3 sm:text-sm lg:justify-start"
          >
            {hero.proofPoints.map((point, index) => {
              const Icon = proofIconComponent(point);
              return (
                <li key={index} {...editable(`hero.proofPoints.${index}.text`)} className="flex items-center gap-1.5 sm:gap-2">
                  <Icon aria-hidden className="size-3.5 text-electric sm:size-4" />
                  {point.text}
                </li>
              );
            })}
          </motion.ul>
        </motion.div>

        <HeroPhone />
      </div>
    </section>
  );
}
