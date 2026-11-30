import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/ui/lib/cn";

interface IconButtonProps {
  icon: LucideIcon;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  tone?: "neutral" | "danger";
}

/** Botão só de ícone: o rótulo vai para o leitor de tela e para a dica do mouse. */
export function IconButton({ icon: Icon, label, onClick, disabled, tone = "neutral" }: IconButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label={label}
      title={label}
      className={cn(
        "grid size-9 shrink-0 place-items-center rounded-full text-mist transition-colors focus-visible:outline-2 focus-visible:outline-electric disabled:pointer-events-none disabled:opacity-40",
        tone === "danger" ? "hover:bg-alert/10 hover:text-[#ff9a9a]" : "hover:bg-white/[0.06] hover:text-white",
      )}
    >
      <Icon aria-hidden className="size-4" />
    </button>
  );
}

export type BadgeTone = "neutral" | "electric" | "positive" | "warning" | "danger";

const BADGE_TONE: Record<BadgeTone, string> = {
  neutral: "border-white/15 bg-white/[0.05] text-mist",
  electric: "border-electric/30 bg-electric/10 text-electric-soft",
  positive: "border-emerald-400/30 bg-emerald-400/10 text-emerald-300",
  warning: "border-amber-400/30 bg-amber-400/10 text-amber-200",
  danger: "border-alert/30 bg-alert/10 text-[#ff9a9a]",
};

export function Badge({ tone = "neutral", children }: { tone?: BadgeTone; children: ReactNode }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[0.68rem] font-semibold", BADGE_TONE[tone])}>{children}</span>
  );
}

/** Aviso do modo "Ver como": aqui tudo é só para olhar. */
export function ReadOnlyNotice() {
  return (
    <p className="rounded-2xl border border-line bg-surface/60 px-4 py-3 text-sm text-mist">
      Você está vendo como o Jota: aqui dá só para olhar, sem mudar nada.
    </p>
  );
}
