import type { ReactNode } from "react";
import { cn } from "@/ui/lib/cn";

interface CompactSwitchProps {
  checked: boolean;
  /** Enquanto salva, o toque não muda nada, mas o foco fica no interruptor (desabilitar de verdade o tiraria). */
  busy?: boolean;
  onChange: (checked: boolean) => void;
  children: ReactNode;
}

/** Interruptor de uma linha só, sem cartão em volta: um checkbox de verdade com `role="switch"`. */
export function CompactSwitch({ checked, busy = false, onChange, children }: CompactSwitchProps) {
  return (
    <label
      className={cn(
        "-mx-2 inline-flex min-h-10 cursor-pointer items-center gap-2.5 rounded-full px-2 text-sm font-medium text-fog has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-electric",
        busy && "cursor-progress opacity-70",
      )}
    >
      <span>{children}</span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        aria-busy={busy || undefined}
        onChange={(event) => {
          if (!busy) onChange(event.target.checked);
        }}
        className="sr-only"
      />
      <span aria-hidden className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors motion-reduce:transition-none", checked ? "bg-electric" : "bg-line-strong")}>
        <span
          className={cn(
            "absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform motion-reduce:transition-none",
            checked && "translate-x-5",
          )}
        />
      </span>
    </label>
  );
}
