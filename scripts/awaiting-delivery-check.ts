// Confere o que conta como "pago para entregar" no dashboard e no sininho (chamado 5f62e76a, pedido JD-6ZTE42).
// Uso: npm run test:awaiting-delivery (o jiti resolve os imports sem extensão de src/domain).
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildDashboard } from "../src/domain/dashboard.ts";
import { remindersOf } from "../src/domain/notification.ts";
import type { Order } from "../src/domain/order.ts";

const NOW = new Date("2026-12-26T12:00:00Z");

function orderOf(code: string, overrides: Partial<Order> = {}): Order {
  return {
    code,
    accountId: "a1",
    accountHandle: "@conta",
    accountName: "Conta",
    accountPlatform: "tiktok",
    customer: { name: "Cliente", email: null, whatsapp: "84999990000", document: null, birthDate: null, instagram: null, city: null, state: null, source: "instagram", referredBy: null },
    paymentMethod: "pix",
    total: 39900,
    status: "paid",
    payments: [],
    preorder: null,
    refundedAt: null,
    expiresAt: "2026-12-18T19:00:00Z",
    createdAt: "2026-12-18T17:58:26Z",
    ...overrides,
  } as Order;
}

const awaitingDelivery = (orders: Order[]) =>
  buildDashboard({ orders, expenses: [], revenues: [], accounts: [], leads: [], partners: [], customers: [], stockAlerts: [] }, { kind: "preset", preset: "last_30_days" } as never, NOW).awaitingDelivery;

const deliveryReminders = (orders: Order[]) => remindersOf(orders, [], NOW).filter((item) => item.key.startsWith("reminder:deliver:")).length;

const PREORDER = { category: "tiktok_common", minFollowers: 1000, maxFollowers: 2000, deadlineAt: null, assignedAt: null } as unknown as Order["preorder"];

const CASES: [string, Order, number][] = [
  ["pago", orderOf("JD-PAID"), 1],
  ["pago e reembolsado", orderOf("JD-REFUNDED", { refundedAt: "2026-12-18T19:34:49Z" }), 0],
  ["encomenda esperando a conta", orderOf("JD-WAITING", { preorder: PREORDER, accountId: null } as Partial<Order>), 0],
  ["encomenda que já recebeu a conta", orderOf("JD-ASSIGNED", { preorder: PREORDER }), 1],
  ["entregue", orderOf("JD-DELIVERED", { status: "delivered" }), 0],
];

for (const [name, order, expected] of CASES) {
  test(`${name}: ${expected} para entregar`, () => {
    assert.equal(awaitingDelivery([order]), expected);
    assert.equal(deliveryReminders([order]), expected);
  });
}
