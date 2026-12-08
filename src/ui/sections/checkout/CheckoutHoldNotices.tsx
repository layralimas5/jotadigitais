import { Hourglass, Layers, TimerOff, type LucideIcon } from "lucide-react";
import { useId, type ReactNode } from "react";
import { heldByOtherCopy, joinHandles, roundUpMinutes, type HoldAccount } from "@/domain/checkout-hold";
import { Button, ButtonLink } from "@/ui/components/Button";
import { EmptyState } from "@/ui/components/StateViews";
import { useCountdown } from "@/ui/hooks/useCountdown";

interface HoldNoticeProps {
  icon: LucideIcon;
  title: string;
  description: string;
  children?: ReactNode;
}

/** Aviso no lugar do formulário: o checkout não segue enquanto a situação não muda. */
function HoldNotice({ icon: Icon, title, description, children }: HoldNoticeProps) {
  const titleId = useId();
  return (
    <section aria-labelledby={titleId} className="rounded-3xl border border-line-strong bg-surface/60 px-6 py-10 text-center sm:px-10">
      <span className="mx-auto flex size-12 items-center justify-center rounded-full border border-amber-300/30 bg-amber-300/[0.08]">
        <Icon aria-hidden className="size-6 text-amber-200" />
      </span>
      <h2 id={titleId} className="mt-5 font-display text-lg font-semibold text-balance text-white sm:text-xl">
        {title}
      </h2>
      <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-mist">{description}</p>
      {children && <div className="mt-7 flex flex-col items-stretch justify-center gap-3 sm:flex-row sm:items-center">{children}</div>}
    </section>
  );
}

interface HeldByOtherNoticeProps {
  accounts: readonly HoldAccount[];
  until: string;
  isCart: boolean;
  /** Carrinho com outras contas livres: tira as guardadas e segue com o resto. */
  onRemove?: () => void;
}

/** Outra pessoa entrou no checkout antes. A página confere de novo sozinha (ver useCheckoutHold). */
export function HeldByOtherNotice({ accounts, until, isCart, onRemove }: HeldByOtherNoticeProps) {
  const minutes = roundUpMinutes(useCountdown(until));
  const { title, detail } = heldByOtherCopy(isCart ? accounts.map((account) => account.handle) : [], minutes);
  return (
    <HoldNotice icon={Hourglass} title={title} description={`${detail} Esta página atualiza sozinha.`}>
      {isCart ? (
        <>
          {onRemove && <Button onClick={onRemove}>Tirar do carrinho e seguir</Button>}
          <ButtonLink to="/carrinho" variant={onRemove ? "secondary" : "primary"}>
            Voltar para o carrinho
          </ButtonLink>
        </>
      ) : (
        <ButtonLink to="/contas">Ver outras contas</ButtonLink>
      )}
    </HoldNotice>
  );
}

interface HolderBusyNoticeProps {
  accounts: readonly HoldAccount[];
  until: string;
  onSwitch: () => void;
}

/** A mesma pessoa já tem outra compra guardada (outra aba, ou uma página que fechou há pouco). */
export function HolderBusyNotice({ accounts, until, onSwitch }: HolderBusyNoticeProps) {
  const minutes = roundUpMinutes(useCountdown(until));
  const handles = joinHandles(accounts.map((account) => account.handle));
  const held = accounts.length > 1 ? `${handles} estão guardadas` : `${handles || "Outra conta"} está guardada`;
  return (
    <HoldNotice
      icon={Layers}
      title="Você já está finalizando outra compra"
      description={`${held} para você em outra página por mais ${minutes} min. Dá para guardar uma compra por vez.`}
    >
      <Button onClick={onSwitch}>Liberar e seguir com esta</Button>
    </HoldNotice>
  );
}

/** Vendida ou reservada por um pedido: o aviso de sempre do checkout. */
export function UnavailableNotice({ handles, isCart }: { handles: readonly string[]; isCart: boolean }) {
  return isCart ? (
    <EmptyState
      title="Uma conta do carrinho não está mais disponível"
      description={`Outra pessoa reservou ou comprou antes: ${handles.join(", ")}. Tire do carrinho para seguir com as outras.`}
      action={<ButtonLink to="/carrinho">Voltar para o carrinho</ButtonLink>}
    />
  ) : (
    <EmptyState
      title="Esta conta não está mais disponível"
      description="Outra pessoa reservou ou comprou antes. Escolha outra conta na vitrine."
      action={<ButtonLink to="/contas">Ver contas disponíveis</ButtonLink>}
    />
  );
}

/** Topo do checkout quando a pré-reserva da pessoa acabou há pouco: não renova, mas a compra segue. */
export function HoldExpiredNotice({ plural }: { plural: boolean }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-amber-300/30 bg-amber-300/[0.06] p-4 sm:items-center">
      <TimerOff aria-hidden className="size-5 shrink-0 text-amber-200" />
      <p className="text-sm leading-relaxed text-fog">
        <strong className="text-white">O tempo guardado para você acabou há pouco e não renova.</strong> Ainda dá para finalizar, se
        ninguém pegar {plural ? "as contas" : "a conta"} antes.
      </p>
    </div>
  );
}
