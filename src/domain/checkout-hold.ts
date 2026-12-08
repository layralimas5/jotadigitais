/**
 * Pré-reserva do checkout: quem entra no checkout fica com as contas guardadas por alguns minutos enquanto preenche os
 * dados, e ninguém mais finaliza a compra delas nesse tempo. Quem decide é o banco (`start_checkout_hold`); aqui ficam
 * os estados que o site mostra e os textos dos avisos.
 */

/** Mesmo valor de `checkout_prehold_minutes()` no banco. O modo demonstração usa; o site conta pelo prazo que o banco devolve. */
export const CHECKOUT_PREHOLD_MINUTES = 5;

/** Mesmo valor de `checkout_prehold_cooldown_minutes()`: depois de uma pré-reserva que acabou sem compra, outra só depois disso. */
export const CHECKOUT_PREHOLD_COOLDOWN_MINUTES = 10;

/** Conta citada num aviso de pré-reserva. */
export interface HoldAccount {
  id: string;
  handle: string;
}

/** Por que o checkout seguiu sem pré-reserva: limite da rede, banco ainda sem a função ou falha ao falar com ele. */
export type UnprotectedReason = "limited" | "unsupported" | "failed";

export type CheckoutHold =
  /** Guardadas para esta pessoa até `expiresAt`, no relógio deste aparelho. Recarregar devolve o mesmo prazo. */
  | { status: "held"; expiresAt: string }
  /** Alguém está finalizando a compra: as contas voltam em `until` se não forem compradas. */
  | { status: "held_by_other"; accounts: HoldAccount[]; until: string }
  /** Vendidas ou reservadas por um pedido. */
  | { status: "unavailable"; accounts: HoldAccount[] }
  /** Esta pessoa já está com outro carrinho guardado (outra aba ou página) até `until`. */
  | { status: "busy"; accounts: HoldAccount[]; until: string }
  /** A pré-reserva desta pessoa acabou há pouco e não renova: o checkout segue sem ela. */
  | { status: "expired" }
  | { status: "unprotected"; reason: UnprotectedReason };

/** Prazo no relógio deste aparelho a partir dos segundos que o banco mandou: a hora do celular pode estar errada. */
export const deadlineIn = (seconds: number, now: Date = new Date()): string => new Date(now.getTime() + seconds * 1000).toISOString();

/** Minutos arredondados para cima: "volta em 1 min" até o último segundo. */
export const roundUpMinutes = (seconds: number): number => Math.max(1, Math.ceil(seconds / 60));

export const minutesUntil = (until: string, now: Date = new Date()): number =>
  roundUpMinutes((new Date(until).getTime() - now.getTime()) / 1000);

/** "@a", "@a e @b", "@a, @b e @c". */
export function joinHandles(handles: readonly string[]): string {
  if (handles.length <= 1) return handles.join("");
  return `${handles.slice(0, -1).join(", ")} e ${handles.at(-1)}`;
}

export interface HeldByOtherCopy {
  title: string;
  detail: string;
}

/** Aviso para quem tenta uma conta guardada por outra pessoa. Sem os @, fala "desta conta" (checkout de uma conta só). */
export function heldByOtherCopy(handles: readonly string[], minutes: number): HeldByOtherCopy {
  const plural = handles.length > 1;
  return {
    title: `Alguém está finalizando a compra ${handles.length === 0 ? "desta conta" : `de ${joinHandles(handles)}`}`,
    detail: plural
      ? `Elas voltam em ${minutes} min se não forem compradas.`
      : `Ela volta em ${minutes} min se não for comprada.`,
  };
}

export function heldByOtherMessage(handles: readonly string[], minutes: number): string {
  const { title, detail } = heldByOtherCopy(handles, minutes);
  return `${title}. ${detail}`;
}
