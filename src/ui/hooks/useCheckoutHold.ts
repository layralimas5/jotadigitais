import { useCallback, useEffect, useState } from "react";
import { container } from "@/app/container";
import { releaseCheckoutHold, startCheckoutHold } from "@/application/use-cases";
import type { CheckoutHold } from "@/domain/checkout-hold";

const { store } = container;

/** Quem espera a conta de outra pessoa confere de novo no fim do prazo dela, ou antes, a cada 30 s (ela pode desistir). */
const RECHECK_MS = 30_000;
const AFTER_DEADLINE_MS = 1_000;

export type CheckoutHoldState = { status: "starting" } | CheckoutHold;

export interface CheckoutHoldController {
  state: CheckoutHoldState;
  /** A pessoa já tinha outro carrinho guardado: libera aquele e guarda este. */
  switchHere: () => void;
}

/**
 * Começar e liberar passam numa fila só. Ao sair de um checkout e entrar em outro (e no StrictMode, que monta duas
 * vezes), a liberação do anterior chega ao banco antes da próxima pré-reserva. Falha de uma tarefa não trava as outras.
 */
let queue: Promise<void> = Promise.resolve();

function enqueue(task: () => Promise<void>): void {
  queue = queue.then(task).catch((error: unknown) => console.error("Falha na pré-reserva do checkout", error));
}

/** A pré-reserva nunca impede a compra: sem ela (erro, banco antigo), o checkout segue como antes. */
async function startOrSkip(accountIds: readonly string[]): Promise<CheckoutHold> {
  try {
    return await startCheckoutHold(store, accountIds);
  } catch (error) {
    console.error("Não deu para guardar as contas no checkout; seguindo sem a pré-reserva", error);
    return { status: "unprotected", reason: "failed" };
  }
}

async function releaseOrLetExpire(accountIds: readonly string[]): Promise<void> {
  try {
    await releaseCheckoutHold(store, accountIds);
  } catch (error) {
    console.error("Não deu para liberar a pré-reserva; ela acaba sozinha no prazo", error);
  }
}

const recheckDelay = (until: string) =>
  Math.max(0, Math.min(new Date(until).getTime() - Date.now() + AFTER_DEADLINE_MS, RECHECK_MS));

/**
 * Pré-reserva do checkout: guarda as contas ao entrar e libera ao sair (o pedido registrado já assumiu as contas, e
 * aí liberar não faz nada). Recarregar a página devolve o mesmo prazo: o banco não renova.
 */
export function useCheckoutHold(accountIds: readonly string[]): CheckoutHoldController {
  const key = [...accountIds].sort().join(",");
  const [state, setState] = useState<CheckoutHoldState>({ status: "starting" });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    const ids = key.split(",");
    let active = true;
    let held = false;
    enqueue(async () => {
      if (!active) return;
      const result = await startOrSkip(ids);
      held = result.status === "held";
      if (active) setState(result);
    });
    return () => {
      active = false;
      enqueue(async () => {
        if (held) await releaseOrLetExpire(ids);
      });
    };
  }, [key, attempt]);

  useEffect(() => {
    if (state.status !== "held_by_other") return;
    const timer = window.setTimeout(() => setAttempt((current) => current + 1), recheckDelay(state.until));
    return () => window.clearTimeout(timer);
  }, [state]);

  const switchHere = useCallback(() => {
    if (state.status !== "busy") return;
    const others = state.accounts.map((account) => account.id);
    setState({ status: "starting" });
    enqueue(async () => {
      await releaseOrLetExpire(others);
      setAttempt((current) => current + 1);
    });
  }, [state]);

  return { state, switchHere };
}
