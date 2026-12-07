import { z } from "zod";
import {
  DEFAULT_ACCOUNT_AFFILIATE_RULE,
  affiliateAmountFor,
  type AccountAffiliateRule,
  type Affiliate,
  type AffiliateProgram,
} from "@/domain/affiliate";
import { bestCommissionRule, type AffiliateCommissionRule } from "@/domain/affiliate-commission-rules";
import type { Cents } from "@/domain/money";
import {
  matchReferral,
  referralSalesOf,
  soldWhileAffiliate,
  type ReferralCandidateOrder,
  type ReferralMatchStrength,
  type ReferralSale,
} from "@/domain/referral-match";
import type { AffiliateAdminRepository, BatchAssignResult } from "./affiliate-ports";
import { parseOrThrow } from "./schemas";

/**
 * Indicações para conferir (aba Parceiros): vendas em que o cliente escreveu o nome de um afiliado em "Quem
 * indicou?". O sistema reconhece o nome e o Jota aprova de uma vez; nada é creditado sem ele.
 */

interface ReferralDeps {
  affiliates: AffiliateAdminRepository;
}

export interface ReferralMatchSale extends ReferralSale {
  strength: ReferralMatchStrength;
  /** Prévia da comissão deste afiliado na venda (mesma conta do banco). Zero se a conta não paga afiliado. */
  commission: Cents;
}

export interface ReferralMatchGroup {
  affiliate: Affiliate;
  sales: ReferralMatchSale[];
  commission: Cents;
}

export interface ReferralMatchBoard {
  groups: ReferralMatchGroup[];
  /** Vendas diferentes na lista (a mesma venda pode aparecer em dois afiliados quando é ambígua). */
  pending: number;
}

interface CommissionSources {
  program: AffiliateProgram;
  rules: readonly AffiliateCommissionRule[];
  accountRules: ReadonlyMap<string, AccountAffiliateRule>;
}

/** Igual a `create_affiliate_commission` + `affiliate_amount_for`: conta que não paga afiliado não gera comissão. */
function orderCommission(order: ReferralCandidateOrder, affiliate: Affiliate, sources: CommissionSources): Cents {
  const accountRule = order.accountId ? (sources.accountRules.get(order.accountId) ?? DEFAULT_ACCOUNT_AFFILIATE_RULE) : null;
  if (accountRule && !accountRule.enabled) return 0;
  const matched =
    order.accountCategory !== null && order.accountFollowers !== null
      ? bestCommissionRule(sources.rules, affiliate.id, { category: order.accountCategory, followers: order.accountFollowers })
      : null;
  return affiliateAmountFor(
    {
      program: sources.program.commission,
      affiliate: affiliate.commission,
      account: accountRule?.commission ?? null,
      matchedRule: matched?.commission ?? null,
    },
    order.total,
  );
}

const STRENGTH_ORDER: Record<ReferralMatchStrength, number> = { strong: 0, medium: 1, ambiguous: 2 };

/** Afiliados com mais vendas "nome igual" primeiro; dentro de cada um, as mais certas e as mais novas primeiro. */
function sortGroups(groups: ReferralMatchGroup[]): ReferralMatchGroup[] {
  const strongCount = (group: ReferralMatchGroup) => group.sales.filter((sale) => sale.strength === "strong").length;
  return groups
    .map((group) => ({
      ...group,
      sales: [...group.sales].sort((a, b) => STRENGTH_ORDER[a.strength] - STRENGTH_ORDER[b.strength] || b.createdAt.localeCompare(a.createdAt)),
    }))
    .sort((a, b) => strongCount(b) - strongCount(a) || b.sales.length - a.sales.length || a.affiliate.name.localeCompare(b.affiliate.name));
}

export async function loadReferralMatches(deps: ReferralDeps): Promise<ReferralMatchBoard> {
  const [orders, affiliates, program, rules, accountRules] = await Promise.all([
    deps.affiliates.listReferralCandidates(),
    deps.affiliates.listAffiliates(),
    deps.affiliates.getProgram(),
    deps.affiliates.listCommissionRules(),
    deps.affiliates.listAccountRules(),
  ]);
  const approved = affiliates.filter((affiliate) => affiliate.status === "approved");
  const byId = new Map(approved.map((affiliate) => [affiliate.id, affiliate]));
  const sources: CommissionSources = { program, rules, accountRules };
  const groups = new Map<string, ReferralMatchGroup>();
  const matchedSales = new Set<string>();

  for (const sale of referralSalesOf(orders)) {
    for (const match of matchReferral(sale.referredBy, approved)) {
      const affiliate = byId.get(match.affiliateId);
      if (!affiliate || !soldWhileAffiliate(sale, affiliate)) continue;
      const commission = sale.orders.reduce((sum, order) => sum + orderCommission(order, affiliate, sources), 0);
      const group = groups.get(affiliate.id) ?? { affiliate, sales: [], commission: 0 };
      group.sales.push({ ...sale, strength: match.strength, commission });
      group.commission += commission;
      groups.set(affiliate.id, group);
      matchedSales.add(sale.code);
    }
  }
  return { groups: sortGroups([...groups.values()]), pending: matchedSales.size };
}

const saleCodeField = z
  .string()
  .trim()
  .toUpperCase()
  .regex(/^[A-Z0-9-]{4,30}$/, "Código de pedido inválido.");

/** Mesmo limite de `assign_orders_affiliate` no banco. */
export const MAX_REFERRAL_BATCH = 200;

export const referralApprovalSchema = z
  .array(
    z.object({
      affiliateId: z.string().min(1, "Escolha o afiliado."),
      saleCodes: z.array(saleCodeField).min(1, "Escolha pelo menos uma venda."),
    }),
  )
  .min(1, "Escolha pelo menos uma venda.");

export type ReferralApproval = z.input<typeof referralApprovalSchema>;

const chunksOf = <T>(items: readonly T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(items.length / size) }, (_, index) => items.slice(index * size, (index + 1) * size));

/**
 * "Aprovar selecionadas": um lote por afiliado (de até 200 vendas), um depois do outro. Soma as comissões criadas e
 * as vendas puladas.
 */
export async function approveReferralMatches(deps: ReferralDeps, raw: ReferralApproval): Promise<BatchAssignResult> {
  const batches = parseOrThrow(referralApprovalSchema, raw);
  const total: BatchAssignResult = { created: 0, skipped: 0 };
  for (const batch of batches) {
    for (const saleCodes of chunksOf(batch.saleCodes, MAX_REFERRAL_BATCH)) {
      const result = await deps.affiliates.assignOrders(saleCodes, batch.affiliateId);
      total.created += result.created;
      total.skipped += result.skipped;
    }
  }
  return total;
}

export function dismissReferralMatch(deps: ReferralDeps, saleCode: string): Promise<void> {
  return deps.affiliates.dismissReferralMatch(parseOrThrow(saleCodeField, saleCode));
}
