import { motion, useReducedMotion } from "framer-motion";
import { X, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";

interface FloatingCardProps {
  icon: LucideIcon;
  title: string;
  onClose: () => void;
  closeLabel?: string;
  children: ReactNode;
}

/** Onde os cards ficam: no meio da tela, sem travar o resto (só o card recebe clique). */
export const FLOATING_CARD_AREA =
  "pointer-events-none fixed inset-0 z-[65] flex flex-col items-center justify-center gap-2 px-3 [&>*]:w-full [&>*]:max-w-[24rem]";

/** Card de aviso que sobe no canto da tela e fica até a pessoa fechar. */
export function FloatingCard({ icon: Icon, title, onClose, closeLabel = "Fechar aviso", children }: FloatingCardProps) {
  const reduceMotion = useReducedMotion();
  const titleId = useId();
  return (
    <motion.article
      aria-labelledby={titleId}
      layout={!reduceMotion}
      initial={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 40, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 20, transition: { duration: 0.2 } }}
      transition={reduceMotion ? { duration: 0.15 } : { type: "spring", stiffness: 380, damping: 32 }}
      className="pointer-events-auto relative rounded-2xl border border-electric/30 bg-surface/95 p-4 shadow-[0_18px_50px_-12px_rgb(0_0_0/0.85)] backdrop-blur-xl"
    >
      <div className="flex items-start gap-3 pr-7">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-electric/[0.12] text-electric">
          <Icon aria-hidden className="size-4.5" />
        </span>
        <h2 id={titleId} className="pt-1.5 text-sm font-semibold leading-snug text-white">
          {title}
        </h2>
      </div>
      <div className="mt-3 text-sm leading-relaxed text-fog">{children}</div>
      <button
        type="button"
        aria-label={closeLabel}
        title={closeLabel}
        onClick={onClose}
        className="absolute top-2.5 right-2.5 grid size-8 place-items-center rounded-full text-mist transition-colors hover:bg-white/10 hover:text-white focus-visible:ring-2 focus-visible:ring-electric focus-visible:outline-none"
      >
        <X aria-hidden className="size-4" />
      </button>
    </motion.article>
  );
}
