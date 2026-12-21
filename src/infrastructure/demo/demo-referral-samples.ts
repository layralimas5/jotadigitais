import type { Account } from "@/domain/account";
import type { Order, OrderStatus } from "@/domain/order";

/**
 * Vendas de exemplo para a aba Parceiros > Indicações para conferir no modo demonstração: o "Quem indicou?" escrito
 * de vários jeitos, como os clientes reais escrevem o nome da Thais Favero.
 */

interface Sample {
  code: string;
  cartCode?: string;
  accountId: string;
  customer: string;
  referredBy: string;
  status: Extract<OrderStatus, "paid" | "delivered">;
  daysAgo: number;
}

const SAMPLES: Sample[] = [
  { code: "JD-IND001", accountId: "acc_12", customer: "Larissa Mendes", referredBy: "Thais Favero", status: "delivered", daysAgo: 12 },
  { code: "JD-IND002", accountId: "acc_01", customer: "Rafael Gomes", referredBy: "@thaisfavero", status: "paid", daysAgo: 2 },
  { code: "JD-IND003", accountId: "acc_02", customer: "Juliana Prado", referredBy: "Thaís", status: "delivered", daysAgo: 9 },
  { code: "JD-IND004", accountId: "acc_03", customer: "Marcos Vieira", referredBy: "THAIS FAVORO", status: "paid", daysAgo: 1 },
  { code: "JD-IND005", accountId: "acc_08", customer: "Patrícia Nunes", referredBy: "Grupo Da Thaís", status: "delivered", daysAgo: 15 },
  { code: "JD-IND006", accountId: "acc_11", customer: "Bianca Rocha", referredBy: "Dani E Thaís", status: "paid", daysAgo: 4 },
  { code: "JD-IND007", cartCode: "JD-IND007", accountId: "acc_09", customer: "Camila Torres", referredBy: "THAIS AFARO", status: "delivered", daysAgo: 6 },
  { code: "JD-IND008", cartCode: "JD-IND007", accountId: "acc_13", customer: "Camila Torres", referredBy: "THAIS AFARO", status: "delivered", daysAgo: 6 },
  { code: "JD-IND009", accountId: "acc_04", customer: "Diego Martins", referredBy: "Ana Souza", status: "paid", daysAgo: 3 },
  { code: "JD-IND010", accountId: "acc_10", customer: "Fernanda Lopes", referredBy: "Mariana do Insta", status: "paid", daysAgo: 5 },
  { code: "JD-IND011", accountId: "acc_07", customer: "Gustavo Reis", referredBy: "Curso Thais", status: "delivered", daysAgo: 20 },
];

const daysAgo = (days: number, now: number) => new Date(now - days * 86_400_000).toISOString();

function toOrder(sample: Sample, account: Account | undefined, now: number): Order {
  const createdAt = daysAgo(sample.daysAgo, now);
  return {
    code: sample.code,
    accountId: account?.id ?? null,
    accountHandle: account?.handle ?? "@conta.removida",
    accountName: account?.displayName ?? "Conta removida",
    accountPlatform: account?.platform ?? "tiktok",
    customer: {
      name: sample.customer,
      email: null,
      whatsapp: null,
      document: null,
      birthDate: null,
      instagram: null,
      city: null,
      state: null,
      source: "referral",
      referredBy: sample.referredBy,
    },
    paymentMethod: "pix",
    total: account?.price ?? 37000,
    couponCode: null,
    discount: 0,
    loyaltyCredit: 0,
    status: sample.status,
    expiresAt: createdAt,
    createdAt,
    deliveredAt: sample.status === "delivered" ? daysAgo(Math.max(0, sample.daysAgo - 1), now) : null,
    refundedAt: null,
    refundAmount: null,
    refundNote: null,
    refundCreditCode: null,
    bannedAt: null,
    bannedAccountHandle: null,
    banResolution: null,
    banNote: null,
    preorder: null,
    payments: [],
    cartCode: sample.cartCode ?? null,
    cartItems: [],
  };
}

/** Pedidos de exemplo que ainda não estão no banco do navegador (pelo código). */
export function missingReferralSampleOrders(orders: readonly Order[], accounts: readonly Account[], now: number = Date.now()): Order[] {
  const existing = new Set(orders.map((order) => order.code));
  return SAMPLES.filter((sample) => !existing.has(sample.code)).map((sample) =>
    toOrder(
      sample,
      accounts.find((account) => account.id === sample.accountId),
      now,
    ),
  );
}
