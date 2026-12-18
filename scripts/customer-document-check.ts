// Confere a ficha do cliente com o CPF/CNPJ pedido à parte: a lista de pedidos do painel vem sem ele.
// Uso: npm run test:customer-document (o jiti resolve os imports sem extensão de src/domain).
import assert from "node:assert/strict";
import { test } from "node:test";
import { groupCustomers, withCheckoutDocuments } from "../src/domain/customer.ts";
import type { Order } from "../src/domain/order.ts";

function orderOf(code: string, createdAt: string, whatsapp = "84999990000"): Order {
  return {
    code,
    accountId: "a1",
    accountHandle: "@conta",
    accountName: "Conta",
    accountPlatform: "tiktok",
    customer: {
      name: "Cliente",
      email: null,
      whatsapp,
      document: null,
      birthDate: null,
      instagram: null,
      city: null,
      state: null,
      source: "instagram",
      referredBy: null,
    },
    paymentMethod: "pix",
    totalCents: 10000,
    status: "paid",
    createdAt,
  } as unknown as Order;
}

const listed = [orderOf("JD-NOVO", "2026-12-10T10:00:00Z"), orderOf("JD-VELHO", "2026-11-01T10:00:00Z")];

test("na lista o cliente do site aparece sem CPF", () => {
  const [customer] = groupCustomers(listed);
  assert.equal(customer.sheet.document, null);
});

test("na ficha o CPF do pedido mais recente que tiver documento entra na ficha", () => {
  const [customer] = groupCustomers(listed);
  const documents = new Map([
    ["JD-VELHO", "11144477735"],
    ["JD-NOVO", "52998224725"],
  ]);
  const detailed = withCheckoutDocuments(customer, documents);
  assert.equal(detailed.sheet.document, "52998224725");
  assert.equal(detailed.sheet.source, "instagram");
  assert.equal(detailed.orders.find((order) => order.code === "JD-VELHO")?.customer.document, "11144477735");
});

test("pedido sem documento no banco continua sem ficha", () => {
  const [customer] = groupCustomers(listed);
  const detailed = withCheckoutDocuments(customer, new Map());
  assert.equal(detailed.sheet.document, null);
  assert.equal(detailed.sheet.source, "instagram");
});

test("cadastro manual mantém o próprio documento", () => {
  const record = {
    id: "r1",
    createdAt: "2026-10-01T00:00:00Z",
    name: "Cliente",
    document: "39053344705",
    birthDate: null,
    email: null,
    whatsapp: "84999990000",
    instagram: null,
    city: null,
    state: null,
    source: null,
    referredBy: null,
    interest: null,
    notes: null,
  };
  const [customer] = groupCustomers(listed, [record]);
  const detailed = withCheckoutDocuments(customer, new Map([["JD-NOVO", "52998224725"]]));
  assert.equal(detailed, customer);
  assert.equal(detailed.sheet.document, "39053344705");
});
