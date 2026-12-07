import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { ChevronDown, RotateCcw, SlidersHorizontal } from "lucide-react";
import { useId } from "react";
import { cn } from "@/ui/lib/cn";
import { EASE_OUT_EXPO } from "@/ui/lib/motion";
import { CompactSwitch } from "./storefront/CompactSwitch";
import { StorefrontAdjustments } from "./storefront/StorefrontAdjustments";
import { storefrontStatusOf, type StorefrontTone } from "./storefront/storefront-status";
import { StorefrontSummary } from "./storefront/StorefrontSummary";
import { useStorefrontPanelOpen } from "./storefront/useStorefrontPanelOpen";
import { useStorefrontSettings, type CatalogPage } from "./storefront/useStorefrontSettings";

const PANEL_CLASS: Record<StorefrontTone, string> = {
  on: "border-line-strong bg-surface",
  partial: "border-line-strong bg-surface",
  off: "border-pink/40 bg-pink/[0.06]",
};

const CONTROL_FOCUS = "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-electric";

function StorefrontPanelSkeleton() {
  return <div aria-hidden className="h-[7.125rem] rounded-2xl border border-line bg-surface/60 motion-safe:animate-pulse sm:h-24 xl:h-[4.125rem]" />;
}

function StorefrontPanelError({ onRetry }: { onRetry: () => void }) {
  return (
    <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-alert/30 bg-alert/[0.06] px-4 py-3">
      <p className="text-sm text-fog">Não deu para carregar a vitrine do site.</p>
      <button
        type="button"
        onClick={onRetry}
        className={cn("inline-flex min-h-10 items-center gap-2 rounded-full px-3 text-sm font-medium text-white hover:bg-white/[0.05]", CONTROL_FOCUS)}
      >
        <RotateCcw aria-hidden className="size-4" /> Tentar de novo
      </button>
    </div>
  );
}

interface AdjustButtonProps {
  open: boolean;
  controls: string;
  onToggle: () => void;
}

function AdjustButton({ open, controls, onToggle }: AdjustButtonProps) {
  return (
    <button
      type="button"
      aria-expanded={open}
      aria-controls={controls}
      onClick={onToggle}
      className={cn(
        "inline-flex min-h-10 shrink-0 items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors",
        open ? "border-electric/40 bg-electric/10 text-white" : "border-line-strong text-fog hover:border-white/30 hover:text-white",
        CONTROL_FOCUS,
      )}
    >
      <SlidersHorizontal aria-hidden className="size-4" />
      <span>
        Ajustar<span className="max-sm:sr-only"> vitrine</span>
      </span>
      <ChevronDown aria-hidden className={cn("size-4 transition-transform duration-200 motion-reduce:transition-none", open && "rotate-180")} />
    </button>
  );
}

/**
 * Chamados do Jota: desligar a vitrine entre uma remessa e outra (ou só alguns tipos de estoque), avisar a comunidade
 * quando voltar e ligar ou desligar a lista de espera ("Me avise"). Recolhido, o painel cabe numa linha com o estado
 * e o interruptor geral; o resto abre em "Ajustar vitrine" e a escolha fica lembrada neste navegador.
 */
export function StorefrontSwitch() {
  const settings = useStorefrontSettings();
  const panel = useStorefrontPanelOpen();
  const reduceMotion = useReducedMotion();
  const adjustmentsId = useId();

  if (settings.status === "loading") return <StorefrontPanelSkeleton />;
  if (settings.status === "error") return <StorefrontPanelError onRetry={settings.retry} />;

  const { content, page, saving, update } = settings;
  const status = storefrontStatusOf(page);
  const onUpdate = (patch: Partial<CatalogPage>, message: string) => void update(patch, message);

  return (
    <section aria-label="Vitrine do site" className={cn("rounded-2xl border px-4 py-3", PANEL_CLASS[status.tone])}>
      {/* Cabendo, estado e controles dividem a linha; sem espaço, os controles descem e ocupam a largura toda. */}
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
        <StorefrontSummary status={status} className="min-w-0 flex-[999_1_18rem]" />
        <div className="flex flex-[1_0_auto] items-center justify-between gap-3">
          <CompactSwitch
            checked={!page.closed}
            busy={saving}
            onChange={(open) =>
              onUpdate({ closed: !open }, open ? "Vitrine ligada: as contas já aparecem no site." : "Vitrine desligada: o site mostra o aviso de estoque.")
            }
          >
            Mostrar <span className="max-lg:hidden">as contas </span>no site
          </CompactSwitch>
          <AdjustButton open={panel.open} controls={adjustmentsId} onToggle={panel.toggle} />
        </div>
      </div>
      <AnimatePresence initial={false}>
        {panel.open && (
          <motion.div
            id={adjustmentsId}
            initial={reduceMotion ? false : { height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={reduceMotion ? undefined : { height: 0, opacity: 0 }}
            transition={{ duration: 0.22, ease: EASE_OUT_EXPO }}
            // Folga de 4px dos lados e embaixo: o contorno de foco dos campos não fica cortado pelo overflow da animação.
            className="-mx-1 overflow-hidden px-1 pb-1"
          >
            <div className="pt-3">
              <StorefrontAdjustments content={content} page={page} saving={saving} onUpdate={onUpdate} />
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </section>
  );
}
