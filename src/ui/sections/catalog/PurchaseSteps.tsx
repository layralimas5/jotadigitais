import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, CircleHelp } from "lucide-react";
import { useSiteContent } from "@/ui/hooks/useSiteContent";
import { cn } from "@/ui/lib/cn";
import { EASE_OUT_EXPO } from "@/ui/lib/motion";
import { editable } from "@/ui/lib/site-preview";
import { useSteps } from "@/ui/sections/home/HowItWorks";

interface PurchaseStepsButtonProps {
  open: boolean;
  onToggle: () => void;
  panelId: string;
  className?: string;
}

/** "Entenda como funciona a compra": abre os passos ali mesmo, sem sair da vitrine. */
export function PurchaseStepsButton({ open, onToggle, panelId, className }: PurchaseStepsButtonProps) {
  const { howItWorksButton } = useSiteContent().catalogPage;
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={panelId}
      onClick={onToggle}
      className={cn(
        "group inline-flex min-h-11 items-center gap-2 justify-self-start rounded-full text-left text-sm font-medium text-electric transition-colors hover:text-electric-soft",
        className,
      )}
    >
      <CircleHelp aria-hidden className="size-[1.15rem] shrink-0" />
      <span {...editable("catalogPage.howItWorksButton")} className="underline-offset-4 group-hover:underline">
        {howItWorksButton}
      </span>
      <ChevronDown aria-hidden className={cn("size-4 shrink-0 transition-transform duration-300", open && "rotate-180")} />
    </button>
  );
}

/** Os quatro passos de Como funciona (os mesmos da página inicial), numerados. Fechado, o painel fica vazio. */
export function PurchaseStepsPanel({ id, open, className }: { id: string; open: boolean; className?: string }) {
  const steps = useSteps();
  const reduceMotion = useReducedMotion();
  return (
    <div id={id} className={className}>
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.35, ease: EASE_OUT_EXPO }}
            className="overflow-hidden"
          >
            <ol className="mt-2 grid gap-1 rounded-2xl border border-line bg-surface/60 p-2 sm:grid-cols-2 sm:gap-2 sm:p-3 lg:mt-4 lg:grid-cols-4">
              {steps.map(({ icon: Icon, title, text }, index) => (
                <li key={index} className="flex gap-3 rounded-xl p-2.5 sm:p-3">
                  <span className="relative grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-ink text-electric">
                    <Icon aria-hidden className="size-4" />
                    <span
                      aria-hidden
                      className="absolute -top-1.5 -left-1.5 grid size-[1.125rem] place-items-center rounded-full bg-electric font-display text-[0.62rem] font-bold text-ink tabular-nums"
                    >
                      {index + 1}
                    </span>
                  </span>
                  <div className="min-w-0">
                    <p {...editable(`howItWorks.steps.${index}.title`)} className="text-sm font-semibold text-white">
                      {title}
                    </p>
                    <p {...editable(`howItWorks.steps.${index}.text`)} className="mt-0.5 text-[0.8125rem] leading-snug text-mist">
                      {text}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
