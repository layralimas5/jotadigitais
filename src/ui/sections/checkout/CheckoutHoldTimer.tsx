import { Timer, TimerOff } from "lucide-react";
import { roundUpMinutes } from "@/domain/checkout-hold";
import { useAnnouncement } from "@/ui/hooks/useAnnouncement";
import { formatClock, useCountdown } from "@/ui/hooks/useCountdown";
import { cn } from "@/ui/lib/cn";

/** No último minuto o relógio fica em alerta e o leitor de tela avisa. */
const LAST_MINUTE_SECONDS = 60;

interface HoldTimerProps {
  expiresAt: string;
  /** Carrinho: o texto fala das contas, no plural. */
  plural: boolean;
}

type Phase = "running" | "last-minute" | "over";

function phaseOf(left: number): Phase {
  if (left === 0) return "over";
  return left <= LAST_MINUTE_SECONDS ? "last-minute" : "running";
}

const backToStore = (plural: boolean) => (plural ? "as contas voltaram" : "a conta voltou");

/** Nome do relógio para leitor de tela: "4 minutos restantes" em vez de "04:12". */
function minutesLabel(seconds: number): string {
  const minutes = roundUpMinutes(seconds);
  return `${minutes} ${minutes === 1 ? "minuto restante" : "minutos restantes"}`;
}

/** O começo é anunciado pelo checkout; aqui só o último minuto e o fim. */
function phaseAnnouncement(phase: Phase, plural: boolean): string {
  if (phase === "last-minute") return `Falta menos de 1 minuto. Depois disso, ${plural ? "as contas voltam" : "a conta volta"} para a vitrine.`;
  if (phase === "over") return `Seu tempo acabou e ${backToStore(plural)} para a vitrine. Se ninguém pegou, ainda dá para finalizar.`;
  return "";
}

/** Topo do checkout de quem entrou primeiro: quanto tempo as contas ficam guardadas para a pessoa. */
export function CheckoutHoldTimer({ expiresAt, plural }: HoldTimerProps) {
  const left = useCountdown(expiresAt);
  const phase = phaseOf(left);
  const announcement = useAnnouncement(phase, phaseAnnouncement(phase, plural));
  const Icon = phase === "over" ? TimerOff : Timer;

  return (
    <div
      className={cn(
        "flex items-start gap-3 rounded-2xl border p-4 sm:items-center",
        phase === "running" ? "border-electric/35 bg-electric/[0.07]" : "border-amber-300/40 bg-amber-300/[0.08]",
      )}
    >
      <Icon aria-hidden className={cn("size-5 shrink-0", phase === "running" ? "text-electric" : "text-amber-200")} />
      {phase === "over" ? (
        <p className="text-sm leading-relaxed text-fog">
          <strong className="text-white">Seu tempo acabou</strong> e {backToStore(plural)} para a vitrine. Se ninguém pegou, ainda dá
          para finalizar.
        </p>
      ) : (
        <p className="text-sm leading-relaxed text-fog">
          {plural ? "As contas estão guardadas" : "A conta está guardada"} para você por{" "}
          <span
            role="timer"
            aria-label={minutesLabel(left)}
            className={cn("font-mono text-base font-semibold tabular-nums", phase === "running" ? "text-white" : "text-amber-100")}
          >
            {formatClock(left)}
          </span>
          . Finalize antes disso; depois {plural ? "elas voltam" : "ela volta"} para a vitrine.
        </p>
      )}
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>
    </div>
  );
}

/** Perto do botão de finalizar, para quem desceu o formulário e não vê mais o topo. */
export function CheckoutHoldHint({ expiresAt, plural }: HoldTimerProps) {
  const left = useCountdown(expiresAt);
  if (left === 0) return null;
  return (
    <p className={cn("mb-3 text-center text-xs", left <= LAST_MINUTE_SECONDS ? "text-amber-200" : "text-mist")}>
      {plural ? "Guardadas" : "Guardada"} para você por <span className="font-mono tabular-nums">{formatClock(left)}</span>
    </p>
  );
}
