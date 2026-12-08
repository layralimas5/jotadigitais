import type { PostgrestError, SupabaseClient } from "@supabase/supabase-js";
import { z } from "zod";
import type { CheckoutHoldService } from "@/application/ports";
import { deadlineIn, type CheckoutHold } from "@/domain/checkout-hold";
import { CHECKOUT_HOLDER_HEADER } from "../checkout-holder";
import { fail } from "./supabase-repositories";

/** O banco ainda sem a função (site novo no ar antes da migration): o checkout segue como antes, sem pré-reserva. */
const FUNCTION_NOT_FOUND = "PGRST202";

const accountsSchema = z.array(z.object({ id: z.string(), handle: z.string() }));
const secondsSchema = z.number().int().nonnegative();

const startResultSchema = z.discriminatedUnion("status", [
  z.object({ status: z.literal("held"), seconds_left: secondsSchema }),
  z.object({ status: z.literal("held_by_other"), accounts: accountsSchema, seconds_left: secondsSchema }),
  z.object({ status: z.literal("unavailable"), accounts: accountsSchema }),
  z.object({ status: z.literal("busy"), accounts: accountsSchema, seconds_left: secondsSchema }),
  z.object({ status: z.literal("expired") }),
  z.object({ status: z.literal("limited") }),
]);

type StartResult = z.infer<typeof startResultSchema>;

/** O prazo vem em segundos e vira hora deste aparelho: o relógio do celular pode estar adiantado ou atrasado. */
function toCheckoutHold(result: StartResult): CheckoutHold {
  switch (result.status) {
    case "held":
      return { status: "held", expiresAt: deadlineIn(result.seconds_left) };
    case "held_by_other":
      return { status: "held_by_other", accounts: result.accounts, until: deadlineIn(result.seconds_left) };
    case "busy":
      return { status: "busy", accounts: result.accounts, until: deadlineIn(result.seconds_left) };
    case "unavailable":
      return { status: "unavailable", accounts: result.accounts };
    case "expired":
      return { status: "expired" };
    case "limited":
      return { status: "unprotected", reason: "limited" };
  }
}

const isMissingFunction = (error: PostgrestError) => error.code === FUNCTION_NOT_FOUND;

export class SupabaseCheckoutHoldService implements CheckoutHoldService {
  constructor(
    private readonly client: SupabaseClient,
    private readonly holderToken: () => string | null,
  ) {}

  async start(accountIds: readonly string[]): Promise<CheckoutHold> {
    const token = this.holderToken();
    if (!token) return { status: "unprotected", reason: "unsupported" };
    const { data, error } = await this.client
      .rpc("start_checkout_hold", { p_account_ids: [...accountIds] })
      .setHeader(CHECKOUT_HOLDER_HEADER, token);
    if (error) {
      if (isMissingFunction(error)) return { status: "unprotected", reason: "unsupported" };
      fail(error);
    }
    return toCheckoutHold(startResultSchema.parse(data));
  }

  async release(accountIds: readonly string[]): Promise<void> {
    const token = this.holderToken();
    if (!token) return;
    const { error } = await this.client
      .rpc("release_checkout_hold", { p_account_ids: [...accountIds] })
      .setHeader(CHECKOUT_HOLDER_HEADER, token);
    if (error && !isMissingFunction(error)) fail(error);
  }
}
