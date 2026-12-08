import { motion, useReducedMotion } from "framer-motion";
import type { ReactNode } from "react";
import { PhoneProfile, type ProfilePreview } from "@/ui/components/account/PhoneProfile";
import { VerifiedBadge } from "@/ui/components/VerifiedBadge";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { EASE_OUT_EXPO } from "@/ui/lib/motion";
import { editable } from "@/ui/lib/site-preview";

const previewOf = (name: string, handle: string): ProfilePreview => ({
  id: "hero-preview",
  platform: "tiktok",
  displayName: name,
  handle,
  followers: 1259,
  stats: { likes: 2123, following: 0, monetized: false },
});

const FLOAT_DURATION_S = 3.2;
const FLOAT_DISTANCE_PX = 10;

interface FloatingChipProps {
  positionClassName: string;
  className: string;
  children: ReactNode;
  delay: number;
  /** Defasagem do ciclo para os selos não subirem juntos. */
  floatOffset?: number;
}

/** Entra com fade e depois fica flutuando, subindo e descendo sem parar. */
function FloatingChip({ positionClassName, className, children, delay, floatOffset = 0 }: FloatingChipProps) {
  const reduceMotion = useReducedMotion();
  return (
    <motion.div
      className={cn("absolute", positionClassName)}
      animate={reduceMotion ? undefined : { y: [0, -FLOAT_DISTANCE_PX, 0] }}
      transition={{ duration: FLOAT_DURATION_S, delay: delay + floatOffset, repeat: Infinity, ease: "easeInOut" }}
    >
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 12, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.7, delay, ease: EASE_OUT_EXPO }}
        className={className}
      >
        {children}
      </motion.div>
    </motion.div>
  );
}

/** Celular ilustrativo do topo, com o perfil de exemplo e os selos flutuando em volta. */
export function HeroPhone() {
  const reduceMotion = useReducedMotion();
  const { hero } = useSiteContent();
  return (
    // No celular o mockup sai: título, frase e botão cabem na primeira tela.
    <div className="relative mx-auto max-sm:hidden">
      <motion.div
        initial={reduceMotion ? false : { opacity: 0, y: 40, rotate: -4 }}
        animate={{ opacity: 1, y: 0, rotate: -3 }}
        transition={{ duration: 0.9, delay: 0.15, ease: EASE_OUT_EXPO }}
      >
        <div {...editable("hero.phoneName")}>
          <PhoneProfile account={previewOf(hero.phoneName, hero.phoneHandle)} />
        </div>
      </motion.div>

      <FloatingChip
        delay={0.6}
        positionClassName="top-[38%] -left-28"
        className="flex items-center gap-2.5 rounded-2xl border border-white/10 bg-surface/90 px-3.5 py-2.5 shadow-2xl shadow-black/50 backdrop-blur"
      >
        <VerifiedBadge className="size-7" />
        <div>
          <p {...editable("hero.chipTitle")} className="text-xs font-semibold text-white">
            {hero.chipTitle}
          </p>
          <p {...editable("hero.chipText")} className="text-[0.68rem] text-mist">
            {hero.chipText}
          </p>
        </div>
      </FloatingChip>

      <FloatingChip
        delay={0.8}
        floatOffset={FLOAT_DURATION_S / 2}
        positionClassName="-right-20 -bottom-6"
        className="rounded-2xl border border-white/10 bg-surface/90 px-4 py-3 shadow-2xl shadow-black/50 backdrop-blur"
      >
        <p {...editable("hero.statLabel")} className="text-[0.68rem] text-mist">
          {hero.statLabel}
        </p>
        <p {...editable("hero.statValue")} className="font-display text-2xl font-bold text-alert">
          {hero.statValue}
        </p>
      </FloatingChip>
    </div>
  );
}
