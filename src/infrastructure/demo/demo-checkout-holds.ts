import type { CheckoutHoldService } from "@/application/ports";
import { effectiveStatus, isPurchasable, type Account } from "@/domain/account";
import {
  CHECKOUT_PREHOLD_COOLDOWN_MINUTES,
  CHECKOUT_PREHOLD_MINUTES,
  type CheckoutHold,
  type HoldAccount,
} from "@/domain/checkout-hold";
import { AccountHeldError, AccountNotFoundError } from "@/domain/errors";
import { simulateLatency, type DemoDatabase, type DemoState } from "./demo-database";

/**
 * Pré-reserva do checkout no modo demonstração, com as mesmas regras por pessoa de `start_checkout_hold`: um carrinho
 * guardado por vez, prazo que não renova e espera depois de acabar. Sem servidor, não há limite por rede.
 */
export interface DemoCheckoutHold {
  /** Código do navegador (`jota:checkout-holder`). */
  holder: string;
  /** Em ordem, para comparar carrinhos como o banco compara os arrays. */
  accountIds: string[];
  createdAt: string;
  expiresAt: string;
  releasedAt: string | null;
  orderedAt: string | null;
}

const MINUTE_MS = 60_000;
const DAY_MS = 24 * 60 * MINUTE_MS;

const sortedIds = (ids: readonly string[]) => [...new Set(ids)].sort();
const sameIds = (a: readonly string[], b: readonly string[]) => a.length === b.length && a.every((id, index) => id === b[index]);
const isActive = (hold: DemoCheckoutHold, now: number) =>
  hold.releasedAt === null && hold.orderedAt === null && Date.parse(hold.expiresAt) > now;
const latestExpiry = (holds: readonly DemoCheckoutHold[]) =>
  holds.reduce((latest, hold) => (hold.expiresAt > latest ? hold.expiresAt : latest), "");

const holdAccountsOf = (accounts: readonly Account[]): HoldAccount[] =>
  accounts.map(({ id, handle }) => ({ id, handle })).sort((a, b) => a.handle.localeCompare(b.handle));

function accountsOf(state: DemoState, ids: readonly string[]): Account[] {
  return ids.map((id) => {
    const account = state.accounts.find((item) => item.id === id);
    if (!account) throw new AccountNotFoundError(id);
    return account;
  });
}

/** Vendida ou reservada por pedido; senão, guardada no checkout de outra pessoa. */
function blockedHold(state: DemoState, holder: string, accounts: readonly Account[], now: number): CheckoutHold | null {
  const taken = accounts.filter((account) => !isPurchasable({ status: effectiveStatus(account.status, account.reservedUntil, new Date(now)) }));
  if (taken.length > 0) return { status: "unavailable", accounts: holdAccountsOf(taken) };

  const others = (state.checkoutHolds ?? []).filter(
    (hold) => hold.holder !== holder && isActive(hold, now) && accounts.some((account) => hold.accountIds.includes(account.id)),
  );
  if (others.length === 0) return null;
  const heldIds = new Set(others.flatMap((hold) => hold.accountIds));
  return {
    status: "held_by_other",
    accounts: holdAccountsOf(accounts.filter((account) => heldIds.has(account.id))),
    until: latestExpiry(others),
  };
}

/**
 * A última pré-reserva da pessoa decide o prazo: mesmo carrinho devolve o mesmo, outro ainda ativo é "busy" e uma que
 * acabou há pouco é "expired". Saiu e voltou dentro do prazo: continua o mesmo.
 */
function deadlineOf(state: DemoState, holder: string, ids: readonly string[], now: number): CheckoutHold | { expiresAt: string } {
  const fresh = { expiresAt: new Date(now + CHECKOUT_PREHOLD_MINUTES * MINUTE_MS).toISOString() };
  const mine = (state.checkoutHolds ?? []).filter((hold) => hold.holder === holder).at(-1);
  if (!mine || mine.orderedAt !== null) return fresh;

  const expiresAt = Date.parse(mine.expiresAt);
  if (expiresAt > now) {
    if (mine.releasedAt !== null) return { expiresAt: mine.expiresAt };
    if (sameIds(mine.accountIds, ids)) return { status: "held", expiresAt: mine.expiresAt };
    const accounts = state.accounts.filter((account) => mine.accountIds.includes(account.id));
    return { status: "busy", accounts: holdAccountsOf(accounts), until: mine.expiresAt };
  }
  return expiresAt > now - CHECKOUT_PREHOLD_COOLDOWN_MINUTES * MINUTE_MS ? { status: "expired" } : fresh;
}

export function startDemoHold(state: DemoState, holder: string, accountIds: readonly string[], now = Date.now()): CheckoutHold {
  const ids = sortedIds(accountIds);
  const blocked = blockedHold(state, holder, accountsOf(state, ids), now);
  if (blocked) return blocked;

  const deadline = deadlineOf(state, holder, ids, now);
  if ("status" in deadline) return deadline;
  state.checkoutHolds = [
    ...(state.checkoutHolds ?? []).filter((hold) => Date.parse(hold.expiresAt) > now - DAY_MS),
    { holder, accountIds: ids, createdAt: new Date(now).toISOString(), expiresAt: deadline.expiresAt, releasedAt: null, orderedAt: null },
  ];
  return { status: "held", expiresAt: deadline.expiresAt };
}

export function releaseDemoHold(state: DemoState, holder: string, accountIds: readonly string[], now = Date.now()): void {
  const ids = sortedIds(accountIds);
  for (const hold of state.checkoutHolds ?? []) {
    if (hold.holder === holder && sameIds(hold.accountIds, ids) && isActive(hold, now)) hold.releasedAt = new Date(now).toISOString();
  }
}

/** No "Finalizar", como `claim_checkout_hold`: guardada para outra pessoa não vende; a da própria pessoa vira o pedido. */
export function claimDemoHold(state: DemoState, holder: string | null, account: Account, now = Date.now()): void {
  const holds = state.checkoutHolds ?? [];
  const others = holds.filter((hold) => hold.holder !== holder && isActive(hold, now) && hold.accountIds.includes(account.id));
  if (others.length > 0) throw new AccountHeldError(account.handle, latestExpiry(others));
  if (holder === null) return;
  for (const hold of holds) {
    if (hold.holder === holder && hold.orderedAt === null && hold.accountIds.includes(account.id)) hold.orderedAt = new Date(now).toISOString();
  }
}

export class DemoCheckoutHoldService implements CheckoutHoldService {
  constructor(
    private readonly db: DemoDatabase,
    private readonly holderToken: () => string | null,
  ) {}

  async start(accountIds: readonly string[]): Promise<CheckoutHold> {
    await simulateLatency();
    const holder = this.holderToken();
    if (!holder) return { status: "unprotected", reason: "unsupported" };
    return this.db.write((state) => startDemoHold(state, holder, accountIds));
  }

  async release(accountIds: readonly string[]): Promise<void> {
    await simulateLatency();
    const holder = this.holderToken();
    if (!holder) return;
    this.db.write((state) => releaseDemoHold(state, holder, accountIds));
  }
}
